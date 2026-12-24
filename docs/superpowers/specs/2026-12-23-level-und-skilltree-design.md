# Level, Skilltree und Ults

Stand: 23.12.2026. Mit **(E)** markierte Punkte sind Entscheidungen des Entwurfs, die im Gespräch nicht einzeln besprochen wurden.

## Absicht

Jeder Flug soll sich lohnen, und der Anzug soll spürbar mächtiger werden. Dafür wird das heutige Fähigkeitskonzept (sechs Fähigkeiten, alle sofort frei, zwei Tasten) komplett ersetzt.

**Ziele**
- Erfahrung sammeln, im Level aufsteigen, Punkte in drei Äste stecken: Stärke, Beweglichkeit, Support
- neue Fähigkeiten, dazu Buffs für die vorhandenen
- drei Ults: Unibeam, Timestop, Nano-Schild
- Gegner, gegen die sich das lohnt

**Nicht dabei**
- gemeinsame Gegner im Raum: Jeder PC berechnet weiter seine eigene Stadt
- Kampf Spieler gegen Spieler
- Konten oder Cloud-Speicher: Der Fortschritt liegt im Browser

**Darf nicht passieren**
- Einsteiger werden beschossen, bevor sie fliegen können
- Rundenzeiten lassen sich mit Zeitlupe oder Timestop verbessern (heutige Regel bleibt)
- das normale Spiel ändert sich, bevor die Beta sich gut anfühlt

## Bauweisen

| Weg | Dafür | Dagegen |
|---|---|---|
| A: alles auf einmal | keine Zwischenstände | lange nichts zu sehen, Balancing-Fehler schwer zu finden |
| **B: vier spielbare Etappen in `beta/`** | nach jeder Etappe spielen und korrigieren | Baum ist anfangs teilweise gesperrt |
| C: erst Ults, dann Baum | schnell Spaß | keine echten Gegner, später Umbau |

**Gewählt: B**, von Matthias bestätigt. So bleibt jede Etappe spielbar und einzeln korrigierbar.

1. Level, XP, Baum, dritte Taste, vorhandene Fähigkeiten samt Buffs, Passive
2. Anzug-Integrität und Drohnen, die sich wehren
3. neue Fähigkeiten und Ults
4. Wirkung auf Freunde

Noch nicht gebaute Skills stehen im Baum als „Kommt bald“ und sind nicht kaufbar **(E)**. Die Übernahme ins normale Spiel ist ein eigener Schritt nach Freigabe.

## Erfahrung und Level

- XP **(E)**: Späher 10, Jäger 25, Brecher 60, Ring 5, Runde 50, Einsatz 150 / 300 / 500 je nach Schwierigkeit.
- Von Level n auf n+1 braucht es 100 + 25 × (n − 1) XP, bis Level 34 also 16.500 **(E)**.
- Jeder Aufstieg gibt einen Punkt, bis Level 34 also 33. Der ganze Baum kostet 32; ein Punkt bleibt übrig.
- Früher geschaffte Einsätze zählen beim ersten Start einmalig je 150 XP, höchstens bis Level 10 **(E)**.
- Neustart mit R lässt XP, Punkte und Ult-Ladung unberührt **(E)**.
- Speicherplatz in der Beta: `kestrel-beta-skills-v1`. Ungültige Werte werden wie bei den Mods verworfen.

## Der Baum

Er gilt für alle Anzüge. Skills kosten 1 Punkt, Ults 3. Sprungschub und Suchpulse sind gratis von Anfang an.

| | Stärke | Beweglichkeit | Support |
|---|---|---|---|
| 1 | Suchpulse | Sprungschub | Kernladung |
| 2 | Buff: 8 statt 5 Pulse | Buff: zwei Ladungen | Buff: stellt 40 Integrität her |
| 3 | Stoßwelle | Zeitlupe | Ringmagnet |
| 4 | Buff: 90 statt 60 m | Buff: du bleibst normal schnell | Buff: jeder Ring gibt 25 Energie |
| 5 | Kettenblitz | Phasensprung | Reparatur-Naniten |
| 6 | Meteorschlag | Konterrolle | Begleitdrohne |
| 7 | Passiv: Pulse machen 2 statt 1 Schaden | Passiv: Schub kostet 30 % weniger | Passiv: Energie lädt 40 % schneller |
| 8 | Passiv: 50 mehr Integrität | Passiv: Integrität erholt sich nach 3 statt 6 s | Passiv: 50 mehr Integrität |
| 9 | | | Passiv: Integrität erholt sich doppelt so schnell |
| Ult | Unibeam | Timestop | Nano-Schild |

Voraussetzungen, in allen Ästen gleich **(E)**: 1 → 2 → 7 → 8, 1 → 3 → 4 → 9 und 3 → 5 → 6. Die Ult braucht fünf Skills aus ihrem Ast.

Punkte lassen sich im Baum jederzeit kostenlos zurücksetzen, mit Rückfrage **(E)**.

### Neue Fähigkeiten (Werte sind Startwerte zum Nachstellen, **E**)

| Fähigkeit | Wirkung | Energie | Pause |
|---|---|---|---|
| Kettenblitz | trifft das nächste Ziel bis 120 m, springt auf bis zu 4 weitere im Abstand von 60 m, je 3 Schaden | 30 | 8 s |
| Meteorschlag | nur im Flug: Sturz senkrecht nach unten, am Aufschlag 5 Schaden im Umkreis von 35 m | 35 | 12 s |
| Phasensprung | bis 25 m in Blickrichtung, auch durch Hindernisse; ist das Ziel verbaut, der letzte freie Punkt davor | 20 | 6 s |
| Reparatur-Naniten | 50 Integrität über 5 s, für dich und Freunde bis 40 m | 30 | 20 s |
| Begleitdrohne | fliegt 20 s mit und schießt jede Sekunde auf das nächste Ziel bis 90 m, 1 Schaden | 25 | 45 s |

Konterrolle ist keine Taste: Eine Rolle lässt Schüsse nicht mehr nur durch, sondern wirft sie mit 2 Schaden auf den Schützen zurück.

### Ults

Alle drei Ults lassen sich freischalten, keine sperrt eine andere. Pro Anzug liegt eine davon auf Taste **X**, gewechselt wird im Skilltree (keine eigene Wechseltaste, Wunsch von Matthias). Die Ladung bleibt beim Wechsel erhalten. Sie kostet keine Energie, sondern lädt sich von 0 auf 100 **(E)**: Treffer 1, Abschuss 8, Ring 4, Einsatz 40. Treffer durch die Ult selbst laden nicht.

- **Unibeam:** 4 s Dauerstrahl aus der Brust in Blickrichtung, 150 m weit, 25 Schaden pro Sekunde an allem, was er berührt. Häuser halten ihn auf. Drehen geht dabei langsamer.
- **Timestop:** 5 s stehen Drohnen, Verkehr, Einsatz und dessen Uhr still. Du bewegst dich normal, deine Schüsse treffen. Rundenzeit läuft weiter. Freunde im Raum fliegen normal weiter.
- **Nano-Schild:** Kuppel mit 20 m Radius für 8 s, folgt dir. Schüsse prallen ab. Freunde darin sind ebenfalls geschützt.

## Belegung

- Tasten 1, 2 und 3, je Anzug gespeichert wie bisher. Tasten dürfen leer sein, keine Fähigkeit doppelt.
- Bisherige Belegungen bleiben, soweit die Fähigkeit freigeschaltet ist; sonst ist die Taste leer.
- Belegen geht im Baum für den getragenen Anzug **(E)** und wie gewohnt in der Werkstatt, dort nur Freigeschaltetes.

## Anzug-Integrität

- 0 bis 100. Ein Schuss kostet 6,25 Integrität: 15 Treffer hält man ohne Skills aus, der 16. tötet (Wunsch von Matthias).
- Nach 6 s ohne Treffer kommen 8 pro Sekunde zurück **(E)**.
- Bei 0 stirbst du (Wunsch von Matthias): Explosion, laufender Einsatz gescheitert, nach 3 s zurück am Start mit voller Integrität. XP, Level und Ult-Ladung bleiben. Einen Systemausfall gibt es nicht.
- Titanpanzer und Verstärkte Hülle heben den Höchstwert um je 50 auf bis zu 200, Selbstheilung verdoppelt die Regeneration, Schnelle Erholung startet sie nach 3 statt 6 s.
- Unverwundbar **(E)**: in Halle, Aufzug und Startstrecke, beim An- und Ablegen, ohne Anzug, bei offenem Menü.

## Drohnen

Es bleiben zehn Stadtdrohnen, ihre Art hängt vom Level ab **(E)**:

| Art | ab Level | Leben | Verhalten |
|---|---|---|---|
| Späher | 1 | 1 | wie heute, schießt nicht |
| Jäger | 5 | 3 | verfolgt ab 90 m, ein Schuss alle 2,5 s |
| Brecher | 12 | 8 | langsam, Dreierfächer alle 4 s |

- Bis Level 4 bleibt die Stadt friedlich. Ab 5 sind drei Drohnen Jäger, ab 12 vier Jäger und zwei Brecher.
- Höchstens drei greifen gleichzeitig an. Sie kehren um, wenn du mehr als 160 m weg bist.
- Art und Leben sind an Form und Farbe erkennbar, angeschlagene Drohnen zeigen einen Lebensbalken.
- Ist im Raum ein Menü offen, greifen sie nicht an. Allein pausiert das Spiel ohnehin.
- Drohnenschüsse halten vor und ziehen leicht nach; Haken und Rollen helfen dagegen. Jäger fliegen 46, Brecher 20 m/s.
- Verbrecher kommen in drei Wellen, am Ende mit Anführer. Die Riesendrohne fährt zweimal einen Schild hoch, bis ihre Begleiter zerstört sind. Ihr Leben und der Schild stehen in einem Balken am oberen Bildschirmrand.
- Schaden vorhandener Fähigkeiten: Puls 1, Suchpuls 2, Stoßwelle 4. Einsatzgegner nutzen dieselben Werte. Riesendrohne und Verbrecher werden in Etappe 2 nachgestellt, falls sie zu leicht werden.

## Was man sieht

Taste **T** öffnet den Baum; allein pausiert das Spiel wie bei Karte und Einsatzzentrale **(E)**.

```
 SKILLS                                                  Schließen
   STÄRKE        BEWEGLICHKEIT      SUPPORT    | KETTENBLITZ
     [1]              [1]             [1]      | Springt von Drohne
    /   \            /   \           /   \     | zu Drohne.
  [2]   [3]        [2]   [3]       [2]   [3]   | Energie 30, Pause 8 s
   |    / \         |    / \        |    / \   |
  [7] [4] [5]      [7] [4] [5]     [7] [4] [5] | [ Freischalten: 1 P ]
           |                |               |  | danach:
          [6]              [6]             [6] | [Taste 1] [2] [3]
      ( ULT )          ( ULT )         ( ULT ) |
 Level 12  ▓▓▓▓▓░░░  210/375 XP      2 Punkte     Zurücksetzen
```

- Aufbau an Matthias' Vorlage angelehnt, aber im Stil von Kestrel und mit eigenen Symbolen, keine fremden Grafiken.
- Gekauft, kaufbar und gesperrt unterscheiden sich nicht nur durch Farbe. Bedienbar mit Maus und Tastatur.
- Im Flug kommen dazu: Integrität, dritte Taste, Ult-Ladung, Level mit XP-Balken, auch in der Helmsicht. Ein Aufstieg meldet sich mit Hinweis und Ton.
- Die Steuerung auf dem Startbild nennt 3, X und T.

### Effekte

- `fx.js` enthält Rauschtexturen, Leuchtmaterial und den Vorrat kurzer Effekte (Ringe, Druckwellen, Feuerbälle, Blitze, Nachbilder), `auras.js` alles, was um die Figur läuft.
- Leuchtfarben sind Blau, Türkis und Weiß, Feuer nur bei Meteor und Explosionen. Kein Gelbgrün: Das Werkslicht des Kestrel ist Azur, alte Spielstände werden beim Laden umgestellt.
- Bei „weniger Bewegung“ im System sind Blitze und Lichtschein deutlich schwächer.

## Ohne Anzug

- Kein Anzug kommt mehr von selbst. Die Leertaste springt, nur N legt an oder ruft den Anzug. Das geht auch im freien Fall: Der Nano-Anzug wächst dann in 1,2 Sekunden, ein abgestellter Anzug braucht 0,9 bis 1,6 Sekunden. Wer vorher aufschlägt, stirbt. Überspringen geht dabei nicht.
- Ein Sturz ab 5 Metern oder ins Wasser ist tödlich: gleicher Ablauf wie beim Abschuss, eigene Meldung, keine Explosion. Am flachen Ufer bleibt man stehen.

## Freunde (Etappe 4)

- Ults, Nano-Schild und Naniten werden als neue Ereignisse verschickt und wie alle Nachrichten geprüft. Jeder PC entscheidet selbst, ob sein Spieler in Reichweite ist.
- Freunde sehen Strahl, Kuppel und Naniten. Beim Timestop sehen sie nur einen Effekt an dir.
- Fremde Naniten reparieren im Umkreis von 20 Metern 50 Integrität in 5 Sekunden, auch ohne eigenen Skill. Der Schild schützt jeden, der in der Kuppel ist.
- Laufende Ults schicken Lebenszeichen; bleiben sie aus (Tod, Raum verlassen, Netz weg), endet der Effekt bei den anderen nach spätestens etwa einer Sekunde.
- Drohnen, Einsätze und XP hat weiter jeder für sich.
- Vor jedem Commit an `beta/` einmal `node tests/stand.mjs`: erneuert die Datei-Kennungen gegen alte Browser-Caches und den Stand auf dem Startbild. `tests/stand.test.mjs` prüft das.
- Prüfung mit zwei Spielern: `tests/raum.mjs`, mit `PEER_DIR` über echtes WebRTC.
- Die Nachrichtenversion wird erhöht. Alle im Raum brauchen den neuen Stand; die vorhandene Meldung bei falscher Version greift.

## Hinweise für den Bau

- Reines JavaScript ohne Build, wie bisher.
- Skills als Daten beschreiben (Ast, Voraussetzung, Kosten, Wirkung). XP, Kaufregeln und Laden/Speichern bleiben frei von Grafik, damit sie ohne Browser testbar sind.
- Passive liegen als eigene Schicht über den Anzugwerten und überstehen Anzugwechsel.
- `destroyDrone` tötet heute sofort und zählt 2 Schaden bei Einsatzgegnern; daraus wird Schaden mit Betrag. Das Löschen von Dachbränden läuft über dieselbe Stelle und muss weiter funktionieren.
- Zeitlupe-Buff und Timestop brauchen getrennte Zeit für Spieler und Welt; heute gibt es nur eine.
- Offen für den Bau: Dateiaufteilung, Klänge, genaue Effekte, Feintuning aller Zahlen.

## Fertig ist eine Etappe, wenn

- automatische Tests für Regeln und Speichern laufen
- das Spiel im Browser ohne Fehler startet und die neuen Teile dort ausprobiert wurden
- alle zehn Einsatzarten noch startbar sind
- das normale Spiel unverändert ist

## Entwicklerkonsole (F2)

- `ausweis.js`: Jeder Browser hat ein Schlüsselpaar. Im Raum zeigt er den öffentlichen Teil vor; der Entwickler sammelt die Spieler (jede Kennung einmal, nur auf seinem Gerät gespeichert) und unterschreibt Freigaben. Sie gelten ohne Ablauf, bis sie entzogen werden; ein Entzug wirkt im Raum sofort, sonst beim nächsten Treffen.
- `BLOCKED` in `ausweis.js`: sperrt ohne Treffen, sobald es veröffentlicht ist. Eingetragen werden die sechs Zeichen hinter dem Namen in der Spielerliste.
- `OWNER` in `ausweis.js` ist die öffentliche Kennung des Entwicklers. Ohne gültige Kennung hat niemand Zugriff. Verliert er seine Browserdaten, muss hier die neue stehen.
- `befehle.js`: Befehle wirken nur im eigenen Spiel. Vor dem ersten Eingriff in Level und Skills wird der Stand gesichert (`zurück`).
- Grenzen: Registriert wird nur, wer mit dem Entwickler in einem Raum ist. Das Spiel läuft im Browser, Quelltextbastler hält das nicht auf. Ein Spieler mit mehreren Geräten erscheint mehrfach (später).

## Himmel

- `sky.js`: Kuppel mit Atmosphäre, Sonne (Richtung wie das Licht) und Schleierwolken; Haufenwolken als räumliches Rauschen, zeilenweise in eine Textur gerechnet, alle 14 s ein neuer Stand, dazwischen überblendet und mit dem Wind verschoben.
- `HORIZON` ist zugleich die Farbe des Dunstes. Im Timestop stehen die Wolken, in der Halle ruht die Berechnung.

## Flugzeugträger, Charakter, Koffer

- `carrier.js`: Der Träger „Albatros“ schwebt über dem Hudson. Deck, Turm, Jets und Turbinen sind fest. Drohnen, die tiefer sind, fliegen unter ihm durch (`hang`).
- `koerper.js`: Hitbox des Trägers. Umrisse in mehreren Höhen, dazwischen überblendet; Rumpf aus denselben Spanten wie das Bild. Unter Flügeln und Galerien ist Platz, das Fangnetz trägt.
- `charakter.js` hält Auswahl, Prüfung und Speichern, `kleidung.js` baut daraus die Figur, `garderobe.js` das Menü (G zu Fuß oder E am Spiegel). Freunde bekommen den Charakter mit dem Aussehen geschickt.
- `koffer.js` und der Anzug „Kurier“: N wirft den Koffer hin, man steigt drauf, der Anzug baut sich von den Füßen her auf. Im freien Fall geht es schneller, N faltet ihn wieder zusammen.
- `cars.js`: Bild doppelt so fein, eigene Karte für Glanz, runde Räder. Lack, Scheiben und Jets spiegeln den Himmel.

## Konsole: Werkzeuge zum Testen

- Alle Schalter stehen in `OFF` (`befehle.js`); `normal` und ein Entzug setzen sie zurück. `pruefbild.js` zeichnet die Hitboxen rund um die Figur.
- `merken` speichert Orte nur in diesem Browser. `halt` nutzt dieselbe Zeitsperre wie der Timestop.
