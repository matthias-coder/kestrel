// fassaden.js – echte Bauteile an den Häusern: Gesimse, Fensterbänke, Feuertreppen, Balkone, Markisen, Klimageräte, dazu
// Laternen und Hydranten. Alles folgt aus dem Stadtplan und einem festen Zufall. Feine Teile entstehen erst, wenn die Figur
// in die Nähe kommt, und verschwinden wieder
import * as THREE from 'three';
import { weathered } from './surfaces.js';

const { floor, max, min, abs, cos, sin, PI, hypot } = Math;
const fract = x => x - floor(x);
// Reichweite, Kachelgröße, Schatten. Grobe Teile formen die Umrisse der Stadt
const TIERS = { grob: { reach: 750, cell: 260 }, fein: { reach: 300, cell: 110 }, nah: { reach: 105, cell: 55 } };
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const IRON = 0x2b2a2e;

export const houseSeed = (x, z) => fract(x * 0.137 + z * 0.291);

// Fensterraster eines Hauses, gleich gerechnet wie im Shader facadeMaterial
export function windowGrid(kind, wide, tall, seed) {
  const curtain = kind === 2, wood = kind === 3;
  const cols = max(1, floor(wide / (curtain ? 1.9 : wood ? 2.9 : 2.5 + fract(seed * 5.1) * 0.7) + 0.5));
  const rows = max(1, floor(tall / (wood ? 2.5 : 3.5) + 0.5));
  const room = [wide / cols, tall / rows];
  const half = wood ? [0.55, 0.62] : [0.5 + 0.3 * fract(seed * 3.7), 0.78 + 0.24 * fract(seed * 9.1)];
  return { cols, rows, room, half: half.map((h, i) => min(h, room[i] * 0.5 - 0.12)) };
}

export class Fassaden {
  constructor(world, group, plan, kindOf, ground) {
    Object.assign(this, { group, chunks: new Map(), queue: [], wait: 0, share: 1 });
    this.cube = new THREE.BoxGeometry(1, 1, 1);
    this.materials = {
      stein: weathered(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), 0.7),
      eisen: weathered(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.6 }), 0.5),
      licht: new THREE.MeshBasicMaterial({ color: 0xffdcae }),
    };
    this.solid = (x, z, w, d, bottom, top, angle) => world.boxes.push({ x, z, angle, hx: w / 2, hz: d / 2, bottom, top });
    this.round = (x, z, radius, base, top) => world.towers.push({ x, z, radius, foot: radius, tip: radius, base, top });
    let seed = 29;
    this.chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // Nachbarn in Kacheln, um freie Seiten zu finden
    const cells = new Map();
    const key = (x, z) => floor(x / 40) * 1000 + floor(z / 40);
    for (const b of plan.buildings) { const k = key(b.x, b.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
    this.taken = (x, z, y, self) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of cells.get(key(x + i * 40, z + j * 40)) ?? []) {
        if (b === self || b.y0 > y || b.y1 < y) continue;
        const [dx, dz, c, s] = [x - b.x, z - b.z, cos(b.angle), sin(b.angle)];
        if (abs(dx * c - dz * s) < b.w / 2 && abs(dx * s + dz * c) < b.d / 2) return true;
      }
      return false;
    };
    const tint = new THREE.Color();
    plan.buildings.forEach(b => this.house(b, kindOf(b), ground, tint));
    for (const block of plan.blocks) this.street(block, ground);
  }

  // Teil anmelden. u quer zur Seite, v entlang nach außen: siehe frame()
  part(tier, material, x, y, z, w, h, d, angle, color, roll = 0, pitch = 0) {
    const { cell } = TIERS[tier];
    const [i, j] = [floor(x / cell), floor(z / cell)];
    const id = `${tier}${i},${j}`;
    let chunk = this.chunks.get(id);
    if (!chunk) this.chunks.set(id, chunk = { tier, x0: i * cell, z0: j * cell, cell, parts: { stein: [], eisen: [], licht: [] }, lazy: [], meshes: null });
    chunk.parts[material].push([x, y, z, w, h, d, angle, color, roll, pitch]);
  }

  // Koordinaten an einer Hausseite: along läuft wie im Shader, out zeigt nach außen
  frame(b, [nu, nv]) {
    const [c, s] = [cos(b.angle), sin(b.angle)];
    const wide = nu ? b.d : b.w;
    const deep = (nu ? b.w : b.d) / 2;
    const turn = b.angle + (nu ? (nu > 0 ? PI / 2 : -PI / 2) : nv > 0 ? 0 : PI);
    const flip = nu > 0 ? -1 : nu < 0 ? 1 : nv > 0 ? 1 : -1; // Drehrichtung des Bauteils gegen along
    const at = (along, out) => {
      const [u, v] = nu ? [nu * (deep + out), along] : [along, nv * (deep + out)];
      return [b.x + u * c + v * s, b.z - u * s + v * c];
    };
    return { wide, turn, at, flip };
  }

  house(b, kind, ground, tint) {
    const street = b.y0 === ground;
    const height = b.y1 - b.y0;
    const seed = houseSeed(b.x, b.z);
    const { chance } = this;
    const wall = tint.setHex(b.color).getHex();
    const light = tint.setHex(b.color).multiplyScalar(1.3).addScalar(0.02).getHex();
    if (kind === 4) return;
    let stair = kind === 0 && street && height > 11 && height < 70 && b.x < 760 && b.z < 330;
    for (const side of SIDES) {
      const f = this.frame(b, side);
      const grid = windowGrid(kind, f.wide, height, seed);
      const { cols, rows, room, half } = grid;
      const column = i => (i + 0.5) * room[0] - f.wide / 2;
      const put = (tier, material, along, out, y, w, h, d, color, roll, pitch) => { const [x, z] = f.at(along, out); this.part(tier, material, x, y, z, w, h, d, f.turn, color, roll ? roll * f.flip : 0, pitch); };
      const open = y => ![-0.33, 0, 0.33].some(k => this.taken(...f.at(k * f.wide, 2.2), y, b));
      const low = open(b.y0 + 4), high = open(b.y1 - 1);

      if (kind < 2) {
        // Gesims, Gurt über dem Erdgeschoss, Lisenen an den Ecken
        const over = kind ? 0.5 : 0.38;
        put('grob', 'stein', 0, over / 2, b.y1 - 0.2, f.wide + over * 2, 0.36, over, light);
        put('grob', 'stein', 0, over / 4, b.y1 - 0.56, f.wide + over, 0.36, over / 2, light);
        if (high) for (let i = 0, n = floor(f.wide / 1.1); i < n; i++) put('nah', 'stein', (i + 0.5) * f.wide / n - f.wide / 2, over * 0.36, b.y1 - 0.62, 0.2, 0.44, over * 0.7, light);
        if (street && low) put('grob', 'stein', 0, 0.11, b.y0 + room[1] - 0.06, f.wide + 0.44, 0.3, 0.22, light);
        if (kind && f.wide > 7) for (const s of [-1, 1]) put('grob', 'stein', s * (f.wide / 2 - 0.3), 0.05, b.y0 + height / 2 - 0.4, 0.6, height - 0.8, 0.14, wall);
      } else if (kind === 2) {
        // Glashaus: senkrechte Stahlrippen und umlaufende Bänder
        for (let i = 0; i <= cols; i++) put('fein', 'eisen', i * room[0] - f.wide / 2, 0.09, b.y0 + height / 2, 0.1, height, 0.2, 0x596470);
        for (let i = 4; i < rows; i += 5) put('grob', 'eisen', 0, 0.07, b.y0 + i * room[1], f.wide + 0.3, 0.42, 0.16, 0x4d5762);
        put('grob', 'eisen', 0, 0.12, b.y1 - 0.25, f.wide + 0.48, 0.5, 0.24, 0x4d5762);
      }
      if (!low && !high) continue;

      // Läden: Markise über dem Schaufenster
      if (street && low && kind < 3) {
        for (let i = 0; i < cols; i += 2) {
          const span = min(2, cols - i);
          const w = span * room[0] - 0.25;
          const mid = (i + span / 2) * room[0] - f.wide / 2;
          const color = [0x7d2430, 0x23503f, 0x27406e, 0xa56a24, 0x3a3a40, 0x8c8371][floor(chance() * 6)];
          put('grob', 'stein', mid, 0.56, b.y0 + 2.98, w, 0.07, 1.2, color, 0, 0.42);
          put('grob', 'stein', mid, 1.1, b.y0 + 2.62, w, 0.24, 0.05, color);
        }
        this.solid(...f.at(0, 0.56), side[0] ? 1.14 : f.wide - 0.25, side[0] ? f.wide - 0.25 : 1.14, b.y0 + 2.5, b.y0 + 3.24, b.angle);
      }

      // Feuertreppe an einer freien Seite: Plattformen, Geländer, Stufen
      let blockedCols = [-1, -1];
      if (stair && low && high && f.wide > 6 && rows > 3 && (chance() < 0.75 || side === SIDES[3])) {
        stair = false;
        const first = min(cols - 2, max(0, floor(cols / 2) - 1));
        blockedCols = [first, first + 1];
        const mid = (first + 1) * room[0] - f.wide / 2;
        const W = min(room[0] * 2 - 0.2, 5);
        const y = i => b.y0 + (i + 0.5) * room[1] - half[1] - 0.42;
        const iron = (along, out, at, w, h, d, roll) => put('fein', 'eisen', mid + along, out, at, w, h, d, IRON, roll);
        for (let i = 1; i < rows; i++) {
          iron(0, 0.56, y(i), W, 0.07, 1.12);
          for (const h of [0.52, 1.02]) {
            iron(0, 1.1, y(i) + h, W, 0.05, 0.05);
            for (const s of [-1, 1]) iron(s * W / 2, 0.56, y(i) + h, 0.05, 0.05, 1.12);
          }
          for (let n = 0; n <= 6; n++) iron((n / 6 - 0.5) * W, 1.1, y(i) + 0.5, 0.045, 1, 0.045);
          if (i === rows - 1) break;
          const way = i % 2 ? 1 : -1;
          const run = W * 0.62;
          for (const out of [0.42, 0.98]) iron(0, out, y(i) + room[1] / 2, hypot(run, room[1]), 0.16, 0.04, way * Math.atan2(room[1], run));
          for (let n = 1; n < 10; n++) iron(way * (n / 10 - 0.5) * run, 0.7, y(i) + n / 10 * room[1], 0.24, 0.035, 0.56);
        }
        for (const s of [-0.22, 0.22]) iron(-W / 2 + 0.5 + s, 1.0, y(1) - 0.9, 0.05, 2, 0.05);
        for (let n = 0; n < 6; n++) iron(-W / 2 + 0.5, 1.0, y(1) - 1.8 + n * 0.32, 0.44, 0.04, 0.04);
        this.solid(...f.at(mid, 0.56), side[0] ? 1.14 : W, side[0] ? W : 1.14, y(1) - 0.04, y(rows - 1) + 1.05, b.angle);
      } else if (kind === 1 && low && high && height > 12 && height < 95 && cols > 3 && chance() < 0.4) {
        // Balkone in zwei Achsen
        const from = 1 + floor(chance() * (cols / 2 - 1));
        const deep = 1.15;
        for (const i of new Set([from, cols - 1 - from])) for (let k = 2; k < min(rows - 1, 16); k++) {
          const [w, y] = [min(room[0] - 0.1, 3), b.y0 + (k + 0.5) * room[1] - half[1] - 0.45];
          put('fein', 'stein', column(i), deep / 2, y, w, 0.18, deep, light);
          put('fein', 'eisen', column(i), deep - 0.04, y + 1.05, w, 0.06, 0.06, IRON);
          for (const s of [-1, 1]) put('fein', 'eisen', column(i) + s * (w / 2 - 0.03), deep / 2, y + 1.05, 0.06, 0.06, deep, IRON);
          for (let n = 0; n <= 8; n++) put('fein', 'eisen', column(i) + (n / 8 - 0.5) * (w - 0.06), deep - 0.04, y + 0.55, 0.035, 1, 0.035, IRON);
          this.solid(...f.at(column(i), deep / 2), side[0] ? deep : w, side[0] ? w : deep, y - 0.09, y + 1.08, b.angle);
        }
      }

      if (kind === 3) { this.porch(b, side, f, put); }
      if (kind === 2) continue;
      // Fensterbänke, Stürze und Klimageräte: Die Liste entsteht erst in der Nähe
      const [x, z] = f.at(0, 0);
      this.part('nah', 'stein', x, b.y0 + 0.15, z, f.wide + 0.1, 0.3, 0.16, f.turn, wall); // Sockel, legt zugleich die Kachel an
      const { cell } = TIERS.nah;
      this.chunks.get(`nah${floor(x / cell)},${floor(z / cell)}`).lazy.push(add => {
        for (let k = street && kind < 3 ? 1 : 0; k < rows; k++) for (let i = 0; i < cols; i++) {
          const y = b.y0 + (k + 0.5) * room[1];
          if (kind < 3 && y + half[1] > b.y1 - 0.8) continue;
          const piece = (out, at, w, h, d, color, material = 'stein') => { const [px, pz] = f.at(column(i), out); add(material, [px, at, pz, w, h, d, f.turn, color, 0, 0]); };
          const trim = kind === 3 ? 0xd9d4c8 : light;
          piece(0.1, y - half[1] - 0.16, half[0] * 2 + 0.42, 0.15, 0.24, trim);
          piece(0.06, y + half[1] + 0.22, half[0] * 2 + 0.34, 0.24, 0.14, trim);
          if (kind === 1 || kind === 3) for (const s of [-1, 1]) { const [px, pz] = f.at(column(i) + s * (half[0] + 0.07), 0.04); add('stein', [px, y, pz, 0.13, half[1] * 2 + 0.1, 0.1, f.turn, trim, 0, 0]); }
          if (kind < 3 && !blockedCols.includes(i) && fract(sin(i * 12.9 + k * 78.2 + seed * 311) * 43758.5) < 0.11) {
            piece(0.17, y - half[1] + 0.22, 0.66, 0.42, 0.46, 0xb9b6ae);
            piece(0.41, y - half[1] + 0.22, 0.54, 0.3, 0.02, 0x4a4a4e, 'eisen');
          }
        }
      });
    }
    // Ein Kasten für das Gesims ringsum
    if (kind < 2) this.solid(b.x, b.z, b.w + 0.9, b.d + 0.9, b.y1 - 0.4, b.y1, b.angle);
  }

  // Einfamilienhaus: Vordach mit Pfosten, Haustür, Stufe und Schornstein
  porch(b, side, f, put) {
    if (side[0] !== -1) return; // die Seite zum Gehweg
    put('fein', 'stein', 0, 0.05, b.y0 + 1.1, 1.05, 2.2, 0.12, [0x6b2a26, 0x24443c, 0x2c3a5a, 0x4a3426][floor(this.chance() * 4)]);
    put('grob', 'stein', 0, 0.65, b.y0 + 2.6, 2.6, 0.16, 1.5, 0xe2dccd);
    put('grob', 'stein', 0, 0.7, b.y0 + 0.1, 2.6, 0.2, 1.5, 0x8f887d);
    for (const s of [-1, 1]) {
      put('fein', 'stein', s * 1.18, 1.3, b.y0 + 1.35, 0.14, 2.4, 0.14, 0xe2dccd);
      this.round(...f.at(s * 1.18, 1.3), 0.1, b.y0, b.y0 + 2.6);
    }
    this.solid(...f.at(0, 0.65), 1.5, 2.6, b.y0 + 2.52, b.y0 + 2.68, b.angle);
    this.solid(...f.at(0, 0.7), 1.5, 2.6, b.y0, b.y0 + 0.2, b.angle);
    const [x, z] = f.at(f.wide * 0.28, -1.6);
    this.part('grob', 'stein', x, b.y1 + 1.6, z, 0.8, 3.2, 0.7, b.angle, 0x7d4b3e);
    this.solid(x, z, 0.8, 0.7, b.y1, b.y1 + 3.2, b.angle);
  }

  // Gehwege: Laternen, Hydranten, Mülleimer, Briefkästen
  street(block, ground) {
    const [c, s] = [cos(block.angle), sin(block.angle)];
    const at = (u, v) => [block.x + u * c + v * s, block.z - u * s + v * c];
    const free = (x, z) => !this.taken(x, z, ground + 2, null);
    const [U, V] = [block.w / 2 + 1.05, block.d / 2 + 1.05];
    for (const [u, v, turn] of [[-U * 0.62, V, 0], [U * 0.62, -V, PI], [U, V * 0.4, PI / 2], [-U, -V * 0.4, -PI / 2]]) {
      const [x, z] = at(u, v);
      if (!free(x, z)) continue;
      const yaw = block.angle + turn;
      const [ox, oz] = [sin(yaw), cos(yaw)];
      this.part('fein', 'eisen', x, ground + 3.2, z, 0.13, 6.4, 0.13, yaw, 0x2f3a38);
      this.part('fein', 'eisen', x, ground + 0.35, z, 0.32, 0.7, 0.32, yaw, 0x2f3a38);
      this.part('fein', 'eisen', x + ox * 0.8, ground + 6.35, z + oz * 0.8, 0.09, 0.09, 1.8, yaw, 0x2f3a38);
      this.part('fein', 'eisen', x + ox * 1.6, ground + 6.32, z + oz * 1.6, 0.34, 0.14, 0.8, yaw, 0x2f3a38);
      this.part('fein', 'licht', x + ox * 1.6, ground + 6.23, z + oz * 1.6, 0.26, 0.05, 0.66, yaw, 0xffffff);
      this.round(x, z, 0.13, ground - 1, ground + 6.4);
    }
    const thing = (u, v, draw, w, tall) => { const [x, z] = at(u, v); if (free(x, z)) { draw(x, z); this.solid(x, z, w, w, ground - 1, ground + tall, block.angle); } };
    if (this.chance() < 0.7) thing(-U, V * 0.55, (x, z) => {
      this.part('fein', 'stein', x, ground + 0.32, z, 0.24, 0.64, 0.24, 0, 0xa32a20);
      this.part('fein', 'stein', x, ground + 0.68, z, 0.3, 0.1, 0.3, PI / 4, 0xc7b58a);
      this.part('fein', 'stein', x, ground + 0.45, z, 0.46, 0.13, 0.13, 0, 0xa32a20);
    }, 0.34, 0.73);
    if (this.chance() < 0.7) thing(U * 0.86, V * 0.96, (x, z) => {
      this.part('fein', 'eisen', x, ground + 0.45, z, 0.5, 0.9, 0.5, block.angle, 0x24513c);
      this.part('fein', 'eisen', x, ground + 0.93, z, 0.56, 0.07, 0.56, block.angle, 0x1c1c20);
    }, 0.54, 0.96);
    if (!block.homes && this.chance() < 0.35) thing(U, -V * 0.75, (x, z) => {
      this.part('fein', 'stein', x, ground + 0.62, z, 0.58, 1.0, 0.52, block.angle, 0x24427c);
      this.part('fein', 'stein', x, ground + 1.16, z, 0.5, 0.14, 0.5, block.angle, 0x24427c);
    }, 0.58, 1.23);
  }

  build(chunk) {
    const parts = { ...chunk.parts };
    if (chunk.lazy.length) {
      for (const name of Object.keys(parts)) parts[name] = [...parts[name]];
      for (const make of chunk.lazy) make((material, item) => parts[material].push(item));
    }
    const [m, q, e, p, s, color] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
    chunk.meshes = Object.entries(parts).filter(([, list]) => list.length).map(([name, list]) => {
      const mesh = new THREE.InstancedMesh(this.cube, this.materials[name], list.length);
      list.forEach(([x, y, z, w, h, d, angle, hex, roll, pitch], i) => {
        mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(pitch, angle, roll)), s.set(w, h, d)));
        mesh.setColorAt(i, color.setHex(hex));
      });
      mesh.receiveShadow = name !== 'licht';
      mesh.castShadow = mesh.receiveShadow && this.share > (chunk.tier === 'nah' ? 0.9 : 0.5);
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    });
  }

  // Anteil der Reichweite, je nach Grafikstufe
  setup(share) {
    if (share === this.share) return;
    this.share = share;
    this.wait = 0;
    for (const chunk of this.chunks.values()) if (chunk.meshes) this.drop(chunk);
  }

  drop(chunk) {
    for (const mesh of chunk.meshes) { mesh.removeFromParent(); mesh.dispose(); }
    chunk.meshes = null;
  }

  // Höchstens ein paar Millisekunden je Bild; beim Laden und nach einem Sprung füllt sich die Umgebung über einige Bilder
  update(dt, focus, budget = 3) {
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.25;
      this.queue = [];
      for (const chunk of this.chunks.values()) {
        const reach = TIERS[chunk.tier].reach * this.share;
        const away = hypot(max(chunk.x0 - focus.x, 0, focus.x - chunk.x0 - chunk.cell), max(chunk.z0 - focus.z, 0, focus.z - chunk.z0 - chunk.cell));
        if (!chunk.meshes && away < reach) this.queue.push([away, chunk]);
        else if (chunk.meshes && away > reach * 1.25 + 10) this.drop(chunk);
      }
      this.queue.sort((a, b) => b[0] - a[0]);
    }
    const until = performance.now() + budget;
    while (this.queue.length && performance.now() < until) this.build(this.queue.pop()[1]);
  }
}
