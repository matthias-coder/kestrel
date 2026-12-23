# Skilltree Etappe 2: Integrität und Drohnen – Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Anzug kann beschädigt werden und ausfallen, Drohnen wehren sich ab Level 5.

**Architecture:** Regeln ohne Three.js liegen in `beta/combat.js` und sind mit `node --test` prüfbar. Das Verhalten der Drohnen liegt in `beta/squad.js` und steuert die vorhandenen `world.drones`. Schüsse nutzen den Vorrat in `missions.js`, für Drohnen und Einsätze gelten also dieselben Trefferregeln.

**Tech Stack:** JavaScript-Module ohne Build, Three.js 0.170.0, `node --test`, Playwright

**Spec:** `docs/superpowers/specs/2026-12-23-level-und-skilltree-design.md`

## Global Constraints

- Nur `beta/`, `docs/` und `tests/` ändern; das normale Spiel bleibt gleich.
- Schuss kostet 12 Integrität, nach 6 s ohne Treffer kommen 8 pro Sekunde zurück, bei 0 fällt der Anzug 4 s aus und startet mit 50.
- Unverwundbar: Halle, Turm, Aufzug, Startstrecke, An- und Ablegen, ohne Anzug, beim Ausfall und 3 s danach.
- Zehn Drohnen. Späher (1 Leben, 10 XP), Jäger ab Level 5 (3, 25 XP, ab 90 m, alle 2,5 s), Brecher ab Level 12 (8, 60 XP, Dreierfächer alle 4 s). Ab 5 drei Jäger, ab 12 vier Jäger und zwei Brecher.
- Höchstens drei greifen an, Umkehr über 160 m.
- Schaden: Puls 1 (mit Schwere Pulse 2), Suchpuls 2, Stoßwelle 4, auch gegen Einsatzgegner.

## Review Focus

1. Ausfall im Überschall, über Wasser, in der Rolle: Der Anzug sinkt und startet wieder, nichts hängt fest.
2. Menü im Raum offen: Drohnen greifen nicht an und kehren um.
3. Häuser zwischen Drohne und Spieler: kein Schuss durch die Wand, keine Drohne im Haus.
4. Neustart mit R oder Aussteigen mitten im Ausfall: Integrität ist danach sinnvoll, kein dauerhafter Ausfall.
5. Alter Spielstand mit Schnelllader ohne Notreparatur: Punkte gehen nicht verloren.

---

### Task 1: Regeln in `combat.js`, Notreparatur kaufbar

**Files:** Create `beta/combat.js`, `tests/combat.test.mjs`; Modify `beta/skills.js`, `tests/skills.test.mjs`

**Produces:**
- `class Armor { value, down, guard; get safe(); hit(amount = 12): null | 'hit' | 'down'; update(dt): boolean (true beim Wiederanlauf); heal(amount); reset() }`
- `DRONES: { scout, hunter, breaker }` mit `hp, xp, color, radius, sight, speed, gap, reload, fan`; `droneKinds(level): string[10]`; `DAMAGE = { missile: 2, nova: 4 }`
- `XP.drone` entfällt, die XP stehen in `DRONES`

- [ ] Tests: neun Treffer führen zum Ausfall, währenddessen und 3 s danach kein Schaden, Wiederanlauf mit 50, Erholung erst nach 6 s, `heal` wirkt nicht im Ausfall; Mengen für Level 1, 4, 5, 11, 12; `corefix` kaufbar; alter Stand (ohne `v`) mit `charge` bekommt `corefix` vorgeschaltet
- [ ] Tests laufen lassen, sie scheitern; umsetzen; Tests grün; Commit

### Task 2: Schaden im Spiel und Ausfall

**Files:** Modify `beta/player.js`, `beta/world.js`, `beta/abilities.js`, `beta/missions.js`, `beta/main.js`, `tests/smoke.mjs`

**Produces:**
- `player.armor: Armor`
- `world.hurt(target, damage): boolean` (true, wenn eine Drohne zerstört ist), `world.fallen: string[]` mit den Arten der vom Spieler zerstörten Drohnen
- `Missions` bekommt `safe: () => boolean`; `missions.bolt(from, speed, side, lead = 0)`

- [ ] Tests: Schuss kostet 12 Integrität und keine Energie; Ausfall sperrt Schub, Schuss, Fähigkeiten, Rolle und Überschall, der Anzug sinkt und läuft danach wieder; unverwundbar ohne Anzug; Kernladung mit `corefix` heilt 40; Brecher überlebt eine Stoßwelle, zwei nicht; XP je Art; R setzt zurück
- [ ] Scheitern sehen, umsetzen, grün, Commit
- Einsatzgegner nachstellen: Verbrecher 4 → 6 Leben, Riesendrohne 60 → 80

### Task 3: Drohnen, die sich wehren

**Files:** Create `beta/squad.js`; Modify `beta/world.js` (`moveDrones` zieht um), `beta/main.js`, `beta/map.js`, `tests/smoke.mjs`

**Produces:** `class Squad { constructor(world, { player, bolt }); setLevel(level); update(dt, { peace, hold }) }`, `drone.kind`, `drone.hp`, `drone.mode: 'patrol' | 'attack' | 'return'`

`peace` = niemand greift an (Halle, Menü im Raum, ohne Anzug), `hold` = Angreifer bleiben dran, schießen aber nicht (Ausfall und Schonzeit).

- [ ] Tests: Level 4 friedlich; Jäger greift unter 90 m an und schießt; höchstens drei; Umkehr über 160 m; `peace` schickt heim; Wand verhindert Schuss; Drohne nie im Haus; Lebensbalken nur bei angeschlagenen
- [ ] Scheitern sehen, umsetzen, grün, Commit

### Task 4: Anzeige

**Files:** Modify `beta/suithud.js`, `beta/hud.js`, `beta/index.html`, `beta/main.js`, `tests/smoke.mjs`

- [ ] Integrität als Zeile mit Balken im Feld F.A.L.K.E. und als Leiste im Helm, Warnung unter 35, Hinweis beim Ausfall, roter Rand bei Treffern, Karte zeigt Arten in ihrer Farbe
- [ ] Bilder ansehen (Flug, Helm, Drohnenarten), Commit, Schlussprüfung

## Bewusste Abweichungen von der Spec

- Auf dem Landedeck greifen Stadtdrohnen nicht an, die Riesendrohne schon.
- Sprungschub-Reste und laufende Wirkungen (Zeitlupe, Magnet) laufen beim Ausfall weiter, nur Auslösen ist gesperrt.
