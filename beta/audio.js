// audio.js – alle Klänge entstehen live im Browser, ohne Audiodateien

const VOLUME = 0.55;

export class Sound {
  constructor() {
    this.muted = false;
    this.volume = 0.7; // Reglerstellung 0..1
  }

  // Quadratisch, weil das Ohr so gleichmäßige Schritte hört; 70 % ist die Grundlautstärke
  get level() { return this.muted ? 0 : VOLUME * 2 * this.volume ** 2; }

  setVolume(value) {
    this.volume = Math.min(1, Math.max(0, value));
    this.muted = false;
    this.fade();
  }

  fade() { if (this.ctx) this.master.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.03); }

  // Erst nach einem Klick aufrufen, vorher erlaubt der Browser keinen Ton
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = this.level;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.roar = this.loop('lowpass', 300, 0.8);
    this.wind = this.loop('bandpass', 700, 0.6);
    this.hum = ctx.createOscillator();
    this.hum.type = 'sawtooth';
    this.hum.frequency.value = 60;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 220;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.hum.connect(soften).connect(this.humGain).connect(this.master);
    this.hum.start();
    // Flugklang von Sentry und Void: Atem und drei reine Töne
    this.breath = this.loop('bandpass', 900, 0.7);
    this.choir = [0, 1, 2].map(() => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.master);
      osc.start();
      return { osc, gain };
    });
  }

  loop(type, frequency, q) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return { filter, gain };
  }

  toggle() {
    this.muted = !this.muted;
    if (!this.muted && !this.volume) this.volume = 0.7; // sonst bliebe es beim Einschalten still
    this.fade();
    return this.muted;
  }

  // Dauerklang folgt Schubkraft und Tempo
  // voice: 'gold' klingt nach leisem Licht, 'void' nach tiefem Raunen, sonst brummt das Triebwerk
  update(power, speed, voice = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (param, value) => param.setTargetAtTime(value, t, 0.07);
    const drive = Math.min(1, Math.max(Math.min(power, 1.5) / 1.5, speed / 160));
    const rush = Math.min(1, speed / 90);
    const low = voice === 'void';
    set(this.breath.gain.gain, voice ? (0.012 + rush * 0.075) * (low ? 0.9 : 1) : 0);
    set(this.breath.filter.frequency, low ? 170 + speed * 1.6 : 900 + speed * 7);
    this.choir.forEach(({ osc, gain }, i) => {
      set(osc.frequency, (low ? [41, 43.5, 62] : [196, 294.5, 392])[i] * (1 + drive * (low ? 0.25 : 0.12)));
      set(gain.gain, voice ? drive * (low ? [0.045, 0.04, 0.015] : [0.02, 0.014, 0.008])[i] : 0);
    });
    if (voice) {
      for (const gain of [this.roar.gain.gain, this.humGain.gain]) set(gain, 0);
      set(this.wind.gain.gain, Math.min(1, speed / 110) ** 2 * 0.13);
      set(this.wind.filter.frequency, 300 + speed * 7);
      return;
    }
    set(this.roar.gain.gain, Math.min(power, 2.5) * 0.2);
    set(this.roar.filter.frequency, 220 + power * 420);
    set(this.humGain.gain, Math.min(power, 2) * 0.06);
    set(this.hum.frequency, 52 + power * 34);
    set(this.wind.gain.gain, Math.min(1, speed / 80) ** 2 * 0.4);
    set(this.wind.filter.frequency, 350 + speed * 16);
  }

  // Ton, dessen Höhe gleitet
  sweep(type, from, to, length, volume, delay = 0) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(this.envelope(t, length, volume));
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  // Rauschstoß, dessen Filter gleitet
  hiss(type, from, to, length, volume, delay = 0) {
    const t = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(this.envelope(t, length, volume));
    source.start(t, Math.random());
    source.stop(t + length + 0.05);
  }

  envelope(t, length, volume) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(this.bus ?? this.master);
    return gain;
  }

  // Klang eines Mitspielers, volume 0..1 je nach Entfernung
  playAt(type, volume, strength = 1) {
    if (!this.ctx || volume < 0.03) return;
    this.bus = this.ctx.createGain();
    this.bus.gain.value = volume;
    this.bus.connect(this.master);
    this.play(type, strength);
    this.bus = null;
  }

  play(type, strength = 1) {
    if (!this.ctx) return;
    switch (type) {
      case 'clamp':
        this.hiss('highpass', 3200, 1500, 0.05, 0.3);
        this.sweep('triangle', 240 + Math.random() * 160, 90, 0.09, 0.4);
        break;
      case 'visor':
        this.hiss('bandpass', 700, 2600, 0.3, 0.4);
        this.sweep('sine', 220, 880, 0.45, 0.25, 0.15);
        this.sweep('sine', 330, 1320, 0.45, 0.15, 0.2);
        break;
      case 'servo':
        this.sweep('sawtooth', 150, 330, 0.34, 0.05);
        this.sweep('sine', 520, 880, 0.34, 0.06);
        this.hiss('bandpass', 900, 2200, 0.3, 0.08);
        break;
      case 'nano':
        this.sweep('sine', 90, 760, 2.4, 0.3);
        for (let i = 0; i < 26; i++) this.sweep('triangle', 1400 + Math.random() * 2600, 900, 0.06, 0.07, i * 0.09);
        break;
      case 'nanoBack':
        this.sweep('sine', 760, 80, 1.1, 0.3);
        for (let i = 0; i < 14; i++) this.sweep('triangle', 3400 - i * 170, 700, 0.06, 0.07, i * 0.07);
        break;
      case 'mask':
        this.hiss('bandpass', 1800, 700, 0.14, 0.35);
        this.sweep('triangle', 300, 140, 0.1, 0.3, 0.1);
        break;
      case 'lift':
        this.sweep('sine', 48, 96, 3.2, 0.5);
        this.sweep('sine', 96, 46, 3.4, 0.5, 3.2);
        this.hiss('lowpass', 260, 700, 3.2, 0.25);
        this.hiss('lowpass', 700, 200, 3.4, 0.25, 3.2);
        break;
      case 'swarm':
        for (let i = 0; i < 5; i++) this.sweep('triangle', 420 + i * 90, 1500, 0.22, 0.16, i * 0.05);
        break;
      case 'nova':
        this.sweep('sine', 420, 30, 0.9, 1.1);
        this.sweep('sawtooth', 1200, 60, 0.45, 0.16);
        this.hiss('lowpass', 4200, 90, 1.1, 0.8);
        for (let i = 0; i < 6; i++) this.hiss('highpass', 5200, 2400, 0.04, 0.22, 0.05 + Math.random() * 0.4);
        break;
      case 'zap':
        for (let i = 0; i < 9; i++) this.hiss('bandpass', 2600 + Math.random() * 3600, 900, 0.05, 0.5, i * 0.035 + Math.random() * 0.02);
        this.sweep('sawtooth', 1900, 90, 0.32, 0.2);
        this.sweep('square', 95, 70, 0.4, 0.14);
        break;
      case 'warp':
        this.sweep('sine', 1500, 120, 0.2, 0.3);
        this.sweep('sine', 120, 1900, 0.28, 0.3, 0.14);
        this.hiss('bandpass', 5000, 600, 0.35, 0.35);
        break;
      case 'dash':
        this.sweep('sawtooth', 160, 900, 0.18, 0.16);
        this.hiss('bandpass', 900, 5200, 0.3, 0.5);
        break;
      case 'magnet':
        this.sweep('sine', 70, 180, 0.8, 0.5);
        this.sweep('triangle', 140, 420, 0.8, 0.14);
        this.sweep('triangle', 143, 431, 0.8, 0.14);
        break;
      case 'slow':
        this.sweep('sine', 500, 70, 0.8, 0.5);
        break;
      case 'lock':
        this.sweep('square', 1400, 1410, 0.05, 0.08);
        this.sweep('square', 1400, 1410, 0.08, 0.08, 0.09);
        break;
      case 'warn':
        this.sweep('square', 620, 600, 0.12, 0.09);
        break;
      case 'charge':
        this.sweep('sawtooth', 90, 620, 0.16, 0.14);
        break;
      case 'launch':
        this.sweep('sine', 130, 26, 1.1, 1.3);
        this.hiss('lowpass', 3800, 70, 1.3, 1.0);
        this.hiss('highpass', 1800, 900, 0.09, 0.6);
        break;
      case 'sonic':
        this.hiss('highpass', 900, 300, 0.08, 0.9);
        this.sweep('sine', 170, 30, 0.7, 1.0);
        this.sweep('sine', 140, 28, 0.7, 0.8, 0.09);
        this.hiss('lowpass', 2600, 120, 0.9, 0.7);
        break;
      case 'rocket':
        for (let i = 0; i < 5; i++) this.sweep('triangle', 200 + i * 70, 80, 0.09, 0.35, i * 0.12);
        this.sweep('sawtooth', 60, 420, 0.9, 0.18);
        this.hiss('lowpass', 200, 3600, 0.95, 0.5);
        break;
      case 'rocketOff':
        this.sweep('sawtooth', 380, 55, 0.7, 0.16);
        this.hiss('lowpass', 2600, 160, 0.8, 0.4);
        break;
      case 'mach':
        this.hiss('highpass', 700, 200, 0.12, 1);
        this.sweep('sine', 190, 22, 1.3, 1.3);
        this.sweep('sine', 150, 20, 1.3, 1.1, 0.12);
        this.hiss('lowpass', 3400, 60, 1.6, 1);
        break;
      case 'crash':
      case 'hero':
        this.sweep('sine', 120, 22, 0.9, 1.3);
        this.hiss('lowpass', 2600, 70, 1, 0.9);
        this.hiss('highpass', 2200, 700, 0.12, 0.6);
        for (let i = 0; i < 7; i++) this.hiss('bandpass', 1500 - i * 130, 300, 0.07, 0.25, 0.15 + Math.random() * 0.6); // Brocken
        break;
      case 'land':
        this.sweep('sine', 95, 30, 0.35, 0.25 + strength * 0.9);
        this.hiss('lowpass', 1300, 120, 0.35, 0.12 + strength * 0.5);
        break;
      case 'roll':
        this.hiss('bandpass', 400, 1900, 0.4, 0.5);
        break;
      case 'shot':
        this.sweep('square', 1250, 210, 0.13, 0.09);
        break;
      case 'impact':
        this.sweep('sine', 210, 48, 0.16, 0.6 * strength);
        this.hiss('bandpass', 3200, 420, 0.17, 0.5 * strength);
        this.hiss('highpass', 5200, 2600, 0.05, 0.25 * strength);
        break;
      case 'bump':
        this.sweep('sine', 130, 42, 0.2, 0.7 * strength);
        this.hiss('bandpass', 1700, 500, 0.22, 0.55 * strength);
        this.sweep('square', 620, 240, 0.09, 0.07 * strength, 0.02);
        break;
      // Sentry und Void
      case 'unlock':
        this.sweep('sine', 60, 900, 0.5, 0.5);
        this.sweep('sine', 190, 24, 1.6, 1.4, 0.32);
        this.hiss('lowpass', 5200, 70, 1.8, 1, 0.3);
        for (const [i, f] of [392, 494, 587, 784].entries()) this.sweep('triangle', f, f * 1.01, 1.6, 0.16, 0.36 + i * 0.05);
        break;
      case 'doubles':
        for (const [i, f] of [523, 587, 659, 784, 880, 1047].entries()) this.sweep('triangle', f, f * 1.5, 0.4, 0.13, i * 0.045);
        this.hiss('highpass', 2400, 7000, 0.6, 0.18);
        this.sweep('sine', 160, 60, 0.5, 0.5);
        break;
      case 'spearfall':
        for (const [i, f] of [1175, 988, 784].entries()) this.sweep('sine', f, f * 0.99, 1.4, 0.14, i * 0.09);
        this.hiss('bandpass', 5200, 700, 1, 0.2);
        break;
      case 'spear':
        this.sweep('triangle', 1900, 500, 0.16, 0.22);
        this.sweep('sine', 150, 48, 0.22, 0.5);
        this.hiss('highpass', 5200, 1800, 0.14, 0.22);
        break;
      case 'grip':
        this.hiss('lowpass', 260, 900, 0.28, 0.5);
        this.sweep('sine', 58, 120, 0.3, 0.55);
        break;
      case 'swallow':
        this.sweep('sine', 130, 30, 0.4, 0.75);
        this.hiss('lowpass', 1100, 90, 0.4, 0.5);
        break;
      case 'formBack':
        this.sweep('sine', 900, 120, 0.7, 0.35);
        this.hiss('bandpass', 3200, 400, 0.7, 0.3);
        break;
      case 'chargeUp':
        this.sweep('sawtooth', 70, 880, 0.3, 0.14);
        this.sweep('sine', 140, 1500, 0.32, 0.24);
        break;
      case 'gather':
        this.sweep('sine', 60, 720, 1.2, 0.6);
        this.sweep('sawtooth', 90, 1100, 1.2, 0.1);
        this.hiss('bandpass', 400, 6000, 1.2, 0.45);
        break;
      case 'cataclysm':
        this.sweep('sine', 160, 18, 2.6, 1.6);
        this.sweep('sine', 90, 20, 3, 1.2, 0.15);
        this.hiss('highpass', 1600, 300, 0.2, 1);
        this.hiss('lowpass', 5200, 50, 3, 1.1);
        for (let i = 0; i < 10; i++) this.hiss('bandpass', 1400 - i * 90, 200, 0.12, 0.3, 0.3 + Math.random() * 1.6);
        break;
      case 'toGold':
        this.sweep('sine', 110, 1300, 0.85, 0.45);
        for (const [i, f] of [523, 659, 784, 1047].entries()) this.sweep('triangle', f, f * 1.01, 1.1, 0.14, 0.8 + i * 0.04);
        this.hiss('highpass', 1200, 7000, 0.85, 0.25);
        this.sweep('sine', 180, 26, 1, 1.1, 0.86);
        break;
      case 'toVoid':
        this.sweep('sawtooth', 220, 34, 1.1, 0.22);
        this.sweep('sine', 96, 26, 1.7, 1);
        this.sweep('sine', 101, 27, 1.7, 0.8);
        this.hiss('bandpass', 2600, 160, 1.1, 0.5);
        this.sweep('sine', 150, 20, 1.2, 1.2, 0.86);
        break;
      case 'roots':
        this.sweep('sine', 70, 30, 1.1, 1.1);
        for (let i = 0; i < 9; i++) this.hiss('bandpass', 900 - i * 60, 160, 0.16, 0.5, i * 0.06);
        this.sweep('sawtooth', 58, 88, 0.9, 0.16);
        break;
      case 'mist':
        this.hiss('bandpass', 5200, 260, 0.35, 0.7);
        this.sweep('sine', 420, 50, 0.3, 0.5);
        this.hiss('lowpass', 300, 1800, 0.25, 0.5, 0.06);
        break;
      case 'drain':
        for (let i = 0; i < 12; i++) this.sweep('sine', 130 + (i % 3) * 22, 52, 0.26, 0.42, i * 0.24);
        this.sweep('sawtooth', 46, 72, 2.9, 0.1);
        this.hiss('bandpass', 500, 1700, 2.9, 0.22);
        break;
      case 'voidCall':
        this.sweep('sine', 34, 92, 1.3, 1.1);
        this.sweep('sawtooth', 51, 140, 1.3, 0.14);
        this.hiss('bandpass', 160, 2600, 1.3, 0.5);
        break;
      case 'dawn':
        this.sweep('sine', 90, 420, 1.2, 0.3);
        this.hiss('highpass', 900, 5200, 1.1, 0.16);
        break;
      case 'honk':
        for (const [f, d] of [[392, 0], [494, 0], [392, 0.26], [494, 0.26]]) this.sweep('sawtooth', f, f * 0.99, 0.19, 0.07, d);
        break;
      case 'hit':
        this.hiss('bandpass', 2400, 240, 0.4, 0.6);
        break;
      case 'cheer':
        [523, 659, 784, 1047].forEach((f, i) => this.sweep('triangle', f, f * 1.003, i === 3 ? 0.7 : 0.18, 0.26, i * 0.1));
        break;
      case 'fail':
        this.sweep('triangle', 392, 370, 0.25, 0.25);
        this.sweep('triangle', 294, 208, 0.6, 0.25, 0.2);
        break;
      case 'meow':
        this.sweep('sawtooth', 520, 880, 0.16, 0.05);
        this.sweep('sawtooth', 880, 430, 0.42, 0.05, 0.14);
        break;
      case 'bark':
        for (const d of [0, 0.22]) { this.sweep('sawtooth', 420, 170, 0.11, 0.14, d); this.hiss('bandpass', 900, 400, 0.09, 0.2, d); }
        break;
      case 'ring':
        this.sweep('triangle', 660, 665, 0.25, 0.22);
        this.sweep('triangle', 990, 995, 0.4, 0.22, 0.09);
        break;
    }
  }
}
