// suithud.js – Anzuganzeige am Bildrand: Rundinstrument, Kompass, Höhenskala und Systembild
// Alle Werte kommen aus dem Spiel, die Bildmitte bleibt frei
import { WEAK } from './combat.js';
import { drawLock } from './hud.js';
import { MACH, shownSpeed } from './player.js';

const AMBER = '#ffb45e';
const SHADE = 'rgb(20 24 48 / .62)';
const TURN = Math.PI * 2;
const font = (size, weight = 600) => `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;

export class SuitHud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.spin = 0;
  }

  resize(width, height, ratio) {
    Object.assign(this, { width, height });
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  clear() { this.ctx.clearRect(0, 0, this.width, this.height); }

  draw(s) {
    const { ctx, width: w, height: h } = this;
    this.clear();
    this.spin += s.dt * (0.15 + s.speed / 160);
    ctx.lineCap = 'butt';
    ctx.textBaseline = 'middle';
    if (s.lock) {
      ctx.save();
      ctx.shadowColor = 'rgb(20 16 40 / .95)';
      ctx.shadowBlur = 5;
      drawLock(ctx, s.lock, s.color);
      ctx.restore();
    }
    this.dial(s, 112, h - 112);
    this.readouts(s, 222, h - 84);
    if (w > 760) this.compass(s, w / 2, 24, Math.min(360, w - 580));
    if (h > 620) this.figure(s, w - 145, 212);
    if (h > 700) this.altitude(s, w - 34, 372, h - 142);
  }

  text(value, x, y, size, color, align = 'left', weight = 600) {
    const { ctx } = this;
    ctx.font = font(size, weight);
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  arc(x, y, r, from, to, width, color) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, r, from, to);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  // Tempo in der Mitte, Energie als Segmentring, außen ein Zahnkranz, der mit dem Tempo dreht
  dial(s, x, y) {
    const { ctx } = this;
    const low = s.energy < 25;
    ctx.beginPath();
    ctx.arc(x, y, 92, 0, TURN);
    ctx.fillStyle = SHADE;
    ctx.fill();
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TURN + (s.calm ? 0 : this.spin);
      const inner = i % 4 ? 86 : 82;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      ctx.lineTo(x + Math.cos(a) * 90, y + Math.sin(a) * 90);
      ctx.lineWidth = i % 4 ? 1 : 3;
      ctx.strokeStyle = s.color;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const start = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    for (let i = 0; i < 30; i++) {
      const a = start + i / 30 * sweep;
      this.arc(x, y, 72, a, a + sweep / 30 - 0.035, 11, i / 30 < s.energy / 100 ? (low ? AMBER : s.color) : 'rgb(255 255 255 / .16)');
    }
    this.arc(x, y, 60, start, start + sweep, 3, 'rgb(255 255 255 / .18)');
    this.arc(x, y, 60, start, start + sweep * Math.min(1, s.speed / s.topSpeed), 3, '#fff');
    this.text(Math.round(shownSpeed(s.speed) * 3.6), x, y - 6, 36, '#fff', 'center', 700);
    this.text('km/h', x, y + 20, 13, s.color, 'center');
    this.text(`${Math.round(s.energy)} %`, x, y + 64, 15, low ? AMBER : '#fff', 'center', 700);
  }

  readouts(s, x, y) {
    const { ctx } = this;
    const weak = s.down > 0 || s.integrity < WEAK;
    const rows = [
      ['Integrität', s.down > 0 ? `Neustart ${Math.ceil(s.down)} s` : `${Math.ceil(s.integrity)} %`, s.integrity / 100, weak],
      ['Mach', (shownSpeed(s.speed) / 343).toFixed(2), s.speed / MACH],
      ['Schub', `${Math.round(s.power * 100)} %`, s.power],
      ['Last', `${s.load.toFixed(1)} g`, s.load / 8],
    ];
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.moveTo(x - 23, y - 66);
    ctx.lineTo(x + 114, y - 66);
    ctx.lineTo(x + 128, y - 52);
    ctx.lineTo(x + 128, y + 64);
    ctx.lineTo(x - 24, y + 64);
    ctx.arc(112, this.height - 112, 95, 0.79, -0.41, true);
    ctx.closePath();
    ctx.fill();
    this.text('F.A.L.K.E.', x + 6, y - 49, 15, '#fff', 'left', 700); // Bordcomputer
    rows.forEach(([label, value, amount, alarm], i) => {
      const top = y + (i - 1) * 24;
      const left = x + [6, 6, 2, -6][i];
      this.text(label, left, top, 13, s.color);
      this.text(value, x + 116, top, 14, alarm ? AMBER : '#fff', 'right', 700);
      ctx.fillStyle = 'rgb(255 255 255 / .18)';
      ctx.fillRect(left, top + 10, x + 116 - left, 2);
      ctx.fillStyle = alarm ? AMBER : s.color;
      ctx.fillRect(left, top + 10, (x + 116 - left) * Math.min(1, Math.max(0, amount)), 2);
    });
  }

  // Norden liegt wie in Manhattan Richtung Uptown; das Dreieck zeigt zum nächsten Ring
  compass(s, x, y, width) {
    const { ctx } = this;
    const scale = width / (Math.PI * 0.9);
    const near = a => Math.atan2(Math.sin(a), Math.cos(a));
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.moveTo(x - width / 2 - 16, 0);
    ctx.lineTo(x + width / 2 + 16, 0);
    ctx.lineTo(x + width / 2 - 6, 44);
    ctx.lineTo(x - width / 2 + 6, 44);
    ctx.fill();
    const names = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    for (let i = 0; i < 48; i++) {
      const dx = near(i / 48 * TURN - s.bearing) * scale;
      if (Math.abs(dx) > width / 2 - 12) continue;
      ctx.globalAlpha = 1 - (Math.abs(dx) / (width / 2)) ** 2 * 0.8;
      if (i % 6 === 0) this.text(names[i / 6], x + dx, y - 6, i % 12 ? 12 : 16, i % 12 ? s.color : '#fff', 'center', 700);
      else { ctx.fillStyle = s.color; ctx.fillRect(x + dx - 0.5, y - 9, 1, 7); }
    }
    ctx.globalAlpha = 1;
    const ring = Math.max(-width / 2 + 14, Math.min(width / 2 - 14, near(s.ringBearing - s.bearing) * scale));
    ctx.beginPath();
    ctx.moveTo(x + ring, y + 5);
    ctx.lineTo(x + ring + 7, y + 16);
    ctx.lineTo(x + ring - 7, y + 16);
    ctx.fillStyle = '#d2ff4a';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 1, y + 5, 2, 11);
  }

  altitude(s, x, top, bottom) {
    const { ctx } = this;
    const middle = (top + bottom) / 2;
    const pixels = 1.7;
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.moveTo(x - 46, top + 12);
    ctx.lineTo(x - 34, top);
    ctx.lineTo(x + 14, top);
    ctx.lineTo(x + 14, bottom);
    ctx.lineTo(x - 46, bottom);
    ctx.fill();
    const half = (bottom - top) / 2 - 10;
    for (let m = Math.max(0, Math.ceil((s.altitude - half / pixels) / 10) * 10); m <= s.altitude + half / pixels; m += 10) {
      const y = middle + (s.altitude - m) * pixels;
      const big = m % 50 === 0;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = big ? 1 : 0.55;
      ctx.fillRect(x + 14 - (big ? 13 : 7), y - 0.5, big ? 13 : 7, big ? 2 : 1);
      if (big && Math.abs(y - middle) > 18) this.text(m, x - 5, y, 12, s.color, 'right');
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(x + 14, middle);
    ctx.lineTo(x + 5, middle - 13);
    ctx.lineTo(x - 60, middle - 13);
    ctx.lineTo(x - 60, middle + 13);
    ctx.lineTo(x + 5, middle + 13);
    ctx.fill();
    this.text(`${Math.round(s.altitude)} m`, x - 1, middle, 15, '#161a34', 'right', 700);
  }

  // Umriss des Anzugs von hinten; Beine werden im Überschall zur Raketenstufe
  figure(s, x, y) {
    const { ctx } = this;
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.moveTo(x - 125, y);
    ctx.lineTo(x + 125, y);
    ctx.lineTo(x + 125, y + 146);
    ctx.lineTo(x - 111, y + 146);
    ctx.lineTo(x - 125, y + 132);
    ctx.fill();
    ctx.save();
    ctx.translate(x - 62, y + 12);
    ctx.lineJoin = 'round';
    const shape = (points, active, mirrored = true) => {
      ctx.strokeStyle = active ? s.color : 'rgb(255 255 255 / .5)';
      ctx.fillStyle = active ? s.color : 'transparent';
      for (const side of mirrored ? [1, -1] : [1]) {
        ctx.beginPath();
        points.forEach(([px, py]) => ctx.lineTo(px * side, py));
        ctx.closePath();
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    };
    shape([[-6, 2], [6, 2], [8, 10], [5, 17], [-5, 17], [-8, 10]], !s.maskOpen, false);
    shape([[-15, 21], [15, 21], [11, 48], [-11, 48]], true, false);
    shape([[18, 21], [25, 25], [27, 60], [21, 60]], s.firing);
    if (s.fuse > 0.5) shape([[-13, 52], [13, 52], [12, 96], [7, 103], [14, 118], [-14, 118], [-7, 103], [-12, 96]], true, false);
    else shape([[1.5, 52], [12, 52], [10, 84], [9, 116], [2, 116]], s.boosting);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-4, 28, 8, 9);
    ctx.restore();
    this.text(s.suit, x + 4, y + 21, 18, '#fff', 'left', 700);
    const rows = [
      ['Maske', s.maskOpen ? 'offen' : 'zu'],
      ['Antrieb', s.hyper ? 'Rakete' : s.boosting ? 'Schub' : s.flying ? 'Flug' : 'bereit'],
      ['Überschall', !s.canHyper ? 'fehlt' : s.hyper ? 'aktiv' : s.energy < 25 ? 'lädt' : 'bereit'],
      ['Drohnen', s.kills],
    ];
    rows.forEach(([label, value], i) => {
      this.text(label, x + 4, y + 48 + i * 24, 12.5, s.color);
      this.text(value, x + 115, y + 48 + i * 24, 13, value === 'lädt' ? AMBER : '#fff', 'right', 700);
    });
  }
}
