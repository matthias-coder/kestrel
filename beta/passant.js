// passant.js – Körper der Fußgänger: eine Geometrie mit Gliedmaßen, die der Vertex-Shader beugt. So genügt ein Zeichenaufruf für viele.
// Maße wie person() in figures.js, Blick nach -z
import * as THREE from 'three';

const [RUMPF, OBERL, OBERR, UNTERL, UNTERR, ARML, ARMR, HANDL, HANDR, KOPF] = Array.from({ length: 10 }, (_, i) => i);
const [HEMD, HOSE, HAUT, HAAR, DUNKEL, AERMEL, BEIWERK] = Array.from({ length: 7 }, (_, i) => i);
// Beiwerk: jedes Bit blendet ein Teil ein
export const TEILE = { handy: 1, tasche: 2, rucksack: 4, kappe: 8, lang: 16, kurzarm: 32 };

export const HAUTFARBEN = [0xf0c6a4, 0xd79f77, 0xa86f4b, 0x6f4630, 0xe4b48f];
export const HAARFARBEN = [0x2a1d18, 0x5a3a22, 0x9a6b35, 0xb9b3ab, 0x7c2f1f, 0x16120f];
export const HEMDEN = [0x3f6f92, 0x9c4038, 0x4d7a5c, 0xb98a3c, 0x6b5488, 0xd8d2c6, 0x2e3440, 0x7a6a58, 0x20262c, 0xa8a49b, 0x5d2f38, 0x355048];
export const HOSEN = [0x2d3448, 0x4a4038, 0x5b6474, 0x1f2126, 0x6e6350, 0x3a4a5e];
export const BUNT = [0x7d2430, 0x23503f, 0x27406e, 0x3a3a40, 0x8a5a2c, 0xa8a49b];

export function koerper(fein) {
  const [rund, kappen] = fein ? [10, 3] : [5, 1];
  const [position, normal, teil] = [[], [], []];
  const add = (geometry, x, y, z, glied, farbe, bit = 0, scale = [1, 1, 1]) => {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry).scale(...scale).translate(x, y, z);
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) teil.push(glied, farbe, bit);
  };
  const rohr = (r, l) => new THREE.CapsuleGeometry(r, l, kappen, rund);
  const kugel = (r, ...more) => new THREE.SphereGeometry(r, fein ? 14 : 7, fein ? 10 : 5, ...more);
  const kasten = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  for (const s of [-1, 1]) {
    const [ober, unter, arm, hand] = s < 0 ? [OBERL, UNTERL, ARML, HANDL] : [OBERR, UNTERR, ARMR, HANDR];
    add(rohr(0.094, 0.28), s * 0.105, 0.64, 0, ober, HOSE);
    add(rohr(0.074, 0.3), s * 0.105, 0.26, 0, unter, HOSE);
    add(kasten(0.12, 0.09, 0.27), s * 0.105, 0.05, -0.05, unter, DUNKEL);
    add(rohr(0.064, 0.18), s * 0.25, 1.22, 0, arm, HEMD);
    add(rohr(0.053, 0.18), s * 0.25, 0.95, 0, hand, AERMEL);
    if (fein) add(kugel(0.06), s * 0.25, 0.8, 0, hand, HAUT, 0, [0.8, 1.15, 1]);
  }
  add(rohr(0.185, 0.3), 0, 1.16, 0, RUMPF, HEMD, 0, [1, 1, 0.72]);
  add(rohr(0.17, 0.08), 0, 0.9, 0, RUMPF, HOSE, 0, [1, 1, 0.76]);
  add(new THREE.CylinderGeometry(0.058, 0.07, 0.16, rund), 0, 1.5, 0, KOPF, HAUT);
  add(kugel(0.145), 0, 1.64, 0, KOPF, HAUT, 0, [0.94, 1.15, 1]);
  add(kugel(0.158, 0, Math.PI * 2, 0, Math.PI * 0.46).rotateX(0.28), 0, 1.665, 0.02, KOPF, HAAR);
  add(kugel(0.15), 0, 1.55, 0.075, KOPF, HAAR, TEILE.lang, [0.98, 1.35, 0.55]);
  add(kugel(0.166, 0, Math.PI * 2, 0, Math.PI * 0.42).rotateX(0.12), 0, 1.68, 0.01, KOPF, BEIWERK, TEILE.kappe);
  add(kasten(0.17, 0.02, 0.13), 0, 1.735, -0.18, KOPF, BEIWERK, TEILE.kappe);
  if (fein) {
    for (const s of [-1, 1]) add(kugel(0.017), s * 0.05, 1.655, -0.139, KOPF, DUNKEL);
    add(kasten(0.028, 0.05, 0.035), 0, 1.615, -0.147, KOPF, HAUT);
    add(kasten(0.06, 0.011, 0.02), 0, 1.565, -0.128, KOPF, HAAR);
    add(kasten(0.075, 0.15, 0.012), 0.24, 0.79, -0.06, HANDR, DUNKEL, TEILE.handy);
  }
  add(kasten(0.3, 0.24, 0.09), -0.27, 0.68, 0, HANDL, BEIWERK, TEILE.tasche);
  add(kasten(0.3, 0.42, 0.16), 0, 1.2, 0.2, RUMPF, BEIWERK, TEILE.rucksack);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('teil', new THREE.Float32BufferAttribute(teil, 3));
  return g;
}

// beine: Hüfte und Knie; arme: vor und zur Seite; oben: Ellbogen, Kopf drehen und neigen; rest: Vorbeugen, Absenken, Beiwerk, seine Farbe
const KOPFTEIL = `
  attribute vec3 teil; attribute vec4 beine, arme, oben, rest, farben;
  vec3 kippX(vec3 p, float y, float a) { float c = cos(a), s = sin(a); p.y -= y; return vec3(p.x, p.y * c - p.z * s + y, p.y * s + p.z * c); }
  vec3 kippZ(vec3 p, vec2 o, float a) { float c = cos(a), s = sin(a); p.xy -= o; return vec3(p.x * c - p.y * s + o.x, p.x * s + p.y * c + o.y, p.z); }
  // k = 1 für Punkte, 0 für Richtungen: dann zählen die Drehpunkte nicht
  vec3 beuge(vec3 p, float k) {
    float g = teil.x;
    bool rechts = mod(g, 2.0) < 0.5;
    if (g > 0.5 && g < 4.5) {
      if (g > 2.5) p = kippX(p, 0.46 * k, -(rechts ? beine.w : beine.z));
      p = kippX(p, 0.84 * k, rechts ? beine.y : beine.x);
    } else if (g > 4.5 && g < 8.5) {
      if (g > 6.5) p = kippX(p, 1.08 * k, rechts ? oben.y : oben.x);
      p = kippZ(p, vec2(rechts ? 0.25 : -0.25, 1.36) * k, rechts ? arme.w : -arme.z);
      p = kippX(p, 1.36 * k, rechts ? arme.y : arme.x);
    } else if (g > 8.5) {
      p = kippX(p, 1.5 * k, oben.w);
      float c = cos(oben.z), s = sin(oben.z);
      p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
    }
    if (g < 0.5 || g > 4.5) p = kippX(p, 0.9 * k, -rest.x);
    p.y -= rest.y * k;
    return p;
  }
  bool fehlt() { return teil.z > 0.5 && mod(floor(rest.z / teil.z), 2.0) < 0.5; }
`;
const STELLE = `#include <begin_vertex>
  transformed = fehlt() ? vec3(0.0, 1.0, 0.0) : beuge(transformed, 1.0);`;

export function stoffe() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  material.userData.smooth = true; // kein Korn aus grafik.js, die Muster würden über die Menschen wandern
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTuch;
        ${KOPFTEIL}
        vec3 bunt(float n) { return pow(vec3(floor(n / 65536.0), mod(floor(n / 256.0), 256.0), mod(n, 256.0)) / 255.0, vec3(2.2)); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal = beuge(objectNormal, 0.0);
        float f = teil.y;
        bool kurz = mod(floor(rest.z / 32.0), 2.0) > 0.5;
        vTuch = f < 0.5 ? bunt(farben.x) : f < 1.5 ? bunt(farben.y) : f < 2.5 ? bunt(farben.z) : f < 3.5 ? bunt(farben.w) : f < 4.5 ? vec3(0.012, 0.01, 0.011) : f < 5.5 ? bunt(kurz ? farben.z : farben.x) : bunt(rest.w);`)
      .replace('#include <begin_vertex>', STELLE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTuch;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTuch;');
  };
  material.customProgramCacheKey = () => 'passant';
  const schatten = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  schatten.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${KOPFTEIL}`).replace('#include <begin_vertex>', STELLE);
  };
  schatten.customProgramCacheKey = () => 'passant-schatten';
  return { material, schatten };
}

export const HALTUNG = ['beine', 'arme', 'oben', 'rest', 'farben'];

export function haufen(group, geometry, { material, schatten }, count, wirft) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  for (const name of HALTUNG) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = wirft;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = schatten;
  group.add(mesh);
  return mesh;
}
