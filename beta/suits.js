// suits.js – die Anzüge: Farben, Körperbau und Flugverhalten
// Reihenfolge nach Mark-Nummer, und jeder ist in jedem Wert besser als der davor (geprüft in tests/anzuege.test.mjs)
// tuning überschreibt einzelne Werte aus TUNING in player.js

export const SUITS = [
  {
    id: 'mark22',
    name: 'Mark 22',
    note: 'schwarzer Stahl mit Flammenlack, der Einstieg',
    armor: 0x33363d, trim: 0xa4abb4, glow: 0xf2f6ff,
    livery: { main: 0x9c0d16, fire: 0xf2b04a }, // zweite Lackfarbe und Flammen, siehe player.js
    bulk: 1.06,
    soles: true,
    tuning: {
      flySpeed: 36, boostSpeed: 82, climbSpeed: 21, accel: 2.7, launchSpeed: 26, boostDrain: 21.5, recharge: 17, sonicSpeed: 64, hyperSpeed: 200,
      shotCost: 4, shotCooldown: 0.16, shotSize: 1.2, shotReach: 0.5, shotDamage: 1, rollTime: 0.66, rollKick: 17,
    },
  },
  {
    id: 'mark43',
    name: 'Mark 43',
    note: 'goldene Arme und Schenkel, runder Reaktor, solide in allem',
    armor: 0x9c1018, trim: 0xc79d47, glow: 0xeaf6ff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 37.5, boostSpeed: 86, climbSpeed: 22.5, accel: 2.9, launchSpeed: 28, boostDrain: 20, recharge: 19, sonicSpeed: 67, hyperSpeed: 208,
      shotCost: 3.8, shotCooldown: 0.15, shotSize: 1.4, shotReach: 1, shotDamage: 1.15, rollTime: 0.62, rollKick: 18.5,
    },
  },
  {
    id: 'mark45',
    name: 'Mark 45',
    note: 'runde Schalen und goldene Rippenrahmen, breitere Pulse',
    armor: 0x7a1519, trim: 0xb99c5c, glow: 0xffffff,
    bulk: 1.04,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 38.5, boostSpeed: 89, climbSpeed: 23.5, accel: 3, launchSpeed: 29, boostDrain: 19, recharge: 20, sonicSpeed: 69, hyperSpeed: 213,
      shotCost: 3.6, shotCooldown: 0.145, shotSize: 1.6, shotReach: 1.5, shotDamage: 1.25, rollTime: 0.6, rollKick: 19.5,
    },
  },
  {
    id: 'mark46',
    name: 'Mark 46',
    note: 'Lichter am ganzen Körper, wendig und ausdauernd',
    armor: 0x7f0e18, trim: 0xc9b083, glow: 0xe9f4ff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 40, boostSpeed: 92, climbSpeed: 24.5, accel: 3.2, launchSpeed: 30, boostDrain: 18, recharge: 21.5, sonicSpeed: 71, hyperSpeed: 218,
      shotCost: 3.4, shotCooldown: 0.135, shotSize: 1.8, shotReach: 2.2, shotDamage: 1.4, rollTime: 0.57, rollKick: 20.5,
    },
  },
  {
    id: 'mark47',
    name: 'Mark 47',
    note: 'silberner Körper, rote Brust, der zweitstärkste',
    armor: 0xa3101d, trim: 0xcbb079, glow: 0xeefaff,
    bulk: 1,
    hover: 'glide', tuck: true, soles: true, stoop: 0.14,
    tuning: {
      flySpeed: 42, boostSpeed: 95, climbSpeed: 25.5, accel: 3.4, launchSpeed: 32, boostDrain: 16.5, recharge: 23, sonicSpeed: 73, hyperSpeed: 224,
      shotCost: 3.2, shotCooldown: 0.125, shotSize: 2.1, shotReach: 3, shotDamage: 1.6, rollTime: 0.54, rollKick: 21.5,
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
