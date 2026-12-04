// Marlow Bay — HEAT: the two things the HUD does not do by itself.
//   1. while the patrol has lost sight of the player the heat lamps turn amber and breathe together (a class on .mb-heat)
//   2. the minimap shows the last-seen search circle (a transparent canvas laid over the dial, same projection)
// Both are optional garnish on top of the UI module's DOM: if its markup is not there, nothing happens.

const CSS = `
#ui-root .mb-heat.is-cooling .mb-pip[data-state='on'] .mb-pip__svg { animation: heat-cool 1.5s ease-in-out infinite !important; animation-delay: 0s !important; filter: drop-shadow(0 0 5px rgba(255, 196, 107, .85)); }
#ui-root .mb-heat.is-cooling .mb-pip[data-state='on'] .mb-pip__dome { fill: #E39A32; }
#ui-root .mb-heat.is-cooling .mb-heat__label { animation: heat-cool 1.5s ease-in-out infinite; }
@keyframes heat-cool { 0%, 100% { opacity: 1; } 50% { opacity: .3; } }
#ui-root .mb-heat.is-busting { background-image: linear-gradient(90deg, #C9573A 0, #EF6F57 calc(var(--heat-bust, 0) * 100%), transparent calc(var(--heat-bust, 0) * 100%)); animation: heat-bust-shake .22s linear infinite; }
#ui-root .mb-heat.is-busting .mb-heat__label { opacity: 1; }
@keyframes heat-bust-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-1.5px); } 75% { transform: translateX(1.5px); } }
.heat-search { position: absolute; left: 22px; top: 22px; width: 196px; height: 196px; border-radius: 50%; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { #ui-root .mb-heat.is-busting { animation: none; } #ui-root .mb-heat.is-cooling .mb-pip[data-state='on'] .mb-pip__svg, #ui-root .mb-heat.is-cooling .mb-heat__label { animation: none !important; opacity: .7; } }
`;
const DIAL = 196;

export function createHudFx(game) {
  let styleEl = null, heatEl = null, canvas = null, ctx = null, dpr = 0, cooling = false, viewR = 120, drawn = false, lookT = 0;

  function ensure() {
    if (!styleEl) { styleEl = document.createElement('style'); styleEl.textContent = CSS; document.head.appendChild(styleEl); }
    if (!heatEl || !heatEl.isConnected) heatEl = document.querySelector('#ui-root .mb-heat');
    if (!canvas || !canvas.isConnected) {
      const dial = document.querySelector('#ui-root .mb-mini__dial'), base = dial && dial.querySelector('.mb-mini__canvas');
      if (dial && base) {
        canvas = document.createElement('canvas'); canvas.className = 'heat-search';
        base.after(canvas); ctx = canvas.getContext('2d'); dpr = 0;
      } else { canvas = null; ctx = null; }
    }
  }

  function setCooling(on) {
    on = !!on;
    if (on === cooling && heatEl && heatEl.isConnected) return;
    cooling = on;
    ensure();
    if (heatEl) heatEl.classList.toggle('is-cooling', on);
  }

  /** 0..1: how close the patrol is to making the arrest — a fuse burning across the heat panel */
  let bustShown = -1;
  function setBust(v) {
    v = v > 0.04 ? Math.min(1, v) : 0;
    if (Math.abs(v - bustShown) < 0.008) return;
    bustShown = v;
    if (!heatEl || !heatEl.isConnected) ensure();
    if (!heatEl) return;
    heatEl.classList.toggle('is-busting', v > 0);
    heatEl.style.setProperty('--heat-bust', v.toFixed(3));
  }

  /** circle = { x, z, r } in world metres, or null */
  function update(dt, circle) {
    lookT -= dt;
    if (lookT <= 0) { lookT = 1; if (circle || cooling) ensure(); }
    // mirror the minimap's zoom so the ring sits where the map says it is
    const pl = game.player, v = pl.vehicle;
    const want = v ? Math.min(250, Math.max(150, 150 + Math.abs(v.speed) * 3.6 * 0.75)) : 115;
    viewR += (want - viewR) * Math.min(1, dt * 1.6);
    if (!ctx) return;
    if (!circle) { if (drawn) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } return; }
    const wantDpr = Math.min(3, Math.max(1, (window.devicePixelRatio || 1) * ((game.ui && +game.ui.scale) || 1)));
    if (Math.abs(wantDpr - dpr) > 0.01) { dpr = wantDpr; canvas.width = canvas.height = Math.round(DIAL * dpr); }
    const g = v ? v.group : pl.group, px = g.position.x, pz = g.position.z, heading = v ? v.heading : pl.heading;
    const R = DIAL / 2, a = heading - Math.PI, k = R / viewR, cos = Math.cos(a), sin = Math.sin(a);
    const dx = (circle.x - px) * k, dz = (circle.z - pz) * k;
    const sx = R + dx * cos - dz * sin, sy = R + dx * sin + dz * cos, r = circle.r * k;
    const t = performance.now() / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, DIAL, DIAL);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(39, 87, 201, ${0.13 + 0.05 * Math.sin(t * 3)})`; ctx.fill();
    ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(17, 28, 54, .85)'; ctx.setLineDash([]); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#F6EFE2'; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 9; ctx.stroke();
    ctx.setLineDash([]);
    drawn = true;
  }

  return { setCooling, setBust, update, get attached() { return !!canvas; } };
}
