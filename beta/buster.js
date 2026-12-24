// Teile der Hulkbuster Mark 44 und Mark 48. Sie tragen keine Platten auf dem Körper wie die anderen, sondern eigene, viel dickere Körperflächen.
// Aufbau und Werkzeuge (k) wie in fruehe.js, Größe und Gelenkabstände stehen in suits.js (size, stance, breadth, spread)
import { surface } from './anatomie.js';

const BACK = Math.PI;
const SLAB = { lift: 0.004, thick: 0.02, bevel: 0.01, tier: 0 };    // schwere Platte
const LAYER = { lift: 0.03, thick: 0.014, bevel: 0.007, tier: 0 };  // zweite Lage darauf
const THIN = { lift: 0.034, thick: 0.004, bevel: 0.003, tier: 0 };
const flip = (s, points) => (s > 0 ? points : points.map(([x, y]) => [-x, y]).reverse());
const rect = (x, y, w, h, c = 0.008) => [[x - w, y - h + c], [x - w, y + h - c], [x - w + c, y + h], [x + w - c, y + h], [x + w, y + h - c], [x + w, y - h + c], [x + w - c, y - h], [x - w + c, y - h]];

// Leuchte in dicker Fassung; Achse nach vorn oder zur Seite (out = -1 / 1)
const lamp = (k, parent, x, y, z, r, { rim = k.steel, rim2 = k.ink, out = 0, tilt = 0, deep = 0.05 } = {}) => {
  const turn = g => (out ? g.rotateZ(-out * Math.PI / 2) : g.rotateX(-Math.PI / 2));
  for (const [q, h, material] of [[1.42, deep, rim], [1.2, deep + 0.012, rim2], [1, deep + 0.018, k.glow]]) k.solid(() => turn(k.tube(r * q * 0.94, r * q, h, 28)), material, x, y, z, parent, tilt);
};
// Bolzen als ein Teil
const studs = (k, face, parent, turn, y, spots, material, lift = 0.034, size = 0.006) => { for (const [a, b] of spots) k.armorOn(face, material, parent, turn, y, k.oval(a, b, size, size, 8), { lift, thick: 0.003, bevel: 0.002, tier: 0 }); };
// Goldene Klammer mit zwei dunklen Schlitzen
const clip = (k, face, parent, turn, y, x, v, w = 0.016, h = 0.036, lift = 0.034) => {
  k.armorOn(face, k.bone, parent, turn, y, rect(x, v, w, h, 0.006), { lift, thick: 0.01, bevel: 0.004, tier: 0 });
  for (const e of [-1, 1]) k.armorOn(face, k.ink, parent, turn, y, rect(x, v + e * h * 0.42, w * 0.5, h * 0.17, 0.002), { lift: lift + 0.017, thick: 0.001, bevel: 0.0008 });
};
// Kolben: dunkle Hülse, blanke Stange
const piston = (k, parent, x, y, z, length, r = 0.014, sleeve = k.seam) => {
  k.solid(() => k.tube(r, r, length * 0.55, 12), sleeve, x, y + length * 0.22, z, parent);
  k.solid(() => k.tube(r * 0.6, r * 0.6, length, 12), k.chrome, x, y, z, parent);
  for (const e of [-1, 1]) k.solid(() => k.tube(r * 1.35, r * 1.35, length * 0.1, 12), k.steel, x, y + e * length * 0.47, z, parent);
};
// Panzerfaust: dicker Handteller, vier halb gekrümmte Finger aus drei Gliedern und ein Daumen
const fist = (k, { palm, finger, knuckle, tip = finger }) => {
  const { s, elbow } = k;
  const brick = (w, h, d, x, y, z, turn = 0) => k.plate(rect(0, 0, w, h, 0.009), d, 0.005).applyMatrix4(k.place(x, y, z, 0, 0, turn));
  const put = (list, material) => k.solid(() => k.merge(list.map(make => make())).translate(0, 0.33, 0).scale(1.28, 1.16, 1.28), material, 0, -0.33, 0, elbow);
  k.solid(() => k.tube(0.08, 0.095, 0.1, 20), k.ink, 0, -0.36, 0, elbow);
  put([() => brick(0.046, 0.075, 0.168, s * 0.006, -0.455, 0)], palm);
  put([() => brick(0.012, 0.05, 0.13, s * 0.06, -0.435, 0)], knuckle);
  const [bones, joints, tips] = [[], [], []];
  const chain = (x, y, z, w, angles, lengths) => angles.forEach((a, i) => {
    const l = lengths[i];
    const [dx, dy] = [-s * Math.sin(a), -Math.cos(a)];
    const [fx, fy] = [x, y];
    (i === angles.length - 1 ? tips : bones).push(() => brick(w * (0.62 - i * 0.05), l / 2 - 0.002, w * (1 - i * 0.08), fx + dx * l / 2, fy + dy * l / 2, z, -s * a));
    joints.push(() => k.tube(w * 0.5, w * 0.5, w * 1.04, 10).rotateX(Math.PI / 2).translate(fx, fy, z));
    x += dx * l; y += dy * l;
  });
  [[-0.069, 0.94], [-0.023, 1.04], [0.023, 1], [0.069, 0.86]].forEach(([z, q], i) => chain(s * 0.018, -0.535, z, 0.036, [0.16 + i * 0.05, 0.75 + i * 0.06, 1.5 + i * 0.06], [0.078 * q, 0.062 * q, 0.05 * q]));
  chain(-s * 0.03, -0.42, -0.108, 0.04, [0.3, 0.75], [0.075, 0.062]);
  for (const [list, material] of [[bones, finger], [joints, knuckle], [tips, tip]]) put(list, material);
};

// ---------- Mark 44 ----------
const HIPS44 = surface([[-0.21, 0.08, 0.1, 0.11], [-0.14, 0.17, 0.155, 0.165], [-0.05, 0.225, 0.175, 0.185], [0.04, 0.235, 0.18, 0.18], [0.13, 0.215, 0.165, 0.165]], { square: 2.5 });
const BODY44 = surface([
  [-0.08, 0.2, 0.155, 0.155], [0.03, 0.215, 0.17, 0.165], [0.13, 0.232, 0.19, 0.18], [0.23, 0.262, 0.215, 0.205], [0.32, 0.318, 0.24, 0.23],
  [0.42, 0.36, 0.262, 0.255], [0.52, 0.362, 0.258, 0.265], [0.61, 0.335, 0.225, 0.25], [0.67, 0.27, 0.175, 0.215], [0.7, 0.2, 0.14, 0.17],
], { square: 2.7 });
const CAP44 = surface([[-0.24, 0.17, 0.2, 0.2], [-0.12, 0.19, 0.215, 0.215], [0, 0.19, 0.215, 0.215], [0.1, 0.178, 0.198, 0.198], [0.2, 0.166, 0.178, 0.178], [0.3, 0.14, 0.145, 0.145]], { square: 2.1 });
const ARM44 = surface([[0.06, 0.09, 0.09, 0.09], [0, 0.135, 0.14, 0.14], [-0.1, 0.138, 0.146, 0.146], [-0.2, 0.128, 0.138, 0.136], [-0.3, 0.112, 0.12, 0.12], [-0.38, 0.09, 0.1, 0.1]]);
const FORE44 = surface([[0.06, 0.09, 0.1, 0.1], [0, 0.128, 0.14, 0.138], [-0.07, 0.148, 0.16, 0.156], [-0.16, 0.15, 0.162, 0.158], [-0.25, 0.132, 0.144, 0.14], [-0.33, 0.1, 0.112, 0.11]], { square: 2.6 });
const SHIELD44 = surface([[0.16, 0.18, 0.18, 0.18], [0, 0.205, 0.21, 0.21], [-0.2, 0.21, 0.215, 0.215], [-0.4, 0.17, 0.175, 0.175]], { square: 2.1 });
const LEG44 = surface([[0.08, 0.11, 0.12, 0.13], [0, 0.165, 0.17, 0.175], [-0.1, 0.182, 0.19, 0.19], [-0.2, 0.178, 0.186, 0.182], [-0.29, 0.164, 0.17, 0.165], [-0.36, 0.13, 0.135, 0.135], [-0.47, 0.115, 0.12, 0.12]], { square: 2.5 });
const SHIN44 = surface([[0.12, 0.135, 0.155, 0.13], [0.04, 0.17, 0.19, 0.165], [-0.06, 0.178, 0.19, 0.18], [-0.16, 0.172, 0.18, 0.186], [-0.26, 0.17, 0.176, 0.18], [-0.36, 0.182, 0.19, 0.186], [-0.44, 0.194, 0.206, 0.196], [-0.49, 0.18, 0.19, 0.18]], { square: 2.5 });
const FOOT44 = surface([[-0.1, 0.142, 0.31, 0.2], [-0.07, 0.146, 0.31, 0.205], [-0.03, 0.14, 0.255, 0.195], [0.02, 0.13, 0.185, 0.17], [0.08, 0.125, 0.14, 0.14]], { square: 2.8 });

// ---------- Mark 48: schlanker, breite Schultern, schmale Taille ----------
const HIPS48 = surface([[-0.21, 0.08, 0.095, 0.105], [-0.14, 0.16, 0.145, 0.155], [-0.05, 0.208, 0.165, 0.175], [0.04, 0.215, 0.168, 0.168], [0.13, 0.194, 0.15, 0.15]], { square: 2.4 });
const BODY48 = surface([
  [-0.08, 0.182, 0.142, 0.142], [0.03, 0.188, 0.15, 0.146], [0.13, 0.2, 0.162, 0.156], [0.23, 0.24, 0.19, 0.186], [0.32, 0.302, 0.23, 0.22],
  [0.42, 0.35, 0.254, 0.246], [0.52, 0.356, 0.244, 0.25], [0.6, 0.32, 0.2, 0.226], [0.66, 0.235, 0.15, 0.185], [0.69, 0.17, 0.12, 0.15],
], { square: 2.5 });
const CAP48 = surface([[-0.26, 0.15, 0.165, 0.165], [-0.16, 0.176, 0.192, 0.192], [-0.05, 0.186, 0.202, 0.202], [0.05, 0.172, 0.186, 0.186], [0.11, 0.14, 0.152, 0.152], [0.155, 0.1, 0.108, 0.108], [0.18, 0.06, 0.065, 0.065], [0.193, 0.02, 0.022, 0.022], [0.196, 0.004, 0.004, 0.004]], { square: 2.15 });
const ARM48 = surface([[0.06, 0.08, 0.08, 0.08], [0, 0.122, 0.128, 0.128], [-0.1, 0.126, 0.134, 0.134], [-0.2, 0.118, 0.126, 0.124], [-0.3, 0.104, 0.112, 0.11], [-0.38, 0.086, 0.094, 0.094]]);
const FORE48 = surface([[0.08, 0.085, 0.1, 0.095], [0.01, 0.126, 0.138, 0.134], [-0.07, 0.146, 0.156, 0.152], [-0.16, 0.144, 0.154, 0.15], [-0.25, 0.122, 0.134, 0.13], [-0.33, 0.096, 0.106, 0.104]], { square: 2.3 });
const LEG48 = surface([[0.08, 0.1, 0.11, 0.12], [0, 0.15, 0.158, 0.162], [-0.1, 0.165, 0.176, 0.174], [-0.2, 0.16, 0.17, 0.166], [-0.3, 0.142, 0.15, 0.146], [-0.4, 0.12, 0.128, 0.124], [-0.48, 0.108, 0.112, 0.11]], { square: 2.3 });
const SHIN48 = surface([[0.12, 0.122, 0.145, 0.12], [0.04, 0.148, 0.168, 0.148], [-0.06, 0.154, 0.166, 0.166], [-0.16, 0.15, 0.156, 0.174], [-0.26, 0.142, 0.15, 0.162], [-0.36, 0.148, 0.158, 0.156], [-0.44, 0.158, 0.172, 0.162], [-0.49, 0.146, 0.158, 0.148]], { square: 2.35 });
const FOOT48 = surface([[-0.1, 0.126, 0.27, 0.185], [-0.07, 0.13, 0.27, 0.19], [-0.03, 0.125, 0.225, 0.18], [0.02, 0.118, 0.17, 0.156], [0.08, 0.112, 0.128, 0.128]], { square: 2.6 });

const PARTS = {
  // Der Klotz: Helm versinkt zwischen den Schultern, runder Bauch, offene Technik an Taille und Knien, Goldschilde an den Unterarmen
  mark44: {
    hips(k) {
      const { body, petrol, bone, steel, ink } = k;
      k.cover(HIPS44, petrol, body, -0.19, 0.12, 0.004);
      // Gürtel mit breiter Schließe
      k.cover(HIPS44, k.umber, body, 0.05, 0.12, 0.014);
      k.armorOn(HIPS44, bone, body, 0, 0.075, [[-0.12, 0.046], [0.12, 0.046], [0.1, -0.012], [0.064, -0.04], [-0.064, -0.04], [-0.1, -0.012]], { ...SLAB, lift: 0.018 });
      k.armorOn(HIPS44, k.brass, body, 0, 0.075, [[-0.08, 0.03], [0.08, 0.03], [0.062, -0.006], [0.044, -0.024], [-0.044, -0.024], [-0.062, -0.006]], { ...LAYER, lift: 0.046, thick: 0.004 });
      k.pair(HIPS44, bone, body, 0, 0.09, [[0.13, 0.026], [0.34, 0.03], [0.34, 0.0], [0.13, -0.012]], { ...SLAB, lift: 0.018, thick: 0.01 });
      // Schritt: Mittelkeil mit Lüftung, daneben Keilplatten
      k.armorOn(HIPS44, petrol, body, 0, -0.07, [[-0.086, 0.094], [0.086, 0.094], [0.1, 0.03], [0.05, -0.1], [-0.05, -0.1], [-0.1, 0.03]], { ...SLAB, thick: 0.026 });
      k.armorOn(HIPS44, steel, body, 0, -0.012, rect(0, 0, 0.04, 0.02), { ...LAYER, lift: 0.036, thick: 0.006 });
      for (let i = -2; i < 3; i++) k.armorOn(HIPS44, ink, body, 0, -0.012, rect(i * 0.014, 0, 0.0035, 0.013, 0.001), { lift: 0.05, thick: 0.001, bevel: 0.0008 });
      k.pair(HIPS44, ink, body, 0, -0.07, [[0.012, -0.03], [0.05, 0.01], [0.056, 0.004], [0.016, -0.038]], { ...THIN, lift: 0.0435, thick: 0.001, bevel: 0.0008 });
      k.pair(HIPS44, petrol, body, 1.25, 0.0, [[-0.1, 0.04], [0.11, 0.05], [0.12, -0.03], [0.02, -0.08], [-0.1, -0.04]], SLAB);
      k.pair(HIPS44, petrol, body, BACK, -0.02, [[0.012, 0.07], [0.19, 0.07], [0.2, -0.02], [0.1, -0.1], [0.012, -0.12]], SLAB);
    },
    torso(k) {
      const { waist, petrol, bone, steel, silver, ink } = k;
      // Offene Technik an der Taille
      k.cover(BODY44, k.seam, waist, -0.07, 0.36, -0.006);
      for (const e of [-1, 1]) {
        k.guts(BODY44, waist, e * 0.95, 0.15, 0.11, 0.15, 60, 440 + e, steel, 0.0);
        k.guts(BODY44, waist, e * 0.95, 0.15, 0.11, 0.15, 26, 450 + e, bone, 0.003);
        for (const [x, y, l] of [[0.0, 0.2, 0.13], [0.03, 0.17, 0.15], [0.06, 0.14, 0.15]]) k.solid(() => k.tube(0.012, 0.012, l, 10), k.chrome, e * (0.2 + x * 0.6), y, -0.17 + x * 1.2, waist, 0, 0, e * -0.35);
        for (const [i, y] of [0.21, 0.16, 0.11, 0.06].entries()) k.armorOn(BODY44, i % 2 ? steel : bone, waist, e * 0.66, y, k.mirror([[-0.03, 0.014], [0.034, 0.024], [0.044, 0.0], [0.03, -0.018], [-0.026, -0.018]], e), { ...SLAB, thick: 0.014, bevel: 0.006 });
      }
      // Runder Bauch: große gewölbte Mittelplatte in einem Kranz aus Segmenten
      k.solid(() => k.sphere(1, 1, 1).rotateX(-Math.PI / 2).scale(0.168, 0.15, 0.09), petrol, 0, 0.125, -0.155, waist);
      k.armorOn(BODY44, petrol, waist, 0, 0.125, [[-0.05, 0.118], [0.05, 0.118], [0.104, 0.07], [0.12, 0.0], [0.1, -0.07], [0.05, -0.112], [-0.05, -0.112], [-0.1, -0.07], [-0.12, 0.0], [-0.104, 0.07]], { lift: 0.05, thick: 0.014, bevel: 0.01, tier: 0 });
      k.crease(BODY44, waist, 0, 0.125, [[-0.1, 0.05], [-0.05, 0.074], [0.05, 0.074], [0.1, 0.05]], 0.0745, 0.0022);
      k.crease(BODY44, waist, 0, 0.125, [[-0.1, -0.04], [-0.05, -0.062], [0.05, -0.062], [0.1, -0.04]], 0.0745, 0.0022);
      for (const x of [-0.05, 0.05]) for (const e of [-1, 1]) k.crease(BODY44, waist, 0, 0.125, [[x, e * 0.068], [x * 1.1, e * 0.106]], 0.0745, 0.0018);
      k.pair(BODY44, petrol, waist, 0, 0.125, [[0.06, 0.142], [0.13, 0.118], [0.172, 0.05], [0.176, -0.04], [0.14, -0.112], [0.07, -0.138], [0.062, -0.122], [0.116, -0.08], [0.136, 0.0], [0.118, 0.08], [0.058, 0.128]], { ...SLAB, lift: 0.02, thick: 0.022 });
      studs(k, BODY44, waist, 0, 0.125, [[0.154, 0.05], [0.158, -0.03], [-0.154, 0.05], [-0.158, -0.03]], ink, 0.052, 0.005);

      // Brustfass aus einem Stück, unten in der Mitte für den Reaktor ausgeschnitten
      k.cover(BODY44, petrol, waist, 0.33, 0.69, 0.006);
      k.pair(BODY44, petrol, waist, 0, 0.46, [[0.0, 0.17], [0.1, 0.19], [0.24, 0.19], [0.36, 0.13], [0.4, 0.03], [0.37, -0.09], [0.27, -0.165], [0.17, -0.185], [0.1, -0.125], [0.075, -0.06], [0.0, -0.05]], { lift: 0.008, thick: 0.028, bevel: 0.014, tier: 0 });
      k.crease(BODY44, waist, 0, 0.46, [[0, 0.165], [0, -0.05]], 0.0505, 0.002);
      k.creases(BODY44, waist, 0, 0.46, [[0.1, 0.18], [0.115, 0.06], [0.075, -0.05]], 0.0505, 0.002);
      k.creases(BODY44, waist, 0, 0.46, [[0.115, 0.0], [0.24, -0.02], [0.36, -0.08]], 0.0505, 0.002);
      k.creases(BODY44, waist, 0, 0.46, [[0.27, 0.17], [0.285, 0.05], [0.39, 0.03]], 0.0505, 0.002);
      for (const e of [-1, 1]) for (const x of [0.17, 0.218]) clip(k, BODY44, waist, 0, 0.5, e * x, 0.025, 0.016, 0.042, 0.048);
      // Goldkragen läuft zur Mitte und endet in einer Schließe
      k.pair(BODY44, bone, waist, 0, 0.6, k.strip([[0.19, 0.062], [0.12, 0.03], [0.05, -0.006], [0.012, -0.05]], 0.0075), { lift: 0.046, thick: 0.01, bevel: 0.004, tier: 0 });
      k.armorOn(BODY44, bone, waist, 0, 0.535, [[-0.024, 0.026], [0.024, 0.026], [0.03, 0.0], [0.016, -0.04], [-0.016, -0.04], [-0.03, 0.0]], { lift: 0.046, thick: 0.014, bevel: 0.006, tier: 0 });
      k.armorOn(BODY44, ink, waist, 0, 0.53, rect(0, 0, 0.007, 0.02, 0.003), { lift: 0.071, thick: 0.001, bevel: 0.0008 });
      // Reaktor: rundes Licht in grauem Trapez
      k.armorOn(BODY44, steel, waist, 0, 0.34, [[-0.05, 0.078], [0.05, 0.078], [0.084, 0.03], [0.07, -0.03], [0.034, -0.07], [-0.034, -0.07], [-0.07, -0.03], [-0.084, 0.03]], { lift: 0.012, thick: 0.03, bevel: 0.01, tier: 0 });
      k.armorOn(BODY44, silver, waist, 0, 0.34, [[-0.04, 0.02], [-0.03, -0.02], [-0.022, -0.056], [0.022, -0.056], [0.03, -0.02], [0.04, 0.02]], { lift: 0.05, thick: 0.004, bevel: 0.003, tier: 0 });
      for (const [r, material, lift] of [[0.052, k.seam, 0.06], [0.044, ink, 0.07], [0.038, k.glow, 0.078]]) k.armorOn(BODY44, material, waist, 0, 0.36, k.oval(0, 0, r, r, 28), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
      // Goldene Haken an den Flanken
      for (const e of [-1, 1]) {
        k.armorOn(BODY44, bone, waist, e * 0.98, 0.31, k.mirror(k.strip([[0.03, 0.12], [-0.004, 0.09], [-0.012, 0.0], [0.014, -0.09]], 0.012), e), { lift: 0.044, thick: 0.014, bevel: 0.005, tier: 0 });
        k.armorOn(BODY44, petrol, waist, e * 1.3, 0.22, k.mirror([[-0.06, 0.09], [0.12, 0.09], [0.11, -0.05], [0.03, -0.12], [-0.04, -0.06]], e), SLAB);
        k.armorOn(BODY44, petrol, waist, e * 1.75, 0.06, rect(0, 0, 0.1, 0.07, 0.02), SLAB);
        // Hoher Kragen seitlich des Helms, darauf die Goldklammern
        k.solid(() => k.plate(k.mirror([[-0.085, -0.07], [0.1, -0.08], [0.1, 0.0], [0.06, 0.05], [-0.06, 0.07], [-0.085, 0.04]], e), 0.27, 0.018), petrol, e * 0.262, 0.7, 0.0, waist, 0, 0, e * -0.1);
        k.solid(() => k.plate(k.mirror([[-0.022, -0.05], [0.022, -0.05], [0.02, 0.028], [-0.02, 0.034]], e), 0.3, 0.007), bone, e * 0.252, 0.735, 0.01, waist, 0, 0, e * -0.1);
        k.solid(() => k.box(0.012, 0.012, 0.316), ink, e * 0.253, 0.762, 0.01, waist, 0, 0, e * -0.1);
      }
      k.solid(() => k.plate([[-0.17, -0.08], [0.17, -0.08], [0.16, 0.05], [0.1, 0.1], [-0.1, 0.1], [-0.16, 0.05]], 0.05, 0.016), petrol, 0, 0.69, 0.165, waist, 0.18);
      // Rücken: Tornister mit zwei Schubtöpfen
      k.pair(BODY44, petrol, waist, BACK, 0.46, [[0.014, 0.16], [0.2, 0.17], [0.33, 0.1], [0.34, -0.06], [0.2, -0.17], [0.014, -0.2]], { ...SLAB, thick: 0.026, bevel: 0.012 });
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(k.mirror([[-0.09, -0.15], [0.07, -0.13], [0.09, 0.08], [0.05, 0.13], [-0.09, 0.13]], e), 0.07, 0.016), petrol, e * 0.13, 0.47, 0.3, waist);
        lamp(k, waist, e * 0.13, 0.42, 0.355, -0.044, { rim: k.bone });
        for (let i = 0; i < 3; i++) k.solid(() => k.box(0.1, 0.01, 0.012), ink, e * 0.13, 0.53 + i * 0.022, 0.352, waist);
      }
      for (let i = 0; i < 4; i++) k.armorOn(BODY44, i % 2 ? steel : petrol, waist, BACK, 0.2 - i * 0.07, [[-0.09, 0.03], [0.09, 0.03], [0.074, -0.034], [-0.074, -0.034]], SLAB);
    },
    arm(k) {
      const { s, crown, shoulder, petrol, bone, steel, ink } = k;
      // Gelenk und Halterung zwischen Brust und Schulterschale
      k.solid(() => k.ball(0.135), k.seam, 0, 0, 0, shoulder);
      k.solid(() => k.tube(0.05, 0.05, 0.16, 16).rotateX(Math.PI / 2), steel, s * -0.06, 0.05, -0.08, shoulder);
      k.solid(() => k.box(0.12, 0.05, 0.16), bone, s * -0.02, 0.135, -0.01, shoulder, 0, 0, s * -0.15);
      // Schulterschale: spitzer Schild, Goldkante unten
      k.solid(() => k.sphere(0.15, 0.16, 0.17), petrol, 0, 0.0, 0, crown);
      const shield = [[-0.29, -0.05], [-0.26, 0.05], [-0.17, 0.14], [-0.07, 0.24], [0, 0.29], [0.07, 0.24], [0.17, 0.14], [0.26, 0.05], [0.29, -0.05], [0.15, -0.125], [0, -0.155], [-0.15, -0.125]];
      const out = s * 1.4;
      k.armorOn(CAP44, k.umber, crown, out, 0, shield, { lift: -0.018, thick: 0.014, bevel: 0.006, tier: 0 });
      k.armorOn(CAP44, petrol, crown, out, 0, shield, { lift: 0.0, thick: 0.026, bevel: 0.014, tier: 0 });
      k.armorOn(CAP44, petrol, crown, out, 0, [[-0.15, 0.07], [-0.07, 0.17], [0, 0.22], [0.07, 0.17], [0.15, 0.07], [0.12, -0.06], [0, -0.09], [-0.12, -0.06]], { lift: 0.034, thick: 0.01, bevel: 0.008, tier: 0 });
      k.armorOn(CAP44, bone, crown, out, 0, k.strip([[-0.3, -0.062], [-0.155, -0.14], [0, -0.172], [0.155, -0.14], [0.3, -0.062]], 0.015), { lift: 0.0, thick: 0.034, bevel: 0.008, tier: 0 });
      k.crease(CAP44, crown, out, 0, [[-0.27, 0.0], [-0.16, 0.02]], 0.0405, 0.002);
      k.crease(CAP44, crown, out, 0, [[0.27, 0.0], [0.16, 0.02]], 0.0405, 0.002);
      k.crease(CAP44, crown, out, 0, [[-0.11, 0.05], [0, 0.0], [0.11, 0.05]], 0.0605, 0.002);
      k.crease(CAP44, crown, out, 0, [[0, 0.0], [0, -0.08]], 0.0605, 0.002);
      studs(k, CAP44, crown, out, 0, [[-0.22, -0.04], [-0.2, 0.06], [-0.12, 0.16], [0.12, 0.16], [0.2, 0.06], [0.22, -0.04]], ink, 0.041, 0.007);
      // Oberarm: rote Schalen, dunkle Mechanik, Goldbänder
      const face = ARM44;
      k.cover(face, k.umber, shoulder, -0.37, 0.02, 0);
      k.cover(face, petrol, shoulder, -0.2, -0.02, 0.012);
      k.cover(face, bone, shoulder, -0.155, -0.12, 0.024);
      k.armorOn(face, petrol, shoulder, s * 0.6, -0.235, k.mirror([[-0.1, 0.05], [0.1, 0.05], [0.12, -0.02], [0.05, -0.07], [-0.08, -0.06]], s), { ...SLAB, thick: 0.024 });
      k.armorOn(face, petrol, shoulder, s * 2.3, -0.24, rect(0, 0, 0.09, 0.06, 0.02), SLAB);
      for (const x of [-0.05, 0.03]) k.armorOn(face, bone, shoulder, s * 0.6, -0.138, rect(s * x, 0, 0.022, 0.024, 0.005), { lift: 0.036, thick: 0.008, bevel: 0.004, tier: 0 });
      k.guts(face, shoulder, -s * 0.5, -0.27, 0.09, 0.07, 30, 460 + s, steel, 0.004);
      k.solid(() => k.tube(0.07, 0.07, 0.25, 20).rotateZ(Math.PI / 2), steel, 0, -0.36, 0, shoulder);
      k.solid(() => k.tube(0.045, 0.045, 0.27, 20).rotateZ(Math.PI / 2), ink, 0, -0.36, 0, shoulder);
    },
    forearm(k) {
      const { s, elbow, petrol, bone, steel, silver, ink } = k;
      const face = FORE44;
      k.cover(face, petrol, elbow, -0.31, 0.03, 0.004);
      k.armorOn(face, petrol, elbow, s * 0.2, -0.13, k.mirror([[-0.1, 0.12], [0.08, 0.14], [0.13, 0.08], [0.12, -0.09], [0.06, -0.14], [-0.08, -0.13], [-0.12, -0.04]], s), { ...SLAB, thick: 0.03, bevel: 0.013 });
      k.crease(face, elbow, s * 0.2, -0.13, k.mirror([[-0.1, 0.05], [0.0, 0.03], [0.02, -0.13]], s), 0.0505, 0.002);
      k.crease(face, elbow, s * 0.2, -0.13, k.mirror([[0.0, 0.03], [0.12, 0.05]], s), 0.0505, 0.002);
      k.armorOn(face, petrol, elbow, s * 2.7, -0.13, rect(0, 0, 0.11, 0.13, 0.03), SLAB);
      k.armorOn(face, petrol, elbow, -s * 1.1, -0.14, rect(0, 0, 0.09, 0.12, 0.03), SLAB);
      k.guts(face, elbow, -s * 0.45, -0.24, 0.06, 0.05, 26, 470 + s, steel, 0.01);
      for (const [a, b, material, lift] of [[-0.3, -0.265, bone, 0.02], [-0.325, -0.305, steel, 0.012], [-0.345, -0.328, bone, 0.014]]) k.cover(face, material, elbow, a, b, lift);
      // Goldschild steht außen auf Streben ab und reicht über Ellbogen und Handgelenk hinaus
      for (const y of [0.0, -0.24]) for (const z of [-0.07, 0.07]) k.solid(() => k.box(0.1, 0.035, 0.03), steel, s * 0.175, y, z, elbow);
      const board = [[-0.075, 0.13], [0.03, 0.15], [0.1, 0.1], [0.13, 0.0], [0.13, -0.26], [0.07, -0.38], [-0.05, -0.38], [-0.12, -0.28], [-0.13, 0.02]];
      k.armorOn(SHIELD44, k.umber, elbow, s * 1.5, 0, k.mirror(board, s), { lift: -0.012, thick: 0.014, bevel: 0.006, tier: 0 });
      k.armorOn(SHIELD44, bone, elbow, s * 1.5, 0, k.mirror(board, s), { lift: 0.006, thick: 0.018, bevel: 0.011, tier: 0 });
      k.armorOn(SHIELD44, bone, elbow, s * 1.5, 0, k.mirror([[-0.05, 0.08], [0.03, 0.09], [0.07, 0.03], [0.06, -0.1], [-0.05, -0.12], [-0.08, -0.02]], s), { lift: 0.034, thick: 0.008, bevel: 0.006, tier: 0 });
      for (const line of [[[-0.12, -0.15], [0.0, -0.17], [0.12, -0.15]], [[0.0, -0.17], [0.01, -0.37]], [[-0.1, -0.28], [0.0, -0.3]]]) k.crease(SHIELD44, elbow, s * 1.5, 0, k.mirror(line, s), 0.0355, 0.0022);
      for (const y of [-0.21, -0.25]) k.armorOn(SHIELD44, ink, elbow, s * 1.5, 0, k.mirror(rect(0.06, y, 0.024, 0.008, 0.003), s), { lift: 0.0355, thick: 0.001, bevel: 0.0008 });
      for (const [x, y] of [[-0.09, 0.08], [0.09, 0.06], [0.1, -0.24], [-0.09, -0.32]]) k.armorOn(SHIELD44, steel, elbow, s * 1.5, 0, k.oval(s * x, y, 0.009, 0.009, 8), { lift: 0.034, thick: 0.004, bevel: 0.003, tier: 0 });
      k.solid(() => k.box(0.02, 0.44, 0.03), silver, s * 0.196, -0.12, -0.115, elbow);
      fist(k, { palm: petrol, finger: petrol, knuckle: k.seam });
    },
    thigh(k) {
      const { s, hip, petrol, bone, steel, silver, ink } = k;
      const face = LEG44;
      k.cover(face, petrol, hip, -0.27, 0.03, 0.004);
      k.armorOn(face, petrol, hip, s * 0.1, -0.13, k.mirror([[-0.13, 0.11], [0.07, 0.14], [0.13, 0.1], [0.14, -0.1], [0.08, -0.155], [-0.1, -0.155], [-0.14, -0.08]], s), { ...SLAB, thick: 0.03, bevel: 0.013 });
      k.crease(face, hip, s * 0.1, -0.13, k.mirror([[-0.13, 0.04], [0.0, 0.03], [0.02, -0.15]], s), 0.0505, 0.002);
      k.crease(face, hip, s * 0.1, -0.13, k.mirror([[0.0, 0.03], [0.05, 0.13]], s), 0.0505, 0.002);
      k.armorOn(face, petrol, hip, s * 2.7, -0.12, rect(0, 0, 0.12, 0.13, 0.03), SLAB);
      // Außen graue Schiene mit Goldriegeln
      k.armorOn(face, steel, hip, s * 1.25, -0.14, k.mirror([[-0.055, 0.14], [0.05, 0.16], [0.07, 0.1], [0.07, -0.13], [0.03, -0.17], [-0.05, -0.14]], s), { ...SLAB, thick: 0.026 });
      for (const x of [-0.03, 0.0]) k.crease(face, hip, s * 1.25, -0.14, k.mirror([[x, 0.12], [x, -0.12]], s), 0.0425, 0.004);
      k.armorOn(face, bone, hip, s * 1.25, -0.14, k.mirror([[0.02, 0.13], [0.056, 0.12], [0.056, -0.12], [0.02, -0.13]], s), { ...LAYER, lift: 0.036 });
      for (const y of [-0.08, -0.17]) k.armorOn(face, bone, hip, s * 0.72, y, k.mirror(rect(0.0, 0, 0.034, 0.012, 0.005), s), { lift: 0.046, thick: 0.01, bevel: 0.004, tier: 0 });
      // Über dem Knie offen: Kolben im Goldrahmen
      k.cover(face, k.seam, hip, -0.46, -0.26, 0.002);
      k.guts(face, hip, s * 0.1, -0.36, 0.11, 0.07, 40, 480 + s, steel, 0.008);
      k.cover(face, steel, hip, -0.295, -0.27, 0.012);
      for (const x of [-0.066, -0.022, 0.022, 0.066]) piston(k, hip, x, -0.355, -0.15 + Math.abs(x) * 0.25, 0.15, 0.016, Math.abs(x) > 0.03 ? bone : k.seam);
      k.solid(() => k.box(0.2, 0.03, 0.05), bone, 0, -0.3, -0.155, hip);
      k.solid(() => k.box(0.17, 0.024, 0.05), bone, 0, -0.405, -0.14, hip);
      for (const e of [-1, 1]) {
        k.solid(() => k.box(0.03, 0.13, 0.06), bone, e * 0.105, -0.355, -0.115, hip);
        k.solid(() => k.tube(0.085, 0.085, 0.04, 24).rotateZ(Math.PI / 2), steel, e * 0.115, -0.46, 0, hip);
        k.solid(() => k.tube(0.05, 0.05, 0.056, 24).rotateZ(Math.PI / 2), silver, e * 0.115, -0.46, 0, hip);
      }
      k.solid(() => k.box(0.03, 0.012, 0.056), ink, 0, -0.3, -0.157, hip);
    },
    shin(k) {
      const { s, knee, petrol, bone, steel, silver, ink } = k;
      const face = SHIN44;
      k.cover(face, petrol, knee, -0.47, 0.02, 0.004);
      // Kniehaube mit dem großen Licht
      k.armorOn(face, petrol, knee, 0, 0.03, [[-0.13, 0.03], [-0.1, 0.075], [-0.05, 0.105], [0.05, 0.105], [0.1, 0.075], [0.13, 0.03], [0.14, -0.05], [0.09, -0.1], [-0.09, -0.1], [-0.14, -0.05]], { lift: 0.014, thick: 0.034, bevel: 0.014, tier: 0 });
      lamp(k, knee, 0, 0.03, -0.246, 0.062, { rim: silver, rim2: k.seam, deep: 0.05 });
      // Dreieckige Lüftung darunter
      k.armorOn(face, silver, knee, 0, -0.115, [[-0.09, 0.034], [0.09, 0.034], [0.07, -0.01], [0.022, -0.062], [-0.022, -0.062], [-0.07, -0.01]], { ...SLAB, thick: 0.024, bevel: 0.008 });
      k.armorOn(face, bone, knee, 0, -0.115, [[-0.066, 0.02], [0.066, 0.02], [0.05, -0.012], [0.014, -0.046], [-0.014, -0.046], [-0.05, -0.012]], { lift: 0.034, thick: 0.007, bevel: 0.004, tier: 0 });
      for (let i = -2; i < 3; i++) k.armorOn(face, ink, knee, 0, -0.104, rect(i * 0.02, 0, 0.006, 0.006, 0.002), { lift: 0.0475, thick: 0.001, bevel: 0.0008 });
      for (const y of [-0.135, -0.146]) k.crease(face, knee, 0, y, [[-0.022, 0], [0.022, 0]], 0.0475, 0.0022);
      // Glockenform: Seitenschalen und breiter Rock über dem Fuß
      for (const e of [-1, 1]) {
        k.armorOn(face, petrol, knee, e * 1.0, -0.18, k.mirror([[-0.07, 0.12], [0.1, 0.17], [0.15, 0.1], [0.15, -0.1], [0.06, -0.15], [-0.06, -0.13], [-0.1, -0.03]], e), { ...SLAB, thick: 0.028, bevel: 0.013 });
        k.crease(face, knee, e * 1.0, -0.18, k.mirror([[-0.09, 0.02], [0.03, 0.0], [0.05, -0.14]], e), 0.0485, 0.002);
        k.crease(face, knee, e * 1.0, -0.18, k.mirror([[0.03, 0.0], [0.14, 0.03]], e), 0.0485, 0.002);
        k.solid(() => k.tube(0.075, 0.075, 0.05, 24).rotateZ(Math.PI / 2), petrol, e * 0.175, 0.0, 0, knee);
        k.solid(() => k.tube(0.045, 0.045, 0.062, 24).rotateZ(Math.PI / 2), steel, e * 0.175, 0.0, 0, knee);
        // Kleine Lichter am unteren Schienbein
        lamp(k, knee, e * 0.128, -0.27, -0.16, 0.024, { rim: silver, deep: 0.05 });
      }
      k.armorOn(face, petrol, knee, 0, -0.4, [[-0.12, 0.06], [-0.06, 0.09], [0.06, 0.09], [0.12, 0.06], [0.16, -0.05], [-0.16, -0.05]], { ...SLAB, thick: 0.026, bevel: 0.012 });
      k.armorOn(face, bone, knee, 0, -0.3, [[-0.024, 0.03], [0.024, 0.03], [0.018, -0.03], [-0.018, -0.03]], { ...SLAB, thick: 0.02 });
      k.armorOn(face, ink, knee, 0, -0.3, rect(0, 0, 0.007, 0.018, 0.003), { lift: 0.0355, thick: 0.001, bevel: 0.0008 });
      for (const x of [-0.05, 0.05]) clip(k, face, knee, 0, -0.41, x, 0, 0.026, 0.014, 0.034);
      // Wade: Schubklappen
      k.armorOn(face, petrol, knee, BACK, -0.2, [[-0.09, 0.16], [0.09, 0.16], [0.11, -0.05], [0.08, -0.16], [-0.08, -0.16], [-0.11, -0.05]], { ...SLAB, thick: 0.03 });
      for (let i = 0; i < 4; i++) k.armorOn(face, i % 2 ? steel : ink, knee, BACK, -0.12 - i * 0.045, rect(0, 0, 0.06, 0.013, 0.004), { ...LAYER, lift: 0.042, thick: 0.005 });
      k.solid(() => k.plate([[0, 0.06], [0.1, 0.05], [0.14, -0.05], [0.12, -0.13], [0, -0.1]], 0.03, 0.01).rotateY(-Math.PI / 2), petrol, s * 0.19, -0.37, 0.08, knee);
    },
    boot(k) {
      const { s, ankle, petrol, bone, steel, silver, ink } = k;
      const face = FOOT44;
      k.cover(face, petrol, ankle, -0.075, 0.07, 0.004);
      k.cover(face, steel, ankle, -0.1, -0.078, 0.008);
      k.armorOn(face, petrol, ankle, 0, 0.005, [[-0.1, 0.05], [0.1, 0.05], [0.13, -0.01], [0.08, -0.05], [-0.08, -0.05], [-0.13, -0.01]], { ...SLAB, thick: 0.024 });
      k.crease(face, ankle, 0, 0.005, [[-0.1, 0.01], [0, -0.012], [0.1, 0.01]], 0.0425, 0.002);
      // Zehen: graue Krallen mit Dreiecken vor roten Kappen
      for (const x of [-0.098, -0.034, 0.034, 0.098]) {
        const z = -0.29 + Math.abs(x) * 0.45;
        k.solid(() => k.plate([[-0.028, -0.032], [0.028, -0.032], [0.026, 0.018], [0.018, 0.03], [-0.018, 0.03], [-0.026, 0.018]], 0.07, 0.006), silver, x, -0.064, z, ankle);
        k.solid(() => k.plate([[-0.014, 0.012], [0.014, 0.012], [0.0, -0.016]], 0.004, 0.001), ink, x, -0.062, z - 0.043, ankle);
        k.solid(() => k.box(0.056, 0.022, 0.08), petrol, x, -0.024, z + 0.02, ankle, 0.22);
      }
      for (const e of [-1, 1]) {
        k.armorOn(face, petrol, ankle, e * 1.35, -0.03, k.mirror([[-0.12, -0.02], [-0.05, 0.05], [0.09, 0.05], [0.12, -0.034], [-0.12, -0.036]], e), SLAB);
        k.armorOn(face, steel, ankle, e * 0.95, -0.05, rect(0, 0, 0.03, 0.02), { ...LAYER, lift: 0.026 });
      }
      // Goldscheibe am Knöchel, Fersensporn
      for (const [r, w, material] of [[0.072, 0.05, bone], [0.054, 0.058, k.brass], [0.026, 0.066, ink]]) k.solid(() => k.tube(r, r, w, 26).rotateZ(Math.PI / 2), material, s * 0.15, 0.03, 0.07, ankle);
      k.solid(() => k.box(0.14, 0.09, 0.07), petrol, 0, -0.05, 0.225, ankle);
      k.solid(() => k.box(0.09, 0.05, 0.05), silver, 0, -0.07, 0.27, ankle);
    },
  },

  // Der Neuere: hellrot mit silbernen Bändern im V, offener Hals, Goldwinkel am Bauch, ein goldener Unterarm mit grauer Klaue
  mark48: {
    hips(k) {
      const { body, petrol, bone, silver, steel } = k;
      const face = HIPS48;
      k.cover(face, petrol, body, -0.19, 0.12, 0.004);
      k.pair(face, bone, body, 0, 0.07, [[0.0, 0.018], [0.07, 0.026], [0.13, 0.05], [0.31, 0.056], [0.33, 0.0], [0.24, -0.034], [0.13, -0.02], [0.06, -0.026], [0.0, -0.032]], { ...SLAB, lift: 0.01, thick: 0.022 });
      k.creases(face, body, 0, 0.07, [[0.14, 0.03], [0.2, 0.02], [0.31, 0.03]], 0.0475, 0.002);
      k.armorOn(face, petrol, body, 0, -0.07, [[-0.1, 0.1], [0.1, 0.1], [0.11, 0.03], [0.05, -0.1], [-0.05, -0.1], [-0.11, 0.03]], { ...SLAB, thick: 0.022 });
      k.creases(face, body, 0, -0.07, [[0.09, 0.05], [0.04, 0.0], [0.03, -0.09]], 0.0405, 0.002);
      k.armorOn(face, petrol, body, 0, -0.03, [[-0.03, 0.05], [0.03, 0.05], [0.02, -0.06], [-0.02, -0.06]], { ...LAYER, lift: 0.036, thick: 0.006 });
      k.pair(face, silver, body, 0.95, -0.02, [[-0.03, 0.04], [0.05, 0.05], [0.08, 0.0], [0.03, -0.05], [-0.01, -0.03]], SLAB);
      k.pair(face, steel, body, 1.55, 0.0, [[-0.05, 0.05], [0.06, 0.05], [0.06, -0.06], [-0.03, -0.07]], SLAB);
      k.pair(face, petrol, body, BACK, -0.02, [[0.012, 0.07], [0.17, 0.07], [0.18, -0.02], [0.1, -0.1], [0.012, -0.12]], SLAB);
    },
    torso(k) {
      const { waist, petrol, bone, silver, steel, ink } = k;
      const face = BODY48;
      k.cover(face, petrol, waist, -0.07, 0.36, 0);
      // Bauch: rote Lagen mit drei ineinanderliegenden Goldwinkeln
      k.armorOn(face, petrol, waist, 0, 0.13, [[-0.13, 0.13], [0.13, 0.13], [0.15, 0.02], [0.11, -0.12], [0.0, -0.15], [-0.11, -0.12], [-0.15, 0.02]], { ...SLAB, thick: 0.03, bevel: 0.013 });
      for (const [y, w, h] of [[0.205, 0.1, 0.026], [0.145, 0.118, 0.032], [0.082, 0.118, 0.034]]) k.pair(face, bone, waist, 0, y, k.strip([[w, h + 0.02], [w - 0.014, h - 0.022], [w * 0.5, h - 0.03], [w * 0.36, -h * 0.55], [0, -h * 0.55]], 0.0065), { lift: 0.044, thick: 0.007, bevel: 0.003, tier: 0 });
      k.armorOn(face, petrol, waist, 0, 0.18, [[-0.034, 0.05], [0.034, 0.05], [0.026, 0.0], [-0.026, 0.0]], { ...LAYER, lift: 0.044, thick: 0.006 });
      k.creases(face, waist, 0, 0.12, [[0.03, -0.06], [0.06, -0.09], [0.1, -0.09]], 0.0485, 0.002);
      for (const e of [-1, 1]) {
        for (const [i, y] of [0.23, 0.14, 0.05].entries()) k.armorOn(face, petrol, waist, e * 1.05, y, k.mirror([[-0.07, 0.036], [0.1, 0.05], [0.11, -0.03], [-0.02, -0.046], [-0.06 + i * 0.006, -0.03]], e), { ...SLAB, thick: 0.018 });
        k.crease(face, waist, e * 1.05, 0.23, k.mirror([[-0.05, 0.0], [0.09, 0.012]], e), 0.0365, 0.002);
      }

      // Brust: Rot, darüber silberne Bänder von den Schultern hinunter zum Reaktor
      k.cover(face, petrol, waist, 0.34, 0.68, 0.006);
      k.pair(face, petrol, waist, 0, 0.47, [[0.02, 0.05], [0.09, 0.15], [0.2, 0.18], [0.33, 0.12], [0.39, 0.02], [0.37, -0.07], [0.24, -0.12], [0.1, -0.14], [0.03, -0.1]], { lift: 0.008, thick: 0.026, bevel: 0.013, tier: 0 });
      k.pair(face, silver, waist, 0, 0.47, k.strip([[0.33, 0.12], [0.24, 0.055], [0.13, -0.005], [0.035, -0.05]], 0.0145), { lift: 0.034, thick: 0.014, bevel: 0.006, tier: 0 });
      k.pair(face, silver, waist, 0, 0.47, k.strip([[0.4, -0.02], [0.3, -0.1], [0.18, -0.135], [0.05, -0.12]], 0.0165), { lift: 0.022, thick: 0.024, bevel: 0.008, tier: 0 });
      k.pair(face, silver, waist, 0, 0.47, [[0.3, 0.05], [0.375, 0.06], [0.385, -0.02], [0.33, -0.06], [0.29, -0.01]], { lift: 0.036, thick: 0.01, bevel: 0.005, tier: 0 });
      k.pair(face, ink, waist, 0, 0.47, k.strip([[0.375, -0.034], [0.3, -0.088], [0.2, -0.122]], 0.004), { lift: 0.0545, thick: 0.001, bevel: 0.0008 });
      // Rotes Feld dazwischen mit dunklen Schlitzen, darüber die Goldschlaufe
      k.pair(face, steel, waist, 0, 0.47, [[0.15, -0.025], [0.27, 0.032], [0.275, -0.03], [0.16, -0.075]], { lift: 0.036, thick: 0.006, bevel: 0.003, tier: 0 });
      k.pair(face, petrol, waist, 0, 0.47, [[0.16, -0.028], [0.262, 0.02], [0.265, -0.024], [0.168, -0.064]], { lift: 0.044, thick: 0.004, bevel: 0.002, tier: 0 });
      for (const i of [0, 1]) k.pair(face, silver, waist, 0, 0.47, k.strip([[0.3, 0.026 - i * 0.028], [0.35, 0.036 - i * 0.028]], 0.008), { lift: 0.052, thick: 0.006, bevel: 0.003, tier: 0 });
      k.pair(face, bone, waist, 0, 0.47, k.strip([[0.13, 0.115], [0.2, 0.075], [0.21, 0.085], [0.142, 0.125], [0.125, 0.12]], 0.004), { lift: 0.049, thick: 0.004, bevel: 0.002, tier: 0 });
      k.pair(face, ink, waist, 0, 0.47, k.strip([[0.145, 0.112], [0.195, 0.084]], 0.004), { lift: 0.0495, thick: 0.001, bevel: 0.0008 });
      k.creases(face, waist, 0, 0.47, [[0.09, 0.14], [0.1, 0.06], [0.05, 0.0]], 0.0475, 0.002);
      // Goldkante des Kragens als tiefes V bis zum Reaktor
      k.pair(face, bone, waist, 0, 0.55, k.strip([[0.16, 0.115], [0.115, 0.08], [0.05, 0.0], [0.03, -0.075]], 0.0075), { lift: 0.034, thick: 0.014, bevel: 0.005, tier: 0 });
      k.pair(face, silver, waist, 0, 0.55, k.strip([[0.128, 0.102], [0.09, 0.07], [0.028, 0.0], [0.014, -0.06]], 0.006), { lift: 0.028, thick: 0.01, bevel: 0.004, tier: 0 });
      // Reaktor: kleines hochkantes Rechteck
      k.armorOn(face, silver, waist, 0, 0.405, [[-0.042, 0.05], [0.042, 0.05], [0.036, -0.03], [0.02, -0.056], [-0.02, -0.056], [-0.036, -0.03]], { lift: 0.026, thick: 0.03, bevel: 0.008, tier: 0 });
      k.armorOn(face, ink, waist, 0, 0.408, rect(0, 0, 0.027, 0.034, 0.005), { lift: 0.088, thick: 0.001, bevel: 0.001 });
      k.armorOn(face, k.glow, waist, 0, 0.408, rect(0, 0, 0.022, 0.029, 0.004), { lift: 0.092, thick: 0.002, bevel: 0.001 });
      for (const y of [-0.012, 0.012]) k.armorOn(face, steel, waist, 0, 0.408 + y, rect(0, 0, 0.022, 0.0014, 0.0005), { lift: 0.098, thick: 0.001, bevel: 0.0005 });

      // Offener Hals aus Kabeln und Kolben zwischen hohen Kragenflügeln
      k.solid(() => k.tube(0.085, 0.1, 0.14, 20), ink, 0, 0.68, -0.01, waist);
      for (const x of [-0.06, -0.036, -0.012, 0.012, 0.036, 0.06]) k.solid(() => k.tube(0.011, 0.011, 0.17, 8), Math.abs(x) > 0.03 ? steel : k.seam, x, 0.67, -0.098 + Math.abs(x) * 0.45, waist, -0.12);
      for (const e of [-1, 1]) {
        k.solid(() => k.plate(k.mirror([[-0.055, -0.07], [0.09, -0.09], [0.08, 0.0], [0.03, 0.05], [-0.04, 0.066]], e), 0.22, 0.016), petrol, e * 0.215, 0.675, 0.035, waist, 0, 0, e * -0.22);
        k.solid(() => k.plate(k.mirror([[-0.062, -0.05], [-0.046, -0.05], [-0.032, 0.075], [-0.05, 0.08]], e), 0.235, 0.005), bone, e * 0.215, 0.675, 0.035, waist, 0, 0, e * -0.22);
        for (let i = 0; i < 4; i++) k.solid(() => k.box(0.05, 0.012, 0.014), ink, e * 0.235, 0.735, -0.02 + i * 0.034, waist, 0, 0, e * -0.55);
      }
      k.solid(() => k.plate([[-0.14, -0.08], [0.14, -0.08], [0.13, 0.04], [0.08, 0.09], [-0.08, 0.09], [-0.13, 0.04]], 0.04, 0.014), petrol, 0, 0.67, 0.15, waist, 0.2);
      // Rücken
      k.pair(face, petrol, waist, BACK, 0.46, [[0.014, 0.16], [0.19, 0.17], [0.32, 0.1], [0.33, -0.06], [0.18, -0.17], [0.014, -0.2]], { ...SLAB, thick: 0.026, bevel: 0.012 });
      k.pair(face, silver, waist, BACK, 0.46, k.strip([[0.3, 0.1], [0.18, 0.04], [0.06, -0.12]], 0.014), { lift: 0.034, thick: 0.012, bevel: 0.005, tier: 0 });
      for (const e of [-1, 1]) lamp(k, waist, e * 0.16, 0.52, 0.27, -0.038, { rim: silver, deep: 0.07 });
      for (let i = 0; i < 4; i++) k.armorOn(face, i % 2 ? steel : petrol, waist, BACK, 0.2 - i * 0.07, [[-0.08, 0.03], [0.08, 0.03], [0.066, -0.034], [-0.066, -0.034]], SLAB);
    },
    arm(k) {
      const { s, crown, shoulder, petrol, bone, steel, ink } = k;
      k.solid(() => k.ball(0.125), k.seam, 0, 0, 0, shoulder);
      // Große runde Schale aus drei Segmenten, zum Hals hin mit Goldrand
      k.cover(CAP48, petrol, crown, -0.12, 0.196, 0.006);
      const band = (low, high, w, lift) => k.armorOn(CAP48, petrol, crown, s * 1.0, 0, k.mirror([[-w, low + 0.012], [-w * 0.94, high], [w * 0.94, high], [w, low + 0.012], [w * 0.8, low], [-w * 0.8, low]], s), { lift, thick: 0.02, bevel: 0.01, tier: 0 });
      band(0.0, 0.12, 0.23, 0.016); band(-0.115, -0.008, 0.28, 0.02); band(-0.225, -0.123, 0.26, 0.026);
      for (const y of [0.05, -0.065]) {
        k.armorOn(CAP48, bone, crown, s * 0.6, y, rect(0, 0, 0.034, 0.012, 0.01), { lift: 0.043, thick: 0.002, bevel: 0.0015, tier: 0 });
        k.armorOn(CAP48, ink, crown, s * 0.6, y, rect(0, 0, 0.028, 0.0075, 0.007), { lift: 0.0475, thick: 0.001, bevel: 0.0008 });
      }
      k.crease(CAP48, crown, s * 1.0, 0, k.mirror([[0.02, 0.11], [0.05, 0.01]], s), 0.0465, 0.002);
      k.crease(CAP48, crown, s * 1.0, 0, k.mirror([[-0.13, -0.02], [-0.11, -0.11]], s), 0.0505, 0.002);
      for (const e of [0.0, BACK]) k.armorOn(CAP48, bone, crown, e === 0 ? -s * 0.62 : BACK - s * 0.28, 0, (e === 0 ? k.mirror : (p, q) => k.mirror(p, -q))(k.strip([[0.09, 0.13], [0.03, 0.08], [0.0, 0.0], [0.0, -0.09], [0.03, -0.15]], 0.012), s), { lift: 0.018, thick: 0.02, bevel: 0.006, tier: 0 });
      const face = ARM48;
      k.cover(face, steel, shoulder, -0.37, 0.02, 0);
      k.cover(face, petrol, shoulder, -0.25, -0.1, 0.01);
      k.guts(face, shoulder, s * 0.4, -0.3, 0.1, 0.04, 36, 560 + s, k.silver, 0.005);
      for (const x of [-0.05, 0.0, 0.05]) piston(k, shoulder, x, -0.3, -0.112, 0.1, 0.012);
      k.solid(() => k.tube(0.065, 0.065, 0.23, 20).rotateZ(Math.PI / 2), steel, 0, -0.36, 0, shoulder);
      k.solid(() => k.tube(0.04, 0.04, 0.25, 20).rotateZ(Math.PI / 2), ink, 0, -0.36, 0, shoulder);
    },
    forearm(k) {
      const { s, elbow, petrol, bone, silver, steel, ink } = k;
      const face = FORE48;
      const gold = s > 0; // rechts Goldarm mit grauer Klaue, links Rot mit Goldmanschette
      const [main, side] = gold ? [bone, petrol] : [petrol, petrol];
      k.cover(face, petrol, elbow, -0.31, 0.05, 0.002);
      k.armorOn(face, main, elbow, s * 1.35, -0.11, k.mirror([[-0.11, 0.09], [-0.03, 0.17], [0.09, 0.16], [0.15, 0.06], [0.13, -0.1], [0.05, -0.17], [-0.08, -0.16], [-0.13, -0.05]], s), { ...SLAB, thick: 0.03, bevel: 0.014 });
      for (const line of [[[-0.12, 0.0], [0.0, 0.02], [0.02, -0.16]], [[0.0, 0.02], [0.05, 0.1], [0.12, 0.1]], [[0.02, -0.06], [0.13, -0.04]]]) k.crease(face, elbow, s * 1.35, -0.11, k.mirror(line, s), 0.0515, 0.0022);
      k.armorOn(face, side, elbow, -s * 0.05, -0.14, rect(0, 0, 0.07, 0.13, 0.025), SLAB);
      k.armorOn(face, silver, elbow, s * 0.42, -0.02, rect(0, 0, 0.022, 0.026), { ...LAYER, lift: 0.036, thick: 0.006 });
      k.armorOn(face, k.glow, elbow, s * 0.42, -0.02, rect(0, 0, 0.013, 0.017, 0.004), { lift: 0.05, thick: 0.001, bevel: 0.001 });
      k.armorOn(face, petrol, elbow, s * 2.75, -0.13, rect(0, 0, 0.09, 0.13, 0.03), SLAB);
      k.armorOn(face, petrol, elbow, -s * 1.3, -0.14, rect(0, 0, 0.09, 0.12, 0.03), SLAB);
      k.crease(face, elbow, -s * 1.3, -0.14, [[-0.08, 0.02], [0.08, 0.04]], 0.0385, 0.002);
      // Doppelte Goldmanschette
      for (const [a, b, material, lift] of [[-0.288, -0.255, bone, 0.024], [-0.302, -0.292, ink, 0.012], [-0.335, -0.306, bone, 0.02]]) k.cover(face, material, elbow, a, b, lift);
      fist(k, gold ? { palm: steel, finger: silver, knuckle: ink, tip: steel } : { palm: petrol, finger: petrol, knuckle: ink, tip: steel });
    },
    thigh(k) {
      const { s, hip, petrol, bone, silver, steel, ink } = k;
      const face = LEG48;
      k.cover(face, petrol, hip, -0.36, 0.03, 0.002);
      // Silberner Gelenkbogen oben, darunter die ovale rote Schale
      k.armorOn(face, silver, hip, s * 0.05, -0.015, k.mirror(k.strip([[-0.12, -0.03], [-0.07, 0.025], [0.02, 0.045], [0.1, 0.015], [0.13, -0.05]], 0.018), s), { ...SLAB, thick: 0.03 });
      k.armorOn(face, petrol, hip, s * 0.05, -0.14, k.mirror([[-0.07, 0.1], [0.0, 0.13], [0.08, 0.11], [0.12, 0.03], [0.1, -0.07], [0.04, -0.13], [-0.03, -0.13], [-0.09, -0.05], [-0.1, 0.03]], s), { ...SLAB, lift: 0.008, thick: 0.032, bevel: 0.016 });
      k.crease(face, hip, s * 0.05, -0.14, k.mirror([[-0.08, 0.0], [0.0, -0.03], [0.1, 0.0]], s), 0.0575, 0.002);
      // Kolben über dem Knie
      k.armorOn(face, ink, hip, 0, -0.33, rect(0, 0, 0.085, 0.07, 0.02), { ...SLAB, thick: 0.006 });
      for (const x of [-0.054, -0.018, 0.018, 0.054]) piston(k, hip, x, -0.335, -0.16 + Math.abs(x) * 0.25, 0.14, 0.013, k.seam);
      for (const e of [-1, 1]) k.armorOn(face, petrol, hip, e * 0.8, -0.31, k.mirror([[-0.03, 0.09], [0.05, 0.11], [0.07, -0.02], [0.03, -0.08], [-0.03, -0.07]], e), { ...SLAB, thick: 0.024 });
      // Außen lange Goldplatte in silberner Fassung
      k.armorOn(face, silver, hip, s * 1.35, -0.16, k.mirror([[-0.07, 0.15], [0.05, 0.17], [0.09, 0.1], [0.08, -0.15], [0.03, -0.21], [-0.06, -0.18]], s), { ...SLAB, thick: 0.014 });
      k.armorOn(face, bone, hip, s * 1.35, -0.16, k.mirror([[-0.05, 0.13], [0.04, 0.145], [0.072, 0.09], [0.062, -0.13], [0.02, -0.185], [-0.044, -0.16]], s), { ...LAYER, lift: 0.024, thick: 0.014 });
      k.crease(face, hip, s * 1.35, -0.16, k.mirror([[-0.04, 0.03], [0.01, 0.0], [0.01, -0.17]], s), 0.0465, 0.002);
      // Goldzunge und Schlitz auf der Innenseite
      k.armorOn(face, bone, hip, -s * 0.85, -0.2, k.mirror(k.strip([[0.02, 0.05], [0.0, 0.02], [0.004, -0.02], [-0.02, -0.05]], 0.009), -s), LAYER);
      k.armorOn(face, petrol, hip, s * 2.7, -0.16, rect(0, 0, 0.11, 0.16, 0.03), SLAB);
      for (const e of [-1, 1]) k.solid(() => k.tube(0.08, 0.08, 0.04, 24).rotateZ(Math.PI / 2), steel, e * 0.105, -0.46, 0, hip);
    },
    shin(k) {
      const { s, knee, petrol, bone, silver, steel, ink } = k;
      const face = SHIN48;
      k.cover(face, petrol, knee, -0.47, 0.06, 0.004);
      // Hohes, spitz zulaufendes Schienbein in Lagen
      k.armorOn(face, petrol, knee, 0, 0.02, [[-0.1, 0.05], [-0.06, 0.09], [0.06, 0.09], [0.1, 0.05], [0.11, -0.06], [0.07, -0.12], [-0.07, -0.12], [-0.11, -0.06]], { lift: 0.012, thick: 0.03, bevel: 0.014, tier: 0 });
      k.crease(face, knee, 0, 0.02, [[-0.1, 0.02], [-0.04, -0.01], [0.04, -0.01], [0.1, 0.02]], 0.0565, 0.002);
      k.armorOn(face, petrol, knee, 0, -0.23, [[-0.074, 0.12], [0.074, 0.12], [0.09, 0.02], [0.07, -0.14], [-0.07, -0.14], [-0.09, 0.02]], { ...SLAB, thick: 0.026, bevel: 0.013 });
      k.creases(face, knee, 0, -0.23, [[0.074, 0.09], [0.034, 0.03], [0.04, -0.13]], 0.0475, 0.002);
      // Zwei Goldspangen
      for (const [y, lift] of [[0.0, 0.05], [-0.25, 0.04]]) {
        k.armorOn(face, bone, knee, s * 0.12, y, [[-0.034, 0.034], [-0.014, 0.034], [-0.012, 0.014], [0.012, 0.014], [0.014, 0.034], [0.034, 0.034], [0.026, -0.03], [0.012, -0.044], [-0.012, -0.044], [-0.026, -0.03]], { lift, thick: 0.012, bevel: 0.005, tier: 0 });
        k.armorOn(face, ink, knee, s * 0.12, y - 0.014, rect(0, 0, 0.01, 0.012, 0.003), { lift: lift + 0.0215, thick: 0.001, bevel: 0.0008 });
      }
      for (const e of [-1, 1]) {
        k.armorOn(face, petrol, knee, e * 1.2, -0.2, k.mirror([[-0.06, 0.1], [0.06, 0.14], [0.13, 0.08], [0.12, -0.1], [0.05, -0.2], [-0.05, -0.18], [-0.08, -0.04]], e), { ...SLAB, thick: 0.026, bevel: 0.012 });
        k.crease(face, knee, e * 1.2, -0.2, k.mirror([[-0.07, 0.0], [0.02, -0.03], [0.04, -0.18]], e), 0.0465, 0.002);
        // Goldring mit Licht seitlich am Knie
        k.solid(() => k.tube(0.088, 0.088, 0.05, 28).rotateZ(Math.PI / 2), petrol, e * 0.152, 0.0, 0, knee);
        k.solid(() => k.tube(0.07, 0.07, 0.062, 28).rotateZ(Math.PI / 2), bone, e * 0.152, 0.0, 0, knee);
        lamp(k, knee, e * 0.156, 0.0, 0, 0.034, { rim: ink, rim2: silver, out: e, deep: 0.062 });
        for (const [i, y] of [-0.12, -0.17, -0.22].entries()) k.armorOn(face, steel, knee, e * 2.35, y, rect(0, 0, 0.034 - i * 0.004, 0.016, 0.004), { ...SLAB, thick: 0.024 });
      }
      k.armorOn(face, petrol, knee, 0, -0.42, [[-0.1, 0.04], [0, 0.06], [0.1, 0.04], [0.14, -0.05], [-0.14, -0.05]], { ...SLAB, thick: 0.022 });
      k.armorOn(face, petrol, knee, BACK, -0.2, [[-0.06, 0.16], [0.06, 0.16], [0.08, -0.05], [0.06, -0.16], [-0.06, -0.16], [-0.08, -0.05]], { ...SLAB, thick: 0.024 });
    },
    boot(k) {
      const { s, ankle, petrol, bone, silver, steel, ink } = k;
      const face = FOOT48;
      k.cover(face, petrol, ankle, -0.075, 0.07, 0.004);
      k.cover(face, steel, ankle, -0.1, -0.078, 0.006);
      k.armorOn(face, petrol, ankle, 0, 0.012, [[-0.09, 0.05], [0.09, 0.05], [0.11, -0.01], [0.07, -0.05], [-0.07, -0.05], [-0.11, -0.01]], { ...SLAB, thick: 0.022 });
      k.creases(face, ankle, 0, 0.012, [[0.03, 0.05], [0.034, -0.046]], 0.0405, 0.002);
      // Goldriegel über den Zehen, darunter graue Bolzen, vier rote Zehen mit dunklen Kappen
      k.armorOn(face, bone, ankle, 0, -0.045, [[-0.17, 0.0], [-0.1, 0.016], [0.1, 0.016], [0.17, 0.0], [0.16, -0.016], [0.1, -0.004], [-0.1, -0.004], [-0.16, -0.016]], { lift: 0.016, thick: 0.016, bevel: 0.006, tier: 0 });
      for (const x of [-0.084, -0.028, 0.028, 0.084]) {
        const z = -0.25 + Math.abs(x) * 0.5;
        k.solid(() => k.plate([[-0.0245, -0.03], [0.0245, -0.03], [0.023, 0.012], [0.014, 0.026], [-0.014, 0.026], [-0.023, 0.012]], 0.1, 0.006), petrol, x, -0.064, z, ankle);
        k.solid(() => k.plate([[-0.02, -0.024], [0.02, -0.024], [0.018, 0.006], [0.01, 0.014], [-0.01, 0.014], [-0.018, 0.006]], 0.02, 0.005), ink, x, -0.066, z - 0.056, ankle);
        k.solid(() => k.tube(0.013, 0.013, 0.05, 12).rotateX(Math.PI / 2), silver, x, -0.03, z + 0.0, ankle, 0.35);
        k.solid(() => k.tube(0.006, 0.006, 0.054, 10).rotateX(Math.PI / 2), ink, x, -0.03, z + 0.0, ankle, 0.35);
      }
      for (const e of [-1, 1]) k.armorOn(face, petrol, ankle, e * 1.4, -0.03, k.mirror([[-0.11, -0.03], [-0.05, 0.05], [0.08, 0.05], [0.11, -0.034]], e), SLAB);
      for (const [r, w, material] of [[0.05, 0.046, steel], [0.034, 0.054, ink]]) k.solid(() => k.tube(r, r, w, 22).rotateZ(Math.PI / 2), material, s * 0.128, 0.035, 0.03, ankle);
      k.solid(() => k.box(0.12, 0.08, 0.06), petrol, 0, -0.055, 0.2, ankle);
    },
  },
};

// Mattes Waffengrau statt des blanken Stahls der anderen Anzüge
export const BUSTER = Object.fromEntries(Object.entries(PARTS).map(([id, zones]) =>
  [id, Object.fromEntries(Object.entries(zones).map(([zone, build]) => [zone, k => build({ ...k, steel: k.gun, silver: k.zinc })]))]));
