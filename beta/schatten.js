// schatten.js – was Void in die Welt stellt: Ranken, Bodenschatten, die Kuppel der Ewigen Nacht. Dazu Sentrys Sonnenkugel
import * as THREE from 'three';
import { CLOCK, energy, looks, paint } from './fx.js';

const { clamp, damp } = THREE.MathUtils;

// ---------- Ranken: ein Schlauch entlang einer Kurve, die sich im Shader windet ----------

const hose = new THREE.CylinderGeometry(1, 1, 1, 8, 34, true).translate(0, 0.5, 0);
const vine = () => new THREE.ShaderMaterial({
  uniforms: {
    clock: CLOCK, a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, tint: { value: new THREE.Color(0x8f6bff) },
    grow: { value: 0 }, wide: { value: 0.3 }, wave: { value: 1 }, seed: { value: 0 }, flow: { value: 0 },
  },
  vertexShader: `
    uniform vec3 a, b, c; uniform float grow, wide, wave, seed, clock, flow; varying vec3 vN, vEye; varying float vT;
    vec3 spine(float t) {
      vec3 p = mix(mix(a, c, t), mix(c, b, t), t);
      float loose = wave * (flow > 0.5 ? sin(3.14159 * t) : t);
      return p + loose * vec3(sin(t * 9.0 + clock * 2.3 + seed), 0.45 * sin(t * 7.0 - clock * 1.7 + seed * 2.0), cos(t * 8.0 + clock * 2.0 + seed * 3.0));
    }
    void main() {
      float t = position.y * grow;
      vec3 p = spine(t);
      vec3 d = normalize(spine(t + 0.01) - p);
      vec3 s = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 u = cross(s, d);
      float thick = flow > 0.5 ? wide * (0.7 + 0.45 * sin(t * 34.0 + clock * 26.0 + seed)) : wide * (1.0 - 0.94 * position.y) * (1.0 + 0.2 * sin(t * 46.0 + seed * 5.0));
      vec3 n = s * position.x + u * position.z;
      vec4 mv = viewMatrix * vec4(p + n * thick, 1.0);
      vN = mat3(viewMatrix) * n; vEye = -mv.xyz; vT = t;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform vec3 tint; uniform float clock, flow, seed; varying vec3 vN, vEye; varying float vT;
    void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vEye))), 2.6);
      float beat = flow > 0.5 ? pow(0.5 + 0.5 * sin(vT * 34.0 + clock * 26.0 + seed), 5.0) : pow(0.5 + 0.5 * sin(vT * 20.0 - clock * 5.0 + seed), 10.0) * 0.35;
      gl_FragColor = vec4(tint * (rim * 0.75 + beat * 0.55 * (0.3 + rim)), 1.0);
      #include <colorspace_fragment>
    }`,
});

export class Tendrils {
  constructor(scene, count = 64) {
    this.items = Array.from({ length: count }, () => {
      const mesh = new THREE.Mesh(hose, vine());
      mesh.frustumCulled = mesh.visible = false;
      scene.add(mesh);
      return { mesh, u: mesh.material.uniforms, life: 0 };
    });
  }

  // to darf eine Funktion sein, dann folgt die Spitze. rise = Sekunden zum Wachsen
  add(from, to, { wide = 0.35, wave = 1.2, life = 3, rise = 0.35, bend = 0.4, flow = false, delay = 0 } = {}) {
    const item = this.items.find(i => i.life <= 0);
    if (!item) return null;
    const { u } = item;
    const goal = typeof to === 'function' ? to() : to;
    const start = typeof from === 'function' ? from() : from;
    u.a.value.copy(start);
    u.b.value.copy(goal);
    const long = start.distanceTo(goal);
    item.kink = new THREE.Vector3().randomDirection().multiplyScalar(long * bend);
    if (!flow) item.kink.y = Math.abs(item.kink.y);
    Object.assign(item, { from, to, life, span: life, rise, delay, wide });
    u.wave.value = wave;
    u.seed.value = Math.random() * 6;
    u.flow.value = flow ? 1 : 0;
    this.pose(item);
    return item;
  }

  pose(item) {
    const { u, mesh } = item;
    if (typeof item.to === 'function') u.b.value.copy(item.to());
    if (typeof item.from === 'function') u.a.value.copy(item.from());
    u.c.value.lerpVectors(u.a.value, u.b.value, 0.5).add(item.kink);
    const age = item.span - item.life;
    const up = clamp(age / item.rise, 0, 1);
    u.grow.value = Math.max(0.001, 1 - (1 - up) ** 3);
    u.wide.value = item.wide * clamp(item.life / 0.35, 0, 1);
    mesh.visible = item.life > 0 && item.delay <= 0;
  }

  update(dt) {
    for (const item of this.items) {
      if (item.life <= 0) continue;
      if (item.delay > 0) item.delay -= dt;
      else item.life -= dt;
      this.pose(item);
    }
  }

  clear() { for (const item of this.items) { item.life = 0; item.mesh.visible = false; } }
}

// ---------- Bodenschatten: ein Loch aus Schwärze mit ausgefranstem Rand ----------

export class Pool {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), energy(`
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `varying vec2 vP;
      void main() {
        float d = length(vP);
        float n = tex(vP * 0.8 + clock * 0.02).r;
        float vein = tex(vP * 1.7 - clock * 0.05).g;
        float body = smoothstep(1.0, 0.72, d + (n - 0.5) * 0.55);
        float edge = smoothstep(0.0, 0.5, body) * smoothstep(1.0, 0.5, body);
        emit(tint, (edge * 0.6 + pow(vein, 1.6) * 0.5 * body) * power, body * power * 0.86);
      }`, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    this.mesh.visible = false;
    this.life = 0;
    scene.add(this.mesh);
  }

  show(at, radius, life, color) {
    this.mesh.position.copy(at).y += 0.12;
    this.radius = radius;
    this.life = this.span = life;
    paint(this.mesh.material, color);
  }

  update(dt) {
    this.life = Math.max(0, this.life - dt);
    this.mesh.visible = this.life > 0;
    if (!this.life) return;
    this.mesh.scale.setScalar(this.radius * (1 - (1 - clamp((this.span - this.life) / 0.7, 0, 1)) ** 3));
    this.mesh.material.uniforms.power.value = clamp(this.life / 0.7, 0, 1);
  }
}

// ---------- Griff: Voids Linksklick ----------

const CRACK = 16; // höher über dem Boden reißt die Luft unter dem Ziel auf
const NIGHT = new THREE.Color(0x050309);
const around = (p, r, y) => { const a = Math.random() * Math.PI * 2; return new THREE.Vector3(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r); };

export class Grips {
  constructor(scene, hero) {
    this.hero = hero;
    this.pools = Array.from({ length: 5 }, () => new Pool(scene));
    this.list = [];
  }

  holds(target) { return this.list.some(g => g.target === target); }

  hole(at, radius, life) {
    const pool = this.pools.reduce((a, b) => (b.life < a.life ? b : a));
    pool.show(at, radius, life, this.hero.spec.glow);
    this.hero.effects.smoke(at, 10, { speed: 8, size: 1.5, life: 0.9, color: NIGHT, alpha: 0.95, rise: 1 });
  }

  seize(target, grip) {
    const { world, tendrils, effects, spec: { glow } } = this.hero;
    const at = target.group.position;
    const floor = world.floorAt(at.x, at.z, at.y);
    const base = Math.max(floor, at.y - CRACK);
    const spot = at.clone();
    this.hole(new THREE.Vector3(at.x, base, at.z), 5 + target.radius, grip.time + 0.5);
    for (let i = 0; i < 6; i++) tendrils.add(around(at, 1.5 + target.radius * 0.6, base - 0.8), () => spot, { wide: 0.42 + target.radius * 0.08, wave: 1.1, life: grip.time + 0.3, rise: 0.13 + i * 0.015, bend: 0.3 });
    effects.motes(at, glow, 10, { spread: 1.5, rise: -4, size: 0.3 });
    // Einsatzgegner folgen ihrem eigenen Ablauf und lassen sich nicht versetzen; sie werden nur gewürgt
    this.list.push({ target, grip, spot, from: at.clone(), base, time: 0, pull: !!target.velocity });
  }

  // Leerer Griff: Tentakel peitschen aus dem Boden und treffen, was danebensteht
  lash(at, grip) {
    const { tendrils, world } = this.hero;
    this.hole(at, 6, 0.9);
    for (let i = 0; i < 7; i++) {
      const foot = around(at, 1 + Math.random() * 3, at.y - 0.6);
      tendrils.add(foot, around(at, 4 + Math.random() * 5, at.y + 5 + Math.random() * 8), { wide: 0.5, wave: 1.8, life: 0.85, rise: 0.16 + Math.random() * 0.12, bend: 0.35 });
    }
    for (const target of this.hero.foes(at, grip.radius)) world.hurt(target, grip.damage * 0.5);
  }

  update(dt) {
    for (const pool of this.pools) pool.update(dt);
    this.list = this.list.filter(g => {
      const { target, grip, spot, from, base } = g;
      if (target.respawn > 0) return false; // jemand war schneller
      g.time += dt;
      target.numb = target.blind = Math.max(target.numb || 0, 0.15);
      const k = clamp((g.time - 0.16) / (grip.time - 0.16), 0, 1);
      if (g.pull) target.group.position.set(from.x, from.y + (base - 1 - from.y) * k * k, from.z);
      spot.copy(target.group.position);
      if (k < 1) return true;
      this.close(g);
      return false;
    });
  }

  // Unten angekommen: Das Loch schluckt. Wer das übersteht, wird wieder ausgespuckt
  close({ target, grip, base, pull }) {
    const { hero, hero: { world, effects, sound, spec: { glow, edge } } } = this;
    const at = target.group.position.clone();
    if (pull) target.group.position.y = at.y = base + 1.5;
    world.hurt(target, grip.damage);
    hero.heal(grip.heal);
    effects.smoke(at, 16, { speed: 12, size: 1.7, life: 0.9, color: NIGHT, alpha: 0.95, rise: 2 });
    effects.fx.spawn('ring', at, { color: glow, edge, from: 7, to: 0.4, life: 0.3, normal: new THREE.Vector3(0, 1, 0) });
    effects.sparks(at, 14, glow, { speed: 10, push: new THREE.Vector3(0, 12, 0), size: 0.9, life: 0.5 });
    sound.play('swallow');
    hero.shakeView(0.4);
    if (!(target.respawn > 0) && target.velocity) { target.numb = 0; target.velocity.set(0, 46, 0); target.flung = 0.8; }
  }

  clear() {
    for (const { target, from, pull } of this.list) if (pull && !(target.respawn > 0)) target.group.position.copy(from);
    this.list = [];
    for (const pool of this.pools) { pool.life = 0; pool.update(0); }
  }
}

// ---------- Ewige Nacht: Kuppel, die Himmel und Licht verschluckt ----------

const DUSK = new THREE.Color(0x2a1a5e);

export class Night {
  constructor(scene, world) {
    Object.assign(this, { world, amount: 0, wanted: 0, radius: 200, near: 1 }); // near: wie sehr es für den Betrachter dunkel wird
    world.nights.push(this);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), energy(`
      varying vec3 vP;
      void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `varying vec3 vP;
      void main() {
        vec2 q = vec2(atan(vP.x, vP.z) * 0.9, vP.y * 1.4);
        float n = tex(q * 0.5 + vec2(clock * 0.012, -clock * 0.02)).r;
        float vein = pow(tex(q * 0.9 - vec2(clock * 0.02, 0.0)).g, 2.0);
        float low = smoothstep(0.55, 0.0, abs(vP.y));
        emit(mix(tint2, tint, n), (vein * 0.34 + low * (0.1 + n * 0.2)) * power, min(1.0, power * 1.05) * 0.985);
      }`));
    this.mesh.visible = false;
    this.mesh.renderOrder = -1; // Rauch und Ranken liegen davor
    paint(this.mesh.material, 0x7a52e8, 0x2a1460);
    scene.add(this.mesh);
  }

  start(at, radius) {
    this.mesh.position.copy(at);
    this.radius = radius;
    this.wanted = 1;
  }

  stop() { this.wanted = 0; }

  update(dt, slow = 2.4) {
    const { mesh } = this;
    this.amount = this.wanted ? Math.min(1, this.amount + dt / 1.1) : damp(this.amount, 0, slow, dt);
    if (!this.wanted && this.amount < 0.01) this.amount = 0;
    mesh.visible = this.amount > 0;
    if (this.amount) {
      mesh.scale.setScalar(this.radius * (this.wanted ? 1 - (1 - this.amount) ** 2 : 1));
      mesh.material.uniforms.power.value = this.wanted ? 1 : this.amount;
    }
    dim(this.world);
  }

  clear() {
    this.wanted = this.amount = 0;
    this.mesh.visible = false;
    dim(this.world);
  }

  dispose() {
    this.clear();
    this.world.nights.splice(this.world.nights.indexOf(this), 1);
  }
}

// Mehrere Nächte, auch die der Mitspieler, teilen sich ein Licht: Die dunkelste zählt, danach ist der Tag genau wie vorher
function dim(world) {
  const { scene, sun, fill, nights } = world;
  const { fog } = scene;
  const k = Math.max(0, ...nights.map(n => n.amount * n.near));
  nights.depth = k;
  if (world.underground) { if (!k) nights.day = null; return; } // die Halle setzt ihr eigenes Licht
  if (!k && !nights.day) return;
  const day = nights.day ??= { sun: sun.intensity, fill: fill.intensity, sheen: scene.environmentIntensity, color: fog.color.clone(), near: fog.near, far: fog.far };
  sun.intensity = day.sun * (1 - k);
  fill.intensity = day.fill * (1 - 0.3 * k);
  scene.environmentIntensity = day.sheen * (1 - 0.75 * k);
  fog.color.copy(day.color).lerp(DUSK, k);
  fog.near = day.near + (12 - day.near) * k;
  fog.far = day.far + (330 - day.far) * k;
  if (!k) nights.day = null;
}

// ---------- Sonnenkugel ----------

export class Sun {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 6), energy(`
      varying vec3 vN, vEye, vP;
      void main() {
        vP = position; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position * (1.0 + 0.05 * sin(position.x * 9.0 + clock * 9.0) * sin(position.y * 8.0 - clock * 7.0)), 1.0);
        vEye = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`.replace('varying vec3 vN', 'uniform float clock; varying vec3 vN'), `varying vec3 vN, vEye, vP;
      void main() {
        ${looks.RIM}
        float n = tex(vP.xy * 0.7 + clock * 0.22).r * 0.6 + tex(vP.yz * 1.3 - clock * 0.3).g * 0.7;
        float h = (0.35 + n) * power;
        emit(heat(h), h * (0.55 + rim * 0.9), min(1.0, 0.75 * power));
      }`));
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  show(at, size, color, edge) {
    this.mesh.visible = size > 0.01;
    this.mesh.position.copy(at);
    this.mesh.scale.setScalar(Math.max(0.01, size));
    paint(this.mesh.material, color, edge);
  }

  hide() { this.mesh.visible = false; }
}
