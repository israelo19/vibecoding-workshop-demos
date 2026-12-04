// The Studio: live game viewport on the left (the shared #stage), code editor + console + docs on the right.
import { h, esc } from '../ui/dom.js';
import { store, newGameId } from '../ui/store.js';
import { CodeEditor } from './editor.js';
import { highlightLua } from './highlight.js';
import { API_DOCS } from './api-docs.js';

const LIST_TITLES = {
  shapes: 'Shapes', materials: 'Materials', colors: 'Colours', skies: 'Skies', decor: 'Decor kinds', sounds: 'Sounds',
  fx: 'Effects', music: 'Music', eases: 'Tween eases', statIcons: 'Stat icons', emotes: 'Emotes', keys: 'Keys',
};

function guessEmblem(code) {
  if (/timer|countdown|race/i.test(code)) return 'clock';
  if (/coin\s*\{/.test(code)) return 'coin';
  if (/lava|kill\s*=/.test(code)) return 'bolt';
  if (/gem\s*\{/.test(code)) return 'star';
  if (/goal\s*\{/.test(code)) return 'flag';
  return 'block';
}

export class Studio {
  constructor(ui) {
    this.ui = ui;
    this.root = document.getElementById('studio');
    this.currentId = null; // id of the "my game" being edited (null = not saved yet)
    this.baseTitle = '';
    this.color = null;
    this.live = true;
    this.dirty = false;
    this.entries = [];
    this.consoleCount = 0;
    this.liveTimer = 0;
    this.draftTimer = 0;
    this.examples = [];
    this.isOpen = false;
    this._build();
    this._bindEngine();
  }

  /* ------------------------------------------------------------------ DOM */

  _btn(icon, label, cls, fn, title) {
    const b = h('button', { class: 'btn ' + cls, type: 'button', title: title || label },
      icon ? h('span', { class: 'btn-ico', html: this.ui.icon(icon, 17) }) : null, label ? h('span', { class: 'btn-label', text: label }) : null);
    b.addEventListener('click', (e) => { this.ui.sound('ui-click'); fn(e); });
    return b;
  }

  _build() {
    const ui = this.ui;
    const bar = document.getElementById('studio-toolbar');
    bar.innerHTML = '';
    this.titleEl = h('div', { class: 'st-title', title: 'Set the name with game.title("…")' }, h('span', { class: 'st-title-ico', html: ui.icon('code', 16) }), (this.titleText = h('span', { text: 'Untitled game' })), (this.dirtyDot = h('i', { class: 'st-dirty', title: 'Not saved yet', hidden: true })));
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    this.runBtn = this._btn('play', 'Run', 'run', () => { this.run(); this.ui.engine.canvas.focus(); }, `Run the script (${isMac ? '⌘' : 'Ctrl'}+Enter)`);
    this.runBtn.append(h('kbd', { text: isMac ? '⌘↵' : 'Ctrl ↵' }));
    this.stopBtn = this._btn('stop', 'Stop', 'stop', () => this.stop(), 'Stop the script and freeze the world');
    this.resetBtn = this._btn('reset', 'Reset', '', () => { this.reset(); this.ui.engine.canvas.focus(); }, 'Run again from the start (player and camera too)');
    this.liveBtn = h('button', { class: 'btn toggle on', type: 'button', title: 'Live: re-run as you type (keeps your place in the world)', 'aria-pressed': 'true' }, h('span', { class: 'btn-ico', html: ui.icon('bolt', 17) }), h('span', { class: 'btn-label', text: 'Live' }));
    this.liveBtn.addEventListener('click', () => { ui.sound('ui-click'); this.setLive(!this.live); });
    this.flyBtn = h('button', { class: 'btn toggle', type: 'button', title: 'Fly camera: look around your build freely', 'aria-pressed': 'false' }, h('span', { class: 'btn-ico', html: ui.icon('camera', 17) }), h('span', { class: 'btn-label', text: 'Fly' }));
    this.flyBtn.addEventListener('click', () => { ui.sound('ui-click'); this.setFly(!ui.engine.cam.fly); });
    this.exBtn = this._btn('book', 'Examples', 'menu', (e) => this._toggleExamples(e), 'Load an example game');
    this.exMenu = h('div', { class: 'st-menu', hidden: true });
    bar.append(
      h('div', { class: 'st-row st-row-top' },
        this._btn('home', 'Shelf', 'ghost', () => ui.app.goHub(), 'Back to the shelf'),
        this.titleEl,
        h('div', { class: 'st-spacer' }),
        this._btn('save', 'Save', '', () => this.save(), 'Save to your shelf'),
        this._btn('plus', 'New', '', () => this.newGame(), 'Start a new game from the blank template'),
        h('div', { class: 'st-menu-wrap' }, this.exBtn, this.exMenu),
      ),
      h('div', { class: 'st-row st-row-run' },
        this.runBtn, this.stopBtn, this.resetBtn,
        h('div', { class: 'st-sep' }),
        this.liveBtn, this.flyBtn,
      ),
    );

    // editor
    const edBox = document.getElementById('studio-editor');
    edBox.innerHTML = '';
    this.editor = new CodeEditor(edBox, {
      onChange: (v) => this._changed(v),
      onRun: () => this.run(),
      onSave: () => this.save(),
    });
    this.status = h('div', { class: 'st-status' }, (this.statusIco = h('span', { class: 'st-status-ico' })), (this.statusText = h('span', { class: 'st-status-text', text: 'Ready' })), (this.statusMeta = h('span', { class: 'st-status-meta' })));
    this.status.addEventListener('click', () => { if (this.statusLine) this.editor.goToLine(this.statusLine); });
    edBox.append(this.status);

    // bottom tabs
    const bottom = document.getElementById('studio-bottom');
    bottom.innerHTML = '';
    this.tabConsole = h('button', { class: 'st-tab on', type: 'button' }, h('span', { html: ui.icon('bug', 15) }), 'Console', (this.badge = h('i', { class: 'st-badge', hidden: true })));
    this.tabDocs = h('button', { class: 'st-tab', type: 'button' }, h('span', { html: ui.icon('book', 15) }), 'Docs');
    this.tabConsole.addEventListener('click', () => this.showTab('console'));
    this.tabDocs.addEventListener('click', () => this.showTab('docs'));
    const clear = h('button', { class: 'st-tab-tool', type: 'button', title: 'Clear the console', html: ui.icon('trash', 14) });
    clear.addEventListener('click', () => this.clearConsole());
    this.consoleEl = h('div', { class: 'st-console', role: 'log' });
    this.docsEl = h('div', { class: 'st-docs', hidden: true });
    bottom.append(
      h('div', { class: 'st-tabs' }, this.tabConsole, this.tabDocs, h('div', { class: 'st-spacer' }), clear),
      h('div', { class: 'st-panels' }, this.consoleEl, this.docsEl),
    );
    this._buildDocs();

    // splitter
    this.split = h('div', { class: 'st-split', title: 'Drag to resize' });
    this.root.append(this.split);
    this.split.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.split.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const w = Math.max(380, Math.min(window.innerWidth - 360, window.innerWidth - ev.clientX));
        document.body.style.setProperty('--studio-w', w + 'px');
      };
      const up = () => { this.split.removeEventListener('pointermove', move); this.split.removeEventListener('pointerup', up); };
      this.split.addEventListener('pointermove', move);
      this.split.addEventListener('pointerup', up);
    });

    // fly-camera help overlay lives on the stage
    this.flyHelp = h('div', { class: 'fly-help', hidden: true, html: `${ui.icon('camera', 16)} <b>Fly camera</b> · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Q</kbd><kbd>E</kbd> down / up · <kbd>Shift</kbd> fast · drag to look` });
    document.getElementById('stage').append(this.flyHelp);

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && document.activeElement !== this.editor.ta) { e.preventDefault(); this.run(); }
      if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S') && document.activeElement !== this.editor.ta) { e.preventDefault(); this.save(); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.exMenu.hidden && !this.exMenu.contains(e.target) && !this.exBtn.contains(e.target)) this.exMenu.hidden = true;
    });
  }

  _bindEngine() {
    const engine = this.ui.engine;
    engine.on('print', (p) => this.log(p.kind === 'warn' ? 'warn' : 'log', p.text));
    engine.on('error', (err) => this._onError(err));
    engine.on('title', (t) => { if (this.isOpen) this._setTitle(t); });
  }

  /* ------------------------------------------------------------------ docs */

  _buildDocs() {
    const ui = this.ui;
    const el = this.docsEl;
    el.innerHTML = '';
    const search = h('input', { class: 'st-search', type: 'search', placeholder: 'Search the API…  (try "tween", "coin", "kill")', 'aria-label': 'Search the docs' });
    const body = h('div', { class: 'st-docs-body' });
    el.append(h('div', { class: 'st-docs-head' }, h('span', { class: 'st-search-ico', html: ui.icon('book', 15) }), search), body);
    const blocks = [];

    // good to know
    const facts = h('details', { class: 'doc-sec', open: true },
      h('summary', null, h('span', { class: 'doc-sec-ico', html: ui.icon('lightbulb', 16) }), 'Good to know', h('em', { text: 'the numbers that matter' })),
      h('ul', { class: 'doc-facts' }, API_DOCS.facts.map((f) => h('li', { text: f }))));
    body.append(facts);
    blocks.push({ el: facts, text: API_DOCS.facts.join(' ').toLowerCase(), items: [] });

    for (const sec of API_DOCS.sections) {
      const items = [];
      const secEl = h('details', { class: 'doc-sec', open: sec.id === 'start' },
        h('summary', null, h('span', { class: 'doc-sec-ico', html: ui.icon(sec.icon || 'book', 16) }), sec.title, h('em', { text: sec.blurb || '' })));
      for (const it of sec.items) {
        const snippet = h('pre', { class: 'doc-snippet', title: 'Click to insert into your script', html: highlightLua(it.snippet) });
        const ins = h('button', { class: 'doc-insert', type: 'button', title: 'Insert into your script', html: `${ui.icon('plus', 13)}<span>insert</span>` });
        const insert = () => { ui.sound('place'); this.editor.insertAtCursor(it.snippet); this._flash(wrap); };
        snippet.addEventListener('click', insert);
        ins.addEventListener('click', (e) => { e.stopPropagation(); insert(); });
        const wrap = h('div', { class: 'doc-item' },
          h('div', { class: 'doc-sig', html: highlightLua(it.sig) }),
          h('div', { class: 'doc-desc', text: it.desc }),
          h('div', { class: 'doc-snippet-wrap' }, snippet, ins));
        secEl.append(wrap);
        items.push({ el: wrap, text: `${it.name} ${it.sig} ${it.desc} ${it.snippet}`.toLowerCase() });
      }
      body.append(secEl);
      blocks.push({ el: secEl, text: (sec.title + ' ' + sec.blurb).toLowerCase(), items });
    }

    // reference lists
    const lists = h('details', { class: 'doc-sec', open: false },
      h('summary', null, h('span', { class: 'doc-sec-ico', html: ui.icon('paint', 16) }), 'Names you can use', h('em', { text: 'shapes, materials, colours, sounds… click to insert' })));
    const listItems = [];
    for (const key of Object.keys(API_DOCS.lists)) {
      const row = h('div', { class: 'doc-list' }, h('div', { class: 'doc-list-title', text: LIST_TITLES[key] || key }));
      const chips = h('div', { class: 'doc-chips' });
      for (const name of API_DOCS.lists[key]) {
        const chip = h('button', { class: 'doc-chip', type: 'button', text: name });
        if (key === 'colors') {
          const hex = '#' + (ui.mods.parts.resolveColor(name) >>> 0).toString(16).padStart(6, '0');
          chip.prepend(h('i', { style: { background: hex } }));
        }
        if (key !== 'keys') chip.addEventListener('click', () => { ui.sound('place'); this.editor.insertText(`"${name}"`); });
        chips.append(chip);
      }
      row.append(chips);
      lists.append(row);
      listItems.push({ el: row, text: (key + ' ' + (LIST_TITLES[key] || '') + ' ' + API_DOCS.lists[key].join(' ')).toLowerCase() });
    }
    body.append(lists);
    blocks.push({ el: lists, text: 'names lists reference', items: listItems });

    const empty = h('div', { class: 'doc-empty', hidden: true, text: 'Nothing matches that — try a shorter word.' });
    body.append(empty);
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      let any = false;
      for (const b of blocks) {
        if (!q) { b.el.hidden = false; for (const it of b.items) it.el.hidden = false; continue; }
        let hit = false;
        if (b.items.length) {
          for (const it of b.items) { const m = it.text.includes(q); it.el.hidden = !m; if (m) hit = true; }
        } else hit = b.text.includes(q);
        b.el.hidden = !hit;
        if (hit) { b.el.open = true; any = true; }
      }
      empty.hidden = !q || any;
    });
  }

  _flash(el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }

  showTab(name) {
    const docs = name === 'docs';
    this.tabDocs.classList.toggle('on', docs);
    this.tabConsole.classList.toggle('on', !docs);
    this.docsEl.hidden = !docs;
    this.consoleEl.hidden = docs;
    document.getElementById('studio-bottom').classList.toggle('docs', docs);
    if (!docs) { this.badge.hidden = true; this.unseen = 0; this.consoleEl.scrollTop = this.consoleEl.scrollHeight; }
  }

  /* ------------------------------------------------------------------ console */

  log(kind, text, line) {
    if (!this.isOpen && kind === 'log') return;
    const last = this.entries[this.entries.length - 1];
    if (last && last.kind === kind && last.text === text && last.line === line) {
      last.count++;
      last.countEl.textContent = '×' + last.count;
      last.countEl.hidden = false;
      return last;
    }
    if (this.entries.length >= 400) {
      const old = this.entries.shift();
      old.el.remove();
    }
    const countEl = h('i', { class: 'log-count', hidden: true });
    const el = h('div', { class: 'log log-' + kind },
      h('span', { class: 'log-ico', html: kind === 'error' ? this.ui.icon('x', 13) : kind === 'warn' ? this.ui.icon('lightbulb', 13) : kind === 'info' ? this.ui.icon('play', 12) : '' }),
      line ? h('button', { class: 'log-line', type: 'button', text: `line ${line}`, title: 'Jump to this line', onclick: () => this.editor.goToLine(line) }) : null,
      h('span', { class: 'log-text', text }), countEl);
    const entry = { kind, text, line, count: 1, el, countEl };
    this.entries.push(entry);
    const stick = this.consoleEl.scrollTop + this.consoleEl.clientHeight >= this.consoleEl.scrollHeight - 30;
    this.consoleEl.append(el);
    if (stick) this.consoleEl.scrollTop = this.consoleEl.scrollHeight;
    if (this.consoleEl.hidden && kind !== 'info') { this.unseen = (this.unseen || 0) + 1; this.badge.textContent = this.unseen > 99 ? '99+' : this.unseen; this.badge.hidden = false; this.badge.classList.toggle('err', kind === 'error' || this.badge.classList.contains('err')); }
    return entry;
  }

  clearConsole() {
    this.entries = [];
    this.consoleEl.innerHTML = '';
    this.badge.hidden = true; this.badge.classList.remove('err'); this.unseen = 0;
  }

  _onError(err) {
    if (!this.isOpen) return;
    if (err.count > 1) {
      // the same error again (e.g. every frame): just bump the counter
      const e = this.lastErrorEntry;
      if (e) { e.count = err.count; e.countEl.textContent = '×' + err.count; e.countEl.hidden = false; }
      return;
    }
    this.lastErrorEntry = this.log('error', err.message + (err.detail && err.kind !== 'syntax' && !err.message.includes(err.detail) && err.kind !== 'timeout' ? `  (${err.detail})` : ''), err.line);
    this.editor.setErrorLine(err.line);
    this._setStatus('error', (err.line ? `Line ${err.line}: ` : '') + err.message, '', err.line);
    if (!this.quietErrors) { this.ui.sound('error'); this.showTab('console'); }
  }

  _setStatus(kind, text, meta = '', line = null) {
    this.status.dataset.kind = kind;
    this.statusIco.innerHTML = this.ui.icon(kind === 'error' ? 'bug' : kind === 'stopped' ? 'stop' : kind === 'typing' ? 'keyboard' : 'check', 15);
    this.statusText.textContent = text;
    this.statusMeta.textContent = meta;
    this.statusLine = line;
    this.status.classList.toggle('clickable', !!line);
  }

  _setTitle(t) {
    this.titleText.textContent = t || this.baseTitle || 'Untitled game';
  }

  /* ------------------------------------------------------------------ code */

  getCode() { return this.editor.getValue(); }

  // The AI hook: replace the script (and optionally run it).
  //   setCode(partialLua, { run: false })  — may be called many times a second while a script streams in: the text is
  //     typed into the editor (view follows the last line), nothing runs, focus is untouched, one undo step in total.
  //   setCode(finalLua, { run: true })     — sets the text and runs it (same as pressing Run).
  setCode(lua, { run = false } = {}) {
    const text = String(lua ?? '');
    clearTimeout(this.liveTimer); // never live-run half a script
    if (!run) {
      if (text !== this.editor.getValue()) {
        this.editor.streamValue(text);
        this.dirty = true; this.dirtyDot.hidden = false;
        this._saveDraftSoon();
        let lines = 1;
        for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lines++;
        this._setStatus('typing', 'Writing the script…', `${lines} line${lines === 1 ? '' : 's'}`);
      }
      return null;
    }
    if (text !== this.editor.getValue()) {
      // the end of a stream keeps its place; a brand-new script starts at the top
      if (this.editor.streaming) this.editor.streamValue(text);
      else this.editor.setValue(text);
      this.dirty = true; this.dirtyDot.hidden = false;
      this._saveDraftSoon();
    }
    this.editor.endStream();
    return this.run();
  }

  _changed() {
    this.dirty = true;
    this.dirtyDot.hidden = false;
    this._saveDraftSoon();
    clearTimeout(this.liveTimer);
    if (this.live) this.liveTimer = setTimeout(() => this._liveRun(), 420);
  }

  _saveDraftSoon() {
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => store.setDraft({ code: this.getCode(), id: this.currentId, title: this.baseTitle, color: this.color }), 350);
  }

  _liveRun() {
    if (!this.isOpen || !this.live) return;
    const code = this.getCode();
    const problem = this.ui.runtime.check(code);
    if (problem) {
      // half-typed code: say so quietly, keep the last good world running
      this.editor.setErrorLine(problem.line);
      this._setStatus('typing', (problem.line ? `Line ${problem.line}: ` : '') + problem.message, 'waiting for the code to make sense…', problem.line);
      return;
    }
    this.run({ keepPlayer: true, quiet: true });
  }

  run({ keepPlayer = false, quiet = false } = {}) {
    const ui = this.ui;
    clearTimeout(this.liveTimer);
    const code = this.getCode();
    this.editor.setErrorLine(null);
    this.quietErrors = quiet;
    this.lastErrorEntry = null;
    if (!quiet) this.clearConsole();
    ui.engine.simulating = true;
    ui.engine.paused = false;
    ui.hud.closeCard();
    const res = ui.runtime.run(code, { keepPlayer: keepPlayer && !ui.engine.game.over });
    this.quietErrors = false;
    this._setTitle(ui.engine.game.title);
    const parts = ui.engine.world.partCount;
    if (res.ok) {
      this._setStatus('ok', quiet ? 'Live' : 'Running', `${parts} part${parts === 1 ? '' : 's'} · built in ${res.ms.toFixed(0)} ms`);
      if (!quiet) this.log('info', `Ran in ${res.ms.toFixed(0)} ms — ${parts} part${parts === 1 ? '' : 's'}.`);
    } else if (quiet && res.error) {
      // errors from a live run are shown but do not steal focus
      this.statusMeta.textContent = `${parts} part${parts === 1 ? '' : 's'} built before the error`;
    }
    this.root.classList.remove('stopped');
    return { ok: res.ok, ms: res.ms, error: res.error ? { line: res.error.line, message: res.error.message, kind: res.error.kind } : null };
  }

  stop() {
    this.ui.runtime.halt();
    this.ui.engine.simulating = false;
    this.root.classList.add('stopped');
    this._setStatus('stopped', 'Stopped', 'press Run to start again');
    this.log('info', 'Stopped.');
  }

  reset() {
    this.ui.engine.cam.distance = 12; this.ui.engine.cam.pitch = 22 * Math.PI / 180;
    this.setFly(false);
    this.run();
  }

  setLive(on) {
    this.live = !!on;
    this.liveBtn.classList.toggle('on', this.live);
    this.liveBtn.setAttribute('aria-pressed', String(this.live));
    if (this.live) this._liveRun();
  }

  setFly(on) {
    const cam = this.ui.engine.cam;
    cam.setFly(on);
    this.flyBtn.classList.toggle('on', cam.fly);
    this.flyBtn.setAttribute('aria-pressed', String(cam.fly));
    this.flyHelp.hidden = !cam.fly;
    if (cam.fly) this.ui.engine.canvas.focus();
  }

  save() {
    const ui = this.ui;
    const code = this.getCode();
    const title = ui.engine.game.title || this.baseTitle || 'My game';
    const id = this.currentId || newGameId();
    const existing = store.getGames().find((g) => g.id === id);
    const palette = ['#5BA7C9', '#E79A85', '#8FB58A', '#E2A72E', '#7A4B7A', '#C8452F', '#2F6B4F'];
    const entry = store.saveGame({
      id, title, code,
      color: (existing && existing.color) || this.color || palette[Math.floor(Math.random() * palette.length)],
      emblem: guessEmblem(code),
      blurb: `${ui.engine.world.partCount} parts · made in the Studio`,
    });
    this.currentId = entry.id;
    this.color = entry.color;
    this.dirty = false;
    this.dirtyDot.hidden = true;
    this._saveDraftSoon();
    ui.sound('chime');
    this.log('info', `Saved "${title}" to your shelf.`);
    this._toast(`Saved to your shelf`);
    return entry;
  }

  _toast(text) {
    const t = h('div', { class: 'st-toast' }, h('span', { html: this.ui.icon('check', 15) }), text);
    this.root.append(t);
    setTimeout(() => t.classList.add('out'), 1500);
    setTimeout(() => t.remove(), 2000);
  }

  async newGame() {
    const code = await this.ui.app.fetchGame('blank.lua');
    this.currentId = null; this.baseTitle = ''; this.color = null;
    this.setCode(code, { run: true });
    this.dirtyDot.hidden = true;
    this.editor.focus();
  }

  setExamples(list) { this.examples = list; }

  _toggleExamples() {
    const m = this.exMenu;
    if (!m.hidden) { m.hidden = true; return; }
    m.innerHTML = '';
    const add = (title, sub, icon, fn) => {
      const b = h('button', { class: 'st-menu-item', type: 'button' }, h('span', { class: 'st-menu-ico', html: this.ui.icon(icon || 'star', 18) }), h('span', null, h('b', { text: title }), h('em', { text: sub || '' })));
      b.addEventListener('click', () => { m.hidden = true; this.ui.sound('ui-click'); fn(); });
      m.append(b);
    };
    for (const g of this.examples) add(g.title, g.blurb, g.emblem, () => this.loadExample(g));
    add('Blank template', 'A floor, a spawn and a goal to start from.', 'plus', () => this.newGame());
    m.hidden = false;
  }

  async loadExample(g) {
    const code = g.code !== undefined ? g.code : await this.ui.app.fetchGame(g.file);
    this.currentId = null;
    this.baseTitle = g.title || '';
    this.color = null;
    this.setCode(code, { run: true });
    this.dirtyDot.hidden = true;
    this.log('info', `Loaded "${g.title}". Change anything — Save puts your version on your shelf.`);
  }

  /* ------------------------------------------------------------------ open / close */

  async open(entry) {
    this.isOpen = true;
    this.root.hidden = false;
    this.root.classList.remove('stopped');
    let code;
    if (entry) {
      code = entry.code !== undefined ? entry.code : await this.ui.app.fetchGame(entry.file);
      this.currentId = entry.mine ? entry.id : null;
      this.baseTitle = entry.title || '';
      this.color = entry.mine ? entry.color : null;
    } else {
      const d = store.getDraft();
      if (d && typeof d.code === 'string' && d.code.trim()) { code = d.code; this.currentId = d.id || null; this.baseTitle = d.title || ''; this.color = d.color || null; }
      else { code = await this.ui.app.fetchGame('blank.lua'); this.currentId = null; this.baseTitle = ''; this.color = null; }
    }
    this.clearConsole();
    this.editor.setValue(code, { resetUndo: true });
    this.dirty = false; this.dirtyDot.hidden = true;
    this.showTab('console');
    requestAnimationFrame(() => this.editor._measure());
    return this.run();
  }

  close() {
    this.isOpen = false;
    clearTimeout(this.liveTimer);
    this.root.hidden = true;
    this.setFly(false);
    this.exMenu.hidden = true;
  }
}

export { esc };
