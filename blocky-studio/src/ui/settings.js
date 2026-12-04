// Settings dialog: volumes and camera sensitivity. Saved to localStorage, applied live.
import { h } from './dom.js';
import { store, DEFAULT_SETTINGS } from './store.js';

export class Settings {
  constructor(ui) {
    this.ui = ui;
    this.values = store.getSettings();
    this.el = null;
  }

  apply() {
    const s = this.values;
    const eng = this.ui.engine;
    eng.audio.setVolume({ master: s.master, music: s.music, sfx: s.sfx });
    eng.cam.sensitivity = s.sensitivity;
  }

  show() {
    if (this.el) return;
    const ui = this.ui;
    const slider = (key, label, icon, min, max, step, fmt) => {
      const out = h('span', { class: 'set-val', text: fmt(this.values[key]) });
      const input = h('input', { type: 'range', min, max, step, value: this.values[key], 'aria-label': label });
      input.addEventListener('input', () => {
        this.values[key] = Number(input.value);
        out.textContent = fmt(this.values[key]);
        store.setSettings(this.values);
        this.apply();
      });
      input.addEventListener('change', () => { if (key !== 'sensitivity') ui.sound(key === 'music' ? 'chime' : 'coin'); });
      return h('label', { class: 'set-row' }, h('span', { class: 'set-ico', html: ui.icon(icon, 20) }), h('span', { class: 'set-name', text: label }), input, out);
    };
    const pct = (v) => Math.round(v * 100) + '%';
    const close = () => this.hide();
    const done = h('button', { class: 'btn primary', type: 'button' }, h('span', { class: 'btn-ico', html: ui.icon('check', 18) }), h('span', { text: 'Done' }));
    done.addEventListener('click', () => { ui.sound('ui-click'); close(); });
    const reset = h('button', { class: 'btn', type: 'button' }, h('span', { class: 'btn-ico', html: ui.icon('reset', 18) }), h('span', { text: 'Defaults' }));
    reset.addEventListener('click', () => {
      ui.sound('ui-click');
      this.values = { ...DEFAULT_SETTINGS };
      store.setSettings(this.values);
      this.apply();
      this.hide(); this.show();
    });
    this.el = h('div', { class: 'overlay set-overlay' },
      h('div', { class: 'card set-card', role: 'dialog', 'aria-label': 'Settings' },
        h('div', { class: 'card-title', text: 'Settings' }),
        slider('master', 'Volume', 'sound-on', 0, 1, 0.01, pct),
        slider('music', 'Music', 'music', 0, 1, 0.01, pct),
        slider('sfx', 'Sounds', 'bolt', 0, 1, 0.01, pct),
        slider('sensitivity', 'Camera speed', 'camera', 0.3, 2.5, 0.05, (v) => v.toFixed(2) + '×'),
        h('div', { class: 'card-actions' }, reset, done),
      ),
    );
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) close(); });
    this._esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', this._esc, true);
    document.getElementById('overlays').append(this.el);
    ui.sound('ui-open');
  }

  hide() {
    if (!this.el) return;
    window.removeEventListener('keydown', this._esc, true);
    this.el.remove();
    this.el = null;
    this.ui.sound('ui-close');
  }
}
