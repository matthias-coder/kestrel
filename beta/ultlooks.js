// ultlooks.js – Strahl und Kuppel der Ults, für die eigene Figur und für Mitspieler
import * as THREE from 'three';
import { SHIELD_RADIUS } from './missions.js';

export const BEAM_RANGE = 150;
const glowing = (opacity, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ transparent: true, opacity, side, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const rod = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const ball = new THREE.IcosahedronGeometry(1, 2);
const skin = new THREE.IcosahedronGeometry(SHIELD_RADIUS, 4);
const net = new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(SHIELD_RADIUS, 3));

export class Beam {
  constructor(scene) {
    this.core = new THREE.Mesh(rod, glowing(0.95));
    this.glow = new THREE.Mesh(rod, glowing(0.28, THREE.DoubleSide));
    this.flare = new THREE.Mesh(ball, glowing(0.7));
    this.group = new THREE.Group();
    this.group.add(this.core, this.glow, this.flare);
    this.group.visible = false;
    this.probe = new THREE.Vector3();
    scene.add(this.group);
  }

  // Vom Brustkern der Figur in Richtung way, bis etwas im Weg ist. Rückgabe: Länge
  show(player, way, width, time) {
    const { group, probe, core, glow, flare } = this;
    const from = group.position;
    player.waist.updateWorldMatrix(true, false);
    player.waist.localToWorld(from.set(0, 0.42, 0));
    let length = 1;
    while (length < BEAM_RANGE && !player.world.solid(probe.copy(from).addScaledVector(way, length))) length += 1;
    const thick = width * (1 + Math.sin(time * 60) * 0.12);
    group.visible = true;
    group.lookAt(probe.copy(from).add(way));
    core.scale.set(0.3 * thick, 0.3 * thick, length);
    glow.scale.set(0.85 * thick, 0.85 * thick, length);
    flare.position.z = length;
    flare.scale.setScalar((length < BEAM_RANGE ? 2 + length * 0.05 : 1) * thick);
    glow.material.color.set(player.suit.glow);
    flare.material.color.set(player.suit.glow);
    return length;
  }

  hide() { this.group.visible = false; }

  // Die Formen teilen sich alle, nur die Farben gehören zur Figur
  dispose() {
    this.group.removeFromParent();
    for (const part of this.group.children) part.material.dispose();
  }
}

export class Dome {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.add(new THREE.Mesh(skin, glowing(0.07, THREE.DoubleSide)),
      new THREE.LineSegments(net, new THREE.LineBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    this.group.visible = false;
    scene.add(this.group);
  }

  // fade 1 bis 0 kündigt das Ende an
  show(player, fade, dt) {
    const { group } = this;
    group.visible = true;
    group.position.copy(player.position).y += 1;
    group.rotation.y += dt * 0.25;
    group.children.forEach((part, i) => {
      part.material.color.set(player.suit.glow);
      part.material.opacity = (i ? 0.35 : 0.07) * fade;
    });
  }

  hide() { this.group.visible = false; }

  dispose() {
    this.group.removeFromParent();
    for (const part of this.group.children) part.material.dispose();
  }
}
