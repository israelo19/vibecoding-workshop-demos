// Marlow Bay — non-blocking captions: somebody talking over the phone speaker while you drive.
// Unlike game.ui.showDialogue this never takes the keyboard, so a job can banter mid-chase.
//
//   captions.show({ speaker, lines: ['…', '…'], seconds?, owner? }) → Promise (resolves after the last line)
//   captions.clear(owner?)      captions.update(dt)   (called from the missions system's lateUpdate)
const CSS = `
.mbj-cap { position: absolute; left: 50%; bottom: 152px; z-index: 3; display: flex; align-items: center; gap: 13px; max-width: 780px;
  padding: 8px 22px 9px 9px; background: var(--white); border: 3px solid var(--ink); border-radius: 14px; box-shadow: var(--drop), var(--soft);
  color: var(--ink); font: 600 21px/1.24 var(--f-text); opacity: 0; transform: translate(-50%, 16px); transition: opacity .16s, transform .24s var(--spring); pointer-events: none; }
.mbj-cap.is-on { opacity: 1; transform: translate(-50%, 0); }
.mbj-cap.is-swap .mbj-cap__text { animation: mbj-cap-swap .28s var(--spring); }
.mbj-cap__who { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 13px 6px 10px; background: var(--cobalt); color: var(--white); border: 2.5px solid var(--ink);
  border-radius: 9px; box-shadow: var(--keyline); font: 800 19px/1 var(--f-display); letter-spacing: .07em; text-transform: uppercase; white-space: nowrap; transform: rotate(-2deg); }
.mbj-cap__dot { width: 9px; height: 9px; border-radius: 50%; background: var(--sun); box-shadow: 0 0 0 2px var(--ink); animation: mbj-cap-dot 1s ease-in-out infinite; }
.mbj-cap__text { min-width: 120px; }
.mb-hud.has-dialogue ~ .mbj-cap, .mb-ui.is-blocking .mbj-cap { opacity: 0; }
@keyframes mbj-cap-dot { 0%, 100% { transform: scale(1); } 50% { transform: scale(.55); } }
@keyframes mbj-cap-swap { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
`;

export function createCaptions(game) {
  const root = (game.ui && game.ui.el) || document.getElementById('ui-root') || document.body;
  if (!document.querySelector('style[data-mbj-cap]')) {
    const st = document.createElement('style'); st.dataset.mbjCap = '1'; st.textContent = CSS; document.head.appendChild(st);
  }
  const el = document.createElement('div'); el.className = 'mbj-cap'; el.setAttribute('aria-live', 'polite');
  const who = document.createElement('span'); who.className = 'mbj-cap__who';
  const dot = document.createElement('i'); dot.className = 'mbj-cap__dot';
  const whoText = document.createElement('span');
  who.append(dot, whoText);
  const text = document.createElement('span'); text.className = 'mbj-cap__text';
  el.append(who, text);
  root.appendChild(el);

  const queue = [];      // { speaker, lines, i, seconds, owner, resolve }
  let cur = null, t = 0, gap = 0;

  const lineOf = (cur) => { const l = cur.lines[cur.i]; return l && typeof l === 'object' ? { speaker: l.speaker || cur.speaker, text: String(l.text ?? '') } : { speaker: cur.speaker, text: String(l ?? '') }; };
  function showLine() {
    const l = lineOf(cur);
    whoText.textContent = l.speaker || '';
    who.style.display = l.speaker ? '' : 'none';
    text.textContent = l.text;
    t = cur.seconds || Math.min(6, Math.max(2.4, 1.5 + l.text.length * 0.055));
    el.classList.add('is-on');
    el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap');
    cur.shown = l;
  }
  function next() {
    cur = queue.shift() || null;
    if (!cur) { el.classList.remove('is-on'); return; }
    cur.i = 0;
    showLine();
  }
  function finish(c) { try { c.resolve(); } catch (err) { /* ignore */ } }

  return {
    el,
    get current() { return cur ? { speaker: cur.shown && cur.shown.speaker, text: cur.shown && cur.shown.text } : null; },
    show({ speaker = '', lines = [], seconds = 0, owner = null } = {}) {
      const list = (Array.isArray(lines) ? lines : [lines]).filter((l) => l !== null && l !== undefined);
      if (!list.length) return Promise.resolve();
      return new Promise((resolve) => {
        // newer news wins: anything still waiting its turn is stale, and the line on screen wraps up quickly
        for (let i = queue.length - 1; i >= 0; i--) if (queue[i].owner === owner) queue.splice(i, 1);
        if (cur && cur.owner === owner) { cur.lines.length = cur.i + 1; t = Math.min(t, 1.1); }
        queue.push({ speaker, lines: list, i: 0, seconds, owner, resolve });
        if (!cur && gap <= 0) next();
      });
    },
    clear(owner) {
      for (let i = queue.length - 1; i >= 0; i--) if (!owner || queue[i].owner === owner) queue.splice(i, 1);     // never resolved: the job is over
      if (cur && (!owner || cur.owner === owner)) { cur = null; el.classList.remove('is-on'); gap = 0.15; }
    },
    update(dt) {
      if (game.ui && game.ui.blocking) return;         // a menu or dialogue box is up: hold the line
      if (!cur) { if (gap > 0) { gap -= dt; if (gap <= 0 && queue.length) next(); } else if (queue.length) next(); return; }
      t -= dt;
      if (t > 0) return;
      cur.i++;
      if (cur.i < cur.lines.length) { showLine(); return; }
      const done = cur; cur = null;
      el.classList.remove('is-on');
      gap = 0.3;
      finish(done);
    },
  };
}
