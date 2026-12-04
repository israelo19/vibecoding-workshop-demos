// Marlow Bay — PEDESTRIANS: pose overlays layered on top of animateCharacter().
// The character module has no "sitting on the ground" or "shaking a fist" state, so these write a few joints after the
// stock animation has run, blended by a weight (0 = stock pose, 1 = overlay).
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function rot(joint, x, y, z, w) {
  _q.setFromEuler(_e.set(x, y, z, 'XYZ'));
  if (w >= 0.999) joint.quaternion.copy(_q); else joint.quaternion.slerp(_q, w);
}

/**
 * Sitting on the ground, knees up, hands on knees (beach towel pose). `dazed` 0..1 adds the just-been-bumped version:
 * one hand rubbing the head, head lolling.
 */
export function applyGroundSit(body, w, t, dazed = 0) {
  if (w <= 0.001) return;
  const u = body.userData, J = u.joints, m = u.metrics;
  if (!J || !m) return;
  const seed = (u.anim && u.anim.seed) || 0, br = Math.sin(t * 1.5 + seed);
  const lean = -0.2 + 0.012 * br;
  const hips = J.hips;
  hips.position.y += (0.155 * m.H + 0.035 - hips.position.y) * w;
  hips.position.z += (-0.1 - hips.position.z) * w;
  hips.position.x += (0 - hips.position.x) * w;
  rot(hips, lean, 0, 0, w);
  const wobble = dazed * 0.1 * Math.sin(t * 3.1);
  rot(J.spine, 0.3 + 0.01 * br, 0, wobble * 0.5, w);
  rot(J.chest, 0.24, 0, wobble * 0.5, w);
  rot(J.head, 0.02 + dazed * (0.16 + 0.07 * Math.sin(t * 2.3)), dazed ? 0.22 * Math.sin(t * 1.9) : 0.3 * Math.sin(t * 0.31 + seed), dazed * 0.14 * Math.sin(t * 3.1), w);
  // legs: thigh up-and-forward, shin down to the sand, foot flat
  for (const [leg, shin, foot, s, k] of [[J.legL, J.shinL, J.footL, 1, 0], [J.legR, J.shinR, J.footR, -1, 0.12]]) {
    const thighW = -2.3 + k, shinW = -0.82 + k * 0.6;
    rot(leg, thighW - lean, 0, s * 0.1, w);
    rot(shin, shinW - thighW, 0, 0, w);
    rot(foot, 0.12 - shinW, 0, 0, w);
  }
  // arms: forearms resting on the knees
  const chestW = lean + 0.54;
  rot(J.armL, -0.52 - chestW, 0, 0.2, w); rot(J.foreL, -1.22, 0, 0, w); rot(J.handL, -0.15, 0, 0, w);
  if (dazed > 0.01) {
    const rub = Math.sin(t * 9);
    rot(J.armR, -2.42 - chestW + 0.05 * rub, 0, -0.5, w); rot(J.foreR, -2.15 + 0.12 * rub, 0, 0, w); rot(J.handR, -0.3, 0, 0.3, w);
  } else {
    rot(J.armR, -0.52 - chestW, 0, -0.2, w); rot(J.foreR, -1.22, 0, 0, w); rot(J.handR, -0.15, 0, 0, w);
  }
}

/** Right fist raised and shaking; body squared up and leaning in. Layer it on 'idle' or 'talk'. */
export function applyFist(body, w, t) {
  if (w <= 0.001) return;
  const u = body.userData, J = u.joints, m = u.metrics;
  if (!J || !m) return;
  const sh = Math.sin(t * 15), sh2 = Math.sin(t * 15 + 1.1);
  rot(J.spine, 0.1, 0, 0, w * 0.8);
  rot(J.chest, 0.08 + 0.02 * sh, 0.12, 0, w * 0.8);
  rot(J.head, -0.06 + 0.03 * sh2, 0, 0, w * 0.7);
  rot(J.armR, -2.25 + 0.16 * sh, 0, -0.42, w);
  rot(J.foreR, -1.35 - 0.3 * sh2, 0, 0, w);
  rot(J.handR, -0.5, 0, 0, w);
  // angry brows, shouting mouth
  if (J.brows && m.rest && m.rest.brows && m.rest.head) J.brows.position.y = m.rest.brows[1] - m.rest.head[1] - 0.012 * m.hs * w;
  if (J.mouth) J.mouth.scale.set(1.08, 1.6 + 1.4 * Math.abs(Math.sin(t * 7.3)) * w, 1);
}

/** Hands on the rail, weight forward: someone looking out to sea. */
export function applyLean(body, w, t) {
  if (w <= 0.001) return;
  const J = body.userData.joints; if (!J) return;
  rot(J.spine, 0.14, 0, 0, w); rot(J.chest, 0.1, 0, 0, w);
  rot(J.armL, -0.72, 0, 0.14, w); rot(J.foreL, -0.62, 0, 0, w);
  rot(J.armR, -0.72, 0, -0.14, w); rot(J.foreR, -0.62, 0, 0, w);
}
