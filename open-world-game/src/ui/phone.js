// The phone: a rugged handset that slides up bottom-right with the gig board and a stats page.

import { h, fmtMoney, fmtClock, humanize } from './dom.js';
import { icon, jobStyle } from './icons.js';
import { keyHint } from './menus.js';

function fmtStat(key, v) {
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v ?? '—');
  if (/money|cash|earn|spent|fine|reward|income|paid/i.test(key)) return fmtMoney(v);
  if (/km/i.test(key)) return v.toFixed(1) + ' km';
  if (/dist|metre|meter/i.test(key)) return v >= 1000 ? (v / 1000).toFixed(1) + ' km' : Math.round(v) + ' m';
  if (/speed/i.test(key)) return Math.round(v) + ' km/h';
  if (/time|played|second|duration/i.test(key)) {
    const m = Math.floor(v / 60);
    return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m > 0 ? m + ' min' : Math.round(v) + ' s';
  }
  return Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(1);
}

function statRows(stats) {
  if (!stats) return [];
  if (Array.isArray(stats)) return stats.filter(Boolean).map((s) => ({ label: String(s.label ?? s.name ?? ''), value: fmtStat(String(s.label ?? ''), s.value) }));
  return Object.keys(stats).filter((k) => stats[k] == null || typeof stats[k] !== 'object').map((k) => ({ label: humanize(k), value: fmtStat(k, stats[k]) }));
}

export function createPhone(ctx) {
  let el = null, state = null;

  function renderSelection(scroll) {
    state.cards.forEach((c, i) => {
      const on = i === state.index;
      c.el.classList.toggle('is-on', on);
      c.el.setAttribute('aria-selected', String(on));
    });
    const cur = state.cards[state.index];
    if (cur && scroll) cur.el.scrollIntoView({ block: 'nearest' });
  }

  function setTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab;
    state.pages.gigs.hidden = tab !== 'gigs';
    state.pages.stats.hidden = tab !== 'stats';
    state.tabButtons.gigs.classList.toggle('is-on', tab === 'gigs');
    state.tabButtons.stats.classList.toggle('is-on', tab === 'stats');
    state.title.textContent = tab === 'gigs' ? 'Gig Board' : 'Your Stats';
    state.appIcon.innerHTML = icon(tab === 'gigs' ? 'jobs' : 'stats');
    el.dataset.tab = tab;
    ctx.sound('ui-move');
  }

  function start(card) {
    if (!card) return;
    if (card.job.done) { ctx.sound('ui-back'); card.el.classList.remove('is-nope'); void card.el.offsetWidth; card.el.classList.add('is-nope'); return; }
    ctx.sound('ui-select');
    const id = card.job.id;
    close(true);
    ctx.emit('phone:start-job', { id });
  }

  const modal = {
    name: 'phone',
    onKey(e) {
      switch (e.code) {
        case 'ArrowDown': case 'KeyS':
          if (state.tab === 'gigs' && state.cards.length) { state.index = (state.index + 1) % state.cards.length; renderSelection(true); ctx.sound('ui-move'); }
          return true;
        case 'ArrowUp': case 'KeyW':
          if (state.tab === 'gigs' && state.cards.length) { state.index = (state.index - 1 + state.cards.length) % state.cards.length; renderSelection(true); ctx.sound('ui-move'); }
          return true;
        case 'ArrowLeft': case 'ArrowRight': case 'KeyA': case 'KeyD': case 'KeyQ': case 'KeyE':
          if (!e.repeat) setTab(state.tab === 'gigs' ? 'stats' : 'gigs');
          return true;
        case 'Enter': case 'NumpadEnter': case 'Space':
          if (e.repeat) return true;
          if (state.tab === 'gigs') start(state.cards[state.index]);
          else setTab('gigs');
          return true;
        case 'Escape': case 'Tab': case 'Backspace':
          if (!e.repeat) { ctx.sound('ui-back'); close(); }
          return true;
        default: return false;
      }
    },
    close: () => close(),
  };

  // silent = don't emit 'phone:close' (programmatic hide or a job was started)
  function close(silent) {
    if (!el) return;
    const node = el;
    el = null; state = null;
    ctx.popModal(modal);
    node.classList.remove('is-open');
    setTimeout(() => node.remove(), 360);
    if (!silent) ctx.emit('phone:close');
  }

  function show({ jobs, stats } = {}) {
    if (el) { el.remove(); ctx.popModal(modal); el = null; }
    const list = (Array.isArray(jobs) ? jobs.filter(Boolean) : []);
    const sorted = [...list.filter((j) => !j.done), ...list.filter((j) => j.done)];
    const open = list.filter((j) => !j.done).length;

    const cards = sorted.map((job, i) => {
      const st = jobStyle(job.kind);
      const kind = h('span', { class: 'mb-job__kind', html: icon(st.icon) });
      kind.style.setProperty('--c', st.color);
      kind.style.setProperty('--k', st.ink);
      kind.style.setProperty('--mb-cut', st.color);
      const cardEl = h('div', { class: 'mb-job' + (job.done ? ' is-done' : ''), role: 'option', dataset: { id: String(job.id) } },
        h('div', { class: 'mb-job__row' },
          kind,
          h('div', { class: 'mb-job__main' },
            h('span', { class: 'mb-job__title', text: String(job.title ?? 'Odd job') }),
            h('span', { class: 'mb-job__giver', text: [job.giver, st.label].filter(Boolean).join(' · ') })),
          job.done
            ? h('span', { class: 'mb-job__stamp' }, h('span', { html: icon('check') }), 'Done')
            : h('span', { class: 'mb-job__reward', text: fmtMoney(job.reward) })),
        h('div', { class: 'mb-job__more' },
          h('p', { class: 'mb-job__blurb', text: String(job.blurb ?? '') }),
          job.done
            ? h('span', { class: 'mb-job__cta is-done', text: 'Already paid out' + (job.reward != null ? ' · ' + fmtMoney(job.reward) : '') })
            : h('span', { class: 'mb-job__cta' }, h('kbd', { class: 'mb-key is-wide is-small', text: 'Enter' }), h('span', { text: 'Take the gig' }))));
      const card = { el: cardEl, job };
      // follow the pointer only when it really moves (not when the phone slides in under a resting cursor)
      cardEl.addEventListener('pointermove', (e) => { if (state && state.index !== i && (e.movementX || e.movementY)) { state.index = i; renderSelection(false); } });
      cardEl.addEventListener('click', () => { if (!state) return; if (state.index !== i) { state.index = i; renderSelection(false); } else start(card); });
      return card;
    });

    const gigs = h('div', { class: 'mb-phone__page mb-phone__gigs', role: 'listbox', 'aria-label': 'Gigs' },
      cards.length ? cards.map((c) => c.el) : h('p', { class: 'mb-phone__empty', text: 'No gigs on the board right now. Check back after a lap of the harbour.' }));

    const doneCount = list.length - open;
    const earned = list.filter((j) => j.done).reduce((s, j) => s + (Number(j.reward) || 0), 0);
    const rows = statRows(stats);
    const statsPage = h('div', { class: 'mb-phone__page mb-phone__stats', hidden: true },
      h('div', { class: 'mb-stat-hero' },
        h('div', { class: 'mb-stat-tile' }, h('span', { class: 'mb-stat-tile__num', text: `${doneCount}/${list.length}` }), h('span', { class: 'mb-stat-tile__lbl', text: 'Gigs done' })),
        h('div', { class: 'mb-stat-tile is-alt' }, h('span', { class: 'mb-stat-tile__num', text: fmtMoney(earned) }), h('span', { class: 'mb-stat-tile__lbl', text: 'Gig pay' }))),
      rows.length
        ? h('dl', { class: 'mb-stat-list' }, rows.map((r) => h('div', { class: 'mb-stat-row' }, h('dt', { text: r.label }), h('dd', { text: r.value }))))
        : h('p', { class: 'mb-phone__empty', text: 'Take a gig or two and your numbers will show up here.' }));

    const title = h('h2', { class: 'mb-phone__title', text: 'Gig Board' });
    const appIcon = h('span', { class: 'mb-phone__appic', html: icon('jobs') });
    const tabGigs = h('button', { class: 'mb-phone__tab is-on', type: 'button', tabindex: '-1' }, h('span', { html: icon('jobs') }), 'Gigs');
    const tabStats = h('button', { class: 'mb-phone__tab', type: 'button', tabindex: '-1' }, h('span', { html: icon('stats') }), 'Stats');
    tabGigs.addEventListener('click', () => setTab('gigs'));
    tabStats.addEventListener('click', () => setTab('stats'));
    const clockEl = h('span', { class: 'mb-phone__time', text: fmtClock(ctx.lastState() ? ctx.lastState().clock : 12) });

    el = h('div', { class: 'mb-phone', role: 'dialog', 'aria-label': 'Phone', dataset: { tab: 'gigs' } },
      h('div', { class: 'mb-phone__hints mb-hints' }, keyHint(['↑', '↓'], 'Browse'), keyHint(['←', '→'], 'Gigs / Stats'), keyHint(['Esc'], 'Put away')),
      h('div', { class: 'mb-phone__body' },
        h('span', { class: 'mb-phone__antenna' }),
        h('span', { class: 'mb-phone__sidekey' }),
        h('span', { class: 'mb-phone__bumper is-tl' }), h('span', { class: 'mb-phone__bumper is-tr' }),
        h('span', { class: 'mb-phone__bumper is-bl' }), h('span', { class: 'mb-phone__bumper is-br' }),
        h('div', { class: 'mb-phone__top' }, h('span', { class: 'mb-phone__speaker' }), h('span', { class: 'mb-phone__led' })),
        h('div', { class: 'mb-phone__screen' },
          h('div', { class: 'mb-phone__status' }, clockEl, h('span', { class: 'mb-phone__carrier', text: 'MarloTel' }), h('span', { class: 'mb-phone__sys', html: icon('signal') + icon('battery') })),
          h('header', { class: 'mb-phone__appbar' }, appIcon, title, h('span', { class: 'mb-phone__count', text: open === 1 ? '1 open' : `${open} open` })),
          gigs, statsPage,
          h('nav', { class: 'mb-phone__tabs' }, tabGigs, tabStats)),
        h('div', { class: 'mb-phone__chin' }, h('i'), h('i'), h('i'), h('span', { class: 'mb-phone__brand', text: 'Buoy·2' }), h('i'), h('i'), h('i'))));
    ctx.root.appendChild(el);
    state = { cards, index: 0, tab: 'gigs', pages: { gigs, stats: statsPage }, tabButtons: { gigs: tabGigs, stats: tabStats }, title, appIcon, clockEl, clock: clockEl.textContent };
    renderSelection(false);
    ctx.pushModal(modal);
    void el.offsetWidth;
    el.classList.add('is-open');
  }

  return {
    show, close,
    get open() { return !!el; },
    tick(st) {
      if (!state || !st) return;
      const c = fmtClock(st.clock);
      if (c !== state.clock) { state.clock = c; state.clockEl.textContent = c; }
    },
  };
}
