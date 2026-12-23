// ults.js – Unibeam, Timestop und Nano-Schild: eine gemeinsame Ladung, X zündet, gewählt wird im Skilltree
import * as THREE from 'three';
import { DAMAGE } from './combat.js';
import { SHIELD_RADIUS } from './missions.js';
import { ULTS } from './skills.js';
import { Beam, Dome } from './ultlooks.js';

const FULL = 100;
const BEAM_WIDTH = 1.6;
const TICK = 0.1; // so oft macht der Strahl Schaden
const BEAT = 0.4;      // Sekunden zwischen zwei Lebenszeichen an die Mitspieler
const BEAT_BEAM = 0.1; // der Strahl schwenkt, das soll man sehen
const { damp } = THREE.MathUtils;

export class Ults {
  // sheltered(): Halle, Aufzug und so weiter, dort geht keine Ult
  // share(art, richtung, stärke): an die Mitspieler, Stärke 1 beim Zünden
  constructor(scene, { player, world, effects, sound, say, progress, sheltered, changed, share }) {
    Object.assign(this, { player, world, effects, sound, say, progress, sheltered, changed, share, charge: 0, active: null, left: 0, tick: 0 });
    this.beam = new Beam(scene);
    this.dome = new Dome(scene);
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
    this.tick = this.beat = this.width = 0;
    this.first = true;
    this.way.set(0, 0, 0);
    this.sound.play({ unibeam: 'rocket', timestop: 'slow', shield: 'visor' }[id]);
    if (id !== 'unibeam') this.effects.nova(this.player.position, id === 'shield' ? SHIELD_RADIUS : 70, id === 'shield' ? 0x6dffb8 : 0x9fdcff);
    return true;
  }

  stop() {
    this.active = null;
    this.left = 0;
    this.beam.hide();
    this.dome.hide();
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
    if (this.active === 'shield') this.dome.show(this.player, Math.min(1, this.left / 1.2), real);
    // Lebenszeichen an die Mitspieler; bleibt es aus, endet der Effekt dort von selbst
    if ((this.beat -= real) > 0) return;
    this.beat = this.active === 'unibeam' ? BEAT_BEAM : BEAT;
    this.share(this.active, this.way, this.first ? 1 : 0);
    this.first = false;
  }

  shine(real, aim) {
    const { player, world, way, probe } = this;
    const from = this.beam.group.position;
    player.waist.updateWorldMatrix(true, false);
    player.waist.localToWorld(probe.set(0, 0.42, 0));
    way.copy(aim).sub(probe).normalize();
    this.width = damp(this.width, 1, 9, real) * Math.min(1, this.left / 0.3);
    const length = this.beam.show(player, way, this.width, this.left);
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
