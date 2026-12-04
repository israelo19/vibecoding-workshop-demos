// "First Shift" — Mama Tide. The tutorial job: walk to the delivery scooter outside the seafood shack, ride it
// out along Marlow Pier to Old Sal, bring the catch back. Teaches walking, vehicles (F), GPS and markers.
export default function firstShift(game, { P, CAST, teach, story }) {
  return {
    id: 'first-shift', title: 'First Shift', giver: 'Mama Tide', kind: 'delivery', reward: 150, order: 1,
    blurb: "Mama Tide's coral scooter, the end of Marlow Pier, and a crate of today's catch. Your first job in the bay.",
    rules: { sea: 'ignore', busted: 'ignore' },   // the tutorial forgives a dip: the bay fishes you out and the shift goes on

    async start(ctx) {
      const shack = P.poi('mama-tide');
      const pier = game.world.pier || { x: 22, z0: 303, z1: 453 };
      const pierEnd = P.poi('pier') || { x: pier.x, z: pier.z1 - 8 };
      const home = P.kerb(shack);

      // the scooter waits on the pavement outside the shack; Old Sal waits at the end of the pier
      const spot = P.clearSpot(shack.x - 7.5, shack.z + 2.7, Math.PI / 2, 3.2);
      const scooter = ctx.spawnVehicle('scooter', { x: spot.x, z: spot.z, heading: Math.PI / 2, color: '#EF6F57' });
      const sal = ctx.actor({ ...CAST.sal, x: pierEnd.x + 2.6, z: pierEnd.z + 1.5, heading: Math.PI });
      if (story) story.giver('mama', { greet: true });

      // nobody gets arrested on their first shift: Mama Tide has a word with the Harbour Patrol
      let vouched = false;
      ctx.every(() => {
        const h = game.heat;
        if (!h || !(h.level > 0) || typeof h.clear !== 'function') return;
        h.clear('mission');
        if (!vouched) { vouched = true; ctx.toast('Mama Tide vouched for you — the Harbour Patrol lets it slide. Today.'); }
      });

      if (ctx.opts.from !== 'intro') {
        await ctx.say({ speaker: 'Mama Tide', lines: [
          'Rule one at Mama Tide\'s: the fish is fresh.',
          'Rule two: the fish ARRIVES fresh. You are rule two.',
          'My scooter is outside the shack. Old Sal is at the end of the pier with today\'s catch. Go on!',
        ] });
      }

      // ---- 1. on foot to the scooter
      ctx.step('to-scooter');
      ctx.lookAt(scooter.pos.x, scooter.pos.z);
      ctx.objective('Cross The Strand to the coral scooter outside Mama Tide\'s');
      const ring = ctx.marker({ x: scooter.pos.x, z: scooter.pos.z, radius: 2.4, kind: 'pickup', label: 'Delivery scooter' });
      teach('run', { key: 'Shift', label: 'Hold to run' }, 7, 1.5);
      const stopPrompt = ctx.every(() => {
        const p = game.player;
        const near = p.state === 'foot' && Math.hypot(p.pos.x - scooter.pos.x, p.pos.z - scooter.pos.z) < 7.5;
        ctx.prompt(near ? { key: 'F', label: 'Hop on the scooter' } : null);
      });
      await ctx.board(scooter, { label: 'Delivery scooter', blip: false, lost: 'The scooter is gone' });
      stopPrompt(); ctx.prompt(null); ring.remove();
      ctx.needVehicle(scooter, { grace: 40, leash: 160, hint: 'Get back on the scooter', left: 'You wandered off mid-shift', lost: 'The scooter is gone' });

      // ---- 2. out along the pier
      ctx.step('to-pier');
      ctx.objective('Ride out to Old Sal at the end of Marlow Pier');
      ctx.toast('Follow the arrows on the road to the pier, then the beam at the far end');
      teach('map', { key: 'M', label: 'Open the map' }, 6, 5);
      let braked = false;
      ctx.every(() => {
        if (braked || game.player.vehicle !== scooter) return;
        if (Math.hypot(scooter.pos.x - pierEnd.x, scooter.pos.z - pierEnd.z) < 70 && Math.abs(scooter.speed) > 8) { braked = true; teach('handbrake', { key: 'Space', label: 'Handbrake' }, 5, 0); }
      });
      await ctx.arrive({ x: pierEnd.x, z: pierEnd.z - 7, radius: 4.2, kind: 'pickup', label: 'Old Sal', vehicle: scooter, stop: 4, heading: 0, via: { x: pier.x, z: (pier.z0 || 303) - 16 } });

      // ---- 3. the catch
      ctx.step('pickup');
      ctx.objective(null);
      if (sal) sal.emote('wave', 2);
      await ctx.say({ speaker: 'Old Sal', lines: [
        'You\'re Mama\'s new driver? On THAT? Well. The fish have had worse rides.',
        'One crate of snapper, one of prawns. The prawns are judging you. Ignore them.',
        'Off you go. And mind the edge — out here the sea always wins.',
      ] });
      game.audio.play('pickup');
      ctx.toast('Catch loaded — two crates, strapped on tight', 'info');
      if (game.player.vehicle === scooter && Math.abs(scooter.speed) < 2) {
        const h0 = scooter.heading;
        let turn = (Math.PI - h0) % (Math.PI * 2);
        if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2;
        if (Math.abs(turn) > 1.1) {
          let k = 0;
          await ctx.waitFor((dt) => {
            k = Math.min(1, k + dt / 0.8);
            const e = k * k * (3 - 2 * k);
            if (game.player.vehicle === scooter) scooter.teleport(scooter.pos.x, scooter.pos.z, h0 + turn * e);
            return k >= 1;
          }, { label: 'turn-round', cheat: () => { k = 1; } });
        }
      }

      // ---- 4. back to the shack, while it is fresh
      ctx.step('return');
      ctx.objective('Bring the catch back to Mama Tide\'s while it\'s fresh');
      teach('radio', { key: 'R', label: 'Tune the radio' }, 6, 4);
      let fresh = 1;
      ctx.progress('Freshness', 1);
      ctx.every((dt) => { fresh = Math.max(0.12, fresh - dt / 95); ctx.progress('Freshness', fresh); });
      await ctx.arrive({ x: home.x, z: home.z, radius: 5.5, kind: 'dest', label: 'Mama Tide\'s Seafood', vehicle: scooter, stop: 4, heading: home.heading });

      // ---- 5. pay-off
      ctx.step('payoff');
      ctx.objective(null); ctx.progress(null);
      ctx.needVehicle(null);
      const tip = Math.round((fresh * 50) / 10) * 10;
      await ctx.say({ speaker: 'Mama Tide', lines: fresh > 0.55 ? [
        'Still cold. Still twitching! You, I like.',
        'Here\'s your pay, and a little extra for not arguing with Sal.',
        'When you want more work, check your phone. Half the bay is hiring and the other half should be.',
      ] : [
        'Hm. These prawns have seen things. But they are HERE, and that counts.',
        'Here\'s your pay. Faster next time — fish doesn\'t age like I do.',
        'When you want more work, check your phone. Half the bay is hiring.',
      ] });
      ctx.pass({ reward: 150 + tip, subtitle: tip >= 40 ? 'Fresh as it gets — Mama Tide tipped you' : 'The catch made it home' });
    },
  };
}
