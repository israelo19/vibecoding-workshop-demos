// The Editor (AI) panel: a conversation with streamed text, a live log of the agent's tool calls, the contact
// sheets it looks at, quick replies, per-turn revert, and a composer that attaches playhead + selection as context.
import { store, T } from './store.mjs';
import { actions } from './actions.mjs';
import { h, $, esc, clock, toast } from './util.mjs';
import { icon, reelMark, toolIcon } from './icons.mjs';
import { openModal } from './overlays.mjs';

const STARTERS = [
  ['clap', 'Make a 20-second highlight reel with a title'],
  ['razor', 'Cut it punchy and vertical for Reels'],
  ['music', 'Add calm music and gentle dissolves'],
];
const READ_ONLY = /^(list_|get_|view_|analyze_|note_|ask_|watch_)/;

/** Tiny, safe formatter for streamed prose: paragraphs, bullets, **bold**, `code`. */
function prose(text) {
  const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) out.push(`<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•*]\s+/, ''))}</li>`).join('')}</ul>`);
    else out.push(`<p>${lines.map(inline).join('<br>')}</p>`);
  }
  return out.join('');
}

export function mountAgent(root) {
  root.innerHTML = `
    <div class="ag">
      <div class="panel-head ag-head">
        <span class="ag-id">${reelMark(16)}</span>
        <span class="ag-name">Editor</span>
        <span class="ag-model num"></span>
        <span class="spacer"></span>
        <span class="ag-state" data-testid="agent-state"></span>
        <button class="btn ghost sm icon" data-act="reset" data-tip="Start a fresh conversation">${icon('new', 15)}</button>
      </div>
      <div class="ag-scroll">
        <div class="ag-intro"></div>
        <div class="ag-thread"></div>
      </div>
      <div class="ag-foot">
        <div class="ag-suggest"></div>
        <div class="composer">
          <div class="ag-ctx"></div>
          <div class="composer-row">
            <textarea rows="1" placeholder="Tell the editor what you want…" aria-label="Message the editor" data-testid="composer"></textarea>
            <button class="send" data-act="send" aria-label="Send" data-tip="Send" data-key="Enter">${icon('send', 17)}</button>
          </div>
        </div>
        <div class="ag-hint"><span>The editor sees your playhead and selection</span><span><kbd>/</kbd> to focus</span></div>
      </div>
    </div>`;

  const ag = $('.ag', root), scroll = $('.ag-scroll', root), intro = $('.ag-intro', root), thread = $('.ag-thread', root);
  const suggest = $('.ag-suggest', root), ctxEl = $('.ag-ctx', root), input = $('textarea', root), sendBtn = $('.send', root);
  const composer = $('.composer', root), stateEl = $('.ag-state', root), modelEl = $('.ag-model', root), idEl = $('.ag-id', root);

  const turns = new Map();   // turnId → turn view
  let status = null;
  let detached = { playhead: false, selection: false };
  let pollTimer = 0;
  let pendingLocal = null;   // a turn we just sent, waiting for its id

  // ── scrolling ─────────────────────────────────────────────
  // Follow the conversation as it grows — until the person scrolls up to read something; resume when they return.
  let stick = true;
  const nearBottom = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80;
  for (const type of ['wheel', 'touchmove', 'pointerup', 'keyup']) scroll.addEventListener(type, () => requestAnimationFrame(() => { stick = nearBottom(); }), { passive: true });
  const toBottom = (force) => {
    if (force) stick = true;
    if (stick) requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
  };
  new ResizeObserver(() => toBottom()).observe(thread);

  // ── status ────────────────────────────────────────────────
  function paintState(text) {
    const busy = store.agent.busy;
    ag.classList.toggle('busy', busy);
    idEl.classList.toggle('spinning', busy);
    stateEl.textContent = text ?? (busy ? 'Working…' : status && !status.available ? 'Offline' : '');
    sendBtn.classList.toggle('stop', busy);
    sendBtn.innerHTML = busy ? icon('stop', 15) : icon('send', 17);
    sendBtn.setAttribute('aria-label', busy ? 'Stop' : 'Send');
    sendBtn.dataset.tip = busy ? 'Stop the editor' : 'Send';
    sendBtn.dataset.key = busy ? 'Esc' : 'Enter';
    sendBtn.disabled = !busy && (!input.value.trim() || (status && !status.available));
  }

  async function refreshStatus() {
    clearTimeout(pollTimer);
    try { status = await store.api.agentStatus(); }
    catch (err) { status = { available: false, reason: `The server did not answer (${err.message}).`, busy: false }; }
    modelEl.textContent = status.available ? (status.model || '') : '';
    const how = { 'claude-login': 'signed in with Claude Code', 'api-key': 'using an API key', checking: 'checking sign-in…', unknown: 'sign-in not verified yet' }[status.auth] || '';
    modelEl.dataset.tip = status.available ? [status.model, status.plan, how].filter(Boolean).join(' · ') : '';
    composer.classList.toggle('off', !status.available);
    input.placeholder = status.available ? 'Tell the editor what you want…' : 'The editor is offline — manual editing still works';
    if (status.available && status.busy && !store.agent.busy) store.setAgent({ busy: true });
    paintIntro();
    paintState();
    // while offline keep asking; while the server is still checking the sign-in, ask a little sooner
    if (!status.available) pollTimer = setTimeout(refreshStatus, status.auth === 'checking' ? 2500 : 8000);
    else if (status.auth === 'checking') pollTimer = setTimeout(refreshStatus, 4000);
  }

  function paintIntro() {
    const hasTurns = turns.size > 0;
    intro.hidden = hasTurns && (!status || status.available);
    if (intro.hidden) return;
    intro.replaceChildren();
    if (status && !status.available) {
      const checking = status.auth === 'checking';
      intro.append(h('div.ag-off', { dataset: { testid: 'agent-offline' } },
        h('div.ag-off-head', h('i', { html: checking ? '<span class="spinner"></span>' : icon('power', 16) }), h('b', checking ? 'Waking the AI editor…' : 'The AI editor is offline')),
        h('div.ag-off-why', status.reason || (checking ? 'Checking that Claude Code is signed in on this machine.' : 'The server did not say why.')),
        h('ol', { html: `<li>Open a terminal on this machine.</li><li>Run <code>claude</code> and sign in with <code>/login</code>.</li><li>Come back and press <b>Check again</b>.</li>` }),
        h('div.foot', h('span', 'Everything else still works: the bin, the timeline, playback and export do not need the editor.'),
          h('button.btn.sm', { html: `${icon('revert', 14)}<span>Check again</span>`, onclick: async (e) => { e.currentTarget.disabled = true; await refreshStatus(); } }))));
      return;
    }
    if (hasTurns) return;
    const noMedia = store.project.media.length === 0;
    intro.append(...[
      h('div.ag-intro-mark', { html: reelMark(30) }),
      h('h2', 'An editor who watches the footage.'),
      h('p', 'Say what you want in plain words. I look through your clips, then cut — live, on the timeline. Take over by hand any time; every turn can be undone.'),
      noMedia ? h('div.ag-note', { html: `${icon('film', 15)}<span>The bin is empty.</span>` }, h('button.btn.sm', { html: `${icon('flask', 14)}<span>Load sample clips</span>`, onclick: () => actions.loadSamples() })) : null,
      h('span.label', 'Try'),
      h('div.ag-prompts', STARTERS.map(([ico, text]) => h('button.ag-prompt', { dataset: { testid: 'starter' }, onclick: () => send(text), html: `${icon(ico, 17)}<span>${esc(text)}</span>${icon('chev-right', 15, 'go')}` }))),
    ].filter(Boolean));
  }

  // ── turn views ────────────────────────────────────────────
  function makeTurn(turnId, userText, ctx) {
    const el = h('div.turn', { dataset: { turn: turnId || '' } });
    if (userText) {
      el.append(h('div.msg-user', userText));
      const chips = [];
      if (ctx && ctx.playhead != null && store.duration > 0) chips.push(h('span', { html: `${icon('clock', 10)}<span class="num">${clock(ctx.playhead, 1)}</span>` }));
      const n = ctx ? (ctx.selection?.clipIds?.length || 0) + (ctx.selection?.textIds?.length || 0) + (ctx.selection?.audioIds?.length || 0) : 0;
      if (n) chips.push(h('span', { html: `${icon('layers', 10)}<span>${n} selected</span>` }));
      if (chips.length) el.append(h('div.msg-ctx', chips));
    }
    const body = h('div.turn-body');
    el.append(body);
    thread.append(el);
    const turn = { id: turnId, el, body, thinking: null, quietTimer: 0, seg: null, segKind: null, text: '', calls: new Map(), edits: 0, looked: 0, started: performance.now(), ended: false, userText, ctx };
    el.classList.add('live');
    if (turnId) turns.set(turnId, turn);
    intro.hidden = true;
    suggest.replaceChildren();
    showThinking(turn);
    toBottom(true);
    return turn;
  }

  // The model can go quiet for several seconds between steps. Whenever nothing is streaming and no tool is running,
  // the live turn ends in a pulsing line that says what the editor is doing, so the room never sees a stall.
  function thinkingLine(turn) {
    const hasCut = store.project.timeline.clips.length > 0;
    if (turn.edits > 0) return 'Looking at the cut…';
    if (turn.looked > 0) return 'Thinking about the footage…';
    if (!store.project.media.length) return 'Checking the bin…';
    return hasCut ? 'Looking at the cut…' : 'Reading the brief…';
  }
  function showThinking(turn) {
    if (turn.ended) return;
    if (!turn.thinking) turn.thinking = h('div.thinking', { dataset: { testid: 'thinking' } }, h('i'), h('i'), h('i'), h('span'));
    turn.thinking.lastChild.textContent = thinkingLine(turn);
    if (turn.segKind === 'say' && turn.seg) turn.seg.classList.remove('streaming');
    turn.body.append(turn.thinking);
    if (store.agent.busy) paintState('Thinking…');
    toBottom();
  }
  function hideThinking(turn) {
    clearTimeout(turn.quietTimer);
    if (turn.thinking && turn.thinking.isConnected) turn.thinking.remove();
  }
  /** Call after any sign of life: if the turn then stays quiet, bring the thinking line back. */
  function watchQuiet(turn, ms = 900) {
    clearTimeout(turn.quietTimer);
    if (turn.ended) return;
    turn.quietTimer = setTimeout(() => {
      if (turn.ended || [...turn.calls.values()].some((c) => c.state === 'running')) return;
      showThinking(turn);
    }, ms);
  }
  function turnFor(turnId) {
    let t = turns.get(turnId);
    if (t) return t;
    if (pendingLocal && !pendingLocal.id) {
      t = pendingLocal; pendingLocal = null;
      t.id = turnId; t.el.dataset.turn = turnId; turns.set(turnId, t);
      return t;
    }
    return makeTurn(turnId, null, null);
  }
  function segment(turn, kind) {
    hideThinking(turn);
    if (turn.segKind === kind && turn.seg && turn.seg === turn.body.lastElementChild) {
      if (kind === 'say') turn.seg.classList.add('streaming');
      return turn.seg;
    }
    if (turn.segKind === 'say' && turn.seg) turn.seg.classList.remove('streaming');
    const seg = kind === 'say' ? h('div.say.streaming') : h('div.log');
    turn.body.append(seg);
    turn.seg = seg; turn.segKind = kind;
    if (kind === 'say') turn.text = '';
    return seg;
  }

  function endTurn(turn, kind, e = {}) {
    if (turn.ended) return;
    turn.ended = true;
    hideThinking(turn); turn.thinking = null;
    turn.el.classList.remove('live');
    turn.body.querySelectorAll('.streaming').forEach((s) => s.classList.remove('streaming'));
    for (const c of turn.calls.values()) if (c.state === 'running') setRow(c, kind === 'stopped' ? 'fail' : 'ok', kind === 'stopped' ? 'stopped' : '');
    const secs = Math.max(1, Math.round((performance.now() - turn.started) / 1000));
    const meta = `${turn.edits ? `${turn.edits} edit${turn.edits === 1 ? '' : 's'} · ` : ''}${secs} s`;
    if (kind === 'error') {
      turn.body.append(h('div.turn-err', { dataset: { testid: 'turn-error' }, html: `${icon('alert', 16)}<span>${esc(e.message || 'The editor ran into a problem.')}</span>` }));
    }
    if (kind === 'done' && !turn.body.querySelector('.say') && e.summary) {
      const s = h('div.say'); s.innerHTML = prose(e.summary); turn.body.append(s);
    }
    if (kind === 'ask') {
      const ask = h('div.ask', { dataset: { testid: 'ask' } },
        h('div.ask-q', { html: `${icon('help', 16)}<span>${esc(e.question || 'What would you like?')}</span>` }),
        h('div.ask-opts', (e.options || []).map((opt) => h('button.chip', { onclick: (ev) => { ask.classList.add('answered'); ev.currentTarget.classList.add('picked'); send(opt); } }, opt))));
      turn.body.append(ask);
    }
    const foot = h('div.turn-foot', { class: `is-${kind}` });
    const labels = { done: `${icon('check', 14)}`, stopped: icon('stop', 12), error: '', ask: '' };
    foot.innerHTML = `<span class="${kind === 'done' ? 'ok' : ''}">${labels[kind] || ''}</span><span>${kind === 'done' ? 'Done' : kind === 'stopped' ? 'Stopped' : kind === 'ask' ? 'Waiting for you' : 'Failed'}</span><span class="num">${meta}</span><span class="spacer"></span>`;
    if (kind === 'error' && turn.userText) foot.append(h('button.btn.ghost.sm', { html: `${icon('revert', 13)}<span>Try again</span>`, onclick: () => send(turn.userText) }));
    if (turn.edits > 0 && turn.id) {
      const btn = h('button.btn.ghost.sm', { dataset: { testid: 'revert' }, 'data-tip': 'Undo everything this turn changed', html: `${icon('undo', 13)}<span>Revert</span>` });
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const ok = await store.history('revert', turn.id);
        if (ok) { turn.el.classList.add('reverted'); btn.innerHTML = `${icon('check', 13)}<span>Reverted</span>`; }
        else btn.disabled = false;
      });
      foot.append(btn);
    }
    turn.body.append(foot);
    if (kind === 'done' && Array.isArray(e.suggestions) && e.suggestions.length) {
      suggest.replaceChildren(...e.suggestions.slice(0, 3).map((s) => h('button.chip', { dataset: { testid: 'suggestion' }, onclick: () => send(s) }, s)));
    }
    if (store.agent.turnId === turn.id || !store.agent.turnId) store.setAgent({ busy: false, turnId: null });
    paintState();
    toBottom();
  }

  function setRow(call, state, sub) {
    call.state = state;
    if (call.watching && state !== 'running') { store.emit('agent-watch', { mediaId: call.watching, on: false }); call.watching = null; }
    call.el.classList.remove('running', 'ok', 'fail');
    call.el.classList.add(state);
    call.el.querySelector('.row-status').innerHTML = state === 'running' ? '<span class="spinner"></span>' : state === 'ok' ? icon('check', 14) : icon('alert', 14);
    call.el.querySelector('.row-watch')?.remove();
    if (sub) {
      let s = call.el.querySelector('.row-sub');
      if (!s) { s = h('div.row-sub'); call.el.append(s); }
      s.textContent = sub; s.title = sub;
    }
  }

  let lastEventAt = 0;
  // If a turn's ending never reaches us (reload mid-turn, dropped connection), ask the server rather than stay "busy".
  setInterval(async () => {
    if (!store.agent.busy || performance.now() - lastEventAt < 20000) return;
    lastEventAt = performance.now();
    try {
      const st = await store.api.agentStatus();
      if (st && st.busy === false && store.agent.busy) {
        for (const t of turns.values()) if (!t.ended) endTurn(t, 'stopped');
        if (pendingLocal) { endTurn(pendingLocal, 'stopped'); pendingLocal = null; }
        store.setAgent({ busy: false, turnId: null });
        paintState();
      }
    } catch { /* offline: the connection handler will re-check */ }
  }, 5000);

  function onEvent(e) {
    if (!e || !e.turnId) return;
    lastEventAt = performance.now();
    const turn = turnFor(e.turnId);
    switch (e.type) {
      case 'start':
        store.setAgent({ busy: true, turnId: e.turnId });
        if (!turn.ended && !turn.seg) showThinking(turn);
        paintState('Thinking…');
        break;
      case 'text': {
        if (turn.ended) break;
        const seg = segment(turn, 'say');
        turn.text += e.delta || '';
        seg.innerHTML = prose(turn.text);
        paintState('Writing…');
        watchQuiet(turn, 1400);
        break;
      }
      case 'tool': {
        if (turn.ended) break;
        const seg = segment(turn, 'log');
        const ico = toolIcon(e.name, e.label);
        const el = h('div.row.running', { dataset: { call: e.callId, tool: e.name, testid: 'tool-row' } },
          h('span.row-ico', { html: icon(ico, 14) }), h('span.row-label', { title: e.label || e.name }, e.label || e.name), h('span.row-status', { html: '<span class="spinner"></span>' }));
        if (ico === 'eye') el.append(h('div.row-watch'));
        seg.append(el);
        const watching = ico === 'eye' && e.args && typeof e.args.mediaId === 'string' ? e.args.mediaId : null;
        if (watching) store.emit('agent-watch', { mediaId: watching, on: true });
        if (ico === 'eye') turn.looked++;
        turn.calls.set(e.callId, { el, name: e.name, state: 'running', readOnly: READ_ONLY.test(e.name), watching });
        paintState(ico === 'eye' ? 'Watching footage…' : READ_ONLY.test(e.name) ? 'Checking…' : 'Cutting…');
        break;
      }
      case 'tool-result': {
        const call = turn.calls.get(e.callId);
        if (!call) break;
        const sum = String(e.summary || '');
        const showSub = !e.ok || (call.readOnly && sum && !/^(ok|done\.?)$/i.test(sum));
        setRow(call, e.ok ? 'ok' : 'fail', showSub ? sum : '');
        if (Array.isArray(e.images) && e.images.length) {
          const box = h('div.row-sheets', e.images.map((src) => {
            const b = h('button.sheet', { dataset: { testid: 'sheet' }, 'aria-label': 'Open contact sheet' }, h('img', { src, alt: 'Frames the editor looked at', loading: 'lazy' }));
            b.addEventListener('click', () => openModal({ title: call.el.querySelector('.row-label').textContent, wide: true, body: h('div.lightbox', h('img', { src, alt: '' })) }));
            b.querySelector('img').addEventListener('load', () => toBottom());
            return b;
          }));
          call.el.append(box);
        }
        if (!turn.ended) watchQuiet(turn, 700);
        break;
      }
      case 'ask': endTurn(turn, 'ask', e); break;
      case 'done': endTurn(turn, 'done', e); break;
      case 'error': endTurn(turn, 'error', e); break;
      case 'stopped': endTurn(turn, 'stopped', e); break;
      default: break;
    }
    toBottom();
  }

  // ── composer ──────────────────────────────────────────────
  function context() {
    const s = store.selection;
    const has = s.clipIds.length + s.textIds.length + s.audioIds.length > 0;
    const ctx = { selection: { clipIds: [], textIds: [], audioIds: [] } };
    if (!detached.playhead) ctx.playhead = +store.playhead.toFixed(3);
    if (has && !detached.selection) ctx.selection = { clipIds: [...s.clipIds], textIds: [...s.textIds], audioIds: [...s.audioIds] };
    return ctx;
  }
  function paintContext() {
    const s = store.selection;
    const chips = [];
    if (store.duration > 0) {
      chips.push(h('span.ctx', { class: detached.playhead ? 'off' : '', 'data-tip': detached.playhead ? 'Playhead not attached' : 'The editor knows where your playhead is', dataset: { testid: 'ctx-playhead' } },
        h('span', { html: icon('marker', 11) }), h('span.num', clock(store.playhead, 1)),
        h('button', { 'aria-label': 'Toggle playhead context', html: icon(detached.playhead ? 'plus' : 'close', 10), onclick: () => { detached.playhead = !detached.playhead; paintContext(); } })));
    }
    const parts = [s.clipIds.length && `${s.clipIds.length} clip${s.clipIds.length === 1 ? '' : 's'}`, s.textIds.length && `${s.textIds.length} title${s.textIds.length === 1 ? '' : 's'}`, s.audioIds.length && `${s.audioIds.length} sound`].filter(Boolean);
    if (parts.length) {
      chips.push(h('span.ctx.sel', { class: detached.selection ? 'off' : '', 'data-tip': 'The editor will work on your selection', dataset: { testid: 'ctx-selection' } },
        h('span', { html: icon('layers', 11) }), h('span', parts.join(', ')),
        h('button', { 'aria-label': 'Toggle selection context', html: icon(detached.selection ? 'plus' : 'close', 10), onclick: () => { detached.selection = !detached.selection; paintContext(); } })));
    }
    ctxEl.replaceChildren(...chips);
  }
  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(132, input.scrollHeight) + 'px';
  }

  async function send(text) {
    text = String(text ?? input.value).trim();
    if (!text) return;
    if (store.agent.busy) return toast('The editor is still working — stop it first, or wait a moment.', { ms: 2200 });
    if (status && !status.available) return toast('The AI editor is offline.', { kind: 'error' });
    const ctx = context();
    input.value = ''; autosize();
    detached = { playhead: false, selection: false };
    const turn = makeTurn(null, text, ctx);
    pendingLocal = turn;
    store.setAgent({ busy: true, turnId: null });
    lastEventAt = performance.now();
    paintState('Thinking…');
    paintContext();
    try {
      const res = await store.api.agentSend(text, ctx);
      const id = res && res.turnId;
      if (id && !turn.id) {
        if (turns.has(id)) {
          // events beat the POST response and made their own view: fold the user's message into it
          const other = turns.get(id);
          other.el.prepend(...[...turn.el.children].filter((c) => c.classList.contains('msg-user') || c.classList.contains('msg-ctx')));
          other.userText = text;
          turn.el.remove();
        } else { turn.id = id; turn.el.dataset.turn = id; turns.set(id, turn); }
        if (pendingLocal === turn) pendingLocal = null;
        if (store.agent.busy && !store.agent.turnId) store.setAgent({ turnId: id });
      }
    } catch (err) {
      if (pendingLocal === turn) pendingLocal = null;
      endTurn(turn, 'error', { message: err.message });
      store.setAgent({ busy: false, turnId: null });
      paintState();
      refreshStatus();
    }
  }

  async function stop() {
    paintState('Stopping…');
    // Only the turns that were running when Stop was pressed may be force-closed below — never a later one.
    const stopping = [...turns.values()].filter((t) => !t.ended);
    if (pendingLocal && !stopping.includes(pendingLocal)) stopping.push(pendingLocal);
    try { await store.api.agentStop(); } catch (err) { toast(err.message, { kind: 'error' }); }
    // if the server never confirms, do not leave the panel stuck
    setTimeout(() => {
      const stuck = stopping.filter((t) => !t.ended);
      if (!stuck.length) return;
      for (const t of stuck) { if (pendingLocal === t) pendingLocal = null; endTurn(t, 'stopped'); }
      if (![...turns.values()].some((t) => !t.ended) && !pendingLocal) { store.setAgent({ busy: false, turnId: null }); paintState(); }
    }, 6000);
  }

  input.addEventListener('input', () => { autosize(); paintState(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!store.agent.busy) send(); }
    else if (e.key === 'Escape') { if (store.agent.busy) stop(); else input.blur(); }
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'send') { if (store.agent.busy) stop(); else send(); }
    if (b.dataset.act === 'reset') resetThread(true);
  });

  async function resetThread(tellServer) {
    if (tellServer) { try { await store.api.agentReset(); } catch { /* fine */ } }
    turns.clear(); pendingLocal = null;
    thread.replaceChildren(); suggest.replaceChildren();
    store.setAgent({ busy: false, turnId: null });
    paintIntro(); paintState();
  }

  // ── wiring ────────────────────────────────────────────────
  store.api.on('agent', onEvent);
  store.on('project', (e) => {
    if (e.cause === 'agent' && e.turnId) { const t = turns.get(e.turnId); if (t) t.edits++; }
    if (e.cause !== 'drag') { paintContext(); if (!intro.hidden) paintIntro(); }
    // follow the editor: park the playhead on whatever it just touched so the monitor shows it
    if (e.cause === 'agent' && !store.playing && e.prev) {
      const before = new Map(e.prev.timeline.clips.map((c) => [c.id, JSON.stringify(c)]));
      const ranges = T.clipRanges(e.next);
      const hit = e.next.timeline.clips.findIndex((c) => before.get(c.id) !== JSON.stringify(c));
      if (hit >= 0) {
        const r = ranges[hit];
        store.seek(Math.min(r.end - 0.05, r.start + (r.transition.duration || 0) + Math.min(0.4, r.duration / 2)));
      } else {
        const beforeT = new Map(e.prev.timeline.texts.map((t) => [t.id, JSON.stringify(t)]));
        const txt = e.next.timeline.texts.find((t) => beforeT.get(t.id) !== JSON.stringify(t));
        if (txt) store.seek(Math.min(txt.end - 0.05, txt.start + Math.min(1.2, (txt.end - txt.start) / 2)));
      }
    }
  });
  store.on('selection', () => { detached.selection = false; paintContext(); });
  store.on('playhead', () => { const c = ctxEl.querySelector('[data-testid="ctx-playhead"] .num'); if (c) c.textContent = clock(store.playhead, 1); });
  store.on('project-reset', () => resetThread(false));
  store.on('focus-composer', () => { input.focus(); });
  store.on('agent-stop', () => { if (store.agent.busy) stop(); });
  store.on('connection', (c) => { if (c.online) refreshStatus(); });

  paintIntro();
  paintContext();
  paintState();
  refreshStatus();
}
