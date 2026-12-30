// export.mjs – schreibt Stadt, Anzüge, Kollisionen und Höhen aus dem Browser-Spiel heraus, damit Unreal dieselben Maße benutzt.
// THREE_FILE=…/three.module.js node export.mjs [ziel]
// Koordinaten bleiben wie im Browser: Meter, y nach oben, Figuren blicken nach -z. Umgerechnet wird erst in KestrelDaten.cpp
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const ziel = resolve(process.argv[2] ?? fileURLToPath(new URL('../Kestrel/Content/Daten', import.meta.url)));
await mkdir(ziel, { recursive: true });

const server = createServer(async (q, r) => {
  let p = new URL(q.url, 'http://x').pathname;
  if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(root + p); r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[extname(p)] ?? 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); }
});
await new Promise(d => server.listen(0, '127.0.0.1', d));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
if (process.env.THREE_FILE) {
  const three = await readFile(process.env.THREE_FILE);
  await page.route('https://cdn.jsdelivr.net/npm/three@**', r => r.fulfill({ body: three, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
}
page.on('pageerror', e => console.log('FEHLER', e.stack.slice(0, 600)));
await page.addInitScript(() => { window.requestAnimationFrame = () => 0; Element.prototype.requestPointerLock = () => Promise.resolve(); });

// Binärdateien: Kennung, unkomprimierte Länge, zlib-Daten
const packe = roh => { const kopf = Buffer.alloc(8); kopf.write('KST1', 0, 'latin1'); kopf.writeUInt32LE(roh.length, 4); return Buffer.concat([kopf, deflateSync(roh, { level: 9 })]); };
const groessen = {};
await page.exposeFunction('ablegen', async (name, base64, roh) => {
  const daten = Buffer.from(base64, 'base64');
  const fertig = roh ? daten : packe(daten);
  groessen[name] = Math.round(fertig.length / 1024) + ' KB';
  await writeFile(`${ziel}/${name}`, fertig);
});
await page.goto(`http://127.0.0.1:${server.address().port}/beta/`);
await page.waitForFunction(() => window.game, null, { timeout: 90000, polling: 200 });

const bericht = await page.evaluate(async () => {
  const [THREE, city, { SUITS }] = await Promise.all([import('three'), import(document.querySelector('script[type=importmap]') ? './city.js' : './city.js'), import('./suits.js')]);
  const { world, player } = game;
  const base64 = bytes => new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(new Blob([bytes])); });
  const text = object => new TextEncoder().encode(JSON.stringify(object));
  const rund = (n, k = 1e4) => Math.round(n * k) / k;

  // Sammelt Zahlenfelder hintereinander, immer auf 4 Bytes ausgerichtet
  class Topf {
    constructor() { this.teile = []; this.lang = 0; }
    dazu(feld) {
      const bytes = new Uint8Array(feld.buffer, feld.byteOffset, feld.byteLength);
      const ort = this.lang;
      this.teile.push(bytes);
      this.lang += bytes.length;
      const rest = (4 - this.lang % 4) % 4;
      if (rest) { this.teile.push(new Uint8Array(rest)); this.lang += rest; }
      return ort;
    }
    alles() { const out = new Uint8Array(this.lang); let at = 0; for (const t of this.teile) { out.set(t, at); at += t.length; } return out; }
  }

  // ---------- Stoffe ----------
  const bilder = [];
  const bildNamen = new Map();
  const bild = async texture => {
    if (!texture?.image) return null;
    if (bildNamen.has(texture.uuid)) return bildNamen.get(texture.uuid);
    const { image } = texture;
    const name = `T_${bilder.length}`;
    bildNamen.set(texture.uuid, name);
    bilder.push(name);
    const canvas = document.createElement('canvas');
    // Unreal mag bei Texturen Zweierpotenzen, sonst gibt es keine Verkleinerungsstufen
    const zwei = n => Math.min(8192, 2 ** Math.round(Math.log2(n)));
    canvas.width = zwei(image.width);
    canvas.height = zwei(image.height);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    await ablegen(`${name}.png`, await base64(await blob.arrayBuffer()), true);
    return name;
  };
  const artVon = m => {
    const key = m.customProgramCacheKey?.() ?? '';
    if (m.isMeshBasicMaterial) return m.map ? 'schirm' : 'leuchten';
    for (const [teil, art] of [['windowedtrue', 'glashaus'], ['windowed', 'steinhaus'], ['facade', 'fassade'], ['tiles', 'ziegel'], ['leaves', 'laub'], ['shining', 'laub'], ['terrain', 'gelaende'], ['water', 'wasser'], ['ground', 'boden'], ['gras', 'gras'], ['holz', 'holz'], ['metall', 'metall']]) if (key.includes(teil)) return art;
    if (m.transparent && m.opacity < 0.9) return 'glas';
    if (m.map) return 'textur';
    return m.metalness > 0.4 ? 'metall' : 'stein';
  };
  const stoffe = [];
  const stoffNummer = new Map();
  const stoff = async m => {
    const c = m.color ?? new THREE.Color(1, 1, 1);
    const e = m.emissive && m.emissiveIntensity ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : new THREE.Color(0, 0, 0);
    const s = {
      art: artVon(m), farbe: c.toArray().map(n => rund(n)), metall: rund(m.metalness ?? 0), rau: rund(m.roughness ?? 1), glanz: rund(m.clearcoat ?? 0),
      leuchten: e.toArray().map(n => rund(n)), deckkraft: m.transparent ? rund(m.opacity) : 1, doppelt: m.side === THREE.DoubleSide,
      bild: await bild(m.map), leuchtbild: await bild(m.emissiveMap),
    };
    const key = JSON.stringify(s);
    if (!stoffNummer.has(key)) { stoffNummer.set(key, stoffe.length); stoffe.push(s); }
    return stoffNummer.get(key);
  };

  // ---------- Netze ----------
  // teile: [{ geometry, matrix }] werden zu einem Netz verschmolzen
  const schreibe = (topf, teile, { uv = false, farbe = false } = {}) => {
    let [ecken, dreiecke] = [0, 0];
    for (const { geometry: g } of teile) { ecken += g.attributes.position.count; dreiecke += (g.index ? g.index.count : g.attributes.position.count) / 3 | 0; }
    const [p, n, i] = [new Float32Array(ecken * 3), new Int8Array(ecken * 4), new Uint32Array(dreiecke * 3)];
    const u = uv ? new Float32Array(ecken * 2) : null;
    const f = farbe ? new Uint8Array(ecken * 4) : null;
    const [v, q, normal] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix3()];
    let [at, k] = [0, 0];
    for (const { geometry: g, matrix } of teile) {
      const { position, normal: nn, uv: uu, color } = g.attributes;
      if (matrix) normal.getNormalMatrix(matrix);
      const start = at;
      for (let j = 0; j < position.count; j++, at++) {
        v.fromBufferAttribute(position, j);
        if (nn) q.fromBufferAttribute(nn, j); else q.set(0, 1, 0);
        if (matrix) { v.applyMatrix4(matrix); q.applyMatrix3(normal); }
        q.normalize();
        p.set([v.x, v.y, v.z], at * 3);
        n.set([q.x * 127, q.y * 127, q.z * 127, 0].map(Math.round), at * 4);
        if (u && uu) u.set([uu.getX(j), uu.getY(j)], at * 2);
        if (f) f.set(color ? [color.getX(j), color.getY(j), color.getZ(j), 1].map(c => Math.round(Math.min(1, Math.max(0, c)) ** (1 / 2.2) * 255)) : [255, 255, 255, 255], at * 4);
      }
      const count = g.index ? g.index.count : position.count;
      const flip = matrix && matrix.determinant() < 0;
      for (let j = 0; j + 2 < count; j += 3) {
        const t = [0, 1, 2].map(o => start + (g.index ? g.index.getX(j + o) : j + o));
        i.set(flip ? [t[0], t[2], t[1]] : t, k);
        k += 3;
      }
    }
    // Lage auf 16 Bit genau innerhalb des Netzes, das spart gut ein Drittel
    const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let j = 0; j < p.length; j++) { lo[j % 3] = Math.min(lo[j % 3], p[j]); hi[j % 3] = Math.max(hi[j % 3], p[j]); }
    const weite = lo.map((a, j) => Math.max(1e-6, hi[j] - a));
    const fein = new Uint16Array(ecken * 3);
    for (let j = 0; j < p.length; j++) fein[j] = Math.round((p[j] - lo[j % 3]) / weite[j % 3] * 65535);
    return {
      ecken, dreiecke, lo: lo.map(a => rund(a, 1e6)), weite: weite.map(a => rund(a, 1e6)),
      ort: topf.dazu(fein), normalen: topf.dazu(n), uv: u ? topf.dazu(u) : -1, farben: f ? topf.dazu(f) : -1, index: topf.dazu(i),
    };
  };

  // ---------- Stadt ----------
  world.scene.updateMatrixWorld(true);
  const { traffic } = world.city;
  const autos = new Set(traffic.fleets.flatMap(f => [f, f.far]));
  const topf = new Topf();
  const netze = [];
  const einzeln = new Map();
  const sichtbar = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // Stadt, Landschaft und alles, was am Turm steht. Halle und Figuren kommen eigens
  const wurzeln = world.scene.children.filter(c => c === world.city.group || world.landscape.includes(c) || (c.isGroup && c.visible && Math.round(c.position.x) === -209 && Math.round(c.position.z) === -118));
  const [m4, ort, dreh, mass, color] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];
  const lauf = [];
  for (const wurzel of wurzeln) wurzel.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position && !autos.has(o) && sichtbar(o)) lauf.push(o); });
  for (const o of lauf) {
    const g = o.geometry;
    const material = [].concat(o.material)[0];
    if (material.isShaderMaterial) continue;
    const nummer = await stoff(material);
    const { art } = stoffe[nummer];
    const wie = { uv: !!stoffe[nummer].bild || art === 'boden', farbe: !!g.attributes.color && material.vertexColors };
    if (o.isInstancedMesh && o.count) {
      const zahl = new Float32Array(o.count * 10);
      const zusatz = new Float32Array(o.count * 6);
      const { build } = g.attributes;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        m4.premultiply(o.matrixWorld).decompose(ort, dreh, mass);
        zahl.set([...ort.toArray(), ...dreh.toArray(), ...mass.toArray()], i * 10);
        if (o.instanceColor) o.getColorAt(i, color); else color.setRGB(1, 1, 1);
        zusatz.set([color.r, color.g, color.b, build ? build.getX(i) : 0, build ? build.getY(i) : 0, build ? build.getZ(i) : 0], i * 6);
      }
      netze.push({ stoff: nummer, ...schreibe(topf, [{ geometry: g }], wie), anzahl: o.count, lagen: topf.dazu(zahl), zusatz: topf.dazu(zusatz) });
      continue;
    }
    // Einzelne Teile je Stoff und Gegend zusammenfassen
    if (!g.boundingSphere) g.computeBoundingSphere();
    ort.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const gross = g.boundingSphere.radius > 150;
    const key = gross ? o.uuid : [nummer, wie.uv, wie.farbe, Math.floor(ort.x / 250), Math.floor(ort.z / 250)].join();
    if (!einzeln.has(key)) einzeln.set(key, { nummer, wie, teile: [] });
    einzeln.get(key).teile.push({ geometry: g, matrix: o.matrixWorld.clone() });
  }
  for (const { nummer, wie, teile } of einzeln.values()) netze.push({ stoff: nummer, ...schreibe(topf, teile, wie), anzahl: 0 });

  // Autos: je Typ ein Netz, dazu die Spuren
  const typen = [];
  for (const f of traffic.fleets) typen.push({ stoff: await stoff(f.material), ...schreibe(topf, [{ geometry: f.geometry }], { uv: true }) });
  const spuren = traffic.lanes.map(l => ({ x0: l.x0, lang: l.span, z: l.z, weg: l.way, tempo: rund(l.speed), autos: l.drivers.map(c => [c.kind, rund(c.s, 100), rund(c.half.x, 100), rund(c.low, 100)]) }));

  // ---------- Kollision ----------
  const oben = world.boxes.filter(b => b.top > -5);
  const runde = world.towers.filter(t => t.top > -5);
  const kasten = new Float32Array(oben.flatMap(b => [b.x, b.z, b.angle ?? 0, b.hx, b.hz, b.bottom, b.top]));
  const tuerme = new Float32Array(runde.flatMap(t => [t.x, t.z, t.radius, t.foot ?? t.radius, t.tip ?? t.radius, t.base, t.top, t.sides ?? 0]));
  const koerper = world.solids.filter(s => s.top > -5).map(s => ({ x: rund(s.x), z: rund(s.z), weite: rund(s.reach), unten: rund(s.bottom), oben: rund(s.top), loch: s.rings[0].hole ?? 0, ringe: s.rings.map(r => [rund(r.y), ...r.points.flat().map(n => rund(n, 1000))]) }));
  // Höhen in einem Raster von einem Meter, in Zentimetern
  const raster = { x0: -940, z0: -910, nx: 1881, nz: 1601 };
  const hoehen = new Int16Array(raster.nx * raster.nz);
  for (let z = 0; z < raster.nz; z++) for (let x = 0; x < raster.nx; x++) hoehen[z * raster.nx + x] = Math.round(Math.max(-300, Math.min(300, city.landHeight(raster.x0 + x, raster.z0 + z))) * 100);

  const stadt = {
    stoffe, netze, autos: { typen, spuren }, raster: { ...raster, ort: topf.dazu(hoehen) },
    kasten: { anzahl: oben.length, ort: topf.dazu(kasten) }, tuerme: { anzahl: runde.length, ort: topf.dazu(tuerme) }, koerper,
    grenzen: city.BOUNDS, decke: world.ceiling, start: { x: -209.5, z: -118 }, ringe: city.COURSE, orte: city.PLACES,
  };
  await ablegen('stadt.bin', await base64(topf.alles()), false);
  await ablegen('stadt.json', await base64(text(stadt)), true);

  // ---------- Anzüge ----------
  const anzuege = [];
  const gelenke = { rumpf: player.body, taille: player.waist, kopf: player.head, maske: player.maskHinge };
  for (const i of [0, 1]) Object.assign(gelenke, { ['schulter' + i]: player.arms[i].shoulder, ['ellbogen' + i]: player.arms[i].elbow, ['huefte' + i]: player.legs[i].hip, ['knie' + i]: player.legs[i].knee, ['fuss' + i]: player.legs[i].ankle });
  const namen = new Map(Object.entries(gelenke).map(([name, o]) => [o, name]));
  const stoffStadt = stoffe.length;
  for (let nummer = 0; nummer < SUITS.length; nummer++) {
    const suit = SUITS[nummer];
    player.suited = true;
    player.suitUp = null;
    player.maskOpen = false;
    player.mask.x = player.mask.v = 0;
    player.setSuit(nummer);
    player.heading = 0;
    player.velocity.set(0, 0, 0);
    player.flying = false;
    player.fuse = player.power = 0;
    player.animate(0.016, { forward: 0, right: 0, up: 0, boost: false }, { yaw: 0, pitch: 0 });
    player.group.updateMatrixWorld(true);
    const flammen = new Set(player.flames);
    const struts = new Set(player.struts.flatMap(s => [s.sleeve, s.rod]));
    const gruppen = new Map();
    const duesen = [];
    const sammle = (o, gelenk) => {
      if (flammen.has(o)) {
        if (!player.fits(o.userData)) return;
        const lokal = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(gelenke[gelenk].matrixWorld.clone().invert());
        duesen.push({ gelenk, ort: lokal.toArray().map(n => rund(n)), radius: rund(o.children[1].scale.x) });
        return;
      }
      if (!o.visible || o === player.rocket || o === player.tag || struts.has(o)) return;
      gelenk = namen.get(o) ?? gelenk;
      if (o.isMesh && o.geometry?.attributes?.position?.count && !o.isSprite && !o.material.isShaderMaterial && o.material.blending !== THREE.AdditiveBlending) {
        const key = `${gelenk}|${o.material.uuid}`;
        if (!gruppen.has(key)) gruppen.set(key, { gelenk, material: o.material, teile: [] });
        gruppen.get(key).teile.push({ geometry: o.geometry, matrix: gelenke[gelenk].matrixWorld.clone().invert().multiply(o.matrixWorld) });
      }
      for (const c of o.children) sammle(c, gelenk);
    };
    sammle(player.body, 'rumpf');
    const topf2 = new Topf();
    const teile = [];
    for (const { gelenk, material, teile: liste } of gruppen.values()) {
      const s = { farbe: (material.color ?? new THREE.Color(1, 1, 1)).toArray().map(n => rund(n)), metall: rund(material.metalness ?? 0), rau: rund(material.roughness ?? 1), glanz: rund(material.clearcoat ?? 0), leuchtet: !!material.isMeshBasicMaterial };
      teile.push({ gelenk, stoff: s, ...schreibe(topf2, liste) });
    }
    const ruhe = {};
    for (const [name, o] of Object.entries(gelenke)) ruhe[name] = { eltern: name === 'rumpf' ? null : namen.get(o.parent) ?? null, ort: o.position.toArray().map(n => rund(n)), mass: o.scale.toArray().map(n => rund(n)) };
    const datei = `anzug_${suit.id}.bin`;
    await ablegen(datei, await base64(topf2.alles()), false);
    anzuege.push({
      id: suit.id, name: suit.name, notiz: suit.note, datei, glut: new THREE.Color(suit.glow).toArray().map(n => rund(n)), lack: new THREE.Color(suit.armor).toArray().map(n => rund(n)),
      groesse: suit.size ?? 1, schweben: suit.hover ?? 'hover', anziehen: !!suit.tuck, sohlen: !!suit.soles, buckel: suit.stoop ?? 0, spreizen: suit.spread ?? [0, 0],
      stand: rund(player.stance), werte: player.tuning, gelenke: ruhe, duesen, teile,
    });
  }
  await ablegen('anzuege.json', await base64(text(anzuege)), true);
  const arten = {};
  for (const n of netze) { const a = stoffe[n.stoff].art; (arten[a] ??= [0, 0, 0]); arten[a][0]++; arten[a][1] += n.anzahl; arten[a][2] += n.dreiecke * Math.max(1, n.anzahl); }
  return { stoffe: stoffStadt, netze: netze.length, arten, typen: typen.length, spuren: spuren.length, bilder, waisen: anzuege.filter(a => Object.entries(a.gelenke).some(([n, g]) => n !== 'rumpf' && !g.eltern)).map(a => a.id), duesen: anzuege[21].duesen, gelenke: anzuege[21].gelenke, dreiecke: anzuege.map(a => [a.id, a.teile.length, a.teile.reduce((s, t) => s + t.dreiecke, 0)].join(' ')) };
});
console.log(JSON.stringify(bericht, null, 1).replace(/\n\s+(?=[\d\-\]"])/g, ' '));
console.log(groessen);
await browser.close();
server.close();
process.exit(0);
