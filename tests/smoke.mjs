// Spielt die Beta in einem echten Browser durch.
// THREE_FILE=/pfad/three.module.js nimmt eine lokale Three.js-Datei statt des CDN, SHOTS=/ordner SIZE=1920x1080 legt stattdessen Bilder ab.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const { THREE_FILE, SHOTS, SIZE = '1280x720', NUR = '' } = process.env; // NUR=Wort führt nur passende Prüfungen aus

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
page.setDefaultTimeout(45000); // allein das Laden dauert ohne Grafikkarte rund 20 Sekunden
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
const check = async (name, fn, arg) => name.includes(NUR) && report(name, await page.evaluate(fn, arg).catch(error => error.message.split('\n')[0]));
const step = async (name, fn) => name.includes(NUR) && report(name, await fn().catch(error => error.message.split('\n')[0]));

// Nach jedem Laden: Spiel starten und Werkzeuge für die Prüfungen bereitlegen
async function open() {
  await page.goto(`http://127.0.0.1:${server.address().port}/beta/`);
  await page.waitForFunction(() => window.game, null, { timeout: 90000, polling: 200 }).catch(error => { console.log('Seite startet nicht:', problems.join(' | ')); throw error; });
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
      player.vigor.reset();
      player.roll = player.cooldown = 0;
      game.missions.bolts.forEach(b => { b.life = 0; });
      game.squad.setLevel(1); // friedliche Stadt, wer Gegner braucht, setzt das Level selbst
      game.squad.reset();
      world.fallen.length = 0;
    };
    window.ahead = player => player.velocity.clone().set(0, 0, -1);
    window.bind = (...ids) => { game.player.suit.abilities = [ids[0] ?? null, ids[1] ?? null, ids[2] ?? null]; };
    window.press = (code, extra = {}) => { dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
    window.text = selector => document.querySelector(selector).textContent;
    window.beginner = () => { fresh(); game.progress.xp = 0; game.applyProgress(); };
    window.SAVE = 'kestrel-beta-skills-v1';
    import('./tower.js').then(({ TOWER }) => { window.TOWER_AT = TOWER; });
    window.same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || a;
  });
}

await context.addInitScript(() => {
  // Ohne Grafikkarte dauert jedes Bild lange: Bilder gibt es nur auf Bestellung mit drawFrames(n)
  // Echte Mausbindung kommt verzögert und verschluckt Klicks; hier entscheidet die Prüfung, wann sie kommt
  window.lockCalls = { wait: null, freed: 0 };
  Element.prototype.requestPointerLock = () => lockCalls.wait ?? Promise.resolve();
  Document.prototype.exitPointerLock = () => { lockCalls.freed++; };
  const waiting = [];
  window.requestAnimationFrame = callback => waiting.push(callback);
  window.drawFrames = count => { for (let i = 0; i < count; i++) for (const callback of waiting.splice(0)) callback(performance.now()); };
  if (localStorage.getItem('kestrel-beta-anzuege-v1') === null) localStorage.setItem('kestrel-beta-anzuege-v1', JSON.stringify({ mark42: { abilities: ['nova', 'core'] } }));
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
  await shot('gegner', () => {
    const { squad, world, player, look } = game;
    look.yaw = look.pitch = 0;
    player.vigor.hit(70);
    ['scout', 'hunter', 'breaker'].forEach((kind, i) => {
      const drone = world.drones[i];
      squad.dress(drone, kind);
      drone.home.set(player.position.x - 12 + i * 13, player.position.y + 8, player.position.z - 38);
      drone.phase = Math.PI / 2 - world.time * 0.35;
      drone.hp -= i;
    });
    drawFrames(1);
  });
  await shot('schild', () => {
    const { missions, player, look } = game;
    missions.refill();
    missions.accept(missions.offers.find(o => o.type === 'boss'));
    missions.foes[0].strike(999);
    const { target } = missions.active;
    player.position.set(target.x + 34, target.y - 4, target.z);
    player.flying = true;
    look.yaw = Math.PI / 2; look.pitch = 0.05;
    for (const d of game.world.drones) game.squad.dress(d, 'scout');
    player.vigor.reset();
    drawFrames(2);
    missions.cancel();
  });
  await shot('ults', () => {
    const { progress, applyProgress, skilltree } = game;
    for (const canvas of document.querySelectorAll('body > canvas')) canvas.style.display = 'none';
    fresh('swarm8', 'nova', 'chain', 'meteor', 'unibeam', 'dash2', 'slow', 'slowfree', 'phase', 'counter', 'timestop', 'core', 'corefix', 'magnet', 'nanites', 'buddy', 'shield');
    press('KeyT');
    document.querySelector('#skilltree [data-id="timestop"]').click();
  });
  for (const id of ['unibeam', 'timestop', 'shield']) await page.evaluate(id => {
    const { ults, player, look, skilltree, squad, world } = game;
    skilltree.close();
    for (const canvas of document.querySelectorAll('body > canvas')) canvas.style.display = '';
    ults.stop();
    player.position.set(-60, 90, 60);
    look.yaw = look.pitch = 0;
    ults.pick(id);
    ults.charge = 100;
    const drone = world.drones[0];
    squad.dress(drone, 'breaker');
    drone.home.set(-60, 92, 5);
    drone.phase = Math.PI / 2 - world.time * 0.35;
    if (id === 'shield') { bind('buddy', 'chain', 'meteor'); player.energy = 100; game.deck.use(0, ahead(player)); player.energy = 100; }
    game.step(0.05); // Kamera nachziehen, dann zünden
    game.step(0.05);
    if (id === 'unibeam') { squad.dress(drone, 'scout'); for (let i = 0; i < 25; i++) game.step(0.05); drone.hp = 500; }
    ults.use();
    for (let i = 0; i < 16; i++) game.step(0.05);
    drawFrames(1);
  }, id).then(() => page.screenshot({ timeout: 40000, path: join(SHOTS, `${id}-${width}.png`) }));
  await page.evaluate(() => game.ults.stop());
  await shot('tod', () => { game.player.vigor.hit(999); game.step(0.05); drawFrames(1); });
  await page.evaluate(() => { press('KeyR'); game.player.position.set(-60, 90, 60); game.player.flying = true; });
  await shot('helm', () => { press('KeyV'); drawFrames(1); });
  await browser.close();
  process.exit(problems.length ? 1 : 0);
}

// ---------- Fähigkeiten, Buffs, Passive ----------

await check('alter Stand: Gesperrtes ist weg', () => same(game.player.mods[1].abilities, ['dash', 'swarm', null]));

await check('alter Stand ist auch im Speicher bereinigt', () => same(JSON.parse(localStorage.getItem('kestrel-beta-anzuege-v1')).mark42.abilities, ['dash', 'swarm', null]));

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
  fresh('dash2', 'thrust', 'core', 'corefix', 'charge');
  const { suitIndex } = game.player;
  game.player.setSuit(suitIndex + 1);
  game.player.setSuit(suitIndex);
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
  const [plain, heavy] = [damage(), damage('swarm8', 'pulse')];
  return Math.abs(heavy - plain * 2) < 1e-6 || [plain, heavy];
});

await check('Zurücksetzen beendet laufende Wirkungen', () => {
  fresh('core', 'magnet');
  game.player.mods[game.player.suitIndex].abilities = ['dash', 'swarm', 'magnet'];
  game.applyProgress();
  game.deck.use(2, ahead(game.player));
  game.deck.update(0, 0);
  const during = [game.deck.active.magnet > 0, game.world.ringReach];
  game.progress.reset();
  game.applyProgress();
  return same([during, game.deck.active.magnet, game.world.ringReach, game.player.suit.abilities], [[true, 3.5], 0, 1, ['dash', 'swarm', null]]);
});

// ---------- Integrität und Gegner ----------

await page.evaluate(() => {
  // Schuss direkt vor der Brust, danach ein kurzer Schritt
  window.shootMe = (times = 1) => {
    const { missions, player } = game;
    for (let i = 0; i < times; i++) {
      const from = player.position.clone();
      from.y += 1.1;
      from.x += 1.5;
      missions.bolt(from, { speed: 30 });
      missions.updateBolts(0.05);
    }
  };
  // Eine Drohne dieser Art, dist Meter vor der Figur, freie Luft dazwischen
  window.foeAt = (kind, dist, index = 1) => {
    const { world, squad, player } = game;
    if (player.position.y > world.ceiling) player.position.y = world.ceiling - 25;
    squad.setLevel(30);
    const drone = world.drones[index];
    squad.dress(drone, kind);
    drone.home.set(player.position.x, player.position.y, player.position.z - dist - 14);
    drone.phase = Math.PI / 2 - world.time * 0.35;
    for (const other of world.drones) if (other !== drone) squad.dress(other, 'scout');
    squad.update(0, { peace: true });
    return drone;
  };
});

await check('Treffer kosten Integrität statt Energie', () => {
  fresh();
  shootMe();
  return same([game.player.vigor.value, game.player.energy], [93.75, 100]);
});

await check('Rolle und Halle schützen', () => {
  fresh();
  game.player.roll = 1;
  shootMe();
  game.player.roll = 0;
  game.world.setUnderground(true);
  shootMe();
  game.world.setUnderground(false);
  return same(game.player.vigor.value, 100);
});

await check('Integrität 0: Tod, Einsatz gescheitert, nach 3 s zurück am Start', () => {
  fresh('core');
  bind('dash', 'swarm', 'core');
  const { player, step, missions, progress, ults, world } = game;
  missions.refill();
  missions.accept(missions.offers.find(o => o.type === 'boss'));
  world.lapRunning = false;
  ults.charge = 60;
  shootMe(15);
  step(0.02);
  const seen = [player.vigor.value, !!missions.active, document.querySelector('#death').hidden];
  player.energy = 100;
  shootMe();
  step(0.02);
  seen.push(!!missions.active, player.group.visible, document.querySelector('#death').hidden, text('#deathTime'));
  const at = player.position.clone();
  press('Digit1');
  press('KeyT');
  game.keys.add('KeyW');
  shootMe(5); // Schüsse auf Tote zählen nicht
  for (let i = 0; i < 50; i++) step(0.05);
  game.keys.delete('KeyW');
  seen.push(player.position.distanceTo(at) < 0.01, player.energy, game.skilltree.open);
  for (let i = 0; i < 20; i++) step(0.05);
  seen.push(player.group.visible, document.querySelector('#death').hidden, player.vigor.value, player.position.distanceTo(at) > 50, progress.xp, ults.charge);
  return same(seen, [6.25, true, true, false, false, false, '3', true, 100, false, true, true, 100, true, 13050, 60]);
});

// Zu Fuß ohne Anzug auf freien Boden, height Meter darüber; water sucht stattdessen das Meer
await page.evaluate(() => {
  window.usual = game.player.suitIndex;
  window.onFoot = (height, { nano = true, water = false } = {}) => {
    fresh();
    press('KeyR');
    const { player, world } = game;
    for (const { suit } of [...game.cores, ...game.stands]) { player.setSuit(suit); if (!!player.suit.nano === nano) break; }
    player.finishSuitUp();
    player.suited = false;
    world.setUnderground(false);
    let spot = null;
    for (let x = -1500; x < 1500 && !spot; x += 17) for (let z = -1500; z < 1500 && !spot; z += 17) {
      const flat = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, b]) => world.isWater(x + a, z + b) === water && world.floorAt(x + a, z + b) < 8 && Math.abs(world.floorAt(x + a, z + b) - world.floorAt(x, z)) < 0.3);
      if (flat && !world.solid(player.position.clone().set(x, world.floorAt(x, z) + 1, z))) spot = [x, z];
    }
    window.ground = world.floorAt(...spot);
    player.position.set(spot[0], ground + height, spot[1]);
    player.velocity.set(0, 0, 0);
    player.flying = false;
  };
  window.run = seconds => { for (let t = 0; t < seconds; t += 0.02) game.step(0.02); };
});

await check('Ohne Anzug: Leertaste springt nur, N legt den Anzug an', () => {
  onFoot(0);
  const { player } = game;
  press('Space');
  let top = 0;
  for (let i = 0; i < 60; i++) { run(0.02); top = Math.max(top, player.position.y - ground); }
  const seen = [top > 0.8 && top < 1.6, Math.abs(player.position.y - ground) < 0.1, player.suited, !!player.suitUp, player.flying, player.group.visible, text('#promptText')];
  press('KeyN');
  run(5);
  return same([...seen, player.suited], [true, true, false, false, false, true, 'Nano-Anzug anlegen', true]);
});

await check('Ohne Anzug: tiefer Sturz ist ohne N tödlich', () => {
  onFoot(40);
  const { player } = game;
  run(0.6);
  press('Space');
  const falling = [player.velocity.y < -8, player.suited, !!player.suitUp, player.flying, player.group.visible, text('#promptText')];
  run(2.4);
  const gone = [player.group.visible, document.querySelector('#death').hidden, text('#deathCause')];
  run(3.2);
  return same([falling, gone, [player.group.visible, document.querySelector('#death').hidden, player.fatal]],
    [[true, false, false, false, true, 'Anzug rufen'], [false, false, 'Abgestürzt'], [true, true, null]]);
});

await check('Freier Fall: N legt den Nano-Anzug rechtzeitig an, der Fall läuft dabei weiter', () => {
  onFoot(60);
  const { player } = game;
  run(0.4);
  press('KeyN');
  const speed = player.velocity.y;
  press('Space'); // Überspringen gilt hier nicht
  run(0.4);
  const during = [player.suited, !!player.suitUp, player.velocity.y < speed - 5];
  while (!player.suited && player.group.visible) game.step(0.02);
  during.push(player.velocity.y < -20); // bremst weich ab
  run(3);
  return same([during, player.suited, player.suitUp, player.group.visible, player.position.y >= ground], [[false, true, true, true], true, null, true, true]);
});

await check('Freier Fall: R beim Anlegen setzt sauber zurück', () => {
  onFoot(200);
  const { player } = game;
  run(0.6);
  press('KeyN');
  run(0.3);
  press('KeyR');
  run(0.5);
  return same([player.suited, player.suitUp, player.flying, player.group.visible, player.speed < 1], [true, null, false, true, true]);
});

await check('Freier Fall: N kurz vor dem Boden kommt zu spät', () => {
  onFoot(40);
  const { player } = game;
  run(1.4);
  press('KeyN');
  run(0.8);
  const gone = [player.group.visible, text('#deathCause')];
  run(3.2);
  return same([gone, player.group.visible, player.suitUp], [[false, 'Abgestürzt'], true, null]);
});

await check('Freier Fall: abgestellter Anzug kommt hinterher, zu spät gerufen stirbt man', () => {
  const drop = (height, wait) => {
    onFoot(0, { nano: false });
    const { player, sentry } = game;
    player.finishSuitUp();
    press('KeyN');
    run(3);
    player.position.y += height;
    run(wait);
    press('KeyN');
    const called = sentry.catching;
    run(1.7);
    return [called, player.group.visible, player.suited, sentry.out, player.carried];
  };
  const saved = drop(80, 0.4);
  const late = drop(30, 1.3);
  run(3.2);
  return same([saved, late, [game.player.group.visible, game.player.suited, game.sentry.out, game.sentry.busy]],
    [[true, true, true, false, false], [true, false, false, true, false], [true, true, false, false]]);
});

await check('Ohne Anzug: 4 Meter gehen gut, 6 Meter nicht', () => {
  const survive = height => { onFoot(height); run(1.5); return game.player.group.visible; };
  return same([survive(4), survive(6)], [true, false]);
});

await check('Ohne Anzug: ins Wasser gestürzt', () => {
  onFoot(4, { water: true });
  run(1.5);
  return same([game.player.group.visible, text('#deathCause')], [false, 'Ins Wasser gestürzt']);
});

await check('Ohne Anzug: am flachen Ufer bleibt man stehen', () => {
  onFoot(0);
  const { player, world, look, keys } = game;
  let shore = null;
  for (let x = -2500; x < 2500 && !shore; x += 7) for (let z = -2500; z < 2500 && !shore; z += 7) {
    if (!world.isWater(x, z) && world.floorAt(x, z) < 1.2 && world.isWater(x, z - 6) && world.floorAt(x, z - 6) < 1.7) shore = [x, z];
  }
  if (!shore) return 'kein Ufer gefunden';
  player.position.set(shore[0], world.floorAt(...shore), shore[1]);
  look.yaw = 0;
  keys.add('KeyW');
  run(3);
  keys.delete('KeyW');
  return same([player.group.visible, world.isWater(player.position.x, player.position.z), player.suited, player.peak], [true, false, false, null]);
});

await check('Ohne Anzug: Wächter-Anzug fängt nicht auf, nach dem Tod steckst du wieder drin', () => {
  onFoot(0, { nano: false });
  const { player, sentry } = game;
  player.finishSuitUp();
  press('KeyN');
  run(3);
  const out = [sentry.out, player.suited];
  player.position.y += 30;
  run(2.5);
  const gone = [player.group.visible, player.suited, !!sentry.out];
  run(3.2);
  return same([out, gone, [player.group.visible, player.suited, !!sentry.out]], [[true, false], [false, false, true], [true, true, false]]);
});

await check('Mit Anzug fängt der Flug den Sturz weiter ab', () => {
  onFoot(40);
  game.player.finishSuitUp();
  run(1);
  const seen = [game.player.flying, game.player.group.visible];
  game.player.setSuit(usual);
  return same(seen, [true, true]);
});

await check('R beendet das Warten nach dem Tod', () => {
  fresh();
  const { player, step } = game;
  shootMe(16);
  step(0.02);
  const gone = !player.group.visible;
  press('KeyR');
  step(0.02);
  return same([gone, player.group.visible, document.querySelector('#death').hidden, player.vigor.value], [true, true, true, 100]);
});

await check('Integritäts-Skills: mehr Höchstwert und schnellere Erholung, auch in der Anzeige', () => {
  fresh('swarm8', 'pulse', 'plate', 'dash2', 'thrust', 'recover', 'core', 'corefix', 'charge', 'hull', 'magnet', 'magnetfuel', 'mend');
  const { vigor } = game.player;
  const seen = [vigor.max, vigor.value];
  shootMe(16);
  seen.push(vigor.value);
  game.step(0.02);
  seen.push(game.player.group.visible);
  vigor.rest = 3;
  vigor.update(3);
  vigor.update(1);
  seen.push(vigor.value);
  fresh();
  return same([...seen, vigor.max, vigor.value], [200, 200, 100, true, 116, 100, 100]);
});

await check('Notreparatur heilt 40', () => {
  const heal = (...skills) => {
    fresh('core', ...skills);
    bind('core');
    game.player.vigor.hit(60);
    game.deck.use(0, ahead(game.player));
    return game.player.vigor.value;
  };
  return same([heal(), heal('corefix')], [40, 80]);
});

await check('Schaden je Art: Stoßwelle, Suchpuls, Puls', () => {
  fresh('nova');
  bind('nova', 'swarm');
  const breaker = foeAt('breaker', 30);
  const hunter = foeAt('hunter', 30);
  const left = [];
  game.squad.dress(breaker, 'breaker');
  game.deck.use(0, ahead(game.player));
  left.push(breaker.hp);
  game.world.hurt(breaker, 2);
  left.push(breaker.hp);
  game.deck.cooldowns = {};
  game.player.energy = 100;
  game.deck.use(0, ahead(game.player));
  left.push(breaker.respawn > 0);
  return same(left, [4, 2, true]);
});

await check('Erfahrung je Art, Leben nach der Rückkehr voll', () => {
  const gained = kind => {
    beginner();
    const drone = foeAt(kind, 60);
    const before = game.progress.xp;
    game.world.hurt(drone, 8);
    game.step(0);
    const xp = game.progress.xp - before;
    game.squad.update(13, { peace: true });
    return [xp, drone.hp, drone.group.visible];
  };
  return same(['scout', 'hunter', 'breaker'].map(gained), [[10, 1, true], [25, 3, true], [60, 8, true]]);
});

await check('Stadt bis Level 4 friedlich, danach gemischt', () => {
  const kinds = level => { game.squad.setLevel(level); return game.world.drones.filter(d => d.kind !== 'scout').length; };
  fresh();
  const counts = [4, 5, 12].map(kinds);
  beginner();
  game.gainXp(700); // Level 5
  counts.push(game.world.drones.filter(d => d.kind === 'hunter').length);
  return same(counts, [0, 3, 6, 3]);
});

await check('Jäger greift ab 90 m an, schießt und kehrt über 160 m um', () => {
  fresh();
  const { squad, missions, player } = game;
  const hunter = foeAt('hunter', 110);
  const run = (seconds, state = {}) => { for (let t = 0; t < seconds; t += 0.05) squad.update(0.05, state); };
  const modes = [];
  run(0.1); modes.push(hunter.mode);
  hunter.home.z += 40;
  run(3); modes.push(hunter.mode);
  const shots = missions.bolts.filter(b => b.life > 0).length;
  const distance = hunter.group.position.distanceTo(player.position);
  player.position.z += 300;
  run(0.1); modes.push(hunter.mode);
  run(20); modes.push(hunter.mode);
  return same([modes, shots, distance > 18 && distance < 60], [['patrol', 'attack', 'return', 'patrol'], 1, true]);
});

await check('Auge flammt vor dem Schuss auf, Rotoren drehen sich', () => {
  fresh();
  const hunter = foeAt('hunter', 50);
  const seen = [hunter.eye.scale.x];
  for (let t = 0; t < 1.4; t += 0.05) game.squad.update(0.05, {});
  seen.push(hunter.eye.scale.x > 1.5, game.world.drones[0].rotors.length, game.world.drones[0].rotors[0].rotation.y > 1);
  return same(seen, [1, true, 4, true]);
});

await check('Jäger trifft, wer stillsteht', () => {
  fresh();
  foeAt('hunter', 50);
  for (let t = 0; t < 25 && game.player.vigor.value === 100; t += 0.05) { game.squad.update(0.05, {}); game.missions.updateBolts(0.05); }
  return game.player.vigor.value < 100 || game.player.vigor.value;
});

await check('Brecher schießt Dreierfächer', () => {
  fresh();
  foeAt('breaker', 50);
  for (let t = 0; t < 3; t += 0.05) game.squad.update(0.05, {});
  return same(game.missions.bolts.filter(b => b.life > 0).length, 3);
});

await check('Höchstens drei greifen an', () => {
  fresh();
  const { squad, world, player } = game;
  world.drones.forEach((d, i) => { squad.dress(d, 'hunter'); d.home.copy(player.position); d.home.x += 30 + i; });
  squad.update(0, { peace: true });
  for (let i = 0; i < 40; i++) squad.update(0.05, {});
  return same(world.drones.filter(d => d.mode === 'attack').length, 3);
});

await check('Friedenszeit schickt heim', () => {
  fresh();
  const hunter = foeAt('hunter', 50);
  for (let i = 0; i < 20; i++) game.squad.update(0.05, {});
  const seen = [hunter.mode];
  game.squad.update(0.05, { peace: true });
  return same([...seen, hunter.mode], ['attack', 'return']);
});

await check('Drohnen treffen auch Fliegende, Haken helfen', () => {
  // Anteil der Treffer bei dieser Bahn, Figur fliegt dabei wirklich durch die Luft
  const rate = (path, phase) => {
    fresh();
    const { player, missions, squad } = game;
    foeAt('hunter', 50).phase = phase; // bestimmt, wie herum sie kreist
    let [shots, hits] = [0, 0];
    const { bolt } = squad;
    squad.bolt = (...args) => { shots++; bolt(...args); };
    const start = player.position.clone();
    for (let t = 0; t < 60; t += 0.05) {
      const before = player.position.clone();
      path(t, player.position, start);
      player.velocity.copy(player.position).sub(before).divideScalar(0.05);
      player.vigor.reset();
      squad.update(0.05, {});
      missions.updateBolts(0.05);
      if (player.vigor.value < 100) hits++;
    }
    squad.bolt = bolt;
    return Math.round(hits / shots * 100);
  };
  const circle = speed => (t, p, s) => { p.x = s.x + Math.sin(t * speed / 80) * 80; p.z = s.z + (1 - Math.cos(t * speed / 80)) * 80; };
  const zigzag = (t, p, s) => { circle(34)(t, p, s); p.y = s.y - 20 + Math.abs((t * 25) % 40 - 20); };
  const sides = path => [rate(path, 0.5), rate(path, 1.5)];
  const result = { steht: sides(() => {}), normal: sides(circle(34)), haken: sides(zigzag) };
  const mean = ([a, b]) => (a + b) / 2;
  return (Math.min(...result.steht) > 35 && Math.min(...result.normal) > 20 && mean(result.normal) < 85 && mean(result.haken) < mean(result.normal)) || result;
});

await check('Ohne Anzug und im Menü des Raums greift niemand an', () => {
  fresh();
  const hunter = foeAt('hunter', 50);
  game.step(0.05);
  const calm = () => (hunter.mode === 'attack' ? 'attack' : 'ruhig');
  const seen = [calm()];
  press('KeyT');
  game.step(0.05);
  seen.push(calm());
  press('KeyT');
  game.step(0.05);
  seen.push(calm());
  game.player.suited = false;
  game.step(0);
  seen.push(calm());
  game.player.suited = true;
  return same(seen, ['attack', 'ruhig', 'attack', 'ruhig']);
});

await check('Häuser halten Schüsse auf, Drohnen fliegen nicht hindurch', () => {
  fresh();
  const { squad, world, player, missions } = game;
  // Straße neben einem hohen Haus suchen: Figur auf der einen, Jäger auf der anderen Seite
  let spot = null;
  for (let x = -600; x < 600 && !spot; x += 4) for (let z = -200; z < 200 && !spot; z += 4) {
    if (world.floorAt(x, z) > 45 && world.floorAt(x, z) < 200 && world.floorAt(x, z - 40) < 6 && world.floorAt(x, z + 40) < 6) spot = [x, z];
  }
  if (!spot) return 'kein Haus gefunden';
  player.position.set(spot[0], 8, spot[1] + 40);
  const hunter = foeAt('hunter', 80);
  const blind = squad.clear(hunter.group.position, player.position);
  let inside = 0;
  for (let t = 0; t < 15; t += 0.05) { squad.update(0.05, {}); if (world.blocked(hunter.group.position)) inside++; }
  return same([blind, inside, hunter.mode], [false, 0, 'attack']);
});

await check('Drohnen umfliegen auch runde Türme', () => {
  const { squad, world, player } = game;
  const inside = [];
  for (const tower of world.towers.filter(t => t.top > 60)) for (const way of [0, 1.6, 3.1, 4.7]) {
    fresh();
    const [dx, dz] = [Math.sin(way), Math.cos(way)];
    const reach = tower.radius + 38;
    const y = Math.min(tower.top - 25, 70);
    player.position.set(tower.x + dx * reach, y, tower.z + dz * reach);
    const hunter = foeAt('hunter', 30);
    hunter.group.position.set(tower.x - dx * reach, y, tower.z - dz * reach);
    if (world.blocked(hunter.group.position)) continue;
    hunter.mode = 'attack';
    let stuck = 0;
    for (let t = 0; t < 8; t += 0.05) { squad.update(0.05, {}); if (world.blocked(hunter.group.position)) stuck++; }
    if (stuck) inside.push([Math.round(tower.x), Math.round(tower.z), way, stuck]);
  }
  return same(inside, []);
});

// ---------- Turm ----------

await check('Turm: Glaskanzel trägt bis zur Dachkante, Einflughalle bleibt frei, Rückwand ist dicht', async () => {
  const { TOWER } = await import('./tower.js');
  fresh();
  const { player, world } = game;
  const [c, s] = [Math.cos(TOWER.yaw), Math.sin(TOWER.yaw)];
  const at = (x, y, z) => player.position.clone().set(TOWER.x + x * c + z * s, TOWER.deck + y, TOWER.z - x * s + z * c);
  const roof = [[0, -20], [11, -31], [-11, -31], [12, -4]].map(([x, z]) => { const p = at(x, 40, z); return Math.round(world.floorAt(p.x, p.z, p.y) - TOWER.deck); });
  const solid = [[0, 23.5, -20], [0, 23, -32], [11, 23.5, -30], [0, -6, 35], [0, 65, 30]].map(p => world.blocked(at(...p)));
  const free = [[0, 5, -20], [0, 9, -10], [0, 11.8, -31]].map(p => world.blocked(at(...p)));
  return same([roof, solid, free], [[24, 24, 24, 24], [true, true, true, true, true], [false, false, false]]);
});

// ---------- Küste von Malibu ----------

await check('Villa Malibu: alle Ebenen tragen, Wege und Treppen sind begehbar, kein Anflug klemmt', async () => {
  const { VILLA } = await import('./kueste.js');
  fresh();
  const { player, world } = game;
  const at = (x, y, z) => player.position.clone().set(x + VILLA.x, y, z + VILLA.z);
  const floor = (x, z, y) => Math.round(world.floorAt(x + VILLA.x, z + VILLA.z, y) * 10) / 10;
  // Werkstatt, Wohnraum, Obergeschoss, langes Dach, runde Scheibe, Landeplatz
  const levels = [floor(-5, 0, 44), floor(-2, 8, 51), floor(0, -5, 57), floor(-20, 0, 80), floor(28, 15, 80), floor(-72, -66, 60)];
  const walk = (y, ...way) => {
    const p = at(way[0][0], y, way[0][1]);
    const v = p.clone();
    for (const [x, z] of way.slice(1)) {
      const goal = at(x, 0, z);
      let n = 0;
      while (Math.hypot(goal.x - p.x, goal.z - p.z) > 0.5 && n++ < 900) {
        v.set(goal.x - p.x, 0, goal.z - p.z).setLength(6);
        p.addScaledVector(v, 1 / 60);
        world.collide(p, v, 0.45);
        const ground = world.floorAt(p.x, p.z, p.y + 0.6);
        p.y = p.y - ground > 0.7 ? p.y - 0.3 : ground;
      }
      if (n >= 900) return `hängt vor ${x}, ${z}`;
    }
    return Math.round(p.y);
  };
  const ways = [
    walk(48, [3, -32], [-1.5, -20], [-1.5, -12], [-3, -4], [-2, 8]),       // vom Hof in den Wohnraum
    walk(49, [-14, 0], [-18.3, 4.6], [-18.3, -7.5], [-10, -7]),            // hinunter in die Werkstatt
    walk(49, [-22, -13], [-26.3, -12.6], [-26.3, -1.3], [-15, 0]),         // hinauf ins Obergeschoss
    walk(48, [4, -30], [22, -42], [42, -42], [55, -28], [58, -8], [50, 3], [32, 6], [25, 7], [14, 7]), // Rampe
  ];
  let seed = 5;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let bad = 0;
  for (let i = 0; i < 400; i++) {
    const p = at(-10 + (random() * 2 - 1) * 50, 42 + random() * 24, -5 + (random() * 2 - 1) * 25);
    const v = p.clone().set(random() * 2 - 1, random() * 0.9 - 0.1, random() * 2 - 1).normalize();
    p.addScaledVector(v, 90);
    if (p.y < world.floorAt(p.x, p.z) || world.blocked(p)) continue;
    v.multiplyScalar(-84);
    for (let t = 0; t < 300; t++) {
      p.addScaledVector(v, 0.0095);
      world.collide(p, v, 0.7);
      p.y = Math.max(p.y, world.floorAt(p.x, p.z, p.y));
    }
    p.y += 1;
    if (world.blocked(p)) bad++;
  }
  return same([levels, ways, bad], [[43, 49, 55.9, 61.4, 55.3, 52], [49, 43, 56, 43], 0]);
});

await check('Villa Malibu: Decken, Geländer und Einrichtung sind fest', async () => {
  const { VILLA } = await import('./kueste.js');
  const { player, world } = game;
  const at = (x, y, z) => player.position.clone().set(x + VILLA.x, y, z + VILLA.z);
  // Werkstattdecke von unten wie von oben, Geländer der oberen Scheibe, Bücherregal, Terrasse
  const push = (from, way) => {
    const p = at(...from);
    const v = p.clone();
    for (let t = 0; t < 200; t++) {
      p.addScaledVector(v.set(...way), 0.012);
      world.collide(p, v, 0.7);
      p.y = Math.max(p.y, world.floorAt(p.x, p.z, p.y));
    }
    return [p.x - VILLA.x, p.y, p.z - VILLA.z];
  };
  const bad = [];
  for (const [x, z] of [[24, -4], [18, -9], [27, 11], [-22, 9], [22, 2]]) {
    if (push([x, 44, z], [0, 60, 0])[1] > 46) bad.push(['Decke von unten', x, z]);
  }
  for (const [x, z] of [[24, -10], [18, -12]]) if (push([x, 53, z], [0, -60, 0])[1] < 47.9) bad.push(['Decke von oben', x, z]);
  if (!world.blocked(at(32, 51, -27.2))) bad.push('Regal');
  if (world.blocked(at(32, 51, -16))) bad.push('Bibliothek zugebaut');
  if (Math.abs(push([38, 55, -3], [0, -30, 0])[1] - 49) > 0.1) bad.push('Terrasse');
  return bad.length === 0 || JSON.stringify(bad);
});

await check('Einsätze: kein Ziel liegt in einem Gebäude', async () => {
  const { TYPES } = await import('./missions.js');
  const { missions, world } = game;
  const bad = [];
  const { places } = missions;
  if (places.open(-655 + 14, -50)) bad.push('Fuß des One World Trade Center gilt als frei');
  for (const { type, plan: roll } of Object.entries(TYPES).map(([type, { plan }]) => ({ type, plan: places => plan(places) }))) {
    if (type === 'boat' || type === 'boss') continue; // liegen auf dem Wasser und in der Luft
    for (let i = 0; i < 25; i++) {
      const plan = roll(places);
      for (const key of ['from', 'to', 'ground']) if (plan[key] && world.blocked(plan[key].clone().setY(plan[key].y + 1.2))) bad.push(`${type} ${key}`);
    }
  }
  return bad.length === 0 || [...new Set(bad)].join(', ');
});

// ---------- Flugzeugträger, Garderobe, Koffer ----------

await check('Flugzeugträger: landen, Turbinen fest, Drohnen fliegen darunter durch', async () => {
  const { CARRIER, carrierSpot, carrierTurbines } = await import('./carrier.js');
  onFoot(0);
  const { player, world, squad } = game;
  const { x, z, y } = carrierSpot();
  player.position.set(x, y + 3, z);
  run(2);
  const landed = Math.abs(player.position.y - CARRIER.deck) < 0.3 && player.group.visible;
  const solid = carrierTurbines().every(([a, b]) => world.blocked(player.position.clone().set(a, CARRIER.deck - 13, b)));
  fresh();
  player.position.set(x, y + 1, z);
  const hunter = foeAt('hunter', 30);
  hunter.group.position.set(x, 60, z + 120);
  hunter.mode = 'attack';
  let stuck = 0;
  for (let t = 0; t < 12; t += 0.05) { squad.update(0.05, {}); if (world.blocked(hunter.group.position)) stuck++; }
  return same([landed, carrierTurbines().length, solid, stuck], [true, 4, true, 0]);
});

await check('Flugzeugträger: kein Anflug endet im Schiff oder springt, Fangnetz und Flügel stimmen', () => {
  fresh();
  const { player, world } = game;
  const root = world.carrier.group;
  const at = (x, y, z) => root.localToWorld(player.position.clone().set(x, y, z));
  let seed = 11;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bad = [];
  const p = player.position.clone();
  const v = p.clone();
  for (let i = 0; i < 400; i++) { // Schub mit 84 m/s aus allen Richtungen, in denselben Schritten wie player.js
    const goal = at((random() * 2 - 1) * 60, random() * 40 - 24, (random() * 2 - 1) * 112);
    const way = v.clone().set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();
    p.copy(goal).addScaledVector(way, 100);
    if (world.blocked(p)) continue;
    v.copy(way).multiplyScalar(-84);
    for (let t = 0; t < 420; t++) {
      const before = p.clone();
      p.addScaledVector(v, 0.0095);
      world.collide(p, v, 0.7);
      p.y = Math.max(p.y, world.floorAt(p.x, p.z, p.y));
      const jump = before.distanceTo(p);
      const inPlay = before.y < world.ceiling - 2 && before.y > 4; // Flughöhengrenze und Boden zählen nicht
      if (inPlay && jump > 3.2) { bad.push(['Sprung', i, +jump.toFixed(1), ...root.worldToLocal(before).toArray().map(Math.round)]); break; }
    }
    const chest = p.clone();
    chest.y += 1;
    if (world.blocked(chest)) bad.push(['steckt', i, ...root.worldToLocal(chest).toArray().map(Math.round)]);
  }
  const floor = (x, y, z) => { const q = at(x, y, z); return +((world.floorAt(q.x, q.z, q.y) - root.position.y) / 1.5).toFixed(1); };
  // Flügel der Maschine bei (-7, -34) auf dem unteren Deck: darauf stehen, darunter frei; Netz neben dem Deck
  const wing = [floor(-4.6, -4, -31.2), floor(-4.6, -6.5, -31.2), world.blocked(at(-4.6, -6.2, -31.2))];
  // unteres Deck am Bug, Tragflügel vorn, hinten eine Panzerplatte darauf
  const levels = [floor(0, -5, -70), floor(75, -4, -68), floor(75, -1, 62)];
  return same([bad.slice(0, 6), wing, floor(31, 1, 30), levels], [[], [-5.5, -7, false], -1.5, [-7, -7.5, -3.3]]);
});

await check('Villa und Flugzeugträger: was man sieht, ist auch fest', () => {
  fresh();
  const { world, player } = game;
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const open = root => { // Anteil der sichtbaren Fläche ohne Hitbox, gemessen an zufälligen Punkten
    const [a, b, c, q] = Array.from({ length: 4 }, () => player.position.clone());
    let [all, bare] = [0, 0];
    const firm = p => [0.08, 0.2, 0.35].some(r => [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]].some(d => world.blocked(q.set(p.x + d[0], p.y + d[1], p.z + d[2]))));
    root.updateMatrixWorld(true);
    const moving = new Set(world.carrier.rotors.map(r => r.rotor));
    root.traverse(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material.transparent || mesh.material.isShaderMaterial || moving.has(mesh)) return;
      const { position } = mesh.geometry.attributes;
      const { index } = mesh.geometry;
      for (let i = 0; i < (index?.count ?? position.count); i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        b.sub(a);
        c.sub(a);
        const amount = q.crossVectors(b, c).length() / 4;
        for (let n = Math.floor(amount) + (random() < amount % 1); n > 0; n--) {
          let [u, v] = [random(), random()];
          if (u + v > 1) [u, v] = [1 - u, 1 - v];
          all++;
          if (!firm(a.clone().addScaledVector(b, u).addScaledVector(c, v))) bare++;
        }
      }
    });
    return bare / all;
  };
  const [villa, carrier] = [open(world.villa.group), open(world.carrier.group)];
  return (villa < 0.02 && carrier < 0.02) || { villa, carrier };
});

await check('Unter Decken: weder Kamera noch Kopf stecken im Festen, auch bei schrägem Blick', async () => {
  const { VILLA } = await import('./kueste.js');
  const { CARRIER, carrierTurbines } = await import('./carrier.js');
  const { player, world, camera, look, dev } = game;
  const bad = [];
  const under = carrierTurbines()[0];
  for (const [place, x, y, z] of [['Wohnraum', VILLA.x + 14, VILLA.floor + 0.5, VILLA.z + 10], ['Werkstatt', VILLA.x - 4, VILLA.shop + 0.5, VILLA.z + 5], ['Träger', CARRIER.x, CARRIER.deck - 50, CARRIER.z], ['Turbine', under[0], CARRIER.deck - 40, under[1]]]) for (const pitch of [-0.9, -0.3, 0, 0.5]) {
    fresh();
    dev.peace = true;
    if (!player.suited) player.finishSuitUp();
    player.flying = true;
    player.velocity.set(0, 0, 0);
    player.position.set(x, y, z);
    look.yaw = 1;
    look.pitch = pitch;
    game.keys.add('Space');
    for (let i = 0; i < 70; i++) {
      game.step(0.033);
      if (i < 30) continue;
      const head = player.head.getWorldPosition(player.position.clone());
      head.y += 0.12;
      if (world.blocked(camera.position)) { bad.push([place, pitch, 'Kamera']); break; }
      if (world.blocked(head)) { bad.push([place, pitch, 'Kopf']); break; }
    }
    game.keys.delete('Space');
  }
  dev.peace = false;
  return same(bad, []);
});

await check('Garderobe: Wahl wirkt sofort, wird gespeichert, Anzug kommt zurück', () => {
  fresh();
  onFoot(0);
  const { player, wardrobe } = game;
  press('KeyG');
  const opened = wardrobe.open;
  const click = name => [...document.querySelectorAll('#station button')].find(b => b.textContent === name).click();
  click('Frau');
  click('Haare');
  click('Dutt');
  click('Accessoires');
  click('Umhang');
  press('Escape');
  const saved = JSON.parse(localStorage.getItem('kestrel-beta-charakter-v1'));
  const seen = [opened, wardrobe.open, player.character.figur, saved.figur, saved.frisur, saved.ruecken, document.querySelector('#hud').hidden];
  press('KeyN');
  run(5);
  return same([...seen, player.suited], [true, false, 'frau', 'frau', 'dutt', 'umhang', false, true]);
});

await check('Anzüge: nur Marks in der Halle, Mark 50 und 85 als Nano-Kerne, jeder mit eigener Maske', () => {
  onFoot(0);
  const { player } = game;
  const bad = [];
  const masks = new Set();
  const suits = new Set([...game.stands, ...game.cores].map(s => s.suit));
  for (const suit of suits) {
    player.setSuit(suit);
    player.finishSuitUp();
    run(0.1);
    // Maske = alles am Scharnier, was dieser Anzug zeigt
    const shown = player.pieces.filter(p => p.mesh.visible && p.mesh.parent === player.maskHinge).map(p => player.pieces.indexOf(p)).join();
    if (!shown || masks.has(shown)) bad.push(`${player.suit.id}: Maske fehlt oder doppelt`);
    masks.add(shown);
    player.group.traverse(o => { if (o.isMesh && o.geometry.attributes.position.array.some(Number.isNaN)) bad.push(`${player.suit.id}: kaputte Form`); });
  }
  const names = list => list.map(stand => { player.setSuit(stand.suit); return player.suit.id; }).join();
  if (names(game.stands) !== 'mark1,mark2,mark3,mark4,mark5,mark6,mark7,mark8,mark9,mark10,mark11,mark12,mark13,mark14,mark15,mark16,mark17,mark18,mark19,mark20,mark21,mark22,mark23,mark24,mark25,mark26,mark27,mark28,mark29,mark30,mark31,mark32,mark33,mark34,mark35,mark36,mark37,mark38,mark39,mark40,mark41,mark42,mark43,mark44,mark45,mark46,mark47,mark48,mark49') bad.push(`Regal: ${names(game.stands)}`);
  if (names(game.cores) !== 'mark50,mark85' || !player.portable) bad.push(`Reaktor: ${names(game.cores)}`);
  player.setSuit(usual);
  if (player.livery.liveryOn.value !== 1) bad.push('Flammenlack fehlt');
  player.setSuit(usual + 1);
  if (player.livery.liveryOn.value !== 2) bad.push('Tarnmuster von Mark 23 fehlt');
  player.setSuit(usual + 2);
  if (player.livery.liveryOn.value !== 0) bad.push('Musterlack bleibt am nächsten Anzug hängen');
  player.setSuit(usual);
  player.finishSuitUp();
  return bad.length === 0 || bad.join(' | ');
});

await check('Hulkbuster: viel größer als alle anderen, eigener Platz gegenüber dem Nano-Reaktor', () => {
  const { player, world, stands } = game;
  onFoot(0);
  const bad = [];
  const height = stand => { player.setSuit(stand.suit); player.finishSuitUp(); run(0.2); return player.tall; };
  const giants = stands.filter(stand => { player.setSuit(stand.suit); return player.suit.huge; });
  if (giants.length !== 2) bad.push(`${giants.length} Hulkbuster`);
  const biggest = Math.max(...stands.filter(stand => !giants.includes(stand)).map(height));
  for (const stand of giants) {
    if (height(stand) < biggest * 1.5) bad.push(`${player.suit.id} zu klein`);
    const at = world.toHall(stand.position.x, stand.position.z);
    if (at.x < 10 || at.z > -15) bad.push(`${player.suit.id} steht nicht an der Startbahn`);
    if (!stand.figure.parent || !stand.figure.children.length) bad.push(`${player.suit.id} fehlt in der Halle`);
  }
  player.setSuit(usual);
  player.finishSuitUp();
  return bad.length === 0 || bad.join(' | ');
});

await check('Hulkbuster: nicht am Terminal, Einsteigen und Aussteigen an ihrem Platz', () => {
  const { player, stands, dresser, terminal } = game;
  const bad = [];
  for (const stand of stands.filter(({ spot }) => spot)) {
    const settle = (at, suited) => {
      onFoot(0);
      if (suited) { player.setSuit(stand.suit); player.finishSuitUp(); } else player.undress();
      game.world.setUnderground(true);
      player.position.copy(at);
      player.velocity.set(0, 0, 0);
      run(0.1);
    };
    settle(stand.spot, false);
    const { name } = (player.setSuit(stand.suit), player.suit);
    player.setSuit(usual);
    const offered = text('#promptText');
    if (offered !== `In ${name} einsteigen`) bad.push(`Hinweis: ${offered}`);
    for (const rush of [false, true]) { // einmal ganz ansehen, einmal überspringen
      settle(stand.spot, false);
      press('KeyE');
      run(rush ? 5 : 1);
      if (!dresser.boarding || stand.figure.visible || player.suited) bad.push(`${name}: kein Einstieg`);
      if (rush) press('Space');
      run(rush ? 0.1 : 11);
      if (dresser.active || !player.suited || player.suitIndex !== stand.suit || player.act || player.carried || !player.group.visible) bad.push(`${name}: nicht eingestiegen`);
      if (player.position.distanceTo(stand.position) > 0.3) bad.push(`${name}: steht daneben`);
    }
    if (text('#promptText') !== `Aus ${name} aussteigen`) bad.push(`Hinweis: ${text('#promptText')}`);
    press('KeyE');
    run(7);
    if (dresser.active || player.suited || !player.group.visible || !stand.figure.visible) bad.push(`${name}: nicht ausgestiegen`);
    if (player.position.distanceTo(stand.spot) > 0.5) bad.push(`${name}: steigt daneben aus`);
  }
  player.position.copy(game.rig.spot);
  run(0.1);
  press('KeyE');
  const titles = terminal.items.map(({ title }) => title);
  if (!terminal.open || titles.some(title => ['Mark 44', 'Mark 48', 'Mark 50', 'Mark 85'].includes(title))) bad.push(`Terminal: ${titles}`);
  press('Escape');
  player.setSuit(usual);
  player.finishSuitUp();
  game.world.setUnderground(false);
  return bad.length === 0 || bad.join(' | ');
});

await check('Bremsklappen liegen bei jedem Anzug am Rücken an', async () => {
  onFoot(0);
  const THREE = await import('three');
  const { player } = game;
  const bad = [];
  for (const { suit } of [...game.stands, ...game.cores]) {
    player.setSuit(suit);
    player.finishSuitUp();
    run(0.5);
    player.group.updateMatrixWorld(true);
    const hinges = player.panels.map(p => p.hinge);
    const back = player.pieces.map(p => p.mesh).filter(m => m.visible && m.parent === player.waist);
    for (const hinge of hinges) {
      if (!hinge.children.some(m => m.visible)) continue; // Anzüge mit Rückenkasten haben keine
      const { x, y, z } = hinge.position;
      const from = player.waist.localToWorld(new THREE.Vector3(x, y, 1));
      const to = player.waist.localToWorld(new THREE.Vector3(x, y, 0));
      const hit = new THREE.Raycaster(from, to.sub(from).normalize()).intersectObjects(back, false)[0];
      const gap = hit ? z - player.waist.worldToLocal(hit.point.clone()).z : 1;
      if (Math.abs(gap) > 0.012) bad.push(`${player.suit.id}: ${gap.toFixed(3)}`);
    }
  }
  player.setSuit(usual);
  player.finishSuitUp();
  return bad.length === 0 || bad.join(' | ');
});

await check('Offenes Menü schützt vor Schüssen, die schon fliegen', () => {
  fresh();
  press('KeyT');
  shootMe();
  press('KeyT');
  return same(game.player.vigor.value, 100);
});

await check('Auf dem Landedeck greift keine Stadtdrohne an', () => {
  fresh();
  const { player } = game;
  const attacked = up => {
    player.position.set(TOWER_AT.x, TOWER_AT.deck + up, TOWER_AT.z);
    const hunter = foeAt('hunter', 50);
    game.step(0);
    return hunter.mode === 'attack';
  };
  return same([attacked(2), attacked(40)], [false, true]);
});

await check('Turm: Landebahn trägt, Einflughalle ist frei, Bogen und Kanzel sind fest', async () => {
  const { world, player } = game;
  const { HATCH } = await import('./tower.js');
  const at = (x, y, z) => player.position.clone().set(TOWER_AT.x + x * Math.cos(TOWER_AT.yaw) + z * Math.sin(TOWER_AT.yaw), y, TOWER_AT.z - x * Math.sin(TOWER_AT.yaw) + z * Math.cos(TOWER_AT.yaw));
  const { deck } = TOWER_AT;
  const floors = [-44, -30, -15, 0, 8].map(z => { const p = at(0, deck + 2, z); return Math.abs(world.floorAt(p.x, p.z, p.y) - deck) < 0.05; });
  const way = [-60, -40, -20, 0, 8].some(z => [2, 8].some(up => world.blocked(at(0, deck + up, z))));
  const solid = [[deck + 16, -10], [deck + 50, 33], [60, -15], [100, 20]].every(([y, z]) => world.blocked(at(0, y, z)));
  const free = [[deck - 12, -40], [deck + 45, 10], [HATCH.bottom + 3, HATCH.front - 4]].some(([y, z]) => world.blocked(at(0, y, z)));
  return same([floors.every(Boolean), way, solid, free], [true, false, true, false]);
});

await check('Turm: Ring und A sind auf beiden Seiten fest', () => {
  const { world, player } = game;
  const at = (x, y, z) => player.position.clone().set(TOWER_AT.x + x * Math.cos(TOWER_AT.yaw) + z * Math.sin(TOWER_AT.yaw), TOWER_AT.deck + 11.5 + y, TOWER_AT.z - x * Math.sin(TOWER_AT.yaw) + z * Math.cos(TOWER_AT.yaw));
  const sides = [-1, 1].map(side => {
    const solid = [[17.9, 9, 21], [17.9, -9, 21], [17.9, 0, 12], [17.9, 0, 30], [18.6, 0, 21 - side * 2], [18.6, -8, 21 + side * 5]].every(([x, y, z]) => world.blocked(at(side * x, y, z)));
    const free = [[17.9, 0, 9], [17.9, 11.5, 21], [19.8, 0, 21]].some(([x, y, z]) => world.blocked(at(side * x, y, z)));
    return solid && !free;
  });
  return same(sides, [true, true]);
});

await check('Abschuss mit Aufstieg: Drohne kommt nicht sofort zurück', () => {
  beginner();
  game.progress.xp = 540;
  const drone = game.world.drones[1];
  game.world.hurt(drone, 1);
  game.step(0);
  const seen = [game.progress.level, drone.kind, drone.respawn > 10, drone.group.visible];
  game.squad.update(13, { peace: true });
  return same([...seen, drone.group.visible, drone.hp], [5, 'hunter', true, false, true, 3]);
});

await check('Heimkehrer finden zurück in ihre Runde', () => {
  fresh();
  const hunter = foeAt('hunter', 50);
  const { squad, world } = game;
  hunter.group.position.y += 40;
  hunter.mode = 'return';
  for (let t = 0; t < 20; t += 0.05) { world.time += 0.05; squad.update(0.05, { peace: true }); }
  return same(hunter.mode, 'patrol');
});

await check('Lebensbalken nur bei Angeschlagenen', () => {
  fresh();
  const hunter = foeAt('hunter', 100);
  const seen = [hunter.bar.visible];
  game.world.hurt(hunter, 1);
  game.squad.update(0, { peace: true });
  seen.push(hunter.bar.visible);
  game.squad.reset();
  return same([...seen, hunter.bar.visible], [false, true, false]);
});

await check('Integrität steht in beiden Ansichten, Warnung unter 35', () => {
  fresh();
  const { player } = game;
  const draw = CanvasRenderingContext2D.prototype.fillText;
  const read = () => {
    const words = [];
    CanvasRenderingContext2D.prototype.fillText = function (word, ...rest) { words.push(String(word)); return draw.call(this, word, ...rest); };
    game.step(0);
    CanvasRenderingContext2D.prototype.fillText = draw;
    return words;
  };
  const seen = [];
  for (const inside of [false, true]) {
    if (player.helmetView !== inside) press('KeyV');
    player.vigor.reset();
    player.vigor.hit(70);
    const low = read();
    seen.push(low.includes('Integrität'), inside ? low.includes('Integrität niedrig') : low.includes('30'));
  }
  press('KeyV');
  return seen.every(Boolean) || seen;
});

await check('Treffer färben den Bildrand kurz rot', () => {
  fresh();
  for (let i = 0; i < 60; i++) game.step(0.05); // Rand vom vorigen Treffer abklingen lassen
  const before = Number(document.querySelector('#hurt').style.opacity);
  shootMe();
  game.step(0);
  const after = Number(document.querySelector('#hurt').style.opacity);
  for (let i = 0; i < 40; i++) game.step(0.05);
  return same([before, after > 0.4, Number(document.querySelector('#hurt').style.opacity) < 0.05], [0, true, true]);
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
  station.show('Test', player.mods[0], [], 0xffffff);
  const root = document.querySelector('#station');
  const click = id => root.querySelector(`[data-id="${id}"]`).click();
  const seen = [root.querySelectorAll('.card').length, root.querySelectorAll('.slots button').length, root.querySelectorAll('.swatch, .chip, [role=tab]').length];
  click('slot-2'); click('ability-core');
  const placed = [...player.suit.abilities];
  click('ability-dash');
  const swapped = [...player.suit.abilities];
  station.close();
  return same([seen, placed, swapped], [[3, 3, 0], ['dash', 'swarm', 'core'], ['core', 'swarm', 'dash']]);
});

await check('Anzug-Terminal öffnet mit leerer Taste', () => {
  game.player.mods[game.player.suitIndex].abilities = ['dash', 'swarm', null];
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
  station.show('Test', player.mods[0], [], 0xffffff); attempt('Werkstatt'); station.close();
  press('KeyT', { ctrlKey: true }); seen.Strg = skilltree.open; skilltree.close();
  for (const [name, object] of Object.entries({ lift, launch, dresser })) {
    Object.defineProperty(object, 'active', { value: true, configurable: true, writable: true });
    attempt(name);
    delete object.active;
  }
  return Object.values(seen).some(Boolean) ? seen : true;
});

await step('28 Knoten mit Name und Zustand', async () => {
  await setup('nova');
  await page.keyboard.press('t');
  const labels = await page.locator(`${TREE} [data-id]`).evaluateAll(list => list.map(n => n.getAttribute('aria-label')));
  const wanted = ['Suchpulse, freigeschaltet', 'Weite Welle, freischaltbar', 'Schwere Pulse, gesperrt', 'Kettenblitz, freischaltbar', 'Unibeam, gesperrt'];
  return (labels.length === 28 && wanted.every(label => labels.includes(label))) || labels;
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

await check('Menü schnell zu und wieder auf: späte Mausbindung wird gelöst', async () => {
  const { skilltree, board } = game;
  const late = async reopen => {
    let grant;
    skilltree.close();
    await new Promise(done => setTimeout(done));
    fresh();
    press('KeyT');
    lockCalls.wait = new Promise(done => { grant = done; });
    press('KeyT');
    if (reopen) press(reopen);
    lockCalls.freed = 0;
    grant();
    await new Promise(done => setTimeout(done));
    lockCalls.wait = null;
    skilltree.close();
    board.close();
    return lockCalls.freed;
  };
  return same([await late('KeyT'), await late('KeyJ'), await late()], [1, 1, 0]);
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
  return JSON.stringify(seen) === JSON.stringify([[true, 'Dir fehlt 1 Punkt'], [true, 'Braucht zuerst: Stoßwelle'], [true, 'Braucht zuerst: Stoßwelle'], [true, 'Braucht zuerst: 5 Skills aus dem Ast Stärke']]) || seen;
});

await step('Belegen im Baum hält über das Neuladen', async () => {
  await setup('core');
  await page.evaluate(() => { game.player.mods[game.player.suitIndex].abilities = ['dash', 'swarm', null]; game.applyProgress(); game.gainXp(0); });
  await page.keyboard.press('t');
  await node('core').click();
  await page.locator(`${TREE} [data-slot="2"]`).click();
  const before = await page.evaluate(() => game.player.suit.abilities[2]);
  await open();
  const after = await page.evaluate(() => [game.player.mods[game.player.suitIndex].abilities[2], game.progress.has('core')]);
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
  await page.evaluate(() => { game.player.mods[game.player.suitIndex].abilities = ['dash', 'swarm', null]; game.applyProgress(); });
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
  station.show('Test', player.mods[0], [{ label: 'Ausdauer', value: 1.36, text: '9.5 s' }], 0xffffff);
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
  const hint = (...skills) => {
    fresh();
    game.progress.xp = 16500;
    for (const id of skills) if (!game.progress.buy(id)) throw new Error(id);
    game.applyProgress();
    game.step(0);
    return text('#treeHint');
  };
  const all = ['swarm8', 'nova', 'nova90', 'chain', 'meteor', 'pulse', 'plate', 'unibeam', 'dash2', 'slow', 'slowfree', 'phase', 'counter', 'thrust', 'recover', 'timestop', 'core', 'corefix', 'magnet', 'magnetfuel', 'nanites', 'buddy', 'charge', 'hull', 'mend', 'shield'];
  const seen = [hint(), hint(...all)];
  press('KeyT');
  seen.push(text('#skilltree header p'));
  press('KeyT');
  return same(seen, ['Skilltree (33)', 'Skilltree', '1 Punkt übrig']);
});

await page.evaluate(() => {
  window.accept = type => {
    fresh();
    game.missions.refill();
    game.missions.accept(game.missions.offers.find(o => o.type === type));
    return game.missions;
  };
  window.runMission = seconds => { for (let t = 0; t < seconds; t += 0.05) game.missions.update(0.05); };
});

await check('Verbrecher: drei Wellen, am Ende der Anführer', () => {
  const missions = accept('crooks');
  const waves = [];
  for (let i = 0; i < 5 && missions.active; i++) {
    const alive = missions.foes.filter(f => f.hp > 0);
    waves.push(alive.length, Math.max(...alive.map(f => f.hp)));
    alive.forEach(f => f.strike(99));
    runMission(0.1);
  }
  return same([waves.length, waves[2] > waves[0], waves[5] >= 40, missions.active], [6, true, true, null]);
});

await check('Riesendrohne: zweimal Schild mit Begleitern', () => {
  const missions = accept('boss');
  const boss = missions.foes[0];
  const full = boss.hp;
  const seen = [];
  for (const left of [2 / 3, 1 / 3]) {
    boss.strike(boss.hp - full * left + 1);
    runMission(0.1);
    const guards = missions.foes.filter(f => f !== boss && f.hp > 0);
    const before = boss.hp;
    boss.strike(10);
    seen.push(guards.length, boss.hp === before);
    guards.forEach(f => f.strike(99));
    runMission(0.1);
    boss.strike(10);
    seen.push(boss.hp < before);
  }
  const jump = boss.hp;
  boss.strike(999);
  runMission(0.1);
  return same([full >= 200, ...seen, jump > 0, missions.active], [true, 2, true, true, 3, true, true, true, null]);
});

await check('Lebensbalken der Riesendrohne: nur in ihrem Einsatz, mit Schild', () => {
  const box = document.querySelector('#boss');
  const read = () => { game.step(0.02); return [box.hidden, box.classList.contains('shielded'), text('#bossState'), Number(box.style.getPropertyValue('--life')).toFixed(2)]; };
  accept('crooks');
  game.step(0.02);
  const seen = [box.hidden];
  game.missions.cancel();
  const missions = accept('boss');
  const [boss] = missions.foes;
  seen.push(read());
  boss.strike(21);
  seen.push(read());
  boss.strike(999);
  seen.push(read());
  missions.foes[1].strike(99);
  seen.push(read()[2]);
  missions.cancel();
  seen.push(read()[0]);
  return same(seen, [true, [false, false, '100 %', '1.00'], [false, false, '90 %', '0.90'], [false, true, 'Schild aktiv, noch 2 Begleiter', '0.67'], 'Schild aktiv, noch 1 Begleiter', true]);
});

await check('Riesendrohne trifft, wer in Sichtweite stillsteht', () => {
  const missions = accept('boss');
  const { player } = game;
  const at = missions.active.target.clone().sub(TOWER_AT).setY(0).normalize().multiplyScalar(100);
  player.position.set(TOWER_AT.x + at.x, missions.active.target.y, TOWER_AT.z + at.z);
  runMission(6);
  const { value } = player.vigor;
  missions.cancel();
  return value <= 87.5 || value; // mindestens zwei Treffer
});

await check('Riesendrohne: ein großer Treffer überspringt keinen Schild', () => {
  const missions = accept('boss');
  missions.foes[0].strike(9999);
  runMission(0.1);
  return same([!!missions.active, missions.foes.filter(f => f.hp > 0).length], [true, 3]);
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

// ---------- Etappe 3: neue Fähigkeiten und Ults ----------

await page.evaluate(() => {
  window.POWER = ['swarm8', 'nova', 'chain', 'meteor'];
  window.AGILITY = ['dash2', 'slow', 'slowfree', 'phase', 'counter'];
  window.SUPPORT = ['core', 'corefix', 'magnet', 'nanites', 'buddy'];
  // Drohnen als ruhige Ziele in einer Reihe, der Rest weit weg
  window.line = (count, gap, hp = 50) => game.world.drones.map((d, i) => {
    d.respawn = 0;
    d.hp = hp;
    d.group.position.copy(game.player.position);
    if (i < count) d.group.position.z -= gap * (i + 1); else d.group.position.y += 5000;
    return d;
  });
  window.charge = () => { game.ults.charge = 100; };
});

await check('Alle Ults lassen sich zusammen freischalten und im Baum wechseln', () => {
  fresh(...POWER, 'unibeam', ...AGILITY, 'timestop', ...SUPPORT, 'shield');
  const { ults, skilltree } = game;
  const got = [game.progress.ults.length, ults.chosen];
  ults.charge = 70;
  press('KeyT');
  for (const id of ['timestop', 'shield', 'unibeam', 'timestop']) {
    document.querySelector(`#skilltree [data-id="${id}"]`).click();
    document.querySelector('#skilltree [data-slot="ult"]').click();
    got.push(ults.chosen);
  }
  skilltree.close();
  press('KeyZ');
  press('KeyY');
  got.push(ults.chosen, ults.charge, JSON.parse(localStorage.getItem('kestrel-beta-anzuege-v1'))[game.player.suit.id].ult);
  return same(got, [3, 'unibeam', 'timestop', 'shield', 'unibeam', 'timestop', 'timestop', 70, 'timestop']);
});

await check('Kettenblitz trifft fünf, jeden einmal, und springt nicht zu weit', () => {
  fresh(...POWER);
  bind('chain');
  const { deck, player } = game;
  const hp = () => game.world.drones.map(d => 50 - d.hp).filter(Boolean);
  line(7, 40);
  deck.use(0, ahead(player));
  const near = hp();
  deck.reset();
  line(3, 70);
  deck.use(0, ahead(player));
  return same([near, hp(), Math.round(player.energy)], [[3, 3, 3, 3, 3], [3], 40]);
});

await check('Meteorschlag: Einschlag am Boden, auf Wasser und auf Dächern', () => {
  const got = [];
  const { deck, player, world } = game;
  for (const [x, z] of [[0, 0], [30, 20], [-200, 150], [world.spawn.x ?? 0, 5], [0, 900]]) {
    fresh(...POWER);
    bind('meteor');
    player.position.set(x, 250, z);
    player.update(0.02, { forward: 0, right: 0, up: 0, boost: false }, game.look);
    if (!deck.use(0, ahead(player))) return 'zündet nicht';
    let hit = 0;
    const { drones } = world;
    for (const d of drones) { d.respawn = 0; d.hp = 50; d.group.position.y = 5000; }
    for (let t = 0; t < 5 && deck.active.meteor; t += 0.02) {
      player.update(0.02, { forward: 0, right: 0, up: 0, boost: false }, game.look);
      drones[0].group.position.copy(player.position).x += 30;
      drones[1].group.position.copy(player.position).x += 40;
      deck.update(0.02, 0.02);
    }
    hit = [50 - drones[0].hp, 50 - drones[1].hp, deck.active.meteor, player.velocity.length() < 1, player.position.y > -1, player.vigor.value];
    got.push(hit);
  }
  return same(got, got.map(() => [5, 0, 0, true, true, 100]));
});

await check('Phasensprung landet immer im Freien', () => {
  fresh(...AGILITY);
  bind('phase');
  const { deck, player, world } = game;
  const way = ahead(player);
  let jumps = 0;
  for (let i = 0; i < 600; i++) {
    const angle = i * 2.4;
    player.position.set(Math.cos(angle) * i * 0.9, 2 + (i * 7) % 120, Math.sin(angle) * i * 0.9);
    if (!deck.free(player.position)) continue;
    const from = player.position.clone();
    way.set(Math.sin(i), Math.sin(i * 1.7) * 0.8, Math.cos(i)).normalize();
    deck.cooldowns = {};
    player.energy = 100;
    if (!deck.use(0, way)) continue;
    jumps++;
    if (!deck.free(player.position) || from.distanceTo(player.position) > 25.1) return [i, player.position.toArray()];
  }
  return jumps > 200 || jumps;
});

await check('Naniten: 50 Integrität in fünf Sekunden', () => {
  fresh(...SUPPORT);
  bind('nanites');
  const { deck, player } = game;
  player.vigor.value = 20;
  deck.use(0, ahead(player));
  for (let i = 0; i < 70; i++) deck.update(0.1, 0.1);
  return Math.abs(player.vigor.value - 70) < 0.01 || player.vigor.value;
});

await check('Begleitdrohne: 20 Sekunden, ein Schuss pro Sekunde, verschwindet beim Zurücksetzen', () => {
  fresh(...SUPPORT);
  bind('buddy');
  const { deck, player, progress, applyProgress } = game;
  const [target] = line(1, 40);
  deck.use(0, ahead(player));
  for (let i = 0; i < 250; i++) deck.update(0.1, 0.1);
  const shots = 50 - target.hp;
  deck.reset();
  player.energy = 100;
  deck.use(0, ahead(player));
  deck.update(0.1, 0.1);
  const seen = deck.buddyDrone.group.visible;
  progress.reset();
  applyProgress();
  deck.update(0.1, 0.1);
  return (shots >= 18 && shots <= 21 && seen && !deck.buddyDrone.group.visible) || [shots, seen];
});

await check('Konterrolle: Schuss fliegt zurück, auch ohne Schützen kein Fehler', () => {
  const run = (skills, gone) => {
    fresh(...skills);
    const { missions, player } = game;
    const [owner] = line(1, 30);
    missions.bolt(owner.group.position.clone(), { speed: 80, lead: 0, owner });
    player.roll = 5;
    for (let i = 0; i < 200; i++) {
      if (gone && missions.bolts.some(b => b.back)) owner.respawn = 9;
      missions.updateBolts(0.02);
    }
    const left = missions.bolts.filter(b => b.life > 0).length;
    player.roll = 0;
    return [50 - owner.hp, left, player.vigor.value];
  };
  return same([run(AGILITY), run(AGILITY.slice(0, 4)), run(AGILITY, true)].map(r => [r[0], r[2]]), [[2, 100], [0, 100], [0, 100]]);
});

await check('Ladung: Treffer, Abschuss, Ring und Einsatz, nicht während der Ult', () => {
  fresh(...POWER, 'unibeam');
  const { ults, world, squad } = game;
  ults.charge = 0;
  world.scored = 0;
  const [drone] = line(1, 40);
  squad.dress(drone, 'hunter');
  drone.respawn = 0;
  world.hurt(drone, 1);
  world.hurt(drone, 99);
  world.hurt(drone, 99);
  ults.gain(world.scored);
  const hits = ults.charge;
  world.scored = 0;
  ults.gain(500);
  const full = ults.charge;
  ults.use();
  ults.gain(50);
  const during = ults.charge;
  ults.stop();
  fresh();
  ults.charge = 0;
  ults.gain(50);
  return same([hits, full, during, ults.charge], [9, 100, 0, 0]);
});

await check('Ult: nur geladen, nur draußen, nur im Anzug', () => {
  fresh(...POWER, 'unibeam');
  const { ults, player, world } = game;
  const got = [];
  ults.charge = 99;
  got.push(ults.use());
  charge();
  world.setUnderground(true);
  got.push(ults.use());
  world.setUnderground(false);
  got.push(ults.use(), ults.use(), ults.charge);
  ults.stop();
  return same(got, [false, false, true, false, 0]);
});

await check('Unibeam: 25 Schaden pro Sekunde in der Linie, endet nach vier Sekunden', () => {
  fresh(...POWER, 'unibeam');
  const { ults, player } = game;
  const [a, b, c] = line(3, 45, 500);
  c.group.position.x += 30;
  charge();
  ults.use();
  const aim = player.position.clone();
  aim.z -= 150;
  aim.y += 1.1;
  for (let i = 0; i < 100 && ults.active; i++) ults.update(0.05, aim);
  const [x, y] = [500 - a.hp, 500 - b.hp];
  return (x > 90 && x <= 101 && y > 90 && y <= 101 && c.hp === 500 && !ults.beam.group.visible) || [x, y, 500 - c.hp, ults.active];
});

await check('Unibeam im Spiel: zieht zum erfassten Ziel, Kamera weicht aus und kehrt zurück', () => {
  fresh(...POWER, 'unibeam');
  const { ults, player, look, step, squad, world, camera } = game;
  look.yaw = look.pitch = 0;
  player.position.y = 300; // unter der Flugdecke
  const [drone] = line(1, 40);
  squad.dress(drone, 'scout'); // greift nicht an, bleibt also im Bild
  drone.mode = 'patrol';
  const homes = world.drones.map(d => d.home.clone());
  for (const d of world.drones) d.home.y += 5000;
  drone.home.set(player.position.x + 6, player.position.y + 3, player.position.z - 40);
  drone.phase = Math.PI / 2 - world.time * 0.35;
  for (let i = 0; i < 40; i++) step(0.05); // Ziel erfassen
  drone.hp = 500;
  charge();
  const used = ults.use();
  for (let i = 0; i < 20; i++) step(0.05);
  const shifted = camera.position.x - player.position.x;
  const damage = 500 - drone.hp;
  ults.stop();
  world.drones.forEach((d, i) => d.home.copy(homes[i]));
  for (let i = 0; i < 60; i++) step(0.05);
  return (used && damage > 15 && shifted > 2 && Math.abs(camera.position.x - player.position.x) < 0.5) || [used, damage, shifted];
});

await check('Nano-Schild hält jeden Schuss auf, danach nicht mehr', () => {
  fresh(...SUPPORT, 'shield');
  const { ults, player, missions } = game;
  const [owner] = line(1, 60);
  const fire = () => { for (let i = 0; i < 10; i++) missions.bolt(owner.group.position.clone(), { speed: 80, lead: 0, reach: 1.7, owner }); for (let i = 0; i < 60; i++) missions.updateBolts(0.02); };
  charge();
  ults.use();
  ults.update(0.05, player.position);
  const dome = ults.dome.group.visible;
  fire();
  const inside = player.vigor.value;
  for (let i = 0; i < 90; i++) ults.update(0.1, player.position);
  fire();
  return (dome && inside === 100 && !ults.active && !ults.dome.group.visible && player.vigor.value < 100) || [dome, inside, ults.active, player.vigor.value];
});

await check('Timestop: Welt steht, Figur fliegt, Rundenzeit läuft, Schüsse harmlos', () => {
  fresh(...AGILITY, 'timestop');
  const { ults, player, missions, world, step, keys, squad } = game;
  squad.setLevel(15);
  missions.refill();
  missions.accept(missions.offers.find(o => o.type === 'boss'));
  step(0.05);
  world.lapRunning = true;
  world.lapTime = 0;
  charge();
  if (!ults.use()) return 'zündet nicht';
  const drones = () => JSON.stringify([...world.drones, ...missions.foes].map(d => d.group.position.toArray()));
  missions.bolt(player.position.clone().setY(player.position.y + 1), { speed: 0, reach: 3 });
  const [before, left, from] = [drones(), missions.active.left, player.position.clone()];
  keys.add('KeyW');
  for (let i = 0; i < 40; i++) step(0.05);
  keys.delete('KeyW');
  const got = [before === drones(), missions.active.left === left, player.position.distanceTo(from) > 10, Math.abs(world.lapTime - 2) < 0.01, player.vigor.value, document.body.classList.contains('timestop')];
  for (let i = 0; i < 70; i++) step(0.05);
  got.push(ults.active, before !== drones(), document.body.classList.contains('timestop'));
  world.lapRunning = false;
  missions.cancel();
  return same(got, [true, true, true, true, 100, true, null, true, false]);
});

await check('Neustart und Zurücksetzen beenden die Ult, die Ladung überlebt R', () => {
  fresh(...SUPPORT, 'shield');
  const { ults, progress, applyProgress } = game;
  charge();
  press('KeyR');
  const kept = ults.charge;
  fresh(...SUPPORT, 'shield');
  charge();
  const used = ults.use();
  progress.reset();
  applyProgress();
  return same([kept, used, ults.active, ults.chosen, ults.dome.group.visible], [100, true, null, null, false]);
});

// ---------- Finisher ----------

await page.evaluate(() => {
  // Freie Straße für die Bodenfinisher; Gegner knapp davor, alle übrigen weit weg
  window.arena = (air, kind = 'scout') => {
    fresh();
    const { player, world, missions, squad, finisher, look } = game;
    finisher.stop();
    finisher.charge = 0;
    finisher.next = null;
    look.yaw = look.pitch = 0;
    if (!air) {
      const { from } = missions.offers.find(o => o.type === 'crooks').plan;
      player.position.set(from.x, world.floorAt(from.x, from.z, from.y + 1), from.z);
      player.flying = false;
    }
    const [drone, ...rest] = world.drones;
    squad.dress(drone, kind);
    drone.respawn = 0;
    drone.group.visible = true;
    drone.group.position.copy(player.position).add({ x: 2, y: 6, z: -22 });
    for (const d of rest) d.group.position.set(0, 6000, 0);
    return drone;
  };
  window.playOut = () => { for (let i = 0; i < 700 && game.finisher.active; i++) game.step(1 / 30); return !game.finisher.active; };
});

await check('Finisher: Schaden lädt die Leiste, B zündet erst bei 100 %', () => {
  const drone = arena(true, 'breaker');
  const { finisher, world, step } = game;
  world.dealt = 0;
  world.hurt(drone, 2);
  step(0.01);
  const some = finisher.charge;
  press('KeyB');
  const early = finisher.active;
  finisher.gain(500);
  const full = [finisher.charge, finisher.ready];
  step(0.01);
  const shown = document.querySelector('#finish').classList.contains('ready');
  press('KeyB');
  const got = [some, early, ...full, shown, finisher.active, finisher.charge, document.body.classList.contains('cine')];
  finisher.stop();
  return same(got, [5, false, 100, true, true, true, 0, true]);
});

await check('Finisher: am Boden kommen genau die sechs Bodenfinisher, in der Luft die sechs anderen', async () => {
  const { FINISHERS } = await import('./choreo.js');
  const bad = [];
  for (const air of [false, true]) {
    const drone = arena(air);
    game.finisher.bags[air] = [];
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      drone.respawn = 0;
      game.finisher.fill();
      if (!game.finisher.use(drone)) return 'zündet nicht';
      seen.add(game.finisher.play.finisher.id);
      game.finisher.stop();
      game.player.flying = air;
    }
    const wanted = FINISHERS.filter(f => f.air === air).map(f => f.id);
    if (!same([...seen].sort(), wanted.sort()) || seen.size !== 6) bad.push([air, ...seen]);
  }
  return bad.length === 0 || bad;
});

for (const air of [false, true]) await check(`Finisher: alle sechs ${air ? 'in der Luft' : 'am Boden'} laufen durch und zerstören die Drohne`, async air => {
  const { FINISHERS } = await import('./choreo.js');
  const { finisher, player, camera, world } = game;
  const bad = [];
  for (const [i, f] of FINISHERS.filter(f => f.air === air).entries()) {
    const drone = arena(air, ['scout', 'hunter', 'breaker'][i % 3]);
    finisher.fill(f);
    if (!finisher.use(drone)) { bad.push(`${f.id} zündet nicht`); continue; }
    if (finisher.play.finisher !== f) bad.push(`${f.id} vertauscht`);
    const done = playOut();
    const { position } = player;
    const stuck = world.solid(position.clone().setY(position.y + 1));
    if (!done || drone.respawn <= 0 || player.act || player.flying !== air || stuck || document.body.classList.contains('cine') || !document.querySelector('#cine').hidden || finisher.charge !== 0) bad.push([f.id, done, drone.respawn, player.flying, stuck, finisher.charge]);
    if (![...position.toArray(), ...camera.position.toArray(), player.lean.x, player.bank.x].every(Number.isFinite)) bad.push(`${f.id} keine Zahl`);
    if (player.vigor.value !== 100) bad.push(`${f.id} verletzt`);
  }
  return bad.length === 0 || bad;
}, air);

await check('Finisher: Welt steht, Tasten sind gesperrt, danach steuert man wieder', () => {
  const drone = arena(true);
  const { finisher, player, world, missions, keys, step } = game;
  finisher.fill();
  finisher.use(drone);
  const others = () => JSON.stringify(world.drones.slice(1).map(d => d.group.position.toArray()));
  const before = others();
  missions.bolt(player.position.clone().setY(player.position.y + 1), { speed: 0, reach: 3 });
  press('KeyT');
  for (let i = 0; i < 20; i++) step(0.05);
  const got = [others() === before, player.vigor.value, game.skilltree.open, finisher.active];
  press('Enter');
  got.push(finisher.active, drone.respawn > 0);
  missions.bolts.forEach(b => { b.life = 0; });
  const from = player.position.clone();
  keys.add('KeyW');
  for (let i = 0; i < 20; i++) step(0.05);
  keys.delete('KeyW');
  got.push(player.position.distanceTo(from) > 5);
  return same(got, [true, 100, false, true, false, true, true]);
});

await check('Finisher: Neustart bricht ab und lässt den Gegner heil an seinem Platz', () => {
  const drone = arena(true);
  const { finisher, step, player } = game;
  const home = drone.group.position.clone();
  finisher.fill();
  finisher.use(drone);
  for (let i = 0; i < 10; i++) step(0.05);
  const moved = finisher.active;
  finisher.stop();
  return same([moved, finisher.active, drone.respawn > 0, drone.group.position.distanceTo(home) < 0.01, player.act], [true, false, false, true, null]);
});

await check('Finisher: kein Gegner in der Nähe oder Schild davor, die Ladung bleibt', () => {
  const drone = arena(true);
  const { finisher } = game;
  finisher.fill();
  drone.group.position.y += 3000;
  const far = finisher.use();
  drone.group.position.y -= 3000;
  drone.shield = {};
  const shielded = finisher.use(drone);
  drone.shield = null;
  return same([far, shielded, finisher.charge], [false, false, 100]);
});

for (const type of ['boss', 'crooks']) await check(`Finisher gegen Einsatzgegner: ${type}`, type => {
  arena(true);
  const { finisher, missions, squad, world, player, step } = game;
  squad.setLevel(15);
  missions.refill();
  missions.accept(missions.offers.find(o => o.type === type));
  world.drones.forEach(d => d.group.position.set(0, 6000, 0));
  for (const o of missions.foes) o.shield = null;
  let foe;
  for (let i = 0; i < 60 && !foe; i++) {
    const near = missions.foes.find(f => f.actor);
    if (near) player.position.copy(near.group.position).add({ x: 0, y: 25, z: 15 });
    player.flying = true;
    step(0.05);
    foe = missions.foes.find(f => finisher.fits(f));
  }
  if (!foe) return `keiner passt: ${missions.foes.length}`;
  const before = foe.hp;
  const home = foe.group.position.clone();
  finisher.fill();
  if (!finisher.use(foe)) return 'zündet nicht';
  const done = playOut();
  const got = [done, foe.respawn > 0 || !missions.foes.includes(foe) || foe.hp < before, foe.group.position.distanceTo(home) < 40];
  missions.cancel();
  return same(got, [true, true, true]);
}, type);

// ---------- Effekte ----------

await check('Effekte räumen sich auf und ihr Vorrat wächst bei Wiederholung nicht', () => {
  const { effects, player, deck, look, step } = game;
  const all = ['swarm', 'nova', 'chain', 'dash', 'slow', 'phase', 'core', 'magnet', 'nanites', 'buddy'];
  fresh('swarm8', 'nova', 'chain', 'meteor', 'unibeam', 'dash2', 'slow', 'slowfree', 'phase', 'timestop', 'core', 'corefix', 'magnet', 'nanites', 'buddy', 'shield');
  effects.reset();
  const stock = () => Object.values(effects.fx.pool).reduce((n, list) => n + list.length, effects.fx.live.length);
  const round = () => {
    let peak = 0;
    for (const id of all) {
      player.position.set(-60, 90, 60);
      look.yaw = look.pitch = 0;
      bind(id);
      player.energy = 100;
      deck.use(0, ahead(player));
      for (let i = 0; i < 12; i++) step(0.05);
      peak = Math.max(peak, effects.fx.live.length);
    }
    deck.reset();
    for (let i = 0; i < 120; i++) step(0.05);
    return peak;
  };
  const peak = round();
  const { auras } = deck;
  const clean = [effects.fx.live.length, effects.ghosts.ghosts.filter(g => g.life > 0).length, auras.shell.visible, auras.field.visible, auras.shroud.visible, auras.nanites.group.visible, auras.dials.some(d => d.mesh.visible)];
  const after = stock();
  round();
  round();
  return same([peak > 5, ...clean, stock() <= after * 1.5], [true, 0, 0, false, false, false, false, false, true]);
});

await check('Browser-Cache: jede Spieldatei wird mit ihrer Kennung geladen', () => {
  const files = performance.getEntriesByType('resource').map(e => new URL(e.name)).filter(u => u.pathname.includes('/beta/') && u.pathname.endsWith('.js'));
  const bare = files.filter(u => !/^\?v=[0-9a-f]{10}$/.test(u.search)).map(u => u.pathname);
  return same([files.length > 40, bare, /Stand \d/.test(text('#stand'))], [true, [], true]);
});

await check('Alte Spielstände: Belegung von Zunder und Nano-Anzug zieht zu Mark 22 und Mark 50 um', async () => {
  const { loadMods } = await import('./mods.js');
  const [now, old] = ['kestrel-beta-anzuege-v1', 'kestrel-beta-mods-v1'];
  const before = localStorage.getItem(now);
  localStorage.removeItem(now);
  localStorage.setItem(old, JSON.stringify([{ abilities: ['nova'] }, {}, {}, { abilities: ['core', 'dash'], ult: 'shield' }, {}, {}, { abilities: ['magnet'] }]));
  const mods = loadMods();
  localStorage.removeItem(old);
  localStorage.setItem(now, before);
  return same([mods.length, mods[game.player.suitIndex], mods[game.player.suitIndex + 1].abilities[0], mods.at(-2)], [51, { abilities: ['magnet', null, null], ult: null }, 'dash', { abilities: ['core', 'dash', null], ult: 'shield' }]);
});

// ---------- Entwicklerkonsole ----------

await page.evaluate(() => { fresh(); });
await page.keyboard.press('F2');
await check('Konsole ohne Freigabe: nur die eigene Kennung, kein Befehl', async () => {
  const { konsole, pass, dev } = game;
  await pass.ready;
  konsole.run('gott');
  return same([konsole.open, konsole.form.checkVisibility(), konsole.closed.checkVisibility(), text('#konsole code') === pass.key, dev.god], [true, false, true, true, false]);
});
await check('Konsole mit Freigabe: Befehle wirken', async () => {
  const { konsole, pass, dev, progress, player, world } = game;
  pass.owner = pass.key;
  await pass.check();
  const answer = async line => { konsole.run(line); await new Promise(done => setTimeout(done)); return konsole.log.lastChild; };
  const bad = [];
  const good = async line => { const p = await answer(line); if (p.className !== 'good') bad.push(`${line}: ${p.textContent}`); };
  const before = [progress.xp, progress.owned.size];
  await good('level 10');
  if (progress.level !== 10) bad.push('level');
  await good('alles');
  if (progress.ults.length !== 3 || progress.canBuy || !['dash', 'phase', 'meteor'].every(id => progress.abilities.includes(id))) bad.push(`alles: ${progress.abilities.length} ${progress.ults.length}`);
  await good('zurück');
  if (!same([progress.xp, progress.owned.size], before)) bad.push('zurück');
  await good('gott');
  await good('anzug mark43');
  if (!player.suited || player.suit.id !== 'mark43') bad.push('anzug');
  await good('tp 100 200 100');
  player.vigor.hit(1000);
  game.step(0.02);
  if (player.dead || Math.abs(player.position.y - 200) > 5) bad.push(`gott ${player.position.y}`);
  await good('drohnen weg');
  await good('drohnen jäger');
  await good('einsatz katze');
  await good('tp einsatz');
  await good('sieg');
  for (const line of ['tp hoch', 'tp turm', 'tp halle', 'energie', 'sofort', 'heilen', 'tempo 2', 'werte', 'xp 100']) await good(line);
  if (!world.underground) bad.push('halle');
  for (const line of ['quatsch', 'level 99', 'level', 'tp', 'anzug', 'tempo 0', 'constructor']) if ((await answer(line)).className !== 'bad') bad.push(line);
  dev.stop();
  return bad.length === 0 || bad.join(' | ');
});
await check('Konsole: neue Befehle wirken, „normal“ räumt auf', async () => {
  const { konsole, dev, progress, player, world, missions, squad, ults } = game;
  const answer = async line => { konsole.run(line); await new Promise(done => setTimeout(done)); return konsole.log.lastChild; };
  const bad = [];
  const good = async line => { const p = await answer(line); if (p.className !== 'good') bad.push(`${line}: ${p.textContent}`); return p.textContent; };
  const expect = (name, ok) => { if (!ok) bad.push(name); };
  await answer('zurück'); // Rest aus der vorigen Prüfung
  const before = [progress.xp, progress.owned.size];
  progress.xp = 0;
  progress.reset();
  await good('skill unibeam');
  expect('skill', progress.has('unibeam') && progress.points >= 0 && progress.level < 34);
  await good('ult unibeam');
  expect('ult', ults.ready && ults.chosen === 'unibeam');
  const { finisher } = game;
  finisher.charge = 0;
  await good('finisher');
  expect('finisher', finisher.ready && finisher.next === null && dev.quick.includes('finisher'));
  finisher.charge = 0;
  await good('finisher rodeo');
  expect('finisher rodeo', finisher.ready && finisher.next?.id === 'rodeo');
  if ((await answer('finisher quatsch')).className !== 'bad') bad.push('finisher quatsch');
  finisher.charge = 0;
  finisher.next = null;
  await good('zurück');
  expect('zurück', progress.xp === 0);
  [progress.xp] = before;
  for (const line of ['tp freiheitsstatue', 'tp times square', 'tp harlem', 'tp ring', 'tp träger', 'tp villa', 'tp zurück', 'tp turm']) await good(line);
  await good('tp 10 200 30');
  await good('merken test eins');
  await good('tp harlem');
  await good('tp test eins');
  expect('merken', player.position.distanceTo({ x: 10, y: 200, z: 30 }) < 1 && await good('wo') === 'tp 10 200 30');
  await good('vergessen test eins');
  // Durch das Empire State Building
  await good('geist');
  const inside = player.position.clone().set(-43, 60, 26);
  player.position.copy(inside);
  player.velocity.set(0, 0, 0);
  game.step(0.02);
  expect('geist', world.blocked(player.position) && player.position.distanceTo(inside) < 1);
  await good('geist');
  await good('tp 0 250 0');
  await good('schub 3');
  await good('halt');
  const [time, drone] = [world.time, world.drones[0].group.position.clone()];
  for (let i = 0; i < 10; i++) game.step(0.02);
  expect('halt', world.time === time && world.drones[0].group.position.distanceTo(drone) === 0);
  await good('halt');
  await good('friedlich');
  await good('drohnen her');
  squad.dress(world.drones[1], 'breaker');
  for (let i = 0; i < 50; i++) game.step(0.02);
  expect('friedlich', world.drones.every(d => d.mode !== 'attack'));
  await good('treffer');
  game.step(0.02);
  world.hurt(world.drones[1], 1);
  expect('treffer', world.drones[1].respawn > 0);
  await good('einsatz riesendrohne');
  await good('einsatz riesendrohne');
  expect('einsatz', missions.active?.offer.type === 'boss');
  await good('abbruch');
  expect('abbruch', !missions.active);
  await good('hitbox');
  await good('anzeige');
  game.step(0.02);
  game.render();
  const lines = () => player.group.parent.children.filter(o => o.isLineSegments && o.renderOrder === 20).length;
  expect('hitbox', lines() === 1 && document.body.classList.contains('bare'));
  expect('status', (await good('status')).includes('Flugtempo mal 3'));
  await good('normal');
  expect('normal', !lines() && !document.body.classList.contains('bare') && player.thrust === 1 && !world.crush && await good('status') === 'Alles normal');
  konsole.input.value = 'tp freih';
  konsole.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
  expect('Tab', konsole.input.value === 'tp freiheitsstatue');
  konsole.input.value = '';
  await answer('hilfe hitbox');
  expect('hilfe', konsole.log.lastChild.textContent.startsWith('hitbox'));
  for (const line of ['tp atlantis', 'skill quatsch', 'schub 9', 'merken turm', 'vergessen nix', 'abbruch', 'einsatz quatsch', 'hilfe quatsch']) if ((await answer(line)).className !== 'bad') bad.push(line);
  return bad.length === 0 || bad.join(' | ');
});
await check('Für_Anton: drei Spinnen, dann die riesige, fest und still, noch einmal räumt alles weg', async () => {
  const { spiders, player, world, konsole, dev, look } = game;
  fresh();
  dev.peace = true;
  if (!player.suited) player.finishSuitUp();
  world.setUnderground(false);
  player.flying = true;
  player.velocity.set(0, 0, 0);
  player.position.set(300, 150, 420);
  look.yaw = 0;
  game.step(0.02);
  const answer = async line => { konsole.run(line); await new Promise(done => setTimeout(done)); return konsole.log.lastChild.className; };
  const run = seconds => { for (let t = 0; t < seconds; t += 0.04) game.step(0.04); };
  const before = [world.towers.length, world.solids.length, world.scene.children.length];
  const first = await answer('/Für_Anton');
  const spots = spiders.small.map(s => s.at.clone());
  const start = player.position.clone();
  const ahead = spots.every(s => s.z < start.z - 3 && s.distanceTo(start) < 14 && !world.blocked(s));
  run(1);
  const still = spiders.small.every((s, i) => s.group.position.equals(spots[i]));
  const left = [];
  for (const spot of spots) { player.velocity.set(0, 0, 0); player.position.copy(spot); game.step(0.02); left.push(spiders.small.length, spiders.active); }
  player.position.copy(start);
  run(2);
  const { group, hits } = spiders.giant;
  const wide = Math.max(...hits.towers.map(t => t.x)) - Math.min(...hits.towers.map(t => t.x));
  const back = group.localToWorld(player.position.clone().set(0, 0.59, 0.36));
  const place = group.matrixWorld.toArray().join();
  const firm = world.blocked(back) && world.floorAt(back.x, back.z, back.y + 20) > 250;
  run(1);
  group.updateMatrixWorld();
  const calm = group.matrixWorld.toArray().join() === place;
  const second = await answer('für_anton');
  const after = [world.towers.length, world.solids.length, world.scene.children.length];
  const open = !world.blocked(back);
  await answer('für_anton');
  const again = [spiders.small.length, spiders.active];
  await answer('normal');
  dev.peace = false;
  return same([first, ahead, still, left, wide > 750 && wide < 1000, firm, calm, second, spiders.active, open, again, spiders.small.length, after], ['good', true, true, [2, false, 1, false, 0, true], true, true, true, 'good', false, true, [3, false], 0, before]);
});
{
  const wait = page.waitForEvent('download', { timeout: 45000 }).catch(() => null);
  await page.evaluate(() => { game.konsole.run('foto'); });
  const file = await wait;
  const head = file ? readFileSync(await file.path()).subarray(1, 4).toString() : null;
  await check(`Konsole: Foto kommt als Bild an (${head})`, new Function(`return ${head === 'PNG'}`));
}
await page.keyboard.press('Escape');
await check('Esc schließt die Konsole', () => !game.konsole.open && document.querySelector('#konsole').hidden);

// ---------- Sentry und Void ----------

await page.evaluate(() => {
  fresh();
  window.aloft = () => {
    const { player, world, look } = game;
    if (!player.suited) player.finishSuitUp();
    world.setUnderground(false);
    player.flying = true;
    player.position.set(0, 160, 60);
    player.velocity.set(0, 0, 0);
    look.yaw = look.pitch = 0;
    game.step(0.02);
  };
  window.press = code => { dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
  window.pass = seconds => { for (let t = 0; t < seconds; t += 0.04) game.step(0.04); };
  window.gather = (far = 26) => game.world.drones.forEach((drone, i) => {
    const { position } = game.player;
    game.squad.renew(drone);
    drone.group.position.set(position.x + Math.sin(i * 0.63) * far, position.y + 2, position.z + Math.cos(i * 0.63) * far);
    drone.mode = 'return';
  });
  window.fallen = () => game.world.drones.filter(drone => drone.respawn > 0).length;
});
await check('Sentry: ohne Befehl nichts, „/sentry“ schaltet frei, noch einmal legt ihn ab, ganz ohne Anzug', async () => {
  const { hero, player, konsole } = game;
  aloft();
  const answer = async line => { konsole.run(line); await new Promise(done => setTimeout(done)); return konsole.log.lastChild; };
  const { stands, world } = game;
  const empty = () => stands.filter(s => !s.figure.visible).length;
  press('Tab');
  const closed = hero.on;
  const first = await answer('/sentry');
  game.step(0.02);
  const inside = [hero.form, player.suit.name, player.vigor.max > 1000, !document.querySelector('#powers').hidden, empty()];
  const second = await answer('/sentry');
  game.step(0.02);
  pass(1);
  const after = [player.suited, player.flying, player.dead ?? false, player.vigor.max < 1000, empty(), Math.abs(player.position.y - world.floorAt(player.position.x, player.position.z, player.position.y + 1)) < 0.1];
  const bad = await answer('sentry quatsch');
  return same([closed, first.className, inside, second.className, hero.on, after, document.querySelector('#powers').hidden, bad.className], [false, 'good', ['gold', 'Sentry', true, true, 0], 'good', false, [false, false, false, true, 0, true], true, 'bad']);
});
await check('Sentry: Werte bleiben bei jedem Skillstand gleich', () => {
  const { hero, player, progress, dev } = game;
  aloft();
  dev.might();
  const read = () => JSON.stringify([player.tuning, player.vigor.max, hero.status().powers.map(p => p.name)]);
  const poor = read();
  dev.everything();
  const rich = read();
  dev.restore();
  dev.might('aus');
  return poor === rich && !!progress;
});
await check('Sentry: Ansturm, Lichtdoppel und Himmelsspeere räumen auf und hinterlassen nichts', () => {
  const { hero, dev, player } = game;
  aloft();
  dev.might();
  const out = [];
  gather();
  press('Digit1'); pass(1.6);
  out.push(fallen() > 0 && !hero.drives && player.act === null);
  gather(40);
  press('Digit2'); game.step(0.02);
  const life = player.vigor.value;
  player.takeHit();
  out.push(hero.doubles.list.length === 6 && player.vigor.value >= life);
  pass(5);
  out.push(fallen() === 10 && !hero.doubles.list.length && hero.doubles.ghosts.ghosts.every(g => !g.group.visible));
  gather(30);
  const { drones } = game.world;
  for (const drone of drones) drone.hp = 1e5;
  press('Digit3'); pass(1.4);
  out.push(drones.some(d => d.numb > 0) && hero.spears.items.some(i => i.state === 'stuck'));
  pass(3);
  out.push(drones.some(d => d.hp < 1e5 - 40) && hero.spears.items.every(i => !i.group.visible));
  return same(out, [true, true, true, true, true]);
});
await check('Sentry: Supernova fegt alles weg, die Figur bleibt heil und steht wieder', () => {
  const { hero, player, camera } = game;
  aloft();
  gather(60);
  press('KeyX');
  const cine = !!hero.cine && document.body.classList.contains('cine');
  pass(8);
  return same([cine, !!hero.cine, fallen(), player.dead, player.vigor.value > 1000, document.body.classList.contains('cine'), camera.position.distanceTo(player.position) < 25], [true, false, 10, false, true, false, true]);
});
await check('Void: Tab wechselt, Abklingzeiten der Formen laufen getrennt', () => {
  const { hero, player } = game;
  aloft();
  hero.reset();
  press('Digit2'); pass(0.2);
  press('Tab'); pass(3.5);
  const waits = [hero.form, player.suit.name, hero.clock.seconds('doppel') > 0, hero.status().powers.every(p => p.left === 0)];
  pass(8);
  return same([waits, hero.clock.seconds('doppel')], [['void', 'Void', true, true], 0]);
});
await check('Void: Ranken fesseln und blenden, Nebel versetzt hinter den Gegner, Entzug heilt', () => {
  const { hero, player, world, missions } = game;
  aloft();
  gather();
  for (const drone of world.drones) drone.hp = 1e5;
  press('Digit1'); game.step(0.04);
  const caught = world.drones.every(d => d.numb > 0 && d.blind > 0);
  const spots = world.drones.map(d => d.group.position.clone());
  pass(1);
  const still = world.drones.every((d, i) => d.group.position.distanceTo(spots[i]) < 0.1) && missions.bolts.every(b => b.life <= 0);
  const from = player.position.clone();
  press('Digit2');
  const moved = player.position.distanceTo(from) > 5;
  player.vigor.value = 100;
  gather();
  for (const drone of world.drones) drone.hp = 1e5;
  press('Digit3'); pass(1);
  const healed = player.vigor.value > 350;
  pass(3);
  return same([caught, still, moved, healed, world.drones.some(d => d.hp < 1e5 - 100)], [true, true, true, true, true]);
});
await check('Void: Linksklick zieht das Ziel in den Boden, Geschosse gibt es keine', () => {
  const { hero, player, world, keys, look } = game;
  aloft();
  game.world.drones.forEach(d => { d.respawn = 50; d.group.visible = false; });
  const drone = world.drones[0];
  game.squad.renew(drone);
  drone.hp = 30;
  drone.mode = 'return';
  drone.group.position.copy(player.position).add({ x: 0, y: 2, z: -40 });
  look.yaw = look.pitch = 0;
  const high = drone.group.position.y;
  const shots = () => player.shots.filter(s => s.life > 0).length;
  keys.add('KeyF');
  pass(0.44);
  const pulled = drone.group.position.y < high - 1 && hero.grips.list.length === 1;
  pass(0.6);
  const gone = drone.respawn > 0;
  pass(0.6); // ins Leere: peitscht, schießt aber nicht
  keys.delete('KeyF');
  pass(1.6);
  return same([pulled, gone, shots(), hero.grips.list.length, hero.grips.pools.every(p => !p.mesh.visible)], [true, true, 0, 0, true]);
});
await check('Void: Ewige Nacht verdunkelt, danach ist das Licht genau wie vorher', () => {
  const { hero, player, world } = game;
  aloft();
  gather(80);
  const { fog } = world.sun.parent;
  const light = () => [world.sun.intensity, world.fill.intensity, world.sun.parent.environmentIntensity, fog.near, fog.far, fog.color.getHex()];
  const before = light();
  const speed = player.tuning.flySpeed;
  press('KeyX'); pass(5);
  const dark = [world.sun.intensity < 0.2, player.tuning.flySpeed > speed, fallen()];
  for (let i = 0; i < 900 && (hero.has('nacht') || world.nights.depth); i++) game.step(0.05);
  return same([dark, light(), player.tuning.flySpeed], [[true, true, 10], before, speed]);
});
await check('Void: Neustart mitten in der Nacht räumt auf, „normal“ legt ihn ab', () => {
  const { hero, player, dev, world } = game;
  aloft();
  hero.clock.reset();
  press('KeyX'); pass(2);
  press('KeyR');
  const clean = [hero.form, !!hero.cine, hero.night.amount, hero.jobs.length, player.act];
  dev.stop();
  fresh();
  return same([clean, hero.on, player.persona, world.sun.intensity > 0], [['void', false, 0, 0, null], false, null, true]);
});

// ---------- Grafik ----------

await check('Grafik: jede Stufe zeichnet ein Bild ohne Shaderfehler, die Wahl bleibt gespeichert', async () => {
  const { grafik, konsole, renderer, render, world } = game;
  fresh();
  game.step(0.02);
  const gl = renderer.getContext();
  const out = [];
  for (const name of ['einfach', 'mittel', 'hoch']) {
    konsole.run(`grafik ${name}`);
    await new Promise(done => setTimeout(done));
    render();
    const pixels = new Uint8Array(4 * 64);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    out.push([grafik.level, grafik.auto, localStorage.getItem('kestrel-beta-grafik'), pixels.some((v, i) => i % 4 < 3 && v > 20), world.sun.shadow.mapSize.x === grafik.spec.shadow]);
  }
  konsole.run('grafik quatsch');
  await new Promise(done => setTimeout(done));
  const bad = konsole.log.lastChild.className;
  konsole.run('grafik auto');
  await new Promise(done => setTimeout(done));
  return same([out, bad, grafik.auto, gl.getError()], [['einfach', 'mittel', 'hoch'].map(n => [n, false, n, true, true]), 'bad', true, 0]);
});
await check('Grafik: Automatik klettert bei flüssigen Bildern auf Hoch und geht bei langsamen bis zu weniger Auflösung herunter', () => {
  const { grafik } = game;
  const run = dt => { for (let i = 0; i < 700; i++) grafik.measure(dt); return grafik.level; };
  grafik.choose('auto');
  const quick = run(1 / 60);
  grafik.choose('hoch');
  const fixed = run(1 / 15);
  grafik.choose('auto');
  const slow = run(1 / 15);
  run(1 / 15);
  const last = [grafik.share, grafik.rung];
  run(1 / 60);
  const stays = grafik.rung; // klettert nicht dorthin zurück, wo es schon einmal gehakt hat
  localStorage.removeItem('kestrel-beta-grafik-auto');
  grafik.choose('auto');
  grafik.onLevel();
  return same([quick, fixed, slow, last, stays, grafik.level, grafik.share], ['hoch', 'hoch', 'einfach', [0.65, 5], 5, 'mittel', 1]);
});
await check('Laden: Nach dem Start sind alle Programme fertig, auch die für die Stadt', async () => {
  const { renderer, world, player, render, step, grafik } = game;
  fresh();
  const known = new Set(renderer.info.programs.map(p => p.cacheKey));
  const button = document.querySelector('#startButton');
  world.setUnderground(true);
  render();
  world.setUnderground(false);
  player.position.set(0, 150, 0);
  step(0.016);
  render();
  const late = renderer.info.programs.filter(p => !known.has(p.cacheKey)).length;
  return same([late < 4, button.disabled, document.querySelector('#load').hidden], [true, false, true]) === true || `${late} nachgeladen, Ladebild ${document.querySelector('#load').className}`;
});
await check('Laden: kein Shader rechnet Texturen in einem einzigen großen Programm', async () => {
  const { STOFFE } = await import('/beta/stoffe.js');
  const text = await (await fetch('/beta/stoffe.js')).text();
  // Windows entrollt jeden Aufruf von make(); elf davon in einem Programm hielten den Browser minutenlang an
  return same([Object.keys(STOFFE).length, text.split('make(vUv').length - 1, text.split('make(').length - 1], [10, 1, 2]);
});
await check('Grafik: große Schattenkarte entsteht nur neu, wenn die Figur weiterzieht', () => {
  const { world: { shade }, player } = game;
  const center = shade.center.clone();
  shade.update(1, center);
  shade.wide.shadow.needsUpdate = false;
  shade.update(1, center.clone().setX(center.x + 10));
  const still = shade.wide.shadow.needsUpdate;
  shade.update(1, center.clone().setX(center.x + 100));
  return same([still, shade.wide.shadow.needsUpdate, shade.wide.intensity], [false, true, 0]);
});

// ---------- Stadt ----------

await check('Stadt: überwiegend Hochhäuser, aber nie eines neben einem Einfamilienhaus', () => {
  const { buildings } = game.world.city.plan;
  const top = new Map();
  for (const b of buildings) top.set(`${b.x},${b.z}`, Math.max(top.get(`${b.x},${b.z}`) ?? 0, b.y1 - 5));
  const island = buildings.filter(b => b.y0 === 5 && b.z < 200);
  const homes = island.filter(b => b.kind === 3);
  const beside = Math.max(...homes.flatMap(h => island.filter(b => Math.hypot(b.x - h.x, b.z - h.z) < 45).map(b => top.get(`${b.x},${b.z}`))));
  const high = island.filter(b => top.get(`${b.x},${b.z}`) > 35).length / island.length;
  return same([homes.length > 5, beside < 40, high > 0.5], [true, true, true]) === true || `${homes.length} Häuschen, daneben ${beside} m, hoch ${high}`;
});
await check('Stadt: Ringkurs führt durch kein Haus', () => {
  const { world, player } = game;
  const at = player.position.clone();
  const hits = world.rings.flatMap(({ position }, i) => Array.from({ length: 80 }, (_, k) => at.lerpVectors(position, world.rings[(i + 1) % world.rings.length].position, k / 80).clone()).filter(p => world.blocked(p)).map(p => [i, ...p.toArray().map(Math.round)]));
  return hits.length === 0 || JSON.stringify(hits.slice(0, 4));
});
await check('Stadt: Gehwege liegen eine Bordsteinhöhe über der Straße, Gesimse und Markisen sind fest', () => {
  const { world } = game;
  const block = world.city.plan.blocks.find(b => !b.angle && !b.homes && world.boxes.some(o => o.x === b.x && o.z === b.z && Math.abs(o.top - 5.16) < 0.001));
  const walk = world.floorAt(block.x + block.w / 2 + 1, block.z + 3, 6);
  const road = world.floorAt(block.x + block.w / 2 + 3.4, block.z + 3, 6);
  const house = world.city.plan.buildings.find(b => b.y0 === 5 && !b.angle && b.kind === undefined && world.boxes.some(o => o.x === b.x && o.z === b.z && o.hx > b.w / 2 + 0.4 && o.top === b.y1));
  return same([walk.toFixed(2), road.toFixed(2), !!house], ['5.16', '5.00', true]);
});
await check('Stadt: feine Bauteile entstehen rund um die Figur und verschwinden in der Ferne', () => {
  const { world: { city: { fassaden } }, player } = game;
  const count = () => [...fassaden.chunks.values()].filter(c => c.tier === 'nah' && c.meshes).length;
  const go = x => { for (let i = 0; i < 3; i++) fassaden.update(1, player.position.clone().set(x, 20, 0), 4000); return count(); };
  const [near, away] = [go(0), go(4000)];
  return near > 3 && away === 0 || `${near} nah, ${away} fern`;
});
await check('Grafik: Spiegel, Lichtstrahlen, Unschärfe und Gras richten sich nach der Stufe', () => {
  const { grafik, world, render } = game;
  const out = ['einfach', 'hoch'].map(name => {
    grafik.choose(name);
    grafik.onLevel();
    render();
    return [!!grafik.mirror.target, grafik.beams.length, !!grafik.moved, !!world.city.gras.mesh];
  });
  const errors = game.renderer.getContext().getError();
  grafik.choose('auto');
  grafik.onLevel();
  return same([out.map(o => o.slice(0, 3)), errors], [[[false, 0, false], [true, 2, true]], 0]);
});

await check('Grafik: Straße und Spiegelbild enthalten keine ungültigen Bildpunkte', () => {
  const { grafik, world, player, camera, renderer, step, render } = game;
  fresh();
  grafik.choose('hoch');
  grafik.onLevel();
  let bad = 0;
  for (const [x, z] of [[-75, 1], [30, 3], [95, -52]]) {
    player.position.set(x + 15, 9, z + 3);
    step(0.016);
    world.city.fassaden.update(1, player.position, 4000);
    camera.position.set(x, 7.2, z);
    camera.lookAt(x + 45, 9, z + 8);
    camera.updateMatrixWorld();
    render();
    const { target } = grafik.mirror;
    const data = new Uint16Array(target.width * target.height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
    for (const v of data) if ((v & 0x7c00) === 0x7c00) bad++;
  }
  grafik.choose('auto');
  grafik.onLevel();
  return bad === 0 || `${bad} Werte`;
});

// ---------- Himmel ----------

await check('Himmel: Wolken und freie Stellen, im Timestop stehen sie', () => {
  const { world: { sky }, renderer } = game;
  sky.maps ?? sky.update(renderer, 0);
  while (!sky.ready && sky.row < 900) sky.update(renderer, 0);
  const pixels = new Uint8Array(1536 * 400 * 4);
  renderer.readRenderTargetPixels(sky.maps[0].target, 0, 450, 1536, 400, pixels);
  const cover = pixels.filter((_, i) => i % 4 === 3);
  const share = cover.filter(a => a > 200).length / cover.length; // Anteil dichter Wolken
  const { clock } = sky;
  sky.update(renderer, sky.last);
  const still = sky.clock === clock;
  sky.update(renderer, sky.last + 500); // lange Pause: kein Nachholen
  return same([share > 0.05 && share < 0.7 || share, still, sky.clock - clock < 0.3], [true, true, true]);
});

// ---------- Lebendige Stadt ----------

await check('Leben: Autos halten bei Rot vor der Linie, danach fließt der Verkehr weiter', () => {
  const { world } = game;
  const { ampeln, traffic } = world.city;
  fresh();
  const far = game.player.position.clone().set(0, 300, 0);
  let [stood, ran, slow] = [0, 0, 0];
  const moved = new Map(traffic.cars.map(c => [c, 0]));
  for (let t = 0; t < 180; t += 0.05) {
    const before = traffic.cars.map(c => c.pos.x);
    world.city.update(t, 0.05, far, false);
    traffic.cars.forEach((c, i) => {
      if (c.state !== 'drive') return;
      const { way, row } = c.lane;
      const [a, b] = [before[i], c.pos.x].map(x => x + way * c.half.x);
      moved.set(c, moved.get(c) + Math.min(5, Math.abs(c.pos.x - before[i])));
      for (const s of ampeln.rows.get(row) ?? []) {
        if (ampeln.phase(s).farbe !== 'rot' || ampeln.phase(s).rest > 17.5) continue;
        if ((a - (s.x - way * 7)) * way < 0 && (b - (s.x - way * 7)) * way >= 0 && Math.abs(b - a) < 5) ran++;
        if (c.pace < 0.2 && Math.abs(b - (s.x - way * 8)) < 2.5) stood++;
      }
    });
  }
  for (const [c, way] of moved) if (c.state === 'drive' && way < 400) slow++;
  const mast = ampeln.paare.every(p => Math.abs(p.z - p.s.z) > 7.6 && !world.near(p.x, p.z).boxes.some(b => b.top > 6 && b.bottom < 8 && world.insideBox(b, p.x, p.z) && b.hx > 0.3));
  return same([ampeln.list.length > 25, stood > 50, ran < 3 || ran, slow, mast], [true, true, true, 0, true]); // einzelne schaffen es bei Gelb nicht mehr ganz
});

// ---------- Ende ----------

await browser.close();
server.close();
console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : 'Alles in Ordnung');
process.exit(failed ? 1 : 0);
