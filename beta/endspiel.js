// Teile der Anzüge Mark 49 und 85, jeder nach seinem Vorbild: glatte, geschwungene Schalen mit dunklen Fugen. Aufbau und Werkzeuge (k) wie in fruehe.js
import * as THREE from 'three';
import { BOOT, PELVIS, TORSO, globe, round } from './anatomie.js';
import { BEHIND, back, bigCap, boots, seatPlates } from './fruehe.js';
import { flip } from './hammer.js';
import { calf, girdle, instep } from './legion.js';
import { dye } from './spezial.js';

// Umriss und Linie weich durch die Punkte gezogen
const through = (points, closed, n) => new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, 'catmullrom', 0.5).getPoints(n).map(p => [p.x, p.y]);
const soft = (points, n = 28) => through(points, true, n).slice(0, -1);
const bow = (points, n = 12) => through(points, false, n);
// Halber Umriss von oben nach unten, wird gespiegelt
const both = points => [...points, ...points.filter(([x]) => x > 0).reverse().map(([x, y]) => [-x, y])];
const seam = (lift, thick) => lift * 1.25 + thick * 1.4 + 0.0095; // Höhe einer Fuge auf so einer Platte
const SKIN = { lift: 0.014, thick: 0.01, bevel: 0.007, tier: 0 };
const MID = { lift: 0.019, thick: 0.012, bevel: 0.007, tier: 0 };
const TALL = { lift: 0.02, thick: 0.018, bevel: 0.011, tier: 0 };
const [ON_SKIN, ON_MID, ON_TALL] = [SKIN, MID, TALL].map(o => seam(o.lift, o.thick));
// Längliches Licht in heller Fassung, dunkel eingefasst
const lozenge = (k, face, parent, turn, y, x, h, up, rim = k.silver, lean = 0) => {
  const shape = q => [[-0.35, 0.8], [0, 1], [0.35, 0.8], [0.35, -0.8], [0, -1], [-0.35, -0.8]].map(([a, b]) => [x + (a * h + b * h * lean) * q, b * h * q]);
  for (const [q, material, lift] of [[1.75, rim, (up - 0.006) / 1.25], [1.25, k.ink, up + 0.004], [0.95, k.glow, up + 0.0065]]) k.armorOn(face, material, parent, turn, y, shape(q), { lift, thick: 0.002, bevel: 0.0015, tier: 0 });
};
// Lochfeld
const holes = (k, face, parent, turn, y, spots, r, lift) => { for (const [a, b] of spots) k.armorOn(face, k.ink, parent, turn, y, k.oval(a, b, r, r, 10), { lift, thick: 0.001, bevel: 0.0006 }); };

export const ENDSPIEL = {
  // Rescue: tiefblauer Lack, silberne Bänder an Flanke, Hüfte und Schenkel, kleiner dreieckiger Reaktor
  mark49: {
    hips(k) {
      const { body, petrol, bone } = k;
      girdle(k, petrol, false);
      // Silbernes V, darunter die glatte blaue Spitze
      k.armorOn(PELVIS, bone, body, 0, 0.03, soft(both([[0, 0.016], [0.05, 0.03], [0.1, 0.068], [0.128, 0.074], [0.105, 0.026], [0.05, -0.018], [0, -0.032]]), 48), { ...MID, lift: 0.022 });
      k.armorOn(PELVIS, petrol, body, 0, -0.02, soft(both([[0, 0.064], [0.045, 0.072], [0.084, 0.05], [0.07, 0.0], [0.034, -0.068], [0, -0.09]]), 44), { ...MID, lift: 0.025, bevel: 0.009 });
      k.creases(PELVIS, body, 0, -0.02, bow([[0.03, 0.06], [0.044, 0.0], [0.024, -0.06]]), seam(0.025, 0.012));
      k.pair(PELVIS, petrol, body, 0, 0.04, soft([[0.13, 0.05], [0.2, 0.06], [0.24, 0.03], [0.2, -0.03], [0.15, -0.04]]), MID);
      k.pair(PELVIS, bone, body, 0, 0.012, k.strip(bow([[0.13, 0.0], [0.18, 0.018], [0.25, 0.05]]), 0.007), { ...MID, lift: 0.027 });
      seatPlates(k);
    },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Zwei Brustschalen, die unter dem Reaktor zusammenlaufen
      k.pair(TORSO, petrol, waist, 0, 0.44, soft([[0.008, 0.03], [0.05, 0.09], [0.1, 0.12], [0.16, 0.1], [0.2, 0.05], [0.205, -0.01], [0.17, -0.06], [0.12, -0.078], [0.065, -0.056], [0.03, -0.018], [0.008, -0.006]], 44), { ...TALL, thick: 0.022, bevel: 0.015 });
      k.armorOn(TORSO, petrol, waist, 0, 0.54, both([[0, 0.05], [0.05, 0.05], [0.09, 0.02], [0.05, -0.022], [0.03, -0.05], [0, -0.055]]), { ...MID, lift: 0.024 });
      // Silberne Streifen von der Mitte zur Achsel
      for (const [line, w] of [[[[0.062, 0.05], [0.09, 0.075], [0.15, 0.1]], 0.005], [[[0.1, -0.012], [0.13, 0.03], [0.185, 0.056]], 0.006]]) {
        k.pair(TORSO, bone, waist, 0, 0.44, k.strip(bow(line), w), { lift: 0.0505, thick: 0.004, bevel: 0.002, tier: 0 });
        k.creases(TORSO, waist, 0, 0.44, bow(line.map(([x, y]) => [x + 0.003, y - w - 0.002])), 0.0685);
      }
      // Reaktor: kleines Dreieck, Spitze unten
      const drop = q => [[-0.038 * q, 0.02 * q], [-0.03 * q, 0.026 * q], [0.03 * q, 0.026 * q], [0.038 * q, 0.02 * q], [0.008 * q, -0.032 * q], [-0.008 * q, -0.032 * q]];
      for (const [q, material, lift] of [[1.35, bone, 0.05], [1.12, k.ink, 0.0715], [0.95, k.glow, 0.0745]]) k.armorOn(TORSO, material, waist, 0, 0.478, drop(q), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      // Mittelbahn: oben breit, darunter drei blaue Schilde auf silbernen Spangen
      k.armorOn(TORSO, petrol, waist, 0, 0.36, soft(both([[0, 0.066], [0.022, 0.058], [0.044, 0.024], [0.088, -0.002], [0.076, -0.03], [0.044, -0.046], [0, -0.052]]), 44), { ...MID, lift: 0.024 });
      for (const [y, w, h] of [[0.27, 0.078, 0.048], [0.185, 0.07, 0.044], [0.1, 0.064, 0.05]]) {
        k.armorOn(TORSO, bone, waist, 0, y, soft(both([[0, h - 0.03], [w * 0.7, h - 0.014], [w + 0.018, h + 0.014], [w + 0.012, h * 0.2], [w * 0.6, -h * 0.66], [0, -h - 0.018]]), 44), MID);
        k.armorOn(TORSO, petrol, waist, 0, y, soft(both([[0, h - 0.012], [w * 0.7, h - 0.004], [w, h + 0.004], [w * 0.96, h * 0.25], [w * 0.52, -h * 0.66], [0, -h - 0.006]]), 44), { ...MID, lift: 0.025 });
        k.creases(TORSO, waist, 0, y, bow([[w * 0.62, h * 0.9], [w * 0.7, 0.0], [w * 0.4, -h * 0.75]]), seam(0.025, 0.012));
      }
      // Flanke: blaue Rippen, dazwischen Silber bis unter die Achsel
      for (const [i, y] of [0.31, 0.24, 0.17, 0.1, 0.035].entries()) k.pair(TORSO, petrol, waist, 0, y, soft([[0.108, 0.0], [0.17, 0.045], [0.31, 0.055], [0.31, 0.0], [0.19, -0.012], [0.112, -0.04]]), { ...SKIN, lift: 0.0135 + (i % 2) * 0.0015 });
      k.pair(TORSO, bone, waist, 0, 0.31, soft([[0.12, -0.03], [0.17, 0.045], [0.24, 0.1], [0.275, 0.09], [0.24, 0.04], [0.18, -0.02], [0.135, -0.06]]), { ...MID, lift: 0.021 });
      k.pair(TORSO, bone, waist, 0, 0.18, soft([[0.1, -0.03], [0.14, 0.03], [0.19, 0.06], [0.2, 0.045], [0.15, 0.0], [0.108, -0.055]]), { ...MID, lift: 0.021 });
      k.creases(TORSO, waist, 0, 0.31, bow([[0.14, -0.034], [0.19, 0.03], [0.25, 0.08]]), seam(0.021, 0.012));
      lozenge(k, TORSO, waist, 1.12, 0.36, 0, 0.018, 0.05, bone, 0.3); lozenge(k, TORSO, waist, -1.12, 0.36, 0, 0.018, 0.05, bone, -0.3);
      // Glatter Kragen mit silbernem Schlüsselbein
      for (const e of [-1, 1]) k.solid(() => k.plate(k.mirror([[-0.05, -0.045], [0.056, -0.05], [0.05, 0.012], [0.0, 0.036], [-0.04, 0.03]], e).reverse(), 0.045, 0.01), petrol, e * 0.105, 0.598, -0.04, waist, -0.6, 0, e * -0.4);
      k.pair(TORSO, bone, waist, 0, 0.55, soft([[0.115, 0.012], [0.17, 0.004], [0.2, -0.03], [0.17, -0.026], [0.12, -0.012]]), { ...MID, lift: 0.024 });
      back(k, petrol);
      k.pair(TORSO, bone, waist, BEHIND, 0.45, k.strip(bow([[0.05, 0.1], [0.115, 0.05], [0.12, -0.06], [0.07, -0.13]]), 0.0055), { ...MID, lift: 0.024 });
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone } = k;
      bigCap(k, 0.004);
      k.armorOn(globe(0.112), bone, crown, s * k.side, 0.05, flip(k, s, soft([[-0.06, 0.03], [0.0, 0.05], [0.07, 0.03], [0.05, 0.0], [0.0, 0.012], [-0.05, 0.0]])), { lift: 0.005, thick: 0.008, bevel: 0.005, tier: 0 });
      k.armorOn(round(0.116), petrol, crown, s * k.side, -0.045, flip(k, s, soft([[-0.13, 0.02], [0.0, 0.045], [0.13, 0.02], [0.11, -0.04], [0.0, -0.05], [-0.11, -0.04]])), { lift: 0.005, thick: 0.009, bevel: 0.007, tier: 0 });
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, petrol, shoulder, s * 0.35, -0.17, flip(k, s, soft([[-0.06, 0.07], [0.0, 0.09], [0.05, 0.06], [0.05, -0.05], [0.0, -0.1], [-0.05, -0.06]])), { ...MID, lift: 0.014 });
      k.armorOn(upper, bone, shoulder, s * 1.5, -0.19, flip(k, s, soft([[-0.026, 0.08], [0.012, 0.09], [0.024, 0.02], [0.02, -0.08], [-0.012, -0.1], [-0.02, -0.02]])), { ...MID, lift: 0.015 });
      k.crease(upper, shoulder, s * 1.5, -0.19, flip(k, s, bow([[0.0, 0.08], [0.006, 0.0], [-0.004, -0.09]])), seam(0.015, 0.012));
      k.crease(upper, shoulder, s * 0.35, -0.17, flip(k, s, bow([[-0.03, 0.07], [-0.004, 0.0], [-0.024, -0.07]])), seam(0.014, 0.012));
      k.cover(upper, bone, shoulder, -0.315, -0.3, 0.015);
    },
    forearm(k) {
      const { s, elbow, lower, petrol, bone } = k;
      k.cover(lower, petrol, elbow, -0.3, -0.02, 0.011);
      k.armorOn(lower, petrol, elbow, s * k.side, -0.11, flip(k, s, soft([[-0.055, 0.06], [0.0, 0.11], [0.055, 0.08], [0.06, 0.0], [0.03, -0.075], [-0.04, -0.075], [-0.06, 0.0]])), { ...TALL, lift: 0.015 });
      for (const x of [-0.02, 0.02]) k.crease(lower, elbow, s * k.side, -0.11, flip(k, s, bow([[x, 0.08], [x * 1.4, 0.0], [x * 0.7, -0.07]])), seam(0.015, 0.018));
      k.armorOn(lower, bone, elbow, -s * 0.2, -0.13, flip(k, s, k.strip(bow([[-0.02, 0.09], [0.01, 0.02], [-0.004, -0.08]]), 0.007)), MID);
      // Silberne Manschette mit Lochfeld
      k.armorOn(lower, bone, elbow, s * k.side, -0.21, flip(k, s, [[-0.06, 0.03], [0.06, 0.03], [0.066, -0.024], [0.0, -0.034], [-0.066, -0.024]]), { ...TALL, lift: 0.018, bevel: 0.007 });
      holes(k, lower, elbow, s * k.side, -0.21, [-0.03, -0.01, 0.01, 0.03].flatMap(x => [0.016, 0, -0.016].map(y => [x, y])), 0.0052, seam(0.018, 0.018));
      k.armorOn(lower, petrol, elbow, s * k.side, -0.27, flip(k, s, [[-0.055, 0.02], [0.055, 0.02], [0.05, -0.022], [-0.05, -0.022]]), { ...MID, lift: 0.015 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      // Breites Silberband von der Leiste schräg nach außen
      k.armorOn(upper, bone, hip, s * 0.1, -0.1, flip(k, s, soft([[-0.1, 0.03], [-0.04, 0.045], [0.02, 0.075], [0.05, 0.07], [0.03, 0.0], [-0.02, -0.05], [-0.1, -0.055]])), { ...MID, lift: 0.015 });
      lozenge(k, upper, hip, s * 0.32, -0.075, 0, 0.018, 0.046, bone);
      k.armorOn(upper, bone, hip, s * 0.95, -0.085, flip(k, s, k.strip(bow([[-0.05, -0.02], [0.0, 0.005], [0.07, 0.03]]), 0.007)), { ...MID, lift: 0.016 });
      // Lange glatte Schale
      k.armorOn(upper, petrol, hip, s * 0.4, -0.25, flip(k, s, soft([[-0.075, 0.06], [-0.01, 0.09], [0.06, 0.13], [0.085, 0.06], [0.075, -0.06], [0.03, -0.12], [-0.04, -0.12], [-0.08, -0.03]], 36)), { ...TALL, lift: 0.014, bevel: 0.012 });
      k.crease(upper, hip, s * 0.4, -0.25, flip(k, s, bow([[0.014, 0.085], [0.024, 0.0], [0.004, -0.11]])), seam(0.014, 0.018));
      // Außen ein langes Lüftungsfeld
      k.armorOn(upper, bone, hip, s * 1.35, -0.23, flip(k, s, [[-0.018, 0.085], [0.012, 0.1], [0.024, 0.085], [0.02, -0.07], [0.0, -0.09], [-0.02, -0.075]]), { ...MID, lift: 0.02 });
      k.armorOn(upper, k.slate, hip, s * 1.35, -0.23, flip(k, s, [[-0.007, 0.068], [0.011, 0.074], [0.01, -0.06], [-0.008, -0.064]]), { lift: 0.0335, thick: 0.002, bevel: 0.0015, tier: 0 });
      holes(k, upper, hip, s * 1.35, -0.25, [-0.003, 0.006].flatMap(x => [0.03, 0.018, 0.006, -0.006, -0.018, -0.03].map(y => [x * s, y])), 0.0032, 0.0525);
      k.armorOn(upper, petrol, hip, s * 2.1, -0.2, soft([[-0.035, 0.12], [0.035, 0.12], [0.035, -0.12], [-0.035, -0.12]]), SKIN);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      // Silber unter der gewölbten Kniekappe, darunter ein Licht
      k.armorOn(lower, bone, knee, 0, -0.03, both([[0, 0.02], [0.058, 0.04], [0.06, 0.0], [0.034, -0.042], [0, -0.046]]), { ...MID, lift: 0.017 });
      k.armorOn(lower, petrol, knee, 0, 0.02, soft(both([[0, 0.066], [0.04, 0.056], [0.06, 0.01], [0.046, -0.036], [0, -0.052]])), { ...TALL, lift: 0.024, bevel: 0.013 });
      k.armorOn(lower, k.slate, knee, 0, -0.115, both([[0, 0.03], [0.026, 0.034], [0.022, -0.02], [0, -0.06]]), { ...SKIN, lift: 0.012 });
      lozenge(k, lower, knee, s * 0.06, -0.11, 0, 0.018, 0.04, bone);
      // Zwei Schienbeinschalen schließen sich unter dem Licht
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 0.85, -0.23, k.mirror(soft([[-0.03, 0.12], [0.03, 0.18], [0.08, 0.16], [0.09, 0.03], [0.05, -0.12], [0.0, -0.2], [-0.05, -0.2], [-0.052, -0.06], [-0.05, 0.04]], 36), e), { ...TALL, lift: 0.014, bevel: 0.012 });
        k.crease(lower, knee, e * 0.85, -0.23, k.mirror(bow([[0.03, 0.16], [0.04, 0.02], [0.0, -0.17]]), e), seam(0.014, 0.018));
      }
      k.armorOn(lower, petrol, knee, BEHIND, -0.2, soft([[-0.05, 0.12], [0.05, 0.12], [0.045, -0.12], [-0.045, -0.12]]), SKIN);
    },
    boot(k) { boots(k, false); instep(k, k.petrol); k.solid(() => k.sphere(0.052, 0.036, 0.05), k.petrol, 0, -0.088, -0.148, k.ankle); },
  },

  // Endgame: rote Brust ohne Naht, goldene Arme und Schenkel, silberne Übergänge, Lichter in goldenen Fassungen
  mark85: {
    hips(k) {
      const { body, petrol, silver } = k;
      girdle(k, k.slate, false);
      // Rotes Mittelstück zieht von der Taille in den Schritt
      k.armorOn(PELVIS, silver, body, 0, 0.0, both([[0, 0.09], [0.096, 0.1], [0.11, 0.05], [0.07, -0.05], [0.036, -0.11], [0, -0.12]]), { ...SKIN, lift: 0.018 });
      k.armorOn(PELVIS, petrol, body, 0, 0.0, both([[0, 0.1], [0.082, 0.104], [0.088, 0.05], [0.056, -0.05], [0.03, -0.1], [0, -0.108]]), { ...MID, lift: 0.024, bevel: 0.009 });
      k.creases(PELVIS, body, 0, 0.0, bow([[0.06, 0.09], [0.05, 0.02], [0.02, -0.07]]), seam(0.024, 0.012));
      for (const y of [0.05, 0.026, 0.002]) k.pair(PELVIS, k.steel, body, 0, y, k.strip(bow([[0.11, -0.03], [0.16, 0.0], [0.24, 0.022]]), 0.008), { ...MID, lift: 0.019 });
      seatPlates(k);
    },
    torso(k) {
      const { waist, petrol, bone, silver } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Eine große Brustschale
      k.armorOn(TORSO, petrol, waist, 0, 0.44, soft(both([[0, 0.142], [0.1, 0.146], [0.168, 0.132], [0.208, 0.088], [0.212, 0.02], [0.186, -0.05], [0.13, -0.1], [0.07, -0.126], [0, -0.132]]), 64), { ...TALL, thick: 0.022, bevel: 0.016 });
      k.armorOn(TORSO, k.slate, waist, 0, 0.565, [[-0.02, 0.022], [0.02, 0.022], [0.016, -0.02], [-0.016, -0.02]], { lift: 0.0475, thick: 0.003, bevel: 0.002, tier: 0 });
      k.creases(TORSO, waist, 0, 0.44, bow([[0.03, 0.135], [0.026, 0.09], [0.034, 0.062]]), 0.0665);
      k.creases(TORSO, waist, 0, 0.44, bow([[0.09, 0.14], [0.15, 0.09], [0.2, 0.05]]), 0.0665);
      // Reaktor: Schild mit Dreieck darin
      const shield = q => [[-0.044 * q, 0.028 * q], [-0.03 * q, 0.043 * q], [0.03 * q, 0.043 * q], [0.044 * q, 0.028 * q], [0.024 * q, -0.044 * q], [-0.024 * q, -0.044 * q]];
      for (const [q, material, lift] of [[1.22, silver, 0.05], [1.08, k.ink, 0.0695], [0.98, k.glow, 0.0785]]) k.armorOn(TORSO, material, waist, 0, 0.462, shield(q), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
      for (const [q, w] of [[0.76, 0.0016], [0.42, 0.0022]]) {
        const t = [[-0.036 * q, 0.026 * q], [0.036 * q, 0.026 * q], [0, -0.034 * q], [-0.036 * q, 0.026 * q]];
        for (let i = 0; i < 3; i++) k.armorOn(TORSO, k.steel, waist, 0, 0.462, k.strip([t[i], t[i + 1]], w), { lift: 0.0685, thick: 0.001, bevel: 0.0006, tier: 0 });
      }
      // Mittelbahn aus drei Stufen, jede mit silberner Unterkante
      for (const [y, w, h] of [[0.27, 0.07, 0.046], [0.19, 0.066, 0.042], [0.1, 0.07, 0.05]]) {
        k.armorOn(TORSO, silver, waist, 0, y, both([[0, h - 0.02], [w - 0.004, h - 0.01], [w + 0.007, -h * 0.4], [w * 0.7, -h], [0, -h - 0.012]]), { ...MID, lift: 0.019 });
        k.armorOn(TORSO, petrol, waist, 0, y, both([[0, h], [w * 0.8, h + 0.004], [w, h - 0.01], [w, -h * 0.3], [w * 0.66, -h + 0.008], [0, -h]]), { ...MID, lift: 0.026, bevel: 0.009 });
      }
      // Rote Rippen schwingen von der Mitte nach oben außen, dahinter silberne Haken
      for (const [i, y] of [0.31, 0.25, 0.19, 0.13].entries()) {
        k.pair(TORSO, petrol, waist, 0, y, soft([[0.09, -0.03], [0.14, 0.02], [0.2, 0.06], [0.31, 0.075], [0.31, 0.03], [0.2, 0.01], [0.14, -0.03], [0.096, -0.055]]), { ...MID, lift: 0.015 + (i % 2) * 0.002 });
        if (i < 3) k.pair(TORSO, silver, waist, 0, y, k.strip(bow([[0.094, -0.052], [0.14, -0.024], [0.2, 0.016], [0.29, 0.034]]), 0.004), { ...MID, lift: 0.02 });
      }
      k.pair(TORSO, silver, waist, 0, 0.36, soft([[0.1, -0.03], [0.13, 0.012], [0.16, 0.02], [0.15, 0.004], [0.126, -0.018], [0.112, -0.052]]), { ...MID, lift: 0.027 });
      // Licht unter der Brust und goldene Fassung an der Hüfte
      for (const e of [-1, 1]) {
        k.armorOn(TORSO, silver, waist, e * 1.1, 0.375, k.mirror(soft([[-0.05, -0.02], [-0.02, 0.022], [0.05, 0.036], [0.06, 0.012], [0.02, -0.01], [-0.03, -0.04]]), e), { ...MID, lift: 0.025 });
        for (const [q, material, lift] of [[1.3, k.ink, 0.0605], [1, k.glow, 0.0635]]) k.armorOn(TORSO, material, waist, e * 1.1, 0.383, k.mirror([[-0.018 * q, 0.004 * q], [0.018 * q, 0.012 * q], [0.018 * q, -0.002 * q], [-0.016 * q, -0.009 * q]], e), { lift, thick: 0.001, bevel: 0.0006 });
        k.armorOn(TORSO, bone, waist, e * 0.72, 0.08, k.mirror(soft([[-0.03, 0.03], [0.0, 0.05], [0.03, 0.12], [0.07, 0.17], [0.075, 0.14], [0.05, 0.07], [0.04, -0.02], [0.0, -0.066], [-0.03, -0.03]], 36), e), { ...MID, lift: 0.024 });
        k.crease(TORSO, waist, e * 0.72, 0.08, k.mirror(bow([[0.0, 0.04], [0.026, 0.07], [0.062, 0.15]]), e), seam(0.024, 0.012));
        lozenge(k, TORSO, waist, e * 0.72, 0.075, e * 0.004, 0.018, 0.058);
        // Roter Hals zieht glatt auf die Schulter, darin eine goldene Fassung mit Licht
        k.solid(() => k.plate(k.mirror([[-0.05, -0.05], [0.075, -0.06], [0.06, -0.012], [0.01, 0.034], [-0.04, 0.05]], e).reverse(), 0.05, 0.012), petrol, e * 0.108, 0.6, -0.03, waist, -0.6, 0, e * -0.3);
        k.solid(() => k.plate(k.mirror([[-0.026, -0.03], [0.026, -0.036], [0.03, -0.01], [0.0, 0.016], [-0.024, 0.012]], e).reverse(), 0.066, 0.004), bone, e * 0.104, 0.598, -0.034, waist, -0.6, 0, e * -0.3);
        k.solid(() => k.tube(0.0085, 0.0085, 0.08, 16).rotateX(Math.PI / 2).translate(0, -0.01, 0), k.glow, e * 0.106, 0.598, -0.034, waist, -0.6, 0, e * -0.3);
      }
      back(k, petrol);
      k.pair(TORSO, bone, waist, BEHIND, 0.45, k.strip(bow([[0.05, 0.1], [0.12, 0.05], [0.12, -0.06], [0.07, -0.13]]), 0.007), { ...MID, lift: 0.024 });
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, bone, silver } = k;
      bigCap(dye(k, bone), 0.016);
      k.armorOn(round(0.116), bone, crown, s * k.side, -0.02, flip(k, s, soft([[-0.13, 0.02], [-0.06, 0.07], [0.06, 0.07], [0.13, 0.02], [0.12, -0.045], [0.0, -0.06], [-0.12, -0.045]])), { lift: 0.004, thick: 0.007, bevel: 0.006, tier: 0 });
      k.crease(round(0.116), crown, s * k.side, -0.02, bow([[-0.115, -0.024], [0, -0.038], [0.115, -0.024]]), 0.0235);
      k.cover(upper, bone, shoulder, -0.335, 0, 0.01);
      k.cover(upper, silver, shoulder, -0.13, -0.085, 0.014);
      k.armorOn(upper, bone, shoulder, s * 0.2, -0.22, flip(k, s, soft([[-0.055, 0.06], [0.0, 0.08], [0.055, 0.06], [0.05, -0.05], [0.0, -0.08], [-0.05, -0.05]])), { ...MID, lift: 0.014 });
      // Goldener Rahmen außen mit Licht, Silber läuft darum
      k.armorOn(upper, silver, shoulder, s * 1.45, -0.19, flip(k, s, soft([[-0.04, 0.08], [0.03, 0.08], [0.034, 0.0], [0.014, -0.1], [-0.02, -0.08], [-0.036, 0.0]])), { ...MID, lift: 0.014 });
      k.armorOn(upper, bone, shoulder, s * 1.45, -0.19, flip(k, s, soft([[-0.022, 0.06], [0.02, 0.06], [0.024, 0.0], [0.008, -0.08], [-0.012, -0.06], [-0.022, 0.0]])), { ...MID, lift: 0.021 });
      lozenge(k, upper, shoulder, s * 1.45, -0.175, 0, 0.015, 0.052);
      k.cover(upper, petrol, shoulder, -0.325, -0.3, 0.015);
    },
    forearm(k) {
      const { s, elbow, lower, petrol, bone, silver } = k;
      k.cover(lower, petrol, elbow, -0.3, -0.02, 0.011);
      // Gold in langen Bahnen zwischen roten Schalen
      for (const [turn, x] of [[0.35, 0], [2.5, 0]]) k.armorOn(lower, bone, elbow, s * turn, -0.13, flip(k, s, soft([[x - 0.012, 0.1], [x + 0.014, 0.1], [x + 0.018, 0.0], [x + 0.004, -0.1], [x - 0.012, -0.08], [x - 0.018, 0.02]])), MID);
      k.armorOn(lower, silver, elbow, -s * 0.35, -0.12, flip(k, s, k.strip(bow([[-0.01, 0.09], [0.014, 0.0], [-0.004, -0.08]]), 0.006)), MID);
      k.armorOn(lower, petrol, elbow, s * k.side, -0.1, flip(k, s, soft([[-0.05, 0.06], [0.0, 0.1], [0.05, 0.07], [0.055, 0.0], [0.03, -0.08], [-0.03, -0.08], [-0.055, 0.0]])), { ...TALL, lift: 0.015 });
      k.armorOn(lower, bone, elbow, s * k.side, -0.1, flip(k, s, k.strip(bow([[-0.004, 0.08], [0.008, 0.02], [0.0, -0.05]]), 0.006)), { lift: 0.036, thick: 0.004, bevel: 0.002, tier: 0 });
      // Schild über dem Handgelenk reicht auf den Handrücken
      k.armorOn(lower, petrol, elbow, s * k.side, -0.24, flip(k, s, soft([[-0.055, 0.03], [0.0, 0.066], [0.055, 0.03], [0.058, -0.02], [0.03, -0.05], [-0.03, -0.05], [-0.058, -0.02]])), { ...TALL, lift: 0.025, bevel: 0.013 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, silver } = k;
      k.cover(upper, bone, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, bone, hip, s * 0.05, -0.19, flip(k, s, soft([[-0.08, 0.08], [0.0, 0.12], [0.06, 0.12], [0.075, 0.0], [0.04, -0.12], [-0.03, -0.14], [-0.08, -0.04]], 36)), { ...TALL, lift: 0.014, bevel: 0.012 });
      for (const y of [0.03, 0.01, -0.01]) k.crease(upper, hip, s * 0.05, -0.17, flip(k, s, bow([[-0.075, y], [-0.03, y - 0.012], [0.01, y + 0.012], [0.03, y + 0.06]])), seam(0.014, 0.018));
      // Silber schwingt von außen über das Knie nach innen
      k.armorOn(upper, silver, hip, s * 0.55, -0.31, flip(k, s, soft([[0.03, 0.1], [0.05, 0.1], [0.05, 0.02], [0.02, -0.03], [-0.06, -0.075], [-0.075, -0.055], [-0.02, -0.01], [0.022, 0.03]], 36)), { ...MID, lift: 0.027 });
      // Außen goldener Rahmen mit Licht, dahinter die rote Bahn
      k.armorOn(upper, bone, hip, s * 1.05, -0.17, flip(k, s, soft([[-0.028, 0.1], [0.026, 0.11], [0.034, 0.02], [0.012, -0.1], [-0.012, -0.12], [-0.034, 0.0]])), { ...MID, lift: 0.024 });
      k.crease(upper, hip, s * 1.05, -0.17, flip(k, s, bow([[-0.018, 0.08], [-0.022, 0.0], [-0.006, -0.09]])), seam(0.024, 0.012));
      k.crease(upper, hip, s * 1.05, -0.17, flip(k, s, bow([[0.018, 0.08], [0.022, 0.0], [0.002, -0.09]])), seam(0.024, 0.012));
      lozenge(k, upper, hip, s * 1.05, -0.13, 0, 0.018, 0.057);
      k.armorOn(upper, petrol, hip, s * 1.75, -0.2, flip(k, s, soft([[-0.026, 0.14], [0.03, 0.14], [0.03, -0.12], [0.0, -0.16], [-0.024, -0.12]])), { ...MID, lift: 0.016 });
      calf(k, bone);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone, silver } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      // Drei rote Bögen unter der goldenen Kniekappe, der letzte mit Silberkante
      for (const [i, y] of [-0.095, -0.07, -0.045].entries()) {
        if (!i) k.armorOn(lower, silver, knee, 0, y - 0.01, both([[0, 0.0], [0.066, 0.05], [0.07, 0.03], [0.036, -0.03], [0, -0.04]]), { ...MID, lift: 0.015 });
        k.armorOn(lower, petrol, knee, 0, y, both([[0, 0.0], [0.066, 0.05], [0.07, 0.03], [0.036, -0.026], [0, -0.036]]), { ...MID, lift: 0.0175 + i * 0.003 });
      }
      k.armorOn(lower, bone, knee, 0, 0.014, soft(both([[0, 0.075], [0.044, 0.064], [0.062, 0.016], [0.046, -0.036], [0, -0.064]])), { ...TALL, lift: 0.03, bevel: 0.014 });
      // Lange glatte Schienbeinschalen
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 0.75, -0.25, k.mirror(soft([[-0.052, 0.08], [0.0, 0.13], [0.07, 0.19], [0.1, 0.14], [0.09, 0.0], [0.04, -0.15], [0.0, -0.19], [-0.045, -0.19], [-0.052, -0.05]], 36), e), { ...TALL, lift: 0.014, bevel: 0.012 });
        k.crease(lower, knee, e * 0.75, -0.25, k.mirror(bow([[0.044, 0.15], [0.036, 0.0], [0.0, -0.17]]), e), seam(0.014, 0.018));
        k.armorOn(lower, silver, knee, e * 0.75, -0.4, k.mirror(k.strip(bow([[-0.044, -0.045], [0.0, -0.036], [0.05, 0.02], [0.066, 0.07]]), 0.006), e), { ...MID, lift: 0.028 });
      }
      k.armorOn(lower, petrol, knee, BEHIND, -0.2, soft([[-0.05, 0.12], [0.05, 0.12], [0.045, -0.12], [-0.045, -0.12]]), SKIN);
    },
    boot(k) {
      boots(k, false); instep(k, k.petrol);
      k.solid(() => k.sphere(0.054, 0.036, 0.052), k.petrol, 0, -0.088, -0.146, k.ankle);
      for (const e of [-1, 1]) k.armorOn(BOOT, k.silver, k.ankle, e * 1.5, -0.045, k.mirror(k.strip(bow([[-0.06, -0.02], [-0.01, -0.012], [0.03, 0.016], [0.07, 0.02]]), 0.005), e), { lift: 0.014, thick: 0.007, bevel: 0.003, tier: 0 });
    },
  },
};
