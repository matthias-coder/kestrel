// net.js – Räume mit Code: Wer den Raum erstellt, verteilt die Nachrichten an alle anderen
// Die PCs sind direkt verbunden (WebRTC). Ein öffentlicher Vermittler (PeerJS) hilft nur beim Finden.

const LIBRARY = {
  src: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  integrity: 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR',
};
const PREFIX = 'kestrel-beta-flug-';
const VERSION = 3;          // erhöhen, wenn sich die Nachrichten ändern
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ohne leicht verwechselbare Zeichen
const CODE_LENGTH = 6;
const MAX_PLAYERS = 6;
const SILENCE = 20000;      // so lange darf ein Mitspieler stumm sein
const STATE_LENGTH = 13;
const EVENTS = new Set(['launch', 'sonic', 'mach', 'hero', 'land', 'crash', 'roll', 'rocket', 'shot', 'hatch', 'wreck', 'nanites', 'unibeam', 'timestop', 'shield']);

// Kräfte von Sentry und Void: Name, Zeit, elf Zahlen, dann je Gegner sechs, siehe goldkraft.js und spiegel.js
export const HERO = new Set(['ansturm', 'aufprall', 'doppel', 'speere', 'supernova', 'ranken', 'nebel', 'entzug', 'nacht', 'faust', 'griff', 'form', 'weiter', 'halt']);
export const HERO_HEAD = 13;
export const HERO_FOES = 12;

export const cleanCode = text => String(text).toUpperCase().split('').filter(c => LETTERS.includes(c)).join('').slice(0, CODE_LENGTH);
export const cleanName = text => String(text ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) || 'Pilot';

// Alles, was von außen kommt, wird geprüft, bevor das Spiel es benutzt
const numbers = (list, length) => Array.isArray(list) && list.length === length && list.every(n => Number.isFinite(n) && Math.abs(n) < 1e14);
const isHero = h => Array.isArray(h) && HERO.has(h[0]) && h.length >= HERO_HEAD && h.length <= HERO_HEAD + HERO_FOES * 6 && (h.length - HERO_HEAD) % 6 === 0 && numbers(h.slice(1), h.length - 1);
const isEvent = e => Array.isArray(e) && EVENTS.has(e[0]) && numbers(e.slice(1), 8);

let library;
function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    Object.assign(script, LIBRARY, { crossOrigin: 'anonymous', onload: resolve });
    script.onerror = () => { library = null; reject(new Error('Keine Internetverbindung')); };
    document.head.append(script);
  });
  return library;
}

const MESSAGES = {
  'peer-unavailable': 'Diesen Raum gibt es nicht. Stimmt der Code?',
  'browser-incompatible': 'Dieser Browser kann das nicht. Nimm Chrome oder Edge.',
};
const explain = error => new Error(MESSAGES[error.type] ?? 'Die Vermittlung ist gerade nicht erreichbar. Versuch es gleich noch einmal.');

export class Room {
  // on: { join(id, name, look), leave(id, name), state(id, list), event(id, list), look(id, look), card(id, data), close(text) }
  constructor(on) {
    this.on = on;
    this.reset();
    setInterval(() => this.heartbeat(), 3000);
    addEventListener('pagehide', () => this.leave());
  }

  reset() {
    Object.assign(this, { peer: null, code: null, id: null, host: false, server: null, look: null, name: '' });
    this.guests = new Map(); // beim Gastgeber: id -> { link, name, look, seen }
    this.names = new Map();  // Mitspieler ohne mich
  }

  get online() { return this.id !== null; }

  async open(id) {
    await loadLibrary();
    return new Promise((resolve, reject) => {
      const peer = id ? new window.Peer(id) : new window.Peer();
      const timer = setTimeout(() => { peer.destroy(); reject(explain({})); }, 15000);
      peer.on('open', () => { clearTimeout(timer); resolve(peer); });
      peer.on('error', error => {
        clearTimeout(timer);
        if (!peer.open) peer.destroy();
        reject(error);
      });
      // Fällt nur die Vermittlung weg, spielen alle weiter; neu anmelden, damit noch jemand beitreten kann
      peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000));
    });
  }

  async create(name, look) {
    this.leave();
    for (let attempt = 0; ; attempt++) {
      const code = Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), n => LETTERS[n % LETTERS.length]).join('');
      try {
        const peer = await this.open(PREFIX + code);
        Object.assign(this, { peer, code, id: 0, host: true, name: cleanName(name), look });
        peer.on('connection', link => this.welcome(link));
        return code;
      } catch (error) {
        if (error.type !== 'unavailable-id' || attempt > 3) throw error.type ? explain(error) : error;
      }
    }
  }

  async join(code, name, look) {
    this.leave();
    let peer;
    try { peer = await this.open(); } catch (error) { throw error.type ? explain(error) : error; }
    this.name = cleanName(name);
    try {
      await new Promise((resolve, reject) => {
        const link = peer.connect(PREFIX + code, { serialization: 'json' });
        const timer = setTimeout(() => reject(new Error('Keine Verbindung zum Raum. Manche Netze lassen das nicht zu.')), 20000);
        const fail = error => { clearTimeout(timer); reject(error); };
        peer.on('error', error => fail(explain(error)));
        link.on('open', () => link.send({ k: 'hi', v: VERSION, name: this.name, look }));
        link.on('close', () => { fail(new Error('Der Raum hat die Verbindung beendet.')); this.lost(link); });
        link.on('data', data => {
          if (!data || typeof data !== 'object') return;
          if (data.k === 'no') { fail(new Error(data.why === 'full' ? 'Der Raum ist voll.' : 'Ihr habt verschiedene Versionen des Spiels.')); return; }
          if (data.k === 'welcome' && !this.online && Number.isInteger(data.id) && data.id > 0) {
            clearTimeout(timer);
            Object.assign(this, { peer, code, id: data.id, server: link, look });
            this.heard = performance.now();
            for (const mate of Array.isArray(data.mates) ? data.mates.slice(0, MAX_PLAYERS) : []) this.add(mate.id, mate.name, mate.look);
            resolve();
          } else if (this.server === link) {
            this.heard = performance.now();
            this.receive(data.id, data);
          }
        });
      });
    } catch (error) {
      peer.destroy();
      throw error;
    }
  }

  // ---------- Gastgeber ----------

  welcome(link) {
    let id = null;
    link.on('data', data => {
      if (!data || typeof data !== 'object' || !this.host) return;
      if (id === null) {
        if (data.k !== 'hi') return;
        const why = data.v !== VERSION ? 'version' : this.guests.size >= MAX_PLAYERS - 1 ? 'full' : null;
        if (why) {
          link.send({ k: 'no', why });
          setTimeout(() => link.close(), 1000);
          return;
        }
        for (id = 1; this.guests.has(id);) id++;
        const name = cleanName(data.name);
        link.send({ k: 'welcome', id, mates: [{ id: 0, name: this.name, look: this.look }, ...[...this.guests].map(([other, g]) => ({ id: other, name: g.name, look: g.look }))] });
        this.guests.set(id, { link, name, look: data.look, seen: performance.now() });
        this.relay({ k: 'join', id, name, look: data.look }, id);
        this.add(id, name, data.look);
        return;
      }
      const guest = this.guests.get(id);
      if (!guest || guest.link !== link) return;
      guest.seen = performance.now();
      if (data.k === 'look') guest.look = data.look;
      if (!['s', 'e', 'h', 'look', 'card', 'grant'].includes(data.k)) return;
      if (this.receive(id, data)) this.relay({ ...data, id }, id);
    });
    const gone = () => { if (id !== null && this.guests.get(id)?.link === link) this.drop(id); };
    link.on('close', gone);
    link.on('error', gone);
  }

  relay(message, except = null) {
    for (const [id, { link }] of this.guests) if (id !== except) this.post(link, message);
  }

  drop(id) {
    const guest = this.guests.get(id);
    this.guests.delete(id);
    guest.link.close();
    this.relay({ k: 'bye', id });
    this.remove(id);
  }

  // ---------- gemeinsam ----------

  // Staut es sich, fallen Positionen weg; die nächste kommt ohnehin gleich
  post(link, message) {
    if (!link.open || (message.k === 's' && link.dataChannel?.bufferedAmount > 60000)) return;
    link.send(message);
  }

  send(message) {
    if (!this.online) return;
    if (this.host) this.relay({ ...message, id: 0 });
    else this.post(this.server, message);
  }

  sendLook(look) {
    this.look = look;
    this.send({ k: 'look', look });
  }

  add(id, name, look) {
    if (!Number.isInteger(id) || id < 0 || id === this.id || this.names.has(id) || this.names.size >= MAX_PLAYERS) return;
    this.names.set(id, cleanName(name));
    this.on.join(id, this.names.get(id), look);
  }

  remove(id) {
    const name = this.names.get(id);
    if (!this.names.delete(id)) return;
    this.on.leave(id, name);
  }

  // Rückgabe: true, wenn die Nachricht gültig war
  receive(id, data) {
    if (data.k === 'join') { this.add(id, data.name, data.look); return true; }
    if (!this.names.has(id)) return false;
    if (data.k === 'bye') this.remove(id);
    else if (data.k === 's' && numbers(data.s, STATE_LENGTH)) this.on.state(id, data.s);
    else if (data.k === 'e' && isEvent(data.e)) this.on.event(id, data.e);
    else if (data.k === 'h' && isHero(data.h)) this.on.event(id, data.h);
    else if (data.k === 'look' && data.look && typeof data.look === 'object') this.on.look(id, data.look);
    else if (data.k === 'card' || data.k === 'grant') this.on.card(id, data); // prüft ausweis.js
    else return false;
    return true;
  }

  heartbeat() {
    if (!this.online) return;
    const now = performance.now();
    if (this.host) {
      for (const [id, guest] of this.guests) if (now - guest.seen > SILENCE) this.drop(id);
      this.relay({ k: 'ping' });
    } else {
      this.post(this.server, { k: 'ping' });
      if (now - this.heard > SILENCE) this.lost(this.server);
    }
  }

  lost(link) {
    if (this.server !== link || !this.online) return;
    this.leave();
    this.on.close('Der Raum ist beendet. Du fliegst allein weiter.');
  }

  leave() {
    const { peer } = this;
    for (const id of [...this.names.keys()]) this.remove(id);
    this.reset();
    peer?.destroy();
  }
}
