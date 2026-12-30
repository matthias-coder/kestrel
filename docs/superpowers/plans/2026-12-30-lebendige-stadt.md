# Lebendige Stadt – Umsetzungsplan

> **Für die Umsetzung:** superpowers:executing-plans, Aufgabe für Aufgabe. Schritte mit `- [ ]` abhaken.

**Ziel:** Menschen, die auf die Figur reagieren, dazu Ampeln, Tauben, Boote, Dampf und Stadtgeräusch.

**Aufbau:** `leben.js` ist der einzige Anschluss an `main.js` und verteilt Zeit, Figur und Ereignisse an `menge.js`, `tauben.js`, `boote.js` und den Dampf. Menschen laufen auf einem Wegenetz (`wege.js`) aus Ringen um die Blöcke und Übergängen an den Ecken. Alle Menschen sind eine Geometrie mit Gliedmaßen, gebeugt im Vertex-Shader.

**Technik:** ES-Module, Three.js 0.170, kein Build, keine neue Bibliothek.

**Entwurf:** `docs/superpowers/specs/2026-12-30-lebendige-stadt-design.md`

## Für alle Aufgaben

- Nur `beta/` und `tests/`; Namen und Kommentare deutsch. Vor jedem Commit `node tests/stand.mjs`.
- Anzahl 110 / 80 / 40 (hoch / mittel / einfach), Umkreis 90 m, höchstens 25 Einzelreaktionen, höchstens 12 Zeichenaufrufe je Durchgang für Menschen.
- Niemand wird verletzt, niemand ist fest oder ein Ziel. Bei `dt = 0` bewegt sich nichts.
- Höchstens 10 % mehr Zeit je Bild in derselben Straßenszene.
- `world.random` wird nicht zusätzlich benutzt, sonst verändert sich die Stadt.

## Darauf besonders achten

1. Sprung (`tp`, Ausstieg aus der Halle): Die Umgebung ist sofort belebt, nicht erst nach Sekunden. → Aufgabe 2
2. Schneller Flug: Niemand erscheint sichtbar unter 60 m. → Aufgabe 2
3. Figur steht auf der Fahrbahn: Zuschauer bleiben am Bordstein statt vor Autos zu laufen. → Aufgabe 3
4. Landung mitten in einer Schießerei: Flucht gewinnt. → Aufgabe 3
5. Weggeschleuderter Wagen bleibt an der Ampel liegen: Der Verkehr läuft wie bisher weiter, wenn er geräumt ist. → Aufgabe 1

### Aufgabe 1: Ampeln

**Dateien:** `beta/ampeln.js` neu, `beta/traffic.js`, `beta/city.js`, `tests/smoke.mjs`

**Liefert:** `class Ampeln(world, group, blocks, ground)` mit `list: [{ x, row, z }]`, `update(dt)`, `phase(signal) → { farbe: 'gruen'|'gelb'|'rot', rest }`, `at(x, row)`; `city.ampeln`. `traffic.ampeln` gesetzt. Ablauf: 22 s grün, 3 s gelb, 18 s rot, grüne Welle mit 11 m/s. Halt vor `x ∓ 8`.

- [ ] Prüfungen: Autos halten bei Rot vor der Linie; nach 3 Minuten hat jede Spur wieder Tempo; Mast steht in `world.towers`, kein Mast auf einer Fahrbahn
- [ ] Bauen, Prüfungen grün, Commit

### Aufgabe 2: Wegenetz und Alltag

**Dateien:** `beta/wege.js`, `beta/menge.js`, `beta/leben.js` neu, `beta/main.js`, `beta/world.js`, `beta/city.js`

**Liefert:**
- `class Wege(world, city)`: `ringe(x, z, weite)`, `ort(ring, s, d, out)`, `spanne(ring, s) → [lo, hi] | null`, `uebergang(ring, ecke) → [{ ring, ecke, avenue, signal }]`, `frei(x, z)`, `fahrbahn(x, z)`, `boden(x, z)`, `parkpunkt(mitte, weite, out)`
- `class Menge(world, wege, group)`: `leute`, `setup(stufe)`, `update(dt, held, kamera)`
- `class Leben({ world, camera, effects, sound })`: `setup(stufe)`, `update(dt, held)`, `gefahr(ort, weite)`, `gelandet(ort, staerke)`, `freude(ort, weite)`; `held = { position, velocity, speed, flying, form, nacht, aktiv }`

- [ ] Prüfungen: Anzahl je Stufe; nach Sprung sofort voll; 60 s laufen lassen, niemand in Wänden, Fahrbahn nur bei Rot; Flug mit 60 m/s, kein Neuer sichtbar unter 60 m; `dt = 0` ändert nichts; Menschen in höchstens 12 Aufrufen
- [ ] Bauen, Prüfungen grün, Bilder ansehen, Commit

### Aufgabe 3: Reaktionen

**Dateien:** `beta/menge.js`, `beta/leben.js`, `beta/main.js`

Auslöser und Folgen genau nach der Tabelle im Entwurf. Rang: Gefahr > ducken/stolpern > Jubel > winken/Handy/zeigen > schauen.

- [ ] Prüfungen: je Tabellenzeile Auslöser → Reaktion → Ende; Gefahr verdrängt Winken; höchstens 25; Zuschauer ≥ 3,5 m und nicht auf der Avenue; `world.targets` und `hitTest` kennen keine Menschen
- [ ] Bauen, Prüfungen grün, Commit

### Aufgabe 4: Tauben, Boote, Dampf

**Dateien:** `beta/tauben.js`, `beta/boote.js` neu, `beta/leben.js`, `beta/world.js` (`cars` liefert auch Boote, `solid` hält Pulse auf)

**Liefert:** `Tauben.update(dt, held)`, `Tauben.scheuch(ort, weite)`; `Boote.update(dt, held, standing)`, `Boote.boxes`; `Leben` zeichnet Dampf aus `city.covers`.

- [ ] Prüfungen: Schwarm fliegt bei Annäherung auf und landet; jede Bootsstrecke liegt frei im Wasser; Figur landet auf der Fähre und fährt mit
- [ ] Bauen, Prüfungen grün, Bilder ansehen, Commit

### Aufgabe 5: Ton

**Dateien:** `beta/audio.js`, `beta/leben.js`

**Liefert:** `sound.stadt(laut, stimmen)`, `play('sirene')`. Laut = 1 am Boden bis 0 ab 200 m, 0 in Halle, Malibu und bei angehaltener Zeit.

- [ ] Prüfung: Pegel am Boden > 0, in 210 m, Halle und Malibu 0
- [ ] Bauen, Prüfungen grün, Commit

### Aufgabe 6: Messen und Feinschliff

- [ ] Gleiche Straßenszene vorher/nachher auf allen Stufen, sonst Anzahl senken
- [ ] smoke, raum, Einheitentests; Bilder vorher/nachher; Commit und Push
