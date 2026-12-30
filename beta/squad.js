// squad.js – die zehn Drohnen der Stadt: Aussehen je Art, Rundflug, Angriff und Rückzug
import * as THREE from 'three';
import { outline } from './koerper.js';
import { DRONES, droneKinds } from './combat.js';
import { buildDrone } from './dronemodels.js';

const { clamp } = THREE.MathUtils;
const MAX_ATTACKERS = 3;
const LEASH = 160;       // weiter weg gibt sie auf
const FIRE_RANGE = 120;
const FIRST_SHOT = 1.5;  // Sekunden Vorwarnung nach dem Angriffsbeginn
const BOLT = { speed: 90, lead: 1, reach: 1.7 };
const TURN = [0.05, 0.25]; // so stark zieht ein Schuss nach, je Schuss zufällig; dagegen helfen Haken und Rollen
const SPREAD = 0.12;     // zufällige Streuung im Bogenmaß; so trifft im normalen Flug gut jeder zweite
const HOME_SPEED = 26;
const CLEARANCE = 5;     // Abstand zu Dächern
const BAR = 5;

export class Squad {
  // bolt(from, optionen) feuert auf die Figur, siehe missions.js
  constructor(world, { player, bolt }) {
    Object.assign(this, { world, player, bolt });
    this.spot = new THREE.Vector3();
    this.probe = new THREE.Vector3();
    this.way = new THREE.Vector3();
    for (const drone of world.drones) {
      drone.velocity = new THREE.Vector3();
      drone.offset = new THREE.Vector3();
      drone.bar = this.makeBar();
      this.dress(drone, 'scout');
    }
  }

  makeBar() {
    const bar = new THREE.Group();
    const strip = color => new THREE.Sprite(new THREE.SpriteMaterial({ color, depthWrite: false, fog: false }));
    const [back, fill] = [strip(0x1a1630), strip(0xffffff)];
    back.scale.set(BAR + 0.3, 0.75, 1);
    fill.scale.set(BAR, 0.45, 1);
    fill.renderOrder = 1;
    bar.add(back, fill);
    bar.fill = fill;
    return bar;
  }

  dress(drone, kind) {
    const { parts, eye, rotors } = buildDrone(kind);
    drone.kind = kind;
    drone.radius = DRONES[kind].radius;
    drone.eye = eye;
    drone.rotors = rotors;
    drone.group.clear();
    drone.group.add(...parts, drone.bar);
    drone.bar.position.y = drone.radius + 1.2;
    this.renew(drone);
  }

  renew(drone) {
    drone.hp = DRONES[drone.kind].hp;
    drone.respawn = 0;
    drone.mode = 'patrol';
    drone.reload = FIRST_SHOT;
    drone.velocity.set(0, 0, 0);
    drone.numb = drone.blind = drone.flung = 0; // gefesselt, geblendet, weggeschleudert: siehe goldkraft.js
    drone.pace = 1;
    drone.group.visible = true;
    drone.bar.visible = false;
  }

  reset() { this.world.drones.forEach(drone => this.renew(drone)); }

  setLevel(level) {
    droneKinds(level).forEach((kind, i) => {
      const drone = this.world.drones[i];
      if (drone.kind === kind) return;
      const { respawn } = drone;
      this.dress(drone, kind);
      if (respawn > 0) Object.assign(drone, { respawn }).group.visible = false; // gerade zerstört: kommt erst später als neue Art
    });
  }

  // peace: niemand greift an, frozen: Timestop
  update(dt, { peace = false, frozen = false }) {
    if (frozen) { this.world.drones.forEach(drone => this.drawBar(drone, DRONES[drone.kind])); return; }
    const { drones } = this.world;
    const { position } = this.player;
    let attackers = drones.filter(d => d.mode === 'attack' && d.respawn <= 0).length;
    for (const drone of drones) {
      const { group } = drone;
      const spec = DRONES[drone.kind];
      const turn = this.home(drone);
      if (drone.respawn > 0) {
        if ((drone.respawn -= dt) > 0) continue;
        this.renew(drone);
        group.position.copy(this.spot);
      }
      if (drone.flung > 0 || drone.numb > 0) {
        if (drone.mode === 'attack') attackers--;
        drone.mode = 'return';
        this.suffer(drone, dt);
        this.drawBar(drone, spec);
        continue;
      }
      const own = dt * drone.pace; // Voids Nähe macht langsam
      if (drone.pace < 1 && (drone.mode === 'patrol' || drone.mode === 'join')) drone.mode = 'return';
      drone.pace = 1;
      const distance = group.position.distanceTo(position);
      if (drone.mode === 'attack' && (peace || distance > LEASH)) { drone.mode = 'return'; attackers--; }
      else if (drone.mode !== 'attack' && spec.sight && !peace && attackers < MAX_ATTACKERS && distance < spec.sight) {
        drone.mode = 'attack';
        drone.reload = FIRST_SHOT;
        attackers++;
      }
      if (drone.mode === 'attack') this.attack(drone, spec, own);
      else if (drone.mode === 'return') {
        this.fly(drone, this.spot, HOME_SPEED, own);
        if (group.position.distanceTo(this.spot) < 5) {
          drone.mode = 'join';
          drone.offset.copy(group.position).sub(this.spot);
        }
      }
      if (drone.mode === 'join') { // das letzte Stück weich in die Runde gleiten
        group.position.copy(this.spot).add(drone.offset.multiplyScalar(Math.exp(-3 * dt)));
        group.rotation.set(0, turn, 0);
        if (drone.offset.length() < 0.1) drone.mode = 'patrol';
      }
      if (drone.mode === 'patrol') {
        group.position.copy(this.spot);
        group.rotation.set(0, turn, 0);
      }
      // Kurz vor dem Schuss flammt das Auge als Warnung auf
      const charge = drone.mode === 'attack' ? clamp(1 - drone.reload / 0.5, 0, 1) : 0;
      drone.eye.scale.setScalar(1 + charge * 2);
      for (const blade of drone.rotors) blade.rotation.y += own * 28;
      this.drawBar(drone, spec);
    }
  }

  // Weggeschleudert: taumelt, bis sie sich fängt oder aufschlägt. Gefesselt: hängt zitternd fest
  suffer(drone, dt) {
    const { group: { position, rotation }, velocity } = drone;
    if (drone.flung > 0) {
      drone.flung -= dt;
      velocity.multiplyScalar(Math.exp(-1.2 * dt)).y -= 14 * dt;
      rotation.x += dt * 9;
      rotation.z += dt * 7;
      const next = this.probe.copy(position).addScaledVector(velocity, dt);
      if (!this.world.solid(next)) { position.copy(next); return; }
      drone.flung = 0;
      velocity.set(0, 0, 0);
      this.world.hurt(drone, 4);
      return;
    }
    velocity.set(0, 0, 0);
    rotation.z = Math.sin(this.world.time * 31 + drone.phase) * 0.12;
    rotation.x = Math.sin(this.world.time * 27 + drone.phase * 2) * 0.12;
  }

  // Platz auf ihrer Kreisbahn, Rückgabe: Drehung dort
  home(drone) {
    const { home, phase } = drone;
    const a = this.world.time * 0.35 + phase;
    this.spot.set(home.x + Math.cos(a) * 14, home.y + Math.sin(a * 2) * 3, home.z + Math.sin(a) * 14);
    return a * 3;
  }

  attack(drone, spec, dt) {
    const { group } = drone;
    const { position } = this.player;
    // Langsam um die Figur kreisen, auf Abstand und etwas darüber
    const goal = this.way.copy(group.position).sub(position).setY(0);
    if (goal.lengthSq() < 1) goal.set(1, 0, 0);
    goal.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, drone.phase % 2 < 1 ? 0.35 : -0.35).multiplyScalar(spec.gap).add(position);
    goal.y += 6;
    for (const other of this.world.drones) { // nicht ineinander fliegen
      if (other === drone || other.mode !== 'attack' || other.respawn > 0) continue;
      const gap = group.position.distanceTo(other.group.position);
      if (gap < 14) goal.add(this.probe.copy(group.position).sub(other.group.position).setLength(14 - gap || 1).multiplyScalar(2));
    }
    this.fly(drone, goal, spec.speed, dt);
    const aim = this.probe.copy(position).sub(group.position);
    group.rotation.set(-Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), Math.atan2(aim.x, aim.z), 0, 'YXZ');

    if (drone.blind > 0) { drone.reload = FIRST_SHOT; return; }
    if ((drone.reload -= dt) > 0) return;
    if (group.position.distanceTo(position) > FIRE_RANGE || !this.clear(group.position, position)) { drone.reload = 0.3; return; }
    drone.reload = spec.reload;
    for (let i = 0; i < spec.fan; i++) {
      this.bolt(group.position, { ...BOLT, owner: drone, turn: THREE.MathUtils.randFloat(...TURN), side: (i - (spec.fan - 1) / 2) * 0.07 + (Math.random() - 0.5) * 2 * SPREAD, silent: i > 0 });
    }
  }

  // Freie Sicht vom Geschütz zur Brust?
  clear(from, to) {
    const p = new THREE.Vector3();
    const goal = new THREE.Vector3(to.x, to.y + 1.1, to.z);
    const steps = Math.ceil(from.distanceTo(goal) / 2);
    for (let i = 1; i < steps; i++) if (this.world.solid(p.lerpVectors(from, goal, i / steps))) return false;
    return true;
  }

  // Weich zum Ziel fliegen, über Dächer hinweg statt durch Häuser
  fly(drone, goal, speed, dt) {
    const { world } = this;
    const { velocity, group: { position } } = drone;
    // Kegeltürme zählt floorAt nur an der Spitze, am Fuß sind sie breiter
    // Der Flugzeugträger schwebt: Wer tiefer ist, fliegt darunter durch statt hinein
    let ceiling = world.ceiling;
    const roof = (x, z) => {
      const { towers, boxes, solids } = world.near(x, z);
      const over = [...towers.filter(t => Math.hypot(x - t.x, z - t.z) < t.radius + 2), ...solids.filter(s => outline(s, x, z, (s.bottom + s.top) / 2, 3))];
      const hang = [...over, ...boxes.filter(b => b.hang && world.insideBox(b, x, z))].find(o => o.hang > position.y)?.hang;
      if (hang) ceiling = Math.min(ceiling, hang - 4);
      return over.reduce((top, t) => (hang && t.hang ? top : Math.max(top, t.top)), world.floorAt(x, z, hang ?? Infinity)) + CLEARANCE;
    };
    const low = Math.max(roof(position.x, position.z), roof(position.x + velocity.x * 0.7, position.z + velocity.z * 0.7));
    const wish = new THREE.Vector3(goal.x, clamp(goal.y, low, Math.max(low, ceiling)), goal.z).sub(position).multiplyScalar(1.5).clampLength(0, speed);
    velocity.lerp(wish, 1 - Math.exp(-2.5 * dt));
    const next = position.clone().addScaledVector(velocity, dt);
    if (next.y < roof(next.x, next.z) - 2) { // Wand voraus: auf der Stelle steigen
      velocity.set(0, Math.max(18, speed), 0);
      if (world.floorAt(position.x, position.z) > position.y) { // Gesims oder Balkon über ihr: erst darunter hervor
        const at = (x, z, k) => this.probe.set(position.x + x * k, position.y, position.z + z * k);
        const ways = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * 0.785), Math.sin(i * 0.785)]);
        const open = far => ways.find(([x, z]) => world.floorAt(position.x + x * far, position.z + z * far) < position.y && [0.2, 0.4, 0.6, 0.8, 1].every(k => !world.blocked(at(x, z, k * far))));
        const out = open(0.8) ?? open(1.6) ?? open(3) ?? open(6) ?? open(12);
        if (out) velocity.set(out[0] * 18, 0, out[1] * 18);
      }
      next.copy(position).addScaledVector(velocity, dt);
    }
    if (ceiling < world.ceiling && next.y > ceiling + 2) next.y = Math.min(next.y, Math.max(ceiling + 2, position.y));
    position.copy(next);
  }

  drawBar(drone, { hp }) {
    const { bar } = drone;
    const left = drone.hp / hp;
    bar.visible = left < 1;
    if (!bar.visible) return;
    bar.fill.scale.x = BAR * left;
    bar.fill.center.x = 0.5 / left; // linksbündig
  }
}
