// carrier.js – die „Albatros“: ein Flugzeugträger, den vier große Turbinen über dem Hudson in der Luft halten.
// Zwei Decks: hinten das breite obere (y = 0), nach vorn darunter hervor das schmale untere.
// Bug zeigt nach -z des Schiffs, x nach Steuerbord
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { makeSolid } from './koerper.js';

const { PI } = Math;
export const CARRIER = { name: 'Albatros', x: 40, z: -400, deck: 182, yaw: 1.32 };
const SIZE = 1.5;                // Maßstab: alle Maße unten sind vor dem Vergrößern
const HALF = 114;                // Länge vor der Mitte; das Heck endet bei z = 113
const TURBINE = { x: 49, radius: 17, rows: [[-68, -12.8], [62, -9]] }; // je Reihe z und Höhe
const LOWER = -7;                // Höhe des unteren Decks
const BELOW = [[-13, -HALF], [13, -HALF], [17, -108], [18, -20], [18, 4], [-18, 4], [-18, -20], [-17, -108]];
const ABOVE = [[-30, -6], [0, -20], [10, -18], [30, 0], [30, 88], [26, 102], [-20, 112], [-34, 86], [-34, 20]];
// Baukörper unter dem oberen Deck, vorn zurückgesetzt: dort liegt das Hangarmaul
const BODY = [[-24, 0], [0, -10], [8, -9], [24, 5], [24, 88], [21, 97], [-17, 105], [-27, 84], [-27, 20]];
// Tragflügel um eine Turbine: x ab Schiffsmitte, z ab Turbinenmitte
const WING = [[15, -25], [28, -21], [45, -21.5], [64, -17], [80, -7], [82, 6], [66, 17], [47, 21.5], [28, 21], [15, 26]];
// Vorn läuft er als breiter Panzerstreifen neben der ganzen Bahn weiter
const FRONT = [[15, -37], [23, -34], [27, -22], [45, -21.5], ...WING.slice(3, 8), [29, 21], [24, 28], [24, 57], [15, 57], [15, -5], [12.4, -15]];
const PLATES = 15;               // Kantenlänge einer Texturkachel an der Bordwand

const toWorld = (x, z) => {
  const [c, s] = [Math.cos(CARRIER.yaw), Math.sin(CARRIER.yaw)];
  return [CARRIER.x + (x * c + z * s) * SIZE, CARRIER.z + (z * c - x * s) * SIZE];
};

// Umriss in Weltmaßen für die Karte
export const carrierOutline = () => [...BELOW.slice(0, 3), [18, -10], ...ABOVE.slice(3), ABOVE[0], [-18, -11], BELOW[7]].map(([x, z]) => toWorld(x, z));
// Darunter ist überall Platz; Drohnen fliegen tiefer unter dem ganzen Schiff durch
const LOW = CARRIER.deck - 28 * SIZE;
export const carrierTurbines = () => TURBINE.rows.flatMap(([z]) => [-1, 1].map(s => toWorld(s * TURBINE.x, z)));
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

// Flugdeck: dunkler, abgefahrener Belag mit ausgeblichenen Linien. area = [x0, x1, z0, z1], paint zeichnet in Metern
function deckTexture(area, seed, paint) {
  const random = seeded(seed);
  const [x0, x1, z0, z1] = area;
  const k = 20;
  return drawing((x1 - x0) * k, (z1 - z0) * k, (ctx, w, h) => {
    ctx.fillStyle = '#3b3b3d';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 120) for (let x = 0; x < w; x += 80) { // Felder, jedes anders gealtert
      ctx.fillStyle = `rgb(${random() < 0.5 ? '18 18 20' : '128 122 112'} / ${random() * 0.14})`;
      ctx.fillRect(x, y, 80, 120);
    }
    for (let i = 0; i < 20000; i++) {
      const v = 44 + random() * 52;
      ctx.fillStyle = `rgb(${v} ${v} ${v} / .35)`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 3, 2 + random() * 3);
    }
    for (let i = 0; i < 80; i++) { // Öl, Staub und Wasser
      const [x, y, r] = [random() * w, random() * h, 20 + random() * 90];
      const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, `rgb(${random() < 0.6 ? '14 14 16' : '150 142 128'} / .22)`);
      spot.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgb(12 12 14 / .5)'; // Plattenfugen
    for (let y = 0; y < h; y += 120) ctx.fillRect(0, y, w, 2);
    for (let x = 0; x < w; x += 80) ctx.fillRect(x, 0, 2, h);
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
    const skids = (x, from, to, count) => { // Reifenspuren
      for (let i = 0; i < count; i++) {
        const [a, b] = [x + (random() - 0.5) * 8, from + random() * (to - from)];
        line(`rgb(8 8 10 / ${0.15 + random() * 0.3})`, 0.3 + random() * 0.3, [[a, b], [a + random() - 0.5, b - 8 - random() * 20]]);
      }
    };
    paint(ctx, line, skids);
    // Abrieb: der Belag scheint durch die Farbe
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = `rgb(52 52 54 / ${0.2 + random() * 0.4})`;
      ctx.fillRect(x0 + random() * (x1 - x0), z0 + random() * (z1 - z0), 0.08 + random() * 0.2, 0.08 + random() * 0.7);
    }
  });
}
const [CHALK, AMBER] = ['#d4d2c8', '#c79a3c'];
const closed = outline => [...outline, outline[0], outline[1]];

// Oberes Deck: lange parallele Bahnen, leicht schräg zum Schiff
const upperDeck = (ctx, line, skids) => {
  ctx.save();
  ctx.translate(-3, 107);
  ctx.rotate(-0.09);
  ctx.fillStyle = 'rgb(16 16 18 / .4)';
  ctx.fillRect(-12, -132, 24, 132);
  for (const [x, w] of [[-21, 0.3], [-19.6, 0.3], [-12, 0.6], [-10.6, 0.25], [10.6, 0.25], [12, 0.6], [17, 0.3], [18.4, 0.3]]) line(CHALK, w, [[x, -1], [x, -132]]);
  for (const x of [-5, 5]) line(CHALK, 0.3, [[x, -4], [x, -132]], [9, 5]);
  line(AMBER, 0.5, [[0, -12], [0, -132]], [7, 4]);
  for (let i = 0; i < 9; i++) { ctx.fillStyle = CHALK; ctx.fillRect(-9.6 + i * 2.25, -9, 1.1, 7); }
  for (const z of [-26, -34, -42]) line('#77787a', 0.2, [[-12, z], [12, z]]); // Fangseile
  skids(0, -10, -80, 75);
  ctx.restore();
  // Gelbes Wartungsfeld und Aufzug mit Warnrand
  ctx.fillStyle = 'rgb(199 154 60 / .75)';
  ctx.fillRect(9, -2, 8, 5);
  for (const [x, z, w, d] of [[-30, 4, 10, 13], [16, 60, 12, 15]]) {
    ctx.fillStyle = 'rgb(20 20 22 / .6)';
    ctx.fillRect(x, z, w, d);
    line(AMBER, 0.5, [[x, z], [x + w, z], [x + w, z + d], [x, z + d], [x, z]], [1.2, 1.2]);
  }
  // Landekreis für alle, die ohne Flugzeug kommen
  ctx.strokeStyle = ctx.fillStyle = CHALK;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.arc(4, 24, 5.2, 0, 7);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 5px "Segoe UI", sans-serif';
  ctx.fillText('K', 4, 24.3);
  line('#b9b7ae', 2.6, closed(ABOVE)); // heller Rand
  line('#26262a', 0.3, closed(ABOVE.map(([x, z]) => [x * 0.955, z * 0.975 + 0.7])));
};

// Unteres Deck: eine Bahn bis zum Bug mit großer Nummer
const lowerDeck = (ctx, line, skids) => {
  ctx.fillStyle = 'rgb(16 16 18 / .4)';
  ctx.fillRect(-9, -112, 18, 116);
  for (const x of [-13.5, -12.3, 12.3, 13.5]) line(CHALK, 0.35, [[x, -108], [x, 4]]);
  for (const x of [-9, 9]) line(CHALK, 0.5, [[x, -104], [x, 4]]);
  line(AMBER, 0.6, [[0, -92], [0, 4]], [16, 6]);
  for (const x of [-4.5, 4.5]) line('#77787a', 0.3, [[x, -88], [x, -14]]); // Katapulte
  for (const z of [-42, -40.6]) for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#a8463a' : CHALK; ctx.fillRect(-12 + i * 3, z, 3, 1); }
  skids(0, -20, -85, 65);
  ctx.save(); // die Nummer liest man vom Bug her
  ctx.translate(0, -102);
  ctx.rotate(PI);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 12px "Segoe UI", sans-serif';
  ctx.strokeStyle = CHALK;
  ctx.lineWidth = 0.45;
  ctx.strokeText('07', 0, 0);
  ctx.restore();
  line('#b9b7ae', 2.2, closed(BELOW));
};

// Bordwand: helles, verwittertes Grau aus vielen kleinen Platten, Klappen und Schächten. Kachelt in beide Richtungen
function hullTexture() {
  const random = seeded(4711);
  const map = drawing(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#a3a39e';
    ctx.fillRect(0, 0, w, h);
    const plate = (x, y, a, b, deep) => {
      if (deep > 0 && random() < 0.72) { // weiter teilen, mal längs, mal quer
        const f = 0.3 + random() * 0.4;
        if (a > b) { plate(x, y, a * f, b, deep - 1); plate(x + a * f, y, a * (1 - f), b, deep - 1); } else { plate(x, y, a, b * f, deep - 1); plate(x, y + b * f, a, b * (1 - f), deep - 1); }
        return;
      }
      const v = 146 + random() * 34;
      ctx.fillStyle = random() < 0.07 ? '#55575a' : `rgb(${v + 2} ${v + 1} ${v - 4})`;
      ctx.fillRect(x, y, a, b);
      ctx.fillStyle = 'rgb(255 255 250 / .2)';
      ctx.fillRect(x, y, a, 3);
      ctx.fillStyle = 'rgb(26 27 30 / .75)';
      ctx.fillRect(x, y + b - 3, a, 3);
      ctx.fillRect(x + a - 3, y, 3, b);
      const kind = random();
      if (a > 50 && b > 40 && kind < 0.16) for (let n = 12; n < b - 12; n += 10) ctx.fillRect(x + 10, y + n, a - 20, 4); // Lüftung
      else if (a > 46 && b > 46 && kind < 0.3) { ctx.strokeStyle = 'rgb(30 31 34 / .6)'; ctx.lineWidth = 2; ctx.strokeRect(x + 12, y + 12, a - 24, b - 24); } // Klappe
    };
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) plate(i * w / 4, row * h / 4, w / 4, h / 4, 4);
    for (let i = 0; i < 90; i++) { // Schmutzfahnen
      const [x, y, l] = [random() * w, random() * h, 60 + random() * 240];
      const run = ctx.createLinearGradient(0, y, 0, y + l);
      run.addColorStop(0, `rgb(${random() < 0.35 ? '98 72 50' : '38 38 40'} / ${0.12 + random() * 0.24})`);
      run.addColorStop(1, 'rgb(40 40 44 / 0)');
      ctx.fillStyle = run;
      ctx.fillRect(x, y, 3 + random() * 12, l);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// Glühende Düse: weißer Kern, orange, dunkler Rand
const fireTexture = soft => drawing(128, 128, (ctx) => {
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of soft ? [[0, 'rgb(255 150 60 / .55)'], [0.4, 'rgb(255 96 24 / .2)'], [1, 'rgb(255 70 10 / 0)']] : [[0, '#fff4d8'], [0.3, '#ffc070'], [0.62, '#ff7a22'], [1, '#a82a08']]) glow.addColorStop(at, color);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
});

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

// Rumpf aus Querschnitten: oben breit, zum Kiel schmal, Bug stumpf und hochgezogen
// Spanten: z, halbe Breite oben, halbe Breite an der Kante, halbe Kielbreite, Tiefe
const LID = -8.4; // Oberkante des Rumpfs, darauf liegt das untere Deck
const STATIONS = [
  [-110, 10, 6, 2, -14], [-96, 13, 10, 4, -18], [-76, 16, 14, 6, -22], [-30, 18, 18, 10, -24],
  [30, 20, 19, 11, -24], [84, 20, 18, 9, -22], [100, 19, 14, 6, -17], [106, 18, 12, 5, -15],
];
const bendAt = depth => LID + (depth - LID) * 0.45;

// Umriss des Rumpfs in Höhe y, aus denselben Spanten wie das Bild
function hullOutline(y) {
  const { lerp } = THREE.MathUtils;
  const at = z => {
    const i = Math.max(1, STATIONS.findIndex(s => s[0] >= z));
    const [a, b] = [STATIONS[i - 1], STATIONS[i]];
    return a.map((v, k) => lerp(v, b[k], (z - a[0]) / (b[0] - a[0])));
  };
  const deep = Array.from({ length: 433 }, (_, i) => -110 + i / 2).filter(z => at(z)[4] <= y + 1e-6);
  const right = Array.from({ length: 33 }, (_, i) => {
    const z = lerp(deep[0], deep.at(-1), i / 32);
    const [, top, edge, keel, depth] = at(z);
    const bend = bendAt(depth);
    return [y > bend ? lerp(edge, top, (y - bend) / (LID - bend)) : lerp(keel, edge, (y - depth) / (bend - depth)), z];
  });
  return [...right, ...right.map(([x, z]) => [-x, z]).reverse()];
}

function hullGeometry() {
  const ring = ([z, top, edge, keel, depth]) => [[top, LID], [edge, bendAt(depth)], [keel, depth], [-keel, depth], [-edge, bendAt(depth)], [-top, LID]].map(([x, y]) => [x, y, z]);
  // Zwischen den Spanten unterteilt, sonst knickt das Bild auf einer Seite anders als die Hitbox
  const rings = STATIONS.flatMap((s, i) => (i ? [1, 2, 3, 4, 5, 6].map(k => s.map((v, a) => STATIONS[i - 1][a] + (v - STATIONS[i - 1][a]) * k / 6)) : [s])).map(ring);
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

// Körper aus waagerechten Umrissen [Höhe, Punkte] von unten nach oben, wahlweise mit rundem Loch [x, z, r]
function loft(rings, hole) {
  const points = [];
  for (let i = 1; i < rings.length; i++) {
    const [[y0, a], [y1, b]] = [rings[i - 1], rings[i]];
    a.forEach(([x, z], k) => {
      const n = (k + 1) % a.length;
      const [p, q, u, v] = [[x, y0, z], [a[n][0], y0, a[n][1]], [b[n][0], y1, b[n][1]], [b[k][0], y1, b[k][1]]];
      points.push(...p, ...q, ...u, ...p, ...u, ...v);
    });
  }
  for (const [y, outline] of [rings[0], rings.at(-1)]) {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)));
    if (hole) shape.holes.push(new THREE.Path().absarc(...hole, 0, PI * 2, true));
    const flat = new THREE.ShapeGeometry(shape, 32).toNonIndexed().attributes.position;
    for (let i = 0; i < flat.count; i++) points.push(flat.getX(i), y, flat.getY(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}

// Umriss (im Uhrzeigersinn von oben) um d nach außen versetzt
const grow = (outline, d) => outline.map(([x, z], i) => {
  const [a, b] = [outline.at(i - 1), outline[(i + 1) % outline.length]];
  const normal = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; };
  const [n, m] = [normal(a, [x, z]), normal([x, z], b)];
  const f = d / (1 + n[0] * m[0] + n[1] * m[1]);
  return [x + (n[0] + m[0]) * f, z + (n[1] + m[1]) * f];
});

export function buildCarrier(world) {
  const root = new THREE.Group();
  root.position.set(CARRIER.x, CARRIER.deck, CARRIER.z);
  root.rotation.y = CARRIER.yaw;
  root.scale.setScalar(SIZE);

  const hullMap = hullTexture();
  const jetMap = jetTexture();
  const materials = {
    hull: new THREE.MeshStandardMaterial({ map: hullMap, bumpMap: hullMap, bumpScale: 1.2, metalness: 0.12, roughness: 0.7, side: THREE.DoubleSide }),
    tower: new THREE.MeshStandardMaterial({ map: hullMap, bumpMap: hullMap, bumpScale: 1.2, color: 0x7d8186, metalness: 0.2, roughness: 0.65, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2d32, metalness: 0.5, roughness: 0.6, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8d97a6, metalness: 0.8, roughness: 0.38 }),
    jet: new THREE.MeshStandardMaterial({ color: 0xaab4c2, map: jetMap, bumpMap: jetMap, bumpScale: 0.35, metalness: 0.25, roughness: 0.5, side: THREE.DoubleSide }),
    canopy: new THREE.MeshPhysicalMaterial({ color: 0x24374f, metalness: 0.2, roughness: 0.06, clearcoat: 1, emissive: 0x16283c }),
    burnt: new THREE.MeshStandardMaterial({ color: 0x6b5a55, metalness: 0.85, roughness: 0.35 }),
    decal: new THREE.MeshStandardMaterial({ map: jetDecals(), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xc8642e, metalness: 0.3, roughness: 0.6 }),
    glass: new THREE.MeshBasicMaterial({ map: windowTexture() }),
    warm: new THREE.MeshBasicMaterial({ color: 0xffc98c }),
    ice: new THREE.MeshBasicMaterial({ color: 0x8fdcff }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff0d2 }),
    fire: new THREE.MeshBasicMaterial({ map: fireTexture(false) }),
    ember: new THREE.MeshBasicMaterial({ color: 0xe8641c }),
    red: new THREE.MeshBasicMaterial({ color: 0xff5a4a }),
  };
  const lots = Object.fromEntries(Object.keys(materials).map(name => [name, []]));
  const spin = new THREE.Euler();
  const put = (name, geometry, x, y, z, rx = 0, ry = 0, rz = 0) => {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(spin.set(rx, ry, rz)).setPosition(x, y, z));
    lots[name].push(name === 'hull' || name === 'tower' ? boxMap(geometry, PLATES) : geometry);
  };
  const box = (name, w, h, d, ...at) => put(name, new THREE.BoxGeometry(w, h, d), ...at);
  const tube = (name, top, bottom, h, sides, ...at) => put(name, new THREE.CylinderGeometry(top, bottom, h, sides), ...at);
  const beam = (name, a, b, w, h = w) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.BoxGeometry(w, h, from.distanceTo(to));
    g.applyMatrix4(new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0)).setPosition(from.add(to).multiplyScalar(0.5)));
    lots[name].push(name === 'hull' || name === 'tower' ? boxMap(g, PLATES) : g);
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
  const strut = (a, b, w, steps, h = w) => {
    const turn = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const half = Math.hypot(b[0] - a[0], b[2] - a[2]) / steps / 2;
    const rise = Math.abs(b[1] - a[1]) / steps / 2;
    for (let i = 0; i < steps; i++) {
      const [x, y, z] = a.map((v, k) => v + (b[k] - v) * (i + 0.5) / steps);
      block(x, z, w / 2, half, y - rise - h / 2, y + rise + h / 2, turn);
    }
  };

  // Sichtbares Teil samt Hitbox, damit beides nicht auseinanderläuft
  const firmBox = (name, w, h, d, x, y, z, turn = 0) => { box(name, w, h, d, x, y, z, 0, turn); block(x, z, w / 2, d / 2, y - h / 2, y + h / 2, turn); };
  const firmBeam = (name, a, b, w, h = w) => { beam(name, a, b, w, h); strut(a, b, w, Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / 0.7)), h); };

  // ---------- Rumpf und Deck ----------
  lots.hull.push(boxMap(hullGeometry(), PLATES));
  const random = seeded(31);
  for (const [outline, y, area, seed, paint] of [[ABOVE, 0, [-36, 36, -22, 114], 77, upperDeck], [BELOW, LOWER, [-20, 20, -116, 6], 78, lowerDeck]]) {
    lots.hull.push(boxMap(loft([[y - 1.52, outline], [y - 0.4, outline]]), PLATES));
    const top = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-PI / 2);
    const { position, uv } = top.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) - area[0]) / (area[1] - area[0]), 1 - (position.getZ(i) - area[2]) / (area[3] - area[2]));
    const map = deckTexture(area, seed, paint);
    const deck = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.5, roughness: 0.92, metalness: 0.05 }));
    deck.position.y = y;
    deck.receiveShadow = true;
    root.add(deck);
    // Decklichter, Reling und Fangnetz
    const net = grow(outline, 1.1);
    outline.forEach(([x, z], i) => {
      const n = (i + 1) % outline.length;
      const [nx, nz] = outline[n];
      const steps = Math.max(2, Math.round(Math.hypot(nx - x, nz - z) / 6));
      for (let k = 0; k < steps; k++) box(k ? 'lamp' : 'red', 0.3, 0.14, 0.3, x + (nx - x) * k / steps, y + 0.07, z + (nz - z) * k / steps);
      beam('steel', [x, y - 0.28, z], [nx, y - 0.28, nz], 0.35, 0.5); // deckt die Fuge unter dem Belag, der wegen der Fernsicht Abstand hält
      beam('dark', [net[i][0], y - 1.6, net[i][1]], [net[n][0], y - 1.6, net[n][1]], 2.2, 0.15);
    });
    solid([[y - 1.52, outline], [y, outline]]);
    const wide = grow(outline, 2.2);
    solid([[y - 1.7, wide], [y - 1.5, wide]]); // das Fangnetz trägt
  }
  // Baukörper unter dem oberen Deck, nach unten auf den Rumpf eingezogen
  const foot = BODY.map(([x, z]) => [THREE.MathUtils.clamp(x, -18.5, 18.5), z]);
  // Kanten unterteilt: verdrehte Flächen sind sonst im Bild anders geknickt als in der Hitbox
  const fine = points => points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; return [0, 1, 2, 3].map(k => p.map((v, a) => v + (q[a] - v) * k / 4)); });
  const trunk = [[-12, fine(foot)], [-7, fine(BODY)], [-1.5, fine(BODY)]];
  lots.hull.push(boxMap(loft(trunk), PLATES));
  solid(trunk);
  // Hangarmaul am Vorderrand: dunkle Tore, Pfosten, Lichtleiste
  for (let i = 0; i < 3; i++) {
    const [[ax, az], [bx, bz]] = [BODY[i], BODY[i + 1]];
    firmBeam('dark', [ax, -4.3, az - 0.2], [bx, -4.3, bz - 0.2], 0.4, 5.2);
    firmBeam('warm', [ax, -2.4, az - 0.5], [bx, -2.4, bz - 0.5], 0.15, 0.3);
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 4);
    for (let k = 0; k <= count; k++) firmBox('hull', 0.7, 5.4, 0.7, ax + (bx - ax) * k / count, -4.3, az + (bz - az) * k / count - 0.5);
  }
  // Zerklüftete Bordwände: Kästen, Schächte, erleuchtete Luken; Streben tragen den Überhang
  for (const s of [-1, 1]) {
    const wall = s > 0 ? 24 : 27;
    for (let z = 22; z < 84; z += 2.6) {
      const [h, out] = [1 + random() * 2.6, 0.4 + random() * 0.9];
      firmBox(random() < 0.35 ? 'dark' : 'hull', out * 2, h, 1.2 + random() * 1.4, s * wall, -2.4 - random() * 3, z);
      if (random() < 0.4) box('warm', 0.1, 0.35, 0.9, s * (wall + 1.32), -5.9, z);
      if (Math.round(z / 2.6) % 3 === 0) firmBeam('dark', [s * wall, -6, z], [s * (wall + (s > 0 ? 5.4 : 6)), -1.7, z], 0.4, 0.8);
    }
    for (let z = -102; z < 96; z += 3.4) {
      const at = THREE.MathUtils.clamp(z < -76 ? 16 + (z + 76) * 0.13 : 18.6, 11, 19);
      firmBox(random() < 0.4 ? 'dark' : 'hull', 1.6, 0.7 + random() * 1.8, 1.4 + random() * 1.8, s * (at - 0.5), -10.2 - random() * 2, z);
      if (random() < 0.3) box('warm', 0.1, 0.3, 0.7, s * (at + 0.36), -9.6, z);
    }
    for (const y of [-14.6, -15.4]) { tube('steel', 0.26, 0.26, 106, 8, s * 18.2, y, 29, PI / 2); block(s * 18.2, 29, 0.26, 53, y - 0.26, y + 0.26); }
  }
  box('hull', 9, 3.5, 150, 0, -24.4, 14); // Kielkasten
  for (let z = -56; z <= 84; z += 20) box('lamp', 2, 0.2, 0.6, 0, -26.2, z);
  solid([-23.95, -23, -22, -21, -20, -19, -18, -17, -16, -15, -14, -13, -12, -11, -10, LID].map(y => [y, hullOutline(y)]));
  solid([-26.15, -22.65].map(y => [y, [[-4.5, -61], [4.5, -61], [4.5, 89], [-4.5, 89]]]));

  // ---------- Zwei Triebwerkskästen am Heck, je elf glühende Düsen ----------
  const halo = new THREE.MeshBasicMaterial({ map: fireTexture(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const CASE = [[-10.5, 4], [10.5, 4], [9.5, -1], [6, -6], [-6, -6], [-9.5, -1]];
  for (const [x, end] of [[-15, 113], [15, 107]]) {
    const y = -10;
    const face = new THREE.Shape(CASE.map(p => new THREE.Vector2(...p)));
    put('hull', new THREE.ExtrudeGeometry(face, { depth: 14, bevelEnabled: false }), x, y, end - 14);
    put('dark', new THREE.ShapeGeometry(face).scale(0.94, 0.94, 1), x, y, end + 0.05);
    for (let i = 1; i < 5; i++) beam('ember', [x + CASE[i][0], y + CASE[i][1], end + 0.3], [x + CASE[i + 1][0], y + CASE[i + 1][1], end + 0.3], 0.5, 0.9);
    beam('dark', [x - 10.4, y + 3.8, end + 0.5], [x + 10.4, y + 3.8, end + 0.5], 1.2, 0.8);
    for (const [count, gap, h] of [[6, 2.9, 1.2], [5, 2.6, -2.6]]) for (let i = 0; i < count; i++) {
      const nx = x + (i - (count - 1) / 2) * gap;
      put('burnt', new THREE.TorusGeometry(1.2, 0.22, 8, 20), nx, y + h, end + 0.25);
      put('fire', new THREE.CircleGeometry(1.15, 20), nx, y + h, end + 0.2);
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), halo);
    glow.position.set(x, y - 0.6, end + 1.2);
    root.add(glow);
    solid([[-6.4, 6.2], [-1, 9.9], [4.1, 10.8]].map(([h, w]) => [y + h, [[x - w, end - 14], [x + w, end - 14], [x + w, end + 0.6], [x - w, end + 0.6]]]));
    block(x, end + 0.5, 10.4, 0.6, y + 3.4, y + 4.2);
  }

  // ---------- Kommandoturm an Steuerbord ----------
  // Stockwerke wie bei einer Pagode: [Breite, Höhe, Länge, unten, Versatz z, Stoff], jedes zweite eine auskragende Galerie
  const T = [24, 16];
  const TIERS = [
    [9, 5, 26, 0, 0, 'tower'], [10.6, 0.6, 28, 5, 0, 'dark'], [8, 4, 20, 5.6, -1, 'tower'], [11, 0.6, 20.6, 9.6, -1.5, 'dark'],
    [7.5, 3.6, 15, 10.2, -1.5, 'tower'], [12, 0.7, 16, 13.8, -2, 'tower'], [6.5, 3.2, 11, 14.5, -2, 'tower'],
    [9.5, 0.6, 12.4, 17.7, -2, 'dark'], [5, 2.6, 7, 18.3, -2, 'tower'], [6.4, 0.4, 8, 20.9, -2, 'dark'], [3, 1.6, 4, 21.3, -2, 'tower'],
  ];
  for (const [w, h, d, y, z, name] of TIERS) {
    box(name, w, h, d, T[0], y + h / 2, T[1] + z);
    block(T[0], T[1] + z, w / 2, d / 2, y, y + h);
    if (h > 2 && y) { // Fensterband
      for (const s of [-1, 1]) put('glass', new THREE.PlaneGeometry(d * 0.94, 0.9), T[0] + s * (w / 2 + 0.02), y + h * 0.62, T[1] + z, 0, s * PI / 2);
      for (const s of [-1, 1]) put('glass', new THREE.PlaneGeometry(w * 0.9, 0.9), T[0], y + h * 0.62, T[1] + z + s * (d / 2 + 0.02), 0, s > 0 ? 0 : PI);
    }
    if (h < 1) { // Geländer und Konsolen der Galerie
      for (const s of [-1, 1]) {
        block(T[0] + s * w / 2, T[1] + z, 0.06, d / 2, y + h, y + h + 0.84);
        block(T[0], T[1] + z + s * d / 2, w / 2, 0.06, y + h, y + h + 0.84);
        beam('steel', [T[0] + s * w / 2, y + h + 0.8, T[1] + z - d / 2], [T[0] + s * w / 2, y + h + 0.8, T[1] + z + d / 2], 0.08);
        beam('steel', [T[0] - w / 2, y + h + 0.8, T[1] + z + s * d / 2], [T[0] + w / 2, y + h + 0.8, T[1] + z + s * d / 2], 0.08);
        for (let k = -4; k <= 4; k++) box('steel', 0.06, 0.8, 0.06, T[0] + s * w / 2, y + h + 0.4, T[1] + z + k * d / 8);
        for (let k = -2; k <= 2; k++) firmBeam('dark', [T[0] + s * (w / 2 - 2.2), y - 1.4, T[1] + z + k * d / 5.5], [T[0] + s * (w / 2 - 0.3), y, T[1] + z + k * d / 5.5], 0.25, 0.35);
      }
    }
  }
  const M = T[1] - 2; // Mast mit Querarmen, darum dreht das Radar
  tube('steel', 0.22, 0.6, 17, 8, T[0], 31, M);
  for (const [y, w] of [[30.5, 6], [33, 4.4], [35.5, 2.6]]) { firmBox('steel', w, 0.18, 0.18, T[0], y, M); firmBox('steel', 0.18, 0.18, w * 0.7, T[0], y + 0.5, M); }
  for (const [x, z, y, h] of [[-3.6, 3, 18.3, 9], [3.6, 3.4, 18.3, 7], [-3.4, -7, 18.3, 8], [4.6, -8, 14.5, 7], [-4.8, 5, 14.5, 6], [3.8, 12, 5.6, 9]]) { tube('steel', 0.05, 0.1, h, 5, T[0] + x, y + h / 2, T[1] + z); block(T[0] + x, T[1] + z, 0.08, 0.08, y, y + h); }
  put('steel', new THREE.SphereGeometry(1.5, 18, 12), T[0] - 1, 6.7, T[1] + 11.2);
  box('red', 0.5, 0.5, 0.5, T[0], 39.7, M);
  block(T[0], M, 0.45, 0.45, 22.9, 39.4);
  const circle = (r, x = 0, z = 0, n = 32) => Array.from({ length: n }, (_, i) => [x + Math.sin(i / n * PI * 2) * r, z + Math.cos(i / n * PI * 2) * r]);
  solid([[5.6, 0.9], [6.7, 1.5], [7.7, 0.9], [8.1, 0.3]].map(([y, w]) => [y, circle(w, T[0] - 1, T[1] + 11.2, 16)]));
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
    mesh.position.set(T[0] + s * 4.54, 2.5, T[1]);
    mesh.scale.setScalar(0.86);
    mesh.rotation.y = s * PI / 2;
    root.add(mesh);
  }
  const name = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), number); // groß am Heck, von hinten lesbar
  name.position.set(0, -11.4, 106.3);
  name.scale.set(0.3, 0.3, 1);
  root.add(name);

  // Drehendes Radar
  const radar = new THREE.Group();
  radar.position.set(T[0], 26, M);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1.8, 20, 1, true, -0.55, 1.1).translate(0, 0, -3.4), new THREE.MeshStandardMaterial({ color: 0x8d97a6, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }));
  radar.add(dish);
  for (const y of [-0.5, 0.5]) radar.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 7).translate(0, y, -3.5), materials.dark));
  root.add(radar);

  // ---------- Flugzeuge, Schlepper, Kisten ----------
  const flat = (points, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: thick, bevelEnabled: false }).rotateX(-PI / 2);
  const P = 0.8; // Flugzeuge wachsen nicht ganz mit, dafür stehen mehr davon an Deck
  const plane = (x, z, turn, base = 0) => {
    const frame = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(P, P, P)).setPosition(x, base, z);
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
    const jet = rings => solid(rings.map(([y, points]) => [base + y * P, points]), ([a, b]) => [x + (a * cos + b * sin) * P, z + (b * cos - a * sin) * P]);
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
  for (const [x, z, turn] of [[-7, -34, 0], [8, -40, 0], [-10, -58, 0.12], [9, -72, 0], [-8, -84, -0.1], [11, -14, -0.5]]) plane(x, z, turn, LOWER);
  for (const [x, z, turn] of [[-26, 25, 1.2], [-26, 35, 1.2], [-26, 45, 1.2], [-26, 55, 1.2], [-26, 65, 1.2], [-26, 75, 1.1], [23, 47, -1.1], [23, 56, -1.1], [23, 77, -1.1], [22, 86, -1.1], [18, 95, -1], [-13, -3, 0.4], [6, -9, -0.2], [-10, 97, 0.1]]) plane(x, z, turn);
  for (const [x, z, y] of [[13, 1, 0], [15, 38, 0], [-20, 88, 0], [-22, 8, 0], [14.6, -84, LOWER], [-14, -22, LOWER], [13, -96, LOWER]]) {
    box('accent', 2.4, 0.7, 1.5, x, y + 0.75, z);
    box('dark', 1, 0.7, 1.3, x + 0.5, y + 1.4, z);
    for (const a of [-0.8, 0.8]) for (const b of [-0.7, 0.7]) tube('dark', 0.32, 0.32, 0.25, 10, x + a, y + 0.32, z + b, PI / 2);
    block(x, z, 1.2, 0.8, y, y + 1.1);
    block(x + 0.5, z, 0.5, 0.65, y + 1, y + 1.75);
  }
  for (let i = 0; i < 12; i++) {
    const [x, z, s] = [26.2 + random() * 1.4, 31.5 + (i % 6) * 1.4, 0.9 + random() * 0.4];
    const [low, turn] = [i > 8 ? 1 : 0, random()];
    box(i % 3 ? 'dark' : 'hull', s, s, s, x, s / 2 + low, z, 0, turn);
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
        gl_FragColor = vec4(vec3(0.8, 0.88, 0.95) * a * fade * 0.2, 1.0);
      }`,
  });
  const windShell = new THREE.CylinderGeometry(R - 2.5, R + 3, 46, 40, 1, true).translate(0, -28, 0);
  const windCore = new THREE.CylinderGeometry(R * 0.55, R * 0.7, 38, 28, 1, true).translate(0, -24, 0);

  for (const [tz, y] of TURBINE.rows) for (const s of [-1, 1]) {
    const x = s * TURBINE.x;
    // Flacher, kantiger Tragflügel, in dem die Turbine sitzt; vorn und hinten spiegelbildlich
    const wing = f => (tz < 0 ? FRONT : WING).map(([a, b]) => [s * (a < 20 ? a : TURBINE.x + (a - TURBINE.x) * f), tz + Math.sign(-tz) * b * f]);
    const slab = [[y - 1.6, wing(0.9)], [y + 2.6, wing(1)], [y + 5.3, wing(0.985)]];
    lots.hull.push(boxMap(loft(slab, [x, tz, 17.5]), PLATES));
    solid(slab);
    const edge = wing(1.004);
    for (let i = 1; i < edge.length; i++) firmBeam('dark', [edge[i - 1][0], y + 2.6, edge[i - 1][1]], [edge[i][0], y + 2.6, edge[i][1]], 0.5, 0.7);
    const flip = Math.sign(-tz);
    for (const [a, b, w, h, d, name] of [[24, -9, 6, 0.5, 9, 'hull'], [24, 11, 7, 0.4, 7, 'hull'], [22, 2, 3, 0.9, 4, 'dark'], [73, -3, 5, 0.4, 6, 'hull'], [74, 5, 3, 0.6, 3, 'dark'], [31, -17.5, 5, 0.5, 2.4, 'dark'], [32, 17.5, 6, 0.5, 2.6, 'hull'], [65, 13, 3, 0.4, 3, 'hull']]) firmBox(name, w, h, d, s * a, y + 5.3 + h / 2, tz + flip * b);
    for (let i = 0; i < 9; i++) box('dark', 0.35, 0.06, 5, s * (68.8 + i * 1.2), y + 5.33, tz + flip * -0.5, 0, s * flip * 0.3); // Gitterrost an der Spitze
    box('red', 0.5, 0.4, 0.5, s * 80, y + 5.4, tz);
    box('warm', 0.2, 0.4, 1, s * 81.4, y + 3.6, tz + flip * 3);
    // Mantel: runde Lippe oben, nach unten verjüngt
    const profile = [[R - 1.2, -6], [R - 2, 0], [R - 2.1, 4], [R - 1.4, 5.8], [R, 6.4], [R + 1.5, 5.6], [R + 2, 3], [R + 1.8, -2], [R + 0.6, -6], [R - 1.2, -6]].map(([r, h]) => new THREE.Vector2(r, h));
    put('hull', new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(36), 56), x, y, tz);
    for (const [r, h, t, name] of [[R + 2.05, 1.6, 0.35, 'steel'], [R + 1.95, -2.6, 0.35, 'steel'], [R - 0.3, -6.1, 0.4, 'dark']]) put(name, new THREE.TorusGeometry(r, t, 8, 64).rotateX(PI / 2), x, y + h, tz);
    put('dark', new THREE.CylinderGeometry(R - 2.2, R - 1.9, 10.5, 56, 1, true), x, y - 0.4, tz); // dunkler Schacht
    for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2; box('dark', 0.35, 0.4, 1.9, x + Math.sin(a) * (R + 0.4), y + 6.25, tz + Math.cos(a) * (R + 0.4), 0, a); }
    for (let i = 0; i < 16; i++) { // Rippen und Warnleuchten
      const a = i / 16 * PI * 2;
      firmBox('dark', 1, 5.2, 1.5, x + Math.sin(a) * (R + 1.9), y - 0.3, tz + Math.cos(a) * (R + 1.9), 0, a);
      if (i % 4 === 2) box('red', 0.4, 0.4, 0.4, x + Math.sin(a) * (R + 1), y + 6.4, tz + Math.cos(a) * (R + 1));
    }
    // Nabe, Leitschaufeln und Schutzgitter
    put('steel', new THREE.SphereGeometry(2.6, 24, 14, 0, PI * 2, 0, PI / 2).scale(1, 1.25, 1), x, y + 3.2, tz);
    tube('dark', 2.6, 1.7, 8, 24, x, y - 0.8, tz);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * PI * 2;
      box('dark', 0.3, 2.2, R - 2.4, x + Math.sin(a) * R * 0.52, y - 4.2, tz + Math.cos(a) * R * 0.52, 0, a);
      box('steel', 0.2, 0.2, R - 2, x + Math.sin(a) * R * 0.52, y + 5.5, tz + Math.cos(a) * R * 0.52, 0, a);
    }
    for (const r of [6, 11]) put('steel', new THREE.TorusGeometry(r, 0.09, 5, 48).rotateX(PI / 2), x, y + 5.5, tz);
    // Streben vom Rumpf unter den Flügel
    for (const e of [-1, 1]) {
      firmBeam('dark', [s * 16, -18, tz + e * 5], [s * (TURBINE.x - R - 1), y - 1.4, tz + e * 5], 1.3);
    }
    // Das Gitter trägt, deshalb ist der Ring innen fest; darüber steht die Lippe, in der Mitte die Nabe
    const ring = (h, r, hole) => [y + h, circle(r, x, tz), hole];
    // Unten bleibt der Schacht bis zu den Leitschaufeln offen
    solid([ring(-6.5, R + 0.1, R - 2.1), ring(-6.1, R + 0.6, R - 2.1), ring(-5.3, R + 1.1, R - 2.1)]);
    solid([ring(-5.3, R + 1.1), ring(-4, R + 1.6), ring(-2.8, R + 2.25), ring(1.8, R + 2.35), ring(3, R + 2.1), ring(5.6, R + 1.6)]);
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
