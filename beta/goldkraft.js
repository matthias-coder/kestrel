// goldkraft.js – Sentry und Void: Freischalten, Formwechsel, Fähigkeiten, Passive, Ultimates und ihre Kamerafahrten.
// Werte stehen in sentrywerte.js, die Figur in held.js, Ranken und Nacht in schatten.js. Zugang nur über den Konsolenbefehl „sentry“
import * as THREE from 'three';
import { Held } from './held.js';
import { ZONE } from './player.js';
import { Cooldowns, FORMS, OTHER, TURN_WAIT, nearLine } from './sentrywerte.js';
import { Grips, Night, Pool, Sun, Tendrils } from './schatten.js';
import { HERO_FOES } from './net.js';
import { Doubles, Spears } from './lichtkraft.js';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const TURN = Math.PI * 2;
const INK = new THREE.Color(0x050309);
const MURK = new THREE.Color(0x1a0f33);
const DUST = new THREE.Color(0xc9b48f);
const ARC = { gold: 0xfff0c0, void: 0xb08cff };
const rand = THREE.MathUtils.randFloat;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export class Goldkraft {
  // aim(): Zielpunkt, prey(): erfasstes Ziel, free(punkt): passt die Figur dorthin, sheltered(): Halle, Aufzug und so weiter
  // share(liste): Kraft an die Mitspieler, turned(): Form hat gewechselt. In spiegel.js läuft dieselbe Klasse an der Figur eines Freundes
  // began(titel) und ended() rahmen Cutscenes ein, worn(leise) nach dem Ablegen: ohne Anzug dastehen, leise = gleich kommt ein anderer
  constructor(scene, { player, world, effects, sound, say, shake, punch, aim, prey, free, sheltered, began, ended, worn, share = () => {}, turned = () => {} }) {
    Object.assign(this, { scene, player, world, effects, sound, say, shakeView: shake, punchView: punch, aim, prey, free, sheltered, began, ended, worn, share, turned });
    this.form = null;
    this.clock = new Cooldowns();
    this.jobs = [];      // laufende Wirkungen: { id, time, end, tick(t, dt), stop() }
    this.cine = null;    // laufende Cutscene
    this.dash = null;
    this.rate = 1;
    this.slow = 0;       // Rest der Zeitlupe nach schweren Treffern
    this.white = 0;
    this.shot = null;    // Kamerafahrt
    this.weight = 0;
    this.fist = 0;
    this.side = 1;
    this.waits = {};
    this.a = vec(0, 0, 0);
    this.b = vec(0, 0, 0);
  }

  // Schwere Teile entstehen erst beim ersten Freischalten
  build() {
    if (this.held) return;
    const { scene, player, world } = this;
    this.held = new Held(player, ZONE);
    this.tendrils = new Tendrils(scene);
    this.pool = new Pool(scene);
    this.night = new Night(scene, world);
    this.sun = new Sun(scene);
    this.doubles = new Doubles(scene, this);
    this.spears = new Spears(scene, this);
    this.grips = new Grips(scene, this);
  }

  get on() { return !!this.form; }
  get spec() { return FORMS[this.form]; }
  get drives() { return !!(this.cine || this.dash); }   // die Regie bewegt die Figur
  get pace() { return this.slow > 0 ? 0.22 : 1; }
  get guarded() { return this.drives || this.has('doppel') || this.has('nebel'); }
  has(id) { return this.jobs.some(job => job.id === id); }

  chest() { return this.player.position.clone().setY(this.player.position.y + 1.2); }
  hand(i) { return this.player.arms[i].elbow.localToWorld(vec(0, -0.42, 0)); }
  ahead() { return vec(-Math.sin(this.player.heading), 0, -Math.cos(this.player.heading)); }
  floor(p) { return this.world.floorAt(p.x, p.z, p.y + 1); }
  often(name, gap, now) { if (now - (this.waits[name] ?? -9) < gap && now >= (this.waits[name] ?? -9)) return false; this.waits[name] = now; return true; }

  // ---------- Freischalten und Ablegen ----------

  persona() {
    const { name, glow, tuning, hover, integrity, hit } = this.spec;
    return { form: this.form, name, glow, tuning, hover, integrity, hit };
  }

  enter(form = 'gold') {
    this.build();
    const { player, held } = this;
    this.quit();
    this.clock.reset();
    player.stopHyper();
    player.maskOpen = false;
    this.form = form;
    player.setPersona(this.persona());
    player.vigor.reset();
    player.energy = 100;
    held.show(true);
    held.paint(form === 'void' ? 1 : 0, FORMS.void.glow);
    this.unlockBlast();
    this.turned();
  }

  // Sentry ist ein eigener Anzug: Wer ihn ablegt, trägt keinen mehr
  leave(quiet = false) {
    if (!this.on) return;
    const { glow } = this.spec;
    if (!quiet) {
      this.effects.ghosts.add(this.player, glow, { life: 1, power: 1.2 });
      this.effects.nova(this.player.position, 12, glow);
      this.effects.motes(this.chest(), glow, 60, { spread: 1, rise: 5, size: 0.24, life: 1.4 });
      this.sound.play('formBack');
      this.shakeView(0.5);
    }
    this.quit();
    this.form = null;
    this.held.show(false);
    this.player.setPersona(null);
    this.worn(quiet);
    this.turned();
  }

  unlockBlast() {
    const { effects, player } = this;
    const { fx, arcs } = effects;
    const { glow, edge } = this.spec;
    const at = this.chest();
    effects.nova(player.position, 44, glow);
    fx.spawn('pillar', player.position, { color: glow, edge, from: 0.6, to: 1.4, life: 1.1, power: 1.3, stretch: { x: 3, y: 70, z: 3 } });
    fx.spawn('fireball', at, { color: glow, edge, from: 0.8, to: 3.4, life: 0.5 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TURN;
      arcs.add(at.clone().add(vec(Math.cos(a) * 9, 52, Math.sin(a) * 9)), at.clone().add(vec(Math.cos(a) * 2.5, -1, Math.sin(a) * 2.5)), ARC[this.form], { jag: 5, width: 1.1, life: 0.5, forks: 5, delay: i * 0.05 });
    }
    effects.motes(at, glow, 90, { spread: 2.5, rise: 9, size: 0.34, life: 1.8 });
    this.white = 1;
    this.shakeView(1);
    this.punchView(16);
    this.sound.play('unlock');
  }

  // Alles Laufende beenden, Licht zurück. Form und Abklingzeiten bleiben
  quit() {
    if (this.drives || this.jobs.length) this.tell('halt');
    if (this.cine) this.cut(false);
    this.endDash(false);
    for (const job of this.jobs.splice(0)) job.stop?.();
    this.slow = this.white = this.weight = this.fist = 0;
    this.shot = null;
    this.rate = 1;
    this.haste(1);
    if (!this.held) return;
    this.tendrils.clear();
    this.pool.life = 0;
    this.pool.update(0);
    this.night.clear();
    this.sun.hide();
    this.doubles.stop();
    this.spears.stop();
    this.grips.clear();
    for (const target of this.world.targets) target.numb = target.blind = 0;
  }

  // Neustart: gleiche Form, frische Kräfte
  reset() {
    if (!this.on) return;
    this.quit();
    this.clock.reset();
    this.player.vigor.reset();
    this.held.cape.fresh = true;
  }

  haste(k) {
    if (!this.on) return;
    const { player } = this;
    const base = this.spec.tuning;
    for (const key of ['walkSpeed', 'flySpeed', 'boostSpeed', 'climbSpeed', 'hyperSpeed', 'accel']) player.tuning[key] = base[key] * k;
  }

  // ---------- Tasten ----------

  press(slot) {
    const power = this.spec.powers[slot];
    if (this.drives) return;
    if (!this.allowed(power)) return;
    const note = this.note();
    if (this[power.id](power) === false) return;
    this.clock.start(power.id, power.wait);
    this.tell(power.id, note);
  }

  // Was die Mitspieler brauchen, um eine Kraft nachzuspielen: Ort, Zielpunkt und die Gegner ringsum. targets[0] ist das erfasste Ziel
  note(targets = null) {
    const { player } = this;
    const prey = this.prey();
    const far = t => (t === prey ? -1 : t.group.position.distanceTo(player.position));
    targets ??= this.foes(player.position, 300).sort((a, b) => far(a) - far(b)).slice(0, HERO_FOES);
    return {
      from: player.position.clone(), aim: this.aim().clone(), locked: prey && targets[0] === prey ? 1 : 0,
      foes: targets.flatMap(t => [...t.group.position.toArray(), t.radius, Math.min(t.hp ?? 100, 1e6), t.velocity ? 1 : 0]),
    };
  }

  tell(id, { from, aim, locked, foes } = this.note([]), extra = 0) {
    this.share([id, performance.now(), ...[...from.toArray(), ...this.player.position.toArray(), ...aim.toArray(), extra, locked, ...foes].map(n => Math.round(n * 100) / 100)]);
  }

  ult() {
    const { ult } = this.spec;
    if (this.drives || !this.allowed(ult)) return;
    this.clock.start(ult.id, ult.wait);
    for (const job of this.jobs.splice(0)) job.stop?.();
    const note = this.note();
    this[ult.id](ult);
    this.tell(ult.id, note);
  }

  allowed({ id, name }) {
    if (this.sheltered()) { this.say(`${name} geht nur draußen`); return false; }
    const left = this.clock.seconds(id);
    if (left > 0) { this.say(`${name}: noch ${left.toFixed(1)} s`); this.sound.play('warn'); return false; }
    return true;
  }

  // ---------- Schaden und Wirkung auf Gegner ----------

  foes(center, reach) { return this.world.targets.filter(t => !(t.respawn > 0) && t.group.position.distanceTo(center) < reach + t.radius); }

  // Erfasstes Ziel, sonst der Gegner, der am nächsten an der Blickrichtung liegt
  aimed(reach, fits = () => true) {
    const chest = this.chest();
    const way = this.aim().clone().sub(chest).normalize();
    const free = this.foes(chest, reach).filter(fits);
    const prey = this.prey();
    if (prey && free.includes(prey)) return prey;
    const angle = t => this.a.copy(t.group.position).sub(chest).normalize().angleTo(way);
    return free.filter(t => angle(t) < 0.3).sort((a, b) => angle(a) - angle(b))[0] ?? null;
  }

  fling(target, from, force) {
    if (!target.velocity) return; // Einsatzgegner folgen ihrem eigenen Ablauf
    const way = target.group.position.clone().sub(from).normalize();
    way.y = Math.max(way.y, 0) + 0.35;
    target.velocity.copy(way.setLength(force));
    target.flung = 1.1;
  }

  heal(amount) { const { vigor } = this.player; vigor.value = Math.min(vigor.max, vigor.value + amount); }

  // Druckwelle: Schaden für alle ringsum, wer überlebt, fliegt weg
  wave(center, radius, damage, force) {
    let hits = 0;
    for (const target of this.foes(center, radius)) {
      const at = target.group.position.clone();
      this.world.hurt(target, damage);
      this.effects.sparks(at, 16, this.spec.glow, { speed: 20, size: 1, life: 0.6 });
      if (!(target.respawn > 0)) this.fling(target, center, force);
      hits++;
    }
    if (!this.world.underground) this.world.city.traffic.blast(center, Math.min(120, radius), 16, 2.5);
    return hits;
  }

  // ---------- Kamera ----------

  // from und to: rechts, oben, voraus aus Sicht der Figur bei Beginn. base und look liefern Punkte
  film(time, { from, to = from, base = () => this.chest(), look = () => this.chest(), fov = 60, fovTo = fov, roll = 0, soft = 7, yaw = this.player.heading, open = false }) {
    this.shot = { from, to, base, look, fov, fovTo, roll, soft, yaw, open, time: 0, end: time };
  }

  // Nach der normalen Kamera aufrufen: blendet weich hinüber und wieder zurück
  placeCamera(camera) {
    const { shot, a, b } = this;
    if (!shot || this.weight < 0.002) return null;
    const k = smoothstep(shot.time / shot.end, 0, 1);
    const [x, y, z] = shot.from.map((n, i) => lerp(n, shot.to[i], k));
    const [sin, cos] = [Math.sin(shot.yaw), Math.cos(shot.yaw)];
    b.copy(shot.look());
    a.copy(shot.base()).add(vec(cos * x - sin * z, y, -sin * x - cos * z)).sub(b);
    const wanted = a.length();
    a.normalize();
    const probe = this.probe ??= vec(0, 0, 0);
    let free = wanted;
    if (shot.open) { // Totale: von schräg oben, wo keine Häuser im Bild stehen
      shot.dir ??= this.clearView(b, wanted, Math.atan2(a.x, a.z));
      a.copy(shot.dir);
    } else for (let d = Math.min(2, wanted); d < wanted; d += wanted > 40 ? 1 : 0.4) if (this.world.solid(probe.copy(b).addScaledVector(a, d))) { free = Math.max(2, d - 0.8); break; }
    a.multiplyScalar(free).add(b);
    if (!this.world.underground) a.y = Math.max(a.y, this.world.floorAt(a.x, a.z, a.y + 0.5) + 0.4);
    const w = this.weight * this.weight * (3 - 2 * this.weight);
    const turn = this.turn ??= new THREE.Object3D();
    turn.position.copy(a);
    turn.up.copy(UP);
    turn.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, UP));
    if (shot.roll) turn.rotateZ(shot.roll);
    camera.position.lerp(a, w);
    camera.quaternion.slerp(turn.quaternion, w);
    return { fov: lerp(shot.fov, shot.fovTo, k), w };
  }

  clearView(center, distance, yaw) {
    const p = vec(0, 0, 0);
    let best = null;
    for (const height of [0.45, 0.7, 0.95, 1.2]) for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5]) {
      const dir = vec(Math.sin(yaw + turn) * Math.cos(height), Math.sin(height), Math.cos(yaw + turn) * Math.cos(height));
      let blocked = 0;
      for (let d = 12; d < distance + 20; d += 4) if (this.world.solid(p.copy(center).addScaledVector(dir, d))) blocked++;
      if (!best || blocked < best.blocked) best = { dir, blocked };
      if (!blocked) return dir;
    }
    return best.dir;
  }

  // ---------- Cutscenes ----------

  // script: { title, time, cues: [[zeit, fn]], shots: [[zeit, film]], hero(t) → { y, pose, lean, … }, tick(t, dt), rate(t), done() }
  play(script) {
    const { player } = this;
    player.stopHyper();
    player.boosting = false;
    player.charge = player.roll = player.aimTime = player.landTime = player.heroTime = player.launchTime = 0;
    player.velocity.set(0, 0, 0);
    player.act = { pose: 'ready', lean: player.lean.x, bank: player.bank.x, thrust: 0 };
    this.cine = { ...script, now: 0, cue: 0, frame: 0, start: player.position.clone(), flew: player.flying, lean: player.lean.x, bank: player.bank.x };
    this.began(script.title);
  }

  runCine(real) {
    const { cine, player } = this;
    this.rate = damp(this.rate, cine.rate?.(cine.now) ?? 1, 18, real);
    const dt = real * this.rate;
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < steps && this.cine === cine; i++) {
      cine.now += dt / steps;
      while (cine.frame < cine.shots.length && cine.shots[cine.frame][0] <= cine.now) {
        const [begin, shot] = cine.shots[cine.frame++];
        this.film((cine.shots[cine.frame]?.[0] ?? cine.time) - begin, shot);
      }
      const { at, ...act } = cine.hero(cine.now);
      const before = player.position.clone();
      player.position.copy(at);
      if (dt > 0) player.velocity.copy(at).sub(before).divideScalar(dt / steps).clampLength(0, 90);
      const k = Math.min(1, cine.now / 0.25);
      Object.assign(player.act, { lean: 0, bank: 0, thrust: 0, gait: 0, fist: false, snap: 24, ...act });
      player.act.lean = lerp(cine.lean, player.act.lean, k);
      player.act.bank = lerp(cine.bank, player.act.bank, k);
      player.flying = act.fly ?? true;
      while (cine.cue < cine.cues.length && cine.cues[cine.cue][0] <= cine.now) cine.cues[cine.cue++][1]();
      player.perform(dt / steps);
    }
    cine.tick?.(cine.now, dt);
    if (cine.now >= cine.time) this.cut(true);
  }

  // Enter überspringt: Was noch aussteht, wirkt trotzdem
  skip() {
    const { cine } = this;
    if (!cine) return;
    this.tell('weiter');
    const { at } = cine.hero(cine.time);
    this.player.position.copy(at);
    while (cine.cue < cine.cues.length) cine.cues[cine.cue++][1]();
    this.cut(true);
  }

  cut(complete) {
    const { cine, player } = this;
    this.cine = null;
    this.rate = 1;
    this.sun.hide();
    player.act = null;
    player.velocity.set(0, 0, 0);
    player.lastVelocity.set(0, 0, 0);
    if (complete) {
      player.flying = cine.stays ?? cine.flew;
      if (!player.flying) player.position.y = this.floor(player.position);
    } else {
      player.position.copy(cine.start);
      player.flying = cine.flew;
    }
    if (this.shot) this.shot.end = Math.min(this.shot.end, this.shot.time);
    cine.done?.(complete);
    this.ended();
  }

  // ---------- Formwechsel ----------

  shift() {
    if (this.drives) return;
    const left = this.clock.seconds('form');
    if (left > 0) return;
    this.clock.start('form', TURN_WAIT);
    this.tell('form', this.note(), OTHER[this.form] === 'void' ? 1 : 0);
    for (const job of this.jobs.filter(j => j.id !== 'nacht')) this.end(job);
    const { player, held, effects } = this;
    const { fx, arcs } = effects;
    const next = OTHER[this.form];
    const dark = next === 'void';
    const from = player.position.clone();
    const lift = player.flying ? 0 : 0.9;
    let changed = false;
    // Halb verwandelt trägt er schon Werte und Farbe der neuen Form; Leben bleibt anteilig
    const change = () => {
      if (changed) return;
      changed = true;
      const share = player.vigor.value / player.vigor.max;
      this.form = next;
      player.setPersona(this.persona());
      player.vigor.value = share * player.vigor.max;
      if (this.has('nacht') && dark) this.haste(FORMS.void.ult.haste);
      this.turned();
    };
    this.sound.play(dark ? 'toVoid' : 'toGold');
    this.play({
      title: FORMS[next].name, time: 1.55,
      rate: t => (t > 0.86 && t < 1.12 ? 0.35 : 1),
      hero: t => {
        const up = smoothstep(t, 0.1, 0.85) * lift - smoothstep(t, 1.2, 1.55) * lift;
        const at = from.clone().setY(from.y + up);
        if (t < 0.86) return { at, pose: dark ? 'crossed' : 'ball', lean: 0.32, snap: 12, fly: lift === 0 || t > 0.1 };
        return { at, pose: 'spread', lean: -0.18 * (1 - smoothstep(t, 1.2, 1.55)), snap: 60, fly: lift === 0 || t < 1.5 };
      },
      shots: [
        [0, { from: [2.6, -0.5, 4.2], to: [1.1, 0.1, 3.3], fov: 48, roll: 0.06 }],
        [0.8, { from: [-1.6, -0.7, 4.4], to: [-2.6, 0.9, 8.5], fov: 62, fovTo: 74, roll: -0.05 }],
      ],
      cues: [
        [0.02, () => {
          this.pool.show(vec(from.x, this.floor(from), from.z), dark ? 7 : 4, dark ? 2.4 : 0.8, FORMS.void.glow);
          if (dark) for (let i = 0; i < 9; i++) {
            const a = i / 9 * TURN;
            const r = rand(1.6, 2.6);
            const foot = vec(from.x + Math.cos(a) * r, from.y - 0.4, from.z + Math.sin(a) * r);
            this.tendrils.add(foot, vec(from.x + Math.cos(a + 1.6) * 0.8, from.y + rand(1.6, 3.2), from.z + Math.sin(a + 1.6) * 0.8), { wide: 0.16, wave: 0.5, life: 1.05, rise: 0.6, bend: 0.5, delay: i * 0.03 });
          } else {
            fx.spawn('pillar', from, { color: FORMS.gold.glow, edge: 0xff7a1a, from: 0.5, to: 1.2, life: 1.3, power: 1.2, stretch: { x: 2.2, y: 60, z: 2.2 } });
            fx.spawn('glyph', from.clone().setY(from.y + 0.2), { color: FORMS.gold.glow, from: 0.5, to: 5, life: 1.2, normal: UP, spin: 2.4 });
          }
        }],
        [0.88, () => {
          change();
          const at = this.chest();
          held.cape.push = 26;
          this.white = dark ? 0.35 : 1;
          this.shakeView(1);
          this.punchView(12);
          if (dark) {
            effects.smoke(at, 40, { speed: 30, size: 1.5, life: 0.8, color: INK, alpha: 0.9, rise: 1 });
            fx.spawn('shock', at, { color: FORMS.void.glow, edge: 0x14062e, from: 0.5, to: 17, life: 0.7 });
            fx.spawn('ring', at, { color: FORMS.void.glow, edge: 0x2a0f66, from: 0.6, to: 24, life: 0.8, normal: UP });
            effects.shards(at, 40, new THREE.Color(0xc08a2c), { speed: 16, size: 0.3, life: 1.2 }); // das Gold platzt ab
            effects.flash(at, 260, FORMS.void.glow, 0);
          } else {
            effects.nova(player.position, 32, FORMS.gold.glow);
            effects.shards(at, 46, INK, { speed: 18, size: 0.36, life: 1.1 }); // die Schwärze splittert
            effects.motes(at, FORMS.gold.glow, 70, { spread: 1.4, rise: 6, size: 0.26, life: 1.5 });
          }
          for (let i = 0; i < 10; i++) arcs.add(at, at.clone().add(vec(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).setLength(rand(5, 12))), ARC[next], { jag: 2.5, width: 0.6, life: 0.4, forks: 3, delay: rand(0, 0.12) });
          this.wave(at, 14, dark ? 8 : 6, 40);
        }],
      ],
      tick: t => {
        const k = smoothstep(t, 0.12, 0.98);
        held.paint(dark ? k : 1 - k, FORMS[dark ? 'void' : 'gold'].glow);
        if (t < 0.86) {
          if (this.often('suck', 0.02, t)) for (let i = 0; i < 4; i++) { // alles strömt zur Figur
            const way = vec(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).setLength(rand(4, 8));
            effects.particles.add(this.chest().add(way), way.clone().multiplyScalar(-2.4), dark
              ? { color: INK, size: rand(0.6, 1.3), grow: -0.8, life: 0.42, alpha: 0.95, drag: 0, shape: 1 }
              : { color: new THREE.Color(FORMS.gold.glow), size: rand(0.2, 0.5), life: 0.42, alpha: 1, drag: 0, heat: 1, shape: 2 });
          }
          this.shakeView(0.2 + t * 0.35);
        }
      },
      done: complete => {
        if (complete) change();
        held.paint(this.form === 'void' ? 1 : 0, FORMS.void.glow);
        held.cape.push = 0;
        if (complete) this.say(FORMS[next].name);
      },
    });
  }

  // ---------- Sentry ----------

  ansturm(power) {
    const { player, effects } = this;
    const dir = this.aim().clone().sub(this.chest()).normalize();
    const prey = this.prey();
    player.stopHyper();
    player.heroTime = player.landTime = player.launchTime = 0;
    player.act = { pose: 'windup', lean: 0.5, bank: 0, thrust: 0, snap: 40, fist: false };
    this.dash = { power, dir, prey, wait: 0.17, left: power.time, last: 0 };
    this.sound.play('chargeUp');
    effects.fx.spawn('ring', this.chest(), { color: this.spec.glow, from: 7, to: 0.4, life: 0.17, normal: dir, ease: 1 });
    this.film(0.35, { from: [2.4, -0.4, -3.4], to: [1.5, 0, -4.6], fov: 74, fovTo: 96, look: () => this.chest().addScaledVector(dir, 6), soft: 9 });
  }

  runDash(dt) {
    const { dash, player, world } = this;
    const { power, dir, prey } = dash;
    player.heading += Math.atan2(Math.sin(Math.atan2(-dir.x, -dir.z) - player.heading), Math.cos(Math.atan2(-dir.x, -dir.z) - player.heading)) * Math.min(1, dt * 22);
    if (dash.wait > 0) {
      player.flying = true;
      player.velocity.set(0, 0, 0);
      player.perform(dt);
      if ((dash.wait -= dt) > 0) return;
      this.dashOff(dir);
    }
    if (prey && !(prey.respawn > 0)) dir.lerp(this.a.copy(prey.group.position).sub(this.chest()).normalize(), Math.min(1, dt * 12)).normalize();
    player.act.lean = clamp(1.35 - Math.asin(clamp(dir.y, -1, 1)), 0.1, 2.9);
    const from = this.chest();
    const way = Math.min(power.speed * dt, power.speed * dash.left);
    let hit = false;
    for (let done = 0; done < way && !hit; done += 0.7) {
      const p = this.a.copy(player.position).addScaledVector(dir, Math.min(0.7, way - done));
      const low = world.floorAt(p.x, p.z, player.position.y + 1);
      if (p.y < low) { p.y = low; hit = dir.y < -0.25; }
      if (world.solid(this.b.copy(p).setY(p.y + 1.2).addScaledVector(dir, 1)) || !this.free(p)) { hit = true; break; }
      player.position.copy(p);
    }
    const to = this.chest();
    if (this.foes(to, 60).some(t => nearLine(t.group.position, from, to, t.radius + 3.2))) hit = true;
    player.velocity.copy(dir).multiplyScalar(Math.min(120, power.speed));
    player.perform(dt);
    const now = power.time - dash.left;
    this.dashTrail(to, dir, now);
    if ((dash.left -= dt) <= 0 || hit) {
      this.endDash(true);
      if (!hit) return;
      this.tell('aufprall', { ...this.note(), aim: to.clone().addScaledVector(dir, 50) });
      this.crash(power, dir);
    }
  }

  dashOff(dir) {
    const { player, effects } = this;
    effects.dash(player, dir, this.spec.glow);
    effects.sonic(player.position, dir.clone().multiplyScalar(60));
    this.sound.play('sonic');
    this.shakeView(0.9);
    this.punchView(20);
    Object.assign(player.act, { pose: 'punch', lean: 1.35, thrust: 1, snap: 50, fist: false });
  }

  dashTrail(to, dir, now) {
    const { player, effects } = this;
    if (this.often('ghost', 0.03, now)) effects.ghosts.add(player, this.spec.glow, { life: 0.32, power: 0.9 });
    effects.sparks(to, 6, this.spec.glow, { speed: 3, push: dir.clone().multiplyScalar(-30), size: 1.3, life: 0.4, gravity: 0 });
    if (this.often('front', 0.07, now)) effects.fx.spawn('ring', to, { color: 0xffffff, edge: this.spec.glow, from: 0.6, to: 6, life: 0.35, normal: dir });
  }

  endDash(glide) {
    if (!this.dash) return;
    const { player } = this;
    this.dash = null;
    player.act = null;
    player.velocity.multiplyScalar(glide ? 0.5 : 0);
    player.lastVelocity.copy(player.velocity);
  }

  // Einschlag am Ende des Ansturms
  crash({ radius, damage }, dir) {
    const { effects, player, world } = this;
    const { fx, arcs } = effects;
    const { glow, edge } = this.spec;
    const at = this.chest().addScaledVector(dir, 1.6);
    const ground = this.floor(player.position);
    this.wave(at, radius, damage, 85);
    fx.spawn('fireball', at, { color: glow, edge, from: 1, to: 5, life: 0.45 });
    for (let i = 0; i < 3; i++) fx.spawn('ring', at, { color: i ? glow : 0xffffff, edge: glow, from: 0.6, to: radius * (1 - i * 0.22), life: 0.55 + i * 0.12, power: 1.1, normal: i === 1 ? UP : dir, delay: i * 0.05 });
    fx.spawn('shock', at, { color: glow, edge, from: 1, to: radius, life: 0.6, power: 1.2 });
    for (let i = 0; i < 8; i++) arcs.add(at, at.clone().add(vec(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(8, 18))), ARC.gold, { jag: 3, width: 0.8, life: 0.35, forks: 3 });
    effects.sparks(at, 80, glow, { speed: 38, size: 1.5, life: 0.9 });
    effects.shards(at, 40, new THREE.Color(0x6a6460), { speed: 24, size: 0.7, life: 1.5, up: 10 });
    effects.smoke(at, 16, { speed: 14, size: 2.4, life: 1.6, color: DUST });
    effects.flash(at, 420, glow, 0);
    if (player.position.y - ground < 6) effects.hero(vec(at.x, ground, at.z), 1.8, glow, world);
    player.velocity.copy(dir).multiplyScalar(-8).setY(6);
    this.sound.play('mach');
    this.sound.play('impact', 1);
    this.shakeView(1);
    this.white = 0.8;
    this.slow = 0.34;
    this.film(0.55, { from: [9, 1.2, 1.5], to: [12, 2.8, -2], base: () => at, look: () => at, fov: 66, soft: 14 });
  }

  // Sechs Abbilder aus Licht lösen sich und schlagen von selbst auf alles ein. Solange ist er unangreifbar
  doppel(power) {
    const { effects, player, doubles } = this;
    const way = this.aim().clone().sub(this.chest()).normalize();
    this.sound.play('doubles');
    effects.nova(player.position, 14, this.spec.glow);
    this.white = 0.4;
    this.shakeView(0.5);
    this.punchView(8);
    this.film(0.7, { from: [3.5, 2, -9], to: [6, 4, -17], fov: 74, look: () => this.chest().addScaledVector(way, 5), soft: 10 });
    doubles.start(power, way);
    this.run('doppel', power.time, {
      tick: (t, dt) => doubles.update(t, dt),
      done: () => { doubles.finish(); doubles.stop(); this.sound.play('nova'); this.shakeView(0.8); this.white = 0.35; },
      stop: complete => { if (!complete) doubles.stop(); },
    });
  }

  // Siegel über dem Ziel: Speere nageln Gegner fest und springen am Ende alle zugleich
  speere(power) {
    const { player, spears, world } = this;
    const chest = this.chest();
    const prey = this.aimed(power.range + 40);
    const center = prey ? prey.group.position.clone() : chest.clone().add(this.aim().clone().sub(chest).clampLength(0, power.range));
    if (!prey) { // auf die erste Fläche in Blickrichtung
      const way = center.clone().sub(chest);
      const long = way.length();
      way.normalize();
      for (let d = 4; d < long; d += 2) if (world.solid(this.a.copy(chest).addScaledVector(way, d))) { center.copy(this.a); break; }
      center.y = world.floorAt(center.x, center.z, center.y + 3);
    }
    this.sound.play('spearfall');
    player.aimTime = 0.5;
    this.shakeView(0.4);
    spears.start(power, center);
    this.run('speere', power.time, {
      tick: (t, dt) => spears.update(t, dt),
      done: () => { spears.finish(); spears.stop(); },
      stop: complete => { if (!complete) spears.stop(); },
    });
  }

  // Aufsteigen, Kraft sammeln, einschlagen
  supernova({ name, damage, radius }) {
    const { player, world, effects, sun } = this;
    const { fx, arcs } = effects;
    const { glow, edge } = this.spec;
    const from = player.position.clone();
    const ground = vec(from.x, this.floor(from), from.z);
    let top = 0;
    while (top < 42 && this.free(this.a.copy(from).setY(from.y + top + 3))) top += 1.5;
    const peak = from.y + top;
    const RISE = 0.95, FULL = 2.15, HIT = 2.45, END = 4.3;
    const orb = () => vec(player.position.x, player.position.y + 5.6, player.position.z);
    this.sound.play('launch');
    this.sound.play('chargeUp');
    this.play({
      title: name, time: END, stays: false,
      rate: t => (t > FULL - 0.12 && t < FULL + 0.06 ? 0.3 : t > HIT && t < HIT + 0.35 ? 0.32 : 1),
      hero: t => {
        if (t < RISE) return { at: from.clone().setY(lerp(from.y, peak, smoothstep(t, 0, RISE))), pose: 'drill', thrust: 1, snap: 18 };
        if (t < FULL) return { at: from.clone().setY(peak + Math.sin(t * 5) * 0.15), pose: 'raise', lean: -0.12, thrust: 0.3, snap: 14 };
        if (t < HIT) return { at: ground.clone().setY(lerp(peak, ground.y, ((t - FULL) / (HIT - FULL)) ** 1.7)), pose: 'smash', lean: 0.55, thrust: 1, snap: 50 };
        return { at: ground.clone(), pose: 'kneel', fist: true, fly: false, snap: 40 };
      },
      shots: [
        [0, { from: [3, -1, 7], to: [5, -9, 12], fov: 58, fovTo: 70 }],
        [RISE, { from: [-3.4, -3.2, 6.4], to: [3.2, -4.4, 8.4], look: () => orb().setY(orb().y - 2.6), fov: 62, fovTo: 72, roll: 0.09 }],
        [FULL, { from: [9, 5, 15], to: [9, 5, 15], base: () => ground.clone(), look: () => this.chest(), fov: 72 }],
        [HIT, { open: true, from: [26, 13, 58], to: [54, 60, 128], base: () => ground, look: () => ground.clone().setY(ground.y + 10), fov: 68, fovTo: 74 }],
      ],
      cues: [
        [0, () => { effects.launch(from); effects.crater(ground, 12); this.shakeView(0.9); }],
        [RISE, () => { fx.spawn('ring', orb(), { color: glow, from: 60, to: 1, life: 1.1, normal: UP, ease: 1 }); this.sound.play('gather'); }],
        [FULL, () => {
          this.white = 0.9;
          effects.sonic(player.position, vec(0, -60, 0));
          this.sound.play('mach');
          this.shakeView(1);
        }],
        [HIT, () => {
          this.white = 1.6;
          this.shakeView(1.25);
          this.wave(ground, radius, damage, 110);
          this.sound.play('cataclysm');
          fx.spawn('fireball', ground, { color: glow, edge, from: 4, to: 46, life: 1.9, power: 1.2 });
          fx.spawn('fireball', ground, { color: 0xffffff, edge: glow, from: 2, to: 24, life: 1.1, power: 1.3 });
          fx.spawn('pillar', ground, { color: glow, edge, from: 0.8, to: 1.5, life: 2.2, power: 1.3, stretch: { x: 14, y: 220, z: 14 } });
          for (let i = 0; i < 5; i++) fx.spawn('ring', vec(ground.x, ground.y + 0.6 + i * 2.5, ground.z), { color: i % 2 ? glow : 0xffffff, edge: glow, from: 2, to: radius * (1 - i * 0.13), life: 1.7 + i * 0.1, power: 1.2, normal: UP, delay: i * 0.09 });
          fx.spawn('shock', ground, { color: glow, edge, from: 2, to: radius, life: 1.6, power: 1.2 });
          fx.spawn('shock', ground, { color: 0xffffff, edge: glow, from: 1, to: radius * 0.55, life: 1.1, power: 1, delay: 0.12 });
          effects.hero(ground, 4, glow, world);
          fx.spawn('lava', ground.clone().setY(ground.y + 0.1), { color: glow, from: 8, to: 26, life: 6, normal: UP });
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * TURN;
            arcs.add(ground.clone().setY(ground.y + 2), ground.clone().add(vec(Math.cos(a) * rand(30, 70), rand(2, 34), Math.sin(a) * rand(30, 70))), ARC.gold, { jag: 8, width: 1.5, life: 0.7, forks: 5, delay: rand(0, 0.25) });
          }
          effects.sparks(ground, 200, glow, { speed: 80, push: vec(0, 34, 0), size: 2.4, life: 1.8 });
          effects.shards(ground, 90, new THREE.Color(0x6a6460), { speed: 46, size: 1.3, life: 2.6, up: 40 });
          for (let i = 0; i < 90; i++) { // Staubwand rollt nach außen
            const a = i / 90 * TURN;
            effects.particles.add(ground.clone().add(vec(Math.cos(a) * 6, 1.5, Math.sin(a) * 6)), vec(Math.cos(a) * rand(60, 110), rand(1, 9), Math.sin(a) * rand(60, 110)), { color: DUST, size: rand(4, 8), grow: 7, life: rand(1.4, 2.6), alpha: 0.6, drag: 1.5, shape: 1, spin: rand(-1, 1) });
          }
          effects.flash(ground, 900, glow, 6);
        }],
        [HIT + 0.75, () => { this.shakeView(0.7); fx.spawn('ring', ground.clone().setY(ground.y + 1), { color: glow, from: 4, to: radius, life: 1.2, normal: UP }); }],
      ],
      tick: t => {
        if (t < RISE) {
          effects.sparks(player.position, 5, glow, { speed: 4, push: vec(0, -30, 0), size: 1.4, life: 0.6, gravity: 0 });
          if (this.often('ghost', 0.05, t)) effects.ghosts.add(player, glow, { life: 0.35 });
        } else if (t < FULL) {
          const k = (t - RISE) / (FULL - RISE);
          sun.show(orb(), 0.4 + k * k * 3.6 + Math.sin(t * 40) * 0.08, glow, edge);
          this.shakeView(0.25 + k * 0.5);
          for (let i = 0; i < 5; i++) {
            const way = vec(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(14, 26));
            effects.particles.add(orb().add(way), way.clone().multiplyScalar(-2.2), { color: new THREE.Color(glow), size: rand(0.6, 1.4), life: 0.44, alpha: 1, drag: 0, shape: 2, heat: 1 });
          }
          if (this.often('bolt', 0.09, t)) arcs.add(orb(), orb().add(vec(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(7, 16))), ARC.gold, { jag: 3, width: 0.8, life: 0.25, forks: 4 });
          effects.flash(orb(), 300 + k * 500, glow, 0);
        } else if (t < HIT) {
          sun.show(this.chest(), 4.4, glow, edge);
          effects.sparks(player.position, 16, glow, { speed: 9, push: vec(0, 46, 0), size: 2, life: 0.6, gravity: 0 });
        } else {
          const k = clamp((t - HIT) / 0.9, 0, 1);
          if (k < 1) sun.show(ground, 5 + 34 * (1 - (1 - k) ** 3), glow, edge); else sun.hide();
          sun.mesh.material.uniforms.power.value = 1.2 * (1 - k);
        }
        if (t < HIT) sun.mesh.material.uniforms.power.value = 1;
      },
    });
  }

  // ---------- Void ----------

  ranken(power) {
    const { player, effects, tendrils } = this;
    const { glow } = this.spec;
    const center = player.position.clone();
    const ground = vec(center.x, this.floor(center), center.z);
    const caught = this.foes(center, power.radius);
    this.sound.play('roots');
    this.pool.show(ground, power.radius * 0.36, power.time, glow);
    effects.fx.spawn('ring', ground.clone().setY(ground.y + 0.4), { color: glow, edge: this.spec.edge, from: 1, to: power.radius, life: 0.8, normal: UP });
    effects.smoke(ground, 26, { speed: 22, size: 2.6, life: 1.6, color: INK, alpha: 0.85, rise: 1 });
    for (const target of caught) {
      target.numb = target.blind = power.time;
      this.world.hurt(target, power.damage);
      const spot = target.group.position;
      const low = vec(spot.x, Math.max(spot.y - 16, this.world.floorAt(spot.x, spot.z, spot.y)), spot.z); // hoch oben greifen sie aus einem Riss in der Luft
      effects.smoke(low, 12, { speed: 7, size: 2, life: 1.6, color: INK, alpha: 0.95, rise: 0 });
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TURN + rand(-0.4, 0.4);
        tendrils.add(low.clone().add(vec(Math.cos(a) * rand(2, 5), -1, Math.sin(a) * rand(2, 5))), () => spot, { wide: 0.75, wave: 2, life: power.time, rise: 0.3 + i * 0.07, bend: 0.22 });
      }
      effects.motes(spot, glow, 14, { spread: 2.5, rise: 2, size: 0.4 });
    }
    for (let i = 0; i < 26; i++) { // dichter Wald rund um die Figur
      const a = i / 26 * TURN * 2.4;
      const r = 6 + i * 1.5;
      const [x, z] = [ground.x + Math.cos(a) * r, ground.z + Math.sin(a) * r];
      const high = center.y - ground.y > 14;
      const y = high ? center.y - 7 : this.world.floorAt(x, z, ground.y + 1.5);
      if (!high && Math.abs(y - ground.y) > 6) continue;
      tendrils.add(vec(x, y - 0.6, z), vec(x + rand(-3, 3), y + rand(6, 15), z + rand(-3, 3)), { wide: rand(0.35, 0.8), wave: 1.8, life: power.time * rand(0.6, 1), rise: rand(0.35, 0.7), delay: r * 0.012 });
    }
    this.shakeView(0.9);
    this.punchView(8);
    this.film(0.85, { from: [6, 7, -13], to: [9, 13, -21], fov: 74, look: () => this.chest().addScaledVector(this.ahead(), 8), soft: 9 });
    let owed = 0;
    this.run('ranken', power.time, {
      tick: (t, dt) => {
        for (owed += dt; owed >= 0.25; owed -= 0.25) for (const target of caught) if (target.numb > 0 && !(target.respawn > 0)) this.world.hurt(target, power.choke * 0.25);
      },
    });
    if (caught.length) this.say(`${caught.length} gefesselt`);
  }

  // Rauch, und schon ist er woanders: hinter dem erfassten Gegner oder entlang des Blicks
  nebel(power) {
    const { player, effects } = this;
    const { glow } = this.spec;
    const from = this.chest();
    const goal = this.mistGoal(power);
    if (!goal) { this.say('Dort ist kein Platz'); return false; }
    const { spot, face } = goal;
    const puff = at => {
      effects.smoke(at, 26, { speed: 14, size: 1.3, life: 0.75, color: INK, alpha: 0.95, rise: 1 });
      effects.smoke(at, 10, { speed: 9, size: 1, life: 0.7, color: MURK, alpha: 0.8, rise: 2 });
      effects.fx.spawn('shock', at, { color: glow, edge: 0x14062e, from: 0.4, to: 6, life: 0.4 });
    };
    puff(from);
    effects.ghosts.add(player, glow, { life: 0.6, power: 0.6 });
    player.position.copy(spot);
    const speed = Math.min(player.velocity.length(), 40);
    if (face) player.heading = Math.atan2(player.position.x - face.x, player.position.z - face.z);
    player.velocity.set(-Math.sin(player.heading), 0, -Math.cos(player.heading)).multiplyScalar(face ? 0 : speed);
    player.flying = spot.y - this.floor(spot) > 0.6;
    this.held.cape.fresh = true;
    const to = this.chest();
    puff(to);
    for (let i = 1; i < 14; i++) effects.smoke(from.clone().lerp(to, i / 14), 3, { speed: 2, size: 1.3, life: 0.8, color: INK, alpha: 0.8, rise: 0.5 });
    for (let i = 0; i < 3; i++) effects.arcs.add(from, to, ARC.void, { jag: 3, width: 0.5, life: 0.35, forks: 3 });
    this.wave(to, power.radius, power.damage, 25);
    effects.fx.spawn('ring', to, { color: glow, edge: this.spec.edge, from: 0.5, to: power.radius, life: 0.5, normal: UP });
    this.sound.play('mist');
    this.shakeView(0.65);
    this.punchView(16);
    this.run('nebel', 0.45, {});
    return true;
  }

  mistGoal({ range, behind }) {
    const { player } = this;
    const prey = this.prey();
    const chest = this.chest();
    if (prey && !(prey.respawn > 0) && prey.group.position.distanceTo(chest) < behind) {
      const at = prey.group.position;
      const away = at.clone().sub(chest).setY(0).normalize();
      for (const gap of [prey.radius + 5, prey.radius + 8]) for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 3.1]) {
        const spot = at.clone().addScaledVector(away.clone().applyAxisAngle(UP, turn), gap);
        spot.y = Math.max(spot.y - 1.2, this.world.floorAt(spot.x, spot.z, spot.y));
        if (this.free(spot)) return { spot, face: at };
      }
    }
    const way = this.aim().clone().sub(chest).normalize();
    let far = 0;
    for (let d = 2; d <= range; d += 1) { if (this.world.solid(this.a.copy(chest).addScaledVector(way, d))) break; far = d; }
    for (let d = far - 1; d > 4; d -= 2) {
      const spot = player.position.clone().addScaledVector(way, d);
      spot.y = Math.max(spot.y, this.world.floorAt(spot.x, spot.z, spot.y + 1));
      if (this.free(spot)) return { spot, face: null };
    }
    return null;
  }

  entzug(power) {
    const { player, effects, tendrils } = this;
    const { glow } = this.spec;
    const seen = this.foes(player.position, power.range);
    const first = this.prey();
    const near = t => (t === first ? -1 : t.group.position.distanceTo(player.position));
    const victims = seen.sort((a, b) => near(a) - near(b)).slice(0, power.targets);
    if (!victims.length) { this.say('Niemand nah genug zum Aussaugen'); return false; }
    this.sound.play('drain');
    player.heading = Math.atan2(player.position.x - victims[0].group.position.x, player.position.z - victims[0].group.position.z);
    const lines = victims.flatMap((target, n) => [0, 1, 2].map(i => tendrils.add(() => this.hand((n + i) % 2), () => target.group.position, { flow: true, wide: i ? 0.12 : 0.34, wave: i ? 2.6 : 1.1, life: power.time, rise: 0.18, bend: 0.05 })));
    const middle = victims[0].group.position.clone();
    this.film(0.9, { from: [4.5, 1.6, -7], to: [6, 2.4, -8.5], fov: 62, look: () => this.chest().lerp(middle, 0.3), soft: 8 });
    let owed = 0;
    this.run('entzug', power.time, {
      tick: (t, dt) => {
        player.aimTime = 0.3;
        this.shakeView(0.35);
        for (owed += dt; owed >= 0.1; owed -= 0.1) {
          let alive = 0;
          victims.forEach((target, n) => {
            if (target.respawn > 0) { for (const line of lines.slice(n * 3, n * 3 + 3)) if (line) line.life = Math.min(line.life, 0.1); return; }
            alive++;
            this.world.hurt(target, power.damage * 0.1);
            target.blind = target.numb = 0.4;
            const at = target.group.position;
            const way = this.chest().sub(at);
            effects.particles.add(at.clone(), way.clone().divideScalar(0.55), { color: new THREE.Color(glow), size: rand(0.7, 1.3), grow: -0.5, life: 0.55, alpha: 1, drag: 0, heat: 0.6, shape: 0 });
            effects.smoke(at, 2, { speed: 4, size: 1.4, life: 0.7, color: INK, alpha: 0.9 });
          });
          if (alive) this.heal(power.heal * 0.1);
          effects.motes(this.chest(), glow, 3, { spread: 1, rise: 3, size: 0.22 });
          if (!alive) this.end(this.jobs.find(job => job.id === 'entzug'));
        }
      },
      done: () => { effects.nova(player.position, 10, glow); this.sound.play('formBack'); },
      stop: () => { for (const line of lines) if (line) line.life = Math.min(line.life, 0.2); },
    });
  }

  // Die Stadt versinkt: erst Cutscene, dann zehn Sekunden Jagd im Dunkeln
  nacht(power) {
    const { player, effects, night, tendrils, held } = this;
    const { fx } = effects;
    const { glow, edge } = this.spec;
    const from = player.position.clone();
    const ground = vec(from.x, this.floor(from), from.z);
    const lift = player.flying ? 0 : 5;
    const root = from.y - ground.y > 14 ? from.y - 8 : ground.y; // hoch oben greifen die Ranken aus dem Nichts
    let begun = false;
    const fall = () => {
      if (begun) return;
      begun = true;
      night.start(ground, power.radius);
      this.haste(power.haste);
      for (const target of this.foes(ground, power.radius)) this.world.hurt(target, power.burst);
      this.darkness(power, ground);
    };
    this.sound.play('voidCall');
    this.play({
      title: power.name, time: 3.3,
      rate: t => (t > 1.18 && t < 1.42 ? 0.3 : 1),
      hero: t => {
        const at = from.clone().setY(from.y + lift * smoothstep(t, 0, 1.1));
        if (t < 1.2) return { at, pose: 'crossed', lean: 0.3 - t * 0.2, snap: 10 };
        return { at, pose: 'spread', lean: -0.3, snap: 46 };
      },
      shots: [
        [0, { from: [1.2, -0.9, 3.6], to: [0.3, -0.6, 2.7], fov: 50, fovTo: 42, roll: -0.05 }],
        [1.2, { from: [-3, -1.8, 6], to: [-4, -2.6, 13], fov: 66, fovTo: 80 }],
        [1.9, { open: true, from: [40, 26, 50], to: [66, 58, 90], fov: 66 }],
        [2.75, { from: [2.6, 1.2, -8], to: [0, 1.6, -7.5], look: () => this.chest().addScaledVector(this.ahead(), 10), fov: 74 }],
      ],
      cues: [
        [0.02, () => {
          this.pool.show(ground, 26, 4, glow);
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * TURN;
            const r = rand(3.5, 7);
            tendrils.add(vec(ground.x + Math.cos(a) * r, root - 0.5, ground.z + Math.sin(a) * r), vec(from.x + Math.cos(a + 0.8) * 2.2, from.y + lift + rand(1, 5), from.z + Math.sin(a + 0.8) * 2.2), { wide: rand(0.25, 0.5), wave: 1.4, life: 2.6, rise: 0.9, bend: 0.3, delay: i * 0.03 });
          }
        }],
        [1.2, () => {
          fall();
          const at = this.chest();
          held.cape.push = 34;
          this.sound.play('cataclysm');
          this.shakeView(1.25);
          this.punchView(20);
          effects.smoke(at, 60, { speed: 44, size: 4, life: 2.2, color: INK, alpha: 0.95, rise: 2 });
          for (let i = 0; i < 4; i++) fx.spawn('ring', at, { color: i ? glow : 0xffffff, edge, from: 1, to: power.radius * (0.9 - i * 0.18), life: 1.2, normal: UP, delay: i * 0.1 });
          fx.spawn('shock', at, { color: glow, edge: 0x0a0318, from: 1, to: power.radius * 0.7, life: 1.1, power: 1.1 });
          for (let i = 0; i < 14; i++) effects.arcs.add(at, at.clone().add(vec(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).setLength(rand(16, 40))), ARC.void, { jag: 6, width: 1.1, life: 0.6, forks: 4, delay: rand(0, 0.25) });
          effects.flash(at, 500, glow, 0);
        }],
      ],
      tick: t => {
        if (t >= 1.2) return;
        this.shakeView(0.2 + t * 0.4);
        for (let i = 0; i < 6; i++) {
          const way = vec(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).setLength(rand(8, 18));
          effects.particles.add(this.chest().add(way), way.clone().multiplyScalar(-2), { color: i % 3 ? INK : MURK, size: rand(1, 2.4), grow: -1.4, life: 0.5, alpha: 0.95, drag: 0, shape: 1 });
        }
      },
      done: complete => { held.cape.push = 0; if (complete) fall(); },
    });
  }

  darkness(power, center) {
    const { effects, tendrils, player } = this;
    let owed = 0;
    this.run('nacht', power.time, {
      tick: (t, dt) => {
        for (const target of this.foes(center, power.radius)) target.blind = 0.5;
        if (this.on) this.heal(80 * dt);
        for (owed += dt; owed >= 0.25; owed -= 0.25) {
          for (const target of this.foes(center, power.radius)) {
            this.world.hurt(target, power.damage * 0.25);
            const at = target.group.position.clone();
            effects.smoke(at, 3, { speed: 7, size: 2, life: 0.8, color: INK, alpha: 0.9 });
            const a = rand(0, TURN);
            tendrils.add(at.clone().add(vec(Math.cos(a) * 14, rand(-10, 4), Math.sin(a) * 14)), () => at, { wide: 0.7, wave: 2.2, life: 0.7, rise: 0.12 });
          }
          const a = rand(0, TURN);
          const r = rand(6, 26);
          const [x, z] = [player.position.x + Math.cos(a) * r, player.position.z + Math.sin(a) * r];
          const y = this.world.floorAt(x, z, player.position.y + 1);
          if (player.position.y - y < 30) tendrils.add(vec(x, y - 0.5, z), vec(x + rand(-4, 4), y + rand(5, 14), z + rand(-4, 4)), { wide: rand(0.3, 0.7), wave: 2, life: rand(1, 2), rise: 0.5 });
        }
        if (this.often('trail', 0.05, t)) effects.smoke(this.chest(), 2, { speed: 2, size: 1.3, life: 0.8, color: INK, alpha: 0.8 });
      },
      done: () => { this.sound.play('dawn'); this.say('Das Licht kehrt zurück'); },
      stop: () => { this.night.stop(); this.haste(1); },
    });
  }

  // ---------- Nahkampf ----------

  // Ist ein Gegner in Reichweite, wird zugeschlagen statt geschossen. true = Schlag ausgeführt oder gerade dran
  attack() {
    if (this.drives || this.sheltered() || this.has('entzug')) return true;
    if (this.fist > 0) return true;
    if (this.spec.grip) return this.grip();
    const { player, effects, world } = this;
    const { fist, glow } = this.spec;
    const chest = this.chest();
    const prey = this.prey();
    const near = this.foes(chest, fist.reach).sort((a, b) => a.group.position.distanceTo(chest) - b.group.position.distanceTo(chest));
    const target = near.includes(prey) ? prey : near[0];
    if (!target) return false;
    this.fist = fist.wait;
    this.side *= -1;
    const at = target.group.position.clone();
    const way = at.clone().sub(chest);
    const gap = way.length() - target.radius - 1.6;
    way.normalize();
    // blitzschnell heran, sofern der Weg frei ist
    if (gap > 0.5) {
      const spot = player.position.clone().addScaledVector(way, gap);
      spot.y = Math.max(spot.y, world.floorAt(spot.x, spot.z, spot.y + 1));
      if (this.free(spot)) { effects.ghosts.add(player, glow, { life: 0.25, power: 0.8 }); player.position.copy(spot); }
    }
    player.heading = Math.atan2(-way.x, -way.z);
    player.velocity.multiplyScalar(0.2);
    this.combo = ((this.combo ?? 0) + 1) % 4;
    const heavy = this.combo === 0;
    this.tell('faust', this.note([target]), (heavy ? 2 : 0) + (this.side > 0 ? 1 : 0));
    this.punch(at, way, target.radius, heavy);
    world.hurt(target, fist.damage * (heavy ? 2 : 1));
    if (heavy && !(target.respawn > 0)) this.fling(target, chest, fist.fling);
    if (heavy) { this.slow = 0.1; this.white = 0.35; }
    return true;
  }

  punch(at, way, radius, heavy) {
    const { player, effects, spec: { glow } } = this;
    player.act = { pose: heavy ? 'uppercut' : this.side > 0 ? 'punch' : 'punchLeft', lean: player.flying ? 0.35 : 0, bank: 0, thrust: 0, snap: 60 };
    this.blow = 0.22;
    const spot = at.clone().addScaledVector(way, -radius * 0.7);
    const power = heavy ? 1.8 : 1.1;
    effects.fx.spawn('flare', spot, { color: glow, from: 1.4 * power, to: 4.4 * power, life: 0.16 });
    effects.fx.spawn('ring', spot, { color: 0xffffff, edge: glow, from: 0.3, to: 7 * power, life: 0.32, normal: way });
    effects.fx.spawn('shock', spot, { color: glow, from: 0.3, to: 3.4 * power, life: 0.26 });
    effects.sparks(spot, Math.round(24 * power), glow, { speed: 13, push: way.clone().multiplyScalar(20), size: 1, life: 0.5 });
    effects.flash(spot, 260 * power, glow, 0);
    this.sound.play('impact', 1);
    if (heavy) this.sound.play('bump', 1);
    this.shakeView(0.35 + power * 0.3);
  }

  // Void schießt nicht: Unter dem Ziel reißt der Boden auf, Tentakel packen es und ziehen es hinunter
  grip() {
    const { player, spec: { grip } } = this;
    const chest = this.chest();
    const way = this.aim().clone().sub(chest).normalize();
    const target = this.aimed(grip.reach, t => !this.grips.holds(t));
    this.fist = grip.wait;
    player.aimTime = 0.35;
    this.sound.play('grip');
    this.shakeView(0.25);
    if (target) { this.tell('griff', this.note([target])); this.grips.seize(target, grip); return true; }
    // Niemand da: Sie peitschen dort aus dem Boden, wohin er schaut
    const spot = chest.clone();
    for (let d = 3; d < 130; d += 2) { spot.copy(chest).addScaledVector(way, d); if (this.world.solid(spot)) { spot.addScaledVector(way, -2); break; } }
    spot.setY(this.world.floorAt(spot.x, spot.z, spot.y + 2));
    this.tell('griff', { ...this.note([]), aim: spot });
    this.grips.lash(spot, grip);
    return true;
  }

  // ---------- Ablauf ----------

  run(id, time, { tick, done, stop }) { this.jobs.push({ id, time: 0, end: time, tick, done, stop }); }

  end(job) {
    if (!job || !this.jobs.includes(job)) return;
    this.jobs.splice(this.jobs.indexOf(job), 1);
    job.stop?.(true);
    job.done?.();
  }

  // Ersetzt player.update, solange drives gilt
  drive(real, dt) {
    if (this.cine) this.runCine(real);
    else this.runDash(dt);
    this.player.updateShots(dt);
  }

  // real = echte Zeit, dt = Zeit der Welt. Vor squad.update aufrufen
  update(real, dt) {
    this.white = damp(this.white, 0, 7, real);
    this.slow = Math.max(0, this.slow - real);
    this.moveShot(real);
    for (const target of this.world.targets) {
      if (target.numb > 0) target.numb -= dt;
      if (target.blind > 0) target.blind -= dt;
    }
    if (!this.held) return;
    this.tendrils.update(this.cine ? real * this.rate : dt);
    this.grips.update(dt);
    this.pool.update(this.cine ? real * this.rate : dt);
    this.night.update(real);
    if (!this.on) return;
    const { player } = this;
    this.clock.update(dt);
    this.fist = Math.max(0, this.fist - dt);
    if (this.blow > 0 && (this.blow -= dt) <= 0 && !this.drives) player.act = null;
    if (!this.cine) for (const job of [...this.jobs]) {
      if (!this.jobs.includes(job)) continue;
      job.time += dt;
      if (dt > 0) job.tick?.(job.time, dt);
      if (job.time >= job.end) this.end(job);
    }
    if (dt > 0) this.passive(dt);
    this.held.update(this.cine ? real * this.rate : real);
  }

  passive(dt) {
    const { player, effects, world } = this;
    const { regen, aura, glow } = this.spec;
    this.heal(regen * dt);
    player.energy = 100;
    if (this.sheltered()) return;
    if (!aura) {
      if (this.often('glow', 0.12, player.time)) effects.motes(this.chest(), glow, 1, { spread: 0.7, rise: 1.6, size: 0.1, life: 0.8 });
      return;
    }
    const tick = this.often('aura', 0.5, player.time);
    for (const target of this.foes(player.position, aura.radius)) {
      target.pace = aura.pace;
      if (!tick) continue;
      const at = target.group.position;
      world.hurt(target, aura.damage * 0.5);
      effects.smoke(at, 2, { speed: 3, size: 1.5, life: 0.9, color: INK, alpha: 0.85 });
    }
    if (this.often('fume', 0.06, player.time)) effects.smoke(this.chest().add(vec(rand(-0.4, 0.4), rand(-1.1, 0.5), rand(-0.4, 0.4))), 1, { speed: 0.6, size: 0.42, life: 0.9, color: INK, alpha: 0.75, rise: 0.9 });
  }

  moveShot(real) {
    const { shot } = this;
    if (!shot) return;
    const pace = this.cine ? this.rate : 1;
    shot.time = Math.min(shot.end, shot.time + real * pace);
    const wanted = shot.time < shot.end && !(this.effects.fx.calm && !this.cine) ? 1 : 0;
    this.weight = wanted ? Math.min(1, this.weight + real * (this.cine ? 9 : shot.soft)) : Math.max(0, this.weight - real * 2.6);
    if (!wanted && !this.weight) this.shot = null;
  }

  // Nach player.update und vor der Prüfung auf Tod: Stürze und Wasser schaden ihm nicht, geschützt trifft ihn nichts
  hold() {
    const { player } = this;
    if (!this.on) return;
    player.fatal = null;
    player.persona.guard = this.guarded;
    if (this.instant?.()) this.clock.reset();
  }

  // Alles, was die Anzeige braucht
  status() {
    const { spec, clock } = this;
    const item = p => ({ id: p.id, name: p.name, left: clock.seconds(p.id), share: clock.share(p.id), active: this.has(p.id) || (p.id === 'ansturm' && !!this.dash) });
    return {
      form: this.form, name: spec.name, powers: spec.powers.map(item), ult: item(spec.ult),
      turn: { left: clock.seconds('form'), share: clock.share('form') },
      other: FORMS[OTHER[this.form]].powers.concat(FORMS[OTHER[this.form]].ult).map(item),
    };
  }
}
