import test from 'node:test';
import assert from 'node:assert/strict';
import { SUITS } from '../beta/suits.js';

const MORE = ['flySpeed', 'boostSpeed', 'climbSpeed', 'accel', 'launchSpeed', 'recharge', 'hyperSpeed', 'shotSize', 'shotReach', 'shotDamage', 'rollKick'];
const LESS = ['boostDrain', 'shotCost', 'shotCooldown', 'rollTime'];
const number = suit => Number(suit.id.replace('mark', ''));

test('Nur Marks, nach Nummer sortiert, der Nano-Anzug ist Mark 50', () => {
  for (const suit of SUITS) assert.equal(suit.name, `Mark ${number(suit)}`);
  assert.deepEqual(SUITS.map(number), SUITS.map(number).sort((a, b) => a - b));
  assert.deepEqual(SUITS.filter(suit => suit.nano).map(suit => suit.id), ['mark50']);
});

test('Höhere Nummer heißt in jedem Wert besser', () => {
  SUITS.slice(1).forEach((suit, i) => {
    const below = SUITS[i];
    for (const key of MORE) assert.ok(suit.tuning[key] > below.tuning[key], `${suit.name}: ${key}`);
    for (const key of LESS) assert.ok(suit.tuning[key] < below.tuning[key], `${suit.name}: ${key}`);
  });
});
