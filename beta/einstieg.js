// einstieg.js – in den Hulkbuster steigt man an seinem Platz neben der Startbahn: er erwacht, geht in die Knie und klappt auf,
// der Pilot springt hinein, die Türen schließen sich von unten nach oben, dann richtet er sich auf.
// Alles hängt nur von einer Uhr ab. Zum Aussteigen läuft sie rückwärts
import * as THREE from 'three';
import { SUITS } from './suits.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const STEAM = new THREE.Color(0xc4ccd4);
const END = 10.6;
const SHUT = 7.75;     // alle Türen zu
const BACK_RATE = 1.75; // so viel schneller geht es beim Aussteigen
const BACK_END = 1.6;
const MOUNT = 1.1;     // Anzug tritt vor dem Aussteigen auf seinen Sockel

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const phase = (t, a, b, c, d) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
// Tür schwingt auf, federt kurz nach, fällt zu und rastet ein
const swing = (t, a, b, c, d) => {
  if (t >= c) return 1 - clamp((t - c) / (d - c), 0, 1) ** 2.2;
  const k = clamp((t - a) / (b - a), 0, 1);
  return k <= 0 ? 0 : 1 - Math.cos(k * Math.PI * 1.5) * (1 - k) ** 1.6;
};

// Öffnen von a bis b, Schließen von c bis d
const DOORS = {
  visor: [2.35, 2.75, 7.35, 7.7],
  helmet: [2.6, 3.25, 6.75, 7.3],
  chest1: [2.75, 3.55, 6.15, 6.6],
  'chest-1': [2.85, 3.65, 6.4, 6.85],
  belly1: [3.0, 3.65, 5.85, 6.25],
  'belly-1': [3.08, 3.73, 5.95, 6.35],
  hip1: [3.15, 3.7, 5.6, 5.95],
  'hip-1': [3.2, 3.75, 5.66, 6.0],
  arm1: [2.95, 3.5, 5.95, 6.35],
  'arm-1': [3.02, 3.57, 6.05, 6.45],
  forearm1: [3.1, 3.6, 6.25, 6.6],
  'forearm-1': [3.16, 3.66, 6.33, 6.68],
  thigh1: [3.1, 3.65, 5.35, 5.72],
  'thigh-1': [3.16, 3.71, 5.42, 5.8],
  shin1: [3.2, 3.7, 5.12, 5.48],
  'shin-1': [3.26, 3.76, 5.2, 5.56],
};
const WIDE = { chest: 1.95, belly: 1.8, hip: 1.35, arm: 1.5, forearm: 1.3, thigh: 1.35, shin: 1.35 };

// Kamera: [von, bis, Ort anfangs, Ort am Ende, Blick anfangs, Blick am Ende]; [rechts, hoch, vor] vom Sockel aus
const SHOTS = [
  [0, 2.25, [1.5, 1.0, 6.6], [1.1, 0.75, 6.1], [0, 1.7, 0], [0, 2.5, 0]],
  [2.25, 3.75, [-3.4, 2.5, 3.2], [-2.3, 2.3, 4.5], [0, 2.3, 0], [0, 1.9, 0]],
  [3.75, 5.1, [3.7, 1.4, 4.4], [2.9, 2.2, 3.7], [0, 1.0, 2.0], [0, 2.0, 0.2]],
  [5.1, 6.8, [-1.9, 0.9, 3.9], [-0.9, 2.2, 3.7], [0, 1.1, 0], [0, 2.2, 0]],
  [6.8, SHUT, [1.0, 2.7, 2.3], [0.35, 2.75, 2.0], [0, 2.75, 0], [0, 2.7, 0]],
  [SHUT, END + 9, [-1.9, 0.25, 4.7], [-0.6, 0.5, 5.9], [0, 2.1, 0], [0, 2.2, 0]],
];

// Netz an Ebenen [Achse, Wert] sauber durchschneiden; name(...Seiten) ordnet die Stücke zu, Seite = liegt über dem Wert.
// Die Ecken wandern dabei in die Maße des Gelenks
function split(mesh, matrix, planes, name) {
  const geometry = mesh.geometry.clone().applyMatrix4(matrix);
  const keys = Object.keys(geometry.attributes);
  const sizes = keys.map(key => geometry.attributes[key].itemSize);
  const place = keys.indexOf('position');
  const count = (geometry.index ?? geometry.attributes.position).count;
  // Ecke = alle Werte hintereinander
  const read = i => {
    const from = geometry.index ? geometry.index.getX(i) : i;
    return keys.flatMap((key, k) => Array.from({ length: sizes[k] }, (_, n) => geometry.attributes[key].getComponent(from, n)));
  };
  const start = sizes.slice(0, place).reduce((sum, n) => sum + n, 0);
  let pieces = [{ sides: [], faces: [] }];
  for (let i = 0; i < count; i += 3) pieces[0].faces.push([read(i), read(i + 1), read(i + 2)]);
  for (const [axis, value] of planes) {
    const far = corner => corner[start + axis] - value;
    pieces = pieces.flatMap(({ sides, faces }) => [false, true].map(over => ({
      sides: [...sides, over],
      faces: faces.flatMap(face => {
        const kept = [];
        face.forEach((corner, i) => {
          const next = face[(i + 1) % face.length];
          const [here, there] = [far(corner), far(next)];
          if (over ? here >= 0 : here < 0) kept.push(corner);
          if (here >= 0 !== there >= 0) { const k = here / (here - there); kept.push(corner.map((v, n) => v + (next[n] - v) * k)); }
        });
        return kept.length > 2 ? [kept] : [];
      }),
    })));
  }
  geometry.dispose();
  const sorted = new Map();
  for (const { sides, faces } of pieces) if (faces.length) sorted.set(name(...sides), [...sorted.get(name(...sides)) ?? [], ...faces]);
  return [...sorted].map(([to, faces]) => {
    const corners = faces.flatMap(face => face.slice(2).flatMap((corner, i) => [face[0], face[i + 1], corner]));
    const cut = new THREE.BufferGeometry();
    let at = 0;
    keys.forEach((key, k) => {
      cut.setAttribute(key, new THREE.Float32BufferAttribute(corners.flatMap(corner => corner.slice(at, at + sizes[k])), sizes[k]));
      at += sizes[k];
    });
    return [to, new THREE.Mesh(cut, mesh.material)];
  });
}

// Zerlegt die Hülle eines Hulkbusters in Türen mit Scharnieren und baut die Kabine hinein
function hinge(body, glow) {
  const { figure, parts, bones } = body;
  figure.updateMatrixWorld(true);
  const doors = {};
  const made = [];
  const known = new Map(Object.entries(bones).flatMap(([name, list]) => [list].flat().map((bone, i) => [bone, [name, Array.isArray(list) ? i * 2 - 1 : 0]])));
  const door = (name, bone, x, y, z) => {
    if (!doors[name]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      bone.add(pivot);
      pivot.updateMatrixWorld(true);
      doors[name] = { pivot, name };
    }
    return doors[name].pivot;
  };
  const hang = (mesh, pivot) => { mesh.position.sub(pivot.position); mesh.castShadow = true; pivot.add(mesh); };
  const [matrix, box, middle] = [new THREE.Matrix4(), new THREE.Box3(), new THREE.Vector3()];
  for (const { mesh } of parts) {
    let bone = mesh.parent;
    while (bone && !known.has(bone)) bone = bone.parent;
    if (!bone) continue;
    const [name, s] = known.get(bone);
    if (name === 'ankle' || name === 'mask') continue; // Stiefel stehen fest, das Visier hat sein eigenes Scharnier
    matrix.copy(bone.matrixWorld).invert().multiply(mesh.matrixWorld);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
    box.getCenter(middle);
    if (name === 'head') { door('helmet', bone, 0, 0.02, 0.1).attach(mesh); continue; }
    let [planes, pick] = [[], null];
    if (name === 'waist' || name === 'body') {
      const level = name === 'body' ? 'hip' : middle.y > 0.3 ? 'chest' : 'belly';
      const high = middle.y;
      const both = box.min.x < 0.05 && box.max.x > -0.05 && box.max.x - box.min.x > 0.18; // reicht vorn über die Mitte
      const deep = box.max.z > 0.02;
      if (middle.z > 0.02 && !(both && box.min.z < -0.08)) continue; // Rücken
      if (deep && !both) continue; // Flanke
      const hangs = side => { door(level + side, bone, side * { chest: 0.34, belly: 0.25, hip: 0.22 }[level], high, -0.03); return level + side; };
      const small = !both && Math.abs(middle.x) < 0.05; // Reaktor und Schließen bleiben ganz
      if (deep) planes.push([2, -0.03]);
      if (!small) planes.push([0, 0]);
      pick = (...sides) => (deep && sides[0] ? 'fixed' : hangs(small || sides.at(-1) ? 1 : -1));
    } else {
      const zone = { shoulder: 'arm', elbow: 'forearm', hip: 'thigh', knee: 'shin' }[name];
      if (zone === 'forearm' && middle.y < -0.33) continue; // Faust
      const round = box.min.z < -0.05 && box.max.z > 0.05;
      if (!round && middle.z > -0.05) continue;
      door(zone + s, bone, s * { arm: 0.12, forearm: 0.13, thigh: 0.15, shin: 0.15 }[zone], middle.y, -0.01);
      if (round) planes.push([2, -0.01]);
      pick = behind => (round && behind ? 'fixed' : zone + s);
    }
    for (const [to, half] of split(mesh, matrix, planes, pick)) {
      made.push(half.geometry);
      if (to === 'fixed') { half.castShadow = true; bone.add(half); } else hang(half, doors[to].pivot);
    }
    mesh.removeFromParent();
  }

  // Kabine: dunkle Rückschale mit Lichtrippen und Polstern, nur bei offener Hülle zu sehen
  const pad = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.85, metalness: 0.2, side: THREE.DoubleSide });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d737c, roughness: 0.4, metalness: 0.8 });
  const light = new THREE.MeshBasicMaterial({ color: glow });
  const cabin = new THREE.Group();
  const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    cabin.add(mesh);
    made.push(geometry);
  };
  add(new THREE.CylinderGeometry(0.27, 0.19, 0.74, 28, 1, true, -Math.PI / 2, Math.PI).scale(1, 1, 0.72), pad, 0, 0.28, 0);
  for (let i = 0; i < 5; i++) {
    const r = 0.196 + i * 0.0165;
    add(new THREE.TorusGeometry(r, 0.0045, 6, 24, Math.PI).rotateX(Math.PI / 2).scale(1, 1, 0.72), i % 2 ? steel : light, 0, 0.0 + i * 0.14, 0);
  }
  for (const e of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.034, 0.3, 4, 12), pad, e * 0.075, 0.33, 0.145);
    add(new THREE.CapsuleGeometry(0.012, 0.13, 4, 10), steel, e * 0.2, 0.12, -0.02, 1.2);
    add(new THREE.SphereGeometry(0.012, 12, 8), light, e * 0.2, 0.15, -0.09);
  }
  add(new THREE.BoxGeometry(0.02, 0.5, 0.012), light, 0, 0.32, 0.17);
  bones.waist.add(cabin);

  // Türblätter sieht man auch von innen
  const seen = new Set();
  figure.traverse(o => { if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); o.material.side = THREE.DoubleSide; o.material.needsUpdate = true; } });
  return {
    list: Object.values(doors),
    set(name, k) {
      const { pivot } = doors[name] ?? {};
      if (!pivot) return;
      const side = Number(name.match(/-?1$/)?.[0]);
      if (name === 'helmet') { pivot.rotation.x = k * 1.25; pivot.position.y = 0.02 + k * 0.05; return; }
      const kind = name.replace(/-?1$/, '');
      pivot.rotation.y = -side * WIDE[kind] * k;
      pivot.userData.x ??= pivot.position.x;
      pivot.position.x = pivot.userData.x + side * 0.035 * Math.min(1, k * 4); // hebt erst ab, dann schwingt sie
    },
    cabin,
    light: k => light.color.set(glow).multiplyScalar(k),
    dispose() { for (const geometry of made) geometry.dispose(); for (const material of [pad, steel, light]) material.dispose(); },
  };
}

export class Boarding {
  // stand: Platz des Hulkbusters. apply(stand) setzt den Anzug, done() nach dem Ende. leaving = aussteigen statt einsteigen
  constructor({ player, scene, sound, effects, shake, calm, apply, done }, stand, leaving, camera) {
    Object.assign(this, { player, scene, sound, effects, shake, calm, apply, done, stand, leaving });
    this.base = stand.position;
    this.heading = stand.heading;
    this.ahead = new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, this.heading);
    this.right = new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, this.heading);
    this.eye = camera.position.clone();
    this.eyeTurn = camera.quaternion.clone();
    this.from = player.position.clone();
    this.turn = player.heading;
    this.clock = 0;
    this.pilotTall = leaving ? 1 : player.tall;
    this.p = new THREE.Vector3();
    this.q = new THREE.Vector3();
    player.carried = true;
    player.maskOpen = false;
    player.charge = 0;
    player.velocity.set(0, 0, 0);
    if (leaving) this.time = SHUT + 0.15;
    else { this.time = 0; this.prepare(); }
    sound.play('servo');
  }

  // Punkt vor dem Sockel: rechts, hoch, vor
  spot([x, y, z], out = this.p) { return out.copy(this.base).addScaledVector(this.right, x).addScaledVector(this.ahead, z).setY(this.base.y + y); }

  // Die Schaufigur gegen eine bewegliche Hülle tauschen
  prepare() {
    const { player, stand } = this;
    this.body = player.makeSentry(stand.suit);
    this.body.figure.position.copy(this.base);
    this.body.figure.rotation.set(0, this.heading, 0, 'YXZ');
    this.doors = hinge(this.body, SUITS[stand.suit].glow);
    this.scene.add(this.body.figure);
    stand.figure.visible = false;
    player.act = { pose: 'stand', lean: 0, bank: 0, thrust: 0, gait: 0 };
    this.pose(this.time);
  }

  // Alle Bewegungen des Kolosses zu einem Zeitpunkt
  pose(t) {
    const { body, doors, stand } = this;
    for (const [name, times] of Object.entries(DOORS)) if (name !== 'visor') doors.set(name, swing(t, ...times));
    const visor = swing(t, ...DOORS.visor);
    body.bones.mask.rotation.x = visor * 1.5;
    body.bones.mask.position.y = body.seat + clamp(visor * 2, 0, 1) * 0.034;
    body.bones.mask.scale.setScalar(1 + clamp(visor * 3, 0, 1) * 0.08);
    const open = t > DOORS.visor[0] && t < DOORS.visor[3];
    for (const mesh of body.inside) mesh.visible = !open;
    doors.cabin.visible = open;
    doors.light(0.25 + 0.75 * smoothstep(t, 3.1, 3.6) * (0.85 + 0.15 * Math.sin(t * 9)));

    // In die Knie, beim Aufprall des Piloten federt er nach, dann hoch und die Fäuste zusammen
    const down = phase(t, 1.7, 2.7, 8.0, 8.9);
    const dip = t > 4.82 ? Math.sin(Math.min(1, (t - 4.82) / 0.6) * Math.PI) * 0.09 * (1 - smoothstep(t, 5.2, 5.5)) : 0;
    const look = phase(t, 1.0, 1.5, 2.2, 2.6);          // sieht zum Piloten hinunter
    const arms = phase(t, 1.8, 2.7, 6.7, 7.5);          // Arme weg von den Türen
    const flex = phase(t, 8.35, 8.95, 9.55, 10.35);
    const slam = phase(t, 9.0, 9.18, 9.3, 9.75);
    const bend = down * 0.62 + dip;
    const breath = Math.sin(t * 2) * 0.008 * smoothstep(t, 0.9, 1.4);
    body.pose({
      waistX: -down * 0.05 - look * 0.1 - dip * 0.5 + flex * 0.05 - slam * 0.13 + breath,
      headX: -look * 0.38 + flex * 0.1 - slam * 0.05,
      arm: [0.02 + arms * 0.1 + flex * 0.42, 0.16 + arms * 0.5 + flex * (0.35 - slam * 0.35), 0.22 + arms * 0.25 + flex * 1.3, flex * (0.35 + slam * 0.92)],
      leg: [0.02 + bend, 0.07 + down * 0.05, -0.04 - bend * 1.85],
    });

    // Augen und Reaktor: Flackern beim Erwachen, voller Schein beim Hochfahren
    const flicker = t < 0.75 ? 0.04 : t < 1.35 ? (Math.sin(t * 61) > 0.1 ? 1 : 0.12) : 0.85;
    const power = t < SHUT ? flicker : t < SHUT + 0.35 ? (Math.sin(t * 70) > 0 ? 1.6 : 0.2) : 1 + 0.9 * Math.exp(-(t - SHUT - 0.35) * 2.5);
    body.shineAt(power);
    stand.light.material.color.setHex(SUITS[stand.suit].glow).multiplyScalar(0.35 + 0.65 * Math.min(1.4, power));
    stand.grip(smoothstep(t, 1.45, 2.15));
  }

  // Der Pilot: heranlaufen, Anlauf, Sprung mit halber Drehung in die Kabine
  pilot(t) {
    const { player, leaving } = this;
    const { act } = player;
    const front = this.spot([0, -0.55, 3.35], new THREE.Vector3());
    const edge = this.spot([0, 0, 1.75], new THREE.Vector3());
    const head = this.body.bones.head.getWorldPosition(new THREE.Vector3());
    // Kopf in den Helm; die Beine verschwinden in den Schenkeln
    const seat = head.addScaledVector(this.ahead, 0.04 - (player.suited ? 0.42 * smoothstep(t, 5.4, 5.9) : 0)).setY(head.y - lerp(1.68, 1.53, smoothstep(t, 5.5, 5.9)) * this.pilotTall);
    const face = this.heading + Math.PI; // Blick zum Koloss
    const walk = smoothstep(t, 0.05, 0.85);
    const hop = clamp((t - 4.2) / 0.62, 0, 1);
    act.gait = 0;
    act.lean = 0;
    act.pose = 'stand';
    if (t < 3.7) {
      if (leaving) player.position.copy(front);
      else {
        player.position.lerpVectors(this.from, front, walk);
        if (t > 0.05 && t < 0.8 && this.from.distanceTo(front) > 0.35) act.gait = clamp(this.from.distanceTo(front) / 0.8, 1, 5);
      }
      player.heading = leaving ? face - Math.PI * smoothstep(t, 2.1, 3.1) : this.turn + wrap(face - this.turn) * smoothstep(t, 0, 0.7); // nach dem Aussteigen dreht er sich noch einmal um
      return;
    }
    if (t < 4.2) { // zwei schnelle Schritte auf den Sockel
      const k = (t - 3.7) / 0.5;
      player.position.lerpVectors(front, edge, k);
      player.position.y += Math.sin(k * Math.PI) * 0.16;
      act.gait = 5;
      player.heading = leaving ? this.heading : face;
      return;
    }
    player.position.lerpVectors(edge, seat, hop);
    player.position.y += Math.sin(hop * Math.PI) * 0.62;
    player.heading = leaving ? this.heading : face + Math.PI * smoothstep(hop, 0.15, 0.95);
    act.pose = hop < 0.3 ? 'leap' : hop < 0.72 ? 'coil' : t < 5.55 ? 'pilot' : 'strapped';
    act.lean = Math.sin(hop * Math.PI) * (leaving ? 0.15 : -0.12);
    act.snap = hop < 1 ? 20 : 9;
  }

  steam(x, y, z, amount = 5) { this.effects.smoke(this.spot([x, y, z]), amount, { speed: 1.5, size: 0.4, life: 1.1, color: STEAM, alpha: 0.32, rise: 0.8 }); }
  click(x, y, z, hard = 0.12) { this.effects.clamp(this.spot([x, y, z])); this.sound.play('clamp'); this.shake(hard); }

  // Was zwischen zwei Zeitpunkten passiert, vorwärts wie rückwärts
  cues(a, b) {
    const { sound, effects } = this;
    const glow = SUITS[this.stand.suit].glow;
    const passed = at => (a < b ? at > a && at <= b : at <= a && at > b);
    const cue = (at, make) => { if (passed(at)) make(); };
    cue(0.75, () => sound.play('charge'));
    cue(1.35, () => sound.play('visor'));
    cue(1.45, () => { for (const e of [-1, 1]) { this.click(e * 1.3, 2.7, -0.9); this.steam(e * 1.1, 2.6, -0.6, 7); } });
    cue(1.75, () => sound.play('servo'));
    cue(2.65, () => { sound.play('land', 0.35); this.shake(0.25); for (const e of [-1, 1]) this.steam(e * 0.6, 0.2, 0.3, 6); });
    for (const [name, [from, , , to]] of Object.entries(DOORS)) {
      const side = Number(name.match(/-?1$/)?.[0] ?? 0);
      const [x, y] = { visor: [0, 2.8], helmet: [0, 2.7], chest: [0.35, 2.35], belly: [0.3, 1.85], hip: [0.3, 1.5], arm: [1.0, 2.1], forearm: [1.15, 1.5], thigh: [0.45, 1.2], shin: [0.45, 0.6] }[name.replace(/-?1$/, '')];
      cue(from, () => { if (side >= 0) sound.play(name === 'visor' ? 'mask' : 'servo'); if (/chest|belly|thigh/.test(name)) this.steam(side * x, y, 0.35, 5); });
      cue(to, () => { this.click(side * x, y, 0.5, /chest|helmet/.test(name) ? 0.24 : 0.1); if (/chest/.test(name)) this.steam(side * 0.7, y, 0.2, 5); });
    }
    cue(4.2, () => { if (!this.leaving) sound.play('dash'); });
    cue(4.84, () => { sound.play('land', 0.4); this.shake(0.3); this.steam(0, 1.0, 0.5, 6); });
    cue(SHUT + 0.02, () => sound.play('charge'));
    cue(SHUT + 0.35, () => {
      sound.play('visor');
      effects.flash(this.spot([0, 2.0, 1.2]), 60, glow, 0);
      effects.motes(this.spot([0, 2.1, 0.7]), new THREE.Color(glow), 26, { spread: 1.6, rise: 1.4, size: 0.1, life: 0.9 });
    });
    cue(8.05, () => { sound.play('servo'); for (const e of [-1, 1]) { this.steam(e * 0.8, 1.9, -0.4, 8); this.steam(e * 0.5, 0.3, 0.3, 6); } });
    cue(9.18, () => {
      const at = this.fists();
      effects.sparks(at, 46, 0xffc774, { speed: 7, size: 0.4, life: 0.6 });
      effects.flash(at, 45, 0xffb35c, 0);
      sound.play('crash', 0.5);
      this.shake(0.7);
    });
    cue(10.2, () => { sound.play('land', 0.3); this.shake(0.15); });
  }

  // Mitte zwischen den Fäusten
  fists() {
    const at = this.body.bones.elbow.map(bone => bone.localToWorld(new THREE.Vector3(0, -0.48, 0)));
    return at[0].add(at[1]).multiplyScalar(0.5);
  }

  update(dt) {
    const { player } = this;
    this.clock += dt;
    if (this.leaving && !this.body) { // erst auf den Sockel treten
      const k = smoothstep(this.clock, 0, MOUNT);
      player.position.lerpVectors(this.from, this.base, k);
      player.position.y += Math.sin(k * Math.PI) * 0.12;
      player.heading = this.turn + wrap(this.heading - this.turn) * k;
      player.stroll = k < 1 && this.from.distanceTo(this.base) > 0.4 ? this.base.clone().sub(this.from).setY(0).multiplyScalar(1 / MOUNT) : null;
      if (this.clock < MOUNT) return;
      player.stroll = null;
      player.undress();
      this.prepare();
      this.wake();
    }
    const before = this.time;
    this.time += this.leaving ? -dt * BACK_RATE : dt;
    const t = this.time;
    this.pose(t);
    this.body.figure.updateMatrixWorld(true);
    this.pilot(t);
    player.group.visible = t < (player.suited ? 6.8 : 7.45); // danach verdeckt ihn der Panzer
    this.cues(before, t);
    if (this.leaving ? t <= BACK_END : t >= END) this.finish();
  }

  // Haltung des Piloten sofort einnehmen statt hineinzufedern
  wake() {
    this.player.act.pose = 'strapped';
    this.player.settle('strapped');
  }

  // Ablauf sofort abschließen
  skip() { this.finish(); }

  finish() {
    const { player, stand, leaving } = this;
    this.active = false;
    player.act = null;
    player.stroll = null;
    player.carried = false;
    player.group.visible = true;
    player.velocity.set(0, 0, 0);
    this.doors?.dispose();
    this.body?.dispose();
    this.body = null;
    if (leaving) {
      player.undress();
      player.position.copy(this.spot([0, -0.55, 3.35]));
      player.heading = this.heading + Math.PI;
    } else {
      player.undress();
      this.apply(stand);
      player.position.copy(this.base);
      player.heading = this.heading;
      player.finishSuitUp();
    }
    player.settle('stand');
    this.done();
  }

  placeCamera(camera, pivot) {
    const t = this.time;
    let [from, to, a, b, c, d] = SHOTS.find(shot => t < shot[1]) ?? SHOTS.at(-1);
    if (this.leaving && !this.body) [from, to, a, b, c, d] = [0, 1, [-2.6, 1.6, 6], [-2.6, 1.6, 6], [0, 1.9, 0], [0, 1.9, 0]];
    if (this.calm()) [a, b, c, d] = [[-2.4, 1.9, 6], [-2.4, 1.9, 6], [0, 1.7, 0], [0, 1.7, 0]]; // ohne Schnitte und Fahrten
    if (to > END) to = END;
    const k = smoothstep(clamp((t - from) / (to - from), 0, 1), 0, 1);
    this.spot(a.map((n, i) => lerp(n, b[i], k)), camera.position);
    pivot.copy(this.spot(c.map((n, i) => lerp(n, d[i], k)), this.q));
    camera.lookAt(pivot);
    const ease = 1 - smoothstep(this.clock, 0, 0.9);
    if (ease > 0) {
      camera.position.lerp(this.eye, ease);
      camera.quaternion.slerp(this.eyeTurn, ease);
    }
    this.player.head.visible = true;
  }
}
