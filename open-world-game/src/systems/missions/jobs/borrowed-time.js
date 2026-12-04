// "Borrowed Time" — Dex. A repo job: find a plum Brawler V8 parked somewhere in Palm Heights (a search area and a
// tracker that warms up as you close in), take it, and get it to Dex's Garage in one piece while the owner's friends
// give chase in a red 4x4.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const PLUM = '#6B3E75';

export default function borrowedTime(game, { P, CAST, castDriver, story }) {
  return {
    id: 'borrowed-time', title: 'Borrowed Time', giver: 'Dex', kind: 'repo', reward: 320, order: 3,
    requires: ['hot-plates'],
    blurb: 'A plum Brawler V8 is eleven payments behind and hiding somewhere in Palm Heights. Find her, bring her to Dex — gently.',

    async start(ctx) {
      const world = game.world;
      const garage = P.poi('garage');
      const bay = garage.vehicleSpot || P.kerb(garage);

      await ctx.say({ speaker: 'Dex', lines: [
        'You\'re Mama Tide\'s driver? I\'m Dex. I fix cars. I prefer them to people — cars only lie about mileage.',
        'A customer of mine stopped paying for a plum Brawler V8. Eleven months. The car is mortified.',
        'She\'s parked somewhere in Palm Heights. Bring her to my garage in one piece. Her owner has friends, and the friends have opinions.',
      ] });

      // ---- 1. somewhere in Palm Heights…
      ctx.step('search');
      const spot = P.parkingIn('heights', { kind: 'kerb' }) || P.parkingIn('heights') || { x: -337, z: -392, heading: Math.PI / 2 };
      const car = ctx.spawnVehicle('muscle', { x: spot.x, z: spot.z, heading: spot.heading, color: PLUM });
      const ang = Math.random() * Math.PI * 2, off = 18 + Math.random() * 22;
      const area = { x: spot.x + Math.sin(ang) * off, z: spot.z + Math.cos(ang) * off, r: 62 };
      const ring = ctx.marker({ x: area.x, z: area.z, radius: area.r, kind: 'mission', color: PLUM, label: 'Search area — Palm Heights', beam: false });
      ctx.gps(area.x, area.z, { label: 'Search area', blip: false });
      const objSearch = () => ctx.objective(game.player.vehicle || found ? 'Find the plum Brawler V8 parked in Palm Heights' : 'Grab a ride — the plum Brawler is somewhere in Palm Heights');
      let found = false, carBlip = null;
      objSearch();
      const stopSearch = ctx.every(() => {
        const p = game.player;
        const d = Math.hypot(p.pos.x - car.pos.x, p.pos.z - car.pos.z);
        ctx.progress('Tracker signal', clamp(1 - (d - 10) / 190, 0.02, 1));
        if (!found) objSearch();
        if (!found && d < 30) {
          found = true;
          ring.remove(); ctx.gps(null);
          carBlip = ctx.blip({ x: car.pos.x, z: car.pos.z, kind: 'pickup', label: 'The plum Brawler' });
          game.audio.play('checkpoint');
          ctx.toast('There she is — plum, loud, and parked like she owns the street');
          ctx.objective('Take the plum Brawler V8');
        }
      });
      await ctx.board(car, { blip: false, lost: 'The Brawler is gone' });
      stopSearch();
      if (!found) { ring.remove(); ctx.gps(null); }
      if (carBlip) carBlip.remove();
      ctx.progress(null);

      // ---- 2. …and her owner's friends
      ctx.step('chase');
      ctx.needVehicle(car, { grace: 25, leash: 120, hint: 'Get back in the Brawler', left: 'You left the Brawler behind', lost: 'The Brawler is gone' });
      let witnesses = 0;
      try { witnesses = (game.peds && game.peds.countNear && game.peds.countNear(car.pos.x, car.pos.z, 30)) || 0; } catch (err) { witnesses = 0; }
      if (witnesses > 0 && game.heat && typeof game.heat.add === 'function') { try { game.heat.add(1, 'theft'); } catch (err) { /* ignore */ } ctx.toast('Somebody saw that — the Harbour Patrol will hear about it', 'warn'); }

      // the friends arrive along the street, from the side away from the garage
      const r = world.nearestRoad(car.pos.x, car.pos.z);
      const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
      const cands = [1, -1].map((s) => world.nearestRoad(r.x + fx * 75 * s, r.z + fz * 75 * s)).filter(Boolean);
      cands.sort((a, b) => Math.hypot(b.x - bay.x, b.z - bay.z) - Math.hypot(a.x - bay.x, a.z - bay.z));
      const from = cands[0] || { x: r.x - fx * 60, z: r.z - fz * 60 };
      const chaser = ctx.spawnVehicle('suv', { x: from.x, z: from.z, heading: Math.atan2(car.pos.x - from.x, car.pos.z - from.z), color: '#C9573A', parked: false });
      const friend = castDriver(game, 'gary');
      if (friend.group) game.vehicles.setDriver(chaser, friend); else chaser.driver = friend;
      const brain = ctx.driver(chaser, { style: 'pursuit', speed: 23, avoid: true });
      const chaseBlip = ctx.blip({ x: chaser.pos.x, z: chaser.pos.z, kind: 'police', label: 'Gary\'s friends' });
      ctx.call({ speaker: 'Dex', lines: ['That\'s her! Oh — the friends. I may have undersold the friends.', 'Red Headland 4x4, in your mirrors, about now. Do NOT let them scratch her.'] });

      ctx.objective('Bring the Brawler to Dex\'s Garage — in one piece');
      ctx.gps(bay.x, bay.z, { label: 'Dex\'s Garage' });
      const TAUNTS = ['That is GARY\'S car!', 'He was GOING to pay! Probably!', 'Eleven months is basically nothing!', 'Gary is very sensitive about this!', 'You\'re upsetting the car!'];
      let aim = 0, taunt = 9, tauntN = 0, boxed = 0, stuck = 0;
      ctx.every((dt) => {
        const target = game.player.vehicle || game.player;
        aim -= dt;
        if (aim <= 0) { aim = 0.25; brain.setTarget(target.pos.x, target.pos.z); }
        chaseBlip.x = chaser.pos.x; chaseBlip.z = chaser.pos.z;
        const d = Math.hypot(chaser.pos.x - car.pos.x, chaser.pos.z - car.pos.z);
        ctx.progress('Condition', clamp((car.health - 30) / 70, 0, 1));
        if (car.health <= 30) { ctx.fail('Dex wanted a car, not a kit of parts'); return; }
        // boxed in: they are on your bumper and you have stopped
        if (game.player.vehicle === car && d < 9 && Math.abs(car.speed) < 1.2) boxed += dt; else boxed = Math.max(0, boxed - dt * 2);
        if (boxed > 6) { ctx.fail('Boxed in — Gary\'s friends took the keys back'); return; }
        taunt -= dt;
        if (taunt <= 0 && d < 45) { taunt = 13; ctx.call({ speaker: 'Gary\'s friends', lines: [TAUNTS[tauntN++ % TAUNTS.length]] }); }
        // a chaser that has lost the plot gets put back on the road behind you (never in view)
        stuck = (brain.stuckFor || 0) > 6 || d > 260 ? stuck + dt : 0;
        if (stuck > 3 && d > 90) {
          const back = world.nearestRoad(car.pos.x - Math.sin(car.heading) * 70, car.pos.z - Math.cos(car.heading) * 70);
          if (back && P.clearOfVehicles(back.x, back.z, 3)) { chaser.teleport(back.x, back.z, Math.atan2(car.pos.x - back.x, car.pos.z - back.z)); stuck = 0; }
        }
      });
      await ctx.arrive({ x: bay.x, z: bay.z, radius: 6.5, kind: 'garage', label: 'Dex\'s Garage', vehicle: car, stop: 3.5, heading: (bay.heading || 0) + Math.PI, gps: false });

      // ---- 3. pay-off
      ctx.step('payoff');
      ctx.gps(null);
      brain.release(); chaseBlip.remove();
      ctx.needVehicle(null);
      ctx.objective(null); ctx.progress(null);
      if (story) story.giver('dex', { greet: true });
      // the shutter comes down: whatever the patrol thought it saw, it did not see it here
      try { if (game.heat && game.heat.level > 0 && typeof game.heat.clear === 'function') { game.heat.clear('mission'); ctx.toast('Dex pulls the shutter down — the Harbour Patrol drives straight past'); } } catch (err) { /* ignore */ }
      const health = Math.round(car.health);
      await ctx.say({ speaker: 'Dex', lines: [
        'There she is. Hello, gorgeous. …I was talking to the car.',
        health > 93 ? 'Not a mark on her. Are you sure anybody chased you?' : health > 60 ? 'A few new dents. I\'ll tell her they\'re freckles.' : 'She looks like she lost an argument with a lighthouse. She\'s home, though.',
        { speaker: 'Gary\'s friends', text: 'Tell Gary we TRIED! …Can we get a lift back to the Heights?' },
        'Here\'s your cut. And if your own ride ever needs to look this good — Fresh Coat, on Cooper Street. Tell them Dex sent you.',
      ] });
      const bonus = Math.round(clamp((health - 30) / 70, 0, 1) * 10) * 10;
      ctx.pass({ reward: 320 + bonus, subtitle: health > 93 ? 'Delivered without a scratch' : `Delivered — ${health}% of her, anyway` });
    },
  };
}
