// wege.js – Wegenetz für Fußgänger: Ringe auf den Gehwegen um jeden Block, die Runde im Central Park und Übergänge an den Ecken.
// Eine Stelle ist (Ring, s, d): s läuft in Metern um den Ring, d zeigt vom Haus zur Straße
import { BROADWAY, GROUND, LAKES, PARK, broadwayDistance, inland } from './city.js';

const KOERPER = 0.32;      // halbe Breite eines Menschen samt Luft
const RASTER = 0.5;        // so dicht wird der freie Streifen gemessen
const [INNEN, AUSSEN] = [-0.9, 1.3]; // Grenzen für d: Hauswand und Bordstein
const DOWNTOWN = 40;       // Abstand der Blöcke im gedrehten Raster
const RUNDE = { x: (PARK.x0 + PARK.x1) / 2, z: (PARK.z0 + PARK.z1) / 2, a: 152, b: 34 };
const TIEF = 8;            // halbe Breite einer Avenue mit etwas Rand

class Ring {
  constructor(block) {
    Object.assign(this, { block, x: block.x, z: block.z, hu: block.w / 2, hv: block.d / 2, cos: Math.cos(block.angle), sin: Math.sin(block.angle) });
    this.lang = 2 * (block.w + block.d);
    this.ecken = [0, block.w, block.w + block.d, 2 * block.w + block.d];
    this.weite = Math.hypot(this.hu, this.hv) + 2;
    this.dicht = block.homes ? 0.3 : 1;
    this.links = [];
  }

  // out bekommt x, z und nach außen zeigend nx, nz
  ort(s, d, out) {
    const { hu, hv, ecken, lang } = this;
    s = ((s % lang) + lang) % lang;
    const side = s < ecken[1] ? 0 : s < ecken[2] ? 1 : s < ecken[3] ? 2 : 3;
    const t = s - ecken[side];
    let [u, v, nu, nv] = side === 0 ? [(t - hu) * (hu + d) / hu, hv + d, 0, 1] : side === 1 ? [hu + d, (hv - t) * (hv + d) / hv, 1, 0]
      : side === 2 ? [(hu - t) * (hu + d) / hu, -hv - d, 0, -1] : [-hu - d, (t - hv) * (hv + d) / hv, -1, 0];
    out.x = this.x + u * this.cos + v * this.sin;
    out.z = this.z - u * this.sin + v * this.cos;
    out.nx = nu * this.cos + nv * this.sin;
    out.nz = -nu * this.sin + nv * this.cos;
    return out;
  }
}

class Parkrunde {
  constructor() {
    Object.assign(this, RUNDE, { ecken: [], links: [], weite: RUNDE.a + 4, dicht: 2.5, park: true });
    this.stellen = [0];
    for (let i = 1; i <= 400; i++) {
      const [p, q] = [i - 1, i].map(n => n / 200 * Math.PI);
      this.stellen.push(this.stellen[i - 1] + Math.hypot((Math.cos(p) - Math.cos(q)) * this.a, (Math.sin(p) - Math.sin(q)) * this.b));
    }
    this.lang = this.stellen[400];
  }

  ort(s, d, out) {
    s = ((s % this.lang) + this.lang) % this.lang;
    let [lo, hi] = [0, 400];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.stellen[mid] <= s) lo = mid; else hi = mid; }
    const angle = (lo + (s - this.stellen[lo]) / (this.stellen[hi] - this.stellen[lo])) / 200 * Math.PI;
    const [nx, nz] = [Math.cos(angle) * this.b, Math.sin(angle) * this.a];
    const long = Math.hypot(nx, nz);
    out.nx = nx / long;
    out.nz = nz / long;
    out.x = this.x + Math.cos(angle) * this.a + out.nx * d;
    out.z = this.z + Math.sin(angle) * this.b + out.nz * d;
    return out;
  }
}

const o = {};

export class Wege {
  constructor(world) {
    this.world = world;
    const { plan, traffic, ampeln } = world.city;
    this.spuren = traffic.lanes;
    this.ampeln = ampeln;
    this.ringe = plan.blocks.filter(b => inland(b.x, b.z) > 12).map(b => new Ring(b));
    const key = (x, z) => `${Math.round(x)},${Math.round(z)}`;
    const da = new Map(this.ringe.map(r => [key(r.x, r.z), r]));
    // Übergänge: je Ecke geradeaus in beide Richtungen
    for (const r of this.ringe) {
      const grid = !r.block.angle;
      const [pu, pv] = grid ? [42, 52] : [DOWNTOWN, DOWNTOWN];
      r.links = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([su, sv], ecke) => [[su * pu, 0], [0, sv * pv]].map(([u, v], quer) => {
        const [x, z] = [r.x + u * r.cos + v * r.sin, r.z - u * r.sin + v * r.cos];
        const ring = [0, 1, -1].flatMap(a => [0, 1, -1].map(b => da.get(key(x + a, z + b)))).find(n => n && n.block.angle === r.block.angle);
        if (!ring) return null;
        const avenue = grid && quer === 1;
        return { ring, ecke: quer ? 3 - ecke : [1, 0, 3, 2][ecke], avenue, signal: avenue ? ampeln.at(r.x + su * 21, Math.round((r.z + sv * 26) / 52)) : null };
      }).filter(Boolean));
    }
    this.ringe.push(new Parkrunde());
  }

  // Ist hier Platz für einen Menschen, der auf dem Boden steht?
  frei(x, z, rand = KOERPER, near = this.world.near(x, z)) {
    for (const b of near.boxes) {
      if (b.bottom > GROUND + 1.95 || b.top < GROUND + 0.45) continue;
      const p = this.world.toBox(b, x, z);
      if (Math.abs(p.x) < b.hx + rand && Math.abs(p.z) < b.hz + rand) return false;
    }
    for (const t of near.towers) if (t.base < GROUND + 1.95 && t.top > GROUND + 0.45 && Math.hypot(x - t.x, z - t.z) < t.radius + rand) return false;
    for (const s of near.solids) if (s.bottom < GROUND + 1.95 && s.top > GROUND + 0.45 && Math.hypot(x - s.x, z - s.z) < s.reach + rand) return false;
    return inland(x, z) > 7 && !LAKES.some(([a, b, c, d]) => ((x - a) / c) ** 2 + ((z - b) / d) ** 2 < 1);
  }

  // Fahren hier Autos?
  fahrbahn(x, z) {
    return this.spuren.some(l => x > l.x0 - 4 && x < l.x0 + l.span + 4 && Math.abs(z - (l.z - l.way * 4)) < TIEF);
  }

  boden(x, z) { return this.world.floorAt(x, z, GROUND + 0.6); }

  // Gerade Strecke ohne Hindernis, auf Wunsch auch ohne Fahrbahn
  linie(ax, az, bx, bz, strasse = false) {
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4);
    for (let i = 1; i <= count; i++) {
      const [x, z] = [ax + (bx - ax) * i / count, az + (bz - az) * i / count];
      if (!this.frei(x, z) || (!strasse && this.fahrbahn(x, z))) return false;
    }
    return true;
  }

  // Freier Streifen je halber Meter, gemessen beim ersten Betreten
  vermessen(ring) {
    const count = Math.ceil(ring.lang / RASTER);
    ring.lo = new Float32Array(count);
    ring.hi = new Float32Array(count).fill(-9);
    const broadway = !ring.park && BROADWAY.length && broadwayDistance(ring.x, ring.z) < ring.weite + 8;
    for (let i = 0; i < count; i++) {
      let from = null;
      for (let d = INNEN; d <= AUSSEN + 0.21; d += 0.1) {
        ring.ort(i * ring.lang / count, d, o);
        const ok = d <= AUSSEN + 0.05 && this.frei(o.x, o.z) && !(broadway && broadwayDistance(o.x, o.z) < 7.2);
        if (ok) from ??= d;
        else if (from !== null) {
          if (d - 0.1 - from > ring.hi[i] - ring.lo[i]) { ring.lo[i] = from; ring.hi[i] = d - 0.1; }
          from = null;
        }
      }
    }
  }

  // [von, bis] für d an dieser Stelle oder null, wenn dort kein Durchkommen ist
  spanne(ring, s) {
    if (!ring.lo) this.vermessen(ring);
    const { length } = ring.lo;
    const k = (((s % ring.lang) + ring.lang) % ring.lang) / ring.lang * length;
    const [i, j] = [Math.floor(k) % length, Math.ceil(k) % length];
    const [lo, hi] = [Math.max(ring.lo[i], ring.lo[j]), Math.min(ring.hi[i], ring.hi[j])];
    return hi >= lo ? [lo, hi] : null;
  }

  nahe(x, z, weite) { return this.ringe.filter(r => Math.hypot(r.x - x, r.z - z) < weite + r.weite); }
}
