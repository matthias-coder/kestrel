// menge.js – Fußgänger rund um die Figur: Alltag auf den Gehwegen und Reaktionen auf den Helden.
// Sie sind weder fest noch ein Ziel, niemand kommt zu Schaden. Körper siehe passant.js, Wege siehe wege.js
import * as THREE from 'three';
import { GROUND } from './city.js';
import { BUNT, HAARFARBEN, HAUTFARBEN, HEMDEN, HOSEN, TEILE, haufen, koerper, stoffe } from './passant.js';

export const ANZAHL = { hoch: 110, mittel: 80, einfach: 40 };
export const EINZELN = 25;  // so viele reagieren höchstens zugleich mit eigener Geste
const WEITE = 90;
const FERN = 60;            // näher erscheint niemand im Blickfeld
const FEIN = 28;            // bis hierher mit Gesicht, Händen und Schatten
const HOCH = 140;           // darüber sieht man niemanden mehr
const NAH = 4;              // so weit bleiben Zuschauer weg
const PAUSE = 45;           // danach darf derselbe Mensch wieder von allein stehen bleiben
// Wer den höheren Rang hat, verdrängt den anderen
const RANG = { zeigen: 1, winken: 1, handy: 1, staunen: 1, jubeln: 2, ducken: 3, stolpern: 3, kauern: 4, flucht: 4 };
const GESTEN = new Set(['zeigen', 'winken', 'handy', 'staunen', 'jubeln', 'ducken', 'stolpern']);

const { clamp, damp, smoothstep } = THREE.MathUtils;
const { PI, abs, sin, cos, min, max, hypot, floor, atan2, random, sign } = Math;
const rand = (a, b) => a + random() * (b - a);
const pick = list => list[floor(random() * list.length)];
const dreh = (from, to) => atan2(sin(to - from), cos(to - from));
const blickZu = (x, z) => atan2(-x, -z); // Drehung, mit der -z in diese Richtung zeigt

const o = {};
const matrix = new THREE.Matrix4();
const q = new THREE.Quaternion();
const size = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const frustum = new THREE.Frustum();
const kugel = new THREE.Sphere(new THREE.Vector3(), 1.4);
const view = new THREE.Matrix4();

export class Menge {
  constructor(wege, group) {
    this.wege = wege;
    this.leute = [];
    this.soll = 0;
    const tuch = stoffe();
    this.nah = haufen(group, koerper(true), tuch, ANZAHL.hoch, true);
    this.fern = haufen(group, koerper(false), tuch, ANZAHL.hoch, false);
    this.meshes = [this.nah, this.fern];
    this.gefahren = [];
    this.mitte = new THREE.Vector3(0, 9999, 0);
    this.ruht = 0;        // so lange steht die Figur schon still
    this.publikum = 0;    // Sekunden, die das Publikum noch zuschaut
    this.zeit = 0;
  }

  setup(stufe) { this.soll = ANZAHL[stufe]; }

  // ---------- Kommen und gehen ----------

  neu() {
    const teile = (random() < 0.24 ? TEILE.tasche : 0) | (random() < 0.2 ? TEILE.rucksack : 0) | (random() < 0.17 ? TEILE.kappe : 0) | (random() < 0.4 ? TEILE.lang : 0) | (random() < 0.3 ? TEILE.kurzarm : 0);
    const hoch = rand(0.91, 1.07);
    return {
      ort: new THREE.Vector3(), yaw: 0, neig: 0, tempo: rand(1.05, 1.6), seite: random(), wesen: random(), takt: random() * 9, breit: hoch * rand(0.9, 1.14), hoch, teile,
      farben: [pick(HEMDEN), pick(HOSEN), pick(HAUTFARBEN), pick(HAARFARBEN)], bunt: pick(BUNT),
      ring: null, s: 0, d: 0, dir: 1, modus: 'gehen', wart: 0, ziel: null, stoss: new THREE.Vector3(), schub: 0, lauf: 0, v: 0,
      tat: null, rest: 0, dann: null, satt: 0, vorsicht: 0, freude: 0, gefahr: new THREE.Vector3(), denk: random() * 0.3, schau: 0, kopf: 0, nick: 0,
      pose: new Float32Array(12), // Hüfte und Knie, Arme vor und zur Seite, Ellbogen, Vorbeugen, Absenken
    };
  }

  // Legt den Menschen an eine Stelle auf einem Ring; liefert false, wenn dort kein Platz ist
  setze(p, ring, s, streng) {
    const frei = this.wege.spanne(ring, s);
    if (!frei || frei[1] - frei[0] < 0.3) return false;
    const d = frei[0] + p.seite * (frei[1] - frei[0]);
    ring.ort(s, d, o);
    const weg = hypot(o.x - this.mitte.x, o.z - this.mitte.z);
    if (weg > WEITE || weg < 1.5) return false;
    if (streng) {
      kugel.center.set(o.x, GROUND + 1, o.z);
      const fern = kugel.center.distanceTo(this.auge);
      if (fern < FERN && (fern < 20 || frustum.intersectsSphere(kugel))) return false;
    }
    for (const n of this.leute) if (n !== p && abs(n.ort.x - o.x) < 0.8 && abs(n.ort.z - o.z) < 0.8) return false;
    Object.assign(p, { ring, s, d, dir: random() < 0.5 ? -1 : 1, modus: 'gehen', wart: 0, ziel: null, tat: null, dann: null, rest: 0, satt: 0, vorsicht: 0, freude: 0, schub: 0, v: 0, halt: null });
    p.ort.set(o.x, this.wege.boden(o.x, o.z), o.z);
    p.yaw = blickZu(o.nz * p.dir, -o.nx * p.dir);
    if (!ring.park && random() < 0.16) this.steh(p, rand(5, 25));
    return true;
  }

  steh(p, dauer) {
    p.modus = 'stehen';
    p.wart = dauer;
    // Vor dem Schaufenster oder mit dem Rücken zur Wand
    p.fenster = random() < 0.65;
  }

  fuellen(held, sprung) {
    const { wege, mitte } = this;
    const hoehe = held.position.y - GROUND;
    let dichte = 0;
    if (hoehe < HOCH && hoehe > -3 && held.nacht < 0.25) {
      this.ringe = wege.nahe(mitte.x, mitte.z, WEITE - 8);
      dichte = this.ringe.reduce((sum, r) => sum + (r.park ? 5 : r.dicht), 0);
    }
    const soll = Math.round(this.soll * min(1, dichte / 9));
    // Wer zu weit weg ist, wird woanders gebraucht. Überzählige gehen erst, wenn sie niemand mehr sieht
    this.leute = this.leute.filter((p, i) => {
      const weg = hypot(p.ort.x - mitte.x, p.ort.z - mitte.z);
      if (sprung || weg > WEITE + 12) return false;
      if (i < soll) return true;
      kugel.center.copy(p.ort);
      const fern = p.ort.distanceTo(this.auge);
      return fern < FERN && (fern < 20 || frustum.intersectsSphere(kugel));
    });
    if (!dichte) return;
    for (let k = sprung ? 900 : 24; k > 0 && this.leute.length < soll; k--) {
      const p = this.neu();
      let wahl = random() * dichte;
      const ring = this.ringe.find(r => (wahl -= r.park ? 5 : r.dicht) <= 0) ?? this.ringe[0];
      if (!this.setze(p, ring, random() * ring.lang, !sprung)) continue;
      this.leute.push(p);
      if (ring.park || random() > 0.14 || this.leute.length >= soll) continue;
      // Zu zweit: stehen beieinander und reden
      const n = this.neu();
      n.seite = clamp(p.seite + 0.05, 0, 1);
      if (!this.setze(n, ring, p.s + 0.95, !sprung)) continue;
      this.leute.push(n);
      for (const [a, b] of [[p, n], [n, p]]) { this.steh(a, 0); a.wart = 15 + p.wesen * 30; a.freund = b; }
    }
  }

  // ---------- Reaktionen ----------

  // Neue Geste, wenn der Rang reicht und noch jemand reagieren darf
  tu(p, tat, dauer, dann = null) {
    if (p.tat && RANG[p.tat] > RANG[tat]) return false;
    if (p.vorsicht > 0 && RANG[tat] < 2) return false;
    if (p.modus === 'queren' && RANG[tat] < 4) return false; // auf der Straße bleibt niemand stehen
    if (GESTEN.has(tat) && !GESTEN.has(p.tat) && this.gesten >= EINZELN) return false;
    if (GESTEN.has(tat) && !GESTEN.has(p.tat)) this.gesten++;
    Object.assign(p, { tat, rest: dauer, dann, alter: 0 });
    return true;
  }

  flieh(p, ort, dauer) {
    p.gefahr.copy(ort);
    if (p.tat === 'flucht' || p.tat === 'kauern') { p.rest = max(p.rest, dauer); return; }
    if (this.tu(p, 'flucht', dauer) && p.modus === 'stehen') p.modus = 'gehen';
    if (p.modus === 'hin') p.modus = 'heim';
    p.wende = 0;
    p.schreck = rand(0, 0.45); // nicht alle rennen im selben Augenblick los
  }

  // Schuss, Explosion, Gegner: wer es mitbekommt, läuft weg
  erschrick(ort, weite, dauer = 10) {
    for (const p of this.leute) {
      const weg = p.ort.distanceTo(ort);
      if (weg < weite) this.flieh(p, ort, dauer * rand(0.8, 1.2));
      if (weg < 2.2) this.springe(p, p.ort.x - ort.x, p.ort.z - ort.z, 5);
    }
  }

  freuen(ort, weite) {
    for (const p of this.leute) if (p.ort.distanceTo(ort) < weite) p.freude = 14;
  }

  // staerke ab 0.8: Faustlandung oder Aufprall
  gelandet(ort, staerke, held) {
    if (held.form === 'void') return;
    this.publikum = 15;
    this.kreis = [];
    const nah = this.leute.map(p => ({ p, weg: p.ort.distanceTo(ort) })).filter(n => n.weg < 25).sort((a, b) => a.weg - b.weg);
    for (const { p, weg } of nah) {
      p.satt = 0;
      if (staerke >= 0.8 && weg < 9) {
        if (this.tu(p, 'stolpern', 1.1, 'jubeln')) this.springe(p, p.ort.x - ort.x, p.ort.z - ort.z, 3.4);
      } else if (staerke >= 0.8 && p.wesen < 0.6) this.tu(p, 'jubeln', rand(2.5, 4), 'zuschauen');
      else this.zuschauen(p, held);
    }
  }

  zuschauen(p, held) {
    if (p.satt > 0 || p.vorsicht > 0 || held.form === 'void') return;
    const w = p.wesen;
    if (!this.tu(p, w < 0.36 ? 'winken' : w < 0.7 ? 'handy' : 'staunen', this.publikum + rand(-2, 2))) return;
    p.satt = PAUSE;
    if (p.modus === 'gehen' || p.modus === 'stehen') this.herankommen(p, held.position);
  }

  // Platz im Halbkreis suchen: erst nah, dann weiter hinten, nie auf der Avenue
  herankommen(p, ort) {
    const weg = hypot(p.ort.x - ort.x, p.ort.z - ort.z);
    if (this.kreis.length >= 9 || weg > 20) return;
    const winkel = atan2(p.ort.z - ort.z, p.ort.x - ort.x);
    for (const abstand of [NAH, 5, 6.2, 7.5]) {
      if (abstand > weg + 1.5) break;
      for (const seite of [0, 0.3, -0.3, 0.6, -0.6]) {
        const [x, z] = [ort.x + cos(winkel + seite) * abstand, ort.z + sin(winkel + seite) * abstand];
        if (this.kreis.some(k => hypot(k.x - x, k.z - z) < 1) || !this.wege.frei(x, z) || this.wege.fahrbahn(x, z) || !this.wege.linie(p.ort.x, p.ort.z, x, z)) continue;
        this.kreis.push({ x, z });
        p.ziel = { x, z };
        p.modus = 'hin';
        return;
      }
    }
  }

  // Zur Seite springen, aber nicht durch eine Wand
  springe(p, x, z, kraft) {
    if (p.schub > 0.15) return;
    const long = hypot(x, z) || 1;
    p.stoss.set(x / long, 0, z / long).multiplyScalar(kraft);
    p.schub = 0.45;
    if (p.modus === 'stehen' || p.modus === 'gehen') p.modus = 'heim';
  }

  denken(p, held, tief) {
    const { position, speed, flying } = held;
    const weg = hypot(p.ort.x - position.x, p.ort.z - position.z);
    const hoehe = position.y - p.ort.y;
    for (const g of this.gegner) if (hypot(g.x - p.ort.x, g.z - p.ort.z) < 32 && g.y - p.ort.y < 26) this.flieh(p, g, 6);
    if (held.nacht > 0.25) { this.flieh(p, position, 5); return; }
    if (!held.aktiv) return;
    if (held.form === 'void') { if (weg < 17 && hoehe < 15) this.flieh(p, position, 4); return; }
    if (tief && speed > 95 && weg < 50) { if (p.tat !== 'ducken' && p.geduckt < this.zeit) { p.geduckt = this.zeit + 6; this.tu(p, 'ducken', rand(1, 1.8)); } return; }
    if (tief && weg < 35 && speed > 6 && !p.tat && p.wesen > 0.8 && !(p.gezeigt > this.zeit)) { p.gezeigt = this.zeit + 14; this.tu(p, 'zeigen', rand(1.8, 3.4)); }
    if (!flying && this.publikum > 1 && weg < 22 && !p.tat) this.zuschauen(p, held);
    if (flying && speed > 8 && (p.tat === 'winken' || p.tat === 'handy' || p.tat === 'staunen')) p.rest = min(p.rest, rand(1, 3.5));
    if (p.freude > 0 && p.vorsicht <= 0 && !p.tat && this.tu(p, 'jubeln', rand(2.2, 3.8))) p.freude = 0;
  }

  // ---------- Bewegung ----------

  // Ein Stück auf dem Ring; liefert false, wenn es dort nicht weitergeht
  schritt(p, dt, tempo) {
    const s = p.s + p.dir * tempo * dt;
    const [hier, vorn] = [this.wege.spanne(p.ring, s), this.wege.spanne(p.ring, s + p.dir * 0.9)];
    if (!hier || !vorn) return false;
    const [lo, hi] = [max(hier[0], vorn[0]), min(hier[1], vorn[1])];
    const eng = hi < lo ? hier : [lo, hi];
    // Rechts halten, so kommt man aneinander vorbei
    const spur = p.dir > 0 ? 0.5 + p.seite * 0.5 : p.seite * 0.5;
    const d = clamp(eng[0] + spur * (eng[1] - eng[0]), p.d - tempo * dt * 0.8, p.d + tempo * dt * 0.8);
    p.s = s;
    p.d = clamp(d, hier[0], hier[1]);
    return true;
  }

  ecke(p) { // Nummer der Ecke, an der der Mensch gerade vorbeikommt
    const { ecken, lang } = p.ring;
    return ecken.findIndex(e => abs(((p.s - e + lang * 1.5) % lang) - lang / 2) < 0.6);
  }

  // Über die Straße? Bei Ampeln nur, solange die Autos noch lange genug Rot haben
  darf(p, link) {
    if (!link.avenue) return true;
    if (!link.signal) return false;
    const { farbe, rest } = this.wege.ampeln.phase(link.signal);
    return farbe === 'rot' && rest < 17.4 && rest > 18.5 / p.tempo;
  }

  hinueber(p, link) {
    const ziel = link.ring.ecken[link.ecke];
    const frei = this.wege.spanne(link.ring, ziel);
    if (!frei) return false;
    const d = frei[0] + p.seite * (frei[1] - frei[0]);
    link.ring.ort(ziel, d, o);
    if (!this.wege.linie(p.ort.x, p.ort.z, o.x, o.z, true)) return false;
    Object.assign(p, { modus: 'queren', ziel: { x: o.x, z: o.z, ring: link.ring, s: ziel, d }, link, wart: 0 });
    return true;
  }

  // Geradeaus zu p.ziel; liefert true, wenn angekommen
  hin(p, dt, tempo) {
    const [x, z] = [p.ziel.x - p.ort.x, p.ziel.z - p.ort.z];
    const weg = hypot(x, z);
    const k = min(1, tempo * dt / max(weg, 0.001));
    p.ort.x += x * k;
    p.ort.z += z * k;
    if (weg > 0.1) this.richte(p, blickZu(x, z), dt, 9);
    p.v = k < 1 ? tempo : 0;
    return k === 1;
  }

  richte(p, yaw, dt, wie = 7) { p.yaw += dreh(p.yaw, yaw) * (1 - Math.exp(-wie * dt)); }

  bewege(p, dt, held) {
    p.v = 0;
    if (p.schub > 0) {
      p.schub -= dt;
      const [x, z] = [p.ort.x + p.stoss.x * dt, p.ort.z + p.stoss.z * dt];
      if (this.wege.frei(x, z)) { p.ort.x = x; p.ort.z = z; }
      p.v = 2;
      return;
    }
    const flucht = p.tat === 'flucht';
    if (flucht && p.schreck > 0) { p.schreck -= dt; return; }
    const eile = flucht ? 3.6 + p.wesen * 1.6 : p.vorsicht > 0 ? p.tempo * 0.7 : p.tempo;
    if (p.modus === 'queren') {
      const { farbe, rest } = p.link.signal ? this.wege.ampeln.phase(p.link.signal) : {};
      const auto = p.link.avenue && this.wege.spuren.some(l => l.drivers.some(c => c.pace > 2 && abs(c.pos.z - p.ort.z) < 2 && (p.ort.x - c.pos.x) * l.way > 0 && abs(p.ort.x - c.pos.x) < 9 + c.half.x));
      if (this.hin(p, dt, auto || (p.link.avenue && (farbe !== 'rot' || rest < 3)) ? max(eile, 3.4) : eile)) {
        Object.assign(p, { ring: p.ziel.ring, s: p.ziel.s, d: p.ziel.d, modus: 'gehen', dir: random() < 0.5 ? -1 : 1, halt: p.ziel.s });
      }
      return;
    }
    if (p.modus === 'heim') { // zurück auf den Gehweg
      p.ring.ort(p.s, p.d, o);
      p.ziel = { x: o.x, z: o.z };
      if (p.tat && !flucht) return;
      if (this.hin(p, dt, max(eile, 1.2))) p.modus = 'gehen';
      return;
    }
    if (flucht) { this.renne(p, dt, eile); return; }
    if (p.modus === 'hin' && p.tat) {
      if (p.ziel && this.hin(p, dt, 1.9)) p.ziel = null;
      return;
    }
    if (p.modus === 'hin') { p.modus = 'heim'; return; }
    if (p.tat) return;
    if (p.modus === 'stehen') {
      if ((p.wart -= dt) <= 0) { p.modus = 'gehen'; p.freund = null; }
      return;
    }
    if (p.modus === 'warten') {
      const link = p.ring.links[p.eck]?.[p.wahl];
      if (link && this.darf(p, link) && (p.wart -= dt) <= 0 && this.hinueber(p, link)) return;
      if (!link || (p.geduld -= dt) < 0) p.modus = 'gehen';
      return;
    }

    // Alltag: weitergehen, manchmal abbiegen oder stehen bleiben
    const eck = this.ecke(p);
    if (eck >= 0 && p.eck !== eck) {
      p.eck = eck;
      const links = p.ring.links[eck].filter(l => !l.avenue || l.signal);
      if (links.length && random() < 0.62) {
        p.wahl = p.ring.links[eck].indexOf(pick(links));
        Object.assign(p, { modus: 'warten', wart: rand(0, 1.2), geduld: 50 });
        return;
      }
    } else if (eck < 0) p.eck = -1;
    if (!this.schritt(p, dt, eile)) { if (p.wende > this.zeit) this.steh(p, 3); p.dir *= -1; p.wende = this.zeit + 0.6; return; }
    p.v = eile;
    p.ring.ort(p.s, p.d, o);
    p.ort.x = o.x;
    p.ort.z = o.z;
    this.richte(p, blickZu(o.nz * p.dir, -o.nx * p.dir), dt, 6);
    if (eck < 0 && random() < dt * (p.ring.park ? 0.012 : 0.02)) this.steh(p, rand(4, 12));
  }

  // Auf dem Gehweg von der Gefahr weg, an Ecken auch über die Straße
  renne(p, dt, tempo) {
    if (p.modus !== 'gehen') p.modus = 'gehen';
    const { ring, gefahr } = p;
    const fern = (r, s, d) => { r.ort(s, d, o); return hypot(o.x - gefahr.x, o.z - gefahr.z); };
    if ((p.wende -= dt) <= 0) {
      p.wende = 0.8;
      const [vor, zurueck] = [1, -1].map(dir => fern(ring, p.s + dir * 5, p.d));
      p.dir = vor > zurueck ? 1 : -1;
      p.gefangen = max(vor, zurueck) < fern(ring, p.s, p.d) - 0.5; // zurück ginge es nur an der Gefahr vorbei
    }
    const eck = this.ecke(p);
    if (eck >= 0) {
      const jetzt = fern(ring, p.s, p.d);
      const link = p.ring.links[eck].map(l => ({ l, weit: fern(l.ring, l.ring.ecken[l.ecke], 0) })).filter(n => n.weit > jetzt + 5).sort((a, b) => b.weit - a.weit)[0];
      if (link && this.hinueber(p, link.l)) return;
    }
    if (p.gefangen || !this.schritt(p, dt, tempo)) { p.tat = 'kauern'; return; }
    p.v = tempo;
    ring.ort(p.s, p.d, o);
    p.ort.x = o.x;
    p.ort.z = o.z;
    this.richte(p, blickZu(o.nz * p.dir, -o.nx * p.dir), dt, 12);
  }

  // Niemand steht ineinander, Figur und Autos macht man Platz
  platz(p, i, dt, held) {
    for (let k = i + 1; k < this.leute.length; k++) {
      const n = this.leute[k];
      const [x, z] = [p.ort.x - n.ort.x, p.ort.z - n.ort.z];
      if (abs(x) > 0.55 || abs(z) > 0.55) continue;
      const weg = hypot(x, z) || 0.01;
      if (weg > 0.55) continue;
      const k2 = min(0.5, dt * 5) * (0.55 - weg) / weg * 0.5;
      for (const [a, m] of [[p, 1], [n, -1]]) {
        const [ax, az] = [a.ort.x + x * k2 * m, a.ort.z + z * k2 * m];
        if (!this.wege.frei(ax, az, 0.25)) continue;
        a.ort.x = ax;
        a.ort.z = az;
        if (a.modus === 'gehen' && a.v) { a.ring.ort(a.s, a.d, o); a.d += clamp((ax - o.x) * o.nx + (az - o.z) * o.nz, -0.05, 0.05); }
      }
    }
    if (!held.aktiv) return;
    const { position, velocity, speed } = held;
    const [x, z, y] = [p.ort.x - position.x, p.ort.z - position.z, position.y - p.ort.y];
    const weg = hypot(x, z);
    if (y < 2.4 && y > -1.5 && weg < (speed > 4 ? 1.8 : 0.9)) {
      // Quer zur Laufrichtung ausweichen, sonst geradewegs weg
      const quer = speed > 4 ? sign(velocity.x * z - velocity.z * x) || 1 : 0;
      this.springe(p, quer ? -velocity.z * quer : x, quer ? velocity.x * quer : z, speed > 4 ? 4.5 : 1.8);
    }
    for (const c of this.wege.world.city.traffic.loose) {
      if (c.asleep || abs(c.pos.x - p.ort.x) > 6 || abs(c.pos.z - p.ort.z) > 6 || c.pos.y > p.ort.y + 4) continue;
      const nah = hypot(c.pos.x - p.ort.x, c.pos.z - p.ort.z);
      if (nah < c.half.x + 1.4) this.springe(p, p.ort.x - c.pos.x, p.ort.z - c.pos.z, 6);
    }
  }

  // ---------- Haltung ----------

  haltung(p, dt, held, tief) {
    const { position } = held;
    const t = this.zeit + p.takt;
    const [x, y, z] = [position.x - p.ort.x, position.y - p.ort.y - 1.6 * p.hoch, position.z - p.ort.z];
    const weg = hypot(x, z);
    const zuschauer = p.tat && GESTEN.has(p.tat);
    const sieht = held.aktiv && p.tat !== 'flucht' && (zuschauer || (weg < 38 && (tief || weg < 14)) || p.vorsicht > 0);
    if (zuschauer && p.v < 0.1) this.richte(p, blickZu(x, z), dt, 5);
    else if (p.modus === 'stehen' && !p.tat) {
      if (p.freund) this.richte(p, blickZu(p.freund.ort.x - p.ort.x, p.freund.ort.z - p.ort.z), dt, 4);
      else { p.ring.ort(p.s, p.d, o); this.richte(p, p.fenster ? blickZu(-o.nx, -o.nz) : blickZu(o.nx, o.nz), dt, 4); }
    }
    let [dreht, nickt] = [sin(t * 0.37) * 0.25, 0];
    if (sieht) {
      const winkel = dreh(p.yaw, blickZu(x, z));
      dreht = abs(winkel) > 2.2 ? 0 : clamp(winkel, -1.25, 1.25);
      nickt = clamp(atan2(y, weg), -0.5, 1);
    }
    if (p.tat === 'handy') nickt = min(nickt, 0.35) - 0.12;
    p.kopf = damp(p.kopf, dreht, 6, dt);
    p.nick = damp(p.nick, nickt, 6, dt);

    // Ziel der Gelenke: Hüfte l r, Knie l r, Arm vor l r, Arm seitlich l r, Ellbogen l r, vorbeugen, absenken
    const atem = sin(t * 1.6) * 0.04;
    let ziel = [0, 0, 0.03, 0.03, atem, -atem, 0.09, 0.09, 0.14, 0.14, 0, 0];
    let zaeh = 9;
    if (p.v > 0.2) {
      const rennt = smoothstep(p.v, 2.2, 3.6);
      const weit = 0.4 + 0.38 * rennt;
      p.lauf += dt * p.v * 1.87 / weit / p.hoch;
      const [a, b] = [sin(p.lauf), cos(p.lauf)];
      const arm = 0.34 + 0.5 * rennt;
      const traegt = p.teile & TEILE.tasche ? 0.25 : 1;
      ziel = [a * weit, -a * weit, 0.1 + max(0, b) * (0.75 + rennt * 0.75), 0.1 + max(0, -b) * (0.75 + rennt * 0.75), -a * arm * traegt, a * arm, 0.09, 0.09, 0.2 + rennt * 1.3 * traegt, 0.2 + rennt * 1.3, 0.03 + rennt * 0.2, 0.02 + abs(a) * 0.035];
      zaeh = 26;
    }
    const steht = p.v <= 0.2;
    switch (p.tat) {
      case 'winken': ziel[7] = 2.55 + sin(t * 8) * 0.28; ziel[5] = 0.1; ziel[9] = 0.35; break;
      case 'zeigen': ziel[5] = clamp(PI / 2 + atan2(y, weg), 1.2, 2.9); ziel[7] = 0.02; ziel[9] = 0.05; break;
      case 'handy': ziel[4] = 0.95; ziel[5] = 1.05 + p.nick * 0.5; ziel[6] = ziel[7] = -0.12; ziel[8] = ziel[9] = 0.62; break;
      case 'staunen': if (p.wesen > 0.86) { ziel[4] = ziel[5] = 0.55; ziel[6] = ziel[7] = -0.2; ziel[8] = ziel[9] = 1.5; } break;
      case 'jubeln': {
        const huepf = steht ? abs(sin(t * 6)) : 0;
        ziel[4] = ziel[5] = 0.25; ziel[6] = 2.65 + sin(t * 9) * 0.2; ziel[7] = 2.65 - sin(t * 9) * 0.2; ziel[8] = ziel[9] = 0.25;
        ziel[11] = -huepf * 0.16; ziel[2] = ziel[3] = 0.15 + (1 - huepf) * 0.2; ziel[0] = ziel[1] = 0.1; zaeh = 14;
        break;
      }
      case 'ducken': case 'kauern': {
        const tief2 = p.tat === 'kauern' ? 1.12 : 0.92;
        ziel = [tief2, tief2, tief2 * 2, tief2 * 2, 2.5, 2.5, 0.35, 0.35, 1.7, 1.7, 0.62, 1.3 * (1 - cos(tief2)) * 0.94];
        zaeh = 13;
        break;
      }
      case 'stolpern': ziel[4] = 0.7 + sin(t * 13) * 0.5; ziel[5] = 0.7 - sin(t * 11) * 0.5; ziel[6] = ziel[7] = 1.1; ziel[8] = ziel[9] = 0.4; ziel[10] = -0.3; break;
      default:
        if (p.modus === 'stehen' && p.freund && steht) { // beim Reden gehen die Hände mit
          const redet = sin(this.zeit * 0.6 + p.freund.takt + p.takt) * (p.takt > p.freund.takt ? 1 : -1) > 0;
          if (redet) { ziel[5] = 0.5 + sin(t * 3.1) * 0.25; ziel[9] = 1.1 + sin(t * 4.3) * 0.3; }
        } else if (p.tat === 'flucht' && steht) { ziel[4] = ziel[5] = 0.8; ziel[8] = ziel[9] = 1.6; ziel[10] = -0.12; }
    }
    const k = 1 - Math.exp(-zaeh * dt);
    for (let i = 0; i < 12; i++) p.pose[i] += (ziel[i] - p.pose[i]) * k;
  }

  zeichne() {
    for (const mesh of this.meshes) mesh.count = 0;
    for (const p of this.leute) {
      const nah = p.ort.distanceTo(this.auge) < FEIN;
      const mesh = nah ? this.nah : this.fern;
      const i = mesh.count++;
      const { beine, arme, oben, rest, farben } = mesh.geometry.attributes;
      const a = p.pose;
      mesh.setMatrixAt(i, matrix.compose(p.ort, q.setFromAxisAngle(UP, p.yaw), size.set(p.breit, p.hoch, p.breit)));
      beine.setXYZW(i, a[0], a[1], a[2], a[3]);
      arme.setXYZW(i, a[4], a[5], a[6], a[7]);
      oben.setXYZW(i, a[8], a[9], p.kopf, p.nick);
      rest.setXYZW(i, a[10], a[11], (p.teile & ~TEILE.handy) | (p.tat === 'handy' ? TEILE.handy : 0), p.bunt);
      farben.setXYZW(i, ...p.farben);
    }
    for (const mesh of this.meshes) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      for (const name of ['beine', 'arme', 'oben', 'rest', 'farben']) mesh.geometry.attributes[name].needsUpdate = true;
    }
  }

  // held: siehe leben.js; gegner: Orte, vor denen man wegläuft
  update(dt, held, kamera, gegner = []) {
    this.auge = kamera.position;
    if (!dt) return;
    this.zeit += dt;
    this.gegner = gegner;
    const { position, speed, flying } = held;
    const sprung = hypot(position.x - this.mitte.x, position.z - this.mitte.z) > 70 || (this.mitte.y - GROUND > HOCH) !== (position.y - GROUND > HOCH);
    this.mitte.copy(position);
    kamera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    this.fuellen(held, sprung);

    const tief = flying && position.y - GROUND < 32;
    this.ruht = !flying && speed < 1.5 && held.aktiv ? this.ruht + dt : 0;
    this.publikum = max(0, this.publikum - dt);
    if (this.ruht > 1.2 && this.ruht - dt <= 1.2 && !this.publikum) { this.publikum = 15; this.kreis = []; }
    this.gesten = this.leute.reduce((sum, p) => sum + (GESTEN.has(p.tat) ? 1 : 0), 0);

    const { traffic } = this.wege.world.city;
    traffic.leute = [];
    this.leute.forEach((p, i) => {
      p.satt = max(0, p.satt - dt);
      p.freude = max(0, p.freude - dt);
      p.vorsicht = p.tat === 'flucht' || p.tat === 'kauern' ? 6 : max(0, p.vorsicht - dt);
      if (p.tat && (p.rest -= dt) <= 0) {
        const { tat, dann } = p;
        p.tat = p.dann = null;
        if (tat === 'stolpern' && dann) this.tu(p, dann, rand(2.5, 4), 'zuschauen');
        else if (dann === 'zuschauen' && this.publikum > 2) this.zuschauen(p, held);
      }
      if ((p.denk -= dt) <= 0) { p.denk = rand(0.15, 0.3); this.denken(p, held, tief); }
      this.bewege(p, dt, held);
      this.platz(p, i, dt, held);
      if (p.v || p.schub > 0) p.ort.y = damp(p.ort.y, this.wege.boden(p.ort.x, p.ort.z), 14, dt);
      this.haltung(p, dt, held, tief);
      if (p.modus === 'queren' && p.link.avenue) traffic.leute.push(p);
    });
    this.zeichne();
  }
}
