// Popovers, modals, tooltips, the shortcut sheet and the whole-window file-drop veil.
import { h, isMac } from './util.mjs';
import { icon } from './icons.mjs';

const host = () => document.getElementById('overlays');

let openPop = null;
export function popover(anchor, build, { align = 'right' } = {}) {
  closePopover();
  const el = h('div.pop', { role: 'menu' });
  const close = () => closePopover();
  const kids = build(close);
  for (const k of [].concat(kids)) if (k) el.append(k);
  host().append(el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth, hh = el.offsetHeight;
  let left = align === 'right' ? r.right - w : r.left;
  left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
  let top = r.bottom + 6;
  if (top + hh > window.innerHeight - 8) { top = Math.max(8, r.top - hh - 6); el.style.transformOrigin = 'bottom right'; }
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closePopover(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePopover(); } };
  setTimeout(() => {
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
  }, 0);
  openPop = { el, off: () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); } };
  return close;
}
export function closePopover() {
  if (!openPop) return;
  openPop.off();
  openPop.el.remove();
  openPop = null;
}

let openScrim = null;
export function openModal({ title, body, wide = false, onClose } = {}) {
  closeModal();
  const modal = h('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: wide ? { width: 'min(960px, calc(100vw - 80px))' } : null },
    h('div.modal-head', h('h2', title), h('button.btn.ghost.icon', { 'aria-label': 'Close', html: icon('close', 16), onclick: () => closeModal() })),
    h('div.modal-body', body));
  const scrim = h('div.scrim', { onpointerdown: (e) => { if (e.target === scrim) closeModal(); } }, modal);
  host().append(scrim);
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } };
  window.addEventListener('keydown', onKey, true);
  openScrim = { scrim, onClose, off: () => window.removeEventListener('keydown', onKey, true) };
  return closeModal;
}
export function closeModal() {
  if (!openScrim) return;
  const { scrim, onClose, off } = openScrim;
  openScrim = null;
  off();
  scrim.remove();
  onClose && onClose();
}
export const modalOpen = () => !!openScrim;

// ── tooltips: any element with data-tip (and optional data-key) ──
export function initTooltips() {
  const tip = h('div.tip');
  document.body.append(tip);
  let timer = null, current = null;
  const hide = () => { clearTimeout(timer); tip.classList.remove('in'); current = null; };
  const show = (el) => {
    const text = el.dataset.tip;
    if (!text) return;
    tip.textContent = text;
    if (el.dataset.key) {
      for (const k of el.dataset.key.split(' ')) tip.append(h('kbd', isMac ? k : k.replace('⌘', 'Ctrl ').replace('⇧', 'Shift ').replace('⌫', 'Del')));
    }
    const r = el.getBoundingClientRect();
    tip.style.left = '0px'; tip.style.top = '0px';
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(6, Math.min(window.innerWidth - w - 6, left));
    let top = r.bottom + 7;
    if (top + hh > window.innerHeight - 6) top = r.top - hh - 7;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    tip.classList.add('in');
  };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el === current) return;
    hide();
    if (!el) return;
    current = el;
    timer = setTimeout(() => show(el), 420);
  });
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', hide, true);
  window.addEventListener('blur', hide);
}

// ── keyboard-shortcut sheet ──────────────────────────────────
const KEYS = [
  ['Playback', [
    ['Play / pause', ['Space']],
    ['Shuttle back · stop · forward', ['J', 'K', 'L']],
    ['Step one frame', ['←', '→']],
    ['Step ten frames', ['⇧', '←/→']],
    ['Jump to previous / next cut', ['↑', '↓']],
    ['Start / end', ['Home', 'End']],
    ['Loop', ['⇧', 'L']],
    ['Fullscreen monitor', ['F']],
  ]],
  ['Editing', [
    ['Split at playhead', ['S']],
    ['Delete selection', ['⌫']],
    ['Duplicate', ['⌘', 'D']],
    ['Select all clips', ['⌘', 'A']],
    ['Add a title at the playhead', ['T']],
    ['Mute selected clips', ['M']],
    ['Undo / redo', ['⌘', 'Z'], ['⇧', '⌘', 'Z']],
    ['Deselect', ['Esc']],
  ]],
  ['View & Editor', [
    ['Zoom timeline', ['−', '+']],
    ['Pinch or ctrl-scroll', ['zoom']],
    ['Fit timeline to window', ['⇧', 'Z']],
    ['Talk to the Editor', ['/']],
    ['Send message', ['Enter']],
    ['New line in message', ['⇧', 'Enter']],
    ['This sheet', ['?']],
  ]],
];
export function showShortcuts() {
  const fix = (k) => (isMac ? k : k.replace('⌘', 'Ctrl').replace('⇧', 'Shift').replace('⌫', 'Del'));
  openModal({
    title: 'Keyboard shortcuts',
    body: h('div.keys', KEYS.map(([group, rows]) => h('section',
      h('h3.label', group),
      h('dl', rows.map(([label, ...combos]) => [
        h('dt', label),
        h('dd', combos.map((combo, i) => [i ? h('span.dim', { style: { margin: '0 3px' } }, '/') : null, combo.map((k) => h('kbd', fix(k)))])),
      ]))))),
  });
}

// ── drag files anywhere onto the window ──────────────────────
export function initFileDrop(onFiles) {
  const veil = h('div.dropveil', h('div.dropveil-card', { html: `${icon('drop-in', 44)}<b>Drop to add to the bin</b><span>Video, audio or stills — they import in the background</span>` }));
  document.body.append(veil);
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    veil.classList.add('in');
  });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) veil.classList.remove('in');
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    veil.classList.remove('in');
    if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
  });
}
