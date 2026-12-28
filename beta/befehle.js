// befehle.js – was die Entwicklerkonsole kann. Alles wirkt nur im eigenen Spiel, nicht bei Freunden
import { ABILITIES, MAX_LEVEL, SKILLS, ULTS, xpForLevel } from './skills.js';
import { SUITS } from './suits.js';
import { carrierSpot } from './carrier.js';
import { villaSpot } from './villa.js';
import { DISTRICTS, PLACES } from './city.js';
import { TYPES } from './missions.js';
import { FINISHERS } from './choreo.js';

const BACKUP = 'kestrel-beta-dev-backup-v1';
const SPOTS = 'kestrel-beta-dev-orte-v1';
const FIXED = ['turm', 'halle', 'träger', 'villa', 'einsatz', 'ring', 'hoch', 'zurück'];
// Alles, was „normal“ wieder ausschaltet
const OFF = { god: false, fuel: false, instant: false, tempo: 1, stats: false, ghost: false, thrust: 1, crush: false, peace: false, halt: false, boxes: false, bare: false };
const KINDS = { späher: 'scout', jäger: 'hunter', brecher: 'breaker' };

const number = (text, min, max) => {
  const value = Number(String(text ?? '').replace(',', '.'));
  if (text === undefined || !Number.isFinite(value) || value < min || value > max) throw new Error(`Bitte eine Zahl von ${min} bis ${max} angeben`);
  return value;
};

export class DevTools {
  // busy() nennt den Grund, warum gerade nicht versetzt werden kann, sonst null; changed() speichert und zeigt einen neuen Skillstand
  constructor(game) {
    Object.assign(this, game, OFF, { frames: [], wait: 0, last: null });
    this.spots = {};
    try {
      for (const [name, p] of Object.entries(JSON.parse(localStorage.getItem(SPOTS)) ?? {})) if (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) this.spots[name] = p;
    } catch { /* keine gemerkten Orte */ }
    const names = { god: 'unverwundbar', fuel: 'unendlich Energie', instant: 'keine Abklingzeiten', stats: 'Werte', ghost: 'durch Wände', crush: 'ein Treffer genügt', peace: 'friedlich', halt: 'Welt angehalten', boxes: 'Hitboxen', bare: 'ohne Anzeige' };
    const flip = (key, name) => () => {
      this[key] = !this[key];
      return `${name}: ${this[key] ? 'an' : 'aus'}`;
    };
    this.commands = {
      gott: { info: 'unverwundbar an / aus, auch bei Stürzen', run: flip('god', 'Unverwundbar') },
      energie: { info: 'unendlich Energie an / aus', run: flip('fuel', 'Unendlich Energie') },
      sofort: { info: 'keine Abklingzeiten an / aus', run: flip('instant', 'Keine Abklingzeiten') },
      treffer: { info: 'jedes Ziel fällt beim ersten Treffer an / aus', run: flip('crush', 'Ein Treffer genügt') },
      friedlich: { info: 'niemand greift dich an, an / aus', run: flip('peace', 'Friedlich') },
      geist: { info: 'durch Wände fliegen an / aus', run: () => { this.free(); if (!this.ghost) this.dress(); this.player.ghost = this.ghost = !this.ghost; return `Durch Wände fliegen: ${this.ghost ? 'an, in der Halle bleiben die Wände fest' : 'aus'}`; } },
      schub: { hint: '0.5-5', info: 'Flugtempo vervielfachen, 1 ist normal', run: n => { this.thrust = number(n, 0.5, 5); return `Flugtempo mal ${this.thrust}`; } },
      ult: { hint: Object.keys(ULTS).join('|'), info: 'Ult sofort laden, mit Namen auch wählen', run: id => this.charge(id) },
      finisher: { hint: FINISHERS.map(f => f.id).join('|'), info: 'Finisher-Leiste füllen, mit Namen kommt dieser als nächster', run: id => this.finish(id) },
      heilen: { info: 'Integrität und Energie füllen', run: () => { this.player.vigor.reset(); this.player.energy = 100; return 'Alles voll'; } },
      level: { hint: `1-${MAX_LEVEL}`, info: 'Level setzen', run: n => this.level(Math.floor(number(n, 1, MAX_LEVEL))) },
      xp: { hint: 'Menge', info: 'Erfahrung dazugeben', run: n => { const amount = Math.floor(number(n, 1, 20000)); this.backup(); this.gainXp(amount); return `Jetzt Level ${this.progress.level}`; } },
      skill: { hint: 'Name', info: 'einen Skill freischalten, samt nötigem Level', run: (...words) => this.skill(words.join(' ')) },
      alles: { info: 'höchstes Level und alle Skills', run: () => this.everything() },
      zurück: { info: 'Skillstand von vor dem Schummeln', run: () => this.restore() },
      tp: { hint: `${FIXED.join('|')}|Stadtteil|Wahrzeichen|Freund|x y z`, options: () => [...FIXED, ...Object.keys(this.spots), ...this.places().map(p => p.name.toLowerCase())], info: 'versetzen', run: (...words) => this.teleport(words) },
      merken: { hint: 'Name', info: 'diese Stelle merken, „tp Name“ bringt dich zurück', run: (...words) => this.remember(words.join(' ')) },
      vergessen: { hint: 'Name', options: () => Object.keys(this.spots), info: 'gemerkte Stelle löschen', run: (...words) => this.forget(words.join(' ')) },
      wo: { info: 'deine Position als fertiger tp-Befehl', run: () => `tp ${this.player.position.toArray().map(Math.round).join(' ')}` },
      anzug: { hint: SUITS.map(suit => suit.id).join('|'), info: 'Anzug sofort anziehen', run: id => this.wear(id) },
      sentry: { hint: 'gold|void|aus', info: 'Sentry freischalten, noch einmal legt ihn ab', run: form => this.might(form) },
      für_anton: { info: 'drei Spinnen zum Einsammeln, danach eine riesige. Noch einmal lässt sie verschwinden', run: () => { this.free(); return this.spiders.call(this.look.yaw); } },
      einsatz: { hint: 'Wort aus dem Namen', options: () => Object.values(TYPES).map(t => t.name.toLowerCase()), info: 'Einsatz starten', run: (...words) => this.mission(words.join(' ')) },
      sieg: { info: 'laufenden Einsatz gewinnen', run: () => { if (!this.missions.active) throw new Error('Gerade läuft kein Einsatz'); this.missions.win(); return 'Geschafft'; } },
      abbruch: { info: 'laufenden Einsatz abbrechen', run: () => { if (!this.missions.active) throw new Error('Gerade läuft kein Einsatz'); this.missions.cancel(); return 'Abgebrochen'; } },
      drohnen: { hint: 'her|weg|späher|jäger|brecher', info: 'Stadtdrohnen holen, zerstören oder umbauen', run: kind => this.drones(kind) },
      tempo: { hint: '0.1-3', info: 'Spieltempo, 1 ist normal', run: n => { if (this.room.online) throw new Error('Im Raum mit Freunden geht das nicht'); this.tempo = number(n, 0.1, 3); return `Tempo ${this.tempo}`; } },
      halt: { info: 'Welt anhalten, du fliegst weiter, an / aus', run: flip('halt', 'Welt angehalten') },
      hitbox: { info: 'Hitboxen als Linien zeigen an / aus', run: flip('boxes', 'Hitboxen') },
      anzeige: { info: 'Anzeige ausblenden und wieder einblenden', run: () => { this.bare = !this.bare; return `Anzeige: ${this.bare ? 'aus' : 'an'}`; } },
      foto: { info: 'Bild ohne Anzeige herunterladen', run: () => this.photo() },
      grafik: { hint: 'Stufe', options: () => ['auto', 'hoch', 'mittel', 'einfach'], info: 'Grafikstufe zeigen oder ändern', run: name => { if (name && !['auto', 'hoch', 'mittel', 'einfach'].includes(name)) throw new Error('Stufen: auto, hoch, mittel, einfach'); return `Grafik: ${this.looks(name)}`; } },
      werte: { info: 'Bildrate und Position an / aus', run: flip('stats', 'Werte') },
      status: { info: 'was gerade eingeschaltet ist', run: () => [...Object.keys(names).filter(key => this[key]).map(key => names[key]), ...(this.tempo === 1 ? [] : [`Tempo ${this.tempo}`]), ...(this.thrust === 1 ? [] : [`Flugtempo mal ${this.thrust}`])].join(', ') || 'Alles normal' },
      normal: { info: 'alle Schummel ausschalten, der Skillstand bleibt', run: () => { this.stop(); return 'Alles wieder normal'; } },
      hilfe: { hint: 'Wort', options: () => Object.keys(this.commands), info: 'diese Liste, mit Wort nur Passendes' },
    };
    this.quick = ['gott', 'energie', 'sofort', 'ult', 'finisher', 'sentry', 'alles', 'geist', 'halt', 'hitbox', 'foto', 'tp turm', 'tp träger', 'tp villa', 'drohnen weg', 'normal', 'hilfe'];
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

  // Schaltet alles mit frei, was davor im Ast liegt, und hebt das Level nur so weit wie nötig
  skill(word) {
    const skill = word && (SKILLS.find(s => s.id === word) ?? SKILLS.find(s => s.name.toLowerCase().includes(word)));
    if (!skill) throw new Error(`Welcher? ${SKILLS.map(s => s.name).join(', ')}`);
    const { progress } = this;
    if (progress.has(skill.id)) return `${skill.name} hast du schon`;
    this.backup();
    const want = s => {
      if (progress.has(s.id)) return;
      if (s.step === 'ult') { for (const other of SKILLS) if (other.branch === s.branch && other !== s && progress.missing(s)) want(other); }
      else if (s.needs) want(SKILLS.find(other => other.id === s.needs));
      while (progress.points < s.cost && progress.level < MAX_LEVEL) progress.xp = xpForLevel(progress.level + 1);
      progress.buy(s.id);
    };
    want(skill);
    this.changed();
    if (!progress.has(skill.id)) throw new Error('Dafür reichen die Punkte nicht');
    return `${skill.name} ist frei, du bist Level ${progress.level}. „zurück“ holt den alten Stand`;
  }

  charge(id) {
    if (id !== undefined) {
      if (!Object.hasOwn(ULTS, id)) throw new Error(`Welche? ${Object.keys(ULTS).join(', ')}`);
      if (!this.progress.has(id)) throw new Error(`Noch nicht frei, „skill ${id}“ schaltet sie frei`);
      if (this.ults.active) throw new Error('Erst wenn die laufende Ult vorbei ist');
      this.ults.pick(id);
    }
    this.ults.gain(100);
    if (!this.ults.ready) throw new Error(this.ults.active ? 'Erst wenn die laufende Ult vorbei ist' : 'Schalte zuerst eine Ult frei (alles)');
    return `${ULTS[this.ults.chosen].name} geladen, X zündet`;
  }

  finish(id) {
    const wanted = id === undefined ? null : FINISHERS.find(f => f.id === id);
    if (wanted === undefined) throw new Error(`Welcher? ${FINISHERS.map(f => f.id).join(', ')}`);
    this.finisher.fill(wanted);
    return wanted ? `${wanted.name} kommt als nächster, geht nur ${wanted.air ? 'in der Luft' : 'am Boden'}. B löst aus` : 'Leiste voll, B löst aus';
  }

  // Freunde, Wahrzeichen und Stadtteile
  places() {
    return [
      ...this.crew.list.map(({ name, position: { x, y, z } }) => ({ name, x: x + 3, y: y + 2, z })),
      ...PLACES,
      ...DISTRICTS.map(([name, x, z]) => ({ name, x, z })),
    ];
  }

  store() { try { localStorage.setItem(SPOTS, JSON.stringify(this.spots)); } catch { /* gilt dann bis zum Neuladen */ } }

  remember(name) {
    if (!name) throw new Error('Wie soll die Stelle heißen?');
    if (FIXED.includes(name) || Object.hasOwn(Object.prototype, name)) throw new Error('Der Name ist vergeben');
    this.spots[name] = this.player.position.toArray().map(n => Math.round(n * 10) / 10);
    this.store();
    return `Gemerkt, „tp ${name}“ bringt dich zurück`;
  }

  forget(name) {
    if (!Object.hasOwn(this.spots, name)) throw new Error(`Gemerkt sind: ${Object.keys(this.spots).join(', ') || 'keine'}`);
    delete this.spots[name];
    this.store();
    return `${name} ist vergessen`;
  }

  free() {
    const reason = this.busy();
    if (reason) throw new Error(reason);
  }

  teleport(words) {
    this.free();
    const { player, world, missions, spawns } = this;
    const [place] = words;
    const name = words.join(' ');
    let goal;
    if (place === 'turm') goal = spawns.runway;
    else if (place === 'halle') goal = spawns.terminal;
    else if (place === 'träger') goal = carrierSpot();
    else if (place === 'villa') goal = villaSpot();
    else if (place === 'hoch') goal = { x: player.position.x, y: Math.min(world.ceiling - 5, Math.max(0, player.position.y) + 300), z: player.position.z };
    else if (place === 'einsatz') {
      const target = missions.active?.target;
      if (!target) throw new Error('Gerade läuft kein Einsatz');
      goal = { x: target.x, y: Math.max(target.y, world.floorAt(target.x, target.z)) + 25, z: target.z };
    } else if (place === 'ring') {
      const { x, y, z } = world.rings[world.nextRing].position;
      goal = { x, y: Math.max(y, world.floorAt(x, z)) + 14, z };
    } else if (place === 'zurück') {
      if (!this.last) throw new Error('Du warst noch nirgends');
      goal = this.last;
    } else if (Object.hasOwn(this.spots, name)) {
      const [x, y, z] = this.spots[name];
      goal = { x, y, z };
    } else if (words.length === 3 && words.every(word => Number.isFinite(Number(word.replace(',', '.'))))) goal = { x: number(words[0], -1500, 1500), y: number(words[1], 0, world.ceiling - 5), z: number(words[2], -1500, 1500) };
    else {
      const all = this.places();
      const spot = name && (all.find(p => p.name.toLowerCase() === name) ?? all.find(p => p.name.toLowerCase().includes(name)));
      if (!spot) throw new Error(`Wohin? ${[...FIXED, ...Object.keys(this.spots), ...all.map(p => p.name)].join(', ')} oder x y z`);
      goal = { x: spot.x, y: spot.y ?? world.floorAt(spot.x, spot.z) + 25, z: spot.z };
    }
    const onGround = ['turm', 'halle', 'träger', 'villa'].includes(place);
    this.last = { x: player.position.x, y: player.position.y, z: player.position.z };
    world.setUnderground(place === 'halle' || world.inVault(goal.x, goal.y, goal.z));
    this.dress();
    player.velocity.set(0, 0, 0);
    player.position.set(goal.x, onGround ? world.floorAt(goal.x, goal.z, goal.y + 0.5) : goal.y, goal.z);
    player.flying = !onGround && !world.underground;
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
    const { missions } = this;
    const type = word && Object.keys(TYPES).find(id => TYPES[id].name.toLowerCase().includes(word));
    if (!type) throw new Error(`Welcher? ${Object.values(TYPES).map(t => t.name).join(', ')}`);
    if (missions.active) missions.cancel();
    missions.refill(); // auch Arten, die gerade Pause haben
    const offer = missions.offers.find(o => o.type === type);
    missions.accept(offer);
    return `Gestartet: ${offer.name}. „tp einsatz“ bringt dich hin`;
  }

  // Sentry und Void: ein zweites „sentry“ legt ihn ab, danach trägt man keinen Anzug
  might(form = '') {
    if (!['', 'gold', 'void', 'aus'].includes(form)) throw new Error('gold, void oder aus');
    this.free();
    const { hero, player } = this;
    if (form === 'aus' && !hero.on) throw new Error('Du bist gerade nicht Sentry');
    if (hero.on && (form === '' || form === 'aus')) {
      hero.leave();
      return 'Abgelegt, du trägst jetzt keinen Anzug';
    }
    if (!player.suited) this.dress();
    this.unlockHero(form || 'gold');
    return `Sentry freigeschaltet, du bist jetzt ${hero.spec.name}. 1, 2, 3 Fähigkeiten, X Ultimate, Tab wechselt die Form, Linksklick schlägt zu. „sentry“ legt ihn wieder ab`;
  }

  drones(kind) {
    const { world, squad } = this;
    if (kind === 'weg') {
      let gone = 0;
      for (const drone of world.drones) if (!(drone.respawn > 0) && !drone.strike) { world.hurt(drone, Infinity); gone++; }
      return `${gone} zerstört`;
    }
    if (kind === 'her') {
      if (world.underground) throw new Error('Das geht nur draußen');
      const { x, y, z } = this.player.position;
      world.drones.forEach((drone, i) => {
        const a = i / world.drones.length * Math.PI * 2;
        const [dx, dz] = [x + Math.sin(a) * 40, z + Math.cos(a) * 40];
        squad.renew(drone);
        drone.group.position.set(dx, Math.max(y + 8, world.floorAt(dx, dz) + 8), dz);
        drone.mode = 'return'; // greift an oder fliegt von selbst heim
      });
      return `${world.drones.length} Drohnen sind um dich herum`;
    }
    if (!Object.hasOwn(KINDS, kind ?? '')) throw new Error('her, weg, späher, jäger oder brecher');
    for (const drone of world.drones) squad.dress(drone, KINDS[kind]);
    return `Alle Stadtdrohnen sind jetzt ${kind}`;
  }

  stop() {
    if (this.hero.on) this.hero.leave();
    this.spiders.clear();
    Object.assign(this, OFF);
    this.hold();
  }

  // Vor der Prüfung auf Tod und nach den Fähigkeiten aufrufen
  hold() {
    const { player, world } = this;
    player.ghost = this.ghost;
    player.thrust = this.thrust;
    world.crush = this.crush;
    this.show(this); // Hitboxen und Anzeige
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
