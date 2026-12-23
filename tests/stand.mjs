// Vor jedem Commit an beta/ aufrufen: node tests/stand.mjs
// Gibt jeder Spieldatei eine Kennung aus ihrem Inhalt. GitHub Pages lässt Browser Dateien zehn Minuten lang
// aus dem Cache nehmen; ohne Kennung mischen sich nach einer Veröffentlichung alte und neue Dateien.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BETA = new URL('../beta/', import.meta.url);
const PAGE = new URL('index.html', BETA);
const MAP = /<script type="importmap">\n([\s\S]*?)\n<\/script>/;

export const readMap = () => JSON.parse(readFileSync(PAGE, 'utf8').match(MAP)[1]).imports;

export function wantedMap() {
  const { three } = readMap();
  const files = readdirSync(BETA).filter(name => name.endsWith('.js')).sort();
  return { three, ...Object.fromEntries(files.map(name => [`./${name}`, `./${name}?v=${createHash('sha256').update(readFileSync(new URL(name, BETA))).digest('hex').slice(0, 10)}`])) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const imports = wantedMap();
  if (JSON.stringify(imports) === JSON.stringify(readMap())) console.log('Kennungen sind aktuell');
  else {
    const now = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' });
    const page = readFileSync(PAGE, 'utf8')
      .replace(MAP, () => `<script type="importmap">\n${JSON.stringify({ imports }, null, 1)}\n</script>`)
      .replace(/(id="stand">)[^<]*/, `$1Stand ${now}`);
    writeFileSync(PAGE, page);
    console.log('Kennungen erneuert, Stand', now);
  }
}
