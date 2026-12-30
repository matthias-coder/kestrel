// anatomie.js – menschliche Körperflächen: Rumpf, Arme, Beine, Hände. Der Unteranzug ist die Fläche selbst,
// Panzerplatten werden als Ausschnitte daraufgelegt und folgen so Muskeln und Rundungen
import * as THREE from 'three';

const { PI, sin, cos, sign, abs, hypot, sqrt } = Math;
const bell = (v, middle, width) => Math.exp(-(((v - middle) / width) ** 2));

// rings: [Höhe, halbe Breite, Tiefe nach vorn, Tiefe nach hinten, seitlicher Versatz], von oben oder unten sortiert.
// swell(a, y) = zusätzliche Wölbung, a = Winkel um die Senkrechte: 0 vorn, PI/2 rechts, PI hinten
export function surface(rings, { swell = null, square = 2.25 } = {}) {
  const rows = [...rings].map(r => [...r, 0].slice(0, 5)).sort((a, b) => a[0] - b[0]);
  const measured = new Map();
  const measure = y => {
    let size = measured.get(y);
    if (!size) {
      if (measured.size > 400) measured.clear();
      measured.set(y, size = sized(y));
    }
    return size;
  };
  const sized = y => {
    if (y <= rows[0][0]) return rows[0].slice(1);
    if (y >= rows.at(-1)[0]) return rows.at(-1).slice(1);
    const i = rows.findIndex(r => r[0] > y) - 1;
    const [p, q] = [rows[i], rows[i + 1]];
    const [o, r] = [rows[i - 1] ?? p, rows[i + 2] ?? q];
    const h = q[0] - p[0];
    const t = (y - p[0]) / h;
    // Hermite mit echten Abständen, damit ungleich verteilte Ringe keine Wellen schlagen
    return [1, 2, 3, 4].map(k => {
      const m0 = (q[k] - o[k]) / (q[0] - o[0]) * h;
      const m1 = (r[k] - p[k]) / (r[0] - p[0]) * h;
      return (2 * t ** 3 - 3 * t * t + 1) * p[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * q[k] + (t ** 3 - t * t) * m1;
    });
  };
  const at = (a, y, lift = 0) => {
    const [w, f, b, shift] = measure(y);
    const d = cos(a) > 0 ? f : b;
    const bump = swell ? swell(a, y) : 0;
    const x = sign(sin(a)) * abs(sin(a)) ** (2 / square) * w;
    const z = -sign(cos(a)) * abs(cos(a)) ** (2 / square) * d;
    const [nx, nz] = [sin(a) / w, -cos(a) / d];
    const n = (lift + bump) / hypot(nx, nz);
    return new THREE.Vector3(x + shift + nx * n, y, z + nz * n);
  };
  const radius = y => { const [w, f, b] = measure(y); return (w * 2 + f + b) / 4; };
  // Richtungen auf der Fläche: rundherum, hinauf, hinaus
  const frame = (a, y, lift = 0) => {
    const e = 0.004;
    const around = at(a + e * 5, y, lift).sub(at(a - e * 5, y, lift)).normalize();
    const up = at(a, y + e, lift).sub(at(a, y - e, lift)).normalize();
    return { around, up, out: up.clone().cross(around).normalize() };
  };
  return { at, frame, radius, low: rows[0][0], high: rows.at(-1)[0] };
}

// deep: 0 = frei liegend, 1 = tief in einer Fuge; der Lack wird dort dunkler, siehe growable in player.js
const build = (positions, normals, uvs, index, deep = null) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (deep) g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1));
  if (index) g.setIndex(index);
  return g;
};

// Geschlossene Hülle rundherum von low bis high; mit lift bekommt sie umgelegte Ränder
export function hull(face, { low = face.low, high = face.high, lift = 0, sides = 22, step = 0.04, lip = lift ? 0.016 : 0 } = {}) {
  const count = Math.max(1, Math.round((high - low) / step));
  const rows = [];
  if (lip) rows.push([low, lift - lip, -1]);
  for (let i = 0; i <= count; i++) rows.push([low + (high - low) * i / count, lift, 0]);
  if (lip) rows.push([high, lift - lip, 1]);
  const [positions, normals, uvs, index, deep] = [[], [], [], [], []];
  rows.forEach(([y, l, edge], r) => {
    for (let c = 0; c <= sides; c++) {
      const a = PI + c / sides * PI * 2;
      const { out, up } = face.frame(a, y, l);
      if (edge) out.lerp(up, edge * 0.7 * edge).addScaledVector(up, edge < 0 ? -1.4 : 0).normalize();
      positions.push(...face.at(a, y, l));
      normals.push(...out);
      uvs.push(c / sides, r / rows.length);
      deep.push(edge ? 1 : 0);
      const n = r * (sides + 1) + c;
      if (r < rows.length - 1 && c < sides) index.push(n, n + sides + 1, n + 1, n + 1, n + sides + 1, n + sides + 2);
    }
  });
  // Deckel
  for (const [r, dir] of lip ? [] : [[0, -1], [rows.length - 1, 1]]) {
    const start = positions.length / 3;
    const y = rows[r][0];
    const middle = face.at(0, y, lift).add(face.at(PI, y, lift)).multiplyScalar(0.5);
    positions.push(...middle); normals.push(0, dir, 0); uvs.push(0.5, 0.5);
    for (let c = 0; c <= sides; c++) {
      positions.push(...face.at(PI + c / sides * PI * 2, y, lift)); normals.push(0, dir, 0); uvs.push(c / sides, 0);
      if (c < sides) index.push(start, ...(dir > 0 ? [start + c + 2, start + c + 1] : [start + c + 1, start + c + 2]));
    }
  }
  return build(positions, normals, uvs, index, lip ? deep : null);
}

// Dreiecke teilen, bis keine Kante länger als size ist. Gleiche Kanten werden gleich geteilt, es entstehen keine Risse
function refine(geometry, size) {
  const { position: p, normal: n } = geometry.attributes;
  const done = [];
  const middle = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const long = (a, b) => abs(a[0] - b[0]) > size || abs(a[1] - b[1]) > size * 2; // quer krümmt sich der Körper stärker als längs
  const cut = (a, b, c) => {
    const [x, y, z] = [long(a, b), long(b, c), long(c, a)];
    if (!x && !y && !z) { done.push(a, b, c); return; }
    const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
    if (x && y && z) { cut(a, ab, ca); cut(ab, b, bc); cut(ca, bc, c); cut(ab, bc, ca); }
    else if (x && y) { cut(ab, b, bc); cut(a, ab, bc); cut(a, bc, c); }
    else if (y && z) { cut(bc, c, ca); cut(b, bc, ca); cut(b, ca, a); }
    else if (z && x) { cut(ca, a, ab); cut(c, ca, ab); cut(c, ab, b); }
    else if (x) { cut(a, ab, c); cut(ab, b, c); }
    else if (y) { cut(b, bc, a); cut(bc, c, a); }
    else { cut(c, ca, b); cut(ca, a, b); }
  };
  const vertex = i => [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)];
  for (let i = 0; i < p.count; i += 3) if (p.getZ(i) > 0 || p.getZ(i + 1) > 0 || p.getZ(i + 2) > 0) cut(vertex(i), vertex(i + 1), vertex(i + 2)); // Rückseiten liegen am Körper an
  return done;
}

// Umriss nach innen versetzt; an spitzen Ecken begrenzt, damit nichts überschlägt
function inset(outline, by) {
  const area = outline.reduce((sum, [x, y], i) => { const [u, v] = outline[(i + 1) % outline.length]; return sum + x * v - u * y; }, 0);
  const way = Math.sign(area);
  return outline.map(([x, y], i) => {
    const [ax, ay] = outline.at(i - 1);
    const [bx, by_] = outline[(i + 1) % outline.length];
    const [l, m] = [hypot(x - ax, y - ay) || 1, hypot(bx - x, by_ - y) || 1];
    const [nx, ny, ox, oy] = [-(y - ay) / l, (x - ax) / l, -(by_ - y) / m, (bx - x) / m];
    const k = way * by / Math.max(0.45, 1 + nx * ox + ny * oy);
    return [x + (nx + ox) * k, y + (ny + oy) * k];
  });
}

// Panzerplatte: Umriss in Metern um (turn, y) auf der Fläche, thick = Stärke, lift = Abstand zur Haut.
// Die Schräge liegt innerhalb des Umrisses, so bleiben Fugen offen. tier = Höhe einer zweiten, eingerückten Ebene,
// holes = Durchbrüche in der unteren Ebene, etwa für die Augen
export function panel(face, outline, { turn = 0, y = 0, lift = 0.008, thick = 0.014, bevel = 0.006, tier = 0, rim = 0.013, holes = [] } = {}) {
  const [positions, normals, uvs, deep] = [[], [], [], []];
  const r = face.radius(y) + lift;
  const layer = (points, base, height, edge, shade, cuts = []) => {
    const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(px, py)));
    for (const cut of cuts) shape.holes.push(new THREE.Path(cut.map(([px, py]) => new THREE.Vector2(px, py))));
    const flat = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: true, bevelSize: edge, bevelOffset: -edge, bevelThickness: edge, bevelSegments: 1, steps: 1, curveSegments: 6 });
    const vertices = refine(flat.index ? flat.toNonIndexed() : flat, 0.042);
    flat.dispose();
    const spots = new Map(); // Nachbardreiecke teilen sich Ecken; jede wird nur einmal auf den Körper gelegt
    for (let i = 0; i < vertices.length; i += 3) {
      for (const [px, py, pz, nx, ny, nz] of [vertices[i], vertices[i + 2], vertices[i + 1]]) { // Drehsinn kehrt sich beim Auflegen um
        const key = `${px},${py},${pz}`;
        let spot = spots.get(key);
        if (!spot) {
          const a = turn + px / r;
          spots.set(key, spot = { at: face.at(a, y + py, base + pz), ...face.frame(a, y + py, base + pz) });
        }
        const { at, around, up, out } = spot;
        const [x_, y_, z_] = [around.x * nx + up.x * ny + out.x * nz, around.y * nx + up.y * ny + out.y * nz, around.z * nx + up.z * ny + out.z * nz];
        const l = hypot(x_, y_, z_) || 1;
        positions.push(at.x, at.y, at.z);
        normals.push(x_ / l, y_ / l, z_ / l);
        uvs.push(px * 2, py * 2);
        deep.push(pz <= height * 0.5 ? shade : 0);
      }
    }
  };
  layer(outline, lift, thick, bevel, 0.9, holes);
  if (tier) layer(inset(outline, bevel + rim), lift + thick + bevel, tier, Math.min(0.004, tier / 2), 0.75);
  return build(positions, normals, uvs, null, deep);
}

// Einfacher Zylinder, für gewölbte Klappen
// Kugelfläche für Platten auf der Schulter
export const globe = r => surface(Array.from({ length: 9 }, (_, i) => { const y = -0.4 + i * 0.17; const w = Math.sqrt(1 - Math.min(0.97, y * y)) * r; return [y * r, w, w, w]; }), { square: 2 });
export const round = r => surface([[-1, r, r, r], [1, r, r, r]], { square: 2 });

// ---------- Maße, jeweils um das Gelenk ----------
const both = a => abs(Math.atan2(sin(a), cos(a))); // Abstand zur Mitte vorn

// Brust mit Brustmuskeln, Rippenbogen, Schulterblättern und Rückenfurche; der Halsansatz steigt zum Nacken an
export const TORSO = surface([
  [-0.08, 0.148, 0.1, 0.108], [0.03, 0.146, 0.098, 0.1], [0.12, 0.149, 0.101, 0.099], [0.22, 0.17, 0.114, 0.111], [0.33, 0.2, 0.134, 0.13],
  [0.43, 0.217, 0.143, 0.143], [0.51, 0.212, 0.13, 0.14], [0.57, 0.175, 0.1, 0.118], [0.615, 0.13, 0.078, 0.095], [0.66, 0.088, 0.064, 0.076],
], { square: 2.35, swell: (a, y) => 0.016 * bell(both(a), 0.62, 0.42) * bell(y, 0.44, 0.065) + 0.012 * bell(both(a), PI - 0.62, 0.4) * bell(y, 0.45, 0.09) - 0.009 * bell(both(a), PI, 0.16) * bell(y, 0.3, 0.2) });
export const PELVIS = surface([
  [-0.17, 0.085, 0.066, 0.08], [-0.12, 0.15, 0.092, 0.118], [-0.04, 0.174, 0.104, 0.126], [0.04, 0.164, 0.102, 0.112], [0.12, 0.149, 0.1, 0.1],
], { swell: (a, y) => 0.016 * bell(both(a), PI - 0.55, 0.42) * bell(y, -0.07, 0.06) });
// Hals: leicht nach vorn geneigt; unten schmaler, damit er sich im festen Kragen frei dreht. Die Kopfwender laufen schräg vom Ohr zum Brustbein
const cord = y => 0.42 + (y + 0.06) / 0.14 * 1.35;
export const NECK = surface([
  [-0.05, 0.05, 0.045, 0.05], [-0.015, 0.062, 0.053, 0.058], [0.02, 0.067, 0.06, 0.062], [0.06, 0.066, 0.063, 0.061], [0.12, 0.066, 0.066, 0.06],
], { square: 2.1, swell: (a, y) => 0.009 * bell(both(a), cord(y), 0.24) + 0.004 * bell(both(a), 0, 0.2) * bell(y, 0.025, 0.014) - 0.004 * bell(both(a), 0, 0.22) * bell(y, -0.04, 0.02) });
export const UPPER_ARM = s => surface([
  [0.075, 0.03, 0.034, 0.034], [0.05, 0.058, 0.06, 0.06], [0, 0.072, 0.075, 0.075, s * 0.004], [-0.07, 0.069, 0.073, 0.071, s * 0.005], [-0.14, 0.057, 0.066, 0.063],
  [-0.21, 0.052, 0.064, 0.058], [-0.3, 0.046, 0.05, 0.05], [-0.38, 0.044, 0.045, 0.047],
]);
export const FOREARM = s => surface([
  [0.03, 0.043, 0.044, 0.045], [-0.03, 0.05, 0.051, 0.05, s * 0.003], [-0.09, 0.053, 0.053, 0.051, s * 0.005], [-0.16, 0.047, 0.049, 0.047, s * 0.003], [-0.24, 0.036, 0.041, 0.04], [-0.33, 0.028, 0.035, 0.034],
]);
export const THIGH_FORM = s => surface([
  [0.05, 0.07, 0.076, 0.08], [-0.03, 0.095, 0.098, 0.1], [-0.12, 0.099, 0.105, 0.101, s * 0.003], [-0.22, 0.09, 0.1, 0.092, s * 0.003], [-0.32, 0.075, 0.084, 0.078], [-0.41, 0.064, 0.068, 0.064], [-0.48, 0.058, 0.06, 0.056],
]);
export const SHIN_FORM = s => surface([
  [0.05, 0.057, 0.06, 0.055], [-0.02, 0.058, 0.062, 0.055], [-0.08, 0.058, 0.055, 0.066], [-0.15, 0.064, 0.051, 0.082, s * 0.002], [-0.22, 0.061, 0.048, 0.08], [-0.31, 0.047, 0.043, 0.057], [-0.4, 0.037, 0.039, 0.041], [-0.5, 0.035, 0.04, 0.038],
]);
// Helm um seine Mitte: hoch und schmal, Schläfen fast senkrecht, kantiger Kiefer, stumpfes Kinn.
// t läuft von -1 (Kinn) bis 1 (Scheitel); liefert Höhe, Breite, Tiefe vorn und hinten
const HELMET_SQUARE = 2.6;
const helmetRing = t => {
  const down = Math.max(0, -t);
  const n = t > 0 ? 2.9 : 3.6;
  const round = Math.max(0, 1 - abs(t) ** n) ** (1 / n);
  return [t * (t > 0 ? 0.162 : 0.152), 0.1 * (1 - 0.2 * down ** 2.2) * round, 0.134 * (1 + 0.03 * down) * round, 0.138 * (1 - 0.4 * down ** 1.7) * round];
};
export const HELMET = surface(Array.from({ length: 25 }, (_, i) => helmetRing(-0.98 + i * 0.98 / 12)), { square: HELMET_SQUARE });
// Kugelteil mit Radius r um den Ursprung in die Helmform bringen; full = Radius, der genau auf der Fläche liegt
export function helmetShape(geometry, full) {
  const { position: p } = geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = hypot(x, y, z);
    const flat = hypot(x, z) || 1;
    const [height, w, f, b] = helmetRing(Math.max(-1, Math.min(1, y / r)));
    const bend = v => sign(v) * abs(v) ** (2 / HELMET_SQUARE);
    const k = r / full;
    p.setXYZ(i, bend(x / flat) * w * k, height * k, bend(z / flat) * (z < 0 ? f : b) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}
// Helmteil der Hulkbuster: der kantige Scheitel wird zur Halbkugel. Jede Höhe schrumpft für alle Lagen gleich, so bleibt ihre Reihenfolge
export function halfGlobe(geometry) {
  const { position: p, normal: n } = geometry.attributes;
  const shrink = y => { const t = Math.min(0.995, Math.max(0, y / 0.1735)); return sqrt(1 - t * t) / (1 - t ** 2.9) ** (1 / 2.9); };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const q = shrink(y);
    const slope = (shrink(y + 0.001) - shrink(y - 0.001)) / 0.002;
    const [nx, ny, nz] = [n.getX(i) / q, n.getY(i) - slope / q * (x * n.getX(i) + z * n.getZ(i)), n.getZ(i) / q];
    const l = hypot(nx, ny, nz) || 1;
    p.setXYZ(i, x * q, y, z * q);
    n.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return geometry;
}
// Fuß: vorn der Spann, der zu den Zehen abfällt
export const BOOT = surface([
  [-0.098, 0.047, 0.196, 0.076], [-0.075, 0.049, 0.198, 0.08], [-0.055, 0.047, 0.176, 0.078], [-0.03, 0.044, 0.122, 0.072], [0, 0.042, 0.074, 0.062], [0.04, 0.043, 0.054, 0.052], [0.08, 0.045, 0.05, 0.05],
], { square: 2.3 });

// Hand am hängenden Unterarm, Handfläche zum Bein. Liefert Haut (Teller, Finger, Daumen) und Rückenplatten getrennt
export function handParts(s, size = 1) {
  const skin = [];
  const back = [];
  const spin = new THREE.Matrix4();
  const put = (list, g, x, y, z, rx = 0, rz = 0) => list.push(g.applyMatrix4(spin.makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x * size, -0.33 + y * size, z * size)));
  const palm = surface([[0.02, 0.025, 0.031, 0.031], [-0.02, 0.022, 0.036, 0.034], [-0.06, 0.021, 0.043, 0.04], [-0.095, 0.016, 0.041, 0.038]]);
  put(skin, hull(palm, { sides: 14, step: 0.03 }).scale(size, size, size), 0, 0, 0);
  put(back, panel(palm, [[-0.03, 0.05], [0.03, 0.05], [0.036, -0.026], [-0.034, -0.026]], { turn: s * PI / 2, y: -0.055, lift: 0.002, thick: 0.006, bevel: 0.003 }).scale(size, size, size), 0, 0, 0);
  // Finger leicht gekrümmt, der Mittelfinger ist der längste
  [[0.03, 0.036], [0.0105, 0.041], [-0.0095, 0.038], [-0.0285, 0.029]].forEach(([z, l], k) => {
    let [x, y, bend] = [0.002 * s, -0.095, 0.14 + k * 0.05];
    for (const [i, share] of [1, 0.72, 0.55].entries()) {
      const length = l * share;
      const r = 0.0098 - i * 0.0009 - (k === 3 ? 0.001 : 0);
      const [dx, dy] = [-s * sin(bend) * length, -cos(bend) * length];
      put(skin, new THREE.CapsuleGeometry(r * size, length * size, 2, 7), x + dx / 2, y + dy / 2, -z, 0, -s * bend);
      if (i < 2) put(back, new THREE.CapsuleGeometry(r * 0.82 * size, length * 0.55 * size, 2, 6), x + dx / 2 + s * cos(bend) * r * 0.45, y + dy / 2, -z, 0, -s * bend);
      x += dx;
      y += dy;
      bend += 0.3;
    }
  });
  put(skin, new THREE.CapsuleGeometry(0.0135 * size, 0.036 * size, 2, 7), -s * 0.008, -0.046, -0.041, 0.62);
  put(skin, new THREE.CapsuleGeometry(0.0105 * size, 0.03 * size, 2, 7), -s * 0.012, -0.084, -0.061, 0.3);
  return { skin, back };
}

// ---------- Eigene Körperformen ----------
// Verbiegt ein fertiges Teil in den Maßen seines Gelenks; die Normalen folgen über zwei benachbarte Punkte
export function warp(geometry, move) {
  const { position: p, normal: n } = geometry.attributes;
  const [at, out, a, b, home] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const e = 0.0015;
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    out.fromBufferAttribute(n, i).normalize();
    a.set(abs(out.x) < 0.8 ? 1 : 0, abs(out.x) < 0.8 ? 0 : 1, 0).cross(out).normalize();
    b.copy(out).cross(a);
    move(home.copy(at));
    move(a.multiplyScalar(e).add(at)).sub(home);
    move(b.multiplyScalar(e).add(at)).sub(home);
    out.copy(a).cross(b).normalize();
    p.setXYZ(i, home.x, home.y, home.z);
    n.setXYZ(i, out.x, out.y, out.z);
  }
  return geometry;
}
// Stützstellen [Höhe, Faktor], dazwischen weich
const along = keys => y => {
  if (y <= keys[0][0]) return keys[0][1];
  const i = keys.findIndex(([h]) => h > y);
  if (i < 0) return keys.at(-1)[1];
  const [[ya, va], [yb, vb]] = [keys[i - 1], keys[i]];
  const k = (y - ya) / (yb - ya);
  return va + (vb - va) * k * k * (3 - 2 * k);
};
const limb = (wide, deep = wide) => { const [w, d] = [along(wide), along(deep)]; return v => v.set(v.x * w(v.y), v.y, v.z * d(v.y)); };
// Weiblich: schmale Schultern und Taille, runde Hüfte, Beine laufen zum Knie schlank zu
const waistline = along([[-0.08, 0.93], [0.02, 0.83], [0.11, 0.78], [0.2, 0.81], [0.31, 0.89], [0.42, 0.93], [0.52, 0.9], [0.6, 0.94]]);
const bust = v => 0.03 * bell(abs(v.x), 0.085, 0.062) * bell(v.y, 0.425, 0.06);
const hipline = along([[-0.17, 1.12], [-0.06, 1.17], [0.0, 1.1], [0.06, 0.95], [0.12, 0.84]]);
export const SHAPES = {
  curvy: {
    waist: v => v.set(v.x * waistline(v.y), v.y, v.z < 0 ? v.z * (1 - 0.1 * bell(v.y, 0.12, 0.12)) - bust(v) : v.z),
    body: v => v.set(v.x * hipline(v.y), v.y, v.z * (v.z > 0 ? 1 + 0.12 * bell(v.y, -0.06, 0.07) : 1)),
    hip: limb([[-0.42, 0.9], [-0.3, 0.95], [-0.12, 1.1], [0, 1.08]], [[-0.42, 0.93], [-0.12, 1.05], [0, 1.05]]),
    knee: limb([[-0.5, 0.94], [-0.38, 0.86], [-0.18, 0.98], [-0.02, 0.9]]),
    shoulder: limb([[-0.34, 0.86], [-0.15, 0.9], [0, 0.9]]),
    crown: v => v.multiplyScalar(0.84),
    elbow: limb([[-0.33, 0.9], [-0.22, 0.86], [-0.09, 0.96], [0, 0.9]]),
  },
};
