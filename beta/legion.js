// Teile der Anzüge Mark 8 bis 14, jeder nach seinem Vorbild. Aufbau und Werkzeuge (k) wie in fruehe.js
import { BOOT, PELVIS, TORSO, round } from './anatomie.js';
import { BEHIND, BIG, FLAT, HIGH, LINE, arc, back, bigCap, boots, disc, hipDiscs, path, rivets, seatPlates, tallShin } from './fruehe.js';

export const TOP = { lift: 0.034, thick: 0.005, bevel: 0.004, tier: 0 }; // dritte Lage
export const calf = (k, material = k.petrol) => k.armorOn(k.upper, material, k.hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
export const at = (e, points) => points.map(([x, y]) => [x * e, y]);

// Reaktor tief in einem runden Schacht
export const well = (k, y, r, up, rim = k.petrol) => {
  for (const [q, material, lift] of [[1.62, k.ink, up + 0.0055], [1.5, rim, up - 0.003]]) k.armorOn(TORSO, material, k.waist, 0, y, k.oval(0, 0, r * 0.85 * q, r * q, 24), { lift, thick: 0.002, bevel: 0.0015, tier: 0 });
  arc(k, y, r, up + 0.011);
};
// Strahlen im Reaktor: dunkle Speichen auf dem Licht
export const spokes = (k, y, r, lift, n = 8) => {
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    k.armorOn(TORSO, k.steel, k.waist, 0, y, k.strip([[Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.45], [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.92]], 0.0016), { lift, thick: 0.0008, bevel: 0.0005, tier: 0 });
  }
};
// Klammern am Kragen, wie ein A geschnitten
export const clamps = (k, material, base = k.petrol) => {
  for (const e of [-1, 1]) {
    k.solid(() => k.plate(at(e, [[-0.034, -0.045], [0.032, -0.045], [0.03, 0.036], [-0.012, 0.044]]), 0.05, 0.007), base, e * 0.108, 0.606, -0.028, k.waist, -0.45, 0, e * -0.4);
    k.solid(() => k.plate(at(e, [[-0.024, -0.05], [-0.01, -0.05], [-0.006, -0.024], [0.008, -0.024], [0.012, -0.05], [0.024, -0.05], [0.018, 0.012], [-0.014, 0.012]]), 0.056, 0.004), material, e * 0.106, 0.605, -0.036, k.waist, -0.45, 0, e * -0.4);
  }
};
// Schultern: kantige Kappe mit Knick statt der glatten Kuppel
export const cap = (k, flare, edge = null) => {
  const { s, crown } = k;
  bigCap(k, flare);
  k.armorOn(round(0.116), k.petrol, crown, s * k.side, -0.04, k.mirror([[-0.13, 0.03], [-0.05, 0.05], [0.06, 0.046], [0.13, 0.02], [0.12, -0.034], [0.04, -0.05], [-0.06, -0.046], [-0.12, -0.03]], s), { lift: 0.006, thick: 0.008, bevel: 0.006, tier: 0 });
  if (edge) k.armorOn(round(0.116), edge, crown, s * k.side, -0.04, k.mirror(k.strip([[-0.12, -0.036], [-0.06, -0.052], [0.04, -0.056], [0.12, -0.04]], 0.004), s), { lift: 0.008, thick: 0.007, bevel: 0.003, tier: 0 });
};
// Oberarm mit Keilplatte außen
export const wedgeArm = (k, wedge, base = k.petrol) => {
  const { upper, shoulder, s } = k;
  k.cover(upper, base, shoulder, -0.335, 0, 0.01);
  k.armorOn(upper, wedge, shoulder, s * 0.55, -0.19, k.mirror([[-0.05, 0.05], [-0.02, 0.09], [0.05, 0.09], [0.066, 0.04], [0.05, -0.05], [0.01, -0.095], [-0.03, -0.085], [-0.02, -0.03]], s), { ...FLAT, thick: 0.009 });
  k.crease(upper, shoulder, s * 0.55, -0.19, k.mirror([[-0.014, 0.02], [0.02, 0.0], [0.058, 0.02]], s), 0.0375);
  k.armorOn(upper, k.ink, shoulder, s * 0.55, -0.19, k.mirror([[0.022, 0.07], [0.036, 0.07], [0.036, 0.048], [0.022, 0.048]], s), { ...LINE, lift: 0.0375 });
  k.armorOn(upper, base, shoulder, s * 1.7, -0.19, [[-0.05, 0.08], [0.05, 0.08], [0.045, -0.08], [-0.045, -0.08]], FLAT);
  disc(k, 0.024, shoulder, s * 0.056, -0.325, -0.004, true);
};
// Unterarm mit langer Außenschale; block = Aufsatz vor dem Handgelenk
export const gauntlet = (k, block = null, stripe = null) => {
  const { lower, elbow, s, side, petrol } = k;
  k.armorOn(lower, petrol, elbow, s * side, -0.125, k.mirror([[-0.055, 0.08], [0.0, 0.12], [0.056, 0.11], [0.068, 0.02], [0.05, -0.09], [-0.045, -0.09], [-0.064, 0.0]], s), { ...BIG, thick: 0.015 });
  k.crease(lower, elbow, s * side, -0.125, k.mirror([[-0.05, 0.03], [0.0, 0.05], [0.012, 0.0], [0.03, -0.08]], s), 0.0465);
  k.armorOn(lower, petrol, elbow, -s * 0.4, -0.15, [[-0.04, 0.08], [0.04, 0.08], [0.03, -0.08], [-0.03, -0.08]], FLAT);
  k.armorOn(lower, block ?? petrol, elbow, s * side, -0.235, k.mirror([[-0.05, 0.03], [0.0, 0.05], [0.055, 0.034], [0.062, -0.04], [0.0, -0.066], [-0.052, -0.045]], s), { ...FLAT, lift: 0.022, thick: block ? 0.014 : 0.009, bevel: 0.006 });
  if (stripe) k.cover(lower, stripe, elbow, -0.058, -0.036, 0.015);
};
// Schuppen am Bauch als V, w = halbe Breite der Mitte
export const scales = (k, material, w, rows, drop, side = k.petrol) => {
  for (const [i, y] of rows.entries()) {
    const h = i + 1 < rows.length ? (y - rows[i + 1]) * 0.5 - 0.002 : 0.026;
    k.armorOn(TORSO, material, k.waist, 0, y, [[-w, h + drop], [0, h - drop * 0.2], [w, h + drop], [w - 0.004, -h + drop], [0, -h - drop * 0.2], [-w + 0.004, -h + drop]], { ...FLAT, thick: 0.009 });
    if (side) k.pair(TORSO, side, k.waist, 0, y, [[w + 0.005, h + drop], [w + 0.08, h + drop + 0.02], [0.31, h + drop + 0.01], [0.31, -h + drop + 0.012], [w + 0.08, -h + drop + 0.022], [w, -h + drop]], FLAT);
  }
};
export const bolts = (k, material, x, rows) => { for (const y of rows) { k.pair(TORSO, material, k.waist, 0, y, [[x - 0.01, 0.012], [x + 0.008, 0.016], [x + 0.012, 0], [x + 0.002, -0.014], [x - 0.008, -0.008]], TOP); k.pair(TORSO, k.ink, k.waist, 0, y, k.oval(x + 0.001, 0.002, 0.0035, 0.0035, 8), { ...LINE, lift: 0.0552 }); } };
// Hüfte: Schurz mit Leistenplatten
export const girdle = (k, material = k.petrol, discs = true) => {
  k.cover(PELVIS, material, k.body, -0.11, 0.1, 0.011);
  k.armorOn(PELVIS, material, k.body, 0, 0, [[-0.1, 0.09], [-0.03, 0.074], [0.03, 0.074], [0.1, 0.09], [0.074, 0.02], [0.034, -0.118], [-0.034, -0.118], [-0.074, 0.02]], { ...FLAT, thick: 0.01 });
  k.creases(PELVIS, k.body, 0, 0, [[0.064, 0.05], [0.03, 0.0], [0.0, -0.008]], 0.039);
  k.pair(PELVIS, material, k.body, 0, 0.03, [[0.106, 0.064], [0.2, 0.07], [0.216, 0.0], [0.17, -0.05], [0.13, -0.056], [0.084, 0.0]], FLAT);
  if (discs) hipDiscs(k);
  seatPlates(k, material);
};
// Schienbein mit langem Schild, slot = dunkler Schlitz darin
export const shieldShin = (k, cap, shield) => {
  const { lower, knee, petrol } = k;
  k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
  k.armorOn(lower, cap, knee, 0, -0.005, [[-0.042, 0.062], [0.042, 0.062], [0.054, 0.016], [0.04, -0.05], [0.016, -0.066], [-0.016, -0.066], [-0.04, -0.05], [-0.054, 0.016]], BIG);
  k.armorOn(lower, shield, knee, 0, -0.24, [[-0.056, 0.15], [-0.02, 0.166], [0.02, 0.166], [0.056, 0.15], [0.05, 0.04], [0.02, -0.12], [0.014, -0.16], [-0.014, -0.16], [-0.02, -0.12], [-0.05, 0.04]], { ...FLAT, thick: 0.01 });
  k.armorOn(lower, k.ink, knee, 0, -0.2, [[-0.006, 0.03], [0.006, 0.03], [0.004, -0.03], [-0.004, -0.03]], { ...LINE, lift: 0.039 });
  for (const e of [-1, 1]) {
    k.armorOn(lower, petrol, knee, e * 1.5, -0.2, k.mirror([[-0.05, 0.08], [-0.02, 0.13], [0.05, 0.14], [0.08, 0.06], [0.076, -0.08], [0.036, -0.19], [-0.03, -0.18], [-0.05, -0.05]], e), { ...FLAT, thick: 0.013, bevel: 0.008 });
    k.crease(lower, knee, e * 1.5, -0.2, k.mirror([[-0.04, 0.02], [0.02, -0.02], [0.03, -0.16]], e), 0.0435);
  }
};
export const instep = (k, material) => k.armorOn(BOOT, material, k.ankle, 0, 0.0, [[-0.03, 0.05], [0.03, 0.05], [0.05, -0.008], [0.03, -0.026], [-0.03, -0.026], [-0.05, -0.008]], { lift: 0.02, thick: 0.007, bevel: 0.004, tier: 0 });
const fin = (k, points, x, y, z, ry, rz, material) => k.solid(() => k.plate(points, 0.014, 0.005).rotateY(Math.PI / 2), material, x, y, z, k.waist, 0, ry, rz);

export const LEGION = {
  // Goldene Rückenklappen hinter den Schultern, Goldstreifen unter der Brust
  mark8: {
    hips: k => girdle(k),
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.cover(TORSO, bone, waist, 0.56, 0.604, 0.014);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.118], [0.05, 0.13], [0.13, 0.146], [0.205, 0.112], [0.22, 0.05], [0.17, -0.03], [0.1, -0.1], [0.04, -0.165], [0, -0.178]], { ...BIG, thick: 0.015, bevel: 0.009 });
      k.creases(TORSO, waist, 0, 0.44, [[0.055, 0.12], [0.09, 0.05], [0.07, -0.06], [0.03, -0.15]], 0.0478);
      k.creases(TORSO, waist, 0, 0.44, [[0.09, 0.05], [0.2, 0.06]], 0.0478);
      well(k, 0.45, 0.036, 0.0425); spokes(k, 0.45, 0.036, 0.0665);
      for (let i = 0; i < 2; i++) k.pair(TORSO, bone, waist, 0, 0.36 - i * 0.028, [[0.115 - i * 0.022, -0.045], [0.2, 0.052], [0.222, 0.05], [0.128 - i * 0.022, -0.058]], FLAT);
      k.pair(TORSO, petrol, waist, 0, 0.36, [[0.236, 0.1], [0.33, 0.1], [0.33, -0.07], [0.15, -0.09]], FLAT);
      scales(k, petrol, 0.07, [0.215, 0.155, 0.095, 0.04], 0.026);
      bolts(k, bone, 0.09, [0.215, 0.12]);
      clamps(k, bone); back(k);
      for (const e of [-1, 1]) {
        fin(k, [[0.0, 0.0], [0.03, 0.07], [0.12, 0.13], [0.24, 0.15], [0.3, 0.13], [0.2, 0.09], [0.12, 0.02], [0.06, -0.03]].map(([z, y]) => [-z, y]), e * 0.105, 0.51, 0.13, e * 0.4, e * -0.25, bone);
        k.solid(() => k.box(0.03, 0.05, 0.05), k.steel, e * 0.1, 0.5, 0.15, waist);
      }
    },
    arm(k) { cap(k, 0.008); wedgeArm(k, k.bone); },
    forearm: k => gauntlet(k, k.silver),
    thigh(k) {
      const { upper, hip, s, petrol, bone, silver } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.1, -0.17, k.mirror([[-0.07, 0.1], [0.04, 0.13], [0.05, 0.0], [0.03, -0.14], [-0.05, -0.14]], s), FLAT);
      k.armorOn(upper, silver, hip, s * 1.15, -0.13, k.mirror([[-0.034, 0.06], [0.034, 0.07], [0.034, -0.05], [-0.034, -0.05]], s), FLAT);
      k.armorOn(upper, bone, hip, s * 0.85, -0.265, k.mirror([[-0.045, 0.07], [0.05, 0.07], [0.056, -0.03], [0.03, -0.07], [-0.02, -0.08], [-0.05, -0.04]], s), { ...FLAT, lift: 0.018, thick: 0.013, bevel: 0.008 });
      k.crease(upper, hip, s * 0.85, -0.265, k.mirror([[-0.03, 0.06], [-0.026, -0.05]], s), 0.0475);
      calf(k);
    },
    shin(k) { tallShin(k, k.petrol, k.bone); for (let i = 0; i < 4; i++) k.crease(k.lower, k.knee, 0, -0.2 - i * 0.05, [[-0.034, 0.012], [0, 0], [0.034, 0.012]]); },
    boot(k) { boots(k, true); k.solid(() => k.sphere(0.036, 0.03, 0.04), k.bone, 0, -0.09, -0.172, k.ankle); },
  },

  // Dunkles Rot: große runde Brust, goldene Kiemen, weißgoldene Leiste, lange goldene Schienbeine
  mark9: {
    hips: k => girdle(k),
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.116], [0.06, 0.128], [0.13, 0.13], [0.19, 0.09], [0.2, 0.02], [0.17, -0.06], [0.11, -0.112], [0.05, -0.13], [0, -0.132]], { ...BIG, thick: 0.017, bevel: 0.009 });
      well(k, 0.462, 0.038, 0.0455);
      for (const line of [[[0.035, 0.06], [0.04, 0.11]], [[0.056, 0.02], [0.12, 0.05], [0.18, 0.05]], [[0.045, -0.05], [0.08, -0.1]]]) k.creases(TORSO, waist, 0, 0.46, line, 0.051);
      for (let i = 0; i < 3; i++) k.pair(TORSO, i === 1 ? petrol : bone, waist, 0, 0.375 - i * 0.03, [[0.13 + i * 0.004, -0.05], [0.215, 0.03], [0.238, 0.026], [0.15 + i * 0.004, -0.066]], i === 1 ? HIGH : FLAT);
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.245, 0.09], [0.33, 0.1], [0.33, -0.1], [0.262, -0.11], [0.25, 0]], FLAT);
      for (const [y, h] of [[0.275, 0.034], [0.202, 0.034], [0.13, 0.034], [0.06, 0.03]]) {
        k.armorOn(TORSO, petrol, waist, 0, y, [[-0.105, h + 0.004], [0.105, h + 0.004], [0.1, -h + 0.006], [0.03, -h], [-0.03, -h], [-0.1, -h + 0.006]], { ...FLAT, thick: 0.01 });
        k.pair(TORSO, petrol, waist, 0, y, [[0.112, h + 0.002], [0.3, h + 0.02], [0.3, -h + 0.024], [0.106, -h + 0.006]], FLAT);
      }
      for (let i = 0; i < 3; i++) k.pair(TORSO, bone, waist, 0, 0.226 - i * 0.022, k.strip([[0.13, 0], [0.18, 0.006], [0.23, 0.02]], 0.0032), HIGH);
      clamps(k, k.silver, k.slate); back(k);
    },
    arm(k) { cap(k, 0.004); wedgeArm(k, k.bone); },
    forearm: k => gauntlet(k, null, k.slate),
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.3, -0.075, k.mirror([[-0.06, 0.03], [0.02, 0.066], [0.12, 0.05], [0.13, -0.02], [0.0, -0.035], [-0.07, -0.02]], s), { ...FLAT, lift: 0.018, thick: 0.012 });
      k.crease(upper, hip, s * 0.3, -0.075, k.mirror([[-0.04, 0.026], [0.02, 0.01], [0.12, 0.018]], s), 0.0465);
      k.armorOn(upper, petrol, hip, s * 0.25, -0.225, k.mirror([[-0.07, 0.09], [0.0, 0.1], [0.08, 0.1], [0.09, 0.0], [0.06, -0.12], [-0.05, -0.12], [-0.075, 0.0]], s), { ...FLAT, thick: 0.012, bevel: 0.008 });
      for (const x of [-0.016, 0.0, 0.016]) k.crease(upper, hip, s * 0.55, -0.22, k.mirror([[x, 0.07], [x * 0.8, -0.08]], s), 0.0425, 0.0016);
      k.armorOn(upper, petrol, hip, s * 1.5, -0.22, k.mirror([[-0.04, 0.1], [0.045, 0.1], [0.04, -0.12], [-0.03, -0.14]], s), FLAT);
      calf(k);
    },
    shin: k => shieldShin(k, k.petrol, k.bone),
    boot(k) { boots(k, false); instep(k, k.bone); },
  },

  // Eiförmiger Brustpanzer mit Nieten, zwei goldene Luken an den Rippen, offene Knöchel
  mark10: {
    hips(k) {
      girdle(k);
      k.pair(PELVIS, k.bone, k.body, 0, 0.07, [[0.12, 0.02], [0.156, 0.024], [0.138, -0.022]], TOP);
      rivets(k, PELVIS, k.body, 0, 0.07, [[-0.138, 0.008], [0.138, 0.008]], k.ink, 0.0565, 0.004);
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      const egg = [[0, 0.142], [0.06, 0.138], [0.13, 0.11], [0.18, 0.05], [0.19, -0.02], [0.15, -0.09], [0.09, -0.15], [0.064, -0.215], [0, -0.225]];
      k.pair(TORSO, petrol, waist, 0, 0.445, egg, { ...BIG, lift: 0.018, thick: 0.02, bevel: 0.01 });
      for (const [r, material, lift] of [[1.7, k.ink, 0.0605], [1.6, petrol, 0.0485]]) k.armorOn(TORSO, material, waist, 0, 0.45, k.oval(0, 0, 0.026 * r, 0.036 * r, 24), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      for (const [r, material, lift] of [[1.18, k.silver, 0.0525], [1.06, k.ink, 0.0668], [0.96, k.glow, 0.0695]]) k.armorOn(TORSO, material, waist, 0, 0.45, k.oval(0, 0, 0.026 * r, 0.036 * r, 24), { lift, thick: 0.002, bevel: 0.0015, tier: 0 });
      rivets(k, TORSO, waist, 0, 0.45, k.oval(0, 0, 0.036, 0.0495, 10), k.steel, 0.0655, 0.0028);
      // Strahlenförmige Fugen
      for (const line of [[[0.026, 0.05], [0.05, 0.125]], [[0.046, 0.02], [0.17, 0.05]], [[0.044, -0.024], [0.17, -0.07]], [[0.022, -0.055], [0.07, -0.13]]]) k.creases(TORSO, waist, 0, 0.45, line, 0.061);
      k.crease(TORSO, waist, 0, 0.45, [[-0.08, -0.145], [0.08, -0.145]], 0.061);
      k.armorOn(TORSO, k.ink, waist, 0, 0.38, [[-0.004, 0.012], [0.004, 0.012], [0.004, -0.02], [-0.004, -0.02]], { ...LINE, lift: 0.061 });
      rivets(k, TORSO, waist, 0, 0.445, [-1, 1].flatMap(e => at(e, [[0.112, 0.105], [0.15, 0.07], [0.172, 0.02], [0.168, -0.035], [0.14, -0.08], [0.056, -0.165], [0.05, -0.205]])), bone, 0.0605, 0.004);
      // Runde Luken mit Nietenkranz
      for (const e of [-1, 1]) {
        k.armorOn(TORSO, bone, waist, e * 1.02, 0.315, k.mirror([[-0.07, -0.05], [-0.03, 0.03], [0.02, 0.064], [0.07, 0.05], [0.08, 0.0], [0.03, -0.056], [-0.04, -0.084]], e), { ...FLAT, thick: 0.012, bevel: 0.008 });
        k.armorOn(TORSO, k.ink, waist, e * 1.02, 0.325, k.oval(e * 0.024, 0, 0.036, 0.036, 20), { ...LINE, lift: 0.0425 });
        k.armorOn(TORSO, bone, waist, e * 1.02, 0.325, k.oval(e * 0.024, 0, 0.033, 0.033, 20), { lift: 0.032, thick: 0.004, bevel: 0.003, tier: 0 });
        rivets(k, TORSO, waist, e * 1.02, 0.325, k.oval(e * 0.024, 0, 0.026, 0.026, 10), k.steel, 0.0498, 0.0026);
        k.armorOn(TORSO, petrol, waist, e * 1.5, 0.42, k.mirror([[-0.05, 0.06], [0.05, 0.08], [0.05, -0.06], [-0.02, -0.05]], e), FLAT);
        for (const y of [0.4, 0.43]) k.solid(() => k.tube(0.007, 0.007, 0.03, 10).rotateZ(Math.PI / 2), bone, e * 0.17, y, -0.128, waist, 0, e * -0.7);
      }
      for (let i = 0; i < 5; i++) {
        const y = 0.196 - i * 0.04;
        k.armorOn(TORSO, petrol, waist, 0, y, [[-0.074, 0.024], [0, 0.012], [0.074, 0.024], [0.07, -0.01], [0, -0.022], [-0.07, -0.01]], { ...FLAT, thick: 0.01 });
        k.pair(TORSO, petrol, waist, 0, y, [[0.08, 0.024], [0.16, 0.05], [0.3, 0.05], [0.3, 0.018], [0.16, 0.016], [0.076, -0.01]], FLAT);
      }
      // Goldene Bögen vom Hals zur Achsel
      k.pair(TORSO, bone, waist, 0, 0.555, k.strip([[0.085, 0.045], [0.118, 0.02], [0.13, -0.02], [0.17, -0.05]], 0.008), { ...FLAT, lift: 0.024 });
      back(k);
    },
    arm(k) { bigCap(k, 0.01); k.crease(round(0.116), k.crown, k.s * k.side, -0.02, [[-0.15, 0.01], [0, 0.03], [0.15, 0.01]], 0.0055); wedgeArm(k, k.bone); },
    forearm(k) { gauntlet(k); rivets(k, k.lower, k.elbow, k.s * k.side, -0.125, [[-0.03, 0.07], [0.03, 0.08], [0.036, -0.07], [-0.03, -0.07]], k.bone, 0.0465, 0.004); },
    thigh(k) {
      const { upper, hip, s, petrol, bone, silver } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.45, -0.2, k.mirror([[-0.05, 0.12], [0.03, 0.16], [0.07, 0.13], [0.07, 0.0], [0.046, -0.07], [0.05, -0.17], [-0.03, -0.18], [-0.04, -0.06], [-0.066, 0.0]], s), { ...FLAT, thick: 0.013, bevel: 0.008 });
      k.crease(upper, hip, s * 0.45, -0.2, k.mirror([[0.02, 0.14], [0.026, 0.0], [0.0, -0.06], [0.0, -0.16]], s), 0.0435);
      k.crease(upper, hip, s * 0.45, -0.2, k.mirror([[-0.036, -0.06], [0.044, -0.07]], s), 0.0435);
      k.armorOn(upper, petrol, hip, s * 1.5, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], s), FLAT);
      for (let i = 0; i < 6; i++) k.solid(() => k.torus(0.013, 0.0045, Math.PI * 2).rotateX(Math.PI / 2), silver, s * 0.088, -0.34 - i * 0.012, 0.0, hip);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.38, -0.03, 0.011);
      k.cover(lower, k.tech, knee, -0.47, -0.36, 0.008);
      // Kniekeil in Gold, steht spitz vor
      k.armorOn(lower, bone, knee, 0, -0.04, [[-0.044, 0.09], [0.044, 0.09], [0.056, 0.03], [0.04, -0.03], [0.02, -0.12], [-0.02, -0.12], [-0.04, -0.03], [-0.056, 0.03]], { ...BIG, thick: 0.016, bevel: 0.009 });
      k.crease(lower, knee, 0, -0.04, [[-0.05, 0.03], [0, 0.012], [0.05, 0.03]], 0.0475);
      k.solid(() => k.plate([[0, 0.05], [0.026, 0.02], [0.012, -0.05], [0, -0.06]].map(([z, y]) => [z, y]), 0.03, 0.006).rotateY(Math.PI / 2), bone, 0, -0.02, -0.102, knee);
      disc(k, 0.034, knee, s * 0.075, 0.0, 0.0, true, k.steel, k.slate);
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 1.35, -0.2, k.mirror([[-0.06, 0.1], [0.0, 0.15], [0.08, 0.13], [0.09, 0.0], [0.07, -0.13], [-0.05, -0.15], [-0.06, -0.02]], e), { ...FLAT, thick: 0.016, bevel: 0.009 });
        rivets(k, lower, knee, e * 1.35, -0.2, k.mirror([[-0.036, 0.08], [0.0, 0.12], [0.05, -0.1], [-0.03, -0.12]], e), k.ink, 0.0475, 0.0035);
        k.solid(() => k.tube(0.007, 0.007, 0.13, 10), k.silver, e * 0.05, -0.42, 0.02, knee, 0.12);
      }
      k.armorOn(lower, petrol, knee, 0, -0.27, [[-0.04, 0.09], [0.04, 0.09], [0.044, 0.0], [0.034, -0.1], [-0.034, -0.1], [-0.044, 0.0]], BIG);
      for (const x of [-0.022, 0, 0.022]) k.solid(() => k.tube(0.006, 0.006, 0.1, 10), k.silver, x, -0.42, -0.062, knee, -0.1);
    },
    boot(k) {
      const { ankle, petrol, bone } = k;
      k.cover(BOOT, k.tech, ankle, -0.04, 0.06, 0.006);
      k.solid(() => k.sphere(0.064, 0.05, 0.075), petrol, 0, -0.088, -0.13, ankle);
      for (const e of [-1, 1]) k.armorOn(BOOT, petrol, ankle, e * 1.4, -0.055, k.mirror([[-0.1, 0.004], [-0.03, 0.03], [0.05, 0.04], [0.06, -0.02], [-0.1, -0.022]], e), { lift: 0.011, thick: 0.009, bevel: 0.005, tier: 0 });
      k.solid(() => k.box(0.12, 0.024, 0.022), bone, 0, -0.03, -0.108, ankle, -0.3); // Goldbügel über dem Spann
      for (const x of [-0.045, 0.045]) k.solid(() => k.tube(0.004, 0.004, 0.006, 8).rotateX(Math.PI / 2), k.ink, x, -0.03, -0.121, ankle, -0.3);
    },
  },

  // Schildförmige Brust mit großem Reaktor, goldene Doppelstreifen, dunkle Knieringe
  mark11: {
    hips: k => girdle(k, k.petrol, false),
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.11], [0.04, 0.114], [0.1, 0.134], [0.15, 0.1], [0.135, 0.02], [0.1, -0.06], [0.05, -0.1], [0, -0.108]], { ...BIG, thick: 0.017, bevel: 0.009 });
      for (const [q, material, lift] of [[1.34, k.ink, 0.0508], [1.24, k.silver, 0.0428]]) k.armorOn(TORSO, material, waist, 0, 0.462, k.oval(0, 0, 0.036 * q, 0.042 * q, 24), { lift, thick: 0.002, bevel: 0.0015, tier: 0 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.462, k.oval(0, 0, 0.038, 0.044, 24), { lift: 0.0585, thick: 0.002, bevel: 0.0015, tier: 0 });
      k.creases(TORSO, waist, 0, 0.45, [[0.04, 0.07], [0.09, 0.1]], 0.051);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0.158, 0.098], [0.22, 0.1], [0.24, 0.02], [0.22, -0.05], [0.13, -0.04], [0.142, 0.02]], FLAT);
      k.creases(TORSO, waist, 0, 0.45, [[0.15, 0.0], [0.23, 0.03]]);
      for (let i = 0; i < 2; i++) k.pair(TORSO, bone, waist, 0, 0.35 - i * 0.034, [[0.07 + i * 0.012, 0.0], [0.13 + i * 0.012, 0.048 - i * 0.002], [0.23, 0.012], [0.226, -0.016], [0.136 + i * 0.01, 0.022], [0.082 + i * 0.012, -0.022]].map(([x, y]) => [x, y]), { ...FLAT, lift: 0.016 + i * 0.002 });
      k.pair(TORSO, petrol, waist, 0, 0.36, [[0.246, 0.12], [0.33, 0.1], [0.33, -0.08], [0.24, -0.1]], FLAT);
      scales(k, petrol, 0.072, [0.255, 0.205, 0.155, 0.105, 0.055], 0.03);
      bolts(k, bone, 0.088, [0.27, 0.19, 0.11]);
      clamps(k, k.silver); back(k);
    },
    arm(k) { cap(k, 0.0); wedgeArm(k, k.bone); },
    forearm: k => gauntlet(k, null, k.bone),
    thigh(k) {
      const { upper, hip, s, petrol, silver } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.3, -0.16, k.mirror([[-0.08, 0.1], [0.0, 0.13], [0.09, 0.12], [0.1, -0.06], [0.06, -0.12], [-0.05, -0.12], [-0.084, -0.04]], s), { ...FLAT, lift: 0.016, thick: 0.016, bevel: 0.01 });
      rivets(k, upper, hip, s * 0.3, -0.16, k.mirror([[0.066, 0.06], [0.066, 0.045], [0.07, -0.04], [-0.056, -0.09]], s), k.ink, 0.0495, 0.0035);
      k.crease(upper, hip, s * 0.3, -0.16, k.mirror([[-0.07, 0.04], [-0.04, -0.02], [-0.044, -0.11]], s), 0.0495);
      k.armorOn(upper, silver, hip, s * 0.2, -0.315, k.mirror([[-0.07, 0.03], [0.09, 0.03], [0.08, -0.03], [0.03, -0.016], [-0.02, -0.016], [-0.06, -0.034]], s), HIGH);
      k.armorOn(upper, petrol, hip, s * 1.5, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], s), FLAT);
      calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, bone, slate, silver } = k;
      shieldShin(k, slate, bone);
      k.armorOn(lower, bone, knee, 0, -0.022, [[-0.024, 0.036], [0.024, 0.036], [0.034, 0.008], [0.02, -0.032], [-0.02, -0.032], [-0.034, 0.008]], { lift: 0.034, thick: 0.007, bevel: 0.004, tier: 0 });
      for (const e of [-1, 1]) k.armorOn(lower, petrol, knee, e * 0.75, -0.02, k.mirror([[-0.012, 0.05], [0.016, 0.034], [0.012, -0.05], [-0.02, -0.03]], e), { ...FLAT, lift: 0.018 });
      k.cover(lower, silver, knee, -0.076, -0.066, 0.014);
    },
    boot(k) { boots(k, false); instep(k, k.bone); k.cover(BOOT, k.slate, k.ankle, -0.05, -0.036, 0.011); },
  },

  // Schwarz und Silber mit goldenen Bauchmuskeln
  mark12: {
    hips: k => girdle(k),
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.112], [0.06, 0.124], [0.13, 0.136], [0.2, 0.1], [0.21, 0.02], [0.16, -0.05], [0.09, -0.102], [0, -0.11]], { ...BIG, thick: 0.016, bevel: 0.009 });
      well(k, 0.458, 0.038, 0.0445); spokes(k, 0.458, 0.038, 0.0685, 10);
      k.creases(TORSO, waist, 0, 0.45, [[0.05, 0.06], [0.1, 0.1], [0.12, 0.13]], 0.0495);
      k.creases(TORSO, waist, 0, 0.45, [[0.056, -0.03], [0.12, -0.07]], 0.0495);
      for (let i = 0; i < 3; i++) k.pair(TORSO, petrol, waist, 0, 0.36 - i * 0.018, [[0.13 + i * 0.032, -0.03], [0.18 + i * 0.032, 0.06], [0.208 + i * 0.032, 0.056], [0.158 + i * 0.032, -0.04]], i % 2 ? HIGH : FLAT);
      k.pair(TORSO, k.silver, waist, 0, 0.4, [[0.29, 0.06], [0.33, 0.06], [0.33, -0.12], [0.28, -0.1]], FLAT);
      for (let i = 0; i < 5; i++) {
        const [y, w] = [0.285 - i * 0.054, 0.062 - i * 0.003];
        k.armorOn(TORSO, bone, waist, 0, y, [[-w, 0.024], [w, 0.024], [w + 0.004, 0.0], [w - 0.006, -0.022], [-w + 0.006, -0.022], [-w - 0.004, 0.0]], { ...FLAT, lift: 0.016, thick: 0.012, bevel: 0.009 });
        if (i < 4) k.pair(TORSO, i % 2 ? k.slate : bone, waist, 0, y - 0.012, [[w + 0.006, 0.014], [w + 0.036, 0.036], [w + 0.07, 0.03], [w + 0.074, 0.008], [w + 0.04, 0.002], [w + 0.006, -0.024]], { ...FLAT, thick: 0.01 });
        if (i < 4) k.pair(TORSO, petrol, waist, 0, y, [[w + 0.082, 0.02], [0.31, 0.036], [0.31, -0.012], [w + 0.082, -0.022]], FLAT);
      }
      clamps(k, k.silver); back(k);
    },
    arm(k) { cap(k, 0.008, k.slate); wedgeArm(k, k.chrome); },
    forearm: k => gauntlet(k, k.slate),
    thigh(k) {
      const { upper, hip, s, petrol, chrome } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, chrome, hip, s * 0.35, -0.19, k.mirror([[-0.066, 0.1], [-0.01, 0.15], [0.07, 0.15], [0.086, 0.06], [0.06, -0.05], [0.04, -0.15], [-0.03, -0.16], [-0.05, -0.05], [-0.075, 0.02]], s), { ...FLAT, thick: 0.012, bevel: 0.009 });
      k.crease(upper, hip, s * 0.35, -0.19, k.mirror([[0.02, 0.13], [0.03, 0.03], [0.006, -0.14]], s), 0.0425);
      k.armorOn(upper, k.ink, hip, s * 0.35, -0.19, k.mirror([[0.036, -0.02], [0.05, 0.0], [0.044, -0.06], [0.032, -0.07]], s), { ...LINE, lift: 0.0425 });
      k.armorOn(upper, k.slate, hip, s * 1.45, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], s), FLAT);
      calf(k);
    },
    shin(k) {
      const { lower, knee, bone, chrome } = k;
      tallShin(k, k.petrol, k.silver);
      k.pair(lower, bone, knee, 0.75, 0.0, [[-0.012, 0.05], [0.014, 0.034], [0.01, 0.0], [-0.012, 0.01]], HIGH);
      k.armorOn(lower, chrome, knee, 0, -0.2, [[-0.036, 0.06], [0.036, 0.06], [0.028, -0.05], [-0.028, -0.05]], { ...FLAT, lift: 0.022 });
      k.armorOn(lower, bone, knee, 0, -0.35, [[-0.034, 0.09], [0.034, 0.09], [0.042, -0.07], [-0.042, -0.07]], { ...FLAT, lift: 0.022, thick: 0.012 });
      k.crease(lower, knee, 0, -0.35, [[0, 0.08], [0, -0.06]], 0.0475);
    },
    boot(k) { boots(k, true); instep(k, k.slate); },
  },

  // Bewaffnet: rechteckiger Strahler in einer langen Brustschiene, Rückenflossen, Rohre am Unterarm
  mark13: {
    hips(k) { girdle(k); k.pair(PELVIS, k.bone, k.body, 0, 0.05, [[0.12, 0.04], [0.19, 0.046], [0.18, 0.024], [0.12, 0.014]], HIGH); },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0.05, 0.11], [0.13, 0.142], [0.21, 0.11], [0.236, 0.04], [0.23, -0.05], [0.17, -0.14], [0.05, -0.15]], BIG);
      k.creases(TORSO, waist, 0, 0.44, [[0.06, 0.07], [0.12, 0.085], [0.22, 0.07]], 0.0432);
      k.creases(TORSO, waist, 0, 0.44, [[0.06, 0.0], [0.14, 0.02], [0.23, 0.0]], 0.0432);
      k.creases(TORSO, waist, 0, 0.44, [[0.1, -0.14], [0.13, -0.08], [0.19, -0.07], [0.225, -0.03]], 0.0432);
      // Brustschiene: oben breit, unten spitz
      k.armorOn(TORSO, petrol, waist, 0, 0.42, [[-0.07, 0.15], [-0.03, 0.16], [0.03, 0.16], [0.07, 0.15], [0.05, 0.02], [0.036, -0.15], [-0.036, -0.15], [-0.05, 0.02]], { lift: 0.03, thick: 0.016, bevel: 0.009, tier: 0 });
      for (const e of [-1, 1]) k.crease(TORSO, waist, 0, 0.42, at(e, [[0.034, 0.14], [0.022, 0.02], [0.018, -0.13]]), 0.0708, 0.002);
      k.armorOn(TORSO, k.ink, waist, 0, 0.44, [[-0.019, 0.052], [0.019, 0.052], [0.016, -0.052], [-0.016, -0.052]], { lift: 0.0705, thick: 0.002, bevel: 0.001 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.44, [[-0.014, 0.046], [0.014, 0.046], [0.012, -0.046], [-0.012, -0.046]], { lift: 0.0735, thick: 0.002, bevel: 0.001 });
      for (const e of [-1, 1]) disc(k, 0.02, waist, e * 0.07, 0.572, -0.118, false, bone, k.steel);
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.25, 0.08], [0.33, 0.1], [0.33, -0.08], [0.25, -0.1]], FLAT);
      for (const [y, h] of [[0.245, 0.03], [0.18, 0.03], [0.115, 0.03], [0.05, 0.03]]) {
        k.armorOn(TORSO, petrol, waist, 0, y, [[-0.15, h + 0.012], [-0.05, h], [0.05, h], [0.15, h + 0.012], [0.146, -h + 0.014], [0.05, -h + 0.002], [-0.05, -h + 0.002], [-0.146, -h + 0.014]], { ...FLAT, thick: 0.01 });
        k.pair(TORSO, petrol, waist, 0, y, [[0.157, h + 0.012], [0.31, h + 0.024], [0.31, -h + 0.028], [0.152, -h + 0.014]], FLAT);
      }
      clamps(k, bone); back(k);
      for (const e of [-1, 1]) for (const [y, r, turn] of [[0.52, 1, 0.55], [0.38, 0.86, 0.75]]) {
        fin(k, [[0, 0.03], [0.09, 0.075], [0.2, 0.06], [0.3, -0.03], [0.21, 0.0], [0.15, -0.045], [0.07, -0.035]].map(([z, v]) => [-z * r, v * r]), e * 0.12, y, 0.12, e * turn, e * -0.3, r === 1 ? bone : petrol);
      }
    },
    arm(k) { cap(k, 0.012, k.bone); wedgeArm(k, k.petrol); },
    forearm(k) {
      const { elbow, s, steel, slate } = k;
      gauntlet(k);
      k.solid(() => k.box(0.03, 0.17, 0.046), slate, s * 0.098, -0.14, 0, elbow);
      for (const z of [-0.013, 0.013]) k.solid(() => k.tube(0.0085, 0.0085, 0.1, 12), steel, s * 0.104, -0.25, z, elbow);
      for (const z of [-0.013, 0.013]) k.solid(() => k.tube(0.0055, 0.0055, 0.104, 10), k.ink, s * 0.104, -0.2505, z, elbow);
      for (const y of [-0.09, -0.19]) k.solid(() => k.box(0.036, 0.016, 0.056), k.bone, s * 0.1, y, 0, elbow);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.3, -0.19, k.mirror([[-0.07, 0.11], [0.0, 0.14], [0.08, 0.13], [0.09, 0.0], [0.05, -0.15], [-0.04, -0.16], [-0.075, -0.04]], s), BIG);
      k.crease(upper, hip, s * 0.3, -0.19, k.mirror([[-0.05, 0.1], [-0.02, 0.0], [-0.02, -0.14]], s), 0.0415);
      k.crease(upper, hip, s * 0.3, -0.19, k.mirror([[-0.02, 0.0], [0.05, 0.03], [0.08, 0.02]], s), 0.0415);
      k.armorOn(upper, bone, hip, s * 0.75, -0.13, k.mirror([[-0.02, 0.05], [0.024, 0.06], [0.03, -0.04], [-0.01, -0.06]], s), { lift: 0.034, thick: 0.006, bevel: 0.004, tier: 0 });
      k.armorOn(upper, petrol, hip, s * 1.5, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], s), FLAT);
      calf(k);
    },
    shin(k) {
      const { knee, lower, petrol, bone } = k;
      tallShin(k, petrol, null);
      // Klingen am Knie
      for (const e of [-1, 1]) k.solid(() => k.plate([[0, -0.07], [0.034, -0.03], [0.046, 0.1], [0.018, 0.05], [0, 0.03]].map(([x, y]) => [x * e, y]), 0.05, 0.005), petrol, e * 0.05, -0.01, -0.045, knee);
      k.armorOn(lower, bone, knee, 0, -0.27, [[-0.02, 0.1], [0.02, 0.1], [0.024, 0.0], [0.014, -0.12], [-0.014, -0.12], [-0.024, 0.0]], TOP);
      for (let i = 0; i < 3; i++) k.crease(lower, knee, 0, -0.33 - i * 0.012, [[-0.008, 0], [0.008, 0]], 0.0565, 0.0022);
    },
    boot(k) { boots(k, true); instep(k, k.bone); },
  },

  // Warmer Stahl: offener Bauch mit bronzenen Schuppen, Hüftschilde, Technik in den Schenkeln
  mark14: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.pair(PELVIS, k.petrol, k.body, 0, 0.03, [[0.05, 0.09], [0.15, 0.11], [0.165, 0.03], [0.13, -0.05], [0.075, -0.07], [0.054, 0.01]], { lift: 0.03, thick: 0.012, bevel: 0.007, tier: 0 });
      k.creases(PELVIS, k.body, 0, 0.03, [[0.07, 0.07], [0.08, -0.05]], 0.0635);
    },
    torso(k) {
      const { waist, petrol, bone, silver } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.112], [0.07, 0.126], [0.14, 0.126], [0.2, 0.08], [0.21, 0.0], [0.18, -0.075], [0.11, -0.09], [0.06, -0.106], [0, -0.106]], { ...BIG, thick: 0.017, bevel: 0.009 });
      k.armorOn(TORSO, k.ink, waist, 0, 0.462, k.oval(0, 0, 0.044, 0.052, 24), { lift: 0.05, thick: 0.002, bevel: 0.0015 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.462, k.oval(0, 0, 0.038, 0.045, 24), { lift: 0.053, thick: 0.002, bevel: 0.0015 });
      spokes(k, 0.462, 0.046, 0.0565, 12);
      k.armorOn(TORSO, silver, waist, 0, 0.462, k.oval(0, 0, 0.013, 0.015, 16), { lift: 0.045, thick: 0.002, bevel: 0.001, tier: 0 });
      k.creases(TORSO, waist, 0, 0.45, [[0.05, -0.03], [0.11, -0.05], [0.12, -0.085]], 0.051);
      k.creases(TORSO, waist, 0, 0.45, [[0.04, 0.066], [0.06, 0.12]], 0.051);
      // Leiter aus Schlitzen zur Achsel
      for (let i = 0; i < 4; i++) k.pair(TORSO, k.ink, waist, 0, 0.375 + i * 0.022, [[0.17 + i * 0.016, 0.0], [0.206 + i * 0.012, 0.014], [0.208 + i * 0.012, 0.008], [0.174 + i * 0.016, -0.007]], { ...LINE, lift: i > 1 ? 0.012 : 0.0505 });
      k.pair(TORSO, petrol, waist, 0, 0.37, [[0.222, 0.1], [0.33, 0.1], [0.33, -0.08], [0.2, -0.05], [0.19, -0.02]], FLAT);
      // Schuppen in der Mitte, silberne Haken, außen glatte Reifen
      for (let i = 0; i < 6; i++) k.armorOn(TORSO, k.umber, waist, 0, 0.32 - i * 0.045, [[-0.054, 0.032], [0, 0.012], [0.054, 0.032], [0.054, 0.0], [0, -0.022], [-0.054, 0.0]], { lift: 0.012, thick: 0.006, bevel: 0.004, tier: 0 });
      for (const y of [0.27, 0.19, 0.11]) k.pair(TORSO, silver, waist, 0, y, [[0.04, 0.012], [0.062, 0.016], [0.062, -0.01], [0.054, -0.014], [0.05, 0.002], [0.04, 0.0]], { lift: 0.03, thick: 0.006, bevel: 0.003, tier: 0 });
      for (const [y, h] of [[0.29, 0.034], [0.215, 0.036], [0.138, 0.036], [0.06, 0.036]]) k.pair(TORSO, petrol, waist, 0, y, [[0.064, h], [0.18, h + 0.006], [0.31, h + 0.016], [0.31, -h + 0.02], [0.18, -h + 0.008], [0.064, -h + 0.002]], { ...FLAT, thick: 0.011 });
      clamps(k, bone); back(k);
    },
    arm(k) { cap(k, 0.004); wedgeArm(k, k.bone); },
    forearm: k => gauntlet(k, k.bone, k.slate),
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, k.slate, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.4, -0.19, k.mirror([[-0.05, 0.12], [0.02, 0.15], [0.08, 0.13], [0.086, 0.0], [0.06, -0.15], [-0.02, -0.16], [-0.04, -0.04]], s), { ...FLAT, thick: 0.013, bevel: 0.008 });
      k.armorOn(upper, bone, hip, s * 0.4, -0.13, k.mirror([[-0.014, 0.07], [0.024, 0.076], [0.026, -0.04], [0.006, -0.07], [-0.012, -0.04]], s), { lift: 0.034, thick: 0.006, bevel: 0.004, tier: 0 });
      for (const x of [0.0, 0.012]) k.crease(upper, hip, s * 0.4, -0.13, k.mirror([[x, 0.055], [x, -0.035]], s), 0.0555, 0.0016);
      k.crease(upper, hip, s * 0.4, -0.19, k.mirror([[-0.03, 0.02], [0.03, -0.04], [0.07, -0.03]], s), 0.0435);
      // Zwei Scheiben im Sechseck innen am Schenkel
      k.armorOn(upper, bone, hip, -s * 0.65, -0.2, [[-0.016, 0.052], [0.016, 0.052], [0.03, 0.02], [0.03, -0.02], [0.016, -0.052], [-0.016, -0.052], [-0.03, -0.02], [-0.03, 0.02]], FLAT);
      for (const y of [0.02, -0.02]) for (const [r, material, lift] of [[0.016, k.ink, 0.0365], [0.011, k.silver, 0.031], [0.005, k.ink, 0.0445]]) k.armorOn(upper, material, hip, -s * 0.65, -0.2, k.oval(0, y, r, r, 14), { lift, thick: 0.002, bevel: 0.001, tier: 0 });
      k.armorOn(upper, petrol, hip, s * 1.5, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], s), FLAT);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone, silver } = k;
      tallShin(k, bone, null);
      disc(k, 0.03, knee, s * 0.074, 0.01, 0.0, true, silver, k.slate);
      k.armorOn(lower, k.slate, knee, 0, -0.24, [[-0.022, 0.1], [0.022, 0.1], [0.028, 0.02], [0.012, -0.1], [-0.012, -0.1], [-0.028, 0.02]], TOP);
      k.solid(() => k.tube(0.0075, 0.0075, 0.16, 10), silver, 0, -0.4, 0.082, knee, 0.1); // Kolben hinter dem Knöchel
      k.solid(() => k.tube(0.013, 0.013, 0.03, 12).rotateZ(Math.PI / 2), petrol, 0, -0.33, 0.082, knee);
    },
    boot(k) { boots(k, false); instep(k, k.bone); for (const e of [-1, 1]) disc(k, 0.018, k.ankle, e * 0.052, 0.0, 0.01, true, k.silver, k.slate); },
  },
};
