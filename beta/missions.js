// missions.js – Einsätze in der Stadt: Angebote auswürfeln, laufenden Einsatz steuern
import { DAMAGE } from './combat.js';
import { buildDrone } from './dronemodels.js';
import * as THREE from 'three';
import { PulseLook } from './fx.js';
import { DISTRICTS, GROUND, PARK, inland, shoreAt } from './city.js';
import { TOWER } from './tower.js';
import { animal, boat, booth, cushion, flame, gondola, getaway, giantDrone, parcel, person, shackle } from './figures.js';

const { clamp, lerp } = THREE.MathUtils;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (from, to) => Math.atan2(from.x - to.x, from.z - to.z);
export const STORE = 'kestrel-beta-quests-v1';
const AVENUE = 52;
const LAKES = [[285, -56, 32, 20], [395, -52, 46, 26], [495, -30, 18, 15]];
const SMOKE = new THREE.Color(0x3a3638);
const STEAM = new THREE.Color(0xe8f2f6);
const inLake = (x, z) => LAKES.some(([a, b, c, d]) => ((x - a) / c) ** 2 + ((z - b) / d) ** 2 < 1);
const districtOf = p => DISTRICTS.reduce((a, b) => (Math.hypot(a[1] - p.x, a[2] - p.z) <= Math.hypot(b[1] - p.x, b[2] - p.z) ? a : b))[0];

// ---------- Plätze in der Stadt finden ----------

class Places {
  constructor(world) { this.world = world; }

  // Steht dort nichts im Weg? floorAt allein übersieht Türme, die nach oben schmaler werden
  clear(x, z, r = 0.7, y = GROUND) {
    for (let i = 0; i < 9; i++) {
      const d = i ? r : 0;
      for (const up of [0.6, 1.8, 4]) if (this.world.blocked(vec(x + Math.cos(i * 0.785) * d, y + up, z + Math.sin(i * 0.785) * d))) return false;
    }
    return true;
  }

  // Freie Straße: ebener Boden mit offenem Himmel, nicht auf einer Fahrspur
  open(x, z, r = 2.4) {
    if (inland(x, z) < 9 || Math.hypot(x - TOWER.x, z - TOWER.z) < 45) return false;
    if (x > -400 && Math.abs(z - Math.round(z / AVENUE) * AVENUE) < 6.8 + r * 0.5) return false;
    for (let i = 0; i < 9; i++) {
      const d = i ? r : 0;
      if (Math.abs(this.world.floorAt(x + Math.cos(i * 0.785) * d, z + Math.sin(i * 0.785) * d) - GROUND) > 0.3) return false;
    }
    return this.clear(x, z, r);
  }

  search(tries, make) {
    for (let i = 0; i < tries; i++) {
      const found = make();
      if (found) return found;
    }
    return null;
  }

  street({ near = null, min = 0, max = Infinity, r } = {}) {
    const test = far => () => {
      const x = near ? near.x + rand(-far, far) : rand(-700, 740);
      const z = near ? near.z + rand(-far, far) : rand(-170, 190);
      const inPark = x > PARK.x0 - 4 && x < PARK.x1 + 4 && z > PARK.z0 - 4 && z < PARK.z1 + 4;
      const d = near ? Math.hypot(x - near.x, z - near.z) : 0;
      return !inPark && d >= min && d <= far && this.open(x, z, r) && vec(x, this.world.floorAt(x, z), z); // Gehwege liegen höher als die Fahrbahn
    };
    return this.search(1500, test(Math.min(max, 2000))) ?? this.search(4000, test(2000)) ?? vec(-330, GROUND, 30);
  }

  // Flaches Dach zwischen zwei Höhen; margin = freier Rand um den Punkt
  roof({ low, high, near = null, min = 0, max = Infinity, margin = 1.8 }) {
    const { buildings } = this.world.city.plan;
    return this.search(3000, () => {
      const b = pick(buildings);
      if (b.y1 < low || b.y1 > high || b.x > 540 || inland(b.x, b.z) < 6 || b.w < 8 || b.d < 8) return null;
      const c = Math.cos(b.angle);
      const s = Math.sin(b.angle);
      const u = rand(-0.5, 0.5) * (b.w - margin * 2);
      const v = rand(-0.5, 0.5) * (b.d - margin * 2);
      const p = vec(b.x + u * c + v * s, b.y1, b.z - u * s + v * c);
      if (near && (flat(near, p) < min || flat(near, p) > max)) return null;
      for (let i = 0; i < 17; i++) { // Mitte, halber und voller Rand müssen frei sein
        const d = i === 16 ? 0 : i < 8 ? margin : margin / 2;
        if (Math.abs(this.world.floorAt(p.x + Math.cos(i * 0.785) * d, p.z + Math.sin(i * 0.785) * d) - b.y1) > 0.1) return null;
      }
      return { p, b };
    });
  }
}

// ---------- Die zehn Einsätze ----------
// plan(places) würfelt Ort und Geschichte aus, run(m, kit) baut auf und liefert { update(dt, t), action() }.
// m.target = Ziel für Karte und Lichtsäule, m.task = Text der kleinen Anzeige, m.progress = 0..1 oder null

const CATS = [['Minka', 0xd98b3f], ['Felix', 0x2f2f36], ['Momo', 0xb9b3a8], ['Luna', 0xf0e8da]];
const DOGS = [['Balu', 0x9a6a3c], ['Rocky', 0x4a3a30], ['Bella', 0xd9b382], ['Oskar', 0xe9e2d4]];

function delivery(kind, color, drop) {
  return (m, kit) => {
    const { plan } = m;
    const stand = booth(kind, color);
    stand.group.position.copy(plan.from);
    stand.group.rotation.y = plan.turn;
    const guest = person();
    guest.group.position.copy(plan.to);
    m.root.add(stand.group, guest.group);
    const goods = parcel(kind);
    m.target.copy(plan.from);
    m.task = kind === 'pizza' ? 'Pizza am Stand abholen' : 'Medikamente am Stand abholen';
    let state = 'fetch';
    return {
      update(dt, t) {
        stand.update(t);
        guest.group.rotation.y = facing(plan.to, kit.player.position);
        if (state === 'done') guest.cheer(t);
        else guest.wave(t);
      },
      action() {
        if (state === 'fetch' && kit.near(plan.from, 5)) {
          return { label: kind === 'pizza' ? 'Pizza einladen' : 'Medikamente einladen', use() {
            state = 'bring';
            stand.goods.visible = false;
            m.root.add(goods);
            kit.hold(goods, kind === 'pizza' ? [0, 0.28, 0.5] : [0, 0.25, 0.42], kind === 'pizza' ? [Math.PI / 2, 0, 0] : [0, 0, 0]);
            m.target.copy(plan.to);
            m.task = drop;
            m.timer = m.limit = plan.limit;
            kit.sound.play('ring');
          } };
        }
        if (state === 'bring' && kit.near(plan.to, 5)) {
          return { label: 'Übergeben', use() {
            state = 'done';
            kit.drop(plan.to.clone().add(vec(Math.sin(guest.group.rotation.y + 0.8) * -0.9, 0, Math.cos(guest.group.rotation.y + 0.8) * -0.9)));
            kit.win();
          } };
        }
        return null;
      },
    };
  };
}

export const TYPES = {
  cat: {
    name: 'Katze retten', color: '#ffb454', level: 1,
    icon: 'M4 3l5 4h6l5-4v11c0 4-4 7-8 7s-8-3-8-7zM8 11h2.500v3H8zM13.500 11H16v3h-2.500z',
    steps: ['Zum Baum fliegen', 'Katze behutsam nehmen', 'Am Boden abgeben'],
    plan(places) {
      const { trees } = places.world.city;
      const found = places.search(800, () => {
        const tree = pick(trees);
        if (inland(tree.x, tree.z) < 6 || Math.hypot(tree.x - TOWER.x, tree.z - TOWER.z) < 45) return null;
        const angle = rand(0, 6.28);
        const to = vec(tree.x + Math.cos(angle) * 5, GROUND, tree.z + Math.sin(angle) * 5);
        const clear = inland(to.x, to.z) > 5 && !inLake(to.x, to.z) && Math.abs(places.world.floorAt(to.x, to.z) - GROUND) < 0.3 && places.clear(to.x, to.z);
        return clear && { at: vec(tree.x, tree.top - 0.12, tree.z), to };
      });
      const [name, color] = pick(CATS);
      return { ...found, from: found.at, name, color, title: `${name} sitzt fest`, done: `${name} ist gerettet`,
        text: `${name} ist auf einen Baum geklettert und traut sich nicht mehr herunter. Unten wartet jemand voller Sorge.` };
    },
    run(m, kit) {
      const { plan } = m;
      const cat = animal({ color: plan.color });
      cat.group.position.copy(plan.at);
      const owner = person();
      owner.group.position.copy(plan.to);
      owner.group.rotation.y = facing(plan.to, plan.at);
      m.root.add(cat.group, owner.group);
      m.target.copy(plan.at);
      m.task = `${plan.name} aus der Baumkrone holen`;
      let state = 'tree';
      let meow = 2;
      return {
        update(dt, t) {
          cat.idle(t);
          if (state === 'done') owner.cheer(t);
          else owner.wave(t);
          if (state === 'tree' && kit.player.position.distanceTo(plan.at) < 60 && (meow -= dt) < 0) { kit.sound.play('meow'); meow = rand(3, 6); }
        },
        action() {
          if (state === 'tree' && kit.near(plan.at, 4.5, 4)) return { label: `${plan.name} nehmen`, use() {
            state = 'carry';
            kit.hold(cat.group, [0.24, 0.52, -0.03], [0, 0, 0]);
            m.target.copy(plan.to);
            m.task = `${plan.name} unten abgeben`;
            kit.sound.play('meow');
          } };
          if (state === 'carry' && kit.near(plan.to, 4.5)) return { label: `${plan.name} übergeben`, use() {
            state = 'done';
            kit.drop(plan.to.clone().add(vec(0.8, 0, 0)));
            kit.win();
          } };
          return null;
        },
      };
    },
  },

  crooks: {
    name: 'Verbrecher besiegen', color: '#ff6a5c', level: 2, armed: true,
    icon: 'M1 8c5-3 17-3 22 0 0 6-3 9-7 9-2 0-3-3-4-3s-2 3-4 3c-4 0-7-3-7-9zM5 10l5 1.500c-1 2.500-4.500 1.500-5-1.500zM19 10l-5 1.500c1 2.500 4.500 1.500 5-1.500z',
    steps: ['Zum Tatort fliegen', 'Drei Wellen mit Pulsen betäuben', 'Zum Schluss kommt der Anführer'],
    plan(places) {
      const from = places.street({ r: 3 });
      const [title, text] = pick([
        ['Überfall auf den Juwelier', 'Maskierte haben einen Juwelier ausgeraubt und stehen noch mit der Beute auf der Straße.'],
        ['Bankraub', 'Eine Bande kommt gerade mit vollen Taschen aus der Bank.'],
        ['Handtaschendiebe', 'Eine Gruppe Diebe macht die Straße unsicher.'],
      ]);
      return { from, count: pick([3, 3, 4]), title, text, done: 'Die Bande ist festgesetzt' };
    },
    run(m, kit) {
      const { plan } = m;
      m.target.copy(plan.from);
      const loot = parcel('loot'); // Beute liegt in der Mitte
      loot.position.copy(plan.from);
      m.root.add(loot);
      const gang = [];
      const sizes = [plan.count, plan.count + 1, plan.count + 1];
      const total = sizes.reduce((sum, n) => sum + n, 0);
      let wave = 0;
      const recruit = (at, chief) => {
        const body = person({ crook: true });
        if (chief) body.group.scale.setScalar(1.35);
        body.group.position.copy(at);
        m.root.add(body.group);
        const crook = kit.foe({ hp: chief ? 45 : 8, radius: chief ? 1.5 : 1.15, range: 90, lift: chief ? 1.4 : 1.05, at: body.group.position, beaten() {
          body.sit();
          crook.cuff = shackle();
          body.group.add(crook.cuff);
          kit.sound.play('clamp');
        } });
        Object.assign(crook, { actor: body.group, size: chief ? [0.5, 1.2] : [0.35, 0.9], person: true }); // für Finisher
        gang.push(Object.assign(crook, { body, chief, goal: chief ? plan.from.clone() : spot(6), rest: rand(0, 1), shot: rand(1.5, 3.5) }));
      };
      // Freier Platz um die Beute; Verstärkung startet weiter weg und rennt heran
      const spot = (far, near = 0) => {
        for (let i = 0; i < 40; i++) {
          const angle = rand(0, 6.28);
          const r = rand(near, far);
          const [x, z] = [plan.from.x + Math.cos(angle) * r, plan.from.z + Math.sin(angle) * r];
          if ([1, 0.7, 0.4].every(k => kit.places.open(lerp(plan.from.x, x, k), lerp(plan.from.z, z, k), 1))) return vec(x, GROUND, z);
        }
        return plan.from.clone();
      };
      for (let i = 0; i < sizes[0]; i++) {
        const angle = i / sizes[0] * 6.28;
        recruit(plan.from.clone().add(vec(Math.cos(angle) * 1.6, 0, Math.sin(angle) * 1.6)));
      }
      const count = () => {
        const left = gang.filter(c => c.hp > 0).length;
        m.task = `Welle ${wave + 1} von ${sizes.length}: noch ${left} Verbrecher`;
        m.progress = (gang.length - left) / total;
        return left;
      };
      count();
      return {
        update(dt, t) {
          const { position } = kit.player;
          const seen = position.distanceTo(plan.from) < 60;
          for (const c of gang) {
            const p = c.body.group.position;
            if (c.hp <= 0) { c.cuff.rotation.y = t * 3; continue; }
            const far = flat(p, c.goal);
            if (far > 0.25) {
              const step = Math.min(far, (seen ? 5 : 1.6) * dt);
              p.x += (c.goal.x - p.x) / far * step;
              p.z += (c.goal.z - p.z) / far * step;
              c.body.run(seen ? t : t * 0.5);
              c.body.group.rotation.y = facing(p, c.goal);
            } else {
              c.body.stand(t);
              if ((c.rest -= dt) < 0) {
                c.rest = seen ? rand(0.3, 1.4) : rand(1, 4);
                for (let i = 0; i < 12; i++) {
                  const x = plan.from.x + rand(-7, 7);
                  const z = plan.from.z + rand(-7, 7);
                  if (kit.places.open(x, z, 1)) { c.goal.set(x, GROUND, z); break; }
                }
              }
            }
            if (seen && (c.shot -= dt) < 0) {
              c.shot = c.chief ? 1.6 : rand(2, 4);
              c.body.group.rotation.y = facing(p, position);
              c.body.aim();
              for (const side of c.chief ? [-0.08, 0, 0.08] : [0]) kit.bolt(vec(p.x, p.y + (c.chief ? 1.8 : 1.35), p.z), { side, silent: side > 0, owner: c });
            }
          }
          if (count() > 0) return;
          if (++wave === sizes.length) { kit.win(); return; }
          const last = wave === sizes.length - 1;
          for (let i = 0; i < sizes[wave]; i++) recruit(spot(24, 13), last && i === 0);
          kit.say(last ? 'Der Anführer kommt' : 'Verstärkung rückt an');
          count();
        },
        action: () => null,
      };
    },
  },

  meds: {
    name: 'Medikamente liefern', color: '#5fe39a', level: 2,
    icon: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    steps: ['Paket an der Apotheke abholen', 'Vor Ablauf der Zeit zum Patienten fliegen', 'Übergeben'],
    plan(places) {
      const from = places.street({ r: 2.8 });
      const to = places.street({ near: from, min: 220, max: 520 });
      return { from, to, turn: rand(0, 6.28), limit: Math.round(24 + flat(from, to) / 17), title: 'Eilige Medizin', done: 'Die Medizin ist rechtzeitig da',
        late: 'Zu spät, ein Rettungswagen hat übernommen', text: `Ein Patient in ${districtOf(to)} braucht dringend seine Medikamente. Auf der Straße ist alles dicht.` };
    },
    run: delivery('meds', 0x35c777, 'Zum Patienten bringen'),
  },

  pizza: {
    name: 'Pizza austragen', color: '#ffd84a', level: 1,
    icon: 'M2 6c6-4 14-4 20 0L12 23zM9 8h3v3H9zM12 13h2.500v2.500H12z',
    steps: ['Pizza am Stand abholen', 'Heiß ausliefern', 'Auf dem Dach übergeben'],
    plan(places) {
      const from = places.street({ r: 2.8 });
      const roof = places.roof({ low: 18, high: 75, near: from, min: 160, max: 460 });
      const to = roof?.p ?? places.street({ near: from, min: 160, max: 460 });
      return { from, to, turn: rand(0, 6.28), limit: Math.round(32 + flat(from, to) / 13), title: pick(['Dreimal Margherita', 'Familienpizza Salami', 'Pizza für die Dachparty']),
        done: 'Noch heiß, das gibt Trinkgeld', late: 'Die Pizza ist kalt geworden', text: `Hunger auf einer Dachterrasse in ${districtOf(to)}. Der Fahrstuhl ist kaputt, du bist die letzte Hoffnung.` };
    },
    run: delivery('pizza', 0xd8402f, 'Heiß auf die Dachterrasse liefern'),
  },

  car: {
    name: 'Fluchtwagen stoppen', color: '#ff7fb0', level: 3, armed: true,
    icon: 'M3 11l3-6h12l3 6v8h-4v-2H7v2H3zM7.500 7L6 11h12l-1.500-4zM5.500 13h3v2h-3zM15.500 13h3v2h-3z',
    steps: ['Den roten Wagen einholen', 'Mit Pulsen lahmlegen', 'Beeilung, sonst entkommt er'],
    plan(places) {
      // Freie Strecke mitten auf einer Avenue
      const lane = pick([-2, 0, 1, 2]) * AVENUE;
      const runs = [];
      let start = null;
      for (let x = -380; x <= 700; x += 5) {
        const clear = inland(x, lane) > 14 && [-1.5, 1.5].every(d => Math.abs(places.world.floorAt(x, lane + d) - GROUND) < 0.3);
        if (clear) start ??= x;
        if (start !== null && (!clear || x === 700)) { runs.push([start + 6, x - 11]); start = null; }
      }
      const [x0, x1] = runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
      return { from: vec(rand(x0, x1), GROUND, lane), x0, x1, title: 'Flucht über die Avenue', done: 'Der Fluchtwagen steht',
        late: 'Der Fluchtwagen ist entkommen', text: 'Ein roter Wagen mit Geldsäcken auf dem Dach rast über die Avenue. Die Polizei kommt nicht hinterher.' };
    },
    run(m, kit) {
      const { plan } = m;
      const car = getaway();
      const p = car.group.position.copy(plan.from);
      m.root.add(car.group);
      let way = Math.random() < 0.5 ? 1 : -1;
      let speed = 14;
      let turn = -way * Math.PI / 2;
      let chased = false;
      const driver = person({ crook: true });
      const HP = 40;
      const foe = kit.foe({ hp: HP, radius: 2.7, range: 130, lift: 0.8, at: p, beaten() {
        driver.group.position.set(p.x, p.y, p.z + 1.9);
        m.root.add(driver.group);
      } });
      Object.assign(foe, { actor: car.group, size: [1.9, 0.75] });
      foe.plow = true; // schiebt liegengebliebene Autos beiseite, siehe traffic.js
      return {
        update(dt, t) {
          const near = kit.player.position.distanceTo(p) < 150;
          if (near && !chased) { chased = true; m.timer = m.limit = 100; }
          speed = lerp(speed, foe.hp <= 0 ? 0 : near ? 25 : 14, 1 - Math.exp(-(foe.hp <= 0 ? 3 : 1) * dt));
          if (foe.hp > 0 && (p.x > plan.x1 ? way > 0 : p.x < plan.x0 && way < 0)) way *= -1;
          p.x += way * speed * dt;
          p.z = plan.from.z + Math.sin(t * 1.7) * 0.6 * clamp(speed / 10, 0, 1);
          turn += Math.atan2(Math.sin(-way * Math.PI / 2 - turn), Math.cos(-way * Math.PI / 2 - turn)) * (1 - Math.exp(-7 * dt));
          car.group.rotation.y = turn;
          car.roll(speed * dt / 0.36);
          m.target.copy(p);
          m.progress = 1 - foe.hp / HP;
          m.task = near ? 'Mit Pulsen lahmlegen' : 'Den roten Wagen einholen';
          if (foe.hp < HP) kit.smoke(vec(p.x, p.y + 1, p.z), dt * (HP - foe.hp) * 1.8);
          driver.sit();
          if (foe.hp <= 0) kit.win();
        },
        action: () => null,
      };
    },
  },

  fire: {
    name: 'Dachbrand löschen', color: '#ff8a3c', level: 2, armed: true,
    icon: 'M12 1c1 5 7 7 7 14a7 7 0 01-14 0c0-4 3-5 3-9 2 1 3 2 4 4 1-3 1-6 0-9zM12 14c-2 2-3 3-3 5a3 3 0 006 0c0-2-2-3-3-5z',
    steps: ['Zum brennenden Hochhaus fliegen', 'Flammen mit Löschpulsen treffen', 'Alle Brandherde löschen'],
    plan(places) {
      const { p, b } = places.roof({ low: 40, high: 125, margin: 3 }) ?? places.roof({ low: 20, high: 130 });
      return { from: p, b, title: `Feuer über ${districtOf(p)}`, done: 'Das Feuer ist gelöscht',
        text: 'Auf dem Dach eines Hochhauses brennt es, und die Leitern der Feuerwehr reichen nicht so hoch. Deine Pulse sind auf Löschschaum umgestellt.' };
    },
    run(m, kit) {
      const { from } = m.plan;
      m.target.copy(from);
      const HP = 5;
      const fires = [[0, 0], [1, 0], [-1, 0.2], [0.1, 1], [-0.1, -1]].map(([x, z]) => {
        const at = vec(from.x + x * 2.5, from.y, from.z + z * 2.5);
        const body = flame();
        body.group.position.copy(at);
        m.root.add(body.group);
        return Object.assign(kit.foe({ hp: HP, radius: 1.5, range: 90, lift: 1.1, at, foam: true, beaten() {} }), { body, at, size: 1 });
      });
      return {
        update(dt, t) {
          let left = 0;
          for (const f of fires) {
            f.size = lerp(f.size, f.hp > 0 ? 0.45 + f.hp / HP * 0.75 : 0, 1 - Math.exp(-7 * dt));
            f.body.update(t, f.size < 0.03 ? 0 : f.size);
            if (f.hp > 0) { left++; kit.smoke(vec(f.at.x, f.at.y + 2.4, f.at.z), dt * 7); }
          }
          m.task = `Noch ${left} von ${fires.length} Brandherden`;
          m.progress = 1 - left / fires.length;
          if (!left) kit.win();
        },
        action: () => null,
      };
    },
  },

  fall: {
    name: 'Absturz verhindern', color: '#7cc8ff', level: 3,
    icon: 'M12 1a2.500 2.500 0 110 5 2.500 2.500 0 010-5zM3 4l6 5h6l6-5 1 2-6 6v4l3 7h-3l-4-6-4 6H5l3-7v-4L2 6z',
    steps: ['Schnell zum Hochhaus', 'Im Fallen auffangen: einfach hinfliegen', 'Sicher am Boden absetzen'],
    plan(places) {
      const { buildings } = places.world.city.plan;
      const find = r => () => {
        const b = pick(buildings);
        if (b.y0 !== GROUND || b.y1 < 48 || b.y1 > 100 || inland(b.x, b.z) < 6) return null;
        const side = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        const out = 3.8; // vor Markisen und Feuertreppen
        const u = side[0] * (b.w / 2 + out);
        const v = side[1] * (b.d / 2 + out);
        const c = Math.cos(b.angle);
        const s = Math.sin(b.angle);
        const ground = vec(b.x + u * c + v * s, GROUND, b.z - u * s + v * c);
        return places.open(ground.x, ground.z, r) && { from: ground.clone().setY(b.y1 - 0.6), ground };
      };
      const found = places.search(6000, find(2.4)) ?? places.search(20000, find(1));
      return { ...found, to: places.street({ near: found.ground, min: 14, max: 70 }), title: 'Bühne gerissen', done: 'Sicher gelandet',
        text: `In ${districtOf(found.ground)} ist die Arbeitsbühne eines Fensterputzers gerissen. Er kann sich nicht mehr lange halten.` };
    },
    run(m, kit) {
      const { from, ground, to } = m.plan;
      const man = person({ shirt: 0xe2762c, helmet: 0xf2c230 });
      man.group.position.copy(from);
      const stage = gondola();
      stage.position.copy(from).y += 1.6;
      const air = cushion();
      air.position.copy(ground);
      m.root.add(man.group, stage, air);
      m.target.copy(from);
      m.task = 'Schnell zum Fensterputzer';
      let state = 'hang';
      let speed = 0;
      return {
        update(dt, t) {
          const p = man.group.position;
          if (state === 'done') { man.cheer(t); return; }
          man.flail(state === 'carry' ? t * 0.3 : t);
          if (state === 'hang') {
            man.group.rotation.z = Math.sin(t * 2.2) * 0.12;
            if (kit.player.suited && kit.player.position.distanceTo(from) < 48) {
              state = 'fall';
              m.task = 'Fang ihn auf!';
              kit.say('Er fällt!');
              kit.sound.play('warn');
            }
          } else if (state === 'fall') {
            speed = Math.min(13, speed + 6 * dt);
            p.y -= speed * dt;
            man.group.rotation.x += dt * 0.7;
            m.target.copy(p);
            const me = kit.player.position;
            if (Math.hypot(me.x - p.x, me.y - p.y, me.z - p.z) < 3.8) {
              state = 'carry';
              kit.hold(man.group, [0.75, 0.32, -0.5], [0, 0, Math.PI / 2]);
              m.target.copy(to);
              m.task = 'Sicher am Boden absetzen';
              kit.sound.play('clamp');
              kit.say('Gefangen!');
            } else if (p.y < ground.y + 1.2) {
              p.set(ground.x, ground.y + 1.8, ground.z);
              man.group.rotation.set(0, 0, 0);
              man.sit();
              kit.lose('Das Luftkissen der Feuerwehr hat ihn gerettet');
            }
          }
        },
        action() {
          if (state !== 'carry' || !kit.near(to, 5)) return null;
          return { label: 'Absetzen', use() {
            state = 'done';
            kit.drop(to);
            kit.win();
          } };
        },
      };
    },
  },

  boat: {
    name: 'Boot in Seenot', color: '#6fb6ff', level: 2,
    icon: 'M11 2h2v3l6 8h-6v1h9l-3 6H5l-3-6h9v-1H5l6-8z',
    steps: ['Zum Boot auf dem Hudson fliegen', 'Seil festmachen', 'Boot in den Hafen schleppen'],
    plan(places) {
      return places.search(300, () => {
        const x = rand(-80, 480);
        const from = vec(x, 0, shoreAt(x).west - rand(75, 130));
        const hx = clamp(x + pick([-1, 1]) * rand(70, 140), -120, 520);
        const to = vec(hx, 0, shoreAt(hx).west - 15);
        return places.world.isWater(from.x, from.z) && places.world.isWater(to.x, to.z) && { from, to, title: 'Motorschaden auf dem Hudson',
          done: 'Das Boot liegt sicher im Hafen', text: 'Ein kleines Boot treibt mit rauchendem Motor auf dem Fluss. Häng es an und zieh es ans Ufer.' };
      });
    },
    run(m, kit) {
      const { from, to } = m.plan;
      const ship = boat();
      const p = ship.group.position.copy(from);
      const buoys = [-1, 1].map(s => {
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 14), new THREE.MeshBasicMaterial({ color: 0x6fb6ff }));
        mesh.position.set(to.x + s * 9, 0.9, to.z - 3);
        return mesh;
      });
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xf0e2b8 }));
      rope.visible = false;
      m.root.add(ship.group, rope, ...buoys);
      m.target.copy(from);
      m.task = 'Zum treibenden Boot fliegen';
      const LENGTH = 20;
      let state = 'drift';
      const hook = vec(0, 0, 0);
      return {
        update(dt, t) {
          p.y = Math.sin(t * 1.3) * 0.12;
          ship.group.rotation.z = Math.sin(t * 1.1) * 0.05;
          if (state === 'done') { ship.captain.cheer(t); rope.visible = false; return; }
          ship.captain.wave(t);
          kit.smoke(vec(p.x, 1.9, p.z), dt * 8);
          if (state !== 'tow') { m.target.set(p.x, 1, p.z); return; }
          const me = kit.player.position;
          const d = flat(me, p);
          if (d > 7) {
            const step = Math.min(17, (d - 7) * 1.6) * dt;
            const x = p.x + (me.x - p.x) / d * step;
            const z = p.z + (me.z - p.z) / d * step;
            if (kit.world.isWater(x, z)) { p.x = x; p.z = z; }
            const wanted = facing(p, me);
            ship.group.rotation.y += Math.atan2(Math.sin(wanted - ship.group.rotation.y), Math.cos(wanted - ship.group.rotation.y)) * (1 - Math.exp(-2.5 * dt));
          }
          // Straffes Seil hält auch die Figur fest
          const whole = Math.hypot(d, me.y - p.y);
          if (whole > LENGTH && !kit.player.carried) {
            const k = LENGTH / whole;
            me.set(p.x + (me.x - p.x) * k, Math.max(1.6, p.y + (me.y - p.y) * k), p.z + (me.z - p.z) * k);
          }
          hook.set(0, 0.8, -3).applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.group.rotation.y).add(p);
          const hand = vec(me.x, me.y + 1, me.z);
          rope.visible = true;
          rope.position.copy(hook);
          rope.scale.y = hook.distanceTo(hand);
          rope.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, hand.sub(hook).normalize());
          if (flat(p, to) < 13) { state = 'done'; kit.win(); }
        },
        action() {
          if (state !== 'drift' || !kit.near(p, 9, 12)) return null;
          return { label: 'Seil festmachen', use() {
            state = 'tow';
            m.target.copy(to).y = 1;
            m.task = 'Boot in den Hafen schleppen';
            kit.sound.play('clamp');
          } };
        },
      };
    },
  },

  dog: {
    name: 'Hund zurückbringen', color: '#d9a878', level: 1,
    icon: 'M12 11c4 0 7 4 7 7 0 3-3 4-7 3-4 1-7 0-7-3 0-3 3-7 7-7zM4.500 7a2 2.600 0 10.010 0zM9 2a2 2.600 0 10.010 0zM15 2a2 2.600 0 10.010 0zM19.500 7a2 2.600 0 10.010 0z',
    steps: ['Im Central Park suchen', 'Einholen und hochnehmen', 'Zurückbringen'],
    plan(places) {
      const spot = () => places.search(500, () => {
        const x = rand(PARK.x0 + 12, PARK.x1 - 12);
        const z = rand(PARK.z0 + 10, PARK.z1 - 10);
        return !inLake(x, z) && places.clear(x, z) && vec(x, GROUND, z);
      });
      const from = spot();
      const [name, color] = pick(DOGS);
      return { from, to: places.search(300, () => { const s = spot(); return flat(s, from) > 90 && s; }) ?? spot(), name, color, title: `${name} ist ausgebüxt`, done: `${name} ist wieder da`,
        text: `${name} hat sich im Central Park von der Leine gerissen und jagt jetzt Eichhörnchen.` };
    },
    run(m, kit) {
      const { plan } = m;
      const dog = animal({ dog: true, color: plan.color });
      const p = dog.group.position.copy(plan.from);
      const owner = person();
      owner.group.position.copy(plan.to);
      m.root.add(dog.group, owner.group);
      m.task = `${plan.name} im Park einfangen`;
      let state = 'free';
      const goal = p.clone();
      let bark = 2;
      const stray = x => { // neues Ziel im Park, ohne nasse Pfoten
        for (let i = 0; i < 30; i++) {
          const a = x + rand(-1, 1) * (0.4 + i * 0.1);
          goal.set(p.x - Math.sin(a) * 14, GROUND, p.z - Math.cos(a) * 14);
          if (goal.x > PARK.x0 + 6 && goal.x < PARK.x1 - 6 && goal.z > PARK.z0 + 6 && goal.z < PARK.z1 - 6 && !inLake(goal.x, goal.z)) return;
        }
      };
      return {
        update(dt, t) {
          const me = kit.player.position;
          if (state === 'done') { owner.cheer(t); dog.idle(t); return; }
          owner.wave(t);
          owner.group.rotation.y = facing(plan.to, me);
          if (state === 'carry') { dog.idle(t); return; }
          const away = flat(me, p);
          const scared = away < 13 && me.y < GROUND + 14;
          if (flat(p, goal) < 1 || (scared && Math.random() < dt * 2)) stray(scared ? facing(me, p) : rand(0, 6.28));
          const d = flat(p, goal) || 1;
          const step = Math.min(d, (scared ? 7 : 4) * dt);
          const x = p.x + (goal.x - p.x) / d * step;
          const z = p.z + (goal.z - p.z) / d * step;
          if (inLake(x, z)) goal.copy(p);
          else { p.x = x; p.z = z; }
          dog.group.rotation.y = facing(p, goal);
          dog.run(t);
          m.target.copy(p);
          if (away < 70 && (bark -= dt) < 0) { kit.sound.play('bark'); bark = rand(2, 5); }
        },
        action() {
          if (state === 'free' && kit.near(p, 4.5, 4.5)) return { label: `${plan.name} hochnehmen`, use() {
            state = 'carry';
            kit.hold(dog.group, [0, 0.02, -0.5], [0, Math.PI / 2, 0]);
            m.target.copy(plan.to);
            m.task = `${plan.name} zurückbringen`;
            kit.sound.play('bark');
          } };
          if (state === 'carry' && kit.near(plan.to, 4.5)) return { label: `${plan.name} übergeben`, use() {
            state = 'done';
            kit.drop(plan.to.clone().add(vec(1, 0, 0)));
            kit.win();
          } };
          return null;
        },
      };
    },
  },

  boss: {
    name: 'Riesendrohne ausschalten', color: '#c69bff', level: 3, armed: true,
    icon: 'M12 8l5 4-5 5-5-5zM2 4h7v2H2zM15 4h7v2h-7zM2 19h7v2H2zM15 19h7v2h-7zM5 6h1.500l3 4-1 1zM19 6h-1.500l-3 4 1 1zM5 19h1.500l3-4-1-1zM19 19h-1.500l-3-4 1-1z',
    steps: ['Zur Spindel fliegen', 'Treffen, bis sie den Schild hochfährt', 'Begleiter zerstören, dann bricht der Schild'],
    plan(places) {
      const R = 52;
      let y = TOWER.deck ?? 0;
      for (let i = 0; i < 60; i++) for (const r of [R - 9, R, R + 9]) y = Math.max(y, places.world.floorAt(TOWER.x + Math.cos(i * 0.105) * r, TOWER.z + Math.sin(i * 0.105) * r) + 14);
      y = Math.min(y, places.world.ceiling - 25);
      return { from: vec(TOWER.x + R, y, TOWER.z), y, R, title: 'Riesendrohne am Turm', done: 'Die Riesendrohne ist zerstört',
        text: 'Eine riesige Drohne ist außer Kontrolle geraten und kreist schießend um die Spindel.' };
    },
    run(m, kit) {
      const { y, R } = m.plan;
      const drone = giantDrone();
      const p = drone.group.position.copy(m.plan.from);
      m.root.add(drone.group);
      const HP = 210;
      const phases = [[HP * 2 / 3, 2], [HP / 3, 3]]; // bei so viel Leben kommt der Schild mit so vielen Begleitern
      const guards = [];
      const bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 3), new THREE.MeshBasicMaterial({ color: 0x9a7dff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
      bubble.visible = false;
      drone.group.add(bubble);
      const escort = i => {
        const at = p.clone();
        const body = new THREE.Group();
        body.add(...buildDrone('hunter').parts);
        m.root.add(body);
        guards.push(Object.assign(kit.foe({ hp: 8, radius: 3.5, range: 230, lift: 0, at, beaten() {
          body.visible = false;
          kit.effects.nova(at, 9, 0xffab3d);
          kit.sound.play('hit');
        } }), { body, actor: body, size: [2.4, 1.2], turn: i * 2.1, reload: rand(1, 3) }));
      };
      let angle = 0;
      let hurt = 0;
      let reload = 2;
      let last = HP;
      const foe = kit.foe({ hp: HP, radius: 5.2, range: 230, lift: 0, at: p, beaten() {
        drone.group.visible = false;
        kit.effects.nova(p, 26, 0xff8a4a);
        kit.sound.play('crash');
        kit.shake(1);
      } });
      Object.assign(foe, { actor: drone.group, size: [4.2, 2.2] });
      foe.max = HP; // für den Lebensbalken am oberen Rand
      foe.floor = phases[0][0]; // kein Treffer überspringt den Schild
      return {
        update(dt, t) {
          if (foe.hp <= 0) return;
          if (phases.length && foe.hp <= phases[0][0]) {
            const [, crew] = phases.shift();
            foe.shield = true;
            foe.floor = phases[0]?.[0] ?? 0;
            for (let i = 0; i < crew; i++) escort(i);
            kit.sound.play('warn');
            kit.say('Schild aktiv: Begleiter zerstören');
          }
          const alive = guards.filter(g => g.hp > 0);
          if (foe.shield && !alive.length) {
            foe.shield = false;
            kit.effects.nova(p, 14, 0x9a7dff);
            kit.say('Schild gebrochen');
          }
          bubble.visible = !!foe.shield;
          bubble.scale.setScalar(1 + Math.sin(t * 5) * 0.03);
          angle += dt * 0.32;
          p.set(TOWER.x + Math.cos(angle) * R, y + Math.sin(t * 0.8) * 3, TOWER.z + Math.sin(angle) * R);
          if (foe.hp < last) hurt = 1;
          last = foe.hp;
          hurt = Math.max(0, hurt - dt * 3);
          drone.update(t, hurt);
          drone.group.rotation.y = facing(p, kit.player.position);
          drone.group.rotation.z = Math.sin(t * 25) * 0.06 * hurt;
          if (foe.hp < HP / 2) kit.smoke(p, dt * 16);
          m.target.copy(p);
          const near = p.distanceTo(kit.player.position) < 170;
          for (const g of alive) {
            const a = t * 0.9 + g.turn;
            g.at.set(p.x + Math.cos(a) * 15, p.y + Math.sin(t * 1.3 + g.turn) * 5, p.z + Math.sin(a) * 15);
            g.body.position.copy(g.at);
            g.body.lookAt(kit.player.position);
            if (near && (g.reload -= dt) < 0) { g.reload = 2.5; kit.bolt(g.at, { owner: g, speed: 80, lead: 0.9, reach: 1.5 }); }
          }
          m.task = !near ? 'Zur Spindel fliegen' : foe.shield ? `Schild: noch ${alive.length} Begleiter` : 'Mit Pulsen zerstören';
          m.progress = 1 - foe.hp / HP;
          if (near && (reload -= dt) < 0) {
            reload = foe.hp < HP / 2 ? 1.1 : 1.8;
            for (const s of foe.hp < HP / 3 ? [-2, -1, 0, 1, 2] : [-1, 0, 1]) kit.bolt(p.clone().add(vec(0, -0.5, 0)), { speed: 70, side: s * 0.08, lead: 0.9, reach: 1.5, silent: s !== 0, owner: foe });
          }
        },
        late() { if (foe.hp <= 0) kit.win(); },
        action: () => null,
      };
    },
  },
};

// ---------- Verwaltung ----------

const HOSTILE = 0xff4a2e;
const AHEAD = new THREE.Vector3(0, 0, 1);
export const SHIELD_RADIUS = 20; // Nano-Schild
const COUNTER_REACH = 2.4;
const RETURN_SPEED = 130;
const RETURN = 40; // Sekunden, bis eine Art Einsatz wieder angeboten wird

export class Missions {
  constructor(scene, { world, player, effects, sound, say, shake, onWin, safe, onHit, domes, counter }) {
    Object.assign(this, { scene, world, player, effects, sound, say, shake, onWin, safe, onHit, domes, counter });
    this.places = new Places(world);
    this.active = null;
    this.leaving = [];   // erledigte Einsätze winken noch kurz
    this.foes = [];
    world.foes = this.foes;
    this.held = null;
    this.time = 0;
    this.root = new THREE.Group();
    scene.add(this.root);

    // Lichtsäule über dem Ziel
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 170, 20, 1, true).translate(0, 85, 0),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.disc = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    this.beam.visible = this.disc.visible = false;
    this.root.add(this.beam, this.disc);

    // Gegnerische Schüsse glühen rot, von der Konterrolle zurückgeworfene blau
    this.hot = new PulseLook(HOSTILE).shape(2.6, 0.34, 0.3);
    this.returned = new PulseLook(0x7fe9ff).shape(4.5, 0.4);
    this.bolts = Array.from({ length: 60 }, () => {
      const mesh = this.hot.dress(new THREE.Group(), 0.75);
      mesh.visible = false;
      this.root.add(mesh);
      return { mesh, velocity: vec(0, 0, 0), life: 0 };
    });

    this.done = 0;
    try { this.done = Math.max(0, Number(localStorage.getItem(STORE)) || 0); } catch { /* zählt dann nur bis zum Neuladen */ }
    this.waits = {};
    this.offers = [];
    for (const type of Object.keys(TYPES)) this.offer(type);
  }

  offer(type) {
    const plan = TYPES[type].plan(this.places);
    this.offers.push({ ...TYPES[type], type, plan, place: type === 'boat' ? 'Hudson River' : type === 'dog' ? 'Central Park' : type === 'boss' ? 'Die Spindel' : districtOf(plan.from) });
    const order = Object.keys(TYPES);
    this.offers.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  }

  decline(offer) {
    this.offers = this.offers.filter(o => o !== offer);
    this.waits[offer.type] = RETURN;
  }

  // Sofort neue Angebote für alle Arten, die gerade fehlen
  refill() {
    for (const type of Object.keys(TYPES)) {
      if (this.active?.offer.type === type || this.offers.some(o => o.type === type)) continue;
      delete this.waits[type];
      this.offer(type);
    }
  }

  accept(offer) {
    if (this.active) this.cancel();
    this.offers = this.offers.filter(o => o !== offer);
    this.begin(offer);
    this.sound.play('visor');
  }

  begin(offer) {
    const m = { offer, plan: offer.plan, title: offer.plan.title, color: offer.color, icon: offer.icon, root: new THREE.Group(), target: vec(0, 0, 0), task: '', timer: null, limit: null, progress: null, state: 'on' };
    this.root.add(m.root);
    this.active = m;
    m.run = offer.run(m, this);
    m.run.update(0, this.time);
    this.beam.material.color.set(m.color);
    this.disc.material.color.set(m.color);
  }

  // Einsatz zurückgeben: er steht danach wieder im Menü
  cancel() {
    const m = this.active;
    if (!m) return;
    this.clear(m);
    this.offers = this.offers.filter(o => o.type !== m.offer.type);
    this.offer(m.offer.type);
  }

  // Neustart: laufender Einsatz beginnt von vorn
  reset() {
    const m = this.active;
    if (!m) return;
    this.clear(m);
    this.begin(m.offer);
  }

  clear(m) {
    this.held = null;
    this.foes.length = 0;
    this.active = null;
    this.remove(m);
    for (const b of this.bolts) { b.life = 0; b.mesh.visible = false; }
  }

  remove(m) {
    m.root.removeFromParent();
    m.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  finish(won, text) {
    const m = this.active;
    if (!m || m.state !== 'on') return;
    m.state = won ? 'won' : 'lost';
    if (won) {
      this.done++;
      try { localStorage.setItem(STORE, String(this.done)); } catch { /* nicht überall erlaubt */ }
      this.effects.nova(m.target.clone(), 9, new THREE.Color(m.color));
    } else if (this.held) this.held.object.visible = false;
    this.sound.play(won ? 'cheer' : 'fail');
    this.say(text);
    this.held = null;
    this.foes.length = 0;
    this.active = null;
    if (won) this.onWin(m.offer);
    this.waits[m.offer.type] = RETURN;
    this.leaving.push({ m, life: 8 });
  }

  // ---------- Werkzeuge für die Einsätze ----------

  win() { if (!this.epilogue) this.finish(true, this.active?.plan.done); }
  lose(text) { if (!this.epilogue) this.finish(false, text); }

  near(point, reach, tall = 3.5) {
    const { player } = this;
    return flat(player.position, point) < reach && Math.abs(player.position.y - point.y) < tall && player.speed < 24;
  }

  // Gegenstand am Körper mitführen, Versatz in Brustkoordinaten
  hold(object, offset, turn) {
    this.held = { object, offset: vec(...offset), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)) };
  }

  drop(point) {
    const { object } = this.held;
    object.position.copy(point);
    object.rotation.set(0, 0, 0);
    this.held = null;
  }

  // Treffbares Ziel; hat dieselben Felder wie eine Drohne, damit Zielerfassung und Fähigkeiten es finden
  foe({ hp, radius, range, lift, at, beaten, foam = false }) {
    const { effects, sound } = this;
    const foe = {
      hp, radius, range, at, lift,
      group: { position: at.clone() },
      get respawn() { return this.hp > 0 ? 0 : 1; },
      strike(power) {
        if (this.hp <= 0) return;
        // shield hält alles ab, floor ist die Grenze, an der die nächste Phase beginnt
        if (!this.shield) this.hp = Math.max(this.floor ?? 0, this.hp - power);
        sound.play('impact', 0.7);
        if (foam) for (let i = 0; i < 10; i++) effects.particles.add(this.group.position, vec(rand(-3, 3), rand(1, 5), rand(-3, 3)), { color: STEAM, size: rand(0.5, 1), grow: 1.6, life: rand(0.5, 1.1), alpha: 0.6, drag: 2 });
        if (this.hp === 0) beaten();
      },
    };
    foe.group.position.y += lift;
    this.foes.push(foe);
    return foe;
  }

  smoke(at, amount) {
    if (Math.random() > amount) return;
    this.effects.particles.add(at, vec(rand(-0.6, 0.6), rand(2, 4.5), rand(-0.6, 0.6)), { color: SMOKE, size: rand(0.7, 1.3), grow: 1.8, life: rand(1, 2), alpha: 0.45, drag: 0.8 });
  }

  // lead: 0 zielt auf die jetzige Stelle, 1 dorthin, wo die Figur beim Einschlag ist. reach = Trefferabstand,
  // turn = so stark zieht der Schuss nach, im Bogenmaß pro Sekunde
  bolt(from, { speed = 45, side = 0, lead = 0.5, reach = 1.1, turn = 0, silent = false, owner = null } = {}) {
    const b = this.bolts.find(o => o.life <= 0);
    if (!b || owner?.blind > 0) return; // geblendet oder gefesselt, siehe goldkraft.js
    const { position, velocity } = this.player;
    b.mesh.position.copy(from);
    const chest = vec(position.x, position.y + 1.1, position.z);
    const goal = chest.clone();
    for (let i = 0; i < 4; i++) goal.copy(chest).addScaledVector(velocity, Math.min(2, goal.distanceTo(from) / speed) * lead); // Flugzeit nähert sich an
    b.velocity.copy(goal).sub(from).setLength(speed).applyAxisAngle(THREE.Object3D.DEFAULT_UP, side);
    b.reach = reach;
    b.turn = turn;
    b.owner = owner;
    b.back = b.lost = false;
    this.dye(b, this.hot);
    b.life = 5;
    this.aim(b);
    if (!silent) this.sound.playAt('shot', clamp(1 - position.distanceTo(from) / 140, 0.15, 0.8));
  }

  updateBolts(dt) {
    if (!dt) return; // im Timestop hängen sie harmlos in der Luft
    const { player } = this;
    const safe = this.safe();
    const domes = this.domes(); // Mitten aller Nano-Schilde, auch die der Mitspieler
    const body = vec(player.position.x, player.position.y + 1.1, player.position.z);
    for (const b of this.bolts) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.back) { this.returnBolt(b, dt); continue; }
      if (b.turn) {
        // Zum Vorhaltepunkt ziehen, nicht dorthin, wo die Figur gerade ist
        const flight = Math.min(2, b.mesh.position.distanceTo(body) / b.velocity.length());
        const way = body.clone().addScaledVector(player.velocity, flight).sub(b.mesh.position);
        const angle = way.angleTo(b.velocity);
        // Nach dem Vorbeiflug fliegt er geradeaus weiter
        if (angle > 0.001 && angle < 1.2) b.velocity.applyAxisAngle(b.velocity.clone().cross(way).normalize(), Math.min(angle, b.turn * dt));
      }
      const steps = Math.ceil(b.velocity.length() * dt / 0.6) || 1;
      for (let i = 0; i < steps && b.life > 0; i++) {
        b.mesh.position.addScaledVector(b.velocity, dt / steps);
        const distance = b.mesh.position.distanceTo(body);
        const dome = domes.find(center => center.distanceTo(b.mesh.position) < SHIELD_RADIUS);
        if (dome) {
          this.effects.shieldHit(b.mesh.position, dome);
          b.life = 0;
          continue;
        }
        if (distance < COUNTER_REACH && player.roll && this.counter()) {
          b.back = true;
          b.life = 3;
          this.dye(b, this.returned);
          this.sound.play('lock');
          break;
        }
        if (distance < b.reach && !player.roll && !safe) {
          player.takeHit();
          this.onHit();
          this.sound.play('impact', 1);
          this.effects.boltHit(b.mesh.position, HOSTILE);
          this.shake(0.55);
          b.life = 0;
        } else if (this.world.solid(b.mesh.position)) {
          this.effects.boltHit(b.mesh.position, HOSTILE);
          b.life = 0;
        }
      }
      this.aim(b);
    }
  }

  dye(b, look) { [b.mesh.children[0].material, b.mesh.children[1].material] = [look.comet, look.orb]; }

  // Schweif nach hinten drehen; b.mesh hängt in einer Gruppe ohne eigene Drehung
  aim(b) {
    b.mesh.visible = b.life > 0;
    b.mesh.quaternion.setFromUnitVectors(AHEAD, vec(b.velocity.x, b.velocity.y, b.velocity.z).normalize());
  }

  // Zurück zum Schützen; gibt es ihn nicht mehr, fliegt der Schuss einfach davon
  returnBolt(b, dt) {
    const { position } = b.mesh;
    const goal = b.owner?.respawn <= 0 ? b.owner.group.position : null;
    if (goal) b.velocity.copy(goal).sub(position);
    else if (!b.lost) b.velocity.negate();
    b.lost = !goal;
    const step = RETURN_SPEED * dt;
    if (goal && b.velocity.length() < step + b.owner.radius) {
      this.world.hurt(b.owner, DAMAGE.counter);
      this.effects.zap(position, 0x7fe9ff);
      b.life = 0;
    } else {
      position.addScaledVector(b.velocity.setLength(RETURN_SPEED), dt);
      if (this.world.solid(position)) b.life = 0;
    }
    this.aim(b);
  }

  // Was E gerade auslöst: { label, use } oder null
  get action() {
    if (!this.active || this.world.underground || this.player.carried || this.player.suitUp) return null;
    return this.active.run.action();
  }

  update(dt) {
    const t = this.time += dt;
    this.root.visible = !this.world.underground;
    for (const type of Object.keys(this.waits)) {
      if ((this.waits[type] -= dt) > 0 || this.active?.offer.type === type) continue;
      delete this.waits[type];
      if (!this.offers.some(o => o.type === type)) this.offer(type);
    }
    this.epilogue = true; // was hier noch läuft, darf den neuen Einsatz nicht beenden
    this.leaving = this.leaving.filter(l => {
      if (l.m.state === 'won') l.m.run.update(dt, t);
      if ((l.life -= dt) > 0) return true;
      this.remove(l.m);
      return false;
    });
    this.epilogue = false;
    this.updateBolts(dt);

    const m = this.active;
    if (m) {
      m.run.update(dt, t);
      for (const f of this.foes) f.group.position.copy(f.at).y += f.lift;
      m.run.late?.();
      if (this.active === m && m.timer !== null && (m.timer -= dt) <= 0) this.lose(m.plan.late);
    }
    if (this.held) {
      const { object, offset, turn } = this.held;
      const { waist } = this.player;
      waist.updateWorldMatrix(true, false);
      waist.localToWorld(object.position.copy(offset));
      waist.getWorldQuaternion(object.quaternion).multiply(turn);
      object.visible = !this.player.helmetView;
    }
    const now = this.active;
    this.beam.visible = this.disc.visible = !!now;
    if (!now) return;
    const distance = flat(this.player.position, now.target);
    this.beam.position.copy(now.target);
    this.beam.material.opacity = 0.3 * clamp((distance - 8) / 40, 0, 1);
    this.disc.position.copy(now.target).y += 0.08;
    this.disc.scale.setScalar(1 + Math.sin(t * 3) * 0.1);
    this.disc.material.opacity = 0.8;
  }
}
