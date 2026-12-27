// ultlooks.js – Strahl und Kuppel der Ults, für die eigene Figur und für Mitspieler
import * as THREE from 'three';
import { CLOCK, HEX_HEAD, HEX_VERTEX, energy, glowOrb, hexSphere, looks, paint } from './fx.js';
import { SHIELD_RADIUS } from './missions.js';

export const BEAM_RANGE = 150;
const rod = new THREE.CylinderGeometry(1, 1, 1, 28, 40, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const skin = hexSphere(11).scale(SHIELD_RADIUS, SHIELD_RADIUS, SHIELD_RADIUS);

// extra: Länge in Metern, Anteil der Wendeln, Halbmesser an der Mündung
const beamMaterial = () => energy(`
  uniform vec4 extra; varying vec3 vN, vEye; varying vec2 vWay;
  void main() {
    float along = position.z * extra.x;
    vec3 p = position;
    p.xy *= smoothstep(-0.6, 2.2, along) * (1.0 + 0.1 * sin(along * 1.7 - 40.0 * extra.w));
    vWay = vec2(atan(position.y, position.x) / 6.28318, along);
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vEye = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`, `varying vec3 vN, vEye; varying vec2 vWay;
  void main() {
    ${looks.RIM}
    float u = vWay.x, m = vWay.y;
    float flow = tex(vec2(u * 2.0, m * 0.05 - clock * 2.6)).g * 0.7 + tex(vec2(u * 3.0 + 0.4, m * 0.11 - clock * 4.1)).r * 0.5;
    float turn = u * 6.28318 * 2.0 + m * 0.85 - clock * 26.0;
    float strand = pow(0.5 + 0.5 * sin(turn), 14.0) + pow(0.5 + 0.5 * sin(turn * 1.5 + 2.0), 22.0) * 0.6;
    float h = mix(pow(facing, 1.6) * (0.75 + flow * 0.7), smoothstep(0.35, 0.95, flow) * (0.35 + facing * 0.5) + strand * 0.75, extra.y) * smoothstep(extra.x, extra.x * 0.9, m * 0.98);
    emit(heat(h), h * power, h * power * 0.55);
  }`);

export class Beam {
  constructor(scene) {
    this.core = new THREE.Mesh(rod, beamMaterial());
    this.glow = new THREE.Mesh(rod, beamMaterial());
    this.muzzle = glowOrb();
    this.flare = glowOrb();
    this.group = new THREE.Group();
    this.group.add(this.glow, this.core, this.muzzle, this.flare);
    for (const part of this.group.children) part.frustumCulled = false;
    this.group.visible = false;
    this.probe = new THREE.Vector3();
    scene.add(this.group);
  }

  // Vom Brustkern der Figur in Richtung way, bis etwas im Weg ist. Rückgabe: Länge
  show(player, way, width, time) {
    const { group, probe, core, glow, flare, muzzle } = this;
    const from = group.position;
    player.waist.updateWorldMatrix(true, false);
    player.waist.localToWorld(from.set(0, 0.42, 0));
    let length = 1;
    while (length < BEAM_RANGE && !player.world.solid(probe.copy(from).addScaledVector(way, length))) length += 1;
    const thick = width * (1 + Math.sin(time * 60) * 0.08);
    group.visible = true;
    group.lookAt(probe.copy(from).add(way));
    core.scale.set(0.34 * thick, 0.34 * thick, length);
    glow.scale.set(0.95 * thick, 0.95 * thick, length);
    core.material.uniforms.extra.value.set(length, 0, 0, CLOCK.value);
    glow.material.uniforms.extra.value.set(length, 1, 0, CLOCK.value);
    muzzle.position.z = 0.35;
    muzzle.scale.setScalar(1.7 * thick);
    flare.position.z = length - 0.3;
    flare.scale.setScalar((length < BEAM_RANGE ? 4 + length * 0.05 : 1) * thick);
    for (const part of group.children) paint(part.material, player.suit.glow);
    return length;
  }

  hide() { this.group.visible = false; }

  // Die Formen teilen sich alle, nur die Farben gehören zur Figur
  dispose() {
    this.group.removeFromParent();
    for (const part of this.group.children) part.material.dispose();
  }
}

const domeMaterial = () => energy(HEX_VERTEX, `${HEX_HEAD}
  void main() {
    ${looks.RIM}
    vec2 cell = hex();
    float grow = smoothstep(vSpot.y * 0.5 + 0.35, vSpot.y * 0.5 + 0.65, extra.x); // baut sich von unten auf
    float drift = tex(vSpot.xz * 0.35 + clock * 0.03).r;
    float blink = smoothstep(0.86, 1.0, fract(cell.y * 11.0 + clock * (0.1 + cell.y * 0.22)));
    float band = exp(-pow((fract(vSpot.y * 0.5 + 0.5 - clock * 0.16) - 0.5) * 11.0, 2.0));
    float h = pow(rim, 3.0) * 0.6 + cell.x * (0.1 + drift * 0.22 + band * 0.4 + rim * 0.35) + blink * 0.14 + band * 0.04;
    float edge = exp(-abs(extra.x - vSpot.y * 0.5 - 0.5) * 26.0) * step(extra.x, 1.15);
    h = h * grow + edge * 0.8;
    emit(heat(h), h * power, h * power * 0.5);
  }`);

export class Dome {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.add(new THREE.Mesh(skin, domeMaterial()));
    this.group.visible = false;
    scene.add(this.group);
  }

  // fade 1 bis 0 kündigt das Ende an
  show(player, fade, dt, edge = 0x1f7fe0) {
    const { group } = this;
    const [{ material }] = group.children;
    if (!group.visible) this.grown = 0;
    this.grown = Math.min(1.6, this.grown + dt * 2.2);
    group.visible = true;
    group.position.copy(player.position).y += 1;
    group.rotation.y += dt * 0.12;
    const { uniforms } = paint(material, player.suit.glow, edge);
    uniforms.extra.value.x = this.grown;
    // Kurz vor Schluss flackert die Kuppel
    uniforms.power.value = fade * (fade < 1 ? 0.7 + 0.3 * Math.sin(CLOCK.value * 40) : 1);
  }

  hide() { this.group.visible = false; }

  dispose() {
    this.group.removeFromParent();
    for (const part of this.group.children) part.material.dispose();
  }
}
