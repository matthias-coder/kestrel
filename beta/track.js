// track.js – was links und rechts der Startbahn steht: Ladespulen, Leitstände, Tanks und der Platz der Hulkbuster
import * as THREE from 'three';
import { SUITS } from './suits.js';
import { TOWER, VAULT } from './tower.js';

const COILS = [-13, -18.4, -29.6, -34]; // in der Mitte bleibt der Blick auf Reaktor und Hulkbuster frei
const BAY = { x: 17.4, z: -24, length: 13.5, step: 3.25, up: 0.55 };
const GIANTS = SUITS.flatMap((suit, i) => (suit.huge ? [i] : []));

export function buildTrack({ root, box, can, beam, add, block, toWorld, sign, monitor, materials: { black, metal, frame, wall, orange, paper, ice, lamp, blue } }) {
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

  // ---------- Rechts: Platz der Hulkbuster gegenüber dem Nano-Reaktor, Blick zur Startbahn ----------
  const { x: X, z: Z, length, step, up } = BAY;
  const stands = [];
  box(black, 8.4, 0.05, length, X - 2.4, 0.03, Z);
  for (const e of [-1, 1]) box(lamp, 8.4, 0.05, 0.06, X - 2.4, 0.05, Z + e * length / 2);
  box(lamp, 0.06, 0.05, length, X - 6.6, 0.05, Z);
  for (let i = 0; i < 14; i++) box(orange, 0.5, 0.02, 0.22, X - 3.1, 0.06, Z - length / 2 + 0.6 + i * 0.95, 0.7);
  // Rückwand mit Leuchtfeldern hinter jeder Figur
  const high = 6.6;
  box(wall, 0.4, high, length, X + 4.2, high / 2, Z);
  block(X + 4.2, Z, 0.3, length / 2, -0.5, high);
  box(frame, 0.5, 0.35, length + 0.4, X + 4.1, high, Z);
  // Schild vorn auf der Kranschiene
  box(black, 0.16, 1.1, 5.2, X - 1.62, high + 0.95, Z);
  for (const e of [-1, 1]) box(lamp, 0.2, 1.1, 0.07, X - 1.62, high + 0.95, Z + e * 2.6);
  add(new THREE.PlaneGeometry(4.9, 0.92).rotateY(-Math.PI / 2), sign('Hulkbuster', 78), X - 1.72, high + 0.95, Z);
  // Mittelpfeiler und Außenpfeiler tragen die Kranschiene
  for (const e of [-1, 0, 1]) {
    const z = Z + e * (length / 2 - 0.15);
    beam(frame, [X + 3.8, 0, z], [X + 3.6, high, z], 0.4, 0.4);
    beam(frame, [X + 3.6, high - 0.1, z], [X - 1.6, high + 0.2, z], 0.26, 0.32);
    box(lamp, 0.06, 4.6, 0.08, X + 3.57, 2.8, z);
  }
  box(frame, 0.32, 0.32, length, X - 1.6, high + 0.2, Z);
  box(orange, 0.34, 0.1, length, X - 1.6, high + 0.02, Z);
  box(lamp, 0.12, 0.05, length - 0.6, X - 1.6, high - 0.05, Z);
  const beamed = new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });

  GIANTS.forEach((suit, i) => {
    const z = Z + (i - (GIANTS.length - 1) / 2) * step * 2;
    // Zwei Stufen, darauf der Leuchtring
    can(black, 2.35, up * 0.5, X, up * 0.25, z);
    can(metal, 2.0, up * 0.5, X, up * 0.75 - 0.01, z);
    can(orange, 2.37, 0.06, X, up * 0.5, z);
    can(black, 1.8, 0.03, X, up, z);
    block(X, z, 1.75, 1.75, -0.5, up);
    const light = add(new THREE.RingGeometry(1.62, 1.76, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(), X, up + 0.03, z);
    const grips = [];
    // Leuchtfelder und Bildschirm an der Wand
    for (const e of [-1, 1]) {
      box(black, 0.12, 4.4, 0.7, X + 3.95, 2.9, z + e * 2.15);
      for (let n = 0; n < 7; n++) box(n % 3 ? blue : lamp, 0.05, 0.34, 0.46, X + 3.88, 1.05 + n * 0.62, z + e * 2.15);
      // Haltearme greifen seitlich an die Schultern, zusammengeklappt hinter dem Rücken
      beam(metal, [X + 3.8, 3.9, z + e * 1.5], [X + 2.3, 4.15, z + e * 1.7], 0.22, 0.26);
      const grip = new THREE.Group(); // schwenkt beim Einsteigen zur Seite
      grip.position.set(X + 2.32, 4.15, z + e * 1.7);
      root.add(grip);
      const reach = new THREE.Vector3(-1.27, -0.85, e * -0.35);
      const rod = add(new THREE.BoxGeometry(0.16, reach.length(), 0.2), orange, reach.x / 2, reach.y / 2, reach.z / 2, grip);
      rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), reach.clone().normalize());
      add(new THREE.SphereGeometry(0.15, 18, 12), metal, reach.x, reach.y, reach.z, grip);
      grips.push([grip, e]);
      add(new THREE.SphereGeometry(0.2, 18, 12), black, X + 2.32, 4.15, z + e * 1.7);
      // Strahler an der Schiene
      can(black, 0.16, 0.34, X - 1.5, high - 0.3, z + e * 1.2);
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 20), lamp, X - 1.5, high - 0.48, z + e * 1.2);
    }
    monitor(i ? 'wave' : 'gauges', 2.4, X + 3.9, 3.3, z, -Math.PI / 2, false);
    add(new THREE.CylinderGeometry(0.35, 1.7, high - up - 0.3, 32, 1, true), beamed, X, up + (high - up - 0.3) / 2, z);
    // Namensschild vorn am Sockel
    box(black, 0.25, 0.62, 1.9, X - 2.5, 0.31, z);
    add(new THREE.PlaneGeometry(1.75, 0.33).rotateY(-Math.PI / 2), sign(SUITS[suit].name, 80), X - 2.64, 0.36, z);
    const parent = new THREE.Group();
    parent.position.set(X, up, z);
    parent.rotation.y = Math.PI / 2;
    root.add(parent);
    const [wx, wz] = toWorld(X, z);
    const [px, pz] = toWorld(X - 3.35, z); // hier steigt man ein
    add(new THREE.RingGeometry(0.6, 0.7, 6).rotateX(-Math.PI / 2), light.material, X - 3.35, 0.075, z);
    stands.push({ suit, light, parent, local: new THREE.Vector3(), figure: null, wide: 1.7, position: new THREE.Vector3(wx, VAULT.floor + up, wz),
      heading: TOWER.yaw + Math.PI / 2, spot: new THREE.Vector3(px, VAULT.floor, pz),
      grip(k) { for (const [arm, e] of grips) arm.rotation.set(0, e * 1.15 * k, -0.5 * k); },
    });
  });
  // Werkzeugwagen zwischen den beiden
  box(orange, 0.9, 0.95, 1.1, X + 2.9, 0.6, Z);
  for (let i = 0; i < 4; i++) box(black, 0.03, 0.03, 0.9, X + 2.44, 0.32 + i * 0.2, Z);
  box(metal, 1, 0.06, 1.2, X + 2.9, 1.1, Z);
  block(X + 2.9, Z, 0.5, 0.6, -0.5, 1.15);

  const update = time => {
    for (const { material, z, color } of chase) {
      const wave = ((-z / 9 - time * 0.55) % 1 + 1) % 1; // hell vorn, klingt nach hinten aus
      material.color.copy(color).multiplyScalar(0.22 + 0.95 * wave ** 3);
    }
  };
  return { update, stands };
}
