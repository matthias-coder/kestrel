// suits.js – die Anzüge: Farben, Körperbau und Flugverhalten
// Reihenfolge nach Mark-Nummer. Jeder hat eigene Stärken und Schwächen, nur Mark 50 ist überall vorn (geprüft in tests/anzuege.test.mjs)
// bulk = Breite des Körpers, build = Breite einzelner Zonen [Schienbein, Oberschenkel, Hüfte, Brust, Arm, Unterarm], size = Größe, head = Helm versetzt [hoch, vor]
// tuning überschreibt einzelne Werte aus TUNING in player.js

export const SUITS = [
  {
    id: 'mark22',
    name: 'Mark 22',
    note: 'schwarzer Stahl mit Flammenlack, brachialer Schub mit kurzem Atem',
    armor: 0x33363d, trim: 0xa4abb4, glow: 0xf2f6ff,
    livery: { main: 0x9c0d16, fire: 0xf2b04a }, // zweite Lackfarbe und Flammen, siehe player.js
    bulk: 1.06,
    soles: true,
    tuning: {
      flySpeed: 38, boostSpeed: 97, climbSpeed: 24, accel: 3.2, launchSpeed: 32, boostDrain: 30, recharge: 17, sonicSpeed: 74, hyperSpeed: 222,
      shotCost: 6, shotCooldown: 0.2, shotSize: 1.6, shotReach: 1, shotDamage: 1.6, rollTime: 0.6, rollKick: 20,
    },
  },
  {
    id: 'mark38',
    name: 'Mark 38',
    note: 'Lastenheber mit enormer Kraft: riesig, langsam, jeder Treffer sitzt schwer',
    armor: 0x1259a8, trim: 0x68655f, glow: 0xf4faff,
    bulk: 1.4, build: [1.42, 1.36, 1.42, 1.5, 1.42, 1.62], size: 1.14, head: [-0.17, -0.16],
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 30, boostSpeed: 68, climbSpeed: 16, accel: 1.9, launchSpeed: 24, boostDrain: 20, recharge: 20, sonicSpeed: 62, hyperSpeed: 185,
      shotCost: 7, shotCooldown: 0.26, shotSize: 2.45, shotReach: 3.5, shotDamage: 1.95, rollTime: 0.85, rollKick: 14,
    },
  },
  {
    id: 'mark39',
    name: 'Mark 39',
    note: 'weißer Raumanzug mit Schuppenpanzer, steigt und startet stärker als fast alle, lange Ausdauer',
    armor: 0xc9d3de, trim: 0x94683a, glow: 0xf6fbff,
    bulk: 1.03, build: [1.08, 1.04, 1.02, 1.05, 1.1, 1.12],
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 37, boostSpeed: 89, climbSpeed: 26.6, accel: 2.7, launchSpeed: 33.8, boostDrain: 15, recharge: 23, sonicSpeed: 70, hyperSpeed: 226,
      shotCost: 4, shotCooldown: 0.16, shotSize: 1.3, shotReach: 1, shotDamage: 1.15, rollTime: 0.63, rollKick: 18,
    },
  },
  {
    id: 'mark40',
    name: 'Mark 40',
    note: 'Shotgun: für den Hyperschallflug gebaut, der Knall kommt früh und das Spitzentempo ist enorm',
    armor: 0x41597a, trim: 0x8b8880, glow: 0xeafcff,
    bulk: 1.04, build: [1.12, 1.06, 1.02, 1.06, 1.05, 1.16],
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 40, boostSpeed: 99, climbSpeed: 23, accel: 2.6, launchSpeed: 31, boostDrain: 17, recharge: 19, sonicSpeed: 55, hyperSpeed: 234,
      shotCost: 4.6, shotCooldown: 0.18, shotSize: 1.6, shotReach: 1.4, shotDamage: 1.4, rollTime: 0.66, rollKick: 18,
    },
  },
  {
    id: 'mark41',
    name: 'Mark 41',
    note: 'dünnes Kupfergerippe über offener Technik, leicht und sehr wendig, der letzte der Iron Legion',
    armor: 0x1b1d22, trim: 0x8a5f3c, glow: 0xf6faff,
    bulk: 0.95,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 41, boostSpeed: 90, climbSpeed: 26, accel: 3.55, launchSpeed: 30, boostDrain: 21, recharge: 18, sonicSpeed: 72, hyperSpeed: 214,
      shotCost: 3.2, shotCooldown: 0.12, shotSize: 0.9, shotReach: 0.4, shotDamage: 0.8, rollTime: 0.51, rollKick: 22.6,
    },
  },
  {
    id: 'mark42',
    name: 'Mark 42',
    note: 'goldener Körper mit roten Einsätzen, Reaktor im Goldring, startet blitzschnell',
    armor: 0x7d1319, trim: 0xc2ab7c, glow: 0xf4fbff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 37, boostSpeed: 86, climbSpeed: 24, accel: 3.3, launchSpeed: 33.5, boostDrain: 22, recharge: 19, sonicSpeed: 67, hyperSpeed: 208,
      shotCost: 3.6, shotCooldown: 0.14, shotSize: 1.3, shotReach: 0.8, shotDamage: 1.1, rollTime: 0.58, rollKick: 20,
    },
  },
  {
    id: 'mark43',
    name: 'Mark 43',
    note: 'goldene Arme und Schenkel, runder Reaktor, in allem ausgewogen',
    armor: 0x9c1018, trim: 0xc79d47, glow: 0xeaf6ff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 38.5, boostSpeed: 88, climbSpeed: 24, accel: 3, launchSpeed: 30, boostDrain: 19, recharge: 20, sonicSpeed: 68, hyperSpeed: 212,
      shotCost: 3.8, shotCooldown: 0.145, shotSize: 1.5, shotReach: 1.2, shotDamage: 1.25, rollTime: 0.6, rollKick: 19,
    },
  },
  {
    id: 'mark45',
    name: 'Mark 45',
    note: 'runde Schalen und goldene Rippenrahmen, die breitesten Pulse',
    armor: 0x7a1519, trim: 0xb99c5c, glow: 0xffffff,
    bulk: 1.04,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 38, boostSpeed: 87, climbSpeed: 23, accel: 2.9, launchSpeed: 29, boostDrain: 18, recharge: 20, sonicSpeed: 69, hyperSpeed: 210,
      shotCost: 4.4, shotCooldown: 0.17, shotSize: 2.4, shotReach: 4.2, shotDamage: 1.6, rollTime: 0.62, rollKick: 18.5,
    },
  },
  {
    id: 'mark46',
    name: 'Mark 46',
    note: 'Lichter am ganzen Körper, schnelle Pulse und viel Ausdauer',
    armor: 0x7f0e18, trim: 0xc9b083, glow: 0xe9f4ff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 40, boostSpeed: 90, climbSpeed: 24.5, accel: 3.3, launchSpeed: 30, boostDrain: 15.5, recharge: 25, sonicSpeed: 71, hyperSpeed: 216,
      shotCost: 3.05, shotCooldown: 0.115, shotSize: 1.4, shotReach: 1.2, shotDamage: 1.05, rollTime: 0.56, rollKick: 20.5,
    },
  },
  {
    id: 'mark47',
    name: 'Mark 47',
    note: 'silberner Körper, rote Brust, harte Treffer und gutes Tempo',
    armor: 0xa3101d, trim: 0xcbb079, glow: 0xeefaff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 41, boostSpeed: 94, climbSpeed: 25, accel: 3.2, launchSpeed: 31, boostDrain: 18, recharge: 21, sonicSpeed: 73, hyperSpeed: 222,
      shotCost: 4.2, shotCooldown: 0.15, shotSize: 2, shotReach: 2.5, shotDamage: 1.75, rollTime: 0.57, rollKick: 20.5,
    },
  },
  {
    id: 'mark50',
    name: 'Mark 50',
    note: 'Nano-Anzug und der stärkste von allen: wächst aus dem Elektromagneten, mit N überall an- und ablegbar',
    nano: true, // wächst aus dem Magnetkern statt aus Einzelteilen
    armor: 0x960b19, trim: 0xcda650, glow: 0xe6fcff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 44, boostSpeed: 100, climbSpeed: 27, accel: 3.6, launchSpeed: 34, boostDrain: 14.5, recharge: 26, sonicSpeed: 76, hyperSpeed: 235,
      shotCost: 3, shotCooldown: 0.11, shotSize: 2.5, shotReach: 4.5, shotDamage: 2, rollTime: 0.5, rollKick: 23,
    },
  },
];
