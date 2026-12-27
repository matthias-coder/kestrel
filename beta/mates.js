// mates.js – die Mitspieler: eigener Zustand zum Versenden, fremde Figuren weich nachführen
import * as THREE from 'three';
import { SHIELD_RADIUS } from './missions.js';
import { Player } from './player.js';
import { SUITS } from './suits.js';
import { cleanCharacter } from './charakter.js';
import { Trail } from './effects.js';
import { Beam, Dome } from './ultlooks.js';
import { Nanites } from './auras.js';
import { HERO } from './net.js';
import { FORMS } from './sentrywerte.js';
import { Spiegel } from './spiegel.js';

const { clamp, smoothstep } = THREE.MathUtils;

const DELAY = 110;       // ms, um die Mitspieler verzögert gezeigt werden, damit Ruckler im Netz nicht auffallen
const RATE = 1 / 20;     // so oft geht die eigene Position raus
const DETAIL = 450;      // Meter, ab denen nur noch das Namensschild zu sehen ist
const HEARING = 160;
export const COLORS = ['#6fe6ff', '#ff8f6b', '#b58cff', '#6dffb8', '#ffe14d', '#7ea2ff'];
const FLAG = { flying: 1, boosting: 2, hyper: 4, suited: 8, maskOpen: 16, charge: 32, dead: 64 };
const LEASE = { unibeam: 450, timestop: 1000, shield: 1000, nanites: 5000 }; // ms, so lange wirkt ein Lebenszeichen nach
const AID_RANGE = 20;    // Meter, in denen fremde Naniten auch dich reparieren

const round = (n, digits = 100) => Math.round(n * digits) / digits;

// Aussehen des getragenen Anzugs, so wie es die anderen sehen sollen
export const lookOf = player => ({ suit: player.suitIndex, character: player.character, hero: player.persona?.form ?? null, sentry: player.sentrySpot?.map(n => round(n)) ?? null });

const cleanLook = look => ({ suit: Number.isInteger(look?.suit) && SUITS[look.suit] ? look.suit : 0, character: cleanCharacter(look?.character) });

// Namensschild, immer gleich groß und auch durch Häuser zu sehen
function nameTag(name, color) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '700 40px "Segoe UI", system-ui, sans-serif';
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(name).width) + 76;
  canvas.height = 64;
  ctx.font = font;
  ctx.fillStyle = 'rgb(28 33 64 / .85)';
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, 64, 12);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(32, 32, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4efe4';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 56, 33);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, fog: false }));
  tag.center.set(0.5, 0);
  tag.scale.set(0.036 * canvas.width / 64, 0.036, 1);
  tag.renderOrder = 10;
  return tag;
}

class Mate extends Player {
  constructor(scene, world, { id, name, look, environment, tools }) {
    super(scene, world);
    Object.assign(this, { scene, id, name, tools, color: COLORS[id % COLORS.length] });
    this.setEnvironment(environment);
    this.group.traverse(o => { o.castShadow = false; }); // spart viel Rechenzeit
    this.tag = nameTag(name, this.color);
    this.tag.position.y = 2.75;
    this.group.add(this.tag);
    this.trails = [new Trail(scene), new Trail(scene)];
    this.snaps = [];
    this.queue = [];
    this.until = {};   // Ende von Ult und Naniten auf der eigenen Uhr
    this.beamWay = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.skew = null;  // Uhr des Mitspielers gegen die eigene
    this.group.visible = false;
    this.setLook(look);
  }

  setLook(look) {
    const { suit, character } = cleanLook(look);
    this.form = Object.hasOwn(FORMS, look?.hero ?? '') ? look.hero : null; // Sentry oder Void, follow() zieht nach
    const worn = JSON.stringify([suit, character]);
    if (worn !== this.worn) {
      this.worn = worn;
      this.setCharacter(character);
      this.group.traverse(o => { o.castShadow = false; });
      this.setSuit(suit);
      if (this.hero?.on) this.cover(true);
    }
    // Abgestellter Anzug im Wächter-Modus
    this.sentry?.dispose();
    this.sentry = null;
    const spot = look?.sentry;
    if (!Array.isArray(spot) || spot.length !== 4 || !spot.every(n => Number.isFinite(n) && Math.abs(n) < 5000)) return;
    this.sentry = this.makeSentry();
    this.sentry.figure.position.set(spot[0], spot[1], spot[2]);
    this.sentry.figure.rotation.y = spot[3];
    this.scene.add(this.sentry.figure);
  }

  // Rüstung unter der Gestalt von Sentry verbergen, das Namensschild bleibt
  cover(again = false) {
    const { held } = this.hero;
    if (again) held.shown = false;
    held.show(this.hero.on);
    this.tag.layers.set(0);
  }

  // Trägt er jetzt eine andere Form als hier zu sehen ist? Eine laufende Verwandlung darf zu Ende spielen
  settle() {
    if ((this.hero?.form ?? null) === this.form || this.hero?.cine || this.queue.some(e => e[0] === 'form')) return;
    this.hero ??= new Spiegel(this, this.tools);
    this.hero.turn(this.form, this.time < 1 || !this.group.visible);
    this.cover();
  }

  // Zeit des Mitspielers auf die eigene Uhr umrechnen; die schnellste Nachricht zählt
  sync(time) {
    const skew = performance.now() - time;
    this.skew = this.skew === null || skew < this.skew || skew > this.skew + 5000 ? skew : this.skew + (skew - this.skew) * 0.005;
  }

  addState(s) {
    this.sync(s[0]);
    if (this.snaps.length && s[0] <= this.snaps.at(-1).t) return; // überholt
    this.snaps.push({ t: s[0], p: new THREE.Vector3(s[1], s[2], s[3]), v: new THREE.Vector3(s[4], s[5], s[6]).clampLength(0, 600), heading: s[7], yaw: s[8], pitch: clamp(s[9], -1.5, 1.5), flags: s[10], forward: Math.sign(s[11]), right: Math.sign(s[12]) });
    if (this.snaps.length > 40) this.snaps.shift();
  }

  addEvent(e) {
    if (this.queue.length < 60) this.queue.push(e);
  }

  // Position und Tempo zum Zeitpunkt t aus den Nachbarnachrichten
  sample(t) {
    while (this.snaps.length > 1 && this.snaps[1].t <= t) this.snaps.shift();
    const [a, b] = this.snaps;
    const pos = this.position;
    if (!b || t < a.t) {
      const ahead = clamp((t - a.t) / 1000, 0, 0.25); // kurze Lücken überbrücken
      pos.copy(a.p).addScaledVector(a.v, ahead);
      this.velocity.copy(a.v).multiplyScalar(t - a.t > 700 ? 0 : 1);
      return a;
    }
    const span = (b.t - a.t) / 1000;
    const far = a.p.distanceTo(b.p);
    if (far > 12 + Math.max(a.v.length(), b.v.length()) * span * 2) { // versetzt, z. B. Neustart
      pos.copy(a.p);
      this.velocity.set(0, 0, 0);
      this.trails.forEach(trail => trail.reset());
      return a;
    }
    const k = (t - a.t) / (b.t - a.t);
    if (span > 0.4) pos.lerpVectors(a.p, b.p, k);
    else { // Kurve, die an beiden Enden zum Tempo passt
      const k2 = k * k;
      const k3 = k2 * k;
      pos.copy(a.p).multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(b.p, 3 * k2 - 2 * k3)
        .addScaledVector(a.v, (k3 - 2 * k2 + k) * span).addScaledVector(b.v, (k3 - k2) * span);
    }
    this.velocity.lerpVectors(a.v, b.v, k);
    return k > 0.5 ? b : a;
  }

  runs(id) { return performance.now() < (this.until[id] ?? 0); }

  play(e, tools, volume) {
    if (HERO.has(e[0])) { this.hero?.replay(e); return; }
    const { effects, sound, launch, camera, world } = tools;
    const [type, , x, y, z, a, b, c, strength] = e;
    const at = new THREE.Vector3(x, y, z);
    const way = new THREE.Vector3(a, b, c).clampLength(0, 600);
    const power = clamp(strength, 0, 1);
    if (type === 'launch') this.launchTime = 0.55;
    if (type === 'land' && power > 0.4) this.landTime = 0.95;
    if (type === 'hero') this.heroTime = 2.3;
    if (type === 'roll') { this.roll = this.tuning.rollTime; this.rollDirection = Math.sign(strength) || 1; }
    if (type === 'hatch') { launch.showFor(); return; } // da ist die Figur selbst noch unten im Tunnel
    if (type === 'wreck') { // die Figur ist da schon ausgeblendet
      if (at.y < -5 !== world.underground) return;
      if (strength > 0) effects.wreck(at);
      else effects.land(at, 1); // Sturz ohne Anzug, da explodiert nichts
      sound.playAt('crash', smoothstep(HEARING - at.distanceTo(camera.position), 0, HEARING) ** 2, 1);
      return;
    }
    if (!this.group.visible) return;
    if (LEASE[type]) { this.empower(type, at, way, power === 1, tools, volume); return; }
    if (volume > 0) {
      if (type === 'launch') effects.launch(at);
      if ((type === 'sonic' || type === 'mach') && way.lengthSq() > 1) effects.sonic(at, way);
      if (type === 'land') effects.land(at, power);
      if (type === 'crash') effects.land(at, 1);
      if (type === 'hero') effects.hero(at, power, this.suit.glow, this.world);
    }
    if (type === 'shot') {
      this.fire(at, way);
      if (volume > 0) effects.muzzle(at, way.normalize(), this.suit.glow, this.tuning.shotSize);
    }
    sound.playAt(type, volume, power);
  }

  // Ult oder Naniten eines Mitspielers; first = gerade gezündet
  empower(type, at, way, first, { effects, sound, player, onAid }, volume) {
    if (type === 'unibeam') {
      if (way.lengthSq() < 0.01) return;
      this.aim.copy(way).normalize();
      if (!this.runs(type)) this.beamWay.copy(this.aim);
    }
    this.until[type] = performance.now() + LEASE[type];
    if (type === 'timestop' && first) effects.timewarp(at, 30);
    if (type === 'nanites' && at.distanceTo(player.position) < AID_RANGE) onAid(this);
    if (!first) return;
    if (type === 'shield') effects.nova(at, SHIELD_RADIUS, 0x6fd8ff);
    sound.playAt({ unibeam: 'rocket', timestop: 'slow', shield: 'visor', nanites: 'nano' }[type], volume);
  }

  showPowers(dt, effects) {
    const shown = this.group.visible;
    if (shown && this.runs('unibeam')) {
      this.beam ??= new Beam(this.scene);
      this.beamWay.lerp(this.aim, 1 - Math.exp(-12 * dt)).normalize();
      this.beam.show(this, this.beamWay, 1, performance.now() / 1000);
    } else this.beam?.hide();
    if (shown && this.runs('shield')) (this.dome ??= new Dome(this.scene)).show(this, 1, dt);
    else this.dome?.hide();
    if (this.nanites || this.runs('nanites')) (this.nanites ??= new Nanites(this.scene)).update(dt, this, this.runs('nanites'));
    if (shown && this.runs('timestop')) effects.motes(this.position, 0xbfe4ff, 1, { spread: 2.5, rise: 0.4 });
  }

  fire(at, way) {
    const shot = this.shots.find(s => s.life <= 0);
    if (!shot || way.lengthSq() < 0.01) return;
    this.aimTime = 0.35;
    this.shotSide *= -1;
    shot.velocity.copy(way).setLength(this.tuning.shotSpeed);
    shot.mesh.position.copy(at);
    shot.mesh.lookAt(way.add(at));
    shot.mesh.scale.setScalar(this.tuning.shotSize);
    shot.mesh.visible = true;
    shot.life = this.tuning.shotLife;
  }

  // Fremde Pulse schlagen sichtbar ein, treffen hier aber keine Drohnen
  moveShots(dt, effects) {
    for (const shot of this.shots) {
      if (shot.life <= 0) continue;
      shot.life -= dt;
      const steps = Math.max(1, Math.ceil(shot.velocity.length() * dt / 0.8));
      for (let i = 0; i < steps && shot.life > 0; i++) {
        shot.mesh.position.addScaledVector(shot.velocity, dt / steps);
        const car = this.world.hitCar(shot.mesh.position, shot.velocity, this.tuning.shotSize);
        if (!car && !this.world.solid(shot.mesh.position)) continue;
        shot.life = 0;
        this.impact(shot, car ? 'car' : 'solid');
      }
      if (shot.life <= 0) shot.mesh.visible = false;
    }
    for (const event of this.events) if (event.type === 'impact') effects.impact(event, this.suit.glow);
    this.events.length = 0;
  }

  follow(dt, tools) {
    if (!this.snaps.length) return;
    const { effects, camera, world } = tools;
    const now = performance.now() - this.skew - DELAY;
    const state = this.sample(now);
    this.time += dt;
    for (const timer of ['aimTime', 'launchTime', 'landTime', 'heroTime', 'roll']) this[timer] = Math.max(0, this[timer] - dt);

    const has = flag => (state.flags & flag) !== 0;
    this.flying = has(FLAG.flying);
    this.boosting = has(FLAG.boosting);
    this.hyper = has(FLAG.hyper);
    this.charge = has(FLAG.charge) ? 0.01 : 0;
    this.maskOpen = has(FLAG.maskOpen);
    if (this.suited !== has(FLAG.suited)) {
      this.suited = has(FLAG.suited);
      this.showPieces(this.suited);
    }
    this.fuse = this.flying ? clamp(this.fuse + (this.hyper ? dt : -dt) / 0.9, 0, 1) : 0;
    const moving = state.forward !== 0 || state.right !== 0;
    if (moving) this.heroTime = Math.min(this.heroTime, 0.4);
    if (!this.flying && !moving) {
      const turn = state.heading - this.heading;
      this.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-10 * dt));
    }

    // Halle und Stadt sind nie gleichzeitig zu sehen
    const under = this.position.y < -5;
    this.group.visible = under === world.underground && !has(FLAG.dead);
    if (this.sentry) {
      this.sentry.figure.visible = this.sentry.figure.position.y < -5 === world.underground;
      this.sentry.pulse(performance.now() / 1000);
    }
    const distance = this.position.distanceTo(camera.position);
    this.body.visible = distance < DETAIL;
    const volume = this.group.visible ? smoothstep(HEARING - distance, 0, HEARING) ** 2 : 0;
    this.queue = this.queue.filter(e => {
      if (e[1] > now) return true;
      if (now - e[1] < 1500) this.play(e, tools, volume);
      return false;
    });
    this.altitude = this.flying ? this.position.y - world.floorAt(this.position.x, this.position.z, this.position.y) : 0;
    this.settle();
    const { hero } = this;
    if (hero) hero.volume = volume;
    if (hero?.drives || this.act) {
      this.heading = state.heading;
      if (hero.drives) hero.drive(dt);
      else this.perform(dt);
    } else if (this.body.visible) this.animate(dt, { forward: state.forward, right: state.right, up: 0, boost: this.boosting }, { yaw: state.yaw, pitch: state.pitch });
    this.moveShots(dt, effects);

    this.showPowers(dt, effects);
    this.group.updateMatrixWorld(true);
    hero?.follow(dt, camera, under === world.underground, volume);
    if (this.group.visible && distance < 150) {
      effects.downwash(dt, this, world);
      effects.contrail(dt, this);
    }
    const strength = this.group.visible && this.flying ? smoothstep(this.speed, 24, 60) * 0.6 : 0;
    this.trails.forEach((trail, i) => trail.update(dt, this.arms[i].elbow.localToWorld(new THREE.Vector3(0, -0.4, 0)), strength, camera));
  }

  dispose() {
    this.sentry?.dispose();
    this.hero?.dispose();
    this.beam?.dispose();
    this.dome?.dispose();
    this.nanites?.dispose();
    const parts = [this.group, ...this.shots.map(s => s.mesh), ...this.trails.map(t => t.mesh)];
    for (const part of parts) {
      this.scene.remove(part);
      part.traverse(o => {
        if (!o.isSprite) o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.roughnessMap?.dispose();
        o.material?.dispose();
      });
    }
  }
}

export class Crew {
  // tools: { scene, world, player, effects, sound, camera, launch, environment, shake(stärke), free(punkt), onAid(mate) }
  constructor(room, tools) {
    Object.assign(this, { room, tools, mates: new Map(), wait: 0 });
  }

  get list() { return [...this.mates.values()].filter(m => m.snaps.length); }

  // Mitten der Nano-Schilde aller Mitspieler
  get domes() { return this.list.filter(m => m.group.visible && m.runs('shield')).map(m => m.position.clone().setY(m.position.y + 1)); }

  add(id, name, look) {
    const { scene, world, environment } = this.tools;
    this.mates.set(id, new Mate(scene, world, { id, name, look, environment, tools: this.tools }));
  }

  remove(id) {
    this.mates.get(id)?.dispose();
    this.mates.delete(id);
  }

  // Eigene Position an alle, etwa 20 Mal je Sekunde
  sendState(real, input, look) {
    if (!this.room.online || (this.wait += real) < RATE) return;
    this.wait = Math.min(this.wait - RATE, RATE);
    const { player } = this.tools;
    const { position: p, velocity: v } = player;
    let flags = 0;
    for (const [key, bit] of Object.entries(FLAG)) if (player[key]) flags |= bit;
    const ride = player.ride;
    this.room.send({ k: 's', s: [
      round(performance.now(), 10), round(p.x), round(p.y), round(p.z), round(v.x), round(v.y), round(v.z),
      round(player.heading, 1000), round(ride || player.carried ? player.heading : look.yaw, 1000), round(ride ? ride.pitch : look.pitch, 1000),
      flags, ride || player.hyper ? 1 : input.forward, input.right,
    ] });
  }

  sendEvent(type, at, way, strength = 1) {
    if (!this.room.online) return;
    this.room.send({ k: 'e', e: [type, round(performance.now(), 10), round(at.x), round(at.y), round(at.z), round(way.x, 1000), round(way.y, 1000), round(way.z, 1000), round(strength)] });
  }

  // Kraft von Sentry oder Void, siehe Goldkraft.tell
  sendHero(list) { if (this.room.online) this.room.send({ k: 'h', h: list }); }

  update(dt) {
    for (const mate of this.mates.values()) mate.follow(dt, this.tools);
  }
}
