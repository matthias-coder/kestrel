// hall.js – die Anzughalle unter dem Turm: Regalwand, Podest, Werkbänke und Startbahn
import * as THREE from 'three';
import { TOWER, VAULT } from './tower.js';
import { PROFILE } from './launch.js';
import { buildRig } from './rig.js';
import { buildLab } from './lab.js';
import { buildTrack } from './track.js';

const { lerp } = THREE.MathUtils;
const H = VAULT.ceiling - VAULT.floor;
const CELL = 3.1;      // Breite eines Regalfachs
const LEVEL = 5.9;     // Abstand der Regalreihen
const FOLD = 0.42;     // so weit knicken die Flügel der Regalwand nach hinten
const RACK = 18;       // Abstand der Regalkante vom Podest

// Sonderlackierungen, suit = Nummer in suits.js
const PAINTS = [
  { suit: 0, name: 'Nordlicht', colors: { armor: 0x2a3350, trim: 0x9fe0c8, glow: 0x6dffb8, visor: 0x6dffb8 } },
  { suit: 1, name: 'Glut', colors: { armor: 0x2b2626, trim: 0x8a5a3c, glow: 0xffa24d, visor: 0xffa24d } },
  { suit: 2, name: 'Nachtflug', colors: { armor: 0x1d1f27, trim: 0x54468f, glow: 0xb58cff, visor: 0xb58cff } },
  { suit: 0, name: 'Brandung', colors: { armor: 0x2f6f9a, trim: 0xe6dfd0, glow: 0x6fe6ff, visor: 0x6fe6ff } },
  { suit: 4, name: 'Dämmerung', colors: { armor: 0x54468f, trim: 0xd5d8ea, glow: 0xff9be6, visor: 0xff9be6 } },
  { suit: 1, name: 'Moos', colors: { armor: 0x3f5b3a, trim: 0xb9a684, glow: 0x6fe6ff, visor: 0x6fe6ff } },
  { suit: 2, name: 'Lagune', colors: { armor: 0x3f8a78, trim: 0xe6dfd0, glow: 0xf2f6ff, visor: 0xf2f6ff } },
];
// Belegung [Reihe, Fach]: unten die Werksanzüge, darüber die Lackierungen
// Der Nano-Anzug (null) steht nicht im Regal, sein Kern schwebt im Reaktor, siehe lab.js
const FACTORY = [[0, 0], [0, -1], [0, 1], null, [0, 2], [0, -2], [0, 3], [0, -3]];
const SPECIAL = [[3, 0], [3, -1], [3, 2], [2, -1], [2, 1], [1, 0], [1, -2]];

function drawing(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Rückwand eines Fachs: senkrechte Lichtbahnen
const curtain = bright => drawing(128, 192, (ctx, w, h) => {
  ctx.fillStyle = bright ? '#dfe9ff' : '#0c1220';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const v = Math.abs(Math.sin(i * 12.9) * 43758.5) % 1;
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, bright ? '#fff' : `rgb(175 205 255 / ${0.5 + v * 0.45})`);
    fade.addColorStop(0.55, bright ? 'rgb(255 255 255 / .6)' : `rgb(100 135 210 / ${0.25 + v * 0.3})`);
    fade.addColorStop(1, bright ? 'rgb(170 195 240 / .7)' : 'rgb(40 60 110 / .1)');
    ctx.fillStyle = fade;
    ctx.fillRect(i * 8 + 1, 0, 6, h);
  }
});

// Bildschirminhalte, alle selbst gezeichnet
const DISPLAYS = {
  // Anzugplan mit Maßlinien
  plan(ctx, w, h) {
    ctx.strokeStyle = 'rgb(88 196 255 / .18)';
    for (let i = 0; i < w; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    ctx.strokeStyle = '#8fdcff';
    ctx.lineWidth = 2;
    for (const [cx, side] of [[w * 0.3, 0], [w * 0.68, 1]]) {
      const shape = points => { ctx.beginPath(); points.forEach(([x, y]) => ctx.lineTo(cx + x, y)); ctx.closePath(); ctx.stroke(); };
      shape([[-9, 24], [9, 24], [11, 38], [6, 48], [-6, 48], [-11, 38]]);
      if (side) { shape([[-12, 54], [10, 54], [13, 92], [-9, 108]]); shape([[-8, 112], [8, 112], [6, 168], [10, 226], [-10, 226]]); shape([[-5, 58], [5, 58], [7, 126], [-4, 126]]); continue; }
      shape([[-25, 54], [25, 54], [18, 100], [-18, 100]]);
      for (const s of [-1, 1]) { shape([[s * 28, 54], [s * 40, 60], [s * 43, 128], [s * 33, 128]]); shape([[s * 3, 106], [s * 19, 106], [s * 17, 166], [s * 16, 226], [s * 4, 226]]); }
      ctx.beginPath(); ctx.arc(cx, 72, 7, 0, 7); ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = '#ffcf94';
    ctx.strokeStyle = '#ffcf94';
    ctx.font = '600 11px Consolas, monospace';
    [['KERN 98 %', 72], ['ARM L 1.4 kN', 118], ['KNIE 0.3 mm', 166], ['SOHLE 2 x 9 kN', 216]].forEach(([label, y]) => {
      ctx.beginPath(); ctx.moveTo(w * 0.3 + 46, y); ctx.lineTo(w * 0.5, y); ctx.stroke();
      ctx.fillText(label, w * 0.8, y);
    });
  },
  wave(ctx, w, h) {
    ['#58c4ff', '#ffcf94', '#b58cff'].forEach((color, row) => {
      const y = h * (0.2 + row * 0.3);
      ctx.strokeStyle = 'rgb(255 255 255 / .15)';
      ctx.strokeRect(8, y - 32, w - 16, 64);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) { const t = x / w * Math.PI * 2; ctx.lineTo(x, y + Math.sin(t * (3 + row * 2)) * 14 + Math.sin(t * 11 + row) * 8); }
      ctx.stroke();
    });
  },
  radar(ctx, w, h) {
    ctx.strokeStyle = '#58c4ff';
    const [cx, cy] = [h / 2, h / 2];
    for (const r of [0.14, 0.28, 0.42]) { ctx.beginPath(); ctx.arc(cx, cy, h * r, 0, 7); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - h * 0.45, cy); ctx.lineTo(cx + h * 0.45, cy); ctx.moveTo(cx, cy - h * 0.45); ctx.lineTo(cx, cy + h * 0.45); ctx.stroke();
    ctx.fillStyle = 'rgb(88 196 255 / .28)';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, h * 0.42, -1.3, -0.5); ctx.fill();
    ctx.fillStyle = '#ffcf94';
    for (const [x, y] of [[0.2, -0.24], [-0.3, 0.1], [0.08, 0.3], [-0.12, -0.16]]) ctx.fillRect(cx + x * h, cy + y * h, 6, 6);
    ctx.font = '600 14px Consolas, monospace';
    ['HUDSON', 'EAST RIVER', 'UPTOWN', 'WIND 4 m/s', 'SICHT 9 km'].forEach((line, i) => { ctx.fillStyle = i % 2 ? '#8fdcff' : '#fff'; ctx.fillText(line, h + 18, 46 + i * 36); });
  },
  code(ctx, w, h) {
    ctx.font = '13px Consolas, monospace';
    const words = ['schub', 'kern', 'pumpe', 'ventil', 'lage', 'druck', 'takt', 'servo'];
    for (let i = 0; i < 16; i++) {
      const k = i * 7 % 8;
      ctx.fillStyle = i % 5 === 0 ? '#ffcf94' : '#7fd3ff';
      ctx.fillText(`${String(i * 37 % 100).padStart(2, '0')}  ${words[k]}.${words[(k + 3) % 8]} = ${(Math.sin(i * 5) * 50 + 50).toFixed(2)}`, 14 + (i % 3) * 14, 14 + i * h / 16);
      ctx.fillStyle = i % 4 ? '#2f6f9a' : '#6dffb8';
      ctx.fillRect(w - 70, 6 + i * h / 16, 10 + (i * 29 % 46), 6);
    }
  },
  // Kristallgitter, das aus einem Kern wächst
  nano(ctx, w, h) {
    const size = 15;
    for (let row = -9; row <= 9; row++) {
      for (let k = -13; k <= 13; k++) {
        const x = w / 2 + (k + (row % 2 ? 0.5 : 0)) * size * 1.73;
        const y = h / 2 + row * size * 1.5;
        const d = Math.hypot(x - w / 2, y - h / 2) / (w * 0.42);
        const v = Math.abs(Math.sin(row * 41.3 + k * 17.9) * 4375.5) % 1;
        if (d + v * 0.45 > 1) continue;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.sin(i * Math.PI / 3) * size * 0.88, y + Math.cos(i * Math.PI / 3) * size * 0.88);
        ctx.closePath();
        ctx.fillStyle = `rgb(111 230 255 / ${0.55 * (1 - d) + v * 0.12})`;
        ctx.fill();
        ctx.strokeStyle = `rgb(143 220 255 / ${1 - d * 0.75})`;
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#eaffff';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 17, 0, 7); ctx.fill();
  },
  gauges(ctx, w, h) {
    for (let i = 0; i < 6; i++) {
      const [x, y] = [w * (0.18 + (i % 3) * 0.32), h * (i < 3 ? 0.28 : 0.74)];
      const v = 0.35 + (i * 0.37 % 0.6);
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgb(255 255 255 / .14)';
      ctx.beginPath(); ctx.arc(x, y, 40, 2.4, 7.02); ctx.stroke();
      ctx.strokeStyle = i % 4 === 1 ? '#ffcf94' : '#58c4ff';
      ctx.beginPath(); ctx.arc(x, y, 40, 2.4, 2.4 + 4.62 * v); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '700 20px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(v * 100), x, y + 7);
    }
  },
};
const display = name => {
  const texture = drawing(384, 240, (ctx, w, h) => {
    ctx.fillStyle = '#071527';
    ctx.fillRect(0, 0, w, h);
    DISPLAYS[name](ctx, w, h);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

export function buildHall(world) {
  const std = (color, roughness = 0.7, metalness = 0.3) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const glowing = color => new THREE.MeshBasicMaterial({ color });
  const wall = std(0x232733, 0.8);
  const frame = std(0x4a5164, 0.5, 0.5);
  const black = std(0x15171d, 0.45, 0.4);
  const metal = std(0x7c8598, 0.4, 0.6);
  const paper = std(0x9299a8, 0.85, 0.05);
  const orange = std(0xb8682c, 0.6);
  const blue = glowing(0x2f55d8);
  const ice = glowing(0xbfe0ff);
  const lamp = glowing(0xffd79c);

  const root = new THREE.Group();
  root.position.set(VAULT.x, VAULT.floor, VAULT.z);
  root.rotation.y = TOWER.yaw;
  world.scene.add(root);

  // Alle Quader und Zylinder je Material in einem einzigen Netz sammeln
  const lots = new Map();
  const cans = new Map();
  const place = (material, matrix, into = lots) => {
    if (!into.has(material)) into.set(material, []);
    into.get(material).push(matrix);
  };
  const turn = new THREE.Euler();
  const box = (material, w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) => place(material, new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(turn.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(w, h, d)
  ));
  const can = (material, r, h, x, y, z, rz = 0, ry = 0) => place(material, new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(turn.set(0, ry, rz, 'YXZ')), new THREE.Vector3(r * 2, h, r * 2)
  ), cans);
  const beam = (material, from, to, w, d = w) => {
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const length = way.length();
    place(material, new THREE.Matrix4().compose(
      a.addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), new THREE.Vector3(w, length, d)
    ));
  };
  const add = (geometry, material, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  // Kollisionsquader in Hallenkoordinaten, Höhen über dem Hallenboden
  const c = Math.cos(TOWER.yaw);
  const s = Math.sin(TOWER.yaw);
  const toWorld = (x, z) => [VAULT.x + x * c + z * s, VAULT.z - x * s + z * c];
  const block = (x, z, hx, hz, bottom, top, angle = 0) => {
    const [wx, wz] = toWorld(x, z);
    world.boxes.push({ x: wx, z: wz, angle: TOWER.yaw + angle, hx, hz, bottom: VAULT.floor + bottom, top: VAULT.floor + top });
  };

  // ---------- Hülle: schräge Wände mit Fachwerk ----------
  const depth = VAULT.back - VAULT.front;
  const middle = (VAULT.back + VAULT.front) / 2;
  const slope = Math.atan((VAULT.wide - VAULT.narrow) / H);
  const at = y => lerp(VAULT.wide, VAULT.narrow, y / H);
  {
    const shape = new THREE.Shape([[-30, VAULT.front], [30, VAULT.front], [30, VAULT.back], [-30, VAULT.back]].map(([x, z]) => new THREE.Vector2(x, -z)));
    shape.holes.push(new THREE.Path().absarc(0, 0, 2.4, 0, Math.PI * 2, true));
    add(new THREE.ShapeGeometry(shape, 32).rotateX(-Math.PI / 2), std(0x343946, 0.55, 0.2), 0, 0, 0);
  }
  box(wall, 60, 0.5, depth, 0, H + 0.25, middle);
  box(wall, 60, H, 0.5, 0, H / 2, VAULT.back + 0.25);
  // Stirnwand mit Tor zur Startbahn
  {
    const shape = new THREE.Shape([[-30, 0], [30, 0], [30, H], [-30, H]].map(p => new THREE.Vector2(...p)));
    shape.holes.push(new THREE.Path([...PROFILE].reverse().map(p => new THREE.Vector2(...p))));
    add(new THREE.ShapeGeometry(shape), wall, 0, 0, VAULT.front);
  }
  for (const side of [-1, 1]) {
    box(wall, 0.5, H / Math.cos(slope) + 1, depth, side * (at(H / 2) + 0.3), H / 2, middle, 0, side * slope);
    const inside = (y, z) => [side * (at(y) - 0.25), y, z];
    const step = depth / 5;
    for (let i = 0; i <= 5; i++) {
      const z = VAULT.front + i * step;
      beam(frame, inside(0, z), inside(H, z), 0.55, 0.7);
      if (i === 5) continue;
      for (const y of [H * 0.36, H * 0.72]) beam(frame, inside(y, z), inside(y, z + step), 0.3);
      const levels = [0, H * 0.36, H * 0.72, H];
      for (let k = 0; k < 3; k++) {
        const flip = (i + k) % 2 ? step : 0;
        beam(frame, inside(levels[k], z + flip), inside(levels[k + 1], z + step - flip), 0.22);
      }
    }
    for (let i = 0; i < 5; i++) box(ice, 0.12, 0.12, 0.5, side * (at(H * 0.72) - 0.5), H * 0.72 + 0.3, VAULT.front + (i + 0.5) * step);
  }
  for (let i = 1; i < 6; i++) box(frame, 32, 0.8, 0.6, 0, H - 0.5, VAULT.front + i * depth / 6);

  // ---------- Regalwand: vier Reihen, die vordere Kante zeigt zum Podest ----------
  const dim = new THREE.MeshBasicMaterial({ map: curtain(false) });
  const bright = new THREE.MeshBasicMaterial({ map: curtain(true) });
  const back = new THREE.PlaneGeometry(CELL - 0.25, 4.3).rotateY(Math.PI);
  const pane = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.07, depthWrite: false });
  const stands = [];
  const jobs = new Map();
  FACTORY.forEach((place, suit) => { if (place) jobs.set(place.join('/'), { suit, name: null, paint: null }); });
  SPECIAL.forEach(([row, k], i) => jobs.set(`${row}/${k}`, { suit: PAINTS[i].suit, name: PAINTS[i].name, paint: PAINTS[i].colors }));
  for (let row = 0; row < 4; row++) {
    const y = 0.35 + row * LEVEL;
    for (let k = -3; k <= 3; k++) {
      const side = Math.sign(k);
      const out = side ? Math.abs(k) : 0;
      const yaw = -side * FOLD;
      const bay = new THREE.Group();
      // Mittelfach steht quer, die Flügel schließen an seinen Seiten an
      const reach = out ? CELL / 2 + (out - 0.5) * CELL * Math.cos(FOLD) : 0;
      bay.position.set(side * reach, y, RACK + (out ? (out - 0.5) * CELL * Math.sin(FOLD) : 0));
      bay.rotation.y = yaw;
      root.add(bay);
      const put = (material, w, h, d, x, py, z) => {
        const p = new THREE.Vector3(x, py, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(bay.position);
        box(material, w, h, d, p.x, p.y, p.z, yaw);
      };
      const lit = row === 3;
      add(back, lit ? bright : dim, 0, 2.15, 0.95, bay);
      put(black, CELL, 0.35, 2.8, 0, -0.175, -0.3);                 // Boden mit Laufsteg davor
      put(black, CELL, 1.1, 1.9, 0, 4.98, 0.15);                     // Blende über dem Fach
      put(frame, CELL * 0.62, 0.12, 0.3, 0, 4.5, -0.85);
      put(lit ? ice : metal, CELL * 0.5, 0.05, 0.3, 0, 4.4, -0.5); // Haubenlicht
      put(ice, k === 0 ? 0.9 : 0.35, 0.07, 0.1, 0, 5.2, -0.83);
      put(ice, CELL, 0.03, 0.05, 0, -0.04, -1.71);
      for (const e of [-1, 1]) put(lit ? metal : frame, 0.12, 4.45, 1.7, e * (CELL / 2 - 0.06), 2.22, 0.15);
      block(bay.position.x, bay.position.z, CELL / 2, 1.7, y - 0.35, y, yaw);
      const [bx, bz] = [Math.sin(yaw), Math.cos(yaw)];
      block(bay.position.x + bx * 1.3, bay.position.z + bz * 1.3, CELL / 2, 0.35, y, y + 4.4, yaw);
      block(bay.position.x + bx * 0.15, bay.position.z + bz * 0.15, CELL / 2, 0.95, y + 4.43, y + LEVEL - 0.36, yaw);
      const job = jobs.get(`${row}/${k}`);
      if (!job) {
        add(new THREE.PlaneGeometry(CELL - 0.25, 4.3).rotateY(Math.PI), pane, 0, 2.15, -0.7, bay);
        continue;
      }
      put(black, 1.9, 0.2, 1.9, 0, 0.1, 0.1);
      const light = add(new THREE.RingGeometry(0.78, 0.88, 36).rotateX(-Math.PI / 2), glowing(0xffffff), 0, 0.215, 0.1, bay);
      const [wx, wz] = toWorld(bay.position.x + bx * 0.1, bay.position.z + bz * 0.1);
      stands.push({ ...job, light, parent: bay, local: new THREE.Vector3(0, 0.2, 0.1), figure: null, position: new THREE.Vector3(wx, VAULT.floor + y, wz) });
    }
  }
  // Rahmenpfosten der ganzen Wand
  for (const side of [-1, 1]) {
    const x = side * (CELL / 2 + 3 * CELL * Math.cos(FOLD) + 0.4);
    const z = RACK + 3 * CELL * Math.sin(FOLD);
    beam(frame, [x, 0, z], [x, H, z], 0.4);
    for (let i = 0; i < 9; i++) box(ice, 0.3, 0.05, 0.3, x, 1.5 + i * 3.2, z - 0.25);
  }

  // ---------- Podest mit Aufzug, darum Glasboden im Rautenmuster ----------
  const D = Math.PI / 4;
  const rot = (x, z) => [(x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2];
  const gloss = new THREE.MeshStandardMaterial({ color: 0x0c0f16, roughness: 0.12, metalness: 0.5 });
  const TILE = 3.7;
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) < 2 || Math.abs(i) + Math.abs(j) > 5) continue;
      const [x, z] = rot(i * TILE, j * TILE);
      if (z > RACK - 4.5 || (Math.abs(x) < 4.5 && z < -8)) continue;
      box(metal, TILE, 0.04, TILE, x, 0.02, z, D);
      box(gloss, TILE - 0.25, 0.05, TILE - 0.25, x, 0.03, z, D);
      box(blue, TILE * 0.5, 0.01, 0.03, x, 0.06, z, D);
    }
  }
  for (const [half, top] of [[5, 0.3], [4.1, VAULT.dock]]) {
    const plate = new THREE.Shape([[-half, -half], [half, -half], [half, half], [-half, half]].map(p => new THREE.Vector2(...p)));
    plate.holes.push(new THREE.Path().absarc(0, 0, 2.4, 0, Math.PI * 2, true));
    const mesh = add(new THREE.ExtrudeGeometry(plate, { depth: 0.3, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), half > 4.5 ? black : frame, 0, top - 0.3, 0);
    mesh.rotation.y = D;
    block(0, 0, half, half, -0.5, top, D);
    // Warme Lichtschlitze in den Stufenkanten
    for (let q = 0; q < 4; q++) {
      for (const e of [-0.5, 0.5]) {
        const p = new THREE.Vector3(e * half, top - 0.15, half + 0.01).applyAxisAngle(new THREE.Vector3(0, 1, 0), D + q * Math.PI / 2);
        box(lamp, half * 0.75, 0.1, 0.04, p.x, p.y, p.z, D + q * Math.PI / 2);
      }
    }
  }
  add(new THREE.RingGeometry(2.42, 2.58, 48).rotateX(-Math.PI / 2), lamp, 0, VAULT.dock + 0.01, 0);

  // ---------- Werkbänke links und rechts, Tische vor der Regalwand ----------
  const screens = Object.fromEntries(Object.keys(DISPLAYS).map(name => [name, new THREE.MeshBasicMaterial({ map: display(name) })]));
  const holograms = [];
  // Bildschirm mit Rahmen, ry = 0 zeigt nach +z
  const monitor = (name, w, x, y, z, ry, stand = true) => {
    const h = w * 0.625;
    const out = new THREE.Vector3(0, 0, 0.04).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    box(black, w + 0.1, h + 0.1, 0.06, x, y, z, ry);
    add(new THREE.PlaneGeometry(w, h), screens[name], x + out.x, y, z + out.z).rotation.y = ry;
    if (stand) box(metal, 0.08, y - h / 2 - 1, 0.08, x, (y - h / 2 + 1.05) / 2, z, ry);
  };
  let dice = 7;
  const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  for (const side of [-1, 1]) {
    const x = side * 20.5;
    box(black, 2.4, 0.95, 26, x, 0.475, 3);
    box(metal, 2.7, 0.1, 26.2, x, 1, 3);
    box(wall, 0.3, 3.4, 26, side * 22.2, 1.7, 3);
    box(blue, 0.35, 0.28, 27, side * 22, 3.55, 3);
    box(ice, 0.08, 0.06, 25, side * 21.6, 2.35, 3);
    box(frame, 0.8, 0.08, 25.4, side * 21.7, 2.45, 3);
    block(side * 21, 3, 1.7, 13.1, -0.5, 1.05);
    for (let i = 0; i < 26; i++) {
      const [w, h, d] = [0.25 + random() * 0.5, 0.15 + random() * 0.5, 0.25 + random() * 0.55];
      box([metal, black, paper, orange, frame][Math.floor(random() * 5)], w, h, d, side * 21.7, 2.5 + h / 2, -9 + i, random() * 0.4);
    }
    for (let i = 0; i < 9; i++) {
      box(i % 2 ? frame : paper, 0.05, 0.7, 2.5, side * 19.27, 0.45, -8.6 + i * 2.9);
      box(metal, 0.06, 0.05, 0.9, side * 19.22, 0.62, -8.6 + i * 2.9);
      box(i % 3 ? ice : lamp, 0.03, 0.05, 0.12, side * 19.23, 0.3, -7.7 + i * 2.9);
    }
    // Lochwand mit Werkzeug
    for (let i = 0; i < 34; i++) {
      const z = -9.2 + i * 0.74;
      const long = 0.25 + random() * 0.4;
      if (i % 3) box(i % 2 ? metal : orange, 0.05, long, 0.07, side * 21.98, 1.95, z);
      else can(metal, 0.11, 0.06, side * 21.98, 1.9, z, Math.PI / 2);
      box(black, 0.06, 0.16, 0.12, side * 21.97, 1.9 - long / 2, z);
    }
    // Drei Arbeitsplätze: je ein großer und zwei schräge Bildschirme, Tastatur, Lampe
    const facing = -side * Math.PI / 2;
    [[-5.8, 'plan', 'code', 'gauges'], [3, 'radar', 'wave', 'plan'], [11.6, 'gauges', 'plan', 'code']].forEach(([z, ...names]) => {
      monitor(names[0], 2, side * 21, 2.02, z, facing);
      monitor(names[1], 1.15, side * 20.75, 1.75, z - 1.7, facing - side * 0.4);
      monitor(names[2], 1.15, side * 20.75, 1.75, z + 1.7, facing + side * 0.4);
      box(black, 0.34, 0.04, 1, side * 19.9, 1.07, z);
      for (let k = 0; k < 4; k++) box(k ? metal : ice, 0.05, 0.02, 0.9, side * (19.78 + k * 0.08), 1.1, z);
      box(black, 0.2, 0.05, 0.13, side * 19.9, 1.08, z + 0.75);
      beam(metal, [side * 20.9, 1.05, z + 2.6], [side * 20.9, 1.9, z + 2.6], 0.05);
      beam(metal, [side * 20.9, 1.9, z + 2.6], [side * 20.1, 2.05, z + 2.4], 0.05);
      box(lamp, 0.36, 0.05, 0.14, side * 20, 2, z + 2.4);
    });
    // Zwischen den Plätzen: Bauteile, Messgeräte, Lötplatz und ein Unterarm in Arbeit
    for (const z of [-1.4, 7.3]) {
      box(paper, 1.3, 0.02, 1.7, side * 20.3, 1.06, z);
      can(black, 0.2, 0.5, side * 20.5, 1.32, z - 0.6);                    // Motor mit Welle
      can(metal, 0.06, 0.8, side * 20.5, 1.4, z - 0.6);
      for (let k = 0; k < 4; k++) can(orange, 0.215, 0.04, side * 20.5, 1.16 + k * 0.1, z - 0.6);
      can(metal, 0.17, 0.62, side * 20.2, 1.3, z + 0.2, Math.PI / 2, 0.5); // Unterarm auf Stützen
      can(black, 0.13, 0.3, side * 19.85, 1.3, z + 0.42, Math.PI / 2, 0.5);
      for (const e of [-0.18, 0.18]) box(frame, 0.08, 0.2, 0.3, side * 20.2 + e, 1.12, z + 0.2);
      can(ice, 0.075, 0.03, side * 19.68, 1.3, z + 0.52, Math.PI / 2, 0.5);
      box(black, 0.4, 0.34, 0.6, side * 20.9, 1.24, z + 0.8);              // Messgerät
      box(ice, 0.02, 0.16, 0.26, side * 20.69, 1.29, z + 0.7);
      for (let k = 0; k < 3; k++) can(k ? metal : orange, 0.03, 0.03, side * 20.68, 1.18 + k * 0.08, z + 0.98, Math.PI / 2);
      for (let k = 0; k < 9; k++) {                                        // Kleinteile und Schraubendreher
        const [px, pz] = [side * (19.6 + random() * 0.7), z - 0.8 + random() * 1.5];
        if (k % 3) box(k % 2 ? metal : orange, 0.04, 0.03, 0.28, px, 1.09, pz, random() * 3);
        else can(metal, 0.05, 0.05, px, 1.1, pz);
      }
      beam(black, [side * 20.9, 1.05, z + 0.1], [side * 20.8, 1.75, z - 0.1], 0.07); // kleiner Greifer
      beam(orange, [side * 20.8, 1.75, z - 0.1], [side * 20.4, 1.9, z + 0.1], 0.06);
      beam(metal, [side * 20.4, 1.9, z + 0.1], [side * 20.25, 1.55, z + 0.18], 0.04);
      for (let k = 0; k < 5; k++) beam(black, [side * (20.95 - k * 0.04), 1.04, z - 1 + k * 0.1], [side * 21.9, 1.5 + k * 0.1, z - 0.6 + k * 0.25], 0.03); // Kabel
    }
    // Große Wandanzeigen über der Bank, folgen der Wandschräge
    for (const [z, name] of [[-5.5, side < 0 ? 'wave' : 'radar'], [2.5, 'plan'], [10.5, side < 0 ? 'gauges' : 'code']]) {
      monitor(name, 5.4, side * 21.2, 6, z, facing, false);
      for (const e of [-1.8, 1.8]) beam(frame, [side * 21.25, 6, z + e], [side * 23.6, 6.4, z + e], 0.14);
    }
    // Rollwagen und Kisten vor der Bank
    for (const [cx, cz] of [[17.4, -9], [17.1, 12.5], [14.5, 17.5]]) {
      box(orange, 1.1, 0.5, 0.8, side * cx, 0.75, cz, 0.3 * side);
      box(black, 1.2, 0.45, 0.9, side * cx, 0.26, cz, 0.3 * side);
      block(side * cx, cz, 0.7, 0.6, -0.5, 1, 0.3 * side);
    }
    // Tisch mit warmem Lichtrand, in der Mitte bleibt der Weg zu den Anzügen frei
    box(black, 5.2, 0.85, 1.3, side * 6.6, 0.43, 9.4, -side * FOLD);
    box(lamp, 5.2, 0.05, 1.35, side * 6.6, 0.9, 9.4, -side * FOLD);
    box(metal, 5.4, 0.06, 1.45, side * 6.6, 0.95, 9.4, -side * FOLD);
    block(side * 6.6, 9.4, 2.7, 0.75, -0.5, 1, -side * FOLD);
    // Darauf: zwei Bildschirme zum Podest, Hologramm, Bauteile
    const desk = (along, across = 0) => [side * (6.6 + along * Math.cos(FOLD)) + across * Math.sin(FOLD) * -side, 9.4 + along * Math.sin(FOLD) + across * Math.cos(FOLD)];
    [[-1.9, 'gauges'], [1.9, 'wave']].forEach(([along, name]) => { const [px, pz] = desk(along, 0.3); monitor(name, 1.2, px, 1.6, pz, Math.PI - side * FOLD); });
    {
      const [px, pz] = desk(0);
      can(black, 0.5, 0.1, px, 1.03, pz);
      can(ice, 0.42, 0.02, px, 1.09, pz);
      const model = add(side < 0 ? new THREE.IcosahedronGeometry(0.42, 1) : new THREE.TorusKnotGeometry(0.28, 0.09, 48, 6), new THREE.MeshBasicMaterial({ color: 0x7fd3ff, wireframe: true, transparent: true, opacity: 0.55 }), px, 1.75, pz);
      holograms.push(model);
    }
    for (let k = 0; k < 14; k++) {
      const [px, pz] = desk(-2.3 + k * 0.35, -0.35 + random() * 0.25);
      if (k % 3) box([metal, orange, paper][k % 3], 0.08 + random() * 0.2, 0.06 + random() * 0.1, 0.12 + random() * 0.15, px, 1.03, pz, random() * 3);
      else can(k % 2 ? orange : metal, 0.07, 0.16, px, 1.06, pz);
    }
    // Greifarm am Rand des Podests
    const a = [side * 9.5, 0, -4.5];
    box(black, 1.6, 0.5, 1.6, a[0], 0.25, a[2]);
    beam(black, [a[0], 0.4, a[2]], [a[0], 1.5, a[2]], 0.9);
    beam(metal, [a[0], 1.4, a[2]], [a[0] + side * 0.7, 3.7, a[2] - 0.6], 0.42);
    beam(black, [a[0] + side * 0.7, 3.6, a[2] - 0.6], [a[0] - side * 1.9, 4.5, a[2] + 0.9], 0.34);
    beam(orange, [a[0] - side * 1.9, 4.6, a[2] + 0.9], [a[0] - side * 2.6, 3.3, a[2] + 1.3], 0.24);
    for (const e of [-0.14, 0.14]) beam(metal, [a[0] - side * 2.6 + e, 3.3, a[2] + 1.3], [a[0] - side * 2.7 + e * 1.8, 2.8, a[2] + 1.35], 0.08);
    block(a[0], a[2], 0.9, 0.9, -0.5, 1.6);
  }

  // ---------- Anlegeplatz mit Terminal und Nano-Labor ----------
  // Freistehende Schrift, 512 x 96 Punkte
  const letters = (text, size) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawing(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#dcebff';
    ctx.font = `800 ${size}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
  }) });
  const kit = { root, box, can, beam, add, block, toWorld, sign: letters, monitor, screen: screens.code, materials: { black, metal, frame, wall, orange, paper, ice, lamp, blue } };
  const rig = buildRig(kit);
  const lab = buildLab(kit);
  const track = buildTrack(kit);
  // Werkstatt: Leuchtring vor der rechten Werkbank
  const BENCH = [15.6, 3];
  can(black, 1.2, 0.05, BENCH[0], 0.055, BENCH[1]);
  add(new THREE.RingGeometry(1.05, 1.18, 6).rotateX(-Math.PI / 2), ice, BENCH[0], 0.09, BENCH[1]);
  // Garderobe gegenüber: Standspiegel, Kleiderstange und Hutablage
  const MIRROR = [-15.6, 3];
  can(black, 1.2, 0.05, MIRROR[0], 0.055, MIRROR[1]);
  add(new THREE.RingGeometry(1.05, 1.18, 40).rotateX(-Math.PI / 2), lamp, MIRROR[0], 0.09, MIRROR[1]);
  {
    const [mx, mz] = [-15.9, -0.4];
    box(frame, 1.7, 3, 0.12, mx, 1.6, mz);
    box(lamp, 1.52, 2.82, 0.04, mx, 1.6, mz + 0.06);
    add(new THREE.PlaneGeometry(1.36, 2.66), new THREE.MeshStandardMaterial({ color: 0xaec6dc, metalness: 0.9, roughness: 0.12, emissive: 0x24344a }), mx, 1.6, mz + 0.09);
    for (const s of [-1, 1]) box(black, 0.14, 0.12, 0.9, mx + s * 0.6, 0.06, mz);
    block(mx, mz, 0.9, 0.3, -0.5, 3);
    // Kleiderstange mit Jacken
    const [rx, rz] = [-16.4, 6.6];
    for (const s of [-1, 1]) { beam(metal, [rx, 0, rz + s * 1.2], [rx, 2, rz + s * 1.2], 0.06); box(black, 0.8, 0.05, 0.08, rx, 0.03, rz + s * 1.2); }
    beam(metal, [rx, 2, rz - 1.25], [rx, 2, rz + 1.25], 0.05);
    [0x1d6470, 0x7a2b3c, 0xc9963c, 0x26345c, 0xd9694f, 0x8f7cc0, 0x4d6345].forEach((color, i) => {
      const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
      const z = rz - 0.95 + i * 0.32;
      add(new THREE.CylinderGeometry(0.2, 0.29, 0.85, 4, 1).scale(1.25, 1, 0.32), cloth, rx, 1.42, z);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.055, 0.07, 0.75, 8).rotateZ(s * 0.22), cloth, rx + s * 0.33, 1.42, z);
      beam(metal, [rx, 1.82, z], [rx, 2.02, z], 0.02);
    });
    block(rx, rz, 0.45, 1.35, -0.5, 2);
    add(new THREE.PlaneGeometry(2.4, 0.45).rotateY(Math.PI / 2), letters('GARDEROBE', 64), -21.25, 3.72, 3);
  }
  const spawnAt = (x, z, yaw) => { const [wx, wz] = toWorld(x, z); return { x: wx, y: VAULT.floor + 0.1, z: wz, yaw }; };
  const spawns = { runway: spawnAt(0, -15, TOWER.yaw), terminal: spawnAt(0, 8, TOWER.yaw + Math.PI) };
  const bench = { ...spawnAt(...BENCH, TOWER.yaw + Math.PI / 2) };
  const mirror = { ...spawnAt(...MIRROR, TOWER.yaw - Math.PI / 2) };

  // ---------- Startbahn: vom Podest durch das Tor in den Tunnel ----------
  const lane = -9 - VAULT.front;
  const laneMiddle = (-9 + VAULT.front) / 2;
  box(black, 6.2, 0.04, lane, 0, 0.02, laneMiddle);
  for (const side of [-1, 1]) {
    box(metal, 0.3, 0.16, lane, side * 3.2, 0.08, laneMiddle);
    box(lamp, 0.08, 0.05, lane, side * 2.95, 0.06, laneMiddle);
    box(metal, 0.12, 0.08, lane, side * 0.9, 0.06, laneMiddle); // Schienen des Schlittens
    for (let z = VAULT.pad - 3; z > VAULT.front + 1; z -= 3.2) {
      beam(frame, [side * 3.9, 0, z], [side * 5, 2.7, z], 0.35, 0.5);
      beam(side < 0 ? ice : lamp, [side * 3.8, 0.3, z], [side * 4.7, 2.5, z], 0.08, 0.14);
    }
    // Spitzer Torrahmen, links kühles und rechts warmes Licht
    const z = VAULT.front + 0.3;
    for (const [grow, material, d] of [[0.35, frame, 0.8], [0.05, side < 0 ? ice : lamp, 0.9]]) {
      const w = grow > 0.1 ? 0.6 : 0.12;
      beam(material, [side * (3.2 + grow), 0, z], [side * (4.5 + grow), 2.6, z], w, d);
      beam(material, [side * (4.5 + grow), 2.6, z], [0, 7.8 + grow * 1.2, z], w, d);
    }
  }
  for (let z = VAULT.pad - 3.2; z > VAULT.front + 1.5; z -= 2.1) {
    for (const side of [-1, 1]) box(ice, 1.25, 0.03, 0.16, side * 0.5, 0.06, z, -side * 0.6);
  }
  // Startplatte mit Fußklammern
  box(frame, 3, 0.1, 3, 0, 0.05, VAULT.pad);
  add(new THREE.RingGeometry(1.15, 1.27, 6).rotateX(-Math.PI / 2), lamp, 0, 0.11, VAULT.pad);
  for (const side of [-1, 1]) for (const e of [-1, 1]) box(orange, 0.1, 0.2, 0.5, side * 0.3 + e * 0.17, 0.2, VAULT.pad);
  const sign = drawing(512, 96, (ctx, w, h) => {
    ctx.fillStyle = 'rgb(200 208 224 / .55)';
    ctx.font = '800 76px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '14px';
    ctx.fillText('KESTREL', w / 2, h / 2);
  });
  for (const side of [-1, 1]) {
    add(new THREE.PlaneGeometry(9, 1.7).rotateX(-Math.PI / 2).rotateY(side * Math.PI / 2), new THREE.MeshBasicMaterial({ map: sign, transparent: true, depthWrite: false }), side * 7, 0.03, -22);
  }

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const round = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
  for (const [geometry, material, list] of [...[...lots].map(e => [cube, ...e]), ...[...cans].map(e => [round, ...e])]) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  root.visible = false;

  // Lichter bleiben immer in der Szene, sonst müsste der Browser beim Betreten alles neu übersetzen
  const bulbs = [[0xffd6a0, 90, 0, 7.5, -1], [0xa9c8ff, 230, 0, 15, 5], [0xffc98c, 80, 0, 6, VAULT.pad]].map(([color, power, x, y, z]) => {
    const bulb = new THREE.PointLight(color, 0, 48, 1.3);
    const [wx, wz] = toWorld(x, z);
    bulb.position.set(wx, VAULT.floor + y, wz);
    bulb.userData.power = power;
    world.scene.add(bulb);
    return bulb;
  });
  // Laufende Anzeigen und Hologramme
  const update = time => {
    lab.update(time);
    track.update(time);
    screens.code.map.offset.y = -Math.floor(time * 3) / 16;
    screens.wave.map.offset.x = time * 0.12;
    holograms.forEach((mesh, i) => { mesh.rotation.y = time * (0.5 + i * 0.2); });
  };
  return { group: root, stands, cores: lab.cores, rig, bench, mirror, spawns, bulbs, update };
}
