// mods.js – was man je Anzug in der Werkstatt wählt (Fähigkeiten und Ult), samt Speichern im Browser

import { SUITS } from './suits.js';
import { ABILITIES, ULTS, DEFAULT_SLOTS, SLOTS } from './skills.js';

const STORE = 'kestrel-beta-anzuege-v1';
// Früher lag hier eine Liste nach Regalplatz. Zunder heißt jetzt Mark 22, der Nano-Anzug Mark 50
const OLD_STORE = 'kestrel-beta-mods-v1';
const OLD_PLACE = { mark22: 6, mark50: 3 };

export const defaultMods = () => ({ abilities: [...DEFAULT_SLOTS], ult: null });

const read = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};

// Gespeichertes nur übernehmen, wenn es die Auswahl noch gibt. Ob sie freigeschaltet ist, prüft main.js
export function loadMods() {
  const old = read(OLD_STORE);
  const saved = read(STORE) ?? Object.fromEntries(Object.entries(OLD_PLACE).map(([id, place]) => [id, old?.[place]]));
  return SUITS.map(({ id }) => {
    const mods = defaultMods();
    const { abilities, ult } = saved[id] ?? {};
    if (Object.hasOwn(ULTS, ult)) mods.ult = ult;
    if (Array.isArray(abilities)) mods.abilities = Array.from({ length: SLOTS }, (_, k) => (Object.hasOwn(ABILITIES, abilities[k]) ? abilities[k] : null)); // ältere Spielstände haben nur zwei Tasten
    return mods;
  });
}

export function saveMods(mods) {
  try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(SUITS.map(({ id }, i) => [id, mods[i]])))); } catch { /* Speichern ist nicht überall erlaubt */ }
}
