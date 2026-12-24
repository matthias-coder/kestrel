// combat.js – Regeln für Schaden: Anzug-Integrität und Drohnenarten. Ohne Three.js und Browser, damit sie einzeln testbar sind

const FULL = 100;
const SHOT = 6.25;     // so viel kostet ein Schuss: 15 hält man ohne Skills aus, der 16. tötet
const REST = 6;        // Sekunden ohne Treffer, dann erholt sich der Anzug
const REGROW = 8;      // pro Sekunde
const WEAK = 0.35;     // Anteil, unter dem die Anzeige warnt

// Bei 0 stirbt der Spieler (siehe die in main.js). Höchstwert und Erholung wachsen mit dem Skilltree
export class Armor {
  constructor() {
    this.max = FULL;
    this.regrow = REGROW;
    this.pause = REST;
    this.reset();
  }

  // Neuer Höchstwert: was dazukommt, ist sofort gefüllt
  tune({ armor = 0, regrow = 1, rest = 1 }) {
    const max = FULL + armor;
    this.value = Math.min(max, this.value + Math.max(0, max - this.max));
    this.max = max;
    this.regrow = REGROW * regrow;
    this.pause = REST * rest;
    this.rest = Math.min(this.rest, this.pause);
  }

  get weak() { return this.value < this.max * WEAK; }

  reset() {
    this.value = this.max;
    this.rest = 0;
  }

  hit(amount = SHOT) {
    this.rest = this.pause;
    this.value = Math.max(0, this.value - amount);
  }

  heal(amount) { this.value = Math.min(this.max, this.value + amount); }

  update(dt) {
    if (this.rest > 0) this.rest = Math.max(0, this.rest - dt);
    else this.heal(this.regrow * dt);
  }
}

// ---------- Drohnen ----------

// Schaden der Fähigkeiten, beim Strahl pro Sekunde; Pulse machen 1, mit Schweren Pulsen 2
export const DAMAGE = { missile: 2, nova: 4, chain: 3, meteor: 5, buddy: 1, counter: 2, beam: 25, finisher: 60 }; // Stadtdrohnen zerstört ein Finisher immer

// sight = ab hier greift sie an, gap = Abstand, den sie hält, reload = Sekunden zwischen Schüssen, fan = Schüsse je Salve
export const DRONES = {
  scout: { name: 'Späher', hp: 1, xp: 10, color: '#ff7ad9', radius: 3.5, sight: 0 },
  hunter: { name: 'Jäger', hp: 3, xp: 25, color: '#ffab3d', radius: 3.5, sight: 90, speed: 46, gap: 32, reload: 2.5, fan: 1 },
  breaker: { name: 'Brecher', hp: 8, xp: 60, color: '#ff4f45', radius: 4.5, sight: 90, speed: 20, gap: 45, reload: 4, fan: 3 },
};

// Verteilt über die zehn Plätze, damit sie nicht alle in einer Ecke warten
export function droneKinds(level) {
  const hunters = level >= 12 ? [1, 4, 6, 8] : level >= 5 ? [1, 4, 8] : [];
  const breakers = level >= 12 ? [2, 7] : [];
  return Array.from({ length: 10 }, (_, i) => (hunters.includes(i) ? 'hunter' : breakers.includes(i) ? 'breaker' : 'scout'));
}
