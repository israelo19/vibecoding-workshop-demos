// Inspector for the current selection: clip(s), a title, or a sound item.
// Sliders preview on a local draft while they move and commit one op on release, so undo stays tidy.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, esc, dur as fmtDur, clock } from './util.mjs';
import { icon } from './icons.mjs';
import { lookFilter } from './grade.mjs';

const TEXT_COLORS = ['#ffffff', '#f4f1ea', '#141415', '#F2C230', '#E5484D', '#4CC3D9', '#ff9f6b', '#9be29b'];
const ACCENTS = ['#F2C230', '#ffffff', '#E5484D', '#4CC3D9', '#ff7a45', '#8f7af0', '#3fb37f', '#141415'];
const POSITIONS = ['top-left', 'top', 'top-right', null, 'center', null, 'bottom-left', 'bottom', 'bottom-right'];

export function mountInspector(pane) {
  const root = h('div.insp');
  pane.append(root);
  let syncers = [];       // functions that refresh control values from the project
  let shownKey = '';

  // ── control builders ───────────────────────────────────────
  function slider({ label, min, max, step, get, format, bipolar = false, preview, commit, reset, disabled }) {
    const input = h('input.slider', { type: 'range', min, max, step, class: bipolar ? 'bipolar' : '' });
    const val = h('span.val.num');
    const paint = (v) => {
      const pct = ((v - min) / (max - min)) * 100;
      input.style.setProperty('--pct', pct + '%');
      input.style.setProperty('--from', bipolar ? ((0 - min) / (max - min)) * 100 + '%' : '0%');
      val.textContent = format(v);
    };
    let live = false;
    input.addEventListener('input', () => { live = true; const v = +input.value; paint(v); preview(v); });
    input.addEventListener('change', () => { live = false; commit(+input.value); input.blur(); });
    if (reset != null) input.addEventListener('dblclick', () => { input.value = reset; paint(reset); commit(reset); });
    const row = h('div.ctl', { 'aria-disabled': disabled ? 'true' : null }, h('label', label), input, val);
    syncers.push(() => { if (live) return; const v = get(); if (v == null) return; input.value = v; paint(+v); });
    return row;
  }
  function segmented({ label, options, get, set, wide = true }) {
    const seg = h('div.seg', { class: wide ? 'wide' : '' }, options.map(([value, text, ico]) =>
      h('button.seg-btn', { dataset: { v: String(value) }, html: `${ico ? icon(ico, 14) : ''}<span>${esc(text)}</span>`, onclick: () => set(value) })));
    syncers.push(() => { const v = String(get()); for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); });
    return label ? h('div.ctl.wide', h('label', label), seg) : h('div.ctl.stack', seg);
  }
  const section = (title, ico, ...kids) => h('section.sec', h('div.sec-head', { html: `${icon(ico, 14)}<span class="label">${esc(title)}</span><span class="spacer"></span>` }), kids);

  // ── clip(s) ────────────────────────────────────────────────
  function clipView(ids) {
    const first = () => T.findClip(store.project, ids[0]);
    const all = (args) => ids.map((clipId) => ['update_clip', { clipId, ...args }]);
    const preview = (args) => store.preview(all(args));
    const commit = (args) => store.runAll(all(args));
    const c0 = first();
    const media = T.findMedia(store.project, c0.mediaId);
    const index = store.project.timeline.clips.findIndex((c) => c.id === ids[0]);

    const thumb = h('div.insp-thumb', { style: media?.poster ? { backgroundImage: `url("${media.poster}")` } : null });
    const title = h('div.insp-title', h('b'), h('span.num'));
    syncers.push(() => {
      const c = first(); if (!c) return;
      const r = T.clipRange(store.project, c.id);
      title.firstChild.textContent = ids.length > 1 ? `${ids.length} clips selected` : (media?.name || c.mediaId);
      title.lastChild.textContent = ids.length > 1 ? 'changes apply to all of them' : `clip ${index + 1} · ${fmtDur(r?.duration || 0)} · ${c.in.toFixed(1)}–${c.out.toFixed(1)} s`;
    });
    root.append(h('div.insp-head', thumb, title,
      h('button.btn.ghost.icon.sm.danger-ghost', { 'data-tip': 'Delete', 'data-key': '⌫', html: icon('trash', 15), onclick: () => actions.deleteSelection() })));

    // speed + sound
    const hasAudio = media?.hasAudio !== false && media?.kind === 'video';
    const muteBtn = h('button.btn.ghost.sm.icon', { 'data-tip': 'Mute clip', 'data-key': 'M', onclick: () => commit({ muted: !first().muted }) });
    syncers.push(() => { const c = first(); if (!c) return; muteBtn.innerHTML = icon(c.muted ? 'mute' : 'volume', 15); muteBtn.classList.toggle('on', !!c.muted); });
    const sound = section('Speed & sound', 'speed',
      slider({ label: 'Speed', min: -2, max: 2, step: 0.05, get: () => Math.log2(first()?.speed || 1), format: (v) => `${+(2 ** v).toFixed(2)}×`,
        preview: (v) => preview({ speed: +(2 ** v).toFixed(2) }), commit: (v) => commit({ speed: +(2 ** v).toFixed(2) }), reset: 0 }),
      segmented({ label: '', options: [[0.5, '0.5×'], [1, '1×'], [1.5, '1.5×'], [2, '2×'], [4, '4×']], get: () => first()?.speed, set: (v) => commit({ speed: v }) }),
      slider({ label: 'Volume', min: 0, max: 2, step: 0.01, get: () => first()?.volume ?? 1, format: (v) => `${Math.round(v * 100)}%`, disabled: !hasAudio,
        preview: (v) => preview({ volume: v }), commit: (v) => commit({ volume: v }), reset: 1 }));
    sound.querySelector('.sec-head').append(muteBtn);
    if (!hasAudio) { muteBtn.disabled = true; sound.append(h('p.sec-note', media?.kind === 'image' ? 'Stills have no sound.' : 'This clip has no audio track.')); }
    root.append(sound);

    // look
    const looks = h('div.looks', T.LOOKS.map((look) => h('button.look', { dataset: { look }, onclick: () => commit({ look }) },
      h('i', { style: { backgroundImage: media?.poster ? `url("${media.poster}")` : '', filter: lookFilter(look) } }), h('span', T.LOOK_DEFS[look].label.replace('Golden hour', 'Golden').replace('Teal shadows', 'Teal')))));
    syncers.push(() => { const cur = first()?.look || 'none'; for (const b of looks.children) b.setAttribute('aria-pressed', String(b.dataset.look === cur)); });
    const adj = (key, label) => slider({ label, min: -1, max: 1, step: 0.01, bipolar: true, get: () => first()?.adjust?.[key] ?? 0, format: (v) => (v > 0 ? '+' : '') + Math.round(v * 100),
      preview: (v) => preview({ adjust: { [key]: v } }), commit: (v) => commit({ adjust: { [key]: v } }), reset: 0 });
    const grade = section('Look', 'look', looks, adj('brightness', 'Brightness'), adj('contrast', 'Contrast'), adj('saturation', 'Saturation'), adj('temperature', 'Warmth'));
    grade.querySelector('.sec-head').append(h('button.btn.ghost.sm', { onclick: () => commit({ look: 'none', adjust: { brightness: 0, contrast: 0, saturation: 0, temperature: 0 } }) }, 'Reset'));
    root.append(grade);

    // framing
    const zoomMode = () => { const z = first()?.zoom || { from: 1, to: 1 }; return Math.abs(z.from - z.to) < 0.005 ? (z.from > 1.005 ? 'held' : 'off') : z.to > z.from ? 'in' : 'out'; };
    root.append(section('Framing', 'fit',
      segmented({ label: 'Fit', options: [['cover', 'Fill frame'], ['contain', 'Show all']], get: () => first()?.fit, set: (v) => commit({ fit: v }) }),
      segmented({ label: 'Slow zoom', options: [['off', 'Off'], ['in', 'Push in'], ['out', 'Pull out']], get: zoomMode,
        set: (v) => commit({ zoom: v === 'off' ? { from: 1, to: 1 } : v === 'in' ? { from: 1, to: 1.15 } : { from: 1.15, to: 1 } }) }),
      slider({ label: 'Start', min: 1, max: 2, step: 0.01, get: () => first()?.zoom?.from ?? 1, format: (v) => `${v.toFixed(2)}×`, preview: (v) => preview({ zoom: { from: v } }), commit: (v) => commit({ zoom: { from: v } }), reset: 1 }),
      slider({ label: 'End', min: 1, max: 2, step: 0.01, get: () => first()?.zoom?.to ?? 1, format: (v) => `${v.toFixed(2)}×`, preview: (v) => preview({ zoom: { to: v } }), commit: (v) => commit({ zoom: { to: v } }), reset: 1 })));

    // transition
    if (ids.length === 1 && index === 0) {
      root.append(section('Transition in', 'transition', h('p.sec-note', 'The first clip always cuts in. Select a later clip to choose how the edit arrives at it.')));
    } else {
      const grid = h('div.tr-grid.in-insp', T.TRANSITIONS.map((type) => h('button.tr-opt', { dataset: { type },
        html: `${icon('tr-' + type, 20)}<span>${esc(T.TRANSITION_DEFS[type].label.replace('Fade through black', 'Fade').replace('Cross dissolve', 'Dissolve'))}</span>`,
        onclick: () => commit({ transition: { type, duration: first()?.transition?.duration || T.LIMITS.defaultTransition } }) })));
      syncers.push(() => { const cur = first()?.transition?.type || 'cut'; for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.type === cur)); });
      const len = slider({ label: 'Length', min: 0.1, max: T.LIMITS.maxTransition, step: 0.05, get: () => first()?.transition?.duration || T.LIMITS.defaultTransition, format: (v) => `${v.toFixed(2)} s`,
        preview: (v) => { const t = first()?.transition?.type; if (t && t !== 'cut') preview({ transition: { type: t, duration: v } }); },
        commit: (v) => { const t = first()?.transition?.type; if (t && t !== 'cut') commit({ transition: { type: t, duration: v } }); } });
      syncers.push(() => len.setAttribute('aria-disabled', String((first()?.transition?.type || 'cut') === 'cut')));
      // an overlap can never be longer than half of either neighbour — say so when the timeline shortens it
      const capped = h('p.sec-note', { hidden: true });
      syncers.push(() => {
        const c = first();
        const eff = c && ids.length === 1 ? T.clipRange(store.project, c.id)?.transition : null;
        const want = c?.transition?.type !== 'cut' ? c?.transition?.duration || 0 : 0;
        const short = !!eff && want > 0 && eff.duration < want - 0.02;
        capped.hidden = !short;
        if (short) capped.textContent = eff.type === 'cut' ? 'These clips are too short to overlap, so this plays as a cut.' : `Plays as ${eff.duration.toFixed(2)} s — an overlap can use at most half of either clip.`;
      });
      root.append(section('Transition in', 'transition', grid, len, capped));
    }
  }

  // ── title ──────────────────────────────────────────────────
  function textView(id) {
    const get = () => T.findText(store.project, id);
    const preview = (args) => store.preview([['update_text', { textId: id, ...args }]]);
    const commit = (args) => store.run('update_text', { textId: id, ...args });
    const title = h('div.insp-title', h('b'), h('span.num'));
    syncers.push(() => { const t = get(); if (!t) return; title.firstChild.textContent = t.text.split('\n')[0]; title.lastChild.textContent = `${T.TEXT_STYLE_DEFS[t.style]?.label || t.style} · ${clock(t.start, 1)} → ${clock(t.end, 1)}`; });
    root.append(h('div.insp-head', h('div.insp-thumb.tape', { html: icon('text', 20) }), title,
      h('button.btn.ghost.icon.sm.danger-ghost', { 'data-tip': 'Delete', 'data-key': '⌫', html: icon('trash', 15), onclick: () => actions.deleteSelection() })));

    const area = h('textarea.field', { rows: 3, spellcheck: false, maxLength: T.LIMITS.maxTextLength, 'aria-label': 'Title text', dataset: { testid: 'text-content' } });
    let typing = false, original = '';
    area.addEventListener('input', () => {
      if (!typing) { typing = true; original = T.findText(store.server, id)?.text ?? ''; }
      if (area.value.trim()) preview({ text: area.value });
    });
    const done = () => {
      if (!typing) return;
      typing = false;
      const v = area.value;
      if (v.trim() && v !== original) commit({ text: v });
      else { store.cancelPreview(); area.value = get()?.text || ''; }
    };
    area.addEventListener('blur', done);
    area.addEventListener('keydown', (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); area.blur(); } });
    syncers.push(() => { if (!typing && document.activeElement !== area) area.value = get()?.text || ''; });
    const lower = h('p.sec-note', { style: { margin: '6px 0 0' } });
    syncers.push(() => { lower.textContent = get()?.style === 'lower-third' ? 'Lower third: first line is the name, the line after it the role.' : ''; lower.hidden = !lower.textContent; });
    root.append(section('Text', 'text', h('div.ctl.stack', area, lower)));

    const SAMPLE = { title: ['Aa', '800 17px "CR Display 800", sans-serif'], subtitle: ['Aa', 'italic 17px "CR Serif Italic", serif'], caption: ['Aa', '600 11px "CR Display 600", sans-serif'], 'lower-third': ['Aa', '700 12px "CR Display 700", sans-serif'], kicker: ['AA', '700 8px "CR Display 700", sans-serif'] };
    const styles = h('div.styles', T.TEXT_STYLES.map((s) => {
      const i = h('i', SAMPLE[s][0]);
      i.style.font = SAMPLE[s][1];
      if (s === 'caption') i.innerHTML = '<span style="background:rgba(0,0,0,.7);padding:1px 5px;border-radius:3px">Aa</span>';
      if (s === 'kicker') i.innerHTML = '<span style="background:#F2C230;color:#141415;padding:2px 5px;border-radius:2px;letter-spacing:.14em">AA</span>';
      if (s === 'lower-third') i.innerHTML = '<span style="border-left:2px solid #F2C230;padding-left:4px">Aa</span>';
      return h('button.style-opt', { dataset: { s }, onclick: () => commit({ style: s, position: T.TEXT_STYLE_DEFS[s].defaultPosition }) }, i, h('span', T.TEXT_STYLE_DEFS[s].label.replace('Lower third', 'Lower ⅓')));
    }));
    syncers.push(() => { const cur = get()?.style; for (const b of styles.children) b.setAttribute('aria-pressed', String(b.dataset.s === cur)); });

    const pos = h('div.posgrid', POSITIONS.map((p) => h('button', { disabled: !p, dataset: { p: p || '' }, 'aria-label': p || '', 'data-tip': p ? p.replace('-', ' ') : null, onclick: () => p && commit({ position: p }) })));
    syncers.push(() => { const cur = get()?.position; for (const b of pos.children) b.setAttribute('aria-pressed', String(!!b.dataset.p && b.dataset.p === cur)); });

    root.append(section('Style', 'pencil', styles,
      h('div.ctl.wide', h('label', 'Position'), pos),
      slider({ label: 'Size', min: 0.4, max: 2.5, step: 0.05, get: () => get()?.size ?? 1, format: (v) => `${Math.round(v * 100)}%`, preview: (v) => preview({ size: v }), commit: (v) => commit({ size: v }), reset: 1 }),
      segmented({ label: 'Animate', options: [['fade', 'Fade'], ['pop', 'Pop'], ['slide-up', 'Slide'], ['typewriter', 'Type'], ['none', 'None']], get: () => get()?.anim, set: async (v) => {
          await commit({ anim: v });
          // play the first moment of the title so the animation can be judged
          const t = get();
          if (!t || store.playing) return;
          store.seek(t.start);
          store.setPlaying(true);
          setTimeout(() => { if (store.playing && store.playhead < t.start + 2.2) store.setPlaying(false); }, 1500);
        } })));

    const swatches = (key, list) => {
      const custom = h('input', { type: 'color', 'aria-label': `Custom ${key} colour` });
      custom.addEventListener('input', () => preview({ [key]: custom.value }));
      custom.addEventListener('change', () => commit({ [key]: custom.value }));
      const wrap = h('div.swatches', list.map((c) => h('button.swatch', { style: { background: c }, dataset: { c: c.toLowerCase() }, 'aria-label': c, onclick: () => commit({ [key]: c }) })), h('span.swatch-custom', { 'data-tip': 'Custom colour' }, custom));
      syncers.push(() => { const cur = String(get()?.[key] || '').toLowerCase(); for (const b of wrap.querySelectorAll('.swatch')) b.setAttribute('aria-pressed', String(b.dataset.c === cur)); if (/^#[0-9a-f]{6}$/.test(cur)) custom.value = cur; });
      return wrap;
    };
    root.append(section('Colour', 'look',
      h('div.ctl.wide', h('label', 'Text'), swatches('color', TEXT_COLORS)),
      h('div.ctl.wide', h('label', 'Accent'), swatches('accent', ACCENTS))));

    const focus = () => { area.focus(); area.select(); };
    return { focus };
  }

  // ── sound ──────────────────────────────────────────────────
  function audioView(id) {
    const get = () => T.findAudio(store.project, id);
    const preview = (args) => store.preview([['update_audio', { audioId: id, ...args }]]);
    const commit = (args) => store.run('update_audio', { audioId: id, ...args });
    const a0 = get();
    const builtin = String(a0.source).startsWith('builtin:');
    const track = builtin ? (store.music.find((m) => m.id === a0.source.slice(8)) || T.findMusic(a0.source.slice(8))) : null;
    const media = builtin ? null : T.findMedia(store.project, a0.source);
    const title = h('div.insp-title', h('b', track?.name || media?.name || a0.source), h('span.num'));
    syncers.push(() => { const a = get(); if (!a) return; const s = T.audioSpan(store.project, a); title.lastChild.textContent = `${builtin ? 'built-in bed' : 'from the bin'} · ${clock(s.start, 1)} → ${clock(s.end, 1)}`; });
    root.append(h('div.insp-head', h('div.insp-thumb.oxide', { html: icon('music', 20) }), title,
      h('button.btn.ghost.icon.sm.danger-ghost', { 'data-tip': 'Delete', 'data-key': '⌫', html: icon('trash', 15), onclick: () => actions.deleteSelection() })));

    const duck = h('button.toggle', { 'aria-label': 'Duck under clips with sound', onclick: () => commit({ duck: !get().duck }) });
    syncers.push(() => duck.setAttribute('aria-pressed', String(!!get()?.duck)));
    root.append(section('Level', 'volume',
      slider({ label: 'Volume', min: 0, max: 2, step: 0.01, get: () => get()?.volume ?? 0.6, format: (v) => `${Math.round(v * 100)}%`, preview: (v) => preview({ volume: v }), commit: (v) => commit({ volume: v }), reset: 0.6 }),
      h('div.ctl.wide', h('label', 'Duck'), h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, duck, h('span.dim', { style: { fontSize: '11.5px' } }, 'dip under clips that have sound')))));
    root.append(section('Fades', 'fade',
      slider({ label: 'Fade in', min: 0, max: 6, step: 0.1, get: () => get()?.fadeIn ?? 0, format: (v) => `${v.toFixed(1)} s`, preview: (v) => preview({ fadeIn: v }), commit: (v) => commit({ fadeIn: v }), reset: 0.5 }),
      slider({ label: 'Fade out', min: 0, max: 6, step: 0.1, get: () => get()?.fadeOut ?? 0, format: (v) => `${v.toFixed(1)} s`, preview: (v) => preview({ fadeOut: v }), commit: (v) => commit({ fadeOut: v }), reset: 1.5 })));
    root.append(h('p.sec-note', { style: { padding: '12px 12px 0', margin: 0 } }, builtin ? 'Built-in beds loop to the end of the cut. Drag the edges on the timeline to trim.' : 'Drag the item on the timeline to move it; drag its edges to trim.'));
  }

  // ── render ─────────────────────────────────────────────────
  let handle = null;
  function render() {
    const s = store.selection;
    const p = store.project;
    const key = `${s.clipIds.join(',')}|${s.textIds.join(',')}|${s.audioIds.join(',')}|${s.clipIds.length === 1 ? p.timeline.clips.findIndex((c) => c.id === s.clipIds[0]) === 0 : ''}`;
    if (key !== shownKey) {
      shownKey = key;
      syncers = [];
      handle = null;
      root.replaceChildren();
      pane.scrollTop = 0;
      const kinds = [s.clipIds.length && 'clip', s.textIds.length && 'text', s.audioIds.length && 'audio'].filter(Boolean);
      if (!kinds.length) {
        root.append(h('div.empty.insp-empty', { style: { height: '260px' }, html: `${icon('adjust', 30)}<b>Nothing selected</b><span>Click a clip, title or music strip on the timeline to adjust it here.</span>` }));
      } else if (kinds.length > 1) {
        root.append(h('div.empty.insp-empty', { style: { height: '220px' }, html: `${icon('layers', 30)}<b>${store.selectionCount} items selected</b><span>Mixed selection — delete or duplicate them together, or pick one kind to adjust.</span>` }),
          h('div.insp-actions', h('button.btn', { html: `${icon('duplicate', 15)}<span>Duplicate</span>`, onclick: () => actions.duplicateSelection() }), h('button.btn.danger', { html: `${icon('trash', 15)}<span>Delete</span>`, onclick: () => actions.deleteSelection() })));
      } else if (kinds[0] === 'clip') clipView([...s.clipIds]);
      else if (kinds[0] === 'text') {
        if (s.textIds.length === 1) handle = textView(s.textIds[0]);
        else root.append(h('div.empty.insp-empty', { style: { height: '220px' }, html: `${icon('text', 30)}<b>${s.textIds.length} titles selected</b><span>Select one to edit its words and style.</span>` }));
      } else if (s.audioIds.length === 1) audioView(s.audioIds[0]);
      else root.append(h('div.empty.insp-empty', { style: { height: '220px' }, html: `${icon('music', 30)}<b>${s.audioIds.length} sound items selected</b><span>Select one to set its level and fades.</span>` }));
    }
    for (const fn of syncers) fn();
  }

  store.on('selection', render);
  store.on('project', render);
  store.on('focus-text', (id) => {
    requestAnimationFrame(() => { if (store.selection.textIds[0] === id && handle?.focus) handle.focus(); });
  });
  render();
}
