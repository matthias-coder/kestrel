// Teile der Anzüge Mark 15 bis 21, jeder nach seinem Vorbild. Aufbau und Werkzeuge (k) wie in fruehe.js
import { BOOT, PELVIS, TORSO, round } from './anatomie.js';
import { BEHIND, BIG, FLAT, HIGH, LINE, arc, back, bigCap, boots, disc, rivets, tallShin } from './fruehe.js';
import { TOP, at, bolts, calf, cap, clamps, gauntlet, girdle, instep, scales, shieldShin, spokes, wedgeArm, well } from './legion.js';

export const dye = (k, petrol) => ({ ...k, petrol }); // dieselben Teile in anderem Metall
export const EDGE = { lift: 0.0285, thick: 0.0025, bevel: 0.0015, tier: 0 }; // helle Linie auf einer Platte
export const outer = (k, material = k.petrol) => k.armorOn(k.upper, material, k.hip, k.s * 1.5, -0.2, k.mirror([[-0.036, 0.13], [0.045, 0.13], [0.04, -0.12], [-0.03, -0.15]], k.s), FLAT);
export const ring = (k, y, r, parts) => { for (const [q, material, lift] of parts) k.armorOn(TORSO, material, k.waist, 0, y, k.oval(0, 0, r * 0.86 * q, r * q, 28), { lift, thick: 0.002, bevel: 0.0015, tier: 0 }); };

export const SPECIAL = {
  // Schleicher: schwarze Schuppen mit graublauen Kanten, blanke Schenkel, Rauten am Bauch
  mark15: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.armorOn(PELVIS, k.bone, k.body, 0, 0.02, k.strip([[-0.05, 0.05], [-0.034, 0.05], [-0.024, 0.02], [-0.024, -0.03], [0, -0.05], [0.024, -0.03], [0.024, 0.02], [0.034, 0.05], [0.05, 0.05]], 0.003), { ...EDGE, lift: 0.031 });
      k.pair(PELVIS, k.bone, k.body, 0, 0.03, k.strip([[0.11, 0.05], [0.15, 0.02], [0.2, 0.03]], 0.003), EDGE);
    },
    torso(k) {
      const { waist, petrol, bone, silver, steel } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Kantige Brust, unten zur Mitte hochgezogen
      k.pair(TORSO, petrol, waist, 0, 0.46, [[0, 0.106], [0.06, 0.12], [0.14, 0.13], [0.21, 0.09], [0.235, 0.03], [0.21, -0.03], [0.1, -0.075], [0.035, -0.035], [0, -0.03]], { ...BIG, thick: 0.014 });
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.13, -0.022], [0.236, 0.028], [0.31, 0.03], [0.3, -0.07], [0.22, -0.1], [0.115, -0.075]], FLAT);
      for (const line of [[[0.21, 0.09], [0.13, 0.045], [0.03, -0.004], [0.022, 0.018]], [[0.03, -0.022], [0.1, -0.06], [0.2, -0.022]]]) k.pair(TORSO, bone, waist, 0, 0.46, k.strip(line, 0.0045), TOP);
      k.creases(TORSO, waist, 0, 0.46, [[0.012, 0.03], [0.012, 0.1]], 0.0465);
      k.creases(TORSO, waist, 0, 0.46, [[0.03, 0.006], [0.1, 0.05], [0.16, 0.12]], 0.0465);
      for (const line of [[[0.29, 0.02], [0.25, 0.01], [0.23, -0.02], [0.17, -0.05]], [[0.29, -0.012], [0.26, -0.02], [0.24, -0.05], [0.18, -0.076]]]) k.pair(TORSO, bone, waist, 0, 0.4, k.strip(line, 0.004), EDGE);
      ring(k, 0.452, 0.019, [[1.35, bone, 0.036], [1, k.ink, 0.0508], [0.8, silver, 0.0535]]);
      // Raute, darunter eine Säule aus blanken Gliedern
      k.armorOn(TORSO, petrol, waist, 0, 0.352, [[-0.084, -0.004], [0, 0.056], [0.084, -0.004], [0.05, -0.034], [-0.05, -0.034]], { ...FLAT, thick: 0.01 });
      k.armorOn(TORSO, steel, waist, 0, 0.346, [[-0.05, 0.0], [0, 0.03], [0.05, 0.0], [0.03, -0.018], [-0.03, -0.018]], HIGH);
      k.crease(TORSO, waist, 0, 0.346, [[-0.03, 0.0], [0.03, 0.0]], 0.0465);
      for (const [i, y] of [0.284, 0.216, 0.148, 0.08].entries()) {
        const w = 0.021 - i * 0.001;
        k.armorOn(TORSO, steel, waist, 0, y, [[-w, 0.03], [w, 0.03], [w - 0.006, 0], [w, -0.028], [-w, -0.028], [-w + 0.006, 0]], FLAT);
        k.pair(TORSO, petrol, waist, 0, y, [[w + 0.012, 0.034], [0.11, 0.046], [0.2, 0.01], [0.13, -0.034], [w + 0.03, -0.03], [w + 0.004, 0]], { ...FLAT, thick: 0.01 });
        k.pair(TORSO, bone, waist, 0, y, k.strip([[w + 0.03, 0.03], [w + 0.014, 0.002], [w + 0.034, -0.024]], 0.004), { ...EDGE, lift: 0.031 });
        k.pair(TORSO, petrol, waist, 0, y - 0.03, [[0.14, 0.004], [0.21, 0.044], [0.31, 0.05], [0.31, 0.0], [0.2, -0.026]], FLAT);
        k.pair(TORSO, bone, waist, 0, y - 0.03, k.strip([[0.146, 0.002], [0.2, -0.02], [0.3, 0.004]], 0.003), EDGE);
      }
      // Hoher Kragen
      for (const e of [-1, 1]) k.solid(() => k.plate(at(e, [[-0.05, -0.05], [0.04, -0.05], [0.03, 0.03], [-0.03, 0.044]]), 0.03, 0.007), petrol, e * 0.1, 0.606, -0.02, waist, -0.4, 0, e * -0.45);
      back(k, silver);
    },
    arm(k) {
      const { s, crown, upper, shoulder, bone, steel } = k;
      bigCap(k, 0.004);
      // Graublaue Schale mit gezackter Innenkante
      k.armorOn(round(0.116), bone, crown, s * k.side, -0.02, k.mirror([[-0.14, 0.05], [-0.1, 0.058], [-0.08, 0.044], [-0.04, 0.062], [-0.01, 0.046], [0.04, 0.064], [0.1, 0.05], [0.14, 0.0], [0.1, -0.06], [0.0, -0.074], [-0.1, -0.06], [-0.13, 0.0]], s), { lift: 0.006, thick: 0.01, bevel: 0.006, tier: 0 });
      k.crease(round(0.116), crown, s * k.side, -0.02, k.mirror([[-0.12, -0.01], [-0.03, 0.01], [0.02, -0.03], [0.12, -0.03]], s), 0.0305);
      k.cover(upper, k.petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, bone, shoulder, s * 0.7, -0.17, k.mirror([[-0.06, 0.07], [0.06, 0.07], [0.07, 0.0], [0.03, -0.05], [-0.03, -0.03], [-0.06, 0.0]], s), FLAT);
      k.armorOn(upper, steel, shoulder, s * 0.6, -0.27, k.mirror([[-0.06, 0.05], [-0.02, 0.06], [0.03, 0.036], [0.066, 0.05], [0.056, -0.04], [-0.05, -0.04]], s), HIGH);
      disc(k, 0.024, shoulder, s * 0.056, -0.325, -0.004, true);
    },
    forearm(k) {
      const { lower, elbow, s, side, bone } = k;
      gauntlet(k, bone);
      k.armorOn(lower, bone, elbow, s * side, -0.125, k.mirror(k.strip([[0.046, 0.1], [0.056, 0.02], [0.04, -0.08]], 0.007), s), TOP);
      k.armorOn(lower, k.ink, elbow, s * side, -0.09, k.mirror([[-0.02, 0.02], [0.01, 0.026], [0.01, -0.008], [-0.02, -0.014]], s), { ...LINE, lift: 0.0468 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, steel } = k;
      k.cover(upper, k.slate, hip, -0.41, -0.03, 0.009);
      k.cover(upper, steel, hip, -0.37, -0.1, 0.013);
      k.armorOn(upper, steel, hip, s * 0.4, -0.18, k.mirror([[-0.09, 0.05], [-0.03, 0.1], [0.03, 0.13], [0.09, 0.11], [0.09, -0.04], [0.05, -0.12], [-0.04, -0.09], [-0.09, -0.04]], s), FLAT);
      k.crease(upper, hip, s * 0.4, -0.18, k.mirror([[0.0, 0.1], [0.03, 0.02], [0.0, -0.03], [0.02, -0.1]], s), 0.0375);
      // Kniespitze reicht weit auf den Schenkel
      k.armorOn(upper, petrol, hip, s * 0.05, -0.345, [[0, 0.1], [0.036, 0.03], [0.044, -0.045], [-0.044, -0.045], [-0.036, 0.03]], { ...FLAT, lift: 0.024, thick: 0.01 });
      calf(k, steel);
    },
    shin(k) {
      const { lower, knee, petrol, bone } = k;
      tallShin(k, petrol, null);
      k.armorOn(lower, bone, knee, 0, -0.2, k.strip([[0, 0.08], [0.02, 0.05], [0.02, 0.01], [0, -0.016], [-0.02, 0.01], [-0.02, 0.05], [0, 0.08]], 0.003), { ...EDGE, lift: 0.031 });
      k.armorOn(lower, bone, knee, 0, -0.33, k.strip([[0, 0.11], [0, -0.07]], 0.003), { ...EDGE, lift: 0.031 });
      k.cover(lower, petrol, knee, -0.47, -0.4, 0.02);
      k.cover(lower, bone, knee, -0.404, -0.397, 0.0215);
      k.cover(lower, bone, knee, -0.468, -0.461, 0.0215);
    },
    boot(k) { boots(k, false); k.armorOn(BOOT, k.bone, k.ankle, 0, -0.03, k.strip([[-0.06, 0.0], [-0.02, -0.02], [0.02, -0.02], [0.06, 0.0]], 0.0035), { lift: 0.017, thick: 0.003, bevel: 0.002, tier: 0 }); },
  },

  // Nachtclub: glatte rote Brust mit Kragenflügeln, schwarzer Bauch, kantige Schenkelklappen mit Licht
  mark16: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.pair(PELVIS, k.bone, k.body, 0, 0.06, [[0.19, 0.03], [0.215, 0.03], [0.21, -0.02], [0.19, -0.016]], HIGH);
      k.creases(PELVIS, k.body, 0, 0.03, [[0.1, 0.05], [0.13, 0.02], [0.2, 0.02]]);
    },
    torso(k) {
      const { waist, petrol, bone, slate, steel } = k;
      k.cover(TORSO, slate, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.43, [[0, 0.112], [0.05, 0.12], [0.09, 0.156], [0.16, 0.14], [0.235, 0.1], [0.3, 0.06], [0.31, -0.06], [0.27, -0.17], [0.2, -0.15], [0.13, -0.09], [0.075, -0.066], [0, -0.066]], { ...BIG, thick: 0.016, bevel: 0.009 });
      for (const line of [[[0.05, 0.05], [0.12, 0.09], [0.14, 0.14]], [[0.05, 0.0], [0.1, -0.04], [0.1, -0.07]], [[0.1, -0.04], [0.2, 0.0], [0.24, 0.06], [0.3, 0.05]], [[0.2, 0.0], [0.23, -0.08], [0.22, -0.15]]]) k.creases(TORSO, waist, 0, 0.43, line, 0.0495);
      ring(k, 0.445, 0.03, [[1.35, bone, 0.0415], [1.12, k.ink, 0.0548], [0.98, k.glow, 0.0575]]);
      // Flügel am Hals mit blauem Schlitz
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.016, -0.09], [0.014, -0.07], [0.03, 0.02], [0.022, 0.07], [0.002, 0.06], [-0.012, 0.0]]), 0.045, 0.006), petrol, e * 0.094, 0.6, -0.07, waist, -0.32, e * 0.3, e * -0.18);
        k.solid(() => k.box(0.007, 0.05, 0.008), k.glow, e * 0.09, 0.575, -0.106, waist, -0.32, e * 0.3, e * -0.18);
      }
      // Goldener Steg unter der Brust
      k.armorOn(TORSO, bone, waist, 0, 0.33, [[-0.075, 0.03], [0.075, 0.03], [0.07, 0.006], [0.026, -0.008], [0.013, -0.022], [0.013, -0.07], [-0.013, -0.07], [-0.013, -0.022], [-0.026, -0.008], [-0.07, 0.006]], { ...FLAT, thick: 0.01 });
      k.armorOn(TORSO, k.glow, waist, 0, 0.344, [[-0.028, 0.007], [0.028, 0.007], [0.024, -0.006], [-0.024, -0.006]], { ...LINE, lift: 0.0405 });
      for (const [y, h] of [[0.285, 0.04], [0.205, 0.036], [0.13, 0.036], [0.056, 0.034]]) {
        k.armorOn(TORSO, slate, waist, 0, y, [[-0.1, h + 0.006], [0, h - 0.008], [0.1, h + 0.006], [0.094, -h + 0.008], [0, -h - 0.004], [-0.094, -h + 0.008]], { ...FLAT, lift: 0.012 });
        k.pair(TORSO, y > 0.1 ? k.silver : slate, waist, 0, y, [[0.108, h + 0.006], [0.18, h + 0.012], [0.3, h + 0.016], [0.3, -h + 0.02], [0.18, -h + 0.014], [0.102, -h + 0.008]], FLAT);
      }
      back(k);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, slate, steel, bone } = k;
      cap(k, 0.012);
      k.armorOn(round(0.116), slate, crown, s * (k.side + 0.35), -0.03, k.mirror([[-0.03, 0.05], [0.06, 0.05], [0.09, 0.0], [0.07, -0.056], [-0.04, -0.06]], s), { lift: 0.018, thick: 0.007, bevel: 0.005, tier: 0 });
      k.armorOn(round(0.116), k.glow, crown, s * (k.side - 0.5), 0.0, k.mirror([[-0.016, 0.004], [0.016, 0.004], [0.016, -0.004], [-0.016, -0.004]], s), { lift: 0.034, thick: 0.001, bevel: 0.0008, tier: 0 });
      k.cover(upper, slate, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, steel, shoulder, s * 0.6, -0.2, k.mirror([[-0.06, 0.08], [0.06, 0.08], [0.066, -0.06], [0.03, -0.09], [-0.05, -0.08]], s), { ...FLAT, thick: 0.009 });
      for (const x of [-0.024, 0.012]) k.armorOn(upper, petrol, shoulder, s * 0.6, -0.2, k.mirror([[x, 0.06], [x + 0.012, 0.06], [x + 0.01, -0.06], [x + 0.002, -0.06]], s), HIGH);
      k.armorOn(upper, bone, shoulder, s * 0.6, -0.115, k.mirror([[-0.06, 0.014], [0.06, 0.014], [0.05, -0.012], [-0.05, -0.012]], s), HIGH);
      disc(k, 0.024, shoulder, s * 0.056, -0.325, -0.004, true);
    },
    forearm(k) { gauntlet(k, k.slate); k.cover(k.lower, k.steel, k.elbow, -0.06, -0.04, 0.014); },
    thigh(k) {
      const { upper, hip, s, petrol, bone, slate, steel } = k;
      k.cover(upper, slate, hip, -0.41, -0.03, 0.01);
      for (let i = 0; i < 4; i++) k.armorOn(upper, slate, hip, s * 0.05, -0.07 - i * 0.026, k.mirror([[-0.09, 0.01], [0, 0.0], [0.06, 0.012], [0.06, -0.008], [0, -0.02], [-0.09, -0.01]], s), { ...FLAT, thick: 0.006 });
      // Klappe wie ein Kotflügel, steht außen ab
      k.armorOn(upper, petrol, hip, s * 0.75, -0.2, k.mirror([[-0.08, 0.06], [-0.03, 0.13], [0.06, 0.15], [0.1, 0.1], [0.1, -0.06], [0.05, -0.16], [-0.04, -0.17], [-0.076, -0.06]], s), { ...FLAT, lift: 0.018, thick: 0.018, bevel: 0.01 });
      k.armorOn(upper, bone, hip, s * 1.1, -0.2, k.mirror([[-0.012, 0.13], [0.014, 0.12], [0.012, -0.1], [-0.016, -0.15]], s), { lift: 0.04, thick: 0.005, bevel: 0.003, tier: 0 });
      k.armorOn(upper, k.ink, hip, s * 0.45, -0.21, k.mirror([[-0.011, 0.05], [0.011, 0.05], [0.009, -0.038], [-0.009, -0.038]], s), { ...LINE, lift: 0.0545 });
      k.armorOn(upper, k.glow, hip, s * 0.45, -0.21, k.mirror([[-0.006, 0.044], [0.006, 0.044], [0.005, -0.032], [-0.005, -0.032]], s), { ...LINE, lift: 0.0575 });
      k.armorOn(upper, steel, hip, s * 0.3, -0.345, k.mirror([[-0.036, 0.03], [0.03, 0.036], [0.026, -0.036], [-0.03, -0.036]], s), HIGH);
      for (const x of [-0.016, -0.002, 0.012]) k.crease(upper, hip, s * 0.3, -0.345, k.mirror([[x, 0.026], [x, -0.03]], s), 0.0465, 0.002);
      calf(k, slate);
    },
    shin(k) {
      const { lower, knee, petrol, slate, bone, steel } = k;
      k.cover(lower, slate, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, petrol, knee, 0, -0.02, [[-0.044, 0.06], [0.044, 0.06], [0.058, 0.0], [0.03, -0.074], [-0.03, -0.074], [-0.058, 0.0]], { ...BIG, thick: 0.016, bevel: 0.009 });
      k.armorOn(lower, petrol, knee, 0, -0.25, [[-0.05, 0.13], [0, 0.11], [0.05, 0.13], [0.054, 0.03], [0.036, -0.15], [-0.036, -0.15], [-0.054, 0.03]], { ...FLAT, thick: 0.012, bevel: 0.007 });
      k.crease(lower, knee, 0, -0.25, [[-0.046, 0.03], [0, 0.0], [0.046, 0.03]], 0.0415);
      for (const e of [-1, 1]) {
        k.armorOn(lower, slate, knee, e * 1.55, -0.19, k.mirror([[-0.05, 0.1], [0.0, 0.14], [0.07, 0.12], [0.08, 0.0], [0.03, -0.1], [-0.05, -0.08]], e), { ...FLAT, thick: 0.014, bevel: 0.008 });
        k.armorOn(lower, petrol, knee, e * 1.55, -0.34, k.mirror([[-0.05, 0.06], [0.03, 0.05], [0.066, 0.09], [0.05, -0.07], [-0.044, -0.07]], e), FLAT);
        k.armorOn(lower, steel, knee, e * 2.4, -0.13, k.mirror([[-0.02, 0.05], [0.014, 0.06], [0.02, -0.03], [-0.014, -0.05]], e), HIGH);
      }
      k.armorOn(lower, bone, knee, 0, -0.105, [[-0.02, 0.012], [0.02, 0.012], [0.012, -0.012], [-0.012, -0.012]], HIGH);
    },
    boot(k) { boots(k, true); instep(k, k.petrol); k.cover(BOOT, k.steel, k.ankle, -0.045, -0.034, 0.011); },
  },

  // Herzensbrecher: riesiger Reaktor in goldenem Geschirr, graue Gurte, goldener Bauch
  mark17: {
    hips(k) { girdle(k, k.petrol, false); k.pair(PELVIS, k.steel, k.body, 0, 0.06, [[0.15, 0.03], [0.2, 0.04], [0.215, 0.0], [0.18, -0.03]], HIGH); },
    torso(k) {
      const { waist, petrol, bone, slate, silver } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Goldenes Geschirr: oben breit, unten eine Gabel über dem Bauch
      k.pair(TORSO, bone, waist, 0, 0.44, [[0, 0.118], [0.06, 0.128], [0.11, 0.1], [0.12, 0.05], [0.11, -0.01], [0.085, -0.06], [0.05, -0.118], [0.026, -0.104], [0, -0.1]], { ...BIG, thick: 0.017, bevel: 0.009 });
      ring(k, 0.468, 0.056, [[1.2, silver, 0.0428], [1.1, k.ink, 0.0545], [0.94, k.glow, 0.0575], [0.99, k.steel, 0.045]]);
      spokes(k, 0.468, 0.062, 0.0605, 14);
      k.creases(TORSO, waist, 0, 0.44, [[0.062, -0.012], [0.03, -0.05], [0.012, -0.05]], 0.0505);
      k.creases(TORSO, waist, 0, 0.44, [[0.066, 0.07], [0.1, 0.08]], 0.0505);
      for (const x of [0.012, 0.022]) k.creases(TORSO, waist, 0, 0.44, [[x, -0.06], [x + 0.012, -0.078]], 0.0505, 0.0022);
      // Rote Brustseiten mit Kiemen, darunter die Gurtenden
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0.13, 0.1], [0.22, 0.1], [0.3, 0.05], [0.3, -0.02], [0.13, -0.01]], FLAT);
      for (let i = 0; i < 3; i++) k.pair(TORSO, slate, waist, 0, 0.45 - i * 0.02, [[0.14, 0.006], [0.25, 0.03], [0.25, 0.018], [0.14, -0.006]], HIGH);
      k.pair(TORSO, bone, waist, 0, 0.375, [[0.104, 0.026], [0.16, 0.034], [0.166, -0.012], [0.092, -0.022]], FLAT);
      k.pair(TORSO, slate, waist, 0, 0.375, [[0.174, 0.036], [0.3, 0.012], [0.3, -0.05], [0.172, -0.012]], { ...FLAT, thick: 0.013 });
      k.pair(TORSO, petrol, waist, 0, 0.3, [[0.1, 0.034], [0.18, 0.04], [0.3, 0.0], [0.3, -0.06], [0.1, -0.03]], FLAT);
      // Dunkelgraue Riegel vom Hals zu den Schultern
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(at(e, [[-0.026, -0.105], [0.016, -0.105], [0.034, -0.05], [0.034, 0.05], [0.012, 0.07], [-0.024, 0.05], [-0.034, -0.05]]), 0.04, 0.008), slate, e * 0.112, 0.57, -0.075, waist, -0.62, 0, e * -0.75);
        k.solid(() => k.plate(at(e, [[-0.008, -0.05], [0.008, -0.05], [0.008, 0.03], [-0.008, 0.03]]), 0.047, 0.003), k.ink, e * 0.112, 0.57, -0.075, waist, -0.62, 0, e * -0.75);
      }
      for (const [i, y] of [0.31, 0.248, 0.184, 0.118].entries()) {
        const w = [0.05, 0.068, 0.066, 0.058][i];
        k.armorOn(TORSO, bone, waist, 0, y, [[-w, 0.03], [w, 0.03], [w - 0.004, -0.024], [w - 0.02, -0.03], [-w + 0.02, -0.03], [-w + 0.004, -0.024]], { ...FLAT, lift: 0.016, thick: 0.011, bevel: 0.007 });
        if (i) k.pair(TORSO, petrol, waist, 0, y, [[w + 0.008, 0.032], [0.16, 0.044], [0.3, 0.05], [0.3, -0.01], [0.16, -0.018], [w + 0.004, -0.028]], FLAT);
      }
      k.armorOn(TORSO, petrol, waist, 0, 0.05, [[-0.13, 0.034], [0.13, 0.034], [0.12, -0.02], [0.03, -0.032], [-0.03, -0.032], [-0.12, -0.02]], FLAT);
      back(k);
    },
    arm(k) {
      const { s, crown, upper, shoulder, petrol, slate, bone } = k;
      // Flache, weit abstehende Schulterdächer in zwei Lagen
      bigCap(dye(k, slate), 0.01);
      k.armorOn(round(0.116), petrol, crown, s * k.side, 0.02, k.mirror([[-0.15, 0.03], [-0.06, 0.07], [0.06, 0.07], [0.15, 0.03], [0.14, -0.03], [0.05, -0.046], [-0.05, -0.046], [-0.14, -0.03]], s), { lift: 0.018, thick: 0.013, bevel: 0.008, tier: 0 });
      k.crease(round(0.116), crown, s * k.side, 0.02, k.mirror([[-0.13, 0.0], [-0.04, 0.016], [0.05, 0.016], [0.13, 0.0]], s), 0.0495);
      k.cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      k.armorOn(upper, slate, shoulder, s * 0.9, -0.185, k.mirror([[-0.075, 0.05], [0.0, 0.062], [0.08, 0.05], [0.084, -0.02], [0.03, -0.056], [-0.05, -0.05], [-0.08, -0.01]], s), { ...FLAT, lift: 0.018, thick: 0.014, bevel: 0.008 });
      k.crease(upper, shoulder, s * 0.9, -0.185, k.mirror([[-0.06, 0.01], [0.0, -0.01], [0.07, 0.01]], s), 0.0485);
      k.armorOn(upper, bone, shoulder, s * 0.5, -0.285, k.mirror([[-0.06, 0.03], [0.06, 0.036], [0.056, -0.03], [-0.05, -0.036]], s), HIGH);
      disc(k, 0.024, shoulder, s * 0.056, -0.325, -0.004, true);
    },
    forearm(k) {
      const { lower, elbow, s, bone } = k;
      gauntlet(k, null, bone);
      k.armorOn(lower, bone, elbow, -s * 0.2, -0.17, k.mirror([[-0.04, 0.05], [0.03, 0.07], [0.036, -0.05], [-0.03, -0.07]], s), HIGH);
      for (const x of [-0.03, -0.01, 0.01, 0.03]) k.armorOn(lower, bone, elbow, s * k.side, -0.245, k.mirror([[x - 0.006, 0.026], [x + 0.006, 0.026], [x + 0.005, -0.034], [x - 0.005, -0.034]], s), { lift: 0.036, thick: 0.004, bevel: 0.0025, tier: 0 });
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, slate } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.25, -0.09, k.mirror([[-0.08, 0.02], [0.02, 0.05], [0.1, 0.05], [0.1, 0.0], [-0.08, -0.016]], s), FLAT);
      k.armorOn(upper, petrol, hip, s * 0.25, -0.215, k.mirror([[-0.08, 0.1], [0.09, 0.118], [0.1, 0.02], [0.08, -0.08], [0.03, -0.12], [-0.05, -0.12], [-0.085, -0.03]], s), { ...FLAT, thick: 0.016, bevel: 0.011 });
      k.crease(upper, hip, s * 0.25, -0.215, k.mirror([[0.05, 0.1], [0.06, 0.0], [0.04, -0.06], [0.05, -0.1]], s), 0.0485);
      k.armorOn(upper, bone, hip, s * 1.35, -0.19, k.mirror([[-0.022, 0.12], [0.022, 0.12], [0.026, 0.0], [0.014, -0.13], [-0.012, -0.12], [-0.02, 0.0]], s), { ...FLAT, lift: 0.018 });
      k.armorOn(upper, slate, hip, s * 0.2, -0.36, k.mirror([[-0.06, 0.02], [0.08, 0.026], [0.07, -0.026], [-0.05, -0.026]], s), HIGH);
      calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, bone, slate, steel } = k;
      shieldShin(k, steel, bone);
      k.armorOn(lower, petrol, knee, 0, -0.022, [[-0.026, 0.03], [0.026, 0.03], [0.036, 0.0], [0.022, -0.036], [-0.022, -0.036], [-0.036, 0.0]], { lift: 0.034, thick: 0.007, bevel: 0.004, tier: 0 });
      for (const e of [-1, 1]) {
        k.armorOn(lower, slate, knee, e * 0.8, -0.02, k.mirror([[-0.016, 0.05], [0.02, 0.04], [0.016, -0.05], [-0.02, -0.036]], e), { ...FLAT, lift: 0.018 });
        for (let i = 0; i < 3; i++) k.armorOn(lower, k.ink, knee, e * 1.9, -0.12 - i * 0.02, k.mirror([[-0.018, 0.004], [0.018, 0.008], [0.018, 0.0], [-0.018, -0.004]], e), { ...LINE, lift: 0.0445 });
      }
    },
    boot(k) { boots(k, false); instep(k, k.bone); },
  },

  // Casanova: dunkles Eisen, Reaktor in einem gezackten Schild, Kästen an den Schenkeln
  mark18: {
    hips(k) {
      girdle(k, k.petrol, false);
      k.pair(PELVIS, k.petrol, k.body, 0, 0.03, [[0.09, 0.08], [0.2, 0.09], [0.216, 0.02], [0.18, -0.06], [0.12, -0.04]], { lift: 0.03, thick: 0.01, bevel: 0.006, tier: 0 });
      k.armorOn(PELVIS, k.bone, k.body, 0, 0.04, [[-0.04, 0.03], [0.04, 0.03], [0.03, -0.01], [0, -0.024], [-0.03, -0.01]], HIGH);
    },
    torso(k) {
      const { waist, petrol, bone, silver } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      // Schild mit gezackten Ecken
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0, 0.104], [0.05, 0.104], [0.08, 0.15], [0.1, 0.13], [0.114, 0.142], [0.13, 0.118], [0.15, 0.124], [0.16, 0.08], [0.146, 0.02], [0.13, -0.04], [0.09, -0.075], [0.05, -0.12], [0, -0.13]], { ...BIG, lift: 0.018, thick: 0.02, bevel: 0.01 });
      ring(k, 0.452, 0.052, [[1.28, bone, 0.0505], [1.12, k.ink, 0.0635], [0.95, k.glow, 0.0665]]);
      ring(k, 0.452, 0.03, [[0.95, k.ink, 0.0693], [0.78, k.glow, 0.072]]);
      spokes(k, 0.452, 0.062, 0.07, 18);
      k.pair(TORSO, bone, waist, 0, 0.44, k.strip([[0.05, 0.097], [0.077, 0.14], [0.1, 0.122], [0.113, 0.133], [0.127, 0.11], [0.143, 0.115], [0.151, 0.08], [0.138, 0.02], [0.122, -0.035], [0.085, -0.068], [0.047, -0.112], [0.01, -0.121]], 0.0035), { ...LINE, lift: 0.0595 });
      for (let i = 0; i < 3; i++) k.creases(TORSO, waist, 0, 0.44, [[0.07 + i * 0.008, 0.1 + i * 0.003], [0.08 + i * 0.008, 0.074 + i * 0.003]], 0.061, 0.0022);
      k.creases(TORSO, waist, 0, 0.44, [[0.07, -0.03], [0.1, -0.03], [0.13, -0.036]], 0.061);
      k.creases(TORSO, waist, 0, 0.44, [[0.03, -0.06], [0.05, -0.09], [0.05, -0.118]], 0.061);
      k.pair(TORSO, petrol, waist, 0, 0.44, [[0.17, 0.09], [0.24, 0.1], [0.31, 0.06], [0.31, -0.03], [0.156, 0.01]], FLAT);
      k.pair(TORSO, bone, waist, 0, 0.375, [[0.14, 0.01], [0.21, 0.056], [0.224, 0.02], [0.15, -0.03]], HIGH);
      k.pair(TORSO, petrol, waist, 0, 0.35, [[0.1, 0.0], [0.15, 0.03], [0.31, 0.05], [0.31, -0.04], [0.14, -0.05]], FLAT);
      for (const y of [0.4, 0.38]) k.pair(TORSO, k.ink, waist, 0, y, [[0.18, 0.004], [0.2, 0.01], [0.2, 0.0], [0.18, -0.006]], { ...LINE, lift: 0.0465 });
      scales(k, petrol, 0.066, [0.282, 0.232, 0.182, 0.132, 0.082, 0.036], 0.032);
      bolts(k, bone, 0.084, [0.26, 0.21, 0.16, 0.11]);
      k.solid(() => k.tube(0.02, 0.02, 0.09, 14).rotateZ(Math.PI / 2), silver, 0, 0.575, -0.09, waist);
      back(k);
    },
    arm(k) {
      const { s, crown } = k;
      cap(k, 0.006);
      k.armorOn(round(0.116), k.petrol, crown, s * k.side, 0.012, k.mirror([[-0.1, 0.03], [0.0, 0.05], [0.1, 0.03], [0.09, -0.02], [-0.09, -0.02]], s), { lift: 0.02, thick: 0.008, bevel: 0.005, tier: 0 });
      wedgeArm(k, k.petrol);
    },
    forearm(k) { gauntlet(k); k.armorOn(k.lower, k.bone, k.elbow, k.s * k.side, -0.1, k.mirror([[-0.03, 0.05], [0.02, 0.07], [0.03, 0.0], [-0.02, -0.03]], k.s), TOP); },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, petrol, hip, s * 0.1, -0.17, k.mirror([[-0.07, 0.1], [0.05, 0.13], [0.06, 0.02], [0.03, -0.1], [-0.05, -0.12]], s), { ...FLAT, thick: 0.012, bevel: 0.009 });
      k.armorOn(upper, petrol, hip, s * 1.15, -0.2, k.mirror([[-0.05, 0.1], [0.0, 0.12], [0.06, 0.1], [0.066, -0.08], [0.02, -0.13], [-0.04, -0.11], [-0.06, -0.02]], s), { ...FLAT, lift: 0.018, thick: 0.02, bevel: 0.01 });
      k.crease(upper, hip, s * 1.15, -0.2, k.mirror([[-0.04, 0.07], [-0.02, -0.06], [0.03, -0.1]], s), 0.0575);
      for (const y of [0.03, 0.012]) k.crease(upper, hip, s * 1.15, -0.2, k.mirror([[0.01, y], [0.036, y + 0.01]], s), 0.0575, 0.0022);
      k.armorOn(upper, bone, hip, s * 0.15, -0.325, k.mirror([[-0.06, 0.03], [0.05, 0.036], [0.056, -0.026], [0.0, -0.05], [-0.056, -0.03]], s), HIGH);
      calf(k);
    },
    shin(k) {
      const { lower, knee, s, petrol, bone } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, petrol, knee, 0, -0.01, [[-0.05, 0.05], [0.05, 0.05], [0.056, 0.0], [0.03, -0.06], [-0.03, -0.06], [-0.056, 0.0]], { ...BIG, thick: 0.015, bevel: 0.009 });
      // Sechseckige Schuppen das Schienbein hinab
      for (const [i, y] of [-0.14, -0.23, -0.32, -0.405].entries()) k.armorOn(lower, i % 2 ? petrol : bone, knee, 0, y, [[-0.03, 0.05], [0.03, 0.05], [0.052, 0.008], [0.03, -0.042], [-0.03, -0.042], [-0.052, 0.008]], { ...FLAT, thick: i % 2 ? 0.008 : 0.011 });
      for (const e of [-1, 1]) for (const [y, h] of [[-0.12, 0.066], [-0.26, 0.066], [-0.39, 0.056]]) k.armorOn(lower, petrol, knee, e * 1.45, y, k.mirror([[-0.056, 0.02], [-0.02, h], [0.05, h + 0.01], [0.08, 0.0], [0.05, -h + 0.01], [-0.03, -h]], e), { ...FLAT, thick: 0.013, bevel: 0.008 });
      disc(k, 0.028, knee, s * 0.074, 0.005, 0.0, true, k.silver, k.slate);
    },
    boot(k) { boots(k, true); k.armorOn(BOOT, k.petrol, k.ankle, 0, -0.01, [[-0.05, 0.03], [0, 0.05], [0.05, 0.03], [0.056, -0.02], [-0.056, -0.02]], { lift: 0.018, thick: 0.008, bevel: 0.005, tier: 0 }); },
  },

  // Tiger: Rot mit Silberstreifen, silberner Brustschild, goldene Luken und Knie
  mark19: {
    hips(k) {
      girdle(k);
      k.pair(PELVIS, k.steel, k.body, 0, 0.07, [[0.09, 0.006], [0.11, 0.024], [0.13, 0.004], [0.108, -0.02]], TOP);
    },
    torso(k) {
      const { waist, petrol, bone, steel } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      const shell = { ...BIG, lift: 0.018, thick: 0.019, bevel: 0.01 };
      k.pair(TORSO, petrol, waist, 0, 0.445, [[0.042, 0.136], [0.09, 0.138], [0.16, 0.1], [0.21, 0.04], [0.21, -0.03], [0.17, -0.08], [0.1, -0.05], [0.042, -0.02], [0.034, 0.03]], shell);
      k.armorOn(TORSO, steel, waist, 0, 0.445, [[-0.036, 0.138], [0.036, 0.138], [0.026, 0.06], [-0.026, 0.06]], shell);
      k.armorOn(TORSO, steel, waist, 0, 0.445, [[-0.036, -0.03], [0.036, -0.03], [0.094, -0.062], [0.076, -0.12], [0.044, -0.182], [-0.044, -0.182], [-0.076, -0.12], [-0.094, -0.062]], shell);
      ring(k, 0.458, 0.036, [[1.42, steel, 0.0485], [1.16, k.ink, 0.0605], [1, k.glow, 0.067]]);
      rivets(k, TORSO, waist, 0, 0.458, k.oval(0, 0, 0.0405, 0.047, 10), k.ink, 0.0605, 0.0028);
      k.crease(TORSO, waist, 0, 0.445, [[-0.07, -0.118], [0.07, -0.118]], 0.0585);
      k.armorOn(TORSO, k.ink, waist, 0, 0.375, [[-0.004, 0.014], [0.004, 0.014], [0.004, -0.02], [-0.004, -0.02]], { ...LINE, lift: 0.0585 });
      k.creases(TORSO, waist, 0, 0.445, [[0.05, 0.03], [0.2, 0.05]], 0.0585);
      rivets(k, TORSO, waist, 0, 0.445, [-1, 1].flatMap(e => at(e, [[0.066, -0.13], [0.046, -0.17], [0.19, 0.02], [0.16, -0.066]])), k.ink, 0.0585, 0.0035);
      // Rote Wülste mit goldener Luke
      for (const e of [-1, 1]) {
        k.armorOn(TORSO, petrol, waist, e * 1.0, 0.31, k.mirror([[-0.076, -0.02], [-0.05, 0.05], [0.02, 0.066], [0.09, 0.05], [0.1, -0.02], [0.04, -0.06], [-0.04, -0.064]], e), { ...FLAT, thick: 0.015, bevel: 0.01 });
        k.armorOn(TORSO, k.ink, waist, e * 1.0, 0.316, k.oval(0, 0, 0.036, 0.036, 22), { ...LINE, lift: 0.0475 });
        k.armorOn(TORSO, bone, waist, e * 1.0, 0.316, k.oval(0, 0, 0.032, 0.032, 22), { lift: 0.036, thick: 0.004, bevel: 0.003, tier: 0 });
        rivets(k, TORSO, waist, e * 1.0, 0.316, k.oval(0, 0, 0.025, 0.025, 10), k.ink, 0.0548, 0.0026);
      }
      k.pair(TORSO, petrol, waist, 0, 0.42, [[0.225, 0.08], [0.32, 0.09], [0.32, -0.04], [0.225, -0.04]], FLAT);
      // Bauchglieder, das dritte ist der Silberstreifen
      for (let i = 0; i < 6; i++) {
        const y = 0.242 - i * 0.038;
        const paint = i === 2 ? steel : petrol;
        k.armorOn(TORSO, paint, waist, 0, y, [[-0.07, 0.024], [0, 0.01], [0.07, 0.024], [0.066, -0.01], [0, -0.023], [-0.066, -0.01]], { ...FLAT, thick: 0.01 });
        k.pair(TORSO, paint, waist, 0, y, [[0.076, 0.024], [0.16, 0.05], [0.3, 0.054], [0.3, 0.022], [0.16, 0.016], [0.072, -0.01]], FLAT);
      }
      back(k, steel);
    },
    arm(k) {
      const { s, crown, steel } = k;
      bigCap(k, 0.012);
      k.armorOn(round(0.116), steel, crown, s * k.side, -0.046, k.mirror([[-0.14, 0.05], [-0.06, 0.03], [0.05, 0.034], [0.14, 0.056], [0.13, -0.02], [0.05, -0.046], [-0.05, -0.046], [-0.13, -0.02]], s), { lift: 0.007, thick: 0.009, bevel: 0.006, tier: 0 });
      wedgeArm(k, steel);
    },
    forearm(k) {
      const { lower, elbow, s, side, steel, bone } = k;
      gauntlet(k, null, bone);
      for (const y of [-0.06, -0.12, -0.18]) k.armorOn(lower, steel, elbow, s * side, y, k.mirror([[-0.04, -0.004], [0.0, 0.012], [0.05, 0.016], [0.05, 0.002], [0.0, -0.006], [-0.04, -0.018]], s), TOP);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, steel } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, steel, hip, s * 0.75, -0.17, k.mirror([[-0.034, 0.1], [0.01, 0.13], [0.05, 0.1], [0.05, -0.05], [0.02, -0.1], [-0.026, -0.07], [-0.04, 0.0]], s), { ...FLAT, thick: 0.013, bevel: 0.008 });
      for (const x of [-0.008, 0.008]) k.crease(upper, hip, s * 0.75, -0.17, k.mirror([[x, 0.1], [x + 0.004, 0.0]], s), 0.0435, 0.002);
      k.armorOn(upper, petrol, hip, s * 0.05, -0.2, k.mirror([[-0.07, 0.11], [0.036, 0.13], [0.036, 0.0], [0.056, -0.09], [0.03, -0.13], [-0.04, -0.13], [-0.07, -0.03]], s), { ...FLAT, thick: 0.012, bevel: 0.008 });
      k.crease(upper, hip, s * 0.05, -0.2, k.mirror([[-0.03, 0.1], [-0.01, -0.02], [-0.02, -0.12]], s), 0.0425);
      k.armorOn(upper, bone, hip, s * 0.12, -0.36, k.mirror([[-0.06, 0.036], [-0.03, 0.024], [0.03, 0.024], [0.06, 0.036], [0.056, -0.014], [0.026, -0.05], [-0.026, -0.05], [-0.056, -0.014]], s), { ...HIGH, thick: 0.011, bevel: 0.006 });
      outer(k); calf(k, steel);
    },
    shin(k) {
      const { lower, knee, s, petrol, steel, slate, bone } = k;
      k.cover(lower, petrol, knee, -0.39, -0.03, 0.011);
      k.cover(lower, k.slate, knee, -0.47, -0.37, 0.008);
      k.armorOn(lower, slate, knee, 0, -0.09, [[-0.03, 0.05], [0.03, 0.05], [0.026, -0.1], [0, -0.13], [-0.026, -0.1]], FLAT);
      for (let i = 0; i < 3; i++) k.crease(lower, knee, 0, -0.11 - i * 0.02, [[-0.014, 0], [0.014, 0]], 0.0375, 0.002);
      for (const e of [-1, 1]) {
        k.armorOn(lower, steel, knee, e * 0.85, -0.07, k.mirror([[-0.03, 0.05], [0.02, 0.08], [0.036, 0.0], [0.0, -0.09], [-0.03, -0.12]], e), { ...FLAT, thick: 0.012 });
        k.armorOn(lower, petrol, knee, e * 1.5, -0.2, k.mirror([[-0.03, 0.05], [0.0, 0.12], [0.07, 0.12], [0.08, 0.0], [0.05, -0.15], [-0.04, -0.16], [-0.05, -0.06]], e), { ...FLAT, thick: 0.015, bevel: 0.009 });
        k.armorOn(lower, steel, knee, e * 2.5, -0.13, k.mirror([[-0.04, 0.07], [0.02, 0.06], [0.03, -0.03], [-0.02, -0.07]], e), HIGH);
        k.solid(() => k.tube(0.008, 0.008, 0.13, 10), steel, e * 0.05, -0.42, 0.04, knee, 0.12);
      }
      k.armorOn(lower, petrol, knee, 0, -0.29, [[-0.036, 0.07], [0, 0.09], [0.036, 0.07], [0.04, -0.03], [0.03, -0.09], [-0.03, -0.09], [-0.04, -0.03]], BIG);
      k.armorOn(lower, steel, knee, 0, -0.42, [[-0.034, 0.04], [0.034, 0.04], [0.044, -0.04], [-0.044, -0.04]], HIGH);
      disc(k, 0.032, knee, s * 0.075, 0.0, 0.0, true, bone, slate);
    },
    boot(k) {
      const { ankle, petrol, steel } = k;
      k.cover(BOOT, k.slate, ankle, -0.04, 0.06, 0.006);
      k.solid(() => k.sphere(0.064, 0.05, 0.075), petrol, 0, -0.088, -0.13, ankle);
      for (const e of [-1, 1]) k.armorOn(BOOT, steel, ankle, e * 1.4, -0.05, k.mirror([[-0.09, 0.0], [-0.03, 0.036], [0.05, 0.05], [0.06, -0.02], [-0.09, -0.022]], e), { lift: 0.011, thick: 0.009, bevel: 0.005, tier: 0 });
      instep(k, steel);
      k.solid(() => k.box(0.018, 0.09, 0.022), steel, 0, 0.0, 0.085, ankle, -0.25);
    },
  },

  // Python: Schwarz mit goldenem Bauch, goldenen Schultern und silbernen Hüftblättern
  mark20: {
    hips: k => girdle(k),
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.114], [0.07, 0.128], [0.14, 0.126], [0.21, 0.08], [0.225, 0.01], [0.2, -0.05], [0.13, -0.075], [0.09, -0.118], [0, -0.118]], { ...BIG, thick: 0.017, bevel: 0.009 });
      // Achteckiges Feld um den Reaktor
      well(k, 0.462, 0.04, 0.0455);
      k.creases(TORSO, waist, 0, 0.462, [[0.03, 0.1], [0.05, 0.06], [0.074, 0.03], [0.074, -0.03], [0.05, -0.07], [0.06, -0.128]], 0.051);
      k.creases(TORSO, waist, 0, 0.462, [[0.074, -0.03], [0.13, -0.05], [0.19, -0.03]], 0.051);
      k.pair(TORSO, petrol, waist, 0, 0.34, [[0.1, -0.01], [0.15, 0.026], [0.22, 0.05], [0.25, 0.02], [0.2, -0.066], [0.15, -0.07]], FLAT);
      for (const x of [0, 0.045]) k.pair(TORSO, bone, waist, 0, 0.345, [[0.128 + x, -0.02], [0.156 + x, 0.026 + x * 0.3], [0.176 + x, 0.024 + x * 0.3], [0.15 + x, -0.03]], HIGH);
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.245, 0.09], [0.33, 0.1], [0.33, -0.12], [0.262, -0.09], [0.25, 0]], FLAT);
      for (const [y, h, w] of [[0.285, 0.036, 0.088], [0.21, 0.034, 0.096], [0.138, 0.034, 0.094], [0.066, 0.032, 0.08]]) {
        k.armorOn(TORSO, bone, waist, 0, y, [[-w, h + 0.006], [-0.03, h], [0.03, h], [w, h + 0.006], [w - 0.006, -h + 0.01], [0.034, -h], [-0.034, -h], [-w + 0.006, -h + 0.01]], { ...FLAT, thick: 0.01 });
        k.armorOn(TORSO, k.ink, waist, 0, y + h, k.oval(0, -0.006, 0.0035, 0.0035, 8), { ...LINE, lift: 0.0405 });
        k.pair(TORSO, petrol, waist, 0, y, [[w + 0.008, h + 0.006], [0.18, h + 0.014], [0.3, h + 0.02], [0.3, -h + 0.024], [0.17, -h + 0.018], [w + 0.002, -h + 0.01]], FLAT);
      }
      for (const y of [0.216, 0.144]) k.pair(TORSO, bone, waist, 0, y, k.strip([[0.12, 0.0], [0.16, 0.008], [0.18, 0.024], [0.25, 0.03]], 0.0035), HIGH);
      clamps(k, bone); back(k);
    },
    arm(k) { bigCap(k, 0.002); cap(dye(k, k.bone), 0.008); wedgeArm(k, k.bone); },
    forearm(k) {
      const { lower, elbow, s, side, bone, slate } = k;
      gauntlet(k, slate);
      k.armorOn(lower, bone, elbow, s * 0.55, -0.14, k.mirror([[-0.05, 0.08], [0.02, 0.1], [0.04, 0.02], [0.03, -0.1], [-0.04, -0.1], [-0.056, 0.0]], s), { ...FLAT, lift: 0.02, thick: 0.012, bevel: 0.007 });
      for (const y of [0, -0.022, -0.044]) k.crease(lower, elbow, s * side, -0.07 + y, k.mirror([[-0.01, 0], [0.04, 0.014]], s), 0.0468, 0.0022);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone, chrome, slate } = k;
      k.cover(upper, bone, hip, -0.41, -0.03, 0.01);
      k.armorOn(upper, chrome, hip, s * 0.3, -0.075, k.mirror([[-0.066, 0.03], [0.02, 0.07], [0.12, 0.056], [0.13, -0.01], [0.0, -0.03], [-0.07, -0.02]], s), { ...FLAT, lift: 0.018, thick: 0.012 });
      k.crease(upper, hip, s * 0.3, -0.075, k.mirror([[-0.04, 0.03], [0.02, 0.014], [0.12, 0.02]], s), 0.0465);
      k.armorOn(upper, slate, hip, s * 0.1, -0.2, k.mirror([[-0.1, 0.086], [0.0, 0.104], [0.07, 0.094], [0.076, -0.03], [0.036, -0.112], [-0.04, -0.112], [-0.1, -0.03]], s), { ...FLAT, thick: 0.015, bevel: 0.01 });
      k.armorOn(upper, bone, hip, s * 1.05, -0.21, k.mirror([[-0.04, 0.11], [0.05, 0.12], [0.056, -0.1], [0.0, -0.15], [-0.05, -0.08], [-0.03, 0.0]], s), { ...FLAT, thick: 0.012 });
      k.crease(upper, hip, s * 1.05, -0.21, k.mirror([[0.0, 0.1], [0.01, 0.0], [-0.02, -0.08]], s), 0.0415);
      k.armorOn(upper, petrol, hip, s * 0.15, -0.35, k.mirror([[-0.07, 0.03], [0.0, 0.012], [0.08, 0.034], [0.07, -0.03], [-0.06, -0.03]], s), HIGH);
      calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, bone, chrome } = k;
      shieldShin(k, petrol, bone);
      k.armorOn(lower, bone, knee, 0, -0.018, [[-0.03, 0.042], [0.03, 0.042], [0.04, 0.0], [0.024, -0.04], [-0.024, -0.04], [-0.04, 0.0]], { lift: 0.034, thick: 0.008, bevel: 0.005, tier: 0 });
      for (const e of [-1, 1]) {
        k.armorOn(lower, chrome, knee, e * 1.2, -0.11, k.mirror([[-0.012, 0.03], [0.014, 0.04], [0.01, -0.03], [-0.014, -0.04]], e), TOP);
        for (let i = 0; i < 4; i++) k.armorOn(lower, k.slate, knee, e * 2.1, -0.1 - i * 0.024, k.mirror([[-0.02, 0.006], [0.02, 0.01], [0.02, -0.004], [-0.02, -0.008]], e), TOP);
      }
    },
    boot(k) { boots(k, false); instep(k, k.bone); },
  },

  // Midas: ganz in Gold, helle Schale und kupferne Felder
  mark21: {
    hips(k) { girdle(k); k.pair(PELVIS, k.bone, k.body, 0, 0.03, [[0.12, 0.05], [0.2, 0.056], [0.21, 0.0], [0.17, -0.036], [0.13, -0.02]], HIGH); },
    torso(k) {
      const { waist, petrol, bone } = k;
      k.cover(TORSO, petrol, waist, -0.01, 0.6, 0.011);
      k.pair(TORSO, petrol, waist, 0, 0.45, [[0, 0.114], [0.07, 0.128], [0.15, 0.128], [0.225, 0.08], [0.24, 0.0], [0.22, -0.05], [0.1, -0.07], [0.07, -0.104], [0, -0.104]], { ...BIG, thick: 0.018, bevel: 0.01 });
      well(k, 0.466, 0.036, 0.0465); spokes(k, 0.466, 0.036, 0.0705, 12);
      k.creases(TORSO, waist, 0, 0.466, [[0.036, 0.1], [0.056, 0.05], [0.1, 0.09], [0.14, 0.11]], 0.0525);
      k.creases(TORSO, waist, 0, 0.466, [[0.05, -0.05], [0.08, -0.09]], 0.0525);
      // Kupferne Kiemenklappe, steil gestellt
      k.pair(TORSO, bone, waist, 0, 0.34, [[0.096, 0.012], [0.13, 0.034], [0.215, 0.05], [0.24, 0.02], [0.21, -0.07], [0.15, -0.09]], { ...FLAT, thick: 0.011 });
      for (const line of [[[0.13, 0.0], [0.19, -0.03]], [[0.15, 0.026], [0.21, -0.006]]]) k.creases(TORSO, waist, 0, 0.34, line, 0.0405, 0.0026);
      k.pair(TORSO, petrol, waist, 0, 0.4, [[0.255, 0.08], [0.33, 0.1], [0.33, -0.14], [0.262, -0.1], [0.262, 0]], FLAT);
      for (const [y, h, w] of [[0.29, 0.042, 0.082], [0.205, 0.036, 0.1], [0.128, 0.034, 0.096], [0.056, 0.032, 0.076]]) {
        k.armorOn(TORSO, bone, waist, 0, y, [[-w, h], [w, h], [w + 0.006, 0.004], [w - 0.014, -h], [-w + 0.014, -h], [-w - 0.006, 0.004]], { ...FLAT, thick: 0.01, bevel: 0.007 });
        k.pair(TORSO, petrol, waist, 0, y, [[w + 0.008, h], [0.18, h + 0.02], [0.3, h + 0.026], [0.3, h - 0.016], [0.18, h - 0.022], [w + 0.014, 0.0]], FLAT);
        k.pair(TORSO, petrol, waist, 0, y, [[w + 0.014, -0.006], [0.18, h - 0.028], [0.3, h - 0.022], [0.3, -h + 0.03], [0.17, -h + 0.024], [w - 0.004, -h]], FLAT);
      }
      clamps(dye(k, k.bone), k.silver); back(k);
    },
    arm(k) { bigCap(k, 0.004); cap(dye(k, k.bone), 0.01); wedgeArm(k, k.bone); },
    forearm(k) {
      const { lower, elbow, s, bone } = k;
      gauntlet(k);
      k.armorOn(lower, bone, elbow, s * 0.5, -0.14, k.mirror([[-0.05, 0.07], [0.03, 0.09], [0.046, 0.0], [0.03, -0.1], [-0.04, -0.1]], s), { ...FLAT, lift: 0.02, thick: 0.012, bevel: 0.007 });
      k.cover(lower, k.steel, elbow, -0.05, -0.03, 0.013);
    },
    thigh(k) {
      const { upper, hip, s, petrol, bone } = k;
      k.cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      // Lange kupferne Bahn mit Aufsatz, daneben die helle Innenseite
      k.armorOn(upper, bone, hip, s * 0.5, -0.19, k.mirror([[-0.05, 0.12], [0.02, 0.15], [0.07, 0.13], [0.08, 0.0], [0.06, -0.17], [-0.03, -0.18], [-0.036, -0.03], [-0.06, 0.04]], s), { ...FLAT, thick: 0.012, bevel: 0.008 });
      k.armorOn(upper, bone, hip, s * 0.5, -0.14, k.mirror([[-0.024, 0.07], [0.02, 0.084], [0.036, 0.05], [0.032, -0.05], [-0.01, -0.07], [-0.026, -0.02]], s), { lift: 0.032, thick: 0.008, bevel: 0.005, tier: 0 });
      k.armorOn(upper, bone, hip, s * 0.5, -0.265, k.mirror([[-0.01, 0.036], [0.036, 0.044], [0.034, -0.03], [-0.006, -0.036]], s), { lift: 0.032, thick: 0.006, bevel: 0.004, tier: 0 });
      k.crease(upper, hip, s * 0.5, -0.14, k.mirror([[0.006, 0.066], [0.006, 0.0]], s), 0.0595, 0.003);
      k.armorOn(upper, petrol, hip, -s * 0.4, -0.2, k.mirror([[-0.04, 0.1], [0.04, 0.12], [0.05, 0.0], [0.03, -0.12], [-0.03, -0.12]], s), { ...FLAT, thick: 0.01, bevel: 0.008 });
      k.armorOn(upper, bone, hip, s * 0.1, -0.372, k.mirror([[-0.06, 0.02], [0.05, 0.024], [0.05, -0.02], [-0.05, -0.02]], s), HIGH);
      outer(k); calf(k);
    },
    shin(k) {
      const { lower, knee, petrol, bone, silver } = k;
      k.cover(lower, petrol, knee, -0.47, -0.03, 0.011);
      k.armorOn(lower, bone, knee, 0, -0.005, [[-0.046, 0.05], [0.046, 0.05], [0.05, -0.02], [0.03, -0.056], [-0.03, -0.056], [-0.05, -0.02]], { ...BIG, thick: 0.014, bevel: 0.008 });
      k.armorOn(lower, silver, knee, 0, -0.005, [[-0.008, 0.02], [0.008, 0.02], [0.008, -0.036], [-0.008, -0.036]], TOP);
      // Ein glattes langes Schienbein mit runder Wade
      k.armorOn(lower, petrol, knee, 0, -0.26, [[-0.054, 0.17], [0.054, 0.17], [0.05, 0.04], [0.038, -0.16], [-0.038, -0.16], [-0.05, 0.04]], { ...FLAT, thick: 0.013, bevel: 0.01 });
      k.crease(lower, knee, 0, -0.26, [[0, 0.15], [0, -0.14]], 0.0435);
      for (const e of [-1, 1]) {
        k.armorOn(lower, petrol, knee, e * 1.55, -0.18, k.mirror([[-0.05, 0.08], [0.0, 0.13], [0.07, 0.12], [0.09, 0.02], [0.06, -0.1], [-0.02, -0.15], [-0.05, -0.05]], e), { ...FLAT, thick: 0.017, bevel: 0.012 });
        k.armorOn(lower, bone, knee, e * 1.55, -0.17, k.mirror([[-0.02, 0.05], [0.02, 0.07], [0.04, 0.0], [0.01, -0.07], [-0.02, -0.03]], e), { lift: 0.038, thick: 0.005, bevel: 0.004, tier: 0 });
      }
    },
    boot(k) { boots(dye(k, k.bone), true); instep(k, k.petrol); },
  },
};
