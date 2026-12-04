// Left panel: Media bin, Music library, and the Inspector (mounted from inspector.mjs) behind three tabs.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, $, esc, clock, drag, clamp } from './util.mjs';
import { icon } from './icons.mjs';
import { mountInspector } from './inspector.mjs';

export function mountLeft(root) {
  root.innerHTML = `
    <div class="tabs" role="tablist">
      <button class="tab" role="tab" data-tab="media">${icon('film', 14)}<span>Bin</span><span class="count num" data-count="media"></span></button>
      <button class="tab" role="tab" data-tab="music">${icon('music', 14)}<span>Music</span></button>
      <button class="tab" role="tab" data-tab="inspect">${icon('adjust', 14)}<span>Inspector</span><i class="tab-dot" hidden></i></button>
    </div>
    <div class="tabpanes">
      <div class="tabpane" data-pane="media"></div>
      <div class="tabpane" data-pane="music"></div>
      <div class="tabpane" data-pane="inspect"></div>
    </div>`;
  const tabs = root.querySelectorAll('.tab');
  const panes = root.querySelectorAll('.tabpane');
  const syncTab = () => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === store.leftTab)));
    panes.forEach((p) => p.classList.toggle('on', p.dataset.pane === store.leftTab));
  };
  root.querySelector('.tabs').addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (t) store.setLeftTab(t.dataset.tab);
  });
  store.on('left-tab', syncTab);
  syncTab();

  // Selecting something on the timeline brings the inspector forward; clearing the selection returns to the bin.
  let before = 'media';
  const dot = root.querySelector('.tab-dot');
  store.on('selection', () => {
    const n = store.selectionCount;
    dot.hidden = !n;
    if (n && store.leftTab !== 'inspect') { if (store.selectionReveal !== false) { before = store.leftTab; store.setLeftTab('inspect'); } }
    else if (!n && store.leftTab === 'inspect') store.setLeftTab(before);
  });

  mountBin(root.querySelector('[data-pane="media"]'), root.querySelector('[data-count="media"]'));
  mountMusic(root.querySelector('[data-pane="music"]'));
  mountInspector(root.querySelector('[data-pane="inspect"]'));
}

// ───────────────────────────────────────────────────────────── media bin
function mountBin(pane, countEl) {
  const fileInput = h('input', { type: 'file', multiple: true, accept: 'video/*,audio/*,image/*,.mov,.mp4,.m4v,.mkv,.webm,.mp3,.wav,.m4a', hidden: true });
  const dropzone = h('div.dropzone', { role: 'button', tabindex: '0', 'aria-label': 'Add media' },
    h('span.dz-ico', { html: icon('drop-in', 22) }),
    h('b', 'Drop footage here'),
    h('small', { html: 'or <u>browse</u> — video, audio, stills' }));
  const samples = h('div.samples-cta',
    h('span.or', 'or'),
    h('button.btn.lg', { 'data-act': 'samples', html: `${icon('flask', 16)}<span>Load sample clips</span>` }),
    h('span', 'Four short clips, made on this machine — no upload needed.'));
  const uploadNote = h('div.upload-note', { hidden: true });
  const cards = h('div.cards');
  const bin = h('div.bin', fileInput, dropzone, samples, uploadNote, cards);
  pane.append(bin);

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => { if (e.key === 'Enter') fileInput.click(); });
  fileInput.addEventListener('change', () => { actions.upload(fileInput.files); fileInput.value = ''; });
  const samplesBtn = samples.querySelector('button');
  samplesBtn.addEventListener('click', () => actions.loadSamples());
  store.on('samples', ({ state }) => {
    samplesBtn.disabled = state === 'start';
    samplesBtn.innerHTML = state === 'start' ? `<span class="spinner"></span><span>Making sample clips…</span>` : `${icon('flask', 16)}<span>Load sample clips</span>`;
  });
  store.on('upload', (e) => {
    if (e.state === 'start' || e.state === 'progress') {
      uploadNote.hidden = false;
      uploadNote.innerHTML = `<span class="spinner"></span><span>Uploading ${e.count} file${e.count === 1 ? '' : 's'}</span><span class="bar" style="--p:${Math.round((e.progress || 0) * 100)}%"><i></i></span>`;
    } else uploadNote.hidden = true;
  });

  const els = new Map(); // mediaId → card element

  function cardFor(m) {
    const el = h('div.card', { dataset: { id: m.id } },
      h('div.card-thumb',
        h('div.card-frame.card-poster'),
        h('div.card-frame.card-strip'),
        h('div.card-scrubline'),
        h('span.card-kind'),
        h('span.card-dur.num'),
        h('button.card-del', { 'data-tip': 'Remove from bin', 'aria-label': 'Remove from bin', html: icon('close', 14) }),
        h('button.card-add', { 'data-tip': 'Add to the end of the timeline', 'aria-label': 'Add to timeline', html: icon('plus', 16) })),
      h('div.card-name'),
      h('div.card-meta.num'));
    const thumb = el.querySelector('.card-thumb');

    // hover-scrub across the filmstrip sprite
    thumb.addEventListener('pointermove', (e) => {
      const media = T.findMedia(store.project, m.id);
      if (!media || media.status !== 'ready' || !media.strip || e.buttons) return;
      const r = thumb.getBoundingClientRect();
      const f = clamp((e.clientX - r.left) / r.width, 0, 0.9999);
      const s = media.strip;
      const i = Math.min(s.count - 1, Math.floor(f * s.count));
      const col = i % s.cols, row = Math.floor(i / s.cols);
      const strip = el.querySelector('.card-strip');
      strip.style.backgroundPosition = `${s.cols > 1 ? (col / (s.cols - 1)) * 100 : 0}% ${s.rows > 1 ? (row / (s.rows - 1)) * 100 : 0}%`;
      el.querySelector('.card-scrubline').style.left = f * 100 + '%';
      el.querySelector('.card-dur').textContent = clock(Math.min(media.duration, i * s.interval), 1);
      el.classList.add('scrubbing');
    });
    thumb.addEventListener('pointerleave', () => {
      el.classList.remove('scrubbing');
      const media = T.findMedia(store.project, m.id);
      if (media) el.querySelector('.card-dur').textContent = media.duration ? clock(media.duration, 0) : '';
    });

    el.querySelector('.card-add').addEventListener('click', (e) => { e.stopPropagation(); actions.addClip(m.id); });
    el.querySelector('.card-del').addEventListener('click', (e) => { e.stopPropagation(); actions.deleteMedia(m.id); });
    thumb.addEventListener('dblclick', () => actions.addClip(m.id));

    // drag onto the timeline
    let ghost = null;
    drag(thumb, {
      threshold: 5,
      onStart: (down) => {
        if (down.target.closest('button')) return false;
        const media = T.findMedia(store.project, m.id);
        if (!media || media.status !== 'ready') return false;
        el.classList.remove('scrubbing');
        ghost = h('div.drag-ghost', h('div.g-thumb', { style: { backgroundImage: media.poster ? `url("${media.poster}")` : '' } }), h('div.g-name', media.name));
        document.body.append(ghost);
        return { media };
      },
      onMove: (e, { ctx }) => {
        ghost.style.translate = `${e.clientX - 40}px ${e.clientY - 30}px`;
        const ok = store.dnd?.hover({ x: e.clientX, y: e.clientY }, { kind: ctx.media.kind === 'audio' ? 'audio' : 'media', mediaId: m.id, source: m.id });
        ghost.classList.toggle('no-drop', !ok);
      },
      onEnd: (e, { ctx, cancelled }) => {
        ghost?.remove(); ghost = null;
        if (cancelled) return store.dnd?.leave();
        store.dnd?.drop({ x: e.clientX, y: e.clientY }, { kind: ctx.media.kind === 'audio' ? 'audio' : 'media', mediaId: m.id, source: m.id });
      },
      cursor: 'grabbing',
    });
    return el;
  }

  function paintCard(el, m, used) {
    el.dataset.status = m.status;
    el.classList.toggle('is-used', used);
    el.querySelector('.card-name').textContent = m.name;
    el.querySelector('.card-name').title = m.name;
    const thumb = el.querySelector('.card-thumb');
    const poster = el.querySelector('.card-poster');
    const strip = el.querySelector('.card-strip');
    const ratio = m.width && m.height ? `${m.width} / ${m.height}` : '16 / 9';
    poster.style.aspectRatio = ratio; strip.style.aspectRatio = ratio;
    thumb.querySelector('.card-busy')?.remove();
    thumb.querySelector('.card-error')?.remove();
    thumb.querySelector('.card-audio')?.remove();
    const kind = el.querySelector('.card-kind');
    kind.innerHTML = m.kind === 'audio' ? icon('music', 11) : m.kind === 'image' ? icon('image', 11) : '';
    kind.hidden = m.kind === 'video' || m.status !== 'ready';
    // the poster is ready long before the proxy: show it under the progress while the clip imports
    if (m.poster && m.status !== 'error' && poster.dataset.src !== m.poster) { poster.dataset.src = m.poster; poster.style.backgroundImage = `url("${m.poster}")`; }
    if (m.status === 'ready') {
      if (m.strip && strip.dataset.src !== m.strip.url) {
        strip.dataset.src = m.strip.url;
        strip.style.backgroundImage = `url("${m.strip.url}")`;
        strip.style.backgroundSize = `${m.strip.cols * 100}% ${m.strip.rows * 100}%`;
      }
      if (m.kind === 'audio' && !m.poster) thumb.append(h('div.card-audio', { html: icon('wave', 30) }));
      if (!el.classList.contains('scrubbing')) el.querySelector('.card-dur').textContent = m.kind === 'image' ? 'still' : clock(m.duration || 0, 0);
      el.querySelector('.card-meta').textContent = m.kind === 'audio' ? 'audio' : [m.width && `${m.width}×${m.height}`, m.fps && m.kind === 'video' && `${Math.round(m.fps)} fps`, m.kind === 'video' && m.hasAudio === false && 'silent'].filter(Boolean).join(' · ');
    } else if (m.status === 'processing') {
      const pct = Math.round((m.progress || 0) * 100);
      el.querySelector('.card-dur').textContent = '';
      el.querySelector('.card-meta').textContent = 'importing…';
      thumb.append(h('div.card-busy', { class: m.poster ? 'over-poster' : '', html: `<span class="label">Processing</span><span class="num">${pct}%</span><span class="bar" style="--p:${pct}%"><i></i></span>` }));
    } else {
      el.querySelector('.card-dur').textContent = '';
      el.querySelector('.card-meta').textContent = 'import failed';
      thumb.append(h('div.card-error', { html: `${icon('alert', 18)}<small>${esc(m.error || 'Could not read this file')}</small>`, title: m.error || '' }));
    }
  }

  function render() {
    const p = store.project;
    const usedIds = new Set([...p.timeline.clips.map((c) => c.mediaId), ...p.timeline.audio.map((a) => a.source)]);
    bin.classList.toggle('is-empty', p.media.length === 0);
    countEl.textContent = p.media.length || '';
    countEl.hidden = !p.media.length;
    dropzone.querySelector('b').textContent = p.media.length ? 'Drop or browse to add more' : 'Drop footage here';
    const seen = new Set();
    p.media.forEach((m, i) => {
      seen.add(m.id);
      let el = els.get(m.id);
      if (!el) { el = cardFor(m); el.style.animationDelay = `${Math.min(i, 8) * 40}ms`; els.set(m.id, el); }
      if (cards.children[i] !== el) cards.insertBefore(el, cards.children[i] || null);
      paintCard(el, m, usedIds.has(m.id));
    });
    for (const [id, el] of els) if (!seen.has(id)) { el.remove(); els.delete(id); }
  }

  // the AI editor is looking at this clip
  store.on('agent-watch', ({ mediaId, on }) => {
    const el = els.get(mediaId);
    if (!el) return;
    el._watch = Math.max(0, (el._watch || 0) + (on ? 1 : -1));
    el.classList.toggle('watching', el._watch > 0);
    if (on && store.leftTab === 'media') el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  store.on('agent-state', (a) => { if (!a.busy) for (const el of els.values()) { el._watch = 0; el.classList.remove('watching'); } });
  store.on('project', (e) => { if (e.cause !== 'drag') render(); });
  store.on('media', (m) => {
    const el = els.get(m.id);
    if (!el) return render();
    if (m.status === 'processing') {
      const busy = el.querySelector('.card-busy');
      if (busy) {
        const pct = Math.round((m.progress || 0) * 100);
        busy.querySelector('.num').textContent = pct + '%';
        busy.querySelector('.bar').style.setProperty('--p', pct + '%');
        return;
      }
    }
    paintCard(el, m, el.classList.contains('is-used'));
  });
  render();
}

// ───────────────────────────────────────────────────────────── music library
function mountMusic(pane) {
  const list = h('div.music-list');
  pane.append(h('div.music',
    h('div.music-intro', 'Original beds, composed in code. Drag one under the cut, or press +.'),
    list));
  const audio = new Audio();
  audio.preload = 'none';
  let playingId = null, raf = 0;

  const stop = () => {
    audio.pause();
    cancelAnimationFrame(raf);
    list.querySelector('.is-playing')?.classList.remove('is-playing');
    list.querySelectorAll('.track-play').forEach((b) => (b.innerHTML = icon('play', 15)));
    playingId = null;
  };
  const tick = () => {
    const row = list.querySelector('.is-playing');
    if (row && audio.duration) row.querySelector('.track-bar').style.setProperty('--p', `${(audio.currentTime / audio.duration) * 100}%`);
    raf = requestAnimationFrame(tick);
  };
  audio.addEventListener('ended', stop);
  store.on('transport', ({ playing }) => { if (playing) stop(); });
  store.on('left-tab', (tab) => { if (tab !== 'music') stop(); });

  function audition(track, row) {
    if (playingId === track.id) return stop();
    stop();
    store.setPlaying(false);
    audio.src = track.url;
    audio.currentTime = 0;
    audio.volume = 0.8;
    audio.play().catch(() => {});
    playingId = track.id;
    row.classList.add('is-playing');
    row.querySelector('.track-play').innerHTML = icon('pause', 15);
    tick();
  }

  function render() {
    const used = new Set(store.project.timeline.audio.map((a) => a.source));
    if (!store.music.length) {
      list.innerHTML = `<div class="empty" style="height:auto;padding:30px 10px"><span>${icon('music', 26)}</span><b>No music yet</b><span>The library loads with the server.</span></div>`;
      return;
    }
    if (list.children.length !== store.music.length || list.querySelector('.empty')) {
      list.replaceChildren(...store.music.map((track) => {
        const row = h('div.track', { dataset: { id: track.id } },
          h('button.track-play', { 'aria-label': `Audition ${track.name}`, html: icon('play', 15) }),
          h('div.track-main', h('b', track.name), h('small', track.mood || '')),
          h('div.track-meta.num', { html: `${track.bpm ? track.bpm + ' bpm' : ''}<br>${clock(track.duration || 0, 0)}` }),
          h('button.track-add', { 'data-tip': 'Add under the cut', 'aria-label': `Add ${track.name}`, html: icon('plus', 15) }),
          h('div.track-bar', h('i')));
        row.querySelector('.track-play').addEventListener('click', (e) => { e.stopPropagation(); audition(track, row); });
        row.querySelector('.track-add').addEventListener('click', (e) => { e.stopPropagation(); actions.addAudio(`builtin:${track.id}`, 0); });
        let ghost = null;
        const payload = { kind: 'audio', source: `builtin:${track.id}`, name: track.name };
        drag(row, {
          threshold: 5,
          onStart: (down) => {
            if (down.target.closest('button')) return false;
            ghost = h('div.drag-ghost.is-music', { html: `${icon('music', 14)}<span>${esc(track.name)}</span>` });
            document.body.append(ghost);
            return {};
          },
          onMove: (e) => {
            ghost.style.translate = `${e.clientX - 20}px ${e.clientY - 14}px`;
            ghost.classList.toggle('no-drop', !store.dnd?.hover({ x: e.clientX, y: e.clientY }, payload));
          },
          onEnd: (e, { cancelled }) => {
            ghost?.remove(); ghost = null;
            if (cancelled) return store.dnd?.leave();
            store.dnd?.drop({ x: e.clientX, y: e.clientY }, payload);
          },
          cursor: 'grabbing',
        });
        return row;
      }));
    }
    for (const row of list.children) row.classList.toggle('is-used', used.has(`builtin:${row.dataset.id}`));
  }
  store.on('music', render);
  store.on('project', (e) => { if (e.cause !== 'drag') render(); });
  render();
}
