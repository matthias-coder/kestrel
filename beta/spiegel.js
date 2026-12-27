// spiegel.js – Sentry und Void an der Figur eines Mitspielers: Dieselben Kräfte laufen noch einmal ab, nur zum Ansehen.
// Ort und Blick kommen aus dem Netz. Gegner sind Platzhalter an den gemeldeten Stellen, Schaden gibt es hier keinen
import * as THREE from 'three';
import { Goldkraft } from './goldkraft.js';
import { HERO_HEAD } from './net.js';
import { FORMS } from './sentrywerte.js';

const { smoothstep } = THREE.MathUtils;
const vec = list => new THREE.Vector3(...list);

export class Spiegel extends Goldkraft {
  constructor(mate, { scene, world, effects, sound, shake, free }) {
    const stage = new THREE.Group(); // Ranken, Speere und Kuppel, zum Aufräumen beisammen
    scene.add(stage);
    const own = Object.create(world, {
      targets: { value: [], writable: true },
      hurt: { value: (target, damage) => {
        if (target.respawn > 0 || (target.hp -= damage) > 0) return false;
        target.respawn = Infinity;
        effects.boom(target.group.position.clone());
        return true;
      } },
    });
    super(stage, {
      player: mate, world: own, effects, free,
      sound: { play: (type, strength) => sound.playAt(type, this.volume, strength) },
      shake: amount => shake(amount * this.volume * 0.7),
      say() {}, punch() {}, began() {}, ended() {}, worn() {},
      aim: () => this.goal, prey: () => this.locked, sheltered: () => false,
    });
    this.volume = 0;
    this.goal = vec([0, 0, 0]);
    this.locked = null;
    this.quiet = true;
  }

  // Abklingzeiten und Verbote hat der Mitspieler schon geprüft; seine Kamera bleibt bei ihm
  allowed() { return true; }
  film() {}
  unlockBlast() { if (!this.quiet) super.unlockBlast(); }

  // Form ohne Verwandlung: beim Freischalten, Ablegen und wenn jemand schon verwandelt dazukommt
  turn(form, quiet) {
    this.quiet = quiet;
    if (!form) this.leave(quiet);
    else if (!this.on) this.enter(form);
    else {
      this.quit();
      this.form = form;
      this.player.setPersona(this.persona());
      this.held.paint(form === 'void' ? 1 : 0, FORMS.void.glow);
    }
  }

  replay(list) {
    const [id, , ...n] = list;
    if (!this.on) return;
    const { player } = this;
    if (id === 'halt') { this.quit(); return; }
    if (id === 'weiter') { this.skip(); return; }
    if (this.cine) this.skip();
    if (this.dash) this.endDash(false);
    const now = player.position.clone();
    player.position.copy(vec(n));
    this.landing = vec(n.slice(3));
    this.goal.copy(vec(n.slice(6)));
    const foes = [];
    for (let i = HERO_HEAD - 2; i < n.length; i += 6) {
      const group = new THREE.Object3D();
      group.position.fromArray(n, i);
      foes.push({ group, radius: THREE.MathUtils.clamp(n[i + 3], 0.5, 20), hp: n[i + 4], velocity: n[i + 5] ? new THREE.Vector3() : null, respawn: 0 });
    }
    this.locked = n[10] ? foes[0] ?? null : null;
    if (id !== 'faust' && id !== 'griff') this.world.targets = foes;
    this.act(id, n[9], foes[0]);
    player.position.copy(now);
  }

  act(id, extra, foe) {
    const { spec, player } = this;
    const power = [...spec.powers, spec.ult].find(p => p.id === id);
    if (power) this[id](power);
    else if (id === 'form') {
      if ((extra === 1) === (this.form === 'void')) return;
      this.clock.reset();
      this.shift();
    } else if (id === 'aufprall' && this.form === 'gold') this.crash(spec.powers[0], this.goal.clone().sub(this.chest()).normalize());
    else if (id === 'faust' && foe) {
      this.side = extra & 1 ? 1 : -1;
      const at = foe.group.position;
      this.punch(at, at.clone().sub(this.chest()).normalize(), foe.radius, extra >= 2);
    } else if (id === 'griff' && spec.grip) {
      player.aimTime = 0.35;
      this.sound.play('grip');
      if (foe) this.grips.seize(foe, spec.grip);
      else this.grips.lash(this.goal.clone(), spec.grip);
    }
  }

  mistGoal() { return { spot: this.landing, face: null }; }

  // Die Regie bestimmt Haltung und Effekte, der Ort bleibt der aus dem Netz
  drive(real) {
    const { player, dash } = this;
    const [at, pace] = [player.position.clone(), player.velocity.clone()];
    if (this.cine) this.runCine(real);
    else {
      const { dir } = dash;
      if (dash.wait > 0) { if ((dash.wait -= real) <= 0) this.dashOff(dir); }
      else {
        if (pace.length() > 30) dir.copy(pace).normalize();
        player.act.lean = THREE.MathUtils.clamp(1.35 - Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)), 0.1, 2.9);
        this.dashTrail(this.chest(), dir, dash.power.time - dash.left);
        dash.left -= real;
      }
      player.perform(real);
      if (dash.left <= 0) this.endDash(false);
    }
    player.position.copy(at);
    player.velocity.copy(pace);
  }

  // Die Aura wirkt nur auf Gegner, die es hier nicht gibt
  passive(dt) {
    const { targets } = this.world;
    this.world.targets = [];
    super.passive(dt);
    this.world.targets = targets;
  }

  // seen: Figur und Betrachter sind beide draußen oder beide in der Halle
  follow(dt, camera, seen, volume) {
    this.volume = volume;
    this.scene.visible = seen;
    if (this.night) { // hoch über der Kuppel zählt, wie nah man beim Mitspieler ist
      const { mesh, radius } = this.night;
      const away = Math.min(mesh.position.distanceTo(camera.position), this.player.position.distanceTo(camera.position));
      this.night.near = seen ? 1 - smoothstep(away, radius * 0.9, radius * 1.15) : 0;
    }
    this.update(dt, dt);
  }

  dispose() {
    this.quit();
    this.night?.dispose();
    this.scene.removeFromParent();
    this.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}
