// cars.js – Fahrzeugtypen für den Stadtverkehr: Form aus einem Seitenprofil, Textur selbst gezeichnet
import * as THREE from 'three';

// Profil von der vorderen Stoßstange über das Dach nach hinten: [x, y, Fläche bis zum nächsten Punkt]
const SEDAN = {
  length: 4.8, height: 1.6, width: 1.9, wheels: [1.45, -1.45],
  profile: [[2.4, 0.32, 'front'], [2.4, 0.82, 'paint'], [1.25, 1.0, 'glass'], [0.5, 1.52, 'paint'], [-0.95, 1.52, 'glass'], [-1.65, 1.04, 'paint'], [-2.4, 0.98, 'back'], [-2.4, 0.32]],
  windows: [[[1.02, 1.02], [0.45, 1.43], [-0.12, 1.43], [-0.12, 1.02]], [[-0.22, 1.02], [-0.22, 1.43], [-0.88, 1.43], [-1.4, 1.04]]],
  doors: [1.0, -0.17, -1.2],
};
const SUV = {
  length: 4.7, height: 1.95, width: 2, wheels: [1.45, -1.45],
  profile: [[2.35, 0.4, 'front'], [2.35, 1.0, 'paint'], [1.3, 1.16, 'glass'], [0.7, 1.86, 'paint'], [-1.95, 1.86, 'glass'], [-2.3, 1.15, 'back'], [-2.35, 0.4]],
  windows: [[[1.08, 1.18], [0.62, 1.75], [-0.05, 1.75], [-0.05, 1.18]], [[-0.15, 1.18], [-0.15, 1.75], [-1.05, 1.75], [-1.05, 1.18]], [[-1.15, 1.18], [-1.15, 1.75], [-1.82, 1.75], [-2.1, 1.18]]],
  doors: [1.05, -0.1, -1.1],
};
const VAN = {
  length: 5.6, height: 2.5, width: 2.1, wheels: [1.8, -1.75],
  profile: [[2.8, 0.4, 'front'], [2.8, 1.1, 'paint'], [2.2, 1.3, 'glass'], [1.5, 2.4, 'paint'], [-2.8, 2.4, 'back'], [-2.8, 0.4]],
  windows: [[[1.95, 1.35], [1.45, 2.15], [0.85, 2.15], [0.85, 1.35]]],
  doors: [1.95, 0.75, -0.6],
};
const BUS = {
  length: 11, height: 3.2, belt: 1.4, width: 2.5, wheels: [3.6, -3.4],
  profile: [[5.5, 0.4, 'front'], [5.5, 3.1, 'paint'], [-5.5, 3.1, 'back'], [-5.5, 0.4]],
  windows: [-4.6, -3.1, -1.6, -0.1, 1.4, 2.9].map(x => [[x - 0.65, 1.5], [x + 0.65, 1.5], [x + 0.65, 2.6], [x - 0.65, 2.6]]),
  doors: [5.1, 3.9, 0.7, -0.6],
};

// mass: Vielfaches eines Pkw, hp: so viele normale Pulse hält der Wagen aus
export const TYPES = [
  { shape: SEDAN, paint: '#f0bd27', mass: 1, hp: 5, share: 5, sign: '#fff3c4', band: 'checker', label: 'TAXI' },
  { shape: SEDAN, paint: '#a3323a', mass: 1, hp: 5, share: 2 },
  { shape: SEDAN, paint: '#3a5f94', mass: 1, hp: 5, share: 2 },
  { shape: SEDAN, paint: '#c9ced4', mass: 1, hp: 5, share: 2 },
  { shape: SUV, paint: '#2a2d35', mass: 1.25, hp: 6, share: 2 },
  { shape: SUV, paint: '#4d6b52', mass: 1.25, hp: 6, share: 2 },
  { shape: VAN, paint: '#ece7dc', mass: 1.6, hp: 7, share: 2, band: '#d9703c', label: 'EILPOST' },
  { shape: SEDAN, paint: '#eef1f4', mass: 1, hp: 6, share: 1, sign: '#4b7dff', band: '#2c4f9e', label: 'STREIFE' },
  { shape: BUS, paint: '#e8e6e0', mass: 3, hp: 13, share: 1, band: '#2f7f8f', label: 'STADTBUS' },
];

// Aufteilung der Textur: [x, y, Breite, Höhe] in halben Pixeln, gezeichnet wird doppelt so fein
const SIZE = 512;
const TALL = 768;
const FINE = 2;
const AREA = {
  side: [0, 0, 512, 256], side2: [0, 512, 512, 256], front: [0, 256, 160, 128], back: [160, 256, 160, 128],
  paint: [320, 256, 96, 128], glass: [416, 256, 96, 128], tire: [0, 384, 64, 128], under: [64, 384, 32, 128], sign: [96, 384, 96, 128], rim: [192, 384, 128, 128], hood: [320, 384, 96, 128], trim: [416, 384, 96, 128],
};
// Rauheit (Grün) und Metall (Blau): Glas spiegelt, Lack glänzt, Gummi bleibt matt
const SURFACE = { paint: 'rgb(0 82 90)', glass: 'rgb(0 20 60)', rubber: 'rgb(0 225 0)', chrome: 'rgb(0 60 220)' };

function drawTextures({ shape, paint, sign, band, label }) {
  const make = (background, fine = 1) => { // Licht und Glanz brauchen nur die halbe Auflösung, das spart Grafikspeicher
    const canvas = Object.assign(document.createElement('canvas'), { width: SIZE * fine, height: TALL * fine });
    const ctx = canvas.getContext('2d');
    ctx.scale(fine, fine);
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, SIZE, TALL); }
    return ctx;
  };
  const map = make(null, FINE);
  const light = make('#000');
  const surface = make(SURFACE.paint);
  let state = paint.charCodeAt(1) * 977 + paint.charCodeAt(4) * 31 + 7;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const fill = (ctx, name, color) => { ctx.fillStyle = color; ctx.fillRect(...AREA[name]); };
  const solid = (name, color, finish = SURFACE.paint) => { fill(map, name, color); fill(surface, name, finish); };
  // Metallic-Körnung und feiner Staub
  const flakes = ([x, y, w, h], count) => {
    for (let i = 0; i < count; i++) {
      map.fillStyle = random() < 0.6 ? `rgb(255 255 255 / ${random() * 0.13})` : `rgb(0 0 0 / ${random() * 0.12})`;
      map.fillRect(x + random() * w, y + random() * h, 0.8, 0.8);
    }
  };
  const line = (ctx, color, width, points) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
  };
  // Blechfuge: dunkler Spalt mit Lichtkante daneben
  const seam = points => {
    line(map, 'rgb(0 0 0 / .62)', 1.6, points);
    line(map, 'rgb(255 255 255 / .28)', 0.7, points.map(([x, y]) => [x + 1.3, y + 0.6]));
  };

  solid('paint', paint);
  solid('hood', paint);
  solid('glass', '#1a2735', SURFACE.glass);
  solid('tire', '#17181c', SURFACE.rubber);
  solid('under', '#0f1013', SURFACE.rubber);
  solid('trim', '#22252b', 'rgb(0 130 40)');
  solid('sign', sign ?? paint);
  if (sign) fill(light, 'sign', sign);
  flakes(AREA.paint, 1500);
  flakes(AREA.hood, 1500);
  { // Dach: umlaufende Fuge und zwei Sicken. Haube: Falz und Lufteinlässe
    const [x, y, w, h] = AREA.paint;
    seam([[x + 9, y + 9], [x + w - 9, y + 9], [x + w - 9, y + h - 9], [x + 9, y + h - 9], [x + 9, y + 9]]);
    for (const e of [0.3, 0.7]) line(map, 'rgb(255 255 255 / .16)', 2, [[x + 14, y + h * e], [x + w - 14, y + h * e]]);
    const [u, v, a, b] = AREA.hood;
    seam([[u + 9, v + 8], [u + 24, v + 26], [u + a - 24, v + 26], [u + a - 9, v + 8]]);
    seam([[u + 12, v + b - 9], [u + a - 12, v + b - 9]]);
    for (const e of [0.32, 0.68]) line(map, 'rgb(0 0 0 / .2)', 2.4, [[u + a * (0.5 + (e - 0.5) * 0.7), v + 30], [u + a * e, v + b - 12]]);
  }
  { // Scheibe: Himmel oben, Verlauf nach unten, schräger Lichtreflex, Dichtung und Wischer
    const [x, y, w, h] = AREA.glass;
    const sky = map.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, '#9fbcd2');
    sky.addColorStop(0.3, '#4e6c86');
    sky.addColorStop(0.62, '#1c2a39');
    sky.addColorStop(1, '#0e151e');
    map.fillStyle = sky;
    map.fillRect(x, y, w, h);
    map.save();
    map.beginPath();
    map.rect(x, y, w, h);
    map.clip();
    for (const [at, wide, alpha] of [[18, 20, 0.2], [46, 7, 0.16]]) {
      map.fillStyle = `rgb(235 245 255 / ${alpha})`;
      map.beginPath();
      for (const [dx, dy] of [[at, 0], [at + wide, 0], [at + wide - 34, h], [at - 34, h]]) map.lineTo(x + dx, y + dy);
      map.fill();
    }
    map.restore();
    map.strokeStyle = '#0b0d11';
    map.lineWidth = 5;
    map.strokeRect(x + 7, y + 7, w - 14, h - 14);
    for (const s of [0.2, 0.55]) line(map, '#0a0c10', 1.6, [[x + w * s, y + h - 9], [x + w * (s + 0.3), y + h - 38]]);
  }

  // ---------- Seite ----------
  const px = x => (x / shape.length + 0.5) * 512;
  const py = y => (1 - y / shape.height) * 256;
  const polygon = (points, ctx = map) => {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(px(x), py(y)));
    ctx.closePath();
  };
  const [sx, sy] = [512 / shape.length, 256 / shape.height];
  const ellipse = (x, r, color, ctx = map) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(px(x), py(0.36), r * sx, r * sy, 0, 0, 7);
    ctx.fill();
  };
  const belt = shape.belt ?? shape.profile[1][1] + 0.16;
  map.save();
  polygon(shape.profile);
  map.fillStyle = paint;
  map.fill();
  map.clip();
  flakes(AREA.side, 9000);
  const beltline = shape === BUS ? 1.15 : shape === VAN ? 1.12 : 0.72;
  if (band === 'checker') {
    for (let i = 0; i < 64; i++) for (const row of [0, 1]) {
      map.fillStyle = (i + row) % 2 ? '#1b1b1f' : '#f6f0dc';
      map.fillRect(i * 8, py(beltline) + row * 7, 8, 7);
    }
  } else if (band) {
    map.fillStyle = band;
    map.fillRect(0, py(beltline), 512, shape === SEDAN ? 26 : 34);
    map.fillStyle = 'rgb(255 255 255 / .75)';
    map.fillRect(0, py(beltline) - 3, 512, 1.5);
  }
  // Lack spiegelt oben den Himmel und unten die Straße, dazwischen die harte Horizontkante
  const body = map.createLinearGradient(0, py(shape.height), 0, py(0.3));
  const horizon = Math.min(0.9, (shape.height - belt * 0.72) / (shape.height - 0.3));
  body.addColorStop(0, 'rgb(255 255 255 / .28)');
  body.addColorStop(Math.max(0.02, horizon - 0.22), 'rgb(255 255 255 / .1)');
  body.addColorStop(horizon - 0.02, 'rgb(255 255 255 / .26)');
  body.addColorStop(horizon, 'rgb(0 0 0 / .12)');
  body.addColorStop(1, 'rgb(0 0 0 / .5)');
  map.fillStyle = body;
  map.fillRect(0, 0, 512, 256);
  // Charakterlinie unter den Fenstern
  if (shape !== BUS) {
    line(map, 'rgb(0 0 0 / .32)', 2.2, [[0, py(belt - 0.13) + 4], [250, py(belt - 0.1)], [512, py(belt - 0.16)]]);
    line(map, 'rgb(255 255 255 / .42)', 1.2, [[0, py(belt - 0.13) + 2], [250, py(belt - 0.1) - 2], [512, py(belt - 0.16) - 2]]);
  }
  for (let i = 0; i < 260; i++) { // Straßendreck am unteren Rand
    map.fillStyle = `rgb(84 74 62 / ${random() * 0.2})`;
    const r = 1 + random() * 5;
    map.fillRect(random() * 512, py(0.36 + random() ** 2 * 0.4), r * 2, r);
  }
  map.fillStyle = '#1d1f24'; // Schweller
  map.fillRect(0, py(0.44), 512, 60);
  line(map, 'rgb(255 255 255 / .2)', 1, [[0, py(0.44)], [512, py(0.44)]]);
  for (const x of shape.doors) seam([[px(x), py(belt)], [px(x) + 1.5, py(belt * 0.7)], [px(x) - 1, py(0.46)]]);
  if (shape !== BUS) shape.doors.slice(1).forEach(x => { // Griffe
    map.fillStyle = 'rgb(0 0 0 / .5)';
    map.fillRect(px(x) + 8, py(belt - 0.12), 21, 5.5);
    map.fillStyle = '#d5dae0';
    map.fillRect(px(x) + 9, py(belt - 0.12), 19, 2.6);
  });
  if (shape !== BUS) { // Tankdeckel
    const [x, y] = [px(-shape.length * 0.4), py(belt - 0.16)];
    seam(Array.from({ length: 13 }, (_, i) => [x + Math.cos(i * 0.5236) * 7, y + Math.sin(i * 0.5236) * 8]));
  }
  for (const x of shape.wheels) { // Radhäuser mit Lippe
    ellipse(x, 0.45, 'rgb(255 255 255 / .2)');
    ellipse(x, 0.435, 'rgb(0 0 0 / .55)');
    ellipse(x, 0.41, '#08090b');
    ellipse(x, 0.43, SURFACE.rubber, surface);
  }
  map.restore();
  // Rückstrahler und Blinker vorn und hinten
  for (const [x, color] of [[shape.length / 2 - 0.16, '#ff9a3c'], [-shape.length / 2 + 0.05, '#c8242a']]) for (const ctx of [map, light]) {
    ctx.fillStyle = ctx === light ? '#3a1408' : color;
    ctx.fillRect(px(x), py(shape === BUS ? 0.95 : shape.profile[0][1] + 0.4), 10, 6);
  }
  for (const w of shape.windows) {
    polygon(w, surface);
    surface.fillStyle = SURFACE.glass;
    surface.fill();
    map.save();
    polygon(w);
    map.clip();
    const glass = map.createLinearGradient(0, py(shape.height), 0, py(belt));
    glass.addColorStop(0, '#a9c3d6');
    glass.addColorStop(0.35, '#4f6b84');
    glass.addColorStop(0.62, '#1f2d3c');
    glass.addColorStop(1, '#0f161f');
    map.fillStyle = glass;
    map.fillRect(0, 0, 512, 256);
    const left = px(Math.min(...w.map(p => p[0])));
    const wide = px(Math.max(...w.map(p => p[0]))) - left;
    const base = py(Math.min(...w.map(p => p[1])));
    map.fillStyle = 'rgb(6 8 12 / .65)'; // Kopfstütze und Lehne
    map.beginPath();
    map.roundRect(left + wide * 0.36, base - 27, 15, 13, 4);
    map.roundRect(left + wide * 0.36 - 3, base - 13, 21, 20, 5);
    map.fill();
    map.fillStyle = 'rgb(235 246 255 / .2)';
    map.beginPath();
    for (const [dx, y] of [[0.5, 0], [0.72, 0], [0.4, 256], [0.18, 256]]) map.lineTo(left + wide * dx, y);
    map.fill();
    map.restore();
    polygon(w);
    map.lineJoin = 'round';
    map.strokeStyle = '#0d0f13';
    map.lineWidth = 4;
    map.stroke();
    line(map, '#c2c8d0', 1.3, [[left - 2, base + 2.6], [left + wide + 2, base + 2.6]]); // Zierleiste
  }

  // Zweite Wagenseite: gleiches Bild, aber die Schrift läuft dort andersherum
  for (const ctx of [map, light, surface]) ctx.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height / 3, 0, 512, 512, 256);
  if (label) {
    map.font = `800 ${shape === SEDAN ? 21 : 32}px "Segoe UI", sans-serif`;
    map.textAlign = 'center';
    map.textBaseline = 'middle';
    map.fillStyle = band === 'checker' ? '#1b1b1f' : '#fff';
    const [x, y] = shape === VAN ? [-1, 0.95] : shape === BUS ? [-1.3, 0.94] : band === 'checker' ? [-0.6, 0.88] : [-0.2, 0.64];
    map.fillText(label, px(x), py(y));
    map.save();
    map.translate(px(x), py(y) + 512);
    map.scale(-1, 1);
    map.fillText(label, 0, 0);
    map.restore();
  }

  // ---------- Front und Heck ----------
  for (const name of ['front', 'back']) {
    const [x, y, w, h] = AREA[name];
    const isFront = name === 'front';
    map.fillStyle = paint;
    map.fillRect(x, y, w, h);
    flakes(AREA[name], 1500);
    const curve = map.createLinearGradient(0, y, 0, y + h);
    curve.addColorStop(0, 'rgb(255 255 255 / .25)');
    curve.addColorStop(0.35, 'rgb(255 255 255 / 0)');
    curve.addColorStop(1, 'rgb(0 0 0 / .4)');
    map.fillStyle = curve;
    map.fillRect(x, y, w, h);
    const tall = shape === BUS || (shape === VAN && !isFront);
    if (tall) {
      const deep = shape === BUS ? 58 : 44;
      const pane = map.createLinearGradient(0, y + 14, 0, y + 14 + deep);
      pane.addColorStop(0, '#8fabc0');
      pane.addColorStop(0.5, '#2b3e50');
      pane.addColorStop(1, '#111a24');
      map.fillStyle = pane;
      map.fillRect(x + 12, y + 14, w - 24, deep);
      surface.fillStyle = SURFACE.glass;
      surface.fillRect(x + 12, y + 14, w - 24, deep);
      map.strokeStyle = '#0c0e12';
      map.lineWidth = 3;
      map.strokeRect(x + 12, y + 14, w - 24, deep);
      line(map, '#0c0e12', 2.5, [[x + w / 2, y + 14], [x + w / 2, y + 14 + deep]]);
      if (shape === BUS && isFront) {
        map.fillStyle = '#0c0e12';
        map.fillRect(x + 18, y + 15, w - 36, 17);
        for (const ctx of [map, light]) { ctx.fillStyle = '#ffb347'; ctx.font = '800 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('5 UPTOWN', x + w / 2, y + 29); }
      }
    }
    map.fillStyle = '#191b20'; // Stoßfänger mit Lufteinlass
    map.fillRect(x, y + h - 24, w, 24);
    surface.fillStyle = SURFACE.rubber;
    surface.fillRect(x, y + h - 24, w, 24);
    line(map, 'rgb(255 255 255 / .25)', 1, [[x, y + h - 24], [x + w, y + h - 24]]);
    if (isFront) { // Kühlergrill mit Lamellen, Chromrahmen und Emblem
      const [gx, gy, gw, gh] = [x + 46, y + (tall ? 84 : 44), w - 92, tall ? 18 : 36];
      map.fillStyle = '#0a0b0e';
      map.fillRect(gx, gy, gw, gh);
      for (let i = 1; i < gh / 4; i++) line(map, i % 2 ? '#555c66' : '#2a2e35', 1.3, [[gx + 2, gy + i * 4], [gx + gw - 2, gy + i * 4]]);
      map.strokeStyle = '#d3d8de';
      map.lineWidth = 1.8;
      map.strokeRect(gx, gy, gw, gh);
      surface.fillStyle = SURFACE.chrome;
      surface.fillRect(gx - 1, gy - 1, gw + 2, gh + 2);
      map.fillStyle = '#e6eaee';
      map.beginPath();
      map.arc(x + w / 2, gy + gh * 0.36, 5.5, 0, 7);
      map.fill();
    } else { // Kofferraumfuge und Griffleiste
      if (!tall) seam([[x + 40, y + 12], [x + 36, y + h - 34], [x + w - 36, y + h - 34], [x + w - 40, y + 12]]);
      line(map, '#d3d8de', 2, [[x + w / 2 - 24, y + h - 44], [x + w / 2 + 24, y + h - 44]]);
      map.fillStyle = '#5d636c';
      for (const e of [22, w - 34]) map.fillRect(x + e, y + h - 9, 12, 5); // Auspuff
    }
    map.fillStyle = '#f4f2ea'; // Kennzeichen
    map.fillRect(x + w / 2 - 20, y + h - 36, 40, 15);
    map.strokeStyle = '#2a3f7a';
    map.lineWidth = 1.2;
    map.strokeRect(x + w / 2 - 19, y + h - 35, 38, 13);
    map.fillStyle = '#1b2a55';
    map.font = '800 9px sans-serif';
    map.textAlign = 'center';
    map.textBaseline = 'middle';
    map.fillText(`NY ${100 + Math.floor(random() * 900)}`, x + w / 2, y + h - 28);
    for (const s of [0, 1]) { // Leuchten: Gehäuse, Reflektor, Tagfahrlicht
      const [lw, lh] = [38, tall ? 16 : 25];
      const lx = s ? x + w - 6 - lw : x + 6;
      const ly = y + (tall ? 82 : 38);
      map.fillStyle = '#0e1014';
      map.beginPath();
      map.roundRect(lx, ly, lw, lh, 5);
      map.fill();
      surface.fillStyle = SURFACE.glass;
      surface.fillRect(lx, ly, lw, lh);
      for (const k of [0.3, 0.72]) {
        const [cx, cy, r] = [lx + lw * k, ly + lh * 0.45, lh * 0.3];
        for (const ctx of [map, light]) {
          const lamp = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          lamp.addColorStop(0, isFront ? '#ffffff' : '#ff6a5a');
          lamp.addColorStop(0.6, isFront ? '#ffe9bd' : '#d8231f');
          lamp.addColorStop(1, isFront ? '#7d7462' : '#4a0a0c');
          ctx.fillStyle = lamp;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, 7);
          ctx.fill();
        }
      }
      for (const ctx of [map, light]) {
        ctx.fillStyle = isFront ? '#fff6e0' : '#ff3a30';
        ctx.fillRect(lx + 4, ly + lh - 5, lw - 8, 2.4);
      }
    }
  }

  // ---------- Felge und Reifen ----------
  {
    const [x, y, w, h] = AREA.rim;
    const ring = (r, color, finish) => {
      for (const [ctx, c] of [[map, color], [surface, finish]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, 0, 7); ctx.fill(); }
    };
    fill(map, 'rim', '#141519');
    fill(surface, 'rim', SURFACE.rubber);
    ring(63, '#17181c', SURFACE.rubber);
    line(map, 'rgb(255 255 255 / .1)', 1.5, Array.from({ length: 41 }, (_, i) => [x + w / 2 + Math.cos(i * 0.157) * 53, y + h / 2 + Math.sin(i * 0.157) * 53]));
    ring(43, '#b9c0c9', SURFACE.chrome);
    ring(39, '#0c0d10', SURFACE.rubber);
    ring(27, '#4a4d55', SURFACE.chrome); // Bremsscheibe
    for (const ctx of [map, surface]) {
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      for (let i = 0; i < 5; i++) { // Doppelspeichen
        ctx.rotate(Math.PI * 0.4);
        for (const e of [-0.13, 0.13]) {
          ctx.save();
          ctx.rotate(e);
          ctx.fillStyle = ctx === map ? '#c6ccd4' : SURFACE.chrome;
          ctx.beginPath();
          for (const [a, b] of [[-3.4, -6], [3.4, -6], [2.2, -41], [-2.2, -41]]) ctx.lineTo(a, b);
          ctx.fill();
          if (ctx === map) { ctx.fillStyle = '#818994'; ctx.fillRect(0.8, -40, 1.4, 34); }
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ring(9, '#d9dee4', SURFACE.chrome);
    ring(4.5, '#30343b', SURFACE.rubber);
    const [u, v, a, b] = AREA.tire; // Lauffläche
    for (let i = 0; i < 32; i++) {
      line(map, '#08090b', 1.6, [[u, v + i * 4], [u + a * 0.45, v + i * 4 + 3]]);
      line(map, '#08090b', 1.6, [[u + a, v + i * 4], [u + a * 0.55, v + i * 4 + 3]]);
    }
    for (const e of [0.3, 0.7]) line(map, '#050608', 2.5, [[u + a * e, v], [u + a * e, v + b]]);
  }

  const texture = (ctx, color = true) => {
    const t = new THREE.CanvasTexture(ctx.canvas);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const rough = texture(surface, false);
  return new THREE.MeshStandardMaterial({
    map: texture(map), emissiveMap: texture(light), emissive: 0xffffff, emissiveIntensity: 0.9,
    roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1, alphaTest: 0.5, side: THREE.DoubleSide,
  });
}

function buildGeometry({ shape, sign }) {
  const position = [];
  const uv = [];
  const half = shape.width / 2;
  const belt = shape.belt ?? shape.profile[1][1] + 0.16;
  // Über der Fensterlinie neigen sich die Seiten nach innen, unten sind sie leicht eingezogen
  const lean = shape === BUS ? 0.03 : shape === VAN ? 0.1 : 0.3;
  const wide = y => half - Math.max(0, y - belt) * lean - Math.max(0, 0.42 - y) * 0.12;
  const triangle = (points, uvs) => { position.push(...points.flat()); uv.push(...uvs.flat()); };
  // Vier Ecken: unten links, unten rechts, oben rechts, oben links im Bildausschnitt
  const quad = (corners, name) => {
    const [x, y, w, h] = AREA[name];
    const inset = name === 'side' || name === 'side2' ? 0 : 6;
    const u = [x + inset, x + w - inset, x + w - inset, x + inset];
    const v = [y + h - inset, y + h - inset, y + inset, y + inset];
    for (const t of [[0, 1, 2], [0, 2, 3]]) triangle(t.map(i => corners[i]), t.map(i => [u[i] / SIZE, 1 - v[i] / TALL]));
  };
  const l = shape.length / 2;
  for (const s of [1, -1]) { // Seiten in drei Streifen, das Bild läuft durch
    const [, top, , tall] = AREA[s > 0 ? 'side' : 'side2'];
    const levels = [0, 0.42, belt, shape.height];
    for (let i = 1; i < levels.length; i++) {
      const [y0, y1] = [levels[i - 1], levels[i]];
      const corners = [[-l, y0], [l, y0], [l, y1], [-l, y1]];
      for (const t of [[0, 1, 2], [0, 2, 3]]) triangle(t.map(k => [corners[k][0], corners[k][1], s * wide(corners[k][1])]), t.map(k => [corners[k][0] / shape.length + 0.5, 1 - (top + tall * (1 - corners[k][1] / shape.height)) / TALL]));
    }
  }
  shape.profile.forEach(([x, y, name], i) => {
    const next = shape.profile[i + 1];
    if (!next) return;
    const [a, b] = [wide(y), wide(next[1])];
    if (name === 'back') quad([[next[0], next[1], -b], [next[0], next[1], b], [x, y, a], [x, y, -a]], name);
    else quad([[x, y, a], [x, y, -a], [next[0], next[1], -b], [next[0], next[1], b]], name === 'paint' && i === 1 && shape !== BUS ? 'hood' : name);
  });
  const block = (x, y0, y1, dx, dz, name, z = 0) => {
    const c = [[-dx, -dz], [dx, -dz], [dx, dz], [-dx, dz]].map(([a, b]) => [x + a, z + b]);
    for (let i = 0; i < 4; i++) {
      const [a, b] = [c[i], c[(i + 1) % 4]];
      quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], name);
    }
    quad(c.map(([a, b]) => [a, y1, b]), name);
  };
  // Runde Räder mit eigener Felge
  const STEPS = 14;
  const [rx, ry, rw, rh] = AREA.rim;
  for (const x of shape.wheels) for (const s of [1, -1]) {
    const [r, out, inner] = [0.375, s * (half - 0.005), s * (half - 0.27)];
    for (let i = 0; i < STEPS; i++) {
      const [a, b] = [i, i + 1].map(k => k / STEPS * Math.PI * 2);
      const at = (angle, z) => [x + Math.cos(angle) * r, 0.37 + Math.sin(angle) * r, z];
      const face = angle => [(rx + rw / 2 + Math.cos(angle) * 63) / SIZE, 1 - (ry + rh / 2 - Math.sin(angle) * 63) / TALL];
      triangle([[x, 0.37, out - s * 0.03], at(a, out), at(b, out)], [[(rx + rw / 2) / SIZE, 1 - (ry + rh / 2) / TALL], face(a), face(b)]);
      quad([at(a, inner), at(a, out), at(b, out), at(b, inner)], 'tire');
    }
  }
  block(0, 0.3, 0.42, l - 0.1, half - 0.3, 'under');
  if (shape !== BUS) for (const s of [1, -1]) block(shape.windows[0][0][0] - 0.12, belt + 0.02, belt + 0.17, 0.06, 0.09, 'trim', s * (half + 0.05)); // Außenspiegel
  if (sign) block(-0.2, 1.52, 1.72, 0.14, sign === '#4b7dff' ? 0.6 : 0.32, 'sign');
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Alle Wagen einer Bauart in einem Zug gezeichnet; bewegt werden sie in traffic.js
export function buildFleet(group, type, count) {
  const mesh = new THREE.InstancedMesh(buildGeometry(type), drawTextures(type), Math.max(1, count));
  mesh.count = count;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
