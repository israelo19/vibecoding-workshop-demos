// Marlow Bay — ACTIVITIES: Mama Tide's deliveries. A repeatable, timed run with a fresh set of drops every time,
// in any order you like; it pays per drop plus a bonus for every second left on the clock.
import { clamp, kerbside, settle, fmtTime, money } from './lib.js';

const NOUN = { house: 'House', bungalow: 'Bungalow', apartment: 'Flat', shopfront: 'Shop', hotel: 'Hotel', office: 'Office', warehouse: 'Warehouse', 'tower-glass': 'Office tower', 'tower-deco': 'Old tower', 'beach-bar': 'Beach bar', 'market-hall': 'Market stall', 'police-station': 'Front desk', garage: 'Workshop', 'taxi-depot': 'Dispatch office' };
const ORDERS = ['fish tacos', 'chowder', 'grilled snapper', 'crab rolls', 'pepper prawns', 'plantain and cod', 'the Thursday special', 'two of everything'];
const START = ["Mama Tide: 'Hot bags, hot wheels. If the chowder arrives cold, so do you.'", "Mama Tide: 'Every door on that list is hungry. Go, go, go.'", "Mama Tide: 'Do not open the bags. I count the prawns.'", "Mama Tide: 'Fast, but no heroics — the sauce travels badly.'"];
const THANKS = ['Still steaming!', 'Tell Mama Tide she is a saint.', 'That was quick!', 'Oh, it smells incredible.', 'You are new! Welcome to the bay.', 'Exactly on time.'];

export function createDelivery(A) {
  const { game, world } = A;
  const rnd = (arr) => arr[Math.floor(A.rng() * arr.length) % arr.length];
  const mama = world.poi('mama-tide') || (world.pois || []).find((p) => /mama/i.test(p.label || '')) || world.poi('diner') || null;
  const home = mama ? kerbside(world, mama.x, mama.z, 2.2) : { x: 46, z: 258, heading: Math.PI / 2 };
  let run = null;

  /** n doors around town: a decent ride from the diner and from each other */
  function pickDrops(n, ox, oz) {
    const pool = (world.buildings || []).filter((b) => b.door && NOUN[b.style] && !b.poi);
    const out = [];
    for (let guard = 0; guard < 600 && out.length < n && pool.length; guard++) {
      const b = pool[Math.floor(A.rng() * pool.length)];
      const d = Math.hypot(b.door.x - ox, b.door.z - oz);
      if (d < 110 || d > 470) continue;
      if (out.some((o) => Math.hypot(o.door.x - b.door.x, o.door.z - b.door.z) < 95)) continue;
      const k = kerbside(world, b.door.x, b.door.z, 2.6);
      if (!k.name || k.dist > k.half + 22) continue;
      const s = settle(world, k.x, k.z, 1.8, 6);
      if (!s.ok) continue;
      out.push({ door: b.door, x: s.x, z: s.z, label: `${NOUN[b.style]} on ${k.name}`, order: rnd(ORDERS), done: false });
    }
    return out;
  }
  function chainLength(drops, ox, oz) {
    const left = drops.slice(); let x = ox, z = oz, L = 0;
    while (left.length) {
      let bi = 0, bd = Infinity;
      left.forEach((d, i) => { const dd = Math.abs(d.x - x) + Math.abs(d.z - z); if (dd < bd) { bd = dd; bi = i; } });
      L += bd; x = left[bi].x; z = left[bi].z; left.splice(bi, 1);
    }
    return L;
  }

  function start(ctx) {
    const p = game.player;
    const n = clamp(4 + Math.floor(A.state.delivery.runs / 3), 4, 6);
    const ox = p.pos.x, oz = p.pos.z;
    const drops = pickDrops(n, home.x, home.z);
    if (drops.length < 2) { ctx.fail('Nobody is hungry right now'); return; }
    const R = run = { ctx, drops, left: drops.length, t: 0, scooter: null, update: (dt) => tick(R, dt) };
    A.addSession(R);
    ctx.cleanup(() => { A.removeSession(R); if (run === R) run = null; });
    // on foot? Mama lends her scooter
    if (!p.vehicle) {
      const s = settle(world, p.pos.x + 1.8, p.pos.z + 0.6, 0.9, 6);
      R.scooter = ctx.spawnVehicle('scooter', { x: s.x, z: s.z, heading: home.heading || 0, color: '#EF6F57' });
      A.toast("Mama Tide: 'Take the scooter. Bring it back with both mirrors.'", 'info');
    } else A.toast(rnd(START), 'info');
    for (const d of drops) {
      d.marker = ctx.marker({ x: d.x, z: d.z, kind: 'dest', radius: 5, label: d.label });
      try { d.ped = ctx.spawnPed({ x: d.door.x, z: d.door.z, behaviour: 'wait' }); } catch (err) { d.ped = null; }
    }
    const seconds = Math.round((chainLength(drops, ox, oz) * 1.1) / 11.5 + drops.length * 8 + (p.vehicle ? 6 : 16));
    R.total = seconds;
    ctx.timer(seconds, () => ctx.fail('The chowder went cold'));
    ctx.progress('Drops', 0);
    retarget(R);
  }
  function retarget(R) {
    const p = game.player.pos;
    let best = null, bd = Infinity;
    for (const d of R.drops) { if (d.done) continue; const dd = Math.hypot(d.x - p.x, d.z - p.z); if (dd < bd) { bd = dd; best = d; } }
    R.target = best;
    if (best) { R.ctx.gps(best.x, best.z, { label: best.label, blip: false }); R.ctx.objective(`Mama Tide's orders — ${R.left} to go · nearest: ${best.label}`); }
  }
  function tick(R, dt) {
    R.t += dt;
    const p = game.player, v = p.vehicle, sp = v ? Math.abs(v.speed) : 0;
    for (const d of R.drops) {
      if (d.done || !d.marker.inside || sp > 4.5) continue;
      d.done = true; R.left--;
      d.marker.remove();
      A.play('checkpoint', { x: d.x, z: d.z });
      if (game.fx) game.fx.burst(d.x, (v ? v.pos.y : p.pos.y) + 1.2, d.z, 0xf7c531, 10, 3);
      try { if (d.ped && d.ped.emote) d.ped.emote('cheer', 3); } catch (err) { /* ignore */ }
      R.ctx.progress('Drops', (R.drops.length - R.left) / R.drops.length);
      if (R.left > 0) { A.toast(`${d.label}: ${d.order} delivered — '${rnd(THANKS)}'`, 'info'); retarget(R); }
      else { finish(R); return; }
    }
    // keep the GPS on the closest door as the player improvises a route
    R.re = (R.re || 0) - dt;
    if (R.re <= 0) { R.re = 1.5; const cur = R.target; retargetQuiet(R, cur); }
  }
  function retargetQuiet(R, cur) {
    const p = game.player.pos;
    let best = null, bd = Infinity;
    for (const d of R.drops) { if (d.done) continue; const dd = Math.hypot(d.x - p.x, d.z - p.z); if (dd < bd) { bd = dd; best = d; } }
    if (best && best !== cur && (!cur || cur.done || bd < Math.hypot(cur.x - p.x, cur.z - p.z) - 35)) retarget(R);
  }
  function finish(R) {
    const ctx = R.ctx, left = Math.max(0, ctx.timeLeft || 0), n = R.drops.length;
    const reward = 30 * n + Math.round(left * 2);
    const D = A.state.delivery;
    D.runs++; D.drops += n; if (left > D.bestLeft) D.bestLeft = +left.toFixed(1);
    ctx.pass({ reward, title: left > R.total * 0.25 ? 'Still steaming' : 'Delivered', subtitle: `${n} drops · ${fmtTime(left, false)} to spare · ${money(30 * n)} + ${money(Math.round(left * 2))} time bonus` });
  }

  // the counter: a marker on the kerb outside Mama Tide's
  if (mama) {
    const s = settle(world, home.x, home.z, 1.6, 6);
    game.markers.add({ x: s.x, z: s.z, kind: 'mission', radius: 3.2, label: "Mama Tide's deliveries", blip: false, beam: false,
      onEnter: () => { if (!A.jobActive()) A.prompt('delivery', { key: 'E', label: "Mama Tide · take a delivery run" }, () => { A.prompt('delivery', null); A.startJob('act-delivery'); }); },
      onExit: () => A.prompt('delivery', null) });
  }

  const jobs = [{
    id: 'act-delivery', title: "Mama Tide's Hot Run", giver: 'Mama Tide', kind: 'delivery', repeatable: true, order: 220, reward: 200,
    blurb: 'A stack of orders, a list of doors and a clock. Any vehicle, any order — it pays per drop, plus a bonus for every second left when the last bag lands.',
    start,
  }];

  return {
    jobs,
    leftovers: () => ({ deliveryRun: run ? 1 : 0 }),
    debug: {
      status: () => (run ? { left: run.left, total: run.drops.length, timeLeft: run.ctx.timeLeft, drops: run.drops.map((d) => ({ label: d.label, x: +d.x.toFixed(1), z: +d.z.toFixed(1), done: d.done })), scooter: !!run.scooter } : null),
      home: () => ({ ...home }),
      /** put the player (and their vehicle) a few metres short of the nearest remaining drop */
      warpNearNext(back = 12) {
        if (!run || !run.target) return false;
        const d = run.target, k = kerbside(world, d.x, d.z, 2.6), h = k.heading || 0;
        const x = d.x - Math.sin(h) * back, z = d.z - Math.cos(h) * back;
        game.teleport(x, z, h);
        return { x, z, heading: h, tx: d.x, tz: d.z };
      },
    },
  };
}
