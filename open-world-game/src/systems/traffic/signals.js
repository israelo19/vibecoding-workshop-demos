// Marlow Bay — traffic-light lookups shared by the driving brain and the ambient traffic system.
//
// Lights stand at every `major` junction (avenue × avenue/boulevard). Their colours come from the props module's
// cycle (trafficSignal(heading)), so what a driver "sees" here is exactly what the lamp heads show.
//
//   const sig = getSignals(game);
//   sig.nodes                         [{ id, x, z, hx, hz, sx, sz, arms }]   sx/sz = stop-line distance from the centre
//   sig.state(heading)                'green' | 'amber' | 'red' for an approach travelling on that heading
//   sig.at(x, z, heading)             → state for the signalled approach at / ahead of that pose (crosswalks included), or null
//   sig.ahead(x, z, heading, out)     → fills out = { node, dist, state } for the next signalled stop line ahead (or node = null)
//   sig.isSignalNode(id)

const STOP_SETBACK = 4.2;          // stop line distance from the junction box (matches world/nav.js)
const CYCLE = 20;                  // fallback cycle if the props module is not there: 8 green, 2 amber, 10 red
let propsSignal = null;
import('../../models/props.js').then((m) => { if (m && typeof m.trafficSignal === 'function') propsSignal = m.trafficSignal; }).catch(() => {});

const cache = new WeakMap();

export function getSignals(game) {
  let sig = cache.get(game);
  if (sig) return sig;
  const layout = game.world && game.world.layout;
  const nodes = [];
  const byId = new Map();
  if (layout && layout.nodes) {
    for (const n of layout.nodes) {
      if (!n.major || n.deadEnd) continue;
      const s = { id: n.id, x: n.x, z: n.z, hx: n.hx, hz: n.hz, sx: n.hx + STOP_SETBACK, sz: n.hz + STOP_SETBACK,
        arms: { n: n.arms.n !== null, s: n.arms.s !== null, e: n.arms.e !== null, w: n.arms.w !== null } };
      nodes.push(s); byId.set(n.id, s);
    }
  }

  function state(heading) {
    if (propsSignal) { try { return propsSignal(heading).state; } catch (err) { /* fall through */ } }
    const phase = Math.abs(Math.cos(heading)) >= Math.abs(Math.sin(heading)) ? 0 : 1;
    const t = game.elapsed || 0;
    const u = (((t + phase * CYCLE / 2) % CYCLE) + CYCLE) % CYCLE;
    return u < 8 ? 'green' : u < 10 ? 'amber' : 'red';
  }

  /** Next signalled stop line ahead of a pose travelling roughly along a road axis. */
  function ahead(x, z, heading, out, range = 60) {
    out.node = null; out.dist = Infinity; out.state = null;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const alongZ = Math.abs(fz) >= Math.abs(fx);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - x, dz = n.z - z;
      if (dx > range + 20 || dx < -range - 20 || dz > range + 20 || dz < -range - 20) continue;
      let along, lat, stop, half;
      if (alongZ) {
        const dir = fz >= 0 ? 1 : -1;
        if (!(dir > 0 ? n.arms.n : n.arms.s)) continue;       // travelling +Z you come in on the north arm
        along = dz * dir; lat = Math.abs(dx); stop = n.sz; half = n.hx;
      } else {
        const dir = fx >= 0 ? 1 : -1;
        if (!(dir > 0 ? n.arms.w : n.arms.e)) continue;
        along = dx * dir; lat = Math.abs(dz); stop = n.sx; half = n.hz;
      }
      if (lat > half + 0.5) continue;                          // not on this junction's approach road
      const d = along - stop;                                  // distance to the stop line (negative = already past it)
      if (d < -2 || d > range) continue;
      if (d < out.dist) { out.node = n; out.dist = d; }
    }
    if (out.node) out.state = state(heading);
    return out;
  }

  /**
   * The light an approach on `heading` faces at or just before (x, z) — tolerant version for outside callers:
   * the pose may be anywhere from 45 m before the stop line to the far side of the junction (crosswalks sit past the line).
   */
  function at(x, z, heading) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const alongZ = Math.abs(fz) >= Math.abs(fx);
    let best = null, bd = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - x, dz = n.z - z;
      if (dx > 80 || dx < -80 || dz > 80 || dz < -80) continue;
      let along, lat, stop, half;
      if (alongZ) { const dir = fz >= 0 ? 1 : -1; if (!(dir > 0 ? n.arms.n : n.arms.s)) continue; along = dz * dir; lat = Math.abs(dx); stop = n.sz; half = n.hx; }
      else { const dir = fx >= 0 ? 1 : -1; if (!(dir > 0 ? n.arms.w : n.arms.e)) continue; along = dx * dir; lat = Math.abs(dz); stop = n.sx; half = n.hz; }
      if (lat > half + 1.5 || along < -stop || along > stop + 45) continue;
      if (Math.abs(along) < bd) { bd = Math.abs(along); best = n; }
    }
    return best ? state(heading) : null;
  }

  sig = { nodes, byId, state, ahead, at, isSignalNode: (id) => byId.has(id), STOP_SETBACK };
  cache.set(game, sig);
  return sig;
}
