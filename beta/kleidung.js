// kleidung.js – baut die Person ohne Anzug an die Gelenke der Figur: Körper, Gesicht, Haare, Kleidung, Accessoires.
// Blick nach -z. Jedes Teil gehört zu einer Anzugzone und verschwindet, sobald diese Zone geschlossen ist
import * as THREE from 'three';
import { merge } from './dronemodels.js';
import { handParts } from './anatomie.js';

const { PI } = Math;
const FRONT = PI; // Lathe-Winkel, der nach vorn zeigt

// Halbmesser und Höhen in Brust-, Hüft- und Gliedkoordinaten
const BODIES = {
  mann: {
    shoulder: 0.222, hip: 0.095, limb: 1.1, leg: 1.06, head: 1.07,
    torso: [[0.15, -0.06], [0.148, 0.08], [0.17, 0.22], [0.202, 0.36], [0.212, 0.45], [0.186, 0.525], [0.118, 0.575], [0.074, 0.605], [0.056, 0.65]],
    pelvis: [[0.04, -0.19], [0.135, -0.145], [0.174, -0.07], [0.165, 0.03], [0.152, 0.12]],
  },
  frau: {
    shoulder: 0.184, hip: 0.093, limb: 0.88, leg: 1.02, head: 1.03,
    torso: [[0.156, -0.06], [0.126, 0.09], [0.138, 0.2], [0.164, 0.33], [0.172, 0.44], [0.148, 0.52], [0.094, 0.57], [0.06, 0.6], [0.046, 0.65]],
    pelvis: [[0.04, -0.19], [0.135, -0.145], [0.188, -0.075], [0.17, 0.03], [0.134, 0.12]],
  },
};
const bell = (v, middle, width) => Math.exp(-(((v - middle) / width) ** 2));
// Muskeln und Rundungen: Verschiebung nach vorn (negativ) oder hinten je nach Höhe, für Haut und jede Stoffschicht gleich
const FLESH = {
  chest: (x, y, front, woman) => (woman
    ? (front ? -0.04 * bell(y, 0.365, 0.07) * bell(Math.abs(x), 0.075, 0.062) : 0.012 * bell(y, 0.46, 0.1))
    : (front ? -0.02 * bell(y, 0.42, 0.075) * bell(Math.abs(x), 0.085, 0.075) + 0.006 * bell(y, 0.12, 0.1) : 0.018 * bell(y, 0.45, 0.11) * bell(Math.abs(x), 0.09, 0.08))),
  seat: (x, y, front, woman) => (front ? 0 : (woman ? 0.034 : 0.026) * bell(y, -0.075, 0.062) * bell(Math.abs(x), 0.08, 0.075)),
  upperArm: (x, y, front) => (front ? -0.009 * bell(y, -0.19, 0.08) : 0.007 * bell(y, -0.15, 0.09)),
  lowerArm: (x, y, front) => (front ? -0.005 : 0.004) * bell(y, -0.09, 0.07),
  thigh: (x, y, front) => (front ? -0.013 * bell(y, -0.2, 0.13) : 0.008 * bell(y, -0.16, 0.12)),
  calf: (x, y, front) => (front ? 0.008 * bell(y, -0.17, 0.1) : 0.021 * bell(y, -0.15, 0.085)),
};
const DEPTH = 0.66;
const DROP = 0.035; // ohne Helm sitzt der Kopf tiefer zwischen den Schultern

// Feine Stoffstruktur für das Relief
let weave = null;
function fabric() {
  if (weave) return weave;
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
    const v = 120 + ((x + y) % 8 < 4 ? 45 : 0) + Math.random() * 40;
    ctx.fillStyle = `rgb(${v} ${v} ${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  weave = new THREE.CanvasTexture(canvas);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(7, 5);
  return weave;
}

const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export function dressCharacter(player, look, ZONE) {
  const body = BODIES[look.figur];
  const woman = look.figur === 'frau';
  const lots = new Map(); // Gelenk -> Zone -> Material -> Formen
  const groups = [];
  const made = [];

  // ---------- Stoffe ----------
  const cloth = (color, roughness = 0.88, bump = 0.6) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, bumpMap: bump ? fabric() : null, bumpScale: bump, side: THREE.DoubleSide });
    made.push(material);
    return material;
  };
  const skin = cloth(look.haut, 0.6, 0);
  const lips = cloth(shade(look.haut, 1).lerp(new THREE.Color(woman ? 0xb0383f : 0x8c4a42), woman ? 0.6 : 0.35), 0.45, 0);
  const hair = cloth(look.haarfarbe, 0.62, 0.8);
  const shaved = cloth(new THREE.Color(look.haut).lerp(new THREE.Color(look.haarfarbe), 0.4), 0.8, 0);
  const leather = look.oberteil === 'leder';
  const upper = cloth(look.oberfarbe, leather ? 0.38 : 0.88, leather ? 0.15 : 0.6);
  const upperDark = cloth(shade(look.oberfarbe, 0.62), leather ? 0.45 : 0.9);
  const under = cloth(look.akzent);
  const trousers = cloth(look.hosenfarbe, look.hose === 'stoff' ? 0.75 : 0.95, look.hose === 'jeans' ? 1.2 : 0.5);
  const trousersDark = cloth(shade(look.hosenfarbe, 0.6), 0.95);
  const shoe = cloth(look.schuhfarbe, look.schuhe === 'stiefel' ? 0.5 : 0.75, 0.3);
  const extra = cloth(look.zubehoer);
  const extraDark = cloth(shade(look.zubehoer, 0.55));
  const black = cloth(0x17181d, 0.55, 0);
  const white = cloth(0xf2f0ea, 0.6, 0);
  const steel = cloth(0xb9bfc8, 0.3, 0);
  steel.metalness = 0.8;
  const gold = cloth(0xd8a94a, 0.3, 0);
  gold.metalness = 0.75;

  const k = body.head;
  // ---------- Bauen ----------
  const spin = new THREE.Euler();
  const add = (joint, zone, material, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(spin.set(rx, ry, rz)).setPosition(x, y, z));
    if (!lots.has(joint)) lots.set(joint, new Map());
    const zones = lots.get(joint);
    if (!zones.has(zone)) zones.set(zone, new Map());
    const parts = zones.get(zone);
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(geometry);
  };
  const egg = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 22, 16).scale(sx, sy, sz);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tube = (a, b, h, sides = 18) => new THREE.CylinderGeometry(a, b, h, sides);
  const hoop = (r, t, arc = PI * 2) => new THREE.TorusGeometry(r, t, 10, 36, arc);
  const pill = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 10);
  // Hülle um ein Profil [Halbmesser, Höhe]: grow = Stoffdicke, low bis high = Ausschnitt, half = halber Winkel um vorn
  const wrap = (profile, { grow = 0, low = -9, high = 9, half = PI, middle = FRONT, depth = 1, edge = null, flesh = null } = {}) => {
    const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48);
    const from = Math.max(low, curve[0].y);
    const to = Math.min(high, curve.at(-1).y);
    const points = Array.from({ length: 25 }, (_, i) => {
      const y = from + (to - from) * i / 24;
      const k = Math.max(1, curve.findIndex(p => p.y >= y - 1e-6));
      const [a, b] = [curve[k - 1], curve[k]];
      const radius = a.x + (b.x - a.x) * Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y || 1)));
      return new THREE.Vector2(radius + grow * Math.min(1, radius / 0.03), y); // Kuppen bleiben geschlossen
    });
    const shape = g => {
      if (!flesh) return g;
      const { position: p } = g.attributes;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + FLESH[flesh](p.getX(i), p.getY(i), p.getZ(i) < 0, woman) * Math.min(1, Math.abs(p.getZ(i)) / 0.025));
      g.computeVertexNormals();
      return g;
    };
    if (!edge) return shape(new THREE.LatheGeometry(points, half >= PI ? 32 : Math.max(4, Math.round(half * 14)), middle - half, half * 2).scale(1, 1, depth));
    // edge(t) liefert die beiden Randwinkel um vorn, t läuft von unten nach oben
    const g = new THREE.LatheGeometry(points, 12, 0, 1);
    const { position: p } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const { x: r, y } = points[i % points.length];
      const [a, b] = edge((y - from) / (to - from || 1));
      const angle = FRONT + a + (b - a) * Math.floor(i / points.length) / 12;
      p.setXYZ(i, r * Math.sin(angle), y, r * Math.cos(angle));
    }
    g.computeVertexNormals();
    return shape(g.scale(1, 1, depth));
  };
  const flat = (points, thick, bevel = 0.004) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -thick / 2);
  const rounded = (w, h, d, r) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.absarc(w / 2 - r, -h / 2 + r, r, -PI / 2, 0);
    shape.absarc(w / 2 - r, h / 2 - r, r, 0, PI / 2);
    shape.absarc(-w / 2 + r, h / 2 - r, r, PI / 2, PI);
    shape.absarc(-w / 2 + r, -h / 2 + r, r, PI, PI * 1.5);
    const b = Math.min(d * 0.35, 0.02);
    return new THREE.ExtrudeGeometry(shape, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -d / 2 + b);
  };

  const { waist, head, face, arms, legs, body: hips } = player;
  const { chest, hip, helmet, arm, forearm, thigh, shin } = ZONE;

  // ---------- Oberkörper ----------
  const { torso, pelvis } = body;
  const kind = look.oberteil;
  const jacket = ['bomber', 'leder', 'sakko'].includes(kind);
  const grow = { shirt: 0.01, top: 0.006, hoodie: 0.026, bomber: 0.03, leder: 0.024, sakko: 0.022 }[kind];
  const on = (material, options) => add(waist, chest, material, wrap(torso, { depth: DEPTH, flesh: 'chest', ...options }));
  on(skin, { low: kind === 'top' ? 0.36 : 0.5 });
  add(head, chest, skin, tube((woman ? 0.047 : 0.056), (woman ? 0.054 : 0.068), 0.17), 0, 0.02, 0.008);
  for (const s of [-1, 1]) add(waist, chest, kind === 'top' ? skin : upper, egg(1, 0.15 * (woman ? 0.84 : 1), 0.05 * (woman ? 0.9 : 1) + grow * 0.5, 0.074 * (woman ? 0.88 : 1) + grow * 0.7), s * body.shoulder * 0.52, 0.524 - (woman ? 0.004 : 0), 0.004, 0, 0, -s * 0.24);
  const collar = { shirt: 0.6, top: 0.5, hoodie: 0.6, bomber: 0.61, leder: 0.61, sakko: 0.61 }[kind];
  on(upper, { grow, high: collar, low: kind === 'sakko' ? -0.06 : -0.045 });
  const front = grow * DEPTH + 0.004;
  if (kind === 'shirt') {
    add(waist, chest, upperDark, hoop(0.078 * (woman ? 0.85 : 1), 0.008).scale(1, 0.75, 1), 0, 0.602, -0.004, PI / 2 - 0.2);
    on(under, { grow: grow + 0.002, low: 0.33, high: 0.4 }); // Brustringel
  }
  if (kind === 'top') for (const s of [-1, 1]) add(waist, chest, upper, hoop(0.092, 0.014, PI).scale(1, 1.1, 1), s * body.shoulder * 0.5, 0.485, 0, 0, PI / 2);
  if (kind === 'hoodie') {
    add(waist, chest, upper, hoop(0.088, 0.034).scale(1.05, 0.95, 1), 0, 0.6, 0.012, PI / 2 + 0.25);
    add(waist, chest, upper, egg(1, 0.115, 0.1, 0.062), 0, 0.53, 0.125, -0.35);
    add(waist, chest, upperDark, egg(1, 0.07, 0.03, 0.045), 0, 0.6, 0.115, -0.35);
    on(upperDark, { grow: grow + 0.006, low: 0.03, high: 0.17, half: 0.72 }); // Bauchtasche
    on(under, { grow: grow + 0.009, low: 0.158, high: 0.17, half: 0.72 });
    for (const s of [-1, 1]) add(waist, chest, under, pill(0.0055, 0.12), s * 0.035, 0.475, -0.153 - front * 0.6, 0.12);
  }
  if (jacket) {
    // Offene Vorderseite: darunter liegt das Hemd, an den Kanten Reißverschluss oder Revers
    const opening = kind === 'sakko' ? 0.42 : 0.3;
    const suit = kind === 'sakko';
    const wide = t => (suit ? opening * t ** 0.8 : opening * (0.55 + 0.45 * t)); // Sakko schließt sich nach unten zum V
    on(suit ? white : under, { grow: grow + 0.003, low: suit ? 0.17 : -0.04, high: 0.61, edge: t => [-wide(t), wide(t)] });
    for (const s of [-1, 1]) {
      on(suit ? upperDark : steel, { grow: grow + 0.007, low: suit ? 0.17 : -0.04, high: suit ? 0.6 : 0.585, edge: t => [s * wide(t), s * (wide(t) + (suit ? 0.03 + 0.3 * Math.sin(Math.min(1, t * 1.15) * 2.4) : 0.035))] });
    }
    if (kind === 'sakko') {
      on(under, { grow: grow + 0.011, low: 0.17, high: 0.565, half: 0.085 }); // Krawatte
      add(waist, chest, under, egg(0.02, 1, 0.85, 0.7), 0, 0.565, -0.09 - front);
      on(upper, { grow: grow + 0.005, low: -0.06, high: 0.19, half: 0.35 });
      for (const y of [0.05, 0.13]) add(waist, chest, black, egg(0.009, 1, 1, 0.5), 0.012, y, -(0.158 + grow) * DEPTH - 0.008);
      add(waist, chest, white, box(0.05, 0.016, 0.006), -0.098, 0.42, -(0.172 + grow) * DEPTH - 0.003, 0, 0.42);
    } else {
      add(waist, chest, kind === 'leder' ? upperDark : under, hoop(0.08, 0.021).scale(1.05, 0.95, 1.25), 0, 0.605, 0.006, PI / 2 + 0.2);
      for (const s of [-1, 1]) on(upperDark, { grow: grow + 0.004, low: 0.1, high: 0.125, half: 0.2, middle: FRONT + s * 0.85 });
    }
    if (kind === 'leder') for (const s of [-1, 1]) on(upperDark, { grow: grow + 0.008, low: 0.4, high: 0.585, edge: t => [s * (wide(0.75) + 0.02), s * (wide(0.75) + 0.05 + 0.33 * t)] });
    if (kind === 'bomber') add(waist, chest, extra, egg(1, 0.03, 0.03, 0.004), 0.1, 0.42, -(0.178 + grow) * DEPTH - 0.004, 0, -0.42);
  }
  if (['hoodie', 'bomber', 'leder'].includes(kind)) on(kind === 'bomber' ? under : upperDark, { grow: grow + 0.004, low: -0.06, high: -0.012 }); // Bund

  // ---------- Arme und Hände ----------
  const sleeve = { shirt: 0.17, top: 0 }[kind] ?? 0.34;
  const gloves = look.hand === 'handschuhe';
  const g = body.limb;
  const upperArm = [[0.044 * g, -0.365], [0.047 * g, -0.27], [0.053 * g, -0.17], [0.063 * g, -0.07], [0.062 * g, -0.02], [0.054 * g, 0.012], [0.036 * g, 0.033], [0, 0.043]];
  const lowerArm = [[0.027 * g, -0.31], [0.031 * g, -0.25], [0.043 * g, -0.14], [0.049 * g, -0.07], [0.036 * g, 0.012]];
  arms.forEach(({ shoulder, elbow }, i) => {
    const s = i ? 1 : -1;
    const loose = sleeve ? Math.max(0.012, grow * 0.8) : 0;
    if (sleeve < 0.34) add(shoulder, arm, skin, wrap(upperArm, { flesh: 'upperArm', high: sleeve ? 0.03 - sleeve : 9 }));
    if (sleeve) add(shoulder, arm, upper, wrap(upperArm, { flesh: 'upperArm', grow: loose, low: -sleeve }));
    if (kind === 'shirt') add(shoulder, arm, upperDark, hoop(0.055 * g + loose, 0.005), 0, -sleeve, 0, PI / 2);
    if (kind === 'bomber') add(shoulder, arm, extra, wrap(upperArm, { flesh: 'upperArm', grow: loose + 0.004, low: -0.17, high: -0.15 }));
    const long = sleeve >= 0.34;
    add(elbow, forearm, long ? upper : skin, egg(0.044 * g + (long ? loose : 0)));
    add(elbow, forearm, skin, wrap(lowerArm, { flesh: 'lowerArm' }));
    if (long) {
      add(elbow, forearm, upper, wrap(lowerArm, { flesh: 'lowerArm', grow: loose, low: -0.265 }));
      if (kind === 'sakko') add(elbow, forearm, white, wrap(lowerArm, { flesh: 'lowerArm', grow: loose * 0.5, low: -0.285, high: -0.26 }));
      else add(elbow, forearm, kind === 'bomber' ? under : upperDark, wrap(lowerArm, { flesh: 'lowerArm', grow: loose * 0.55, low: -0.292, high: -0.255 }));
    }
    const hand = gloves ? extra : skin;
    const h = woman ? 0.88 : 1;
    if (gloves) add(elbow, forearm, extraDark, hoop(0.031 * g, 0.011), 0, -0.3, 0, PI / 2);
    for (const piece of handParts(s, h).skin) add(elbow, forearm, hand, piece, 0, 0.014);
    if (look.hand === 'uhr' && i === 0) {
      const r = (long ? 0.031 * g + loose * 0.6 : 0.03 * g) + 0.003;
      add(elbow, forearm, black, hoop(r, 0.008).scale(1, 1, 1.6), 0, -0.262, 0, PI / 2);
      add(elbow, forearm, steel, tube(0.021, 0.021, 0.011, 24), s * (r + 0.008), -0.262, 0, 0, 0, PI / 2);
      add(elbow, forearm, extra, tube(0.0165, 0.0165, 0.003, 24), s * (r + 0.0145), -0.262, 0, 0, 0, PI / 2);
    }
  });

  // ---------- Hose und Schuhe ----------
  const t = body.leg;
  const baggy = { jeans: 0.008, cargo: 0.022, jogger: 0.018, stoff: 0.012, shorts: 0.024 }[look.hose];
  const upperLeg = [[0.06 * t, -0.47], [0.066 * t, -0.35], [0.084 * t, -0.2], [0.093 * t, -0.08], [0.085 * t, 0.03]];
  const lowerLeg = [[0.036 * t, -0.48], [0.041 * t, -0.38], [0.058 * t, -0.2], [0.059 * t, -0.11], [0.048 * t, 0.012]];
  add(hips, hip, trousers, wrap(pelvis, { flesh: 'seat', grow: baggy * 0.6, depth: 0.7 }));
  add(hips, hip, look.hose === 'jogger' ? extraDark : black, wrap(pelvis, { flesh: 'seat', grow: baggy * 0.6 + 0.004, low: 0.07, high: 0.1, depth: 0.7 }));
  if (look.hose !== 'jogger') add(hips, hip, steel, box(0.042, 0.032, 0.01), 0, 0.085, -(woman ? 0.146 : 0.16) * 0.7 - 0.014);
  legs.forEach(({ hip: joint, knee, ankle }, i) => {
    const s = i ? 1 : -1;
    const short = look.hose === 'shorts';
    add(joint, thigh, trousers, egg(0.088 * t + baggy));
    if (short) add(joint, thigh, skin, wrap(upperLeg, { flesh: 'thigh' }));
    add(joint, thigh, trousers, wrap(upperLeg, { flesh: 'thigh', grow: baggy, low: short ? -0.36 : -9 }));
    if (look.hose === 'jogger') add(joint, thigh, extra, wrap(upperLeg, { flesh: 'thigh', grow: baggy + 0.003, half: 0.13, middle: s * PI / 2 }));
    if (look.hose === 'cargo') {
      add(joint, thigh, trousersDark, rounded(0.11, 0.13, 0.03, 0.015), s * (0.078 * t + baggy + 0.008), -0.29, 0, 0, s * PI / 2);
      add(joint, thigh, trousersDark, rounded(0.115, 0.035, 0.036, 0.01), s * (0.078 * t + baggy + 0.01), -0.236, 0, 0, s * PI / 2);
    }
    if (look.hose === 'jeans') add(joint, thigh, trousersDark, wrap(upperLeg, { flesh: 'thigh', grow: baggy + 0.002, half: 0.035, middle: s * PI / 2 }));
    add(knee, shin, short ? skin : trousers, egg(0.056 * t + (short ? 0 : baggy)));
    if (short) {
      add(knee, shin, skin, wrap(lowerLeg, { flesh: 'calf' }));
      add(knee, shin, white, wrap(lowerLeg, { flesh: 'calf', grow: 0.005, high: -0.37 })); // Socken
    } else {
      const cuff = look.hose === 'jogger';
      add(knee, shin, trousers, wrap(lowerLeg, { flesh: 'calf', grow: cuff ? baggy : baggy + 0.008, low: -0.45 }));
      if (look.hose === 'jeans') add(knee, shin, trousersDark, wrap(lowerLeg, { flesh: 'calf', grow: baggy + 0.012, low: -0.455, high: -0.42 })); // umgeschlagen
      if (cuff) add(knee, shin, trousersDark, wrap(lowerLeg, { flesh: 'calf', grow: 0.008, low: -0.465, high: -0.43 }));
      add(knee, shin, black, wrap(lowerLeg, { flesh: 'calf', grow: 0.003, high: -0.42 }));
    }
    // Fuß: Sohle, Schaft, Kappe. Der Boden liegt 0.1 unter dem Knöchel
    const w = woman ? 0.9 : 1;
    const boots = look.schuhe === 'stiefel';
    const sole = [[-0.036, 0.075], [0.036, 0.075], [0.042, 0.02], [0.038, -0.03], [0.05, -0.105], [0.04, -0.17], [0, -0.196], [-0.04, -0.17], [-0.05, -0.105], [-0.038, -0.03], [-0.042, 0.02]]
      .map(([x, z]) => [x * w, -z]);
    const outline = new THREE.Shape(new THREE.SplineCurve([...sole, sole[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40));
    const slab = (from, to, size) => new THREE.ExtrudeGeometry(outline, { depth: to - from - 0.008, bevelEnabled: true, bevelSize: size, bevelThickness: 0.004, bevelSegments: 2 }).rotateX(-PI / 2).translate(0, from + 0.004, 0);
    add(ankle, shin, boots ? black : white, slab(-0.1, boots ? -0.066 : -0.072, 0.006));
    if (!boots) add(ankle, shin, extra, slab(-0.078, -0.073, 0.0075));
    add(ankle, shin, shoe, egg(1, 0.046 * w, 0.042, 0.105), 0, -0.058, -0.085);
    add(ankle, shin, shoe, egg(1, 0.043 * w, 0.056, 0.072), 0, -0.042, 0.018);
    add(ankle, shin, shoe, egg(1, 0.036 * w, 0.034, 0.075), 0, -0.02, -0.045, 0.5);
    for (let k = 0; k < 4; k++) add(ankle, shin, boots ? black : white, pill(0.0035, 0.034 * w), 0, 0.004 - k * 0.013, -0.052 - k * 0.022, 0, 0, PI / 2);
    if (boots) {
      add(ankle, shin, shoe, wrap([[0.05 * w, -0.05], [0.055 * w, 0.02], [0.062 * w, 0.12]]));
      add(ankle, shin, black, hoop(0.061 * w, 0.008), 0, 0.12, 0, PI / 2);
    } else {
      add(ankle, shin, shoe, wrap([[0.044 * w, -0.05], [0.044 * w, 0], [0.047 * w, 0.02]]));
      for (const e of [-1, 1]) add(ankle, shin, extra, flat([[0, 0], [0.05, 0.012], [0.05, 0.024], [0.004, 0.014]], 0.003, 0.002), e * 0.045 * w, -0.05, -0.03, 0, PI / 2);
    }
  });

  // ---------- Gesicht ----------
  // Es ist auch bei offener Maske zu sehen und muss deshalb unter den Helm passen
  face.clear();
  const visage = new THREE.Group();
  face.add(visage);
  const put = (...rest) => add(visage, null, ...rest);
  // Schädel aus Scheiben: Höhe, halbe Breite, vorderer und hinterer Rand
  const jaw = woman ? 0.86 : 1;
  const skull = new THREE.CatmullRomCurve3([
    [0.041, 0.012 * jaw, 0.052, 0.036], [0.047, 0.03 * jaw, 0.086, 0.03], [0.062, 0.043 * jaw, 0.0985, 0.012], [0.085, 0.058 * jaw, 0.1, 0.03], [0.11, 0.07 * jaw, 0.1015, 0.058], [0.14, 0.079 * (jaw + 1) / 2, 0.103, 0.08],
    [0.17, 0.084, 0.1035, 0.092], [0.2, 0.0865, 0.106, 0.098], [0.235, 0.0835, 0.101, 0.098], [0.265, 0.07, 0.081, 0.086], [0.286, 0.045, 0.05, 0.06], [0.296, 0.002, 0.004, 0.012],
  ].map(([y, w, f]) => new THREE.Vector3(w, y, f)));
  const backs = [0.036, 0.03, 0.012, 0.03, 0.058, 0.08, 0.092, 0.098, 0.098, 0.086, 0.06, 0.012];
  const slice = t => {
    const p = skull.getPoint(t);
    const i = Math.min(backs.length - 2, Math.floor(t * (backs.length - 1)));
    const f = t * (backs.length - 1) - i;
    return { w: p.x, y: p.y, front: p.z, back: backs[i] + (backs[i + 1] - backs[i]) * f };
  };
  const headShape = (grow = 0, end = 1, bend = null) => {
    const [rows, sides] = [40, 40];
    const points = [];
    const index = [];
    const uvs = [];
    for (let r = 0; r <= rows; r++) {
      const { w, y, front: f, back } = slice(r / rows * end);
      for (let c = 0; c <= sides; c++) {
        const a = c / sides * PI * 2;
        const [sx, cz] = [Math.sin(a), Math.cos(a)];
        let z = -cz * ((cz > 0 ? f : back) + grow);
        if (cz > 0) z += 0.006 * Math.exp(-(((y - 0.178) / 0.013) ** 2)) * Math.exp(-(((Math.abs(sx * w) - 0.036) / 0.017) ** 2)); // Augenhöhlen
        const at = [sx * (w + grow), y - (r === 0 ? grow : 0), z];
        points.push(...(bend ? bend(at) : at));
        uvs.push(c / sides, r / rows);
        const n = r * (sides + 1) + c;
        if (r < rows && c < sides) index.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  put(skin, headShape());
  put(skin, egg(1, 0.0085, 0.03, 0.013), 0, 0.16, -0.1035, 0.2); // Nase
  put(skin, egg(1, 0.0118, 0.0085, 0.0105), 0, 0.14, -0.1085);
  put(lips, egg(1, woman ? 0.022 : 0.025, woman ? 0.0052 : 0.0036, 0.0075), 0, 0.1035, -0.0975);
  put(lips, egg(1, 0.019, woman ? 0.006 : 0.0044, 0.0075), 0, 0.0965, -0.0965);
  const iris = cloth(look.augen, 0.3, 0);
  for (const s of [-1, 1]) {
    put(white, egg(1, 0.0165, woman ? 0.0105 : 0.009, 0.008), s * 0.036, 0.178, -0.0875, 0, -s * 0.22);
    put(iris, egg(1, 0.0078, 0.0084, 0.0035), s * 0.0365, 0.178, -0.0935, 0, -s * 0.18);
    put(black, egg(1, 0.0038, 0.0042, 0.0022), s * 0.0365, 0.178, -0.096);
    put(woman ? black : skin, pill(0.0028, 0.027), s * 0.037, 0.1882, -0.0925, 0, -s * 0.25, PI / 2 + s * 0.05); // Lid
    if (woman) put(black, pill(0.0018, 0.009), s * 0.0535, 0.1895, -0.087, 0, 0, -s * 0.9);
    put(look.frisur === 'glatze' ? shaved : hair, pill(woman ? 0.0032 : 0.0048, 0.03), s * 0.0385, woman ? 0.206 : 0.203, -0.0965, 0, -s * 0.35, PI / 2 + s * (woman ? 0.16 : 0.1));
    put(skin, egg(1, 0.0095, 0.027, 0.0165), s * 0.088, 0.166, 0.006, 0, s * 0.35);
  }
  if (look.bart === 'stoppeln' || look.bart === 'voll') {
    const full = look.bart === 'voll';
    const fur = full ? hair : shaved;
    // Kinn und Wangen bis zu den Ohren, der Mund bleibt frei
    put(fur, headShape(full ? 0.011 : 0.0012, 0.52, ([x, y, z]) => {
      // Wo kein Bart wächst, taucht die Hülle weich unter die Haut: über der Linie zu den Ohren, um den Mund, im Nacken
      const cheek = z < 0 ? y - 0.084 - Math.abs(x) * 0.8 : -1;
      const sink = 0.16 * Math.min(1, Math.max(0, cheek / 0.014, (z - 0.008) / 0.014));
      return [x * (1 - sink), y - (full && y < 0.07 ? 0.012 * (1 - sink * 6) : 0), z * (1 - sink)];
    }));
  }
  if (look.bart === 'voll' || look.bart === 'schnauzer') for (const s of [-1, 1]) put(hair, pill(0.0078, 0.025), s * 0.0165, 0.1175, -0.1035, 0, -s * 0.35, PI / 2 - s * 0.28);
  // Brille
  if (look.brille !== 'ohne') {
    const pilot = look.brille === 'pilot';
    const frame = pilot ? gold : look.brille === 'brille' ? extraDark : black;
    const lens = new THREE.MeshStandardMaterial(look.brille === 'brille' ? { color: 0xcfe6ff, transparent: true, opacity: 0.22, roughness: 0.1 } : { color: pilot ? 0x4a3422 : 0x101218, roughness: 0.12, metalness: 0.4 });
    made.push(lens);
    const [w, h] = pilot ? [0.027, 0.026] : [0.026, 0.02];
    for (const s of [-1, 1]) {
      put(frame, hoop(1, pilot ? 0.07 : 0.12).scale(w, h, 0.02), s * 0.036, pilot ? 0.173 : 0.177, -0.113, 0, -s * 0.12);
      put(lens, egg(1, w, h, 0.0025), s * 0.036, pilot ? 0.173 : 0.177, -0.1125, 0, -s * 0.12);
      put(frame, box(0.004, 0.005, 0.13), s * 0.079, 0.184, -0.05, 0, s * 0.3);
    }
    put(frame, box(0.022, 0.0045, 0.004), 0, 0.182, -0.1155);
    if (pilot) put(frame, box(0.03, 0.0035, 0.004), 0, 0.192, -0.1145);
  }

  // ---------- Haare ----------
  const bald = look.frisur === 'glatze';
  const hat = ['cap', 'muetze', 'hut'].includes(look.kopf);
  const iro = look.frisur === 'iro';
  if (!bald) put(iro ? shaved : hair, egg(iro ? 0.113 : 0.115, 0.92, 1.02, 1), 0, 0.203, 0.019); // liegt auch unter dem Helm
  const top = (...rest) => add(head, helmet, ...rest);
  const swinging = [];
  const swing = (joint, x, y, z, zone, amount) => {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    if (joint === head) { node.position.multiplyScalar(k).y -= DROP; node.scale.setScalar(k); }
    joint.add(node);
    groups.push({ group: node, zone });
    swinging.push({ node, amount });
    return node;
  };
  if (!bald) {
    const curtain = (length, tip) => {
      const profile = [[tip, length], [0.12, length + 0.045], [0.121, 0.1], [0.112, 0.19], [0.09, 0.26]].sort((a, b) => a[1] - b[1]);
      top(hair, wrap(profile, { half: 1.95, middle: 0, depth: 1.03 }), 0, 0, 0.012);
      top(hair, wrap(profile, { grow: -0.012, half: 1.9, middle: 0, depth: 1.03 }), 0, 0, 0.012);
      for (const s of [-1, 1]) top(hair, egg(1, 0.017, Math.min(0.12, (0.27 - length) * 0.45), 0.032), s * 0.103, (0.24 + length) / 2 + 0.01, -0.03, 0, 0, s * 0.06);
    };
    if (look.frisur === 'lang') curtain(-0.13, 0.095);
    if (look.frisur === 'bob') curtain(0.05, 0.098);
    if (['lang', 'bob'].includes(look.frisur) && !hat) for (const s of [-1, 1]) top(hair, egg(1, 0.066, 0.088, 0.108), s * 0.043, 0.228, 0.006, 0.12, 0, s * 0.2);
    if (look.frisur === 'kurz' && !hat) for (let i = 0; i < 16; i++) { // kurze Strähnen nach vorn und zur Seite
      const a = i * 2.4;
      const r = Math.sqrt(i / 16) * 0.075;
      top(hair, egg(1, 0.03, 0.017, 0.038), Math.sin(a) * r, 0.312 - r * r * 5.5, 0.005 - Math.cos(a) * r, 0.35 + Math.cos(a) * 0.5, a * 0.2, -Math.sin(a) * 0.6);
    }
    if (look.frisur === 'tolle' && !hat) for (let i = 0; i < 9; i++) {
      const x = (i % 3 - 1) * 0.032;
      const row = Math.floor(i / 3);
      top(hair, egg(1, 0.03, 0.026 + (2 - row) * 0.005, 0.058), x, 0.318 - row * 0.006 - Math.abs(x) * 0.4, -0.055 + row * 0.055, -0.5 + row * 0.42, 0, -x * 6);
    }
    if (look.frisur === 'locken') for (let i = 0; i < 95; i++) { // Punkte gleichmäßig über Schädel und Nacken
      const y = 1 - i / 95 * 1.45;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      const [dx, dz] = [Math.sin(a) * r, Math.cos(a) * r];
      if ((dz < -0.42 && y < 0.62) || (hat && y > 0.05) || (Math.abs(dx) > 0.75 && dz < 0.1 && y < -0.1)) continue;
      top(hair, egg(0.021 + (i % 5) * 0.002), dx * 0.109, 0.2 + y * 0.122, 0.014 + dz * 0.115);
    }
    if (look.frisur === 'zopf') {
      top(extra, hoop(0.021, 0.008), 0, 0.235, 0.137, 0.3);
      const tail = swing(head, 0, 0.235, 0.135, helmet, 1);
      for (let i = 0; i < 9; i++) {
        const q = i / 8;
        add(tail, null, hair, egg(1, 0.024 + Math.sin(q * PI) * 0.02, 0.036, 0.022 + Math.sin(q * PI) * 0.014), 0, 0.012 - q * q * 0.05 - q * 0.21, 0.018 + Math.sin(q * 2.2) * 0.058);
      }
    }
    if (look.frisur === 'dutt') {
      const y = hat ? 0.19 : 0.318;
      const z = hat ? 0.14 : 0.055;
      top(hair, egg(0.05, 1, 0.88, 1), 0, y + (hat ? 0 : 0.016), z);
      top(hair, hoop(0.036, 0.017), 0, y - (hat ? 0 : 0.004), z, hat ? 0 : PI / 2 - 0.3);
      top(extra, hoop(0.031, 0.006), 0, y - (hat ? 0 : 0.022), z - 0.01, hat ? 0 : PI / 2 - 0.3);
    }
    if (iro && !hat) for (let i = 0; i < 13; i++) {
      const a = -0.95 + i * 0.235;
      const l = 0.085 - Math.abs(i - 4) * 0.0035;
      top(hair, new THREE.ConeGeometry(0.024, l, 7).scale(0.55, 1, 1.15), 0, 0.203 + Math.cos(a) * (0.112 + l * 0.4), 0.014 + Math.sin(a) * (0.112 + l * 0.4), a);
    }
  }

  // ---------- Kopfbedeckung ----------
  const dome = (r, from = 0, to = PI / 2) => new THREE.SphereGeometry(r, 32, 14, 0, PI * 2, from, to);
  if (look.kopf === 'cap') {
    top(extra, dome(1).scale(0.121, 0.118, 0.129), 0, 0.222, 0.01, -0.06);
    top(extraDark, hoop(1, 0.05).scale(0.121, 0.129, 0.06), 0, 0.224, 0.01, PI / 2 - 0.06);
    const brim = new THREE.Shape();
    brim.absellipse(0, 0, 0.098, 0.125, 0, PI);
    top(extraDark, new THREE.ExtrudeGeometry(brim, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.002, curveSegments: 20 }).rotateX(-PI / 2), 0, 0.222, -0.085, -0.13);
    top(extraDark, egg(0.01, 1, 0.6, 1), 0, 0.341, 0.004);
    top(white, egg(1, 0.024, 0.02, 0.005), 0, 0.276, -0.105, 0.55);
  }
  if (look.kopf === 'muetze') {
    top(extra, dome(1, 0, PI * 0.55).scale(0.122, 0.142, 0.13), 0, 0.225, 0.014);
    top(extraDark, hoop(1, 0.15).scale(0.114, 0.123, 0.17), 0, 0.226, 0.012, PI / 2 - 0.08);
    top(white, egg(0.032), 0, 0.378, 0.016);
  }
  if (look.kopf === 'hut') {
    top(extra, new THREE.LatheGeometry([[0.215, 0.012], [0.2, 0], [0.122, 0.004], [0.12, 0.05], [0.108, 0.118], [0.07, 0.128], [0, 0.112]].map(([r, y]) => new THREE.Vector2(r, y)), 40).scale(0.95, 1, 1.08), 0, 0.222, 0.012, -0.08);
    top(extraDark, tube(0.1215, 0.1235, 0.03, 40).scale(0.95, 1, 1.08), 0, 0.244, 0.012, -0.08);
  }
  if (look.kopf === 'kopfhoerer') {
    top(black, hoop(0.121, 0.0095, PI).scale(0.95, 1.18, 1), 0, 0.19, 0.008);
    top(extra, hoop(0.124, 0.007, PI * 0.6).scale(0.95, 1.18, 2), 0, 0.192, 0.008, 0, 0, PI * 0.2);
    for (const s of [-1, 1]) {
      top(black, tube(0.036, 0.036, 0.022, 26), s * 0.108, 0.168, 0.006, 0, 0, PI / 2);
      top(extra, tube(0.034, 0.038, 0.016, 26), s * 0.124, 0.168, 0.006, 0, 0, -s * PI / 2);
      top(steel, tube(0.016, 0.016, 0.004, 20), s * 0.133, 0.168, 0.006, 0, 0, PI / 2);
    }
  }

  // ---------- Hals und Rücken ----------
  const deep = (r, extraGrow = 0) => (r + grow + extraGrow) * DEPTH;
  if (look.hals === 'schal') {
    add(waist, chest, extra, hoop(0.078, 0.036).scale(1.1, 1, 0.95), 0, 0.622, -0.004, PI / 2 + 0.15);
    add(waist, chest, extra, hoop(0.074, 0.03).scale(1.1, 1, 0.95), 0, 0.662, 0.002, PI / 2 - 0.08);
    const end = swing(waist, 0.05, 0.6, -0.09, chest, -0.35);
    add(end, null, extra, rounded(0.058, 0.25, 0.024, 0.011), 0, -0.12, -deep(0.2) + 0.075, -0.05, 0, 0.06);
    for (let i = 0; i < 5; i++) add(end, null, extraDark, pill(0.004, 0.03), -0.022 + i * 0.011, -0.258, -deep(0.2) + 0.083);
  }
  if (look.hals === 'kette') {
    on(gold, { grow: grow + 0.006, low: 0.535, high: 0.545, half: PI * 0.62 });
    for (const s of [-1, 1]) add(waist, chest, gold, pill(0.0035, 0.1), s * 0.032, 0.49, -deep(0.185) + 0.008, 0.36, 0, -s * 0.55);
    add(waist, chest, gold, egg(1, 0.017, 0.017, 0.006), 0, 0.44, -deep(0.2) - 0.006);
  }
  if (look.ruecken === 'rucksack') {
    const z = deep(0.19) + 0.07;
    add(waist, chest, extra, rounded(0.27, 0.38, 0.14, 0.05), 0, 0.33, z);
    add(waist, chest, extraDark, rounded(0.2, 0.17, 0.05, 0.03), 0, 0.25, z + 0.085);
    add(waist, chest, extraDark, rounded(0.28, 0.1, 0.15, 0.04), 0, 0.475, z + 0.008);
    add(waist, chest, black, box(0.15, 0.008, 0.006), 0, 0.325, z + 0.112);
    add(waist, chest, black, hoop(0.03, 0.008, PI), 0, 0.525, z);
    for (const s of [-1, 1]) {
      add(waist, chest, steel, box(0.024, 0.03, 0.01), s * 0.07, 0.43, z + 0.088);
      on(extraDark, { grow: grow + 0.012, low: 0.14, high: 0.57, half: 0.1, middle: FRONT + s * 0.72 });
      add(waist, chest, extraDark, hoop(0.098, 0.014, PI * 0.9).scale(1, 0.62, 2.4), s * 0.118, 0.525, 0.012, 0, PI / 2);
    }
  }
  if (look.ruecken === 'umhang') {
    add(waist, chest, extraDark, hoop(0.115, 0.022).scale(1.25, 0.9, 1), 0, 0.572, 0, PI / 2 + 0.12);
    add(waist, chest, gold, egg(1, 0.022, 0.022, 0.009), 0, 0.548, -0.118);
    const cape = swing(waist, 0, 0.56, 0.02, chest, 0.8);
    const sheet = new THREE.LatheGeometry([[0.36, -1.28], [0.32, -0.9], [0.27, -0.45], [0.245, -0.12], [0.2, -0.03], [0.12, 0.005]].map(([r, y]) => new THREE.Vector2(r, y)), 48, -1.45, 2.9);
    const { position: p } = sheet.attributes;
    for (let i = 0; i < p.count; i++) { // Falten, nach unten tiefer
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const fold = 1 + Math.sin(a * 11) * 0.055 * Math.min(1, -p.getY(i) + 0.1);
      p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold * 0.75);
    }
    sheet.computeVertexNormals();
    add(cape, null, extra, sheet);
  }

  // ---------- Zusammenlegen: je Gelenk, Zone und Stoff ein Netz ----------
  for (const [joint, zones] of lots) for (const [zone, parts] of zones) {
    const group = new THREE.Group();
    for (const [material, list] of parts) {
      const mesh = new THREE.Mesh(merge(list), material);
      mesh.castShadow = true;
      group.add(mesh);
      list.forEach(geometry => geometry.dispose());
    }
    joint.add(group);
    if (joint === head && zone === helmet) { group.scale.setScalar(k); group.position.y = -DROP; }
    if (zone !== null) groups.push({ group, zone });
  }

  return {
    groups, swinging,
    shoulder: body.shoulder,
    hip: body.hip,
    headScale: k,
    headDrop: DROP,
    front: deep(woman ? 0.19 : 0.2), // hier sitzt der Magnetkern auf der Brust
    dispose() {
      for (const { group } of groups) {
        group.traverse(o => o.geometry?.dispose());
        group.removeFromParent();
      }
      face.traverse(o => o.geometry?.dispose());
      face.clear();
      for (const material of made) material.dispose();
    },
  };
}
