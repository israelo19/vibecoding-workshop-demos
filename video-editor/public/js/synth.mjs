// Procedural stand-in footage for mock mode: every "clip" is a small animated scene drawn in code, so the
// monitor, filmstrips and posters all work with no server and no media files. A slate burned into the corner
// shows the source time, which makes cuts and trims easy to verify in screenshots.

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

const SCENES = {
  // Sun coming up over layered swell, a small boat crossing.
  harbor(ctx, t, w, h) {
    const k = Math.min(1, t / 14);
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, `hsl(${mix(232, 205, k)} 46% ${mix(20, 46, k)}%)`], [0.55, `hsl(${mix(18, 34, k)} 78% ${mix(56, 70, k)}%)`], [0.62, `hsl(${mix(24, 40, k)} 85% ${mix(66, 78, k)}%)`]]);
    ctx.fillRect(0, 0, w, h);
    const sy = h * mix(0.6, 0.36, k), sx = w * 0.64;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.6);
    glow.addColorStop(0, 'rgba(255,236,190,.95)'); glow.addColorStop(0.12, 'rgba(255,200,120,.55)'); glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(sx, sy, h * 0.055, 0, TAU); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const y0 = h * (0.6 + i * 0.07);
      ctx.fillStyle = `hsl(${212 - i * 4} ${44 - i * 3}% ${mix(34, 12, i / 5)}%)`;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 48) {
        ctx.lineTo(x, y0 + Math.sin(x / w * (7 + i * 2) + t * (0.7 + i * 0.22) + i * 1.7) * h * 0.012 * (1 + i * 0.35));
      }
      ctx.lineTo(w, h); ctx.fill();
      if (i === 1) {
        const bx = w * (0.1 + (t * 0.035) % 1), by = y0 - h * 0.012 + Math.sin(t * 1.3) * h * 0.006;
        ctx.fillStyle = '#16181f';
        ctx.beginPath(); ctx.moveTo(bx - w * 0.035, by); ctx.lineTo(bx + w * 0.035, by); ctx.lineTo(bx + w * 0.024, by + h * 0.022); ctx.lineTo(bx - w * 0.026, by + h * 0.022); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx, by - h * 0.085); ctx.lineTo(bx + w * 0.026, by - h * 0.006); ctx.lineTo(bx, by - h * 0.006); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(255,214,150,.22)';
    for (let i = 0; i < 9; i++) ctx.fillRect(sx - w * 0.02 - i * 2, h * (0.63 + i * 0.04) + Math.sin(t * 2 + i) * 2, w * 0.04 + i * 4, h * 0.006);
  },

  // Bokeh and strung lights drifting past at night.
  market(ctx, t, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#0b0a14'], [0.6, '#171226'], [1, '#231424']]);
    ctx.fillRect(0, 0, w, h);
    const r = rng(7);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const depth = 0.3 + r() * 0.7;
      const x = ((r() * 1.4 - 0.2 + t * 0.03 * depth) % 1.2 + 1.2) % 1.2 * w - w * 0.1;
      const y = h * (0.12 + r() * 0.7) + Math.sin(t * 0.6 + i) * h * 0.01;
      const rad = h * (0.025 + r() * 0.075) * depth;
      const hue = [36, 18, 330, 48, 190][Math.floor(r() * 5)];
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const a = 0.16 + 0.2 * depth * (0.7 + 0.3 * Math.sin(t * 2 + i * 3));
      g.addColorStop(0, `hsla(${hue} 90% 62% / ${a})`); g.addColorStop(0.8, `hsla(${hue} 90% 55% / ${a * 0.8})`); g.addColorStop(1, `hsla(${hue} 90% 50% / 0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,220,170,.35)'; ctx.lineWidth = Math.max(1, h * 0.003);
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 40) {
        const y = h * (0.16 + s * 0.11) + Math.sin(x / w * Math.PI * (2 + s)) * h * 0.045;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      for (let i = 0; i < 14; i++) {
        const x = (i + 0.5) / 14 * w, y = h * (0.16 + s * 0.11) + Math.sin(x / w * Math.PI * (2 + s)) * h * 0.045 + h * 0.012;
        ctx.fillStyle = `hsla(${40 + (i % 3) * 8} 95% ${66 + 10 * Math.sin(t * 3 + i * 2)}% / .95)`;
        ctx.beginPath(); ctx.arc(x, y, h * 0.011, 0, TAU); ctx.fill();
      }
    }
    ctx.fillStyle = '#07060c';
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 60) ctx.lineTo(x, h * 0.86 - Math.abs(Math.sin(x * 0.021 + 2)) * h * 0.05 - (Math.sin(x * 0.11) > 0.6 ? h * 0.04 : 0));
    ctx.lineTo(w, h); ctx.fill();
  },

  // Parallax ridgelines under a hard blue sky.
  ridge(ctx, t, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#2f7fb8'], [0.6, '#9fd3e6'], [1, '#e8f1e4']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 0.31 + t * 0.012) % 1.3) * w - w * 0.15, cy = h * (0.14 + (i % 2) * 0.1);
      for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.ellipse(cx + j * h * 0.07, cy + (j % 2) * h * 0.012, h * 0.075, h * 0.034, 0, 0, TAU); ctx.fill(); }
    }
    const layers = [['#7fa3a8', 0.5, 0.02], ['#587f7c', 0.6, 0.045], ['#39605a', 0.7, 0.085], ['#1f3d38', 0.82, 0.16]];
    layers.forEach(([c, base, sp], i) => {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 80) {
        const u = x / w + t * sp;
        const y = base - (Math.sin(u * 5.1 + i) * 0.05 + Math.sin(u * 11.3 + i * 2.2) * 0.025 + Math.abs(Math.sin(u * 2.3 + i * 0.7)) * 0.07);
        ctx.lineTo(x, y * h);
      }
      ctx.lineTo(w, h); ctx.fill();
    });
    const rx = w * 0.42, ry = h * 0.83 + Math.abs(Math.sin(t * 9)) * -h * 0.012;
    ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.arc(rx, ry - h * 0.05, h * 0.014, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f2c230'; ctx.lineWidth = h * 0.012; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(rx, ry - h * 0.035); ctx.lineTo(rx - h * 0.004, ry - h * 0.005);
    ctx.moveTo(rx - h * 0.004, ry - h * 0.005); ctx.lineTo(rx + Math.sin(t * 9) * h * 0.02, ry + h * 0.022);
    ctx.moveTo(rx - h * 0.004, ry - h * 0.005); ctx.lineTo(rx - Math.sin(t * 9) * h * 0.02, ry + h * 0.022); ctx.stroke();
  },

  // Overhead pour: a cup, a slow spiral, rising steam.
  pour(ctx, t, w, h) {
    ctx.fillStyle = grad(ctx, 0, 0, w, h, [[0, '#3a2a20'], [1, '#1c1512']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.03)';
    for (let i = -h; i < w; i += h * 0.09) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h * 0.03, 0); ctx.lineTo(i + h + h * 0.03, h); ctx.lineTo(i + h, h); ctx.fill(); }
    const cx = w * 0.5 + Math.sin(t * 0.25) * w * 0.02, cy = h * 0.52, R = h * 0.33;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx + R * 0.14, cy + R * 0.16, R * 1.1, R * 1.06, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9e2d4'; ctx.beginPath(); ctx.arc(cx, cy, R * 1.08, 0, TAU); ctx.fill();
    ctx.fillStyle = '#cfc6b4'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.98, 0, TAU); ctx.fill();
    const cg = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.2, R * 0.1, cx, cy, R * 0.92);
    cg.addColorStop(0, '#8a5a36'); cg.addColorStop(1, '#3d2314');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, 0, TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(244,226,196,.82)'; ctx.lineCap = 'round';
    const turns = Math.min(3.2, 0.4 + t * 0.28);
    ctx.beginPath();
    for (let a = 0; a < turns * TAU; a += 0.08) {
      const rr = (a / (3.2 * TAU)) * R * 0.86;
      const x = cx + Math.cos(a + t * 0.9) * rr, y = cy + Math.sin(a + t * 0.9) * rr;
      a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.lineWidth = R * 0.075; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#e9e2d4'; ctx.beginPath(); ctx.ellipse(cx + R * 1.3, cy, R * 0.26, R * 0.11, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const sx = cx + (i - 1) * R * 0.4 + Math.sin(t * 0.8 + i * 2) * R * 0.1, a = 0.08 + 0.05 * Math.sin(t + i);
      const sg = ctx.createRadialGradient(sx, cy - R * 0.5, 0, sx, cy - R * 0.5, R * 0.7);
      sg.addColorStop(0, `rgba(255,255,255,${a})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - R, cy - R * 1.4, R * 2, R * 2);
    }
  },
};

export const SYNTH_MEDIA = [
  { scene: 'harbor', name: 'harbor-dawn.mp4', duration: 14.2, width: 1920, height: 1080, hasAudio: true },
  { scene: 'market', name: 'night-market.mp4', duration: 11.6, width: 1920, height: 1080, hasAudio: true },
  { scene: 'ridge', name: 'ridge-run.mp4', duration: 9.4, width: 1920, height: 1080, hasAudio: false },
  { scene: 'pour', name: 'pour-over.mp4', duration: 12.8, width: 1080, height: 1920, hasAudio: true },
];

export function drawScene(ctx, scene, t, w, h, { slate = true, name = '' } = {}) {
  const fn = SCENES[scene] || SCENES.harbor;
  ctx.save();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  fn(ctx, t, w, h);
  ctx.restore();
  if (slate) {
    const fs = Math.max(9, Math.round(h * 0.034));
    ctx.save();
    ctx.font = `600 ${fs}px "Martian Mono Variable", ui-monospace, monospace`;
    const label = `${name || scene}  ${t.toFixed(2)}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(h * 0.03, h - h * 0.03 - fs * 1.7, tw + fs * 1.2, fs * 1.7);
    ctx.fillStyle = '#f4f1ea';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, h * 0.03 + fs * 0.6, h - h * 0.03 - fs * 0.82);
    ctx.restore();
  }
}

const blobUrl = (canvas, type = 'image/jpeg', q = 0.8) => new Promise((res) => canvas.toBlob((b) => res(URL.createObjectURL(b)), type, q));

/** Build poster + filmstrip sprite for a synthetic clip. */
export async function buildSynthAssets(def) {
  const aspect = def.width / def.height;
  const pw = 480, ph = Math.round(pw / aspect);
  const poster = document.createElement('canvas');
  poster.width = pw; poster.height = ph;
  drawScene(poster.getContext('2d'), def.scene, def.duration * 0.35, pw, ph, { slate: false });
  const fh = 90, fw = Math.round(fh * aspect);
  const interval = 0.5;
  const count = Math.max(1, Math.ceil(def.duration / interval));
  const cols = 10, rows = Math.ceil(count / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cols * fw; sheet.height = rows * fh;
  const sctx = sheet.getContext('2d');
  const cell = document.createElement('canvas');
  cell.width = fw; cell.height = fh;
  const cctx = cell.getContext('2d');
  for (let i = 0; i < count; i++) {
    drawScene(cctx, def.scene, Math.min(def.duration, i * interval), fw, fh, { slate: false });
    sctx.drawImage(cell, (i % cols) * fw, Math.floor(i / cols) * fh);
  }
  return {
    poster: await blobUrl(poster),
    strip: { url: await blobUrl(sheet), cols, rows, count, interval, w: fw, h: fh },
  };
}

/** A contact sheet like the ones the agent looks at: `n` frames in a grid with time labels. */
export async function buildContactSheet(def, n = 6, from = 0, to = def.duration) {
  const aspect = def.width / def.height;
  const cw = 200, ch = Math.round(cw / aspect), cols = Math.min(n, aspect < 1 ? 6 : 3), rows = Math.ceil(n / cols), pad = 6;
  const c = document.createElement('canvas');
  c.width = cols * cw + (cols + 1) * pad; c.height = rows * ch + (rows + 1) * pad;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, c.width, c.height);
  const cell = document.createElement('canvas'); cell.width = cw; cell.height = ch;
  for (let i = 0; i < n; i++) {
    const t = from + (to - from) * ((i + 0.5) / n);
    drawScene(cell.getContext('2d'), def.scene, t, cw, ch, { slate: false });
    const x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + pad);
    ctx.drawImage(cell, x, y);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y + ch - 16, 46, 16);
    ctx.fillStyle = '#F2C230'; ctx.font = '600 10px ui-monospace, monospace'; ctx.fillText(t.toFixed(1) + 's', x + 5, y + ch - 4.500);
  }
  return blobUrl(c, 'image/jpeg', 0.82);
}

/**
 * Just enough of the HTMLVideoElement surface for the monitor to drive: currentTime, play/pause, playbackRate,
 * volume/muted, readyState — rendered onto a canvas.
 */
export class SynthVideo {
  constructor() {
    this.el = document.createElement('canvas');
    this.el.className = 'lyr-media';
    this.ctx = this.el.getContext('2d');
    this.paused = true;
    this.playbackRate = 1;
    this.volume = 1;
    this.muted = false;
    this.readyState = 4;
    this.seeking = false;
    this.duration = 0;
    this._base = 0;
    this._t0 = 0;
    this._drawn = -1;
    this.def = null;
  }
  load(def) {
    this.def = def;
    this.duration = def.duration;
    const aspect = def.width / def.height;
    const hgt = 540;
    this.el.width = Math.round(hgt * aspect); this.el.height = hgt;
    if (aspect < 1) { this.el.width = 540; this.el.height = Math.round(540 / aspect); }
    this.videoWidth = def.width; this.videoHeight = def.height;
    this._drawn = -1;
  }
  get currentTime() {
    if (this.paused) return this._base;
    return Math.min(this.duration, this._base + ((performance.now() - this._t0) / 1000) * this.playbackRate);
  }
  set currentTime(v) {
    this._base = Math.max(0, Math.min(this.duration || 0, v));
    this._t0 = performance.now();
  }
  play() {
    if (this.paused) { this._t0 = performance.now(); this.paused = false; }
    return Promise.resolve();
  }
  pause() {
    if (!this.paused) { this._base = this.currentTime; this.paused = true; }
  }
  setRate(r) {
    if (r === this.playbackRate) return;
    this._base = this.currentTime; this._t0 = performance.now();
    this.playbackRate = r;
  }
  present() {
    if (!this.def) return;
    const t = this.currentTime;
    if (Math.abs(t - this._drawn) < 1 / 120) return;
    this._drawn = t;
    drawScene(this.ctx, this.def.scene, t, this.el.width, this.el.height, { name: this.def.name.replace(/\.\w+$/, '') });
  }
}

/** A short original loop rendered to a WAV blob URL so the music list can be auditioned in mock mode. */
export function synthMusicUrl(seed = 0, seconds = 6) {
  const sr = 22050, n = sr * seconds;
  const data = new Int16Array(n);
  const scale = [0, 3, 5, 7, 10, 12, 15];
  const root = 196 * Math.pow(2, (seed * 2) / 12);
  const step = seconds / 16;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const k = Math.floor(t / step);
    const local = t - k * step;
    const f = root * Math.pow(2, scale[(k * (2 + (seed % 3)) + seed) % scale.length] / 12);
    const env = Math.exp(-local * 5) * Math.min(1, local * 80);
    const pad = Math.sin(TAU * root / 2 * t) * 0.12 + Math.sin(TAU * root * 0.75 * t) * 0.07;
    const v = Math.sin(TAU * f * t) * 0.3 * env + Math.sin(TAU * f * 2 * t) * 0.08 * env + pad;
    const edge = Math.min(1, t * 20, (seconds - t) * 20);
    data[i] = Math.max(-1, Math.min(1, v * edge)) * 28000;
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
  new Int16Array(buf, 44).set(data);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
