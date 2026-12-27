import test from 'node:test';
import assert from 'node:assert/strict';
import { Cooldowns, FORMS, OTHER, nearLine } from '../beta/sentrywerte.js';
import { SUITS } from '../beta/suits.js';
import { SKILLS } from '../beta/skills.js';

const { gold, void: dark } = FORMS;

test('Jede Form hat drei Fähigkeiten und eine Ultimate mit eigenen Kennungen', () => {
  const ids = [gold, dark].flatMap(form => { assert.equal(form.powers.length, 3); return [...form.powers, form.ult].map(p => p.id); });
  assert.equal(new Set(ids).size, 8);
  assert.equal(OTHER[OTHER.gold], 'gold');
  for (const id of ids) assert.ok(!SKILLS.some(skill => skill.id === id), `${id} hängt nicht am Skilltree`);
});

test('Void ist in allem stärker als Sentry', () => {
  for (const key of ['integrity', 'regen']) assert.ok(dark[key] > gold[key], key);
  assert.ok(dark.hit < gold.hit);
  assert.ok(dark.grip.damage / Math.max(dark.grip.time, dark.grip.wait) > gold.fist.damage / gold.fist.wait && dark.grip.reach > gold.fist.reach);
  for (const key of ['walkSpeed', 'flySpeed', 'boostSpeed', 'hyperSpeed', 'shotDamage']) assert.ok(dark.tuning[key] > gold.tuning[key], key);
  assert.ok(dark.ult.burst > gold.ult.damage && dark.ult.radius > gold.ult.radius && dark.ult.wait < gold.ult.wait);
  dark.powers.forEach((power, i) => assert.ok(power.wait < gold.powers[i].wait && power.damage > gold.powers[i].damage, power.name));
});

test('Schon Sentry übertrifft jeden Anzug', () => {
  for (const { tuning } of SUITS) for (const key of ['flySpeed', 'boostSpeed', 'shotDamage']) assert.ok(gold.tuning[key] > (tuning[key] ?? 0), key);
  assert.ok(!SUITS.some(suit => /sentry|void/i.test(suit.name)), 'steht nicht im Regal');
});

test('Abklingzeiten laufen getrennt und auch in der ruhenden Form weiter', () => {
  const clock = new Cooldowns();
  clock.start('ansturm', 4);
  clock.start('ranken', 2);
  clock.update(1);
  assert.equal(clock.seconds('ansturm'), 3);
  assert.equal(clock.seconds('ranken'), 1);
  assert.equal(clock.share('ansturm'), 0.25);
  clock.update(2);
  assert.ok(clock.free('ranken') && !clock.free('ansturm') && clock.free('speere'));
});

test('Treffer entlang einer Linie', () => {
  const from = { x: 0, y: 0, z: 0 };
  const to = { x: 10, y: 0, z: 0 };
  assert.ok(nearLine({ x: 5, y: 2, z: 0 }, from, to, 2));
  assert.ok(!nearLine({ x: 13, y: 0, z: 0 }, from, to, 2));
  assert.ok(nearLine({ x: 1, y: 0, z: 0 }, from, from, 1));
});
