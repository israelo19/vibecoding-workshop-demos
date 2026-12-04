// "Hot Plates" — Mama Tide. The lunch run: three deliveries across the Strand and Old Town before the food goes
// cold. Every drop buys more time; every hard crash spills an order and costs some.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export default function hotPlates(game, { P, story }) {
  return {
    id: 'hot-plates', title: 'Hot Plates', giver: 'Mama Tide', kind: 'delivery', reward: 240, order: 2,
    requires: ['first-shift'],
    blurb: 'The lunch rush: three hot orders, two districts, one clock. Every drop buys time — and soup hates corners.',

    async start(ctx) {
      const shack = P.poi('mama-tide');
      const load = P.kerb(shack);
      const DROPS = [
        { id: 'beachbar', label: 'The Salty Gull', who: 'Barman at the Gull', line: 'Table nine says thank you. Table nine also says "what took you".' },
        { id: 'clothing', label: 'Threadbare Outfitters', who: 'Tailor at Threadbare', line: 'Chowder! Lovely. Do NOT drip on the linen.' },
        { id: 'paint', label: 'Fresh Coat Paint & Body', who: 'Painter at Fresh Coat', line: 'The crab! Brave of me, honestly.' },
      ].map((d) => ({ ...d, at: P.kerb(d.id) }));

      await ctx.say({ speaker: 'Mama Tide', lines: [
        'Lunch rush! Three orders, two districts, one of you.',
        'Every plate leaves my kitchen hot. If it arrives cold I hear about it — and then YOU hear about it.',
        'Drive smooth. Soup does not like corners.',
      ] });

      // ---- 1. load up outside the shack (any ride will do; the scooter is there if you came on foot)
      ctx.step('load');
      if (!game.player.vehicle) {
        const spot = P.clearSpot(shack.x - 7.5, shack.z + 2.7, Math.PI / 2, 3.2);
        if (P.clearOfVehicles(spot.x, spot.z, 1.2)) ctx.spawnVehicle('scooter', { x: spot.x, z: spot.z, heading: Math.PI / 2, color: '#EF6F57' });
      }
      if (story) story.giver('mama', { greet: true });
      const objLoad = () => ctx.objective(game.player.vehicle ? 'Pull up outside Mama Tide\'s to load the orders' : 'Grab a ride and pull up outside Mama Tide\'s');
      objLoad();
      const stopObj = ctx.every(objLoad);
      await ctx.arrive({ x: load.x, z: load.z, radius: 6, kind: 'pickup', label: 'Mama Tide\'s Seafood', vehicleOnly: true, stop: 4, heading: load.heading });
      stopObj();
      game.audio.play('pickup');
      ctx.toast('Three hot plates on board — go!', 'info');

      // ---- 2. the run
      const legTime = (a, b) => { const len = P.length(game.world.findPath([a.x, a.z], [b.x, b.z]) || []); return Math.round(clamp(len / 9 + 12, 26, 90)); };
      let spills = 0, cool = 0;
      ctx.on('vehicle:crash', ({ vehicle, speed }) => {
        if (vehicle !== game.player.vehicle || speed < 6.5 || cool > 0) return;
        cool = 2.5; spills++;
        ctx.addTime(-4);
        ctx.toast(spills === 1 ? 'Soup everywhere! −4 s' : 'Another spill! −4 s', 'warn');
      });
      ctx.every((dt) => { if (cool > 0) cool -= dt; });
      ctx.timer(legTime(load, DROPS[0].at), () => ctx.fail('The food went cold'));

      for (let i = 0; i < DROPS.length; i++) {
        const d = DROPS[i];
        ctx.step(`drop-${i + 1}`);
        ctx.objective(`Deliver to ${d.label} — order ${i + 1} of ${DROPS.length}`);
        ctx.progress('Orders delivered', i / DROPS.length);
        await ctx.arrive({ x: d.at.x, z: d.at.z, radius: 6.5, kind: 'dest', label: d.label, vehicleOnly: true, stop: 4.5, heading: d.at.heading });
        ctx.progress('Orders delivered', (i + 1) / DROPS.length);
        ctx.call({ speaker: d.who, lines: [d.line] });
        if (i < DROPS.length - 1) {
          const bonus = legTime(d.at, DROPS[i + 1].at);
          ctx.addTime(bonus);
          ctx.toast(`Order ${i + 1} delivered · +${bonus} s`, 'info');
          if (i === 0) ctx.after(3.6, () => ctx.call({ speaker: 'Mama Tide', lines: ['Next is Threadbare, the outfitters in Old Town. Then Fresh Coat — he ordered the crab. He is allergic to crab. Not our problem. Drive!'] }));
        }
      }

      // ---- 3. pay-off
      ctx.step('payoff');
      const spare = Math.max(0, Math.round(ctx.timeLeft || 0));
      ctx.timer(null); ctx.objective(null); ctx.progress(null);
      await ctx.wait(1.4);
      await ctx.say({ speaker: 'Mama Tide', lines: [
        spills === 0 ? 'Three plates, three happy customers, not one drop spilled. You drive like somebody who respects soup.' : `Three plates delivered. I heard about the soup — ${spills === 1 ? 'one spill' : spills + ' spills'}. We will call it seasoning for the road.`,
        'Dex at the garage and Captain Ines down at the docks keep asking who my new driver is.',
        'I told them you are very expensive. Answer your phone.',
      ] });
      const bonus = (spills === 0 ? 50 : 0) + Math.min(50, Math.floor(spare / 8) * 10);
      ctx.pass({ reward: 240 + bonus, subtitle: `${spills === 0 ? 'Not a drop spilled' : spills === 1 ? 'One spill' : spills + ' spills'} · ${spare} s to spare` });
    },
  };
}
