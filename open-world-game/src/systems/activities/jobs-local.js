// Marlow Bay — ACTIVITIES: a tiny stand-in for `game.jobs` (same shape as the MISSIONS contract), used only when the
// missions system is not installed, so every gig still runs — from its world marker and from a bare-bones phone board.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createLocalJobs(game) {
  const { bus } = game;
  const defs = new Map();
  const completed = new Set();
  let active = null;
  const toast = (text, kind = 'info') => { try { game.ui.toast(text, { kind }); } catch (err) { /* ignore */ } };
  const play = (name) => { try { game.audio.play(name); } catch (err) { /* ignore */ } };

  function register(def) {
    if (!def || !def.id || typeof def.start !== 'function') return null;
    const d = { title: String(def.id), giver: '', blurb: '', reward: 0, kind: 'odd-job', repeatable: false, order: 100, ...def };
    defs.set(d.id, d);
    return d;
  }
  const available = (d) => { try { return !d.available || !!d.available(game); } catch (err) { return false; } };
  function list() {
    return [...defs.values()].filter((d) => available(d) || completed.has(d.id))
      .map((d) => ({ id: d.id, title: d.title, giver: d.giver, blurb: d.blurb, reward: d.reward, kind: d.kind, done: completed.has(d.id) && !d.repeatable, repeatable: !!d.repeatable, order: d.order, active: !!active && active.id === d.id }))
      .sort((a, b) => (a.done - b.done) || (a.order - b.order));
  }

  function makeCtx(def, opts) {
    const res = { markers: [], blips: [], vehicles: [], peds: [], offs: [], tickers: [], timers: [], cleanups: [] };
    let timeLeft = null, onExpire = null, gpsSet = false;
    const drop = (arr, it) => { const i = arr.indexOf(it); if (i >= 0) arr.splice(i, 1); };
    const safe = (fn, what) => (...a) => { try { return fn(...a); } catch (err) { console.error(`[activities] "${def.id}" ${what} threw`, err); if (ctx.active) ctx.fail('Something went sideways'); return undefined; } };
    const ctx = {
      game, def, id: def.id, active: true, elapsed: 0, opts: opts || {},
      objective(text) { if (ctx.active) game.hud.setObjective(text || null); },
      timer(seconds, expire) {
        if (!ctx.active) return;
        if (seconds === null || seconds === undefined) { timeLeft = null; onExpire = null; game.hud.setTimer(null); return; }
        timeLeft = Math.max(0, +seconds || 0); onExpire = typeof expire === 'function' ? expire : null; game.hud.setTimer(timeLeft);
      },
      addTime(seconds) { if (ctx.active && timeLeft !== null) { timeLeft = Math.max(0, timeLeft + (+seconds || 0)); game.hud.setTimer(timeLeft); } },
      get timeLeft() { return timeLeft; },
      progress(label, value) { if (ctx.active) game.hud.setProgress(label === null || label === undefined ? null : { label, value: clamp(+value || 0, 0, 1) }); },
      prompt(p) { if (ctx.active) game.hud.prompt(p || null); },
      toast(text, kind = 'info') { if (ctx.active) toast(text, kind); },
      marker(o = {}) { const m = game.markers.add({ kind: 'dest', ...o }); res.markers.push(m); return m; },
      blip(o = {}) { const b = game.markers.addBlip({ kind: 'mission', ...o }); res.blips.push(b); return b; },
      gps(x, z, o = {}) {
        if (!ctx.active) return;
        if (x === null || x === undefined) { if (gpsSet) game.gps.clear(); gpsSet = false; return; }
        game.gps.setDestination(x, z, { blip: false, ...o }); gpsSet = true;
      },
      say(o = {}) { return Promise.resolve(game.ui.showDialogue({ speaker: o.speaker || def.giver, lines: o.lines || [] })).then(() => (ctx.active ? undefined : new Promise(() => {}))); },
      spawnVehicle(type, o = {}) { const v = game.vehicles.spawn(type, o); res.vehicles.push({ v, keep: !!o.keep }); return v; },
      spawnPed(o = {}) { let ped = null; try { ped = game.peds && game.peds.spawn ? game.peds.spawn({ behaviour: 'stand', ...o }) : null; } catch (err) { ped = null; } if (ped) res.peds.push({ ped, keep: !!o.keep }); return ped; },
      every(fn) { const t = { fn: safe(fn, 'every()') }; res.tickers.push(t); return () => drop(res.tickers, t); },
      after(seconds, fn) { const t = { t: Math.max(0, +seconds || 0), fn: safe(fn, 'after()') }; res.timers.push(t); return () => drop(res.timers, t); },
      on(evt, fn) { const g = safe(fn, `on('${evt}')`); bus.on(evt, g); const e = { evt, g }; res.offs.push(e); return () => { bus.off(evt, g); drop(res.offs, e); }; },
      cleanup(fn) { if (typeof fn !== 'function') return; if (ctx.active) res.cleanups.push(fn); else { try { fn(); } catch (err) { /* ignore */ } } },
      pass(o = {}) {
        if (!ctx.active) return;
        const reward = Math.max(0, Math.round(o.reward ?? def.reward ?? 0));
        ctx._end('passed'); completed.add(def.id);
        try { game.ui.banner({ kind: 'mission-pass', title: o.title || def.title, subtitle: o.subtitle || '', reward }); } catch (err) { /* ignore */ }
        play('mission-pass');
        if (reward) game.addMoney(reward, def.title);
        bus.emit('job:passed', { id: def.id, reward });
      },
      fail(reason = 'It all went sideways') {
        if (!ctx.active) return;
        ctx._end('failed');
        try { game.ui.banner({ kind: 'mission-fail', title: def.title, subtitle: String(reason) }); } catch (err) { /* ignore */ }
        play('mission-fail');
        bus.emit('job:failed', { id: def.id, reason: String(reason) });
      },
      _end(outcome) {
        if (!ctx.active) return;
        ctx.active = false; ctx.outcome = outcome;
        if (active === ctx) active = null;
        for (let i = res.cleanups.length - 1; i >= 0; i--) { try { res.cleanups[i](outcome); } catch (err) { console.warn(err); } }
        for (const e of res.offs) bus.off(e.evt, e.g);
        for (const m of res.markers) { try { m.remove(); } catch (err) { /* ignore */ } }
        for (const b of res.blips) { try { b.remove(); } catch (err) { /* ignore */ } }
        if (gpsSet) { try { game.gps.clear(); } catch (err) { /* ignore */ } gpsSet = false; }
        for (const { ped, keep } of res.peds) if (!keep) { try { ped.remove(); } catch (err) { /* ignore */ } }
        for (const { v, keep } of res.vehicles) if (!keep && !v.removed && game.player.vehicle !== v) v.dispose();
        for (const k in res) res[k].length = 0;
        game.hud.setObjective(null); game.hud.setTimer(null); game.hud.setProgress(null); game.hud.prompt(null);
        timeLeft = null; onExpire = null;
      },
      _tick(dt) {
        ctx.elapsed += dt;
        if (timeLeft !== null) {
          timeLeft -= dt;
          if (timeLeft <= 0) { const fn = onExpire; timeLeft = null; onExpire = null; game.hud.setTimer(null); if (fn) safe(fn, 'timer')(); else ctx.fail('Out of time'); if (!ctx.active) return; }
          else game.hud.setTimer(timeLeft);
        }
        for (let i = res.timers.length - 1; i >= 0; i--) { const t = res.timers[i]; t.t -= dt; if (t.t <= 0) { res.timers.splice(i, 1); t.fn(); if (!ctx.active) return; } }
        for (let i = 0; i < res.tickers.length; i++) { const t = res.tickers[i]; t.fn(dt); if (!ctx.active) return; if (res.tickers[i] !== t) i--; }
      },
    };
    return ctx;
  }

  function start(id, opts = {}) {
    const def = defs.get(id);
    if (!def || game.state !== 'playing') return null;
    if (active) { if (opts.force) abort('replaced'); else { toast(`Finish "${active.def.title}" first`, 'warn'); return null; } }
    if (!opts.force && ((completed.has(id) && !def.repeatable) || !available(def))) return null;
    const ctx = makeCtx(def, opts);
    active = ctx;
    bus.emit('job:started', { id });
    play('mission-start');
    try { const r = def.start(ctx); if (r && r.then) r.then(null, (err) => { console.error(err); if (ctx.active) ctx.fail('Something went sideways'); }); }
    catch (err) { console.error(`[activities] "${id}" threw`, err); if (ctx.active) ctx.fail('Something went sideways'); return null; }
    return ctx.active ? ctx : null;
  }
  function abort(reason = 'Abandoned') {
    const ctx = active; if (!ctx) return false;
    ctx._end('aborted');
    bus.emit('job:failed', { id: ctx.id, reason, aborted: true });
    return true;
  }

  // a bare phone board, only wired when nobody else owns the phone
  let phoneWired = false;
  function wirePhone(statRows) {
    if (phoneWired) return; phoneWired = true;
    bus.on('input:phone', () => {
      if (game.state !== 'playing' || game.ui.blocking) return;
      const jobs = list().map((j) => ({ id: j.id, title: j.title, giver: j.giver, blurb: j.blurb, reward: j.reward, kind: j.kind, done: j.done }));
      if (active) jobs.unshift({ id: '__abandon', title: `Abandon "${active.def.title}"`, giver: 'On the clock', kind: active.def.kind, blurb: 'Walk away from the gig you are on.', reward: 0, done: false });
      game.ui.showPhone({ jobs, stats: [] });          // (our own counts are appended by the showPhone wrapper in index.js)
    });
    bus.on('phone:start-job', ({ id } = {}) => { if (id === '__abandon') abort('Abandoned'); else start(id, { from: 'phone' }); });
    bus.on('game:quit', () => { if (active) abort('quit'); });
  }

  return {
    local: true, register, list, start, abort, completed,
    get active() { return active; },
    update(dt) { if (active) active._tick(dt); },
    wirePhone,
  };
}
