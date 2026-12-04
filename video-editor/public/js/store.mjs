// App state. The server owns the project; this keeps the last server copy plus an optional optimistic draft
// (used while dragging and until a POST /api/ops comes back) and everything that is purely local: selection,
// playhead, transport, zoom, agent/turn status.
import * as T from '../../shared/timeline.mjs';
import { Emitter, clamp, toast } from './util.mjs';

class Store extends Emitter {
  api = null;
  server = null;        // last project received from the server
  draft = null;         // optimistic project (wins over `server` while present)
  pending = 0;          // POSTs in flight
  previewing = false;   // a drag is driving `draft`
  lastWrite = 0;

  selection = { clipIds: [], textIds: [], audioIds: [] };
  playhead = 0;
  playing = false;
  rate = 1;             // shuttle rate (J/K/L)
  loop = false;
  pps = 80;             // timeline zoom: pixels per second
  leftTab = 'media';

  agent = { status: null, busy: false, turnId: null };
  music = [];
  render = { jobId: null, status: 'idle', progress: 0, url: null, quality: null, error: null };
  online = true;
  canUndo = false;
  canRedo = false;
  peek = null;          // { clipId, sourceTime } — the monitor shows this source frame while an edge is being trimmed
  dnd = null;           // drop target registered by the timeline: { hover(pt, payload), drop(pt, payload), leave() }

  get project() { return this.draft || this.server; }
  get fps() { return this.project?.settings?.fps || 30; }
  get duration() { return this.project ? T.timelineDuration(this.project) : 0; }

  // ── project ────────────────────────────────────────────────
  init(api, project) {
    this.api = api;
    this.server = project;
    api.on('project', (e) => {
      this._history(e);
      const src = e.source;
      const cause = src === 'agent' ? 'agent' : (src === 'undo' || src === 'redo' || src === 'revert') ? 'history' : src === 'reset' ? 'reset' : 'remote';
      this.setServer(e.project || e, { from: 'sse', cause, turnId: e.turnId || null });
    });
    api.on('media', (e) => this.patchMedia(e));
    api.on('render', (e) => this.setRender(e));
    api.on('connection', (e) => { if (this.online !== e.online) { this.online = e.online; this.emit('connection', e); } });
  }

  _history(e) {
    if (!e || typeof e.canUndo !== 'boolean') return;
    if (this.canUndo === e.canUndo && this.canRedo === e.canRedo) return;
    this.canUndo = e.canUndo; this.canRedo = e.canRedo;
    this.emit('history', { canUndo: this.canUndo, canRedo: this.canRedo });
  }

  setPeek(peek) { this.peek = peek; this.emit('peek', peek); }

  setServer(project, { from = 'post', cause = null, turnId = null } = {}) {
    if (!project || !project.timeline) return;
    const prev = this.project;
    if (from === 'sse' && this.server && project.version < this.server.version && performance.now() - this.lastWrite < 1500) return; // stale echo
    this.server = project;
    if (!this.pending && !this.previewing) this.draft = null;
    this._afterChange(prev, cause || (from === 'sse' ? 'remote' : 'local'), turnId);
  }

  _afterChange(prev, cause, turnId = null) {
    const next = this.project;
    this._pruneSelection();
    const d = T.timelineDuration(next);
    if (this.playhead > d) { this.playhead = d; this.emit('playhead', this.playhead); }
    this.emit('project', { prev, next, cause, turnId });
  }

  patchMedia({ id, status, progress, error }) {
    const p = this.server;
    if (!p) return;
    const m = p.media.find((x) => x.id === id);
    if (!m) { this.refetch(); return; }
    const was = m.status;
    if (status) m.status = status;
    if (typeof progress === 'number') m.progress = progress;
    if (error) m.error = error;
    if (this.draft) {
      const dm = this.draft.media.find((x) => x.id === id);
      if (dm) Object.assign(dm, { status: m.status, progress: m.progress, error: m.error });
    }
    this.emit('media', m);
    // A finished ingest fills in duration/url/strip on the server copy; make sure we have them.
    if (status && status !== was && status !== 'processing' && (!m.url || !m.duration)) this.refetch();
  }

  async refetch() {
    if (this._refetching) return;
    this._refetching = true;
    try { this.setServer(await this.api.getProject(), { from: 'post', cause: 'remote' }); }
    catch { /* offline — the SSE reconnect will bring it back */ }
    finally { this._refetching = false; }
  }

  /** Apply an op: optimistic locally, then POST; the server's answer replaces the draft. */
  async run(op, args, { optimistic = true, quiet = false } = {}) {
    const prev = this.project;
    this.previewing = false;
    if (optimistic) {
      try {
        this.draft = T.applyOp(prev, op, args).project;
        this._afterChange(prev, 'local');
      } catch (err) {
        this.draft = this.pending ? this.draft : null;
        if (!quiet) toast(cleanError(err.message), { kind: 'error' });
        this._afterChange(prev, 'local');
        return null;
      }
    }
    this.pending++;
    this.lastWrite = performance.now();
    try {
      const res = await this.api.op(op, args);
      this.pending--;
      this.lastWrite = performance.now();
      this._history(res);
      this.setServer(res.project, { from: 'post', cause: 'local' });
      return res.result || {};
    } catch (err) {
      this.pending--;
      if (!this.pending) this.draft = null;
      if (!quiet) toast(cleanError(err.message), { kind: 'error' });
      this._afterChange(this.project, 'local');
      return null;
    }
  }

  /** Run several ops as ONE undo step (POST /api/ops { ops }). Falls back to one-by-one where batching is unavailable. */
  async runAll(list) {
    if (!list.length) return [];
    if (list.length === 1 || !this.api.ops) {
      const results = [];
      for (const [op, args] of list) results.push(await this.run(op, args));
      return results;
    }
    const prev = this.project;
    this.previewing = false;
    try {
      let p = prev;
      for (const [op, args] of list) p = T.applyOp(p, op, args).project;
      this.draft = p;
      this._afterChange(prev, 'local');
    } catch (err) {
      toast(cleanError(err.message), { kind: 'error' });
      return [];
    }
    this.pending++;
    this.lastWrite = performance.now();
    try {
      const res = await this.api.ops(list.map(([op, args]) => ({ op, args })));
      this.pending--;
      this.lastWrite = performance.now();
      this._history(res);
      this.setServer(res.project, { from: 'post', cause: 'local' });
      return res.results || [];
    } catch (err) {
      this.pending--;
      if (!this.pending) this.draft = null;
      toast(cleanError(err.message), { kind: 'error' });
      this._afterChange(this.project, 'local');
      return [];
    }
  }

  /** Live drag preview: rebuild the draft from the server copy without talking to the server. */
  preview(ops) {
    const prev = this.project;
    try {
      let p = this.server;
      for (const [op, args] of ops) p = T.applyOp(p, op, args).project;
      this.draft = p;
      this.previewing = true;
      this.emit('project', { prev, next: p, cause: 'drag' });
      return true;
    } catch (err) {
      return false;
    }
  }
  cancelPreview() {
    if (!this.previewing) return;
    const prev = this.project;
    this.previewing = false;
    if (!this.pending) this.draft = null;
    this.emit('project', { prev, next: this.project, cause: 'drag' });
  }

  async history(kind, arg) {
    try {
      this.lastWrite = performance.now();
      const res = kind === 'undo' ? await this.api.undo() : kind === 'redo' ? await this.api.redo() : await this.api.revertTurn(arg);
      this.lastWrite = performance.now();
      this._history(res);
      if (res && res.ok === false) { toast(kind === 'undo' ? 'Nothing to undo' : 'Nothing to redo', { ms: 1400 }); return false; }
      if (res && res.project) this.setServer(res.project, { from: 'post', cause: 'history' });
      return true;
    } catch (err) {
      toast(kind === 'undo' ? 'Nothing to undo' : kind === 'redo' ? 'Nothing to redo' : cleanError(err.message), { kind: kind === 'revert' ? 'error' : 'info', ms: 1600 });
      return false;
    }
  }

  // ── selection ──────────────────────────────────────────────
  select(sel, { additive = false, reveal = true } = {}) {
    this.selectionReveal = reveal;   // false: do not pull the inspector forward (e.g. while adding clips from the bin)
    const base = additive ? this.selection : { clipIds: [], textIds: [], audioIds: [] };
    const next = {
      clipIds: uniq([...(base.clipIds || []), ...(sel.clipIds || [])]),
      textIds: uniq([...(base.textIds || []), ...(sel.textIds || [])]),
      audioIds: uniq([...(base.audioIds || []), ...(sel.audioIds || [])]),
    };
    this._setSelection(next);
  }
  toggleSelect(kind, id) {
    this.selectionReveal = true;
    const key = kind + 'Ids';
    const cur = this.selection[key];
    const next = { ...this.selection, [key]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    this._setSelection(next);
  }
  clearSelection() { this._setSelection({ clipIds: [], textIds: [], audioIds: [] }); }
  _setSelection(next) {
    const same = ['clipIds', 'textIds', 'audioIds'].every((k) => next[k].length === this.selection[k].length && next[k].every((x, i) => x === this.selection[k][i]));
    if (same) return;
    this.selection = next;
    this.emit('selection', next);
  }
  _pruneSelection() {
    const p = this.project;
    if (!p) return;
    const keep = {
      clipIds: this.selection.clipIds.filter((id) => p.timeline.clips.some((c) => c.id === id)),
      textIds: this.selection.textIds.filter((id) => p.timeline.texts.some((c) => c.id === id)),
      audioIds: this.selection.audioIds.filter((id) => p.timeline.audio.some((c) => c.id === id)),
    };
    this._setSelection(keep);
  }
  get selectionCount() { const s = this.selection; return s.clipIds.length + s.textIds.length + s.audioIds.length; }

  // ── transport ──────────────────────────────────────────────
  seek(t, { keepPlaying = false } = {}) {
    const d = this.duration;
    t = clamp(t, 0, d);
    if (!keepPlaying && this.playing) this.setPlaying(false);
    if (t === this.playhead) return;
    this.playhead = t;
    this.emit('playhead', t);
  }
  /** Called by the monitor's clock while playing. */
  advance(t) {
    this.playhead = t;
    this.emit('playhead', t);
  }
  setPlaying(on, rate = 1) {
    if (on && this.duration <= 0) return;
    if (this.playing === on && this.rate === rate) return;
    this.playing = on;
    this.rate = on ? rate : 1;
    this.emit('transport', { playing: on, rate: this.rate });
  }
  setLoop(on) { this.loop = on; this.emit('transport', { playing: this.playing, rate: this.rate }); }
  setZoom(pps) {
    pps = clamp(pps, 4, 600);
    if (Math.abs(pps - this.pps) < 0.001) return;
    this.pps = pps;
    this.emit('zoom', pps);
  }
  setLeftTab(tab) {
    if (this.leftTab === tab) return;
    this.leftTab = tab;
    this.emit('left-tab', tab);
  }

  // ── agent / render ─────────────────────────────────────────
  setAgent(patch) {
    Object.assign(this.agent, patch);
    this.emit('agent-state', this.agent);
  }
  setRender(e) {
    const r = this.render;
    if (e.jobId && r.jobId && e.jobId !== r.jobId && r.status === 'running' && e.status !== 'running' && e.status !== 'queued') return;
    Object.assign(r, e);
    if (typeof e.progress !== 'number' && e.status === 'done') r.progress = 1;
    this.emit('render', r);
  }
}

const uniq = (a) => [...new Set(a)];
export const cleanError = (m) => String(m || 'Something went wrong').replace(/^[a-z_]+: /, (s) => s).replace(/^Error: /, '');

export const store = new Store();
export { T };
