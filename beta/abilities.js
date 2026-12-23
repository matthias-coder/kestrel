// abilities.js – wählbare Fähigkeiten, je drei pro Anzug auf den Tasten 1 bis 3
import * as THREE from 'three';
import { REBOOT } from './player.js';
import { DAMAGE } from './combat.js';
import { ABILITIES } from './skills.js';

export { ABILITIES };

const { clamp } = THREE.MathUtils;
const NOVA_RADIUS = 60;
const NOVA_WIDE = 90;
const SWARM_RANGE = 240;
const SWARM_COUNT = 5;
const SWARM_BIG = 8;
const DASH_SPEED = 150;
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
    this.reset();
  }

  reset() {
    this.cooldowns = {};
    this.active = { slow: 0, core: 0, magnet: 0 };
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
    if (player.vigor.down) { this.say(REBOOT); return false; }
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
    const center = this.player.position;
    const radius = this.progress.has('nova90') ? NOVA_WIDE : NOVA_RADIUS;
    this.effects.nova(center, radius, this.player.suit.glow);
    this.sound.play('launch');
    if (!this.world.underground) this.world.city.traffic.blast(center, radius * 0.6, 15, 2);
    for (const drone of this.world.targets) {
      if (drone.respawn <= 0 && drone.group.position.distanceTo(center) < radius) this.world.hurt(drone, DAMAGE.nova);
    }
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

  // real = echte Zeit, dt = eventuell verlangsamte Spielzeit
  update(real, dt) {
    for (const id in this.cooldowns) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - real);
    for (const id in this.active) this.active[id] = Math.max(0, this.active[id] - real);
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
