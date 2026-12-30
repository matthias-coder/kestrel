// sky.js – Abendhimmel: Atmosphäre, Sonne, Schleierwolken und räumliche Haufenwolken
// Die Haufenwolken sind zu teuer für jedes Bild. Sie entstehen zeilenweise in einer Textur, die ein paar Sekunden in der
// Zukunft liegt; die Kuppel blendet zwischen zwei fertigen Texturen und schiebt beide mit dem Wind.
import * as THREE from 'three';

export const HORIZON = 0xecc2ab; // zugleich Farbe des Dunstes, sonst sieht man eine Kante hinter der Stadt
const SIZE = 1536;
const PERIOD = 14;       // Sekunden zwischen zwei Wolkenständen
const START_ROWS = 32;   // Zeilen je Bild, solange noch keine Wolken da sind
const FADE = 1.5;
const WIND = new THREE.Vector2(9, 5); // m/s

// ---------- Rauschen ----------

// Kachelbar in drei Richtungen. R = bauschige Grundform, G = feine Zellen für die Ränder
function cloudNoise(size = 64) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // jeder Start sieht gleich aus
  const soft = t => t * t * (3 - 2 * t);
  const values = period => {
    const grid = Float32Array.from({ length: period ** 3 }, random);
    return (x, y, z) => {
      const [gx, gy, gz] = [x * period, y * period, z * period];
      const [x0, y0, z0] = [Math.floor(gx), Math.floor(gy), Math.floor(gz)];
      const [x1, y1, z1] = [(x0 + 1) % period, (y0 + 1) % period, (z0 + 1) % period];
      const u = soft(gx - x0), v = soft(gy - y0), w = soft(gz - z0);
      const at = (i, j, k) => grid[(k * period + j) * period + i];
      const low = (at(x0, y0, z0) * (1 - u) + at(x1, y0, z0) * u) * (1 - v) + (at(x0, y1, z0) * (1 - u) + at(x1, y1, z0) * u) * v;
      const high = (at(x0, y0, z1) * (1 - u) + at(x1, y0, z1) * u) * (1 - v) + (at(x0, y1, z1) * (1 - u) + at(x1, y1, z1) * u) * v;
      return low * (1 - w) + high * w;
    };
  };
  // 1 an den Zellkernen, 0 weit weg: gibt die runden Köpfe
  const cells = period => {
    const dots = Float32Array.from({ length: period ** 3 * 3 }, random);
    return (x, y, z) => {
      const [gx, gy, gz] = [x * period, y * period, z * period];
      const [cx, cy, cz] = [Math.floor(gx), Math.floor(gy), Math.floor(gz)];
      let near = 1;
      for (let k = cz - 1; k <= cz + 1; k++) for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
        const at = ((((k + period) % period) * period + (j + period) % period) * period + (i + period) % period) * 3;
        const dx = i + dots[at] - gx, dy = j + dots[at + 1] - gy, dz = k + dots[at + 2] - gz;
        near = Math.min(near, dx * dx + dy * dy + dz * dz);
      }
      return 1 - Math.sqrt(near);
    };
  };
  const [v1, v2, v3] = [4, 8, 16].map(values);
  const [c1, c2, c3] = [5, 10, 20].map(cells);
  const data = new Uint8Array(size ** 3 * 2);
  let at = 0;
  for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [x, y, z] = [i / size, j / size, k / size];
    const flow = v1(x, y, z) * 0.55 + v2(x, y, z) * 0.3 + v3(x, y, z) * 0.15;
    const middle = c2(x, y, z);
    data[at++] = 255 * Math.min(1, flow * 0.55 + c1(x, y, z) * 0.35 + middle * 0.2);
    data[at++] = 255 * (middle * 0.6 + c3(x, y, z) * 0.4);
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  Object.assign(texture, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
}

// ---------- Shader ----------

// Der Himmel liegt als Kreis in der Textur: Mitte = oben, Rand = Horizont. Keine Naht, kein Pol
const SHARED = `
  const float EDGE = 1.04;
  const float GLOBE = 160000.0; // kleiner als die Erde, damit die Wolken sichtbar zum Horizont sinken
  vec2 toMap(vec3 way) { return way.xz / (1.0 + way.y) / EDGE * 0.5 + 0.5; }
  // Entfernung bis zur Schicht in Höhe h
  float reach(float y, float h) { float b = GLOBE * y; return sqrt(b * b + 2.0 * GLOBE * h + h * h) - b; }
`;

const FULLSCREEN = 'varying vec2 vMap; void main() { vMap = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Ergebnis: R = Sonnenlicht, G = Himmelslicht, A = Deckung. Farben mischt erst die Kuppel
const BAKE = `
  precision highp sampler3D;
  uniform sampler3D noise;
  uniform vec3 sun;
  uniform vec2 drift;
  uniform float age;
  varying vec2 vMap;
  ${SHARED}
  const float LOW = 1100.0, HIGH = 2700.0;

  float density(vec3 p, float rise, bool fine) {
    vec3 q = p + vec3(drift.x, 0.0, drift.y);
    float cover = textureLod(noise, vec3(q.xz / 21000.0, 0.31), 0.0).r * 0.65 + textureLod(noise, vec3(q.zx / 9000.0, 0.77), 0.0).r * 0.35;
    cover = smoothstep(0.43, 0.68, cover);
    if (cover < 0.02) return 0.0;
    float shape = smoothstep(0.0, 0.10, rise) * (1.0 - smoothstep(0.25 + 0.5 * cover, 0.5 + 0.55 * cover, rise));
    float body = textureLod(noise, vec3(q.x, q.y * 1.25 + age * 3.0, q.z) / 5200.0, 0.0).r;
    float d = clamp((body * shape - (1.0 - cover * 0.66)) / (cover * 0.66), 0.0, 1.0);
    if (d <= 0.0 || !fine) return d;
    float crumbs = textureLod(noise, vec3(q.x, q.y - age * 5.0, q.z) / 2100.0, 0.0).g * 0.6 + textureLod(noise, q.zxy / 640.0, 0.0).g * 0.4;
    // Unten ausgefranst, oben blumenkohlartig
    d -= mix(crumbs, 1.0 - crumbs, clamp(rise * 6.0, 0.0, 1.0)) * 0.62 * (1.0 - d);
    return smoothstep(0.0, 0.42, d) * 0.9;
  }

  void main() {
    vec2 p = (vMap - 0.5) * 2.0 * EDGE;
    float r = dot(p, p);
    vec3 way = vec3(2.0 * p.x, 1.0 - r, 2.0 * p.y) / (1.0 + r);
    if (way.y < 0.005) { gl_FragColor = vec4(0.0); return; }
    float from = reach(way.y, LOW), to = min(reach(way.y, HIGH), from + 8000.0);
    float stride = (to - from) / float(STEPS);
    vec3 h = fract(vec3(gl_FragCoord.xyx) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    float jitter = 0.25 + 0.5 * fract((h.x + h.y) * h.z); // feines Korn statt sichtbarer Schichten
    float cosine = dot(way, sun);
    float clear = 1.0, light = 0.0, ambient = 0.0;
    for (int i = 0; i < STEPS; i++) {
      vec3 spot = way * (from + (float(i) + jitter) * stride);
      float height = length(spot + vec3(0.0, GLOBE, 0.0)) - GLOBE;
      float rise = (height - LOW) / (HIGH - LOW);
      float d = density(vec3(spot.x, height, spot.z), rise, true);
      if (d < 0.004) continue;
      // Wie viel Wolke liegt zwischen hier und der Sonne?
      float deep = 0.0, hop = 45.0;
      vec3 s = vec3(spot.x, height, spot.z);
      for (int k = 0; k < 5; k++) {
        s += sun * hop;
        deep += density(s, (s.y - LOW) / (HIGH - LOW), k < 2) * hop;
        hop *= 1.75;
      }
      // Mehrfachstreuung genähert: ein Teil des Lichts dringt viel tiefer ein
      float direct = exp(-deep * 0.013) * 0.74 + exp(-deep * 0.0022) * 0.26;
      float edge = 1.0 - 0.55 * exp(-d * 9.0); // dünne Ränder schlucken wenig und wirken von der Sonne weg dunkler
      float gone = clear * (1.0 - exp(-d * stride * 0.03));
      light += gone * direct * mix(edge, 1.0, cosine * 0.5 + 0.5);
      ambient += gone * (0.35 + 0.65 * clamp(rise * 1.5, 0.0, 1.0));
      clear -= gone;
      if (clear < 0.015) { clear = 0.0; break; }
    }
    float solid = 1.0 - clear;
    gl_FragColor = solid > 0.002 ? vec4(sqrt(light / max(solid, 0.001)), ambient / max(solid, 0.001), 0.0, 1.0) * vec4(solid, solid, solid, solid) : vec4(0.0);
  }
`;

const DOME_VERTEX = 'varying vec3 vSpot; void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; gl_Position = projectionMatrix * viewMatrix * spot; }';

const DOME = `
  precision highp sampler3D;
  uniform sampler2D before, after;
  uniform sampler3D noise;
  uniform vec3 sun, zenith, middle, horizon, sunny, shade;
  uniform vec2 slipBefore, slipAfter, drift;
  uniform float blend, clouds;
  varying vec3 vSpot;
  ${SHARED}

  // Blickrichtung um die Strecke zurückversetzt, die der Wind seit dem Rechnen geschafft hat
  vec4 cumulus(sampler2D map, vec3 way, vec2 slip) {
    vec3 spot = way * reach(way.y, 1500.0);
    spot.xz += slip;
    return texture2D(map, toMap(normalize(spot)));
  }

  void main() {
    vec3 way = normalize(vSpot - cameraPosition);
    float cosine = dot(way, sun);
    // Die Sicht endet nach zwei Kilometern. Aus der Höhe liegt dieser Rand tiefer, der Himmel reicht dann mit hinunter
    way.y += clamp(cameraPosition.y, 0.0, 400.0) / 2080.0 * (1.0 - max(way.y, 0.0));
    way = normalize(way);
    float up = max(way.y, 0.0);
    float toSun = cosine * 0.5 + 0.5;

    // Luft: am Horizont dick und warm, zur Sonne hin heller
    vec3 color = mix(middle, zenith, smoothstep(0.12, 0.85, up));
    color = mix(horizon, color, 1.0 - exp(-up * 9.5));
    float halo = pow(toSun, 24.0) * 0.22 + pow(max(cosine, 0.0), 220.0) * 0.35;
    float low = 1.0 - smoothstep(0.0, 0.05, up); // ganz unten genau die Farbe des Dunstes
    color += vec3(1.0, 0.74, 0.46) * halo * (1.0 - low);
    float disc = smoothstep(0.99972, 0.99986, cosine);

    if (clouds > 0.0 && way.y > 0.006) {
      // Schleierwolken: dünn, weit oben, vom Höhenwind gekämmt
      vec2 far = way.xz * reach(way.y, 7000.0) + drift * 1.6;
      vec2 comb = vec2(dot(far, vec2(0.82, 0.57)), dot(far, vec2(-0.57, 0.82)));
      float bend = texture(noise, vec3(comb / 52000.0, 0.13)).r;
      comb.y += bend * 5000.0;
      float wisps = texture(noise, vec3(comb.x / 60000.0, comb.y / 14000.0, 0.52)).r * 0.55 + texture(noise, vec3(comb.x / 26000.0, comb.y / 3600.0, 0.9)).r * 0.3 + texture(noise, vec3(comb.x / 9000.0, comb.y / 1500.0, 0.2)).g * 0.15;
      float veil = smoothstep(0.42, 0.80, wisps) * smoothstep(0.36, 0.62, bend) * smoothstep(0.03, 0.25, way.y) * 0.4 * clouds;
      color = mix(color, mix(vec3(0.93, 0.80, 0.78), vec3(1.0, 0.93, 0.82), toSun), veil);
      disc *= 1.0 - veil * 0.6;

      vec4 cloud = mix(cumulus(before, way, slipBefore), cumulus(after, way, slipAfter), blend);
      if (cloud.a > 0.003) {
        float light = cloud.r / cloud.a, sky = cloud.g / cloud.a;
        light *= light;
        // Gegen die Sonne leuchten dünne Ränder auf
        float rim = pow(max(cosine, 0.0), 10.0) * (1.0 - cloud.a) * 0.6;
        vec3 lit = shade * (0.5 + 0.55 * sky) + sunny * light * (0.95 + 0.4 * pow(toSun, 5.0)) + vec3(1.0, 0.8, 0.55) * rim;
        lit = mix(horizon, min(lit * mix(1.0, 1.25, light), vec3(1.5)), 1.0 - exp(-max(way.y - 0.004, 0.0) * 15.0)); // Ferne versinkt im Dunst
        float solid = cloud.a * smoothstep(0.008, 0.06, way.y) * clouds;
        color = mix(color, lit, solid);
        disc *= 1.0 - solid;
      }
    }
    color += vec3(1.0, 0.78, 0.5) * pow(max(cosine, 0.0), 1500.0) * 1.6 * (1.0 - low); // Hof um die Sonne
    color = mix(color, vec3(20.0, 16.5, 11.5), disc); // HDR: Die Scheibe ist viel heller als Weiß und strahlt aus
    color += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 300.0; // gegen Streifen im Verlauf
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

// ---------- Kuppel ----------

export class Sky {
  constructor(scene, sunOffset) {
    const color = hex => ({ value: new THREE.Color(hex) });
    const sun = { value: sunOffset.clone().normalize() };
    this.uniforms = {
      before: { value: null }, after: { value: null }, noise: { value: null }, sun,
      zenith: color(0x2a4c8c), middle: color(0x86a0cc), horizon: color(HORIZON), sunny: color(0xffe6c6), shade: color(0x7d83a6),
      slipBefore: { value: new THREE.Vector2() }, slipAfter: { value: new THREE.Vector2() }, drift: { value: new THREE.Vector2() },
      blend: { value: 0 }, clouds: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: DOME_VERTEX, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 24), this.material);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.bakery = new THREE.Scene();
    this.oven = new THREE.ShaderMaterial({
      uniforms: { noise: this.uniforms.noise, sun, drift: { value: new THREE.Vector2() }, age: { value: 0 } },
      defines: { STEPS: 80 }, vertexShader: FULLSCREEN, fragmentShader: BAKE, depthTest: false, depthWrite: false,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.oven);
    sheet.frustumCulled = false;
    this.bakery.add(sheet);
    this.lens = new THREE.Camera();
    this.maps = null; // fertig, fertig, in Arbeit
    this.ready = 0;   // fertige Wolkenstände
    this.row = 0;
    this.clock = 0;
  }

  // Vor jedem Bild. time ist die Zeit der Welt: im Timestop stehen auch die Wolken
  update(renderer, worldTime) {
    // Eigene Uhr: nach einer Pause, etwa in der Halle, ziehen die Wolken dort weiter, wo sie waren
    this.clock += THREE.MathUtils.clamp(worldTime - (this.last ?? worldTime), 0, 0.2);
    this.last = worldTime;
    const time = this.clock;
    if (!this.maps) {
      this.uniforms.noise.value = cloudNoise();
      this.maps = [0, 1, 2].map(i => ({ at: time + i * PERIOD, target: new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: false }) }));
    }
    const { maps, uniforms } = this;
    if (this.ready < 2) this.bake(renderer, maps[this.ready], this.row + START_ROWS);
    else {
      if (time >= maps[1].at) { // nächster Stand ist dran
        this.bake(renderer, maps[2], SIZE);
        const old = maps.shift();
        old.at = maps[1].at + PERIOD;
        maps.push(old);
        this.row = 0;
      }
      this.bake(renderer, maps[2], Math.ceil((time - maps[0].at) / PERIOD * SIZE));
      const now = performance.now() / 1000;
      this.since ??= now;
      uniforms.clouds.value = Math.min(1, (now - this.since) / FADE);
    }
    uniforms.before.value = maps[0].target.texture;
    uniforms.after.value = maps[1].target.texture;
    uniforms.blend.value = THREE.MathUtils.clamp((time - maps[0].at) / PERIOD, 0, 1);
    uniforms.slipBefore.value.copy(WIND).multiplyScalar(time - maps[0].at);
    uniforms.slipAfter.value.copy(WIND).multiplyScalar(time - maps[1].at);
    uniforms.drift.value.copy(WIND).multiplyScalar(time);
  }

  // Rechnet die Zeilen bis end
  bake(renderer, map, end) {
    end = Math.min(SIZE, end);
    if (end <= this.row) return;
    this.oven.uniforms.drift.value.copy(WIND).multiplyScalar(map.at);
    this.oven.uniforms.age.value = map.at;
    map.target.scissorTest = true;
    map.target.scissor.set(0, this.row, SIZE, end - this.row);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(map.target);
    renderer.render(this.bakery, this.lens);
    renderer.setRenderTarget(before);
    this.row = end;
    if (end === SIZE && this.ready < 2) { this.ready++; this.row = 0; }
  }
}
