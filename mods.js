// mods.js – alles, was in der Werkstatt wählbar ist, samt Speichern im Browser

import { SUITS } from './suits.js';
import { ABILITIES } from './abilities.js';

const STORE = 'kestrel-mods-v1';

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
    ['Limette', 0xd2ff4a], ['Eisblau', 0x6fe6ff], ['Rosa', 0xff9be6], ['Weiß', 0xf2f6ff],
    ['Orange', 0xffa24d], ['Violett', 0xb58cff], ['Mint', 0x6dffb8],
  ]) },
  visor: { label: 'Visier', swatch: true, choices: colors([
    ['Limette', 0xd2ff4a], ['Eisblau', 0x6fe6ff], ['Rosa', 0xff9be6], ['Weiß', 0xf2f6ff],
    ['Orange', 0xffa24d], ['Violett', 0xb58cff], ['Mint', 0x6dffb8],
  ]) },
  finish: { label: 'Lack', choices: [
    { value: 'metal', name: 'Metallic' }, { value: 'matt', name: 'Matt' }, { value: 'pearl', name: 'Perlmutt' },
  ] },
};

export const FINISHES = {
  metal: { metalness: [0.75, 0.25], roughness: [0.45, 0.57], clearcoat: 0.7, iridescence: 0 },
  matt: { metalness: [0.1, 0.05], roughness: [1, 1], clearcoat: 0, iridescence: 0 },
  pearl: { metalness: [0.45, 0.3], roughness: [0.35, 0.4], clearcoat: 1, iridescence: 0.3 },
};

const DEFAULT_ABILITIES = { kestrel: ['dash', 'swarm'], basalt: ['nova', 'core'], mistral: ['dash', 'slow'], polar: ['nova', 'slow'], zenit: ['dash', 'core'] };

export function defaultMods(index) {
  const { id, armor, trim, glow } = SUITS[index];
  return { armor, trim, glow, visor: glow, finish: 'metal', helm: id, plates: id, abilities: [...DEFAULT_ABILITIES[id]] };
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
    }
    const picked = entry.abilities;
    if (Array.isArray(picked) && picked.length === 2 && picked[0] !== picked[1] && picked.every(a => Object.hasOwn(ABILITIES, a))) mods.abilities = [...picked];
    return mods;
  });
}

export function saveMods(mods) {
  try { localStorage.setItem(STORE, JSON.stringify(mods)); } catch { /* Speichern ist nicht überall erlaubt */ }
}
