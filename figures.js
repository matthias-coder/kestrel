// figures.js – Menschen, Tiere, Fahrzeuge und Stände für die Einsätze. Alle Figuren blicken nach -z
import * as THREE from 'three';

const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const lit = color => new THREE.MeshBasicMaterial({ color });
const pick = list => list[Math.floor(Math.random() * list.length)];

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const pivot = (parent, x, y, z) => {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const ball = r => new THREE.SphereGeometry(r, 16, 12);
const can = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);

const SKINS = [0xf0c6a4, 0xd79f77, 0xa86f4b, 0x6f4630];
const HAIRS = [0x2a1d18, 0x5a3a22, 0x9a6b35, 0xb9b3ab, 0x7c2f1f];
const SHIRTS = [0x3f7fae, 0xb8493f, 0x4d9568, 0xd9a13c, 0x7a5aa6, 0xe4dfd4];

export function person({ shirt = pick(SHIRTS), pants = pick([0x2d3448, 0x4a4038, 0x5b6474]), crook = false, helmet = 0 } = {}) {
  const group = new THREE.Group();
  const skin = std(pick(SKINS));
  const cloth = std(crook ? 0x26262c : shirt);
  const trousers = std(crook ? 0x1c1c22 : pants);
  const body = pivot(group, 0, 0, 0);
  const legs = [-1, 1].map(s => {
    const leg = pivot(body, s * 0.105, 0.84, 0);
    add(leg, capsule(0.088, 0.56), trousers, 0, -0.38, 0);
    add(leg, box(0.13, 0.09, 0.27), std(0x1d1a1c), 0, -0.79, -0.05);
    return leg;
  });
  add(body, capsule(0.185, 0.36), cloth, 0, 1.13, 0).scale.z = 0.72;
  if (crook) for (const y of [0.98, 1.14, 1.3]) add(body, can(0.193, 0.193, 0.055), std(0xd8d4cc), 0, y, 0).scale.z = 0.74;
  const arms = [-1, 1].map(s => {
    const arm = pivot(body, s * 0.25, 1.36, 0);
    add(arm, capsule(0.062, 0.42), cloth, 0, -0.24, 0);
    add(arm, ball(0.07), skin, 0, -0.55, 0);
    return arm;
  });
  const head = pivot(body, 0, 1.64, 0);
  add(head, can(0.06, 0.07, 0.14), skin, 0, -0.13, 0);
  add(head, ball(0.145), skin).scale.y = 1.15;
  add(head, new THREE.SphereGeometry(0.158, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), std(helmet || (crook ? 0x1c1c22 : pick(HAIRS))), 0, 0.03, 0.02).rotation.x = 0.28;
  for (const s of [-1, 1]) add(head, ball(0.018), lit(0x17120f), s * 0.05, 0.02, -0.142);
  if (crook) add(head, new THREE.CylinderGeometry(0.153, 0.153, 0.07, 18, 1, true), std(0x0c0c10, { side: THREE.DoubleSide }), 0, 0.02, 0);

  const phase = Math.random() * 9;
  return {
    group, head,
    stand(t) {
      arms.forEach((a, i) => a.rotation.set(Math.sin(t * 1.6 + phase) * 0.06, 0, (i ? 1 : -1) * 0.1));
      legs.forEach(l => l.rotation.set(0, 0, 0));
      body.position.y = 0;
    },
    wave(t) {
      this.stand(t);
      arms[1].rotation.set(0, 0, 2.6 + Math.sin(t * 7 + phase) * 0.35);
    },
    cheer(t) {
      this.stand(t);
      arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (2.7 + Math.sin(t * 9) * 0.2); });
      body.position.y = Math.abs(Math.sin(t * 6)) * 0.16;
    },
    run(t) {
      legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 11 + i * Math.PI) * 0.85; });
      arms.forEach((a, i) => a.rotation.set(-Math.sin(t * 11 + i * Math.PI) * 0.8, 0, (i ? 1 : -1) * 0.12));
      body.position.y = 0;
    },
    aim() { arms[1].rotation.set(1.5, 0, 0); },
    // sitzt gefesselt am Boden
    sit() {
      legs.forEach((l, i) => l.rotation.set(1.45, 0, (i ? 1 : -1) * 0.16));
      arms.forEach((a, i) => a.rotation.set(0.75, 0, (i ? -1 : 1) * 0.35));
      body.position.y = -0.72;
      head.rotation.x = -0.35;
    },
    flail(t) {
      arms.forEach((a, i) => a.rotation.set(Math.sin(t * 13 + i * 2) * 0.7, 0, (i ? 1 : -1) * (2 + Math.sin(t * 10 + i) * 0.5)));
      legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 9 + i * Math.PI) * 0.6; });
      body.position.y = 0;
    },
  };
}

// Katze oder Hund
export function animal({ color = 0xd98b3f, chest = 0xf3e6d2, dog = false } = {}) {
  const group = new THREE.Group();
  const s = dog ? 1.6 : 1;
  group.scale.setScalar(s);
  const fur = std(color);
  const light = std(chest);
  add(group, capsule(0.1, 0.26), fur, 0, 0.27, 0).rotation.x = Math.PI / 2;
  add(group, ball(0.085), light, 0, 0.27, -0.15);
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => {
    const leg = pivot(group, x * 0.06, 0.23, z * 0.14);
    add(leg, capsule(0.026, 0.15), fur, 0, -0.1, 0);
    return leg;
  });
  const head = pivot(group, 0, 0.41, -0.24);
  add(head, ball(0.095), fur);
  add(head, ball(dog ? 0.055 : 0.04), light, 0, -0.025, -0.08).scale.z = dog ? 1.5 : 1;
  add(head, ball(0.017), std(0x2a1c1c), 0, -0.01, dog ? -0.155 : -0.12);
  for (const e of [-1, 1]) {
    add(head, ball(0.016), lit(dog ? 0x20130c : 0x8dff6a), e * 0.04, 0.025, -0.083);
    if (dog) add(head, capsule(0.026, 0.07), std(0x5d3a20), e * 0.092, -0.005, 0.01);
    else add(head, new THREE.ConeGeometry(0.036, 0.075, 4), fur, e * 0.053, 0.1, 0);
  }
  const tail = pivot(group, 0, 0.32, 0.21);
  add(tail, capsule(0.02, dog ? 0.13 : 0.24), fur, 0, dog ? 0.08 : 0.13, 0.02);
  add(group, new THREE.TorusGeometry(0.075, 0.013, 8, 20), lit(0xff5a4f), 0, 0.35, -0.18).rotation.x = 0.7;
  return {
    group,
    idle(t) {
      tail.rotation.set(0.35, 0, Math.sin(t * (dog ? 14 : 2.6)) * 0.6);
      head.rotation.y = Math.sin(t * 0.9) * 0.5;
      legs.forEach(l => { l.rotation.x = 0; });
    },
    run(t) {
      tail.rotation.set(0.8, 0, Math.sin(t * 16) * 0.4);
      legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 16 + (i < 2 ? 0 : 2.4) + (i % 2) * 0.5) * 0.9; });
    },
  };
}

export function parcel(kind) {
  const group = new THREE.Group();
  if (kind === 'pizza') {
    for (let i = 0; i < 3; i++) add(group, box(0.5, 0.085, 0.5), std(i % 2 ? 0xe9dcc0 : 0xdcc9a2), 0, i * 0.092, 0);
    add(group, new THREE.CircleGeometry(0.15, 24).rotateX(-Math.PI / 2), lit(0xd8402f), 0, 0.23, 0);
  } else if (kind === 'loot') {
    for (const [x, z] of [[-0.3, 0], [0.32, 0.12], [0, -0.3]]) {
      add(group, ball(0.27), std(0xb79b62), x, 0.24, z).scale.y = 0.9;
      add(group, can(0.05, 0.1, 0.16), std(0x9c824e), x, 0.53, z);
    }
  } else {
    add(group, box(0.46, 0.36, 0.24), std(0xf4f1ea), 0, 0.18, 0);
    add(group, box(0.2, 0.06, 0.06), std(0x3b3f4a), 0, 0.4, 0);
    for (const z of [-0.125, 0.125]) {
      add(group, box(0.2, 0.065, 0.01), lit(0x35c777), 0, 0.18, z);
      add(group, box(0.065, 0.2, 0.012), lit(0x35c777), 0, 0.18, z);
    }
  }
  return group;
}

// Stand, an dem man die Lieferung abholt
export function booth(kind, color) {
  const group = new THREE.Group();
  const wood = std(kind === 'pizza' ? 0x8b5a34 : 0xe7ebee);
  add(group, box(2.6, 0.95, 0.75), wood, 0, 0.475, 0);
  add(group, box(2.75, 0.07, 0.9), std(0x2b2f3c), 0, 0.98, 0);
  for (const s of [-1, 1]) add(group, box(0.09, 2.5, 0.09), std(0x2b2f3c), s * 1.25, 1.25, 0.7);
  for (let i = 0; i < 6; i++) add(group, box(0.46, 0.05, 1.75), std(i % 2 ? 0xf4efe4 : color), (i - 2.5) * 0.46, 2.45, 0.1).rotation.x = 0.2;
  const sign = pivot(group, 0, 3.15, 0.1);
  if (kind === 'pizza') {
    add(sign, can(0.55, 0.55, 0.1, 28).rotateX(Math.PI / 2), std(0xe0a94a));
    add(sign, can(0.46, 0.46, 0.13, 28).rotateX(Math.PI / 2), lit(0xffc94d));
    for (const [x, y] of [[-0.2, 0.12], [0.18, 0.2], [0.05, -0.2], [-0.24, -0.17], [0.27, -0.08]]) add(sign, can(0.075, 0.075, 0.16, 14).rotateX(Math.PI / 2), lit(0xd8402f), x, y, 0);
  } else {
    add(sign, box(1.05, 0.34, 0.16), lit(color));
    add(sign, box(0.34, 1.05, 0.17), lit(color));
  }
  const seller = person({ shirt: kind === 'pizza' ? 0xf4efe4 : 0x9fd8c0 });
  seller.group.position.z = 0.85;
  group.add(seller.group);
  const goods = parcel(kind);
  goods.position.set(0.55, 1.02, 0);
  group.add(goods);
  return { group, goods, update(t) { sign.rotation.y = Math.sin(t) * 0.5; seller.wave(t); } };
}

export function getaway() {
  const group = new THREE.Group();
  const paint = std(0x8e1f2b, { roughness: 0.35, metalness: 0.4 });
  const dark = std(0x14161d, { roughness: 0.3 });
  add(group, box(1.85, 0.55, 4.4), paint, 0, 0.62, 0);
  add(group, box(1.6, 0.5, 2.1), dark, 0, 1.12, 0.25);
  add(group, box(1.5, 0.06, 1.8), paint, 0, 1.39, 0.25);
  add(group, box(0.5, 0.45, 0.45), std(0xb79b62), 0.3, 1.6, 0.6);
  add(group, box(0.42, 0.4, 0.42), std(0xc7ad76), -0.3, 1.58, 0.2);
  const wheels = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => add(group, can(0.36, 0.36, 0.26, 18).rotateZ(Math.PI / 2), dark, x * 0.86, 0.36, z * 1.4));
  for (const s of [-1, 1]) {
    add(group, box(0.36, 0.14, 0.05), lit(0xfff2c8), s * 0.62, 0.68, -2.21);
    add(group, box(0.36, 0.14, 0.05), lit(0xff4030), s * 0.62, 0.68, 2.21);
  }
  return { group, roll(angle) { for (const w of wheels) w.rotation.x -= angle; } };
}

export function boat() {
  const group = new THREE.Group();
  const shape = new THREE.Shape([[-1.2, 2.6], [1.2, 2.6], [1.2, -1.2], [0, -3.4], [-1.2, -1.2]].map(([x, y]) => new THREE.Vector2(x, -y)));
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 0.95, bevelEnabled: false }).rotateX(-Math.PI / 2);
  add(group, hull, std(0xf2efe8), 0, -0.25, 0);
  add(group, hull.clone().scale(1.03, 0.22, 1.03), std(0xd2452f), 0, 0.3, 0);
  add(group, box(1.5, 1.05, 1.5), std(0xe5e0d6), 0, 1.2, 0.9);
  add(group, box(1.55, 0.4, 1.1), std(0x28425c), 0, 1.45, 0.75);
  add(group, box(1.8, 0.08, 1.8), std(0xd2452f), 0, 1.76, 0.9);
  const captain = person({ shirt: 0xe2762c });
  captain.group.position.set(0, 0.7, -0.6);
  group.add(captain.group);
  return { group, captain };
}

export function giantDrone() {
  const group = new THREE.Group();
  const shell = std(0x2c2a3a, { flatShading: true, metalness: 0.5, roughness: 0.4 });
  add(group, new THREE.IcosahedronGeometry(3.4, 0), shell).scale.y = 0.7;
  add(group, new THREE.OctahedronGeometry(2.4), std(0x4b3a5c, { flatShading: true }), 0, 1.6, 0).scale.y = 0.6;
  const eye = add(group, ball(1.15), lit(0xff4a3a), 0, -0.1, -2.6);
  const halo = add(group, new THREE.TorusGeometry(5.6, 0.22, 8, 48).rotateX(Math.PI / 2), lit(0xff6a4a));
  const rotors = [0, 1, 2, 3].map(i => {
    const angle = Math.PI / 4 + i * Math.PI / 2;
    const arm = add(group, box(0.45, 0.4, 6), shell, Math.sin(angle) * 4, 0.3, Math.cos(angle) * 4);
    arm.rotation.y = angle;
    const rotor = pivot(group, Math.sin(angle) * 6.8, 0.9, Math.cos(angle) * 6.8);
    add(rotor, can(0.5, 0.6, 0.7), shell);
    for (const turn of [0, Math.PI / 2]) add(rotor, box(4.2, 0.07, 0.35), std(0x8d8fa3), 0, 0.42, 0).rotation.y = turn;
    return rotor;
  });
  return {
    group,
    update(t, hurt) {
      rotors.forEach((r, i) => { r.rotation.y = t * 22 * (i % 2 ? 1 : -1); });
      halo.rotation.z = Math.sin(t * 2) * 0.12;
      eye.scale.setScalar(1 + Math.sin(t * 6) * 0.08 + hurt * 0.5);
    },
  };
}

export function flame() {
  const group = new THREE.Group();
  const tongues = [[0xff5a1f, 0.95, 2.7], [0xff9a2e, 0.62, 2.1], [0xffe27a, 0.34, 1.4]].map(([color, r, h]) => {
    const mesh = add(group, new THREE.ConeGeometry(r, h, 9).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    mesh.castShadow = false;
    return mesh;
  });
  const phase = Math.random() * 9;
  return { group, update(t, size) {
    group.visible = size > 0;
    group.scale.setScalar(Math.max(0.01, size));
    tongues.forEach((m, i) => {
      m.scale.set(1 + Math.sin(t * 9 + i * 2 + phase) * 0.14, 1 + Math.sin(t * 13 + i + phase) * 0.22, 1 + Math.cos(t * 8 + i + phase) * 0.14);
      m.rotation.z = Math.sin(t * 5 + i + phase) * 0.13;
    });
  } };
}

// Luftkissen der Feuerwehr
export function cushion() {
  const group = new THREE.Group();
  add(group, box(4.4, 1.1, 4.4), std(0xe5b63a), 0, 0.55, 0);
  add(group, box(4.5, 0.3, 4.5), std(0xc8382e), 0, 0.55, 0);
  return group;
}

// Gerissene Arbeitsbühne am Dachrand
export function gondola() {
  const group = new THREE.Group();
  add(group, box(2.6, 0.1, 0.9), std(0x9aa0ac), 0, 0, 0);
  for (const z of [-0.42, 0.42]) add(group, box(2.6, 0.06, 0.06), std(0xd9a13c), 0, 0.85, z);
  for (const s of [-1, 1]) add(group, box(0.06, 0.9, 0.9), std(0xd9a13c), s * 1.28, 0.42, 0);
  group.rotation.z = 0.55;
  return group;
}

export function shackle() {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 32).rotateX(Math.PI / 2), lit(0x7fe9ff));
  ring.position.y = 0.5;
  return ring;
}
