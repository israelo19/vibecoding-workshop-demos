// Pieces shared by several views: portraits, recipe clippings, the open-book spread.
import { icon, artSvg, hasIcon } from '../../icons/index.js';
import { esc, seed, minutesLabel } from '../dom.js';
import { state, memberById, RELATION_PORTRAIT } from '../store.js';
import { currentTheme } from '../theme.js';

/** A small working glyph (always flat, never grainy). */
export const ui = (name, size = 20) => icon(name, { size, set: 'UI', flat: true });

export function portrait(member, size = 40) {
  const wanted = member?.portrait || RELATION_PORTRAIT[member?.relation] || 'everyone';
  const name = hasIcon(wanted, 'PEOPLE') ? wanted : 'everyone';
  const style = member ? `--skin:${member.skin || '#C68642'};--hair:${member.hair || '#2B2A33'}` : '';
  return `<span class="portrait" style="${style}">${icon(name, { size, set: 'PEOPLE' })}</span>`;
}

export function dishArt(recipe, size = 104) {
  return icon(recipe.dish || 'stew-bowl', { size, set: 'DISHES' });
}

export function emblem(size = 160, theme = currentTheme()) {
  if (theme && theme.emblem) return artSvg(theme.emblem, { vw: 160, vh: 160, width: size, height: size, cls: 'emblem' });
  if (hasIcon('recipe-tin', 'DECOR')) return icon('recipe-tin', { height: size * 0.8, set: 'DECOR', cls: 'emblem' });
  return icon('pot', { size, set: 'KITCHEN', cls: 'emblem' });
}

/** The country's small ornamental stamp, used as a divider flourish. */
export function motif(size = 34, theme = currentTheme()) {
  if (!theme || !theme.motif) return '';
  return artSvg(theme.motif, { vw: 64, vh: 64, width: size, height: size, cls: 'motif' });
}

export function ornament(size = 34) {
  const m = motif(size);
  return `<div class="ornament" aria-hidden="true"><i></i>${m}${m ? '<i></i>' : ''}</div>`;
}

export function firstName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '';
}

export function totalTime(r) {
  return (Number(r.prep) || 0) + (Number(r.cook) || 0);
}

/** A recipe as a clipping pasted on the page. */
export function recipeCard(r, { size = 104 } = {}) {
  const m = memberById(r.from);
  const tilt = (seed(r.id) * 3 - 1.5).toFixed(2);
  const tapeX = Math.round(28 + seed(r.id, 3) * 44);
  const tapeR = (seed(r.id, 5) * 10 - 5).toFixed(1);
  const total = totalTime(r);
  return `<a class="clipping" href="#/recipe/${esc(r.id)}" style="--tilt:${tilt}deg;--tape-x:${tapeX}%;--tape-r:${tapeR}deg" data-id="${esc(r.id)}">
    <span class="tape" aria-hidden="true"></span>
    ${r.favorite ? `<span class="clipping-heart" title="A family favorite">${ui('heart-filled', 24)}</span>` : ''}
    <span class="clipping-art">${dishArt(r, size)}</span>
    <span class="clipping-title">${esc(r.title)}</span>
    <span class="clipping-from">${m ? `${portrait(m, 28)}<span class="hand">${esc(m.name)}</span>` : '<span class="hand">from our kitchen</span>'}</span>
    <span class="clipping-meta">${total ? `<span>${ui('clock', 16)}${minutesLabel(total)}</span>` : ''}${r.servings ? `<span>${ui('servings', 16)}${esc(r.servings)}</span>` : ''}</span>
  </a>`;
}

/** "Nonna Rosa" → two short lines, so every tab reads at a glance and nothing is clipped mid-word. */
function tabLabel(name) {
  const words = String(name || '').trim().split(/\s+/);
  if (words.length < 2) return `<span>${esc(words[0] || '')}</span>`;
  return `<span>${esc(words[0])}</span><span>${esc(words.slice(1).join(' '))}</span>`;
}

/** The tab dividers down the right edge: everyone, then each person. */
export function tabsHtml(activeId = 'all') {
  const items = [
    { id: 'all', label: 'Everyone', art: hasIcon('everyone', 'PEOPLE') ? portrait(state.members[0] ? { ...state.members[0], portrait: 'everyone' } : { portrait: 'everyone' }, 38) : icon('book', { size: 38, set: 'UI' }), href: '#/book' },
    ...state.members.map((m) => ({ id: m.id, label: m.name, art: portrait(m, 38), href: `#/book/${m.id}` })),
  ];
  return `<nav class="tabs" aria-label="Whose recipes">${items
    .map(
      (t, i) =>
        `<a class="tab tab-${i % 3}${t.id === activeId ? ' is-on' : ''}" href="${esc(t.href)}" ${t.id === activeId ? 'aria-current="page"' : ''}>${t.art}<span class="tab-name">${tabLabel(t.label)}</span></a>`
    )
    .join('')}</nav>`;
}

/** Two pages joined by a comb binding. */
export function spread({ left, right, tabs = '', cls = '' }) {
  return `<div class="spread ${cls}">
    <section class="page page-left"><div class="page-scroll">${left}</div></section>
    <div class="comb" aria-hidden="true"></div>
    <section class="page page-right"><div class="page-scroll">${right}</div></section>
    ${tabs}
  </div>`;
}

export function emptyState({ art, title, body, action = '' }) {
  const pic = hasIcon(art, 'DECOR') ? icon(art, { height: 150, set: 'DECOR' }) : '';
  return `<div class="empty">${pic}<h3 class="display">${esc(title)}</h3><p>${esc(body)}</p>${action}</div>`;
}

/** A sprinkle of the country's staple ingredients, for the quiet corners of a page. */
export function scatter(names = currentTheme().staples || [], { size = 44, max = 8 } = {}) {
  const list = names.filter((n) => hasIcon(n, 'INGREDIENTS')).slice(0, max);
  if (!list.length) return '';
  return `<div class="scatter" aria-hidden="true">${list
    .map((n, i) => `<span style="--r:${(seed(n, i) * 24 - 12).toFixed(1)}deg">${icon(n, { size, set: 'INGREDIENTS' })}</span>`)
    .join('')}</div>`;
}
