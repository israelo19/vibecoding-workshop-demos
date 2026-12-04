// "The Long Way Home" — everybody. The finale: Mama Tide's Blue Marlin, rebuilt in secret, has to get from Dex's
// Garage to the sunset party on Lantern Point. Its paperwork ran out in 1989 and the Harbour Patrol has noticed, so:
// out through the docks over the loading ramp, down the pier road past Mama Tide's, north round the roadblock, the
// whole of Corniche Drive, over Lantern Bridge — and home at golden hour with everyone waiting.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const MARLIN = '#2757C9';
const START_H = 16.75, END_H = 18.35;        // the clock is steered so the run always ends at golden hour

export default function longWayHome(game, { P, CAST, story }) {
  return {
    id: 'long-way-home', title: 'The Long Way Home', giver: 'Everyone', kind: 'story', reward: 1000, order: 5,
    requires: ['borrowed-time', 'slow-boat'],
    // A dunk costs the Marlin some paint (the bay fishes her out) and a bust costs a fine and a detour via Harbour Patrol HQ
    // (the patrol leaves a mission car at the kerb outside) — the finale only ends if she is wrecked or abandoned.
    rules: { sea: 'ignore', busted: 'ignore' },
    blurb: 'Mama Tide\'s Blue Marlin has not turned a wheel since 1989. Tonight she goes to Lantern Point — the long way, with the Harbour Patrol in the mirrors.',

    async start(ctx) {
      const world = game.world;
      // heat is scripted here; every call is defensive so the run works with no Harbour Patrol installed
      const heatUp = (n) => { try { const h = game.heat; if (h && typeof h.set === 'function' && !(h.level >= n)) h.set(n, 'mission'); } catch (err) { /* ignore */ } };
      const heatTo = (n) => { try { const h = game.heat; if (h && typeof h.set === 'function') h.set(n, 'mission'); } catch (err) { /* ignore */ } };      // exactly n lamps: eases off as well as up
      const heatOff = () => { try { const h = game.heat; if (h && typeof h.clear === 'function') h.clear('mission'); } catch (err) { /* ignore */ } };
      const garage = P.poi('garage');
      const bay = garage.vehicleSpot || P.kerb(garage);
      const ramp = (world.ramps || []).find((r) => r.x > 380) || P.poi('ramp-3') || { x: 475, z: 196, heading: 0 };
      const shack = P.kerb('mama-tide');
      const point = world.layout && world.layout.point ? world.layout.point : { x: -480, turnZ: 486, turnR: 15 };
      const bridge = world.bridge || { x: -480, z0: 326, z1: 436, y: 3.4 };
      const view = world.nearestRoad(-631, 25) || { x: -636, z: 25 };

      await ctx.say({ speaker: 'Dex', lines: [
        'It\'s done. Two years of evenings. Come to the garage — and wear something nice.',
        { speaker: 'Mama Tide', text: 'He means the Marlin. MY Blue Marlin. Fastest car on the Strand in \'89 — back when the Strand had no speed limit and I had no sense.' },
        { speaker: 'Captain Ines', text: 'The party is on Lantern Point at sunset. The car is the guest of honour. You are the chauffeur.' },
        'One thing. Her registration ran out in 1989, and Sergeant Bram reads number plates for fun. Take the long way.',
      ] });

      // ---- the clock: ease the bay towards golden hour as the run goes on
      const time = game.time, keepScale = time.scale;
      let wantH = START_H;
      time.scale = 0;
      ctx.cleanup(() => { time.scale = keepScale; });
      ctx.every((dt) => {
        let d = wantH - time.hours; if (d > 12) d -= 24; else if (d < -12) d += 24;
        if (Math.abs(d) > 0.004) time.hours = (((time.hours + clamp(d, -dt * 0.55, dt * 0.55)) % 24) + 24) % 24;
      });

      // ---- 1. the car
      ctx.step('to-garage');
      // she waits on the forecourt, nose to the street
      const bh = bay.heading || 0;
      let at = { x: bay.x + Math.sin(bh) * 7.5, z: bay.z + Math.cos(bh) * 7.5 };
      if (!world.blockAt(at.x, at.z) || !world.colliders.isFree(at.x, at.z, 2.2)) at = { x: bay.x, z: bay.z };
      at = P.clearSpot(at.x, at.z, bh + Math.PI / 2, 3.5);
      const marlin = ctx.spawnVehicle('muscle', { x: at.x, z: at.z, heading: bh, color: MARLIN });
      marlin.tags.rare = 'The Blue Marlin';
      if (story) story.giver('dex', { greet: true });
      ctx.objective('Get to Dex\'s Garage — the Blue Marlin is waiting');
      ctx.gps(bay.x, bay.z, { label: 'Dex\'s Garage' });
      const near = ctx.every(() => {
        const p = game.player;
        if (Math.hypot(p.pos.x - marlin.pos.x, p.pos.z - marlin.pos.z) < 40) { near(); ctx.gps(null); ctx.objective('Take the wheel of the Blue Marlin'); }
      });
      await ctx.board(marlin, { label: 'The Blue Marlin', lost: 'The Marlin is gone' });
      near(); ctx.gps(null);
      ctx.needVehicle(marlin, { grace: 45, leash: 150, hint: 'Get back in the Blue Marlin', left: 'You left the Blue Marlin behind', lost: 'The Marlin is gone' });
      let busts = 0;
      ctx.on('heat:busted', () => {
        busts++;
        ctx.after(7, () => ctx.call({ speaker: 'Sergeant Bram', lines: busts === 1
          ? ['Fine paid. I am going to go and fill in a form about a car I definitely did not see parked outside.', 'It will take me about a minute.']
          : ['Again? I am running out of forms. Go. GO.'] }));
      });
      let warned = 0;
      ctx.every(() => {
        const h = marlin.health;
        if (h <= 12) { ctx.fail('The Marlin is going back in the garage for two more years'); return; }
        if (h < 55 && warned < 1) { warned = 1; ctx.call({ speaker: 'Dex', lines: ['I can HEAR that from here. She is thirty-five years old — be gentle!'] }); }
        else if (h < 30 && warned < 2) { warned = 2; ctx.toast('The Marlin is on her last legs — one more big hit and she is done', 'warn'); }
      });
      const gate = (o) => ctx.arrive({ kind: 'race', radius: 11, vehicle: marlin, ...o });
      let bonus = 0;

      // ---- 2. out through the docks: the loading ramp
      ctx.step('quay-ramp');
      wantH = 17.0;
      ctx.call({ speaker: 'Captain Ines', lines: ['Patrol is parked right across Mercado Avenue. Come out through MY docks instead.', 'I left the loading ramp down on the quay. Do not think about it. Just go.'] });
      ctx.objective('Head for the docks — line up for the loading ramp on Marlow Quay');
      // the ramp launches over a shipping container: it wants a long, straight run-up (the quay gives a hundred metres)
      const rf = { x: Math.sin(ramp.heading || 0), z: Math.cos(ramp.heading || 0) };
      const NEED = 29;                               // m/s at the ramp to clear the container comfortably (≈105 km/h)
      await gate({ x: ramp.x - rf.x * 100, z: ramp.z - rf.z * 100, radius: 12, label: 'Marlow Quay', heading: ramp.heading || 0 });
      ctx.objective('Floor it down the quay — she needs 110 km/h to clear the container!');
      const foot = { x: ramp.x - rf.x * 13, z: ramp.z - rf.z * 13 };
      const aim = ctx.marker({ x: foot.x, z: foot.z, radius: 2.4, kind: 'race', beam: false, blip: false, label: 'Loading ramp' });      // something to line up on
      let air = 0, bonked = false;
      const stopAir = ctx.every((dt) => {
        const along = (marlin.pos.x - ramp.x) * rf.x + (marlin.pos.z - ramp.z) * rf.z;
        if (along < 2) ctx.progress('Run-up speed', clamp(Math.abs(marlin.speed) / NEED, 0, 1)); else ctx.progress(null);
        if (marlin.airborne && Math.hypot(marlin.pos.x - ramp.x, marlin.pos.z - ramp.z) < 55) air += dt;
      });
      const offBonk = ctx.on('vehicle:crash', ({ vehicle, speed }) => {
        if (vehicle !== marlin || speed < 7 || bonked) return;
        const along = (marlin.pos.x - ramp.x) * rf.x + (marlin.pos.z - ramp.z) * rf.z;
        if (along > 4 && along < 30) { bonked = true; ctx.toast('Not enough speed for that. Go round it — or take a longer run-up', 'warn'); }
      });
      await gate({ x: ramp.x + rf.x * 48, z: ramp.z + rf.z * 48, radius: 14, label: 'Landing', heading: ramp.heading || 0, gps: false, via: foot });
      stopAir(); offBonk(); ctx.progress(null); aim.remove();
      const flew = air > 0.45 && !bonked;
      if (flew) { bonus += 100; ctx.toast('Air Marlin! Clean over the container · style bonus +$100', 'money'); }

      // ---- 3. the pier road
      ctx.step('pier-road');
      wantH = 17.4;
      heatUp(2);                       // the patrol wakes up… (it goes to three lamps at the roadblock)
      ctx.call({ speaker: 'Sergeant Bram', lines: [flew ? 'All units… a blue Brawler just FLEW over a shipping container. 1989 plates. Somebody stop that antique!' : bonked ? 'All units… blue Brawler on the quay, 1989 plates. It has just lost an argument with a container. Stop it anyway!' : 'All units… blue Brawler on the quay, 1989 plates. Went AROUND the ramp. Sensible. Stop it anyway!'] });
      ctx.objective('West along The Strand — the pier road, past Mama Tide\'s');
      await gate({ x: shack.x + 30, z: shack.z, label: 'The pier road', heading: -Math.PI / 2 });
      let honked = false;
      ctx.call({ speaker: 'Mama Tide', lines: ['I can HEAR her from my kitchen! Lean on that horn, baby — let the whole pier know she\'s back!'] });
      ctx.prompt({ key: 'H', label: 'Sound the horn for the pier' });
      const offHorn = ctx.on('player:horn', () => { if (honked) return; honked = true; bonus += 50; ctx.prompt(null); ctx.toast('The whole pier waves back · +$50', 'money'); });
      ctx.after(9, () => { offHorn(); if (!honked) ctx.prompt(null); });

      // ---- 4. the roadblock: north, the long way
      ctx.step('roadblock');
      wantH = 17.6;
      const block = { x: -226, z: 250 };
      const cars = [[-226, 242.2, 0.3], [-229, 250, -0.25], [-226, 257.8, 0.2]].map(([x, z, h]) => {
        const c = ctx.spawnVehicle('police', { x, z, heading: h });
        c.siren = true; c.locked = true; c.tags.roadblock = true;
        return c;
      });
      ctx.cleanup(() => { for (const c of cars) c.siren = false; });
      const bram = ctx.actor({ ...CAST.bram, x: block.x + 7, z: block.z - 13.4, heading: Math.PI / 2, greet: false, state: 'talk' });      // on the pavement, megaphone hand going
      const blockBlip = ctx.blip({ x: block.x, z: block.z, kind: 'police', label: 'Roadblock' });
      heatUp(3);
      ctx.objective('Roadblock ahead on The Strand — turn north up Sunset Avenue');
      await gate({ x: -175, z: 196, label: 'Sunset Avenue', heading: Math.PI });
      ctx.call({ speaker: 'Sergeant Bram', lines: ['This is Sergeant Bram. The Strand is CLOSED. Go home!', '…Not THAT way!'] });
      if (bram) bram.emote('wave', 4);

      // ---- 5. Bay Avenue and the Heights
      ctx.step('heights');
      wantH = 17.85;
      heatTo(2);                       // past the roadblock the patrol thins out to two lamps: pressure, not a wall
      ctx.objective('North to Bay Avenue, then west through Palm Heights');
      await gate({ x: -265, z: -205, label: 'Bay Avenue', heading: -Math.PI / 2 });
      blockBlip.remove();
      ctx.call({ speaker: 'Lola Reyes', lines: ['Lola here! I have money on you reaching the lighthouse before the sun goes down.', 'Do not embarrass me. Use ALL of the road.'] });

      // ---- 6. the Corniche
      ctx.step('corniche');
      wantH = 18.05;
      heatTo(2);
      ctx.objective('All the way round Corniche Drive');
      await gate({ x: view.x, z: view.z, radius: 12, label: 'Corniche viewpoint', heading: 0 });
      ctx.call({ speaker: 'Mr. Okoro', lines: ['Okoro. I have timed that headland in a cab. Two minutes, eleven seconds.', 'You are ahead of me. I am not upset. I am simply noting it.'] });

      // ---- 7. Lantern Bridge
      ctx.step('bridge');
      wantH = 18.2;
      ctx.objective('Over Lantern Bridge!');
      // everyone is already out on the Point
      const cx = point.x, cz = point.turnZ + (point.turnR || 15) + 6;
      const party = [
        ['mama', -1.6, 0.6], ['dex', 2.2, 1.4], ['ines', -5.2, 0], ['okoro', 5.8, 0.4], ['lola', -8.6, -1.2], ['sal', 9.2, -1.0],
      ].map(([who, dx, dz]) => ctx.actor({ ...CAST[who], x: cx + dx, z: cz + dz, heading: Math.PI, greet: false, linger: true }));
      if (story) story.hideGivers(true);
      ctx.cleanup(() => { if (story) story.hideGivers(false); });
      await gate({ x: bridge.x, z: bridge.z0 + (bridge.z1 - bridge.z0) * 0.22, radius: 7, label: 'Lantern Bridge', heading: 0 });
      heatOff();
      ctx.call({ speaker: 'Sergeant Bram', lines: ['They\'re on the bridge. That is the Point. That is not a pursuit, that is a PARTY.', 'Stand down, everyone. …Does anybody know if there\'s cake?'] });

      // ---- 8. home
      ctx.step('home');
      wantH = END_H;
      ctx.objective('Bring her in — everyone is waiting on Lantern Point');
      for (const a of party) if (a) a.set('cheer');
      await ctx.arrive({ x: cx, z: cz - 7.2, radius: 4.4, kind: 'home', label: 'Lantern Point', vehicle: marlin, stop: 3, heading: 0 });

      // ---- 9. pay-off
      ctx.step('payoff');
      ctx.needVehicle(null);
      ctx.objective(null);
      heatOff();
      const bramHome = ctx.actor({ ...CAST.bram, x: cx + 13, z: cz - 3, heading: -Math.PI / 2, greet: false, linger: true });
      const name = game.player.name && game.player.name !== 'Newcomer' ? game.player.name : 'newcomer';
      await ctx.say({ speaker: 'Mama Tide', lines: [
        'Look at her. LOOK at her. Thirty-five years, and she still turns every head on the bay.',
        { speaker: 'Dex', text: 'She pulled a little to the left on the bridge. I heard it. Nobody else heard it. I\'ll fix it.' },
        { speaker: 'Captain Ines', text: 'Best birthday I never organised.' },
        { speaker: 'Sergeant Bram', text: 'I am off duty in four… three… two… What car? I don\'t see a car. Is that cake?' },
        `You came to this town with empty pockets, ${name}. Now you have a phone full of people who would lend you a car.`,
        'Welcome home.',
      ] });
      for (const a of party) if (a) a.set('wave');
      if (bramHome) bramHome.set('cheer');
      game.flags.storyDone = true;
      marlin.tags.keep = true;
      ctx.keep(marlin);                  // she is yours now: the Blue Marlin stays in the world after the credits
      ctx.pass({ reward: 1000 + bonus, title: 'The Long Way Home', subtitle: 'Golden hour on Lantern Point — Marlow Bay is yours' });
    },
  };
}
