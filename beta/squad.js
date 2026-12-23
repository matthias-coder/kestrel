// squad.js – die zehn Drohnen der Stadt: Aussehen je Art, Rundflug, Angriff und Rückzug
import * as THREE from 'three';
import { DRONES, droneKinds } from './combat.js';

const { clamp } = THREE.MathUtils;
const MAX_ATTACKERS = 3;
const LEASH = 160;       // weiter weg gibt sie auf
const FIRE_RANGE = 120;
const FIRST_SHOT = 1.5;  // Sekunden Vorwarnung nach dem Angriffsbeginn
const BOLT_SPEED = 55;
const LEAD = 0.6;        // so weit hält sie vor; wer Haken schlägt, wird nicht getroffen
const HOME_SPEED = 26;
const CLEARANCE = 5;     // Abstand zu Dächern
const BAR = 5;

const paint = (color, glow) => new THREE.MeshStandardMaterial({ color, flatShading: true, emissive: glow, emissiveIntensity: 0.7 });
const LOOKS = {
  scout: { shell: new THREE.OctahedronGeometry(1.7), skin: paint(0x3a2f4d, 0x8a2f78), rings: [[2.6, 0, 0]] },
  // Pfeilspitze, zeigt nach +z zum Ziel
  hunter: { shell: new THREE.ConeGeometry(1.5, 5, 4).rotateX(Math.PI / 2), skin: paint(0x43301c, 0xa3540c), rings: [[2.5, Math.PI / 2, 0]] },
  breaker: { shell: new THREE.DodecahedronGeometry(2.7), skin: paint(0x471d22, 0x96201a), rings: [[4, 0, 0.5], [4, 0, -0.5]] },
};
for (const [kind, look] of Object.entries(LOOKS)) {
  look.halos = look.rings.map(([radius, x, z]) => new THREE.TorusGeometry(radius, 0.16, 6, 28).rotateX(Math.PI / 2 + x).rotateZ(z));
  look.light = new THREE.MeshBasicMaterial({ color: DRONES[kind].color });
}

export class Squad {
  // bolt(from, tempo, seitenwinkel, vorhalt) feuert auf die Figur
  constructor(world, { player, bolt }) {
    Object.assign(this, { world, player, bolt });
    this.spot = new THREE.Vector3();
    this.probe = new THREE.Vector3();
    this.way = new THREE.Vector3();
    for (const drone of world.drones) {
      drone.velocity = new THREE.Vector3();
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
    const { shell, skin, halos, light } = LOOKS[kind];
    drone.kind = kind;
    drone.radius = DRONES[kind].radius;
    drone.halos = halos.map(halo => new THREE.Mesh(halo, light));
    drone.group.clear();
    drone.group.add(new THREE.Mesh(shell, skin), ...drone.halos, drone.bar);
    drone.bar.position.y = drone.radius + 1.2;
    this.renew(drone);
  }

  renew(drone) {
    drone.hp = DRONES[drone.kind].hp;
    drone.respawn = 0;
    drone.mode = 'patrol';
    drone.reload = FIRST_SHOT;
    drone.velocity.set(0, 0, 0);
    drone.group.visible = true;
    drone.bar.visible = false;
  }

  reset() { this.world.drones.forEach(drone => this.renew(drone)); }

  setLevel(level) {
    droneKinds(level).forEach((kind, i) => { if (this.world.drones[i].kind !== kind) this.dress(this.world.drones[i], kind); });
  }

  // peace: niemand greift an. hold: Angreifer bleiben dran, schießen aber nicht
  update(dt, { peace = false, hold = false }) {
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
      const distance = group.position.distanceTo(position);
      if (drone.mode === 'attack' && (peace || distance > LEASH)) { drone.mode = 'return'; attackers--; }
      else if (drone.mode !== 'attack' && spec.sight && !peace && attackers < MAX_ATTACKERS && distance < spec.sight) {
        drone.mode = 'attack';
        drone.reload = FIRST_SHOT;
        attackers++;
      }
      if (drone.mode === 'attack') this.attack(drone, spec, dt, hold);
      else if (drone.mode === 'return') {
        this.fly(drone, this.spot, HOME_SPEED, dt);
        if (group.position.distanceTo(this.spot) < 3) drone.mode = 'patrol';
      }
      if (drone.mode === 'patrol') {
        group.position.copy(this.spot);
        group.rotation.set(0, turn, 0);
      }
      // Kurz vor dem Schuss weitet sich der Lichtring als Warnung
      const charge = drone.mode === 'attack' && !hold ? clamp(1 - drone.reload / 0.5, 0, 1) : 0;
      for (const halo of drone.halos) halo.scale.setScalar(1 + charge * 0.5);
      this.drawBar(drone, spec);
    }
  }

  // Platz auf ihrer Kreisbahn, Rückgabe: Drehung dort
  home(drone) {
    const { home, phase } = drone;
    const a = this.world.time * 0.35 + phase;
    this.spot.set(home.x + Math.cos(a) * 14, home.y + Math.sin(a * 2) * 3, home.z + Math.sin(a) * 14);
    return a * 3;
  }

  attack(drone, spec, dt, hold) {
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

    if (hold) { drone.reload = Math.max(drone.reload, 0.6); return; }
    if ((drone.reload -= dt) > 0) return;
    if (group.position.distanceTo(position) > FIRE_RANGE || !this.clear(group.position, position)) { drone.reload = 0.3; return; }
    drone.reload = spec.reload;
    for (let i = 0; i < spec.fan; i++) this.bolt(group.position, BOLT_SPEED, (i - (spec.fan - 1) / 2) * 0.09, LEAD);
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
    const roof = (x, z) => world.floorAt(x, z) + CLEARANCE;
    const low = Math.max(roof(position.x, position.z), roof(position.x + velocity.x * 0.7, position.z + velocity.z * 0.7));
    const wish = new THREE.Vector3(goal.x, clamp(goal.y, low, Math.max(low, world.ceiling)), goal.z).sub(position).multiplyScalar(1.5).clampLength(0, speed);
    velocity.lerp(wish, 1 - Math.exp(-2.5 * dt));
    const next = position.clone().addScaledVector(velocity, dt);
    if (next.y < roof(next.x, next.z) - 2) { // Wand voraus: auf der Stelle steigen
      velocity.set(0, Math.max(18, speed), 0);
      next.copy(position).addScaledVector(velocity, dt);
    }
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
