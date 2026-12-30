// spiegelung.js – ebene Spiegelung: Die Szene wird ein zweites Mal von unterhalb der Wasserlinie gezeichnet.
// Fluss, nasse Straßen und der Boden der Halle lesen dieses Bild mit mirrored()
import * as THREE from 'three';

export const spiegelWerte = { mirrorMap: { value: null }, mirrorView: { value: new THREE.Matrix4() }, mirrorLevel: { value: 0 }, mirrorOn: { value: 0 } };

// Farbe im Spiegel, w = wie sehr sie gilt. shift verzerrt (Wellen), blur greift auf gröbere Stufen zu (raue Flächen)
export const SPIEGEL_GLSL = `
  uniform sampler2D mirrorMap; uniform mat4 mirrorView; uniform float mirrorLevel, mirrorOn;
  vec4 mirrored(vec3 spot, vec2 shift, float blur) {
    if (mirrorOn < 0.01) return vec4(0.0);
    vec3 look = spot - cameraPosition;
    if (look.y > -0.0001) return vec4(0.0);
    vec4 c = mirrorView * vec4(cameraPosition + look * ((mirrorLevel - cameraPosition.y) / look.y), 1.0);
    vec2 uv = c.xy / c.w + shift;
    vec2 edge = smoothstep(vec2(-0.02), vec2(0.03), uv) * smoothstep(vec2(-0.02), vec2(0.03), 1.0 - uv);
    return vec4(min(textureLod(mirrorMap, clamp(uv, 0.002, 0.998), blur).rgb, vec3(12.0)), mirrorOn * edge.x * edge.y * step(0.0, c.w));
  }
`;

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Spiegelung {
  // hide: Dinge, die im Spiegel fehlen dürfen oder selbst spiegeln
  constructor(renderer, scene, camera, hide) {
    Object.assign(this, { renderer, scene, camera, hide });
    this.eye = new THREE.PerspectiveCamera();
    this.target = null;
    this.level = 0;
    this.frame = 0;
    this.calls = 0;
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.flip = new THREE.Matrix4();
  }

  // share: Anteil der Bildgröße, 0 = aus; every: nur jedes wievielte Bild
  setup(width, height, share, every = 1) {
    this.every = every;
    this.target?.dispose();
    this.target = share ? new THREE.WebGLRenderTarget(Math.max(2, Math.round(width * share)), Math.max(2, Math.round(height * share)), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null;
    spiegelWerte.mirrorMap.value = this.target?.texture ?? null;
    this.frame = 0;
    if (!share) spiegelWerte.mirrorOn.value = 0;
  }

  // level: Höhe der Spiegelfläche; near: lohnt es sich von hier aus überhaupt?
  update(level, near) {
    const { camera, eye, renderer, scene, target } = this;
    const on = spiegelWerte.mirrorOn;
    if (!target || !near) { on.value = 0; this.frame = 0; this.calls = 0; return; }
    // Von Wasser auf Straße gleitet die Fläche, sonst springt das Bild. In die Halle geht es ohne Übergang
    this.level = Math.abs(level - this.level) > 12 || !on.value ? level : this.level + THREE.MathUtils.clamp(level - this.level, -0.12, 0.12);
    const y = Math.min(this.level, camera.position.y - 0.25);
    if (this.frame++ % this.every) return;
    camera.updateMatrixWorld();
    spiegelWerte.mirrorLevel.value = y;
    // Kamera an der Fläche spiegeln; oben und unten tauschen in der Projektion, damit Vorderseiten vorn bleiben
    eye.position.copy(camera.position).setY(2 * y - camera.position.y);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    ahead.y *= -1;
    up.y *= -1;
    eye.up.copy(up.negate());
    eye.lookAt(ahead.add(eye.position));
    eye.up.set(0, 1, 0);
    eye.updateMatrixWorld();
    eye.near = camera.near;
    eye.far = camera.far;
    eye.projectionMatrix.copy(camera.projectionMatrix);
    spiegelWerte.mirrorView.value.copy(BIAS).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Vordere Schnittebene liegt auf der Spiegelfläche: Was darunter ist, spiegelt sich nicht
    this.plane.setComponents(0, 1, 0, -(y + 0.02)).applyMatrix4(eye.matrixWorldInverse);
    const { clip, q, plane } = this;
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = eye.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    [p[2], p[6], p[10], p[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    const hidden = this.hide().filter(object => object.visible);
    for (const object of hidden) object.visible = false;
    on.value = 0;
    spiegelWerte.mirrorMap.value = null; // liest nicht aus dem Bild, in das gerade gezeichnet wird
    const fresh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    this.calls = renderer.info.render.calls;
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = fresh;
    for (const object of hidden) object.visible = true;
    spiegelWerte.mirrorMap.value = target.texture;
    on.value = 1;
  }
}
