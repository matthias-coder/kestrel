import test from 'node:test';
import assert from 'node:assert/strict';
import { Armor, DAMAGE, DRONES, droneKinds } from '../beta/combat.js';

test('Treffer kosten 12, der neunte legt den Anzug lahm', () => {
  const a = new Armor();
  assert.equal(a.hit(), 'hit');
  assert.equal(a.value, 88);
  for (let i = 0; i < 7; i++) a.hit();
  assert.equal(a.value, 4);
  assert.equal(a.hit(), 'down');
  assert.deepEqual([a.value, a.down], [0, 4]);
});

test('Im Ausfall und 3 s danach unverwundbar, Wiederanlauf mit 50', () => {
  const a = new Armor();
  a.hit(100);
  assert.equal(a.hit(), null);
  a.heal(40);
  assert.equal(a.value, 0);
  assert.equal(a.update(3.9), false);
  assert.equal(a.update(0.2), true);
  assert.deepEqual([a.value, a.down > 0, a.safe], [50, false, true]);
  assert.equal(a.hit(), null);
  a.update(3.1);
  assert.equal(a.safe, false);
  assert.equal(a.hit(), 'hit');
});

test('Erholung nach 6 s ohne Treffer, 8 pro Sekunde, höchstens 100', () => {
  const a = new Armor();
  a.hit(); a.hit(); a.hit();
  a.update(5.9);
  assert.equal(a.value, 64);
  a.update(0.1);
  a.update(1);
  assert.equal(Math.round(a.value), 72);
  a.hit();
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
  assert.deepEqual([a.value, a.down, a.safe], [100, 0, false]);
});

test('Zehn Drohnen, Art nach Level', () => {
  const count = level => { const kinds = droneKinds(level); return ['scout', 'hunter', 'breaker'].map(k => kinds.filter(x => x === k).length); };
  assert.deepEqual([1, 4, 5, 11, 12, 30].map(count), [[10, 0, 0], [10, 0, 0], [7, 3, 0], [7, 3, 0], [4, 4, 2], [4, 4, 2]]);
  assert.deepEqual(Object.values(DRONES).map(d => [d.hp, d.xp]), [[1, 10], [3, 25], [8, 60]]);
  assert.deepEqual(DAMAGE, { missile: 2, nova: 4 });
});
