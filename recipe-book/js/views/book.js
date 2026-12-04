// The cover, the open book (contents pages with family tabs) and a recipe spread.
import { icon, hasIcon, artSvg } from '../../icons/index.js';
import { esc, $, $$, toast, minutesLabel, openSlip, copyText, download, debounce, seed } from '../dom.js';
import {
  state, update, memberById, recipeById, recipesFrom, bookTitle, useSampleFamily, loadFamily,
  COURSES, COURSE_LABEL, RELATION_LABEL, DAYS, DAY_NAMES, weekKey, planFor, addToPlan, encodeCard, decodeCard, importCard, uid,
} from '../store.js';
import { applyTheme, countryList, currentTheme, swatchStyle, clothStyle } from '../theme.js';
import { scaleQty, pluralUnit } from '../qty.js';
import { ui, portrait, dishArt, emblem, recipeCard, tabsHtml, spread, emptyState, scatter, totalTime, ornament } from './parts.js';

/* ------------------------------------------------------------------ cover */

export function coverView({ go, rerender }) {
  const theme = currentTheme();
  const onboarded = state.book.onboarded;
  const familyName = state.book.familyName || '';

  const picker = `<div class="country-grid" role="radiogroup" aria-label="Where your family is from">${countryList()
    .map(
      (c) => `<button type="button" class="country${c.code === state.book.country ? ' is-on' : ''}" role="radio" aria-checked="${c.code === state.book.country}" data-act="pick-country" data-code="${c.code}" style="${swatchStyle(c)}">
        <span class="country-swatch" style="${clothStyle(c)}"><span class="country-emblem">${c.emblem ? artSvg(c.emblem, { vw: 160, vh: 160, width: 46, height: 46 }) : icon('pot', { size: 34, set: 'KITCHEN' })}</span></span>
        <span class="country-name">${esc(c.code === 'XX' ? 'Anywhere' : c.name)}</span>
      </button>`
    )
    .join('')}</div>`;

  const slip = onboarded
    ? `<div class="cover-slip">
        <p class="slip-lead">${state.recipes.length ? `${state.recipes.length === 1 ? '1 recipe' : `${state.recipes.length} recipes`}, handed down by ${state.members.length === 1 ? '1 person' : `${state.members.length} people`}.` : 'An empty book, ready for the first recipe.'}</p>
        <button class="btn btn-primary btn-big" data-act="open">${ui('book', 22)}Open the book</button>
        <a class="btn" href="#/family">${ui('globe', 20)}Change where we're from</a>
      </div>`
    : `<form class="cover-slip" data-form="onboard" autocomplete="off">
        <label class="field">
          <span class="field-q display">Whose kitchen is this?</span>
          <span class="field-line"><span class="typed">The</span><input name="family" maxlength="28" value="${esc(familyName)}" placeholder="family name" aria-label="Family name"><span class="typed">family</span></span>
        </label>
        <div class="field">
          <span class="field-q display">Where is your family from?</span>
          ${picker}
        </div>
        <div class="slip-actions">
          <button class="btn btn-primary btn-big" type="submit" data-sample="1">${ui('book', 22)}Open with a sample family's recipes</button>
          <button class="btn" type="submit" data-sample="0">${ui('edit', 20)}Start with an empty book</button>
        </div>
      </form>`;

  const html = `<div class="cover-wrap">
    <div class="cookbook" ${onboarded ? 'data-act="open" role="button" tabindex="0" aria-label="Open the book"' : ''}>
      <div class="cookbook-comb" aria-hidden="true"></div>
      <div class="cookbook-board">
        <div class="trim" aria-hidden="true"></div>
        <div class="cover-emblem">${emblem(210, theme)}</div>
        <h1 class="cover-title display" id="cover-title">${coverTitle(familyName)}</h1>
        <p class="cover-sub typed">Recipes handed down, and who they came from.</p>
        <div class="trim" aria-hidden="true"></div>
      </div>
    </div>
    ${slip}
  </div>`;

  return {
    html,
    cls: 'view-cover',
    mount(root) {
      const open = () => go('#/book');
      root.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.dataset.act === 'open') open();
        if (t.dataset.act === 'pick-country') {
          const code = t.dataset.code;
          update((s) => (s.book.country = code));
          applyTheme(code);
          // Keep what's typed; repaint the cover for the new country.
          const typed = $('input[name=family]', root)?.value ?? '';
          update((s) => (s.book.familyName = typed));
          rerender();
          const fam = await loadFamily(code);
          const input = $('input[name=family]', document);
          if (input && fam?.family?.name) input.placeholder = fam.family.name;
        }
      });
      root.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cookbook[data-act=open]')) open();
      });
      const form = $('[data-form=onboard]', root);
      if (form) {
        const input = $('input[name=family]', form);
        loadFamily(state.book.country).then((fam) => {
          if (fam?.family?.name && input.isConnected) input.placeholder = fam.family.name;
        });
        input.addEventListener('input', () => {
          $('#cover-title', root).innerHTML = coverTitle(input.value);
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const sample = e.submitter?.dataset.sample !== '0';
          const name = input.value.trim();
          update((s) => {
            s.book.familyName = name;
            s.book.onboarded = true;
          });
          if (sample) await useSampleFamily(state.book.country, { keepName: !!name });
          else update((s) => (s.book.sample = false));
          go('#/book');
        });
      }
    },
  };
}

function coverTitle(name) {
  const n = String(name || '').trim();
  return n ? `The ${esc(n)} family cookbook` : 'Our family cookbook';
}

/* ------------------------------------------------------------------ the open book */

const finder = { q: '', course: '', fav: false };

function matches(r, q) {
  if (!q) return true;
  const hay = [r.title, r.story, ...(r.tags || []), ...(r.ingredients || []).map((i) => i.item), memberById(r.from)?.name].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

function filtered(memberId) {
  let list = memberId ? recipesFrom(memberId) : [...state.recipes];
  if (finder.course) list = list.filter((r) => r.course === finder.course);
  if (finder.fav) list = list.filter((r) => r.favorite);
  if (finder.q) list = list.filter((r) => matches(r, finder.q));
  return list;
}

function finderHtml(pool) {
  const present = COURSES.filter((c) => pool.some((r) => r.course === c));
  return `<div class="finder">
    <label class="search">${ui('search', 20)}<input type="search" value="${esc(finder.q)}" placeholder="Find a recipe or an ingredient" aria-label="Find a recipe or an ingredient"></label>
    <div class="chips" role="group" aria-label="Kind of dish">
      ${present
        .map(
          (c) => `<button type="button" class="chip${finder.course === c ? ' is-on' : ''}" data-act="course" data-course="${c}" aria-pressed="${finder.course === c}">${icon(c, { size: 34, set: 'COURSES' })}<span>${COURSE_LABEL[c]}</span></button>`
        )
        .join('')}
      <button type="button" class="chip${finder.fav ? ' is-on' : ''}" data-act="fav" aria-pressed="${finder.fav}">${ui('heart-filled', 26)}<span>Favorites</span></button>
    </div>
  </div>`;
}

function cardsHtml(list, memberId) {
  if (!state.recipes.length) {
    return emptyState({
      art: 'empty-box',
      title: 'No recipes yet',
      body: 'Start with the one everybody asks for.',
      action: `<a class="btn btn-primary" href="#/edit/new">${ui('edit', 20)}Write the first card</a>`,
    });
  }
  if (!list.length) {
    const who = memberId ? memberById(memberId)?.name : null;
    return emptyState({
      art: 'empty-box',
      title: finder.q || finder.course || finder.fav ? 'Nothing matches' : `Nothing from ${who || 'them'} yet`,
      body: finder.q || finder.course || finder.fav ? 'Try fewer filters, or a different word.' : 'Write down the first thing they taught you to make.',
      action: finder.q || finder.course || finder.fav ? `<button class="btn" data-act="clear">Show everything</button>` : `<a class="btn btn-primary" href="#/edit/new${memberId ? `?from=${memberId}` : ''}">${ui('edit', 20)}Write a card</a>`,
    });
  }
  const blank = finder.q || finder.course || finder.fav ? '' : `<a class="clipping clipping-blank" href="#/edit/new${memberId ? `?from=${memberId}` : ''}" style="--tilt:1.2deg">${ui('edit', 34)}<span class="hand">Write a new card</span></a>`;
  return `<div class="clippings">${list.map((r) => recipeCard(r)).join('')}${blank}</div>`;
}

/** A sticky note on the contents page: what's planned for today. */
function tonightNote() {
  if (!state.recipes.length) return '';
  const today = DAYS[(new Date().getDay() + 6) % 7];
  const ids = planFor(weekKey())[today] || [];
  const planned = ids.map(recipeById).filter(Boolean);
  if (!planned.length) {
    return `<a class="sticky" href="#/week"><span class="tape" aria-hidden="true"></span><small class="typed">Tonight</small><span class="hand">Nothing planned yet. Pick something for the week?</span></a>`;
  }
  const r = planned[0];
  return `<a class="sticky" href="#/recipe/${esc(r.id)}"><span class="tape" aria-hidden="true"></span>${dishArt(r, 64)}<span><small class="typed">Tonight</small><span class="hand">${esc(r.title)}${planned.length > 1 ? `, and ${planned.length - 1} more` : ''}</span></span></a>`;
}

const kitchens = () => new Set(state.recipes.map((r) => r.from).filter(Boolean)).size;

export function bookView({ params, go }) {
  const memberId = params[0] && memberById(params[0]) ? params[0] : null;
  const member = memberId ? memberById(memberId) : null;
  const pool = memberId ? recipesFrom(memberId) : state.recipes;
  const list = filtered(memberId);

  const head = member
    ? `<header class="member-head">
        <div class="photo">${portrait(member, 148)}<i class="corner c1"></i><i class="corner c2"></i><i class="corner c3"></i><i class="corner c4"></i></div>
        <h1 class="display">${esc(member.name)}</h1>
        <p class="typed">${pool.length === 1 ? '1 recipe' : `${pool.length} recipes`} handed down</p>
      </header>`
    : `<header class="book-head">
        <div class="book-emblem">${emblem(128)}</div>
        <div>
          <h1 class="display">${esc(bookTitle())}</h1>
          <p class="typed">${state.recipes.length === 1 ? '1 recipe' : `${state.recipes.length} recipes`} from ${kitchens() === 1 ? '1 kitchen' : `${kitchens()} kitchens`}</p>
        </div>
      </header>`;

  const left = `${head}
    ${finderHtml(pool)}
    <a class="btn btn-primary btn-big write" href="#/edit/new${memberId ? `?from=${memberId}` : ''}">${ui('edit', 22)}Write a new card</a>
    ${memberId ? '' : tonightNote()}
    ${scatter()}`;

  const right = `<div id="cards">${cardsHtml(list, memberId)}</div>`;

  return {
    html: spread({ left, right, tabs: tabsHtml(memberId || 'all'), cls: 'spread-book' }),
    cls: 'view-book',
    mount(root) {
      const refresh = () => {
        $('#cards', root).innerHTML = cardsHtml(filtered(memberId), memberId);
        $$('.chip[data-act=course]', root).forEach((b) => {
          const on = b.dataset.course === finder.course;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', on);
        });
        const fav = $('.chip[data-act=fav]', root);
        if (fav) {
          fav.classList.toggle('is-on', finder.fav);
          fav.setAttribute('aria-pressed', finder.fav);
        }
      };
      const search = $('.search input', root);
      if (search) search.addEventListener('input', debounce(() => { finder.q = search.value.trim(); refresh(); }, 120));
      root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.dataset.act === 'course') finder.course = finder.course === t.dataset.course ? '' : t.dataset.course;
        if (t.dataset.act === 'fav') finder.fav = !finder.fav;
        if (t.dataset.act === 'clear') { finder.q = ''; finder.course = ''; finder.fav = false; if (search) search.value = ''; }
        refresh();
      });
    },
  };
}

/* ------------------------------------------------------------------ a recipe */

function ingredientRows(r, factor) {
  return `<ul class="ingredients">${(r.ingredients || [])
    .map((ing, i) => {
      const qty = scaleQty(ing.qty, factor);
      const unit = pluralUnit(ing.unit, qty);
      const pic = hasIcon(ing.icon, 'INGREDIENTS') ? ing.icon : 'spice-jar';
      return `<li><label><input type="checkbox" data-ing="${i}"><span class="ing-art">${icon(pic, { size: 40, set: 'INGREDIENTS' })}</span><span class="ing-text"><b>${esc([qty, unit].filter(Boolean).join(' '))}</b> ${esc(ing.item)}</span></label></li>`;
    })
    .join('')}</ul>`;
}

function stamp(year) {
  if (!year) return '';
  const ring = hasIcon('stamp-ring', 'DECOR') ? icon('stamp-ring', { size: 104, set: 'DECOR' }) : '<span class="stamp-fallback"></span>';
  return `<div class="stamp" title="In the family since ${esc(year)}">${ring}<span class="stamp-text"><small>in the family since</small><b>${esc(year)}</b></span></div>`;
}

export function recipeBody(r, { member, servings, readOnly = false }) {
  const factor = r.servings ? servings / r.servings : 1;
  const total = totalTime(r);
  const left = `
    ${readOnly ? '' : `<a class="back" href="#/book${member ? `/${member.id}` : ''}">${ui('back', 18)}Back to the book</a>`}
    <header class="recipe-head">
      <div class="recipe-art">${dishArt(r, 190)}${stamp(r.since)}</div>
      <h1 class="display">${esc(r.title)}</h1>
      <p class="recipe-from">${member ? `${portrait(member, 52)}<span><small class="typed">from the kitchen of</small><span class="hand">${esc(member.name)}</span></span>` : ''}</p>
    </header>
    ${r.story ? `<p class="story">${esc(r.story)}</p>` : ''}
    ${ornament(36)}
    <ul class="facts">
      ${r.prep ? `<li>${icon('cutting-board', { size: 44, set: 'KITCHEN' })}<span><b>${minutesLabel(r.prep)}</b>getting ready</span></li>` : ''}
      ${r.cook ? `<li>${icon('stove-flame', { size: 44, set: 'KITCHEN' })}<span><b>${minutesLabel(r.cook)}</b>on the heat</span></li>` : ''}
      ${total && r.prep && r.cook ? `<li>${icon('kitchen-timer', { size: 44, set: 'KITCHEN' })}<span><b>${minutesLabel(total)}</b>start to table</span></li>` : ''}
    </ul>
    ${(r.tags || []).length ? `<p class="labels">${r.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}
  `;

  const right = `
    ${readOnly ? '' : `<div class="actions">
      <button class="act${r.favorite ? ' is-on' : ''}" data-act="fav" aria-pressed="${!!r.favorite}">${ui(r.favorite ? 'heart-filled' : 'heart', 24)}<span>${r.favorite ? 'A favorite' : 'Favorite'}</span></button>
      <button class="act" data-act="plan">${ui('calendar', 24)}<span>Plan it</span></button>
      <a class="act act-main" href="#/cook/${esc(r.id)}">${ui('cook', 24)}<span>Cook it</span></a>
      <button class="act" data-act="share">${ui('share', 24)}<span>Share</span></button>
      <button class="act" data-act="print">${ui('print', 24)}<span>Print</span></button>
      <a class="act" href="#/edit/${esc(r.id)}">${ui('edit', 24)}<span>Edit</span></a>
    </div>`}
    <section class="need">
      <div class="section-head">
        <h2 class="display">What you need</h2>
        <div class="servings" role="group" aria-label="Servings">
          <button type="button" class="round" data-act="less" aria-label="Fewer servings">${ui('minus', 18)}</button>
          <span>${ui('servings', 22)}<b id="servings">${servings}</b></span>
          <button type="button" class="round" data-act="more" aria-label="More servings">${ui('add', 18)}</button>
        </div>
      </div>
      <div id="ingredients">${ingredientRows(r, factor)}</div>
    </section>
    <section class="do">
      <h2 class="display">What you do</h2>
      <ol class="steps">${(r.steps || []).map((s) => `<li><span>${esc(s)}</span></li>`).join('')}</ol>
    </section>
    ${r.secret ? `<aside class="secret"><span class="tape" aria-hidden="true"></span><small class="typed">${member ? `${esc(member.name)}'s secret` : 'The secret'}</small><p class="hand">${esc(r.secret)}</p></aside>` : ''}
  `;
  return { left, right };
}

export function recipeView({ params, go, rerender }) {
  const r = recipeById(params[0]);
  if (!r) return { html: spread({ left: emptyState({ art: 'empty-box', title: 'That card is missing', body: 'It may have been taken out of the book.', action: `<a class="btn btn-primary" href="#/book">Back to the book</a>` }), right: '' }) };
  const member = memberById(r.from);
  let servings = Number(r.servings) || 4;
  const body = recipeBody(r, { member, servings });

  return {
    html: spread({ ...body, tabs: tabsHtml(member?.id || 'all'), cls: 'spread-recipe' }),
    cls: 'view-recipe',
    title: r.title,
    mount(root) {
      const redraw = () => {
        $('#servings', root).textContent = servings;
        $('#ingredients', root).innerHTML = ingredientRows(r, r.servings ? servings / r.servings : 1);
      };
      root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        const act = t.dataset.act;
        if (act === 'less' && servings > 1) { servings -= 1; redraw(); }
        if (act === 'more' && servings < 60) { servings += 1; redraw(); }
        if (act === 'fav') {
          update(() => (r.favorite = !r.favorite));
          toast(r.favorite ? `${ui('heart-filled', 20)}Marked as a family favorite` : 'Taken off the favorites');
          rerender();
        }
        if (act === 'print') window.print();
        if (act === 'share') shareSlip(r);
        if (act === 'plan') planSlip(r);
      });
    },
  };
}

/* ------------------------------------------------------------------ plan + share slips */

function planSlip(r) {
  const key = weekKey();
  const today = (new Date().getDay() + 6) % 7;
  const { el, close } = openSlip(`
    <h2 class="display">Which day?</h2>
    <p class="typed">${esc(r.title)} goes on this week's plan.</p>
    <div class="day-pick">${DAYS.map((d, i) => `<button class="day-btn${i === today ? ' is-today' : ''}" data-day="${d}"><b>${DAY_NAMES[d].slice(0, 3)}</b>${i === today ? '<small>today</small>' : ''}</button>`).join('')}</div>
    <button class="btn" data-close>Not now</button>`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    addToPlan(key, b.dataset.day, r.id);
    close();
    toast(`${ui('calendar', 20)}On the plan for ${DAY_NAMES[b.dataset.day]}. <a href="#/week">See the week</a>`);
  });
}

export function shareSlip(r) {
  const link = `${location.origin}${location.pathname}#/card/${encodeCard(r)}`;
  const member = memberById(r.from);
  const pic = hasIcon('envelope', 'DECOR') ? icon('envelope', { height: 120, set: 'DECOR' }) : dishArt(r, 110);
  const { el } = openSlip(`
    <div class="share-art">${pic}</div>
    <h2 class="display">Send this card</h2>
    <p class="typed">Anyone who opens the link gets ${esc(r.title)}${member ? `, with ${esc(member.name)}'s name on it,` : ''} and can paste it into their own book.</p>
    <label class="link-row"><input readonly value="${esc(link)}" aria-label="Link to this card"><button class="btn btn-primary" data-act="copy">${ui('copy', 20)}Copy link</button></label>
    <div class="slip-actions row">
      ${navigator.share ? `<button class="btn" data-act="native">${ui('share', 20)}Share</button>` : ''}
      <button class="btn" data-act="print">${ui('print', 20)}Print the card</button>
      <button class="btn" data-act="file">${ui('download', 20)}Save as a file</button>
      <button class="btn" data-close>Done</button>
    </div>`, { cls: 'slip-share' });
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    if (t.dataset.act === 'copy') {
      const ok = await copyText(link);
      toast(ok ? `${ui('check', 20)}Link copied` : 'Select the link and copy it by hand');
      $('input', el).select();
    }
    if (t.dataset.act === 'native') navigator.share({ title: r.title, text: `${r.title}${member ? ` — from the kitchen of ${member.name}` : ''}`, url: link }).catch(() => {});
    if (t.dataset.act === 'print') window.print();
    if (t.dataset.act === 'file') download(`${r.title.replace(/[^\w]+/g, '-').toLowerCase()}.recipe.json`, JSON.stringify(decodeCard(encodeCard(r)), null, 2));
  });
}

/* ------------------------------------------------------------------ a card someone sent you */

export function sharedCardView({ params, go }) {
  const card = decodeCard(params[0] || '');
  if (!card) {
    return { html: spread({ left: emptyState({ art: 'envelope', title: "This card didn't arrive whole", body: 'Ask them to send the link again.', action: `<a class="btn btn-primary" href="#/">Open my book</a>` }), right: '' }), cls: 'view-recipe' };
  }
  const r = { ...card.recipe, id: card.recipe.id || uid('r') };
  const member = card.member || null;
  const servings = Number(r.servings) || 4;
  const body = recipeBody(r, { member, servings, readOnly: true });
  const banner = `<div class="arrived"><span>${hasIcon('envelope', 'DECOR') ? icon('envelope', { height: 64, set: 'DECOR' }) : ''}</span><p><b class="display">A card for you</b><span class="typed">${card.family ? `from the ${esc(card.family)} family cookbook` : 'from a family cookbook'}</span></p><button class="btn btn-primary" data-act="paste">${ui('book', 20)}Paste it into my book</button></div>`;
  return {
    html: spread({ left: banner + body.left, right: body.right, cls: 'spread-recipe' }),
    cls: 'view-recipe',
    title: r.title,
    mount(root) {
      root.addEventListener('click', (e) => {
        if (!e.target.closest('[data-act=paste]')) return;
        const id = importCard(card);
        toast(`${ui('check', 20)}Pasted into your book`);
        go(`#/recipe/${id}`);
      });
    },
  };
}
