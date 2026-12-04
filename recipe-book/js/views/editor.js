// Writing a new card (or correcting an old one).
import { icon, hasIcon, matchIngredient, sets } from '../../icons/index.js';
import { esc, $, $$, toast, openSlip } from '../dom.js';
import { state, update, memberById, recipeById, uid, COURSES, COURSE_LABEL, RELATIONS, RELATION_LABEL, RELATION_PORTRAIT, SKINS, HAIRS } from '../store.js';
import { ui, portrait, spread, tabsHtml } from './parts.js';

const UNITS = ['', 'cup', 'cups', 'tbsp', 'tsp', 'lb', 'oz', 'g', 'kg', 'ml', 'l', 'clove', 'cloves', 'can', 'bunch', 'sprig', 'sprigs', 'pinch', 'piece', 'slice', 'stick', 'head'];

function guessAisle(iconName) {
  return sets.INGREDIENTS[iconName]?.aisle || 'pantry';
}

function blankRecipe(fromId) {
  return {
    id: null,
    title: '',
    from: fromId || state.members[0]?.id || null,
    course: 'main',
    dish: 'stew-bowl',
    since: '',
    story: '',
    servings: 4,
    prep: 15,
    cook: 30,
    ingredients: [{ qty: '', unit: '', item: '', icon: '', aisle: 'pantry' }, { qty: '', unit: '', item: '', icon: '', aisle: 'pantry' }, { qty: '', unit: '', item: '', icon: '', aisle: 'pantry' }],
    steps: ['', ''],
    secret: '',
    tags: [],
    favorite: false,
  };
}

function ingRow(ing, i) {
  const pic = hasIcon(ing.icon, 'INGREDIENTS') ? ing.icon : 'spice-jar';
  return `<li class="ing-row" data-i="${i}">
    <span class="ing-art" data-icon="${esc(ing.icon || '')}">${icon(pic, { size: 36, set: 'INGREDIENTS' })}</span>
    <input class="in-qty" value="${esc(ing.qty)}" placeholder="1 1/2" aria-label="How much">
    <input class="in-unit" value="${esc(ing.unit)}" placeholder="cups" list="units" aria-label="Unit">
    <input class="in-item" value="${esc(ing.item)}" placeholder="what goes in" aria-label="Ingredient">
    <button type="button" class="round quiet" data-act="del-ing" aria-label="Remove this ingredient">${ui('close', 16)}</button>
  </li>`;
}

function stepRow(text, i) {
  return `<li class="step-row" data-i="${i}">
    <textarea rows="2" placeholder="${i === 0 ? 'First…' : 'Then…'}" aria-label="Step ${i + 1}">${esc(text)}</textarea>
    <button type="button" class="round quiet" data-act="del-step" aria-label="Remove this step">${ui('close', 16)}</button>
  </li>`;
}

function fromPicker(selected) {
  return `<div class="from-pick" role="radiogroup" aria-label="Who it came from">
    ${state.members
      .map((m) => `<button type="button" class="who${m.id === selected ? ' is-on' : ''}" role="radio" aria-checked="${m.id === selected}" data-act="who" data-id="${esc(m.id)}">${portrait(m, 54)}<span class="hand">${esc(m.name)}</span></button>`)
      .join('')}
    <button type="button" class="who who-new" data-act="new-who">${ui('add', 28)}<span class="hand">Someone new</span></button>
  </div>`;
}

function dishPicker(selected) {
  const names = Object.keys(sets.DISHES);
  if (!names.length) return '';
  return `<div class="dish-pick" role="radiogroup" aria-label="Picture for the card">${names
    .map((n) => `<button type="button" class="dish${n === selected ? ' is-on' : ''}" role="radio" aria-checked="${n === selected}" data-act="dish" data-dish="${n}" title="${esc(n.replace(/-/g, ' '))}">${icon(n, { size: 52, set: 'DISHES' })}</button>`)
    .join('')}</div>`;
}

export function editorView({ params, query, go }) {
  const editing = params[0] && params[0] !== 'new' ? recipeById(params[0]) : null;
  const draft = editing ? JSON.parse(JSON.stringify(editing)) : blankRecipe(query.get('from'));
  if (!draft.ingredients?.length) draft.ingredients = blankRecipe().ingredients;
  if (!draft.steps?.length) draft.steps = [''];

  const left = `
    <a class="back" href="${editing ? `#/recipe/${esc(editing.id)}` : '#/book'}">${ui('back', 18)}${editing ? 'Back to the card' : 'Back to the book'}</a>
    <label class="field title-field">
      <span class="field-q display">${editing ? 'Fix this card' : 'What is it called?'}</span>
      <input class="in-title display" name="title" value="${esc(draft.title)}" placeholder="Sunday stew" maxlength="60" required>
    </label>
    <div class="field">
      <span class="field-q display">Who did it come from?</span>
      <div id="from-pick">${fromPicker(draft.from)}</div>
    </div>
    <div class="field">
      <span class="field-q display">What kind of dish?</span>
      <div class="chips" role="radiogroup" aria-label="Kind of dish">${COURSES.map((c) => `<button type="button" class="chip${draft.course === c ? ' is-on' : ''}" role="radio" aria-checked="${draft.course === c}" data-act="course" data-course="${c}">${icon(c, { size: 34, set: 'COURSES' })}<span>${COURSE_LABEL[c]}</span></button>`).join('')}</div>
    </div>
    <div class="field">
      <span class="field-q display">Pick its picture</span>
      ${dishPicker(draft.dish)}
    </div>
    <div class="field numbers">
      <label><span class="typed">Serves</span><input type="number" name="servings" min="1" max="60" value="${esc(draft.servings)}"></label>
      <label><span class="typed">Getting ready, min</span><input type="number" name="prep" min="0" max="999" value="${esc(draft.prep)}"></label>
      <label><span class="typed">On the heat, min</span><input type="number" name="cook" min="0" max="999" value="${esc(draft.cook)}"></label>
      <label><span class="typed">In the family since</span><input type="number" name="since" min="1800" max="2100" placeholder="1974" value="${esc(draft.since ?? '')}"></label>
    </div>
    <label class="field">
      <span class="field-q display">The story</span>
      <textarea name="story" rows="3" class="ruled" placeholder="When did they make it? Who was at the table?">${esc(draft.story)}</textarea>
    </label>`;

  const right = `
    <section class="need">
      <h2 class="display">What you need</h2>
      <ul class="ing-rows" id="ings">${draft.ingredients.map(ingRow).join('')}</ul>
      <button type="button" class="btn" data-act="add-ing">${ui('add', 18)}Another ingredient</button>
      <datalist id="units">${UNITS.filter(Boolean).map((u) => `<option value="${u}">`).join('')}</datalist>
    </section>
    <section class="do">
      <h2 class="display">What you do</h2>
      <ol class="step-rows" id="steps">${draft.steps.map(stepRow).join('')}</ol>
      <button type="button" class="btn" data-act="add-step">${ui('add', 18)}Another step</button>
    </section>
    <label class="field">
      <span class="field-q display">The secret</span>
      <textarea name="secret" rows="2" class="ruled hand" placeholder="The thing they only told you once">${esc(draft.secret)}</textarea>
    </label>
    <label class="field">
      <span class="typed">Tags, separated by commas</span>
      <input name="tags" value="${esc((draft.tags || []).join(', '))}" placeholder="sunday, party">
    </label>
    <div class="editor-actions">
      <button type="submit" class="btn btn-primary btn-big">${ui('check', 22)}${editing ? 'Save the card' : 'Put it in the book'}</button>
      ${editing ? `<button type="button" class="btn btn-danger" data-act="delete">${ui('delete', 20)}Take it out of the book</button>` : ''}
    </div>`;

  return {
    html: `<form class="editor" novalidate>${spread({ left, right, tabs: tabsHtml(draft.from || 'all'), cls: 'spread-editor' })}</form>`,
    cls: 'view-editor',
    title: editing ? `Edit ${editing.title}` : 'A new card',
    mount(root) {
      const form = $('form.editor', root);

      // Read the ingredient + step rows back into the draft.
      const sync = () => {
        draft.ingredients = $$('.ing-row', form).map((row) => {
          const item = $('.in-item', row).value;
          const typed = matchIngredient(item);
          const iconName = typed || $('.ing-art', row).dataset.icon || '';
          return { qty: $('.in-qty', row).value.trim(), unit: $('.in-unit', row).value.trim(), item: item.trim(), icon: iconName || 'spice-jar', aisle: guessAisle(iconName) };
        });
        draft.steps = $$('.step-row textarea', form).map((t) => t.value);
        for (const name of ['title', 'story', 'secret']) draft[name] = form.elements[name].value;
        for (const name of ['servings', 'prep', 'cook']) draft[name] = Number(form.elements[name].value) || 0;
        draft.since = Number(form.elements.since.value) || '';
        draft.tags = form.elements.tags.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 6);
      };
      const redrawIngs = () => ($('#ings', form).innerHTML = draft.ingredients.map(ingRow).join(''));
      const redrawSteps = () => ($('#steps', form).innerHTML = draft.steps.map(stepRow).join(''));

      // The little drawing follows what you type.
      form.addEventListener('input', (e) => {
        if (!e.target.matches('.in-item')) return;
        const row = e.target.closest('.ing-row');
        const name = matchIngredient(e.target.value);
        const art = $('.ing-art', row);
        if (name && art.dataset.icon !== name) {
          art.dataset.icon = name;
          art.innerHTML = icon(name, { size: 36, set: 'INGREDIENTS' });
          art.classList.remove('pop');
          void art.offsetWidth;
          art.classList.add('pop');
        }
      });

      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('.in-item, .in-qty, .in-unit')) {
          e.preventDefault();
          const rows = $$('.ing-row', form);
          const idx = rows.indexOf(e.target.closest('.ing-row'));
          if (idx === rows.length - 1) {
            sync();
            draft.ingredients.push({ qty: '', unit: '', item: '', icon: '', aisle: 'pantry' });
            redrawIngs();
          }
          $$('.ing-row', form)[idx + 1]?.querySelector('.in-qty').focus();
        }
        if (e.key === 'Enter' && e.target.matches('.in-title')) e.preventDefault();
      });

      form.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        const act = t.dataset.act;
        if (act === 'who') {
          draft.from = t.dataset.id;
          $('#from-pick', form).innerHTML = fromPicker(draft.from);
        }
        if (act === 'new-who') newPerson((m) => { draft.from = m.id; $('#from-pick', form).innerHTML = fromPicker(draft.from); });
        if (act === 'course') {
          draft.course = t.dataset.course;
          $$('.chip[data-act=course]', form).forEach((b) => { const on = b.dataset.course === draft.course; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
        }
        if (act === 'dish') {
          draft.dish = t.dataset.dish;
          $$('.dish', form).forEach((b) => { const on = b.dataset.dish === draft.dish; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
        }
        if (act === 'add-ing') { sync(); draft.ingredients.push({ qty: '', unit: '', item: '', icon: '', aisle: 'pantry' }); redrawIngs(); $$('.ing-row', form).at(-1).querySelector('.in-qty').focus(); }
        if (act === 'del-ing') { sync(); draft.ingredients.splice(Number(t.closest('.ing-row').dataset.i), 1); if (!draft.ingredients.length) draft.ingredients.push({ qty: '', unit: '', item: '', icon: '', aisle: 'pantry' }); redrawIngs(); }
        if (act === 'add-step') { sync(); draft.steps.push(''); redrawSteps(); $$('.step-row textarea', form).at(-1).focus(); }
        if (act === 'del-step') { sync(); draft.steps.splice(Number(t.closest('.step-row').dataset.i), 1); if (!draft.steps.length) draft.steps.push(''); redrawSteps(); }
        if (act === 'delete') {
          const { el, close } = openSlip(`<h2 class="display">Take this card out?</h2><p class="typed">${esc(editing.title)} will be removed from the book and from the week's plan. This can't be undone.</p><div class="slip-actions row"><button class="btn btn-danger" data-act="yes">${ui('delete', 20)}Take it out</button><button class="btn" data-close>Keep it</button></div>`);
          el.addEventListener('click', (ev) => {
            if (!ev.target.closest('[data-act=yes]')) return;
            update((s) => { s.recipes = s.recipes.filter((x) => x.id !== editing.id); });
            close();
            toast('The card was taken out of the book');
            go('#/book');
          });
        }
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sync();
        const title = draft.title.trim();
        if (!title) {
          const input = form.elements.title;
          input.focus();
          input.classList.add('shake');
          setTimeout(() => input.classList.remove('shake'), 500);
          toast('Give the card a name first');
          return;
        }
        const clean = {
          ...draft,
          title,
          ingredients: draft.ingredients.filter((i) => i.item),
          steps: draft.steps.map((s) => s.trim()).filter(Boolean),
          story: draft.story.trim(),
          secret: draft.secret.trim(),
        };
        let id = editing?.id;
        update((s) => {
          if (editing) {
            const idx = s.recipes.findIndex((x) => x.id === editing.id);
            s.recipes[idx] = { ...clean, id: editing.id, createdAt: editing.createdAt, updatedAt: Date.now() };
          } else {
            id = uid('r');
            s.recipes.unshift({ ...clean, id, createdAt: Date.now() });
          }
          s.book.sample = false;
        });
        toast(`${ui('check', 20)}${editing ? 'Card saved' : 'In the book'}`);
        go(`#/recipe/${id}`);
      });
    },
  };
}

/** A slip for adding (or editing) a family member. Calls back with the saved member. */
export function newPerson(done, existing = null) {
  const m = existing ? { ...existing } : { id: null, name: '', relation: 'grandma', portrait: RELATION_PORTRAIT.grandma, skin: SKINS[3], hair: HAIRS[0] };
  const people = Object.keys(sets.PEOPLE).filter((n) => n !== 'everyone');
  const body = () => `
    <h2 class="display">${existing ? 'About them' : 'Someone new'}</h2>
    <div class="person-edit">
      <div class="person-preview" id="pp">${portrait(m, 132)}</div>
      <div class="person-fields">
        <label class="field"><span class="typed">What do you call them?</span><input name="name" value="${esc(m.name)}" placeholder="Grandma Ngozi" maxlength="30" autofocus></label>
        <div class="field"><span class="typed">They are your</span>
          <div class="chips small" role="radiogroup">${RELATIONS.map((r) => `<button type="button" class="chip${m.relation === r ? ' is-on' : ''}" role="radio" aria-checked="${m.relation === r}" data-rel="${r}"><span>${RELATION_LABEL[r]}</span></button>`).join('')}</div>
        </div>
      </div>
    </div>
    ${people.length ? `<div class="field"><span class="typed">Pick a portrait</span><div class="portrait-pick" style="--skin:${m.skin};--hair:${m.hair}">${people.map((p) => `<button type="button" class="pp${m.portrait === p ? ' is-on' : ''}" data-portrait="${p}" aria-pressed="${m.portrait === p}">${icon(p, { size: 52, set: 'PEOPLE' })}</button>`).join('')}</div></div>` : ''}
    <div class="field swatches"><span class="typed">Skin</span>${SKINS.map((c) => `<button type="button" class="sw${m.skin === c ? ' is-on' : ''}" data-skin="${c}" style="background:${c}" aria-label="Skin tone" aria-pressed="${m.skin === c}"></button>`).join('')}</div>
    <div class="field swatches"><span class="typed">Hair</span>${HAIRS.map((c) => `<button type="button" class="sw${m.hair === c ? ' is-on' : ''}" data-hair="${c}" style="background:${c}" aria-label="Hair colour" aria-pressed="${m.hair === c}"></button>`).join('')}</div>
    <div class="slip-actions row"><button class="btn btn-primary" data-act="save">${ui('check', 20)}${existing ? 'Save' : 'Add to the family'}</button><button class="btn" data-close>Never mind</button></div>`;
  const { el, close } = openSlip(body(), { cls: 'slip-person' });
  const keepName = () => { const i = $('input[name=name]', el); if (i) m.name = i.value; };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.rel) {
      keepName();
      const hadDefault = !existing && m.portrait === RELATION_PORTRAIT[m.relation];
      m.relation = b.dataset.rel;
      if (hadDefault) m.portrait = RELATION_PORTRAIT[m.relation];
    } else if (b.dataset.portrait) { keepName(); m.portrait = b.dataset.portrait; }
    else if (b.dataset.skin) { keepName(); m.skin = b.dataset.skin; }
    else if (b.dataset.hair) { keepName(); m.hair = b.dataset.hair; }
    else if (b.dataset.act === 'save') {
      keepName();
      const name = m.name.trim() || RELATION_LABEL[m.relation];
      let saved;
      update((s) => {
        if (existing) {
          saved = s.members.find((x) => x.id === existing.id);
          Object.assign(saved, { ...m, name });
        } else {
          saved = { ...m, id: uid('m'), name };
          s.members.push(saved);
        }
        s.book.sample = false;
      });
      close();
      done && done(saved);
      return;
    } else return;
    const scroll = $('.portrait-pick', el)?.scrollTop || 0;
    el.innerHTML = body();
    const pick = $('.portrait-pick', el);
    if (pick) pick.scrollTop = scroll;
  });
}
