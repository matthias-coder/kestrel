// hud.js – Anzeige im Helm: Horizont, Tempo, Höhe, Zielerfassung, Warnungen
import { WEAK } from './combat.js';

const RAD = Math.PI / 180;
const AMBER = '#ffb45e';

// Vier Winkel ziehen sich um das Ziel zusammen und drehen sich ein
export function drawLock(ctx, { x, y, amount, distance }, color) {
  const done = amount >= 1;
  const size = 24 + (1 - amount) * 46;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = ctx.fillStyle = done ? AMBER : color;
  ctx.lineWidth = done ? 3 : 1.5;
  ctx.save();
  ctx.rotate(Math.PI / 4 + (1 - amount) * 1.2);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(size, size - 13);
    ctx.lineTo(size, size);
    ctx.lineTo(size - 13, size);
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = '700 14px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${done ? 'Ziel erfasst' : 'Erfasse'} ${Math.round(distance)} m`, 0, size * 1.45 + 14);
  ctx.restore();
}

export class HelmetHud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  resize(width, height, ratio) {
    this.width = width;
    this.height = height;
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  clear() { this.ctx.clearRect(0, 0, this.width, this.height); }

  draw(s) {
    const { ctx, width: w, height: h } = this;
    this.clear();
    ctx.shadowBlur = 0;
    this.frame(w, h);
    ctx.strokeStyle = ctx.fillStyle = s.color;
    ctx.shadowColor = 'rgb(20 16 40 / .95)'; // dunkle Kontur, lesbar vor hellem Himmel
    ctx.shadowBlur = 5;
    ctx.lineWidth = 2;
    ctx.textBaseline = 'middle';
    this.horizon(s, w, h);
    this.tape(w * 0.5 - Math.min(300, w * 0.3), h / 2, s.speed, 20, 'km/h', -1);
    this.tape(w * 0.5 + Math.min(300, w * 0.3), h / 2, s.altitude, 10, 'm', 1);
    this.reticle(w / 2, h / 2);
    if (s.lock) drawLock(ctx, s.lock, s.color);
    this.status(s, w, h);
    s.warnings.forEach((text, i) => this.warning(text, w / 2, h * 0.24 + i * 38, s.time));
  }

  // Dunkler Helmrand: oben Brauenkante, unten Schnabel
  frame(w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgb(16 19 30 / .93)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(w * 0.03, h * 0.2);
    ctx.lineTo(w * 0.05, h * 0.74);
    ctx.lineTo(w * 0.2, h * 0.93);
    ctx.lineTo(w * 0.44, h * 0.965);
    ctx.lineTo(w * 0.5, h * 0.92);
    ctx.lineTo(w * 0.56, h * 0.965);
    ctx.lineTo(w * 0.8, h * 0.93);
    ctx.lineTo(w * 0.95, h * 0.74);
    ctx.lineTo(w * 0.97, h * 0.2);
    ctx.lineTo(w * 0.8, h * 0.045);
    ctx.lineTo(w * 0.5, h * 0.075);
    ctx.lineTo(w * 0.2, h * 0.045);
    ctx.closePath();
    ctx.fill('evenodd');
  }

  horizon({ pitch, roll, fov }, w, h) {
    const { ctx } = this;
    const focal = h / 2 / Math.tan(fov * RAD / 2);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(roll);
    ctx.font = '600 12px "Segoe UI", sans-serif';
    for (let angle = -80; angle <= 80; angle += 10) {
      const delta = angle * RAD - pitch;
      if (Math.abs(delta) > 0.42) continue;
      const y = -Math.tan(delta) * focal;
      const outer = angle === 0 ? 190 : 105;
      ctx.globalAlpha = angle === 0 ? 0.9 : 0.5;
      ctx.setLineDash(angle < 0 ? [7, 6] : []);
      ctx.beginPath();
      for (const s of [-1, 1]) { ctx.moveTo(s * 55, y); ctx.lineTo(s * outer, y); }
      ctx.stroke();
      if (angle) {
        ctx.textAlign = 'left';
        ctx.fillText(Math.abs(angle), outer + 6, y);
      }
    }
    ctx.restore();
  }

  // Laufende Skala; side -1 = links, 1 = rechts
  tape(x, y, value, stepSize, unit, side) {
    const { ctx } = this;
    const span = 110;
    const pixels = 34 / stepSize;
    ctx.save();
    ctx.textAlign = side < 0 ? 'right' : 'left';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    const first = Math.ceil((value - span / pixels) / stepSize) * stepSize;
    for (let mark = first; mark <= value + span / pixels; mark += stepSize) {
      const dy = (value - mark) * pixels;
      if (mark < 0 || Math.abs(dy) < 20) continue;
      ctx.globalAlpha = 0.75 * (1 - Math.abs(dy) / (span + 12));
      ctx.beginPath();
      ctx.moveTo(x, y + dy);
      ctx.lineTo(x + side * 10, y + dy);
      ctx.stroke();
      ctx.fillText(mark, x + side * 16, y + dy);
    }
    ctx.globalAlpha = 1;
    ctx.font = '700 26px "Segoe UI", sans-serif';
    ctx.fillText(Math.round(value), x + side * 16, y);
    const width = ctx.measureText(Math.round(value)).width;
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(unit, x + side * (22 + width), y + 4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * 10, y - 6);
    ctx.lineTo(x + side * 10, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  reticle(x, y) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x - 20, y); ctx.lineTo(x - 7, y);
    ctx.moveTo(x + 7, y); ctx.lineTo(x + 20, y);
    ctx.moveTo(x, y + 7); ctx.lineTo(x, y + 16);
    ctx.stroke();
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }

  status(s, w, h) {
    const { ctx } = this;
    ctx.save();
    ctx.font = '600 15px "Segoe UI", sans-serif';
    const y = h * 0.83;
    const left = w * 0.5 - Math.min(230, w * 0.24);
    const right = w * 0.5 + Math.min(230, w * 0.24);
    ctx.textAlign = 'left';
    ctx.fillText(`Anzug ${s.suit}   Level ${s.level}`, left, y);
    ctx.textAlign = 'right';
    ctx.fillText(`Ring ${s.ring}   Zeit ${s.lap}   Drohnen ${s.kills}`, right, y);
    // Energie und Integrität als Segmentleisten
    const count = 30;
    const gap = (right - left) / count;
    ctx.font = '600 12px "Segoe UI", sans-serif';
    [['Energie', s.energy, s.energy < 25], ['Integrität', s.integrity, s.integrity < WEAK]].forEach(([label, amount, low], row) => {
      const top = y + 15 + row * 14;
      ctx.fillStyle = low ? AMBER : s.color;
      ctx.globalAlpha = 1;
      ctx.fillText(label, left - 10, top + 4);
      for (let i = 0; i < count; i++) {
        ctx.globalAlpha = i / count < amount / 100 ? 0.95 : 0.2;
        ctx.fillRect(left + i * gap, top, gap - 3, 7);
      }
    });
    ctx.restore();
  }

  warning(text, x, y, time) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = 0.75 + Math.sin(time * 9) * 0.25;
    ctx.font = '800 20px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const width = ctx.measureText(text).width + 32;
    ctx.fillStyle = AMBER;
    ctx.fillRect(x - width / 2, y - 16, width, 32);
    ctx.fillStyle = '#1c1320';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }
}
