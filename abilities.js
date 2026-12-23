// abilities.js – wählbare Fähigkeiten, je zwei pro Anzug auf den Tasten 1 und 2
import * as THREE from 'three';

export const ABILITIES = {
  dash: { name: 'Sprungschub', note: 'Schießt dich im Flug schlagartig in Blickrichtung', cost: 20, cooldown: 4 },
  swarm: { name: 'Suchpulse', note: 'Fünf Pulse jagen die nächsten Drohnen von selbst', cost: 30, cooldown: 7 },
  nova: { name: 'Stoßwelle', note: 'Zerstört alle Drohnen im Umkreis von 60 Metern', cost: 40, cooldown: 9 },
  slow: { name: 'Zeitlupe', note: 'Verlangsamt alles für 3 Sekunden, die Rundenzeit läuft weiter', cost: 25, cooldown: 10 },
  core: { name: 'Kernladung', note: '5 Sekunden lang voller Schub ohne Verbrauch', cost: 0, cooldown: 16 },
  magnet: { name: 'Ringmagnet', note: '8 Sekunden lang zählen Ringe schon beim Vorbeiflug', cost: 15, cooldown: 18 },
};

const NOVA_RADIUS = 60;
const SWARM_RANGE = 240;
const SWARM_COUNT = 5;
const DASH_SPEED = 150;

export class AbilityDeck {
  constructor(scene, { player, world, effects, sound, say }) {
    Object.assign(this, { player, world, effects, sound, say });
    this.missiles = Array.from({ length: SWARM_COUNT * 2 }, () => {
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
    this.kills = 0;
  }

  get timeScale() { return this.active.slow > 0 ? 0.4 : 1; }

  // Anzeige: 0 = gerade benutzt, 1 = bereit
  status(slot) {
    const id = this.player.suit.abilities[slot];
    const { name, cooldown } = ABILITIES[id];
    return { name, ready: 1 - (this.cooldowns[id] ?? 0) / cooldown, active: this.active[id] > 0 };
  }

  use(slot, direction) {
    const { player } = this;
    const id = player.suit.abilities[slot];
    const { name, cost, cooldown } = ABILITIES[id];
    if (!player.suited || this.cooldowns[id] > 0) return false;
    if (player.energy < cost) { this.say(`${name}: zu wenig Energie`); return false; }
    if (!this[id](direction)) return false;
    player.energy -= cost;
    this.cooldowns[id] = cooldown;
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
    const free = this.missiles.filter(m => m.life <= 0).slice(0, SWARM_COUNT);
    free.forEach((m, i) => {
      m.target = targets[i % targets.length];
      m.life = 6;
      m.mesh.visible = true;
      m.mesh.material.color.setHex(suit.glow);
      m.mesh.position.copy(position).y += 2;
      // Fächerförmig nach oben ausstoßen, dann einlenken
      m.velocity.set((i - 2) * 9, 18, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.player.heading)
        .addScaledVector(direction, 25).add(this.player.velocity);
    });
    this.sound.play('swarm');
    return true;
  }

  nova() {
    const center = this.player.position;
    this.effects.nova(center, NOVA_RADIUS, this.player.suit.glow);
    this.sound.play('launch');
    if (!this.world.underground) this.world.city.traffic.blast(center, NOVA_RADIUS * 0.6, 15, 2);
    for (const drone of this.world.targets) {
      if (drone.respawn <= 0 && drone.group.position.distanceTo(center) < NOVA_RADIUS) this.destroy(drone);
    }
    return true;
  }

  slow() { this.active.slow = 3; this.sound.play('slow'); return true; }
  core() { this.active.core = 5; this.sound.play('visor'); return true; }
  magnet() { this.active.magnet = 8; this.sound.play('visor'); return true; }

  destroy(drone) {
    this.world.destroyDrone(drone);
    if (!drone.strike) this.kills++;
  }

  // real = echte Zeit, dt = eventuell verlangsamte Spielzeit. Liefert neue Abschüsse.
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
        this.destroy(m.target);
        m.life = 0;
      }
      if (m.life <= 0) m.mesh.visible = false;
    }
    const { kills } = this;
    this.kills = 0;
    return kills;
  }
}
