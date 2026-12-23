import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER, TABS, cleanCharacter, defaultCharacter, randomCharacter } from '../beta/charakter.js';

test('Alles ist wählbar und der Standard gültig', () => {
  assert.deepEqual(Object.values(TABS).flat().sort(), Object.keys(CHARACTER).sort());
  assert.deepEqual(cleanCharacter(defaultCharacter()), defaultCharacter());
});

test('Fremde Werte fallen auf den Standard zurück', () => {
  for (const raw of [null, 7, 'x', [], { figur: 'riese', haut: '<b>', quatsch: 1 }]) assert.deepEqual(cleanCharacter(raw), defaultCharacter());
  assert.equal(cleanCharacter({ figur: 'frau', haut: NaN }).figur, 'frau');
});

test('Zufall bleibt gültig, höchstens zwei Accessoires', () => {
  for (let i = 0; i < 300; i++) {
    const c = randomCharacter();
    assert.deepEqual(cleanCharacter(c), c);
    assert.ok(['brille', 'kopf', 'hals', 'ruecken', 'hand'].filter(k => c[k] !== 'ohne').length <= 2);
  }
});
