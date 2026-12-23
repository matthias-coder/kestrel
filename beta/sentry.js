// sentry.js – Wächter-Modus: aussteigen, der Anzug bleibt stehen, wieder einsteigen oder ihn herbeirufen
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const STEP = 1.55;     // so weit tritt der Pilot heraus
const OUT_TIME = 1.9;
const IN_TIME = 1.15;
export const NEAR = 2.4; // aus dieser Nähe steigt man direkt ein

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Sentry {
  // changed() immer, wenn der Anzug abgestellt, gerufen oder wieder angezogen wurde
  constructor(scene, player, world, sound, changed) {
    Object.assign(this, { scene, player, world, sound, changed, body: null, phase: null, time: 0 });
    this.spot = new THREE.Vector3();
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
  }

  get out() { return !!this.body; }
  get busy() { return !!this.phase; }
  get catching() { return this.phase === 'catch'; }
  get near() { return this.out && this.spot.distanceTo(this.player.position) < NEAR; }

  // Freier Platz neben einem Punkt; angles in der Reihenfolge, in der gesucht wird
  findRoom(center, heading, angles) {
    const p = new THREE.Vector3();
    for (const angle of angles) {
      const way = heading + angle;
      const free = [0.75, STEP].every(d => {
        p.set(center.x - Math.sin(way) * d, center.y, center.z - Math.cos(way) * d);
        const floor = this.world.floorAt(p.x, p.z, center.y + 0.3);
        if (Math.abs(floor - center.y) > 0.45 || (floor < 2 && !this.world.inVault(p.x, p.y, p.z) && this.world.isWater(p.x, p.z))) return false;
        p.y = floor;
        return [0.6, 1.3, 1.8].every(y => !this.world.blocked(p.clone().setY(floor + y)));
      });
      if (free) return { spot: p.clone(), way };
    }
    return null;
  }

  // Rückgabe: Hinweis, falls es gerade nicht geht
  leave() {
    const { player } = this;
    const room = this.findRoom(player.position, player.heading, [0, 0.7, -0.7, Math.PI / 2, -Math.PI / 2, Math.PI]);
    if (!room) return 'Hier ist zu wenig Platz zum Aussteigen';
    this.body = player.makeSentry();
    this.place(player.position, player.heading);
    this.scene.add(this.body.figure);
    this.from.copy(this.spot);
    this.to.copy(room.spot);
    player.undress();
    this.begin('leave');
    this.sound.play('servo');
    return null;
  }

  // Nah dran: einsteigen. Weiter weg: der Anzug fliegt her und öffnet sich
  recall() {
    if (!this.out || this.busy) return null;
    const { player } = this;
    if (player.peak !== null) { this.dive(); return null; }
    if (this.near) { this.enter(); return null; }
    const room = this.findRoom(player.position, player.heading, [Math.PI, Math.PI * 0.75, -Math.PI * 0.75, Math.PI / 2, -Math.PI / 2, 0]);
    if (!room) return 'Hier kann der Anzug nicht landen';
    this.from.copy(this.spot);
    this.to.copy(room.spot);
    this.turnFrom = this.heading;
    this.turnBy = wrap(player.heading - this.heading);
    const distance = this.from.distanceTo(this.to);
    this.flight = clamp(distance / 45, 1, 3.5);
    this.arc = this.world.inVault(player.position.x, player.position.y, player.position.z) ? 4.5 : 6 + distance * 0.2;
    this.begin('call');
    this.sound.play('launch', 0.4);
    return null;
  }

  // Im freien Fall: der Anzug jagt hinterher und schließt sich in der Luft um den Piloten, der dabei weiter fällt
  dive() {
    const { player } = this;
    this.from.copy(this.spot);
    // Steht er unter der Erde und der Pilot fällt draußen, kommt er von oben
    if (this.spot.y < -5 !== this.world.underground) this.from.copy(player.position).add(new THREE.Vector3(20, 60, 20));
    this.turnFrom = this.heading;
    this.flight = clamp(this.from.distanceTo(player.position) / 150, 0.9, 1.6);
    this.phase = 'catch';
    this.time = 0;
    this.changed();
    this.sound.play('launch', 0.4);
  }

  enter() {
    const { player } = this;
    this.from.copy(player.position);
    this.turnFrom = player.heading;
    this.turnBy = wrap(this.heading - player.heading);
    this.begin('enter');
    this.sound.play('servo');
  }

  begin(phase) {
    this.phase = phase;
    this.time = 0;
    this.clicked = false;
    this.player.carried = true;
    this.player.velocity.set(0, 0, 0);
    this.changed();
  }

  place(position, heading) {
    this.spot.copy(position);
    this.heading = heading;
    this.body.figure.position.copy(position);
    this.body.figure.rotation.set(0, heading, 0, 'YXZ');
    this.player.sentrySpot = [position.x, position.y, position.z, heading];
  }

  update(dt) {
    if (!this.out) return;
    const { player, body } = this;
    body.figure.visible = this.world.underground === this.spot.y < -5;
    body.pulse(performance.now() / 1000);
    if (!this.busy) return;
    if (this.catching && player.dead) { this.end(); return; } // zu spät
    const t = this.time += dt;
    const click = at => {
      if (this.clicked || t < at) return;
      this.clicked = true;
      this.sound.play('clamp');
    };
    if (this.phase === 'leave') {
      body.open(smoothstep(t, 0, 0.5) * (1 - smoothstep(t, 1.3, 1.8)));
      const k = smoothstep(t, 0.4, 1.3);
      player.position.lerpVectors(this.from, this.to, k);
      player.stroll = k > 0 && k < 1 ? this.to.clone().sub(this.from).setY(0).multiplyScalar(1 / 0.9) : null;
      click(1.75);
      if (t >= OUT_TIME) this.end();
    } else if (this.phase === 'enter') {
      body.open(smoothstep(t, 0, 0.35) * (1 - smoothstep(t, 0.75, 1.1)));
      const k = smoothstep(t, 0.2, 0.75);
      player.position.lerpVectors(this.from, this.spot, k);
      player.heading = this.turnFrom + this.turnBy * smoothstep(t, 0, 0.6);
      click(1.05);
      if (t >= IN_TIME) this.wear();
    } else if (this.catching) {
      const k = clamp(t / this.flight, 0, 1) ** 2; // holt immer schneller auf
      const { figure } = body;
      figure.visible = true;
      figure.position.lerpVectors(this.from, player.position, k);
      figure.rotation.set(-0.9 * (1 - k), this.turnFrom + wrap(player.heading - this.turnFrom) * k, 0, 'YXZ');
      body.burn(1);
      body.open(smoothstep(t, this.flight - 0.4, this.flight - 0.1));
      if (t < this.flight) return;
      body.burn(0);
      this.place(player.position, player.heading);
      this.sound.play('clamp');
      this.wear();
    } else {
      const k = smoothstep(t, 0, this.flight);
      const { figure } = body;
      figure.position.lerpVectors(this.from, this.to, k);
      figure.position.y += Math.sin(k * Math.PI) * this.arc;
      figure.rotation.set(-Math.sin(k * Math.PI) * 0.5, this.turnFrom + this.turnBy * k, 0, 'YXZ');
      body.burn(1 - smoothstep(t, this.flight - 0.25, this.flight));
      if (t < this.flight) return;
      body.burn(0);
      this.place(this.to, this.turnFrom + this.turnBy);
      this.sound.play('land', 0.5);
      this.enter();
    }
  }

  end() {
    this.phase = null;
    this.player.carried = false;
    this.player.stroll = null;
    this.body?.open(0);
  }

  // Pilot steckt wieder drin
  wear() {
    const { player } = this;
    player.position.copy(this.spot);
    player.heading = this.heading;
    this.clear();
    player.finishSuitUp();
    this.changed();
  }

  // Laufenden Ablauf sofort abschließen
  skip() {
    if (this.catching) return;
    if (this.phase === 'leave') {
      this.player.position.copy(this.to);
      this.end();
    } else if (this.busy) {
      if (this.phase === 'call') this.place(this.to, this.turnFrom + this.turnBy);
      this.wear();
    }
  }

  clear() {
    this.end();
    this.body?.dispose();
    this.body = null;
    this.player.sentrySpot = null;
  }

  // Der Pilot läuft nicht durch seinen Anzug hindurch
  collide() {
    if (!this.out || this.busy) return;
    const p = this.player.position;
    if (Math.abs(p.y - this.spot.y) > 1.8) return;
    const [dx, dz] = [p.x - this.spot.x, p.z - this.spot.z];
    const distance = Math.hypot(dx, dz);
    if (distance > 0.75 || distance < 0.001) return;
    p.x = this.spot.x + dx / distance * 0.75;
    p.z = this.spot.z + dz / distance * 0.75;
  }

  // Schräg von vorn, damit man das Öffnen sieht
  placeCamera(camera, pivot, direction, freeDistance) {
    const angle = this.heading + Math.PI + 0.75 - this.time * 0.12;
    pivot.copy(this.spot);
    pivot.y += 1.25;
    direction.set(-Math.sin(angle), -0.1, -Math.cos(angle)).normalize();
    const distance = freeDistance(lerp(5.2, 4.6, clamp(this.time, 0, 1)));
    if (distance < 2.8) return false;
    camera.position.copy(pivot).addScaledVector(direction, -distance);
    camera.lookAt(pivot);
    return true;
  }
}
