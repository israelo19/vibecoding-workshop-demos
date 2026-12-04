// Marlow Bay — ACTIVITIES overlay: the shop / picker panel, race countdown + position plate + standings,
// the cab meter, the splash plate (stunts, milestones) and the postcard frame.
// Mounted inside the UI layer so it shares its scale and fonts; every widget diffs before touching the DOM.
import { fmtTime, ordinal, money } from './lib.js';

function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}
const key = (label) => h('kbd', 'act-key', label);
function keys(pairs) {
  const wrap = h('span', 'act-keys');
  for (const [k, label] of pairs) { const s = h('span'); for (const kk of [].concat(k)) s.append(key(kk)); s.append(label); wrap.append(s); }
  return wrap;
}
const setText = (el, v) => { v = String(v); if (el.__t !== v) { el.__t = v; el.textContent = v; } };
function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

export function createOverlay(game) {
  const host = (game.ui && game.ui.el) || document.getElementById('ui-root') || document.body;
  const root = h('div', 'act-ui');
  host.appendChild(root);
  if (!document.querySelector('link[data-act-ui]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./activities.css', import.meta.url).href; link.dataset.actUi = '1';
    root.style.visibility = 'hidden';
    const show = () => { root.style.visibility = ''; };
    link.addEventListener('load', show); link.addEventListener('error', show);
    setTimeout(show, 1500);
    document.head.appendChild(link);
  }
  const sound = (name) => { try { game.audio.play(name); } catch (err) { /* ignore */ } };

  // ------------------------------------------------------------------------------------------ panel
  // panel.open({ tone, plateInk, kicker, title, blurb, swatches | rows, index, price, priceLabel, hints,
  //              onMove(i), onPick(i) → false to stay open, onCancel() })
  let panel = null;
  function closePanel(reason = 'close') {
    if (!panel) return;
    const p = panel; panel = null;
    p.el.classList.remove('is-open');
    setTimeout(() => p.el.remove(), 320);
    if (reason === 'cancel' && p.opts.onCancel) { try { p.opts.onCancel(); } catch (err) { console.warn(err); } }
    if (p.opts.onClose) { try { p.opts.onClose(reason); } catch (err) { console.warn(err); } }
  }
  function renderPanelSel() {
    const p = panel; if (!p) return;
    p.items.forEach((it, i) => it.el.classList.toggle('is-on', i === p.index));
    const cur = p.list[p.index];
    if (p.pickName && cur) { setText(p.pickName, cur.label || ''); setText(p.pickNote, cur.note || ''); }
    if (p.priceEl) {
      const price = cur && cur.price !== undefined ? cur.price : p.opts.price;
      if (price === undefined || price === null) p.priceWrap.hidden = true;
      else { p.priceWrap.hidden = false; setText(p.priceEl, price === 0 ? 'Free' : money(price)); p.priceWrap.classList.toggle('is-short', price > game.money); }
    }
  }
  function movePanel(d) {
    const p = panel; if (!p || !p.list.length) return;
    const n = p.list.length;
    let i = p.index;
    for (let guard = 0; guard < n; guard++) { i = (i + d + n) % n; if (!p.list[i].skip) break; }
    if (i === p.index) return;
    p.index = i; sound('ui-move'); renderPanelSel();
    if (p.opts.onMove) { try { p.opts.onMove(i, p.list[i]); } catch (err) { console.warn(err); } }
  }
  function pickPanel(i = panel && panel.index) {
    const p = panel; if (!p) return;
    const it = p.list[i]; if (!it) return;
    if (it.disabled) { sound('ui-back'); return; }
    let keep = false;
    try { keep = p.opts.onPick ? p.opts.onPick(i, it) === false : false; } catch (err) { console.warn(err); }
    if (keep) { sound('ui-back'); renderPanelSel(); return; }
    sound('ui-select');
    if (panel === p) closePanel('pick');
  }
  function openPanel(opts) {
    if (panel) closePanel('replace');
    const el = h('div', 'act-panel');
    const card = h('div', 'act-panel__card');
    const plate = h('div', 'act-panel__plate');
    if (opts.tone) plate.style.setProperty('--tone', opts.tone);
    if (opts.plateInk) plate.style.setProperty('--plate-ink', opts.plateInk);
    plate.append(h('div', 'act-panel__kicker', opts.kicker || ''), h('h2', 'act-panel__title', opts.title || ''));
    const body = h('div', 'act-panel__body');
    if (opts.blurb) { const b = h('p', 'act-panel__blurb'); b.textContent = opts.blurb; body.append(b); }
    const p = { el, opts, index: Math.max(0, opts.index || 0), items: [], list: [], cols: 1 };
    if (opts.swatches) {
      p.list = opts.swatches; p.cols = 6;
      const grid = h('div', 'act-swatches');
      opts.swatches.forEach((s, i) => {
        const sw = h('div', 'act-swatch' + (s.gold ? ' is-gold' : '') + (s.locked ? ' is-locked' : ''));
        if (!s.gold && !s.locked) sw.style.setProperty('--c', s.color);
        sw.title = s.label || '';
        sw.addEventListener('pointermove', (e) => { if (panel === p && p.index !== i && (e.movementX || e.movementY)) { p.index = i; renderPanelSel(); if (opts.onMove) opts.onMove(i, s); } });
        sw.addEventListener('click', () => { if (panel !== p) return; p.index = i; renderPanelSel(); pickPanel(i); });
        grid.append(sw); p.items.push({ el: sw });
      });
      const pick = h('div', 'act-panel__pick');
      p.pickName = h('span', 'act-panel__pickname'); p.pickNote = h('span', 'act-panel__picknote');
      pick.append(p.pickName, p.pickNote);
      body.append(grid, pick);
    } else if (opts.rows) {
      p.list = opts.rows;
      const rows = h('div', 'act-rows');
      opts.rows.forEach((r, i) => {
        const row = h('div', 'act-row' + (r.disabled ? ' is-off' : ''));
        row.append(h('span', 'act-row__title', r.label || ''));
        if (r.tag) row.append(h('span', 'act-row__tag', r.tag));
        if (r.sub) row.append(h('span', 'act-row__sub', r.sub));
        row.addEventListener('pointermove', (e) => { if (panel === p && p.index !== i && (e.movementX || e.movementY)) { p.index = i; renderPanelSel(); if (opts.onMove) opts.onMove(i, r); } });
        row.addEventListener('click', () => { if (panel !== p) return; p.index = i; renderPanelSel(); pickPanel(i); });
        rows.append(row); p.items.push({ el: row });
      });
      body.append(rows);
    }
    const foot = h('div', 'act-panel__foot');
    p.priceWrap = h('span', 'act-panel__price');
    p.priceEl = h('span'); p.priceWrap.append(h('small', null, opts.priceLabel || 'Price'), p.priceEl);
    foot.append(p.priceWrap, keys(opts.hints || [[['←', '→'], 'Choose'], ['E', 'OK'], ['Esc', 'Leave']]));
    card.append(plate, body, foot);
    el.append(card);
    root.append(el);
    panel = p;
    renderPanelSel();
    void el.offsetWidth; el.classList.add('is-open');
    return p;
  }
  function onKey(e) {
    if (!panel && !cardSkip) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (game.ui && game.ui.blocking) return;               // a real menu is on top (pause, phone…)
    if (!panel) {                                           // postcard on screen: any of these ends it early
      if (['KeyE', 'Enter', 'Escape', 'Space'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) cardSkip(); }
      return;
    }
    const p = panel;
    let used = true;
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': movePanel(-1); break;
      case 'ArrowRight': case 'KeyD': movePanel(1); break;
      case 'ArrowUp': case 'KeyW': movePanel(p.cols > 1 ? -p.cols : -1); break;
      case 'ArrowDown': case 'KeyS': movePanel(p.cols > 1 ? p.cols : 1); break;
      case 'Enter': case 'NumpadEnter': case 'KeyE': case 'Space': if (!e.repeat) pickPanel(); break;
      case 'Escape': case 'Backspace': case 'KeyF': if (!e.repeat) { sound('ui-back'); closePanel('cancel'); } break;
      case 'Tab': case 'KeyM': case 'KeyC': case 'KeyR': case 'KeyH': case 'KeyP': break;      // swallowed while the panel is up
      default: used = false;
    }
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }
  window.addEventListener('keydown', onKey, true);

  // ------------------------------------------------------------------------------------------ countdown
  const count = h('div', 'act-count'); root.append(count);
  function countdown(v) {
    if (v === null || v === undefined) { count.className = 'act-count'; return; }
    count.textContent = String(v);
    count.className = 'act-count';
    restart(count, v === 'GO' || v === 'GO!' ? 'is-go' : 'is-pop');
  }

  // ------------------------------------------------------------------------------------------ race plate
  const race = h('div', 'act-race');
  const rNum = h('span', 'act-race__num', '1'), rOrd = h('span', 'act-race__ord', 'st'), rOf = h('span', 'act-race__of', 'of 4');
  const rPos = h('div', 'act-race__pos'); rPos.append(rNum, rOrd, rOf);
  const cell = (lbl, extra = '') => { const c = h('div', 'act-race__cell' + extra); const v = h('span', 'act-race__val', ''); c.append(h('span', 'act-race__lbl', lbl), v); return { c, v, l: c.firstChild }; };
  const rLap = cell('Lap'), rTime = cell('Time', ' is-time');
  race.append(rPos, rLap.c, rTime.c); root.append(race);
  const board = h('div', 'act-board'); root.append(board);
  let boardRows = [], lastPos = 0;
  const raceHud = {
    show({ racers = [] } = {}) {
      board.textContent = ''; boardRows = [];
      for (let i = 0; i < racers.length; i++) {
        const row = h('div', 'act-board__row');
        const n = h('span', 'act-board__n', String(i + 1)), dot = h('span', 'act-board__dot'), name = h('span', 'act-board__name', ''), gap = h('span', 'act-board__gap', '');
        row.append(n, dot, name, gap); board.append(row); boardRows.push({ row, dot, name, gap });
      }
      lastPos = 0;
      race.classList.add('is-on'); board.classList.add('is-on');
    },
    // standings: [{ name, color, you, gap (text) }] already in race order
    update({ pos, total, lapLabel, lapText, time, standings }) {
      if (pos !== lastPos) {
        setText(rNum, pos); setText(rOrd, ordinal(pos).replace(/\d+/, '')); setText(rOf, `of ${total}`);
        if (lastPos) restart(rPos, 'is-bump');
        lastPos = pos;
      }
      setText(rLap.l, lapLabel || 'Lap'); setText(rLap.v, lapText || '');
      setText(rTime.v, fmtTime(time));
      if (standings) for (let i = 0; i < boardRows.length && i < standings.length; i++) {
        const r = boardRows[i], s = standings[i];
        setText(r.name, s.name); setText(r.gap, s.gap || '');
        if (r.dot.__c !== s.color) { r.dot.__c = s.color; r.dot.style.setProperty('--c', s.color || '#fff'); }
        if (r.row.__you !== !!s.you) { r.row.__you = !!s.you; r.row.classList.toggle('is-you', !!s.you); }
      }
    },
    hide() { race.classList.remove('is-on'); board.classList.remove('is-on'); },
  };

  // ------------------------------------------------------------------------------------------ cab meter
  const meter = h('div', 'act-meter');
  const mLamp = h('span', 'act-meter__lamp', 'For hire');
  const mHead = h('div', 'act-meter__head'); mHead.append(h('span', 'act-meter__brand', 'Okoro Cabs'), mLamp);
  const mScreen = h('div', 'act-meter__screen');
  const mCell = (lbl) => { const c = h('div', 'act-meter__cell'); const v = h('span', 'act-meter__val', '—'); c.append(h('span', 'act-meter__lbl', lbl), v); mScreen.append(c); return v; };
  const mFare = mCell('Fare'), mTip = mCell('Tip'), mStreak = mCell('Streak'), mShift = mCell('Shift');
  const mWho = h('div', 'act-meter__who', ''); mScreen.append(mWho);
  meter.append(mHead, mScreen); root.append(meter);
  let lastTip = null;
  const cab = {
    show() { meter.classList.add('is-on'); lastTip = null; },
    update({ hired, fare, tip, streak, mult, shift, who, line }) {
      setText(mLamp, hired ? 'Hired' : 'For hire');
      if (mLamp.__h !== !!hired) { mLamp.__h = !!hired; mLamp.classList.toggle('is-hired', !!hired); }
      setText(mFare, hired ? money(fare) : '—');
      const tipText = hired ? money(tip) : '—';
      if (mTip.__t !== tipText) {
        if (hired && lastTip !== null && tip < lastTip - 0.5) restart(mTip, 'is-down'); else if (hired && lastTip !== null && tip > lastTip + 0.5) restart(mTip, 'is-up');
        setText(mTip, tipText);
      }
      lastTip = hired ? tip : null;
      setText(mStreak, streak > 0 ? `${streak} · ×${mult.toFixed(1)}` : '0');
      setText(mShift, money(shift));
      const whoKey = `${who || ''}|${line || ''}`;
      if (mWho.__k !== whoKey) { mWho.__k = whoKey; mWho.textContent = ''; if (who) { const b = document.createElement('b'); b.textContent = who; mWho.append(b, line ? ` — ${line}` : ''); } else mWho.textContent = line || ''; }
    },
    hide() { meter.classList.remove('is-on'); },
  };

  // ------------------------------------------------------------------------------------------ splash
  const splashEl = h('div', 'act-splash');
  const sK = h('div', 'act-splash__kicker'), sT = h('div', 'act-splash__title'), sS = h('div', 'act-splash__sub');
  splashEl.append(sK, sT, sS); root.append(splashEl);
  function splash({ kicker = '', title = '', accent = '', sub = '', tone = '', seconds = 3.2 } = {}) {
    sK.textContent = kicker; sT.textContent = '';
    sT.append(title); if (accent) { const em = document.createElement('em'); em.textContent = accent; sT.append(' ', em); }
    sS.textContent = sub; sS.hidden = !sub;
    splashEl.className = 'act-splash' + (tone ? ` act-splash--${tone}` : '');
    splashEl.style.setProperty('--dur', `${seconds}s`);
    restart(splashEl, 'is-on');
  }

  // ------------------------------------------------------------------------------------------ postcard
  const card = h('div', 'act-card');
  const cHello = h('span', 'act-card__hello', 'Greetings from'), cTitle = h('div', 'act-card__title'), cBlurb = h('div', 'act-card__blurb');
  const cCap = h('div', 'act-card__caption'); cCap.append(cHello, cTitle, cBlurb);
  const cStampN = h('div', 'act-card__stampn'), cStampL = h('div', 'act-card__stampl');
  const cStamp = h('div', 'act-card__stamp'); cStamp.append(cStampN, cStampL);
  const cFlash = h('div', 'act-card__flash');
  const cSkip = h('div', 'act-card__skip'); cSkip.append(key('E'), 'Done');
  const barT = h('div', 'act-card__bar is-top'), barB = h('div', 'act-card__bar is-bot');
  card.append(h('div', 'act-card__frame'), barT, barB, cCap, cStamp, cSkip, cFlash); root.append(card);
  let cardSkip = null;
  const postcard = {
    show({ title, blurb, stamp, stampLabel, onSkip }) {
      cTitle.textContent = title || ''; cBlurb.textContent = blurb || '';
      cStampN.textContent = stamp || ''; cStampL.textContent = stampLabel || 'Postcards';
      card.classList.add('is-on'); cardSkip = onSkip || null;
    },
    flash() { restart(cFlash, 'is-on'); },
    hide() { card.classList.remove('is-on'); cardSkip = null; },
    get open() { return card.classList.contains('is-on'); },
  };

  return {
    root,
    panel: { show: openPanel, close: closePanel, move: movePanel, pick: pickPanel, get open() { return !!panel; }, get current() { return panel; } },
    countdown, raceHud, cab, splash, postcard,
    closeAll() { closePanel('close'); raceHud.hide(); cab.hide(); postcard.hide(); countdown(null); },
    destroy() { window.removeEventListener('keydown', onKey, true); root.remove(); },
  };
}
