import test from 'node:test';
import assert from 'node:assert/strict';
import { Armor, DAMAGE, DRONES, droneKinds } from '../beta/combat.js';

test('15 Treffer hält man aus, der 16. bringt den Anzug auf 0', () => {
  const a = new Armor();
  for (let i = 0; i < 15; i++) a.hit();
  assert.equal(a.value, 6.25);
  a.hit();
  assert.equal(a.value, 0);
  a.tune({ armor: 100 });
  a.reset();
  for (let i = 0; i < 31; i++) a.hit();
  assert.equal(a.value > 0, true);
  a.hit();
  assert.equal(a.value, 0);
});

test('Skills: mehr Höchstwert, schnellere und frühere Erholung', () => {
  const a = new Armor();
  a.hit(40);
  a.tune({ armor: 100, regrow: 2, rest: 0.5 });
  assert.deepEqual([a.max, a.value], [200, 160]);
  a.hit(12);
  a.update(3);
  a.update(1);
  assert.equal(a.value, 164);
  a.heal(500);
  assert.equal(a.value, 200);
  assert.equal(a.weak, false);
  a.hit(131);
  assert.equal(a.weak, true); // unter 35 % vom Höchstwert
  a.heal(500);
  a.tune({}); // Punkte zurückgesetzt
  assert.deepEqual([a.max, a.value], [100, 100]);
  a.reset();
  assert.equal(a.value, 100);
});

test('Erholung nach 6 s ohne Treffer, 8 pro Sekunde, höchstens 100', () => {
  const a = new Armor();
  a.hit(12); a.hit(12); a.hit(12);
  a.update(5.9);
  assert.equal(a.value, 64);
  a.update(0.1);
  a.update(1);
  assert.equal(Math.round(a.value), 72);
  a.hit(12);
  a.update(1);
  assert.equal(Math.round(a.value), 60);
  a.update(5);
  a.update(60);
  assert.equal(a.value, 100);
});

test('Reparieren und Zurücksetzen', () => {
  const a = new Armor();
  a.hit(30);
  a.heal(40);
  assert.equal(a.value, 100);
  a.hit(100);
  a.reset();
  assert.equal(a.value, 100);
});

test('Zehn Drohnen, Art nach Level', () => {
  const count = level => { const kinds = droneKinds(level); return ['scout', 'hunter', 'breaker'].map(k => kinds.filter(x => x === k).length); };
  assert.deepEqual([1, 4, 5, 11, 12, 30].map(count), [[10, 0, 0], [10, 0, 0], [7, 3, 0], [7, 3, 0], [4, 4, 2], [4, 4, 2]]);
  assert.deepEqual(Object.values(DRONES).map(d => [d.hp, d.xp]), [[1, 10], [3, 25], [8, 60]]);
  assert.deepEqual(DAMAGE, { missile: 2, nova: 4, chain: 3, meteor: 5, buddy: 1, counter: 2, beam: 25, finisher: 60 });
});
