// villa.js – die Villa auf der Klippe von Malibu: geschwungene weiße Dächer, Wohnraum hinter Glas, Pool, darunter die Werkstatt
// Maße ab der Hausmitte: x nach Norden, z zum Meer; Höhen in Weltmaßen, siehe VILLA in kueste.js
import * as THREE from 'three';
import { TYPES, buildFleet } from './cars.js';
import { merge } from './dronemodels.js';
import { makeSolid } from './koerper.js';
import { HELIPAD, VILLA, coastHeight, fronds } from './kueste.js';
import { furnish } from './einrichtung.js';
import { weathered } from './surfaces.js';

const { abs, sin, cos, hypot, atan2, PI } = Math;
const { floor: MAIN, shop: SHOP, ground: GARDEN } = VILLA;
const WING = 55.9;                 // Boden im Obergeschoss unter dem langen Dach
const UPPER = 58.4;                // Boden der oberen Scheibe
const SALON = { x: 8, z: 8 };      // Mitte des runden Wohnraums
const LOFT = { x: 32, z: -19 };    // Mitte der oberen Scheibe
// Treppen: Öffnung im oberen Boden, die Stufen steigen zum Meer hin
const STAIR = { x0: -20, x1: -16.6, z0: -6, z1: 3, from: SHOP, to: MAIN };
const STAIR2 = { x0: -28, x1: -24.6, z0: -11, z1: -2, from: MAIN, to: WING };

export const villaSpot = () => ({ x: VILLA.x + 3, y: GARDEN + 1, z: VILLA.z - 32 });

const ellipse = (cx, cz, rx, rz = rx, n = 48) => Array.from({ length: n }, (_, i) => [cx + cos(i / n * PI * 2) * rx, cz + sin(i / n * PI * 2) * rz]);
const smooth = (points, n = 56) => new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal').getSpacedPoints(n).slice(0, n).map(p => [p.x, p.z]);
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// Umriss zur Mitte hin verkleinern
const shrink = (points, k) => {
  const [mx, mz] = [0, 1].map(a => points.reduce((sum, p) => sum + p[a], 0) / points.length);
  return points.map(([x, z]) => [mx + (x - mx) * k, mz + (z - mz) * k]);
};

// Körper aus Umrissen übereinander: rings = [[Höhe, Punkte], …]; hole ist überall gleich
function loft(rings, hole) {
  const points = [];
  const sides = (a, b, y0, y1) => a.forEach(([x, z], k) => {
    const n = (k + 1) % a.length;
    const [p, q, u, v] = [[x, y0, z], [a[n][0], y0, a[n][1]], [b[n][0], y1, b[n][1]], [b[k][0], y1, b[k][1]]];
    points.push(...p, ...q, ...u, ...p, ...u, ...v);
  });
  for (let i = 1; i < rings.length; i++) sides(rings[i - 1][1], rings[i][1], rings[i - 1][0], rings[i][0]);
  if (hole) sides(hole, hole, rings[0][0], rings.at(-1)[0]);
  for (const [y, outline] of [rings[0], rings.at(-1)]) {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)));
    if (hole) shape.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p))));
    const flat = new THREE.ShapeGeometry(shape).toNonIndexed().attributes.position;
    for (let i = 0; i < flat.count; i++) points.push(flat.getX(i), y, flat.getY(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}
// Umriss mit Loch als ein Linienzug, für die Kollision
const slit = (outline, hole) => {
  let best = [Infinity, 0, 0];
  outline.forEach((p, i) => hole.forEach((q, j) => { const d = hypot(p[0] - q[0], p[1] - q[1]); if (d < best[0]) best = [d, i, j]; }));
  const [, i, j] = best;
  const area = list => list.reduce((sum, [x, z], k) => { const [u, v] = list[(k + 1) % list.length]; return sum + x * v - u * z; }, 0);
  const inner = area(outline) * area(hole) > 0 ? [...hole].reverse() : hole;
  const from = inner.indexOf(hole[j]);
  return [...outline.slice(0, i + 1), ...inner.slice(from), ...inner.slice(0, from + 1), ...outline.slice(i)];
};

export function buildVilla(world) {
  const root = new THREE.Group();
  root.position.set(VILLA.x, 0, VILLA.z);
  world.scene.add(root);
  world.landscape.push(root);

  const std = (color, roughness = 0.8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...extra });
  const water = new THREE.MeshStandardMaterial({ color: 0x35c3cf, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72, emissive: 0x0d5560, side: THREE.DoubleSide });
  const materials = {
    white: weathered(std(0xe9e5dc, 0.7), 0.45), stone: weathered(std(0x9b8a78, 0.95)), floor: weathered(std(0xd6bb92, 0.4, 0, { emissive: 0x2c2116 }), 0.5), ceil: std(0xe8dfd0, 0.9, 0, { emissive: 0x6e6252 }), dark: weathered(std(0x3a3c42, 0.6, 0.2), 0.5),
    wood: weathered(std(0x7b5236, 0.6), 0.6), cloth: std(0xd8d2c6, 0.95), red: std(0x8f2a22, 0.8), black: std(0x15161a, 0.25, 0.3), chrome: std(0xc6ccd4, 0.22, 0.9), leaf: std(0x3f6a34, 0.9),
    tile: std(0x5fb7c4, 0.5), glass: new THREE.MeshStandardMaterial({ color: 0x9cc4d6, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
    water, lamp: new THREE.MeshBasicMaterial({ color: 0xffe2b4 }), blue: std(0x2f9fc0, 0.8), yellow: std(0xf2c230, 0.5), pink: std(0xe0559a, 0.5), gold: std(0xd0a040, 0.3, 0.8), holo: new THREE.MeshBasicMaterial({ color: 0x63d4ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }), fire: new THREE.MeshBasicMaterial({ color: 0xff8a32 }),
  };
  const lots = Object.fromEntries(Object.keys(materials).map(name => [name, []]));
  const put = (lot, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { lots[lot].push(geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))); };
  const tube = (lot, top, bottom, h, x, y, z, sides = 24, ...turn) => put(lot, new THREE.CylinderGeometry(top, bottom, h, sides), x, y, z, ...turn);
  const hit = (x, z, w, d, bottom, top, angle = 0) => world.boxes.push({ x: x + VILLA.x, z: z + VILLA.z, angle, hx: w / 2, hz: d / 2, bottom, top });
  // Quader ab seiner Unterkante, mit Kollision
  const block = (lot, w, h, d, x, y, z, turn = 0) => { put(lot, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, 0, turn); hit(x, z, w, d, y, y + h, turn); };
  const trim = (lot, w, h, d, x, y, z, turn = 0) => put(lot, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, 0, turn);
  const round = (x, z, radius, base, top) => world.towers.push({ x: x + VILLA.x, z: z + VILLA.z, radius, foot: radius, tip: radius, base, top });
  const firm = (rings, hole) => world.solids.push(makeSolid(rings.map(([y, points]) => ({ y, points: (hole ? slit(points, hole) : points).map(([x, z]) => [x + VILLA.x, z + VILLA.z]) }))));
  const body = (lot, rings, hole) => { put(lot, loft(rings, hole)); firm(rings, hole); };
  // Gewölbte Dächer: für die Kollision gestapelte Platten [Oberkante, Umriss], auf denen man stehen kann
  const dome = (rings, ...plates) => {
    put('white', loft(rings));
    for (const [y, outline] of plates) firm([[rings[0][0], outline], [y, outline]]);
  };
  // Wand entlang eines Linienzugs; auf Wunsch aus Glas mit Pfosten
  const wall = (points, y0, y1, glass = false, thick = 0.4) => {
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const [length, turn, x, z] = [hypot(bx - ax, bz - az), atan2(az - bz, bx - ax), (ax + bx) / 2, (az + bz) / 2];
      trim(glass ? 'glass' : 'white', length + (glass ? 0 : thick * 0.6), y1 - y0, glass ? 0.06 : thick, x, y0, z, turn);
      hit(x, z, length + 0.2, thick, y0, y1, turn);
      if (glass) { trim('dark', 0.1, y1 - y0, 0.16, bx, y0, bz, turn); trim('dark', length, 0.14, 0.16, x, y0, z, turn); }
    }
  };
  // Hitbox eines Geländers
  const rail = (points, y, high = 1.06) => {
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      hit((ax + bx) / 2, (az + bz) / 2, hypot(bx - ax, bz - az) + 0.1, 0.2, y, y + high, atan2(az - bz, bx - ax));
    }
  };
  const arc = (cx, cz, rx, rz, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cx + cos(a) * rx, cz + sin(a) * rz]; });

  // ---------- Böden ----------
  const wing = smooth([[-41, -6], [-36, -14], [-20, -17.5], [0, -17.5], [14, -16], [18, -6], [14, 6], [-8, 9], [-28, 8], [-38, 3.5]]);
  const salon = (k, extra = 0) => ellipse(SALON.x, SALON.z, 25 * k + extra, 17 * k + extra);
  const well = rect(STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1);
  const well2 = rect(STAIR2.x0, STAIR2.x1, STAIR2.z0, STAIR2.z1);
  body('white', [[MAIN - 1.3, wing], [MAIN, wing]], well);
  body('white', [[MAIN - 1.7, salon(0.8)], [MAIN - 0.75, salon(1)], [MAIN + 0.02, salon(1)]]);
  // Decke der Werkstatt, wo weder Wohnebene noch Salon darüber liegen
  body('stone', [[MAIN - 1.3, rect(-24.4, 30.4, -13, 14.2)], [GARDEN, rect(-24.4, 30.4, -13, 14.2)]], well);
  // Belag, innen warmer Stein, im Wohnraum ein runder Teppich
  put('floor', new THREE.ShapeGeometry(new THREE.Shape(ellipse(SALON.x, SALON.z, 21.3, 13.3).map(p => new THREE.Vector2(...p)))).rotateX(PI / 2), 0, MAIN + 0.045, 0);
  body('stone', [[34, rect(-38, -27.5, -11, 5)], [MAIN - 1.3, rect(-38, -27.5, -11, 5)]]);
  body('stone', [[34, rect(-28.6, -26.5, -16.2, 14.6)], [MAIN - 1.3, rect(-28.6, -26.5, -16.2, 14.6)]]);
  body('floor', [[SHOP - 1, rect(-25, 31, -13, 17)], [SHOP, rect(-25, 31, -13, 17)]]);
  body('stone', [[30, rect(-22, 28, 6, 14)], [SHOP - 1, rect(-24, 30, 4, 16)]]);

  // Pfeiler: nach unten schmale Scheiben, die unter dem Wohnraum auseinanderstreben
  const fins = [];
  for (let i = 0; i < 8; i++) {
    const a = 0.5 + i * 0.306;
    const [dx, dz] = [cos(a), sin(a)];
    const head = [SALON.x + dx * 21, SALON.z + dz * 14.2];
    const foot = [SALON.x + dx * 17, Math.max(19, SALON.z + dz * 11.5)];
    head[1] = Math.max(19.6, head[1]);
    const y0 = Math.min(...[-1, 0, 1].map(k => coastHeight(foot[0] + VILLA.x + k, foot[1] + VILLA.z + 1))) - 2.5;
    const fin = ([cx, cz], long, wide) => [[-long, -wide], [long, -wide], [long, wide], [-long, wide]].map(([u, v]) => [cx + u * dx - v * dz, cz + u * dz + v * dx]);
    const k = (44.75 - y0) / (MAIN - 1.6 - y0);
    fins.push([0, 1].map(n => foot[n] + (head[n] - foot[n]) * k));
    body('white', [[y0, fin(foot, 0.55, 0.4)], [MAIN - 1.6, fin(head, 2.5, 0.6)]]);
  }

  // Ringbalken, der die Pfeiler verbindet
  wall(fins, 44.2, 45.3, false, 0.7);

  // ---------- Wände ----------
  const top = MAIN + 5;
  wall([[-38.5, -5.6], [-34.4, -12.8], [-20, -15.8], [-5, -16]], MAIN, top);
  wall([[2, -16], [12.6, -15]], MAIN, top);
  wall([[12.6, -15], [13, -5.1]], MAIN, top, true);
  wall(arc(SALON.x, SALON.z, 21.5, 13.5, -1.335, 1.4, 17), MAIN, top, true);
  wall(arc(SALON.x, SALON.z, 21.5, 13.5, 1.74, PI, 9), MAIN, top, true);
  wall([[-13.5, 8], [-15.5, 7.2], [-22, 7], [-28.5, 6]], MAIN, top, true);
  wall([[-35.5, 3], [-37.6, 0.6], [-38.5, -5.6]], MAIN, top, true);
  // Werkstatt: Rückwand, Glasfront zum Meer, Tor zur Rampe
  const lid = MAIN - 1.3;
  wall([[30, -1], [30, -12], [-24, -12], [-24, 14]], SHOP, lid);
  wall([[30, 14], [30, 8]], SHOP, lid);
  // Erdreich hinter den Wänden, wo die Grube größer ist als der Raum
  block('stone', 57.4, 5.9, 3.6, 3.2, SHOP - 1.2, -14); block('stone', 2.6, 5.9, 20, -25.4, SHOP - 1.2, -3); block('stone', 2.2, 5.9, 6, 31.2, SHOP - 1.2, -11);
  wall([[-24, 14], [-12, 14], [0, 14]], SHOP, lid, true);
  wall([[6, 14], [18, 14], [30, 14]], SHOP, lid, true);

  // ---------- Dächer ----------
  const sweep = smooth([[-55, 4], [-45, -8], [-31, -17], [-12, -21], [4, -20], [14, -15], [16, -7], [9, 2], [-5, 6.5], [-20, 10], [-38, 9]], 72);
  const deckUp = smooth([[-42, 1], [-37, -8], [-28, -16.5], [-12, -19], [4, -18.4], [13, -14.5], [15, -7], [9, 1], [-5, 5.4], [-15, 9.5], [-24, 10], [-36, 7]], 72);
  body('white', [[top + 0.05, shrink(deckUp, 0.97)], [top + 0.6, deckUp], [WING, deckUp]], well2);
  const ridge = WING + 4.3;
  dome([[ridge, shrink(sweep, 0.95)], [ridge + 0.5, sweep], [ridge + 0.75, sweep], [ridge + 1.2, shrink(sweep, 0.93)]], [ridge + 0.75, sweep], [ridge + 1.2, shrink(sweep, 0.94)]);
  // Obergeschoss: Glas zum Meer, Wand zum Garten, zur Terrasse links offen
  const back = [[-31, -9.5], [-26, -14], [-12, -16.4], [3, -16], [10.5, -13]];
  wall(back, WING, ridge);
  wall([[10.5, -13], [12.6, -7], [7.5, -0.6], [-5.5, 3], [-16, 6.3], [-24, 7]], WING, ridge, true);
  wall([[-34, 1.5], [-34, -4], [-31, -9.5]], WING, ridge, true);
  const flat = (lot, outline, y, hole) => {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)));
    if (hole) shape.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p))));
    put(lot, new THREE.ShapeGeometry(shape).rotateX(PI / 2), 0, y, 0);
  };
  const inner = smooth([...back, [12.2, -7], [7.3, -1], [-5.5, 2.6], [-16, 5.9], [-24, 6.6], [-33.5, 1.4], [-33.6, -4]], 60);
  flat('floor', inner, WING + 0.04, well2);
  flat('ceil', shrink(inner, 1.02), ridge - 0.03);
  flat('floor', shrink(wing, 0.9), MAIN + 0.035, well);
  flat('ceil', shrink(deckUp, 0.94), top + 0.03, well2);
  flat('ceil', rect(-23.8, 29.8, -11.8, 13.8), MAIN - 1.34, well);
  const lens = (cx, cz, rx, rz, y) => {
    const ring = k => ellipse(cx, cz, rx * k, rz * k);
    dome([[y, ring(0.9)], [y + 0.55, ring(1)], [y + 0.85, ring(1)], [y + 1.35, ring(0.72)], [y + 1.65, ring(0.4)]], [y + 0.85, ring(1)], [y + 1.3, ring(0.78)], [y + 1.62, ring(0.45)]);
  };
  lens(SALON.x + 1, SALON.z + 1, 30, 20.5, top);
  flat('ceil', ellipse(SALON.x + 1, SALON.z + 1, 26.6, 18), top - 0.03);
  flat('ceil', ellipse(LOFT.x, LOFT.z, 16.4), UPPER + 4.37);
  flat('floor', ellipse(LOFT.x, LOFT.z, 12.8), UPPER + 0.04);
  flat('ceil', salon(0.79), MAIN - 1.73);
  // Runde Oberlichter
  const skylight = (x, z, r, y) => { tube('white', r + 0.5, r + 0.7, 0.5, x, y + 0.1, z, 32); tube('black', r, r, 0.12, x, y + 0.36, z, 32); tube('chrome', r * 0.34, r * 0.34, 0.16, x, y + 0.4, z, 20); round(x, z, r + 0.5, y - 0.15, y + 0.42); };
  skylight(SALON.x + 1, SALON.z + 1, 3.4, top + 1.6);
  skylight(-34, -3, 2.2, ridge + 1.15);
  // Zwei schräg geschnittene Türme
  for (const [x, z, r, h] of [[-7, -7, 3.6, 2.6], [-0.5, -11, 2.8, 3.8]]) {
    const low = ridge + 1;
    body('white', [[low, ellipse(x, z, r, r, 28)], [low + h * 0.75, ellipse(x, z, r, r, 28)]]);
    const cut = new THREE.CylinderGeometry(r, r, h * 0.25, 28);
    const { position } = cut.attributes;
    for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setY(i, position.getY(i) * (0.2 - position.getX(i) / r * 0.8));
    put('white', cut, x, low + h * 0.86, z);
    for (let u = -0.75; u < 1; u += 0.5) hit(x + u * r, z, r * 0.5, 2 * r * Math.sqrt(1 - Math.min(abs(u) + 0.1, 0.95) ** 2), low + h * 0.7, low + h * (0.885 - u * 0.1)); // Schräge in Stufen
  }

  // ---------- Obere Scheibe ----------
  body('white', [[SHOP - 3, ellipse(LOFT.x, LOFT.z, 8.2)], [MAIN - 1, ellipse(LOFT.x, LOFT.z, 9.4)], [MAIN + 0.02, ellipse(LOFT.x, LOFT.z, 9.8)]]);
  body('white', [[UPPER - 1.1, ellipse(LOFT.x, LOFT.z, 13)], [UPPER - 0.4, ellipse(LOFT.x, LOFT.z, 16)], [UPPER, ellipse(LOFT.x, LOFT.z, 16)]]);
  wall(arc(LOFT.x, LOFT.z, 13, 13, 2.35, 2.35 + PI * 2 - 0.45, 26), UPPER, UPPER + 4.4, true);
  lens(LOFT.x, LOFT.z, 18.5, 18.5, UPPER + 4.4);
  skylight(LOFT.x, LOFT.z, 3, UPPER + 6);
  for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; trim('chrome', 0.06, 1, 0.06, LOFT.x + cos(a) * 15.6, UPPER, LOFT.z + sin(a) * 15.6); }
  rail(arc(LOFT.x, LOFT.z, 15.6, 15.6, 0, PI * 2, 26), UPPER);
  put('chrome', new THREE.TorusGeometry(15.6, 0.05, 6, 64).rotateX(PI / 2), LOFT.x, UPPER + 1, LOFT.z);
  // Sitzecke, der Rest steht in einrichtung.js
  put('cloth', new THREE.TorusGeometry(3, 0.55, 8, 24, PI), LOFT.x + 2, UPPER + 0.5, LOFT.z - 9.5, -PI / 2);
  for (const [x, z] of arc(LOFT.x + 2, LOFT.z - 9.5, 3, 3, -PI, 0, 9)) round(x, z, 0.6, UPPER, UPPER + 1.05);
  tube('black', 1.2, 0.8, 0.5, LOFT.x + 2, UPPER + 0.25, LOFT.z - 8.6); round(LOFT.x + 2, LOFT.z - 8.6, 1.2, UPPER, UPPER + 0.5);

  // ---------- Treppen: Werkstatt, Wohnebene, Obergeschoss ----------
  for (const { x0, x1, z0, z1, from, to } of [STAIR, STAIR2]) {
    const steps = 17;
    const [deep, x, z] = [(z1 - z0) / steps, (x0 + x1) / 2, (z0 + z1) / 2];
    for (let i = 0; i < steps; i++) block('white', x1 - x0 - 0.4, 0.3, deep + 0.1, x, from + (i + 1) * (to - from) / (steps + 1) - 0.3, z0 + (i + 0.5) * deep);
    for (const side of [x0 - 0.1, x1 + 0.1]) {
      trim('glass', 0.08, 1, z1 - z0, side, to, z);
      trim('chrome', 0.1, 0.08, z1 - z0, side, to + 1, z);
      hit(side, z, 0.15, z1 - z0, to, to + 1.1);
    }
  }
  // Obergeschoss: Sitzecke, Schreibtisch, Bett, Geländer an der Terrasse
  block('cloth', 6, 0.6, 1.4, -12, WING, 1.5, 0.3); block('cloth', 6, 0.7, 0.4, -11.8, WING + 0.6, 2.2, 0.3);
  tube('red', 3.4, 3.4, 0.04, -12.6, WING + 0.07, -1.4, 40); tube('wood', 0.9, 0.7, 0.4, -12.6, WING + 0.2, -1.4, 20); round(-12.6, -1.4, 0.9, WING, WING + 0.4);
  block('wood', 5, 0.45, 5, 5, WING, -9.5); block('cloth', 4.6, 0.4, 4.6, 5, WING + 0.45, -9.5); trim('red', 4.65, 0.08, 2.2, 5, WING + 0.82, -8.4);
  block('dark', 4, 0.9, 1.3, -9, WING, -13.5); for (const i of [-1, 0, 1]) trim('holo', 1.1, 0.7, 0.05, -9 + i * 1.2, WING + 1.1, -13.8);
  for (const [i, [x, z]] of deckUp.entries()) {
    const [u, w] = deckUp[(i + 1) % deckUp.length];
    if (x > -33 && z < 4) continue;
    trim('chrome', 0.06, 1, 0.06, x * 0.985, WING, z * 0.985);
    rail([[x * 0.985, z * 0.985], [u * 0.985, w * 0.985]], WING);
    trim('chrome', hypot(u - x, w - z), 0.06, 0.06, (x + u) / 2 * 0.985, WING + 1, (z + w) / 2 * 0.985, atan2(z - w, u - x));
  }

  // ---------- Wohnraum ----------
  const [cx, cz] = [SALON.x + 2, SALON.z + 1];
  tube('red', 6.6, 6.6, 0.05, cx, MAIN + 0.08, cz, 48);
  for (const [from, to] of [[0.35, 2.2], [2.75, 4.6]]) { // zwei geschwungene Sofas
    for (let i = 0; i < 7; i++) {
      const a = from + (to - from) * (i + 0.5) / 7;
      const wide = (to - from) / 7 * 5.2 + 0.25;
      block('cloth', wide, 0.55, 1.5, cx + cos(a) * 4.9, MAIN + 0.05, cz + sin(a) * 4.9, PI / 2 - a);
      block('cloth', wide * 1.08, 0.6, 0.45, cx + cos(a) * 5.55, MAIN + 0.55, cz + sin(a) * 5.55, PI / 2 - a);
    }
  }
  tube('black', 1.7, 1.5, 0.12, cx, MAIN + 0.6, cz, 32); tube('chrome', 0.3, 0.7, 0.5, cx, MAIN + 0.32, cz);
  round(cx, cz, 1.6, MAIN, MAIN + 0.66);
  // Kamin mit Wasserwand
  block('stone', 1.2, 4.9, 7, 11.6, MAIN, -10);
  trim('black', 0.3, 0.9, 4, 10.95, MAIN + 0.6, -10);
  for (let i = 0; i < 9; i++) put('fire', new THREE.ConeGeometry(0.16, 0.5 + (i % 3) * 0.16, 6), 10.85, MAIN + 1, -11.5 + i * 0.38);
  trim('water', 0.06, 2.8, 5.6, 10.94, MAIN + 1.8, -10);
  // Podest mit Stufe für den Flügel
  const STAGE = MAIN + 0.36;
  body('dark', [[MAIN, ellipse(-8, 11, 4, 3.4)], [MAIN + 0.18, ellipse(-8, 11, 4, 3.4)]]);
  body('stone', [[MAIN + 0.18, ellipse(-8, 11, 3.4, 2.8)], [STAGE, ellipse(-8, 11, 3.4, 2.8)]]);
  // Flügel: geschwungener Deckel, Beine, Tasten
  const grand = smooth([[-1.5, -0.8], [0.4, -1], [1.5, -0.5], [1.3, 0.4], [0.2, 0.6], [-0.3, 1.1], [-1.5, 1.1]], 28).map(([x, z]) => [x - 7.5, z + 11]);
  put('black', loft([[STAGE + 0.75, grand], [STAGE + 1.1, grand]]));
  put('black', loft([[0, grand.map(([x, z]) => [x + 7.5, z - 11])], [0.05, grand.map(([x, z]) => [x + 7.5, z - 11])]]), -7.5, STAGE + 1.6, 11, -0.42);
  trim('cloth', 0.3, 0.06, 1.7, -9.15, STAGE + 0.85, 11.1);
  for (const [x, z] of [[-8.7, 10.4], [-8.7, 11.9], [-6.4, 10.4]]) trim('black', 0.12, 0.75, 0.12, x, STAGE, z);
  hit(-7.5, 11.1, 3, 2.1, STAGE, STAGE + 1.1);
  for (const [v, h] of [[-0.6, 1.4], [0, 1.7], [0.6, 2]]) hit(-7.5, 11 + v, 3, 0.6, STAGE + 1.1, STAGE + h + 0.05); // aufgeklappter Deckel
  block('black', 0.5, 0.5, 1.2, -10.1, STAGE, 11.1);
  // Bar, Bilder, Bäume in Kübeln, Leuchtband an der Decke
  block('wood', 0.9, 1.1, 6, -32, MAIN, -3); block('white', 1.2, 0.08, 6.2, -32, MAIN + 1.1, -3);
  for (let i = 0; i < 4; i++) { tube('chrome', 0.05, 0.05, 0.75, -30.6, MAIN + 0.38, -5.2 + i * 1.5, 8); tube('red', 0.28, 0.24, 0.12, -30.6, MAIN + 0.8, -5.2 + i * 1.5, 14); round(-30.6, -5.2 + i * 1.5, 0.28, MAIN, MAIN + 0.86); }
  for (const [x, lot] of [[-14, 'red'], [-10, 'holo'], [5, 'wood']]) { trim('black', 2.6, 1.9, 0.08, x, MAIN + 1.4, -15.55); trim(lot, 2.2, 1.5, 0.1, x, MAIN + 1.6, -15.5); }
  for (const [x, z] of [[-3, 1], [22, 0], [-35, -8], [-24, 3]]) {
    tube('white', 0.75, 0.55, 0.8, x, MAIN + 0.4, z); round(x, z, 0.75, MAIN, MAIN + 0.8);
    tube('wood', 0.06, 0.09, 1.8, x, MAIN + 1.6, z, 6); round(x, z, 0.12, MAIN, MAIN + 2.5); round(x, z, 0.9, MAIN + 2, MAIN + 3.6);
    for (let i = 0; i < 6; i++) put('leaf', new THREE.SphereGeometry(0.55, 7, 5), x + cos(i * 1.9) * 0.5, MAIN + 2.4 + (i % 3) * 0.4, z + sin(i * 1.9) * 0.5);
  }
  put('lamp', new THREE.TorusGeometry(9, 0.09, 6, 64).rotateX(PI / 2), cx, top - 0.08, cz);
  for (let i = 0; i < 7; i++) trim('lamp', 3, 0.05, 0.2, -31 + i * 6, top - 0.06, -9);

  // ---------- Werkstatt ----------
  for (let i = 0; i < 5; i++) for (const z of [-6, 3, 10]) if (!(i === 1 && z < 5)) trim('lamp', 6, 0.06, 0.3, -18 + i * 10, lid - 0.07, z);
  for (const [x, z] of [[-9, -3], [12, -3], [-9, 8], [12, 8]]) { tube('white', 0.55, 0.55, lid - SHOP, x, (lid + SHOP) / 2, z); round(x, z, 0.55, SHOP, lid); }
  block('dark', 14, 1, 1.4, 2, SHOP, -10.8); block('chrome', 8, 1, 1.6, -16, SHOP, 9.5);
  for (let i = 0; i < 5; i++) { trim('black', 2.2, 1.4, 0.08, -3.4 + i * 2.6, SHOP + 1.6, -11.6); trim('holo', 2, 1.2, 0.1, -3.4 + i * 2.6, SHOP + 1.7, -11.55); }
  // Holotisch: Scheibe und ein schwebendes Drahtmodell
  tube('black', 1.7, 1.3, 0.95, -16, SHOP + 0.48, 1.5, 28); round(-16, 1.5, 1.7, SHOP, SHOP + 0.95);
  put('holo', new THREE.TorusGeometry(1.5, 0.04, 6, 40).rotateX(PI / 2), -16, SHOP + 1, 1.5);
  // Werkzeugwand und Schränke
  for (let i = 0; i < 6; i++) { block(i % 2 ? 'red' : 'dark', 2, 1.9, 0.9, 16 + i * 2.2, SHOP, -11.2); for (const y of [0.5, 1, 1.5]) trim('chrome', 1.6, 0.05, 0.06, 16 + i * 2.2, SHOP + y, -10.72); }
  // Autos und ihre Stellplätze
  const place = new THREE.Object3D();
  const cars = [];
  for (const [index, paint, x, z, turn] of [[0, '#8e1f26', 4, 3, 0.35], [0, '#c9ced4', 5, 9.5, 0.35], [1, '#20232b', 20, 3, PI]]) {
    const suv = index === 1;
    const type = { ...TYPES[suv ? 4 : 1], paint };
    const fleet = buildFleet(root, type, 1);
    place.position.set(x, SHOP + 0.02, z);
    place.rotation.y = turn;
    place.updateMatrix();
    fleet.setMatrixAt(0, place.matrix);
    fleet.setColorAt?.(0, new THREE.Color(0xffffff));
    cars.push(fleet);
    hit(x, z, 4.8, 2, SHOP, SHOP + (suv ? 1.9 : 1.5), turn);
  }

  // ---------- Pool ----------
  const deck = smooth([[-68, 5], [-64, 17], [-50, 22], [-35, 17], [-29, 9], [-34, 1], [-41, -6], [-55, -7]]);
  const basin = smooth([[-64, 6], [-60, 14], [-49, 17.5], [-43, 13], [-48, 8.5], [-54, 3.5], [-60, 2]], 32);
  // Das Becken ist hüfttief, so läuft man hinein und wieder heraus
  put('white', loft([[GARDEN - 6, shrink(deck, 0.97)], [GARDEN + 0.6, deck]], basin));
  firm([[GARDEN - 6, shrink(deck, 0.97)], [GARDEN - 0.35, deck]]);
  firm([[GARDEN - 0.35, deck], [GARDEN + 0.6, deck]], basin);
  body('stone', [[26, shrink(deck, 0.82)], [GARDEN - 6, shrink(deck, 0.92)]]);
  flat('tile', shrink(basin, 1.02), GARDEN - 0.34);
  put('water', new THREE.ShapeGeometry(new THREE.Shape(basin.map(p => new THREE.Vector2(...p)))).rotateX(PI / 2), 0, GARDEN + 0.42, 0);
  for (let i = 0; i < 5; i++) {
    const [x, z] = [-50 + i * 3.1, -2.4 + i * 1.7 + (i > 2 ? 1 : 0)];
    block('cloth', 0.8, 0.12, 1.5, x, GARDEN + 0.95, z, 0.6); block('wood', 0.7, 0.35, 1.9, x, GARDEN + 0.6, z, 0.6);
    if (i % 2) continue;
    tube('chrome', 0.04, 0.04, 2.6, x + 1.3, GARDEN + 1.9, z, 6); for (let k = 0; k < 10; k++) put(k % 2 ? 'cloth' : 'blue', new THREE.ConeGeometry(1.6, 0.55, 1, 1, true, k * PI / 5, PI / 5), x + 1.3, GARDEN + 3.1, z);
    round(x + 1.3, z, 0.1, GARDEN, GARDEN + 2.9); world.towers.push({ x: x + 1.3 + VILLA.x, z: z + VILLA.z, radius: 1.6, foot: 1.6, tip: 0.3, base: GARDEN + 2.82, top: GARDEN + 3.4 });
  }

  // ---------- Landeplatz mit gewundener Auffahrt ----------
  const [px, pz] = [HELIPAD.x - VILLA.x, HELIPAD.z - VILLA.z];
  body('white', [[HELIPAD.y - 6, ellipse(px, pz, 9.5)], [HELIPAD.y - 1, ellipse(px, pz, HELIPAD.radius)], [HELIPAD.y, ellipse(px, pz, HELIPAD.radius)]]);
  tube('dark', 9.2, 9.2, 0.06, px, HELIPAD.y + 0.03, pz, 48);
  put('white', new THREE.RingGeometry(7.4, 7.9, 48).rotateX(-PI / 2), px, HELIPAD.y + 0.08, pz);
  for (const x of [-1.8, 1.8]) trim('white', 0.8, 0.03, 6, px + x, HELIPAD.y + 0.06, pz);
  trim('white', 3, 0.03, 0.8, px, HELIPAD.y + 0.06, pz);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; put('lamp', new THREE.SphereGeometry(0.14, 8, 6), px + cos(a) * 10.2, HELIPAD.y + 0.1, pz + sin(a) * 10.2); }
  for (let i = 0; i < 22; i++) { // Stufenlose Rampe aus schmalen Stücken, dreht sich um den Sockel
    const a = 1.86 - i * 0.115;
    const y = HELIPAD.y - (i / 21) * 3.1;
    block('white', 3.9, 4, 1.75, px + cos(a) * 12.8, y - 4, pz + sin(a) * 12.8, -a);
    block('white', 0.3, 0.7, 1.75, px + cos(a) * 14.7, y, pz + sin(a) * 14.7, -a);
  }

  furnish({ put, tube, block, trim, hit, round, body, wall, rail, arc, ellipse, rect, fronds, deckUp, levels: { MAIN, SHOP, GARDEN, WING, UPPER, top, lid }, SALON, LOFT });

  const still = new Set(['glass', 'water', 'lamp', 'holo', 'fire']);
  for (const [lot, parts] of Object.entries(lots)) {
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(merge(parts), materials[lot]);
    mesh.castShadow = !still.has(lot);
    mesh.receiveShadow = !still.has(lot);
    root.add(mesh);
  }
  // Drehendes Drahtmodell über dem Holotisch
  const model = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshBasicMaterial({ color: 0x63d4ff, wireframe: true, transparent: true, opacity: 0.8 }));
  model.position.set(-16, SHOP + 2.1, 1.5);
  root.add(model);

  return { group: root, cars, update: time => { model.rotation.y = time * 0.6; water.emissiveIntensity = 0.8 + sin(time * 1.3) * 0.15; } };
}
