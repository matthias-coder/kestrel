// lab.js – Nano-Reaktor links neben der Startbahn: hier schwebt der eine Elektromagnet, aus dem der Nano-Anzug wächst
import * as THREE from 'three';
import { SUITS } from './suits.js';
import { TOWER, VAULT } from './tower.js';

const NANO = SUITS.findIndex(suit => suit.nano);
const X = -17.6;   // Mitte des Reaktors
const Z = -24;
const HOVER = 2;   // Höhe des Kerns
const LENGTH = 13.5;
const SIZE = 5.5;  // Vergrößerung des ausgestellten Kerns

export function buildLab({ root, box, can, beam, add, block, toWorld, sign, monitor, materials: { black, metal, frame, wall, orange, ice, blue } }) {
  // Alles, was hier leuchtet, nimmt die Lichtfarbe des Anzugs an
  const light = new THREE.MeshBasicMaterial();

  box(black, 8.4, 0.05, LENGTH, X + 2.6, 0.03, Z);
  for (const e of [-1, 1]) box(ice, 8.4, 0.05, 0.06, X + 2.6, 0.05, Z + e * LENGTH / 2);
  box(ice, 0.06, 0.05, LENGTH, X + 6.8, 0.05, Z);

  // Rückwand mit Lichtbahnen und Anzeigen
  box(wall, 0.4, 5.6, LENGTH, X - 2.3, 2.8, Z);
  block(X - 2.3, Z, 0.3, LENGTH / 2, -0.5, 5.6);
  for (let i = 0; i <= 12; i++) box(i % 2 ? blue : ice, 0.05, i % 2 ? 1.5 : 2.4, 0.07, X - 2.08, i % 2 ? 0.95 : 1.4, Z + (i / 12 - 0.5) * (LENGTH - 0.8));
  for (const e of [-1, 1]) {
    beam(frame, [X - 2, 0, Z + e * LENGTH / 2], [X - 1.6, 5.8, Z + e * LENGTH / 2], 0.4, 0.4);
    beam(frame, [X - 1.6, 5.7, Z + e * LENGTH / 2], [X + 1.4, 6.3, Z + e * LENGTH / 2], 0.25, 0.3);
    monitor('nano', 2.9, X - 2.05, 3.9, Z + e * 4.6, Math.PI / 2, false);
  }
  box(frame, 0.3, 0.3, LENGTH, X + 1.4, 6.3, Z);
  box(ice, 0.12, 0.05, LENGTH - 0.6, X + 1.4, 6.13, Z);
  add(new THREE.PlaneGeometry(4.2, 0.79).rotateY(Math.PI / 2), sign('Nano-Kern', 74), X - 2.05, 4.75, Z);

  // Plattform, Sockel und zwei Zangen, die das Magnetfeld halten
  can(metal, 2.5, 0.06, X, 0.06, Z);
  can(black, 2.38, 0.08, X, 0.07, Z);
  can(black, 0.95, 0.34, X, 0.25, Z);
  can(metal, 0.62, 0.3, X, 0.5, Z);
  can(orange, 0.66, 0.06, X, 0.44, Z);
  add(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 40), light, X, 0.67, Z);
  add(new THREE.RingGeometry(1.95, 2.05, 6).rotateX(-Math.PI / 2), light, X, 0.115, Z);
  block(X, Z, 0.95, 0.95, -0.5, 1.4);
  for (const e of [-1, 1]) {
    const at = (y, z) => [X - 0.35, y, Z + e * z];
    beam(black, at(0, 2.3), at(1.2, 2.6), 0.5, 0.42);
    beam(metal, at(1.1, 2.6), at(2.9, 2.35), 0.36, 0.32);
    beam(orange, at(2.8, 2.38), at(3.5, 1.7), 0.26, 0.24);
    block(X - 0.35, Z + e * 2.5, 0.35, 0.35, -0.5, 3);
    add(new THREE.CylinderGeometry(0.13, 0.2, 0.22, 20).rotateX(e * -Math.PI / 2), light, X, HOVER, Z + e * 2.15);
    beam(black, [X - 0.3, HOVER, Z + e * 2.5], [X, HOVER, Z + e * 2.2], 0.24);
    for (let k = 0; k < 4; k++) beam(black, [X - 0.5, 0.1 + k * 0.03, Z + e * (2.6 + k * 0.12)], [X - 2, 0.6 + k * 0.25, Z + e * (3 + k * 0.2)], 0.05); // Kabel
  }

  // Große Ringe um den Kern, gegenläufig
  const rings = [[1.8, 0.07, metal, 3], [1.66, 0.025, light, 3], [1.42, 0.045, orange, 4]].map(([r, tube, material, arcs]) => {
    const ring = new THREE.Group();
    ring.position.set(X, HOVER, Z);
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
    const spin = new THREE.Group();
    ring.add(spin);
    for (let i = 0; i < arcs; i++) add(new THREE.TorusGeometry(r, tube, 8, 28, Math.PI * 2 / arcs * 0.8).rotateZ(i * Math.PI * 2 / arcs), material, 0, 0, 0, spin);
    return spin;
  });
  // Feldstrahlen von den Zangen zum Kern
  const field = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.1, 1.6, 12, 1, true).rotateX(e * Math.PI / 2), field, X, HOVER, Z + e * 1.25);

  // Nanokristalle: Wolke um den Kern und in zwei Glasröhren
  const dustMaterial = new THREE.PointsMaterial({ size: 0.035, transparent: true, opacity: 0.85, depthWrite: false });
  const cloud = (count, place) => {
    const points = [];
    for (let i = 0; i < count; i++) points.push(...place(i, Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1));
    const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), dustMaterial);
    root.add(dust);
    return dust;
  };
  const swarm = cloud(420, (i, v) => { const a = i * 2.399; const r = 0.75 + v * 0.5; return [Math.cos(a) * r, Math.sin(i * 0.61) * 0.55, Math.sin(a) * r]; });
  swarm.position.set(X, HOVER, Z);
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.1, depthWrite: false });
  const tubes = [-1, 1].map(e => {
    const z = Z + e * 5;
    can(black, 0.8, 0.5, X - 0.6, 0.25, z);
    can(metal, 0.7, 0.12, X - 0.6, 0.55, z);
    can(black, 0.75, 0.4, X - 0.6, 3.5, z);
    can(metal, 0.12, 2.1, X - 0.6, 4.7, z);
    add(new THREE.CylinderGeometry(0.6, 0.6, 2.7, 32, 1, true), glass, X - 0.6, 1.95, z);
    for (const y of [0.63, 3.28]) add(new THREE.CylinderGeometry(0.58, 0.58, 0.03, 32), light, X - 0.6, y, z);
    block(X - 0.6, z, 0.75, 0.75, -0.5, 3.8);
    const dust = cloud(260, (i, v) => { const a = i * 0.21; const r = 0.12 + v * 0.36; return [Math.cos(a) * r, (i / 260 - 0.5) * 2.5, Math.sin(a) * r]; });
    dust.position.set(X - 0.6, 1.95, z);
    return dust;
  });

  // Standfläche davor
  add(new THREE.RingGeometry(0.68, 0.78, 6).rotateX(-Math.PI / 2), light, X + 3.4, 0.07, Z);

  const [wx, wz] = toWorld(X, Z);
  const [sx, sz] = toWorld(X + 3.4, Z);
  const core = {
    core: true, suit: NANO, light: { material: light }, parent: root, figure: null,
    local: new THREE.Vector3(X, HOVER, Z), position: new THREE.Vector3(wx, VAULT.floor, wz),
    spot: new THREE.Vector3(sx, VAULT.floor + 0.055, sz), heading: TOWER.yaw - Math.PI / 2,
  };
  const update = time => {
    dustMaterial.color.copy(light.color);
    field.color.copy(light.color);
    field.opacity = core.figure.visible ? 0.3 + Math.sin(time * 9) * 0.08 : 0;
    rings.forEach((spin, i) => { spin.rotation.z = time * [0.25, -0.6, 0.9][i]; });
    swarm.rotation.y = time * 0.7;
    swarm.scale.setScalar(core.figure.visible ? 1 : 0.55);
    tubes.forEach((dust, i) => { dust.rotation.y = time * (i ? -0.8 : 0.8); });
    core.figure.scale.setScalar(SIZE);
    core.figure.position.y = HOVER + Math.sin(time * 1.3) * 0.05;
    core.figure.rotation.y = -Math.PI / 2 + Math.sin(time * 0.5) * 0.35;
  };
  return { cores: [core], update };
}
