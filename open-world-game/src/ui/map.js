// Map rendering for the minimap and the full map screen.
// World → chart convention: +X is east (right), +Z is south (down), so north is −Z — the same
// picture you get looking straight down on the three.js scene. Nothing is mirrored.

import { blipBody, landmarkBody, playerBody, standaloneSVG, BLIP_STYLE } from './icons.js';

export const MAP_COLORS = {
  sea: '#2A9DB0',
  shallows: '#63C3CB',
  seaLine: 'rgba(246,239,226,.16)',
  land: '#EFE3C2',
  landEdge: '#B9A77A',
  road: '#FFFDF6',
  roadCase: '#A99A78',
  ink: '#111C36',
  white: '#F6EFE2',
  route: '#2757C9',
  routeCase: '#111C36',
};

export const DISTRICTS = {
  downtown: { label: 'Downtown', tint: '#B4C3EA', deep: '#2757C9' },
  oldtown: { label: 'Old Town', tint: '#EDB7A0', deep: '#C9573A' },
  strand: { label: 'The Strand', tint: '#F5DB84', deep: '#B9831C' },
  docks: { label: 'The Docks', tint: '#B3C3C4', deep: '#0B5F74' },
  heights: { label: 'Palm Heights', tint: '#CDE6B5', deep: '#2F8A4A' },
  park: { label: 'Greenfield Park', tint: '#8FCB8B', deep: '#1F7A55' },
  point: { label: 'Lantern Point', tint: '#D2C1DD', deep: '#6B3E75' },
};
const DEFAULT_TINT = '#DCD1B6';
const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

function mix(hex, into, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(into);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Optional override from setMap({ districts: [{ id, name, color }] }). */
export function registerDistricts(list) {
  if (!Array.isArray(list)) return;
  for (const d of list) {
    if (!d || !d.id) continue;
    const key = norm(d.id);
    const base = DISTRICTS[key] || { label: '', tint: DEFAULT_TINT, deep: '#3B4048' };
    const color = /^#[0-9a-f]{6}$/i.test(d.color || '') ? d.color : null;
    DISTRICTS[key] = { label: d.name || d.label || base.label || String(d.id), tint: color && !DISTRICTS[key] ? mix(color, '#FFFDF6', 0.62) : base.tint, deep: color && !DISTRICTS[key] ? color : base.deep };
  }
}

/** Accepts a district id ("oldtown") or a display name ("Old Town", "Palm Heights"). */
export function districtInfo(id) {
  const key = norm(id);
  if (!key) return { label: '', tint: DEFAULT_TINT, deep: '#3B4048' };
  if (DISTRICTS[key]) return DISTRICTS[key];
  for (const k in DISTRICTS) if (norm(DISTRICTS[k].label) === key) return DISTRICTS[k];
  for (const k in DISTRICTS) if (key.includes(k)) return DISTRICTS[k];
  return { label: String(id).replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase()), tint: DEFAULT_TINT, deep: '#3B4048' };
}

function makeSprite(inner, onReady, px = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const sprite = { canvas, ready: false };
  const img = new Image();
  img.onload = () => {
    canvas.getContext('2d').drawImage(img, 0, 0, px, px);
    sprite.ready = true;
    if (onReady) onReady();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(standaloneSVG(inner, 32, px));
  return sprite;
}

const rectList = (v) => (Array.isArray(v) ? v.filter((r) => r && Number.isFinite(r.x) && Number.isFinite(r.z)) : []);

export function createMapRenderer({ onChange } = {}) {
  let data = { size: 800, roads: [], blocks: [], water: [], landmarks: [] };
  let land = { x0: -400, z0: -400, x1: 400, z1: 400 };
  let ext = { x0: -500, z0: -500, w: 1000, d: 1000 };
  let cv = null;
  let ppm = 1;
  let districts = [];
  let version = 0;
  const sprites = new Map();

  function sprite(key, innerFn) {
    let s = sprites.get(key);
    if (!s) {
      s = makeSprite(innerFn(), () => { version++; if (onChange) onChange(); });
      sprites.set(key, s);
    }
    return s;
  }
  const blipSprite = (kind) => sprite('b:' + (BLIP_STYLE[kind] ? kind : 'poi'), () => blipBody(BLIP_STYLE[kind] ? kind : 'poi'));
  const landmarkSprite = (kind) => sprite('l:' + kind, () => landmarkBody(kind));
  const playerSprite = () => sprite('player', () => playerBody());

  function setData(d = {}) {
    registerDistricts(d.districts);
    data = {
      size: Number(d.size) > 0 ? Number(d.size) : 800,
      roads: rectList(d.roads),
      blocks: rectList(d.blocks),
      water: rectList(d.water),
      landmarks: Array.isArray(d.landmarks) ? d.landmarks.filter((l) => l && Number.isFinite(l.x) && Number.isFinite(l.z)) : [],
    };
    // land = bounding box of everything built
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of [...data.roads, ...data.blocks]) {
      x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2);
      z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2);
    }
    if (!Number.isFinite(x0)) { const hs = data.size / 2; x0 = z0 = -hs; x1 = z1 = hs; }
    const pad = 14;
    land = { x0: x0 - pad, z0: z0 - pad, x1: x1 + pad, z1: z1 + pad };
    // chart extent: land + water + a sea margin
    let ex0 = land.x0, ez0 = land.z0, ex1 = land.x1, ez1 = land.z1;
    for (const r of data.water) {
      ex0 = Math.min(ex0, r.x - r.w / 2); ex1 = Math.max(ex1, r.x + r.w / 2);
      ez0 = Math.min(ez0, r.z - r.d / 2); ez1 = Math.max(ez1, r.z + r.d / 2);
    }
    for (const l of data.landmarks) {
      ex0 = Math.min(ex0, l.x - 20); ex1 = Math.max(ex1, l.x + 20);
      ez0 = Math.min(ez0, l.z - 20); ez1 = Math.max(ez1, l.z + 20);
    }
    const hs = data.size / 2;
    ex0 = Math.min(ex0, -hs); ez0 = Math.min(ez0, -hs); ex1 = Math.max(ex1, hs); ez1 = Math.max(ez1, hs);
    const margin = Math.max(60, (ex1 - ex0) * 0.06);
    ext = { x0: ex0 - margin, z0: ez0 - margin, w: ex1 - ex0 + margin * 2, d: ez1 - ez0 + margin * 2 };

    // district label anchors: area-weighted centroid of each district's blocks
    const acc = new Map();
    for (const b of data.blocks) {
      if (!b.district) continue;
      const key = String(b.district);
      const a = b.w * b.d;
      let e = acc.get(key);
      if (!e) acc.set(key, (e = { id: key, x: 0, z: 0, a: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }));
      e.x += b.x * a; e.z += b.z * a; e.a += a;
      e.x0 = Math.min(e.x0, b.x - b.w / 2); e.x1 = Math.max(e.x1, b.x + b.w / 2);
      e.z0 = Math.min(e.z0, b.z - b.d / 2); e.z1 = Math.max(e.z1, b.z + b.d / 2);
    }
    districts = [...acc.values()].map((e) => ({ id: e.id, x: e.x / e.a, z: e.z / e.a, span: Math.min(e.x1 - e.x0, (e.z1 - e.z0) * 2.4), ...districtInfo(e.id) }));
    prerender();
    version++;
  }

  // Draws the static chart in world units. `u` = world units per device pixel (for hairlines).
  function paintStatic(ctx, u, { grid = false } = {}) {
    const C = MAP_COLORS;
    ctx.fillStyle = C.sea;
    ctx.fillRect(ext.x0, ext.z0, ext.w, ext.d);
    if (grid) {
      ctx.strokeStyle = C.seaLine;
      ctx.lineWidth = Math.max(u, 0.6);
      ctx.beginPath();
      const step = 100;
      for (let x = Math.ceil(ext.x0 / step) * step; x < ext.x0 + ext.w; x += step) { ctx.moveTo(x, ext.z0); ctx.lineTo(x, ext.z0 + ext.d); }
      for (let z = Math.ceil(ext.z0 / step) * step; z < ext.z0 + ext.d; z += step) { ctx.moveTo(ext.x0, z); ctx.lineTo(ext.x0 + ext.w, z); }
      ctx.stroke();
    }
    // shallows halo + land
    const lw = land.x1 - land.x0, ld = land.z1 - land.z0;
    const rad = Math.min(46, lw / 8);
    ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.roundRect(land.x0, land.z0, lw, ld, rad);
    ctx.strokeStyle = C.shallows; ctx.lineWidth = 34; ctx.stroke();
    ctx.fillStyle = C.land; ctx.fill();
    ctx.strokeStyle = C.landEdge; ctx.lineWidth = Math.max(2.5, u * 1.5); ctx.stroke();
    // water bodies cut into the land (the open sea is already painted)
    if (data.water.length) {
      const waterPath = () => { ctx.beginPath(); for (const r of data.water) ctx.rect(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d); };
      ctx.save();
      ctx.beginPath(); ctx.roundRect(land.x0, land.z0, lw, ld, rad); ctx.clip();
      waterPath(); ctx.fillStyle = C.sea; ctx.fill();
      ctx.clip();
      // shallows along every shoreline inside the land outline
      waterPath(); ctx.strokeStyle = C.shallows; ctx.lineWidth = 16; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(land.x0, land.z0, lw, ld, rad); ctx.lineWidth = 16; ctx.stroke();
      ctx.restore();
    }
    // blocks, tinted by district
    const byTint = new Map();
    for (const b of data.blocks) {
      const tint = b.district ? districtInfo(b.district).tint : DEFAULT_TINT;
      if (!byTint.has(tint)) byTint.set(tint, []);
      byTint.get(tint).push(b);
    }
    for (const [tint, list] of byTint) {
      ctx.beginPath();
      for (const b of list) ctx.roundRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d, Math.min(5, b.w / 4, b.d / 4));
      ctx.fillStyle = tint; ctx.fill();
      ctx.strokeStyle = 'rgba(17,28,54,.22)'; ctx.lineWidth = Math.max(1, u); ctx.stroke();
    }
    // roads: casing pass then surface pass, so junctions merge cleanly
    const casing = Math.max(1.6, u * 1.2);
    ctx.fillStyle = C.roadCase;
    ctx.beginPath();
    for (const r of data.roads) ctx.rect(r.x - r.w / 2 - casing, r.z - r.d / 2 - casing, r.w + casing * 2, r.d + casing * 2);
    ctx.fill();
    ctx.fillStyle = C.road;
    ctx.beginPath();
    for (const r of data.roads) ctx.rect(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d);
    ctx.fill();
  }

  function prerender() {
    const maxSide = 2048;
    ppm = Math.min(2, maxSide / Math.max(ext.w, ext.d));
    cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(ext.w * ppm));
    cv.height = Math.max(2, Math.round(ext.d * ppm));
    const ctx = cv.getContext('2d');
    ctx.scale(ppm, ppm);
    ctx.translate(-ext.x0, -ext.z0);
    paintStatic(ctx, 1 / ppm);
  }

  function strokeRoute(ctx, route, k) {
    if (!Array.isArray(route) || route.length < 2 || !Array.isArray(route[0])) return;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(route[0][0], route[0][1]);
    for (let i = 1; i < route.length; i++) ctx.lineTo(route[i][0], route[i][1]);
    ctx.strokeStyle = MAP_COLORS.routeCase; ctx.lineWidth = 8.5 / k; ctx.stroke();
    ctx.strokeStyle = MAP_COLORS.route; ctx.lineWidth = 5 / k; ctx.stroke();
    ctx.strokeStyle = 'rgba(246,239,226,.9)'; ctx.lineWidth = 1.2 / k;
    ctx.setLineDash([7 / k, 9 / k]); ctx.stroke(); ctx.setLineDash([]);
  }

  // a landmark that already has a blip of the same kind on top of it would just be clutter
  function shadowed(l, blips) {
    if (!BLIP_STYLE[l.kind]) return false;
    for (const b of blips) if (b && b.kind === l.kind && Math.abs(b.x - l.x) < 30 && Math.abs(b.z - l.z) < 30) return true;
    return false;
  }

  function drawSprite(ctx, s, x, y, size, fallback) {
    if (s.ready) ctx.drawImage(s.canvas, x - size / 2, y - size / 2, size, size);
    else {
      ctx.beginPath(); ctx.arc(x, y, size * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = fallback || MAP_COLORS.white; ctx.fill();
      ctx.strokeStyle = MAP_COLORS.ink; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  // ---- rotating, player-centred minimap ---------------------------------------------------------
  function drawMini(ctx, size, dpr, st, radiusM, t) {
    const R = size / 2;
    const p = st.player || { x: 0, z: 0, heading: 0 };
    const px = +p.x || 0, pz = +p.z || 0;
    const a = (+p.heading || 0) - Math.PI;
    const k = R / radiusM;
    const cos = Math.cos(a), sin = Math.sin(a);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = MAP_COLORS.sea; ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(R, R); ctx.rotate(a); ctx.scale(k, k); ctx.translate(-px, -pz);
    if (cv) {
      const half = radiusM * 1.02 * Math.SQRT2;
      let wx0 = Math.max(px - half, ext.x0), wz0 = Math.max(pz - half, ext.z0);
      let wx1 = Math.min(px + half, ext.x0 + ext.w), wz1 = Math.min(pz + half, ext.z0 + ext.d);
      if (wx1 > wx0 && wz1 > wz0) {
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(cv, (wx0 - ext.x0) * ppm, (wz0 - ext.z0) * ppm, (wx1 - wx0) * ppm, (wz1 - wz0) * ppm, wx0, wz0, wx1 - wx0, wz1 - wz0);
      }
    }
    strokeRoute(ctx, st.route, k);
    ctx.restore();

    const toScreen = (x, z) => {
      const dx = (x - px) * k, dz = (z - pz) * k;
      return [R + dx * cos - dz * sin, R + dx * sin + dz * cos];
    };

    const blips = Array.isArray(st.blips) ? st.blips : [];
    // landmarks (upright, only when inside the dial)
    for (const l of data.landmarks) {
      const [sx, sy] = toScreen(l.x, l.z);
      const d = Math.hypot(sx - R, sy - R);
      if (d > R - 8 || shadowed(l, blips)) continue;
      drawSprite(ctx, landmarkSprite(l.kind), sx, sy, 19);
    }

    // blips
    const pulse = (t * 0.9) % 1;
    for (let i = 0; i < blips.length; i++) {
      const b = blips[i];
      if (!b) continue;
      const style = BLIP_STYLE[b.kind] || BLIP_STYLE.poi;
      let [sx, sy] = toScreen(+b.x || 0, +b.z || 0);
      const dx = sx - R, dy = sy - R;
      const d = Math.hypot(dx, dy);
      const limit = R - 15;
      let sz = 25;
      if (d > limit) {
        if (!style.edge) continue;
        sx = R + (dx / d) * limit; sy = R + (dy / d) * limit; sz = 20;
      } else if (b.kind === 'dest' || b.kind === 'mission' || b.kind === 'pickup') {
        ctx.beginPath(); ctx.arc(sx, sy, 10 + pulse * 13, 0, Math.PI * 2);
        ctx.strokeStyle = style.fill; ctx.globalAlpha = (1 - pulse) * 0.9; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (b.kind === 'police') {
        const flash = Math.floor(t * 5) % 2 === 0;
        ctx.beginPath(); ctx.arc(sx, sy, 15, 0, Math.PI * 2);
        ctx.fillStyle = flash ? 'rgba(239,111,87,.6)' : 'rgba(39,87,201,.55)'; ctx.fill();
      }
      drawSprite(ctx, blipSprite(b.kind), sx, sy, sz, style.fill);
    }
    ctx.restore();

    // player arrow, always pointing up
    drawSprite(ctx, playerSprite(), R, R, 30, '#EF6F57');
    return a;
  }

  // ---- full map --------------------------------------------------------------------------------------
  function fitView(w, h, padPx = 40) {
    const s = Math.min((w - padPx * 2) / (land.x1 - land.x0 + 120), (h - padPx * 2) / (land.z1 - land.z0 + 120));
    return { cx: (land.x0 + land.x1) / 2, cz: (land.z0 + land.z1) / 2, s, min: s * 0.8, max: Math.max(s * 7, 3) };
  }

  function clampView(v) {
    v.s = Math.min(v.max, Math.max(v.min, v.s));
    v.cx = Math.min(ext.x0 + ext.w, Math.max(ext.x0, v.cx));
    v.cz = Math.min(ext.z0 + ext.d, Math.max(ext.z0, v.cz));
    return v;
  }

  function label(ctx, text, x, y, { font, fill = MAP_COLORS.ink, halo = MAP_COLORS.white, haloW = 4, align = 'center', spacing = '0px' } = {}) {
    ctx.font = font;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = spacing; } catch (e) { /* older engines */ }
    ctx.lineJoin = 'round';
    if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = haloW; ctx.strokeText(text, x, y); }
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
    try { ctx.letterSpacing = '0px'; } catch (e) { /* noop */ }
  }

  function tag(ctx, text, x, y, { bg = MAP_COLORS.ink, fg = MAP_COLORS.white } = {}) {
    ctx.font = '600 13px "Barlow Semi Condensed", sans-serif';
    const w = ctx.measureText(text).width + 14;
    ctx.beginPath(); ctx.roundRect(x, y - 10, w, 20, 5);
    ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 7, y + 1);
  }

  function drawFull(ctx, w, h, dpr, view, st, t) {
    const s = view.s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = MAP_COLORS.sea;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.translate(-view.cx, -view.cz);
    paintStatic(ctx, 1 / (s * dpr), { grid: true });
    strokeRoute(ctx, st.route, s);
    ctx.restore();
    const X = (x) => w / 2 + (x - view.cx) * s;
    const Y = (z) => h / 2 + (z - view.cz) * s;

    const blips = Array.isArray(st.blips) ? st.blips : [];
    const close = s > view.min * 1.6;
    // landmarks
    for (const l of data.landmarks) {
      const x = X(l.x), y = Y(l.z);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40 || shadowed(l, blips)) continue;
      drawSprite(ctx, landmarkSprite(l.kind), x, y, close ? 28 : 21);
      if (l.label && close) label(ctx, l.label, x, y + 23, { font: '600 13px "Barlow Semi Condensed", sans-serif', haloW: 3.5 });
    }
    // district names, lettered across each district (over the small landmark plates, under the blips)
    for (const d of districts) {
      if (d.span * s < 150) continue; // too small to letter at this zoom
      const fs = Math.max(15, Math.min(44, d.span * s * 0.15));
      ctx.globalAlpha = close ? 0.5 : 0.94;
      label(ctx, d.label.toUpperCase(), X(d.x), Y(d.z), {
        font: `800 ${fs}px "Big Shoulders Display", "Arial Narrow", sans-serif`,
        fill: d.deep, halo: 'rgba(255,253,246,.86)', haloW: Math.max(4, fs * 0.2), spacing: `${(fs * 0.12).toFixed(1)}px`,
      });
      ctx.globalAlpha = 1;
    }
    // blips
    const pulse = (t * 0.9) % 1;
    for (const b of blips) {
      if (!b) continue;
      const style = BLIP_STYLE[b.kind] || BLIP_STYLE.poi;
      const x = X(+b.x || 0), y = Y(+b.z || 0);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      if (b.kind === 'dest' || b.kind === 'mission' || b.kind === 'pickup') {
        ctx.beginPath(); ctx.arc(x, y, 13 + pulse * 16, 0, Math.PI * 2);
        ctx.strokeStyle = style.fill; ctx.globalAlpha = (1 - pulse) * 0.9; ctx.lineWidth = 3.5; ctx.stroke(); ctx.globalAlpha = 1;
      }
      drawSprite(ctx, blipSprite(b.kind), x, y, 32, style.fill);
      if (b.label) tag(ctx, b.label, x + 19, y);
    }
    // player
    const p = st.player || { x: 0, z: 0, heading: 0 };
    ctx.save();
    ctx.translate(X(+p.x || 0), Y(+p.z || 0));
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239,111,87,.28)'; ctx.fill();
    ctx.rotate(Math.PI - (+p.heading || 0));
    drawSprite(ctx, playerSprite(), 0, 0, 36, '#EF6F57');
    ctx.restore();
  }

  setData(data);

  return {
    setData, drawMini, drawFull, fitView, clampView,
    get version() { return version; },
    get land() { return land; },
    get districts() { return districts; },
    get data() { return data; },
  };
}
