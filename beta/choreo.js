// choreo.js – die zwölf Finisher als Drehbücher: sechs vom Boden, sechs aus der Luft.
// Alle Maße in Bühnenkoordinaten: x = rechts, y = hoch, z = zum Gegner hin. Null ist die Stelle, an der die Figur steht oder fliegt.
// Ohne Three.js, damit die Drehbücher einzeln testbar sind.
//
// Ein Drehbuch entsteht aus der Größe des Gegners { r = halbe Tiefe, h = halbe Höhe } und liefert
//   time   Länge in Sekunden, kill = Zeitpunkt des letzten Treffers
//   hero   (t) => { at, yaw, pitch, roll, pose, fly, thrust, gait, fist }, at = Füße
//   foe    (t) => { at, yaw, pitch, roll }, at = Mitte
//   slow   [[von, bis, Tempo]], shots = Kamera, cues = [[Zeit, (s) => …]], during = (s, t, dt) => …

const PI = Math.PI;
const TAU = PI * 2;
const clamp01 = n => Math.min(1, Math.max(0, n));
const mix = (a, b, k) => a + (b - a) * k;
const EASE = {
  lin: k => k,
  in: k => k * k * k,
  out: k => 1 - (1 - k) ** 3,
  io: k => k * k * (3 - 2 * k),
};
export const span = (t, a, b, ease = 'io') => EASE[ease](clamp01((t - a) / (b - a)));

// Schlüsselbilder [Zeit, { at, yaw, pitch, roll, pose, … }]. Fehlendes bleibt wie zuvor, ease gilt für den Weg dorthin
export function track(keys) {
  const full = [];
  let last = { at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0 };
  for (const [time, key] of keys) full.push([time, last = { ...last, ease: 'io', ...key }]);
  return t => {
    let i = full.findLastIndex(([time]) => time <= t);
    if (i < 0) i = 0;
    const [ta, a] = full[i];
    const [tb, b] = full[i + 1] ?? [ta + 1, a];
    const k = EASE[b.ease](clamp01((t - ta) / (tb - ta)));
    return { ...a, at: a.at.map((n, c) => mix(n, b.at[c], k)), yaw: mix(a.yaw, b.yaw, k), pitch: mix(a.pitch, b.pitch, k), roll: mix(a.roll, b.roll, k) };
  };
}

// ---------- Am Boden ----------

const GROUND = {
  himmelfahrt: {
    name: 'Himmelfahrt',
    script({ r, h }) {
      const y = Math.max(1.5, h + 0.3);
      const z = 9 + r;
      const front = z - r - 0.35;
      return {
        time: 5.1, kill: 3.02,
        slow: [[0.84, 1.0, 0.22], [2.02, 2.34, 0.4], [2.98, 3.14, 0.18]],
        hero: track([
          [0, { pose: 'ready' }],
          [0.4, { at: [0, 0, -0.4], pose: 'lunge', thrust: 1 }],
          [0.78, { at: [0, 0, front - 0.6], pose: 'windup', ease: 'in' }],
          [0.86, { at: [0, 0, front], pose: 'uppercut' }],
          [1.05, { at: [0, 0.3, front], fly: true, thrust: 1.4 }],
          [1.75, { at: [0, 15.5, z - 1.4], pose: 'ball', ease: 'out' }],
          [2.1, { at: [0, 16.8, z - 1.0], pitch: -TAU, pose: 'axeUp', ease: 'lin' }],
          [2.32, { at: [0, 16.4 + h, z - 0.9], pose: 'axeDown', thrust: 0.3 }],
          [2.62, { at: [0, 15.5, z - 1.2], pose: 'fist', pitch: -TAU + PI, thrust: 1.6 }],
          [3.0, { at: [0, h + 1.1, z], ease: 'in' }],
          [3.06, { at: [0, 0, z - r - 0.6], pitch: 0, pose: 'hero', fly: false, thrust: 0, fist: true, ease: 'lin' }],
          [4.1, { pose: 'hero' }],
          [4.12, { pose: 'proud', fist: false }],
        ]),
        foe: track([
          [0, { at: [0, y + 1, z] }],
          [0.86, { at: [0, y, z] }],
          [1.8, { at: [0, 15.2, z], pitch: -2.2, roll: 0.5, ease: 'out' }],
          [2.36, { at: [0, 15.6, z], pitch: -2.6 }],
          [2.72, { at: [0, h * 0.6, z], pitch: -PI, roll: 0.2, ease: 'in' }],
        ]),
        shots: [
          [0, { rel: 'hero', from: [1.8, 0.9, 2.6], to: [1.4, 1.1, 2.9], look: 'hero', fov: 42 }],
          [0.45, { from: [4.5 + r, 0.7, front - 3], to: [3.5 + r, 0.6, front - 1.5], look: 'foe', fov: 62, roll: 0.08 }],
          [1.02, { from: [2.5, 0.5, front - 6], to: [2.5, 1.2, front - 7], look: 'foe', fov: 58 }],
          [1.72, { rel: 'foe', from: [5 + r, 2.5, -4], to: [4 + r, 3.4, -5], look: 'both', fov: 55, roll: -0.1 }],
          [2.4, { from: [6 + r, 1, z - 8], to: [6 + r, 1.2, z - 9], look: 'foe', fov: 66 }],
          [3.3, { from: [-2.6, 0.5, z - r - 4.6], to: [-1.8, 1.2, z - r - 5.4], look: 'hero', fov: 46 }],
        ],
        cues: [
          [0.4, s => s.dash()],
          [0.86, s => s.hit(1, [0, 1, 0.1])],
          [1.05, s => s.takeoff()],
          [2.34, s => s.hit(1.2, [0, -1, 0.1])],
          [2.72, s => s.crash(0.8)],
          [2.66, s => s.sound('sonic')],
          [3.02, s => { s.kill(); s.crater(16); }],
        ],
      };
    },
  },

  hammerwurf: {
    name: 'Hammerwurf',
    script({ r, h }) {
      const y = Math.max(1.55, h + 0.25);
      const g = r + 0.75; // Abstand Brust zu Gegnermitte beim Halten
      const z = 7;
      const from = 0.85;
      const to = 2.75;
      const turn = t => TAU * 3.5 * clamp01((t - from) / (to - from)) ** 1.9; // wird immer schneller
      const run = track([
        [0, { pose: 'ready' }],
        [0.35, { pose: 'lunge', thrust: 0.8 }],
        [0.8, { at: [0, 0, z], pose: 'grip', thrust: 0, ease: 'in' }],
        [1.2, { pose: 'swing' }],
        [2.76, { pose: 'smash', snap: 34 }],
        [3.05, { pose: 'aim' }],
        [3.95, { pose: 'crossed' }],
      ]);
      const hero = t => ({ ...run(t), yaw: t < from ? 0 : -turn(t), pitch: t > 1.2 && t < to ? -0.28 : 0 });
      const angle = TAU * 3.5;
      return {
        time: 5.2, kill: 3.52,
        slow: [[2.72, 2.9, 0.3], [3.44, 3.6, 0.3]],
        hero,
        foe(t) {
          if (t < from) return { at: [0, mix(y + 1.5, y, span(t, 0.2, 0.8)), z + g], yaw: 0, pitch: 0, roll: 0 };
          const a = t < to ? turn(t) : angle;
          const reach = g + span(t, 1.2, 2.4) * 0.5;
          const [sx, sz] = [Math.sin(a), Math.cos(a)];
          const lift = y + span(t, 1, 2.6) * (0.9 + h * 0.3);
          if (t < to) return { at: [sx * reach, lift, z + sz * reach], yaw: -a, pitch: 0, roll: span(t, 1, 2) * 0.35 };
          // losgelassen: nach dreieinhalb Drehungen fliegt er hinter die Figur und von dort im hohen Bogen davon
          const k = t - to;
          return { at: [0, lift + k * 15 - k * k * 6, z - reach - k * 24], yaw: -a - k * 6, pitch: k * 5, roll: 0.35 + k * 7 };
        },
        shots: [
          [0, { rel: 'hero', from: [-1.6, 1.3, 2.4], to: [-1.9, 1.2, 2.2], look: 'hero', fov: 44 }],
          [0.4, { from: [-5 - r, 1.0, z - 3], to: [-4 - r, 1.3, z - 1], look: 'both', fov: 58 }],
          [1.15, { from: [6 + r * 2, 5.5, z - 5 - r], to: [3 + r, 8 + r, z - 5 - r], look: 'hero', fov: 60, roll: 0.12 }],
          [1.95, { from: [4.5 + r * 2, 0.5, z + 4 + r], to: [5 + r * 2, 0.5, z + 2], look: 'hero', fov: 68, roll: -0.12 }],
          [2.8, { from: [2.2, 1.0, z + 4.6], to: [1.7, 1.5, z + 3.6], look: 'foe', fov: 58 }],
          [3.85, { from: [-2.4, 1.1, z - 3.6], to: [-1.6, 1.5, z - 3.1], look: 'hero', fov: 44 }],
        ],
        cues: [
          [0.35, s => s.dash()],
          [0.82, s => s.hit(0.5)],
          ...[1.3, 1.75, 2.08, 2.32, 2.5, 2.64].map(t => [t, s => s.whoosh()]),
          [2.76, s => { s.sound('launch'); s.dust(1); s.shake(0.7); }],
          [3.2, s => s.lasers()],
          [3.36, s => s.lasers()],
          [3.52, s => { s.lasers(); s.kill(); }],
        ],
        during(s, t) { if (t > 1.6 && t < to) s.streak(); },
      };
    },
  },

  rodeo: {
    name: 'Rodeo',
    script({ r, h }) {
      const z = 9;
      const base = Math.max(2.2, h + 1);
      const mount = 1.05;
      const leave = 3.1;
      const buck = t => {
        const on = span(t, mount, mount + 0.2) * (1 - span(t, leave - 0.2, leave));
        return { x: Math.sin((t - mount) * 3.1) * 2.6 * on, y: Math.abs(Math.sin((t - mount) * 6.4)) * 1.1 * on, roll: Math.sin((t - mount) * 8.3) * 0.3 * on, pitch: Math.cos((t - mount) * 6.1) * 0.24 * on };
      };
      const foe = t => {
        const b = buck(t);
        const drop = span(t, leave, leave + 0.8, 'in');
        return { at: [b.x, mix(base + b.y, h * 0.8, drop), z], yaw: 0.6 * b.x * 0.3 + (t > leave ? (t - leave) * 1.4 : 0), pitch: b.pitch, roll: b.roll + drop * 0.45 };
      };
      const walk = 4.05;
      const own = track([
        [0, { pose: 'ready' }],
        [0.3, { pose: 'crouch' }],
        [0.5, { pose: 'raise', fly: true, thrust: 1.2 }],
        [mount, { pose: 'ride', thrust: 0, snap: 34 }],
        [1.45, { pose: 'stompUp' }], [1.58, { pose: 'stomp', snap: 44 }],
        [1.86, { pose: 'stompUp' }], [2.0, { pose: 'stomp' }],
        [2.3, { pose: 'stompUp', snap: 18 }], [2.62, { pose: 'stomp', snap: 50 }],
        [leave, { pose: 'ball', snap: 28 }],
        [3.62, { pose: 'crouch', fly: false }],
        [walk - 0.12, { pose: 'proud' }],
        [walk, { gait: 1.7 }],
      ]);
      return {
        time: 6.1, kill: 4.75,
        slow: [[2.6, 2.74, 0.25], [4.75, 5.5, 0.45]],
        hero(t) {
          const f = foe(t);
          const top = f.at[1] + h * 0.72;
          const o = own(t);
          if (t < 0.5) return { ...o, at: [0, 0, 0], yaw: 0, pitch: 0, roll: 0 };
          if (t < mount) {
            const k = (t - 0.5) / (mount - 0.5);
            return { ...o, at: [0, mix(0, top, k) + Math.sin(k * PI) * 3.4, mix(0, z, k)], yaw: 0, pitch: Math.sin(k * PI) * 0.4, roll: 0 };
          }
          if (t < leave) return { ...o, at: [f.at[0], top - 0.25, f.at[2]], yaw: f.yaw, pitch: f.pitch * -0.6, roll: f.roll * -0.6 };
          const k = clamp01((t - leave) / 0.52);
          const land = z - r - 4.2;
          const steps = Math.max(0, t - walk) * 1.7;
          return { ...o, at: [0, mix(top - 0.25, 0, k) + Math.sin(k * PI) * 3.2, mix(z, land, k) - steps], yaw: PI * span(t, leave, leave + 0.45), pitch: TAU * k * (k < 1 ? 1 : 0), roll: 0 };
        },
        foe,
        shots: [
          [0, { rel: 'hero', from: [0.9, 0.5, 2.2], to: [0.7, 0.6, 2.5], look: 'hero', fov: 50 }],
          [0.48, { from: [-6 - r, 1.2, 4], to: [-5 - r, 2.2, 5.5], look: 'hero', fov: 60 }],
          [1.2, { rel: 'foe', from: [3.4 + r, 2.4, -3 - r], to: [2.6 + r, 3.0, -3.4 - r], look: 'hero', fov: 56, roll: 0.1 }],
          [2.2, { rel: 'foe', from: [-2.2, 1.2 + h, 3.6 + r], to: [-1.4, 1.6 + h, 3.0 + r], look: 'hero', fov: 50, roll: -0.08 }],
          [3.02, { from: [-7 - r, 1.0, z - 5], to: [-7.5 - r, 1.2, z - 6], look: 'hero', fov: 56 }],
          [3.85, { from: [0.9, 0.75, z - r - 9.6], to: [0.5, 0.95, z - r - 10.4], look: [0, 1.5, z - 1], fov: 40 }],
        ],
        cues: [
          [0.5, s => s.takeoff(0.5)],
          [mount, s => s.hit(0.5, [0, -1, 0])],
          [1.62, s => s.hit(0.7, [0, 1, 0])],
          [2.04, s => s.hit(0.8, [0, 1, 0])],
          [2.66, s => { s.hit(1.2, [0, 1, 0]); s.zap(); }],
          [3.62, s => s.dust(0.5)],
          [3.9, s => s.crash(0.4)],
          [4.75, s => { s.kill(1.4); s.shake(0.8); }],
        ],
        during(s, t) { if (t > 2.66 && t < 4.75) s.smoke(); },
      };
    },
  },

  kernschmelze: {
    name: 'Kernschmelze',
    script({ r, h }) {
      const y = Math.max(1.6, h + 0.2);
      const hold = r + 0.85;
      return {
        time: 5.0, kill: 3.5,
        slow: [[0.98, 1.1, 0.3], [2.2, 2.42, 0.35]],
        hero: track([
          [0, { pose: 'ready' }],
          [0.25, { pose: 'palm', snap: 30 }],
          [1.35, { pose: 'grip' }],
          [1.8, { pose: 'reactor', snap: 16 }],
          [2.4, { at: [0, 0, 0], pose: 'reactor' }],
          [3.5, { at: [0, 0, -1.5], ease: 'lin' }],
          [4.0, { pose: 'proud' }],
        ]),
        foe: track([
          [0, { at: [0, y + 3, 13 + r] }],
          [0.3, { at: [0, y + 3, 13 + r], roll: 0.2 }],
          [1.0, { at: [0, y, hold], roll: -0.15, ease: 'in' }],
          [2.3, { at: [0, y + 0.15, hold + 0.35], roll: 0.1 }],
          [3.5, { at: [0, y + 1.4, 15 + r], roll: 1.4, pitch: -0.7, ease: 'in' }],
        ]),
        shots: [
          [0, { from: [1.5, 1.5, -2.6], to: [1.2, 1.6, -2.2], look: 'foe', fov: 50 }],
          [0.72, { from: [-4.6 - r, 1.1, 1.5], to: [-4 - r, 1.3, 1.8], look: 'both', fov: 54 }],
          [1.35, { rel: 'hero', from: [-2.7, 1.3, 0.2], to: [-2.4, 1.4, 0.7], look: 'hero', fov: 48 }],
          [2.3, { from: [6.5 + r, 1.6, 3], to: [7.5 + r, 2.6, 5], look: [0, 1.8, 6], fov: 66, roll: 0.07 }],
          [3.05, { from: [1.3, 1.7, -4.8], to: [1.7, 2.1, -6], look: 'foe', fov: 54 }],
          [4.05, { rel: 'hero', from: [1.5, 1.2, 3.0], to: [1.2, 1.5, 2.6], look: 'hero', fov: 44 }],
        ],
        cues: [
          [0.25, s => s.sound('magnet')],
          ...[0.3, 0.45, 0.6, 0.75, 0.9].map(t => [t, s => s.tether()]),
          [1.0, s => s.hit(0.6)],
          [1.45, s => s.gather(0.8)],
          [1.85, s => s.gather(0.5)],
          [2.3, s => { s.sound('rocket'); s.sound('nova'); s.shake(0.8); s.flash(1); }],
          [3.5, s => { s.kill(1.5); s.beamOff(); }],
        ],
        during(s, t, dt) {
          if (t < 2.3 || t >= 3.5) return;
          s.beam(span(t, 2.3, 2.45));
          s.shake(0.35);
          if (Math.random() < dt * 30) s.spray();
        },
      };
    },
  },

  meteorfaust: {
    name: 'Meteorfaust',
    script({ r, h }) {
      const z = 8 + r;
      const y = Math.max(1.6, h + 0.3);
      const TOP = 46;
      return {
        time: 5.4, kill: 2.92,
        slow: [[1.62, 1.95, 0.6], [2.8, 2.9, 0.25], [2.92, 3.1, 0.3]],
        hero: track([
          [0, { pose: 'ready' }],
          [0.25, { pose: 'crouch', snap: 30 }],
          [0.55, { pose: 'fist', fly: true, thrust: 1.6, ease: 'lin' }],
          [1.35, { at: [0, TOP, 2], pose: 'ball', pitch: 0, ease: 'in' }],
          [1.9, { at: [0, TOP + 1.5, z - 1], pitch: PI * 0.96, pose: 'fist', thrust: 0.4 }],
          [2.1, { at: [0, TOP, z - 1], thrust: 2 }],
          [2.92, { at: [0, h + 1.6, z], ease: 'in' }],
          [2.98, { at: [0, 0, z], pitch: 0, pose: 'hero', fly: false, thrust: 0, fist: true, ease: 'lin' }],
          [4.4, { pose: 'proud', fist: false }],
        ]),
        foe: track([
          [0, { at: [0, y, z] }],
          [0.6, { at: [0, y, z] }],
          [1.5, { at: [0, y + 0.3, z], pitch: -0.55 }],
          [2.6, { at: [0, y + 0.1, z], pitch: -0.95 }],
          [2.92, { at: [0, h * 0.7, z], pitch: -0.2, ease: 'in' }],
        ]),
        shots: [
          [0, { rel: 'hero', from: [-1.5, 0.5, 2.6], to: [-1.3, 0.35, 2.4], look: 'hero', fov: 50 }],
          [0.55, { from: [-2, 0.5, -4.5], to: [-2, 0.4, -4], look: 'hero', fov: 64 }],
          [1.35, { rel: 'hero', from: [2.8, 1.6, 3.4], to: [2.2, 2.3, 3.0], look: 'hero', fov: 52, roll: 0.15 }],
          [2.05, { from: [2.6 + r, 0.6, z - 4.5 - r], to: [2.4 + r, 0.5, z - 4 - r], look: [0, 22, z], fov: 70 }],
          [2.5, { rel: 'hero', from: [1.2, 5.5, -1.4], to: [0.9, 4.5, -1.0], look: 'foe', fov: 74 }],
          [2.86, { from: [9 + r, 2.2, z - 6], to: [10 + r, 4.5, z - 8], look: [0, 1, z], fov: 56 }],
          [3.75, { from: [1.6, 0.7, z - 3.6], to: [1.1, 1.3, z - 3.2], look: 'hero', fov: 44 }],
        ],
        cues: [
          [0.55, s => { s.takeoff(); s.sound('sonic'); }],
          [1.95, s => { s.flare(); s.sound('rocket'); }],
          [2.3, s => s.boomRing()],
          [2.92, s => { s.kill(1.3); s.crater(24); s.heroMark(); }],
        ],
        during(s, t, dt) { if (t > 2.05 && t < 2.92) s.blaze(dt); },
      };
    },
  },

  gewitter: {
    name: 'Stilles Gewitter',
    script({ r, h }) {
      const z = 9 + r;
      const y = Math.max(1.6, h + 0.2);
      const R = r + 4.5;
      // Sieben Schnitte quer durch den Gegner, jeder zu einer neuen Ecke
      const corners = [PI, 0.35, 3.9, 1.35, 5.2, 2.5, 6.1, 3.45].map((a, i) => [Math.sin(a) * R, i % 2 ? 0.6 : 0, z + Math.cos(a) * R]);
      const start = 0.55;
      const beat = 0.21;
      const keys = [[0, { pose: 'ready' }], [0.3, { pose: 'kneel', snap: 22 }], [start, { at: corners[0], pose: 'lunge', fly: true, thrust: 1.6, ease: 'in', snap: 40 }]];
      corners.slice(1).forEach((at, i) => {
        const from = corners[i];
        const yaw = Math.atan2(-(at[0] - from[0]), at[2] - from[2]);
        const t = start + i * beat;
        keys.push([t + 0.01, { at: from, yaw, pose: i % 2 ? 'punchLeft' : 'punch', ease: 'lin' }], [t + 0.15, { at, ease: 'lin' }]);
      });
      const end = start + 7 * beat;
      const last = corners[7];
      const away = Math.atan2(-last[0], last[2] - z);
      keys.push([end + 0.08, { at: [last[0], 0, last[2]], yaw: away, pose: 'kneel', fly: false, thrust: 0, snap: 26 }], [end + 0.75, { pose: 'proud', snap: 12 }], [3.45, { pose: 'snap', snap: 24 }], [4.3, { pose: 'crossed', snap: 14 }]);
      return {
        time: 5.0, kill: 3.72,
        slow: [[start + beat * 3, start + beat * 3 + 0.12, 0.35], [3.66, 3.85, 0.35]],
        hero: track(keys),
        foe(t) {
          const shake = t > start && t < end ? Math.sin(t * 70) * 0.14 : t > 3.3 ? Math.sin(t * 90) * 0.05 : 0;
          return { at: [shake, y, z], yaw: span(t, start, end, 'lin') * 1.4, pitch: shake * 0.6, roll: Math.sin(t * 43) * (t > start && t < end ? 0.12 : 0.02) };
        },
        shots: [
          [0, { rel: 'hero', from: [1.4, 1.6, 2.6], to: [1.1, 1.1, 2.3], look: 'hero', fov: 44 }],
          [0.5, { from: [-3, 7 + r, z - R - 5], to: [3, 8 + r, z - R - 4], look: [0, y, z], fov: 62, roll: 0.06 }],
          [start + beat * 3.6, { from: [R + 4, 0.8, z + 1], to: [R + 3, 1, z - 2], look: [0, y, z], fov: 58, roll: -0.1 }],
          // er kniet mit dem Rücken zum Gegner, der steht unscharf dahinter
          [end + 0.06, { rel: 'hero', turn: away, from: [-1.7, 0.7, 3.0], to: [-1.3, 1.1, 3.3], look: 'hero', fov: 42 }],
          [3.6, { rel: 'hero', turn: away, from: [1.4, 1.2, 4.4], to: [1.5, 1.4, 5.0], look: 'both', fov: 52 }],
        ],
        cues: [
          ...Array.from({ length: 7 }, (_, i) => [start + i * beat + 0.08, s => { s.slash(corners[i], corners[i + 1], i); s.shake(0.3); }]),
          [end + 0.08, s => s.dust(0.6)],
          [3.6, s => s.sound('lock')],
          [3.66, s => { s.thunder(corners); s.sound('zap'); }],
          [3.72, s => { s.kill(1.3); s.sound('nova'); }],
        ],
        during(s, t) { if (t > start && t < end) s.ghost(); },
      };
    },
  },
};

// ---------- In der Luft ----------

const AIR = {
  sturzflug: {
    name: 'Freier Fall',
    script({ r, h }) {
      const z = 10 + r;
      const hold = r + 0.75;
      const own = track([
        [0, { pose: 'floatEnd', thrust: 0.4 }],
        [0.3, { pose: 'missile', pitch: 1.4, thrust: 1.5 }],
        [0.8, { at: [0, 0, z - hold], pose: 'grip', pitch: 0.2, ease: 'in' }],
        [1.05, { at: [0, 0.5, z - hold], pose: 'carry', pitch: 0 }],
        [1.95, { at: [0, 26, z], thrust: 2, ease: 'in' }],
        [2.45, { at: [0, 29, z + 1], pitch: PI, thrust: 0.3 }],
        [3.35, { at: [0, 1, z + 1], thrust: 2.2, ease: 'in' }],
        [3.5, { at: [0, -1, z - 1], pose: 'spread', pitch: PI * 1.3, ease: 'lin' }],
        [4.0, { at: [0, 5, z - 11], pitch: TAU, pose: 'proud', thrust: 0.9, ease: 'out' }],
        [4.6, { at: [0, 5.4, z - 11.5], pose: 'floatEnd', thrust: 0.5 }],
      ]);
      const spin = t => span(t, 2.45, 3.35, 'in') * TAU * 2;
      return {
        time: 5.3, kill: 3.98,
        slow: [[0.78, 0.9, 0.3], [2.1, 2.45, 0.5], [3.92, 4.1, 0.35]],
        hero: t => ({ ...own(t), yaw: t < 3.35 ? spin(t) : 0 }),
        foe(t) {
          if (t < 0.8) return { at: [0, 1.3, z], yaw: 0, pitch: 0, roll: 0 };
          const o = own(t);
          const grab = span(t, 0.8, 1.15);
          if (t < 3.35) { // über den Kopf gestemmt, im Sturz also voraus nach unten
            const over = 2.2 + h;
            const a = o.pitch;
            return { at: [0, mix(1.3, o.at[1] + 1.1 + Math.cos(a) * over, grab), mix(z, o.at[2] + Math.sin(a) * over, grab)], yaw: spin(t), pitch: a * grab, roll: 0 };
          }
          const k = t - 3.35;
          return { at: [0, 0.1 - over(h) - k * 38, z + 1], yaw: spin(3.35) + k * 9, pitch: PI, roll: k * 5 };
        },
        shots: [
          [0, { rel: 'hero', from: [1.5, 1.7, 2.6], to: [1.2, 1.6, 2.9], look: 'hero', fov: 46 }],
          [0.45, { from: [6 + r, 2, z - 6], to: [5 + r, 1.5, z - 4], look: 'both', fov: 58 }],
          [1.05, { from: [3.5 + r, -4, z - 7], to: [3.5 + r, -4, z - 7], look: 'hero', fov: 62 }],
          [1.95, { rel: 'hero', from: [5 + r, 3.5, -4.5], to: [6 + r, 1.5, -3.5], look: 'both', fov: 58, roll: 0.15 }],
          [2.5, { rel: 'hero', from: [1.5, 6.5, -2.6], to: [1.3, 5.6, -2.2], look: 'foe', fov: 80, roll: -0.15 }],
          [3.2, { from: [9 + r, 2, z - 12], to: [9 + r, 2.5, z - 14], look: 'foe', fov: 64 }],
          [4.3, { rel: 'hero', from: [-1.8, 0.9, 3.4], to: [-1.4, 1.3, 3.0], look: 'hero', fov: 46 }],
        ],
        cues: [
          [0.3, s => s.dash()],
          [0.8, s => s.hit(0.7)],
          [1.1, s => { s.sound('rocket'); s.shake(0.4); }],
          [2.6, s => s.sound('sonic')],
          [2.95, s => s.boomRing()],
          [3.35, s => s.hit(1, [0, -1, 0])],
          [3.98, s => { s.kill(1.8); s.ringOut(20); }],
        ],
      };
    },
  },

  bohrer: {
    name: 'Bohrer',
    script({ r }) {
      const z = 13 + r;
      return {
        time: 4.9, kill: 3.75,
        slow: [[1.78, 2.05, 0.16], [3.7, 3.95, 0.4]],
        hero: track([
          [0, { pose: 'ready', thrust: 0.4 }],
          [0.4, { at: [0, 1, -5], pose: 'ball', thrust: 0.6 }],
          [1.15, { at: [0, 1.2, -7], pitch: 0.5, roll: -1, pose: 'ball' }],
          [1.3, { at: [0, 0.6, -5.5], pitch: PI / 2, pose: 'drill', thrust: 2.4, ease: 'in' }],
          [1.85, { at: [0, 0.2, z], roll: TAU * 4, ease: 'in' }],
          [2.35, { at: [0, 0.4, z + 26], roll: TAU * 6, ease: 'out' }],
          [2.75, { at: [0, 1.4, z + 29], pitch: -0.35, roll: TAU * 6, pose: 'spread', thrust: 1.2 }],
          [3.2, { at: [0, 1.4, z + 29.5], pitch: 0, pose: 'crossed', thrust: 0.4 }],
        ]),
        foe(t) {
          const k = Math.max(0, t - 1.82);
          return { at: [0, 1.3 + Math.sin(t * 2) * 0.15, z + span(t, 1.82, 2.2, 'out') * 1.5], yaw: k ? 5 * (1 - Math.exp(-2 * k)) : 0, pitch: k ? Math.sin(t * 31) * 0.1 : 0, roll: k ? 0.3 + Math.sin(t * 24) * 0.12 : 0 };
        },
        shots: [
          [0, { rel: 'hero', from: [2.2, 1.0, 3.2], to: [2.6, 1.0, 3.2], look: 'hero', fov: 48 }],
          [0.85, { rel: 'hero', from: [-1.6, 1.4, -4.2], to: [-1.2, 1.5, -3.4], look: 'foe', fov: 60 }],
          [1.55, { from: [5 + r, 1.8, z + 3], to: [4 + r, 1.5, z + 5], look: [0, 1.3, z], fov: 62, roll: 0.14 }],
          [2.12, { from: [-4 - r, 3, z - 5], to: [-4 - r, 3.4, z - 6], look: 'hero', fov: 58 }],
          [2.75, { from: [2.1, 2.7, z + 36], to: [1.5, 3.0, z + 35.2], look: [0, 2.3, z + 10], fov: 42 }],
        ],
        cues: [
          [0.5, s => s.gather(0.7)],
          [1.3, s => { s.dash(); s.sound('rocket'); }],
          [1.55, s => s.boomRing()],
          [1.84, s => { s.hit(1.4, [0, 0, 1]); s.zap(); s.flash(0.6); }],
          [3.75, s => { s.kill(1.6); s.shake(0.6); }],
        ],
        during(s, t) {
          if (t > 1.3 && t < 2.35) { s.ghost(); s.spiral(t * 22); }
          if (t > 1.9 && t < 3.75) s.smoke();
        },
      };
    },
  },

  pingpong: {
    name: 'Querschläger',
    script({ r, h }) {
      const z = 9 + r;
      // Der Gegner fliegt von Ecke zu Ecke, die Figur ist jedes Mal schon da
      const stops = [[0, 1.3, z], [13, 4, z + 5], [-10, 8, z + 9], [6, 13, z - 3], [0, 17, z + 4]];
      const hits = [0.75, 1.3, 1.8, 2.25];
      const keys = [[0, { pose: 'ready', thrust: 0.5 }], [0.3, { pose: 'missile', pitch: 1.3, thrust: 1.8 }]];
      const side = r + 0.7;
      hits.forEach((t, i) => {
        const [a, b] = [stops[i], stops[i + 1]];
        const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
        const [ux, uz] = [(b[0] - a[0]) / d, (b[2] - a[2]) / d];
        const at = [a[0] - ux * side, a[1] - 1.5, a[2] - uz * side];
        const yaw = Math.atan2(-ux, uz);
        const near = keys.at(-1)[1].yaw ?? 0;
        const turned = near + Math.atan2(Math.sin(yaw - near), Math.cos(yaw - near));
        keys.push(
          [t - 0.1, { at, yaw: turned, pitch: 0.15, pose: 'windup', ease: i ? 'io' : 'in', snap: 40 }],
          [t, { at, yaw: turned, pose: ['punch', 'kick', 'punchLeft', 'uppercut'][i], snap: 48 }],
          [t + 0.12, { at: [at[0] + ux * 0.4, at[1], at[2] + uz * 0.4], yaw: turned }],
          [t + 0.14, { pose: 'missile', pitch: 1.2, thrust: 2, at: [at[0] + ux * 0.4, at[1], at[2] + uz * 0.4], yaw: turned }],
        );
      });
      const [fx, fy, fz] = stops[4];
      const near = keys.at(-1)[1].yaw;
      const home = Math.round(near / TAU) * TAU;
      keys.push(
        [2.72, { at: [fx, fy + h + 0.9, fz - 0.7], yaw: home, pitch: 0, pose: 'raise', thrust: 0.6, snap: 26 }],
        [2.98, { at: [fx, fy + h + 0.6, fz - 0.7], pitch: 0.5, pose: 'smash', snap: 50 }],
        [3.5, { pitch: 0, pose: 'proud', snap: 14, thrust: 0.5 }],
        [4.0, { pose: 'lounge', snap: 9, thrust: 0.35 }],
        [4.5, { pitch: -0.75 }],
      );
      return {
        time: 4.9, kill: 3.5,
        slow: [[0.74, 0.84, 0.3], [2.24, 2.34, 0.4], [2.72, 3.04, 0.35]],
        hero: track(keys),
        foe: track([
          [0, { at: stops[0] }], [hits[0], { at: stops[0] }],
          [hits[1], { at: stops[1], roll: 2.4, yaw: 1, ease: 'out' }],
          [hits[2], { at: stops[2], roll: -2, yaw: -2, ease: 'out' }],
          [hits[3], { at: stops[3], roll: 1.6, pitch: 2, yaw: 1, ease: 'out' }],
          [2.72, { at: stops[4], roll: 0.4, pitch: 0, yaw: 0, ease: 'out' }],
          [2.98, { at: stops[4] }],
          [3.5, { at: [fx, fy - 26, fz + 2], pitch: -4, roll: 2, ease: 'in' }],
        ]),
        shots: [
          [0, { rel: 'hero', from: [1.3, 1.6, 2.2], to: [1.0, 1.7, 2.4], look: 'hero', fov: 44 }],
          [0.4, { from: [-7 - r, 3, z - 8], to: [-8 - r, 4, z - 9], look: 'foe', fov: 62 }],
          [1.36, { from: [12 + r, 3, z - 7], to: [10 + r, 5, z - 9], look: 'foe', fov: 64, roll: 0.12 }],
          [1.95, { from: [-7, 6, z - 12], to: [-6, 9, z - 13], look: 'foe', fov: 58, roll: -0.1 }],
          [2.5, { from: [4.5 + r, fy + 1, fz - 5 - r], to: [4 + r, fy + 2.4, fz - 4.4 - r], look: 'both', fov: 54 }],
          [3.04, { rel: 'hero', from: [2.2, 5.2, -3.2], to: [2.0, 5.8, -3.6], look: 'foe', fov: 66 }],
          [3.95, { rel: 'hero', from: [-3.0, 0.9, 1.6], to: [-2.8, 1.3, 2.2], look: 'hero', fov: 50 }],
        ],
        cues: [
          [0.3, s => s.dash()],
          ...hits.map((t, i) => [t, s => { s.hit(0.8 + i * 0.1); s.shake(0.5); }]),
          ...hits.slice(1).map(t => [t - 0.22, s => s.whoosh()]),
          [2.98, s => { s.hit(1.4, [0, -1, 0]); s.sound('sonic'); }],
          [3.5, s => { s.kill(1.7); s.ringOut(18); }],
        ],
        during(s, t) { if (hits.some(h => t > h + 0.14 && t < h + 0.42)) s.ghost(); },
      };
    },
  },

  kaefig: {
    name: 'Blitzkäfig',
    script({ r }) {
      const z = 11 + r;
      const R = r + 5.5;
      const from = 0.6;
      const to = 2.6;
      const angle = t => PI + TAU * 3 * clamp01((t - from) / (to - from)) ** 1.25;
      const spot = t => {
        const a = angle(t);
        const tilt = Math.sin(a * 0.68) * R * 0.55;
        return [Math.sin(a) * R, 0.3 + tilt, z + Math.cos(a) * R];
      };
      const end = [0, 0.2, z - R - 2.5];
      const pose = track([
        [0, { pose: 'ready', thrust: 0.5 }], [0.3, { pose: 'fist', thrust: 1.8 }],
        [to, { pose: 'spread', thrust: 1 }], [3.02, { pose: 'clap', snap: 44, thrust: 0.7 }], [3.75, { pose: 'crossed', snap: 12, thrust: 0.5 }],
      ]);
      return {
        time: 4.9, kill: 3.45,
        slow: [[3.0, 3.16, 0.3], [3.42, 3.6, 0.35]],
        hero(t) {
          const o = pose(t);
          if (t < from) { const k = span(t, 0.15, from, 'in'); const p = spot(from); return { ...o, at: p.map(n => n * k), yaw: mix(0, -PI / 2, span(t, 0.35, from)), pitch: 1.3 * span(t, 0.15, 0.35), roll: 0 }; }
          const circle = -PI / 2 - (angle(t) - PI); // immer in Flugrichtung
          if (t < to) return { ...o, at: spot(t), yaw: circle - PI, pitch: 1.35, roll: 0.5 };
          const k = span(t, to, to + 0.35, 'out');
          const last = spot(to);
          const done = Math.round((circle - PI) / TAU) * TAU;
          return { ...o, at: last.map((n, i) => mix(n, end[i], k)), yaw: mix(circle - PI, done, k), pitch: 1.35 * (1 - k), roll: 0.5 * (1 - k) };
        },
        foe(t) {
          const rage = t > 1 && t < 3.45 ? 1 : 0;
          return { at: [Math.sin(t * 37) * 0.12 * rage, 1.6, z + Math.sin(t * 41) * 0.12 * rage], yaw: Math.sin(t * 5) * 0.8, pitch: Math.sin(t * 29) * 0.12 * rage, roll: Math.sin(t * 23) * 0.16 * rage };
        },
        shots: [
          [0, { rel: 'hero', from: [-1.7, 1.2, 2.3], to: [-1.4, 1.5, 2.5], look: 'hero', fov: 46 }],
          [0.55, { from: [-6, 9 + r, z - R - 8], to: [4, 11 + r, z - R - 7], look: [0, 1.5, z], fov: 60 }],
          [1.45, { from: [R + 5, 1, z - 5], to: [R + 6, 2.5, z + 2], look: [0, 1.6, z], fov: 62, roll: 0.14 }],
          [2.2, { from: [3, -1.5, z - R - 7], to: [2.2, 0.4, z - R - 6.4], look: 'both', fov: 60 }],
          [3.2, { from: [-8 - r, 4, z - 8], to: [-9 - r, 5, z - 10], look: [0, 1.6, z], fov: 58 }],
          [4.0, { rel: 'hero', from: [0.7, -1.1, 3.1], to: [0.5, -0.6, 2.9], look: 'hero', fov: 50 }],
        ],
        cues: [
          [0.3, s => s.dash()],
          ...Array.from({ length: 13 }, (_, i) => {
            const t = 0.85 + i * 0.13;
            return [t, s => { s.fence(spot(t - 0.25), spot(t)); if (i % 3 === 0) s.sound('zap'); }];
          }),
          [2.7, s => s.fences(spot, from, to)],
          [3.05, s => { s.fences(spot, from, to); s.implode(R); s.sound('warp'); }],
          [3.45, s => { s.kill(1.5); s.ringOut(16); s.sound('nova'); }],
        ],
        during(s, t) { if (t > from && t < to) s.ghost(); },
      };
    },
  },

  schallmauer: {
    name: 'Schallmauer',
    script({ r }) {
      const z = 11 + r;
      const FAR = -34;
      return {
        time: 5.2, kill: 3.2,
        slow: [[2.66, 2.98, 0.14], [3.18, 3.4, 0.4]],
        hero: track([
          [0, { pose: 'floatEnd', thrust: 0.5 }],
          [0.3, { yaw: PI, pose: 'missile', pitch: 0.4, thrust: 1.6 }],
          [1.1, { at: [0, 7, FAR], pitch: 1.35, ease: 'in' }],
          [1.6, { at: [0, 9, FAR - 5], yaw: TAU, pitch: 0, pose: 'ball', thrust: 0.4, ease: 'out' }],
          [1.95, { at: [0, 9, FAR - 5], pitch: 1.4, pose: 'coil' }],
          [2.05, { pose: 'missile', thrust: 2.6 }],
          [2.62, { at: [0, 1, z - 6], pitch: 1.55, ease: 'in' }],
          [2.68, { at: [0, 0.4, z - 4], pose: 'kick', pitch: 0.2, snap: 50, ease: 'lin' }],
          [2.78, { at: [0, 0.4, z - r - 1.1], pitch: -0.5, ease: 'lin' }],
          [2.95, { at: [0, 0.5, z - r - 0.6], pitch: -0.5 }],
          [3.3, { at: [0, 0.6, z + 3], pose: 'spread', pitch: -0.55, thrust: 1.5 }],
          [3.9, { at: [0, 0.8, z + 5], pose: 'proud', pitch: 0, thrust: 0.6, snap: 14 }],
          [4.25, { pose: 'cheer', snap: 16 }],
        ]),
        foe: track([
          [0, { at: [0, 1.5, z] }], [2.2, { at: [0, 1.5, z], yaw: 0.3 }], [2.8, { at: [0, 1.5, z], yaw: 0 }],
          [2.95, { at: [0, 1.6, z + 0.6], pitch: -0.3 }],
          [3.2, { at: [0, 4, z + 34], pitch: -7, roll: 3, ease: 'lin' }],
        ]),
        shots: [
          [0, { rel: 'hero', from: [1.6, 1.3, 2.5], to: [1.9, 1.3, 2.2], look: 'hero', fov: 46 }],
          [0.5, { rel: 'foe', from: [2.4, 1.6 + r * 0.4, 4 + r], to: [1.8, 1.4 + r * 0.4, 3.6 + r], look: 'hero', fov: 46 }],
          [1.45, { rel: 'hero', from: [1.8, 1.5, 3.2], to: [1.2, 1.5, 2.4], look: 'hero', fov: 50, roll: 0.1 }],
          [2.08, { rel: 'hero', from: [0.9, 1.9, -5.5], to: [0.7, 1.8, -6.5], look: 'foe', fov: 78 }],
          [2.64, { from: [4.6 + r, 0.9, z - r - 3.6], to: [4.0 + r, 1.1, z - r - 2.8], look: [0, 1.5, z - r], fov: 58, roll: -0.12 }],
          [3.02, { from: [2.5, 2.4, z - 9], to: [2.5, 3, z - 10], look: 'foe', fov: 58 }],
          [3.95, { rel: 'hero', from: [-2.4, 0.3, 3.6], to: [-1.7, 0.7, 3.3], look: 'hero', fov: 50 }],
        ],
        cues: [
          [0.3, s => s.dash()],
          [1.7, s => s.gather(0.35)],
          [2.05, s => { s.sound('rocket'); s.shake(0.4); }],
          [2.4, s => { s.sound('mach'); s.boomRing(); s.shake(0.8); }],
          [2.78, s => { s.hit(1.6, [0, 0, 1]); s.flash(0.8); }],
          [2.96, s => { s.boomRing(); s.sound('sonic'); }],
          [3.2, s => { s.kill(1.8); s.ringOut(18); }],
        ],
        during(s, t) { if (t > 2.05 && t < 2.7) s.ghost(); },
      };
    },
  },

  riesenrad: {
    name: 'Riesenrad',
    script({ r, h }) {
      const z = 9 + r;
      const hold = r + 0.85;
      const from = 0.95;
      const to = 2.75;
      const turn = t => TAU * 3 * clamp01((t - from) / (to - from)) ** 1.8;
      const at = z - hold;
      const own = track([
        [0, { pose: 'ready', thrust: 0.5 }],
        [0.3, { pose: 'missile', pitch: 1.3, thrust: 1.6 }],
        [0.8, { at: [0, 0, at], pitch: 0, pose: 'grip', ease: 'in' }],
        [1.3, { pose: 'swing', thrust: 1.4 }],
        [to, { pose: 'carry', thrust: 0.8, snap: 34 }],
        [3.05, { at: [0, -0.8, at], pose: 'aimUp', snap: 26 }],
        [4.0, { at: [0, -0.4, at], pose: 'floatEnd', snap: 14, thrust: 0.5 }],
        [4.35, { pose: 'salute', snap: 18 }],
      ]);
      return {
        time: 5.1, kill: 3.72,
        slow: [[2.72, 2.92, 0.35], [3.66, 3.88, 0.35]],
        // Rückwärtssaltos um die eigene Hüfte, der Gegner hängt an den Händen
        hero: t => { const o = own(t); return t > from && t < to ? { ...o, pitch: -turn(t) } : o; },
        foe(t) {
          const start = [0, 1.55, z];
          if (t < 0.8) return { at: start, yaw: 0, pitch: 0, roll: 0 };
          const a = t < from ? 0 : t < to ? turn(t) : TAU * 3;
          const reach = hold + span(t, 1.2, 2.2) * 0.4;
          // Hüfte auf 1,15 Metern, Hände auf Schulterhöhe davor
          const up = 0.45;
          if (t < to) return { at: [0, 1.15 + Math.cos(a) * up + Math.sin(a) * reach, at + Math.cos(a) * reach - Math.sin(a) * up], yaw: 0, pitch: -a, roll: 0 };
          const k = t - to;
          return { at: [0, 1.6 + k * 32 - k * k * 5, at + reach - k * (reach - 1)], yaw: k * 4, pitch: k * 7, roll: k * 2 };
        },
        shots: [
          [0, { rel: 'hero', from: [-1.5, 1.4, 2.4], to: [-1.8, 1.4, 2.2], look: 'hero', fov: 46 }],
          [0.4, { from: [6 + r, 1.8, z - 6], to: [5 + r, 1.6, z - 4], look: 'both', fov: 58 }],
          [1.15, { from: [9 + r * 2, 2, at - 1], to: [7.5 + r * 2, 1.2, at + 1], look: 'hero', fov: 60, roll: 0.1 }],
          [2.1, { from: [-3 - r, -3.4, at - 6 - r], to: [-2.4 - r, -3, at - 5 - r], look: 'hero', fov: 72, roll: -0.12 }],
          [2.82, { rel: 'hero', from: [1.4, -0.6, -3.2], to: [1.2, -0.9, -3.0], look: 'foe', fov: 62 }],
          [4.05, { rel: 'hero', from: [1.6, 1.1, 3.1], to: [1.3, 1.4, 2.8], look: 'hero', fov: 44 }],
        ],
        cues: [
          [0.3, s => s.dash()],
          [0.8, s => s.hit(0.6)],
          ...[1.5, 1.9, 2.2, 2.42, 2.6].map(t => [t, s => s.whoosh()]),
          [2.76, s => { s.sound('launch'); s.shake(0.7); }],
          [3.3, s => s.lasers()],
          [3.5, s => s.lasers()],
          [3.72, s => { s.lasers(); s.kill(1.7); s.ringOut(16); }],
        ],
        during(s, t) { if (t > 1.7 && t < to) s.streak(); },
      };
    },
  },
};

function over(h) { return 1.1 + h; }

export const FINISHERS = [
  ...Object.entries(GROUND).map(([id, f]) => ({ id, air: false, ...f })),
  ...Object.entries(AIR).map(([id, f]) => ({ id, air: true, ...f })),
];
