// finisher.js – Regie der Finisher: Leiste, Wahl von Gegner und Bühne, Ablauf der Cutscene, Kamera. Die Drehbücher stehen in choreo.js
import * as THREE from 'three';
import { BOUNDS } from './city.js';
import { DAMAGE } from './combat.js';
import { FINISHERS } from './choreo.js';
import { FINISH_FULL } from './skills.js';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const RANGE = 140;       // so nah muss ein Gegner sein
const TAKE_HERO = 0.35;  // Sekunden, in denen die Figur auf ihre Anfangsstelle gleitet
const TAKE_FOE = 0.5;
const SAMPLES = 26;      // so viele Stellen je Bahn werden auf freien Platz geprüft
const LIFTS = [0, 14, 30, 50, 75, 110, 150, 200]; // in der Luft weicht die Bühne nach oben aus
const FLAME = { color: 0xffb347, edge: 0xe8380c };
// Halbe Tiefe und Höhe der Stadtdrohnen; Einsatzgegner bringen size selbst mit
const SIZES = { scout: [2.6, 1.05], hunter: [2.5, 1.2], breaker: [2.8, 1.7] };

const rand = THREE.MathUtils.randFloat;
const mirrored = ([x, y, z], look, side) => [side < 0 ? 2 * look[0] - x : x, y, z];
const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

export class Finisher {
  // refuse() nennt den Grund, warum gerade keiner geht; began(finisher) und ended() rahmen die Cutscene ein
  constructor(scene, { player, world, effects, sound, beam, say, shake, refuse, began, ended }) {
    Object.assign(this, { scene, player, world, effects, sound, beamLook: beam, say, shakeView: shake, refuse, began, ended });
    this.charge = 0;
    this.play = null;    // laufende Cutscene
    this.rate = 1;       // Zeitlupe
    this.white = 0;      // heller Schlagblitz
    this.fov = 55;
    this.next = null;    // aus der Konsole vorgemerkt
    this.bags = { true: [], false: [] };
    this.a = new THREE.Vector3();
    this.b = new THREE.Vector3();
    this.probe = new THREE.Vector3();
    this.tools = this.makeTools();
  }

  get active() { return !!this.play; }
  get ready() { return this.charge >= FINISH_FULL; }

  gain(amount) {
    if (this.play || this.ready || !amount) return;
    this.charge = Math.min(FINISH_FULL, this.charge + amount);
    if (!this.ready) return;
    this.sound.play('lock');
    this.say('Finisher bereit: B drücken');
  }

  fill(next = null) {
    this.charge = FINISH_FULL;
    this.next = next;
  }

  // Schilde halten auch Finisher ab, und mit Feuer kann man nicht kämpfen
  fits(foe) { return foe.respawn <= 0 && !foe.shield && (!foe.strike || !!foe.actor) && foe.group.position.distanceTo(this.player.position) < RANGE; }

  // preferred = erfasstes Ziel, sonst der nächste Gegner
  use(preferred = null) {
    if (this.play) return false;
    if (!this.ready) { this.say(`Finisher: ${Math.floor(this.charge)} % geladen, Schaden lädt ihn auf`); return false; }
    const reason = this.refuse();
    if (reason) { this.say(reason); return false; }
    const { player, world } = this;
    const near = foe => foe.group.position.distanceTo(player.position);
    const foe = preferred && this.fits(preferred) ? preferred : world.targets.filter(f => this.fits(f)).sort((a, b) => near(a) - near(b))[0];
    if (!foe) { this.say('Kein Gegner nah genug für einen Finisher'); return false; }
    const [r, h] = foe.size ?? SIZES[foe.kind];
    const cast = this.cast(foe, { r, h });
    this.charge = 0;
    this.next = null;
    this.bags[cast.finisher.air] = this.bags[cast.finisher.air].filter(f => f !== cast.finisher);
    this.start(foe, cast);
    return true;
  }

  // Alle sechs kommen einmal dran, bevor sich einer wiederholt. Passt der nächste hier nicht hin, rückt ein anderer vor
  cast(foe, size) {
    const air = this.player.flying;
    if (!this.bags[air].length) this.bags[air] = shuffled(FINISHERS.filter(f => f.air === air));
    const queue = this.next?.air === air ? [this.next] : this.bags[air];
    let best = null;
    for (const finisher of queue) {
      const script = finisher.script(size);
      const found = this.findStage(foe, finisher, script, best?.cost ?? Infinity);
      if (found) best = { finisher, script, ...found };
      if (best.cost === 0) break;
    }
    return best;
  }

  // ---------- Bühne ----------

  // Bühnenkoordinaten in Weltkoordinaten
  toWorld([x, y, z], { origin, yaw }, out = new THREE.Vector3()) {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    return out.set(origin.x + cos * x - sin * z, origin.y + y, origin.z - sin * x - cos * z);
  }

  // Richtung und Stelle, an der möglichst nichts im Weg ist. null, wenn nichts besser als limit ist
  findStage(foe, finisher, script, limit) {
    const { player } = this;
    const { position } = player;
    const goal = foe.group.position;
    const toFoe = Math.atan2(position.x - goal.x, position.z - goal.z);
    const spots = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES * script.time;
      const hero = script.hero(t).at;
      spots.push({ at: hero, kind: 'hero' });
      if (t < script.kill) spots.push({ at: script.foe(t).at, kind: 'foe' });
      const shot = this.shotAt(script, t);
      const { eye, look } = this.frame(script, shot, t);
      spots.push({ at: eye, kind: 'eye' }, { at: eye.map((n, c) => lerp(n, look[c], 0.5)), kind: 'eye' });
    }
    const angles = Array.from({ length: 16 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8);
    const shifts = finisher.air ? LIFTS.map(y => [0, y]) : [[0, 0], [-6, 0], [5, 0], [-12, 0]];
    let best = null;
    for (const [along, lift] of shifts) {
      for (const angle of angles) {
        const stage = { yaw: toFoe + angle, origin: position.clone() };
        stage.origin.x -= Math.sin(stage.yaw) * along;
        stage.origin.z -= Math.cos(stage.yaw) * along;
        stage.origin.y += lift;
        const cost = this.cost(spots, stage, finisher.air, limit);
        if (cost >= limit) continue;
        limit = cost;
        best = { cost, stage };
        if (!cost) return best;
      }
    }
    return best ?? (limit === Infinity ? { cost: 1e6, stage: { yaw: toFoe, origin: position.clone() } } : null);
  }

  cost(spots, stage, air, limit) {
    const { world, a } = this;
    let cost = 0;
    for (const { at, kind } of spots) {
      this.toWorld(at, stage, a);
      if (Math.abs(a.x) > BOUNDS.x || a.z > BOUNDS.z || a.z < BOUNDS.west || a.y > world.ceiling + 20) cost += 3;
      if (kind === 'hero') {
        if (!air && at[1] < 0.3 && Math.abs(world.floorAt(a.x, a.z, stage.origin.y + 1.5) - stage.origin.y) > 0.6) cost += 3;
        a.y += 1.1;
      }
      if (world.solid(a)) cost += kind === 'eye' ? 1 : 4;
      if (cost >= limit) break;
    }
    return cost;
  }

  // ---------- Ablauf ----------

  start(foe, { finisher, script, stage }) {
    const { player } = this;
    const actor = foe.actor ?? foe.group;
    player.stopHyper();
    player.boosting = false;
    player.charge = player.roll = player.aimTime = player.landTime = player.heroTime = player.launchTime = 0;
    player.maskOpen = false;
    this.play = {
      finisher, script, stage, foe, actor, time: 0, cue: 0, killed: false, waits: {},
      cues: [...script.cues].sort((a, b) => a[0] - b[0]),
      home: { position: actor.position.clone(), rotation: actor.rotation.clone(), center: foe.group.position.clone(), visible: actor.visible },
      from: player.position.clone(), turn: player.heading,
      hero: player.position.clone(), prey: foe.group.position.clone(), last: player.position.clone(),
    };
    this.rate = 1;
    if (foe.bar) foe.bar.visible = false;
    player.act = { pose: 'ready', lean: player.lean.x, bank: player.bank.x, thrust: 0 };
    this.began(finisher);
    this.sound.play('visor');
    this.stageActors(0, 0);
  }

  // Eine Bewegung der beiden Darsteller nach dem Drehbuch; dt = verlangsamte Zeit
  stageActors(t, dt) {
    const { play, player, world, a } = this;
    const { script, stage, foe, actor, finisher } = play;
    const cue = script.hero(t);
    this.toWorld(cue.at, stage, play.hero);
    const flying = cue.fly ?? finisher.air;
    if (!flying && cue.at[1] < 0.3) {
      const floor = world.floorAt(play.hero.x, play.hero.z, stage.origin.y + 1.5);
      if (Math.abs(floor - stage.origin.y) < 1) play.hero.y = floor;
    }
    const k = smoothstep(t, 0, TAKE_HERO);
    if (k < 1) play.hero.lerpVectors(play.from, a.copy(play.hero), k);
    player.position.copy(play.hero);
    if (dt > 0) player.velocity.copy(play.hero).sub(play.last).divideScalar(dt).clampLength(0, 90);
    play.last.copy(play.hero);
    player.flying = flying;
    const yaw = stage.yaw + cue.yaw;
    player.heading = k < 1 ? play.turn + Math.atan2(Math.sin(yaw - play.turn), Math.cos(yaw - play.turn)) * k : yaw;
    Object.assign(player.act, { pose: cue.pose, lean: cue.pitch, bank: cue.roll, thrust: cue.thrust ?? 0, gait: cue.gait ?? 0, snap: cue.snap, fist: !!cue.fist });

    if (play.killed) return;
    const prey = script.foe(t);
    this.toWorld(prey.at, stage, play.prey);
    const f = smoothstep(t, 0, TAKE_FOE);
    if (f < 1) play.prey.lerpVectors(play.home.center, a.copy(play.prey), f);
    actor.rotation.set(-prey.pitch, stage.yaw + prey.yaw, -prey.roll, 'YXZ');
    // Menschen und Autos haben ihren Nullpunkt an den Füßen, gedreht wird um die Mitte
    actor.position.copy(play.prey).sub(a.set(0, foe.lift ?? 0, 0).applyEuler(actor.rotation));
    if (actor !== foe.group) foe.group.position.copy(play.prey);
  }

  update(real) {
    const { play, player, tools } = this;
    if (!play) return;
    const { script } = play;
    const slow = script.slow.find(([from, to]) => play.time >= from && play.time < to)?.[2] ?? 1;
    this.rate = damp(this.rate, slow, slow < this.rate ? 60 : 14, real);
    this.white = damp(this.white, 0, 9, real);
    const dt = real * this.rate;
    // Kleine Schritte, damit bei schnellen Schlägen keine Haltung übersprungen wird
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < steps; i++) {
      play.time += dt / steps;
      this.stageActors(play.time, dt / steps);
      while (play.cue < play.cues.length && play.cues[play.cue][0] <= play.time) play.cues[play.cue++][1](tools);
      player.perform(dt / steps);
    }
    script.during?.(tools, play.time, dt);
    if (play.time >= script.time) this.finish();
  }

  skip() { if (this.play) this.finish(); }

  // Regulär zu Ende: Der Gegner ist in jedem Fall getroffen
  finish() {
    const { play, player, world } = this;
    if (!play.killed) this.kill(1);
    const { position } = player;
    this.toWorld(play.script.hero(play.script.time).at, play.stage, position);
    if (world.solid(this.a.copy(position).setY(position.y + 1)) || world.solid(this.a.setY(position.y + 1.9))) position.copy(play.from);
    this.clear();
    const floor = world.floorAt(position.x, position.z, position.y + 1);
    player.flying = play.finisher.air || position.y - floor > 1.2;
    if (!player.flying) position.y = floor;
  }

  // Abbruch durch Neustart oder Tod: alles zurück, der Gegner bleibt unversehrt
  stop() { if (this.play) this.clear(); }

  clear() {
    const { play, player } = this;
    this.release(play);
    if (!play.killed) play.actor.visible = play.home.visible;
    if (play.shown !== undefined) play.actor.visible = play.shown;
    this.play = null;
    this.rate = 1;
    this.white = 0;
    this.beamLook.hide();
    player.act = null;
    player.velocity.set(0, 0, 0);
    player.lastVelocity.set(0, 0, 0);
    player.heading = Math.atan2(Math.sin(player.heading), Math.cos(player.heading));
    // Volle Überschläge sind keine Neigung mehr, die Federn müssten sie sonst zurückdrehen
    for (const spring of [player.lean, player.bank]) spring.x = Math.atan2(Math.sin(spring.x), Math.cos(spring.x));
    this.ended();
  }

  // Gegner steht wieder dort, wo er vor der Cutscene war
  release({ actor, home, foe }) {
    actor.position.copy(home.position);
    actor.rotation.copy(home.rotation);
    if (actor !== foe.group) foe.group.position.copy(home.center);
  }

  kill(size) {
    const { play, world, effects, sound } = this;
    const { foe, actor } = play;
    play.killed = true;
    const at = play.prey.clone();
    if (foe.strike) {
      this.release(play); // Einsätze rechnen mit der echten Stelle, dort bleibt der Fluchtwagen auch liegen
      world.hurt(foe, DAMAGE.finisher);
      if (!foe.person) {
        play.shown = actor.visible;
        actor.visible = false;
      }
    } else world.hurt(foe, Infinity);
    if (foe.person) { // Menschen explodieren nicht: ein Lichtblitz, danach sitzen sie gefesselt am Ausgangsort
      effects.nova(at.clone().setY(at.y - 1.1), 7, this.color);
      effects.fx.spawn('glyph', at, { color: this.color, from: 0.6, to: 3.4, life: 0.7, normal: UP, spin: 3 });
    } else {
      if (foe.strike) effects.boom(at, 1.3);
      effects.fx.spawn('fireball', at, { ...FLAME, from: 1.2, to: 4.6 * size, life: 0.95 });
      effects.fx.spawn('shock', at, { ...FLAME, from: 1, to: 9 * size, life: 0.5 });
      effects.shards(at, 26, 0x4a4e58, { speed: 17 * size, size: 0.75, life: 1.5 });
      effects.smoke(at, 10, { speed: 6 * size, size: 2.4, life: 1.9 });
    }
    sound.play('crash');
    this.shakeView(1);
    this.white = Math.max(this.white, 0.7);
  }

  // ---------- Kamera ----------

  shotAt({ shots }, t) { return shots[Math.max(0, shots.findLastIndex(([from]) => from <= t))]; }

  // Standort und Blickpunkt in Bühnenkoordinaten. hero und prey: echte Stellen, falls sie vom Drehbuch abweichen
  frame(script, shot, t, hero = script.hero(t).at, prey = script.foe(t).at) {
    const [begin, { from, to, look, rel, turn = 0 }] = shot;
    const next = script.shots[script.shots.indexOf(shot) + 1]?.[0] ?? script.time;
    const k = clamp((t - begin) / (next - begin), 0, 1);
    const [x, y, z] = from.map((n, i) => lerp(n, to[i], 1 - (1 - k) ** 2));
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const eye = [x * cos - z * sin, y, z * cos + x * sin];
    const base = rel === 'hero' ? hero : rel === 'foe' ? prey : null;
    if (base) for (let i = 0; i < 3; i++) eye[i] += base[i];
    const chest = [hero[0], hero[1] + 1.25, hero[2]];
    return { eye, look: look === 'hero' ? chest : look === 'foe' ? prey : look === 'both' ? chest.map((n, i) => (n + prey[i]) / 2) : look };
  }

  // Welt- in Bühnenkoordinaten
  toStage(p, { origin, yaw }) {
    const [dx, dz] = [p.x - origin.x, p.z - origin.z];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    return [cos * dx - sin * dz, p.y - origin.y, -sin * dx - cos * dz];
  }

  // Von links oder rechts filmen: einmal je Einstellung entschieden, die gespiegelte Seite nur, wenn sonst eine Wand zu nah ist
  sideFor(script, shot, stage) {
    const { world, a, b, probe } = this;
    const end = script.shots[script.shots.indexOf(shot) + 1]?.[0] ?? script.time;
    const room = side => Math.min(...[0, 0.5, 0.95].map(k => {
      const { eye, look } = this.frame(script, shot, lerp(shot[0], end, k));
      this.toWorld(look, stage, b);
      const way = this.toWorld(mirrored(eye, look, side), stage, a).sub(b);
      const wanted = way.length();
      for (let d = Math.min(1.5, wanted); d < wanted; d += 0.5) if (world.solid(probe.copy(b).addScaledVector(way, d / wanted))) return d / wanted;
      return 1;
    }));
    const plain = room(1);
    return plain < 0.8 && room(-1) > plain ? -1 : 1;
  }

  placeCamera(camera) {
    const { play, world, a, b } = this;
    const { script, stage } = play;
    const shot = this.shotAt(script, play.time);
    const { eye, look } = this.frame(script, shot, play.time, this.toStage(play.hero, stage), this.toStage(play.prey, stage));
    if (play.shot !== shot) {
      play.shot = shot;
      play.side = this.sideFor(script, shot, stage);
    }
    this.toWorld(look, stage, b);
    this.toWorld(mirrored(eye, look, play.side), stage, a);
    // Steht etwas im Bild, rückt die Kamera davor
    const way = a.sub(b);
    const wanted = way.length();
    way.normalize();
    let free = wanted;
    for (let d = Math.min(1.5, wanted); d < wanted; d += 0.3) if (world.solid(camera.position.copy(b).addScaledVector(way, d))) { free = Math.max(1.2, d - 0.5); break; }
    camera.position.copy(b).addScaledVector(way, free);
    if (!world.underground) camera.position.y = Math.max(camera.position.y, world.floorAt(camera.position.x, camera.position.z, camera.position.y + 0.5) + 0.25);
    // Auf dem Weg an seinen Platz darf der Gegner nicht durchs Bild fliegen
    if (!play.killed) play.actor.visible = play.home.visible && (play.time > TAKE_FOE + 0.1 || camera.position.distanceTo(play.prey) > 5);
    camera.up.copy(UP);
    camera.lookAt(b);
    if (!this.effects.fx.calm) camera.rotateZ(shot[1].roll ?? 0);
    this.fov = shot[1].fov;
  }

  // ---------- Werkzeuge der Drehbücher ----------

  get color() { return this.player.suit.glow; }

  makeTools() {
    const { effects, sound, player, world } = this;
    const { fx, arcs } = effects;
    const self = this;
    const spot = p => self.toWorld(p, self.play.stage);
    const way = ([x, y, z]) => spot([x, y, z]).sub(self.play.stage.origin).normalize();
    const chest = () => player.position.clone().setY(player.position.y + 1.2);
    const hand = i => player.arms[i].elbow.localToWorld(new THREE.Vector3(0, -0.42, 0));
    const prey = () => self.play.prey.clone();
    // Alle paar Hundertstel statt in jedem Bild
    const often = (name, gap, act) => { const { time, waits } = self.play; if (time - (waits[name] ?? -1) >= gap) { waits[name] = time; act(); } };
    const seen = at => clamp(1 - at.distanceTo(player.position) / 200, 0.1, 1);
    const tools = {
      sound: type => sound.play(type),
      shake: amount => self.shakeView(amount),
      flash: amount => { self.white = Math.max(self.white, amount); },

      // Schlag trifft: Blitz und Funken zwischen Figur und Gegner
      hit(power, direction = [0, 0.2, 1]) {
        const dir = way(direction);
        const at = prey().lerp(chest(), 0.42);
        fx.spawn('flare', at, { color: self.color, from: 1.4 * power, to: 4.4 * power, life: 0.16 });
        fx.spawn('ring', at, { color: 0xffffff, edge: self.color, from: 0.3, to: 5.5 * power, life: 0.34, normal: dir });
        fx.spawn('shock', at, { color: self.color, from: 0.3, to: 2.6 * power, life: 0.26 });
        effects.sparks(at, Math.round(26 * power), 0xffc070, { speed: 11, push: dir.clone().multiplyScalar(17 * power), size: 0.9, life: 0.6 });
        effects.shards(at, Math.round(8 * power), 0x4a4e58, { speed: 9, size: 0.35 });
        effects.flash(at, 260 * power, self.color, 0);
        sound.play('impact', 1);
        sound.play('bump', 1);
        self.shakeView(0.4 + power * 0.35);
        self.white = Math.max(self.white, power * 0.3);
      },
      kill: (size = 1.2) => self.kill(size),
      crash(strength) {
        const at = prey();
        at.y = world.floorAt(at.x, at.z, at.y + 1);
        effects.hero(at, strength, self.color, world);
        sound.play('hero');
        self.shakeView(0.5 + strength * 0.5);
      },
      crater(radius) {
        const at = self.play.prey.clone();
        at.y = world.floorAt(at.x, at.z, at.y + 1);
        effects.crater(at, radius);
        if (!world.underground) world.city.traffic.blast(at, radius * 0.7, 13, 2);
        sound.play('hero');
      },
      heroMark: () => player.emit('hero', 1),
      dust(strength) { effects.burst(player.position, Math.round(24 * strength), 9, 0xb9a48c); sound.play('land', strength); },
      dash() { effects.dash(player, way([0, 0, 1]), self.color); sound.play('dash'); },
      takeoff(strength = 1) {
        if (strength >= 1) { effects.launch(player.position); sound.play('launch'); self.shakeView(0.7); } else { effects.land(player.position, 0.6); sound.play('dash'); }
      },
      whoosh() {
        sound.play('roll');
        fx.spawn('ring', chest(), { color: 0xffffff, edge: self.color, from: 1, to: 5.5, life: 0.3, power: 0.5, normal: UP });
      },
      // Leuchtspur am herumgeschleuderten Gegner
      streak: () => often('streak', 0.03, () => {
        const at = prey();
        fx.spawn('flare', at, { color: self.color, from: 1.6, to: 0.4, life: 0.22, power: 0.5 });
        effects.sparks(at, 3, self.color, { speed: 3, size: 0.8, life: 0.4, gravity: 3 });
      }),
      ghost: () => often('ghost', 0.045, () => effects.ghosts.add(player, self.color, { life: 0.3, power: 0.75 })),
      smoke: () => often('smoke', 0.05, () => {
        effects.smoke(prey(), 1, { speed: 1.5, size: 1.1, life: 1.1 });
        effects.sparks(prey(), 3, 0xffb04a, { speed: 8, size: 0.7 });
      }),
      zap: () => effects.zap(prey(), self.color),
      lasers() {
        const to = prey();
        for (const i of [0, 1]) {
          arcs.add(hand(i), to.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.5)), self.color, { jag: 0, width: 0.8, life: 0.2, forks: 0 });
          effects.muzzle(hand(i), to.clone().sub(hand(i)).normalize(), self.color, 1.6);
        }
        effects.impact({ position: to, normal: chest().sub(to).normalize(), kind: 'target', size: 2 }, self.color);
        sound.play('shot');
        sound.playAt('impact', seen(to));
      },
      tether() {
        arcs.add(hand(1), prey(), self.color, { jag: 1.6, width: 0.7, life: 0.24, forks: 3 });
        fx.spawn('ring', hand(1), { color: self.color, from: 1.6, to: 0.2, life: 0.25, normal: way([0, 0, 1]), ease: 1 });
      },
      // Energie sammelt sich im Magnetkern
      gather(life) {
        const at = chest();
        for (let i = 0; i < 4; i++) fx.spawn('ring', at, { color: self.color, from: 3.2, to: 0.15, life, delay: i * life * 0.22, normal: new THREE.Vector3().randomDirection(), ease: 1, follow: player });
        effects.motes(at, self.color, 26, { spread: 1.6, rise: 0.6, size: 0.2, life });
        sound.play('charge');
        sound.play('servo');
      },
      beam(width) {
        const { a } = self;
        player.waist.updateWorldMatrix(true, false);
        player.waist.localToWorld(a.set(0, 0.42, 0));
        self.beamLook.show(player, prey().sub(a).normalize(), width, self.play.time);
      },
      beamOff: () => self.beamLook.hide(),
      spray() { effects.sparks(prey(), 6, self.color, { speed: 16, size: 1.1, life: 0.5 }); effects.flash(prey(), 200, self.color, 0); },
      flare() { fx.spawn('flare', chest(), { color: 0xffffff, edge: self.color, from: 1, to: 9, life: 0.5 }); },
      boomRing() {
        if (player.velocity.lengthSq() > 1) effects.sonic(player.position, player.velocity);
        sound.play('sonic');
      },
      ringOut(radius) { fx.spawn('ring', prey(), { color: 0xffffff, edge: self.color, from: 1, to: radius, life: 0.8, normal: UP }); fx.spawn('ring', prey(), { color: self.color, from: 1, to: radius * 0.7, life: 0.7, delay: 0.08, normal: new THREE.Vector3(0.5, 1, 0.3) }); },
      blaze: dt => effects.blaze(dt, player.position),
      slash(from, to, i) {
        const [a, b] = [spot(from), spot(to)];
        a.y += 1.4;
        b.y += 1.4;
        arcs.add(a, b, i % 2 ? 0xffffff : self.color, { jag: 0, width: 0.55, life: 0.5, forks: 0 });
        effects.sparks(prey(), 14, self.color, { speed: 12, push: b.sub(a).normalize().multiplyScalar(20), size: 0.9 });
        sound.play('dash');
        sound.play('impact', 0.8);
      },
      thunder(corners) {
        for (const corner of corners) arcs.add(spot(corner).setY(spot(corner).y + rand(0.5, 3)), prey(), self.color, { jag: 2.4, width: 0.9, life: 0.4, forks: 3 });
        for (let i = 0; i < 3; i++) arcs.add(prey().add(new THREE.Vector3(rand(-5, 5), 32, rand(-5, 5))), prey(), 0xffffff, { jag: 5, width: 1.4, life: 0.4, forks: 5, delay: i * 0.03 });
        effects.flash(prey(), 420, self.color, 2);
      },
      spiral(angle) {
        often('spiral', 0.02, () => {
          const side = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0).applyAxisAngle(UP, self.play.stage.yaw).multiplyScalar(1.5);
          const at = chest();
          for (const s of [-1, 1]) effects.sparks(at.clone().addScaledVector(side, s), 2, self.color, { speed: 1, size: 1, life: 0.6, gravity: 0 });
        });
      },
      fence(from, to) { arcs.add(spot(from), spot(to), self.color, { jag: 0.8, width: 0.6, life: 0.9, forks: 1 }); },
      // Der ganze Käfig leuchtet auf und schlägt nach innen
      fences(path, from, to) {
        for (let i = 0; i < 10; i++) {
          const at = spot(path(lerp(from + 0.4, to, i / 9)));
          arcs.add(at, prey(), self.color, { jag: 2, width: 0.6, life: 0.4, forks: 2, delay: i * 0.012 });
        }
        sound.play('zap');
      },
      implode(radius) {
        for (let i = 0; i < 3; i++) fx.spawn('shock', prey(), { color: self.color, from: radius * 1.2, to: 0.6, life: 0.4, delay: i * 0.05, ease: 1 });
      },
    };
    return tools;
  }
}
