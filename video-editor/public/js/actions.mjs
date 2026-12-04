// Commands shared by buttons, drags and the keyboard. Every timeline change is a POST /api/ops via store.run().
import { store, T } from './store.mjs';
import { toast, clamp } from './util.mjs';

const frame = () => 1 / store.fps;

export const actions = {
  // ── transport ──────────────────────────────────────────────
  togglePlay() {
    if (store.playing) return store.setPlaying(false);
    if (store.duration <= 0) return;
    if (store.playhead >= store.duration - frame() / 2) store.seek(0);
    store.setPlaying(true, 1);
  },
  /** J / K / L shuttle: repeated taps step the rate up (1× → 2× → 4×). */
  shuttle(dir) {
    if (dir === 0) return store.setPlaying(false);
    if (store.duration <= 0) return;
    const steps = [1, 2, 4];
    let rate = dir;
    if (store.playing && Math.sign(store.rate) === dir) {
      const i = steps.indexOf(Math.abs(store.rate));
      rate = dir * steps[Math.min(steps.length - 1, i + 1)];
    }
    if (dir > 0 && store.playhead >= store.duration - frame() / 2) store.seek(0);
    if (dir < 0 && store.playhead <= 0) store.seek(store.duration);
    store.setPlaying(true, rate);
  },
  step(frames) {
    const f = frame();
    store.seek(Math.round(store.playhead / f + frames) * f);
  },
  jumpCut(dir) {
    const p = store.project;
    const cuts = [0, ...T.clipStarts(p).slice(1), T.timelineDuration(p)];
    const t = store.playhead, eps = frame() / 2;
    if (dir > 0) store.seek(cuts.find((c) => c > t + eps) ?? T.timelineDuration(p));
    else store.seek([...cuts].reverse().find((c) => c < t - eps) ?? 0);
  },
  home() { store.seek(0); },
  end() { store.seek(store.duration); },

  // ── editing ────────────────────────────────────────────────
  async addClip(mediaId, index) {
    const p = store.project;
    const media = T.findMedia(p, mediaId);
    if (!media) return;
    if (media.status !== 'ready') return toast(media.status === 'error' ? `${media.name} failed to import` : `${media.name} is still importing`, { kind: 'info' });
    if (media.kind === 'audio') return actions.addAudio(mediaId);
    const args = { mediaId };
    if (index != null) args.index = index;
    // A tall clip in a wide frame (or the reverse) reads better letterboxed over its own blur.
    const s = p.settings;
    if (media.width && media.height) {
      const ma = media.width / media.height, fa = s.width / s.height;
      if (ma / fa < 0.62 || ma / fa > 1.9) args.fit = 'contain';
    }
    const res = await store.run('add_clip', args);
    if (res && res.clipId) {
      store.select({ clipIds: [res.clipId] }, { reveal: false });
      const r = T.clipRange(store.project, res.clipId);
      if (r && !store.playing) store.seek(r.start);
    }
    return res;
  },

  async addAudio(source, start) {
    const res = await store.run('add_audio', { source, start: start ?? 0 });
    if (res && res.audioId) store.select({ audioIds: [res.audioId] }, { reveal: false });
    return res;
  },

  async addText(overrides = {}) {
    const d = store.duration;
    const start = clamp(store.playhead, 0, Math.max(0, d - 0.5));
    const end = d > 0 ? Math.min(d, start + T.LIMITS.defaultText) : start + T.LIMITS.defaultText;
    const res = await store.run('add_text', { text: 'Your title', start, end: Math.max(end, start + 0.5), style: 'title', ...overrides });
    if (res && res.textId) {
      store.select({ textIds: [res.textId] });
      store.setLeftTab('inspect');
      store.emit('focus-text', res.textId);
    }
    return res;
  },

  /** Split the selected clip(s) under the playhead — or whatever clip is under it. */
  async split() {
    const p = store.project;
    const t = store.playhead;
    const ranges = T.clipRanges(p).filter((r) => t > r.start + 0.04 && t < r.end - 0.04);
    if (!ranges.length) return toast('Move the playhead inside a clip to split it', { ms: 1800 });
    const sel = store.selection.clipIds;
    let targets = ranges.filter((r) => sel.includes(r.id));
    if (!targets.length) targets = [ranges[ranges.length - 1]];
    for (const r of targets) {
      const res = await store.run('split_clip', { clipId: r.id, at: t });
      if (res && res.clipIds) store.emit('cut-flash', { time: t });
    }
  },

  async deleteSelection() {
    const s = store.selection;
    const ops = [
      ...s.clipIds.map((clipId) => ['remove_clip', { clipId }]),
      ...s.textIds.map((textId) => ['remove_text', { textId }]),
      ...s.audioIds.map((audioId) => ['remove_audio', { audioId }]),
    ];
    if (!ops.length) return;
    store.clearSelection();
    await store.runAll(ops);
  },

  async duplicateSelection() {
    const s = store.selection;
    const p = store.project;
    const made = { clipIds: [], textIds: [], audioIds: [] };
    for (const clipId of s.clipIds) {
      const r = await store.run('duplicate_clip', { clipId });
      if (r && r.clipId) made.clipIds.push(r.clipId);
    }
    for (const textId of s.textIds) {
      const t = T.findText(p, textId);
      if (!t) continue;
      const len = t.end - t.start;
      const { id, ...rest } = t;
      const r = await store.run('add_text', { ...rest, start: t.end, end: t.end + len });
      if (r && r.textId) made.textIds.push(r.textId);
    }
    for (const audioId of s.audioIds) {
      const a = T.findAudio(p, audioId);
      if (!a) continue;
      const span = T.audioSpan(p, a);
      const { id, ...rest } = a;
      const r = await store.run('add_audio', { ...rest, start: span.end });
      if (r && r.audioId) made.audioIds.push(r.audioId);
    }
    if (made.clipIds.length + made.textIds.length + made.audioIds.length) store.select(made);
  },

  selectAll() {
    const tl = store.project.timeline;
    store.select({ clipIds: tl.clips.map((c) => c.id) });
  },

  toggleMute() {
    const p = store.project;
    const ids = store.selection.clipIds;
    if (!ids.length) return;
    const anyOn = ids.some((id) => !T.findClip(p, id)?.muted);
    store.runAll(ids.map((clipId) => ['update_clip', { clipId, muted: anyOn }]));
  },

  undo() { return store.history('undo'); },
  redo() { return store.history('redo'); },

  // ── media ──────────────────────────────────────────────────
  async upload(fileList) {
    const files = [...fileList].filter((f) => f && f.size >= 0);
    if (!files.length) return;
    store.setLeftTab('media');
    store.emit('upload', { state: 'start', count: files.length });
    try {
      await store.api.upload(files, (p) => store.emit('upload', { state: 'progress', progress: p, count: files.length }));
      store.emit('upload', { state: 'done', count: files.length });
      store.refetch();
    } catch (err) {
      store.emit('upload', { state: 'error', message: err.message });
      toast(err.message, { kind: 'error' });
    }
  },

  async loadSamples() {
    store.setLeftTab('media');
    store.emit('samples', { state: 'start' });
    try {
      await store.api.samples();
      await store.refetch();
      store.emit('samples', { state: 'done' });
      return true;
    } catch (err) {
      store.emit('samples', { state: 'error' });
      toast(`Could not make the sample clips: ${err.message}`, { kind: 'error' });
      return false;
    }
  },

  async deleteMedia(id) {
    try {
      const res = await store.api.deleteMedia(id);
      if (res && res.project) store.setServer(res.project);
      else store.refetch();
    } catch (err) { toast(err.message, { kind: 'error' }); }
  },

  // ── project ────────────────────────────────────────────────
  async newProject(keepMedia) {
    try {
      store.setPlaying(false);
      const res = await store.api.reset(keepMedia);
      store.clearSelection();
      store.setServer(res.project || res, { from: 'post', cause: 'reset' });
      store.seek(0);
      store.setRender({ jobId: null, status: 'idle', progress: 0, url: null, error: null });
      store.emit('project-reset');
    } catch (err) { toast(err.message, { kind: 'error' }); }
  },

  async exportRender(quality) {
    if (store.duration <= 0) return toast('Nothing to export yet — add a clip to the timeline', { ms: 2200 });
    store.setRender({ jobId: null, status: 'running', progress: 0, url: null, quality, error: null });
    try {
      const { jobId } = await store.api.render(quality);
      store.setRender({ jobId, status: store.render.status === 'done' ? 'done' : 'running', quality });
    } catch (err) {
      store.setRender({ status: 'error', error: err.message });
    }
  },
  async cancelRender() {
    try { await store.api.renderCancel(); } catch { /* already finished */ }
    store.setRender({ status: 'idle', progress: 0, url: null });
  },
};
