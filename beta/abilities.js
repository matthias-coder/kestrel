// abilities.js – wählbare Fähigkeiten, je drei pro Anzug auf den Tasten 1 bis 3
import * as THREE from 'three';
import { BOUNDS } from './city.js';
import { DAMAGE } from './combat.js';
import { Arcs, Buddy } from './gadgets.js';
import { ABILITIES } from './skills.js';

export { ABILITIES };

const { clamp } = THREE.MathUtils;
const NOVA_RADIUS = 60;
const NOVA_WIDE = 90;
const SWARM_RANGE = 240;
const SWARM_COUNT = 5;
const SWARM_BIG = 8;
const DASH_SPEED = 150;
const CHAIN_RANGE = 120;
const CHAIN_JUMP = 60;
const CHAIN_COUNT = 5;
const METEOR_SPEED = 130;
const METEOR_RADIUS = 35;
const PHASE_RANGE = 25;
const NANITE_TIME = 5;
const NANITE_REPAIR = 50;
const BUDDY_TIME = 20;
const CORE_REPAIR = 40; // Integrität, mit dem Skill Notreparatur

export class AbilityDeck {
  constructor(scene, { player, world, effects, sound, say, progress }) {
    Object.assign(this, { player, world, effects, sound, say, progress });
    this.missiles = Array.from({ length: SWARM_BIG * 2 }, () => {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial());
      mesh.scale.z = 2.6;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, velocity: new THREE.Vector3(), target: null, life: 0 };
    });
    this.steer = new THREE.Vector3();
    this.arcs = new Arcs(scene);
    this.buddyDrone = new Buddy(scene, { player, world, sound, arcs: this.arcs });
    this.reset();
  }

  reset() {
    this.cooldowns = {};
    this.aid = 0; // Naniten eines Mitspielers, unabhängig von den eigenen Skills
    this.active = { slow: 0, core: 0, magnet: 0, nanites: 0, buddy: 0, meteor: 0 };
    this.arcs.clear();
    this.buddyDrone.update(0, false);
    this.world.ringReach = 1;
    for (const m of this.missiles) { m.life = 0; m.mesh.visible = false; }
  }

  // Nach dem Zurücksetzen der Punkte: was nicht mehr freigeschaltet ist, hört sofort auf
  sync() {
    const free = this.progress.abilities;
    for (const id in this.active) if (!free.includes(id)) this.active[id] = 0;
    for (const id in this.cooldowns) this.cooldowns[id] = free.includes(id) ? Math.min(this.cooldowns[id], this.charges(id) * ABILITIES[id].cooldown) : 0;
    this.world.ringReach = this.active.magnet > 0 ? 3.5 : 1;
  }

  get timeScale() { return this.active.slow > 0 ? 0.4 : 1; }
  // Die Figur bleibt normal schnell, während die Welt langsamer läuft
  get ownPace() { return this.active.slow > 0 && this.progress.has('slowfree'); }

  charges(id) { return id === 'dash' && this.progress.has('dash2') ? 2 : 1; }

  // Restliche Pause bis zur nächsten Ladung; Pausen mehrerer Ladungen stapeln sich
  wait(id) { return Math.max(0, (this.cooldowns[id] ?? 0) - (this.charges(id) - 1) * ABILITIES[id].cooldown); }

  // Anzeige: ready 0 = gerade benutzt, 1 = bereit. Leere Taste: null
  status(slot) {
    const id = this.player.suit.abilities[slot];
    if (!id) return null;
    const { name, cooldown } = ABILITIES[id];
    const max = this.charges(id);
    return { name, ready: 1 - this.wait(id) / cooldown, active: this.active[id] > 0, charges: clamp(max - Math.ceil((this.cooldowns[id] ?? 0) / cooldown), 0, max) };
  }

  use(slot, direction) {
    const { player } = this;
    const id = player.suit.abilities[slot];
    if (!player.suited) return false;
    if (!id) { this.say(`Taste ${slot + 1} ist leer`); return false; }
    const { name, cost, cooldown } = ABILITIES[id];
    if (this.wait(id) > 0) return false;
    if (player.energy < cost) { this.say(`${name}: zu wenig Energie`); return false; }
    if (!this[id](direction)) return false;
    player.energy -= cost;
    this.cooldowns[id] = (this.cooldowns[id] ?? 0) + cooldown;
    return true;
  }

  // ---------- Wirkungen: liefern false, wenn sie gerade nicht möglich sind ----------

  dash(direction) {
    if (!this.player.flying) { this.say('Sprungschub geht nur im Flug'); return false; }
    this.player.velocity.copy(direction).multiplyScalar(DASH_SPEED);
    this.player.emit('sonic');
    return true;
  }

  swarm(direction) {
    const { position, suit } = this.player;
    const targets = this.world.targets
      .filter(d => d.respawn <= 0 && d.group.position.distanceTo(position) < SWARM_RANGE)
      .sort((a, b) => a.group.position.distanceTo(position) - b.group.position.distanceTo(position));
    if (!targets.length) { this.say('Kein Ziel in Reichweite'); return false; }
    const free = this.missiles.filter(m => m.life <= 0).slice(0, this.progress.has('swarm8') ? SWARM_BIG : SWARM_COUNT);
    free.forEach((m, i) => {
      m.target = targets[i % targets.length];
      m.life = 6;
      m.mesh.visible = true;
      m.mesh.material.color.setHex(suit.glow);
      m.mesh.position.copy(position).y += 2;
      // Fächerförmig nach oben ausstoßen, dann einlenken
      m.velocity.set((i - (free.length - 1) / 2) * 9, 18, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.player.heading)
        .addScaledVector(direction, 25).add(this.player.velocity);
    });
    this.sound.play('swarm');
    return true;
  }

  nova() {
    this.blast(this.progress.has('nova90') ? NOVA_WIDE : NOVA_RADIUS, DAMAGE.nova);
    this.sound.play('launch');
    return true;
  }

  slow() { this.active.slow = 3; this.sound.play('slow'); return true; }
  core() {
    this.active.core = 5;
    if (this.progress.has('corefix')) this.player.vigor.heal(CORE_REPAIR);
    this.sound.play('visor');
    return true;
  }
  magnet() { this.active.magnet = 8; this.sound.play('visor'); return true; }

  // Vom nächsten Gegner weiter zum jeweils nächsten, keiner zweimal
  chain() {
    let from = this.player.position.clone();
    from.y += 1.2;
    const left = new Set(this.world.targets.filter(t => t.respawn <= 0));
    let hits = 0;
    for (let range = CHAIN_RANGE; hits < CHAIN_COUNT; range = CHAIN_JUMP) {
      let best = null;
      let least = range;
      for (const target of left) {
        const distance = target.group.position.distanceTo(from);
        if (distance < least) { least = distance; best = target; }
      }
      if (!best) break;
      left.delete(best);
      const to = best.group.position.clone();
      this.arcs.add(from, to, 0x9fe8ff);
      this.effects.clamp(to);
      this.world.hurt(best, DAMAGE.chain);
      from = to;
      hits++;
    }
    if (!hits) { this.say('Kein Ziel in Reichweite'); return false; }
    this.sound.play('swarm');
    return true;
  }

  meteor() {
    if (!this.player.flying) { this.say('Meteorschlag geht nur im Flug'); return false; }
    this.player.stopHyper();
    this.active.meteor = 6; // spätestens dann ist jeder Boden erreicht
    this.sound.play('rocket');
    return true;
  }

  // Sturz halten, bis die Figur aufschlägt
  fall() {
    const { player, world } = this;
    if (!this.active.meteor) return;
    if (!player.suited || player.carried || world.underground) { this.active.meteor = 0; return; }
    if (player.flying && player.altitude > 0.8) { player.velocity.set(0, -METEOR_SPEED, 0); return; }
    this.active.meteor = 0;
    player.velocity.set(0, 0, 0);
    this.blast(METEOR_RADIUS, DAMAGE.meteor);
    this.effects.hero(player.position, 1, player.suit.glow, world);
    this.sound.play('hero');
  }

  // Druckwelle um die Figur
  blast(radius, damage) {
    const { player, world } = this;
    const center = player.position;
    this.effects.nova(center, radius, player.suit.glow);
    if (!world.underground) world.city.traffic.blast(center, radius * 0.6, 15, 2);
    for (const target of world.targets) if (target.respawn <= 0 && target.group.position.distanceTo(center) < radius) world.hurt(target, damage);
  }

  phase(direction) {
    const { player, world } = this;
    if (world.underground) { this.say('Phasensprung geht nur draußen'); return false; }
    const goal = new THREE.Vector3();
    for (let distance = PHASE_RANGE; distance >= 3; distance -= 0.5) {
      goal.copy(player.position).addScaledVector(direction, distance);
      if (!this.free(goal)) continue;
      this.effects.nova(player.position, 4, player.suit.glow);
      const from = player.position.clone().setY(player.position.y + 1);
      player.position.copy(goal);
      this.arcs.add(from, goal.clone().setY(goal.y + 1), player.suit.glow, { jag: 0, width: 0.5 });
      this.effects.nova(goal, 4, player.suit.glow);
      this.sound.play('visor');
      return true;
    }
    this.say('Hier ist kein Platz für den Phasensprung');
    return false;
  }

  // Passt die ganze Figur an diese Stelle?
  free({ x, y, z }) {
    const { world, steer } = this;
    if (Math.abs(x) > BOUNDS.x - 1 || Math.abs(z) > BOUNDS.z - 1 || y > world.ceiling || world.inVault(x, y, z)) return false;
    if (world.isWater(x, z) && y < 1.6) return false;
    for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) for (const up of [0.05, 1, 2]) if (world.blocked(steer.set(x + dx, y + up, z + dz))) return false;
    return true;
  }

  nanites() { this.active.nanites = NANITE_TIME; this.sound.play('nano'); this.player.emit('nanites'); return true; }

  // Mitspieler hat Naniten gezündet und ist nah genug; mehrere verlängern sich nicht
  receiveAid() { this.aid = NANITE_TIME; }
  buddy() { this.active.buddy = BUDDY_TIME; this.sound.play('servo'); return true; }

  // real = echte Zeit, dt = eventuell verlangsamte Spielzeit
  update(real, dt) {
    for (const id in this.cooldowns) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - real);
    const repair = Math.min(real, this.active.nanites) + Math.min(real, this.aid);
    this.aid = Math.max(0, this.aid - real);
    for (const id in this.active) this.active[id] = Math.max(0, this.active[id] - real);
    this.arcs.update(real);
    this.buddyDrone.update(dt, this.active.buddy > 0 && this.player.suited && !this.world.underground);
    if (repair) {
      this.player.vigor.heal(repair / NANITE_TIME * NANITE_REPAIR);
      this.effects.spark(this.steer.copy(this.player.position).setY(this.player.position.y + Math.random() * 1.9));
    }
    this.fall();
    if (this.active.core > 0) {
      this.player.energy = 100;
      this.player.exhausted = false;
    }
    this.world.ringReach = this.active.magnet > 0 ? 3.5 : 1;

    for (const m of this.missiles) {
      if (m.life <= 0) continue;
      m.life -= dt;
      if (m.target.respawn > 0) {
        // Ziel schon weg: nächstes suchen
        m.target = this.world.targets.filter(d => d.respawn <= 0)
          .sort((a, b) => a.group.position.distanceTo(m.mesh.position) - b.group.position.distanceTo(m.mesh.position))[0] ?? m.target;
      }
      const goal = m.target.group.position;
      this.steer.copy(goal).sub(m.mesh.position).setLength(105);
      m.velocity.lerp(this.steer, 1 - Math.exp(-4.5 * dt));
      m.mesh.position.addScaledVector(m.velocity, dt);
      m.mesh.lookAt(this.steer.copy(m.mesh.position).add(m.velocity));
      this.effects.spark(m.mesh.position);
      if (m.target.respawn <= 0 && m.mesh.position.distanceTo(goal) < Math.max(3.5, m.target.radius ?? 0)) {
        this.world.hurt(m.target, DAMAGE.missile);
        m.life = 0;
      }
      if (m.life <= 0) m.mesh.visible = false;
    }
  }
}
