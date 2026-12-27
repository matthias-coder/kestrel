// sentrywerte.js – Werte von Sentry und Void: Tempo, Schaden, Abklingzeiten. Ohne Three.js, damit sie einzeln testbar sind.
// Beide hängen weder am Skilltree noch an den Umbauten der Anzüge. Void ist in allem stärker

const speeds = k => ({
  walkSpeed: 24 * k, flySpeed: 78 * k, boostSpeed: 170 * k, climbSpeed: 46 * k, accel: 5 * k, landSpeed: 40,
  boostDrain: 0, hyperDrain: 0, recharge: 100, launchSpeed: 46 * k, sonicSpeed: 110, hyperSpeed: 340 * k,
  shotCost: 0, shotCooldown: 0.1 / k, shotSpeed: 300 * k, shotSize: 2.4 * k, shotReach: 4.6 * k, shotDamage: 5 * k, rollTime: 0.42, rollKick: 40 * k,
});

export const FORMS = {
  gold: {
    name: 'Sentry', glow: 0xffc85a, edge: 0xff7a1a, hover: 'erhaben',
    integrity: 1500, hit: 0.6, regen: 90,     // hit = so viel kostet ein Treffer, ein Anzug verliert 6,25
    fist: { damage: 14, reach: 17, wait: 0.24, fling: 60 },
    tuning: speeds(1),
    powers: [
      { id: 'ansturm', name: 'Ansturm', wait: 4, damage: 18, radius: 30, speed: 210, time: 0.85 },
      { id: 'doppel', name: 'Lichtdoppel', wait: 9, damage: 20, burst: 24, radius: 14, time: 4 }, // damage je Schlag, burst beim Zerspringen
      { id: 'speere', name: 'Himmelsspeere', wait: 8, damage: 22, burst: 26, blast: 15, radius: 48, range: 130, gap: 0.13, pin: 1.6, time: 3 },
    ],
    ult: { id: 'supernova', name: 'Supernova', wait: 24, damage: 400, radius: 170 },
  },
  void: {
    name: 'Void', glow: 0x8f6bff, edge: 0x2a0f66, hover: 'lauernd',
    integrity: 2500, hit: 0.25, regen: 160,
    grip: { damage: 46, reach: 240, wait: 0.34, time: 0.62, radius: 9, heal: 50 }, // Linksklick: Tentakel ziehen das Ziel in den Boden
    aura: { radius: 60, damage: 3, pace: 0.25 }, // Passiv: Schaden pro Sekunde, Resttempo der Gegner
    tuning: speeds(1.25),
    powers: [
      { id: 'ranken', name: 'Schatten-Ranken', wait: 3.6, damage: 24, radius: 95, time: 4.5, choke: 5 }, // choke = Schaden pro Sekunde in der Fessel
      { id: 'nebel', name: 'Dunkler Nebel', wait: 1.6, damage: 30, radius: 32, range: 120, behind: 220 },
      { id: 'entzug', name: 'Energie-Entzug', wait: 6.5, damage: 110, time: 3, heal: 420, range: 130, targets: 4 },
    ],
    ult: { id: 'nacht', name: 'Ewige Nacht', wait: 22, damage: 60, burst: 420, radius: 210, time: 10, haste: 1.6 }, // burst beim Hereinbrechen, danach damage pro Sekunde
  },
};
export const OTHER = { gold: 'void', void: 'gold' };
export const TURN_WAIT = 2.5; // Formwechsel

// Abklingzeiten je Form getrennt; alle laufen immer weiter, auch die der Form, die gerade ruht
export class Cooldowns {
  constructor() { this.reset(); }

  reset() { this.left = {}; }

  start(id, wait) { this.left[id] = { now: wait, full: wait }; }

  update(dt) { for (const c of Object.values(this.left)) c.now = Math.max(0, c.now - dt); }

  seconds(id) { return this.left[id]?.now ?? 0; }

  free(id) { return this.seconds(id) <= 0; }

  // 0 = gerade benutzt, 1 = bereit
  share(id) { const c = this.left[id]; return c && c.full > 0 ? 1 - c.now / c.full : 1; }
}

// Punkt auf der Strecke von from nach to nah genug an p? Alle als { x, y, z }
export function nearLine(p, from, to, reach) {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const long = dx * dx + dy * dy + dz * dz;
  const k = long ? Math.min(1, Math.max(0, ((p.x - from.x) * dx + (p.y - from.y) * dy + (p.z - from.z) * dz) / long)) : 0;
  return Math.hypot(p.x - from.x - dx * k, p.y - from.y - dy * k, p.z - from.z - dz * k) <= reach;
}
