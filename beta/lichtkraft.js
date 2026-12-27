// lichtkraft.js – zwei Kräfte von Sentry: Lichtdoppel, die selbst auf Gegner losgehen, und Speere, die vom Himmel fallen.
// hero ist die Goldkraft: gibt Gegner, Schaden, Klang und Effekte
import * as THREE from 'three';
import { Ghosts } from './fx.js';

const rand = THREE.MathUtils.randFloat;
const UP = new THREE.Vector3(0, 1, 0);
const TURN = Math.PI * 2;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const alive = target => target && !(target.respawn > 0);

// ---------- Lichtdoppel ----------

const FAN = 0.32;     // Sekunden zum Auffächern
const SPEED = 150;
const REACH = 170;    // so weit um die Figur suchen sie Gegner

export class Doubles {
  constructor(scene, hero, count = 6) {
    this.hero = hero;
    this.count = count;
    this.ghosts = new Ghosts(scene, count);
    this.list = [];
    this.step = vec(0, 0, 0);
    this.home = new THREE.Matrix4();
  }

  // way: Blickrichtung, dorthin ziehen sie, wenn niemand da ist
  start(power, way) {
    const { hero, hero: { player } } = this;
    this.stop();
    this.power = power;
    this.way = way.clone();
    // So sehen die Doppel aus: gestreckt im Anflug. Danach steht die Figur wieder wie zuvor
    const { act } = player;
    const kept = structuredClone([player.joints, player.lean, player.bank]);
    player.act = { pose: 'punch', lean: 1.2, bank: 0, thrust: 0, snap: 45 };
    for (let i = 0; i < 12; i++) player.perform(0.02);
    const origin = player.position.clone();
    const { heading } = player;
    for (let i = 0; i < this.count; i++) {
      const ghost = this.ghosts.add(player, hero.spec.glow, { life: power.time + 1, power: 1.25 });
      this.list.push({ ghost, origin, heading, face: heading, pos: origin.clone(), side: (i + 0.5) / this.count * TURN, target: null, rest: i * 0.07 });
    }
    player.act = act;
    [player.joints, player.lean, player.bank].forEach((now, i) => Object.assign(now, kept[i]));
  }

  // Nächster Gegner, um den sich noch am wenigsten Doppel kümmern
  choose(double) {
    let best = null;
    for (const target of this.hero.foes(this.hero.player.position, REACH)) {
      const busy = this.list.filter(d => d !== double && d.target === target).length;
      const cost = target.group.position.distanceTo(double.pos) + busy * 60;
      if (!best || cost < best.cost) best = { target, cost };
    }
    return best?.target ?? null;
  }

  update(t, dt) {
    const { hero, hero: { player, effects, spec: { glow } }, step } = this;
    const right = vec(Math.cos(player.heading), 0, -Math.sin(player.heading));
    for (const double of this.list) {
      const { pos, ghost } = double;
      if (t < FAN || (double.rest -= dt) > 0) {
        if (t < FAN) { // Kranz rund um die Figur
          const k = 1 - (1 - t / FAN) ** 3;
          pos.copy(player.position).addScaledVector(right, Math.cos(double.side) * 5 * k).addScaledVector(UP, Math.sin(double.side) * 3.4 * k);
        }
      } else {
        if (!alive(double.target)) double.target = this.choose(double);
        const { target } = double;
        const goal = target ? target.group.position : hero.a.copy(player.position).addScaledVector(this.way, 45).addScaledVector(right, Math.cos(double.side + t * 3) * 14).addScaledVector(UP, Math.sin(double.side + t * 3) * 10);
        step.copy(goal).sub(pos);
        const far = step.length();
        const hit = target ? target.radius + 1.5 : 1;
        step.normalize();
        double.face = Math.atan2(-step.x, -step.z);
        pos.addScaledVector(step, Math.min(SPEED * dt, Math.max(0, far - hit)));
        effects.sparks(pos, 2, glow, { speed: 2, push: step.clone().multiplyScalar(-22), size: 0.9, life: 0.35, gravity: 0 });
        if (target && far <= hit + SPEED * dt) this.strike(double, target, step);
      }
      this.pose(double);
      ghost.material.uniforms.age.value = 0; // verblasst erst beim Zerspringen
    }
  }

  strike(double, target, way) {
    const { hero, hero: { effects, world, sound, spec: { glow } }, power } = this;
    const at = target.group.position.clone();
    world.hurt(target, power.damage);
    if (alive(target)) hero.fling(target, double.pos, 26);
    effects.fx.spawn('flare', at, { color: glow, from: 1.5, to: 5, life: 0.16 });
    effects.fx.spawn('ring', at, { color: 0xffffff, edge: glow, from: 0.4, to: 8, life: 0.32, normal: way });
    effects.sparks(at, 18, glow, { speed: 16, push: way.clone().multiplyScalar(18), size: 1, life: 0.5 });
    if (hero.often('double', 0.09, hero.player.time)) sound.play('impact', 0.7);
    hero.shakeView(0.18);
    double.pos.addScaledVector(way, target.radius * 2 + 4); // schießt durch ihn hindurch
    double.rest = 0.12;
    double.target = null;
  }

  pose({ ghost: { group }, pos, origin, heading, face }) {
    // Die Kopie steht fest an ihrem Entstehungsort: dorthin zurück, drehen, an den neuen Platz
    group.matrix.makeRotationY(face - heading).setPosition(pos).multiply(this.home.makeTranslation(-origin.x, -origin.y, -origin.z));
    group.matrixWorldNeedsUpdate = true;
  }

  // Am Ende zerspringt jeder zu Licht und reißt mit, was neben ihm steht
  finish() {
    const { hero, hero: { effects, spec: { glow, edge } }, power } = this;
    for (const { pos } of this.list) {
      const at = pos.clone().setY(pos.y + 1);
      hero.wave(at, power.radius, power.burst, 45);
      effects.fx.spawn('shock', at, { color: glow, edge, from: 0.5, to: power.radius, life: 0.5 });
      effects.motes(at, glow, 22, { spread: 1.2, rise: 5, size: 0.3, life: 1.1 });
      effects.sparks(at, 24, glow, { speed: 24, size: 1.1, life: 0.6 });
    }
  }

  stop() { this.ghosts.clear(); this.list = []; }
}

// ---------- Himmelsspeere ----------

const HIGH = 62;
const FALL = 330;

export class Spears {
  constructor(scene, hero, count = 18) {
    this.hero = hero;
    const blade = new THREE.OctahedronGeometry(1).scale(0.16, 4.6, 0.16).translate(0, 4.6, 0);
    // Klinge, Parierstange und Schein
    const guard = new THREE.OctahedronGeometry(1).scale(0.62, 0.5, 0.12).translate(0, 6.2, 0);
    const haloShape = new THREE.OctahedronGeometry(1, 1).scale(0.5, 5.4, 0.5).translate(0, 4.6, 0);
    const steel = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe09a).multiplyScalar(1.6), fog: false });
    const halo = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.items = Array.from({ length: count }, () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(blade, steel), new THREE.Mesh(guard, steel), new THREE.Mesh(haloShape, halo));
      group.visible = false;
      group.scale.setScalar(1.5);
      scene.add(group);
      return { group, state: 'idle', tip: group.position, way: vec(0, -1, 0) };
    });
  }

  start(power, center) {
    const { effects, spec: { glow, edge } } = this.hero;
    this.stop();
    Object.assign(this, { power, center, owed: 0, next: 0 });
    const sky = center.clone().setY(center.y + HIGH);
    for (const [at, size, spin] of [[sky, power.radius * 0.8, 0.9], [sky.clone().setY(sky.y - 5), power.radius * 0.45, -1.6], [center.clone().setY(center.y + 0.4), power.radius, 0.5]]) {
      effects.fx.spawn('glyph', at, { color: glow, edge, from: 2, to: size, life: power.time + 0.5, normal: UP, spin, ease: 6 });
    }
    effects.fx.spawn('ring', center.clone().setY(center.y + 0.5), { color: glow, from: power.radius * 1.2, to: power.radius, life: 0.5, normal: UP });
  }

  // Der Reihe nach auf jeden Gegner im Kreis, sonst irgendwohin
  drop() {
    const item = this.items.find(i => i.state === 'idle');
    if (!item) return;
    const { hero, center, power } = this;
    const foes = hero.foes(center, power.radius);
    const target = foes.length ? foes[this.next++ % foes.length] : null;
    const a = rand(0, TURN);
    const r = Math.sqrt(Math.random()) * power.radius * 0.85;
    item.goal = target ? target.group.position.clone() : vec(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
    if (!target) item.goal.y = this.floor(item.goal.setY(center.y));
    item.target = target;
    item.way.set(rand(-0.22, 0.22), -1, rand(-0.22, 0.22)).normalize();
    item.tip.copy(item.goal).addScaledVector(item.way, -HIGH);
    item.group.quaternion.setFromUnitVectors(UP, this.hero.a.copy(item.way).negate());
    item.group.visible = true;
    item.state = 'fall';
  }

  // Oberste Fläche unter dem Punkt, damit Speere auch in Dächern stecken
  floor(p) { return this.hero.world.floorAt(p.x, p.z, Math.max(p.y, this.center.y) + HIGH); }

  update(t, dt) {
    const { power, hero, hero: { effects, spec: { glow } } } = this;
    if (t > 0.45 && t < power.time - 0.55) for (this.owed += dt; this.owed >= power.gap; this.owed -= power.gap) this.drop();
    for (const item of this.items) {
      if (item.state === 'fall') {
        if (alive(item.target)) item.goal.copy(item.target.group.position);
        const way = FALL * dt;
        const left = item.tip.y - item.goal.y;
        effects.sparks(item.tip, 2, glow, { speed: 2, push: vec(0, 30, 0), size: 1, life: 0.3, gravity: 0 });
        if (left > way) item.tip.addScaledVector(item.way, way);
        else this.land(item);
      } else if (item.state === 'stuck' && item.target) item.tip.copy(item.target.group.position).addScaledVector(item.way, 1.5);
      if (item.state === 'stuck' && item.target && !alive(item.target)) { item.target = null; this.sink(item); }
    }
    if (hero.often('spears', 0.05, t)) effects.motes(this.center, glow, 3, { spread: power.radius * 0.5, rise: 6, size: 0.3, life: 0.9 });
  }

  // Der Getroffene ist zerstört: Der Speer fällt weiter bis auf den Boden
  sink(item) {
    item.goal.y = this.hero.world.floorAt(item.tip.x, item.tip.z, item.tip.y + 0.5);
    item.goal.x = item.tip.x;
    item.goal.z = item.tip.z;
    item.state = 'fall';
  }

  land(item) {
    const { hero, hero: { effects, world, sound, spec: { glow } }, power } = this;
    item.tip.copy(item.goal);
    item.state = 'stuck';
    const { target } = item;
    if (alive(target)) {
      target.numb = Math.max(target.numb ?? 0, power.pin); // festgenagelt
      target.blind = Math.max(target.blind ?? 0, power.pin);
      world.hurt(target, power.damage);
    }
    effects.fx.spawn('ring', item.tip, { color: 0xffffff, edge: glow, from: 0.4, to: 9, life: 0.35, normal: UP });
    effects.fx.spawn('flare', item.tip, { color: glow, from: 1, to: 6, life: 0.18 });
    effects.sparks(item.tip, 16, glow, { speed: 16, push: vec(0, 14, 0), size: 1, life: 0.6 });
    if (!target) effects.shards(item.tip, 8, new THREE.Color(0x6a6460), { speed: 10, size: 0.4, life: 1, up: 8 });
    if (hero.often('spear', 0.07, hero.player.time)) sound.play('spear');
    hero.shakeView(0.35);
  }

  // Alle steckenden Speere springen im selben Augenblick
  finish() {
    const { hero, hero: { effects, spec: { glow, edge } }, power } = this;
    const stuck = this.items.filter(i => i.state !== 'idle');
    for (const [i, { tip }] of stuck.entries()) {
      const at = tip.clone();
      hero.wave(at, power.blast, power.burst, 60);
      effects.fx.spawn('shock', at, { color: glow, edge, from: 0.5, to: power.blast, life: 0.5, power: 1.1 });
      if (i % 2) continue;
      effects.fx.spawn('pillar', at, { color: glow, edge, from: 0.6, to: 1.1, life: 0.7, power: 1, stretch: { x: 1.6, y: 34, z: 1.6 } });
      effects.sparks(at, 20, glow, { speed: 30, push: vec(0, 18, 0), size: 1.3, life: 0.8 });
    }
    if (stuck.length) {
      hero.sound.play('nova');
      hero.shakeView(1);
      hero.punchView(12);
      hero.white = 0.6;
    }
  }

  stop() { for (const item of this.items) { item.state = 'idle'; item.group.visible = false; item.target = null; } }
}
