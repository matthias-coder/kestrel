# Level und Skilltree, Etappe 1: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In der Beta sammelt man XP, steigt im Level auf, schaltet im Baum die vorhandenen Fähigkeiten, ihre Buffs und die Passiven frei und belegt drei Tasten.

**Architecture:** `beta/skills.js` enthält alle Regeln als reine Daten und Logik ohne Three.js und Browser. `beta/skilltree.js` zeichnet nur den Baum. `main.js` verbindet beides mit Spielfigur, Fähigkeiten, Einsätzen und Anzeige.

**Tech Stack:** JavaScript-Module ohne Build, Three.js 0.170.0 vom CDN, `node --test` (Node 22), vorinstalliertes Playwright

**Spec:** `docs/superpowers/specs/2026-12-23-level-und-skilltree-design.md`

## Global Constraints

- Spieländerungen nur unter `beta/`; `git diff main -- ':!beta' ':!docs' ':!tests'` bleibt leer.
- Keine neuen Abhängigkeiten, keine `package.json`, kein Build.
- Texte im Spiel auf Deutsch, Du-Form. Kommentare auf Deutsch, Stil wie im Bestand.
- Speicherplatz: `kestrel-beta-skills-v1`. Zugriffe auf `localStorage` immer in `try/catch`.
- Kein Einbau von Integrität, Gegnern, neuen Fähigkeiten, Ults oder Netzwerkänderungen (Etappen 2 bis 4).
- Skills späterer Etappen sind sichtbar mit „Kommt bald“ und nicht kaufbar.
- Zustände im Baum unterscheiden sich nicht nur durch Farbe. Bedienung mit Maus und Tastatur.
- Rundenzeit läuft in Echtzeit weiter, auch bei Zeitlupe.

## Review Focus

1. Alter Spielstand mit gesperrten Fähigkeiten (Basalt: Stoßwelle, Kernladung): Spiel startet, keine Taste zeigt etwas Gesperrtes. → Aufgabe 1 und 3
2. Kaputter oder manipulierter Speicherinhalt: Start bei Level 1 oder mit dem gültigen Rest statt Absturz. → Aufgabe 1
3. Punkte zurücksetzen, während Ringmagnet oder Zeitlupe läuft oder Sprungschub nachlädt: Wirkung endet, Belegung stimmt sofort. → Aufgabe 2
4. Buff von Support 2 fehlt noch („Kommt bald“): Support 7 darf dadurch nicht unerreichbar sein. → Aufgabe 1
5. T bei offenem Menü, beim Anlegen, im Aufzug oder als Strg+T: Baum öffnet sich nicht über etwas anderem. → Aufgabe 4

## Dateien

| Datei | Aufgabe |
|---|---|
| `beta/skills.js` (neu) | Fähigkeitsdaten, Baum, XP, Kaufregeln, Laden/Speichern, Tastenbelegung prüfen |
| `beta/icons.js` (neu) | Liniensymbole, bisher in `station.js` |
| `beta/skilltree.js` (neu) | Oberfläche des Baums |
| `tests/skills.test.mjs`, `tests/smoke.mjs` (neu) | Regeln; Spiel im Browser |
| `beta/abilities.js`, `mods.js`, `player.js`, `world.js`, `missions.js`, `station.js`, `hud.js`, `main.js`, `index.html` | Anbindung |

---

### Task 1: Regeln in `skills.js`

**Files:** Create `beta/skills.js`; Test `tests/skills.test.mjs`

**Interfaces – Produces:**
- `ABILITIES`: unverändert aus `abilities.js` hierher verschoben (`abilities.js` stellt in Aufgabe 2 um)
- `SKILLS: Array<{ id, branch, step, name, note, cost, needs: string|null, ability?: string, passive?: object, soon?: true, free?: true }>`; `branch` ist `'power' | 'agility' | 'support'`, `step` 1 bis 7 oder `'ult'`
- `BRANCHES = { power: 'Stärke', agility: 'Beweglichkeit', support: 'Support' }`, `MAX_LEVEL = 30`, `XP = { drone: 10, ring: 5, lap: 50, mission: [0, 150, 300, 500] }`
- `xpForLevel(level): number` (Gesamt-XP bis zu diesem Level)
- `class Progress`: `constructor({ xp, owned })`, Getter `level`, `into`, `need`, `points`, `abilities: string[]`, `passives: object`; `has(id)`, `state(id): 'owned'|'soon'|'locked'|'poor'|'open'`, `buy(id): boolean`, `reset()`, `gain(amount): number` (gewonnene Level), `serialize(): string`, `static parse(text: string|null, doneMissions: number): Progress`
- `cleanSlots(list, abilities: string[]): [id|null, id|null, id|null]`

IDs, in Reihenfolge der Stufen 1 bis 7 und Ult:
- `swarm, swarm8, nova, nova90, chain, meteor, pulse, unibeam`
- `dash, dash2, slow, slowfree, phase, counter, thrust, timestop`
- `core, corefix, magnet, magnetfuel, nanites, buddy, charge, shield`

`soon`: `chain, meteor, unibeam, phase, counter, timestop, corefix, nanites, buddy, shield`. `free`: `dash, swarm`. Namen und Beschreibungen nach der Spec.
Passive: `pulse {shotDamage: 2}`, `thrust {drain: 0.7}`, `charge {recharge: 1.4}`; `passives` liefert ohne Kauf `{ shotDamage: 1, drain: 1, recharge: 1 }`.

- [ ] **Step 1: Failing tests**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, MAX_LEVEL, Progress, SKILLS, cleanSlots, xpForLevel } from '../beta/skills.js';

const at = (level, owned = []) => new Progress({ xp: xpForLevel(level), owned });

test('Levelkurve', () => {
  assert.deepEqual([1, 2, 3, 10, 30].map(xpForLevel), [0, 100, 225, 1800, 13050]);
  assert.equal(new Progress({ xp: 99 }).level, 1);
  assert.equal(new Progress({ xp: 100 }).level, 2);
  const p = at(1);
  assert.equal(p.gain(230), 2);
  assert.deepEqual([p.level, p.into, p.need], [3, 5, 150]);
  p.gain(1e6);
  assert.deepEqual([p.level, p.xp], [MAX_LEVEL, 13050]);
  assert.equal(p.gain(10), 0);
});

test('Baum: 24 Knoten, 28 Punkte, Fähigkeiten vorhanden', () => {
  assert.equal(SKILLS.length, 24);
  assert.equal(SKILLS.filter(s => !s.free).reduce((sum, s) => sum + s.cost, 0), 28);
  for (const s of SKILLS) if (s.ability && !s.soon) assert.ok(ABILITIES[s.ability], s.id);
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
  assert.equal(at(30).state('chain'), 'soon');
  assert.equal(at(30).buy('unibeam'), false);
});

test('Ein Knoten, der noch kommt, versperrt nichts dahinter', () => {
  const p = at(5);
  assert.equal(p.state('charge'), 'locked');
  p.buy('core');
  assert.equal(p.state('charge'), 'open');
});

test('Zurücksetzen gibt alles außer den Gratis-Skills zurück', () => {
  const p = at(4, ['nova', 'slow']);
  assert.equal(p.points, 1);
  p.reset();
  assert.equal(p.points, 3);
  assert.deepEqual([...p.abilities].sort(), ['dash', 'swarm']);
});

test('Passive', () => {
  assert.deepEqual(new Progress().passives, { shotDamage: 1, drain: 1, recharge: 1 });
  assert.deepEqual(at(9, ['swarm8', 'pulse', 'dash2', 'thrust', 'core', 'charge']).passives, { shotDamage: 2, drain: 0.7, recharge: 1.4 });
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
```

- [ ] **Step 2:** `node --test tests/skills.test.mjs` → FAIL, Modul fehlt
- [ ] **Step 3: `beta/skills.js` umsetzen.** Festlegungen: Eine Voraussetzung mit `soon` wird durch deren eigene Voraussetzung ersetzt, bis eine baubare gefunden ist. Reihenfolge in `state`: owned, soon, locked, poor, open. Ults brauchen fünf eigene Skills im Ast statt `needs`. Beim Laden werden Skills in Baumreihenfolge nachgekauft; was nicht geht, fällt weg. Sind nach `cleanSlots` alle Tasten leer, gilt `['dash', 'swarm', null]`.
- [ ] **Step 4:** Test erneut → alle PASS
- [ ] **Step 5:** Commit „Beta: Regeln für Level und Skilltree“

### Task 2: Fähigkeiten, Buffs und Passive im Spiel

**Files:** Modify `beta/abilities.js`, `beta/mods.js`, `beta/player.js`, `beta/world.js`, `beta/main.js`; Create `tests/smoke.mjs`

**Interfaces**
- Consumes: Aufgabe 1
- Produces: `player.passives`; `World.hitTest(point, reach, velocity, power, damage = 1)`; `new AbilityDeck(scene, { …, progress })`; `deck.status(slot): { name, ready, active, charges } | null`; `deck.ownPace: boolean`; in `main.js` `progress`, `applyProgress()`, `gainXp(amount)`; `window.game.progress`, `window.game.gainXp`, `window.game.applyProgress`

- [ ] **Step 1: Browsertest anlegen.** `tests/smoke.mjs` startet einen statischen Server für das Repo auf freiem Port, öffnet `/beta/` mit Playwright und leitet die Three.js-Adresse auf die Datei aus `THREE_FILE` um, falls gesetzt. Klickt `#startButton`, sammelt `pageerror` und Konsolenfehler und beendet sich bei Fehlern mit Code 1. Hilfsfunktion `check(name, fn)`: `fn` läuft per `page.evaluate` und muss `true` liefern. Vor dem Laden wird `kestrel-beta-mods-v1` mit Basalt auf `['nova','core']` gefüllt. Der erste Satz Prüfungen, jeweils mit frischem `progress` (`reset()`, XP für Level 30):

| Prüfung | Erwartung |
|---|---|
| alter Stand | `player.mods[1].abilities` ist `['dash','swarm',null]` |
| Suchpulse | 5 Geschosse, nach Kauf von `swarm8` 8 |
| Stoßwelle | Drohne in 80 m überlebt, nach `nova90` nicht |
| Sprungschub | zweiter Einsatz direkt danach geht nur mit `dash2`, ein dritter nie |
| Zeitlupe | `ownPace` ist nur mit `slowfree` und aktiver Zeitlupe wahr |
| Ringmagnet-Buff | Ring erhöht Energie mit `magnetfuel` von 50 auf 75, sonst nicht |
| Passive | `boostDrain` × 0,7, `hyperDrain` × 0,7, `recharge` × 1,4, auch nach `setSuit` |
| Puls | `strike` eines Einsatzziels erhält 1, mit `pulse` 2 |
| Zurücksetzen bei aktivem Magnet | `active.magnet` 0, `ringReach` 1, Taste geleert |

- [ ] **Step 2:** Three.js holen und Test starten → FAIL, `game.progress` fehlt

```bash
D=$(mktemp -d) && (cd "$D" && npm pack three@0.170.0 && tar xzf three-0.170.0.tgz) && THREE_FILE="$D/package/build/three.module.js" node tests/smoke.mjs
```

- [ ] **Step 3: Umsetzen**
  - `abilities.js`: `ABILITIES` aus `skills.js` beziehen und weiter exportieren. Suchpulse-Vorrat 16, Fächer um die Mitte. Radius 60 oder 90 m. `use` auf leerer Taste meldet „Taste 3 ist leer“ (mit passender Nummer).
  - Ladungen: Pausen stapeln sich in `cooldowns[id]`. Benutzbar, solange der Wert höchstens `(max − 1) × cooldown` ist; `ready` zeigt den Weg zur nächsten Ladung, `charges` die Zahl der verfügbaren.
  - Neue Methode `deck.sync()`: beendet Wirkungen und löscht Pausen von Fähigkeiten, die nicht mehr frei sind.
  - `mods.js`: Standard für alle Anzüge `['dash', 'swarm', null]`; Gespeichertes mit 2 oder 3 Einträgen übernehmen, unbekannte IDs als `null`.
  - `player.js`: `passives` mit neutralen Werten im Konstruktor, in `setSuit` nach den Anzugwerten auf `tuning` anwenden. Mitspieler behalten neutrale Werte. Schaden an `hitTest` übergeben.
  - `main.js`: `progress` laden; `applyProgress()` bereinigt die Belegung aller Anzüge, setzt `player.passives`, ruft `setSuit` und `deck.sync()`. Bei `ownPace` bekommen Spielfigur und Kamera echte Zeit, der Rest die verlangsamte.
- [ ] **Step 4:** beide Testdateien → PASS
- [ ] **Step 5:** Commit „Beta: Buffs und Passive für vorhandene Fähigkeiten“

### Task 3: XP, dritte Taste und Anzeige

**Files:** Modify `beta/main.js`, `beta/missions.js`, `beta/station.js`, `beta/hud.js`, `beta/index.html`; Create `beta/icons.js`; Test `tests/smoke.mjs`

**Interfaces**
- Consumes: `progress`, `gainXp`, `deck.status`
- Produces: `Missions`-Option `onWin(offer)`; `Station`-Option `unlocked(): string[]`; `icon(id): HTMLElement` aus `icons.js`; Elemente `#ability2`, `#level`, `#xpBar`

- [ ] **Step 1: Prüfungen ergänzen**

| Prüfung | Erwartung |
|---|---|
| `gainXp(100)` ab 0 | Level 2, Hinweis „Level 2: 1 Skillpunkt“, `localStorage` enthält 100 XP |
| gewonnener Einsatz mit `level` 2 | +300 XP, bei Verlust +0 |
| Ring / Runde / Späher | +5 / +50 / +10 |
| `restart()` | XP und gekaufte Skills unverändert |
| Taste 3 | löst belegte Fähigkeit aus; leer: Hinweis, kein Fehler |
| Werkstatt | zeigt nur freie Fähigkeiten, drei Tasten; Belegen einer schon belegten Fähigkeit tauscht |
| Anzug-Terminal öffnen | keine Fehler bei leerer Taste |

- [ ] **Step 2:** Browsertest → neue Prüfungen FAIL
- [ ] **Step 3: Umsetzen**
  - Ein Rundenabschluss gibt 50 XP statt der 5 für den letzten Ring. Abschüsse kommen aus `hits`.
  - `gainXp` speichert sofort und meldet Aufstiege mit Hinweis und Klang `cheer`.
  - `#course` bekommt Zeile „Level“ und XP-Balken; `#abilities` eine dritte Zeile, bei zwei Ladungen mit „×2“; leere Tasten zeigen „leer“ gedimmt. Helmsicht: Level in der Statuszeile neben dem Anzugnamen.
  - Symbole nach `icons.js` verschieben und für alle 24 Knoten je ein eigenes Liniensymbol im 24er-Raster ergänzen.
  - Werkstatt-Hinweis: „Wähle zuerst die Taste, dann die Fähigkeit dafür. Mehr schaltest du im Skilltree frei (T).“
- [ ] **Step 4:** beide Testdateien → PASS
- [ ] **Step 5:** Commit „Beta: Erfahrung sammeln und dritte Fähigkeitstaste“

### Task 4: Der Baum

**Files:** Create `beta/skilltree.js`; Modify `beta/main.js`, `beta/index.html`; Test `tests/smoke.mjs`

**Interfaces**
- Consumes: `Progress`, `SKILLS`, `BRANCHES`, `icon`, `applyProgress`, `saveMods`
- Produces: `new SkillTree(root, { progress, slots(): (string|null)[], onBuy(id), onAssign(slot, id), onReset(), onClose() })` mit `open`, `show()`, `close()`, `move(dx, dy)`; Element `<section id="skilltree" role="dialog" aria-label="Skilltree" hidden>`

- [ ] **Step 1: Prüfungen ergänzen**

| Prüfung | Erwartung |
|---|---|
| T im Flug, dann T oder Esc | Baum offen, dann zu; HUD wieder sichtbar |
| allein bei offenem Baum | `world.time` steht still |
| T bei offener Karte, Werkstatt oder Einsatzzentrale, beim Anlegen, im Aufzug, Strg+T | Baum bleibt zu |
| 24 Knoten | jeder mit Name und Zustand im `aria-label` |
| Kauf per Klick und per Enter | Skill gehört dir, Punktzahl sinkt, gespeichert |
| „Kommt bald“ und zu wenig Punkte | Knopf deaktiviert, Grund als Text |
| Belegen auf Taste 3 | `player.suit.abilities[2]` gesetzt, nach Neuladen noch da |
| Zurücksetzen | erst nach zweitem Klick auf „Wirklich zurücksetzen?“ |

- [ ] **Step 2:** Browsertest → neue Prüfungen FAIL
- [ ] **Step 3: Umsetzen**
  - Aufbau wie die Skizze der Spec: drei Äste nebeneinander, rechts die Details, unten Level, XP, Punkte, Zurücksetzen. Verbindungslinien als SVG. Unter 900 px Breite stehen die Details unter dem Baum.
  - Zustände: gekauft gefüllt mit Haken, kaufbar mit hellem Rahmen, gesperrt mit Schloss, „Kommt bald“ gestrichelt. Kleine Ecken und Farben wie die Einsatzzentrale; Fokusrahmen sichtbar.
  - Pfeiltasten springen zum nächsten Knoten in dieser Richtung, Enter wählt den Knopf der Details.
  - Öffnen und Schließen nach dem Muster von `openBoard`, einschließlich Überschall-Stopp im Raum.
  - Startbild: „1 / 2 / 3 – Fähigkeiten“ und „T – Skilltree“. Tastenliste im Flug: „T Skilltree“, mit Zahl bei freien Punkten.
- [ ] **Step 4:** beide Testdateien → PASS
- [ ] **Step 5: Ansehen.** Bilder bei 1920×1080 und 1280×720: Baum mit gemischten Zuständen, Flug-Anzeige, Helmsicht. Nichts überlappt oder ist abgeschnitten; Fehler beheben.
- [ ] **Step 6: Abschluss.** Alle zehn Einsatzarten nacheinander über `missions.accept` starten und je 2 s laufen lassen → keine Fehler. `git diff main -- ':!beta' ':!docs' ':!tests'` → leer.
- [ ] **Step 7:** Commit „Beta: Skilltree mit Taste T“

## Bewusste Abweichungen von der Spec

- Support 2 und die Integrität kommen erst in Etappe 2. Bis dahin sind 12 Skills kaufbar; weitere Punkte sammeln sich an.
- Sind nach dem Umstieg alle Tasten eines Anzugs leer, bekommt er Sprungschub und Suchpulse statt dreier leerer Tasten.
