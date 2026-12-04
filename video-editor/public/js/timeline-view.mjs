// Timeline: ruler + playhead, the magnetic picture track, a title lane and a sound lane.
// Every change is an op (store.run → POST /api/ops). While a pointer is down the edit is previewed on a local
// draft built with the shared applyOp, so drags are smooth and the server's answer simply replaces the draft.
// When the project changes for any other reason (the AI editor, undo, another window) the difference is animated:
// new clips drop in, removed clips collapse, touched clips flash, everything else glides to its new place.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, $, clamp, timecode, dur as fmtDur, drag, rafThrottle, modKey, esc, clock } from './util.mjs';
import { icon } from './icons.mjs';
import { popover } from './overlays.mjs';

const HEAD_W = 44, PAD = 14, TAIL = 220;
const TEXT_H = 22, TEXT_STEP = 25, AUDIO_H = 26, AUDIO_STEP = 29;
const SNAP_PX = 7;
const LOOK_DOT = { warm: '#e8a35c', cool: '#6fa8dc', vivid: '#e5484d', film: '#c9b38a', mono: '#bdbdbd', noir: '#6b6b6b', golden: '#f2c230', 'teal-shadow': '#3fb3a6', faded: '#b9b0c4' };

// ── audio peaks (waveforms) ─────────────────────────────────
const peaksCache = new Map();
function getPeaks(url, onLoad) {
  if (!url) return null;
  let e = peaksCache.get(url);
  if (!e) {
    e = { data: null, waiters: [] };
    peaksCache.set(url, e);
    if (url.startsWith('synth-peaks:')) {
      let s = [...url].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      e.data = Array.from({ length: 800 }, (_, i) => clamp(0.18 + 0.5 * Math.abs(Math.sin(i * 0.045) * Math.sin(i * 0.0071 + 1)) + r() * 0.3, 0, 1));
    } else {
      fetch(url).then((res) => (res.ok ? res.json() : null)).then((d) => {
        e.data = Array.isArray(d) ? d : (d && Array.isArray(d.peaks) ? d.peaks : []);
        e.waiters.splice(0).forEach((fn) => fn());
      }).catch(() => { e.data = []; });
    }
  }
  if (!e.data && onLoad) e.waiters.push(onLoad);
  return e.data;
}
/** Area path for peaks[from..to] in a `n`×100 box; mirrored = centred (music), otherwise sitting on the floor (clips). */
function wavePath(peaks, from, to, n, mirrored) {
  if (!peaks || !peaks.length || to <= from) return '';
  const pts = [];
  const span = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(from + i * span), b = Math.max(a + 1, Math.floor(from + (i + 1) * span));
    let m = 0;
    for (let k = a; k < b && k < peaks.length; k++) if (peaks[k] > m) m = peaks[k];
    pts.push(Math.min(1, Math.pow(m, 0.7)));
  }
  if (mirrored) {
    let d = `M0 50`;
    pts.forEach((v, i) => { d += `L${i} ${(50 - v * 48).toFixed(1)}L${i + 1} ${(50 - v * 48).toFixed(1)}`; });
    for (let i = n - 1; i >= 0; i--) d += `L${i + 1} ${(50 + pts[i] * 48).toFixed(1)}L${i} ${(50 + pts[i] * 48).toFixed(1)}`;
    return d + 'Z';
  }
  let d = 'M0 100';
  pts.forEach((v, i) => { d += `L${i} ${(100 - v * 96).toFixed(1)}L${i + 1} ${(100 - v * 96).toFixed(1)}`; });
  return d + `L${n} 100Z`;
}

function lanes(items, startOf, endOf) {
  const ends = [];
  const out = new Map();
  for (const it of [...items].sort((a, b) => startOf(a) - startOf(b))) {
    let lane = ends.findIndex((e) => e <= startOf(it) + 1e-6);
    if (lane < 0) { lane = ends.length; ends.push(0); }
    ends[lane] = endOf(it);
    out.set(it.id, lane);
  }
  return { of: out, count: Math.max(1, ends.length) };
}

export function mountTimeline(root) {
  root.innerHTML = `
    <div class="tl">
      <div class="panel-head tl-head">
        <span class="label">Timeline</span>
        <span class="tally" data-tally data-tip="Lights up while the AI editor is changing the timeline"><i></i><span class="t-off">Editor idle</span><span class="t-on">Editor cutting</span></span>
        <div class="tl-tools">
          <button class="btn ghost sm" data-act="split" data-tip="Split at playhead" data-key="S">${icon('razor', 16)}<span>Split</span></button>
          <button class="btn ghost sm icon" data-act="dup" data-tip="Duplicate" data-key="⌘D">${icon('duplicate', 16)}</button>
          <button class="btn ghost sm icon danger-ghost" data-act="del" data-tip="Delete" data-key="⌫">${icon('trash', 16)}</button>
          <span class="sep"></span>
          <button class="btn ghost sm" data-act="text" data-tip="Add a title at the playhead" data-key="T">${icon('text', 16)}<span>Title</span></button>
        </div>
        <span class="spacer"></span>
        <span class="tl-stat num" data-stat></span>
        <div class="tl-zoom">
          <button class="btn ghost sm icon" data-act="fit" data-tip="Fit to window" data-key="⇧Z">${icon('fit-width', 16)}</button>
          <button class="btn ghost sm icon" data-act="zoom-out" data-tip="Zoom out" data-key="−">${icon('zoom-out', 16)}</button>
          <input class="slider" type="range" min="0" max="1000" step="1" aria-label="Timeline zoom" data-zoom>
          <button class="btn ghost sm icon" data-act="zoom-in" data-tip="Zoom in" data-key="+">${icon('zoom-in', 16)}</button>
        </div>
      </div>
      <div class="tl-scroll">
        <div class="tl-inner">
          <div class="tl-overlay"><div class="tl-playhead"><i class="tl-playhead-cap"></i></div><div class="tl-insert"></div><div class="tl-cutflash"></div></div>
          <div class="tl-row tl-ruler-row"><div class="tl-rowhead"></div><canvas class="tl-ruler"></canvas></div>
          <div class="tl-row tl-row-text"><div class="tl-rowhead" data-tip="Titles">${icon('text', 15)}</div><div class="tl-lane" data-lane="text"></div></div>
          <div class="tl-row tl-row-main"><div class="tl-rowhead" data-tip="Picture — clips play in order">${icon('film', 15)}</div><div class="tl-lane" data-lane="main"></div></div>
          <div class="tl-row tl-row-audio"><div class="tl-rowhead" data-tip="Music and sound">${icon('music', 15)}</div><div class="tl-lane" data-lane="audio"></div></div>
        </div>
      </div>
      <div class="tl-empty"><div class="tl-empty-in">${icon('splice', 30)}<div><b>The timeline is empty</b><span>Drag clips here, press + on a clip — or just ask the Editor for a first cut.</span></div></div></div>
      <div class="tl-tip num"></div>
    </div>`;

  const tl = $('.tl', root), scroll = $('.tl-scroll', root), inner = $('.tl-inner', root);
  const overlay = $('.tl-overlay', root), playheadEl = $('.tl-playhead', root), insertEl = $('.tl-insert', root), cutFlash = $('.tl-cutflash', root);
  const ruler = $('.tl-ruler', root), rctx = ruler.getContext('2d');
  const textLane = $('[data-lane="text"]', root), mainLane = $('[data-lane="main"]', root), audioLane = $('[data-lane="audio"]', root);
  const emptyEl = $('.tl-empty', root), tip = $('.tl-tip', root), stat = $('[data-stat]', root), zoomSlider = $('[data-zoom]', root), tally = $('[data-tally]', root);

  // A zero-height sticky strip pinned to the top-left of the viewport (just right of the track headers): the playhead,
  // insertion bar and cut flash hang from it in viewport coordinates and are clipped so they never cover the headers.
  Object.assign(overlay.style, { position: 'sticky', left: HEAD_W + 'px', marginLeft: HEAD_W + 'px', top: '0', height: '0', zIndex: '16', pointerEvents: 'none', flex: 'none', clipPath: 'inset(0 0 -4000px 0)' });

  const els = { clips: new Map(), texts: new Map(), audio: new Map(), trs: new Map(), seams: new Map() };
  let last = null;            // project at the previous layout (for diffing)
  let shift = null;           // { index, px } — keeps later clips visually still while a left edge is trimmed
  let dragging = false;
  let mainH = 76;
  let animTimer = 0;
  let autoZoom = true;        // the zoom follows the length of the cut until the user zooms by hand

  // ── geometry ──────────────────────────────────────────────
  const pps = () => store.pps;
  const xOf = (t) => PAD + t * pps();
  const viewW = () => Math.max(50, scroll.clientWidth - HEAD_W);
  const timeAt = (clientX) => (clientX - mainLane.getBoundingClientRect().left - PAD) / pps();
  const ZMIN = 4, ZMAX = 600;
  const zoomToSlider = (z) => Math.round((Math.log(z / ZMIN) / Math.log(ZMAX / ZMIN)) * 1000);
  const sliderToZoom = (v) => ZMIN * Math.pow(ZMAX / ZMIN, v / 1000);

  function setAnim(on) {
    clearTimeout(animTimer);
    for (const lane of [mainLane, textLane, audioLane]) lane.classList.toggle('anim', on);
    if (on) animTimer = setTimeout(() => setAnim(false), 460);
  }
  function fitZoom({ animate = false } = {}) {
    const d = store.duration;
    if (d <= 0) return;
    if (animate) setAnim(true);
    autoZoom = true;
    store.setZoom((viewW() - PAD - 60) / d);
    scroll.scrollLeft = 0;
  }
  function zoomAround(next, clientX) {
    const rect = mainLane.getBoundingClientRect();
    const anchorX = clientX ?? (() => {
      const px = rect.left + xOf(store.playhead);
      const sr = scroll.getBoundingClientRect();
      return px > sr.left + HEAD_W && px < sr.right ? px : sr.left + HEAD_W + viewW() / 2;
    })();
    const t = (anchorX - rect.left - PAD) / pps();
    autoZoom = false;
    setAnim(false);
    store.setZoom(next);
    const sr = scroll.getBoundingClientRect();
    scroll.scrollLeft = PAD + t * pps() - (anchorX - sr.left - HEAD_W);
  }

  // ── ruler ─────────────────────────────────────────────────
  const STEPS = [[0.1, 5], [0.2, 4], [0.5, 5], [1, 5], [2, 4], [5, 5], [10, 5], [15, 3], [30, 6], [60, 6], [120, 4], [300, 5], [600, 10]];
  function paintRuler() {
    const w = viewW(), hh = 24, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (ruler.width !== Math.round(w * dpr) || ruler.height !== hh * dpr) {
      ruler.width = Math.round(w * dpr); ruler.height = hh * dpr;
      ruler.style.width = w + 'px'; ruler.style.height = hh + 'px';
    }
    const z = pps(), sl = scroll.scrollLeft;
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rctx.clearRect(0, 0, w, hh);
    const [major, sub] = STEPS.find(([s]) => s * z >= 74) || STEPS[STEPS.length - 1];
    const minor = major / sub;
    const t0 = Math.max(0, (sl - PAD) / z), t1 = (sl + w - PAD) / z;
    const d = store.duration;
    // the stretch of ruler that the cut occupies
    if (d > 0) {
      rctx.fillStyle = 'rgba(255,255,255,0.035)';
      const a = Math.max(0, PAD - sl), b = Math.min(w, PAD + d * z - sl);
      if (b > a) rctx.fillRect(a, 0, b - a, hh);
    }
    rctx.font = '500 9px "Martian Mono Variable", ui-monospace, monospace';
    rctx.textBaseline = 'alphabetic';
    for (let i = Math.floor(t0 / minor); i * minor <= t1; i++) {
      const t = i * minor, x = Math.round(PAD + t * z - sl) + 0.5;
      const isMajor = i % sub === 0;
      rctx.strokeStyle = isMajor ? '#5d5b56' : '#333337';
      rctx.beginPath(); rctx.moveTo(x, isMajor ? 13 : 19); rctx.lineTo(x, hh); rctx.stroke();
      if (isMajor) {
        rctx.fillStyle = '#85827b';
        rctx.fillText(major < 1 ? clock(t, 1) : clock(t, 0), x + 4, 11);
      }
    }
  }

  // ── playhead ──────────────────────────────────────────────
  function paintPlayhead() {
    const x = xOf(store.playhead) + (shift && store.peek ? 0 : 0) - scroll.scrollLeft;
    playheadEl.style.transform = `translateX(${x.toFixed(2)}px)`;
    playheadEl.style.height = scroll.clientHeight + 'px';
    playheadEl.style.visibility = x < -8 || x > viewW() + 8 ? 'hidden' : 'visible';
  }
  function followPlayhead(force) {
    const x = xOf(store.playhead) - scroll.scrollLeft, w = viewW();
    if (store.playing) {
      if (x > w - 24 || x < 0) scroll.scrollLeft = xOf(store.playhead) - w * 0.1;
    } else if (force && (x > w - 12 || x < 4)) scroll.scrollLeft = xOf(store.playhead) - w * 0.4;
  }

  // ── clip elements ─────────────────────────────────────────
  function makeClip(clip) {
    const el = h('div.clip', { dataset: { id: clip.id, testid: 'clip' } },
      h('div.clip-body', h('div.clip-thumbs'), h('div.clip-shade'),
        h('svg', { html: '' }),
        h('div.clip-label', h('b'), h('span.num')),
        h('div.clip-badges')),
      h('i.clip-h.l', { dataset: { edge: 'l' } }), h('i.clip-h.r', { dataset: { edge: 'r' } }));
    // (the wave svg is created with the right namespace below)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'clip-wave'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('viewBox', '0 0 160 100');
    svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    el.querySelector('svg').replaceWith(svg);
    el._k = {};
    bindClip(el, clip.id);
    return el;
  }

  function paintClip(el, clip, media, r, left, width, lead = 0) {
    el.style.left = left.toFixed(2) + 'px';
    el.style.width = Math.max(3, width).toFixed(2) + 'px';
    el.classList.toggle('narrow', width < 92);
    el.classList.toggle('tiny', width < 30);
    el.classList.toggle('is-muted', !!clip.muted);
    const k = el._k;
    const name = (media?.name || clip.mediaId).replace(/\.[a-z0-9]{2,4}$/i, '');
    const labelKey = `${name}|${r.duration.toFixed(2)}`;
    if (k.label !== labelKey) {
      k.label = labelKey;
      el.querySelector('.clip-label b').textContent = name;
      el.querySelector('.clip-label .num').textContent = fmtDur(r.duration);
    }
    const z = clip.zoom || { from: 1, to: 1 };
    const badgeKey = `${clip.speed}|${clip.look}|${clip.muted}|${clip.fit}|${z.from}|${z.to}|${clip.volume}|${media?.hasAudio}`;
    if (k.badges !== badgeKey) {
      k.badges = badgeKey;
      const b = [];
      if (clip.speed !== 1) b.push(`<span class="badge">${icon('speed', 10)}${+clip.speed.toFixed(2)}×</span>`);
      if (clip.look && clip.look !== 'none') b.push(`<span class="badge look"><i style="background:${LOOK_DOT[clip.look] || '#aaa'}"></i>${esc(T.LOOK_DEFS[clip.look]?.label || clip.look)}</span>`);
      if (clip.muted) b.push(`<span class="badge">${icon('mute', 10)}</span>`);
      else if (media?.hasAudio && Math.abs((clip.volume ?? 1) - 1) > 0.01) b.push(`<span class="badge">${icon('volume', 10)}${Math.round(clip.volume * 100)}</span>`);
      if (Math.abs(z.from - z.to) > 0.005) b.push(`<span class="badge">${icon('push-in', 10)}</span>`);
      if (clip.fit === 'contain') b.push(`<span class="badge">${icon('fit', 10)}</span>`);
      el.querySelector('.clip-badges').innerHTML = b.join('');
    }
    paintThumbs(el, clip, media, left, width, lead);
    const grade = T.lookCss(clip.look, clip.adjust);
    if (k.grade !== grade) { k.grade = grade; el.querySelector('.clip-thumbs').style.filter = grade === 'none' ? '' : grade; }
    // waveform
    const svg = el.querySelector('.clip-wave');
    if (media && media.hasAudio && media.peaksUrl && width > 24) {
      const waveKey = `${media.peaksUrl}|${clip.in}|${clip.out}|${lead}|${Math.round(width / 40)}`;
      if (k.wave !== waveKey) {
        const peaks = getPeaks(media.peaksUrl, () => { k.wave = null; schedule(); });
        if (peaks) {
          k.wave = waveKey;
          const rate = peaks.length / (media.duration || 1);
          const n = clamp(Math.round(width / 3), 12, 260);
          svg.setAttribute('viewBox', `0 0 ${n} 100`);
          const sp = clip.speed || 1;
          const a = clip.in + lead * sp, b = a + (width / pps()) * sp;
          svg.firstChild.setAttribute('d', wavePath(peaks, a * rate, Math.min(clip.out, b) * rate, n, false));
        }
      }
      svg.style.display = '';
    } else svg.style.display = 'none';
  }

  function paintThumbs(el, clip, media, left, width, lead = 0) {
    const box = el.querySelector('.clip-thumbs');
    const k = el._k;
    const th = mainH - 16;
    if (!media || media.status !== 'ready' || !media.strip) {
      const key = `p|${media?.poster}`;
      if (k.thumbs !== key) { k.thumbs = key; box.innerHTML = ''; box.style.backgroundImage = media?.poster ? `url("${media.poster}")` : ''; }
      return;
    }
    const s = media.strip;
    const tw = Math.max(8, Math.round(th * (s.w / s.h)));
    const visL = scroll.scrollLeft - 400 - left, visR = scroll.scrollLeft + viewW() + 400 - left;
    const k0 = Math.max(0, Math.floor(visL / tw)), k1 = Math.min(Math.ceil(width / tw), Math.ceil(visR / tw));
    const z = pps();
    const key = `${s.url}|${clip.in}|${clip.speed}|${lead}|${z.toFixed(3)}|${tw}|${k0}|${k1}`;
    if (k.thumbs === key) return;
    k.thumbs = key;
    box.style.backgroundImage = '';
    let html = '';
    const bw = s.cols * tw, bh = s.rows * th;
    for (let i = k0; i < k1; i++) {
      const t = clip.in + (lead + ((i + 0.5) * tw) / z) * (clip.speed || 1);
      const idx = clamp(Math.round(t / s.interval), 0, s.count - 1);
      html += `<i style="left:${i * tw}px;width:${tw}px;background-image:url('${s.url}');background-size:${bw}px ${bh}px;background-position:-${(idx % s.cols) * tw}px -${Math.floor(idx / s.cols) * th}px"></i>`;
    }
    box.innerHTML = html;
  }

  // ── layout / diff / animate ───────────────────────────────
  let scheduled = false;
  function schedule() { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; layout({ cause: 'paint' }); }); }

  function clipChanged(a, b) {
    return a.in !== b.in || a.out !== b.out || a.speed !== b.speed || a.look !== b.look || a.fit !== b.fit || a.muted !== b.muted || a.volume !== b.volume
      || a.transition?.type !== b.transition?.type || a.transition?.duration !== b.transition?.duration
      || a.zoom?.from !== b.zoom?.from || a.zoom?.to !== b.zoom?.to || JSON.stringify(a.adjust) !== JSON.stringify(b.adjust) || a.mediaId !== b.mediaId;
  }
  function flash(el, byAgent) {
    el.classList.remove('flash'); void el.offsetWidth;
    el.classList.toggle('by-agent', byAgent);
    el.classList.add('flash');
    clearTimeout(el._flashT);
    el._flashT = setTimeout(() => el.classList.remove('flash', 'by-agent'), 1000);
  }
  function enter(el, byAgent, order) {
    el.classList.add('enter');
    if (byAgent) el.classList.add('by-agent');
    el.style.animationDelay = `${Math.min(order, 14) * 55}ms`;
    setTimeout(() => { el.classList.remove('enter', 'by-agent'); el.style.animationDelay = ''; }, 1400 + Math.min(order, 14) * 55);
  }
  function leave(map, id, el, animate) {
    map.delete(id);
    if (!animate) return el.remove();
    el.classList.add('exit');
    setTimeout(() => el.remove(), 340);
  }

  function layout({ cause = 'paint' } = {}) {
    const p = store.project;
    if (!p) return;
    const structural = ['local', 'remote', 'agent', 'history', 'reset'].includes(cause);
    const animate = structural && !dragging && !!last;
    const noisy = animate && cause !== 'local';       // flash touched items only for edits the user did not just make by hand
    const byAgent = cause === 'agent';
    if (animate) setAnim(true); else if (cause === 'drag' || cause === 'zoom') setAnim(false);
    const sel = store.selection;
    const z = pps();
    const ranges = T.clipRanges(p);
    const prevClips = new Map((last?.timeline.clips || []).map((c) => [c.id, c]));
    const prevTexts = new Map((last?.timeline.texts || []).map((c) => [c.id, c]));
    const prevAudio = new Map((last?.timeline.audio || []).map((c) => [c.id, c]));
    let order = 0;

    // picture track — boxes tile the track: where two clips overlap in a transition they meet at its midpoint,
    // so both trim handles stay reachable and the splice tape sits centred on the join.
    const seen = new Set();
    const half = ranges.map((r) => (r.transition.type !== 'cut' ? r.transition.duration / 2 : 0));
    ranges.forEach((r, i) => {
      const clip = p.timeline.clips[i];
      const media = T.findMedia(p, clip.mediaId);
      let el = els.clips.get(clip.id);
      if (!el) {
        el = makeClip(clip);
        els.clips.set(clip.id, el);
        mainLane.append(el);
        if (animate) enter(el, byAgent, order++);
      } else if (noisy) {
        const was = prevClips.get(clip.id);
        if (was && clipChanged(was, clip)) flash(el, byAgent);
      }
      const lead = half[i], tail = half[i + 1] || 0;
      const left = xOf(r.start + lead) + (shift && i >= shift.index ? shift.px : 0);
      el._lead = lead;
      paintClip(el, clip, media, r, left, Math.max(0.05, r.duration - lead - tail) * z, lead);
      el.style.setProperty('--lead', (lead ? Math.max(10, lead * z) + 2 : 0).toFixed(1) + 'px');
      el.classList.toggle('sel', sel.clipIds.includes(clip.id));
      seen.add(clip.id);
    });
    for (const [id, el] of [...els.clips]) if (!seen.has(id)) leave(els.clips, id, el, animate);

    // joins: splice tape over a transition, a quiet "+" over a straight cut
    const seenTr = new Set(), seenSeam = new Set();
    ranges.forEach((r, i) => {
      if (i === 0) return;
      const clip = p.timeline.clips[i];
      const off = shift && i >= shift.index ? shift.px : 0;
      if (r.transition.type !== 'cut') {
        let el = els.trs.get(clip.id);
        if (!el) {
          el = h('div.tr', { dataset: { id: clip.id, testid: 'transition' } });
          el.addEventListener('pointerdown', (e) => e.stopPropagation());
          el.addEventListener('click', (e) => { e.stopPropagation(); transitionPop(el, clip.id); });
          els.trs.set(clip.id, el); mainLane.append(el);
        }
        const w = Math.max(20, r.transition.duration * z);
        el.style.left = (xOf(r.start) + off + (r.transition.duration * z - w) / 2).toFixed(2) + 'px';
        el.style.width = w.toFixed(2) + 'px';
        el.classList.toggle('narrow', w < 26);
        if (el._type !== r.transition.type) { el._type = r.transition.type; el.innerHTML = icon('tr-' + r.transition.type, 16); }
        el.dataset.tip = `${T.TRANSITION_DEFS[r.transition.type]?.label || r.transition.type} · ${r.transition.duration.toFixed(1)} s`;
        seenTr.add(clip.id);
      } else {
        let el = els.seams.get(clip.id);
        if (!el) {
          el = h('div.seam', { dataset: { id: clip.id, tip: 'Add a transition' } });
          el.addEventListener('pointerdown', (e) => e.stopPropagation());
          el.addEventListener('click', (e) => { e.stopPropagation(); transitionPop(el, clip.id); });
          els.seams.set(clip.id, el); mainLane.append(el);
        }
        el.style.left = (xOf(r.start) + off).toFixed(2) + 'px';
        seenSeam.add(clip.id);
      }
    });
    for (const [id, el] of [...els.trs]) if (!seenTr.has(id)) { els.trs.delete(id); el.remove(); }
    for (const [id, el] of [...els.seams]) if (!seenSeam.has(id)) { els.seams.delete(id); el.remove(); }

    // titles
    const tLanes = lanes(p.timeline.texts, (t) => t.start, (t) => t.end);
    const seenT = new Set();
    for (const t of p.timeline.texts) {
      let el = els.texts.get(t.id);
      if (!el) {
        el = h('div.tx', { dataset: { id: t.id, testid: 'text' } }, h('span', { html: icon('text', 12) }), h('span.tx-label'), h('i.tx-h.l', { dataset: { edge: 'l' } }), h('i.tx-h.r', { dataset: { edge: 'r' } }));
        bindText(el, t.id);
        els.texts.set(t.id, el); textLane.append(el);
        if (animate) enter(el, byAgent, order++);
      } else if (noisy) {
        const was = prevTexts.get(t.id);
        if (was && JSON.stringify(was) !== JSON.stringify(t)) flash(el, byAgent);
      }
      el.style.left = xOf(t.start).toFixed(2) + 'px';
      el.style.width = Math.max(8, (t.end - t.start) * z).toFixed(2) + 'px';
      el.style.top = 4 + tLanes.of.get(t.id) * TEXT_STEP + 'px';
      const label = t.text.replace(/\n/g, ' · ');
      if (el._label !== label) { el._label = label; el.querySelector('.tx-label').textContent = label; }
      el.classList.toggle('sel', sel.textIds.includes(t.id));
      seenT.add(t.id);
    }
    for (const [id, el] of [...els.texts]) if (!seenT.has(id)) leave(els.texts, id, el, animate);
    textLane.style.height = 8 + tLanes.count * TEXT_STEP - (TEXT_STEP - TEXT_H) + 'px';

    // sound
    const spans = new Map(p.timeline.audio.map((a) => [a.id, T.audioSpan(p, a)]));
    const aLanes = lanes(p.timeline.audio, (a) => spans.get(a.id).start, (a) => Math.max(spans.get(a.id).end, spans.get(a.id).start + 0.2));
    const seenA = new Set();
    for (const a of p.timeline.audio) {
      const span = spans.get(a.id);
      let el = els.audio.get(a.id);
      if (!el) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'au-wave'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('viewBox', '0 0 200 100');
        svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
        el = h('div.au', { dataset: { id: a.id, testid: 'audio' } }, svg, h('i.au-fade.in'), h('i.au-fade.out'), h('div.au-label'), h('i.au-h.l', { dataset: { edge: 'l' } }), h('i.au-h.r', { dataset: { edge: 'r' } }));
        el._k = {};
        bindAudio(el, a.id);
        els.audio.set(a.id, el); audioLane.append(el);
        if (animate) enter(el, byAgent, order++);
      } else if (noisy) {
        const was = prevAudio.get(a.id);
        if (was && JSON.stringify(was) !== JSON.stringify(a)) flash(el, byAgent);
      }
      const len = Math.max(0, span.end - span.start);
      const w = Math.max(10, len * z);
      el.style.left = xOf(span.start).toFixed(2) + 'px';
      el.style.width = w.toFixed(2) + 'px';
      el.style.top = 4 + aLanes.of.get(a.id) * AUDIO_STEP + 'px';
      el.classList.toggle('sel', sel.audioIds.includes(a.id));
      const builtin = String(a.source).startsWith('builtin:');
      const track = builtin ? (store.music.find((m) => m.id === a.source.slice(8)) || T.findMusic(a.source.slice(8))) : null;
      const media = builtin ? null : T.findMedia(p, a.source);
      const name = track?.name || media?.name || a.source;
      const labelKey = `${name}|${a.volume}|${a.duck}`;
      if (el._k.label !== labelKey) {
        el._k.label = labelKey;
        el.querySelector('.au-label').innerHTML = `${icon('music', 11)}<span>${esc(name)}</span><span class="num">${Math.round(a.volume * 100)}%${a.duck ? ' · duck' : ''}</span>`;
      }
      el.querySelector('.au-fade.in').style.width = Math.min(w / 2, (a.fadeIn || 0) * z) + 'px';
      el.querySelector('.au-fade.out').style.width = Math.min(w / 2, (a.fadeOut || 0) * z) + 'px';
      const peaksUrl = track?.peaksUrl || media?.peaksUrl || (builtin ? `synth-peaks:${a.source}` : null);
      const srcDur = span.sourceDuration || track?.duration || media?.duration || 1;
      const waveKey = `${peaksUrl}|${span.in}|${len.toFixed(2)}|${Math.round(w / 50)}`;
      if (peaksUrl && el._k.wave !== waveKey) {
        const peaks = getPeaks(peaksUrl, () => { el._k.wave = null; schedule(); });
        if (peaks && peaks.length) {
          el._k.wave = waveKey;
          const rate = peaks.length / srcDur;
          const n = clamp(Math.round(w / 3), 16, 400);
          // looping beds repeat their peaks
          const from = span.in * rate, count = len * rate;
          const src = span.loop && from + count > peaks.length ? Array.from({ length: Math.ceil(count) }, (_, i) => peaks[Math.floor(from + i) % peaks.length]) : null;
          el.querySelector('.au-wave').setAttribute('viewBox', `0 0 ${n} 100`);
          el.querySelector('.au-wave path').setAttribute('d', src ? wavePath(src, 0, src.length, n, true) : wavePath(peaks, from, from + count, n, true));
        }
      }
      seenA.add(a.id);
    }
    for (const [id, el] of [...els.audio]) if (!seenA.has(id)) leave(els.audio, id, el, animate);
    audioLane.style.minHeight = 8 + aLanes.count * AUDIO_STEP - (AUDIO_STEP - AUDIO_H) + 'px';

    // extent, empties, stats
    const d = T.timelineDuration(p);
    const lastEnd = Math.max(d, ...p.timeline.texts.map((t) => t.end), ...[...spans.values()].map((s) => s.end), 0);
    inner.style.width = Math.max(scroll.clientWidth, HEAD_W + PAD + lastEnd * z + TAIL) + 'px';
    const isEmpty = !p.timeline.clips.length && !p.timeline.texts.length && !p.timeline.audio.length;
    emptyEl.hidden = !isEmpty;
    const n = p.timeline.clips.length;
    stat.textContent = n ? `${n} clip${n === 1 ? '' : 's'} · ${timecode(d, p.settings.fps)}` : '';
    for (const b of root.querySelectorAll('[data-act="dup"],[data-act="del"]')) b.disabled = !store.selectionCount;
    root.querySelector('[data-act="split"]').disabled = !n;
    if (structural || cause === 'drag' || !last) last = p;
    paintRuler();
    paintPlayhead();
  }

  // ── pointer: picture clips ────────────────────────────────
  function showTip(e, html) {
    tip.innerHTML = html;
    tip.classList.add('on');
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px';
    tip.style.top = e.clientY - 34 + 'px';
  }
  const hideTip = () => tip.classList.remove('on');
  const snap = (t, cands) => {
    let best = null;
    for (const c of cands) if (Math.abs(c - t) * pps() <= SNAP_PX && (best == null || Math.abs(c - t) < Math.abs(best - t))) best = c;
    return best ?? t;
  };

  function bindClip(el, id) {
    drag(el, {
      threshold: 4,
      onStart: (down, ev) => {
        const p = store.project;
        const index = p.timeline.clips.findIndex((c) => c.id === id);
        if (index < 0) return false;
        const base = structuredClone(p.timeline.clips[index]);
        const range = T.clipRanges(p)[index];
        const media = T.findMedia(p, base.mediaId);
        const edge = down.target.closest('.clip-h')?.dataset.edge;
        dragging = true;
        tl.classList.add('is-dragging');
        store.setPlaying(false);
        if (edge) {
          el.classList.add(edge === 'l' ? 'trim-l' : 'trim-r');
          tl.classList.add('trimming');
          document.documentElement.style.setProperty('--drag-cursor', 'ew-resize');
          document.documentElement.classList.add('dragging');
          if (!store.selection.clipIds.includes(id)) store.select({ clipIds: [id] });
          return { mode: edge === 'l' ? 'trim-l' : 'trim-r', index, base, range, media, max: T.mediaLength(media), z: pps(), snaps: [store.playhead] };
        }
        // reorder: lift a ghost of the clip
        const rect = el.getBoundingClientRect();
        const ghost = el.cloneNode(true);
        ghost.classList.add('ghost'); ghost.classList.remove('sel', 'enter', 'flash');
        const gw = Math.min(rect.width, 170);
        Object.assign(ghost.style, { width: gw + 'px', height: rect.height + 'px', left: '0', top: '0' });
        ghost.style.setProperty('--lead', '0px');
        document.body.append(ghost);
        el.classList.add('lifting');
        document.documentElement.style.setProperty('--drag-cursor', 'grabbing');
        document.documentElement.classList.add('dragging');
        if (!store.selection.clipIds.includes(id)) store.select({ clipIds: [id] });
        return { mode: 'move', index, ghost, ox: Math.min(down.clientX - rect.left, gw * 0.5), oy: down.clientY - rect.top, slot: null };
      },
      onMove: (e, { dx, ctx }) => {
        const fps = store.fps;
        if (ctx.mode === 'move') {
          ctx.ghost.style.translate = `${e.clientX - ctx.ox}px ${e.clientY - ctx.oy}px`;
          const slot = slotAt(e.clientX, id);
          ctx.slot = slot.index === ctx.index ? null : slot.index;
          showInsert(ctx.slot == null ? null : slot.x);
          return;
        }
        const b = ctx.base, speed = b.speed || 1;
        const minSrc = T.LIMITS.minClip * Math.max(1, speed);
        const dSec = dx / ctx.z;
        if (ctx.mode === 'trim-l') {
          let edgeT = snap(ctx.range.start + dSec, e.altKey ? [] : ctx.snaps);
          let nin = clamp(b.in + (edgeT - ctx.range.start) * speed, 0, b.out - minSrc);
          nin = Math.round(nin * fps) / fps;
          nin = clamp(nin, 0, b.out - minSrc);
          ctx.value = +nin.toFixed(4);
          shift = { index: ctx.index, px: ((nin - b.in) / speed) * pps() };
          store.preview([['trim_clip', { clipId: id, in: ctx.value }]]);
          store.setPeek({ clipId: id, sourceTime: nin });
          const nd = (b.out - nin) / speed;
          showTip(e, `<b>IN</b>${timecode(nin, fps)}<span class="d">${fmtDur(nd)} (${nd - ctx.range.duration >= 0 ? '+' : '−'}${Math.abs(nd - ctx.range.duration).toFixed(2)})</span>`);
        } else {
          let edgeT = snap(ctx.range.end + dSec, e.altKey ? [] : ctx.snaps);
          let nout = clamp(b.out + (edgeT - ctx.range.end) * speed, b.in + minSrc, ctx.max || Infinity);
          nout = Math.round(nout * fps) / fps;
          nout = clamp(nout, b.in + minSrc, ctx.max || Infinity);
          ctx.value = +nout.toFixed(4);
          store.preview([['trim_clip', { clipId: id, out: ctx.value }]]);
          store.setPeek({ clipId: id, sourceTime: Math.max(b.in, nout - speed / fps) });
          const nd = (nout - b.in) / speed;
          showTip(e, `<b>OUT</b>${timecode(nout, fps)}<span class="d">${fmtDur(nd)} (${nd - ctx.range.duration >= 0 ? '+' : '−'}${Math.abs(nd - ctx.range.duration).toFixed(2)})</span>`);
        }
      },
      onEnd: (e, { ctx, cancelled }) => {
        dragging = false;
        tl.classList.remove('is-dragging', 'trimming');
        el.classList.remove('trim-l', 'trim-r', 'lifting');
        hideTip();
        if (ctx.mode === 'move') {
          ctx.ghost.remove();
          showInsert(null);
          if (!cancelled && ctx.slot != null) store.run('move_clip', { clipId: id, index: ctx.slot });
          return;
        }
        shift = null;
        store.setPeek(null);
        const key = ctx.mode === 'trim-l' ? 'in' : 'out';
        if (cancelled || ctx.value == null || Math.abs(ctx.value - ctx.base[key]) < 1e-4) { store.cancelPreview(); layout({ cause: 'local' }); return; }
        store.run('trim_clip', { clipId: id, [key]: ctx.value });
      },
      onClick: (e) => {
        const cur = store.selection.clipIds;
        if (e.shiftKey && cur.length) {
          const ids = store.project.timeline.clips.map((c) => c.id);
          const a = ids.indexOf(cur[cur.length - 1]), b = ids.indexOf(id);
          store.select({ clipIds: ids.slice(Math.min(a, b), Math.max(a, b) + 1) }, { additive: true });
        } else if (modKey(e)) store.toggleSelect('clip', id);
        else store.select({ clipIds: [id] });
      },
    });
    el.addEventListener('dblclick', (e) => { if (!e.target.closest('.clip-h')) store.seek(Math.max(0, timeAt(e.clientX))); });
  }

  /** Where a clip dropped at clientX would land: `index` among the other clips, `x` for the indicator (lane px). */
  function slotAt(clientX, excludeId) {
    const p = store.project;
    const all = T.clipRanges(p);
    const others = all.filter((r) => r.id !== excludeId);
    const x = clientX - mainLane.getBoundingClientRect().left;
    let k = others.findIndex((r) => x < (xOf(r.start) + xOf(r.end)) / 2);
    if (k < 0) k = others.length;
    let ix;
    if (!others.length) ix = xOf(0);
    else if (k < others.length) ix = xOf(others[k].start);
    else ix = xOf(others[others.length - 1].end);
    return { index: k, x: ix };
  }
  function showInsert(laneX) {
    if (laneX == null) { insertEl.classList.remove('on'); return; }
    const laneTop = mainLane.offsetTop - scroll.scrollTop;
    insertEl.style.left = laneX - scroll.scrollLeft + 'px';
    insertEl.style.top = laneTop + 2 + 'px';
    insertEl.style.height = mainLane.offsetHeight - 4 + 'px';
    insertEl.classList.add('on');
  }

  // ── pointer: titles ───────────────────────────────────────
  function bindText(el, id) {
    drag(el, {
      threshold: 3,
      cursor: 'grabbing',
      onStart: (down) => {
        const base = structuredClone(T.findText(store.project, id));
        if (!base) return false;
        dragging = true; tl.classList.add('is-dragging');
        const edge = down.target.closest('.tx-h')?.dataset.edge;
        if (edge) document.documentElement.style.setProperty('--drag-cursor', 'ew-resize');
        if (!store.selection.textIds.includes(id)) store.select({ textIds: [id] });
        const p = store.project;
        const snaps = [store.playhead, 0, T.timelineDuration(p), ...T.clipStarts(p), ...p.timeline.texts.filter((t) => t.id !== id).flatMap((t) => [t.start, t.end])];
        return { base, mode: edge ? 'trim-' + edge : 'move', z: pps(), snaps };
      },
      onMove: (e, { dx, ctx }) => {
        const b = ctx.base, d = dx / ctx.z, len = b.end - b.start, sn = e.altKey ? [] : ctx.snaps;
        let start = b.start, end = b.end;
        if (ctx.mode === 'move') {
          start = snap(b.start + d, sn);
          if (start === b.start + d) { const e2 = snap(b.end + d, sn); start = e2 - len; }
          start = Math.max(0, start); end = start + len;
        } else if (ctx.mode === 'trim-l') start = clamp(snap(b.start + d, sn), 0, b.end - T.LIMITS.minText);
        else end = Math.max(b.start + T.LIMITS.minText, snap(b.end + d, sn));
        ctx.args = { textId: id, start: +start.toFixed(3), end: +end.toFixed(3) };
        store.preview([['update_text', ctx.args]]);
        showTip(e, `<b>${ctx.mode === 'trim-r' ? 'END' : 'START'}</b>${timecode(ctx.mode === 'trim-r' ? end : start, store.fps)}<span class="d">${fmtDur(end - start)}</span>`);
      },
      onEnd: (e, { ctx, cancelled }) => {
        dragging = false; tl.classList.remove('is-dragging'); hideTip();
        if (cancelled || !ctx.args || (ctx.args.start === ctx.base.start && ctx.args.end === ctx.base.end)) return store.cancelPreview();
        store.run('update_text', ctx.args);
      },
      onClick: (e) => {
        if (modKey(e) || e.shiftKey) store.toggleSelect('text', id); else store.select({ textIds: [id] });
      },
    });
    el.addEventListener('dblclick', () => {
      store.select({ textIds: [id] });
      store.setLeftTab('inspect');
      store.emit('focus-text', id);
    });
  }

  // ── pointer: sound ────────────────────────────────────────
  function bindAudio(el, id) {
    drag(el, {
      threshold: 3,
      cursor: 'grabbing',
      onStart: (down) => {
        const p = store.project;
        const base = structuredClone(T.findAudio(p, id));
        if (!base) return false;
        dragging = true; tl.classList.add('is-dragging');
        const edge = down.target.closest('.au-h')?.dataset.edge;
        if (edge) document.documentElement.style.setProperty('--drag-cursor', 'ew-resize');
        if (!store.selection.audioIds.includes(id)) store.select({ audioIds: [id] });
        return { base, span: T.audioSpan(p, base), mode: edge ? 'trim-' + edge : 'move', z: pps(), snaps: [store.playhead, 0, T.timelineDuration(p), ...T.clipStarts(p)] };
      },
      onMove: (e, { dx, ctx }) => {
        const b = ctx.base, sp = ctx.span, d = dx / ctx.z, sn = e.altKey ? [] : ctx.snaps;
        let args;
        if (ctx.mode === 'move') {
          args = { audioId: id, start: +Math.max(0, snap(b.start + d, sn)).toFixed(3) };
          showTip(e, `<b>START</b>${timecode(args.start, store.fps)}`);
        } else if (ctx.mode === 'trim-l') {
          const len = sp.end - sp.start;
          const delta = clamp(snap(b.start + d, sn) - b.start, -Math.min(b.start, b.in), Math.max(0, len - 0.25));
          args = { audioId: id, start: +(b.start + delta).toFixed(3), in: +(b.in + delta).toFixed(3) };
          showTip(e, `<b>START</b>${timecode(args.start, store.fps)}`);
        } else {
          let end = Math.max(sp.start + 0.25, snap(sp.end + d, sn));
          let out = b.in + (end - b.start);
          if (!sp.loop && sp.sourceDuration) out = Math.min(out, sp.sourceDuration);
          args = { audioId: id, out: +out.toFixed(3) };
          showTip(e, `<b>END</b>${timecode(b.start + (out - b.in), store.fps)}`);
        }
        ctx.args = args;
        store.preview([['update_audio', args]]);
      },
      onEnd: (e, { ctx, cancelled }) => {
        dragging = false; tl.classList.remove('is-dragging'); hideTip();
        if (cancelled || !ctx.args) return store.cancelPreview();
        store.run('update_audio', ctx.args);
      },
      onClick: (e) => {
        if (modKey(e) || e.shiftKey) store.toggleSelect('audio', id); else store.select({ audioIds: [id] });
      },
    });
  }

  // ── transitions popover ───────────────────────────────────
  function transitionPop(anchor, clipId) {
    const get = () => T.findClip(store.project, clipId);
    if (!get()) return;
    store.select({ clipIds: [clipId] });
    popover(anchor, () => {
      const grid = h('div.tr-grid');
      const durLabel = h('span.num');
      const slider = h('input.slider', { type: 'range', min: 0.1, max: T.LIMITS.maxTransition, step: 0.05 });
      const paint = () => {
        const c = get(); if (!c) return;
        const cur = c.transition?.type || 'cut';
        for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.type === cur));
        const d = c.transition?.duration || T.LIMITS.defaultTransition;
        slider.value = d; slider.disabled = cur === 'cut';
        slider.style.setProperty('--pct', ((d - 0.1) / (T.LIMITS.maxTransition - 0.1)) * 100 + '%'); slider.style.setProperty('--from', '0%');
        durLabel.textContent = cur === 'cut' ? '—' : d.toFixed(2) + ' s';
      };
      for (const type of T.TRANSITIONS) {
        grid.append(h('button.tr-opt', { dataset: { type }, html: `${icon('tr-' + type, 22)}<span>${esc(T.TRANSITION_DEFS[type].label.replace('Fade through black', 'Fade').replace('Cross dissolve', 'Dissolve'))}</span>`,
          onclick: async () => { const c = get(); await store.run('update_clip', { clipId, transition: { type, duration: c?.transition?.duration || T.LIMITS.defaultTransition } }); paint(); } }));
      }
      slider.addEventListener('input', () => { store.preview([['update_clip', { clipId, transition: { type: get().transition.type, duration: +slider.value } }]]); paint(); });
      slider.addEventListener('change', async () => { await store.run('update_clip', { clipId, transition: { type: get().transition.type, duration: +slider.value } }); paint(); slider.blur(); });
      paint();
      return h('div.tr-pop', h('div.label', { style: { marginBottom: '8px' } }, 'Transition into this clip'), grid, h('div.row', h('span.label', 'Length'), slider, durLabel));
    }, { align: 'left' });
  }

  // ── scrubbing on the ruler, the cap and empty lane ────────
  const scrubStart = (down) => { store.setPlaying(false); store.seek(Math.max(0, timeAt(down.clientX))); return {}; };
  const scrubMove = (e) => store.seek(Math.max(0, timeAt(e.clientX)));
  for (const target of [ruler, $('.tl-playhead-cap', root)]) drag(target, { threshold: 0, cursor: 'ew-resize', onStart: scrubStart, onMove: scrubMove, onClick: scrubMove });
  for (const lane of [mainLane, textLane, audioLane]) {
    drag(lane, {
      threshold: 2,
      cursor: 'ew-resize',
      onStart: (down) => (down.target === lane ? scrubStart(down) : false),
      onMove: scrubMove,
      onClick: (e, down) => { if (down.target === lane) { store.clearSelection(); store.seek(Math.max(0, timeAt(e.clientX))); } },
    });
  }

  // ── toolbar, zoom, wheel ──────────────────────────────────
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'split') actions.split();
    else if (a === 'dup') actions.duplicateSelection();
    else if (a === 'del') actions.deleteSelection();
    else if (a === 'text') actions.addText();
    else if (a === 'fit') fitZoom({ animate: true });
    else if (a === 'zoom-in') zoomAround(pps() * 1.35);
    else if (a === 'zoom-out') zoomAround(pps() / 1.35);
  });
  zoomSlider.addEventListener('input', () => zoomAround(sliderToZoom(+zoomSlider.value)));
  zoomSlider.addEventListener('change', () => zoomSlider.blur());
  scroll.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomAround(pps() * Math.exp(-clamp(e.deltaY, -24, 24) * 0.012), e.clientX);   // pinch sends small deltas; a wheel notch is capped
    } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scroll.scrollHeight <= scroll.clientHeight + 1) {
      e.preventDefault();
      scroll.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  const onScroll = rafThrottle(() => { paintRuler(); paintPlayhead(); for (const [id, el] of els.clips) { const p = store.project; const i = p.timeline.clips.findIndex((c) => c.id === id); if (i >= 0) paintThumbs(el, p.timeline.clips[i], T.findMedia(p, p.timeline.clips[i].mediaId), parseFloat(el.style.left), parseFloat(el.style.width), el._lead || 0); } });
  scroll.addEventListener('scroll', onScroll, { passive: true });

  function measure() {
    const avail = scroll.clientHeight - 24 - 30 - 38 - 12 - 12;
    const next = clamp(Math.round(avail), 62, 148);
    if (next !== mainH) { mainH = next; tl.style.setProperty('--main-h', mainH + 'px'); for (const el of els.clips.values()) el._k.thumbs = null; }
  }
  new ResizeObserver(() => { measure(); layout({ cause: 'paint' }); }).observe(scroll);

  // ── drop target for the bin and the music list ────────────
  store.dnd = {
    hover(pt, payload) {
      const r = scroll.getBoundingClientRect();
      const inside = pt.x >= r.left && pt.x <= r.right && pt.y >= r.top - 30 && pt.y <= r.bottom;
      audioLane.classList.remove('drop-on');
      if (!inside) { showInsert(null); return false; }
      if (payload.kind === 'audio') { showInsert(null); audioLane.classList.add('drop-on'); return true; }
      showInsert(slotAt(pt.x, null).x);
      return true;
    },
    drop(pt, payload) {
      const ok = this.hover(pt, payload);
      this.leave();
      if (!ok) return;
      if (payload.kind === 'audio') {
        let t = Math.max(0, timeAt(pt.x));
        if (t * pps() < 24 || t > store.duration) t = 0;
        actions.addAudio(payload.source, +t.toFixed(2));
      } else actions.addClip(payload.mediaId, slotAt(pt.x, null).index);
    },
    leave() { showInsert(null); audioLane.classList.remove('drop-on'); },
  };

  // ── wiring ────────────────────────────────────────────────
  store.on('project', (e) => {
    const had = e.prev?.timeline.clips.length || 0, has = e.next.timeline.clips.length;
    layout(e);
    if (e.cause === 'drag' || !has) return;
    // Keep the whole cut in view while it is being built (by hand or by the AI editor) — unless the user has zoomed.
    const content = PAD + store.duration * pps(), w = viewW();
    if (!had && e.cause !== 'history') return fitZoom({ animate: true });
    if (autoZoom && (content > w - 30 || content < w * 0.45)) return fitZoom({ animate: true });
    if (!autoZoom && e.prev && (e.cause === 'local' || e.cause === 'agent')) {
      // zoomed in by hand: at least bring a newly added clip into view
      const before = new Set(e.prev.timeline.clips.map((c) => c.id));
      const fresh = T.clipRanges(e.next).find((r) => !before.has(r.id));
      if (fresh) {
        const x0 = xOf(fresh.start), x1 = xOf(fresh.end);
        if (x1 > scroll.scrollLeft + w || x0 < scroll.scrollLeft) scroll.scrollTo({ left: Math.max(0, x0 - 60), behavior: 'smooth' });
      }
    }
  });
  store.on('selection', () => layout({ cause: 'paint' }));
  store.on('zoom', (z) => { zoomSlider.value = zoomToSlider(z); zoomSlider.style.setProperty('--pct', zoomToSlider(z) / 10 + '%'); zoomSlider.style.setProperty('--from', '0%'); layout({ cause: 'zoom' }); });
  store.on('playhead', () => { paintPlayhead(); followPlayhead(!dragging); });
  store.on('music', () => { for (const el of els.audio.values()) el._k = {}; layout({ cause: 'paint' }); });
  store.on('media', () => schedule());
  store.on('agent-state', (a) => {
    tally.classList.toggle('on', !!a.busy);
    tl.classList.toggle('agent-on', !!a.busy);
  });
  store.on('cut-flash', ({ time }) => {
    cutFlash.style.left = xOf(time) - scroll.scrollLeft + 'px';
    cutFlash.style.top = mainLane.offsetTop - scroll.scrollTop + 'px';
    cutFlash.style.height = mainLane.offsetHeight + 'px';
    cutFlash.classList.remove('go'); void cutFlash.offsetWidth; cutFlash.classList.add('go');
  });
  store.on('timeline-zoom', (dir) => (dir === 'fit' ? fitZoom({ animate: true }) : zoomAround(pps() * (dir > 0 ? 1.35 : 1 / 1.35))));

  document.fonts?.ready.then(() => paintRuler());
  measure();
  zoomSlider.value = zoomToSlider(pps());
  zoomSlider.style.setProperty('--pct', zoomToSlider(pps()) / 10 + '%'); zoomSlider.style.setProperty('--from', '0%');
  layout({ cause: 'paint' });
  requestAnimationFrame(() => { measure(); if (store.duration > 0) fitZoom(); else layout({ cause: 'paint' }); });
}
