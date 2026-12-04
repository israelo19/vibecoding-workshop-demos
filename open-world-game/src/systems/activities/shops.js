// Marlow Bay — ACTIVITIES: shops you drive or walk into (markers at the POIs).
//   Fresh Coat (paint-shop)   drive in → pick a swatch (live preview) → pay → repainted, game.heat.clear('respray')
//   the outfitters (clothing) walk in → small fee → the character creator reopens and the new look is applied
//   Dex's Garage (garage)     drive in → repair for a price based on the damage
//   diners and beach bars     a $5 snack and a one-line toast, nothing more
// Positions come from the world's POIs at run time (the service bay is found by probing the collision world), so
// the shops follow the city wherever the layout puts them.
import { PAL, clamp, forwardOf, rightOf, settle, money } from './lib.js';

const SWATCHES = [
  { label: 'Whitewash', color: PAL.whitewash }, { label: 'Sunflower', color: PAL.sunflower }, { label: 'Ochre', color: PAL.ochre },
  { label: 'Coral', color: PAL.coral }, { label: 'Terracotta', color: PAL.terracotta }, { label: 'Plum', color: PAL.plum },
  { label: 'Cobalt', color: PAL.cobalt }, { label: 'Sea Turquoise', color: PAL.turquoise }, { label: 'Deep Sea', color: PAL.deepsea },
  { label: 'Bottle Green', color: PAL.bottle }, { label: 'Night Navy', color: PAL.navy },
  { label: 'Shell Gold', color: '#F2B927', gold: true },
];
const PAINT_PRICE = 120, PAINT_HEAT = 80, OUTFIT_PRICE = 40, SNACK_PRICE = 5;
const DEX_LINES = ["Dex: 'She'll hold. Probably.'", "Dex: 'I told her it wasn't her fault. Go easy on the kerbs.'", "Dex: 'Good as new. Better, I changed the air freshener.'", "Dex: 'That noise is gone. Don't ask where.'"];
const DEX_FINE = ["Dex: 'Not a scratch on her. Stop wasting my afternoon.'", "Dex: 'She's perfect. Leave her alone.'"];
const PAINT_LINES = ['Still wet — mind the lamp posts.', 'Nobody saw a thing. New car, who dis.', 'Two coats and a wink.', 'Looks fast standing still.'];
const SNACKS = {
  diner: { item: 'Fish taco', lines: ["Mama Tide: 'Eat. You're too thin to be a courier.'", "Mama Tide: 'Extra lime, no charge. Tell nobody.'", 'Still warm. The gulls are jealous.', "Mama Tide: 'Sit. Chew. THEN drive.'"] },
  'diner-other': { item: 'Slice of pie', lines: ['Best pie east of the park. Only pie east of the park.', 'Cherry. The counter guy nods like he knows you now.', 'You leave a crumb for the pigeons. They leave nothing.'] },
  'beach-bar': { item: 'Coconut cooler', lines: ['Tiny umbrella included. You keep the umbrella.', 'Cold enough to hear the sea in it.', "The barkeep slides it over: 'Mind the brain freeze, newcomer.'", 'Tastes like a day off.'] },
};

export function createShops(A) {
  const { game, world } = A;
  const pois = world.pois || [];
  const rnd = (arr) => arr[Math.floor(Math.random() * arr.length) % arr.length];

  /** an open service bay on the front of a building, or the forecourt when there is none */
  function bayOf(b, forecourt = 4.2) {
    const f = forwardOf(b.rot), r = rightOf(b.rot);
    const at = (lx, lz) => ({ x: b.x - r.x * lx + f.x * lz, z: b.z - r.z * lx + f.z * lz });       // local +X = the building's left
    const y = world.kerb || 0.15;
    let best = null, run = null;
    const zIn = b.depth / 2 - 3.4;
    for (let lx = -b.width / 2 + 1.2; lx <= b.width / 2 - 1.2 + 1e-6; lx += 0.4) {
      const p = at(lx, zIn), q = at(lx, b.depth / 2 - 1.0), o = at(lx, b.depth / 2 + 1.4);
      const free = world.colliders.isFree(p.x, p.z, 1.15, y, 1.6) && world.colliders.isFree(q.x, q.z, 1.15, y, 1.6) && world.colliders.isFree(o.x, o.z, 1.15, y, 1.6);
      if (free) { if (!run) run = { a: lx, b: lx }; else run.b = lx; }
      if ((!free || lx + 0.4 > b.width / 2 - 1.2) && run) { if (!best || run.b - run.a > best.b - best.a) best = run; run = null; }
    }
    if (best && best.b - best.a >= 1.2) {
      const lx = (best.a + best.b) / 2, p = at(lx, b.depth / 2 - 2.6);
      return { x: p.x, z: p.z, heading: b.rot + Math.PI, bay: true, out: at(lx, b.depth / 2 + 5) };
    }
    const p = at(0, b.depth / 2 + forecourt), s = settle(world, p.x, p.z, 1.6, 6);
    return { x: s.x, z: s.z, heading: b.rot + Math.PI, bay: false, out: p };
  }

  const shops = [];
  // ---------------------------------------------------------------- Fresh Coat
  let paint = null;         // the open paint session
  for (const p of pois.filter((q) => q.kind === 'paint-shop' && q.building)) {
    const spot = bayOf(p.building);
    const shop = { kind: 'paint', poi: p, spot, armed: true, name: (p.label || 'Fresh Coat').replace(/ Paint.*$/, '') };
    shop.marker = game.markers.add({ x: spot.x, z: spot.z, kind: 'paint-shop', radius: spot.bay ? 3.1 : 4, label: p.label, vehicleOnly: true, blip: false, beam: false,
      onExit: () => { shop.armed = true; A.prompt('paint', null); } });
    shops.push(shop);
  }
  function paintPrice() { const lv = game.heat ? +game.heat.level || 0 : 0; return PAINT_PRICE + Math.ceil(lv - 0.05) * PAINT_HEAT * (lv > 0.05 ? 1 : 0); }
  function openPaint(shop) {
    const v = game.player.vehicle;
    if (!v || paint || A.ui.panel.open) return false;
    const original = v.color || (v.ud && v.ud.color) || '#F6EFE2';
    const hasGold = !!(A.parts.collect && A.parts.collect.hasGold());
    const sw = SWATCHES.map((s) => (s.gold && !hasGold ? { ...s, locked: true, label: 'Shell Gold', note: 'Find all 30 golden seashells', disabled: true } : { ...s, note: s.gold ? 'On the house, shell hunter' : '', price: s.gold ? 0 : undefined }));
    let index = sw.findIndex((s) => !s.locked && String(s.color).toLowerCase() === String(original).toLowerCase());
    if (index < 0) index = 3;
    const heat = game.heat ? +game.heat.level || 0 : 0;
    const price = paintPrice();
    const setColor = (hex) => { try { if (v.ud && v.ud.setColor) v.ud.setColor(hex); } catch (err) { /* ignore */ } };
    paint = { shop, v, original, done: false, t: 0 };
    v.hold = true; shop.armed = false;
    A.prompt('paint', { key: 'E', label: 'Paint it' });
    A.addSession(paintSession);
    A.play('ui-select');
    A.ui.panel.show({
      tone: PAL.coral, kicker: shop.name, title: 'Pick a colour',
      blurb: heat > 0.05 ? `Any colour you like on the ${v.label}. Rush job while the Harbour Patrol is looking: +$${price - PAINT_PRICE}. They will not know it when it rolls out.` : `Any colour you like on the ${v.label}. A fresh coat also makes the Harbour Patrol forget a face.`,
      swatches: sw, index, price, priceLabel: 'Respray',
      hints: [[['←', '→'], 'Colour'], ['E', 'Paint it'], ['Esc', 'Leave']],
      onMove: (i, s) => { if (!s.locked) setColor(s.color); },
      onPick: (i, s) => {
        const cost = s.price !== undefined ? s.price : price;
        if (!A.charge(cost, 'a respray')) { return false; }
        setColor(s.color); v.color = (v.ud && v.ud.color) || s.color;
        paint.done = true;
        A.state.shop.resprays++;
        const hadHeat = game.heat && (+game.heat.level || 0) > 0.05;
        try { if (game.heat && typeof game.heat.clear === 'function') game.heat.clear('respray'); } catch (err) { console.warn('[activities] heat.clear', err); }
        game.bus.emit('activities:respray', { vehicle: v, color: v.color });
        spray(v, s.color);
        A.play('pickup');
        A.toast(`${shop.name} · ${s.label}. ${hadHeat ? 'Heat cleared — ' : ''}${rnd(PAINT_LINES)}`, 'info');
        return true;
      },
      onClose: () => {
        if (paint && !paint.done) setColor(paint.original);
        if (paint) paint.v.hold = false;
        paint = null; A.removeSession(paintSession);
        A.prompt('paint', null);
      },
    });
    setColor(sw[index].color);
    return true;
  }
  function spray(v, hex) {
    if (!game.fx) return;
    const c = parseInt(String(hex).replace('#', ''), 16) || 0xffffff;
    for (let i = 0; i < 26; i++) { const p = v.local((Math.random() - 0.5) * v.half.w * 2.6, (Math.random() - 0.5) * v.half.l * 2.2); game.fx.puff(p.x, v.pos.y + 0.3 + Math.random() * 1.3, p.z, c, 0.6, 1.5); }
  }
  const paintSession = {
    late(dt) {
      if (!paint) return;
      paint.t += dt;
      if (game.player.vehicle !== paint.v || game.state !== 'playing') A.ui.panel.close('close');
    },
  };

  // ---------------------------------------------------------------- Dex's Garage
  for (const p of pois.filter((q) => q.kind === 'garage' && q.building)) {
    const spot = bayOf(p.building);
    const shop = { kind: 'garage', poi: p, spot, name: p.label || "Dex's Garage" };
    shop.marker = game.markers.add({ x: spot.x, z: spot.z, kind: 'garage', radius: spot.bay ? 3.1 : 4, label: p.label, vehicleOnly: true, blip: false, beam: false, onExit: () => A.prompt('garage', null) });
    shops.push(shop);
  }
  const repairPrice = (v) => Math.max(20, Math.round((100 - v.health) * 3 / 5) * 5);
  function repair(shop) {
    const v = game.player.vehicle;
    if (!v) return false;
    if (v.health >= 97) { A.toast(rnd(DEX_FINE), 'info'); A.play('ui-back'); return false; }
    const cost = repairPrice(v);
    if (!A.charge(cost, 'repairs')) return false;
    v.repair();
    A.state.shop.repairs++;
    if (game.fx) for (let i = 0; i < 14; i++) { const q = v.local((Math.random() - 0.5) * v.half.w * 2.4, (Math.random() - 0.5) * v.half.l * 2); game.fx.puff(q.x, v.pos.y + 0.4 + Math.random(), q.z, 0xf6efe2, 0.5, 1.2); }
    A.play('pickup', { rate: 0.75 }); setTimeout(() => A.play('door-close'), 180);
    A.toast(rnd(DEX_LINES), 'info');
    A.prompt('garage', null);
    return true;
  }

  // ---------------------------------------------------------------- the outfitters
  let fitting = false;
  for (const p of pois.filter((q) => q.kind === 'clothing-shop')) {
    const shop = { kind: 'clothing', poi: p, name: p.label || 'Outfitters' };
    const s = settle(world, p.x, p.z, 0.6, 4);
    shop.spot = { x: s.x, z: s.z };
    shop.marker = game.markers.add({ x: s.x, z: s.z, kind: 'clothing-shop', radius: 2.3, label: p.label, footOnly: true, blip: false, beam: false,
      onEnter: () => A.prompt('clothing', { key: 'E', label: `${shop.name} · new look ${money(OUTFIT_PRICE)}` }, () => newLook(shop)),
      onExit: () => A.prompt('clothing', null) });
    shops.push(shop);
  }
  function newLook(shop) {
    const p = game.player;
    if (fitting || p.vehicle || game.state !== 'playing') return false;
    if (!A.charge(OUTFIT_PRICE, 'a new look')) return false;
    fitting = true;
    A.prompt('clothing', null);
    A.state.shop.outfits++;
    const before = JSON.stringify(p.appearance);
    game.bus.once('creator:done', (e) => {
      fitting = false;
      // the engine applies the look when it owns the creator; do it here too in case it does not
      try { if (e && e.appearance && game.state !== 'creator') p.setAppearance(e.appearance); } catch (err) { /* ignore */ }
      setTimeout(() => A.toast(JSON.stringify(p.appearance) !== before ? `${shop.name}: 'Now THAT is a look.'` : `${shop.name}: 'Same again? Bold.'`, 'info'), 400);
    });
    if (typeof game.showCreator === 'function') game.showCreator('edit');
    else game.ui.showCreator({ appearance: { ...p.appearance }, options: game.M.APPEARANCE_OPTIONS, name: p.name });
    return true;
  }

  // ---------------------------------------------------------------- snacks
  for (const p of pois.filter((q) => q.kind === 'diner' || q.kind === 'beach-bar')) {
    const mama = /mama/i.test(p.label || '') || p.id === 'mama-tide';
    const menu = p.kind === 'beach-bar' ? SNACKS['beach-bar'] : mama ? SNACKS.diner : SNACKS['diner-other'];
    // the takeaway hatch: along the frontage from the door, clear of anyone who might be standing there with work
    const hd = p.heading || 0, off = p.building ? -Math.min(4.6, p.building.width / 2 - 2.2) : -3.5;
    const s = settle(world, p.x + off * Math.cos(hd) + 0.5 * Math.sin(hd), p.z - off * Math.sin(hd) + 0.5 * Math.cos(hd), 0.6, 4);
    const shop = { kind: 'snack', poi: p, name: p.label || 'Snack bar', menu, spot: { x: s.x, z: s.z } };
    shop.marker = game.markers.add({ x: s.x, z: s.z, kind: 'poi', color: 0xe3a53a, radius: 2.1, label: p.label, footOnly: true, blip: false, beam: false,
      onEnter: () => A.prompt('snack', { key: 'E', label: `${menu.item} · ${money(SNACK_PRICE)}` }, () => snack(shop)),
      onExit: () => A.prompt('snack', null) });
    shops.push(shop);
  }
  let snackCool = 0;
  function snack(shop) {
    if (snackCool > 0 || game.player.vehicle) return false;
    if (!A.charge(SNACK_PRICE, shop.menu.item.toLowerCase())) return false;
    snackCool = 2.5;
    A.state.shop.snacks++;
    try { game.player.emote('cheer', 1.6); } catch (err) { /* ignore */ }
    A.play('pickup', { rate: 1.25, volume: 0.7 });
    A.toast(rnd(shop.menu.lines), 'info');
    return true;
  }

  // ---------------------------------------------------------------- per-step (5 Hz): prompts for the drive-in shops
  let tick = 0;
  function update(dt) {
    if (snackCool > 0) snackCool -= dt;
    tick -= dt;
    if (tick > 0) return;
    tick = 0.2;
    const v = game.player.vehicle;
    for (const shop of shops) {
      if (!shop.marker.inside || !v) continue;
      const sp = Math.abs(v.speed);
      if (shop.kind === 'paint') {
        if (paint || A.ui.panel.open || game.ui.blocking) continue;
        if (shop.armed && sp < 2.2) { openPaint(shop); continue; }
        A.prompt('paint', { key: 'E', label: `${shop.name} · respray ${money(paintPrice())}` }, () => openPaint(shop));
      } else if (shop.kind === 'garage') {
        const label = v.health >= 97 ? `${shop.name} · nothing to fix` : `${shop.name} · repair ${money(repairPrice(v))}`;
        A.prompt('garage', { key: 'E', label }, () => repair(shop));
      }
    }
  }

  return {
    update, shops,
    stop() { if (paint) A.ui.panel.close('close'); fitting = false; },
    leftovers: () => ({ paintOpen: paint ? 1 : 0 }),
    debug: {
      list: () => shops.map((s) => ({ kind: s.kind, name: s.name, x: +s.spot.x.toFixed(1), z: +s.spot.z.toFixed(1), heading: s.spot.heading, bay: s.spot.bay, inside: s.marker.inside })),
      /** put the player's car (or the player) on a shop's marker */
      warp(kind, n = 0) {
        const s = shops.filter((q) => q.kind === kind)[n]; if (!s) return false;
        const v = game.player.vehicle;
        if (v && s.spot.out) { game.teleport(s.spot.x, s.spot.z, s.spot.heading); }
        else game.teleport(s.spot.x, s.spot.z, s.spot.heading || 0);
        return { x: s.spot.x, z: s.spot.z };
      },
      openPaint: () => { const s = shops.find((q) => q.kind === 'paint'); return s ? openPaint(s) : false; },
      paintOpen: () => !!paint,
      paintPrice, repairPrice: () => (game.player.vehicle ? repairPrice(game.player.vehicle) : null),
      repair: () => { const s = shops.find((q) => q.kind === 'garage'); return s ? repair(s) : false; },
      newLook: () => { const s = shops.find((q) => q.kind === 'clothing'); return s ? newLook(s) : false; },
      snack: (n = 0) => { const s = shops.filter((q) => q.kind === 'snack')[n]; return s ? snack(s) : false; },
      swatches: SWATCHES.map((s) => s.label),
    },
  };
}
