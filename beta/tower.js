// tower.js – "Die Spindel": geschwungener Hochhausturm mit Bogen, Landebahn, Glaskanzel und Flosse, dazu Startluke und Aufzug zur Anzughalle
import * as THREE from 'three';
import { makeSolid } from './koerper.js';

const { lerp, smoothstep } = THREE.MathUtils;

// yaw: Vorderseite zeigt zum Hudson. deck = Höhe der Landefläche, vault = Keller unter der Straße
export const TOWER = { x: -209.5, z: -118, base: 5, deck: 206, yaw: 0.129 };
// Anzughalle tief unter der Straße, distance Meter hinter dem Turm. front/back/pad: Abstände von ihrer Mitte
const HALL = 126;
export const VAULT = {
  x: TOWER.x + HALL * Math.sin(TOWER.yaw), z: TOWER.z + HALL * Math.cos(TOWER.yaw), distance: HALL,
  floor: -60, ceiling: -30, dock: 0.6, front: -36, back: 27, wide: 26, narrow: 15, pad: -22,
};
// Seitenansicht in Turmkoordinaten: z nach hinten positiv, die Landebahn ragt nach vorn (-z)
const REAR = 36;
const TIP = -46;
const REACH = REAR - TIP;
const W = 17;       // halbe Breite des Schafts
const INSET = 1.5;  // so weit liegt die Wand unter dem Bogen zurück
const FOOT = -28;   // Vorderkante des Beins an der Straße
const NECK = -7;    // und unter der Landebahn
const legZ = y => lerp(FOOT, NECK, Math.min(1, Math.max(0, y - TOWER.base) / (TOWER.deck - 12 - TOWER.base)) ** 0.9);
// Verborgene Luke in der Glasfront des Beins
export const HATCH = { half: 4.6, bottom: 87.5, top: 95.5, front: legZ(95.5), rear: REAR };
const LOW = -70; // hier fährt der Aufzug unter der Halle durch
const SHAFT = 2.4;

// Der Bogen: von unten hinten steil hinauf und in die Spitze der Landebahn, als [Anteil nach vorn, Meter unter dem Deck]
const ARCH = [[0.15, -206], [0.155, -165], [0.17, -120], [0.21, -78], [0.28, -47], [0.39, -26], [0.55, -12.5], [0.78, -5], [1, -1.6]];
const arch = new THREE.CatmullRomCurve3(ARCH.map(([u, v]) => new THREE.Vector3(REAR - u * REACH, TOWER.deck + v, 0)), false, 'centripetal').getPoints(72).map(p => [p.x, p.y]);
const along = (value, from, to) => { // Stelle auf dem Bogen, nach Höhe oder Tiefe gesucht
  let i = 1;
  while (i < arch.length - 1 && (arch[i][from] - value) * (arch[1][from] - arch[0][from] || -1) < 0) i++;
  const [a, b] = [arch[i - 1], arch[i]];
  return lerp(a[to], b[to], THREE.MathUtils.clamp((value - a[from]) / (b[from] - a[from]), 0, 1));
};
const archZ = y => { for (let i = 1; i < arch.length; i++) if (arch[i][1] >= y) return along(y, 1, 0); return TIP; };
const archY = z => (z >= arch[0][0] ? arch[0][1] : along(z, 0, 1));
// Halbe Breite im Grundriss: vorn läuft die Landebahn rund zu
const wide = z => (z > -8 ? W : lerp(W, 5.5, Math.min(1, (-8 - z) / (TIP * -1 - 8)) ** 1.7));
// Flosse über dem Dach: Vorderkante und halbe Breite nach Höhe über dem Deck
const ROOF = 24;
const PEAK = 66;
const finZ = v => REAR - REACH * (0.1 + 0.33 * (1 - THREE.MathUtils.clamp((v - ROOF) / (PEAK - ROOF), 0, 1)) ** 2.6);
const finW = v => W * (1 - 0.3 * Math.max(0, (v - ROOF) / (PEAK - ROOF)) ** 1.4);

// Fläche aus Punktreihen [x, y, z, u], skip lässt Felder frei. Texturmaß in Metern
function sheet(rows, skip = () => false) {
  const position = [];
  const uv = [];
  for (let i = 1; i < rows.length; i++) {
    for (let j = 1; j < rows[i].length; j++) {
      if (skip(i, j)) continue;
      const [a, b, c, d] = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]];
      for (const p of [a, b, c, a, c, d]) { position.push(p[0], p[1], p[2]); uv.push(p[3] ?? p[2], p[1]); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Liegende Platte aus einem Grundriss [x, z], Oberkante bei y = 0, wahlweise mit Loch für den Schacht
function slab(points, depth, hole = true) {
  const shape = new THREE.Shape(points.map(([px, pz]) => new THREE.Vector2(px, -pz)));
  if (hole) shape.holes.push(new THREE.Path().absarc(0, 0, SHAFT, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2).translate(0, -depth, 0);
}

// Fassade als Farbbild und Lichtbild. width/height: Kachelgröße in Metern
function facade(width, height, columns, rows, paint) {
  const [map, light] = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    return canvas.getContext('2d');
  });
  light.fillStyle = '#000';
  light.fillRect(0, 0, 512, 512);
  const w = 512 / columns;
  const h = 512 / rows;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const noise = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5) % 1;
      paint(map, light, i * w, j * h, w, h, noise);
    }
  }
  return [map, light].map(ctx => {
    const texture = new THREE.CanvasTexture(ctx.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1 / width, 1 / height);
    texture.anisotropy = 8;
    return texture;
  });
}

// Feld unter dem Bogen: dunkles Raster aus schmalen Fensterbahnen wie an einem alten Hochhaus
const paintGrid = (map, light, x, y, w, h, noise) => {
  map.fillStyle = '#5d6068';
  map.fillRect(x, y, w, h);
  map.fillStyle = `hsl(208 24% ${17 + noise * 9}%)`;
  map.fillRect(x + w * 0.2, y + h * 0.22, w * 0.6, h * 0.7);
  map.fillStyle = '#3f434c';
  map.fillRect(x + w * 0.2, y + h * 0.06, w * 0.6, h * 0.1);
  if (noise > 0.66) {
    light.fillStyle = `rgb(255 200 130 / ${noise * 0.75})`;
    light.fillRect(x + w * 0.2, y + h * 0.22, w * 0.6, h * 0.7);
  }
};

// Schaft: glattes blaugrünes Glas, das von unten nach oben durchläuft, kaum Fugen
const paintGlass = (map, light, x, y, w, h, noise) => {
  map.fillStyle = `hsl(${197 + noise * 10} 24% ${40 + noise * 10}%)`;
  map.fillRect(x, y, w, h);
  map.fillStyle = '#b3c3c9';
  map.fillRect(x, y, 3, h);
  map.fillStyle = '#6d858f';
  map.fillRect(x, y, w, 2);
  if (noise > 0.86) {
    light.fillStyle = `rgb(255 214 160 / ${(noise - 0.6) * 1.5})`;
    light.fillRect(x + 4, y + 4, w - 5, h * 0.5);
  }
};

// Bein und Kanzel: durchgehende Fensterbänder, jede Etage schwach erleuchtet
const paintBands = (map, light, x, y, w, h, noise) => {
  map.fillStyle = `hsl(203 38% ${30 + noise * 10}%)`;
  map.fillRect(x, y, w, h);
  map.fillStyle = '#b4c3cb';
  map.fillRect(x, y, w, h * 0.12);
  map.fillStyle = '#6b818c';
  map.fillRect(x, y, 2, h);
  light.fillStyle = `rgb(${noise > 0.6 ? '255 214 160' : '150 205 235'} / ${0.12 + noise * 0.38})`;
  light.fillRect(x + 2, y + h * 0.2, w - 2, h * 0.24);
};

export function buildTower(world) {
  const { x, z, base, deck, yaw } = TOWER;
  const skin = (paint, size, tiles, roughness, metalness, glow) => {
    const [map, light] = facade(...size, ...tiles, paint);
    return new THREE.MeshStandardMaterial({ map, roughness, metalness, emissive: 0xffffff, emissiveMap: light, emissiveIntensity: glow, side: THREE.DoubleSide });
  };
  const grid = skin(paintGrid, [16, 32], [10, 9], 0.7, 0.2, 0.85);
  const glass = skin(paintGlass, [20, 48], [8, 12], 0.16, 0.45, 0.85);
  const bands = skin(paintBands, [24, 32], [10, 8], 0.14, 0.4, 0.9);
  const limestone = new THREE.MeshStandardMaterial({ color: 0x9a9ca3, roughness: 0.8 });
  const shell = new THREE.MeshStandardMaterial({ color: 0xc3ccd2, roughness: 0.32, metalness: 0.3, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3d3e4b, roughness: 0.6, metalness: 0.2 });
  const deckMaterial = new THREE.MeshStandardMaterial({ color: 0x50546a, roughness: 0.6, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc6d0d6, roughness: 0.3, metalness: 0.35 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb98345, roughness: 0.4, metalness: 0.45 });
  const pane = new THREE.MeshStandardMaterial({ color: 0xaec4ea, roughness: 0.1, transparent: true, opacity: 0.3 });
  const hall = new THREE.MeshBasicMaterial({ color: 0xf0b878 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffdca4 });
  const ice = new THREE.MeshBasicMaterial({ color: 0xdfe9ff });
  const teal = new THREE.MeshBasicMaterial({ color: 0x35b4dc });

  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  world.scene.add(group);
  const add = (geometry, material, px, py, pz, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    parent.add(mesh);
    return mesh;
  };

  // Kollisionsquader in Turmkoordinaten
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const block = (x0, x1, z0, z1, bottom, top) => {
    const lx = (x0 + x1) / 2;
    const lz = (z0 + z1) / 2;
    world.boxes.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, angle: yaw, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, bottom, top });
  };
  const box = (w, h, d, material, px, py, pz) => add(new THREE.BoxGeometry(w, h, d), material, px, py, pz);
  // Träger zwischen zwei Punkten
  const beam = (from, to, w, d, material) => {
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const mesh = add(new THREE.BoxGeometry(w, way.length(), d), material, ...a.clone().addScaledVector(way, 0.5).toArray());
    const length = way.length();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
    // Hitbox aus kurzen Stücken, dünne Zierleisten bleiben ohne
    for (let d = 0; w >= 0.4 && d < length; d += 0.8) {
      const p = a.clone().addScaledVector(way, d + 0.4);
      const [hx, hy, hz] = [w / 2 + Math.abs(way.x) * 0.4, 0.2 + Math.abs(way.y) * 0.4, 0.2 + Math.abs(way.z) * 0.4];
      block(p.x - hx, p.x + hx, p.z - hz, p.z + hz, p.y - hy, p.y + hy);
    }
    return mesh;
  };

  const { half: gap, bottom: sill, top: lintel } = HATCH;
  const LOW_EDGE = base - 4;
  // Leiste ohne Hitbox zwischen zwei Punkten
  const bar = (from, to, w, d, material, parent = group) => {
    const a = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(a);
    const mesh = add(new THREE.BoxGeometry(w, way.length() + 0.02, d), material, ...a.clone().addScaledVector(way, 0.5).toArray(), parent);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
    return mesh;
  };
  // Viele gleiche Quader [x, y, z, Breite, Höhe, Tiefe] in einem Zeichenaufruf
  const many = (list, material) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
    list.forEach(([px, py, pz, w, h, d], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w, h, d).setPosition(px, py, pz)));
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  // Profil an einer Linie [z, y] entlang, x0(z) außen bis x1(z) innen, dick = Stärke quer zur Linie
  const sweep = (line, outer, innerX, thick, material) => {
    const rows = line.map(([pz, py], i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nz, ny] = [-(b[1] - a[1]) / l * thick / 2, (b[0] - a[0]) / l * thick / 2];
      const [o, n] = [outer(pz), innerX(pz)];
      return [[o, py + ny, pz + nz], [o, py - ny, pz - nz], [n, py - ny, pz - nz], [n, py + ny, pz + nz], [o, py + ny, pz + nz]];
    });
    for (const side of [-1, 1]) add(sheet(rows.map(row => row.map(([px, py, pz]) => [px * side, py, pz]))), material, 0, 0, 0);
  };
  const levels = (from, to, step, extra = []) => {
    const list = [...extra.filter(y => y > from && y < to), from, to];
    for (let y = from + step; y < to - step * 0.4; y += step) if (!extra.some(e => Math.abs(e - y) < step * 0.3)) list.push(y);
    return list.sort((a, b) => a - b);
  };
  const open = (y0, y1) => y0 >= sill - 0.01 && y1 <= lintel + 0.01;

  // ---------- Schaft: glatte Glashaut, hinten mit runden Ecken, vorn vom Bogen begrenzt ----------
  const ROUND = 5;
  // Halber Grundriss von der Vorderkante zur Mitte der Rückseite
  const plan = (y, front, half) => {
    const points = [];
    for (let i = 0; i <= 8; i++) { const pz = lerp(front, REAR - ROUND, i / 8); points.push([Math.min(half, wide(pz)), y, pz, pz]); }
    for (let i = 1; i <= 5; i++) {
      const a = i * Math.PI / 10;
      points.push([half - ROUND + Math.cos(a) * ROUND, y, REAR - ROUND + Math.sin(a) * ROUND, REAR - ROUND + a * ROUND]);
    }
    points.push([gap, y, REAR, REAR + 11], [-gap, y, REAR, REAR + 11 + gap * 2]);
    return points;
  };
  const full = (y, front, half) => {
    const right = plan(y, front, half);
    return [...right, ...right.slice(0, -2).reverse().map(([px, py, pz, u]) => [-px, py, pz, u])];
  };
  const BACK = 15; // Feld der Rückwand, durch das der Tunnel führt
  const body = levels(LOW_EDGE, deck - 14, 8, [sill, lintel]);
  for (let y = deck - 13; y <= deck - 2; y += 1) body.push(y);
  body.push(deck);
  add(sheet(body.map(y => full(y, archZ(y), W)), (i, j) => j === BACK && open(body[i - 1], body[i])), glass, 0, 0, 0);
  // Stück der Rückwand, das nur beim Start verschwindet
  const plug = new THREE.Group();
  group.add(plug);
  add(sheet([sill, lintel].map(y => [[gap, y, REAR, REAR + 11], [-gap, y, REAR, REAR + 11 + gap * 2]])), glass, 0, 0, 0, plug);
  // Senkrechte Rippen laufen vom Bogen bis unters Dach
  const ribs = [];
  for (let pz = 24; pz > -7; pz -= 4) for (const side of [-1, 1]) {
    const from = Math.max(LOW_EDGE, archY(pz));
    const to = pz > 14 ? deck + ROOF : deck - 1;
    if (to - from > 2) ribs.push([side * (W + 0.05), (from + to) / 2, pz, 0.3, to - from, 0.22]);
  }
  for (let px = -12; px <= 12; px += 4) if (Math.abs(px) > gap) ribs.push([px, (LOW_EDGE + deck + ROOF) / 2, REAR + 0.05, 0.22, deck + ROOF - LOW_EDGE, 0.3]);
  many(ribs, steel);

  // ---------- Unter dem Bogen: dunkles Raster, davor das ausgestellte Glasbein ----------
  const under = W - INSET;
  const join = arch.find(([pz, py]) => pz < legZ(py) + 1)[1]; // hier trifft das Bein den Bogen
  const legBack = y => Math.min(archZ(y), legZ(y) + lerp(15, 5, (y - base) / (join - base)));
  const floors = levels(LOW_EDGE, join, 6, [sill, lintel]);
  for (const side of [-1, 1]) {
    add(sheet(floors.map(y => [archZ(y), legBack(y)].map(pz => [side * under, y, pz, pz]))), grid, 0, 0, 0);
    add(sheet(floors.map(y => [legBack(y), legZ(y)].map(pz => [side * (under + 0.7), y, pz, pz]))), bands, 0, 0, 0);
  }
  const piers = [];
  for (let pz = 20; pz > FOOT; pz -= 3.2) {
    let top = LOW_EDGE;
    while (top < join && pz < archZ(top) - 0.5 && pz > legBack(top)) top += 1;
    if (top > LOW_EDGE + 4) for (const side of [-1, 1]) piers.push([side * under, (LOW_EDGE + top) / 2, pz, 0.9, top - LOW_EDGE, 0.8]);
  }
  many(piers, limestone);
  // Vorderseite mit der Luke
  const across = [-under - 0.7, -gap, gap, under + 0.7];
  add(sheet(floors.map(y => across.map(px => [px, y, legZ(y), px])), (i, j) => j === 2 && open(floors[i - 1], floors[i])), bands, 0, 0, 0);
  // Zwei Schiebetüren tragen dasselbe Fassadenbild und sind geschlossen nicht zu erkennen
  const doors = [-1, 1].map(side => {
    const door = new THREE.Group();
    group.add(door);
    const [a, b] = side < 0 ? [-gap, 0] : [0, gap];
    add(sheet([sill, lintel].map(y => [a, b].map(px => [px, y, legZ(y) - 0.03, px]))), bands, 0, 0, 0, door);
    return door;
  });
  const frame = new THREE.Shape([[-5, sill - 0.6], [5, sill - 0.6], [5, lintel + 0.6], [-5, lintel + 0.6]].map(p => new THREE.Vector2(...p)));
  frame.holes.push(new THREE.Path([[-3.2, 0], [-4.5, 2.6], [0, 7.8], [4.5, 2.6], [3.2, 0]].map(([px, py]) => new THREE.Vector2(px, py + sill + 0.1))));
  const sleeve = new THREE.ShapeGeometry(frame).rotateY(Math.PI);
  for (let i = 0, p = sleeve.attributes.position; i < p.count; i++) p.setZ(i, legZ(p.getY(i)) + 0.09);
  add(sleeve, dark, 0, 0, 0);
  const setHatch = amount => doors.forEach((door, i) => { door.position.x = (i ? 1 : -1) * amount * gap; });
  // Umlaufende Etagenkanten am Bein, an der Luke unterbrochen
  const sills = [];
  for (let y = base + 14; y < join - 4; y += 4) {
    const [front, back] = [legZ(y), legBack(y)];
    for (const side of [-1, 1]) sills.push([side * (under + 0.9), y, (front + back) / 2, 0.7, 0.3, back - front]);
    if (y > sill - 0.5 && y < lintel + 0.5) for (const side of [-1, 1]) sills.push([side * (gap + under + 1.2) / 2, y, front, under + 1.2 - gap, 0.3, 0.8]);
    else sills.push([0, y, front, under * 2 + 2.4, 0.3, 0.8]);
  }
  many(sills, steel);
  const legLine = floors.map(y => [legZ(y), y]);
  sweep(legLine, () => W + 0.1, () => W - 1.1, 0.9, shell);
  sweep(legLine.map(([pz, y]) => [pz - 0.5, y]), () => W - 0.1, () => W - 0.75, 0.14, ice); // leuchtende Beinkante
  sweep(floors.filter(y => y < join - 3).map(y => [legBack(y), y]), () => W + 0.05, () => under - 0.2, 0.8, shell);
  // Der Bogen selbst, läuft als Kante bis in die Spitze
  sweep(arch, pz => wide(pz) + 0.45, pz => wide(pz) - 2, 1.9, shell);
  sweep(arch.filter(([, y]) => y > base + 8), pz => wide(pz) + 0.5, pz => wide(pz) + 0.3, 0.3, ice);
  // Untersicht der Landebahn
  const belly = arch.filter(([, y]) => y >= join - 2);
  add(sheet(belly.map(([pz, y]) => [-1, -0.5, 0, 0.5, 1].map(k => [k * (wide(pz) - 1), y - 0.3 * (1 - k * k), pz, k * 14]))), shell, 0, 0, 0);
  many(belly.filter((_, i) => i % 3 === 1).map(([pz, y]) => [0, y - 0.5, pz, wide(pz) * 1.7, 0.35, 0.3]), dark);

  // ---------- Hitbox bis zum Deck ----------
  for (let y = base - 12; y < join; y += 6) {
    const front = Math.min(legZ(y + 3), archZ(y + 3)) - 0.4;
    block(-W, W, front, REAR - 2, y, Math.min(join, y + 6.01));
    block(-W + 2.5, W - 2.5, REAR - 2, REAR, y, Math.min(join, y + 6.01));
  }
  block(-W, W, NECK, REAR - 2, join, deck);
  block(-W + 2.5, W - 2.5, REAR - 2, REAR, join, deck);
  for (let pz = TIP; pz < NECK; pz += 1.5) { const half = wide(pz + 0.75); block(-half, half, pz, pz + 1.5, archY(pz + 0.75) - 0.9, deck); }

  // ---------- Eingang an der Straße ----------
  box(W * 2 + 4, 1.4, REAR - FOOT + 3, limestone, 0, base - 0.5, (REAR + FOOT) / 2);
  block(-W - 2, W + 2, FOOT - 1.5, REAR + 1.5, base - 6, base + 0.2);
  box(20, 9, 1.4, shell, 0, base + 4.6, FOOT - 0.1);
  box(17.6, 7.4, 0.3, lamp, 0, base + 4, FOOT - 0.85);
  for (let i = -5; i <= 5; i++) box(0.22, 7.4, 0.3, dark, i * 1.76, base + 4, FOOT - 1);
  box(24, 0.5, 5, shell, 0, base + 9.2, FOOT - 1.6);
  box(23, 0.1, 0.1, ice, 0, base + 9.2, FOOT - 4.15);
  block(-10, 10, FOOT - 0.9, FOOT, base - 1, base + 9);
  block(-12, 12, FOOT - 4.1, FOOT, base + 8.95, base + 9.45);

  // ---------- Kern über dem Deck und Flosse ----------
  const CORE = 14;    // vordere Wand der Einflughalle
  const top = [0, 6, 12, 18, ROOF, 27, 30, 34, 39, 45, 52, 59, PEAK];
  add(sheet(top.slice(0, 5).map(v => full(deck + v, CORE, W))), glass, 0, 0, 0);
  add(sheet(top.slice(4).map(v => full(deck + v, finZ(v), finW(v)))), glass, 0, 0, 0);
  // Stirnwand neben und über der Halle, darüber der Boden der überstehenden Flosse
  add(sheet(top.slice(0, 5).map(v => [-W, -13, 0, 13, W].map(px => [px, deck + v, CORE, px]))), glass, 0, 0, 0);
  box(W * 2, 0.3, CORE - finZ(ROOF) + 0.4, shell, 0, deck + ROOF - 0.16, (CORE + finZ(ROOF)) / 2);
  const crest = [];
  for (let i = 0; i <= 24; i++) { const v = lerp(ROOF, PEAK, i / 24); crest.push([finZ(v), deck + v]); }
  const width = pz => { let k = crest.findIndex(([z0]) => z0 >= pz); if (k < 0) k = crest.length - 1; return finW(crest[k][1] - deck); };
  // Schräge Glasfront der Flosse, darüber Lamellen
  add(sheet(crest.map(([pz, y]) => [-1, -0.5, 0, 0.5, 1].map(k => [k * finW(y - deck), y, pz, k * 16]))), bands, 0, 0, 0);
  many(crest.slice(3).flatMap(([pz, y]) => [[0, y, pz - 0.2, finW(y - deck) * 1.7, 0.18, 0.7]]), steel);
  sweep(crest, pz => width(pz) + 0.3, pz => width(pz) - 1.1, 1.1, shell);
  const crown = finW(PEAK);
  box(crown * 2 + 0.5, 0.9, REAR - finZ(PEAK), shell, 0, deck + PEAK, (REAR + finZ(PEAK)) / 2);
  for (const side of [-1, 1]) {
    box(0.4, 0.4, 0.4, new THREE.MeshBasicMaterial({ color: 0xff5a4a }), side * (crown - 0.6), deck + PEAK + 0.7, REAR - 1);
    bar([side * (W - ROUND * 0.3), LOW_EDGE, REAR - ROUND * 0.3], [side * (W - ROUND * 0.3), deck + ROOF, REAR - ROUND * 0.3], 0.5, 0.5, shell);
  }
  block(-W, W, CORE, REAR, deck, deck + ROOF);
  for (let v = ROOF; v < PEAK; v++) block(-finW(v + 0.5), finW(v + 0.5), finZ(v + 0.5) - 0.3, REAR, deck + v, deck + v + 1.01);
  block(-crown - 0.25, crown + 0.25, finZ(PEAK), REAR, deck + PEAK, deck + PEAK + 0.45);

  // ---------- Glaskanzel über der Landebahn ----------
  const LIFT = 10.4;    // lichte Höhe der Einflughalle
  const POD = { half: 14, tip: 11.5, front: -27, lean: -33 };
  const podHalf = pz => lerp(POD.half, POD.tip, THREE.MathUtils.clamp((8 - pz) / 40, 0, 1));
  const ground = pz => deck + LIFT + THREE.MathUtils.clamp((8 - pz) / 35, 0, 1) * 1.2;
  const podRow = k => {
    const front = lerp(POD.front, POD.lean, k);
    const y = pz => lerp(ground(pz), deck + ROOF, k);
    const right = [CORE, 4, -8, -18, front].map(pz => [podHalf(pz), y(pz), pz, pz]);
    return [...right, ...right.slice().reverse().map(([px, py, pz]) => [-px, py, pz, pz])];
  };
  add(sheet([0, 0.5, 1].map(podRow)), bands, 0, 0, 0);
  const lid = (k, material, lift = 0) => { // Boden und Dach aus demselben Umriss
    const row = podRow(k);
    add(sheet([row.slice(0, 5), row.slice(5).reverse()].map(r => r.map(([px, py, pz]) => [px, py + lift, pz]))), material, 0, 0, 0);
  };
  lid(0, new THREE.MeshStandardMaterial({ color: 0x8f9aa4, roughness: 0.5, emissive: 0x3a332b, side: THREE.DoubleSide }));
  lid(1, shell, 0.1);
  for (const k of [0, 0.5, 1]) {
    const row = podRow(k);
    for (let i = 1; i < row.length; i++) bar(row[i - 1].slice(0, 3), row[i].slice(0, 3), k === 0.5 ? 0.3 : 0.8, k === 0.5 ? 0.3 : 0.8, shell);
  }
  for (const side of [-1, 1]) {
    bar([side * podHalf(POD.front), ground(POD.front), POD.front], [side * podHalf(POD.lean), deck + ROOF, POD.lean], 0.7, 0.7, shell);
    for (let i = 1; i < 6; i++) {
      const px = side * i * 2;
      bar([px, ground(POD.front), POD.front - 0.1], [px * 0.98, deck + ROOF, POD.lean - 0.1], 0.14, 0.2, steel);
    }
  }
  bar([0, ground(POD.front), POD.front - 0.1], [0, deck + ROOF, POD.lean - 0.1], 0.14, 0.2, steel);
  // Zurückspringende Balkone unter der Kanzel
  for (const [i, drop] of [0.9, 1.8].entries()) {
    const front = POD.front + 3 + i * 4;
    for (const side of [-1, 1]) {
      const rail = inner => [CORE, front].map(pz => [side * (podHalf(pz) - inner - i * 0.7), ground(pz) - drop, pz]);
      bar(...rail(0.9), 1.6, 0.25, shell);
      bar(...rail(1.8), 0.08, 0.08, i ? lamp : ice);
    }
  }
  many([-20, -12, -4, 4, 11].flatMap(pz => [-6, 6].map(px => [px, ground(pz) - 0.08, pz, 5, 0.1, 0.5])), lamp);
  // Hitbox der Kanzel: genauer Umriss mit schräger Front bis zur Dachkante, darunter der ansteigende Boden und die Balkone
  const SILL = LIFT + 1.2;
  const shape = (v, grow) => {
    const front = lerp(POD.front, POD.lean, (v - SILL) / (ROOF - SILL)) - grow;
    const right = [CORE, 4, -8, -18, front].map(pz => [podHalf(pz) + grow, pz]);
    return { y: deck + v, points: [...right, ...right.slice().reverse().map(([px, pz]) => [-px, pz])].map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c]) };
  };
  world.solids.push(makeSolid([shape(SILL, 0.1), shape(ROOF - 0.4, 0.1), shape(ROOF - 0.4, 0.4), shape(ROOF + 0.1, 0.4)]));
  for (let pz = CORE - 3; pz >= -25; pz -= 3) {
    const half = podHalf(pz + 1.5);
    block(-half, half, pz, pz + 3, ground(pz + 1.5) - 0.15, deck + SILL + 0.05);
    for (const [i, drop] of [0.9, 1.8].entries()) if (pz >= POD.front + 3 + i * 4 - 1.5) for (const side of [-1, 1]) {
      const middle = side * (half - 0.9 - i * 0.7);
      block(middle - 0.8, middle + 0.8, pz, pz + 3, ground(pz + 1.5) - drop - 0.13, ground(pz + 1.5)); // bis zum Boden der Kanzel, damit niemand im Spalt klemmt
    }
  }
  // Schräge Stützen tragen die Kanzel
  for (const side of [-1, 1]) beam([side * 14.6, deck, 2], [side * 12.6, deck + LIFT + 0.3, -9], 0.7, 0.9, shell);

  // ---------- Das Zeichen an beiden Seiten: Ring und A ----------
  const sign = new THREE.Vector3(0, deck + 11.5, 21);
  const letter = [
    [[-0.86, -1.2], [-0.46, -1.2], [0.36, 1.2], [-0.02, 1.2]],
    [[0.12, 1.2], [0.52, 1.2], [0.52, -0.72], [0.12, -0.72]],
    [[-0.36, -0.42], [0.66, -0.42], [0.66, -0.66], [1.02, -0.27], [0.66, 0.12], [0.66, -0.12], [-0.24, -0.12]],
  ];
  for (const side of [-1, 1]) {
    const badge = new THREE.Group();
    badge.position.set(side * (W + 0.2), sign.y, sign.z);
    badge.rotation.y = side * Math.PI / 2;
    group.add(badge);
    add(new THREE.CylinderGeometry(8.9, 8.9, 0.4, 48).rotateX(Math.PI / 2), dark, 0, 0, -0.08, badge); // geschlossen, der Ring ragt vorn über die Wand hinaus
    add(new THREE.TorusGeometry(9, 0.75, 10, 64), shell, 0, 0, 0.3, badge);
    add(new THREE.TorusGeometry(8.1, 0.24, 8, 64), ice, 0, 0, 0.6, badge);
    for (const points of letter) {
      const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(px * 8, py * 8)));
      add(new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 1 }), shell, 0, 0, 0.5, badge);
      add(new THREE.ShapeGeometry(shape), teal, 0, 0, 1.63, badge);
    }
    // Hitbox in waagerechten Scheiben: Ring mit Grund, davor die Buchstabenteile
    const layer = (from, to, py, out) => {
      const [a, b] = [sign.z - side * from, sign.z - side * to];
      const [near, far] = [side * (W - 0.3), side * (W + out)];
      block(Math.min(near, far), Math.max(near, far), Math.min(a, b), Math.max(a, b), sign.y + py - 0.41, sign.y + py + 0.41);
    };
    for (let py = -9.4; py < 9.8; py += 0.8) {
      const half = Math.sqrt(Math.max(0, 9.75 ** 2 - py ** 2));
      layer(-half, half, py, 1.25);
      for (const points of letter) {
        const cuts = points.flatMap(([ax, ay], i) => {
          const [bx, by] = points[(i + 1) % points.length];
          const t = (py / 8 - ay) / (by - ay);
          return t >= 0 && t <= 1 ? [lerp(ax, bx, t) * 8] : [];
        });
        if (cuts.length > 1) layer(Math.min(...cuts), Math.max(...cuts), py, 1.9);
      }
    }
  }

  // ---------- Landebahn ----------
  const edge = [];
  for (let i = 0; i <= 16; i++) { const pz = lerp(CORE + 1, TIP, i / 16); edge.push([wide(pz), pz]); }
  for (const a of [0.35, 0.8, 1.2]) edge.push([Math.cos(a) * 5.5, TIP - Math.sin(a) * 2.6]); // runde Nase
  const rim = k => [...edge.map(([px, pz]) => [px * k, pz]), ...edge.slice().reverse().map(([px, pz]) => [-px * k, pz])];
  add(slab(rim(1), 0.5), deckMaterial, 0, deck, 0);
  add(slab(rim(1.015), 0.2), ice, 0, deck - 0.5, 0);
  add(slab(rim(1.008), 0.9), shell, 0, deck - 0.7, 0);
  block(-4, 4, TIP - 2.4, TIP, deck - 1.6, deck);
  const marks = { ice: [], lamp: [] };
  for (let pz = TIP + 3; pz < -8; pz += 4) marks.ice.push([0, deck + 0.03, pz, 0.4, 0.05, 2.2]);
  for (let pz = TIP + 1; pz < CORE; pz += 3) for (const side of [-1, 1]) marks.lamp.push([side * (wide(pz) - 0.7), deck + 0.05, pz, 0.25, 0.12, 0.8]);
  for (let i = -3; i <= 3; i++) if (i) marks.ice.push([i * 1.1, deck + 0.03, TIP + 5, 0.55, 0.05, 4]);
  many(marks.ice, ice);
  many(marks.lamp, lamp);
  // Winkel aus Licht führen zum Aufzug
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) box(2.6, 0.05, 0.24, i % 2 ? ice : lamp, side * 3.2, deck + 0.03, -36 + i * 4.6).rotation.y = side * 0.55;
  add(new THREE.RingGeometry(5.6, 5.9, 48).rotateX(-Math.PI / 2), ice, 0, deck + 0.03, 0);
  add(new THREE.RingGeometry(SHAFT + 0.05, SHAFT + 0.25, 40).rotateX(-Math.PI / 2), lamp, 0, deck + 0.03, 0);
  // Gläserne Brüstung an den Seiten der Halle
  for (const side of [-1, 1]) {
    box(0.08, 1.2, 12, pane, side * (W - 0.5), deck + 0.6, 8).castShadow = false;
    box(0.14, 0.1, 12, steel, side * (W - 0.5), deck + 1.22, 8);
    block(side * (W - 0.5) - 0.1, side * (W - 0.5) + 0.1, 2, CORE, deck, deck + 1.25);
  }
  // Erleuchtete Halle hinter dem Aufzug
  box(26, 9.4, 0.4, shell, 0, deck + 4.7, CORE - 0.1);
  box(24.6, 8.4, 0.4, hall, 0, deck + 4.4, CORE - 0.18);
  many([-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10].map(px => [px, deck + 4.4, CORE - 0.4, 0.14, 8.4, 0.2]), dark);

  // Lichtsäule, damit der Turm von überall zu finden ist
  const pillar = add(new THREE.CylinderGeometry(0.4, 1.2, 80, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), 0, deck + PEAK + 40, REAR - 4);
  pillar.castShadow = pillar.receiveShadow = false;

  // ---------- Schacht ----------
  const shaft = new THREE.Group();
  shaft.position.set(x, 0, z);
  world.scene.add(shaft);
  // Schacht unter dem Deck, Querstollen und kurzer Schacht hinauf in die Halle
  const dim = new THREE.MeshStandardMaterial({ color: 0x4a4b58, roughness: 0.6, metalness: 0.3, side: THREE.BackSide });
  const riser = (y0, y1, pz) => {
    const length = y1 - y0;
    add(new THREE.CylinderGeometry(SHAFT, SHAFT, length, 32, 1, true), dim, 0, y0 + length / 2, pz, shaft).castShadow = false;
    const count = Math.max(1, Math.floor(length / 4));
    const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(SHAFT - 0.06, 0.09, 6, 40).rotateX(Math.PI / 2), lamp, count);
    for (let i = 0; i < count; i++) rings.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, y0 + 2 + i * 4, pz));
    rings.frustumCulled = false;
    shaft.add(rings);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      add(new THREE.BoxGeometry(0.1, length, 0.1), ice, Math.cos(a) * 2.3, y0 + length / 2, pz + Math.sin(a) * 2.3, shaft).castShadow = false;
    }
  };
  shaft.rotation.y = yaw;
  riser(LOW + 4.4, deck - 0.1, 0);
  riser(LOW + 4.4, VAULT.floor, HALL);
  add(new THREE.CylinderGeometry(3.4, 3.4, HALL + 6.4, 28).rotateX(Math.PI / 2), dim, 0, LOW + 1.6, HALL / 2, shaft).castShadow = false;
  const hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(3.32, 0.09, 6, 40), lamp, 16);
  for (let i = 0; i < 16; i++) hoops.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, LOW + 1.6, 3 + i * 6));
  hoops.frustumCulled = false;
  shaft.add(hoops);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.12, HALL), ice, side * 2, LOW - 0.9, HALL / 2, shaft).castShadow = false;
  // ---------- Fahrplattform mit Haltearmen ----------
  const platform = new THREE.Group();
  platform.position.set(x, deck, z);
  platform.rotation.y = yaw;
  world.scene.add(platform);
  add(new THREE.CylinderGeometry(2.25, 2.05, 0.4, 40), dark, 0, -0.2, 0, platform);
  add(new THREE.RingGeometry(1.7, 1.84, 6).rotateX(-Math.PI / 2), ice, 0, 0.02, 0, platform);
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.25, 0, 1.35);
    platform.add(arm);
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [side * 0.12, 0.7, 0.1], [0, 1.3, -0.1], [side * -0.62, 1.5, -0.72]].map(p => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve, 20, 0.075, 8), bronze, 0, 0, 0, arm);
    add(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 12), dark, 0, 0.1, 0, arm);
    add(new THREE.SphereGeometry(0.12, 14, 10), ice, side * -0.62, 1.5, -0.72, arm);
    return { arm, side };
  });
  const setArms = closed => {
    for (const { arm, side } of arms) arm.rotation.set((1 - closed) * 0.75, 0, side * (closed - 1) * 0.8);
  };
  setArms(0);

  return { group, platform, setArms, shaft, setHatch, plug };
}
// ---------- Andocken und Fahren ----------

const PULL = 1.1;
const LOCK = 0.7;
const DOWN = 5.4;  // Schacht
const ACROSS = 2.8; // Querstollen
const HALLWARD = 2.2; // von unten durch den Boden der Halle
const RIDE = DOWN + ACROSS + HALLWARD;
const RELEASE = 0.6;

export class Lift {
  constructor(tower, player, world, sound) {
    Object.assign(this, { tower, player, world, sound, active: false, time: 0 });
    this.from = new THREE.Vector3();
  }

  // 'down' auf dem Landedeck, 'up' im Keller, sonst null
  get ready() {
    const { position: p, speed } = this.player;
    if (this.active || this.player.suitUp) return null;
    if (this.player.carried) return null;
    if (this.world.inVault(p.x, p.y, p.z)) return Math.hypot(p.x - VAULT.x, p.z - VAULT.z) < 2.4 && !this.player.flying && (this.player.suited || this.player.portable) ? 'up' : null;
    const distance = Math.hypot(p.x - TOWER.x, p.z - TOWER.z);
    return this.player.suited && distance < 6 && p.y > TOWER.deck - 1 && p.y < TOWER.deck + 9 && speed < 30 ? 'down' : null;
  }

  start() {
    const way = this.ready;
    if (!way) return;
    const { player } = this;
    this.active = true;
    this.time = 0;
    this.stage = 0;
    this.down = way === 'down';
    this.from.copy(player.position);
    this.turn = player.heading;
    this.spin = Math.atan2(Math.sin(TOWER.yaw - this.turn), Math.cos(TOWER.yaw - this.turn));
    player.carried = true;
    player.charge = 0;
    player.velocity.set(0, 0, 0);
    this.sound.play('charge');
  }

  skip() {
    if (this.stage === 2) this.time = Math.max(this.time, PULL + LOCK + RIDE - 0.05);
  }

  update(dt) {
    if (!this.active) return;
    const { player, tower } = this;
    const t = this.time += dt;
    const pull = smoothstep(t, 0, PULL);
    // Rückweg ist dieselbe Strecke rückwärts
    const ridden = THREE.MathUtils.clamp(t - PULL - LOCK, 0, RIDE);
    const k = this.down ? ridden : RIDE - ridden;
    this.across = smoothstep(k, DOWN, DOWN + ACROSS);
    const { platform } = tower;
    platform.position.set(
      lerp(TOWER.x, VAULT.x, this.across),
      k < DOWN + ACROSS ? lerp(TOWER.deck, LOW, smoothstep(k, 0, DOWN)) : lerp(LOW, VAULT.floor + VAULT.dock, smoothstep(k, DOWN + ACROSS, RIDE)),
      lerp(TOWER.z, VAULT.z, this.across)
    );
    player.position.lerpVectors(this.from, platform.position, pull);
    // In der Halle blickt die Figur zur Regalwand
    player.heading = this.turn + this.spin * pull + (this.down ? Math.PI * this.across : 0);    tower.setArms(smoothstep(t, PULL, PULL + LOCK * 0.7) * (1 - smoothstep(t, PULL + LOCK + RIDE, PULL + LOCK + RIDE + RELEASE)));
    if (this.stage === 0 && t >= PULL) {
      this.stage = 1;
      if (player.flying) player.emit('land', 0.4);
      player.flying = false;
    } else if (this.stage === 1 && t >= PULL + LOCK) {
      this.stage = 2;
      this.sound.play('clamp');
      this.sound.play('lift');
    } else if (this.stage === 2 && t >= PULL + LOCK + RIDE) {
      this.stage = 3;
      this.sound.play('mask');
    } else if (this.stage === 3 && t >= PULL + LOCK + RIDE + RELEASE) {
      this.active = false;
      player.carried = false;
    }
  }

  reset() {
    this.active = false;
    this.player.carried = false;
    this.tower.platform.position.set(TOWER.x, TOWER.deck, TOWER.z);
    this.tower.setArms(0);
  }

  // Kamera: außen weit, im Schacht eng über der Figur, in der Halle wieder weit
  placeCamera(camera, pivot) {
    const { position: p } = this.player;
    const eye = p.y + 2.7;
    const outside = 1 - smoothstep(TOWER.deck - p.y, 0, 2);
    const inHall = this.across === 1 ? smoothstep(eye, VAULT.floor + 0.3, VAULT.floor + 3) : 0;
    const distance = lerp(1.75, 6.6, Math.max(outside, inHall));
    const angle = TOWER.yaw + Math.PI + 0.65 * (1 - this.across);
    camera.position.set(p.x + Math.sin(angle) * distance, eye, p.z + Math.cos(angle) * distance);    pivot.set(p.x, p.y + 1.15, p.z);
    camera.lookAt(pivot);
  }
}
