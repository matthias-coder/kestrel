// auras.js – was eine laufende Fähigkeit um die Figur herum zeigt
import * as THREE from 'three';
import { CLOCK, HEX_HEAD, HEX_VERTEX, energy, glowOrb, hexSphere, looks, paint } from './fx.js';

const { damp, smoothstep } = THREE.MathUtils;
const rand = (a, b) => a + Math.random() * (b - a);
const UP = new THREE.Vector3(0, 1, 0);
const NANO = 0x5fe6f0;
const COLD = 0x7fd0ff;

const mesh = (geometry, material, parent) => {
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  parent.add(object);
  return object;
};

// Hülle eng um die Figur. extra: Anteil leuchtender Zellen, Höhe der Abtastlinie, Stärke der Entladungen, Stärke der Sechsecke
const shellGeometry = hexSphere(5);
const shellMaterial = () => energy(HEX_VERTEX, `${HEX_HEAD}
  void main() {
    ${looks.RIM}
    vec2 cell = hex();
    float veins = smoothstep(0.35, 0.9, tex(vSpot.xy * 0.5 + clock * 0.05).g + tex(vSpot.zy * 0.5 - clock * 0.07).g * 0.5);
    float blink = smoothstep(1.0 - extra.x, 1.0, fract(cell.y * 7.0 + clock * (0.25 + cell.y * 0.5)));
    float scan = exp(-abs(vSpot.y - extra.y) * 16.0);
    // Plasmazungen: zwei Rauschlagen laufen gegeneinander, übrig bleiben dünne Fäden
    float a = tex(vec2(vSpot.x + vSpot.z, vSpot.y) * 0.33 + vec2(0.0, -clock * 0.42)).r;
    float b = tex(vec2(vSpot.z - vSpot.x, vSpot.y) * 0.41 + vec2(clock * 0.11, clock * 0.3)).r;
    float threads = pow(max(0.0, 1.0 - abs(a - b) * 7.0), 3.0);
    float ends = smoothstep(1.0, 0.55, abs(vSpot.y)); // oben und unten offen, sonst sieht es aus wie ein Ei
    float hexes = cell.x * (0.12 + rim * 0.25 + scan * 0.8) + blink * (0.14 + rim * 0.35) + scan * 0.2;
    float h = (hexes * extra.w + threads * (0.25 + rim * 0.9) * extra.z + pow(rim, 3.0) * 0.16 + veins * rim * 0.2) * mix(ends, 1.0, 0.12);
    emit(heat(h), h * power, h * power * 0.45);
  }`);

// ---------- Naniten: Schwarm winziger Plättchen, auch bei Mitspielern ----------

const chip = new THREE.CylinderGeometry(0.045, 0.045, 0.014, 6);
function swarmGeometry(count) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = chip.index;
  for (const name of ['position', 'normal']) geometry.setAttribute(name, chip.attributes[name]);
  geometry.setAttribute('dice', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
  geometry.instanceCount = count;
  return geometry;
}
const swarmMaterial = () => energy(`
  attribute vec4 dice; uniform float clock, power; varying float vShine, vHot;
  void main() {
    float t = clock * (0.32 + dice.z * 0.3) + dice.x;
    float rise = fract(t);
    float around = dice.y * 6.28318 + t * (dice.z > 0.5 ? 9.0 : -7.0);
    float wide = mix(1.6, 0.42 + 0.22 * dice.w + 0.1 * sin(rise * 12.0), power);
    vec3 spot = vec3(cos(around) * wide, rise * 2.15 - 0.05, sin(around) * wide);
    float spin = clock * (4.0 + dice.w * 6.0) + dice.x * 40.0;
    float c = cos(spin), s = sin(spin);
    vec3 p = position * (0.7 + dice.w) * smoothstep(0.0, 0.12, rise) * smoothstep(1.0, 0.88, rise) * smoothstep(0.0, 0.3, power);
    vec3 n = normal;
    p.yz = mat2(c, s, -s, c) * p.yz; n.yz = mat2(c, s, -s, c) * n.yz;
    p.xy = mat2(c, -s, s, c) * p.xy; n.xy = mat2(c, -s, s, c) * n.xy;
    vShine = pow(abs(normalize(normalMatrix * n).z), 3.0);
    vHot = step(0.72, dice.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(spot + p, 1.0);
  }`, `varying float vShine, vHot;
  void main() { emit(mix(mix(tint2 * 0.5, tint, 0.35 + vHot * 0.5), vec3(1.0), vShine * 0.8), 1.0, 1.0); }`, { depthWrite: true });

export class Nanites {
  constructor(scene) {
    this.group = new THREE.Group();
    this.swarm = mesh(swarmGeometry(260), swarmMaterial(), this.group);
    this.shell = mesh(shellGeometry, shellMaterial(), this.group);
    this.shell.scale.set(0.82, 1.22, 0.82);
    this.shell.position.y = 1.05;
    for (const part of [this.swarm, this.shell]) paint(part.material, NANO, 0x1470b8);
    this.group.visible = false;
    this.power = 0;
    scene.add(this.group);
  }

  update(dt, player, active) {
    this.power = damp(this.power, active ? 1 : 0, active ? 5 : 4, dt);
    this.group.visible = this.power > 0.02 && player.group.visible;
    if (!this.group.visible) return;
    this.group.position.copy(player.position);
    this.swarm.material.uniforms.power.value = this.power;
    const { uniforms } = this.shell.material;
    uniforms.power.value = this.power * 0.75;
    uniforms.extra.value.set(0.3, Math.sin(CLOCK.value * 2.6), 0, 1);
  }

  dispose() {
    this.group.removeFromParent();
    this.swarm.geometry.dispose();
    for (const part of [this.swarm, this.shell]) part.material.dispose();
  }
}

// ---------- Zifferblatt ----------

// extra.x = großer Zeiger, extra.y = kleiner Zeiger, beide im Bogenmaß
const dialMaterial = () => energy(looks.FLAT, `varying vec2 vP;
  float hand(float angle, float reach, float wide) {
    vec2 way = vec2(sin(angle), cos(angle));
    float along = dot(vP, way);
    float off = abs(dot(vP, vec2(way.y, -way.x)));
    return smoothstep(wide, wide * 0.4, off * (1.0 + along * 0.8)) * step(-0.08, along) * step(along, reach) + exp(-off * 40.0) * step(0.0, along) * step(along, reach) * 0.4;
  }
  void main() {
    ${looks.POLAR}
    float ink = texture2D(map, vP * 0.5 + 0.5).a;
    float haze = exp(-abs(r - 0.95) * 18.0) * 0.45 + smoothstep(0.35, 1.0, r) * 0.08 * (0.5 + tex(vP * 0.4 + clock * 0.03).r);
    float h = ink * 0.75 + hand(extra.x, 0.84, 0.022) + hand(extra.y, 0.55, 0.034);
    float open = smoothstep(0.0, 0.25, power * 1.25 - r);
    emit(heat(0.3 + h * 0.45), (h + haze) * open * extra.z, (h * 0.55 + haze * 0.35) * open * extra.z);
  }`, { mapFrom: looks.dial() });

class Dial {
  constructor(scene) {
    this.mesh = mesh(looks.plane, dialMaterial(), scene);
    this.mesh.visible = false;
    this.power = this.big = this.small = 0;
  }

  // pace = Tempo der Zeiger
  update(dt, active, pace, light) {
    this.power = damp(this.power, active ? 1 : 0, active ? 6 : 7, dt);
    this.mesh.visible = this.power > 0.02;
    this.big += dt * pace;
    this.small += dt * pace / 6;
    this.mesh.material.uniforms.power.value = this.power;
    this.mesh.material.uniforms.extra.value.set(this.big, this.small, light * this.power, 0);
  }
}

// ---------- Magnetfeld ----------

// Feldlinien eines Dipols als flache Bänder, einmal gebaut
function fieldGeometry(lines = 14, steps = 48) {
  const position = [], along = [], edge = [], index = [];
  for (let l = 0; l < lines; l++) {
    const turn = l / lines * Math.PI * 2;
    const size = [1, 0.62, 1.35][l % 3];
    const point = i => {
      const theta = 0.16 + i / steps * (Math.PI - 0.32);
      const r = size * Math.sin(theta) ** 2;
      return new THREE.Vector3(Math.cos(turn) * r * Math.sin(theta), r * Math.cos(theta) * 1.25, Math.sin(turn) * r * Math.sin(theta));
    };
    for (let i = 0; i <= steps; i++) {
      const p = point(i);
      const way = point(Math.min(i + 1, steps)).sub(point(Math.max(i - 1, 0)));
      for (const side of [-1, 1]) {
        position.push(p.x, p.y, p.z);
        along.push(way.x, way.y, way.z);
        edge.push(side, i / steps, l);
      }
      const v = position.length / 3;
      if (i < steps) index.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  geometry.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 3));
  geometry.setIndex(index);
  return geometry;
}
const fieldMaterial = () => energy(`
  attribute vec3 along, edge; uniform float power; varying vec3 vE;
  void main() {
    vec3 at = (modelMatrix * vec4(position * mix(0.25, 1.0, power), 1.0)).xyz;
    vec3 eye = cameraPosition - at;
    vec3 side = cross(mat3(modelMatrix) * along, eye);
    at += side / max(0.0001, length(side)) * edge.x * 0.11;
    vE = edge;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`, `varying vec3 vE;
  void main() {
    float flow = fract(vE.y * 3.0 - clock * 0.9 + vE.z * 0.37);
    float dash = smoothstep(0.0, 0.75, flow) * smoothstep(1.0, 0.93, flow);
    float x = vE.x;
    float h = (exp(-x * x * 40.0) + exp(-x * x * 5.0) * 0.35) * (0.16 + dash) * smoothstep(0.0, 0.08, vE.y) * smoothstep(1.0, 0.92, vE.y);
    vec3 pole = mix(tint, tint2, smoothstep(0.25, 0.75, vE.y));
    emit(mix(pole, vec3(1.0), smoothstep(0.7, 1.4, h)), h * power, h * power * 0.6);
  }`);

// ---------- Feuermantel im Meteorsturz: Nase unten, Flammen nach oben ----------

const shroudGeometry = new THREE.SphereGeometry(1, 40, 28);
const shroudMaterial = () => energy(`
  uniform sampler2D noiseMap; uniform float clock; varying vec3 vSpot, vN, vEye;
  void main() {
    vec3 p = position;
    float up = max(0.0, p.y);
    float lick = texture2D(noiseMap, vec2(atan(p.z, p.x) / 6.28318 * 3.0, up * 0.5 - clock * 1.8)).r - 0.5;
    p.xz *= 1.0 - up * 0.72 + lick * up * 0.9;
    p.y = p.y < 0.0 ? p.y * 0.75 : p.y * 4.6;
    vSpot = vec3(p.xz, up);
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`, `varying vec3 vSpot, vN, vEye;
  void main() {
    ${looks.RIM}
    float a = atan(vSpot.y, vSpot.x) / 6.28318;
    float up = vSpot.z;
    float flame = tex(vec2(a * 3.0, up * 0.9 - clock * 2.4)).g * 0.7 + tex(vec2(a * 2.0 + 0.3, up * 0.5 - clock * 1.5)).r * 0.6;
    float h = flame * (1.15 - up) + pow(rim, 2.5) * (1.0 - up) * 0.3;
    float body = smoothstep(0.38 + up * 0.3, 1.05, h);
    emit(heat(body * 0.9), body * 1.1 * power, body * power * 0.75);
  }`);

export class Auras {
  constructor(scene, { player, effects }) {
    Object.assign(this, { player, effects, ghostWait: 0, sparkWait: 0, ringWait: 0 });
    this.nanites = new Nanites(scene);
    this.dials = [new Dial(scene), new Dial(scene)]; // liegend unter den Füßen, stehend hinter der Figur
    this.dials[0].mesh.rotation.x = -Math.PI / 2;
    this.shell = mesh(shellGeometry, shellMaterial(), scene);
    this.shell.scale.set(1.05, 1.42, 1.05);
    this.heart = glowOrb();
    scene.add(this.heart);
    this.field = mesh(fieldGeometry(), fieldMaterial(), scene);
    this.field.scale.setScalar(6);
    paint(this.field.material, 0x58c8ff, 0xff5fa8);
    this.shroud = mesh(shroudGeometry, shroudMaterial(), scene);
    this.shroud.scale.setScalar(1.55);
    paint(this.shroud.material, 0xffa02e, 0xe0300a);
    this.power = { core: 0, magnet: 0, meteor: 0 };
    this.shell.visible = this.heart.visible = this.field.visible = this.shroud.visible = false;
    this.at = new THREE.Vector3();
    this.v = new THREE.Vector3();
  }

  // Beliebiger Punkt an Brust, Armen oder Beinen
  limb() {
    const { arms, waist } = this.player;
    const joint = Math.random() < 0.6 ? arms[Math.random() < 0.5 ? 0 : 1].elbow : waist;
    return joint.localToWorld(new THREE.Vector3(rand(-0.15, 0.15), rand(-0.4, 0.4), rand(-0.1, 0.1)));
  }

  // active = laufende Fähigkeiten mit Restzeit, frozen = Timestop
  update(dt, active, frozen) {
    const { player, effects, power, at } = this;
    const { position } = player;
    const shown = player.group.visible;
    const color = player.suit.glow;
    for (const id in power) power[id] = damp(power[id], active[id] > 0 && shown ? 1 : 0, 7, dt);
    this.nanites.update(dt, player, active.nanites > 0 || active.aid > 0);
    at.copy(position).y += 1.05;

    // Reaktor-Überladung: Hülle aus Entladungen, überspringende Funken
    this.shell.visible = this.heart.visible = power.core > 0.02;
    if (this.shell.visible) {
      const beat = 1 + Math.sin(CLOCK.value * 13) * 0.12;
      paint(this.shell.material, color).uniforms.power.value = power.core * 0.85 * beat;
      this.shell.material.uniforms.extra.value.set(0, 9, 1, 0);
      this.shell.position.copy(at);
      paint(this.heart.material, color).uniforms.power.value = power.core * 0.9;
      player.waist.localToWorld(this.heart.position.set(0, 0.42, -0.2));
      this.heart.scale.setScalar(1.15 * beat);
      if (active.core > 0 && (this.sparkWait -= dt) <= 0) {
        this.sparkWait = rand(0.04, 0.12);
        const end = this.v.randomDirection().multiply(this.shell.scale).multiplyScalar(rand(0.9, 1.35)).add(at);
        effects.arcs.add(this.limb(), end, color, { jag: 0.6, width: 0.42, life: 0.2, forks: 2 });
        effects.motes(at, color, 3, { spread: 0.8, rise: 5 });
      }
    }

    // Magnet: Feldlinien und Ringe, die nach innen laufen
    this.field.visible = power.magnet > 0.02;
    if (this.field.visible) {
      this.field.position.copy(at);
      this.field.rotation.set(0.22, this.field.rotation.y + dt * 0.7, 0);
      this.field.material.uniforms.power.value = power.magnet;
      if (active.magnet > 0 && (this.ringWait -= dt) <= 0) {
        this.ringWait = 0.55;
        effects.fx.spawn('ring', at, { color: 0x58c8ff, edge: 0xff5fa8, from: 15, to: 0.6, life: 0.7, power: 0.75, normal: UP, follow: player, ease: 1 });
      }
    }

    // Meteorsturz: Feuermantel mit Glutspur
    this.shroud.visible = power.meteor > 0.05;
    if (this.shroud.visible) {
      this.shroud.position.copy(position).y += 0.95;
      this.shroud.material.uniforms.power.value = power.meteor;
      if (active.meteor > 0) effects.blaze(dt, position);
    }

    // Zeitlupe und Timestop: Zifferblätter, bei Zeitlupe dazu Nachbilder
    const slow = active.slow > 0 && shown;
    const [floor, back] = this.dials;
    const pace = frozen ? 0 : slow ? 1.1 : 5;
    floor.update(dt, (slow || frozen) && shown, pace, frozen ? 1 : 0.7);
    back.update(dt, frozen && shown, pace, 0.8);
    floor.mesh.scale.setScalar(frozen ? 9 : 5);
    floor.mesh.position.copy(position).y -= 0.35;
    back.mesh.scale.setScalar(3.6);
    back.mesh.rotation.set(0, player.heading, 0);
    back.mesh.position.copy(at).add(this.v.set(-Math.sin(player.heading), 0, -Math.cos(player.heading)).multiplyScalar(1.6));
    for (const dial of this.dials) paint(dial.mesh.material, frozen ? 0xcfeaff : COLD, 0x2a6fd6);
    if (slow && player.speed > 6 && (this.ghostWait -= dt) <= 0) {
      this.ghostWait = 0.11;
      effects.ghosts.add(player, COLD, { life: 0.6, power: 0.55 });
    }
  }
}
