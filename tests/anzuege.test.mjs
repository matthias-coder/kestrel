import test from 'node:test';
import assert from 'node:assert/strict';
import { SUITS } from '../beta/suits.js';

const MORE = ['flySpeed', 'boostSpeed', 'climbSpeed', 'accel', 'launchSpeed', 'recharge', 'hyperSpeed', 'shotSize', 'shotReach', 'shotDamage', 'rollKick'];
const LESS = ['boostDrain', 'shotCost', 'shotCooldown', 'rollTime'];
const number = suit => Number(suit.id.replace('mark', ''));

test('Nur Marks, nach Nummer sortiert, Nano-Anzüge sind Mark 50 und Mark 85', () => {
  for (const suit of SUITS) assert.equal(suit.name, `Mark ${number(suit)}`);
  assert.deepEqual(SUITS.map(number), SUITS.map(number).sort((a, b) => a - b));
  assert.deepEqual(SUITS.filter(suit => suit.nano).map(suit => suit.id), ['mark50', 'mark85']);
});

test('Mark 85 ist in jedem Wert der stärkste, Mark 50 der zweitstärkste', () => {
  const [second, first] = SUITS.filter(suit => suit.nano);
  for (const best of [first, second]) for (const suit of SUITS.filter(suit => suit !== first && suit !== best)) {
    for (const key of MORE) assert.ok(best.tuning[key] > suit.tuning[key], `${suit.name}: ${key}`);
    for (const key of LESS) assert.ok(best.tuning[key] < suit.tuning[key], `${suit.name}: ${key}`);
  }
});

test('Jeder andere Anzug ist eigen: keiner ist einem zweiten in allem überlegen', () => {
  const others = SUITS.filter(suit => !suit.nano);
  for (const a of others) for (const b of others) {
    if (a === b) continue;
    assert.ok(MORE.some(key => a.tuning[key] < b.tuning[key]) || LESS.some(key => a.tuning[key] > b.tuning[key]), `${a.name} schlägt ${b.name} überall`);
  }
});
