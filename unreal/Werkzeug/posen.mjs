// posen.mjs – übernimmt die Haltungen aus beta/player.js und beta/bewegung.js nach KestrelPosen.inl
import { readFile, writeFile } from 'node:fs/promises';
import { ACTS } from '../../beta/bewegung.js';
const quelle = await readFile(new URL('../../beta/player.js', import.meta.url), 'utf8');
const block = quelle.match(/const POSES = (\{[\s\S]*?\n\});/)[1];
const EINZEL = ['waistX', 'waistY', 'waistZ', 'headX', 'headY', 'headZ'];
const PAAR = ['armX', 'armZ', 'elbow', 'hipX', 'hipZ', 'knee', 'ankle'];
const pose = werte => [...EINZEL.map(k => werte[k] ?? 0), ...PAAR.flatMap(k => [werte[k] ?? 0].flat().length > 1 ? werte[k] : [werte[k] ?? 0, werte[k] ?? 0])];
const posen = new Function('pose', `return ${block}`)(pose);
for (const [name, werte] of Object.entries(ACTS)) posen[name] = pose(werte);
const zeilen = Object.entries(posen).map(([name, w]) => `\t{ TEXT("${name}"), { ${w.join(', ')} } },`);
await writeFile(new URL('../Kestrel/Source/Kestrel/KestrelPosen.inl', import.meta.url), `// Erzeugt von unreal/Werkzeug/posen.mjs, nicht von Hand ändern\n${zeilen.join('\n')}\n`);
console.log(zeilen.length, 'Haltungen');
