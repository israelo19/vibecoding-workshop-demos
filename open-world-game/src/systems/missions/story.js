// Marlow Bay — the story: registers the five story jobs and keeps their givers standing where they belong
// (Mama Tide outside her shack, Dex at his garage, Captain Ines on Berth 3). Walk up to one who has work for you
// and press E — or take the job from the phone; both start the same script.
import { createPlaces } from './places.js';
import { CAST, castDriver } from './cast.js';
import firstShift from './jobs/first-shift.js';
import hotPlates from './jobs/hot-plates.js';
import borrowedTime from './jobs/borrowed-time.js';
import slowBoat from './jobs/slow-boat.js';
import longWayHome from './jobs/long-way-home.js';

export const STORY_IDS = ['first-shift', 'hot-plates', 'borrowed-time', 'slow-boat', 'long-way-home'];

export function registerStory(game, jobs, { actors } = {}) {
  const P = createPlaces(game);
  const givers = {};
  const story = {
    P, ids: STORY_IDS, givers,
    /** the giver standing in the world (so a job never spawns a second Mama Tide) */
    giver(who, o = {}) { const g = givers[who]; if (g && g.actor && o.greet) g.actor.emote('wave', 2.4); return g ? g.actor : null; },
    hideGivers(hide) { for (const g of Object.values(givers)) if (g.actor) g.actor.hidden = !!hide; },
  };
  const teach = (...args) => (typeof jobs.teach === 'function' ? jobs.teach(...args) : false);
  const helpers = { P, CAST, castDriver, teach, story };
  for (const make of [firstShift, hotPlates, borrowedTime, slowBoat, longWayHome]) jobs.register(make(game, helpers));

  // ---------------------------------------------------------------- the givers, out in the world
  const SPOTS = [
    { who: 'mama', poi: 'mama-tide', dx: 2.2, dz: 1.0, jobs: ['first-shift', 'hot-plates'] },
    { who: 'dex', poi: 'garage', dx: -3.4, dz: 1.2, jobs: ['borrowed-time', 'long-way-home'] },
    { who: 'ines', poi: 'dock', dx: 3, dz: 6, jobs: ['slow-boat'] },
  ];
  if (actors) {
    for (const s of SPOTS) {
      const p = P.poi(s.poi);
      if (!p) continue;
      // offsets are given in the place's own frame (dz = out towards the street)
      const h = p.heading || 0, c = Math.cos(h), sn = Math.sin(h);
      const x = p.x + s.dx * c + s.dz * sn, z = p.z - s.dx * sn + s.dz * c;
      const actor = actors.spawn({ ...CAST[s.who], x, z, heading: h });
      givers[s.who] = { ...s, name: CAST[s.who].name, x, z, actor, marker: null, offer: null };
    }
  }

  let poll = 0, talk = null;
  function offerOf(g) {
    if (jobs.active) return null;
    for (const id of g.jobs) { const d = jobs.get(id); if (d && !jobs.completed.has(id) && jobs.isAvailable(id)) return d; }
    return null;
  }
  function update(dt) {
    poll -= dt;
    if (poll > 0) return;
    poll = 0.25;
    const p = game.player;
    let nearest = null;
    for (const g of Object.values(givers)) {
      const offer = game.state === 'playing' ? offerOf(g) : null;
      if ((offer ? offer.id : null) !== (g.offer ? g.offer.id : null)) {
        g.offer = offer;
        if (g.marker) { g.marker.remove(); g.marker = null; }
        if (offer) g.marker = game.markers.add({ x: g.x, z: g.z, kind: 'mission', radius: 1.7, label: `${g.name} — ${offer.title}` });
      }
      if (offer && p.state === 'foot' && Math.hypot(p.pos.x - g.x, p.pos.z - g.z) < 4.2) nearest = g;
    }
    if (nearest !== talk) {
      talk = nearest;
      jobs.setPrompt('talk', talk ? { key: 'E', label: `Talk to ${talk.name}` } : null);
    }
  }
  game.bus.on('input:interact', () => {
    if (!talk || !talk.offer || jobs.active || game.ui.blocking) return;
    const id = talk.offer.id;
    jobs.setPrompt('talk', null); talk = null;
    jobs.start(id, { from: 'giver' });
  });

  story.update = update;
  story.reset = () => { poll = 0; };
  return story;
}
