// This week's meals, and the shopping list that falls out of them.
import { icon, hasIcon, matchIngredient } from '../../icons/index.js';
import { esc, $, $$, toast, copyText, minutesLabel, seed } from '../dom.js';
import {
  state, update, recipeById, memberById, uid, DAYS, DAY_NAMES, AISLES, AISLE_LABEL, AISLE_ICON,
  weekKey, weekDates, shiftWeek, planFor, addToPlan, removeFromPlan, plannedRecipes,
} from '../store.js';
import { mergeIngredients } from '../qty.js';
import { ui, portrait, dishArt, emptyState, totalTime } from './parts.js';

let viewing = weekKey();
let drawerFrom = 'all';

function weekLabel(key) {
  const dates = weekDates(key);
  const fmt = (d, opts) => d.toLocaleDateString(undefined, opts);
  if (key === weekKey()) return 'This week';
  if (key === shiftWeek(weekKey(), 1)) return 'Next week';
  if (key === shiftWeek(weekKey(), -1)) return 'Last week';
  return `${fmt(dates[0], { month: 'long', day: 'numeric' })} to ${fmt(dates[6], { month: 'long', day: 'numeric' })}`;
}

function mini(r) {
  return `<button type="button" class="mini" draggable="true" data-id="${esc(r.id)}" title="${esc(r.title)}">${dishArt(r, 52)}<span>${esc(r.title)}</span></button>`;
}

function dayColumn(day, date, ids, isToday) {
  return `<section class="day${isToday ? ' is-today' : ''}" data-day="${day}" aria-label="${DAY_NAMES[day]}">
    <header><b class="display">${DAY_NAMES[day].slice(0, 3)}</b><span class="typed">${date.getDate()}</span></header>
    <ul class="day-list">
      ${ids
        .map((id) => {
          const r = recipeById(id);
          return `<li class="planned" draggable="true" data-id="${esc(id)}" data-from-day="${day}">
            <a href="#/recipe/${esc(id)}">${dishArt(r, 60)}<span>${esc(r.title)}</span></a>
            <button type="button" class="round quiet" data-act="unplan" aria-label="Take ${esc(r.title)} off ${DAY_NAMES[day]}">${ui('close', 14)}</button>
          </li>`;
        })
        .join('')}
    </ul>
    <button type="button" class="day-add" data-act="add-to-day" aria-label="Add a meal to ${DAY_NAMES[day]}">${ui('add', 20)}</button>
  </section>`;
}

export function weekView({ go, rerender }) {
  const plan = planFor(viewing);
  const dates = weekDates(viewing);
  const todayKey = weekKey();
  const todayIdx = viewing === todayKey ? (new Date().getDay() + 6) % 7 : -1;
  const count = DAYS.reduce((n, d) => n + plan[d].length, 0);

  const members = state.members.filter((m) => state.recipes.some((r) => r.from === m.id));
  const drawerList = state.recipes.filter((r) => drawerFrom === 'all' || r.from === drawerFrom);

  const html = `<div class="week">
    <aside class="drawer" aria-label="Recipes in the book">
      <h2 class="display">From the book</h2>
      <p class="typed hint">Drag a card onto a day, or tap a card and then a day.</p>
      <div class="drawer-who" role="group" aria-label="Whose recipes">
        <button type="button" class="who-chip${drawerFrom === 'all' ? ' is-on' : ''}" data-act="who" data-id="all" aria-pressed="${drawerFrom === 'all'}">${ui('book', 22)}</button>
        ${members.map((m) => `<button type="button" class="who-chip${drawerFrom === m.id ? ' is-on' : ''}" data-act="who" data-id="${esc(m.id)}" aria-pressed="${drawerFrom === m.id}" title="${esc(m.name)}">${portrait(m, 34)}</button>`).join('')}
      </div>
      <div class="drawer-list">${drawerList.length ? drawerList.map(mini).join('') : `<p class="typed hint">No recipes here yet. <a href="#/edit/new">Write a card</a>.</p>`}</div>
    </aside>
    <div class="pad">
      <header class="pad-head">
        <button type="button" class="round" data-act="prev" aria-label="Earlier week">${ui('back', 20)}</button>
        <h1 class="display">${esc(weekLabel(viewing))}</h1>
        <button type="button" class="round" data-act="next" aria-label="Later week">${ui('forward', 20)}</button>
        <span class="pad-tools">
          <button type="button" class="btn" data-act="surprise">${ui('shuffle', 20)}Surprise me</button>
          ${count ? `<button type="button" class="btn" data-act="clear">${ui('delete', 20)}Clear the week</button>` : ''}
          <a class="btn btn-primary" href="#/list">${ui('basket', 20)}Shopping list</a>
        </span>
      </header>
      <div class="days">${DAYS.map((d, i) => dayColumn(d, dates[i], plan[d], i === todayIdx)).join('')}</div>
    </div>
  </div>`;

  return {
    html,
    cls: 'view-week',
    title: 'This week',
    mount(root) {
      let held = null; // a recipe picked up by tapping

      const setHeld = (id) => {
        held = id;
        $$('.mini', root).forEach((b) => b.classList.toggle('is-held', b.dataset.id === id));
        root.classList.toggle('holding', !!id);
      };

      root.addEventListener('click', (e) => {
        const miniBtn = e.target.closest('.mini');
        if (miniBtn) {
          setHeld(held === miniBtn.dataset.id ? null : miniBtn.dataset.id);
          return;
        }
        const t = e.target.closest('[data-act]');
        const dayEl = e.target.closest('.day');
        if (held && dayEl && !e.target.closest('a, [data-act=unplan]')) {
          addToPlan(viewing, dayEl.dataset.day, held);
          held = null;
          rerender();
          return;
        }
        if (!t) return;
        const act = t.dataset.act;
        if (act === 'prev') { viewing = shiftWeek(viewing, -1); rerender(); }
        if (act === 'next') { viewing = shiftWeek(viewing, 1); rerender(); }
        if (act === 'who') { drawerFrom = t.dataset.id; rerender(); }
        if (act === 'unplan') { const li = t.closest('.planned'); removeFromPlan(viewing, li.dataset.fromDay, li.dataset.id); rerender(); }
        if (act === 'add-to-day') {
          if (!state.recipes.length) { toast('Write a card first, then plan it'); return; }
          toast('Pick a card from the book on the left');
          root.classList.add('holding');
          const first = $('.mini', root);
          if (first) first.focus();
          root.dataset.pendingDay = dayEl.dataset.day;
        }
        if (act === 'clear') { update((s) => delete s.plan[viewing]); rerender(); toast('The week is clear'); }
        if (act === 'surprise') {
          if (!state.recipes.length) { toast('The book is empty. Write a card first'); return; }
          const mains = state.recipes.filter((r) => ['main', 'soup', 'breakfast'].includes(r.course));
          const pool = (mains.length >= 3 ? mains : state.recipes).map((r) => r.id);
          update((s) => {
            s.plan[viewing] = s.plan[viewing] || {};
            let bag = [];
            for (const d of DAYS) {
              if ((s.plan[viewing][d] || []).length) continue;
              if (!bag.length) bag = [...pool].sort(() => Math.random() - 0.5);
              s.plan[viewing][d] = [bag.pop()];
            }
          });
          rerender();
          toast(`${ui('sparkle', 20)}Filled the empty days`);
        }
      });

      // A tapped card goes to the day whose + was pressed first.
      root.addEventListener('click', (e) => {
        const miniBtn = e.target.closest('.mini');
        if (miniBtn && root.dataset.pendingDay) {
          addToPlan(viewing, root.dataset.pendingDay, miniBtn.dataset.id);
          delete root.dataset.pendingDay;
          rerender();
        }
      }, true);

      // Drag and drop.
      root.addEventListener('dragstart', (e) => {
        const src = e.target.closest('.mini, .planned');
        if (!src) return;
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('text/plain', JSON.stringify({ id: src.dataset.id, fromDay: src.dataset.fromDay || null }));
        root.classList.add('holding');
      });
      root.addEventListener('dragend', () => { root.classList.remove('holding'); $$('.day', root).forEach((d) => d.classList.remove('is-over')); });
      root.addEventListener('dragover', (e) => {
        const dayEl = e.target.closest('.day');
        if (!dayEl) return;
        e.preventDefault();
        $$('.day', root).forEach((d) => d.classList.toggle('is-over', d === dayEl));
      });
      root.addEventListener('drop', (e) => {
        const dayEl = e.target.closest('.day');
        if (!dayEl) return;
        e.preventDefault();
        let data = null;
        try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch {}
        if (!data || !recipeById(data.id)) return;
        if (data.fromDay && data.fromDay !== dayEl.dataset.day) removeFromPlan(viewing, data.fromDay, data.id);
        addToPlan(viewing, dayEl.dataset.day, data.id);
        rerender();
      });
    },
  };
}

/* ------------------------------------------------------------------ shopping list */

export function listView({ rerender }) {
  const planned = plannedRecipes(viewing);
  const rows = mergeIngredients(planned.map((p) => ({ recipe: p.recipe })));
  const extras = state.shopping.extras || [];
  const checked = state.shopping.checked || {};

  const groups = AISLES.map((a) => ({ aisle: a, rows: rows.filter((r) => (AISLES.includes(r.aisle) ? r.aisle : 'other') === a) })).filter((g) => g.rows.length);
  const left = rows.filter((r) => !checked[r.key]).length + extras.filter((x) => !x.done).length;

  const row = (r) => `<li class="${checked[r.key] ? 'is-done' : ''}"><label>
      <input type="checkbox" data-key="${esc(r.key)}" ${checked[r.key] ? 'checked' : ''}>
      <span class="tick" aria-hidden="true"></span>
      <span class="li-art">${icon(hasIcon(r.icon, 'INGREDIENTS') ? r.icon : 'spice-jar', { size: 34, set: 'INGREDIENTS' })}</span>
      <span class="li-text"><span class="li-main"><b>${esc(r.item)}</b>${r.amount ? `<span class="amt">${esc(r.amount)}</span>` : ''}</span><small>${esc(r.from.join(', '))}</small></span>
    </label></li>`;

  const meals = planned.length
    ? `<ul class="meals">${planned.map((p) => `<li><a href="#/recipe/${esc(p.recipe.id)}">${dishArt(p.recipe, 46)}<span><small class="typed">${DAY_NAMES[p.day]}</small>${esc(p.recipe.title)}</span></a></li>`).join('')}</ul>`
    : '';

  const body = rows.length || extras.length
    ? `${groups
        .map((g) => `<section class="aisle"><h2>${icon(hasIcon(AISLE_ICON[g.aisle], 'INGREDIENTS') ? AISLE_ICON[g.aisle] : 'sack', { size: 30, set: 'INGREDIENTS' })}<span class="display">${AISLE_LABEL[g.aisle]}</span></h2><ul class="shop">${g.rows.map(row).join('')}</ul></section>`)
        .join('')}
      ${extras.length ? `<section class="aisle"><h2>${ui('note', 26)}<span class="display">Also</span></h2><ul class="shop">${extras
        .map((x) => `<li class="${x.done ? 'is-done' : ''}"><label><input type="checkbox" data-extra="${esc(x.id)}" ${x.done ? 'checked' : ''}><span class="tick" aria-hidden="true"></span><span class="li-art">${icon(hasIcon(x.icon, 'INGREDIENTS') ? x.icon : 'jar', { size: 34, set: 'INGREDIENTS' })}</span><span class="li-text"><b>${esc(x.text)}</b></span></label><button type="button" class="round quiet" data-act="del-extra" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.text)}">${ui('close', 14)}</button></li>`)
        .join('')}</ul></section>` : ''}`
    : emptyState({ art: 'empty-basket', title: 'Nothing to buy yet', body: 'Plan a few meals and the list writes itself.', action: `<a class="btn btn-primary" href="#/week">${ui('calendar', 20)}Plan the week</a>` });

  const html = `<div class="list-wrap">
    <aside class="list-side">
      <h1 class="display">Shopping list</h1>
      <p class="typed">${planned.length ? `${planned.length === 1 ? '1 meal' : `${planned.length} meals`} planned for ${weekLabel(viewing).toLowerCase()}.` : 'No meals planned for this week yet.'}</p>
      ${meals}
      <div class="list-tools">
        <button type="button" class="btn" data-act="print">${ui('print', 20)}Print</button>
        <button type="button" class="btn" data-act="copy">${ui('copy', 20)}Copy as text</button>
        ${Object.keys(checked).length || extras.some((x) => x.done) ? `<button type="button" class="btn" data-act="uncheck">${ui('undo', 20)}Untick everything</button>` : ''}
      </div>
    </aside>
    <div class="notepad">
      <div class="notepad-top" aria-hidden="true"></div>
      <p class="tally hand">${rows.length || extras.length ? (left ? `${left} to get` : 'All done. Go cook.') : ''}</p>
      ${body}
      <form class="add-extra" data-form="extra" autocomplete="off">
        <span class="li-art" id="extra-art">${icon('jar', { size: 34, set: 'INGREDIENTS' })}</span>
        <input name="text" placeholder="Add something else" aria-label="Add something else to the list" maxlength="60">
        <button class="round" aria-label="Add to the list">${ui('add', 18)}</button>
      </form>
    </div>
  </div>`;

  return {
    html,
    cls: 'view-list',
    title: 'Shopping list',
    mount(root) {
      root.addEventListener('change', (e) => {
        const cb = e.target;
        if (cb.dataset.key) update((s) => { if (cb.checked) s.shopping.checked[cb.dataset.key] = true; else delete s.shopping.checked[cb.dataset.key]; });
        else if (cb.dataset.extra) update((s) => { const x = s.shopping.extras.find((y) => y.id === cb.dataset.extra); if (x) x.done = cb.checked; });
        else return;
        rerender();
      });
      root.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.dataset.act === 'print') window.print();
        if (t.dataset.act === 'uncheck') { update((s) => { s.shopping.checked = {}; s.shopping.extras.forEach((x) => (x.done = false)); }); rerender(); }
        if (t.dataset.act === 'del-extra') { update((s) => (s.shopping.extras = s.shopping.extras.filter((x) => x.id !== t.dataset.id))); rerender(); }
        if (t.dataset.act === 'copy') {
          const lines = [];
          for (const g of groups) {
            lines.push(AISLE_LABEL[g.aisle].toUpperCase());
            for (const r of g.rows) lines.push(`[${checked[r.key] ? 'x' : ' '}] ${r.item}${r.amount ? ` (${r.amount})` : ''}`);
            lines.push('');
          }
          if (extras.length) { lines.push('ALSO'); for (const x of extras) lines.push(`[${x.done ? 'x' : ' '}] ${x.text}`); }
          const ok = await copyText(lines.join('\n').trim());
          toast(ok ? `${ui('check', 20)}List copied` : 'Could not copy the list');
        }
      });
      const form = $('[data-form=extra]', root);
      const input = form.elements.text;
      input.addEventListener('input', () => {
        const name = matchIngredient(input.value);
        $('#extra-art', root).innerHTML = icon(name || 'jar', { size: 34, set: 'INGREDIENTS' });
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        update((s) => s.shopping.extras.push({ id: uid('x'), text, icon: matchIngredient(text) || 'jar', done: false }));
        rerender();
        requestAnimationFrame(() => $('[data-form=extra] input', document)?.focus());
      });
    },
  };
}
