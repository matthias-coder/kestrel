// held.js – der Körper von Sentry und Void an den Gelenken der Figur: goldener Schuppenanzug, Kragen, Gürtel, Haare und Umhang.
// Beide Formen sind dieselbe Gestalt; eine Front, die von den Füßen aufsteigt, färbt sie in Schatten um und wieder zurück
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { dressCharacter } from './kleidung.js';
import { defaultCharacter } from './charakter.js';
import { BOOT, FOREARM, PELVIS, SHIN_FORM, THIGH_FORM, UPPER_ARM, handParts, hull, panel, surface } from './anatomie.js';

const { PI, sin, cos, abs, hypot, max, min } = Math;
const { clamp } = THREE.MathUtils;
export const FRONT_TOP = 2.9; // so hoch steigt die Front, dann ist die ganze Gestalt umgefärbt
const bell = (v, middle, width) => Math.exp(-(((v - middle) / width) ** 2));
const both = a => abs(Math.atan2(sin(a), cos(a)));

// ---------- Körperformen, kräftiger als der Unteranzug der Rüstungen ----------

const ABS = [0.035, 0.105, 0.175, 0.24];
const chestSwell = (a, y) => {
  const d = both(a);
  return 0.031 * bell(d, 0.52, 0.34) * bell(y, 0.425, 0.056) - 0.016 * bell(d, 0, 0.09) * bell(y, 0.41, 0.08) // Brust und Furche
    + ABS.reduce((sum, row) => sum + 0.0145 * bell(d, 0.24, 0.13) * bell(y, row, 0.024), 0) - 0.008 * bell(d, 0, 0.05) * bell(y, 0.14, 0.16)
    + 0.013 * bell(d, 0.98, 0.24) * bell(y, 0.12, 0.13) // schräge Bauchmuskeln
    + 0.02 * bell(d, 1.75, 0.45) * bell(y, 0.36, 0.1) // Rückenbreite
    + 0.016 * bell(d, PI - 0.62, 0.4) * bell(y, 0.45, 0.09) - 0.011 * bell(d, PI, 0.16) * bell(y, 0.28, 0.2);
};
const CHEST = surface([
  [-0.08, 0.146, 0.1, 0.106], [0.03, 0.144, 0.099, 0.1], [0.12, 0.15, 0.102, 0.101], [0.22, 0.176, 0.114, 0.114], [0.33, 0.212, 0.132, 0.136],
  [0.43, 0.23, 0.142, 0.15], [0.51, 0.224, 0.13, 0.146], [0.57, 0.182, 0.103, 0.124], [0.615, 0.132, 0.082, 0.1], [0.655, 0.092, 0.07, 0.084],
], { square: 2.35, swell: chestSwell });
// Hals bis unter die Ohren vom Kragen umschlossen
const COLLAR = surface([[0.55, 0.142, 0.105, 0.128], [0.6, 0.108, 0.094, 0.104], [0.64, 0.094, 0.09, 0.09], [0.69, 0.097, 0.096, 0.092]], { square: 2.1 });

// ---------- Stoffe ----------

// Waben: helle Schuppe, dunkle Fuge. Eine Kachel ist 96 x 168 Punkte groß
function honeycomb() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 96, height: 168 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6b5638';
  ctx.fillRect(0, 0, 96, 168);
  for (const [cx, cy] of [[0, 0], [96, 0], [48, 84], [0, 168], [96, 168]]) {
    const shine = ctx.createRadialGradient(cx - 12, cy - 16, 4, cx, cy, 52);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(1, '#d9d2c6');
    ctx.fillStyle = shine;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(cx + sin(i * PI / 3) * 44, cy + cos(i * PI / 3) * 46);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / 0.0108, 1 / 0.0189); // Maße in Metern auf der Haut
  texture.anisotropy = 8;
  return texture;
}

// Umfärben von unten nach oben. front: Höhe der Schattenfront über den Füßen
const HELD = `
  uniform float heldFront; uniform float heldFoot; uniform vec3 heldEdge; varying vec3 vHeld;
  float heldHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.54); }
  float heldNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(heldHash(i), heldHash(i + vec3(1,0,0)), f.x), mix(heldHash(i + vec3(0,1,0)), heldHash(i + vec3(1,1,0)), f.x), f.y);
    float b = mix(mix(heldHash(i + vec3(0,0,1)), heldHash(i + vec3(1,0,1)), f.x), mix(heldHash(i + vec3(0,1,1)), heldHash(i + vec3(1,1,1)), f.x), f.y);
    return mix(a, b, f.z);
  }`;
function shadowed(material, uniforms, { cape = false, only = null } = {}) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHeld;${cape ? ' varying vec2 vHem;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvHeld = (modelMatrix * vec4(transformed, 1.0)).xyz;${cape ? ' vHem = uv;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HELD}${cape ? ' varying vec2 vHem;' : ''}`)
      .replace('#include <opaque_fragment>', `
        float heldAt = heldFront - (vHeld.y - heldFoot) + (heldNoise(vHeld * 9.0) - 0.5) * 0.4 * step(0.001, heldFront);
        ${only === 'gold' ? 'if (heldAt > 0.0) discard;' : only === 'void' ? 'if (heldAt <= 0.0) discard;' : ''}
        if (heldAt > 0.0) {
          outgoingLight = vec3(0.0); // nur noch Umriss: kein Licht, keine Waben, keine Nähte
          ${cape ? 'if (vHem.y > 0.93 + 0.05 * sin(vHem.x * 19.0 + 1.0) * sin(vHem.x * 43.0) + 0.02 * sin(vHem.x * 97.0)) discard;' : ''}
        }
        outgoingLight += heldEdge * 3.0 * exp(-abs(heldAt) * 26.0) * step(0.001, heldFront) * step(heldFront, ${(FRONT_TOP - 0.05).toFixed(2)});
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `held${cape}${only}`;
  return material;
}

// ---------- Nähte ----------

// Erhabene Naht entlang einer weichen Linie; Punkte in Metern um (turn, 0) auf der Fläche
function seam(face, points, { turn = 0, wide = 0.006, lift = 0.001, thick = 0.004, sharp = false } = {}) {
  const line = points.map(([x, y]) => new THREE.Vector2(x, y));
  const length = line.reduce((sum, p, i) => sum + (i ? p.distanceTo(line[i - 1]) : 0), 0);
  const curve = sharp ? null : new THREE.SplineCurve(line);
  const count = max(2, Math.round(length / 0.012));
  const at = k => {
    if (curve) return curve.getPointAt(k);
    let left = k * length;
    for (let i = 1; i < line.length; i++) {
      const part = line[i].distanceTo(line[i - 1]);
      if (left <= part || i === line.length - 1) return line[i - 1].clone().lerp(line[i], min(1, left / part));
      left -= part;
    }
    return line.at(-1);
  };
  const [positions, uvs, index] = [[], [], []];
  const middle = (Math.max(...line.map(p => p.y)) + Math.min(...line.map(p => p.y))) / 2;
  const r = face.radius(middle);
  for (let i = 0; i <= count; i++) {
    const p = at(i / count);
    const way = at(min(1, i / count + 0.004)).clone().sub(at(max(0, i / count - 0.004))).normalize();
    for (const [side, up] of [[-1, -0.002], [-0.62, 1], [0.62, 1], [1, -0.002]]) {
      const x = p.x - way.y * side * wide / 2;
      const y = p.y + way.x * side * wide / 2;
      positions.push(...face.at(turn + x / r, y, lift + (up > 0 ? thick : up)));
      uvs.push(side, i * 0.012);
    }
    const n = i * 4;
    if (i < count) for (let c = 0; c < 3; c++) index.push(n + c, n + c + 4, n + c + 1, n + c + 1, n + c + 4, n + c + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  // Außen ist, wo die Fläche hinzeigt
  const { position: q } = flat.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  a.fromBufferAttribute(q, 6); b.fromBufferAttribute(q, 7); c.fromBufferAttribute(q, 8);
  const out = b.clone().sub(a).cross(c.clone().sub(a));
  const from = face.at(0, a.y).add(face.at(PI, a.y)).multiplyScalar(0.5);
  if (out.dot(a.clone().sub(from)) < 0) for (let i = 0; i < q.count; i += 3) {
    a.fromBufferAttribute(q, i + 1); b.fromBufferAttribute(q, i + 2);
    q.setXYZ(i + 1, b.x, b.y, b.z); q.setXYZ(i + 2, a.x, a.y, a.z);
  }
  flat.computeVertexNormals();
  return flat;
}

// ---------- Umhang ----------

const COLS = 21;
const ROWS = 17;
const LONG = 1.34;
const HOLD = 1 / 80; // fester Rechenschritt

class Cape {
  constructor(player, outside, inside) {
    this.player = player;
    const count = COLS * ROWS;
    this.now = Array.from({ length: count }, () => new THREE.Vector3());
    this.old = Array.from({ length: count }, () => new THREE.Vector3());
    this.anchors = Array.from({ length: COLS }, () => new THREE.Vector3());
    this.rest = 0;
    this.fresh = true;
    this.breeze = new THREE.Vector3();
    this.limbs = Array.from({ length: 6 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0 }));
    const g = this.geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    const uvs = [];
    const index = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      uvs.push(c / (COLS - 1), r / (ROWS - 1));
      const n = r * COLS + c;
      if (r < ROWS - 1 && c < COLS - 1) index.push(n, n + COLS, n + 1, n + 1, n + COLS, n + COLS + 1);
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    this.group = new THREE.Group();
    for (const material of [outside, inside]) {
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.castShadow = material === outside;
      this.group.add(mesh);
    }
    // Quer wird er nach unten immer weiter, dadurch legt er sich in Falten
    this.wide = Array.from({ length: ROWS }, (_, r) => (0.56 + 1.75 * (r / (ROWS - 1)) ** 0.85) / (COLS - 1));
    this.long = LONG / (ROWS - 1);
    this.v = new THREE.Vector3();
    this.w = new THREE.Vector3();
  }

  // Aufhängung über die Schultern und Kapseln für Rumpf und Beine, alles in Koordinaten der Gruppe
  measure() {
    const { player, v } = this;
    player.group.updateMatrixWorld(true);
    const local = (joint, target, x, y, z) => player.group.worldToLocal(joint.localToWorld(target.set(x, y, z)));
    this.anchors.forEach((anchor, c) => {
      const k = c / (COLS - 1) * 2 - 1;
      local(player.waist, anchor, k * 0.235, 0.6 - 0.022 * k * k, 0.15 - 0.18 * abs(k) ** 2.4);
    });
    const [spine, back, ...legs] = this.limbs;
    local(player.body, spine.a, 0, -0.08, 0.01); local(player.waist, spine.b, 0, 0.42, 0.01); spine.r = 0.165;
    local(player.waist, back.a, -0.13, 0.44, 0.02); local(player.waist, back.b, 0.13, 0.44, 0.02); back.r = 0.15;
    player.legs.forEach(({ hip, knee, ankle }, i) => {
      const [up, low] = [legs[i * 2], legs[i * 2 + 1]];
      local(hip, up.a, 0, 0, 0); local(knee, up.b, 0, 0, 0); up.r = 0.118;
      low.a.copy(up.b); local(ankle, low.b, 0, 0, 0); low.r = 0.095;
    });
    this.behind = local(player.waist, v, 0, 0, 1).sub(local(player.waist, this.w, 0, 0, 0)).normalize().clone();
  }

  drop() {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = this.now[r * COLS + c];
      const k = r / (ROWS - 1);
      p.copy(this.anchors[c]).multiply(this.w.set(1 + k * 1.1, 1, 1 + k * 0.9)).addScaledVector(this.behind, 0.05 + k * 0.32 + (c % 2 ? 0.02 : -0.02) * k);
      p.y = this.anchors[c].y - r * this.long;
      this.old[r * COLS + c].copy(p);
    }
  }

  step(h, time) {
    const { player, now, old, v, w, breeze, limbs, anchors, wide, long } = this;
    const speed = player.velocity.length();
    // Fahrtwind, gedeckelt, dazu eine leichte Brise
    breeze.copy(player.velocity).multiplyScalar(-min(1, 30 / max(1, speed)))
      .addScaledVector(this.behind, 1.1 + 0.6 * sin(time * 0.7)).add(w.set(0.55 * sin(time * 0.5), 0.3, 0.3 * cos(time * 0.43)));
    const gust = 3 + min(30, speed) * 1.5;
    for (let i = COLS; i < now.length; i++) {
      const p = now[i];
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      v.copy(p).sub(old[i]);
      old[i].copy(p);
      const drag = 2.3 * h;
      p.add(v.multiplyScalar(1 - drag)).addScaledVector(breeze, drag * h);
      const wave = sin(time * (3.1 + gust * 0.24) - r * 0.62 + c * 0.55) + 0.6 * sin(time * (5.3 + gust * 0.3) - r * 0.9 - c * 0.8);
      p.y -= 9.8 * h * h;
      p.addScaledVector(this.behind, wave * gust * h * h * r / ROWS);
      if (this.push) p.add(w.copy(p).setY(0.25).normalize().multiplyScalar(this.push * h * h * r / ROWS));
    }
    const pull = (a, b, length, fixed) => {
      v.copy(now[b]).sub(now[a]);
      const d = v.length() || 1e-6;
      v.multiplyScalar((d - length) / d * (fixed ? 1 : 0.5));
      now[b].sub(v);
      if (!fixed) now[a].add(v);
    };
    for (let round = 0; round < 4; round++) {
      for (let c = 0; c < COLS; c++) now[c].copy(anchors[c]);
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const n = r * COLS + c;
        pull(n - COLS, n, long, r === 1);
        if (c) pull(n - 1, n, wide[r], false);
        // Steifigkeit: weite, runde Falten statt eines zusammengefallenen Bündels
        if (c > 2 && now[n].distanceToSquared(now[n - 3]) < (wide[r] * 2.35) ** 2) pull(n - 3, n, wide[r] * 2.35, false);
        if (r > 2 && now[n].distanceToSquared(now[n - COLS * 2]) < (long * 1.8) ** 2) pull(n - COLS * 2, n, long * 1.8, false);
      }
      const floor = 0.04 - (player.flying ? player.altitude ?? 0 : 0);
      for (let i = COLS; i < now.length; i++) {
        const p = now[i];
        // Nicht länger als der Stoff
        v.copy(p).sub(anchors[i % COLS]);
        const most = Math.floor(i / COLS) * long * 1.04;
        if (v.lengthSq() > most * most) p.copy(anchors[i % COLS]).add(v.setLength(most));
        for (const { a, b, r } of limbs) {
          v.copy(b).sub(a);
          const k = clamp(w.copy(p).sub(a).dot(v) / v.lengthSq(), 0, 1);
          w.copy(p).sub(a).addScaledVector(v, -k);
          const d = w.length();
          if (d < r) p.addScaledVector(w, (r - d) / (d || 1));
        }
        if (p.y < floor) p.y = floor;
      }
    }
  }

  update(dt) {
    this.measure();
    if (this.fresh) {
      this.drop();
      this.fresh = false;
      for (let i = 0; i < 70; i++) this.step(HOLD, this.player.time);
    }
    this.rest = min(0.05, this.rest + dt);
    for (; this.rest >= HOLD; this.rest -= HOLD) this.step(HOLD, this.player.time - this.rest);
    for (let c = 0; c < COLS; c++) this.now[c].copy(this.anchors[c]);
    this.now.forEach((p, i) => this.position.setXYZ(i, p.x, p.y, p.z));
    this.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

// Feine Haarstriche entlang der Strähne
let streaks = null;
function strands() {
  if (streaks) return streaks;
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ctx = canvas.getContext('2d');
  let seed = 5;
  const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ctx.fillStyle = '#8c8c8c';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 150; i++) {
    const v = 60 + roll() * 195;
    ctx.fillStyle = `rgb(${v} ${v} ${v} / .6)`;
    const y = roll() * 128;
    for (const shift of [0, -128]) ctx.fillRect(roll() * 128, y + shift, 1 + roll() * 2, 50 + roll() * 70);
  }
  streaks = new THREE.CanvasTexture(canvas);
  streaks.wrapS = streaks.wrapT = THREE.RepeatWrapping;
  streaks.repeat.set(2, 0.5);
  streaks.anisotropy = 4;
  return streaks;
}

// ---------- Haare: gewellte Strähnen von der Stirn über den Scheitel bis in den Nacken ----------

function lock(points, width, thick) {
  const curve = new THREE.CatmullRomCurve3(points);
  const [steps, sides] = [22, 8];
  const [positions, uvs, index] = [[], [], []];
  const center = new THREE.Vector3(0, 0.19, 0.012);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const way = curve.getTangent(t);
    const out = p.clone().sub(center).normalize();
    const side = way.clone().cross(out).normalize();
    out.copy(side).cross(way).normalize();
    const k = Math.sqrt(max(0, min(1, (t + 0.03) / 0.16))) * Math.sqrt(max(0, 1 - ((t - 0.35) / 0.66) ** 2 * (t > 0.35 ? 1 : 0))); // spitz auslaufend
    for (let c = 0; c <= sides; c++) {
      const a = c / sides * PI * 2;
      positions.push(...p.clone().addScaledVector(side, cos(a) * width * k).addScaledVector(out, sin(a) * thick * k));
      uvs.push(c / sides, t * 3);
      const n = i * (sides + 1) + c;
      if (i < steps && c < sides) index.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function mane() {
  let seed = 11;
  const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const [rx, ry, rz] = [0.1, 0.119, 0.116];
  const list = [];
  for (const [count, grow, wide] of [[13, 0.002, 0.027], [11, 0.008, 0.026], [8, 0.014, 0.021]]) {
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : i / (count - 1) * 2 - 1;
      const away = u * 1.32 + (roll() - 0.5) * 0.1; // Winkel am Haaransatz, 0 = Stirnmitte
      const start = 0.72 - 0.42 * abs(u) ** 2;
      const end = -(0.62 + 0.28 * roll());
      const wave = roll() * 6;
      const points = [];
      for (let j = 0; j <= 9; j++) {
        const t = j / 9;
        // Höhenwinkel von der Stirn über den Scheitel nach hinten unten
        const lift = start + (PI - end - start) * t;
        const spread = sin(away) * (1 - 0.32 * t) * (0.75 + 0.35 * sin(t * PI));
        const swing = sin(t * 9 + wave) * 0.006 * (0.4 + t);
        const r = 1 + (grow + 0.012 * sin(t * PI * 0.9) + 0.004 * sin(t * 11 + wave)) / 0.11 + (t > 0.85 ? (t - 0.85) * 0.75 : 0);
        const flat = Math.sqrt(max(0.05, 1 - spread * spread * 0.9));
        points.push(new THREE.Vector3(spread * rx * r + swing, 0.196 + sin(lift) * ry * r * flat + (t > 0.75 ? -(t - 0.75) * 0.1 : 0), 0.016 - cos(lift) * rz * r * flat));
      }
      list.push(lock(points, wide * (0.85 + roll() * 0.35), 0.0068));
    }
  }
  // Seiten: vor und über den Ohren nach hinten gestrichen
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const y = 0.262 - i * 0.019;
    const points = Array.from({ length: 7 }, (_, j) => {
      const t = j / 6;
      const a = -0.8 + i * 0.07 + t * (2.2 - i * 0.07);
      const r = 0.985 + 0.05 * sin(t * PI * 0.8) + 0.012 * sin(t * 8 + i) + max(0, t - 0.75) * 0.22;
      return new THREE.Vector3(s * cos(a) * 0.107 * r, y - t * t * (0.075 + i * 0.012) + 0.006 * sin(t * 9 + i * 2), 0.018 + sin(a) * 0.116 * r);
    });
    list.push(lock(points, 0.0175, 0.0055));
  }
  return list;
}

// ---------- Die Gestalt ----------

export class Held {
  constructor(player, ZONE) {
    this.player = player;
    this.shown = false;
    this.uniforms = { heldFront: { value: 0 }, heldFoot: { value: 0 }, heldEdge: { value: new THREE.Color(0x8f6bff) } };
    const comb = honeycomb();
    this.materials = [];
    const stuff = (options, how) => {
      const material = shadowed(new THREE.MeshStandardMaterial(options), this.uniforms, how);
      this.materials.push(material);
      return material;
    };
    const gold = { only: 'gold' }; // Gürtel, Nähte, Kragen, Stulpen und Stiefel: Void trägt nichts davon
    const suit = stuff({ color: 0xad8340, metalness: 0.8, roughness: 0.37, map: comb, bumpMap: comb, bumpScale: 1.1 });
    const trim = stuff({ color: 0xe6b04c, metalness: 0.92, roughness: 0.24 }, gold);
    const seamGold = stuff({ color: 0xdca64a, metalness: 0.92, roughness: 0.25 }, gold);
    const black = stuff({ color: 0x0b0d14, metalness: 0.3, roughness: 0.42 }, gold);
    const navy = stuff({ color: 0x111b42, metalness: 0.35, roughness: 0.4 }, gold);
    const navyDark = stuff({ color: 0x090e25, metalness: 0.35, roughness: 0.46 }, gold);
    const shade = stuff({ color: 0x000000 }, { only: 'void' }); // blanker Körper unter Stulpen, Stiefeln und Kragen
    const outside = stuff({ color: 0x0c1740, metalness: 0.05, roughness: 0.72, side: THREE.FrontSide }, { cape: true });
    const inside = stuff({ color: 0x14307c, metalness: 0.05, roughness: 0.62, side: THREE.BackSide }, { cape: true });

    const lots = new Map();
    const add = (joint, material, geometry) => {
      if (!lots.has(joint)) lots.set(joint, new Map());
      const parts = lots.get(joint);
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geometry);
    };
    // Hülle mit Waben in echter Größe
    const skin = (joint, material, face, options = {}) => {
      const g = hull(face, { sides: 40, step: 0.02, ...options });
      const { position: p, uv } = g.attributes;
      const low = options.low ?? face.low;
      const around = Math.round(face.radius((low + (options.high ?? face.high)) / 2) * 2 * PI / 0.0108) * 0.0108;
      for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * around, p.getY(i));
      add(joint, material, g);
    };
    const piping = (joint, face, points, turn, { lift = 0.001, ...options } = {}) => {
      add(joint, trim, seam(face, points, { turn, wide: 0.024, thick: 0.005, ...options, lift }));
      add(joint, black, seam(face, points, { turn, wide: 0.0135, thick: 0.0042, ...options, lift: lift + 0.0035 }));
    };
    const line = (joint, face, points, turn = 0, { wide = 0.0062, lift = 0, thick = 0.0036 } = {}) => {
      add(joint, black, seam(face, points, { turn, wide: wide * 2.1, lift, thick: 0.0011 })); // dunkle Fuge, aus der die Naht steigt
      add(joint, seamGold, seam(face, points, { turn, wide, lift, thick }));
    };
    const mirrored = (points, s) => points.map(([x, y]) => [x * s, y]);

    const { waist, body } = player;
    // Rumpf
    skin(waist, suit, CHEST, { sides: 64, step: 0.012 });
    for (const s of [-1, 1]) {
      piping(waist, CHEST, mirrored([[0.15, 0.555], [0.212, 0.47], [0.245, 0.36], [0.215, 0.23], [0.192, 0.1], [0.2, -0.05]], s), 0);
      line(waist, CHEST, mirrored([[0.012, 0.47], [0.02, 0.4], [0.055, 0.352], [0.125, 0.345], [0.19, 0.385], [0.232, 0.45]], s)); // Brustmuskel
      line(waist, CHEST, mirrored([[0.05, 0.35], [0.082, 0.27], [0.092, 0.16], [0.08, 0.06], [0.055, -0.03]], s)); // Rand der Bauchmuskeln
      for (const y of [0.0, 0.07, 0.14, 0.208, 0.27]) line(waist, CHEST, mirrored([[0.006, y - 0.004], [0.045, y], [0.082, y + 0.014]], s), 0, { wide: 0.0045, thick: 0.0024 });
      line(waist, CHEST, mirrored([[0.092, 0.2], [0.15, 0.235], [0.212, 0.29]], s));
      line(waist, CHEST, mirrored([[0.088, 0.1], [0.14, 0.12], [0.19, 0.155]], s));
      line(waist, CHEST, mirrored([[0.02, 0.5], [0.07, 0.4], [0.15, 0.32], [0.23, 0.29]], s), PI);
      line(waist, CHEST, mirrored([[0.018, 0.3], [0.04, 0.16], [0.075, 0.0]], s), PI);
    }
    line(waist, CHEST, [[0, 0.44], [0, 0.3], [0, 0.12], [0, -0.04]], 0, { wide: 0.0045, thick: 0.0024 });
    // Kragen: Schulterteil, das vorn spitz auf die Brust läuft, darüber drei Lagen um den Hals
    const yoke = [[-0.235, 0.075], [-0.17, 0.028], [-0.075, -0.02], [0, -0.062], [0.075, -0.02], [0.17, 0.028], [0.235, 0.075], [0.2, 0.1], [-0.2, 0.1]];
    add(waist, trim, panel(CHEST, yoke.map(([x, y]) => [x * 1.045, y * (y < 0 ? 1.2 : 1) - (y < 0.08 ? 0.007 : 0)]), { y: 0.525, lift: 0.002, thick: 0.004, bevel: 0.003 }));
    add(waist, navy, panel(CHEST, yoke, { y: 0.525, lift: 0.004, thick: 0.007, bevel: 0.004, tier: 0.004, rim: 0.011 }));
    add(waist, navy, panel(CHEST, [[-0.23, 0.06], [-0.1, 0.012], [0, 0], [0.1, 0.012], [0.23, 0.06], [0.2, 0.1], [-0.2, 0.1]], { turn: PI, y: 0.525, lift: 0.004, thick: 0.007, bevel: 0.004 }));
    skin(waist, navyDark, CHEST, { low: 0.555, high: 0.64, lift: 0.006, step: 0.02 });
    skin(waist, navyDark, COLLAR, { low: 0.55, high: 0.668, lift: 0.004, step: 0.02 });
    for (const [low, high, lift, material] of [[0.556, 0.592, 0.029, navy], [0.597, 0.632, 0.02, navy], [0.638, 0.684, 0.012, navy]]) skin(waist, material, COLLAR, { low, high, lift, step: 0.02 });
    add(waist, trim, seam(COLLAR, [[-0.05, 0.68], [-0.02, 0.61], [0, 0.562], [0.02, 0.61], [0.05, 0.68]], { wide: 0.008, lift: 0.021, thick: 0.009 }));

    // Hüfte, Gürtel und Schließe
    skin(body, suit, PELVIS, { low: -0.165, high: 0.115, lift: 0.004, step: 0.014 });
    for (const s of [-1, 1]) {
      piping(body, PELVIS, mirrored([[0.212, 0.06], [0.222, -0.03], [0.232, -0.11]], s), 0, { lift: 0.006 });
      line(body, PELVIS, mirrored([[0.15, 0.04], [0.105, -0.05], [0.03, -0.12]], s), 0, { lift: 0.004 });
    }
    skin(body, trim, PELVIS, { low: 0.022, high: 0.118, lift: 0.014, step: 0.02 });
    skin(body, navy, PELVIS, { low: 0.031, high: 0.109, lift: 0.0195, step: 0.02 });
    skin(body, navyDark, PELVIS, { low: 0.058, high: 0.082, lift: 0.0225, step: 0.012 });
    const plate = (x, w, h, material, lift, thick) => add(body, material, panel(PELVIS, [[-w, -h], [w, -h], [w, h], [-w, h]], { turn: x, y: 0.07, lift, thick, bevel: 0.003 }));
    for (const s of [-1, 1]) {
      plate(s * 0.93, 0.024, 0.04, trim, 0.02, 0.008);
      plate(s * 0.93, 0.014, 0.027, navyDark, 0.029, 0.003);
      plate(s * 1.62, 0.016, 0.036, trim, 0.02, 0.006);
      plate(s * 2.3, 0.016, 0.036, trim, 0.02, 0.006);
    }
    const front = -0.137;
    const ring = (r, t, z) => new THREE.TorusGeometry(r, t, 12, 48).scale(1, 1, 0.75).translate(0, 0.07, z);
    add(body, navyDark, new THREE.CylinderGeometry(0.06, 0.066, 0.02, 40).rotateX(PI / 2).translate(0, 0.07, front + 0.004));
    add(body, trim, ring(0.06, 0.0115, front - 0.008));
    add(body, black, ring(0.047, 0.004, front - 0.008));
    add(body, trim, new THREE.CapsuleGeometry(0.0095, 0.088, 4, 12).rotateZ(PI / 2).translate(0, 0.07, front - 0.012));

    // Arme
    player.arms.forEach(({ shoulder, elbow }, i) => {
      const s = i ? 1 : -1;
      const upper = UPPER_ARM(s);
      const fore = FOREARM(s);
      skin(shoulder, suit, upper, { lift: 0.013, high: 0.06, step: 0.02 });
      const cap = surface([[-0.13, 0.058, 0.064, 0.064], [-0.075, 0.082, 0.085, 0.085], [-0.02, 0.092, 0.092, 0.092], [0.035, 0.08, 0.08, 0.082], [0.066, 0.05, 0.052, 0.054], [0.078, 0.012, 0.014, 0.014]]);
      const g = hull(cap, { sides: 36, step: 0.01 });
      for (let k = 0; k < g.attributes.uv.count; k++) g.attributes.uv.setXY(k, g.attributes.uv.getX(k) * 0.5508, g.attributes.position.getY(k));
      add(shoulder, suit, g);
      add(waist, suit, new THREE.SphereGeometry(1, 28, 18).scale(0.135, 0.056, 0.086).rotateZ(-s * 0.32).translate(s * 0.156, 0.53, 0.004)); // Trapezmuskel
      piping(shoulder, cap, mirrored([[-0.004, 0.058], [0.004, 0.0], [0.002, -0.06], [0, -0.12]], s), s * PI / 2, { lift: 0.0015 });
      piping(shoulder, upper, mirrored([[0, -0.105], [-0.012, -0.18], [0.008, -0.28], [0, -0.36]], s), s * PI / 2, { lift: 0.0145 });
      for (const e of [-1, 1]) line(shoulder, upper, [[e * 0.014, -0.15], [e * 0.06, -0.185], [e * 0.105, -0.15]], s * PI / 2, { lift: 0.014 });
      line(shoulder, upper, [[-0.08, -0.25], [-0.03, -0.22], [0.03, -0.22], [0.08, -0.25]], s * PI / 2, { lift: 0.014 });
      add(elbow, suit, new THREE.SphereGeometry(0.057, 20, 14));
      skin(elbow, suit, fore, { low: -0.16, lift: 0.009, step: 0.02 });
      skin(elbow, shade, fore, { low: -0.33, lift: 0.004, step: 0.03 });
      // Stulpen mit goldenen Rändern, die Hände sind frei
      skin(elbow, navy, fore, { low: -0.318, high: -0.118, lift: 0.017, step: 0.016 });
      skin(elbow, trim, fore, { low: -0.13, high: -0.108, lift: 0.021, step: 0.01 });
      skin(elbow, trim, fore, { low: -0.33, high: -0.312, lift: 0.019, step: 0.01 });
      add(elbow, navyDark, panel(fore, [[-0.032, 0.06], [0.032, 0.06], [0.026, -0.065], [-0.026, -0.065]], { turn: s * PI / 2, y: -0.225, lift: 0.018, thick: 0.004, bevel: 0.003 }));
      add(elbow, trim, seam(fore, [[-0.036, -0.15], [0, -0.178], [0.036, -0.15]], { turn: s * PI / 2, wide: 0.007, lift: 0.019, thick: 0.004, sharp: true }));
    });

    // Beine und Stiefel
    player.legs.forEach(({ hip, knee, ankle }, i) => {
      const s = i ? 1 : -1;
      const thigh = THIGH_FORM(s);
      const shin = SHIN_FORM(s);
      add(hip, suit, new THREE.SphereGeometry(0.099, 28, 18).translate(0, -0.01, 0));
      skin(hip, suit, thigh, { lift: 0.007, step: 0.02 });
      piping(hip, thigh, mirrored([[0.012, 0.03], [0.018, -0.1], [-0.016, -0.17], [-0.018, -0.29], [0.014, -0.36], [0.012, -0.45]], s), s * PI / 2, { lift: 0.008, sharp: true });
      line(hip, thigh, mirrored([[-0.1, -0.02], [-0.03, -0.13], [0.0, -0.28], [-0.035, -0.4]], s), 0, { lift: 0.007 });
      line(hip, thigh, mirrored([[0.06, -0.06], [0.03, -0.2], [0.045, -0.34], [0.02, -0.43]], s), 0, { lift: 0.007 });
      line(hip, thigh, [[-0.07, -0.41], [-0.03, -0.385], [0.03, -0.385], [0.07, -0.41]], 0, { lift: 0.007 });
      line(hip, thigh, mirrored([[-0.06, -0.08], [0, -0.2], [0.02, -0.38]], s), PI, { lift: 0.007 });
      add(knee, suit, new THREE.SphereGeometry(0.066, 24, 16).scale(1, 1.05, 1).translate(0, 0, -0.002));
      line(knee, shin, [[-0.045, 0.03], [-0.05, -0.02], [0, -0.055], [0.05, -0.02], [0.045, 0.03]], 0, { lift: 0.008 });
      skin(knee, suit, shin, { low: -0.2, lift: 0.006, step: 0.02 });
      skin(knee, shade, shin, { low: -0.5, lift: 0.004, step: 0.03 });
      skin(ankle, shade, BOOT, { step: 0.02 });
      // Schaft: vorn hochgezogene Spitze, hinten tiefer, mit goldenem Rand
      const r = shin.radius(-0.13);
      const cuff = up => [[-PI * r, -0.09], [-1.7 * r, -0.05], [-0.95 * r, 0.012 + up], [0, -0.05 + up * 0.4], [0.95 * r, 0.012 + up], [1.7 * r, -0.05], [PI * r, -0.09], [PI * r, -0.12], [-PI * r, -0.12]];
      add(knee, navy, panel(shin, cuff(0), { y: -0.12, lift: 0.012, thick: 0.006, bevel: 0.002 }));
      add(knee, trim, seam(shin, cuff(0).slice(0, 7).map(([x, y]) => [x * 0.985, y - 0.12]), { wide: 0.017, lift: 0.014, thick: 0.009, sharp: true }));
      skin(knee, navy, shin, { low: -0.49, high: -0.212, lift: 0.019, step: 0.018 });
      line(knee, shin, [[0, -0.18], [0, -0.44]], 0, { lift: 0.019 });
      add(knee, navyDark, panel(shin, [[-0.026, 0.1], [0, 0.125], [0.026, 0.1], [0.02, -0.11], [-0.02, -0.11]], { y: -0.33, lift: 0.019, thick: 0.005, bevel: 0.003 }));
      for (const y of [-0.415, -0.445]) skin(knee, navyDark, shin, { low: y - 0.011, high: y + 0.011, lift: 0.023, step: 0.01 });
      skin(ankle, navy, BOOT, { lift: 0.004, step: 0.012 });
      skin(ankle, black, BOOT, { low: -0.1, high: -0.076, lift: 0.01, step: 0.01 });
      add(ankle, navyDark, seam(BOOT, [[-0.1, -0.05], [-0.04, -0.02], [0, 0.0], [0.04, -0.02], [0.1, -0.05]], { wide: 0.012, lift: 0.004, thick: 0.004 }));
    });

    this.groups = [];
    for (const [joint, parts] of lots) {
      const group = new THREE.Group();
      for (const [material, list] of parts) {
        const mesh = new THREE.Mesh(merge(list), material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        list.forEach(geometry => geometry.dispose());
      }
      this.groups.push([joint, group]);
    }
    this.buildHead(ZONE, stuff);
    this.cape = new Cape(player, outside, inside);
    this.groups.push([player.group, this.cape.group]);
    for (const [joint, group] of this.groups) { group.visible = false; joint.add(group); }
  }

  // Kopf und Hände kommen aus der Garderobe, mit festem Aussehen und eigenen Haaren
  buildHead(ZONE, stuff) {
    const joint = () => new THREE.Group();
    const dummy = { waist: joint(), head: joint(), face: joint(), body: joint(), arms: [0, 1].map(() => ({ shoulder: joint(), elbow: joint() })), legs: [0, 1].map(() => ({ hip: joint(), knee: joint(), ankle: joint() })) };
    const look = { ...defaultCharacter(), figur: 'mann', haut: 0xe0b08e, augen: 0x3f78b5, frisur: 'lang', haarfarbe: 0x2c1a0f, bart: 'stoppeln' };
    const outfit = dressCharacter(dummy, look, ZONE);
    const head = new THREE.Group();
    const face = new THREE.Group();
    face.scale.setScalar(outfit.headScale);
    face.position.y = -outfit.headDrop;
    face.add(...dummy.face.children);
    head.add(face);
    const neck = outfit.groups.find(({ group, zone }) => zone === ZONE.chest && group.parent === dummy.head).group;
    head.add(neck);
    const hair = stuff({ color: 0x4a2f1c, roughness: 0.46, metalness: 0.05, side: THREE.DoubleSide, map: strands(), bumpMap: strands(), bumpScale: 1.2 });
    const mesh = new THREE.Mesh(merge(mane()), hair);
    mesh.castShadow = true;
    face.add(mesh);
    const done = new Set();
    const beard = new THREE.Color(look.haut).lerp(new THREE.Color(look.haarfarbe), 0.4);
    head.traverse(o => {
      if (!o.isMesh || done.has(o.material) || o.material === hair) return;
      done.add(o.material);
      shadowed(o.material, this.uniforms);
      if (o.material.color.equals(beard)) o.material.color.copy(new THREE.Color(look.haut)).lerp(new THREE.Color(look.haarfarbe), 0.2);
      o.castShadow = true;
    });
    this.groups.push([this.player.head, head]);
    const flesh = neck.children[0].material;
    this.player.arms.forEach(({ elbow }, i) => {
      const hand = new THREE.Mesh(merge(handParts(i ? 1 : -1, 1.08).skin), flesh);
      hand.position.y = 0.014;
      hand.castShadow = true;
      const group = new THREE.Group();
      group.add(hand);
      this.groups.push([elbow, group]);
    });
    for (const { group } of outfit.groups) if (group !== neck) group.traverse(o => o.geometry?.dispose());
  }

  // Rüstung, Kleidung und Flammen kommen auf eine Ebene, die keine Kamera zeigt; so muss niemand ihre Sichtbarkeit verwalten
  show(on) {
    if (this.shown === on) return;
    this.shown = on;
    const mine = new Set(this.groups.map(([, group]) => group));
    const visit = object => {
      if (mine.has(object)) { object.visible = on; return; }
      if (object.isMesh || object.isSprite || object.isLine) object.layers.set(on ? 9 : 0);
      object.children.forEach(visit);
    };
    visit(this.player.group);
    if (!on) return;
    for (const material of this.materials) {
      material.envMap = this.player.armor.envMap;
      material.envMapIntensity = 1.15;
    }
    this.cape.fresh = true;
  }

  // front 0 = Gold, 1 = Schatten
  paint(front, edge) {
    this.uniforms.heldFront.value = front * FRONT_TOP;
    this.uniforms.heldEdge.value.set(edge);
  }

  update(dt) {
    if (!this.shown) return;
    this.uniforms.heldFoot.value = this.player.position.y - 0.05;
    this.cape.update(dt);
  }
}
