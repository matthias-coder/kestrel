// koffer.js – der Anzug „Kurier“ als Aktenkoffer. Liegend gebaut: x = Breite, y = Dicke, z = Höhe, Griff bei -z
import * as THREE from 'three';

const [WIDTH, THICK, HEIGHT] = [0.52, 0.13, 0.38];
export const CASE_HEIGHT = THICK;

const { lerp, smoothstep } = THREE.MathUtils;

// Farben kommen vom Anzug selbst, damit der Koffer zur eigenen Lackierung passt
export function buildCase({ armor, trim, steel, glow, dark }) {
  const root = new THREE.Group();
  const add = (parent, material, geometry, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = material !== glow;
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // Schale mit gebrochenen Kanten; x0 und x1 begrenzen die Hälfte
  const shell = (x0, x1, h, inset = 0) => {
    const c = 0.045;
    const z = HEIGHT / 2 - inset;
    const s = Math.sign(x0 + x1);
    const [a, b] = s > 0 ? [x0, x1 - inset] : [-x1, -x0 - inset];
    const points = [[a, -z], [b - c, -z], [b, -z + c], [b, z - c], [b - c, z], [a, z]].map(([x, y]) => new THREE.Vector2(x * s, y));
    if (s < 0) points.reverse();
    return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: h - 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.006, 0);
  };

  const halves = [-1, 1].map(s => {
    const half = new THREE.Group();
    root.add(half);
    const [x0, x1] = s > 0 ? [0.004, WIDTH / 2] : [-WIDTH / 2, -0.004];
    add(half, armor, shell(x0, x1, THICK * 0.45), 0, 0, 0);
    add(half, dark, shell(x0, x1, 0.012, 0.012), 0, THICK * 0.45, 0);
    add(half, glow, box(0.012, 0.012, HEIGHT * 0.8), s * 0.02, THICK * 0.46, 0);
    for (const z of [-1, 1]) {
      add(half, trim, box(0.07, THICK * 0.4, 0.07), s * (WIDTH / 2 - 0.045), THICK * 0.22, z * (HEIGHT / 2 - 0.045), 0, Math.PI / 4);
      add(half, steel, box(0.05, 0.035, 0.018), s * 0.11, THICK * 0.45, z * (HEIGHT / 2 + 0.004));
    }
    // Fußmulde, in die man sich stellt
    add(half, steel, box(0.1, 0.01, 0.27), s * 0.13, THICK * 0.45 + 0.012, 0);
    // Deckel mit Scharnier an der Außenkante
    const lid = new THREE.Group();
    lid.position.set(s * WIDTH / 2, THICK * 0.5, 0);
    half.add(lid);
    add(lid, armor, shell(x0, x1, THICK * 0.45), -s * WIDTH / 2, 0.006, 0);
    add(lid, trim, box(0.15, 0.012, HEIGHT * 0.62), -s * WIDTH * 0.24, THICK * 0.47, 0);
    add(lid, glow, box(0.1, 0.006, 0.012), -s * WIDTH * 0.24, THICK * 0.52, HEIGHT * 0.22);
    add(lid, glow, box(0.1, 0.006, 0.012), -s * WIDTH * 0.24, THICK * 0.52, -HEIGHT * 0.22);
    add(lid, dark, box(0.18, 0.01, HEIGHT * 0.8), -s * WIDTH * 0.25, 0.002, 0);
    return { half, lid, s };
  });
  // Griff und Leuchtsiegel sitzen an der rechten Hälfte
  const handle = new THREE.Group();
  handle.position.set(0, THICK / 2, -HEIGHT / 2);
  root.add(handle);
  for (const s of [-1, 1]) add(handle, steel, box(0.018, 0.022, 0.055), s * 0.07, 0, -0.025);
  add(handle, dark, new THREE.CapsuleGeometry(0.014, 0.12, 6, 12), 0, 0, -0.055, 0, 0, Math.PI / 2);
  const seal = new THREE.Group();
  seal.position.y = THICK + 0.004;
  root.add(seal);
  add(seal, steel, new THREE.CylinderGeometry(0.046, 0.05, 0.014, 28), 0, 0, 0);
  add(seal, glow, new THREE.CylinderGeometry(0.03, 0.03, 0.018, 6), 0, 0, 0);

  return {
    root,
    // open: Hälften fahren auseinander, Deckel klappen weg. used: so viel ist schon als Anzug hochgewandert
    pose(open, used = 0) {
      const slide = smoothstep(open, 0, 0.45) * 0.05;
      const fold = smoothstep(open, 0.3, 1);
      for (const { half, lid, s } of halves) {
        half.position.x = s * slide;
        lid.rotation.z = -s * fold * 2.75;
        lid.scale.setScalar(Math.max(0.01, 1 - smoothstep(used, 0.25, 0.8)));
        half.scale.y = lerp(1, 0.25, smoothstep(used, 0.4, 1));
      }
      handle.scale.setScalar(Math.max(0.01, 1 - smoothstep(open, 0, 0.3)));
      seal.scale.setScalar(Math.max(0.01, 1 - smoothstep(open, 0, 0.3)));
    },
  };
}
