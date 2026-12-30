// stoffe.js – PBR-Texturen aus Rauschen: Die Grafikkarte zeichnet beim Laden je Stoff Farbe, Höhe, Neigung, Rauheit und
// Eckenschatten. Alle liegen in zwei Texturstapeln, jedes Material nimmt sich daraus seine Schicht
import * as THREE from 'three';

const SIZE = 512;
// Reihenfolge = Schicht; size: so viele Meter deckt eine Kachel ab
export const STOFFE = {
  asphalt: { size: 2.4, relief: 1.1 }, platte: { size: 3, relief: 0.9 }, ziegel: { size: 2, relief: 1.5 }, quader: { size: 3, relief: 1.5 }, rasen: { size: 2.5, relief: 1.6 },
  metall: { size: 2.6, relief: 0.35 }, kies: { size: 2.2, relief: 1.6 }, fels: { size: 7, relief: 2.4 }, holz: { size: 1.92, relief: 1.1 }, putz: { size: 2.8, relief: 0.8 },
};
const NAMES = Object.keys(STOFFE);
export const schicht = name => `${NAMES.indexOf(name)}.0`;
export const meter = name => STOFFE[name].size.toFixed(2);

// Gemeinsame Werte für alle Materialien; gefüllt werden sie von backen()
// stoffWeit: ab dieser Entfernung in Metern bleibt es bei der glatten Farbe, das spart Zugriffe auf die Texturen
export const stoffWerte = { stoffTilt: { value: null }, stoffTint: { value: null }, stoffWeit: { value: 420 } };

// tilt: xy Neigung, z Rauheit, w Eckenschatten. tint: Farbfaktor (0.5 = unverändert), w Höhe
export const STOFF_GLSL = `
  uniform sampler2DArray stoffTilt, stoffTint; uniform float stoffWeit;
  vec4 stoffN = vec4(0.5, 0.5, 0.5, 1.0); vec4 stoffF = vec4(0.5);
  vec3 stoffU = vec3(1.0, 0.0, 0.0), stoffV = vec3(0.0, 0.0, 1.0);
  float stoffStark = 0.0;
  // Ableitungen kommen von außen, sonst bricht die Auflösung an Kanten im Muster
  void stoff(vec2 uv, vec2 dx, vec2 dy, float layer) {
    float weit_ = length(vViewPosition) / stoffWeit;
    if (weit_ > 1.0) return;
    float da_ = 1.0 - smoothstep(0.6, 1.0, weit_);
    stoffN = mix(stoffN, textureGrad(stoffTilt, vec3(uv, layer), dx, dy), da_);
    stoffF = mix(stoffF, textureGrad(stoffTint, vec3(uv, layer), dx, dy), da_);
  }
  vec3 stoffFarbe() { return mix(vec3(1.0), stoffF.rgb * 2.0 * mix(1.0, stoffN.w, 0.7), stoffStark); }
  float stoffRau(float rough) { return clamp(rough * mix(1.0, stoffN.z * 2.0, stoffStark), 0.05, 1.0); }
  vec3 stoffNormal(vec3 normal_) {
    vec2 t = (stoffN.xy * 2.0 - 1.0) * stoffStark;
    return normalize(normal_ - (viewMatrix * vec4(stoffU * t.x + stoffV * t.y, 0.0)).xyz);
  }
`;

const BAKE = `
  precision highp float;
  varying vec2 vUv; uniform float part;
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
  // Kachelbares Rauschen: n Zellen je Kachel
  float grid(vec2 uv, vec2 n, float seed) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 a = mod(i, n) + seed, b = mod(i + 1.0, n) + seed;
    return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
  }
  float fbm(vec2 uv, vec2 n, float seed) { return grid(uv, n, seed) * 0.5 + grid(uv, n * 2.0, seed + 11.0) * 0.27 + grid(uv, n * 4.0, seed + 23.0) * 0.15 + grid(uv, n * 8.0, seed + 41.0) * 0.08; }
  // Abstand zum nächsten Korn und dessen Zufallszahl, zuletzt Abstand zum zweiten
  vec3 cells(vec2 uv, float n, float seed) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    vec3 best = vec3(9.0, 0.0, 9.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(x, y), id = mod(i + c, n) + seed;
      float d = length(c + 0.1 + 0.8 * vec2(hash(id), hash(id + 57.0)) - f);
      if (d < best.x) best = vec3(d, hash(id + 91.0), best.x); else best.z = min(best.z, d);
    }
    return best;
  }
  // Steine in versetzten Reihen: Höhe ohne Fuge, Zufallszahl, Fuge
  vec3 bricks(vec2 uv, vec2 n, vec2 gap) {
    vec2 p = uv * n;
    p.x += 0.5 * mod(floor(p.y), 2.0);
    vec2 id = mod(floor(p), n), q = min(fract(p), 1.0 - fract(p));
    vec2 rough = (vec2(fbm(uv, vec2(24.0), 5.0), fbm(uv, vec2(24.0), 9.0)) - 0.5) * gap * 1.2;
    vec2 e = smoothstep(gap * 0.55, gap * 1.35, q + rough);
    return vec3(e.x * e.y, hash(id + 3.0), 1.0);
  }
  // rgb Farbfaktor, w Höhe; rough getrennt
  vec4 make(vec2 uv, out float rough) {
    vec3 tint = vec3(1.0); float h = 0.5; rough = 1.0;
    #if STOFF == 0 // Asphalt: Splitt in Bitumen, feine Risse
      vec3 a = cells(uv, 70.0, 1.0), b = cells(uv, 34.0, 7.0);
      float chip = max((1.0 - smoothstep(0.18, 0.5, a.x)) * (0.5 + 0.5 * a.y), (1.0 - smoothstep(0.2, 0.42, b.x)) * step(0.45, b.y));
      float crack = 1.0 - smoothstep(0.0, 0.035, abs(fbm(uv, vec2(3.0), 60.0) - 0.5));
      crack *= smoothstep(0.52, 0.62, fbm(uv, vec2(2.0), 80.0));
      h = 0.35 + chip * 0.4 + (fbm(uv, vec2(6.0), 2.0) - 0.5) * 0.3 - crack * 0.5;
      tint = vec3(0.78 + chip * 0.42 * (0.5 + a.y)) * (1.0 - 0.55 * crack) * (0.85 + 0.3 * fbm(uv, vec2(5.0), 4.0));
      tint *= mix(vec3(1.0, 0.98, 0.95), vec3(0.95, 0.98, 1.05), b.y);
      rough = 1.0 - chip * 0.22;
    #elif STOFF == 1 // Gehwegplatte: Beton mit Poren
      float n = fbm(uv, vec2(5.0), 12.0), fine = fbm(uv, vec2(48.0), 14.0);
      vec3 pore = cells(uv, 110.0, 15.0);
      float hole = (1.0 - smoothstep(0.05, 0.16, pore.x)) * step(0.8, pore.y) * 0.45;
      h = 0.6 + (n - 0.5) * 0.25 + (fine - 0.5) * 0.35 - hole * 0.4;
      tint = vec3(0.82 + n * 0.3 + (fine - 0.5) * 0.35) * (1.0 - hole * 0.45);
      rough = 0.9 + (n - 0.5) * 0.4;
    #elif STOFF == 2 // Ziegel, 8 x 24 je Kachel
      vec3 b = bricks(uv, vec2(8.0, 24.0), vec2(0.045, 0.12));
      float n = fbm(uv, vec2(20.0), 21.0), wide = fbm(uv, vec2(4.0), 22.0);
      float chipped = smoothstep(0.62, 0.75, fbm(uv, vec2(14.0), 25.0)) * b.x;
      h = b.x * (0.62 + b.y * 0.2 + (n - 0.5) * 0.4) - chipped * 0.18 + (1.0 - b.x) * n * 0.12;
      vec3 stone = mix(vec3(0.72, 0.62, 0.6), vec3(1.22, 1.1, 1.0), b.y) * (0.75 + n * 0.5);
      stone = mix(stone, vec3(0.5, 0.45, 0.48), step(0.9, b.y) * 0.7); // einzelne überbrannte
      tint = mix(vec3(1.05, 1.08, 1.08) * (0.8 + n * 0.4), stone, b.x) * (0.88 + wide * 0.24);
      rough = mix(1.12, 0.92, b.x);
    #elif STOFF == 3 // Quader, 2 x 4 je Kachel, gespitzte Fläche
      vec3 b = bricks(uv, vec2(2.0, 4.0), vec2(0.012, 0.024));
      float n = fbm(uv, vec2(9.0), 31.0), fine = fbm(uv, vec2(40.0), 33.0);
      vec3 pick_ = cells(uv, 44.0, 35.0);
      h = b.x * (0.7 + b.y * 0.1 + (n - 0.5) * 0.3 + (fine - 0.5) * 0.22) - 0.12 * (1.0 - smoothstep(0.1, 0.3, pick_.x)) * b.x;
      tint = vec3(0.86 + b.y * 0.2 + (n - 0.5) * 0.35 + (fine - 0.5) * 0.25) * mix(vec3(0.62), vec3(1.0), b.x) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.03), b.y);
      rough = 1.0 + (n - 0.5) * 0.3;
    #elif STOFF == 4 // Rasen: Büschel, Halme, Erde
      float tuft = cells(uv, 16.0, 41.0).x, blade = grid(uv, vec2(110.0, 34.0), 42.0) * 0.5 + grid(uv, vec2(38.0, 120.0), 43.0) * 0.5;
      float n = fbm(uv, vec2(6.0), 45.0);
      float bare = smoothstep(0.6, 0.74, fbm(uv, vec2(5.0), 47.0));
      h = (0.8 - tuft * 0.5) * (1.0 - bare * 0.6) + (blade - 0.5) * 0.6;
      tint = mix(vec3(0.7, 0.85, 0.55), vec3(1.25, 1.15, 0.8), blade) * (0.72 + n * 0.55) * (1.15 - tuft * 0.5);
      tint = mix(tint, vec3(1.35, 0.92, 0.62) * (0.6 + n * 0.5), bare * 0.55);
    #elif STOFF == 5 // Metall: Walzspuren, Kratzer, matte Flecken
      float brush = grid(uv, vec2(4.0, 220.0), 51.0) * 0.6 + grid(uv, vec2(12.0, 128.0), 52.0) * 0.4;
      float n = fbm(uv, vec2(5.0), 53.0);
      float s1 = 1.0 - smoothstep(0.0, 0.012, abs(fract(uv.x * 3.0 + uv.y * 2.0 + grid(uv, vec2(3.0), 54.0) * 0.4) - 0.5));
      s1 *= step(0.62, grid(uv, vec2(9.0), 55.0));
      h = 0.5 + (brush - 0.5) * 0.4 - s1 * 0.35 + (n - 0.5) * 0.25;
      tint = vec3(0.92 + (brush - 0.5) * 0.14 + (n - 0.5) * 0.22 + s1 * 0.2);
      rough = 0.78 + n * 0.5 + (brush - 0.5) * 0.3 - s1 * 0.2;
    #elif STOFF == 6 // Kies auf Dachpappe
      vec3 a = cells(uv, 46.0, 61.0), b = cells(uv, 26.0, 63.0);
      float s = max(sqrt(max(0.0, 1.0 - a.x * a.x * 3.2)) * 0.75, sqrt(max(0.0, 1.0 - b.x * b.x * 4.0)) * step(0.5, b.y));
      float grey = b.x < 0.45 && b.y > 0.5 ? b.y : a.y;
      h = s;
      tint = vec3(0.45 + 0.75 * grey) * mix(vec3(1.08, 1.0, 0.9), vec3(0.92, 0.98, 1.06), fract(grey * 7.0)) * (0.35 + 0.75 * s);
    #elif STOFF == 7 // Fels: Schichten und Brüche
      float n = fbm(uv, vec2(4.0), 71.0), ridge = 1.0 - abs(fbm(uv, vec2(7.0, 3.0), 73.0) * 2.0 - 1.0);
      vec3 c = cells(uv, 9.0, 75.0);
      float split = smoothstep(0.0, 0.09, c.z - c.x);
      h = n * 0.5 + ridge * 0.35 + c.y * 0.25 - (1.0 - split) * 0.25 + (fbm(uv, vec2(40.0), 77.0) - 0.5) * 0.2;
      tint = vec3(0.6 + n * 0.5 + ridge * 0.2) * mix(vec3(0.6), vec3(1.0), split) * mix(vec3(1.1, 0.96, 0.88), vec3(0.94, 1.0, 1.05), c.y);
    #elif STOFF == 8 // Holzverschalung, 8 Bretter je Kachel
      float row = floor(uv.y * 8.0), y = fract(uv.y * 8.0), id = hash(vec2(row, 81.0));
      float fibre = grid(uv + vec2(id, 0.0), vec2(5.0, 160.0), 83.0) * 0.6 + grid(uv, vec2(14.0, 96.0), 85.0) * 0.4;
      vec3 knot = cells(vec2(uv.x, uv.y * 0.5), 6.0, 87.0);
      float k = (1.0 - smoothstep(0.04, 0.12, knot.x)) * step(0.7, knot.y);
      h = smoothstep(0.0, 0.06, y) * (1.0 - y * 0.45) * 0.85 + (fibre - 0.5) * 0.22 - k * 0.15;
      tint = vec3(0.84 + id * 0.18 + (fibre - 0.5) * 0.3) * mix(0.45, 1.0, smoothstep(0.0, 0.08, y)) * (1.0 - k * 0.3);
      rough = 0.95 + (fibre - 0.5) * 0.4;
    #else // Putz
      float n = fbm(uv, vec2(5.0), 91.0), fine = fbm(uv, vec2(52.0), 93.0), wave = fbm(uv, vec2(14.0, 9.0), 95.0);
      h = 0.5 + (fine - 0.5) * 0.45 + (wave - 0.5) * 0.4;
      tint = vec3(0.9 + (n - 0.5) * 0.28 + (fine - 0.5) * 0.18);
      rough = 1.0 + (n - 0.5) * 0.25;
    #endif
    return vec4(tint, clamp(h, 0.0, 1.0));
  }
  void main() {
    float rough;
    vec4 here = make(vUv, rough);
    gl_FragColor = part > 0.5 ? vec4(here.rgb * 0.5, here.w) : vec4(here.w, rough * 0.5, 0.0, 1.0);
  }
`;

// Zweiter Schritt: Neigung und Eckenschatten aus dem fertigen Höhenbild. Rechnete ein einziges Programm die Höhe für alle
// Nachbarn selbst aus, übersetzte Windows daran minutenlang und der ganze Browser stand
const TILT = `
  precision highp float;
  varying vec2 vUv; uniform sampler2D map; uniform float relief;
  float high(vec2 shift) { return textureLod(map, vUv + shift, 0.0).r; }
  void main() {
    float e = 1.0 / ${SIZE}.0;
    vec2 here = textureLod(map, vUv, 0.0).rg;
    vec2 lean = vec2(high(vec2(e, 0.0)) - high(vec2(-e, 0.0)), high(vec2(0.0, e)) - high(vec2(0.0, -e)));
    // Eckenschatten: liegt der Punkt tiefer als seine Umgebung?
    vec2 a = vec2(e * 5.0, 0.0), b = vec2(e * 3.5355, e * -3.5355);
    float around = high(a) + high(-a) + high(a.yx) + high(-a.yx) + high(b) + high(-b) + high(b.xx) + high(b.yy);
    float open = 1.0 - clamp((around / 8.0 - here.r) * 1.5, 0.0, 0.7);
    gl_FragColor = vec4(clamp(lean * relief * 0.9, -1.0, 1.0) * 0.5 + 0.5, here.g, open);
  }
`;

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Zeichnet alle Stoffe. pause() wird nach jedem abgewartet, so bleibt die Seite beim Laden bedienbar
export async function backen(renderer, pause = () => {}) {
  const pass = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  scene.add(sheet);
  const lens = new THREE.Camera();
  const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const heights = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false });
  const draw = (material, goal) => { sheet.material = material; renderer.setRenderTarget(goal); renderer.render(scene, lens); };
  const [tilts, tints] = [0, 1].map(() => new Uint8Array(SIZE * SIZE * 4 * NAMES.length));
  const read = (data, layer) => renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, data.subarray(layer * SIZE * SIZE * 4, (layer + 1) * SIZE * SIZE * 4));

  const tilt = pass({ map: { value: heights.texture }, relief: { value: 1 } }, TILT);
  const makers = NAMES.map((_, layer) => pass({ part: { value: 0 } }, BAKE, { STOFF: layer }));
  // Alle Programme gleichzeitig übersetzen lassen, die Grafikkarte meldet sich, wenn sie fertig ist
  const crowd = new THREE.Scene();
  for (const material of [tilt, ...makers]) crowd.add(new THREE.Mesh(sheet.geometry, material));
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(crowd, lens);
  renderer.setRenderTarget(null);
  await ready;
  for (const [layer, name] of NAMES.entries()) {
    const maker = makers[layer];
    draw(maker, heights);
    tilt.uniforms.relief.value = STOFFE[name].relief;
    draw(tilt, target);
    read(tilts, layer);
    maker.uniforms.part.value = 1;
    draw(maker, target);
    read(tints, layer);
    renderer.setRenderTarget(null);
    await pause();
  }
  for (const [name, data] of [['stoffTilt', tilts], ['stoffTint', tints]]) {
    const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, NAMES.length);
    Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
    stoffWerte[name].value = texture;
  }
  heights.dispose();
  target.dispose();
  for (const material of [tilt, ...makers]) material.dispose();
  sheet.geometry.dispose();
}
