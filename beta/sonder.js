// Teile der Anzüge Mark 31 bis 37, jeder nach seinem Vorbild. Aufbau und Werkzeuge (k) wie in fruehe.js
import * as THREE from 'three';
import { BOOT, PELVIS, TORSO, globe, round } from './anatomie.js';
import { BIG, FLAT, HIGH, LINE, back, bigCap, boots, disc, hipDiscs, rivets, tallShin } from './fruehe.js';
import { chevrons, flip, roof, slab } from './hammer.js';
import { TOP, at, bolts, calf, cap, clamps, gauntlet, girdle, instep, scales, shieldShin, spokes, wedgeArm, well } from './legion.js';
import { dye, outer, ring } from './spezial.js';

// Drehteil von oben nach unten notiert; umgedreht zeigen die Flächen nach außen
const drum = (k, profile, deep) => k.shell([...profile].reverse(), deep);
const UP = new THREE.Vector3(0, 1, 0);
// Stange von a nach b
const rod = (k, parent, a, b, r, material, r2 = r) => {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const way = q.clone().sub(p);
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, way.clone().normalize());
  const middle = p.add(q).multiplyScalar(0.5);
  k.solid(() => k.tube(r2, r, way.length(), 14).applyQuaternion(turn).translate(middle.x, middle.y, middle.z), material, 0, 0, 0, parent);
};
// Kolben: dicke Hülse, blanke Stange, Gelenkköpfe
const ram = (k, parent, a, b, r, sleeve = k.steel) => {
  const m = a.map((v, i) => v + (b[i] - v) * 0.55);
  rod(k, parent, a, m, r, sleeve);
  rod(k, parent, a, b, r * 0.58, k.chrome);
  for (const p of [a, b]) k.solid(() => k.tube(r * 1.3, r * 1.3, r * 2, 14).rotateX(Math.PI / 2), k.steel, ...p, parent);
};
// Leuchtscheibe mit Fassung, Blick nach vorn
const eyelet = (k, parent, x, y, z, r, rim, core = k.ink) => {
  for (const [q, deep, material] of [[1, 0.02, rim], [0.66, 0.026, core]]) k.solid(() => k.tube(r * q, r * q, deep, 20).rotateX(Math.PI / 2), material, x, y, z, parent);
};
// Kasten auf der Schulter mit Ösen, Mark 34 und 36
const crate = (k, box, lid, lug, base = box) => {
  const { s, crown } = k;
  bigCap(dye(k, base), 0.0);
  slab(k, box, crown, [[-0.05, 0.1], [0.03, 0.125], [0.125, 0.085], [0.15, 0.01], [0.12, -0.06], [0.05, -0.05], [0.0, 0.01], [-0.06, 0.04]], 0.2, 0, 0, 0, [0, 0, 0], 0.012);
  slab(k, lid, crown, [[-0.036, 0.112], [0.03, 0.136], [0.122, 0.098], [0.112, 0.08], [0.028, 0.114], [-0.034, 0.094]], 0.13, 0, 0, 0, [0, 0, 0], 0.005);
  for (const z of [-0.104, 0.104]) {
    slab(k, box, crown, [[-0.02, 0.07], [0.03, 0.09], [0.1, 0.062], [0.118, 0.012], [0.09, -0.03], [0.04, -0.02]], 0.022, 0, 0, z, [0, 0, 0], 0.006);
    slab(k, lid, crown, [[0.028, 0.062], [0.082, 0.042], [0.094, 0.012], [0.078, -0.008], [0.044, 0.0]], 0.03, 0, 0, z, [0, 0, 0], 0.004);
  }
  // Ösen stehen hoch, das Loch ist eine dunkle Scheibe
  for (const [x, y] of [[-0.03, 0.12], [0.11, 0.1]]) {
    slab(k, lug, crown, [[x - 0.016, y - 0.02], [x - 0.012, y + 0.04], [x - 0.004, y + 0.052], [x + 0.01, y + 0.052], [x + 0.018, y + 0.04], [x + 0.022, y - 0.02]], 0.016, 0, 0, -0.07, [0, 0, 0], 0.003);
    k.solid(() => k.tube(0.0085, 0.0085, 0.028, 12).rotateX(Math.PI / 2), k.ink, s * (x + 0.003), y + 0.032, -0.07, crown);
  }
};
// Blanke Rippen, die schräg zur Achsel laufen
const ribs = (k, material, y, n, step = 0.034) => {
  for (let i = 0; i < n; i++) k.pair(TORSO, material, k.waist, 0, y - i * step, [[0.1 - i * 0.012, -0.044], [0.18, 0.022], [0.285, 0.07], [0.292, 0.05], [0.19, 0.0], [0.11 - i * 0.012, -0.066]], { ...FLAT, lift: 0.018 + i * 0.002, thick: 0.013 });
};

// Mark 35 und 36: schmale Taille mit offenen Kolben, breiter Gürtel, lange Schenkelplatten, offene Knie und Knöchel
const crane = ({ belt, belly, plate, knee, shin, bar, boot }) => ({
  hips(k) {
    const [P, B] = [k[belt], k[belly]];
    girdle(k, P, false);
    // Gürtel steht wie eine Stoßstange vor
    k.armorOn(PELVIS, P, k.body, 0, 0.07, [[-0.14, 0.04], [-0.06, 0.02], [0.06, 0.02], [0.14, 0.04], [0.15, -0.004], [0.06, -0.036], [-0.06, -0.036], [-0.15, -0.004]], { ...BIG, lift: 0.028, thick: 0.02, bevel: 0.01 });
    k.creases(PELVIS, k.body, 0, 0.07, [[0.06, 0.014], [0.052, -0.03]], 0.0675);
    for (const e of [-1, 1]) {
      slab({ ...k, s: e }, P, k.body, [[0.12, 0.05], [0.16, 0.09], [0.2, 0.08], [0.215, 0.03], [0.19, -0.03], [0.15, -0.02]], 0.16, 0, 0, -0.01, [0, 0, 0], 0.012);
      slab({ ...k, s: e }, k.ink, k.body, [[0.148, 0.052], [0.17, 0.066], [0.192, 0.052], [0.184, 0.024], [0.158, 0.024]], 0.166, 0, 0, -0.01, [0, 0, 0], 0.003);
    }
    rivets(k, PELVIS, k.body, 0, 0.0, [[-0.05, 0.0], [0.05, 0.0], [-0.03, -0.05], [0.03, -0.05]], B, 0.0385, 0.004);
  },
  waistline(k) { // offene Taille
    const { waist } = k;
    k.cover(TORSO, k.ink, waist, -0.01, 0.3, 0.004);
    k.guts(TORSO, waist, 0, 0.05, 0.12, 0.05, 40, 17, k.steel, 0.008);
    for (const e of [-1, 1]) {
      k.guts(TORSO, waist, e * 1.2, 0.15, 0.08, 0.12, 40, 23, k.steel, 0.008);
      ram(k, waist, [e * 0.13, 0.32, -0.118], [e * 0.066, 0.05, -0.136], 0.0125);
      ram(k, waist, [e * 0.158, 0.33, -0.094], [e * 0.11, 0.05, -0.122], 0.0105);
      rod(k, waist, [e * 0.185, 0.33, -0.03], [e * 0.15, 0.03, -0.04], 0.012, k.steel);
      rod(k, waist, [e * 0.17, 0.33, 0.05], [e * 0.13, 0.03, 0.06], 0.012, k.steel);
    }
  },
  thigh(k) {
    const { upper, hip, s } = k;
    const P = k[plate];
    k.cover(upper, k.seam, hip, -0.41, -0.03, 0.006);
    for (const y of [-0.05, -0.07, -0.33, -0.35, -0.37]) k.cover(upper, k.ink, hip, y - 0.004, y + 0.004, 0.012);
    // Lange Platte vorn, oben und unten abgeschrägt
    k.armorOn(upper, P, hip, s * 0.22, -0.2, flip(k, s, [[-0.074, 0.1], [-0.03, 0.15], [0.06, 0.145], [0.09, 0.09], [0.084, -0.09], [0.05, -0.128], [-0.044, -0.128], [-0.07, -0.08]]), { ...BIG, lift: 0.018, thick: 0.022, bevel: 0.013 });
    k.crease(upper, hip, s * 0.22, -0.2, flip(k, s, [[-0.036, 0.13], [-0.044, 0.02], [-0.03, -0.11]]), 0.0625);
    k.crease(upper, hip, s * 0.22, -0.2, flip(k, s, [[0.052, 0.13], [0.058, 0.0], [0.04, -0.11]]), 0.0625);
    rivets(k, upper, hip, s * 0.22, -0.2, flip(k, s, [[-0.018, -0.07], [0.026, -0.07], [-0.018, -0.098], [0.026, -0.098]]), k.ink, 0.0625, 0.0048);
    k.armorOn(upper, P, hip, s * 1.5, -0.2, flip(k, s, [[-0.04, 0.12], [0.045, 0.14], [0.05, -0.08], [0.0, -0.13], [-0.04, -0.09]]), { ...FLAT, thick: 0.018, bevel: 0.01 });
    k.armorOn(upper, P, hip, -s * 1.1, -0.21, [[-0.03, 0.08], [0.03, 0.08], [0.026, -0.09], [-0.026, -0.09]], FLAT);
    calf(k, P);
    for (const x of [-0.034, 0.034]) rod(k, hip, [x, -0.3, -0.086], [x, -0.43, -0.082], 0.0085, k.chrome);
    disc(k, 0.03, hip, s * 0.076, -0.385, -0.012, true, k.steel, k.steel);
  },
  shin(k) {
    const { lower, s } = k;
    const [K, S] = [k[knee], k[shin]];
    const j = k.knee;
    k.cover(lower, S, j, -0.4, -0.06, 0.011);
    k.cover(lower, k.tech, j, -0.47, -0.39, 0.008);
    // Knieplatte läuft spitz auf das Schienbein
    k.armorOn(lower, K, j, 0, -0.06, [[-0.036, 0.09], [0.036, 0.09], [0.058, 0.05], [0.056, -0.03], [0.026, -0.06], [0.018, -0.12], [-0.018, -0.12], [-0.026, -0.06], [-0.056, -0.03], [-0.058, 0.05]], { ...BIG, lift: 0.026, thick: 0.022, bevel: 0.012 });
    k.crease(lower, j, 0, -0.06, [[-0.052, 0.014], [-0.03, 0.0], [0.03, 0.0], [0.052, 0.014]], 0.078);
    for (const e of [-1, 1]) {
      k.armorOn(lower, S, j, e * 1.35, -0.19, k.mirror([[-0.05, 0.03], [-0.02, 0.12], [0.05, 0.14], [0.08, 0.05], [0.07, -0.09], [0.02, -0.19], [-0.04, -0.19], [-0.05, -0.06]], e), { ...FLAT, thick: 0.017, bevel: 0.011 });
      k.crease(lower, j, e * 1.35, -0.19, k.mirror([[-0.04, 0.0], [0.02, -0.03], [0.02, -0.17]], e), 0.0515);
      rod(k, j, [e * 0.034, -0.33, -0.072], [e * 0.03, -0.47, -0.07], 0.007, k.chrome);
    }
    k.armorOn(lower, S, j, 0, -0.29, [[-0.034, 0.1], [0.034, 0.1], [0.046, 0.02], [0.038, -0.08], [-0.038, -0.08], [-0.046, 0.02]], { ...FLAT, thick: 0.012 });
    disc(k, 0.032, j, s * 0.076, 0.0, 0.0, true, k.steel, k.ink);
  },
  boot(k) {
    const [B, R] = [k[boot], k[bar]];
    boots(dye(k, B), false);
    for (const e of [-1, 1]) {
      rod(k, k.ankle, [e * 0.024, 0.06, -0.05], [e * 0.026, -0.025, -0.125], 0.0075, k.chrome);
      k.solid(() => k.box(0.012, 0.024, 0.06), k.steel, e * 0.044, -0.034, -0.13, k.ankle);
    }
    // Bügel quer über den Zehen
    k.solid(() => k.plate([[-0.07, -0.012], [-0.07, 0.014], [0.07, 0.014], [0.07, -0.012]], 0.014, 0.003), R, 0, -0.024, -0.158, k.ankle, 0.2);
    for (const x of [-0.052, 0.052]) k.solid(() => k.tube(0.005, 0.005, 0.02, 10).rotateX(Math.PI / 2), k.ink, x, -0.022, -0.16, k.ankle);
  },
});
const snapper = crane({ belt: 'petrol', belly: 'ink', plate: 'petrol', knee: 'bone', shin: 'petrol', bar: 'bone', boot: 'petrol' });
const guard = crane({ belt: 'petrol', belly: 'ink', plate: 'petrol', knee: 'bone', shin: 'petrol', bar: 'petrol', boot: 'bone' });

export const SONDER = {
  // Piston: grüner Lack mit viel blankem Silber, glatte Eibrust, zwei Rippen je Seite, Klappe am linken Unterarm
  mark31: {
    hips(k) { girdle(k); hipDiscs(k, 0.054); k.pair(PELVIS, k.petrol, k.body, 1.35, 0.075, [[-0.05, 0.02], [0.05, 0.036], [0.075, 0.0], [0.05, -0.03], [-0.04, -0.03]], { ...HIGH, lift: 0.03, thick: 0.014 }); },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.142], [0.06, 0.136], [0.14, 0.12], [0.2, 0.07], [0.205, 0.0], [0.16, -0.07], [0.09, -0.12], [0.07, -0.138], [0, -0.142]], { ...BIG, lift: 0.018, thick: 0.02, bevel: 0.012 });
      well(k, 0.452, 0.034, 0.053); spokes(k, 0.452, 0.034, 0.077, 10);
      k.creases(TORSO, waist, 0, 0.44, [[0.06, 0.134], [0.09, 0.06], [0.06, 0.03]], 0.0595);
      k.creases(TORSO, waist, 0, 0.44, [[0.052, -0.02], [0.1, -0.05], [0.16, -0.06]], 0.0595);
      ribs(k, bone, 0.37, 3);
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.23, 0.14], [0.33, 0.14], [0.33, 0.05], [0.215, 0.06]], { ...FLAT, thick: 0.012 });
      chevrons(k, [bone, petrol], 0.068, [0.255, 0.205, 0.155, 0.105, 0.055]);
      for (const y of [0.225, 0.155, 0.085, 0.02]) k.pair(TORSO, petrol, waist, 0, y, [[0.084, 0.034], [0.16, 0.05], [0.31, 0.046], [0.31, -0.02], [0.16, -0.014], [0.084, -0.03]], { ...FLAT, thick: 0.01 });
      bolts(k, k.silver, 0.08, [0.24, 0.165, 0.09]);
      clamps(k, bone); back(k, bone);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone } = k;
      bigCap(k, 0.012);
      k.armorOn(round(0.116), bone, crown, s * k.side, -0.02, flip(k, s, [[-0.1, 0.05], [0.1, 0.05], [0.13, 0.0], [0.06, -0.036], [-0.06, -0.036], [-0.13, 0.0]]), { lift: 0.008, thick: 0.013, bevel: 0.008, tier: 0 });
      k.armorOn(globe(0.11), petrol, crown, s * k.side, 0.05, flip(k, s, [[-0.05, -0.03], [-0.036, 0.03], [0.036, 0.03], [0.05, -0.03]]), { lift: 0.008, thick: 0.01, bevel: 0.006, tier: 0 });
      wedgeArm(k, bone, bone);
      k.cover(upper, petrol, shoulder, -0.315, -0.28, 0.014);
      for (const y of [-0.287, -0.298, -0.309]) k.cover(upper, k.ink, shoulder, y - 0.0015, y + 0.0015, 0.0165);
    },
    forearm(k) {
      gauntlet(dye(k, k.bone), k.petrol, k.petrol);
      if (k.s > 0) return;
      // Aufgeklappter Werfer
      const { elbow, s } = k;
      for (const z of [-0.018, 0.018]) rod(k, elbow, [s * 0.07, -0.07, z], [s * 0.112, -0.055, z], 0.006, k.chrome);
      slab(k, k.steel, elbow, [[0.088, -0.03], [0.108, -0.03], [0.108, -0.1], [0.088, -0.1]], 0.05, 0, 0, 0, [0, 0, 0], 0.004);
      slab(k, k.petrol, elbow, [[0.106, 0.0], [0.122, 0.006], [0.134, -0.04], [0.13, -0.1], [0.112, -0.124], [0.106, -0.06]], 0.085, 0, 0, 0, [0, 0, 0], 0.006);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, -s * 0.15, -0.18, flip(k, s, [[-0.06, 0.1], [0.03, 0.14], [0.05, 0.05], [0.036, -0.12], [-0.04, -0.13], [-0.064, 0.0]]), { ...FLAT, thick: 0.013, bevel: 0.009 });
      k.armorOn(upper, bone, hip, s * 0.95, -0.2, flip(k, s, [[-0.05, 0.1], [-0.01, 0.14], [0.066, 0.13], [0.078, 0.02], [0.05, -0.1], [0.0, -0.17], [-0.064, -0.16], [-0.074, -0.08], [-0.044, -0.03]]), { ...FLAT, lift: 0.018, thick: 0.017, bevel: 0.011 });
      for (const line of [[[-0.03, 0.1], [-0.012, 0.0], [-0.04, -0.06]], [[0.036, 0.12], [0.044, 0.0], [0.02, -0.09]], [[-0.066, -0.09], [0.0, -0.08], [0.048, -0.1]]]) k.crease(upper, hip, s * 0.95, -0.2, flip(k, s, line), 0.0555);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, petrol, knee, 0, 0.005, [[-0.042, 0.062], [0.042, 0.062], [0.058, 0.01], [0.034, -0.05], [-0.034, -0.05], [-0.058, 0.01]], { ...BIG, thick: 0.018, bevel: 0.011 });
      k.armorOn(lower, bone, knee, 0, 0.0, [[-0.022, 0.04], [0.022, 0.04], [0.028, 0.0], [0.014, -0.03], [-0.014, -0.03], [-0.028, 0.0]], { ...TOP, lift: 0.0445 });
      k.armorOn(lower, bone, knee, 0, -0.22, [[-0.05, 0.15], [-0.02, 0.13], [0.02, 0.13], [0.05, 0.15], [0.058, 0.04], [0.036, -0.1], [0.024, -0.2], [-0.024, -0.2], [-0.036, -0.1], [-0.058, 0.04]], { ...FLAT, thick: 0.015, bevel: 0.01 });
      k.creases(lower, knee, 0, -0.22, [[0.03, 0.13], [0.034, 0.03], [0.016, -0.18]], 0.0485);
      k.armorOn(lower, k.ink, knee, s * 0.5, -0.31, [[-0.005, 0.03], [0.005, 0.03], [0.005, -0.03], [-0.005, -0.03]], { ...LINE, lift: 0.0485 });
      for (const e of [-1, 1]) k.armorOn(lower, petrol, knee, e * 1.6, -0.2, k.mirror([[-0.04, 0.08], [0.0, 0.14], [0.06, 0.14], [0.08, 0.04], [0.07, -0.1], [0.03, -0.19], [-0.03, -0.18]], e), { ...FLAT, thick: 0.015, bevel: 0.01 });
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, petrol, bone);
    },
    boot(k) { boots(k, true); instep(k, k.petrol); k.solid(() => k.sphere(0.05, 0.036, 0.05), k.bone, 0, -0.088, -0.148, k.ankle); },
  },

  // Romeo: dunkler Rotguss, übergroßer Reaktor, zwei hohe Schächte neben dem Hals
  mark32: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.armorOn(PELVIS, k.bone, k.body, 0, 0.05, [[-0.13, 0.05], [-0.05, 0.02], [0.05, 0.02], [0.13, 0.05], [0.1, -0.02], [0.034, -0.06], [-0.034, -0.06], [-0.1, -0.02]], { ...HIGH, thick: 0.012 });
    },
    torso(k) {
      const { waist, petrol, bone, steel } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.112], [0.07, 0.12], [0.15, 0.1], [0.215, 0.05], [0.22, -0.01], [0.15, -0.05], [0.07, -0.1], [0.03, -0.16], [0, -0.17]], { ...BIG, lift: 0.016, thick: 0.018, bevel: 0.011 });
      // Reaktor aus drei Leuchtringen, Rand mit Speichen
      ring(k, 0.45, 0.062, [[1.2, steel, 0.051], [1.08, k.ink, 0.0675], [1.0, k.glow, 0.07]]);
      for (const q of [0.76, 0.42]) { const o = k.oval(0, 0, 0.0533 * q, 0.062 * q, 28); k.armorOn(TORSO, steel, waist, 0, 0.45, k.strip([...o, o[0]], 0.0024), { lift: 0.0665, thick: 0.002, bevel: 0.001, tier: 0 }); }
      for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; k.armorOn(TORSO, steel, waist, 0, 0.45, k.strip([[Math.cos(a) * 0.044, Math.sin(a) * 0.051], [Math.cos(a) * 0.052, Math.sin(a) * 0.06]], 0.0018), { lift: 0.066, thick: 0.001, bevel: 0.0006, tier: 0 }); }
      k.creases(TORSO, waist, 0, 0.44, [[0.066, 0.05], [0.12, 0.07], [0.2, 0.04]], 0.0545);
      k.creases(TORSO, waist, 0, 0.44, [[0.066, -0.03], [0.11, -0.03], [0.2, 0.0]], 0.0545);
      k.creases(TORSO, waist, 0, 0.44, [[0.034, -0.07], [0.03, -0.12], [0, -0.13]], 0.0545);
      ribs(dye(k, petrol), bone, 0.365, 2, 0.038);
      // Hohe Schächte bis an den Kiefer, innen gefurcht
      for (const e of [-1, 1]) {
        const turn = [-0.36, 0, e * -0.5];
        k.solid(() => k.plate(at(e, [[-0.032, -0.1], [0.03, -0.1], [0.036, 0.085], [0.026, 0.096], [-0.026, 0.096], [-0.036, 0.085]]), 0.05, 0.008), petrol, e * 0.135, 0.612, -0.086, waist, ...turn);
        k.solid(() => k.plate(at(e, [[-0.018, -0.084], [0.018, -0.084], [0.02, 0.076], [-0.02, 0.076]]), 0.063, 0.004), bone, e * 0.135, 0.612, -0.086, waist, ...turn);
        for (const x of [-0.008, 0.008]) k.solid(() => k.box(0.003, 0.14, 0.066).translate(x, 0, 0), k.ink, e * 0.135, 0.612, -0.086, waist, ...turn);
        for (let i = 0; i < 4; i++) rod(k, waist, [e * (0.088 + i * 0.011), 0.535 - i * 0.004, -0.146 + i * 0.004], [e * (0.1 + i * 0.011), 0.562 - i * 0.004, -0.132 + i * 0.004], 0.0035, k.chrome);
      }
      // Bauch: breite Reifen, oben ein Keil
      k.armorOn(TORSO, bone, waist, 0, 0.255, [[-0.062, 0.03], [0, 0.0], [0.062, 0.03], [0.07, -0.012], [0, -0.03], [-0.07, -0.012]], { ...FLAT, thick: 0.013 });
      for (const [y, h] of [[0.196, 0.026], [0.138, 0.026], [0.08, 0.026], [0.024, 0.024]]) {
        k.armorOn(TORSO, petrol, waist, 0, y, [[-0.11, h + 0.006], [0.11, h + 0.006], [0.104, -h + 0.004], [0.04, -h], [-0.04, -h], [-0.104, -h + 0.004]], { ...FLAT, thick: 0.013, bevel: 0.008 });
        k.pair(TORSO, petrol, waist, 0, y, [[0.117, h + 0.004], [0.31, h + 0.02], [0.31, -h + 0.024], [0.111, -h + 0.006]], { ...FLAT, thick: 0.01 });
      }
      k.pair(TORSO, k.ink, waist, 0, 0.21, k.strip([[0.14, 0.012], [0.18, 0.012], [0.19, 0.0], [0.24, 0.0]], 0.003), { ...LINE, lift: 0.0385 });
      back(k, bone);
    },
    arm(k) { cap(k, 0.004, k.steel); wedgeArm(k, k.bone); },
    forearm(k) {
      gauntlet(k, k.bone, k.steel);
      // Vorne kantig abgesetzter Kasten
      slab(k, k.petrol, k.elbow, [[0.05, -0.08], [0.078, -0.09], [0.1, -0.16], [0.1, -0.27], [0.076, -0.3], [0.05, -0.28]], 0.1, 0, 0, 0, [0, 0, 0], 0.01);
      slab(k, k.steel, k.elbow, [[0.08, -0.24], [0.106, -0.25], [0.106, -0.27], [0.08, -0.29]], 0.084, 0, 0, 0, [0, 0, 0], 0.003);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      for (const y of [-0.07, -0.098]) k.armorOn(upper, petrol, hip, s * 0.5, y, flip(k, s, [[-0.09, 0.0], [0.0, 0.03], [0.1, 0.034], [0.1, 0.012], [0.0, 0.008], [-0.09, -0.02]]), HIGH);
      k.armorOn(upper, bone, hip, s * 0.3, -0.235, flip(k, s, [[-0.07, 0.07], [0.0, 0.11], [0.08, 0.11], [0.09, 0.0], [0.05, -0.12], [-0.04, -0.12], [-0.074, -0.03]]), { ...FLAT, thick: 0.017, bevel: 0.012 });
      for (const x of [0.0, 0.034]) k.crease(upper, hip, s * 0.3, -0.235, flip(k, s, [[x, 0.1], [x + 0.014, 0.02], [x * 0.6, -0.11]]), 0.0525);
      outer(k); calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone, steel } = k;
      tallShin(k, bone, null);
      k.armorOn(lower, petrol, knee, 0, -0.25, [[-0.02, 0.13], [0.02, 0.13], [0.026, 0.0], [0.014, -0.16], [-0.014, -0.16], [-0.026, 0.0]], { ...FLAT, lift: 0.022, thick: 0.013 });
      for (const e of [-1, 1]) for (const x of [0.0, 0.024, 0.048]) k.crease(lower, knee, e * 1.3, -0.2, k.mirror([[x - 0.02, 0.08], [x, 0.0], [x - 0.012, -0.09]], e), 0.0455);
      k.armorOn(lower, steel, knee, s * 0.75, -0.33, [[-0.007, 0.035], [0.007, 0.04], [0.006, -0.03], [-0.007, -0.036]], TOP);
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, steel, petrol);
    },
    boot(k) { boots(k, true); instep(k, k.bone); k.solid(() => k.sphere(0.05, 0.036, 0.05), k.steel, 0, -0.088, -0.148, k.ankle); },
  },

  // Silver Centurion: tiefes Rot, spitz ausgestellte Schultern, umgedrehtes Trapez als Reaktor, silberne Streifen an den Beinen
  mark33: {
    hips(k) {
      girdle(k); hipDiscs(k, 0.05);
      k.armorOn(PELVIS, k.petrol, k.body, 0, 0.055, [[-0.13, 0.045], [0, 0.0], [0.13, 0.045], [0.1, -0.01], [0.03, -0.05], [-0.03, -0.05], [-0.1, -0.01]], { ...HIGH, thick: 0.011 });
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Brust läuft als langes V bis auf den Bauch
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.1], [0.05, 0.13], [0.13, 0.142], [0.21, 0.1], [0.235, 0.05], [0.18, 0.0], [0.1, -0.06], [0.044, -0.13], [0, -0.16]], { ...BIG, lift: 0.018, thick: 0.019, bevel: 0.011 });
      const trap = q => [[-0.05 * q, 0.03 * q], [0.05 * q, 0.03 * q], [0.056 * q, 0.012 * q], [0.024 * q, -0.036 * q], [-0.024 * q, -0.036 * q], [-0.056 * q, 0.012 * q]];
      for (const [q, material, lift] of [[1.24, petrol, 0.053], [1.08, k.ink, 0.0725], [0.95, k.glow, 0.0755]]) k.armorOn(TORSO, material, waist, 0, 0.475, trap(q), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
      k.creases(TORSO, waist, 0, 0.44, [[0.07, 0.12], [0.075, 0.06], [0.2, 0.07]], 0.0575);
      k.creases(TORSO, waist, 0, 0.44, [[0.052, 0.0], [0.09, 0.02], [0.17, 0.01]], 0.0575);
      k.creases(TORSO, waist, 0, 0.44, [[0.02, -0.03], [0.03, -0.09], [0, -0.115]], 0.0575);
      for (const [dy, material] of [[0, bone], [-0.03, petrol], [-0.06, bone]]) k.pair(TORSO, material, waist, 0, 0.385 + dy, [[0.11, -0.04], [0.18, 0.02], [0.28, 0.056], [0.284, 0.036], [0.19, -0.002], [0.12, -0.06]], { ...FLAT, lift: 0.017, thick: 0.013 });
      scales(k, petrol, 0.078, [0.255, 0.205, 0.155, 0.105, 0.055], 0.03);
      bolts(k, bone, 0.082, [0.275, 0.215, 0.15, 0.09]);
      clamps(k, petrol); back(k);
    },
    arm(k) {
      const { crown, petrol, bone } = k;
      bigCap(k, 0.02);
      // Kappe zieht außen zu einer Spitze hoch
      slab(k, petrol, crown, [[-0.05, 0.098], [0.02, 0.11], [0.09, 0.096], [0.19, 0.066], [0.158, 0.01], [0.138, -0.05], [0.124, -0.096], [0.096, -0.06], [0.084, 0.03], [0.02, 0.085]], 0.165, 0, 0, 0, [0, 0, 0], 0.014);
      slab(k, petrol, crown, [[-0.02, 0.106], [0.03, 0.124], [0.1, 0.108], [0.172, 0.08], [0.1, 0.086], [0.02, 0.096]], 0.1, 0, 0, 0, [0, 0, 0], 0.006);
      for (const z of [-0.092, 0.092]) slab(k, petrol, crown, [[0.024, 0.08], [0.09, 0.08], [0.146, 0.054], [0.13, 0.0], [0.11, -0.05], [0.07, -0.02]], 0.024, 0, 0, z, [0, 0, 0], 0.008);
      wedgeArm(k, bone);
    },
    forearm(k) { gauntlet(k, k.bone, null); k.armorOn(k.lower, k.bone, k.elbow, k.s * 0.5, -0.17, flip(k, k.s, [[-0.03, 0.09], [0.0, 0.1], [0.012, 0.0], [0.0, -0.09], [-0.03, -0.08]]), { ...HIGH, thick: 0.012 }); },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.05, -0.19, flip(k, s, [[-0.07, 0.09], [0.0, 0.13], [0.056, 0.13], [0.07, 0.0], [0.04, -0.14], [-0.04, -0.14], [-0.07, -0.02]]), { ...FLAT, thick: 0.016, bevel: 0.012 });
      // Zwei silberne Leisten mit Schlitz außen am Schenkel
      k.armorOn(upper, bone, hip, s * 1.0, -0.15, flip(k, s, [[-0.022, 0.09], [0.012, 0.115], [0.028, 0.09], [0.03, -0.05], [0.006, -0.08], [-0.02, -0.06]]), { ...FLAT, lift: 0.018, thick: 0.016 });
      k.armorOn(upper, bone, hip, s * 0.8, -0.31, flip(k, s, [[-0.012, 0.09], [0.026, 0.066], [0.03, -0.03], [0.004, -0.07], [-0.024, -0.05], [-0.026, 0.03]]), { ...FLAT, lift: 0.018, thick: 0.016 });
      k.armorOn(upper, k.ink, hip, s * 1.0, -0.15, flip(k, s, [[-0.002, 0.05], [0.007, 0.05], [0.007, -0.03], [-0.002, -0.03]]), { ...LINE, lift: 0.0475 });
      k.armorOn(upper, petrol, hip, s * 1.75, -0.2, flip(k, s, [[-0.03, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]]), { ...FLAT, thick: 0.013 });
      k.armorOn(upper, k.ink, hip, s * 0.2, -0.365, k.oval(0, 0, 0.008, 0.008, 12), { ...LINE, lift: 0.024 });
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      shieldShin(k, petrol, petrol);
      k.armorOn(lower, bone, knee, s * 0.75, -0.12, flip(k, s, [[-0.016, 0.07], [0.016, 0.08], [0.02, -0.03], [0.0, -0.07], [-0.018, -0.04]]), { ...FLAT, lift: 0.026, thick: 0.014 });
      k.armorOn(lower, bone, knee, s * 0.65, -0.3, flip(k, s, [[-0.008, 0.09], [0.014, 0.07], [0.018, -0.06], [0.0, -0.1], [-0.014, -0.08]]), { ...FLAT, lift: 0.026, thick: 0.013 });
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true);
    },
    boot(k) { boots(k, true); instep(k, k.petrol); k.armorOn(BOOT, k.bone, k.ankle, 0, -0.045, [[-0.03, 0.014], [0.03, 0.014], [0.04, -0.014], [-0.04, -0.014]], { lift: 0.016, thick: 0.008, bevel: 0.004, tier: 0 }); },
  },

  // Southpaw: grauer Stahl, Ösenkästen auf den Schultern, links eine riesige Greifzange
  mark34: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.armorOn(PELVIS, k.petrol, k.body, 0, 0.03, [[-0.08, 0.075], [0.08, 0.075], [0.07, 0.02], [0.05, -0.05], [0.03, -0.09], [-0.03, -0.09], [-0.05, -0.05], [-0.07, 0.02]], { ...HIGH, lift: 0.026, thick: 0.016, bevel: 0.01 });
      k.pair(PELVIS, k.bone, k.body, 0, 0.05, [[0.1, 0.05], [0.2, 0.06], [0.22, 0.01], [0.16, -0.03], [0.11, 0.0]], { ...HIGH, thick: 0.014 });
    },
    torso(k) {
      const { waist, petrol, bone, slate } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.11], [0.07, 0.12], [0.15, 0.1], [0.2, 0.05], [0.2, -0.02], [0.14, -0.08], [0.09, -0.13], [0.05, -0.12], [0, -0.12]], { ...BIG, lift: 0.017, thick: 0.019, bevel: 0.011 });
      well(k, 0.456, 0.036, 0.0525); spokes(k, 0.456, 0.036, 0.0765, 8);
      k.creases(TORSO, waist, 0, 0.45, [[0.05, 0.08], [0.1, 0.05], [0.19, 0.05]], 0.0565);
      k.creases(TORSO, waist, 0, 0.45, [[0.055, -0.01], [0.09, -0.03], [0.1, -0.1]], 0.0565);
      // Dunkler Kasten schräg unter der Brust
      k.pair(TORSO, slate, waist, 0, 0.36, [[0.12, 0.05], [0.17, 0.066], [0.215, 0.0], [0.17, -0.06], [0.13, -0.03]], { ...FLAT, lift: 0.024, thick: 0.02, bevel: 0.008 });
      k.pair(TORSO, petrol, waist, 0, 0.38, [[0.225, 0.08], [0.33, 0.1], [0.33, -0.08], [0.2, -0.1], [0.225, -0.01]], { ...FLAT, thick: 0.014 });
      scales(k, petrol, 0.072, [0.27, 0.22, 0.17, 0.12, 0.07, 0.025], 0.024, petrol);
      k.pair(TORSO, k.steel, waist, 0, 0.16, k.strip([[0.086, 0.11], [0.09, 0.0], [0.078, -0.12]], 0.007), TOP);
      // Kapuze: hoher Kragen in zwei Lagen
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.05, -0.05], [0.06, -0.05], [0.05, 0.03], [-0.02, 0.05]]), 0.05, 0.01), petrol, e * 0.105, 0.6, -0.055, waist, -0.55, 0, e * -0.45);
        k.solid(() => k.plate(at(e, [[-0.03, -0.03], [0.044, -0.03], [0.036, 0.018], [-0.01, 0.03]]), 0.064, 0.005), bone, e * 0.112, 0.6, -0.055, waist, -0.55, 0, e * -0.45);
      }
      back(k, bone);
    },
    arm(k) {
      const { s, upper, shoulder, petrol, bone, zinc } = k;
      crate(k, petrol, bone, bone);
      if (s > 0) { wedgeArm(k, petrol); k.armorOn(upper, bone, shoulder, s * 0.5, -0.27, flip(k, s, [[-0.04, 0.04], [0.04, 0.05], [0.03, -0.03], [-0.03, -0.03]]), HIGH); return; }
      // Links offene Technik unter einer dicken Manschette
      k.cover(upper, k.tech, shoulder, -0.2, 0, 0.008);
      for (const [x, z] of [[0.05, -0.05], [-0.03, -0.066], [0.05, 0.05], [-0.03, 0.066]]) rod(k, shoulder, [s * x, -0.05, z], [s * x * 1.1, -0.22, z * 1.1], 0.01, k.chrome);
      k.solid(() => drum(k, [[0.062, -0.165], [0.092, -0.175], [0.098, -0.2], [0.098, -0.29], [0.09, -0.315], [0.06, -0.32]]), zinc, 0, 0, 0, shoulder);
      for (const y of [-0.195, -0.285]) k.solid(() => k.torus(0.098, 0.005, Math.PI * 2).rotateX(Math.PI / 2), petrol, 0, y, 0, shoulder);
      slab(k, petrol, shoulder, [[0.07, -0.2], [0.115, -0.21], [0.12, -0.27], [0.07, -0.285]], 0.07, 0, 0, 0, [0, 0, 0], 0.007);
      for (const z of [-0.012, 0.012]) slab(k, k.ink, shoulder, [[0.1, -0.225], [0.123, -0.225], [0.123, -0.258], [0.1, -0.258]], 0.013, 0, 0, z, [0, 0, 0], 0.002);
    },
    forearm(k) {
      const { s, elbow, petrol, bone, zinc, gun, steel } = k;
      if (s > 0) { gauntlet(k, bone, k.steel); return; }
      const X = s * 0.03;
      k.solid(() => drum(k, [[0.05, 0.05], [0.088, 0.04], [0.1, 0.01], [0.1, -0.05], [0.092, -0.075], [0.06, -0.085]]), gun, 0, 0, 0, elbow);
      k.solid(() => drum(k, [[0.06, -0.085], [0.108, -0.09], [0.114, -0.105], [0.114, -0.13], [0.1, -0.145], [0.06, -0.15]]), zinc, 0, 0, 0, elbow);
      k.solid(() => drum(k, [[0.05, -0.135], [0.1, -0.16], [0.13, -0.22], [0.136, -0.29], [0.122, -0.36], [0.088, -0.41], [0.03, -0.43], [0.002, -0.434]]), petrol, X, 0, 0, elbow);
      k.solid(() => k.torus(0.134, 0.006, Math.PI * 2).rotateX(Math.PI / 2), k.ink, X, -0.262, 0, elbow);
      // Lager vorn und hinten, darin sitzen die Zangen
      for (const front of [-1, 1]) for (const [r, deep, material] of [[0.056, 0.03, bone], [0.044, 0.036, k.ink], [0.034, 0.042, steel], [0.015, 0.05, k.ink]]) k.solid(() => k.tube(r, r, deep, 24).rotateX(Math.PI / 2), material, X, -0.32, front * 0.128, elbow);
      // Äußere Zange greift weit herum, die innere kommt von unten entgegen
      slab(k, zinc, elbow, [[0.12, -0.19], [0.17, -0.18], [0.205, -0.25], [0.21, -0.34], [0.175, -0.4], [0.14, -0.38], [0.15, -0.31]], 0.09, 0, 0, 0, [0, 0, 0], 0.01);
      slab(k, bone, elbow, [[0.15, -0.36], [0.2, -0.35], [0.212, -0.42], [0.18, -0.52], [0.1, -0.6], [0.076, -0.585], [0.14, -0.49], [0.156, -0.42]], 0.07, 0, 0, 0, [0, 0, 0], 0.008);
      slab(k, zinc, elbow, [[-0.075, -0.33], [-0.03, -0.36], [-0.024, -0.43], [-0.05, -0.45], [-0.086, -0.41]], 0.09, 0, 0, 0, [0, 0, 0], 0.009);
      slab(k, bone, elbow, [[-0.088, -0.4], [-0.04, -0.42], [-0.044, -0.48], [0.0, -0.545], [0.054, -0.58], [0.036, -0.602], [-0.04, -0.576], [-0.084, -0.5]], 0.07, 0, 0, 0, [0, 0, 0], 0.008);
      for (const z of [-0.036, 0.036]) k.solid(() => k.tube(0.02, 0.02, 0.012, 16).rotateX(Math.PI / 2), k.ink, s * 0.18, -0.37, z * 1.5, elbow);
      ram(k, elbow, [s * 0.112, 0.0, 0], [s * 0.17, -0.2, 0], 0.017, gun);
      ram(k, elbow, [s * 0.09, 0.02, -0.07], [s * 0.12, -0.2, -0.09], 0.012, steel);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.15, -0.09, flip(k, s, [[-0.05, 0.03], [0.0, 0.056], [0.06, 0.05], [0.066, 0.0], [0.03, -0.034], [-0.036, -0.03]]), { ...FLAT, lift: 0.02, thick: 0.016 });
      k.armorOn(upper, petrol, hip, s * 0.2, -0.24, flip(k, s, [[-0.06, 0.1], [0.05, 0.11], [0.08, 0.05], [0.07, -0.08], [0.036, -0.13], [-0.04, -0.13], [-0.066, -0.04]]), { ...FLAT, thick: 0.017, bevel: 0.012 });
      k.crease(upper, hip, s * 0.2, -0.24, flip(k, s, [[-0.024, 0.09], [-0.03, -0.02], [0.0, -0.05], [0.03, -0.02], [0.034, 0.09]]), 0.0525);
      // Sechseckige Luke mit drei Buchsen
      k.armorOn(upper, bone, hip, s * 1.15, -0.2, [[-0.026, 0.05], [0.026, 0.05], [0.044, 0.0], [0.026, -0.054], [-0.026, -0.054], [-0.044, 0.0]], { ...FLAT, lift: 0.02, thick: 0.014, bevel: 0.006 });
      for (const [x, y] of [[0, 0.022], [-0.015, -0.008], [0.013, -0.024]]) for (const [r, material, lift] of [[0.012, k.ink, 0.0495], [0.0085, k.chrome, 0.046], [0.0045, k.ink, 0.063]]) k.armorOn(upper, material, hip, s * 1.15, -0.2, k.oval(x * s, y, r, r, 14), { lift, thick: material === k.chrome ? 0.006 : 0.001, bevel: 0.0008, tier: 0 });
      k.armorOn(upper, petrol, hip, s * 1.9, -0.2, [[-0.04, 0.12], [0.04, 0.12], [0.04, -0.12], [-0.04, -0.12]], FLAT);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      k.cover(lower, k.tech, knee, -0.15, -0.05, 0.0115);
      k.armorOn(lower, bone, knee, 0, 0.0, [[-0.04, 0.06], [0.04, 0.06], [0.056, 0.0], [0.03, -0.05], [-0.03, -0.05], [-0.056, 0.0]], { ...BIG, thick: 0.02, bevel: 0.011 });
      eyelet(k, knee, 0, -0.004, -0.112, 0.016, k.steel);
      k.armorOn(lower, petrol, knee, 0, -0.25, [[-0.05, 0.12], [-0.02, 0.15], [0.02, 0.15], [0.05, 0.12], [0.048, -0.03], [0.03, -0.17], [-0.03, -0.17], [-0.048, -0.03]], { ...FLAT, thick: 0.017, bevel: 0.011 });
      for (const y of [-0.2, -0.27, -0.34]) k.crease(lower, knee, 0, y, [[-0.044, 0.02], [0, 0.0], [0.044, 0.02]], 0.0515);
      for (const e of [-1, 1]) k.armorOn(lower, petrol, knee, e * 1.5, -0.2, k.mirror([[-0.05, 0.06], [-0.01, 0.16], [0.05, 0.17], [0.09, 0.05], [0.08, -0.08], [0.03, -0.18], [-0.04, -0.17]], e), { ...FLAT, thick: 0.017, bevel: 0.011 });
      disc(k, 0.036, knee, s * 0.076, 0.0, 0.0, true, bone, k.steel);
    },
    boot(k) {
      boots(k, true); instep(k, k.bone);
      for (const x of [-0.032, 0, 0.032]) k.solid(() => k.plate([[-0.012, -0.02], [-0.012, 0.016], [0.012, 0.016], [0.012, -0.02]], 0.05, 0.004), k.bone, x, -0.072, -0.165 + Math.abs(x) * 0.4, k.ankle, 0.35);
    },
  },

  // Red Snapper: weiter roter Kragen, schmales Leuchtfeld, statt der Hände zwei Greifer an roten Tellern
  mark35: {
    ...snapper,
    torso(k) {
      const { waist, petrol } = k;
      snapper.waistline(k);
      k.cover(TORSO, petrol, waist, 0.32, 0.6, 0.011);
      k.armorOn(TORSO, petrol, waist, 0, 0.15, [[-0.05, 0.1], [0.05, 0.1], [0.062, 0.03], [0.05, -0.05], [-0.05, -0.05], [-0.062, 0.03]], { ...BIG, lift: 0.018, thick: 0.018, bevel: 0.01 });
      // Brust wie ein X: oben zu den Schultern, unten zu den Rippen
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.09], [0.05, 0.1], [0.13, 0.142], [0.2, 0.11], [0.21, 0.07], [0.14, 0.02], [0.13, -0.03], [0.21, -0.09], [0.21, -0.14], [0.13, -0.14], [0.07, -0.19], [0, -0.19]], { ...BIG, lift: 0.02, thick: 0.02, bevel: 0.012 });
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.075], [0.044, 0.08], [0.066, 0.03], [0.062, -0.07], [0.04, -0.11], [0, -0.11]], { ...BIG, lift: 0.036, thick: 0.013, bevel: 0.009 });
      k.creases(TORSO, waist, 0, 0.44, [[0.07, 0.04], [0.11, 0.07], [0.19, 0.09]], 0.0615);
      k.creases(TORSO, waist, 0, 0.44, [[0.07, -0.07], [0.12, -0.09], [0.2, -0.12]], 0.0615);
      k.pair(TORSO, k.ink, waist, 0, 0.33, [[0.155, 0.01], [0.18, 0.0], [0.178, -0.022], [0.158, -0.016]], { ...LINE, lift: 0.0615 });
      const pill = q => k.oval(0, 0, 0.017 * q, 0.048 * q, 28);
      for (const [q, material, lift] of [[1.25, k.silver, 0.058], [1.06, k.ink, 0.0745], [0.95, k.glow, 0.0775]]) k.armorOn(TORSO, material, waist, 0, 0.43, pill(q), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      for (let i = 0; i < 6; i++) k.armorOn(TORSO, k.steel, waist, 0, 0.402 + i * 0.011, [[-0.008, 0.0015], [0.008, 0.0015], [0.008, -0.0015], [-0.008, -0.0015]], { lift: 0.074, thick: 0.0008, bevel: 0.0004 });
      // Vier Leitungen aus der Achsel
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) {
        const y = 0.462 - i * 0.017;
        rod(k, waist, [e * 0.215, y + 0.03, -0.1], [e * 0.145, y - 0.014, -0.146], 0.0068, k.chrome);
        k.solid(() => k.sphere(0.0095, 0.0095, 0.0095), k.steel, e * 0.145, y - 0.014, -0.146, waist);
      }
      // Kragen rund um den Kopf, hinten hoch
      k.solid(() => drum(k, [[0.12, -0.04], [0.16, -0.022], [0.172, 0.02], [0.166, 0.076], [0.161, 0.084], [0.155, 0.076], [0.158, 0.02], [0.11, -0.02]], 0.9), petrol, 0, 0.585, 0.022, waist, -0.32);
      back(k);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone } = k;
      roof(k, petrol, petrol);
      k.armorOn(round(0.116), bone, crown, s * k.side, -0.092, [[-0.13, 0.012], [0.13, 0.012], [0.12, -0.012], [-0.12, -0.012]], { lift: 0.014, thick: 0.009, bevel: 0.005, tier: 0 });
      wedgeArm(k, petrol);
      k.armorOn(upper, bone, shoulder, s * 0.5, -0.3, flip(k, s, [[-0.05, 0.02], [0.05, 0.02], [0.044, -0.02], [-0.044, -0.02]]), HIGH);
    },
    forearm(k) {
      const { s, elbow, petrol, bone, steel, zinc } = k;
      const X = s * 0.012;
      // Rohr mit Rillen, vorne ein weiter Teller
      k.solid(() => drum(k, [[0.04, 0.05], [0.07, 0.036], [0.08, 0.0], [0.082, -0.14], [0.076, -0.17], [0.05, -0.18]]), petrol, X, 0, 0, elbow);
      for (const y of [-0.03, -0.06, -0.09, -0.12]) k.solid(() => k.torus(0.082, 0.0055, Math.PI * 2).rotateX(Math.PI / 2), y === -0.09 ? bone : petrol, X, y, 0, elbow);
      k.solid(() => drum(k, [[0.05, -0.15], [0.085, -0.17], [0.13, -0.22], [0.146, -0.262], [0.146, -0.28], [0.136, -0.286]]), petrol, X, 0, 0, elbow);
      k.solid(() => k.tube(0.137, 0.1, 0.03, 32), petrol, X, -0.274, 0, elbow);
      k.solid(() => k.torus(0.112, 0.004, Math.PI * 2).rotateX(Math.PI / 2), k.ink, X, -0.289, 0, elbow);
      // Kugelgelenk mit Licht, umschließt die Faust
      k.solid(() => drum(k, [[0.066, -0.27], [0.07, -0.3], [0.068, -0.4], [0.06, -0.44], [0.044, -0.45]]), k.ink, X, 0, 0, elbow);
      for (const y of [-0.32, -0.42]) k.solid(() => k.torus(0.07, 0.006, Math.PI * 2).rotateX(Math.PI / 2), steel, X, y, 0, elbow);
      k.solid(() => k.tube(0.04, 0.04, 0.2, 24), k.glow, X, -0.356, 0, elbow);
      // Zwei Greifarme aus drei Gliedern
      for (const e of [-1, 1]) {
        const arm = (material, points, deep) => k.solid(() => k.plate(at(e, points), deep, 0.006), material, X, 0, 0, elbow);
        arm(steel, [[0.05, -0.34], [0.075, -0.32], [0.112, -0.36], [0.118, -0.42], [0.094, -0.43], [0.06, -0.4]], 0.06);
        arm(zinc, [[0.09, -0.4], [0.12, -0.4], [0.126, -0.5], [0.1, -0.53], [0.084, -0.5]], 0.044);
        arm(steel, [[0.086, -0.49], [0.124, -0.49], [0.116, -0.56], [0.06, -0.605], [0.036, -0.6], [0.076, -0.545]], 0.058);
        for (const [x, y] of [[0.1, -0.41], [0.106, -0.51]]) k.solid(() => k.tube(0.013, 0.013, 0.08, 14).rotateX(Math.PI / 2), k.ink, X + e * x, y, 0, elbow);
        rod(k, elbow, [X + e * 0.07, -0.3, -0.034], [X + e * 0.106, -0.48, -0.034], 0.0065, k.chrome);
      }
    },
  },

  // Peacemaker: Orange auf Graphit, breites Leuchtfeld, Ösenkästen, offene Kolben an der Taille
  mark36: {
    ...guard,
    torso(k) {
      const { waist, petrol, bone } = k;
      guard.waistline(k);
      k.cover(TORSO, bone, waist, 0.3, 0.6, 0.011);
      // Graphitbauch in drei Stufen
      for (const [y, w] of [[0.23, 0.072], [0.16, 0.062], [0.095, 0.054]]) k.armorOn(TORSO, bone, waist, 0, y, [[-w, 0.032], [w, 0.032], [w - 0.008, -0.03], [-w + 0.008, -0.03]], { ...BIG, lift: 0.016, thick: 0.016, bevel: 0.008 });
      k.creases(TORSO, waist, 0, 0.23, [[0.03, 0.026], [0.03, -0.024]], 0.0495);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.112], [0.05, 0.12], [0.12, 0.13], [0.19, 0.09], [0.2, 0.05], [0.14, 0.0], [0.1, -0.09], [0.07, -0.125], [0, -0.125]], { ...BIG, lift: 0.02, thick: 0.021, bevel: 0.013 });
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.09], [0.046, 0.09], [0.054, 0.0], [0.044, -0.084], [0, -0.084]], { ...BIG, lift: 0.036, thick: 0.013, bevel: 0.009 });
      const pane = (w, h, c = 0.012) => [[-w + c, h], [w - c, h], [w, h - c], [w, -h + c], [w - c, -h], [-w + c, -h], [-w, -h + c], [-w, h - c]];
      for (const [w, h, material, lift] of [[0.031, 0.062, k.silver, 0.0585], [0.025, 0.055, k.ink, 0.075], [0.022, 0.051, k.glow, 0.078]]) k.armorOn(TORSO, material, waist, 0, 0.452, pane(w, h), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      k.creases(TORSO, waist, 0, 0.44, [[0.06, 0.1], [0.08, 0.04], [0.18, 0.06]], 0.0635);
      k.creases(TORSO, waist, 0, 0.44, [[0.06, -0.04], [0.09, -0.03], [0.12, -0.03]], 0.0635);
      for (let i = 0; i < 4; i++) k.armorOn(TORSO, k.ink, waist, 0, 0.44 + i * 0.012, [[0.036, 0.003], [0.044, 0.003], [0.044, -0.003], [0.036, -0.003]], { ...LINE, lift: 0.0695 });
      // Graphitkästen an der Achsel mit Bolzen
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.04, -0.03], [-0.02, 0.05], [0.03, 0.04], [0.044, -0.02], [0.01, -0.06]]), 0.05, 0.009), bone, e * 0.172, 0.385, -0.105, waist, 0, e * -0.6);
        for (const [x, y] of [[0.0, 0.02], [0.012, -0.024]]) k.solid(() => k.tube(0.008, 0.008, 0.062, 12).rotateX(Math.PI / 2).translate(e * x, y, 0), k.steel, e * 0.172, 0.385, -0.105, waist, 0, e * -0.6);
        // Schwarzes Joch neben dem Hals, orange Kante
        k.solid(() => k.plate(at(e, [[-0.05, -0.05], [0.05, -0.05], [0.06, 0.02], [0.02, 0.05], [-0.034, 0.05]]), 0.06, 0.01), bone, e * 0.115, 0.592, -0.03, waist, -0.6, 0, e * -0.4);
        k.solid(() => k.plate(at(e, [[0.012, 0.03], [0.05, 0.012], [0.054, 0.024], [0.016, 0.044]]), 0.072, 0.003), petrol, e * 0.115, 0.592, -0.03, waist, -0.6, 0, e * -0.4);
      }
      back(k);
    },
    arm(k) {
      const { s, upper, shoulder, petrol, bone } = k;
      crate(k, petrol, bone, bone, bone);
      wedgeArm(k, petrol, bone);
      k.armorOn(upper, petrol, shoulder, s * 1.6, -0.22, flip(k, s, [[-0.03, 0.07], [0.04, 0.05], [0.03, 0.0], [0.045, -0.05], [-0.03, -0.06], [-0.01, 0.0]]), HIGH);
    },
    forearm(k) {
      const { s, elbow, lower, petrol, bone, silver } = k;
      gauntlet(dye(k, petrol), bone, null);
      k.cover(lower, bone, elbow, -0.3, -0.27, 0.016);
      // Silberne Schiene mit Zacken außen
      slab(k, bone, elbow, [[0.05, 0.02], [0.078, 0.0], [0.086, -0.08], [0.084, -0.22], [0.05, -0.25]], 0.075, 0, 0, 0, [0, 0, 0], 0.007);
      slab(k, silver, elbow, [[0.076, 0.012], [0.098, -0.02], [0.102, -0.09], [0.096, -0.21], [0.08, -0.23]], 0.055, 0, 0, 0, [0, 0, 0], 0.007);
      for (const y of [-0.06, -0.11, -0.16]) k.armorOn(lower, bone, elbow, s * 0.7, y, flip(k, s, [[-0.03, 0.012], [0.0, 0.02], [0.03, 0.008], [0.03, -0.014], [0.0, -0.006], [-0.03, -0.014]]), TOP);
    },
  },

  // Hammerhead: Tiefseeanzug in Seegrün, runde Druckschalen, dicke Unterarme mit Scheinwerfern, Noppen an den Stiefeln
  mark37: {
    hips(k) {
      const { petrol, body } = k;
      girdle(k, petrol, false);
      k.armorOn(PELVIS, petrol, body, 0, 0.0, [[-0.1, 0.1], [0.1, 0.1], [0.09, 0.04], [0.05, -0.06], [0.03, -0.11], [-0.03, -0.11], [-0.05, -0.06], [-0.09, 0.04]], { ...BIG, lift: 0.024, thick: 0.018, bevel: 0.012 });
      k.crease(PELVIS, body, 0, 0.03, [[-0.08, 0.03], [0, 0.01], [0.08, 0.03]], 0.0635);
      k.pair(PELVIS, k.seam, body, 0, 0.02, [[0.115, 0.05], [0.18, 0.05], [0.16, -0.03], [0.09, -0.04]], { ...HIGH, lift: 0.034 });
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.13], [0.07, 0.136], [0.15, 0.124], [0.215, 0.06], [0.225, -0.02], [0.17, -0.07], [0.09, -0.08], [0.04, -0.11], [0, -0.115]], { ...BIG, lift: 0.02, thick: 0.024, bevel: 0.015 });
      for (const [q, material, lift] of [[1.5, bone, 0.057], [1.24, k.steel, 0.063], [1.08, k.ink, 0.0795], [0.96, k.glow, 0.0825]]) k.armorOn(TORSO, material, waist, 0, 0.462, k.oval(0, 0, 0.026 * q, 0.031 * q, 26), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
      k.armorOn(TORSO, k.ink, waist, 0, 0.395, [[-0.003, 0.012], [0.003, 0.012], [0.003, -0.012], [-0.003, -0.012]], { ...LINE, lift: 0.0685 });
      for (const line of [[[0.03, 0.05], [0.05, 0.125]], [[0.044, 0.015], [0.1, 0.03], [0.21, 0.04]], [[0.034, -0.035], [0.06, -0.09]]]) k.creases(TORSO, waist, 0, 0.45, line, 0.0685);
      // Zwei ovale Löcher je Seite
      k.pair(TORSO, k.ink, waist, 0, 0.42, k.oval(0.12, 0.0, 0.011, 0.015, 16), { ...LINE, lift: 0.0685 });
      k.pair(TORSO, k.ink, waist, 0, 0.42, k.oval(0.152, 0.008, 0.011, 0.015, 16), { ...LINE, lift: 0.0685 });
      for (const e of [-1, 1]) {
        // Goldene Knäufe an den Schultern
        eyelet(k, waist, e * 0.155, 0.535, -0.142, 0.024, bone, bone);
        k.solid(() => k.tube(0.008, 0.008, 0.03, 12).rotateX(Math.PI / 2), k.steel, e * 0.155, 0.535, -0.142, waist);
        // Goldene Rippenplatte mit runder Luke
        k.armorOn(TORSO, bone, waist, e * 1.02, 0.31, k.mirror([[-0.09, 0.01], [-0.04, 0.05], [0.03, 0.06], [0.08, 0.03], [0.07, -0.03], [-0.0, -0.075], [-0.05, -0.05]], e), { ...BIG, lift: 0.02, thick: 0.017, bevel: 0.01 });
        k.armorOn(TORSO, k.ink, waist, e * 1.02, 0.316, k.oval(e * 0.016, 0, 0.034, 0.034, 22), { ...LINE, lift: 0.0565 });
        k.armorOn(TORSO, bone, waist, e * 1.02, 0.316, k.oval(e * 0.016, 0, 0.031, 0.031, 22), { lift: 0.049, thick: 0.007, bevel: 0.004, tier: 0 });
        rivets(k, TORSO, waist, e * 1.02, 0.316, k.oval(e * 0.016, 0, 0.0235, 0.0235, 10), k.ink, 0.0705, 0.0028);
        k.armorOn(TORSO, petrol, waist, e * 1.6, 0.42, k.mirror([[-0.06, 0.08], [0.06, 0.1], [0.06, -0.05], [-0.04, -0.04]], e), { ...FLAT, thick: 0.015, bevel: 0.01 });
        k.armorOn(TORSO, bone, waist, e * 0.95, 0.12, [[-0.02, 0.022], [0.016, 0.026], [0.012, -0.024], [-0.012, -0.02]], TOP);
        rivets(k, TORSO, waist, e * 0.95, 0.12, [[-0.008, 0.01], [0.006, 0.012], [0.0, -0.01]], k.ink, 0.0525, 0.0026);
      }
      // Glatter Bauch, die Platten laufen rund um die Mitte
      k.armorOn(TORSO, petrol, waist, 0, 0.27, [[-0.05, 0.06], [0.05, 0.06], [0.07, 0.01], [0.036, -0.06], [-0.036, -0.06], [-0.07, 0.01]], { ...BIG, thick: 0.017, bevel: 0.01 });
      k.armorOn(TORSO, petrol, waist, 0, 0.1, [[-0.044, 0.1], [0.044, 0.1], [0.08, 0.05], [0.09, -0.08], [-0.09, -0.08], [-0.08, 0.05]], { ...BIG, thick: 0.017, bevel: 0.01 });
      for (const y of [0.225, 0.145, 0.06]) k.pair(TORSO, petrol, waist, 0, y, [[0.09, 0.034], [0.16, 0.05], [0.31, 0.05], [0.31, -0.022], [0.17, -0.02], [0.098, -0.036]], { ...FLAT, thick: 0.015, bevel: 0.009 });
      // Druckkragen, hinten hochgezogen
      k.solid(() => drum(k, [[0.108, -0.03], [0.15, -0.016], [0.158, 0.014], [0.153, 0.05], [0.142, 0.058], [0.133, 0.05], [0.138, 0.01], [0.1, -0.012]], 0.92), petrol, 0, 0.592, 0.016, waist, -0.26);
      for (const e of [-1, 1]) k.solid(() => k.plate(at(e, [[-0.02, -0.06], [0.016, -0.05], [0.022, 0.03], [-0.006, 0.05]]), 0.03, 0.006), bone, e * 0.13, 0.57, -0.095, waist, -0.7, 0, e * -0.45);
      back(k);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone } = k;
      k.solid(() => drum(k, [[0.002, 0.114], [0.05, 0.106], [0.094, 0.078], [0.118, 0.03], [0.124, -0.03], [0.12, -0.08], [0.104, -0.1]], 1.04), petrol, 0, 0.004, 0, crown);
      k.solid(() => k.torus(0.118, 0.006, Math.PI * 2).rotateX(Math.PI / 2), petrol, 0, -0.078, 0, crown);
      k.crease(round(0.126), crown, s * k.side, -0.02, [[-0.16, 0.0], [0, 0.02], [0.16, 0.0]], 0.003);
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.016);
      k.armorOn(upper, petrol, shoulder, s * 0.9, -0.17, flip(k, s, [[-0.09, 0.07], [0.09, 0.07], [0.1, 0.0], [0.06, -0.07], [-0.06, -0.07], [-0.1, 0.0]]), { ...BIG, lift: 0.02, thick: 0.017, bevel: 0.012 });
      k.armorOn(upper, bone, shoulder, s * 0.8, -0.28, flip(k, s, [[-0.09, 0.034], [0.0, 0.05], [0.09, 0.034], [0.08, -0.024], [0.0, -0.01], [-0.08, -0.024]]), { ...FLAT, lift: 0.024, thick: 0.013 });
      rivets(k, upper, shoulder, s * 0.8, -0.28, flip(k, s, [[-0.06, 0.012], [0.0, 0.03], [0.06, 0.012]]), k.ink, 0.0515, 0.0035);
      disc(k, 0.028, shoulder, s * 0.064, -0.325, -0.004, true, petrol, bone);
    },
    forearm(k) {
      const { s, elbow, petrol, bone } = k;
      k.solid(() => drum(k, [[0.04, 0.055], [0.076, 0.046], [0.098, 0.01], [0.112, -0.06], [0.118, -0.16], [0.116, -0.28], [0.108, -0.34], [0.094, -0.352], [0.076, -0.346]]), petrol, 0, 0, 0, elbow);
      k.solid(() => drum(k, [[0.102, 0.012], [0.111, 0.006], [0.116, -0.012], [0.112, -0.026], [0.104, -0.03]]), bone, 0, 0, 0, elbow);
      // Stirnseite aus Bronze mit fünf Scheinwerfern, die Finger greifen aus der Mitte
      k.solid(() => k.tube(0.106, 0.1, 0.02, 32), bone, 0, -0.35, 0, elbow);
      k.solid(() => k.tube(0.056, 0.056, 0.024, 24), k.ink, 0, -0.351, 0, elbow);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + 0.3;
        const [x, z] = [Math.cos(a) * 0.08, Math.sin(a) * 0.08];
        k.solid(() => k.tube(0.017, 0.017, 0.026, 16), k.steel, x, -0.352, z, elbow);
        k.solid(() => k.tube(0.013, 0.013, 0.03, 16), k.glow, x, -0.353, z, elbow);
      }
      const shell = round(0.117);
      k.armorOn(shell, bone, elbow, s * k.side, -0.16, flip(k, s, [[-0.06, 0.09], [0.06, 0.09], [0.075, 0.0], [0.05, -0.14], [-0.05, -0.14], [-0.075, 0.0]]), { lift: 0.002, thick: 0.012, bevel: 0.007, tier: 0 });
      k.crease(shell, elbow, s * k.side, -0.16, [[-0.066, 0.03], [0, 0.044], [0.066, 0.03]], 0.0225);
      for (const [turn, y] of [[0, -0.1], [0, -0.2], [2.4, -0.12], [2.4, -0.24]]) k.solid(() => k.tube(0.007, 0.009, 0.022, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.122).rotateY(-s * turn), petrol, 0, y, 0, elbow);
      k.armorOn(shell, k.ink, elbow, 0, -0.15, k.strip([[-0.02, 0.03], [0.02, 0.03], [0.02, -0.03], [-0.02, -0.03], [-0.02, 0.028]], 0.0016), { lift: 0.0015, thick: 0.001, bevel: 0.0006 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.014);
      k.armorOn(upper, petrol, hip, s * 0.55, -0.1, flip(k, s, [[-0.1, 0.02], [-0.04, 0.07], [0.07, 0.075], [0.11, 0.02], [0.1, -0.05], [0.0, -0.03], [-0.09, -0.05]]), { ...BIG, lift: 0.022, thick: 0.018, bevel: 0.012 });
      k.armorOn(upper, k.ink, hip, s * 0.75, -0.085, flip(k, s, [[-0.014, 0.014], [0.012, 0.018], [0.008, -0.014], [-0.008, -0.012]]), { ...LINE, lift: 0.0615 });
      // Goldener Schenkelschild mit Mittelrille
      k.armorOn(upper, bone, hip, s * 0.35, -0.265, flip(k, s, [[-0.056, 0.05], [-0.026, 0.105], [0.03, 0.115], [0.064, 0.06], [0.074, -0.06], [0.05, -0.11], [-0.05, -0.11], [-0.07, -0.06]]), { ...BIG, lift: 0.022, thick: 0.019, bevel: 0.013 });
      k.crease(upper, hip, s * 0.35, -0.265, [[0, 0.06], [0, -0.05]], 0.0635, 0.004);
      k.armorOn(upper, petrol, hip, s * 1.5, -0.24, flip(k, s, [[-0.04, 0.09], [0.05, 0.1], [0.05, -0.1], [-0.03, -0.12]]), { ...FLAT, thick: 0.017, bevel: 0.011 });
      for (const y of [-0.2, -0.29]) k.solid(() => k.tube(0.007, 0.009, 0.05, 12).rotateZ(Math.PI / 2), petrol, s * 0.108, y, -0.01, hip);
      disc(k, 0.024, hip, s * 0.082, -0.385, -0.012, true, bone, bone);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.02);
      // Dicke runde Kniekappe, darunter ein Kragen
      k.armorOn(lower, petrol, knee, 0, 0.0, [[-0.05, 0.066], [0.05, 0.066], [0.07, 0.03], [0.068, -0.05], [0.04, -0.074], [-0.04, -0.074], [-0.068, -0.05], [-0.07, 0.03]], { ...BIG, lift: 0.026, thick: 0.024, bevel: 0.017 });
      k.armorOn(lower, petrol, knee, 0, -0.12, [[-0.1, 0.06], [-0.05, 0.03], [0.05, 0.03], [0.1, 0.06], [0.1, -0.01], [0.05, -0.04], [-0.05, -0.04], [-0.1, -0.01]], { ...BIG, lift: 0.026, thick: 0.018, bevel: 0.011 });
      k.pair(lower, k.ink, knee, 0, -0.115, k.strip([[0.05, 0.012], [0.07, 0.02], [0.066, 0.002], [0.05, 0.012]], 0.002), { ...LINE, lift: 0.0645 });
      k.armorOn(lower, petrol, knee, 0, -0.3, [[-0.06, 0.12], [0.06, 0.12], [0.056, 0.0], [0.05, -0.1], [-0.05, -0.1], [-0.056, 0.0]], { ...FLAT, lift: 0.024, thick: 0.014, bevel: 0.01 });
      k.crease(lower, knee, 0, -0.3, [[-0.054, 0.02], [0, 0.0], [0.054, 0.02]], 0.0575);
      for (const e of [-1, 1]) k.armorOn(lower, petrol, knee, e * 1.55, -0.24, k.mirror([[-0.06, 0.09], [0.05, 0.11], [0.08, 0.0], [0.05, -0.15], [-0.05, -0.15], [-0.07, 0.0]], e), { ...FLAT, lift: 0.024, thick: 0.017, bevel: 0.011 });
      disc(k, 0.03, knee, s * 0.088, 0.0, 0.0, true, bone, petrol);
      k.solid(() => k.tube(0.007, 0.009, 0.05, 12).rotateZ(Math.PI / 2), petrol, s * 0.1, -0.13, 0, knee);
    },
    boot(k) {
      const { ankle, petrol, bone, s } = k;
      boots(k, false);
      k.solid(() => k.sphere(0.078, 0.056, 0.092), petrol, 0, -0.088, -0.128, ankle);
      disc(k, 0.024, ankle, s * 0.058, -0.01, 0.0, true, bone, petrol);
      // Noppen wie an einem Taucherschuh
      for (const [x, y, z] of [[-0.05, -0.058, -0.16], [0, -0.05, -0.185], [0.05, -0.058, -0.16], [-0.036, -0.03, -0.11], [0.036, -0.03, -0.11], [-0.03, 0.016, -0.076], [0.03, 0.016, -0.076]]) k.solid(() => k.tube(0.0065, 0.0095, 0.032, 12), petrol, x, y, z, ankle, -0.6, 0, -x * 6);
    },
  },
};
