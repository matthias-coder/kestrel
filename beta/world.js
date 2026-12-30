// world.js – Gelände, Himmel, Kollision, Ringkurs und Drohnen; die Stadt selbst steht in city.js
import * as THREE from 'three';
import { insideSolid, outline } from './koerper.js';
import { ULT_CHARGE, finishGain } from './skills.js';
import { TOWER, VAULT, buildTower } from './tower.js';
import { buildHall } from './hall.js';
import { buildTunnel } from './launch.js';
import { Gras } from './bewuchs.js';
import { terrainMaterial, waterMaterial } from './surfaces.js';
import { BOUNDS, COURSE, buildCity, cityHeight, inland, landHeight } from './city.js';
import { VILLA, buildCoast, lawnAt } from './kueste.js';
import { buildVilla } from './villa.js';
import { buildCarrier } from './carrier.js';
import { HORIZON, Sky } from './sky.js';
import { Sonnenschatten, roughen } from './grafik.js';

const FILL = 0.8;  // Grundlicht, dazu kommt das Licht des Himmels aus der Umgebungskarte
const SHEEN = 0.36;
const RING_RADIUS = 7;
const RING_COUNT = COURSE.length;
const CELL = 40;
const NOTHING = { boxes: [], towers: [], crowns: [], solids: [] };
const NO_CARS = [];
const DRONE_COUNT = 10;
const DRONE_RESPAWN = 12;
export const WATER_HOVER = 1.6; // so hoch schwebt die Figur mindestens über Wasser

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
export const heightAt = landHeight;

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
    this.nights = []; // laufende Ewige Nächte, siehe schatten.js
    this.random = seededRandom(20);
    this.ceiling = 330;
    this.time = 0;
    this.ringReach = 1; // vom Ringmagneten vergrößert
    this.towers = []; // runde Hitboxen, mit foot und tip auch als Kegel
    this.crowns = []; // Laub: hält nur Pulse auf
    this.boxes = []; // gedrehte Quader mit Kollision
    this.solids = []; // Körper mit genauem Umriss, siehe koerper.js
    this.rings = [];
    this.drones = []; // Aussehen und Verhalten siehe squad.js
    this.scored = 0;  // Ladung für die Ult aus Treffern, main.js holt sie ab
    this.dealt = 0;   // Ladung für die Finisher aus angerichtetem Schaden, main.js holt sie ab
    this.fallen = []; // Arten der gerade zerstörten Drohnen, main.js zählt sie
    this.foes = []; // treffbare Ziele des laufenden Einsatzes, siehe missions.js
    this.booms = []; // Stellen, an denen gerade eine Drohne platzt; main.js zeichnet die Explosion

    this.buildSky();
    this.buildTerrain();
    this.buildRings();
    this.tower = buildTower(this);
    this.hall = buildHall(this);
    this.tunnel = buildTunnel(this);
    this.city = buildCity(this, [-6, 10, 25].map(d => ({ x: TOWER.x + d * Math.sin(TOWER.yaw), z: TOWER.z + d * Math.cos(TOWER.yaw), radius: 19 })));
    this.landscape.push(this.city.group);
    this.carrier = buildCarrier(this);
    this.coast = buildCoast(this);
    this.villa = buildVilla(this);
    this.buildIndex();
    this.buildMeadow();
    this.spawn = this.hall.spawns.runway; // main.js wählt je nach Lage den Platz am Terminal
    this.buildDrones();
    this.resetCourse();
  }

  // ---------- Aufbau ----------

  buildSky() {
    this.scene.background = new THREE.Color(HORIZON);
    this.scene.fog = new THREE.Fog(HORIZON, 260, 1250);
    this.sunOffset = new THREE.Vector3(80, 75, 5);
    this.sky = new Sky(this.scene, this.sunOffset);

    this.fill = new THREE.HemisphereLight(0xcfd6ff, 0x5a5048, FILL);
    this.scene.add(this.fill);
    this.sun = new THREE.DirectionalLight(0xffdfc0, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.shade = new Sonnenschatten(this.scene, this.sun, this.sunOffset);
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
      const h = cityHeight(x, z); // Malibu hat sein eigenes, feineres Netz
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
    water.renderOrder = -0.5; // vor allen anderen durchsichtigen Dingen, sonst übermalt es Kuppeln und Druckwellen
    this.scene.add(terrain, water);
    this.water = water;
    this.landscape = [terrain, water];
  }

  // Rasen rund um die Villa: Höhe und Umriss stehen in einem Bild mit einem Punkt alle zwei Meter
  buildMeadow() {
    const [SIDE, STEP] = [88, 2];
    const area = { x: VILLA.x - SIDE, z: VILLA.z - SIDE - 20, w: SIDE * STEP, d: SIDE * STEP };
    const [heights, kinds] = [new Float32Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE * 4)];
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const [x, z, k] = [area.x + (i + 0.5) * STEP, area.z + (j + 0.5) * STEP, j * SIDE + i];
      if (Math.hypot(x + 360, z + 545) > 90) continue; // so weit reicht der Rasen, siehe lawnAt
      heights[k] = heightAt(x, z);
      kinds[k * 4 + 1] = lawnAt(x, z, heights[k]) && this.floorAt(x, z) < heights[k] + 0.05 ? 255 : 0;
    }
    const [map, high] = [new THREE.DataTexture(kinds, SIDE, SIDE), new THREE.DataTexture(heights, SIDE, SIDE, THREE.RedFormat, THREE.FloatType)];
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = high.needsUpdate = true;
    this.meadow = new Gras(this.scene, { map, heights: high, area, tall: 0.26, here: eye => eye.y < 120 });
    this.meadow.floor = heightAt;
    this.landscape.push(this.meadow.mesh);
  }

  // Was die ebene Spiegelung weglässt: die Spiegel selbst, das Gelände darunter und das Gras
  get unmirrored() { return [this.water, this.city.overlay, this.city.gras.mesh, this.meadow.mesh]; }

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
    this.sort(this);
  }

  // Ruft make für jede Kachel auf, die das Hindernis berührt
  tiles(item, reach, make) {
    for (let i = Math.floor((item.x - reach) / CELL); i <= Math.floor((item.x + reach) / CELL); i++) {
      for (let j = Math.floor((item.z - reach) / CELL); j <= Math.floor((item.z + reach) / CELL); j++) make(i * 1000 + j);
    }
  }

  sort({ boxes = [], towers = [], solids = [], crowns = [] }) {
    const put = (kind, item, reach) => this.tiles(item, reach, key => {
      if (!this.cells.has(key)) this.cells.set(key, { boxes: [], towers: [], crowns: [], solids: [] });
      this.cells.get(key)[kind].push(item);
    });
    for (const b of boxes) put('boxes', b, Math.hypot(b.hx, b.hz) + 2);
    for (const t of towers) put('towers', t, t.radius + 2);
    for (const s of solids) put('solids', s, s.reach + 4);
    for (const c of crowns) put('crowns', c, c.radius);
  }

  // Hindernisse, die erst im Spiel dazukommen und wieder verschwinden: { towers, solids }
  place(hits) {
    for (const kind of Object.keys(hits)) this[kind].push(...hits[kind]);
    this.sort(hits);
  }

  remove(hits) {
    for (const kind of Object.keys(hits)) {
      const gone = new Set(hits[kind]);
      this[kind] = this[kind].filter(item => !gone.has(item));
      for (const cell of this.cells.values()) if (cell[kind].some(item => gone.has(item))) cell[kind] = cell[kind].filter(item => !gone.has(item));
    }
  }

  // Himmel spiegelt sich in Autolack, Scheiben und den Jets auf dem Träger
  reflect(texture) {
    for (const { material } of this.city.traffic.fleets) Object.assign(material, { envMap: texture, envMapIntensity: 0.8, needsUpdate: true });
    this.carrier.reflect(texture);
    this.scene.environment = texture; // auch Häuser, Straßen und Fels bekommen Licht und Spiegelung vom Himmel
    this.scene.environmentIntensity = this.underground ? 0 : SHEEN;
    roughen([...this.landscape, this.hall.group], new Set(this.city.traffic.fleets));
  }

  near(x, z) {
    return this.cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? NOTHING;
  }

  buildDrones() {
    for (let i = 0; i < DRONE_COUNT; i++) {
      const group = new THREE.Group();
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
  }

  // ---------- Abfragen für die Figur ----------

  isWater(x, z) {
    return heightAt(x, z) < 0;
  }

  // Nur Gelände und Wasser, ohne alles Gebaute
  groundAt(x, z) {
    const h = heightAt(x, z);
    return h < 0 ? WATER_HOVER : h;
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
    this.fill.intensity = on ? 0.75 : FILL;
    this.scene.environmentIntensity = on ? 0 : SHEEN;
    const { fog } = this.scene; // dunkler Dunst in der Halle
    fog.color.setHex(on ? 0x0d1119 : HORIZON);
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
    const { boxes, towers, solids } = this.near(p.x, p.z);
    return p.y < heightAt(p.x, p.z)
      || towers.some(t => insideRound(t, p))
      || solids.some(s => insideSolid(s, p))
      || boxes.some(b => p.y < b.top && p.y > b.bottom && this.insideBox(b, p.x, p.z));
  }

  // Höhe der Fläche unter der Figur, Dächer eingeschlossen
  floorAt(x, z, y = Infinity) {
    const h = heightAt(x, z);
    let floor = this.inVault(x, y, z) ? VAULT.floor : h < 0 ? WATER_HOVER : h;
    const { boxes, towers, solids } = this.near(x, z);
    for (const s of solids) if (s.top > floor && y >= s.top - 1 && outline(s, x, z, s.top)) floor = s.top;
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
  // tall = Höhe des Körpers: im Flug und in großen Anzügen reicht der Kopf höher
  collide(position, velocity, bodyRadius, tall = 1.9) {
    const vault = this.inVault(position.x, position.y, position.z);
    if (vault) this.collideHall(position, velocity, bodyRadius);    const { boxes, towers } = this.near(position.x, position.z);
    for (const t of towers) {
      if (position.y >= t.top - 1 || position.y + tall <= t.base) continue;
      const dx = position.x - t.x;
      const dz = position.z - t.z;
      const distance = Math.hypot(dx, dz) || 0.001;
      const min = Math.max(radiusAt(t, position.y), radiusAt(t, position.y + tall)) + bodyRadius;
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
    for (const s of this.near(position.x, position.z).solids) this.collideSolid(s, position, velocity, bodyRadius, tall);
    const { cars } = this;
    for (const b of cars.length ? [...boxes, ...cars] : boxes) {
      const head = position.y + tall;
      if (position.y >= b.top - 1 || head <= b.bottom) continue;
      const p = this.toBox(b, position.x, position.z);
      const overX = b.hx + bodyRadius - Math.abs(p.x);
      const overZ = b.hz + bodyRadius - Math.abs(p.z);
      if (overX <= 0 || overZ <= 0) continue;
      if (b.car && velocity.lengthSq() > 200 && velocity.x * (b.x - position.x) + velocity.z * (b.z - position.z) > 0) this.city.traffic.ram(b.car, position, velocity);
      // Von unten gegen die Decke: nach unten abweisen statt zur Seite
      if (head - b.bottom < (velocity.y > 0 ? tall - 0.2 : Math.min(tall - 0.2, overX, overZ))) {
        position.y = b.bottom - tall;
        velocity.y = Math.min(velocity.y, 0);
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
    position.z = THREE.MathUtils.clamp(position.z, BOUNDS.west, BOUNDS.z);
    if (position.y > this.ceiling) {
      position.y = this.ceiling;
      velocity.y = Math.min(velocity.y, 0);
    }
  }

  // Körper mit genauem Umriss: auf dem kürzesten Weg hinaus, zur Seite oder nach unten
  collideSolid(solid, position, velocity, bodyRadius, tall = 1.9) {
    const head = position.y + tall;
    if (position.y >= solid.top - 1 || head <= solid.bottom) return;
    const touch = y => outline(solid, position.x, position.z, THREE.MathUtils.clamp(y, solid.bottom, solid.top), bodyRadius);
    const [a, b] = [touch(position.y), touch(head)];
    const hit = !a || (b && b.d < a.d) ? b : a;
    if (!hit) return;
    const push = bodyRadius - hit.d;
    if (head - solid.bottom < (velocity.y > 0 ? tall - 0.2 : Math.min(tall - 0.2, push))) {
      position.y = solid.bottom - tall;
      velocity.y = Math.min(velocity.y, 0);
      return;
    }
    // Flache Unterseite, etwa am Kiel: ein Stück nach unten ist kürzer als weit zur Seite.
    // Ragt der Kopf oben heraus, steht man auf einer Kante und darf nicht hindurchgedrückt werden
    for (let k = 0.3; k < Math.min(push, 2) && head < solid.top; k += 0.3) {
      if (head - k > solid.bottom && (touch(head - k) || touch(position.y - k))) continue;
      position.y -= k;
      velocity.y = Math.min(velocity.y, 0);
      return;
    }
    position.x += hit.nx * push;
    position.z += hit.nz * push;
    const into = velocity.x * hit.nx + velocity.z * hit.nz;
    if (into < 0) {
      velocity.x -= hit.nx * into;
      velocity.z -= hit.nz * into;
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
      const out = (stand.wide ?? 0.6) + bodyRadius - d;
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
        this.hurt(foe, damage);
        return 'target';
      }
    }
    for (const drone of this.drones) {
      if (drone.respawn <= 0 && drone.group.position.distanceTo(point) < drone.radius + reach) {
        this.hurt(drone, damage);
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

    const { boxes, towers, solids } = this.near(point.x, point.z);
    for (const s of solids) {
      if (!insideSolid(s, point)) continue;
      const { d, nx, nz } = outline(s, point.x, point.z, point.y);
      if (s.top - point.y < -d) return up;
      if (point.y - s.bottom < -d) return up.negate();
      return new THREE.Vector3(nx, 0, nz);
    }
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
      ring.material.color.set(active ? 0x4fb4ff : 0xffffff);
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

  // Alles, was Zielerfassung und Fähigkeiten treffen können
  get targets() { return this.foes.length ? [...this.foes, ...this.drones] : this.drones; }

  // Schaden an Drohne oder Einsatzgegner. Rückgabe: true, wenn eine Drohne zerstört ist
  hurt(drone, damage) {
    if (drone.respawn > 0) return false;
    if (this.crush) damage = Infinity; // Konsole: treffer
    if (drone.strike) {
      const before = drone.hp;
      drone.strike(damage);
      this.dealt += finishGain(before - drone.hp, drone.hp <= 0);
      if (drone.hp < before) this.scored += drone.hp > 0 ? ULT_CHARGE.hit : ULT_CHARGE.kill;
      return false;
    }
    this.dealt += finishGain(Math.min(damage, drone.hp), damage >= drone.hp);
    drone.hp -= damage;
    this.scored += drone.hp > 0 ? ULT_CHARGE.hit : ULT_CHARGE.kill;
    if (drone.hp > 0) return false;
    this.fallen.push(drone.kind);
    drone.respawn = DRONE_RESPAWN;
    drone.group.visible = false;
    this.booms.push(drone.group.position.clone());
    return true;
  }

  // ---------- Pro Bild ----------

  // standing: Figur steht am Boden, auf Autodächern fährt sie dann mit
  update(dt, focus, standing = false) {
    this.time += dt;
    this.seaTime.value = this.time % 2000;
    if (this.underground) this.hall.update(this.time);
    else {
      this.city.update(this.time, dt, focus, standing);
      this.carrier.update(this.time);
      this.coast.update(this.time);
      this.villa.update(this.time);
    }
    if (this.lapRunning) this.lapTime += dt;
    this.targetRing.scale.setScalar(1 + Math.sin(this.time * 4) * 0.04);

    // Himmel und Schattenbereich wandern mit der Figur
    this.sky.mesh.position.copy(focus);
    if (!this.underground) this.shade.update(dt, focus);
  }
}
