// In-browser stand-in for the Cutting Room server (`?mock=1`). Same surface as RealApi in api.mjs:
// ops go through the shared applyOp, there is an undo stack, synthetic media, built-in music, a fake render,
// and a scripted AI editor that emits the real `agent` event shapes while it edits the timeline.
//
//   ?mock=1                 empty project
//   ?mock=1&state=bin       four clips in the bin
//   ?mock=1&state=edit      a finished little edit on the timeline
//   ?mock=1&state=ingest    clips mid-import, one failed
//   ?mock=1&agent=off       the editor reports itself unavailable
//   ?mock=1&speed=4         run the scripted agent faster (tests)
import * as T from '../../shared/timeline.mjs';
import { Emitter, sleep } from './util.mjs';
import { SYNTH_MEDIA, buildSynthAssets, buildContactSheet, synthMusicUrl } from './synth.mjs';

const clone = (v) => structuredClone(v);

export class MockApi extends Emitter {
  mode = 'mock';

  constructor(params) {
    super();
    this.params = params;
    this.state = params.get('state') || 'empty';
    this.speed = Number(params.get('speed')) || 1;
    this.project = T.createProject('Untitled cut');
    this.undoStack = [];
    this.redoStack = [];
    this.turns = new Map();     // turnId → project snapshot before the turn
    this.turnSeq = 0;
    this.agentRun = null;
    this.renderJob = null;
    this.musicUrls = new Map();
    this.ready = this._seed();
  }

  // ── fixtures ───────────────────────────────────────────────
  async _addSynth(def, { status = 'ready', progress = 1, error } = {}) {
    const p = this.project;
    p.seq.m += 1;
    const id = `m${p.seq.m}`;
    const assets = await buildSynthAssets(def);
    const media = {
      id, name: def.name, kind: 'video', status, progress, error,
      duration: def.duration, width: def.width, height: def.height, fps: 30, hasAudio: def.hasAudio,
      url: `synth:${def.scene}`, poster: assets.poster, strip: assets.strip, peaksUrl: `synth-peaks:${def.scene}`,
      analysis: { scenes: [def.duration * 0.33, def.duration * 0.7].map((n) => +n.toFixed(2)), silences: [], meanVolume: -18, note: '' },
      synth: def,
    };
    p.media.push(media);
    return media;
  }

  async _seed() {
    const s = this.state;
    if (s === 'empty') return;
    for (const def of SYNTH_MEDIA) await this._addSynth(def);
    if (s === 'ingest') {
      const m = this.project.media;
      m[1].status = 'processing'; m[1].progress = 0.42;
      m[2].status = 'processing'; m[2].progress = 0.08;
      m[3].status = 'error'; m[3].error = 'ffprobe could not read this file (moov atom not found)';
      this._tickIngest();
    }
    if (s === 'edit') {
      const ops = [
        ['add_clip', { mediaId: 'm1', in: 1.2, out: 5.6, zoom: { from: 1, to: 1.12 } }],
        ['add_clip', { mediaId: 'm3', in: 0.8, out: 4.1, look: 'vivid', transition: { type: 'dissolve', duration: 0.6 } }],
        ['add_clip', { mediaId: 'm2', in: 2.0, out: 5.5, look: 'teal-shadow', speed: 1.5 }],
        ['add_clip', { mediaId: 'm4', in: 1.0, out: 4.8, fit: 'contain', transition: { type: 'wipe-left', duration: 0.5 } }],
        ['add_clip', { mediaId: 'm1', in: 8.5, out: 13.5, look: 'golden', transition: { type: 'fade', duration: 0.8 }, speed: 0.5, muted: true }],
        ['add_text', { text: 'First light', start: 0.4, end: 3.6, style: 'title', anim: 'slide-up' }],
        ['add_text', { text: 'Harbour to ridge\nin one morning', start: 4.2, end: 7.6, style: 'lower-third', anim: 'fade' }],
        ['add_text', { text: 'Sunday, 6 am', start: 0.9, end: 3.4, style: 'kicker', position: 'top-left' }],
        ['add_audio', { source: 'builtin:first-light', start: 0, volume: 0.55 }],
        ['set_name', { name: 'Morning reel' }],
      ];
      for (const [op, args] of ops) this.project = T.applyOp(this.project, op, args).project;
    }
  }

  _tickIngest() {
    const iv = setInterval(() => {
      let busy = false;
      for (const m of this.project.media) {
        if (m.status !== 'processing') continue;
        m.progress = Math.min(1, m.progress + 0.02 + Math.random() * 0.03);
        if (m.progress >= 1) { m.status = 'ready'; this._emitProject(); }
        else busy = true;
        this.emit('media', { id: m.id, status: m.status, progress: m.progress });
      }
      if (!busy) clearInterval(iv);
    }, 220);
  }

  _emitProject(meta = {}) {
    this.emit('project', { project: clone(this.project), canUndo: this.undoStack.length > 0, canRedo: this.redoStack.length > 0, source: 'media', ...meta });
  }

  _commit(next, { record = true } = {}) {
    if (record) { this.undoStack.push(this.project); this.redoStack.length = 0; }
    this.project = next;
  }

  // ── HTTP surface ───────────────────────────────────────────
  async getProject() { await this.ready; return clone(this.project); }

  async op(op, args) {
    await sleep(8);
    const { project, result } = T.applyOp(this.project, op, args);   // throws like the server's 400
    this._commit(project);
    return { project: clone(project), result, canUndo: true, canRedo: false };
  }
  async ops(list) {
    await sleep(8);
    let p = this.project;
    const results = [];
    for (const { op, args } of list) { const r = T.applyOp(p, op, args); p = r.project; results.push(r.result); }
    this._commit(p);
    return { project: clone(p), results, canUndo: true, canRedo: false };
  }

  async undo() {
    if (!this.undoStack.length) return { project: clone(this.project), ok: false, canUndo: false, canRedo: this.redoStack.length > 0 };
    this.redoStack.push(this.project);
    const prev = this.undoStack.pop();
    this.project = { ...prev, media: this.project.media, version: this.project.version + 1 };
    return { project: clone(this.project), ok: true, canUndo: this.undoStack.length > 0, canRedo: true };
  }
  async redo() {
    if (!this.redoStack.length) return { project: clone(this.project), ok: false, canUndo: this.undoStack.length > 0, canRedo: false };
    this.undoStack.push(this.project);
    const next = this.redoStack.pop();
    this.project = { ...next, media: this.project.media, version: this.project.version + 1 };
    return { project: clone(this.project), ok: true, canUndo: true, canRedo: this.redoStack.length > 0 };
  }
  async revertTurn(turnId) {
    const snap = this.turns.get(turnId);
    if (!snap) throw new Error('That turn can no longer be reverted');
    this._commit({ ...snap, media: this.project.media, version: this.project.version + 1 });
    return { project: clone(this.project) };
  }
  async reset(keepMedia) {
    const fresh = T.createProject('Untitled cut');
    if (keepMedia) { fresh.media = this.project.media; fresh.seq.m = this.project.seq.m; }
    fresh.version = this.project.version + 1;
    this.project = fresh;
    this.undoStack.length = 0; this.redoStack.length = 0;
    return clone(fresh);
  }

  async samples() {
    const added = [];
    for (const def of SYNTH_MEDIA) {
      if (this.project.media.some((m) => m.name === def.name)) continue;
      added.push(await this._addSynth(def, { status: 'processing', progress: 0 }));
    }
    this.project.version += 1;
    this._emitProject();
    this._tickIngest();
    return { media: clone(added) };
  }

  async music() {
    return T.MUSIC.map((m, i) => {
      if (!this.musicUrls.has(m.id)) this.musicUrls.set(m.id, synthMusicUrl(i));
      return { ...m, url: this.musicUrls.get(m.id) };
    });
  }

  async deleteMedia(id) {
    const p = clone(this.project);
    p.media = p.media.filter((m) => m.id !== id);
    p.timeline.clips = p.timeline.clips.filter((c) => c.mediaId !== id);
    p.timeline.audio = p.timeline.audio.filter((a) => a.source !== id);
    p.version += 1;
    this._commit(p);
    this._emitProject();
    return { project: clone(p) };
  }

  async upload(files, onProgress) {
    // Mock ingest: every dropped file becomes one of the synthetic clips under the dropped file's name.
    const added = [];
    let i = 0;
    for (const f of files) {
      onProgress && onProgress(++i / files.length);
      const def = { ...SYNTH_MEDIA[(this.project.media.length + i) % SYNTH_MEDIA.length], name: f.name };
      const ok = /^(video|audio|image)\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|mp3|wav|m4a|jpg|jpeg|png)$/i.test(f.name);
      added.push(await this._addSynth(def, ok ? { status: 'processing', progress: 0 } : { status: 'error', progress: 0, error: 'Unsupported file type' }));
    }
    this.project.version += 1;
    this._emitProject();
    this._tickIngest();
    return { media: clone(added) };
  }

  frameUrl() { return ''; }

  // ── render ─────────────────────────────────────────────────
  async render(quality) {
    const jobId = 'r' + Date.now();
    this.renderJob = { jobId, cancelled: false };
    const job = this.renderJob;
    (async () => {
      this.emit('render', { jobId, status: 'running', progress: 0, quality });
      for (let p = 0; p <= 1.0001; p += 0.04) {
        await sleep(110 / this.speed);
        if (job.cancelled) { this.emit('render', { jobId, status: 'cancelled', progress: p }); return; }
        this.emit('render', { jobId, status: 'running', progress: Math.min(1, p), quality });
      }
      this.emit('render', { jobId, status: 'done', progress: 1, url: '#mock-export.mp4', quality });
    })();
    return { jobId };
  }
  async renderCancel() { if (this.renderJob) this.renderJob.cancelled = true; return {}; }

  // ── the scripted editor ────────────────────────────────────
  async agentStatus() {
    if (this.params.get('agent') === 'off') {
      return { available: false, auth: 'none', model: null, busy: false, reason: 'Claude Code is not signed in on this machine (no credentials found by the Agent SDK).' };
    }
    return { available: true, auth: 'mock', model: 'scripted-editor', busy: !!this.agentRun, reason: null };
  }
  async agentReset() { this.agentRun = null; return {}; }
  async agentStop() { if (this.agentRun) this.agentRun.stopped = true; return {}; }

  async agentSend(text, context) {
    const turnId = `turn-${++this.turnSeq}`;
    const run = (this.agentRun = { turnId, stopped: false });
    this.turns.set(turnId, this.project);
    this._script(run, String(text || ''), context || {}).catch((err) => {
      this.emit('agent', { turnId, type: 'error', message: err.message });
    }).finally(() => { if (this.agentRun === run) this.agentRun = null; });
    return { turnId };
  }

  async _script(run, text, context) {
    const { turnId } = run;
    const wait = async (ms) => { await sleep(ms / this.speed); if (run.stopped) throw new StopSignal(); };
    const ev = (e) => this.emit('agent', { turnId, ...e });
    let callSeq = 0;
    const say = async (s) => {
      for (const word of s.split(/(?<=\s)/)) { ev({ type: 'text', delta: word }); await wait(26 + Math.random() * 40); }
    };
    const tool = async (name, args, label, fn, { ms = 420 } = {}) => {
      const callId = `${turnId}-c${++callSeq}`;
      ev({ type: 'tool', callId, name, args, label });
      await wait(ms);
      try {
        const out = (await fn()) || {};
        ev({ type: 'tool-result', callId, ok: true, summary: out.summary || 'ok', images: out.images });
      } catch (err) {
        ev({ type: 'tool-result', callId, ok: false, summary: err.message });
      }
      await wait(160);
    };
    const op = (name, args) => () => {
      const { project, result } = T.applyOp(this.project, name, args);
      this._commit(project);
      this._emitProject({ source: 'agent', turnId });
      return { summary: T.describeOp(name, args, result) };
    };

    try {
      ev({ type: 'start' });
      await wait(300);
      const lower = text.toLowerCase();

      if (/\b(fail|error)\b/.test(lower)) {
        await say('Let me try that. ');
        await tool('trim_clip', { clipId: 'c99', out: 2 }, 'Trim clip 99 to 2.0 s', op('trim_clip', { clipId: 'c99', out: 2 }));
        throw new Error('The scripted editor was asked to fail — this is what an error looks like.');
      }

      if (!this.project.media.some((m) => m.status === 'ready')) {
        await say('The bin is empty, so there is nothing for me to cut yet. ');
        ev({ type: 'ask', question: 'Want me to work with the built-in sample clips?', options: ['Load the sample clips', 'I’ll add my own footage'] });
        return;
      }

      if (/\?$/.test(lower.trim()) && /which|should|what/.test(lower)) {
        await say('Two ways to go here, and they feel quite different. ');
        ev({ type: 'ask', question: 'Which direction should the cut take?', options: ['Calm and slow, long takes', 'Punchy — fast cuts on the beat', 'Surprise me'] });
        return;
      }

      const media = this.project.media.filter((m) => m.status === 'ready' && m.kind === 'video');
      const hasCut = this.project.timeline.clips.length > 0;

      if (/vertical|reels|9:16|portrait/.test(lower) && hasCut) {
        await say('Going vertical. I’ll reframe for 9:16 and tighten every shot so it moves. ');
        await tool('set_settings', { aspect: '9:16' }, 'Switch the frame to 9:16', op('set_settings', { aspect: '9:16' }));
        for (const c of this.project.timeline.clips.slice(0, 4)) {
          const len = (c.out - c.in);
          if (len > 2.2) await tool('trim_clip', { clipId: c.id, out: +(c.in + 2).toFixed(2) }, `Trim ${c.id} to 2.0 s`, op('trim_clip', { clipId: c.id, out: +(c.in + 2).toFixed(2) }), { ms: 300 });
        }
        const first = this.project.timeline.clips[1];
        if (first) await tool('update_clip', { clipId: first.id, transition: 'flash' }, `Flash cut into ${first.id}`, op('update_clip', { clipId: first.id, transition: { type: 'flash', duration: 0.3 } }));
        await say('Done — tighter, taller, and it now runs ' + T.timelineDuration(this.project).toFixed(1) + ' seconds.');
        ev({ type: 'done', summary: 'Reframed to 9:16 and tightened the cut.', suggestions: ['Add a punchy title', 'Speed up the middle shot', 'Export a preview'] });
        return;
      }

      if (/music|dissolve|calm|gentle/.test(lower) && hasCut) {
        await say('I’ll lay a calm bed under it and soften the joins. ');
        await tool('list_music', {}, 'Browse the music library', async () => ({ summary: '5 tracks' }), { ms: 260 });
        for (const a of this.project.timeline.audio) await tool('remove_audio', { audioId: a.id }, `Remove ${a.id}`, op('remove_audio', { audioId: a.id }), { ms: 200 });
        await tool('add_audio', { source: 'builtin:slow-tide' }, 'Add “Slow Tide” under the whole cut', op('add_audio', { source: 'builtin:slow-tide', start: 0, volume: 0.5, fadeIn: 1, fadeOut: 2 }));
        for (const c of this.project.timeline.clips.slice(1)) {
          await tool('update_clip', { clipId: c.id, transition: 'dissolve' }, `Dissolve into ${c.id}`, op('update_clip', { clipId: c.id, transition: { type: 'dissolve', duration: 0.7 } }), { ms: 240 });
        }
        await say('Every join is now a 0.7 s dissolve, with “Slow Tide” ducking under the clips that have sound.');
        ev({ type: 'done', summary: 'Added music and dissolves.', suggestions: ['Make the ending fade to black', 'Try a warmer look', 'Export a preview'] });
        return;
      }

      // Default: watch everything, then assemble a highlight reel.
      await say(context?.selection?.clipIds?.length ? 'Starting from your selection. ' : 'Let me look through the footage first. ');
      for (const m of media.slice(0, 4)) {
        await tool('watch_media', { mediaId: m.id }, `Watching ${m.name}`, async () => ({
          summary: `${m.duration.toFixed(1)} s · ${m.analysis.scenes.length + 1} scenes`,
          images: [await buildContactSheet(m.synth, 6)],
        }), { ms: 700 });
      }
      await say('Good material. The dawn light is the opener, the ridge has the most motion, and the pour makes a quiet ending. Cutting a first pass now. ');
      await tool('clear_timeline', {}, 'Clear the timeline', op('clear_timeline', {}), { ms: 260 });
      const picks = [
        [media[0], 1.0, 4.6, { zoom: { from: 1, to: 1.1 } }],
        [media[2] || media[0], 0.6, 3.4, { look: 'vivid' }],
        [media[1] || media[0], 2.2, 5.4, { look: 'teal-shadow' }],
        [media[0], 8.0, 11.0, { look: 'golden' }],
        [media[3] || media[0], 1.5, 5.5, { fit: 'contain' }],
      ];
      for (const [m, a, b, extra] of picks) {
        await tool('add_clip', { mediaId: m.id, in: a, out: b }, `Add ${m.name} ${a.toFixed(1)}–${b.toFixed(1)} s`, op('add_clip', { mediaId: m.id, in: a, out: b, ...extra }), { ms: 340 });
      }
      const clips = () => this.project.timeline.clips;
      await tool('trim_clip', { clipId: clips()[1].id, out: 2.9 }, `Trim ${clips()[1].id} to 2.3 s`, op('trim_clip', { clipId: clips()[1].id, out: 2.9 }));
      await tool('move_clip', { clipId: clips()[3].id, index: 1 }, `Move ${clips()[3].id} to position 2`, op('move_clip', { clipId: clips()[3].id, index: 1 }));
      await tool('update_clip', { clipId: clips()[2].id, transition: 'dissolve' }, `Dissolve into ${clips()[2].id}`, op('update_clip', { clipId: clips()[2].id, transition: { type: 'dissolve', duration: 0.6 } }));
      await tool('update_clip', { clipId: clips()[4].id, transition: 'fade' }, `Fade into ${clips()[4].id}`, op('update_clip', { clipId: clips()[4].id, transition: { type: 'fade', duration: 0.8 } }));
      await tool('remove_clip', { clipId: clips()[3].id }, `Drop ${clips()[3].id} — it drags`, op('remove_clip', { clipId: clips()[3].id }));
      await tool('add_text', { text: 'First light' }, 'Add the title “First light”', op('add_text', { text: 'First light', start: 0.3, end: 3.2, style: 'title', anim: 'slide-up' }));
      await tool('add_audio', { source: 'builtin:first-light' }, 'Lay “First Light” under the cut', op('add_audio', { source: 'builtin:first-light', start: 0, volume: 0.55 }));
      await tool('view_timeline', { at: 3.1 }, 'Checking the cut at 0:03', async () => ({ summary: 'looks right', images: [await buildContactSheet(media[0].synth, 3, 1, 4.6)] }), { ms: 600 });
      await say(`Here’s a ${T.timelineDuration(this.project).toFixed(0)}-second first pass: dawn opener with a slow push-in, a dissolve into the ridge, and the pour to close under a fade. Press play and tell me what to change.`);
      ev({ type: 'done', summary: 'Built a first cut with a title and music.', suggestions: ['Cut it punchy and vertical for Reels', 'Add calm music and gentle dissolves', 'Make the opener shorter'] });
    } catch (err) {
      if (err instanceof StopSignal) ev({ type: 'stopped' });
      else ev({ type: 'error', message: err.message });
    }
  }

  connect() { setTimeout(() => this.emit('connection', { online: true }), 0); }
}

class StopSignal extends Error {}
