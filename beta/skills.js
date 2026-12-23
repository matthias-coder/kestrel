// skills.js – Regeln für Erfahrung, Level und Skilltree. Ohne Three.js und Browser, damit sie einzeln testbar sind

export const ABILITIES = {
  dash: { name: 'Sprungschub', note: 'Schießt dich im Flug schlagartig in Blickrichtung', cost: 20, cooldown: 4 },
  swarm: { name: 'Suchpulse', note: 'Pulse jagen die nächsten Gegner von selbst, jeder macht 2 Schaden', cost: 30, cooldown: 7 },
  nova: { name: 'Stoßwelle', note: 'Druckwelle: trifft jeden Gegner im Umkreis mit 4 Schaden', cost: 40, cooldown: 9 },
  slow: { name: 'Zeitlupe', note: 'Verlangsamt alles für 3 Sekunden, die Rundenzeit läuft weiter', cost: 25, cooldown: 10 },
  core: { name: 'Kernladung', note: '5 Sekunden lang voller Schub ohne Verbrauch', cost: 0, cooldown: 16 },
  magnet: { name: 'Ringmagnet', note: '8 Sekunden lang zählen Ringe schon beim Vorbeiflug', cost: 15, cooldown: 18 },
};

export const BRANCHES = { power: 'Stärke', agility: 'Beweglichkeit', support: 'Support' };
export const XP = { ring: 5, lap: 50, mission: [0, 150, 300, 500] }; // Einsätze nach Schwierigkeit, Drohnen siehe combat.js
export const MAX_LEVEL = 30;
const LEGACY_LEVEL = 10;   // so weit bringen einen Einsätze aus der Zeit vor den Leveln
const VERSION = 2;         // des gespeicherten Stands
const ULT_COST = 3;
const ULT_NEEDS = 5;       // Skills aus dem eigenen Ast

// ---------- Der Baum ----------

// Voraussetzung je Stufe: 1 → 2 → 7, 1 → 3 → 4, 3 → 5 → 6
const NEEDS = { 2: 1, 3: 1, 4: 3, 5: 3, 6: 5, 7: 2 };
const ability = id => ({ id, ability: id, name: ABILITIES[id].name, note: ABILITIES[id].note });
const soon = true; // kommt in einer späteren Etappe

// Stufen 1 bis 7, danach die Ult
const TREE = {
  power: [
    { ...ability('swarm'), free: true },
    { id: 'swarm8', name: 'Großer Schwarm', note: 'Suchpulse: acht statt fünf Pulse' },
    ability('nova'),
    { id: 'nova90', name: 'Weite Welle', note: 'Stoßwelle: 90 statt 60 Meter Umkreis' },
    { id: 'chain', name: 'Kettenblitz', note: 'Springt von Drohne zu Drohne', soon },
    { id: 'meteor', name: 'Meteorschlag', note: 'Sturzflug mit Druckwelle am Boden', soon },
    { id: 'pulse', name: 'Schwere Pulse', note: 'Deine Pulse machen doppelten Schaden. Das spürst du bei Gegnern, die mehr als einen Treffer aushalten', passive: { shotDamage: 2 } },
    { id: 'unibeam', name: 'Unibeam', note: 'Vier Sekunden Dauerstrahl aus der Brust', soon },
  ],
  agility: [
    { ...ability('dash'), free: true },
    { id: 'dash2', name: 'Doppelschub', note: 'Sprungschub: zwei Ladungen statt einer' },
    ability('slow'),
    { id: 'slowfree', name: 'Eigene Zeit', note: 'Zeitlupe: du selbst bleibst normal schnell' },
    { id: 'phase', name: 'Phasensprung', note: 'Kurzer Teleport in Blickrichtung', soon },
    { id: 'counter', name: 'Konterrolle', note: 'Deine Rolle wirft Schüsse zurück', soon },
    { id: 'thrust', name: 'Sparsames Triebwerk', note: 'Schub und Überschall kosten 30 % weniger Energie', passive: { drain: 0.7 } },
    { id: 'timestop', name: 'Timestop', note: 'Fünf Sekunden steht alles still außer dir', soon },
  ],
  support: [
    ability('core'),
    { id: 'corefix', name: 'Notreparatur', note: 'Kernladung: stellt auch 40 Integrität her' },
    ability('magnet'),
    { id: 'magnetfuel', name: 'Ringenergie', note: 'Jeder Ring gibt dir 25 Energie' },
    { id: 'nanites', name: 'Reparatur-Naniten', note: 'Repariert dich und Freunde in der Nähe', soon },
    { id: 'buddy', name: 'Begleitdrohne', note: 'Fliegt mit und schießt auf Gegner', soon },
    { id: 'charge', name: 'Schnelllader', note: 'Energie lädt 40 % schneller', passive: { recharge: 1.4 } },
    { id: 'shield', name: 'Nano-Schild', note: 'Kuppel, die dich und Freunde schützt', soon },
  ],
};

export const SKILLS = Object.entries(TREE).flatMap(([branch, list]) => list.map((skill, i) => ({
  ...skill,
  branch,
  step: i === 7 ? 'ult' : i + 1,
  cost: i === 7 ? ULT_COST : 1,
  needs: list[NEEDS[i + 1] - 1]?.id ?? null,
})));
const BY_ID = new Map(SKILLS.map(skill => [skill.id, skill]));

// ---------- Fortschritt ----------

// Gesamte Erfahrung, die man für ein Level braucht: jeder Aufstieg kostet 25 mehr als der vorige
export const xpForLevel = level => (level - 1) * 100 + 25 * (level - 1) * (level - 2) / 2;
const MAX_XP = xpForLevel(MAX_LEVEL);
const cleanXp = xp => (Number.isFinite(xp) ? Math.min(MAX_XP, Math.max(0, Math.floor(xp))) : 0);

export class Progress {
  // Was sich mit den Punkten nicht kaufen ließe, fällt dabei weg
  constructor({ xp = 0, owned = [], v = VERSION } = {}) {
    this.xp = cleanXp(xp);
    this.reset();
    // Bis Stand 1 ging Schnelllader ohne Notreparatur; die kommt nun davor, soweit die Punkte reichen
    if (v < 2 && Array.isArray(owned) && owned.includes('charge')) owned = [...owned, 'corefix'];
    if (Array.isArray(owned)) for (const { id } of SKILLS) if (owned.includes(id)) this.buy(id);
  }

  // done = geschaffte Einsätze; sie zählen nur, wenn es noch keinen Spielstand gibt
  static parse(text, done) {
    if (text === null) return new Progress({ xp: Math.min(cleanXp(done * XP.mission[1]), xpForLevel(LEGACY_LEVEL)) });
    try { return new Progress({ v: 1, ...JSON.parse(text) }); } catch { return new Progress(); }
  }

  serialize() { return JSON.stringify({ v: VERSION, xp: this.xp, owned: [...this.owned] }); }

  get level() {
    let level = 1;
    while (level < MAX_LEVEL && this.xp >= xpForLevel(level + 1)) level++;
    return level;
  }

  // Im laufenden Level gesammelt und insgesamt nötig; need ist 0 auf dem höchsten Level
  get into() { return this.xp - xpForLevel(this.level); }
  get need() { return this.level === MAX_LEVEL ? 0 : xpForLevel(this.level + 1) - xpForLevel(this.level); }

  get points() {
    let spent = 0;
    for (const id of this.owned) if (!BY_ID.get(id).free) spent += BY_ID.get(id).cost;
    return this.level - 1 - spent;
  }

  get abilities() { return [...this.owned].map(id => BY_ID.get(id).ability).filter(Boolean); }

  get passives() {
    const all = { shotDamage: 1, drain: 1, recharge: 1 };
    for (const id of this.owned) Object.assign(all, BY_ID.get(id).passive);
    return all;
  }

  has(id) { return this.owned.has(id); }

  // Fehlt die Voraussetzung noch im Spiel, zählt deren eigene
  missing(skill) {
    if (skill.step === 'ult') {
      const have = [...this.owned].filter(id => BY_ID.get(id).branch === skill.branch).length;
      return have < ULT_NEEDS ? `${ULT_NEEDS} Skills aus dem Ast ${BRANCHES[skill.branch]}` : null;
    }
    let need = BY_ID.get(skill.needs);
    while (need?.soon) need = BY_ID.get(need.needs);
    return need && !this.has(need.id) ? need.name : null;
  }

  state(id) {
    const skill = BY_ID.get(id);
    if (this.has(id)) return 'owned';
    if (skill.soon) return 'soon';
    if (this.missing(skill)) return 'locked';
    return this.points < skill.cost ? 'poor' : 'open';
  }

  get canBuy() { return SKILLS.some(({ id }) => this.state(id) === 'open'); }

  buy(id) {
    if (this.state(id) !== 'open') return false;
    this.owned.add(id);
    return true;
  }

  reset() { this.owned = new Set(SKILLS.filter(skill => skill.free).map(skill => skill.id)); }

  // Rückgabe: so viele Level ging es hinauf
  gain(amount) {
    const before = this.level;
    this.xp = cleanXp(this.xp + amount);
    return this.level - before;
  }
}

// ---------- Tasten ----------

export const SLOTS = 3;
export const DEFAULT_SLOTS = ['dash', 'swarm', null];

// Nur Freigeschaltetes und nichts doppelt; bliebe gar nichts übrig, gilt die Grundbelegung
export function cleanSlots(list, abilities) {
  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const id = list?.[i];
    return abilities.includes(id) && list.indexOf(id) === i ? id : null;
  });
  return slots.some(Boolean) ? slots : [...DEFAULT_SLOTS];
}

// Legt die Fähigkeit auf eine Taste; liegt sie schon auf einer anderen, tauschen beide
export function placeSlot(slots, slot, id) {
  const next = [...slots];
  const other = next.indexOf(id);
  if (other >= 0) next[other] = next[slot];
  next[slot] = id;
  return next;
}
