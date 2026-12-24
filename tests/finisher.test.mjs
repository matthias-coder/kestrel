import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHERS, track } from '../beta/choreo.js';
import { ACTS, cycleLength, gait } from '../beta/bewegung.js';
import { FINISH_FULL, finishGain } from '../beta/skills.js';

const SIZES = [{ r: 0.45, h: 0.9 }, { r: 2.6, h: 1.05 }, { r: 2.8, h: 1.7 }, { r: 5, h: 3 }];
const OWN = ['hero', 'crouch', 'coil']; // Posen, die player.js schon hatte
const ids = air => FINISHERS.filter(f => f.air === air).map(f => f.id);

test('Leiste: Schaden lädt, ein Abschuss zählt extra', () => {
  assert.equal(finishGain(0, false), 0);
  assert.ok(finishGain(2, false) > finishGain(1, false));
  assert.ok(finishGain(1, true) > finishGain(1, false));
  assert.ok(finishGain(1, true) < FINISH_FULL / 4);
});

test('Sechs Finisher am Boden, sechs in der Luft, alle verschieden', () => {
  assert.equal(ids(false).length, 6);
  assert.equal(ids(true).length, 6);
  assert.equal(new Set(FINISHERS.map(f => f.id)).size, 12);
  assert.equal(new Set(FINISHERS.map(f => f.name)).size, 12);
});

for (const f of FINISHERS) test(`Drehbuch ${f.id}`, () => {
  for (const size of SIZES) {
    const s = f.script(size);
    assert.ok(s.time >= 4 && s.time <= 7, `Länge ${s.time}`);
    assert.ok(s.kill > 1 && s.kill < s.time - 0.5, `Treffer ${s.kill}`);
    assert.ok(s.shots.length >= 5 && s.shots[0][0] === 0, 'mindestens fünf Einstellungen');
    assert.ok(s.shots.every(([t], i) => t < s.time && (!i || t > s.shots[i - 1][0])), 'Einstellungen in Reihenfolge');
    assert.ok(s.cues.every(([t]) => t >= 0 && t < s.time), 'Einsätze liegen in der Szene');
    const poses = new Set();
    for (let t = 0; t <= s.time; t += 0.02) {
      const hero = s.hero(t);
      const foe = s.foe(t);
      for (const n of [...hero.at, hero.yaw, hero.pitch, hero.roll, ...foe.at, foe.yaw, foe.pitch, foe.roll]) assert.ok(Number.isFinite(n), `keine Zahl bei ${t.toFixed(2)}`);
      if (!f.air) assert.ok(hero.at[1] > -0.01, `unter der Straße bei ${t.toFixed(2)}`);
      poses.add(hero.pose);
    }
    for (const pose of poses) assert.ok(ACTS[pose] || OWN.includes(pose), `Pose ${pose} fehlt`);
    assert.ok(poses.size >= 4, 'mindestens vier Haltungen');
  }
});

test('track: Fehlendes bleibt, dazwischen wird übergeblendet', () => {
  const at = track([[0, { pose: 'a' }], [1, { at: [0, 2, 0], ease: 'lin' }], [2, { pose: 'b' }]]);
  assert.deepEqual(at(0.5).at, [0, 1, 0]);
  assert.deepEqual([at(1.5).pose, at(2).pose, at(9).at[1]], ['a', 'b', 2]);
});

test('Gang: Beine laufen gegengleich und ohne Sprung am Ende des Zyklus', () => {
  for (const pace of [0.3, 1]) {
    const [a, half, end] = [gait(0.2, pace), gait(0.7, pace), gait(1.2, pace)];
    for (const joint of ['hipX', 'knee']) {
      assert.ok(Math.abs(a[`${joint}0`] - half[`${joint}1`]) < 1e-6, joint);
      assert.ok(Math.abs(a[`${joint}0`] - end[`${joint}0`]) < 1e-6, joint);
    }
    assert.ok(cycleLength(pace) > 0);
  }
  assert.ok(cycleLength(1) > cycleLength(0.3));
});
