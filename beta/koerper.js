// koerper.js – feste Körper mit genauem Umriss: Ringe aus Punkten in Weltmaßen, dazwischen wird linear überblendet
// Quader und Rundtürme reichen für die Stadt, ein Schiffsrumpf braucht mehr

// rings: von unten nach oben [{ y, points: [[x, z], …], hole }], überall gleich viele Punkte; hole = Radius der Öffnung um die Mitte
export function makeSolid(rings, extra = {}) {
  const all = rings.flatMap(r => r.points);
  const mid = k => (Math.min(...all.map(p => p[k])) + Math.max(...all.map(p => p[k]))) / 2;
  const [x, z] = [mid(0), mid(1)];
  return { x, z, reach: Math.max(...all.map(p => Math.hypot(p[0] - x, p[1] - z))), bottom: rings[0].y, top: rings.at(-1).y, rings, ...extra };
}

// Abstand zum Umriss in Höhe y (innen negativ) und die Richtung nach außen; null = weiter weg als near
export function outline(solid, x, z, y, near = 0) {
  const { rings } = solid;
  if (Math.hypot(x - solid.x, z - solid.z) > solid.reach + near) return null;
  let i = 1;
  while (i < rings.length - 1 && y > rings[i].y) i++;
  const [low, high] = [rings[i - 1], rings[i]];
  const t = Math.min(1, Math.max(0, (y - low.y) / (high.y - low.y || 1)));
  const count = low.points.length;
  const at = (k, axis) => low.points[k][axis] + (high.points[k][axis] - low.points[k][axis]) * t;
  let inside = false;
  let best = Infinity;
  let [bx, bz] = [0, 0];   // vom nächsten Randpunkt zum Punkt
  let [ex, ez] = [1, 0];   // Kante dort, falls der Punkt genau auf ihr liegt
  let [ax, az] = [at(count - 1, 0), at(count - 1, 1)];
  for (let k = 0; k < count; k++) {
    const [cx, cz] = [at(k, 0), at(k, 1)];
    const [dx, dz] = [cx - ax, cz - az];
    const s = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const [ox, oz] = [x - ax - dx * s, z - az - dz * s];
    const d = ox * ox + oz * oz;
    if (d < best) { best = d; [bx, bz, ex, ez] = [ox, oz, dz, -dx]; }
    if ((az > z) !== (cz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
    [ax, az] = [cx, cz];
  }
  const d = Math.sqrt(best);
  const sign = inside ? -1 : 1;
  const flat = d < 1e-4;
  const length = flat ? Math.hypot(ex, ez) || 1 : d;
  let result = { d: d * sign, nx: flat ? ex / length : bx / length * sign, nz: flat ? ez / length : bz / length * sign };
  if (low.hole) { // Ring: innen ist wieder frei
    const r = Math.hypot(x - solid.x, z - solid.z) || 0.001;
    const gap = low.hole - r;
    if (gap > result.d) result = { d: gap, nx: (solid.x - x) / r, nz: (solid.z - z) / r };
  }
  return result.d > near ? null : result;
}

export const insideSolid = (solid, p) => p.y < solid.top && p.y > solid.bottom && !!outline(solid, p.x, p.z, p.y);
