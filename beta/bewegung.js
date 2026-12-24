// bewegung.js – Laufzyklus aus Schlüsselhaltungen und die Posen der Finisher. Ohne Three.js, damit es einzeln testbar ist

const mix = (a, b, k) => a + (b - a) * k;
const clamp01 = n => Math.min(1, Math.max(0, n));

// Acht Haltungen eines Beins: Aufsetzen, Stand, Abdruck, Abheben, Anfersen, Durchschwingen, Kniehub, Ausgreifen.
// Hüfte positiv = nach vorn, Knie negativ = gebeugt, Fußgelenk negativ = Zehen gestreckt
const WALK = {
  hip: [0.42, 0.24, 0, -0.28, -0.24, 0.12, 0.42, 0.5],
  knee: [-0.08, -0.2, -0.1, -0.24, -0.75, -0.95, -0.5, -0.12],
  ankle: [0.1, 0, 0.14, -0.3, -0.25, 0, 0.1, 0.18],
};
const RUN = {
  hip: [0.6, 0.3, -0.12, -0.5, -0.3, 0.4, 1.0, 0.9],
  knee: [-0.35, -0.6, -0.36, -0.28, -1.3, -1.9, -1.5, -0.6],
  ankle: [0.08, 0.26, 0.04, -0.6, -0.5, -0.2, 0.1, 0.14],
};

// Weiche, geschlossene Kurve durch die acht Haltungen
export function around(list, phase) {
  const n = list.length;
  const at = (phase - Math.floor(phase)) * n;
  const i = Math.floor(at);
  const k = at - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map(o => list[(i + o + n) % n]);
  return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)));
}

// Meter je Doppelschritt: im Gehen kurz, im Rennen mit Flugphase
export const cycleLength = pace => mix(1.7, 4.4, clamp01(pace));

// Gelenkwinkel für einen Schritt; links ist einen halben Zyklus versetzt
export function gait(stride, pace) {
  const run = clamp01((pace - 0.25) / 0.6);
  const leg = (key, phase) => mix(around(WALK[key], phase), around(RUN[key], phase), run);
  const goal = {};
  for (const i of [0, 1]) {
    const phase = stride + (i ? 0 : 0.5);
    goal['hipX' + i] = leg('hip', phase);
    goal['knee' + i] = leg('knee', phase);
    goal['ankle' + i] = leg('ankle', phase);
    goal['hipZ' + i] = 0.04;
    // Der Arm schwingt mit dem Bein der anderen Seite
    const swing = leg('hip', phase + 0.5) - 0.2;
    goal['armX' + i] = swing * mix(0.7, 1.25, run);
    goal['armZ' + i] = mix(0.12, 0.2, run);
    goal['elbow' + i] = mix(0.3, 1.45, run) + swing * mix(0.2, 0.35, run);
  }
  const twist = Math.sin(stride * Math.PI * 2 + 0.5);
  goal.waistX = -mix(0.04, 0.24, run);
  goal.waistY = twist * mix(0.09, 0.26, run);
  goal.waistZ = Math.cos(stride * Math.PI * 2) * mix(0.03, 0.05, run);
  goal.headX = mix(0.02, 0.2, run);
  goal.headY = -goal.waistY * 0.8; // der Blick bleibt ruhig
  return goal;
}

// ---------- Posen der Finisher ----------
// Gleiche Regeln wie POSES in player.js: ein Wert für beide Seiten, ein Paar für [links, rechts]

export const ACTS = {
  ready: { waistX: -0.22, waistY: -0.3, headX: 0.1, headY: 0.25, armX: [1.0, 0.5], armZ: [0.15, 0.3], elbow: [1.5, 1.9], hipX: [0.5, -0.25], hipZ: 0.16, knee: [-0.6, -0.4], ankle: [0.1, 0.25] },
  lunge: { waistX: -0.35, headX: 0.35, armX: [-0.5, -0.9], armZ: 0.35, elbow: [0.6, 1.4], hipX: [0.9, -0.6], hipZ: 0.05, knee: [-1.1, -0.4], ankle: [0, -0.7] },
  windup: { waistX: -0.05, waistY: -0.75, headY: 0.65, armX: [1.1, -0.7], armZ: [0.1, 0.5], elbow: [0.9, 1.9], hipX: [0.6, -0.4], hipZ: 0.12, knee: [-0.7, -0.5], ankle: 0 },
  punch: { waistX: -0.18, waistY: 0.7, headY: -0.6, armX: [-0.4, 1.62], armZ: [0.3, -0.05], elbow: [1.7, 0.03], hipX: [0.75, -0.6], hipZ: 0.1, knee: [-0.85, -0.12], ankle: [0.1, -0.5] },
  punchLeft: { waistX: -0.18, waistY: -0.7, headY: 0.6, armX: [1.62, -0.4], armZ: [-0.05, 0.3], elbow: [0.03, 1.7], hipX: [-0.6, 0.75], hipZ: 0.1, knee: [-0.12, -0.85], ankle: [-0.5, 0.1] },
  uppercut: { waistX: 0.25, waistY: 0.5, headX: 0.35, armX: [-0.5, 2.9], armZ: [0.35, 0], elbow: [1.2, 0.25], hipX: [0.9, -0.2], hipZ: 0.05, knee: [-1.3, -0.1], ankle: -0.8 },
  raise: { waistX: 0.3, headX: 0.1, armX: 2.9, armZ: 0.12, elbow: 0.7, hipX: [0.5, -0.4], hipZ: 0.08, knee: [-0.9, -0.7], ankle: -0.7 },
  smash: { waistX: -0.75, headX: 0.5, armX: 1.0, armZ: -0.08, elbow: 0.15, hipX: [0.5, -0.1], hipZ: 0.1, knee: [-0.9, -0.6], ankle: -0.6 },
  axeUp: { waistX: 0.15, armX: 0.2, armZ: 0.9, elbow: 0.5, hipX: [-0.2, 2.35], hipZ: 0.05, knee: [-0.3, -0.1], ankle: [-0.7, 0.4] },
  axeDown: { waistX: -0.4, headX: 0.1, armX: -0.5, armZ: 0.8, elbow: 0.4, hipX: [-0.5, 0.85], hipZ: 0.05, knee: [-0.9, 0], ankle: [-0.7, 0.3] },
  kick: { waistX: 0.35, headX: -0.4, armX: -0.35, armZ: 0.55, elbow: 0.6, hipX: [0.9, 1.5], hipZ: 0.02, knee: [-2.0, 0], ankle: [-0.4, 0.5] },
  grip: { waistX: -0.12, headX: 0.05, armX: 1.5, armZ: 0.12, elbow: 0.12, hipX: [0.45, -0.35], hipZ: 0.18, knee: [-0.55, -0.35], ankle: 0.1 },
  swing: { waistX: 0.3, headX: -0.15, armX: 1.55, armZ: 0.05, elbow: 0.02, hipX: [0.4, 0.2], hipZ: 0.26, knee: [-0.5, -0.4], ankle: 0.15 },
  carry: { waistX: 0.12, headX: 0.35, armX: 3.0, armZ: 0.2, elbow: 0.12, hipX: [0.1, -0.1], hipZ: 0.05, knee: [-0.35, -0.08], ankle: -1.1 },
  palm: { waistX: 0, waistY: 0.35, headY: -0.3, armX: [-0.2, 1.55], armZ: [0.35, 0], elbow: [0.6, 0.05], hipX: [0.3, -0.25], hipZ: 0.16, knee: [-0.35, -0.12], ankle: 0.05 },
  reactor: { waistX: 0.22, headX: -0.12, armX: -0.45, armZ: 0.75, elbow: 0.5, hipX: [0.35, -0.35], hipZ: 0.24, knee: [-0.5, -0.25], ankle: 0.1 },
  aim: { waistX: 0.02, headX: 0, armX: 1.56, armZ: -0.12, elbow: 0.04, hipX: [0.4, -0.3], hipZ: 0.2, knee: [-0.45, -0.2], ankle: 0.05 },
  aimUp: { waistX: 0.2, headX: 0.5, armX: 2.55, armZ: -0.1, elbow: 0.04, hipX: [0.35, -0.1], hipZ: 0.1, knee: [-0.7, -0.3], ankle: -0.7 },
  ride: { waistX: -0.35, headX: 0.1, armX: [0.9, 0.3], armZ: [0.5, 0.9], elbow: [0.4, 0.5], hipX: [0.95, 0.55], hipZ: 0.34, knee: [-1.4, -1.1], ankle: 0.4 },
  stompUp: { waistX: 0.1, waistY: -0.4, headX: -0.3, armX: [0.9, 2.9], armZ: [0.4, 0.25], elbow: [0.3, 1.2], hipX: [1.05, 0.6], hipZ: 0.3, knee: [-1.6, -1.2], ankle: 0.4 },
  stomp: { waistX: -0.95, waistY: 0.35, headX: 0.35, armX: [-0.4, 1.0], armZ: [0.7, 0], elbow: [0.6, 0.05], hipX: [1.4, 0.9], hipZ: 0.3, knee: [-1.9, -1.6], ankle: 0.5 },
  ball: { waistX: -0.7, headX: -0.4, armX: 0.9, armZ: 0.05, elbow: 1.5, hipX: 1.9, hipZ: 0.05, knee: -2.1, ankle: -0.3 },
  spread: { waistX: 0.3, headX: 0.1, armX: 0.1, armZ: 1.45, elbow: 0.1, hipX: [0.35, -0.15], hipZ: 0.22, knee: [-0.6, -0.25], ankle: -0.9 },
  drill: { waistX: 0.08, headX: 0.3, armX: 3.08, armZ: -0.06, elbow: 0.05, hipX: 0, hipZ: 0, knee: -0.03, ankle: -1.3 },
  missile: { waistX: 0.08, headX: 0.5, armX: -0.3, armZ: 0.12, elbow: 0.02, hipX: 0, hipZ: 0, knee: -0.03, ankle: -1.3 },
  fist: { waistX: 0.1, waistY: 0.3, headX: 0.4, armX: [-0.3, 3.0], armZ: [0.25, 0.02], elbow: [0.4, 0.02], hipX: [0.35, -0.05], hipZ: 0.03, knee: [-0.9, -0.05], ankle: -1.2 },
  clap: { waistX: -0.2, headX: 0.05, armX: 1.5, armZ: -0.32, elbow: 0.3, hipX: [0.4, 0.1], hipZ: 0.12, knee: [-0.8, -0.4], ankle: -0.6 },
  snap: { waistX: 0.02, waistY: -0.1, headY: 0.35, headX: -0.1, armX: [0, 2.3], armZ: [0.15, 0.35], elbow: [0.25, 1.1], hipX: [0.08, -0.08], hipZ: 0.1, knee: -0.05, ankle: 0 },
  kneel: { waistX: -0.45, headX: -0.1, armX: [0.7, -0.6], armZ: [0.2, 0.6], elbow: [0.6, 0.15], hipX: [1.5, 0.0], hipZ: 0.1, knee: [-1.55, -1.5], ankle: [0.05, -0.5] },
  crossed: { waistX: 0.06, headX: -0.05, armX: 0.8, armZ: -0.35, elbow: 1.75, hipX: [0.06, -0.06], hipZ: 0.13, knee: -0.03, ankle: 0 },
  proud: { waistX: 0.08, headX: 0.05, armX: -0.1, armZ: 0.35, elbow: 0.35, hipX: [0.08, -0.08], hipZ: 0.16, knee: -0.03, ankle: 0 },
  salute: { waistX: 0.05, headX: -0.05, headY: 0.15, armX: [-0.15, 1.75], armZ: [0.4, 0.75], elbow: [0.4, 2.15], hipX: [0.55, 0], hipZ: 0.08, knee: [-1.0, -0.15], ankle: -0.7 },
  cheer: { waistX: 0.15, waistY: 0.15, headX: 0.2, armX: [-0.1, 2.95], armZ: [0.5, 0.15], elbow: [1.2, 0.35], hipX: [0.9, 0], hipZ: 0.08, knee: [-1.4, -0.1], ankle: -0.8 },
  lounge: { waistX: -0.35, headX: -0.35, armX: 2.35, armZ: 0.85, elbow: 2.3, hipX: [0.75, 1.0], hipZ: 0.02, knee: [-0.5, -1.35], ankle: -0.3 },
  floatEnd: { waistX: 0.05, headX: -0.1, armX: [0.1, -0.1], armZ: 0.5, elbow: 0.45, hipX: [0.5, 0.05], hipZ: 0.08, knee: [-0.9, -0.2], ankle: -0.8 },
};
