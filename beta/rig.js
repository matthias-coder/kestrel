// rig.js – Anlegeplatz in der Halle: Terminalpult, Drehteller, vier Roboterarme und der Ablauf beim Anlegen
import * as THREE from 'three';
import { Boarding } from './einstieg.js';
import { SUITS } from './suits.js';
import { TOWER, VAULT } from './tower.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const SPOT = 8.2;        // hier steht der Pilot, Blick zur Startbahn
const DESK = 9.6;        // Pult dahinter, fährt zum Anlegen in den Boden
export const TABLE = 12.3; // Drehteller mit der Vorschau
const MOVE = 0.7;
const FETCH = 1.25;      // Kern fliegt vom Sockel zur Brust

// kit: Bauhilfen aus hall.js, alle Maße in Hallenkoordinaten
export function buildRig({ root, box, can, beam, add, block, toWorld, materials: { black, metal, frame, orange, ice, lamp }, screen }) {
  const at = (x, y, z) => { const [wx, wz] = toWorld(x, z); return new THREE.Vector3(wx, VAULT.floor + y, wz); };

  // Standplatz mit Fußmarken
  can(black, 1.12, 0.05, 0, 0.055, SPOT);
  add(new THREE.RingGeometry(1.0, 1.1, 48).rotateX(-Math.PI / 2), lamp, 0, 0.09, SPOT);
  for (const s of [-1, 1]) box(ice, 0.12, 0.02, 0.36, s * 0.17, 0.09, SPOT, s * -0.12);

  // Portal über dem Platz, trägt die oberen Arme und ihre Magazine
  for (const s of [-1, 1]) {
    beam(frame, [s * 3.5, 0, 10.2], [s * 3.1, 4.9, 10.2], 0.34, 0.5);
    box(black, 0.9, 0.3, 1, s * 3.5, 0.15, 10.2);
    beam(ice, [s * 3.32, 0.5, 9.96], [s * 2.98, 4.4, 9.96], 0.06, 0.05);
    block(s * 3.45, 10.2, 0.3, 0.35, -0.5, 4.9);
    box(black, 0.7, 0.9, 0.7, s * 2.5, 4.3, 9.9);
    box(lamp, 0.5, 0.05, 0.5, s * 2.5, 3.84, 9.9);
    box(orange, 0.72, 0.08, 0.72, s * 2.5, 4.6, 9.9);
    // Untere Magazine am Boden
    box(black, 0.8, 0.5, 0.9, s * 3, 0.25, 8.7);
    box(lamp, 0.6, 0.03, 0.7, s * 3, 0.51, 8.7);
    box(orange, 0.82, 0.07, 0.92, s * 3, 0.36, 8.7);
    block(s * 3, 8.7, 0.45, 0.5, -0.5, 0.55);
    can(black, 0.42, 0.4, s * 1.9, 0.2, 9.1);
    can(orange, 0.43, 0.06, s * 1.9, 0.3, 9.1);
    block(s * 1.9, 9.1, 0.35, 0.35, -0.5, 1);
    can(black, 0.3, 0.35, s * 1.4, 4.65, 9.9);
  }
  box(frame, 6.6, 0.5, 0.7, 0, 5, 10.2);
  box(ice, 5.6, 0.06, 0.1, 0, 4.73, 9.88);
  box(orange, 1.2, 0.52, 0.72, 0, 5, 10.2);

  // Drehteller mit Lichtkegel
  can(black, 1.25, 0.3, 0, 0.15, TABLE);
  can(metal, 1.12, 0.06, 0, 0.32, TABLE);
  add(new THREE.RingGeometry(0.98, 1.08, 48).rotateX(-Math.PI / 2), ice, 0, 0.36, TABLE);
  block(0, TABLE, 1.1, 1.1, -0.5, 0.35);
  const table = new THREE.Group();
  table.position.set(0, 0.35, TABLE);
  root.add(table);
  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const cone = add(new THREE.CylinderGeometry(1.35, 1.02, 2.7, 40, 1, true), glow, 0, 1.7, TABLE);
  const hoop = add(new THREE.TorusGeometry(1.1, 0.012, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), 0, 1, TABLE);
  cone.visible = hoop.visible = false;

  // Pult
  const desk = new THREE.Group();
  desk.position.set(0, 0, DESK);
  root.add(desk);
  add(new THREE.BoxGeometry(0.5, 0.9, 0.35), black, 0, 0.45, 0.05, desk);
  const top = add(new THREE.BoxGeometry(1.5, 0.08, 0.62), metal, 0, 0.98, 0, desk);
  top.rotation.x = -0.35;
  const face = add(new THREE.PlaneGeometry(1.36, 0.5).rotateX(-Math.PI / 2).rotateY(Math.PI), screen, 0, 0.045, 0, top);
  face.renderOrder = 1;
  add(new THREE.BoxGeometry(1.54, 0.03, 0.05), lamp, 0, 0, -0.32, top);
  block(0, DESK, 0.75, 0.35, -0.5, 1);

  // ---------- Arme: zwei Glieder, Handgelenk und drei Finger ----------
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.SphereGeometry(1, 18, 12);
  const stretch = (mesh, a, b) => {
    const way = new THREE.Vector3().subVectors(b, a);
    mesh.position.copy(a).addScaledVector(way, 0.5);
    mesh.scale.y = way.length();
    mesh.quaternion.setFromUnitVectors(UP, way.normalize());
  };
  const makeArm = (side, high) => {
    const group = new THREE.Group();
    root.add(group);
    const piece = (geometry, material, x, y, z) => {
      const mesh = add(geometry, material, 0, 0, 0, group);
      mesh.scale.set(x, y, z);
      return mesh;
    };
    const size = high ? 1.25 : 1;
    const parts = {
      upper: piece(cube, black, 0.2 * size, 1, 0.24 * size), stripe: piece(cube, orange, 0.21 * size, 1, 0.1 * size),
      lower: piece(cube, metal, 0.13 * size, 1, 0.16 * size), rod: piece(cube, frame, 0.05, 1, 0.05),
      shoulder: piece(ball, orange, 0.21 * size, 0.21 * size, 0.21 * size), elbow: piece(ball, orange, 0.16 * size, 0.16 * size, 0.16 * size),
      wrist: piece(ball, black, 0.1, 0.1, 0.1),
    };
    const hand = new THREE.Group();
    group.add(hand);
    add(new THREE.CylinderGeometry(0.09, 0.07, 0.12, 12), black, 0, 0.05, 0, hand);
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12), ice, 0, 0.12, 0, hand);
    const fingers = [0, 1, 2].map(i => {
      const hinge = new THREE.Group();
      hinge.rotation.y = i * Math.PI * 2 / 3;
      hand.add(hinge);
      const finger = new THREE.Group();
      finger.position.set(0.075, 0.09, 0);
      hinge.add(finger);
      add(new THREE.BoxGeometry(0.03, 0.16, 0.05), metal, 0.02, 0.07, 0, finger).rotation.z = -0.3;
      add(new THREE.BoxGeometry(0.025, 0.1, 0.045), orange, 0.03, 0.18, 0, finger).rotation.z = 0.35;
      return finger;
    });
    const base = high ? new THREE.Vector3(side * 1.4, 4.45, 9.9) : new THREE.Vector3(side * 1.9, 0.62, 9.1);
    const rest = high ? new THREE.Vector3(side * 2.1, 3.1, 9.3) : new THREE.Vector3(side * 2.4, 1.7, 9.2);
    return {
      side, high, parts, hand, fingers, base, rest, length: high ? 1.95 : 1.2, grip: 0,
      point: rest.clone(), last: rest.clone(), tray: high ? new THREE.Vector3(side * 2.5, 3.65, 9.7) : new THREE.Vector3(side * 3, 0.75, 8.7),
      out: (high ? new THREE.Vector3(side * 0.55, 0.65, 0.5) : new THREE.Vector3(side, 0.25, 0.35)).normalize(),
      bend: high ? new THREE.Vector3(side, 0.5, 0.9) : new THREE.Vector3(side * 0.5, 1, 0.4),
    };
  };
  const arms = [makeArm(-1, false), makeArm(1, false), makeArm(-1, true), makeArm(1, true)];

  const way = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  function poseArm(arm) {
    // Finger zeigen zum Teil, das Handgelenk sitzt ein Stück davor
    wrist.copy(arm.point).addScaledVector(arm.out, 0.22);
    way.subVectors(wrist, arm.base);
    const reach = clamp(way.length(), 0.3, arm.length * 1.995);
    way.normalize();
    wrist.copy(arm.base).addScaledVector(way, reach);
    pole.copy(arm.bend).addScaledVector(way, -arm.bend.dot(way)).normalize();
    elbow.copy(arm.base).addScaledVector(way, reach / 2).addScaledVector(pole, Math.sqrt(Math.max(0, arm.length ** 2 - (reach / 2) ** 2)));
    const { upper, stripe, lower, rod, shoulder, elbow: knee, wrist: ankle } = arm.parts;
    stretch(upper, arm.base, elbow);
    stretch(stripe, arm.base, elbow);
    stripe.scale.y *= 0.55;
    stretch(lower, elbow, wrist);
    stretch(rod, way.copy(arm.base).addScaledVector(pole, 0.2), elbow);
    rod.position.addScaledVector(pole, 0.06);
    shoulder.position.copy(arm.base);
    knee.position.copy(elbow);
    ankle.position.copy(wrist);
    arm.hand.position.copy(wrist);
    arm.hand.quaternion.setFromUnitVectors(UP, way.copy(arm.out).negate());
    for (const finger of arm.fingers) finger.rotation.z = lerp(-0.75, -0.1, arm.grip);
  }
  arms.forEach(poseArm);

  let sink = 0;
  const spin = { angle: 0 };
  const goal = new THREE.Vector3();
  return {
    arms, table, spin,
    spot: at(0, 0.08, SPOT), heading: TOWER.yaw,
    trays: Object.fromEntries(arms.map(arm => [(arm.high ? 'high' : 'low') + arm.side, at(...arm.tray.toArray())])),
    // Vorschaufigur auf den Drehteller stellen, null räumt ihn leer
    present(figure, color) {
      table.clear();
      cone.visible = hoop.visible = !!figure;
      if (!figure) return;
      const copy = figure.clone(true);
      copy.visible = true;
      copy.position.set(0, 0, 0);
      copy.rotation.y = 0;
      copy.scale.setScalar(Math.min(copy.scale.x, 1.2)); // auch ein Hulkbuster muss auf den Drehteller passen
      table.add(copy);
      glow.color.setHex(color);
      hoop.material.color.setHex(color);
    },
    // plan: laufende Teilegruppen aus player.suitUp
    update(dt, time, plan, lowered) {
      sink += clamp((lowered ? 1 : 0) - sink, -dt * 1.4, dt * 1.8);
      desk.position.y = -1.35 * smoothstep(sink, 0, 1);
      if (cone.visible) {
        table.rotation.y = spin.angle;
        hoop.position.y = 1.4 + Math.sin(time * 1.1) * 0.95;
      }
      for (const arm of arms) {
        const own = plan?.groups.filter(g => g.arm === (arm.high ? 'high' : 'low') + arm.side) ?? [];
        const busy = own.find(g => g.k > 0 && g.k < 1);
        let grip = 0;
        if (busy) {
          root.worldToLocal(busy.anchor.getWorldPosition(goal));
          arm.last.copy(goal);
          arm.point.lerp(goal, 1 - Math.exp(-(plan.reverse ? 22 : 40) * dt));
          grip = 1;
        } else {
          const next = plan && !plan.reverse ? own.find(g => g.k === 0) : null;
          if (next) goal.lerpVectors(arm.last, arm.tray, smoothstep(plan.clock, next.start - 0.42, next.start - 0.02));
          else goal.copy(arm.rest).addScaledVector(UP, Math.sin(time * 0.9 + arm.side + (arm.high ? 2 : 0)) * 0.05);
          if (!plan) arm.last.copy(arm.rest);
          arm.point.lerp(goal, 1 - Math.exp(-(next ? 16 : 4) * dt));
          if (next && next.start - plan.clock < 0.12) grip = 1;
        }
        arm.grip += (grip - arm.grip) * (1 - Math.exp(-18 * dt));
        poseArm(arm);
      }
    },
  };
}

// Ablauf: hinstellen, alten Anzug abnehmen, neuen anlegen – am Pult mit Armen, am Nano-Reaktor mit fliegendem Kern
export class Dresser {
  // apply(stand) setzt den gewählten Anzug, done() nach dem Ende
  constructor(rig, player, scene, sound, { apply, done, effects, shake, calm }) {
    Object.assign(this, { rig, player, scene, sound, apply, done, effects, shake, calm, boarding: null, active: false, stand: null, time: 0 });
    this.from = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.eyeTurn = new THREE.Quaternion();
  }

  // stand null: Anzug nur ablegen
  start(stand, camera, leaving = false) {
    const { player, rig } = this;
    if (stand && SUITS[stand.suit].huge) { // Hulkbuster: einsteigen statt anlegen
      Object.assign(this, { active: true, stand, atRig: false });
      this.boarding = new Boarding({ ...this, done: () => { this.active = false; this.boarding = null; this.done(); } }, stand, leaving, camera);
      return;
    }
    Object.assign(this, { active: true, stand, phase: 'move', time: 0, clock: 0, applied: false, atRig: !stand?.core });
    this.spot = this.atRig ? rig.spot : stand.spot;
    this.heading = this.atRig ? rig.heading : stand.heading;
    this.from.copy(player.position);
    this.turn = player.heading;
    this.spin = Math.atan2(Math.sin(this.heading - this.turn), Math.cos(this.heading - this.turn));
    this.eye.copy(camera.position);
    this.eyeTurn.copy(camera.quaternion);
    player.carried = true;
    player.maskOpen = false;
    player.charge = 0;
    player.velocity.set(0, 0, 0);
    this.sound.play('servo');
  }

  // Am Reaktor versinken die abgelegten Teile seitlich im Boden
  get trays() {
    if (this.atRig) return this.rig.trays;
    const beside = side => this.spot.clone().add(new THREE.Vector3(side * 1.1, -0.7, 0).applyAxisAngle(UP, this.heading));
    return { 'low-1': beside(-1), low1: beside(1), 'high-1': beside(-1), high1: beside(1) };
  }

  go(phase) {
    this.phase = phase;
    this.time = 0;
  }

  next() {
    const { player, stand } = this;
    if (this.phase === 'move' && player.suited) {
      this.go('off');
      if (player.portable) player.startNano(true);
      else player.stripSuit(this.trays);
    } else if (!stand) this.finish();
    else if (stand.core && this.phase !== 'fetch') {
      this.go('fetch');
      this.flyer = stand.figure.clone(true);
      this.flyer.visible = true;
      stand.figure.getWorldPosition(this.flyer.position);
      stand.figure.getWorldQuaternion(this.flyer.quaternion);
      this.flyFrom = this.flyer.position.clone();
      this.flyTurn = this.flyer.quaternion.clone();
      this.flySize = this.flyer.scale.x;
      this.scene.add(this.flyer);
      stand.figure.visible = false;
      this.sound.play('charge');
    } else {
      this.go('on');
      this.wear();
      if (player.portable) player.startNano(false);
      else player.startSuitUp(this.trays);
    }
  }

  wear() {
    this.flyer?.removeFromParent();
    this.flyer = null;
    this.applied = true;
    this.player.undress();
    this.apply(this.stand);
  }

  update(dt) {
    if (!this.active) return;
    if (this.boarding) { this.boarding.update(dt); return; }
    const { player } = this;
    this.time += dt;
    this.clock += dt;
    if (this.phase === 'move') {
      const k = smoothstep(this.time, 0, MOVE);
      player.position.lerpVectors(this.from, this.spot, k);
      player.heading = this.turn + this.spin * k;
      if (this.time >= MOVE) this.next();
    } else if (this.phase === 'fetch') {
      // Bogen vom Sockel über die Schulter nach vorn auf die Brust
      const k = smoothstep(this.time, 0, FETCH);
      const end = player.core.getWorldPosition(new THREE.Vector3());
      const lift = new THREE.Vector3(0.95, 1.5, -1.1).applyAxisAngle(UP, player.heading).add(end);
      const a = this.flyFrom.clone().lerp(lift, k);
      this.flyer.position.copy(a.lerp(lift.lerp(end, k), k));
      this.flyer.quaternion.slerpQuaternions(this.flyTurn, player.core.getWorldQuaternion(new THREE.Quaternion()), k);
      this.flyer.scale.setScalar(lerp(this.flySize, 1, k));
      if (this.time >= FETCH) { this.sound.play('clamp'); this.next(); }
    } else if (!player.suitUp) {
      if (this.phase === 'off') this.next();
      else this.finish();
    }
  }

  // Alles sofort abschließen
  skip() {
    if (!this.active) return;
    if (this.boarding) { this.boarding.skip(); return; }
    this.player.position.copy(this.spot);
    this.player.heading = this.heading;
    if (!this.stand) this.player.undress();
    else {
      if (!this.applied) this.wear();
      this.player.finishSuitUp();
    }
    this.finish();
  }

  finish() {
    this.active = false;
    this.player.carried = false;
    this.done();
  }

  // Zieht vom letzten Blickpunkt vor die Figur und umkreist sie langsam
  placeCamera(camera, pivot) {
    if (this.boarding) { this.boarding.placeCamera(camera, pivot); return; }
    const { player } = this;
    const k = clamp(this.clock / (this.atRig ? 9 : 6), 0, 1);
    const angle = this.heading + Math.PI + 0.75 - k * 1.35;
    const distance = ((this.atRig ? 4.7 : 4.1) - k * 1.7) * player.tall;
    pivot.copy(this.spot);
    pivot.y += (1.15 + k * 0.35) * player.tall;
    camera.position.set(pivot.x + Math.sin(angle) * distance, pivot.y + 0.45 - k * 0.2, pivot.z + Math.cos(angle) * distance);
    camera.lookAt(pivot);
    const ease = 1 - smoothstep(this.clock, 0, 1);
    if (ease > 0) {
      camera.position.lerp(this.eye, ease);
      camera.quaternion.slerp(this.eyeTurn, ease);
    }
    player.head.visible = true;
  }
}
