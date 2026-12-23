// lab.js – Nano-Labor in der Halle: hier liegen keine Anzüge, nur die Elektromagnete, aus denen sie wachsen
import * as THREE from 'three';
import { TOWER, VAULT } from './tower.js';

const NANO = 3; // Nummer des Nano-Anzugs in suits.js
const CORES = [
  { name: null, paint: null },
  { name: 'Firn', paint: { armor: 0xd5d8ea, trim: 0x5fb5ad, glow: 0x6fe6ff, visor: 0x6fe6ff } },
  { name: 'Aurora', paint: { armor: 0x14403c, trim: 0x8fe3c0, glow: 0x6dffb8, visor: 0x6dffb8 } },
  { name: 'Obsidian', paint: { armor: 0x16171d, trim: 0x5a5f70, glow: 0xb58cff, visor: 0xb58cff } },
  { name: 'Morgenrot', paint: { armor: 0xd9c7c4, trim: 0x6b4a6e, glow: 0xffa24d, visor: 0xffa24d } },
];
const X = -17.4;   // Reihe der Sockel
const Z = -24;     // Mitte der Reihe
const GAP = 2.5;
const HOVER = 1.42;

export function buildLab({ root, box, can, beam, add, block, toWorld, drawing, monitor, materials: { black, metal, frame, wall, ice, blue } }) {
  const length = GAP * 5 + 1.4;
  box(black, 8.4, 0.05, length, X + 2.6, 0.03, Z);
  for (const e of [-1, 1]) box(ice, 8.4, 0.05, 0.06, X + 2.6, 0.05, Z + e * length / 2);
  box(ice, 0.06, 0.05, length, X + 6.8, 0.05, Z);

  // Rückwand mit Lichtbahnen und Anzeigen
  box(wall, 0.4, 5.4, length, X - 2.1, 2.7, Z);
  block(X - 2.1, Z, 0.3, length / 2, -0.5, 5.4);
  for (let i = 0; i <= 10; i++) box(i % 2 ? blue : ice, 0.05, i % 2 ? 1.5 : 2.6, 0.07, X - 1.88, i % 2 ? 0.95 : 1.5, Z + (i / 10 - 0.5) * (length - 0.8));
  for (const e of [-1, 1]) {
    beam(frame, [X - 1.8, 0, Z + e * length / 2], [X - 1.4, 5.6, Z + e * length / 2], 0.4, 0.4);
    beam(frame, [X - 1.4, 5.5, Z + e * length / 2], [X + 1.6, 6, Z + e * length / 2], 0.25, 0.3);
  }
  box(frame, 0.3, 0.3, length, X + 1.6, 6, Z);
  box(ice, 0.12, 0.05, length - 0.6, X + 1.6, 5.83, Z);
  monitor('nano', 3.4, X - 1.85, 3.75, Z - 4.3, Math.PI / 2, false);
  monitor('nano', 3.4, X - 1.85, 3.75, Z + 4.3, Math.PI / 2, false);
  const sign = (text, size, w, h) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawing(w, h, (ctx, cw, ch) => {
    ctx.fillStyle = '#dcebff';
    ctx.font = `800 ${size}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2);
  }) });
  add(new THREE.PlaneGeometry(4.6, 0.86).rotateY(Math.PI / 2), sign('Nano-Labor', 72, 512, 96), X - 1.8, 3.9, Z);

  const dome = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.12, depthWrite: false });
  const cloud = new THREE.BufferGeometry();
  {
    const points = [];
    for (let i = 0; i < 150; i++) {
      const a = i * 2.399;
      const r = 0.24 + 0.13 * Math.abs(Math.sin(i * 12.9));
      points.push(Math.cos(a) * r, Math.sin(i * 0.61) * 0.2, Math.sin(a) * r);
    }
    cloud.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  }
  const cores = CORES.map(({ name, paint }, i) => {
    const z = Z + (i - 2) * GAP;
    can(black, 0.48, 0.14, X, 0.12, z);
    can(metal, 0.3, 0.9, X, 0.6, z);
    can(black, 0.46, 0.1, X, 1.06, z);
    block(X, z, 0.42, 0.42, -0.5, 1.6);
    const light = add(new THREE.RingGeometry(0.36, 0.42, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(), X, 1.12, z);
    // Standfläche davor in derselben Lichtfarbe
    add(new THREE.RingGeometry(0.62, 0.7, 6).rotateX(-Math.PI / 2), light.material, X + 1.75, 0.07, z);
    add(new THREE.SphereGeometry(0.43, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.6, 1), dome, X, 1.11, z);
    add(new THREE.PlaneGeometry(0.9, 0.225).rotateY(Math.PI / 2), sign(name ?? 'Polar', 60, 256, 64), X + 0.49, 0.72, z);
    const dust = new THREE.Points(cloud, new THREE.PointsMaterial({ size: 0.018, transparent: true, opacity: 0.8, depthWrite: false }));
    dust.position.set(X, HOVER, z);
    root.add(dust);
    const [wx, wz] = toWorld(X, z);
    const [sx, sz] = toWorld(X + 1.75, z);
    return {
      core: true, suit: NANO, name, paint, light, dust, parent: root, figure: null,
      local: new THREE.Vector3(X, HOVER, z), position: new THREE.Vector3(wx, VAULT.floor, wz),
      spot: new THREE.Vector3(sx, VAULT.floor + 0.055, sz), heading: TOWER.yaw - Math.PI / 2,
    };
  });
  const update = time => cores.forEach((core, i) => {
    core.dust.visible = core.figure.visible;
    core.dust.rotation.y = time * (0.6 + i * 0.07);
    core.figure.position.y = HOVER + Math.sin(time * 1.3 + i) * 0.03;
    core.figure.rotation.y = -Math.PI / 2 + Math.sin(time * 0.5 + i * 1.7) * 0.5;
  });
  return { cores, update };
}
