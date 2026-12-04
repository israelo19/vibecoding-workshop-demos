// Full map screen (M): a harbour chart you can pan and zoom, with legend, districts, landmarks,
// blips and the GPS route.

import { h, clamp } from './dom.js';
import { icon, blipIcon, BLIP_STYLE, BLIP_KINDS, playerBody } from './icons.js';
import { keyHint } from './menus.js';

function compassSVG() {
  return `<svg viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="37" fill="#F6EFE2" stroke="#111C36" stroke-width="3"/>
    <circle cx="40" cy="40" r="29" fill="none" stroke="#111C36" stroke-width="1.200" stroke-dasharray="2 4.070"/>
    <path d="M40 40l-9 -5L40 8z" fill="#EF6F57" stroke="#111C36" stroke-width="2" stroke-linejoin="round"/>
    <path d="M40 40l9 -5L40 8z" fill="#C9573A" stroke="#111C36" stroke-width="2" stroke-linejoin="round"/>
    <path d="M40 40l-9 5L40 72z" fill="#F6EFE2" stroke="#111C36" stroke-width="2" stroke-linejoin="round"/>
    <path d="M40 40l9 5L40 72z" fill="#C7BFAE" stroke="#111C36" stroke-width="2" stroke-linejoin="round"/>
    <path d="M40 40l-5 -9L8 40l27 9z" fill="#F6EFE2" stroke="#111C36" stroke-width="2" stroke-linejoin="round" opacity=".0"/>
    <path d="M12 40l23 -5v10zM68 40l-23 -5v10z" fill="#2757C9" stroke="#111C36" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="40" cy="40" r="4" fill="#F7C531" stroke="#111C36" stroke-width="2"/>
  </svg>`;
}

export function createFullMap(ctx) {
  const { map } = ctx;
  let el = null, canvas = null, g = null, view = null, raf = 0, dpr = 1, size = { w: 0, h: 0 }, scaleBar = null, scaleLbl = null;
  let drag = null;

  function measure() {
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    const rect = canvas.getBoundingClientRect();
    const k = w ? rect.width / w : 1; // UI scale factor
    const want = clamp((window.devicePixelRatio || 1) * k, 1, 3);
    if (w !== size.w || hgt !== size.h || Math.abs(want - dpr) > 0.01) {
      size = { w, h: hgt }; dpr = want;
      canvas.width = Math.max(2, Math.round(w * dpr));
      canvas.height = Math.max(2, Math.round(hgt * dpr));
      const fit = map.fitView(w, hgt, 36);
      if (!view) view = fit;
      else { view.min = fit.min; view.max = fit.max; map.clampView(view); }
    }
  }

  function paintScale() {
    const nice = [20, 50, 100, 200, 500, 1000, 2000];
    let m = nice[0];
    for (const n of nice) { m = n; if (n * view.s >= 70) break; }
    const px = m * view.s;
    if (scaleBar._w !== Math.round(px)) {
      scaleBar._w = Math.round(px);
      scaleBar.style.width = px.toFixed(0) + 'px';
      scaleLbl.textContent = m >= 1000 ? m / 1000 + ' km' : m + ' m';
    }
  }

  function frame(now) {
    if (!el) return;
    measure();
    const st = ctx.lastState() || {};
    map.drawFull(g, size.w, size.h, dpr, view, st, now / 1000);
    paintScale();
    raf = requestAnimationFrame(frame);
  }

  function zoomAt(factor, px, py) {
    const before = { x: view.cx + (px - size.w / 2) / view.s, z: view.cz + (py - size.h / 2) / view.s };
    view.s = clamp(view.s * factor, view.min, view.max);
    view.cx = before.x - (px - size.w / 2) / view.s;
    view.cz = before.z - (py - size.h / 2) / view.s;
    map.clampView(view);
  }

  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    const k = r.width / (canvas.clientWidth || 1);
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k, k];
  }

  function centreOnPlayer() {
    const st = ctx.lastState();
    if (st && st.player) { view.cx = +st.player.x || 0; view.cz = +st.player.z || 0; map.clampView(view); }
  }

  const modal = {
    name: 'map',
    onKey(e) {
      const step = 70 / view.s;
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': view.cx -= step; map.clampView(view); return true;
        case 'ArrowRight': case 'KeyD': view.cx += step; map.clampView(view); return true;
        case 'ArrowUp': case 'KeyW': view.cz -= step; map.clampView(view); return true;
        case 'ArrowDown': case 'KeyS': view.cz += step; map.clampView(view); return true;
        case 'Equal': case 'NumpadAdd': case 'KeyE': zoomAt(1.25, size.w / 2, size.h / 2); return true;
        case 'Minus': case 'NumpadSubtract': case 'KeyQ': zoomAt(0.8, size.w / 2, size.h / 2); return true;
        case 'Space': case 'KeyC': if (!e.repeat) { centreOnPlayer(); ctx.sound('ui-move'); } return true;
        case 'KeyM': case 'Escape': case 'Backspace': case 'Enter':
          if (!e.repeat) { ctx.sound('ui-back'); close(); }
          return true;
        case 'Tab': return true;
        default: return false;
      }
    },
    close: () => close(),
  };

  function close(silent) {
    if (!el) return;
    const node = el;
    el = null; view = null; size = { w: 0, h: 0 };
    cancelAnimationFrame(raf);
    ctx.popModal(modal);
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 240);
    if (!silent) ctx.emit('map:close');
  }

  function legendRow(markup, label, cls = '') {
    return h('li', { class: 'mb-legend__row ' + cls }, h('span', { class: 'mb-legend__ic', html: markup }), h('span', { text: label }));
  }

  function show() {
    if (el) return;
    canvas = h('canvas', { class: 'mb-map__canvas' });
    g = canvas.getContext('2d');
    scaleBar = h('span', { class: 'mb-map__scalebar' });
    scaleLbl = h('span', { class: 'mb-map__scalelbl', text: '100 m' });

    const st = ctx.lastState() || {};
    const present = new Set((st.blips || []).map((b) => b && b.kind));
    const blipRows = BLIP_KINDS.map((k) => legendRow(blipIcon(k), BLIP_STYLE[k].label, present.has(k) ? '' : 'is-absent'));
    const districts = map.districts;
    const zoomIn = h('button', { class: 'mb-map__zoombtn', type: 'button', 'aria-label': 'Zoom in', text: '+', tabindex: '-1' });
    const zoomOut = h('button', { class: 'mb-map__zoombtn', type: 'button', 'aria-label': 'Zoom out', text: '−', tabindex: '-1' });
    zoomIn.addEventListener('click', () => zoomAt(1.4, size.w / 2, size.h / 2));
    zoomOut.addEventListener('click', () => zoomAt(1 / 1.4, size.w / 2, size.h / 2));

    el = h('div', { class: 'mb-map', role: 'dialog', 'aria-label': 'Map of Marlow Bay' },
      h('div', { class: 'mb-map__dim' }),
      h('div', { class: 'mb-map__sheet' },
        h('span', { class: 'mb-rivet is-tl' }), h('span', { class: 'mb-rivet is-tr' }), h('span', { class: 'mb-rivet is-bl' }), h('span', { class: 'mb-rivet is-br' }),
        h('div', { class: 'mb-map__chart' },
          canvas,
          h('div', { class: 'mb-map__title' }, h('span', { class: 'mb-map__titlek', text: 'Harbour chart' }), h('span', { class: 'mb-map__titlet', text: 'Marlow Bay' })),
          h('div', { class: 'mb-map__compass', html: compassSVG() }, h('span', { text: 'N' })),
          h('div', { class: 'mb-map__scale' }, scaleBar, scaleLbl),
          h('div', { class: 'mb-map__zoom' }, zoomIn, zoomOut)),
        h('aside', { class: 'mb-map__legend' },
          h('h2', { class: 'mb-legend__title', text: 'Legend' }),
          h('ul', { class: 'mb-legend__list' },
            legendRow(`<svg class="mb-blip" viewBox="0 0 32 32">${playerBody()}</svg>`, 'You'),
            legendRow('<svg class="mb-blip" viewBox="0 0 32 32"><path d="M4 23C10 23 10 9 16 9s6 14 12 14" fill="none" stroke="#111C36" stroke-width="8" stroke-linecap="round"/><path d="M4 23C10 23 10 9 16 9s6 14 12 14" fill="none" stroke="#2757C9" stroke-width="4.500" stroke-linecap="round"/></svg>', 'GPS route'),
            blipRows),
          districts.length ? h('h2', { class: 'mb-legend__title is-sub', text: 'Districts' }) : null,
          districts.length ? h('ul', { class: 'mb-legend__list is-districts' }, districts.map((d) => {
            const chip = h('span', { class: 'mb-legend__chip' });
            chip.style.background = d.tint;
            return h('li', { class: 'mb-legend__row' }, chip, h('span', { text: d.label }));
          })) : null,
          h('div', { class: 'mb-hints mb-legend__hints' },
            h('span', { class: 'mb-hint' }, h('span', { class: 'mb-hint__ic', html: icon('mouse') }), h('span', { class: 'mb-hint__label', text: 'Drag to pan · wheel to zoom' })),
            keyHint(['Space'], 'Find me'), keyHint(['M'], 'Close')))));
    ctx.root.appendChild(el);

    canvas.addEventListener('pointerdown', (e) => {
      const [x, y] = localPoint(e);
      drag = { x, y, cx: view.cx, cz: view.cz };
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('is-drag');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || !view) return;
      const [x, y] = localPoint(e);
      view.cx = drag.cx - (x - drag.x) / view.s;
      view.cz = drag.cz - (y - drag.y) / view.s;
      map.clampView(view);
    });
    const end = () => { drag = null; canvas.classList.remove('is-drag'); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!view) return;
      const [x, y] = localPoint(e);
      zoomAt(Math.exp(-e.deltaY * 0.0016), x, y);
    }, { passive: false });

    ctx.pushModal(modal);
    measure();
    raf = requestAnimationFrame(frame);
    ctx.emit('map:open');
  }

  return {
    show, close,
    toggle() { if (el) close(); else show(); },
    get open() { return !!el; },
  };
}
