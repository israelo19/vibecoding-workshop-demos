// The Workbench: the avatar customizer. Built generically from AVATAR_OPTIONS, so new options appear by themselves.
import { h, isDark } from './dom.js';

const NICE = {
  body: 'Body paint', outfit: 'Outfit', outfitColor: 'Outfit colour', skin: 'Wood & skin', face: 'Face',
  hair: 'Hair', hairColor: 'Hair colour', hat: 'Hat', hatColor: 'Hat colour', back: 'On the back', backColor: 'Back colour',
};
const GROUP_ICON = { body: 'paint', outfit: 'avatar', skin: 'block', face: 'eye', hair: 'wand', hat: 'star', back: 'bolt' };

function nice(key) {
  if (NICE[key]) return NICE[key];
  return key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace('Color', 'colour');
}
const isColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export class Workbench {
  constructor(ui, stage) {
    this.ui = ui;
    this.stage = stage;
    this.open = false;
    this.el = null;
    this.onChange = null;
    this.onClose = null;
  }

  show(look) {
    if (this.open) return;
    this.open = true;
    this.look = { ...look };
    const ui = this.ui;
    const options = ui.mods.avatar.AVATAR_OPTIONS || {};
    const keys = Object.keys(options);
    // pair "x" with "xColor" so each feature and its colour sit together
    const groups = [];
    const used = new Set();
    for (const k of keys) {
      if (used.has(k)) continue;
      if (k.endsWith('Color') && keys.includes(k.slice(0, -5))) continue;
      const g = { key: k, color: keys.includes(k + 'Color') ? k + 'Color' : null };
      used.add(k); if (g.color) used.add(g.color);
      groups.push(g);
    }
    for (const k of keys) if (!used.has(k)) groups.push({ key: k, color: null });

    this.controls = new Map();
    const list = h('div', { class: 'wb-list' });
    for (const g of groups) {
      const sec = h('section', { class: 'wb-group' },
        h('h3', null, h('span', { class: 'wb-group-ico', html: ui.icon(GROUP_ICON[g.key] || 'paint', 18) }), nice(g.key)));
      sec.append(this._row(g.key, options[g.key]));
      if (g.color) sec.append(this._row(g.color, options[g.color]));
      list.append(sec);
    }

    const stageBox = h('div', { class: 'wb-stage' });
    const btn = (icon, label, cls, fn) => {
      const b = h('button', { class: 'btn ' + cls, type: 'button' }, h('span', { class: 'btn-ico', html: ui.icon(icon, 18) }), h('span', { text: label }));
      b.addEventListener('click', () => { ui.sound('ui-click'); fn(); });
      return b;
    };
    this.el = h('div', { class: 'overlay wb-overlay' },
      h('div', { class: 'wb-panel', role: 'dialog', 'aria-label': 'Workbench' },
        h('div', { class: 'wb-left' },
          h('div', { class: 'wb-sign' }, h('span', { html: ui.icon('avatar', 22) }), 'The Workbench'),
          h('div', { class: 'wb-tag', text: 'Paint your peg. It stars in every game.' }),
          stageBox,
          h('div', { class: 'wb-actions' },
            btn('dice', 'Surprise me', 'accent', () => this.randomise()),
            btn('reset', 'Start fresh', '', () => this.setLook(ui.mods.avatar.defaultLook(), 'wave')),
          ),
        ),
        h('div', { class: 'wb-right' },
          h('div', { class: 'wb-scroll' }, list),
          h('div', { class: 'wb-foot' }, btn('check', 'Looks great', 'primary big', () => this.hide())),
        ),
      ),
    );
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.hide(); });
    this._esc = (e) => { if (e.key === 'Escape') this.hide(); };
    window.addEventListener('keydown', this._esc);
    document.getElementById('overlays').append(this.el);
    this.stage.mount(stageBox, { zoom: 1.12, autoSpin: true });
    this.stage.play('wave', 1.6);
    this._sync();
    ui.sound('ui-open');
  }

  _row(key, values) {
    const row = h('div', { class: 'wb-row' + (values.every(isColor) ? ' swatches' : ' chips') });
    const buttons = [];
    for (const v of values) {
      let b;
      if (isColor(v)) {
        b = h('button', { class: 'wb-swatch' + (isDark(v) ? ' dark' : ''), type: 'button', title: v, style: { background: v }, 'aria-label': `${nice(key)} ${v}` });
      } else {
        b = h('button', { class: 'wb-chip', type: 'button', text: String(v) });
      }
      b.addEventListener('click', () => {
        this.ui.sound('pop');
        this.setLook({ ...this.look, [key]: v }, key === 'face' ? 'wave' : null);
      });
      buttons.push([v, b]);
      row.append(b);
    }
    this.controls.set(key, buttons);
    return row;
  }

  _sync() {
    for (const [key, buttons] of this.controls) {
      for (const [v, b] of buttons) b.classList.toggle('on', String(this.look[key]).toLowerCase() === String(v).toLowerCase());
    }
  }

  setLook(look, anim) {
    this.look = { ...look };
    this.stage.setLook(this.look);
    if (anim) this.stage.play(anim, 1.2);
    this._sync();
    if (this.onChange) this.onChange(this.look);
  }

  randomise() {
    const look = this.ui.mods.avatar.randomLook();
    this.ui.sound('power-up');
    this.setLook(look, 'cheer');
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    window.removeEventListener('keydown', this._esc);
    this.el.remove();
    this.el = null;
    this.ui.sound('ui-close');
    if (this.onClose) this.onClose(this.look);
  }
}
