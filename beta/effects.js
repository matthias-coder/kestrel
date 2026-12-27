// effects.js – Explosionen, Druckwellen, Staub, Gischt und Kondensstreifen
import * as THREE from 'three';
import { Arcs, CLOCK, Fx, Ghosts, crackMap, noiseMap, scorchMap } from './fx.js';

const MAX_PARTICLES = 2200;
const TRAIL_POINTS = 46;
const DUST = new THREE.Color(0xc9ab86);
const SPRAY = new THREE.Color(0xdcecf2);
const VAPOR = new THREE.Color(0xffffff);
const SPARK = new THREE.Color(0xbfe4ff);
const GRAVEL = new THREE.Color(0x4b4850);
const FIRE = new THREE.Color(0xffc45e);
const EMBER = new THREE.Color(0xff6a26);
const SMOKE = new THREE.Color(0x26242a);
const WHITE = new THREE.Color(0xffffff);
const UP = new THREE.Vector3(0, 1, 0);
// Formen der Teilchen
const SOFT = 0, PUFF = 1, STREAK = 2, SHARD = 3, HEX = 4;
const rand = (a, b) => a + Math.random() * (b - a);

class Particles {
  constructor(scene) {
    this.items = Array.from({ length: MAX_PARTICLES }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.next = 0;
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['tint', 4], ['speed', 3], ['look', 4], ['size', 1]]) {
      geometry.setAttribute(name, this[name] = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { scale: { value: 600 }, noiseMap: noiseMap() },
      // look: Form, Drehung, Zufallszahl, Glut (0 = Rauch oder Stein, 1 = leuchtet)
      vertexShader: `
        attribute vec4 tint, look; attribute vec3 speed; attribute float size; uniform float scale; varying vec4 vTint, vLook;
        void main() {
          vTint = tint; vLook = look;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
          // Dicht vor der Kamera ausblenden, sonst verdeckt eine Wolke das ganze Bild
          vTint.a *= mix(1.0, smoothstep(0.8, 5.0, -mv.z), step(0.45, size));
          if (look.x > 1.5 && look.x < 2.5) { // Funken zeigen in Flugrichtung
            vec4 ahead = projectionMatrix * modelViewMatrix * vec4(position + speed * 0.01, 1.0);
            vec2 way = ahead.xy / ahead.w - gl_Position.xy / gl_Position.w;
            vLook.y = atan(way.y * projectionMatrix[0][0] / projectionMatrix[1][1], way.x);
          }
        }`,
      fragmentShader: `
        uniform sampler2D noiseMap; varying vec4 vTint, vLook;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
          float c = cos(vLook.y), s = sin(vLook.y);
          p = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
          float d = length(p), shape = vLook.x, a;
          vec3 color = vTint.rgb;
          if (shape < 0.5) a = smoothstep(1.0, 0.1, d);
          else if (shape < 1.5) { // Rauchballen mit Licht von oben, franst beim Verblassen aus
            vec4 n = texture2D(noiseMap, p * 0.17 + vLook.z);
            float body = 1.0 - d + (n.r - 0.5) * 1.1 + (n.a - 0.5) * 0.35;
            a = smoothstep(0.12, 0.62, body) * smoothstep(1.0, 0.75, d); // Ballen endet vor dem Rand der Fläche
            vec2 up = vec2(s, c);
            color *= 0.62 + 0.55 * n.r + 0.3 * dot(p, up);
          } else if (shape < 2.5) {
            float across = abs(p.y);
            a = exp(-across * across * 90.0) * smoothstep(1.0, 0.1, abs(p.x)) + exp(-across * 9.0) * smoothstep(0.9, 0.0, d) * 0.35;
            color = mix(color, vec3(1.0), exp(-across * across * 260.0) * 0.8);
          } else if (shape < 3.5) { // kantige Brocken mit hellen und dunklen Flächen
            float edge = -1.0;
            for (float i = 0.0; i < 5.0; i++) { // unregelmäßiges Fünfeck
              float turn = (i + 0.7 * fract(sin(i * 12.9 + vLook.z * 78.0) * 437.5)) * 1.2566;
              edge = max(edge, dot(p, vec2(cos(turn), sin(turn))) - 0.36 - 0.3 * fract(sin(i * 7.3 + vLook.z * 31.0) * 917.3));
            }
            a = smoothstep(0.03, -0.05, edge);
            float ridge = dot(p, vec2(0.6, 0.8)) + (vLook.z - 0.5) * 0.4;
            color *= mix(0.55, 1.7, step(0.0, ridge)) * (0.8 + 0.4 * texture2D(noiseMap, p * 0.2 + vLook.z).a);
          } else {
            vec2 q = abs(p);
            float h = max(q.x * 0.866 + q.y * 0.5, q.y);
            a = smoothstep(0.86, 0.8, h) * (0.35 + smoothstep(0.55, 0.75, h));
          }
          a *= vTint.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(linearToOutputTexel(vec4(color * (1.0 + 0.9 * vLook.w), 1.0)).rgb * a, min(1.0, a) * mix(1.0, 0.35, vLook.w));
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.alive = 0;
    scene.add(this.points);
  }

  add(position, velocity, { color, size, grow = 0, life, alpha = 0.5, drag = 2, gravity = 0, shape = SOFT, heat = 0, spin = 0 }) {
    const item = this.items[this.next];
    this.next = (this.next + 1) % MAX_PARTICLES;
    item.p.copy(position);
    item.v.copy(velocity);
    Object.assign(item, { color, size, grow, life, span: life, alpha, drag, gravity, shape, heat, spin, angle: rand(0, 6.283), dice: Math.random() });
    this.alive = Math.max(this.alive, life);
  }

  update(dt) {
    this.points.visible = this.alive > 0;
    if (this.alive <= 0) return;
    this.alive -= dt;
    this.items.forEach((item, i) => {
      if (item.life > 0) {
        item.life -= dt;
        item.v.multiplyScalar(Math.exp(-item.drag * dt));
        item.v.y -= item.gravity * dt;
        item.p.addScaledVector(item.v, dt);
        item.size += item.grow * dt;
        item.angle += item.spin * dt;
        const left = Math.max(0, item.life / item.span);
        this.position.setXYZ(i, item.p.x, item.p.y, item.p.z);
        this.tint.setXYZW(i, item.color.r, item.color.g, item.color.b, item.alpha * left);
        this.speed.setXYZ(i, item.v.x, item.v.y, item.v.z);
        this.look.setXYZW(i, item.shape, item.angle, item.dice, item.heat);
        this.size.setX(i, left > 0 ? item.size : 0);
      } else {
        this.size.setX(i, 0);
        this.tint.setW(i, 0);
      }
    });
    for (const name of ['position', 'tint', 'speed', 'look', 'size']) this[name].needsUpdate = true;
  }
}

// Luftband hinter einer Hand, immer zur Kamera gedreht
export class Trail {
  constructor(scene) {
    this.points = Array.from({ length: TRAIL_POINTS }, () => ({ p: new THREE.Vector3(), alpha: 0 }));
    this.position = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 6), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 8).fill(1), 4);
    const index = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.color);
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    this.mesh = mesh;
    this.timer = 0;
    this.along = new THREE.Vector3();
    this.across = new THREE.Vector3();
    this.reset();
  }

  reset() { this.fresh = true; }

  update(dt, tip, alpha, camera) {
    if (this.fresh) {
      for (const point of this.points) { point.p.copy(tip); point.alpha = 0; }
      this.fresh = false;
    }
    this.timer += dt;
    if (this.timer > 1 / 60) {
      this.timer = 0;
      const last = this.points.pop();
      last.p.copy(tip);
      this.points.unshift(last);
    }
    this.points[0].p.copy(tip);
    this.points[0].alpha = alpha;
    this.points.forEach((point, i) => {
      const other = this.points[Math.min(i + 1, TRAIL_POINTS - 1)].p;
      if (i < TRAIL_POINTS - 1) this.along.copy(point.p).sub(other);
      this.across.copy(camera.position).sub(point.p).cross(this.along);
      if (this.across.lengthSq() < 1e-8) this.across.set(0, 1, 0);
      const age = i / (TRAIL_POINTS - 1);
      this.across.setLength(0.025 + age * 0.1);
      this.position.setXYZ(i * 2, point.p.x + this.across.x, point.p.y + this.across.y, point.p.z + this.across.z);
      this.position.setXYZ(i * 2 + 1, point.p.x - this.across.x, point.p.y - this.across.y, point.p.z - this.across.z);
      // Dicht vor der Kamera ausblenden, sonst füllt der Streifen das Bild
      const near = THREE.MathUtils.smoothstep(point.p.distanceTo(camera.position), 5, 14);
      const a = point.alpha * (1 - age) * near;
      this.color.setW(i * 2, a);
      this.color.setW(i * 2 + 1, a);
    });
    this.position.needsUpdate = this.color.needsUpdate = true;
  }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = new Particles(scene);
    this.trails = [new Trail(scene), new Trail(scene)];
    this.scars = [];
    this.tile = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.light = new THREE.PointLight(0xbfe2ff, 0, 45, 1.6);
    scene.add(this.light);
    this.fx = new Fx(scene);
    this.arcs = new Arcs(scene);
    this.ghosts = new Ghosts(scene);
    this.p = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.wash = this.fire = 0;
  }

  reset() {
    this.trails.forEach(t => t.reset());
    for (const scar of this.scars) scar.life = 0;
    this.fx.clear();
    this.arcs.clear();
    this.ghosts.clear();
  }

  // Kurzes Licht auf der Umgebung; ein schwächeres verdrängt kein stärkeres
  flash(position, strength, color, lift = 1) {
    if (this.fx.calm) strength *= 0.3;
    if (this.light.intensity > strength) return;
    this.light.position.copy(position).y += lift;
    this.light.color.set(color);
    this.light.intensity = strength;
  }

  // Funken in alle Richtungen
  sparks(position, amount, color, { speed = 12, push = null, size = 0.7, life = 0.5, gravity = 14, drag = 1.2 } = {}) {
    const tint = new THREE.Color(color);
    for (let i = 0; i < amount; i++) {
      this.v.randomDirection().multiplyScalar(rand(0.25, 1) * speed);
      if (push) this.v.addScaledVector(push, rand(0.3, 1));
      this.particles.add(position, this.v, { color: tint, size: size * rand(0.5, 1.2), life: life * rand(0.4, 1.2), alpha: 1, drag, gravity, shape: STREAK, heat: 1 });
    }
  }

  // Schwebende Energieteilchen
  motes(position, color, amount, { spread = 1, rise = 2, size = 0.16, life = 0.7, shape = SOFT } = {}) {
    const tint = new THREE.Color(color);
    for (let i = 0; i < amount; i++) {
      this.p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread).add(position);
      this.v.set(rand(-1, 1), rise * rand(0.3, 1), rand(-1, 1));
      this.particles.add(this.p, this.v, { color: tint, size: size * rand(0.6, 1.4), grow: -size, life: life * rand(0.5, 1.2), alpha: 1, drag: 1, shape, heat: 1, spin: rand(-6, 6) });
    }
  }

  shards(position, amount, color, { speed = 10, size = 0.35, life = 1, up = 6 } = {}) {
    for (let i = 0; i < amount; i++) {
      this.v.randomDirection().multiplyScalar(rand(0.3, 1) * speed).y += rand(0, up);
      this.particles.add(position, this.v, { color, size: size * rand(0.4, 1.2), life: life * rand(0.6, 1.3), alpha: 1, drag: 0.5, gravity: 22, shape: SHARD, spin: rand(-14, 14) });
    }
  }

  smoke(position, amount, { speed = 3, size = 1.2, life = 1.3, color = SMOKE, alpha = 0.55, rise = 2 } = {}) {
    for (let i = 0; i < amount; i++) {
      this.v.randomDirection().multiplyScalar(rand(0.3, 1) * speed).y += rise;
      this.particles.add(position, this.v, { color, size: size * rand(0.6, 1.2), grow: size * 1.3, life: life * rand(0.6, 1.2), alpha, drag: 1.8, shape: PUFF, spin: rand(-1, 1) });
    }
  }

  // Faustlandung: aufgerissener Boden, Druckwelle und Brocken
  hero(position, strength, color, world) {
    // Risse enden an Dachkanten und Ufern
    let radius = 1.2;
    const level = r => Array.from({ length: 12 }, (_, i) => i / 12 * Math.PI * 2)
      .every(a => Math.abs(world.floorAt(position.x + Math.cos(a) * r, position.z + Math.sin(a) * r, position.y + 0.5) - position.y) < 0.12);
    while (radius < 3 + strength * 3 && level(radius + 0.4)) radius += 0.4;
    const spin = rand(0, 6);
    this.scar(crackMap(), 0x17151c, 0.9, 9, radius, position, UP, 0.04, spin);
    this.fx.spawn('lava', this.p.copy(position).setY(position.y + 0.06), { color, from: radius, to: radius, life: 2.6, normal: UP, turn: -spin });
    const ground = position.clone();
    ground.y += 0.15;
    this.fx.spawn('ring', ground, { color: WHITE, edge: color, from: 0.5, to: 8 + strength * 9, life: 0.55, power: 0.9, normal: UP });
    this.fx.spawn('shock', ground, { color, from: 0.5, to: 5 + strength * 4, life: 0.4, power: 0.8 });
    this.fx.spawn('flare', ground, { color, from: 2, to: 5 + strength * 3, life: 0.25 });
    this.burst(position, Math.round(26 + strength * 30), 9 + strength * 15, DUST);
    this.shards(ground, 46, GRAVEL, { speed: 8 * (0.6 + strength), size: 0.38, up: 11 });
    this.sparks(ground, 26, color, { speed: 9, push: new THREE.Vector3(0, 9, 0) });
    this.flash(position, 180, color, 2.5);
  }

  // Dunkle Spur auf einer Fläche
  scar(map, tint, opacity, life, radius, position, normal, lift, spin = rand(0, 6.283)) {
    const mesh = new THREE.Mesh(this.tile, new THREE.MeshBasicMaterial({
      color: tint, map, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    mesh.position.copy(position).addScaledVector(normal, lift);
    mesh.quaternion.setFromUnitVectors(UP, normal);
    mesh.rotateY(spin);
    mesh.scale.setScalar(radius);
    this.scene.add(mesh);
    this.scars.push({ mesh, opacity, life, span: life });
    // Bei Dauerfeuer verschwinden die ältesten Spuren zuerst
    for (let i = 0; i < this.scars.length - 90; i++) this.scars[i].life = 0;
  }

  // Mündungsblitz an der Hand
  muzzle(position, way, color, size = 1) {
    const at = position.clone().addScaledVector(way, 0.35);
    this.fx.spawn('flare', at, { color, from: 0.5 * size, to: 1.15 * size, life: 0.1, power: 0.9 });
    this.fx.spawn('ring', at, { color, from: 0.08, to: 0.75 * size, life: 0.16, power: 0.9, normal: way, velocity: way.clone().multiplyScalar(9) });
    this.sparks(at, Math.round(4 * size), color, { speed: 3, push: way.clone().multiplyScalar(17), size: 0.4, life: 0.2, gravity: 0 });
  }

  // Einschlag eines Pulses: Blitz, Ring auf der Fläche, Funken, Splitter und glühender Brandfleck
  impact({ position, normal, kind, size }, glow) {
    const scale = 0.75 + size * 0.35;
    const at = position.clone().addScaledVector(normal, 0.08);
    this.fx.spawn('flare', at, { color: glow, from: 1.2 * scale, to: 2.6 * scale, life: 0.16 });
    this.fx.spawn('shock', at, { color: glow, from: 0.2, to: 1.5 * scale, life: 0.26, power: 1.1 });
    this.fx.spawn('ring', at, { color: glow, from: 0.2, to: 2.5 * scale, life: 0.34, normal });
    this.sparks(at, Math.round(14 * scale), glow, { speed: 7, push: normal.clone().multiplyScalar(12), size: 0.65, life: 0.42 });
    // Kleine Entladungen kriechen über die Fläche
    if (size > 1.5) for (let i = 0; i < 3; i++) this.arcs.add(at, at.clone().add(this.v.randomDirection().projectOnPlane(normal).setLength(rand(1.2, 2.6))).addScaledVector(normal, 0.15), glow, { jag: 0.7, width: 0.35, life: 0.22, forks: 1 });
    this.flash(at.clone().addScaledVector(normal, 0.8), 90 * scale, glow, 0);
    if (kind === 'water') {
      for (let i = 0; i < 14; i++) {
        this.v.set(rand(-3, 3), rand(5, 13), rand(-3, 3));
        this.particles.add(at, this.v, { color: SPRAY, size: rand(0.5, 1.1), grow: 1.4, life: rand(0.5, 0.9), alpha: 0.6, drag: 1, gravity: 14, shape: PUFF });
      }
      return;
    }
    if (kind !== 'solid') return;
    this.shards(at, 7, GRAVEL, { speed: 5, size: 0.24, life: 0.8, up: 4 });
    this.smoke(at, 3, { speed: 1.4, size: 0.7, life: 0.9, color: DUST, alpha: 0.4, rise: 0.6 });
    this.scar(scorchMap(), 0x0d0b10, 0.92, 8, 1.05 * scale, position, normal, 0.03);
    this.fx.spawn('ember', position.clone().addScaledVector(normal, 0.05), { color: glow, from: 0.95 * scale, to: 0.95 * scale, life: 1.5, normal });
  }

  // Gegnerischer Schuss trifft etwas; am Nano-Schild leuchten die Sechsecke auf
  boltHit(position, color) {
    this.fx.spawn('flare', position, { color, from: 0.6, to: 1.6, life: 0.16 });
    this.sparks(position, 9, color, { speed: 7, size: 0.5, life: 0.35 });
  }

  shieldHit(position, center) {
    const normal = position.clone().sub(center).normalize();
    this.fx.spawn('hexhit', position, { color: 0x9fe6ff, edge: 0x1f7fe0, from: 5.5, to: 6.5, life: 0.6, power: 1.2, normal });
    this.sparks(position, 8, 0x9fe6ff, { speed: 5, push: normal.multiplyScalar(6), size: 0.5, life: 0.35 });
  }

  // Drohne platzt: Feuerball, Druckring, Trümmer und eine Rauchfahne
  boom(position, size = 1) {
    this.fx.spawn('flare', position, { color: 0xffc070, edge: 0xff5a1e, from: 3 * size, to: 8 * size, life: 0.2 });
    this.fx.spawn('fireball', position, { color: 0xffb040, edge: 0xe8380c, from: 0.8 * size, to: 3.6 * size, life: 0.62 });
    this.fx.spawn('ring', position, { color: 0xffd9a0, edge: 0xff6a26, from: 1, to: 9 * size, life: 0.42, power: 0.85, normal: this.v.randomDirection() });
    this.sparks(position, 26, 0xffb04a, { speed: 24 * size, size: 1.1, life: 0.7 });
    this.shards(position, 16, GRAVEL, { speed: 15 * size, size: 0.8, life: 1.1 });
    this.smoke(position, 9, { speed: 4 * size, size: 2 * size, life: 1.4 });
    this.flash(position, 260, 0xffa050);
  }

  // Auto explodiert: Feuerball, Rauch und Splitter
  wreck(position) {
    this.fx.spawn('flare', position, { color: 0xffd08a, edge: 0xff5a1e, from: 4, to: 9, life: 0.22 });
    this.fx.spawn('fireball', position, { color: 0xffb040, edge: 0xe8380c, from: 0.8, to: 4.4, life: 0.8 });
    this.fx.spawn('ring', position, { color: 0xffd9a0, edge: 0xff6a26, from: 1, to: 11, life: 0.5, normal: UP });
    for (let i = 0; i < 16; i++) {
      this.v.randomDirection().multiplyScalar(rand(3, 11)).y += 5;
      this.particles.add(position, this.v, { color: i % 2 ? FIRE : EMBER, size: rand(0.9, 2), grow: 1.5, life: rand(0.35, 0.8), alpha: 0.9, drag: 2.5, shape: PUFF, heat: 0.8 });
    }
    this.sparks(position, 24, 0xffb04a, { speed: 17, size: 1 });
    this.shards(position, 24, GRAVEL, { speed: 13, size: 0.5, life: 1.2 });
    this.smoke(position, 9, { speed: 4, size: 2, life: 1.8, rise: 4 });
    this.flash(position, 320, 0xffa050, 1.5);
  }

  // Blech auf Asphalt oder Wand
  scrape(position, strength) {
    for (let i = 0; i < 5 + strength * 14; i++) {
      this.v.randomDirection().multiplyScalar(rand(2, 9)).y = rand(1, 6);
      this.particles.add(position, this.v, { color: i % 3 ? FIRE : EMBER, size: rand(0.25, 0.6), life: rand(0.25, 0.6), alpha: 1, drag: 1, gravity: 18, shape: STREAK, heat: 1 });
    }
  }

  // Beschädigte Autos qualmen, ausgebrannte brennen eine Weile
  smoulder(dt, cars) {
    for (const car of cars) {
      if (car.state !== 'loose' || car.hp > car.fullHp * 0.5) continue;
      if (Math.random() > dt * (car.burn > 0 ? 34 : 7)) continue;
      this.p.copy(car.pos).add(this.v.set(rand(-1, 1) * car.half.x * 0.6, car.half.y * 0.7, rand(-0.5, 0.5)));
      const flame = car.burn > 2 && Math.random() < 0.45;
      this.v.set(rand(-0.6, 0.6), rand(2.2, 4), rand(-0.6, 0.6));
      this.particles.add(this.p, this.v, flame
        ? { color: Math.random() < 0.5 ? FIRE : EMBER, size: rand(0.6, 1.2), grow: 0.4, life: rand(0.25, 0.55), alpha: 0.9, drag: 0.5, shape: PUFF, heat: 0.8 }
        : { color: SMOKE, size: rand(0.8, 1.4), grow: 1.9, life: rand(1.2, 2.2), alpha: 0.5, drag: 0.5, shape: PUFF });
    }
  }

  // Dampfspur der Raketenstufe
  contrail(dt, player) {
    if (!player.hyper || player.fuse < 0.9) return;
    player.exhaust.getWorldPosition(this.p);
    const origin = this.p.clone();
    const count = Math.min(6, Math.ceil(player.speed * dt / 1.5));
    for (let i = 0; i < count; i++) {
      this.p.copy(origin).addScaledVector(player.velocity, -dt * i / count - 0.008);
      this.v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
      this.particles.add(this.p, this.v, { color: VAPOR, size: 0.5, grow: 2.2, life: rand(0.8, 1.4), alpha: 0.28, drag: 1 });
    }
  }

  // Staubkranz, der flach nach außen schießt
  burst(position, amount, speed, color) {
    for (let i = 0; i < amount; i++) {
      const angle = (i / amount) * Math.PI * 2 + rand(-0.1, 0.1);
      const pace = speed * rand(0.55, 1.1);
      this.p.set(position.x + Math.cos(angle) * 0.7, position.y + rand(0.05, 0.4), position.z + Math.sin(angle) * 0.7);
      this.v.set(Math.cos(angle) * pace, rand(0.5, 3.2), Math.sin(angle) * pace);
      this.particles.add(this.p, this.v, { color, size: rand(1, 2.1), grow: rand(1.6, 3.2), life: rand(0.7, 1.7), alpha: 0.5, drag: 2.7, shape: PUFF, spin: rand(-1, 1) });
    }
  }

  launch(position) {
    const ground = position.clone();
    ground.y += 0.15;
    this.fx.spawn('ring', ground, { color: WHITE, edge: 0xc9ab86, from: 0.5, to: 17, life: 0.55, power: 0.85, normal: UP });
    this.fx.spawn('ring', ground, { color: 0x4fb4ff, from: 0.3, to: 9, life: 0.4, normal: UP });
    this.fx.spawn('shock', ground, { color: WHITE, edge: 0x5f9fd8, from: 0.6, to: 8, life: 0.34, power: 0.6 });
    this.fx.spawn('pillar', ground, { color: 0xbfe2ff, from: 0.6, to: 1, life: 0.4, power: 0.8, stretch: { x: 0.8, y: 12, z: 0.8 } });
    this.burst(position, 60, 24, DUST);
    // Staubsäule, die er hinter sich hochreißt
    for (let i = 0; i < 30; i++) {
      this.p.set(position.x + rand(-0.5, 0.5), position.y + rand(0, 1), position.z + rand(-0.5, 0.5));
      this.v.set(rand(-2, 2), rand(3, 17), rand(-2, 2));
      this.particles.add(this.p, this.v, { color: DUST, size: rand(0.7, 1.5), grow: 1.5, life: rand(0.6, 1.3), alpha: 0.4, drag: 2.2, shape: PUFF });
    }
    this.sparks(position, 34, SPARK, { speed: 13, push: new THREE.Vector3(0, 9, 0), size: 0.8, life: 0.7, gravity: 20 });
    this.flash(position, 200, 0xbfe2ff, 2);
  }

  // Funken, wenn ein Panzerteil einrastet
  clamp(position) {
    for (let i = 0; i < 7; i++) {
      this.v.set(rand(-3, 3), rand(-1, 3), rand(-3, 3));
      this.particles.add(position, this.v, { color: SPARK, size: rand(0.12, 0.3), life: rand(0.2, 0.45), alpha: 1, drag: 2, gravity: 9, shape: STREAK, heat: 1 });
    }
  }

  // Eiskristalle an der Wachstumsfront des Nano-Anzugs
  frost(position, color) {
    this.v.set(rand(-0.6, 0.6), rand(-0.2, 0.9), rand(-0.6, 0.6));
    this.p.copy(position).x += rand(-0.08, 0.08);
    this.particles.add(this.p, this.v, { color, size: rand(0.03, 0.08), life: rand(0.3, 0.7), alpha: 1, drag: 2 });
  }

  // Druckwelle in der Luft. Je größer, desto mehr passiert: ab 30 Metern mit Technikkreis und Entladungen
  nova(position, radius, color) {
    const center = position.clone();
    center.y += 1.1;
    const big = radius >= 30;
    const life = big ? 0.85 : 0.5;
    this.fx.spawn('flare', center, { color, from: radius * 0.05 + 1, to: Math.min(16, radius * 0.45 + 1.5), life: 0.3 });
    this.fx.spawn('shock', center, { color, from: 0.6, to: radius, life, power: 1.1 });
    this.fx.spawn('ring', center, { color: WHITE, edge: color, from: 0.6, to: radius, life: life * 1.1, normal: UP });
    this.flash(center, big ? 420 : 160, color, 0);
    if (!big) { this.sparks(center, 14, color, { speed: radius * 1.6, size: 0.7, life: 0.4, gravity: 4 }); return; }
    this.fx.spawn('shock', center, { color: WHITE, edge: color, from: 0.4, to: radius * 0.62, life: 0.75, power: 0.7, delay: 0.09 });
    this.fx.spawn('ring', center, { color, from: 0.4, to: radius * 0.7, life: 0.8, power: 0.8, delay: 0.12, normal: this.v.set(0.35, 1, 0.1) });
    this.fx.spawn('ring', center, { color, from: 0.4, to: radius * 0.7, life: 0.8, power: 0.8, delay: 0.16, normal: this.v.set(-0.3, 1, -0.25) });
    this.fx.spawn('glyph', center, { color, from: 2, to: 13, life: 0.95, power: 0.95, normal: UP, spin: 1.6 });
    for (let i = 0; i < 9; i++) {
      const angle = i / 9 * Math.PI * 2 + rand(-0.2, 0.2);
      this.v.set(Math.cos(angle), rand(-0.35, 0.35), Math.sin(angle)).multiplyScalar(rand(14, 26));
      this.arcs.add(center, center.clone().add(this.v), color, { jag: 5, width: 0.8, life: rand(0.25, 0.42), forks: 3 });
    }
    this.sparks(center, 70, color, { speed: 46, size: 1.3, life: 0.8, gravity: 5 });
    this.motes(center, color, 40, { spread: 3, rise: 3, size: 0.35, life: 1.1, shape: HEX });
  }

  // Nachbilder, Ringe und Leuchtspuren beim Sprungschub
  dash(player, direction, color) {
    const center = player.position.clone();
    center.y += 1.05;
    for (let i = 0; i < 4; i++) this.ghosts.add(player, color, { life: 0.4 + i * 0.09, power: 0.85 - i * 0.12, delay: i * 0.035 });
    for (let i = 0; i < 4; i++) {
      this.fx.spawn('ring', center.clone().addScaledVector(direction, 2 + i * 5), { color, from: 0.6, to: 4.6 - i * 0.7, life: 0.42, power: 0.95, normal: direction, delay: i * 0.03 });
    }
    this.fx.spawn('flare', center, { color, from: 1.5, to: 5, life: 0.2 });
    this.sparks(center, 34, color, { speed: 5, push: direction.clone().multiplyScalar(-42), size: 1.2, life: 0.45, gravity: 0 });
    this.flash(center, 220, color, 0);
  }

  // Figur löst sich auf und setzt sich am Ziel wieder zusammen
  phaseOut(player, color) {
    const at = player.position.clone();
    at.y += 1.05;
    this.ghosts.add(player, color, { life: 0.85, power: 1.1 });
    this.fx.spawn('ring', at, { color, from: 2.6, to: 0.1, life: 0.3, normal: UP, ease: 1 });
    this.fx.spawn('glyph', at, { color, from: 1.9, to: 1.3, life: 0.6, normal: this.v.set(Math.sin(player.heading), 0, Math.cos(player.heading)), spin: 3 });
    this.motes(at, color, 34, { spread: 0.8, rise: 4, size: 0.24, life: 0.9, shape: HEX });
  }

  phaseIn(player, color, from) {
    const at = player.position.clone();
    at.y += 1.05;
    for (let i = 0; i < 3; i++) this.arcs.add(from, at, color, { jag: i ? 1.6 : 0, width: i ? 0.45 : 1.1, life: 0.4, forks: i ? 2 : 0 });
    this.ghosts.add(player, color, { life: 0.45, power: 0.9 });
    this.fx.spawn('shock', at, { color, from: 0.4, to: 2, life: 0.3, power: 0.7 });
    this.fx.spawn('flare', at, { color, from: 2.5, to: 0.5, life: 0.25, ease: 1 });
    this.fx.spawn('ring', at, { color, from: 0.3, to: 3.4, life: 0.4, normal: UP });
    this.motes(at, color, 22, { spread: 1, rise: 3, size: 0.2, shape: HEX });
    this.flash(at, 160, color, 0);
  }

  // Einschlag eines Kettenblitzes
  zap(position, color) {
    this.fx.spawn('flare', position, { color, from: 2, to: 5.5, life: 0.22 });
    this.fx.spawn('shock', position, { color, from: 0.5, to: 3.4, life: 0.35 });
    for (let i = 0; i < 3; i++) this.arcs.add(position, position.clone().add(this.v.randomDirection().multiplyScalar(rand(2, 4))), color, { jag: 1.4, width: 0.35, life: 0.3, forks: 1 });
    this.sparks(position, 14, color, { speed: 13, size: 0.9 });
    this.flash(position, 200, color, 0);
  }

  // Glut und Rauch hinter dem Meteorsturz
  blaze(dt, position) {
    for (this.fire += dt * 110; this.fire >= 1; this.fire--) {
      this.p.set(position.x + rand(-0.9, 0.9), position.y + rand(0.5, 4), position.z + rand(-0.9, 0.9));
      this.v.set(rand(-3, 3), rand(4, 18), rand(-3, 3));
      const dice = Math.random();
      this.particles.add(this.p, this.v, dice < 0.45
        ? { color: FIRE, size: rand(0.5, 1), life: rand(0.3, 0.7), alpha: 1, drag: 1, gravity: 0, shape: STREAK, heat: 1 }
        : dice < 0.75 ? { color: EMBER, size: rand(0.8, 1.7), grow: 1, life: rand(0.25, 0.5), alpha: 0.85, drag: 2, shape: PUFF, heat: 0.8 }
          : { color: SMOKE, size: rand(1, 1.8), grow: 2.4, life: rand(0.8, 1.6), alpha: 0.45, drag: 1.5, shape: PUFF });
    }
  }

  // Meteor schlägt ein: Krater, Feuerring und Lichtsäule
  crater(position, radius) {
    const ground = position.clone();
    ground.y += 0.2;
    const hot = { color: 0xffb347, edge: 0xe8380c };
    this.fx.spawn('fireball', ground, { ...hot, from: 1, to: 5, life: 0.5 });
    this.fx.spawn('ring', ground, { ...hot, from: 1, to: radius, life: 0.85, power: 1.1, normal: UP });
    this.fx.spawn('ring', ground, { color: WHITE, edge: 0xff8a3a, from: 0.5, to: radius * 0.55, life: 0.6, delay: 0.08, normal: UP });
    this.fx.spawn('shock', ground, { ...hot, from: 1, to: radius * 0.6, life: 0.55 });
    this.fx.spawn('pillar', ground, { ...hot, from: 0.7, to: 1.2, life: 0.75, stretch: { x: 2.2, y: 34, z: 2.2 } });
    this.sparks(ground, 60, 0xffa640, { speed: 20, push: new THREE.Vector3(0, 20, 0), size: 1.3, life: 1 });
    this.shards(ground, 44, GRAVEL, { speed: 17, size: 0.55, life: 1.4, up: 16 });
    this.smoke(ground, 10, { speed: 11, size: 2, life: 1.8, rise: 2, alpha: 0.4 });
    this.flash(ground, 300, 0xff9a40, 4);
  }

  // Zeit wird langsamer oder bleibt stehen
  timewarp(position, radius) {
    const center = position.clone();
    center.y += 1.1;
    const cold = { color: 0xbfe4ff, edge: 0x2a6fd6 };
    this.fx.spawn('shock', center, { ...cold, from: 0.5, to: radius, life: 1, ease: 2 });
    this.fx.spawn('flare', center, { ...cold, from: 5, to: 1, life: 0.35, ease: 1 });
    for (let i = 0; i < 3; i++) this.fx.spawn('ring', center, { ...cold, from: 0.5, to: radius * (0.5 + i * 0.2), life: 0.9, power: 0.8, delay: i * 0.13, normal: UP });
    this.motes(center, 0xbfe4ff, 50, { spread: 7, rise: 0.4, size: 0.2, life: 2.2 });
    this.flash(center, 300, 0x9fdcff, 0);
  }

  land(position, strength) {
    this.burst(position, Math.round(8 + strength * 32), 5 + strength * 12, DUST);
    if (strength < 0.4) return;
    this.fx.spawn('ring', this.p.copy(position).setY(position.y + 0.15), { color: WHITE, edge: 0xc9ab86, from: 0.5, to: 4 + strength * 5, life: 0.4, power: 0.6 * strength, normal: UP });
  }

  sonic(position, velocity) {
    const at = position.clone();
    at.y += 1.1;
    this.fx.spawn('ring', at, { color: WHITE, edge: 0xbcd4ea, from: 0.8, to: 13, life: 0.5, power: 0.75, normal: velocity });
    // Dampfkegel fliegt ein Stück mit
    this.fx.spawn('vapor', at, { color: WHITE, edge: 0xc4d6ea, from: 1.2, to: 4.4, life: 0.42, power: 0.8, normal: velocity, velocity: velocity.clone().multiplyScalar(0.9) });
    const side = new THREE.Vector3().crossVectors(velocity, UP).normalize();
    const up = new THREE.Vector3().crossVectors(side, velocity).normalize();
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2;
      this.v.copy(side).multiplyScalar(Math.cos(angle) * 15).addScaledVector(up, Math.sin(angle) * 15).addScaledVector(velocity, 0.25);
      this.particles.add(at, this.v, { color: VAPOR, size: 0.8, grow: 3, life: rand(0.4, 0.8), alpha: 0.35, drag: 2.5, shape: PUFF });
    }
  }

  // Abwind der Düsen: wirbelt nah am Boden Staub und über Wasser Gischt auf
  downwash(dt, player, world) {
    const pos = player.position;
    const water = world.isWater(pos.x, pos.z) && world.floorAt(pos.x, pos.z, pos.y) < 2;
    const surface = water ? 0.05 : world.floorAt(pos.x, pos.z, pos.y);
    const gap = pos.y - surface;
    if (!player.flying || gap > 7) return;
    const force = 1 - gap / 7;
    this.wash += dt * force * (55 + player.speed * 1.4);
    while (this.wash >= 1) {
      this.wash -= 1;
      const angle = rand(0, Math.PI * 2);
      const pace = rand(3, 8) * (0.5 + force);
      this.p.set(pos.x + Math.cos(angle) * rand(0.2, 1.3), surface + 0.15, pos.z + Math.sin(angle) * rand(0.2, 1.3));
      this.v.set(Math.cos(angle) * pace, water ? rand(1.5, 5) : rand(0.3, 1.5), Math.sin(angle) * pace)
        .addScaledVector(player.velocity, water ? 0.18 : 0.05);
      this.particles.add(this.p, this.v, water
        ? { color: SPRAY, size: rand(0.25, 0.7), grow: 1.4, life: rand(0.4, 0.9), alpha: 0.55, drag: 1.4, gravity: 7 }
        : { color: DUST, size: rand(0.6, 1.2), grow: 2, life: rand(0.5, 1.1), alpha: 0.26 * force + 0.06, drag: 2, shape: PUFF });
    }
  }

  update(dt, player, world, camera, viewHeight) {
    CLOCK.value = (CLOCK.value + dt) % 600;
    this.downwash(dt, player, world);
    this.contrail(dt, player);
    this.scars = this.scars.filter(scar => {
      scar.life -= dt;
      scar.mesh.material.opacity = scar.opacity * THREE.MathUtils.clamp(scar.life / scar.span * 1.6, 0, 1);
      if (scar.life > 0) return true;
      this.scene.remove(scar.mesh);
      scar.mesh.material.dispose();
      return false;
    });
    this.particles.material.uniforms.scale.value = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    this.particles.update(dt);

    this.fx.update(dt);
    this.arcs.update(dt);
    this.ghosts.update(dt);
    this.light.intensity = THREE.MathUtils.damp(this.light.intensity, 0, 9, dt);

    const strength = player.flying ? THREE.MathUtils.smoothstep(player.speed, 24, 60) * 0.6 : 0;
    player.group.updateMatrixWorld(true);
    this.trails.forEach((trail, i) => trail.update(dt, player.arms[i].elbow.localToWorld(this.p.set(0, -0.4, 0)), strength, camera));
  }
}
