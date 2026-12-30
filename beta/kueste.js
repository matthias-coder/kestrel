// kueste.js – die Küste von Malibu am Westufer des Hudson: Strand, Klippen, Berge, Küstenstraße, Strandhäuser, Palmen
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { coastMaterial, leafMaterial, roadMaterial, shining, surfMaterial, weathered } from './surfaces.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const { sin, cos, abs, hypot, exp, PI } = Math;

// Mitte der Villa auf der Landzunge und ihre Höhen: Garten, Wohnebene, Werkstatt darunter
export const VILLA = { name: 'Villa Malibu', x: -360, z: -505, ground: 48, floor: 49, shop: 43 };
const EDGE = 1150;                 // so weit reicht die Küste nach Süd und Nord

const hash = (i, j) => { const n = sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, z) => {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - j].map(f => f * f * (3 - 2 * f));
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};
const hump = (x, middle, width, power = 2) => exp(-(abs((x - middle) / width) ** power));

// Wasserlinie: gerade Küste und die Landzunge der Villa. Land liegt bei kleinerem z
const straight = x => -562 + 13 * sin(x * 0.011) + 7 * sin(x * 0.031 + 1);
export const coastShore = x => straight(x) + 100 * hump(x, VILLA.x, 104, 4) + 26 * hump(x, 520, 60);
const roadLine = x => straight(x) - 68;
const roadHeight = x => 9 + 38 * hump(x, VILLA.x, 250);

// Wege als [x, z, Höhe], gemessen ab der Villa: Zufahrt, Abzweig zum Landeplatz, Rampe zur Werkstatt
const toVilla = path => path.map(([x, z, y]) => [x + VILLA.x, z + VILLA.z, y]);
const bend = (points, n) => new THREE.CatmullRomCurve3(points.map(([x, z, y]) => new THREE.Vector3(x, y, z)), false, 'centripetal').getPoints(n).map(p => [p.x, p.z, p.y]);
export const HELIPAD = { x: VILLA.x - 72, z: VILLA.z - 66, radius: 11, y: 52 };
const DRIVES = [
  bend([[-20, -131, 45.6], [-32, -108, 46.4], [-40, -86, 47.4], [-26, -68, 48], [-10, -54, 48], [-1, -40, 48], [4, -30, 48]], 34),
  bend([[4, -30, 48], [22, -42, 48], [42, -42, 48], [55, -28, 47], [58, -8, 44.6], [50, 3, 43.1], [38, 4, 43], [31, 4, 43]], 40),
  bend([[-60.5, -73, 48.9], [-51, -80, 48.2], [-40, -86, 47.4]], 10),
].map(toVilla);

const natural = (x, z) => {
  const shore = coastShore(x);
  const slope = (coastShore(x + 2) - coastShore(x - 2)) / 4;
  const d = (shore - z) / hypot(1, slope); // Weg vom Wasser ins Land
  if (d < -40) return -14;
  const cape = hump(x, VILLA.x, 128, 4);
  // Strand, dahinter eine Böschung und Hügel, die zu Bergen wachsen
  const sand = d < 0 ? Math.max(-14, d * 0.4) : 2.4 * smoothstep(d, 0, 30);
  const back = straight(x) - z;
  const ridge = 1 - abs(noise(x * 0.0062 + 3, z * 0.0062) * 2 - 1);
  const rolling = noise(x * 0.017, z * 0.017 + 9) * 0.6 + noise(x * 0.05, z * 0.05) * 0.22;
  const inland = smoothstep(back, 80, 480);
  const flat = sand + 6.6 * smoothstep(d, 34 + 8 * noise(x * 0.06, 1), 54) + inland * (30 + 135 * ridge ** 1.6) + smoothstep(back, 78, 170) * rolling * 34;
  if (cape < 0.002) return flat;
  // Klippe: senkrechte Rinnen, dann eine Schulter bis zum Garten
  const gully = noise(x * 0.16, z * 0.035) * 9 + noise(x * 0.45, z * 0.12) * 3.5 + noise(x * 0.05, z * 0.05) * 6 - 9;
  const c = d + gully;
  const rock = d < -6 ? Math.max(-14, d * 0.7) : lerp(-4.2, 33, smoothstep(c, -8, 17)) + 9 * smoothstep(c, 13, 27) + 6 * smoothstep(c, 24, 42) + (rolling - 0.4) * 3 * smoothstep(c, 10, 30);
  return lerp(flat, Math.max(rock, inland > 0.02 ? flat : -14), smoothstep(cape, 0.0, 0.62));
};

// Abstand zu einem Weg und seine Höhe dort
const along = (path, x, z) => {
  let best = [Infinity, 0];
  for (let i = 1; i < path.length; i++) {
    const [[ax, az, ay], [bx, bz, by]] = [path[i - 1], path[i]];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best[0]) best = [d, lerp(ay, by, t)];
  }
  return best;
};
const outside = (x, z, x0, x1, z0, z1) => hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export function coastHeight(x, z) {
  if (z > -425) return -14;
  let h = natural(x, z);
  const road = abs(z - roadLine(x));
  if (road < 40) h = lerp(roadHeight(x) - 0.06, h, smoothstep(road, 8, 30));
  const [u, v] = [x - VILLA.x, z - VILLA.z];
  if (abs(u) > 110 || v < -140) return h;
  // Garten rund ums Haus, Sockel des Landeplatzes, Wege, Grube der Werkstatt
  h = lerp(VILLA.ground, h, smoothstep(outside(u, v, -34, 40, -48, -8), 6, 26));
  // Vor dem runden Wohnraum fällt der Hang steil ab, damit die Pfeiler frei stehen
  if (v > 14) h = Math.min(h, 42.3 - (v - 14) * 0.95 + 26 * smoothstep(abs(u - 7), 27, 46) + noise(x * 0.3, z * 0.3) * 1.6);
  h = lerp(HELIPAD.y - 3, h, smoothstep(hypot(x - HELIPAD.x, z - HELIPAD.z), 15, 32));
  for (const path of DRIVES) {
    const [d, y] = along(path, x, z);
    if (d < 13) h = lerp(y - 0.06, h, smoothstep(d, 4.2, 13));
  }
  const pit = outside(u, v, -26.5, 32, -14.5, 15);
  return pit < 1.6 ? lerp(Math.min(h, VILLA.shop - 0.9), h, smoothstep(pit, 0.2, 1.6)) : h;
}

// Wächst hier Rasen? Gleicher Umriss wie in coastMaterial, Wege und Haus ausgespart
export function lawnAt(x, z, y) {
  const [u, v] = [x - VILLA.x, z - VILLA.z];
  return y > 45 && hypot((x + 360) * 0.85, z + 545) < 68 && !DRIVES.some(path => along(path, x, z)[0] < 5.2) && hypot(x - HELIPAD.x, z - HELIPAD.z) > 16 && outside(u, v, -26.5, 32, -14.5, 15) > 1.5;
}

// Für die Karte
export const coastRoads = () => [Array.from({ length: 93 }, (_, i) => { const x = -EDGE + i * 25; return [x, roadLine(x)]; }), ...DRIVES];

// Stützstellen: dicht um den mittleren Bereich, draußen grob
function ticks(from, to, a, b, fine, coarse) {
  const out = [];
  for (let v = from; v < to; v += v >= a && v < b ? fine : coarse) out.push(v);
  return [...out, to];
}

function ground() {
  const xs = ticks(-EDGE, EDGE, VILLA.x - 112, VILLA.x + 112, 2, 9);
  const zs = [...ticks(-1500, -1000, 0, 0, 1, 28), ...ticks(-1000, -430, -650, -430, 2, 8).slice(1)];
  const position = new Float32Array(xs.length * zs.length * 3);
  const index = [];
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const n = j * xs.length + i;
    position.set([x, coastHeight(x, z), z], n * 3);
    if (!i || !j) return;
    const [a, b, c] = [n - xs.length - 1, n - xs.length, n - 1];
    const deep = [a, b, c, n].every(k => position[k * 3 + 1] < -9);
    if (!deep) index.push(a, c, b, b, c, n);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Band entlang eines Weges; uv.x läuft quer von -1 bis 1, uv.y zählt Meter
function ribbon(path, half, lift, height = null) {
  const [position, uv, index] = [[], [], []];
  let length = 0;
  path.forEach(([x, z, y], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    if (i) length += hypot(x - path[i - 1][0], z - path[i - 1][1]);
    for (const s of [-1, 1]) {
      const [px, pz] = [x + nx * s * half, z + nz * s * half];
      position.push(px, (height ? height(px, pz) : y) + lift, pz);
      uv.push(s, length);
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Palmwedel: geknickte, nach außen fallende Blätter
export function fronds() {
  const points = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const rise = i % 3 === 0 ? 0.75 : i % 3 === 1 ? 0.35 : 0.05;
    const at = (r, side) => {
      const y = rise * r * 1.5 - r * r * (0.9 + rise * 0.35) - abs(side) * 0.35;
      return [cos(a) * r * 3 - sin(a) * side, y * 1.5, sin(a) * r * 3 + cos(a) * side];
    };
    const wide = [0.08, 0.42, 0.4, 0.02];
    for (let k = 0; k < 3; k++) {
      const [r0, r1, w0, w1] = [k / 3, (k + 1) / 3, wide[k], wide[k + 1]];
      for (const s of [-1, 1]) {
        const [p, q, u, v] = [at(r0, 0), at(r1, 0), at(r1, s * w1), at(r0, s * w0)];
        points.push(...p, ...q, ...u, ...p, ...u, ...v);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}

export function buildCoast(world) {
  const group = new THREE.Group();
  world.scene.add(group);
  world.landscape.push(group);
  let seed = 77;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const mesh = (geometry, material, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // place setzt dummy und gibt auf Wunsch eine Farbe zurück
  const many = (geometry, material, list, place) => {
    const m = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((item, i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      const tint = place(item);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (tint) m.setColorAt(i, tint);
    });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  };
  const round = (x, z, radius, base, top) => world.towers.push({ x, z, radius, foot: radius, tip: radius, base, top });

  mesh(ground(), coastMaterial(), false);
  const highway = [];
  for (let x = -EDGE; x <= EDGE; x += 6) highway.push([x, roadLine(x), roadHeight(x)]);
  mesh(ribbon(highway, 6, 0.06), roadMaterial(true), false);
  for (const path of DRIVES) mesh(ribbon(path, 3.6, 0.07), roadMaterial(false), false);

  // Brandung an der Wasserlinie
  const surf = surfMaterial();
  const line = [];
  for (let x = -EDGE; x <= EDGE; x += abs(x - VILLA.x) < 190 ? 1.5 : 6) line.push([x, coastShore(x) + 3, 0.12]);
  mesh(ribbon(line, 8, 0), surf.material, false);

  // ---------- Strandhäuser auf Pfählen, zwischen Straße und Strand ----------
  const lots = { wall: [], trim: [], glass: [], roof: [] };
  const paint = { wall: weathered(new THREE.MeshStandardMaterial({ color: 0xe4ddcf, roughness: 0.85 })), trim: weathered(new THREE.MeshStandardMaterial({ color: 0x9a6f4a, roughness: 0.85 })),
    glass: new THREE.MeshStandardMaterial({ color: 0x35506a, roughness: 0.12, metalness: 0.5, emissive: 0x2a1c10 }), roof: weathered(new THREE.MeshStandardMaterial({ color: 0x8b8580, roughness: 0.9 })) };
  const house = (x, z, turn, base, w, d, floors, wood) => {
    const matrix = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const box = (lot, bw, bh, bd, bx, by, bz, solid = false) => {
      lots[lot].push(new THREE.BoxGeometry(bw, bh, bd).translate(bx, by, bz).applyMatrix4(matrix));
      if (!solid) return;
      const p = new THREE.Vector3(bx, 0, bz).applyMatrix4(matrix);
      world.boxes.push({ x: p.x, z: p.z, angle: turn, hx: bw / 2, hz: bd / 2, bottom: by - bh / 2, top: by + bh / 2 });
    };
    for (const px of [-1, 0, 1]) for (const pz of [-1, 1]) box('trim', 0.4, 9, 0.4, px * (w / 2 - 0.6), base - 4.5, pz * (d / 2 - 0.4));
    box('trim', w + 0.6, 0.4, d + 5, 0, base, 2.3, true);
    for (let i = 0; i < floors; i++) {
      const [bw, bd, shift] = i ? [w * 0.66, d * 0.8, w * (wood ? 0.14 : -0.14)] : [w, d, 0];
      const y = base + 0.2 + i * 3.5;
      box(wood && !i ? 'trim' : 'wall', bw, 3.3, bd, shift, y + 1.65, 0, true);
      box('glass', bw * 0.86, 2.4, 0.12, shift, y + 1.5, bd / 2 + 0.03);
      box('wall', bw + 1.2, 0.25, bd + 1.6, shift, y + 3.42, 0.4, true);
      for (let k = -1; k <= 1; k++) box('wall', 0.14, 2.5, 0.2, shift + k * bw * 0.22, y + 1.5, bd / 2 + 0.06);
    }
    box('glass', w + 0.4, 0.9, 0.06, 0, base + 0.65, d / 2 + 4.7);
  };
  let last = [-9999, 0];
  for (let x = -900; x < 910; x += 19 + random() * 9) {
    if (abs(x - VILLA.x) < 235 || (x > 420 && x < 470) || random() < 0.14) continue;
    const z = straight(x) - 41;
    if (hypot(x - last[0], z - last[1]) < 19) continue;
    last = [x, z];
    house(x, z, -Math.atan2(straight(x + 4) - straight(x - 4), 8), 7.6 + random() * 1.4, 11 + random() * 5, 9 + random() * 3, 1 + Math.floor(random() * 2.4), random() < 0.45);
  }
  // Einzelne Villen an den Hängen
  for (const [x, back] of [[-700, 128], [-600, 175], [-140, 150], [-20, 205], [110, 130], [230, 190], [340, 140], [460, 215], [590, 150], [720, 185]]) {
    const z = straight(x) - back;
    house(x, z, random() * 0.8 - 0.4, coastHeight(x, z + 8) + 2.5, 19 + random() * 6, 12, 2, random() < 0.3);
  }
  for (const [lot, parts] of Object.entries(lots)) mesh(merge(parts), paint[lot]);

  // ---------- Bewuchs ----------
  const steep = (x, z) => hypot(coastHeight(x + 1.5, z) - coastHeight(x - 1.5, z), coastHeight(x, z + 1.5) - coastHeight(x, z - 1.5)) / 3;
  const near = (x, z) => outside(x - VILLA.x, z - VILLA.z, -68, 52, -38, 28) < 1 || abs(z - roadLine(x)) < 9 || DRIVES.some(p => along(p, x, z)[0] < 6) || hypot(x - HELIPAD.x, z - HELIPAD.z) < 17;
  const shrubs = [];
  const grow = (count, spot) => {
    for (let i = 0; i < count; i++) {
      const [x, z] = spot();
      const h = coastHeight(x, z);
      if (h < 4.5 || near(x, z) || steep(x, z) > 1.5) continue;
      shrubs.push([x, h, z, 0.7 + random() ** 2 * 2]);
    }
  };
  grow(1500, () => [VILLA.x - 130 + random() * 260, VILLA.z - 125 + random() * 165]);
  grow(1900, () => { const x = -EDGE + random() * 2 * EDGE; return [x, straight(x) - 48 - random() ** 1.5 * 420]; });
  many(new THREE.IcosahedronGeometry(1, 1), leafMaterial(), shrubs, ([x, y, z, s]) => {
    dummy.position.set(x, y + s * 0.3, z);
    dummy.scale.set(s, s * 0.72, s);
    dummy.rotation.y = x;
    return color.setHSL(0.17 + random() * 0.1, 0.26, 0.24 + random() * 0.12);
  });

  const palms = [[-70, -8], [-64, 24], [-27, 19], [-24, 21], [-48, -22], [-14, -48], [14, -44], [24, -52], [-42, -58], [-22, -86], [58, 14], [62, -30], [60, 8], [-54, -92], [-94, -52], [-90, -84], [6, -76], [36, -66]].map(([x, z]) => [x + VILLA.x, z + VILLA.z]);
  for (let x = -930; x < 940; x += 21 + random() * 16) if (abs(x - VILLA.x) > 190) palms.push([x, roadLine(x) + (random() < 0.5 ? 10.5 : -11)]);
  const tall = palms.map(([x, z]) => ({ x, z, y: coastHeight(x, z), h: 8.5 + random() * 5, lean: random() * 6 })).filter(p => p.y > 3);
  many(new THREE.CylinderGeometry(0.17, 0.3, 1, 7), weathered(new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.95 })), tall, p => {
    dummy.position.set(p.x, p.y + p.h / 2 - 0.4, p.z);
    dummy.scale.y = p.h + 0.8;
    round(p.x, p.z, 0.3, p.y - 1, p.y + p.h);
  });
  many(fronds(), shining(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide })), tall, p => {
    dummy.position.set(p.x, p.y + p.h, p.z);
    dummy.rotation.y = p.lean;
    dummy.scale.setScalar(0.85 + random() * 0.35);
    return color.setHSL(0.24 + random() * 0.05, 0.38, 0.23 + random() * 0.08);
  });
  // Laubbäume und Zypressen am Landeplatz und hinter dem Haus
  const grove = [];
  for (let i = 0; i < 190; i++) {
    const x = VILLA.x - 105 + random() * 200;
    const z = VILLA.z - 122 + random() * 82;
    if (!near(x, z) && steep(x, z) < 0.8 && noise(x * 0.06, z * 0.06) > 0.45) grove.push([x, coastHeight(x, z), z, 2 + random() * 1.8, false]);
  }
  for (const [u, v] of [[-44, -14], [-46, -17], [-48, -12], [-20, -24], [-23, -25], [-26, -24], [50, 9], [51, 12]]) grove.push([VILLA.x + u, coastHeight(VILLA.x + u, VILLA.z + v), VILLA.z + v, 1.3, true]);
  many(new THREE.IcosahedronGeometry(1, 2), leafMaterial(), grove, ([x, y, z, s, slim]) => {
    dummy.position.set(x, y + (slim ? 4 : 2 + s), z);
    dummy.scale.set(s, slim ? 4.4 : s * 1.1, s);
    world.crowns.push({ x, z, radius: s * 0.9, y: dummy.position.y, tall: dummy.scale.y });
    return color.setHSL(0.25 + random() * 0.06, 0.3, 0.23 + random() * 0.09);
  });
  many(new THREE.CylinderGeometry(0.2, 0.32, 1, 6), weathered(new THREE.MeshStandardMaterial({ color: 0x5d4636, roughness: 0.95 })), grove, ([x, y, z, s, slim]) => {
    const h = slim ? 1.5 : 2.6 + s * 0.4;
    dummy.position.set(x, y + h / 2 - 0.3, z);
    dummy.scale.y = h + 0.6;
    round(x, z, 0.32, y - 1, y + h);
  });
  // Felsbrocken am Fuß der Klippe
  const rocks = [];
  for (let i = 0; i < 150; i++) {
    const x = VILLA.x - 135 + random() * 270;
    rocks.push([x, coastShore(x) + random() * 15 - 6, 0.8 + random() ** 3 * 5]);
  }
  many(new THREE.DodecahedronGeometry(1, 0), weathered(new THREE.MeshStandardMaterial({ color: 0x8a6249, roughness: 1, flatShading: true })), rocks, ([x, z, s]) => {
    dummy.position.set(x, s * 0.1, z);
    dummy.scale.set(s, s * 0.8, s * 1.1);
    dummy.rotation.set(random(), random() * 6, 0);
    if (s > 1.6) round(x, z, s * 0.85, -3, s * 0.72);
  });

  return { group, update: time => { surf.time.value = time % 2000; } };
}
