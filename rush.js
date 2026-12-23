// rush.js – Tempostreifen am Bildrand, die bei hoher Geschwindigkeit nach außen schießen
const { min, max, cos, sin, random, PI } = Math;
const INNER = 0.66; // näher zur Mitte kommt kein Streifen

export class SpeedLines {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lines = Array.from({ length: 120 }, () => this.spawn({}, random()));
    this.strength = 0;
  }

  spawn(line, start = 0) {
    return Object.assign(line, { angle: random() * PI * 2, at: INNER + start * 0.8, pace: 0.7 + random() * 0.9, width: 0.6 + random() * 1.6 });
  }

  resize(width, height, ratio) {
    Object.assign(this, { width, height });
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // strength 0..1
  update(dt, strength) {
    const { ctx, width: w, height: h } = this;
    if (strength <= 0.01 && this.strength <= 0.01) return;
    this.strength = strength;
    ctx.clearRect(0, 0, w, h);
    if (strength <= 0.01) return;
    ctx.fillStyle = '#fff';
    const visible = this.lines.length * min(1, 0.25 + strength * 0.75);
    for (let i = 0; i < visible; i++) {
      const line = this.lines[i];
      line.at += dt * line.pace * (0.8 + strength * 2.6);
      if (line.at > 1.5) this.spawn(line);
      const length = 0.07 + strength * 0.3 * line.pace;
      const tail = max(INNER, line.at - length);
      if (line.at <= tail) continue;
      // Ellipse statt Kreis, damit die Mitte auch im Breitbild frei bleibt
      const dx = cos(line.angle) * w * 0.5;
      const dy = sin(line.angle) * h * 0.5;
      const size = Math.hypot(dx, dy);
      const nx = -dy / size * line.width * (1 + strength);
      const ny = dx / size * line.width * (1 + strength);
      const [x0, y0, x1, y1] = [w / 2 + dx * tail, h / 2 + dy * tail, w / 2 + dx * line.at, h / 2 + dy * line.at];
      ctx.globalAlpha = min(1, (line.at - INNER) * 4) * (0.2 + strength * 0.5);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1 + nx, y1 + ny);
      ctx.lineTo(x1 - nx, y1 - ny);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
