// player.js – Figur "Kestrel": Rüstung, Flugphysik, federnde Posen und Pulsschüsse
import * as THREE from 'three';
import { Armor } from './combat.js';
import { SUITS } from './suits.js';
import { FINISHES, FLIGHTS, GROWTH, loadMods } from './mods.js';
import { BOUNDS } from './city.js';
import { WATER_HOVER } from './world.js';
import { PulseLook } from './fx.js';
import { loadCharacter } from './charakter.js';
import { dressCharacter } from './kleidung.js';
import { CASE_HEIGHT, buildCase } from './koffer.js';
import { ACTS, cycleLength, gait } from './bewegung.js';
import { BOOT, FOREARM, HELMET, NECK, PELVIS, SHIN_FORM, THIGH_FORM, TORSO, UPPER_ARM, globe, handParts, helmetShape, hull, panel, round } from './anatomie.js';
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
const ZONE = { shin: 0, thigh: 1, hip: 2, chest: 3, arm: 4, forearm: 5, helmet: 6, visor: 7 };
const PIECE_FLIGHT = 0.78;
// Reihenfolge am Anlegeplatz: Zone, Beginn in Sekunden, Armpaar. Die unteren und oberen Arme arbeiten versetzt
const STEPS = [['shin', 0.9, 'low'], ['chest', 1.45, 'high'], ['thigh', 2.0, 'low'], ['arm', 2.65, 'high'], ['hip', 3.1, 'low'], ['forearm', 3.85, 'high'], ['helmet', 5.05, 'high'], ['visor', 5.7, 'high']];
const SUIT_TIME = 6.8;
const RUSH_TIME = 1.2; // so schnell wächst der Nano-Anzug im freien Fall
// Koffer-Anzug: Wurf und Sprung, dann klettern die Zonen von den Füßen zum Kopf
const CASE = { land: 0.75, open: 0.7, flight: 0.62, spread: 0.3, end: 4.5, steps: { shin: 1.15, thigh: 1.55, hip: 1.9, chest: 2.2, arm: 2.6, forearm: 2.95, helmet: 3.3, visor: 3.6 } };
// Abstand der Zonen vom Magnetkern: so weit muss die Kristallfront sein, bis sie die Kleidung verdeckt
const NANO_COVER = { 0: 1.35, 1: 0.95, 2: 0.6, 3: 0.3, 4: 0.5, 5: 0.8, 6: 0.42, 7: 0.42 };

// Kratzer und Körnung für Glanz und Relief der Platten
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

// Formen mit glatten Schalen an Armen und Beinen; Schubringe sitzen an Handgelenk und Sohle
const SMOOTH = ['zenit', 'zunder', 'mark50'];
const holds = (rule, form) => (Array.isArray(rule) ? rule.includes(form) : rule === form);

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
  vec3 liveryPaint(vec3 base) {
    if (liveryOn < 0.5 || vRest.w < 9.5) return base;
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
// Koffer hochkant neben dem Bein: Griff oben, Breitseite in Laufrichtung
const CARRIED = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)));
function growable(material, uniforms) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNano; varying vec3 vSpot; varying vec3 vFace; ${LIVERY_VERTEX} attribute float deep; varying float vDeep;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvNano = (modelMatrix * vec4(transformed, 1.0)).xyz; vSpot = transformed; vFace = normal; vRest = rest; vDeep = deep;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${LIVERY}
        varying vec3 vNano; varying vec3 vSpot; varying vec3 vFace; varying float vDeep;
        uniform vec3 nanoCore; uniform float nanoFront; uniform vec3 nanoTint; uniform vec2 nanoGrain; uniform float nanoPattern; uniform float nanoTime;
        float nanoCell(vec3 p) { return fract(sin(dot(floor(p * nanoGrain.x), vec3(12.99, 78.23, 37.72))) * 43758.54); }
        // Leuchtlinien auf der Platte: 1 Waben, 2 Adern, 3 Schaltkreis
        float nanoLines() {
          vec3 a = abs(vFace);
          vec2 q = a.z > max(a.x, a.y) ? vSpot.xy : a.x > a.y ? vSpot.zy : vSpot.xz;
          if (nanoPattern < 1.5) {
            vec2 s = vec2(1.0, 1.7320508);
            q *= 20.0;
            vec2 g = mod(q, s) - s * 0.5;
            vec2 h = mod(q - s * 0.5, s) - s * 0.5;
            g = abs(dot(g, g) < dot(h, h) ? g : h);
            return smoothstep(0.42, 0.47, max(g.x, dot(g, vec2(0.5, 0.8660254))));
          }
          if (nanoPattern < 2.5) {
            q *= 26.0;
            return 1.0 - smoothstep(0.05, 0.22, abs(sin(q.x + sin(q.y * 1.3) * 1.6) + sin(q.y * 1.1 + sin(q.x * 0.9 + 1.0) * 1.8)));
          }
          q *= 24.0;
          float pick = fract(sin(dot(floor(q), vec2(12.99, 78.23))) * 43758.54);
          vec2 f = abs(fract(q) - 0.5);
          float wire = pick < 0.4 ? f.x : pick < 0.8 ? f.y : abs(length(f) - 0.2);
          return 1.0 - smoothstep(0.05, 0.11, wire);
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float nanoEdge = nanoFront - distance(vNano, nanoCore) - nanoCell(vNano) * nanoGrain.y;
        if (nanoEdge < 0.0) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = liveryPaint(diffuseColor.rgb) * (1.0 - 0.88 * vDeep);')
      .replace('#include <opaque_fragment>', `outgoingLight += nanoTint * (1.0 - smoothstep(0.0, 0.16, nanoEdge)) * 2.0;
        outgoingLight *= 1.0 - 0.6 * vDeep; // auch Spiegelungen verschwinden in der Fuge
        if (nanoPattern > 0.5) outgoingLight += nanoTint * nanoLines() * (0.6 + 0.3 * sin(nanoTime * 2.2 - vNano.y * 5.0));
        #include <opaque_fragment>`);
  };
}

// Feste Werte für ein Standbild: fertig gewachsen, eigene Lackfarben
const frozenLook = ({ nano, livery, pattern }) => ({
  ...nano, nanoFront: { value: 1000 }, nanoPattern: { value: pattern.value },
  liveryOn: { value: livery.liveryOn.value }, liveryMain: { value: livery.liveryMain.value.clone() }, liveryFire: { value: livery.liveryFire.value.clone() },
});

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
    this.mods = loadMods(); // Gestaltung aus der Werkstatt, je Anzug
    this.buildModel();
    this.setCharacter(loadCharacter());
    this.buildShots(scene);
    scene.add(this.group);
    this.setSuit(0);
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
    this.flaps = spring();
    this.airbrake = spring();
    this.mask = spring();
    this.maskOpen = false;
    this.muzzle = [spring(), spring()];
    this.events.length = 0;
  }

  get position() { return this.group.position; }
  get speed() { return this.velocity.length(); }

  // ---------- Modell (blickt nach -Z) ----------

  buildModel() {
    const petrol = new THREE.MeshPhysicalMaterial({ color: 0x0f5964, metalness: 0.75, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const bone = new THREE.MeshPhysicalMaterial({ color: 0xe6dfd0, metalness: 0.25, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161b, metalness: 0.35, roughness: 0.65 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x7d8794, metalness: 0.95, roughness: 0.32 });
    this.glow = new THREE.MeshBasicMaterial({ color: 0x4fb4ff });

    this.visor = new THREE.MeshBasicMaterial();
    this.materials = [petrol, bone, dark, steel];
    const glow = this.glow;
    Object.assign(this, { armor: petrol, trim: bone });
    const wear = wearTexture();
    for (const material of [petrol, bone, steel]) {
      material.roughnessMap = material.bumpMap = wear;
      material.bumpScale = 0.35;
      material.roughness *= 1.5;
    }
    this.visor.side = THREE.DoubleSide;
    this.nano = { nanoCore: { value: new THREE.Vector3() }, nanoFront: { value: 1000 }, nanoTint: { value: new THREE.Color() }, nanoGrain: { value: new THREE.Vector2(42, 0.25) }, nanoTime: { value: 0 } };
    this.pattern = { value: 0 }; // Leuchtmuster liegt nur auf dem Panzer
    this.livery = { liveryOn: { value: 0 }, liveryMain: { value: new THREE.Color() }, liveryFire: { value: new THREE.Color() } };
    for (const material of [petrol, bone, steel, glow, this.visor]) growable(material, { ...this.nano, ...this.livery, nanoPattern: material === petrol ? this.pattern : { value: 0 } });
    // Mattes Grau für Übergänge und Fugen
    const seam = new THREE.MeshStandardMaterial({ color: 0x4a4e55, metalness: 0.2, roughness: 0.9 });
    this.materials.push(seam);
    // Glatte Schale aus einem Profil [Radius, Höhe]
    const shell = (profile, depth = 1) =>
      new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(20), 32).scale(1, 1, depth);
    const band = (radius, thickness = 0.006) => new THREE.TorusGeometry(radius, thickness, 8, 36).rotateX(Math.PI / 2);
    let zone = ZONE.hip;
    let not = null;        // Teil fehlt bei dieser Form
    let only = null;       // Teil gehört nur zu diesem Anzug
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
      if (material !== dark || helmet) this.pieces.push({ mesh, zone, only, not });
      else this.under.push({ mesh, zone, only, not });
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

    // Platte auf einer Körperfläche. Ihr Netz sitzt in der eigenen Mitte, damit Greifarme und Koffer sie dort fassen
    const seat = (geometry, material, parent) => {
      geometry.computeBoundingBox();
      const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
      return part(geometry.translate(-middle.x, -middle.y, -middle.z), material, middle.x, middle.y, middle.z, parent);
    };
    // Große Platten bekommen von selbst eine zweite, eingerückte Ebene; tier: 0 schaltet sie ab
    const armorOn = (face, material, parent, turn, y, points, { lift = 0.008, thick = 0.014, bevel = 0.006, tier, ...rest } = {}) => {
      const wide = i => Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]));
      const plain = material === glow || material === dark || material === seam;
      const deep = plain ? { lift, thick, bevel } : { lift: lift * 1.25, thick: thick * 1.4, bevel: Math.min(bevel * 1.2, 0.009) };
      return seat(panel(face, points, { turn, y, ...deep, tier: tier ?? (!plain && Math.min(wide(0), wide(1)) > 0.07 ? 0.008 : 0), ...rest }), material, parent);
    };
    const pair = (face, material, parent, turn, y, points, options) => { for (const s of [-1, 1]) armorOn(face, material, parent, turn === Math.PI ? turn : s * turn, y, mirror(points, s), options); };
    const cover = (face, material, parent, low, high, lift) => seat(hull(face, { low, high, lift, sides: face === TORSO ? 32 : 22 }), material, parent);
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
    const skin = (face, parent, options) => part(hull(face, options), dark, 0, 0, 0, parent);
    // Gewölbte Klappe, Ursprung am Scharnier; way = 1 zeigt nach hinten oder außen, -1 nach vorn
    const bowed = (points, thick, bevel, radius, way = 1) => panel(round(radius), points, { turn: way > 0 ? Math.PI : 0, lift: 0, thick, bevel }).translate(0, 0, -way * radius);

    // Reihenfolge: erst Neigung, dann Rollen um die Flugachse, dann Drehung
    this.body = joint(0, 1.1, 0, this.group, 'YZX');

    // Becken
    skin(PELVIS, this.body);
    not = 'mark50';
    armorOn(PELVIS, petrol, this.body, 0, -0.01, [[-0.075, 0.07], [0.075, 0.07], [0.055, -0.02], [0.028, -0.115], [-0.028, -0.115], [-0.055, -0.02]], { lift: 0.012 });
    pair(PELVIS, bone, this.body, 1.35, -0.005, [[-0.06, 0.066], [0.06, 0.07], [0.055, -0.03], [0.02, -0.085], [-0.045, -0.04]], { lift: 0.01 });
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], { lift: 0.008 });
    cover(PELVIS, steel, this.body, 0.068, 0.092, 0.012); // Gürtel
    not = null;
    only = 'mark50'; // glatter Unterleib, die goldenen Spitzen laufen von der Taille herunter
    cover(PELVIS, petrol, this.body, -0.11, 0.1, 0.012);
    pair(PELVIS, petrol, this.body, Math.PI, -0.02, [[0.012, 0.075], [0.12, 0.08], [0.125, 0], [0.07, -0.06], [0.012, -0.05]], { lift: 0.013, thick: 0.008, tier: 0 });
    armorOn(PELVIS, petrol, this.body, 0, 0, [[-0.1, 0.085], [0.1, 0.085], [0.085, 0], [0.034, -0.118], [-0.034, -0.118], [-0.085, 0]], { lift: 0.016, thick: 0.008, tier: 0 });
    pair(PELVIS, bone, this.body, 0.84, 0.03, [[-0.012, 0.068], [0.024, 0.068], [0.002, 0.026], [-0.028, -0.07], [-0.028, 0]], { lift: 0.02, thick: 0.008, bevel: 0.003, tier: 0 });
    only = null;

    // Taille und Brust
    zone = ZONE.chest;
    this.waist = joint(0, 0.1, 0, this.body);
    skin(TORSO, this.waist, { sides: 36, step: 0.03 });
    part(ball(0.146), dark, 0, 0, 0, this.waist).scale.z = 0.68; // schließt die Taille beim Beugen
    only = 'zenit';
    cover(TORSO, petrol, this.waist, 0.2, 0.585, 0.014);
    for (let i = 0; i < 3; i++) cover(TORSO, i === 1 ? petrol : bone, this.waist, -0.01 + i * 0.068, 0.046 + i * 0.068, 0.012);
    cover(TORSO, seam, this.waist, 0.352, 0.359, 0.016);
    for (let i = 0; i < 3; i++) pair(TORSO, i === 1 ? glow : seam, this.waist, 1.2, 0.32 - i * 0.03, [[-0.05, 0.004], [0.05, 0.004], [0.05, -0.004], [-0.05, -0.004]], { lift: 0.014, thick: 0.002, bevel: 0.002 }); // Kiemen
    pair(TORSO, petrol, this.waist, 0, 0.46, [[0.012, 0.1], [0.08, 0.118], [0.16, 0.1], [0.2, 0.03], [0.17, -0.06], [0.09, -0.088], [0.012, -0.07]], { lift: 0.014, thick: 0.012, bevel: 0.009, tier: 0.008 });
    pair(TORSO, petrol, this.waist, 0, 0.285, [[0.012, 0.055], [0.1, 0.045], [0.12, -0.03], [0.012, -0.05]], { lift: 0.012, thick: 0.01, bevel: 0.007 });
    pair(TORSO, bone, this.waist, Math.PI, 0.42, [[0.02, 0.1], [0.05, 0.13], [0.11, 0.13], [0.16, 0.08], [0.16, 0], [0.11, -0.11], [0.06, -0.15], [0.03, -0.12]], { lift: 0.018, thick: 0.014, bevel: 0.01 });
    only = null;
    not = SMOOTH;
    // Brustplatten, darunter Rippen und Bauch, seitlich die Flanken
    pair(TORSO, petrol, this.waist, 0, 0.45, [[0.006, 0.12], [0.09, 0.135], [0.17, 0.1], [0.215, 0.02], [0.18, -0.07], [0.09, -0.098], [0.006, -0.062]], { lift: 0.01, thick: 0.018, bevel: 0.009 });
    pair(TORSO, bone, this.waist, 0, 0.29, [[0.012, 0.062], [0.09, 0.03], [0.16, 0.058], [0.15, -0.03], [0.09, -0.068], [0.012, -0.05]], { lift: 0.006 });
    pair(TORSO, glow, this.waist, 0, 0.348, [[0.014, 0.022], [0.09, -0.01], [0.17, 0.022], [0.17, 0.012], [0.09, -0.021], [0.014, 0.011]], { lift: 0.006, thick: 0.006, bevel: 0.002 });
    for (let i = 0; i < 3; i++) pair(TORSO, dark, this.waist, 0, 0.19 - i * 0.066, [[0.005, 0.026], [0.062, 0.028], [0.074, 0], [0.062, -0.028], [0.005, -0.028]], { lift: 0.002, thick: 0.006 });
    pair(TORSO, petrol, this.waist, 1.42, 0.31, [[-0.045, 0.075], [0.055, 0.1], [0.05, -0.05], [0.015, -0.11], [-0.03, -0.06]], { lift: 0.007 });
    // Schulterblätter
    pair(TORSO, petrol, this.waist, Math.PI, 0.44, [[0.03, 0.13], [0.11, 0.14], [0.18, 0.08], [0.17, -0.02], [0.1, -0.13], [0.04, -0.17]], { lift: 0.009, thick: 0.016, bevel: 0.009 });
    not = null;
    for (let i = 0; i < 6; i++) armorOn(TORSO, i % 2 ? steel : bone, this.waist, Math.PI, 0.56 - i * 0.088, [[-0.02, 0.032], [0.02, 0.032], [0.014, -0.034], [-0.014, -0.034]], { lift: 0.008, thick: 0.012, bevel: 0.005 });
    not = 'zunder';
    cover(TORSO, petrol, this.waist, 0.572, 0.618, 0.012); // Kragen
    not = null;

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
    // Polar: überlappende Schuppen, die sich beim Bremsen aufstellen
    // Basalt: Brustkeil. Dazu bei allen Bremsklappen am Rücken
    only = 'basalt';
    armorOn(TORSO, bone, this.waist, 0, 0.45, [[-0.1, 0.11], [0.1, 0.11], [0.085, -0.06], [0, -0.14], [-0.085, -0.06]], { lift: 0.036, thick: 0.02, bevel: 0.01 });
    only = null;

    // Zunder: einzelne, gestaffelte Platten über dunklem Unterbau
    only = 'zunder';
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
    only = 'mark50';
    cover(TORSO, petrol, this.waist, -0.01, 0.585, 0.012);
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

    // Kopf: glatter Helm, bei allen Anzügen dieselbe Maske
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
    pair(TORSO, bone, this.waist, 0.95, 0.594, [[-0.05, -0.022], [0.04, -0.026], [0.034, 0.016], [0.018, 0.026], [-0.012, 0.006]], { lift: 0.013, thick: 0.005, bevel: 0.003, tier: 0 });
    pair(TORSO, glow, this.waist, 0.95, 0.594, [[-0.004, -0.014], [0.016, -0.014], [0.018, 0.002], [0.006, 0]], { lift: 0.024, thick: 0.001, bevel: 0.001 });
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
      helmetShape(new THREE.SphereGeometry(r, Math.max(3, Math.ceil((phiB - phiA) * 8)), Math.max(1, Math.ceil((thetaB - thetaA) * 8)), phiA, phiB - phiA, thetaA, thetaB - thetaA), 0.155);
    const front = Math.PI * 1.5;
    const middle = 0.185;
    // Dunkle Schale, darauf liegen Maske und Helmplatten alle gleich hoch; dazwischen bleiben tiefe Fugen
    const flush = { lift: 0.001, thick: 0.007, bevel: 0.003 };
    const tile = (material, parent, turn, points, options) => seat(panel(HELMET, points, { turn, ...flush, ...options }), material, parent);
    part(dome(0.155, -0.5, Math.PI + 0.5, 0, Math.PI), dark, 0, middle, 0, this.head);
    part(dome(0.155, Math.PI + 0.5, Math.PI * 2 - 0.5, 0, 0.95), dark, 0, middle, 0, this.head);
    part(dome(0.155, Math.PI + 0.5, Math.PI * 2 - 0.5, 2.35, Math.PI), petrol, 0, middle, 0, this.head);
    part(dome(0.1655, 0, Math.PI * 2, 0, 0.735), petrol, 0, middle, 0, this.head);
    const shells = joint(0, middle, 0, this.head);
    // Hinterkopf: Mittelstück mit Schacht, darunter Lamellen, seitlich je zwei Platten
    tile(petrol, shells, Math.PI, [[-0.026, 0.122], [0.026, 0.122], [0.032, 0.03], [0.02, -0.018], [-0.02, -0.018], [-0.032, 0.03]], { holes: [[[-0.01, 0.082], [0.01, 0.082], [0.013, 0.034], [0.006, 0.014], [-0.006, 0.014], [-0.013, 0.034]]] });
    tile(bone, shells, Math.PI, [[-0.0045, 0.074], [0.0045, 0.074], [0.006, 0.036], [0, 0.026], [-0.006, 0.036]], { thick: 0.002, bevel: 0.0015 });
    for (let i = 0; i < 4; i++) tile(i % 2 ? steel : bone, shells, Math.PI, [[-0.021, 0.006], [0.021, 0.006], [0.018, -0.005], [-0.018, -0.005]].map(([x, y]) => [x * (1 + i * 0.1), y - 0.034 - i * 0.02]), { thick: 0.004, bevel: 0.002 });
    for (const s of [-1, 1]) {
      tile(petrol, shells, Math.PI, mirror([[0.033, 0.122], [0.084, 0.122], [0.09, 0.04], [0.074, 0.018], [0.036, 0.004], [0.039, 0.03]], s));
      tile(petrol, shells, Math.PI, mirror([[0.034, -0.005], [0.072, 0.009], [0.09, 0.03], [0.09, -0.06], [0.066, -0.122], [0.036, -0.112], [0.028, -0.024]], s), { holes: [0, 1, 2].map(i => mirror([[0.045, -0.026], [0.074, -0.018], [0.074, -0.026], [0.045, -0.034]].map(([x, y]) => [x, y - i * 0.02]), s)) });
      // Seite: Schläfenplatte mit Schlitz, Kieferplatte, Nackenbogen; in der Mitte die gestufte Ohrkapsel
      tile(petrol, shells, s * Math.PI / 2, mirror([[-0.052, 0.122], [0.085, 0.122], [0.09, 0.04], [0.052, 0.022], [0.028, 0.034], [-0.022, 0.034], [-0.052, 0.012]], s), { holes: [mirror([[-0.03, 0.066], [0.05, 0.066], [0.06, 0.054], [-0.03, 0.054]], s)] });
      tile(petrol, shells, s * Math.PI / 2, mirror([[-0.052, 0.003], [-0.042, 0.011], [-0.044, -0.02], [-0.026, -0.052], [0.008, -0.06], [0.03, -0.108], [-0.052, -0.122]], s));
      tile(petrol, shells, s * Math.PI / 2, mirror([[0.05, 0.013], [0.09, 0.03], [0.09, -0.06], [0.064, -0.122], [0.038, -0.122], [0.016, -0.06], [0.034, -0.046], [0.046, -0.02]], s));
    }
    // Maske aus einem Stück: dreht um die Schläfen nach oben über den Helm
    this.maskHinge = joint(0, middle, 0, this.head);
    this.maskSeat = middle;
    for (const s of [-1, 1]) {

      for (const [size, reach, material] of [[0.033, 0.11, steel], [0.026, 0.113, bone], [0.019, 0.1145, dark], [0.01, 0.117, steel]]) part(tube(size, size, 0.02, 20), material, s * (reach - 0.01), middle - 0.012, 0, this.head, 0, 0, Math.PI / 2);

      // Flächenstück zwischen zwei Abständen zur Gesichtsmitte
      const patch = (r, from, to, thetaA, thetaB, material) =>
        part(dome(r, Math.min(front - s * from, front - s * to), Math.max(front - s * from, front - s * to), thetaA, thetaB), material, 0, 0, 0, this.maskHinge);
      zone = ZONE.visor;
      const width = Math.PI / 2 - 0.48;
      patch(0.158, 0, width, 0.92, 2.38, dark); // dunkler Grund, darin liegen Augen und Fugen
      // Alle Anzüge tragen dieselbe Maske: die Gesichtsplatte läuft aus einem Stück vom Kinn über die Augen bis auf die Stirn, ohne Mundfuge
      const mask = (material, points, options) => tile(material, this.maskHinge, 0, points, options);
      const whole = half => [...half, ...mirror(half, -1).filter(([x]) => x)];
      const eye = [[0.016, 0.003], [0.017, 0.018], [0.07, 0.022], [0.079, 0.016], [0.068, 0.002]];
      mask(this.visor, mirror([[0.011, -0.002], [0.011, 0.026], [0.084, 0.026], [0.084, -0.002]], s), { lift: 0.0035, thick: 0.001, bevel: 0.0005 });
      if (s > 0) {
        // Schlitz unter dem Kinn: dunkle Fuge zwischen Maske und Hals
        mask(dark, whole([[0, -0.112], [0.07, -0.098], [0.094, -0.104], [0.082, -0.126], [0.05, -0.139], [0, -0.14]]), { lift: 0.002, thick: 0.001, bevel: 0.0005 });
        mask(bone, whole([[0, 0.06], [0.022, 0.06], [0.032, 0.082], [0.074, 0.086], [0.094, 0.062], [0.099, 0.018], [0.096, -0.045], [0.085, -0.084], [0.058, -0.12], [0.032, -0.127], [0, -0.127]]), { holes: [eye, mirror(eye, -1)] });
        mask(petrol, whole([[0, 0.122], [0.128, 0.122], [0.128, 0.056], [0.1, 0.066], [0.077, 0.091], [0.029, 0.087], [0.019, 0.065], [0, 0.065]]));
      }
      mask(petrol, mirror([[0.105, 0.058], [0.128, 0.049], [0.128, -0.045], [0.12, -0.092], [0.096, -0.118], [0.076, -0.109], [0.091, -0.086], [0.102, -0.046], [0.105, 0.018]], s));
      zone = ZONE.helmet;
      // Helmwahl „Mit Finnen“ im Nano-Anzug: kantige, nach hinten gezogene Seitenfinnen
      only = 'zenit';
      part(plate([[-0.05, -0.03], [0.05, -0.05], [0.24, 0.07], [0.06, 0.05]], 0.016, 0.007), bone, s * 0.115, middle + 0.02, 0.01, this.head, 0, -Math.PI / 2, 0);
      only = null;
    }
    only = null;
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
      flame.userData = { only, not, zone };
      this.flames.push(flame);
      if (only === SMOOTH) {
        const halo = new THREE.Sprite(this.haloMaterial);
        halo.visible = false;
        halo.position.set(x, y - 0.05, z);
        parent.add(halo);
        this.halos.push(halo);
      }
    };
    // Klappe, die sich unter Last öffnet und darunter Licht zeigt
    const flap = (geometry, material, x, y, z, parent, axis, direction, drive = 'power', turn = 0) => {
      const hinge = joint(x, y, z, parent);
      part(geometry, material, 0, 0, 0, hinge, 0, turn, 0);
      this.panels.push({ hinge, axis, direction, drive });
    };
    const scale = w => plate([[-w, 0], [w, 0], [w * 0.95, -0.08], [0, -0.17], [-w * 0.95, -0.08]], 0.012, 0.008);
    // Kolben zwischen einem Glied und dem nächsten Gelenk
    const strut = (parent, from, child, to, radius) => {
      const unit = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
      const sleeve = new THREE.Mesh(unit, dark);
      const rod = new THREE.Mesh(unit, steel);
      parent.add(sleeve, rod);
      this.struts.push({ from: new THREE.Vector3(...from), child, to: new THREE.Vector3(...to), radius, sleeve, rod });
    };
    zone = ZONE.chest;
    for (const s of [-1, 1]) {
      flap(bowed([[-0.042, 0], [0.042, 0], [0.028, -0.15], [-0.028, -0.15]], 0.01, 0.005, 0.2), bone, s * 0.085, 0.43, 0.212, this.waist, 'x', -1, 'brake');
    }

    // Arme mit Unterarmdüsen
    this.arms = [-1, 1].map(s => {
      const shoulder = joint(s * SHOULDER[0], SHOULDER[1], 0, this.waist, 'ZXY');
      const upper = UPPER_ARM(s);
      const side = Math.PI / 2;
      // Gewölbte Schulterkappe über dem Deltamuskel
      const cap = (width, height, depth, open = 0.55) => new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI * open).scale(width, height, depth);
      zone = ZONE.arm;
      skin(upper, shoulder);
      const crown = joint(s * 0.01, 0.002, 0, shoulder);
      crown.rotation.z = -s * 0.3;
      only = 'zenit';
      part(cap(0.1, 0.1, 0.104), petrol, s * 0.012, 0, 0, shoulder, 0, 0, -s * 0.4);
      part(band(0.1, 0.007), bone, s * 0.006, -0.014, 0, shoulder, 0, 0, -s * 0.4);
      cover(upper, bone, shoulder, -0.3, 0.02, 0.008);
      cover(upper, seam, shoulder, -0.196, -0.19, 0.01);
      only = 'zunder'; // runde Kappe mit silberner Kante, darüber eine zweite Lage, darunter der Verlauf ins Rot
      part(cap(0.094, 0.094, 0.098, 0.52), dark, s * 0.01, 0.002, 0, shoulder, 0, 0, -s * 0.42);
      armorOn(globe(0.096), petrol, crown, s * side, 0.024, mirror([[-0.09, 0], [-0.055, 0.036], [0.055, 0.036], [0.09, 0], [0.075, -0.03], [-0.075, -0.03]], s), { lift: 0.003, thick: 0.016, bevel: 0.008, tier: 0.01 });
      for (const e of [0, Math.PI]) armorOn(globe(0.096), petrol, crown, e, 0.012, [[-0.05, 0.05], [0.05, 0.05], [0.055, -0.02], [0.03, -0.045], [-0.03, -0.045], [-0.055, -0.02]], { lift: 0.004, thick: 0.014 });
      armorOn(globe(0.096), bone, crown, s * side, -0.024, mirror([[-0.12, 0.018], [-0.08, 0.014], [0.08, 0.014], [0.12, 0.018], [0.1, -0.014], [0.05, -0.034], [-0.05, -0.034], [-0.1, -0.014]], s), { lift: 0.006, thick: 0.016, bevel: 0.006, tier: 0 });
      cover(upper, petrol, shoulder, -0.31, 0, 0.008);
      armorOn(upper, petrol, shoulder, s * side, -0.2, mirror([[-0.045, 0.06], [0.045, 0.06], [0.04, -0.05], [0, -0.075], [-0.04, -0.05]], s), { lift: 0.012, thick: 0.009 });
      only = 'mark50'; // große rote Kappe bis zur Armmitte mit gestaffelter Kante, darunter der silberne Bogen und der goldene Einsatz
      part(shell([[0.002, 0.092], [0.036, 0.085], [0.072, 0.06], [0.094, 0.02], [0.102, -0.03], [0.103, -0.075], [0.101, -0.098]], 1.03), petrol, 0, 0.002, 0, crown);
      for (let i = 0; i < 2; i++) part(band(0.1025, 0.0016), seam, 0, -0.072 + i * 0.013, 0, crown).scale.z = 1.03;
      cover(upper, petrol, shoulder, -0.335, 0, 0.01);
      armorOn(upper, steel, shoulder, s * side, -0.115, mirror([[-0.17, 0.062], [-0.06, 0.05], [0.06, 0.05], [0.17, 0.062], [0.168, 0.046], [0.11, 0.012], [0.05, -0.022], [0.004, -0.028], [-0.024, -0.036], [-0.036, -0.074], [-0.052, -0.044], [-0.09, -0.012], [-0.125, 0.018], [-0.168, 0.046]], s), { lift: 0.014, thick: 0.004, bevel: 0.003, tier: 0 });
      armorOn(upper, bone, shoulder, s * 1.45, -0.185, mirror([[-0.022, 0.026], [0.004, 0.036], [0.034, 0.044], [0.032, 0.008], [0.016, -0.03], [0.016, -0.1], [-0.012, -0.1], [-0.012, -0.034], [-0.024, -0.008]], s), { lift: 0.014, thick: 0.005, bevel: 0.003, tier: 0 });
      lamp(upper, shoulder, s * 1.45, -0.178, s * 0.004, 1, s * 0.3);
      only = null;
      not = SMOOTH;
      part(cap(0.1, 0.103, 0.106, 0.43), petrol, s * 0.01, 0.002, 0, shoulder, 0, 0, -s * 0.38);
      part(cap(0.094, 0.097, 0.1, 0.6), bone, s * 0.01, 0.002, 0, shoulder, 0, 0, -s * 0.38);
      armorOn(globe(0.1), petrol, crown, s * side, 0.026, mirror([[-0.07, 0.008], [-0.04, 0.046], [0.04, 0.046], [0.07, 0.008], [0.05, -0.02], [-0.05, -0.02]], s), { lift: 0.002, thick: 0.01 });
      armorOn(upper, petrol, shoulder, s * side, -0.2, mirror([[-0.06, 0.075], [0.06, 0.075], [0.05, -0.07], [0, -0.1], [-0.05, -0.07]], s), { lift: 0.007 });
      not = null;
      only = 'basalt';
      part(plate([[-0.085, -0.045], [0.085, -0.045], [0.066, 0.06], [-0.066, 0.06]], 0.13, 0.018), petrol, s * 0.03, 0.105, 0, shoulder, 0, 0, -s * 0.3);
      only = null;

      zone = ZONE.forearm;
      const elbow = joint(0, -UPPER, 0, shoulder);
      const lower = FOREARM(s);
      only = 'polar';
      for (let i = 0; i < 3; i++) flap(scale(0.062 - i * 0.008), i % 2 ? bone : petrol, s * (0.082 - i * 0.002), 0.06 - i * 0.075, 0, shoulder, 'z', s, 'brake', s * Math.PI / 2);
      only = null;
      strut(shoulder, [0, -0.2, 0.054], elbow, [0, -0.09, 0.052], 0.01);
      part(ball(0.047), dark, 0, 0, 0, elbow);
      for (const y of [0.018, 0, -0.018]) cover(lower, steel, elbow, y - 0.005, y + 0.005, 0.006); // Rippen am Gelenk
      skin(lower, elbow);
      only = SMOOTH;
      cover(lower, petrol, elbow, -0.25, -0.03, 0.011);
      only = ['zenit', 'zunder'];
      cover(lower, seam, elbow, -0.132, -0.126, 0.013);
      cover(lower, bone, elbow, -0.262, -0.244, 0.016);
      only = 'mark50'; // Goldbahn: oben breit von außen kommend, unten schmal bis zum Handgelenk, dazwischen silberne Winkel
      armorOn(lower, bone, elbow, s * 1.0, -0.13, mirror([[-0.018, 0.034], [0.018, 0.088], [0.052, 0.096], [0.058, 0.064], [0.012, 0.004], [0, -0.02], [-0.004, -0.108], [-0.026, -0.108], [-0.024, -0.04]], s), inlay);
      armorOn(lower, bone, elbow, -s * 0.75, -0.13, mirror([[0.026, 0.092], [0.038, 0.07], [0.012, 0.012], [0.002, -0.108], [-0.018, -0.108], [-0.01, 0.0]], s), inlay);
      vein(lower, elbow, s * 1.0, -0.13, mirror([[-0.032, -0.04], [-0.027, 0.036], [0.012, 0.098], [0.054, 0.106]], s), 0.004);
      for (let i = 0; i < 3; i++) vein(lower, elbow, s * 1.0, -0.13, mirror([[0.008 + i * 0.022, -0.1], [0.008 + i * 0.022, -0.014 - i * 0.022], [0.026 + i * 0.022, 0.008 - i * 0.022], [0.07 + i * 0.014, 0.058 - i * 0.026]], s), 0.0034);
      cover(lower, petrol, elbow, -0.045, -0.005, 0.01);
      cover(lower, petrol, elbow, -0.288, -0.232, 0.02);
      armorOn(lower, petrol, elbow, s * side, -0.235, mirror([[-0.055, 0.026], [0.01, 0.042], [0.055, 0.026], [0.06, -0.03], [0.02, -0.056], [-0.05, -0.042]], s), { lift: 0.021, thick: 0.009, bevel: 0.006, tier: 0 });
      only = SMOOTH;
      only = 'zunder'; // kräftiger Unterarmschutz in Stufen
      armorOn(lower, petrol, elbow, s * side, -0.13, mirror([[-0.065, 0.085], [0.065, 0.085], [0.066, 0.02], [0.045, -0.1], [-0.045, -0.1], [-0.066, 0.02]], s), { lift: 0.013, thick: 0.014, bevel: 0.007, tier: 0 });
      armorOn(lower, petrol, elbow, s * side, -0.12, mirror([[-0.035, 0.055], [0.035, 0.055], [0.026, -0.07], [-0.026, -0.07]], s), { lift: 0.036, thick: 0.008, bevel: 0.004 });
      armorOn(lower, petrol, elbow, 0, -0.13, [[-0.022, 0.07], [0.022, 0.07], [0.018, -0.09], [-0.018, -0.09]], { lift: 0.014, thick: 0.01, bevel: 0.004 });
      armorOn(lower, bone, elbow, Math.PI, 0, [[-0.03, 0.02], [0, 0.038], [0.03, 0.02], [0.024, -0.026], [-0.024, -0.026]], { lift: 0.008, thick: 0.01 });
      only = SMOOTH;
      nozzle(0, -0.288, 0, 0.044, elbow);           // Schubring ums Handgelenk
      part(band(0.047, 0.006), glow, 0, -0.316, 0, elbow);
      only = null;
      not = SMOOTH;
      cover(lower, bone, elbow, -0.285, -0.262, 0.01);
      armorOn(lower, petrol, elbow, s * side, -0.14, mirror([[-0.082, 0.085], [0.082, 0.085], [0.078, 0], [0.056, -0.112], [-0.056, -0.112], [-0.078, 0]], s), { lift: 0.008, thick: 0.013 });
      armorOn(lower, glow, elbow, 0, -0.14, [[-0.004, 0.07], [0.004, 0.07], [0.004, -0.09], [-0.004, -0.09]], { lift: 0.004, thick: 0.004, bevel: 0.002 });
      nozzle(s * 0.062, -0.235, 0.012, 0.027, elbow);
      for (const flame of this.flames) if (flame.parent === elbow) flame.userData.hand = s < 0 ? 0 : 1;
      flap(bowed([[-0.034, 0], [0.034, 0], [0.024, -0.14], [-0.024, -0.14]], 0.009, 0.004, 0.07).rotateY(s * Math.PI / 2), bone, s * 0.107, -0.06, 0, elbow, 'z', s);
      flap(bowed([[-0.022, 0], [0.022, 0], [0.016, -0.11], [-0.016, -0.11]], 0.009, 0.004, 0.06, -1), bone, 0, -0.07, -0.066, elbow, 'x', 1, 'shot' + (s < 0 ? 0 : 1));
      not = null;
      // Hand mit einzelnen Fingern, auf dem Rücken Platten in der Anzugfarbe
      const hand = handParts(s);
      part(merge(hand.skin), dark, 0, 0, 0, elbow);
      const knuckles = merge(hand.back);
      not = ['zunder', 'mark50'];
      seat(knuckles, steel, elbow);
      not = null;
      only = 'zunder';
      seat(merge(handParts(s).back), petrol, elbow);
      only = 'mark50'; // rote Finger, goldener Handrücken
      seat(merge(handParts(s, 1.05).skin), petrol, elbow);
      seat(merge(handParts(s, 1.05).back), bone, elbow);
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
      skin(upper, hip);
      only = SMOOTH;
      cover(upper, petrol, hip, -0.41, -0.03, 0.01);
      only = 'zenit';
      armorOn(upper, petrol, hip, s * 0.3, -0.17, mirror([[-0.06, 0.09], [0.06, 0.11], [0.075, 0], [0.05, -0.13], [-0.04, -0.13], [-0.065, -0.02]], s), { lift: 0.01, thick: 0.012, bevel: 0.008 });
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.055, 0.1], [0.055, 0.1], [0.045, -0.11], [-0.045, -0.11]], { lift: 0.01, thick: 0.01, bevel: 0.007 });
      cover(upper, bone, hip, -0.405, -0.382, 0.015);
      only = 'zunder'; // silberner Rahmen um die Oberschenkelplatte
      armorOn(upper, petrol, hip, 0, -0.355, [[-0.05, 0.02], [0, 0.0], [0.05, 0.02], [0.05, -0.03], [-0.05, -0.03]], { lift: 0.012, thick: 0.012 });
      armorOn(upper, petrol, hip, Math.PI, -0.2, [[-0.06, 0.11], [0.06, 0.11], [0.05, -0.1], [0, -0.13], [-0.05, -0.1]], { lift: 0.011, thick: 0.012 });
      armorOn(upper, bone, hip, s * 0.25, -0.17, mirror([[-0.07, 0.06], [0.05, 0.115], [0.09, 0.04], [0.07, -0.09], [0.01, -0.14], [-0.05, -0.1]], s), { lift: 0.012, thick: 0.014, bevel: 0.006, tier: 0 });
      armorOn(upper, petrol, hip, s * 0.25, -0.165, mirror([[-0.052, 0.045], [0.044, 0.09], [0.07, 0.03], [0.052, -0.075], [0.008, -0.112], [-0.036, -0.08]], s), { lift: 0.026, thick: 0.014, bevel: 0.007 });
      armorOn(upper, petrol, hip, s * 1.75, -0.2, mirror([[-0.04, 0.12], [0.045, 0.12], [0.035, -0.12], [-0.03, -0.12]], s), { lift: 0.013, thick: 0.01 });
      only = 'mark50'; // lange Goldraute mit Licht, silberne Klammer zum Knie, außen ein zweiter Goldstreifen
      cover(upper, petrol, hip, -0.06, 0.035, 0.011);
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
      only = null;
      not = SMOOTH;
      armorOn(upper, petrol, hip, s * 0.12, -0.19, mirror([[-0.07, 0.09], [0, 0.125], [0.075, 0.13], [0.078, 0], [0.055, -0.13], [0, -0.165], [-0.05, -0.13], [-0.07, -0.02]], s), { lift: 0.009, thick: 0.015, bevel: 0.008 });
      armorOn(upper, bone, hip, s * 1.62, -0.19, mirror([[-0.045, 0.125], [0.05, 0.115], [0.045, -0.04], [0.025, -0.14], [-0.028, -0.14]], s), { lift: 0.008 });
      armorOn(upper, petrol, hip, Math.PI, -0.23, [[-0.055, 0.08], [0.055, 0.08], [0.045, -0.1], [0, -0.125], [-0.045, -0.1]], { lift: 0.007 });

      not = null;
      zone = ZONE.shin;
      const knee = joint(0, -THIGH, 0, hip);
      only = 'polar';
      for (let i = 0; i < 3; i++) flap(scale(0.07 - i * 0.008), i % 2 ? bone : petrol, 0, -0.06 - i * 0.1, -0.158 + i * 0.008, hip, 'x', 1, 'brake');
      only = null;
      strut(hip, [0, -0.3, 0.074], knee, [0, -0.1, 0.072], 0.012);
      part(ball(0.058), dark, 0, 0, 0, knee);
      skin(lower, knee);
      only = 'zenit';
      armorOn(lower, bone, knee, 0, 0, [[-0.045, 0.03], [-0.02, 0.062], [0.02, 0.062], [0.045, 0.03], [0.04, -0.035], [0, -0.062], [-0.04, -0.035]], { lift: 0.012, thick: 0.012, bevel: 0.01 });
      only = 'zunder'; // Knie in Stufen mit silberner Fuge, darunter die hochgezogene Stulpe
      armorOn(lower, petrol, knee, 0, 0.022, [[-0.058, 0.012], [-0.03, 0.052], [0.03, 0.052], [0.058, 0.012], [0.05, -0.022], [-0.05, -0.022]], { lift: 0.014, thick: 0.014, bevel: 0.007 });
      armorOn(lower, bone, knee, 0, -0.012, [[-0.046, 0.006], [0.046, 0.006], [0.046, -0.006], [-0.046, -0.006]], { lift: 0.014, thick: 0.01, bevel: 0.003 });
      armorOn(lower, petrol, knee, 0, -0.07, [[-0.066, 0.042], [0.066, 0.042], [0.07, 0], [0.03, -0.05], [0, -0.075], [-0.03, -0.05], [-0.07, 0]], { lift: 0.014, thick: 0.013, bevel: 0.006 });
      armorOn(lower, petrol, knee, 0, -0.27, [[-0.04, 0.12], [0, 0.085], [0.04, 0.12], [0.05, 0.02], [0.034, -0.135], [-0.034, -0.135], [-0.05, 0.02]], { lift: 0.012, thick: 0.012, tier: 0.007 });
      for (const e of [-1, 1]) armorOn(lower, petrol, knee, e * 1.75, -0.24, mirror([[-0.045, 0.12], [0.03, 0.14], [0.045, 0.02], [0.022, -0.13], [-0.03, -0.15], [-0.05, 0]], e), { lift: 0.01, thick: 0.01, tier: 0.006 });
      only = SMOOTH;
      cover(lower, petrol, knee, -0.425, -0.045, 0.011);
      only = 'zenit';
      armorOn(lower, petrol, knee, 0, -0.24, [[-0.045, 0.13], [0.045, 0.13], [0.055, 0.02], [0.034, -0.14], [-0.034, -0.14], [-0.055, 0.02]], { lift: 0.011, thick: 0.012, bevel: 0.007 });
      only = 'mark50'; // hohe, glatte Kniekappe, darunter gestaffelte Silberbögen; am Knöchel laufen sie wieder zusammen
      armorOn(lower, petrol, knee, 0, -0.03, [[-0.056, 0.03], [-0.048, 0.062], [-0.026, 0.086], [0.026, 0.086], [0.048, 0.062], [0.056, 0.03], [0.056, -0.02], [0.046, -0.054], [0.022, -0.08], [-0.022, -0.08], [-0.046, -0.054], [-0.056, -0.02]], { lift: 0.014, thick: 0.01, bevel: 0.009, tier: 0 });
      for (let i = 0; i < 3; i++) vein(lower, knee, 0, -0.128 - i * 0.026, [[-0.088, 0.09], [-0.068, 0.05], [-0.03, 0.006], [-0.018, 0], [0.018, 0], [0.03, 0.006], [0.068, 0.05], [0.088, 0.09]], i === 2 ? 0.006 : 0.0034);
      for (let i = 0; i < 2; i++) vein(lower, knee, 0, -0.4 - i * 0.014, [[-0.085, 0.08], [-0.055, 0.02], [-0.03, 0], [0.03, 0], [0.055, 0.02], [0.085, 0.08]], 0.0032);
      only = ['zenit', 'zunder'];
      cover(lower, bone, knee, -0.436, -0.414, 0.015);
      only = null;
      not = SMOOTH;
      armorOn(lower, bone, knee, 0, 0, [[-0.042, 0.03], [0, 0.066], [0.042, 0.03], [0.034, -0.04], [0, -0.06], [-0.034, -0.04]], { lift: 0.012, thick: 0.014, bevel: 0.008 });
      armorOn(lower, petrol, knee, 0, -0.24, [[-0.085, 0.13], [-0.045, 0.165], [0, 0.135], [0.045, 0.165], [0.085, 0.13], [0.084, -0.02], [0.056, -0.17], [-0.056, -0.17], [-0.084, -0.02]], { lift: 0.008, thick: 0.013 });
      armorOn(lower, glow, knee, 0, -0.25, [[-0.005, 0.1], [0.005, 0.1], [0.004, -0.13], [-0.004, -0.13]], { lift: 0.05, thick: 0.003, bevel: 0.002 });
      cover(lower, bone, knee, -0.435, -0.415, 0.01);
      nozzle(-0.028, -0.3, 0.078, 0.028, knee);
      nozzle(0.028, -0.3, 0.078, 0.028, knee);
      flap(bowed([[-0.055, 0], [0, 0.02], [0.055, 0], [0.036, -0.18], [-0.036, -0.18]], 0.01, 0.006, 0.08), bone, 0, -0.085, 0.092, knee, 'x', -1);
      not = null;
      only = 'basalt';
      armorOn(lower, bone, knee, 0, -0.24, [[-0.06, 0.11], [0.06, 0.11], [0.045, -0.13], [-0.045, -0.13]], { lift: 0.03, thick: 0.016, bevel: 0.008 });
      only = null;
      const ankle = joint(0, -SHIN, 0, knee);
      part(hull(BOOT, { high: 0.03 }), dark, 0, 0, 0, ankle);
      cover(BOOT, steel, ankle, -0.098, -0.082, 0.004); // Sohle
      only = SMOOTH;
      cover(BOOT, petrol, ankle, -0.08, -0.012, 0.006);
      nozzle(0, -0.066, -0.02, 0.04, ankle);       // Schubring in der Sohle
      part(band(0.034, 0.007), glow, 0, -0.1, -0.02, ankle);
      only = null;
      not = SMOOTH;
      cover(BOOT, petrol, ankle, -0.08, -0.022, 0.006);
      not = ['zunder', 'mark50'];
      part(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.05, 0.043, 0.062), bone, 0, -0.082, -0.15, ankle); // Zehenkappe
      only = ['zunder', 'mark50'];
      not = null;
      part(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.051, 0.045, 0.064), petrol, 0, -0.082, -0.15, ankle);
      armorOn(BOOT, dark, ankle, 0, 0.012, [[-0.032, 0.012], [0.032, 0.012], [0.03, -0.012], [-0.03, -0.012]], { lift: 0.006, thick: 0.008, bevel: 0.004 });
      only = 'mark50';
      cover(lower, petrol, knee, -0.5, -0.42, 0.006);
      cover(BOOT, petrol, ankle, -0.02, 0.06, 0.007);
      for (const e of [-1, 1]) vein(BOOT, ankle, e * 1.5, -0.045, mirror([[-0.09, -0.012], [-0.05, -0.012], [-0.02, 0.008], [0.03, 0.008], [0.05, 0.03]], e), 0.0035);
      only = null;
      return { hip, knee, ankle };
    });

    // Raketenstufe: Schalen wachsen von der Hüfte abwärts um beide Beine zusammen
    this.rocket = joint(0, 0, 0, this.body);
    this.rocket.visible = false;
    const solid = (geometry, material, parent, y = 0) => {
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
      solid(shell(profile), material, stage);
      return stage;
    });
    steel.side = THREE.DoubleSide; // Düsenglocke ist innen hohl
    for (const i of [0, 1, 2]) solid(band(0.252 - (i === 2 ? 0.024 : 0), 0.009), i === 1 ? glow : seam, this.stages[i], [-0.31, -0.33, -0.35][i]);
    solid(band(0.268, 0.013), glow, this.stages[4], -0.415);
    this.fins = [0, 1, 2].map(i => {
      const root = joint(0, -0.05, 0, this.stages[2]);
      root.rotation.y = Math.PI / 2 + i * Math.PI * 2 / 3;
      const fin = joint(0.23, 0, 0, root);
      solid(plate([[0, 0], [0.32, -0.36], [0.32, -0.56], [0.03, -0.4]], 0.022, 0.01), petrol, fin);
      return fin;
    });
    this.exhaust = joint(0, -0.36, 0, this.stages[4]);
    for (const [material, width, length] of [[coreMaterial, 0.15, 1.7], [jacketMaterial, 0.25, 3.4]]) {
      const flame = new THREE.Mesh(flameGeometry, material);
      flame.scale.set(width, length, width);
      this.exhaust.add(flame);
    }

    // Der Anzug „Kurier“ als Koffer in der rechten Hand oder unter den Füßen
    this.kase = buildCase({ armor: petrol, trim: bone, steel, glow, dark });
    this.kase.root.visible = false;
    this.group.add(this.kase.root);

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
    for (const { mesh, zone } of this.pieces) {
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

  // ---------- Anzüge ----------

  // Gehört das Teil zur gewählten Helm- oder Panzerform?
  fits({ only, not, zone }) {
    const form = zone >= ZONE.helmet ? this.suit.helm : this.suit.plates;
    return (!only || holds(only, form)) && !holds(not, form);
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
    const suit = this.suit = { ...SUITS[index], ...this.mods[index], ...this.paint }; // paint: Sonderlackierung aus dem Keller
    if (suit.nano && SMOOTH.includes(suit.plates)) { // glatte Form hat Schubringe in Händen und Sohlen, also auch deren Haltung
      const { hover, tuck, soles, stoop } = SUITS.find(s => s.id === 'zenit');
      Object.assign(suit, { hover, tuck, soles, stoop });
    }
    this.tuning = this.tune({ ...suit.tuning, ...(suit.nano && FLIGHTS[suit.flight]) });
    this.pattern.value = suit.pattern ?? 0;
    this.livery.liveryOn.value = suit.livery ? 1 : 0;
    if (suit.livery) {
      this.livery.liveryMain.value.setHex(suit.livery.main);
      this.livery.liveryFire.value.setHex(suit.livery.fire);
    }
    this.nano.nanoGrain.value.set(...GROWTH[suit.growth ?? 'crystal']);
    this.armor.color.setHex(suit.armor);
    this.trim.color.setHex(suit.trim);
    const finish = FINISHES[suit.finish];
    this.visor.color.setHex(suit.visor);
    this.coreGlow.color.setHex(suit.glow);
    this.nano.nanoTint.value.setHex(suit.glow);
    [this.armor, this.trim].forEach((material, i) => {
      const kind = i === 1 ? 1 : 0; // Akzente glänzen anders als Panzer
      material.metalness = finish.metalness[kind];
      material.roughness = finish.roughness[kind];
      material.clearcoat = finish.clearcoat;
      material.iridescence = finish.iridescence;
      material.iridescenceIOR = 1.8;
    });

    // Flamme etwas satter und dunkler als die Leuchtfugen
    this.jet.color.setHex(suit.glow).offsetHSL(0, 0.1, -0.2);
    this.glow.color.setHex(suit.glow);
    this.pulse.set(suit.glow);
    for (const piece of this.pieces) {
      const bulk = piece.zone >= ZONE.helmet ? 1 : suit.bulk;
      const wide = new THREE.Vector3(bulk, 1, bulk);
      piece.home.copy(piece.seat).multiply(wide);
      piece.mesh.scale.copy(piece.size).multiply(wide);
      piece.full = piece.mesh.scale.clone();
    }
    // Unteranzug und Klappen wachsen mit, sonst klafft oder versinkt der Panzer
    const wider = new THREE.Vector3(suit.bulk, 1, suit.bulk);
    for (const { mesh, size, seat } of this.under) {
      mesh.scale.copy(size).multiply(wider);
      mesh.position.copy(seat).multiply(wider);
    }
    for (const { hinge, seat } of this.panels) hinge.position.copy(seat).multiply(wider);
    this.breadth = 1 + (suit.bulk - 1) * 0.8;
    this.showPieces(this.suited);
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
    // Der Kern sitzt auf der jeweils äußersten Brustschicht
    this.core.position.z = !visible ? -this.outfit.front : ({ basalt: -0.222, zenit: -0.182, zunder: -0.1, mark50: -0.1 }[this.suit.plates] ?? -0.176) * this.suit.bulk;
  }

  // Person im Anzug neu aufbauen, siehe charakter.js
  setCharacter(character) {
    this.outfit?.dispose();
    this.character = character;
    this.outfit = dressCharacter(this, character, ZONE);
    if (this.suit && !this.suited) this.core.position.z = -this.outfit.front;
  }

  // Diese Anzüge hat man immer dabei: als Magnetkern auf der Brust oder als Koffer
  get portable() { return !!(this.suit.nano || this.suit.kase); }

  startCarried(reverse) {
    if (this.suit.nano) this.startNano(reverse);
    else this.startCase(reverse);
  }

  // Koffer hinwerfen und draufspringen; reverse = der Anzug faltet sich wieder zusammen
  startCase(reverse) {
    const rush = !reverse && this.peak !== null;
    if (!rush) this.velocity.set(0, 0, 0);
    this.suited = false;
    this.maskOpen = false;
    this.showPieces(reverse);
    const steps = Object.entries(CASE.steps).map(([name, start]) => {
      const pieces = this.pieces.filter(p => p.zone === ZONE[name] && this.fits(p));
      return { zone: ZONE[name], pieces: pieces.map((piece, i) => ({ piece, start: start + CASE.spread * i / pieces.length, k: reverse ? 1 : 0 })), k: reverse ? 1 : 0 };
    });
    this.suitUp = { kase: true, time: 0, clock: reverse ? CASE.end : rush ? CASE.land : 0, end: rush ? RUSH_TIME : reverse ? 2.7 : CASE.end, reverse, rush, steps };
    this.emit('servo');
  }

  updateCase() {
    const s = this.suitUp;
    const share = clamp(s.time / s.end, 0, 1);
    const before = s.clock;
    s.clock = s.reverse ? CASE.end * (1 - share) : s.rush ? lerp(CASE.land, CASE.end, share) : s.time;
    const passed = at => (before < at) !== (s.clock < at);
    if (passed(CASE.land)) this.events.push({ type: 'clamp', strength: 1, position: this.position.clone(), velocity: this.velocity });
    this.group.updateMatrixWorld(true);
    const center = this.kase.root.getWorldPosition(new THREE.Vector3());
    const [home, bow, inverse] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
    for (const step of s.steps) {
      let least = 1;
      for (const entry of step.pieces) {
        const { piece, start } = entry;
        const k = clamp((s.clock - start) / CASE.flight, 0, 1);
        least = Math.min(least, k);
        if (k === entry.k && (k === 0 || k === 1)) continue;
        entry.k = k;
        const { mesh } = piece;
        mesh.visible = k > 0;
        if (k === 1) { mesh.position.copy(piece.home); mesh.quaternion.copy(piece.turn); mesh.scale.copy(piece.full); continue; }
        // Vom Koffer außen am Körper hoch, dabei klappt die Platte auf
        const p = smoothstep(k, 0, 1);
        mesh.parent.localToWorld(home.copy(piece.home));
        bow.copy(home).sub(center).setY(0);
        if (bow.lengthSq() < 0.0004) bow.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)).multiplyScalar(0.1);
        bow.setLength(0.42).add(center);
        bow.y = lerp(center.y, home.y, 0.72);
        const a = center.clone().lerp(bow, p);
        mesh.position.copy(mesh.parent.worldToLocal(a.lerp(bow.lerp(home, p), p)));
        mesh.quaternion.copy(piece.turn).multiply(inverse.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (1 - p) * 4));
        mesh.scale.copy(piece.full).multiplyScalar(lerp(0.12, 1, p));
      }
      if ((step.k < 1 && least === 1) || (step.k === 1 && least < 1)) this.events.push({ type: 'clamp', strength: 1, position: home.copy(this.position).setY(this.position.y + 0.3 + step.zone * 0.22), velocity: this.velocity });
      if (step.k === 0 && least > 0) this.emit('servo');
      step.k = least;
    }
    if (s.time >= s.end) this.skipSuitUp();
  }

  // Koffer: in der Hand, im Wurf, unter den Füßen. Rückgabe: so hoch steht die Figur darüber
  placeCase() {
    const { root } = this.kase;
    const s = this.suitUp?.kase ? this.suitUp : null;
    root.visible = !!s || (!!this.suit.kase && !this.suited && !this.suitUp);
    if (!root.visible) return 0;
    const { elbow } = this.arms[1];
    const clock = s ? s.clock : 0;
    const drop = s ? smoothstep(clock, 0.12, CASE.land - 0.1) : 0;
    // In der Hand hängt er senkrecht, die Schmalseite nach außen
    this.group.updateWorldMatrix(true, true);
    const hand = elbow.localToWorld(new THREE.Vector3(0, -0.4, -0.004));
    const carried = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.heading, 0)).multiply(CARRIED);
    const held = new THREE.Vector3(0, -CASE_HEIGHT / 2, 0.245).applyQuaternion(carried).add(hand);
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.heading, 0));
    root.quaternion.slerpQuaternions(carried, flat, drop);
    root.position.copy(this.group.worldToLocal(held)).lerp(new THREE.Vector3(0, 0, 0), drop);
    root.position.y += Math.sin(drop * Math.PI) * 0.12;
    const used = smoothstep(clock, CASE.steps.shin, CASE.end - 0.2);
    this.kase.pose(smoothstep(clock, CASE.land, CASE.land + CASE.open), used);
    root.scale.setScalar(Math.max(0.01, 1 - smoothstep(clock, CASE.end - 0.45, CASE.end)));
    if (!s) return 0;
    const hop = s.rush ? 0 : Math.sin(smoothstep(clock, 0.15, CASE.land) * Math.PI) * 0.42;
    return hop + CASE_HEIGHT * 0.5 * smoothstep(clock, 0.35, 0.6) * (1 - used);
  }

  // Ist diese Zone schon unter der Panzerung verschwunden?
  covered(zone) {
    if (this.suited) return true;
    const s = this.suitUp;
    if (!s) return false;
    if (s.nano) return this.nano.nanoFront.value > NANO_COVER[zone];
    if (s.kase) return s.steps.find(step => step.zone === zone).k > 0.85;
    const parts = s.groups.filter(g => g.pieces[0].zone === zone);
    return parts.length > 0 && parts.every(g => g.k > 0.9);
  }

  // Kleidung und Unteranzug wechseln sich Zone für Zone ab
  showOutfit(dt) {
    const { outfit } = this;
    const hidden = Object.values(ZONE).map(zone => this.covered(zone));
    for (const { group, zone } of outfit.groups) group.visible = !hidden[zone];
    for (const layer of this.under) layer.mesh.visible = hidden[layer.zone] && this.fits(layer);
    // Ohne Panzer sind Schultern und Hüfte schmaler
    this.slim = this.suited ? 0 : !this.suitUp ? 1 : clamp(this.slim + (hidden[ZONE.chest] ? -dt : dt) / 0.35, 0, 1);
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
    if (this.suitUp.kase) { this.updateCase(); return; }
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
  makeCore(index, paint = null) {
    const { glow } = { ...this.mods[index], ...paint };
    const copy = this.core.clone(true);
    copy.visible = true;
    copy.traverse(o => {
      if (o.material !== this.coreGlow && o.material !== this.coreDeep) return;
      o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(o.material === this.coreDeep ? 0.5 : 0.95) });
    });
    copy.scale.setScalar(2);
    return copy;
  }

  // Standbild eines Anzugs für das Regal in der Halle
  makeMannequin(index, paint = null) {
    const worn = this.suitIndex;
    const wornPaint = this.paint;
    this.paint = paint;
    const { suited, heading } = this;
    this.suited = true;
    this.maskOpen = false;
    this.mask = spring();
    this.setSuit(index);
    this.heading = 0;
    this.animate(0.016, { forward: 0, right: 0, up: 0, boost: false }, { yaw: 0, pitch: 0 });
    const copy = this.group.clone(true);
    const materials = new Map();
    copy.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.blending === THREE.AdditiveBlending) o.visible = false;
      if (!materials.has(o.material)) {
        const twin = o.material.clone();
        // Kopien verlieren den Lack-Shader; er bekommt sie hier mit festen Werten, damit das Regal den Anzugwechsel nicht mitmacht
        if (o.material === this.armor || o.material === this.trim) growable(twin, frozenLook(this));
        materials.set(o.material, twin);
      }
      o.material = materials.get(o.material);
    });
    this.heading = heading;
    this.suited = suited;
    this.paint = wornPaint;
    this.setSuit(worn);
    return copy;
  }

  // Der eigene Anzug als leere Hülle, die sich öffnen und wieder schließen kann (siehe sentry.js)
  makeSentry() {
    const { flying } = this;
    this.flying = false;
    const figure = this.makeMannequin(this.suitIndex, this.paint);
    this.flying = flying;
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
    return {
      figure,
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

  takeHit() { this.vigor.hit(); }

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
      ((v.z > 0 ? BOUNDS.z - z : BOUNDS.z + z)) / Math.max(1, Math.abs(v.z))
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
      if (!ghost) this.world.collide(pos, this.velocity, 0.7);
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
      mix('suitUp', this.suitUp && !this.suitUp.rush ? (this.suitUp.kase ? smoothstep(this.suitUp.clock, CASE.land, 1.2) * 0.8 : 1) : 0);
      if (this.suitUp?.kase && !this.suitUp.rush) mix('touchdown', smoothstep(this.suitUp.clock, 0.1, 0.35) * (1 - smoothstep(this.suitUp.clock, 0.6, 0.95)) * 0.8);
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
      lean += (wobble(t * 0.9, 4) * 0.05 + (this.suit.stoop ?? 0)) * heavy;
      bank = clamp(side / this.tuning.flySpeed, -1, 1) * 0.55 - this.turnRate * lerp(0.1, 0.42, fast);
      bank = clamp(bank, -1.25, 1.25) + wobble(t * 0.8, 9) * 0.06 * heavy;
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
        goal['armZ' + i] += clamp(-accel.y * 0.008, -0.25, 0.45) + clamp(s * this.bank.x * 0.3, -0.08, 0.4);
        goal['armX' + i] += clamp(-accel.z * 0.005, -0.35, 0.35) * (1 - braking);
        // Ausgleichsbewegungen im Schweben, dazu feines Zittern der Unterarme
        goal['armX' + i] += wobble(t * 1.3, i + 1) * 0.16 * heavy;
        goal['armZ' + i] += wobble(t * 1.1, i + 11) * 0.12 * heavy;
        goal['elbow' + i] += (wobble(t * 1.6, i + 5) * 0.16 + Math.sin(t * 34 + i * 2) * 0.025) * heavy;
        goal['hipX' + i] += wobble(t * 1.0, i + 21) * 0.13 * heavy;
        goal['knee' + i] += (wobble(t * 1.4, i + 31) * 0.16 + Math.sin(t * 29 + i) * 0.015) * heavy;
        goal['ankle' + i] += wobble(t * 2.1, i + 41) * 0.14 * heavy;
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
    if (this.suit.kase && !this.suited && !this.suitUp) { // mit Koffer in der Hand schwingt der Arm kaum
      this.arms[1].shoulder.rotation.x *= 0.3;
      this.arms[1].elbow.rotation.x *= 0.2;
    }
    this.finishPose(dt);

    // Rolle: eine volle, weich beschleunigte Drehung um die Flugachse
    const progress = 1 - this.roll / this.tuning.rollTime;
    const spin = this.roll > 0 ? smoothstep(progress, 0, 1) * Math.PI * 2 * this.rollDirection : 0;
    this.body.rotation.set(-this.lean.x, this.heading, -this.bank.x - spin);

    const reach = this.standHeight() + this.hop(run);
    pull(this.sag, this.flying ? clamp(-accel.y * 0.012, -0.5, 0.4) : 0, 6, 0.45, dt);
    this.airborne = damp(this.airborne ?? 0, this.flying ? 1 : 0, this.flying ? 10 : 30, dt);
    const floating = 1.15 + this.sag.x + (wobble(t * 1.2, 2) * 0.16 + Math.sin(t * 31) * 0.006) * heavy;
    this.body.position.set(
      wobble(t * 0.7, 6) * 0.12 * heavy, lerp(reach, floating, this.airborne), wobble(t * 0.6, 8) * 0.1 * heavy
    );

    this.body.position.y += this.placeCase();

    if (this.heroTime > 0) this.punchGround(smoothstep(this.heroTime, 0.25, 0.75));
    this.quiet[0] = damp(this.quiet[0], 0, 16, dt);
    this.quiet[1] = quiet;
    this.animateThrust(dt, fast, boost, braking);
  }

  setJoints(j) {
    this.waist.rotation.set(j.waistX, j.waistY, j.waistZ);
    this.head.rotation.set(j.headX, j.headY, j.headZ);
    for (const i of [0, 1]) {
      this.arms[i].shoulder.rotation.set(j['armX' + i], 0, j['armZ' + i]);
      this.arms[i].elbow.rotation.x = Math.max(0, j['elbow' + i]);
      this.legs[i].hip.rotation.set(j['hipX' + i], 0, j['hipZ' + i]);
      this.legs[i].knee.rotation.x = Math.min(0, j['knee' + i]);
      this.legs[i].ankle.rotation.x = clamp(j['ankle' + i], -1.3, 0.8);
    }
  }

  // Alles, was von der fertigen Haltung abhängt: Kleidung, Kolben, Maske
  finishPose(dt) {
    this.showOutfit(dt);
    this.legs.forEach(({ hip }, i) => {
      hip.position.x = (i ? 1 : -1) * lerp(lerp(HIP * this.breadth, this.outfit.hip, this.slim), 0.075, this.fuse);
      hip.visible = this.fuse < 0.85;
    });
    this.animateStruts();
    this.head.visible = !(this.helmetView && this.suited);
    // Einen Kern trägt nur, wer einen Anzug anhat; der Nano-Kern bleibt auch danach auf der Brust
    const chest = this.suitUp?.groups?.find(g => g.arm === 'high-1' && g.start < 2);
    this.nano.nanoTime.value = performance.now() / 1000 % 1000;
    this.core.visible = this.suited || !!this.suit.nano || (!!chest && chest.k === 1) || (!!this.suitUp?.kase && this.covered(ZONE.chest));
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
      halo.visible = this.flying && this.suited && SMOOTH.includes(this.suit.plates);
      halo.scale.setScalar(0.24 + Math.min(this.power, 3) * 0.15);
    }
    this.haloMaterial.color.setHex(this.suit.glow);
    this.haloMaterial.opacity = Math.min(0.75, 0.25 + this.power * 0.17);
    const open = {
      power: pull(this.flaps, clamp(this.power, 0, 1.6) * 0.42, 12, 0.5, dt),
      brake: pull(this.airbrake, braking * 1.2 + smoothstep(this.landTime, 0, 0.4) * 0.7, 15, 0.55, dt),
    };
    for (const i of [0, 1]) {
      const firing = this.aimTime > 0 && this.shotSide === (i ? 1 : -1);
      open['shot' + i] = pull(this.muzzle[i], firing ? 0.8 : 0, 24, 0.6, dt);
    }
    for (const { hinge, axis, direction, drive } of this.panels) hinge.rotation[axis] = Math.max(0, open[drive]) * direction;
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
