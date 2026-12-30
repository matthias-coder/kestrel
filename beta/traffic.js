// traffic.js – Stadtverkehr mit Hitboxen und Physik: Autos fahren in Spuren, bremsen für Hindernisse,
// werden von Pulsen weggeschleudert, überschlagen sich und gehen nach genug Treffern kaputt
import * as THREE from 'three';
import { TYPES, buildFleet } from './cars.js';
import { cityHeight } from './city.js';

const GRAVITY = 20;
const STEP = 1 / 90;
const MAX_SPEED = 45;
const NEAR = 24;           // so nah an der Figur zählen Autos als Hindernis
const FINE = 75; // bis hierher mit allen Kleinteilen
const RECOVER = 2.5;       // steht ein heiles Auto so lange aufrecht, fährt es weiter
const TOW = 16;            // sonst verschwindet es nach so vielen Sekunden
const SCORCHED = new THREE.Color(0x1d1a1a);
const PLAIN = new THREE.Color(0xffffff);
const UP = new THREE.Vector3(0, 1, 0);
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const CORNERS = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORNERS.push(new THREE.Vector3(x, y, z));

const { clamp } = THREE.MathUtils;
const V = () => new THREE.Vector3();
const [r, rel, cross, tangent, push, local, corner, normal, axis, spin] = Array.from({ length: 10 }, V);
const matrix = new THREE.Matrix4();
const size = V();
const lift = V();
const inverse = new THREE.Quaternion();
const turn = new THREE.Quaternion();

class Car {
  constructor(kind, index, lane, s) {
    const { shape, mass, hp } = TYPES[kind];
    this.kind = kind;
    this.index = index;
    this.lane = lane;
    this.s = s;
    this.pace = lane.speed;
    this.mass = mass;
    this.fullHp = this.hp = hp;
    this.half = new THREE.Vector3(shape.length / 2, shape.height / 2, shape.width / 2);
    this.low = shape.height * 0.4;                 // Höhe des Schwerpunkts
    this.rise = this.half.y - this.low;            // Mitte des Wagens über dem Schwerpunkt
    const { x, y, z } = this.half;
    this.inertia = new THREE.Vector3(y * y + z * z, x * x + z * z, x * x + y * y).multiplyScalar(mass / 3);
    this.reach = this.half.length();
    this.pos = V();
    this.v = V();
    this.w = V();
    this.q = new THREE.Quaternion();
    this.state = 'drive';                          // drive, loose, tow, away
    this.side = this.skew = this.rest = this.wait = this.burn = this.rammed = 0;
    this.scale = 1;
  }

  get yaw() { return (this.lane.way > 0 ? 0 : Math.PI) + this.skew; }

  // Punkt im Rahmen des Wagens, gemessen von seiner Mitte
  toLocal(point, out) {
    out.copy(point).sub(this.pos).applyQuaternion(inverse.copy(this.q).invert());
    out.y -= this.rise;
    return out;
  }

  holds(point, extra = 0) {
    this.toLocal(point, local);
    return Math.abs(local.x) < this.half.x + extra && Math.abs(local.y) < this.half.y + extra && Math.abs(local.z) < this.half.z + extra;
  }

  corner(i, out) {
    out.copy(CORNERS[i]).multiply(this.half);
    out.y += this.rise;
    return out.applyQuaternion(this.q).add(this.pos);
  }

  // Drehmoment in Winkelgeschwindigkeit umrechnen
  turned(vector) {
    return vector.applyQuaternion(inverse.copy(this.q).invert()).divide(this.inertia).applyQuaternion(this.q);
  }

  speedAt(point, out) {
    r.copy(point).sub(this.pos);
    return out.crossVectors(this.w, r).add(this.v);
  }

  // Stoß an einem Punkt; impulse ist Masse mal Tempo
  kick(impulse, point) {
    this.v.addScaledVector(impulse, 1 / this.mass);
    this.w.add(this.turned(spin.copy(point).sub(this.pos).cross(impulse)));
    if (this.w.lengthSq() > 81) this.w.setLength(9);
    if (this.v.lengthSq() > MAX_SPEED ** 2) this.v.setLength(MAX_SPEED);
  }

  // Trägheit gegen einen Stoß in Richtung n an einem Punkt
  resist(point, n) {
    r.copy(point).sub(this.pos);
    cross.crossVectors(r, n);
    return 1 / this.mass + this.turned(cross).cross(r).dot(n);
  }
}

export class Traffic {
  constructor(world, group, routes, random, ground, ampeln) {
    this.ampeln = ampeln;
    this.leute = [];     // Menschen auf der Fahrbahn, siehe menge.js
    this.world = world;
    this.ground = ground;
    this.boxes = [];     // Autos nahe der Figur als Quader, siehe world.js
    this.loose = [];
    this.waiting = [];
    this.events = [];
    this.top = 0;
    this.honked = 0;
    const pool = TYPES.flatMap((type, i) => Array(type.share).fill(i));
    const counts = TYPES.map(() => 0);
    this.cars = [];
    this.lanes = routes.map(route => {
      const lane = { ...route, drivers: [], row: Math.round((route.z - route.way * 4) / ampeln.avenue) };
      // Feste Lücken, damit sich beim Start niemand durchdringt
      const count = Math.floor(route.span / 34);
      lane.speed = 9 + random() * 5;
      for (let i = 0; i < count; i++) {
        if (random() < 0.22) continue;
        const s = (i + random() * 0.5) * route.span / count;
        const kind = pool[Math.floor(random() * pool.length)];
        lane.drivers.push(new Car(kind, counts[kind]++, lane, s));
      }
      this.cars.push(...lane.drivers);
      return lane;
    });
    this.fleets = TYPES.map((type, i) => buildFleet(group, type, counts[i]));
    for (const car of this.cars) { car.tint = PLAIN.clone(); for (const mesh of [this.fleets[car.kind], this.fleets[car.kind].far]) mesh.setColorAt(car.index, PLAIN); }
    this.update(0, new THREE.Vector3(0, 999, 0), false);
  }

  emit(type, position, strength = 1) {
    if (this.events.length < 40) this.events.push({ type, position: position.clone(), strength });
  }

  // ---------- Einwirkungen von außen ----------

  // Trifft ein Puls ein Auto? Liefert den Wagen oder null
  hit(point, velocity, power) {
    if (point.y > this.top) return null;
    for (const car of this.cars) {
      if (car.state === 'away' || Math.abs(point.x - car.pos.x) > 7 || Math.abs(point.z - car.pos.z) > 7 || !car.holds(point, 0.15)) continue;
      push.copy(velocity).setY(Math.max(velocity.y, 0)).normalize().multiplyScalar(3 + power * 2.2);
      push.y += 1.6 + power * 0.9;
      this.wake(car);
      car.kick(push, point);
      this.hurt(car, power);
      return car;
    }
    return null;
  }

  // Druckwelle: Stoßwelle, Faustlandung oder ein explodierender Wagen
  blast(center, radius, force, damage = 1, source = null) {
    for (const car of this.cars) {
      if (car.state === 'away' || car === source) continue;
      const distance = car.pos.distanceTo(center);
      if (distance > radius) continue;
      const strength = force * (1 - distance / radius * 0.75);
      const away = car.pos.clone().sub(center).setY(0);
      if (away.lengthSq() < 0.01) away.set(1, 0, 0);
      away.setLength(strength).y = strength * 0.45;
      this.wake(car);
      car.kick(away.multiplyScalar(Math.sqrt(car.mass)), car.corner(Math.floor(Math.random() * 8), corner).lerp(car.pos, 0.55));
      this.hurt(car, damage);
    }
  }

  // Die Figur rammt ein Auto; velocity ist ihr Tempo vor dem Aufprall
  ram(car, position, velocity) {
    if (car.rammed > 0 || car.state === 'away') return;
    car.rammed = 0.4;
    const speed = velocity.length();
    push.copy(velocity).setLength(Math.min(26, speed * 0.45));
    push.y = Math.max(push.y, 0) + 2.5;
    this.wake(car);
    car.kick(push, corner.copy(position).setY(position.y + 0.9).lerp(car.pos, 0.4));
    this.emit('bump', position, 1);
    this.hurt(car, speed > 60 ? 4 : speed > 30 ? 2 : 0.5);
  }

  hurt(car, amount) {
    if (car.hp <= 0) return;
    car.hp -= amount;
    if (car.hp > 0) return;
    car.burn = 11;
    car.v.y += 6.5;
    car.w.x += (Math.random() - 0.5) * 5;
    car.w.z += (Math.random() - 0.5) * 3;
    this.paint(car, SCORCHED);
    this.emit('blast', car.pos);
    this.blast(car.pos.clone(), 9, 7, 1.5, car);
  }

  paint(car, color) {
    car.tint.copy(color);
  }

  // Aus der Spur in die freie Physik
  wake(car) {
    car.rest = 0;
    if (car.state === 'loose') { car.asleep = false; return; }
    if (car.state !== 'drive') return;
    const { drivers, way } = car.lane;
    drivers.splice(drivers.indexOf(car), 1);
    car.state = 'loose';
    car.asleep = false;
    car.v.set(way * car.pace, 0, 0);
    car.w.set(0, 0, 0);
    this.loose.push(car);
  }

  // ---------- Fahren ----------

  // Freier Platz in der Spur? Der Wagen wird passend einsortiert
  enter(car, s, room) {
    const { lane } = car;
    const free = lane.drivers.every(d => {
      const gap = Math.abs(d.s - s);
      return Math.min(gap, lane.span - gap) > room + d.half.x + car.half.x;
    });
    if (!free) return false;
    const at = lane.drivers.findIndex(d => d.s > s);
    lane.drivers.splice(at < 0 ? lane.drivers.length : at, 0, car);
    car.s = s;
    car.state = 'drive';
    car.scale = 1;
    return true;
  }

  drive(lane, dt, blocks) {
    const { drivers, span, x0, way, z } = lane;
    for (let i = 0; i < drivers.length; i++) {
      const car = drivers[i];
      let gap = Infinity;
      if (drivers.length > 1) {
        const lead = drivers[(i + 1) % drivers.length];
        gap = (lead.s - car.s + span) % span - lead.half.x - car.half.x;
      }
      let human = false;
      for (const b of blocks) {
        if (Math.abs(b.z - z) > b.wide + car.half.z) continue;
        const ahead = (way > 0 ? b.x - x0 : x0 + span - b.x) - car.s;
        if (ahead < 0 || ahead > 45) continue;
        const free = ahead - b.long - car.half.x;
        if (free < gap) { gap = free; human = b.human; }
      }
      const front = way > 0 ? x0 + car.s + car.half.x : x0 + span - car.s - car.half.x;
      const stop = this.ampeln.halt(lane.row, way, front, car.pace) + 1.4;
      if (stop < gap) { gap = stop; human = false; }
      const wanted = Math.min(lane.speed, Math.max(0, (gap - 2.2) * 0.85));
      if (human && gap < 9 && car.pace > 3 && this.honked <= 0) { this.emit('honk', car.pos); this.honked = 2.5; }
      car.pace += clamp(wanted - car.pace, -17 * dt, 4.5 * dt);
      if (gap < 0.3) car.pace = 0;
      car.s += car.pace * dt;
      // Nach einem leichten Treffer wieder einlenken
      const ease = Math.exp(-car.pace * 0.16 * dt);
      car.side *= ease;
      car.skew *= ease;
    }
    // Am Ende der Spur wieder vorn einreihen
    while (drivers.length && drivers.at(-1).s >= span) {
      const car = drivers.pop();
      car.s -= span;
      drivers.unshift(car);
    }
    for (const car of drivers) {
      car.pos.set(way > 0 ? x0 + car.s : x0 + span - car.s, this.ground + car.low, z + car.side);
      car.q.setFromAxisAngle(UP, car.yaw);
    }
  }

  // ---------- Freie Physik ----------

  // Berührung an einem Punkt. n zeigt zum Wagen; other ist ein zweites Auto oder null. Liefert die Aufprallstärke
  touch(car, point, n, bounce, grip, other = null) {
    car.speedAt(point, rel);
    const both = other && other.state === 'loose';
    if (other) rel.sub(both ? other.speedAt(point, tangent) : tangent.set(other.lane.way * other.pace, 0, 0));
    const into = rel.dot(n);
    if (into >= 0) return 0;
    const strength = -(1 + (into < -3 ? bounce : 0)) * into / (car.resist(point, n) + (both ? other.resist(point, n) : 0));
    tangent.copy(rel).addScaledVector(n, -into);
    const slide = tangent.length();
    push.copy(n).multiplyScalar(strength);
    if (slide > 0.001) {
      tangent.divideScalar(slide);
      push.addScaledVector(tangent, -Math.min(grip * strength, slide / (car.resist(point, tangent) + (both ? other.resist(point, tangent) : 0))));
    }
    const back = both ? lift.copy(push).negate() : null;
    car.kick(push, point);
    if (both) other.kick(back, point);
    return -into;
  }

  // Ecken des einen Wagens im anderen
  crash(car, other) {
    for (let i = 0; i < 8; i++) {
      car.corner(i, corner);
      if (!other.holds(corner)) continue;
      const depth = [other.half.x - Math.abs(local.x), other.half.y - Math.abs(local.y), other.half.z - Math.abs(local.z)];
      const k = depth[0] < depth[1] ? (depth[0] < depth[2] ? 0 : 2) : (depth[1] < depth[2] ? 1 : 2);
      normal.copy(AXES[k]).multiplyScalar(Math.sign(local.getComponent(k)) || 1).applyQuaternion(other.q);
      car.speedAt(corner, rel);
      const shock = Math.hypot(rel.x - (other.state === 'drive' ? other.lane.way * other.pace : other.v.x), rel.z - other.v.z);
      if (shock > 2.5) this.wake(other);
      const both = other.state === 'loose';
      car.pos.addScaledVector(normal, depth[k] * (both ? 0.35 : 0.7));
      if (both) other.pos.addScaledVector(normal, -depth[k] * 0.35);
      car.asleep = false;
      const hit = this.touch(car, corner, normal, 0.25, 0.4, other);
      if (hit > 4) this.thump(car, other, corner, hit);
    }
  }

  thump(car, other, point, hit) {
    if (car.rammed > 0) return;
    car.rammed = 0.25;
    this.emit('bump', point, clamp(hit / 14, 0.2, 1));
    this.hurt(car, hit / 9);
    if (other) this.hurt(other, hit / 9);
  }

  move(car, h) {
    car.v.y -= GRAVITY * h;
    car.v.multiplyScalar(1 - 0.08 * h);
    car.w.multiplyScalar(1 - 0.6 * h);
    car.pos.addScaledVector(car.v, h);
    const speed = car.w.length();
    if (speed > 0.0001) car.q.premultiply(turn.setFromAxisAngle(axis.copy(car.w).divideScalar(speed), speed * h)).normalize();

    // Boden: erst anheben, dann alle Ecken abfedern
    let deep = 0;
    const down = [];
    for (let i = 0; i < 8; i++) {
      car.corner(i, corner);
      const depth = Math.max(cityHeight(corner.x, corner.z), -9) + 0.05 - corner.y;
      if (depth > 0) { down.push(i); deep = Math.max(deep, depth); }
      for (const b of this.world.near(corner.x, corner.z).boxes) {
        if (corner.y >= b.top || corner.y <= b.bottom || !this.world.insideBox(b, corner.x, corner.z)) continue;
        const p = this.world.toBox(b, corner.x, corner.z);
        const dx = b.hx - Math.abs(p.x);
        const dz = b.hz - Math.abs(p.z);
        const dy = b.top - corner.y;
        if (dy < Math.min(dx, dz)) normal.copy(UP);
        else {
          const nx = dx < dz ? Math.sign(p.x) || 1 : 0;
          const nz = nx ? 0 : Math.sign(p.z) || 1;
          normal.set(nx * p.c + nz * p.s, 0, -nx * p.s + nz * p.c);
        }
        car.pos.addScaledVector(normal, Math.min(dx, dy, dz) * 0.7);
        const hit = this.touch(car, corner, normal, 0.3, 0.45);
        if (hit > 5) this.thump(car, null, corner, hit);
        break;
      }
    }
    if (deep > 0.01) car.pos.y += deep - 0.01;
    for (let round = 0; round < 2; round++) {
      for (const i of down) {
        const hit = this.touch(car, car.corner(i, corner), UP, 0.28, 0.6);
        if (hit > 7) this.thump(car, null, corner, hit * 0.7);
      }
    }
  }

  settle(car, dt) {
    const { pos, lane } = car;
    if (pos.y < 0.4 && cityHeight(pos.x, pos.z) < 0) { // ins Wasser gefallen
      this.emit('splash', pos.setY(0.2));
      this.vanish(car);
      return;
    }
    if (car.v.lengthSq() + car.w.lengthSq() < 0.35) car.rest += dt;
    else if (!car.asleep) car.rest = 0;
    if (car.rest > 0.5 && !car.asleep) {
      car.asleep = true;
      car.v.set(0, 0, 0);
      car.w.set(0, 0, 0);
    }
    if (car.rest > RECOVER && car.hp > 0) {
      const upright = axis.copy(UP).applyQuaternion(car.q).y > 0.96;
      const ahead = axis.set(1, 0, 0).applyQuaternion(car.q);
      const heading = Math.atan2(-ahead.z, ahead.x) - (lane.way > 0 ? 0 : Math.PI);
      const skew = Math.atan2(Math.sin(heading), Math.cos(heading));
      const s = lane.way > 0 ? pos.x - lane.x0 : lane.x0 + lane.span - pos.x;
      const side = pos.z - lane.z;
      if (upright && Math.abs(skew) < 1.1 && Math.abs(side) < 5.5 && s > 1 && s < lane.span - 1 && this.enter(car, s, 1.5)) {
        car.skew = skew;
        car.side = side;
        car.pace = 0;
        return;
      }
    }
    if (car.rest > TOW) car.state = 'tow';
  }

  vanish(car) {
    car.state = 'away';
    car.wait = 5 + Math.random() * 6;
    car.burn = 0;
    this.waiting.push(car);
  }

  // ---------- Pro Bild ----------

  // focus: Position der Figur, wird mitgenommen, wenn sie auf einem Dach steht
  update(dt, focus, standing) {
    this.honked -= dt;
    const under = standing && this.boxes.find(b => Math.abs(focus.y - b.top) < 0.15 && this.world.insideBox(b, focus.x, focus.z));

    const blocks = this.loose.filter(c => c.pos.y < this.ground + 4).map(c => ({ x: c.pos.x, z: c.pos.z, wide: c.half.z + 0.6, long: c.half.x }));
    if (focus.y < this.ground + 2.2 && !under) blocks.push({ x: focus.x, z: focus.z, wide: 0.5, long: 0.6, human: true });
    for (const { ort } of this.leute) blocks.push({ x: ort.x, z: ort.z, wide: 0.5, long: 0.5 });
    for (const lane of this.lanes) this.drive(lane, dt, blocks);

    // Der Fluchtwagen räumt Liegengebliebene aus dem Weg
    for (const foe of this.world.foes) {
      if (!foe.plow || foe.hp <= 0) continue;
      const at = foe.group.position;
      for (const car of this.loose) {
        if (car.rammed > 0 || Math.hypot(car.pos.x - at.x, car.pos.z - at.z) > car.half.x + 2) continue;
        car.rammed = 0.5;
        this.wake(car);
        car.kick(push.set(car.pos.x - at.x, 2, (car.pos.z - at.z || 1) * 2).setLength(9 * car.mass), corner.copy(at).lerp(car.pos, 0.6));
        this.emit('bump', car.pos, 0.8);
      }
    }

    const count = Math.ceil(dt / STEP - 0.001);
    for (let n = 0; n < count; n++) {
      for (const car of this.loose) if (!car.asleep && car.state === 'loose') this.move(car, dt / count);
      for (let i = 0; i < this.loose.length; i++) {
        const car = this.loose[i];
        if (car.state !== 'loose') continue;
        for (const other of this.cars) {
          if (other === car || other.state === 'away' || other.state === 'tow') continue;
          if (car.asleep && (other.state !== 'loose' || other.asleep)) continue;
          const reach = car.reach + other.reach;
          if (Math.abs(car.pos.x - other.pos.x) > reach || Math.abs(car.pos.z - other.pos.z) > reach) continue;
          this.crash(car, other);
          if (other.state === 'drive') this.crash(other, car);
        }
      }
    }
    for (const car of this.loose) {
      car.rammed = Math.max(0, car.rammed - dt);
      car.burn = Math.max(0, car.burn - dt);
      if (car.state === 'loose') this.settle(car, dt);
      else if (car.state === 'tow' && (car.scale -= dt * 1.6) <= 0) this.vanish(car);
    }
    this.loose = this.loose.filter(c => c.state === 'loose' || c.state === 'tow');

    // Ersatz fährt außer Sichtweite wieder los
    this.waiting = this.waiting.filter(car => {
      if ((car.wait -= dt) > 0) return true;
      car.wait = 1;
      const s = Math.random() * car.lane.span;
      const x = car.lane.way > 0 ? car.lane.x0 + s : car.lane.x0 + car.lane.span - s;
      if (Math.hypot(x - focus.x, car.lane.z - focus.z) < 170 || !this.enter(car, s, 9)) return true;
      car.hp = car.fullHp;
      car.pace = car.lane.speed;
      car.side = car.skew = car.rest = car.rammed = 0;
      this.paint(car, PLAIN);
      return false;
    });

    this.boxes = [];
    this.top = this.ground + 3.6;
    const meshes = this.fleets.flatMap(fleet => [fleet, fleet.far]);
    for (const mesh of meshes) mesh.count = 0;
    for (const car of this.cars) {
      const { pos, q } = car;
      if (car.state === 'away') continue;
      const fleet = this.fleets[car.kind];
      lift.set(0, -car.low, 0).applyQuaternion(q).add(pos);
      if (car.scale < 1) lift.lerp(pos, 1 - car.scale);
      matrix.compose(lift, q, size.setScalar(car.scale));
      if (car.state !== 'drive') this.top = Math.max(this.top, pos.y + car.reach + 0.5);
      if (Math.abs(pos.x - focus.x) < NEAR && Math.abs(pos.z - focus.z) < NEAR && car.state !== 'tow') this.boxes.push(this.boxOf(car));
      const mesh = Math.hypot(pos.x - focus.x, pos.y - focus.y, pos.z - focus.z) < FINE ? fleet : fleet.far;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, car.tint);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;

    if (under) {
      const now = this.boxes.find(b => b.car === under.car);
      if (now) {
        focus.x += now.x - under.x;
        focus.z += now.z - under.z;
        focus.y += now.top - under.top;
      }
    }
  }

  // Quader, der den Wagen in seiner jetzigen Lage umschließt; nur um die Hochachse gedreht
  boxOf(car) {
    const { x, y, z } = car.half;
    const sides = AXES.map(a => a.clone().applyQuaternion(car.q));
    const flat = Math.abs(sides[0].y) < 0.8 ? sides[0] : sides[2];
    const angle = Math.atan2(-flat.z, flat.x);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const span = (ux, uy, uz) => [x, y, z].reduce((sum, half, i) => sum + half * Math.abs(sides[i].x * ux + sides[i].y * uy + sides[i].z * uz), 0);
    const tall = span(0, 1, 0);
    const middle = car.pos.y + sides[1].y * car.rise;
    return {
      car, angle, x: car.pos.x + sides[1].x * car.rise, z: car.pos.z + sides[1].z * car.rise,
      hx: span(c, 0, -s), hz: span(s, 0, c), bottom: middle - tall, top: middle + tall,
    };
  }
}
