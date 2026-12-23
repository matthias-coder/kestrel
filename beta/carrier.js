// carrier.js – die „Albatros“: ein Flugzeugträger, den vier große Turbinen über dem Hudson in der Luft halten.
// Bug zeigt nach -z des Schiffs, x nach Steuerbord, y = 0 ist das Flugdeck
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { makeSolid } from './koerper.js';

const { PI } = Math;
export const CARRIER = { name: 'Albatros', x: 40, z: -400, deck: 182, yaw: 1.32 };
const SIZE = 1.5;                // Maßstab: alle Maße unten sind vor dem Vergrößern
const HALF = 88;                 // halbe Länge
const TURBINE = { x: 49, y: -9, radius: 17, rows: [-47, 45] };
// Umriss des Flugdecks; an Backbord ragt die schräge Landebahn heraus
const OUTLINE = [[-11, -HALF], [12, -HALF], [20, -58], [25, -30], [27, 34], [22, HALF], [-21, HALF], [-30, 58], [-31, 6], [-24, -26], [-19, -56]];
const PLATES = 15;               // Kantenlänge einer Texturkachel an der Bordwand
const MAP = [-36, 36, -92, 92];  // Ausschnitt der Decktextur

const toWorld = (x, z) => {
  const [c, s] = [Math.cos(CARRIER.yaw), Math.sin(CARRIER.yaw)];
  return [CARRIER.x + (x * c + z * s) * SIZE, CARRIER.z + (z * c - x * s) * SIZE];
};

// Umriss in Weltmaßen für die Karte
export const carrierOutline = () => OUTLINE.map(([x, z]) => toWorld(x, z));
// Darunter ist überall Platz; Drohnen fliegen tiefer unter dem ganzen Schiff durch
const LOW = CARRIER.deck - 28 * SIZE;
export const carrierTurbines = () => TURBINE.rows.flatMap(z => [-1, 1].map(s => toWorld(s * TURBINE.x, z)));
// Freier Platz vor dem Turm, dort landet auch der Konsolenbefehl
export const carrierSpot = () => { const [x, z] = toWorld(4, 24); return { x, y: CARRIER.deck, z, yaw: CARRIER.yaw }; };

function seeded(seed) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function drawing(width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Flugdeck: rauer Belag, Landebahn, Katapulte, Aufzüge, Reifenspuren
function deckTexture() {
  const random = seeded(77);
  const [x0, x1, z0, z1] = MAP;
  return drawing(1440, 3667, (ctx, w, h) => {
    const k = w / (x1 - x0);
    ctx.fillStyle = '#4a4f59';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = 55 + random() * 50;
      ctx.fillStyle = `rgb(${v} ${v + 4} ${v + 12} / .35)`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 3, 2 + random() * 3);
    }
    for (let i = 0; i < 90; i++) { // Öl- und Wasserflecken
      const [x, y, r] = [random() * w, random() * h, 20 + random() * 80];
      const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, `rgb(${random() < 0.7 ? '22 24 30' : '120 126 138'} / .22)`);
      spot.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = 'rgb(20 22 28 / .5)'; // Plattenfugen
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 86) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    for (let x = 0; x < w; x += 86) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    // Ab hier in Metern
    ctx.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
    const line = (color, width, points, dash = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      points.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const [white, amber] = ['#dfe4ea', '#e0a040'];
    // Schräge Landebahn vom Heck nach Backbord
    ctx.save();
    ctx.translate(3, 84);
    ctx.rotate(-0.17);
    ctx.fillStyle = 'rgb(24 27 34 / .55)';
    ctx.fillRect(-9, -122, 18, 122);
    for (const x of [-9, 9]) line(white, 0.55, [[x, 0], [x, -122]]);
    line(amber, 0.7, [[0, -2], [0, -120]], [5, 4]);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = white; ctx.fillRect(-7.6 + i * 2, -9, 1.1, 7); }
    for (const z of [-26, -34, -42, -50]) line('#9aa3b0', 0.22, [[-9, z], [9, z]]); // Fangseile
    for (let i = 0; i < 60; i++) { // Reifenspuren
      const [x, z] = [(random() - 0.5) * 7, -24 - random() * 45];
      line(`rgb(12 13 18 / ${0.15 + random() * 0.25})`, 0.35, [[x, z], [x + random() - 0.5, z - 8 - random() * 18]]);
    }
    ctx.restore();
    // Zwei Katapulte am Bug
    for (const x of [-7, 8]) {
      line('#15171d', 1.1, [[x, -26], [x, -84]]);
      line('#8b94a2', 0.25, [[x, -26], [x, -84]]);
      for (const s of [-2.3, 2.3]) line(white, 0.25, [[x + s, -30], [x + s, -84]], [2, 1.4]);
      ctx.fillStyle = '#343842';
      ctx.fillRect(x - 3, -23, 6, 4.5);
      ctx.strokeStyle = amber;
      ctx.lineWidth = 0.3;
      ctx.strokeRect(x - 3, -23, 6, 4.5);
    }
    // Zwei Flugzeugaufzüge mit Warnstreifen
    for (const z of [-14, 62]) {
      ctx.fillStyle = 'rgb(32 35 43 / .7)';
      ctx.fillRect(12, z - 7, 11, 14);
      line(amber, 0.6, [[12, z - 7], [23, z - 7], [23, z + 7], [12, z + 7], [12, z - 7]], [1.2, 1.2]);
    }
    // Landekreis für alle, die ohne Flugzeug kommen
    ctx.strokeStyle = white;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(4, 24, 5.2, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = '#6fc4ff';
    ctx.beginPath();
    ctx.arc(4, 24, 4.4, 0, 7);
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 5px "Segoe UI", sans-serif';
    ctx.fillText('K', 4, 24.3);
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('07', 0, -73);
    // Weißer Rand
    ctx.strokeStyle = white;
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    OUTLINE.forEach(([x, z], i) => { const f = 1 - 1.3 / Math.hypot(x, z * 0.5); (i ? ctx.lineTo : ctx.moveTo).call(ctx, x * f, z * f); });
    ctx.closePath();
    ctx.stroke();
  });
}

// Bordwand: versetzte Platten, Nieten, Rostfahnen, Bullaugen. Kachelt in beide Richtungen
function hullTexture() {
  const random = seeded(4711);
  const map = drawing(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#8f9aab';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let i = 0; i < 6; i++) {
      const [x, y, pw, ph] = [(i * w / 5 + (row % 2) * 100) % w, row * h / 8, w / 5, h / 8];
      const v = 128 + random() * 28;
      ctx.fillStyle = `rgb(${v} ${v + 9} ${v + 24})`;
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = 'rgb(24 28 38 / .75)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, pw, ph);
      ctx.fillStyle = 'rgb(255 255 255 / .16)';
      ctx.fillRect(x + 3, y + 3, pw - 6, 3);
      ctx.fillStyle = 'rgb(20 24 32 / .5)';
      for (let n = 12; n < pw; n += 24) { ctx.fillRect(x + n, y + 9, 3, 3); ctx.fillRect(x + n, y + ph - 11, 3, 3); }
      if (random() < 0.22) for (let n = 0; n < 4; n++) ctx.fillRect(x + 40, y + 36 + n * 14, pw - 80, 6);
    }
    for (let i = 0; i < 46; i++) {
      const [x, y, l] = [random() * w, random() * h, 60 + random() * 220];
      const run = ctx.createLinearGradient(0, y, 0, y + l);
      run.addColorStop(0, `rgb(${random() < 0.4 ? '96 62 44' : '30 34 44'} / .32)`);
      run.addColorStop(1, 'rgb(40 40 48 / 0)');
      ctx.fillStyle = run;
      ctx.fillRect(x, y, 3 + random() * 9, l);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// Haut der Jets: Tarnflecken, Blechstöße, Nietenreihen, Wartungsklappen, Schmauch. Eine Kachel ist 6 m breit
function jetTexture() {
  const random = seeded(1903);
  const map = drawing(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#98a5b6';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(5px)';
    for (let i = 0; i < 9; i++) { // Flecken über die Ränder hinweg, damit die Kachel nahtlos bleibt
      const [cx, cy, r] = [random() * w, random() * h, 90 + random() * 130];
      const bumps = Array.from({ length: 11 }, () => 0.6 + random() * 0.6);
      ctx.fillStyle = i % 3 ? '#66758a' : '#b9c4d1';
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        ctx.beginPath();
        for (let k = 0; k <= 44; k++) {
          const a = k / 44 * PI * 2;
          const f = k / 4 % 11;
          const [p, q] = [bumps[Math.floor(f)], bumps[(Math.floor(f) + 1) % 11]];
          ctx.lineTo(cx + ox + Math.cos(a) * r * (p + (q - p) * (f % 1)), cy + oy + Math.sin(a) * r * 0.62 * (p + (q - p) * (f % 1)));
        }
        ctx.fill();
      }
    }
    ctx.filter = 'none';
    for (let i = 0; i < 9000; i++) { // Körnung
      ctx.fillStyle = `rgb(${random() < 0.5 ? '255 255 255' : '10 16 28'} / ${random() * 0.07})`;
      ctx.fillRect(random() * w, random() * h, 3, 3);
    }
    const seams = (n, vertical) => {
      for (let i = 0; i < n; i++) {
        const at = i * w / n + (i % 2) * 14;
        ctx.fillStyle = 'rgb(18 24 36 / .8)';
        ctx.fillRect(vertical ? at : 0, vertical ? 0 : at, vertical ? 3 : w, vertical ? h : 3);
        ctx.fillStyle = 'rgb(255 255 255 / .3)';
        ctx.fillRect(vertical ? at + 3 : 0, vertical ? 0 : at + 3, vertical ? 2 : w, vertical ? h : 2);
        ctx.fillStyle = 'rgb(20 26 38 / .6)';
        for (let k = 8; k < w; k += 17) for (const d of [-9, 11]) ctx.fillRect(vertical ? at + d : k, vertical ? k : at + d, 3, 3);
      }
    };
    seams(6, true);
    seams(5, false);
    for (let i = 0; i < 14; i++) { // Klappen mit Schrauben
      const [x, y, a, b] = [40 + random() * (w - 200), 40 + random() * (h - 160), 50 + random() * 80, 34 + random() * 50];
      ctx.fillStyle = `rgb(${random() < 0.5 ? '210 220 232' : '70 82 100'} / .35)`;
      ctx.fillRect(x, y, a, b);
      ctx.strokeStyle = 'rgb(14 20 30 / .8)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, a, b);
      ctx.fillStyle = '#1a2230';
      for (const [dx, dy] of [[6, 6], [a - 9, 6], [6, b - 9], [a - 9, b - 9]]) ctx.fillRect(x + dx, y + dy, 3, 3);
      if (i % 3 === 0) {
        ctx.fillStyle = i % 2 ? '#c03a30' : '#1a2230';
        ctx.font = '700 13px sans-serif';
        ctx.fillText(['NICHT BETRETEN', 'TANK', 'HIER ÖFFNEN', 'ERDUNG'][i % 4], x + 2, y - 5);
      }
    }
    for (let i = 0; i < 34; i++) { // Ölspuren und Schmauch in Flugrichtung
      const [x, y, l] = [random() * w, random() * h, 60 + random() * 180];
      const run = ctx.createLinearGradient(0, y, 0, y + l);
      run.addColorStop(0, `rgb(24 22 26 / ${0.12 + random() * 0.22})`);
      run.addColorStop(1, 'rgb(24 22 26 / 0)');
      ctx.fillStyle = run;
      ctx.fillRect(x, y, 4 + random() * 14, l);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// Aufkleber der Jets: links das Geschwaderzeichen, rechts die Kennung
const jetDecals = () => drawing(512, 256, (ctx) => {
  ctx.translate(128, 128);
  for (const [r, color] of [[112, '#eef2f6'], [100, '#1d4f8c'], [62, '#eef2f6']]) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#d9602c'; // Vogel im Sturzflug
  ctx.beginPath();
  for (const [x, y] of [[0, -52], [13, -14], [58, 14], [17, 9], [0, 46], [-17, 9], [-58, 14], [-13, -14]]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#141b28';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 118px "Segoe UI", sans-serif';
  ctx.fillText('AL', 384, 84);
  ctx.font = '800 92px "Segoe UI", sans-serif';
  ctx.fillText('07', 384, 186);
});

// Lichtpunkte: beleuchtete Fenster in dunkler Wand
const windowTexture = () => drawing(512, 128, (ctx, w, h) => {
  const random = seeded(9);
  ctx.fillStyle = '#0e1420';
  ctx.fillRect(0, 0, w, h);
  for (let x = 6; x < w; x += 32) {
    const lit = ctx.createLinearGradient(0, 20, 0, h - 20);
    const warm = random() < 0.65;
    lit.addColorStop(0, warm ? '#ffe2ae' : '#bfe4ff');
    lit.addColorStop(1, warm ? '#c98d4c' : '#4d8fc4');
    ctx.fillStyle = lit;
    ctx.globalAlpha = 0.55 + random() * 0.45;
    ctx.fillRect(x, 24, 22, h - 48);
  }
});

// Texturkoordinaten aus der Lage, damit Platten überall gleich groß sind
function boxMap(geometry, size) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y > x && y > z) uv.setXY(i, p.getX(i) / size, p.getZ(i) / size);
    else if (x > z) uv.setXY(i, p.getZ(i) / size, p.getY(i) / size);
    else uv.setXY(i, p.getX(i) / size, p.getY(i) / size);
  }
  return g;
}

// Rumpf aus Querschnitten: oben breit, zum Kiel schmal, Bug spitz und hochgezogen
// Spanten: z, halbe Breite oben, halbe Breite an der Kante, halbe Kielbreite, Tiefe
const STATIONS = [
  [-84, 3, 1.4, 0.3, -9], [-70, 10, 6, 1.6, -19], [-50, 16, 13, 6, -23], [-20, 19, 18, 10, -24],
  [30, 20, 19, 11, -24], [62, 19, 17, 9, -22], [80, 17, 14, 6, -16], [84, 15, 11, 4, -13],
];

// Umriss des Rumpfs in Höhe y, aus denselben Spanten wie das Bild
function hullOutline(y) {
  const { lerp } = THREE.MathUtils;
  const at = z => {
    const i = Math.max(1, STATIONS.findIndex(s => s[0] >= z));
    const [a, b] = [STATIONS[i - 1], STATIONS[i]];
    return a.map((v, k) => lerp(v, b[k], (z - a[0]) / (b[0] - a[0])));
  };
  const deep = Array.from({ length: 337 }, (_, i) => -84 + i / 2).filter(z => at(z)[4] <= y + 1e-6);
  const right = Array.from({ length: 17 }, (_, i) => {
    const z = lerp(deep[0], deep.at(-1), i / 16);
    const [, top, edge, keel, depth] = at(z);
    const bend = depth * 0.55;
    return [y > bend ? lerp(edge, top, (y - bend) / (-1.4 - bend)) : lerp(keel, edge, (y - depth) / (bend - depth)), z];
  });
  return [...right, ...right.map(([x, z]) => [-x, z]).reverse()];
}

function hullGeometry() {
  const ring = ([z, top, edge, keel, depth]) => [[top, -1.4], [edge, depth * 0.55], [keel, depth], [-keel, depth], [-edge, depth * 0.55], [-top, -1.4]].map(([x, y]) => [x, y, z]);
  const rings = STATIONS.map(ring);
  const points = [];
  const quad = (a, b, c, d) => points.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 5; k++) quad(rings[i - 1][k], rings[i][k], rings[i][k + 1], rings[i - 1][k + 1]);
  const cap = (r, flip) => { for (let k = 1; k < 5; k++) points.push(...(flip ? [r[0], r[k + 1], r[k]] : [r[0], r[k], r[k + 1]]).flat()); };
  cap(rings[0], false);
  cap(rings.at(-1), true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}

export function buildCarrier(world) {
  const root = new THREE.Group();
  root.position.set(CARRIER.x, CARRIER.deck, CARRIER.z);
  root.rotation.y = CARRIER.yaw;
  root.scale.setScalar(SIZE);

  const hullMap = hullTexture();
  const jetMap = jetTexture();
  const materials = {
    hull: new THREE.MeshStandardMaterial({ map: hullMap, bumpMap: hullMap, bumpScale: 1.2, metalness: 0.12, roughness: 0.7, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2f3b, metalness: 0.6, roughness: 0.55 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8d97a6, metalness: 0.8, roughness: 0.38 }),
    jet: new THREE.MeshStandardMaterial({ color: 0xaab4c2, map: jetMap, bumpMap: jetMap, bumpScale: 0.35, metalness: 0.25, roughness: 0.5, side: THREE.DoubleSide }),
    canopy: new THREE.MeshPhysicalMaterial({ color: 0x24374f, metalness: 0.2, roughness: 0.06, clearcoat: 1, emissive: 0x16283c }),
    burnt: new THREE.MeshStandardMaterial({ color: 0x6b5a55, metalness: 0.85, roughness: 0.35 }),
    decal: new THREE.MeshStandardMaterial({ map: jetDecals(), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xc8642e, metalness: 0.3, roughness: 0.6 }),
    glass: new THREE.MeshBasicMaterial({ map: windowTexture() }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffc98c }),
    ice: new THREE.MeshBasicMaterial({ color: 0x8fdcff }),
    red: new THREE.MeshBasicMaterial({ color: 0xff5a4a }),
  };
  const lots = Object.fromEntries(Object.keys(materials).map(name => [name, []]));
  const spin = new THREE.Euler();
  const put = (name, geometry, x, y, z, rx = 0, ry = 0, rz = 0) => {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(spin.set(rx, ry, rz)).setPosition(x, y, z));
    lots[name].push(name === 'hull' ? boxMap(geometry, PLATES) : geometry);
  };
  const box = (name, w, h, d, ...at) => put(name, new THREE.BoxGeometry(w, h, d), ...at);
  const tube = (name, top, bottom, h, sides, ...at) => put(name, new THREE.CylinderGeometry(top, bottom, h, sides), ...at);
  const beam = (name, a, b, w, h = w) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.BoxGeometry(w, h, from.distanceTo(to));
    g.applyMatrix4(new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0)).setPosition(from.add(to).multiplyScalar(0.5)));
    lots[name].push(name === 'hull' ? boxMap(g, PLATES) : g);
  };
  // Kollision im Rahmen des Schiffs
  const block = (x, z, hx, hz, bottom, top, turn = 0) => {
    const [wx, wz] = toWorld(x, z);
    world.boxes.push({ x: wx, z: wz, angle: CARRIER.yaw + turn, hx: hx * SIZE, hz: hz * SIZE, bottom: CARRIER.deck + bottom * SIZE, hang: LOW, top: CARRIER.deck + top * SIZE });
  };

  // Genauer Umriss: rings = [[Höhe, Punkte, Loch], …] von unten nach oben, frame legt ihn aufs Schiff
  const solid = (rings, frame = p => p) => world.solids.push(makeSolid(rings.map(([y, points, hole]) => ({
    y: CARRIER.deck + y * SIZE, hole: hole && hole * SIZE, points: points.map(p => toWorld(...frame(p))),
  })), { hang: LOW }));
  // Schräge Strebe als Treppe aus kleinen Quadern
  const strut = (a, b, w, steps) => {
    const turn = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const half = Math.hypot(b[0] - a[0], b[2] - a[2]) / steps / 2;
    const rise = Math.abs(b[1] - a[1]) / steps / 2;
    for (let i = 0; i < steps; i++) {
      const [x, y, z] = a.map((v, k) => v + (b[k] - v) * (i + 0.5) / steps);
      block(x, z, w / 2, half, y - rise - w / 2, y + rise + w / 2, turn);
    }
  };

  // ---------- Rumpf und Deck ----------
  lots.hull.push(boxMap(hullGeometry(), PLATES));
  const shape = new THREE.Shape(OUTLINE.map(([x, z]) => new THREE.Vector2(x, -z)));
  const slab = new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: false }).rotateX(-PI / 2).translate(0, -1.52, 0);
  lots.hull.push(boxMap(slab, PLATES));
  const top = new THREE.ShapeGeometry(shape).rotateX(-PI / 2);
  const { position, uv } = top.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) - MAP[0]) / (MAP[1] - MAP[0]), 1 - (position.getZ(i) - MAP[2]) / (MAP[3] - MAP[2]));
  const deckMap = deckTexture();
  const deck = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: deckMap, bumpMap: deckMap, bumpScale: 0.5, roughness: 0.9, metalness: 0.1 }));
  deck.receiveShadow = true;
  root.add(deck);
  // Streben unter dem Überhang, Hangartore mit warmem Licht
  for (const s of [-1, 1]) {
    for (let z = -44; z <= 72; z += 9) beam('dark', [s * 17.5, -9, z], [s * (s < 0 && z > 0 ? 28 : 23), -1.7, z], 0.5, 0.9);
    for (let z = -44; z <= 72; z += 9) strut([s * 17.5, -9, z], [s * (s < 0 && z > 0 ? 28 : 23), -1.7, z], 0.6, 4);
    for (const z of [-14, 62]) {
      box('dark', 0.5, 7, 15, s * 19.6, -5.6, z);
      box('warm', 0.2, 5.2, 12.5, s * 19.85, -5.8, z);
      block(s * 19.6, z, 0.35, 7.5, -9.1, -2.1);
      for (let k = -2; k <= 2; k++) box('dark', 0.3, 5.4, 0.25, s * 19.95, -5.8, z + k * 2.5);
    }
    // Leuchtband und Rohre an der Bordwand
    box('ice', 0.18, 0.3, 92, s * 19.5, -10.6, 12);
    for (const y of [-12, -12.9]) tube('steel', 0.28, 0.28, 90, 8, s * 18.6, y, 12, PI / 2);
  }
  box('hull', 9, 3.5, 118, 0, -24.4, 8); // Kielkasten
  for (let z = -44; z <= 60; z += 13) box('ice', 5, 0.25, 1, 0, -26.2, z);
  for (const s of [-1, 1]) { // Heckantrieb
    tube('dark', 4, 4.6, 9, 20, s * 9.5, -8, 86, PI / 2);
    tube('ice', 2.9, 2.9, 0.3, 24, s * 9.5, -8, 90.6, PI / 2);
    put('steel', new THREE.TorusGeometry(4.4, 0.45, 8, 28), s * 9.5, -8, 90.4);
    solid(Array.from({ length: 9 }, (_, i) => { // liegendes Rohr, Scheibe für Scheibe
      const a = (i / 8 - 0.5) * PI;
      const w = Math.max(0.2, Math.cos(a) * 4.6);
      return [-8 + Math.sin(a) * 4.6, [[s * 9.5 - w, 81], [s * 9.5 + w, 81], [s * 9.5 + w, 90.7], [s * 9.5 - w, 90.7]]];
    }));
  }
  // Decklichter und Reling
  OUTLINE.forEach(([x, z], i) => {
    const [nx, nz] = OUTLINE[(i + 1) % OUTLINE.length];
    const length = Math.hypot(nx - x, nz - z);
    const steps = Math.max(2, Math.round(length / 6));
    for (let k = 0; k < steps; k++) box(i === 0 ? 'red' : 'ice', 0.35, 0.16, 0.35, x + (nx - x) * k / steps, 0.08, z + (nz - z) * k / steps);
    beam('steel', [x, -0.75, z], [nx, -0.75, nz], 0.35, 0.5);
    beam('dark', [x * 1.05, -1.6, z * 1.012], [nx * 1.05, -1.6, nz * 1.012], 2.2, 0.15); // Fangnetz
  });

  solid([[-1.52, OUTLINE], [0, OUTLINE]]);
  const net = OUTLINE.map(([x, z]) => [x * 1.05 + Math.sign(x) * 1.1, z * 1.012 + (Math.abs(z) === HALF ? Math.sign(z) * 1.1 : 0)]);
  solid([[-1.7, net], [-1.5, net]]); // das Fangnetz trägt
  solid([-23.9, -23, -21, -19, -16, -13, -9, -5, -1.4].map(y => [y, hullOutline(y)]));
  block(0, 8, 4.5, 59, -26.15, -22.65);

  // ---------- Kommandoturm an Steuerbord ----------
  const T = [21, 18];
  box('hull', 8, 7, 24, T[0], 3.5, T[1]);
  box('hull', 7, 4, 18, T[0], 9, T[1] - 1);
  box('dark', 9.4, 0.5, 21, T[0] - 0.3, 11.1, T[1] - 1);
  box('hull', 6.4, 5, 13, T[0], 13.8, T[1] - 2);
  box('dark', 8.6, 0.5, 15, T[0] - 0.4, 16.4, T[1] - 2);
  box('hull', 5, 3, 8, T[0], 18.1, T[1] - 2);
  for (const [w, h, d, y, z] of [[7.1, 1.5, 18.1, 9.6, -1], [6.5, 1.8, 13.1, 14.4, -2], [5.1, 1.3, 8.1, 18.4, -2]]) {
    for (const s of [-1, 1]) put('glass', new THREE.PlaneGeometry(d, h), T[0] + s * (w / 2 + 0.02), y, T[1] + z, 0, s * PI / 2);
    for (const s of [-1, 1]) put('glass', new THREE.PlaneGeometry(w * 0.92, h), T[0], y, T[1] + z + s * (d / 2 + 0.02), 0, s > 0 ? 0 : PI);
  }
  for (const [y, w, d] of [[11.9, 9.4, 21], [17.2, 8.6, 15]]) { // Geländer der Galerien
    for (const s of [-1, 1]) {
      box('steel', 0.08, 0.08, d, T[0] - 0.35 + s * w / 2, y, T[1] - 1.5);
      for (let k = -4; k <= 4; k++) box('steel', 0.06, 0.8, 0.06, T[0] - 0.35 + s * w / 2, y - 0.4, T[1] - 1.5 + k * d / 8.2);
    }
  }
  tube('steel', 0.28, 0.6, 15, 8, T[0], 27, T[1] - 1);
  for (const [y, w] of [[23.5, 7], [27, 5], [30.5, 3]]) box('steel', w, 0.2, 0.2, T[0], y, T[1] - 1);
  for (const [x, z, h] of [[-2, 3, 8], [2, 3.5, 6], [-1.6, -6, 7]]) tube('steel', 0.05, 0.1, h, 5, T[0] + x, 19 + h / 2, T[1] + z);
  put('steel', new THREE.SphereGeometry(1.7, 18, 12), T[0], 12.8, T[1] + 7);
  tube('dark', 1.4, 2, 5, 12, T[0], 13.2, T[1] + 10.2 - 1, 0.25);
  box('red', 0.5, 0.5, 0.5, T[0], 34.8, T[1] - 1);
  // [Mitte x, Mitte z, halbe Breite, halbe Länge, unten, oben], jedes Stockwerk und jede Galerie für sich
  for (const [x, z, ...size] of [
    [0, 0, 4, 12, 0, 7], [0, -1, 3.5, 9, 7, 11], [-0.3, -1, 4.7, 10.5, 10.85, 11.35], [0, -2, 3.2, 6.5, 11.3, 16.3],
    [-0.4, -2, 4.3, 7.5, 16.15, 16.65], [0, -2, 2.5, 4, 16.6, 19.6], [0, -1, 0.45, 0.45, 19.5, 34.5],
  ]) block(T[0] + x, T[1] + z, ...size);
  const circle = (r, x = 0, z = 0, n = 32) => Array.from({ length: n }, (_, i) => [x + Math.sin(i / n * PI * 2) * r, z + Math.cos(i / n * PI * 2) * r]);
  solid([[11.2, 0.6], [12, 1.5], [12.8, 1.7], [13.6, 1.5], [14.5, 0.3]].map(([y, w]) => [y, circle(w, T[0], T[1] + 7, 16)]));
  solid([[10.75, 2, -0.6], [15.65, 1.4, 0.6]].map(([y, w, z]) => [y, circle(w, T[0], T[1] + 9.2 + z, 16)])); // Schornstein
  // Schiffsnummer am Turm
  const number = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawing(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eef3f8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 170px "Segoe UI", sans-serif';
    ctx.fillText('07', w / 2, 96);
    ctx.font = '700 58px "Segoe UI", sans-serif';
    ctx.letterSpacing = '10px';
    ctx.fillText('ALBATROS', w / 2, 214);
  }) });
  for (const s of [-1, 1]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), number);
    mesh.position.set(T[0] + s * 4.04, 3.6, T[1]);
    mesh.rotation.y = s * PI / 2;
    root.add(mesh);
  }
  const name = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), number); // groß am Heck, von hinten lesbar
  name.position.set(0, -4.2, 84.3);
  name.scale.set(0.42, 0.42, 1);
  root.add(name);

  // Drehendes Radar
  const radar = new THREE.Group();
  radar.position.set(T[0], 21, T[1] - 4);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1.8, 20, 1, true, -0.55, 1.1).translate(0, 0, -3.4), new THREE.MeshStandardMaterial({ color: 0x8d97a6, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }));
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 2.4, 8).translate(0, -0.9, 0), materials.dark);
  radar.add(dish, foot);
  root.add(radar);

  // ---------- Flugzeuge, Schlepper, Kisten ----------
  const flat = (points, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: thick, bevelEnabled: false }).rotateX(-PI / 2);
  const P = 0.8; // Flugzeuge wachsen nicht ganz mit, dafür stehen mehr davon an Deck
  const plane = (x, z, turn) => {
    const frame = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(P, P, P)).setPosition(x, 0, z);
    const add = (material, geometry) => lots[material].push((material === 'jet' ? boxMap(geometry, 6) : geometry).applyMatrix4(frame));
    // Ausschnitt aus dem Aufkleberbild: 0 = Zeichen, 1 = Kennung
    const decal = (which, w, h) => {
      const g = new THREE.PlaneGeometry(w, h);
      for (let i = 0; i < 4; i++) g.attributes.uv.setX(i, (g.attributes.uv.getX(i) + which) / 2);
      return g;
    };
    const body = [[0.02, -7.2], [0.35, -6], [0.75, -4], [0.95, -1], [1, 3], [0.8, 5.6], [0.7, 6]].map(([r, y]) => new THREE.Vector2(r, y));
    add('jet', new THREE.LatheGeometry(body, 14).rotateX(PI / 2).scale(1.15, 0.9, 1).translate(0, 1.9, 0));
    add('canopy', new THREE.SphereGeometry(0.62, 24, 14).scale(0.85, 0.9, 2.5).translate(0, 2.55, -2.9));
    for (const [z, r] of [[-3.7, 0.55], [-2.4, 0.61]]) add('dark', new THREE.TorusGeometry(r, 0.035, 6, 20, PI).scale(0.87, 0.94, 1).translate(0, 2.55, z));
    add('dark', new THREE.ConeGeometry(0.36, 1.5, 14).rotateX(-PI / 2).scale(1.15, 0.92, 1).translate(0, 1.9, -6.72)); // Radarnase
    add('steel', new THREE.CylinderGeometry(0.02, 0.04, 1.1, 6).rotateX(PI / 2).translate(0, 1.88, -7.9));
    for (const s of [-1, 1]) {
      const wing = [[s * 0.8, -1.8], [s * 5.4, 3.4], [s * 5.4, 4.5], [s * 0.8, 4.2]];
      add('jet', flat(s > 0 ? [...wing].reverse() : wing, 0.16).translate(0, 1.75, 0));
      const tail = [[s * 0.6, 4.2], [s * 2.7, 6.2], [s * 2.7, 7], [s * 0.6, 6.4]];
      add('jet', flat(s > 0 ? [...tail].reverse() : tail, 0.12).translate(0, 1.85, 0));
      add('jet', new THREE.BoxGeometry(0.75, 0.9, 5).translate(s * 1.15, 1.7, 0.4));
      add('dark', new THREE.BoxGeometry(0.62, 0.72, 0.1).translate(s * 1.15, 1.7, -2.12));
      const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [2.4, 0], [2.9, 2.3], [1.9, 2.3]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.1, bevelEnabled: false }).rotateY(-PI / 2);
      add('jet', fin.clone().rotateZ(-s * 0.28).translate(s * 0.75, 2.4, 3.9));
      add('accent', new THREE.BoxGeometry(0.16, 0.35, 0.95).rotateZ(-s * 0.28).translate(s * 1.32, 4.5, 6.2));
      add('burnt', new THREE.CylinderGeometry(0.4, 0.52, 1.1, 18, 1, true).rotateX(PI / 2).translate(s * 0.48, 1.9, 6.3));
      for (let i = 0; i < 9; i++) add('dark', new THREE.BoxGeometry(0.03, 0.05, 1).translate(0, 0.47, 0).rotateZ(i / 9 * PI * 2).translate(s * 0.48, 1.9, 6.35));
      add('ice', new THREE.CircleGeometry(0.3, 18).translate(s * 0.48, 1.9, 6.4));
      add('accent', new THREE.BoxGeometry(0.1, 0.17, 1.5).rotateY(-s * 0.0).translate(s * 5.42, 1.84, 3.9)); // Flügelspitze
      add(s > 0 ? 'ice' : 'red', new THREE.BoxGeometry(0.14, 0.1, 0.2).translate(s * 5.45, 1.9, 3.15));
      add('dark', new THREE.BoxGeometry(3.6, 0.02, 0.07).translate(s * 3, 1.925, 3.55)); // Spalt der Klappe
      for (const x of [2.4, 3.8]) { // Lenkwaffen am Pylon
        add('dark', new THREE.BoxGeometry(0.1, 0.24, 1).translate(s * x, 1.65, 2.2));
        add('steel', new THREE.CapsuleGeometry(0.11, 2, 4, 10).rotateX(PI / 2).translate(s * x, 1.45, 2));
        add('accent', new THREE.CylinderGeometry(0.115, 0.115, 0.12, 10).rotateX(PI / 2).translate(s * x, 1.45, 1.2));
        for (const turn of [0, PI / 2]) add('dark', new THREE.BoxGeometry(0.5, 0.02, 0.28).rotateZ(turn + PI / 4).translate(s * x, 1.45, 2.95));
      }
      add('decal', decal(0, 1.35, 1.35).rotateX(-PI / 2).translate(s * 3.3, 1.94, 2.6));
      add('decal', decal(1, 1.15, 1.15).rotateY(s * PI / 2).rotateZ(-s * 0.28).translate(s * 1.2, 3.55, 5.7));
      add('decal', decal(0, 0.7, 0.7).rotateY(s * PI / 2).translate(s * 1.54, 1.75, 0.3));
      add('dark', new THREE.CylinderGeometry(0.34, 0.34, 0.25, 12).rotateZ(PI / 2).translate(s * 1.2, 0.34, 1.6));
      add('steel', new THREE.BoxGeometry(0.12, 1.2, 0.12).translate(s * 1.2, 0.9, 1.6));
    }
    add('dark', new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12).rotateZ(PI / 2).translate(0, 0.28, -4));
    add('steel', new THREE.BoxGeometry(0.12, 1.3, 0.12).translate(0, 0.9, -4));
    // Hitbox in den Maßen des Flugzeugs: unter den Flügeln kann man durchgehen, auf ihnen stehen
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const jet = rings => solid(rings.map(([y, points]) => [y * P, points]), ([a, b]) => [x + (a * cos + b * sin) * P, z + (b * cos - a * sin) * P]);
    const both = half => [...half, ...half.map(([a, b]) => [-a, b]).reverse()];
    const mirror = (points, s) => points.map(([a, b]) => [a * s, b]);
    const [belly, waist] = [both([[0.05, -6], [0.6, -4], [1.2, -2], [1.2, 2.7], [0.6, 6.8]]), both([[0.05, -7.4], [0.8, -4], [1.53, -2.1], [1.53, 2.9], [1.05, 6.85]])];
    jet([[1.05, belly], [1.6, waist], [2.15, waist], [2.75, belly]]);
    jet([[2.6, both([[0.25, -5.3], [0.52, -4], [0.52, -1.8], [0.25, -0.5]])], [3.1, both([[0.1, -4], [0.2, -3.4], [0.2, -2.4], [0.1, -1.8]])]]);
    for (const s of [-1, 1]) {
      for (const [y, thick, points] of [[1.75, 0.16, [[0.8, -1.8], [5.45, 3.2], [5.45, 4.6], [0.8, 4.2]]], [1.85, 0.12, [[0.6, 4.2], [2.7, 6.2], [2.7, 7], [0.6, 6.4]]]]) jet([[y, mirror(points, s)], [y + thick, mirror(points, s)]]);
      jet([[2.4, 0.68, 3.9, 6.3], [4.7, 1.34, 5.8, 6.8]].map(([y, a, from, to]) => [y, mirror([[a, from], [a + 0.2, from], [a + 0.2, to], [a, to]], s)]));
    }
  };
  plane(-7, -34, 0);
  plane(8, -36, 0);
  for (const [x, z] of [[17.5, 43], [17.5, 52], [17, 71], [16.5, 80]]) plane(x, z, -1.1);
  plane(14.5, -50, -0.9);
  plane(17, -41, -0.9);
  plane(19, -31, -1.1);
  plane(19.5, 0, -1.2);
  plane(-24, 22, 1.2);
  plane(-24, 33, 1.2);
  const random = seeded(31);
  for (const [x, z] of [[13.6, 8], [13.6, 12], [-27, 13], [-26, 43], [23, -21]]) {
    box('accent', 2.4, 0.7, 1.5, x, 0.75, z);
    box('dark', 1, 0.7, 1.3, x + 0.5, 1.4, z);
    for (const a of [-0.8, 0.8]) for (const b of [-0.7, 0.7]) tube('dark', 0.32, 0.32, 0.25, 10, x + a, 0.32, z + b, PI / 2);
    block(x, z, 1.2, 0.8, 0, 1.1);
    block(x + 0.5, z, 0.5, 0.65, 1, 1.75);
  }
  for (let i = 0; i < 12; i++) {
    const [x, z, s] = [22.6 + random() * 1.4, 33 + (i % 6) * 1.5, 0.9 + random() * 0.4];
    const [low, turn] = [i > 8 ? 1 : 0, random()];
    box(i % 3 ? 'dark' : 'accent', s, s, s, x, s / 2 + low, z, 0, turn);
    block(x, z, s / 2, s / 2, low, low + s, turn);
  }

  // ---------- Vier Turbinen ----------
  const R = TURBINE.radius;
  const rotors = [];
  const blades = (count, length, pitch) => merge(Array.from({ length: count }, (_, i) => {
    const g = new THREE.BoxGeometry(length, 0.22, 2.9, 5, 1, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { // zur Nabe hin steiler und schmaler
      const t = p.getX(k) / length + 0.5;
      const twist = pitch * (1.5 - t);
      const width = p.getZ(k) * (0.55 + t * 0.6);
      const y = p.getY(k);
      p.setXYZ(k, p.getX(k), y * Math.cos(twist) - width * Math.sin(twist), y * Math.sin(twist) + width * Math.cos(twist) - t * t * 1.6);
    }
    g.computeVertexNormals();
    return g.translate(length / 2 + 2, 0, 0).rotateY(i / count * PI * 2);
  }));
  const [upper, lower] = [blades(11, R - 3.6, 0.55), blades(9, R - 3.6, -0.55)];
  const bladeMaterial = new THREE.MeshStandardMaterial({ color: 0x505a6b, metalness: 0.75, roughness: 0.35 });
  // Unscharfe Drehscheibe, so wirken die Rotoren schnell, auch wenn einzelne Blätter zu sehen sind
  const blur = drawing(256, 256, (ctx, w) => {
    const c = w / 2;
    for (let i = 0; i < 140; i++) {
      ctx.strokeStyle = `rgb(200 225 255 / ${0.03 + (i % 7) * 0.012})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c, c, 18 + i * 0.75, i * 1.7, i * 1.7 + 3.4);
      ctx.stroke();
    }
  });
  const discMaterial = new THREE.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // Abwind: Streifen, die nach unten laufen und dabei verblassen
  const wind = drawing(256, 256, (ctx, w, h) => {
    const dice = seeded(12);
    for (let i = 0; i < 70; i++) {
      const [x, y, l] = [dice() * w, dice() * h, 50 + dice() * 130];
      for (const shift of [0, -h]) {
        const run = ctx.createLinearGradient(0, y + shift, 0, y + shift + l);
        run.addColorStop(0, 'rgb(190 225 255 / 0)');
        run.addColorStop(0.5, `rgb(200 232 255 / ${0.12 + dice() * 0.3})`);
        run.addColorStop(1, 'rgb(190 225 255 / 0)');
        ctx.fillStyle = run;
        ctx.fillRect(x, y + shift, 1 + dice() * 4, l);
      }
    }
  });
  wind.wrapS = wind.wrapT = THREE.RepeatWrapping;
  const windTime = { value: 0 };
  const windMaterial = new THREE.ShaderMaterial({
    uniforms: { map: { value: wind }, time: windTime },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float time; varying vec2 vUv;
      void main() {
        float a = texture2D(map, vec2(vUv.x * 4.0, vUv.y * 1.3 + time * 1.1)).a + texture2D(map, vec2(vUv.x * 3.0 + 0.4, vUv.y * 0.8 + time * 0.7)).a;
        float fade = pow(vUv.y, 1.7);
        gl_FragColor = vec4(vec3(0.62, 0.84, 1.0) * a * fade * 0.55, 1.0);
      }`,
  });
  const windShell = new THREE.CylinderGeometry(R - 2.5, R + 3, 46, 40, 1, true).translate(0, -28, 0);
  const windCore = new THREE.CylinderGeometry(R * 0.55, R * 0.7, 38, 28, 1, true).translate(0, -24, 0);

  for (const tz of TURBINE.rows) for (const s of [-1, 1]) {
    const [x, y] = [s * TURBINE.x, TURBINE.y];
    // Mantel: runde Lippe oben, nach unten verjüngt
    const profile = [[R - 1.2, -6], [R - 2, 0], [R - 2.1, 4], [R - 1.4, 5.8], [R, 6.4], [R + 1.5, 5.6], [R + 2, 3], [R + 1.8, -2], [R + 0.6, -6], [R - 1.2, -6]].map(([r, h]) => new THREE.Vector2(r, h));
    put('hull', new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(36), 56), x, y, tz);
    for (const [r, h, t, name] of [[R + 2.05, 1.6, 0.35, 'steel'], [R + 1.95, -2.6, 0.35, 'steel'], [R - 0.3, -6.1, 0.4, 'ice'], [R + 0.05, 6.45, 0.16, 'ice']]) put(name, new THREE.TorusGeometry(r, t, 8, 64).rotateX(PI / 2), x, y + h, tz);
    for (let i = 0; i < 16; i++) { // Rippen und Warnleuchten
      const a = i / 16 * PI * 2;
      box(i % 4 ? 'dark' : 'accent', 1, 5.2, 1.5, x + Math.sin(a) * (R + 1.9), y - 0.3, tz + Math.cos(a) * (R + 1.9), 0, a);
      if (i % 4 === 2) box('red', 0.4, 0.4, 0.4, x + Math.sin(a) * (R + 1), y + 6.4, tz + Math.cos(a) * (R + 1));
    }
    // Nabe, Leitschaufeln und Schutzgitter
    put('steel', new THREE.SphereGeometry(2.6, 24, 14, 0, PI * 2, 0, PI / 2).scale(1, 1.25, 1), x, y + 3.2, tz);
    tube('dark', 2.6, 1.7, 8, 24, x, y - 0.8, tz);
    tube('ice', 1.4, 1.4, 0.2, 24, x, y - 4.9, tz);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * PI * 2;
      box('dark', 0.3, 2.2, R - 2.4, x + Math.sin(a) * R * 0.52, y - 4.2, tz + Math.cos(a) * R * 0.52, 0, a);
      box('steel', 0.2, 0.2, R - 2, x + Math.sin(a) * R * 0.52, y + 5.5, tz + Math.cos(a) * R * 0.52, 0, a);
    }
    for (const r of [5, 8, 11, 14]) put('steel', new THREE.TorusGeometry(r, 0.09, 5, 48).rotateX(PI / 2), x, y + 5.5, tz);
    // Ausleger zum Rumpf
    for (const e of [-1, 1]) {
      beam('hull', [s * 17, -7, tz + e * 5], [s * (TURBINE.x - R - 0.5), y + 0.5, tz + e * 4.2], 3.4, 4.6);
      beam('steel', [s * 18, -3.4, tz + e * 8], [s * (TURBINE.x - R * 0.9), y + 3, tz + e * 8.6], 0.7);
      beam('dark', [s * 16, -17, tz + e * 3], [s * (TURBINE.x - R - 1), y - 3, tz + e * 3], 1.3);
    }
    box('ice', 12, 0.2, 0.5, s * 25.5, -4.9, tz);
    for (const e of [-1, 1]) {
      block(s * 24.25, tz + e * 4.6, 7.4, 2, -10.4, -5.2);
      strut([s * 18, -3.4, tz + e * 8], [s * (TURBINE.x - R * 0.9), y + 3, tz + e * 8.6], 0.7, 4);
      strut([s * 16, -17, tz + e * 3], [s * (TURBINE.x - R - 1), y - 3, tz + e * 3], 1.3, 4);
    }
    // Das Gitter trägt, deshalb ist der Ring innen fest; darüber steht die Lippe, in der Mitte die Nabe
    const ring = (h, r, hole) => [y + h, circle(r, x, tz), hole];
    solid([ring(-6.1, R + 0.4), ring(-4, R + 1.5), ring(-2, R + 1.9), ring(3, R + 2.1), ring(5.6, R + 1.5)]);
    solid([ring(5.5, R + 1.5, R - 1.5), ring(6.1, R + 1, R - 1.2), ring(6.45, R + 0.3, R - 0.3)]);
    solid([ring(5.5, 2), ring(6, 1.4), ring(6.45, 0.3)]);

    for (const [geometry, h, way] of [[upper, 2.4, 1], [lower, -1, -1]]) {
      const rotor = new THREE.Mesh(geometry, bladeMaterial);
      rotor.position.set(x, y + h, tz);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R - 1.8, 48).rotateX(-PI / 2), discMaterial);
      disc.position.y = 0.6;
      rotor.add(disc);
      root.add(rotor);
      rotors.push({ rotor, speed: way * s * (way > 0 ? 7 : 8.6) });
    }
    for (const geometry of [windShell, windCore]) {
      const mesh = new THREE.Mesh(geometry, windMaterial);
      mesh.position.set(x, y - 1, tz);
      mesh.renderOrder = 2;
      root.add(mesh);
    }
  }

  for (const [key, parts] of Object.entries(lots)) {
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(merge(parts), materials[key]);
    mesh.castShadow = mesh.receiveShadow = !materials[key].isMeshBasicMaterial;
    if (key === 'decal') mesh.castShadow = false;
    root.add(mesh);
  }
  world.scene.add(root);
  world.landscape.push(root);

  return {
    group: root,
    rotors,
    reflect(texture) {
      for (const [key, strength] of [['jet', 0.35], ['canopy', 1.4], ['steel', 0.8], ['burnt', 0.9], ['dark', 0.5]]) Object.assign(materials[key], { envMap: texture, envMapIntensity: strength, needsUpdate: true });
    },
    // time läuft im Timestop nicht weiter, dann stehen auch die Turbinen
    update(time) {
      for (const { rotor, speed } of rotors) rotor.rotation.y = time * speed % (PI * 2);
      windTime.value = time % 1000;
      radar.rotation.y = -time * 0.9;
      materials.red.color.setHex(Math.sin(time * 2.6) > 0.2 ? 0xff5a4a : 0x5a1c1a);
    },
  };
}
