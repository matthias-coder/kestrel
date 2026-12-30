// Zwei Spieler im selben Raum, jeder in einem eigenen Fenster.
// Ohne weitere Angaben ersetzt ein BroadcastChannel die Verbindung. PEER_DIR=/ordner/mit/node_modules nimmt PeerJS und
// einen eigenen Vermittler (npm i peerjs@1.5.4 peer@1.0.2), die Fenster verbinden sich dann wirklich über WebRTC. THREE_FILE wie in smoke.mjs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { THREE_FILE, PEER_DIR } = process.env;
const server = createServer(async (request, response) => {
  let path = normalize(new URL(request.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(ROOT, path));
    response.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));

const fake = () => {
  class Emitter {
    handlers = {};
    on(type, handler) { (this.handlers[type] ??= []).push(handler); }
    fire(type, value) { for (const handler of this.handlers[type] ?? []) handler(value); }
  }
  class Link extends Emitter {
    constructor(name) {
      super();
      this.wire = new BroadcastChannel(name);
      this.wire.onmessage = ({ data }) => { if (data.bye) this.end(); else this.fire('data', data.text === undefined ? undefined : JSON.parse(data.text)); };
    }
    send(message) { this.wire.postMessage({ text: JSON.stringify(message) }); }
    close() { if (this.open) { this.wire.postMessage({ bye: true }); this.end(); } }
    end() { this.open = false; this.fire('close'); setTimeout(() => this.wire.close(), 50); }
  }
  window.Peer = class extends Emitter {
    links = [];
    constructor(id = crypto.randomUUID()) {
      super();
      this.id = id;
      this.wire = new BroadcastChannel(id);
      this.wire.onmessage = ({ data }) => {
        const link = new Link(`${data}-b`);
        const out = new BroadcastChannel(`${data}-a`);
        link.send = message => out.postMessage({ text: JSON.stringify(message) });
        link.close = () => { if (link.open) { out.postMessage({ bye: true }); link.end(); } };
        link.open = true;
        this.links.push(link);
        this.fire('connection', link);
        out.postMessage({ text: '{"k":"offen"}' });
      };
      setTimeout(() => { this.open = true; this.fire('open', id); });
    }
    connect(id) {
      const name = crypto.randomUUID();
      const link = new Link(`${name}-a`);
      const out = new BroadcastChannel(`${name}-b`);
      link.send = message => out.postMessage({ text: JSON.stringify(message) });
      link.close = () => { if (link.open) { out.postMessage({ bye: true }); link.end(); } };
      const { fire } = link;
      link.fire = (type, value) => { if (value?.k === 'offen') { link.open = true; fire.call(link, 'open'); } else fire.call(link, type, value); };
      this.links.push(link);
      new BroadcastChannel(id).postMessage(name);
      return link;
    }
    destroy() { this.destroyed = true; this.links.forEach(link => link.close()); this.wire.close(); }
  };
};

let library = `(${fake})();`;
if (PEER_DIR) {
  const { PeerServer } = createRequire(join(PEER_DIR, 'x.js'))('peer');
  const port = await new Promise(done => { const free = createServer().listen(0, '127.0.0.1', () => { const { port: p } = free.address(); free.close(() => done(p)); }); });
  await new Promise(done => PeerServer({ port, host: '127.0.0.1', path: '/' }, done));
  library = `${await readFile(join(PEER_DIR, 'node_modules/peerjs/dist/peerjs.min.js'), 'utf8')}
  { const Real = window.Peer; window.Peer = class extends Real { constructor(id) { super(id, { host: '127.0.0.1', port: ${port}, path: '/', config: { iceServers: [] } }); } }; }`;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
if (THREE_FILE) {
  const body = await readFile(THREE_FILE);
  await context.route('https://cdn.jsdelivr.net/npm/three@**', route => route.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
}
await context.route('https://cdn.jsdelivr.net/npm/peerjs@**', route => route.fulfill({ body: library, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
await context.addInitScript(() => {
  Object.defineProperty(HTMLScriptElement.prototype, 'integrity', { set() {} }); // hier kommt bewusst eine andere Datei
  window.requestAnimationFrame = () => 0;
  Element.prototype.requestPointerLock = () => Promise.resolve();
});

const problems = [];
const enter = async name => {
  const page = await context.newPage();
  page.on('pageerror', error => problems.push(`${name}: ${error.message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/beta/`);
  await page.waitForFunction(() => window.game, null, { timeout: 90000, polling: 200 });
  await page.addStyleTag({ content: 'canvas { display: none !important; }' });
  await page.evaluate(name => {
    document.querySelector('#startButton').click();
    document.querySelector('#pilotName').value = name;
    const { game } = window;
    const { player, progress, applyProgress, world, missions, crew, squad } = game;
    window.wait = ms => new Promise(done => setTimeout(done, ms));
    window.until = async (test, ms = 4000) => { for (let t = 0; t < ms; t += 40) { if (test()) return true; await wait(40); } return false; };
    window.mate = () => crew.list[0];
    window.same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b) || a;
    // hoch über der Stadt, stehend in der Luft
    window.place = (x, ...skills) => {
      if (skills.length) { progress.reset(); progress.xp = 16500; for (const id of skills) if (!progress.buy(id)) throw new Error(id); applyProgress(); }
      if (!player.suited) player.finishSuitUp();
      world.setUnderground(false);
      player.position.set(x, 300, 0);
      player.velocity.set(0, 0, 0);
      player.flying = true;
      player.energy = 100;
      player.vigor.reset();
      game.deck.reset();
      game.ults.stop();
      game.look.yaw = game.look.pitch = 0;
      squad.setLevel(1);
      squad.reset();
      missions.bolts.forEach(b => { b.life = 0; });
    };
    // So viel Integrität kostet eine Salve aus 40 m
    window.salvo = () => {
      const from = player.position.clone();
      from.z -= 40;
      from.y += 1.1;
      player.vigor.reset();
      for (let i = 0; i < 6; i++) missions.bolt(from, { speed: 80, lead: 0, reach: 1.7 });
      for (let i = 0; i < 40; i++) missions.updateBolts(0.02);
      return 100 - player.vigor.value;
    };
    window.ult = id => { game.ults.pick(id); game.ults.charge = 100; return game.ults.use(); };
    setInterval(() => game.step(0.05), 50);
  }, name);
  return page;
};

let failed = 0;
const check = async (name, fn) => {
  const result = await fn().catch(error => error.message.split('\n')[0]);
  const trouble = problems.splice(0);
  const ok = result === true && !trouble.length;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FEHLT'} ${name}${ok ? '' : ` → ${JSON.stringify(result)} ${trouble.join(' | ')}`}`);
};
const wait2 = ms => new Promise(done => setTimeout(done, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || a;

const [ada, ben] = await Promise.all([enter('Ada'), enter('Ben')]);
const POWERS = [['swarm8', 'nova', 'chain', 'meteor', 'unibeam'], ['dash2', 'slow', 'slowfree', 'phase', 'timestop'], ['core', 'corefix', 'magnet', 'nanites', 'buddy', 'shield']].flat();
const meet = async (distance = 8) => {
  await Promise.all([ada.evaluate(skills => place(0, ...skills), POWERS), ben.evaluate(x => place(x, 'dash2'), distance)]);
  await ben.evaluate(() => until(() => mate() && Math.abs(mate().position.x) < 1 && mate().position.y > 250 && mate().group.visible));
};

await check('Ben tritt Adas Raum bei', async () => {
  const code = await ada.evaluate(async () => { document.querySelector('#roomCreate').click(); await until(() => game.room.online, 9000); return game.room.code; });
  await ben.evaluate(async text => { document.querySelector('#roomCode').value = text; document.querySelector('#roomJoin').requestSubmit(); await until(() => mate(), 15000); }, code);
  await ada.evaluate(() => until(() => mate()));
  return same([await ada.evaluate(() => mate()?.name), await ben.evaluate(() => mate()?.name)], ['Ben', 'Ada']);
});

await check('Nano-Schild schützt den Freund darin, nicht den weit weg', async () => {
  await meet();
  const open = await ben.evaluate(() => salvo());
  const used = await ada.evaluate(() => ult('shield'));
  const inside = await ben.evaluate(async () => [await until(() => mate().dome?.group.visible), salvo()]);
  await ben.evaluate(() => { place(70); return wait(150); });
  const outside = await ben.evaluate(() => [mate().dome.group.visible, salvo() > 0]);
  await ada.evaluate(() => game.ults.stop());
  const over = await ben.evaluate(async () => { await until(() => !mate().dome.group.visible); place(8); return [mate().dome.group.visible, salvo() > 0]; });
  return same([open > 0, used, inside, outside, over], [true, true, [true, 0], [true, true], [false, true]]);
});

await check('Der Schild hält beim Freund die ganzen acht Sekunden', async () => {
  await meet();
  await ada.evaluate(() => ult('shield'));
  return ben.evaluate(async () => {
    if (!await until(() => mate().dome.group.visible)) return 'nicht zu sehen';
    const start = performance.now();
    while (mate().dome.group.visible && performance.now() - start < 12000) await wait(20);
    const time = (performance.now() - start) / 1000;
    return (time > 7 && time < 10.5) || time;
  });
});

await check('Unibeam: Freund sieht den Strahl mitschwenken und enden', async () => {
  await meet();
  await ada.evaluate(() => ult('unibeam'));
  const first = await ben.evaluate(async () => { const seen = await until(() => mate().beam?.group.visible); await wait(500); return [seen, ...mate().beamWay.toArray()]; });
  await ada.evaluate(() => { game.look.yaw = Math.PI / 2; });
  const later = await ben.evaluate(async () => { await wait(900); return mate().beamWay.toArray(); });
  await ada.evaluate(() => game.ults.stop());
  const gone = await ben.evaluate(() => until(() => !mate().beam.group.visible, 1500));
  return (first[0] && first[3] < -0.9 && later[0] < -0.9 && gone) || [first, later, gone];
});

await check('Naniten reparieren den Freund bis 20 Meter', async () => {
  const run = async distance => {
    await meet(distance);
    await ben.evaluate(() => { game.player.vigor.value = 20; game.player.vigor.rest = 60; });
    await ada.evaluate(() => { game.player.suit.abilities = ['nanites', null, null]; game.deck.use(0, game.player.velocity.clone().set(0, 0, -1)); });
    return ben.evaluate(async () => { await wait(500); game.player.vigor.rest = 60; await until(() => !game.deck.aid, 9000); return Math.round(game.player.vigor.value); });
  };
  return same([await run(8), await run(40)], [70, 20]);
});

await check('Timestop hält nur die Welt des Zünders an', async () => {
  await meet();
  await ada.evaluate(() => ult('timestop'));
  const drones = page => page.evaluate(async () => { const read = () => JSON.stringify(game.world.drones.map(d => d.group.position.x)); const before = read(); await wait(500); return before !== read(); });
  const moving = await Promise.all([drones(ada), drones(ben)]);
  const seen = await ben.evaluate(() => [mate().runs('timestop'), game.ults.frozen, document.body.classList.contains('timestop')]);
  await ada.evaluate(() => game.ults.stop());
  return same([moving, seen], [[false, true], [true, false, false]]);
});

await check('Tod: Freund sieht die Figur verschwinden und wiederkommen, die Kuppel endet', async () => {
  await meet();
  await ada.evaluate(() => ult('shield'));
  await ben.evaluate(() => until(() => mate().dome.group.visible));
  await ada.evaluate(() => game.player.vigor.hit(999));
  const gone = await ben.evaluate(async () => [await until(() => !mate().group.visible), mate().dome.group.visible, salvo() > 0]);
  await ada.evaluate(async () => { await until(() => !game.player.dead, 6000); place(0); });
  const back = await ben.evaluate(() => until(() => mate().group.visible));
  return same([gone, back], [[true, false, true], true]);
});

await check('Absturz ohne Anzug: Freund sieht die Figur verschwinden', async () => {
  await meet();
  await ada.evaluate(() => { const { player } = game; player.suited = false; player.flying = false; player.position.y = 60; player.peak = 300; player.velocity.y = -50; });
  const gone = await ben.evaluate(() => until(() => !mate().group.visible, 6000));
  await ada.evaluate(async () => { await until(() => !game.player.dead, 6000); place(0); });
  return same([gone, await ben.evaluate(() => until(() => mate().group.visible))], [true, true]);
});

await check('Freund sieht den eigenen Charakter', async () => {
  await ada.evaluate(async () => {
    game.wardrobe.show(game.player.character);
    game.wardrobe.character.figur = 'frau';
    game.wardrobe.character.kopf = 'hut';
    game.wardrobe.changed('.foot button');
    game.wardrobe.close();
  });
  return ben.evaluate(() => until(() => mate().player?.character?.kopf === 'hut' || mate().character?.kopf === 'hut'));
});

await check('Falsche Nachrichten bewirken nichts', () => ada.evaluate(async () => {
  const { room, crew } = game;
  const [id] = crew.mates.keys();
  const now = performance.now();
  const bad = [['shield'], ['shield', now, 0, 0, 0, 0, 0, 0, NaN], ['shield', now, 0, 0, 0, 0, 0, 0, '1'], ['quatsch', now, 0, 0, 0, 0, 0, 0, 1], ['constructor', now, 0, 0, 0, 0, 0, 0, 1], ['unibeam', now, 0, 0, 0, 0, 0, 1e99, 1]];
  const results = bad.map(e => room.receive(id, { k: 'e', e }));
  return results.every(r => r === false) || results;
}));

await check('Konsole: Spieler registrieren, freischalten, entziehen', async () => {
  await meet();
  // Beide Fenster teilen sich den Speicher, Ben braucht deshalb eine eigene Kennung
  const fresh = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const owner = await ada.evaluate(async () => { const { pass } = game; await pass.ready; pass.owner = pass.key; await pass.check(); return pass.key; });
  await ben.evaluate(`(async () => { const { pass } = game; await pass.ready; pass.owner = ${JSON.stringify(owner)}; await pass.use(await (${fresh})()); pass.show(); pass.show(); })()`);
  const listed = await ada.evaluate(async () => { await until(() => game.pass.known.length); await wait(200); return game.pass.known.map(p => [p.name, p.allowed]); });
  const row = await ada.evaluate(() => {
    const { konsole } = game;
    konsole.show();
    const count = () => konsole.list.querySelectorAll('button').length;
    const seen = [count()];
    for (const word of ['BEN', 'xyz', '']) { konsole.search.value = word; konsole.search.dispatchEvent(new Event('input')); seen.push(count()); }
    return seen;
  });
  const before = await ben.evaluate(() => { game.konsole.run('gott'); return game.pass.allowed; });
  await ada.evaluate(() => game.konsole.list.querySelector('button').click());
  const given = await ben.evaluate(() => until(() => game.pass.allowed));
  // Sperrliste schlägt eine gültige Freigabe
  const blocked = await ben.evaluate(async () => {
    const { pass } = game;
    pass.blocked = [pass.key.slice(-6)];
    await pass.check();
    const shut = !pass.allowed;
    pass.blocked = [];
    await pass.check();
    return [shut, pass.allowed];
  });
  // Fremde Unterschrift und wiederholte alte Freigabe
  const forged = await ben.evaluate(`(async () => {
    const { pass } = game;
    window.old = JSON.parse(localStorage.getItem('kestrel-beta-dev-freigabe'));
    return pass.genuine({ ...old, at: old.at + 1 });
  })()`);
  await ada.evaluate(() => game.konsole.list.querySelector('button').click());
  const taken = await ben.evaluate(() => until(() => !game.pass.allowed));
  const replay = await ben.evaluate(async () => { await game.pass.receive(0, 'Ada', { k: 'grant', ...old }); return game.pass.allowed; });
  await ada.evaluate(() => game.konsole.close());
  return same([listed, row, before, given, blocked, forged, taken, replay], [[['Ben', false]], [1, 1, 0, 1], false, true, [true, true], false, true, false]);
});

// ---------- Sentry und Void beim Freund ----------

const might = form => ada.evaluate(f => { game.dev.might(f); game.squad.reset(); game.world.drones.forEach((d, i) => { game.squad.renew(d); d.hp = 60; d.mode = 'return'; d.group.position.copy(game.player.position).add({ x: i * 4 - 18, y: 2, z: -35 }); }); }, form);
const press = code => ada.evaluate(c => { game.hero.clock.reset(); dispatchEvent(new KeyboardEvent('keydown', { code: c, cancelable: true })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); }, code);

await check('Sentry: Freund sieht Gestalt, Umhang und Namensschild statt eines Anzugs', async () => {
  await meet();
  await might('gold');
  return ben.evaluate(async () => {
    const seen = await until(() => mate().hero?.on);
    const m = mate();
    let armor = 0;
    m.waist.traverse(o => { if (o.isMesh && o.visible && o.layers.mask & 1 && o.material === m.armor) armor++; });
    return same2([seen, m.hero.form, m.suit.name, m.hero.held.shown, m.hero.held.cape.group.visible, m.tag.layers.mask, armor], [true, 'gold', 'Sentry', true, true, 1, 0]);
  });
});

await check('Sentry: Freund sieht Lichtdoppel, Speere, Ansturm und Supernova', async () => {
  const out = [];
  await press('Digit2');
  out.push(await ben.evaluate(() => until(() => mate().hero.doubles.list.length === 6 && mate().hero.doubles.ghosts.ghosts.some(g => g.group.visible))));
  await press('Digit3');
  out.push(await ben.evaluate(() => until(() => mate().hero.spears.items.some(i => i.group.visible))));
  await press('Digit1');
  out.push(await ben.evaluate(() => until(() => mate().hero.dash)));
  await wait2(1500);
  await press('KeyX');
  out.push(await ben.evaluate(() => until(() => mate().hero.cine && mate().hero.sun.mesh.visible)));
  out.push(await ben.evaluate(() => until(() => !mate().hero.cine && !mate().act, 9000)));
  return same(out, [true, true, true, true, true]);
});

await check('Void: Freund sieht Verwandlung, Griff, Ranken, Nebel, Entzug und die Nacht, danach ist es hell wie vorher', async () => {
  await ada.evaluate(() => game.hero.leave(true));
  await meet();
  const day = await ben.evaluate(() => { const { sun, scene } = game.world; window.day = () => [sun.intensity, scene.fog.near, scene.fog.far]; window.bright = JSON.stringify(day()); return true; });
  await might('gold');
  await ben.evaluate(() => until(() => mate().hero.on));
  await press('Tab');
  const out = [day, await ben.evaluate(() => until(() => mate().hero.cine)), await ben.evaluate(() => until(() => mate().hero.form === 'void' && !mate().hero.cine, 6000))];
  await ada.evaluate(() => { game.hero.attack(); });
  out.push(await ben.evaluate(() => until(() => mate().hero.tendrils.items.some(i => i.life > 0) && mate().hero.grips.pools.some(p => p.mesh.visible))));
  await press('Digit1');
  out.push(await ben.evaluate(() => until(() => mate().hero.has('ranken'))));
  await press('Digit2');
  out.push(await ben.evaluate(() => until(() => mate().hero.has('nebel'))));
  await might('void');
  await ben.evaluate(() => until(() => !mate().hero.jobs.length));
  await press('Digit3');
  out.push(await ben.evaluate(() => until(() => mate().hero.has('entzug'))));
  await press('KeyX');
  out.push(await ben.evaluate(() => until(() => game.world.nights.depth > 0.5 && game.world.sun.intensity < JSON.parse(bright)[0], 6000)));
  await ada.evaluate(() => game.hero.quit());
  out.push(await ben.evaluate(() => until(() => JSON.stringify(day()) === bright && !mate().hero.jobs.length, 5000)));
  return same(out, Array(9).fill(true));
});

await check('Sentry abgelegt: Freund sieht den Charakter ohne Anzug', async () => {
  await ada.evaluate(() => game.dev.might('aus'));
  const seen = await ben.evaluate(async () => [await until(() => !mate().hero.on && !mate().suited), mate().persona, mate().hero.held.shown]);
  return same([seen, await ada.evaluate(() => [game.player.suited, game.player.flying])], [[true, null, false], [false, false]]);
});

await check('Falsche Kräfte bewirken nichts', () => ada.evaluate(() => {
  const { room, crew } = game;
  const [id] = crew.mates.keys();
  const head = Array(12).fill(0);
  const bad = [['doppel'], ['quatsch', ...head], ['doppel', ...head, 1], ['doppel', ...head, 1, 2, 3, 4, NaN, 1], ['doppel', ...head, ...Array(78).fill(1)]];
  const results = bad.map(h => room.receive(id, { k: 'h', h }));
  return results.every(r => r === false) || results;
}));

await check('Gegangen: Kuppel und Strahl bleiben nicht zurück', async () => {
  await meet();
  await ada.evaluate(() => ult('shield'));
  const shown = await ben.evaluate(async () => { const seen = await until(() => mate().dome.group.visible); window.dome = mate().dome.group; return seen; });
  await ada.evaluate(() => game.room.leave());
  const after = await ben.evaluate(async () => [await until(() => !game.crew.list.length), dome.parent === null, game.crew.domes.length, salvo() > 0]);
  return same([shown, after], [true, [true, true, 0, true]]);
});

await browser.close();
server.close();
console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : 'Alles in Ordnung');
process.exit(failed ? 1 : 0);
