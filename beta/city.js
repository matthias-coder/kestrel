// city.js – New York im Kleinformat: Umriss, Straßenraster, Häuser, Wahrzeichen
// +x = Uptown (Nordosten), -z = Hudson, +z = East River
import * as THREE from 'three';
import { VILLA, coastHeight } from './kueste.js';
import { Fassaden, houseSeed } from './fassaden.js';
import { Gras, lawnNear } from './bewuchs.js';
import { Traffic } from './traffic.js';
import { Ampeln } from './ampeln.js';
import { drawStreets, raiseWalks } from './streets.js';
import { facadeMaterial, groundMaterial, leafMaterial, tileMaterial, weathered, windowed } from './surfaces.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;

export const GROUND = 5;
export const BOUNDS = { x: 930, z: 680, west: -900 }; // west: Rand jenseits des Hudson, bei negativem z
export const PARK = { x0: 182, x1: 518, z0: -95, z1: -9 };
export const LAKES = [[285, -56, 30, 18], [395, -52, 44, 24], [495, -30, 16, 13]]; // Mitte x, z, halbe Breiten samt Ufer
export const LIBERTY = { x: -700, z: -330, radius: 36 };
// Hochhausviertel: [Mitte x, z, Gipfelhöhe, Reichweite]. Dazwischen und außen fällt die Stadt stufenweise bis zu Einfamilienhäusern ab
const PEAKS = [[-655, 20, 150, 330], [20, 25, 152, 350], [430, 95, 112, 270], [350, -140, 82, 230], [-330, 10, 66, 220], [640, 0, 46, 150]];
const HOME = 13;           // Viertel mit weniger mittlerer Höhe tragen Einfamilienhäuser
const GRID_START = -400;   // südlich davon liegt das gedrehte Raster der Altstadt
const BLOCK = 42;
const AVENUE = 52;
export const DOWNTOWN = { x: -570, z: 20, angle: 0.3, pitch: 40 };
export const BROADWAY = [[-735, 15], [-420, 45], [-170, 0], [170, -104], [780, -132]];

// Uferlinien von Süd nach Nord: [x, Hudson-Seite, East-River-Seite]
const SHORE = [[-765, 0, 25], [-740, -50, 70], [-700, -95, 110], [-600, -130, 150], [-450, -150, 215], [-300, -165, 200], [-150, -175, 165],
  [0, -180, 165], [200, -185, 170], [400, -185, 175], [560, -180, 185], [680, -165, 150], [760, -140, 60], [795, -60, 0]];

export function shoreAt(x) {
  const i = clamp(SHORE.findIndex(p => p[0] > x), 1, SHORE.length - 1);
  const [a, b] = [SHORE[i - 1], SHORE[i]];
  const k = smoothstep(x, a[0], b[0]);
  return { west: lerp(a[1], b[1], k), east: lerp(a[2], b[2], k) };
}

// Mittlere Haushöhe an dieser Stelle
export function skylineAt(x, z) {
  let h = 0;
  for (const [px, pz, peak, reach] of PEAKS) h = Math.max(h, peak * Math.max(0, 1 - Math.hypot(x - px, (z - pz) * 1.15) / reach) ** 1.15);
  return 8 + h;
}

// Abstand zum Ufer, positiv = an Land
export function inland(x, z) {
  const { west, east } = shoreAt(x);
  return Math.min(z - west, east - z, x + 765, 795 - x);
}
export const brooklynShore = x => 350 + 18 * Math.sin(x * 0.008);
const oldShore = x => -545 + 15 * Math.sin(x * 0.01);

export function cityHeight(x, z) {
  const d = Math.max(inland(x, z), z - brooklynShore(x), LIBERTY.radius - Math.hypot(x - LIBERTY.x, z - LIBERTY.z));
  return lerp(-14, GROUND, smoothstep(d, -6, 6));
}
// Mit der Küste von Malibu am anderen Ufer
export const landHeight = (x, z) => (z < -420 ? coastHeight(x, z) : cityHeight(x, z));

export const COURSE = [[-200, 40, -290], [20, 50, -235], [230, 50, -195], [230, 34, -60], [440, 38, -52], [440, 55, 212], [340, 66, 222],
  [110, 62, 225], [-230, 45, 262], [-560, 62, 252], [-840, 50, 90], [-780, 50, -230]];

export const PLACES = [
  { name: 'Empire State Building', x: -43, z: 26 }, { name: 'Chrysler Building', x: 41, z: 78 }, { name: 'Times Square', x: 20, z: -60 },
  { name: 'Rockefeller Center', x: 83, z: -26 }, { name: 'Vereinte Nationen', x: 41, z: 138 }, { name: 'Flatiron', x: -84, z: -16 },
  { name: 'One World Trade Center', x: -655, z: -50 }, { name: 'Brooklyn Bridge', x: -560, z: 250 }, { name: 'Manhattan Bridge', x: -400, z: 275 },
  { name: 'Freiheitsstatue', x: LIBERTY.x, z: LIBERTY.z },
  { name: VILLA.name, x: VILLA.x, z: VILLA.z },
];
export const DISTRICTS = [
  ['Harlem', 640, 20], ['Upper West Side', 350, -140], ['Upper East Side', 350, 78], ['Central Park', 350, -52], ['Midtown', 120, 26], ['Chelsea', -230, -78],
  ['Greenwich Village', -340, -60], ['East Village', -290, 120], ['SoHo', -450, -40], ['Chinatown', -455, 105], ['Financial District', -640, 40],
];
export const WATERS = [['Hudson River', 330, -350], ['East River', 220, 262], ['Upper Bay', -850, 220], ['Malibu', 60, -760], ['Brooklyn', -480, 460], ['Queens', 420, 460]];

export function broadwayDistance(x, z) {
  let best = Infinity;
  for (let i = 1; i < BROADWAY.length; i++) {
    const [ax, az] = BROADWAY[i - 1];
    const dx = BROADWAY[i][0] - ax;
    const dz = BROADWAY[i][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export const downtownToWorld = (u, v) => {
  const c = Math.cos(DOWNTOWN.angle);
  const s = Math.sin(DOWNTOWN.angle);
  return [DOWNTOWN.x + u * c + v * s, DOWNTOWN.z - u * s + v * c];
};

// ---------- Plan: Blöcke und Häuser als reine Daten, auch für die Karte ----------

export function planCity(random, reserved) {
  const blocks = [];
  const buildings = [];
  const roofs = [];
  const stones = [0xb58f78, 0x9c7468, 0xc7b6a0, 0x8d8791, 0xa99c94, 0x7c6a68, 0xbfb3a8];
  const glassy = [0x51647c, 0x6d8794, 0x47505f, 0x8296a3];
  const free = (x, z, r) => !reserved.some(p => Math.hypot(p.x - x, p.z - z) < p.radius + r)
    && !(Math.abs(x + 560) < 13 + r && z > 105) && !(Math.abs(x + 400) < 13 + r && z > 150);

  // Nachbarn sind immer ähnlich hoch, weil die Höhe nur von der Lage abhängt
  const heightFor = (x, z) => skylineAt(x, z) * (0.84 + random() * 0.32);
  const place = (x, z, w, d, angle) => {
    const reach = (w + d) / 4;
    if (inland(x, z) < reach + 9 || broadwayDistance(x, z) < reach + 7.5 || !free(x, z, reach)) return false;
    const h = heightFor(x, z);
    const color = h > 55 && random() < 0.6 ? glassy[Math.floor(random() * glassy.length)] : stones[Math.floor(random() * stones.length)];
    if (h > 52 && random() < 0.75) {
      // Zurückgesetzte Obergeschosse wie bei den alten Hochhäusern, mal hoch und schlank, mal breit und stufig
      const steps = [[1, 0.5, 0.62][Math.floor(random() * 3)], 0.8 + random() * 0.12];
      const tiers = steps[0] === 1 ? [[1, 0, steps[1]], [0.78, steps[1], 1]] : [[1, 0, steps[0]], [0.84, steps[0], steps[1]], [0.64, steps[1], 1]];
      for (const [k, from, to] of tiers) buildings.push({ x, z, w: w * k, d: d * k, angle, y0: GROUND + h * from, y1: GROUND + h * to, color });
    } else {
      buildings.push({ x, z, w, d, angle, y0: GROUND, y1: GROUND + h, color });
      if (h > 14 && random() < 0.5) buildings.push({ x, z, w: w * 0.3, d: d * 0.3, angle, y0: GROUND + h, y1: GROUND + h + 2.6, color: 0x6a5a50, kind: 4 });
    }
    return true;
  };
  // Einfamilienhaus mit Giebeldach, ringsum bleibt Garten
  const home = (x, z, turn) => {
    if (inland(x, z) < 13 || broadwayDistance(x, z) < 13 || !free(x, z, 6)) return;
    const paint = [0xe8dcc6, 0xd9c2a4, 0xc7d0cf, 0xe3cfc0, 0xb9c4b0][Math.floor(random() * 5)];
    const w = 8 + random() * 1.2;
    const d = 6.6 + random();
    const h = 4.6 + random() * 0.9;
    buildings.push({ x, z, w, d, angle: turn, y0: GROUND, y1: GROUND + h, color: paint, kind: 3 });
    roofs.push({ x, z, w: w + 1, d: d + 1.1, angle: turn, y: GROUND + h, h: 2.6 });
  };
  // Einfamilienhäuser stehen nur im geraden Raster, die gedrehte Altstadt ist überall dichter
  const homes = (x, z, angle) => angle === 0 && skylineAt(x, z) < HOME;
  // Einen Block lückenlos mit Häusern füllen
  const fill = (cx, cz, w, d, angle, big) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c];
    if (homes(cx, cz, angle)) {
      for (const u of [-8, 8]) for (const v of [-11.5, 0, 11.5]) home(...at(u, v), u < 0 ? 0 : Math.PI);
      return;
    }
    if (big && inland(cx, cz) > 28 && broadwayDistance(cx, cz) > 25 && free(cx, cz, 17)) { place(cx, cz, w - 3, d - 3, angle); return; }
    const cols = 3;
    const rows = 2;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const lw = (w - 2) / cols;
        const ld = (d - 2) / rows;
        const u = (i - 1) * lw;
        const v = (j - 0.5) * ld;
        if (place(...at(u, v), lw - 0.4, ld - 0.4 - random() * 2, angle)) continue;
        // Am schrägen Broadway und am Ufer passen nur schmalere Häuser
        for (const m of [-1, 0, 1]) place(...at(u, v + m * ld / 3), lw - 0.4, ld / 3 - 0.3, angle);
      }
    }
  };

  for (let x0 = GRID_START; x0 < 780; x0 += BLOCK) {
    for (let k = -4; k < 4; k++) {
      const cx = x0 + 21;
      const cz = k * AVENUE + 26;
      if (inland(cx, cz) < 6 || (cx > PARK.x0 && cx < PARK.x1 && k >= -2 && k < 0)) continue;
      blocks.push({ x: cx, z: cz, w: 30, d: 34, angle: 0, homes: homes(cx, cz, 0) });
      fill(cx, cz, 30, 34, 0, cx < -100 && random() < 0.5);
    }
  }
  const { pitch, angle } = DOWNTOWN;
  for (let i = -8; i <= 8; i++) {
    for (let j = -7; j <= 7; j++) {
      const [cx, cz] = downtownToWorld(i * pitch, j * pitch);
      if (cx > GRID_START - 22 || cx < -712 || inland(cx, cz) < 6) continue;
      blocks.push({ x: cx, z: cz, w: 29, d: 29, angle });
      fill(cx, cz, 29, 29, angle, random() < 0.75);
    }
  }
  // Niedrige Bebauung am Ufer gegenüber
  const shores = [];
  for (let x = -900; x <= 900; x += 34) {
    for (let r = 0; r < 5; r++) {
      for (const side of [1, -1]) {
        const z = side > 0 ? brooklynShore(x) + 26 + r * 36 : oldShore(x) - 26 - r * 36;
        if (Math.abs(z) > 740 || (side > 0 && (Math.abs(x + 560) < 24 || Math.abs(x + 400) < 24) && r < 2)) continue;
        const h = (9 + random() * 6) * (1 + 3.6 * Math.max(0, 1 - Math.abs(x + 470) / 190) * (r ? 1 : 0.55)); // Downtown Brooklyn hinter den Brücken
        const w = 17 + random() * 9;
        const d = 17 + random() * 10;
        const house = { x: x + random() * 5, z: z + random() * 4, w, d, angle: 0, y0: GROUND, y1: GROUND + h, color: stones[Math.floor(random() * stones.length)] };
        if (side > 0) shores.push(house); // am Westufer liegt Malibu; gewürfelt wird trotzdem, damit die Stadt gleich bleibt
      }
    }
  }
  return { blocks, buildings: [...buildings, ...shores], roofs };
}

// ---------- Umrisse, auch für die Karte ----------

export function traceIsland(ctx, inset = 0) {
  const xs = [];
  for (let x = -765 + inset; x <= 795 - inset; x += 10) xs.push(x);
  ctx.beginPath();
  xs.forEach((x, i) => ctx[i ? 'lineTo' : 'moveTo'](x, shoreAt(x).west + inset));
  xs.reverse().forEach(x => ctx.lineTo(x, shoreAt(x).east - inset));
  ctx.closePath();
}

export function drawPark(ctx, { grass, path, lake }) {
  const { x0, x1, z0, z1 } = PARK;
  ctx.fillStyle = grass;
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  ctx.strokeStyle = path;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse((x0 + x1) / 2, (z0 + z1) / 2, 152, 34, 0, 0, Math.PI * 2);
  for (const x of [240, 310, 455]) { ctx.moveTo(x, z0); ctx.bezierCurveTo(x + 22, -70, x - 22, -35, x + 6, z1); }
  ctx.stroke();
  ctx.fillStyle = lake;
  for (const [x, z, a, b] of [[285, -56, 26, 14], [395, -52, 40, 20], [495, -30, 12, 9]]) {
    ctx.beginPath();
    ctx.ellipse(x, z, a, b, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Baumkrone: Kugel mit Beulen statt eines glatten Vielflächners
function foliage() {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const { position } = geometry.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const bump = Math.sin(p.x * 5.1 + p.y * 3.3) * Math.cos(p.z * 4.7 - p.y * 2.9) * 0.15 + Math.sin(p.x * 11 + p.z * 9 + p.y * 7) * 0.05;
    p.multiplyScalar(0.95 + bump);
    position.setXYZ(i, p.x, p.y, p.z);
    p.normalize();
    geometry.attributes.normal.setXYZ(i, p.x, p.y, p.z); // weich beleuchtet
  }
  return geometry;
}

// ---------- Aufbau der Szene ----------

export function buildCity(world, reserved) {
  const { random } = world;
  const plan = planCity(random, [
    ...reserved, { x: -43, z: 26, radius: 19 }, { x: 41, z: 78, radius: 17 }, { x: 83, z: -26, radius: 17 }, { x: 41, z: 138, radius: 15 },
    { x: -84, z: -14, radius: 17 }, { x: -650, z: -52, radius: 34 },
  ]);
  const group = new THREE.Group();
  world.scene.add(group);
  const std = (color, roughness = 0.75, metalness = 0) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    return roughness > 0.45 ? weathered(material) : material;
  };
  const stone = std(0xc9bda9);
  const steel = std(0x9fb0bd, 0.3, 0.75);
  const patina = std(0x6fae96, 0.7, 0.1);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe0a8 });
  const add = (geometry, material, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    parent.add(mesh);
    return mesh;
  };
  const collide = (x, z, w, d, bottom, top, angle = 0) => world.boxes.push({ x, z, angle, hx: w / 2, hz: d / 2, bottom, top });
  // Runde Hitbox, auf Wunsch nach oben schmaler oder breiter
  const round = (x, z, radius, base, top, tip = radius) => world.towers.push({ x, z, radius: Math.max(radius, tip), foot: radius, tip, base, top });
  const tier = (x, z, w, d, y0, y1, color) => plan.buildings.push({ x, z, w, d, angle: 0, y0, y1, color });

  const ground = drawStreets(plan);
  const { area } = ground;
  const overlay = add(new THREE.PlaneGeometry(area.w, area.d).rotateX(-Math.PI / 2), groundMaterial(ground.map, ground.kinds, DOWNTOWN), area.x + area.w / 2, GROUND, area.z + area.d / 2);
  overlay.castShadow = false;
  group.add(...raiseWalks(plan, ground, GROUND, { top: overlay.material, stone: weathered(new THREE.MeshStandardMaterial({ color: 0x9c978f, roughness: 0.8 }), 0.8, 'putz'), iron: weathered(new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.7 }), 0.8) }, world));

  // Empire State Building
  for (const [w, d, y0, y1] of [[33, 30, 0, 28], [25, 23, 28, 92], [19, 17, 92, 138], [11, 10, 138, 156]]) tier(-43, 26, w, d, GROUND + y0, GROUND + y1, 0xc4b8a6);
  add(new THREE.CylinderGeometry(1.6, 3.6, 16, 12), steel, -43, GROUND + 164, 26);
  add(new THREE.CylinderGeometry(0.15, 0.5, 22, 6), steel, -43, GROUND + 183, 26);
  round(-43, 26, 3.6, GROUND + 156, GROUND + 172, 1.6);
  round(-43, 26, 0.5, GROUND + 172, GROUND + 194, 0.2);
  // Chrysler Building mit gestaffelter Stahlkrone
  for (const [w, y0, y1] of [[29, 0, 34], [18, 34, 112]]) tier(41, 78, w, w, GROUND + y0, GROUND + y1, 0xb9bcc0);
  for (let i = 0; i < 6; i++) {
    const r = 9.5 - i * 1.5;
    add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), steel, 41, GROUND + 112 + i * 4.6, 78);
    add(new THREE.TorusGeometry(r + 0.05, 0.16, 6, 28).rotateX(Math.PI / 2), lamp, 41, GROUND + 112.4 + i * 4.6, 78);
  }
  add(new THREE.ConeGeometry(1.4, 28, 8), steel, 41, GROUND + 152, 78);
  {
    // Umriss der gestapelten Kuppeln in Scheiben
    const outline = y => Math.max(1.4, ...Array.from({ length: 6 }, (_, i) => {
      const r = 9.5 - i * 1.5;
      const h = (y - i * 4.6) / (1.25 * r);
      return h < 0 || h > 1 ? 0 : r * Math.sqrt(1 - h * h);
    }));
    for (let y = 0; y < 26; y += 1.3) round(41, 78, outline(y + 0.01), GROUND + 112 + y, GROUND + 113.3 + y, outline(y + 1.29));
    round(41, 78, 1.4, GROUND + 138, GROUND + 166, 0.05);
  }  // Rockefeller Center, Vereinte Nationen
  tier(83, -26, 29, 13, GROUND, GROUND + 102, 0xc2b49f);
  tier(83, -14.5, 29, 9, GROUND, GROUND + 38, 0xc2b49f);
  tier(41, 141, 10, 24, GROUND, GROUND + 64, 0x6f93a0);
  tier(52, 134, 11, 18, GROUND, GROUND + 9, 0xd8d3c8);
  // Flatiron: Keil zwischen Broadway und Fifth Avenue
  {
    const shape = new THREE.Shape([[-104, 10], [-66, 10], [-66, 24]].map(([a, b]) => new THREE.Vector2(a, b)));
    add(new THREE.ExtrudeGeometry(shape, { depth: 46, bevelEnabled: false }).rotateX(-Math.PI / 2), windowed(new THREE.MeshStandardMaterial({ color: 0xb9a88f, roughness: 0.85 })), 0, GROUND, 0);
    for (let i = 0; i < 9; i++) add(new THREE.ExtrudeGeometry(new THREE.Shape([[-105, 9.6], [-65.6, 9.6], [-65.6, 24.6]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.5, bevelEnabled: false }).rotateX(-Math.PI / 2), std(0x8f7f6c), 0, GROUND + 5 + i * 5.1, 0);
    for (let x = -104; x < -66.1; x += 0.95) {
      const deep = (x + 104.6) * 14 / 38;
      collide(x + 0.475, -10 - deep / 2, 0.95, deep, GROUND, GROUND + 46.3);
    }
  }
  // One World Trade Center und die beiden Wasserbecken der Gedenkstätte
  {
    const tower = add(new THREE.CylinderGeometry(11, 18, 178, 8), windowed(new THREE.MeshStandardMaterial({ color: 0x7fa3b8, roughness: 0.25, metalness: 0.4 }), true), -655, GROUND + 89, -50);
    tower.geometry.computeVertexNormals();
    tower.material.flatShading = true;
    add(new THREE.CylinderGeometry(0.2, 0.9, 38, 8), steel, -655, GROUND + 197, -50);
    add(new THREE.TorusGeometry(11, 0.3, 6, 8).rotateX(Math.PI / 2), lamp, -655, GROUND + 178, -50);
    round(-655, -50, 18, GROUND, GROUND + 178, 11);
    world.towers.at(-1).sides = 8;
    round(-655, -50, 0.9, GROUND + 178, GROUND + 216, 0.2);
    for (const z of [-64, -40]) {
      add(new THREE.BoxGeometry(15, 0.3, 15), std(0x33343c), -625, GROUND + 0.1, z);
      collide(-625, z, 15, 15, GROUND - 1, GROUND + 0.33);
      add(new THREE.BoxGeometry(12, 0.1, 12), std(0x1d3a48, 0.1, 0.4), -625, GROUND + 0.28, z);
    }
  }

  // Times Square: Leuchtwände mit eigenen Farbmustern
  const screens = [0xff5fa2, 0x4fd8ff, 0xffc04a, 0x8f7bff].map((color, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${color.toString(16)}`;
    ctx.fillRect(0, 0, 64, 64);
    for (let n = 0; n < 9; n++) {
      ctx.fillStyle = `hsl(${(i * 90 + n * 47) % 360} 95% ${40 + n * 5}%)`;
      if (i % 2) ctx.fillRect(n * 7, 64 - n * 7, 6, 64);
      else { ctx.beginPath(); ctx.arc(32, 32, 34 - n * 3.7, 0, 7); ctx.fill(); }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshBasicMaterial({ map: texture });
  });
  for (let i = 0; i < 8; i++) {
    const east = i % 2;
    const z = [-88, -78, -36, -24][i >> 1];
    const tall = 7 + (i % 3) * 2.5;
    const middle = GROUND + 12 + (i % 3) * 4;
    add(new THREE.BoxGeometry(0.4, tall, 9), screens[i % 4], east ? 26.4 : 13.6, middle, z);
    collide(east ? 26.4 : 13.6, z, 0.4, 9, middle - tall / 2, middle + tall / 2);
  }

  // Freiheitsstatue
  {
    const s = new THREE.Group();
    s.position.set(LIBERTY.x, GROUND, LIBERTY.z);
    s.rotation.y = Math.PI * 0.75;
    group.add(s);
    add(new THREE.CylinderGeometry(15, 17, 6, 11), stone, 0, 3, 0, s);
    add(new THREE.CylinderGeometry(6, 8.5, 18, 4), stone, 0, 15, 0, s);
    const robe = [[5.2, 0], [4.9, 5], [4.2, 11], [3.6, 16], [3.5, 19], [2.4, 21.5], [1, 22.5]].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(robe, 14), patina, 0, 24, 0, s);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.35, 0.7, 17, 5), patina, Math.cos(a) * 4.2, 32.5, Math.sin(a) * 4.2, s);
    }
    add(new THREE.SphereGeometry(1.9, 16, 12).scale(0.9, 1.15, 1), patina, 0, 48.3, 0, s);
    add(new THREE.CylinderGeometry(2, 1.8, 0.7, 14), patina, 0, 49.8, 0, s);
    for (let i = 0; i < 7; i++) {
      const ray = add(new THREE.ConeGeometry(0.25, 3.4, 5).translate(0, 3.4, 0), patina, 0, 49.8, 0, s);
      ray.rotation.z = (i - 3) * 0.42;
    }
    const arm = add(new THREE.CylinderGeometry(0.75, 1.2, 11, 8), patina, 3.6, 49, 0, s);
    arm.rotation.z = -0.22;
    add(new THREE.CylinderGeometry(1.3, 0.5, 2, 10), patina, 4.9, 55.2, 0, s);
    add(new THREE.SphereGeometry(1.15, 12, 10).scale(1, 1.5, 1), lamp, 4.9, 57.4, 0, s);
    add(new THREE.BoxGeometry(3.4, 5, 0.8), patina, -3.6, 40, -3, s).rotation.set(0.2, 0.4, 0.2);
    // Hitboxen folgen der Figur: Sockel, Gewand, Kopf, Strahlenkranz, erhobener Arm mit Fackel und Tafel
    const turn = s.rotation.y;
    const spot = (px, pz) => [LIBERTY.x + px * Math.cos(turn) + pz * Math.sin(turn), LIBERTY.z - px * Math.sin(turn) + pz * Math.cos(turn)];
    const part = (px, pz, y0, y1, r0, r1 = r0) => round(...spot(px, pz), r0, GROUND + y0, GROUND + y1, r1);
    part(0, 0, -5, 6, 17, 14.9);
    for (let i = 0; i < 9; i++) { // quadratischer Turm, nach oben schmaler
      const wide = lerp(8.5, 6, (i + 0.5) / 9) * Math.SQRT2;
      collide(LIBERTY.x, LIBERTY.z, wide, wide, GROUND + 6 + i * 2, GROUND + 8 + i * 2);
    }
    for (const [y0, y1, r0, r1] of [[24, 29, 5.2, 4.95], [29, 35, 4.95, 4.6], [35, 41, 4.6, 4.4], [41, 43, 3.6, 3.5], [43, 45.5, 3.5, 2.4], [45.5, 46.5, 2.4, 1.2], [46.5, 47.6, 1.2, 1.75], [47.6, 49.4, 1.85, 1.85], [49.4, 50.3, 2, 1.9]]) part(0, 0, y0, y1, r0, r1);
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.42;
      for (let d = 2; d < 5; d += 0.6) part(-Math.sin(a) * d, 0, 49.55 + Math.cos(a) * d, 50.05 + Math.cos(a) * d, 0.28);
    }
    for (let i = 0; i < 11; i++) {
      const along = i - 5;
      part(3.6 + Math.sin(0.22) * along, 0, 49 + Math.cos(0.22) * (along - 0.5), 49 + Math.cos(0.22) * (along + 0.5), lerp(1.2, 0.75, (i + 0.5) / 11) + 0.08);
    }
    part(4.9, 0, 54.2, 56.2, 0.5, 1.3);
    part(4.9, 0, 56.2, 58.9, 1.15, 0.5);
    collide(...spot(-3.6, -3), 3.5, 1.7, GROUND + 37.5, GROUND + 42.5, turn + 0.4);
  }

  // Hängebrücken über den East River
  const bridge = (x, from, to, t0, t1, material, height) => {
    const deck = 26;
    const mid = (from + to) / 2;
    add(new THREE.BoxGeometry(13, 1.4, to - from), std(0x55545e), x, deck - 0.7, mid);
    collide(x, mid, 13, to - from, deck - 1.4, deck);
    for (const z of [from + 4, to - 4]) {
      add(new THREE.BoxGeometry(12, deck - 5, 7), material, x, (deck + 4) / 2, z);
      collide(x, z, 12, 7, 0, deck - 1.4);
    }
    for (const z of [t0, t1]) {
      for (const u of [-6.6, 0, 6.6]) {
        add(new THREE.BoxGeometry(2.6, height + 12, 6), material, x + u, (height - 12) / 2, z);
        collide(x + u, z, 2.6, 6, -12, height);
      }
      add(new THREE.BoxGeometry(17.5, 9, 6.6), material, x, height - 1.5, z);
      collide(x, z, 17.5, 6.6, height - 6, height + 3);
      // Spitzbögen als dunklere Zwickel
      for (const u of [-3.3, 3.3]) add(new THREE.CylinderGeometry(0.01, 2.1, 5, 4).rotateY(Math.PI / 4), std(0x3a3436), x + u, height - 8.4, z);
      for (const u of [-3.3, 3.3]) for (let n = 0; n < 4; n++) round(x + u, z, 0.2 + n * 0.5, height - 10.9 + n * 1.25, height - 9.65 + n * 1.25);
    }
    const hangers = [];
    const cable = (z0, y0, z1, y1, sag) => {
      const at = k => lerp(y0, y1, k) - 4 * sag * k * (1 - k);
      for (const u of [-6.2, 6.2]) {
        const points = Array.from({ length: 17 }, (_, i) => new THREE.Vector3(x + u, at(i / 16), lerp(z0, z1, i / 16)));
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.32, 5), steel, 0, 0, 0);
        for (let i = 1; i < 14; i++) hangers.push([x + u, at(i / 14), lerp(z0, z1, i / 14)]);
        // Tragseile sind fest: man kann dagegenfliegen und darauf landen
        for (let i = 0; i < 32; i++) {
          const [a, b] = [at(i / 32), at((i + 1) / 32)];
          collide(x + u, lerp(z0, z1, (i + 0.5) / 32), 0.64, Math.abs(z1 - z0) / 32, Math.min(a, b) - 0.3, Math.max(a, b) + 0.3);
        }
      }
    };
    cable(t0, height + 2, t1, height + 2, height - deck - 3);
    cable(from, deck + 1, t0, height + 2, 5);
    cable(t1, height + 2, to, deck + 1, 5);
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1, 0.14), steel, hangers.length);
    hangers.forEach(([hx, hy, hz], i) => lines.setMatrixAt(i, new THREE.Matrix4().makeScale(1, Math.max(0.1, hy - deck), 1).setPosition(hx, (hy + deck) / 2, hz)));
    lines.frustumCulled = false;
    group.add(lines);
  };
  bridge(-560, 135, 378, 204, 298, stone, 60);
  bridge(-400, 180, 372, 236, 306, std(0x5f7f9c, 0.5, 0.4), 56);

  // Piers und Schiffe am Hudson
  for (let i = 0; i < 9; i++) {
    const x = -330 + i * 58;
    if (Math.abs(x + 210) < 20) continue;
    const z = shoreAt(x).west - 20;
    add(new THREE.BoxGeometry(16, 2.4, 52), std(0x8a8078), x, 2.4, z);
    collide(x, z, 16, 52, -4, 3.6);
    if (i % 2) {
      add(new THREE.BoxGeometry(11, 6, 36), std(0xb7ab9c), x, 6.6, z - 4);
      collide(x, z - 4, 11, 36, 3, 9.6);
    } else {
      const hull = new THREE.Shape([[-4, -17], [4, -17], [4, 12], [0, 20], [-4, 12]].map(([a, b]) => new THREE.Vector2(a, b)));
      add(new THREE.ExtrudeGeometry(hull, { depth: 4, bevelEnabled: false }).rotateX(-Math.PI / 2), std(0x34506b), x + 14, 0, z - 6);
      add(new THREE.BoxGeometry(5, 5, 16), std(0xe9e4da), x + 14, 6, z);
      collide(x + 14, z - 3.5, 8, 29, -4, 4);
      for (let n = 0; n < 4; n++) collide(x + 14, z - 19 - n * 2, 7 - n * 2, 2, -4, 4);
      collide(x + 14, z, 5, 16, 3, 8.5);
    }
  }

  // ---------- Häuser ----------
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  const reddish = new Set([0xb58f78, 0x9c7468, 0x7c6a68, 0xa99c94]);
  const glazed = new Set([0x51647c, 0x6d8794, 0x47505f, 0x8296a3, 0x6f93a0]);
  const kindOf = b => b.kind ?? (glazed.has(b.color) ? 2 : reddish.has(b.color) ? 0 : 1);
  const build = plan.buildings.flatMap(b => [kindOf(b), b.y0 === GROUND ? 1 : 0, houseSeed(b.x, b.z)]);
  cube.setAttribute('build', new THREE.InstancedBufferAttribute(new Float32Array(build), 3));
  const houses = new THREE.InstancedMesh(cube, facadeMaterial(), plan.buildings.length);
  const color = new THREE.Color();
  plan.buildings.forEach((b, i) => {
    dummy.position.set(b.x, (b.y0 + b.y1) / 2, b.z);
    dummy.rotation.set(0, b.angle, 0);
    dummy.scale.set(b.w, b.y1 - b.y0, b.d);
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);
    houses.setColorAt(i, color.setHex(b.color).offsetHSL(0, 0, (random() - 0.5) * 0.07));
    collide(b.x, b.z, b.w, b.d, b.y0 === GROUND ? 0 : b.y0, b.y1, b.angle);
  });
  houses.castShadow = houses.receiveShadow = true;
  houses.frustumCulled = false;
  group.add(houses);
  const fassaden = new Fassaden(world, group, plan, kindOf, GROUND);

  // Giebeldächer der Einfamilienhäuser
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.5, 0], [0.5, 0], [0, 1]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  const tiles = new THREE.InstancedMesh(gable, tileMaterial(), plan.roofs.length);
  plan.roofs.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.angle, 0);
    dummy.scale.set(r.w, r.h, r.d);
    dummy.updateMatrix();
    tiles.setMatrixAt(i, dummy.matrix);
    for (let n = 0; n < 5; n++) collide(r.x, r.z, r.w * (0.95 - n * 0.2), r.d, r.y + r.h * n / 5, r.y + r.h * (n + 1) / 5, r.angle);
    tiles.setColorAt(i, color.setHex([0x9a4f3c, 0x6e4a42, 0x55586a, 0x7d5b45][i % 4]));
  });
  tiles.castShadow = tiles.receiveShadow = true;
  tiles.frustumCulled = false;
  group.add(tiles);

  // Wassertanks und Lüftungen auf den Flachdächern, mit eigenem Zufall
  {
    let seed = 11;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const taken = new Set(plan.buildings.filter(b => b.y0 > GROUND && b.kind !== 4).map(b => `${b.x},${b.z},${b.y0}`));
    const tanks = [];
    const vents = [];
    for (const b of plan.buildings) {
      if (b.kind > 2 || b.w < 7 || b.d < 7 || taken.has(`${b.x},${b.z},${b.y1}`) || chance() < 0.25) continue;
      const at = (u, v) => [b.x + u * Math.cos(b.angle) + v * Math.sin(b.angle), b.z - u * Math.sin(b.angle) + v * Math.cos(b.angle)];
      const side = chance() < 0.5 ? -1 : 1;
      const height = b.y1 - GROUND;
      if (height > 13 && height < 95 && chance() < 0.6) tanks.push([...at(side * (b.w / 2 - 2.2), b.d / 2 - 2.2), b.y1]);
      const row = 1 + Math.floor(chance() * 3);
      for (let i = 0; i < row; i++) vents.push([...at(-side * (b.w / 2 - 1.8), -b.d / 2 + 1.7 + i * 2.1), b.y1, b.angle, i === 0 && chance() < 0.4 ? 1.9 : 1.1]);
    }
    const wood = weathered(new THREE.MeshStandardMaterial({ color: 0x7a573c, roughness: 0.95 }), 1, 'holz');
    const iron = std(0x3b3a40, 0.8);
    const zinc = std(0xa8aaab, 0.6);
    const many = (geometry, material, list, put) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((item, i) => { dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); put(item); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    };
    many(new THREE.CylinderGeometry(1.35, 1.35, 2.5, 14), wood, tanks, ([x, z, y]) => dummy.position.set(x, y + 3, z));
    many(new THREE.ConeGeometry(1.55, 1, 14), iron, tanks, ([x, z, y]) => dummy.position.set(x, y + 4.75, z));
    many(new THREE.CylinderGeometry(1.38, 1.38, 0.09, 14), iron, tanks.flatMap(t => [0, 1, 2].map(n => [...t, n])), ([x, z, y, n]) => dummy.position.set(x, y + 2.2 + n * 0.8, z));
    many(new THREE.BoxGeometry(0.16, 1.8, 0.16), iron, tanks.flatMap(t => [0, 1, 2, 3].map(n => [...t, n])), ([x, z, y, n]) => dummy.position.set(x + (n & 1 ? 0.85 : -0.85), y + 0.9, z + (n & 2 ? 0.85 : -0.85)));
    many(new THREE.BoxGeometry(1.7, 1, 1.4), zinc, vents, ([x, z, y, angle, tall]) => { dummy.position.set(x, y + tall / 2, z); dummy.rotation.y = angle; dummy.scale.y = tall; });
    many(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12), iron, vents, ([x, z, y, , tall]) => dummy.position.set(x, y + tall + 0.05, z));
    for (const [x, z, y] of tanks) { round(x, z, 1.35, y, y + 4.25); round(x, z, 1.5, y + 4.25, y + 5.2, 0.1); }
    for (const [x, z, y, angle, tall] of vents) collide(x, z, 1.7, 1.4, y, y + tall, angle);
  }

  // Bäume im Park, an der Promenade und auf Liberty Island
  const trees = [];
  for (let i = 0; i < 520; i++) {
    const x = PARK.x0 + 5 + random() * (PARK.x1 - PARK.x0 - 10);
    const z = PARK.z0 + 4 + random() * (PARK.z1 - PARK.z0 - 8);
    if (!LAKES.some(([a, b, c, d]) => ((x - a) / c) ** 2 + ((z - b) / d) ** 2 < 1)) trees.push([x, z]);
  }
  for (let x = -745; x < 760; x += 13) {
    const { west, east } = shoreAt(x);
    for (const z of [west + 8, east - 8]) if (Math.abs(x + 560) > 10 && Math.abs(x + 400) > 10 && inland(x, z) > 6) trees.push([x, z]);
  }
  for (const b of plan.blocks) if (b.homes) for (const [u, v] of [[0, -14], [0, -5.7], [0, 5.8], [0, 14]]) if (inland(b.x, b.z + v) > 9 && broadwayDistance(b.x, b.z + v) > 10) trees.push([b.x + u, b.z + v]);
  for (let i = 0; i < 16; i++) trees.push([LIBERTY.x + Math.cos(i * 0.39) * 25, LIBERTY.z + Math.sin(i * 0.39) * 25]);
  const crowns = new THREE.InstancedMesh(foliage(), leafMaterial(), trees.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.28, 1, 5), std(0x5d4636), trees.length);
  const spots = []; // für die Katzen: Stamm und Wipfel
  trees.forEach(([x, z], i) => {
    const s = 1.6 + random() * 1.7;
    spots.push({ x, z, top: GROUND + 1.6 + s * 2.02 });
    round(x, z, 0.28, GROUND - 1, GROUND + 3);
    world.crowns.push({ x, z, radius: s * 0.95, y: GROUND + 1.6 + s, tall: s * 1.12 }); // hält nur Pulse auf
    dummy.rotation.set(0, random() * 6, 0);
    dummy.scale.set(s, s * 1.2, s);
    dummy.position.set(x, GROUND + 1.6 + s, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    crowns.setColorAt(i, color.setHSL(0.28 + random() * 0.09, 0.3, 0.3 + random() * 0.09));
    dummy.scale.set(1, 3, 1);
    dummy.position.y = GROUND + 1.5;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  });
  crowns.castShadow = true;
  crowns.frustumCulled = trunks.frustumCulled = false;
  group.add(crowns, trunks);

  // Gras wächst überall, wo das Straßenbild Rasen zeigt
  const gras = new Gras(group, { map: ground.kinds, area, ground: GROUND, flip: true, here: (near => eye => eye.y < GROUND + 55 && near(eye.x, eye.z))(lawnNear(ground.kinds.image, area)) });

  // Verkehr auf den Avenues, je Richtung eine Spur
  const routes = [];
  for (let lane = -3; lane <= 3; lane++) {
    for (const way of [1, -1]) {
      const x0 = GRID_START + 10;
      const z = lane * AVENUE + way * 4;
      // Fahrspur endet, wo Ufer oder Park beginnt
      let x1 = x0;
      while (x1 < 750 && inland(x1, z) > 9 && !(lane === -1 && x1 > PARK.x0 - 12)) x1 += 10;
      if (x1 - x0 > 60) routes.push({ x0, span: x1 - x0, z, way });
    }
  }
  const ampeln = new Ampeln(world, group, plan.blocks, GROUND, { start: GRID_START, takt: BLOCK, avenue: AVENUE });
  const traffic = new Traffic(world, group, routes, random, GROUND + 0.05, ampeln);

  const update = (time, dt = 0, focus = null, standing = false) => {
    if (focus) { ampeln.update(dt); traffic.update(dt, focus, standing); fassaden.update(dt, focus); }
    screens.forEach((s, i) => { s.map.offset.y = (time * 0.05 * (i + 1)) % 1; });
  };
  update(0);
  return { group, plan, update, traffic, trees: spots, fassaden, gras, overlay, ampeln, covers: ground.covers };
}
