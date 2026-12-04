// The hub: a toy-shop shelf of printed game boxes, the "make your own" crate, and the player's peg on its stand.
import { h, esc, isDark, shade } from './dom.js';
import { store } from './store.js';

const LETTER_COLORS = ['#C8452F', '#E2A72E', '#8FB58A', '#5BA7C9', '#7A4B7A', '#E79A85', '#2F6B4F'];
const MINE_COLORS = ['#5BA7C9', '#E79A85', '#8FB58A', '#E2A72E', '#7A4B7A', '#C8452F', '#2F6B4F'];
const DIFF = { 1: 'Easy', 2: 'Medium', 3: 'Tricky', easy: 'Easy', medium: 'Medium', hard: 'Tricky', tricky: 'Tricky' };
const DIFF_N = { easy: 1, medium: 2, hard: 3, tricky: 3 };
const GREETINGS = ['Pick a box!', 'Fancy a hop?', 'Let’s build something!', 'Nice to see you!', 'Try the Studio!'];

function hashOf(s) { let x = 7; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0; return x; }
function hexOf(c) {
  if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) return c;
  return null;
}

export class Hub {
  constructor(root, ui) {
    this.root = root;
    this.ui = ui;
    this.games = [];
    this.build();
  }

  build() {
    const ui = this.ui;
    const root = this.root;
    root.innerHTML = '';
    const letters = 'PEGTOWN'.split('').map((ch, i) =>
      h('span', { class: 'hub-letter', style: { '--c': LETTER_COLORS[i % LETTER_COLORS.length], '--r': `${[-4, 3, -2, 4, -3, 2, -4][i]}deg`, '--d': `${i * 60}ms` }, text: ch }));
    const btn = (icon, label, cls, fn, title) => {
      const b = h('button', { class: 'btn ' + cls, type: 'button', title: title || label }, h('span', { class: 'btn-ico', html: ui.icon(icon, 18) }), label ? h('span', { text: label }) : null);
      b.addEventListener('click', () => { ui.sound('ui-click'); fn(); });
      return b;
    };
    this.avatarBox = h('div', { class: 'hub-avatar' });
    this.bubble = h('div', { class: 'hub-bubble', text: GREETINGS[0] });
    this.shelfRow = h('div', { class: 'shelf-row' });
    this.mineRow = h('div', { class: 'shelf-row' });
    root.append(
      h('div', { class: 'hub-wall' },
        h('header', { class: 'hub-head' },
          h('div', { class: 'hub-sign' },
            h('div', { class: 'hub-strings' }),
            h('h1', { class: 'hub-letters', 'aria-label': 'Pegtown' }, letters),
            h('p', { class: 'hub-tagline' }, 'Play the shelf. Paint your peg. ', h('b', null, 'Script your own game in Lua.')),
          ),
          h('div', { class: 'hub-nook' },
            btn('avatar', 'Workbench', 'accent', () => ui.app.openWorkbench(), 'Customise your peg'),
            btn('settings', 'Settings', '', () => ui.app.openSettings()),
          ),
        ),
        // The game shelf gets the full width (six boxes fit side by side); the peg stands on the lower shelf.
        h('section', { class: 'shelf' },
          h('div', { class: 'shelf-top' }, this.shelfRow),
          h('div', { class: 'shelf-plank' }, h('div', { class: 'shelf-label' }, h('span', { html: ui.icon('play', 13) }), 'Game shelf')),
        ),
        h('section', { class: 'shelf mine' },
          h('div', { class: 'shelf-top' },
            this.mineRow,
            h('div', { class: 'hub-peg' },
              this.bubble,
              h('div', { class: 'hub-stand', title: 'Drag to turn · click Workbench to customise' }, this.avatarBox),
            ),
          ),
          h('div', { class: 'shelf-plank' }, h('div', { class: 'shelf-label' }, h('span', { html: ui.icon('code', 13) }), 'Your shelf')),
        ),
        h('footer', { class: 'hub-foot' },
          h('span', { html: `${ui.icon('keyboard', 16)} <b>WASD</b> move · <b>Space</b> jump · drag to look` }),
          h('span', { html: `${ui.icon('lightbulb', 16)} Every game here is a short Lua script — open one in the Studio to see how it works.` }),
        ),
      ),
    );
  }

  setGames(games) { this.games = games; this.render(); }

  render() {
    const ui = this.ui;
    this.shelfRow.innerHTML = '';
    this.games.forEach((g, i) => this.shelfRow.append(this._box(g, i)));
    if (!this.games.length) this.shelfRow.append(h('div', { class: 'shelf-empty', text: 'The shelf is being stocked…' }));

    this.mineRow.innerHTML = '';
    const crate = h('button', { class: 'crate', type: 'button' },
      h('span', { class: 'crate-ico', html: ui.icon('plus', 34) }),
      h('span', { class: 'crate-title', text: 'Make your own' }),
      h('span', { class: 'crate-sub', text: 'Open the Studio, write a few lines of Lua, press Run.' }),
      h('span', { class: 'crate-tape', html: `${ui.icon('code', 14)} Studio` }),
    );
    crate.addEventListener('click', () => { ui.sound('ui-click'); ui.app.openStudio(null); });
    crate.addEventListener('pointerenter', () => ui.sound('ui-hover'));
    this.mineRow.append(crate);
    const mine = store.getGames();
    mine.forEach((g, i) => this.mineRow.append(this._box({ ...g, mine: true, author: 'you', blurb: g.blurb || 'Made in the Studio.' }, i + 3)));
    if (!mine.length) {
      this.mineRow.append(h('div', { class: 'shelf-note' },
        h('span', { class: 'shelf-note-ico', html: ui.icon('lightbulb', 20) }),
        h('span', null, 'Games you save in the Studio stand here, ready to play.')));
    }
  }

  _box(g, i) {
    const ui = this.ui;
    const color = hexOf(g.color) || '#' + (ui.mods.parts.resolveColor(g.color || MINE_COLORS[hashOf(g.id || g.title || 'x') % MINE_COLORS.length]) >>> 0).toString(16).padStart(6, '0');
    const dark = isDark(color);
    const n = typeof g.difficulty === 'number' ? Math.max(1, Math.min(3, g.difficulty)) : DIFF_N[String(g.difficulty || '').toLowerCase()] || 0;
    const tilt = [-1.2, 0.8, -0.5, 1.1, -0.9, 0.6, 1.3][i % 7];
    const face = h('button', { class: 'box-face', type: 'button', 'aria-label': `Play ${g.title}` },
      n ? h('span', { class: 'box-diff' }, [1, 2, 3].map((k) => h('i', { class: k <= n ? 'on' : '' })), h('em', { text: DIFF[n] })) : (g.mine ? h('span', { class: 'box-diff mine' }, h('em', { text: 'Home-made' })) : null),
      h('span', { class: 'box-emblem' }, h('span', { class: 'box-emblem-ico', html: ui.icon(g.emblem || 'star', 54) })),
      h('span', { class: 'box-title', text: g.title || 'Untitled' }),
      h('span', { class: 'box-blurb', text: g.blurb || '' }),
      h('span', { class: 'box-foot' }, h('span', { text: g.author ? `by ${g.author}` : '' }), h('span', { class: 'box-lua', text: 'Lua' })),
      h('span', { class: 'box-play', html: `${ui.icon('play', 16)}<b>Play</b>` }),
    );
    face.addEventListener('click', () => { ui.sound('ui-click'); ui.app.play(g); });
    face.addEventListener('pointerenter', () => ui.sound('ui-hover'));
    const tools = h('div', { class: 'box-tools' });
    const tool = (icon, title, fn) => {
      const b = h('button', { class: 'box-tool', type: 'button', title, html: ui.icon(icon, 16) });
      b.addEventListener('click', (e) => { e.stopPropagation(); ui.sound('ui-click'); fn(); });
      tools.append(b);
    };
    tool('code', g.mine ? 'Edit in the Studio' : 'Open in the Studio (see the code)', () => ui.app.openStudio(g));
    if (g.mine) tool('trash', 'Remove from your shelf', () => {
      if (tools.dataset.armed) { store.deleteGame(g.id); ui.sound('remove'); this.render(); }
      else { tools.dataset.armed = '1'; tools.lastChild.classList.add('armed'); tools.lastChild.title = 'Click again to remove'; setTimeout(() => { delete tools.dataset.armed; if (tools.lastChild) tools.lastChild.classList.remove('armed'); }, 2500); }
    });
    const long = String(g.title || '').length > 12;
    return h('article', { class: 'box' + (dark ? ' dark' : ' light') + (g.mine ? ' mine' : '') + (long ? ' long' : ''), style: { '--c': color, '--c-dark': shade(color, -0.28), '--c-darker': shade(color, -0.45), '--c-light': shade(color, 0.25), '--tilt': `${tilt}deg` } },
      h('div', { class: 'box-body' }, face), tools);
  }

  show(stage) {
    this.root.hidden = false;
    this.render();
    if (stage) stage.mount(this.avatarBox, { zoom: 1.9, autoSpin: false, facing: -0.4, base: false });
    this.bubble.textContent = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
    if (stage) stage.play('wave', 2.2);
  }

  hide() { this.root.hidden = true; }
}

export { esc };
