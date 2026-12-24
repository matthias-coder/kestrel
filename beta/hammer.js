// Teile der Anzüge Mark 23 bis 30, jeder nach seinem Vorbild. Aufbau und Werkzeuge (k) wie in fruehe.js
import { BOOT, PELVIS, TORSO, globe, round } from './anatomie.js';
import { BIG, FLAT, HIGH, LINE, back, bigCap, boots, disc, hipDiscs, rivets, tallShin } from './fruehe.js';
import { TOP, at, bolts, calf, cap, clamps, gauntlet, girdle, instep, scales, shieldShin, spokes, wedgeArm, well } from './legion.js';
import { EDGE, dye, outer, ring } from './spezial.js';

export const flip = (k, s, points) => k.mirror(points, s);
// Kasten aus einem Umriss von vorn, tief nach hinten; x zeigt immer nach außen
export const slab = (k, material, parent, points, deep, x = 0, y = 0, z = 0, turn = [0, 0, 0], bevel = 0.008) =>
  k.solid(() => k.plate(flip(k, k.s, points), deep, bevel), material, k.s * x, y, z, parent, turn[0], k.s * turn[1], k.s * turn[2]);

// Presslufthammer am Unterarm: gerippte Außenschale, Kasten mit Bolzen, davor drei Meißel. Die Faust steckt darin
const hammer = (k, { shell, box, claw, light = false }) => {
  const { elbow, s } = k;
  slab(k, box, elbow, [[-0.066, -0.035], [0.05, -0.02], [0.085, -0.06], [0.09, -0.24], [0.05, -0.29], [-0.056, -0.29], [-0.078, -0.23], [-0.078, -0.08]], 0.15);
  for (const front of [-1, 1]) {
    slab(k, box, elbow, [[-0.05, -0.07], [0.044, -0.056], [0.056, -0.09], [0.05, -0.2], [0.02, -0.235], [-0.044, -0.235], [-0.056, -0.19]], 0.016, 0, 0, front * 0.088, [0, 0, 0], 0.005);
    k.solid(() => k.merge([[-0.032, -0.1], [0.026, -0.09], [-0.036, -0.145], [0.03, -0.14], [-0.03, -0.195], [0.022, -0.19]].map(([x, y]) => k.tube(0.0055, 0.0055, 0.012, 10).rotateX(Math.PI / 2).translate(x * s, y, front * 0.099))), k.ink, 0, 0, 0, elbow);
  }
  // Außenschale reicht über den Ellbogen hinauf
  slab(k, shell, elbow, [[0.074, 0.075], [0.1, 0.09], [0.128, 0.06], [0.146, -0.06], [0.15, -0.2], [0.13, -0.28], [0.082, -0.27], [0.078, -0.08]], 0.125);
  for (let i = 0; i < 4; i++) slab(k, shell, elbow, [[0.084, -0.07 - i * 0.048], [0.156, -0.052 - i * 0.048], [0.164, -0.066 - i * 0.048], [0.16, -0.086 - i * 0.048], [0.084, -0.104 - i * 0.048]], 0.15, 0, 0, 0, [0, 0, 0], 0.006);
  for (const front of [-1, 1]) for (const [r, deep, material] of [[0.02, 0.01, claw], [0.011, 0.014, light ? k.glow : k.ink]]) k.solid(() => k.tube(r, r, deep, 18).rotateX(Math.PI / 2), material, s * 0.105, 0.036, front * 0.072, elbow);
  // Greifer mit Meißeln
  slab(k, claw, elbow, [[-0.066, -0.285], [0.05, -0.285], [0.12, -0.27], [0.13, -0.36], [0.075, -0.43], [-0.04, -0.43], [-0.074, -0.36]], 0.14);
  slab(k, claw, elbow, [[-0.05, -0.31], [0.07, -0.31], [0.09, -0.36], [0.05, -0.405], [-0.034, -0.405], [-0.056, -0.36]], 0.17, 0, 0, 0, [0, 0, 0], 0.006);
  for (const x of [-0.03, 0.008, 0.046]) slab(k, claw, elbow, [[x - 0.012, -0.41], [x + 0.012, -0.41], [x + 0.012, -0.56], [x - 0.012, -0.56]], 0.075, 0, 0, 0, [0, 0, 0], 0.003);
  slab(k, k.ink, elbow, [[-0.034, -0.42], [0.05, -0.42], [0.05, -0.53], [-0.034, -0.53]], 0.03, 0, 0, 0, [0, 0, 0], 0.002);
  slab(k, claw, elbow, [[-0.044, -0.55], [0.06, -0.55], [0.06, -0.572], [-0.044, -0.572]], 0.09, 0, 0, 0, [0, 0, 0], 0.003);
  k.solid(() => k.merge(Array.from({ length: 8 }, (_, i) => k.box(0.007, 0.016, 0.084).translate(s * (-0.038 + i * 0.0131), -0.582, 0))), claw, 0, 0, 0, elbow);
};

// V-Schuppen den Bauch hinab, die Farben wechseln sich ab
export const chevrons = (k, colors, w, rows) => {
  const h = (rows[0] - rows[1]) / 2 - 0.0035;
  for (const [i, y] of rows.entries()) k.armorOn(TORSO, colors[i % 2], k.waist, 0, y, [[-w, h + 0.02], [-w * 0.5, h + 0.008], [0, h - 0.012], [w * 0.5, h + 0.008], [w, h + 0.02], [w - 0.003, -h + 0.02], [w * 0.5, -h + 0.008], [0, -h - 0.012], [-w * 0.5, -h + 0.008], [-w + 0.003, -h + 0.02]], { ...FLAT, thick: i % 2 ? 0.008 : 0.012, bevel: 0.004 });
};

// Kantiges Schulterdach in zwei Lagen, vorn mit Bolzen
export const roof = (k, material, edge = material) => {
  const { s, crown } = k;
  bigCap(dye(k, edge), 0.012);
  k.armorOn(round(0.116), material, crown, s * k.side, -0.045, flip(k, s, [[-0.15, 0.02], [-0.07, 0.044], [0.07, 0.044], [0.15, 0.02], [0.14, -0.034], [0.05, -0.052], [-0.05, -0.052], [-0.14, -0.034]]), { lift: 0.011, thick: 0.012, bevel: 0.009, tier: 0 });
  k.armorOn(globe(0.11), material, crown, s * k.side, 0.044, flip(k, s, [[-0.09, -0.036], [-0.07, 0.03], [0, 0.046], [0.07, 0.03], [0.09, -0.036]]), { lift: 0.006, thick: 0.01, bevel: 0.008, tier: 0 });
  k.crease(round(0.116), crown, s * k.side, -0.045, flip(k, s, [[-0.13, -0.004], [-0.05, 0.012], [0.05, 0.012], [0.13, -0.004]]), 0.0405);
};

// Mark 25 und 26 sind baugleich, nur die Farben wechseln
const drill = ({ yoke, chest, belly, sides, thigh, inner, shin, roofs, shell, box, claw }) => ({
  hips(k) {
    girdle(k, k[belly], false);
    k.armorOn(PELVIS, k[sides], k.body, 0, 0.03, [[-0.05, 0.05], [0.05, 0.05], [0.04, 0.0], [0.02, -0.05], [-0.02, -0.05], [-0.04, 0.0]], HIGH);
    k.pair(PELVIS, k[thigh], k.body, 0, 0.03, [[0.11, 0.07], [0.2, 0.08], [0.215, 0.02], [0.16, -0.03], [0.12, 0.0]], HIGH);
  },
  torso(k) {
    const { waist } = k;
    const [Y, C, B, S] = [k[yoke], k[chest], k[belly], k[sides]];
    k.cover(TORSO, S, waist, -0.01, 0.6, 0.011);
    // Joch über den Schultern, zur Mitte spitz
    k.pair(TORSO, Y, waist, 0, 0.53, [[0.012, 0.02], [0.05, 0.06], [0.13, 0.075], [0.21, 0.05], [0.24, 0.0], [0.2, -0.01], [0.12, 0.018], [0.05, -0.01], [0.012, -0.024]], { ...BIG, lift: 0.016, thick: 0.016 });
    // Zwei Brustplatten, außen mit Zacke
    k.pair(TORSO, C, waist, 0, 0.445, [[0.01, 0.052], [0.05, 0.066], [0.12, 0.092], [0.195, 0.064], [0.215, 0.0], [0.16, -0.05], [0.115, -0.056], [0.09, -0.084], [0.05, -0.078], [0.01, -0.05]], { ...BIG, thick: 0.017, bevel: 0.01 });
    k.creases(TORSO, waist, 0, 0.445, [[0.05, 0.066], [0.075, 0.03], [0.2, 0.03]], 0.0515);
    k.creases(TORSO, waist, 0, 0.445, [[0.05, -0.076], [0.066, -0.04], [0.11, -0.054]], 0.0515);
    // Schmaler Schlitz als Reaktor
    k.armorOn(TORSO, k.ink, waist, 0, 0.45, [[-0.01, 0.046], [0.01, 0.046], [0.01, -0.044], [-0.01, -0.044]], { ...LINE, lift: 0.024 });
    k.armorOn(TORSO, k.glow, waist, 0, 0.455, [[-0.0055, 0.034], [0.0055, 0.034], [0.0055, -0.03], [-0.0055, -0.03]], { ...LINE, lift: 0.03 });
    k.pair(TORSO, S, waist, 0, 0.4, [[0.225, 0.06], [0.32, 0.09], [0.32, -0.08], [0.2, -0.12], [0.13, -0.075], [0.19, -0.03]], { ...FLAT, thick: 0.012 });
    // Sechseck, darunter Zahnleisten in blankem Metall
    k.armorOn(TORSO, B, waist, 0, 0.335, [[-0.05, 0.036], [0.05, 0.036], [0.085, 0.006], [0.06, -0.026], [-0.06, -0.026], [-0.085, 0.006]], { ...BIG, thick: 0.014 });
    for (const [y, w] of [[0.296, 0.07], [0.158, 0.06]]) {
      k.armorOn(TORSO, k.ink, waist, 0, y, [[-w - 0.004, 0.012], [w + 0.004, 0.012], [w, -0.012], [-w, -0.012]], { ...LINE, lift: 0.026 });
      for (let i = 0; i < 9; i++) k.armorOn(TORSO, k.chrome, waist, 0, y, [[-w + i * w / 4.5, 0.009], [-w + (i + 0.6) * w / 4.5, 0.009], [-w + (i + 0.6) * w / 4.5, -0.009], [-w + i * w / 4.5, -0.009]], { lift: 0.022, thick: 0.004, bevel: 0.002, tier: 0 });
    }
    k.armorOn(TORSO, C, waist, 0, 0.24, [[-0.075, 0.042], [0.075, 0.042], [0.096, 0.012], [0.06, -0.03], [-0.06, -0.03], [-0.096, 0.012]], { ...FLAT, thick: 0.013 });
    k.armorOn(TORSO, S, waist, 0, 0.246, [[-0.036, 0.034], [0.036, 0.034], [0.024, -0.014], [-0.024, -0.014]], TOP);
    k.pair(TORSO, k.chrome, waist, 0, 0.2, k.strip([[0.11, 0.05], [0.104, 0.0], [0.086, -0.026], [0.07, -0.036]], 0.008), HIGH);
    k.pair(TORSO, B, waist, 0, 0.22, [[0.116, 0.07], [0.2, 0.08], [0.3, 0.06], [0.3, 0.0], [0.2, -0.016], [0.118, 0.0]], { ...FLAT, thick: 0.01 });
    k.pair(TORSO, C, waist, 0, 0.12, [[0.076, 0.03], [0.12, 0.076], [0.2, 0.066], [0.3, 0.07], [0.3, 0.0], [0.18, -0.02], [0.08, -0.01]], FLAT);
    k.armorOn(TORSO, B, waist, 0, 0.104, [[-0.068, 0.036], [0.068, 0.036], [0.072, 0.0], [0.05, -0.034], [-0.05, -0.034], [-0.072, 0.0]], { ...FLAT, thick: 0.012 });
    k.armorOn(TORSO, C, waist, 0, 0.04, [[-0.12, 0.03], [0.12, 0.03], [0.11, -0.03], [-0.11, -0.03]], FLAT);
    back(k, Y);
  },
  arm(k) {
    const { s, crown, upper, shoulder } = k;
    roof(k, k[roofs], k[roofs]);
    rivets(k, round(0.116), crown, s * 0.9, -0.05, [[-0.02, 0.012], [0.0, 0.012], [-0.02, -0.006], [0.0, -0.006], [-0.02, -0.024], [0.0, -0.024]], k.ink, 0.0405, 0.004);
    k.cover(upper, k[belly], shoulder, -0.335, 0, 0.01);
    k.armorOn(upper, k[roofs], shoulder, s * 0.8, -0.13, flip(k, s, [[-0.07, 0.05], [0.07, 0.05], [0.08, -0.01], [0.03, -0.05], [-0.05, -0.04]]), { ...FLAT, lift: 0.018, thick: 0.013 });
    k.armorOn(upper, k[thigh], shoulder, s * 0.6, -0.235, flip(k, s, [[-0.05, 0.05], [0.05, 0.05], [0.06, -0.02], [0.03, -0.06], [-0.04, -0.056]]), { ...FLAT, thick: 0.01 });
    disc(k, 0.026, shoulder, s * 0.056, -0.325, -0.004, true, k[belly]);
  },
  forearm: k => hammer(k, { shell: k[shell], box: k[box], claw: k[claw] }),
  thigh(k) {
    const { upper, hip, s } = k;
    const [T, I, B] = [k[thigh], k[inner], k[belly]];
    k.cover(upper, I, hip, -0.41, -0.03, 0.01);
    k.armorOn(upper, T, hip, s * 0.35, -0.18, flip(k, s, [[-0.07, 0.11], [0.02, 0.14], [0.085, 0.12], [0.09, -0.02], [0.05, -0.12], [-0.03, -0.12], [-0.066, -0.04]]), { ...FLAT, thick: 0.016, bevel: 0.011 });
    k.crease(upper, hip, s * 0.35, -0.18, flip(k, s, [[0.03, 0.13], [0.05, 0.02], [0.026, -0.11]]), 0.0485);
    k.crease(upper, hip, s * 0.35, -0.18, flip(k, s, [[-0.06, 0.06], [-0.03, 0.02], [-0.034, -0.1]]), 0.0485);
    k.armorOn(upper, B, hip, s * 1.5, -0.2, flip(k, s, [[-0.04, 0.12], [0.05, 0.12], [0.056, -0.08], [0.0, -0.15], [-0.046, -0.1]]), { ...FLAT, thick: 0.013 });
    k.armorOn(upper, I, hip, s * 0.1, -0.35, flip(k, s, [[-0.064, 0.03], [0.07, 0.036], [0.064, -0.03], [-0.056, -0.03]]), HIGH);
    outer(k, I); calf(k, B);
  },
  shin(k) {
    const { lower, knee, s } = k;
    const [T, I, B] = [k[shin], k[inner], k[belly]];
    k.cover(lower, T, knee, -0.47, -0.03, 0.011);
    // Gestuftes Knie, darunter ein dunkler Keil
    k.armorOn(lower, T, knee, 0, 0.0, [[-0.034, 0.062], [0.034, 0.062], [0.05, 0.02], [0.03, -0.03], [-0.03, -0.03], [-0.05, 0.02]], { ...BIG, thick: 0.017, bevel: 0.009 });
    k.armorOn(lower, B, knee, 0, -0.06, [[-0.056, 0.05], [-0.03, 0.024], [0.03, 0.024], [0.056, 0.05], [0.05, -0.01], [0.024, -0.04], [-0.024, -0.04], [-0.05, -0.01]], { ...FLAT, thick: 0.015, bevel: 0.008 });
    k.armorOn(lower, B, knee, 0, -0.165, [[-0.046, 0.056], [0.046, 0.056], [0.04, 0.0], [0.022, -0.08], [-0.022, -0.08], [-0.04, 0.0]], { ...FLAT, thick: 0.013 });
    k.crease(lower, knee, 0, -0.165, [[-0.036, 0.01], [0, -0.014], [0.036, 0.01]], 0.043);
    k.armorOn(lower, T, knee, 0, -0.33, [[-0.026, 0.09], [0.026, 0.09], [0.044, 0.0], [0.036, -0.1], [-0.036, -0.1], [-0.044, 0.0]], { ...FLAT, thick: 0.011 });
    for (const e of [-1, 1]) {
      k.armorOn(lower, T, knee, e * 1.4, -0.2, k.mirror([[-0.046, 0.05], [-0.01, 0.13], [0.06, 0.14], [0.088, 0.04], [0.076, -0.09], [0.03, -0.19], [-0.03, -0.18], [-0.05, -0.05]], e), { ...FLAT, thick: 0.016, bevel: 0.011 });
      k.armorOn(lower, k.chrome, knee, e * 0.75, -0.15, k.mirror([[-0.008, 0.04], [0.01, 0.05], [0.006, -0.03], [-0.01, -0.04]], e), HIGH);
    }
    disc(k, 0.03, knee, s * 0.074, 0.0, 0.0, true, B, I);
  },
  boot(k) {
    const { ankle } = k;
    boots(dye(k, k[belly]), true); instep(k, k[shin]);
    for (const e of [-1, 1]) k.armorOn(BOOT, k[shin], ankle, e * 1.5, -0.035, k.mirror([[-0.08, 0.0], [-0.02, 0.03], [0.05, 0.04], [0.05, -0.01], [-0.08, -0.016]], e), { lift: 0.02, thick: 0.007, bevel: 0.004, tier: 0 });
  },
});

export const HAMMER = {
  // Tarnanzug: Pixelmuster überall (siehe LIVERY in player.js), Weste mit Schößen, ausgestellte Schienbeine
  mark23: {
    hips(k) { girdle(k, k.petrol, false); k.armorOn(PELVIS, k.petrol, k.body, 0, 0.05, [[-0.09, 0.04], [0.09, 0.04], [0.06, -0.01], [0, -0.03], [-0.06, -0.01]], HIGH); },
    torso(k) {
      const { waist, petrol } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Weste: Brust und Schöße bis unter die Rippen, in der Mitte ein Steg
      k.pair(TORSO, petrol, waist, 0, 0.42, [[0.034, 0.13], [0.08, 0.15], [0.16, 0.13], [0.22, 0.08], [0.24, 0.0], [0.33, -0.02], [0.33, -0.2], [0.2, -0.22], [0.15, -0.17], [0.12, -0.1], [0.074, -0.075], [0.034, -0.07]], { ...BIG, thick: 0.017, bevel: 0.01 });
      k.armorOn(TORSO, petrol, waist, 0, 0.43, [[-0.03, 0.13], [0.03, 0.13], [0.03, -0.06], [0.018, -0.08], [-0.018, -0.08], [-0.03, -0.06]], { ...BIG, thick: 0.013 });
      for (const line of [[[0.05, 0.09], [0.12, 0.05], [0.22, 0.07]], [[0.05, 0.0], [0.1, -0.02], [0.15, -0.1], [0.2, -0.2]], [[0.1, -0.02], [0.23, 0.0]]]) k.creases(TORSO, waist, 0, 0.42, line, 0.0515);
      k.armorOn(TORSO, k.ink, waist, 0, 0.45, [[-0.0165, 0.034], [0.0165, 0.034], [0.0165, -0.034], [-0.0165, -0.034]], { ...LINE, lift: 0.044 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.45, [[-0.0125, 0.029], [0.0125, 0.029], [0.0125, -0.029], [-0.0125, -0.029]], { ...LINE, lift: 0.047 });
      rivets(k, TORSO, waist, 0, 0.42, [-1, 1].flatMap(e => at(e, [[0.06, 0.11], [0.19, 0.08], [0.22, -0.02], [0.17, -0.17], [0.29, -0.17]])), k.ink, 0.0515, 0.004);
      // Bauch in Sanduhrform
      for (const [y, w, h] of [[0.31, 0.074, 0.03], [0.245, 0.082, 0.03], [0.18, 0.09, 0.03], [0.115, 0.1, 0.03], [0.05, 0.11, 0.03]]) {
        k.armorOn(TORSO, petrol, waist, 0, y, [[-w, h], [w, h], [w + 0.006, 0], [w, -h], [-w, -h], [-w - 0.006, 0]], FLAT);
        if (y < 0.2) k.pair(TORSO, petrol, waist, 0, y, [[w + 0.01, h], [0.31, h + 0.02], [0.31, -h + 0.024], [w + 0.01, -h]], FLAT);
      }
      // Hoher Kragen, innen braun
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.055, -0.06], [0.05, -0.06], [0.05, 0.02], [0.01, 0.066], [-0.03, 0.05]]), 0.024, 0.006), petrol, e * 0.112, 0.61, -0.02, waist, -0.34, e * 0.2, e * -0.4);
        k.solid(() => k.plate(at(e, [[-0.036, -0.04], [0.034, -0.04], [0.032, 0.014], [0.004, 0.044], [-0.02, 0.034]]), 0.028, 0.003), k.leather, e * 0.108, 0.612, -0.024, waist, -0.34, e * 0.2, e * -0.4);
      }
      back(k);
    },
    arm(k) {
      const { s, crown, shoulder } = k;
      bigCap(k, 0.02);
      k.armorOn(round(0.116), k.petrol, crown, s * k.side, -0.045, flip(k, s, [[-0.16, 0.034], [-0.06, 0.046], [0.06, 0.046], [0.16, 0.034], [0.16, -0.044], [0.06, -0.062], [-0.06, -0.062], [-0.16, -0.044]]), { lift: 0.01, thick: 0.012, bevel: 0.008, tier: 0 });
      k.crease(round(0.116), crown, s * k.side, -0.03, flip(k, s, [[-0.05, 0.04], [-0.03, 0.0], [-0.05, -0.05]]), 0.038);
      wedgeArm(k, k.petrol);
      k.cover(k.upper, k.slate, shoulder, -0.33, -0.27, 0.014);
    },
    forearm(k) { gauntlet(k); for (const x of [-0.03, 0.0, 0.03]) k.crease(k.lower, k.elbow, k.s * k.side, -0.06, flip(k, k.s, [[x, 0.03], [x, -0.01]]), 0.047, 0.0024); },
    thigh(k) {
      const { upper, hip, s, petrol } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.3, -0.19, flip(k, s, [[-0.075, 0.1], [0.0, 0.13], [0.085, 0.13], [0.09, -0.05], [0.05, -0.15], [-0.04, -0.15], [-0.075, -0.04]]), { ...FLAT, thick: 0.014, bevel: 0.01 });
      k.armorOn(upper, petrol, hip, s * 0.3, -0.13, flip(k, s, [[-0.03, 0.04], [0.035, 0.05], [0.035, -0.035], [0.0, -0.05], [-0.03, -0.035]]), TOP);
      k.crease(upper, hip, s * 0.3, -0.19, flip(k, s, [[-0.06, -0.02], [0.0, -0.05], [0.08, -0.03]]), 0.0455);
      k.armorOn(upper, petrol, hip, s * 0.05, -0.37, flip(k, s, [[-0.05, 0.03], [0.05, 0.03], [0.045, -0.02], [-0.045, -0.02]]), HIGH);
      outer(k); calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, slate } = k;
      tallShin(k, petrol, null);
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 1.0, -0.4, k.mirror([[-0.07, 0.07], [0.0, 0.09], [0.08, 0.07], [0.086, -0.066], [-0.076, -0.066]], e), { ...FLAT, lift: 0.024, thick: 0.013 });
        for (const [r, material, lift] of [[0.032, k.ink, 0.0445], [0.027, slate, 0.036], [0.012, k.ink, 0.0515]]) k.armorOn(lower, material, knee, e * 1.7, -0.17, k.oval(0, 0, r, r * 1.2, 18), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      }
      k.cover(lower, slate, knee, -0.48, -0.466, 0.026);
    },
    boot(k) { boots(k, false); instep(k, k.petrol); },
  },

  // Panzer: dunkles Braun unter einem hellen Geschirr mit riesigem Reaktor, breite Schulterdächer
  mark24: {
    hips(k) {
      girdle(k, k.bone, false);
      k.pair(PELVIS, k.petrol, k.body, 0, 0.055, [[0.07, 0.04], [0.11, 0.05], [0.1, 0.0], [0.06, -0.02]], HIGH);
      k.pair(PELVIS, k.bone, k.body, 0, 0.03, [[0.13, 0.08], [0.22, 0.09], [0.225, 0.0], [0.16, -0.03]], HIGH);
    },
    torso(k) {
      const { waist, petrol, bone, brass } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, bone, waist, 0, 0.44, [[0, 0.12], [0.05, 0.13], [0.12, 0.146], [0.18, 0.1], [0.17, 0.03], [0.2, -0.01], [0.17, -0.07], [0.12, -0.06], [0.07, -0.1], [0.036, -0.13], [0, -0.136]], { ...BIG, lift: 0.017, thick: 0.018, bevel: 0.01, tier: 0 });
      ring(k, 0.468, 0.054, [[1.3, k.umber, 0.047], [1.14, k.ink, 0.0635], [1.02, k.chrome, 0.054], [0.84, k.ink, 0.0735], [0.8, k.glow, 0.077]]);
      for (const x of [0.0, 0.011]) k.pair(TORSO, k.ink, waist, 0, 0.44, k.strip([[0.066 + x, 0.03], [0.07 + x, -0.02], [0.046 + x, -0.062], [0.02 + x * 0.6, -0.09]], 0.0016), { ...LINE, lift: 0.056 });
      k.creases(TORSO, waist, 0, 0.44, [[0.08, 0.05], [0.13, 0.06], [0.14, 0.04]], 0.0565);
      k.pair(TORSO, k.ink, waist, 0, 0.44, [[0.128, -0.02], [0.138, -0.016], [0.138, -0.042], [0.128, -0.046]], { ...LINE, lift: 0.0565 });
      k.creases(TORSO, waist, 0, 0.44, [[0.02, -0.092], [0.05, -0.1], [0.1, -0.06], [0.16, -0.07]], 0.0565);
      // Goldene Kiemen und Kästen an den Flanken
      for (let i = 0; i < 3; i++) k.pair(TORSO, brass, waist, 0, 0.46 - i * 0.017, [[0.205, 0.01], [0.27, 0.03], [0.27, 0.02], [0.205, -0.001]], { ...HIGH, lift: 0.018 });
      k.pair(TORSO, brass, waist, 0, 0.38, [[0.19, 0.03], [0.25, 0.04], [0.27, -0.01], [0.2, -0.04], [0.17, -0.014]], { ...FLAT, thick: 0.013 });
      k.pair(TORSO, petrol, waist, 0, 0.33, [[0.11, 0.02], [0.17, 0.01], [0.25, 0.02], [0.32, 0.06], [0.32, -0.05], [0.18, -0.06], [0.12, -0.02]], { ...FLAT, thick: 0.014 });
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.044, -0.1], [0.036, -0.11], [0.05, 0.07], [0.004, 0.095], [-0.036, 0.07]]), 0.05, 0.008), bone, e * 0.124, 0.6, -0.07, waist, -0.55, 0, e * -0.4);
        k.solid(() => k.box(0.01, 0.09, 0.012), brass, e * 0.122, 0.594, -0.1, waist, -0.55, 0, e * -0.4);
      }
      for (const [i, y] of [0.275, 0.205, 0.135, 0.07].entries()) {
        const w = 0.078 - i * 0.004;
        k.armorOn(TORSO, petrol, waist, 0, y, [[-w, 0.02], [-w + 0.02, 0.032], [w - 0.02, 0.032], [w, 0.02], [w - 0.008, -0.028], [-w + 0.008, -0.028]], { ...FLAT, thick: 0.012 });
        k.pair(TORSO, i % 2 ? petrol : bone, waist, 0, y, [[w + 0.006, 0.03], [w + 0.05, 0.046], [w + 0.056, 0.0], [w + 0.03, -0.03], [w, -0.024]], { ...FLAT, thick: 0.013 });
        k.pair(TORSO, i % 2 ? bone : petrol, waist, 0, y, [[w + 0.066, 0.046], [0.3, 0.04], [0.3, -0.024], [w + 0.05, -0.026]], FLAT);
      }
      k.armorOn(TORSO, bone, waist, 0, 0.015, [[-0.12, 0.03], [0.12, 0.03], [0.1, -0.024], [-0.1, -0.024]], FLAT);
      back(k, bone);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone, brass, steel } = k;
      bigCap(dye(k, bone), 0.006);
      // Dach steht weit ab und fällt nach außen
      slab(k, petrol, crown, [[-0.07, 0.05], [0.03, 0.05], [0.1, -0.02], [0.09, -0.066], [0.02, -0.03], [-0.07, 0.01]], 0.19, 0.045, 0.066, 0, [0, 0, 0.08], 0.01);
      slab(k, bone, crown, [[-0.07, 0.054], [0.03, 0.054], [0.098, -0.014], [0.09, -0.024], [0.026, 0.04], [-0.07, 0.04]], 0.215, 0.045, 0.066, 0, [0, 0, 0.08], 0.004);
      k.armorOn(round(0.116), petrol, crown, s * k.side, -0.05, flip(k, s, [[-0.12, 0.04], [0.12, 0.04], [0.11, -0.04], [-0.11, -0.04]]), { lift: 0.012, thick: 0.01, bevel: 0.007, tier: 0 });
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, petrol, shoulder, s * 0.7, -0.18, flip(k, s, [[-0.076, 0.06], [0.08, 0.06], [0.09, -0.03], [0.03, -0.066], [-0.07, -0.05]]), { ...FLAT, lift: 0.018, thick: 0.014 });
      k.armorOn(upper, steel, shoulder, s * 0.55, -0.165, flip(k, s, [[-0.02, 0.024], [0.03, 0.024], [0.03, -0.02], [-0.02, -0.02]]), { lift: 0.036, thick: 0.005, bevel: 0.003, tier: 0 });
      k.cover(upper, brass, shoulder, -0.3, -0.262, 0.015);
      disc(k, 0.026, shoulder, s * 0.056, -0.325, -0.004, true, bone);
    },
    forearm(k) {
      const { lower, elbow, s, side, petrol, bone, brass } = k;
      gauntlet(dye(k, bone), petrol);
      k.armorOn(lower, petrol, elbow, s * (side + 0.6), -0.12, flip(k, s, [[-0.04, 0.1], [0.03, 0.11], [0.05, 0.0], [0.04, -0.1], [-0.036, -0.1]]), { ...FLAT, lift: 0.024, thick: 0.014 });
      k.armorOn(lower, petrol, elbow, s * 0.3, -0.13, flip(k, s, [[-0.04, 0.04], [0.02, 0.05], [0.03, 0.0], [0.0, -0.05], [-0.036, -0.03]]), HIGH);
      k.cover(lower, brass, elbow, -0.05, -0.03, 0.014);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, bone, hip, -0.41, -0.03, 0.01);
      for (let i = 0; i < 3; i++) k.armorOn(upper, bone, hip, s * 0.1, -0.06 - i * 0.026, flip(k, s, [[-0.09, 0.0], [0.0, 0.014], [0.09, 0.03], [0.09, 0.01], [0.0, -0.008], [-0.09, -0.02]]), { ...FLAT, thick: 0.007 });
      k.armorOn(upper, petrol, hip, s * 0.35, -0.225, flip(k, s, [[-0.07, 0.07], [0.0, 0.11], [0.086, 0.12], [0.09, -0.02], [0.056, -0.12], [-0.04, -0.12], [-0.07, -0.03]]), { ...FLAT, lift: 0.017, thick: 0.017, bevel: 0.011 });
      k.crease(upper, hip, s * 0.35, -0.225, flip(k, s, [[0.02, 0.11], [0.03, 0.0], [0.01, -0.11]]), 0.0535);
      k.armorOn(upper, bone, hip, s * 1.45, -0.21, flip(k, s, [[-0.03, 0.12], [0.03, 0.12], [0.036, -0.06], [0.0, -0.14], [-0.034, -0.1]]), { ...FLAT, lift: 0.018, thick: 0.016 });
      for (const x of [-0.012, 0.01]) k.crease(upper, hip, s * 1.45, -0.21, flip(k, s, [[x, 0.1], [x, -0.09]]), 0.0535, 0.002);
      calf(k, petrol);
    },
    shin(k) {
      const { lower, knee, petrol, bone, brass } = k;
      shieldShin(k, petrol, bone);
      k.armorOn(lower, petrol, knee, 0, -0.01, [[-0.05, 0.02], [0.05, 0.02], [0.05, -0.014], [0.03, -0.044], [-0.03, -0.044], [-0.05, -0.014]], { lift: 0.034, thick: 0.007, bevel: 0.004, tier: 0 });
      k.armorOn(lower, bone, knee, 0, -0.034, [[-0.036, 0.012], [0.036, 0.012], [0.024, -0.024], [-0.024, -0.024]], { lift: 0.046, thick: 0.005, bevel: 0.003, tier: 0 });
      for (const e of [-1, 1]) for (let i = 0; i < 3; i++) k.armorOn(lower, brass, knee, e * 1.9, -0.13 - i * 0.03, k.mirror([[-0.02, 0.008], [0.02, 0.012], [0.02, -0.006], [-0.02, -0.01]], e), TOP);
    },
    boot(k) { boots(k, true); instep(k, k.bone); k.cover(BOOT, k.brass, k.ankle, -0.045, -0.034, 0.011); },
  },

  // Baumaschine: brauner Stahl, gelbe Schultern und Hämmer
  mark25: drill({ yoke: 'petrol', chest: 'petrol', belly: 'slate', sides: 'petrol', thigh: 'petrol', inner: 'petrol', shin: 'petrol', roofs: 'bone', shell: 'bone', box: 'umber', claw: 'slate' }),
  // dieselbe Maschine in Grün und Grau
  mark26: drill({ yoke: 'petrol', chest: 'bone', belly: 'slate', sides: 'petrol', thigh: 'petrol', inner: 'bone', shin: 'petrol', roofs: 'petrol', shell: 'petrol', box: 'petrol', claw: 'slate' }),

  // Disco: Metallicblau mit orangeroten Schultern, Kiemen und Flanken
  mark27: {
    hips(k) { girdle(k, k.petrol, false); k.pair(PELVIS, k.petrol, k.body, 0, 0.03, [[0.1, 0.07], [0.2, 0.08], [0.215, 0.0], [0.15, -0.04], [0.13, 0.02]], HIGH); },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Große glatte Kuppel
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.13], [0.06, 0.142], [0.14, 0.13], [0.21, 0.08], [0.24, 0.0], [0.22, -0.08], [0.16, -0.12], [0.1, -0.096], [0.07, -0.08], [0, -0.08]], { ...BIG, thick: 0.019, bevel: 0.011 });
      well(k, 0.458, 0.034, 0.0475); spokes(k, 0.458, 0.036, 0.0715, 8);
      k.creases(TORSO, waist, 0, 0.44, [[0.03, 0.13], [0.05, 0.06], [0.16, 0.12]], 0.0545);
      k.creases(TORSO, waist, 0, 0.44, [[0.05, -0.02], [0.08, -0.07]], 0.0545);
      k.creases(TORSO, waist, 0, 0.44, [[0.06, -0.01], [0.13, -0.02], [0.23, 0.0]], 0.0545);
      // Orange Klammer mit Kerbe
      k.pair(TORSO, bone, waist, 0, 0.39, [[0.13, 0.036], [0.15, 0.03], [0.19, -0.03], [0.2, -0.075], [0.18, -0.08], [0.165, -0.03]], { lift: 0.036, thick: 0.008, bevel: 0.004, tier: 0 });
      for (const y of [0.0, -0.022]) k.creases(TORSO, waist, 0, 0.39, [[0.15 + (y ? 0.012 : 0), y], [0.178 + (y ? 0.01 : 0), y + 0.004]], 0.0605, 0.0022);
      k.pair(TORSO, bone, waist, 0, 0.335, [[0, 0.02], [0.07, 0.02], [0.1, 0.004], [0.13, -0.026], [0.31, 0.02], [0.31, -0.06], [0.14, -0.06], [0.09, -0.02], [0, 0.004]], { ...FLAT, thick: 0.012 });
      for (const [i, y] of [0.295, 0.238, 0.181, 0.124, 0.067].entries()) {
        const w = [0.07, 0.078, 0.086, 0.08, 0.07][i];
        k.armorOn(TORSO, petrol, waist, 0, y, [[-w, 0.016], [-w + 0.02, 0.026], [w - 0.02, 0.026], [w, 0.016], [w - 0.01, -0.024], [-w + 0.01, -0.024]], { ...FLAT, thick: 0.011 });
        if (!i) continue;
        k.pair(TORSO, bone, waist, 0, y, [[w + 0.006, 0.018], [0.13, 0.04], [0.18, 0.02], [0.31, 0.03], [0.31, -0.02], [0.18, -0.032], [0.13, -0.012], [w - 0.002, -0.024]], { ...FLAT, thick: 0.01 });
        if (i < 4) k.creases(TORSO, waist, 0, y, [[0.2, 0.01], [0.215, 0.0], [0.2, -0.014]], 0.0385, 0.002);
      }
      k.armorOn(TORSO, petrol, waist, 0, 0.018, [[-0.14, 0.03], [0.14, 0.03], [0.12, -0.026], [-0.12, -0.026]], FLAT);
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.05, -0.08], [0.04, -0.09], [0.056, 0.03], [0.02, 0.06], [-0.04, 0.05]]), 0.05, 0.011), petrol, e * 0.118, 0.59, -0.055, waist, -0.5, 0, e * -0.36);
        k.solid(() => k.plate(at(e, [[-0.022, -0.03], [-0.014, -0.03], [-0.014, -0.01], [0.014, -0.01], [0.014, -0.03], [0.022, -0.03], [0.022, 0.0], [-0.022, 0.0]]), 0.073, 0.001), k.ink, e * 0.118, 0.585, -0.055, waist, -0.5, 0, e * -0.36);
      }
      back(k);
    },
    arm(k) { roof(k, k.bone, k.bone); wedgeArm(k, k.petrol); k.cover(k.upper, k.slate, k.shoulder, -0.32, -0.27, 0.012); k.armorOn(k.upper, k.bone, k.shoulder, k.s * 0.6, -0.285, flip(k, k.s, [[-0.04, 0.026], [0.05, 0.026], [0.04, -0.03], [-0.03, -0.03]]), HIGH); },
    forearm(k) {
      const { lower, elbow, s, side, bone } = k;
      gauntlet(k);
      k.armorOn(lower, bone, elbow, s * 0.35, -0.14, flip(k, s, [[-0.05, 0.08], [0.03, 0.1], [0.044, 0.02], [0.036, -0.1], [-0.03, -0.11], [-0.05, -0.02]]), { ...FLAT, lift: 0.02, thick: 0.013, bevel: 0.008 });
      for (const x of [-0.012, 0.012]) k.crease(lower, elbow, s * 0.35, -0.14, flip(k, s, [[x, 0.05], [x + 0.014, 0.0]]), 0.0505, 0.002);
      k.cover(lower, k.steel, elbow, -0.275, -0.255, 0.02);
      k.armorOn(lower, k.steel, elbow, s * side, -0.24, flip(k, s, [[-0.03, 0.01], [0.04, 0.02], [0.04, -0.02], [-0.03, -0.03]]), { lift: 0.038, thick: 0.004, bevel: 0.002, tier: 0 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      for (let i = 0; i < 2; i++) k.armorOn(upper, petrol, hip, s * 0.25, -0.07 - i * 0.03, flip(k, s, [[-0.09, 0.0], [0.0, 0.03], [0.09, 0.02], [0.09, -0.006], [0.0, 0.006], [-0.09, -0.02]]), { ...FLAT, thick: 0.008 });
      for (const [a, b] of [[-0.052, -0.008], [0.008, 0.056]]) k.armorOn(upper, bone, hip, s * 0.4, -0.19, flip(k, s, [[a, 0.05], [a + 0.012, 0.074], [b, 0.08], [b, -0.07], [a + 0.012, -0.1], [a + 0.004, -0.04]]), { ...FLAT, lift: 0.018, thick: 0.014, bevel: 0.009 });
      k.armorOn(upper, k.ink, hip, s * 0.4, -0.185, flip(k, s, [[-0.007, 0.09], [0.007, 0.09], [0.007, -0.09], [-0.007, -0.09]]), { ...LINE, lift: 0.024 });
      k.armorOn(upper, k.chrome, hip, s * 0.4, -0.12, flip(k, s, [[-0.004, 0.03], [0.004, 0.03], [0.004, -0.02], [-0.004, -0.02]]), HIGH);
      k.armorOn(upper, petrol, hip, s * 0.35, -0.34, flip(k, s, [[-0.06, 0.04], [0.0, 0.014], [0.07, 0.05], [0.06, -0.04], [-0.05, -0.04]]), HIGH);
      outer(k); calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, bone, slate, steel } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, bone, knee, 0, 0.0, [[-0.044, 0.062], [0.044, 0.062], [0.052, 0.0], [0.034, -0.07], [-0.034, -0.07], [-0.052, 0.0]], { ...BIG, thick: 0.016, bevel: 0.01 });
      k.crease(lower, knee, 0, 0.0, [[-0.044, 0.0], [0, -0.02], [0.044, 0.0]], 0.0475);
      k.armorOn(lower, petrol, knee, 0, -0.13, [[-0.046, 0.05], [0.046, 0.05], [0.05, 0.0], [0.04, -0.04], [-0.04, -0.04], [-0.05, 0.0]], FLAT);
      k.armorOn(lower, bone, knee, 0, -0.3, [[-0.046, 0.12], [0, 0.134], [0.046, 0.12], [0.054, -0.04], [0.044, -0.12], [-0.044, -0.12], [-0.054, -0.04]], { ...FLAT, thick: 0.014, bevel: 0.01 });
      k.crease(lower, knee, 0, -0.3, [[0, 0.13], [0, -0.11]], 0.0445);
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 1.5, -0.2, k.mirror([[-0.05, 0.07], [-0.01, 0.13], [0.06, 0.13], [0.085, 0.03], [0.07, -0.1], [0.03, -0.18], [-0.04, -0.17], [-0.05, -0.04]], e), { ...FLAT, thick: 0.015, bevel: 0.01 });
        for (const [r, material, lift] of [[0.04, slate, 0.035], [0.03, k.ink, 0.0445], [0.024, steel, 0.038]]) k.armorOn(lower, material, knee, e * 1.6, -0.16, k.oval(0, 0, r, r * 1.2, 20), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
        k.armorOn(lower, slate, knee, e * 1.4, -0.4, k.mirror([[-0.05, 0.03], [0.05, 0.05], [0.06, -0.05], [-0.05, -0.05]], e), HIGH);
      }
    },
    boot(k) { boots(k, false); instep(k, k.petrol); k.solid(() => k.sphere(0.062, 0.045, 0.07), k.bone, 0, -0.086, -0.132, k.ankle); },
  },

  // Jack: Orange und Graphit, Brust wie ein T, Bauch in V-Schuppen
  mark28: {
    hips(k) {
      girdle(k, k.bone, false);
      for (const e of [-1, 1]) k.solid(() => k.plate(at(e, [[-0.03, -0.05], [0.036, -0.03], [0.05, 0.06], [0.03, 0.08], [-0.026, 0.03]]), 0.09, 0.007), k.bone, e * 0.185, 0.045, -0.01, k.body);
      rivets(k, PELVIS, k.body, 0, 0.03, [-1, 1].flatMap(e => at(e, [[0.12, 0.03], [0.17, 0.03], [0.13, -0.01], [0.17, -0.01]])), k.ink, 0.0285, 0.004);
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      const shell = { ...BIG, lift: 0.017, thick: 0.018, bevel: 0.01 };
      k.armorOn(TORSO, petrol, waist, 0, 0.44, [[-0.1, 0.14], [-0.05, 0.12], [0.05, 0.12], [0.1, 0.14], [0.09, 0.09], [0.034, 0.05], [0.034, -0.02], [0.074, -0.05], [0.06, -0.09], [0.03, -0.11], [-0.03, -0.11], [-0.06, -0.09], [-0.074, -0.05], [-0.034, -0.02], [-0.034, 0.05], [-0.09, 0.09]], shell);
      k.pair(TORSO, bone, waist, 0, 0.44, [[0.108, 0.136], [0.17, 0.11], [0.23, 0.05], [0.25, -0.03], [0.22, -0.12], [0.17, -0.13], [0.08, -0.05], [0.042, -0.018], [0.042, 0.046], [0.098, 0.088]], shell);
      ring(k, 0.456, 0.037, [[1.34, bone, 0.0465], [1.12, k.ink, 0.0605], [0.98, k.glow, 0.0635]]);
      spokes(k, 0.456, 0.036, 0.067, 10);
      k.pair(TORSO, petrol, waist, 0, 0.385, [[0.13, 0.026], [0.15, 0.034], [0.21, -0.03], [0.2, -0.046]], { lift: 0.036, thick: 0.007, bevel: 0.003, tier: 0 });
      k.creases(TORSO, waist, 0, 0.44, [[0.12, 0.1], [0.14, 0.04], [0.23, 0.04]], 0.0555);
      k.creases(TORSO, waist, 0, 0.44, [[0.09, -0.01], [0.14, 0.04]], 0.0555);
      k.pair(TORSO, petrol, waist, 0, 0.36, [[0.27, 0.12], [0.34, 0.13], [0.34, -0.09], [0.26, -0.08]], FLAT);
      chevrons(k, [bone, petrol], 0.074, [0.29, 0.245, 0.2, 0.155, 0.11, 0.065, 0.02]);
      for (const y of [0.25, 0.18, 0.11, 0.04]) k.pair(TORSO, petrol, waist, 0, y, [[0.09, 0.03], [0.16, 0.05], [0.31, 0.04], [0.31, -0.02], [0.16, -0.014], [0.09, -0.034]], FLAT);
      bolts(k, bone, 0.084, [0.28, 0.21, 0.14]);
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.044, -0.1], [0.03, -0.1], [0.05, 0.02], [0.03, 0.07], [-0.034, 0.05]]), 0.05, 0.01), bone, e * 0.12, 0.588, -0.055, waist, -0.5, 0, e * -0.4);
        k.solid(() => k.plate(at(e, [[-0.02, -0.07], [0.02, -0.07], [0.02, -0.01], [0.008, -0.01], [0.008, -0.03], [-0.008, -0.03], [-0.008, -0.01], [-0.02, -0.01]]), 0.064, 0.004), petrol, e * 0.12, 0.586, -0.056, waist, -0.5, 0, e * -0.4);
      }
      back(k, bone);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone } = k;
      roof(k, petrol, bone);
      k.armorOn(round(0.116), bone, crown, s * k.side, -0.075, flip(k, s, [[-0.13, 0.03], [0.0, 0.02], [0.13, 0.03], [0.12, -0.02], [-0.12, -0.02]]), { lift: 0.018, thick: 0.009, bevel: 0.006, tier: 0 });
      wedgeArm(k, petrol, bone);
      k.armorOn(upper, petrol, shoulder, s * 0.55, -0.24, flip(k, s, [[-0.05, 0.03], [0.056, 0.05], [0.05, -0.05], [-0.04, -0.05]]), { ...FLAT, lift: 0.024 });
    },
    forearm(k) { gauntlet(k, null, k.bone); k.armorOn(k.lower, k.bone, k.elbow, k.s * k.side, -0.1, flip(k, k.s, [[-0.02, 0.04], [0.03, 0.06], [0.03, 0.02], [-0.02, 0.0]]), TOP); },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, bone, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.35, -0.205, flip(k, s, [[-0.08, 0.1], [-0.02, 0.14], [0.08, 0.13], [0.1, 0.07], [0.09, -0.1], [0.05, -0.14], [-0.05, -0.14], [-0.08, -0.08]]), { ...FLAT, lift: 0.017, thick: 0.019, bevel: 0.012 });
      k.crease(upper, hip, s * 0.35, -0.205, flip(k, s, [[-0.045, 0.12], [-0.03, 0.0], [-0.04, -0.13]]), 0.0565);
      rivets(k, upper, hip, s * 0.35, -0.205, flip(k, s, [[0.03, -0.05], [0.062, -0.04], [0.03, -0.1], [0.06, -0.09]]), k.ink, 0.0565, 0.004);
      k.armorOn(upper, bone, hip, s * 0.15, -0.375, flip(k, s, [[-0.06, 0.02], [0.06, 0.02], [0.05, -0.02], [-0.05, -0.02]]), HIGH);
      outer(k, bone); calf(k, bone);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone, slate } = k;
      k.cover(lower, bone, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, petrol, knee, 0, -0.005, [[-0.05, 0.062], [0.05, 0.062], [0.062, 0.0], [0.034, -0.066], [-0.034, -0.066], [-0.062, 0.0]], { ...BIG, thick: 0.018, bevel: 0.011 });
      k.crease(lower, knee, 0, -0.005, [[-0.024, 0.056], [-0.03, 0.0], [-0.014, -0.036], [0.014, -0.036], [0.03, 0.0], [0.024, 0.056]], 0.0505);
      k.armorOn(lower, petrol, knee, 0, -0.17, [[-0.06, 0.08], [0.06, 0.08], [0.056, 0.02], [0.03, -0.06], [-0.03, -0.06], [-0.056, 0.02]], { ...FLAT, thick: 0.013, bevel: 0.009 });
      k.armorOn(lower, k.ink, knee, 0, -0.13, [[-0.005, 0.02], [0.005, 0.02], [0.005, -0.014], [-0.005, -0.014]], { ...LINE, lift: 0.0435 });
      k.armorOn(lower, petrol, knee, 0, -0.36, [[-0.026, 0.11], [0.026, 0.11], [0.046, 0.0], [0.04, -0.07], [-0.04, -0.07], [-0.046, 0.0]], { ...FLAT, thick: 0.011 });
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 1.3, -0.2, k.mirror([[-0.05, 0.05], [-0.02, 0.1], [0.04, 0.12], [0.06, 0.03], [0.05, -0.1], [0.0, -0.19], [-0.05, -0.17], [-0.05, -0.05]], e), { ...FLAT, thick: 0.014, bevel: 0.01 });
        k.armorOn(lower, bone, knee, e * 2.4, -0.18, k.mirror([[-0.05, 0.12], [0.05, 0.12], [0.06, 0.0], [0.03, -0.14], [-0.05, -0.14]], e), { ...FLAT, thick: 0.014, bevel: 0.01 });
      }
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, slate, bone);
    },
    boot(k) { boots(dye(k, k.bone), true); instep(k, k.petrol); },
  },

  // Winkerkrabbe: dunkler Stahl, nur die linke Hand ist eine riesige rote Hammerfaust
  mark29: {
    hips(k) { girdle(k, k.petrol, false); k.pair(PELVIS, k.slate, k.body, 0, 0.05, [[0.1, 0.05], [0.2, 0.05], [0.2, 0.0], [0.13, -0.02]], HIGH); },
    torso(k) {
      const { waist, petrol, slate } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.11], [0.06, 0.13], [0.15, 0.12], [0.22, 0.07], [0.24, 0.0], [0.2, -0.07], [0.1, -0.08], [0.05, -0.12], [0, -0.13]], { ...BIG, thick: 0.017, bevel: 0.01, tier: 0 });
      ring(k, 0.452, 0.05, [[1.34, k.steel, 0.044], [1.16, k.ink, 0.0605], [1.02, k.glow, 0.0635]]);
      ring(k, 0.452, 0.034, [[1, k.silver, 0.054], [0.86, k.glow, 0.0735]]);
      spokes(k, 0.452, 0.058, 0.059, 16);
      // Zwei schwere Balken vom Reaktor über die Schultern, unten mit Schläuchen
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.03, -0.12], [0.02, -0.12], [0.044, -0.05], [0.044, 0.07], [0.012, 0.1], [-0.03, 0.08]]), 0.05, 0.008), slate, e * 0.118, 0.572, -0.075, waist, -0.6, 0, e * -0.52);
        k.solid(() => k.plate(at(e, [[-0.006, -0.07], [0.012, -0.07], [0.02, 0.05], [-0.002, 0.05]]), 0.062, 0.003), k.ink, e * 0.118, 0.572, -0.075, waist, -0.6, 0, e * -0.52);
        for (let i = 0; i < 4; i++) k.armorOn(TORSO, k.ink, waist, 0, 0.45, k.mirror(k.strip([[0.056 + i * 0.006, 0.02 + i * 0.008], [0.08 + i * 0.012, 0.03 + i * 0.016]], 0.0024), e), { ...LINE, lift: 0.055 });
      }
      k.creases(TORSO, waist, 0, 0.44, [[0.07, -0.02], [0.12, 0.0], [0.23, 0.02]], 0.0515);
      k.pair(TORSO, slate, waist, 0, 0.37, [[0.13, -0.01], [0.21, 0.03], [0.32, 0.1], [0.32, -0.03], [0.2, -0.05], [0.12, -0.04]], { ...FLAT, thick: 0.013 });
      scales(k, petrol, 0.08, [0.29, 0.24, 0.19, 0.14, 0.09, 0.04], 0.022, slate);
      back(k);
    },
    arm(k) {
      const left = k.s < 0;
      const { s, crown, upper, shoulder, bone, petrol, steel } = k;
      if (left) {
        roof(k, bone, bone);
        k.solid(() => k.tube(0.02, 0.02, 0.02, 16).rotateX(Math.PI / 2), steel, s * 0.03, 0.02, -0.13, crown);
        k.solid(() => k.tube(0.01, 0.01, 0.026, 16).rotateX(Math.PI / 2), k.chrome, s * 0.03, 0.02, -0.13, crown);
      } else cap(k, 0.01);
      wedgeArm(k, petrol);
      if (left) k.armorOn(upper, bone, shoulder, s * 1.3, -0.24, flip(k, s, [[-0.05, 0.08], [0.05, 0.07], [0.06, -0.05], [0.0, -0.08], [-0.05, -0.05]]), { ...FLAT, lift: 0.024, thick: 0.013 });
      for (const y of [-0.05, -0.07, -0.09]) k.cover(upper, k.ink, shoulder, y - 0.004, y + 0.004, 0.0125);
    },
    forearm(k) {
      if (k.s < 0) hammer(k, { shell: k.bone, box: k.bone, claw: k.steel, light: true });
      else { gauntlet(k, k.slate); k.solid(() => k.shell([[0.05, 0.03], [0.064, 0.0], [0.066, -0.03], [0.054, -0.05]]), k.slate, 0, -0.215, 0, k.elbow); }
    },
    thigh(k) {
      const { upper, hip, s, petrol, slate } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.1, -0.19, flip(k, s, [[-0.076, 0.09], [0.0, 0.12], [0.076, 0.12], [0.08, 0.0], [0.05, -0.12], [-0.05, -0.12], [-0.076, -0.03]]), { ...FLAT, thick: 0.015, bevel: 0.011 });
      k.crease(upper, hip, s * 0.1, -0.19, flip(k, s, [[-0.03, 0.1], [-0.036, 0.0], [-0.02, -0.11]]), 0.047);
      for (const [y, x] of [[-0.14, 0], [-0.22, 0.006], [-0.3, 0]]) k.armorOn(upper, slate, hip, s * 1.25, y, flip(k, s, [[-0.04 + x, 0.036], [0.05, 0.044], [0.056, -0.03], [-0.036 + x, -0.036]]), { ...FLAT, lift: 0.018, thick: 0.016 });
      k.armorOn(upper, slate, hip, 0, -0.355, [[-0.05, 0.03], [0.05, 0.03], [0.04, -0.03], [-0.04, -0.03]], HIGH);
      calf(k, slate);
    },
    shin(k) {
      const { lower, knee, s, petrol, slate, steel } = k;
      tallShin(k, slate, k.slate);
      k.armorOn(lower, petrol, knee, 0, -0.35, [[-0.03, 0.05], [0.03, 0.05], [0.04, -0.02], [0.026, -0.07], [-0.026, -0.07], [-0.04, -0.02]], TOP);
      k.solid(() => k.tube(0.008, 0.008, 0.02, 12).rotateX(Math.PI / 2), k.chrome, 0, -0.335, -0.098, knee);
      for (let i = 0; i < 3; i++) k.armorOn(lower, steel, knee, s * 2.0, -0.12 - i * 0.03, flip(k, s, [[-0.022, 0.01], [0.022, 0.014], [0.022, -0.006], [-0.022, -0.01]]), TOP);
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, slate, petrol);
    },
    boot(k) { boots(k, true); instep(k, k.slate); },
  },

  // Blauer Stahl: silbernes Joch in V-Form, Trapezreaktor, abstehende Schulterschilde, Klingen an den Unterarmen
  mark30: {
    hips(k) {
      girdle(k, k.petrol);
      hipDiscs(dye(k, k.steel), 0.046);
      k.armorOn(PELVIS, k.petrol, k.body, 0, 0.05, [[-0.12, 0.045], [-0.05, 0.03], [0, 0.0], [0.05, 0.03], [0.12, 0.045], [0.09, -0.01], [0.03, -0.045], [-0.03, -0.045], [-0.09, -0.01]], HIGH);
    },
    torso(k) {
      const { waist, petrol, chrome, steel } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Blaues V auf silbernem Joch
      k.pair(TORSO, k.bone, waist, 0, 0.5, [[0, 0.05], [0.06, 0.07], [0.14, 0.09], [0.21, 0.05], [0.2, 0.024], [0.1, 0.03], [0.05, -0.01], [0, -0.024]], { ...BIG, lift: 0.018, thick: 0.016 });
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.03], [0.05, 0.044], [0.1, 0.085], [0.2, 0.08], [0.24, 0.03], [0.2, 0.0], [0.13, -0.03], [0.06, -0.086], [0, -0.118]], { ...BIG, lift: 0.015, thick: 0.017, bevel: 0.01 });
      k.crease(TORSO, waist, 0, 0.44, [[0, -0.02], [0, -0.115]], 0.0495);
      k.creases(TORSO, waist, 0, 0.44, [[0.016, -0.02], [0.07, -0.01], [0.21, 0.05]], 0.0495);
      k.armorOn(TORSO, k.ink, waist, 0, 0.462, [[-0.046, 0.034], [0.046, 0.034], [0.05, 0.02], [0.024, -0.034], [-0.024, -0.034], [-0.05, 0.02]], { ...LINE, lift: 0.0525 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.462, [[-0.039, 0.028], [0.039, 0.028], [0.043, 0.018], [0.02, -0.028], [-0.02, -0.028], [-0.043, 0.018]], { ...LINE, lift: 0.0555 });
      // Silberne Bänder laufen schräg zur Mitte zusammen
      for (const [dy, material] of [[0, k.bone], [-0.05, chrome]]) k.pair(TORSO, material, waist, 0, 0.37 + dy, [[0, -0.068], [0.06, -0.034], [0.14, 0.03], [0.25, 0.08], [0.25, 0.048], [0.15, -0.002], [0.066, -0.066], [0, -0.1]], { ...FLAT, lift: 0.016, thick: 0.012 });
      k.pair(TORSO, k.ink, waist, 0, 0.37, k.strip([[0.13, 0.008], [0.2, 0.045]], 0.0035), { ...LINE, lift: 0.0415 });
      k.pair(TORSO, petrol, waist, 0, 0.35, [[0.26, 0.12], [0.34, 0.13], [0.34, -0.09], [0.17, -0.09], [0.12, -0.08], [0.19, -0.01], [0.26, 0.03]], { ...FLAT, thick: 0.011 });
      chevrons(k, [petrol, k.bone], 0.074, [0.235, 0.187, 0.139, 0.091, 0.043]);
      for (const y of [0.21, 0.15, 0.09, 0.03]) k.pair(TORSO, petrol, waist, 0, y, [[0.09, 0.03], [0.16, 0.036], [0.31, 0.034], [0.31, -0.02], [0.16, -0.022], [0.09, -0.028]], FLAT);
      bolts(k, k.bone, 0.084, [0.22, 0.16, 0.1]);
      clamps(k, steel); back(k, k.bone);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, steel, bone } = k;
      bigCap(k, 0.0);
      // Schild steht wie ein Kragen von der Schulter ab
      slab(k, petrol, crown, [[-0.045, 0.125], [0.03, 0.128], [0.066, 0.11], [0.058, 0.02], [0.05, -0.07], [0.02, -0.095], [0.0, -0.02], [-0.03, 0.05]], 0.03, 0.066, 0.0, -0.088, [0, -0.3, 0], 0.008);
      slab(k, petrol, crown, [[-0.03, 0.13], [0.03, 0.14], [0.054, 0.12], [0.044, -0.05], [0.024, -0.08], [0.012, 0.09], [-0.03, 0.1]], 0.19, 0.086, 0.0, 0, [0, 0, 0], 0.009);
      slab(k, bone, crown, [[-0.032, 0.142], [0.03, 0.152], [0.034, 0.144], [-0.03, 0.134]], 0.2, 0.086, 0.0, 0, [0, 0, 0], 0.003);
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, bone, shoulder, s * 0.6, -0.2, flip(k, s, [[-0.05, 0.1], [0.03, 0.1], [0.05, 0.0], [0.03, -0.08], [-0.04, -0.08]]), { ...FLAT, thick: 0.013 });
      for (const x of [-0.02, 0.006]) k.crease(upper, shoulder, s * 0.6, -0.2, flip(k, s, [[x, 0.08], [x + 0.006, -0.06]]), 0.0435, 0.002);
      k.armorOn(upper, petrol, shoulder, s * 1.6, -0.19, flip(k, s, [[-0.05, 0.09], [0.05, 0.09], [0.05, -0.08], [-0.04, -0.09]]), { ...FLAT, thick: 0.013 });
      k.cover(upper, steel, shoulder, -0.31, -0.275, 0.013);
      disc(k, 0.028, shoulder, s * 0.056, -0.325, -0.004, true, bone);
    },
    forearm(k) {
      const { lower, elbow, s, steel, bone } = k;
      gauntlet(k, null, null);
      // Klinge an der Außenkante, spitz über den Ellbogen
      slab(k, k.petrol, elbow, [[0.062, 0.03], [0.074, 0.05], [0.1, -0.06], [0.1, -0.22], [0.084, -0.29], [0.062, -0.24]], 0.055, 0, 0, 0.0, [0, 0, 0], 0.007);
      slab(k, k.chrome, elbow, [[0.096, -0.03], [0.108, -0.07], [0.109, -0.22], [0.09, -0.3], [0.092, -0.22]], 0.012, 0, 0, 0.0, [0, 0, 0], 0.003);
      k.armorOn(lower, bone, elbow, s * 0.3, -0.19, flip(k, s, [[-0.04, 0.05], [0.04, 0.07], [0.04, -0.05], [-0.03, -0.06]]), HIGH);
      for (const y of [-0.262, -0.276, -0.29]) k.cover(lower, steel, elbow, y - 0.004, y + 0.004, 0.016);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, steel } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.6, -0.2, flip(k, s, [[-0.05, 0.11], [0.0, 0.13], [0.05, 0.12], [0.056, -0.09], [0.03, -0.15], [-0.03, -0.16], [-0.05, -0.04]]), { ...FLAT, lift: 0.017, thick: 0.015, bevel: 0.01 });
      for (const x of [-0.022, 0.016]) k.crease(upper, hip, s * 0.6, -0.2, flip(k, s, [[x, 0.11], [x + 0.01, 0.0], [x, -0.13]]), 0.0505, 0.002);
      k.armorOn(upper, k.ink, hip, s * 0.6, -0.19, flip(k, s, [[-0.01, 0.03], [0.004, 0.03], [0.008, -0.05], [-0.004, -0.05]]), { ...LINE, lift: 0.0505 });
      k.armorOn(upper, petrol, hip, -s * 0.25, -0.2, flip(k, s, [[-0.05, 0.08], [0.03, 0.12], [0.044, 0.0], [0.03, -0.13], [-0.034, -0.13]]), { ...FLAT, thick: 0.012, bevel: 0.009 });
      k.armorOn(upper, steel, hip, s * 1.7, -0.2, flip(k, s, [[-0.04, 0.1], [0.04, 0.1], [0.04, -0.1], [-0.03, -0.13]]), { ...FLAT, thick: 0.012 });
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone, steel } = k;
      shieldShin(k, petrol, bone);
      k.armorOn(lower, petrol, knee, 0, -0.3, [[-0.012, 0.1], [0.012, 0.1], [0.01, -0.08], [-0.01, -0.08]], TOP);
      for (const e of [-1, 1]) k.armorOn(lower, steel, knee, e * 0.95, -0.24, k.mirror([[-0.012, 0.13], [0.014, 0.15], [0.02, 0.0], [0.006, -0.16], [-0.012, -0.15]], e), { ...FLAT, lift: 0.022 });
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, bone, petrol);
    },
    boot(k) { boots(k, true); instep(k, k.bone); k.armorOn(BOOT, k.bone, k.ankle, 0, -0.03, k.strip([[-0.05, 0.0], [0, -0.016], [0.05, 0.0]], 0.004), EDGE); },
  },
};
