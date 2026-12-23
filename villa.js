// villa.js – "Der Horst": Klippenvilla mit Startsteg und Anzuggarage
import * as THREE from 'three';

// Lage auf der Karte; world.js formt daraus die Klippe
export const VILLA = { x: -250, z: -430, base: 26, yaw: Math.PI + 0.35, plateau: 27, foot: 42 };

export function buildVilla(world) {
  const group = new THREE.Group();
  group.position.set(VILLA.x, VILLA.base, VILLA.z);
  group.rotation.y = VILLA.yaw;
  world.scene.add(group);

  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4b58, roughness: 0.85, flatShading: true });
  const floor = new THREE.MeshStandardMaterial({ color: 0x77737c, roughness: 0.7 });
  const timber = new THREE.MeshStandardMaterial({ color: 0xa06a42, roughness: 0.7 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x5c9c8c, roughness: 0.45, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4cc, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.32 });
  const lit = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.3, emissive: 0xffa95c, emissiveIntensity: 0.75 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3f6650, roughness: 1, flatShading: true });

  const toWorld = (x, z) => {
    const c = Math.cos(VILLA.yaw);
    const s = Math.sin(VILLA.yaw);
    return { x: VILLA.x + x * c + z * s, z: VILLA.z - x * s + z * c };
  };
  const add = (geometry, material, x, y, z, ry = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = material !== glass && material !== lamp;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const deco = (x, y, z, w, h, d, material, ry = 0) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, ry);
  // Quader mit Kollision
  const solid = (x, y, z, w, h, d, material, ry = 0) => {
    const at = toWorld(x, z);
    world.boxes.push({
      x: at.x, z: at.z, angle: VILLA.yaw + ry, hx: w / 2, hz: d / 2,
      bottom: VILLA.base + y - h / 2, top: VILLA.base + y + h / 2,
    });
    return deco(x, y, z, w, h, d, material, ry);
  };
  // Dachplatte mit Kupferkante, leicht überstehend
  const slab = (x, y, z, w, d, ry) => {
    solid(x, y, z, w, 0.8, d, stone, ry);
    deco(x, y + 0.28, z, w + 0.35, 0.14, d + 0.35, copper, ry);
    deco(x, y - 0.42, z, w - 0.8, 0.05, d - 0.8, timber, ry);
  };

  // Terrasse und Startsteg zum Meer (-Z)
  solid(0, -0.9, 0, 34, 2, 30, floor);
  solid(0, -0.3, -29, 5, 0.8, 30, floor);
  for (const s of [-1, 1]) {
    deco(s * 2.6, -0.3, -29, 0.18, 0.9, 30.2, copper);
    for (let i = 0; i < 9; i++) deco(s * 2.25, 0.13, -16 - i * 3.3, 0.2, 0.06, 1.2, lamp);
    const brace = deco(s * 1.6, -5.2, -24, 0.5, 14, 0.5, stone);
    brace.rotation.x = -0.95;
  }
  add(new THREE.RingGeometry(1.5, 1.75, 6).rotateX(-Math.PI / 2), lamp, 0, 0.12, -40);

  // Felsnadel, um die sich die Ebenen drehen
  add(new THREE.CylinderGeometry(2.6, 4.4, 25, 7), stone, -13.5, 11.5, 11);
  add(new THREE.ConeGeometry(2.6, 5, 7), stone, -13.5, 26.5, 11);
  const spire = toWorld(-13.5, 11);
  world.towers.push({ x: spire.x, z: spire.z, radius: 4, base: VILLA.base, top: VILLA.base + 25 });

  // Erdgeschoss: offene Garage
  solid(0, 2.6, 14.2, 21, 5, 0.6, stone);
  for (const s of [-1, 1]) {
    solid(s * 10.2, 2.6, 8, 0.6, 5, 12.4, stone);
    solid(s * 7.6, 2.6, 2, 4.8, 5, 0.25, glass);
    deco(s * 5.15, 2.6, 2, 0.3, 5, 0.5, copper);
    for (let i = 0; i < 8; i++) deco(s * 10.65, 2.6, 2.6 + i * 1.6, 0.25, 5, 0.3, timber);
  }
  slab(0, 5.5, 7.5, 25, 17, 0);
  for (let i = 0; i < 3; i++) deco((i - 1) * 6, 5.03, 8, 0.25, 0.06, 10, lamp);
  const glow = new THREE.PointLight(0xfff0dc, 60, 26, 1.5);
  glow.position.set(0, 3.6, 5);
  group.add(glow);
  // Werkbank mit Bildschirmen
  solid(-8.9, 0.6, 6, 1.4, 1, 5, timber);
  for (let i = 0; i < 3; i++) deco(-9.75, 2.3, 4.4 + i * 1.6, 0.08, 0.9, 1.35, new THREE.MeshBasicMaterial({ color: [0x7fd6c9, 0xf0b36a, 0x8fa6e8][i] }));

  // Werkstatt: Leuchtring vor der Werkbank
  const station = new THREE.Vector3(-6.6, 0.1, 6);
  add(new THREE.RingGeometry(1.05, 1.2, 6).rotateX(-Math.PI / 2), lamp, station.x, 0.14, station.z);

  // Obere Ebenen, wie Federn gegeneinander verdreht
  solid(-0.5, 7.9, 8, 15, 4, 8.5, lit, 0.3);
  slab(-0.5, 10.3, 7, 21, 13, 0.3);
  solid(-1.5, 12.5, 8.5, 9, 3.6, 6, lit, 0.62);
  slab(-1.5, 14.7, 8, 15, 10, 0.62);
  const fins = (x, y, z, w, d, h, ry, count) => {
    const frame = new THREE.Group();
    frame.position.set(x, y, z);
    frame.rotation.y = ry;
    group.add(frame);
    for (let i = 0; i < count; i++) {
      for (const s of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.5), timber);
        fin.position.set((i / (count - 1) - 0.5) * w, 0, s * (d / 2 + 0.2));
        fin.castShadow = true;
        frame.add(fin);
      }
    }
  };
  fins(-0.5, 7.9, 8, 15, 8.5, 4, 0.3, 12);
  fins(-1.5, 12.5, 8.5, 9, 6, 3.6, 0.62, 8);
  add(new THREE.RingGeometry(2.4, 2.65, 6).rotateX(-Math.PI / 2), lamp, -1.5, 15.13, 8, 0.62);

  // Becken und Kiefern
  add(new THREE.CylinderGeometry(4.2, 4.2, 0.12, 6), copper, 11.5, 0.12, -6);
  add(new THREE.CylinderGeometry(3.9, 3.9, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x4fb0bd, roughness: 0.05, metalness: 0.2, emissive: 0x1c6a78, emissiveIntensity: 0.6 }), 11.5, 0.13, -6);
  for (const [x, z, h] of [[-14, -10, 4.5], [-15, -4, 6], [-11, -12.5, 3.4], [15, 1, 5], [14.5, 9, 6.5]]) {
    add(new THREE.CylinderGeometry(0.16, 0.24, h * 0.5, 6), timber, x, h * 0.25, z);
    add(new THREE.ConeGeometry(h * 0.3, h * 0.55, 7), leaf, x, h * 0.55, z);
    add(new THREE.ConeGeometry(h * 0.21, h * 0.45, 7), leaf, x, h * 0.82, z, 0.5);
  }

  // Sockel für die Anzüge
  const stands = [-8, -4, 0, 4, 8].map((x, suit) => {
    solid(x, 0.2, 11.6, 2.4, 0.3, 2.4, stone);
    const light = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    light.position.set(x, 0.37, 11.6);
    group.add(light);
    const at = toWorld(x, 11.6);
    return { suit, name: null, paint: null, parent: group, light, position: new THREE.Vector3(at.x, VILLA.base + 0.35, at.z), local: new THREE.Vector3(x, 0.35, 11.6), figure: null };
  });

  const start = toWorld(0, -7);
  const bench = toWorld(station.x, station.z);
  return { group, stands, station: new THREE.Vector3(bench.x, VILLA.base + 0.1, bench.z), spawn: { x: start.x, y: VILLA.base + 0.1, z: start.z, yaw: VILLA.yaw } };
}
