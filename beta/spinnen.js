// spinnen.js – der Befehl „Für_Anton“: drei Spinnen zum Einsammeln, danach steht eine über der halben Stadt.
// Alle sitzen still. Gebaut wird in Einheiten der halben Beinspannweite: Mitte am Boden, Blick nach -z
import * as THREE from 'three';
import { BOUNDS } from './city.js';
import { makeSolid, outline } from './koerper.js';
import { heightAt } from './world.js';

const { PI, sin, cos, hypot, max, min, ceil } = Math;
export const COUNT = 3;
const SMALL = 1.3;                // halbe Spannweite der kleinen in Metern
export const HUGE = BOUNDS.x / 2; // Spannweite = halbe Breite der Karte
const HOME = { x: 0, z: 60, y: 5 };
const REACH = 2.6;                // so nah heran sammelt ein
const GROW = 1.3;                 // Sekunden, bis die große steht

const THORAX = { x: 0, y: 0.41, z: -0.03, rx: 0.125, ry: 0.075, rz: 0.16 };
const WARTS = [-1, 1].map(s => ({ x: s * 0.022, y: 0.42, z: 0.6, rx: 0.014, ry: 0.014, rz: 0.04 }));
const BELLY = { x: 0, y: 0.45, z: 0.36, rx: 0.18, ry: 0.15, rz: 0.24 };

// Alle Glieder als Linienzug mit Dicke an jedem Gelenk. foot(x, z) = Höhe, auf der ein Bein aufsetzt
function limbs(foot) {
  const list = [];
  for (const s of [-1, 1]) {
    for (const [turn, long] of [[0.6, 1], [1.22, 0.9], [1.85, 0.88], [2.55, 1]]) {
      const at = (r, y) => [s * sin(turn) * r, y, -cos(turn) * r - 0.03];
      const end = at(long, 0);
      end[1] = foot(end[0], end[2]);
      list.push({ points: [at(0.1, 0.4), at(0.2, 0.43), at(0.46 * long, 0.64), at(0.7 * long, 0.5), at(0.9 * long, 0.17), end], radii: [0.03, 0.031, 0.026, 0.021, 0.013, 0.006], hair: 26 });
    }
    list.push({ points: [[s * 0.07, 0.4, -0.15], [s * 0.13, 0.46, -0.27], [s * 0.115, 0.32, -0.35]], radii: [0.018, 0.017, 0.011], hair: 12 }); // Taster
    list.push({ points: [[s * 0.036, 0.41, -0.17], [s * 0.042, 0.33, -0.225]], radii: [0.032, 0.026], hair: 10 });                          // Kiefer
    list.push({ points: [[s * 0.042, 0.33, -0.225], [s * 0.034, 0.285, -0.225], [s * 0.016, 0.25, -0.2]], radii: [0.014, 0.01, 0.002], fang: true });
  }
  return list;
}

// Wie merge in dronemodels.js, nimmt aber auch Farben mit
function join(parts) {
  const flat = parts.map(part => (part.index ? part.toNonIndexed() : part));
  const all = new THREE.BufferGeometry();
  for (const name of Object.keys(flat[0].attributes)) {
    const data = new Float32Array(flat.reduce((sum, g) => sum + g.attributes[name].array.length, 0));
    let offset = 0;
    for (const { attributes } of flat) { data.set(attributes[name].array, offset); offset += attributes[name].array.length; }
    all.setAttribute(name, new THREE.BufferAttribute(data, flat[0].attributes[name].itemSize));
  }
  return all;
}

function furTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b9b2aa';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 3;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    const [x, y, l, shade] = [random() * 256, random() * 256, 6 + random() * 14, 90 + random() * 165];
    ctx.strokeStyle = `rgb(${shade} ${shade} ${shade} / 0.5)`;
    for (const dy of [0, -256]) { ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.lineTo(x + (random() - 0.5) * 5, y + l + dy); ctx.stroke(); }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const UP = new THREE.Vector3(0, 1, 0);
const DARK = new THREE.Color(0x2b1d17);
const BROWN = new THREE.Color(0x5a3521);
const RUST = new THREE.Color(0xc4622a);

// Figur samt Gruppe; dispose() räumt alles weg
export function buildSpider(foot = () => 0, fine = 1) {
  const group = new THREE.Group();
  const parts = [];
  const fangs = [];
  const hairs = [];
  const paint = (geometry, tone, repeat) => {
    const { position, uv } = geometry.attributes;
    const colors = new Float32Array(position.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      tone(c, position.getX(i), position.getY(i), position.getZ(i), uv.getY(i));
      c.toArray(colors, i * 3);
      uv.setXY(i, uv.getX(i) * repeat[0], uv.getY(i) * repeat[1]);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  };
  const egg = ({ x, y, z, rx, ry, rz }, tone, repeat) => parts.push(paint(new THREE.SphereGeometry(1, 36 * fine, 24 * fine).scale(rx, ry, rz).translate(x, y, z), tone, repeat));
  // Vorderkörper mit hellen Strahlen vom Rücken aus
  egg(THORAX, (c, x, y, z) => c.copy(DARK).lerp(RUST, y > THORAX.y ? max(0, cos(Math.atan2(x, z - THORAX.z) * 8)) ** 6 * 0.55 : 0), [8, 5]);
  // Hinterleib mit Winkelzeichnung auf der Oberseite
  egg(BELLY, (c, x, y, z) => {
    const v = (z - BELLY.z) / BELLY.rz;
    const band = max(0, sin((v * 1.5 - Math.abs(x) * 5) * PI * 2.4)) ** 3;
    c.copy(DARK).lerp(BROWN, 0.35).lerp(RUST, y > BELLY.y ? band * max(0, 1 - Math.abs(x) * 7.5) * 0.9 : 0);
  }, [12, 8]);
  egg({ x: 0, y: 0.415, z: 0.135, rx: 0.045, ry: 0.04, rz: 0.05 }, c => c.copy(DARK), [2, 2]);
  egg({ x: 0, y: 0.445, z: -0.13, rx: 0.075, ry: 0.06, rz: 0.075 }, c => c.copy(DARK).lerp(BROWN, 0.3), [5, 4]); // Kopf mit den Augen
  for (const wart of WARTS) egg(wart, c => c.copy(BROWN), [1, 1]);

  let seed = 11;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const [a, b, way, side, out] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const turn = new THREE.Quaternion();
  const hair = (at, normal, long) => hairs.push(new THREE.Matrix4().compose(at.clone(), new THREE.Quaternion().setFromUnitVectors(UP, normal), new THREE.Vector3(long * 0.055, long, long * 0.055)));
  for (const { points, radii, hair: many = 0, fang } of limbs(foot)) for (let i = 1; i < points.length; i++) {
    a.fromArray(points[i - 1]);
    b.fromArray(points[i]);
    const [r0, r1] = [radii[i - 1], radii[i]];
    way.subVectors(b, a);
    const long = way.length();
    turn.setFromUnitVectors(UP, way.normalize());
    // In der Mitte kräftiger, zu den Gelenken schmaler
    const tube = new THREE.CylinderGeometry(r1, r0, long, 14 * fine, 8, true);
    const p = tube.attributes.position;
    for (let k = 0; k < p.count; k++) { const swell = 0.86 + 0.24 * sin((p.getY(k) / long + 0.5) * PI); p.setX(k, p.getX(k) * swell); p.setZ(k, p.getZ(k) * swell); }
    tube.computeVertexNormals();
    const tone = (c, x, y, z, v) => c.copy(DARK).lerp(RUST, max(0, 1 - Math.abs(v - 0.88) * 9) * 0.85);
    const lot = fang ? fangs : parts;
    lot.push(paint(tube, tone, [3, max(1, Math.round(long / 0.05))]).applyQuaternion(turn).translate(...a.clone().lerp(b, 0.5).toArray()));
    lot.push(paint(new THREE.SphereGeometry(r1 * 0.97, 12 * fine, 8 * fine).translate(b.x, b.y, b.z), c => c.copy(DARK), [2, 1]));
    side.set(way.y, -way.x, 0.01).normalize();
    for (let n = 0; n < many; n++) {
      const t = random();
      out.copy(side).applyAxisAngle(way, random() * PI * 2);
      const at = a.clone().lerp(b, t).addScaledVector(out, (r0 + (r1 - r0) * t) * 0.95);
      hair(at, out.addScaledVector(way, 0.7).normalize(), 0.018 + random() * 0.02);
    }
  }
  for (const [body, count] of [[BELLY, 700], [THORAX, 160]]) for (let n = 0; n < count; n++) {
    const [u, v] = [random() * PI * 2, Math.acos(random() * 1.7 - 0.7)];
    out.set(sin(v) * cos(u), cos(v), sin(v) * sin(u));
    const at = new THREE.Vector3(body.x + out.x * body.rx, body.y + out.y * body.ry, body.z + out.z * body.rz);
    hair(at, out.set(out.x / body.rx, out.y / body.ry, out.z / body.rz + 3).normalize(), 0.016 + random() * 0.022);
  }

  const map = furTexture();
  const fur = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, vertexColors: true, roughness: 0.85 });
  const horn = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.25, metalness: 0.3 });
  const bristle = new THREE.MeshStandardMaterial({ color: 0x6b4630, roughness: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xff3b1f });
  const add = (geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = material !== glow; group.add(mesh); return mesh; };
  add(join(parts), fur);
  add(join(fangs), horn);
  // Acht Augen: zwei große vorn, sechs kleine darum
  const eyes = [];
  for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.02, 0.462, -0.198, 0.013], [0.046, 0.47, -0.18, 0.0085], [0.022, 0.488, -0.178, 0.0075], [0.052, 0.488, -0.155, 0.0065]]) eyes.push(new THREE.SphereGeometry(r, 12, 8).translate(s * x, y, z));
  add(join(eyes), glow);
  const bristles = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 4, 1, true).translate(0, 0.5, 0), bristle, hairs.length);
  hairs.forEach((m, i) => bristles.setMatrixAt(i, m));
  bristles.frustumCulled = false;
  group.add(bristles);
  const dispose = () => {
    group.removeFromParent();
    group.traverse(o => { o.geometry?.dispose(); });
    for (const thing of [map, fur, horn, bristle, glow]) thing.dispose();
    bristles.dispose();
  };
  return { group, dispose };
}

// Hitboxen der großen Spinne: Beine als Kette kurzer Säulen, der Leib in Scheiben. put rechnet Einheiten in Weltmaße um
function hull(put, size, foot) {
  const [towers, solids] = [[], []];
  for (const { points, radii } of limbs(foot)) for (let i = 1; i < points.length; i++) {
    const [a, b] = [put(points[i - 1]), put(points[i])];
    const [r0, r1] = [radii[i - 1] * size, radii[i] * size];
    const [flat, rise] = [hypot(b[0] - a[0], b[2] - a[2]), Math.abs(b[1] - a[1])];
    const thick = max(1, min(r0, r1));
    const steps = max(1, ceil(max(flat / thick, rise / thick / 2)));
    const slant = flat / (hypot(flat, rise) || 1); // flache Glieder sind nach oben so dick wie rund, steile kaum
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const [x, y, z] = a.map((v, n) => v + (b[n] - v) * t);
      const r = (r0 + (r1 - r0) * t) * (0.86 + 0.24 * sin(t * PI));
      const half = rise / steps / 2 + r * slant * 0.8;
      towers.push({ x, z, radius: r, foot: r, tip: r, base: y - half, top: y + half, hang: y - half });
    }
  }
  for (const { x, y, z, rx, ry, rz } of [THORAX, BELLY, { x: 0, y: 0.415, z: 0.135, rx: 0.045, ry: 0.04, rz: 0.05 }, { x: 0, y: 0.445, z: -0.13, rx: 0.075, ry: 0.06, rz: 0.075 }, ...WARTS]) {
    const ring = angle => Array.from({ length: 28 }, (_, i) => { const p = put([x + cos(i / 28 * PI * 2) * rx * cos(angle), 0, z + sin(i / 28 * PI * 2) * rz * cos(angle)]); return [p[0], p[2]]; });
    const level = angle => put([0, y + ry * sin(angle), 0])[1];
    const hang = level(-PI / 2);
    const STEPS = 22; // je Hälfte; zum Scheitel hin immer feiner, so steht man oben auf dem Rücken
    for (let i = -STEPS; i < STEPS; i++) {
      const [low, high] = [i, i + 1].map(k => k / STEPS * PI / 2);
      const mid = ring((low + high) / 2);
      solids.push(makeSolid([{ y: level(low), points: mid }, { y: level(high), points: mid }], { hang }));
    }
  }
  return { towers, solids };
}

export class Spiders {
  // say zeigt eine Meldung, quake lässt das Bild beben, found/arrive machen Klang und Staub
  constructor(scene, { world, player, say, quake, found, arrive }) {
    Object.assign(this, { scene, world, player, say, quake, found, arrive, small: [], got: 0, giant: null });
  }

  get active() { return !!this.giant; }

  // Der Befehl: große weg, sonst drei kleine vor die Figur
  call(yaw) {
    if (this.giant) { this.clear(); return 'Die Riesenspinne ist weg'; }
    this.clear();
    const { player, world } = this;
    const from = player.position.clone();
    from.y += 1;
    const ahead = new THREE.Vector3(-sin(yaw), 0, -cos(yaw));
    const right = new THREE.Vector3(cos(yaw), 0, -sin(yaw));
    const floating = player.flying && from.y - 1 - world.floorAt(from.x, from.z, from.y) > 5;
    for (let i = 0; i < COUNT; i++) {
      // So weit nach vorn, wie der Weg frei ist
      // Keine genau in der Mitte, dort verdeckt die Figur die Sicht
      const way = ahead.clone().multiplyScalar([7, 9.5, 7.5][i]).addScaledVector(right, [-3.4, 2, 5.6][i]);
      const far = way.length();
      way.normalize();
      let d = 0;
      const p = from.clone();
      while (d < far && !world.blocked(p.copy(from).addScaledVector(way, d + 1.2))) d += 0.25;
      const at = from.clone().addScaledVector(way, d);
      at.y = floating ? at.y - 1 : world.floorAt(at.x, at.z, at.y);
      this.small.push(this.sit(at, yaw - [-0.4, 0.2, 0.6][i], floating));
    }
    return `Drei Spinnen sitzen vor dir${floating ? ' in der Luft' : ''}, sie tun nichts. Berühre sie zum Einsammeln`;
  }

  sit(at, yaw, floating) {
    const { group, dispose } = buildSpider();
    group.scale.setScalar(SMALL);
    group.position.copy(at);
    group.rotation.y = yaw + PI; // schaut die Figur an
    const gold = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.8, depthWrite: false });
    const mark = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.09, 48).rotateX(-PI / 2).translate(0, 0.04, 0), gold);
    group.add(mark);
    if (floating) group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 24, 5).translate(0, 12.55, 0.2), gold)); // hängt am Faden
    this.scene.add(group);
    return { at, group, dispose: () => { dispose(); gold.dispose(); } };
  }

  update(dt) {
    const { player } = this;
    for (const spider of [...this.small]) {
      const dy = max(0, Math.abs(spider.at.y + 0.3 - player.position.y - 1) - 1);
      if (hypot(spider.at.x - player.position.x, dy, spider.at.z - player.position.z) > REACH) continue;
      this.small.splice(this.small.indexOf(spider), 1);
      spider.dispose();
      this.got++;
      this.found(spider.at);
      if (this.got < COUNT) this.say(`Spinne ${this.got} von ${COUNT} eingesammelt`);
      else this.summon();
    }
    if (this.giant) this.tower(dt);
  }

  summon() {
    const { world, player } = this;
    const size = HUGE;
    // Blick möglichst zur Figur, aber so gedreht, dass keine Beine durch Turm oder Flugzeugträger gehen
    const face = Math.atan2(HOME.x - player.position.x, HOME.z - player.position.z);
    const spot = new THREE.Vector3();
    const placed = yaw => {
      const [c, s] = [cos(yaw), sin(yaw)];
      const put = ([x, y, z]) => [HOME.x + (x * c + z * s) * size, HOME.y + y * size, HOME.z + (z * c - x * s) * size];
      const foot = (x, z) => { const [u, , v] = put([x, 0, z]); return (heightAt(u, v) - HOME.y) / size; };
      return { yaw, put, foot };
    };
    let best = null;
    for (let i = 0; i < 24; i++) {
      const turn = ceil(i / 2) * (i % 2 ? 1 : -1) * PI / 12;
      const pose = placed(face + turn);
      const hits = hull(pose.put, size, pose.foot);
      let cost = Math.abs(turn) * 4;
      for (const t of hits.towers) if (t.base > 60 && world.blocked(spot.set(t.x, (t.base + t.top) / 2, t.z))) cost += 3;
      if (!best || cost < best.cost) best = { ...pose, hits, cost };
    }
    const { group, dispose } = buildSpider(best.foot, 2);
    group.position.set(HOME.x, HOME.y, HOME.z);
    group.rotation.y = best.yaw;
    group.scale.setScalar(0.01);
    group.visible = !world.underground;
    this.scene.add(group);
    this.giant = { group, dispose, hits: best.hits, age: 0, solid: false };
    this.say(world.underground ? 'Alle drei! Draußen über der Stadt steht jetzt etwas Großes' : 'Alle drei! Schau mal nach oben');
    this.arrive();
  }

  // Wächst aus der Straße und steht dann still
  tower(dt) {
    const { giant, world, player } = this;
    giant.group.visible = !world.underground;
    if (giant.age < GROW) {
      giant.age = min(GROW, giant.age + dt);
      const k = 1 - (1 - giant.age / GROW) ** 3;
      giant.group.scale.setScalar(max(0.01, k * HUGE));
      this.quake(0.5 * (1 - giant.age / GROW) + 0.1);
      if (giant.age >= GROW) world.shade?.center.set(0, 1e6, 0); // Fernschatten neu zeichnen
      return;
    }
    // Fest wird sie erst, wenn die Figur nicht mitten in ihr steckt
    if (giant.solid) return;
    const { x, y, z } = player.position;
    const inside = giant.hits.towers.some(t => y < t.top + 1 && y + 3 > t.base && hypot(x - t.x, z - t.z) < t.radius + 2)
      || giant.hits.solids.some(s => y < s.top + 1 && y + 3 > s.bottom && outline(s, x, z, s.bottom, 2));
    if (inside) return;
    world.place(giant.hits);
    giant.solid = true;
  }

  clear() {
    for (const spider of this.small.splice(0)) spider.dispose();
    this.got = 0;
    const { giant, world } = this;
    if (!giant) return;
    if (giant.solid) world.remove(giant.hits);
    giant.dispose();
    this.giant = null;
    world.shade?.center.set(0, 1e6, 0);
  }
}
