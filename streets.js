// streets.js – zeichnet das Straßenbild der Insel: Fahrbahnen, Markierungen, Gehwege, Flicken, Gullys und Park
import * as THREE from 'three';
import { BROADWAY, DOWNTOWN, PARK, downtownToWorld, drawPark, inland, traceIsland } from './city.js';

const AREA = { x: -800, z: -230, w: 1620, d: 460 };
const AVENUE = 52;
const BLOCK = 42;
const FIRST = -400;
const SUBURB = 560;

// Zwei Bilder: Farben (fein) und Bodenarten (grob), siehe groundMaterial in surfaces.js
export function drawStreets(plan) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [paint, kinds] = [4, 2].map(scale => {
    const canvas = document.createElement('canvas');
    canvas.width = AREA.w * scale;
    canvas.height = AREA.d * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.translate(-AREA.x, -AREA.z);
    return ctx;
  });
  // Gleiche Form in beide Bilder
  const both = (color, kind, draw) => {
    for (const [ctx, tint] of [[paint, color], [kinds, kind]]) {
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = tint;
      draw(ctx);
      ctx.restore();
    }
  };
  const TAR = ['#46464c', '#000'];
  const PAVED = ['#9b958c', '#f00'];
  const LAWN = ['#53663f', '#0f0'];
  traceIsland(paint, 5);
  paint.clip();
  both(...TAR, ctx => ctx.fillRect(AREA.x, AREA.z, AREA.w, AREA.d));

  const white = () => { paint.fillStyle = `rgb(226 222 210 / ${0.45 + random() * 0.4})`; };
  const inPark = (x, z) => x > PARK.x0 - 4 && x < PARK.x1 + 4 && z > PARK.z0 - 1 && z < PARK.z1 + 1;

  // Ausgebesserte Stellen, Ölspuren und Risse
  for (let i = 0; i < 1500; i++) {
    const x = AREA.x + random() * AREA.w;
    const lane = Math.round(random() * 6 - 3) * AVENUE;
    const z = random() < 0.6 ? lane + (random() - 0.5) * 14 : AREA.z + random() * AREA.d;
    paint.fillStyle = random() < 0.6 ? `rgb(20 20 26 / ${0.12 + random() * 0.25})` : `rgb(150 146 142 / ${0.08 + random() * 0.14})`;
    paint.fillRect(x, z, 1 + random() * 6, 0.8 + random() * 2.2);
  }
  paint.lineWidth = 0.16;
  for (let i = 0; i < 700; i++) {
    let x = AREA.x + random() * AREA.w;
    let z = Math.round(random() * 6 - 3) * AVENUE + (random() - 0.5) * 14;
    paint.strokeStyle = `rgb(14 14 18 / ${0.35 + random() * 0.35})`;
    paint.beginPath();
    paint.moveTo(x, z);
    for (let n = 0; n < 6; n++) paint.lineTo(x += (random() - 0.35) * 3, z += (random() - 0.5) * 1.6);
    paint.stroke();
  }
  // Dunkle Fahrspuren, wo die Autos rollen
  paint.fillStyle = 'rgb(18 18 24 / .2)';
  for (let k = -3; k <= 3; k++) for (const side of [-4, 4]) for (const wheel of [-0.85, 0.85]) paint.fillRect(FIRST, k * AVENUE + side + wheel - 0.3, 1180, 0.6);

  // Avenues: gelbe Mittellinie, Parkstreifen, Zebrastreifen und Haltelinien je Kreuzung
  for (let k = -3; k <= 3; k++) {
    const z = k * AVENUE;
    for (let x = FIRST; x < 780; x += BLOCK) {
      if (inland(x, z) < 14 || inPark(x, z)) continue;
      paint.fillStyle = '#d2a93f';
      paint.fillRect(x + 8.6, z - 0.16, BLOCK - 17.2, 0.32);
      white();
      for (const side of [-6.1, 6.1]) for (let n = 0; n < 5; n++) paint.fillRect(x + 9 + n * 5.4, z + side - 0.07, 2.6, 0.14);
      white();
      paint.fillRect(x - 8.5, z + 0.5, 0.5, 6.4);
      paint.fillRect(x + 8, z - 6.9, 0.5, 6.4);
      for (const side of [-7.3, 4.9]) for (let n = -6; n <= 6; n++) { white(); paint.fillRect(x + side, z + n * 1.12 - 0.28, 2.4, 0.56); }
      for (const side of [-10.4, 8]) for (let n = -3; n <= 3; n++) { white(); paint.fillRect(x + n * 1.12 - 0.28, z + side, 0.56, 2.4); }
      // Gullydeckel
      for (const [mx, mz] of [[x + 14 + random() * 14, z + 2.2], [x + random() * 2, z + 20 + random() * 10]]) {
        paint.fillStyle = '#26262b';
        paint.beginPath();
        paint.arc(mx, mz, 0.5, 0, 7);
        paint.fill();
        paint.strokeStyle = 'rgb(130 126 122 / .6)';
        paint.stroke();
      }
    }
  }
  // Altstadt: gedrehtes Raster mit gestrichelter Mitte
  const { pitch, angle } = DOWNTOWN;
  for (let i = -9; i <= 8; i++) {
    for (let j = -8; j <= 7; j++) {
      const [x, z] = downtownToWorld((i + 0.5) * pitch, (j + 0.5) * pitch);
      if (x > FIRST - 14 || inland(x, z) < 12) continue;
      paint.save();
      paint.translate(x, z);
      paint.rotate(-angle);
      for (let turn = 0; turn < 4; turn++) {
        for (let n = -3; n <= 3; n++) { white(); paint.fillRect(4.5, n * 1.05 - 0.27, 2.2, 0.54); }
        if (turn < 2) { white(); for (let d = 9; d < 32; d += 5) paint.fillRect(d, -0.09, 2.6, 0.18); }
        paint.rotate(Math.PI / 2);
      }
      paint.restore();
    }
  }

  // Gehwege mit hellem Bordstein, im Norden Vorgärten
  for (const b of plan.blocks) {
    const place = ctx => { ctx.translate(b.x, b.z); ctx.rotate(-b.angle); };
    const w = b.w + 3;
    const d = b.d + 3;
    both(...PAVED, ctx => { place(ctx); ctx.beginPath(); ctx.roundRect(-w / 2, -d / 2, w, d, 1.6); ctx.fill(); });
    paint.save();
    place(paint);
    paint.strokeStyle = '#c4beb3';
    paint.lineWidth = 0.32;
    paint.beginPath();
    paint.roundRect(-w / 2 + 0.16, -d / 2 + 0.16, w - 0.32, d - 0.32, 1.5);
    paint.stroke();
    paint.strokeStyle = 'rgb(16 16 20 / .5)'; // Rinnstein
    paint.beginPath();
    paint.roundRect(-w / 2 - 0.2, -d / 2 - 0.2, w + 0.4, d + 0.4, 1.8);
    paint.stroke();
    paint.restore();
    if (b.x <= SUBURB) continue;
    both(...LAWN, ctx => { place(ctx); ctx.fillRect(-w / 2 + 1.9, -d / 2 + 1.9, w - 3.8, d - 3.8); });
    both('#a29a8c', '#f00', ctx => { // Wege zur Haustür
      place(ctx);
      for (const side of [-1, 1]) for (const v of [-11.5, 0, 11.5]) ctx.fillRect(side > 0 ? 11 : -w / 2, v - 0.6, w / 2 - 11, 1.2);
    });
  }

  // Broadway schneidet schräg durch das Raster
  both(...TAR, ctx => {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 13;
    ctx.beginPath();
    BROADWAY.forEach(([x, z]) => ctx.lineTo(x, z));
    ctx.stroke();
  });
  paint.strokeStyle = '#d2a93f';
  paint.lineWidth = 0.36;
  paint.beginPath();
  BROADWAY.forEach(([x, z]) => paint.lineTo(x, z));
  paint.stroke();

  // Uferpromenade: Plattenweg mit Grünstreifen
  both(...PAVED, ctx => { traceIsland(ctx, 5); ctx.lineWidth = 13; ctx.stroke(); });
  both(...LAWN, ctx => { traceIsland(ctx, 8.2); ctx.lineWidth = 2.6; ctx.stroke(); });

  // Park; Wege sind Kies, also halb Pflaster, halb Rasen
  drawPark(paint, { grass: '#4c613a', path: '#b3a180', lake: '#3a5f6b' });
  drawPark(kinds, { grass: '#0f0', path: '#7f7f00', lake: '#00f' });
  for (const [x, z, spin] of [[338, -78, 0.4], [225, -26, 2.2], [452, -80, 0.9]]) { // Ballfelder
    paint.save();
    paint.translate(x, z);
    paint.rotate(spin);
    paint.fillStyle = '#9d835c';
    paint.beginPath();
    paint.moveTo(0, 0);
    paint.arc(0, 0, 9, 0, Math.PI / 2);
    paint.fill();
    paint.fillStyle = '#4c613a';
    paint.fillRect(1.4, 1.4, 4.4, 4.4);
    paint.restore();
  }
  const [map, sorts] = [paint, kinds].map(ctx => {
    const texture = new THREE.CanvasTexture(ctx.canvas);
    texture.anisotropy = 16;
    return texture;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, kinds: sorts, area: AREA };
}
