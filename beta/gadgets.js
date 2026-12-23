// gadgets.js – Helfer der Fähigkeiten: die Begleitdrohne
import * as THREE from 'three';
import { DAMAGE } from './combat.js';
import { buildDrone } from './dronemodels.js';

const BUDDY_RANGE = 90;
const SCALE = 0.32;
const GLOW = 0x5fe6f0;

export class Buddy {
  constructor(scene, { player, world, sound, effects }) {
    Object.assign(this, { player, world, sound, effects, reload: 0, size: 0 });
    const { parts, rotors } = buildDrone('buddy');
    this.rotors = rotors;
    this.group = new THREE.Group();
    this.group.add(...parts);
    this.group.scale.setScalar(SCALE);
    this.group.visible = false;
    scene.add(this.group);
    this.spot = new THREE.Vector3();
  }

  // Neben der rechten Schulter
  place() {
    const { position, heading, time } = this.player;
    return this.spot.set(position.x + Math.cos(heading) * 2.2, position.y + 2.3 + Math.sin(time * 2) * 0.15, position.z - Math.sin(heading) * 2.2);
  }

  update(dt, active) {
    const { group } = this;
    if (!active) {
      if (group.visible && dt) this.warp();
      group.visible = false;
      return;
    }
    if (!group.visible) {
      group.visible = true;
      this.size = 0;
      group.position.copy(this.place());
      this.reload = 0.6;
      this.warp();
    }
    // Baut sich aus dem Lichtkreis auf
    this.size = Math.min(1, this.size + dt * 3);
    group.scale.setScalar(SCALE * (0.05 + 0.95 * this.size ** 0.5));
    // Bei hohem Tempo hinge sie sonst hinterher
    group.position.lerp(this.place(), 1 - Math.exp(-(6 + this.player.speed * 0.5) * dt));
    for (const blade of this.rotors) blade.rotation.y += dt * 40;
    const target = this.nearest();
    if (target) group.lookAt(target.group.position);
    else group.rotation.set(0, this.player.heading + Math.PI, 0);
    if ((this.reload -= dt) > 0 || !target) return;
    this.reload = 1;
    const goal = target.group.position;
    const way = goal.clone().sub(group.position).normalize();
    this.effects.arcs.add(group.position, goal, GLOW, { jag: 0, width: 0.55, life: 0.26 });
    this.effects.arcs.add(group.position, goal, GLOW, { jag: 0.8, width: 0.22, life: 0.2, forks: 0 });
    this.effects.muzzle(group.position, way, GLOW, 1.1);
    this.effects.boltHit(goal, GLOW);
    this.sound.play('shot', 0.5);
    this.world.hurt(target, DAMAGE.buddy);
  }

  // Lichtkreis beim Erscheinen und Verschwinden
  warp() {
    const { fx } = this.effects;
    const at = this.group.position;
    fx.spawn('glyph', at, { color: GLOW, from: 0.5, to: 1.7, life: 0.7, normal: THREE.Object3D.DEFAULT_UP, spin: 4 });
    fx.spawn('shock', at, { color: GLOW, from: 0.2, to: 1.5, life: 0.45 });
    this.effects.motes(at, GLOW, 18, { spread: 0.8, rise: 2, size: 0.18 });
  }

  nearest() {
    const { position } = this.group;
    return this.world.targets
      .filter(t => t.respawn <= 0 && !t.shield && t.group.position.distanceTo(position) < BUDDY_RANGE)
      .sort((a, b) => a.group.position.distanceTo(position) - b.group.position.distanceTo(position))
      .find(t => this.sees(t));
  }

  sees({ group: { position: goal }, radius }) {
    const from = this.group.position;
    const distance = from.distanceTo(goal);
    const p = new THREE.Vector3();
    for (let d = 1; d < distance - radius; d += 2) if (this.world.solid(p.lerpVectors(from, goal, d / distance))) return false;
    return true;
  }
}
