// Cutting Room — boot: connect, mount the five panels, wire the keyboard.
import { createApi } from './api.mjs';
import { store } from './store.mjs';
import { actions } from './actions.mjs';
import { isTyping, modKey, toast } from './util.mjs';
import { mountTopbar } from './topbar.mjs';
import { mountLeft } from './bin.mjs';
import { mountMonitor } from './monitor.mjs';
import { mountTimeline } from './timeline-view.mjs';
import { mountAgent } from './agent-panel.mjs';
import { initTooltips, initFileDrop, showShortcuts, modalOpen, closeModal, closePopover } from './overlays.mjs';

async function boot() {
  const app = document.getElementById('app');
  const { api, project } = await createApi();
  store.init(api, project);

  mountTopbar(document.getElementById('topbar'));
  mountLeft(document.getElementById('left'));
  mountMonitor(document.getElementById('monitor'));
  mountTimeline(document.getElementById('timeline'));
  mountAgent(document.getElementById('agent'));
  initTooltips();
  initFileDrop((files) => actions.upload(files));
  store.on('show-keys', showShortcuts);

  api.connect();
  api.music().then((list) => { store.music = Array.isArray(list) ? list : []; store.emit('music', store.music); }).catch(() => {});

  bindKeys();
  // Buttons should never keep keyboard focus after a click — Space belongs to the transport.
  document.addEventListener('pointerup', () => {
    const el = document.activeElement;
    if (el && (el.tagName === 'BUTTON' || (el.tagName === 'INPUT' && el.type === 'range'))) el.blur();
  });
  window.addEventListener('contextmenu', (e) => { if (!isTyping(e.target)) e.preventDefault(); });

  if (document.fonts?.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
  app.dataset.boot = 'ready';
  window.__store = store;
  window.__actions = actions;
}

function bindKeys() {
  window.addEventListener('keydown', (e) => {
    const typing = isTyping(e.target);
    const mod = modKey(e);
    const key = e.key;

    if (modalOpen()) { if (key === 'Escape') closeModal(); return; }

    // work everywhere, even while typing
    if (mod && key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? actions.redo() : actions.undo(); return; }
    if (mod && key.toLowerCase() === 'y' && !typing) { e.preventDefault(); actions.redo(); return; }
    if (typing) return;
    if (e.altKey) return;

    if (mod) {
      const k = key.toLowerCase();
      if (k === 'd') { e.preventDefault(); actions.duplicateSelection(); }
      else if (k === 'a') { e.preventDefault(); actions.selectAll(); }
      else if (k === 'e') { e.preventDefault(); actions.exportRender('preview'); }
      return;
    }

    switch (key) {
      case ' ': e.preventDefault(); actions.togglePlay(); break;
      case 'k': case 'K': actions.shuttle(0); break;
      case 'j': case 'J': actions.shuttle(-1); break;
      case 'l': actions.shuttle(1); break;
      case 'L': store.setLoop(!store.loop); toast(store.loop ? 'Loop on' : 'Loop off', { ms: 900 }); break;
      case 'ArrowLeft': e.preventDefault(); actions.step(e.shiftKey ? -10 : -1); break;
      case 'ArrowRight': e.preventDefault(); actions.step(e.shiftKey ? 10 : 1); break;
      case 'ArrowUp': e.preventDefault(); actions.jumpCut(-1); break;
      case 'ArrowDown': e.preventDefault(); actions.jumpCut(1); break;
      case 'Home': e.preventDefault(); actions.home(); break;
      case 'End': e.preventDefault(); actions.end(); break;
      case 's': case 'S': actions.split(); break;
      case 'Backspace': case 'Delete': e.preventDefault(); actions.deleteSelection(); break;
      case 't': case 'T': actions.addText(); e.preventDefault(); break;
      case 'm': case 'M': actions.toggleMute(); break;
      case 'f': case 'F': store.emit('fullscreen'); break;
      case '=': case '+': store.emit('timeline-zoom', 1); break;
      case '-': case '_': store.emit('timeline-zoom', -1); break;
      case 'Z': store.emit('timeline-zoom', 'fit'); break;
      case '?': showShortcuts(); break;
      case '/': e.preventDefault(); store.emit('focus-composer'); break;
      case 'Escape':
        closePopover();
        if (store.agent.busy && e.target.closest?.('#agent')) store.emit('agent-stop');
        else store.clearSelection();
        break;
      default: break;
    }
  });
  // Space must not "click" a focused button on keyup.
  window.addEventListener('keyup', (e) => { if (e.key === ' ' && !isTyping(e.target)) e.preventDefault(); });
}

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#0a0a0b;color:#edeae2;font:15px/1.5 system-ui;z-index:9999;text-align:center;padding:40px"><div><b style="font-size:18px">Cutting Room could not start</b><br><span style="color:#b9b6ad">${String(err && err.message || err).replace(/</g, '&lt;')}</span></div></div>`);
});
