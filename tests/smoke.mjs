// Spielt die Beta in einem echten Browser durch.
// THREE_FILE=/pfad/three.module.js nimmt eine lokale Three.js-Datei statt des CDN, SHOTS=/ordner SIZE=1920x1080 legt stattdessen Bilder ab.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const { THREE_FILE, SHOTS, SIZE = '1280x720' } = process.env;

const server = createServer(async (request, response) => {
  let path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(ROOT, path));
    response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1000, height: 640 } });
if (THREE_FILE) {
  const body = await readFile(THREE_FILE);
  await context.route('https://cdn.jsdelivr.net/npm/three@**', route => route.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
}
const page = await context.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('pageerror', error => problems.push(`Fehler: ${error.message}`));
page.on('console', message => { if (message.type() === 'error' && !message.location().url.endsWith('favicon.ico')) problems.push(`Konsole: ${message.text()}`); });

let failed = 0;
const report = (name, result) => {
  const trouble = problems.splice(0);
  const ok = result === true && !trouble.length;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FEHLT'} ${name}${ok ? '' : ` → ${JSON.stringify(result)} ${trouble.join(' | ')}`}`);
};
// fn läuft im Spiel und liefert true oder das, was stattdessen herauskam
const check = async (name, fn, arg) => report(name, await page.evaluate(fn, arg).catch(error => error.message.split('\n')[0]));
const step = async (name, fn) => report(name, await fn().catch(error => error.message.split('\n')[0]));

// Nach jedem Laden: Spiel starten und Werkzeuge für die Prüfungen bereitlegen
async function open() {
  await page.goto(`http://127.0.0.1:${server.address().port}/beta/`);
  await page.waitForFunction(() => window.game);
  if (!SHOTS) await page.addStyleTag({ content: 'body > canvas, #hud canvas { display: none !important; }' }); // Zusammensetzen ohne Grafikkarte ist langsam
  await page.evaluate(() => document.querySelector('#startButton').click());
  await page.evaluate(() => {
    // Ausgangslage: Level 30, nur diese Skills, Anzug an, hoch über der Stadt
    window.fresh = (...skills) => {
      const { progress, player, deck, world, applyProgress } = game;
      progress.reset();
      progress.xp = 13050;
      for (const id of skills) if (!progress.buy(id)) throw new Error(`${id} nicht kaufbar`);
      applyProgress();
      deck.reset();
      if (!player.suited) player.finishSuitUp();
      world.setUnderground(false);
      player.position.set(0, 400, 0);
      player.velocity.set(0, 0, 0);
      player.flying = true;
      player.energy = 100;
      player.exhausted = false;
      for (const drone of world.drones) { drone.respawn = 0; drone.group.visible = true; }
    };
    window.ahead = player => player.velocity.clone().set(0, 0, -1);
    window.bind = (...ids) => { game.player.suit.abilities = [ids[0] ?? null, ids[1] ?? null, ids[2] ?? null]; };
    window.press = (code, extra = {}) => { dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
    window.text = selector => document.querySelector(selector).textContent;
    window.beginner = () => { fresh(); game.progress.xp = 0; game.applyProgress(); };
    window.SAVE = 'kestrel-beta-skills-v1';
    window.same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || a;
  });
}

await context.addInitScript(() => {
  // Ohne Grafikkarte dauert jedes Bild lange: Bilder gibt es nur auf Bestellung mit drawFrames(n)
  const waiting = [];
  window.requestAnimationFrame = callback => waiting.push(callback);
  window.drawFrames = count => { for (let i = 0; i < count; i++) for (const callback of waiting.splice(0)) callback(performance.now()); };
  if (localStorage.getItem('kestrel-beta-mods-v1') === null) localStorage.setItem('kestrel-beta-mods-v1', JSON.stringify([{}, { abilities: ['nova', 'core'] }]));
});
await open();

// ---------- Bilder: eigener Lauf ohne Prüfungen ----------

if (SHOTS) {
  const [width, height] = SIZE.split('x').map(Number);
  const shot = async (name, prepare) => {
    await page.evaluate(prepare);
    await page.screenshot({ timeout: 40000, path: join(SHOTS, `${name}-${width}.png`) });
  };
  await page.setViewportSize({ width, height });
  // Zuerst der Baum ohne die Stadt dahinter, das geht schnell
  await shot('baum', () => {
    for (const canvas of document.querySelectorAll('body > canvas')) canvas.style.display = 'none';
    fresh('swarm8', 'nova', 'nova90', 'dash2', 'core', 'magnet');
    game.progress.xp = 2700;
    press('KeyT');
    document.querySelector('#skilltree [data-id="nova"]').click();
  });
  await shot('flug', () => {
    game.skilltree.close();
    for (const canvas of document.querySelectorAll('body > canvas')) canvas.style.display = '';
    fresh('dash2', 'core');
    game.progress.xp = 4000;
    bind('dash', 'swarm', null);
    game.player.position.set(-60, 90, 60);
    drawFrames(1);
  });
  await shot('helm', () => { press('KeyV'); drawFrames(1); });
  await browser.close();
  process.exit(problems.length ? 1 : 0);
}

// ---------- Fähigkeiten, Buffs, Passive ----------

await check('alter Stand: Gesperrtes ist weg', () => same(game.player.mods[1].abilities, ['dash', 'swarm', null]));

await check('alter Stand ist auch im Speicher bereinigt', () => same(JSON.parse(localStorage.getItem('kestrel-beta-mods-v1'))[1].abilities, ['dash', 'swarm', null]));

await check('Suchpulse: fünf, mit Großem Schwarm acht', () => {
  const count = (...skills) => {
    fresh(...skills);
    bind('swarm');
    game.player.position.copy(game.world.drones[0].group.position);
    game.deck.use(0, ahead(game.player));
    return game.deck.missiles.filter(m => m.life > 0).length;
  };
  return same([count(), count('swarm8')], [5, 8]);
});

await check('Stoßwelle: 80 Meter nur mit Weiter Welle', () => {
  const survives = (...skills) => {
    fresh('nova', ...skills);
    bind('nova');
    const drone = game.world.drones[0];
    game.player.position.copy(drone.group.position);
    game.player.position.y += 80;
    game.deck.use(0, ahead(game.player));
    return drone.respawn <= 0;
  };
  return same([survives(), survives('nova90')], [true, false]);
});

await check('Sprungschub: Ladungen', () => {
  const uses = (...skills) => {
    fresh(...skills);
    bind('dash');
    return [0, 1, 2].map(() => { game.player.energy = 100; return game.deck.use(0, ahead(game.player)); });
  };
  return same([uses(), uses('dash2')], [[true, false, false], [true, true, false]]);
});

await check('Sprungschub: Ladungen kommen einzeln zurück', () => {
  fresh('dash2');
  bind('dash');
  const { deck, player } = game;
  const seen = [deck.status(0).charges];
  deck.use(0, ahead(player)); seen.push(deck.status(0).charges);
  deck.use(0, ahead(player)); seen.push(deck.status(0).charges, deck.status(0).ready);
  deck.update(4, 0); seen.push(deck.status(0).charges);
  deck.update(4, 0); seen.push(deck.status(0).charges, deck.status(0).ready);
  return same(seen, [2, 1, 0, 0, 1, 2, 1]);
});

await check('Zeitlupe: eigene Zeit nur mit Buff', () => {
  const own = (...skills) => {
    fresh('slow', ...skills);
    bind('slow');
    const before = game.deck.ownPace;
    game.deck.use(0, ahead(game.player));
    return [before, game.deck.ownPace, game.deck.timeScale];
  };
  return same([own(), own('slowfree')], [[false, false, 0.4], [false, true, 0.4]]);
});

await check('Zeitlupe: Welt langsam, Figur normal', () => {
  const run = (...skills) => {
    fresh('slow', ...skills);
    bind('slow');
    game.deck.use(0, ahead(game.player));
    const [world, own] = [game.world.time, game.player.time];
    game.step(0.05);
    return [game.world.time - world, game.player.time - own].map(t => Math.round(t * 1000));
  };
  return same([run(), run('slowfree')], [[20, 20], [20, 50]]);
});

await check('Ringenergie', () => {
  const energy = (...skills) => {
    fresh('core', 'magnet', ...skills);
    game.world.resetCourse();
    game.player.position.copy(game.world.targetRing.position);
    game.player.energy = 50;
    game.step(0);
    return game.player.energy;
  };
  return same([energy(), energy('magnetfuel')], [50, 75]);
});

await check('Passive, auch nach Anzugwechsel', () => {
  fresh();
  const read = () => ['boostDrain', 'hyperDrain', 'recharge'].map(key => game.player.tuning[key]);
  const before = read();
  fresh('dash2', 'thrust', 'core', 'charge');
  game.player.setSuit(1);
  game.player.setSuit(0);
  const factors = read().map((value, i) => Math.round(value / before[i] * 100) / 100);
  return same(factors, [0.7, 0.7, 1.4]);
});

await check('Schwere Pulse treffen doppelt', () => {
  const damage = (...skills) => {
    fresh(...skills);
    const { missions, player } = game;
    const at = player.position.clone();
    at.z -= 6;
    const foe = missions.foe({ hp: 10, radius: 3, range: 90, lift: 0, at, beaten() {} });
    at.y += 1.4;
    player.cooldown = 0;
    player.shoot(at);
    player.updateShots(0.1);
    missions.foes.length = 0;
    return 10 - foe.hp;
  };
  return same([damage(), damage('swarm8', 'pulse')], [1, 2]);
});

await check('Zurücksetzen beendet laufende Wirkungen', () => {
  fresh('core', 'magnet');
  game.player.mods[0].abilities = ['dash', 'swarm', 'magnet'];
  game.applyProgress();
  game.deck.use(2, ahead(game.player));
  game.deck.update(0, 0);
  const during = [game.deck.active.magnet > 0, game.world.ringReach];
  game.progress.reset();
  game.applyProgress();
  return same([during, game.deck.active.magnet, game.world.ringReach, game.player.suit.abilities], [[true, 3.5], 0, 1, ['dash', 'swarm', null]]);
});

// ---------- Erfahrung, dritte Taste, Anzeige ----------

await check('Aufstieg wird gemeldet und gespeichert', async () => {
  beginner();
  game.gainXp(100);
  await new Promise(done => setTimeout(done, 2300)); // die Meldung wartet einen laufenden Hinweis ab
  game.step(0);
  return same([game.progress.level, text('#toast'), JSON.parse(localStorage.getItem(SAVE)).xp, text('#level')], [2, 'Level 2: 1 Skillpunkt', 100, '2']);
});

await check('Einsätze geben Erfahrung, gescheiterte nicht', () => {
  const { missions, progress } = game;
  const run = won => {
    beginner();
    missions.refill();
    missions.accept(missions.offers.find(offer => offer.level === 2));
    missions.finish(won, 'Fertig');
    return progress.xp;
  };
  return same([run(true), run(false)], [300, 0]);
});

await check('Ringe, Runde und Späher geben Erfahrung', () => {
  const { world, player, progress } = game;
  beginner();
  world.resetCourse();
  const seen = [];
  const fly = () => { player.position.copy(world.targetRing.position); player.velocity.set(0, 0, 0); const before = progress.xp; game.step(0); seen.push(progress.xp - before); };
  while (world.nextRing < world.rings.length - 1) fly();
  fly();
  const rings = new Set(seen.slice(0, -1));
  bind('swarm');
  const drone = world.drones[0];
  player.position.set(0, 400, 0);
  const before = progress.xp;
  Object.assign(game.deck.missiles[0], { target: drone, life: 3 });
  game.deck.missiles[0].mesh.position.copy(drone.group.position);
  game.step(0);
  return same([[...rings], seen.at(-1), progress.xp - before], [[5], 50, 10]);
});

await check('Neustart lässt den Fortschritt in Ruhe', () => {
  fresh('nova');
  press('KeyR');
  return same([game.progress.xp, game.progress.has('nova')], [13050, true]);
});

await check('Taste 3: leer mit Hinweis, belegt löst sie aus', () => {
  fresh('core');
  press('Digit3');
  const hint = text('#toast');
  bind('dash', 'swarm', 'core');
  game.step(0);
  const label = text('#ability2 span');
  press('Digit3');
  return same([hint, label, game.deck.active.core > 0], ['Taste 3 ist leer', 'Kernladung', true]);
});

await check('Werkstatt: nur Freigeschaltetes, drei Tasten, Tauschen', () => {
  fresh('core');
  const { station, player } = game;
  station.tab = 'Fähigkeiten';
  station.show('Test', player.mods[0], []);
  const root = document.querySelector('#station');
  const click = id => root.querySelector(`[data-id="${id}"]`).click();
  const seen = [root.querySelectorAll('.card').length, root.querySelectorAll('.slots button').length];
  click('slot-2'); click('ability-core');
  const placed = [...player.suit.abilities];
  click('ability-dash');
  const swapped = [...player.suit.abilities];
  station.close();
  return same([seen, placed, swapped], [[3, 3], ['dash', 'swarm', 'core'], ['core', 'swarm', 'dash']]);
});

await check('Anzug-Terminal öffnet mit leerer Taste', () => {
  game.player.mods[0].abilities = ['dash', 'swarm', null];
  game.player.undress();
  press('KeyR');
  press('KeyE');
  const { open } = game.terminal;
  press('Escape');
  return open;
});

await check('Helmsicht zeichnet ohne Fehler', () => {
  fresh();
  press('KeyV');
  game.step(0.02);
  press('KeyV');
  return true;
});

// ---------- Der Baum ----------

const TREE = '#skilltree';
const setup = (...skills) => page.evaluate(list => { game.skilltree.close(); fresh(...list); }, skills);
const treeOpen = () => page.evaluate(() => game.skilltree.open);
const node = id => page.locator(`${TREE} [data-id="${id}"]`);

await check('T öffnet, T und Esc schließen, Anzeige kommt zurück', () => {
  fresh();
  const hud = document.querySelector('#hud');
  const seen = [];
  for (const code of ['KeyT', 'Escape']) {
    press('KeyT');
    seen.push(game.skilltree.open, hud.hidden);
    press(code);
    seen.push(game.skilltree.open, hud.hidden);
  }
  return same(seen, [true, true, false, false, true, true, false, false]);
});

await check('Allein steht die Welt still', () => {
  fresh();
  const run = () => { const before = game.world.time; drawFrames(2); return game.world.time - before > 0; };
  run();
  press('KeyT');
  const during = run();
  press('KeyT');
  return same([during, run()], [false, true]);
});

await check('T öffnet nichts über einem anderen Menü', () => {
  const { board, map, station, player, skilltree, lift, launch, dresser } = game;
  fresh();
  const seen = {};
  const attempt = name => { press('KeyT'); seen[name] = skilltree.open; skilltree.close(); };
  press('KeyJ'); attempt('Einsätze'); board.close();
  press('KeyK'); attempt('Karte'); map.close();
  station.show('Test', player.mods[0], []); attempt('Werkstatt'); station.close();
  press('KeyT', { ctrlKey: true }); seen.Strg = skilltree.open; skilltree.close();
  for (const [name, object] of Object.entries({ lift, launch, dresser })) {
    Object.defineProperty(object, 'active', { value: true, configurable: true, writable: true });
    attempt(name);
    delete object.active;
  }
  return Object.values(seen).some(Boolean) ? seen : true;
});

await step('24 Knoten mit Name und Zustand', async () => {
  await setup('nova');
  await page.keyboard.press('t');
  const labels = await page.locator(`${TREE} [data-id]`).evaluateAll(list => list.map(n => n.getAttribute('aria-label')));
  const wanted = ['Suchpulse, freigeschaltet', 'Weite Welle, freischaltbar', 'Schwere Pulse, gesperrt', 'Kettenblitz, kommt bald'];
  return (labels.length === 24 && wanted.every(label => labels.includes(label))) || labels;
});

await step('Kaufen per Klick und per Tastatur', async () => {
  await setup();
  await page.keyboard.press('t');
  await node('nova').click();
  await page.locator(`${TREE} .go`).click();
  await node('nova90').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  return page.evaluate(() => same([game.progress.points, JSON.parse(localStorage.getItem(SAVE)).owned.sort()], [27, ['dash', 'nova', 'nova90', 'swarm']]));
});

await step('Pfeiltasten springen zum Nachbarn', async () => {
  await setup();
  await page.keyboard.press('t');
  await node('swarm').focus();
  const seen = [];
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) {
    await page.keyboard.press(key);
    seen.push(await page.evaluate(() => document.activeElement.dataset.id));
  }
  return seen.join() === 'nova,nova90,nova,dash2,slow,dash2' || seen;
});

await step('Nicht Kaufbares nennt den Grund', async () => {
  await setup();
  await page.evaluate(() => { game.progress.xp = 0; });
  await page.keyboard.press('t');
  const seen = [];
  for (const id of ['nova', 'nova90', 'chain', 'unibeam']) {
    await node(id).click();
    seen.push([await page.locator(`${TREE} .go`).isDisabled(), await page.locator(`${TREE} .go`).textContent()]);
  }
  return JSON.stringify(seen) === JSON.stringify([[true, 'Dir fehlt 1 Punkt'], [true, 'Braucht zuerst: Stoßwelle'], [true, 'Kommt bald'], [true, 'Kommt bald']]) || seen;
});

await step('Belegen im Baum hält über das Neuladen', async () => {
  await setup('core');
  await page.evaluate(() => { game.player.mods[0].abilities = ['dash', 'swarm', null]; game.applyProgress(); game.gainXp(0); });
  await page.keyboard.press('t');
  await node('core').click();
  await page.locator(`${TREE} [data-slot="2"]`).click();
  const before = await page.evaluate(() => game.player.suit.abilities[2]);
  await open();
  const after = await page.evaluate(() => [game.player.mods[0].abilities[2], game.progress.has('core')]);
  return JSON.stringify([before, ...after]) === '["core","core",true]' || [before, after];
});

await step('Zurücksetzen fragt nach', async () => {
  await setup('core', 'magnet');
  await page.keyboard.press('t');
  const button = page.locator(`${TREE} .reset`);
  await button.click();
  const first = [await button.textContent(), await page.evaluate(() => game.progress.points)];
  await button.click();
  const second = await page.evaluate(() => [game.progress.points, game.player.suit.abilities.includes('core')]);
  await page.keyboard.press('Escape');
  return JSON.stringify([first, second]) === '[["Wirklich zurücksetzen?",27],[29,false]]' || [first, second];
});

await step('Baum und Details überlappen in keiner Fenstergröße', async () => {
  const bad = [];
  for (const [width, height] of [[820, 900], [1280, 720], [1920, 1080], [1000, 640]]) {
    await page.setViewportSize({ width, height });
    await setup();
    const clash = await page.evaluate(() => {
      press('KeyT');
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const [skill, foot] = [box('#skilltree .skill'), box('#skilltree footer')];
      return [...document.querySelectorAll('#skilltree .node')].filter(node => {
        const r = node.getBoundingClientRect();
        return [skill, foot].some(o => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top);
      }).length;
    });
    if (clash) bad.push([width, clash]);
  }
  await page.setViewportSize({ width: 1000, height: 640 });
  await setup();
  return !bad.length || bad;
});

await step('Eingabetaste gedrückt halten belegt keine Taste um', async () => {
  await setup();
  await page.evaluate(() => { game.player.mods[0].abilities = ['dash', 'swarm', null]; game.applyProgress(); });
  await page.keyboard.press('t');
  await node('nova').focus();
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter'); // ab dem zweiten Mal Wiederholung
  await page.keyboard.up('Enter');
  const held = await page.evaluate(() => [game.progress.has('nova'), ...game.player.suit.abilities]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const pressed = await page.evaluate(() => [game.progress.has('nova'), ...game.player.suit.abilities]);
  return JSON.stringify([held, pressed]) === '[[false,"dash","swarm",null],[true,"dash","swarm","nova"]]' || [held, pressed];
});

await check('Balken in der Werkstatt bleiben im Rahmen', () => {
  const { station, player } = game;
  game.skilltree.close();
  station.show('Test', player.mods[0], [{ label: 'Ausdauer', value: 1.36, text: '9.5 s' }]);
  const { width } = document.querySelector('#station .stats i').style;
  station.close();
  return same(width, '100%');
});

await check('Anzug-Terminal rechnet gekaufte Passive mit', () => {
  const sheet = (...skills) => {
    fresh(...skills);
    game.player.undress();
    press('KeyR');
    press('KeyE');
    const values = [...document.querySelectorAll('#terminal .sheet dd span')].map(node => node.textContent).join();
    press('Escape');
    return values;
  };
  const [before, after] = [sheet(), sheet('dash2', 'thrust')];
  return (before && before !== after) || [before, after];
});

await check('Punkte werden nur angepriesen, wenn es etwas zu kaufen gibt', () => {
  const hint = (...skills) => { fresh(...skills); game.step(0); return text('#treeHint'); };
  const all = ['swarm8', 'nova', 'nova90', 'pulse', 'dash2', 'slow', 'slowfree', 'thrust', 'core', 'magnet', 'magnetfuel', 'charge'];
  const seen = [hint(), hint(...all)];
  press('KeyT');
  seen.push(text('#skilltree header p'));
  press('KeyT');
  return same(seen, ['Skilltree (29)', 'Skilltree', '17 Punkte übrig für spätere Skills']);
});

await check('Alle zehn Einsatzarten laufen', () => {
  const { missions } = game;
  const types = new Set();
  for (let i = 0; i < 10; i++) {
    fresh();
    missions.refill();
    const offer = missions.offers.find(o => !types.has(o.type));
    types.add(offer.type);
    missions.accept(offer);
    for (let k = 0; k < 40; k++) missions.update(0.05);
    if (missions.active) missions.cancel();
  }
  return types.size === 10 || [...types];
});

// ---------- Ende ----------

await browser.close();
server.close();
console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : 'Alles in Ordnung');
process.exit(failed ? 1 : 0);
