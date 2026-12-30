// main.js – Renderer, Eingabe, Kamera, HUD und Spielschleife
import * as THREE from 'three';
import { World } from './world.js';
import { Player, shownSpeed } from './player.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { DRONES, droneKinds } from './combat.js';
import { Squad } from './squad.js';
import { Ults } from './ults.js';
import { Finisher } from './finisher.js';
import { Goldkraft } from './goldkraft.js';
import { Kraftanzeige } from './kraftanzeige.js';
import { HelmetHud } from './hud.js';
import { SuitHud } from './suithud.js';
import { SpeedLines } from './rush.js';
import { SUITS } from './suits.js';
import { ABILITIES, AbilityDeck } from './abilities.js';
import { defaultMods, saveMods } from './mods.js';
import { FINISH_FULL, Progress, SLOTS, XP, cleanSlots, placeSlot, ULTS, ULT_CHARGE, cleanUlt } from './skills.js';
import { Station } from './station.js';
import { Wardrobe } from './garderobe.js';
import { saveCharacter } from './charakter.js';
import { Terminal } from './terminal.js';
import { Dresser } from './rig.js';
import { Sentry } from './sentry.js';
import { DevTools } from './befehle.js';
import { HALME } from './bewuchs.js';
import { loaded, pause, progress as loading } from './laden.js';
import { backen } from './stoffe.js';
import { GROUND, landHeight } from './city.js';
import { Spiders } from './spinnen.js';
import { Konsole } from './konsole.js';
import { HitboxView } from './pruefbild.js';
import { Pass } from './ausweis.js';
import { SkillTree } from './skilltree.js';
import { Missions, STORE as QUEST_STORE } from './missions.js';
import { Board, metres, questIcon } from './board.js';
import { Lift, TOWER, VAULT } from './tower.js';
import { Launch } from './launch.js';
import { CityMap } from './map.js';
import { Grafik, LEVELS } from './grafik.js';
import { Room, cleanCode, cleanName } from './net.js';
import { Crew, lookOf } from './mates.js';

const $ = id => document.getElementById(id);
const { clamp, damp } = THREE.MathUtils;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); // Kanten glättet das HDR-Bild in grafik.js
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 2000);
const grafik = new Grafik(renderer, scene, camera);
const world = new World(scene);
const player = new Player(scene, world);
const effects = new Effects(scene);
const sound = new Sound();
const helmet = new HelmetHud($('helmet'));
const suitHud = new SuitHud($('suitHud'));
const rush = new SpeedLines($('rush'));

// Der Himmel des Spiels als HDR-Umgebung: Er beleuchtet die Stadt und spiegelt sich in Rüstung, Glas und Wasser.
// Sobald die Wolken fertig sind, entsteht die Karte neu, danach zieht sie in großen Abständen nach
let environment;
const studio = new THREE.Scene();
studio.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 24), world.sky.material));
{
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(7, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 11, 8) }));
  lamp.position.copy(world.sunOffset).setLength(40);
  studio.add(lamp);
}
const pmrem = new THREE.PMREMGenerator(renderer); // bleibt bestehen, sonst übersetzt jeder neue Himmel seine Programme noch einmal
function captureSky() {
  const old = environment;
  environment = pmrem.fromScene(studio, 0.02).texture;
  player.setEnvironment(environment);
  world.reflect(environment);
  old?.dispose();
}
captureSky();
const skyWatch = { clear: false, at: 0 };
function followSky() {
  const { sky } = world;
  if (world.underground || sky.uniforms.clouds.value < 1 || (skyWatch.clear && (grafik.level !== 'hoch' || world.time - skyWatch.at < 45))) return;
  Object.assign(skyWatch, { clear: true, at: world.time });
  captureSky();
}

// Anzüge ins Regal stellen, den Nano-Kern in seinen Reaktor hängen
// ---------- Level und Skilltree ----------

const SKILL_STORE = 'kestrel-beta-skills-v1';
const RING_ENERGY = 25; // mit dem Skill Ringenergie
const progress = loadProgress();
let dead = 0; // Rest der Zeit bis zur Rückkehr nach einem Abschuss
let ults = null; // entsteht erst mit den Einsätzen

function loadProgress() {
  let saved = null;
  let done = 0;
  try {
    saved = localStorage.getItem(SKILL_STORE);
    done = Number(localStorage.getItem(QUEST_STORE));
  } catch { /* dann eben von vorn */ }
  return Progress.parse(saved, done);
}

function saveProgress() {
  try { localStorage.setItem(SKILL_STORE, progress.serialize()); } catch { /* gilt dann bis zum Neuladen */ }
}

// Nach jeder Änderung am Baum: Tasten, Anzugwerte und laufende Wirkungen anpassen
function applyProgress() {
  for (const mods of player.mods) {
    mods.abilities = cleanSlots(mods.abilities, progress.abilities);
    mods.ult = cleanUlt(mods.ult, progress.ults);
  }
  player.passives = progress.passives;
  player.vigor.tune(player.passives);
  player.setSuit(player.suitIndex);
  deck.sync();
  ults?.sync();
}

function gainXp(amount) {
  const levels = progress.gain(amount);
  saveProgress();
  if (!levels) return;
  sound.play('cheer');
  const { level, points } = progress;
  levelNote = `Level ${level}: ${points} ${points === 1 ? 'Skillpunkt' : 'Skillpunkte'}`;
  const known = new Set(droneKinds(level - levels));
  const fresh = [...new Set(droneKinds(level))].filter(kind => !known.has(kind));
  if (fresh.length) levelNote += `. Neue Gegner: ${fresh.map(kind => DRONES[kind].name).join(' und ')}`;
  squad.setLevel(level);
}
let levelNote = null; // wartet, bis der laufende Hinweis gelesen ist

const { stands, cores, rig, bench, mirror, spawns } = world.hall;
const allStands = [...stands, ...cores];
for (const [i, stand] of allStands.entries()) {
  loading(0.1 + 0.4 * i / allStands.length, 'Anzüge kommen ins Regal');
  await pause();
  stand.figure = stand.core ? player.makeCore(stand.suit) : player.makeMannequin(stand.suit);
  stand.figure.position.copy(stand.local);
  stand.light.material.color.setHex(SUITS[stand.suit].glow);
  stand.parent.add(stand.figure);
}
const isWorn = stand => !player.persona && (player.suited || !!player.suitUp || player.portable) && stand.suit === player.suitIndex;
const isPosted = stand => !!player.sentrySpot && stand.suit === player.suitIndex; // steht als Wächter draußen
function updateStands() {
  for (const stand of allStands) {
    stand.figure.visible = !isWorn(stand) && !isPosted(stand);
    stand.grip?.(stand.figure.visible ? 0 : 1);
    stand.light.material.color.setHex(SUITS[stand.suit].glow);
  }
}
player.undress();
updateStands();

const deck = new AbilityDeck(scene, { player, world, effects, sound, say: text => toast(text), progress });

applyProgress();
saveProgress(); // alte Einsätze sind damit einmalig angerechnet
saveMods(player.mods); // sonst kämen alte Belegungen nach einem späteren Kauf zurück

const lift = new Lift(world.tower, player, world, sound);
const launch = new Launch(world.tower, world.tunnel, player, world, sound);
const map = new CityMap($('minimap'), $('map'), { world, player, onClose: () => lockPointer() });

// ---------- Einsätze in der Stadt ----------

const missions = new Missions(scene, { world, player, effects, sound, say: text => toast(text), shake: amount => { shake = Math.max(shake, amount); }, onWin: offer => { gainXp(XP.mission[offer.level]); ults.gain(ULT_CHARGE.mission); }, safe: () => sheltered() || menuOpen() || dev.peace, onHit: () => { hurt = 1; }, domes: () => [...(ults.shielded ? [player.position.clone().setY(player.position.y + 1)] : []), ...crew.domes], counter: () => progress.has('counter') });
ults = new Ults(scene, { player, world, effects, sound, say: text => toast(text), progress, sheltered, changed: () => saveMods(player.mods), share: (type, way, strength) => crew.sendEvent(type, player.position, way, strength) });
const finisher = new Finisher(scene, {
  player, world, effects, sound, beam: ults.beam,
  say: text => toast(text),
  shake: amount => { shake = Math.max(shake, amount); },
  refuse: () => (sheltered() ? 'Finisher gehen nur draußen im Anzug' : ults.active === 'unibeam' || deck.active.meteor > 0 || player.heroTime > 0.9 ? 'Gleich, erst die laufende Aktion beenden' : null),
  began({ name }) {
    finisher.inside = player.helmetView;
    if (finisher.inside) toggleHelmet();
    firing = false;
    lock.drone = null;
    $('cineName').textContent = name;
    $('cine').hidden = false;
    document.body.classList.add('cine');
  },
  ended() {
    if (finisher.inside) toggleHelmet();
    look.yaw = player.heading;
    look.pitch = -0.05;
    cameraLag.set(0, 0, 0);
    $('cine').hidden = true;
    document.body.classList.remove('cine');
  },
});
const squad = new Squad(world, { player, bolt: (...shot) => missions.bolt(...shot) });
squad.setLevel(progress.level);

// Hier trifft kein Schuss: Halle, Turm, Aufzug, Startstrecke, An- und Ablegen, ohne Anzug
function sheltered() {
  return dead > 0 || world.underground || !player.suited || player.carried || !!player.suitUp || lift.active || launch.active || dresser.active || sentry.busy;
}
// Auf dem Landedeck lassen einen die Stadtdrohnen in Ruhe, die Riesendrohne nicht
function onDeck() {
  const { x, y, z } = player.position;
  return Math.hypot(x - TOWER.x, z - TOWER.z) < 14 && y > TOWER.deck - 1 && y < TOWER.deck + 9;
}
const editing = () => station.open || wardrobe.open; // Werkstatt oder Garderobe
const menuOpen = () => map.open || board.open || skilltree.open || editing() || terminal.open || konsole.open;
map.quest = () => missions.active;
const board = new Board($('board'), missions, {
  drawSpot: (canvas, offer) => map.drawSpot(canvas, offer),
  distance: offer => Math.hypot(offer.plan.from.x - player.position.x, offer.plan.from.z - player.position.z),
  onAccept(offer) {
    missions.accept(offer);
    board.close();
    toast(`Einsatz: ${offer.plan.title}`);
  },
  onClose() {
    $('hud').hidden = false;
    lockPointer();
  },
});

function openBoard() {
  if (room.online) player.stopHyper();
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  $('hud').hidden = true;
  board.show();
}

const skilltree = new SkillTree($('skilltree'), {
  progress,
  suit: () => ({ name: player.suit.name, slots: player.mods[player.suitIndex].abilities, ult: ults.chosen }),
  onUlt: id => { ults.pick(id); sound.play('clamp'); },
  onBuy(id) {
    if (!progress.buy(id)) return;
    saveProgress();
    applyProgress();
    sound.play('visor');
  },
  onAssign(slot, id) {
    const mods = player.mods[player.suitIndex];
    mods.abilities = placeSlot(mods.abilities, slot, id);
    applyProgress();
    saveMods(player.mods);
    sound.play('clamp');
  },
  onReset() {
    progress.reset();
    saveProgress();
    applyProgress();
    saveMods(player.mods);
  },
  onClose() {
    $('hud').hidden = false;
    lockPointer();
  },
});

function openTree() {
  if (room.online) player.stopHyper();
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  $('hud').hidden = true;
  skilltree.show();
}

// Kleine Anzeige am Rand
let shownQuest; // noch nichts gezeichnet
function drawQuest() {
  const m = missions.active;
  if (m !== shownQuest) {
    shownQuest = m;
    $('questTitle').textContent = m ? m.title : 'Einsätze';
    $('questIcon').replaceChildren(...(m ? [questIcon(m.icon)] : []));
    $('questIcon').hidden = !m;
    $('quest').style.setProperty('--c', m ? m.color : 'var(--glow)');
    $('questBar').hidden = true;
  }
  const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  $('questMarker').hidden = !m || world.underground;
  if (!m) { set('questTask', 'In der Stadt wird Hilfe gebraucht'); set('questInfo', ''); return; }
  const distance = metres(m.target.distanceTo(player.position));
  const left = m.timer === null ? '' : `${Math.floor(Math.ceil(m.timer) / 60)}:${String(Math.ceil(m.timer) % 60).padStart(2, '0')}`;
  set('questTask', m.task);
  set('questInfo', left ? `${distance}, noch ${left}` : distance);
  $('quest').classList.toggle('hurry', m.timer !== null && m.timer < 15);
  $('questBar').hidden = m.progress === null;
  if (m.progress !== null) $('questBar').firstElementChild.style.width = `${Math.round(m.progress * 100)}%`;
  set('questMarker', distance);
  $('questMarker').style.setProperty('--c', m.color);
  placeMarker($('questMarker'), m.target, 3.4);
}

// ---------- Mitspieler ----------

const room = new Room({
  join(id, name, suit) { pass.show(); crew.add(id, name, suit); showCrew(); if (started) toast(`${name} ist dabei`); },
  leave(id, name) { pass.left(id); crew.remove(id); showCrew(); if (started) toast(`${name} ist weg`); },
  state(id, list) { crew.mates.get(id)?.addState(list); },
  event(id, list) { crew.mates.get(id)?.addEvent(list); },
  look(id, suit) { crew.mates.get(id)?.setLook(suit); },
  card(id, data) { pass.receive(id, room.names.get(id), data); },
  close(text) { showCrew(); if (started) toast(text); },
});
const crew = new Crew(room, { scene, world, player, effects, sound, camera, launch, environment, shake: amount => { shake = Math.max(shake, amount); }, free: point => deck.free(point), onAid: receiveAid });
map.crew = () => crew.list;

function receiveAid(mate) {
  if (sheltered()) return;
  deck.receiveAid();
  toast(`${mate.name} repariert dich`);
}

// Raum-Menü auf dem Startbild und Liste im Spiel
let roomNote = '';
function showCrew() {
  const { online } = room;
  const names = [...crew.mates.values()];
  $('roomChoose').hidden = $('roomJoin').hidden = online;
  $('roomOpen').hidden = !online;
  $('pilotName').disabled = online;
  $('roomShown').textContent = $('crewCode').textContent = room.code ?? '';
  $('roomStatus').textContent = roomNote || (!online ? '' : names.length ? `Mit dabei: ${names.map(m => m.name).join(', ')}` : 'Schick den Code deinen Freunden. Ihr könnt schon losfliegen.');
  $('crew').hidden = !online;
  $('crewList').replaceChildren(...[{ name: `${room.name} (du)`, color: '#fff' }, ...names].map(({ name, color }) => {
    const item = document.createElement('li');
    item.textContent = name;
    item.style.setProperty('--dot', color);
    return item;
  }));
}

const NAME_STORE = 'kestrel-beta-name';
try { $('pilotName').value = localStorage.getItem(NAME_STORE) ?? ''; } catch { /* dann eben leer */ }

async function enterRoom(action) {
  const buttons = $('room').querySelectorAll('button');
  buttons.forEach(b => { b.disabled = true; });
  roomNote = 'Verbinde …';
  showCrew();
  try {
    const name = cleanName($('pilotName').value);
    try { localStorage.setItem(NAME_STORE, name); } catch { /* nicht überall erlaubt */ }
    await action(name, lookOf(player));
    roomNote = '';
    room.sendLook(lookOf(player));
  } catch (error) {
    roomNote = error.message;
  }
  buttons.forEach(b => { b.disabled = false; });
  showCrew();
  roomNote = '';
}
$('roomCreate').addEventListener('click', () => enterRoom((name, suit) => room.create(name, suit)));
$('roomJoin').addEventListener('submit', e => {
  e.preventDefault();
  const code = cleanCode($('roomCode').value);
  if (code.length === 6) enterRoom((name, suit) => room.join(code, name, suit));
  else $('roomStatus').textContent = 'Der Code hat sechs Zeichen.';
});
$('roomCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(room.code);
    $('roomStatus').textContent = 'Code kopiert.';
  } catch { getSelection().selectAllChildren($('roomShown')); }
});

function openMap() {
  if (room.online) player.stopHyper(); // im Raum läuft das Spiel hinter der Karte weiter
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  map.show();
}

const look = { yaw: 0, pitch: -0.05 };
let cameraDistance = 6;
let baseFov = 65;
let started = false;
let kills = 0;
let bestLap = null;
let toastUntil = 0;
let hurt = 0;    // 0..1, roter Bildrand nach einem Treffer
let shake = 0;   // 0..1, klingt von selbst ab
let punch = 0;   // kurzer Weitwinkel-Stoß bei Knall
const cameraLag = new THREE.Vector3();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
effects.fx.calm = calm.matches;
calm.addEventListener('change', () => { effects.fx.calm = calm.matches; });

// ---------- Eingabe ----------

const keys = new Set();
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'KeyF', 'ShiftLeft', 'ShiftRight']);
let firing = false;

// ---------- Sentry und Void: nur über die Konsole, siehe goldkraft.js ----------

const hero = new Goldkraft(scene, {
  player, world, effects, sound,
  say: text => toast(text),
  shake: amount => { shake = Math.max(shake, amount); },
  punch: amount => { punch = Math.max(punch, amount); },
  aim: () => aimPoint,
  prey: () => (lock.drone && !(lock.drone.respawn > 0) ? lock.drone : null),
  free: point => deck.free(point),
  sheltered: () => sheltered(),
  began(title) {
    $('cineName').textContent = title;
    $('cine').hidden = false;
    document.body.classList.add('cine');
  },
  ended() {
    cameraLag.set(0, 0, 0);
    $('cine').hidden = true;
    document.body.classList.remove('cine');
  },
  worn(quiet) {
    applyProgress();
    if (quiet) return;
    player.undress();
    setDown();
  },
  share: list => crew.sendHero(list),
  turned() { updateStands(); room.sendLook(lookOf(player)); },
});
hero.instant = () => dev.instant;
const powers = new Kraftanzeige($('powers'), $('hud'));

// Ohne Anzug fliegt niemand: sanft auf die Fläche darunter, über Wasser zurück ins Terminal
function setDown() {
  const { position: p } = player;
  const floor = world.floorAt(p.x, p.z, p.y + 1);
  if (world.isWater(p.x, p.z) && floor < 2 && !world.inVault(p.x, p.y, p.z)) {
    world.spawn = spawns.terminal;
    player.reset();
    look.yaw = player.heading;
  } else p.y = floor;
  player.flying = player.hyper = player.boosting = false;
  player.peak = null;
  player.velocity.set(0, 0, 0);
  player.lastVelocity.set(0, 0, 0);
}

// Vor dem Freischalten endet alles, was der Anzug gerade tut; er steht danach wieder an seinem Platz
function unlockHero(form) {
  if (player.helmetView) toggleHelmet();
  finisher.stop();
  ults.stop();
  deck.reset();
  if (player.portable) player.setSuit(0); // sonst bliebe der Nano-Kern auf der Brust
  hero.enter(form);
}

// Tasten der beiden Formen. true = Taste ist vergeben
function heroKey(code) {
  const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
  if (code === 'Tab' || code === 'KeyL') { if (!lift.active && !launch.active) hero.shift(); } else if (slot >= 0) hero.press(slot);
  else if (code === 'KeyX') hero.ult();
  else if (['KeyN', 'KeyG', 'KeyB', 'KeyH', 'KeyV'].includes(code)) toast(`${hero.spec.name} hat keine Anzugtasten. „sentry“ in der Konsole legt ihn ab`);
  else return false;
  return true;
}

function start() {
  started = true;
  sound.start();
  restart();
  $('startButton').blur();
  $('start').hidden = true;
  $('hud').hidden = false;
  lockPointer();
}

// Manche Umgebungen verweigern die Maussperre; dann dreht Ziehen die Kamera
const cursorMenu = () => editing() || terminal.open || board.open || map.open || skilltree.open || konsole.open;

async function lockPointer() {
  try { await canvas.requestPointerLock(); } catch { /* Ziehen funktioniert weiterhin */ }
  if (cursorMenu()) document.exitPointerLock?.(); // inzwischen ist wieder ein Menü offen
}

// Integrität auf 0: Explosion, Einsatz gescheitert, nach kurzer Pause zurück am Start. Level und Ult-Ladung bleiben
const DEATH_TIME = 3;

const DEATHS = {
  shot: 'Abgeschossen',
  fall: 'Abgestürzt',
  water: 'Ins Wasser gestürzt',
};

function die(cause = 'shot') {
  if (dead > 0) return;
  $('deathCause').textContent = DEATHS[cause];
  dead = DEATH_TIME;
  missions.finish(false, `${DEATHS[cause]}, Einsatz gescheitert`);
  finisher.stop();
  hero.quit();
  ults.stop();
  deck.reset();
  firing = false;
  player.stopHyper();
  player.group.visible = false;
  if (cause === 'shot') {
    effects.wreck(player.position);
    effects.hero(player.position, 1, player.suit.glow, world);
  } else effects.land(player.position, 1);
  player.dead = true;
  crew.sendEvent('wreck', player.position, player.velocity, cause === 'shot' ? 1 : 0);
  sound.play('crash');
  shake = 1;
}

function revive() {
  const shot = kills;
  restart();
  kills = shot;
}

function restart() {
  finisher.stop();
  dead = 0;
  player.dead = false; // sehen auch die Mitspieler
  player.group.visible = true;
  dresser.skip();
  if (sentry.out) { sentry.clear(); player.finishSuitUp(); updateStands(); room.sendLook(lookOf(player)); }
  if (player.suitUp || (!player.suited && player.portable)) player.finishSuitUp();
  world.spawn = player.suited ? spawns.runway : spawns.terminal;
  launch.reset();
  lift.reset();
  player.reset();
  deck.reset();
  effects.reset();
  missions.reset();
  squad.reset();
  ults.stop(); // die Ladung bleibt
  hero.reset();
  world.scored = 0;
  world.fallen.length = 0;
  shake = punch = hurt = 0;
  cameraLag.set(0, 0, 0);
  world.resetCourse();
  kills = 0;
  look.yaw = world.spawn.yaw;
  look.pitch = -0.05;
  if (room.id) { // im Raum nebeneinander starten statt ineinander
    const side = Math.ceil(room.id / 2) * (room.id % 2 ? 1.7 : -1.7);
    const back = Math.abs(side) > 3 ? 1.6 : 0; // zweite Reihe, dort stehen sonst die Magazine der Arme
    player.position.x += Math.cos(player.heading) * side + Math.sin(player.heading) * back;
    player.position.z -= Math.sin(player.heading) * side - Math.cos(player.heading) * back;
  }
}

function toggleHelmet() {
  if (!player.suited) return;
  player.helmetView = !player.helmetView;
  player.maskOpen = false;
  $('hud').classList.toggle('inside', player.helmetView);
  helmet.clear();
  lock.drone = null;
}

// ---------- Anlegen: am Terminal mit Roboterarmen, am Nano-Reaktor direkt aus dem Kern ----------

const dresser = new Dresser(rig, player, scene, sound, {
  effects,
  shake: amount => { shake = Math.max(shake, amount); },
  calm: () => calm.matches,
  apply(stand) {
    player.setSuit(stand.suit);
    player.showPieces(false);
    for (const other of allStands) other.figure.visible = other !== stand;
    room.sendLook(lookOf(player));
    toast(SUITS[stand.suit].name);
  },
  done() {
    updateStands();
    look.yaw = player.heading;
    look.pitch = -0.05;
  },
});

function dress(stand, leaving = false) {
  hero.leave(true);
  if (sentry.out) sentry.clear(); // der abgestellte Anzug kehrt ins Regal zurück
  updateStands();
  if (player.helmetView) toggleHelmet();
  keys.clear();
  firing = false;
  dresser.start(stand, camera, leaving);
}

// ---------- Wächter-Modus: aus normalen Anzügen aussteigen ----------

const sentry = new Sentry(scene, player, world, sound, () => {
  updateStands();
  room.sendLook(lookOf(player));
});

function toggleSentry() {
  let refusal = null;
  if (sentry.out) refusal = sentry.recall();
  else if (player.flying) refusal = 'Zum Aussteigen erst landen';
  else {
    if (player.helmetView) toggleHelmet();
    refusal = sentry.leave();
    if (!refusal) toast(`${player.suit.name} hält Wache`);
  }
  if (refusal) toast(refusal);
}

const onFoot = () => started && !hero.on && !player.flying && player.peak === null && !player.carried && !player.suitUp && !sentry.busy;
const isNear = (spot, reach) => Math.hypot(spot.x - player.position.x, spot.z - player.position.z) < reach && Math.abs(spot.y - player.position.y) < 1.5;
const atTerminal = () => onFoot() && isNear(rig.spot, 2.3);

// Nano-Reaktor: erst Kern nehmen, danach hier die Fähigkeiten wählen
const nearCore = () => (onFoot() ? cores.find(core => isNear(core.spot, 1.8)) ?? null : null);
function useCore(core) {
  if (!isWorn(core)) dress(core);
  else if (!player.suited) player.startNano(false);
  else openStation(core.spot, core.heading);
}

// Hulkbuster: vor seinem Sockel einsteigen, dort auch wieder aussteigen
const racks = stands.filter(stand => !SUITS[stand.suit].huge); // was das Terminal anbietet
const giants = stands.filter(stand => SUITS[stand.suit].huge);
const nearGiant = () => (onFoot() ? giants.find(stand => !isPosted(stand) && (isWorn(stand) ? player.suited && isNear(stand.position, 3.9) : isNear(stand.spot, 1.8))) ?? null : null);
function useGiant(stand) {
  if (isWorn(stand)) dress(stand, true);
  else if (player.suited && player.suit.huge) toast(`Erst an seinem Platz aus ${player.suit.name} aussteigen`);
  else dress(stand);
}

const bars = tuning => {
  const { flySpeed, boostSpeed, accel, launchSpeed, boostDrain } = tuning;
  return [
    { label: 'Flug', value: flySpeed / 45, text: `${Math.round(flySpeed * 3.6)} km/h` },
    { label: 'Schub', value: boostSpeed / 102, text: `${Math.round(boostSpeed * 3.6)} km/h` },
    { label: 'Wendigkeit', value: accel / 3.7, text: accel.toFixed(1) },
    { label: 'Startwucht', value: launchSpeed / 35, text: launchSpeed.toFixed(0) },
    { label: 'Ausdauer', value: 100 / boostDrain / 7.2, text: `${(100 / boostDrain).toFixed(1)} s` },
  ];
};

const leaveTerminal = () => {
  rig.present(null);
  $('hud').hidden = false;
  lockPointer();
};
const terminal = new Terminal($('terminal'), {
  onSelect(i) {
    const stand = racks[i];
    rig.present(stand.figure, stand.light.material.color.getHex());
    sound.play('lock');
  },
  onWear(i) { leaveTerminal(); dress(racks[i]); },
  onStrip() { leaveTerminal(); dress(null); },
  onClose() {
    leaveTerminal();
    look.yaw = player.heading;
    look.pitch = -0.05;
  },
});

function openTerminal() {
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  if (player.helmetView) toggleHelmet();
  player.position.copy(rig.spot);
  player.velocity.set(0, 0, 0);
  player.heading = TOWER.yaw + Math.PI;
  rig.spin.angle = 0.35;
  $('hud').hidden = true;
  terminal.show(racks.map(stand => {
    const suit = { ...SUITS[stand.suit], ...player.mods[stand.suit] };
    const tuning = player.tune(SUITS[stand.suit].tuning);
    return {
      title: suit.name, note: suit.note, colors: suit, stats: bars(tuning),
      abilities: suit.abilities.map(id => ABILITIES[id]?.name ?? 'leer'),
      tags: [
        ['Puls', `${Math.round(tuning.shotDamage * 100)} % Schaden, ${(1 / tuning.shotCooldown).toFixed(1)} pro Sekunde`],
        ['Magnetkern', `${(100 / tuning.recharge).toFixed(1)} s bis voll`],
        ['Triebwerk', tuning.hyperSpeed ? `Überschall, ${Math.round(shownSpeed(tuning.hyperSpeed) * 3.6)} km/h` : 'ohne Überschall'],
      ],
    };
  }), racks.findIndex(isWorn), player.suited);
}

// Hand, Kern und Sohle der gedrehten Vorschau auf dem Bildschirm
const TAG_SPOTS = [[-0.42, 0.95, 0], [0, 1.66, -0.25], [0.14, 0.12, 0]];
function placeTags() {
  terminal.aim(TAG_SPOTS.map(spot => {
    probe.set(...spot).multiplyScalar(rig.table.children[0]?.scale.x ?? 1);
    rig.table.localToWorld(probe).project(camera);
    return { x: (probe.x * 0.5 + 0.5) * innerWidth, y: (0.5 - probe.y * 0.5) * innerHeight };
  }));
}

function placeTerminalCamera() {
  const way = pivot.set(Math.sin(TOWER.yaw), 0, Math.cos(TOWER.yaw)); // zur Regalwand
  camera.position.copy(rig.spot).addScaledVector(way, 0.95);
  camera.position.y += 1.85;
  probe.copy(rig.spot).addScaledVector(way, 4.1);
  probe.y += 1.3;
  camera.lookAt(probe);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
}


// ---------- Werkstatt ----------

const stationSpot = new THREE.Vector3(bench.x, bench.y, bench.z);
let insideBefore = false;

const station = new Station($('station'), {
  onChange(mods) {
    player.mods[player.suitIndex] = mods;
    player.setSuit(player.suitIndex);
    saveMods(player.mods);
    sound.play('clamp');
  },
  onReset: () => ({ ...player.mods[player.suitIndex], abilities: defaultMods().abilities }),
  unlocked: () => progress.abilities,
  onClose() {
    if (insideBefore) toggleHelmet();
    look.yaw = player.heading;
    look.pitch = -0.05;
    $('hud').hidden = false;
    fitView();
    lockPointer();
  },
});

// Scanring, der in der Vorschau am Anzug auf und ab fährt
const scanner = new THREE.Group();
for (const [radius, tube, opacity] of [[0.95, 0.012, 1], [1.02, 0.05, 0.16]]) {
  scanner.add(new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 6).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false })
  ));
}
scanner.visible = false;
scene.add(scanner);
function updateScanner() {
  scanner.visible = station.open;
  if (!station.open) return;
  const t = performance.now() / 1000;
  scanner.position.copy(player.position);
  scanner.position.y += calm.matches ? 0.15 : 1.1 + Math.sin(t * 0.9) * 0.95;
  scanner.rotation.y = calm.matches ? 0 : t * 0.5;
  for (const ring of scanner.children) ring.material.color.setHex(player.suit.glow);
}

const atStation = () => onFoot() && player.suited && isNear(stationSpot, 1.9);

let stationYaw = 0;
function openStation(spot, yaw) {
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  insideBefore = player.helmetView;
  if (insideBefore) toggleHelmet();
  player.position.copy(spot);
  stationYaw = yaw;
  player.velocity.set(0, 0, 0);
  player.heading = yaw; // Blick in die Halle, hinter der Figur leuchtet Werkbank oder Reaktor
  $('hud').hidden = true;
  station.show(player.suit.name, player.mods[player.suitIndex], bars(player.tuning), player.suit.glow);
  fitView();
}

// ---------- Garderobe: der eigene Charakter ----------

const mirrorSpot = new THREE.Vector3(mirror.x, mirror.y, mirror.z);
const atMirror = () => onFoot() && isNear(mirrorSpot, 1.9);
let armored = false; // trug beim Öffnen einen Anzug, der nur für die Vorschau verschwindet

const wardrobe = new Wardrobe($('station'), {
  onChange(character) {
    player.setCharacter(character);
    sound.play('clamp');
  },
  onClose() {
    if (armored) {
      player.suited = true;
      player.showPieces(true);
      if (insideBefore) toggleHelmet();
    }
    saveCharacter(player.character);
    room.sendLook(lookOf(player));
    updateStands();
    look.yaw = player.heading;
    look.pitch = -0.05;
    $('hud').hidden = false;
    fitView();
    lockPointer();
  },
});

function openWardrobe(spot = null) {
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  insideBefore = player.helmetView;
  if (insideBefore) toggleHelmet();
  player.velocity.set(0, 0, 0);
  if (spot) {
    player.position.copy(spot);
    player.heading = mirror.yaw;
  }
  stationYaw = player.heading;
  armored = player.suited;
  if (armored) {
    player.suited = false;
    player.showPieces(false);
  }
  $('hud').hidden = true;
  wardrobe.show(player.character);
  fitView();
}

// Figur neben das Menü rücken statt dahinter
function fitView() {
  if (editing() && innerWidth > 800) camera.setViewOffset(innerWidth, innerHeight, 210, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
}

// Zweimal schnell A oder D: Rolle
const DOUBLE_TAP = 280;
let lastTap = { code: '', time: 0 };
function checkDoubleTap(code) {
  const direction = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[code];
  if (!direction) { lastTap.code = ''; return; }
  const now = performance.now();
  if (lastTap.code === code && now - lastTap.time < DOUBLE_TAP) {
    player.startRoll(direction);
    lastTap.code = '';
  } else {
    lastTap = { code, time: now };
  }
}

addEventListener('keydown', e => {
  if (!started) return;
  if (konsole.open) {
    if ((e.code === 'Escape' || e.code === 'F2') && !e.repeat) { e.preventDefault(); konsole.close(); }
    return;
  }
  if (e.code === 'F2' && !e.repeat && !menuOpen()) { e.preventDefault(); openKonsole(); return; }
  if (wardrobe.open) {
    if (['Escape', 'KeyG', 'KeyE'].includes(e.code) && !e.repeat) wardrobe.close();
    return;
  }
  if (station.open) {
    const typing = e.target.matches?.('input[type=text]'); // E gehört auch in Farbcodes
    if ((e.code === 'Escape' || (e.code === 'KeyE' && !typing)) && !e.repeat) station.close();
    return;
  }
  if (terminal.open) {
    if ((e.code === 'Escape' || e.code === 'KeyE') && !e.repeat) terminal.leave(terminal.onClose);
    return;
  }
  if (board.open) {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyJ') board.close();
    const step = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code];
    if (step) { e.preventDefault(); board.move(step); }
    return;
  }
  if (skilltree.open) {
    if (e.ctrlKey || e.metaKey) return;
    if ((e.code === 'Escape' || e.code === 'KeyT') && !e.repeat) skilltree.close();
    const way = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (way) { e.preventDefault(); skilltree.move(...way); }
    return;
  }
  if (dead > 0 && !['KeyR', 'KeyM'].includes(e.code)) {
    if (GAME_KEYS.has(e.code)) { e.preventDefault(); keys.add(e.code); } // Gehaltenes gilt nach der Rückkehr weiter
    return;
  }
  if (finisher.active && !['KeyR', 'KeyM'].includes(e.code)) {
    if (GAME_KEYS.has(e.code)) { e.preventDefault(); keys.add(e.code); } // Gehaltenes gilt nach der Cutscene weiter
    if (e.code === 'Enter' && !e.repeat) finisher.skip();
    return;
  }
  if (hero.cine && !['KeyR', 'KeyM'].includes(e.code)) {
    if (GAME_KEYS.has(e.code) || e.code === 'Tab') { e.preventDefault(); keys.add(e.code); }
    if (e.code === 'Enter' && !e.repeat) hero.skip();
    return;
  }
  if (dresser.active && !['KeyR', 'KeyM'].includes(e.code)) {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) dresser.skip();
    return;
  }
  if (sentry.busy && !sentry.catching && !['KeyR', 'KeyM'].includes(e.code)) {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) sentry.skip();
    return;
  }
  if (map.open) { // allein steht das Spiel still, solange die große Karte offen ist
    if ((e.code === 'KeyK' || e.code === 'Escape') && !e.repeat) map.close();
    return;
  }
  if (e.code === 'KeyK' && !e.repeat) { openMap(); return; }
  if (hero.on && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.code === 'Tab') e.preventDefault();
    if (e.repeat ? e.code === 'Tab' : heroKey(e.code)) return;
  }
  if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey) {
    if (onFoot() && dead <= 0 && !launch.active && !lift.active) openWardrobe();
    else if (player.flying) toast('Zum Umziehen erst landen');
    return;
  }
  if (e.code === 'KeyJ' && !e.repeat && !lift.active && !launch.active && !player.suitUp) { openBoard(); return; }
  if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !lift.active && !launch.active && !player.suitUp) { openTree(); return; }
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (lift.active && !['KeyV', 'KeyR', 'KeyM'].includes(e.code)) {
    if (e.code === 'Space' && !e.repeat) lift.skip();
    return;
  }
  if (launch.active && !['KeyV', 'KeyR', 'KeyM'].includes(e.code)) { keys.add(e.code); return; }
  if (launch.ready && !e.repeat && (e.code === 'Space' || e.code === 'KeyE')) { keys.clear(); launch.start(); return; }
  if (player.suitUp && !player.suitUp.rush && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) { player.skipSuitUp(); return; }
  if (!e.repeat && !player.suitUp) {
    if (!player.suited && e.code === 'Space') { player.jump(); return; }
    if (!player.suited && e.code === 'KeyN') {
      if (sentry.out) toggleSentry();
      else if (player.portable) player.startNano(false);
      else toast('Wähle zuerst am Terminal einen Anzug');
      return;
    }
    if (player.suited && e.code === 'KeyN') {
      if (!player.portable) { keys.clear(); toggleSentry(); return; }
      else if (player.flying) toast('Zum Ablegen erst landen');
      else {
        if (player.helmetView) toggleHelmet();
        player.startNano(true);
      }
    }
    if (player.suited && e.code === 'KeyH' && !player.helmetView) {
      player.maskOpen = !player.maskOpen;
      sound.play('mask');
    }
  }
  if (e.code === 'KeyV' && !e.repeat) toggleHelmet();
  if (e.code === 'KeyQ' && !e.repeat) {
    const refusal = player.toggleHyper();
    if (refusal) toast(refusal);
  }
  if (e.code === 'KeyE' && !e.repeat) {
    if (atTerminal()) { openTerminal(); return; }
    if (atStation()) { openStation(stationSpot, bench.yaw); return; }
    if (atMirror()) { openWardrobe(mirrorSpot); return; }
    const core = nearCore();
    if (core) { useCore(core); return; }
    const giant = nearGiant();
    if (giant) { useGiant(giant); return; }
    const { action } = missions;
    if (action) { action.use(); return; }
    if (lift.ready) { keys.clear(); lift.start(); return; }
  }
  const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (slot >= 0 && !e.repeat && deck.use(slot, direction)) punch = Math.max(punch, 5);
  if (e.code === 'KeyX' && !e.repeat && !e.ctrlKey && !e.metaKey && ults.use()) { punch = Math.max(punch, 12); shake = Math.max(shake, 0.6); }
  if (e.code === 'KeyB' && !e.repeat && !e.ctrlKey && !e.metaKey && finisher.use(lock.drone)) return;
  if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey) restart();
  if (e.code === 'KeyM' && !e.repeat) { toast(sound.toggle() ? 'Ton aus' : 'Ton an'); drawVolume(); }
  if (!e.repeat) checkDoubleTap(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); firing = false; });

$('startButton').addEventListener('click', start);

// ---------- Lautstärke: Regler auf dem Startbild und im Spiel, dazu + und - ----------

const VOLUME_STORE = 'kestrel-beta-volume';
const sliders = [$('volumeStart'), $('volumeGame')];
let volumeTimer = 0;
function drawVolume() {
  const percent = sound.muted ? 0 : Math.round(sound.volume * 100);
  for (const slider of sliders) {
    slider.value = percent;
    slider.style.setProperty('--fill', `${percent}%`);
    slider.nextElementSibling.textContent = percent ? `${percent} %` : 'aus';
  }
}
function setVolume(value) {
  sound.setVolume(value);
  try { localStorage.setItem(VOLUME_STORE, String(sound.volume)); } catch { /* gilt dann bis zum Neuladen */ }
  drawVolume();
}
try {
  const saved = parseFloat(localStorage.getItem(VOLUME_STORE));
  if (saved >= 0 && saved <= 1) sound.setVolume(saved);
} catch { /* dann eben Grundlautstärke */ }
drawVolume();
for (const slider of sliders) {
  slider.addEventListener('input', () => setVolume(slider.value / 100));
  slider.addEventListener('change', () => { sound.start(); sound.play('ring'); if (started) slider.blur(); });
}
$('volume').addEventListener('mousemove', e => e.stopPropagation()); // Ziehen am Regler dreht nicht die Kamera
addEventListener('keydown', e => {
  const step = { '+': 0.05, '=': 0.05, '-': -0.05 }[e.key];
  if (!step || !started || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input:not([type=range])')) return;
  setVolume(Math.round((sound.muted ? 0 : sound.volume) * 20 + step * 20) / 20);
  if (!e.repeat) sound.play('ring');
  $('volume').classList.add('show');
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => $('volume').classList.remove('show'), 1600);
});
// Maus frei (Esc) und kein Menü offen: Regler anbieten
document.addEventListener('pointerlockchange', () => {
  const free = started && document.pointerLockElement !== canvas && !cursorMenu();
  $('volume').classList.toggle('free', free);
});
$('minimap-frame').addEventListener('click', e => { e.currentTarget.blur(); openMap(); });
canvas.addEventListener('mousedown', e => {
  if (!started || editing() || terminal.open || board.open || skilltree.open || konsole.open || e.button !== 0) return;
  if (document.pointerLockElement !== canvas) lockPointer();
  firing = true;
});
$('quest').addEventListener('click', e => { e.currentTarget.blur(); openBoard(); });
addEventListener('mouseup', () => { firing = false; });
addEventListener('mousemove', e => {
  if (!started || map.open || board.open || skilltree.open || konsole.open || (document.pointerLockElement !== canvas && !(e.buttons & 1))) return;
  if (terminal.open) {
    if (e.target === canvas) rig.spin.angle += e.movementX * 0.01;
    return;
  }
  if (editing()) { // Ziehen dreht den Anzug in der Vorschau
    if (e.target === canvas) player.heading += e.movementX * 0.01;
    return;
  }
  if (finisher.active || hero.cine) return;
  const turn = ults.active === 'unibeam' ? 0.001 : 0.0024; // der Strahl ist träge
  look.yaw -= e.movementX * turn;
  look.pitch = clamp(look.pitch - e.movementY * turn, -1.3, 1.3);
});

const axis = (plus, minus) => Number(plus.some(k => keys.has(k))) - Number(minus.some(k => keys.has(k)));
function readInput() {
  return {
    forward: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
    right: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
    up: axis(['Space'], ['KeyC']),
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

// ---------- Kamera ----------

const direction = new THREE.Vector3();
const pivot = new THREE.Vector3();
const offset = new THREE.Vector3();
const probe = new THREE.Vector3();
const blendPosition = new THREE.Vector3();
const blendTurn = new THREE.Quaternion();
let hyperHint = true;
let blend = 0; // Rest der weichen Rückkehr aus der Anlege-Kamera

// Abstand verkürzen, bevor die Kamera in Wand oder Fels steckt
// Hat die Kamera hier Platz? Mit Abstand, sonst schneidet das Bild in Wände und Decken
const LENS = 0.32;
function roomy(p) {
  if (world.blocked(p)) return false;
  for (const axis of ['x', 'y', 'z']) for (const side of [-LENS, LENS]) {
    p[axis] += side;
    const hit = world.blocked(p);
    p[axis] -= side;
    if (hit) return false;
  }
  return true;
}

function freeDistance(wanted, way = direction) {
  if (player.ghost && !world.underground) return wanted;
  let free = 0;
  for (let d = 0.25; d < wanted; d += 0.25) {
    if (!roomy(probe.copy(pivot).addScaledVector(way, -d))) return free;
    free = d;
  }
  return wanted;
}

// Drehpunkt über der Figur. Unter Decken rutscht er nur so hoch, wie Platz ist
function placePivot(dt) {
  const { tall, position } = player;
  const [low, high] = [1.3 * tall, 2.5 * tall];
  pivot.copy(position);
  pivot.y += low;
  if (player.ghost && !world.underground) pivotRise = high;
  else {
    let rise = low;
    while (rise < high) {
      pivot.y = position.y + rise + 0.1;
      if (!roomy(pivot)) break;
      rise += 0.1;
    }
    pivotRise = rise < pivotRise ? rise : Math.min(rise, damp(pivotRise, high, 5, dt));
  }
  pivot.y = position.y + pivotRise;
  probe.copy(pivot).add(cameraLag);
  if (roomy(probe) || (player.ghost && !world.underground)) pivot.copy(probe);
}

// Kamera umkreist den Piloten, während sich der Anzug schließt
function placeSuitUpCamera() {
  const k = player.suitUp.time / player.suitUp.end;
  const angle = player.heading + Math.PI + 0.9 - k * 1.5;
  const distance = (4.4 - k * 2.3) * player.tall;
  pivot.copy(player.position);
  pivot.y += (1.05 + k * 0.5) * player.tall;
  camera.position.set(pivot.x + Math.sin(angle) * distance, pivot.y + 0.25 + (1 - k) * 0.4, pivot.z + Math.cos(angle) * distance);
  camera.lookAt(pivot);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
}

// Faustlandung: kurz von schräg vorn und tief gezeigt, wenn dort Platz ist
function placeHeroCamera() {
  const angle = player.heading + Math.PI - 0.55 + (player.heroTime - 1.6) * 0.18;
  pivot.copy(player.position);
  pivot.y += 0.75 * player.tall;
  direction.set(-Math.sin(angle), -0.12, -Math.cos(angle)).normalize();
  const distance = freeDistance(4.3 * player.tall);
  if (distance < 3 * player.tall) return;
  camera.position.copy(pivot).addScaledVector(direction, -distance);
  camera.lookAt(pivot);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
}

// Feste Kamera vor der Figur, dahinter Werkbank oder Reaktor
function placeStationCamera() {
  pivot.copy(player.position);
  pivot.y += 1.05 * player.tall;
  const yaw = stationYaw - 0.25;
  const back = 3.3 * player.tall;
  camera.position.set(pivot.x - Math.sin(yaw) * back, pivot.y + 0.3, pivot.z - Math.cos(yaw) * back);
  camera.lookAt(pivot);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
}

function placeLiftCamera() {
  lift.placeCamera(camera, pivot);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
  look.yaw = player.heading;
  look.pitch = -0.05;
}

function placeLaunchCamera() {
  launch.placeCamera(camera, pivot);
  blendPosition.copy(camera.position);
  blendTurn.copy(camera.quaternion);
  blend = 1;
}

function placeHelmetCamera() {
  camera.position.copy(player.position);
  camera.position.y += (player.body.position.y + 0.95) * player.tall;
  camera.position.addScaledVector(direction, 0.32 * player.tall);
  camera.lookAt(pivot.copy(camera.position).add(direction));
}

let beamView = 0; // 0 = hinter der Figur, 1 = über der Schulter

let tight = false;
let pivotRise = 2.5; // Höhe des Drehpunkts über den Füßen
let tilt = 0;        // flacherer Kamerawinkel unter Decken
const slope = new THREE.Vector3();

function updateCamera(dt) {
  direction.set(
    -Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch), -Math.cos(look.yaw) * Math.cos(look.pitch)
  );
  cameraDistance = damp(cameraDistance, (player.hyper ? 11 : player.boosting ? 9.5 : player.flying ? 7.5 : 6) * player.tall, 4, dt); // Hulkbuster brauchen mehr Abstand
  // Kamera hängt etwas nach, so werden Beschleunigen und Bremsen spürbar
  offset.copy(player.velocity).multiplyScalar(-0.035).clampLength(0, 1.7);
  cameraLag.lerp(offset, 1 - Math.exp(-5 * dt));
  placePivot(dt); // Figur sitzt unter dem Fadenkreuz
  // Beim Unibeam über die rechte Schulter, sonst verdeckt die Figur ihren eigenen Strahl
  beamView = damp(beamView, ults.active === 'unibeam' ? 1 : 0, 6, dt);
  probe.copy(pivot);
  probe.x += Math.cos(look.yaw) * 3 * beamView;
  probe.z -= Math.sin(look.yaw) * 3 * beamView;
  if (beamView > 0.01 && roomy(probe)) pivot.copy(probe);
  // Stößt die Kamera beim Blick nach unten an die Decke, geht sie flacher hinter die Figur statt in sie hinein
  const lay = angle => slope.set(-Math.sin(look.yaw) * Math.cos(angle), Math.sin(angle), -Math.cos(look.yaw) * Math.cos(angle));
  let [best, flat] = [freeDistance(cameraDistance), 0];
  for (let t = 0.15; t <= 0.46 && best < cameraDistance * 0.8 && look.pitch + t < 0.1; t += 0.15) {
    const free = freeDistance(cameraDistance, lay(look.pitch + t));
    if (free > best + 0.4) [best, flat] = [free, t];
  }
  tilt = damp(tilt, flat, 8, dt);
  const distance = tilt > 0.01 ? freeDistance(cameraDistance, lay(look.pitch + tilt)) : best;
  camera.position.copy(pivot).addScaledVector(tilt > 0.01 ? slope : direction, -distance);
  // Über dem Boden bleiben, aber nicht durch eine dünne Decke nach oben springen
  const ground = world.floorAt(camera.position.x, camera.position.z, camera.position.y - 0.9) + 0.5;
  if (camera.position.y < ground && (ground - camera.position.y > 0.5 || roomy(probe.copy(camera.position).setY(ground)))) camera.position.y = ground;
  camera.lookAt(probe.copy(camera.position).addScaledVector(direction, 60));
  pivot.addScaledVector(direction, 60);
  tight = distance < 0.95 * player.tall && !player.helmetView; // so nah, dass man in der Figur säße
  if (finisher.active) {
    finisher.placeCamera(camera);
    blendPosition.copy(camera.position);
    blendTurn.copy(camera.quaternion);
    blend = 1;
  } else if (terminal.open) placeTerminalCamera();
  else if (dresser.active) {
    dresser.placeCamera(camera, pivot);
    blendPosition.copy(camera.position);
    blendTurn.copy(camera.quaternion);
    blend = 1;
  } else if (sentry.busy && sentry.phase !== 'call' && !sentry.catching && !calm.matches && sentry.placeCamera(camera, pivot, direction, freeDistance)) {
    blendPosition.copy(camera.position);
    blendTurn.copy(camera.quaternion);
    blend = 1;
  } else if (started && player.suitUp && !player.suitUp.rush) placeSuitUpCamera();
  else if (editing()) placeStationCamera();
  else if (started && player.helmetView) placeHelmetCamera();
  else if (lift.active) placeLiftCamera();
  else if (launch.active) placeLaunchCamera();
  else if (player.heroTime > 0.9 && !calm.matches) placeHeroCamera();
  if (blend > 0 && !finisher.active && !player.suitUp && !editing() && !terminal.open && !dresser.active && (!(lift.active || launch.active) || player.helmetView)) {
    blend = Math.max(0, blend - dt / 0.8);
    const k = blend * blend * (3 - 2 * blend);
    camera.position.lerp(blendPosition, k);
    camera.quaternion.slerp(blendTurn, k);
  }

  const film = hero.placeCamera(camera); // Kamerafahrten der Fähigkeiten blenden weich hinüber
  player.body.visible = !(tight && !film && blend === 0); // sonst sähe man die Figur von innen

  // Wackeln wächst quadratisch: leichte Stöße bleiben leicht, der Startknall sitzt
  shake = Math.max(0, shake - dt * 1.5);
  punch = damp(punch, 0, 6, dt);
  const jolt = calm.matches ? 0 : Math.max(shake * shake, player.hyper ? player.fuse * 0.05 : 0);
  const t = performance.now() / 1000;
  camera.position.x += Math.sin(t * 71) * jolt * 0.45;
  camera.position.y += Math.sin(t * 83 + 1) * jolt * 0.45;
  camera.rotateZ(Math.sin(t * 59 + 2) * jolt * 0.05 - (calm.matches || finisher.active || hero.cine ? 0 : player.bank.x * (player.helmetView ? 0.35 : 0.1)));

  baseFov = damp(baseFov, player.hyper && !calm.matches ? 84 + 16 * player.fuse : launch.active ? 68 : player.boosting ? 84 : 65, 4, dt);
  if (finisher.active) baseFov = finisher.fov;
  const fov = (film ? THREE.MathUtils.lerp(baseFov, film.fov, film.w) : baseFov) + (calm.matches ? 0 : punch);
  if (Math.abs(fov - camera.fov) > 0.001) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

// ---------- Zielerfassung, Warnungen im Helm ----------

const LOCK_RANGE = 280;
const LOCK_TIME = 0.55;
const lock = { drone: null, amount: 0, last: new THREE.Vector3(), velocity: new THREE.Vector3() };

// Winkel zwischen Blick und Drohne, unendlich wenn nicht erfassbar
function lockAngle(drone) {
  probe.copy(drone.group.position).sub(camera.position);
  return drone.respawn > 0 || probe.length() > (drone.range ?? LOCK_RANGE) ? Infinity : probe.angleTo(direction);
}

function updateLock(dt, frozen) {
  if (lock.drone && lockAngle(lock.drone) > 0.3) lock.drone = null;
  if (!lock.drone) {
    const best = world.targets.reduce((a, b) => (lockAngle(a) <= lockAngle(b) ? a : b));
    if (lockAngle(best) > 0.17) return;
    lock.drone = best;
    lock.amount = 0;
    lock.last.copy(best.group.position);
  }
  const position = lock.drone.group.position;
  if (frozen) lock.velocity.set(0, 0, 0);
  else if (dt > 0) lock.velocity.copy(position).sub(lock.last).divideScalar(dt);
  lock.last.copy(position);
  const before = lock.amount;
  lock.amount = Math.min(1, lock.amount + dt / LOCK_TIME);
  if (before < 1 && lock.amount === 1) sound.play('lock');
}

// Zielrahmen in Bildschirmpunkten, für Helm- und Außenansicht
function lockTarget() {
  if (!lock.drone) return null;
  probe.copy(lock.drone.group.position);
  const distance = probe.distanceTo(camera.position);
  probe.project(camera);
  return { x: (probe.x * 0.5 + 0.5) * innerWidth, y: (0.5 - probe.y * 0.5) * innerHeight, amount: lock.amount, distance };
}

let warnTimer = 0;
function readWarnings(dt) {
  const list = [];
  const pos = player.position;
  if (player.flying && player.speed > 20) {
    for (let t = 0.2; t <= 1.4; t += 0.1) {
      probe.copy(pos).addScaledVector(player.velocity, t);
      probe.y += 1;
      if ((probe.y < 0 && !world.underground) || world.blocked(probe)) { list.push(player.velocity.y < -12 ? 'Hochziehen' : 'Hindernis voraus'); break; }
    }
  }
  if (player.vigor.weak) list.push('Integrität niedrig');
  if (player.exhausted) list.push('Schub leer');
  else if (player.energy < 25) list.push('Energie niedrig');
  warnTimer -= dt;
  if (list.length && warnTimer <= 0) { sound.play('warn'); warnTimer = 0.45; }
  return list;
}

function drawHelmet(dt) {

  const pos = player.position;
  helmet.draw({
    color: `color-mix(in srgb, #${player.suit.glow.toString(16).padStart(6, '0')} 55%, white)`,
    suit: player.suit.name,
    pitch: look.pitch,
    roll: calm.matches ? 0 : player.bank.x * -0.35,
    fov: camera.fov,
    speed: shownSpeed(player.speed) * 3.6,
    altitude: Math.max(0, pos.y - world.floorAt(pos.x, pos.z, pos.y)),
    energy: player.energy,
    integrity: player.vigor.value,
    maxIntegrity: player.vigor.max,
    weak: player.vigor.weak,
    ring: `${world.nextRing}/${world.rings.length}`,
    lap: formatTime(world.lapTime),
    kills,
    level: progress.level,
    lock: lockTarget(),
    warnings: readWarnings(dt),
    time: performance.now() / 1000,
  });
}

// ---------- HUD ----------

const formatTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  toastUntil = performance.now() + 2200;
}

// Leben und Schild der Riesendrohne am oberen Rand
function drawBoss() {
  const boss = missions.active?.offer.type === 'boss' ? missions.foes.find(foe => foe.max) : null;
  const box = $('boss');
  box.hidden = !boss;
  if (!boss) return;
  const life = Math.max(0, boss.hp / boss.max);
  box.classList.toggle('shielded', !!boss.shield);
  box.style.setProperty('--life', life);
  const left = missions.foes.filter(foe => foe !== boss && foe.hp > 0).length;
  $('bossState').textContent = boss.shield ? `Schild aktiv, noch ${left} Begleiter` : `${Math.ceil(life * 100)} %`;
}

function drawUlt() {
  const { chosen, charge, ready, active, left } = ults;
  const box = $('ult');
  box.hidden = !chosen;
  document.body.classList.toggle('timestop', ults.frozen);
  document.body.classList.toggle('slow', deck.active.slow > 0 && !ults.frozen);
  if (!chosen) return;
  box.style.setProperty('--full', active ? left / ULTS[active].time : charge / 100);
  box.classList.toggle('ready', ready);
  box.classList.toggle('active', !!active);
  box.querySelector('b').textContent = active ? Math.ceil(left) : ready ? 'X' : `${Math.floor(charge)} %`;
  box.querySelector('span').textContent = ULTS[chosen].name;
}

function drawFinish() {
  const { charge, ready } = finisher;
  const box = $('finish');
  box.style.setProperty('--full', charge / FINISH_FULL);
  box.classList.toggle('ready', ready);
  const text = ready ? (player.flying ? 'Bereit, in der Luft' : 'Bereit, am Boden') : `${Math.floor(charge)} %`;
  if ($('finishState').textContent !== text) $('finishState').textContent = text;
}

const marker = new THREE.Vector3();
function updateHud() {
  const pos = player.position;

  $('rings').textContent = `${world.nextRing}/${world.rings.length}`;
  $('time').textContent = formatTime(world.lapTime);
  $('best').textContent = bestLap === null ? '–' : formatTime(bestLap);

  $('treeHint').textContent = progress.canBuy ? `Skilltree (${progress.points})` : 'Skilltree';
  $('level').textContent = progress.level;
  $('xpBar').firstElementChild.style.transform = `scaleX(${progress.need ? progress.into / progress.need : 1})`;

  if (performance.now() > toastUntil) {
    if (levelNote) { toast(levelNote); levelNote = null; } else $('toast').classList.remove('show');
  }
  const way = lift.ready;
  const pad = launch.ready;
  const near = nearCore();
  const giant = nearGiant();
  $('prompt').hidden = !near && !giant && !way && !pad && !atStation() && !atMirror() && !atTerminal();
  if (atTerminal()) $('promptText').textContent = player.suited ? 'Anzug-Terminal öffnen' : 'Anzug am Terminal auswählen';
  if (pad) $('promptText').textContent = 'Startstrecke zünden';
  if (way) $('promptText').textContent = way === 'down' ? 'Andocken und zur Anzughalle fahren' : 'Zum Landedeck hochfahren';
  if (atStation()) $('promptText').textContent = 'Fähigkeiten wählen';
  if (atMirror()) $('promptText').textContent = 'Garderobe öffnen';
  for (let slot = 0; slot < SLOTS; slot++) {
    const { name, ready, active, charges } = deck.status(slot) ?? { name: 'leer', ready: 0, active: false };
    const box = $('ability' + slot);
    box.querySelector('span').textContent = charges > 1 ? `${name} ×${charges}` : name;
    box.querySelector('i').style.transform = `scaleX(${ready})`;
    box.classList.toggle('ready', ready === 1);
    box.classList.toggle('active', active);
  }
  drawUlt();
  drawFinish();
  powers.draw(hero.on ? hero.status() : null);
  drawBoss();
  $('death').hidden = dead <= 0;
  if (dead > 0) $('deathTime').textContent = Math.ceil(dead);
  if (giant) $('promptText').textContent = isWorn(giant) ? `Aus ${SUITS[giant.suit].name} aussteigen` : `In ${SUITS[giant.suit].name} einsteigen`;
  if (near) $('promptText').textContent = isWorn(near) ? (player.suited ? 'Fähigkeiten wählen' : 'Nano-Anzug anlegen') : 'Nano-Kern nehmen';
  const { action } = missions;
  if (action && !near && !pad) {
    $('prompt').hidden = false;
    $('promptText').textContent = action.label;
  }
  const key = $('prompt').querySelector('kbd');
  const falling = player.peak !== null && !player.suitUp && dead <= 0;
  key.textContent = 'E';
  if ($('prompt').hidden && sentry.out && !sentry.busy) { // sonst nichts in Reichweite: Hinweis auf den Wächter
    $('prompt').hidden = false;
    key.textContent = 'N';
    $('promptText').textContent = sentry.near && player.peak === null ? 'Einsteigen' : 'Anzug rufen';
  } else if ($('prompt').hidden && !player.suited && player.portable && (onFoot() || falling) && !dresser.active) {
    $('prompt').hidden = false;
    key.textContent = 'N';
    $('promptText').textContent = falling ? 'Anzug rufen' : 'Nano-Anzug anlegen';
  }
  $('skip').hidden = !(player.suitUp && !player.suitUp.rush) && !dresser.active && !(sentry.busy && !sentry.catching) && !(lift.active && lift.stage === 2);
  $('marker').style.visibility = world.underground ? 'hidden' : '';
  $('hud').classList.toggle('dressing', !!player.suitUp || dresser.active || sentry.busy);
  $('hud').classList.toggle('bare', !player.suited && !dresser.active && !sentry.busy); // ohne Anzug keine Anzugdaten
  $('hurt').style.opacity = hurt > 0.02 ? hurt * 0.6 : 0;
  drawSuitHud();

  // Markierung für den nächsten Ring, am Bildrand festgehalten
  placeMarker($('marker'), world.targetRing.position, 14); // Schild über dem Ring, damit die Öffnung frei bleibt
  $('distance').textContent = `${Math.round(world.targetRing.position.distanceTo(pos))} m`;
  drawQuest();
}

function placeMarker(node, target, up) {
  marker.copy(target);
  marker.y += up;
  marker.applyMatrix4(camera.matrixWorldInverse);
  const behind = marker.z > 0;
  marker.applyMatrix4(camera.projectionMatrix);
  let { x, y } = marker;
  if (behind) { x = -x; y = -y; }
  const reach = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
  if (behind || reach > 1) { x /= reach; y /= reach; }
  node.style.transform =
    `translate(${(x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - y * 0.5) * innerHeight}px) translate(-50%, -50%)`;
}

// Himmelsrichtung im Uhrzeigersinn ab Uptown (+x), Osten ist +z
const bearingOf = (x, z) => Math.atan2(z, x);
const suitColor = () => `color-mix(in srgb, #${player.suit.glow.toString(16).padStart(6, '0')} 65%, white)`;
let shownColor = '';
let lastDraw = 0;

function drawSuitHud() {
  if (!player.suited || player.suitUp || player.helmetView) { suitHud.clear(); return; }
  const color = suitColor();
  if (color !== shownColor) $('hud').style.setProperty('--glow', shownColor = color);
  const { position: pos, tuning } = player;
  const ring = world.targetRing.position;
  const now = performance.now() / 1000;
  const canHyper = tuning.hyperSpeed > 0;
  suitHud.draw({
    color, canHyper, kills,
    lock: lockTarget(),
    dt: Math.min(0.05, now - lastDraw),
    calm: calm.matches,
    suit: player.suit.name,
    speed: player.speed,
    topSpeed: player.hyper ? tuning.hyperSpeed : tuning.boostSpeed,
    energy: player.energy,
    integrity: player.vigor.value,
    maxIntegrity: player.vigor.max,
    weak: player.vigor.weak,
    power: Math.min(1, player.power / 2.4),
    load: player.flying ? Math.hypot(player.acceleration.x, player.acceleration.y + 9.81, player.acceleration.z) / 9.81 : 1,
    altitude: Math.max(0, pos.y - world.floorAt(pos.x, pos.z, pos.y)),
    bearing: bearingOf(direction.x, direction.z),
    ringBearing: bearingOf(ring.x - pos.x, ring.z - pos.z),
    maskOpen: player.maskOpen,
    flying: player.flying,
    boosting: player.boosting,
    hyper: player.hyper,
    fuse: player.fuse,
    firing: player.aimTime > 0,
  });
  lastDraw = now;
  const mark = (id, on, off = false) => {
    $(id).classList.toggle('on', on);
    $(id).classList.toggle('off', off);
  };
  mark('keyBoost', player.boosting && !player.hyper, player.exhausted);
  mark('keyHyper', player.hyper, !player.hyper && (!canHyper || player.energy < 25));
  mark('keyFire', player.aimTime > 0, player.energy < tuning.shotCost);
  mark('keyDown', keys.has('KeyC'), !player.flying);
  mark('keyMask', player.maskOpen);
  $('keyNano').lastChild.textContent = player.suit.nano ? 'Anzug ablegen' : 'Aussteigen';
}

// ---------- Schleife ----------

const aimPoint = new THREE.Vector3();

const SHARED = new Set(['launch', 'sonic', 'mach', 'hero', 'land', 'crash', 'roll', 'rocket', 'nanites']); // sehen und hören auch die anderen
function handleEvents() {
  for (const event of player.events) {
    const { type, strength, position, velocity, color } = event;
    sound.play(type, strength);
    if (SHARED.has(type)) crew.sendEvent(type, position, velocity, type === 'roll' ? player.rollDirection : strength);
    if (type === 'impact') effects.impact(event, player.suit.glow);
    if (type === 'launch') {
      effects.launch(position);
      shake = 1;
      punch = 15;
    } else if (type === 'sonic') {
      effects.sonic(position, velocity);
      shake = Math.max(shake, 0.75);
      punch = 9;
      if (hyperHint && player.tuning.hyperSpeed && !player.hyper) {
        toast('Mit Q auf Überschall gehen');
        hyperHint = false;
      }
    } else if (type === 'mach') {
      effects.sonic(position, velocity);
      shake = 1;
      punch = 14;
      toast('Mach 1 durchbrochen');
    } else if (type === 'rocket') {
      hyperHint = false;
      shake = Math.max(shake, 0.4);
    } else if (type === 'crash') {
      effects.land(position, 1);
      shake = 1;
    } else if (type === 'hero') {
      effects.hero(position, strength, color ?? player.suit.glow, world);
      if (!world.underground) world.city.traffic.blast(position, 14, 6 + strength * 7, 1.5);
      shake = 1;
      punch = 6;
    } else if (type === 'frost') {
      effects.frost(position, player.nano.nanoTint.value);
    } else if (type === 'nano') {
      shake = Math.max(shake, 0.35);
    } else if (type === 'clamp') {
      effects.clamp(position);
      shake = Math.max(shake, 0.16);
    } else if (type === 'land') {
      effects.land(position, strength);
      shake = Math.max(shake, strength * 0.75);
    }
  }
  player.events.length = 0;

  // Autos: Aufprall, Explosion, Hupen und Rauch
  const { traffic } = world.city;
  for (const { type, position, strength } of traffic.events) {
    const near = clamp(1 - position.distanceTo(player.position) / 190, 0, 1);
    if (type === 'blast') {
      effects.wreck(position);
      sound.playAt('crash', near, 1);
      if (near > 0.75) shake = Math.max(shake, near * 0.6);
    } else if (type === 'bump') {
      effects.scrape(position, strength);
      sound.playAt('bump', near * strength, strength);
    } else if (type === 'splash') effects.land(position, 0.8);
    else sound.playAt(type, near * 0.7, 1);
  }
  traffic.events.length = 0;
}

function step(real) {
  const cine = finisher.active || !!hero.cine;
  const frozen = ults.frozen || dev.halt || cine; // Timestop, Cutscene oder aus der Konsole angehalten
  const pace = frozen ? 0 : deck.timeScale * hero.pace;
  const dt = real * pace; // Zeit der Welt
  const own = frozen || deck.ownPace ? real : dt; // Zeit für Figur und Kamera
  const others = cine ? real * (hero.cine ? hero.rate : finisher.rate) : frozen ? real : dt; // Freunde und Abläufe am Anzug bleiben im Timestop nicht hängen
  if (editing()) look.yaw = player.heading;
  if (terminal.open && !calm.matches) rig.spin.angle += real * 0.35;
  if (world.underground) rig.update(real, performance.now() / 1000, dresser.atRig && player.suitUp?.groups ? player.suitUp : null, dresser.active && dresser.atRig);
  if (started) {
    dresser.update(others);
    sentry.update(others);
    lift.update(others);
    const exit = launch.update(others);
    if (launch.active) {
      look.yaw = TOWER.yaw;
      look.pitch = 0;
    }
    if (exit === 'open') {
      toast('Luke öffnet sich');
      crew.sendEvent('hatch', player.position, player.velocity);
      effects.trails.forEach(t => t.reset());
    }
    if (exit === 'out') {
      look.pitch = 0.05;
      lift.reset(); // Fahrkorb wartet wieder oben auf dem Deck
    }
    if (dead > 0 && (dead -= real) <= 0) revive();
    if (finisher.active) finisher.update(real);
    else if (hero.drives && dead <= 0) hero.drive(real, own);
    else if (dead <= 0) player.update(own, readInput(), look);
    if (!cine) deck.update(real, others);
    // Der Strahl zieht zum erfassten Ziel, sonst zum Fadenkreuz
    if (lock.drone && lock.amount === 1) aimPoint.copy(lock.last);
    else aimPoint.copy(camera.position).addScaledVector(direction, 150);
    if (!cine) ults.update(real, aimPoint);
    hero.update(real, dead > 0 ? 0 : dt);
    deck.auras.update(others, { ...deck.active, aid: deck.aid }, ults.frozen);
    const fallen = world.fallen.splice(0);
    if (!cine) missions.update(dt);
    dev.hold();
    hero.hold();
    if (!player.vigor.value) die();
    else if (player.fatal) die(player.fatal);
    if (!cine) sentry.collide();
    if (dead <= 0) spiders.update(real);
    if (fallen.length) {
      sound.play('hit');
      kills += fallen.length;
      gainXp(fallen.reduce((sum, kind) => sum + DRONES[kind].xp, 0));
    }
    const event = cine ? null : world.checkRing(player.position);
    if (event) { sound.play('ring'); gainXp(XP[event.type]); ults.gain(ULT_CHARGE.ring); }
    if (!hero.on) ults.gain(world.scored);
    world.scored = 0;
    if (!hero.on) finisher.gain(world.dealt);
    world.dealt = 0;
    if (event && progress.has('magnetfuel')) player.energy = Math.min(100, player.energy + RING_ENERGY);
    if (event?.type === 'ring') toast(`Ring ${world.nextRing} von ${world.rings.length}`);
    if (event?.type === 'lap') {
      const record = bestLap === null || event.time < bestLap;
      if (record) bestLap = event.time;
      toast(`${record ? 'Bestzeit' : 'Runde geschafft'}: ${formatTime(event.time)}`);
    }
  } else {
    // Titelansicht: Figur steht im Licht, die Kamera pendelt vor ihr
    player.heading = world.spawn.yaw;
    look.yaw = player.heading + Math.PI + 0.45 + Math.sin(performance.now() / 4000) * 0.25;
    player.update(dt, { forward: 0, right: 0, up: 0, boost: false }, look);
  }
  squad.update(dt, { peace: !started || sheltered() || onDeck() || menuOpen() || dev.peace, frozen });
  world.update(dt, player.position, started && !player.flying && !player.carried);
  const { x, y, z } = player.position;
  world.setUnderground(world.inVault(x, y, z) || (lift.active && y < TOWER.deck - 5) || (launch.active && !launch.high));
  // Tunnel und Aufzugschacht kreuzen sich, deshalb ist immer nur eines von beiden zu sehen
  const showTunnel = launch.visible || (world.underground && !lift.active);
  world.tunnel.group.visible = showTunnel;
  world.tower.shaft.visible = !showTunnel;
  renderer.shadowMap.autoUpdate = !world.underground;
  if (world.lapRunning && !cine) world.lapTime += real - dt; // Rundenzeit bleibt echt
  if (player.heroTime > 0.9) look.pitch = damp(look.pitch, -0.08, 6, dt); // nach dem Sturzflug wieder geradeaus blicken
  hurt = damp(hurt, 0, 4, real);
  updateCamera(own);
  updateScanner();
  camera.updateMatrixWorld();
  if (terminal.open) placeTags();
  if (started) {
    if (!cine && player.suited && !player.suitUp && !dresser.active && !lift.active && !launch.active && !editing() && !world.underground && player.heroTime <= 0.9) updateLock(own, frozen);
    else lock.drone = null;
    const speed = player.flying && !calm.matches ? player.speed : 0;
    rush.update(own, THREE.MathUtils.smoothstep(speed, 42, 105) * 0.55 + THREE.MathUtils.smoothstep(speed, 105, 200) * 0.45);
    if (!cine && !lift.active && !launch.active && !dresser.active && !sentry.busy && dead <= 0 && (firing || keys.has('KeyF'))) {
      aimPoint.copy(camera.position).addScaledVector(direction, 130);
      if (lock.drone && lock.amount === 1) {
        // Erfasstes Ziel: auf den Punkt zielen, an dem die Drohne beim Einschlag ist
        const flight = lock.last.distanceTo(camera.position) / player.tuning.shotSpeed * (own === dt ? 1 : pace);
        aimPoint.copy(lock.last).addScaledVector(lock.velocity, flight);
      }
      const shot = hero.on && hero.attack() ? null : player.shoot(aimPoint);
      if (shot) {
        crew.sendEvent('shot', shot.mesh.position, probe.copy(shot.velocity).normalize());
        effects.muzzle(shot.mesh.position, probe, player.suit.glow, Math.min(1.6, player.tuning.shotSize));
      }
    }
    updateHud();
    $('cineFlash').style.opacity = calm.matches ? 0 : finisher.white * 0.45;
    $('glare').style.opacity = calm.matches ? 0 : Math.min(0.85, hero.white * 0.6);
    $('gloom').style.opacity = (world.nights.depth ?? 0) * 0.75;
    map.drawMini();
    if (player.helmetView && !player.suitUp) drawHelmet(dt);
    else helmet.clear();
  }
  handleEvents();
  for (const spot of world.booms.splice(0)) effects.boom(spot);
  if (started) crew.sendState(real, readInput(), look);
  crew.update(others);
  if (!world.underground) effects.smoulder(dt, world.city.traffic.loose);
  effects.update(others, player, world, camera, canvas.height);
  sound.update(started ? player.power : 0, started ? player.speed : 0, hero.form);
}

function resize() {
  renderer.setPixelRatio(grafik.ratio);
  grafik.resize(innerWidth, innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  helmet.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  suitHud.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  rush.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  fitView();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- Grafikstufe ----------

const GRAPHICS_STORE = 'kestrel-beta-grafik';
const RUNG_STORE = 'kestrel-beta-grafik-auto';
const graphicsButton = $('graphics');
grafik.onLevel = () => { for (const field of [world.city.gras, world.meadow]) field.setup(HALME[grafik.level]); world.city.fassaden.setup(grafik.spec.teile); world.shade.resolve(grafik.spec.shadow, grafik.spec.takt); resize(); showGraphics(); };
grafik.onSize = resize;
grafik.onRung = rung => { try { localStorage.setItem(RUNG_STORE, rung); } catch { /* dann misst sie nächstes Mal neu */ } };
function showGraphics() { graphicsButton.textContent = `Grafik: ${grafik.auto ? 'Automatisch' : grafik.spec.name}`; }
function chooseGraphics(name) {
  grafik.choose(name);
  grafik.onLevel();
  try { localStorage.setItem(GRAPHICS_STORE, name); } catch { /* gilt dann bis zum Neuladen */ }
}
graphicsButton.addEventListener('click', () => {
  const order = ['auto', ...Object.keys(LEVELS)];
  chooseGraphics(order[(order.indexOf(grafik.auto ? 'auto' : grafik.level) + 1) % order.length]);
});
{
  let stored = null;
  try { stored = localStorage.getItem(GRAPHICS_STORE); } catch { /* ohne Speicher entscheidet die Automatik */ }
  try { grafik.start = clamp(Math.floor(Number(localStorage.getItem(RUNG_STORE) ?? 1)) || 0, 0, 5); } catch { /* beginnt in der Mitte */ }
  grafik.choose(Object.hasOwn(LEVELS, stored ?? '') ? stored : 'auto');
  grafik.onLevel();
}


// ---------- Entwicklerkonsole (F2), nur mit Freigabe, siehe ausweis.js ----------

const hitboxes = new HitboxView(scene, world);
const spiders = new Spiders(scene, {
  world, player, say: text => toast(text), quake: amount => { shake = Math.max(shake, amount); },
  found(at) { sound.play('ring'); effects.land(at, 0.45); },
  arrive() { sound.play('crash'); },
});
const dev = new DevTools({
  player, deck, ults, finisher, hero, unlockHero, progress, missions, world, squad, room, crew, spawns, gainXp, spiders, look,
  show({ boxes, bare }) {
    hitboxes.update(boxes, player.position);
    document.body.classList.toggle('bare', bare);
  },
  // Direkt nach dem Zeichnen auslesen, später ist der Bildspeicher leer
  async photo() {
    draw();
    const image = await new Promise(done => { canvas.toBlob(done, 'image/png'); });
    if (!image) throw new Error('Das Bild ließ sich nicht speichern');
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(image), download: `kestrel-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.png` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    return 'Bild liegt in deinen Downloads';
  },
  calls: () => grafik.calls,
  looks: name => { if (name) chooseGraphics(name); return `${grafik.auto ? 'Automatisch, zurzeit ' : ''}${grafik.spec.name}`; },
  busy: () => (dead > 0 || finisher.active || hero.drives || lift.active || launch.active || dresser.active || sentry.busy || player.suitUp ? 'Warte kurz, bis der laufende Ablauf vorbei ist' : null),
  changed() {
    saveProgress();
    applyProgress();
    saveMods(player.mods);
    squad.setLevel(progress.level);
  },
  // Anzug sofort an, ohne Angabe der gewählte
  dress(index = player.suitIndex) {
    hero.leave(true);
    if (sentry.out) sentry.clear();
    if (index !== player.suitIndex) player.setSuit(index);
    player.finishSuitUp();
    updateStands();
    room.sendLook(lookOf(player));
  },
});
// Zugriff für die Browser-Konsole, z. B. game.player.energy = 100; nur mit Freigabe oder beim Testen auf dem eigenen Rechner
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const access = { dev, spiders, hero, renderer, grafik, ults, finisher, squad, skilltree, progress, applyProgress, gainXp, missions, board, sentry, terminal, dresser, rig, stands, cores, room, crew, map, lift, launch, player, deck, station, wardrobe, effects, sound, world, look, camera, keys, step, render: draw };
const pass = new Pass({
  send: message => room.send(message),
  changed() {
    if (pass.allowed) window.game = access;
    else if (!LOCAL) { delete window.game; dev.stop(); } // entzogen: auch laufende Schummel enden
    konsole.draw();
  },
});
const konsole = new Konsole($('konsole'), {
  pass,
  commands: dev.commands,
  quick: dev.quick,
  onClose: lockPointer,
});

function openKonsole() {
  document.exitPointerLock?.();
  keys.clear();
  firing = false;
  konsole.show();
}

// Wolken weiterrechnen, dann das Bild. Die ersten entstehen schon, während man noch in der Halle steht
function draw(dt = 1 / 60) {
  if (!world.underground || world.sky.ready < 2) world.sky.update(renderer, world.time);
  followSky();
  const { x, y, z } = camera.position;
  const land = landHeight(x, z);
  const feet = player.position;
  const outside = !world.underground;
  world.city.gras.update(world.time, camera.position, feet, outside);
  world.meadow.update(world.time, camera.position, feet, outside);
  grafik.render(world.time, {
    night: world.nights.depth ?? 0, indoor: world.underground, dt, keep: camera.position.distanceTo(feet),
    light: { sun: world.sun, wide: world.shade.wide, bulbs: world.hall.bulbs },
    // Halle: polierter Boden. Draußen: über Land die Pfützen, sonst der Fluss; auf den Hügeln von Malibu lohnt es sich nicht
    mirror: outside ? { level: land > 0 && land < 8 ? GROUND : 0, near: y < 320 } : { level: VAULT.floor + 0.055, near: y < VAULT.ceiling && y > VAULT.floor },
  });
}
grafik.hide = () => world.unmirrored;

// ---------- Vorwärmen: Programme übersetzen, Halle und Stadt einmal zeichnen, damit unterwegs nichts mehr nachlädt ----------

async function warmUp() {
  loading(0.5, 'Asphalt, Ziegel und Glas entstehen');
  await pause(true);
  await backen(renderer, pause);
  loading(0.6, 'Grafikkarte lernt New York');
  await pause(true);
  // Übersetzt wird für das HDR-Bild. Ohne dieses Ziel entstünden Programme für den Bildschirm, die später niemand braucht
  world.city.fassaden.update(1, new THREE.Vector3(-20, 8, 4), 4000); // Bauteile entstehen sonst erst beim ersten Anflug
  captureSky(); // gibt auch ihnen den Himmel, sonst übersetzt der erste Wolkenstand sie neu
  const ready = [];
  for (const [i, part] of [...scene.children].entries()) {
    renderer.setRenderTarget(grafik.hdr ? grafik.picture : null);
    ready.push(renderer.compileAsync(part, camera, scene));
    renderer.setRenderTarget(null);
    loading(0.6 + 0.05 * i / scene.children.length);
    await pause();
  }
  let done = 0;
  for (const part of ready) part.then(() => loading(0.65 + 0.15 * ++done / ready.length));
  await Promise.all(ready);
  grafik.resize(96, 54); // es geht nur darum, dass alles einmal auf der Grafikkarte war
  const inside = world.underground;
  const place = camera.position.clone();
  const culled = [];
  scene.traverse(o => { if (o.isMesh && o.frustumCulled) culled.push(o); });
  const looks = [[false, new THREE.Vector3(0, 400, 0)], [true, place]];
  for (const [i, [under, at]] of looks.entries()) {
    loading(0.82 + i * 0.1, under ? 'Halle wird beleuchtet' : 'Stadt wird aufgebaut');
    await pause(true);
    world.setUnderground(under);
    camera.position.copy(at);
    camera.updateMatrixWorld();
    if (!under) world.update(0, at);
    renderer.shadowMap.autoUpdate = false; // hochladen reicht einmal, die Schatten kommen im zweiten Bild mit
    for (const o of culled) o.frustumCulled = false;
    draw();
    for (const o of culled) o.frustumCulled = true;
    renderer.shadowMap.autoUpdate = !under;
    draw(); // auch die Bewegungsunschärfe beginnt erst mit dem zweiten Bild
  }
  camera.position.copy(place);
  world.setUnderground(inside);
  resize();
  loading(1, 'Bereit');
  await pause(true);
}
await warmUp();
loaded();

let mapWait = 0;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.05);
  if ((map.open || board.open || skilltree.open) && !room.online) return;
  // Aus der Konsole: schneller heißt mehrere normale Schritte, damit niemand durch Wände rutscht
  const tempo = room.online ? 1 : dev.tempo;
  const count = Math.ceil(tempo);
  for (let i = 0; i < count; i++) step(dt * tempo / count);
  dev.measure(raw, $('devStats'));
  if (started && document.hasFocus()) grafik.measure(raw);
  if (map.open) { // Mitspieler warten nicht: Karte zeigt sie live
    if ((mapWait += dt) > 0.2) { mapWait = 0; map.drawBig(); }
    return;
  }
  draw(raw);
});

if (LOCAL) window.game = Object.assign(access, { konsole, pass });
