// player.js – Figur "Kestrel": Rüstung, Flugphysik, federnde Posen und Pulsschüsse
import * as THREE from 'three';
import { Armor } from './combat.js';
import { SUITS } from './suits.js';
import { loadMods } from './mods.js';
import { BOUNDS } from './city.js';
import { WATER_HOVER } from './world.js';
import { PulseLook } from './fx.js';
import { loadCharacter } from './charakter.js';
import { dressCharacter } from './kleidung.js';
import { ACTS, cycleLength, gait } from './bewegung.js';
import { EARLY } from './fruehe.js';
import { LEGION } from './legion.js';
import { SPECIAL } from './spezial.js';
import { HAMMER } from './hammer.js';
import { SONDER } from './sonder.js';
import { ENDSPIEL } from './endspiel.js';
import { BUSTER } from './buster.js';
import { MASKS } from './masken.js';
import { SHAPES, warp, halfGlobe, BOOT, FOREARM, HELMET, NECK, PELVIS, SHIN_FORM, THIGH_FORM, TORSO, UPPER_ARM, globe, handParts, helmetShape, hull, panel, round } from './anatomie.js';
import { merge } from './dronemodels.js';

// Stellschrauben für das Fluggefühl
export const TUNING = {
  walkSpeed: 10,
  flySpeed: 34,
  boostSpeed: 78,
  climbSpeed: 20,
  accel: 2.6,        // höher = direkter, niedriger = träger
  landSpeed: 16,     // schneller als das: über den Boden gleiten statt landen
  boostDrain: 22,    // Energie pro Sekunde
  recharge: 16,
  shotCost: 4,
  shotCooldown: 0.16,
  shotSpeed: 210,
  shotLife: 1.5,
  launchCharge: 0.15, // Hocke vor dem Startknall
  launchSpeed: 24,
  sonicSpeed: 62,     // ab hier knallt es im Schub
  hyperSpeed: 0,      // Überschall mit Raketenstufe, 0 = zu schwer dafür
  hyperDrain: 6,
  rollTime: 0.7,
  rollKick: 16,       // seitlicher Stoß bei der Rolle
  shotSize: 1,
  shotReach: 0,       // vergrößert den Trefferbereich
  shotDamage: 1,      // Schaden je Treffer, mal dem Wert aus dem Skilltree
};

export const MACH = 180;   // Schallmauer der Stadt im Kleinformat
// Angezeigtes Tempo in m/s: über 100 gestreckt, damit die Schallmauer bei 1235 km/h liegt
export const shownSpeed = speed => speed * lerp(1, 343 / MACH, smoothstep(speed, 100, MACH));
const HERO_TIME = 2.3;     // Dauer der Faustlandung samt Aufstehen
const HERO_LOCK = 1.3;     // darüber bleibt er unten

const THIGH = 0.46;
const SHIN = 0.5;
const FOOT = 0.1;
const HIP_DROP = 0.06;
const UPPER = 0.36;        // Schulter bis Ellbogen
const SHOULDER = [0.268, 0.515]; // Schultergelenk im Panzer
const HIP = 0.106;
const { damp, lerp, clamp, smoothstep } = THREE.MathUtils;

// ---------- Posen ----------
// Winkel in Radiant. Arm/Hüfte positiv = nach vorn, Knie negativ = gebeugt,
// Fußgelenk negativ = Zehen gestreckt, Taille negativ = vorgebeugt.
// Ein Wert gilt für beide Seiten, ein Paar für [links, rechts].

const SINGLE = ['waistX', 'waistY', 'waistZ', 'headX', 'headY', 'headZ'];
const PAIRED = ['armX', 'armZ', 'elbow', 'hipX', 'hipZ', 'knee', 'ankle'];
const KEYS = [...SINGLE, ...PAIRED.flatMap(k => [k + 0, k + 1])];

function pose(values) {
  const flat = Object.fromEntries(KEYS.map(k => [k, 0]));
  for (const [key, value] of Object.entries(values)) {
    if (SINGLE.includes(key)) flat[key] = value;
    else [flat[key + 0], flat[key + 1]] = Array.isArray(value) ? value : [value, value];
  }
  return flat;
}

// Zu Fuß ohne Anzug
const JUMP = 7.5;
const GRAVITY = 24;
const SAFE_DROP = 5; // Meter, tiefer ist tödlich

const POSES = {
  stand: pose({ armZ: 0.16, elbow: 0.22, hipZ: 0.07, knee: -0.04, hipX: 0.02 }),
  crouch: pose({ waistX: -0.55, headX: 0.5, armX: -0.75, armZ: 0.4, elbow: 0.35, hipX: 1.05, hipZ: 0.16, knee: -1.75, ankle: 0.7 }),
  launch: pose({ waistX: 0.1, headX: 0.35, armX: -0.12, armZ: 0.2, elbow: 0.05, hipX: [0.05, -0.05], knee: [-0.12, -0.04], ankle: -1.1 }),
  hover: pose({ waistX: -0.08, armX: [0.05, -0.12], armZ: 0.55, elbow: [0.6, 0.45], hipX: [0.5, 0.06], hipZ: 0.12, knee: [-0.95, -0.28], ankle: -0.55 }),
  glide: pose({ waistX: -0.1, headX: 0.06, armX: [0.12, 0.02], armZ: 0.88, elbow: [0.32, 0.24], hipX: [0.22, 0.04], hipZ: 0.1, knee: [-0.42, -0.16], ankle: -0.2 }),
  // Sentry und Void schweben ohne Düsen: Arme tief, kaum eine Bewegung, siehe sentrywerte.js
  erhaben: pose({ waistX: 0.13, headX: -0.2, armX: [-0.16, -0.1], armZ: 0.13, elbow: [0.2, 0.28], hipX: [0.5, -0.04], hipZ: 0.03, knee: [-1.0, -0.12], ankle: [-0.65, -0.75] }),
  lauernd: pose({ waistX: 0.04, headX: -0.34, armX: [0.1, 0.1], armZ: 0.24, elbow: [0.26, 0.26], hipX: [0.06, -0.08], hipZ: 0.02, knee: [-0.18, -0.4], ankle: -0.95 }),
  tuck: pose({ waistX: -0.4, headX: 0.45, armX: -0.3, armZ: 0.32, elbow: 0.75, hipX: [1.35, 1.15], hipZ: 0.08, knee: [-1.75, -1.55], ankle: -0.3 }),
  cruise: pose({ waistX: 0.12, armX: -0.28, armZ: 0.34, elbow: 0.12, hipX: [-0.02, -0.1], hipZ: 0.05, knee: [-0.14, -0.05], ankle: -1.1 }),
  boost: pose({ waistX: 0.06, armX: -0.16, armZ: 0.13, elbow: 0.03, hipX: -0.04, hipZ: 0.01, knee: -0.03, ankle: -1.25 }),
  brake: pose({ waistX: -0.2, headX: -0.1, armX: 1.0, armZ: 0.65, elbow: 0.5, hipX: [0.95, 0.65], hipZ: 0.16, knee: [-0.8, -0.45], ankle: 0.2 }),
  touchdown: pose({ waistX: -0.12, armX: -0.3, armZ: 0.75, elbow: 0.4, hipX: [0.5, 0.2], hipZ: 0.12, knee: [-0.75, -0.4], ankle: 0.1 }),
  land: pose({ waistX: -0.5, headX: 0.25, armX: [0.35, -0.85], armZ: [0.4, 0.7], elbow: [0.7, 0.25], hipX: [1.72, -0.05], hipZ: 0.12, knee: [-1.88, -1.6], ankle: [0.16, -0.5] }),
  // Faustlandung: tief auf dem rechten Knie, rechte Faust im Boden (genau gesetzt in punchGround)
  hero: pose({ waistX: -1.3, waistY: 0.18, waistZ: -0.45, headX: 1.0, headZ: 0.3, armX: [-0.95, 0.9], armZ: [0.95, 0.1], elbow: [0.35, 0.1], hipX: [2.05, -0.85], hipZ: [0.38, 0.12], knee: [-2.4, -0.75], ankle: [0.15, -0.6] }),
  rocket: pose({ waistX: 0.05, armX: -0.2, armZ: 0.2, elbow: 0.04, ankle: -1.25 }),
  core: pose({ waistX: -0.12, headX: -0.3, armX: 0.75, armZ: -0.42, elbow: 1.75, hipZ: 0.12, knee: -0.05 }), // Hände gekreuzt auf dem Kern
  pilot: pose({ headX: 0.02, armX: 0.18, armZ: 0.85, elbow: 0.45, hipX: 0.12, hipZ: 0.42, knee: -0.2, ankle: -0.3 }), // in der Kabine des Hulkbusters
  strapped: pose({ headX: 0.02, armX: -0.08, armZ: 0.1, elbow: 0.5, hipX: 0.35, hipZ: 0.18, knee: -1.1, ankle: -0.3 }), // Hände an den Griffen, Beine angewinkelt
  suitUp: pose({ headX: 0.06, armX: 0.08, armZ: 0.75, elbow: 0.18, hipZ: 0.2, knee: -0.05 }),
  roll: pose({ waistX: -0.05, armX: 0.2, armZ: 0.06, elbow: 1.3, hipX: 0.15, knee: -0.35, ankle: -1.1 }),
  // Aus der Rolle heraus gehen Arme und Beine auf und fangen den Schwung ab
  rollOut: pose({ waistX: 0.18, armX: -0.1, armZ: 1.15, elbow: 0.25, hipX: [0.3, -0.15], hipZ: 0.24, knee: [-0.55, -0.2], ankle: -0.9 }),
  climb: pose({ waistX: 0.1, headX: 0.3, armX: -0.2, armZ: 0.26, elbow: 0.08, hipX: [0.12, -0.08], hipZ: 0.03, knee: [-0.3, -0.06], ankle: -1.15 }),
  sink: pose({ waistX: -0.14, headX: -0.3, armX: 0.3, armZ: 0.95, elbow: 0.5, hipX: [0.75, 0.25], hipZ: 0.16, knee: [-1.1, -0.55], ankle: -0.25 }),
  reverse: pose({ waistX: -0.28, headX: 0.05, armX: 0.85, armZ: 0.5, elbow: 0.4, hipX: [0.8, 0.55], hipZ: 0.1, knee: [-0.6, -0.3], ankle: -0.7 }),
  dive: pose({ waistX: 0.1, headX: 0.15, armX: -0.55, armZ: 0.2, elbow: 0.04, hipX: [0.02, -0.06], hipZ: 0.02, knee: [-0.1, -0.03], ankle: -1.25 }),
  // Schub zündet: kurz zusammenziehen, dann strecken
  coil: pose({ waistX: -0.35, headX: 0.35, armX: 0.25, armZ: 0.3, elbow: 1.5, hipX: [0.95, 0.6], hipZ: 0.06, knee: [-1.45, -1.1], ankle: -0.7 }),
  // Lange geradeaus im Schub: eine Faust voran
  reach: pose({ waistX: 0.1, waistY: 0.22, armX: [-0.2, 3.0], armZ: [0.14, 0.05], elbow: [0.05, 0.03], hipX: [0.04, -0.06], hipZ: 0.01, knee: [-0.25, -0.02], ankle: -1.25 }),
  skid: pose({ waistX: 0.16, headX: -0.12, armX: [0.75, 0.2], armZ: 0.6, elbow: [0.8, 0.6], hipX: [0.75, 0.1], hipZ: 0.12, knee: [-0.45, -0.75], ankle: [0.25, 0.1] }),
  leap: pose({ waistX: -0.12, headX: 0.1, armX: [1.3, -0.7], armZ: 0.25, elbow: [1.0, 0.7], hipX: [1.15, -0.35], hipZ: 0.06, knee: [-1.3, -0.7], ankle: -0.5 }),
  // Pausen im Stand: Handschuh prüfen, Schultern lockern
  gauntlet: pose({ waistX: -0.05, waistY: 0.12, headX: -0.42, headY: 0.2, armX: [0.95, 0.1], armZ: [-0.12, 0.14], elbow: [1.45, 0.25], hipX: [0.06, -0.03], hipZ: [0.1, 0.06], knee: [-0.1, -0.02] }),
  loosen: pose({ waistX: 0.1, headX: 0.12, headZ: 0.22, armX: -0.35, armZ: 0.42, elbow: 0.5, hipZ: 0.12, knee: -0.05 }),
};
for (const [name, values] of Object.entries(ACTS)) POSES[name] = pose(values); // Posen der Finisher

// Weiter außen liegende Gelenke folgen träger, dadurch schwingt der Körper nach
const JOINT_LAG = { waist: 1.15, head: 1.2, arm: 1, elbow: 0.85, hip: 0.85, knee: 0.75, ankle: 0.8 };
const lagOf = key => JOINT_LAG[key.replace(/[XYZ]?[01]?$/, '')] ?? 1;

const spring = (x = 0) => ({ x, v: 0 });
function pull(s, target, stiffness, damping, dt) {
  const steps = Math.ceil(dt / 0.01);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += (stiffness * stiffness * (target - s.x) - 2 * damping * stiffness * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

// Weiches Rauschen aus unverwandten Schwingungen, etwa -1..1
const wobble = (t, seed) =>
  (Math.sin(t * 1.13 + seed * 7.1) + Math.sin(t * 1.93 + seed * 3.7) * 0.6 + Math.sin(t * 3.17 + seed) * 0.35) / 1.95;

// Zonen in der Reihenfolge, in der sich der Anzug schließt
export const ZONE = { shin: 0, thigh: 1, hip: 2, chest: 3, arm: 4, forearm: 5, helmet: 6, visor: 7 };
const EMPTY = new THREE.BufferGeometry();
const FORMS = new Map(); // fertige Formen nach Platz in der Teileliste, alle Figuren teilen sie sich
// Breite eines Anzugs je Körperzone; build überschreibt bulk für einzelne Zonen
const girth = (suit, zone) => (zone >= ZONE.helmet ? 1 : suit.build?.[zone] ?? suit.bulk);
const PIECE_FLIGHT = 0.78;
// Reihenfolge am Anlegeplatz: Zone, Beginn in Sekunden, Armpaar. Die unteren und oberen Arme arbeiten versetzt
const STEPS = [['shin', 0.9, 'low'], ['chest', 1.45, 'high'], ['thigh', 2.0, 'low'], ['arm', 2.65, 'high'], ['hip', 3.1, 'low'], ['forearm', 3.85, 'high'], ['helmet', 5.05, 'high'], ['visor', 5.7, 'high']];
const SUIT_TIME = 6.8;
const RUSH_TIME = 1.2; // so schnell wächst der Nano-Anzug im freien Fall
// Abstand der Zonen vom Magnetkern: so weit muss die Kristallfront sein, bis sie die Kleidung verdeckt
const NANO_COVER = { 0: 1.35, 1: 0.95, 2: 0.6, 3: 0.3, 4: 0.5, 5: 0.8, 6: 0.42, 7: 0.42 };

// Kratzer und Körnung für Glanz und Relief der Platten
// Kleine Kachel als Farbe und Relief: 'tech' = dichte Leiterbahnen, 'hex' = Sechseckschuppen
function pattern(kind, repeat) {
  const canvas = document.createElement('canvas');
  const [w, h] = kind === 'hex' ? [96, 168] : [256, 256];
  Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = kind === 'hex' ? '#3a3a3a' : '#1c1c1c';
  ctx.fillRect(0, 0, w, h);
  if (kind === 'hex') {
    for (const [cx, cy] of [[0, 0], [96, 0], [48, 84], [0, 168], [96, 168]]) {
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(cx + Math.sin(i * Math.PI / 3) * 46, cy + Math.cos(i * Math.PI / 3) * 48);
      ctx.fill();
    }
  } else {
    let seed = 7;
    const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 520; i++) {
      const v = 70 + roll() * 185;
      ctx.fillStyle = `rgb(${v} ${v} ${v})`;
      const [long, thin] = [6 + roll() * 26, 2 + roll() * 4];
      const across = roll() < 0.5;
      ctx.fillRect(roll() * w, roll() * h, across ? long : thin, across ? thin : long);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  return texture;
}

function wearTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 150 + Math.random() * 40;
    ctx.fillStyle = `rgb(${v} ${v} ${v} / .5)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const angle = Math.random() * Math.PI;
    const length = 8 + Math.random() * 60;
    ctx.strokeStyle = Math.random() < 0.6 ? 'rgb(245 245 245 / .55)' : 'rgb(70 70 70 / .5)';
    ctx.lineWidth = 0.5 + Math.random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 4;
  return texture;
}

const FINE = ['mark47', 'mark46', 'mark45', 'mark43'];
const REDS = ['mark50', ...FINE]; // gemeinsamer glatter Grundkörper, Einsätze je Anzug
const MARKS = [...REDS, 'mark42'];
// Bremsklappen: wie weit der Rücken dort weiter heraussteht als üblich. Mark 1, 38 und 39 tragen einen Kasten und haben keine
const REAR = { mark5: -0.007, mark7: 0.032, mark22: 0.028, mark40: -0.002, mark41: -0.025, mark50: 0.007 };
const PARTS = { ...EARLY, ...LEGION, ...SPECIAL, ...HAMMER, ...SONDER, ...ENDSPIEL, ...BUSTER }; // Anzüge, die ihre Teile selbst mitbringen
const NO_FLAPS = ['mark1', 'mark38', 'mark39', ...Object.keys(BUSTER)];
const GIANTS = Object.keys(BUSTER);
const SLENDER = SUITS.map(suit => suit.id).filter(id => !BUSTER[id]); // die Hulkbuster haben eigene Hände

// Zweite Lackfarbe: weicher Übergang an Oberarmen und Oberschenkeln, Flammen auf den Schienbeinen.
// rest = Stelle am stehenden Körper und Zone + 10, nur Panzerplatten haben sie
const LIVERY_VERTEX = 'attribute vec4 rest; varying vec4 vRest;';
const LIVERY = `
  varying vec4 vRest;
  uniform float liveryOn; uniform vec3 liveryMain; uniform vec3 liveryFire;
  float liveryTongues(float a) {
    float k = a * 1.2732395; // vier Zungen auf einer halben Drehung
    float sway = abs(fract(k) - 0.5) * 2.0;
    float tall = 0.62 + 0.38 * sin(floor(k) * 2.4 + 0.9);
    return mix(0.16, 0.16 + 0.2 * tall, pow(1.0 - sway, 1.25));
  }
  float liveryHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.54); }
  float liveryNoise(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    return mix(mix(mix(liveryHash(i), liveryHash(i + o.yxx), f.x), mix(liveryHash(i + o.xyx), liveryHash(i + o.yyx), f.x), f.y),
      mix(mix(liveryHash(i + o.xxy), liveryHash(i + o.yxy), f.x), mix(liveryHash(i + o.xyy), liveryHash(i + o.yyy), f.x), f.y), f.z);
  }
  // Tarnmuster aus Würfeln von knapp einem Zentimeter
  vec3 liveryCamo(vec3 base) {
    vec3 cell = floor(vRest.xyz * 125.0 + 0.37);
    float grain = (liveryHash(cell) - 0.5) * 0.16;
    vec3 color = mix(base, liveryMain, step(0.55, liveryNoise(cell / 9.0) + grain));
    color = mix(color, vec3(0.022, 0.036, 0.024), step(0.63, liveryNoise(cell / 7.0 + 31.0) + grain));
    return mix(color, liveryFire, step(0.68, liveryNoise(cell / 6.0 + 77.0) + grain));
  }
  vec3 liveryPaint(vec3 base) {
    if (liveryOn < 0.5 || vRest.w < 9.5) return base;
    if (liveryOn > 1.5) return liveryCamo(base);
    int zone = int(vRest.w - 9.5);
    float y = vRest.y;
    if (zone == 1) return mix(liveryMain, base, smoothstep(0.62, 0.86, y));
    if (zone == 4) return mix(liveryMain, base, smoothstep(1.44, 1.6, y));
    if (zone == 5) return liveryMain;
    if (zone != 0) return base;
    if (y < 0.14) return liveryMain;
    vec2 leg = vec2(abs(vRest.x) - 0.106, -vRest.z);
    float bend = sin(y * 38.0) * 0.16;
    float a = atan(leg.x, leg.y) + bend + 3.1415927;
    float outer = 0.13 + liveryTongues(a);
    float inner = 0.1 + liveryTongues(a + 0.12) * 0.72;
    vec3 color = mix(liveryMain, liveryMain * 0.32, smoothstep(outer + 0.022, outer + 0.012, y));
    color = mix(color, mix(liveryFire, liveryMain, 0.45), smoothstep(outer + 0.004, outer - 0.004, y));
    return mix(color, liveryFire, smoothstep(inner + 0.006, inner - 0.006, y));
  }`;

// Nano-Anzug: Material erscheint als wachsende Kristalle rund um den Kern
const NANO_REACH = 2.3;
function growable(material, uniforms) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNano; ${LIVERY_VERTEX} attribute float deep; varying float vDeep;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvNano = (modelMatrix * vec4(transformed, 1.0)).xyz; vRest = rest; vDeep = deep;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${LIVERY}
        varying vec3 vNano; varying float vDeep;
        uniform vec3 nanoCore; uniform float nanoFront; uniform vec3 nanoTint;
        float nanoCell(vec3 p) { return fract(sin(dot(floor(p * 42.0), vec3(12.99, 78.23, 37.72))) * 43758.54); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float nanoEdge = nanoFront - distance(vNano, nanoCore) - nanoCell(vNano) * 0.25;
        if (nanoEdge < 0.0) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = liveryPaint(diffuseColor.rgb) * (1.0 - 0.88 * vDeep);')
      .replace('#include <opaque_fragment>', `outgoingLight += nanoTint * (1.0 - smoothstep(0.0, 0.16, nanoEdge)) * 2.0;
        outgoingLight *= 1.0 - 0.6 * vDeep; // auch Spiegelungen verschwinden in der Fuge
        #include <opaque_fragment>`);
  };
}

// Feste Werte für ein Standbild: fertig gewachsen, eigene Lackfarben
const frozenLook = ({ nano, livery }) => ({
  ...nano, nanoFront: { value: 1000 },
  liveryOn: { value: livery.liveryOn.value }, liveryMain: { value: livery.liveryMain.value.clone() }, liveryFire: { value: livery.liveryFire.value.clone() },
});

// Standbilder bewegen sich nicht: alle Teile eines Materials werden ein Netz, sonst kostet jeder Anzug im Regal Hunderte Zeichenaufrufe
const forget = function () { this.array = null; };
function melt(source, twin) {
  source.updateMatrixWorld(true);
  const figure = new THREE.Group().copy(source, false);
  const home = source.matrixWorld.clone().invert();
  const groups = new Map();
  const collect = o => {
    if (!o.visible && o !== source) return;
    if (o.isMesh && o.material.blending !== THREE.AdditiveBlending && o.geometry.attributes.position?.count) groups.set(o.material, [...groups.get(o.material) ?? [], o]);
    for (const child of o.children) collect(child);
  };
  collect(source);
  const v = new THREE.Vector3();
  const [matrix, turn] = [new THREE.Matrix4(), new THREE.Matrix3()];
  for (const [material, meshes] of groups) {
    const count = meshes.reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0);
    const corners = meshes.reduce((sum, { geometry }) => sum + (geometry.index ?? geometry.attributes.position).count, 0);
    const data = { position: new Float32Array(count * 3), normal: new Int8Array(count * 4), uv: new Float32Array(count * 2) };
    for (const [name, size, Type] of [['deep', 1, Float32Array], ['rest', 4, Float32Array]]) if (meshes.some(m => m.geometry.attributes[name])) data[name] = new Type(count * size);
    const index = new Uint32Array(corners);
    let [at, corner] = [0, 0];
    for (const { geometry, matrixWorld } of meshes) {
      const { position, normal } = geometry.attributes;
      matrix.multiplyMatrices(home, matrixWorld);
      turn.getNormalMatrix(matrix);
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray(data.position, (at + i) * 3);
        v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().multiplyScalar(127).toArray(data.normal, (at + i) * 4);
      }
      for (const name of ['uv', 'deep', 'rest']) {
        const from = geometry.attributes[name];
        if (from && data[name]) data[name].set(from.array, at * from.itemSize);
      }
      const corns = geometry.index?.array;
      const amount = corns?.length ?? position.count;
      for (let i = 0; i < amount; i++) index[corner++] = at + (corns ? corns[i] : i);
      at += position.count;
    }
    const geometry = new THREE.BufferGeometry();
    for (const name in data) geometry.setAttribute(name, new THREE.BufferAttribute(data[name], data[name].length / count, name === 'normal'));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    // Nach dem Hochladen braucht nur noch die Grafikkarte die Daten
    for (const attribute of [geometry.index, ...Object.values(geometry.attributes)]) attribute.onUpload(forget);
    const mesh = new THREE.Mesh(geometry, twin(material));
    mesh.castShadow = meshes[0].castShadow;
    figure.add(mesh);
  }
  figure.visible = true;
  return figure;
}

export class Player {
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    this.velocity = new THREE.Vector3();
    this.lastVelocity = new THREE.Vector3();
    this.acceleration = new THREE.Vector3(); // geglättet, im Blickrahmen: x = rechts, y = hoch, z = vorwärts
    this.shots = [];
    this.events = [];
    this.slim = 0;      // 1 = Körperbau ohne Panzer
    this.under = [];    // Unteranzug, nur unter der Panzerung zu sehen
    this.pieces = [];   // alle Panzerteile, die beim Anlegen einzeln anfliegen
    this.struts = [];   // Kolben an Ellbogen und Knien
    this.suited = true;
    this.suitUp = null;
    this.helmetView = false;
    this.tuning = { ...TUNING };
    this.vigor = new Armor();
    this.passives = { shotDamage: 1, drain: 1, recharge: 1 }; // aus dem Skilltree, Mitspieler behalten diese Werte
    this.mods = loadMods(); // Fähigkeiten und Ult aus der Werkstatt, je Anzug
    this.buildModel();
    this.setCharacter(loadCharacter());
    this.buildShots(scene);
    scene.add(this.group);
    this.setSuit(SUITS.findIndex(suit => suit.id === 'mark22')); // bis man in der Halle wählt
    this.reset();
  }

  reset() {
    const { spawn } = this.world;
    this.group.position.set(spawn.x, this.world.floorAt(spawn.x, spawn.z, spawn.y + 0.5), spawn.z);
    this.vigor.reset();
    this.velocity.set(0, 0, 0);
    this.lastVelocity.set(0, 0, 0);
    this.acceleration.set(0, 0, 0);
    this.flying = false;
    this.boosting = false;
    this.energy = 100;
    this.exhausted = false;
    this.cooldown = 0;
    this.aimTime = 0;
    this.shotSide = 1;
    this.heading = this.world.spawn.yaw;
    this.turnRate = 0;
    this.stride = 0;      // Schritt als Anteil eines ganzen Laufzyklus
    this.act = null;      // Finisher führt Regie: { pose, lean, bank, thrust, gait }
    this.idle = 0;        // Sekunden im ruhigen Stand
    this.surge = 0;       // Sekunden seit dem Zünden des Schubs
    this.coil = 0;        // Rest des Zusammenziehens davor
    this.time = 0;
    this.charge = 0;      // läuft während der Hocke
    this.launchTime = 0;  // Rest der Startpose
    this.landTime = 0;    // Rest der Landepose
    this.heroTime = 0;    // Rest der Faustlandung
    this.hyper = false;   // Überschall eingeschaltet
    this.peak = null;     // ohne Anzug in der Luft: höchster Punkt des Sprungs, sonst null
    this.fatal = null;    // 'fall' oder 'water': diesen Sturz überlebt niemand ohne Anzug
    this.fuse = 0;        // 0 = zwei Beine, 1 = Raketenstufe
    this.mach = false;
    this.roll = 0;        // Rest der Rolle
    this.rollDirection = 1;
    this.supersonic = false;
    this.power = 0;
    this.joints = Object.fromEntries(KEYS.map(k => [k, spring(POSES.stand[k])]));
    this.lean = spring();
    this.bank = spring();
    this.sag = spring();
    this.airbrake = spring();
    this.mask = spring();
    this.maskOpen = false;
    this.events.length = 0;
  }

  get position() { return this.group.position; }
  get tall() { return this.group.scale.x; } // Größe des Anzugs, für Kameras und Wirkungen
  get speed() { return this.velocity.length(); }

  // ---------- Modell (blickt nach -Z) ----------

  buildModel() {
    const petrol = new THREE.MeshPhysicalMaterial({ metalness: 0.75, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const bone = new THREE.MeshPhysicalMaterial({ metalness: 0.25, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161b, metalness: 0.35, roughness: 0.65 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x7d8794, metalness: 0.95, roughness: 0.32 });
    const silver = new THREE.MeshStandardMaterial({ color: 0x7d8ca6, metalness: 0.95, roughness: 0.2 });
    this.glow = new THREE.MeshBasicMaterial({ color: 0x4fb4ff });

    this.visor = new THREE.MeshBasicMaterial();
    this.materials = [petrol, bone, dark, steel, silver];
    const glow = this.glow;
    Object.assign(this, { armor: petrol, trim: bone });
    const wear = wearTexture();
    for (const material of [petrol, bone, steel, silver]) {
      material.roughnessMap = material.bumpMap = wear;
      material.bumpScale = 0.35;
      material.roughness *= 1.5;
    }
    this.visor.side = THREE.DoubleSide;
    this.nano = { nanoCore: { value: new THREE.Vector3() }, nanoFront: { value: 1000 }, nanoTint: { value: new THREE.Color() } };
    this.livery = { liveryOn: { value: 0 }, liveryMain: { value: new THREE.Color() }, liveryFire: { value: new THREE.Color() } };
    for (const material of [petrol, bone, steel, silver, glow, this.visor]) growable(material, { ...this.nano, ...this.livery });
    // Mattes Grau für Übergänge und Fugen
    const seam = new THREE.MeshStandardMaterial({ color: 0x4a4e55, metalness: 0.2, roughness: 0.9 });
    const ink = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.3, roughness: 0.7 }); // schwarze Fugen und Schächte
    const circuits = pattern('tech', [4, 3]);
    const tech = new THREE.MeshStandardMaterial({ color: 0x9aa3b4, map: circuits, bumpMap: circuits, bumpScale: 1.5, metalness: 0.7, roughness: 0.45 }); // offene Technik
    const comb = pattern('hex', [28, 16]);
    const scales = new THREE.MeshStandardMaterial({ color: 0x6e6c74, map: comb, bumpMap: comb, bumpScale: 1.2, metalness: 0.75, roughness: 0.4 }); // Schuppen
    const chalk = new THREE.MeshStandardMaterial({ color: 0xd4d8dc, roughness: 0.75 }); // aufgemalte Warnstreifen
    const rust = new THREE.MeshStandardMaterial({ color: 0x9a8574, metalness: 0.5, roughness: 0.6 }); // blankes Metall unter abgeplatztem Lack
    const slate = new THREE.MeshStandardMaterial({ color: 0x4b545e, metalness: 0.7, roughness: 0.45 }); // dunkles Visier
    const pale = new THREE.MeshPhysicalMaterial({ color: 0xd9d0c0, metalness: 0.45, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 }); // helles Champagner
    for (const material of [slate, pale]) growable(material, { ...this.nano, ...this.livery });
    this.materials.push(seam, ink, tech, scales, chalk, rust, slate, pale);
    // Glatte Schale aus einem Profil [Radius, Höhe]
    const shell = (profile, depth = 1) =>
      new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(20), 32).scale(1, 1, depth);
    const band = (radius, thickness = 0.006) => new THREE.TorusGeometry(radius, thickness, 8, 36).rotateX(Math.PI / 2);
    let zone = ZONE.hip;
    let only = null;       // Teil gehört nur zu diesem Anzug oder diesen Anzügen
    let shape = null;      // eigene Körperform des Anzugs, siehe SHAPES
    let bones = {};
    let helmet = false;

    const joint = (x, y, z, parent, order) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      if (order) group.rotation.order = order;
      parent.add(group);
      return group;
    };
    const part = (geometry, material, x, y, z, parent, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = material !== glow;
      parent.add(mesh);
      // Dunkle Teile sind der Unteranzug, alles andere ist Panzerung
      if (material !== dark || helmet) this.pieces.push({ mesh, zone, only });
      else this.under.push({ mesh, zone, only });
      return mesh;
    };
    // Panzerplatte mit gebrochenen Kanten aus einem Umriss
    const plate = (points, depth = 0.04, bevel = 0.014) => {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -depth / 2);
    };
    const mirror = (points, s) => (s > 0 ? points : points.map(([x, y]) => [-x, y]).reverse());
    const tube = (top, bottom, height, sides = 14) => new THREE.CylinderGeometry(top, bottom, height, sides);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const ball = r => new THREE.SphereGeometry(r, 16, 12);

    // Platte auf einer Körperfläche. Ihr Netz sitzt in der eigenen Mitte, damit Greifarme sie dort fassen
    // Teile einzelner Anzüge entstehen erst, wenn jemand den Anzug braucht (siehe form)
    const seat = (geometry, material, parent) => {
      if (shape) { // verbiegt sich in den Maßen des Gelenks, an dem das Teil sitzt
        const [make, move] = [geometry, shape[Object.keys(bones).find(name => bones[name] === parent)]];
        if (move) geometry = () => warp(make(), move);
      }
      if (only && typeof geometry === 'function' && material !== dark) {
        const mesh = part(EMPTY, material, 0, 0, 0, parent);
        this.pieces.at(-1).make = geometry;
        return mesh;
      }
      if (typeof geometry === 'function') geometry = geometry();
      geometry.computeBoundingBox();
      const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
      return part(geometry.translate(-middle.x, -middle.y, -middle.z), material, middle.x, middle.y, middle.z, parent);
    };
    // Große Platten bekommen von selbst eine zweite, eingerückte Ebene; tier: 0 schaltet sie ab
    const armorOn = (face, material, parent, turn, y, points, { lift = 0.008, thick = 0.014, bevel = 0.006, tier, ...rest } = {}) => {
      const wide = i => Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]));
      const plain = [glow, dark, seam, ink, chalk].includes(material);
      const deep = plain ? { lift, thick, bevel } : { lift: lift * 1.25, thick: thick * 1.4, bevel: Math.min(bevel * 1.2, 0.009) };
      return seat(() => panel(face, points, { turn, y, ...deep, tier: tier ?? (!plain && Math.min(wide(0), wide(1)) > 0.07 ? 0.008 : 0), ...rest }), material, parent);
    };
    const pair = (face, material, parent, turn, y, points, options) => { for (const s of [-1, 1]) armorOn(face, material, parent, turn === Math.PI ? turn : s * turn, y, mirror(points, s), options); };
    const cover = (face, material, parent, low, high, lift) => seat(() => hull(face, { low, high, lift, sides: face === TORSO ? 32 : 22 }), material, parent);
    // Schmale Leiste entlang eines Linienzugs, halbe Breite w
    const strip = (line, w) => {
      const off = line.map((p, i) => {
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return [(a[1] - b[1]) / l * w, (b[0] - a[0]) / l * w];
      });
      return [...line.map(([x, y], i) => [x + off[i][0], y + off[i][1]]), ...line.map(([x, y], i) => [x - off[i][0], y - off[i][1]]).reverse()];
    };
    // Mark 50: silberne Fuge, goldener Einsatz und das kleine Licht darin, dunkel eingefasst
    const inlay = { lift: 0.013, thick: 0.004, bevel: 0.003, tier: 0 };
    const vein = (face, parent, turn, y, line, w = 0.0045) => armorOn(face, steel, parent, turn, y, strip(line, w), { lift: 0.013, thick: 0.003, bevel: 0.002, tier: 0 });
    const lamp = (face, parent, turn, y, x, size = 1, lean = 0, up = 0) => {
      const pill = k => [[-0.5, 0.55], [0, 1], [0.5, 0.55], [0.5, -0.55], [0, -1], [-0.5, -0.55]].map(([a, b]) => [x + a * k + b * k * lean, b * k]);
      armorOn(face, seam, parent, turn, y, pill(0.021 * size), { lift: 0.022 + up, thick: 0.004, bevel: 0.002 });
      armorOn(face, glow, parent, turn, y, pill(0.0145 * size), { lift: 0.027 + up, thick: 0.002, bevel: 0.0015 });
    };
    // Feine schwarze Trennfuge auf einer Platte; lift = Höhe der Platte darunter
    const crease = (face, parent, turn, y, line, lift = 0.036, w = 0.0014) => armorOn(face, ink, parent, turn, y, strip(line, w), { lift, thick: 0.001, bevel: 0.0006 });
    const creases = (face, parent, turn, y, line, lift, w) => { for (const s of [-1, 1]) crease(face, parent, s * turn, y, mirror(line, s), lift, w); };
    const flat = { lift: 0.014, thick: 0.008, bevel: 0.005, tier: 0 };  // Platte auf dem Grundkörper
    const high = { lift: 0.022, thick: 0.008, bevel: 0.004, tier: 0 };  // zweite Lage darüber
    const oval = (x, y, w, h, n = 20) => Array.from({ length: n }, (_, i) => [x + Math.cos(-i / n * Math.PI * 2) * w, y + Math.sin(-i / n * Math.PI * 2) * h]);
    // Runder Reaktor in eckiger Fassung; die Wölbung der Brust zieht vorn in die Breite, daher 0.84
    const reactor = (frame, material, y, radius) => {
      const shape = k => frame.map(([a, b]) => [a * k * 0.84, b * k]);
      armorOn(TORSO, ink, this.waist, 0, 0.455, shape(1.09), { lift: 0.036, thick: 0.003, bevel: 0.002 });
      armorOn(TORSO, material, this.waist, 0, 0.455, shape(1), { lift: 0.032, thick: 0.004, bevel: 0.003, tier: 0 });
      armorOn(TORSO, ink, this.waist, 0, 0.455, oval(0, y, radius * 0.95, radius * 1.13), { lift: 0.047, thick: 0.002, bevel: 0.001 });
      armorOn(TORSO, glow, this.waist, 0, 0.455, oval(0, y, radius * 0.84, radius), { lift: 0.05, thick: 0.002, bevel: 0.0015 });
    };
    // Viele gleiche Löcher als ein Teil
    const dots = (face, parent, turn, y, spots, size = 0.003, lift = 0.036) => seat(() => merge(spots.map(([a, b]) => panel(face, oval(a, b, size, size, 6), { turn, y, lift, thick: 0.001, bevel: 0.0005 }))), ink, parent);
    // Offene Technik: viele kleine Leitungen und Blöcke in einem Feld, als ein Teil; seed hält das Muster fest
    const guts = (face, parent, turn, y, w, h, count, seed, material = steel, lift = 0.013) => {
      const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      return seat(() => merge(Array.from({ length: Math.ceil(count / 2) }, () => {
        const [x, v, long, thin] = [(roll() - 0.5) * 2 * w, (roll() - 0.5) * 2 * h, 0.005 + roll() * 0.012, 0.0012 + roll() * 0.0016];
        const [a, b] = roll() < 0.5 ? [long, thin] : [thin, long];
        return panel(face, [[x - a, v + b], [x + a, v + b], [x + a, v - b], [x - a, v - b]], { turn, y, lift: lift + roll() * 0.003, thick: 0.002, bevel: 0.0008 });
      })), material, parent);
    };
    // Abgestoßener Lack: helle Späne entlang einer Kante
    const chips = (face, parent, turn, y, line, lift, seed, count = 16) => {
      const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      return seat(() => merge(Array.from({ length: count }, () => {
        const i = Math.floor(roll() * (line.length - 1));
        const [k, w, h] = [roll(), 0.002 + roll() * 0.007, 0.0008 + roll() * 0.0018];
        const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
        const [x, v] = [ax + (bx - ax) * k + (roll() - 0.5) * 0.004, ay + (by - ay) * k + (roll() - 0.5) * 0.004];
        const steep = Math.abs(by - ay) > Math.abs(bx - ax);
        const [a, b] = steep ? [h, w] : [w, h];
        return panel(face, [[x - a, v], [x - a * 0.2, v + b], [x + a, v + b * 0.4], [x + a * 0.5, v - b]], { turn, y, lift, thick: 0.0008, bevel: 0.0003 });
      })), rust, parent);
    };
    const wire = { lift: 0.018, thick: 0.006, bevel: 0.003, tier: 0 }; // Kupferleiste über der Technik
    const wires = (face, parent, turn, y, lines, w = 0.0055) => { for (const line of lines) pair(face, bone, parent, turn, y, strip(line, w), wire); };
    // Geschlossener Rahmen, beginnt und endet in der Mitte der ersten Kante
    const ring = (face, material, parent, turn, y, points, w, options = wire) => {
      const [a, b] = points;
      const m = k => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      return armorOn(face, material, parent, turn, y, strip([m(0.502), ...points.slice(1), a, m(0.498)], w), options);
    };
    // Unteranzug; Anzüge mit eigener Körperform bekommen darunter auch den passenden Körper
    const skin = (face, parent, options, joint) => {
      const bent = SUITS.filter(suit => SHAPES[suit.shape]?.[joint]);
      const own = only;
      if (bent.length) only = SUITS.filter(suit => !bent.includes(suit)).map(suit => suit.id);
      const mesh = part(hull(face, options), dark, 0, 0, 0, parent);
      for (const { id, shape } of bent) { only = id; part(warp(hull(face, options), SHAPES[shape][joint]), dark, 0, 0, 0, parent); }
      only = own;
      return mesh;
    };

    // Mark 1 bis 21, 23 bis 37, 49 und 85 bringen ihre Teile je Zone selbst mit, siehe fruehe.js, legion.js, spezial.js, hammer.js, sonder.js, endspiel.js und buster.js
    const leather = new THREE.MeshStandardMaterial({ color: 0x1f1915, roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xa07a3a, metalness: 0.8, roughness: 0.4 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e6ec, metalness: 0.9, roughness: 0.25 });
    const umber = new THREE.MeshStandardMaterial({ color: 0x54444a, metalness: 0.75, roughness: 0.45 });
    const gun = new THREE.MeshStandardMaterial({ color: 0x5d6064, metalness: 0.55, roughness: 0.55 }); // Grau der Hulkbuster
    const zinc = new THREE.MeshStandardMaterial({ color: 0x94979b, metalness: 0.55, roughness: 0.5 });
    this.materials.push(leather, brass, chrome, umber, gun, zinc);
    const solid = (make, material, x, y, z, parent, rx = 0, ry = 0, rz = 0) =>
      seat(() => make().applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)), material, parent);
    const kit = {
      petrol, bone, steel, silver, seam, ink, tech, slate, leather, brass, chrome, umber, gun, zinc, glow, seat, solid, merge, armorOn, pair, cover, strip, crease, creases, oval, guts, chips, mirror, tube, box, ball, shell, plate,
      torus: (r, w, turn) => new THREE.TorusGeometry(r, w, 8, 20, turn), sphere: (x, y, z) => new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(x, y, z), side: Math.PI / 2,
      place: (x, y, z, rx, ry, rz) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z),
    };
    const early = (place, joints) => {
      for (const [id, suit] of Object.entries(PARTS)) {
        only = id;
        shape = SHAPES[SUITS.find(suit => suit.id === id).shape] ?? null;
        bones = joints;
        suit[place]({ ...kit, ...joints });
      }
      shape = null;
      only = null;
    };

    // Reihenfolge: erst Neigung, dann Rollen um die Flugachse, dann Drehung
    this.body = joint(0, 1.1, 0, this.group, 'YZX');

    // Becken
    skin(PELVIS, this.body, {}, 'body');
    only = 'mark22';
    armorOn(PELVIS, petrol, this.body, 0, -0.01, [[-0.075, 0.07], [0.075, 0.07], [0.055, -0.02], [0.028, -0.115], [-0.028, -0.115], [-0.055, -0.02]], { lift: 0.012 });
    pair(PELVIS, bone, this.body, 1.35, -0.005, [[-0.06, 0.066], [0.06, 0.07], [0.055, -0.03], [0.02, -0.085], [-0.045, -0.04]], { lift: 0.01 });
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], { lift: 0.008 });
    cover(PELVIS, steel, this.body, 0.068, 0.092, 0.012); // Gürtel
    only = ['mark50', 'mark46', 'mark45', 'mark43']; // glatter Unterleib
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.012);
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], { lift: 0.013, thick: 0.008, tier: 0 });
    armorOn(PELVIS, petrol, this.body, 0, 0, [[-0.1, 0.085], [0.1, 0.085], [0.085, 0], [0.034, -0.118], [-0.034, -0.118], [-0.085, 0]], { lift: 0.016, thick: 0.008, tier: 0 });
    only = 'mark47';
    cover(PELVIS, silver, this.body, -0.11, 0.1, 0.012);
    armorOn(PELVIS, silver, this.body, 0, 0, [[-0.05, 0.05], [0.05, 0.05], [0.11, 0.088], [0.12, 0.05], [0.09, -0.02], [0.034, -0.118], [-0.034, -0.118], [-0.09, -0.02], [-0.12, 0.05], [-0.11, 0.088]], flat);
    pair(PELVIS, silver, this.body, 1.5, 0.01, [[-0.06, 0.08], [0.06, 0.08], [0.07, 0.02], [0.03, -0.06], [-0.03, -0.05], [-0.07, 0.03]], flat);
    pair(PELVIS, silver, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], flat);
    only = 'mark46';
    pair(PELVIS, bone, this.body, 1.45, 0.02, [[-0.03, 0.07], [0.02, 0.05], [0.05, 0], [0.03, -0.06], [-0.01, -0.03], [-0.04, 0.02]], flat);
    only = 'mark41'; // glatter schwarzer Schritt, das Kupfer-V des Bauchs läuft darauf aus, silberne Hüftscheiben
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.012);
    guts(PELVIS, this.body, 0, 0.05, 0.05, 0.036, 34, 11);
    wires(PELVIS, this.body, 0, 0, [[[0.102, 0.098], [0.05, -0.022], [0.034, -0.03], [0.016, -0.004], [0, -0.004]], [[0.036, 0.098], [0.056, 0.06], [0.036, 0.016]]], 0.006);
    pair(PELVIS, bone, this.body, 0, 0, strip([[0.128, 0.098], [0.098, 0.022], [0.112, 0.0], [0.15, 0.012]], 0.0085), wire);
    for (const e of [-1, 1]) {
      for (const [k, material, lift] of [[0.05, silver, 0.018], [0.036, ink, 0.029], [0.026, seam, 0.03], [0.012, ink, 0.034]]) armorOn(PELVIS, material, this.body, e * 1.5, 0.0, oval(0, 0, k, k), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
      guts(PELVIS, this.body, Math.PI + e * 0.5, 0.0, 0.07, 0.06, 26, 40 + e);
    }
    ring(PELVIS, bone, this.body, Math.PI, 0, [[-0.1, 0.08], [0.1, 0.08], [0.07, -0.05], [-0.07, -0.05]], 0.0055);
    only = 'mark40'; // blauer Keil, daneben breite blaue Hüftplatten
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.01);
    armorOn(PELVIS, petrol, this.body, 0, 0, [[-0.056, 0.075], [0.056, 0.075], [0.062, 0.03], [0.034, -0.118], [-0.034, -0.118], [-0.062, 0.03]], flat);
    pair(PELVIS, petrol, this.body, 0, 0.02, [[0.066, 0.05], [0.12, 0.09], [0.19, 0.075], [0.2, -0.02], [0.17, -0.05], [0.12, -0.012], [0.072, -0.002]], flat);
    pair(PELVIS, seam, this.body, 0, 0.02, strip([[0.074, 0.012], [0.12, 0.012], [0.168, -0.03], [0.186, -0.012]], 0.0025), { lift: 0.0365, thick: 0.001, bevel: 0.0006 });
    creases(PELVIS, this.body, 0, 0.02, [[0.08, 0.034], [0.13, 0.05], [0.16, 0.04]], 0.036);
    pair(PELVIS, bone, this.body, 0, 0.088, [[0, 0.012], [0.058, 0.012], [0.052, -0.012], [0, -0.012]], flat);
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], flat);
    only = 'mark39'; // Schuppen vorn mit goldener Schließe, weiße Taschen an den Hüften
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.01);
    armorOn(PELVIS, scales, this.body, 0, 0, [[-0.1, 0.09], [0.1, 0.09], [0.096, 0.04], [0.036, -0.116], [-0.036, -0.116], [-0.096, 0.04]], flat);
    armorOn(PELVIS, bone, this.body, 0, 0.085, [[-0.05, 0.01], [-0.014, 0.0], [0.014, 0.0], [0.05, 0.01], [0.044, -0.004], [0.016, -0.012], [0.01, -0.028], [-0.01, -0.028], [-0.016, -0.012], [-0.044, -0.004]], high);
    pair(PELVIS, ink, this.body, 0, 0.045, [[0.066, 0.016], [0.076, 0.004], [0.066, -0.018], [0.056, -0.004]], { lift: 0.036, thick: 0.001, bevel: 0.0008 });
    for (const e of [-1, 1]) {
      armorOn(PELVIS, petrol, this.body, e * 1.6, -0.01, [[-0.055, 0.1], [0.055, 0.1], [0.066, 0.02], [0.05, -0.09], [-0.05, -0.09], [-0.066, 0.02]], { lift: 0.022, thick: 0.024, bevel: 0.009, tier: 0 });
      armorOn(PELVIS, scales, this.body, e * 1.75, -0.02, mirror([[-0.024, 0.07], [0.036, 0.07], [0.04, 0.01], [0.03, -0.055], [-0.02, -0.055]], e), { lift: 0.056, thick: 0.004, bevel: 0.002, tier: 0 });
      armorOn(PELVIS, ink, this.body, e * 1.18, 0.0, [[-0.004, 0.05], [0.004, 0.05], [0.004, -0.03], [-0.004, -0.03]], { lift: 0.0715, thick: 0.001, bevel: 0.0008 });
    }
    pair(PELVIS, scales, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], flat);
    only = 'mark38'; // schwerer Schritt, darüber eine breite Hüftschale mit Kerbe
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.01);
    armorOn(PELVIS, petrol, this.body, 0, 0, [[-0.1, 0.05], [0.1, 0.05], [0.086, 0.0], [0.04, -0.118], [-0.04, -0.118], [-0.086, 0.0]], flat);
    pair(PELVIS, petrol, this.body, 0, 0.052, [[0, 0.036], [0.1, 0.036], [0.124, 0.052], [0.3, 0.052], [0.3, -0.03], [0.2, -0.04], [0.15, -0.012], [0.09, -0.022], [0, -0.022]], { ...high, thick: 0.012 });
    creases(PELVIS, this.body, 0, 0.052, [[0.102, 0.034], [0.112, 0.016], [0.142, 0.012], [0.138, -0.01]], 0.0505, 0.002);
    chips(PELVIS, this.body, 0, 0.052, [[-0.26, 0.048], [-0.12, 0.046], [-0.1, 0.03], [0.1, 0.03], [0.12, 0.046], [0.26, 0.048]], 0.0505, 301, 24);
    chips(PELVIS, this.body, 0, 0, [[0.08, 0.0], [0.038, -0.11], [-0.038, -0.11], [-0.08, 0.0]], 0.036, 303);
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], flat);
    only = 'mark42'; // goldener Schritt, seitlich Rot mit runder Hüftscheibe
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.012);
    armorOn(PELVIS, bone, this.body, 0, 0, [[-0.066, 0.088], [0.066, 0.088], [0.08, 0.03], [0.034, -0.118], [-0.034, -0.118], [-0.08, 0.03]], flat);
    creases(PELVIS, this.body, 0, 0, [[0.05, 0.08], [0.036, 0.03], [0.044, -0.04]]);
    pair(PELVIS, silver, this.body, 0, 0, strip([[0.078, 0.084], [0.092, 0.03], [0.05, -0.09]], 0.006), { ...flat, lift: 0.015 });
    pair(PELVIS, bone, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], flat);
    for (const e of [-1, 1]) for (const [k, material, lift] of [[0.05, petrol, 0.018], [0.036, ink, 0.0395], [0.033, petrol, 0.031], [0.02, ink, 0.0485], [0.0175, petrol, 0.038]]) armorOn(PELVIS, material, this.body, e * 1.5, 0.0, oval(0, 0, k, k), { lift, thick: material === ink ? 0.001 : 0.004, bevel: 0.0015, tier: 0 });
    pair(PELVIS, silver, this.body, 2.1, 0.05, [[-0.03, 0.03], [0.02, 0.04], [0.03, -0.01], [-0.016, -0.03]], flat);
    only = 'mark43'; // roter Gürtel mit Schrägen
    armorOn(PELVIS, petrol, this.body, 0, 0.06, [[-0.13, 0.036], [-0.07, 0.036], [0.07, 0.036], [0.13, 0.036], [0.15, -0.03], [0.12, -0.05], [0.082, 0.002], [-0.082, 0.002], [-0.12, -0.05], [-0.15, -0.03]], high);
    only = 'mark45';
    creases(PELVIS, this.body, 0, 0, [[0.05, 0.02], [0.075, -0.02], [0.03, -0.1]], 0.036);
    pair(PELVIS, bone, this.body, 0.85, -0.01, [[-0.02, 0.02], [0.03, 0.05], [0.045, 0.02], [0.008, -0.05], [-0.004, -0.05]], high);
    only = 'mark50'; // die goldenen Spitzen laufen von der Taille herunter
    pair(PELVIS, bone, this.body, 0.84, 0.03, [[-0.012, 0.068], [0.024, 0.068], [0.002, 0.026], [-0.028, -0.07], [-0.028, 0]], { lift: 0.02, thick: 0.008, bevel: 0.003, tier: 0 });

    early('hips', { body: this.body });
    // Taille und Brust
    zone = ZONE.chest;
    this.waist = joint(0, 0.1, 0, this.body);
    skin(TORSO, this.waist, { sides: 36, step: 0.03 }, 'waist');
    part(ball(0.146), dark, 0, 0, 0, this.waist).scale.z = 0.68; // schließt die Taille beim Beugen
    for (let i = 0; i < 6; i++) armorOn(TORSO, i % 2 ? steel : bone, this.waist, Math.PI, 0.56 - i * 0.088, [[-0.02, 0.032], [0.02, 0.032], [0.014, -0.034], [-0.014, -0.034]], { lift: 0.008, thick: 0.012, bevel: 0.005 });
    only = [...MARKS, 'mark40'];
    cover(TORSO, petrol, this.waist, 0.572, 0.618, 0.012); // Kragen

    only = null;
    // Magnetkern: runde, glatte Leuchtlinse in schmaler Fassung, Farbe kommt aus der Einstellung Licht.
    // Sitzt am Piloten, nicht an der Panzerung
    this.core = joint(0, 0.46, -0.235, this.waist);
    {
      const rim = new THREE.MeshStandardMaterial({ color: 0x6b7078, metalness: 0.85, roughness: 0.35 });
      this.materials.push(rim);
      this.coreGlow = new THREE.MeshBasicMaterial();
      this.coreDeep = new THREE.MeshBasicMaterial(); // dunklerer Rand der Linse
      const add = (geometry, material, z) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.z = z;
        this.core.add(mesh);
      };
      const disc = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 48).rotateX(Math.PI / 2);
      add(disc(0.066, 0.05), rim, -0.0135);
      add(new THREE.TorusGeometry(0.061, 0.0065, 10, 48), rim, -0.039);
      add(disc(0.056, 0.004), this.coreDeep, -0.04);
      add(new THREE.SphereGeometry(0.044, 40, 20).scale(1, 1, 0.28), this.coreGlow, -0.041);
    }

    // Mark 22: einzelne, gestaffelte Platten über dunklem Unterbau
    only = 'mark22';
    cover(TORSO, petrol, this.waist, 0.572, 0.618, 0.012);
    // Brust: untere Lage, darauf der große Brustmuskel, außen die silberne Flanke
    pair(TORSO, petrol, this.waist, 0, 0.46, [[0.008, 0.115], [0.06, 0.135], [0.135, 0.125], [0.172, 0.07], [0.176, -0.02], [0.135, -0.085], [0.06, -0.1], [0.008, -0.078]], { lift: 0.014, thick: 0.02, bevel: 0.008, tier: 0.012, rim: 0.016 });
    pair(TORSO, bone, this.waist, 0, 0.45, [[0.186, 0.085], [0.225, 0.06], [0.238, -0.03], [0.205, -0.135], [0.15, -0.155], [0.18, -0.08], [0.192, 0]], { lift: 0.006, thick: 0.016 });
    pair(TORSO, bone, this.waist, 0, 0.565, [[0.05, 0.03], [0.066, 0.038], [0.16, -0.012], [0.155, -0.03]], { lift: 0.022, thick: 0.014, bevel: 0.004 });
    pair(TORSO, petrol, this.waist, 0, 0.332, [[0.006, 0.026], [0.06, 0.008], [0.132, 0.022], [0.142, -0.022], [0.075, -0.034], [0.006, -0.018]], { lift: 0.008, thick: 0.014, bevel: 0.005 });
    // Eckiger Reaktor in tiefer Fassung: der runde Kern steckt dahinter
    armorOn(TORSO, petrol, this.waist, 0, 0.462, [[-0.075, 0.03], [-0.055, 0.052], [0.055, 0.052], [0.075, 0.03], [0.062, -0.035], [0.035, -0.055], [-0.035, -0.055], [-0.062, -0.035]], { lift: 0.026, thick: 0.016, tier: 0 });
    armorOn(TORSO, glow, this.waist, 0, 0.462, [[-0.034, 0.014], [-0.028, 0.02], [0.028, 0.02], [0.034, 0.014], [0.034, -0.014], [0.028, -0.02], [-0.028, -0.02], [-0.034, -0.014]], { lift: 0.066, thick: 0.002, bevel: 0.002 });
    for (const e of [-1, 1]) armorOn(TORSO, bone, this.waist, 0, 0.462 + e * 0.028, [[-0.044, -0.006], [-0.038, 0.006], [0.038, 0.006], [0.044, -0.006]].map(([x, y]) => [x, y * e]), { lift: 0.052, thick: 0.012, bevel: 0.003 });
    pair(TORSO, bone, this.waist, 0, 0.462, [[0.037, 0.022], [0.046, 0.018], [0.046, -0.018], [0.037, -0.022]], { lift: 0.052, thick: 0.012, bevel: 0.003 });
    for (let i = 0; i < 4; i++) { // Bauch: vier Reihen, nach unten schmaler, daneben die schrägen Flanken
      const w = 0.078 - i * 0.006;
      pair(TORSO, petrol, this.waist, 0, 0.262 - i * 0.068, [[0.004, 0.028], [w * 0.8, 0.03], [w, 0.002], [w * 0.84, -0.029], [0.004, -0.031]], { lift: 0.008, thick: 0.015, bevel: 0.006, tier: 0.006, rim: 0.006 });
      pair(TORSO, i % 2 ? bone : petrol, this.waist, 0, 0.255 - i * 0.068, [[w + 0.016, 0.026], [w + 0.08, 0.046], [w + 0.075, -0.014], [w + 0.01, -0.03]], { lift: 0.004, thick: 0.014, bevel: 0.006, tier: 0 });
    }
    pair(TORSO, petrol, this.waist, 1.75, 0.32, [[-0.03, 0.09], [0.05, 0.1], [0.045, -0.1], [-0.02, -0.12]], { lift: 0.006, thick: 0.014 });
    pair(TORSO, petrol, this.waist, Math.PI, 0.43, [[0.032, 0.14], [0.1, 0.15], [0.175, 0.09], [0.17, -0.03], [0.11, -0.15], [0.04, -0.19]], { lift: 0.012, thick: 0.02, bevel: 0.008, tier: 0.012, rim: 0.016 });
    pair(TORSO, petrol, this.waist, Math.PI, 0.17, [[0.03, 0.05], [0.12, 0.08], [0.11, -0.07], [0.03, -0.09]], { lift: 0.006, thick: 0.014 });

    only = null;
    // Mark 50: glatter Panzer mit silbernen Fugen und goldenen Einsätzen, in jedem sitzt ein kleines Licht
    only = 'mark47';
    cover(TORSO, silver, this.waist, -0.01, 0.42, 0.012);
    cover(TORSO, petrol, this.waist, 0.4, 0.585, 0.013);
    only = ['mark50', 'mark46', 'mark45', 'mark43'];
    cover(TORSO, petrol, this.waist, -0.01, 0.585, 0.012);
    only = 'mark50';
    armorOn(TORSO, petrol, this.waist, 0, 0.455, [[-0.13, 0.125], [0.13, 0.125], [0.19, 0.08], [0.2, 0], [0.165, -0.06], [0.085, -0.11], [-0.085, -0.11], [-0.165, -0.06], [-0.2, 0], [-0.19, 0.08]], { lift: 0.014, thick: 0.014, bevel: 0.009, tier: 0 });
    pair(TORSO, petrol, this.waist, 0, 0.55, [[0.008, 0.022], [0.12, 0.03], [0.1, 0.008], [0.03, -0.03], [0.012, -0.034]], { lift: 0.032, thick: 0.005, bevel: 0.003, tier: 0 });
    for (let i = 0; i < 2; i++) pair(TORSO, seam, this.waist, 0, 0.455, strip([[0.15 - i * 0.012, 0.1], [0.172 - i * 0.012, 0.066], [0.18 - i * 0.012, 0.002], [0.148 - i * 0.012, -0.052]], 0.0013), { lift: 0.0465, thick: 0.001, bevel: 0.0006 });
    // Reaktor: Sechseck, oben breit und leicht eingezogen, unten schmal
    const heart = k => [[-0.0345, 0.04], [0, 0.035], [0.0345, 0.04], [0.0505, 0.019], [0.016, -0.04], [-0.016, -0.04], [-0.0505, 0.019]].map(([x, y]) => [x * k * 0.84, y * k]); // die Wölbung zieht vorn in die Breite
    armorOn(TORSO, seam, this.waist, 0, 0.455, heart(1.2), { lift: 0.038, thick: 0.005, bevel: 0.003 });
    armorOn(TORSO, steel, this.waist, 0, 0.455, heart(1.12), { lift: 0.036, thick: 0.007, bevel: 0.002, tier: 0, holes: [heart(0.96).reverse()] });
    armorOn(TORSO, glow, this.waist, 0, 0.455, heart(0.99), { lift: 0.05, thick: 0.001, bevel: 0.001 });
    // Rippen: goldener Einsatz unter der Brust, sein Arm läuft nach außen oben, dahinter rote Lamellen
    pair(TORSO, seam, this.waist, 0, 0.335, [[0.078, 0], [0.108, 0.054], [0.215, 0.079], [0.24, 0.07], [0.234, 0.042], [0.184, 0.026], [0.167, -0.002], [0.147, -0.038], [0.112, -0.055], [0.079, -0.028]], { lift: 0.016, thick: 0.009, bevel: 0.004 });
    pair(TORSO, bone, this.waist, 0, 0.335, [[0.085, -0.002], [0.112, 0.046], [0.215, 0.071], [0.232, 0.064], [0.226, 0.05], [0.178, 0.032], [0.16, 0.003], [0.142, -0.032], [0.112, -0.047], [0.086, -0.024]], { lift: 0.019, thick: 0.007, bevel: 0.003, tier: 0 });
    pair(TORSO, seam, this.waist, 0, 0.335, strip([[0.094, -0.022], [0.094, -0.002], [0.116, 0.034], [0.17, 0.046]], 0.0014), { lift: 0.036, thick: 0.001, bevel: 0.0006 });
    pair(TORSO, seam, this.waist, 0, 0.335, strip([[0.112, -0.036], [0.136, -0.026], [0.15, 0.004], [0.172, 0.036]], 0.0014), { lift: 0.036, thick: 0.001, bevel: 0.0006 });
    for (const s of [-1, 1]) lamp(TORSO, this.waist, 0, 0.323, s * 0.116, 1.1, s * 0.3, 0.012);
    for (let i = 0; i < 4; i++) pair(TORSO, petrol, this.waist, 1.3, 0.385 - i * 0.028, [[-0.04 + i * 0.004, -0.012], [-0.03, 0.004], [0.03, 0.026], [0.046, 0.02], [0.046, 0.006], [-0.02, -0.02]], { lift: 0.018, thick: 0.012, bevel: 0.006, tier: 0 });
    // Bauch: Silberbögen, in der Mitte flach, an den Flanken in Stufen nach oben; die dritte Fuge ist nur eine Kante
    for (const [y, w, thick] of [[0.222, 0.044, 0.0055], [0.174, 0.046, 0.0055], [0.105, 0.05, 0], [0.03, 0.052, 0.006]]) {
      const side = [[w, 0], [w + 0.018, 0.012], [w + 0.036, 0.044], [w + 0.062, 0.058], [w + 0.082, 0.088], [w + 0.13, 0.108]];
      if (thick) armorOn(TORSO, steel, this.waist, 0, y, [[-w - 0.004, 0.006], [w + 0.004, 0.006], [w - 0.008, -thick], [-w + 0.008, -thick]], { lift: 0.017, thick: 0.004, bevel: 0.002, tier: 0 });
      else armorOn(TORSO, seam, this.waist, 0, y, strip([[-w, 0], [w, 0]], 0.0018), { lift: 0.017, thick: 0.002, bevel: 0.001 });
      for (const s of [-1, 1]) vein(TORSO, this.waist, 0, y, mirror(side, s), thick ? 0.0038 : 0.0026);
    }
    for (const [low, high, w] of [[0.234, 0.34, 0.05], [0.186, 0.214, 0.045], [0.112, 0.166, 0.05], [0.042, 0.1, 0.052]]) armorOn(TORSO, petrol, this.waist, 0, (low + high) / 2, [[-w - 0.004, (high - low) / 2], [w + 0.004, (high - low) / 2], [w - 0.006, (low - high) / 2], [-w + 0.006, (low - high) / 2]], { lift: 0.012, thick: 0.006, bevel: 0.004, tier: 0 });
    // Taille: goldener Einsatz mit Licht, ein schmales Band zieht sich an der Flanke hoch
    pair(TORSO, bone, this.waist, 0.88, 0.062, [[-0.048, -0.007], [-0.018, 0.046], [0.018, 0.06], [0.04, 0.097], [0.098, 0.19], [0.116, 0.194], [0.062, 0.105], [0.046, 0.08], [0.03, 0.03], [0.043, -0.011], [0.012, -0.052], [-0.014, -0.052]], { lift: 0.018, thick: 0.007, bevel: 0.003, tier: 0 });
    pair(TORSO, seam, this.waist, 0.88, 0.062, strip([[-0.01, -0.044], [-0.038, -0.006], [-0.013, 0.036], [0.018, 0.05]], 0.0014), { lift: 0.034, thick: 0.001, bevel: 0.0006 });
    pair(TORSO, seam, this.waist, 0.88, 0.062, strip([[0.01, -0.044], [0.032, -0.011], [0.02, 0.026]], 0.0014), { lift: 0.034, thick: 0.001, bevel: 0.0006 });
    for (const s of [-1, 1]) lamp(TORSO, this.waist, s * 0.88, 0.062, 0, 1.1, -s * 0.25, 0.012);
    // Rücken: Schulterblätter, dazwischen zwei Goldspangen
    pair(TORSO, petrol, this.waist, Math.PI, 0.43, [[0.03, 0.13], [0.1, 0.145], [0.175, 0.09], [0.17, -0.03], [0.1, -0.14], [0.034, -0.17]], { lift: 0.013, thick: 0.012, bevel: 0.008, tier: 0 });
    pair(TORSO, bone, this.waist, Math.PI, 0.4, [[0.05, 0.1], [0.066, 0.1], [0.12, 0.02], [0.074, -0.12], [0.06, -0.12], [0.098, 0.02]], { lift: 0.03, thick: 0.005, bevel: 0.003, tier: 0 });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) vein(TORSO, this.waist, Math.PI, 0.2 - i * 0.06, mirror([[0.03, -0.01], [0.07, 0], [0.13, 0.045]], s));

    only = null;
    // Mark 47: rote Brust in Feldern um den Reaktor, darunter alles silbern
    only = 'mark47';
    armorOn(TORSO, petrol, this.waist, 0, 0.455, [[-0.045, 0.125], [0.045, 0.125], [0.16, 0.115], [0.215, 0.05], [0.225, 0.01], [0.15, -0.055], [0.062, -0.108], [0.045, -0.128], [-0.045, -0.128], [-0.062, -0.108], [-0.15, -0.055], [-0.225, 0.01], [-0.215, 0.05], [-0.16, 0.115]], flat);
    reactor([[-0.044, 0.034], [0.044, 0.034], [0.054, 0.021], [0.029, -0.034], [-0.029, -0.034], [-0.054, 0.021]], silver, 0.002, 0.032);
    creases(TORSO, this.waist, 0, 0.455, [[0.042, 0.032], [0.075, 0.075], [0.15, 0.108]]);
    creases(TORSO, this.waist, 0, 0.455, [[0.025, -0.036], [0.048, -0.076], [0.058, -0.106]]);
    creases(TORSO, this.waist, 0, 0.455, [[0.13, 0.06], [0.16, 0.005], [0.172, -0.036]]);
    creases(TORSO, this.waist, 0, 0.455, [[0.02, 0.118], [0.048, 0.1], [0.06, 0.06]]);
    pair(TORSO, seam, this.waist, 0, 0.455, [[0.098, 0.104], [0.13, 0.112], [0.142, 0.09], [0.118, 0.084]], { lift: 0.036, thick: 0.002, bevel: 0.001 });
    pair(TORSO, bone, this.waist, 0, 0.455, [[0.118, 0.076], [0.15, 0.084], [0.168, 0.074], [0.158, 0.064], [0.12, 0.066]], high);
    // goldene Träger über die Schulter
    pair(TORSO, bone, this.waist, 0.86, 0.572, [[-0.052, 0.024], [0.03, 0.044], [0.075, 0.036], [0.085, 0.008], [0.03, -0.028], [-0.03, -0.044], [-0.05, -0.036], [-0.02, -0.012]], high);
    creases(TORSO, this.waist, 0.86, 0.572, [[0.03, 0.04], [0.018, 0.012], [0.03, 0.002], [0.028, -0.024]], 0.044);
    // Rippenflügel mit zwei runden Anschlüssen
    pair(TORSO, silver, this.waist, 0, 0.325, [[0.088, 0.024], [0.13, 0.046], [0.21, 0.092], [0.27, 0.108], [0.31, 0.09], [0.3, -0.05], [0.24, -0.082], [0.128, -0.09], [0.118, -0.03]], flat);
    creases(TORSO, this.waist, 0, 0.325, [[0.122, -0.014], [0.17, 0.004], [0.3, 0.04]]);
    creases(TORSO, this.waist, 0, 0.325, [[0.126, -0.046], [0.2, -0.03], [0.3, -0.002]]);
    for (const s of [-1, 1]) for (const [x, y, k] of [[0.16, 0.034, 0.013], [0.215, 0.054, 0.016]]) {
      armorOn(TORSO, seam, this.waist, 0, 0.325, oval(s * x, y, k, k, 14), { lift: 0.036, thick: 0.002, bevel: 0.001 });
      armorOn(TORSO, silver, this.waist, 0, 0.325, oval(s * x, y, k * 0.74, k * 0.74, 14), { lift: 0.031, thick: 0.002, bevel: 0.0015, tier: 0 });
    }
    // Bauch: fünf silberne Glieder, jedes liegt über dem nächsten
    for (const [i, y] of [0.03, 0.1, 0.15, 0.198, 0.262].entries()) {
      const h = i === 4 ? 0.06 : i === 0 ? 0.05 : 0.036;
      armorOn(TORSO, silver, this.waist, 0, y, [[-0.1, h + 0.024], [-0.045, h - 0.004], [0.045, h - 0.004], [0.1, h + 0.024], [0.108, 0], [0.046, -0.026], [-0.046, -0.026], [-0.108, 0]], { ...flat, lift: 0.012 + i * 0.0016 });
      if (i < 4) armorOn(TORSO, seam, this.waist, 0, y, [[-0.024, 0.006], [0.024, 0.006], [0.02, 0.002], [-0.02, 0.002]], { lift: 0.036 + i * 0.002, thick: 0.001, bevel: 0.0006 });
      creases(TORSO, this.waist, 0, y, [[0.118, 0.034], [0.15, 0.008], [0.2, 0.03]], 0.0145, 0.0018);
    }
    for (const s of [-1, 1]) lamp(TORSO, this.waist, s * 0.86, 0.03, 0, 0.8, -s * 0.4);

    // Mark 46: rot, goldene Rippenspangen, gezackte Goldstreifen an den Flanken, dazwischen Lichter
    only = 'mark46';
    armorOn(TORSO, petrol, this.waist, 0, 0.455, [[-0.13, 0.125], [0.13, 0.125], [0.2, 0.07], [0.21, 0], [0.165, -0.055], [0.085, -0.085], [0.05, -0.06], [-0.05, -0.06], [-0.085, -0.085], [-0.165, -0.055], [-0.21, 0], [-0.2, 0.07]], flat);
    reactor([[-0.044, 0.03], [0.044, 0.03], [0.055, 0.014], [0.034, -0.045], [-0.034, -0.045], [-0.055, 0.014]], steel, 0.003, 0.028);
    creases(TORSO, this.waist, 0, 0.455, [[0.045, 0.026], [0.1, 0.075], [0.17, 0.09]]);
    creases(TORSO, this.waist, 0, 0.455, [[0.12, 0.08], [0.17, 0.05], [0.18, -0.01], [0.15, -0.05]]);
    pair(TORSO, bone, this.waist, 0, 0.455, [[0.112, 0.084], [0.158, 0.098], [0.17, 0.086], [0.132, 0.064]], high);
    pair(TORSO, silver, this.waist, 0, 0.44, [[0.155, -0.008], [0.225, 0.032], [0.235, 0.004], [0.168, -0.038]], high);
    pair(TORSO, bone, this.waist, 0.98, 0.575, [[-0.06, -0.03], [-0.05, -0.046], [-0.018, -0.022], [0.006, 0.014], [0.05, 0.02], [0.046, 0.042], [-0.008, 0.038], [-0.034, -0.004]], high);
    for (const s of [-1, 1]) lamp(TORSO, this.waist, s * 0.98, 0.55, s * 0.012, 0.75, 0, 0.014);
    pair(TORSO, seam, this.waist, 0, 0.36, [[0.082, 0.022], [0.15, 0.034], [0.23, 0.066], [0.3, 0.05], [0.31, -0.05], [0.2, -0.04], [0.09, -0.066]], { lift: 0.016, thick: 0.008, bevel: 0.004 });
    pair(TORSO, bone, this.waist, 0, 0.36, [[0.09, 0.016], [0.15, 0.028], [0.225, 0.058], [0.232, 0.044], [0.22, 0.006], [0.3, 0.002], [0.306, -0.04], [0.2, -0.032], [0.098, -0.056]], { ...flat, lift: 0.018 });
    creases(TORSO, this.waist, 0, 0.36, [[0.1, -0.03], [0.2, -0.008], [0.29, -0.014]], 0.04);
    pair(TORSO, steel, this.waist, 0, 0.36, [[0.138, 0.018], [0.178, 0.028], [0.176, 0.0], [0.142, -0.008]], { lift: 0.03, thick: 0.002, bevel: 0.0015, tier: 0 });
    creases(TORSO, this.waist, 0, 0.36, [[0.146, 0.004], [0.17, 0.01], [0.17, 0.018], [0.147, 0.012], [0.146, 0.004]], 0.0435, 0.001);
    for (const s of [-1, 1]) lamp(TORSO, this.waist, 0, 0.386, s * 0.2, 0.9, 0, 0.018);
    pair(TORSO, silver, this.waist, 0, 0.3, [[0.086, 0.024], [0.112, 0.03], [0.122, 0], [0.1, -0.02], [0.084, -0.006]], high);
    for (const s of [-1, 1]) lamp(TORSO, this.waist, 0, 0.304, s * 0.102, 0.8, 0, 0.018);
    pair(TORSO, petrol, this.waist, 0, 0.272, [[0.13, 0.03], [0.2, 0.046], [0.3, 0.036], [0.29, -0.03], [0.2, -0.018], [0.132, -0.03]], flat);
    // Mitte: glatte rote Bahn mit quer laufenden Fugen
    armorOn(TORSO, petrol, this.waist, 0, 0.19, [[-0.05, 0.2], [0.05, 0.2], [0.078, 0.12], [0.07, 0.08], [0.062, -0.13], [0.052, -0.18], [-0.052, -0.18], [-0.062, -0.13], [-0.07, 0.08], [-0.078, 0.12]], { ...flat, lift: 0.015 });
    for (const y of [0.262, 0.196, 0.12, 0.072]) crease(TORSO, this.waist, 0, y, [[-0.068, 0.014], [-0.046, 0], [0.046, 0], [0.068, 0.014]], 0.038);
    // gezackter Goldstreifen, außen silberne Zähne
    for (let i = 0; i < 4; i++) {
      const y = 0.232 - i * 0.05;
      pair(TORSO, bone, this.waist, 0, y, [[0.118, 0.036], [0.146, 0.03], [0.134, 0.008], [0.154, -0.006], [0.15, -0.024], [0.122, -0.018], [0.108, 0.004]], { ...flat, thick: 0.006 });
      pair(TORSO, steel, this.waist, 0, y, [[0.15, 0.024], [0.168, 0.022], [0.206, 0.004], [0.202, -0.004], [0.166, 0.006], [0.142, 0.01]], { lift: 0.013, thick: 0.004, bevel: 0.002, tier: 0 });
      pair(TORSO, petrol, this.waist, 0, y, [[0.078, 0.022], [0.112, 0.03], [0.102, 0.004], [0.114, -0.016], [0.076, -0.022]], flat);
    }
    pair(TORSO, silver, this.waist, 0, 0.045, [[0.112, 0.026], [0.146, 0.032], [0.156, 0], [0.14, -0.03], [0.114, -0.014]], flat);
    for (const s of [-1, 1]) lamp(TORSO, this.waist, 0, 0.048, s * 0.133, 1, 0, 0.012);

    // Mark 45: große goldene Rahmen um offene Rippen, silberner Kragen, gestapelte Goldglieder am Bauch
    only = 'mark45';
    armorOn(TORSO, petrol, this.waist, 0, 0.455, [[-0.12, 0.125], [0.12, 0.125], [0.2, 0.085], [0.15, 0.03], [0.1, -0.015], [0.085, -0.065], [0.115, -0.13], [0.062, -0.13], [0.052, -0.112], [-0.052, -0.112], [-0.062, -0.13], [-0.115, -0.13], [-0.085, -0.065], [-0.1, -0.015], [-0.15, 0.03], [-0.2, 0.085]], flat);
    reactor([[-0.03, 0.047], [0.03, 0.047], [0.053, 0.014], [0.025, -0.047], [-0.025, -0.047], [-0.053, 0.014]], steel, 0.002, 0.029);
    armorOn(TORSO, silver, this.waist, 0, 0.58, [[-0.125, 0.03], [-0.06, 0.008], [-0.022, -0.002], [0, 0.004], [0.022, -0.002], [0.06, 0.008], [0.125, 0.03], [0.13, 0.008], [0.07, -0.018], [0.026, -0.036], [-0.026, -0.036], [-0.07, -0.018], [-0.13, 0.008]], high);
    pair(TORSO, bone, this.waist, 0.98, 0.585, [[-0.06, -0.01], [-0.03, 0.022], [0.03, 0.036], [0.064, 0.012], [0.03, 0.008], [0.004, -0.006], [-0.03, -0.024]], high);
    creases(TORSO, this.waist, 0, 0.455, [[0.045, 0.09], [0.12, 0.05], [0.15, 0.04]]);
    const frame = [[0.262, 0.105], [0.21, 0.075], [0.155, 0.026], [0.108, -0.016], [0.095, -0.068], [0.122, -0.14], [0.152, -0.182], [0.176, -0.15], [0.158, -0.125], [0.126, -0.074], [0.138, -0.034], [0.18, -0.012], [0.25, 0.034]];
    pair(TORSO, bone, this.waist, 0, 0.455, frame, { ...flat, lift: 0.016 });
    creases(TORSO, this.waist, 0, 0.455, [[0.236, 0.07], [0.174, 0.018], [0.13, -0.014], [0.12, -0.034]], 0.0385);
    pair(TORSO, silver, this.waist, 0, 0.455, strip([[0.28, 0.02], [0.2, -0.018], [0.15, -0.04], [0.137, -0.074], [0.168, -0.124], [0.2, -0.13], [0.28, -0.08]], 0.0085), { ...flat, lift: 0.015 });
    pair(TORSO, seam, this.waist, 0, 0.455, [[0.275, 0.008], [0.2, -0.028], [0.158, -0.046], [0.148, -0.074], [0.172, -0.114], [0.2, -0.12], [0.275, -0.07]], { lift: 0.012, thick: 0.003, bevel: 0.002 });
    pair(TORSO, petrol, this.waist, 0, 0.455, [[0.27, -0.02], [0.2, -0.052], [0.17, -0.06], [0.182, -0.098], [0.21, -0.106], [0.27, -0.066]], { lift: 0.012, thick: 0.004, bevel: 0.003, tier: 0 });
    for (const s of [-1, 1]) dots(TORSO, this.waist, 0, 0.3, [0, 1, 2, 3, 4, 5, 6].map(i => [s * (0.226 + (i % 3) * 0.018 + (i > 2 ? 0.008 : 0)), 0.03 - Math.floor(i / 3) * 0.016 + (i % 3) * 0.006]), 0.0036, 0.0145);
    // Bauch: silberner Schlitz, darunter rote Glieder, außen drei goldene Bögen mit silberner Kante
    armorOn(TORSO, steel, this.waist, 0, 0.332, [[-0.05, 0.004], [-0.04, 0.011], [0.04, 0.011], [0.05, 0.004], [0.048, -0.008], [-0.048, -0.008]], { lift: 0.018, thick: 0.004, bevel: 0.002, tier: 0 });
    for (const x of [-0.016, 0.016]) crease(TORSO, this.waist, 0, 0.332, [[x, 0.008], [x, -0.005]], 0.032, 0.001);
    for (const [low, high2] of [[0.25, 0.32], [0.165, 0.243], [0.092, 0.158], [0.028, 0.085]]) {
      const [m, h] = [(low + high2) / 2, (high2 - low) / 2];
      armorOn(TORSO, petrol, this.waist, 0, m, [[-0.058, h], [0.058, h], [0.062, 0], [0.05, -h], [-0.05, -h], [-0.062, 0]], flat);
      crease(TORSO, this.waist, 0, m, [[-0.034, -h * 0.2], [-0.026, h * 0.2], [0.026, h * 0.2], [0.034, -h * 0.2]]);
    }
    for (const y of [0.246, 0.176, 0.102]) {
      pair(TORSO, bone, this.waist, 0, y, [[0.07, 0.04], [0.1, 0.034], [0.094, 0.004], [0.076, -0.044], [0.098, -0.04], [0.124, -0.012], [0.128, 0.02], [0.108, 0.046], [0.072, 0.054]].reverse(), { ...flat, thick: 0.007 });
      pair(TORSO, steel, this.waist, 0, y, strip([[0.066, 0.046], [0.07, 0.01], [0.072, -0.03]], 0.003), { lift: 0.016, thick: 0.006, bevel: 0.002, tier: 0 });
    }
    armorOn(TORSO, steel, this.waist, 0, 0.022, strip([[-0.082, 0.05], [-0.062, 0.006], [-0.046, 0], [0.046, 0], [0.062, 0.006], [0.082, 0.05]], 0.003), { lift: 0.016, thick: 0.004, bevel: 0.002, tier: 0 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      armorOn(TORSO, steel, this.waist, 0, 0.25 - i * 0.064, oval(s * (0.168 + i * 0.004), 0, 0.009, 0.014, 6), { lift: 0.013, thick: 0.004, bevel: 0.002, tier: 0 });
      armorOn(TORSO, seam, this.waist, 0, 0.25 - i * 0.064, oval(s * (0.168 + i * 0.004), 0, 0.005, 0.009, 6), { lift: 0.025, thick: 0.001, bevel: 0.0006 });
      crease(TORSO, this.waist, 0, 0.25 - i * 0.064, mirror([[0.134, 0.03], [0.17, 0.028], [0.215, -0.012], [0.28, -0.02]], s), 0.0145);
    }

    // Mark 43: nach unten schmal zulaufende Brust, runder Reaktor, goldene Seitenrahmen, am Bauch Goldglieder mit Stahlkolben
    only = 'mark43';
    armorOn(TORSO, petrol, this.waist, 0, 0.455, [[-0.06, 0.13], [-0.03, 0.118], [0.03, 0.118], [0.06, 0.13], [0.15, 0.125], [0.225, 0.09], [0.18, 0.03], [0.118, -0.045], [0.1, -0.122], [-0.1, -0.122], [-0.118, -0.045], [-0.18, 0.03], [-0.225, 0.09], [-0.15, 0.125]], { ...flat, thick: 0.01 });
    for (const [k, material, lift] of [[1.2, steel, 0.036], [1.06, ink, 0.0455], [1, glow, 0.049]]) armorOn(TORSO, material, this.waist, 0, 0.455, oval(0, 0, 0.0305 * k, 0.036 * k, 24), { lift: material === steel ? 0.032 : lift, thick: 0.003, bevel: 0.002, tier: 0 });
    creases(TORSO, this.waist, 0, 0.455, [[0.045, 0.012], [0.085, 0.055], [0.075, 0.085], [0.1, 0.122]], 0.0395);
    creases(TORSO, this.waist, 0, 0.455, [[0.045, -0.014], [0.11, -0.03]], 0.0395);
    creases(TORSO, this.waist, 0, 0.455, [[0.06, 0.12], [0.05, 0.096], [0, 0.092]], 0.0395);
    pair(TORSO, bone, this.waist, 0.98, 0.585, [[-0.06, -0.01], [-0.03, 0.022], [0.03, 0.036], [0.064, 0.012], [0.03, 0.008], [0.004, -0.006], [-0.03, -0.024]], high);
    pair(TORSO, bone, this.waist, 0, 0.455, strip([[0.29, 0.012], [0.222, -0.006], [0.162, -0.036], [0.138, -0.075], [0.134, -0.128], [0.15, -0.15]], 0.0125), { ...flat, lift: 0.016 });
    creases(TORSO, this.waist, 0, 0.455, [[0.22, -0.006], [0.162, -0.036], [0.138, -0.075], [0.134, -0.126]], 0.0385);
    pair(TORSO, silver, this.waist, 0, 0.455, strip([[0.285, -0.014], [0.222, -0.028], [0.178, -0.052], [0.158, -0.082], [0.156, -0.13]], 0.007), { ...flat, lift: 0.015 });
    pair(TORSO, ink, this.waist, 0, 0.455, [[0.285, -0.022], [0.222, -0.036], [0.184, -0.058], [0.166, -0.084], [0.164, -0.13], [0.2, -0.155], [0.28, -0.15]], { lift: 0.012, thick: 0.003, bevel: 0.002 });
    pair(TORSO, petrol, this.waist, 0, 0.455, [[0.275, -0.05], [0.225, -0.056], [0.192, -0.074], [0.182, -0.1], [0.19, -0.13], [0.215, -0.142], [0.275, -0.13]], { lift: 0.012, thick: 0.006, bevel: 0.004, tier: 0 });
    pair(TORSO, petrol, this.waist, 0, 0.3, [[0.1, 0.036], [0.122, 0.028], [0.17, -0.02], [0.3, -0.04], [0.3, -0.075], [0.18, -0.055], [0.15, -0.038]], { ...flat, lift: 0.017 });
    for (const [low, high2] of [[0.262, 0.326], [0.196, 0.256], [0.128, 0.19], [0.05, 0.122]]) {
      const [m, h] = [(low + high2) / 2, (high2 - low) / 2];
      armorOn(TORSO, petrol, this.waist, 0, m, [[-0.086, h + 0.008], [-0.05, h - 0.002], [0.05, h - 0.002], [0.086, h + 0.008], [0.08, -h + 0.01], [0.046, -h], [-0.046, -h], [-0.08, -h + 0.01]], flat);
    }
    for (const [i, y] of [0.262, 0.202, 0.142, 0.082].entries()) {
      pair(TORSO, bone, this.waist, 0, y, [[0.092, 0.03], [0.112, 0.04], [0.158, 0.004], [0.15, -0.016], [0.128, -0.012], [0.096, 0.004]], flat);
      pair(TORSO, steel, this.waist, 0, y, strip([[0.086, -0.012], [0.112, -0.006], [0.128, -0.022], [0.166, 0.006]], 0.0055), { ...flat, lift: 0.017 });
      if (i) for (const s of [-1, 1]) armorOn(TORSO, steel, this.waist, 0, y, oval(s * 0.172, 0.01, 0.011, 0.012, 10), { ...flat, lift: 0.018 });
    }

    // Rücken der drei: Schulterblätter und Lendenplatten
    // Mark 40: blaue Brust mit grauem Joch, zwei Schienen rahmen den schmalen hohen Reaktor
    only = 'mark40';
    cover(TORSO, petrol, this.waist, -0.01, 0.6, 0.012);
    pair(TORSO, petrol, this.waist, 0, 0.42, [[0.024, 0.084], [0.07, 0.056], [0.12, 0.082], [0.2, 0.086], [0.236, 0.05], [0.17, -0.02], [0.112, -0.1], [0.024, -0.112]], { ...flat, thick: 0.012, bevel: 0.007 });
    creases(TORSO, this.waist, 0, 0.42, [[0.196, 0.076], [0.176, 0.046], [0.128, 0.0], [0.142, -0.05]], 0.0435);
    pair(TORSO, seam, this.waist, 0, 0.42, strip([[0.222, 0.04], [0.186, 0.04], [0.142, -0.004], [0.152, -0.03]], 0.002), { lift: 0.0435, thick: 0.001, bevel: 0.0006 });
    pair(TORSO, bone, this.waist, 0, 0.5, [[0.018, 0.07], [0.05, 0.09], [0.1, 0.1], [0.13, 0.07], [0.074, 0.034], [0.1, 0.016], [0.206, 0.018], [0.2, 0.006], [0.12, -0.004], [0.066, -0.03], [0.03, -0.014], [0.018, 0.01]], { ...flat, lift: 0.018 });
    pair(TORSO, petrol, this.waist, 0, 0.53, [[0.09, 0.0], [0.15, 0.042], [0.22, 0.05], [0.23, 0.006], [0.12, -0.008]], flat);
    pair(TORSO, ink, this.waist, 0, 0.584, [[0.07, 0.014], [0.13, 0.018], [0.14, -0.012], [0.094, -0.014]], { lift: 0.036, thick: 0.002, bevel: 0.001 });
    armorOn(TORSO, ink, this.waist, 0, 0.43, [[-0.022, 0.11], [0.022, 0.11], [0.016, -0.09], [-0.016, -0.09]], { lift: 0.02, thick: 0.004, bevel: 0.002 });
    pair(TORSO, bone, this.waist, 0, 0.43, [[0.016, 0.14], [0.03, 0.12], [0.033, 0.02], [0.019, -0.116], [0.013, -0.116], [0.014, 0.02]], { lift: 0.032, thick: 0.01, bevel: 0.004, tier: 0 });
    armorOn(TORSO, glow, this.waist, 0, 0.44, [[-0.0145, 0.03], [0.0145, 0.03], [0.0125, -0.04], [-0.0125, -0.04]], { lift: 0.034, thick: 0.003, bevel: 0.0015 });
    // Graue Streben von der Achsel zur Taille, dahinter die blaue Flanke
    pair(TORSO, bone, this.waist, 0, 0.3, [[0.24, 0.14], [0.25, 0.11], [0.17, 0.03], [0.14, -0.04], [0.112, -0.06], [0.1, -0.02], [0.116, 0.022]], { ...flat, lift: 0.018 });
    pair(TORSO, petrol, this.waist, 0, 0.3, [[0.262, 0.1], [0.33, 0.1], [0.33, -0.05], [0.24, -0.08], [0.158, -0.05], [0.184, 0.026]], { ...flat, thick: 0.012 });
    creases(TORSO, this.waist, 0, 0.3, [[0.21, 0.02], [0.25, 0.0], [0.27, -0.04]], 0.0435);
    for (let i = 0; i < 5; i++) {
      const [y, w] = [0.268 - i * 0.056, 0.088 - i * 0.004];
      armorOn(TORSO, bone, this.waist, 0, y, [[-w, 0.024], [w, 0.024], [w - 0.012, -0.026], [-w + 0.012, -0.026]], { ...flat, thick: 0.006 });
      armorOn(TORSO, ink, this.waist, 0, y - 0.014, [[-w + 0.03, 0.005], [w - 0.03, 0.005], [w - 0.022, -0.005], [-w + 0.022, -0.005]], { lift: 0.033, thick: 0.001, bevel: 0.0008 });
      if (i) pair(TORSO, petrol, this.waist, 0, y, [[w + 0.004, 0.02], [w + 0.034, 0.034], [0.3, 0.03], [0.3, -0.018], [w + 0.03, -0.014], [w - 0.004, -0.026]], flat);
    }
    pair(TORSO, petrol, this.waist, Math.PI, 0.45, [[0.03, 0.11], [0.1, 0.125], [0.175, 0.08], [0.17, -0.02], [0.1, -0.12], [0.034, -0.15]], flat);
    for (let i = 0; i < 3; i++) pair(TORSO, i === 1 ? bone : petrol, this.waist, Math.PI, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], flat);

    // Mark 39: weißer Raumanzug, Brust und Bauch aus dunklen Schuppen, Taschen am Kragen und Rucksack
    only = 'mark39';
    cover(TORSO, petrol, this.waist, -0.01, 0.6, 0.011);
    armorOn(TORSO, scales, this.waist, 0, 0.44, [[-0.03, 0.056], [0.03, 0.056], [0.08, 0.104], [0.17, 0.106], [0.2, 0.05], [0.176, -0.02], [0.1, -0.09], [0.06, -0.094], [0.04, -0.074], [-0.04, -0.074], [-0.06, -0.094], [-0.1, -0.09], [-0.176, -0.02], [-0.2, 0.05], [-0.17, 0.106], [-0.08, 0.104]], { ...flat, thick: 0.012, bevel: 0.007 });
    armorOn(TORSO, petrol, this.waist, 0, 0.545, [[-0.15, 0.05], [-0.06, 0.02], [0.06, 0.02], [0.15, 0.05], [0.16, 0.014], [0.08, -0.018], [0.028, -0.05], [0.014, -0.07], [-0.014, -0.07], [-0.028, -0.05], [-0.08, -0.018], [-0.16, 0.014]], { ...high, lift: 0.028 });
    for (const [k, material, lift] of [[1.16, seam, 0.04], [1, glow, 0.046]]) armorOn(TORSO, material, this.waist, 0, 0.43, [[-0.034, 0.028], [0.034, 0.028], [0.037, 0.02], [0.016, -0.028], [-0.016, -0.028], [-0.037, 0.02]].map(p => p.map(v => v * k)), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
    pair(TORSO, petrol, this.waist, 0, 0.47, [[0.206, 0.07], [0.25, 0.06], [0.24, -0.02], [0.212, -0.056], [0.196, -0.03], [0.214, 0.02]], high);
    pair(TORSO, petrol, this.waist, 0, 0.36, [[0.26, 0.1], [0.27, 0.05], [0.13, -0.044], [0.07, -0.03], [0.11, -0.012], [0.19, 0.052]], high);
    pair(TORSO, ink, this.waist, 0, 0.36, [[0.234, 0.066], [0.236, 0.052], [0.166, 0.002], [0.17, 0.018]], { lift: 0.0445, thick: 0.001, bevel: 0.0008 });
    armorOn(TORSO, bone, this.waist, 0, 0.342, [[-0.058, -0.01], [-0.034, 0.014], [0.034, 0.014], [0.058, -0.01]], flat);
    pair(TORSO, scales, this.waist, 0, 0.33, [[0.24, 0.04], [0.33, 0.07], [0.33, -0.04], [0.22, -0.02]], flat);
    // Bauch: Schuppen in weichen, durchhängenden Falten
    for (let i = 0; i < 6; i++) {
      const [y, w] = [0.292 - i * 0.052, 0.108 - Math.abs(i - 3) * 0.003];
      armorOn(TORSO, scales, this.waist, 0, y, [[-w, 0.034], [-0.05, 0.02], [0.05, 0.02], [w, 0.034], [w, -0.016], [0.05, -0.036], [-0.05, -0.036], [-w, -0.016]], { lift: i % 2 ? 0.015 : 0.02, thick: 0.01, bevel: 0.009, tier: 0 });
    }
    for (let i = 0; i < 4; i++) {
      pair(TORSO, petrol, this.waist, 0, 0.245 - i * 0.0715, [[0.112, 0.02], [0.16, 0.026], [0.3, 0.03], [0.3, -0.022], [0.16, -0.028], [0.118, -0.02]], { ...flat, lift: 0.02 });
      creases(TORSO, this.waist, 0, 0.245 - i * 0.0715, [[0.16, 0.016], [0.166, 0], [0.16, -0.018]], 0.043);
    }
    for (const e of [-1, 1]) { // Taschen auf den Schultern, eckig und dick, mit dunklem Schlitz
      part(plate([[-0.05, -0.05], [0.036, -0.062], [0.058, -0.02], [0.05, 0.05], [-0.034, 0.058], [-0.056, 0.02]], 0.05, 0.012).rotateX(-0.95), petrol, e * 0.142, 0.602, -0.06, this.waist, 0, e * -0.35, e * -0.24);
      part(box(0.06, 0.008, 0.022), ink, e * 0.148, 0.594, -0.135, this.waist, 0.4, e * -0.35, e * -0.24);
      part(box(0.09, 0.3, 0.075), petrol, e * 0.075, 0.42, 0.235, this.waist, 0.06, 0, e * 0.05);
      part(box(0.064, 0.2, 0.012), scales, e * 0.078, 0.42, 0.276, this.waist, 0.06, 0, e * 0.05);
      part(tube(0.026, 0.034, 0.05), seam, e * 0.07, 0.25, 0.23, this.waist);
    }

    // Mark 38: Lastenheber. Der Helm steckt tief in einem eckigen Bügel, der Rumpf ist ein einziger schwerer Kessel
    only = 'mark38';
    cover(TORSO, petrol, this.waist, -0.01, 0.6, 0.01);
    armorOn(TORSO, petrol, this.waist, 0, 0.42, [[-0.17, 0.12], [0.17, 0.12], [0.25, 0.07], [0.25, -0.05], [0.2, -0.13], [0.11, -0.17], [-0.11, -0.17], [-0.2, -0.13], [-0.25, -0.05], [-0.25, 0.07]], { ...flat, thick: 0.016, bevel: 0.009 });
    armorOn(TORSO, ink, this.waist, 0, 0.44, [[-0.045, 0.02], [0.045, 0.02], [0.049, 0], [0.041, -0.02], [-0.041, -0.02], [-0.049, 0]], { lift: 0.0495, thick: 0.002, bevel: 0.001 });
    armorOn(TORSO, glow, this.waist, 0, 0.44, [[-0.038, 0.014], [0.038, 0.014], [0.041, 0], [0.034, -0.014], [-0.034, -0.014], [-0.041, 0]], { lift: 0.0525, thick: 0.003, bevel: 0.0015 });
    // Plattenfugen: Stufe über dem Reaktor, Naht um den Kessel, Klappe an der Seite
    creases(TORSO, this.waist, 0, 0.44, [[0.0, 0.036], [0.058, 0.036], [0.072, 0.004], [0.1, -0.006], [0.16, 0.008], [0.235, 0.012]], 0.0505, 0.0022);
    creases(TORSO, this.waist, 0, 0.36, [[0.0, -0.062], [0.05, -0.062], [0.09, -0.044], [0.15, -0.032], [0.22, 0.016]], 0.0505, 0.0022);
    creases(TORSO, this.waist, 0, 0.44, [[0.12, 0.092], [0.114, 0.04], [0.134, 0.03]], 0.0505);
    creases(TORSO, this.waist, 0, 0.4, [[0.18, 0.05], [0.184, 0.0], [0.164, -0.05]], 0.0505);
    for (const [line, seed] of [[[[-0.24, 0.066], [-0.17, 0.114], [0.17, 0.114], [0.24, 0.066]], 311], [[[-0.24, -0.05], [-0.195, -0.124], [-0.108, -0.163], [0.108, -0.163], [0.195, -0.124], [0.24, -0.05]], 313], [[[-0.16, 0.028], [-0.074, 0.026], [-0.058, 0.058], [0.058, 0.058], [0.074, 0.026], [0.16, 0.028]], 317]]) chips(TORSO, this.waist, 0, 0.42, line, 0.0503, seed, 34);
    // Haltegriffe mit Pfeilen und Typenschild
    pair(TORSO, ink, this.waist, 0, 0.512, [[0.062, 0.018], [0.074, 0.018], [0.074, -0.014], [0.062, -0.014]], { lift: 0.0495, thick: 0.002, bevel: 0.001 });
    pair(TORSO, ink, this.waist, 0, 0.512, [[0.1, 0.022], [0.112, 0.022], [0.112, -0.01], [0.1, -0.01]], { lift: 0.0495, thick: 0.002, bevel: 0.001 });
    for (const x of [0.068, 0.106]) pair(TORSO, petrol, this.waist, 0, 0.512, [[x - 0.003, 0.014], [x + 0.003, 0.014], [x + 0.003, -0.008], [x - 0.003, -0.008]], { lift: 0.046, thick: 0.005, bevel: 0.002, tier: 0 });
    pair(TORSO, chalk, this.waist, 0, 0.49, strip([[0.06, 0.0], [0.068, -0.008], [0.076, 0.0]], 0.0016), { lift: 0.0505, thick: 0.001, bevel: 0.0005 });
    pair(TORSO, chalk, this.waist, 0, 0.494, strip([[0.098, 0.0], [0.106, -0.008], [0.114, 0.0]], 0.0016), { lift: 0.0505, thick: 0.001, bevel: 0.0005 });
    ring(TORSO, chalk, this.waist, 0, 0.494, [[-0.034, 0.009], [0.034, 0.009], [0.034, -0.009], [-0.034, -0.009]], 0.0013, { lift: 0.0505, thick: 0.001, bevel: 0.0005 });
    for (const [x, w] of [[-0.02, 0.007], [-0.004, 0.006], [0.015, 0.011]]) armorOn(TORSO, chalk, this.waist, 0, 0.494, [[x - w, 0.004], [x + w, 0.004], [x + w, -0.004], [x - w, -0.004]], { lift: 0.0505, thick: 0.001, bevel: 0.0005 });
    // Bauch: ein glattes Rohr mit einem einzigen, vorn abgesetzten Reif
    cover(TORSO, ink, this.waist, 0.2, 0.25, 0.006);
    armorOn(TORSO, petrol, this.waist, 0, 0.15, [[-0.2, 0.064], [-0.09, 0.064], [-0.076, 0.052], [0.076, 0.052], [0.09, 0.064], [0.2, 0.064], [0.2, -0.05], [-0.2, -0.05]], { ...flat, thick: 0.01 });
    crease(TORSO, this.waist, 0, 0.15, [[-0.19, 0.004], [-0.1, 0.004], [-0.084, -0.012], [0.084, -0.012], [0.1, 0.004], [0.19, 0.004]], 0.0385, 0.002);
    chips(TORSO, this.waist, 0, 0.15, [[-0.18, 0.058], [-0.09, 0.058], [-0.076, 0.046], [0.076, 0.046], [0.09, 0.058], [0.18, 0.058]], 0.0383, 331, 22);
    cover(TORSO, petrol, this.waist, -0.01, 0.08, 0.018);
    pair(TORSO, petrol, this.waist, 0, 0.32, [[0.27, 0.12], [0.36, 0.12], [0.36, -0.12], [0.22, -0.12], [0.216, -0.05], [0.264, 0.02]], flat);
    // Rücken mit Antriebskasten
    pair(TORSO, petrol, this.waist, Math.PI, 0.4, [[0.01, 0.16], [0.14, 0.17], [0.2, 0.08], [0.18, -0.1], [0.1, -0.2], [0.01, -0.22]], { ...flat, thick: 0.02, bevel: 0.009 });
    for (let i = 0; i < 5; i++) pair(TORSO, ink, this.waist, Math.PI, 0.46 - i * 0.026, [[0.05, 0.005], [0.13, 0.005], [0.126, -0.005], [0.05, -0.005]], { lift: 0.055, thick: 0.002, bevel: 0.001 });
    // Bügel: außen blau, innen Stahl mit zwei Pfosten neben dem Helm, oben Schienenblöcke
    const arch = (w, top, low, t, cut) => [[-w, low], [-w, top - cut], [-w + cut, top], [w - cut, top], [w, top - cut], [w, low], [w - t, low], [w - t, top - cut - t * 0.4], [w - cut - t * 0.4, top - t], [-w + cut + t * 0.4, top - t], [-w + t, top - cut - t * 0.4], [-w + t, low]];
    part(plate(arch(0.155, 0.78, 0.5, 0.03, 0.06), 0.13, 0.008), petrol, 0, 0, 0.01, this.waist);
    part(plate(arch(0.127, 0.752, 0.5, 0.02, 0.05), 0.15, 0.005), bone, 0, 0, 0.0, this.waist);
    part(plate([[-0.115, 0.5], [-0.115, 0.7], [-0.06, 0.735], [0.06, 0.735], [0.115, 0.7], [0.115, 0.5]], 0.02, 0.004), petrol, 0, 0, 0.07, this.waist);
    for (const e of [-1, 1]) {
      part(box(0.012, 0.075, 0.006), ink, e * 0.143, 0.62, -0.066, this.waist);
      part(plate([[-0.026, -0.05], [0.026, -0.05], [0.03, 0.03], [0.014, 0.055], [-0.026, 0.04]], 0.05, 0.008), petrol, e * 0.15, 0.53, -0.05, this.waist, -0.1, e * -0.25);
      part(box(0.05, 0.016, 0.1), steel, e * 0.068, 0.795, 0.02, this.waist);
      for (let i = 0; i < 5; i++) part(box(0.044, 0.018, 0.011), bone, e * 0.068, 0.81, -0.022 + i * 0.021, this.waist);
      part(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI).rotateY(Math.PI / 2), seam, e * 0.17, 0.6, 0.05, this.waist, 0.4);
    }

    // Mark 41: dünnes Kupfergerippe, dazwischen liegt die Technik offen
    only = 'mark41';
    cover(TORSO, tech, this.waist, -0.01, 0.618, 0.01);
    for (const [turn, y, w, h, count, seed] of [[0, 0.47, 0.2, 0.09, 90, 3], [0, 0.18, 0.11, 0.17, 90, 7], [1.15, 0.33, 0.1, 0.14, 70, 5], [-1.15, 0.33, 0.1, 0.14, 70, 9], [Math.PI, 0.42, 0.18, 0.13, 90, 13], [Math.PI, 0.14, 0.12, 0.12, 60, 17]]) {
      guts(TORSO, this.waist, turn, y, w, h, count, seed);
      guts(TORSO, this.waist, turn, y, w, h, count >> 1, seed + 100, silver);
    }
    // Reaktor: große weiße Scheibe, vier Kupferblöcke halten sie
    for (const [k, material, lift] of [[0.05, ink, 0.03], [0.045, seam, 0.036], [0.038, glow, 0.043]]) armorOn(TORSO, material, this.waist, 0, 0.455, oval(0, 0, k * 0.88, k * 1.05, 24), { lift, thick: 0.004, bevel: 0.002, tier: 0 });
    const block = { lift: 0.028, thick: 0.01, bevel: 0.004, tier: 0 };
    armorOn(TORSO, bone, this.waist, 0, 0.455, [[-0.03, 0.098], [-0.012, 0.098], [-0.012, 0.074], [0.012, 0.074], [0.012, 0.098], [0.03, 0.098], [0.036, 0.05], [0.022, 0.056], [-0.022, 0.056], [-0.036, 0.05]], block);
    armorOn(TORSO, bone, this.waist, 0, 0.455, [[-0.03, -0.05], [-0.018, -0.056], [0.018, -0.056], [0.03, -0.05], [0.026, -0.09], [0.01, -0.092], [0.01, -0.07], [-0.01, -0.07], [-0.01, -0.092], [-0.026, -0.09]], block);
    pair(TORSO, bone, this.waist, 0, 0.455, [[0.048, 0.01], [0.074, 0.012], [0.088, -0.03], [0.066, -0.052], [0.052, -0.05], [0.058, -0.028], [0.046, -0.018]], block);
    wires(TORSO, this.waist, 0, 0.455, [
      [[0.076, 0.0], [0.15, 0.034], [0.19, 0.034], [0.23, 0.02]],                             // Arm vom Reaktor nach außen
      [[0.034, 0.066], [0.07, 0.106], [0.16, 0.12], [0.17, 0.098], [0.092, 0.05], [0.066, 0.056]], // oberes Brustfeld
      [[0.236, -0.004], [0.15, -0.05], [0.06, -0.106], [0, -0.106]],                           // Brustkante, ein flaches V
      [[0.1, 0.108], [0.112, 0.15]], [[0.046, 0.1], [0.052, 0.15]],
    ], 0.0065);
    // Rippenbogen, dahinter gezackte Leiterbahnen
    wires(TORSO, this.waist, 0, 0, [[[0.088, 0.354], [0.122, 0.31], [0.136, 0.25], [0.13, 0.17]], [[0.142, 0.18], [0.132, 0.1], [0.108, 0.04], [0.09, 0.0]]], 0.0075);
    wires(TORSO, this.waist, 0, 0, [0.372, 0.33, 0.288, 0.246, 0.204].map((y, i) => [[0.132 + (i ? 0.004 : -0.02), y - 0.03], [0.168, y - 0.03], [0.182, y - 0.012], [0.224, y - 0.012], [0.238, y + 0.008], [0.3, y + 0.008]]), 0.0038);
    // Bauch: Kupferspangen, dazwischen sechseckige schwarze Glieder mit zwei Nieten
    for (const [i, y] of [0.342, 0.276, 0.208, 0.14, 0.072].entries()) {
      const w = [0.112, 0.128, 0.13, 0.13, 0.116][i];
      armorOn(TORSO, bone, this.waist, 0, y, strip([[-w, 0.022], [-0.054, 0.0], [0.054, 0.0], [w, 0.022]], i === 4 ? 0.0085 : 0.006), { ...wire, lift: 0.021 });
      armorOn(TORSO, petrol, this.waist, 0, y - 0.034, [[-0.04, 0.026], [0.04, 0.026], [0.056, 0], [0.04, -0.026], [-0.04, -0.026], [-0.056, 0]], flat);
      if (i < 4) wires(TORSO, this.waist, 0, y, [[[0.046, -0.004], [0.066, -0.034], [0.046, -0.064]]], 0.0032);
      for (const e of [-1, 1]) armorOn(TORSO, bone, this.waist, 0, y - 0.024, oval(e * 0.018, 0, 0.0048, 0.0048, 8), { lift: 0.028, thick: 0.004, bevel: 0.0015, tier: 0 });
      crease(TORSO, this.waist, 0, y - 0.042, [[-0.03, 0.004], [-0.012, -0.004], [0.012, -0.004], [0.03, 0.004]], 0.0295);
    }
    // Rücken: Wirbelsäule und Schulterblätter als Rahmen
    for (let i = 0; i < 7; i++) armorOn(TORSO, bone, this.waist, Math.PI, 0.5 - i * 0.07, [[-0.022, 0.018], [0.022, 0.018], [0.014, -0.02], [-0.014, -0.02]], wire);
    for (const e of [-1, 1]) ring(TORSO, bone, this.waist, Math.PI, 0.44, mirror([[0.046, 0.1], [0.15, 0.09], [0.18, 0.0], [0.11, -0.1], [0.05, -0.12]], e), 0.006);
    for (let i = 0; i < 3; i++) wires(TORSO, this.waist, Math.PI, 0.24 - i * 0.07, [[[0.03, 0], [0.07, 0.026], [0.13, 0.034]]], 0.005);
    armorOn(TORSO, bone, this.waist, 0, 0.6, [[-0.05, 0.008], [0.05, 0.008], [0.044, -0.008], [-0.044, -0.008]], wire);
    // Mark 42: goldener Rumpf, Rot nur an Rippen, Taille und Kragen; runder Reaktor im Goldring, Stahlscheiben an der Flanke
    only = 'mark42';
    cover(TORSO, bone, this.waist, -0.01, 0.585, 0.012);
    armorOn(TORSO, bone, this.waist, 0, 0.455, [[-0.1, 0.108], [0.1, 0.108], [0.172, 0.112], [0.226, 0.07], [0.196, 0.024], [0.142, -0.03], [0.118, -0.128], [-0.118, -0.128], [-0.142, -0.03], [-0.196, 0.024], [-0.226, 0.07], [-0.172, 0.112]], { ...flat, thick: 0.01, bevel: 0.007 });
    for (const [k, material, lift] of [[1.36, ink, 0.0385], [1.31, bone, 0.032], [1.04, ink, 0.0465], [1, glow, 0.049]]) armorOn(TORSO, material, this.waist, 0, 0.455, oval(0, 0, 0.0305 * k, 0.038 * k, 28), { lift, thick: 0.003, bevel: 0.002, tier: 0 });
    creases(TORSO, this.waist, 0, 0.455, [[0.1, 0.108], [0.078, 0.082], [0.088, 0.05], [0.066, -0.026], [0.084, -0.05], [0.12, -0.046]], 0.0395);
    creases(TORSO, this.waist, 0, 0.455, [[0.206, 0.052], [0.15, 0.0], [0.122, -0.036]], 0.0395);
    pair(TORSO, silver, this.waist, 0, 0.455, strip([[0.1, 0.106], [0.128, 0.122], [0.146, 0.128]], 0.004), high);
    pair(TORSO, petrol, this.waist, 0, 0.455, [[0.112, 0.128], [0.15, 0.142], [0.19, 0.126], [0.166, 0.114], [0.128, 0.112]], { ...flat, lift: 0.018 });
    armorOn(TORSO, petrol, this.waist, 0, 0.575, [[-0.062, 0.02], [0.062, 0.02], [0.056, -0.008], [0.03, -0.018], [-0.03, -0.018], [-0.056, -0.008]], high);
    // Rippen: rote Seite, darin der Stahlrahmen mit Goldfeld und rotem Kern
    pair(TORSO, petrol, this.waist, 0, 0.42, [[0.236, 0.07], [0.31, 0.06], [0.33, -0.08], [0.2, -0.125], [0.126, -0.092], [0.146, 0.004], [0.198, 0.052]], { ...flat, lift: 0.012 });
    pair(TORSO, silver, this.waist, 0, 0.4, [[0.176, 0.014], [0.226, 0.06], [0.262, 0.054], [0.282, 0.006], [0.276, -0.034], [0.206, -0.084], [0.176, -0.058]], { ...flat, lift: 0.021 });
    pair(TORSO, bone, this.waist, 0, 0.4, [[0.19, 0.008], [0.226, 0.042], [0.25, 0.034], [0.264, 0.002], [0.25, -0.036], [0.208, -0.064], [0.19, -0.05]], { ...flat, lift: 0.027 });
    pair(TORSO, ink, this.waist, 0, 0.4, [[0.216, 0.0], [0.238, 0.026], [0.258, 0.0], [0.244, -0.03], [0.222, -0.026]], { lift: 0.0485, thick: 0.001, bevel: 0.0008 });
    pair(TORSO, petrol, this.waist, 0, 0.4, [[0.22, 0.0], [0.237, 0.02], [0.252, -0.002], [0.24, -0.025], [0.225, -0.022]], { lift: 0.0405, thick: 0.002, bevel: 0.0015, tier: 0 });
    // Rote Kante unter der Brust mit Nase, sie läuft als Gurt über die Rippen; darunter der rote Bogen
    armorOn(TORSO, petrol, this.waist, 0, 0.324, [[-0.12, 0.01], [-0.03, 0.01], [-0.022, 0.02], [0.022, 0.02], [0.03, 0.01], [0.12, 0.01], [0.112, -0.006], [-0.112, -0.006]], high);
    pair(TORSO, petrol, this.waist, 0, 0.324, strip([[0.112, 0.002], [0.16, -0.036], [0.212, -0.062]], 0.0095), high);
    armorOn(TORSO, petrol, this.waist, 0, 0.29, strip([[-0.098, 0.022], [-0.076, -0.01], [-0.04, -0.022], [0.04, -0.022], [0.076, -0.01], [0.098, 0.022]], 0.0052), { ...flat, lift: 0.018 });
    for (const [low, high2, w] of [[0.206, 0.262, 0.088], [0.142, 0.2, 0.074], [0.082, 0.136, 0.062], [0.02, 0.076, 0.056]]) {
      const [m, h] = [(low + high2) / 2, (high2 - low) / 2];
      armorOn(TORSO, bone, this.waist, 0, m, [[-w, h], [w, h], [w - 0.012, -h], [-w + 0.012, -h]], flat);
    }
    for (const [y, x] of [[0.112, 0.036], [0.05, 0.034]]) creases(TORSO, this.waist, 0, y, [[x - 0.02, 0.006], [x, 0.006], [x + 0.008, -0.01]]);
    // Rote Glieder laufen schräg zur Hüfte, außen begleitet von Stahlscheiben, innen von Stahlkolben
    for (const [i, [x, y]] of [[0.138, 0.262], [0.124, 0.212], [0.11, 0.16], [0.1, 0.108], [0.094, 0.054]].entries()) {
      pair(TORSO, petrol, this.waist, 0, y, [[x - 0.034, 0.012], [x + 0.006, 0.032], [x + 0.03, 0.018], [x + 0.018, -0.024], [x - 0.022, -0.034], [x - 0.038, -0.014]], flat);
      for (const e of [-1, 1]) armorOn(TORSO, silver, this.waist, 0, y, oval(e * (x + 0.038), -0.006, 0.016, 0.019, 12), { ...flat, lift: 0.016 + (i % 2) * 0.003 });
      if (i % 2 === 0) pair(TORSO, steel, this.waist, 0, y, strip([[x - 0.05, -0.03], [x - 0.034, -0.012], [x - 0.004, 0.012]], 0.0055), { ...flat, lift: 0.024 });
    }
    // Goldene Flanke in schrägen Lagen
    for (let i = 0; i < 4; i++) pair(TORSO, bone, this.waist, 0, 0.276 - i * 0.062, [[0.186 - i * 0.012, -0.012], [0.22, 0.012], [0.34, 0.044], [0.34, -0.014], [0.22, -0.046], [0.176 - i * 0.012, -0.056]], { ...flat, lift: 0.0145 });
    pair(TORSO, bone, this.waist, Math.PI, 0.45, [[0.03, 0.11], [0.1, 0.125], [0.175, 0.08], [0.17, -0.02], [0.1, -0.12], [0.034, -0.15]], flat);
    creases(TORSO, this.waist, Math.PI, 0.45, [[0.05, 0.08], [0.12, 0.05], [0.1, -0.09]]);
    for (let i = 0; i < 3; i++) pair(TORSO, i === 1 ? petrol : bone, this.waist, Math.PI, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], flat);
    only = FINE;
    pair(TORSO, petrol, this.waist, Math.PI, 0.45, [[0.03, 0.11], [0.1, 0.125], [0.175, 0.08], [0.17, -0.02], [0.1, -0.12], [0.034, -0.15]], flat);
    creases(TORSO, this.waist, Math.PI, 0.45, [[0.05, 0.08], [0.12, 0.05], [0.1, -0.09]]);
    only = ['mark46', 'mark45', 'mark43'];
    for (let i = 0; i < 3; i++) pair(TORSO, petrol, this.waist, Math.PI, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], flat);
    only = 'mark47';
    for (let i = 0; i < 3; i++) pair(TORSO, silver, this.waist, Math.PI, 0.22 - i * 0.07, [[0.026, 0.02], [0.13, 0.05], [0.135, 0], [0.026, -0.036]], flat);

    early('torso', { waist: this.waist });
    // Kopf: glatter Helm
    this.head = joint(0, 0.645, 0, this.waist, 'YXZ');
    skin(NECK, this.head, { low: -0.05, high: 0.12, step: 0.012, sides: 36 });
    // Gepanzerter Hals: der Kragen sitzt am Rumpf und reicht mit offenem V bis an den Kiefer, darüber dreht der Hals mit dem Kopf
    const collar = (face, material, parent, turn, y, points, options) => seat(panel(face, points, { turn, y, lift: 0.002, thick: 0.006, bevel: 0.003, ...options }), material, parent);
    for (const s of [-1, 1]) {
      collar(TORSO, petrol, this.waist, s * 1.5, 0.63, mirror([[-0.07, 0.036], [0.115, 0.036], [0.122, -0.012], [-0.118, -0.012], [-0.1, 0.006]], s), { lift: 0.004, thick: 0.009 });
      collar(NECK, petrol, this.head, s * 1.5, 0.04, mirror([[-0.05, 0.02], [0.07, 0.02], [0.07, -0.02], [-0.062, -0.02]], s));
    }
    collar(TORSO, petrol, this.waist, 0, 0.632, [[-0.034, 0.022], [0.034, 0.022], [0.013, -0.012], [-0.013, -0.012]], { lift: 0.002, thick: 0.004 });
    collar(NECK, steel, this.head, 0, 0.034, [[-0.036, 0.006], [0.036, 0.006], [0.034, -0.007], [-0.034, -0.007]], { lift: 0.001, thick: 0.002 });
    for (const y of [0.632, 0.65]) collar(TORSO, seam, this.waist, Math.PI, y, [[-0.026, 0.006], [0.026, 0.006], [0.024, -0.006], [-0.024, -0.006]], { lift: 0.003, thick: 0.005, bevel: 0.002 });
    // Einsatz am Halsansatz mit kleinem Licht
    only = ['mark22', 'mark50'];
    pair(TORSO, bone, this.waist, 0.95, 0.594, [[-0.05, -0.022], [0.04, -0.026], [0.034, 0.016], [0.018, 0.026], [-0.012, 0.006]], { lift: 0.013, thick: 0.005, bevel: 0.003, tier: 0 });
    pair(TORSO, glow, this.waist, 0.95, 0.594, [[-0.004, -0.014], [0.016, -0.014], [0.018, 0.002], [0.006, 0]], { lift: 0.024, thick: 0.001, bevel: 0.001 });
    only = null;
    // Pilot unter dem Helm
    this.face = joint(0, 0, 0, this.head);
    {
      const skin = new THREE.MeshStandardMaterial({ color: 0xb07a58, roughness: 0.65 });
      const hair = new THREE.MeshStandardMaterial({ color: 0x2a1d1a, roughness: 0.8 });
      const add = (geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        mesh.castShadow = true;
        this.face.add(mesh);
      };
      add(ball(0.11), skin, 0, 0.17, -0.01, 0.86, 1.14, 1);
      add(ball(0.116), hair, 0, 0.205, 0.022, 0.92, 0.98, 1);
      add(ball(0.05), hair, 0, 0.27, 0.09);
      add(new THREE.ConeGeometry(0.018, 0.045, 5), skin, 0, 0.16, -0.12);
      for (const s of [-1, 1]) {
        add(ball(0.012), dark, s * 0.036, 0.182, -0.107);
        add(box(0.036, 0.008, 0.012), hair, s * 0.037, 0.207, -0.107);
        add(ball(0.022), skin, s * 0.096, 0.165, 0, 0.5, 1, 0.8);
      }
      add(box(0.04, 0.006, 0.01), dark, 0, 0.115, -0.1);
    }
    zone = ZONE.helmet;
    helmet = true;
    // Glatter Helm mit offenem Gesichtsfeld; phi läuft um den Kopf, vorne liegt 1.5 PI
    const dome = (r, phiA, phiB, thetaA, thetaB) =>
      (orb ? halfGlobe : g => g)(helmetShape(new THREE.SphereGeometry(r, Math.max(3, Math.ceil((phiB - phiA) * 8)), Math.max(1, Math.ceil((thetaB - thetaA) * (orb ? 16 : 8))), phiA, phiB - phiA, thetaA, thetaB - thetaA), 0.155));
    const front = Math.PI * 1.5;
    const middle = 0.185;
    // Dunkle Schale, darauf liegen Maske und Helmplatten alle gleich hoch; dazwischen bleiben tiefe Fugen
    const flush = { lift: 0.001, thick: 0.007, bevel: 0.003 };
    const whole = half => [...half, ...mirror(half, -1).filter(([x]) => x)];
    let orb = false; // Hulkbuster: Scheitel als Halbkugel
    const tile = (material, parent, turn, points, options) => {
      const bend = orb ? halfGlobe : g => g;
      return seat(() => bend(panel(HELMET, points, { turn, ...flush, ...options })), material, parent);
    };
    for (orb of [false, true]) {
      only = orb ? GIANTS : SLENDER;
      part(dome(0.155, -0.5, Math.PI + 0.5, 0, Math.PI), dark, 0, middle, 0, this.head);
      part(dome(0.155, Math.PI + 0.5, Math.PI * 2 - 0.5, 0, 0.95), dark, 0, middle, 0, this.head);
      part(dome(0.155, Math.PI + 0.5, Math.PI * 2 - 0.5, 2.35, Math.PI), petrol, 0, middle, 0, this.head);
      part(dome(0.1655, 0, Math.PI * 2, 0, 0.6), petrol, 0, middle, 0, this.head);
    }
    orb = false;
    only = null;
    const shells = joint(0, middle, 0, this.head);
    // Fugen fein unterteilt, sonst tauchen lange Stücke in die Wölbung
    const fine = line => line.flatMap(([x, y], i) => {
      const [u, v] = line[i + 1] ?? [x, y];
      const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 0.008));
      return Array.from({ length: n }, (_, k) => [x + (u - x) * k / n, y + (v - y) * k / n]);
    });
    const stuff = { armor: petrol, trim: bone, steel, silver, ink, slate, pale, chrome };
    for (orb of [false, true]) for (const coat of new Set(Object.keys(MASKS).filter(id => !!BUSTER[id] === orb).map(id => stuff[MASKS[id].shell ?? 'armor']))) {
      only = Object.keys(MASKS).filter(id => !MASKS[id].round && !!BUSTER[id] === orb && stuff[MASKS[id].shell ?? 'armor'] === coat);
      // Hinterkopf: Mittelstück mit Schacht, darunter Lamellen, seitlich je zwei Platten
      tile(coat, shells, Math.PI, [[-0.026, 0.1405], [0.026, 0.1405], [0.032, 0.03], [0.02, -0.018], [-0.02, -0.018], [-0.032, 0.03]], { holes: [[[-0.01, 0.082], [0.01, 0.082], [0.013, 0.034], [0.006, 0.014], [-0.006, 0.014], [-0.013, 0.034]]] });
      tile(bone, shells, Math.PI, [[-0.0045, 0.074], [0.0045, 0.074], [0.006, 0.036], [0, 0.026], [-0.006, 0.036]], { thick: 0.002, bevel: 0.0015 });
      for (let i = 0; i < 4; i++) tile(i % 2 ? steel : bone, shells, Math.PI, [[-0.021, 0.006], [0.021, 0.006], [0.018, -0.005], [-0.018, -0.005]].map(([x, y]) => [x * (1 + i * 0.1), y - 0.034 - i * 0.02]), { thick: 0.004, bevel: 0.002 });
      for (const s of [-1, 1]) {
        tile(coat, shells, Math.PI, mirror([[0.033, 0.1405], [0.084, 0.1405], [0.09, 0.04], [0.074, 0.018], [0.036, 0.004], [0.039, 0.03]], s));
        tile(coat, shells, Math.PI, mirror([[0.034, -0.005], [0.072, 0.009], [0.09, 0.03], [0.09, -0.06], [0.066, -0.1405], [0.036, -0.112], [0.028, -0.024]], s), { holes: [0, 1, 2].map(i => mirror([[0.045, -0.026], [0.074, -0.018], [0.074, -0.026], [0.045, -0.034]].map(([x, y]) => [x, y - i * 0.02]), s)) });
        // Seite: Schläfenplatte mit Schlitz, Kieferplatte, Nackenbogen; in der Mitte die gestufte Ohrkapsel
        tile(coat, shells, s * Math.PI / 2, mirror([[-0.052, 0.1405], [0.085, 0.1405], [0.09, 0.04], [0.052, 0.022], [0.028, 0.034], [-0.022, 0.034], [-0.052, 0.012]], s), { holes: [mirror([[-0.03, 0.066], [0.05, 0.066], [0.06, 0.054], [-0.03, 0.054]], s)] });
        tile(coat, shells, s * Math.PI / 2, mirror([[-0.052, 0.003], [-0.042, 0.011], [-0.044, -0.02], [-0.026, -0.052], [0.008, -0.06], [0.03, -0.108], [-0.052, -0.1405]], s));
        tile(coat, shells, s * Math.PI / 2, mirror([[0.05, 0.013], [0.09, 0.03], [0.09, -0.06], [0.064, -0.1405], [0.038, -0.1405], [0.016, -0.06], [0.034, -0.046], [0.046, -0.02]], s));
      }
    }
    only = null;
    // Maske aus einem Stück: dreht um die Schläfen nach oben über den Helm
    this.maskHinge = joint(0, middle, 0, this.head);
    this.maskSeat = middle;
    for (const s of [-1, 1]) {
      for (const flush of [0, 0.009]) { // Mark 1 hat keine Ohrkapseln, bei den Hulkbustern liegen sie bündig
        only = flush ? GIANTS : SLENDER.filter(id => !MASKS[id].round);
        for (const [size, reach, material] of [[0.033, 0.11, steel], [0.026, 0.113, flush ? petrol : bone], [0.019, 0.1145, dark], [0.01, 0.117, steel]]) part(tube(size, size, 0.02, 20), material, s * (reach - 0.01 - flush), middle - 0.012, 0, this.head, 0, 0, Math.PI / 2);
      }
      only = null;

      // Flächenstück zwischen zwei Abständen zur Gesichtsmitte
      const patch = (r, from, to, thetaA, thetaB, material) =>
        part(dome(r, Math.min(front - s * from, front - s * to), Math.max(front - s * from, front - s * to), thetaA, thetaB), material, 0, 0, 0, this.maskHinge);
      zone = ZONE.visor;
      const width = Math.PI / 2 - 0.48;
      for (orb of [false, true]) {
        only = orb ? GIANTS : SLENDER;
        patch(0.158, 0, width, 0.92, 2.38, dark); // dunkler Grund, darin liegen Augen und Fugen
      }
      orb = false;
      only = null;
      zone = ZONE.helmet;
    }
    // Jeder Anzug hat seine eigene Maske, die Umrisse stehen in masken.js
    zone = ZONE.visor;
    for (const [id, { eye, parts, lines, crown = [] }] of Object.entries(MASKS)) {
      only = id;
      orb = !!BUSTER[id];
      const [xs, ys] = [0, 1].map(k => eye.map(p => p[k]));
      const [l, r, b, t] = [Math.min(...xs) - 0.002, Math.max(...xs) + 0.002, Math.min(...ys) - 0.002, Math.max(...ys) + 0.002];
      for (const s of [-1, 1]) {
        tile(this.visor, this.maskHinge, 0, mirror([[l, b], [l, t], [r, t], [r, b]], s), { lift: 0.0035, thick: 0.001, bevel: 0.0005 });
        for (const { on = 'armor', pair, eyes, ...options } of parts) if (pair) tile(stuff[on], this.maskHinge, 0, mirror(pair, s), eyes ? { ...options, holes: [mirror(eye, s)] } : options);
        for (const line of lines) tile(ink, this.maskHinge, 0, strip(mirror(fine(line), s), 0.001), { lift: line[0][2] ?? 0.011, thick: 0.0006, bevel: 0.0004 });
        for (const [on, from, to] of crown) part(dome(0.1668, ...[front - s * from, front - s * to].sort((a, b) => a - b), 0, 0.605), stuff[on], 0, 0, 0, this.maskHinge);
      }
      for (const { on = 'armor', whole: half, eyes, turn = 0, ...options } of parts) if (half) tile(stuff[on], turn ? shells : this.maskHinge, turn, whole(half), eyes ? { ...options, holes: [eye, mirror(eye, -1)] } : options);
    }
    only = null;
    zone = ZONE.helmet;
    helmet = false;

    // Flammen: heller Kern in farbigem Mantel
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const jacketMaterial = new THREE.MeshBasicMaterial({ color: 0x2a8fe0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    this.jet = jacketMaterial;
    const flameGeometry = new THREE.ConeGeometry(1, 1, 12, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
    // Lichthof um die Schubringe, wächst mit der Schubkraft
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = haloCanvas.height = 64;
    const haloCtx = haloCanvas.getContext('2d');
    const haloFade = haloCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    haloFade.addColorStop(0, 'rgb(255 255 255 / 1)');
    haloFade.addColorStop(0.3, 'rgb(255 255 255 / .45)');
    haloFade.addColorStop(1, 'rgb(255 255 255 / 0)');
    haloCtx.fillStyle = haloFade;
    haloCtx.fillRect(0, 0, 64, 64);
    this.haloMaterial = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(haloCanvas), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.halos = [];
    this.flames = [];
    this.quiet = [0, 0]; // 1 = Handdüse aus, weil die Hand gerade nicht nach unten oder hinten zeigt
    this.panels = [];
    const nozzle = (x, y, z, radius, parent) => {
      part(tube(radius * 0.8, radius, 0.08), steel, x, y, z, parent);
      const flame = joint(x, y - 0.04, z, parent);
      const core = new THREE.Mesh(flameGeometry, coreMaterial);
      core.scale.set(radius * 0.5, 0.55, radius * 0.5);
      const jacket = new THREE.Mesh(flameGeometry, jacketMaterial);
      jacket.scale.set(radius * 0.95, 1, radius * 0.95);
      flame.add(core, jacket);
      flame.userData = { only };
      this.flames.push(flame);
      const halo = new THREE.Sprite(this.haloMaterial);
      halo.visible = false;
      halo.position.set(x, y - 0.05, z);
      parent.add(halo);
      this.halos.push(halo);
    };
    // Kolben zwischen einem Glied und dem nächsten Gelenk
    const strut = (parent, from, child, to, radius) => {
      const unit = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
      const sleeve = new THREE.Mesh(unit, dark);
      const rod = new THREE.Mesh(unit, steel);
      parent.add(sleeve, rod);
      this.struts.push({ from: new THREE.Vector3(...from), child, to: new THREE.Vector3(...to), radius, sleeve, rod });
    };
    zone = ZONE.chest;
    // Bremsklappen: folgen geschlossen der Rückenform, oben an einem Scharnier
    const flapped = SUITS.map(suit => suit.id).filter(id => !NO_FLAPS.includes(id));
    for (const s of [-1, 1]) {
      const turn = Math.PI + s * 0.41;
      const y = 0.43;
      const lift = 0.179 - TORSO.at(turn, y, 0).z;
      const { x, z } = TORSO.at(turn, y, lift + 0.004);
      const hinge = joint(x, y, z, this.waist);
      const leaf = panel(TORSO, [[-0.034, -0.004], [0.034, -0.004], [0.03, -0.08], [0.018, -0.125], [-0.018, -0.125], [-0.03, -0.08]], { turn, y, lift, thick: 0.005, bevel: 0.003 });
      leaf.translate(-x, -y, -z);
      only = flapped.filter(id => id !== 'mark42');
      part(leaf, petrol, 0, 0, 0, hinge);
      only = 'mark42'; // sein Rücken ist golden
      part(leaf.clone(), bone, 0, 0, 0, hinge);
      only = flapped;
      const lean = Math.atan2(x, z); // Achse liegt quer zum Rücken
      part(tube(0.0045, 0.0045, 0.07, 10).rotateZ(Math.PI / 2).rotateY(lean), steel, 0, 0, 0, hinge);
      for (const e of [-0.024, 0.024]) part(tube(0.0075, 0.0075, 0.012, 12).rotateZ(Math.PI / 2).translate(e, 0, 0).rotateY(lean), ink, 0, 0, 0, hinge);
      this.panels.push({ hinge, axis: 'x', direction: -1 });
    }
    only = null;

    // Arme mit Unterarmdüsen
    this.arms = [-1, 1].map(s => {
      const shoulder = joint(s * SHOULDER[0], SHOULDER[1], 0, this.waist, 'ZXY');
      const upper = UPPER_ARM(s);
      const side = Math.PI / 2;
      // Gewölbte Schulterkappe über dem Deltamuskel
      const cap = (width, height, depth, open = 0.55) => new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI * open).scale(width, height, depth);
      zone = ZONE.arm;
      skin(upper, shoulder, {}, 'shoulder');
      const crown = joint(s * 0.01, 0.002, 0, shoulder);
      crown.rotation.z = -s * 0.3;
      only = 'mark22'; // runde Kappe mit silberner Kante, darüber eine zweite Lage, darunter der Verlauf ins Rot
      part(cap(0.094, 0.094, 0.098, 0.52), dark, s * 0.01, 0.002, 0, shoulder, 0, 0, -s * 0.42);
      armorOn(globe(0.096), petrol, crown, s * side, 0.024, mirror([[-0.09, 0], [-0.055, 0.036], [0.055, 0.036], [0.09, 0], [0.075, -0.03], [-0.075, -0.03]], s), { lift: 0.003, thick: 0.016, bevel: 0.008, tier: 0.01 });
      for (const e of [0, Math.PI]) armorOn(globe(0.096), petrol, crown, e, 0.012, [[-0.05, 0.05], [0.05, 0.05], [0.055, -0.02], [0.03, -0.045], [-0.03, -0.045], [-0.055, -0.02]], { lift: 0.004, thick: 0.014 });
      armorOn(globe(0.096), bone, crown, s * side, -0.024, mirror([[-0.12, 0.018], [-0.08, 0.014], [0.08, 0.014], [0.12, 0.018], [0.1, -0.014], [0.05, -0.034], [-0.05, -0.034], [-0.1, -0.014]], s), { lift: 0.006, thick: 0.016, bevel: 0.006, tier: 0 });
      cover(upper, petrol, shoulder, -0.31, 0, 0.008);
      armorOn(upper, petrol, shoulder, s * side, -0.2, mirror([[-0.045, 0.06], [0.045, 0.06], [0.04, -0.05], [0, -0.075], [-0.04, -0.05]], s), { lift: 0.012, thick: 0.009 });
      only = REDS;
      part(shell([[0.002, 0.092], [0.036, 0.085], [0.072, 0.06], [0.094, 0.02], [0.102, -0.03], [0.103, -0.075], [0.101, -0.098]], 1.03), petrol, 0, 0.002, 0, crown);
      only = 'mark50';
      for (let i = 0; i < 2; i++) part(band(0.1025, 0.0016), seam, 0, -0.072 + i * 0.013, 0, crown).scale.z = 1.03;
      only = 'mark47'; // silberner Oberarm, rote Kappe mit Keil
      cover(upper, silver, shoulder, -0.335, 0, 0.01);
      const crown47 = [[-0.075, 0.04], [0.075, 0.04], [0.1, -0.03], [0.045, -0.062], [0, -0.078], [-0.045, -0.062], [-0.1, -0.03]];
      armorOn(round(0.1), petrol, crown, s * side, -0.02, crown47, { lift: 0.002, thick: 0.004, bevel: 0.003, tier: 0 });
      crease(round(0.1), crown, s * side, -0.02, [[-0.07, 0.03], [-0.03, -0.014], [0.03, -0.014], [0.07, 0.03]], 0.0115);
      armorOn(upper, silver, shoulder, s * 1.2, -0.21, mirror([[-0.05, 0.075], [0.045, 0.075], [0.05, -0.02], [0.02, -0.075], [-0.04, -0.06], [-0.056, 0]], s), { ...flat, lift: 0.01, thick: 0.004 });
      crease(upper, shoulder, s * 1.2, -0.21, mirror([[-0.04, 0.05], [0, 0.03], [0.004, -0.02], [0.02, -0.06]], s), 0.025);
      armorOn(upper, seam, shoulder, s * 1.2, -0.17, oval(s * 0.026, 0, 0.012, 0.014, 12), { lift: 0.024, thick: 0.001, bevel: 0.0008 });
      armorOn(upper, silver, shoulder, s * 1.2, -0.17, oval(s * 0.026, 0, 0.008, 0.01, 12), { lift: 0.021, thick: 0.001, bevel: 0.001, tier: 0 });
      only = 'mark46'; // rote Kappe in Lagen mit silberner Kante, breites Goldband am unteren Oberarm
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      armorOn(round(0.1), petrol, crown, s * side, -0.02, [[-0.11, 0.03], [-0.05, 0.05], [0.05, 0.05], [0.11, 0.03], [0.12, -0.05], [0.05, -0.074], [-0.05, -0.074], [-0.12, -0.05]], { lift: 0.002, thick: 0.004, bevel: 0.003, tier: 0 });
      crease(round(0.1), crown, s * side, -0.02, [[-0.1, -0.01], [-0.05, 0.026], [0.03, 0.026], [0.05, -0.004], [0.1, -0.014]], 0.0115);
      armorOn(round(0.1), silver, crown, s * side, -0.092, [[-0.11, 0.016], [0.11, 0.016], [0.1, -0.006], [0.04, -0.016], [-0.04, -0.016], [-0.1, -0.006]], { lift: 0.002, thick: 0.003, bevel: 0.002, tier: 0 });
      cover(upper, bone, shoulder, -0.27, -0.2, 0.016);
      armorOn(upper, bone, shoulder, s * side, -0.2, [[-0.06, 0.05], [0.06, 0.05], [0.09, 0], [0.09, -0.03], [-0.09, -0.03], [-0.09, 0]], { lift: 0.013, thick: 0.002, bevel: 0.002, tier: 0 });
      for (const y of [-0.238, -0.25]) cover(upper, seam, shoulder, y - 0.0012, y + 0.0012, 0.0172);
      lamp(upper, shoulder, s * side, -0.166, 0, 0.8);
      for (const y of [-0.282, -0.296, -0.31]) cover(upper, seam, shoulder, y - 0.0012, y + 0.0012, 0.0112);
      only = 'mark45'; // runde Kappe, vorn ein Goldkeil, außen die silberne Gabel und Gold am Ellbogen
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      crease(round(0.1), crown, s * side, -0.02, [[-0.15, -0.012], [-0.06, -0.02], [0.06, -0.02], [0.15, -0.012]], 0.0042);
      armorOn(round(0.1), bone, crown, s * 0.3, -0.066, mirror([[-0.03, -0.03], [-0.02, 0.004], [0.006, 0.024], [0.03, 0], [0.05, -0.03]], s), { lift: 0.002, thick: 0.004, bevel: 0.003, tier: 0 });
      armorOn(upper, silver, shoulder, s * side, -0.17, mirror([[-0.07, 0.05], [-0.056, 0.05], [0.004, 0.014], [0.06, 0.05], [0.074, 0.05], [0.016, -0.004], [0.014, -0.05], [-0.012, -0.05], [-0.012, -0.004]], s), { lift: 0.011, thick: 0.003, bevel: 0.002, tier: 0 });
      armorOn(upper, bone, shoulder, s * side, -0.262, mirror([[-0.012, 0.036], [0.014, 0.036], [0.04, -0.03], [0.02, -0.05], [-0.03, -0.05], [-0.034, -0.02]], s), { lift: 0.011, thick: 0.004, bevel: 0.003, tier: 0 });
      only = 'mark40'; // große graue Kappe, darunter blauer Arm
      part(shell([[0.002, 0.1], [0.04, 0.093], [0.08, 0.066], [0.106, 0.022], [0.114, -0.03], [0.116, -0.07], [0.112, -0.086]], 1.06), petrol, 0, 0.004, 0, crown);
      armorOn(globe(0.112), bone, crown, s * side, 0.026, [[-0.13, -0.05], [-0.1, 0.05], [0.1, 0.05], [0.13, -0.05], [0.06, -0.03], [0.03, -0.07], [-0.03, -0.07], [-0.06, -0.03]], { lift: 0.008, thick: 0.013, bevel: 0.008, tier: 0 });
      armorOn(globe(0.112), ink, crown, s * side, 0.026, [[-0.003, -0.02], [0.003, -0.02], [0.003, -0.052], [-0.003, -0.052]], { lift: 0.038, thick: 0.001, bevel: 0.0008 });
      cover(upper, petrol, shoulder, -0.29, 0, 0.012);
      cover(upper, steel, shoulder, -0.335, -0.29, 0.006);
      armorOn(upper, petrol, shoulder, s * 0.8, -0.2, mirror([[-0.06, 0.07], [0, 0.085], [0.06, 0.06], [0.064, -0.05], [0.04, -0.09], [-0.05, -0.085], [-0.066, 0]], s), { ...flat, thick: 0.01 });
      crease(upper, shoulder, s * 0.8, -0.2, mirror([[0.012, 0.08], [-0.004, 0.03], [0.004, -0.08]], s), 0.0385);
      for (let i = 0; i < 3; i++) armorOn(upper, seam, shoulder, s * 0.2, -0.13 - i * 0.012, mirror(strip([[-0.012, -0.004], [0.012, 0.004]], 0.0022), s), { lift: 0.0165, thick: 0.001, bevel: 0.0005 });
      only = 'mark39'; // breite Kappe, die Schuppenplatte steht seitlich ab; schwarzer Oberarm, goldenes Gelenk
      part(shell([[0.002, 0.1], [0.04, 0.094], [0.082, 0.068], [0.108, 0.022], [0.116, -0.03], [0.117, -0.07], [0.112, -0.086]], 1.06), petrol, 0, 0.004, 0, crown);
      armorOn(round(0.112), petrol, crown, s * side, -0.075, [[-0.12, 0.09], [-0.06, 0.12], [0.06, 0.12], [0.12, 0.09], [0.11, -0.08], [0.09, -0.1], [-0.09, -0.1], [-0.11, -0.08]], { lift: 0.008, thick: 0.012, bevel: 0.007, tier: 0 });
      armorOn(round(0.112), scales, crown, s * side, -0.08, [[-0.1, 0.07], [-0.05, 0.1], [0.05, 0.1], [0.1, 0.07], [0.092, -0.07], [0.078, -0.085], [-0.078, -0.085], [-0.092, -0.07]], { lift: 0.024, thick: 0.004, bevel: 0.003, tier: 0 });
      for (const x of [-0.024, 0.024]) armorOn(round(0.112), ink, crown, s * side, -0.03, [[x, 0.02], [x + 0.009, 0], [x, -0.02], [x - 0.009, 0]], { lift: 0.039, thick: 0.001, bevel: 0.0008 });
      cover(upper, ink, shoulder, -0.27, 0, 0.009);
      for (const y of [-0.14, -0.18, -0.22]) cover(upper, seam, shoulder, y - 0.002, y + 0.002, 0.0105);
      cover(upper, bone, shoulder, -0.335, -0.26, 0.007);
      only = 'mark38'; // kantiger Schulterblock aus vier Lamellen, wuchtiger Oberarm, Stahl über dem Ellbogen
      part(ball(0.1), petrol, 0, 0, 0, crown);
      part(plate([[-0.085, -0.085], [0.05, -0.1], [0.082, -0.05], [0.082, 0.03], [0.04, 0.085], [-0.06, 0.092], [-0.09, 0.05]].map(([x, y]) => [x * s, y]), 0.15, 0.016), petrol, s * 0.018, 0.006, 0, crown);
      for (let i = 0; i < 4; i++) for (const e of [-1, 1]) {
        const w = [0.05, 0.064, 0.07, 0.066][i];
        part(plate([[-w, -0.014], [w * 0.8, -0.017], [w, -0.006], [w, 0.01], [w * 0.8, 0.016], [-w, 0.014]].map(([x, y]) => [x * s, y]), 0.016, 0.006), petrol, s * 0.022, 0.064 - i * 0.041, e * 0.098, crown);
        part(box(w * 1.5, 0.0022, 0.002), rust, s * 0.018, 0.081 - i * 0.041, e * 0.112, crown);
      }
      for (let i = 0; i < 3; i++) part(box(0.018, 0.036, 0.13), petrol, s * 0.12, 0.034 - i * 0.046, 0, crown, 0, 0, s * 0.12);
      cover(upper, petrol, shoulder, -0.27, 0, 0.012);
      cover(upper, bone, shoulder, -0.335, -0.27, 0.01);
      for (const [turn, seed] of [[s * 0.5, 341], [s * 2.4, 343]]) {
        armorOn(upper, petrol, shoulder, turn, -0.2, mirror([[-0.05, 0.05], [0.05, 0.05], [0.056, -0.03], [0.024, -0.062], [-0.04, -0.05]], s), flat);
        chips(upper, shoulder, turn, -0.2, mirror([[0.052, 0.04], [0.052, -0.03], [0.022, -0.056], [-0.038, -0.045]], s), 0.0355, seed, 12);
      }
      only = 'mark41'; // offenes Gelenk mit Kupferkrallen statt Schulterkappe
      part(ball(0.088), tech, 0, 0, 0, crown);
      cover(upper, tech, shoulder, -0.335, 0, 0.007);
      guts(globe(0.084), crown, s * side, 0.0, 0.09, 0.05, 40, 21, steel, 0);
      for (const [y, radius, arc] of [[-0.004, 0.118, 1.5], [-0.05, 0.114, 1.7]]) part(new THREE.TorusGeometry(radius, 0.0065, 4, 14, arc).rotateZ(-arc / 2 + (s < 0 ? Math.PI : 0)).rotateX(Math.PI / 2).scale(1, 1.7, 1), bone, 0, y, 0, crown);
      part(new THREE.TorusGeometry(0.104, 0.0065, 4, 14, 1.35).scale(1, 1, 2.4).rotateY(s < 0 ? Math.PI : 0), bone, 0, 0, 0, crown);
      for (const z of [-0.066, 0.066]) part(tube(0.017, 0.017, 0.014, 12).rotateX(Math.PI / 2), bone, s * 0.072, -0.028, z * 1.35, crown);
      for (const [turn, seed] of [[s * 0.5, 23], [s * 2.2, 27]]) guts(upper, shoulder, turn, -0.2, 0.05, 0.1, 40, seed, steel, 0.009);
      armorOn(upper, bone, shoulder, s * 0.7, -0.2, mirror(strip([[-0.05, 0.075], [-0.012, 0.055], [0.01, 0.01], [0.004, -0.03], [0.034, -0.085]], 0.007), s), { ...wire, lift: 0.014 });
      ring(upper, bone, shoulder, s * 0.7, -0.2, mirror([[-0.055, 0.08], [0.05, 0.08], [0.062, 0.0], [0.04, -0.092], [-0.046, -0.08], [-0.064, 0]], s), 0.0055, { ...wire, lift: 0.014 });
      only = 'mark42'; // goldene Kappe mit schwarzem Schacht, roter Oberarm mit Goldband über dem Ellbogen
      part(shell([[0.002, 0.092], [0.036, 0.085], [0.072, 0.06], [0.094, 0.02], [0.102, -0.03], [0.103, -0.075], [0.101, -0.098]], 1.03), petrol, 0, 0.002, 0, crown);
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      armorOn(globe(0.1), bone, crown, s * side, 0.03, [[-0.1, 0.0], [-0.06, 0.05], [0.06, 0.05], [0.1, 0.0], [0.084, -0.04], [-0.084, -0.04]], { lift: 0.004, thick: 0.007, bevel: 0.005, tier: 0 });
      armorOn(round(0.1), bone, crown, s * side, -0.05, [[-0.1, 0.03], [0.1, 0.03], [0.11, -0.01], [0.05, -0.046], [-0.05, -0.046], [-0.11, -0.01]], { lift: 0.002, thick: 0.006, bevel: 0.005, tier: 0 });
      for (const x of [-0.044, -0.022, 0, 0.022, 0.044]) armorOn(round(0.1), ink, crown, s * side, -0.046, [[x - 0.006, 0.018], [x + 0.006, 0.018], [x + 0.005, -0.022], [x - 0.005, -0.022]], { lift: 0.0165, thick: 0.001, bevel: 0.0008 });
      armorOn(upper, bone, shoulder, s * 0.7, -0.17, mirror([[-0.05, 0.05], [0.03, 0.06], [0.046, 0.02], [0.03, -0.05], [-0.036, -0.044], [-0.056, 0]], s), { ...flat, lift: 0.012, thick: 0.005 });
      armorOn(upper, silver, shoulder, s * 0.7, -0.17, mirror(strip([[0.034, 0.072], [0.056, 0.022], [0.038, -0.058], [-0.04, -0.054]], 0.0045), s), { ...flat, lift: 0.012, thick: 0.005 });
      cover(upper, bone, shoulder, -0.295, -0.255, 0.0145);
      cover(upper, silver, shoulder, -0.308, -0.299, 0.0125);
      only = 'mark43'; // kantige rote Kappe, goldener Oberarm mit Silberkante, rote Rippen über dem Ellbogen
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      armorOn(round(0.1), petrol, crown, s * side, -0.02, [[-0.09, 0.02], [-0.045, 0.046], [0.045, 0.046], [0.09, 0.02], [0.1, -0.05], [0.05, -0.074], [-0.05, -0.074], [-0.1, -0.05]], { lift: 0.002, thick: 0.006, bevel: 0.005, tier: 0 });
      crease(round(0.1), crown, s * side, -0.02, [[-0.085, -0.036], [-0.045, 0.016], [0.045, 0.016], [0.085, -0.036]], 0.0165);
      armorOn(upper, bone, shoulder, s * 0.55, -0.18, mirror([[-0.09, 0.08], [0.05, 0.08], [0.05, 0.03], [0.074, 0], [0.07, -0.05], [0.03, -0.09], [-0.09, -0.09]], s), { ...flat, lift: 0.012, thick: 0.005 });
      armorOn(upper, silver, shoulder, s * 0.55, -0.18, mirror(strip([[0.058, 0.082], [0.058, 0.032], [0.082, 0.002], [0.078, -0.052], [0.04, -0.094]], 0.0045), s), { ...flat, lift: 0.012, thick: 0.005 });
      crease(upper, shoulder, s * 0.55, -0.18, mirror([[-0.02, -0.084], [-0.014, -0.06], [0.02, -0.06], [0.026, -0.084]], s), 0.0275);
      for (const y of [-0.284, -0.296, -0.308, -0.32]) cover(upper, ink, shoulder, y - 0.0012, y + 0.0012, 0.0112);
      only = 'mark50';
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      armorOn(upper, steel, shoulder, s * side, -0.115, mirror([[-0.17, 0.062], [-0.06, 0.05], [0.06, 0.05], [0.17, 0.062], [0.168, 0.046], [0.11, 0.012], [0.05, -0.022], [0.004, -0.028], [-0.024, -0.036], [-0.036, -0.074], [-0.052, -0.044], [-0.09, -0.012], [-0.125, 0.018], [-0.168, 0.046]], s), { lift: 0.014, thick: 0.004, bevel: 0.003, tier: 0 });
      armorOn(upper, bone, shoulder, s * 1.45, -0.185, mirror([[-0.022, 0.026], [0.004, 0.036], [0.034, 0.044], [0.032, 0.008], [0.016, -0.03], [0.016, -0.1], [-0.012, -0.1], [-0.012, -0.034], [-0.024, -0.008]], s), { lift: 0.014, thick: 0.005, bevel: 0.003, tier: 0 });
      lamp(upper, shoulder, s * 1.45, -0.178, s * 0.004, 1, s * 0.3);

      early('arm', { upper, shoulder, crown, s });
      zone = ZONE.forearm;
      const elbow = joint(0, -UPPER, 0, shoulder);
      const lower = FOREARM(s);
      strut(shoulder, [0, -0.2, 0.054], elbow, [0, -0.09, 0.052], 0.01);
      part(ball(0.047), dark, 0, 0, 0, elbow);
      for (const y of [0.018, 0, -0.018]) cover(lower, steel, elbow, y - 0.005, y + 0.005, 0.006); // Rippen am Gelenk
      skin(lower, elbow, {}, 'elbow');
      cover(lower, petrol, elbow, -0.25, -0.03, 0.011);
      only = 'mark22';
      cover(lower, seam, elbow, -0.132, -0.126, 0.013);
      cover(lower, bone, elbow, -0.262, -0.244, 0.016);
      only = 'mark50'; // Goldbahn: oben breit von außen kommend, unten schmal bis zum Handgelenk, dazwischen silberne Winkel
      armorOn(lower, bone, elbow, s * 1.0, -0.13, mirror([[-0.018, 0.034], [0.018, 0.088], [0.052, 0.096], [0.058, 0.064], [0.012, 0.004], [0, -0.02], [-0.004, -0.108], [-0.026, -0.108], [-0.024, -0.04]], s), inlay);
      armorOn(lower, bone, elbow, -s * 0.75, -0.13, mirror([[0.026, 0.092], [0.038, 0.07], [0.012, 0.012], [0.002, -0.108], [-0.018, -0.108], [-0.01, 0.0]], s), inlay);
      vein(lower, elbow, s * 1.0, -0.13, mirror([[-0.032, -0.04], [-0.027, 0.036], [0.012, 0.098], [0.054, 0.106]], s), 0.004);
      for (let i = 0; i < 3; i++) vein(lower, elbow, s * 1.0, -0.13, mirror([[0.008 + i * 0.022, -0.1], [0.008 + i * 0.022, -0.014 - i * 0.022], [0.026 + i * 0.022, 0.008 - i * 0.022], [0.07 + i * 0.014, 0.058 - i * 0.026]], s), 0.0034);
      only = MARKS;
      cover(lower, petrol, elbow, -0.045, -0.005, 0.01);
      cover(lower, petrol, elbow, -0.288, -0.232, 0.02);
      only = 'mark47'; // Goldleiste mit Ring, silberne Manschette
      armorOn(lower, petrol, elbow, s * 1.2, -0.12, mirror([[-0.04, 0.05], [0, 0.1], [0.05, 0.09], [0.056, 0], [0.036, -0.1], [-0.036, -0.1], [-0.048, 0]], s), { ...flat, lift: 0.011, thick: 0.005 });
      for (const x of [-0.022, -0.008]) crease(lower, elbow, s * 1.2, -0.12, mirror([[x, 0.06], [x - 0.006, 0], [x, -0.08]], s), 0.0265);
      armorOn(lower, bone, elbow, s * 1.2, -0.13, mirror([[0.014, 0.06], [0.034, 0.06], [0.036, 0.03], [0.024, 0.01], [0.022, -0.05], [0.004, -0.09], [-0.012, -0.09], [-0.004, -0.06], [0.01, -0.04], [0.012, 0.01]], s), { lift: 0.02, thick: 0.003, bevel: 0.002, tier: 0 });
      armorOn(lower, seam, elbow, s * 1.2, -0.08, oval(s * 0.025, 0, 0.009, 0.01, 12), { lift: 0.032, thick: 0.001, bevel: 0.0008 });
      cover(lower, silver, elbow, -0.238, -0.215, 0.014);
      only = 'mark46'; // glatt mit langen Fugen, goldener Ring am Handgelenk
      crease(lower, elbow, s * 1.1, -0.13, mirror([[0.03, 0.1], [0.02, 0.05], [0.036, 0], [0.02, -0.09]], s), 0.0125);
      crease(lower, elbow, s * 1.1, -0.13, mirror([[-0.03, 0.08], [-0.04, 0.02], [-0.024, -0.09]], s), 0.0125);
      armorOn(lower, petrol, elbow, s * side, -0.12, mirror([[-0.03, 0.07], [0.03, 0.07], [0.034, -0.02], [0, -0.09], [-0.034, -0.02]], s), { ...flat, lift: 0.011, thick: 0.004 });
      cover(lower, bone, elbow, -0.245, -0.222, 0.0225);
      only = 'mark40'; // kräftiger blauer Unterarm mit Kante, Stahlgelenke
      cover(lower, petrol, elbow, -0.288, -0.035, 0.014);
      cover(lower, bone, elbow, -0.298, -0.284, 0.018);
      armorOn(lower, petrol, elbow, s * 1.2, -0.14, mirror([[-0.06, 0.07], [0.02, 0.12], [0.074, 0.1], [0.08, -0.08], [0.05, -0.13], [-0.05, -0.12], [-0.07, -0.04]], s), { ...flat, lift: 0.016, thick: 0.014, bevel: 0.007 });
      crease(lower, elbow, s * 1.2, -0.14, mirror([[0.012, 0.11], [-0.006, 0.04], [0.004, -0.12]], s), 0.049, 0.002);
      for (const x of [0.03, 0.044]) crease(lower, elbow, s * 1.2, -0.14, mirror([[x, 0.03], [x - 0.016, -0.03]], s), 0.049);
      only = 'mark39'; // weißer Stulpen, außen Schuppen
      cover(lower, petrol, elbow, -0.285, -0.045, 0.012);
      cover(lower, bone, elbow, -0.04, -0.005, 0.008);
      armorOn(lower, petrol, elbow, s * 0.5, -0.14, mirror([[-0.05, 0.09], [0.05, 0.1], [0.056, -0.1], [0.03, -0.13], [-0.044, -0.12]], s), flat);
      armorOn(lower, scales, elbow, s * 1.75, -0.08, mirror([[-0.05, 0.09], [0.04, 0.1], [0.056, 0.02], [0.03, -0.06], [-0.04, -0.03]], s), { ...flat, thick: 0.01 });
      armorOn(lower, scales, elbow, s * 1.75, -0.225, mirror([[-0.044, 0.06], [0.03, 0.05], [0.05, -0.04], [0.02, -0.06], [-0.044, -0.05]], s), { ...flat, thick: 0.012 });
      only = 'mark38'; // eckiger Kasten um den Unterarm, außen schräge Warnstreifen, hinten eine Stahlschiene
      cover(lower, petrol, elbow, -0.27, -0.045, 0.012);
      cover(lower, steel, elbow, -0.285, -0.262, 0.01);
      for (const [turn, w, thick] of [[s * 1.5, 0.078, 0.02], [s * 0.1, 0.05, 0.016], [s * 2.9, 0.05, 0.016]]) armorOn(lower, petrol, elbow, turn, -0.155, [[-w, 0.08], [-w * 0.6, 0.12], [w * 0.6, 0.12], [w, 0.08], [w, -0.11], [w * 0.6, -0.14], [-w * 0.6, -0.14], [-w, -0.11]], { ...flat, lift: 0.018, thick, bevel: 0.007 });
      for (let i = 0; i < 5; i++) {
        const [a, b] = [-0.12 + i * 0.047, 0.019];
        const cut = y => Math.max(-0.122, Math.min(0.104, y));
        armorOn(lower, chalk, elbow, s * 1.5, -0.155, mirror([[-0.06, cut(a - 0.05)], [0.006, cut(a + 0.004)], [0.06, cut(a + 0.048)], [0.06, cut(a + b + 0.049)], [0.002, cut(a + b + 0.003)], [-0.06, cut(a + b - 0.048)]], s), { lift: 0.0595, thick: 0.001, bevel: 0.0005 });
      }
      crease(lower, elbow, s * 1.5, -0.155, mirror([[-0.066, 0.03], [-0.02, 0.01], [0.0, -0.05], [0.05, -0.07]], s), 0.0612);
      chips(lower, elbow, s * 1.5, -0.155, [[-0.07, 0.076], [-0.044, 0.112], [0.044, 0.112], [0.07, 0.076], [0.07, -0.106], [0.044, -0.132], [-0.044, -0.132], [-0.07, -0.106], [-0.07, 0.076]], 0.0605, 351, 40);
      chips(lower, elbow, s * 0.1, -0.155, [[-0.044, 0.076], [0.044, 0.076], [0.044, -0.106], [-0.044, -0.106]], 0.054, 353, 20);
      ring(lower, chalk, elbow, s * 0.1, -0.09, [[-0.02, 0.022], [0.02, 0.022], [0.02, -0.022], [-0.02, -0.022]], 0.0013, { lift: 0.0545, thick: 0.001, bevel: 0.0005 });
      for (const y of [-0.08, -0.09, -0.1]) armorOn(lower, chalk, elbow, s * 0.1, y, [[-0.012, 0.002], [0.012, 0.002], [0.012, -0.002], [-0.012, -0.002]], { lift: 0.0545, thick: 0.001, bevel: 0.0005 });
      part(box(0.03, 0.27, 0.014), bone, s * 0.03, -0.17, 0.088, elbow);
      for (const [k, w, material] of [[0.034, 0.02, steel], [0.024, 0.026, ink], [0.014, 0.032, bone]]) part(tube(k, k, w, 16).rotateZ(Math.PI / 2), material, s * 0.066, -0.004, 0.012, elbow);
      only = 'mark41'; // Kupferoval mit Sprossen über offener Technik, silberne Manschette
      cover(lower, tech, elbow, -0.288, -0.005, 0.011);
      for (const [turn, seed] of [[s * 1.1, 31], [s * 2.8, 33], [-s * 0.5, 37]]) guts(lower, elbow, turn, -0.13, 0.045, 0.08, 34, seed, steel, 0.009);
      ring(lower, bone, elbow, s * 1.1, -0.12, oval(0, 0, 0.052, 0.09, 14), 0.0075, { ...wire, lift: 0.015 });
      for (const y of [0.045, 0.008, -0.03, -0.062]) armorOn(lower, bone, elbow, s * 1.1, -0.12 + y, strip([[-0.044, 0], [-0.026, 0.008], [0.026, 0.008], [0.044, 0]], 0.006), { ...wire, lift: 0.015 });
      cover(lower, silver, elbow, -0.262, -0.226, 0.014);
      cover(lower, silver, elbow, -0.03, -0.012, 0.011);
      only = 'mark42'; // außen lange Goldschale bis zum Handrücken, innen Rot, Goldring am Handgelenk
      armorOn(lower, bone, elbow, s * 1.3, -0.12, mirror([[-0.05, 0.05], [-0.01, 0.1], [0.05, 0.09], [0.07, 0.02], [0.056, -0.09], [-0.036, -0.1], [-0.056, -0.03]], s), { ...flat, lift: 0.011, thick: 0.006 });
      crease(lower, elbow, s * 1.3, -0.12, mirror([[-0.04, 0.03], [0, 0.044], [0.014, 0], [0, -0.09]], s), 0.0275);
      armorOn(lower, silver, elbow, s * 0.55, -0.12, mirror(strip([[0.0, 0.07], [-0.016, 0.03], [-0.012, -0.04], [0.01, -0.09]], 0.0045), s), { ...flat, lift: 0.011, thick: 0.004 });
      cover(lower, bone, elbow, -0.25, -0.236, 0.0225);
      cover(lower, ink, elbow, -0.268, -0.265, 0.0215);
      only = 'mark43'; // schräges Goldband vor dem Handgelenk, nach außen zieht es sich zum Ellbogen hoch
      armorOn(lower, bone, elbow, s * 0.9, -0.15, mirror([[-0.09, -0.012], [-0.01, -0.024], [0.02, 0.02], [0.03, 0.09], [0.05, 0.1], [0.056, 0.02], [0.03, -0.05], [-0.01, -0.066], [-0.09, -0.052]], s), { ...flat, lift: 0.011, thick: 0.004 });
      crease(lower, elbow, s * 0.9, -0.15, mirror([[-0.004, -0.024], [0.004, -0.044], [0.03, -0.046]], s), 0.0255);
      crease(lower, elbow, -s * 0.2, -0.1, mirror([[-0.03, 0.07], [-0.02, 0.02], [0.03, 0]], s), 0.0125);
      only = 'mark45'; // schmale Platten mit offenen Sechsecken, silberne Spange am Handgelenk
      armorOn(lower, petrol, elbow, s * 1.2, -0.13, mirror([[-0.034, 0.08], [0.02, 0.1], [0.05, 0.05], [0.044, -0.09], [-0.036, -0.09], [-0.048, 0]], s), { ...flat, lift: 0.011, thick: 0.004 });
      for (const [x, y] of [[0.004, 0.06], [-0.012, 0.025], [0.016, 0.012], [-0.002, -0.022]]) {
        armorOn(lower, steel, elbow, s * 1.2, -0.13, oval(s * x, y, 0.0085, 0.014, 6), { lift: 0.019, thick: 0.002, bevel: 0.0015, tier: 0 });
        armorOn(lower, seam, elbow, s * 1.2, -0.13, oval(s * x, y, 0.005, 0.009, 6), { lift: 0.0285, thick: 0.001, bevel: 0.0006 });
      }
      for (const x of [-0.026, 0.03]) crease(lower, elbow, s * 1.2, -0.13, mirror([[x, 0.06], [x + 0.004, 0], [x - 0.004, -0.08]], s), 0.0255);
      armorOn(lower, silver, elbow, s * side, -0.216, [[-0.026, 0.01], [0.026, 0.01], [0.022, -0.012], [-0.022, -0.012]], { lift: 0.02, thick: 0.003, bevel: 0.002, tier: 0 });
      only = MARKS;
      armorOn(lower, petrol, elbow, s * side, -0.235, mirror([[-0.055, 0.026], [0.01, 0.042], [0.055, 0.026], [0.06, -0.03], [0.02, -0.056], [-0.05, -0.042]], s), { lift: 0.021, thick: 0.009, bevel: 0.006, tier: 0 });
      only = 'mark22'; // kräftiger Unterarmschutz in Stufen
      armorOn(lower, petrol, elbow, s * side, -0.13, mirror([[-0.065, 0.085], [0.065, 0.085], [0.066, 0.02], [0.045, -0.1], [-0.045, -0.1], [-0.066, 0.02]], s), { lift: 0.013, thick: 0.014, bevel: 0.007, tier: 0 });
      armorOn(lower, petrol, elbow, s * side, -0.12, mirror([[-0.035, 0.055], [0.035, 0.055], [0.026, -0.07], [-0.026, -0.07]], s), { lift: 0.036, thick: 0.008, bevel: 0.004 });
      armorOn(lower, petrol, elbow, 0, -0.13, [[-0.022, 0.07], [0.022, 0.07], [0.018, -0.09], [-0.018, -0.09]], { lift: 0.014, thick: 0.01, bevel: 0.004 });
      armorOn(lower, bone, elbow, Math.PI, 0, [[-0.03, 0.02], [0, 0.038], [0.03, 0.02], [0.024, -0.026], [-0.024, -0.026]], { lift: 0.008, thick: 0.01 });
      early('forearm', { lower, elbow, s });
      nozzle(0, -0.288, 0, 0.044, elbow);           // Schubring ums Handgelenk
      part(band(0.047, 0.006), glow, 0, -0.316, 0, elbow);
      for (const flame of this.flames) if (flame.parent === elbow) flame.userData.hand = s < 0 ? 0 : 1;
      // Hand mit einzelnen Fingern, auf dem Rücken Platten in der Anzugfarbe
      const gloved = id => id !== 'mark35' && !(id === 'mark34' && s < 0); // sie haben dort Greifer
      const hand = handParts(s);
      only = SLENDER.filter(gloved);
      part(merge(hand.skin), dark, 0, 0, 0, elbow);
      only = 'mark22';
      seat(() => merge(handParts(s).back), petrol, elbow);
      only = 'mark47'; // silberne Finger, roter Handrücken
      seat(() => merge(handParts(s, 1.05).skin), silver, elbow);
      only = ['mark47', 'mark46', 'mark43', 'mark40', 'mark39', ...Object.keys(PARTS).filter(id => !BUSTER[id] && gloved(id))];
      seat(() => merge(handParts(s, 1.05).back), petrol, elbow);
      only = 'mark38'; // Stahlhände
      seat(() => merge(handParts(s, 1.12).skin), steel, elbow);
      seat(() => merge(handParts(s, 1.12).back), bone, elbow);
      only = ['mark50', 'mark46', 'mark45', 'mark43', 'mark42', 'mark41', 'mark40', 'mark39', ...Object.keys(PARTS).filter(id => !BUSTER[id] && gloved(id))]; // Finger in der Anzugfarbe
      seat(() => merge(handParts(s, 1.05).skin), petrol, elbow);
      only = ['mark50', 'mark45', 'mark42', 'mark41']; // goldener Handrücken
      seat(() => merge(handParts(s, 1.05).back), bone, elbow);
      only = null;
      return { shoulder, elbow };
    });

    // Beine mit Wadendüsen
    this.legs = [-1, 1].map(s => {
      const hip = joint(s * HIP, -HIP_DROP, 0, this.body, 'ZXY');
      const upper = THIGH_FORM(s);
      const lower = SHIN_FORM(s);
      const side = Math.PI / 2;
      zone = ZONE.thigh;
      skin(upper, hip, {}, 'hip');
      only = ['mark22', 'mark50', 'mark46', 'mark45', 'mark43'];
      cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      only = 'mark22'; // silberner Rahmen um die Oberschenkelplatte
      armorOn(upper, petrol, hip, 0, -0.355, [[-0.05, 0.02], [0, 0.0], [0.05, 0.02], [0.05, -0.03], [-0.05, -0.03]], { lift: 0.012, thick: 0.012 });
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.06, 0.11], [0.06, 0.11], [0.05, -0.1], [0, -0.13], [-0.05, -0.1]], { lift: 0.011, thick: 0.012 });
      armorOn(upper, bone, hip, s * 0.25, -0.17, mirror([[-0.07, 0.06], [0.05, 0.115], [0.09, 0.04], [0.07, -0.09], [0.01, -0.14], [-0.05, -0.1]], s), { lift: 0.012, thick: 0.014, bevel: 0.006, tier: 0 });
      armorOn(upper, petrol, hip, s * 0.25, -0.165, mirror([[-0.052, 0.045], [0.044, 0.09], [0.07, 0.03], [0.052, -0.075], [0.008, -0.112], [-0.036, -0.08]], s), { lift: 0.026, thick: 0.014, bevel: 0.007 });
      armorOn(upper, petrol, hip, s * 1.75, -0.2, mirror([[-0.04, 0.12], [0.045, 0.12], [0.035, -0.12], [-0.03, -0.12]], s), { lift: 0.013, thick: 0.01 });
      only = ['mark50', 'mark46', 'mark45', 'mark43'];
      cover(upper, petrol, hip, -0.06, 0.035, 0.011);
      only = 'mark47'; // silberner Oberschenkel mit Winkelfuge, außen das Lochfeld
      cover(upper, silver, hip, -0.41, 0.035, 0.0105);
      armorOn(upper, silver, hip, s * 0.35, -0.2, mirror([[-0.07, 0.13], [0.06, 0.15], [0.08, 0.05], [0.03, -0.02], [0.03, -0.09], [0.05, -0.16], [0, -0.185], [-0.05, -0.15], [-0.075, 0]], s), flat);
      crease(upper, hip, s * 0.35, -0.2, mirror([[-0.07, 0.06], [-0.02, 0.074], [0.03, 0.045], [0.066, 0.004]], s), 0.036, 0.002);
      crease(upper, hip, s * 0.35, -0.2, mirror([[-0.05, 0.12], [-0.03, 0.09], [0.05, 0.112]], s), 0.036);
      armorOn(upper, silver, hip, s * 1.2, -0.27, mirror([[-0.02, 0.09], [0.03, 0.14], [0.045, 0.02], [0.03, -0.11], [-0.01, -0.12], [-0.03, -0.04]], s), flat);
      dots(upper, hip, s * 1.2, -0.27, Array.from({ length: 24 }, (_, i) => [s * (-0.006 + (i % 3) * 0.009), 0.04 - Math.floor(i / 3) * 0.018]), 0.0026);
      armorOn(upper, silver, hip, Math.PI, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.12], [-0.045, -0.12]], flat);
      only = 'mark46'; // vorn oben Gold und Silber, außen die Linse, unten die Silberleiste mit Licht
      armorOn(upper, bone, hip, s * 0.35, -0.075, mirror([[-0.055, 0.03], [0.02, 0.056], [0.07, 0.04], [0.074, 0], [0.04, -0.016], [-0.02, -0.03], [-0.062, -0.008]], s), flat);
      crease(upper, hip, s * 0.35, -0.075, mirror([[-0.056, 0.004], [-0.01, 0.006], [0.02, 0.03], [0.066, 0.026]], s));
      armorOn(upper, silver, hip, s * 0.35, -0.145, mirror([[-0.062, 0.05], [-0.02, 0.032], [0.038, 0.046], [0.062, 0.03], [0.05, -0.03], [0.014, -0.07], [-0.03, -0.05], [-0.06, 0]], s), flat);
      crease(upper, hip, s * 0.35, -0.145, mirror([[-0.044, 0.03], [-0.02, -0.01], [0.016, -0.05]], s));
      armorOn(upper, steel, hip, s * side, -0.16, oval(0, 0, 0.022, 0.066, 14), flat);
      lamp(upper, hip, s * side, -0.13, 0, 1, 0, 0.01);
      armorOn(upper, petrol, hip, s * 0.9, -0.29, mirror([[-0.05, 0.08], [0.04, 0.1], [0.05, -0.08], [-0.04, -0.09]], s), flat);
      armorOn(upper, silver, hip, s * 0.3, -0.33, mirror([[-0.012, 0.066], [0.014, 0.058], [0.018, 0], [0.01, -0.06], [-0.014, -0.06], [-0.018, 0.01]], s), flat);
      lamp(upper, hip, s * 0.3, -0.33, 0, 1.1, 0, 0.01);
      only = 'mark45'; // goldene Außenschale mit silbernem Schlitz, innen der Goldbogen zum Knie
      armorOn(upper, bone, hip, s * 1.2, -0.19, mirror([[-0.07, 0.15], [-0.02, 0.17], [0.04, 0.15], [0.05, 0], [0.034, -0.12], [0, -0.19], [-0.034, -0.12], [-0.04, -0.02], [-0.012, 0.02], [-0.024, 0.09]], s), flat);
      armorOn(upper, seam, hip, s * 1.2, -0.23, mirror([[-0.004, 0.07], [0.012, 0.03], [0.01, -0.06], [-0.002, -0.1], [-0.018, -0.03], [-0.016, 0.03]], s), { lift: 0.035, thick: 0.001, bevel: 0.001 });
      armorOn(upper, silver, hip, s * 1.2, -0.23, mirror([[-0.004, 0.034], [0.007, 0.01], [0.006, -0.055], [-0.002, -0.084], [-0.013, -0.025], [-0.012, 0.01]], s), { lift: 0.0295, thick: 0.002, bevel: 0.0015, tier: 0 });
      dots(upper, hip, s * 0.62, -0.27, Array.from({ length: 9 }, (_, i) => [s * ((i % 3) * 0.011 - 0.011), 0.03 - Math.floor(i / 3) * 0.016 - (i % 3) * 0.006]), 0.0034, 0.0125);
      armorOn(upper, bone, hip, -s * 0.5, -0.31, mirror(strip([[-0.07, -0.082], [-0.02, -0.07], [0.022, -0.03], [0.03, 0.04], [0.022, 0.12]], 0.011), s), flat);
      armorOn(upper, steel, hip, -s * 0.5, -0.31, mirror(strip([[-0.02, -0.092], [0.034, -0.05], [0.052, 0], [0.042, 0.08]], 0.008), s), flat);
      crease(upper, hip, s * 0.1, -0.2, mirror([[-0.04, 0.12], [-0.05, 0], [-0.03, -0.1], [0.03, -0.12]], s), 0.0125);
      only = 'mark40'; // vorn graue Platten in Stufen, innen Blau mit einem Fenster auf die Mechanik
      cover(upper, petrol, hip, -0.41, 0.035, 0.0105);
      armorOn(upper, petrol, hip, s * 0.2, -0.08, mirror([[-0.06, 0.04], [-0.03, 0.09], [0.04, 0.09], [0.08, 0.03], [0.076, -0.06], [-0.07, -0.06]], s), flat);
      armorOn(upper, bone, hip, s * 0.2, -0.13, mirror([[-0.034, 0.1], [0.033, 0.1], [0.062, 0.05], [0.066, -0.06], [0.05, -0.09], [-0.05, -0.09], [-0.062, -0.05], [-0.06, 0.05]], s), { ...flat, lift: 0.024 });
      armorOn(upper, bone, hip, s * 0.2, -0.12, [[-0.032, 0.02], [0.032, 0.02], [0.026, -0.064], [-0.026, -0.064]], { ...flat, lift: 0.036, thick: 0.005, bevel: 0.003 });
      ring(upper, ink, hip, s * 0.2, -0.065, [[-0.01, 0.037], [0.01, 0.037], [0.014, 0.018], [0.014, -0.026], [-0.014, -0.026], [-0.014, 0.018]], 0.0012, { lift: 0.0565, thick: 0.001, bevel: 0.0005 });
      for (const x of [-0.009, 0.009]) armorOn(upper, ink, hip, s * 0.2, -0.14, [[x - 0.002, 0.03], [x + 0.002, 0.03], [x + 0.002, -0.037], [x - 0.002, -0.037]], { lift: 0.0565, thick: 0.001, bevel: 0.0006 });
      armorOn(upper, bone, hip, s * 0.12, -0.31, mirror([[-0.05, 0.08], [0.05, 0.08], [0.066, 0.03], [0.06, -0.08], [-0.06, -0.08], [-0.066, 0.03]], s), { ...flat, thick: 0.01 });
      ring(upper, ink, hip, s * 0.12, -0.275, [[-0.03, 0.036], [0.03, 0.036], [0.024, -0.03], [-0.024, -0.03]], 0.0012, { lift: 0.0385, thick: 0.001, bevel: 0.0005 });
      armorOn(upper, bone, hip, s * 0.05, -0.36, [[-0.026, 0.044], [0.026, 0.044], [0.04, 0.02], [0.034, -0.0435], [-0.034, -0.0435], [-0.04, 0.02]], { ...flat, lift: 0.03, thick: 0.007 });
      armorOn(upper, bone, hip, s * 1.5, -0.19, mirror([[-0.05, 0.12], [0.03, 0.09], [0.046, -0.04], [0.02, -0.12], [-0.02, -0.06], [-0.04, 0.02]], s), flat);
      armorOn(upper, bone, hip, -s * 1.3, -0.24, oval(0, 0, 0.03, 0.062, 8), flat);
      for (const y of [0.024, -0.018]) for (const [k, material, lift] of [[0.018, ink, 0.0355], [0.011, steel, 0.037], [0.005, ink, 0.04]]) armorOn(upper, material, hip, -s * 1.3, -0.24 + y, oval(0, 0, k, k, 10), { lift, thick: 0.002, bevel: 0.001, tier: 0 });
      only = 'mark39'; // oben weiß, vorn Schuppen, über dem Knie die weiße Schale im Goldrand
      cover(upper, petrol, hip, -0.41, 0.035, 0.0105);
      armorOn(upper, petrol, hip, s * 0.35, -0.045, mirror([[-0.06, 0.06], [0.06, 0.07], [0.08, 0.0], [0.05, -0.04], [-0.04, -0.034], [-0.07, 0]], s), flat);
      seat(() => merge(Array.from({ length: 7 }, (_, i) => panel(upper, oval((i % 4) * 0.014 - 0.021 + (i > 3 ? 0.007 : 0), i > 3 ? -0.012 : 0.002, 0.0036, 0.0036, 8), { turn: s * 0.35, y: -0.05, lift: 0.036, thick: 0.001, bevel: 0.0005 }))), seam, hip);
      armorOn(upper, scales, hip, s * 0.5, -0.2, mirror([[-0.07, 0.1], [0.04, 0.11], [0.09, 0.06], [0.1, -0.12], [0.07, -0.19], [-0.02, -0.19], [-0.05, -0.12], [-0.076, 0]], s), flat);
      armorOn(upper, bone, hip, s * 0.05, -0.325, mirror([[-0.03, 0.08], [0.036, 0.08], [0.062, 0.05], [0.0715, -0.075], [-0.066, -0.075], [-0.056, 0.05]], s), { ...flat, lift: 0.024 });
      armorOn(upper, petrol, hip, s * 0.05, -0.33, mirror([[-0.025, 0.07], [0.03, 0.07], [0.052, 0.04], [0.05, -0.02], [0.034, -0.07], [-0.05, -0.07], [-0.046, 0.04]], s), { ...flat, lift: 0.034, thick: 0.007 });
      armorOn(upper, petrol, hip, -s * 0.9, -0.2, mirror([[-0.03, 0.1], [0.03, 0.12], [0.04, 0.0], [0.02, -0.16], [-0.034, -0.17]], s), flat);
      only = 'mark38'; // schräge Warnstreifen, tiefes Stahlband im blauen Rahmen, kantiger Knieblock
      cover(upper, petrol, hip, -0.41, 0.035, 0.011);
      armorOn(upper, petrol, hip, s * 0.25, -0.1, mirror([[-0.07, 0.07], [0.05, 0.12], [0.1, 0.09], [0.106, -0.05], [-0.084, -0.08]], s), flat);
      for (let i = 0; i < 4; i++) armorOn(upper, chalk, hip, s * 0.25, -0.1, mirror([[-0.066 - i * 0.003, 0.05 - i * 0.034], [0.01, 0.075 - i * 0.034], [0.09, 0.07 - i * 0.034], [0.092, 0.055 - i * 0.034], [0.01, 0.06 - i * 0.034], [-0.068 - i * 0.003, 0.034 - i * 0.034]], s), { lift: 0.0355, thick: 0.001, bevel: 0.0005 });
      crease(upper, hip, s * 0.25, -0.1, mirror([[-0.04, 0.07], [0.0, 0.02], [0.03, 0.0], [0.06, -0.05]], s), 0.0372);
      chips(upper, hip, s * 0.25, -0.1, mirror([[-0.064, 0.066], [0.05, 0.112], [0.094, 0.086], [0.1, -0.046], [-0.078, -0.074]], s), 0.0365, 361, 30);
      armorOn(upper, bone, hip, s * 0.12, -0.225, mirror([[-0.066, 0.016], [0.07, 0.034], [0.076, -0.03], [-0.066, -0.036]], s), { ...flat, lift: 0.01, thick: 0.004 });
      ring(upper, petrol, hip, s * 0.12, -0.228, mirror([[-0.074, 0.026], [0.076, 0.046], [0.088, -0.04], [-0.076, -0.046]], s), 0.0085, { ...flat, thick: 0.014 });
      armorOn(upper, petrol, hip, s * 0.04, -0.33, [[-0.044, 0.066], [0.044, 0.066], [0.06, 0.03], [0.054, -0.036], [0.03, -0.074], [-0.03, -0.074], [-0.054, -0.036], [-0.06, 0.03]], { ...flat, lift: 0.02, thick: 0.024, bevel: 0.009 });
      for (const e of [-1, 1]) crease(upper, hip, s * 0.04, -0.33, mirror([[0.034, 0.056], [0.03, -0.02], [0.022, -0.064]], e), 0.069, 0.0018);
      chips(upper, hip, s * 0.04, -0.33, [[-0.04, 0.058], [0.04, 0.058], [0.053, 0.028], [0.047, -0.034], [0.026, -0.066], [-0.026, -0.066], [-0.047, -0.034], [-0.053, 0.028]], 0.0675, 367, 26);
      armorOn(upper, petrol, hip, s * 1.6, -0.24, mirror([[-0.05, 0.08], [0.05, 0.08], [0.056, -0.1], [-0.04, -0.13]], s), flat);
      for (const [k, material, lift] of [[0.018, ink, 0.0115], [0.012, steel, 0.0125]]) armorOn(upper, material, hip, -s * 1.4, -0.3, oval(0, 0, k, k * 1.5, 10), { lift, thick: 0.002, bevel: 0.001, tier: 0 });
      only = 'mark41'; // zwei Kupferrahmen übereinander, innen Gewebe, außen Technik
      cover(upper, tech, hip, -0.41, 0.035, 0.008);
      for (const [turn, y, h, count, seed, material] of [[s * 0.15, -0.14, 0.11, 60, 41, steel], [s * 0.15, -0.14, 0.11, 26, 43, silver], [s * 1.7, -0.18, 0.15, 60, 47, steel], [Math.PI, -0.2, 0.14, 50, 53, steel]]) guts(upper, hip, turn, y, 0.056, h, count, seed, material, 0.01);
      const rail = { ...wire, lift: 0.016 };
      ring(upper, bone, hip, s * 0.15, -0.15, mirror([[-0.036, 0.13], [0.03, 0.142], [0.07, 0.08], [0.082, -0.06], [0.056, -0.112], [-0.046, -0.112], [-0.074, -0.06], [-0.07, 0.07]], s), 0.0078, rail);
      armorOn(upper, bone, hip, s * 0.15, -0.15, strip([[-0.07, 0.004], [-0.012, 0.018], [0.012, 0.018], [0.07, 0.004]], 0.0045), rail);
      armorOn(upper, bone, hip, s * 0.15, -0.133, oval(0, 0, 0.009, 0.008, 8), rail);
      armorOn(upper, petrol, hip, s * 0.1, -0.325, [[-0.036, 0.042], [0.036, 0.042], [0.05, 0.02], [0.046, -0.044], [-0.046, -0.044], [-0.05, 0.02]], { ...flat, lift: 0.01 });
      ring(upper, bone, hip, s * 0.1, -0.325, [[-0.038, 0.05], [0.038, 0.05], [0.058, 0.026], [0.052, -0.05], [-0.052, -0.05], [-0.058, 0.026]], 0.007, rail);
      armorOn(upper, bone, hip, s * 0.1, -0.318, strip([[-0.044, 0], [-0.014, 0], [0, 0.007], [0.014, 0], [0.044, 0]], 0.0065), { ...rail, lift: 0.02 });
      ring(upper, silver, hip, s * 0.1, -0.348, [[-0.034, 0.013], [0.034, 0.013], [0.03, -0.013], [-0.03, -0.013]], 0.0022, { ...rail, lift: 0.022, thick: 0.002, bevel: 0.001 });
      for (const [turn, w] of [[-s * 1.2, 0.045], [s * 1.25, 0.03]]) seat(() => merge(Array.from({ length: 40 }, (_, i) => panel(upper, oval(((i % 5) - 2) * w / 2.4 + (i / 5 & 1) * 0.004, 0.09 - Math.floor(i / 5) * 0.024, 0.0055, 0.0085, 4), { turn, y: -0.27, lift: 0.0095, thick: 0.002, bevel: 0.0008 }))), seam, hip);
      armorOn(upper, bone, hip, -s * 1.2, -0.15, mirror(strip([[-0.05, 0.05], [0.0, 0.01], [0.05, -0.012]], 0.007), s), rail);
      for (const y of [-0.06, -0.2, -0.33]) armorOn(upper, bone, hip, Math.PI, y, strip([[-0.055, 0.012], [0, -0.006], [0.055, 0.012]], 0.006), rail);
      only = 'mark42'; // goldener Oberschenkel, oben außen Rot, über dem Knie ein roter Block mit Stahlkante
      cover(upper, bone, hip, -0.41, 0.035, 0.0105);
      armorOn(upper, petrol, hip, s * 1.35, -0.05, mirror([[-0.07, 0.07], [0.09, 0.07], [0.1, -0.06], [0.05, -0.13], [0.02, -0.1], [-0.02, -0.02], [-0.076, 0.0]], s), flat);
      armorOn(upper, bone, hip, s * 0.62, -0.17, mirror([[-0.034, 0.08], [0.02, 0.098], [0.05, 0.06], [0.064, -0.03], [0.012, -0.1], [-0.044, -0.076], [-0.052, 0.0]], s), flat);
      armorOn(upper, silver, hip, s * 0.62, -0.17, mirror(strip([[-0.03, 0.092], [0.024, 0.11], [0.058, 0.066], [0.074, -0.034], [0.03, -0.098]], 0.0045), s), { ...flat, lift: 0.0135 });
      armorOn(upper, petrol, hip, -s * 0.1, -0.09, mirror([[-0.03, 0.02], [0.03, 0.05], [0.05, 0.034], [0.03, 0.0], [-0.034, -0.026]], s), flat);
      for (const y of [-0.215, -0.228]) crease(upper, hip, -s * 0.25, y, mirror([[-0.05, 0.02], [-0.01, 0], [0.04, 0.008]], s), 0.0125);
      armorOn(upper, petrol, hip, s * 0.1, -0.34, mirror([[-0.07, 0.03], [-0.01, 0.066], [0.05, 0.06], [0.06, -0.02], [0.046, -0.06], [-0.05, -0.06], [-0.076, -0.03]], s), flat);
      armorOn(upper, silver, hip, s * 0.1, -0.34, mirror(strip([[0.056, 0.068], [0.072, -0.016], [0.056, -0.064]], 0.0065), s), flat);
      armorOn(upper, bone, hip, s * 1.35, -0.31, mirror([[-0.03, 0.05], [0.03, 0.12], [0.046, 0.1], [0.034, -0.06], [-0.026, -0.076]], s), flat);
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], flat);
      only = 'mark43'; // vorn die große goldene Schale mit silbernem Y, über dem Knie ein Goldband
      armorOn(upper, bone, hip, s * 0.25, -0.15, mirror([[-0.06, 0.1], [-0.03, 0.135], [0.03, 0.14], [0.066, 0.1], [0.078, 0], [0.066, -0.1], [0.04, -0.135], [-0.04, -0.135], [-0.066, -0.1], [-0.074, 0]], s), { ...flat, thick: 0.01, bevel: 0.007 });
      crease(upper, hip, s * 0.25, -0.15, mirror([[-0.06, 0.086], [0.0, 0.1], [0.06, 0.09]], s), 0.0415);
      armorOn(upper, silver, hip, s * 0.25, -0.15, mirror(strip([[0.084, 0.09], [0.076, 0.05], [0.082, 0.02], [0.044, -0.026], [0.04, -0.05]], 0.0035), s), { lift: 0.032, thick: 0.002, bevel: 0.0015, tier: 0 });
      armorOn(upper, ink, hip, s * 0.25, -0.15, mirror([[0.026, -0.034], [0.05, -0.024], [0.052, -0.07], [0.04, -0.084], [0.028, -0.078]], s), { lift: 0.0405, thick: 0.002, bevel: 0.001 });
      armorOn(upper, bone, hip, s * 0.3, -0.345, mirror([[-0.11, 0.02], [-0.05, 0.022], [-0.026, 0.004], [0.026, 0.004], [0.05, 0.026], [0.13, 0.05], [0.13, 0.01], [0.06, -0.022], [0.034, -0.036], [-0.034, -0.036], [-0.06, -0.012], [-0.11, 0]], s), flat);
      armorOn(upper, bone, hip, s * 1.3, -0.34, mirror([[-0.02, 0.04], [0.024, 0.06], [0.03, -0.06], [-0.016, -0.06]], s), flat);
      only = ['mark46', 'mark45', 'mark43'];
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], flat);
      only = 'mark50';
      const gem = k => mirror([[0, 0.148], [0.035, 0.082], [0.033, -0.056], [0.008, -0.148], [-0.036, -0.066], [-0.031, 0.094]].map(([x, y]) => [x * k, y * (k > 1 ? 1.05 : 1)]), s);
      armorOn(upper, seam, hip, s * 0.62, -0.18, gem(1.2), { lift: 0.012, thick: 0.004, bevel: 0.003 });
      armorOn(upper, bone, hip, s * 0.62, -0.18, gem(1), { lift: 0.014, thick: 0.005, bevel: 0.003, tier: 0 });
      armorOn(upper, seam, hip, s * 0.62, -0.18, mirror(strip([[-0.005, 0.02], [-0.005, -0.05], [0.014, -0.104]], 0.0014), s), { lift: 0.027, thick: 0.001, bevel: 0.0006 });
      armorOn(upper, seam, hip, s * 0.62, -0.18, mirror(strip([[0.005, 0.02], [0.005, -0.048], [0.02, -0.092]], 0.0014), s), { lift: 0.027, thick: 0.001, bevel: 0.0006 });
      armorOn(upper, seam, hip, s * 0.62, -0.18, mirror(strip([[-0.008, 0.07], [-0.008, 0.092], [0, 0.116], [0.008, 0.092], [0.008, 0.07]], 0.0014), s), { lift: 0.027, thick: 0.001, bevel: 0.0006 });
      lamp(upper, hip, s * 0.62, -0.135, 0, 1.2);
      armorOn(upper, steel, hip, s * 0.62, -0.18, mirror([[0.014, -0.1], [0.03, -0.108], [0.024, -0.186], [0.034, -0.212], [-0.012, -0.218], [-0.04, -0.236], [-0.05, -0.212], [-0.004, -0.184], [0.003, -0.13]], s), { lift: 0.018, thick: 0.005, bevel: 0.003, tier: 0 });
      armorOn(upper, bone, hip, s * 1.2, -0.29, mirror([[0.004, 0.09], [0.014, 0.084], [0.022, -0.106], [-0.004, -0.08], [-0.022, -0.03]], s), inlay);
      for (let i = 0; i < 2; i++) vein(upper, hip, -s * 0.35, -0.12 - i * 0.03, mirror([[-0.06, 0.03], [-0.03, 0], [0.05, -0.012]], s), 0.0022);
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], { lift: 0.011, thick: 0.008, bevel: 0.006, tier: 0 });

      early('thigh', { upper, hip, s });
      zone = ZONE.shin;
      const knee = joint(0, -THIGH, 0, hip);
      strut(hip, [0, -0.3, 0.074], knee, [0, -0.1, 0.072], 0.012);
      part(ball(0.058), dark, 0, 0, 0, knee);
      skin(lower, knee, {}, 'knee');
      only = 'mark22'; // Knie in Stufen mit silberner Fuge, darunter die hochgezogene Stulpe
      armorOn(lower, petrol, knee, 0, 0.022, [[-0.058, 0.012], [-0.03, 0.052], [0.03, 0.052], [0.058, 0.012], [0.05, -0.022], [-0.05, -0.022]], { lift: 0.014, thick: 0.014, bevel: 0.007 });
      armorOn(lower, bone, knee, 0, -0.012, [[-0.046, 0.006], [0.046, 0.006], [0.046, -0.006], [-0.046, -0.006]], { lift: 0.014, thick: 0.01, bevel: 0.003 });
      armorOn(lower, petrol, knee, 0, -0.07, [[-0.066, 0.042], [0.066, 0.042], [0.07, 0], [0.03, -0.05], [0, -0.075], [-0.03, -0.05], [-0.07, 0]], { lift: 0.014, thick: 0.013, bevel: 0.006 });
      armorOn(lower, petrol, knee, 0, -0.27, [[-0.04, 0.12], [0, 0.085], [0.04, 0.12], [0.05, 0.02], [0.034, -0.135], [-0.034, -0.135], [-0.05, 0.02]], { lift: 0.012, thick: 0.012, tier: 0.007 });
      for (const e of [-1, 1]) armorOn(lower, petrol, knee, e * 1.75, -0.24, mirror([[-0.045, 0.12], [0.03, 0.14], [0.045, 0.02], [0.022, -0.13], [-0.03, -0.15], [-0.05, 0]], e), { lift: 0.01, thick: 0.01, tier: 0.006 });
      only = ['mark22', ...REDS];
      cover(lower, petrol, knee, -0.425, -0.045, 0.011);
      only = ['mark47', 'mark45', 'mark43', 'mark42'];
      const cap47 = [[-0.056, 0.03], [-0.048, 0.062], [-0.026, 0.086], [0.026, 0.086], [0.048, 0.062], [0.056, 0.03], [0.054, -0.02], [0.034, -0.06], [-0.034, -0.06], [-0.054, -0.02]];
      armorOn(lower, petrol, knee, 0, -0.01, cap47, { ...flat, thick: 0.01, bevel: 0.008 });
      only = 'mark47'; // silberner Bogen quer übers Knie, am Schienbein Gold neben Silber
      armorOn(lower, silver, knee, 0, -0.004, strip([[-0.05, 0.03], [-0.03, 0.004], [0.03, 0.004], [0.05, 0.03]], 0.005), { lift: 0.034, thick: 0.002, bevel: 0.002, tier: 0 });
      armorOn(lower, petrol, knee, 0, -0.085, [[-0.05, 0.03], [0.05, 0.03], [0.044, -0.02], [0.02, -0.046], [-0.02, -0.046], [-0.044, -0.02]], flat);
      armorOn(lower, silver, knee, 0, -0.116, [[-0.012, 0.012], [0.012, 0.012], [0.01, -0.01], [-0.01, -0.01]], { ...high, lift: 0.026, thick: 0.003 });
      armorOn(lower, bone, knee, s * 0.75, -0.21, mirror([[-0.018, 0.12], [0.002, 0.13], [0.014, 0.04], [0, -0.04], [0.004, -0.12], [-0.008, -0.1], [-0.016, -0.03], [-0.002, 0.04]], s), flat);
      armorOn(lower, silver, knee, s * 0.75, -0.21, mirror([[0.006, 0.13], [0.026, 0.15], [0.036, 0.06], [0.022, -0.01], [0.026, -0.08], [0.008, -0.19], [0.006, -0.12], [0.004, -0.04], [0.018, 0.04]], s), flat);
      creases(lower, knee, 0.3, -0.24, [[-0.03, 0.1], [-0.02, 0], [-0.026, -0.12]], 0.0125);
      only = 'mark40'; // graue Kniekappe, langes blaues Schienbein, Stahlringe am Knöchel
      cover(lower, petrol, knee, -0.44, -0.045, 0.012);
      armorOn(lower, bone, knee, 0, -0.02, [[-0.05, 0.05], [-0.024, 0.08], [0.024, 0.08], [0.05, 0.05], [0.054, 0.0], [0.024, -0.05], [-0.024, -0.05], [-0.054, 0.0]], { ...flat, thick: 0.012, bevel: 0.007 });
      crease(lower, knee, 0, -0.02, [[-0.05, 0.02], [0, -0.004], [0.05, 0.02]], 0.0435);
      armorOn(lower, petrol, knee, 0, -0.24, [[-0.054, 0.12], [-0.034, 0.16], [0.034, 0.16], [0.054, 0.12], [0.04, -0.17], [-0.04, -0.17]], { ...flat, thick: 0.012, bevel: 0.007 });
      armorOn(lower, petrol, knee, 0, -0.29, [[-0.026, 0.08], [0.026, 0.08], [0.024, -0.1], [-0.024, -0.1]], { ...flat, lift: 0.032, thick: 0.006 });
      armorOn(lower, bone, knee, s * 1.6, -0.12, mirror([[-0.03, 0.07], [0.03, 0.08], [0.04, 0.0], [0.0, -0.06], [-0.026, -0.02]], s), flat);
      armorOn(lower, petrol, knee, Math.PI, -0.2, [[-0.06, 0.11], [0.06, 0.11], [0.05, -0.16], [-0.05, -0.16]], { ...flat, thick: 0.012 });
      armorOn(lower, bone, knee, -s * 1.5, -0.2, oval(0, 0, 0.026, 0.056, 8), flat);
      for (const y of [0.022, -0.016]) for (const [k, material, lift] of [[0.016, ink, 0.0355], [0.01, steel, 0.037]]) armorOn(lower, material, knee, -s * 1.5, -0.2 + y, oval(0, 0, k, k, 10), { lift, thick: 0.002, bevel: 0.001, tier: 0 });
      for (const y of [-0.452, -0.47]) cover(lower, steel, knee, y - 0.007, y + 0.007, 0.012);
      only = 'mark39'; // weiße Stiefel, in der Mitte läuft ein Schuppenstreifen hinunter
      cover(lower, petrol, knee, -0.48, -0.045, 0.012);
      part(ball(0.05), petrol, s * 0.03, 0, 0, knee);
      armorOn(lower, petrol, knee, 0, -0.06, [[-0.05, 0.06], [-0.03, 0.044], [0.03, 0.044], [0.05, 0.06], [0.05, -0.04], [0.036, -0.066], [-0.036, -0.066], [-0.05, -0.04]], { ...flat, lift: 0.02, thick: 0.01 });
      armorOn(lower, ink, knee, 0, -0.05, [[-0.028, 0.008], [0.028, 0.008], [0.022, -0.01], [-0.022, -0.01]], { lift: 0.0445, thick: 0.001, bevel: 0.0008 });
      armorOn(lower, scales, knee, 0, -0.21, [[-0.042, 0.09], [0.042, 0.09], [0.034, -0.08], [-0.034, -0.08]], flat);
      armorOn(lower, scales, knee, 0, -0.375, [[-0.03, 0.08], [0.03, 0.08], [0.038, -0.07], [-0.038, -0.07]], { ...flat, lift: 0.022 });
      armorOn(lower, bone, knee, 0, -0.455, [[-0.03, 0.006], [0.03, 0.006], [0.03, -0.006], [-0.03, -0.006]], { ...high, lift: 0.03 });
      for (const e of [-1, 1]) armorOn(lower, petrol, knee, e * 1.2, -0.25, mirror([[-0.04, 0.17], [0.04, 0.19], [0.06, 0.05], [0.03, -0.2], [-0.03, -0.2], [-0.046, 0]], e), flat);
      armorOn(lower, petrol, knee, Math.PI, -0.14, [[-0.04, 0.09], [0.04, 0.09], [0.046, -0.04], [0.02, -0.1], [-0.02, -0.1], [-0.046, -0.04]], { ...flat, thick: 0.024, bevel: 0.01 });
      only = 'mark38'; // klobiger Stiefel: Kragen als V ums Knie, breite Frontplatte, zwei Manschetten über dem Fuß
      cover(lower, petrol, knee, -0.48, -0.045, 0.012);
      for (let i = 0; i < 2; i++) armorOn(lower, i ? petrol : seam, knee, 0, -0.05 - i * 0.03, [[-0.08, 0.07], [-0.05, 0.03], [-0.03, 0.016], [0.03, 0.016], [0.05, 0.03], [0.08, 0.07], [0.08, 0.016], [0.034, -0.026], [-0.034, -0.026], [-0.08, 0.016]], { ...flat, lift: 0.018 + i * 0.006 });
      armorOn(lower, petrol, knee, 0, -0.24, [[-0.034, 0.12], [0.034, 0.12], [0.05, 0.08], [0.046, -0.12], [-0.046, -0.12], [-0.05, 0.08]], { ...flat, thick: 0.018, bevel: 0.008 });
      for (const e of [-1, 1]) crease(lower, knee, 0, -0.24, mirror([[0.026, 0.11], [0.03, 0.02], [0.028, -0.11]], e), 0.0535, 0.0018);
      crease(lower, knee, 0, -0.24, [[-0.028, -0.05], [-0.01, -0.062], [0.01, -0.062], [0.028, -0.05]], 0.0535);
      chips(lower, knee, 0, -0.24, [[-0.03, 0.113], [0.03, 0.113], [0.044, 0.078], [0.04, -0.113], [-0.04, -0.113], [-0.044, 0.078], [-0.03, 0.113]], 0.0522, 371, 34);
      chips(lower, knee, 0, -0.08, [[-0.075, 0.063], [-0.03, 0.01], [0.03, 0.01], [0.075, 0.063]], 0.0475, 373, 20);
      for (const e of [-1, 1]) {
        armorOn(lower, petrol, knee, e * 1.6, -0.22, mirror([[-0.05, 0.16], [0.03, 0.17], [0.06, 0.1], [0.066, -0.06], [0.04, -0.15], [-0.04, -0.15]], e), { ...flat, thick: 0.014, bevel: 0.007 });
        crease(lower, knee, e * 1.6, -0.22, mirror([[-0.036, 0.06], [0.0, 0.04], [0.01, -0.03], [0.05, -0.05]], e), 0.0485);
        chips(lower, knee, e * 1.6, -0.22, mirror([[-0.044, 0.152], [0.028, 0.162], [0.054, 0.098], [0.06, -0.058]], e), 0.0457, 377 + e, 22);
      }
      for (let i = 0; i < 2; i++) for (const e of [-1, 0, 1]) armorOn(lower, petrol, knee, e * 1.32, -0.415 - i * 0.034, e ? mirror([[-0.076, 0.012], [0.08, 0.034], [0.08, -0.008], [-0.076, -0.024]], e) : [[-0.074, 0.012], [-0.03, 0.026], [0.03, 0.026], [0.074, 0.012], [0.074, -0.024], [0.03, -0.01], [-0.03, -0.01], [-0.074, -0.024]], { ...flat, lift: 0.024 + i * 0.008, thick: 0.01 });
      only = 'mark41'; // glatte Kupferkappe im Rahmen, am Schienbein zwei Leisten, Streben quer über die Wade
      cover(lower, tech, knee, -0.5, -0.045, 0.008);
      armorOn(lower, bone, knee, 0, -0.01, [[-0.05, 0.03], [-0.03, 0.07], [0.03, 0.07], [0.05, 0.03], [0.054, -0.05], [-0.054, -0.05]], { ...flat, thick: 0.01, bevel: 0.008 });
      ring(lower, bone, knee, 0, -0.005, [[-0.036, 0.09], [0.036, 0.09], [0.066, 0.036], [0.064, -0.064], [-0.064, -0.064], [-0.066, 0.036]], 0.0055, { ...wire, lift: 0.012 });
      for (const [turn, seed] of [[1.7, 61], [-1.7, 63], [Math.PI, 67]]) guts(lower, knee, turn, -0.23, 0.05, 0.14, 46, seed, steel, 0.01);
      for (const e of [-1, 1]) {
        armorOn(lower, bone, knee, 0, -0.27, mirror(strip([[0.05, 0.13], [0.036, 0.04], [0.026, -0.08], [0.046, -0.15]], 0.0055), e), { ...wire, lift: 0.014 });
        armorOn(lower, bone, knee, e * 1.5, -0.24, mirror(strip([[-0.03, 0.14], [-0.004, 0.08], [-0.03, 0.03], [0.02, -0.03], [-0.02, -0.08], [0.01, -0.15]], 0.0045), e), { ...wire, lift: 0.014 });
        for (const y of [-0.16, -0.25, -0.33]) armorOn(lower, silver, knee, e * 1.0, y, mirror(strip([[-0.022, -0.022], [0.024, 0.022]], 0.0028), e), { ...wire, lift: 0.02 });
      }
      for (const [y, rows] of [[-0.1, 3], [-0.25, 4], [-0.33, 2]]) seat(() => merge(Array.from({ length: rows * 5 }, (_, i) => panel(lower, oval(((i % 5) - 2) * (y > -0.2 ? 0.016 : 0.0085), -Math.floor(i / 5) * 0.012, 0.003, 0.0045, 4), { turn: 0, y, lift: 0.0115, thick: 0.002, bevel: 0.0006 }))), silver, knee);
      only = 'mark42'; // goldenes Schienbein, die rote Wade liegt in einem Stahlrahmen
      cover(lower, bone, knee, -0.5, -0.045, 0.011);
      for (const e of [-1, 1]) {
        armorOn(lower, bone, knee, e * 1.0, 0.0, mirror([[-0.02, 0.05], [0.014, 0.056], [0.024, 0], [0.01, -0.04], [-0.02, -0.03]], e), flat);
        armorOn(lower, silver, knee, e * 1.5, -0.2, mirror([[-0.044, 0.09], [0.0, 0.13], [0.07, 0.13], [0.07, -0.11], [0.03, -0.13], [-0.03, -0.07], [-0.024, -0.02]], e), { ...flat, lift: 0.0135 });
        armorOn(lower, petrol, knee, e * 1.55, -0.2, mirror([[-0.026, 0.072], [0.006, 0.106], [0.07, 0.106], [0.07, -0.09], [0.03, -0.11], [-0.016, -0.06], [-0.01, -0.012]], e), { ...flat, lift: 0.02 });
        armorOn(lower, ink, knee, e * 0.8, -0.095, mirror([[-0.012, 0.024], [0.012, 0.028], [0.02, 0], [0.004, -0.028], [-0.014, -0.012]], e), { lift: 0.0125, thick: 0.001, bevel: 0.0008 });
        armorOn(lower, bone, knee, e * 0.8, -0.095, mirror([[-0.0095, 0.021], [0.0105, 0.0245], [0.017, 0], [0.003, -0.024], [-0.0115, -0.0105]], e), { lift: 0.0105, thick: 0.001, bevel: 0.001, tier: 0 });
      }
      armorOn(lower, petrol, knee, Math.PI, -0.2, [[-0.05, 0.106], [0.05, 0.106], [0.04, -0.1], [-0.04, -0.1]], { ...flat, lift: 0.02 });
      armorOn(lower, bone, knee, 0, -0.22, [[-0.03, 0.14], [0.03, 0.14], [0.026, 0.02], [0.018, -0.17], [-0.018, -0.17], [-0.026, 0.02]], { ...flat, thick: 0.005 });
      crease(lower, knee, 0, -0.34, [[-0.05, 0.02], [-0.02, 0], [0.02, 0], [0.05, 0.02]], 0.0325);
      only = 'mark43'; // Goldeinsätze neben dem Knie, darunter der geriffelte rote Block
      for (const e of [-1, 1]) {
        armorOn(lower, bone, knee, e * 0.95, 0.0, mirror([[-0.014, 0.05], [0.012, 0.056], [0.016, -0.01], [0, -0.036], [-0.014, -0.01]], e), flat);
        armorOn(lower, bone, knee, e * 0.75, -0.085, mirror([[0.0, 0.034], [0.026, 0.03], [0.02, -0.03], [-0.006, -0.05], [-0.014, -0.006]], e), flat);
      }
      armorOn(lower, petrol, knee, 0, -0.092, [[-0.038, 0.024], [0.038, 0.024], [0.044, 0], [0.026, -0.04], [-0.026, -0.04], [-0.044, 0]], flat);
      for (const y of [0.01, -0.004, -0.018]) crease(lower, knee, 0, -0.092, [[-0.026, y], [0.026, y]]);
      armorOn(lower, steel, knee, s * 1.35, -0.2, mirror([[-0.018, 0.07], [0.006, 0.04], [0.014, -0.02], [0.006, -0.09], [-0.012, -0.07], [-0.01, 0]], s), flat);
      crease(lower, knee, 0, -0.22, [[-0.05, 0.06], [-0.03, 0.03], [-0.03, 0], [0.03, 0], [0.03, 0.03], [0.05, 0.06]], 0.0125);
      crease(lower, knee, 0, -0.38, [[-0.05, 0.02], [-0.02, 0], [0.02, 0], [0.05, 0.02]], 0.0125);
      only = 'mark46'; // schwarzes Rippengelenk im Knie, silberne Bahnen am Schienbein, oben außen ein Licht
      armorOn(lower, seam, knee, 0, 0.0, [[-0.05, 0.07], [0.05, 0.07], [0.052, -0.06], [0.03, -0.09], [-0.03, -0.09], [-0.052, -0.06]], { lift: 0.014, thick: 0.01, bevel: 0.005 });
      for (let i = 0; i < 5; i++) armorOn(lower, steel, knee, 0, 0.05 - i * 0.027, [[-0.042, 0.008], [0.042, 0.008], [0.042, -0.006], [-0.042, -0.006]], { lift: 0.02, thick: 0.004, bevel: 0.003, tier: 0 });
      armorOn(lower, petrol, knee, 0, -0.23, [[-0.04, 0.12], [0.04, 0.12], [0.05, 0.02], [0.03, -0.16], [-0.03, -0.16], [-0.05, 0.02]], flat);
      crease(lower, knee, 0, -0.23, [[0, 0.11], [0, -0.14]]);
      armorOn(lower, silver, knee, s * 1.25, -0.12, mirror([[-0.012, 0.05], [0.012, 0.054], [0.02, 0.01], [0.004, -0.06], [-0.018, -0.02]], s), flat);
      lamp(lower, knee, s * 1.25, -0.105, 0, 1, 0, 0.01);
      armorOn(lower, silver, knee, -s * 0.95, -0.25, mirror([[0.0, 0.13], [0.016, 0.12], [0.006, 0.02], [0.014, -0.1], [0.026, -0.16], [0.002, -0.17], [-0.008, -0.08], [-0.01, 0.02]], s), flat);
      only = 'mark45'; // Gold und Stahl als V unter dem Knie, davon läuft eine Stahlleiste bis zum Knöchel
      armorOn(lower, steel, knee, 0, -0.1, [[-0.026, 0.034], [0.026, 0.034], [0.024, -0.01], [0.012, -0.05], [-0.012, -0.05], [-0.024, -0.01]], { ...flat, lift: 0.015 });
      for (const e of [-1, 1]) armorOn(lower, bone, knee, 0, -0.09, mirror([[0.028, 0.03], [0.05, 0.06], [0.056, 0.05], [0.034, -0.02], [0.018, -0.06], [0.014, -0.05]], e), flat);
      armorOn(lower, steel, knee, 0, -0.27, strip([[0, 0.13], [0, 0.02], [-s * 0.03, -0.14]], 0.0045), flat);
      for (const e of [-1, 1]) armorOn(lower, seam, knee, e * 1.1, -0.2, mirror(strip([[-0.014, 0.08], [0.002, 0.03], [-0.004, -0.04], [-0.02, -0.08]], 0.0035), e), { lift: 0.0125, thick: 0.001, bevel: 0.0008 });
      crease(lower, knee, 0, -0.36, [[-0.05, 0.03], [-0.02, 0], [0.02, 0], [0.05, 0.03]], 0.0125);
      only = 'mark50'; // hohe, glatte Kniekappe, darunter gestaffelte Silberbögen; am Knöchel laufen sie wieder zusammen
      armorOn(lower, petrol, knee, 0, -0.03, [[-0.056, 0.03], [-0.048, 0.062], [-0.026, 0.086], [0.026, 0.086], [0.048, 0.062], [0.056, 0.03], [0.056, -0.02], [0.046, -0.054], [0.022, -0.08], [-0.022, -0.08], [-0.046, -0.054], [-0.056, -0.02]], { lift: 0.014, thick: 0.01, bevel: 0.009, tier: 0 });
      for (let i = 0; i < 3; i++) vein(lower, knee, 0, -0.128 - i * 0.026, [[-0.088, 0.09], [-0.068, 0.05], [-0.03, 0.006], [-0.018, 0], [0.018, 0], [0.03, 0.006], [0.068, 0.05], [0.088, 0.09]], i === 2 ? 0.006 : 0.0034);
      for (let i = 0; i < 2; i++) vein(lower, knee, 0, -0.4 - i * 0.014, [[-0.085, 0.08], [-0.055, 0.02], [-0.03, 0], [0.03, 0], [0.055, 0.02], [0.085, 0.08]], 0.0032);
      only = 'mark22';
      cover(lower, bone, knee, -0.436, -0.414, 0.015);
      early('shin', { lower, knee, s });
      const ankle = joint(0, -SHIN, 0, knee);
      part(hull(BOOT, { high: 0.03 }), dark, 0, 0, 0, ankle);
      cover(BOOT, steel, ankle, -0.098, -0.082, 0.004); // Sohle
      cover(BOOT, petrol, ankle, -0.08, -0.012, 0.006);
      nozzle(0, -0.066, -0.02, 0.04, ankle);       // Schubring in der Sohle
      part(band(0.034, 0.007), glow, 0, -0.1, -0.02, ankle);
      part(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.051, 0.045, 0.064), petrol, 0, -0.082, -0.15, ankle);
      armorOn(BOOT, dark, ankle, 0, 0.012, [[-0.032, 0.012], [0.032, 0.012], [0.03, -0.012], [-0.03, -0.012]], { lift: 0.006, thick: 0.008, bevel: 0.004 });
      only = REDS;
      cover(lower, petrol, knee, -0.5, -0.42, 0.006);
      cover(BOOT, petrol, ankle, -0.02, 0.06, 0.007);
      only = ['mark40', 'mark38'];
      cover(BOOT, petrol, ankle, -0.02, 0.05, 0.008);
      armorOn(BOOT, petrol, ankle, 0, -0.03, [[-0.05, 0.04], [0.05, 0.04], [0.06, -0.02], [-0.06, -0.02]], { lift: 0.01, thick: 0.007, bevel: 0.004, tier: 0 });
      only = 'mark38'; // drei Zehenblöcke
      for (const x of [-0.034, 0, 0.034]) part(plate([[-0.013, -0.02], [0.013, -0.02], [0.013, 0.012], [0.008, 0.02], [-0.008, 0.02], [-0.013, 0.012]], 0.05, 0.005), petrol, x, -0.072, -0.19 + Math.abs(x) * 0.5, ankle);
      only = 'mark39';
      cover(BOOT, scales, ankle, -0.05, 0.06, 0.0085);
      part(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.054, 0.048, 0.067), scales, 0, -0.082, -0.15, ankle);
      for (const e of [-1, 1]) armorOn(BOOT, petrol, ankle, e * 1.35, -0.05, mirror([[-0.09, 0.016], [0.05, 0.03], [0.06, -0.026], [-0.1, -0.026]], e), { lift: 0.01, thick: 0.009, bevel: 0.005, tier: 0 });
      only = 'mark41'; // Kupferspitze mit Gelenkring, sonst schwarz
      cover(BOOT, petrol, ankle, -0.02, 0.06, 0.007);
      part(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.055, 0.049, 0.069), bone, 0, -0.082, -0.15, ankle);
      for (const e of [-1, 1]) {
        armorOn(BOOT, bone, ankle, e * 1.15, -0.05, mirror(strip([[-0.07, -0.018], [0.0, -0.016]], 0.009), e), { ...wire, lift: 0.009 });
        ring(BOOT, bone, ankle, e * 1.4, -0.054, oval(0, 0, 0.015, 0.015, 10), 0.0045, { ...wire, lift: 0.012 });
        guts(BOOT, ankle, e * 1.8, -0.02, 0.05, 0.03, 22, 71 + e, steel, 0.009);
      }
      only = 'mark42'; // goldener Spann über roter Spitze und Ferse, dazwischen ein Stahlstreifen
      cover(BOOT, bone, ankle, -0.034, 0.06, 0.0085);
      armorOn(BOOT, bone, ankle, 0, -0.04, [[-0.05, 0.03], [0.05, 0.03], [0.056, -0.004], [0.03, -0.024], [-0.03, -0.024], [-0.056, -0.004]], { lift: 0.008, thick: 0.005, bevel: 0.003, tier: 0 });
      for (const e of [-1, 1]) armorOn(BOOT, silver, ankle, e * 1.3, -0.03, mirror(strip([[-0.06, -0.034], [-0.01, -0.012], [0.012, 0.024], [0.016, 0.07]], 0.007), e), { lift: 0.009, thick: 0.004, bevel: 0.002, tier: 0 });
      only = ['mark47', 'mark46']; // Lüftung auf dem Spann
      armorOn(BOOT, silver, ankle, 0, -0.03, [[-0.024, 0.012], [0.024, 0.012], [0.022, -0.01], [-0.022, -0.01]], { lift: 0.006, thick: 0.003, bevel: 0.002, tier: 0 });
      for (const x of [-0.01, 0, 0.01]) crease(BOOT, ankle, 0, -0.03, [[x, 0.008], [x, -0.007]], 0.0145, 0.0012);
      only = ['mark50', 'mark45'];
      for (const e of [-1, 1]) vein(BOOT, ankle, e * 1.5, -0.045, mirror([[-0.09, -0.012], [-0.05, -0.012], [-0.02, 0.008], [0.03, 0.008], [0.05, 0.03]], e), 0.0035);
      early('boot', { lower, knee, ankle, s });
      return { hip, knee, ankle };
    });

    // Raketenstufe: Schalen wachsen von der Hüfte abwärts um beide Beine zusammen
    this.rocket = joint(0, 0, 0, this.body);
    this.rocket.visible = false;
    const hung = (geometry, material, parent, y = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = y;
      mesh.castShadow = material !== glow;
      parent.add(mesh);
      return mesh;
    };
    this.stages = [
      [0.04, [[0.17, 0], [0.225, -0.06], [0.24, -0.2], [0.235, -0.31]], petrol],
      [-0.28, [[0.225, 0], [0.25, -0.03], [0.258, -0.18], [0.25, -0.33]], bone],
      [-0.62, [[0.24, 0], [0.258, -0.03], [0.25, -0.2], [0.225, -0.36]], petrol],
      [-0.98, [[0.215, 0], [0.225, -0.03], [0.19, -0.14], [0.13, -0.22]], bone],
      [-1.17, [[0.12, 0], [0.15, -0.08], [0.225, -0.24], [0.27, -0.42]], steel],
    ].map(([y, profile, material]) => {
      const stage = joint(0, y, 0, this.rocket);
      hung(shell(profile), material, stage);
      return stage;
    });
    steel.side = THREE.DoubleSide; // Düsenglocke ist innen hohl
    for (const i of [0, 1, 2]) hung(band(0.252 - (i === 2 ? 0.024 : 0), 0.009), i === 1 ? glow : seam, this.stages[i], [-0.31, -0.33, -0.35][i]);
    hung(band(0.268, 0.013), glow, this.stages[4], -0.415);
    this.fins = [0, 1, 2].map(i => {
      const root = joint(0, -0.05, 0, this.stages[2]);
      root.rotation.y = Math.PI / 2 + i * Math.PI * 2 / 3;
      const fin = joint(0.23, 0, 0, root);
      hung(plate([[0, 0], [0.32, -0.36], [0.32, -0.56], [0.03, -0.4]], 0.022, 0.01), petrol, fin);
      return fin;
    });
    this.exhaust = joint(0, -0.36, 0, this.stages[4]);
    for (const [material, width, length] of [[coreMaterial, 0.15, 1.7], [jacketMaterial, 0.25, 3.4]]) {
      const flame = new THREE.Mesh(flameGeometry, material);
      flame.scale.set(width, length, width);
      this.exhaust.add(flame);
    }

    // Offene Schalen brauchen beidseitiges Zeichnen
    for (const material of [petrol, bone]) material.side = THREE.DoubleSide;
    this.markRest(petrol);
    for (const layer of this.under) Object.assign(layer, { size: layer.mesh.scale.clone(), seat: layer.mesh.position.clone() });
    for (const flapping of this.panels) flapping.seat = flapping.hinge.position.clone();
    for (const piece of this.pieces) {
      piece.seat = piece.mesh.position.clone();
      piece.home = piece.seat.clone();
      piece.turn = piece.mesh.quaternion.clone();
      piece.size = piece.mesh.scale.clone();
      piece.from = new THREE.Vector3();
    }
  }

  // Jede Panzerplatte merkt sich, wo sie am stehenden Körper sitzt, damit Verläufe über Plattengrenzen hinweg passen
  markRest(material) {
    this.group.updateMatrixWorld(true);
    const at = new THREE.Vector3();
    for (const piece of this.pieces) {
      const { mesh, zone } = piece;
      if (piece.make) { piece.stand = mesh.parent.matrixWorld.clone(); continue; }
      if (mesh.material !== material) continue;
      mesh.geometry = mesh.geometry.clone(); // manche Formen sitzen links und rechts
      const { position } = mesh.geometry.attributes;
      const rest = new Float32Array(position.count * 4);
      for (let i = 0; i < position.count; i++) {
        mesh.localToWorld(at.fromBufferAttribute(position, i));
        rest.set([at.x, at.y, at.z, zone + 10], i * 4);
      }
      mesh.geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 4));
    }
  }

  // Baut ein aufgeschobenes Teil: Form, Sitz und für den Lack die Stelle am stehenden Körper
  form(piece) {
    const { mesh, zone, stand } = piece;
    const key = this.pieces.indexOf(piece);
    if (!FORMS.has(key)) {
      const geometry = piece.make();
      geometry.computeBoundingBox();
      const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
      const { position } = geometry.attributes;
      if (mesh.material === this.armor) {
        const at = new THREE.Vector3();
        const rest = new Float32Array(position.count * 4);
        for (let i = 0; i < position.count; i++) {
          at.fromBufferAttribute(position, i).applyMatrix4(stand);
          rest.set([at.x, at.y, at.z, zone + 10], i * 4);
        }
        geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 4));
      }
      FORMS.set(key, { geometry: geometry.translate(-middle.x, -middle.y, -middle.z), middle });
    }
    const { geometry, middle } = FORMS.get(key);
    mesh.geometry = geometry;
    piece.seat.copy(middle);
    piece.make = null;
  }

  // ---------- Anzüge ----------

  // Gehört das Teil zum getragenen Anzug?
  fits({ only }) {
    return !only || only === this.suit.id || (Array.isArray(only) && only.includes(this.suit.id));
  }

  // Anzugwerte samt Passiven aus dem Skilltree
  tune(values) {
    const tuning = { ...TUNING, ...values };
    const { drain, recharge } = this.passives;
    tuning.boostDrain *= drain;
    tuning.hyperDrain *= drain;
    tuning.recharge *= recharge;
    return tuning;
  }

  setSuit(index) {
    this.suitIndex = index;
    const suit = this.suit = { ...SUITS[index], ...this.mods[index] };
    this.tuning = this.tune(suit.tuning);
    this.livery.liveryOn.value = suit.livery ? suit.livery.camo ? 2 : 1 : 0;
    if (suit.livery) {
      this.livery.liveryMain.value.setHex(suit.livery.main);
      this.livery.liveryFire.value.setHex(suit.livery.fire);
    }
    this.armor.color.setHex(suit.armor);
    this.trim.color.setHex(suit.trim);
    this.visor.color.setHex(suit.glow);
    this.coreGlow.color.setHex(suit.glow);
    this.nano.nanoTint.value.setHex(suit.glow);
    // Flamme etwas satter und dunkler als die Leuchtfugen
    this.jet.color.setHex(suit.glow).offsetHSL(0, 0.1, -0.2);
    this.glow.color.setHex(suit.glow);
    this.pulse.set(suit.glow);
    for (const piece of this.pieces) {
      if (piece.make && this.fits(piece)) this.form(piece);
      const bulk = girth(suit, piece.zone);
      const wide = new THREE.Vector3(bulk, 1, bulk);
      piece.home.copy(piece.seat).multiply(wide);
      piece.mesh.scale.copy(piece.size).multiply(wide);
      piece.full = piece.mesh.scale.clone();
    }
    // Unteranzug und Klappen wachsen mit, sonst klafft oder versinkt der Panzer
    const wider = new THREE.Vector3();
    for (const { mesh, zone, size, seat } of this.under) {
      wider.set(girth(suit, zone), 1, girth(suit, zone));
      mesh.scale.copy(size).multiply(wider);
      mesh.position.copy(seat).multiply(wider);
    }
    const chest = girth(suit, ZONE.chest);
    wider.set(chest, 1, chest);
    for (const { hinge, seat } of this.panels) {
      hinge.position.copy(seat).multiply(wider);
      hinge.position.z += (REAR[suit.id] ?? 0) * chest;
    }
    this.breadth = suit.breadth ?? 1 + (chest - 1) * 0.8; // Abstand der Schultern und Hüften
    this.stance = suit.stance ?? 1 + (girth(suit, ZONE.thigh) - 1) * 0.8;
    // Raketenstufe und Flammen passen zum Umfang
    this.rocket.scale.set(suit.huge ? 1.45 : 1, 1, suit.huge ? 1.3 : 1);
    this.showPieces(this.suited);
    if (this.persona) this.wearPersona();
  }

  // Sentry und Void (siehe goldkraft.js): eigene Werte statt des Anzugs, unberührt von Skilltree und Umbauten. null = wieder der Anzug
  setPersona(persona) {
    this.persona = persona;
    if (persona) this.wearPersona();
    else this.setSuit(this.suitIndex);
  }

  wearPersona() {
    const { name, glow, tuning, hover, integrity } = this.persona;
    this.suit = { ...this.mods[this.suitIndex], id: SUITS[this.suitIndex].id, name, glow, tuning, hover, spread: [0.13, 0.03], bulk: 1 };
    this.tuning = { ...TUNING, ...tuning };
    this.pulse.set(glow);
    this.breadth = 0.91;
    this.stance = 1.04;
    this.vigor.max = integrity;
  }

  // Alle Teile an ihrem Platz zeigen oder ausblenden
  showPieces(visible) {
    for (const piece of this.pieces) {
      const { mesh, home, turn, full } = piece;
      mesh.visible = visible && this.fits(piece);
      mesh.position.copy(home);
      mesh.quaternion.copy(turn);
      if (full) mesh.scale.copy(full);
    }
    for (const { sleeve, rod } of this.struts) sleeve.visible = rod.visible = visible;
    // Unter der Panzerung sitzt der Kern hinter dem Reaktor
    this.core.position.z = !visible ? -this.outfit.front : -0.1 * girth(this.suit, ZONE.chest);
  }

  // Person im Anzug neu aufbauen, siehe charakter.js
  setCharacter(character) {
    this.outfit?.dispose();
    this.character = character;
    this.outfit = dressCharacter(this, character, ZONE);
    if (this.suit && !this.suited) this.core.position.z = -this.outfit.front;
  }

  // Den Nano-Anzug hat man immer dabei: als Magnetkern auf der Brust
  get portable() { return !!this.suit.nano; }

  // Ist diese Zone schon unter der Panzerung verschwunden?
  covered(zone) {
    if (this.suited) return true;
    const s = this.suitUp;
    if (!s) return false;
    if (s.nano) return this.nano.nanoFront.value > NANO_COVER[zone];
    const parts = s.groups.filter(g => g.pieces[0].zone === zone);
    return parts.length > 0 && parts.every(g => g.k > 0.9);
  }

  // Kleidung und Unteranzug wechseln sich Zone für Zone ab
  showOutfit(dt) {
    const { outfit } = this;
    if (this.persona) {
      this.slim = 0;
      this.group.scale.setScalar(1);
      this.head.position.set(0, 0.645, 0);
      this.head.scale.set(1, 1, 1);
      this.arms.forEach(({ shoulder }, i) => shoulder.position.set((i ? 1 : -1) * SHOULDER[0] * this.breadth, SHOULDER[1], 0));
      return;
    }
    const hidden = Object.values(ZONE).map(zone => this.covered(zone));
    for (const { group, zone } of outfit.groups) group.visible = !hidden[zone];
    for (const layer of this.under) layer.mesh.visible = hidden[layer.zone] && this.fits(layer);
    // Ohne Panzer sind Schultern und Hüfte schmaler
    this.slim = this.suited ? 0 : !this.suitUp ? 1 : clamp(this.slim + (hidden[ZONE.chest] ? -dt : dt) / 0.35, 0, 1);
    // Größe und Sitz des Helms gehören zum Anzug, ohne ihn gilt wieder der eigene Körper
    const { size = 1, head: [rise, reach] = [0, 0] } = this.suit;
    this.group.scale.setScalar(lerp(size, 1, this.slim));
    this.head.position.set(0, lerp(0.645 + rise, 0.645, this.slim), lerp(reach, 0, this.slim));
    this.head.scale.set(...(MASKS[this.suit.id].size ?? [1, 1, 1]).map(k => lerp(k, 1, this.slim)));
    this.arms.forEach(({ shoulder }, i) => shoulder.position.set((i ? 1 : -1) * lerp(SHOULDER[0] * (this.breadth ?? 1), outfit.shoulder, this.slim), lerp(SHOULDER[1], 0.5, this.slim), 0));
    this.face.scale.setScalar(hidden[ZONE.helmet] ? 1 : outfit.headScale);
    this.face.position.y = hidden[ZONE.helmet] ? 0 : -outfit.headDrop;
    // Zopf, Schal und Umhang wehen dem Tempo hinterher
    const drag = clamp(Math.hypot(this.velocity.x, this.velocity.z) / 10, 0, 1.4) + clamp(-this.velocity.y / 14, 0, 1.6);
    for (const { node, amount } of outfit.swinging) node.rotation.x = -amount * (drag * 0.75 + Math.sin(this.time * (2 + drag * 7)) * (0.03 + drag * 0.07));
  }

  undress() {
    this.nano.nanoFront.value = 1000;
    this.suited = false;
    this.suitUp = null;
    this.showPieces(false);
  }

  // Roboterarme setzen den Anzug in Baugruppen an. trays: Magazine in Weltkoordinaten, je Arm eines
  startSuitUp(trays) {
    this.undress();
    this.velocity.set(0, 0, 0);
    this.suitUp = { time: 0, clock: 0, end: SUIT_TIME, groups: this.planGroups(trays) };
  }

  // Dasselbe rückwärts und schneller
  stripSuit(trays) {
    this.velocity.set(0, 0, 0);
    this.suited = false;
    this.maskOpen = false;
    this.suitUp = { time: 0, clock: SUIT_TIME, end: SUIT_TIME / 2.6, reverse: true, groups: this.planGroups(trays) };
    this.suitUp.groups.forEach(g => { g.k = 1; });
  }

  // Teile einer Zone und Seite bewegen sich als eine Schale
  planGroups(trays) {
    this.group.updateMatrixWorld(true);
    const groups = [];
    for (const [name, start, level] of STEPS) {
      const halves = { '-1': [], 1: [] };
      this.pieces.filter(p => p.zone === ZONE[name] && this.fits(p)).forEach((piece, i) => {
        const at = piece.mesh.parent.localToWorld(piece.home.clone());
        const x = this.group.worldToLocal(at.clone()).x;
        const side = name === 'helmet' ? -1 : name === 'visor' ? 1 : Math.abs(x) < 0.02 ? (i % 2 ? 1 : -1) : Math.sign(x);
        halves[side].push({ piece, at });
      });
      for (const side of [-1, 1]) {
        const list = halves[side];
        if (!list.length) continue;
        const middle = list.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(list.length);
        const shift = trays[level + side].clone().sub(middle);
        for (const { piece, at } of list) piece.mesh.parent.worldToLocal(piece.from.copy(at).add(shift));
        const anchor = list.reduce((a, b) => (a.at.distanceTo(middle) <= b.at.distanceTo(middle) ? a : b)).piece.mesh;
        groups.push({ arm: level + side, side, start, k: 0, anchor, pieces: list.map(l => l.piece) });
      }
    }
    return groups;
  }

  // reverse = Anzug zieht sich in den Kern zurück. Im Sturz geht es schneller, und der Fall läuft weiter
  startNano(reverse) {
    const rush = !reverse && this.peak !== null;
    if (!rush) this.velocity.set(0, 0, 0);
    this.suited = false;
    this.maskOpen = false;
    this.showPieces(true);
    this.nano.nanoFront.value = reverse ? NANO_REACH : 0;
    this.suitUp = { time: 0, end: rush ? RUSH_TIME : reverse ? 2 : 3.6, nano: true, reverse, rush, begun: false };
  }

  updateNano() {
    const { time, end, reverse, rush } = this.suitUp;
    const start = rush ? 0.1 : 0.7;
    this.core.getWorldPosition(this.nano.nanoCore.value);
    const grown = smoothstep(time, start, rush ? end : end - 0.3);
    const front = (reverse ? 1 - grown : grown) * NANO_REACH;
    this.nano.nanoFront.value = front;
    if (time >= start) {
      if (!this.suitUp.begun) {
        this.suitUp.begun = true;
        this.events.push({ type: reverse ? 'nanoBack' : 'nano', strength: 1, position: this.nano.nanoCore.value.clone(), velocity: this.velocity });
      }
      // Glitzern dort, wo die Kristallfront gerade steht
      const at = new THREE.Vector3();
      for (let i = 0; i < 10; i++) {
        const piece = this.pieces[Math.floor(Math.random() * this.pieces.length)];
        if (!piece.mesh.visible) continue;
        piece.mesh.getWorldPosition(at);
        if (Math.abs(at.distanceTo(this.nano.nanoCore.value) - front) < 0.2) this.events.push({ type: 'frost', strength: 1, position: at.clone(), velocity: this.velocity });
      }
    }
    if (time >= end) this.skipSuitUp();
  }

  // Ablauf sofort abschließen
  skipSuitUp() {
    if (!this.suitUp.reverse) { this.finishSuitUp(); return; }
    this.undress();
  }

  updateSuitUp(dt) {
    const time = this.suitUp.time += dt;
    if (this.suitUp.nano) { this.updateNano(); return; }
    const { groups, reverse, end } = this.suitUp;
    const clock = this.suitUp.clock = reverse ? SUIT_TIME * (1 - time / end) : time;
    for (const group of groups) {
      const k = clamp((clock - group.start) / PIECE_FLIGHT, 0, 1);
      if (k === group.k && (k === 0 || k === 1)) continue;
      const before = group.k;
      group.k = k;
      // Zügig heran, kurz davor abbremsen, dann einrasten
      const p = k < 0.8 ? smoothstep(k, 0, 0.8) * 0.95 : lerp(0.95, 1, ((k - 0.8) / 0.2) ** 3);
      for (const { mesh, from, home } of group.pieces) {
        mesh.visible = k > 0;
        mesh.position.lerpVectors(from, home, p);
      }
      if (before === 0 && !reverse) this.emit('servo');
      if ((k === 1 && !reverse) || (before === 1 && reverse)) this.events.push({ type: 'clamp', strength: 1, position: group.anchor.getWorldPosition(new THREE.Vector3()), velocity: this.velocity });
    }
    if (reverse) for (const { sleeve, rod } of this.struts) sleeve.visible = rod.visible = false;
    if (time >= end) this.skipSuitUp();
  }

  finishSuitUp() {
    if (this.peak !== null && this.velocity.y < -8) { // Triebwerke fangen den Sturz ab, statt dass er in der Luft stehen bleibt
      this.flying = true;
      this.emit('rocket');
    }
    this.peak = null;
    this.suitUp = null;
    this.nano.nanoFront.value = 1000;
    this.maskOpen = false;
    this.suited = true;
    this.showPieces(true);
    this.emit('visor');
  }

  // Nur der Magnetkern eines Nano-Anzugs, für den Sockel im Labor
  makeCore(index) {
    const { glow } = SUITS[index];
    const copy = this.core.clone(true);
    copy.visible = true;
    copy.traverse(o => {
      if (o.material !== this.coreGlow && o.material !== this.coreDeep) return;
      o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(o.material === this.coreDeep ? 0.5 : 0.95) });
    });
    copy.scale.setScalar(2);
    return copy;
  }

  // Standbild eines Anzugs für das Regal in der Halle; whole = auch die unsichtbaren Teile der anderen Anzüge behalten
  makeMannequin(index, whole = false) {
    const worn = this.suitIndex;
    const { suited, heading } = this;
    this.suited = true;
    this.maskOpen = false;
    this.mask = spring();
    this.setSuit(index);
    this.heading = 0;
    this.animate(0.016, { forward: 0, right: 0, up: 0, boost: false }, { yaw: 0, pitch: 0 });
    const materials = new Map();
    const twin = material => {
      if (!materials.has(material)) {
        const other = material.clone();
        // Kopien verlieren den Lack-Shader; er bekommt sie hier mit festen Werten, damit das Regal den Anzugwechsel nicht mitmacht
        if (material === this.armor || material === this.trim) growable(other, frozenLook(this));
        materials.set(material, other);
      }
      return materials.get(material);
    };
    const copy = whole ? this.group.clone(true) : melt(this.group, twin);
    if (whole) copy.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.blending === THREE.AdditiveBlending) o.visible = false;
      o.material = twin(o.material);
    });
    this.heading = heading;
    this.suited = suited;
    this.setSuit(worn);
    return copy;
  }

  // Der eigene Anzug als leere Hülle, die sich öffnen und wieder schließen kann (siehe sentry.js)
  // index: ein anderer als der getragene Anzug, siehe einstieg.js
  makeSentry(index = this.suitIndex) {
    const { flying, suitIndex: worn } = this;
    this.flying = false;
    const figure = this.makeMannequin(index, true);
    this.flying = flying;
    if (index !== worn) this.setSuit(index);
    figure.position.set(0, 0, 0);
    figure.rotation.set(0, 0, 0);
    figure.visible = true;
    // Zu jedem Teil der Figur das Gegenstück in der Kopie
    const copies = [];
    figure.traverse(o => copies.push(o));
    const twin = new Map();
    let count = 0;
    this.group.traverse(o => twin.set(o, copies[count++]));
    if (this.tag) twin.get(this.tag).removeFromParent();
    twin.get(this.body).visible = true;
    twin.get(this.head).visible = true;
    twin.get(this.core).visible = true;
    twin.get(this.face).visible = false;
    figure.updateMatrixWorld(true);

    const shells = [];
    const known = new Set();
    const spread = (object, shift) => shells.push({ object, home: object.position.clone(), shift: shift.applyQuaternion(object.parent.getWorldQuaternion(new THREE.Quaternion()).invert()) });
    const middle = new THREE.Vector3();
    for (const piece of this.pieces) {
      const mesh = twin.get(piece.mesh);
      known.add(mesh);
      if (!this.fits(piece)) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      mesh.localToWorld(mesh.geometry.boundingBox.getCenter(middle));
      const side = Math.abs(middle.x) < 0.03 ? 0 : Math.sign(middle.x);
      const front = middle.z < -0.04;
      const { zone } = piece;
      spread(mesh, zone === ZONE.visor ? new THREE.Vector3(0, 0.34, -0.1)
        : zone === ZONE.helmet ? new THREE.Vector3(0, 0.2, 0.2)
        : zone === ZONE.chest || zone === ZONE.hip ? new THREE.Vector3(side * (front ? 0.36 : 0.1), 0, front ? -0.16 : 0.2)
        : new THREE.Vector3(side * 0.2, 0, front ? -0.06 : 0.12));
    }
    spread(twin.get(this.core), new THREE.Vector3(-0.36, 0, -0.16));
    // Unteranzug und Gestänge: innen ist die Hülle leer, solange sie offen steht
    const inside = [];
    twin.get(this.body).traverse(o => {
      if (o.isMesh && o.visible && !known.has(o) && o.material.blending !== THREE.AdditiveBlending) inside.push(o);
    });
    const coreMeshes = new Set(twin.get(this.core).children);
    const visor = twin.get(this.pieces.find(p => p.mesh.material === this.visor && this.fits(p)).mesh).material;
    const shine = visor.color.clone();
    const flames = this.flames.filter(f => this.fits(f.userData)).map(f => twin.get(f));
    const parts = this.pieces.filter(p => this.fits(p)).map(p => ({ mesh: twin.get(p.mesh), zone: p.zone }));
    const both = (list, name) => list.map(limb => twin.get(limb[name]));
    const bones = {
      body: twin.get(this.body), waist: twin.get(this.waist), head: twin.get(this.head), mask: twin.get(this.maskHinge),
      shoulder: both(this.arms, 'shoulder'), elbow: both(this.arms, 'elbow'), hip: both(this.legs, 'hip'), knee: both(this.legs, 'knee'), ankle: both(this.legs, 'ankle'),
    };
    const [armOut, legOut] = this.suit.spread ?? [0, 0];
    if (index !== worn) this.setSuit(worn);
    return {
      figure, parts, bones, inside, seat: this.maskSeat,
      // Haltung setzen: arm und leg = [vor, seitlich, gebeugt, einwärts], beide Seiten gespiegelt; die Füße bleiben, wo sie sind
      pose({ waistX, headX, arm, leg }) {
        bones.waist.rotation.set(waistX, 0, 0);
        bones.head.rotation.set(headX, 0, 0);
        for (const i of [0, 1]) {
          const s = i ? 1 : -1;
          bones.shoulder[i].rotation.set(arm[0], s * (arm[3] ?? 0), s * (arm[1] + armOut * Math.max(0, Math.cos(arm[0]))));
          bones.elbow[i].rotation.x = arm[2];
          bones.hip[i].rotation.set(leg[0], 0, s * (leg[1] + legOut));
          bones.knee[i].rotation.x = leg[2];
          bones.ankle[i].rotation.x = -leg[0] - leg[2];
        }
        const shin = leg[0] + leg[2];
        bones.body.position.set(0, HIP_DROP + THIGH * Math.cos(leg[0]) + SHIN * Math.cos(shin) + FOOT, THIGH * Math.sin(leg[0]) + SHIN * Math.sin(shin));
      },
      shineAt(k) { visor.color.copy(shine).multiplyScalar(k); },
      open(k) {
        for (const { object, home, shift } of shells) object.position.copy(home).addScaledVector(shift, k);
        for (const mesh of inside) mesh.visible = k < 0.03 || coreMeshes.has(mesh);
      },
      // Augen leuchten im Wächter-Modus langsam auf und ab
      pulse(time) { visor.color.copy(shine).multiplyScalar(0.62 + 0.38 * Math.sin(time * 2.4)); },
      burn(power) {
        for (const flame of flames) {
          flame.visible = power > 0;
          flame.scale.set(1.2, power * (1.1 + Math.random() * 0.5), 1.2);
          for (const mesh of flame.children) mesh.visible = true;
        }
      },
      dispose() {
        figure.removeFromParent();
        figure.traverse(o => { if (o.isMesh) o.material.dispose(); }); // Formen und Texturen gehören der Figur
      },
    };
  }

  // Spiegelung des Himmels auf dem Metall
  setEnvironment(texture) {
    for (const material of this.materials) {
      material.envMap = texture;
      material.envMapIntensity = 1.3;
      material.needsUpdate = true;
    }
  }

  buildShots(scene) {
    this.pulse = new PulseLook();
    for (let i = 0; i < 20; i++) {
      const mesh = this.pulse.dress(new THREE.Group());
      mesh.visible = false;
      scene.add(mesh);
      this.shots.push({ mesh, velocity: new THREE.Vector3(), life: 0 });
    }
  }

  // ---------- Aktionen ----------

  emit(type, strength = 1) {
    this.events.push({ type, strength, position: this.position.clone(), velocity: this.velocity.clone() });
  }

  shoot(aimPoint) {
    const shot = this.shots.find(s => s.life <= 0);
    if (!this.suited || this.cooldown > 0 || this.energy < this.tuning.shotCost || !shot) return null;
    this.cooldown = this.tuning.shotCooldown;
    this.aimTime = 0.35;
    this.energy -= this.tuning.shotCost;
    this.shotSide *= -1;
    // Startpunkt auf Schulterhöhe, damit der Schuss auch bei halb gehobenem Arm stimmt
    this.arms[this.shotSide < 0 ? 0 : 1].shoulder.getWorldPosition(shot.mesh.position);
    shot.velocity.copy(aimPoint).sub(shot.mesh.position).normalize();
    shot.mesh.position.addScaledVector(shot.velocity, 0.8);
    shot.velocity.multiplyScalar(this.tuning.shotSpeed);
    shot.mesh.lookAt(aimPoint);
    shot.mesh.scale.setScalar(this.tuning.shotSize);
    shot.mesh.visible = true;
    shot.life = this.tuning.shotLife;
    this.emit('shot');
    return shot;
  }

  takeHit() { if (!this.persona?.guard) this.vigor.hit(this.persona?.hit); }

  startRoll(direction) {
    if (!this.flying || this.roll > 0 || !this.suited) return;
    this.roll = this.tuning.rollTime;
    this.rollDirection = direction;
    this.velocity.x += Math.cos(this.heading) * direction * this.tuning.rollKick;
    this.velocity.z -= Math.sin(this.heading) * direction * this.tuning.rollKick;
    this.emit('roll');
  }

  // Überschall an oder aus. Rückgabe: Hinweis, falls es gerade nicht geht
  toggleHyper() {
    if (this.hyper) { this.stopHyper(); return null; }
    if (!this.suited || this.suitUp) return null;
    if (!this.tuning.hyperSpeed) return `${this.suit.name} ist zu schwer für Überschall`;
    if (!this.flying) return 'Für Überschall erst abheben';
    if (this.exhausted || this.energy < 25) return 'Zu wenig Energie für Überschall';
    this.hyper = true;
    this.emit('rocket');
    return null;
  }

  stopHyper() {
    if (!this.hyper) return;
    this.hyper = this.mach = false;
    this.emit('rocketOff');
  }

  // Volles Tempo, vor dem Kartenrand rechtzeitig langsamer
  hyperLimit() {
    const { x, z } = this.position;
    const v = this.velocity;
    const time = Math.min(
      ((v.x > 0 ? BOUNDS.x - x : BOUNDS.x + x)) / Math.max(1, Math.abs(v.x)),
      ((v.z > 0 ? BOUNDS.z - z : z - BOUNDS.west)) / Math.max(1, Math.abs(v.z))
    );
    const { boostSpeed, hyperSpeed } = this.tuning;
    return lerp(boostSpeed, clamp(time * this.speed * 0.9, boostSpeed, hyperSpeed), this.fuse);
  }

  // input: { forward, right, up (je -1..1), boost }, look: { yaw, pitch }
  update(dt, input, look) {
    this.time += dt;
    // Beim Anlegen bleibt der Pilot stehen
    if (this.suitUp) input = { forward: 0, right: 0, up: 0, boost: false };
    else if (!this.suited) input = { ...input, up: 0, boost: false }; // ohne Anzug nur zu Fuß
    if (this.suitUp) this.updateSuitUp(dt);
    this.vigor.update(dt);
    if (this.hyper) {
      if (!this.flying || input.forward < 0 || this.exhausted) this.stopHyper();
      else input = { ...input, forward: 1, boost: true };
    }
    this.fuse = this.flying ? clamp(this.fuse + (this.hyper ? dt : -dt) / 0.9, 0, 1) : 0;
    if (this.heroTime > HERO_LOCK) input = { forward: 0, right: 0, up: 0, boost: false };
    else if (input.forward || input.right || input.up > 0) this.heroTime = Math.min(this.heroTime, 0.4); // zügig aufstehen
    for (const timer of ['cooldown', 'aimTime', 'launchTime', 'landTime', 'heroTime', 'roll']) this[timer] = Math.max(0, this[timer] - dt);
    if (this.carried) { // Aufzug bewegt die Figur
      this.peak = null;
      input = { forward: 0, right: 0, up: 0, boost: false };
      this.velocity.set(0, 0, 0);
      this.boosting = false;
      this.energy = Math.min(100, this.energy + this.tuning.recharge * dt);
      look = { yaw: this.heading, pitch: 0 };
      if (this.stroll) { // ein paar Schritte aus dem Anzug heraus
        input = { ...input, forward: 1 };
        this.velocity.copy(this.stroll);
      }
      if (this.ride) { // Startstrecke: erst Sprint, dann volle Flughaltung
        input = { ...input, forward: 1, boost: this.flying };
        this.velocity.copy(this.ride.velocity);
        this.boosting = this.flying;
        look.pitch = this.ride.pitch;
      }
    } else this.updateMovement(dt, input, look);
    this.animate(dt, input, look);
    this.updateShots(dt);
  }

  // Kleiner Sprung ohne Anzug
  jump() {
    if (this.suited || this.suitUp || this.carried || this.peak !== null) return;
    this.peak = this.position.y;
    this.velocity.y = JUMP;
  }

  // Ohne Anzug fängt niemand den Sturz ab; start = Stelle vor diesem Schritt
  moveOnFoot(floor, start) {
    const pos = this.position;
    const wet = this.world.isWater(pos.x, pos.z) && floor === WATER_HOVER;
    if (this.peak === null) {
      if (pos.y - floor > 1.5) this.peak = pos.y; // über die Kante
      else if (wet) { // am flachen Ufer bleibt er stehen
        pos.copy(start);
        this.velocity.set(0, 0, 0);
      } else pos.y = floor;
      return;
    }
    this.peak = Math.max(this.peak, pos.y);
    if (this.velocity.y > 0 || pos.y > floor + 0.05) return;
    const drop = this.peak - floor;
    pos.y = floor;
    this.velocity.y = 0;
    this.peak = null;
    if (wet) this.fatal = 'water';
    else if (drop > SAFE_DROP) this.fatal = 'fall';
    else if (drop > 2) {
      this.landTime = 0.95;
      this.emit('land', 0.3);
    }
  }

  updateMovement(dt, input, look) {
    const pos = this.position;
    const start = pos.clone();
    const airborne = this.peak !== null;
    const moving = input.forward !== 0 || input.right !== 0;

    // Start: kurze Hocke, dann Knall. Einmal angetippt, läuft er durch.
    if (!this.flying) {
      if (this.charge === 0 && (input.up > 0 || (input.boost && moving && !this.exhausted))) {
        this.charge = 0.0001;
        this.emit('charge');
      }
      if (this.charge > 0 && (this.charge += dt) >= this.tuning.launchCharge) {
        this.charge = 0;
        this.flying = true;
        this.launchTime = 0.55;
        this.landTime = 0;
        this.emit('launch');
        this.velocity.y = this.tuning.launchSpeed;
        pos.y += 0.15;
      }
    }

    // Leere Energie sperrt den Schub, bis wieder etwas geladen ist
    if (this.energy <= 0) this.exhausted = true;
    if (this.energy > 25) this.exhausted = false;
    this.boosting = this.flying && input.boost && moving && !this.exhausted;
    this.energy = clamp(this.energy + (this.hyper ? -this.tuning.hyperDrain : this.boosting ? -this.tuning.boostDrain : this.tuning.recharge) * dt, 0, 100);

    // Zielgeschwindigkeit aus Blickrichtung und Eingabe
    const pitch = this.flying ? look.pitch : 0;
    const forward = new THREE.Vector3(
      -Math.sin(look.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(look.yaw) * Math.cos(pitch)
    );
    const right = new THREE.Vector3(Math.cos(look.yaw), 0, -Math.sin(look.yaw));
    const target = forward.multiplyScalar(input.forward).addScaledVector(right, input.right);
    if (target.lengthSq() > 1) target.normalize();
    target.multiplyScalar(!this.flying ? this.tuning.walkSpeed : this.hyper ? this.hyperLimit() : this.boosting ? this.tuning.boostSpeed : this.tuning.flySpeed);
    if (this.flying) {
      target.y += input.up * this.tuning.climbSpeed;
      target.multiplyScalar(this.thrust ?? 1); // Konsole: schub
    }
    if (this.charge > 0) target.multiplyScalar(0.3);

    const rate = this.flying ? this.tuning.accel : airborne ? 2 : moving ? 12 : 9; // ein kurzes Stück ausrutschen
    if (this.hyper) {
      // Tempo baut sich langsam auf, die Richtung folgt dem Blick trotzdem zügig
      const pace = damp(this.speed, target.length(), 1.5, dt);
      this.velocity.normalize().lerp(target.normalize(), 1 - Math.exp(-3.6 * dt)).setLength(pace);
    } else {
      this.velocity.x = damp(this.velocity.x, target.x, rate, dt);
      this.velocity.z = damp(this.velocity.z, target.z, rate, dt);
      this.velocity.y = this.flying ? damp(this.velocity.y, target.y, rate, dt) : airborne ? Math.max(this.velocity.y - GRAVITY * dt, -55) : 0;
    }
    const pace = this.speed;

    // Bei hohem Tempo in kleinen Schritten, damit keine Wand übersprungen wird
    const steps = Math.max(1, Math.ceil(this.speed * dt / 0.8));
    const ghost = this.ghost && this.flying && !this.world.underground; // Konsole: geist
    const floorAt = () => (ghost ? this.world.groundAt(pos.x, pos.z) : this.world.floorAt(pos.x, pos.z, pos.y));
    for (let i = 0; i < steps; i++) {
      pos.addScaledVector(this.velocity, dt / steps);
      if (!ghost) this.world.collide(pos, this.velocity, 0.7 * this.tall, (this.flying ? 2.35 : 1.9) * this.tall);
      if (this.flying || airborne) pos.y = Math.max(pos.y, floorAt());
    }

    // Frontal gegen eine Wand: Raketenstufe schaltet ab
    if (this.hyper && pace > 110 && this.speed < pace * 0.6) {
      this.stopHyper();
      this.emit('crash');
    }

    const floor = floorAt();
    const overWater = this.world.isWater(pos.x, pos.z) && floor < 2;
    this.altitude = pos.y - floor;
    if (this.flying) {
      if (pos.y <= floor + 0.05) {
        const impact = Math.max(0, -this.velocity.y);
        pos.y = floor;
        this.velocity.y = Math.max(0, this.velocity.y);
        const horizontal = Math.hypot(this.velocity.x, this.velocity.z);
        if (!overWater && input.up <= 0 && (impact > 26 || (pace > 50 && impact > 14))) {
          this.stopHyper();
          this.flying = this.boosting = false;
          this.roll = this.landTime = this.fuse = 0;
          this.heroTime = HERO_TIME;
          this.velocity.set(0, 0, 0);
          this.emit('hero', clamp(pace / 120, 0.5, 1));
        } else if (!overWater && input.up <= 0 && !this.boosting && horizontal < this.tuning.landSpeed) {
          this.flying = false;
          this.roll = 0;
          const strength = clamp(impact / 18, 0, 1);
          if (strength > 0.4) this.landTime = 0.95;
          this.emit('land', strength);
        }
      }
    } else if (!this.suited) this.moveOnFoot(floor, start);
    else if (overWater || pos.y - floor > 1.5) {
      this.flying = true; // über Kante oder Ufer: Triebwerke fangen ab
      this.charge = 0;
    } else {
      pos.y = floor;
    }

    const speed = this.speed;
    if (!this.supersonic && this.boosting && speed > this.tuning.sonicSpeed) {
      this.supersonic = true;
      this.emit('sonic');
    } else if (speed < this.tuning.sonicSpeed * 0.75) {
      this.supersonic = false;
    }
    if (this.hyper && !this.mach && speed > MACH) {
      this.mach = true;
      this.emit('mach');
    }
  }

  animate(dt, input, look) {
    if (this.act) { this.perform(dt); return; }
    const v = this.velocity;
    const horizontal = Math.hypot(v.x, v.z);
    const moving = input.forward !== 0 || input.right !== 0;
    const t = this.time;

    // Im Flug in Blickrichtung, am Boden in Laufrichtung drehen
    let wanted = look.yaw;
    if (!this.flying && moving && !this.helmetView) wanted = Math.atan2(-v.x, -v.z);
    const offset = Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading));
    let turn = 0;
    if (this.flying || moving || (this.helmetView && this.suited)) {
      turn = offset * (1 - Math.exp(-9 * dt));
      this.heading += turn;
    }
    this.turnRate = damp(this.turnRate, dt > 0 ? turn / dt : 0, 8, dt);

    // Geschwindigkeit und Beschleunigung aus Sicht der Figur
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const ahead = -v.x * sin - v.z * cos;
    const side = v.x * cos - v.z * sin;
    if (dt > 0) {
      const ax = (v.x - this.lastVelocity.x) / dt;
      const ay = (v.y - this.lastVelocity.y) / dt;
      const az = (v.z - this.lastVelocity.z) / dt;
      this.acceleration.x = damp(this.acceleration.x, clamp(ax * cos - az * sin, -80, 80), 10, dt);
      this.acceleration.y = damp(this.acceleration.y, clamp(ay, -80, 80), 10, dt);
      this.acceleration.z = damp(this.acceleration.z, clamp(-ax * sin - az * cos, -80, 80), 10, dt);
    }
    this.lastVelocity.copy(v);
    const accel = this.acceleration;

    // Wie stark fliegt er in Blickrichtung? 0 = schwebt schwer, 1 = schneller, wendiger Flug
    const along = ahead * Math.cos(look.pitch) + v.y * Math.sin(look.pitch);
    const braking = this.flying && input.forward <= 0 ? clamp((-accel.z - 6) / 35, 0, 1) : 0;
    const fast = this.flying ? smoothstep(along, 7, 28) * (1 - braking * 0.9) : 0;
    const boost = this.boosting ? smoothstep(along, 30, 60) : 0;
    const heavy = this.flying ? 1 - fast : 0;
    const loose = heavy * (this.persona ? 0.22 : 1); // wer nicht auf Düsen balanciert, hängt ruhig in der Luft
    const climb = Math.atan2(v.y, Math.max(Math.abs(ahead), 0.5));
    // Schub: beim Zünden zieht er sich zusammen, nach einer Weile geradeaus geht eine Faust nach vorn
    if (this.boosting && !this.surge) this.coil = 0.2;
    this.surge = this.boosting ? this.surge + dt : 0;
    this.coil = Math.max(0, this.coil - dt);
    this.steady = this.boosting && Math.abs(this.turnRate) < 0.5 && !input.right ? (this.steady ?? 0) + dt : 0;
    let run = 0;
    let quiet = 0;

    // ---- Zielpose mischen ----
    const goal = { ...(this.flying ? POSES[this.suit.hover ?? 'hover'] : POSES.stand) };
    const mix = (name, weight) => {
      if (weight > 0) for (const k of KEYS) goal[k] = lerp(goal[k], POSES[name][k], weight);
    };
    if (this.flying) {
      mix('cruise', fast);
      mix('climb', heavy * smoothstep(v.y, 4, 15));
      mix('sink', heavy * smoothstep(-v.y, 3, 14));
      mix('reverse', smoothstep(-ahead, 5, 22));
      mix('dive', fast * smoothstep(-climb, 0.45, 1.05));
      mix('boost', boost);
      const reach = boost * smoothstep(this.steady, 1.4, 2.1);
      mix('reach', reach);
      quiet = smoothstep(reach, 0, 0.6);
      mix('coil', smoothstep(this.coil, 0, 0.14) * 0.85);
      mix('rocket', this.fuse);
      mix('touchdown', heavy * smoothstep(-v.y, 3, 10) * (1 - smoothstep(this.altitude, 3, 8)));
      mix('brake', braking);
      mix('launch', smoothstep(this.launchTime, 0, 0.3) * (1 - fast));
      if (this.suit.tuck) mix('tuck', smoothstep(this.launchTime, 0.3, 0.42)); // Beine anziehen, dann strecken
      if (this.roll > 0) {
        const done = 1 - this.roll / this.tuning.rollTime;
        mix('roll', 0.95 * (1 - smoothstep(done, 0.62, 0.85)));
        mix('rollOut', smoothstep(done, 0.6, 0.82) * (1 - smoothstep(done, 0.9, 1) * 0.5));
      }
      // Sohlendüsen sollen in Verlängerung der Beine zeigen
      if (this.suit.soles) goal.ankle0 = goal.ankle1 = goal.ankle0 * 0.15;
    } else {
      const pace = clamp(horizontal / this.tuning.walkSpeed, 0, 1.2);
      run = smoothstep(horizontal, 0.4, 2.5) * (this.peak === null ? 1 : 0.2);
      // Rückwärts (Helmsicht) läuft der Zyklus rückwärts
      this.stride += horizontal * (ahead < -0.5 ? -1 : 1) * dt / cycleLength(pace);
      this.step(goal, this.stride, pace, run);
      const still = horizontal < 0.4 && !moving && !this.suitUp && !this.carried && this.peak === null && this.aimTime <= 0;
      this.idle = still ? this.idle + dt : 0;
      const calm = 1 - run;
      // Gewicht wandert von Bein zu Bein, der Brustkorb atmet, der Kopf schaut sich um
      const shift = Math.sin(t * 0.55) * calm;
      const breath = Math.sin(t * 1.7) * calm;
      goal.waistX += breath * 0.022;
      goal.waistZ += shift * 0.045;
      goal.hipZ0 += shift * 0.035;
      goal.hipZ1 -= shift * 0.035;
      goal.knee0 -= Math.max(0, shift) * 0.12;
      goal.hipX0 += Math.max(0, shift) * 0.06;
      goal.knee1 -= Math.max(0, -shift) * 0.12;
      goal.hipX1 += Math.max(0, -shift) * 0.06;
      for (const i of [0, 1]) goal['armZ' + i] += breath * 0.03;
      if (this.idle > 2) {
        goal.headY += wobble(t * 0.35, 13) * 0.45 * smoothstep(this.idle, 2, 4);
        const round = this.idle % 17;
        mix('gauntlet', smoothstep(round, 7, 7.7) * (1 - smoothstep(round, 9.6, 10.4)));
        mix('loosen', smoothstep(round, 13, 13.5) * (1 - smoothstep(round, 14.4, 15.2)));
      }
      mix('skid', !moving && this.suited ? smoothstep(horizontal, 1.5, 6) : 0);
      if (this.peak !== null) { // im Sprung Beine an, im langen Sturz rudern die Arme
        mix('leap', smoothstep(v.y, -3, 2) * 0.85);
        mix('touchdown', smoothstep(-v.y, -1, 4) * 0.8);
        const panic = smoothstep(this.peak - this.position.y, 2, 6);
        for (const i of [0, 1]) goal['armX' + i] += Math.sin(t * 13 + i * 2.4) * 1.1 * panic;
      }
      mix('suitUp', this.suitUp && !this.suitUp.rush ? 1 : 0);
      if (this.suitUp?.nano && !this.suitUp.rush) mix('core', 1 - smoothstep(this.suitUp.time, 0.85, 1.2));
      mix('crouch', this.charge > 0 ? 1 : 0);
      mix('land', this.charge > 0 ? 0 : smoothstep(this.landTime, 0, 0.35) * (moving ? 0.35 : 1));
      mix('hero', this.charge > 0 ? 0 : smoothstep(this.heroTime, 0, 0.7));
    }

    // ---- Neigung, Kurvenlage, Einsacken ----
    let lean = 0;
    let bank = 0;
    if (this.flying) {
      const drift = clamp(ahead / this.tuning.flySpeed, -0.6, 1) * 0.55;
      lean = lerp(drift, Math.PI / 2 - climb - 0.14, fast) - braking * 0.5;
      lean += (wobble(t * 0.9, 4) * 0.05 * (this.persona ? 0.3 : 1) + (this.suit.stoop ?? 0)) * heavy;
      bank = clamp(side / this.tuning.flySpeed, -1, 1) * 0.55 - this.turnRate * lerp(0.1, 0.42, fast);
      bank = clamp(bank, -1.25, 1.25) + wobble(t * 0.8, 9) * 0.06 * loose;
    } else if (this.peak === null) { // zu Fuß in die Kurve und in den Antritt legen
      lean = run * 0.1 + clamp(accel.z * 0.006, -0.16, 0.2);
      bank = clamp(-this.turnRate * 0.05, -0.28, 0.28) * run;
    }
    const heft = this.flying ? lerp(5.5, 10, fast) : 14;
    pull(this.lean, lean, heft, 0.72, dt);
    pull(this.bank, bank, heft, 0.68, dt);

    // ---- Trägheit: Brust führt, Beine kommen nach ----
    if (this.flying) {
      goal.waistX -= clamp(this.lean.v * 0.1, -0.35, 0.35) - Math.sin(t * 2.3 + 0.8) * 0.025 * fast;
      goal.waistZ -= clamp(this.bank.v * 0.09 + accel.x * 0.004, -0.35, 0.35);
      goal.waistY += clamp(this.turnRate * 0.12, -0.4, 0.4);
      goal.headX += clamp(this.lean.x * 0.62, -0.5, 1.15);
      goal.headZ += clamp(this.bank.x * 0.45, -0.5, 0.5);
      for (const i of [0, 1]) {
        const s = i ? 1 : -1;
        goal['hipX' + i] += clamp(this.lean.v * 0.2 - accel.z * 0.007, -0.6, 0.7);
        goal['hipZ' + i] = s * goal['hipZ' + i] + clamp(-this.turnRate * 0.12 - accel.x * 0.007, -0.4, 0.4);
        goal['knee' + i] -= clamp(Math.abs(accel.y) * 0.008 + Math.abs(this.turnRate) * 0.1, 0, 0.45);
        // Arme fangen ab: beim Fallen gehen sie auf, in Kurven steuert der innere Arm
        goal['armZ' + i] += (clamp(-accel.y * 0.008, -0.25, 0.45) + clamp(s * this.bank.x * 0.3, -0.08, 0.4)) * (this.persona ? 0.35 : 1);
        goal['armX' + i] += clamp(-accel.z * 0.005, -0.35, 0.35) * (1 - braking);
        // Ausgleichsbewegungen im Schweben, dazu feines Zittern der Unterarme
        goal['armX' + i] += wobble(t * 1.3, i + 1) * 0.16 * loose;
        goal['armZ' + i] += wobble(t * 1.1, i + 11) * 0.12 * loose;
        goal['elbow' + i] += (wobble(t * 1.6, i + 5) * 0.16 + Math.sin(t * 34 + i * 2) * 0.025) * loose;
        goal['hipX' + i] += wobble(t * 1.0, i + 21) * 0.13 * loose;
        goal['knee' + i] += (wobble(t * 1.4, i + 31) * 0.16 + Math.sin(t * 29 + i) * 0.015) * loose;
        goal['ankle' + i] += wobble(t * 2.1, i + 41) * 0.14 * loose;
        // Im schnellen Flug läuft eine Welle von der Hüfte in die Füße, in Kurven winkelt das innere Bein an
        const wave = fast * (1 - boost * 0.6);
        goal['hipX' + i] += Math.sin(t * 2.3 + i * 0.9) * 0.07 * wave;
        goal['knee' + i] -= (0.5 + 0.5 * Math.sin(t * 2.3 + i * 0.9 - 0.9)) * 0.14 * wave + clamp(s * this.bank.x * 0.6, 0, 0.6) * fast;
        // Seitwärts im Schweben hängen die Beine nach
        goal['hipZ' + i] -= clamp(side * 0.013, -0.32, 0.32) * heavy;
        // Flattern im Fahrtwind
        goal['ankle' + i] += Math.sin(t * 21 + i * 1.7) * 0.03 * fast;
        goal['hipX' + i] += Math.sin(t * 5.3 + i * 2.4) * 0.035 * fast;
        for (const k of ['hipX', 'hipZ', 'knee']) goal[k + i] *= 1 - this.fuse; // Beine liegen eng zusammen
      }
    } else {
      goal.hipZ0 *= -1;
    }
    goal.armZ0 *= -1;
    if (!this.flying || heavy > 0.5) goal.headY += clamp(offset, -0.9, 0.9) * 0.7;

    // Zielender Arm zeigt waagerecht nach vorn, egal wie der Körper liegt
    const aiming = this.aimTime > 0 ? (this.shotSide < 0 ? 0 : 1) : -1;
    if (aiming >= 0) {
      goal['armX' + aiming] = Math.PI / 2 + this.lean.x + look.pitch - goal.waistX;
      goal['armZ' + aiming] = 0;
      goal['elbow' + aiming] = 0.05;
    }

    // ---- Federn anziehen und Gelenke setzen ----
    const quick = this.charge > 0 || this.landTime > 0.6 || this.heroTime > HERO_LOCK;
    const stiffness = quick ? 26 : this.flying ? lerp(8.5, 14, fast) : 19;
    const damping = quick ? 0.85 : this.flying ? lerp(0.5, 0.68, fast) : 0.8;
    const j = {};
    for (const k of KEYS) {
      const limb = aiming >= 0 && (k === 'armX' + aiming || k === 'armZ' + aiming || k === 'elbow' + aiming);
      // Laufende Beine und Arme müssen dem schnellen Takt folgen können
      j[k] = pull(this.joints[k], goal[k], limb ? 24 : lerp(stiffness * lagOf(k), 46, run), limb ? 0.9 : lerp(damping, 0.9, run), dt);
    }
    this.setJoints(j);
    if (this.suitUp?.nano && !this.suitUp.reverse && !this.suitUp.rush) {
      this.reachForCore(smoothstep(this.suitUp.time, 0.05, 0.45) * (1 - smoothstep(this.suitUp.time, 0.95, 1.35)));
    }
    this.finishPose(dt);

    // Rolle: eine volle, weich beschleunigte Drehung um die Flugachse
    const progress = 1 - this.roll / this.tuning.rollTime;
    const spin = this.roll > 0 ? smoothstep(progress, 0, 1) * Math.PI * 2 * this.rollDirection : 0;
    this.body.rotation.set(-this.lean.x, this.heading, -this.bank.x - spin);

    const reach = this.standHeight() + this.hop(run);
    pull(this.sag, this.flying ? clamp(-accel.y * 0.012, -0.5, 0.4) : 0, 6, 0.45, dt);
    this.airborne = damp(this.airborne ?? 0, this.flying ? 1 : 0, this.flying ? 10 : 30, dt);
    const floating = 1.15 + this.sag.x + (this.persona ? Math.sin(t * 1.1) * 0.09 : wobble(t * 1.2, 2) * 0.16 + Math.sin(t * 31) * 0.006) * heavy;
    this.body.position.set(
      wobble(t * 0.7, 6) * 0.12 * loose, lerp(reach, floating, this.airborne), wobble(t * 0.6, 8) * 0.1 * loose
    );


    if (this.heroTime > 0) this.punchGround(smoothstep(this.heroTime, 0.25, 0.75));
    this.quiet[0] = damp(this.quiet[0], 0, 16, dt);
    this.quiet[1] = quiet;
    this.animateThrust(dt, fast, boost, braking);
  }

  // Haltung sofort einnehmen, ohne dass die Gelenke hineinfedern
  settle(name) {
    const goal = { ...POSES[name] };
    goal.armZ0 *= -1;
    goal.hipZ0 *= -1;
    for (const k of KEYS) Object.assign(this.joints[k], { x: goal[k], v: 0 });
  }

  setJoints(j) {
    this.waist.rotation.set(j.waistX, j.waistY, j.waistZ);
    this.head.rotation.set(j.headX, j.headY, j.headZ);
    const [arm, leg] = (this.suit.spread ?? [0, 0]).map(v => v * (1 - this.slim)); // dicke Arme und Beine brauchen Abstand
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      this.arms[i].shoulder.rotation.set(j['armX' + i], 0, j['armZ' + i] + s * arm * Math.max(0, Math.cos(j['armX' + i])));
      this.arms[i].elbow.rotation.x = Math.max(0, j['elbow' + i]);
      this.legs[i].hip.rotation.set(j['hipX' + i], 0, j['hipZ' + i] + s * leg * (1 - this.fuse));
      this.legs[i].knee.rotation.x = Math.min(0, j['knee' + i]);
      this.legs[i].ankle.rotation.x = clamp(j['ankle' + i], -1.3, 0.8);
    }
  }

  // Alles, was von der fertigen Haltung abhängt: Kleidung, Kolben, Maske
  finishPose(dt) {
    this.showOutfit(dt);
    this.legs.forEach(({ hip }, i) => {
      hip.position.x = (i ? 1 : -1) * lerp(lerp(HIP * this.stance, this.outfit.hip, this.slim), 0.075, this.fuse);
      hip.visible = this.fuse < 0.85 || !!this.persona;
    });
    this.animateStruts();
    this.head.visible = !(this.helmetView && this.suited);
    // Einen Kern trägt nur, wer einen Anzug anhat; der Nano-Kern bleibt auch danach auf der Brust
    const chest = this.suitUp?.groups?.find(g => g.arm === 'high-1' && g.start < 2);
    this.core.visible = this.suited || !!this.suit.nano || (!!chest && chest.k === 1);
    // Maske: beim Anlegen offen, im Schub immer zu
    if (this.boosting) this.maskOpen = false;
    const open = pull(this.mask, this.suited && !this.maskOpen ? 0 : 1, 17, 0.75, dt);
    this.maskHinge.rotation.x = Math.max(0, open) * 1.5;
    this.maskHinge.position.y = this.maskSeat + clamp(open * 2, 0, 1) * 0.034;
    this.maskHinge.scale.setScalar(1 + clamp(open * 3, 0, 1) * 0.08); // hebt ab, um über die Helmschale zu gleiten
    this.face.visible = !this.suited || open > 0.03;
  }

  // Hüfthöhe am Boden aus der Beinstellung, damit immer ein Fuß oder Knie aufsitzt
  standHeight() {
    return Math.max(...[0, 1].map(i => {
      const thigh = THIGH * Math.cos(this.legs[i].hip.rotation.x);
      const shin = SHIN * Math.cos(this.legs[i].hip.rotation.x + this.legs[i].knee.rotation.x);
      return HIP_DROP + thigh + Math.max(shin + FOOT, 0.1);
    }));
  }

  // Flugphase zwischen zwei Schritten
  hop(run) { return Math.max(0, Math.sin((this.stride * 2 - 0.7) * Math.PI * 2)) * 0.07 * run * smoothstep(Math.hypot(this.velocity.x, this.velocity.z), 4, 9); }

  // Schritt des Laufzyklus in die Zielhaltung mischen; pace 0 = Gehen, 1 = Rennen
  step(goal, stride, pace, weight) {
    const g = gait(stride, pace);
    for (const [key, value] of Object.entries(g)) goal[key] = lerp(goal[key], value, weight);
  }

  // Finisher: Haltung, Neigung und Schub kommen fertig aus der Choreografie, Position und heading ebenso
  perform(dt) {
    const { act } = this;
    this.time += dt;
    const goal = { ...POSES[act.pose] };
    if (act.gait) {
      this.stride += act.gait * dt / cycleLength(act.gait / this.tuning.walkSpeed);
      this.step(goal, this.stride, act.gait / this.tuning.walkSpeed, 1);
    }
    goal.armZ0 *= -1;
    goal.hipZ0 *= -1;
    const j = {};
    for (const k of KEYS) j[k] = pull(this.joints[k], goal[k], act.gait ? 40 : (act.snap ?? 24) * lagOf(k), 0.78, dt);
    this.setJoints(j);
    this.finishPose(dt);
    Object.assign(this.lean, { x: act.lean, v: 0 });
    Object.assign(this.bank, { x: act.bank, v: 0 });
    this.body.rotation.set(-act.lean, this.heading, -act.bank);
    this.airborne = damp(this.airborne ?? 0, this.flying ? 1 : 0, 18, dt);
    this.body.position.set(0, lerp(this.standHeight(), 1.15, this.airborne), 0);
    this.lastVelocity.copy(this.velocity);
    this.acceleration.set(0, 0, 0);
    if (act.fist) this.punchGround(1);
    // Handdüsen nur, solange der Arm hängt oder nach hinten zeigt
    for (const i of [0, 1]) this.quiet[i] = damp(this.quiet[i], goal[`armX${i}`] > 0.7 || goal[`elbow${i}`] > 1.1 ? 1 : 0, 16, dt);
    this.animateThrust(dt, act.thrust, act.thrust, 0);
  }

  // Rechte Faust auf den Boden setzen, etwas vor und neben dem Knie
  punchGround(weight) {
    const fist = new THREE.Vector3(0.3, 0.05, -0.62).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.heading).add(this.position);
    this.group.updateMatrixWorld(true);
    this.placeHand(1, this.waist.worldToLocal(fist), new THREE.Vector3(1, 0.2, 0.3), weight);
  }

  // Beide Hände auf den Magnetkern legen
  reachForCore(weight) {
    if (weight <= 0) return;
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      // Ellbogen zeigt nach außen unten
      this.placeHand(i, new THREE.Vector3(s * 0.03, 0.46 + s * 0.02, i ? -0.29 : -0.25), new THREE.Vector3(s, -0.9, 0.1), weight);
    }
  }

  // Schulter und Ellbogen aus dem Zielpunkt (in Brustkoordinaten) berechnen, pole = Richtung des Ellbogens
  placeHand(i, target, pole, weight) {
    const upper = UPPER;
    const lower = 0.4;
    {
      const { shoulder, elbow } = this.arms[i];
      const goal = target.sub(shoulder.position);
      const distance = goal.length();
      const toGoal = goal.clone().normalize();
      pole.addScaledVector(toGoal, -pole.dot(toGoal)).normalize();
      const angle = Math.acos(clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1));
      const first = toGoal.multiplyScalar(Math.cos(angle)).addScaledVector(pole, Math.sin(angle));
      const second = goal.addScaledVector(first, -upper).normalize();
      const bend = Math.acos(clamp(first.dot(second), -1, 1));
      const y = first.clone().negate();
      const z = second.addScaledVector(first, -second.dot(first)).normalize().negate();
      const x = new THREE.Vector3().crossVectors(y, z);
      const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      shoulder.quaternion.slerp(turn, weight);
      elbow.rotation.x = lerp(elbow.rotation.x, bend, weight);
    }
  }

  animateStruts() {
    const end = new THREE.Vector3();
    const along = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const { from, child, to, radius, sleeve, rod } of this.struts) {
      child.updateMatrix();
      along.copy(end.copy(to).applyMatrix4(child.matrix)).sub(from);
      const length = along.length();
      sleeve.position.copy(from);
      sleeve.quaternion.setFromUnitVectors(up, along.normalize());
      sleeve.scale.set(radius, Math.min(length, 0.13), radius);
      rod.position.copy(from);
      rod.quaternion.copy(sleeve.quaternion);
      rod.scale.set(radius * 0.55, length, radius * 0.55);
    }
  }

  animateThrust(dt, fast, boost, braking) {
    let wanted = 0;
    if (this.charge > 0) wanted = 0.35;
    if (this.flying) {
      // Im Schweben arbeitet der Schub sichtbar gegen das Gewicht an
      wanted = 0.55 + wobble(this.time * 2.2, 3) * 0.12 + clamp(this.acceleration.y * 0.02, -0.3, 0.5);
      wanted = lerp(wanted, 0.95, fast) + boost * 1.5 + braking * 0.5 + smoothstep(this.launchTime, 0, 0.5) * 2;
    }
    this.power = damp(this.power, wanted, 14, dt);
    const lit = this.power > 0.03;
    this.rocket.visible = this.fuse > 0.01;
    this.stages.forEach((stage, i) => {
      const grown = smoothstep(this.fuse, i * 0.13, i * 0.13 + 0.42);
      stage.scale.set(lerp(0.15, 1, grown), lerp(0.4, 1, grown), lerp(0.15, 1, grown));
      stage.rotation.y = (1 - grown) * 2;
      stage.visible = grown > 0;
    });
    for (const fin of this.fins) fin.scale.setScalar(Math.max(0.01, smoothstep(this.fuse, 0.65, 1)));
    this.exhaust.visible = this.fuse > 0.8;
    this.exhaust.scale.set(1, (0.75 + Math.random() * 0.35) * smoothstep(this.fuse, 0.8, 1), 1);
    for (const flame of this.flames) {
      flame.visible = lit && this.fits(flame.userData);
      const width = 0.75 + Math.min(this.power, 2) * 0.35;
      const open = 1 - (this.quiet[flame.userData.hand] ?? 0);
      if (open < 0.05) flame.visible = false;
      flame.scale.set(width * open, this.power * open * (0.8 + Math.random() * 0.35), width * open);
    }
    for (const halo of this.halos) {
      halo.visible = this.flying && this.suited;
      halo.scale.setScalar(0.24 + Math.min(this.power, 3) * 0.15);
    }
    this.haloMaterial.color.setHex(this.suit.glow);
    this.haloMaterial.opacity = Math.min(0.75, 0.25 + this.power * 0.17);
    const open = Math.max(0, pull(this.airbrake, braking * 1.2 + smoothstep(this.landTime, 0, 0.4) * 0.7, 15, 0.55, dt));
    for (const { hinge, axis, direction } of this.panels) hinge.rotation[axis] = open * direction;
    // Nicht heller als die gewählte Farbe, sonst würde sie nach Weiß kippen
    this.coreGlow.color.setHex(this.suit.glow).multiplyScalar(Math.min(1, 0.86 + Math.sin(this.time * 3) * 0.06 + Math.min(this.power, 2) * 0.08 + (this.suitUp ? 0.1 : 0)));
    this.coreDeep.color.copy(this.coreGlow.color).multiplyScalar(0.5);
    this.glow.color.setHex(this.suit.glow).multiplyScalar(0.8 + Math.min(this.power, 2) * 0.3);
  }

  impact({ mesh, velocity }, hit) {
    const position = mesh.position.clone();
    const back = velocity.clone().normalize().multiplyScalar(-0.04);
    let kind = hit;
    let normal = back.clone().normalize();
    if (hit === 'solid') {
      normal = this.world.surfaceNormal(position);
      for (let i = 0; i < 14 && this.world.solid(position); i++) position.add(back);
      if (!this.world.underground && position.y < 0.3 && this.world.isWater(position.x, position.z)) kind = 'water';
    }
    const strength = clamp(1 - position.distanceTo(this.position) / 220, 0.08, 1); // Lautstärke
    this.events.push({ type: 'impact', strength, position, velocity, normal, kind, size: this.tuning.shotSize });
  }

  updateShots(dt) {
    for (const shot of this.shots) {
      if (shot.life <= 0) continue;
      shot.life -= dt;
      // In kurzen Schritten, damit der Einschlag genau auf der Fläche sitzt
      const at = shot.mesh.position;
      const steps = Math.max(1, Math.ceil(shot.velocity.length() * dt / 0.4));
      for (let i = 0; i < steps && shot.life > 0; i++) {
        at.addScaledVector(shot.velocity, dt / steps);
        const hit = this.world.hitTest(at, this.tuning.shotReach, shot.velocity, this.tuning.shotSize, this.tuning.shotDamage * this.passives.shotDamage);
        if (!hit) continue;
        shot.life = 0;
        this.impact(shot, hit);
      }
      if (shot.life <= 0) shot.mesh.visible = false;
    }
  }
}
