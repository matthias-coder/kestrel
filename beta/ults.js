// ults.js – Unibeam, Timestop und Nano-Schild: eine gemeinsame Ladung, X zündet, gewählt wird im Skilltree
import * as THREE from 'three';
import { DAMAGE } from './combat.js';
import { SHIELD_RADIUS } from './missions.js';
import { ULTS } from './skills.js';

const FULL = 100;
const BEAM_RANGE = 150;
const BEAM_WIDTH = 1.6;
const TICK = 0.1; // so oft macht der Strahl Schaden
const { damp } = THREE.MathUtils;

export class Ults {
  // sheltered(): Halle, Aufzug und so weiter, dort geht keine Ult
  constructor(scene, { player, world, effects, sound, say, progress, sheltered, changed }) {
    Object.assign(this, { player, world, effects, sound, say, progress, sheltered, changed, charge: 0, active: null, left: 0, tick: 0 });
    const glowing = (opacity, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ transparent: true, opacity, side, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const rod = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.beam = new THREE.Group();
    this.core = new THREE.Mesh(rod, glowing(0.95));
    this.glow = new THREE.Mesh(rod, glowing(0.28, THREE.DoubleSide));
    this.flare = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), glowing(0.7));
    this.beam.add(this.core, this.glow, this.flare);
    this.dome = new THREE.Group();
    this.dome.add(
      new THREE.Mesh(new THREE.IcosahedronGeometry(SHIELD_RADIUS, 4), glowing(0.07, THREE.DoubleSide)),
      new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(SHIELD_RADIUS, 3)), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    this.beam.visible = this.dome.visible = false;
    this.beam.frustumCulled = false;
    scene.add(this.beam, this.dome);
    this.from = new THREE.Vector3();
    this.way = new THREE.Vector3();
    this.probe = new THREE.Vector3();
  }

  get mods() { return this.player.mods[this.player.suitIndex]; }
  get chosen() { return this.mods.ult; }
  get ready() { return this.charge >= FULL; }
  get frozen() { return this.active === 'timestop'; }
  get shielded() { return this.active === 'shield'; }

  // Während eine Ult läuft, lädt nichts, sonst lüde sie sich selbst
  gain(amount) {
    if (this.active || !this.chosen || this.ready || !amount) return;
    this.charge = Math.min(FULL, this.charge + amount);
    if (!this.ready) return;
    this.sound.play('lock');
    this.say(`${ULTS[this.chosen].name} bereit: X drücken`);
  }

  // Im Skilltree gewählt, die Ladung bleibt
  pick(id) {
    if (this.active) { this.say('Erst wenn die laufende Ult vorbei ist'); return; }
    this.mods.ult = id;
    this.changed();
  }

  use() {
    const id = this.chosen;
    if (this.active || !this.player.suited) return false;
    if (!id) { this.say('Ults schaltest du im Skilltree frei'); return false; }
    if (!this.ready) { this.say(`${ULTS[id].name}: ${Math.floor(this.charge)} % geladen`); return false; }
    if (this.sheltered()) { this.say('Ults gehen nur draußen'); return false; }
    this.active = id;
    this.left = ULTS[id].time;
    this.charge = 0;
    this.tick = 0;
    this.width = 0;
    this.sound.play({ unibeam: 'rocket', timestop: 'slow', shield: 'visor' }[id]);
    if (id !== 'unibeam') this.effects.nova(this.player.position, id === 'shield' ? SHIELD_RADIUS : 70, id === 'shield' ? 0x6dffb8 : 0x9fdcff);
    return true;
  }

  stop() {
    this.active = null;
    this.left = 0;
    this.beam.visible = this.dome.visible = false;
  }

  // Nach Änderungen am Baum: eine nicht mehr freigeschaltete Ult endet sofort
  sync() {
    if (this.active && !this.progress.has(this.active)) this.stop();
    if (!this.progress.ults.length) this.charge = 0;
  }

  // real = echte Zeit, aim = Punkt, auf den die Figur zielt
  update(real, aim) {
    if (!this.active) return;
    if (!this.player.suited || this.sheltered() || (this.left -= real) <= 0) {
      if (this.frozen) this.sound.play('sonic');
      this.stop();
      return;
    }
    if (this.active === 'unibeam') this.shine(real, aim);
    if (this.active === 'shield') {
      this.dome.visible = true;
      this.dome.position.copy(this.player.position).y += 1;
      this.dome.rotation.y += real * 0.25;
      const fade = Math.min(1, this.left / 1.2); // kündigt das Ende an
      const [skin, net] = this.dome.children;
      skin.material.color.set(this.player.suit.glow);
      net.material.color.set(this.player.suit.glow);
      skin.material.opacity = 0.07 * fade;
      net.material.opacity = 0.35 * fade;
    }
  }

  shine(real, aim) {
    const { player, world, from, way, probe } = this;
    player.waist.updateWorldMatrix(true, false);
    player.waist.localToWorld(from.set(0, 0.42, 0));
    way.copy(aim).sub(from).normalize();
    let length = 1;
    while (length < BEAM_RANGE && !world.solid(probe.copy(from).addScaledVector(way, length))) length += 1;
    this.width = damp(this.width, 1, 9, real) * Math.min(1, this.left / 0.3);
    const pulse = 1 + Math.sin(this.left * 60) * 0.12;
    this.beam.visible = true;
    this.beam.position.copy(from);
    this.beam.lookAt(probe.copy(from).add(way));
    this.core.scale.set(0.3 * this.width * pulse, 0.3 * this.width * pulse, length);
    this.glow.scale.set(0.85 * this.width * pulse, 0.85 * this.width * pulse, length);
    this.flare.position.z = length;
    this.flare.scale.setScalar((length < BEAM_RANGE ? 2 + length * 0.05 : 1) * this.width * pulse);
    this.glow.material.color.set(player.suit.glow);
    this.flare.material.color.set(player.suit.glow);

    for (this.tick += real; this.tick >= TICK; this.tick -= TICK) {
      for (const target of world.targets) {
        if (target.respawn > 0) continue;
        const { position } = target.group;
        const along = probe.copy(position).sub(from).dot(way);
        if (along < 0 || along > length + target.radius) continue;
        if (probe.copy(from).addScaledVector(way, along).distanceTo(position) < target.radius + BEAM_WIDTH) world.hurt(target, DAMAGE.beam * TICK);
      }
      const end = probe.copy(from).addScaledVector(way, length);
      this.effects.spark(end);
      world.hitCar(end, way.clone().multiplyScalar(60), 1.5);
    }
  }
}
