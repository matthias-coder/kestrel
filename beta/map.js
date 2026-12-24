// map.js – Minimap am Bildrand und große, zoombare Karte
import { DRONES } from './combat.js';
import { CARRIER, carrierOutline, carrierTurbines } from './carrier.js';
import { BOUNDS, BROADWAY, DISTRICTS, LIBERTY, PLACES, WATERS, brooklynShore, drawPark, traceIsland } from './city.js';
import { coastRoads, coastShore } from './kueste.js';
import { TOWER } from './tower.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
const [NORTH, SOUTH] = [BOUNDS.west - 160, BOUNDS.z + 160]; // Rand der Karte oben und unten
const HOMES = [{ name: 'Die Spindel', x: TOWER.x, z: TOWER.z }];
const MINI_RANGE = 190; // Meter von der Mitte bis zum seitlichen Rand

export class CityMap {
  constructor(mini, dialog, { world, player, onClose }) {
    Object.assign(this, { mini, dialog, world, player, onClose, open: false, crew: () => [], quest: () => null });
    this.big = dialog.querySelector('canvas');
    this.view = { x: 0, z: 0, scale: 1 };

    // Grundkarte einmal vorzeichnen, die Minimap schneidet daraus nur ihren Ausschnitt
    this.sheet = document.createElement('canvas');
    this.sheetScale = 1.6;
    this.sheet.width = (BOUNDS.x + 220) * 2 * this.sheetScale;
    this.sheet.height = (SOUTH - NORTH) * this.sheetScale;
    const ctx = this.sheet.getContext('2d');
    ctx.translate(this.sheet.width / 2, -NORTH * this.sheetScale);
    ctx.scale(this.sheetScale, this.sheetScale);
    this.drawGround(ctx);

    dialog.querySelector('[data-map=in]').addEventListener('click', () => this.zoom(1.4));
    dialog.querySelector('[data-map=out]').addEventListener('click', () => this.zoom(1 / 1.4));
    dialog.querySelector('[data-map=me]').addEventListener('click', () => this.focus());
    dialog.querySelector('[data-map=close]').addEventListener('click', () => this.close());
    this.big.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * 0.0014), e.offsetX, e.offsetY);
    }, { passive: false });
    this.big.addEventListener('pointerdown', e => this.big.setPointerCapture(e.pointerId));
    this.big.addEventListener('pointermove', e => {
      if (!this.big.hasPointerCapture(e.pointerId)) return;
      this.view.x -= e.movementX / this.view.scale;
      this.view.z -= e.movementY / this.view.scale;
      this.drawBig();
    });
    addEventListener('resize', () => { if (this.open) this.fit(); });
  }

  // ---------- Zeichnen ----------

  drawGround(ctx) {
    const w = BOUNDS.x + 220;
    ctx.fillStyle = '#1d3b57';
    ctx.fillRect(-w, NORTH, w * 2, SOUTH - NORTH);
    for (const [shore, edge, color] of [[brooklynShore, SOUTH, '#343b5c'], [coastShore, NORTH, '#75684d']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-w, edge);
      for (let x = -w; x <= w; x += 10) ctx.lineTo(x, shore(x));
      ctx.lineTo(w, edge);
      ctx.fill();
    }
    // Küstenstraße und Zufahrt zur Villa
    ctx.strokeStyle = '#c9bd9c';
    coastRoads().forEach((road, i) => {
      ctx.lineWidth = i ? 5 : 9;
      ctx.beginPath();
      road.forEach(([x, z], k) => (k ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(LIBERTY.x, LIBERTY.z, LIBERTY.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#4c7a5c';
    ctx.fill();
    // Straßen sind die helle Fläche zwischen den Blöcken
    traceIsland(ctx);
    ctx.fillStyle = '#7f88ab';
    ctx.fill();
    ctx.strokeStyle = '#5f9a72';
    ctx.lineWidth = 6;
    ctx.stroke();
    const box = (b, color, grow = 0) => {
      ctx.save();
      ctx.translate(b.x, b.z);
      ctx.rotate(-b.angle);
      ctx.fillStyle = color;
      ctx.fillRect(-b.w / 2 - grow, -b.d / 2 - grow, b.w + grow * 2, b.d + grow * 2);
      ctx.restore();
    };
    const { blocks, buildings } = this.world.city.plan;
    for (const b of blocks) box(b, '#2c3352', 1.5);
    ctx.beginPath();
    BROADWAY.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.strokeStyle = '#9aa3c4';
    ctx.lineWidth = 11;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Je höher das Haus, desto heller
    for (const b of buildings) box(b, `hsl(228 24% ${30 + Math.min(1, b.y1 / 130) * 42}%)`, -0.4);
    // Fliegender Flugzeugträger über dem Hudson
    ctx.fillStyle = '#59627a';
    ctx.strokeStyle = '#dfe6f2';
    ctx.lineWidth = 3;
    for (const [x, z] of carrierTurbines()) {
      ctx.beginPath();
      ctx.arc(x, z, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    carrierOutline().forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.closePath();
    ctx.fillStyle = '#8f9ab3';
    ctx.fill();
    ctx.stroke();
    drawPark(ctx, { grass: '#4c7a5c', path: '#a9b98a', lake: '#2d5f7d' });
    ctx.strokeStyle = '#c3bba9';
    ctx.lineWidth = 9;
    ctx.beginPath();
    for (const [x, a, b] of [[-560, 135, 378], [-400, 180, 372]]) { ctx.moveTo(x, a); ctx.lineTo(x, b); }
    ctx.stroke();
  }

  // Alles, was sich bewegt. at(x, z) liefert Bildschirmpunkte
  drawLive(ctx, at, size) {
    const { world, player } = this;
    const dot = (x, z, r, color) => {
      const p = at(x, z);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    for (const d of world.drones) if (d.respawn <= 0) dot(d.group.position.x, d.group.position.z, size * 0.55, DRONES[d.kind].color);
    for (const h of HOMES) {
      const p = at(h.x, h.z);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd59a';
      ctx.fillRect(-size * 0.6, -size * 0.6, size * 1.2, size * 1.2);
      ctx.restore();
    }
    const ring = world.targetRing.position;
    const r = at(ring.x, ring.z, true);
    ctx.beginPath();
    ctx.arc(r.x, r.y, size, 0, Math.PI * 2);
    ctx.strokeStyle = '#1c2140';
    ctx.lineWidth = size * 0.85;
    ctx.stroke();
    ctx.strokeStyle = '#4fb4ff';
    ctx.lineWidth = size * 0.45;
    ctx.stroke();
    const quest = this.quest();
    if (quest) {
      const p = at(quest.target.x, quest.target.z, true);
      const from = at(player.position.x, player.position.z);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(p.x, p.y);
      ctx.setLineDash([size * 0.8, size * 0.8]);
      ctx.strokeStyle = quest.color;
      ctx.lineWidth = size * 0.3;
      ctx.stroke();
      ctx.setLineDash([]);
      this.pin(ctx, p, quest, size * 1.9);
    }
    for (const mate of this.crew()) {
      const p = at(mate.position.x, mate.position.z, true);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = mate.color;
      ctx.strokeStyle = '#1c2140';
      ctx.lineWidth = size * 0.4;
      ctx.stroke();
      ctx.fill();
      if (size < 8) continue; // Namen nur auf der großen Karte
      ctx.font = `700 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeText(mate.name, p.x, p.y - 18);
      ctx.fillStyle = mate.color;
      ctx.fillText(mate.name, p.x, p.y - 18);
    }
    // Eigene Position mit Blickrichtung
    const me = at(player.position.x, player.position.z);
    ctx.save();
    ctx.translate(me.x, me.y);
    ctx.rotate(-player.heading);
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.7);
    ctx.lineTo(size * 1.15, size * 1.25);
    ctx.lineTo(0, size * 0.55);
    ctx.lineTo(-size * 1.15, size * 1.25);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1c2140';
    ctx.lineWidth = size * 0.4;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  // Farbiges Schild mit dem Zeichen des Einsatzes
  pin(ctx, p, { color, icon }, r) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.55);
    ctx.lineTo(-r * 0.55, -r);
    ctx.lineTo(r, -r);
    ctx.lineTo(r, r * 0.55);
    ctx.lineTo(r * 0.55, r);
    ctx.lineTo(-r, r);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#12162c';
    ctx.lineWidth = r * 0.36;
    ctx.stroke();
    ctx.fill();
    ctx.scale(r / 16, r / 16);
    ctx.translate(-12, -12);
    ctx.fillStyle = '#12162c';
    ctx.fill(new Path2D(icon), 'evenodd');
    ctx.restore();
  }

  // Kartenausschnitt für die Einsatzzentrale: Ort in der Mitte, dazu die eigene Richtung
  drawSpot(canvas, offer) {
    const { ctx, w, h } = this.prepare(canvas);
    if (!w) return;
    const { from, to } = offer.plan;
    const k = this.sheetScale;
    const mid = to ? { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 } : from;
    const scale = to ? Math.min(1.5, (w - 110) / Math.max(1, Math.abs(from.x - to.x)), (h - 110) / Math.max(1, Math.abs(from.z - to.z))) : 1.5;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale / k, scale / k);
    ctx.drawImage(this.sheet, -this.sheet.width / 2 - mid.x * k, (NORTH - mid.z) * k);
    ctx.restore();
    const at = p => ({ x: w / 2 + (p.x - mid.x) * scale, y: h / 2 + (p.z - mid.z) * scale });
    const a = at(from);
    if (to) {
      const b = at(to);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = offer.color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#12162c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.strokeStyle = offer.color;
    ctx.lineWidth = 2;
    for (const r of [34, 52]) {
      ctx.globalAlpha = r === 34 ? 0.8 : 0.35;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.pin(ctx, a, offer, 17);
  }

  prepare(canvas) {
    const ratio = Math.min(devicePixelRatio, 2);
    const { clientWidth: w, clientHeight: h } = canvas;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#1d3b57';
    ctx.fillRect(0, 0, w, h);
    return { ctx, w, h };
  }

  drawMini() {
    const { ctx, w, h } = this.prepare(this.mini);
    if (!w) return;
    const { x, z } = this.player.position;
    const scale = w / (MINI_RANGE * 2);
    const k = this.sheetScale;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale / k, scale / k);
    ctx.drawImage(this.sheet, -this.sheet.width / 2 - x * k, (NORTH - z) * k);
    ctx.restore();
    this.drawLive(ctx, (px, pz, hold) => {
      let dx = (px - x) * scale;
      let dy = (pz - z) * scale;
      if (hold) { // nächster Ring bleibt am Rand sichtbar
        const over = Math.max(Math.abs(dx) / (w / 2 - 12), Math.abs(dy) / (h / 2 - 12), 1);
        dx /= over;
        dy /= over;
      }
      return { x: w / 2 + dx, y: h / 2 + dy };
    }, 6);
  }

  drawBig() {
    const { ctx, w, h } = this.prepare(this.big);
    const { view } = this;
    view.x = Math.max(-BOUNDS.x, Math.min(BOUNDS.x, view.x));
    view.z = Math.max(BOUNDS.west, Math.min(BOUNDS.z, view.z));
    const at = (x, z) => ({ x: w / 2 + (x - view.x) * view.scale, y: h / 2 + (z - view.z) * view.scale });
    ctx.save();
    ctx.translate(w / 2 - view.x * view.scale, h / 2 - view.z * view.scale);
    ctx.scale(view.scale, view.scale);
    this.drawGround(ctx);
    // Verlauf des Ringkurses
    ctx.beginPath();
    this.world.rings.forEach(({ position: p }, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.closePath();
    ctx.setLineDash([7 / view.scale, 7 / view.scale]);
    ctx.strokeStyle = 'rgb(79 180 255 / .6)';
    ctx.lineWidth = 2 / view.scale;
    ctx.stroke();
    ctx.restore();

    const text = (label, x, z, size, color, dy = 0, weight = 700) => {
      const p = at(x, z);
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgb(18 22 44 / .9)';
      ctx.lineWidth = 4;
      ctx.strokeText(label, p.x, p.y + dy);
      ctx.fillStyle = color;
      ctx.fillText(label, p.x, p.y + dy);
    };
    for (const [name, x, z] of WATERS) text(name, x, z, 17, '#9cc7e6', 0, 600);
    for (const [name, x, z] of DISTRICTS) text(name, x, z, 14, '#f4efe4');
    const close = view.scale > 1.15; // Namen der Orte erst, wenn genug Platz ist
    for (const p of PLACES) {
      const c = at(p.x, p.z);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc27a';
      ctx.strokeStyle = '#12162c';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
      if (close || Math.abs(p.z) > 200) text(p.name, p.x, p.z, 13, '#ffd9a6', 16, 600);
    }
    text(`Flugzeugträger ${CARRIER.name}`, CARRIER.x, CARRIER.z, 13, '#e6edf8', 0, 600);
    this.drawLive(ctx, at, 8);
    const quest = this.quest();
    if (quest) text(quest.title, quest.target.x, quest.target.z, 15, quest.color, -28);
    for (const home of HOMES) text(home.name, home.x, home.z, 14, '#ffd59a', 20);
  }

  // ---------- Bedienung ----------

  toggle() {
    if (this.open) this.close();
    else this.show();
  }

  show() {
    this.open = true;
    this.dialog.hidden = false;
    this.fit();
    this.dialog.querySelector('[data-map=close]').focus();
  }

  close() {
    this.open = false;
    this.dialog.hidden = true;
    this.onClose();
  }

  fit() {
    const { clientWidth: w, clientHeight: h } = this.big;
    this.minimum = Math.min(w / (BOUNDS.x * 2), h / ((BOUNDS.z - BOUNDS.west) * 0.9));
    this.view = { x: 0, z: (BOUNDS.z + BOUNDS.west) / 2, scale: this.minimum };
    this.drawBig();
  }

  focus() {
    const { x, z } = this.player.position;
    this.view = { x, z, scale: Math.max(this.view.scale, 1.8) };
    this.drawBig();
  }

  // Punkt unter dem Mauszeiger bleibt beim Zoomen an seinem Platz
  zoom(factor, px = this.big.clientWidth / 2, py = this.big.clientHeight / 2) {
    const { view } = this;
    const dx = px - this.big.clientWidth / 2;
    const dy = py - this.big.clientHeight / 2;
    const next = Math.max(this.minimum, Math.min(6, view.scale * factor));
    view.x += dx / view.scale - dx / next;
    view.z += dy / view.scale - dy / next;
    view.scale = next;
    this.drawBig();
  }
}
