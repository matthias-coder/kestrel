// grafik.js – Bildausgabe: Nebel, PBR-Texturen und Relief auf allen Flächen, Schatten in zwei Reichweiten, ebene Spiegelung,
// danach Umgebungsschatten, Lichtstrahlen, Bewegungsunschärfe, Bloom und Farbstimmung. Die Szene entsteht zuerst in einem HDR-Bild
import * as THREE from 'three';
import { Spiegelung } from './spiegelung.js';
import { STOFF_GLSL, meter, schicht, stoffWerte } from './stoffe.js';

const SUN = 'vec3(0.7287, 0.6832, 0.0455)'; // Richtung zur Sonne, wie sunOffset in world.js

export const LEVELS = {
  // corners: Proben der Umgebungsschatten, rays: der Lichtstrahlen, blur: der Bewegungsunschärfe; mirror: [Anteil der Bildgröße, jedes wievielte Bild], fein: Reichweite der PBR-Texturen in Metern, teile: Anteil der Reichweite für Bauteile an Häusern, takt: naher Schatten in jedem wievielten Bild
  hoch: { name: 'Hoch', ratio: 2, samples: 4, corners: 16, shadow: 4096, rays: 24, blur: 9, mirror: [0.5, 1], fein: 420, teile: 1, takt: 1 },
  mittel: { name: 'Mittel', ratio: 1.25, samples: 4, corners: 9, shadow: 2048, rays: 14, blur: 6, mirror: [0.4, 2], fein: 260, teile: 0.7, takt: 2 },
  einfach: { name: 'Einfach', ratio: 1, samples: 2, corners: 0, shadow: 2048, rays: 0, blur: 0, mirror: [0, 1], fein: 45, teile: 0.35, takt: 2 },
};
// Sprossen der Automatik: [Stufe, Anteil der Auflösung]. Sie beginnt in der Mitte und klettert, solange alles flüssig ist
const RUNGS = [['hoch', 1], ['mittel', 1], ['mittel', 0.85], ['einfach', 1], ['einfach', 0.8], ['einfach', 0.65]];
const SLOW = 1 / 45; // dauert ein Bild im Schnitt länger, geht es eine Sprosse hinunter
const SMOOTH = 1 / 57;

// Mittlere Bilddauer; Ladepausen zählen nicht. null: zu wenige Bilder
export function usual(times) {
  const kept = times.filter(t => t < 0.25);
  return kept.length < 60 ? null : kept.reduce((sum, t) => sum + t, 0) / kept.length;
}

// ---------- Bausteine, die jedes Material benutzt ----------

function swap(library, name, from, to) {
  if (!library[name].includes(from)) throw new Error(`Shader-Baustein ${name} sieht anders aus als erwartet`);
  library[name] = library[name].replace(from, to);
}

const { ShaderChunk, ShaderLib } = THREE;

// Nebel: Fernsicht wie gehabt, dazu Dunst, der in den Straßen und über dem Wasser liegt und nach oben dünner wird
ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWay;\n#endif';
ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogWay = mvPosition.xyz * mat3(viewMatrix);\n#endif';
ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 vFogWay;
  vec3 misty(vec3 color) {
    float far_ = length(vFogWay);
    vec3 way = vFogWay / max(far_, 0.001);
    float distant = pow(smoothstep(fogNear, fogFar, far_), 1.75); // gemischt wird vor der Gammakurve, da deckt heller Nebel stärker
    float day = smoothstep(500.0, 1000.0, fogFar); // in der Halle und in der Ewigen Nacht nur die Fernsicht
    float from = max(cameraPosition.y, 0.0), to = max(from + vFogWay.y, 0.0);
    float drop = (from - to) / 26.0;
    float dense = abs(drop) < 0.01 ? exp(-to / 26.0) : (exp(-to / 26.0) - exp(-from / 26.0)) / drop;
    vec2 spot = cameraPosition.xz + vFogWay.xz;
    float drift = 1.0 + 0.3 * sin(spot.x * 0.021 + 2.0 * sin(spot.y * 0.013)) * sin(spot.y * 0.027 + 1.3);
    float haze = (1.0 - exp(-0.0015 * far_ * dense * drift)) * 0.72 * day;
    vec3 air = fogColor * mix(vec3(0.56, 0.62, 0.8), vec3(1.0), distant);
    air += vec3(0.9, 0.46, 0.2) * pow(max(dot(way, ${SUN}), 0.0), 7.0) * 0.28 * day * (1.0 - distant); // zur Sonne hin leuchtet der Dunst
    return mix(color, air, 1.0 - (1.0 - distant) * (1.0 - haze));
  }
#endif`;
ShaderChunk.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = misty(gl_FragColor.rgb);\n#endif';

// PBR und Relief: jede feste Fläche bekommt aus stoffe.js Farbe, Rauheit und Neigung, außer sie wählt ihren Stoff selbst.
// Dunkle Stellen der Zeichnung (Fugen, Fensterlaibung) liegen etwas tiefer, das Licht streift darüber
ShaderChunk.bumpmap_pars_fragment += `
#ifdef KORN
  float kornHeight = 0.0, kornNear = 0.0;
  #ifndef STOFF
    ${STOFF_GLSL}
  #endif
  vec3 kornTilt(vec3 spot, vec3 n, float height, float face) {
    vec3 sx = dFdx(spot), sy = dFdy(spot);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1) * face;
    vec2 slope = vec2(dFdx(height), dFdy(height));
    slope = clamp(slope, -0.6 * vec2(length(sx), length(sy)), 0.6 * vec2(length(sx), length(sy)));
    vec3 bent = abs(det) * n - sign(det) * (slope.x * r1 + slope.y * r2);
    float size = length(bent);
    return size > 1e-20 ? bent / size : n; // von der Kante gesehen gibt es keine Neigung
  }
#endif`;
ShaderChunk.roughnessmap_fragment += `
#ifdef KORN
  {
    float away = length(vViewPosition);
    kornNear = 1.0 - smoothstep(22.0, 85.0, away);
    float metal = metalness;
    if (kornNear > 0.0) kornHeight = min(dot(diffuseColor.rgb, vec3(0.33)), 0.6) * 0.07 * (1.0 - metal);
    #ifndef STOFF
      vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 lie = cross(dFdx(at), dFdy(at));
      lie = abs(lie) / max(length(lie), 1e-20);
      bool top_ = lie.y > 0.7;
      float wide_ = metal > 0.4 ? ${meter('metall')} : top_ ? ${meter('platte')} : ${meter('putz')};
      vec2 uv_ = (top_ ? at.xz : lie.x > lie.z ? at.zy : at.xy) / wide_;
      if (!top_) { stoffU = lie.x > lie.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); stoffV = vec3(0.0, 1.0, 0.0); }
      stoff(uv_, dFdx(uv_), dFdy(uv_), metal > 0.4 ? ${schicht('metall')} : top_ ? ${schicht('platte')} : ${schicht('putz')});
      stoffStark = 0.8 * (1.0 - smoothstep(60.0, 240.0, away));
      diffuseColor.rgb *= stoffFarbe();
      roughnessFactor = stoffRau(roughnessFactor);
    #endif
  }
#endif`;
// Letztes Netz: Ein einziger ungültiger Bildpunkt würde in Bloom und Spiegel zu einem ganzen Fleck
ShaderChunk.opaque_fragment += '\nif (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(min(diffuseColor.rgb, vec3(1.0)) * 0.3, 1.0);';
ShaderChunk.normal_fragment_maps += `
#ifdef KORN
  #ifndef STOFF
    if (stoffStark > 0.0) normal = stoffNormal(normal);
  #endif
  if (kornNear > 0.0) normal = normalize(mix(normal, kornTilt(-vViewPosition, normal, kornHeight, faceDirection), kornNear));
#endif`;

// Schatten: scharf rund um die Figur, außerhalb übernimmt eine große Karte. Das zweite Licht leuchtet selbst nicht
ShaderChunk.shadowmap_pars_fragment += `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2
  float sunShade() {
    vec2 off = abs(vDirectionalShadowCoord[0].xy - 0.5) * 2.0;
    float outside = smoothstep(0.8, 0.98, max(off.x, off.y));
    float close = 1.0, wide = 1.0;
    if (outside < 1.0) close = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    if (outside > 0.0) wide = getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, directionalLightShadows[1].shadowIntensity, directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius, vDirectionalShadowCoord[1]);
    return mix(close, wide, outside);
  }
#endif`;
{
  const chunk = ShaderChunk.lights_fragment_begin;
  const start = chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
  const end = chunk.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (start < 0 || end < start) throw new Error('Shader-Baustein lights_fragment_begin sieht anders aus als erwartet');
  ShaderChunk.lights_fragment_begin = `${chunk.slice(0, start)}
#if defined(RE_Direct) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2
  getDirectionalLightInfo(directionalLights[0], directLight);
  if (receiveShadow && dot(geometryNormal, directLight.direction) > 0.0) directLight.color *= sunShade();
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#else
${chunk.slice(start, end)}
#endif
${chunk.slice(end)}`;
}

// Leuchtende Teile (Reaktor, Lampen, Augen, Strahlen) sind heller als Weiß und strahlen dadurch ab
for (const lib of [ShaderLib.basic]) swap(lib, 'fragmentShader', '#include <opaque_fragment>', `
  #if defined(OPAQUE) && !defined(USE_MAP)
    outgoingLight *= 1.0 + 1.5 * smoothstep(0.25, 0.9, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
  #endif
  #include <opaque_fragment>`);

// Feste Flächen, die an ihrem Platz bleiben, bekommen das Korn. Es hängt an der Welt, auf Fahrzeugen würde es wandern
export function roughen(roots, skip = new Set()) {
  const visit = object => {
    if (skip.has(object)) return;
    for (const material of [object.material].flat()) {
      if (!material?.isMeshStandardMaterial || material.transparent || material.userData.smooth || 'KORN' in material.defines) continue;
      material.defines.KORN = '';
      if ('STOFF' in material.defines) continue;
      const key = material.customProgramCacheKey();
      const before = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) { before.call(this, shader, renderer); Object.assign(shader.uniforms, stoffWerte); };
      material.customProgramCacheKey = () => `korn${key}`;
      material.needsUpdate = true;
    }
    object.children.forEach(visit);
  };
  roots.forEach(visit);
}

// ---------- Nachbearbeitung ----------

const SCREEN = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const slot = (value = null) => ({ value });
const BLOOMS = 6;
const LAMPS = 3;
const CUT = 14; // springt die Kamera so weit, ist es ein Schnitt und keine Bewegung

export class Grafik {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera });
    this.level = 'mittel';
    this.share = 1; // Anteil der Auflösung, nur die Automatik senkt ihn
    this.start = 1; // erste Sprosse der Automatik, main.js merkt sich die letzte
    this.rung = this.start;
    this.top = 0; // höher ging es schon einmal nicht flüssig
    this.auto = true;
    this.times = [];
    this.warm = 0;
    this.time = 0;
    this.calls = 0;
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.size = new THREE.Vector2(1, 1);

    this.stage = new THREE.Scene();
    this.lens = new THREE.Camera();
    this.sheet = new THREE.Mesh(new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)));
    this.sheet.frustumCulled = false;
    this.stage.add(this.sheet);

    // Umgebungsschatten: in Ecken und unter Vorsprüngen kommt weniger Himmelslicht an
    this.corner = pass({ depth: slot(), inverse: slot(new THREE.Matrix4()), forward: slot(new THREE.Matrix4()), texel: slot(new THREE.Vector2()) }, `
      uniform sampler2D depth; uniform mat4 inverse, forward; uniform vec2 texel; varying vec2 vUv;
      vec3 spot(vec2 uv) { vec4 p = inverse * vec4(vec3(uv, texture2D(depth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        float d = texture2D(depth, vUv).r;
        vec3 p = spot(vUv);
        float far_ = -p.z;
        if (d >= 0.99999 || far_ > 320.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
        // Normale aus den näheren Nachbarn, damit Kanten sauber bleiben
        vec3 r = spot(vUv + vec2(texel.x, 0.0)) - p, l = p - spot(vUv - vec2(texel.x, 0.0));
        vec3 u = spot(vUv + vec2(0.0, texel.y)) - p, o = p - spot(vUv - vec2(0.0, texel.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(o.z) ? u : o));
        float close = clamp(far_ * 0.055, 0.22, 3.2);
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
        float hidden = 0.0;
        for (int i = 0; i < CORNERS; i++) {
          float part = (float(i) + 0.5) / float(CORNERS);
          float angle = turn + float(i) * 2.3999632;
          float radius = mod(float(i), 3.0) < 0.5 ? close * 3.4 : close; // jede dritte Probe reicht weiter, für ganze Häuserschluchten
          float up = 1.0 - 0.85 * part;
          vec3 way = vec3(cos(angle) * sqrt(1.0 - up * up), sin(angle) * sqrt(1.0 - up * up), up);
          vec3 side = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 q = p + n * radius * 0.03 + (side * way.x + cross(n, side) * way.y + n * way.z) * radius * mix(0.15, 1.0, fract(part * 5.0 + 0.3));
          vec4 c = forward * vec4(q, 1.0);
          vec2 uv = c.xy / c.w * 0.5 + 0.5;
          float gap = spot(uv).z - q.z;
          hidden += step(radius * 0.02, gap) * smoothstep(0.0, 1.0, radius / max(gap, 0.001) * 0.7);
        }
        gl_FragColor = vec4(mix(1.0 - hidden / float(CORNERS), 1.0, smoothstep(160.0, 320.0, far_)), min(far_ / 320.0, 1.0), 0.0, 1.0);
      }`, { defines: { CORNERS: 16 } });
    this.smooth = pass({ map: slot(), step_: slot(new THREE.Vector2()) }, `
      uniform sampler2D map; uniform vec2 step_; varying vec2 vUv;
      void main() {
        vec2 mid = texture2D(map, vUv).rg;
        float sum = mid.r, weight = 1.0;
        for (int i = -3; i <= 3; i++) {
          if (i == 0) continue;
          vec2 s = texture2D(map, vUv + step_ * float(i)).rg;
          float w = exp(-float(i * i) * 0.12) * (1.0 - smoothstep(0.0, 0.02 + mid.g * 0.12, abs(s.g - mid.g)));
          sum += s.r * w; weight += w;
        }
        gl_FragColor = vec4(sum / weight, mid.g, 0.0, 1.0);
      }`);

    // Lichtstrahlen: Der Blick wandert in Schritten durch den Dunst und fragt überall die Schattenkarten, ob die Sonne hinkommt.
    // In der Halle leuchtet stattdessen die Luft rund um die Lampen, das lässt sich ohne Schritte ausrechnen
    this.beam = pass({
      depth: slot(), inverse: slot(new THREE.Matrix4()), world: slot(new THREE.Matrix4()), eye: slot(new THREE.Vector3()), power: slot(1),
      near: slot(), wide: slot(), nearView: slot(new THREE.Matrix4()), wideView: slot(new THREE.Matrix4()), indoor: slot(0),
      lamps: slot(Array.from({ length: LAMPS }, () => new THREE.Vector3())), colors: slot(Array.from({ length: LAMPS }, () => new THREE.Vector3())),
    }, `
      #include <packing>
      uniform sampler2D depth, near, wide; uniform mat4 inverse, world, nearView, wideView; uniform vec3 eye, lamps[${LAMPS}], colors[${LAMPS}]; uniform float power, indoor; varying vec2 vUv;
      float open(vec3 p) {
        vec3 a = (nearView * vec4(p, 1.0)).xyz;
        vec2 off = abs(a.xy - 0.5) * 2.0;
        if (max(off.x, off.y) < 0.95 && a.z < 1.0) return step(a.z - 0.002, unpackRGBAToDepth(texture2D(near, a.xy)));
        vec3 b = (wideView * vec4(p, 1.0)).xyz;
        off = abs(b.xy - 0.5) * 2.0;
        if (max(off.x, off.y) > 0.98 || b.z > 1.0) return 1.0;
        return step(b.z - 0.0015, unpackRGBAToDepth(texture2D(wide, b.xy)));
      }
      void main() {
        vec4 v = inverse * vec4(vec3(vUv, texture2D(depth, vUv).r) * 2.0 - 1.0, 1.0);
        vec3 q = v.xyz / v.w;
        float far_ = length(q);
        vec3 way = normalize((world * vec4(q, 0.0)).xyz);
        vec3 sum = vec3(0.0);
        if (indoor > 0.5) {
          float end = min(far_, 60.0);
          for (int i = 0; i < ${LAMPS}; i++) {
            vec3 to = lamps[i] - eye;
            float b = dot(to, way), h = sqrt(max(dot(to, to) - b * b, 0.6));
            sum += colors[i] * (atan((end - b) / h) + atan(b / h)) / h;
          }
          sum *= 0.00075;
        } else if (power > 0.01) {
          float end = min(far_, 460.0);
          float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float last = 0.0;
          for (int i = 0; i < RAYS; i++) {
            float k = (float(i) + 1.0) / float(RAYS);
            float next = end * k * k; // nah feiner als fern
            vec3 p = eye + way * mix(last, next, dice);
            float dense = exp(-max(p.y, 0.0) / 95.0) * exp(-next * 0.0016);
            sum += open(p) * dense * (next - last);
            last = next;
          }
          float c = dot(way, ${SUN});
          float g = 0.74;
          float phase = 0.1 + 0.9 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.16;
          sum *= vec3(1.0, 0.74, 0.46) * phase * 0.0042 * power;
        }
        gl_FragColor = vec4(sum, min(far_ / 320.0, 1.0));
      }`, { defines: { RAYS: 24 } });
    this.soften = pass({ map: slot(), step_: slot(new THREE.Vector2()) }, `
      uniform sampler2D map; uniform vec2 step_; varying vec2 vUv;
      void main() {
        vec4 mid = texture2D(map, vUv);
        vec3 sum = mid.rgb; float weight = 1.0;
        for (int i = -4; i <= 4; i++) {
          if (i == 0) continue;
          vec4 s = texture2D(map, vUv + step_ * float(i));
          float w = exp(-float(i * i) * 0.09) * (1.0 - smoothstep(0.0, 0.03 + mid.a * 0.25, abs(s.a - mid.a)));
          sum += s.rgb * w; weight += w;
        }
        gl_FragColor = vec4(sum / weight, mid.a);
      }`);

    // Bewegungsunschärfe: Wo lag dieser Bildpunkt im letzten Bild? Entlang dieser Strecke wird gemittelt. Die Figur bleibt scharf
    this.smear = pass({ map: slot(), depth: slot(), inverse: slot(new THREE.Matrix4()), before: slot(new THREE.Matrix4()), amount: slot(0), keep: slot(8) }, `
      uniform sampler2D map, depth; uniform mat4 inverse, before; uniform float amount, keep; varying vec2 vUv;
      float loose(vec2 uv) { vec4 v = inverse * vec4(vec3(uv, texture2D(depth, uv).r) * 2.0 - 1.0, 1.0); return smoothstep(keep, keep * 1.6 + 2.0, -v.z / v.w); }
      void main() {
        vec3 c = texture2D(map, vUv).rgb;
        vec4 at = vec4(vec3(vUv, texture2D(depth, vUv).r) * 2.0 - 1.0, 1.0), old = before * at;
        vec2 way = (vUv - (old.xy / old.w * 0.5 + 0.5)) * amount;
        way *= min(1.0, 0.035 / max(length(way), 0.00001));
        float mine = loose(vUv);
        if (old.w > 0.0 && mine > 0.0 && length(way) > 0.0008) {
          float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec3 sum = min(c, vec3(24.0)); float weight = 1.0;
          for (int i = 0; i < BLUR; i++) {
            vec2 uv = vUv + way * mine * ((float(i) + 0.5 + dice) / float(BLUR) - 0.5);
            float w = loose(uv);
            sum += min(texture2D(map, uv).rgb, vec3(24.0)) * w; weight += w;
          }
          c = sum / weight;
        }
        gl_FragColor = vec4(c, 1.0);
      }`, { defines: { BLUR: 9 } });

    // Bloom: nur was heller als Weiß ist, Schritt für Schritt verkleinert und weich wieder vergrößert
    this.shrink = pass({ map: slot(), texel: slot(new THREE.Vector2()), first: slot(0) }, `
      uniform sampler2D map; uniform vec2 texel; uniform float first; varying vec2 vUv;
      vec3 get(float x, float y) {
        vec3 c = min(texture2D(map, vUv + texel * vec2(x, y)).rgb, vec3(24.0));
        if (first < 0.5) return max(c, vec3(0.0));
        float peak = max(c.r, max(c.g, c.b));
        float over = clamp(peak - 0.85, 0.0, 0.5);
        c *= max(over * over / 1.0, peak - 1.1) / max(peak, 0.0001);
        return max(c, vec3(0.0)) / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); // einzelne grelle Punkte flackern sonst
      }
      void main() {
        vec3 c = get(0.0, 0.0) * 0.25 + (get(-1.0, -1.0) + get(1.0, -1.0) + get(-1.0, 1.0) + get(1.0, 1.0)) * 0.125
          + (get(-2.0, 0.0) + get(2.0, 0.0) + get(0.0, -2.0) + get(0.0, 2.0)) * 0.0625;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.grow = pass({ map: slot(), texel: slot(new THREE.Vector2()), share: slot(1) }, `
      uniform sampler2D map; uniform vec2 texel; uniform float share; varying vec2 vUv;
      vec3 get(float x, float y) { return texture2D(map, vUv + texel * vec2(x, y)).rgb; }
      void main() {
        vec3 c = get(0.0, 0.0) * 4.0 + (get(-1.0, 0.0) + get(1.0, 0.0) + get(0.0, -1.0) + get(0.0, 1.0)) * 2.0 + get(-1.0, -1.0) + get(1.0, -1.0) + get(-1.0, 1.0) + get(1.0, 1.0);
        gl_FragColor = vec4(c / 16.0 * share, 1.0);
      }`, { blending: THREE.AdditiveBlending, transparent: true });

    // Zum Schluss: Lichter weich auslaufen lassen, kühle Tiefen, warme Lichter, Randabdunklung und Filmkorn
    this.finish = pass({ map: slot(), bloom: slot(), beams: slot(), beamed: slot(0), corner: slot(), corners: slot(0), time: slot(0), night: slot(0), indoor: slot(0) }, `
      uniform sampler2D map, bloom, corner, beams; uniform float beamed, corners, time, night, indoor; varying vec2 vUv;
      float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = max(texture2D(map, vUv).rgb, vec3(0.0));
        if (corners > 0.0) {
          float open = mix(1.0, texture2D(corner, vUv).r, corners);
          float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c *= mix(mix(vec3(0.78, 0.8, 1.0) * open, vec3(1.0), open), vec3(1.0), smoothstep(0.9, 1.8, bright)); // Leuchtendes bleibt hell
        }
        if (beamed > 0.0) c += texture2D(beams, vUv).rgb;
        c += texture2D(bloom, vUv).rgb * 0.85;
        c = mix(c, vec3(0.7) + 0.3 * (1.0 - exp(-(c - 0.7) / 0.3)), step(vec3(0.7), c)); // bis 0.7 unverändert, darüber auslaufend
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
        float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 curve = c * c * (3.0 - 2.0 * c);
        c = mix(c, curve, 0.42);
        c += (1.0 - smoothstep(0.0, 0.5, light)) * vec3(-0.012, 0.0, 0.026) + smoothstep(0.45, 1.0, light) * vec3(0.022, 0.006, -0.026) * (1.0 - indoor);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.13);
        c = mix(c, vec3(light) * vec3(0.72, 0.6, 1.08) * 0.92, night * 0.4);
        vec2 off = vUv - 0.5;
        c *= 1.0 - dot(off, off) * (0.42 + 0.5 * night);
        float seed = floor(time * 24.0);
        c += (dice(gl_FragCoord.xy + fract(seed * 0.618) * 512.0) - 0.5) * mix(0.036, 0.014, smoothstep(0.1, 0.9, light));
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`);
    this.past = new THREE.Matrix4();
    this.spot = new THREE.Vector3();
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    if (this.hdr) this.mirror = new Spiegelung(renderer, scene, camera, () => this.hide?.() ?? []);
    this.build();
  }

  get spec() { return LEVELS[this.level]; }
  get ratio() { return Math.min(devicePixelRatio, this.spec.ratio) * this.share; }

  // 'auto' oder eine feste Stufe
  choose(name) {
    this.auto = name === 'auto';
    this.times = [];
    this.warm = 0;
    this.calm = 0;
    this.top = 0;
    if (this.auto) this.climb(this.start);
    else { this.share = 1; this.setLevel(name); }
  }

  setLevel(name) {
    if (this.level === name) return;
    this.level = name;
    this.build();
    this.onLevel?.();
  }

  climb(rung) {
    this.rung = rung;
    const [level, share] = RUNGS[rung];
    const sized = share !== this.share;
    this.share = share;
    if (level !== this.level) this.setLevel(level);
    else if (sized) this.onSize?.();
  }

  // Dauer jedes gezeigten Bildes. Die ersten Sekunden zählen nicht, da übersetzt der Browser noch
  measure(dt) {
    if (!this.auto || document.hidden || (this.warm += Math.min(dt, 0.25)) < 6) return;
    this.times.push(dt);
    if (this.times.length < 150) return;
    const mean = usual(this.times);
    this.times = [];
    if (mean === null) return;
    this.calm = mean < SMOOTH ? this.calm + 1 : 0;
    let next = this.rung;
    if (mean > SLOW && next < RUNGS.length - 1) this.top = ++next;
    else if (this.calm > 1 && next > this.top) next--;
    if (next === this.rung) return;
    this.warm = 3;
    this.calm = 0;
    this.climb(next);
    this.onRung?.(next);
  }

  build() {
    this.drop();
    const { spec } = this;
    if (!this.hdr) return;
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: spec.samples, depthTexture: spec.corners ? new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) : null });
    this.glows = Array.from({ length: BLOOMS }, () => new THREE.WebGLRenderTarget(1, 1, half));
    this.shades = spec.corners ? [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })) : [];
    stoffWerte.stoffWeit.value = spec.fein;
    this.beams = spec.rays ? [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, half)) : [];
    this.moved = spec.blur ? new THREE.WebGLRenderTarget(1, 1, half) : null;
    if (spec.rays) { this.beam.defines.RAYS = spec.rays; this.beam.needsUpdate = true; }
    if (spec.blur) { this.smear.defines.BLUR = spec.blur; this.smear.needsUpdate = true; }
    if (spec.corners) { this.corner.defines.CORNERS = spec.corners; this.corner.needsUpdate = true; }
    this.resize(this.size.x, this.size.y);
  }

  drop() {
    for (const target of [this.picture, ...this.glows ?? [], ...this.shades ?? [], ...this.beams ?? [], this.moved]) { target?.depthTexture?.dispose(); target?.dispose(); }
  }

  // Größe des Fensters in CSS-Pixeln
  resize(width, height) {
    this.size.set(width, height);
    if (!this.hdr) return;
    const [w, h] = [Math.max(2, Math.round(width * this.ratio)), Math.max(2, Math.round(height * this.ratio))];
    this.picture.setSize(w, h);
    this.glows.forEach((target, i) => target.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)));
    this.shades.forEach(target => target.setSize(w >> 1, h >> 1));
    this.beams.forEach(target => target.setSize(w >> 1, h >> 1));
    this.moved?.setSize(w, h);
    this.mirror.setup(w, h, ...this.spec.mirror);
  }

  run(material, target) {
    this.sheet.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.stage, this.lens);
  }

  // night: 0 bis 1, wie weit die Ewige Nacht das Bild färbt
  // mirror: { level, near } für spiegelung.js; light: { sun, wide, bulbs }; keep: Abstand der Figur zur Kamera; dt: Sekunden seit dem letzten Bild
  render(time, { night = 0, indoor = false, mirror = null, light = null, keep = 8, dt = 1 / 60 } = {}) {
    const { renderer, scene, camera, picture, shades, glows, beams } = this;
    if (!this.hdr) { renderer.render(scene, camera); this.calls = renderer.info.render.calls; return; }
    if (mirror) this.mirror.update(mirror.level, mirror.near);
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    this.calls = renderer.info.render.calls + this.mirror.calls;
    const fresh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const { finish, corner, smooth, shrink, grow } = this;

    if (shades.length) {
      corner.uniforms.depth.value = picture.depthTexture;
      corner.uniforms.inverse.value.copy(camera.projectionMatrixInverse);
      corner.uniforms.forward.value.copy(camera.projectionMatrix);
      corner.uniforms.texel.value.set(1 / picture.width, 1 / picture.height);
      this.run(corner, shades[0]);
      smooth.uniforms.map.value = shades[0].texture;
      smooth.uniforms.step_.value.set(1 / shades[0].width, 0);
      this.run(smooth, shades[1]);
      smooth.uniforms.map.value = shades[1].texture;
      smooth.uniforms.step_.value.set(0, 1 / shades[0].height);
      this.run(smooth, shades[0]);
      finish.uniforms.corner.value = shades[0].texture;
    }

    if (beams.length && light?.sun.shadow.map && light.wide.shadow.map) {
      const { beam, soften } = this;
      const u = beam.uniforms;
      u.depth.value = picture.depthTexture;
      u.inverse.value.copy(camera.projectionMatrixInverse);
      u.world.value.copy(camera.matrixWorld);
      u.eye.value.setFromMatrixPosition(camera.matrixWorld);
      u.power.value = Math.min(1, light.sun.intensity / 2.6);
      u.near.value = light.sun.shadow.map.texture;
      u.wide.value = light.wide.shadow.map.texture;
      u.nearView.value.copy(light.sun.shadow.matrix);
      u.wideView.value.copy(light.wide.shadow.matrix);
      u.indoor.value = indoor ? 1 : 0;
      light.bulbs.slice(0, LAMPS).forEach((bulb, i) => { u.lamps.value[i].copy(bulb.position); u.colors.value[i].set(bulb.color.r, bulb.color.g, bulb.color.b).multiplyScalar(bulb.intensity); });
      this.run(beam, beams[0]);
      for (const [a, b, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
        soften.uniforms.map.value = beams[a].texture;
        soften.uniforms.step_.value.set(x / beams[0].width, y / beams[0].height);
        this.run(soften, beams[b]);
      }
      finish.uniforms.beams.value = beams[0].texture;
      finish.uniforms.beamed.value = 1;
    } else finish.uniforms.beamed.value = 0;

    let from = picture;
    if (this.moved) {
      const { smear, past, spot } = this;
      const u = smear.uniforms;
      const at = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
      const cut = at.distanceTo(spot) > CUT || this.still.matches;
      spot.copy(at);
      const now = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
      u.before.value.copy(past).multiply(now.clone().invert());
      past.copy(now);
      if (!cut) {
        u.map.value = picture.texture;
        u.depth.value = picture.depthTexture;
        u.inverse.value.copy(camera.projectionMatrixInverse);
        u.amount.value = 0.55 * Math.min(1.5, 1 / 60 / Math.max(dt, 0.004)); // gleiche Belichtungszeit bei jeder Bildrate
        u.keep.value = keep + 1.2;
        this.run(smear, this.moved);
        from = this.moved;
      }
    }
    const sharp = from;
    glows.forEach((target, i) => {
      shrink.uniforms.map.value = from.texture;
      shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      shrink.uniforms.first.value = i ? 0 : 1;
      this.run(shrink, target);
      from = target;
    });
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    for (let i = glows.length - 1; i > 0; i--) {
      grow.uniforms.map.value = glows[i].texture;
      grow.uniforms.texel.value.set(1 / glows[i].width, 1 / glows[i].height);
      grow.uniforms.share.value = 0.8;
      this.run(grow, glows[i - 1]);
    }
    renderer.autoClear = clear;

    Object.assign(finish.uniforms.map, { value: sharp.texture });
    finish.uniforms.bloom.value = glows[0].texture;
    finish.uniforms.corners.value = shades.length ? 0.85 : 0;
    finish.uniforms.time.value = time % 600;
    finish.uniforms.night.value = night;
    finish.uniforms.indoor.value = indoor ? 1 : 0;
    this.run(finish, null);
    renderer.shadowMap.autoUpdate = fresh;
  }
}

// ---------- Schattenlicht ----------

const NEAR = 70, WIDE = 430;

export class Sonnenschatten {
  constructor(scene, sun, offset) {
    Object.assign(this, { sun, offset });
    this.way = offset.clone().normalize();
    this.right = new THREE.Vector3(0, 1, 0).cross(this.way).normalize();
    this.up = this.way.clone().cross(this.right);
    const reach = (light, size, far) => {
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -size;
      cam.right = cam.top = size;
      cam.near = 1;
      cam.far = far;
      cam.updateProjectionMatrix();
    };
    reach(sun, NEAR, 300);
    sun.shadow.autoUpdate = false;
    this.every = 1; // naher Schatten in jedem wievielten Bild
    this.count = 0;
    this.last = new THREE.Vector3(0, 1e6, 0);
    this.wide = new THREE.DirectionalLight(0xffffff, 0); // wirft nur Schatten
    this.wide.castShadow = true;
    this.wide.shadow.mapSize.set(2048, 2048);
    this.wide.shadow.autoUpdate = false;
    this.wide.shadow.bias = -0.0012;
    this.wide.shadow.normalBias = 0.5;
    reach(this.wide, WIDE, 1500);
    scene.add(this.wide, this.wide.target);
    this.center = new THREE.Vector3(0, 1e6, 0);
    this.spot = new THREE.Vector3();
    this.wait = 0;
  }

  resolve(size, every = 1) {
    const { shadow } = this.sun;
    this.every = every;
    shadow.needsUpdate = true;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  // Auf ganze Bildpunkte der Karte einrasten, sonst krabbeln die Schattenkanten beim Laufen
  snap(point, texel) {
    const { right, up, spot } = this;
    const [a, b] = [point.dot(right), point.dot(up)];
    return spot.copy(point).addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
  }

  update(dt, focus) {
    const { sun, wide, center, last } = this;
    if (this.count++ % this.every === 0 || last.distanceTo(focus) > 6) sun.shadow.needsUpdate = true; // schnell unterwegs: jedes Bild
    last.copy(focus);
    sun.target.position.copy(this.snap(focus, NEAR * 2 / sun.shadow.mapSize.x));
    sun.position.copy(sun.target.position).addScaledVector(this.way, 150);
    // Die große Karte zeichnet die ganze Stadt. Sie entsteht nur neu, wenn die Figur ein Stück weiter ist
    this.wait -= dt;
    const off = center.distanceTo(focus);
    if (this.wait > 0 && off < 250 || off < 45) return;
    this.wait = 0.3;
    center.copy(this.snap(focus, WIDE * 2 / 2048));
    wide.target.position.copy(center);
    wide.position.copy(center).addScaledVector(this.way, 750);
    wide.shadow.needsUpdate = true;
  }
}
