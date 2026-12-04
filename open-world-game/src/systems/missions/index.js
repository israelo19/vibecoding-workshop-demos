// Marlow Bay — MISSIONS: the job framework (game.jobs), the phone job board, the first minutes and the story jobs.
//
// game.jobs = { register(def), list(), start(id), abort(reason), active, completed }   — see ./framework.js for the
// full ctx a job script gets. Other systems register their gigs with game.jobs.register(def) at any time.
// Test hooks live on window.__game.jobsDebug (see ./debug.js).
import { createJobs } from './framework.js';
import { createPhoneBoard } from './phone.js';

async function optional(path) {
  try { return await import(path); } catch (err) { console.warn(`[missions] ${path} failed to load:`, err); return null; }
}

export default async function install(game) {
  const [capMod, actMod] = await Promise.all([optional('./captions.js'), optional('./actors.js')]);
  const captions = capMod && capMod.createCaptions ? capMod.createCaptions(game) : null;
  const actors = actMod && actMod.createActors ? actMod.createActors(game) : null;

  // optional parts (story, intro): each one is loaded on its own so a problem in one never takes the board down
  const parts = {};
  const extraSave = () => { const o = {}; for (const [k, p] of Object.entries(parts)) if (p && p.save) o[k] = p.save(); return o; };
  const extraLoad = (o) => { for (const [k, p] of Object.entries(parts)) if (p && p.load) p.load((o && o[k]) || null); };

  const jobs = createJobs(game, { captions, actors });
  game.jobs = jobs;
  game.save.register('jobs', { save: () => ({ ...jobs.save(), extra: extraSave() }), load: (json) => { jobs.load(json); extraLoad(json && json.extra); } });

  const phone = createPhoneBoard(game, jobs);
  jobs.phone = phone;

  const [storyMod, introMod, debugMod] = await Promise.all([optional('./story.js'), optional('./intro.js'), optional('./debug.js')]);
  if (storyMod && storyMod.registerStory) { try { parts.story = storyMod.registerStory(game, jobs, { actors }); } catch (err) { console.warn('[missions] story failed to register', err); } }
  if (introMod && introMod.createIntro) { try { parts.intro = introMod.createIntro(game, jobs, { captions }); } catch (err) { console.warn('[missions] intro failed', err); } }
  if (debugMod && debugMod.createDebug) { try { game.jobsDebug = debugMod.createDebug(game, jobs, { ...parts, captions, actors }); } catch (err) { console.warn('[missions] debug hooks failed', err); } }

  game.bus.on('game:started', ({ newGame } = {}) => {
    if (newGame) { jobs.reset(); for (const p of Object.values(parts)) if (p && p.reset) p.reset(); }
    for (const p of Object.values(parts)) if (p && p.started) p.started(!!newGame);
  });
  game.bus.on('game:quit', () => { if (jobs.active) jobs.abort('quit'); if (captions) captions.clear(); });

  const perf = { ms: 0, n: 0 };
  game.systems.add({
    name: 'missions',
    update(dt) {
      const t0 = performance.now();
      jobs.update(dt);
      for (const k in parts) { const p = parts[k]; if (p && p.update) p.update(dt); }
      perf.ms += performance.now() - t0; perf.n++;
    },
    lateUpdate(dt) {
      const t0 = performance.now();
      if (actors) actors.update(dt);
      if (captions) captions.update(dt);
      perf.ms += performance.now() - t0;
    },
    perf,
  });
}
