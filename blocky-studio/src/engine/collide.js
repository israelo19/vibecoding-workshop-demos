// Custom, deterministic collision geometry for Pegtown parts.
// Every part owns a small list of convex-ish primitives in its local frame. The only query the player
// controller needs is "signed distance + normal from a point to the part", which gives sphere-vs-part contacts.
import * as THREE from 'three';

// Conventions of the art meshes (auto-detected from the real geometry at boot, see detectConventions).
export const conventions = {
  wedgeAxis: 'z', // the ramp rises along this local axis…
  wedgeSign: 1, // …towards this sign (the tall edge)
  archLeg: 0.22, // leg thickness as a fraction of width
  archTop: 0.3, // lintel thickness as a fraction of height
  archAxis: 'z', // axis you walk through
};

const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ primitives */

export function buildPrims(shape, sx, sy, sz) {
  const hx = Math.max(0.01, sx / 2), hy = Math.max(0.01, sy / 2), hz = Math.max(0.01, sz / 2);
  switch (shape) {
    case 'ball':
      return [{ kind: 'ball', ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    case 'cylinder':
      return [{ kind: 'cyl', axis: 'y', ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    case 'cone':
      return [{ kind: 'cone', ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    case 'wedge':
      return [{ kind: 'wedge', axis: conventions.wedgeAxis, sign: conventions.wedgeSign, ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    case 'star':
      return [{ kind: 'cyl', axis: flatAxis(sx, sy, sz), shrink: 0.8, ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    case 'ring': {
      // mirrors the art mesh: the hole points along the thinnest axis, tube radius = min(thickness / 2, 30% of the radius)
      const axis = flatAxis(sx, sy, sz);
      const au = axis === 'x' ? hz : hx, av = axis === 'y' ? hz : hy, th = axis === 'x' ? sx : axis === 'y' ? sy : sz;
      const Ro = Math.min(au, av), rt = Math.max(0.01, Math.min(th / 2, Ro * 0.3));
      return [{ kind: 'torus', axis, Rm: Ro - rt, rt, ox: 0, oy: 0, oz: 0, hx, hy, hz }];
    }
    case 'arch': {
      const top = Math.min(hy * 2 * conventions.archTop, hy * 2 - 0.05);
      const prims = [{ kind: 'box', ox: 0, oy: hy - top / 2, oz: 0, hx, hy: top / 2, hz }];
      const legH = hy * 2 - top;
      if (conventions.archAxis === 'z') {
        const leg = Math.min(hx * 2 * conventions.archLeg, hx * 0.9);
        prims.push({ kind: 'box', ox: -hx + leg / 2, oy: -hy + legH / 2, oz: 0, hx: leg / 2, hy: legH / 2, hz });
        prims.push({ kind: 'box', ox: hx - leg / 2, oy: -hy + legH / 2, oz: 0, hx: leg / 2, hy: legH / 2, hz });
        // the opening is a rounded arch: fill in its shoulders
        const a = hx - leg, cw = a * 0.3, ch = legH * 0.3;
        prims.push({ kind: 'box', ox: -a + cw / 2, oy: -hy + legH - ch / 2, oz: 0, hx: cw / 2, hy: ch / 2, hz });
        prims.push({ kind: 'box', ox: a - cw / 2, oy: -hy + legH - ch / 2, oz: 0, hx: cw / 2, hy: ch / 2, hz });
      } else {
        const leg = Math.min(hz * 2 * conventions.archLeg, hz * 0.9);
        prims.push({ kind: 'box', ox: 0, oy: -hy + legH / 2, oz: -hz + leg / 2, hx, hy: legH / 2, hz: leg / 2 });
        prims.push({ kind: 'box', ox: 0, oy: -hy + legH / 2, oz: hz - leg / 2, hx, hy: legH / 2, hz: leg / 2 });
      }
      return prims;
    }
    default:
      return [{ kind: 'box', ox: 0, oy: 0, oz: 0, hx, hy, hz }];
  }
}

// Stars and rings lie flat along their thinnest dimension (ties: z, then y) — the same rule the art meshes use.
export function flatAxis(sx, sy, sz) {
  let fa = 'z';
  if (sy < sz - 1e-6 && sy <= sx) fa = 'y';
  if (sx < Math.min(sy, sz) - 1e-6) fa = 'x';
  return fa;
}

// Scratch result of the point queries (local space of the prim).
let _d = 0, _nx = 0, _ny = 1, _nz = 0;

function distBox(x, y, z, hx, hy, hz) {
  const ax = Math.abs(x) - hx, ay = Math.abs(y) - hy, az = Math.abs(z) - hz;
  if (ax <= 0 && ay <= 0 && az <= 0) {
    // inside: nearest face
    if (ax >= ay && ax >= az) { _d = ax; _nx = x >= 0 ? 1 : -1; _ny = 0; _nz = 0; }
    else if (ay >= az) { _d = ay; _nx = 0; _ny = y >= 0 ? 1 : -1; _nz = 0; }
    else { _d = az; _nx = 0; _ny = 0; _nz = z >= 0 ? 1 : -1; }
    return;
  }
  const qx = ax > 0 ? (x > 0 ? ax : -ax) : 0;
  const qy = ay > 0 ? (y > 0 ? ay : -ay) : 0;
  const qz = az > 0 ? (z > 0 ? az : -az) : 0;
  const d = Math.sqrt(qx * qx + qy * qy + qz * qz);
  _d = d; _nx = qx / d; _ny = qy / d; _nz = qz / d;
}

// closest point on segment (ax,ay)-(bx,by) to (px,py); returns squared distance, sets _sx,_sy
let _sx = 0, _sy = 0;
function segClosest(px, py, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay;
  const l2 = ex * ex + ey * ey;
  let t = l2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  _sx = ax + ex * t; _sy = ay + ey * t;
  const dx = px - _sx, dy = py - _sy;
  return dx * dx + dy * dy;
}

// Wedge = right triangle in (u, v=y) extruded along w. u is the slope axis, tall edge at u = +hu.
function distWedge(u, v, w, hu, hv, hw) {
  // slope plane normal in (u,v): pointing up and towards the low end
  const sl = Math.sqrt(hu * hu + hv * hv);
  const snu = -hv / sl, snv = hu / sl;
  const dSlope = (u + hu) * snu + (v + hv) * snv; // >0 above the slope
  const dBottom = -hv - v;
  const dBack = u - hu;
  const dSide = Math.abs(w) - hw;
  const in2 = dSlope <= 0 && dBottom <= 0 && dBack <= 0;
  if (in2 && dSide <= 0) {
    // inside: nearest face
    let best = dSlope, nu = snu, nv = snv, nw = 0;
    if (dBottom > best) { best = dBottom; nu = 0; nv = -1; nw = 0; }
    if (dBack > best) { best = dBack; nu = 1; nv = 0; nw = 0; }
    if (dSide > best) { best = dSide; nu = 0; nv = 0; nw = w >= 0 ? 1 : -1; }
    _d = best; _nx = nu; _ny = nv; _nz = nw;
    return;
  }
  let qu = u, qv = v;
  if (!in2) {
    let bd = segClosest(u, v, -hu, -hv, hu, -hv), bu = _sx, bv = _sy;
    let d2 = segClosest(u, v, hu, -hv, hu, hv);
    if (d2 < bd) { bd = d2; bu = _sx; bv = _sy; }
    d2 = segClosest(u, v, -hu, -hv, hu, hv);
    if (d2 < bd) { bd = d2; bu = _sx; bv = _sy; }
    qu = bu; qv = bv;
  }
  const qw = w > hw ? hw : w < -hw ? -hw : w;
  const du = u - qu, dv = v - qv, dw = w - qw;
  const d = Math.sqrt(du * du + dv * dv + dw * dw);
  if (d < 1e-9) { _d = 0; _nx = snu; _ny = snv; _nz = 0; return; }
  _d = d; _nx = du / d; _ny = dv / d; _nz = dw / d;
}

function distCyl(x, y, z, R, hy) {
  const rho = Math.sqrt(x * x + z * z);
  const dr = rho - R, dy = Math.abs(y) - hy;
  if (dr <= 0 && dy <= 0) {
    if (dr > dy) { _d = dr; if (rho > 1e-9) { _nx = x / rho; _nz = z / rho; } else { _nx = 1; _nz = 0; } _ny = 0; }
    else { _d = dy; _nx = 0; _ny = y >= 0 ? 1 : -1; _nz = 0; }
    return;
  }
  const qr = dr > 0 ? dr : 0, qy = dy > 0 ? (y > 0 ? dy : -dy) : 0;
  const d = Math.sqrt(qr * qr + qy * qy);
  const ir = rho > 1e-9 ? qr / (d * rho) : 0;
  _d = d; _nx = x * ir; _ny = qy / d; _nz = z * ir;
}

// Cone: apex at +hy, base radius R at -hy (axis y).
function distCone(x, y, z, R, hy) {
  const rho = Math.sqrt(x * x + z * z);
  const sl = Math.sqrt(4 * hy * hy + R * R);
  const snr = (2 * hy) / sl, sny = R / sl; // slant outward normal in (rho, y)
  const dSl = (rho - R) * snr + (y + hy) * sny;
  const dBot = -hy - y;
  let nr, ny, d;
  if (dSl <= 0 && dBot <= 0) {
    if (dSl > dBot) { d = dSl; nr = snr; ny = sny; } else { d = dBot; nr = 0; ny = -1; }
  } else {
    let bd = segClosest(rho, y, 0, -hy, R, -hy), bu = _sx, bv = _sy;
    const d2 = segClosest(rho, y, R, -hy, 0, hy);
    if (d2 < bd) { bd = d2; bu = _sx; bv = _sy; }
    d = Math.sqrt(bd);
    if (d < 1e-9) { nr = snr; ny = sny; d = 0; } else { nr = (rho - bu) / d; ny = (y - bv) / d; }
  }
  _d = d; _ny = ny;
  if (rho > 1e-9) { _nx = (x / rho) * nr; _nz = (z / rho) * nr; } else { _nx = nr; _nz = 0; }
}

function distBall(x, y, z, hx, hy, hz) {
  if (hx === hy && hy === hz) {
    const l = Math.sqrt(x * x + y * y + z * z);
    _d = l - hx;
    if (l > 1e-9) { _nx = x / l; _ny = y / l; _nz = z / l; } else { _nx = 0; _ny = 1; _nz = 0; }
    return;
  }
  // ellipsoid: radial projection approximation
  const ux = x / hx, uy = y / hy, uz = z / hz;
  const rho = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (rho < 1e-9) { _d = -Math.min(hx, hy, hz); _nx = 0; _ny = 1; _nz = 0; return; }
  const qx = x / rho, qy = y / rho, qz = z / rho;
  let gx = qx / (hx * hx), gy = qy / (hy * hy), gz = qz / (hz * hz);
  const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  gx /= gl; gy /= gl; gz /= gl;
  _d = (x - qx) * gx + (y - qy) * gy + (z - qz) * gz;
  _nx = gx; _ny = gy; _nz = gz;
}

// Torus around the y axis: major radius Rm, tube radius rt.
function distTorus(x, y, z, Rm, rt) {
  const rho = Math.sqrt(x * x + z * z);
  let cx, cz;
  if (rho > 1e-9) { cx = (x / rho) * Rm; cz = (z / rho) * Rm; } else { cx = Rm; cz = 0; }
  const vx = x - cx, vz = z - cz;
  const l = Math.sqrt(vx * vx + y * y + vz * vz);
  _d = l - rt;
  if (l > 1e-9) { _nx = vx / l; _ny = y / l; _nz = vz / l; } else { _nx = 0; _ny = 1; _nz = 0; }
}

// Signed distance from local point (x,y,z) to a primitive. Result in _d, _nx, _ny, _nz (prim-local frame).
function distPrim(prim, x, y, z) {
  x -= prim.ox; y -= prim.oy; z -= prim.oz;
  switch (prim.kind) {
    case 'box':
      distBox(x, y, z, prim.hx, prim.hy, prim.hz);
      return;
    case 'wedge': {
      if (prim.axis === 'x') {
        distWedge(x * prim.sign, y, z, prim.hx, prim.hy, prim.hz);
        const nu = _nx * prim.sign;
        _nx = nu;
      } else {
        distWedge(z * prim.sign, y, x, prim.hz, prim.hy, prim.hx);
        const nu = _nx * prim.sign, nw = _nz;
        _nx = nw; _nz = nu;
      }
      return;
    }
    case 'cyl': {
      const k = prim.shrink || 1;
      if (prim.axis === 'y') {
        const R = Math.max(prim.hx, prim.hz) * k;
        const fx = R / (prim.hx * k), fz = R / (prim.hz * k);
        distCyl(x * fx, y, z * fz, R, prim.hy);
        if (fx !== 1 || fz !== 1) renormScaled(fx, 1, fz);
      } else if (prim.axis === 'z') {
        const R = Math.max(prim.hx, prim.hy) * k;
        const fx = R / (prim.hx * k), fy = R / (prim.hy * k);
        distCyl(x * fx, z, y * fy, R, prim.hz);
        const t = _ny; _ny = _nz; _nz = t;
        if (fx !== 1 || fy !== 1) renormScaled(fx, fy, 1);
      } else {
        const R = Math.max(prim.hy, prim.hz) * k;
        const fy = R / (prim.hy * k), fz = R / (prim.hz * k);
        distCyl(y * fy, x, z * fz, R, prim.hx);
        const t = _ny; _ny = _nx; _nx = t;
        if (fy !== 1 || fz !== 1) renormScaled(1, fy, fz);
      }
      return;
    }
    case 'cone': {
      const R = Math.max(prim.hx, prim.hz);
      const fx = R / prim.hx, fz = R / prim.hz;
      distCone(x * fx, y, z * fz, R, prim.hy);
      if (fx !== 1 || fz !== 1) renormScaled(fx, 1, fz);
      return;
    }
    case 'ball':
      distBall(x, y, z, prim.hx, prim.hy, prim.hz);
      return;
    case 'torus': {
      if (prim.axis === 'y') {
        distTorus(x, y, z, prim.Rm, prim.rt);
      } else if (prim.axis === 'z') {
        distTorus(x, z, y, prim.Rm, prim.rt);
        const t = _ny; _ny = _nz; _nz = t;
      } else {
        distTorus(y, x, z, prim.Rm, prim.rt);
        const t = _ny; _ny = _nx; _nx = t;
      }
      return;
    }
    default:
      distBox(x, y, z, prim.hx, prim.hy, prim.hz);
  }
}

// After measuring in a stretched space, bring the normal back (inverse-transpose) and renormalise.
function renormScaled(fx, fy, fz) {
  let nx = _nx * fx, ny = _ny * fy, nz = _nz * fz;
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  _nx = nx / l; _ny = ny / l; _nz = nz / l;
}

/* ------------------------------------------------------------------ part transforms */

const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();

// Collider state lives directly on the part: px,py,pz, R[9] (world-from-local, row-major), prims, aabb.
export function updateColliderRotation(part) {
  _e.set(part.rx * DEG, part.ry * DEG, part.rz * DEG, 'YXZ');
  _q.setFromEuler(_e);
  part.qx = _q.x; part.qy = _q.y; part.qz = _q.z; part.qw = _q.w;
  _m.makeRotationFromQuaternion(_q);
  const te = _m.elements; // column-major
  const R = part.R;
  R[0] = te[0]; R[1] = te[4]; R[2] = te[8];
  R[3] = te[1]; R[4] = te[5]; R[5] = te[9];
  R[6] = te[2]; R[7] = te[6]; R[8] = te[10];
  part.rotated = !(part.rx === 0 && part.ry === 0 && part.rz === 0);
}

export function updateColliderBounds(part) {
  const R = part.R;
  const hx = part.sx / 2, hy = part.sy / 2, hz = part.sz / 2;
  const ex = Math.abs(R[0]) * hx + Math.abs(R[1]) * hy + Math.abs(R[2]) * hz;
  const ey = Math.abs(R[3]) * hx + Math.abs(R[4]) * hy + Math.abs(R[5]) * hz;
  const ez = Math.abs(R[6]) * hx + Math.abs(R[7]) * hy + Math.abs(R[8]) * hz;
  part.minX = part.px - ex; part.maxX = part.px + ex;
  part.minY = part.py - ey; part.maxY = part.py + ey;
  part.minZ = part.pz - ez; part.maxZ = part.pz + ez;
}

/* ------------------------------------------------------------------ queries */

export const contact = { nx: 0, ny: 1, nz: 0, dist: 0 };

// Signed distance from a world point to the part's surface (negative inside) with the world-space normal.
// Returns the distance and fills `contact`.
export function distanceToPart(part, wx, wy, wz) {
  const R = part.R;
  const dx = wx - part.px, dy = wy - part.py, dz = wz - part.pz;
  let lx, ly, lz;
  if (part.rotated) {
    lx = R[0] * dx + R[3] * dy + R[6] * dz;
    ly = R[1] * dx + R[4] * dy + R[7] * dz;
    lz = R[2] * dx + R[5] * dy + R[8] * dz;
  } else { lx = dx; ly = dy; lz = dz; }
  const prims = part.prims;
  let bd = Infinity, bx = 0, by = 1, bz = 0;
  for (let i = 0; i < prims.length; i++) {
    distPrim(prims[i], lx, ly, lz);
    if (_d < bd) { bd = _d; bx = _nx; by = _ny; bz = _nz; }
  }
  if (part.rotated) {
    contact.nx = R[0] * bx + R[1] * by + R[2] * bz;
    contact.ny = R[3] * bx + R[4] * by + R[5] * bz;
    contact.nz = R[6] * bx + R[7] * by + R[8] * bz;
  } else { contact.nx = bx; contact.ny = by; contact.nz = bz; }
  contact.dist = bd;
  return bd;
}

// Ray vs part (using each primitive's box, wedges clipped by their slope). Returns the hit distance or Infinity.
// `pad` inflates the boxes so a camera sphere never clips a corner.
export function rayPart(part, ox, oy, oz, dx, dy, dz, maxT, pad = 0) {
  const R = part.R;
  const px = ox - part.px, py = oy - part.py, pz = oz - part.pz;
  let lox, loy, loz, ldx, ldy, ldz;
  if (part.rotated) {
    lox = R[0] * px + R[3] * py + R[6] * pz; loy = R[1] * px + R[4] * py + R[7] * pz; loz = R[2] * px + R[5] * py + R[8] * pz;
    ldx = R[0] * dx + R[3] * dy + R[6] * dz; ldy = R[1] * dx + R[4] * dy + R[7] * dz; ldz = R[2] * dx + R[5] * dy + R[8] * dz;
  } else { lox = px; loy = py; loz = pz; ldx = dx; ldy = dy; ldz = dz; }
  let best = Infinity;
  const prims = part.prims;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    if (p.kind === 'torus') continue;
    const x = lox - p.ox, y = loy - p.oy, z = loz - p.oz;
    let t0 = 0, t1 = maxT;
    // slabs
    const hx = p.hx + pad, hy = p.hy + pad, hz = p.hz + pad;
    if (Math.abs(ldx) < 1e-9) { if (Math.abs(x) > hx) continue; }
    else { let a = (-hx - x) / ldx, b = (hx - x) / ldx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    if (Math.abs(ldy) < 1e-9) { if (Math.abs(y) > hy) continue; }
    else { let a = (-hy - y) / ldy, b = (hy - y) / ldy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    if (Math.abs(ldz) < 1e-9) { if (Math.abs(z) > hz) continue; }
    else { let a = (-hz - z) / ldz, b = (hz - z) / ldz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
    if (p.kind === 'wedge') {
      // clip against the slope half-space
      let u, du, hu;
      if (p.axis === 'x') { u = x * p.sign; du = ldx * p.sign; hu = p.hx; } else { u = z * p.sign; du = ldz * p.sign; hu = p.hz; }
      const sl = Math.sqrt(hu * hu + p.hy * p.hy);
      const snu = -p.hy / sl, snv = hu / sl;
      const dist0 = (u + hu) * snu + (y + p.hy) * snv - pad;
      const rate = du * snu + ldy * snv;
      if (Math.abs(rate) < 1e-9) { if (dist0 > 0) continue; }
      else {
        const tc = -dist0 / rate;
        if (rate < 0) { if (tc > t0) t0 = tc; } else if (tc < t1) t1 = tc;
        if (t0 > t1) continue;
      }
    }
    if (t0 < best) best = t0;
  }
  return best;
}

/* ------------------------------------------------------------------ convention detection */

function bboxOf(mesh) {
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh);
  return box;
}

// Looks at the real art meshes so the colliders line up with what the player sees, whichever way ART built them.
export function detectConventions(parts) {
  try {
    // wedge: where are the top vertices?
    const w = parts.createPartMesh({ shape: 'wedge', size: [2, 2, 2], color: 'cream', material: 'paint' });
    w.updateMatrixWorld(true);
    const pos = w.geometry && w.geometry.getAttribute && w.geometry.getAttribute('position');
    if (pos) {
      const v = new THREE.Vector3();
      let maxY = -Infinity;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(w.matrixWorld); if (v.y > maxY) maxY = v.y; }
      let sx = 0, sz = 0, n = 0;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(w.matrixWorld);
        if (v.y > maxY - 0.5) { sx += v.x; sz += v.z; n++; }
      }
      if (n) {
        sx /= n; sz /= n;
        if (Math.abs(sz) > 0.25 && Math.abs(sz) >= Math.abs(sx)) { conventions.wedgeAxis = 'z'; conventions.wedgeSign = sz > 0 ? 1 : -1; }
        else if (Math.abs(sx) > 0.25) { conventions.wedgeAxis = 'x'; conventions.wedgeSign = sx > 0 ? 1 : -1; }
      }
    }
    // arch: probe the opening with rays
    const a = parts.createPartMesh({ shape: 'arch', size: [4, 4, 2], color: 'cream', material: 'paint' });
    a.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const hit = (o, d) => { rc.set(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize()); rc.far = 20; const h = rc.intersectObject(a, true); return h.length ? h[0].distance : Infinity; };
    const throughZ = hit([0, -1.5, -10], [0, 0, 1]);
    const throughX = hit([-10, -1.5, 0], [1, 0, 0]);
    if (throughZ === Infinity && throughX < Infinity) {
      conventions.archAxis = 'z';
      const inner = hit([0, -1.9, 0], [1, 0, 0]);
      if (inner < 2) conventions.archLeg = Math.min(0.45, Math.max(0.08, (2 - inner) / 4));
      const up = hit([0, -1.99, 0], [0, 1, 0]);
      if (up < 4) conventions.archTop = Math.min(0.6, Math.max(0.08, (4 - up) / 4));
    } else if (throughX === Infinity && throughZ < Infinity) {
      conventions.archAxis = 'x';
    }
  } catch (err) {
    console.warn('[pegtown] convention detection failed, using defaults:', err.message);
  }
  return conventions;
}
