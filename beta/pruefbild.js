// pruefbild.js – macht die unsichtbaren Hitboxen als Linien sichtbar, für den Befehl „hitbox“
import * as THREE from 'three';

const REACH = 70;    // so weit um die Figur wird gezeichnet
const REFRESH = 20;  // nach so vielen Metern neu bauen
const COLORS = { boxes: [1, 0.62, 0.3], towers: [0.45, 0.8, 1], solids: [1, 0.45, 0.75] };

export class HitboxView {
  constructor(scene, world) {
    Object.assign(this, { scene, world, lines: null, spot: new THREE.Vector3() });
  }

  update(on, position) {
    if (!on) { this.clear(); return; }
    if (this.lines && this.spot.distanceTo(position) < REFRESH && this.below === this.world.underground) return;
    this.clear();
    this.spot.copy(position);
    this.below = this.world.underground;
    this.build();
  }

  clear() {
    if (!this.lines) return;
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    this.lines.material.dispose();
    this.lines = null;
  }

  build() {
    const { world, spot } = this;
    const [points, colors] = [[], []];
    const line = (color, ...ends) => { for (const end of ends) { points.push(...end); colors.push(...color); } };
    // Körper aus Umrissen übereinander: jeder Umriss rundherum, dazwischen die Kanten
    const stack = (color, levels) => levels.forEach(({ y, points: ring }, i) => ring.forEach(([x, z], k) => {
      const [nx, nz] = ring[(k + 1) % ring.length];
      line(color, [x, y, z], [nx, y, nz]);
      if (i) line(color, [levels[i - 1].points[k][0], levels[i - 1].y, levels[i - 1].points[k][1]], [x, y, z]);
    }));
    const near = (x, z, reach, bottom, top) => Math.hypot(x - spot.x, z - spot.z) < REACH + reach && top > spot.y - REACH && bottom < spot.y + REACH && (top < 0) === this.below;
    for (const b of world.boxes) {
      if (!near(b.x, b.z, Math.hypot(b.hx, b.hz), b.bottom, b.top)) continue;
      const [c, s] = [Math.cos(b.angle), Math.sin(b.angle)];
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + u * b.hx * c + v * b.hz * s, b.z - u * b.hx * s + v * b.hz * c]);
      stack(COLORS.boxes, [b.bottom, b.top].map(y => ({ y, points: ring })));
    }
    for (const t of world.towers) {
      if (!near(t.x, t.z, t.radius, t.base, t.top)) continue;
      const sides = t.sides ?? 24;
      const shift = t.sides ? Math.PI / sides : 0;
      const ring = r => Array.from({ length: sides }, (_, i) => { const a = i / sides * Math.PI * 2 + shift; return [t.x + Math.sin(a) * r, t.z + Math.cos(a) * r]; });
      stack(COLORS.towers, [{ y: t.base, points: ring(t.foot ?? t.radius) }, { y: t.top, points: ring(t.tip ?? t.radius) }]);
    }
    for (const s of world.solids) if (near(s.x, s.z, s.reach, s.bottom, s.top)) stack(COLORS.solids, s.rings);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthTest: false, fog: false }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 20;
    this.scene.add(this.lines);
  }
}
