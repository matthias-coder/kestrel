// ausweis.js – wer die Entwicklerkonsole öffnen darf
// Jeder Browser hat ein eigenes Schlüsselpaar. Im Raum zeigt er den öffentlichen Teil vor, der Entwickler sammelt die
// Spieler in einer Liste (nur auf seinem Gerät) und unterschreibt Freigaben, die über den Raum zurückkommen.
// Achtung: Das Spiel läuft ganz im Browser. Das hält Mitspieler fern, aber niemanden, der den Quelltext bei sich umbaut.

// Öffentliche Kennung des Entwicklers. Er findet sie mit F2; sie ist nicht geheim
export const OWNER = 'BFzu6Qmujo8aGDj88x0XXgJjjxhB5gnjULXw_N87JOV9dHhFmrkOAyXBHT4eaV3ZoZ6inXJq95IjMx9BebhoTcg';

// Gesperrt, auch ohne Treffen im Raum: die sechs Zeichen, die in der Spielerliste hinter dem Namen stehen
export const BLOCKED = [];

export const shortKey = key => key.slice(-6);

const MAX_KNOWN = 200;
const GRANT_STORE = 'kestrel-beta-dev-freigabe';
const LIST_STORE = 'kestrel-beta-dev-spieler';
const CURVE = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const decode = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const isKey = text => typeof text === 'string' && /^[\w-]{87}$/.test(text);
const read = store => { try { return JSON.parse(localStorage.getItem(store)); } catch { return null; } };
const write = (store, value) => { try { localStorage.setItem(store, JSON.stringify(value)); } catch { /* gilt dann bis zum Neuladen */ } };
const contents = grant => new TextEncoder().encode(`kestrel-dev:${grant.to}:${grant.allowed}:${grant.at}`);

// Der private Schlüssel lässt sich nicht auslesen, deshalb liegt er als Objekt in der Datenbank des Browsers
function database(mode, action) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('kestrel-beta-ausweis', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('keys');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const deal = opening.result.transaction('keys', mode);
      const request = action(deal.objectStore('keys'));
      deal.oncomplete = () => { opening.result.close(); resolve(request.result); };
      deal.onabort = () => { opening.result.close(); reject(deal.error); };
    };
  });
}

export class Pass {
  // send verschickt eine Nachricht im Raum, changed meldet neue Rechte oder eine neue Liste
  constructor({ send, changed }) {
    Object.assign(this, { send, changed, owner: OWNER, blocked: BLOCKED, keys: null, key: null, allowed: false, here: new Map() });
    const list = read(LIST_STORE);
    // Jede Kennung nur einmal
    this.known = Array.isArray(list) ? list.filter((p, i) => isKey(p?.key) && typeof p.name === 'string' && list.findIndex(o => o?.key === p.key) === i) : [];
    this.ready = this.load().catch(() => { /* sehr alter Browser: eben ohne Konsole */ });
  }

  async load() {
    let keys = await database('readonly', store => store.get('me')).catch(() => null);
    if (!keys) {
      keys = await crypto.subtle.generateKey(CURVE, false, ['sign', 'verify']);
      await database('readwrite', store => store.put(keys, 'me')).catch(() => { /* privates Fenster: neue Kennung beim nächsten Mal */ });
    }
    await this.use(keys);
  }

  async use(keys) {
    this.keys = keys;
    this.key = encode(await crypto.subtle.exportKey('raw', keys.publicKey));
    await this.check();
    this.show();
  }

  get isOwner() { return this.key !== null && this.key === this.owner; }

  isBlocked(key) { return this.blocked.includes(shortKey(key)); }

  async genuine(grant) {
    if (!isKey(this.owner) || grant?.to !== this.key || typeof grant.allowed !== 'boolean' || !Number.isFinite(grant.at) || typeof grant.sig !== 'string') return false;
    try {
      const key = await crypto.subtle.importKey('raw', decode(this.owner), CURVE, false, ['verify']);
      return await crypto.subtle.verify(SIGN, key, decode(grant.sig), contents(grant));
    } catch { return false; }
  }

  async check() {
    const grant = read(GRANT_STORE);
    this.allowed = this.isOwner || (await this.genuine(grant) && grant.allowed && !this.isBlocked(this.key));
    this.changed();
  }

  // ---------- im Raum ----------

  show() { if (this.key) this.send({ k: 'card', key: this.key }); }

  // name kommt aus dem Raum und ist dort schon geprüft
  async receive(id, name, data) {
    if (data.k === 'card' && this.isOwner && isKey(data.key) && data.key !== this.key) {
      this.here.set(id, data.key);
      let player = this.known.find(p => p.key === data.key);
      if (!player) this.known.push(player = { key: data.key, allowed: false });
      Object.assign(player, { name, seen: Date.now() });
      // Voll: am längsten nicht gesehene ohne Freigabe zuerst vergessen
      while (this.known.length > MAX_KNOWN) this.known.splice(this.known.indexOf([...this.known].sort((a, b) => a.allowed - b.allowed || a.seen - b.seen)[0]), 1);
      this.save();
      await this.grant(player);
    } else if (data.k === 'grant' && await this.genuine(data)) {
      const old = read(GRANT_STORE);
      if (old?.to === this.key && old.at >= data.at) return; // eine alte Freigabe hebt keinen Entzug auf
      write(GRANT_STORE, { to: data.to, allowed: data.allowed, at: data.at, sig: data.sig });
      await this.check();
    }
  }

  left(id) { if (this.here.delete(id)) this.changed(); }

  // ---------- nur beim Entwickler ----------

  save() {
    write(LIST_STORE, this.known);
    this.changed();
  }

  async allow(player, allowed) {
    player.allowed = allowed;
    this.save();
    await this.grant(player);
  }

  // Gilt, bis sie entzogen wird. Wer gerade nicht im Raum ist, bekommt es beim nächsten Treffen
  async grant(player) {
    if (![...this.here.values()].includes(player.key)) return;
    const grant = { to: player.key, allowed: player.allowed, at: Date.now() };
    const sig = encode(await crypto.subtle.sign(SIGN, this.keys.privateKey, contents(grant)));
    this.send({ k: 'grant', ...grant, sig });
  }
}
