// Pegtown Studio — "describe a game" prompt box.
// Mounts into #studio-ai when the optional AI helper (ai/server.mjs on :4103) is running; otherwise does nothing.
// The helper streams a Lua script; we type it into the editor as it arrives, then run it.
import { icon } from '../src/art/icons.js';

const HELPER = (window.PEGTOWN_AI_URL || 'http://localhost:4103').replace(/\/$/, '');
const IDEAS = [
  'a rainbow staircase up to a castle in the clouds',
  'an ice slide race with coins and a big jump at the end',
  'a spooky maze at night where sweepers chase you',
  'a tower of bouncy mushrooms with a gem on top',
];

const CSS = `
#studio-ai { display: block; }
.ai-box { display: grid; gap: 8px; padding: 10px 12px 12px; background: var(--paper, #FBF6EA); border: 2px solid var(--ink, #2B2A33); border-radius: 14px; box-shadow: 0 3px 0 var(--ink, #2B2A33); }
.ai-row { display: flex; gap: 8px; align-items: center; }
.ai-wand { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--mustard, #E2A72E); color: var(--ink, #2B2A33); border: 2px solid var(--ink, #2B2A33); }
.ai-box.is-busy .ai-wand { animation: ai-wiggle 0.7s ease-in-out infinite; }
.ai-input { flex: 1; min-width: 0; padding: 8px 12px; font: 600 15px/1.2 var(--font-ui, system-ui, sans-serif); color: var(--ink, #2B2A33); background: #fff; border: 2px solid var(--ink, #2B2A33); border-radius: 10px; outline: none; }
.ai-input:focus { box-shadow: 0 0 0 3px var(--blue, #5BA7C9); }
.ai-input::placeholder { color: #8b8794; font-weight: 500; }
.ai-go { flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; font: 800 15px/1 var(--font-fun, system-ui, sans-serif); color: #fff; background: var(--red, #C8452F); border: 2px solid var(--ink, #2B2A33); border-radius: 10px; box-shadow: 0 3px 0 var(--ink, #2B2A33); cursor: pointer; }
.ai-go:hover { transform: translateY(-1px); }
.ai-go:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--ink, #2B2A33); }
.ai-go[disabled] { opacity: 0.55; cursor: default; transform: none; }
.ai-go.is-stop { background: var(--ink, #2B2A33); }
.ai-meta { display: flex; gap: 6px 10px; align-items: center; flex-wrap: wrap; min-height: 22px; font: 600 13px/1.3 var(--font-ui, system-ui, sans-serif); color: var(--ink-soft, #55525f); }
.ai-mode { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; }
.ai-mode input { accent-color: var(--red, #C8452F); width: 15px; height: 15px; margin: 0; }
.ai-idea { padding: 3px 10px; font: inherit; color: var(--ink, #2B2A33); background: var(--cream, #F5EBD7); border: 1.500px solid var(--ink, #2B2A33); border-radius: 999px; cursor: pointer; }
.ai-idea:hover { background: var(--mustard, #E2A72E); }
.ai-say { flex-basis: 100%; color: var(--ink, #2B2A33); }
.ai-say.is-error { color: var(--red, #C8452F); }
@keyframes ai-wiggle { 0%, 100% { transform: rotate(-12deg); } 50% { transform: rotate(14deg); } }
@media (prefers-reduced-motion: reduce) { .ai-box.is-busy .ai-wand { animation: none; } }
`;

export async function helperAvailable() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const res = await fetch(`${HELPER}/status`, { signal: ctl.signal });
    clearTimeout(t);
    const data = await res.json();
    return !!data.available;
  } catch {
    return false;
  }
}

/** The part of a streamed reply that is Lua so far (inside the ```lua fence), and the sentence before it. */
function splitReply(text) {
  const fence = text.search(/```(?:lua)?\s*\n/i);
  if (fence < 0) return { say: text.trim(), lua: '' };
  const after = text.slice(fence).replace(/^```(?:lua)?\s*\n/i, '');
  const end = after.indexOf('```');
  return { say: text.slice(0, fence).trim(), lua: end >= 0 ? after.slice(0, end) : after };
}

function mount(root) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  root.innerHTML = `
    <form class="ai-box" autocomplete="off">
      <div class="ai-row">
        <span class="ai-wand" aria-hidden="true">${icon('wand', 20)}</span>
        <input class="ai-input" name="prompt" maxlength="400" placeholder="Describe a game and watch it get built…" aria-label="Describe a game">
        <button class="ai-go" type="submit">Build it</button>
      </div>
      <div class="ai-meta">
        <label class="ai-mode" title="Keep the current game and change it, instead of starting over"><input type="checkbox" name="edit"> Change the game I have</label>
        <span class="ai-ideas">${IDEAS.slice(0, 3).map((t) => `<button type="button" class="ai-idea">${t}</button>`).join(' ')}</span>
        <span class="ai-say" role="status"></span>
      </div>
    </form>`;

  const form = root.querySelector('form');
  const input = form.elements.prompt;
  const edit = form.elements.edit;
  const go = form.querySelector('.ai-go');
  const say = form.querySelector('.ai-say');
  const ideas = form.querySelector('.ai-ideas');
  let abort = null;

  const studio = () => window.__pegtown && window.__pegtown.studio;
  const setBusy = (busy) => {
    form.classList.toggle('is-busy', busy);
    go.textContent = busy ? 'Stop' : 'Build it';
    go.classList.toggle('is-stop', busy);
    input.readOnly = busy;
  };
  const tell = (text, error = false) => {
    say.textContent = text;
    say.classList.toggle('is-error', error);
  };

  ideas.addEventListener('click', (e) => {
    const b = e.target.closest('.ai-idea');
    if (!b) return;
    input.value = b.textContent;
    input.focus();
  });

  // Typing in this box must never reach the game (WASD would walk the peg).
  for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, (e) => e.stopPropagation());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (abort) {
      abort.abort();
      return;
    }
    const prompt = input.value.trim();
    if (!prompt) {
      tell('Describe the game first, for example: ' + IDEAS[0] + '.');
      input.focus();
      return;
    }
    const st = studio();
    if (!st) {
      tell('Open the Studio first.', true);
      return;
    }
    const code = edit.checked ? st.getCode() : '';
    abort = new AbortController();
    setBusy(true);
    ideas.hidden = true;
    tell(edit.checked ? 'Reading your game…' : 'Thinking up a game…');

    let text = '';
    let lastPaint = 0;
    let finished = false;
    try {
      const res = await fetch(`${HELPER}/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt, code }),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error || 'The helper did not answer.');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let cut;
        while ((cut = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          const ev = (/^event: (.+)$/m.exec(block) || [])[1];
          let data = {};
          try { data = JSON.parse((/^data: (.+)$/m.exec(block) || [])[1] || '{}'); } catch {}
          if (ev === 'delta') {
            text += data.text || '';
            const now = performance.now();
            if (now - lastPaint > 140) {
              lastPaint = now;
              const part = splitReply(text);
              if (part.say) tell(part.say);
              // Type the script into the editor as it is written.
              if (part.lua) st.setCode(part.lua, { run: false });
            }
          } else if (ev === 'done') {
            finished = true;
            st.setCode(data.lua, { run: true });
            tell(data.summary || 'Built. Have a play, then tell me what to change.');
            edit.checked = true;
            input.value = '';
            input.placeholder = 'Now tell me what to change…';
          } else if (ev === 'error') {
            throw new Error(data.message || 'Something went wrong.');
          }
        }
      }
      if (!finished) throw new Error('The reply stopped early. Try again.');
    } catch (err) {
      if (err.name === 'AbortError') tell('Stopped.');
      else if (err instanceof TypeError && !text) tell('The AI helper is not running. Start everything with "npm start" in the project folder, then try again.', true);
      else tell(String(err.message || err), true);
    } finally {
      abort = null;
      setBusy(false);
    }
  });
}

(function init() {
  const root = document.getElementById('studio-ai');
  if (!root) return;
  // The helper runs on the presenter's own machine (it uses their Claude login), so on a public
  // site there is nothing to talk to: leave the box out.
  if (!window.PEGTOWN_AI_URL && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  // Mounted without probing the helper first: a failed probe would log a network error on every page load.
  // If the helper isn't running, the box says so when someone tries to use it.
  mount(root);
})();
