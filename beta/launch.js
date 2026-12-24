// launch.js – Startstrecke: spitzer Tunnel von der Anzughalle zur verborgenen Luke in der Turmfassade
// Der Tunnel liegt auf Hallenhöhe. Sobald die Luke aufgeht, wechselt er mitsamt Figur und Kamera
// auf die Höhe der Luke; im geschlossenen Tunnel ist davon nichts zu sehen.
import * as THREE from 'three';
import { HATCH, TOWER, VAULT } from './tower.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const TURN = 0.45;        // Zeit zum Ausrichten
const SPRINT = 13;        // Lauftempo vor dem Zünden
const THRUST = 29;
const TOP = 80;
const START = VAULT.distance + VAULT.pad;
const GATE = VAULT.distance + VAULT.front;
const IGNITE = START - GATE + 3; // Laufstrecke
const OPEN_AT = START - 66;      // Luke geht auf, wenn die Kamera sicher im Tunnel ist
const LENGTH = START - HATCH.front + 14; // danach fliegt die Figur frei
const SPLIT = HATCH.rear - 1;                // so tief reicht der Tunnel im Turm selbst
export const PROFILE = [[-3.2, 0], [3.2, 0], [4.5, 2.6], [0, 7.8], [-4.5, 2.6]];

const UP = new THREE.Vector3(0, 1, 0);

export function buildTunnel(world) {
  const group = new THREE.Group();
  group.position.set(TOWER.x, VAULT.floor, TOWER.z);
  group.rotation.y = TOWER.yaw;
  world.scene.add(group);
  const near = new THREE.Group();
  const far = new THREE.Group();
  group.add(near, far);

  // Wände: links kühl, rechts warm, nach vorn heller. Unbeleuchtet, damit es drinnen dunkel bleibt
  const shell = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const tints = [0x0d1018, 0x1c1512, 0x17100f, 0x0b0d1f, 0x0b1426].map(c => new THREE.Color(c));
  const END = HATCH.front + 0.1;
  for (const [parent, z0, z1] of [[near, END, SPLIT], [far, SPLIT, GATE]]) {
    const position = [];
    const color = [];
    const count = Math.ceil((z1 - z0) / 3);
    for (let i = 0; i < count; i++) {
      const [a, b] = [lerp(z0, z1, i / count), lerp(z0, z1, (i + 1) / count)];
      PROFILE.forEach((p, k) => {
        const q = PROFILE[(k + 1) % PROFILE.length];
        for (const [v, z] of [[p, a], [q, a], [q, b], [p, a], [q, b], [p, b]]) {
          position.push(...v, z);
          const c = tints[k].clone().multiplyScalar(1 + 1.6 * (1 - smoothstep(z, END, 40)));
          color.push(c.r, c.g, c.b);
        }
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    parent.add(new THREE.Mesh(geometry, shell));
  }

  // Alles Übrige aus Quadern, je Material und Abschnitt ein Netz
  const flat = color => new THREE.MeshBasicMaterial({ color });
  const rib = flat(0x222a3c);
  const ribWarm = flat(0x3a2c22);
  const cyan = flat(0x8fe4ff);
  const warm = flat(0xffcf94);
  const white = flat(0xf4f8ff);
  const blue = flat(0x3f6bff);
  const deckPlate = flat(0x1b2230);
  const rail = flat(0x4a566c);
  const lots = new Map();
  const beam = (material, from, to, w, d = w) => {
    const parent = Math.max(from[2], to[2]) <= SPLIT ? near : far;
    const key = `${material.id}/${parent.id}`;
    if (!lots.has(key)) lots.set(key, { material, parent, list: [] });
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const length = way.length();
    lots.get(key).list.push(new THREE.Matrix4().compose(
      a.addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()), new THREE.Vector3(w, length, d)
    ));
  };
  // Punkt auf Dachschräge (0 = Kante, 1 = First) oder Seitenwand (0 = Boden, 1 = Kante), leicht nach innen
  const roof = (side, t, z) => [side * lerp(4.38, 0, t), lerp(2.6, 7.62, t), z];
  const flank = (side, t, z) => [side * lerp(3.1, 4.38, t), lerp(0.04, 2.6, t), z];
  let n = 0;
  for (let z = END + 2.2; z < GATE - 1; z += 5, n++) {
    for (const side of [-1, 1]) {
      const frame = side < 0 ? rib : ribWarm;
      const light = side < 0 ? cyan : warm;
      beam(frame, roof(side, 0, z), roof(side, 1, z), 0.3, 0.9);
      beam(frame, flank(side, 0, z), flank(side, 1, z), 0.3, 0.9);
      // Kurze Lichtbalken auf den Schrägen, versetzt wie Pfeile zum Ausgang
      beam(light, roof(side, 0.5, z + 1.7), roof(side, 0.8, z + 1.7), 0.1, 0.34);
      beam(light, flank(side, 0.12, z + 2), flank(side, 0.86, z + 2), 0.08, 0.16);
      if (n % 2) beam(side < 0 ? blue : light, flank(side, 0.2, z + 2.9), flank(side, 0.7, z + 2.9), 0.05, 0.08);
      // Winkel aus Licht um die Seitenkante
      if (n % 2 === 0) {
        beam(light, roof(side, 0, z - 1.4), roof(side, 0.26, z - 1.1), 0.05, 0.08);
        beam(light, flank(side, 1, z - 1.4), flank(side, 0.62, z - 1.1), 0.05, 0.08);
      }
      // Technik an der Seitenwand
      for (let i = 0; i < 4; i++) {
        const [x, y] = flank(side, 0.24 + i * 0.13, z);
        beam(i % 2 ? rail : frame, [x - side * 0.06, y, z + 3.3 + (i % 3) * 0.3], [x - side * 0.06, y, z + 4.3], 0.16, 0.2);
      }
      const [dx, dy] = roof(side, 0.33, z);
      beam(white, [dx, dy, z - 1], [dx, dy, z - 0.93], 0.07);
      beam(white, [side * 2.75, 0.05, z + 1], [side * 2.75, 0.05, z + 1.16], 0.16, 0.03);
      beam(white, [side * 2.75, 0.05, z + 3.5], [side * 2.75, 0.05, z + 3.66], 0.16, 0.03);
    }
  }
  for (const [a, b] of [[END, SPLIT], [SPLIT + 0.01, GATE]]) {
    for (const side of [-1, 1]) {
      beam(rail, [side * 2.35, 0.1, a], [side * 2.35, 0.1, b], 0.16, 0.2);
      beam(rail, [side * 0.9, 0.06, a], [side * 0.9, 0.06, b], 0.1, 0.12);
      beam(deckPlate, [side * 1.6, 0.03, a], [side * 1.6, 0.03, b], 1.1, 0.05);
      beam(side < 0 ? cyan : warm, [side * 3.12, 0.07, a], [side * 3.12, 0.07, b], 0.05, 0.05);
    }
  }
  for (let z = END + 1; z < GATE - 1; z += 1.25) beam(z % 5 < 1.25 ? blue : rail, [-0.8, 0.04, z], [0.8, 0.04, z], 0.06, 0.12);

  // Innentüren der Luke
  const doorMaterial = flat(0x141b2a);
  const doors = [-1, 1].map(side => {
    const door = new THREE.Group();
    const shape = new THREE.Shape([[0, 0], [side * 4.5, 0], [side * 4.5, 7.9], [0, 7.9]].map(p => new THREE.Vector2(...p)));
    const panel = new THREE.Mesh(new THREE.ShapeGeometry(shape), doorMaterial);
    doorMaterial.side = THREE.DoubleSide;
    panel.position.z = HATCH.front + 0.16;
    door.add(panel);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 7.8, 0.06), side < 0 ? cyan : warm);
    edge.position.set(side * 0.08, 3.9, HATCH.front + 0.24);
    door.add(edge);
    group.add(door);
    return door;
  });
  // Dunkler Abschluss, wenn man von außen in die offene Luke zurückblickt
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), flat(0x0a0d15));
  cap.position.set(0, 4, SPLIT - 0.05);
  cap.rotation.y = Math.PI;
  cap.material.side = THREE.DoubleSide;
  cap.visible = false;
  group.add(cap);

  const cube = new THREE.BoxGeometry(1, 1, 1);
  for (const { material, parent, list } of lots.values()) {
    const mesh = new THREE.InstancedMesh(cube, material, list.length);
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    parent.add(mesh);
  }
  group.visible = false;
  const setDoors = open => {
    doors.forEach((door, i) => { door.position.x = (i ? 1 : -1) * open * 4.6; door.visible = open < 1; });
    shell.color.setScalar(1 + open * 1.6); // Tageslicht fällt herein
  };
  // high: auf Höhe der Luke, sonst an der Halle
  const lift = high => { group.position.y = high ? HATCH.bottom + 0.1 : VAULT.floor; };
  const showFar = on => { far.visible = on; cap.visible = !on; };
  return { group, setDoors, lift, showFar };
}

export class Launch {
  constructor(tower, tunnel, player, world, sound) {
    Object.assign(this, { tower, tunnel, player, world, sound });
    this.way = new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, TOWER.yaw);
    this.reset();
  }

  reset() {
    Object.assign(this, { active: false, high: false, time: 0, s: 0, speed: 0, rise: 0, open: 0, hold: 0 });
    this.player.ride = null;
    this.tower.plug.visible = true;
    this.tunnel.lift(false);
    this.tunnel.showFar(true);
    this.setOpen();
  }

  setOpen() {
    const k = smoothstep(this.open, 0, 1);
    this.tower.setHatch(k);
    this.tunnel.setDoors(k);
  }

  // Punkt auf der Strecke, y über dem Tunnelboden
  spot(s, y, out = new THREE.Vector3()) {
    out.set(0, 0, START - s).applyAxisAngle(UP, TOWER.yaw);
    return out.set(out.x + TOWER.x, this.tunnel.group.position.y + y, out.z + TOWER.z);
  }

  // Steht die Figur auf der Startplatte?
  get ready() {
    const { player, world } = this;
    if (this.active || !player.suited || player.suitUp || player.flying || player.carried) return false;
    const { x, y, z } = player.position;
    if (!world.inVault(x, y, z)) return false;
    const p = world.toHall(x, z);
    return Math.abs(p.x) < 2.2 && Math.abs(p.z - VAULT.pad) < 2.6;
  }

  start() {
    this.reset();
    const { player } = this;
    this.active = true;
    this.gone = false;
    this.from = player.position.clone();
    this.turn = player.heading;
    this.spin = Math.atan2(Math.sin(TOWER.yaw - this.turn), Math.cos(TOWER.yaw - this.turn));
    player.carried = true;
    player.charge = player.landTime = player.heroTime = 0;
    player.maskOpen = false;
    this.tower.plug.visible = false; // Rückwand des Turms, durch die der Tunnel führt
    this.sound.play('clamp');
  }

  // Ein Mitspieler startet: Luke auch hier öffnen, wenn sie gerade niemand sonst braucht
  showFor() {
    if (this.active || this.world.underground || this.player.carried) return;
    this.high = true;
    this.hold = 2.4;
    this.tunnel.lift(true);
    this.tunnel.showFar(false);
  }

  // Rückgabe: 'open', wenn sich die Luke öffnet, 'out' beim Verlassen des Turms, sonst null
  update(dt) {
    let event = null;
    if (this.active) event = this.run(dt);
    else if (this.open === 0 && this.hold === 0 && this.high) this.reset();
    if (!this.visible) return event;
    this.hold = Math.max(0, this.hold - dt);
    this.open = clamp(this.open + (this.hold > 0 ? dt : -dt) / 0.55, 0, 1);
    this.setOpen();
    return event;
  }

  run(dt) {
    const { player } = this;
    let event = null;
    this.time += dt;
    if (this.time < TURN) {
      const k = smoothstep(this.time, 0, TURN);
      player.position.lerpVectors(this.from, this.spot(0, 0), k);
      player.heading = this.turn + this.spin * k;
      return null;
    }
    // Erst Sprint, dann Zündung
    if (this.s < IGNITE) this.speed = Math.min(SPRINT, this.speed + 12 * dt);
    else {
      if (!this.gone) {
        this.gone = true;
        player.flying = true;
        player.launchTime = 0.25;
        player.emit('launch');
      }
      this.speed = Math.min(TOP, this.speed + THRUST * dt);
      this.rise = Math.min(1, this.rise + dt / 0.7);
    }
    this.s = Math.min(LENGTH, this.s + this.speed * dt);
    if (!this.high && this.s >= OPEN_AT) {
      this.high = true;
      this.hold = 4.2;
      this.tunnel.lift(true);
      this.sound.play('lift');
      event = 'open';
    }
    this.spot(this.s, 2 * smoothstep(this.rise, 0, 1), player.position);
    player.heading = TOWER.yaw;
    player.ride = { velocity: this.way.clone().multiplyScalar(this.speed), pitch: 0 };
    if (this.s >= LENGTH) {
      this.active = false;
      player.carried = false;
      player.velocity.copy(player.ride.velocity);
      player.ride = null;
      player.supersonic = true;
      player.emit('sonic');
      this.tower.plug.visible = true;
      this.tunnel.showFar(false);
      event = 'out';
    }
    return event;
  }

  get visible() { return this.active || this.open > 0 || this.hold > 0; }

  // Kamera läuft dicht hinter der Figur, Blick auf das Tunnelende
  placeCamera(camera, pivot) {
    const back = lerp(3.5, 4, smoothstep(this.speed, SPRINT, 60));
    this.spot(this.s - back, 2.3 + this.rise * 1.3, camera.position);
    this.spot(this.s + 20, 2.7 + this.rise * 0.7, pivot);
    camera.lookAt(pivot);
  }
}
