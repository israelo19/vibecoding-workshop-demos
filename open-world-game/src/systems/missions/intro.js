// Marlow Bay — the first minutes. On a brand-new game Mama Tide rings before the player has time to wonder what
// to do, and the first job starts straight out of that call. Also owns the one-time key hints (Shift, M, Space,
// R, Tab…) that jobs raise with jobs.teach() as each key becomes relevant.
//
//   jobs.teach(id, { key, label }, seconds = 6, delay = 0, until?)   → shows a prompt chip once per save
//
// A game started through the creator gets the full welcome. Starts that skip the menus (the ?play switch and
// __game.skipToPlay(), which tests use) get no blocking dialogue and no auto-started job — add ?intro to force it.
export function createIntro(game, jobs) {
  const { bus } = game;
  const params = new URLSearchParams(location.search);
  const taught = new Set();
  const queue = [];            // pending hints: { id, p, seconds, delay, until }
  let hint = null, viaCreator = false, welcome = null, back = 0;

  jobs.teach = (id, p, seconds = 6, delay = 0, until = null) => {
    if (!id || !p || taught.has(id)) return false;
    taught.add(id);
    queue.push({ id, p, seconds, delay, until });
    return true;
  };

  // a hint has done its job as soon as the key it names gets used
  const USED = {
    run: () => game.input.state.run && game.player.state === 'foot' && game.player.moveSpeed > 4,
    handbrake: () => !!game.player.vehicle && game.input.state.handbrake,
    radio: () => game.input.isDown('KeyR'),
    horn: () => game.input.isDown('KeyH'),
    move: () => game.player.moveSpeed > 1,
  };
  let mapOpened = false, phoneOpened = false;
  bus.on('map:open', () => { mapOpened = true; });
  bus.on('phone:open', () => { phoneOpened = true; });
  USED.map = () => mapOpened;
  USED.phone = () => phoneOpened;

  // …and only makes sense in the right seat: nobody needs "hold to run" on a scooter
  const onFoot = () => game.player.state === 'foot', driving = () => !!game.player.vehicle;
  const VALID = { run: onFoot, move: onFoot, handbrake: driving, radio: driving, horn: driving, map: driving, phone: () => !jobs.active };

  function tickHints(dt) {
    if (hint) {
      if (!game.ui.blocking) hint.seconds -= dt;
      const used = hint.until ? hint.until() : USED[hint.id] ? USED[hint.id]() : false;
      const valid = VALID[hint.id] ? VALID[hint.id]() : true;
      if (hint.seconds <= 0 || used || !valid) { hint = null; jobs.setPrompt('hint', null); }
      return;
    }
    if (!queue.length || game.ui.blocking) return;
    const next = queue[0];
    next.delay -= dt;
    if (next.delay > 0) return;
    if (VALID[next.id] && !VALID[next.id]()) { if (next.delay < -20) queue.shift(); return; }   // wait for the right moment (a while)
    queue.shift();
    if (next.id === 'map') mapOpened = false;
    if (next.id === 'phone') phoneOpened = false;
    hint = next;
    jobs.setPrompt('hint', next.p);
  }

  // ---------------------------------------------------------------- the welcome call
  function startWelcome() {
    welcome = { t: 4.6, stage: 'wait' };          // let the "Marlow Bay — welcome" title card play first
    jobs.markSeen('first-shift');                // the call introduces it: no separate "new job" buzz
    jobs.hush(16);
    jobs.teach('move', { key: 'WASD', label: 'Walk · drag the mouse to look around' }, 4.5, 0.8);
  }
  function tickWelcome(dt) {
    const w = welcome;
    if (game.ui.blocking && w.stage !== 'talking') return;
    w.t -= dt;
    if (w.stage === 'wait' && w.t <= 0) {
      w.stage = 'ring'; w.t = 1.5;
      try { game.audio.play('phone-buzz'); } catch (err) { /* ignore */ }
      game.ui.toast('Incoming call — Mama Tide', { kind: 'info' });
      game.player.emote && game.player.emote('talk', 2);
    } else if (w.stage === 'ring' && w.t <= 0) {
      w.stage = 'talking';
      if (hint && hint.id === 'move') { hint = null; jobs.setPrompt('hint', null); }
      const name = game.player.name && game.player.name !== 'Newcomer' ? game.player.name : null;
      Promise.resolve(game.ui.showDialogue({ speaker: 'Mama Tide', lines: [
        name ? `Is this ${name}? Good. I hear you just landed in Marlow Bay with empty pockets and two working legs.` : 'You must be the newcomer. I hear you just landed in Marlow Bay with empty pockets and two working legs.',
        'I\'m Mama Tide. I feed half this town, and the other half owes me money.',
        'My seafood shack is right across the road from you. Come on over — your first shift started a minute ago.',
      ] })).then(() => {
        if (welcome !== w) return;
        welcome = null;
        if (game.state !== 'playing' || jobs.active) return;
        if (!jobs.start('first-shift', { from: 'intro' })) jobs.checkNew(false);
      });
    }
  }

  bus.on('ui:new-game', () => { viaCreator = true; });
  bus.on('job:passed', ({ id } = {}) => {
    if (id === 'first-shift') jobs.teach('phone', { key: 'Tab', label: 'Phone — pick your next job' }, 30, 6.5);
  });
  bus.on('game:quit', () => { welcome = null; hint = null; queue.length = 0; jobs.setPrompt('hint', null); });

  return {
    update(dt) {
      if (welcome) tickWelcome(dt);
      tickHints(dt);
      if (back > 0) { back -= dt; if (back <= 0 && !jobs.active && !game.ui.blocking) game.ui.toast('Welcome back — press Tab for the job board', { kind: 'info' }); }
    },
    reset() { taught.clear(); queue.length = 0; hint = null; welcome = null; jobs.setPrompt('hint', null); },
    started(newGame) {
      const full = newGame && (viaCreator || params.has('intro'));
      viaCreator = false;
      if (full && jobs.get('first-shift')) startWelcome();
      else if (!newGame) back = 5;
    },
    /** run the full welcome right now (tests) */
    play() { if (!welcome && !jobs.active) startWelcome(); },
    get busy() { return !!welcome; },
    save: () => ({ taught: [...taught] }),
    load(json) { taught.clear(); for (const id of (json && json.taught) || []) taught.add(id); },
  };
}
