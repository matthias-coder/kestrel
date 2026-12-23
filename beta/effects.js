// effects.js – Druckwellen, Staub, Gischt und Kondensstreifen
import * as THREE from 'three';

const MAX_PARTICLES = 900;
const TRAIL_POINTS = 46;
const DUST = new THREE.Color(0xc9ab86);
const SPRAY = new THREE.Color(0xdcecf2);
const VAPOR = new THREE.Color(0xffffff);
const SPARK = new THREE.Color(0xe2ff8a);
const GRAVEL = new THREE.Color(0x4b4850);
const FIRE = new THREE.Color(0xffc45e);
const EMBER = new THREE.Color(0xff6a26);
const SMOKE = new THREE.Color(0x26242a);
const rand = (a, b) => a + Math.random() * (b - a);

// Gezackte Risse, die sich vom Einschlag aus verzweigen
function crackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineJoin = 'round';
  const crack = (x, y, angle, length, width) => {
    while (length > 0 && width > 0.5) {
      const part = rand(9, 24);
      angle += rand(-0.5, 0.5);
      const nx = x + Math.cos(angle) * part;
      const ny = y + Math.sin(angle) * part;
      if (Math.hypot(nx - 256, ny - 256) > 246) return;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      [x, y] = [nx, ny];
      length -= part;
      width *= 0.92;
      if (Math.random() < 0.28) crack(x, y, angle + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.1), length * 0.55, width * 0.65);
    }
  };
  for (let i = 0; i < 13; i++) crack(256, 256, i / 13 * Math.PI * 2 + rand(-0.15, 0.15), rand(150, 250), rand(3, 5.5));
  // Zersprungene Mitte
  for (const r of [26, 52]) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 11; i++) ctx.lineTo(256 + Math.cos(i / 11 * 6.283) * r * rand(0.8, 1.2), 256 + Math.sin(i / 11 * 6.283) * r * rand(0.8, 1.2));
    ctx.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

class Particles {
  constructor(scene) {
    this.items = Array.from({ length: MAX_PARTICLES }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.next = 0;
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
    this.tint = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('tint', this.tint);
    geometry.setAttribute('size', this.size);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { scale: { value: 600 } },
      vertexShader: `
        attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vTint;
        void main() {
          vTint = tint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec4 vTint;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = vTint.a * smoothstep(1.0, 0.15, d);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTint.rgb, a);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  add(position, velocity, { color, size, grow = 0, life, alpha = 0.5, drag = 2, gravity = 0 }) {
    const item = this.items[this.next];
    this.next = (this.next + 1) % MAX_PARTICLES;
    item.p.copy(position);
    item.v.copy(velocity);
    Object.assign(item, { color, size, grow, life, span: life, alpha, drag, gravity });
  }

  update(dt) {
    this.items.forEach((item, i) => {
      if (item.life > 0) {
        item.life -= dt;
        item.v.multiplyScalar(Math.exp(-item.drag * dt));
        item.v.y -= item.gravity * dt;
        item.p.addScaledVector(item.v, dt);
        item.size += item.grow * dt;
        const left = Math.max(0, item.life / item.span);
        this.position.setXYZ(i, item.p.x, item.p.y, item.p.z);
        this.tint.setXYZW(i, item.color.r, item.color.g, item.color.b, item.alpha * left);
        this.size.setX(i, left > 0 ? item.size : 0);
      } else {
        this.size.setX(i, 0);
        this.tint.setW(i, 0);
      }
    });
    this.position.needsUpdate = this.tint.needsUpdate = this.size.needsUpdate = true;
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

// Ring, der nach innen weich ausläuft und außen eine klare Front hat
function softRing() {
  const geometry = new THREE.RingGeometry(0.55, 1, 72, 8);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 4).fill(1);
  for (let i = 0; i < pos.count; i++) {
    const t = (Math.hypot(pos.getX(i), pos.getY(i)) - 0.55) / 0.45;
    colors[i * 4 + 3] = t ** 2.5 * THREE.MathUtils.smoothstep(1 - t, 0, 0.12);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geometry;
}

// Brandfleck mit ausgefranstem Rand
function scorchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const angle = rand(0, 6.283);
    const far = Math.random() ** 1.7 * 46;
    const r = rand(4, 17) * (1 - far / 70);
    const x = 64 + Math.cos(angle) * far;
    const y = 64 + Math.sin(angle) * far;
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgb(255 255 255 / .5)');
    spot.addColorStop(1, 'rgb(255 255 255 / 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = new Particles(scene);
    this.trails = [new Trail(scene), new Trail(scene)];
    this.waves = [];
    this.scars = [];
    this.cracks = crackTexture();
    this.scorch = scorchTexture();
    this.tile = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.light = new THREE.PointLight(0xe6ff9a, 0, 45, 1.6);
    scene.add(this.light);
    this.ring = softRing();
    this.dome = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    this.sphere = new THREE.SphereGeometry(1, 40, 24);
    this.cone = new THREE.CylinderGeometry(0.25, 1, 0.9, 40, 1, true).rotateX(Math.PI / 2);
    this.p = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.wash = 0;
  }

  reset() {
    this.trails.forEach(t => t.reset());
    for (const scar of this.scars) scar.life = 0;
  }

  // Faustlandung: aufgerissener Boden, Druckwelle und Brocken
  hero(position, strength, color, world) {
    // Risse enden an Dachkanten und Ufern
    let radius = 1.2;
    const level = r => Array.from({ length: 12 }, (_, i) => i / 12 * Math.PI * 2)
      .every(a => Math.abs(world.floorAt(position.x + Math.cos(a) * r, position.z + Math.sin(a) * r, position.y + 0.5) - position.y) < 0.12);
    while (radius < 3 + strength * 3 && level(radius + 0.4)) radius += 0.4;
    const spin = rand(0, 6);
    for (const [tint, opacity, life, height] of [[0x17151c, 0.9, 9, 0.04], [color, 0.55, 1.1, 0.05]]) {
      const mesh = new THREE.Mesh(this.tile, new THREE.MeshBasicMaterial({
        color: tint, map: this.cracks, transparent: true, opacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      mesh.position.copy(position).y += height;
      mesh.rotation.y = spin;
      mesh.scale.setScalar(radius);
      this.scene.add(mesh);
      this.scars.push({ mesh, opacity, life, span: life });
    }
    const ground = position.clone();
    ground.y += 0.12;
    this.wave(this.ring, 0xffffff, 0.8, 0.5, 8 + strength * 9, 0.5, ground).rotation.x = -Math.PI / 2;
    this.wave(this.dome, 0xffffff, 0.16, 0.5, 5 + strength * 3, 0.3, ground);
    this.burst(position, Math.round(40 + strength * 50), 9 + strength * 15, DUST);
    for (let i = 0; i < 40; i++) {
      this.p.copy(position).y += 0.1;
      const angle = rand(0, 6.283);
      const pace = rand(2, 9) * (0.6 + strength);
      this.v.set(Math.cos(angle) * pace, rand(4, 12), Math.sin(angle) * pace);
      this.particles.add(this.p, this.v, { color: GRAVEL, size: rand(0.1, 0.34), life: rand(0.7, 1.3), alpha: 1, drag: 0.5, gravity: 24 });
    }
    this.light.position.copy(position).y += 1.2;
    this.light.intensity = 300;
  }

  // Einschlag eines Pulses: Blitz, Ring auf der Fläche, Funken, Splitter und Brandfleck
  impact({ position, normal, kind, size }, glow) {
    const color = new THREE.Color(glow);
    const scale = 0.75 + size * 0.35;
    const at = position.clone().addScaledVector(normal, 0.05);
    this.wave(this.sphere, 0xffffff, 0.95, 0.15, 0.75 * scale, 0.13, at);
    this.wave(this.sphere, color, 0.5, 0.2, 1.5 * scale, 0.24, at);
    this.wave(this.ring, color, 0.95, 0.2, 2.8 * scale, 0.34, at).lookAt(at.clone().add(normal));
    const spray = (amount, options, push, spread) => {
      for (let i = 0; i < amount; i++) {
        this.v.randomDirection().multiplyScalar(rand(0.3, 1) * spread).addScaledVector(normal, rand(0.3, 1) * push);
        this.particles.add(at, this.v, options());
      }
    };
    spray(Math.round(12 * scale), () => ({ color: Math.random() < 0.4 ? VAPOR : color, size: rand(0.1, 0.24), life: rand(0.2, 0.55), alpha: 1, drag: 1.5, gravity: 16 }), 10, 7);
    if (this.light.intensity < 90) {
      this.light.position.copy(at).addScaledVector(normal, 0.8);
      this.light.intensity = 90 * scale;
    }
    if (kind === 'water') {
      spray(12, () => ({ color: SPRAY, size: rand(0.3, 0.8), grow: 1.2, life: rand(0.5, 0.9), alpha: 0.6, drag: 1, gravity: 14 }), 11, 3);
      return;
    }
    if (kind !== 'solid') return;
    spray(6, () => ({ color: GRAVEL, size: rand(0.1, 0.26), life: rand(0.5, 1), alpha: 1, drag: 0.6, gravity: 22 }), 6, 4);
    spray(4, () => ({ color: DUST, size: rand(0.5, 0.9), grow: 1.8, life: rand(0.5, 1), alpha: 0.35, drag: 2.5 }), 2.5, 1.2);
    for (const [tint, opacity, life, radius, lift] of [[0x120f16, 0.9, 8, 1, 0.03], [color, 1, 0.7, 0.6, 0.045]]) {
      const mesh = new THREE.Mesh(this.tile, new THREE.MeshBasicMaterial({
        color: tint, map: this.scorch, transparent: true, opacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      mesh.position.copy(position).addScaledVector(normal, lift);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      mesh.rotateY(rand(0, 6.283));
      mesh.scale.setScalar(radius * scale);
      this.scene.add(mesh);
      this.scars.push({ mesh, opacity, life, span: life });
    }
    // Bei Dauerfeuer verschwinden die ältesten Spuren zuerst
    for (let i = 0; i < this.scars.length - 90; i++) this.scars[i].life = 0;
  }

  // Auto explodiert: Feuerball, Rauch und Splitter
  wreck(position) {
    this.wave(this.sphere, 0xffd08a, 0.95, 0.4, 3.6, 0.22, position);
    this.wave(this.sphere, 0xff7a2e, 0.6, 0.6, 5.2, 0.38, position);
    for (let i = 0; i < 46; i++) {
      this.v.randomDirection().multiplyScalar(rand(4, 15)).y += 5;
      const hot = i < 22;
      this.particles.add(position, this.v, hot
        ? { color: i % 2 ? FIRE : EMBER, size: rand(0.5, 1.3), grow: 1.5, life: rand(0.35, 0.8), alpha: 0.95, drag: 2.5 }
        : { color: GRAVEL, size: rand(0.12, 0.34), life: rand(0.8, 1.5), alpha: 1, drag: 0.5, gravity: 22 });
    }
    this.light.position.copy(position).y += 1.5;
    this.light.intensity = 320;
  }

  // Blech auf Asphalt oder Wand
  scrape(position, strength) {
    for (let i = 0; i < 5 + strength * 14; i++) {
      this.v.randomDirection().multiplyScalar(rand(2, 9)).y = rand(1, 6);
      this.particles.add(position, this.v, { color: i % 3 ? EMBER : GRAVEL, size: rand(0.08, 0.2), life: rand(0.25, 0.6), alpha: 1, drag: 1, gravity: 18 });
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
        ? { color: Math.random() < 0.5 ? FIRE : EMBER, size: rand(0.4, 0.9), grow: 0.4, life: rand(0.25, 0.55), alpha: 0.9, drag: 0.5 }
        : { color: SMOKE, size: rand(0.6, 1.1), grow: 1.9, life: rand(1.2, 2.2), alpha: 0.5, drag: 0.5 });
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

  wave(geometry, color, opacity, from, to, life, position) {
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      vertexColors: geometry.hasAttribute('color'),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.scale.setScalar(from);
    this.scene.add(mesh);
    this.waves.push({ mesh, opacity, from, to, life, span: life });
    return mesh;
  }

  // Staubkranz, der flach nach außen schießt
  burst(position, amount, speed, color) {
    for (let i = 0; i < amount; i++) {
      const angle = (i / amount) * Math.PI * 2 + rand(-0.1, 0.1);
      const pace = speed * rand(0.55, 1.1);
      this.p.set(position.x + Math.cos(angle) * 0.7, position.y + rand(0.05, 0.4), position.z + Math.sin(angle) * 0.7);
      this.v.set(Math.cos(angle) * pace, rand(0.5, 3.2), Math.sin(angle) * pace);
      this.particles.add(this.p, this.v, { color, size: rand(0.8, 1.7), grow: rand(1.6, 3.2), life: rand(0.7, 1.7), alpha: 0.5, drag: 2.7 });
    }
  }

  launch(position) {
    const ground = this.p.copy(position).setY(position.y + 0.12).clone();
    this.wave(this.ring, 0xffffff, 0.85, 0.5, 17, 0.55, ground).rotation.x = -Math.PI / 2;
    this.wave(this.ring, 0xd2ff4a, 0.6, 0.3, 9, 0.4, ground).rotation.x = -Math.PI / 2;
    this.wave(this.dome, 0xffffff, 0.22, 0.6, 8, 0.32, ground);
    this.burst(position, 90, 24, DUST);
    // Staubsäule, die er hinter sich hochreißt
    for (let i = 0; i < 36; i++) {
      this.p.set(position.x + rand(-0.5, 0.5), position.y + rand(0, 1), position.z + rand(-0.5, 0.5));
      this.v.set(rand(-2, 2), rand(3, 17), rand(-2, 2));
      this.particles.add(this.p, this.v, { color: DUST, size: rand(0.5, 1.2), grow: 1.5, life: rand(0.6, 1.3), alpha: 0.4, drag: 2.2 });
    }
    for (let i = 0; i < 30; i++) {
      this.p.copy(position);
      this.v.set(rand(-13, 13), rand(3, 13), rand(-13, 13));
      this.particles.add(this.p, this.v, { color: SPARK, size: rand(0.12, 0.26), life: rand(0.3, 0.8), alpha: 1, drag: 1, gravity: 20 });
    }
    this.light.position.copy(position).y += 1.2;
    this.light.intensity = 420;
  }

  // Funken, wenn ein Panzerteil einrastet
  clamp(position) {
    for (let i = 0; i < 7; i++) {
      this.v.set(rand(-3, 3), rand(-1, 3), rand(-3, 3));
      this.particles.add(position, this.v, { color: SPARK, size: rand(0.04, 0.1), life: rand(0.2, 0.45), alpha: 1, drag: 2, gravity: 9 });
    }
  }

  spark(position) {
    this.v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
    this.particles.add(position, this.v, { color: SPARK, size: 0.5, grow: -0.6, life: 0.4, alpha: 0.8, drag: 1 });
  }

  // Eiskristalle an der Wachstumsfront des Nano-Anzugs
  frost(position, color) {
    this.v.set(rand(-0.6, 0.6), rand(-0.2, 0.9), rand(-0.6, 0.6));
    this.p.copy(position).x += rand(-0.08, 0.08);
    this.particles.add(this.p, this.v, { color, size: rand(0.03, 0.08), life: rand(0.3, 0.7), alpha: 1, drag: 2 });
  }

  nova(position, radius, color) {
    const center = position.clone();
    center.y += 1.1;
    this.wave(this.sphere, color, 0.4, 1, radius, 0.6, center);
    this.wave(this.ring, 0xffffff, 0.9, 1, radius, 0.7, center).rotation.x = -Math.PI / 2;
    this.light.position.copy(center);
    this.light.intensity = 420;
  }

  land(position, strength) {
    this.burst(position, Math.round(12 + strength * 50), 5 + strength * 12, DUST);
    if (strength < 0.4) return;
    const ground = this.p.copy(position).setY(position.y + 0.12).clone();
    this.wave(this.ring, 0xffffff, 0.5 * strength, 0.5, 4 + strength * 5, 0.4, ground).rotation.x = -Math.PI / 2;
  }

  sonic(position, velocity) {
    const at = position.clone();
    at.y += 1.1;
    const target = at.clone().add(velocity);
    this.wave(this.ring, 0xffffff, 0.8, 0.8, 13, 0.5, at).lookAt(target);
    // Dampfkegel fliegt ein Stück mit
    const cone = this.wave(this.cone, 0xffffff, 0.45, 1.2, 4.2, 0.38, at);
    cone.lookAt(target);
    cone.rotateY(Math.PI);
    this.waves.at(-1).velocity = velocity.clone().multiplyScalar(0.9);
    const side = new THREE.Vector3().crossVectors(velocity, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, velocity).normalize();
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      this.v.copy(side).multiplyScalar(Math.cos(angle) * 15).addScaledVector(up, Math.sin(angle) * 15).addScaledVector(velocity, 0.25);
      this.particles.add(at, this.v, { color: VAPOR, size: 0.6, grow: 3, life: rand(0.4, 0.8), alpha: 0.35, drag: 2.5 });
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
        : { color: DUST, size: rand(0.5, 1), grow: 2, life: rand(0.5, 1.1), alpha: 0.26 * force + 0.06, drag: 2 });
    }
  }

  update(dt, player, world, camera, viewHeight) {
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

    this.waves = this.waves.filter(wave => {
      wave.life -= dt;
      if (wave.life <= 0) {
        this.scene.remove(wave.mesh);
        wave.mesh.material.dispose();
        return false;
      }
      const t = 1 - wave.life / wave.span;
      wave.mesh.scale.setScalar(THREE.MathUtils.lerp(wave.from, wave.to, 1 - (1 - t) ** 3));
      wave.mesh.material.opacity = wave.opacity * (1 - t) ** 1.5;
      if (wave.velocity) wave.mesh.position.addScaledVector(wave.velocity, dt);
      return true;
    });
    this.light.intensity = THREE.MathUtils.damp(this.light.intensity, 0, 9, dt);

    const strength = player.flying ? THREE.MathUtils.smoothstep(player.speed, 24, 60) * 0.6 : 0;
    player.group.updateMatrixWorld(true);
    this.trails.forEach((trail, i) => trail.update(dt, player.arms[i].elbow.localToWorld(this.p.set(0, -0.4, 0)), strength, camera));
  }
}
