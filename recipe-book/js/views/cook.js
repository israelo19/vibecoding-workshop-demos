// Cook mode: one step at a time, big enough to read from across the kitchen.
import { icon, hasIcon } from '../../icons/index.js';
import { esc, $, $$ } from '../dom.js';
import { recipeById, memberById } from '../store.js';
import { pluralUnit } from '../qty.js';
import { ui, portrait, dishArt, emptyState } from './parts.js';

export function cookView({ params, go }) {
  const r = recipeById(params[0]);
  if (!r) return { html: emptyState({ art: 'empty-box', title: 'That card is missing', body: 'It may have been taken out of the book.', action: `<a class="btn btn-primary" href="#/book">Back to the book</a>` }) };
  const member = memberById(r.from);
  const steps = r.steps || [];
  let i = 0;
  let wake = null;

  const stepHtml = () => {
    if (i >= steps.length) {
      return `<div class="cook-done">${dishArt(r, 210)}<h2 class="display">That's it. Call everyone to the table.</h2>${r.secret ? `<p class="hand">${member ? `${esc(member.name)} says: ` : ''}${esc(r.secret)}</p>` : ''}<a class="btn btn-primary btn-big" href="#/recipe/${esc(r.id)}">${ui('check', 22)}Done cooking</a></div>`;
    }
    return `<p class="cook-count typed">Step ${i + 1} of ${steps.length}</p><p class="cook-step display">${esc(steps[i])}</p>`;
  };

  const html = `<div class="cook">
    <header class="cook-head">
      <a class="btn" href="#/recipe/${esc(r.id)}">${ui('close', 20)}Stop cooking</a>
      <h1 class="display">${esc(r.title)}</h1>
      ${member ? `<span class="cook-from">${portrait(member, 44)}<span class="hand">${esc(member.name)}</span></span>` : ''}
    </header>
    <div class="cook-body">
      <aside class="cook-need">
        <h2 class="display">On the counter</h2>
        <ul class="ingredients">${(r.ingredients || [])
          .map((ing, k) => `<li><label><input type="checkbox" data-ing="${k}"><span class="ing-art">${icon(hasIcon(ing.icon, 'INGREDIENTS') ? ing.icon : 'spice-jar', { size: 38, set: 'INGREDIENTS' })}</span><span class="ing-text"><b>${esc([ing.qty, pluralUnit(ing.unit, ing.qty)].filter(Boolean).join(' '))}</b> ${esc(ing.item)}</span></label></li>`)
          .join('')}</ul>
      </aside>
      <main class="cook-main">
        <div class="cook-card" id="cook-card" aria-live="polite">${stepHtml()}</div>
        <div class="cook-dots" id="cook-dots">${steps.map((_, k) => `<i class="${k === 0 ? 'is-on' : ''}"></i>`).join('')}</div>
        <div class="cook-nav">
          <button type="button" class="btn btn-big" data-act="prev" disabled>${ui('back', 22)}Back</button>
          <button type="button" class="btn btn-primary btn-big" data-act="next">Next${ui('forward', 22)}</button>
        </div>
      </main>
    </div>
  </div>`;

  return {
    html,
    cls: 'view-cook',
    title: `Cooking ${r.title}`,
    mount(root) {
      const draw = () => {
        const card = $('#cook-card', root);
        card.innerHTML = stepHtml();
        card.classList.remove('turn');
        void card.offsetWidth;
        card.classList.add('turn');
        $$('#cook-dots i', root).forEach((d, k) => { d.classList.toggle('is-on', k === i); d.classList.toggle('is-past', k < i); });
        $('[data-act=prev]', root).disabled = i === 0;
        const next = $('[data-act=next]', root);
        next.hidden = i >= steps.length;
        next.innerHTML = i === steps.length - 1 ? `Finish${ui('check', 22)}` : `Next${ui('forward', 22)}`;
      };
      const move = (by) => {
        const n = Math.max(0, Math.min(steps.length, i + by));
        if (n !== i) { i = n; draw(); }
      };
      root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        if (t.dataset.act === 'next') move(1);
        if (t.dataset.act === 'prev') move(-1);
      });
      const onKey = (e) => {
        if (e.target.matches('input, textarea')) return;
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); move(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
        if (e.key === 'Escape') go(`#/recipe/${r.id}`);
      };
      document.addEventListener('keydown', onKey);
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {});
      return () => {
        document.removeEventListener('keydown', onKey);
        if (wake) wake.release().catch(() => {});
      };
    },
  };
}
