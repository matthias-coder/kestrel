// einrichtung.js – was in der aufgeschnittenen Zeichnung der Villa zu sehen ist: Skulpturenbaum, Küche, Feuerplatz, Terrasse mit Bar,
// Bibliothek und Galerie, Efeu, Pooltiere und die Ausstattung der Werkstatt. Bauhelfer und Maße kommen aus villa.js
import * as THREE from 'three';

const { sin, cos, hypot, atan2, PI } = Math;
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz);
const pill = (r, h) => new THREE.CapsuleGeometry(r, h, 4, 10);
const donut = (r, t, arc = PI * 2) => new THREE.TorusGeometry(r, t, 8, 28, arc);

export function furnish({ put, tube, block, trim, hit, round, body, wall, rail, arc, ellipse, fronds, deckUp, levels, SALON, LOFT }) {
  const { MAIN, SHOP, GARDEN, WING, UPPER, top, lid } = levels;
  // Runder Körper ab seiner Unterkante, mit Kollision
  const drum = (lot, r, h, x, y, z, foot = r) => { tube(lot, r, foot, h, x, y + h / 2, z, 28); round(x, z, Math.max(r, foot), y, y + h); };
  // Stab von Punkt zu Punkt
  const bar = (lot, a, b, r0, r1 = r0) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const way = to.clone().sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
    put(lot, new THREE.CylinderGeometry(r1, r0, way.length(), 8).applyQuaternion(turn), ...from.add(to).multiplyScalar(0.5).toArray());
  };
  // Menschengroße Figur: Rüstung oder Statue
  const figure = (main, second, x, y, z, turn = 0) => {
    const [c, s] = [cos(turn), sin(turn)];
    const part = (lot, geometry, u, h, v = 0) => put(lot, geometry, x + u * c + v * s, y + h, z - u * s + v * c, 0, turn);
    part(main, pill(0.21, 0.3).scale(1.15, 1, 0.8), 0, 1.3);
    part(second, pill(0.16, 0.1).scale(1.1, 1, 0.85), 0, 0.96);
    part(main, ball(0.13, 0.9, 1.15, 1), 0, 1.76);
    part(second, ball(0.1, 0.85, 1.1, 0.6), 0, 1.75, 0.075);
    for (const e of [-1, 1]) {
      part(second, pill(0.085, 0.28), e * 0.12, 0.68); part(main, pill(0.09, 0.28), e * 0.13, 0.26);
      part(main, ball(0.12), e * 0.3, 1.48); part(second, pill(0.06, 0.2), e * 0.33, 1.24); part(main, pill(0.07, 0.2), e * 0.35, 0.95);
    }
    round(x, z, 0.42, y, y + 1.9);
  };
  const palm = (x, y, z, h) => {
    drum('stone', 1.1, 0.9, x, y, z, 0.9);
    tube('wood', 0.14, 0.22, h, x, y + 0.8 + h / 2, z, 8);
    round(x, z, 0.24, y, y + 0.8 + h);
    const crown = fronds().scale(0.8, 0.8, 0.8);
    crown.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(crown.attributes.position.count * 2), 2));
    put('leaf', crown, x, y + 0.8 + h, z);
  };
  const parasol = (x, y, z) => {
    tube('chrome', 0.04, 0.04, 2.6, x, y + 1.3, z, 6);
    for (let k = 0; k < 10; k++) put(k % 2 ? 'cloth' : 'blue', new THREE.ConeGeometry(1.6, 0.55, 1, 1, true, k * PI / 5, PI / 5), x, y + 2.5, z);
    round(x, z, 0.1, y, y + 2.3); round(x, z, 1.4, y + 2.25, y + 2.75);
  };
  const stool = (lot, x, y, z) => { tube('chrome', 0.05, 0.05, 0.7, x, y + 0.35, z, 8); drum(lot, 0.27, 0.12, x, y + 0.7, z); round(x, z, 0.27, y, y + 0.7); };
  // Sessel mit Lehne, Blick nach turn
  const chair = (lot, x, y, z, turn) => { block(lot, 0.9, 0.45, 0.9, x, y, z, turn); block(lot, 0.9, 0.55, 0.2, x - sin(turn) * 0.38, y + 0.45, z - cos(turn) * 0.38, turn); };

  // ---------- Wohnebene ----------
  // Weißer Skulpturenbaum im runden Beet
  {
    const [x, z] = [4.6, -3.4];
    drum('wood', 1.7, 0.42, x, MAIN, z);
    tube('stone', 1.5, 1.5, 0.06, x, MAIN + 0.44, z, 28);
    round(x, z, 0.35, MAIN, MAIN + 3.4);
    bar('white', [x, MAIN + 0.4, z], [x + 0.15, MAIN + 2, z], 0.2, 0.13);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const y = MAIN + 1.3 + i * 0.22;
      const tip = [x + cos(a) * (1.25 - i * 0.05), y + 0.85, z + sin(a) * (1.25 - i * 0.05)];
      bar('white', [x + 0.1, y - 0.1, z], tip, 0.08, 0.03);
      for (const e of [-0.5, 0.5]) bar('white', tip, [tip[0] + cos(a + e) * 0.45, tip[1] + 0.35, tip[2] + sin(a + e) * 0.45], 0.03, 0.01);
      put('chrome', new THREE.OctahedronGeometry(0.13), ...tip);
    }
    round(x, z, 1.3, MAIN + 1.9, MAIN + 4.2);
  }
  // Küche an der Rückwand mit Insel und Hängelampen
  block('white', 6, 0.95, 0.8, 6.4, MAIN, -14.6); block('dark', 6.1, 0.06, 0.9, 6.4, MAIN + 0.95, -14.6);
  block('chrome', 1.1, 2.3, 0.85, 2.6, MAIN, -14.9);
  block('wood', 3.4, 0.92, 1.1, 6.4, MAIN, -11.4); block('white', 3.7, 0.08, 1.4, 6.4, MAIN + 0.92, -11.4);
  for (const e of [-1, 0, 1]) {
    stool('red', 6.4 + e * 1.1, MAIN, -10.1);
    tube('chrome', 0.015, 0.015, 1.6, 6.4 + e * 1.1, top - 0.8, -11.4, 6); put('lamp', ball(0.17), 6.4 + e * 1.1, top - 1.7, -11.4);
  }
  // Runder Holzboden mit Feuerschale und Sesseln
  {
    const [x, z] = [22.4, 8];
    tube('wood', 3.7, 3.7, 0.06, x, MAIN + 0.08, z, 44);
    drum('stone', 0.95, 0.5, x, MAIN, z, 0.7);
    for (let i = 0; i < 7; i++) put('fire', new THREE.ConeGeometry(0.12, 0.45 + (i % 3) * 0.12, 6), x + cos(i * 0.9) * 0.4, MAIN + 0.7, z + sin(i * 0.9) * 0.4);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.7; chair('dark', x + sin(a) * 2.5, MAIN + 0.05, z + cos(a) * 2.5, a + PI); }
  }
  // Statuen auf Sockeln, Bogenlampe am Sofa
  for (const [x, z, lot] of [[-12, -14.2, 'dark'], [-7.4, -14.4, 'gold'], [-24, -11.6, 'white']]) { block('white', 0.9, 0.7, 0.9, x, MAIN, z); figure(lot, lot, x, MAIN + 0.7, z); }
  drum('black', 0.35, 0.1, 3, MAIN, 13.6);
  put('chrome', donut(1.7, 0.035, PI), 4.7, MAIN + 1.6, 13.6); tube('chrome', 0.035, 0.035, 1.6, 3, MAIN + 0.8, 13.6, 8); put('lamp', ball(0.28, 1, 0.7, 1), 6.4, MAIN + 1.5, 13.6);
  round(3, 13.6, 0.1, MAIN, MAIN + 2.6);
  // Glasbrüstung am Rand des Wohnraums zum Meer
  {
    const edge = arc(SALON.x, SALON.z, 24.3, 16.3, 0.3, 2.45, 22);
    rail(edge, MAIN, 1.08);
    for (let i = 1; i < edge.length; i++) {
      const [[ax, az], [bx, bz]] = [edge[i - 1], edge[i]];
      const [l, turn, x, z] = [hypot(bx - ax, bz - az), atan2(az - bz, bx - ax), (ax + bx) / 2, (az + bz) / 2];
      trim('glass', l, 1, 0.05, x, MAIN, z, turn); trim('chrome', l + 0.03, 0.06, 0.08, x, MAIN + 1, z, turn); trim('chrome', 0.05, 1, 0.05, ax, MAIN, az);
    }
  }

  // ---------- Terrasse über der Rampe ----------
  {
    const [x, z] = [38, -3];
    body('white', [[MAIN - 1.2, ellipse(x, z, 8.6, 6.8)], [MAIN - 0.5, ellipse(x, z, 10, 8)], [MAIN + 0.02, ellipse(x, z, 10, 8)]]);
    body('stone', [[38, ellipse(x, -6.2, 8.2, 4.4)], [MAIN - 1.15, ellipse(x, -6.2, 8.2, 4.4)]]); // Sockel, sonst bliebe darunter ein Spalt
    put('floor', new THREE.CircleGeometry(1, 48).scale(9.4, 7.4, 1).rotateX(-PI / 2), x, MAIN + 0.05, z);
    wall(arc(x, z, 9.7, 7.7, -0.75, 2.15, 18), MAIN, MAIN + 0.8, false, 0.35);
    // Runde Bar mit Hockern
    drum('white', 1.5, 1.05, 42.6, MAIN, -3.4, 1.35); drum('dark', 1.75, 0.08, 42.6, MAIN + 1.05, -3.4);
    for (let i = 0; i < 5; i++) { const a = 1.7 + i * 0.7; stool('cloth', 42.6 + cos(a) * 2.4, MAIN, -3.4 + sin(a) * 2.4); }
    for (const [u, v, h] of [[45.2, 0.3, 4.6], [43.2, 1.9, 5.8]]) palm(u, MAIN, v, h);
    drum('wood', 0.8, 0.72, 36.6, MAIN, 1.2, 0.3); parasol(36.6, MAIN + 0.72, 1.2);
    for (const a of [0.4, 2.5, 4.6]) chair('cloth', 36.6 + sin(a) * 1.7, MAIN, 1.2 + cos(a) * 1.7, a + PI);
  }

  // ---------- Bibliothek im Sockel der oberen Scheibe ----------
  {
    const { x, z } = LOFT;
    const [r, high] = [9, UPPER - 1.05];
    wall(arc(x, z, r, r, 1.75, 1.75 + 4.75, 22), MAIN, high, false, 0.4);        // Rückwand, offen zur Terrasse
    wall(arc(x, z, r, r, 0.216, 0.7, 3), MAIN, high, true);
    wall(arc(x, z, r, r, 1.42, 1.75, 2), MAIN, high, true);
    trim('white', 7, high - MAIN - 3.4, 0.35, x + cos(1.06) * 8.6, MAIN + 3.4, z + sin(1.06) * 8.6, PI / 2 - 1.06);
    hit(x + cos(1.06) * 8.6, z + sin(1.06) * 8.6, 7, 0.35, MAIN + 3.4, high, PI / 2 - 1.06);
    tube('floor', 8.7, 8.7, 0.05, x, MAIN + 0.05, z, 48);
    const books = ['red', 'cloth', 'wood', 'leaf', 'dark', 'gold'];
    const shelf = arc(x, z, 8.2, 8.2, 1.95, 6.3, 18);
    for (let i = 1; i < shelf.length; i++) {
      const [[ax, az], [bx, bz]] = [shelf[i - 1], shelf[i]];
      const [l, turn, u, v] = [hypot(bx - ax, bz - az), atan2(az - bz, bx - ax), (ax + bx) / 2, (az + bz) / 2];
      const [nx, nz] = [(x - u) / 8.2, (z - v) / 8.2];
      hit(u - nx * 0.25, v - nz * 0.25, l + 0.2, 1.3, MAIN, MAIN + 7.6, turn); // bis an die Wand
      trim('wood', 0.1, 7.6, 0.8, ax, MAIN, az, turn);
      for (let n = 0; n < 11; n++) {
        const y = MAIN + 0.1 + n * 0.68;
        trim('wood', l, 0.06, 0.8, u, y, v, turn);
        if (n > 9 || (i * 5 + n * 3) % 11 === 0) continue;
        trim(books[(i * 7 + n * 5) % 6], l * 0.44, 0.44 + (n % 3) * 0.05, 0.6, u - cos(turn) * l * 0.23 + nx * 0.06, y + 0.06, v + sin(turn) * l * 0.23 + nz * 0.06, turn);
        trim(books[(i * 3 + n * 7 + 2) % 6], l * 0.4, 0.4 + (i % 3) * 0.06, 0.6, u + cos(turn) * l * 0.24 + nx * 0.06, y + 0.06, v - sin(turn) * l * 0.24 + nz * 0.06, turn);
      }
    }
    // Lesetisch, Sessel, Globus
    tube('red', 3.4, 3.4, 0.04, x, MAIN + 0.1, z, 40);
    drum('wood', 1.2, 0.72, x, MAIN, z, 0.5); put('lamp', ball(0.16), x, MAIN + 1.05, z);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; chair('wood', x + sin(a) * 2.4, MAIN + 0.05, z + cos(a) * 2.4, a + PI); }
    put('blue', ball(0.45), x - 4.4, MAIN + 1.05, z + 3.6); tube('gold', 0.06, 0.3, 0.6, x - 4.4, MAIN + 0.3, z + 3.6, 12); round(x - 4.4, z + 3.6, 0.45, MAIN, MAIN + 1.5);
    put('lamp', donut(4, 0.07).rotateX(PI / 2), x, high - 0.6, z);
  }
  // Galerie darüber: Skulpturen auf Sockeln
  const art = [
    (x, y, z) => put('red', new THREE.TorusKnotGeometry(0.38, 0.12, 60, 8), x, y + 0.65, z),
    (x, y, z) => put('chrome', ball(0.6), x, y + 0.6, z),
    (x, y, z) => { put('yellow', donut(0.42, 0.17), x, y + 0.6, z); put('yellow', ball(0.2), x, y + 1.2, z); },
    (x, y, z) => { put('pink', ball(0.36, 1, 1.3, 1), x, y + 0.5, z); put('pink', ball(0.24), x + 0.2, y + 1.1, z); },
    (x, y, z) => { for (let i = 0; i < 4; i++) put('blue', new THREE.BoxGeometry(0.55, 0.28, 0.55), x, y + 0.16 + i * 0.29, z, 0, i * 0.4); },
    (x, y, z) => put('gold', new THREE.IcosahedronGeometry(0.55, 0), x, y + 0.55, z),
  ];
  art.forEach((make, i) => {
    const a = 0.3 + i * 0.62;
    const [x, z] = [LOFT.x + cos(a) * 7, LOFT.z + sin(a) * 7];
    block('white', 1.1, 0.9, 1.1, x, UPPER, z, -a);
    make(x, UPPER + 0.9, z);
    round(x, z, 0.6, UPPER + 0.9, UPPER + 2.2);
  });
  figure('gold', 'gold', LOFT.x, UPPER + 0.5, LOFT.z + 1, 0); drum('dark', 1.3, 0.5, LOFT.x, UPPER, LOFT.z + 1);

  // ---------- Obergeschoss ----------
  block('wood', 0.3, 4.2, 6.4, -0.6, WING, -12.4);              // Trennwand zum Schlafzimmer
  block('dark', 0.8, 2.6, 5, -1.3, WING, -12.4);                // begehbarer Schrank
  for (let i = 0; i < 9; i++) trim(['cloth', 'red', 'blue', 'dark'][i % 4], 0.06, 1.3, 0.34, -1.74, WING + 0.8, -14.6 + i * 0.55);
  block('black', 1, 0.3, 2.2, -19.4, WING, -12); block('chrome', 1, 1.2, 0.12, -19.4, WING + 0.3, -13); // Laufband
  put('red', pill(0.26, 0.8), -16.6, WING + 1.5, -11.6); tube('chrome', 0.02, 0.02, 2.1, -16.6, WING + 3.2, -11.6, 6); round(-16.6, -11.6, 0.28, WING + 0.8, WING + 2.2);
  // Pflanzkästen am Geländer und Efeu, der über die Deckenkante hängt
  deckUp.forEach(([x, z], i) => {
    const [u, w] = deckUp[(i + 1) % deckUp.length];
    const [mx, mz, l, turn] = [(x + u) / 2, (z + w) / 2, hypot(u - x, w - z), atan2(z - w, u - x)];
    const [px, pz] = [mx * 0.985, mz * 0.985 - 0.45];
    if (mz > 2 && mx > -17 && mx < 5) {
      block('white', l * 0.9, 0.5, 0.55, px, WING, pz, turn);
      for (let k = 0; k < 4; k++) put('leaf', new THREE.IcosahedronGeometry(0.3, 1), px + (k - 1.5) * l * 0.22, WING + 0.62 + (k % 2) * 0.12, pz, k, i);
    }
    if (mx > -24 || mz < -3) return;
    for (let k = 0; k < 16; k++) {
      const t = ((k * 7 + i * 3) % 16) / 16;
      const drop = ((k * 5 + i) % 9) / 9 * (1.6 + sin(i * 1.7) * 0.6);
      put('leaf', new THREE.IcosahedronGeometry(0.17 + (k % 3) * 0.05, 0).scale(1, 1.3, 0.7), x + (u - x) * t, WING + 0.1 - drop, z + (w - z) * t, k, i + k);
    }
    hit(mx, mz, l, 0.4, WING - 1.6, WING, turn);
  });

  // ---------- Pool ----------
  const lake = GARDEN + 0.45;
  put('pink', donut(0.62, 0.2).rotateX(PI / 2), -58.6, lake, 6.6); round(-58.6, 6.6, 0.7, GARDEN, lake + 0.2);
  for (let k = 0; k < 8; k++) put(k % 2 ? 'cloth' : 'red', donut(0.55, 0.17, PI / 4).rotateZ(k * PI / 4).rotateX(PI / 2), -50, lake, 12.6);
  round(-50, 12.6, 0.62, GARDEN, lake + 0.17);
  put('yellow', ball(0.62, 1.2, 0.6, 0.9), -55.2, lake + 0.12, 11.2); put('yellow', ball(0.3), -54.7, lake + 0.75, 11.2); put('red', new THREE.ConeGeometry(0.1, 0.26, 8), -54.35, lake + 0.72, 11.2, 0, 0, -PI / 2);
  round(-55.2, 11.2, 0.7, GARDEN, lake + 0.95);
  palm(-37.6, GARDEN + 0.6, 12.6, 6.5);
  // Geschwungene weiße Wand zwischen Pool und Haus
  const rise = k => GARDEN + 1 + 3.4 * THREE.MathUtils.smoothstep(k, 0, 1);
  const screen = n => arc(-41.6, -6.6, 4.8, 5.4, 2.6, 4.4, n);
  const along = (points, make) => points.forEach(([bx, bz], i) => {
    if (!i) return;
    const [ax, az] = points[i - 1];
    make((ax + bx) / 2, (az + bz) / 2, hypot(bx - ax, bz - az), rise((i - 0.5) / (points.length - 1)), atan2(az - bz, bx - ax));
  });
  along(screen(40), (x, z, l, high, turn) => trim('white', l + 0.1, high - GARDEN + 1, 0.45, x, GARDEN - 1, z, turn));
  along(screen(7), (x, z, l, high, turn) => hit(x, z, l + 0.1, 0.5, GARDEN - 1, high + 0.1, turn));

  // ---------- Werkstatt ----------
  // Vitrinen mit Rüstungen entlang der Wand
  [['red', 'gold'], ['chrome', 'dark'], ['red', 'chrome'], ['dark', 'gold'], ['chrome', 'red'], ['gold', 'red'], ['blue', 'chrome']].forEach(([main, second], i) => {
    const z = -10 + i * 2.6;
    drum('dark', 0.95, 0.22, -22.7, SHOP, z);
    figure(main, second, -22.7, SHOP + 0.22, z, PI / 2);
    tube('glass', 0.85, 0.85, 2.3, -22.7, SHOP + 1.37, z, 24); drum('dark', 0.95, 0.14, -22.7, SHOP + 2.52, z);
    tube('lamp', 0.7, 0.7, 0.02, -22.7, SHOP + 2.5, z, 24);
    round(-22.7, z, 0.87, SHOP, SHOP + 2.55);
  });
  // Runde Montageplattform mit Greifarmen
  {
    const [x, z] = [-3, -4.6];
    drum('dark', 2.2, 0.2, x, SHOP, z); put('lamp', donut(1.9, 0.04).rotateX(PI / 2), x, SHOP + 0.21, z);
    drum('chrome', 0.8, 0.12, x, SHOP + 0.2, z);
    figure('red', 'gold', x, SHOP + 0.32, z);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + PI / 4;
      const at = (r, y) => [x + cos(a) * r, SHOP + y, z + sin(a) * r];
      bar('chrome', at(1.7, 0.2), at(1.85, 1.5), 0.09); bar('red', at(1.85, 1.5), at(0.75, 1.75 - (i % 2) * 0.6), 0.06); put('dark', ball(0.13), ...at(1.85, 1.5));
      round(x + cos(a) * 1.78, z + sin(a) * 1.78, 0.15, SHOP, SHOP + 1.65);
    }
  }
  // Drei Motorräder
  for (const [i, lot] of ['red', 'black', 'chrome'].entries()) {
    const [x, z] = [9.4 + i * 2.2, -7.2];
    for (const e of [-0.75, 0.75]) { put('black', donut(0.31, 0.09).rotateY(PI / 2), x, SHOP + 0.4, z + e); put('chrome', donut(0.17, 0.03).rotateY(PI / 2), x, SHOP + 0.4, z + e); }
    put(lot, ball(0.27, 0.75, 0.75, 1.6), x, SHOP + 0.9, z + 0.18); put('black', ball(0.2, 0.9, 0.4, 2), x, SHOP + 0.88, z - 0.42); put('dark', new THREE.BoxGeometry(0.3, 0.4, 0.6), x, SHOP + 0.5, z);
    bar('chrome', [x, SHOP + 0.4, z + 0.75], [x, SHOP + 1.1, z + 0.5], 0.04); bar('black', [x - 0.36, SHOP + 1.1, z + 0.45], [x + 0.36, SHOP + 1.1, z + 0.45], 0.03);
    hit(x, z, 0.7, 2.3, SHOP, SHOP + 1.15);
  }
  // Ersatzräder und Kisten an der Glasfront
  for (let i = 0; i < 4; i++) put('black', donut(0.3, 0.12).rotateX(PI / 2), 25.6, SHOP + 0.14 + i * 0.25, 12.4);
  round(25.6, 12.4, 0.42, SHOP, SHOP + 1.05);
  block('red', 1.6, 0.9, 0.8, 22.6, SHOP, 12.6); block('dark', 1, 0.6, 0.7, 20.8, SHOP, 12.7);
  for (let i = 0; i < 3; i++) trim('dark', 0.12, lid - SHOP - 0.3, 0.12, -14 + i * 14, SHOP + 0.3, 13.7);
}
