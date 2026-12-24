// mods.js – alles, was in der Werkstatt wählbar ist, samt Speichern im Browser

import { Color } from 'three';
import { SUITS } from './suits.js';
import { ABILITIES, ULTS, DEFAULT_SLOTS, SLOTS } from './skills.js';

const STORE = 'kestrel-beta-mods-v1';
const OLD_LIME = 0xd2ff4a, AZURE = 0x4fb4ff;

const colors = list => list.map(([name, value]) => ({ value, name }));

// Farben (swatch) sind frei mischbar, choices sind dort nur Schnellwahlen
export const OPTIONS = {
  armor: { label: 'Panzer', swatch: true, choices: colors([
    ['Petrol', 0x0f5964], ['Graphit', 0x3b404e], ['Perlweiß', 0xd5d8ea], ['Nachtblau', 0x1d2b5c],
    ['Moos', 0x3f5b3a], ['Pflaume', 0x4b2a5a], ['Patina', 0x3f8a78], ['Sand', 0xb9a684],
  ]) },
  trim: { label: 'Akzente', swatch: true, choices: colors([
    ['Knochen', 0xe6dfd0], ['Schiefer', 0x93a6b8], ['Violett', 0x54468f], ['Schwarz', 0x1d1f27],
    ['Silber', 0xc3cbd6], ['Türkis', 0x5fb5ad], ['Flieder', 0xb9a3d9], ['Olive', 0x7b7f4e],
  ]) },
  glow: { label: 'Licht', swatch: true, choices: colors([
    ['Azur', 0x4fb4ff], ['Eisblau', 0x6fe6ff], ['Rosa', 0xff9be6], ['Weiß', 0xf2f6ff],
    ['Orange', 0xffa24d], ['Violett', 0xb58cff], ['Mint', 0x6dffb8],
  ]) },
  visor: { label: 'Visier', swatch: true, choices: colors([
    ['Azur', 0x4fb4ff], ['Eisblau', 0x6fe6ff], ['Rosa', 0xff9be6], ['Weiß', 0xf2f6ff],
    ['Orange', 0xffa24d], ['Violett', 0xb58cff], ['Mint', 0x6dffb8],
  ]) },
  finish: { label: 'Lack', choices: [
    { value: 'metal', name: 'Metallic' }, { value: 'matt', name: 'Matt' }, { value: 'pearl', name: 'Perlmutt' },
  ] },
};

// Nur für den Nano-Anzug: seine Kristalle können jede Form annehmen
export const NANO_OPTIONS = {
  plates: { label: 'Panzerform', choices: [
    { value: 'polar', name: 'Schuppen' }, { value: 'kestrel', name: 'Leicht' }, { value: 'basalt', name: 'Schwer' }, { value: 'zenit', name: 'Glatt' }, { value: 'zunder', name: 'Harnisch' }, { value: 'mark50', name: 'Einlagen' },
  ] },
  helm: { label: 'Helm', choices: [{ value: 'polar', name: 'Glatt' }, { value: 'zenit', name: 'Mit Finnen' }] },
  bulk: { label: 'Statur', choices: [
    { value: 0.86, name: 'Schlank' }, { value: 0.94, name: 'Athletisch' }, { value: 1.08, name: 'Kräftig' }, { value: 1.22, name: 'Massig' },
  ] },
  pattern: { label: 'Leuchtmuster', choices: [
    { value: 0, name: 'Ohne' }, { value: 1, name: 'Waben' }, { value: 2, name: 'Adern' }, { value: 3, name: 'Schaltkreis' },
  ] },
  growth: { label: 'So wächst er', choices: [
    { value: 'fine', name: 'Feiner Staub' }, { value: 'crystal', name: 'Kristalle' }, { value: 'chunk', name: 'Blöcke' },
  ] },
  flight: { label: 'Flugverhalten', choices: [
    { value: 'balanced', name: 'Ausgewogen' }, { value: 'speed', name: 'Tempo' }, { value: 'agile', name: 'Wendig' }, { value: 'power', name: 'Wucht' }, { value: 'endurance', name: 'Ausdauer' },
  ] },
};
const NANO_DEFAULT = { bulk: 0.94, pattern: 0, growth: 'crystal', flight: 'balanced' };
export const LOOK_KEYS = ['bulk', 'pattern', 'growth']; // das sehen auch Mitspieler

// Körnung der Kristallfront: Feinheit und Zackigkeit
export const GROWTH = { fine: [95, 0.12], crystal: [42, 0.25], chunk: [13, 0.5] };
// Überschreibt Werte aus suits.js
export const FLIGHTS = {
  balanced: {},
  speed: { flySpeed: 43, boostSpeed: 98, accel: 2.7, boostDrain: 31, sonicSpeed: 78, hyperSpeed: 225 },
  agile: { accel: 3.6, climbSpeed: 27, boostSpeed: 78, sonicSpeed: 62, rollTime: 0.5, rollKick: 23, shotCost: 3, shotCooldown: 0.11, shotSize: 0.7, hyperSpeed: 200 },
  power: { flySpeed: 30, boostSpeed: 70, accel: 2.2, launchSpeed: 33, sonicSpeed: 56, shotCost: 9, shotCooldown: 0.34, shotSize: 2.4, shotReach: 4, hyperSpeed: 195 },
  endurance: { flySpeed: 35, boostSpeed: 76, boostDrain: 14, recharge: 34, sonicSpeed: 61, hyperSpeed: 200 },
};
export const allows = (options, key, value) => options[key].choices.some(c => c.value === value);

// Würfelt ein stimmiges Design: Akzent und Licht liegen auf dem Farbkreis passend zum Panzer
export function randomNano(mods) {
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const hue = Math.random();
  const color = (h, s, l) => new Color().setHSL(h % 1, s, l).getHex();
  const glow = color(hue + pick([0.08, 0.33, 0.5, 0.6]), 1, 0.7);
  const form = Object.fromEntries(['plates', 'helm', 'bulk', 'pattern'].map(key => [key, pick(NANO_OPTIONS[key].choices).value]));
  return { ...mods, ...form, armor: color(hue, 0.25 + Math.random() * 0.45, 0.12 + Math.random() * 0.35), trim: color(hue + pick([0, 0.1, 0.5]), 0.25, pick([0.12, 0.7, 0.82])), glow, visor: glow, finish: pick(OPTIONS.finish.choices).value };
}

export const FINISHES = {
  metal: { metalness: [0.75, 0.25], roughness: [0.45, 0.57], clearcoat: 0.7, iridescence: 0 },
  matt: { metalness: [0.1, 0.05], roughness: [1, 1], clearcoat: 0, iridescence: 0 },
  pearl: { metalness: [0.45, 0.3], roughness: [0.35, 0.4], clearcoat: 1, iridescence: 0.3 },
};

export function defaultMods(index) {
  const { id, armor, trim, glow, nano } = SUITS[index];
  // Zenit trägt den glatten Helm; die Finnen gibt es nur noch als Wahl im Nano-Anzug
  return { armor, trim, glow, visor: glow, finish: 'metal', helm: id === 'zenit' ? 'polar' : id, plates: id, abilities: [...DEFAULT_SLOTS], ult: null, ...(nano && NANO_DEFAULT) };
}

// Gespeichertes nur übernehmen, wenn es die Auswahl noch gibt
export function loadMods() {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { /* dann eben Werkseinstellung */ }
  return SUITS.map((_, i) => {
    const mods = defaultMods(i);
    const entry = saved[i] ?? {};
    for (const [key, { swatch, choices }] of Object.entries(OPTIONS)) {
      const free = swatch && Number.isInteger(entry[key]) && entry[key] >= 0 && entry[key] <= 0xffffff;
      if (free || choices.some(c => c.value === entry[key])) mods[key] = entry[key];
      if (mods[key] === OLD_LIME) mods[key] = AZURE; // das frühere Werkslicht steckt noch in Spielständen
    }
    if (SUITS[i].nano) for (const key of Object.keys(NANO_OPTIONS)) if (allows(NANO_OPTIONS, key, entry[key])) mods[key] = entry[key];
    const picked = entry.abilities;
    // Ob sie freigeschaltet sind, prüft main.js; ältere Spielstände haben nur zwei Tasten
    if (Object.hasOwn(ULTS, entry.ult)) mods.ult = entry.ult;
    if (Array.isArray(picked)) mods.abilities = Array.from({ length: SLOTS }, (_, k) => (Object.hasOwn(ABILITIES, picked[k]) ? picked[k] : null));
    return mods;
  });
}

export function saveMods(mods) {
  try { localStorage.setItem(STORE, JSON.stringify(mods)); } catch { /* Speichern ist nicht überall erlaubt */ }
}
