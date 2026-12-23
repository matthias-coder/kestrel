// cars.js – Fahrzeugtypen für den Stadtverkehr: Form aus einem Seitenprofil, Textur selbst gezeichnet
import * as THREE from 'three';

// Profil von der vorderen Stoßstange über das Dach nach hinten: [x, y, Fläche bis zum nächsten Punkt]
const SEDAN = {
  length: 4.8, height: 1.6, width: 1.9, wheels: [1.45, -1.45],
  profile: [[2.4, 0.32, 'front'], [2.4, 0.82, 'paint'], [1.25, 1.0, 'glass'], [0.5, 1.52, 'paint'], [-0.95, 1.52, 'glass'], [-1.65, 1.04, 'paint'], [-2.4, 0.98, 'back'], [-2.4, 0.32]],
  windows: [[[1.02, 1.02], [0.45, 1.43], [-0.12, 1.43], [-0.12, 1.02]], [[-0.22, 1.02], [-0.22, 1.43], [-0.88, 1.43], [-1.4, 1.04]]],
  doors: [1.0, -0.17, -1.2],
};
const SUV = {
  length: 4.7, height: 1.95, width: 2, wheels: [1.45, -1.45],
  profile: [[2.35, 0.4, 'front'], [2.35, 1.0, 'paint'], [1.3, 1.16, 'glass'], [0.7, 1.86, 'paint'], [-1.95, 1.86, 'glass'], [-2.3, 1.15, 'back'], [-2.35, 0.4]],
  windows: [[[1.08, 1.18], [0.62, 1.75], [-0.05, 1.75], [-0.05, 1.18]], [[-0.15, 1.18], [-0.15, 1.75], [-1.05, 1.75], [-1.05, 1.18]], [[-1.15, 1.18], [-1.15, 1.75], [-1.82, 1.75], [-2.1, 1.18]]],
  doors: [1.05, -0.1, -1.1],
};
const VAN = {
  length: 5.6, height: 2.5, width: 2.1, wheels: [1.8, -1.75],
  profile: [[2.8, 0.4, 'front'], [2.8, 1.1, 'paint'], [2.2, 1.3, 'glass'], [1.5, 2.4, 'paint'], [-2.8, 2.4, 'back'], [-2.8, 0.4]],
  windows: [[[1.95, 1.35], [1.45, 2.15], [0.85, 2.15], [0.85, 1.35]]],
  doors: [1.95, 0.75, -0.6],
};
const BUS = {
  length: 11, height: 3.2, width: 2.5, wheels: [3.6, -3.4],
  profile: [[5.5, 0.4, 'front'], [5.5, 3.1, 'paint'], [-5.5, 3.1, 'back'], [-5.5, 0.4]],
  windows: [-4.6, -3.1, -1.6, -0.1, 1.4, 2.9].map(x => [[x - 0.65, 1.5], [x + 0.65, 1.5], [x + 0.65, 2.6], [x - 0.65, 2.6]]),
  doors: [5.1, 3.9, 0.7, -0.6],
};

const TYPES = [
  { shape: SEDAN, paint: '#f0bd27', share: 5, sign: '#fff3c4', band: 'checker', label: 'TAXI' },
  { shape: SEDAN, paint: '#a3323a', share: 2 },
  { shape: SEDAN, paint: '#3a5f94', share: 2 },
  { shape: SEDAN, paint: '#c9ced4', share: 2 },
  { shape: SUV, paint: '#2a2d35', share: 2 },
  { shape: SUV, paint: '#4d6b52', share: 2 },
  { shape: VAN, paint: '#ece7dc', share: 2, band: '#d9703c', label: 'EILPOST' },
  { shape: SEDAN, paint: '#eef1f4', share: 1, sign: '#4b7dff', band: '#2c4f9e', label: 'STREIFE' },
  { shape: BUS, paint: '#e8e6e0', share: 1, band: '#2f7f8f', label: 'STADTBUS' },
];

// Aufteilung der Textur in Pixeln: [x, y, Breite, Höhe]
const SIZE = 512;
const TALL = 768;
const AREA = {
  side: [0, 0, 512, 256], side2: [0, 512, 512, 256], front: [0, 256, 160, 128], back: [160, 256, 160, 128],
  paint: [320, 256, 96, 128], glass: [416, 256, 96, 128], tire: [0, 384, 96, 128], sign: [96, 384, 96, 128],
};

function drawTextures({ shape, paint, sign, band, label }) {
  const make = background => {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = TALL;
    const ctx = canvas.getContext('2d');
    if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, SIZE, TALL); }
    return ctx;
  };
  const map = make(null);
  const light = make('#000');
  const solid = (name, color) => { map.fillStyle = color; map.fillRect(...AREA[name]); };
  solid('paint', paint);
  solid('glass', '#1d2a38');
  solid('tire', '#17181c');
  solid('sign', sign ?? paint);
  if (sign) { light.fillStyle = sign; light.fillRect(...AREA.sign); }

  // Seite: Umriss, Farbband, Fenster, Türfugen, Räder
  const px = x => (x / shape.length + 0.5) * 512;
  const py = y => (1 - y / shape.height) * 256;
  const polygon = points => {
    map.beginPath();
    points.forEach(([x, y]) => map.lineTo(px(x), py(y)));
    map.closePath();
  };
  map.save();
  polygon(shape.profile);
  map.fillStyle = paint;
  map.fill();
  map.clip();
  const shade = map.createLinearGradient(0, py(shape.height), 0, py(0.3));
  shade.addColorStop(0, 'rgb(255 255 255 / .2)');
  shade.addColorStop(0.5, 'rgb(255 255 255 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / .4)');
  const beltline = shape === BUS ? 1.15 : shape === VAN ? 1.12 : 0.72;
  if (band === 'checker') {
    for (let i = 0; i < 40; i++) {
      map.fillStyle = i % 2 ? '#1b1b1f' : '#f6f0dc';
      map.fillRect(i * 13, py(beltline), 13, 9);
      map.fillStyle = i % 2 ? '#f6f0dc' : '#1b1b1f';
      map.fillRect(i * 13, py(beltline) + 9, 13, 9);
    }
  } else if (band) {
    map.fillStyle = band;
    map.fillRect(0, py(beltline), 512, shape === SEDAN ? 26 : 34);
  }
  map.fillStyle = shade;
  map.fillRect(0, 0, 512, 256);
  map.fillStyle = '#26282e'; // Schweller
  map.fillRect(0, py(0.45), 512, 40);
  map.strokeStyle = 'rgb(0 0 0 / .45)';
  map.lineWidth = 2;
  for (const x of shape.doors) { map.beginPath(); map.moveTo(px(x), py(shape.profile[1][1] + 0.1)); map.lineTo(px(x), py(0.45)); map.stroke(); }
  map.restore();
  for (const w of shape.windows) {
    polygon(w);
    const glass = map.createLinearGradient(0, py(shape.height), 0, py(1));
    glass.addColorStop(0, '#7892a8');
    glass.addColorStop(0.45, '#2a3a4b');
    glass.addColorStop(1, '#141c27');
    map.fillStyle = glass;
    map.fill();
    map.strokeStyle = '#15171c';
    map.lineWidth = 3;
    map.stroke();
  }
  const ellipse = (x, r, color) => {
    map.fillStyle = color;
    map.beginPath();
    map.ellipse(px(x), py(0.36), r / shape.length * 512, r / shape.height * 256, 0, 0, 7);
    map.fill();
  };
  for (const x of shape.wheels) {
    ellipse(x, 0.42, '#0d0e11');
    ellipse(x, 0.35, '#1d1f24');
    ellipse(x, 0.22, '#aab0b8');
    ellipse(x, 0.09, '#3b3f47');
  }

  // Zweite Wagenseite: gleiches Bild, aber die Schrift läuft dort andersherum
  map.drawImage(map.canvas, 0, 0, 512, 256, 0, 512, 512, 256);
  if (label) {
    map.font = `800 ${shape === SEDAN ? 21 : 32}px "Segoe UI", sans-serif`;
    map.textAlign = 'center';
    map.textBaseline = 'middle';
    map.fillStyle = band === 'checker' ? '#1b1b1f' : '#fff';
    const [x, y] = shape === VAN ? [-1, 0.95] : shape === BUS ? [-1.3, 0.94] : band === 'checker' ? [-0.6, 0.88] : [-0.2, 0.64];
    map.fillText(label, px(x), py(y));
    map.save();
    map.translate(px(x), py(y) + 512);
    map.scale(-1, 1);
    map.fillText(label, 0, 0);
    map.restore();
  }

  // Front und Heck
  for (const name of ['front', 'back']) {
    const [x, y, w, h] = AREA[name];
    const isFront = name === 'front';
    map.fillStyle = paint;
    map.fillRect(x, y, w, h);
    const tall = shape === BUS || (shape === VAN && !isFront);
    if (tall) {
      map.fillStyle = '#1d2a38';
      map.fillRect(x + 12, y + 14, w - 24, shape === BUS ? 58 : 44);
      if (shape === BUS && isFront) {
        map.fillStyle = light.fillStyle = '#ffb347';
        for (const ctx of [map, light]) { ctx.font = '800 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('5 UPTOWN', x + w / 2, y + 28); }
      }
    }
    map.fillStyle = '#24262c';
    if (isFront) map.fillRect(x + 48, y + (tall ? 88 : 46), w - 96, tall ? 18 : 34); // Kühlergrill
    map.fillRect(x, y + h - 20, w, 20);
    map.fillStyle = '#f3f1e6';
    map.fillRect(x + w / 2 - 17, y + h - 32, 34, 13); // Kennzeichen
    for (const side of [8, w - 42]) {
      const top = y + (tall ? 84 : 40);
      for (const ctx of [map, light]) {
        ctx.fillStyle = isFront ? '#fff2cf' : '#e0302c';
        ctx.fillRect(x + side, top, 34, tall ? 14 : 24);
      }
    }
  }
  const texture = ctx => {
    const t = new THREE.CanvasTexture(ctx.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: texture(map), emissiveMap: texture(light), emissive: 0xffffff, emissiveIntensity: 0.9,
    alphaTest: 0.5, roughness: 0.4, metalness: 0.25, side: THREE.DoubleSide,
  });
}

function buildGeometry({ shape, sign }) {
  const position = [];
  const uv = [];
  const half = shape.width / 2;
  // Vier Ecken: unten links, unten rechts, oben rechts, oben links im Bildausschnitt
  const quad = (corners, name) => {
    const [x, y, w, h] = AREA[name];
    const inset = name.startsWith('side') ? 0 : 6;
    const u = [x + inset, x + w - inset, x + w - inset, x + inset];
    const v = [y + h - inset, y + h - inset, y + inset, y + inset];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[i]);
      uv.push(u[i] / SIZE, 1 - v[i] / TALL);
    }
  };
  const l = shape.length / 2;
  for (const z of [half, -half]) quad([[-l, 0, z], [l, 0, z], [l, shape.height, z], [-l, shape.height, z]], z > 0 ? 'side' : 'side2');
  shape.profile.forEach(([x, y, name], i) => {
    const next = shape.profile[i + 1];
    if (!next) return;
    if (name === 'back') quad([[next[0], next[1], -half], [next[0], next[1], half], [x, y, half], [x, y, -half]], name);
    else quad([[x, y, half], [x, y, -half], [next[0], next[1], -half], [next[0], next[1], half]], name);
  });
  const block = (x, y0, y1, dx, dz, name) => {
    const c = [[-dx, -dz], [dx, -dz], [dx, dz], [-dx, dz]].map(([a, b]) => [x + a, b]);
    for (let i = 0; i < 4; i++) {
      const [a, b] = [c[i], c[(i + 1) % 4]];
      quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], name);
    }
    quad(c.map(([a, b]) => [a, y1, b]), name);
  };
  for (const x of shape.wheels) block(x, 0.02, 0.5, 0.27, half - 0.04, 'tire');
  block(0, 0.3, 0.42, l - 0.1, half - 0.05, 'tire'); // Unterboden
  if (sign) block(-0.2, 1.52, 1.72, 0.14, sign === '#4b7dff' ? 0.6 : 0.32, 'sign');
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// routes: Fahrspuren mit { x0, span, z, way }. Rückgabe: update(time)
export function buildTraffic(group, routes, random, ground) {
  const pool = TYPES.flatMap((type, i) => Array(type.share).fill(i));
  const cars = TYPES.map(() => []);
  for (const route of routes) {
    // Gleiches Tempo je Spur und feste Lücken, damit sich niemand durchdringt
    const count = Math.floor(route.span / 34);
    const speed = 9 + random() * 5;
    for (let i = 0; i < count; i++) {
      if (random() < 0.22) continue;
      const offset = (i + random() * 0.5) * route.span / count;
      cars[pool[Math.floor(random() * pool.length)]].push({ ...route, speed, offset });
    }
  }
  const matrix = new THREE.Matrix4();
  const fleets = TYPES.map((type, i) => {
    const mesh = new THREE.InstancedMesh(buildGeometry(type), drawTextures(type), Math.max(1, cars[i].length));
    mesh.count = cars[i].length;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  });
  return time => fleets.forEach((mesh, i) => {
    cars[i].forEach((car, n) => {
      const run = (car.offset + time * car.speed) % car.span;
      matrix.makeRotationY(car.way > 0 ? 0 : Math.PI);
      mesh.setMatrixAt(n, matrix.setPosition(car.x0 + (car.way > 0 ? run : car.span - run), ground, car.z));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}
