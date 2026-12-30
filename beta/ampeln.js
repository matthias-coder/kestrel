// ampeln.js – Ampeln an den Avenues: Mast mit Ausleger über der Fahrspur, Licht für Autos und Fußgänger.
// Autos halten in traffic.js, Menschen in menge.js
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { broadwayDistance } from './city.js';

export const [GRUEN, GELB, ROT] = [22, 3, 18];
const RUNDE = GRUEN + GELB + ROT;
const WELLE = 11;          // m/s der grünen Welle
export const LINIE = 7.2;  // so weit vor der Mitte der Kreuzung ist Schluss
const MAST = [9, 8];       // vom Kreuzungspunkt aus, längs und quer zur Avenue
const HOCH = 5.6;

const AUS = new THREE.Color(0x16130f);
const LICHT = { rot: new THREE.Color(3.2, 0.32, 0.2), gelb: new THREE.Color(3, 1.7, 0.2), gruen: new THREE.Color(0.25, 2.6, 1.0), geh: new THREE.Color(2.2, 2.3, 2.4), steh: new THREE.Color(2.8, 0.75, 0.2) };

export class Ampeln {
  // blocks: Häuserblöcke aus dem Stadtplan; start, takt, avenue: Raster der Straßen
  constructor(world, group, blocks, ground, { start, takt, avenue }) {
    this.zeit = 0;
    this.avenue = avenue;
    const da = new Set(blocks.filter(b => !b.angle).map(b => `${b.x},${b.z}`));
    this.list = [];
    for (let i = 2; start + i * takt < 780; i += 2) for (let row = -3; row <= 3; row++) {
      const [x, z] = [start + i * takt, row * avenue];
      const ecken = [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => da.has(`${x + a * takt / 2},${z + b * avenue / 2}`));
      const steht = [1, -1].every(way => broadwayDistance(x + way * MAST[0], z + way * MAST[1]) > 8.5)
        && !world.boxes.some(b => b.bottom < ground + HOCH && b.top > ground + 1 && Math.hypot(x - b.x, z - b.z) < 60 && [1, -1].some(way => world.insideBox(b, x + way * MAST[0], z + way * MAST[1])));
      // Avenues abwechselnd: Die Welle läuft wie in New York nur in eine Richtung
      if (ecken && steht) this.list.push({ x, z, row, start: ((row % 2 ? -x : x) / WELLE % RUNDE + RUNDE) % RUNDE });
    }
    this.map = new Map(this.list.map(s => [`${s.x},${s.row}`, s]));
    this.rows = new Map();
    for (const s of this.list) this.rows.set(s.row, [...this.rows.get(s.row) ?? [], s]);

    const iron = new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 0.6, metalness: 0.4 });
    const gelb = new THREE.MeshStandardMaterial({ color: 0xb98a1c, roughness: 0.6 });
    const kasten = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const rohr = (a, b, h, x, y, z) => new THREE.CylinderGeometry(a, b, h, 10).translate(x, y, z);
    // Mast am Ursprung, der Ausleger zeigt nach -z über die Spur, das Licht nach -x zu den kommenden Autos
    const mast = merge([rohr(0.09, 0.13, HOCH + 0.5, 0, HOCH / 2 + 0.25, 0), rohr(0.2, 0.24, 0.5, 0, 0.25, 0), rohr(0.05, 0.07, 4.3, 0, 0, 0).rotateX(Math.PI / 2).translate(0, HOCH + 0.2, -2.1)]);
    const kopf = merge([kasten(0.3, 1.12, 0.4, 0, HOCH - 0.42, -4), kasten(0.24, 0.4, 0.36, -0.2, 2.6, 0), ...[0, 1, 2].map(n => kasten(0.16, 0.03, 0.32, -0.23, HOCH + 0.09 - n * 0.34, -4))]);
    const paare = this.list.flatMap(s => [1, -1].map(way => ({ s, way, x: s.x + way * MAST[0], z: s.z + way * MAST[1], turn: way > 0 ? 0 : Math.PI })));
    this.paare = paare;
    const matrix = new THREE.Matrix4();
    const viele = (geometry, material, count, put) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      for (let i = 0; i < count; i++) { put(i, matrix); mesh.setMatrixAt(i, matrix); }
      mesh.computeBoundingSphere();
      group.add(mesh);
      return mesh;
    };
    for (const [geometry, material] of [[mast, iron], [kopf, gelb]]) {
      const mesh = viele(geometry, material, paare.length, (i, m) => m.makeRotationY(paare[i].turn).setPosition(paare[i].x, ground, paare[i].z));
      mesh.castShadow = mesh.receiveShadow = true;
    }
    // Vier Lichter je Mast: rot, gelb, grün und das Zeichen für Fußgänger
    const lampe = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14).rotateZ(Math.PI / 2);
    this.lampen = viele(lampe, new THREE.MeshBasicMaterial(), paare.length * 4, (i, m) => {
      const { x, z, way } = paare[i >> 2];
      const n = i % 4;
      const [out, up, side] = n < 3 ? [-0.17, HOCH - 0.08 - n * 0.34, -4] : [-0.33, 2.6, 0];
      m.makeTranslation(x + way * out, ground + up, z + way * side);
    });
    for (let i = 0; i < paare.length * 4; i++) this.lampen.setColorAt(i, AUS);
    this.zeigt = paare.map(() => '');
    for (const { x, z, way } of paare) {
      world.towers.push({ x, z, radius: 0.24, foot: 0.24, tip: 0.24, base: ground - 1, top: ground + 0.5 }, { x, z, radius: 0.13, foot: 0.13, tip: 0.09, base: ground, top: ground + HOCH + 0.5 });
      world.boxes.push(
        { x, z: z - way * 2.1, angle: 0, hx: 0.07, hz: 2.15, bottom: ground + HOCH + 0.13, top: ground + HOCH + 0.27 },
        { x, z: z - way * 4, angle: 0, hx: 0.17, hz: 0.2, bottom: ground + HOCH - 0.98, top: ground + HOCH + 0.14 },
        { x: x - way * 0.2, z, angle: 0, hx: 0.13, hz: 0.18, bottom: ground + 2.4, top: ground + 2.8 },
      );
    }
    this.update(0);
  }

  at(x, row) { return this.map.get(`${x},${row}`); }

  // rest: Sekunden bis zum Wechsel. Rot gilt für die Autos, dann gehen die Menschen
  phase(signal) {
    const t = (this.zeit - signal.start + RUNDE * 1000) % RUNDE;
    if (t < GRUEN) return { farbe: 'gruen', rest: GRUEN - t };
    if (t < GRUEN + GELB) return { farbe: 'gelb', rest: GRUEN + GELB - t };
    return { farbe: 'rot', rest: RUNDE - t };
  }

  // Freie Strecke bis zur nächsten Haltelinie; front: vordere Stoßstange, pace: Tempo
  halt(row, way, front, pace) {
    let free = Infinity;
    for (const s of this.rows.get(row) ?? []) {
      const ahead = (s.x - way * LINIE - front) * way;
      if (ahead < -0.6 || ahead > 45 || ahead > free) continue;
      const { farbe } = this.phase(s);
      if (farbe === 'rot' || (farbe === 'gelb' && ahead > pace * pace / 14 + 2)) free = ahead;
    }
    return free;
  }

  update(dt) {
    this.zeit += dt;
    let neu = false;
    this.paare.forEach(({ s }, i) => {
      const { farbe, rest } = this.phase(s);
      const geh = farbe === 'rot' && (rest > 6 || rest % 1 > 0.5); // am Ende blinkt es
      const zeigt = farbe + geh;
      if (this.zeigt[i] === zeigt) return;
      this.zeigt[i] = zeigt;
      neu = true;
      ['rot', 'gelb', 'gruen'].forEach((name, n) => this.lampen.setColorAt(i * 4 + n, name === farbe ? LICHT[name] : AUS));
      this.lampen.setColorAt(i * 4 + 3, geh ? LICHT.geh : farbe === 'rot' ? AUS : LICHT.steh);
    });
    if (neu) this.lampen.instanceColor.needsUpdate = true;
  }
}
