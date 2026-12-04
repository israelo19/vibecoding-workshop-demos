// Program monitor — plays the edit straight from the proxies, no rendering.
//
// A wall clock drives the playhead; `resolveAt()` from the shared timeline says what should be on screen, and a
// small pool of stacked <video> layers is slaved to it. The clip after the current one is always loaded and
// pre-seeked on a hidden layer, so a cut is just "show the other layer and press play". Transitions, looks,
// slow zoom and fit are CSS on the layers; text is drawn on a canvas with the exporter's own layout code.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, $, clamp, timecode, drag } from './util.mjs';
import { icon } from './icons.mjs';
import { SynthVideo } from './synth.mjs';
import { drawText, loadTextFonts, textFontEpoch } from './textfx.mjs';
import { createGrade } from './grade.mjs';

const POOL = 8;   // enough layers that each source usually keeps its own decoder warm (so a cut is never a reload)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ───────────────────────────────────────────────────────────── audio rig
// Clip sound and music run through Web Audio so volumes above 1, fades and ducking behave like the export.
class AudioRig {
  constructor() { this.ctx = null; this.nodes = new WeakMap(); this.failed = false; this.duck = 1; }
  ensure() {
    if (this.ctx || this.failed) return this.ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.clipBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.buf = new Float32Array(this.analyser.fftSize);
      this.clipBus.connect(this.ctx.destination);
      this.clipBus.connect(this.analyser);
      this.musicBus.connect(this.ctx.destination);
    } catch { this.failed = true; this.ctx = null; }
    return this.ctx;
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  attach(el, bus) {
    if (!this.ctx || this.nodes.has(el)) return;
    try {
      const src = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      src.connect(gain).connect(bus === 'music' ? this.musicBus : this.clipBus);
      this.nodes.set(el, gain);
      el.volume = 1;
    } catch { /* already attached elsewhere — fall back to element volume */ }
  }
  setGain(el, g) {
    const node = this.nodes.get(el);
    if (node) {
      if (Math.abs(node.gain.value - g) > 0.002) node.gain.setTargetAtTime(g, this.ctx.currentTime, 0.015);
    } else {
      const v = clamp(g, 0, 1);
      if (Math.abs(el.volume - v) > 0.002) el.volume = v;
    }
  }
  /** Sidechain-style duck factor for music, keyed off the level of the clip bus (mirrors the export's compressor). */
  duckFactor(dt, fallbackLoud) {
    let target = 1;
    if (this.ctx && this.ctx.state === 'running') {
      this.analyser.getFloatTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(sum / this.buf.length);
      const threshold = 0.035, ratio = 5;
      if (rms > threshold) target = Math.pow(rms / threshold, 1 / ratio - 1);
    } else if (fallbackLoud) target = 0.42;
    const tau = target < this.duck ? 0.04 : 0.6;
    this.duck += (target - this.duck) * (1 - Math.exp(-dt / tau));
    return this.duck;
  }
}

// ───────────────────────────────────────────────────────────── one picture layer
let layerSeq = 0;
class Layer {
  constructor(host, rig, onReady) {
    this.rig = rig;
    this.grade = createGrade(`lyr-grade-${++layerSeq}`);
    this.root = h('div.lyr');
    this.zoomEl = h('div.lyr-zoom');
    this.blur = h('canvas.lyr-blur', { width: 96, height: 54 });
    this.video = h('video.lyr-media', { playsInline: true, preload: 'auto', hidden: true });
    this.video.disablePictureInPicture = true;
    this.img = h('img.lyr-media', { hidden: true, alt: '', draggable: false });
    this.vig = h('div.lyr-vig');
    this.zoomEl.append(this.blur, this.video, this.img, this.vig);
    this.root.append(this.zoomEl);
    host.append(this.root);
    this.synth = null;
    this.kind = null; this.mediaId = null; this.clipId = null; this.url = null;
    this.lastUsed = 0;
    this.pendingSeek = null;
    this.wantTime = null;
    this.css = {};
    this.blurT = -1;
    this.video.addEventListener('seeked', () => {
      if (this.pendingSeek != null) { const t = this.pendingSeek; this.pendingSeek = null; this._setTime(t); }
      onReady();
    });
    this.video.addEventListener('loadedmetadata', () => {
      if (this.wantTime != null) { const t = this.wantTime; this.wantTime = null; this._setTime(t); }
    });
    this.video.addEventListener('loadeddata', onReady);
    this.video.addEventListener('canplay', onReady);
    this.video.addEventListener('error', () => { if (this.video.getAttribute('src')) console.warn('[monitor] could not load', this.video.currentSrc); });
    this.img.addEventListener('load', onReady);
  }

  get el() { return this.kind === 'synth' ? this.synth : this.kind === 'image' ? null : this.video; }
  get mediaEl() { return this.kind === 'synth' ? this.synth.el : this.kind === 'image' ? this.img : this.video; }

  assign(clip, media) {
    this.clipId = clip.id;
    if (this.mediaId === media.id && this.url === media.url) return;
    this.mediaId = media.id;
    this.url = media.url;
    this.pendingSeek = null; this.wantTime = null; this.blurT = -1;
    const synth = typeof media.url === 'string' && media.url.startsWith('synth:');
    const kind = synth ? 'synth' : media.kind === 'image' ? 'image' : 'video';
    this.kind = kind;
    this.video.hidden = kind !== 'video';
    this.img.hidden = kind !== 'image';
    if (this.synth) this.synth.el.hidden = kind !== 'synth';
    if (kind !== 'video' && this.video.getAttribute('src')) { this.video.pause(); this.video.removeAttribute('src'); this.video.load(); }
    if (kind === 'synth') {
      if (!this.synth) { this.synth = new SynthVideo(); this.zoomEl.insertBefore(this.synth.el, this.vig); }
      this.synth.el.hidden = false;
      this.synth.pause();
      this.synth.load(media.synth || { scene: media.url.slice(6), name: media.name, duration: media.duration, width: media.width, height: media.height });
    } else if (kind === 'image') {
      this.img.src = media.url || media.poster || '';
    } else {
      this.video.pause();
      this.video.src = media.url;
      this.video.load();
    }
    this.aspect = media.width && media.height ? media.width / media.height : 16 / 9;
  }

  release() {
    this.clipId = null;
    const e = this.el;
    if (e && !e.paused) e.pause();
  }

  _setTime(t) {
    try { this.video.currentTime = t; } catch { /* not seekable yet */ }
  }
  seek(t) {
    if (this.kind === 'synth') { this.synth.currentTime = t; return; }
    if (this.kind !== 'video') return;
    const v = this.video;
    if (v.readyState < 1) { this.wantTime = t; return; }
    if (v.seeking) { this.pendingSeek = t; return; }
    this._setTime(t);
  }
  get time() {
    if (this.kind === 'synth') return this.synth.currentTime;
    if (this.kind !== 'video') return 0;
    if (this.pendingSeek != null) return this.pendingSeek;
    if (this.wantTime != null) return this.wantTime;
    return this.video.currentTime;
  }
  get ready() {
    if (this.kind === 'video') return this.video.readyState >= 2 && !this.video.seeking;
    if (this.kind === 'image') return this.img.complete;
    return true;
  }

  /** Slave this layer to a source time. `play` = forward playback at `rate` (clip speed × shuttle). */
  sync(ts, { play, rate, frame }) {
    const e = this.el;
    if (!e) return;
    if (play) {
      const r = clamp(rate, 0.0625, 16);
      if (this.kind === 'synth') e.setRate(r); else if (e.playbackRate !== r) e.playbackRate = r;
      if (e.paused) {
        if (Math.abs(this.time - ts) > 0.045) this.seek(ts);
        const p = e.play();
        if (p && p.catch) p.catch(() => {});
      } else if (!e.seeking) {
        const drift = this.time - ts;
        if (Math.abs(drift) > Math.max(0.14, 0.11 * r)) this.seek(ts + 0.03 * r);
      }
    } else {
      if (!e.paused) e.pause();
      if (Math.abs(this.time - ts) > frame * 0.45) this.seek(ts);
    }
  }

  set(prop, value) {
    if (this.css[prop] === value) return;
    this.css[prop] = value;
    if (prop === 'zoom') this.zoomEl.style.transform = value;
    else if (prop === 'grade') this.zoomEl.style.filter = value;
    else if (prop === 'vig') this.vig.style.opacity = value;
    else if (prop === 'contain') this.root.classList.toggle('contain', value);
    else this.root.style[prop] = value;
  }

  /** Blurred cover-crop of the current frame, shown behind a `contain` clip. */
  paintBackdrop(frameAspect) {
    const src = this.mediaEl;
    const t = this.kind === 'image' ? 0 : this.time;
    if (!src || (this.kind === 'video' && this.video.readyState < 2)) return;
    if (Math.abs(t - this.blurT) < 1 / 50 && this.blurA === frameAspect) return;
    const w = 96, hh = Math.max(8, Math.round(96 / frameAspect));
    if (this.blur.height !== hh) this.blur.height = hh;
    const sw = this.kind === 'video' ? this.video.videoWidth : this.kind === 'image' ? this.img.naturalWidth : src.width;
    const sh = this.kind === 'video' ? this.video.videoHeight : this.kind === 'image' ? this.img.naturalHeight : src.height;
    if (!sw || !sh) return;
    const sa = sw / sh;
    let cw = sw, ch = sh, cx = 0, cy = 0;
    if (sa > frameAspect) { cw = sh * frameAspect; cx = (sw - cw) / 2; } else { ch = sw / frameAspect; cy = (sh - ch) / 2; }
    try { this.blur.getContext('2d').drawImage(src, cx, cy, cw, ch, 0, 0, w, hh); this.blurT = t; this.blurA = frameAspect; } catch { /* frame not ready */ }
  }
}

// ───────────────────────────────────────────────────────────── the monitor
export function mountMonitor(root) {
  root.innerHTML = `
    <div class="mon no-anim">
      <div class="mon-stage">
        <div class="mon-meta"><span class="label">Program</span><span class="num" data-meta></span></div>
        <div class="mon-marks"><i></i><i></i><i></i><i></i></div>
        <div class="mon-frame">
          <div class="mon-layers"></div>
          <div class="mon-wash"></div>
          <canvas class="mon-text"></canvas>
          <div class="mon-empty">
            <div class="mon-empty-in">
              <svg width="76" height="76" viewBox="0 0 76 76" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                <circle cx="38" cy="38" r="27"/><circle cx="38" cy="38" r="17"/><path d="M38 2v72M2 38h72"/><path d="M11 11l8 8M65 11l-8 8M11 65l8-8M65 65l-8-8"/>
              </svg>
              <b>No picture yet</b>
              <span>Add a clip from the bin, or ask the Editor for a first cut.</span>
            </div>
          </div>
          <div class="mon-osd"></div>
        </div>
      </div>
      <div class="mon-scrub" data-tip="Scrub the whole cut"><div class="mon-scrub-rail"></div><div class="mon-scrub-head"></div></div>
      <div class="mon-transport">
        <div class="mon-tc"><span class="tc now" data-testid="timecode">00:00:00</span><span class="tc total"></span></div>
        <div class="mon-controls">
          <button class="btn ghost icon" data-act="cut-prev" data-tip="Previous cut" data-key="↑">${icon('cut-prev', 18)}</button>
          <button class="btn ghost icon" data-act="frame-back" data-tip="Back one frame" data-key="←">${icon('frame-back', 18)}</button>
          <button class="btn icon mon-play" data-act="play" data-tip="Play / pause" data-key="Space" aria-label="Play">${icon('play', 20)}</button>
          <button class="btn ghost icon" data-act="frame-fwd" data-tip="Forward one frame" data-key="→">${icon('frame-fwd', 18)}</button>
          <button class="btn ghost icon" data-act="cut-next" data-tip="Next cut" data-key="↓">${icon('cut-next', 18)}</button>
        </div>
        <div class="mon-right">
          <span class="mon-rate num"></span>
          <button class="btn ghost icon" data-act="loop" data-tip="Loop playback" data-key="⇧L" aria-pressed="false">${icon('loop', 17)}</button>
          <button class="btn ghost icon" data-act="full" data-tip="Fullscreen" data-key="F">${icon('fullscreen', 17)}</button>
        </div>
      </div>
    </div>`;

  const mon = $('.mon', root), stage = $('.mon-stage', root), frame = $('.mon-frame', root), marks = $('.mon-marks', root);
  const layersHost = $('.mon-layers', root), wash = $('.mon-wash', root), textCanvas = $('.mon-text', root);
  const empty = $('.mon-empty', root), osd = $('.mon-osd', root), meta = $('[data-meta]', root);
  const tcNow = $('.mon-tc .now', root), tcTotal = $('.mon-tc .total', root);
  const playBtn = $('.mon-play', root), rateEl = $('.mon-rate', root), loopBtn = $('[data-act="loop"]', root);
  const scrub = $('.mon-scrub', root), rail = $('.mon-scrub-rail', root), head = $('.mon-scrub-head', root);
  const tctx = textCanvas.getContext('2d');

  const rig = new AudioRig();
  let dirty = 3;
  const wake = () => { dirty = Math.max(dirty, 2); };
  const layers = Array.from({ length: POOL }, () => new Layer(layersHost, rig, wake));
  const music = new Map(); // audio item id → { el, src }
  let frameW = 0, frameH = 0, lastTick = 0, textKey = '', stallSince = 0, drawnTexts = 0;

  // ── layout ────────────────────────────────────────────────
  function fitFrame() {
    const s = store.project.settings;
    const aspect = s.width / s.height;
    const fs = document.fullscreenElement === stage;
    const padX = fs ? 0 : 26, padTop = fs ? 0 : 30, padBot = fs ? 0 : 16;
    const aw = Math.max(40, stage.clientWidth - padX * 2), ah = Math.max(40, stage.clientHeight - padTop - padBot);
    let w = aw, hh = w / aspect;
    if (hh > ah) { hh = ah; w = hh * aspect; }
    w = Math.round(w); hh = Math.round(hh);
    if (w === frameW && hh === frameH) return;
    frameW = w; frameH = hh;
    const cy = fs ? '50%' : `calc(50% + ${(padTop - padBot) / 2}px)`;
    for (const el of [frame, marks]) { el.style.width = w + 'px'; el.style.height = hh + 'px'; el.style.top = cy; }
    frame.style.setProperty('--fw', w + 'px');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    textCanvas.width = Math.round(w * dpr); textCanvas.height = Math.round(hh * dpr);
    textKey = '';
    meta.textContent = `${s.width}×${s.height} · ${s.fps} fps`;
    wake();
  }
  new ResizeObserver(() => { mon.classList.add('no-anim'); fitFrame(); requestAnimationFrame(() => mon.classList.remove('no-anim')); }).observe(stage);
  document.addEventListener('fullscreenchange', () => {
    mon.classList.add('no-anim'); frameW = 0; fitFrame();
    $('[data-act="full"]', root).innerHTML = icon(document.fullscreenElement ? 'fullscreen-exit' : 'fullscreen', 17);
    requestAnimationFrame(() => mon.classList.remove('no-anim'));
  });

  // ── transport UI ──────────────────────────────────────────
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'play') actions.togglePlay();
    else if (a === 'frame-back') actions.step(-1);
    else if (a === 'frame-fwd') actions.step(1);
    else if (a === 'cut-prev') actions.jumpCut(-1);
    else if (a === 'cut-next') actions.jumpCut(1);
    else if (a === 'loop') store.setLoop(!store.loop);
    else if (a === 'full') toggleFullscreen();
  });
  frame.addEventListener('click', () => { if (store.duration > 0) { actions.togglePlay(); flashOsd(store.playing ? 'play' : 'pause'); } });
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else stage.requestFullscreen?.().catch(() => {});
  }
  store.on('fullscreen', toggleFullscreen);
  function flashOsd(name) {
    osd.innerHTML = icon(name, 30);
    osd.classList.remove('flash'); void osd.offsetWidth; osd.classList.add('flash');
  }

  drag(scrub, {
    threshold: 0,
    onStart: (down) => { seekScrub(down); return {}; },
    onMove: (e) => seekScrub(e),
    onClick: (e) => seekScrub(e),
  });
  function seekScrub(e) {
    const r = rail.getBoundingClientRect();
    store.seek(clamp((e.clientX - r.left) / r.width, 0, 1) * store.duration);
  }

  function paintTransport() {
    const fps = store.fps, d = store.duration;
    tcNow.textContent = timecode(store.playhead, fps);
    tcTotal.textContent = d > 0 ? `/ ${timecode(d, fps)}` : '';
    const w = rail.clientWidth || 1;
    head.style.transform = `translateX(${d > 0 ? (store.playhead / d) * w : 0}px)`;
  }
  function paintScrubSegments() {
    const p = store.project, d = T.timelineDuration(p);
    const sel = new Set(store.selection.clipIds);
    rail.replaceChildren(...(d > 0 ? T.clipRanges(p).map((r, i, all) => {
      const end = all[i + 1] ? all[i + 1].start : r.end;
      return h('i.mon-scrub-seg', { class: sel.has(r.id) ? 'sel' : '', style: { left: (r.start / d) * 100 + '%', width: ((end - r.start) / d) * 100 + '%' } });
    }) : []));
  }
  function paintPlayState() {
    playBtn.innerHTML = icon(store.playing ? 'pause' : 'play', 20);
    playBtn.setAttribute('aria-label', store.playing ? 'Pause' : 'Play');
    const r = store.rate;
    rateEl.classList.toggle('on', store.playing && r !== 1);
    rateEl.textContent = r < 0 ? `◀ ${Math.abs(r)}×` : `${r}×`;
    loopBtn.setAttribute('aria-pressed', String(store.loop));
    loopBtn.classList.toggle('on', store.loop);
  }

  // ── music elements ────────────────────────────────────────
  function musicUrl(item) {
    if (String(item.source).startsWith('builtin:')) {
      const id = item.source.slice(8);
      return store.music.find((m) => m.id === id)?.url || null;
    }
    const m = T.findMedia(store.project, item.source);
    if (!m || (typeof m.url === 'string' && m.url.startsWith('synth:'))) return null;
    return m.url || null;
  }
  // One <audio> per sound source, kept for the life of the page (a bed that was removed and added again is instant,
  // and nothing is ever torn down mid-download). Items on the timeline borrow the element for their source.
  const players = new Map(); // url → [Audio…]
  function syncMusicElements() {
    const items = store.project.timeline.audio;
    for (const m of music.values()) m.keep = false;
    const inUse = new Set();
    for (const item of items) {
      const url = musicUrl(item);
      let m = music.get(item.id);
      if (m && m.src !== url) { m.el.pause(); music.delete(item.id); m = null; }
      if (!url) continue;
      if (!m) {
        const pool = players.get(url) || players.set(url, []).get(url);
        let el = pool.find((x) => !inUse.has(x) && ![...music.values()].some((o) => o.el === x));
        if (!el) { el = new Audio(); el.preload = 'auto'; el.src = url; pool.push(el); }
        m = { el, src: url };
        music.set(item.id, m);
      }
      m.keep = true;
      inUse.add(m.el);
    }
    for (const [id, m] of music) if (!m.keep) { m.el.pause(); music.delete(id); }
  }

  // ── the tick ──────────────────────────────────────────────
  function layerFor(clip, media, ts, used) {
    let L = layers.find((l) => l.clipId === clip.id && !used.has(l));
    if (!L) {
      const free = layers.filter((l) => !used.has(l));
      if (!free.length) return null;
      // prefer a layer that already holds this source (a seek, not a load), then one never used, then the stalest
      const byAge = (a, b) => a.lastUsed - b.lastUsed;
      L = free.filter((l) => l.mediaId === media.id && l.url === media.url).sort(byAge)[0]
        || free.find((l) => l.mediaId == null)
        || free.sort(byAge)[0];
      L.assign(clip, media);
      L.seek(ts);
    } else if (L.mediaId !== media.id || L.url !== media.url) {
      L.assign(clip, media);
      L.seek(ts);
    }
    used.add(L);
    return L;
  }

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.25, lastTick ? (now - lastTick) / 1000 : 0);
    lastTick = now;
    const p = store.project;
    if (!p) return;
    if (!store.playing && dirty <= 0) return;
    dirty--;

    const fps = p.settings.fps || 30;
    const frameDur = 1 / fps;
    const duration = T.timelineDuration(p);
    const playing = store.playing && duration > 0;
    const rate = store.rate;
    const forward = playing && rate > 0;

    // 1. advance the clock (held briefly if the picture is not ready, so sound and picture start together)
    if (playing) {
      const shown = layers.filter((l) => l.shown);
      const waiting = forward && shown.some((l) => !l.ready);
      if (waiting && !stallSince) stallSince = now;
      if (!waiting) stallSince = 0;
      const hold = waiting && now - stallSince < 1200;
      if (!hold) {
        let t = store.playhead + dt * rate;
        if (t >= duration) {
          if (store.loop && rate > 0) t = 0;
          else { t = duration; store.advance(t); store.setPlaying(false); }
        } else if (t <= 0 && rate < 0) {
          if (store.loop) t = duration; else { t = 0; store.advance(t); store.setPlaying(false); }
        }
        if (store.playing) store.advance(t);
      }
    }
    const time = store.playhead;
    let r = T.resolveAt(p, time);
    if (store.peek) {
      // an edge is being trimmed: show exactly that source frame
      const index = p.timeline.clips.findIndex((c) => c.id === store.peek.clipId);
      if (index >= 0) {
        const clip = p.timeline.clips[index];
        r = { ...r, transition: null, texts: [], clips: [{ clip, index, role: 'main', start: 0, end: 0, localTime: 0, sourceTime: store.peek.sourceTime, progress: 0, zoom: clip.zoom?.from ?? 1 }] };
      }
    }
    const frameAspect = p.settings.width / p.settings.height;

    // 2. picture layers
    const used = new Set();
    const tr = r.transition;
    let washColor = null, washAlpha = 0, loud = false;
    r.clips.forEach((c, i) => {
      const media = T.findMedia(p, c.clip.mediaId);
      if (!media || media.status !== 'ready') return;
      // at the very end of a clip show its last frame rather than the frame after it
      const ts = Math.min(c.sourceTime, Math.max(c.clip.in, c.clip.out - frameDur * 0.5 * (c.clip.speed || 1)));
      const L = layerFor(c.clip, media, ts, used);
      if (!L) return;
      L.lastUsed = now;
      L.shown = true;
      const stillRunning = forward && (c.role !== 'outgoing' || c.localTime < T.clipDuration(c.clip) - 1e-3);
      L.sync(ts, { play: stillRunning, rate: (c.clip.speed || 1) * rate, frame: frameDur * (c.clip.speed || 1) });
      if (L.kind === 'synth') L.synth.present();

      // sound
      const el = L.kind === 'video' ? L.video : null;
      let gain = c.clip.muted ? 0 : (c.clip.volume ?? 1);
      if (tr) gain *= c.role === 'outgoing' ? 1 - tr.progress : tr.progress;
      if (el) {
        const audible = forward && gain > 0.001 && media.hasAudio !== false;
        if (el.muted !== !audible) el.muted = !audible;
        if (audible) { rig.attach(el, 'clip'); rig.setGain(el, gain); loud = true; }
      }

      // look, fit, zoom
      const contain = c.clip.fit === 'contain' && Math.abs(L.aspect - frameAspect) > 0.012;
      L.set('contain', contain);
      if (contain) L.paintBackdrop(frameAspect);
      const g = L.grade.set(c.clip.look, c.clip.adjust);
      L.set('grade', g.filter);
      L.set('vig', String(g.vignette));
      L.set('zoom', c.zoom > 1.0005 ? `scale(${c.zoom.toFixed(4)})` : 'none');

      // transition geometry (mirrors ffmpeg xfade: `fadeblack`, `fade`, `wipe*`, `slide*`, `zoomin`, `fadewhite`)
      let opacity = 1, transform = 'none', clip = 'none';
      const z = c.role === 'incoming' ? 2 : 1;
      if (tr) {
        const q = tr.progress, incoming = c.role === 'incoming';
        switch (tr.type) {
          case 'dissolve': if (incoming) opacity = q; break;
          case 'fade': case 'flash': {
            // xfade fadeblack / fadewhite: the outgoing picture drops away in the first fifth, then the incoming one
            // eases up out of the colour.   out = A·a + B·b + colour·(1 − a − b)
            const P = 1 - q;
            const a = smooth(0.8, 1, P) * P, b = (1 - smooth(0.2, 1, P)) * (1 - P);
            if (incoming) opacity = a + b > 1e-4 ? b / (a + b) : 1;
            washColor = tr.type === 'flash' ? '#fff' : '#000';
            washAlpha = clamp(1 - a - b, 0, 1);
            break;
          }
          case 'wipe-left': if (incoming) clip = `inset(0 0 0 ${((1 - q) * 100).toFixed(3)}%)`; break;
          case 'wipe-right': if (incoming) clip = `inset(0 ${((1 - q) * 100).toFixed(3)}% 0 0)`; break;
          case 'slide-left': transform = `translateX(${(incoming ? (1 - q) * 100 : -q * 100).toFixed(3)}%)`; break;
          case 'slide-up': transform = `translateY(${(incoming ? (1 - q) * 100 : -q * 100).toFixed(3)}%)`; break;
          case 'zoom-in': {
            const P = 1 - q;
            if (incoming) opacity = 1 - smooth(0, 0.5, P);
            else transform = `scale(${(1 / Math.max(0.0025, smooth(0.5, 1, P))).toFixed(3)})`;
            break;
          }
          default: if (incoming) opacity = q;
        }
      }
      L.set('opacity', String(opacity));
      L.set('transform', transform);
      L.set('clipPath', clip);
      L.set('zIndex', String(z));
    });

    // 3. keep the next clip loaded and parked on its first frame
    const last = r.clips[r.clips.length - 1];
    if (last) {
      const dir = playing && rate < 0 ? -1 : 1;
      const nextClip = p.timeline.clips[last.index + dir];
      if (nextClip) {
        const media = T.findMedia(p, nextClip.mediaId);
        if (media && media.status === 'ready') {
          const park = dir > 0 ? nextClip.in : Math.max(nextClip.in, nextClip.out - frameDur);
          const L = layerFor(nextClip, media, park, used);
          if (L) {
            L.shown = false;
            L.sync(park, { play: false, rate: 1, frame: frameDur });
            if (L.kind === 'video' && !L.video.muted) L.video.muted = true;
            L.set('opacity', '0'); L.set('zIndex', '0');
          }
        }
      }
    }
    for (const L of layers) {
      if (used.has(L)) continue;
      L.shown = false;
      if (L.clipId != null && !p.timeline.clips.some((c) => c.id === L.clipId)) L.clipId = null;
      const e = L.el;
      if (e && !e.paused) e.pause();
      L.set('opacity', '0'); L.set('zIndex', '0');
    }
    wash.style.opacity = washAlpha ? washAlpha.toFixed(3) : '0';
    if (washColor) wash.style.background = washColor;

    // 4. music
    const duck = rig.duckFactor(dt, loud);
    const activeAudio = new Set();
    for (const a of r.audio) {
      const m = music.get(a.audio.id);
      if (!m) continue;
      activeAudio.add(a.audio.id);
      const el = m.el;
      if (forward) {
        rig.attach(el, 'music');
        const pr = clamp(rate, 0.25, 4);
        if (el.playbackRate !== pr) el.playbackRate = pr;
        rig.setGain(el, a.gain * (a.audio.duck ? duck : 1));
        if (el.readyState >= 1) {
          if (el.paused) {
            if (Math.abs(el.currentTime - a.sourceTime) > 0.06) el.currentTime = a.sourceTime;
            el.play().catch(() => {});
          } else if (!el.seeking && Math.abs(el.currentTime - a.sourceTime) > 0.2 * pr) el.currentTime = a.sourceTime;
        }
      } else if (!el.paused) el.pause();
    }
    for (const [id, m] of music) if (!activeAudio.has(id) && !m.el.paused) m.el.pause();

    // 5. text overlays
    const key = `${time.toFixed(4)}|${p.version}|${textCanvas.width}x${textCanvas.height}|${textFontEpoch()}|${store.draft ? 'd' : 's'}`;
    if (key !== textKey) {
      textKey = key;
      if (r.texts.length || drawnTexts) {
        const dpr = textCanvas.width / (frameW || 1);
        tctx.setTransform(1, 0, 0, 1, 0, 0);
        tctx.clearRect(0, 0, textCanvas.width, textCanvas.height);
        tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const t of r.texts) drawText(tctx, t.text, { width: frameW, height: frameH, localTime: t.localTime });
        drawnTexts = r.texts.length;
      }
    }

    // keep ticking while a layer is still fetching its frame
    if (!playing && layers.some((l) => l.shown && !l.ready)) dirty = Math.max(dirty, 1);
    if (playing) paintTransport();
  }

  // ── wiring ────────────────────────────────────────────────
  store.on('playhead', () => { wake(); if (!store.playing) paintTransport(); });
  store.on('transport', ({ playing }) => {
    if (playing) { rig.ensure(); rig.resume(); }
    lastTick = 0; stallSince = 0;
    wake(); paintPlayState(); paintTransport();
  });
  store.on('project', (e) => {
    const s = e.next.settings, ps = e.prev && e.prev.settings;
    if (!ps || ps.width !== s.width || ps.height !== s.height || ps.fps !== s.fps) { frameW = 0; fitFrame(); }
    empty.hidden = e.next.timeline.clips.length > 0;
    frame.style.cursor = empty.hidden ? '' : 'default';
    syncMusicElements();
    paintScrubSegments();
    paintTransport();
    textKey = '';
    dirty = Math.max(dirty, 3);
  });
  store.on('selection', paintScrubSegments);
  store.on('peek', wake);
  store.on('music', () => { syncMusicElements(); wake(); });
  loadTextFonts().then(() => { textKey = ''; wake(); });
  window.addEventListener('pagehide', () => { for (const L of layers) L.release(); });

  empty.hidden = store.project.timeline.clips.length > 0;
  fitFrame();
  syncMusicElements();
  paintScrubSegments();
  paintTransport();
  paintPlayState();
  requestAnimationFrame(() => mon.classList.remove('no-anim'));
  requestAnimationFrame(tick);

  // test / debug hook: what the monitor is showing right now
  window.__monitor = {
    state() {
      return layers.filter((l) => l.shown).map((l) => ({
        clipId: l.clipId, mediaId: l.mediaId, kind: l.kind, time: l.time, ready: l.ready,
        paused: l.el ? l.el.paused : true, src: l.kind === 'video' ? l.video.currentSrc : l.url,
        opacity: l.css.opacity, rate: l.el ? l.el.playbackRate : 1,
      }));
    },
    pool: () => layers.map((l) => ({ clipId: l.clipId, mediaId: l.mediaId, shown: !!l.shown, time: l.time })),
    music: () => [...music].map(([id, m]) => ({ id, paused: m.el.paused, time: m.el.currentTime, src: m.src })),
    frame: () => ({ w: frameW, h: frameH }),
  };
}
