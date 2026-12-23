// tower.js – "Die Spindel": Glasturm auf einem Art-déco-Hochhaus mit Landeplattform, Startluke und Aufzug zur Anzughalle
import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;

// yaw: Vorderseite zeigt zum Hudson. deck = Höhe der Landefläche, vault = Keller unter der Straße
export const TOWER = { x: -211, z: -130, base: 5, deck: 128, yaw: 0.129 };
// Anzughalle tief unter der Straße, distance Meter hinter dem Turm. front/back/pad: Abstände von ihrer Mitte
const HALL = 126;
export const VAULT = {
  x: TOWER.x + HALL * Math.sin(TOWER.yaw), z: TOWER.z + HALL * Math.cos(TOWER.yaw), distance: HALL,
  floor: -60, ceiling: -30, dock: 0.6, front: -36, back: 27, wide: 26, narrow: 15, pad: -22,
};
// Verborgene Luke in der Glasfront
export const HATCH = { half: 4.6, bottom: 87.5, top: 95.5, front: -6 };
const LOW = -70; // hier fährt der Aufzug unter der Halle durch
const SHAFT = 2.4;

// Körper aus einem Umriss in der Vorderansicht (gegen den Uhrzeigersinn), Texturmaß in Metern.
// open lässt waagerechte Flächen weg, damit der Aufzugschacht frei bleibt
function prism(points, z0, z1, open = false, hole = []) {
  const position = [];
  const uv = [];
  const put = (px, py, pz, u) => { position.push(px, py, pz); uv.push(u, py); };
  const flat = points.map(([px, py]) => new THREE.Vector2(px, py));
  // hole: gemeinsame Öffnung in Vorder- und Rückseite
  const all = [...points, ...hole];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, hole.length ? [hole.map(([px, py]) => new THREE.Vector2(px, py))] : [])) {
    for (const i of [a, b, c]) put(...all[i], z1, all[i][0]);
    for (const i of [a, c, b]) put(...all[i], z0, all[i][0]);
  }
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (open && a[1] === b[1]) return;
    for (const [p, pz] of [[a, z1], [a, z0], [b, z0], [a, z1], [b, z0], [b, z1]]) put(...p, pz, pz);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

const rect = (half, y0, y1) => [[-half, y0], [half, y0], [half, y1], [-half, y1]];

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

// Altbau: Steinwand, schmale Fensterbahnen, Bronzebrüstung mit Winkelmuster
const paintDeco = (map, light, x, y, w, h, noise) => {
  map.fillStyle = '#e2cda9';
  map.fillRect(x, y, w, h);
  map.fillStyle = '#94703f';
  map.fillRect(x + w * 0.2, y, w * 0.6, h);
  map.strokeStyle = '#c99a55';
  map.lineWidth = 2;
  for (const d of [4, 10]) {
    map.beginPath();
    map.moveTo(x + w * 0.22, y + d + 7);
    map.lineTo(x + w * 0.5, y + d);
    map.lineTo(x + w * 0.78, y + d + 7);
    map.stroke();
  }
  for (const side of [0.24, 0.53]) {
    map.fillStyle = '#2a2d3a';
    map.fillRect(x + w * side, y + h * 0.36, w * 0.23, h * 0.6);
    if (noise > 0.5) {
      light.fillStyle = `rgb(255 196 120 / ${0.4 + noise * 0.5})`;
      light.fillRect(x + w * side, y + h * 0.36, w * 0.23, h * 0.6);
    }
  }
};

// Neubau: bündiges Glas mit feinen Sprossen, einzelne Räume hell
const paintGlass = (map, light, x, y, w, h, noise) => {
  map.fillStyle = `hsl(${216 + noise * 8} 42% ${46 + noise * 14}%)`;
  map.fillRect(x, y, w, h);
  map.fillStyle = '#b9c4d6';
  map.fillRect(x, y, w, 3);
  map.fillStyle = '#66758f';
  map.fillRect(x, y, 2, h);
  if (noise > 0.74) {
    light.fillStyle = `rgb(255 214 160 / ${(noise - 0.5) * 1.3})`;
    light.fillRect(x + 3, y + 5, w - 4, h - 12);
  }
  light.fillStyle = 'rgb(190 210 255 / .3)';
  light.fillRect(x, y, w, 2);
};

export function buildTower(world) {
  const { x, z, base, deck, yaw } = TOWER;
  const [decoMap, decoLight] = facade(22.4, 32, 8, 8, paintDeco);
  const [glassMap, glassLight] = facade(16, 32, 10, 8, paintGlass);
  const masonry = new THREE.MeshStandardMaterial({ map: decoMap, roughness: 0.85, emissive: 0xffffff, emissiveMap: decoLight, emissiveIntensity: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ map: glassMap, roughness: 0.18, metalness: 0.25, emissive: 0xffffff, emissiveMap: glassLight, emissiveIntensity: 0.85 });
  const limestone = new THREE.MeshStandardMaterial({ color: 0xe6d3ae, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3d3e4b, roughness: 0.6, metalness: 0.2 });
  const deckMaterial = new THREE.MeshStandardMaterial({ color: 0x50546a, roughness: 0.6, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xdde2ec, roughness: 0.35, metalness: 0.3 });
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb98345, roughness: 0.4, metalness: 0.45 });
  const pane = new THREE.MeshStandardMaterial({ color: 0xaec4ea, roughness: 0.1, transparent: true, opacity: 0.3 });
  const hall = new THREE.MeshBasicMaterial({ color: 0xf0b878 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x8c5a38, roughness: 0.7 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffdca4 });
  const ice = new THREE.MeshBasicMaterial({ color: 0xdfe9ff });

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

  // ---------- Altbau: drei Stufen im Art déco, hinten bündig ----------
  const BAY = 2.8;
  const BACK = 14;
  const piers = [];
  let floor = base;
  for (const [half, front, top] of [[14, -14, 27], [11.2, -11.2, 43], [8.4, -8.4, 55]]) {
    add(prism(rect(half, floor - 4, top), front, BACK, true), masonry, 0, 0, 0);
    add(slab([[-half, front], [half, front], [half, BACK], [-half, BACK]], 0.4), limestone, 0, top, 0);
    block(-half - 0.35, half + 0.35, front - 0.35, BACK + 0.35, floor === base ? base - 12 : floor - 1, top); // samt Pfeilern
    // Pfeiler laufen durch und überragen die Kante, zur Mitte hin höher
    const pier = (px, pz, along, span) => piers.push([px, pz, floor - 4, top + 0.7 + 1.7 * (1 - Math.abs(along) / span)]);
    for (let k = -Math.round(half / BAY); k <= Math.round(half / BAY); k++) {
      pier(k * BAY, front, k * BAY, half);
      pier(k * BAY, BACK, k * BAY, half);
    }
    const middle = (front + BACK) / 2;
    for (let pz = front + BAY; pz < BACK - 0.1; pz += BAY) for (const side of [-half, half]) pier(side, pz, pz - middle, (BACK - front) / 2);
    // Bronzegesims und warmes Licht hinter der Brüstung
    for (const side of [-1, 1]) {
      box(0.5, 0.45, BACK - front + 0.5, bronze, side * half, top - 1.1, middle);
      box(0.12, 0.12, BACK - front - 1, lamp, side * (half - 0.6), top + 0.1, middle);
      // Gestufte Eckaufsätze
      for (const [size, h] of [[1.9, 1.6], [1.3, 3], [0.7, 4.6]]) {
        const [px, pz] = [side * (half - 0.4), front + 0.4];
        box(size, h, size, size < 1 ? bronze : limestone, px, top + h / 2, pz);
        block(px - size / 2, px + size / 2, pz - size / 2, pz + size / 2, top - 1, top + h);
      }
    }
    box(half * 2 + 0.5, 0.45, 0.5, bronze, 0, top - 1.1, front);
    box(half * 2 + 0.5, 0.45, 0.5, bronze, 0, top - 1.1, BACK);
    box(half * 2 - 1, 0.12, 0.12, lamp, 0, top + 0.1, front + 0.6);
    floor = top;
  }
  const columns = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 1, 0.75), limestone, piers.length);
  piers.forEach(([px, pz, y0, y1], i) => columns.setMatrixAt(i, new THREE.Matrix4().makeScale(1, y1 - y0, 1).setPosition(px, (y0 + y1) / 2, pz)));
  columns.castShadow = columns.receiveShadow = true;
  columns.frustumCulled = false;
  group.add(columns);
  // Portal zur Straße mit Strahlenkranz
  box(8.6, 10, 1, bronze, 0, base + 5, -14.3);
  box(6.4, 8.4, 0.3, lamp, 0, base + 4.2, -14.75);
  for (const px of [-1.6, 0, 1.6]) box(0.22, 8.4, 0.3, dark, px, base + 4.2, -14.95);
  box(10, 0.4, 3, bronze, 0, base + 8.6, -15.4);
  block(-4.3, 4.3, -15, -14, base - 1, base + 10);
  block(-5, 5, -16.9, -14, base + 8.4, base + 8.8);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.36;
    beam([Math.sin(a) * 1.4, base + 10.2 + Math.cos(a) * 1.4, -14.6], [Math.sin(a) * (6.6 - Math.abs(i) * 0.7), base + 10.2 + Math.cos(a) * (6.6 - Math.abs(i) * 0.7), -14.6], 0.4, 0.4, bronze);
  }

  // ---------- Glasturm: wächst aus dem Altbau und wird nach oben breiter ----------
  const FOOT = 54;
  const SHOULDER = deck - 3;  // darüber geht nur noch der hintere Teil weiter
  const TERRACE = 147;
  const TIP = 171;
  const FRONT = -6;
  const SET = 5;              // Vorderkante des oberen Teils
  const REAR = 13.2;
  const NOTCH = 4;            // halbe Breite der Terrasse
  const wide = y => 8 + (y - FOOT) * 0.0427;
  const inner = y => lerp(NOTCH, wide(TIP) - 0.5, (y - TERRACE) / (TIP - TERRACE));
  const { half: gap, bottom: sill, top: lintel } = HATCH;
  add(prism([[-wide(FOOT), FOOT], [wide(FOOT), FOOT], [wide(SHOULDER), SHOULDER], [-wide(SHOULDER), SHOULDER]], FRONT, REAR, true, [[-gap, sill], [-gap, lintel], [gap, lintel], [gap, sill]]), glass, 0, 0, 0);
  // Zwei Schiebetüren tragen dasselbe Fassadenbild und sind geschlossen nicht zu erkennen
  const doors = [-1, 1].map(side => {
    const door = new THREE.Group();
    group.add(door);
    const [a, b] = side < 0 ? [-gap, 0] : [0, gap];
    add(prism([[a, sill], [b, sill], [b, lintel], [a, lintel]], FRONT - 0.01, FRONT + 0.05), glass, 0, 0, 0, door);
    return door;
  });
  add(new THREE.BoxGeometry(0.3, lintel - sill, 0.3), ice, 0, (sill + lintel) / 2, FRONT - 0.1, doors[1]);
  const sleeve = new THREE.Shape([[-5, sill - 0.6], [5, sill - 0.6], [5, lintel + 0.6], [-5, lintel + 0.6]].map(p => new THREE.Vector2(...p)));
  sleeve.holes.push(new THREE.Path([[-3.2, 0], [-4.5, 2.6], [0, 7.8], [4.5, 2.6], [3.2, 0]].map(([px, py]) => new THREE.Vector2(px, py + sill + 0.1))));
  add(new THREE.ShapeGeometry(sleeve).rotateY(Math.PI), dark, 0, 0, FRONT + 0.08);
  const setHatch = open => doors.forEach((door, i) => { door.position.x = (i ? 1 : -1) * open * gap; });
  // Stück der Rückwand, das nur beim Start verschwindet
  const plug = new THREE.Group();
  group.add(plug);
  add(prism([[-gap, sill], [gap, sill], [gap, lintel], [-gap, lintel]], REAR - 0.05, REAR), glass, 0, 0, 0, plug);
  const rib = (k, side, pz, y0, y1, parent = group) => parent.add(beam([side * k * wide(y0), y0, pz], [side * k * wide(y1), y1, pz], 0.16, 0.5, steel));
  const w = wide(SHOULDER);
  add(slab([[-w, FRONT], [w, FRONT], [w, REAR], [-w, REAR]], 0.3), steel, 0, SHOULDER, 0);
  add(prism([
    [-w, SHOULDER], [w, SHOULDER], [wide(TIP), TIP], [inner(TIP), TIP], [NOTCH, TERRACE],
    [-NOTCH, TERRACE], [-inner(TIP), TIP], [-wide(TIP), TIP],
  ], SET, REAR), glass, 0, 0, 0);
  for (let y = FOOT; y < SHOULDER - 1; y += 11.83) block(-wide(y + 6), wide(y + 6), FRONT, REAR, y, Math.min(SHOULDER, y + 11.84));
  block(-wide(136), wide(136), SET, REAR, SHOULDER, TERRACE);
  for (let y = TERRACE; y < TIP; y += 2) {
    const [a, b] = [inner(y + 1), wide(y + 1)];
    block(a, b, SET, REAR, y, y + 2);
    block(-b, -a, SET, REAR, y, y + 2);
  }
  // Helle Kanten, dazu schmale Rippen, die sich nach oben auffächern
  for (const side of [-1, 1]) {
    for (const [pz, y0, y1] of [[FRONT, FOOT, SHOULDER], [REAR, FOOT, TIP], [SET, SHOULDER, TIP]]) beam([side * wide(y0), y0, pz], [side * wide(y1), y1, pz], 0.45, 0.45, steel);
    for (const pz of [SET, REAR]) beam([side * NOTCH, TERRACE, pz], [side * inner(TIP), TIP, pz], 0.4, 0.4, steel);
    beam([side * (NOTCH - 0.06), TERRACE, SET + 0.5], [side * (inner(TIP) - 0.06), TIP, SET + 0.5], 0.1, 0.14, ice);
    beam([side * (NOTCH - 0.06), TERRACE, REAR - 0.5], [side * (inner(TIP) - 0.06), TIP, REAR - 0.5], 0.1, 0.14, ice);
    box(0.6, 0.45, REAR - SET, steel, side * (wide(TIP) - 0.25), TIP, (SET + REAR) / 2);
    for (const k of [0.33, 0.67]) {
      for (const [pz, end, cover] of [[FRONT - 0.1, SHOULDER, doors[side < 0 ? 0 : 1]], [REAR + 0.1, TERRACE, plug]]) {
        rib(k, side, pz, FOOT, sill);
        rib(k, side, pz, sill, lintel, k < 0.5 ? cover : group);
        rib(k, side, pz, lintel, end);
      }
    }
  }
  // Lichtband zeigt außen, wo der Aufzug fährt
  for (const [y0, y1] of [[56, sill], [lintel, SHOULDER]]) box(0.3, y1 - y0, 0.3, ice, 0, (y0 + y1) / 2, FRONT - 0.1);
  add(slab([[-9, -6.8], [9, -6.8], [9, 13.9], [-9, 13.9]], 0.6), bronze, 0, 55.9, 0);

  // ---------- Offene Terrasse im V ----------
  const RIM = SET - 1.6;
  add(slab([[-NOTCH - 0.6, RIM], [NOTCH + 0.6, RIM], [NOTCH + 0.6, REAR + 1.2], [-NOTCH - 0.6, REAR + 1.2]], 0.5, false), steel, 0, TERRACE + 0.05, 0);
  block(-NOTCH - 0.6, NOTCH + 0.6, RIM, REAR + 1.2, TERRACE - 0.5, TERRACE + 0.12);
  for (let i = 0; i < 10; i++) box(0.72, 0.08, REAR - RIM + 0.8, timber, -3.6 + i * 0.8, TERRACE + 0.08, (REAR + RIM) / 2);
  for (const pz of [RIM + 0.1, REAR + 1.1]) {
    box(NOTCH * 2 + 1, 1.1, 0.06, pane, 0, TERRACE + 0.65, pz).castShadow = false;
    box(NOTCH * 2 + 1.1, 0.07, 0.12, bronze, 0, TERRACE + 1.22, pz);
  }
  for (const side of [-1, 1]) {
    box(0.7, 0.45, 4.6, timber, side * 3, TERRACE + 0.35, 9.2);
    box(0.5, 0.06, 4.4, lamp, side * 3, TERRACE + 0.13, 9.2);
  }
  add(new THREE.CylinderGeometry(0.85, 0.5, 0.5, 8), bronze, 0, TERRACE + 0.36, 9.2);
  add(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 8), lamp, 0, TERRACE + 0.62, 9.2);

  // ---------- Landeplattform: ragt weit über die Straße, leuchtende Fuge lässt sie schweben ----------
  add(prism(rect(7, SHOULDER, deck - 1), -4, REAR - 1, true), dark, 0, 0, 0);
  block(-7, 7, -4, REAR - 1, SHOULDER, deck - 1);
  const outline = [[-9, SET], [-12, -7], [-6.5, -28], [6.5, -28], [12, -7], [9, SET]].reverse();
  const grow = k => outline.map(([px, pz]) => [px * k, (pz + 11) * k - 11]);
  add(slab(outline, 0.55), deckMaterial, 0, deck, 0);
  add(slab(grow(0.985), 0.18), ice, 0, deck - 0.55, 0);
  add(slab(grow(0.93), 0.6), steel, 0, deck - 0.73, 0);
  for (let pz = -28; pz < SET; pz += 1.5) {
    const at = pz + 0.75;
    const half = at < -7 ? lerp(6.5, 12, (at + 28) / 21) : lerp(12, 9, (at + 7) / (SET + 7));
    block(-half, half, pz, pz + 1.5, deck - 1.2, deck);
  }
  // Zwei schlanke Kragarme verschwinden unter der Platte
  for (const side of [-1, 1]) beam([side * 7, deck - 11, FRONT + 0.4], [side * 5, deck - 1.3, -20], 0.5, 0.9, steel);
  // Winkel aus Licht führen zum Aufzug, Punkte markieren den Rand
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) box(2.6, 0.05, 0.24, i % 2 ? ice : lamp, side * 1.1, deck + 0.03, -23 + i * 3.4).rotation.y = side * 0.55;
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) box(0.25, 0.1, 0.7, lamp, side * (lerp(6.5, 12, i / 7) - 0.6), deck + 0.04, lerp(-27, -7, i / 7));
  }
  add(new THREE.RingGeometry(5.0, 5.2, 6).rotateX(-Math.PI / 2), ice, 0, deck + 0.03, -0.4);
  add(new THREE.RingGeometry(SHAFT + 0.05, SHAFT + 0.25, 40).rotateX(-Math.PI / 2), lamp, 0, deck + 0.03, 0);
  // Hohe Halle hinter dem Aufzug
  box(9, 7.6, 0.4, bronze, 0, deck + 3.8, SET);
  box(8.2, 6.9, 0.4, hall, 0, deck + 3.45, SET - 0.08);
  block(-4.5, 4.5, SET - 0.3, SET + 0.2, deck, deck + 7.6);
  for (const px of [-2.7, -0.9, 0.9, 2.7]) box(0.12, 6.9, 0.2, dark, px, deck + 3.45, SET - 0.3);

  // Lichtsäule, damit der Turm von überall zu finden ist
  const pillar = add(new THREE.CylinderGeometry(0.4, 1.2, 80, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), 0, TERRACE + 41, 9.2);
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
const DOWN = 4.6;  // Schacht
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
    if (this.world.inVault(p.x, p.y, p.z)) return Math.hypot(p.x - VAULT.x, p.z - VAULT.z) < 2.4 && !this.player.flying && (this.player.suited || this.player.suit.nano) ? 'up' : null;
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
