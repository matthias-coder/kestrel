// fx.js – Baukasten für Energieeffekte: gerechnete Texturen, Shader, Blitze, Schweife und Nachbilder
import * as THREE from 'three';

const { lerp, smoothstep } = THREE.MathUtils;
const rand = (a, b) => a + Math.random() * (b - a);

export const CLOCK = { value: 0 }; // gemeinsame Zeit aller Energie-Shader

// ---------- Texturen ----------

// Kachelbares Rauschen. R = Wolken, G = feine Adern, B = Abstand zu Zellrändern, A = grobes Korn
function noiseTexture(size = 256) {
  const smooth = t => t * t * (3 - 2 * t);
  const lattice = period => {
    const grid = Float32Array.from({ length: period * period }, Math.random);
    return (x, y) => {
      const gx = x * period, gy = y * period;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
      const u = smooth(gx - x0), v = smooth(gy - y0);
      return lerp(lerp(grid[y0 * period + x0], grid[y0 * period + x1], u), lerp(grid[y1 * period + x0], grid[y1 * period + x1], u), v);
    };
  };
  const octaves = (first, count) => Array.from({ length: count }, (_, i) => lattice(first * 2 ** i));
  const sum = (list, x, y, shape) => list.reduce((total, noise, i) => total + shape(noise(x, y)) * 0.5 ** (i + 1), 0);
  const cloud = octaves(4, 5), vein = octaves(5, 4), grain = octaves(12, 3);
  const cells = 9;
  const dots = Array.from({ length: cells * cells }, () => [Math.random(), Math.random()]);
  const plain = n => n;
  const ridge = n => (1 - Math.abs(2 * n - 1)) ** 3;
  const channels = [0, 1, 2, 3].map(() => new Float32Array(size * size));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size, y = j / size, at = j * size + i;
    channels[0][at] = sum(cloud, x, y, plain);
    channels[1][at] = sum(vein, x, y, ridge);
    channels[3][at] = sum(grain, x, y, plain);
    const cx = Math.floor(x * cells), cy = Math.floor(y * cells);
    let near = 9, next = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const [px, py] = dots[((cy + dy + cells) % cells) * cells + (cx + dx + cells) % cells];
      const d = Math.hypot(cx + dx + px - x * cells, cy + dy + py - y * cells);
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    channels[2][at] = next - near;
  }
  const data = new Uint8Array(size * size * 4);
  channels.forEach((values, c) => {
    let low = Infinity, high = -Infinity;
    for (const v of values) { low = Math.min(low, v); high = Math.max(high, v); }
    values.forEach((v, i) => { data[i * 4 + c] = (v - low) / (high - low) * 255; });
  });
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function drawn(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 2, size / 2); // ab hier -1 bis 1
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
const TURN = Math.PI * 2;
const arc = (ctx, r, from, to, width) => { ctx.lineWidth = width; ctx.beginPath(); ctx.arc(0, 0, r, from, to); ctx.stroke(); };
const ticks = (ctx, count, from, to, width, skip = () => false) => {
  ctx.lineWidth = width;
  for (let i = 0; i < count; i++) {
    if (skip(i)) continue;
    const a = i / count * TURN;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
    ctx.stroke();
  }
};

// Technikkreis: Ringe, Teilstriche, Sechsecke und Schaltzeichen
const glyphTexture = () => drawn(1024, ctx => {
  arc(ctx, 0.965, 0, TURN, 0.012);
  arc(ctx, 0.8, 0, TURN, 0.006);
  for (let i = 0; i < 6; i++) arc(ctx, 0.885, i / 6 * TURN + 0.08, (i + 1) / 6 * TURN - 0.34, 0.05);
  for (let i = 0; i < 3; i++) arc(ctx, 0.56, i / 3 * TURN, i / 3 * TURN + 1.3, 0.022);
  ticks(ctx, 120, 0.76, 0.785, 0.004);
  ticks(ctx, 24, 0.71, 0.785, 0.008);
  arc(ctx, 0.34, 0, TURN, 0.006);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.92) / 6 * TURN;
    ctx.save();
    ctx.translate(Math.cos(a) * 0.885, Math.sin(a) * 0.885);
    ctx.rotate(a);
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) ctx.lineTo(Math.cos(k / 6 * TURN) * 0.045, Math.sin(k / 6 * TURN) * 0.045);
    ctx.stroke();
    ctx.restore();
    // Leiterbahnen nach innen
    const b = i / 6 * TURN + 0.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(b) * 0.7, Math.sin(b) * 0.7);
    ctx.lineTo(Math.cos(b) * 0.62, Math.sin(b) * 0.62);
    ctx.lineTo(Math.cos(b + 0.25) * 0.5, Math.sin(b + 0.25) * 0.5);
    ctx.lineTo(Math.cos(b + 0.25) * 0.36, Math.sin(b + 0.25) * 0.36);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(b) * 0.7, Math.sin(b) * 0.7, 0.014, 0, TURN);
    ctx.fill();
  }
});

// Zifferblatt ohne Zeiger, die zeichnet der Shader
const dialTexture = () => drawn(1024, ctx => {
  arc(ctx, 0.97, 0, TURN, 0.014);
  arc(ctx, 0.925, 0, TURN, 0.005);
  arc(ctx, 0.62, 0, TURN, 0.006);
  arc(ctx, 0.2, 0, TURN, 0.01);
  ticks(ctx, 60, 0.87, 0.91, 0.006);
  ticks(ctx, 12, 0.83, 0.91, 0.018);
  ticks(ctx, 180, 0.585, 0.61, 0.003);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 0.13px Georgia, serif';
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((text, i) => {
    ctx.save();
    ctx.rotate(i / 12 * TURN);
    ctx.fillText(text, 0, -0.73);
    ctx.restore();
  });
  // Zahnräder im Inneren
  for (const [x, y, r, teeth] of [[0.3, 0.2, 0.17, 14], [-0.27, 0.27, 0.13, 11], [-0.06, -0.4, 0.15, 12]]) {
    ctx.save();
    ctx.translate(x, y);
    arc(ctx, r, 0, TURN, 0.014);
    arc(ctx, r * 0.35, 0, TURN, 0.01);
    ticks(ctx, teeth, r, r + 0.03, 0.026);
    ticks(ctx, 5, r * 0.35, r, 0.01);
    ctx.restore();
  }
});

// Gezackte Risse, die sich vom Einschlag aus verzweigen
const crackTexture = () => drawn(1024, ctx => {
  ctx.lineJoin = ctx.lineCap = 'round';
  const crack = (x, y, angle, length, width) => {
    while (length > 0 && width > 0.0015) {
      const part = rand(0.025, 0.085);
      angle += rand(-0.55, 0.55);
      const nx = x + Math.cos(angle) * part, ny = y + Math.sin(angle) * part;
      if (Math.hypot(nx, ny) > 0.97) return;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      [x, y] = [nx, ny];
      length -= part;
      width *= 0.92;
      if (Math.random() < 0.34) crack(x, y, angle + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.1), length * 0.55, width * 0.65);
    }
  };
  for (let i = 0; i < 14; i++) crack(0, 0, i / 14 * TURN + rand(-0.15, 0.15), rand(0.6, 1), rand(0.014, 0.026));
  for (const r of [0.09, 0.19, 0.33]) { // zersprungene Mitte
    ctx.lineWidth = 0.011;
    ctx.beginPath();
    for (let i = 0; i <= 13; i++) ctx.lineTo(Math.cos(i / 13 * TURN) * r * rand(0.82, 1.18), Math.sin(i / 13 * TURN) * r * rand(0.82, 1.18));
    ctx.stroke();
  }
});

// Rußfleck mit Strahlen und ausgefranstem Rand
const scorchTexture = () => drawn(256, ctx => {
  const blot = (x, y, r, a) => {
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, `rgb(255 255 255 / ${a})`);
    spot.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 150; i++) {
    const angle = rand(0, TURN), far = Math.random() ** 1.6 * 0.62;
    blot(Math.cos(angle) * far, Math.sin(angle) * far, rand(0.05, 0.26) * (1 - far * 0.8), 0.42);
  }
  for (let i = 0; i < 26; i++) {
    const angle = rand(0, TURN), long = rand(0.5, 0.95);
    for (let k = 0.2; k < long; k += 0.03) blot(Math.cos(angle) * k, Math.sin(angle) * k, 0.05 * (1.1 - k), 0.3);
  }
});

const MAPS = {};
const map = (name, build) => (MAPS[name] ??= { value: build() });
export const noiseMap = () => map('noise', noiseTexture);
export const crackMap = () => map('cracks', crackTexture).value;
export const scorchMap = () => map('scorch', scorchTexture).value;

// ---------- Shader ----------

const HEAD = `
  uniform sampler2D noiseMap, map; uniform vec3 tint, tint2; uniform float clock, age, power, seed; uniform vec4 extra;
  vec4 tex(vec2 p) { return texture2D(noiseMap, p); }
  // light = wie hell es leuchtet, cover = wie stark es den Hintergrund verdeckt. So bleibt Farbe auch vor hellem Himmel satt
  void emit(vec3 color, float light, float cover) {
    gl_FragColor = vec4(linearToOutputTexel(vec4(color, 1.0)).rgb * max(light, 0.0), clamp(cover, 0.0, 1.0));
  }
  // Außen Randfarbe, dann Hauptfarbe, im Kern weiß
  vec3 heat(float h) { return mix(mix(tint2, tint, smoothstep(0.05, 0.5, h)), vec3(1.0), smoothstep(0.55, 1.05, h)); }
`;
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// Randfarbe: gleicher Ton, tiefer und etwas gedreht
// Randfarbe: dunkler und im Farbton verschoben, bei Blau Richtung Violett statt ins Grüne
const second = color => {
  const edge = new THREE.Color(color);
  const { h } = edge.getHSL({});
  return edge.offsetHSL(h > 0.4 && h < 0.7 ? 0.05 : -0.055, 0.15, -0.2);
};

export function energy(vertexShader, fragmentShader, options = {}) {
  const { mapFrom = null, uniforms = {}, ...rest } = options;
  return new THREE.ShaderMaterial({
    ...BLEND,
    side: THREE.DoubleSide,
    ...rest,
    uniforms: {
      noiseMap: noiseMap(), map: mapFrom ?? { value: null }, clock: CLOCK,
      tint: { value: new THREE.Color(0xffffff) }, tint2: { value: new THREE.Color(0x888888) },
      age: { value: 0 }, power: { value: 1 }, seed: { value: Math.random() }, extra: { value: new THREE.Vector4() }, ...uniforms,
    },
    vertexShader,
    fragmentShader: HEAD + fragmentShader,
  });
}

export function paint(material, color, edge = second(color)) {
  material.uniforms.tint.value.set(color);
  material.uniforms.tint2.value.set(edge);
  return material;
}

const FLAT = `
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Immer zur Kamera gedreht, Größe aus der Skalierung des Objekts
const FACING = `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += position.xy * length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const SOLID = `
  varying vec3 vN, vEye, vSpot; varying vec2 vUvs;
  void main() {
    vSpot = position; vUvs = uv;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
// Kugel, deren Rand das Rauschen zerfetzt
const RAGGED = `
  uniform sampler2D noiseMap; uniform float clock, age, seed;
  varying vec3 vN, vEye, vSpot;
  void main() {
    vSpot = position;
    float lump = texture2D(noiseMap, position.xy * 0.35 + seed + clock * 0.12).r + texture2D(noiseMap, position.yz * 0.35 - seed).r - 1.0;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position * (1.0 + lump * 0.55), 1.0);
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
// Quader entlang einer Achse, um diese Achse zur Kamera gedreht: x = quer, y = 0 hinten bis 1 vorn
const STREAK = `
  uniform vec4 extra; varying vec2 vP;
  void main() {
    vP = position.xy;
    vec3 way = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    float size = length(modelMatrix[0].xyz);
    vec3 at = modelMatrix[3].xyz + way * mix(-extra.x, extra.z, position.y) * size;
    vec3 side = cross(way, cameraPosition - at);
    at += side / max(0.0001, length(side)) * position.x * extra.y * size;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;

const plane = new THREE.PlaneGeometry(2, 2);
const ball = new THREE.IcosahedronGeometry(1, 6);
const streak = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
const horn = new THREE.CylinderGeometry(0.18, 1, 1, 40, 6, true).rotateX(Math.PI / 2);

// Kugel aus Sechsecken: Jede Ecke des Dreiecksnetzes ist die Mitte einer Zelle
export function hexSphere(detail) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const { count } = geometry.attributes.position;
  const corner = new Float32Array(count * 3);
  const cell = new Float32Array(count * 3);
  const p = geometry.attributes.position;
  const name = i => { const n = Math.sin(Math.round(p.getX(i) * 500) * 12.9898 + Math.round(p.getY(i) * 500) * 78.233 + Math.round(p.getZ(i) * 500) * 37.719) * 43758.5453; return n - Math.floor(n); };
  for (let i = 0; i < count; i += 3) {
    const ids = [name(i), name(i + 1), name(i + 2)];
    for (let k = 0; k < 3; k++) { corner[(i + k) * 3 + k] = 1; cell.set(ids, (i + k) * 3); }
  }
  geometry.setAttribute('corner', new THREE.BufferAttribute(corner, 3));
  geometry.setAttribute('cell', new THREE.BufferAttribute(cell, 3));
  return geometry;
}
export const HEX_VERTEX = `
  attribute vec3 corner, cell; varying vec3 vCorner, vCell, vN, vEye, vSpot;
  void main() {
    vCorner = corner; vCell = cell; vSpot = normalize(position);
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
export const HEX_HEAD = `
  varying vec3 vCorner, vCell, vN, vEye, vSpot;
  // x = Nähe zum Zellrand (1 = auf der Linie), y = Zufallszahl der Zelle
  vec2 hex() {
    float top = max(vCorner.x, max(vCorner.y, vCorner.z));
    float low = min(vCorner.x, min(vCorner.y, vCorner.z));
    float middle = 1.0 - top - low;
    float id = vCorner.x == top ? vCell.x : vCorner.y == top ? vCell.y : vCell.z;
    float gap = top - middle;
    return vec2(1.0 - smoothstep(0.0, 0.07 + fwidth(gap) * 1.2, gap), id);
  }`;

const POLAR = 'float r = length(vP), a = atan(vP.y, vP.x) / 6.28318; if (r > 1.0) discard;';
const RIM = 'float facing = abs(dot(normalize(vN), normalize(vEye))); float rim = 1.0 - facing;';
const DECAL = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };

const KINDS = {
  // Druckfront: helle Kante, dahinter Flammenzungen
  ring: { geometry: plane, make: () => energy(FLAT, `varying vec2 vP;
    void main() {
      ${POLAR}
      // extra.x = Dicke der Kante: große Ringe bekommen eine schmale, sonst füllen sie das Bild
      float q = r + (tex(vec2(a * 3.0 + seed, clock * 0.2)).r - 0.5) * extra.x * 0.7;
      float front = smoothstep(0.98, 0.95, q) * smoothstep(0.97 - extra.x, 0.955, q);
      float tail = pow(clamp((q - 0.3) / 0.65, 0.0, 1.0), 3.2) * step(q, 0.965);
      float flame = smoothstep(0.12, 0.75, tex(vec2(a * 6.0 + seed, r * 0.7 - age * 0.9)).g + tail * 0.25);
      float h = front * front * (0.45 + 0.45 * flame) + tail * flame * 0.5;
      float fade = power * pow(1.0 - age, 1.3);
      emit(heat(h * 0.85), h * 1.15 * fade, h * fade * 0.6);
    }`) },
  // Technikkreis, der sich aufbaut und dreht
  glyph: { geometry: plane, make: () => energy(FLAT, `varying vec2 vP;
    void main() {
      ${POLAR}
      float ink = texture2D(map, vP * 0.5 + 0.5).a;
      float wipe = smoothstep(0.0, 0.08, age * 4.0 - fract(a + seed));
      float fade = power * wipe * smoothstep(1.0, 0.55, age) * (0.75 + 0.25 * sin(clock * 50.0 + r * 30.0));
      float glow = exp(-abs(r - 0.96) * 26.0) * 0.4;
      emit(heat(0.35 + ink * 0.35), (ink + glow) * fade, (ink * 0.6 + glow * 0.3) * fade);
    }`, { mapFrom: map('glyph', glyphTexture) }) },
  // Lichtblitz mit unregelmäßigen Strahlen
  flare: { geometry: plane, loose: true, make: () => energy(FACING, `varying vec2 vP;
    void main() {
      ${POLAR}
      float rays = pow(tex(vec2(a * 5.0 + seed, 0.3 + seed)).r, 2.5) * exp(-r * 3.2) * 1.7;
      float cross_ = exp(-abs(vP.y) * 46.0) * exp(-abs(vP.x) * 3.0) + exp(-abs(vP.x) * 60.0) * exp(-abs(vP.y) * 5.0) * 0.7;
      float h = (exp(-r * 7.0) * 1.6 + rays + cross_) * smoothstep(1.0, 0.55, r);
      float fade = power * pow(1.0 - age, 1.6);
      emit(heat(h), h * fade, h * fade * 0.5);
    }`) },
  // Druckkugel: nur am Rand dicht, über die Haut kriechen Entladungen
  shock: { geometry: ball, make: () => energy(SOLID, `varying vec3 vN, vEye, vSpot; varying vec2 vUvs;
    void main() {
      ${RIM}
      float veins = max(tex(vSpot.xy * 0.45 + seed + age * 0.12).g, tex(vSpot.yz * 0.45 - seed - age * 0.1).g);
      float bolt = smoothstep(0.45, 0.95, veins);
      float h = pow(rim, 4.0) * (0.35 + veins * 0.8) + bolt * (0.1 + rim * 0.75) * (1.0 - age);
      float fade = power * pow(1.0 - age, 1.25);
      emit(heat(h * 0.8), h * fade, h * fade * 0.5);
    }`) },
  // Feuerball: brennt von außen her aus
  fireball: { geometry: ball, make: () => energy(RAGGED, `varying vec3 vN, vEye, vSpot;
    void main() {
      ${RIM}
      float lump = tex(vSpot.xy * 0.4 + seed + clock * 0.15).r * 0.6 + tex(vSpot.zy * 0.7 - clock * 0.2).g * 0.6;
      float burn = lump + facing * 0.75 - age * 1.5;
      float body = smoothstep(0.12, 0.42, burn);
      vec3 color = mix(mix(tint2 * 0.35, tint2, smoothstep(0.2, 0.5, burn)), mix(tint, vec3(1.0, 0.97, 0.88), smoothstep(0.8, 1.15, burn)), smoothstep(0.45, 0.85, burn));
      body *= power * smoothstep(1.5, 8.0, 1.0 / gl_FragCoord.w); // dicht vor der Kamera durchsichtig
      emit(color, body, body * 0.92);
    }`) },
  // Lichtsäule
  pillar: { geometry: tube, make: () => energy(SOLID, `varying vec3 vN, vEye, vSpot; varying vec2 vUvs;
    void main() {
      ${RIM}
      float streaks = tex(vec2(vUvs.x * 4.0 + seed, vUvs.y * 0.35 - age * 1.4)).g;
      float h = (pow(facing, 2.0) * 0.55 + streaks * 0.6) * pow(1.0 - vUvs.y, 1.6);
      float fade = power * pow(1.0 - age, 1.5);
      emit(heat(h), h * fade, h * fade * 0.45);
    }`) },
  // Dampfkegel am Überschallknall
  vapor: { geometry: horn, make: () => energy(SOLID, `varying vec3 vN, vEye, vSpot; varying vec2 vUvs;
    void main() {
      ${RIM}
      float wisps = tex(vec2(vUvs.x * 4.0 + seed, vUvs.y * 0.5 + age * 0.8)).r;
      float h = smoothstep(0.25, 0.9, wisps + rim * 0.35) * smoothstep(0.0, 0.25, vUvs.y) * smoothstep(1.0, 0.6, vUvs.y);
      float fade = power * pow(1.0 - age, 1.4);
      emit(heat(0.35 + h * 0.6), h * fade, h * fade * 0.8);
    }`) },
  // Glühende Risse, die von außen nach innen erkalten
  lava: { geometry: plane, make: () => energy(FLAT, `varying vec2 vP;
    void main() {
      ${POLAR}
      float ink = texture2D(map, vP * 0.5 + 0.5).a;
      float warm = clamp(1.25 - age * 1.5 - r * 0.45 + (tex(vP * 0.5 + clock * 0.05).r - 0.5) * 0.7, 0.0, 1.0);
      float halo = exp(-r * 4.0) * pow(1.0 - age, 3.0) * 0.8;
      emit(heat(warm * 0.72), (ink * warm * 1.2 + halo * 0.6) * power, (ink * warm + halo * 0.4) * power);
    }`, { mapFrom: map('cracks', crackTexture), ...DECAL }) },
  // Glut im Rußfleck
  ember: { geometry: plane, make: () => energy(FLAT, `varying vec2 vP;
    void main() {
      ${POLAR}
      float cells = smoothstep(0.3, 0.0, tex(vP * 0.22 + seed).b);
      float warm = clamp(1.15 - age * 1.4 - r * 0.9, 0.0, 1.0);
      float h = warm * (0.45 + cells * 0.9);
      emit(heat(h), h * smoothstep(1.0, 0.4, r) * power, h * 0.5 * power);
    }`, DECAL) },
  // Getroffener Schild: Sechsecke, durch die eine Welle läuft
  hexhit: { geometry: plane, make: () => energy(FLAT, `varying vec2 vP;
    vec3 grid(vec2 p) { // xy = Zellmitte, z = Abstand zum Rand
      vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
      vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
      vec4 near = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5);
      vec2 q = abs(near.xy);
      return vec3(near.zw * s, 0.5 - max(dot(q, s * 0.5), q.x));
    }
    void main() {
      float r = length(vP); if (r > 1.0) discard;
      vec3 g = grid(vP * 5.0);
      float cell = length(g.xy) / 5.0;
      float wave = exp(-pow((cell - age * 1.15) * 5.5, 2.0));
      float line = smoothstep(0.09, 0.02, g.z);
      float h = (line * 0.8 + 0.4) * wave + exp(-r * 8.0) * (1.0 - age);
      float fade = power * (1.0 - age) * smoothstep(1.0, 0.7, r);
      emit(heat(h), h * fade, h * fade * 0.5);
    }`) },
};

// ---------- Kurze Effekte aus einem Vorrat ----------

const FORWARD = new THREE.Vector3(0, 0, 1);

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.pool = Object.fromEntries(Object.keys(KINDS).map(kind => [kind, []]));
    this.live = [];
    // Von jeder Art liegt eines bereit, damit die Grafikkarte im Kampf nichts Neues übersetzen muss
    for (const kind in KINDS) this.pool[kind].push(this.build(kind));
  }

  build(kind) {
    const { geometry, make, loose } = KINDS[kind];
    const mesh = new THREE.Mesh(geometry, make());
    mesh.visible = false;
    mesh.frustumCulled = !loose && kind !== 'fireball';
    this.scene.add(mesh);
    return { kind, mesh };
  }

  // normal: Richtung, in die eine Fläche zeigt; follow: Objekt mit position, dem der Effekt folgt
  spawn(kind, at, { color = 0xffffff, edge, from = 0.2, to = 1, life = 0.5, power = 1, normal = null, spin = 0, turn = rand(0, TURN), delay = 0, velocity = null, follow = null, stretch = null, ease = 3 } = {}) {
    const item = this.pool[kind].pop() ?? this.build(kind);
    const { mesh } = item;
    const { uniforms } = paint(mesh.material, color, edge);
    uniforms.power.value = power * (this.calm && kind === 'flare' ? 0.3 : 1);
    uniforms.age.value = 0;
    uniforms.seed.value = Math.random();
    if (kind === 'ring') uniforms.extra.value.x = THREE.MathUtils.clamp(0.7 / Math.max(from, to), 0.035, 0.16);
    mesh.position.copy(at);
    mesh.quaternion.identity();
    if (normal) mesh.quaternion.setFromUnitVectors(FORWARD, item.normal = (item.normal ?? new THREE.Vector3()).copy(normal).normalize());
    if (kind === 'glyph' || kind === 'lava' || kind === 'ember' || kind === 'hexhit') mesh.rotateZ(turn);
    Object.assign(item, { from, to, life, span: life, spin, delay, velocity: velocity?.clone() ?? null, follow, offset: follow ? mesh.position.clone().sub(follow.position) : null, stretch, ease });
    this.live.push(item);
    this.pose(item, 0);
    mesh.visible = delay <= 0;
    return item;
  }

  pose({ mesh, from, to, stretch, ease }, t) {
    const size = lerp(from, to, 1 - (1 - t) ** ease);
    if (stretch) mesh.scale.set(size * stretch.x, size * stretch.y, size * stretch.z);
    else mesh.scale.setScalar(size);
  }

  update(dt) {
    this.live = this.live.filter(item => {
      const { mesh } = item;
      if (item.delay > 0) {
        if ((item.delay -= dt) > 0) return true;
        mesh.visible = true;
      }
      item.life -= dt;
      if (item.life <= 0) {
        mesh.visible = false;
        this.pool[item.kind].push(item);
        return false;
      }
      const t = 1 - item.life / item.span;
      mesh.material.uniforms.age.value = t;
      if (item.follow) mesh.position.copy(item.follow.position).add(item.offset);
      if (item.velocity) mesh.position.addScaledVector(item.velocity, dt);
      if (item.spin) mesh.rotateZ(item.spin * dt);
      this.pose(item, t);
      return true;
    });
  }

  clear() { for (const item of this.live) item.life = 0; this.update(0); }
}

// ---------- Geschosse ----------

// Kopf mit Strahlenkranz und lodernder Schweif. extra: Länge, Breite, Überstand vorn, Stärke der Wendeln
const cometMaterial = () => energy(STREAK, `varying vec2 vP;
  void main() {
    float x = vP.x, t = vP.y;
    float narrow = mix(26.0, 5.0, t * t);
    float flame = tex(vec2(x * 0.22 + seed, t * 0.7 - clock * 2.6)).g;
    float body = exp(-x * x * narrow) * (0.55 + flame * 0.9) * smoothstep(0.0, 0.85, t);
    float phase = t * 20.0 - clock * 46.0;
    float swing = 0.52 * smoothstep(0.1, 0.8, t);
    float strands = exp(-pow((x - sin(phase) * swing) * 15.0, 2.0)) * (0.65 + 0.35 * cos(phase)) + exp(-pow((x + sin(phase) * swing) * 15.0, 2.0)) * (0.65 - 0.35 * cos(phase));
    float core = exp(-x * x * 190.0) * smoothstep(0.35, 0.9, t);
    float h = (body + strands * extra.w * t + core) * smoothstep(1.0, 0.9, t) * power;
    emit(heat(h), h, h * 0.6);
  }`);
const orbMaterial = () => energy(FACING, `varying vec2 vP;
  void main() {
    float r = length(vP); if (r > 1.0) discard;
    float a = atan(vP.y, vP.x) / 6.28318;
    float corona = tex(vec2(a * 3.0 + clock * 0.9, r * 0.35 - clock * 1.7)).g * tex(vec2(a * 2.0 - clock * 0.6, r * 0.3 - clock * 1.1)).r;
    float ring = exp(-pow((r - 0.42 - corona * 0.12) * 13.0, 2.0)) * 0.55;
    float h = (exp(-r * r * 26.0) * 1.7 + ring + corona * 2.0 * exp(-r * 3.4)) * pow(max(0.0, 1.0 - r * r), 1.5) * power;
    emit(heat(h), h, h * 0.65);
  }`);

export class PulseLook {
  constructor(color = 0xffffff) {
    this.comet = cometMaterial();
    this.orb = orbMaterial();
    this.comet.uniforms.extra.value.set(5.2, 0.42, 0.55, 0.75);
    this.set(color);
  }

  set(color) { paint(this.comet, color); paint(this.orb, color); }

  // long = Länge des Schweifs in Metern, wide = halbe Breite, head = Halbmesser des Kopfs
  shape(long, wide, strands = 0.75) { this.comet.uniforms.extra.value.set(long, wide, wide * 1.2, strands); return this; }

  dress(group, head = 0.62) {
    const tail = new THREE.Mesh(streak, this.comet);
    const orb = new THREE.Mesh(plane, this.orb);
    orb.scale.setScalar(head);
    tail.frustumCulled = orb.frustumCulled = false;
    group.add(tail, orb);
    return group;
  }

  dispose() { this.comet.dispose(); this.orb.dispose(); }
}
export const glowOrb = () => new THREE.Mesh(plane, orbMaterial());

// ---------- Bänder und Blitze ----------

const STRIP = `
  attribute vec3 along; attribute vec3 edge; // quer, Fortschritt, Breite
  varying vec2 vP; varying float vWide;
  void main() {
    vec3 eye = cameraPosition - position;
    vec3 side = cross(along, eye);
    float far = length(eye);
    // Fern breiter, nah schmaler: sonst verschwinden Blitze oder füllen das Bild
    vec3 at = position + side / max(0.0001, length(side)) * edge.x * edge.z * clamp(far / 30.0, 0.22, 3.0);
    vP = edge.xy; vWide = edge.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;

// Mehrere Bänder in einem Netz; lines = [[Punkte, Breite], …]
class Strips {
  constructor(scene, points, material) {
    this.points = points;
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'along', 'edge']) geometry.setAttribute(name, this[name] = new THREE.BufferAttribute(new Float32Array(points * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.index = new THREE.BufferAttribute(new Uint16Array(points * 6), 1);
    geometry.setIndex(this.index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.way = new THREE.Vector3();
    scene.add(this.mesh);
  }

  fill(lines) {
    let v = 0, n = 0;
    const { position, along, edge, index, way } = this;
    for (const [line, width] of lines) {
      line.forEach((p, i) => {
        way.copy(line[Math.min(i + 1, line.length - 1)]).sub(line[Math.max(i - 1, 0)]);
        for (const side of [-1, 1]) {
          position.setXYZ(v, p.x, p.y, p.z);
          along.setXYZ(v, way.x, way.y, way.z);
          edge.setXYZ(v, side, i / (line.length - 1), width);
          v++;
        }
        if (i === line.length - 1) return;
        index.array.set([v - 2, v - 1, v, v - 1, v + 1, v], n);
        n += 6;
      });
    }
    position.needsUpdate = along.needsUpdate = edge.needsUpdate = index.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n);
  }
}

const boltMaterial = () => energy(STRIP, `varying vec2 vP; varying float vWide;
  void main() {
    float x = vP.x;
    float buzz = 0.75 + 0.5 * tex(vec2(vP.y * 1.5 + seed, clock * 3.0)).r;
    float h = exp(-x * x * 170.0) * 1.3 + exp(-x * x * 16.0) * 0.42 + exp(-abs(x) * 4.5) * smoothstep(1.0, 0.5, abs(x)) * 0.14;
    h *= buzz * power * pow(1.0 - age, 0.8);
    emit(heat(h), h, h * 0.55);
  }`);

const ARC_LIFE = 0.36;
const ARC_POINTS = 100;

// Verzweigte Blitze, die mehrmals neu überspringen, und gerade Laserlinien
export class Arcs {
  constructor(scene) {
    this.scene = scene;
    this.arcs = Array.from({ length: 30 }, () => ({ strips: new Strips(scene, ARC_POINTS, boltMaterial()), life: 0, from: new THREE.Vector3(), to: new THREE.Vector3() }));
  }

  // jag = Ausschlag der Zacken in Metern, 0 = gerade
  add(from, to, color, { jag = 3, width = 0.9, life = ARC_LIFE, forks = 4, delay = 0 } = {}) {
    const arc = this.arcs.find(a => a.life <= 0);
    if (!arc) return;
    arc.from.copy(from);
    arc.to.copy(to);
    Object.assign(arc, { jag, width, life, span: life, forks, delay, flick: 0 });
    const { material } = arc.strips.mesh;
    paint(material, color);
    material.uniforms.seed.value = Math.random();
    material.uniforms.age.value = 0;
    this.strike(arc);
    arc.strips.mesh.visible = delay <= 0;
  }

  // Zickzack durch wiederholtes Halbieren
  path(from, to, jag, depth) {
    if (!depth) return [from, to];
    const middle = from.clone().lerp(to, rand(0.4, 0.6));
    middle.x += rand(-jag, jag) / 2;
    middle.y += rand(-jag, jag) / 2;
    middle.z += rand(-jag, jag) / 2;
    return [...this.path(from, middle, jag * 0.55, depth - 1).slice(0, -1), ...this.path(middle, to, jag * 0.55, depth - 1)];
  }

  strike(arc) {
    const { from, to, jag, width, forks } = arc;
    if (!jag) { arc.strips.fill([[[from, to], width]]); return; }
    const main = this.path(from, to, jag, 5);
    const lines = [[main, width]];
    const reach = from.distanceTo(to);
    for (let i = 0; i < forks; i++) {
      const start = main[Math.floor(rand(3, main.length - 6))];
      const end = start.clone().lerp(to, rand(0.15, 0.4));
      const off = Math.min(reach * 0.25, jag * 1.6);
      end.x += rand(-off, off);
      end.y += rand(-off, off);
      end.z += rand(-off, off);
      lines.push([this.path(start, end, jag * 0.45, 3), width * 0.5]);
    }
    arc.strips.fill(lines);
  }

  update(dt) {
    for (const arc of this.arcs) {
      if (arc.life <= 0) continue;
      const { mesh } = arc.strips;
      if (arc.delay > 0) {
        if ((arc.delay -= dt) > 0) continue;
        mesh.visible = true;
      }
      if ((arc.life -= dt) <= 0) { mesh.visible = false; continue; }
      mesh.material.uniforms.age.value = 1 - arc.life / arc.span;
      if (arc.jag && (arc.flick += dt) > 0.055) { arc.flick = 0; this.strike(arc); }
    }
  }

  clear() { for (const arc of this.arcs) { arc.life = 0; arc.strips.mesh.visible = false; } }
}

const ribbonMaterial = () => energy(STRIP, `varying vec2 vP; varying float vWide;
  void main() {
    float x = vP.x, t = 1.0 - vP.y; // 1 = vorn
    float flame = tex(vec2(x * 0.2 + seed, vP.y * 1.6 + clock * 1.4)).g;
    float h = (exp(-x * x * mix(60.0, 9.0, t)) * (0.4 + flame) + exp(-x * x * 220.0) * t) * t * t * power;
    emit(heat(h), h, h * 0.55);
  }`);

// Leuchtband hinter etwas, das sich bewegt
export class Ribbon {
  constructor(scene, count = 26, width = 0.5) {
    this.strips = new Strips(scene, count, ribbonMaterial());
    this.count = count;
    this.width = width;
    this.spots = [];
  }

  start(at, color) {
    this.spots = Array.from({ length: this.count }, () => at.clone());
    this.timer = 0;
    this.power = 1;
    paint(this.strips.mesh.material, color);
    this.strips.mesh.visible = true;
  }

  get alive() { return this.strips.mesh.visible; }

  // Ohne at bleibt das Band stehen und verglüht
  update(dt, at = null) {
    if (!this.alive) return;
    if (!at && (this.power -= dt * 3) <= 0) { this.stop(); return; }
    if (at) {
      if ((this.timer += dt) > 1 / 60) {
        this.timer = 0;
        const last = this.spots.pop();
        this.spots.unshift(last);
      }
      this.spots[0].copy(at);
    }
    this.strips.mesh.material.uniforms.power.value = this.power;
    this.strips.fill([[this.spots, this.width]]);
  }

  stop() { this.strips.mesh.visible = false; }
}

// ---------- Nachbilder ----------

const ghostMaterial = () => energy(`
  varying vec3 vN, vEye, vSpot;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vSpot = at.xyz;
    vN = normalize(normalMatrix * normal);
    vec4 mv = viewMatrix * at;
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`, `varying vec3 vN, vEye, vSpot;
  void main() {
    ${RIM}
    float dust = tex(vSpot.xy * 0.9 + seed).r * 0.6 + tex(vSpot.zy * 1.7).a * 0.4;
    if (dust < age * 1.1 - 0.12) discard;
    float edge = smoothstep(0.12, 0.0, dust - age * 1.1 + 0.12);
    float lines = 0.7 + 0.3 * sin(vSpot.y * 70.0 - clock * 18.0);
    float h = (pow(rim, 1.6) * 0.85 + 0.16) * lines + edge * 0.8;
    emit(heat(h), h * power, h * power * 0.55);
  }`, { side: THREE.FrontSide });

// Leuchtende Kopie der Figur in der Haltung, die sie gerade hat
export class Ghosts {
  constructor(scene, count = 9) {
    this.ghosts = Array.from({ length: count }, () => {
      const group = new THREE.Group();
      group.visible = group.matrixAutoUpdate = false;
      scene.add(group);
      return { group, material: ghostMaterial(), life: 0, meshes: [] };
    });
  }

  add(player, color, { life = 0.5, power = 0.8, delay = 0 } = {}) {
    const ghost = this.ghosts.find(g => g.life <= 0);
    if (!ghost) return null;
    const { group, material, meshes } = ghost;
    group.matrix.identity(); // lichtkraft.js verschiebt Kopien
    group.matrixWorld.identity();
    player.group.updateMatrixWorld(true);
    let used = 0;
    const visit = object => {
      if (!object.visible) return;
      if (object.isMesh && object.layers.mask & 1 && !object.isInstancedMesh && !object.material.transparent) {
        const mesh = meshes[used] ??= Object.assign(new THREE.Mesh(object.geometry, material), { matrixAutoUpdate: false });
        mesh.geometry = object.geometry;
        mesh.matrixWorld.copy(object.matrixWorld);
        mesh.matrix.copy(object.matrixWorld);
        mesh.visible = true;
        if (!mesh.parent) group.add(mesh);
        used++;
      }
      object.children.forEach(visit);
    };
    visit(player.group);
    for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
    paint(material, color);
    material.uniforms.power.value = power;
    material.uniforms.age.value = 0;
    material.uniforms.seed.value = Math.random();
    Object.assign(ghost, { life, span: life, delay });
    group.visible = delay <= 0;
    return ghost;
  }

  update(dt) {
    for (const ghost of this.ghosts) {
      if (ghost.life <= 0) continue;
      if (ghost.delay > 0) {
        if ((ghost.delay -= dt) > 0) continue;
        ghost.group.visible = true;
      }
      ghost.life -= dt;
      ghost.group.visible = ghost.life > 0;
      ghost.material.uniforms.age.value = smoothstep(1 - ghost.life / ghost.span, 0, 1);
    }
  }

  clear() { for (const ghost of this.ghosts) { ghost.life = 0; ghost.group.visible = false; } }
}

export const looks = { SOLID, FLAT, RIM, POLAR, plane, ball, tube, dial: () => map('dial', dialTexture), glyph: () => map('glyph', glyphTexture) };
