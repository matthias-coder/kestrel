// combat.js – Regeln für Schaden: Anzug-Integrität und Drohnenarten. Ohne Three.js und Browser, damit sie einzeln testbar sind

const FULL = 100;
const SHOT = 12;       // so viel kostet ein Schuss
const REST = 6;        // Sekunden ohne Treffer, dann erholt sich der Anzug
const REGROW = 8;      // pro Sekunde
export const WEAK = 35; // darunter warnt die Anzeige

// Fängt Treffer ab. Auch bei 0 läuft der Anzug weiter, dann geht es an die Energie (siehe Player.takeHit)
export class Armor {
  constructor() { this.reset(); }

  reset() {
    this.value = FULL;
    this.rest = 0;
  }

  // Rückgabe: false, wenn nichts mehr da war, um den Treffer abzufangen
  hit(amount = SHOT) {
    this.rest = REST;
    if (this.value === 0) return false;
    this.value = Math.max(0, this.value - amount);
    return true;
  }

  heal(amount) { this.value = Math.min(FULL, this.value + amount); }

  update(dt) {
    if (this.rest > 0) this.rest = Math.max(0, this.rest - dt);
    else this.heal(REGROW * dt);
  }
}

// ---------- Drohnen ----------

// Schaden der Fähigkeiten, beim Strahl pro Sekunde; Pulse machen 1, mit Schweren Pulsen 2
export const DAMAGE = { missile: 2, nova: 4, chain: 3, meteor: 5, buddy: 1, counter: 2, beam: 25 };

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
