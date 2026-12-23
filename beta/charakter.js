// charakter.js – die Person im Anzug: was wählbar ist, prüfen, würfeln, speichern. Gebaut wird sie in kleidung.js

const STORE = 'kestrel-beta-charakter-v1';

const list = pairs => pairs.map(([value, name]) => ({ value, name }));
const colors = pairs => pairs.map(([name, value]) => ({ value, name }));
const CLOTH = colors([
  ['Nachtblau', 0x26345c], ['Petrol', 0x1d6470], ['Weinrot', 0x7a2b3c], ['Koralle', 0xd9694f], ['Senf', 0xc9963c], ['Moos', 0x4d6345],
  ['Flieder', 0x8f7cc0], ['Himmel', 0x6fa3d0], ['Sand', 0xb9a684], ['Weiß', 0xe9e6de], ['Grau', 0x7d838d], ['Schwarz', 0x20222a],
]);

export const CHARACTER = {
  figur: { label: 'Figur', choices: list([['frau', 'Frau'], ['mann', 'Mann']]) },
  haut: { label: 'Hautton', swatch: true, choices: colors([
    ['Porzellan', 0xf0cdb4], ['Hell', 0xe0b08e], ['Oliv', 0xc99570], ['Bronze', 0xb07a58], ['Braun', 0x80523a], ['Dunkel', 0x54352a],
  ]) },
  augen: { label: 'Augen', swatch: true, choices: colors([['Braun', 0x5a3a22], ['Blau', 0x3f78b5], ['Grün', 0x4c8a62], ['Grau', 0x7b8794], ['Bernstein', 0xa8702a]]) },
  frisur: { label: 'Frisur', choices: list([
    ['kurz', 'Kurz'], ['tolle', 'Tolle'], ['locken', 'Locken'], ['lang', 'Lang'], ['bob', 'Bob'], ['zopf', 'Pferdeschwanz'], ['dutt', 'Dutt'], ['iro', 'Irokese'], ['glatze', 'Glatze'],
  ]) },
  haarfarbe: { label: 'Haarfarbe', swatch: true, choices: colors([
    ['Schwarz', 0x1b1719], ['Dunkelbraun', 0x35221a], ['Braun', 0x5f3d27], ['Kupfer', 0x9a4a24], ['Blond', 0xc9a05c], ['Platin', 0xe4dccb], ['Silber', 0x9aa0a8], ['Blau', 0x2f63b8], ['Rosa', 0xd876a4], ['Violett', 0x6d47a8],
  ]) },
  bart: { label: 'Bart', choices: list([['ohne', 'Ohne'], ['stoppeln', 'Stoppeln'], ['schnauzer', 'Schnauzer'], ['voll', 'Vollbart']]) },
  oberteil: { label: 'Oberteil', choices: list([
    ['shirt', 'T-Shirt'], ['top', 'Tanktop'], ['hoodie', 'Hoodie'], ['bomber', 'Fliegerjacke'], ['leder', 'Lederjacke'], ['sakko', 'Sakko'],
  ]) },
  oberfarbe: { label: 'Farbe Oberteil', swatch: true, choices: CLOTH },
  akzent: { label: 'Farbe darunter und Details', swatch: true, choices: CLOTH },
  hose: { label: 'Hose', choices: list([['jeans', 'Jeans'], ['cargo', 'Cargohose'], ['jogger', 'Jogginghose'], ['stoff', 'Stoffhose'], ['shorts', 'Shorts']]) },
  hosenfarbe: { label: 'Farbe Hose', swatch: true, choices: CLOTH },
  schuhe: { label: 'Schuhe', choices: list([['sneaker', 'Sneaker'], ['stiefel', 'Stiefel']]) },
  schuhfarbe: { label: 'Farbe Schuhe', swatch: true, choices: CLOTH },
  brille: { label: 'Brille', choices: list([['ohne', 'Ohne'], ['brille', 'Brille'], ['sonne', 'Sonnenbrille'], ['pilot', 'Pilotenbrille']]) },
  kopf: { label: 'Auf dem Kopf', choices: list([['ohne', 'Ohne'], ['cap', 'Cap'], ['muetze', 'Mütze'], ['hut', 'Hut'], ['kopfhoerer', 'Kopfhörer']]) },
  hals: { label: 'Um den Hals', choices: list([['ohne', 'Ohne'], ['schal', 'Schal'], ['kette', 'Kette']]) },
  ruecken: { label: 'Auf dem Rücken', choices: list([['ohne', 'Ohne'], ['rucksack', 'Rucksack'], ['umhang', 'Umhang']]) },
  hand: { label: 'An den Händen', choices: list([['ohne', 'Ohne'], ['uhr', 'Uhr'], ['handschuhe', 'Handschuhe']]) },
  zubehoer: { label: 'Farbe Accessoires', swatch: true, choices: CLOTH },
};

export const TABS = {
  Körper: ['figur', 'haut', 'augen'],
  Haare: ['frisur', 'haarfarbe', 'bart'],
  Kleidung: ['oberteil', 'oberfarbe', 'akzent', 'hose', 'hosenfarbe', 'schuhe', 'schuhfarbe'],
  Accessoires: ['brille', 'kopf', 'hals', 'ruecken', 'hand', 'zubehoer'],
};

export const defaultCharacter = () => ({
  figur: 'mann', haut: 0xb07a58, augen: 0x5a3a22, frisur: 'kurz', haarfarbe: 0x35221a, bart: 'ohne',
  oberteil: 'bomber', oberfarbe: 0x1d6470, akzent: 0xe9e6de, hose: 'jeans', hosenfarbe: 0x26345c, schuhe: 'sneaker', schuhfarbe: 0xe9e6de,
  brille: 'ohne', kopf: 'ohne', hals: 'ohne', ruecken: 'ohne', hand: 'uhr', zubehoer: 0xd9694f,
});

// Aus dem Speicher und aus dem Netz kommt nur an, was es in der Auswahl gibt
export function cleanCharacter(raw) {
  const character = defaultCharacter();
  if (!raw || typeof raw !== 'object') return character;
  for (const [key, { choices }] of Object.entries(CHARACTER)) if (choices.some(c => c.value === raw[key])) character[key] = raw[key];
  return character;
}

export function randomCharacter(random = Math.random) {
  const pick = choices => choices[Math.floor(random() * choices.length)].value;
  const character = Object.fromEntries(Object.entries(CHARACTER).map(([key, { choices }]) => [key, pick(choices)]));
  if (character.figur === 'frau') character.bart = 'ohne';
  // Alles auf einmal wirkt wie verkleidet: höchstens zwei der fünf Accessoires
  const extras = ['brille', 'kopf', 'hals', 'ruecken', 'hand'];
  while (extras.length > 2) character[extras.splice(Math.floor(random() * extras.length), 1)[0]] = 'ohne';
  return character;
}

export function loadCharacter() {
  try { return cleanCharacter(JSON.parse(localStorage.getItem(STORE))); } catch { return defaultCharacter(); }
}

export function saveCharacter(character) {
  try { localStorage.setItem(STORE, JSON.stringify(character)); } catch { /* gilt dann bis zum Neuladen */ }
}
