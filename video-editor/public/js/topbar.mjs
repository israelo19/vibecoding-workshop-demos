// Top bar: brand, project name, undo/redo, aspect switcher, export, new project.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, $, esc, toast } from './util.mjs';
import { icon } from './icons.mjs';
import { popover, openModal } from './overlays.mjs';

const ASPECT_GLYPH = { '16:9': [16, 9], '9:16': [8, 14], '1:1': [11, 11], '4:5': [10, 12.500] };

export function mountTopbar(root) {
  root.innerHTML = `
    <div class="brand" data-tip="Cutting Room">
      <svg class="brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="4.500" y="9" width="23" height="14" rx="1.800" stroke="#edeae2" stroke-width="1.800"/>
        <path d="M4.500 13.500h3.500M4.500 18.500h3.500M24 13.500h3.500M24 18.500h3.500" stroke="#edeae2" stroke-width="1.800"/>
        <path d="M18.500 4.500l-5 23" stroke="#f2c230" stroke-width="2.800" stroke-linecap="round"/>
      </svg>
      <span class="brand-name">Cutting Room</span>
    </div>
    <input class="proj-name" spellcheck="false" maxlength="80" aria-label="Project name" data-tip="Rename project">
    <div class="group">
      <button class="btn ghost icon" data-act="undo" data-tip="Undo" data-key="⌘Z">${icon('undo', 17)}</button>
      <button class="btn ghost icon" data-act="redo" data-tip="Redo" data-key="⇧⌘Z">${icon('redo', 17)}</button>
    </div>
    <span class="sep"></span>
    <div class="seg aspects" role="group" aria-label="Frame aspect"></div>
    <span class="spacer"></span>
    <span class="status-badges"></span>
    <button class="btn ghost icon" data-act="keys" data-tip="Keyboard shortcuts" data-key="?">${icon('keyboard', 17)}</button>
    <button class="btn ghost" data-act="new" data-tip="Start a new project">${icon('new', 16)}<span>New project</span></button>
    <div class="export"></div>
  `;

  const name = $('.proj-name', root);
  const aspects = $('.aspects', root);
  const exportEl = $('.export', root);
  const badges = $('.status-badges', root);

  aspects.innerHTML = Object.keys(T.ASPECTS).map((a) => {
    const [w, hh] = ASPECT_GLYPH[a];
    return `<button class="seg-btn aspect-btn" data-aspect="${a}" data-tip="${esc(T.ASPECTS[a].label)}"><i class="aspect-ico" style="width:${w}px;height:${hh}px"></i><span class="num">${a}</span></button>`;
  }).join('');
  aspects.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aspect]');
    if (!b || b.dataset.aspect === store.project.settings.aspect) return;
    store.run('set_settings', { aspect: b.dataset.aspect });
  });

  const commitName = () => {
    const v = name.value.trim();
    if (!v) { name.value = store.project.name; return; }
    if (v !== store.project.name) store.run('set_name', { name: v });
  };
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { name.blur(); }
    if (e.key === 'Escape') { name.value = store.project.name; name.blur(); }
  });
  name.addEventListener('blur', commitName);
  name.addEventListener('focus', () => name.select());

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'undo') actions.undo();
    else if (act === 'redo') actions.redo();
    else if (act === 'keys') store.emit('show-keys');
    else if (act === 'new') newProjectMenu(b);
    else if (act === 'export') exportMenu(b);
    else if (act === 'cancel-render') actions.cancelRender();
    else if (act === 'dismiss-render') store.setRender({ status: 'idle', url: null, progress: 0 });
    else if (act === 'play-export') playExport();
  });

  function newProjectMenu(anchor) {
    const hasMedia = store.project.media.length > 0;
    const hasEdit = store.project.timeline.clips.length + store.project.timeline.texts.length + store.project.timeline.audio.length > 0;
    popover(anchor, (close) => [
      h('div.pop-note', hasEdit ? 'Starting over clears the timeline and its undo history.' : 'Start from a clean bench.'),
      hasMedia && h('button.pop-item', { onclick: () => { close(); actions.newProject(true); } },
        h('span', { html: icon('film', 18) }), h('span', h('b', 'New project, keep the bin'), h('small', `${store.project.media.length} clip${store.project.media.length === 1 ? '' : 's'} stay imported`))),
      h('button.pop-item', { onclick: () => { close(); actions.newProject(false); } },
        h('span', { html: icon('trash', 18) }), h('span', h('b', hasMedia ? 'New project, empty bin' : 'New project'), h('small', 'Remove all media and start fresh'))),
    ]);
  }

  function exportMenu(anchor) {
    const p = store.project;
    const d = T.timelineDuration(p);
    popover(anchor, (close) => [
      h('button.pop-item', { onclick: () => { close(); actions.exportRender('preview'); } },
        h('span', { html: icon('eye', 18) }), h('span', h('b', 'Preview render'), h('small', 'Fast, half resolution — check the cut'))),
      h('button.pop-item', { onclick: () => { close(); actions.exportRender('final'); } },
        h('span', { html: icon('export', 18) }), h('span', h('b', 'Final MP4'), h('small', `${p.settings.width}×${p.settings.height} · ${p.settings.fps} fps · ${d.toFixed(1)} s`))),
    ]);
  }

  function playExport() {
    const r = store.render;
    if (!r.url) return;
    store.setPlaying(false);
    const video = h('video', { src: r.url, controls: true, autoplay: true, style: { width: '100%', maxHeight: '70vh', background: '#000', borderRadius: '6px' } });
    openModal({
      title: `Export · ${store.project.name}`,
      wide: true,
      body: [video, h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '12px' } },
        h('a.btn.primary', { href: r.url, download: fileName(), html: `${icon('download', 16)}<span>Download MP4</span>` }))],
      onClose: () => { video.pause(); video.removeAttribute('src'); video.load(); },
    });
  }
  const fileName = () => `${(store.project.name || 'cutting-room').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'cutting-room'}.mp4`;

  function renderExport() {
    const r = store.render;
    const running = r.status === 'running' || r.status === 'queued';
    if (running) {
      const pct = Math.round((r.progress || 0) * 100);
      exportEl.innerHTML = `
        <div class="export-progress" style="--p:${pct}%">
          <span class="spinner"></span>
          <span>${r.quality === 'final' ? 'Rendering final' : 'Rendering preview'}</span>
          <span class="num">${pct}%</span>
          <button class="btn ghost sm icon" data-act="cancel-render" data-tip="Cancel export">${icon('close', 14)}</button>
        </div>`;
    } else if (r.status === 'done' && r.url) {
      exportEl.innerHTML = `
        <div class="export-done">
          <i class="ok">${icon('check', 15)}</i><span>${r.quality === 'final' ? 'Final' : 'Preview'} ready</span>
          <button class="btn sm ghost" data-act="play-export">${icon('play', 13)}<span>Play</span></button>
          <a class="btn sm ghost" href="${esc(r.url)}" download="${esc(fileName())}">${icon('download', 14)}<span>Download</span></a>
          <button class="btn ghost sm icon" data-act="dismiss-render" data-tip="Dismiss">${icon('close', 13)}</button>
        </div>
        <button class="btn primary" data-act="export">${icon('export', 16)}<span>Export</span></button>`;
    } else {
      exportEl.innerHTML = `<button class="btn primary" data-act="export">${icon('export', 16)}<span>Export</span>${icon('chev-down', 12)}</button>`;
    }
  }

  function renderBadges() {
    badges.innerHTML = [
      store.api.mode === 'mock'
        ? (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
          ? '<span class="badge-mock" data-tip="No server — running on built-in mock data">Mock</span>'
          : '<span class="badge-mock" data-tip="Scripted demo: sample clips and a pre-written edit. The real AI editor runs on your own machine with your own footage.">Demo</span>')
        : '',
      !store.online ? '<span class="badge-mock badge-offline" data-tip="Lost the connection to the server — retrying">Offline</span>' : '',
    ].join('');
  }

  function sync() {
    const p = store.project;
    if (document.activeElement !== name) name.value = p.name || '';
    document.title = `${p.name || 'Untitled'} — Cutting Room`;
    for (const b of aspects.children) b.setAttribute('aria-pressed', String(b.dataset.aspect === p.settings.aspect));
  }

  const paintHistory = () => {
    if (store.api.mode !== 'real' && !store.canUndo && !store.canRedo) return;   // unknown: leave both enabled
    root.querySelector('[data-act="undo"]').classList.toggle('is-dim', !store.canUndo);
    root.querySelector('[data-act="redo"]').classList.toggle('is-dim', !store.canRedo);
  };
  store.on('history', paintHistory);
  store.on('project', sync);
  let lastRenderError = null;
  store.on('render', (r) => {
    renderExport();
    if (r.status === 'error' && r.error && r.error !== lastRenderError) { lastRenderError = r.error; toast(`Export failed: ${r.error}`, { kind: 'error', ms: 6000 }); }
    if (r.status === 'running') lastRenderError = null;
  });
  store.on('connection', renderBadges);
  sync();
  renderExport();
  renderBadges();
}
