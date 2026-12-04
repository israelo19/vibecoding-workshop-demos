// Our family: who is in the book, where we're from, and keeping the book safe.
import { icon, artSvg } from '../../icons/index.js';
import { esc, $, toast, openSlip, download } from '../dom.js';
import { state, update, recipesFrom, useSampleFamily, loadFamily, resetBook, replaceState, RELATION_LABEL, bookTitle } from '../store.js';
import { applyTheme, countryList, currentTheme, swatchStyle, clothStyle } from '../theme.js';
import { ui, portrait, spread, tabsHtml, emblem } from './parts.js';
import { newPerson } from './editor.js';

export function familyView({ go, rerender }) {
  const theme = currentTheme();
  const picker = `<div class="country-grid" role="radiogroup" aria-label="Where your family is from">${countryList()
    .map(
      (c) => `<button type="button" class="country${c.code === state.book.country ? ' is-on' : ''}" role="radio" aria-checked="${c.code === state.book.country}" data-act="pick-country" data-code="${c.code}" style="${swatchStyle(c)}">
        <span class="country-swatch" style="${clothStyle(c)}"><span class="country-emblem">${c.emblem ? artSvg(c.emblem, { vw: 160, vh: 160, width: 46, height: 46 }) : icon('pot', { size: 34, set: 'KITCHEN' })}</span></span>
        <span class="country-name">${esc(c.code === 'XX' ? 'Anywhere' : c.name)}</span>
      </button>`
    )
    .join('')}</div>`;

  const left = `
    <header class="book-head">
      <div class="book-emblem">${emblem(128, theme)}</div>
      <div>
        <label class="field title-field">
          <span class="typed">This is the cookbook of the</span>
          <span class="field-line"><input class="display in-family" name="family" value="${esc(state.book.familyName)}" placeholder="family name" maxlength="28" aria-label="Family name"><span class="display">family</span></span>
        </label>
      </div>
    </header>
    <div class="field">
      <span class="field-q display">Where we're from</span>
      <p class="typed hint">The book dresses itself to match: its colours, its tablecloth, its pictures and the tune on the radio.</p>
      ${picker}
    </div>
    <div class="field keep">
      <span class="field-q display">Keeping the book safe</span>
      <p class="typed hint">Everything is stored in this browser. Save a copy now and then.</p>
      <div class="slip-actions row">
        <button type="button" class="btn" data-act="backup">${ui('download', 20)}Save a copy</button>
        <label class="btn">${ui('import', 20)}Open a copy<input type="file" accept="application/json,.json" hidden data-act="restore"></label>
        <button type="button" class="btn" data-act="samples">${ui('book', 20)}Add the sample family</button>
        <button type="button" class="btn btn-danger" data-act="reset">${ui('delete', 20)}Start over</button>
      </div>
    </div>`;

  const right = `
    <h2 class="display">Who is in the book</h2>
    <div class="people">
      ${state.members
        .map((m) => {
          const n = recipesFrom(m.id).length;
          return `<article class="person">
            <a class="person-photo" href="#/book/${esc(m.id)}" aria-label="${esc(m.name)}'s recipes">${portrait(m, 104)}</a>
            <h3 class="hand">${esc(m.name)}</h3>
            <p class="typed">${RELATION_LABEL[m.relation] || ''}${n ? `, ${n === 1 ? '1 recipe' : `${n} recipes`}` : ''}</p>
            <button type="button" class="btn small" data-act="edit-person" data-id="${esc(m.id)}">${ui('edit', 16)}Change</button>
          </article>`;
        })
        .join('')}
      <button type="button" class="person person-add" data-act="add-person">${ui('add', 40)}<span class="hand">Someone new</span></button>
    </div>`;

  return {
    html: spread({ left, right, tabs: tabsHtml('none'), cls: 'spread-family' }),
    cls: 'view-family',
    title: 'Our family',
    mount(root) {
      const nameInput = $('.in-family', root);
      nameInput.addEventListener('change', () => {
        update((s) => (s.book.familyName = nameInput.value.trim()));
        document.title = `${bookTitle()} | Passed Down`;
      });
      root.addEventListener('change', (e) => {
        if (e.target.dataset.act !== 'restore') return;
        const file = e.target.files[0];
        if (!file) return;
        file.text().then((txt) => {
          try {
            const data = JSON.parse(txt);
            if (!data || !Array.isArray(data.recipes) || !data.book) throw new Error('not a book');
            replaceState({ ...data, book: { ...data.book, onboarded: true } });
            applyTheme(state.book.country);
            toast(`${ui('check', 20)}The book is open`);
            go('#/book');
          } catch {
            toast("That file isn't a saved book");
          }
        });
      });
      root.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        const act = t.dataset.act;
        if (act === 'pick-country') {
          const code = t.dataset.code;
          const wasSample = state.book.sample;
          update((s) => (s.book.country = code));
          applyTheme(code);
          if (wasSample) {
            // Still the untouched sample book: bring in that country's sample family too.
            await useSampleFamily(code);
            toast(`${ui('sparkle', 20)}Now showing the ${esc(state.book.familyName)} family's sample book`);
          }
          rerender();
        }
        if (act === 'add-person') newPerson(() => rerender());
        if (act === 'edit-person') newPerson(() => rerender(), state.members.find((m) => m.id === t.dataset.id));
        if (act === 'backup') {
          download(`${(state.book.familyName || 'family').toLowerCase().replace(/[^\w]+/g, '-')}-cookbook.json`, JSON.stringify(state, null, 2));
          toast(`${ui('check', 20)}A copy was saved to your downloads`);
        }
        if (act === 'samples') {
          const fam = await loadFamily(state.book.country);
          if (!fam) return;
          const { el, close } = openSlip(`<h2 class="display">Add the ${esc(fam.family.name)} family?</h2><p class="typed">Their ${fam.recipes.length} sample recipes and ${fam.members.length} family members will be added alongside what is already in the book.</p><div class="slip-actions row"><button class="btn btn-primary" data-act="yes">${ui('check', 20)}Add them</button><button class="btn" data-close>Not now</button></div>`);
          el.addEventListener('click', (ev) => {
            if (!ev.target.closest('[data-act=yes]')) return;
            update((s) => {
              for (const m of fam.members) if (!s.members.some((x) => x.id === m.id)) s.members.push({ ...m });
              for (const r of fam.recipes) if (!s.recipes.some((x) => x.id === r.id)) s.recipes.push({ ...JSON.parse(JSON.stringify(r)), createdAt: Date.now() });
            });
            close();
            rerender();
          });
        }
        if (act === 'reset') {
          const { el, close } = openSlip(`<h2 class="display">Start over?</h2><p class="typed">Every recipe, person and plan in this book will be erased from this browser. Save a copy first if you might want it back.</p><div class="slip-actions row"><button class="btn btn-danger" data-act="yes">${ui('delete', 20)}Erase the book</button><button class="btn" data-close>Keep the book</button></div>`);
          el.addEventListener('click', (ev) => {
            if (!ev.target.closest('[data-act=yes]')) return;
            resetBook();
            applyTheme('XX');
            close();
            go('#/cover');
          });
        }
      });
    },
  };
}
