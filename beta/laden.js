// laden.js – Laden in kleinen Schritten: Zwischen ihnen darf der Browser zeichnen, dazu der Ladebildschirm
const SLICE = 24; // Millisekunden Arbeit am Stück
const TIP_TIME = 4500;
const TIPS = [
  'Q schaltet den Überschall an und wieder aus.',
  'Zweimal schnell A oder D: Rolle im Flug.',
  'Mit B startest du den Finisher, sobald die Leiste voll ist. Schaden lädt sie.',
  'Schub und Schüsse kosten Energie. Ohne Schub lädt sie sich von selbst auf.',
  'Mit K öffnest du die große Karte, mit J die Einsatzzentrale.',
  'N ruft deinen Anzug zu dir, auch mitten in der Stadt.',
  'Ruckelt es? Unten auf der Startseite kannst du die Grafik umstellen.',
];

const $ = id => document.getElementById(id);
const channel = new MessageChannel(); // setTimeout wäre in Hintergrund-Tabs auf einen Schritt je Sekunde gebremst
const waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
let since = performance.now();
let tip = Math.floor(Math.random() * TIPS.length);
let tipAt = -Infinity;

// share: Fortschritt von 0 bis 1, step: was gerade passiert
export function progress(share, step = null) {
  $('load').style.setProperty('--load', share);
  $('loadShare').textContent = `${Math.round(share * 100)} %`;
  if (step) $('loadStep').textContent = step;
  if (performance.now() - tipAt < TIP_TIME) return;
  tipAt = performance.now();
  $('loadTip').textContent = TIPS[tip++ % TIPS.length];
}

// Gibt kurz ab, wenn das letzte Mal lange genug her ist; force: auf jeden Fall
export async function pause(force = false) {
  if (!force && performance.now() - since < SLICE) return;
  await new Promise(done => { waiting.push(done); channel.port2.postMessage(0); });
  since = performance.now();
}

export function loaded() {
  $('startButton').disabled = false;
  $('load').classList.add('done');
  setTimeout(() => { $('load').hidden = true; }, 600);
}
