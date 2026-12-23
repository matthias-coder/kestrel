// gadgets.js – Effekte und Helfer der Fähigkeiten: Blitze, Leuchtspuren und die Begleitdrohne
import * as THREE from 'three';
import { DAMAGE } from './combat.js';
import { buildDrone } from './dronemodels.js';

const ARC_LIFE = 0.35;
const BUDDY_RANGE = 90;
const SCALE = 0.32;
const rand = THREE.MathUtils.randFloatSpread;

// Gezackte oder gerade Leuchtlinien, die kurz nachglühen
export class Arcs {
  constructor(scene) {
    this.arcs = Array.from({ length: 12 }, () => {
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      const material = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const mesh = new THREE.InstancedMesh(geometry, material, 14);
      mesh.frustumCulled = false;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, life: 0 };
    });
    this.dummy = new THREE.Object3D();
  }

  // jag = Ausschlag der Zacken in Metern, 0 = gerade
  add(from, to, color, { jag = 3, width = 0.35 } = {}) {
    const arc = this.arcs.find(a => a.life <= 0);
    if (!arc) return;
    const count = jag ? arc.mesh.instanceMatrix.count : 1;
    let last = from.clone();
    for (let i = 1; i <= count; i++) {
      const next = from.clone().lerp(to, i / count);
      if (i < count) next.add(new THREE.Vector3(rand(jag), rand(jag), rand(jag)));
      this.dummy.position.copy(last).lerp(next, 0.5);
      this.dummy.scale.set(width, width, last.distanceTo(next));
      this.dummy.lookAt(next);
      this.dummy.updateMatrix();
      arc.mesh.setMatrixAt(i - 1, this.dummy.matrix);
      last = next;
    }
    arc.mesh.count = count;
    arc.mesh.instanceMatrix.needsUpdate = true;
    arc.mesh.material.color.set(color);
    arc.mesh.visible = true;
    arc.life = ARC_LIFE;
  }

  update(dt) {
    for (const { mesh } of this.arcs.filter(a => a.life > 0 && (a.life -= dt) <= 0)) mesh.visible = false;
    for (const { mesh, life } of this.arcs) if (life > 0) mesh.material.opacity = life / ARC_LIFE;
  }

  clear() { for (const arc of this.arcs) { arc.life = 0; arc.mesh.visible = false; } }
}

export class Buddy {
  constructor(scene, { player, world, sound, arcs }) {
    Object.assign(this, { player, world, sound, arcs, reload: 0 });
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
    if (!active) { group.visible = false; return; }
    if (!group.visible) {
      group.visible = true;
      group.position.copy(this.place());
      this.reload = 0.6;
    }
    // Bei hohem Tempo hinge sie sonst hinterher
    group.position.lerp(this.place(), 1 - Math.exp(-(6 + this.player.speed * 0.5) * dt));
    for (const blade of this.rotors) blade.rotation.y += dt * 40;
    const target = this.nearest();
    if (target) group.lookAt(target.group.position);
    else group.rotation.set(0, this.player.heading + Math.PI, 0);
    if ((this.reload -= dt) > 0 || !target) return;
    this.reload = 1;
    this.arcs.add(group.position, target.group.position, 0x6dffb8, { jag: 0, width: 0.14 });
    this.sound.play('shot', 0.5);
    this.world.hurt(target, DAMAGE.buddy);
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
