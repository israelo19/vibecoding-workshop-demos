// Marlow Bay — ACTIVITIES: Okoro Cabs (Mr. Okoro). Get into any Bay Cab and press E to go on duty.
// Fares hail from the kerb, you pull up, they climb in the back, a destination appears with GPS. The fare pays by
// distance; the tip shrinks with every hard knock and with the clock, and grows if you are quick. Chain fares for a
// streak multiplier. Endless — the shift ends when you leave the cab — with a best-streak record.
import * as THREE from 'three';
import { clamp, lerp, angleDiff, damp, kerbside, settle, money, polyLen, canvasTexture } from './lib.js';

const NAMES = ['Abena', 'Kofi', 'Luz', 'Mateo', 'Priya', 'Tunde', 'Yara', 'Jonah', 'Mireille', 'Dele', 'Sofia', 'Rafa', 'Noor', 'Chidi', 'Paloma', 'Anton', 'Zainab', 'Hugo', 'Leilani', 'Obi', 'Marisol', 'Felix', 'Amara', 'Teo', 'Wren', 'Baptiste', 'Ngozi', 'Caetano'];
const HELLO = [
  '{dest}, and take the scenic route. Kidding. The fast one.',
  "I'm late for {dest}. I'm always late. You're my only hope.",
  "{dest}, please. Mind the bumps — I've got soup.",
  'My cousin drives for Okoro. Says you are new. Prove him wrong: {dest}.',
  "{dest}. I'll tip if I keep my teeth.",
  '{dest}. Is this the cab with the good radio?',
  "{dest} — and don't tell Sergeant Bram where you picked me up.",
  '{dest}, and nothing fancy over the kerbs.',
  'First cab since the ferry incident. Long story. {dest}.',
  'I left a pie in the oven near {dest}. Drive like it matters.',
  "{dest}. I'm meeting someone. I want to arrive looking calm.",
  "Step on it — {dest}. I'll explain never.",
  '{dest}. Mama Tide says you are a careful one. We will see.',
  "{dest}, driver. And if we pass the pier, I don't want to talk about it.",
];
const OUCH = ['Oi! My spine!', 'That lamp post had a family!', 'I felt that in my fillings.', 'Do you WANT a tip?', 'The meter says fare, not fairground.', 'My soup! My SOUP!', 'I can see my house from this airbag.', "That's coming out of your tip."];
const BUMP = ['Easy…', 'Kerbs are not a lane.', 'Mm. Noted.', 'Careful with her.'];
const WHEE = ['Now THIS is a cab ride!', "Is it meant to make that noise? Don't answer.", "Faster than the ferry, I'll give you that.", 'Okoro said on the minute. He meant it.', "I'm not scared. This is my normal face."];
const BYE_GOOD = ['Smooth as the bay at dawn. Keep the change.', "Best cab in Marlow. Don't tell Okoro I said so.", 'Early! I did not know that was allowed.', "You drive like you've done this before. Keep it."];
const BYE_OK = ['We got here. That is the main thing.', 'Thanks, driver. Mind how you go.', 'Right. Here we are, then.'];
const BYE_BAD = ["I'd tip, but I need it for the chiropractor.", 'Exact change. Think about what you did.', 'I am going to stand here until my knees stop.'];
const BAIL = ["That's IT. I'm walking.", 'Stop the cab. STOP the cab. I will take the bus.', 'Let me out. I have seen enough of the inside of this car.'];
const OKORO_ON = ["Okoro: 'Meter's running. The kerbs are waving — go.'", "Okoro: 'On the minute, every minute. Do not make me radio twice.'", "Okoro: 'Cab's clean, tank's full. Bring both back that way.'"];

export function createTaxi(A) {
  const { game, world, M } = A;
  const rnd = (arr) => arr[Math.floor(A.rng() * arr.length) % arr.length];
  const depot = world.poi('taxi') || (world.pois || []).find((p) => p.kind === 'taxi-depot') || null;
  const _v = new THREE.Vector3();

  // ---------------------------------------------------------------- places a fare might want to go
  let destCache = null;
  function destinations() {
    if (destCache) return destCache;
    const out = [], seen = new Set();
    const add = (label, x, z) => {
      label = String(label || '').replace(/^End of /, '').replace(/ start line$/, '').trim();
      if (!label || seen.has(label)) return;
      const k = kerbside(world, x, z);
      if (!k.name || /Bridge|Lantern Point/.test(k.name) && !/Lantern/.test(label)) { /* fine: still reachable */ }
      const s = settle(world, k.x, k.z, 2.0, 7);
      if (!s.ok || world.isWater(s.x, s.z)) return;
      seen.add(label);
      out.push({ label, x: s.x, z: s.z, heading: k.heading, street: k.name });
    };
    for (const p of world.pois || []) { if (['stunt', 'home', 'race-start', 'dock'].includes(p.kind) || !p.label) continue; add(p.label, p.x, p.z); }
    for (const l of (world.mapData && world.mapData.landmarks) || []) if (l.label) add(l.label, l.x, l.z);
    destCache = out;
    return out;
  }

  /** a spot on a pavement with a kerb to pull up at, between minD and maxD from (x, z) */
  function pickHail(x, z, minD, maxD) {
    for (let i = 0; i < 80; i++) {
      const p = world.randomSidewalkPoint(A.rng);
      if (!p || (p.edge && (p.edge.crossing || (p.edge.kind && p.edge.kind !== 'sidewalk')))) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < minD || d > maxD) continue;
      const k = kerbside(world, p.x, p.z);
      if (!k.name || k.dist > k.half + 6 || /Bridge|Corniche|Point/.test(k.name)) continue;
      // not in the middle of a junction, and the stopping place itself must be clear
      const seg = world.nearestRoad(k.x, k.z);
      if (seg && seg.segment && seg.segment.x0 !== undefined) {
        const s = seg.segment, L = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
        if (seg.along < 18 || seg.along > L - 18) continue;
      }
      if (!world.colliders.isFree(k.x, k.z, 1.6, 0, 1.6)) continue;
      // the fare stands on the pavement beside it
      const dx = p.x - k.x, dz = p.z - k.z, dl = Math.hypot(dx, dz) || 1;
      const off = (seg ? k.half - Math.hypot(k.x - seg.x, k.z - seg.z) : 2.9) + 1.5;
      const sx = k.x + (dx / dl) * off, sz = k.z + (dz / dl) * off;
      const st = settle(world, sx, sz, 0.5, 3);
      if (!st.ok) continue;
      return { x: k.x, z: k.z, heading: k.heading, street: k.name, standX: st.x, standZ: st.z };
    }
    return null;
  }
  function pickDest(x, z, minD, maxD) {
    const all = destinations().filter((d) => { const dd = Math.hypot(d.x - x, d.z - z); return dd >= minD && dd <= maxD; });
    if (all.length) return rnd(all);
    const any = destinations().filter((d) => Math.hypot(d.x - x, d.z - z) > 120);
    return any.length ? rnd(any) : null;
  }

  // ---------------------------------------------------------------- the fare (one reusable figure)
  let fig = null;
  function figure(appearance) {
    if (!fig) { fig = M.buildCharacter(appearance); fig.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); fig.name = 'cab-fare'; }
    else M.updateAppearance(fig, appearance);
    return fig;
  }
  function hideFigure() { if (!fig) return; fig.userData.seat = null; fig.removeFromParent(); }

  // a "TAXI!" bubble over whoever is hailing, so the fare stands out from the crowd
  let bubble = null;
  function hailBubble() {
    if (bubble) return bubble;
    const tex = canvasTexture(192, 112, (c) => {
      c.fillStyle = '#111C36'; c.beginPath(); c.roundRect(6, 6, 180, 74, 20); c.fill();
      c.beginPath(); c.moveTo(78, 76); c.lineTo(96, 108); c.lineTo(116, 76); c.closePath(); c.fill();
      c.fillStyle = '#F7C531'; c.beginPath(); c.roundRect(12, 12, 168, 62, 15); c.fill();
      c.beginPath(); c.moveTo(86, 72); c.lineTo(96, 96); c.lineTo(108, 72); c.closePath(); c.fill();
      c.fillStyle = '#111C36'; c.font = '900 46px "Big Shoulders Display", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('TAXI!', 96, 45);
    });
    bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    bubble.scale.set(1.9, 1.1, 1); bubble.renderOrder = 16; bubble.visible = false;
    A.group.add(bubble);
    return bubble;
  }

  // ---------------------------------------------------------------- the shift
  let shift = null;
  function start(ctx) {
    const p = game.player;
    const S = shift = {
      ctx, phase: 'find-cab', cab: null, fare: null, streak: 0, bestStreak: 0, fares: 0, earned: 0, t: 0, wait: 0, marker: null, ped: null, blip: null,
      update: (dt) => tick(S, dt), late: (dt) => animate(S, dt),
    };
    A.addSession(S);
    A.state.taxi.shifts++;
    ctx.cleanup(() => endShift(S));
    ctx.on('vehicle:crash', (e) => onCrash(S, e));
    ctx.on('player:exit-vehicle', ({ vehicle }) => { if (S.cab && vehicle === S.cab) clockOff(S, 'left'); });
    if (p.vehicle && p.vehicle.type === 'taxi') goOnDuty(S, p.vehicle);
    else {
      // send them to the nearest Bay Cab (park one at the depot if the town is out of them)
      let cab = null, bd = Infinity;
      for (const v of game.vehicles.list) { if (v.type !== 'taxi' || v.sunk || v.removed) continue; const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (d < bd && (!v.driver || d < 60)) { bd = d; cab = v; } }
      if (!cab || bd > 450) {
        const at = depot ? kerbside(world, depot.x, depot.z, 1.2) : world.nearestRoad(p.pos.x, p.pos.z);
        const s = settle(world, at.x, at.z, 2.2, 10);
        cab = ctx.spawnVehicle('taxi', { x: s.x, z: s.z, heading: at.heading || 0, keep: true });
      }
      S.wantCab = cab;
      ctx.objective('Get into a Bay Cab to start your shift');
      S.blip = ctx.blip({ x: cab.pos.x, z: cab.pos.z, kind: 'pickup', label: 'Bay Cab' });
      ctx.gps(cab.pos.x, cab.pos.z, { label: 'Bay Cab', blip: false });
    }
  }
  function goOnDuty(S, cab) {
    S.cab = cab; S.phase = 'cruise'; S.wait = 0.9;
    try { if (game.traffic && game.traffic.release) game.traffic.release(cab); } catch (err) { /* ignore */ }
    if (S.blip) { S.blip.remove(); S.blip = null; }
    S.ctx.gps(null);
    A.prompt('taxi', null);
    A.ui.cab.show();
    S.ctx.objective('On duty — looking for a fare');
    A.toast(rnd(OKORO_ON), 'info');
    meter(S);
  }
  const mult = (streak) => 1 + 0.1 * Math.min(streak, 10);
  function meter(S, line) {
    const f = S.fare;
    if (line !== undefined) S.line = line;
    A.ui.cab.update({ hired: !!(f && f.aboard), fare: f ? f.price : 0, tip: f ? currentTip(f) : 0, streak: S.streak, mult: mult(S.streak), shift: S.earned, who: f ? f.name : '', line: f ? (S.line || '') : 'Looking for a fare…' });
  }
  function currentTip(f) {
    if (!f.aboard) return 0;
    const speedBonus = f.price * 0.6 * clamp((f.par - f.t) / (f.par * 0.45), 0, 1);
    const late = f.t > f.par ? clamp(1 - (f.t - f.par) * 0.025, 0, 1) : 1;
    return Math.max(0, Math.round((f.pool * late + speedBonus) * f.mood));
  }

  function nextFare(S) {
    const cab = S.cab;
    const far = S.fares === 0 ? [45, 150] : [70, 230];
    const hail = pickHail(cab.pos.x, cab.pos.z, far[0], far[1]) || pickHail(cab.pos.x, cab.pos.z, 30, 400);
    if (!hail) { S.wait = 2; return; }
    const appearance = M.randomAppearance(A.rng);
    let name = rnd(NAMES); for (let k = 0; k < 4 && name === S.lastName; k++) name = rnd(NAMES);
    S.lastName = name;
    const f = S.fare = { name, appearance, hail, aboard: false, t: 0, waited: 0, crashes: 0, mood: 1, pool: 0, price: 0, par: 0, whee: 0, fast: 0, seat: -1, walk: null, own: false };
    S.phase = 'pickup';
    // the person at the kerb: a real pedestrian when that system is in, our own figure otherwise
    let ped = null;
    if (game.peds && typeof game.peds.spawn === 'function') { try { ped = game.peds.spawn({ x: hail.standX, z: hail.standZ, appearance, behaviour: 'wait' }); } catch (err) { ped = null; } }
    if (ped && ped.group) { S.ped = ped; f.appearance = ped.appearance || appearance; }
    else { S.ped = null; standFigure(S, f); }
    S.marker = S.ctx.marker({ x: hail.x, z: hail.z, kind: 'pickup', radius: 6, label: `${f.name} is waiting`, vehicleOnly: true });
    S.ctx.gps(hail.x, hail.z, { label: `${f.name} · ${hail.street}` });
    S.ctx.objective(`Pick up ${f.name} on ${hail.street}`);
    S.ctx.progress(null);
    A.play('phone-buzz');
    meter(S, `waiting on ${hail.street}`);
  }
  function standFigure(S, f) {
    const g = figure(f.appearance);
    f.own = true;
    g.userData.seat = null;
    A.group.add(g);
    g.position.set(f.hail.standX, world.heightAt(f.hail.standX, f.hail.standZ, 2), f.hail.standZ);
    g.rotation.set(0, Math.atan2(f.hail.x - f.hail.standX, f.hail.z - f.hail.standZ), 0);
    f.state = 'idle';
  }
  function board(S) {
    const f = S.fare, cab = S.cab;
    S.phase = 'boarding'; S.t = 0;
    cab.hold = true;
    if (S.marker) { S.marker.remove(); S.marker = null; }
    S.ctx.gps(null);
    const seats = (cab.ud && cab.ud.seats) || [];
    f.seat = seats.length > 2 ? 2 : seats.length > 1 ? 1 : -1;
    const door = cab.doorPoint(f.seat >= 0 ? f.seat : 1);
    // swap a real pedestrian for our own figure as they reach the door
    let from = { x: f.hail.standX, z: f.hail.standZ };
    if (S.ped) {
      try { if (S.ped.pos) from = { x: S.ped.pos.x, z: S.ped.pos.z }; f.appearance = S.ped.appearance || f.appearance; S.ped.remove(); } catch (err) { /* ignore */ }
      S.ped = null;
      standFigure(S, f);
      fig.position.set(from.x, world.heightAt(from.x, from.z, 2), from.z);
    }
    f.walk = { x0: from.x, z0: from.z, x1: door.x, z1: door.z };
    f.state = 'walk';
    A.play('door-open', { x: cab.pos.x, z: cab.pos.z });
  }
  function seatFare(S) {
    const f = S.fare, cab = S.cab;
    if (f.seat >= 0) { try { game.vehicles.seat(cab, fig, f.seat); } catch (err) { hideFigure(); } } else hideFigure();
    f.state = 'seated'; f.aboard = true; f.walk = null;
    cab.hold = false;
    A.play('door-close', { x: cab.pos.x, z: cab.pos.z });
    // where to?
    const minD = clamp(230 + S.streak * 25, 230, 420), maxD = clamp(520 + S.streak * 60, 520, 1100);
    const dest = pickDest(cab.pos.x, cab.pos.z, minD, maxD);
    if (!dest) { S.ctx.fail('Nowhere to go — the city is closed'); return; }
    f.dest = dest;
    let dist = Math.hypot(dest.x - cab.pos.x, dest.z - cab.pos.z) * 1.3;
    try { const route = world.findPath([cab.pos.x, cab.pos.z], [dest.x, dest.z]); if (route && route.length > 1) dist = polyLen(route); } catch (err) { /* keep the estimate */ }
    f.dist = dist;
    f.price = Math.round(8 + dist * 0.085);
    f.pool = f.price * 0.4;
    f.par = dist / 13.5 + 7;
    f.t = 0;
    S.phase = 'ride';
    S.marker = S.ctx.marker({ x: dest.x, z: dest.z, kind: 'dest', radius: 6.5, label: dest.label, vehicleOnly: true });
    S.ctx.gps(dest.x, dest.z, { label: dest.label });
    S.ctx.objective(`Take ${f.name} to ${dest.label}`);
    const hello = rnd(HELLO).replace('{dest}', dest.label);
    A.toast(`${f.name}: '${hello}'`, 'info');
    meter(S, `to ${dest.label}`);
  }
  function alight(S, bailed) {
    const f = S.fare, cab = S.cab;
    S.phase = 'alighting'; S.t = 0;
    cab.hold = true;
    if (S.marker) { S.marker.remove(); S.marker = null; }
    S.ctx.gps(null); S.ctx.progress(null);
    S.ctx.objective('On duty — looking for a fare');
    const tip = bailed ? 0 : currentTip(f);
    f.aboard = false;
    // out of the back door and off towards the pavement
    const door = cab.doorPoint(f.seat >= 0 ? f.seat : 1), away = cab.local(-(cab.half.w + 3.4), -1.4);
    fig.userData.seat = null; A.group.add(fig);
    fig.position.set(door.x, world.heightAt(door.x, door.z, cab.pos.y + 1), door.z); fig.rotation.set(0, cab.heading, 0);
    f.walk = { x0: door.x, z0: door.z, x1: away.x, z1: away.z };
    f.state = 'walk'; f.leaving = true;
    A.play('door-open', { x: cab.pos.x, z: cab.pos.z });
    if (bailed) {
      A.toast(`${f.name}: '${rnd(BAIL)}'`, 'warn');
      if (S.streak > 0) A.toast(`Streak of ${S.streak} lost`, 'warn');
      S.streak = 0;
      A.play('mission-fail');
    } else {
      const m = mult(S.streak), total = Math.round((f.price + tip) * m);
      const good = tip >= f.price * 0.45, poor = tip <= f.price * 0.08;
      A.toast(`${f.name}: '${rnd(good ? BYE_GOOD : poor ? BYE_BAD : BYE_OK)}'`, 'info');
      A.pay(total, tip > 0 ? `fare $${f.price} + tip $${tip}${m > 1 ? ` · ×${m.toFixed(1)}` : ''}` : `fare${m > 1 ? ` ×${m.toFixed(1)}` : ''}, no tip`);
      S.streak++; S.fares++; S.earned += total;
      S.bestStreak = Math.max(S.bestStreak, S.streak);
      const T = A.state.taxi;
      T.fares++; T.earned += total;
      if (S.streak > T.bestStreak) { T.bestStreak = S.streak; if (S.streak >= 2) A.toast(`New best streak: ${S.streak} fares`, 'info'); }
      game.bus.emit('activities:fare', { total, tip, fare: f.price, streak: S.streak });
    }
    meter(S, bailed ? 'walked off' : 'paid');
  }
  function onCrash(S, e) {
    const f = S.fare;
    if (!e || e.vehicle !== S.cab || !f || !f.aboard) return;
    if (e.speed >= 5) {
      f.crashes++; f.mood = Math.max(0, f.mood - 0.3);
      A.toast(`${f.name}: '${rnd(OUCH)}'`, 'warn');
      if (f.crashes >= 4) { alight(S, true); return; }
    } else if (e.speed >= 2.6) { f.mood = Math.max(0, f.mood - 0.08); if (A.rng() < 0.4) A.toast(`${f.name}: '${rnd(BUMP)}'`, 'info'); }
    meter(S);
  }

  function tick(S, dt) {
    const ctx = S.ctx, p = game.player, cab = S.cab;
    if (S.phase === 'find-cab') {
      const v = p.vehicle;
      if (v && v.type === 'taxi') { goOnDuty(S, v); return; }
      if (S.blip && S.wantCab && !S.wantCab.removed) { S.blip.x = S.wantCab.pos.x; S.blip.z = S.wantCab.pos.z; }
      return;
    }
    if (!cab || cab.removed) { ctx.fail('Your cab is gone'); return; }
    const f = S.fare, sp = Math.abs(cab.speed);
    switch (S.phase) {
      case 'cruise':
        S.wait -= dt;
        if (S.wait <= 0) nextFare(S);
        break;
      case 'pickup': {
        f.waited += dt;
        // lost the pedestrian (they wandered off or were removed)? stand our own figure in
        if (S.ped && (S.ped.removed || !S.ped.group || !S.ped.group.parent || (S.ped.pos && Math.hypot(S.ped.pos.x - f.hail.standX, S.ped.pos.z - f.hail.standZ) > 7))) { try { S.ped.remove(); } catch (err) { /* ignore */ } S.ped = null; standFigure(S, f); }
        const d = Math.hypot(cab.pos.x - f.hail.x, cab.pos.z - f.hail.z);
        if (d < 55) { f.waveT = (f.waveT || 0) - dt; if (f.waveT <= 0) { f.waveT = 2.2; if (S.ped) { try { S.ped.emote('wave', 2.4); } catch (err) { /* ignore */ } } } f.state = 'wave'; } else f.state = 'idle';
        if (S.marker && S.marker.inside && sp < 1.3 && p.vehicle === cab) board(S);
        else if (f.waited > 80) {
          A.toast(`${f.name} flagged another cab${S.streak ? ` — streak of ${S.streak} lost` : ''}`, 'warn');
          S.streak = 0; dropFare(S); S.phase = 'cruise'; S.wait = 1.5; ctx.objective('On duty — looking for a fare'); meter(S);
        }
        break;
      }
      case 'boarding':
        S.t += dt;
        if (S.t >= 1.25) seatFare(S);
        break;
      case 'ride': {
        f.t += dt;
        if (sp > 27) { f.fast += dt; if (f.fast > 2.2 && !f.whee) { f.whee = 1; A.toast(`${f.name}: '${rnd(WHEE)}'`, 'info'); } } else f.fast = Math.max(0, f.fast - dt);
        S.meterT = (S.meterT || 0) - dt;
        if (S.meterT <= 0) { S.meterT = 0.25; const tip = currentTip(f); ctx.progress('Tip', clamp(tip / (f.price * 1.0), 0, 1)); meter(S); }
        if (S.marker && S.marker.inside && sp < 1.5 && p.vehicle === cab) alight(S, false);
        else if (cab.sunk) { f.mood = 0; }
        break;
      }
      case 'alighting':
        S.t += dt;
        if (S.t >= 1.5) {
          cab.hold = false;
          S.phase = 'cruise'; S.wait = 3.6;
          S.gone = { t: 0 };                      // the figure keeps walking off for a moment (see animate)
          // with the pedestrian system in, they simply become one of the crowd
          if (fig && fig.parent === A.group && game.peds && typeof game.peds.spawn === 'function') {
            try { const q = game.peds.spawn({ x: fig.position.x, z: fig.position.z, heading: fig.rotation.y, appearance: f.appearance, behaviour: 'walk' }); if (q) { hideFigure(); S.gone = null; S.wait = 1.2; } } catch (err) { /* keep our own */ }
          }
          S.fare = null;
          ctx.objective('On duty — looking for a fare');
          meter(S);
        }
        break;
      default: break;
    }
  }
  function dropFare(S) {
    if (S.marker) { S.marker.remove(); S.marker = null; }
    if (S.ped) { try { S.ped.remove(); } catch (err) { /* ignore */ } S.ped = null; }
    hideFigure();
    S.ctx.gps(null); S.ctx.progress(null);
    S.fare = null;
  }

  let animT = 0;
  function animate(S, dt) {
    animT += dt;
    const f = S.fare;
    // the hail bubble follows whoever is waiting (a pedestrian or our own figure)
    if (bubble || (f && S.phase === 'pickup')) {
      const b = hailBubble(), who = f && S.phase === 'pickup' ? (S.ped && S.ped.group ? S.ped.group : f.own ? fig : null) : null;
      if (who) {
        const cam = game.camera.camera.position, d = Math.hypot(who.position.x - cam.x, who.position.z - cam.z);
        const k = clamp(d / 16, 1, 4.2);
        b.position.set(who.position.x, who.position.y + 2.25 + k * 0.32 + Math.sin(animT * 4) * 0.08, who.position.z);
        b.scale.set(1.9 * k, 1.1 * k, 1); b.visible = d < 170;
      } else if (b.visible) b.visible = false;
    }
    if (S.gone) {                                // last passenger strolling away, then gone
      S.gone.t += dt;
      if (fig && fig.parent === A.group && !f) {
        const k = S.gone.t;
        if (k < 1.6) { fig.position.x += Math.sin(fig.rotation.y) * 1.5 * dt; fig.position.z += Math.cos(fig.rotation.y) * 1.5 * dt; fig.position.y = world.heightAt(fig.position.x, fig.position.z, fig.position.y + 0.4); M.animateCharacter(fig, { state: 'walk', speed: 1.5 }, animT, dt); }
        else { M.animateCharacter(fig, { state: 'wave', speed: 0 }, animT, dt); }
        if (k > 3.4) { hideFigure(); S.gone = null; }
      } else S.gone = null;
    }
    if (!f || !fig || !f.own) return;
    if (f.state === 'seated') {
      const cab = S.cab;
      M.animateCharacter(fig, { state: 'drive', speed: Math.abs(cab.speed), steer: 0, seat: cab.ud.seats && cab.ud.seats[f.seat], vehicle: cab.group, look: Math.sin(animT * 0.6) * 0.5 }, animT, dt);
      try { game.vehicles.placeSeated(fig); } catch (err) { /* ignore */ }
      return;
    }
    if (f.walk) {
      const w = f.walk, dur = f.leaving ? 1.5 : 1.15;
      const k = clamp(S.t / dur, 0, 1), x = lerp(w.x0, w.x1, k), z = lerp(w.z0, w.z1, k);
      fig.position.set(x, world.heightAt(x, z, fig.position.y + 0.5), z);
      const want = Math.atan2(w.x1 - w.x0, w.z1 - w.z0);
      fig.rotation.y += angleDiff(fig.rotation.y, want) * damp(12, dt);
      M.animateCharacter(fig, { state: k < 1 ? 'walk' : (f.leaving ? 'wave' : 'idle'), speed: 2.2 }, animT, dt);
      return;
    }
    // waiting at the kerb: face the cab and wave when it is close
    const cab = S.cab;
    if (cab) { const want = Math.atan2(cab.pos.x - fig.position.x, cab.pos.z - fig.position.z); fig.rotation.y += angleDiff(fig.rotation.y, want) * damp(4, dt); }
    M.animateCharacter(fig, { state: f.state === 'wave' ? 'wave' : 'idle', speed: 0 }, animT, dt);
  }

  function clockOff(S, why) {
    if (!S.ctx.active) return;
    const f = S.fare;
    if (f && f.aboard) A.toast(`${f.name}: 'Hey! We are not there yet!'`, 'warn');
    const fares = S.fares, best = S.bestStreak, bonus = fares ? 10 * best + 5 * fares : 0;
    S.ctx.pass({
      reward: bonus, title: fares ? 'Shift over' : 'Off the clock',
      subtitle: fares ? `${fares} fare${fares === 1 ? '' : 's'} · ${money(S.earned)} on the meter · best streak ${best}` : 'No fares this time. The kerbs will wait.',
    });
  }
  function endShift(S) {
    A.removeSession(S);
    if (S.cab) S.cab.hold = false;
    if (S.ped) { try { S.ped.remove(); } catch (err) { /* ignore */ } S.ped = null; }
    hideFigure();
    if (bubble) bubble.visible = false;
    A.ui.cab.hide();
    if (shift === S) shift = null;
  }

  // ---------------------------------------------------------------- always on: the "go on duty" prompt + the depot marker
  let poll = 0;
  function update(dt) {
    poll -= dt;
    if (poll > 0) return;
    poll = 0.25;
    const v = game.player.vehicle;
    const owner = A.promptOwner();
    if (v && v.type === 'taxi' && !shift && !A.jobActive() && (!owner || owner === 'taxi') && !A.ui.panel.open) {
      A.prompt('taxi', { key: 'E', label: 'Okoro Cabs · go on duty' }, () => { if (!A.jobActive()) A.startJob('act-taxi'); });
    } else if (owner === 'taxi') A.prompt('taxi', null);
  }
  if (depot) {
    const s = settle(world, depot.x, depot.z, 0.6, 5);
    game.markers.add({ x: s.x, z: s.z, kind: 'mission', radius: 2.3, label: 'Okoro Cabs · dispatcher', footOnly: true, blip: false, beam: false,
      onEnter: () => { if (!A.jobActive()) A.prompt('depot', { key: 'E', label: 'Mr. Okoro · start a cab shift' }, () => { A.prompt('depot', null); A.startJob('act-taxi'); }); },
      onExit: () => A.prompt('depot', null) });
  }

  const jobs = [{
    id: 'act-taxi', title: 'Okoro Cabs: On the Meter', giver: 'Mr. Okoro', kind: 'taxi', repeatable: true, order: 210, reward: 45,
    blurb: 'Take any Bay Cab out and work the kerbs. Fares pay by distance, tips reward a quick, smooth ride, and every fare in a row multiplies the next. Leave the cab to end the shift.',
    rules: { sea: 'ignore', busted: 'fail' },
    start,
  }];

  return {
    update, jobs,
    stop() { /* the job's own cleanup does the work when it is aborted */ },
    leftovers: () => ({ cabShift: shift ? 1 : 0, cabFigure: fig && fig.parent ? 1 : 0, cabBubble: bubble && bubble.visible ? 1 : 0 }),
    debug: {
      status() {
        const S = shift; if (!S) return null;
        const f = S.fare;
        return { phase: S.phase, streak: S.streak, fares: S.fares, earned: S.earned, cab: S.cab ? { x: +S.cab.pos.x.toFixed(1), z: +S.cab.pos.z.toFixed(1), speed: +S.cab.speed.toFixed(1) } : null,
          fare: f ? { name: f.name, aboard: f.aboard, hail: f.hail, dest: f.dest || null, price: f.price, tip: currentTip(f), crashes: f.crashes, par: f.par, t: f.t, usingPed: !!S.ped } : null,
          target: S.marker ? { x: S.marker.x, z: S.marker.z, inside: S.marker.inside } : null };
      },
      destinations: () => destinations().map((d) => `${d.label} @ ${d.x.toFixed(0)},${d.z.toFixed(0)} (${d.street})`),
      pickHail: (x, z) => pickHail(x, z, 40, 300),
      /** put the cab a few car lengths short of the current pick-up or drop-off, pointing at it */
      warpNearTarget(back = 22) {
        const S = shift; if (!S || !S.marker || !S.cab) return false;
        const f = S.fare, h = S.phase === 'pickup' ? f.hail.heading : f.dest.heading;
        const x = S.marker.x - Math.sin(h) * back, z = S.marker.z - Math.cos(h) * back;
        game.teleport(x, z, h);
        return { x, z, heading: h, tx: S.marker.x, tz: S.marker.z };
      },
      crash: (speed = 8) => { const S = shift; if (S) onCrash(S, { vehicle: S.cab, speed }); },
      best: () => A.state.taxi.bestStreak,
    },
  };
}
