// bewuchs.js – Gras rund um die Figur. Die Grafikkarte setzt jeden Halm selbst: Aus seiner Nummer folgt der Platz in einem
// Raster, das mit der Kamera mitwandert. Eine Karte sagt, wo Rasen liegt und wie hoch der Boden dort ist
import * as THREE from 'three';

export const CURB = 0.16; // so hoch liegen Gehwege über der Fahrbahn
const REACH = 34; // halbe Kantenlänge des Felds in Metern
export const HALME = { hoch: 190, mittel: 120, einfach: 0 }; // Büschel je Kante

function tuft() {
  const [position, bend, index] = [[], [], []];
  for (let blade = 0; blade < 5; blade++) {
    const turn = blade * 2.4;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [ox, oz] = [Math.cos(turn * 1.7) * 0.09, Math.sin(turn * 1.7) * 0.09];
    const base = position.length / 3;
    const tall = 0.75 + (blade * 0.37 % 0.4);
    for (const [y, half] of [[0, 1], [0.55, 0.75], [1, 0]]) for (const side of half ? [-1, 1] : [0]) {
      const x = side * half * 0.017;
      position.push(ox + x * c, y * tall, oz + x * s);
      bend.push(-s * y * y, c * y * y);
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  return { position, bend, index };
}

export class Gras {
  // map: rg = wo Rasen liegt (rot verhindert ihn), heights: Bodenhöhe oder null; area: { x, z, w, d } in der Welt
  constructor(scene, { map, area, ground = 0, heights = null, tall = 0.34, tint = [0.105, 0.17, 0.045], flip = false, here }) {
    Object.assign(this, { area, here, ground });
    this.uniforms = {
      lawnMap: { value: map }, lawnHeights: { value: heights }, lawnArea: { value: new THREE.Vector4(area.x, area.z, area.w, area.d) },
      lawnTime: { value: 0 }, lawnStep: { value: new THREE.Vector3() }, lawnTint: { value: new THREE.Vector3(...tint) },
    };
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide, userData: { smooth: true } });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 bend; uniform sampler2D lawnMap, lawnHeights; uniform vec4 lawnArea; uniform float lawnTime; uniform vec3 lawnStep;
          varying vec3 vBlade;
          // Von Hand gemittelt, denn Fließkommabilder kann nicht jede Karte weich lesen
          float groundAt(vec2 uv) {
            vec2 size = vec2(textureSize(lawnHeights, 0)), p = uv * size - 0.5, f = fract(p);
            ivec2 i = ivec2(floor(p)), top = ivec2(size) - 1;
            #define H(a, b) texelFetch(lawnHeights, clamp(i + ivec2(a, b), ivec2(0), top), 0).r
            return mix(mix(H(0, 0), H(1, 0), f.x), mix(H(0, 1), H(1, 1), f.x), f.y);
          }
          float die(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(bend.x * 0.5, 1.0, bend.y * 0.5));')
        .replace('#include <begin_vertex>', `
          float cells = float(SIDE), wide = ${(REACH * 2).toFixed(1)} / cells;
          vec2 cell = vec2(mod(float(gl_InstanceID), cells), floor(float(gl_InstanceID) / cells));
          // Feste Plätze in der Welt: Das Raster springt immer um ganze Zellen mit
          vec2 at = cell + cells * floor((cameraPosition.xz / wide - cell) / cells + 0.5);
          float r1 = die(at), r2 = die(at + 71.0), r3 = die(at + 133.0);
          vec2 spot = (at + vec2(r1, r2)) * wide;
          vec2 uvAt = (spot - lawnArea.xy) / lawnArea.zw;
          vec4 kind = texture2D(lawnMap, vec2(uvAt.x, ${flip ? '1.0 - uvAt.y' : 'uvAt.y'}));
          float grown = step(0.6, kind.g - kind.r) * step(abs(uvAt.x - 0.5), 0.5) * step(abs(uvAt.y - 0.5), 0.5);
          float away = distance(spot, cameraPosition.xz);
          grown *= 1.0 - smoothstep(${(REACH * 0.55).toFixed(1)}, ${(REACH * 0.98).toFixed(1)}, away + r3 * 4.0);
          float size = ${tall.toFixed(2)} * (0.55 + r3 * 0.75) * (0.7 + 0.6 * die(floor(spot * 0.35))) * grown;
          float turn = r2 * 6.283;
          mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
          float wind = sin(lawnTime * 1.7 + spot.x * 0.35 + spot.y * 0.22) * 0.5 + sin(lawnTime * 3.1 + spot.y * 0.9) * 0.2 + 0.35;
          // Wer hindurchläuft, drückt die Halme weg
          vec2 press_ = spot - lawnStep.xy;
          float push_ = lawnStep.z * (1.0 - smoothstep(0.25, 1.1, length(press_)));
          vec2 lean = spin * bend * (0.35 + r1 * 0.35) + vec2(wind * 0.22, wind * 0.1) * position.y * position.y + normalize(press_ + 0.001) * push_ * 0.9 * position.y;
          vec3 transformed = vec3(spot.x, ${heights ? 'groundAt(uvAt)' : ground.toFixed(2)}, spot.y);
          transformed.xz += spin * position.xz * (0.6 + size) * step(0.01, size) + lean * size;
          transformed.y += position.y * size * (1.0 - 0.6 * push_) - 0.02 + ${heights ? '0.0' : `${CURB} * step(0.03, kind.r) * step(kind.r, 0.12)`}; // Vorgärten liegen so hoch wie der Gehweg
          vBlade = vec3(position.y, r1, r2);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBlade; uniform vec3 lawnTint;')
        .replace('#include <color_fragment>', `
          diffuseColor.rgb = lawnTint * mix(vec3(0.55), vec3(1.35, 1.25, 1.1), vBlade.x) * (0.75 + 0.5 * vBlade.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.24, 0.09), step(0.86, vBlade.z) * 0.6 * vBlade.x);`)
        // Beide Seiten gleich hell, sonst flimmert das Feld
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { // Gegenlicht: Die Sonne scheint durch die Halme hindurch
            float through = pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.0), 3.0);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.25, 1.35, 0.5) * directLight.color * (0.12 + through * 0.9) * vBlade.x;
          }`);
    };
    material.customProgramCacheKey = () => `gras${flip}${!!heights}${tall}${ground}`;
    this.material = material;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  setup(side) {
    this.side = side;
    if (!side) { this.mesh.visible = false; return; }
    const { position, bend, index } = tuft();
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 2));
    geometry.setIndex(index);
    geometry.instanceCount = side * side;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.material.defines.SIDE = side;
    this.material.needsUpdate = true;
  }

  // eye: Kamera, feet: Füße der Figur
  update(time, eye, feet, outside) {
    const { area, uniforms } = this;
    const near = eye.x > area.x - REACH && eye.x < area.x + area.w + REACH && eye.z > area.z - REACH && eye.z < area.z + area.d + REACH;
    this.mesh.visible = !!this.side && outside && near && this.here(eye);
    if (!this.mesh.visible) return;
    uniforms.lawnTime.value = time;
    uniforms.lawnStep.value.set(feet.x, feet.z, 1 - THREE.MathUtils.smoothstep(feet.y - (this.floor?.(feet.x, feet.z) ?? this.ground), 0.3, 1.2));
  }
}

// Grobes Raster der Rasenflächen: Lohnt es sich, von hier aus Gras zu zeichnen?
export function lawnNear(canvas, area, step = 8) {
  const [w, h] = [Math.ceil(area.w / step), Math.ceil(area.d / step)];
  const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const reach = Math.ceil(REACH / step);
  const close = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4;
    if (data[k + 1] - data[k] < 40) continue;
    for (let b = Math.max(0, j - reach); b <= Math.min(h - 1, j + reach); b++) close.fill(1, b * w + Math.max(0, i - reach), b * w + Math.min(w, i + reach + 1));
  }
  return (x, z) => {
    const [i, j] = [Math.floor((x - area.x) / step), Math.floor((z - area.z) / step)];
    return i >= 0 && j >= 0 && i < w && j < h && close[j * w + i] === 1;
  };
}
