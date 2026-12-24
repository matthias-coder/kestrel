// suits.js – die Anzüge: Werksfarben, Körperbau und Flugverhalten
// (eigene Farben und Teile aus der Werkstatt liegen darüber, siehe mods.js)
// tuning überschreibt einzelne Werte aus TUNING in player.js

export const SUITS = [
  {
    id: 'kestrel',
    name: 'Kestrel',
    note: 'ausgewogen',
    armor: 0x0f5964, trim: 0xe6dfd0, glow: 0x4fb4ff,
    bulk: 1,
    tuning: {},
  },
  {
    id: 'basalt',
    name: 'Basalt',
    note: 'schwer, harter Start, dicke Pulse',
    armor: 0x3b404e, trim: 0x93a6b8, glow: 0x6fe6ff,
    bulk: 1.22,
    tuning: {
      flySpeed: 28, boostSpeed: 64, climbSpeed: 17, accel: 2.1, launchSpeed: 32, boostDrain: 15, sonicSpeed: 52,
      shotCost: 9, shotCooldown: 0.34, shotSize: 2.4, shotReach: 4, rollTime: 0.85,
    },
  },
  {
    id: 'mistral',
    name: 'Mistral',
    note: 'leicht, schnell, durstig',
    armor: 0xd5d8ea, trim: 0x54468f, glow: 0xff9be6,
    bulk: 0.88,
    tuning: {
      flySpeed: 41, boostSpeed: 94, climbSpeed: 25, accel: 3.4, boostDrain: 29, sonicSpeed: 76, hyperSpeed: 220,
      shotCost: 3, shotCooldown: 0.11, shotSize: 0.7, rollTime: 0.55, rollKick: 21,
    },
  },
  {
    id: 'polar',
    name: 'Polar',
    note: 'wächst aus dem Elektromagneten, mit N überall an- und ablegbar',
    nano: true, // wächst aus dem Magnetkern statt aus Einzelteilen
    armor: 0x1d2b5c, trim: 0xc3cbd6, glow: 0x6fe6ff,
    bulk: 0.94,
    tuning: {
      flySpeed: 37, boostSpeed: 85, climbSpeed: 22, accel: 3, boostDrain: 24, recharge: 24, sonicSpeed: 68, hyperSpeed: 205,
    },
  },
  {
    id: 'zenit',
    name: 'Zenit',
    note: 'glatte Schalen, kräftiger Schub aus Handgelenken und Sohlen',
    armor: 0x12774c, trim: 0xd9dfe0, glow: 0xb8f2ff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 36, boostSpeed: 90, climbSpeed: 24, accel: 2.8, launchSpeed: 28, boostDrain: 25, recharge: 18, sonicSpeed: 70, hyperSpeed: 210,
    },
  },
  {
    id: 'kurier',
    name: 'Kurier',
    note: 'Aktenkoffer, mit N überall draufsteigen und anziehen',
    kase: true, // faltet sich zum Koffer zusammen, siehe koffer.js
    armor: 0x7c4530, trim: 0x2a2d36, glow: 0xffdcb0,
    bulk: 0.94,
    tuning: {
      flySpeed: 38, boostSpeed: 84, climbSpeed: 24, accel: 3.3, boostDrain: 26, sonicSpeed: 67, shotCost: 3, shotCooldown: 0.13, shotSize: 0.85, rollTime: 0.6, rollKick: 19,
    },
  },
  {
    id: 'zunder',
    name: 'Zunder',
    note: 'schwarzer Stahl, Flammenlack, brachialer Schub mit kurzem Atem',
    armor: 0x33363d, trim: 0xa4abb4, glow: 0xf2f6ff,
    livery: { main: 0x9c0d16, fire: 0xf2b04a }, // zweite Lackfarbe und Flammen, siehe player.js
    bulk: 1.06,
    soles: true,
    tuning: {
      flySpeed: 38, boostSpeed: 97, climbSpeed: 24, accel: 3.2, launchSpeed: 31, boostDrain: 30, sonicSpeed: 74, hyperSpeed: 222,
      shotCost: 6, shotCooldown: 0.2, shotSize: 1.4, rollTime: 0.6, rollKick: 20,
    },
  },
  {
    id: 'mark50',
    name: 'Mark 50',
    note: 'der stärkste: schneller als alle anderen, mit der größten Schusskraft',
    armor: 0x960b19, trim: 0xcda650, glow: 0xe6fcff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 44, boostSpeed: 100, climbSpeed: 27, accel: 3.6, launchSpeed: 34, boostDrain: 14.5, recharge: 26, sonicSpeed: 76, hyperSpeed: 235,
      shotCost: 3, shotCooldown: 0.11, shotSize: 2.5, shotReach: 4.5, shotDamage: 2, rollTime: 0.5, rollKick: 23,
    },
  },
];
