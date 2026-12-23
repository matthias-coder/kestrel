# Kestrel

Ein 3D-Flugspiel im Browser: Leg deinen Anzug an, starte aus dem Turm und flieg durch New York, allein oder mit Freunden.

## Spielen

- **Spiel:** https://matthias-coder.github.io/kestrel/
- **Beta mit den neuesten Funktionen:** https://matthias-coder.github.io/kestrel/beta/

Spiel und Beta haben getrennte Spielstände und Räume. Wer zusammen fliegen will, öffnet denselben Link.

Du brauchst einen Computer mit Tastatur und Maus und einen aktuellen Browser, am besten Chrome oder Edge. Die Steuerung steht auf dem Startbild.

## Mit Freunden fliegen

1. Einer klickt auf „Raum erstellen“ und verschickt den Code.
2. Die anderen geben den Code ein und klicken auf „Beitreten“.
3. Bis zu 6 Spieler passen in einen Raum.

Die Computer der Spieler verbinden sich direkt miteinander. Dabei kann die eigene IP-Adresse für Mitspieler sichtbar sein. Gib den Code deshalb nur an Leute weiter, die du kennst.

## Technik

- [Three.js](https://threejs.org) für die 3D-Grafik
- [PeerJS](https://peerjs.com) für die Räume
- Reines JavaScript, kein Build nötig: Der Ordner läuft auf jedem Webserver.
