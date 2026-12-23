// dronemodels.js – Modelle der Stadtdrohnen: gepanzerte Teile mit gemalten Platten, Leuchtlinien und Rotoren. Vorn ist +z
import * as THREE from 'three';
import { DRONES } from './combat.js';

const { PI } = Math;

// ---------- Panzerplatten ----------

// Zwei Bilder aus derselben Zeichnung: Farbe und Leuchtlinien
function plating(base, seed) {
  const SIZE = 512;
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const [paint, light] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }).getContext('2d'));
  const tint = new THREE.Color(base);
  const shade = k => `#${tint.clone().multiplyScalar(k).getHexString()}`;
  light.fillStyle = '#000';
  light.fillRect(0, 0, SIZE, SIZE);
  // Fläche immer wieder teilen, so entstehen ungleich große Platten
  const plates = [];
  const split = (x, y, w, h, depth) => {
    if (depth === 0 || (depth < 3 && random() < 0.25)) { plates.push([x, y, w, h]); return; }
    const cut = 0.32 + random() * 0.36;
    if (w > h) { split(x, y, w * cut, h, depth - 1); split(x + w * cut, y, w * (1 - cut), h, depth - 1); }
    else { split(x, y, w, h * cut, depth - 1); split(x, y + h * cut, w, h * (1 - cut), depth - 1); }
  };
  split(0, 0, SIZE, SIZE, 5);
  plates.forEach(([x, y, w, h], i) => {
    paint.fillStyle = shade(1 + random() * 0.6);
    paint.fillRect(x, y, w, h);
    paint.fillStyle = 'rgb(255 255 255 / .2)'; // Lichtkante oben und links
    paint.fillRect(x + 4, y + 4, w - 8, 3);
    paint.fillRect(x + 4, y + 4, 3, h - 8);
    paint.strokeStyle = '#0a0c14';
    paint.lineWidth = 6;
    paint.strokeRect(x, y, w, h);
    paint.fillStyle = 'rgb(8 10 16 / .8)';
    for (const [px, py] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) {
      paint.beginPath();
      paint.arc(x + px, y + py, 3.5, 0, 7);
      paint.fill();
    }
    if (i % 5 === 1) { // Lüftungsschlitze
      for (let k = 0.3; k < 0.75; k += 0.12) paint.fillRect(x + w * 0.25, y + h * k, w * 0.5, 5);
    } else if (i % 5 === 3) { // Leuchtstreifen
      light.fillStyle = '#fff';
      if (w > h) light.fillRect(x + w * 0.2, y + h / 2 - 5, w * 0.6, 10);
      else light.fillRect(x + w / 2 - 5, y + h * 0.2, 10, h * 0.6);
    }
  });
  paint.strokeStyle = 'rgb(255 255 255 / .16)'; // Kratzer
  paint.lineWidth = 1.5;
  for (let i = 0; i < 45; i++) {
    const [x, y] = [random() * SIZE, random() * SIZE];
    paint.beginPath();
    paint.moveTo(x, y);
    paint.lineTo(x + random() * 50 - 25, y + random() * 30);
    paint.stroke();
  }
  return [paint, light].map((ctx, i) => {
    const texture = new THREE.CanvasTexture(ctx.canvas);
    if (!i) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

function skin(base, glow, seed) {
  const [map, emissiveMap] = plating(base, seed);
  return new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: glow, emissiveIntensity: 1.6, roughness: 0.5, metalness: 0.25, flatShading: true });
}

// ---------- Bauteile ----------

const place = (geometry, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) => geometry.applyMatrix4(
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const box = (w, h, d, at, turn) => place(new THREE.BoxGeometry(w, h, d), at, turn);
const tube = (front, back, length, sides, at, turn) => place(new THREE.CylinderGeometry(front, back, length, sides).rotateX(PI / 2), at, turn); // liegt längs, front zeigt nach +z
const disc = (top, bottom, height, sides, at, turn) => place(new THREE.CylinderGeometry(top, bottom, height, sides), at, turn);
const hoop = (radius, thick, at, turn = [PI / 2, 0, 0]) => place(new THREE.TorusGeometry(radius, thick, 6, 24), at, turn);
const ball = (radius, at) => place(new THREE.IcosahedronGeometry(radius, 2), at);
const pair = make => [make(1), make(-1)];

// Flacher Flügel aus einem Umriss [x, z], side spiegelt ihn
function wing(points, thick, side, y) {
  const shape = new THREE.Shape((side > 0 ? points : [...points].reverse()).map(([x, z]) => new THREE.Vector2(x * side, -z)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(-PI / 2).translate(0, y, 0);
  const { uv } = geometry.attributes; // Umrissmaße in Metern auf die Textur strecken
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
  return geometry;
}

// Alle Teile eines Materials in einem Netz, sonst wären es Dutzende Zeichenaufrufe
export function merge(parts) {
  const flat = parts.flat().map(part => (part.index ? part.toNonIndexed() : part));
  const merged = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const data = new Float32Array(flat.reduce((sum, g) => sum + g.attributes[name].array.length, 0));
    let offset = 0;
    for (const g of flat) { data.set(g.attributes[name].array, offset); offset += g.attributes[name].array.length; }
    merged.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  return merged;
}

const rotor = radius => merge([0, 1, 2].map(i => box(radius * 0.95, 0.05, 0.26, [Math.cos(i * 2.094) * radius * 0.48, 0, -Math.sin(i * 2.094) * radius * 0.48], [0.2, i * 2.094, 0])));

// body = dunkle Struktur, plate = farbige Panzerung, glow = Licht, eye = Leuchtauge, das vor dem Schuss wächst
const PLANS = {
  // Kleine Kameradrohne mit vier Rotoren
  scout: {
    colors: [0x4b4666, 0xb05a9c],
    body: () => [
      disc(1.05, 0.75, 0.9, 8), tube(0.62, 0.72, 0.7, 10, [0, -0.1, 1]),
      ...[1, 3, 5, 7].map(i => box(0.28, 0.22, 2, [Math.sin(i * PI / 4) * 1.5, 0.1, Math.cos(i * PI / 4) * 1.5], [0, i * PI / 4, 0])),
      ...[1, 3, 5, 7].map(i => disc(0.2, 0.28, 0.5, 8, [Math.sin(i * PI / 4) * 2.3, 0.15, Math.cos(i * PI / 4) * 2.3])),
      ...pair(s => box(0.12, 0.8, 0.12, [s * 0.5, -0.75, -0.3], [0, 0, s * 0.35])),
    ],
    plate: () => [
      disc(0.6, 1.15, 0.4, 8, [0, 0.6, 0]), box(0.5, 0.35, 1.2, [0, 0.75, -0.6], [0.2, 0, 0]),
      ...[1, 3, 5, 7].map(i => hoop(1.02, 0.13, [Math.sin(i * PI / 4) * 2.3, 0.2, Math.cos(i * PI / 4) * 2.3])),
    ],
    glow: () => [hoop(0.62, 0.07, [0, -0.1, 1.36], [0, 0, 0]), box(0.16, 0.1, 0.5, [0, 0.95, -0.7], [0.2, 0, 0])],
    eye: [0.3, [0, -0.1, 1.25]],
    rotors: [0.95, [1, 3, 5, 7].map(i => [Math.sin(i * PI / 4) * 2.3, 0.35, Math.cos(i * PI / 4) * 2.3])],
  },
  // Schlanker Abfangjäger mit vorgepfeilten Flügeln und zwei Kanonen
  hunter: {
    colors: [0x3d4150, 0xe08a2c],
    body: () => [
      tube(0.35, 0.95, 3.4, 6, [0, 0, 1]), tube(0.95, 0.7, 2, 6, [0, 0, -1.6]),
      ...pair(s => tube(0.42, 0.5, 2.2, 8, [s * 1.15, -0.1, -1.4])),
      ...pair(s => tube(0.11, 0.15, 2.6, 8, [s * 1.35, -0.4, 1.3])),
      ...pair(s => box(0.3, 0.36, 1, [s * 1.35, -0.38, 0.2])),
    ],
    plate: () => [
      ...pair(s => wing([[0.6, 0.6], [3.5, 2], [3.7, 1.3], [2.4, -1.5], [0.6, -1.9]], 0.16, s, -0.1)),
      ...pair(s => box(0.14, 1.5, 1.3, [s * 1, 0.8, -2], [-0.45, 0, -s * 0.45])),
      box(0.75, 0.28, 2.6, [0, 0.72, -0.5], [0.12, 0, 0]), box(0.55, 0.22, 1.3, [0, 0.5, 1.4], [0.2, 0, 0]),
    ],
    glow: () => [
      ...pair(s => tube(0.38, 0.38, 0.12, 12, [s * 1.15, -0.1, -2.52])), tube(0.45, 0.45, 0.12, 12, [0, 0, -2.62]),
      ...pair(s => box(0.1, 0.12, 0.9, [s * 3.55, -0.02, 1.6], [0, s * 0.2, 0])),
      ...pair(s => box(0.08, 0.1, 0.9, [s * 0.5, 0.25, 1.6], [0, -s * 0.18, 0])),
    ],
    eye: [0.24, [0, 0.05, 2.62]],
  },
  // Fliegende Festung: Sechskantrumpf, zwei Hubturbinen, drei Kanonen
  breaker: {
    colors: [0x43414d, 0xb8352f],
    body: () => [
      disc(2.1, 1.7, 1.5, 6), disc(1.4, 0.8, 0.8, 6, [0, -1.1, 0]),
      ...[-1, 0, 1].map(i => tube(0.24, 0.32, 2.2, 10, [i * 0.95, -0.75, 2.3])),
      ...[-1, 0, 1].map(i => tube(0.36, 0.36, 0.4, 10, [i * 0.95, -0.75, 3.3])),
      ...pair(s => box(1.6, 0.5, 0.9, [s * 2.5, 0.1, 0])),
      ...pair(s => disc(0.35, 0.45, 0.8, 10, [s * 3.9, 0.15, 0])),
      ...pair(s => tube(0.4, 0.55, 1, 8, [s * 0.9, 0.2, -2.1])),
    ],
    plate: () => [
      disc(1.2, 2.2, 0.6, 6, [0, 1.05, 0]), box(2.4, 1, 0.5, [0, 0.35, 1.85], [-0.3, 0, 0]),
      ...pair(s => box(1, 1.3, 2.2, [s * 1.95, 0.45, 0.1], [0, 0, s * 0.3])),
      ...pair(s => place(new THREE.CylinderGeometry(1.5, 1.35, 0.9, 16, 1, true), [s * 3.9, 0.1, 0])),
      ...pair(s => hoop(1.48, 0.16, [s * 3.9, 0.55, 0])), ...pair(s => hoop(1.34, 0.14, [s * 3.9, -0.35, 0])),
      box(0.3, 0.9, 1.6, [0, 1.6, -0.7], [-0.3, 0, 0]),
    ],
    glow: () => [
      ...[-1, 0, 1].map(i => tube(0.17, 0.17, 0.08, 10, [i * 0.95, -0.75, 3.52])),
      ...pair(s => hoop(1.2, 0.07, [s * 3.9, -0.42, 0])), ...pair(s => box(0.7, 0.12, 0.1, [s * 0.85, 0.72, 2.02], [0, 0, s * 0.35])),
      ...pair(s => tube(0.4, 0.4, 0.1, 10, [s * 0.9, 0.2, -2.62])),
    ],
    eye: [0.3, [0, 0.3, 2.12]],
    rotors: [1.25, [[3.9, 0.35, 0], [-3.9, 0.35, 0]]],
  },
};

PLANS.buddy = { ...PLANS.scout, colors: [0x3f5560, 0x4fb8c7], color: '#5fe6f0' };

const kits = {};
function kit(kind) {
  const plan = PLANS[kind];
  const color = plan.color ?? DRONES[kind].color;
  const steel = new THREE.MeshStandardMaterial({ color: 0x20232e, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
  const light = new THREE.MeshBasicMaterial({ color });
  const [body, plate] = plan.colors.map((base, i) => skin(base, color, 77 + i * 31));
  plate.side = THREE.DoubleSide; // Turbinenmantel ist innen offen
  return {
    fixed: [[merge(plan.body()), body], [merge(plan.plate()), plate], [merge(plan.glow()), light]],
    eye: [ball(plan.eye[0]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.2) }), plan.eye[1]],
    rotor: plan.rotors && [rotor(plan.rotors[0]), steel, plan.rotors[1]],
  };
}

// Geometrie und Material teilen sich alle Drohnen einer Art
export function buildDrone(kind) {
  const { fixed, eye, rotor: blades } = kits[kind] ??= kit(kind);
  const mesh = (geometry, material, at = [0, 0, 0]) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(...at);
    return part;
  };
  const lens = mesh(...eye);
  const rotors = blades ? blades[2].map(at => mesh(blades[0], blades[1], at)) : [];
  return { parts: [...fixed.map(([geometry, material]) => mesh(geometry, material)), lens, ...rotors], eye: lens, rotors };
}
