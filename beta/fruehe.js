// Teile der Anzüge Mark 1 bis 7, jeder nach seinem Vorbild. player.js ruft je Körperzone auf und reicht seine Werkzeuge (k) herein:
// hips und torso einmal, arm, forearm, thigh, shin und boot je Seite (k.s = -1 links, 1 rechts). Maße wie dort: x um den Körper, y nach oben, in Metern.
import { BOOT, PELVIS, TORSO, globe, panel, round } from './anatomie.js';

export const FLAT = { lift: 0.014, thick: 0.008, bevel: 0.005, tier: 0 };
export const HIGH = { lift: 0.022, thick: 0.008, bevel: 0.004, tier: 0 };
export const BIG = { ...FLAT, thick: 0.012, bevel: 0.007 };
export const LINE = { lift: 0.036, thick: 0.001, bevel: 0.0008 };
export const BEHIND = Math.PI;
const row = (x0, y0, x1, y1, n) => Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1)]);
export const path = (points, step = 0.022) => points.slice(1).flatMap(([x, y], i) => row(...points[i], x, y, Math.max(2, Math.round(Math.hypot(x - points[i][0], y - points[i][1]) / step))));
// Nietenreihe als ein Teil
export const rivets = (k, face, parent, turn, y, spots, material = k.silver, lift = 0.0345, size = 0.0032) =>
  k.seat(() => k.merge(spots.map(([a, b]) => panel(face, k.oval(a, b, size, size, 6), { turn, y, lift, thick: 0.002, bevel: 0.0012 }))), material, parent);
// Scheibe mit Ring, Achse nach vorn (x = 0) oder zur Seite
export const disc = (k, r, parent, x, y, z, side = false, outer = k.petrol, inner = outer) => {
  for (const [size, deep, material] of [[1, 0.02, outer], [0.74, 0.024, k.ink], [0.66, 0.027, inner]]) {
    k.solid(() => side ? k.tube(r * size, r * size, deep, 18).rotateZ(Math.PI / 2) : k.tube(r * size, r * size, deep, 18).rotateX(Math.PI / 2), material, x, y, z, parent);
  }
};
export const hipDiscs = (k, r = 0.05) => {
  for (const e of [-1, 1]) for (const [size, material, lift] of [[1, k.petrol, 0.018], [0.76, k.ink, 0.0395], [0.68, k.petrol, 0.031], [0.36, k.ink, 0.0485], [0.3, k.petrol, 0.038]]) k.armorOn(PELVIS, material, k.body, e * 1.5, 0, k.oval(0, 0, r * size, r * size), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
};
export const seatPlates = (k, material = k.petrol) => k.pair(PELVIS, material, k.body, BEHIND, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], FLAT);
export const back = (k, material = k.petrol) => {
  k.pair(TORSO, material, k.waist, BEHIND, 0.45, [[0.03, 0.11], [0.1, 0.125], [0.175, 0.08], [0.17, -0.02], [0.1, -0.12], [0.034, -0.15]], FLAT);
  k.creases(TORSO, k.waist, BEHIND, 0.45, [[0.05, 0.08], [0.12, 0.05], [0.1, -0.09]]);
  for (let i = 0; i < 3; i++) k.pair(TORSO, k.petrol, k.waist, BEHIND, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], FLAT);
};
// Runder Reaktor im Stahlring; up = Höhe der Brustplatte
export const arc = (k, y = 0.455, r = 0.034, up = 0.0395) => {
  for (const [size, material, lift] of [[1.28, k.steel, up - 0.006], [1.1, k.ink, up + 0.0075], [1, k.glow, up + 0.0105]]) k.armorOn(TORSO, material, k.waist, 0, y, k.oval(0, 0, 0.85 * r * size, r * size, 24), { lift: material === k.steel ? up * 0.85 : lift, thick: 0.003, bevel: 0.002, tier: 0 });
};
// Große runde Schulterkappe, die nach außen absteht, mit Gelenkscheibe vorn
export const bigCap = (k, flare = 0.012) => {
  const { s } = k;
  k.solid(() => k.shell([[0.002, 0.104], [0.045, 0.098], [0.084, 0.074], [0.106, 0.034], [0.114, -0.016], [0.114 + flare * 0.6, -0.062], [0.112 + flare, -0.092], [0.105 + flare, -0.096]], 1.02), k.petrol, 0, 0.004, 0, k.crown);
  k.armorOn(globe(0.108), k.petrol, k.crown, s * k.side, 0.03, k.mirror([[-0.1, -0.02], [-0.07, 0.04], [0, 0.058], [0.07, 0.04], [0.1, -0.02], [0.06, -0.034], [-0.06, -0.034]], s), { lift: 0.004, thick: 0.006, bevel: 0.004, tier: 0 });
  k.crease(round(0.116), k.crown, s * k.side, -0.05, [[-0.14, 0.0], [-0.06, 0.012], [0.06, 0.012], [0.14, 0.0]], 0.0035);
  disc(k, 0.03, k.crown, -s * 0.052, -0.03, -0.1);
};
export const boots = (k, spur = true) => {
  const { ankle, petrol, lower, knee } = k;
  k.cover(lower, petrol, knee, -0.5, -0.42, 0.007);
  k.cover(BOOT, petrol, ankle, -0.02, 0.06, 0.0075);
  k.armorOn(BOOT, petrol, ankle, 0, 0.02, [[-0.05, 0.05], [0.05, 0.05], [0.062, -0.005], [0.04, -0.022], [-0.04, -0.022], [-0.062, -0.005]], { lift: 0.008, thick: 0.006, bevel: 0.004, tier: 0 });
  k.armorOn(BOOT, petrol, ankle, 0, -0.03, [[-0.052, 0.022], [0.052, 0.022], [0.06, -0.016], [0.036, -0.026], [-0.036, -0.026], [-0.06, -0.016]], { lift: 0.007, thick: 0.005, bevel: 0.003, tier: 0 });
  for (const e of [-1, 1]) k.armorOn(BOOT, petrol, ankle, e * 1.4, -0.055, k.mirror([[-0.1, 0.004], [-0.03, 0.022], [0.05, 0.03], [0.06, -0.02], [-0.1, -0.022]], e), { lift: 0.009, thick: 0.007, bevel: 0.004, tier: 0 });
  if (spur) k.solid(() => k.plate([[0, 0.06], [0.026, -0.03], [0.05, -0.07], [0.012, -0.058], [-0.012, -0.03]], 0.02, 0.005).rotateY(-Math.PI / 2), petrol, 0, 0.0, 0.066, ankle);
};

// ---------- Mark 2 und 3: gleicher Aufbau, blankes genietetes Metall oder Rot und Gold ----------
const classic = {
  hips(k) {
    k.cover(PELVIS, k.petrol, k.body, -0.11, 0.1, 0.011);
    k.armorOn(PELVIS, k.petrol, k.body, 0, 0, [[-0.06, 0.09], [0.06, 0.09], [0.076, 0.03], [0.034, -0.118], [-0.034, -0.118], [-0.076, 0.03]], FLAT);
    k.crease(PELVIS, k.body, 0, 0, [[-0.05, 0.03], [-0.03, 0.012], [0.03, 0.012], [0.05, 0.03]]);
    k.pair(PELVIS, k.petrol, k.body, 0, 0.03, [[0.082, 0.06], [0.14, 0.075], [0.21, 0.06], [0.216, 0.0], [0.17, -0.05], [0.13, -0.056], [0.088, 0.0]], FLAT);
    k.creases(PELVIS, k.body, 0, 0.03, [[0.09, 0.03], [0.14, 0.03], [0.17, -0.04]]);
    hipDiscs(k); seatPlates(k);
  },
  torso(k, riveted) {
    const { waist, petrol } = k;
    k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
    // Eine einzige große Brustschale, unten ein Bogen über dem Bauch, die Spitzen reichen seitlich tief hinunter
    k.pair(TORSO, petrol, waist, 0, 0.44, [[0.0, 0.142], [0.05, 0.136], [0.12, 0.148], [0.2, 0.118], [0.235, 0.075], [0.29, 0.03], [0.3, -0.05], [0.25, -0.12], [0.17, -0.165], [0.13, -0.16], [0.095, -0.13], [0.05, -0.108], [0, -0.104]], BIG);
    arc(k, 0.462, 0.036, 0.042);
    k.creases(TORSO, waist, 0, 0.46, [[0.0, 0.066], [0.04, 0.052], [0.056, 0.0], [0.05, -0.03]], 0.0432);
    k.creases(TORSO, waist, 0, 0.46, [[0.056, 0.012], [0.1, -0.024], [0.075, -0.04]], 0.0432);
    k.crease(TORSO, waist, 0, 0.46, [[0, -0.05], [0, -0.115]], 0.0432, 0.002);
    k.creases(TORSO, waist, 0, 0.46, [[0.05, 0.11], [0.075, 0.075], [0.2, 0.06]], 0.0432);
    // Drei Kiemen fächern zur Achsel auf
    for (const [a, b, c] of [[[0.12, -0.03], [0.19, 0.012], [0.28, 0.03]], [[0.105, -0.066], [0.18, -0.036], [0.285, -0.022]], [[0.1, -0.104], [0.18, -0.09], [0.275, -0.082]]]) {
      k.pair(TORSO, k.ink, waist, 0, 0.46, [a, [b[0], b[1] + 0.0025], [c[0], c[1] + 0.006], [c[0], c[1] - 0.006], [b[0], b[1] - 0.0025]], { ...LINE, lift: 0.0432 });
      if (!riveted) k.pair(TORSO, k.silver, waist, 0, 0.46, [[c[0] - 0.052, c[1] + 0.004], [c[0] - 0.012, c[1] + 0.016], [c[0] - 0.004, c[1] + 0.008], [c[0] - 0.036, c[1] - 0.004]], { lift: 0.036, thick: 0.003, bevel: 0.002, tier: 0 });
    }
    k.solid(() => k.tube(0.009, 0.009, 0.01, 12).rotateX(Math.PI / 2), k.silver, 0.1, 0.556, -0.128, waist, -0.5);
    // Bauch: drei breite Reifen mit seitlichen Feldern
    for (const [y, h, w] of [[0.268, 0.046, 0.118], [0.176, 0.042, 0.112], [0.09, 0.04, 0.104]]) {
      k.armorOn(TORSO, petrol, waist, 0, y, [[-w, h + 0.012], [-0.05, h], [0.05, h], [w, h + 0.012], [w - 0.006, -h + 0.014], [0.05, -h], [-0.05, -h], [-w + 0.006, -h + 0.014]], FLAT);
      k.pair(TORSO, petrol, waist, 0, y, [[w + 0.005, h + 0.012], [w + 0.07, h + 0.022], [0.29, h + 0.01], [0.29, -h + 0.012], [w + 0.06, -h + 0.024], [w, -h + 0.014]], FLAT);
    }
    k.crease(TORSO, waist, 0, 0.15, [[0.034, 0.03], [0.034, -0.012]], undefined, 0.002);
    back(k);
    if (!riveted) return;
    for (const e of [-1, 1]) {
      const at = points => path(points).map(([x, y]) => [x * e, y]);
      rivets(k, TORSO, waist, 0, 0.44, at([[0.03, 0.128], [0.12, 0.136], [0.19, 0.108], [0.225, 0.07]]), k.chrome, 0.0425);
      rivets(k, TORSO, waist, 0, 0.44, at([[0.02, -0.094], [0.06, -0.098], [0.1, -0.12], [0.135, -0.148], [0.17, -0.153], [0.24, -0.11], [0.285, -0.05]]), k.chrome, 0.0425);
      rivets(k, TORSO, waist, 0, 0.44, at([[0.12, 0.004], [0.19, 0.045], [0.28, 0.062]]), k.chrome, 0.0425);
      rivets(k, TORSO, waist, 0, 0.44, at([[0.11, -0.03], [0.18, 0.0], [0.28, 0.014]]), k.chrome, 0.0425);
      rivets(k, TORSO, waist, 0, 0.44, at([[0.11, -0.068], [0.18, -0.05], [0.28, -0.04]]), k.chrome, 0.0425);
      rivets(k, TORSO, waist, 0, 0.462, k.oval(0, 0, 0.049, 0.058, 16), k.chrome, 0.0425);
    }
  },
  arm(k, sleeve) {
    const { upper, shoulder, s } = k;
    bigCap(k, 0.016);
    k.cover(upper, k.petrol, shoulder, -0.335, 0, 0.009);
    k.cover(upper, sleeve, shoulder, -0.285, -0.09, 0.0125);
    k.armorOn(upper, sleeve, shoulder, s * 0.7, -0.19, k.mirror([[-0.07, 0.09], [0.06, 0.09], [0.075, 0.02], [0.062, -0.06], [0.02, -0.086], [-0.06, -0.07], [-0.075, 0]], s), { ...FLAT, thick: 0.007 });
    k.crease(upper, shoulder, s * 0.7, -0.19, k.mirror([[-0.07, -0.02], [-0.02, -0.028], [0.066, -0.02]], s), 0.0335);
    k.crease(upper, shoulder, s * 0.7, -0.19, k.mirror([[0.01, 0.04], [0.066, 0.046]], s), 0.0335);
    disc(k, 0.026, shoulder, s * 0.056, -0.322, -0.004, true);
  },
  forearm(k, cuff) {
    const { lower, elbow, s, side } = k;
    k.armorOn(lower, cuff, elbow, s * 0.5, -0.052, k.mirror([[-0.07, 0.022], [0.02, 0.026], [0.06, 0.012], [0.05, -0.02], [-0.01, -0.036], [-0.07, -0.02]], s), { ...FLAT, lift: 0.012 });
    k.armorOn(lower, k.petrol, elbow, s * side, -0.13, k.mirror([[-0.055, 0.085], [0.0, 0.112], [0.055, 0.1], [0.068, 0.03], [0.05, -0.085], [-0.045, -0.085], [-0.062, 0.01]], s), { ...FLAT, lift: 0.014, thick: 0.013, bevel: 0.007 });
    k.crease(lower, elbow, s * side, -0.13, k.mirror([[-0.05, 0.02], [0.0, 0.034], [0.03, -0.01], [0.034, -0.08]], s), 0.0445);
    k.armorOn(lower, k.petrol, elbow, -s * 0.5, -0.15, [[-0.04, 0.07], [0.04, 0.07], [0.03, -0.08], [-0.03, -0.08]], { ...FLAT, lift: 0.012 });
    k.armorOn(lower, k.petrol, elbow, s * side, -0.24, k.mirror([[-0.05, 0.02], [0.05, 0.03], [0.056, -0.05], [0.0, -0.07], [-0.05, -0.05]], s), { ...FLAT, lift: 0.02, thick: 0.009 });
  },
  thigh(k, gold) {
    const { upper, hip, s } = k;
    k.cover(upper, k.petrol, hip, -0.41, -0.03, 0.01);
    k.armorOn(upper, gold, hip, s * 0.34, -0.165, k.mirror([[-0.075, 0.1], [-0.05, 0.125], [0.08, 0.128], [0.1, 0.09], [0.096, -0.06], [0.076, -0.128], [-0.064, -0.128], [-0.08, -0.05]], s), { ...FLAT, thick: 0.007 });
    // Aufgesetztes Bogenfeld mit Schlitz darüber
    k.armorOn(upper, gold, hip, s * 0.3, -0.19, k.mirror([[-0.046, -0.02], [-0.04, 0.026], [-0.02, 0.05], [0.014, 0.05], [0.036, 0.026], [0.042, -0.02], [0.036, -0.085], [-0.04, -0.085]], s), { lift: 0.022, thick: 0.009, bevel: 0.006, tier: 0 });
    k.crease(upper, hip, s * 0.3, -0.12, [[0, 0.036], [0, -0.012]], 0.0335, 0.0022);
    k.armorOn(upper, gold, hip, s * 0.2, -0.335, k.mirror([[-0.09, 0.03], [-0.03, 0.022], [0.03, 0.022], [0.12, 0.04], [0.13, 0.0], [0.07, -0.026], [0.03, -0.05], [-0.03, -0.05], [-0.09, -0.006]], s), FLAT);
    k.crease(upper, hip, s * 0.2, -0.335, k.mirror([[-0.086, 0.006], [-0.03, -0.014], [0.03, -0.014], [0.09, 0.012]], s));
    k.armorOn(upper, k.petrol, hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
    disc(k, 0.021, hip, s * 0.078, -0.385, -0.012, true);
  },
  shin(k, gold) {
    const { lower, knee } = k;
    k.cover(lower, k.petrol, knee, -0.47, -0.02, 0.011);
    k.armorOn(lower, k.petrol, knee, 0, -0.03, [[-0.046, 0.06], [0.046, 0.06], [0.056, 0.01], [0.04, -0.07], [0.018, -0.1], [-0.018, -0.1], [-0.04, -0.07], [-0.056, 0.01]], BIG);
    for (const e of [-1, 1]) {
      k.armorOn(lower, gold, knee, e * 0.98, -0.06, k.mirror([[-0.008, 0.044], [0.02, 0.02], [0.012, -0.026], [-0.012, -0.052], [-0.018, -0.01]], e), FLAT);
      // Wadenschale mit hoher Spitze außen
      k.armorOn(lower, k.petrol, knee, e * 1.7, -0.22, k.mirror([[-0.066, 0.05], [-0.03, 0.1], [0.03, 0.15], [0.07, 0.12], [0.075, -0.06], [0.04, -0.17], [-0.04, -0.17], [-0.06, -0.04]], e), { ...FLAT, thick: 0.013, bevel: 0.007 });
      k.crease(lower, knee, e * 1.7, -0.22, k.mirror([[-0.05, 0.0], [0.0, -0.05], [0.02, -0.15]], e), 0.0435);
    }
    k.armorOn(lower, k.petrol, knee, 0, -0.29, [[-0.044, 0.13], [-0.016, 0.098], [0.016, 0.098], [0.044, 0.13], [0.046, 0.0], [0.034, -0.14], [-0.034, -0.14], [-0.046, 0.0]], FLAT);
    k.crease(lower, knee, 0, -0.38, [[-0.04, 0.02], [0, 0.0], [0.04, 0.02]]);
  },
  boot: k => boots(k),
};

// ---------- Mark 4 und 6: breite Brust, darunter ein Bauch aus geschwungenen V-Platten ----------
const curvedBelly = (k, line) => {
  const { waist, petrol } = k;
  k.armorOn(TORSO, petrol, waist, 0, 0.19, [[-0.07, 0.13], [-0.04, 0.142], [0.04, 0.142], [0.07, 0.13], [0.105, 0.04], [0.09, -0.03], [0.04, -0.12], [0, -0.142], [-0.04, -0.12], [-0.09, -0.03], [-0.105, 0.04]], { ...FLAT, thick: 0.012, bevel: 0.008 });
  for (const [i, y] of [0.225, 0.155, 0.09].entries()) {
    const w = 0.074 - i * 0.012;
    k.armorOn(TORSO, line, waist, 0, y, k.strip([[-w, 0.075], [-w * 0.72, 0.026], [-0.016, 0], [0.016, 0], [w * 0.72, 0.026], [w, 0.075]], 0.0018), { lift: 0.0405, thick: 0.001, bevel: 0.0008, tier: 0 });
    if (i < 2) k.armorOn(TORSO, k.ink, waist, 0, y - 0.01, [[-0.01, 0.01], [0.01, 0.01], [0.007, -0.012], [-0.007, -0.012]], { ...LINE, lift: 0.0425 });
  }
  for (const [y, tilt] of [[0.262, 0.03], [0.2, 0.026], [0.138, 0.022], [0.07, 0.014]]) k.pair(TORSO, petrol, waist, 0, y, [[0.108, -0.012], [0.15, 0.022], [0.29, 0.03 + tilt], [0.29, -0.022 + tilt], [0.15, -0.036], [0.096, -0.066]], FLAT);
};
const broad = {
  hips(k) {
    k.cover(PELVIS, k.petrol, k.body, -0.11, 0.1, 0.011);
    k.armorOn(PELVIS, k.petrol, k.body, 0, 0.015, [[-0.14, 0.076], [-0.05, 0.046], [0.05, 0.046], [0.14, 0.076], [0.16, 0.02], [0.09, 0.0], [0.05, -0.02], [-0.05, -0.02], [-0.09, 0.0], [-0.16, 0.02]], HIGH);
    k.armorOn(PELVIS, k.petrol, k.body, 0, -0.05, [[-0.07, 0.044], [0.07, 0.044], [0.058, -0.02], [0.03, -0.068], [-0.03, -0.068], [-0.058, -0.02]], FLAT);
    k.creases(PELVIS, k.body, 0, 0.015, [[0.06, 0.036], [0.075, 0.0]], 0.0465);
    k.pair(PELVIS, k.petrol, k.body, 1.4, 0.02, [[-0.06, 0.066], [0.05, 0.075], [0.06, 0.0], [0.02, -0.06], [-0.05, -0.04]], FLAT);
    seatPlates(k);
  },
  chest(k) {
    const { waist, petrol } = k;
    k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
    k.pair(TORSO, petrol, waist, 0, 0.44, [[0.006, 0.13], [0.06, 0.146], [0.13, 0.15], [0.21, 0.11], [0.236, 0.05], [0.225, -0.04], [0.2, -0.13], [0.15, -0.155], [0.105, -0.13], [0.07, -0.098], [0.006, -0.098]], BIG);
    // Zwei breite Bänder laufen als V von den Schultern am Reaktor vorbei
    k.pair(TORSO, petrol, waist, 0, 0.44, [[0.19, 0.105], [0.218, 0.075], [0.105, -0.03], [0.062, -0.09], [0.03, -0.09], [0.05, -0.04]], { lift: 0.0275, thick: 0.007, bevel: 0.004, tier: 0 });
    k.armorOn(TORSO, k.ink, waist, 0, 0.55, [[-0.007, 0.03], [0.007, 0.03], [0.007, -0.045], [-0.007, -0.045]], { ...LINE, lift: 0.0432 });
    k.creases(TORSO, waist, 0, 0.44, [[0.06, 0.12], [0.1, 0.09], [0.13, 0.13]], 0.0432);
    k.creases(TORSO, waist, 0, 0.44, [[0.12, -0.05], [0.15, -0.1], [0.14, -0.14]], 0.0432);
    for (let i = 0; i < 2; i++) {
      k.pair(TORSO, k.ink, waist, 0, 0.405 - i * 0.026, [[0.168, 0.006], [0.215, 0.026], [0.218, 0.012], [0.17, -0.008]], { ...LINE, lift: 0.0432 });
      k.pair(TORSO, k.silver, waist, 0, 0.405 - i * 0.026, [[0.176, 0.004], [0.21, 0.019], [0.211, 0.011], [0.177, -0.004]], { lift: 0.0365, thick: 0.002, bevel: 0.001, tier: 0 });
    }
    k.pair(TORSO, petrol, waist, 0, 0.4, [[0.25, 0.08], [0.33, 0.1], [0.33, -0.08], [0.25, -0.1], [0.222, -0.08]], FLAT);
    back(k);
  },
};
// Kniepartie und Wade von Mark 4, 6 und 7: gestaffeltes Knie, hohe Wadenschale
export const tallShin = (k, block, edge) => {
  const { lower, knee, petrol } = k;
  k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
  k.armorOn(lower, block, knee, 0, 0.0, [[-0.04, 0.062], [0.04, 0.062], [0.052, 0.02], [0.046, -0.03], [0.02, -0.052], [-0.02, -0.052], [-0.046, -0.03], [-0.052, 0.02]], BIG);
  k.armorOn(lower, block, knee, 0, -0.086, [[-0.044, 0.046], [-0.02, 0.026], [0.02, 0.026], [0.044, 0.046], [0.04, 0.0], [0.014, -0.034], [-0.014, -0.034], [-0.04, 0.0]], FLAT);
  for (const e of [-1, 1]) {
    k.armorOn(lower, petrol, knee, e * 1.35, -0.2, k.mirror([[-0.05, 0.07], [-0.03, 0.12], [0.05, 0.14], [0.085, 0.07], [0.08, -0.05], [0.036, -0.15], [-0.01, -0.13], [-0.045, -0.03]], e), { ...FLAT, thick: 0.014, bevel: 0.009 });
    if (edge) k.armorOn(lower, edge, knee, e * 1.35, -0.2, k.mirror(k.strip([[-0.016, -0.14], [-0.054, -0.03], [-0.058, 0.07], [-0.036, 0.126]], 0.004), e), { ...FLAT, lift: 0.016 });
    k.crease(lower, knee, e * 1.35, -0.2, k.mirror([[-0.04, 0.03], [0.01, 0.0], [0.03, -0.12]], e), 0.045);
  }
  k.armorOn(lower, petrol, knee, 0, -0.29, [[-0.03, 0.15], [0.03, 0.15], [0.044, 0.02], [0.034, -0.14], [-0.034, -0.14], [-0.044, 0.02]], FLAT);
  for (const y of [-0.34, -0.4]) k.crease(lower, knee, 0, y, [[-0.036, 0.02], [0, 0.0], [0.036, 0.02]]);
};

export const EARLY = {
  // Höhlenanzug: geschweißte Eisenplatten auf Leder, Ketten und Rohre liegen offen
  mark1: {
    hips(k) {
      const { body, petrol, bone } = k;
      k.cover(PELVIS, k.leather, body, -0.12, 0.1, 0.009);
      k.armorOn(PELVIS, bone, body, 0, 0.0, [[-0.085, 0.09], [0.085, 0.09], [0.09, 0.03], [0.05, -0.02], [0.036, -0.09], [-0.036, -0.09], [-0.05, -0.02], [-0.09, 0.03]], { ...FLAT, thick: 0.012 });
      k.crease(PELVIS, body, 0, 0, [[-0.084, 0.05], [0.084, 0.05]], 0.042, 0.002);
      rivets(k, PELVIS, body, 0, 0, [[-0.07, 0.078], [0.07, 0.078], [-0.074, 0.036], [0.074, 0.036], [-0.026, -0.076], [0.026, -0.076]], k.steel, 0.0415, 0.005);
      k.cover(PELVIS, k.ink, body, 0.062, 0.088, 0.013);
      for (let i = 0; i < 9; i++) k.pair(PELVIS, k.steel, body, 0, 0.075, [[0.098 + i * 0.024, 0.009], [0.112 + i * 0.024, 0.009], [0.112 + i * 0.024, -0.009], [0.098 + i * 0.024, -0.009]], { lift: 0.018, thick: 0.004, bevel: 0.002, tier: 0 });
      // Zahnkranz an der Hüfte
      for (const e of [-1, 1]) for (const [r, material, lift] of [[0.056, k.ink, 0.02], [0.044, k.steel, 0.022], [0.03, k.ink, 0.036], [0.018, bone, 0.032]]) k.armorOn(PELVIS, material, body, e * 1.55, -0.02, k.oval(0, 0, r, r, 16), { lift, thick: 0.006, bevel: 0.002, tier: 0 });
      seatPlates(k, bone);
      k.chips(PELVIS, body, 0, 0, [[-0.08, 0.086], [0.08, 0.086], [0.084, 0.032], [0.046, -0.018], [0.032, -0.085]], 0.0418, 501, 22);
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, k.leather, waist, -0.01, 0.6, 0.009);
      // Breite Brustplatte aus drei verschweißten Blechen, steht weit vor
      k.pair(TORSO, petrol, waist, 0, 0.47, [[0.0, 0.13], [0.08, 0.128], [0.16, 0.13], [0.25, 0.1], [0.27, 0.02], [0.262, -0.05], [0.19, -0.07], [0.1, -0.05], [0.05, -0.012], [0, 0.0]], { ...FLAT, lift: 0.018, thick: 0.02, bevel: 0.009 });
      k.creases(TORSO, waist, 0, 0.47, [[0.075, 0.12], [0.068, 0.06], [0.09, 0.0], [0.13, -0.05]], 0.0605, 0.0022);
      rivets(k, TORSO, waist, 0, 0.47, [-1, 1].flatMap(e => [[0.1, 0.108], [0.22, 0.09], [0.245, 0.02], [0.24, -0.035], [0.17, -0.055]].map(([x, y]) => [x * e, y])), k.steel, 0.0595, 0.0055);
      k.chips(TORSO, waist, 0, 0.47, [[-0.24, 0.094], [-0.15, 0.122], [0.15, 0.122], [0.24, 0.094], [0.258, 0.0], [0.19, -0.062]], 0.06, 511, 40);
      // Reaktor im schweren runden Gehäuse
      for (const [r, deep, material] of [[0.062, 0.05, k.steel], [0.053, 0.06, k.ink], [0.046, 0.064, bone], [0.037, 0.068, k.glow]]) k.solid(() => k.tube(r, r, deep, 24).rotateX(Math.PI / 2), material, 0, 0.44, -0.172, waist);
      // Spitze Seitenbleche und die gewölbte Bauchplatte
      k.pair(TORSO, bone, waist, 0, 0.32, [[0.06, 0.06], [0.1, 0.086], [0.2, 0.07], [0.215, 0.0], [0.17, -0.09], [0.13, -0.03], [0.09, 0.0]], { ...FLAT, thick: 0.009 });
      k.armorOn(TORSO, bone, waist, 0, 0.235, [[-0.075, 0.085], [-0.04, 0.066], [0.04, 0.066], [0.075, 0.085], [0.1, 0.03], [0.096, -0.08], [-0.096, -0.08], [-0.1, 0.03]], { ...FLAT, lift: 0.02, thick: 0.014, bevel: 0.008 });
      rivets(k, TORSO, waist, 0, 0.235, [[-0.08, -0.066], [0.08, -0.066], [-0.084, 0.03], [0.084, 0.03]], k.steel, 0.0515, 0.005);
      k.chips(TORSO, waist, 0, 0.235, [[-0.07, 0.078], [-0.094, 0.03], [-0.09, -0.074], [0.09, -0.074], [0.094, 0.03]], 0.0518, 521, 30);
      for (const [y, material] of [[0.128, k.steel], [0.1, k.ink]]) k.cover(TORSO, material, waist, y, y + 0.02, 0.016);
      // Darunter Kettengurt und ein schmales Bauchblech
      k.cover(TORSO, k.ink, waist, 0.03, 0.062, 0.015);
      for (let i = 0; i < 11; i++) k.pair(TORSO, k.steel, waist, 0, 0.046, [[0.006 + i * 0.028, 0.01], [0.022 + i * 0.028, 0.01], [0.022 + i * 0.028, -0.01], [0.006 + i * 0.028, -0.01]], { lift: 0.02, thick: 0.004, bevel: 0.002, tier: 0 });
      k.pair(TORSO, petrol, waist, 0, 0.16, [[0.104, 0.06], [0.3, 0.075], [0.3, -0.03], [0.112, -0.03]], FLAT);
      for (const e of [-1, 1]) k.armorOn(TORSO, k.steel, waist, e * 1.4, 0.24, k.strip([[-0.03, 0.12], [0.01, 0.04], [-0.01, -0.06], [0.03, -0.13]], 0.007), { lift: 0.014, thick: 0.009, bevel: 0.004, tier: 0 });
      // Tornister mit zwei Flaschen
      k.armorOn(TORSO, petrol, waist, BEHIND, 0.4, [[-0.14, 0.15], [0.14, 0.15], [0.15, -0.14], [-0.15, -0.14]], { ...FLAT, thick: 0.03, bevel: 0.009 });
      for (const e of [-1, 1]) k.solid(() => k.tube(0.045, 0.045, 0.26, 16), k.steel, e * 0.07, 0.4, 0.2, waist);
      for (const [x, y] of [[0.115, 0.6], [-0.115, 0.6]]) k.solid(() => k.box(0.03, 0.02, 0.05), k.ink, x, y, -0.05, waist, -0.4);
    },
    arm(k) {
      const { upper, shoulder, crown, s, petrol, bone } = k;
      k.solid(() => k.ball(0.112), petrol, 0, 0, 0, crown);
      k.solid(() => k.tube(0.104, 0.118, 0.05, 20), petrol, s * 0.01, -0.056, 0, crown);
      k.crease(round(0.114), crown, s * k.side, -0.05, [[-0.16, 0.02], [0.16, 0.02]], 0.002, 0.002);
      disc(k, 0.04, crown, -s * 0.03, -0.01, -0.104, false, k.steel, bone);
      k.solid(() => k.box(0.02, 0.026, 0.12), k.ink, -s * 0.06, 0.1, 0, crown);
      k.cover(upper, k.leather, shoulder, -0.335, -0.05, 0.007);
      k.cover(upper, petrol, shoulder, -0.25, -0.1, 0.014);
      k.crease(upper, shoulder, s * 0.6, -0.17, [[0, 0.07], [0, -0.07]], 0.016, 0.002);
      k.cover(upper, k.steel, shoulder, -0.262, -0.244, 0.018);
      rivets(k, upper, shoulder, s * 0.6, -0.17, [[0.014, 0.05], [0.014, 0], [0.014, -0.05]], bone, 0.0145, 0.0045);
    },
    forearm(k) {
      const { lower, elbow, s, petrol, bone } = k;
      k.cover(lower, petrol, elbow, -0.27, -0.04, 0.014);
      k.armorOn(lower, bone, elbow, s * 1.4, -0.15, k.mirror([[-0.08, 0.11], [0.08, 0.11], [0.085, -0.1], [-0.075, -0.1]], s), { ...FLAT, lift: 0.018, thick: 0.018, bevel: 0.006 });
      rivets(k, lower, elbow, s * 1.4, -0.15, [[-0.066, 0.095], [0.066, 0.095], [0.07, -0.085], [-0.062, -0.085]], k.steel, 0.0545, 0.005);
      k.chips(lower, elbow, s * 1.4, -0.15, [[-0.074, 0.104], [0.074, 0.104], [0.078, -0.094], [-0.07, -0.094]], 0.0548, 541 + s, 26);
      for (const y of [-0.05, -0.25]) k.cover(lower, k.steel, elbow, y - 0.012, y + 0.008, 0.02);
      if (s < 0) { // Flammenwerfer: zwei Rohre unter dem Arm
        for (const x of [-0.018, 0.018]) k.solid(() => k.tube(0.011, 0.011, 0.26, 10), k.ink, x, -0.17, -0.078, elbow);
        k.solid(() => k.box(0.07, 0.05, 0.03), k.steel, 0, -0.1, -0.078, elbow);
      } else { // Rakete auf der Außenseite
        k.solid(() => k.tube(0.02, 0.02, 0.15, 14), k.brass, 0.1, -0.12, 0, elbow);
        k.solid(() => k.ball(0.02), k.brass, 0.1, -0.195, 0, elbow);
        for (const y of [-0.08, -0.15]) k.solid(() => k.box(0.05, 0.014, 0.046), k.ink, 0.092, y, 0, elbow);
      }
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, k.leather, hip, -0.41, 0.0, 0.009);
      k.cover(upper, petrol, hip, -0.28, -0.05, 0.016);
      k.armorOn(upper, bone, hip, s * 0.35, -0.16, k.mirror([[-0.095, 0.11], [0.12, 0.125], [0.126, -0.1], [-0.09, -0.125]], s), { ...FLAT, lift: 0.018, thick: 0.014, bevel: 0.006 });
      k.crease(upper, hip, s * 0.35, -0.16, k.mirror([[-0.092, 0.02], [0.122, 0.036]], s), 0.0505, 0.0022);
      for (const y of [0.07, -0.07]) k.armorOn(upper, k.ink, hip, s * 1.35, -0.16 + y, [[-0.012, 0.018], [0.012, 0.018], [0.012, -0.018], [-0.012, -0.018]], { lift: 0.05, thick: 0.008, bevel: 0.003, tier: 0 });
      k.chips(upper, hip, s * 0.35, -0.16, k.mirror([[-0.088, 0.104], [0.112, 0.118], [0.118, -0.094], [-0.084, -0.118], [-0.088, 0.104]], s), 0.0508, 551 + s, 34);
      // Kniegelenk mit Bolzen
      k.armorOn(upper, bone, hip, 0, -0.35, [[-0.04, 0.05], [0.04, 0.05], [0.056, 0.0], [0.05, -0.06], [-0.05, -0.06], [-0.056, 0.0]], { ...FLAT, lift: 0.02, thick: 0.018, bevel: 0.008 });
      k.solid(() => k.tube(0.022, 0.022, 0.05, 16).rotateX(Math.PI / 2), k.steel, 0, -0.345, -0.1, hip);
      for (const e of [-1, 1]) disc(k, 0.036, hip, e * 0.084, -0.39, 0, true, k.steel, bone);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, k.leather, knee, -0.48, -0.03, 0.008);
      k.cover(lower, petrol, knee, -0.2, -0.05, 0.016);
      // Langes flaches Schienbeinblech, am Bügel aufgehängt
      k.solid(() => k.plate([[-0.066, 0.13], [0.066, 0.13], [0.072, 0.05], [0.07, -0.18], [-0.07, -0.18], [-0.072, 0.05]], 0.016, 0.006), bone, 0, -0.2, -0.094, knee, 0.03);
      k.solid(() => k.plate([[-0.05, 0.05], [0.05, 0.05], [0.056, -0.05], [-0.056, -0.05]], 0.02, 0.006), petrol, 0, -0.09, -0.108, knee);
      for (const x of [-0.026, 0, 0.026]) k.solid(() => k.box(0.012, 0.075, 0.014), k.steel, x, -0.09, -0.126, knee);
      for (const [x, y] of [[-0.054, -0.04], [0.054, -0.04], [-0.054, -0.36], [0.054, -0.36]]) k.solid(() => k.tube(0.006, 0.006, 0.01, 8).rotateX(Math.PI / 2), k.steel, x, y - 0.0, -0.11, knee);
      for (const e of [-1, 1]) {
        k.solid(() => k.box(0.014, 0.4, 0.03), k.steel, e * 0.088, -0.22, 0.012, knee);
        k.solid(() => k.tube(0.008, 0.008, 0.34, 8), k.ink, e * 0.07, -0.24, 0.07, knee);
      }
      k.armorOn(lower, petrol, knee, BEHIND, -0.22, [[-0.07, 0.12], [0.07, 0.12], [0.06, -0.16], [-0.06, -0.16]], { ...FLAT, lift: 0.018, thick: 0.012 });
      k.solid(() => k.torus(0.05, 0.007, Math.PI).rotateY(Math.PI / 2), k.steel, s * 0.1, -0.06, 0, knee, 0, 0, 0);
    },
    boot(k) {
      const { ankle, petrol, bone } = k;
      k.cover(BOOT, petrol, ankle, -0.05, 0.05, 0.01);
      k.solid(() => k.sphere(0.066, 0.062, 0.08), bone, 0, -0.084, -0.14, ankle);
      k.cover(BOOT, k.steel, ankle, -0.1, -0.072, 0.014);
      k.armorOn(BOOT, bone, ankle, 0, -0.01, [[-0.054, 0.04], [0.054, 0.04], [0.06, -0.03], [-0.06, -0.03]], { lift: 0.012, thick: 0.01, bevel: 0.005, tier: 0 });
      k.crease(BOOT, ankle, 0, -0.01, [[-0.05, 0.006], [0.05, 0.006]], 0.0305, 0.002);
    },
  },

  mark2: {
    hips: classic.hips,
    torso: k => classic.torso(k, true),
    arm: k => classic.arm(k, k.petrol),
    forearm: k => classic.forearm(k, k.petrol),
    thigh(k) {
      classic.thigh(k, k.petrol);
      const { upper, hip, s } = k;
      rivets(k, upper, hip, s * 0.34, -0.165, k.mirror(path([[-0.066, 0.09], [-0.07, -0.05], [-0.056, -0.116], [0.066, -0.116], [0.086, -0.056], [0.09, 0.08]]), s), k.chrome, 0.031);
    },
    shin: k => classic.shin(k, k.bone),
    boot: k => classic.boot(k),
  },

  mark3: {
    hips: classic.hips,
    torso: k => classic.torso(k, false),
    arm: k => classic.arm(k, k.bone),
    forearm: k => classic.forearm(k, k.bone),
    thigh: k => classic.thigh(k, k.bone),
    shin: k => classic.shin(k, k.bone),
    boot: k => classic.boot(k),
  },

  // Glatter als Mark 3: V-Bänder auf der Brust, goldene Linien im Bauch, lange Goldstreifen am Schenkel
  mark4: {
    hips: broad.hips,
    torso(k) { broad.chest(k); arc(k, 0.462, 0.036, 0.048); curvedBelly(k, k.bone); },
    arm(k) {
      const { upper, shoulder, s, petrol, bone } = k;
      bigCap(k, 0.004);
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, bone, shoulder, s * 0.35, -0.18, k.mirror([[-0.034, 0.08], [0.034, 0.08], [0.042, 0.05], [0.042, -0.05], [0.03, -0.085], [-0.03, -0.085], [-0.042, -0.05], [-0.042, 0.05]], s), BIG);
      for (const y of [-0.02, -0.052]) k.crease(upper, shoulder, s * 0.35, -0.18, [[-0.04, y], [0.04, y]], 0.0415);
      k.armorOn(upper, petrol, shoulder, s * 1.6, -0.19, [[-0.05, 0.08], [0.05, 0.08], [0.045, -0.08], [-0.045, -0.08]], FLAT);
      for (let i = 0; i < 3; i++) k.cover(upper, i % 2 ? k.ink : k.steel, shoulder, -0.33 + i * 0.014, -0.32 + i * 0.014, 0.013);
    },
    forearm(k) {
      const { lower, elbow, s, side, petrol } = k;
      k.armorOn(lower, petrol, elbow, s * 1.2, -0.13, k.mirror([[-0.06, 0.09], [0.03, 0.11], [0.07, 0.06], [0.062, -0.05], [0.03, -0.1], [-0.04, -0.09], [-0.066, 0.0]], s), { ...BIG, thick: 0.014 });
      k.crease(lower, elbow, s * 1.2, -0.13, k.mirror([[-0.056, 0.04], [0.0, 0.0], [0.01, -0.09]], s), 0.0455);
      k.armorOn(lower, petrol, elbow, s * side, -0.245, k.mirror([[-0.045, 0.02], [0.05, 0.034], [0.06, -0.05], [-0.045, -0.06]], s), { ...FLAT, lift: 0.022, thick: 0.01 });
      for (const y of [-0.226, -0.238]) k.cover(lower, k.ink, elbow, y - 0.0014, y + 0.0014, 0.0122);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      // Goldbahn, unten in zwei Zinken geteilt
      k.armorOn(upper, bone, hip, s * 0.45, -0.19, k.mirror([[-0.06, 0.13], [0.07, 0.15], [0.085, 0.08], [0.076, -0.06], [0.056, -0.15], [0.026, -0.165], [0.018, -0.08], [-0.004, -0.076], [-0.012, -0.15], [-0.04, -0.12], [-0.064, -0.02]], s), { ...FLAT, thick: 0.009 });
      k.armorOn(upper, petrol, hip, s * 0.45, -0.19, k.mirror([[0.012, -0.09], [0.0, -0.088], [-0.006, -0.155], [0.004, -0.175], [0.02, -0.165]], s), FLAT);
      k.crease(upper, hip, s * 0.45, -0.19, k.mirror([[0.012, 0.09], [0.008, 0.0]], s), 0.0375, 0.0026);
      k.armorOn(upper, petrol, hip, -s * 0.5, -0.2, k.mirror([[-0.04, 0.12], [0.04, 0.1], [0.036, -0.1], [-0.03, -0.14]], s), FLAT);
      k.armorOn(upper, petrol, hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
    },
    shin: k => tallShin(k, k.petrol, k.silver),
    boot: k => boots(k, false),
  },

  // Kofferanzug: silberne Rippen und offene Technik, alles aus schmalen klappbaren Segmenten
  mark5: {
    hips(k) {
      const { body, petrol, silver } = k;
      k.cover(PELVIS, petrol, body, -0.11, 0.1, 0.009);
      k.armorOn(PELVIS, petrol, body, 0, 0.045, [[-0.12, 0.05], [0.12, 0.05], [0.13, 0.0], [0.07, -0.02], [-0.07, -0.02], [-0.13, 0.0]], HIGH);
      k.armorOn(PELVIS, petrol, body, 0, -0.05, [[-0.06, 0.06], [0.06, 0.06], [0.05, -0.02], [0.028, -0.068], [-0.028, -0.068], [-0.05, -0.02]], FLAT);
      k.creases(PELVIS, body, 0, 0.045, [[0.06, 0.044], [0.066, -0.016]], 0.0465);
      k.pair(PELVIS, silver, body, 0, 0.066, [[0.074, 0.016], [0.086, 0.016], [0.086, -0.012], [0.074, -0.012]], { lift: 0.036, thick: 0.003, bevel: 0.002, tier: 0 });
      hipDiscs(k, 0.046); seatPlates(k);
    },
    torso(k) {
      const { waist, petrol, bone, silver, steel } = k;
      k.cover(TORSO, k.tech, waist, -0.01, 0.6, 0.009);
      k.cover(TORSO, petrol, waist, 0.545, 0.612, 0.013);
      k.pair(TORSO, petrol, waist, 0, 0.53, [[0.0, 0.07], [0.06, 0.076], [0.15, 0.066], [0.2, 0.03], [0.12, 0.022], [0.045, 0.0], [0, 0.0]], FLAT);
      k.creases(TORSO, waist, 0, 0.53, [[0.05, 0.07], [0.055, 0.012]]);
      // Fächer aus silbernen Rippen über der offenen Brust
      for (let i = 0; i < 7; i++) {
        const [a, b] = [0.052 + i * 0.026, 0.056 + i * 0.031];
        k.pair(TORSO, i % 2 ? silver : bone, waist, 0, 0.48, [[a, 0.066 - i * 0.004], [a + 0.021, 0.064 - i * 0.004], [b + 0.024, -0.012 - Math.abs(i - 3) * 0.003], [b + 0.012, -0.03 - Math.abs(i - 3) * 0.002], [b, -0.014 - Math.abs(i - 3) * 0.003]], { lift: 0.02 + (i % 2) * 0.003, thick: 0.008, bevel: 0.004, tier: 0 });
      }
      for (const e of [-1, 1]) for (const [material, seed, lift] of [[steel, 61, 0.012], [silver, 87, 0.015], [k.ink, 93, 0.0135]]) k.guts(TORSO, waist, e * 0.62, 0.4, 0.062, 0.05, 40, seed + e, material, lift);
      k.armorOn(TORSO, bone, waist, 0, 0.45, [[-0.05, 0.07], [0.05, 0.07], [0.056, 0.02], [0.04, -0.056], [0.03, -0.072], [-0.03, -0.072], [-0.04, -0.056], [-0.056, 0.02]], BIG);
      arc(k, 0.462, 0.033, 0.042);
      // Wirbelsäule vorn: sechs silberne Glieder mit Zähnen zu beiden Seiten
      for (let i = 0; i < 7; i++) {
        const [y, w] = [0.348 - i * 0.05, 0.05 + Math.min(i, 3) * 0.003];
        k.armorOn(TORSO, bone, waist, 0, y, [[-w, 0.022], [w, 0.022], [w - 0.004, -0.018], [0.02, -0.022], [-0.02, -0.022], [-w + 0.004, -0.018]], { ...FLAT, thick: 0.009 });
        k.pair(TORSO, silver, waist, 0, y, [[w + 0.004, 0.018], [w + 0.03, 0.022], [w + 0.046, 0.008], [w + 0.03, 0.002], [w + 0.034, -0.012], [w + 0.002, -0.014]], FLAT);
      }
      // Rote Flanken, oben ein Zacken in die Technik
      k.pair(TORSO, petrol, waist, 0, 0.3, [[0.17, 0.1], [0.23, 0.06], [0.33, 0.08], [0.33, -0.1], [0.12, -0.1], [0.126, -0.02], [0.16, 0.02]], FLAT);
      k.pair(TORSO, petrol, waist, 0, 0.12, [[0.112, 0.075], [0.33, 0.075], [0.33, -0.06], [0.1, -0.06]], FLAT);
      for (const y of [0.3, 0.24, 0.13, 0.08]) k.creases(TORSO, waist, 0, y, [[0.13, 0], [0.2, 0.012], [0.3, 0.02]]);
      k.pair(TORSO, silver, waist, 0, 0.34, [[0.17, 0.07], [0.2, 0.05], [0.18, -0.02], [0.14, -0.045]], HIGH);
      back(k);
    },
    arm(k) {
      const { upper, shoulder, crown, s, petrol, bone, silver } = k;
      k.solid(() => k.shell([[0.002, 0.098], [0.04, 0.092], [0.078, 0.068], [0.1, 0.028], [0.108, -0.02], [0.112, -0.064], [0.106, -0.07]], 1.02), petrol, 0, 0.002, 0, crown);
      for (const y of [0.012, -0.022]) k.crease(round(0.107), crown, s * k.side, y, [[-0.16, 0], [0.16, 0]], 0.0015, 0.0018);
      k.crease(round(0.107), crown, s * 0.9, -0.02, [[0.0, 0.05], [0.01, -0.045]], 0.003);
      k.cover(upper, k.tech, shoulder, -0.335, 0, 0.008);
      for (let i = 0; i < 4; i++) k.cover(upper, i % 2 ? silver : bone, shoulder, -0.13 - i * 0.034, -0.1 - i * 0.034, 0.015 - i * 0.001);
      for (let i = 0; i < 5; i++) k.cover(upper, i % 2 ? k.ink : silver, shoulder, -0.252 - i * 0.015, -0.24 - i * 0.015, 0.012);
    },
    forearm(k) {
      const { lower, elbow, s, side, petrol, silver } = k;
      for (let i = 0; i < 5; i++) k.armorOn(lower, petrol, elbow, s * side, -0.055 - i * 0.04, k.mirror([[-0.085, 0.022], [0.0, 0.03], [0.085, 0.022], [0.08, -0.016], [0.0, -0.01], [-0.08, -0.016]], s), { ...FLAT, lift: 0.0125 + (i % 2) * 0.002 });
      k.cover(lower, silver, elbow, -0.05, -0.034, 0.014);
      for (let i = 0; i < 4; i++) k.armorOn(lower, silver, elbow, -s * 0.35, -0.08 - i * 0.04, [[-0.016, 0.012], [0.016, 0.012], [0.014, -0.012], [-0.014, -0.012]], { lift: 0.014, thick: 0.004, bevel: 0.002, tier: 0 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.009);
      k.armorOn(upper, bone, hip, s * 0.22, -0.2, k.mirror([[-0.03, 0.14], [0.06, 0.16], [0.074, 0.06], [0.056, -0.04], [0.066, -0.17], [-0.05, -0.17], [-0.07, -0.08], [-0.05, 0.02]], s), { ...FLAT, thick: 0.009 });
      // Gestaffelte Winkel nach unten
      for (let i = 0; i < 6; i++) k.crease(upper, hip, s * 0.22, -0.1 - i * 0.034, k.mirror([[-0.036 - i * 0.003, 0.036], [0.006, 0.0], [0.058, 0.046]], s), 0.0375, 0.0016);
      k.crease(upper, hip, s * 0.22, -0.2, k.mirror([[0.006, 0.12], [0.006, -0.12]], s), 0.0375);
      k.armorOn(upper, petrol, hip, s * 1.25, -0.2, k.mirror([[-0.02, 0.13], [0.05, 0.14], [0.05, -0.12], [-0.006, -0.16], [-0.034, -0.05]], s), HIGH);
      k.armorOn(upper, petrol, hip, -s * 0.55, -0.16, k.mirror([[-0.03, 0.09], [0.03, 0.06], [0.034, -0.02], [-0.006, -0.08], [-0.034, -0.05]], s), HIGH);
      k.armorOn(upper, bone, hip, s * 1.15, -0.34, k.mirror([[-0.02, 0.05], [0.03, 0.02], [0.03, -0.05], [-0.024, -0.05]], s), HIGH);
      k.armorOn(upper, petrol, hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
    },
    shin(k) {
      const { lower, knee, petrol, silver, steel } = k;
      k.cover(lower, k.tech, knee, -0.47, -0.03, 0.007);
      k.cover(lower, petrol, knee, -0.24, -0.03, 0.01);
      k.armorOn(lower, petrol, knee, 0, 0.0, [[-0.034, 0.07], [0.034, 0.07], [0.054, 0.02], [0.05, -0.028], [-0.05, -0.028], [-0.054, 0.02]], BIG);
      k.armorOn(lower, silver, knee, 0, -0.04, [[-0.04, 0.006], [0.04, 0.006], [0.036, -0.008], [-0.036, -0.008]], FLAT);
      k.armorOn(lower, petrol, knee, 0, -0.1, [[-0.05, 0.05], [0.05, 0.05], [0.054, 0.0], [0.034, -0.05], [-0.034, -0.05], [-0.054, 0.0]], BIG);
      k.armorOn(lower, petrol, knee, 0, -0.22, [[-0.046, 0.066], [0.046, 0.066], [0.03, -0.03], [0.02, -0.06], [-0.02, -0.06], [-0.03, -0.03]], FLAT);
      for (const y of [-0.16, -0.2]) k.crease(lower, knee, 0, y, [[-0.05, 0.02], [0, 0.0], [0.05, 0.02]]);
      k.armorOn(lower, petrol, knee, 0, -0.38, [[-0.03, 0.07], [0.03, 0.07], [0.036, 0.0], [0.034, -0.07], [-0.034, -0.07], [-0.036, 0.0]], BIG);
      k.armorOn(lower, silver, knee, 0, -0.3, [[-0.044, 0.014], [0.044, 0.014], [0.036, -0.012], [-0.036, -0.012]], FLAT);
      // Aufgeklappte Lamellen am Knöchel: rot außen, schwarz innen, an silbernen Hebeln
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) {
        const [y, w] = [-0.275 - i * 0.045, 0.082 - i * 0.012];
        const fin = () => k.plate([[0, 0.026], [w * 0.5, 0.034], [w, 0.012], [w * 1.06, -0.022], [w * 0.55, -0.006], [0, -0.012]].map(([x, v]) => [x * e, v]).sort(() => 0), 0.05, 0.003);
        k.solid(fin, k.ink, e * 0.056, y, 0.018, knee, 0, e * -0.35);
        k.solid(() => k.plate([[w * 0.46, 0.038], [w, 0.016], [w * 1.12, -0.026], [w * 0.98, 0.006]].map(([x, v]) => [x * e, v]), 0.058, 0.003), petrol, e * 0.056, y, 0.018, knee, 0, e * -0.35);
        k.solid(() => k.box(0.06, 0.008, 0.01), i % 2 ? steel : silver, e * 0.06, y + 0.006, -0.02, knee, 0, 0, e * 0.35);
      }
      k.armorOn(lower, petrol, knee, BEHIND, -0.16, [[-0.06, 0.1], [0.06, 0.1], [0.05, -0.08], [-0.05, -0.08]], FLAT);
    },
    boot: k => boots(k, false),
  },

  // Dreieckiger Reaktor, ganz goldene Oberschenkel
  mark6: {
    hips: broad.hips,
    torso(k) {
      const { waist } = k;
      broad.chest(k);
      const tri = q => [[-0.052, 0.03], [0.052, 0.03], [0.054, 0.022], [0.007, -0.046], [-0.007, -0.046], [-0.054, 0.022]].map(([x, y]) => [x * q * 1.22, y * q * 1.18]);
      k.armorOn(TORSO, k.ink, waist, 0, 0.468, tri(1.34), { lift: 0.047, thick: 0.002, bevel: 0.001 });
      k.armorOn(TORSO, k.silver, waist, 0, 0.468, tri(1.2), { lift: 0.0415, thick: 0.002, bevel: 0.0015, tier: 0 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.468, tri(1.04), { lift: 0.058, thick: 0.002, bevel: 0.0015 });
      curvedBelly(k, k.ink);
    },
    arm(k) {
      const { upper, shoulder, s, bone } = k;
      bigCap(k, 0.004);
      k.cover(upper, k.slate, shoulder, -0.335, 0, 0.009);
      k.armorOn(upper, bone, shoulder, s * 1.1, -0.17, k.mirror([[-0.05, 0.09], [0.075, 0.09], [0.075, -0.08], [0.01, -0.09], [-0.014, -0.04], [-0.05, -0.01], [-0.034, 0.03]], s), { ...FLAT, thick: 0.009 });
      k.crease(upper, shoulder, s * 1.1, -0.17, k.mirror([[-0.04, 0.03], [0.02, 0.01], [0.03, -0.08]], s), 0.0375);
      k.creases(upper, shoulder, 0.2, -0.17, [[-0.03, 0.03], [0.03, 0.01]], 0.0115);
      for (let i = 0; i < 5; i++) k.cover(upper, i % 2 ? k.ink : bone, shoulder, -0.34 + i * 0.013, -0.328 + i * 0.013, 0.013);
    },
    forearm: k => EARLY.mark4.forearm(k),
    thigh(k) {
      const { upper, hip, s, bone } = k;
      k.cover(upper, bone, hip, -0.41, -0.02, 0.011);
      k.armorOn(upper, bone, hip, s * 0.15, -0.17, k.mirror([[-0.07, 0.1], [0.06, 0.13], [0.074, 0.04], [0.05, -0.11], [0.02, -0.15], [-0.03, -0.13], [-0.066, -0.02]], s), { ...FLAT, thick: 0.007 });
      k.crease(upper, hip, s * 0.15, -0.17, k.mirror([[0.022, 0.1], [0.024, -0.04]], s), 0.0345, 0.0024);
      k.crease(upper, hip, s * 0.15, -0.17, k.mirror([[-0.03, 0.09], [-0.028, -0.09]], s), 0.0345);
      k.armorOn(upper, bone, hip, s * 1.2, -0.2, k.mirror([[-0.034, 0.12], [0.05, 0.13], [0.05, -0.1], [0.0, -0.16], [-0.03, -0.06]], s), FLAT);
      k.armorOn(upper, k.slate, hip, s * 0.75, -0.3, k.mirror([[0.0, 0.07], [0.02, 0.02], [0.016, -0.04], [-0.02, -0.056], [-0.022, 0.01]], s), HIGH);
      k.armorOn(upper, k.silver, hip, s * 1.5, -0.27, k.mirror([[-0.008, 0.1], [0.012, 0.06], [0.014, -0.05], [-0.012, -0.04]], s), HIGH);
      k.armorOn(upper, bone, hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
    },
    shin(k) {
      tallShin(k, k.slate, null);
      for (const e of [-1, 1]) k.armorOn(k.lower, k.silver, k.knee, e * 0.9, -0.03, k.mirror([[-0.01, 0.06], [0.014, 0.05], [0.01, -0.04], [-0.014, -0.02]], e), HIGH);
    },
    boot: k => boots(k, false),
  },

  // Raketenrucksack, silberne Blöcke auf dem Schenkel, goldene Spangen an den Rippen
  mark7: {
    hips: classic.hips,
    torso(k) {
      const { waist, petrol, bone, silver } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0.0, 0.126], [0.06, 0.138], [0.13, 0.148], [0.2, 0.12], [0.232, 0.06], [0.21, -0.02], [0.14, -0.075], [0.076, -0.132], [0, -0.136]], { ...BIG, thick: 0.015, bevel: 0.009 });
      for (const [q, material, lift] of [[1.62, k.ink, 0.0475], [1.5, petrol, 0.039]]) k.armorOn(TORSO, material, waist, 0, 0.458, k.oval(0, 0, 0.0306 * q, 0.036 * q, 24), { lift, thick: 0.002, bevel: 0.0015, tier: 0 });
      arc(k, 0.458, 0.037, 0.053);
      k.creases(TORSO, waist, 0, 0.44, [[0.05, 0.1], [0.09, 0.07], [0.19, 0.06]], 0.0478);
      k.creases(TORSO, waist, 0, 0.44, [[0.05, -0.04], [0.11, -0.05], [0.12, -0.09]], 0.0478);
      // Rippenfelder: rot, Gold, rot
      k.pair(TORSO, bone, waist, 0, 0.35, [[0.13, 0.0], [0.19, 0.05], [0.226, 0.046], [0.21, 0.01], [0.15, -0.034]], FLAT);
      k.pair(TORSO, petrol, waist, 0, 0.35, [[0.232, 0.09], [0.33, 0.1], [0.33, -0.05], [0.24, -0.05], [0.216, 0.0]], FLAT);
      k.pair(TORSO, petrol, waist, 0, 0.3, [[0.096, 0.026], [0.146, 0.01], [0.21, 0.05], [0.236, -0.004], [0.2, -0.05], [0.104, -0.03]], FLAT);
      for (const [y, h, w] of [[0.272, 0.03, 0.09], [0.206, 0.03, 0.094], [0.14, 0.03, 0.092], [0.072, 0.032, 0.086]]) {
        k.armorOn(TORSO, petrol, waist, 0, y, [[-w, h + 0.008], [-0.03, h - 0.002], [0.03, h - 0.002], [w, h + 0.008], [w - 0.006, -h + 0.01], [0.03, -h], [-0.03, -h], [-w + 0.006, -h + 0.01]], FLAT);
        k.pair(TORSO, petrol, waist, 0, y - 0.01, [[w + 0.03, h + 0.02], [0.3, h + 0.03], [0.3, -h + 0.03], [w + 0.026, -h + 0.02]], FLAT);
        k.pair(TORSO, bone, waist, 0, y - 0.004, [[w + 0.004, 0.016], [w + 0.024, 0.026], [w + 0.022, 0.012], [w + 0.002, 0.0]], HIGH);
      }
      // Silberne Halterungen am Kragen und der Rückentornister
      for (const e of [-1, 1]) {
        k.solid(() => k.plate([[-0.024, -0.03], [0.024, -0.03], [0.02, 0.03], [-0.01, 0.036]].map(([x, y]) => [x * e, y]), 0.05, 0.006), silver, e * 0.112, 0.61, -0.03, waist, -0.4, 0, e * -0.4);
        k.solid(() => k.box(0.018, 0.026, 0.056), k.ink, e * 0.112, 0.612, -0.034, waist, -0.4, 0, e * -0.4);
        k.solid(() => k.plate([[-0.05, 0.13], [0.03, 0.15], [0.05, 0.06], [0.036, -0.13], [-0.03, -0.17], [-0.05, -0.08]].map(([x, y]) => [x * e, y]), 0.05, 0.012), petrol, e * 0.075, 0.41, 0.168, waist);
        k.solid(() => k.tube(0.022, 0.03, 0.03, 14), silver, e * 0.075, 0.225, 0.172, waist);
      }
      for (let i = 0; i < 3; i++) k.pair(TORSO, petrol, waist, BEHIND, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], FLAT);
    },
    arm(k) {
      const { upper, shoulder, s, petrol, bone } = k;
      bigCap(k, 0.0);
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, bone, shoulder, -s * 0.2, -0.18, k.mirror([[-0.04, 0.08], [0.03, 0.08], [0.044, 0.0], [0.026, -0.09], [-0.034, -0.09]], s), FLAT);
      k.armorOn(upper, petrol, shoulder, s * 1.1, -0.18, k.mirror([[-0.06, 0.08], [0.066, 0.08], [0.06, -0.06], [0.0, -0.1], [-0.05, -0.05]], s), BIG);
      k.crease(upper, shoulder, s * 1.1, -0.18, k.mirror([[-0.054, 0.01], [0.0, -0.02], [0.062, 0.01]], s), 0.0415);
      k.cover(upper, bone, shoulder, -0.33, -0.306, 0.0135);
    },
    forearm(k) {
      const { lower, elbow, s, side, petrol, bone } = k;
      k.cover(lower, bone, elbow, -0.05, -0.034, 0.015);
      k.armorOn(lower, petrol, elbow, s * side, -0.13, k.mirror([[-0.05, 0.08], [0.0, 0.13], [0.056, 0.12], [0.066, 0.02], [0.046, -0.1], [-0.046, -0.1], [-0.062, 0.0]], s), { ...BIG, lift: 0.016, thick: 0.016 });
      k.armorOn(lower, petrol, elbow, s * side, -0.13, k.mirror([[-0.02, 0.05], [0.02, 0.06], [0.024, -0.03], [0, -0.06], [-0.022, -0.03]], s), { lift: 0.039, thick: 0.005, bevel: 0.004, tier: 0 });
      k.cover(lower, bone, elbow, -0.262, -0.252, 0.013);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, silver } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.6, -0.21, k.mirror([[-0.06, 0.13], [0.03, 0.15], [0.04, 0.0], [0.02, -0.15], [-0.05, -0.17], [-0.066, -0.08]], s), FLAT);
      // Silberner Block mit Kante und dunkler Rille
      k.armorOn(upper, silver, hip, s * 0.15, -0.14, k.mirror([[-0.03, 0.08], [0.02, 0.11], [0.056, 0.09], [0.058, -0.05], [0.04, -0.12], [0.004, -0.13], [-0.034, -0.06]], s), { ...FLAT, lift: 0.018, thick: 0.018, bevel: 0.009 });
      k.armorOn(upper, silver, hip, s * 0.15, -0.14, k.mirror([[-0.012, 0.05], [0.028, 0.072], [0.034, -0.04], [0.02, -0.09], [-0.006, -0.06]], s), { lift: 0.045, thick: 0.005, bevel: 0.004, tier: 0 });
      k.crease(upper, hip, s * 0.15, -0.14, k.mirror([[0.044, 0.08], [0.046, -0.05]], s), 0.0575, 0.0024);
      k.armorOn(upper, petrol, hip, s * 1.5, -0.2, k.mirror([[-0.04, 0.13], [0.045, 0.13], [0.04, -0.13], [-0.03, -0.16]], s), FLAT);
      for (let i = 0; i < 7; i++) k.armorOn(upper, i % 2 ? k.ink : silver, hip, -s * 1.2, -0.3 - i * 0.011, [[-0.016, 0.005], [0.016, 0.005], [0.016, -0.005], [-0.016, -0.005]], { lift: 0.014, thick: 0.004, bevel: 0.001, tier: 0 });
      k.armorOn(upper, petrol, hip, BEHIND, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], FLAT);
    },
    shin(k) {
      tallShin(k, k.petrol, null);
      for (const e of [-1, 1]) {
        k.armorOn(k.lower, k.bone, k.knee, e * 0.8, -0.075, k.mirror([[-0.008, 0.026], [0.012, 0.03], [0.01, -0.02], [-0.01, -0.03]], e), FLAT);
        for (let i = 0; i < 4; i++) k.armorOn(k.lower, k.ink, k.knee, e * 1.1, 0.0 - i * 0.012, [[-0.014, 0.004], [0.014, 0.004], [0.014, -0.004], [-0.014, -0.004]], { lift: 0.014, thick: 0.004, bevel: 0.001 });
      }
    },
    boot: k => boots(k),
  },
};
