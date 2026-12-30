# Lebendige Stadt

Stand: 30.12.2026. Mit **(E)** markierte Punkte sind Entscheidungen des Entwurfs, die im Gespräch nicht einzeln besprochen wurden.

## Absicht

New York soll sich beim Landen und beim tiefen Fliegen bewohnt anfühlen. Vor allem soll die Stadt den Helden bemerken.

**Ziele**
- belebte Gehwege rund um die Figur, Menschen reagieren auf Landung, Tiefflug und Gefahr
- Ampeln, Tauben, fahrende Boote und ein Stadtgeräusch als Umgebung
- auf jeder Grafikstufe spielbar

**Nicht dabei**
- Gespräche, Läden zum Betreten, neue Einsätze
- gleiche Passanten für beide Spieler: Jeder PC berechnet weiter seine eigene Stadt
- Querverkehr. Autos fahren weiter nur auf den Avenues

**Darf nicht passieren**
- Passanten werden verletzt, bluten oder sterben
- Passanten halten die Figur auf, verdecken Einsatzfiguren oder ziehen die Zielerfassung auf sich
- Menschen laufen durch Wände, Laternen oder fahrende Autos
- das Spiel wird auf „Einfach“ spürbar langsamer

## Bauweisen

| Weg | Dafür | Dagegen |
|---|---|---|
| **A: gemischte Menge** | belebt, nahe Menschen reagieren einzeln, wenige Zeichenaufrufe | Bewegungen und Gesichter schlichter, mehr Bauaufwand |
| B: wenige Menschen wie die Einsatzfiguren | viele Details, schnell gebaut | rund 17 Teile je Person einzeln gezeichnet, wirkt leer |

**Gewählt: A**, von Matthias mit der Vorgabe „nicht ultra viele, aber schon nicht wenige“. Eine Masse ohne einzelne Reaktionen schied aus, weil die Menschen reagieren sollen.

## Menschen

**Anzahl (E):** Ziel sind 110 auf „Hoch“, 80 auf „Mittel“, 40 auf „Einfach“, im Umkreis von etwa 90 m. In den Hochhausvierteln ist es voller, bei den Einfamilienhäusern ruhiger. Die Zahlen werden nach Messung angepasst, siehe Leistung.

**Aussehen:** Größe, Statur, Haut, Haare und Kleidung verschieden, einige mit Tasche, Rucksack oder Mütze. Gleiche Gestalt und Maße wie die Einsatzfiguren, damit beide zusammenpassen.

**Alltag:** Sie gehen um die Blöcke, schlendern im Park, warten an der Ampel, überqueren bei Rot für die Autos den Zebrastreifen, stehen vor Schaufenstern oder zu zweit beieinander. Sie weichen einander, Laternen und der Figur aus.

**Kommen und gehen (E):** Wer zu weit entfernt ist, taucht an anderer Stelle neu auf, und zwar außer Sicht, hinter einer Ecke oder mindestens 60 m entfernt. Direkt vor der Kamera erscheint oder verschwindet niemand.

**Reaktionen**

| Auslöser | Was passiert |
|---|---|
| Figur fliegt tief vorbei (unter 30 m, in 35 m Umkreis) | Köpfe drehen mit, einige zeigen nach oben |
| Überschall oder sehr schneller Tiefflug | ducken sich, schauen hinterher |
| sanfte Landung in 25 m Umkreis | bleiben stehen, winken, zücken das Handy; einige kommen bis auf 4 m heran |
| Figur bleibt stehen | kleiner Halbkreis, nach etwa 15 s gehen sie weiter |
| harte Landung | nächste stolpern zurück, danach Jubel |
| Schüsse, Explosion, Gegner in der Nähe | rennen weg von der Gefahr, etwa 10 s, danach vorsichtig zurück |
| Gegner besiegt, Einsatz geschafft | Jubel in der Nähe |
| Void **(E)** | haben Angst und weichen aus statt zu winken |
| Ewige Nacht **(E)** | alle fliehen, die Straßen leeren sich |

- Höchstens 25 reagieren gleichzeitig einzeln, zeitlich versetzt und nicht alle gleich. Weiter hinten gibt es nur gehen, schauen und fliehen.
- Gefahr hat immer Vorrang vor Winken und Handy.
- Passanten sind nicht fest und kein Ziel. Wer der Figur oder einem Auto zu nahe kommt, springt zur Seite. Trifft ein Wagen oder Schuss dennoch, weicht die Person unverletzt aus. **(E)**
- Timestop, Zeitlupe und der Konsolenbefehl `halt` gelten auch für sie, ebenso für alles andere in diesem Entwurf.

## Umgebung

- **Ampeln:** an jeder zweiten Kreuzung der Avenues **(E)**. Autos halten an der Linie und fahren als grüne Welle weiter. Während ihres Rots gehen die Fußgänger. Weggeschleuderte Wagen beachten keine Ampel. Mast mit Hitbox.
- **Tauben:** etwa sechs Schwärme auf Plätzen, Gehwegen und Dächern in der Nähe. Sie picken, fliegen vor der Figur oder bei Lärm auf und landen woanders. Kein Hindernis.
- **Boote:** drei bis vier auf Hudson und East River, darunter eine Fähre in Orange, mit Kielwasser. Rumpf und Aufbau sind fest, man kann darauf landen und fährt mit **(E)**. Sie meiden Brücken, Piers und die Strecke des Bootseinsatzes.
- **Dampf (E):** aus einigen Gullys, typisch für New York.
- **Ton:** leises Stadtrauschen, dazu ab und zu Hupen, ferne Sirene und Stimmengewirr nahe Menschen. Mit der Höhe wird es leiser, ab etwa 200 m still. In Halle und Malibu nicht zu hören. Alles entsteht wie bisher live, ohne Dateien, und folgt dem Lautstärkeregler.

## Rahmen

- Nur in `beta/`, ohne neue Bibliothek, deutsche Texte und Kommentare
- Rundenzeiten und Einsätze bleiben unverändert. Einsatzfiguren stehen weiter frei, Passanten halten dort Abstand
- Neue Bereiche bekommen eigene Dateien, vorgesehen sind Menge, Tauben und Boote. Ampeln gehören zum Verkehr
- **Leistung:** Menschen in höchstens 12 Zeichenaufrufen je Durchgang, nur nahe werfen Schatten, in der ebenen Spiegelung fehlen sie auf „Mittel“. Ziel ist auf jeder Stufe höchstens 10 % mehr Zeit je Bild als vorher, in derselben Straßenszene gemessen. Reicht das nicht, sinkt zuerst die Anzahl
- Gemessen wird hier ohne Grafikkarte. Ob es auf echten Rechnern flüssig läuft, zeigt erst das Spielen

## Geprüft wird

- niemand steckt in Wänden, auf der Fahrbahn nur bei Rot für Autos oder auf der Flucht
- jede Reaktion aus der Tabelle wird ausgelöst und endet wieder, Gefahr verdrängt Winken
- Treffer auf Passanten bewirken nichts, Zielerfassung ignoriert sie
- Anzahl passt zur Grafikstufe, niemand erscheint im Blickfeld unter 60 m
- Autos halten bei Rot und stauen sich nicht dauerhaft
- Figur kann auf der Fähre landen und fährt mit
- Timestop hält alles an, Ton verstummt mit der Höhe
- alle bisherigen Tests bleiben grün, Bilder vorher und nachher

## Reihenfolge

1. Menschen mit Alltag, 2. Reaktionen, 3. Ampeln, 4. Tauben, Boote, Dampf, 5. Ton, 6. Messen und Feinschliff. Ausgeliefert wird alles zusammen, nach Freigabe per Pull Request.

## Offen für die Umsetzung

Genaue Wege, Animationskurven, Schwellwerte und Farben. Die Zahlen oben sind Startwerte.
