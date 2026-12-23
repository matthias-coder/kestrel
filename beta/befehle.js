// befehle.js – was die Entwicklerkonsole kann. Alles wirkt nur im eigenen Spiel, nicht bei Freunden
import { ABILITIES, MAX_LEVEL, SKILLS, xpForLevel } from './skills.js';
import { SUITS } from './suits.js';
import { carrierSpot } from './carrier.js';

const BACKUP = 'kestrel-beta-dev-backup-v1';
const KINDS = { späher: 'scout', jäger: 'hunter', brecher: 'breaker' };

const number = (text, min, max) => {
  const value = Number(String(text ?? '').replace(',', '.'));
  if (text === undefined || !Number.isFinite(value) || value < min || value > max) throw new Error(`Bitte eine Zahl von ${min} bis ${max} angeben`);
  return value;
};

export class DevTools {
  // busy() nennt den Grund, warum gerade nicht versetzt werden kann, sonst null; changed() speichert und zeigt einen neuen Skillstand
  constructor(game) {
    Object.assign(this, game, { god: false, fuel: false, instant: false, tempo: 1, stats: false, frames: [], wait: 0 });
    const flip = (key, name) => () => {
      this[key] = !this[key];
      return `${name}: ${this[key] ? 'an' : 'aus'}`;
    };
    this.commands = {
      gott: { info: 'unverwundbar an / aus, auch bei Stürzen', run: flip('god', 'Unverwundbar') },
      energie: { info: 'unendlich Energie an / aus', run: flip('fuel', 'Unendlich Energie') },
      sofort: { info: 'keine Abklingzeiten an / aus', run: flip('instant', 'Keine Abklingzeiten') },
      ult: { info: 'Ult sofort laden', run: () => { this.ults.gain(100); return this.ults.ready ? 'Ult geladen, X zündet' : 'Schalte zuerst eine Ult frei (alles)'; } },
      heilen: { info: 'Integrität und Energie füllen', run: () => { this.player.vigor.reset(); this.player.energy = 100; return 'Alles voll'; } },
      level: { hint: `1-${MAX_LEVEL}`, info: 'Level setzen', run: n => this.level(Math.floor(number(n, 1, MAX_LEVEL))) },
      xp: { hint: 'Menge', info: 'Erfahrung dazugeben', run: n => { const amount = Math.floor(number(n, 1, 20000)); this.backup(); this.gainXp(amount); return `Jetzt Level ${this.progress.level}`; } },
      alles: { info: 'höchstes Level und alle Skills', run: () => this.everything() },
      zurück: { info: 'Skillstand von vor dem Schummeln', run: () => this.restore() },
      tp: { hint: 'turm|halle|träger|einsatz|hoch', info: 'versetzen, auch mit x y z', run: (...words) => this.teleport(words) },
      anzug: { hint: SUITS.map(suit => suit.id).join('|'), info: 'Anzug sofort anziehen', run: id => this.wear(id) },
      einsatz: { hint: 'Wort aus dem Namen', info: 'Einsatz starten', run: (...words) => this.mission(words.join(' ')) },
      sieg: { info: 'laufenden Einsatz gewinnen', run: () => { if (!this.missions.active) throw new Error('Gerade läuft kein Einsatz'); this.missions.win(); return 'Geschafft'; } },
      drohnen: { hint: 'weg|späher|jäger|brecher', info: 'Stadtdrohnen zerstören oder umbauen', run: kind => this.drones(kind) },
      tempo: { hint: '0.1-3', info: 'Spieltempo, 1 ist normal', run: n => { if (this.room.online) throw new Error('Im Raum mit Freunden geht das nicht'); this.tempo = number(n, 0.1, 3); return `Tempo ${this.tempo}`; } },
      werte: { info: 'Bildrate und Position an / aus', run: flip('stats', 'Werte') },
      hilfe: { info: 'diese Liste' },
    };
    this.quick = ['gott', 'energie', 'sofort', 'ult', 'alles', 'tp turm', 'drohnen weg', 'werte', 'hilfe'];
  }

  // Einmal vor dem ersten Eingriff sichern, damit der ehrliche Skillstand nicht verloren geht
  backup() {
    try { if (localStorage.getItem(BACKUP) === null) localStorage.setItem(BACKUP, this.progress.serialize()); } catch { /* ohne Speicher auch kein Stand */ }
  }

  rebuild(xp, owned) {
    this.progress.xp = xp;
    this.progress.reset();
    for (const { id } of SKILLS) if (owned.includes(id)) this.progress.buy(id);
    this.changed();
  }

  level(level) {
    this.backup();
    this.rebuild(xpForLevel(level), [...this.progress.owned]);
    return `Level ${level}, ${this.progress.points} Punkte frei. „zurück“ holt den alten Stand`;
  }

  everything() {
    this.backup();
    this.rebuild(xpForLevel(MAX_LEVEL), SKILLS.map(skill => skill.id));
    return `Alles frei: ${Object.keys(ABILITIES).length} Fähigkeiten, Belegung mit T. „zurück“ holt den alten Stand`;
  }

  restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(BACKUP)); } catch { /* unlesbar */ }
    if (!saved) throw new Error('Es gibt keinen gesicherten Stand');
    this.rebuild(saved.xp, saved.owned);
    localStorage.removeItem(BACKUP);
    return `Wieder Level ${this.progress.level}`;
  }

  free() {
    const reason = this.busy();
    if (reason) throw new Error(reason);
  }

  teleport(words) {
    this.free();
    const { player, world, missions, spawns } = this;
    const [place] = words;
    let goal;
    if (place === 'turm') goal = spawns.runway;
    else if (place === 'halle') goal = spawns.terminal;
    else if (place === 'träger') goal = carrierSpot();
    else if (place === 'hoch') goal = { x: player.position.x, y: Math.min(world.ceiling - 5, Math.max(0, player.position.y) + 300), z: player.position.z };
    else if (place === 'einsatz') {
      const target = missions.active?.target;
      if (!target) throw new Error('Gerade läuft kein Einsatz');
      goal = { x: target.x, y: Math.max(target.y, world.floorAt(target.x, target.z)) + 25, z: target.z };
    } else if (words.length === 3) goal = { x: number(words[0], -1500, 1500), y: number(words[1], 0, world.ceiling - 5), z: number(words[2], -1500, 1500) };
    else throw new Error('Wohin? turm, halle, träger, einsatz, hoch oder x y z');
    const onGround = ['turm', 'halle', 'träger'].includes(place);
    world.setUnderground(place === 'halle');
    this.dress();
    player.velocity.set(0, 0, 0);
    player.position.set(goal.x, onGround ? world.floorAt(goal.x, goal.z, goal.y + 0.5) : goal.y, goal.z);
    player.flying = !onGround;
    return 'Da';
  }

  wear(id) {
    this.free();
    const index = SUITS.findIndex(suit => suit.id === id);
    if (index < 0) throw new Error(`Welcher? ${SUITS.map(suit => suit.id).join(', ')}`);
    this.dress(index);
    return `${SUITS[index].name} sitzt`;
  }

  mission(word) {
    const list = this.missions.offers;
    const offer = word && list.find(o => o.name.toLowerCase().includes(word));
    if (!offer) throw new Error(`Welcher? ${list.map(o => o.name).join(', ')}`);
    this.missions.accept(offer);
    return `Gestartet: ${offer.name}. „tp einsatz“ bringt dich hin`;
  }

  drones(kind) {
    const { world, squad } = this;
    if (kind === 'weg') {
      let gone = 0;
      for (const drone of world.drones) if (!(drone.respawn > 0) && !drone.strike) { world.hurt(drone, Infinity); gone++; }
      return `${gone} zerstört`;
    }
    if (!Object.hasOwn(KINDS, kind ?? '')) throw new Error('weg, späher, jäger oder brecher');
    for (const drone of world.drones) squad.dress(drone, KINDS[kind]);
    return `Alle Stadtdrohnen sind jetzt ${kind}`;
  }

  stop() { Object.assign(this, { god: false, fuel: false, instant: false, tempo: 1, stats: false }); }

  // Vor der Prüfung auf Tod und nach den Fähigkeiten aufrufen
  hold() {
    const { player } = this;
    if (this.god) { player.vigor.value = player.vigor.max; player.fatal = null; }
    if (this.fuel) player.energy = 100;
    if (this.instant) this.deck.cooldowns = {};
  }

  // Bildrate über eine halbe Sekunde, schlechtestes Bild daneben
  measure(real, box) {
    box.hidden = !this.stats;
    if (!this.stats) return;
    this.frames.push(real);
    if ((this.wait += real) < 0.5) return;
    const { x, y, z } = this.player.position;
    const slow = Math.max(...this.frames);
    box.textContent = `${Math.round(this.frames.length / this.wait)} Bilder/s, langsamstes ${Math.round(slow * 1000)} ms\n${this.calls()} Zeichenaufrufe\nx ${Math.round(x)}  y ${Math.round(y)}  z ${Math.round(z)}\n${Math.round(this.player.speed * 3.6)} km/h`;
    this.frames = [];
    this.wait = 0;
  }
}
