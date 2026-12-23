// combat.js – Regeln für Schaden: Anzug-Integrität und Drohnenarten. Ohne Three.js und Browser, damit sie einzeln testbar sind

const FULL = 100;
const SHOT = 12;       // so viel kostet ein Schuss
const REST = 6;        // Sekunden ohne Treffer, dann erholt sich der Anzug
const REGROW = 8;      // pro Sekunde
const DOWN_TIME = 4;
const RESTART = 50;
const GUARD_TIME = 3;  // Schonzeit nach dem Wiederanlauf

export const WEAK = 35; // darunter warnt die Anzeige

export class Armor {
  constructor() { this.reset(); }

  reset() {
    this.value = FULL;
    this.down = 0;   // restliche Sekunden Ausfall
    this.guard = 0;
    this.rest = 0;
  }

  get safe() { return this.down > 0 || this.guard > 0; }

  // Rückgabe: null = wirkungslos, 'hit' oder 'down' = Anzug fällt gerade aus
  hit(amount = SHOT) {
    if (this.safe) return null;
    this.value = Math.max(0, this.value - amount);
    this.rest = REST;
    if (this.value > 0) return 'hit';
    this.down = DOWN_TIME;
    return 'down';
  }

  heal(amount) { if (!this.down) this.value = Math.min(FULL, this.value + amount); }

  // Rückgabe: true, wenn der Anzug gerade wieder anläuft
  update(dt) {
    if (this.down > 0) {
      if ((this.down = Math.max(0, this.down - dt)) > 0) return false;
      this.value = RESTART;
      this.guard = GUARD_TIME;
      this.rest = REST;
      return true;
    }
    this.guard = Math.max(0, this.guard - dt);
    if (this.rest > 0) this.rest = Math.max(0, this.rest - dt);
    else this.heal(REGROW * dt);
    return false;
  }
}

// ---------- Drohnen ----------

// Schaden der Fähigkeiten; Pulse machen 1, mit Schweren Pulsen 2
export const DAMAGE = { missile: 2, nova: 4 };

// sight = ab hier greift sie an, gap = Abstand, den sie hält, reload = Sekunden zwischen Schüssen, fan = Schüsse je Salve
export const DRONES = {
  scout: { name: 'Späher', hp: 1, xp: 10, color: '#ff7ad9', radius: 3.5, sight: 0 },
  hunter: { name: 'Jäger', hp: 3, xp: 25, color: '#ffab3d', radius: 3.5, sight: 90, speed: 32, gap: 32, reload: 2.5, fan: 1 },
  breaker: { name: 'Brecher', hp: 8, xp: 60, color: '#ff4f45', radius: 4.5, sight: 90, speed: 13, gap: 45, reload: 4, fan: 3 },
};

// Verteilt über die zehn Plätze, damit sie nicht alle in einer Ecke warten
export function droneKinds(level) {
  const hunters = level >= 12 ? [1, 4, 6, 8] : level >= 5 ? [1, 4, 8] : [];
  const breakers = level >= 12 ? [2, 7] : [];
  return Array.from({ length: 10 }, (_, i) => (hunters.includes(i) ? 'hunter' : breakers.includes(i) ? 'breaker' : 'scout'));
}
