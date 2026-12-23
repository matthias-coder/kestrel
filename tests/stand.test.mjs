import test from 'node:test';
import assert from 'node:assert/strict';
import { readMap, wantedMap } from './stand.mjs';

test('Jede Spieldatei trägt ihre aktuelle Kennung (sonst: node tests/stand.mjs)', () => {
  assert.deepEqual(readMap(), wantedMap());
});
