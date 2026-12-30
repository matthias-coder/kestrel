// surfaces.js – Oberflächen der Stadt: Asphalt, Gehwegplatten, Rasen, Fassaden, Wasser. Alle Details rechnet die Grafikkarte
import * as THREE from 'three';
import { SPIEGEL_GLSL, spiegelWerte } from './spiegelung.js';
import { STOFF_GLSL, meter, schicht, stoffWerte } from './stoffe.js';

const NOISE = `
  float hash21(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  float noise3(vec3 p) {
    float k = floor(p.z), f = fract(p.z);
    return mix(noise(p.xy + k * 37.7), noise(p.xy + (k + 1.0) * 37.7), f * f * (3.0 - 2.0 * f));
  }
  float layers(vec2 p) { return noise(p) * 0.55 + noise(p * 2.7 + 7.0) * 0.3 + noise(p * 6.3 + 19.0) * 0.15; }
  // Fugenraster: 1 auf der Linie, in der Ferne ausgeblendet
  float joints(vec2 cell, float wide) {
    vec2 soft = fwidth(cell) + 0.0001;
    vec2 d = min(fract(cell), 1.0 - fract(cell));
    vec2 line = 1.0 - smoothstep(vec2(wide), vec2(wide) + soft, d);
    return max(line.x, line.y) * (1.0 - smoothstep(0.2, 0.6, max(soft.x, soft.y)));
  }
  // Spiegelbild des Abendhimmels
  vec3 skyTone(vec3 way) {
    vec3 high = mix(vec3(0.80, 0.40, 0.30), vec3(0.06, 0.07, 0.18), smoothstep(0.02, 0.55, way.y));
    return mix(vec3(0.07, 0.065, 0.085), high, smoothstep(-0.45, 0.06, way.y));
  }
`;
// Richtung einer Fläche aus ihren Ableitungen. Genau von der Kante gesehen sind die null; ohne den winzigen Zusatz käme NaN heraus,
// das der Spiegel in seinen unscharfen Stufen zu schwarzen Flecken ausbreitet
const QUER = 'vec3 quer(vec3 p) { vec3 c = cross(dFdx(p), dFdy(p)); return c / max(length(c), 1e-20); }';
const SUN = 'normalize(vec3(80.0, 75.0, 5.0))';

// Himmel aus der Umgebungskarte (HDR, samt Wolken), nach unten hin die dunkle Stadt
const HIMMEL = `
  vec3 himmel(vec3 way, float rough) {
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      vec3 high = min(textureCubeUV(envMap, envMapRotation * normalize(vec3(way.x, max(way.y, 0.02), way.z)), rough).rgb, vec3(6.0));
      return mix(vec3(0.07, 0.065, 0.085), high, smoothstep(-0.45, 0.06, way.y));
    #else
      return skyTone(way);
    #endif
  }
`;
// Licht, das von hinten durch dünnes Laub dringt; thin sagt, wie dünn es an dieser Stelle ist
const DURCH = `
  #if NUM_DIR_LIGHTS > 0
  {
    float shade = 1.0;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2
      shade = mix(0.3, 1.0, sunShade());
    #endif
    vec3 sun_ = directionalLights[0].direction;
    float through = pow(clamp(dot(-geometryViewDir, normalize(sun_ + normal * 0.35)), 0.0, 1.0), 2.5);
    float wrap = clamp(0.5 - 0.5 * dot(normal, sun_), 0.0, 1.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.2, 1.3, 0.45) * directionalLights[0].color * shade * thin * (0.1 * wrap + 0.75 * through);
  }
  #endif
`;

// Hängt eigene Zeilen in ein Standardmaterial ein. vSpot ist der Punkt in der Welt.
// stoff: Das Material wählt in color selbst seine PBR-Textur; mirror: Es darf mirrored() benutzen
function extend(material, key, { uniforms = {}, vertexHead = '', vertex = '', head = '', color = '', bump = '', rough = '', glow = '', light = '', stoff = false, mirror = false }) {
  if (stoff) material.defines.STOFF = '';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, stoff && stoffWerte, mirror && spiegelWerte);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;
        ${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${QUER}\n${NOISE}\n${stoff ? STOFF_GLSL : ''}\n${mirror ? SPIEGEL_GLSL : ''}\n${head}`)
      .replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${HIMMEL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat far = length(vViewPosition);\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${stoff ? 'roughnessFactor = stoffRau(roughnessFactor);' : ''}\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${stoff ? 'if (stoffStark > 0.0) normal = stoffNormal(normal);' : ''}\n${bump}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

// Textur von der Seite, zu der die Fläche schaut. Setzt uv und Richtungen für stoff()
const seite = (name, top = name) => `{
  vec3 lie = abs(quer(vSpot));
  bool top_ = lie.y > 0.7;
  float wide_ = top_ ? ${meter(top)} : ${meter(name)};
  vec2 uv_ = (top_ ? vSpot.xz : lie.x > lie.z ? vSpot.zy : vSpot.xy) / wide_;
  if (!top_) { stoffU = lie.x > lie.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); stoffV = vec3(0.0, 1.0, 0.0); }
  stoff(uv_, dFdx(uv_), dFdy(uv_), top_ ? ${schicht(top)} : ${schicht(name)});
}`;

// Stein, Beton, Kupfer: Flecken und Regenspuren statt einer glatten Farbe
export function weathered(material, strength = 1, kind = material.metalness > 0.4 ? 'metall' : 'putz') {
  const power = strength.toFixed(2);
  return extend(material, `weathered${power}${kind}`, {
    stoff: true,
    color: `{
      float along = vSpot.x + vSpot.z;
      bool flat_ = abs(quer(vSpot).y) > 0.7;
      float stain = layers(flat_ ? vSpot.xz * 0.4 : vec2(along * 0.45, vSpot.y * 0.4)) - 0.5;
      float streak = flat_ ? -0.6 * joints(vSpot.xz / 1.6, 0.02) : noise(vec2(along * 1.9, vSpot.y * 0.09)) - 0.5;
      diffuseColor.rgb *= 1.0 + ${power} * (stain * 0.5 + streak * 0.35);
      ${seite(kind, kind === 'putz' ? 'platte' : kind)}
      stoffStark = 1.0 - smoothstep(90.0, 320.0, far);
      diffuseColor.rgb *= stoffFarbe();
    }`,
  });
}

// Spiegelnder Boden der Halle
export function floorMaterial(material) {
  return extend(material, 'hallenboden', {
    stoff: true, mirror: true,
    color: `${seite('metall')} stoffStark = 0.35 * (1.0 - smoothstep(10.0, 40.0, far));`,
    glow: `{
      vec3 look = normalize(vSpot - cameraPosition);
      float grime = layers(vSpot.xz * 0.6);
      vec4 m = mirrored(vSpot, (stoffN.xy - 0.5) * 0.006, 0.4 + grime * 2.2);
      totalEmissiveRadiance += m.rgb * m.w * (0.16 + 0.7 * pow(1.0 - abs(look.y), 4.0)) * (1.15 - grime * 0.6);
    }`,
  });
}

// ---------- Boden der Insel ----------

// map trägt Farben und Markierungen, kinds sagt, was wo liegt: rot Pflaster, grün Rasen, blau See, sonst Asphalt
export function groundMaterial(map, kinds, downtown) {
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const c = Math.cos(downtown.angle).toFixed(5);
  const s = Math.sin(downtown.angle).toFixed(5);
  return extend(material, 'ground', {
    stoff: true, mirror: true,
    uniforms: { kinds: { value: kinds } },
    head: 'uniform sampler2D kinds; float wet = 0.0, slick = 0.0, pool = 0.0, plate = 0.0;',
    color: `{
      vec2 p = vSpot.xz;
      vec3 kind = texture2D(kinds, vMapUv).rgb;
      float mid = 1.0 - smoothstep(120.0, 480.0, far);
      float paved = kind.r * (1.0 - kind.g);
      float tar = clamp(1.0 - max(kind.r, max(kind.g, kind.b)), 0.0, 1.0);
      float broad = layers(p * 0.055) - 0.5;
      float blot = layers(p * 0.5) - 0.5;
      // Markierungen: Aus dem groben Bild wird eine scharfe Kante, die Farbe liegt dick auf und ist stellenweise abgefahren
      float near_ = tar * (1.0 - smoothstep(35.0, 110.0, far));
      if (near_ > 0.0) {
        vec3 raw = diffuseColor.rgb;
        float gold = raw.r - raw.b * 1.6, bright = min(raw.b, raw.g);
        float crisp = 0.02 + fwidth(gold) * 0.5;
        float yellow = smoothstep(0.14 - crisp, 0.14 + crisp, gold);
        crisp = 0.02 + fwidth(bright) * 0.5;
        float white = smoothstep(0.16 - crisp, 0.16 + crisp, bright) * (1.0 - yellow);
        float worn = smoothstep(0.24, 0.46, layers(p * 2.3) * 0.7 + noise(p * 19.0) * 0.3);
        vec3 bare = min(raw, vec3(0.062, 0.062, 0.072));
        // Flicken: frischer Asphalt mit vergossener Naht, ein paar Millimeter höher als der Rest
        vec2 plot = p / vec2(13.0, 8.0), here = floor(plot);
        vec2 off = (fract(plot) - 0.5) * vec2(13.0, 8.0) - (vec2(hash21(here), hash21(here + 7.0)) - 0.5) * vec2(5.0, 3.0);
        vec2 size_ = vec2(1.0 + 2.4 * hash21(here + 3.0), 0.6 + 1.3 * hash21(here + 5.0));
        float rim = max(abs(off.x) - size_.x, abs(off.y) - size_.y) + (noise(p * 5.0) - 0.5) * 0.05;
        float has = step(hash21(here + 11.0), 0.34);
        bare *= 1.0 - has * (0.34 * (1.0 - smoothstep(-0.02, 0.02, rim)) + 0.5 * (1.0 - smoothstep(0.02, 0.07, abs(rim))));
        // Risse: schmale Linien, wo zwei Rauschfelder sich kreuzen
        float vein = abs(noise(p * 0.55 + 3.0 * noise(p * 0.21)) - 0.5) + abs(noise(p * 4.0) - 0.5) * 0.03;
        float split = (1.0 - smoothstep(0.004, 0.016, vein)) * smoothstep(0.5, 0.62, noise(p * 0.13 + 17.0));
        bare *= 1.0 - 0.75 * split;
        vec3 clean = mix(mix(bare, vec3(0.62, 0.6, 0.54), white * mix(0.25, 1.0, worn)), vec3(0.68, 0.4, 0.045), yellow * mix(0.25, 1.0, worn));
        diffuseColor.rgb = mix(raw, clean, near_);
      }
      // Asphalt: Körnung, Flicken, blasse Fahrbahn
      float road = 1.0 + broad * 0.55 + blot * 0.3 * mid;
      // Gehwegplatten, in der Altstadt mit gedreht
      vec2 q = p.x < -421.0 ? vec2(p.x * ${c} - p.y * ${s}, p.x * ${s} + p.y * ${c}) : p;
      vec2 slab = q / 1.5;
      float tile = 1.0 + (hash21(floor(slab)) - 0.5) * 0.24 * mid + blot * 0.32 + broad * 0.25;
      tile *= 1.0 - 0.42 * joints(slab, 0.018);
      // Rasen: Halme nah, Flecken fern, manche Stellen trocken
      float blade = 1.0 + blot * 0.75 + broad * 0.6;
      vec3 dry = mix(vec3(1.0), vec3(1.5, 1.18, 0.75), smoothstep(0.5, 0.85, noise(p * 0.09 + 4.0)));
      diffuseColor.rgb *= tar * road + paved * tile + kind.g * blade * mix(vec3(1.0), dry, kind.g) + kind.b * (0.85 + 0.3 * noise(p * vec2(0.8, 2.2)));
      wet = kind.b;
      // Blank gefahrener Asphalt und feuchte Stellen spiegeln den Himmel
      slick = tar * smoothstep(0.5, 0.72, layers(p * 0.09 + 31.0));
      // In den Senken der feuchten Stellen steht Wasser
      pool = tar * smoothstep(0.635, 0.66, layers(p * 0.09 + 31.0) + (noise(p * 0.9) - 0.5) * 0.05);
      plate = paved;
      diffuseColor.rgb *= (1.0 - 0.3 * slick) * (1.0 - 0.45 * pool);
      bool lawn_ = kind.g > 0.6, stone_ = kind.r > 0.6, path_ = !lawn_ && !stone_ && kind.r > 0.25 && kind.g > 0.25;
      float wide_ = lawn_ ? ${meter('rasen')} : stone_ ? ${meter('platte')} : path_ ? ${meter('kies')} : ${meter('asphalt')};
      stoff(q / wide_, dFdx(q) / wide_, dFdy(q) / wide_, lawn_ ? ${schicht('rasen')} : stone_ ? ${schicht('platte')} : path_ ? ${schicht('kies')} : ${schicht('asphalt')});
      stoffStark = (1.0 - smoothstep(120.0, 420.0, far)) * (1.0 - wet) * (1.0 - pool);
      diffuseColor.rgb *= stoffFarbe();
    }`,
    rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.15, wet) * (1.0 - 0.55 * slick), 0.06, pool);',
    glow: `{
      vec3 look = normalize(vSpot - cameraPosition);
      float n = noise(vSpot.xz * 1.7) - 0.5;
      float flat_ = pow(1.0 - abs(look.y), 3.0);
      if (wet > 0.01) {
        vec4 m = mirrored(vSpot, vec2(n * 0.02, n * 0.03), 0.6);
        vec3 up = normalize(vec3(n * 0.12, 1.0, n * 0.1));
        totalEmissiveRadiance += wet * mix(himmel(reflect(look, up), 0.05), m.rgb, m.w) * (0.12 + 0.75 * flat_);
      }
      float damp_ = max(slick * 0.3, plate * 0.05) * (1.0 - pool);
      if (max(pool, damp_) > 0.01) {
        vec4 m = mirrored(vSpot, vec2(n * 0.002) + (stoffN.xy - 0.5) * 0.03 * (1.0 - pool), mix(3.6, 0.0, pool));
        totalEmissiveRadiance += mix(himmel(reflect(look, vec3(0.0, 1.0, 0.0)), 0.1), m.rgb, m.w) * (pool * (0.1 + 0.85 * flat_) + damp_ * flat_);
      }
    }`,
  });
}

// ---------- Gelände: Kaimauern, Freiheitsinsel und die Ufer gegenüber ----------

export function terrainMaterial() {
  return extend(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), 'terrain', {
    stoff: true,
    color: `{
      vec2 p = vSpot.xz;
      float fine = 1.0 - smoothstep(30.0, 130.0, far);
      float blot = layers(p * 0.35) - 0.5;
      float broad = layers(p * 0.04) - 0.5;
      float shore = p.y - 350.0 - 18.0 * sin(p.x * 0.008);
      vec3 base = diffuseColor.rgb;
      if (shore > 2.0) {
        // Straßen zwischen den Häuserreihen, dazwischen Höfe und Gärten
        float across = abs(mod(shore + 8.0, 36.0) - 18.0);
        float along = abs(mod(p.x + 897.5, 34.0) - 17.0);
        float near = min(across, along);
        float soft = fwidth(near) + 0.05;
        vec2 yard = vec2(floor((p.x + 880.5) / 34.0), floor((shore - 10.0) / 36.0));
        vec3 court = mix(vec3(0.225, 0.205, 0.19), vec3(0.085, 0.125, 0.06), step(0.45, hash21(yard + 3.0)));
        vec3 walk = vec3(0.27, 0.255, 0.245) * (1.0 - 0.35 * joints(p / 1.5, 0.02));
        vec3 street = vec3(0.052, 0.052, 0.06) * (1.0 + (noise(p * 10.0) - 0.5) * 0.5 * fine);
        base = mix(walk, court, smoothstep(4.2, 4.2 + soft, near));
        base = mix(street, base, smoothstep(2.7, 2.7 + soft, near));
      } else if (vSpot.y < 4.6) {
        // Kaimauer: Steinlagen, zur Wasserlinie dunkel und grün
        vec2 block = vec2((p.x + p.y) / 2.4, vSpot.y / 0.8);
        base *= (0.85 + 0.3 * hash21(floor(block))) * (1.0 - 0.4 * joints(block, 0.03));
        base = mix(vec3(0.045, 0.06, 0.04), base, smoothstep(0.1, 1.5, vSpot.y + blot));
      } else {
        // Freiheitsinsel: Rasen mit Rundweg
        float ring = distance(p, vec2(-700.0, -330.0));
        if (ring < 45.0) {
          vec3 stone = vec3(0.42, 0.38, 0.32) * (1.0 - 0.3 * joints(p / 1.4, 0.025));
          float path = step(ring, 20.0) + step(28.5, ring);
          base = mix(vec3(0.09, 0.15, 0.065) * (1.0 + (noise(p * 9.0) - 0.5) * 0.7 * fine), stone, clamp(path, 0.0, 1.0));
        }
      }
      diffuseColor.rgb = base * (1.0 + blot * 0.45 + broad * 0.5);
      ${seite('quader', 'asphalt')}
      stoffStark = 1.0 - smoothstep(90.0, 320.0, far);
      diffuseColor.rgb *= stoffFarbe();
    }`,
  });
}

// ---------- Küste von Malibu ----------

// Rötlicher Fels mit senkrechten Rinnen, darauf Buschland; Sand am Wasser, Rasen rund um die Villa
export function coastMaterial() {
  return extend(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), 'coast', {
    stoff: true,
    color: `{
      vec2 p = vSpot.xz;
      float up = abs(quer(vSpot).y);
      float fine = 1.0 - smoothstep(30.0, 140.0, far);
      float broad = layers(p * 0.03);
      float blot = layers(p * 0.3);
      float side = p.x * 0.8 + p.y * 0.6;
      float crack = layers(vec2(side * 0.32, vSpot.y * 0.045 + broad * 2.0));
      float band = noise(vec2(vSpot.y * 0.55 + crack * 3.0, broad * 4.0));
      vec3 rock = mix(vec3(0.20, 0.095, 0.05), vec3(0.50, 0.29, 0.165), smoothstep(0.25, 0.72, crack)) * (0.8 + band * 0.45);
      rock *= 1.0 - 0.6 * smoothstep(0.66, 0.8, noise(vec2(side * 0.7, vSpot.y * 0.06)));
      rock = mix(rock * 0.4, rock, smoothstep(0.2, 3.5, vSpot.y + blot * 2.0));
      vec3 scrub = mix(vec3(0.075, 0.085, 0.032), vec3(0.23, 0.18, 0.085), smoothstep(0.35, 0.7, blot * 0.6 + broad * 0.45));
      scrub *= 1.0 + (noise(p * 6.0) - 0.5) * 0.7 * fine;
      vec3 sand = vec3(0.56, 0.44, 0.30) * (0.9 + 0.2 * noise(p * 1.7));
      sand = mix(sand * 0.5, sand, smoothstep(0.1, 1.1, vSpot.y));
      vec2 home = p - vec2(-360.0, -545.0);
      float lawn = (1.0 - smoothstep(60.0, 88.0, length(home * vec2(0.85, 1.0)) + blot * 14.0)) * smoothstep(43.0, 46.0, vSpot.y);
      vec3 grass = vec3(0.085, 0.15, 0.045) * (0.85 + blot * 0.35 + (noise(p * 9.0) - 0.5) * 0.7 * fine);
      vec3 soil = mix(scrub, grass, lawn);
      vec3 base = mix(rock, soil, smoothstep(0.56, 0.8, up + (blot - 0.5) * 0.3));
      base = mix(base, sand, smoothstep(0.8, 0.95, up) * (1.0 - smoothstep(2.6, 4.2, vSpot.y + blot)));
      diffuseColor.rgb = base * (0.85 + broad * 0.3);
      ${seite('fels', 'rasen')}
      stoffStark = 1.0 - smoothstep(140.0, 480.0, far);
      diffuseColor.rgb *= stoffFarbe();
    }`,
  });
}

// Straßenband: uv.x quer von -1 bis 1, uv.y in Metern. wide = Küstenstraße mit Mittelstreifen, sonst helle Zufahrt
export function roadMaterial(wide) {
  return extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), `road${wide}`, {
    stoff: true,
    vertexHead: 'varying vec2 vWay;', vertex: 'vWay = uv;', head: 'varying vec2 vWay;',
    color: `{
      float worn = 0.8 + layers(vSpot.xz * 0.4) * 0.4;
      float soft = fwidth(vWay.x) + 0.002;
      float edge = abs(vWay.x);
      ${wide ? `vec3 base = vec3(0.075, 0.073, 0.078) * worn;
      base = mix(base, vec3(0.62, 0.42, 0.06), 1.0 - smoothstep(0.012, 0.012 + soft, abs(edge - 0.03)));
      base = mix(base, vec3(0.62), (1.0 - smoothstep(0.014, 0.014 + soft, abs(edge - 0.86))));` : `vec3 base = vec3(0.46, 0.44, 0.41) * worn * (1.0 - 0.35 * joints(vec2(0.25, vWay.y / 4.0), 0.008));
      base = mix(base, vec3(0.66, 0.64, 0.6), smoothstep(0.88, 0.88 + soft, edge));`}
      diffuseColor.rgb = base;
      ${seite('asphalt')}
      stoffStark = 1.0 - smoothstep(60.0, 240.0, far);
      diffuseColor.rgb *= stoffFarbe();
    }`,
  });
}

// Schaum, der auf den Strand läuft und zurückgeht
export function surfMaterial() {
  const time = { value: 0 };
  const material = extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'surf', {
    uniforms: { time }, vertexHead: 'varying vec2 vWay;', vertex: 'vWay = uv;', head: 'uniform float time; varying vec2 vWay;',
    color: `{
      float across = vWay.x + (layers(vSpot.xz * 0.12) - 0.5) * 1.1;
      float roll = fract(across * 0.75 - time * 0.07 + noise(vec2(vWay.y * 0.03, 2.0)));
      float foam = smoothstep(0.45, 0.95, roll) * (1.0 - smoothstep(0.95, 1.0, roll)) * smoothstep(0.3, 0.62, layers(vSpot.xz * 0.9 + time * 0.12));
      diffuseColor.a = foam * (1.0 - smoothstep(0.55, 1.0, abs(vWay.x))) * 0.85;
    }`,
  });
  return { material, time };
}

// ---------- Wasser ----------

export function waterMaterial() {
  const time = { value: 0 };
  const material = extend(new THREE.MeshStandardMaterial({ color: 0x24465a, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.95 }), 'water', {
    uniforms: { time }, mirror: true,
    head: `uniform float time;
      float swell(vec2 p) {
        return noise(p * 0.11 + vec2(time * 0.16, time * 0.05)) * 1.5 + noise(p * 0.34 - vec2(time * 0.22, -time * 0.18)) * 0.55 + noise(p * 1.1 + vec2(-time * 0.5, time * 0.4)) * 0.16;
      }
      vec3 ripple(vec2 p, float far) {
        float calm = 1.0 / (1.0 + far * 0.012);
        float e = 0.35 + far * 0.004;
        float h = swell(p);
        return normalize(vec3((h - swell(p + vec2(e, 0.0))) / e * calm, 1.0, (h - swell(p + vec2(0.0, e))) / e * calm));
      }
      vec3 wave = vec3(0.0, 1.0, 0.0);`,
    color: `wave = ripple(vSpot.xz, far);
      diffuseColor.rgb *= 0.75 + 0.5 * layers(vSpot.xz * 0.018);`,
    bump: 'normal = normalize((viewMatrix * vec4(wave, 0.0)).xyz);',
    glow: `{
      vec3 look = normalize(vSpot - cameraPosition);
      float shine = 0.06 + 0.8 * pow(1.0 - max(0.0, dot(-look, wave)), 4.0);
      vec3 way = reflect(look, wave);
      way.y = abs(way.y);
      // Der Spiegel wackelt mit den Wellen, in der Ferne verwischt er
      vec4 m = mirrored(vSpot, vec2(wave.x, wave.z) * vec2(0.09, 0.16), 0.5 + smoothstep(20.0, 400.0, far) * 2.0);
      vec3 seen = mix(himmel(way, 0.06), m.rgb, m.w * 0.92);
      totalEmissiveRadiance += seen * shine + vec3(1.0, 0.72, 0.45) * pow(max(dot(way, ${SUN}), 0.0), 160.0) * 1.4;
    }`,
  });
  return { material, time };
}

// ---------- Häuser ----------

// Bauarten: 0 Ziegel, 1 Naturstein, 2 Glas, 3 Holzhaus, 4 Dachaufbau. Je Haus im Attribut "build": [Bauart, steht auf der Straße]
export function facadeMaterial() {
  return extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }), 'facade', {
    vertexHead: `attribute vec3 build; varying vec3 vWall; varying vec3 vOut;
      flat varying vec3 vSize; flat varying vec3 vSide; flat varying float vHouse; flat varying vec2 vBuild; flat varying vec3 vAlong;`,
    stoff: true,
    vertex: `vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vWall = (position + vec3(0.5)) * vSize;
      vSide = normal;
      vOut = normalize(mat3(instanceMatrix) * (normal / (vSize * vSize)));
      vHouse = build.z;
      vAlong = normalize(abs(normal.x) > 0.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);
      vBuild = build.xy;`,
    head: `varying vec3 vWall; varying vec3 vOut;
      flat varying vec3 vSize; flat varying vec3 vSide; flat varying float vHouse; flat varying vec2 vBuild; flat varying vec3 vAlong;
      float glassy = 0.0; float lit = 0.0; vec3 lamp = vec3(1.0, 0.66, 0.34);
      float box(vec2 q, vec2 half_, vec2 soft) { vec2 d = 1.0 - smoothstep(half_ - soft * 0.5, half_ + soft * 0.5, abs(q)); return d.x * d.y; }`,
    color: `{
      vec3 wall = diffuseColor.rgb;
      float seed = vHouse * 91.0;
      if (vSide.y > 0.5) {
        // Flachdach: Teer und Kies, Bahnen, heller Rand
        vec2 q = vWall.xz;
        vec2 edge = min(q, vSize.xz - q);
        float rim = min(edge.x, edge.y);
        float soft = fwidth(rim) + 0.02;
        vec3 deck = mix(vec3(0.085, 0.082, 0.09), vec3(0.24, 0.225, 0.21), step(0.5, fract(vHouse * 7.3)));
        deck *= 1.0 + (layers(q * 0.4 + seed) - 0.5) * 0.9 + (noise(q * 9.0) - 0.5) * 0.5 * (1.0 - smoothstep(25.0, 100.0, far));
        deck *= 1.0 - 0.3 * joints(vec2(q.x / 3.0, 0.5), 0.02);
        deck *= 0.7 + 0.3 * smoothstep(0.4, 2.2, rim);
        stoff(vSpot.xz / ${meter('kies')}, dFdx(vSpot.xz) / ${meter('kies')}, dFdy(vSpot.xz) / ${meter('kies')}, ${schicht('kies')});
        stoffStark = 1.0 - smoothstep(70.0, 260.0, far);
        diffuseColor.rgb = mix(wall * 0.85 + 0.03, deck * stoffFarbe(), smoothstep(0.4, 0.4 + soft, rim));
      } else if (vSide.y > -0.5) {
        float u = abs(vSide.x) > 0.5 ? vWall.z : vWall.x;
        float wide = abs(vSide.x) > 0.5 ? vSize.z : vSize.x;
        float v = vWall.y;
        float kind = vBuild.x;
        bool curtain = kind > 1.5 && kind < 2.5;
        bool wood = kind > 2.5 && kind < 3.5;
        // Ganze Fenster: das Raster passt sich der Hausbreite an
        float cols = max(1.0, floor(wide / (curtain ? 1.9 : wood ? 2.9 : 2.5 + fract(vHouse * 5.1) * 0.7) + 0.5));
        float rows = max(1.0, floor(vSize.y / (wood ? 2.5 : 3.5) + 0.5));
        vec2 grid = vec2(u / wide * cols, v / vSize.y * rows);
        vec2 room = vec2(wide / cols, vSize.y / rows);
        vec2 cell = floor(grid);
        vec2 q = (fract(grid) - 0.5) * room;
        vec2 soft = fwidth(vec2(u, v)) + 0.001;
        float near = 1.0 - smoothstep(0.35, 1.1, max(soft.x, soft.y)); // fern zu einer Fläche verschmelzen, sonst flimmert es
        float dice = hash21(cell + seed + vSide.xz * 17.0);
        float dice2 = hash21(cell * 1.7 + seed + 40.0 + vSide.xz * 11.0);
        // Mauerwerk
        float grime = 1.0 + (layers(vec2(u * 0.35 + seed, v * 0.12)) - 0.5) * 0.5 + (noise(vec2(u * 1.6 + seed, v * 0.05)) - 0.5) * 0.28;
        float cloth = kind < 0.5 ? ${schicht('ziegel')} : kind < 1.5 ? ${schicht('quader')} : curtain ? ${schicht('metall')} : wood ? ${schicht('holz')} : ${schicht('putz')};
        float wide_ = kind < 0.5 ? ${meter('ziegel')} : kind < 1.5 ? ${meter('quader')} : curtain ? ${meter('metall')} : wood ? ${meter('holz')} : ${meter('putz')};
        vec2 uv_ = vec2(u, v) / wide_;
        stoff(uv_, dFdx(uv_), dFdy(uv_), cloth);
        stoffU = vAlong; stoffV = vec3(0.0, 1.0, 0.0);
        stoffStark = 1.0 - smoothstep(80.0, 280.0, far);
        grime *= mix(1.0, 0.95, stoffStark);
        if (vBuild.y > 0.5) grime *= 0.74 + 0.26 * smoothstep(0.0, 7.0, v);
        wall *= grime * stoffFarbe();

        bool shop = vBuild.y > 0.5 && !wood && kind < 3.5 && cell.y < 0.5;
        vec2 half_ = curtain ? room * 0.5 - vec2(0.06, 0.0) : wood ? vec2(0.55, 0.62) : vec2(0.5 + 0.3 * fract(vHouse * 3.7), 0.78 + 0.24 * fract(vHouse * 9.1));
        half_ = min(half_, room * 0.5 - 0.12);
        vec2 at = q;
        if (curtain) { half_.y = room.y * 0.5 - 0.42; at.y -= 0.36; }
        if (shop) { half_ = vec2(room.x * 0.5 - 0.16, 1.15); at.y = q.y + room.y * 0.5 - 1.55; }
        if (kind > 3.5) half_ = vec2(0.0);
        float pane = kind > 3.5 ? 0.0 : box(at, half_, soft);
        float frame = kind > 3.5 ? 0.0 : box(at, half_ + 0.11, soft) - pane;
        float cover = kind > 3.5 ? 0.0 : clamp(4.0 * half_.x * half_.y / (room.x * room.y), 0.0, 1.0);

        vec3 trim = curtain ? vec3(0.16, 0.18, 0.21) : wood ? vec3(0.62, 0.6, 0.56) : wall * 1.45 + 0.03;
        vec3 face = curtain ? mix(wall * 0.95, vec3(0.05, 0.065, 0.085), 0.2) : wall;
        // Fensterbank mit Schatten darunter, Sturz darüber
        if (!curtain && !shop && kind < 3.5) {
          face = mix(face, trim, box(at + vec2(0.0, half_.y + 0.2), vec2(half_.x + 0.22, 0.09), soft) * near);
          face *= 1.0 - 0.45 * box(at + vec2(0.0, half_.y + 0.4), vec2(half_.x + 0.18, 0.1), soft) * near;
          face = mix(face, wall * 1.2, box(at - vec2(0.0, half_.y + 0.24), vec2(half_.x + 0.16, 0.13), soft) * near);
          if (wood) face = mix(face, vec3(0.07, 0.11, 0.1) + 0.1 * vHouse, box(vec2(abs(at.x) - half_.x - 0.36, at.y), vec2(0.2, half_.y), soft) * near);
        }
        // Echte Tiefe: Der Blick läuft durch die Öffnung bis zur zurückgesetzten Scheibe. Trifft er vorher die Laibung, sieht man deren Stein
        vec3 look = normalize(vSpot - cameraPosition);
        vec3 ray = vec3(dot(look, vAlong), look.y, max(-dot(look, normalize(vOut)), 0.04));
        float deep = curtain ? 0.16 : shop ? 0.45 : wood ? 0.17 : 0.34;
        vec2 slide = ray.xy / ray.z;
        vec2 gap = abs(sign(slide) * half_ - at) / (abs(slide) + 0.0001);
        float hit = min(gap.x, gap.y);              // Strecke nach innen, bis eine Laibung im Weg ist
        float side_ = near * step(hit, deep) * pane;
        vec2 behind = mix(at, clamp(at + slide * deep, -half_, half_), near);
        float jamb = hit / deep;
        vec3 reveal = trim * (gap.y < gap.x ? (slide.y > 0.0 ? 0.32 : 1.05) : 0.62) * (1.0 - 0.35 * jamb);
        // Die Sonne reicht nur ein Stück in die Öffnung
        vec3 sun_ = ${SUN};
        vec3 fall_ = vec3(dot(sun_, vAlong), sun_.y, dot(sun_, normalize(vOut)));
        vec2 from = behind + fall_.xy / max(fall_.z, 0.08) * deep;
        float sunny = fall_.z > 0.02 ? 1.0 - smoothstep(-0.05, 0.05, max(abs(from.x) - half_.x, abs(from.y) - half_.y)) : 0.0;
        // Zimmer hinter der Scheibe: Seiten, Boden, Decke und Rückwand
        vec2 space = room * 0.5 - vec2(0.12, 0.2);
        vec2 way2 = (sign(slide) * space - behind) / (slide + sign(slide) * 0.0001);
        float back = shop ? 6.0 : 3.2 + 2.0 * dice;
        float stop = min(back, min(way2.x, way2.y));
        vec3 in_ = vec3(behind + slide * stop, stop / back);
        vec3 paper = mix(vec3(0.62, 0.52, 0.4), 0.45 + 0.25 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + dice2)), 0.35);
        vec3 wall_ = stop < back ? (way2.y < way2.x ? (slide.y > 0.0 ? vec3(0.8, 0.76, 0.7) : vec3(0.26, 0.17, 0.11)) : paper * 0.8) : paper;
        if (stop >= back) { // Schränke, Bilder und Türen an der Rückwand
          vec2 tile_ = vec2(in_.x / 0.9 + dice * 9.0, 0.0);
          float thing = hash21(floor(tile_) + seed);
          float high = -space.y + 0.6 + thing * 1.7;
          wall_ = mix(wall_, vec3(0.2, 0.13, 0.08) + 0.12 * thing, step(in_.y, high) * step(0.35, thing) * step(0.08, fract(tile_.x)));
        }
        vec3 inside = wall_ * mix(0.13, 0.05, in_.z) * (0.6 + 0.4 * dice2);
        if (curtain) inside = mix(inside, wall * (0.25 + 0.3 * dice2), 0.45);
        float blind = step(dice2, 0.42) * step(half_.y * (0.9 - 3.2 * dice2), behind.y) * (curtain || shop ? 0.0 : 1.0);
        vec3 slats = vec3(0.34, 0.31, 0.27) * (0.8 + 0.2 * step(0.35, fract(behind.y / 0.09)) * near);
        inside = mix(inside, slats * (0.55 + 0.45 * sunny), blind);
        float bar = shop ? 1.0 - smoothstep(0.03, 0.03 + soft.x, abs(abs(behind.x) - half_.x * 0.45)) : curtain ? 0.0
          : max(1.0 - smoothstep(0.03, 0.03 + soft.x, abs(behind.x)), 1.0 - smoothstep(0.035, 0.035 + soft.y, abs(behind.y - 0.05)));
        bar = max(bar, curtain ? 0.0 : smoothstep(0.075, 0.055, min(half_.x - abs(behind.x), half_.y - abs(behind.y)))); // Rahmen an der Scheibe
        inside = mix(inside, trim * (0.45 + 0.55 * sunny), bar * near);
        inside = mix(inside, reveal, side_);
        vec3 close = mix(mix(face, trim, clamp(frame, 0.0, 1.0)), inside, pane);
        vec3 mean = mix(face, curtain ? wall * 0.45 : vec3(0.045, 0.055, 0.08), cover);
        vec3 paint = mix(mean, close, near);
        if (shop) {
          // Unter der Markise liegt das Schaufenster im Schatten, siehe fassaden.js
          paint *= 1.0 - 0.45 * smoothstep(1.7, 2.75, v) * near;
        }
        // Dachkante: Gesims mit Schattenfuge, am Glashaus eine Stahlblende
        float under = vSize.y - v;
        if (kind < 3.5 && !wood) {
          float crown = 1.0 - smoothstep(curtain ? 0.45 : 0.75, (curtain ? 0.45 : 0.75) + soft.y, under);
          float teeth = curtain ? 1.0 : 1.0 - 0.35 * near * step(0.5, fract(u / 0.6)) * step(0.38, under);
          paint = mix(paint, trim * 0.9 * teeth, crown);
          pane *= 1.0 - crown;
          cover *= 1.0 - crown;
          paint *= 1.0 - 0.4 * smoothstep(1.25, 0.8, under) * step(0.75, under) * near;
        }
        diffuseColor.rgb = paint;
        glassy = mix(cover, pane * (1.0 - bar * near) * (1.0 - side_), near) * (curtain ? 1.0 : 0.65);
        stoffStark *= 1.0 - max(pane, frame) * near;
        if (near < 1.0) stoffStark *= 1.0 - cover * (1.0 - near);
        float chance = shop ? 0.3 : curtain ? 0.87 : 0.72;
        lit = mix(cover * (1.0 - chance) * 0.8, pane * (1.0 - bar * 0.9) * (1.0 - side_) * step(chance, dice) * mix(clamp(dot(wall_, vec3(1.0)) * (0.95 - 0.35 * in_.z), 0.12, 1.3), 0.62, blind), near);
        lamp = mix(vec3(1.0, 0.58, 0.26), vec3(1.0, 0.82, 0.6), dice2);
        lamp *= mix(vec3(1.0), 0.6 + wall_ * 0.8, near * (1.0 - blind));
        if (dice2 > 0.93) lamp = vec3(0.55, 0.75, 1.0);
      }
    }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.14, glassy);',
    glow: `totalEmissiveRadiance += lit * lamp * 1.15;
      if (glassy > 0.01) {
        vec3 look = normalize(vSpot - cameraPosition);
        vec3 out_ = normalize(vOut);
        vec3 way = reflect(look, out_);
        float veil = pow(1.0 - abs(dot(look, out_)), 3.0);
        // Jede Scheibe steht minimal schief, dadurch bricht das Spiegelbild
        way.y += (hash21(floor(vSpot.xy * 0.5) + floor(vSpot.z * 0.5)) - 0.5) * 0.07;
        float shine = 0.16 + 0.84 * veil;
        totalEmissiveRadiance += glassy * (himmel(way, 0.03) * shine * 0.75 + vec3(1.0, 0.7, 0.42) * pow(max(dot(way, ${SUN}), 0.0), 90.0) * 1.2);
      }`,
  });
}

// Fensterraster für Wahrzeichen, die keine Quader sind; glass: durchgehende Glashaut
export function windowed(material, glass = false) {
  return extend(material, `windowed${glass}`, {
    stoff: true,
    head: 'float glassy = 0.0; float lit = 0.0; vec3 face = vec3(0.0, 1.0, 0.0);',
    color: `{
      face = quer(vSpot);
      if (abs(face.y) < 0.6) {
        vec2 side = normalize(vec2(-face.z, face.x));
        vec2 room = vec2(${glass ? '1.6, 3.6' : '2.3, 3.4'});
        vec2 grid = vec2(dot(vSpot.xz, side), vSpot.y - 5.0) / room;
        vec2 soft = fwidth(grid) + 0.001;
        float near = 1.0 - smoothstep(0.25, 0.7, max(soft.x, soft.y));
        vec2 half_ = vec2(${glass ? '0.47, 0.4' : '0.27, 0.3'});
        vec2 d = 1.0 - smoothstep(half_ - soft * 0.5, half_ + soft * 0.5, abs(fract(grid) - 0.5));
        float pane = mix(half_.x * half_.y * 4.0, d.x * d.y, near);
        float dice = hash21(floor(grid));
        diffuseColor.rgb *= 1.0 + (layers(vec2(grid.x * 0.4, grid.y * 0.15)) - 0.5) * 0.6;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.035, 0.055), pane * 0.92);
        glassy = pane;
        lit = pane * mix(0.12, step(${glass ? '0.86' : '0.74'}, dice), near);
      }
      ${seite(glass ? 'metall' : 'quader', 'kies')}
      stoffStark = (1.0 - smoothstep(90.0, 320.0, far)) * (1.0 - glassy);
      diffuseColor.rgb *= stoffFarbe();
    }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.14, glassy);',
    glow: `if (glassy > 0.01) {
      vec3 look = normalize(vSpot - cameraPosition);
      vec3 way = reflect(look, face);
      totalEmissiveRadiance += glassy * himmel(way, 0.04) * (0.2 + 0.8 * pow(1.0 - abs(dot(look, face)), 3.0)) * 0.8 + lit * vec3(1.0, 0.66, 0.34) * 1.15;
    }`,
  });
}

// Dachziegel in versetzten Reihen
export function tileMaterial() {
  return extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 'tiles', {
    stoff: true,
    color: `{
      vec2 row = vec2(vSpot.x / 0.45, vSpot.y / 0.24);
      row.x += 0.5 * mod(floor(row.y), 2.0);
      float close = 1.0 - smoothstep(35.0, 140.0, far);
      diffuseColor.rgb *= mix(1.0, (0.78 + 0.4 * hash21(floor(row))) * (0.75 + 0.35 * fract(row.y)) * (1.0 - 0.35 * joints(row, 0.05)), close);
      diffuseColor.rgb *= 1.0 + (layers(vSpot.xz * 0.4) - 0.5) * 0.5;
      ${seite('putz')}
      stoffStark = close;
      stoffN.xy += vec2(0.0, 0.35) * (smoothstep(0.0, 0.2, fract(row.y)) - 0.5) * close; // jede Reihe liegt schräg auf der nächsten
      diffuseColor.rgb *= stoffFarbe();
    }`,
  });
}

// Laub: helle und dunkle Büschel, unten im Schatten
export function leafMaterial() {
  return extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, userData: { smooth: true } }), 'leaves', {
    head: 'float thin = 0.5;', light: DURCH,
    color: `{
      float close = 1.0 - smoothstep(25.0, 110.0, far);
      float tuft = noise3(vSpot * 2.1);
      float leaf = close > 0.0 ? noise3(vSpot * 8.0) * 0.55 + noise3(vSpot * 15.0 + 9.0) * 0.45 : 0.5;
      // Ausgefranster Rand: zwischen den Blättern sieht man hindurch
      float edge = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      if (leaf > 0.42 + edge * 1.3 + (1.0 - close)) discard;
      thin = 0.35 + (1.0 - edge) * 0.5 + (0.5 - leaf) * 0.6 * close; // am Rand der Krone liegen weniger Blätter übereinander
      diffuseColor.rgb *= 0.4 + tuft * 0.75 + smoothstep(0.3, 0.7, leaf) * 0.75 * close + 0.35 * (1.0 - close);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.12, 0.6), smoothstep(0.55, 0.9, noise3(vSpot * 0.7 + 5.0)) * 0.6) * vec3(0.8, 0.88, 0.55);
    }`,
  });
}

// Palmwedel und andere dünne Blätter, durch die Licht scheint
export const shining = material => extend(material, 'shining', { head: 'float thin = 0.9;', light: DURCH });
