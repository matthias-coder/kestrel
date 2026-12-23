# Skilltree Etappe 3: neue Fähigkeiten und Ults – Bauplan

**Goal:** Alle 24 Knoten sind kaufbar: sechs neue Skills und drei Ults, zwischen denen man im Skilltree wechselt.

**Spec:** `docs/superpowers/specs/2026-12-23-level-und-skilltree-design.md`

**Architecture:** Neue Fähigkeiten liegen in `beta/abilities.js`, ihre Effekte in `beta/gadgets.js`. Die Ults liegen in `beta/ults.js` (`Ults { charge, active, gain, use, pick, update, frozen, shielded }`). Die Zeit für Figur und Welt trennt `main.js` in `step()`.

## Entscheidungen

- Wunsch von Matthias: Alle Ults lassen sich freischalten und wechseln, keine sperrt eine andere. X zündet, gewechselt wird nur im Skilltree (T). Eine eigene Wechseltaste wollte er nicht. Die Ladung gilt gemeinsam und bleibt beim Wechsel erhalten; während eine Ult läuft, geht kein Wechsel.
- Belegung je Anzug in `mods.ult`, im Baum wählbar. Die erste gekaufte Ult liegt sofort auf X.
- Ladung: Treffer 1 statt 2 und Unibeam 25 statt 10 Schaden pro Sekunde, weil die Kämpfe seit Etappe 2 länger sind. Während eine Ult läuft, lädt nichts.
- Wirkung auf Freunde kommt in Etappe 4.

## Review Focus

1. Timestop: Rundenzeit läuft weiter, Einsatzuhr steht, Aufzug und Anlegen hängen nicht, eingefrorene Schüsse treffen nicht.
2. Phasensprung landet nie in Haus, Boden, Wasser oder außerhalb der Karte.
3. Meteorschlag über Wasser, auf Dächern und kurz über dem Boden endet sauber.
4. Punkte zurücksetzen, R, Anzugwechsel und Aussteigen bei laufender Ult oder Begleitdrohne.
5. Zurückgeworfener Schuss, dessen Schütze schon zerstört ist.

## Aufgaben

- [x] Regeln: Knoten freigeben, `cleanUlt`, Tests
- [x] Fähigkeiten und Konterrolle, Tests
- [x] Ults, Zeit, Tests
- [x] Anzeige, Baum, Startbild, Bilder, Prüfung
