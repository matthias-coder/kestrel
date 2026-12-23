// city.js – New York im Kleinformat: Umriss, Straßenraster, Häuser, Wahrzeichen
// +x = Uptown (Nordosten), -z = Hudson, +z = East River
import * as THREE from 'three';
import { buildTraffic } from './cars.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;

export const GROUND = 5;
export const BOUNDS = { x: 930, z: 680 };
export const PARK = { x0: 182, x1: 518, z0: -95, z1: -9 };
export const LIBERTY = { x: -700, z: -330, radius: 36 };
// Mittlere Haushöhe von Süd nach Nord: Hochhäuser links, Einfamilienhäuser rechts
const SKYLINE = [[-720, 128], [-600, 108], [-460, 82], [-300, 62], [-120, 47], [60, 35], [220, 25], [400, 16], [540, 10], [580, 6]];
const SUBURB = 560;        // ab hier nur noch Einfamilienhäuser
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

// Abstand zum Ufer, positiv = an Land
export function inland(x, z) {
  const { west, east } = shoreAt(x);
  return Math.min(z - west, east - z, x + 765, 795 - x);
}
export const brooklynShore = x => 350 + 18 * Math.sin(x * 0.008);
export const jerseyShore = x => -545 + 15 * Math.sin(x * 0.01);

export function cityHeight(x, z) {
  const d = Math.max(inland(x, z), z - brooklynShore(x), jerseyShore(x) - z, LIBERTY.radius - Math.hypot(x - LIBERTY.x, z - LIBERTY.z));
  return lerp(-14, GROUND, smoothstep(d, -6, 6));
}

export const COURSE = [[-200, 40, -290], [20, 50, -235], [200, 62, -165], [310, 38, -52], [450, 38, -52], [540, 62, 60], [170, 88, 104],
  [110, 62, 225], [-230, 45, 262], [-560, 62, 252], [-840, 50, 90], [-780, 50, -230]];

export const PLACES = [
  { name: 'Empire State Building', x: -43, z: 26 }, { name: 'Chrysler Building', x: 41, z: 78 }, { name: 'Times Square', x: 20, z: -60 },
  { name: 'Rockefeller Center', x: 83, z: -26 }, { name: 'Vereinte Nationen', x: 41, z: 138 }, { name: 'Flatiron', x: -84, z: -16 },
  { name: 'One World Trade Center', x: -655, z: -50 }, { name: 'Brooklyn Bridge', x: -560, z: 250 }, { name: 'Manhattan Bridge', x: -400, z: 275 },
  { name: 'Freiheitsstatue', x: LIBERTY.x, z: LIBERTY.z },
];
export const DISTRICTS = [
  ['Harlem', 640, 20], ['Upper West Side', 350, -140], ['Upper East Side', 350, 78], ['Central Park', 350, -52], ['Midtown', 120, 26], ['Chelsea', -230, -78],
  ['Greenwich Village', -340, -60], ['East Village', -290, 120], ['SoHo', -450, -40], ['Chinatown', -455, 105], ['Financial District', -640, 40],
];
export const WATERS = [['Hudson River', 180, -350], ['East River', 220, 262], ['Upper Bay', -850, 220], ['New Jersey', 60, -620], ['Brooklyn', -480, 460], ['Queens', 420, 460]];

function broadwayDistance(x, z) {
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
  const heightFor = x => {
    const i = clamp(SKYLINE.findIndex(p => p[0] > x), 1, SKYLINE.length - 1);
    const [a, b] = [SKYLINE[i - 1], SKYLINE[i]];
    return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1)) * (0.86 + random() * 0.28);
  };
  const place = (x, z, w, d, angle) => {
    const reach = (w + d) / 4;
    if (inland(x, z) < reach + 9 || broadwayDistance(x, z) < reach + 7.5 || !free(x, z, reach)) return false;
    const h = heightFor(x);
    const color = h > 55 && random() < 0.6 ? glassy[Math.floor(random() * glassy.length)] : stones[Math.floor(random() * stones.length)];
    if (h > 52 && random() < 0.75) {
      // Zurückgesetzte Obergeschosse wie bei den alten Hochhäusern
      buildings.push({ x, z, w, d, angle, y0: GROUND, y1: GROUND + h * 0.55, color });
      buildings.push({ x, z, w: w * 0.74, d: d * 0.74, angle, y0: GROUND + h * 0.55, y1: GROUND + h * 0.86, color });
      buildings.push({ x, z, w: w * 0.44, d: d * 0.44, angle, y0: GROUND + h * 0.86, y1: GROUND + h, color });
    } else {
      buildings.push({ x, z, w, d, angle, y0: GROUND, y1: GROUND + h, color });
      if (h > 14 && random() < 0.5) buildings.push({ x, z, w: w * 0.3, d: d * 0.3, angle, y0: GROUND + h, y1: GROUND + h + 2.6, color: 0x6a5a50 });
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
    buildings.push({ x, z, w, d, angle: turn, y0: GROUND, y1: GROUND + h, color: paint });
    roofs.push({ x, z, w: w + 1, d: d + 1.1, angle: turn, y: GROUND + h, h: 2.6 });
  };
  // Einen Block lückenlos mit Häusern füllen
  const fill = (cx, cz, w, d, angle, big) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c];
    if (cx > SUBURB) {
      for (const u of [-8, 8]) for (const v of [-11.5, 0, 11.5]) home(...at(u, v), random() < 0.5 ? 0 : Math.PI);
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
      blocks.push({ x: cx, z: cz, w: 30, d: 34, angle: 0 });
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
  // Niedrige Bebauung an den Ufern gegenüber
  const shores = [];
  for (let x = -900; x <= 900; x += 34) {
    for (let r = 0; r < 5; r++) {
      for (const side of [1, -1]) {
        const z = side > 0 ? brooklynShore(x) + 26 + r * 36 : jerseyShore(x) - 26 - r * 36;
        if (Math.abs(z) > 740 || (side > 0 && (Math.abs(x + 560) < 24 || Math.abs(x + 400) < 24) && r < 2)) continue;
        const h = 9 + random() * 6;
        const w = 17 + random() * 9;
        const d = 17 + random() * 10;
        shores.push({ x: x + random() * 5, z: z + random() * 4, w, d, angle: 0, y0: GROUND, y1: GROUND + h, color: stones[Math.floor(random() * stones.length)] });
      }
    }
  }
  return { blocks, buildings: [...buildings, ...shores], roofs };
}

// ---------- Fassaden: Fenster entstehen im Shader aus der echten Hausgröße ----------

function facadeMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying vec3 vFace; flat varying float vHouse;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 houseSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vWall = (position + vec3(0.5)) * houseSize; vFace = normal; vHouse = fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.291)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying vec3 vFace; flat varying float vHouse;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wallSide = 1.0 - step(0.5, abs(vFace.y));
        vec2 grid = vec2((abs(vFace.x) > 0.5 ? vWall.z : vWall.x) / 2.7, vWall.y / 3.5);
        vec2 spot = fract(grid);
        vec2 blur = fwidth(grid);
        float near = 1.0 - smoothstep(0.25, 0.7, max(blur.x, blur.y)); // fern zu einer Fläche verschmelzen, sonst flimmert es
        float pane = step(0.2, spot.x) * step(spot.x, 0.8) * step(0.28, spot.y) * step(spot.y, 0.82);
        float dice = fract(sin(dot(floor(grid) + vHouse * 91.0, vec2(12.98, 78.23))) * 43758.5);
        float paneMix = wallSide * mix(0.32, pane, near);
        float litMix = wallSide * mix(0.1, pane * step(0.68, dice), near);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.13, 0.2), paneMix * 0.75);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += litMix * vec3(1.0, 0.66, 0.34) * 0.75;');
  };
  return material;
}

// Bodenbild mit Straßen, Gehwegen und Park
function groundTexture(plan) {
  const k = 2.5;
  const area = { x: -800, z: -230, w: 1620, d: 460 };
  const canvas = document.createElement('canvas');
  canvas.width = area.w * k;
  canvas.height = area.d * k;
  const ctx = canvas.getContext('2d');
  ctx.scale(k, k);
  ctx.translate(-area.x, -area.z);
  traceIsland(ctx, 5);
  ctx.clip();
  ctx.fillStyle = '#4a4a55';
  ctx.fillRect(area.x, area.z, area.w, area.d);
  // Uferpromenade
  traceIsland(ctx, 5);
  ctx.strokeStyle = '#6f8a68';
  ctx.lineWidth = 11;
  ctx.stroke();
  // Mittelstreifen der Avenues und des Broadways
  ctx.strokeStyle = '#d8c98a';
  ctx.lineWidth = 0.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) { ctx.moveTo(GRID_START, i * AVENUE); ctx.lineTo(780, i * AVENUE); }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const b of plan.blocks) {
    ctx.save();
    ctx.translate(b.x, b.z);
    ctx.rotate(-b.angle);
    ctx.fillStyle = b.x > SUBURB ? '#6d8f5c' : '#918c92'; // Rasen statt Pflaster
    ctx.fillRect(-b.w / 2 - 1.5, -b.d / 2 - 1.5, b.w + 3, b.d + 3);
    ctx.restore();
  }
  ctx.lineJoin = 'round';
  ctx.beginPath();
  BROADWAY.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  ctx.strokeStyle = '#4a4a55';
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = '#d8c98a';
  ctx.lineWidth = 0.5;
  ctx.setLineDash([5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawPark(ctx, { grass: '#567d52', path: '#c9b48d', lake: '#4d8297' });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, area };
}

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

// ---------- Aufbau der Szene ----------

export function buildCity(world, reserved) {
  const { random } = world;
  const plan = planCity(random, [
    ...reserved, { x: -43, z: 26, radius: 19 }, { x: 41, z: 78, radius: 17 }, { x: 83, z: -26, radius: 17 }, { x: 41, z: 138, radius: 15 },
    { x: -84, z: -14, radius: 17 }, { x: -650, z: -52, radius: 34 },
  ]);
  const group = new THREE.Group();
  world.scene.add(group);
  const std = (color, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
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
  const tier = (x, z, w, d, y0, y1, color) => plan.buildings.push({ x, z, w, d, angle: 0, y0, y1, color });

  const ground = groundTexture(plan);
  const { area } = ground;
  const overlay = add(new THREE.PlaneGeometry(area.w, area.d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ground.texture, alphaTest: 0.5, roughness: 0.95 }), area.x + area.w / 2, GROUND, area.z + area.d / 2);
  overlay.castShadow = false;

  // Empire State Building
  for (const [w, d, y0, y1] of [[33, 30, 0, 28], [25, 23, 28, 92], [19, 17, 92, 138], [11, 10, 138, 156]]) tier(-43, 26, w, d, GROUND + y0, GROUND + y1, 0xc4b8a6);
  add(new THREE.CylinderGeometry(1.6, 3.6, 16, 12), steel, -43, GROUND + 164, 26);
  add(new THREE.CylinderGeometry(0.15, 0.5, 22, 6), steel, -43, GROUND + 183, 26);
  // Chrysler Building mit gestaffelter Stahlkrone
  for (const [w, y0, y1] of [[29, 0, 34], [18, 34, 112]]) tier(41, 78, w, w, GROUND + y0, GROUND + y1, 0xb9bcc0);
  for (let i = 0; i < 6; i++) {
    const r = 9.5 - i * 1.5;
    add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), steel, 41, GROUND + 112 + i * 4.6, 78);
    add(new THREE.TorusGeometry(r + 0.05, 0.16, 6, 28).rotateX(Math.PI / 2), lamp, 41, GROUND + 112.4 + i * 4.6, 78);
  }
  add(new THREE.ConeGeometry(1.4, 28, 8), steel, 41, GROUND + 152, 78);
  collide(41, 78, 13, 13, GROUND + 112, GROUND + 132);
  // Rockefeller Center, Vereinte Nationen
  tier(83, -26, 29, 13, GROUND, GROUND + 102, 0xc2b49f);
  tier(83, -14.5, 29, 9, GROUND, GROUND + 38, 0xc2b49f);
  tier(41, 141, 10, 24, GROUND, GROUND + 64, 0x6f93a0);
  tier(52, 134, 11, 18, GROUND, GROUND + 9, 0xd8d3c8);
  // Flatiron: Keil zwischen Broadway und Fifth Avenue
  {
    const shape = new THREE.Shape([[-104, 10], [-66, 10], [-66, 24]].map(([a, b]) => new THREE.Vector2(a, b)));
    add(new THREE.ExtrudeGeometry(shape, { depth: 46, bevelEnabled: false }).rotateX(-Math.PI / 2), stone, 0, GROUND, 0);
    for (let i = 0; i < 9; i++) add(new THREE.ExtrudeGeometry(new THREE.Shape([[-105, 9.6], [-65.6, 9.6], [-65.6, 24.6]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.5, bevelEnabled: false }).rotateX(-Math.PI / 2), std(0x8f7f6c), 0, GROUND + 5 + i * 5.1, 0);
    collide(-72, -15.5, 12, 11, GROUND, GROUND + 47);
    collide(-88, -12.5, 20, 5, GROUND, GROUND + 47);
  }
  // One World Trade Center und die beiden Wasserbecken der Gedenkstätte
  {
    const tower = add(new THREE.CylinderGeometry(11, 18, 178, 8), std(0x7fa3b8, 0.12, 0.7), -655, GROUND + 89, -50);
    tower.geometry.computeVertexNormals();
    tower.material.flatShading = true;
    add(new THREE.CylinderGeometry(0.2, 0.9, 38, 8), steel, -655, GROUND + 197, -50);
    add(new THREE.TorusGeometry(11, 0.3, 6, 8).rotateX(Math.PI / 2), lamp, -655, GROUND + 178, -50);
    collide(-655, -50, 30, 30, GROUND, GROUND + 60);
    collide(-655, -50, 25, 25, GROUND + 60, GROUND + 178);
    for (const z of [-64, -40]) {
      add(new THREE.BoxGeometry(15, 0.3, 15), std(0x33343c), -625, GROUND + 0.1, z);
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
    add(new THREE.BoxGeometry(0.4, 7 + (i % 3) * 2.5, 9), screens[i % 4], east ? 26.4 : 13.6, GROUND + 12 + (i % 3) * 4, z);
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
    world.towers.push({ x: LIBERTY.x, z: LIBERTY.z, radius: 16, base: 0, top: GROUND + 6 });
    world.towers.push({ x: LIBERTY.x, z: LIBERTY.z, radius: 6, base: GROUND + 5, top: GROUND + 51 });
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
    }
    const hangers = [];
    const cable = (z0, y0, z1, y1, sag) => {
      const at = k => lerp(y0, y1, k) - 4 * sag * k * (1 - k);
      for (const u of [-6.2, 6.2]) {
        const points = Array.from({ length: 17 }, (_, i) => new THREE.Vector3(x + u, at(i / 16), lerp(z0, z1, i / 16)));
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.32, 5), steel, 0, 0, 0);
        for (let i = 1; i < 14; i++) hangers.push([x + u, at(i / 14), lerp(z0, z1, i / 14)]);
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
    }
  }

  // ---------- Häuser ----------
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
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

  // Giebeldächer der Einfamilienhäuser
  const gable = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.5, 0], [0.5, 0], [0, 1]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  const tiles = new THREE.InstancedMesh(gable, std(0xffffff, 0.9), plan.roofs.length);
  plan.roofs.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.angle, 0);
    dummy.scale.set(r.w, r.h, r.d);
    dummy.updateMatrix();
    tiles.setMatrixAt(i, dummy.matrix);
    tiles.setColorAt(i, color.setHex([0x9a4f3c, 0x6e4a42, 0x55586a, 0x7d5b45][i % 4]));
  });
  tiles.castShadow = tiles.receiveShadow = true;
  tiles.frustumCulled = false;
  group.add(tiles);

  // Bäume im Park, an der Promenade und auf Liberty Island
  const trees = [];
  const lakes = [[285, -56, 30, 18], [395, -52, 44, 24], [495, -30, 16, 13]];
  for (let i = 0; i < 520; i++) {
    const x = PARK.x0 + 5 + random() * (PARK.x1 - PARK.x0 - 10);
    const z = PARK.z0 + 4 + random() * (PARK.z1 - PARK.z0 - 8);
    if (!lakes.some(([a, b, c, d]) => ((x - a) / c) ** 2 + ((z - b) / d) ** 2 < 1)) trees.push([x, z]);
  }
  for (let x = -745; x < 760; x += 13) {
    const { west, east } = shoreAt(x);
    for (const z of [west + 8, east - 8]) if (Math.abs(x + 560) > 10 && Math.abs(x + 400) > 10 && inland(x, z) > 6) trees.push([x, z]);
  }
  for (const b of plan.blocks) if (b.x > SUBURB) for (const [u, v] of [[0, -14], [0, -5.7], [0, 5.8], [0, 14]]) if (inland(b.x, b.z + v) > 9 && broadwayDistance(b.x, b.z + v) > 10) trees.push([b.x + u, b.z + v]);
  for (let i = 0; i < 16; i++) trees.push([LIBERTY.x + Math.cos(i * 0.39) * 25, LIBERTY.z + Math.sin(i * 0.39) * 25]);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), trees.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.28, 1, 5), std(0x5d4636), trees.length);
  const spots = []; // für die Katzen: Stamm und Wipfel
  trees.forEach(([x, z], i) => {
    const s = 1.6 + random() * 1.7;
    spots.push({ x, z, top: GROUND + 1.6 + s * 2.02 });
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
  const drive = buildTraffic(group, routes, random, GROUND + 0.05);

  const update = time => {
    drive(time);
    screens.forEach((s, i) => { s.map.offset.y = (time * 0.05 * (i + 1)) % 1; });
  };
  update(0);
  return { group, plan, update, trees: spots };
}
