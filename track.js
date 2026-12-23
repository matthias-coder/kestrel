// track.js – was links und rechts der Startbahn steht: Ladespulen, Leitstände, Tanks und der Triebwerksprüfstand
import * as THREE from 'three';
import { VAULT } from './tower.js';

const COILS = [-13, -18.4, -29.6, -34]; // in der Mitte bleibt der Blick auf Reaktor und Prüfstand frei
const TEST = { x: 17.6, y: 2.35, z: -24 };

export function buildTrack({ root, box, can, beam, add, block, sign, monitor, materials: { black, metal, frame, wall, orange, paper, ice, lamp, blue } }) {
  // Lichter, die nacheinander zum Tor laufen: links kühl, rechts warm wie der Torrahmen
  const chase = [];
  const runner = (side, z) => {
    const material = new THREE.MeshBasicMaterial();
    chase.push({ material, z, color: side < 0 ? ice.color : lamp.color });
    return material;
  };

  for (const side of [-1, 1]) {
    const own = side < 0 ? ice : lamp;
    // ---------- Ladespulen, über Bodenleitungen mit der Bahn verbunden ----------
    for (const z of COILS) {
      const x = side * 9;
      const glow = runner(side, z);
      can(black, 0.8, 0.35, x, 0.175, z);
      can(metal, 0.68, 0.08, x, 0.39, z);
      can(metal, 0.24, 2.3, x, 1.5, z);
      for (let i = 0; i < 6; i++) {
        can(orange, 0.46, 0.13, x, 0.66 + i * 0.34, z);
        add(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 24), glow, x, 0.83 + i * 0.34, z);
      }
      can(black, 0.58, 0.22, x, 2.8, z);
      can(black, 0.3, 0.2, x, 3, z);
      add(new THREE.SphereGeometry(0.2, 20, 12), glow, x, 3.2, z);
      for (let i = 0; i < 3; i++) beam(frame, [x + Math.cos(i * 2.094) * 0.62, 0.35, z + Math.sin(i * 2.094) * 0.62], [x + Math.cos(i * 2.094) * 0.52, 2.8, z + Math.sin(i * 2.094) * 0.52], 0.07);
      block(x, z, 0.65, 0.65, -0.5, 3.1);
      box(black, 5, 0.05, 0.5, side * 5.85, 0.03, z);
      add(new THREE.BoxGeometry(4.9, 0.03, 0.1), glow, side * 5.85, 0.065, z);
    }

    // ---------- Warnstreifen und Lauflichter entlang der Bahn ----------
    for (let z = -10.5; z > VAULT.front + 0.8; z -= 0.9) box(orange, 0.55, 0.02, 0.2, side * 5.55, 0.05, z, side * 0.7);
    for (let z = -11.5; z > VAULT.front + 1; z -= 2.1) add(new THREE.BoxGeometry(0.1, 0.06, 1.1), runner(side, z), side * 3.65, 0.05, z);

    // ---------- Leitstand mit drei Bildschirmen ----------
    {
      const [x, z] = [side * 7, -15.6];
      box(black, 2.9, 0.8, 0.7, x, 0.4, z);
      box(metal, 3.1, 0.07, 0.95, x, 0.86, z + 0.08, 0, 0, 0.12);
      box(own, 3.1, 0.04, 0.04, x, 0.8, z + 0.56);
      for (let i = 0; i < 12; i++) box([ice, orange, metal, lamp][i % 4], 0.13, 0.05, 0.1, x - 1.25 + i * 0.225, 0.93, z + 0.25 + (i % 2) * 0.13);
      ['gauges', side < 0 ? 'nano' : 'plan', 'wave'].forEach((name, i) => monitor(name, 1.02, x + (i - 1) * 1.08, 1.5 + (i === 1 ? 0.12 : 0), z - 0.2 + (i === 1 ? -0.12 : 0), (1 - i) * 0.28, false));
      box(frame, 2.6, 0.08, 0.1, x, 1.05, z - 0.35);
      block(x, z, 1.5, 0.5, -0.5, 1.6);
    }

    // ---------- Stirnwand: Tanks mit Füllstand, Rohre zum Tor und große Anzeige ----------
    for (let i = 0; i < 4; i++) {
      const x = side * (12.2 + i * 2.5);
      can(i % 2 ? paper : metal, 0.85, 3.6, x, 2.2, -34.6);
      can(black, 0.95, 0.4, x, 0.2, -34.6);
      for (const y of [1.2, 3.3]) can(orange, 0.875, 0.09, x, y, -34.6);
      add(new THREE.SphereGeometry(0.85, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), i % 2 ? paper : metal, x, 4, -34.6);
      box(black, 0.24, 1.7, 0.06, x, 2.25, -33.74);
      const level = 0.7 + (i * 0.37 % 0.8);
      box(own, 0.13, level, 0.05, x, 1.45 + level / 2, -33.71);
      can(frame, 0.13, 0.9, x, 4.75, -34.6);
      block(x, -34.6, 0.85, 0.85, -0.5, 4.3);
    }
    can(frame, 0.17, 13.5, side * 13.2, 5.2, -34.6, Math.PI / 2);
    can(orange, 0.12, 13.5, side * 13.2, 5.65, -34.9, Math.PI / 2);
    for (let i = 0; i < 6; i++) can(metal, 0.24, 0.16, side * (7.4 + i * 2.4), 5.2, -34.6, Math.PI / 2);
    monitor(side < 0 ? 'radar' : 'plan', 7.4, side * 14.5, 9.4, -35.4, 0, false);
    for (const e of [-1, 1]) {
      box(own, 0.12, 4.9, 0.1, side * 14.5 + e * 4.05, 9.4, -35.35);
      box(frame, 0.3, 5.4, 0.3, side * 14.5 + e * 4.3, 9.4, -35.5);
    }

    // ---------- Hängende Lichtrahmen über beiden Seiten ----------
    for (const z of [-15, -24, -33]) {
      for (const e of [-1, 1]) {
        beam(frame, [side * 11 + e * 2.4, 11, z], [side * 11 + e * 2.4, VAULT.ceiling - VAULT.floor, z], 0.08);
        box(black, 0.22, 0.22, 3.4, side * 11 + e * 2.4, 11, z);
        box(own, 0.12, 0.04, 3.2, side * 11 + e * 2.4, 10.88, z);
        box(black, 4.9, 0.22, 0.22, side * 11, 11, z + e * 1.7);
        box(ice, 4.6, 0.04, 0.12, side * 11, 10.88, z + e * 1.7);
      }
    }
  }

  // ---------- Rechts: Triebwerksprüfstand gegenüber dem Nano-Reaktor ----------
  const { x: X, y: Y, z: Z } = TEST;
  const length = 13.5;
  box(black, 8.4, 0.05, length, X - 2.6, 0.03, Z);
  for (const e of [-1, 1]) box(lamp, 8.4, 0.05, 0.06, X - 2.6, 0.05, Z + e * length / 2);
  box(lamp, 0.06, 0.05, length, X - 6.8, 0.05, Z);
  box(wall, 0.4, 5.6, length, X + 4, 2.8, Z);
  block(X + 4, Z, 0.3, length / 2, -0.5, 5.6);
  for (let i = 0; i < 7; i++) box(metal, 0.3, 0.12, 4.4, X + 3.7, 0.9 + i * 0.45, Z, 0, -0.5); // Prallblech hinter dem Strahl
  for (const e of [-1, 1]) {
    beam(frame, [X + 3.7, 0, Z + e * length / 2], [X + 3.3, 5.8, Z + e * length / 2], 0.4, 0.4);
    beam(frame, [X + 3.3, 5.7, Z + e * length / 2], [X - 1.4, 6.3, Z + e * length / 2], 0.25, 0.3);
    monitor(e < 0 ? 'gauges' : 'wave', 2.9, X + 3.75, 3.9, Z + e * 4.6, -Math.PI / 2, false);
    for (let k = 0; k < 4; k++) box(k % 2 ? blue : lamp, 0.05, 1.5, 0.07, X + 3.77, 1.1, Z + e * (3.2 + k * 0.95));
  }
  box(frame, 0.3, 0.3, length, X - 1.4, 6.3, Z);
  box(lamp, 0.12, 0.05, length - 0.6, X - 1.4, 6.13, Z);
  add(new THREE.PlaneGeometry(4.2, 0.79).rotateY(-Math.PI / 2), sign('Triebwerk-Test', 62), X + 3.75, 5, Z);

  // Gondel mit Einlauf zur Startbahn
  const lie = geometry => geometry.rotateZ(Math.PI / 2); // Achse quer zur Bahn, oben wird zu -x
  const hull = new THREE.MeshStandardMaterial({ color: 0x39455c, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide });
  add(lie(new THREE.LatheGeometry([[1.05, -1.7], [1.35, -0.9], [1.6, 0], [1.68, 0.8], [1.6, 1.25], [1.45, 1.3], [1.42, 0.7]].map(p => new THREE.Vector2(...p)), 40)), hull, X, Y, Z);
  add(new THREE.TorusGeometry(1.53, 0.09, 12, 48).rotateY(Math.PI / 2), metal, X - 1.28, Y, Z);
  for (const [at, r] of [[0.1, 1.59], [0.9, 1.36]]) add(new THREE.TorusGeometry(r, 0.05, 8, 48).rotateY(Math.PI / 2), orange, X + at, Y, Z);
  add(new THREE.CircleGeometry(1.43, 40).rotateY(-Math.PI / 2), black, X - 0.35, Y, Z);
  add(lie(new THREE.CylinderGeometry(0.75, 0.98, 0.9, 32, 1, true)), new THREE.MeshStandardMaterial({ color: 0x8b6a52, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide }), X + 1.95, Y, Z);
  // Schaufelrad
  const fan = new THREE.Group();
  fan.position.set(X - 0.75, Y, Z);
  root.add(fan);
  {
    const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.12, 0.3), metal, 18);
    const rig = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2;
      rig.position.set(0, Math.cos(a) * 0.84, Math.sin(a) * 0.84);
      rig.rotation.set(a, 0.75, 0);
      rig.updateMatrix();
      blades.setMatrixAt(i, rig.matrix);
    }
    fan.add(blades);
    add(lie(new THREE.ConeGeometry(0.32, 0.55, 24)), orange, -0.2, 0, 0, fan);
    add(new THREE.BoxGeometry(0.04, 0.06, 0.24), lamp, -0.24, 0.17, 0, fan); // Marke, an der man die Drehung sieht
  }
  // Heißer Strahl nach hinten
  const plume = new THREE.MeshBasicMaterial({ color: 0xffa24d, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const jets = [[0.62, 1.7], [0.36, 1.2]].map(([r, l]) => add(lie(new THREE.ConeGeometry(r, l, 28, 1, true).rotateX(Math.PI).translate(0, -l / 2, 0)), plume, X + 1.9, Y, Z));
  add(new THREE.CircleGeometry(0.74, 32).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), X + 1.7, Y, Z);
  // Prüfbock mit Kraftmessern und Schläuchen
  for (const e of [-1, 1]) {
    for (const dx of [-0.75, 0.85]) {
      beam(frame, [X + dx, 0, Z + e * 1.9], [X + dx, Y - 0.2, Z + e * 1.6], 0.3);
      box(black, 0.8, 0.2, 0.8, X + dx, 0.1, Z + e * 1.9);
    }
    box(orange, 2.2, 0.22, 0.26, X, Y - 0.3, Z + e * 1.66);
    for (let k = 0; k < 4; k++) beam(black, [X + 0.6 + k * 0.12, Y - 0.6, Z + e * 1.35], [X + 1.5 + k * 0.3, 0.1, Z + e * (2.6 + k * 0.2)], 0.07);
    // Ersatztriebwerke auf Ständern
    const z = Z + e * 4.9;
    can(black, 0.8, 0.16, X + 0.6, 0.08, z);
    can(metal, 0.5, 1.1, X + 0.6, 1.2, z);
    can(orange, 0.53, 0.1, X + 0.6, 1.45, z);
    can(black, 0.4, 0.5, X + 0.6, 1.95, z);
    can(lamp, 0.3, 0.04, X + 0.6, 2.22, z);
    add(new THREE.CylinderGeometry(0.36, 0.66, 0.55, 28, 1, true), hull, X + 0.6, 0.44, z);
    block(X + 0.6, z, 0.65, 0.65, -0.5, 2.2);
  }
  block(X + 0.3, Z, 2, 2, -0.5, 4);

  const update = time => {
    fan.rotation.x = time * 7;
    jets.forEach((jet, i) => { jet.scale.x = 1 + Math.sin(time * (23 + i * 9)) * 0.07; });
    for (const { material, z, color } of chase) {
      const wave = ((-z / 9 - time * 0.55) % 1 + 1) % 1; // hell vorn, klingt nach hinten aus
      material.color.copy(color).multiplyScalar(0.22 + 0.95 * wave ** 3);
    }
  };
  return { update };
}
