// In-game HUD: title, stats, timer, messages, checkpoint toasts, win / lose / pause cards.
import { h, esc, fmtTime } from './dom.js';

const STAT_ICONS = [
  [/coin|gold|money|cash/i, 'coin'], [/gem|star|crystal|jewel/i, 'star'], [/li(fe|ves)|heart|health|hp/i, 'heart'],
  [/time|clock|sec/i, 'clock'], [/flag|check|lap/i, 'flag'], [/score|point|win|trophy/i, 'trophy'], [/speed|power|energy|boost/i, 'bolt'],
  [/death|fall|oops/i, 'x'],
];

// the icon set has no "pause", so the HUD draws its own two bars in the same hand-cut style
const PAUSE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.8"/><rect x="14" y="4" width="5" height="16" rx="1.8"/></svg>';

export class Hud {
  constructor(root, ui) {
    this.root = root;
    this.ui = ui;
    this.mode = 'play';
    this.msgTimer = 0;
    this.statEls = new Map();
    this.cardOpen = null;
    root.innerHTML = '';
    this.el = {};
    const e = this.el;
    e.top = h('div', { class: 'hud-top' },
      (e.left = h('div', { class: 'hud-left' },
        (e.pauseBtn = h('button', { class: 'hud-btn', type: 'button', title: 'Pause (Esc)', html: PAUSE_SVG, onclick: () => this.togglePause() })),
        (e.title = h('div', { class: 'hud-title' })),
      )),
      (e.timer = h('div', { class: 'hud-timer', hidden: true }, h('span', { class: 'hud-timer-ico', html: ui.icon('clock', 18) }), (e.timerText = h('span', { text: '0:00.0' })))),
      (e.stats = h('div', { class: 'hud-stats' })),
    );
    e.message = h('div', { class: 'hud-message', hidden: true });
    e.toasts = h('div', { class: 'hud-toasts' });
    e.hint = h('div', { class: 'hud-hint', hidden: true });
    e.controls = h('div', { class: 'hud-controls', hidden: true, html: this._controlsHtml() });
    e.titleCard = h('div', { class: 'hud-titlecard', hidden: true });
    e.error = h('div', { class: 'hud-error', hidden: true });
    e.cardWrap = h('div', { class: 'hud-cardwrap', hidden: true });
    e.vignette = h('div', { class: 'hud-vignette' });
    root.append(e.vignette, e.top, e.message, e.toasts, e.hint, e.controls, e.titleCard, e.error, e.cardWrap);
  }

  _controlsHtml() {
    const k = (s) => `<kbd>${s}</kbd>`;
    return `<span>${k('W')}${k('A')}${k('S')}${k('D')} move</span><span>${k('Space')} jump</span><span>${this.ui.icon('mouse', 16)} drag to look</span><span>${k('Esc')} pause</span>`;
  }

  bind(engine) {
    this.engine = engine;
    engine.on('reset', () => this.clear());
    engine.on('title', (t) => { this.el.title.textContent = t; });
    engine.on('stats', (stats) => this.renderStats(stats));
    engine.on('message', (m) => this.showMessage(m.text, m.seconds));
    engine.on('hint', (t) => { this.el.hint.textContent = t; this.el.hint.hidden = !t; });
    engine.on('checkpoint', (c) => this.toast('flag', c && c.name ? `Checkpoint: ${c.name}` : 'Checkpoint!'));
    engine.on('death', () => { this.el.vignette.classList.remove('flash'); void this.el.vignette.offsetWidth; this.el.vignette.classList.add('flash'); });
    engine.on('win', (w) => this.showEnd('win', w));
    engine.on('lose', (w) => this.showEnd('lose', w));
    engine.on('frame', () => this.frame());
    engine.on('error', (err) => { if (this.mode === 'play') this.showError(err); });
    engine.input.onAny = (ev) => {
      if (ev.code === 'Escape' && !ev.repeat && this.active) this.togglePause();
      if ((ev.code === 'Enter' || ev.code === 'KeyR') && this.cardOpen && this.cardOpen !== 'pause' && !ev.repeat) this.ui.app.restart();
    };
  }

  setMode(mode) {
    this.mode = mode;
    this.active = mode === 'play' || mode === 'studio';
    this.root.dataset.mode = mode;
    this.el.pauseBtn.hidden = mode !== 'play';
    this.closeCard();
  }

  clear() {
    const e = this.el;
    e.title.textContent = '';
    e.stats.innerHTML = '';
    this.statEls.clear();
    e.timer.hidden = true;
    e.message.hidden = true;
    e.hint.hidden = true; e.hint.textContent = '';
    e.error.hidden = true;
    e.toasts.innerHTML = '';
    if (this.cardOpen && this.cardOpen !== 'pause') this.closeCard();
  }

  /* ------------------------------------------------------------------ pieces */

  renderStats(stats) {
    const wrap = this.el.stats;
    for (const [name, s] of stats) {
      let el = this.statEls.get(name);
      if (!el) {
        let icon = s.icon;
        if (!icon) { const m = STAT_ICONS.find(([re]) => re.test(name)); icon = m ? m[1] : 'star'; }
        el = h('div', { class: 'hud-stat', title: name },
          h('span', { class: 'hud-stat-ico', html: this.ui.icon(icon, 18) }),
          h('span', { class: 'hud-stat-name', text: name }),
          h('span', { class: 'hud-stat-val', text: '' }));
        el._val = el.querySelector('.hud-stat-val');
        el._last = undefined;
        wrap.append(el);
        this.statEls.set(name, el);
      }
      const text = typeof s.value === 'number' ? String(Math.round(s.value * 100) / 100) : String(s.value);
      if (el._last !== text) {
        el._val.textContent = text;
        if (el._last !== undefined) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
        el._last = text;
      }
    }
  }

  showMessage(text, seconds = 2.5) {
    const m = this.el.message;
    m.textContent = text;
    m.hidden = false;
    m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop');
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => { m.hidden = true; }, Math.max(0.4, seconds) * 1000);
  }

  toast(icon, text) {
    const t = h('div', { class: 'hud-toast' }, h('span', { html: this.ui.icon(icon, 18) }), h('span', { text }));
    this.el.toasts.append(t);
    setTimeout(() => t.classList.add('out'), 1700);
    setTimeout(() => t.remove(), 2200);
  }

  showTitleCard(title, sub) {
    const c = this.el.titleCard;
    c.innerHTML = `<div class="tc-title">${esc(title || '')}</div>${sub ? `<div class="tc-sub">${esc(sub)}</div>` : ''}`;
    c.hidden = false;
    c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
    clearTimeout(this.tcTimer);
    this.tcTimer = setTimeout(() => { c.hidden = true; }, 2600);
  }

  showControls(seconds = 7) {
    const c = this.el.controls;
    c.hidden = false;
    c.classList.remove('fade');
    clearTimeout(this.ctTimer);
    this.ctTimer = setTimeout(() => c.classList.add('fade'), seconds * 1000);
  }

  showError(err) {
    const e = this.el.error;
    e.innerHTML = `<span class="he-ico">${this.ui.icon('bug', 18)}</span><span><b>Script hiccup${err.line ? ` on line ${err.line}` : ''}</b><br>${esc(err.message)}</span>`;
    e.hidden = false;
    clearTimeout(this.errTimer);
    this.errTimer = setTimeout(() => { e.hidden = true; }, 9000);
  }

  frame() {
    const tm = this.engine.game.timer;
    const e = this.el;
    if (tm.shown) {
      if (e.timer.hidden) e.timer.hidden = false;
      const text = fmtTime(tm.t);
      if (text !== this._timerText) { e.timerText.textContent = text; this._timerText = text; }
      const low = tm.countdown && tm.t <= 10 && tm.running;
      if (low !== this._low) { e.timer.classList.toggle('low', low); this._low = low; }
    } else if (!e.timer.hidden) e.timer.hidden = true;
  }

  /* ------------------------------------------------------------------ cards */

  _btn(icon, label, cls, fn) {
    const b = h('button', { class: 'btn ' + cls, type: 'button' }, h('span', { class: 'btn-ico', html: this.ui.icon(icon, 18) }), h('span', { text: label }));
    b.addEventListener('click', () => { this.ui.sound('ui-click'); fn(); });
    return b;
  }

  showEnd(kind, info) {
    const win = kind === 'win';
    const rows = [];
    if (win && info.time !== null && info.time !== undefined) rows.push(['clock', 'Time', fmtTime(info.time)]);
    if (info.stats) for (const [name, s] of info.stats) {
      const m = STAT_ICONS.find(([re]) => re.test(name));
      rows.push([s.icon || (m ? m[1] : 'star'), name, typeof s.value === 'number' ? Math.round(s.value * 100) / 100 : s.value]);
    }
    const card = h('div', { class: 'card endcard ' + kind },
      h('div', { class: 'card-ribbon' }, h('span', { class: 'card-ribbon-ico', html: this.ui.icon(win ? 'trophy' : 'reset', 30) })),
      h('div', { class: 'card-title', text: info.message || (win ? 'You win!' : 'Try again!') }),
      rows.length ? h('div', { class: 'card-rows' }, rows.map(([ic, n, v]) => h('div', { class: 'card-row' },
        h('span', { class: 'card-row-ico', html: this.ui.icon(ic, 18) }), h('span', { class: 'card-row-name', text: n }), h('span', { class: 'card-row-val', text: String(v) })))) : null,
      h('div', { class: 'card-actions' },
        this._btn('reset', win ? 'Play again' : 'Try again', 'primary', () => this.ui.app.restart()),
        this.mode === 'studio'
          ? this._btn('code', 'Keep building', '', () => { this.closeCard(); this.ui.app.resumeMusic(); })
          : this._btn('home', 'Back to the shelf', '', () => this.ui.app.goHub()),
      ),
    );
    // let the confetti land first
    clearTimeout(this.endTimer);
    this.endTimer = setTimeout(() => this.openCard(kind, card), win ? 900 : 500);
  }

  togglePause() {
    if (this.cardOpen === 'pause') { this.resume(); return; }
    if (this.cardOpen || this.mode !== 'play') return;
    this.engine.paused = true;
    this.ui.sound('ui-open');
    const card = h('div', { class: 'card pausecard' },
      h('div', { class: 'card-title', text: 'Paused' }),
      h('div', { class: 'card-sub', text: this.engine.game.title || '' }),
      h('div', { class: 'card-actions col' },
        this._btn('play', 'Keep playing', 'primary', () => this.resume()),
        this._btn('reset', 'Start over', '', () => { this.resume(); this.ui.app.restart(); }),
        this._btn('settings', 'Settings', '', () => this.ui.app.openSettings()),
        this._btn('home', 'Back to the shelf', '', () => { this.resume(); this.ui.app.goHub(); }),
      ),
    );
    this.openCard('pause', card);
  }

  resume() {
    this.engine.paused = false;
    this.closeCard();
    this.ui.sound('ui-close');
    this.engine.canvas.focus();
  }

  openCard(kind, card) {
    const w = this.el.cardWrap;
    w.innerHTML = '';
    w.append(card);
    w.hidden = false;
    w.dataset.kind = kind;
    this.cardOpen = kind;
  }

  closeCard() {
    clearTimeout(this.endTimer);
    this.el.cardWrap.hidden = true;
    this.el.cardWrap.innerHTML = '';
    if (this.cardOpen === 'pause' && this.engine) this.engine.paused = false;
    this.cardOpen = null;
  }
}
