// world.js – Gelände, Himmel, Kollision, Ringkurs und Drohnen; die Stadt selbst steht in city.js
import * as THREE from 'three';
import { TOWER, VAULT, buildTower } from './tower.js';
import { buildHall } from './hall.js';
import { buildTunnel } from './launch.js';
import { terrainMaterial, waterMaterial } from './surfaces.js';
import { BOUNDS, COURSE, buildCity, cityHeight, inland } from './city.js';


const RING_RADIUS = 7;
const RING_COUNT = COURSE.length;
const CELL = 40;
const NOTHING = { boxes: [], towers: [], crowns: [] };
const NO_CARS = [];
const DRONE_COUNT = 10;
const DRONE_HIT_RADIUS = 3.5;
const DRONE_RESPAWN = 12;
const WATER_HOVER = 1.6; // so hoch schwebt die Figur mindestens über Wasser

// Fester Zufall, damit die Welt bei jedem Laden gleich aussieht
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Geländehöhe an einer Stelle; Wasserspiegel liegt bei 0
export const heightAt = cityHeight;

// Radius einer runden Hitbox auf dieser Höhe
function radiusAt(t, y) {
  return t.foot === undefined ? t.radius : THREE.MathUtils.lerp(t.foot, t.tip, THREE.MathUtils.clamp((y - t.base) / (t.top - t.base), 0, 1));
}

// Liegt der Punkt in einer runden oder vieleckigen Hitbox?
function insideRound(t, p) {
  if (p.y >= t.top || p.y <= t.base) return false;
  const [dx, dz] = [p.x - t.x, p.z - t.z];
  let radius = radiusAt(t, p.y);
  if (t.sides) {
    const half = Math.PI / t.sides;
    const angle = (Math.atan2(dx, dz) + Math.PI * 2) % (half * 2) - half;
    radius *= Math.cos(half) / Math.cos(angle);
  }
  return Math.hypot(dx, dz) < radius;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.random = seededRandom(20);
    this.ceiling = 330;
    this.time = 0;
    this.ringReach = 1; // vom Ringmagneten vergrößert
    this.towers = []; // runde Hitboxen, mit foot und tip auch als Kegel
    this.crowns = []; // Laub: hält nur Pulse auf
    this.boxes = []; // gedrehte Quader mit Kollision
    this.rings = [];
    this.drones = [];
    this.foes = []; // treffbare Ziele des laufenden Einsatzes, siehe missions.js
    this.sparks = [];

    this.buildSky();
    this.buildTerrain();
    this.buildRings();
    this.tower = buildTower(this);
    this.hall = buildHall(this);
    this.tunnel = buildTunnel(this);
    this.city = buildCity(this, [{ x: TOWER.x, z: TOWER.z, radius: 20 }]);
    this.landscape.push(this.city.group);
    this.buildIndex();
    this.spawn = this.hall.spawns.runway; // main.js wählt je nach Lage den Platz am Terminal
    this.buildDrones();
    this.resetCourse();
  }

  // ---------- Aufbau ----------

  buildSky() {
    const horizon = 0xf2b8a0;
    this.scene.background = new THREE.Color(horizon);
    this.scene.fog = new THREE.Fog(horizon, 260, 1250);

    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#27305e');
    gradient.addColorStop(0.28, '#6a5b8f');
    gradient.addColorStop(0.44, '#d98f94');
    gradient.addColorStop(0.5, '#f2b8a0');
    gradient.addColorStop(1, '#f2b8a0');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 24),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);

    this.fill = new THREE.HemisphereLight(0xcfd6ff, 0x5a5048, 1.5);
    this.scene.add(this.fill);
    this.sun = new THREE.DirectionalLight(0xffdfc0, 2.6);
    this.sunOffset = new THREE.Vector3(80, 75, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -60;
    cam.right = cam.top = 60;
    cam.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
  }

  buildTerrain() {
    const geometry = new THREE.PlaneGeometry(2300, 1640, 354, 252).rotateX(-Math.PI / 2);
    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const quay = new THREE.Color(0x8b8782);
    const grass = new THREE.Color(0x667a63);
    const rock = new THREE.Color(0x6f6a80);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      const d = inland(x, z);
      // Unter dem Straßenbild liegt das Gelände etwas tiefer
      pos.setY(i, d > 11 ? h - 1.5 : d > 3 ? h - 0.2 : h);
      if (d > -8) c.copy(quay);
      else c.lerpColors(grass, rock, THREE.MathUtils.smoothstep(h, 6, 14));
      c.toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geometry,
      terrainMaterial()
    );
    terrain.receiveShadow = true;

    const sea = waterMaterial();
    this.seaTime = sea.time;
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(2600, 64).rotateX(-Math.PI / 2),
      sea.material
    );
    this.scene.add(terrain, water);
    this.landscape = [terrain, water];
  }

  buildRings() {
    const geometry = new THREE.TorusGeometry(RING_RADIUS, 0.45, 10, 48);
    for (const [x, y, z] of COURSE) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.rings.push(mesh);
    }
    // Jeder Ring blickt zum nächsten, so ergibt sich eine Flugbahn
    this.rings.forEach((ring, i) => ring.lookAt(this.rings[(i + 1) % RING_COUNT].position));
  }

  // Hindernisse nach Kacheln sortieren, damit nicht jede Abfrage die ganze Stadt prüft
  buildIndex() {
    this.cells = new Map();
    const put = (kind, item, reach) => {
      for (let i = Math.floor((item.x - reach) / CELL); i <= Math.floor((item.x + reach) / CELL); i++) {
        for (let j = Math.floor((item.z - reach) / CELL); j <= Math.floor((item.z + reach) / CELL); j++) {
          const key = i * 1000 + j;
          if (!this.cells.has(key)) this.cells.set(key, { boxes: [], towers: [], crowns: [] });
          this.cells.get(key)[kind].push(item);
        }
      }
    };
    for (const b of this.boxes) put('boxes', b, Math.hypot(b.hx, b.hz) + 2);
    for (const t of this.towers) put('towers', t, t.radius + 2);
    for (const c of this.crowns) put('crowns', c, c.radius);
  }

  near(x, z) {
    return this.cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? NOTHING;
  }

  buildDrones() {
    const shell = new THREE.OctahedronGeometry(1.7);
    const halo = new THREE.TorusGeometry(2.6, 0.14, 6, 28).rotateX(Math.PI / 2);
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x3a2f4d, flatShading: true, emissive: 0x8a2f78, emissiveIntensity: 0.7 });
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xff7ad9 });
    for (let i = 0; i < DRONE_COUNT; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(shell, shellMat), new THREE.Mesh(halo, haloMat));
      const angle = (i / DRONE_COUNT) * Math.PI * 2 + 0.3;
      const radius = 95 + this.random() * 210;
      const drone = {
        group,
        home: new THREE.Vector3(Math.cos(angle) * radius * 2.2, 0, Math.sin(angle) * radius * 0.85),
        phase: this.random() * 10,
        respawn: 0,
      };
      // Höhe über dem höchsten Dach auf ihrer Kreisbahn
      for (let k = 0; k < 40; k++) {
        const a = k / 40 * Math.PI * 2;
        drone.home.y = Math.max(drone.home.y, this.floorAt(drone.home.x + Math.cos(a) * 14, drone.home.z + Math.sin(a) * 14) + 10);
      }
      this.scene.add(group);
      this.drones.push(drone);
    }
    this.moveDrones();

    this.sparkGeometry = new THREE.TetrahedronGeometry(0.45);
    this.sparkMaterial = new THREE.MeshBasicMaterial({ color: 0xffb3ec });
  }

  // ---------- Abfragen für die Figur ----------

  isWater(x, z) {
    return heightAt(x, z) < 0;
  }

  // Punkt im gedrehten Rahmen eines Quaders
  toBox(box, x, z) {
    const dx = x - box.x;
    const dz = z - box.z;
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    return { x: dx * c - dz * s, z: dx * s + dz * c, c, s };
  }

  insideBox(box, x, z) {
    const p = this.toBox(box, x, z);
    return Math.abs(p.x) < box.hx && Math.abs(p.z) < box.hz;
  }

  // Punkt in Koordinaten der Anzughalle, z zeigt von der Startbahn zur Regalwand
  toHall(x, z) {
    return this.toBox({ x: VAULT.x, z: VAULT.z, angle: TOWER.yaw }, x, z);
  }

  // Halbe Breite der Halle, die Wände stehen schräg
  hallWidth(y) {
    return THREE.MathUtils.lerp(VAULT.wide, VAULT.narrow, THREE.MathUtils.clamp((y - VAULT.floor) / (VAULT.ceiling - VAULT.floor), 0, 1)) - 0.4;
  }

  // Liegt der Punkt in der Anzughalle unter der Straße?
  inVault(x, y, z) {
    if (y > VAULT.ceiling + 1 || y < VAULT.floor - 2) return false;
    const p = this.toHall(x, z);
    return Math.abs(p.x) < VAULT.wide + 2 && p.z > VAULT.front - 1 && p.z < VAULT.back + 1;
  }

  // Unter Tage: Sonne aus, Kellerlicht an, Landschaft ausgeblendet
  setUnderground(on) {
    if (this.underground === on) return;
    this.underground = on;
    this.sun.intensity = on ? 0 : 2.6;
    this.fill.intensity = on ? 0.75 : 1.5;
    const { fog } = this.scene; // dunkler Dunst in der Halle
    fog.color.setHex(on ? 0x0d1119 : 0xf2b8a0);
    fog.near = on ? 18 : 260;
    fog.far = on ? 150 : 1250;
    for (const mesh of this.landscape) mesh.visible = !on;
    this.hall.group.visible = on;
    for (const bulb of this.hall.bulbs) bulb.intensity = on ? bulb.userData.power : 0;
  }

  // Liegt der Punkt in Gelände, Turm oder Gebäude?
  blocked(p) {
    if (this.inVault(p.x, p.y, p.z)) {
      const q = this.toHall(p.x, p.z);
      return p.y < VAULT.floor || p.y > VAULT.ceiling - 0.2 || Math.abs(q.x) > this.hallWidth(p.y) || q.z < VAULT.front || q.z > VAULT.back
        || this.near(p.x, p.z).boxes.some(b => p.y < b.top && p.y > b.bottom && this.insideBox(b, p.x, p.z));
    }
    const { boxes, towers } = this.near(p.x, p.z);
    return p.y < heightAt(p.x, p.z)
      || towers.some(t => insideRound(t, p))
      || boxes.some(b => p.y < b.top && p.y > b.bottom && this.insideBox(b, p.x, p.z));
  }

  // Höhe der Fläche unter der Figur, Dächer eingeschlossen
  floorAt(x, z, y = Infinity) {
    const h = heightAt(x, z);
    let floor = this.inVault(x, y, z) ? VAULT.floor : h < 0 ? WATER_HOVER : h;
    const { boxes, towers } = this.near(x, z);
    for (const t of towers) {
      if (y >= t.top - 1 && Math.hypot(x - t.x, z - t.z) < (t.tip ?? t.radius)) floor = Math.max(floor, t.top);
    }
    for (const b of boxes) {
      if (b.top > floor && y >= b.top - 1 && this.insideBox(b, x, z)) floor = b.top;
    }
    if (y !== Infinity) for (const b of this.cars) if (b.top > floor && y >= b.top - 1 && this.insideBox(b, x, z)) floor = b.top;
    return floor;
  }

  // Autos nahe der Figur
  get cars() { return this.underground ? NO_CARS : this.city?.traffic.boxes ?? NO_CARS; }

  // Schiebt die Figur aus Türmen heraus und hält sie im Spielfeld
  collide(position, velocity, bodyRadius) {
    const vault = this.inVault(position.x, position.y, position.z);
    if (vault) this.collideHall(position, velocity, bodyRadius);    const { boxes, towers } = this.near(position.x, position.z);
    for (const t of towers) {
      if (position.y >= t.top - 1 || position.y + 1.9 <= t.base) continue;
      const dx = position.x - t.x;
      const dz = position.z - t.z;
      const distance = Math.hypot(dx, dz) || 0.001;
      const min = Math.max(radiusAt(t, position.y), radiusAt(t, position.y + 1.9)) + bodyRadius;
      if (distance >= min) continue;
      const nx = dx / distance;
      const nz = dz / distance;
      position.x = t.x + nx * min;
      position.z = t.z + nz * min;
      const into = velocity.x * nx + velocity.z * nz;
      if (into < 0) {
        velocity.x -= nx * into;
        velocity.z -= nz * into;
      }
    }
    const { cars } = this;
    for (const b of cars.length ? [...boxes, ...cars] : boxes) {
      const head = position.y + 1.9;
      if (position.y >= b.top - 1 || head <= b.bottom) continue;
      const p = this.toBox(b, position.x, position.z);
      const overX = b.hx + bodyRadius - Math.abs(p.x);
      const overZ = b.hz + bodyRadius - Math.abs(p.z);
      if (overX <= 0 || overZ <= 0) continue;
      if (b.car && velocity.lengthSq() > 200 && velocity.x * (b.x - position.x) + velocity.z * (b.z - position.z) > 0) this.city.traffic.ram(b.car, position, velocity);
      // Von unten gegen die Decke: nach unten abweisen statt zur Seite
      if (head - b.bottom < 1.7 && velocity.y > 0) {
        position.y = b.bottom - 1.9;
        velocity.y = 0;
        continue;
      }
      let nx = overX < overZ ? Math.sign(p.x) || 1 : 0;
      let nz = nx ? 0 : Math.sign(p.z) || 1;
      const push = nx ? overX : overZ;
      [nx, nz] = [nx * p.c + nz * p.s, -nx * p.s + nz * p.c];
      position.x += nx * push;
      position.z += nz * push;
      const into = velocity.x * nx + velocity.z * nz;
      if (into < 0) {
        velocity.x -= nx * into;
        velocity.z -= nz * into;
      }
    }
    if (vault) return;
    position.x = THREE.MathUtils.clamp(position.x, -BOUNDS.x, BOUNDS.x);
    position.z = THREE.MathUtils.clamp(position.z, -BOUNDS.z, BOUNDS.z);
    if (position.y > this.ceiling) {
      position.y = this.ceiling;
      velocity.y = Math.min(velocity.y, 0);
    }
  }

  // Wände, Decke und Anzüge der Halle
  collideHall(position, velocity, bodyRadius) {
    const p = this.toHall(position.x, position.z);
    const side = this.hallWidth(position.y + 1.5) - bodyRadius;
    const x = THREE.MathUtils.clamp(p.x, -side, side);
    const z = THREE.MathUtils.clamp(p.z, VAULT.front + 0.8 + bodyRadius, VAULT.back - bodyRadius);
    // Verschiebung und Geschwindigkeit im gedrehten Rahmen der Halle
    const shift = (dx, dz) => {
      const nx = dx * p.c + dz * p.s;
      const nz = -dx * p.s + dz * p.c;
      position.x += nx;
      position.z += nz;
      const length = Math.hypot(nx, nz);
      const into = (velocity.x * nx + velocity.z * nz) / length;
      if (into < 0) {
        velocity.x -= nx / length * into;
        velocity.z -= nz / length * into;
      }
    };
    if (x !== p.x) shift(x - p.x, 0);
    if (z !== p.z) shift(0, z - p.z);
    for (const stand of this.hall.stands) {
      const dx = position.x - stand.position.x;
      const dz = position.z - stand.position.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const out = 0.6 + bodyRadius - d;
      if (out <= 0 || Math.abs(position.y - stand.position.y) > 2.2) continue;
      position.x += dx / d * out;
      position.z += dz / d * out;
    }
    if (position.y > VAULT.ceiling - 2.2) {
      position.y = VAULT.ceiling - 2.2;
      velocity.y = Math.min(velocity.y, 0);
    }
  }

  // Trifft ein Puls etwas? Liefert 'target', 'drone', 'car', 'solid' oder null
  hitTest(point, reach = 0, velocity = null, power = 1, damage = 1) {
    for (const foe of this.foes) {
      if (foe.hp > 0 && foe.group.position.distanceTo(point) < foe.radius + reach * 0.4) {
        foe.strike(damage);
        return 'target';
      }
    }
    for (const drone of this.drones) {
      if (drone.respawn <= 0 && drone.group.position.distanceTo(point) < DRONE_HIT_RADIUS + reach) {
        this.destroyDrone(drone);
        return 'drone';
      }
    }
    if (velocity && this.hitCar(point, velocity, power)) return 'car';
    return this.solid(point) ? 'solid' : null;
  }

  solid(point) {
    return (point.y < 0 && !this.underground) || this.blocked(point)
      || this.near(point.x, point.z).crowns.some(c => ((point.x - c.x) ** 2 + (point.z - c.z) ** 2) / c.radius ** 2 + ((point.y - c.y) / c.tall) ** 2 < 1);
  }

  hitCar(point, velocity, power) {
    return this.underground ? null : this.city.traffic.hit(point, velocity, power);
  }

  // Richtung, in die eine getroffene Fläche zeigt; point liegt knapp in ihr
  surfaceNormal(point) {
    const up = new THREE.Vector3(0, 1, 0);

    const { boxes, towers } = this.near(point.x, point.z);
    for (const b of boxes) {
      if (point.y >= b.top || point.y <= b.bottom || !this.insideBox(b, point.x, point.z)) continue;
      const p = this.toBox(b, point.x, point.z);
      const x = b.hx - Math.abs(p.x);
      const z = b.hz - Math.abs(p.z);
      if (b.top - point.y < Math.min(x, z)) return up;
      if (point.y - b.bottom < Math.min(x, z)) return up.negate();
      const nx = x < z ? Math.sign(p.x) : 0;
      const nz = nx ? 0 : Math.sign(p.z);
      return new THREE.Vector3(nx * p.c + nz * p.s, 0, -nx * p.s + nz * p.c);
    }
    for (const t of towers) {
      const d = Math.hypot(point.x - t.x, point.z - t.z);
      const radius = radiusAt(t, point.y);
      if (point.y < t.top && point.y > t.base && d < radius && t.top - point.y > radius - d) {
        const lean = t.foot === undefined ? 0 : (t.foot - t.tip) / (t.top - t.base); // schräge Wand
        return new THREE.Vector3((point.x - t.x) / (d || 1), lean, (point.z - t.z) / (d || 1)).normalize();
      }
    }
    for (const c of this.underground ? [] : this.near(point.x, point.z).crowns) {
      const out = new THREE.Vector3((point.x - c.x) / c.radius, (point.y - c.y) / c.tall, (point.z - c.z) / c.radius);
      if (out.lengthSq() < 1.1 && point.y > heightAt(point.x, point.z)) return out.normalize();
    }
    if (this.inVault(point.x, point.y, point.z) && point.y >= VAULT.floor) {
      if (point.y > VAULT.ceiling - 0.2) return up.negate();
      const q = this.toHall(point.x, point.z);
      const inward = q.z < VAULT.front ? [0, 1] : q.z > VAULT.back ? [0, -1] : [-Math.sign(q.x), 0];
      return new THREE.Vector3(inward[0], 0, inward[1]).applyAxisAngle(up, TOWER.yaw);
    }
    return up;
  }

  // ---------- Ringkurs ----------

  resetCourse() {
    this.nextRing = 0;
    this.lapTime = 0;
    this.lapRunning = false;
    this.paintRings();
  }

  get targetRing() {
    return this.rings[this.nextRing];
  }

  paintRings() {
    this.rings.forEach((ring, i) => {
      const active = i === this.nextRing;
      ring.material.color.set(active ? 0xd2ff4a : 0xffffff);
      ring.material.opacity = active ? 1 : i < this.nextRing ? 0.08 : 0.35;
      ring.scale.setScalar(1);
    });
  }

  checkRing(position) {
    if (position.distanceTo(this.targetRing.position) > RING_RADIUS * this.ringReach) return null;
    if (this.nextRing === 0) {
      this.lapRunning = true;
      this.lapTime = 0;
    }
    if (this.nextRing === RING_COUNT - 1) {
      const time = this.lapTime;
      this.resetCourse();
      return { type: 'lap', time };
    }
    this.nextRing++;
    this.paintRings();
    return { type: 'ring' };
  }

  // ---------- Drohnen ----------

  moveDrones() {
    for (const d of this.drones) {
      const a = this.time * 0.35 + d.phase;
      const x = d.home.x + Math.cos(a) * 14;
      const z = d.home.z + Math.sin(a) * 14;
      d.group.position.set(x, d.home.y + Math.sin(a * 2) * 3, z);
      d.group.rotation.y = a * 3;
    }
  }

  // Alles, was Zielerfassung und Fähigkeiten treffen können
  get targets() { return this.foes.length ? [...this.foes, ...this.drones] : this.drones; }

  destroyDrone(drone) {
    if (drone.strike) { drone.strike(2); return; }
    drone.respawn = DRONE_RESPAWN;
    drone.group.visible = false;
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(this.sparkGeometry, this.sparkMaterial);
      mesh.position.copy(drone.group.position);
      this.scene.add(mesh);
      const velocity = new THREE.Vector3().randomDirection().multiplyScalar(10 + Math.random() * 14);
      this.sparks.push({ mesh, velocity, life: 0.9 });
    }
  }

  // ---------- Pro Bild ----------

  // standing: Figur steht am Boden, auf Autodächern fährt sie dann mit
  update(dt, focus, standing = false) {
    this.time += dt;
    this.seaTime.value = this.time % 2000;
    if (this.underground) this.hall.update(this.time);
    else this.city.update(this.time, dt, focus, standing);
    if (this.lapRunning) this.lapTime += dt;
    this.targetRing.scale.setScalar(1 + Math.sin(this.time * 4) * 0.04);

    this.moveDrones();
    for (const d of this.drones) {
      if (d.respawn > 0 && (d.respawn -= dt) <= 0) d.group.visible = true;
    }

    this.sparks = this.sparks.filter(s => {
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        return false;
      }
      s.velocity.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.rotation.x += dt * 9;
      s.mesh.scale.setScalar(s.life / 0.9);
      return true;
    });

    // Himmel und Schattenbereich wandern mit der Figur
    this.sky.position.set(focus.x, 0, focus.z);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).add(this.sunOffset);
  }
}
