import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, MAX_LEVEL, Progress, SKILLS, ULTS, cleanSlots, cleanUlt, placeSlot, xpForLevel } from '../beta/skills.js';

const at = (level, owned = []) => new Progress({ xp: xpForLevel(level), owned });

test('Levelkurve', () => {
  assert.deepEqual([1, 2, 3, 10, 30, 34].map(xpForLevel), [0, 100, 225, 1800, 13050, 16500]);
  assert.equal(new Progress({ xp: 99 }).level, 1);
  assert.equal(new Progress({ xp: 100 }).level, 2);
  const p = at(1);
  assert.equal(p.gain(230), 2);
  assert.deepEqual([p.level, p.into, p.need], [3, 5, 150]);
  p.gain(1e6);
  assert.deepEqual([p.level, p.xp], [MAX_LEVEL, 16500]);
  assert.equal(p.gain(10), 0);
});

test('Baum: 28 Knoten, 32 Punkte, Fähigkeiten vorhanden', () => {
  assert.equal(SKILLS.length, 28);
  assert.equal(SKILLS.filter(s => !s.free).reduce((sum, s) => sum + s.cost, 0), 32);
  for (const s of SKILLS) assert.ok(s.ability ? ABILITIES[s.ability] : s.ult ? ULTS[s.ult] : s.note, s.id);
});

test('Start: zwei Fähigkeiten gratis, kein Punkt', () => {
  const p = new Progress();
  assert.deepEqual([...p.abilities].sort(), ['dash', 'swarm']);
  assert.equal(p.points, 0);
  assert.equal(p.state('nova'), 'poor');
  assert.equal(p.buy('nova'), false);
});

test('Kaufen prüft Punkte, Voraussetzung und Verfügbarkeit', () => {
  const p = at(3);
  assert.equal(p.state('nova90'), 'locked');
  assert.equal(p.buy('nova90'), false);
  assert.equal(p.buy('nova'), true);
  assert.equal(p.buy('nova'), false);
  assert.equal(p.points, 1);
  assert.equal(p.buy('nova90'), true);
  assert.equal(p.points, 0);
  assert.equal(at(30).state('chain'), 'locked');
  assert.equal(at(30).buy('unibeam'), false); // braucht fünf Skills aus dem Ast
});

test('Zurücksetzen gibt alles außer den Gratis-Skills zurück', () => {
  const p = at(4, ['nova', 'slow']);
  assert.equal(p.points, 1);
  p.reset();
  assert.equal(p.points, 3);
  assert.deepEqual([...p.abilities].sort(), ['dash', 'swarm']);
});

test('Passive', () => {
  assert.deepEqual(new Progress().passives, { shotDamage: 1, drain: 1, recharge: 1, armor: 0, regrow: 1, rest: 1 });
  assert.deepEqual(at(9, ['swarm8', 'pulse', 'dash2', 'thrust', 'core', 'corefix', 'charge']).passives, { shotDamage: 2, drain: 0.7, recharge: 1.4, armor: 0, regrow: 1, rest: 1 });
  const { armor, regrow, rest } = at(20, ['swarm8', 'pulse', 'plate', 'dash2', 'thrust', 'recover', 'core', 'corefix', 'charge', 'hull', 'magnet', 'magnetfuel', 'mend']).passives;
  assert.deepEqual([armor, regrow, rest], [100, 2, 0.5]);
});

test('Speichern und Laden', () => {
  const p = at(4, ['nova', 'slow']);
  const q = Progress.parse(p.serialize(), 99);
  assert.deepEqual([q.xp, q.has('nova'), q.has('slow'), q.points], [p.xp, true, true, 1]);
});

test('Alte Einsätze zählen einmalig, höchstens bis Level 10', () => {
  assert.equal(Progress.parse(null, 2).xp, 300);
  assert.equal(Progress.parse(null, 500).level, 10);
  assert.equal(Progress.parse(null, NaN).xp, 0);
});

test('Kaputter Speicher', () => {
  for (const text of ['{', 'null', '[]', '7', '{"xp":-5}', '{"xp":"viel","owned":3}']) assert.equal(Progress.parse(text, 0).level, 1, text);
  const p = Progress.parse(JSON.stringify({ xp: xpForLevel(3), owned: ['nova90', 'quatsch', 'unibeam', 'slow', 'slow'] }), 0);
  assert.deepEqual([p.has('slow'), p.has('nova90'), p.has('unibeam'), p.points], [true, false, false, 1]);
  const poor = Progress.parse(JSON.stringify({ xp: 100, owned: ['nova', 'slow', 'core'] }), 0);
  assert.equal(poor.points, 0);
});

test('Tasten: Gesperrtes fliegt raus, Doppeltes auch', () => {
  const free = ['dash', 'swarm'];
  assert.deepEqual(cleanSlots(['dash', 'nova'], free), ['dash', null, null]);
  assert.deepEqual(cleanSlots(['dash', 'dash', 'swarm'], free), ['dash', null, 'swarm']);
  assert.deepEqual(cleanSlots(['nova', 'core'], free), ['dash', 'swarm', null]);
  assert.deepEqual(cleanSlots(undefined, free), ['dash', 'swarm', null]);
});

test('Belegen: Tasten tauschen, wenn die Fähigkeit schon liegt', () => {
  const slots = ['dash', 'swarm', null];
  assert.deepEqual(placeSlot(slots, 2, 'nova'), ['dash', 'swarm', 'nova']);
  assert.deepEqual(placeSlot(slots, 2, 'dash'), [null, 'swarm', 'dash']);
  assert.deepEqual(placeSlot(slots, 1, 'dash'), ['swarm', 'dash', null]);
  assert.deepEqual(slots, ['dash', 'swarm', null]);
});

test('Notreparatur ist kaufbar und öffnet den Schnelllader', () => {
  const p = at(6, ['core']);
  assert.equal(p.state('charge'), 'locked');
  assert.equal(p.buy('corefix'), true);
  assert.equal(p.state('charge'), 'open');
});

test('Alter Stand mit Schnelllader bekommt die Notreparatur davor', () => {
  const old = (level, owned) => { const p = Progress.parse(JSON.stringify({ xp: xpForLevel(level), owned }), 0); return [p.has('corefix'), p.has('charge'), p.points]; };
  assert.deepEqual(old(5, ['core', 'charge']), [true, true, 1]);
  assert.deepEqual(old(3, ['core', 'charge']), [true, false, 0]); // kein Punkt übrig: Tausch eins zu eins
  const p = at(9, ['core', 'corefix', 'charge']);
  assert.equal(Progress.parse(p.serialize(), 0).has('charge'), true);
});

test('Alle drei Ults sind zusammen kaufbar, ein Punkt bleibt', () => {
  const p = at(MAX_LEVEL);
  for (let i = 0; i < 3; i++) for (const { id } of SKILLS) p.buy(id);
  assert.equal(p.owned.size, 28);
  assert.deepEqual(p.ults, ['unibeam', 'timestop', 'shield']);
  assert.equal(p.points, 1);
  assert.deepEqual(Progress.parse(p.serialize(), 0).ults, p.ults);
});

test('Gewählte Ult', () => {
  assert.equal(cleanUlt('shield', ['timestop', 'shield']), 'shield');
  assert.equal(cleanUlt('unibeam', ['timestop', 'shield']), 'timestop');
  assert.equal(cleanUlt(undefined, []), null);
});

test('Ult bleibt nach dem Laden, auch wenn ein Integritäts-Skill zu den fünf zählt', () => {
  const p = at(20, ['swarm8', 'pulse', 'plate', 'nova', 'unibeam']);
  assert.equal(p.has('unibeam'), true);
  assert.equal(Progress.parse(p.serialize(), 0).has('unibeam'), true);
});
