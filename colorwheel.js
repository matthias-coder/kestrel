// colorwheel.js – Farbrad: Winkel = Farbton, Abstand zur Mitte = Sättigung, Regler = Helligkeit

export const toHex = value => `#${value.toString(16).padStart(6, '0')}`;

export function toHsv(value) {
  const r = (value >> 16) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  let h = 0;
  if (d) h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
}

export function fromHsv({ h, s, v }) {
  const channel = n => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return (channel(5) << 16) | (channel(3) << 8) | channel(1);
}

export class ColorWheel {
  // onInput(value, done): done ist false, solange noch gezogen wird
  constructor({ label, value, minimum = 0, onInput }) {
    this.minimum = minimum; // kleinste Helligkeit, damit Licht sichtbar bleibt
    this.onInput = onInput;
    this.node = document.createElement('div');
    this.node.className = 'wheel-box';
    this.node.innerHTML = `
      <div class="wheel" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="360"><div class="shade"></div><div class="knob"></div></div>
      <label class="level">Helligkeit<input type="range" max="100"></label>
      <label class="code">Farbcode<input type="text" maxlength="7" spellcheck="false" autocomplete="off"></label>`;
    this.wheel = this.node.querySelector('.wheel');
    this.shade = this.node.querySelector('.shade');
    this.knob = this.node.querySelector('.knob');
    this.level = this.node.querySelector('[type=range]');
    this.code = this.node.querySelector('[type=text]');
    this.wheel.setAttribute('aria-label', `${label}: Farbton und Sättigung`);
    this.level.min = minimum * 100;

    this.wheel.addEventListener('pointerdown', e => {
      this.wheel.setPointerCapture(e.pointerId);
      this.drag(e);
    });
    this.wheel.addEventListener('pointermove', e => { if (this.wheel.hasPointerCapture(e.pointerId)) this.drag(e); });
    this.wheel.addEventListener('pointerup', () => this.changed(true));
    this.wheel.addEventListener('keydown', e => {
      const move = { ArrowRight: [4, 0], ArrowLeft: [-4, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] }[e.key];
      if (!move) return;
      e.preventDefault();
      this.hsv.h = (this.hsv.h + move[0] + 360) % 360;
      this.hsv.s = Math.min(1, Math.max(0, this.hsv.s + move[1]));
      this.changed(true);
    });
    this.level.addEventListener('input', () => { this.hsv.v = this.level.value / 100; this.changed(false); });
    this.level.addEventListener('change', () => this.changed(true));
    this.code.addEventListener('change', () => {
      const match = /^#?([0-9a-f]{6})$/i.exec(this.code.value.trim());
      if (match) this.hsv = toHsv(parseInt(match[1], 16));
      this.changed(!!match);
    });
    this.hsv = toHsv(value);
    this.paint();
  }

  drag(e) {
    const box = this.wheel.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width * 2 - 1;
    const y = (e.clientY - box.top) / box.height * 2 - 1;
    this.hsv.h = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    this.hsv.s = Math.min(1, Math.hypot(x, y));
    this.changed(false);
  }

  changed(done) {
    this.hsv.v = Math.max(this.minimum, this.hsv.v);
    this.paint();
    this.onInput(fromHsv(this.hsv), done);
  }

  paint() {
    const { h, s, v } = this.hsv;
    const color = toHex(fromHsv(this.hsv));
    const angle = h * Math.PI / 180;
    this.knob.style.left = `${50 + Math.sin(angle) * s * 50}%`;
    this.knob.style.top = `${50 - Math.cos(angle) * s * 50}%`;
    this.knob.style.background = color;
    this.shade.style.opacity = 1 - v;
    this.level.value = v * 100;
    this.level.style.setProperty('--full', toHex(fromHsv({ h, s, v: 1 })));
    this.code.value = color;
    this.wheel.setAttribute('aria-valuenow', Math.round(h));
    this.wheel.setAttribute('aria-valuetext', color);
  }
}
