// Banners (mission passed / failed, district entry, busted, title cards) and the dialogue box.

import { h, fmtMoney, countUp, prefersReducedMotion } from './dom.js';
import { icon } from './icons.js';

const BANNERS = {
  'mission-pass': { kicker: 'Gig complete', life: 4700, out: 520, rewardLabel: 'Paid out' },
  'mission-fail': { kicker: 'Gig failed', life: 3900, out: 420, rewardLabel: 'Lost' },
  district: { kicker: 'Now entering', life: 3000, out: 420 },
  busted: { kicker: 'Harbour Patrol', life: 4400, out: 460, rewardLabel: 'Fine' },
  title: { kicker: '', life: 4800, out: 600 },
};

function letters(text) {
  // words stay unbreakable; every glyph gets a stagger index
  const frag = document.createDocumentFragment();
  let i = 0;
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  words.forEach((w, wi) => {
    const word = h('span', { class: 'mb-word' });
    for (const ch of w) {
      const s = h('span', { class: 'mb-ch', text: ch });
      s.style.setProperty('--i', i++);
      word.appendChild(s);
    }
    frag.appendChild(word);
    if (wi < words.length - 1) frag.appendChild(document.createTextNode(' '));
  });
  return frag;
}

export function createBanners(ctx) {
  const layer = h('div', { class: 'mb-banners', 'aria-live': 'polite' });
  ctx.root.appendChild(layer);
  const queue = [];
  let active = null;

  function build(kind, o) {
    const def = BANNERS[kind];
    const el = h('div', { class: 'mb-banner mb-banner--' + kind });
    const title = h('div', { class: 'mb-banner__title' });
    title.appendChild(letters(o.title || (kind === 'busted' ? 'Busted' : '')));
    title.setAttribute('aria-label', String(o.title ?? ''));
    const kicker = def.kicker ? h('div', { class: 'mb-banner__kicker', text: def.kicker }) : null;
    const sub = o.subtitle ? h('div', { class: 'mb-banner__sub', text: String(o.subtitle) }) : null;
    let reward = null, rewardNum = null;
    const hasReward = o.reward != null && Number.isFinite(Number(o.reward)) && Number(o.reward) !== 0;
    if (hasReward) {
      rewardNum = h('span', { class: 'mb-banner__rewardnum', text: fmtMoney(0, { sign: kind === 'mission-pass' }) });
      reward = h('div', { class: 'mb-banner__reward' },
        h('span', { class: 'mb-banner__rewardic', html: icon('coin') }),
        h('span', { class: 'mb-banner__rewardlbl', text: def.rewardLabel || 'Reward' }),
        rewardNum);
    }
    if (kind === 'busted') {
      el.append(
        h('div', { class: 'mb-banner__flash' }),
        h('div', { class: 'mb-banner__band' },
          h('span', { class: 'mb-banner__lamp is-a', html: icon('lamp') }),
          h('div', { class: 'mb-banner__stack' }, kicker, title, sub),
          h('span', { class: 'mb-banner__lamp is-b', html: icon('lamp') })),
        reward);
    } else if (kind === 'district') {
      el.append(h('div', { class: 'mb-banner__sign' }, h('div', { class: 'mb-banner__signin' }, kicker, title, sub)));
    } else if (kind === 'title') {
      el.append(h('div', { class: 'mb-banner__card' }, title, h('span', { class: 'mb-banner__rule' }), sub));
    } else {
      el.append(
        h('div', { class: 'mb-banner__under' }),
        h('div', { class: 'mb-banner__board' },
          h('span', { class: 'mb-rivet is-tl' }), h('span', { class: 'mb-rivet is-tr' }), h('span', { class: 'mb-rivet is-bl' }), h('span', { class: 'mb-rivet is-br' }),
          kicker, title, sub),
        reward);
    }
    return { el, rewardNum, hasReward };
  }

  function next() {
    if (active || !queue.length) return;
    const job = queue.shift();
    const { kind, o, resolve } = job;
    const def = BANNERS[kind];
    const { el, rewardNum, hasReward } = build(kind, o);
    layer.appendChild(el);
    const reduced = prefersReducedMotion();
    let cancelCount = null;
    if (hasReward) {
      const target = kind === 'mission-pass' ? Math.abs(Number(o.reward)) : -Math.abs(Number(o.reward));
      const fmt = (v) => fmtMoney(v, { sign: kind === 'mission-pass' });
      const t = setTimeout(() => { cancelCount = countUp(rewardNum, 0, target, 1100, fmt); }, reduced ? 0 : 1050);
      job.timers = [t];
    }
    active = job;
    job.el = el;
    const tOut = setTimeout(() => el.classList.add('is-out'), def.life - def.out);
    const tEnd = setTimeout(() => {
      if (cancelCount) cancelCount();
      el.remove();
      active = null;
      resolve();
      next();
    }, def.life);
    job.timers = [...(job.timers || []), tOut, tEnd];
  }

  function banner(o = {}) {
    const kind = BANNERS[o.kind] ? o.kind : 'title';
    return new Promise((resolve) => {
      if (kind === 'district') {
        // only the most recent district entry is worth showing
        for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind === 'district') { queue[i].resolve(); queue.splice(i, 1); }
      }
      queue.push({ kind, o, resolve });
      next();
    });
  }

  function clear() {
    for (const j of queue) j.resolve();
    queue.length = 0;
    if (active) {
      for (const t of active.timers || []) clearTimeout(t);
      active.el.remove();
      active.resolve();
      active = null;
    }
  }

  return { banner, clear, get busy() { return !!active; } };
}

// -------------------------------------------------------------------------------------------------------

export function createDialogue(ctx) {
  const nameEl = h('div', { class: 'mb-dialogue__name' });
  const shown = h('span', { class: 'mb-dialogue__shown' });
  const ghost = h('span', { class: 'mb-dialogue__ghost', 'aria-hidden': 'true' });
  const text = h('p', { class: 'mb-dialogue__text' }, shown, ghost);
  const dots = h('div', { class: 'mb-dialogue__dots' });
  const hint = h('div', { class: 'mb-dialogue__hint' }, h('kbd', { class: 'mb-key is-wide is-small', text: 'Enter' }), h('span', { text: 'Next' }));
  const box = h('div', { class: 'mb-dialogue__box', role: 'dialog', 'aria-live': 'polite' },
    h('span', { class: 'mb-rivet is-tr' }), h('span', { class: 'mb-rivet is-br' }), h('span', { class: 'mb-rivet is-bl' }),
    nameEl, text, h('div', { class: 'mb-dialogue__foot' }, dots, hint));
  const el = h('div', { class: 'mb-dialogue', hidden: true }, box);
  ctx.root.appendChild(el);

  let cur = null; // { lines, i, n, resolve, raf, done }

  const lineOf = (l) => (l && typeof l === 'object' ? { speaker: l.speaker, text: String(l.text ?? l.line ?? '') } : { speaker: null, text: String(l ?? '') });

  function renderDots() {
    dots.textContent = '';
    if (cur.lines.length < 2) return;
    cur.lines.forEach((_, i) => dots.appendChild(h('i', { class: i < cur.i ? 'is-done' : i === cur.i ? 'is-now' : '' })));
  }

  function startLine() {
    const l = lineOf(cur.lines[cur.i]);
    const speaker = l.speaker || cur.speaker || '';
    nameEl.textContent = speaker;
    nameEl.hidden = !speaker;
    cur.text = l.text;
    cur.n = 0;
    cur.done = false;
    box.classList.remove('is-waiting');
    renderDots();
    hint.lastChild.textContent = cur.i >= cur.lines.length - 1 ? 'Done' : 'Next';
    if (prefersReducedMotion()) return finishLine();
    const t0 = performance.now();
    const cps = 55;
    const step = (now) => {
      if (!cur) return;
      const n = Math.min(cur.text.length, Math.floor(((now - t0) / 1000) * cps));
      if (n !== cur.n) {
        cur.n = n;
        shown.textContent = cur.text.slice(0, n);
        ghost.textContent = cur.text.slice(n);
      }
      if (n >= cur.text.length) finishLine();
      else cur.raf = requestAnimationFrame(step);
    };
    shown.textContent = '';
    ghost.textContent = cur.text;
    cur.raf = requestAnimationFrame(step);
  }

  function finishLine() {
    cancelAnimationFrame(cur.raf);
    cur.done = true;
    cur.n = cur.text.length;
    shown.textContent = cur.text;
    ghost.textContent = '';
    box.classList.add('is-waiting');
  }

  function close() {
    if (!cur) return;
    cancelAnimationFrame(cur.raf);
    const { resolve } = cur;
    cur = null;
    el.hidden = true;
    ctx.popModal(modal);
    resolve();
  }

  function advance() {
    if (!cur) return;
    if (!cur.done) { finishLine(); ctx.sound('ui-move'); return; }
    if (cur.i >= cur.lines.length - 1) { ctx.sound('ui-select'); close(); return; }
    cur.i++;
    ctx.sound('ui-move');
    startLine();
  }

  const modal = {
    name: 'dialogue',
    onKey(e) {
      if (e.repeat) return true;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'KeyE') advance();
      else if (e.code === 'Escape') close();
      return true;
    },
    close,
  };

  el.addEventListener('click', advance);

  function show({ speaker, lines } = {}) {
    if (cur) close();
    const list = Array.isArray(lines) ? lines.filter((l) => l != null) : lines != null ? [lines] : [];
    if (!list.length) return Promise.resolve();
    return new Promise((resolve) => {
      cur = { speaker: speaker || '', lines: list, i: 0, n: 0, resolve, raf: 0, done: false, text: '' };
      el.hidden = false;
      box.classList.remove('is-in');
      void box.offsetWidth;
      box.classList.add('is-in');
      ctx.pushModal(modal);
      startLine();
    });
  }

  return { show, close, get open() { return !!cur; } };
}
