// Marlow Bay — HEAT: lightbar halos. The cruiser model flashes its own lenses and throws a glow on the road; this adds
// the bloom you see from a distance — two soft additive discs per running lightbar (blue left, red right), flashing in
// step with the model. One draw call for the whole patrol.
import * as THREE from 'three';

const MAX = 28;
const BAR_Y = 1.62, BAR_Z = 0.1, BAR_X = 0.36;

export function createLightbars(game) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3), size = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 800 } },
    vertexShader: `attribute vec3 aColor; attribute float aSize; varying vec3 vColor; uniform float uScale;
      void main() { vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(420.0, aSize * uScale / max(0.5, -mv.z));
        mv.xyz *= max(0.2, 1.0 - 0.9 / max(0.9, length(mv.xyz)));        // sit just in front of the lens so the car does not swallow its own glow
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vColor;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float halo = pow(1.0 - d, 1.9), core = smoothstep(0.2, 0.0, d);
        gl_FragColor = vec4(vColor * (halo * 1.15 + core * 1.8), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = 22; points.name = 'patrol-lightbars';
  game.scene.add(points);
  let n = 0;

  function begin() {
    n = 0;
    const cam = game.camera.camera, h = game.renderer.domElement.height || 900;
    mat.uniforms.uScale.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
  }
  /** one running lightbar; `night` 0..1 */
  function add(v, night) {
    if (n > MAX - 2 || !v.group.visible) return;
    const t = v.sirenT || 0, ph = (t * 2.1) % 1, sub = (ph * 2) % 1, on = sub < 0.3 || (sub > 0.45 && sub < 0.75) ? 1 : 0.1;
    const a = ph < 0.5 ? on : 0.06, b = ph < 0.5 ? 0.06 : on;
    const g = v.group, h = g.rotation.y, s = Math.sin(h), c = Math.cos(h);
    const k = 0.55 + 0.6 * night, sz = 1.3 + 2.5 * night;
    const y = g.position.y + BAR_Y;
    for (let i = 0; i < 2; i++) {
      const lx = i ? -BAR_X : BAR_X, lit = i ? b : a, o = n * 3;
      pos[o] = g.position.x + lx * c + BAR_Z * s; pos[o + 1] = y; pos[o + 2] = g.position.z - lx * s + BAR_Z * c;
      if (i) { col[o] = 1.0 * lit * k; col[o + 1] = 0.16 * lit * k; col[o + 2] = 0.1 * lit * k; }
      else { col[o] = 0.16 * lit * k; col[o + 1] = 0.36 * lit * k; col[o + 2] = 1.0 * lit * k; }
      size[n] = sz * (0.55 + 0.45 * lit);
      n++;
    }
  }
  function end() {
    geo.setDrawRange(0, n);
    points.visible = n > 0;
    if (!n) return;
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
  }
  return { begin, add, end, points };
}
