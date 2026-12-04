// "Slow Boat" — Captain Ines. Tail a teal delivery van from Mercado Hall to the docks without being noticed.
// A "Suspicion" bar fills when you crowd the van, lean on the horn or crash nearby, and drains when you hang back.
// Lose sight of it for too long and the job is over.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TEAL = '#19A7A8';

export default function slowBoat(game, { P, CAST, castDriver }) {
  return {
    id: 'slow-boat', title: 'Slow Boat', giver: 'Captain Ines', kind: 'odd-job', reward: 380, order: 4,
    requires: ['hot-plates'],
    blurb: 'A teal van leaves Mercado Hall every afternoon and slips down to the docks. Follow it. Do not introduce yourself.',

    async start(ctx) {
      const world = game.world;
      const market = P.poi('market');
      const berth = P.poi('dock');
      // The van's whole route is planned first, so it can be parked facing the way it will leave — and the player's
      // waiting spot put BEHIND it (a van that U-turns straight past its tail gives the game away at once).
      const dest = { x: berth.x - 6, z: berth.z };
      const r0 = world.nearestRoad(market.x, market.z) || { x: market.x, z: market.z + 10 };
      let path = P.route([[r0.x, r0.z], [90, 70], [dest.x, dest.z]], { lane: true });
      if (path.length < 2) path = [[r0.x, r0.z], [dest.x, dest.z]];
      const p0 = P.along(path, 6);
      const start = { x: p0.x, z: p0.z, heading: p0.heading };
      path = [[start.x, start.z], ...path.slice(p0.index + 1)];
      const fwd = { x: Math.sin(start.heading), z: Math.cos(start.heading) };

      await ctx.say({ speaker: 'Captain Ines', lines: [
        'Captain Ines, harbour pilot. Mama Tide says you can drive and keep your mouth shut. I only need the first one.',
        'A teal Porter Van loads up at Mercado Hall every afternoon and creeps down to my docks. No paperwork. NOTHING moves on my quay without paperwork.',
        'Follow it and tell me which berth. Stay back, stay quiet — and for the love of the tide, do not touch the horn.',
      ] });

      // ---- 1. find the van outside the market
      ctx.step('to-market');
      const vs = P.clearSpot(start.x, start.z, start.heading, 5);
      const van = ctx.spawnVehicle('van', { x: vs.x, z: vs.z, heading: start.heading, color: TEAL });
      van.locked = true;                                   // nobody is taking this one
      const who = castDriver(game, 'vanDriver');
      if (who.group) game.vehicles.setDriver(van, who); else van.driver = who;
      van.controls.handbrake = 1;
      const vanBlip = ctx.blip({ x: van.pos.x, z: van.pos.z, kind: 'mission', label: 'The teal van' });
      // "pull up near it": the ring behind the van is the tidy place to wait, but stopping anywhere in sight of it will do —
      // whichever way you came down the street
      const wait = { x: vs.x - fwd.x * 30, z: vs.z - fwd.z * 30 };
      const sightFilter = (c) => c.tag === 'building' && c.y1 > 3;
      const ring = ctx.marker({ x: wait.x, z: wait.z, radius: 7, kind: 'dest', label: 'Mercado Hall', vehicleOnly: true });
      ctx.gps(wait.x, wait.z, { label: 'Mercado Hall' });
      const objGo = () => ctx.objective(game.player.vehicle ? 'Drive to Mercado Hall and pull up near the teal van' : 'Grab a car and get to Mercado Hall');
      objGo();
      const stopObj = ctx.every(objGo);
      await ctx.waitFor(() => {
        const pv = game.player.vehicle;
        if (!pv || Math.abs(pv.speed) > 2.5) return false;
        const d = Math.hypot(pv.pos.x - van.pos.x, pv.pos.z - van.pos.z);
        return ring.inside || (d < 44 && world.colliders.lineOfSight(pv.pos.x, pv.pos.z, van.pos.x, van.pos.z, sightFilter));
      }, { label: 'park-near-van', at: () => ({ x: wait.x, z: wait.z, r: 7, stop: true }), cheat: () => ctx._cheatTo(wait.x, wait.z, start.heading, { vehicleOnly: true }) });
      stopObj(); ring.remove(); ctx.gps(null);
      game.audio.play('checkpoint');

      // ---- 2. the tail
      ctx.step('tail');
      const total = P.length(path);
      const brain = ctx.driver(van, { style: 'calm', speed: 11.5, obeyLights: true, avoid: true });
      brain.pause(true);
      ctx.call({ speaker: 'Captain Ines', lines: ['That\'s the one. Give it room — a boat-length. A LONG boat.'] });
      ctx.objective('It is about to pull out — let it get ahead, then follow');
      ctx.progress('Suspicion', 0);
      // the van sets off a moment later — once you are pointing the way it is going (nobody should have to start a
      // tail with a three-point turn while the quarry drives away); it will not wait for ever, though
      let vanGo = false, goT = 0, turnHint = false;

      // `settled`: the tail proper starts once the van is under way and there is daylight between you. Until then
      // being close does not count (you were parked beside it, after all) and it cannot be "lost".
      let sus = 0, peak = 0, lost = 0, losing = false, mood = 'start', said = 0, half = false, hornCool = 0, nagT = 0, settled = false, tailT = 0;
      const from = { x: van.pos.x, z: van.pos.z };
      const bump = (n, text) => { sus = clamp(sus + n, 0, 1.01); if (text) ctx.toast(text, 'warn'); };
      ctx.on('player:horn', () => {
        if (hornCool > 0) return;
        hornCool = 1.2; bump(0.34, 'The horn! Suspicion way up');
        ctx.call({ speaker: 'Van driver', lines: ['…is somebody honking at ME?'] });
      });
      ctx.on('vehicle:crash', ({ vehicle, other, speed }) => {
        if (vehicle !== game.player.vehicle) return;
        if (other === van) { bump(0.6, 'You hit the van!'); return; }
        if (speed > 6 && Math.hypot(vehicle.pos.x - van.pos.x, vehicle.pos.z - van.pos.z) < 55) bump(0.18, 'That crash turned heads');
      });
      let arrived = false;
      const stopTail = ctx.every((dt) => {
        const p = game.player, me = p.vehicle || p;
        vanBlip.x = van.pos.x; vanBlip.z = van.pos.z;
        if (hornCool > 0) hornCool -= dt;
        const d = Math.hypot(me.pos.x - van.pos.x, me.pos.z - van.pos.z);
        const sees = d < 26 || (d < 120 && world.colliders.lineOfSight(me.pos.x, me.pos.z, van.pos.x, van.pos.z, sightFilter));
        tailT += dt;
        if (!vanGo) {
          const pv = p.vehicle;
          const facing = !pv || Math.cos(pv.heading - van.heading) > 0.3;
          if ((tailT > 2.6 && facing) || tailT > 16) { vanGo = true; brain.pause(false); brain.setPath(path); van.controls.handbrake = 0; if (turnHint) ctx.objective('There it goes — let it get ahead, then follow'); }
          else if (tailT > 2.6 && !turnHint) { turnHint = true; ctx.objective('It is leaving the other way — swing round and get ready'); }
        } else goT += dt;
        // (if you parked ahead of it, the tail only starts once it has driven past you)
        const behind = (me.pos.x - van.pos.x) * Math.sin(van.heading) + (me.pos.z - van.pos.z) * Math.cos(van.heading) < -4;
        if (!settled && ((Math.hypot(van.pos.x - from.x, van.pos.z - from.z) > 16 && d > 22 && behind) || goT > 18)) settled = true;
        let next = settled ? 'ok' : 'start';
        if (!settled) { /* still pulling out */ }
        else if (d < 15) { sus += dt * (0.2 + 0.5 * (1 - d / 15)); next = 'close'; }
        else if (d < 21) { sus += dt * 0.045; next = 'close'; }
        else if (sees) sus -= dt * 0.06;
        sus = clamp(sus, 0, 1.01);
        if (sus > peak) peak = sus;
        ctx.progress('Suspicion', sus);
        if (sus >= 1) { ctx.fail('The van driver made you'); return; }
        // losing sight
        if (!sees && settled) { lost += dt; next = 'far'; } else lost = 0;
        if (lost > 1.2 && !losing) { losing = true; ctx.timer(12, () => ctx.fail('You lost the van')); }
        else if (losing && sees) { losing = false; ctx.timer(null); }
        if (next !== mood) {
          mood = next;
          if (next !== 'start') ctx.objective(next === 'close' ? 'Too close — drop back before the driver notices' : next === 'far' ? 'You are losing the van — close up!' : 'Tail the van — stay back and stay quiet');
        }
        // banter
        const done = total > 0 ? clamp(((brain.s ?? 0) - (brain.lapBase ?? 0)) / total, 0, 1) : 0;
        const along = Number.isFinite(done) && done > 0 ? done : clamp(1 - Math.hypot(van.pos.x - dest.x, van.pos.z - dest.z) / Math.max(1, Math.hypot(path[0][0] - dest.x, path[0][1] - dest.z)), 0, 1);
        if (!half && along > 0.42) {
          half = true;
          ctx.call({ speaker: 'Captain Ines', lines: ['Where is it now? …Heading for MY quay. I knew it.', 'A month I\'ve been saying "smugglers" and everybody laughed. Nobody is laughing now. Stay on it.'] });
        }
        nagT -= dt;
        if (next === 'close' && nagT <= 0 && said < 3) { nagT = 9; said++; ctx.call({ speaker: 'Captain Ines', lines: [['Back OFF. You\'re tailing it, not towing it.', 'I can hear you crowding it from here.', 'Further back! Think of a very long boat.'][said - 1]] }); }
        // a van that is properly stuck gets nudged on while nobody is looking
        if ((brain.stuckFor || 0) > 9 && !sees) { const q = P.along(path, along * total + 14); if (P.clearOfVehicles(q.x, q.z, 3)) { van.teleport(q.x, q.z, q.heading); brain.setPath([[q.x, q.z], ...path.slice(q.index + 1)]); } }
        if (!arrived && (brain.done || Math.hypot(van.pos.x - dest.x, van.pos.z - dest.z) < 9)) arrived = true;
      });
      await ctx.waitFor(() => arrived, { label: 'van-arrives', cheat: () => {
        // debug skip: put the van at the berth and the player a polite distance behind it
        van.teleport(dest.x, dest.z, Math.PI / 2); brain.setPath([[dest.x, dest.z], [dest.x + 1, dest.z]]);
        ctx._cheatTo(dest.x - 34, dest.z + 4, Math.PI / 2, {});
        sus = Math.min(sus, 0.2);
      } });

      // ---- 3. watch it unload
      ctx.step('stakeout');
      brain.pause(true);
      van.controls.handbrake = 1;
      ctx.objective('Stop where you can see the van — and keep your distance');
      const mama = ctx.actor({ ...CAST.mama, x: dest.x + 5, z: dest.z + 5, heading: -Math.PI / 2, greet: false });
      const sal = ctx.actor({ ...CAST.sal, x: dest.x + 6.5, z: dest.z - 4, heading: -Math.PI / 2, greet: false });
      let watch = 0;
      await ctx.waitFor((dt) => {
        const me = game.player.vehicle || game.player;
        const d = Math.hypot(me.pos.x - van.pos.x, me.pos.z - van.pos.z);
        const still = !game.player.vehicle || Math.abs(game.player.vehicle.speed) < 1.2;
        watch = still && d > 16 && d < 75 ? watch + dt : 0;
        return watch > 1.6;
      }, { label: 'stakeout', cheat: () => { const v = game.player.vehicle; if (v) { v.vel.set(0, 0, 0); v.speed = 0; } } });
      stopTail();
      ctx.timer(null); ctx.progress(null); ctx.objective(null);

      // ---- 4. pay-off
      ctx.step('payoff');
      if (mama) mama.emote('wave', 6);
      if (sal) sal.emote('cheer', 6);
      const me = game.player.name && game.player.name !== 'Newcomer' ? game.player.name : 'You';
      await ctx.say({ speaker: 'Captain Ines', lines: [
        'Berth 3. Right under my nose. What are they unloading? Crates? Barrels? Speak up!',
        { speaker: me, text: 'Balloons. Paper lanterns. A cake the size of a dinghy. And a banner: "HAPPY 60th, CAPTAIN".' },
        '…',
        { speaker: 'Mama Tide', text: 'INES! Get off this line, you will ruin it! And YOU — you tailed the party van? I am almost proud.' },
        'I have spent a month staking out my own birthday. Nobody tells Sergeant Bram.',
      ] });
      const quiet = peak < 0.35;
      ctx.pass({ reward: 380 + (quiet ? 70 : 0), subtitle: quiet ? 'Never noticed — a ghost in the mirrors' : `Suspicion peaked at ${Math.round(peak * 100)}%` });
    },
  };
}
