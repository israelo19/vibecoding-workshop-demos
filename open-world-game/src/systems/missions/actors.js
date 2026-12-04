// Marlow Bay — lightweight scripted characters for jobs: the people who hand you a parcel, wave you in, or wait
// for you on Lantern Point. They never wander off, never panic and cost nothing when the player is far away.
//
//   const a = actors.spawn({ x, z, heading, appearance, name, state: 'idle', facePlayer: true, greet: true });
//   a = { id, name, group, pos, heading, state, appearance, goTo(x, z), emote(state, seconds), face(x, z), remove(), onArrive }
// (the same surface as a game.peds pedestrian, so jobs can treat both alike)
import * as THREE from 'three';

const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };

export function createActors(game) {
  const { M, world } = game;
  const list = [];
  const group = new THREE.Group(); group.name = 'job-actors';
  game.scene.add(group);
  let nextId = 1, clock = 0;

  function spawn(o = {}) {
    let app;
    try { app = { ...M.defaultAppearance(), ...(o.appearance || M.randomAppearance()) }; } catch (err) { app = M.defaultAppearance(); }
    let g;
    try { g = M.buildCharacter(app); } catch (err) { console.warn('[missions] could not build a character', err); return null; }
    g.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
    const x = +o.x || 0, z = +o.z || 0;
    g.position.set(x, o.y ?? world.heightAt(x, z, o.yRef ?? Infinity), z);
    g.rotation.y = +o.heading || 0;
    group.add(g);
    const a = {
      id: `actor-${nextId++}`, name: o.name || '', group: g, pos: g.position, heading: +o.heading || 0, home: +o.heading || 0,
      state: o.state || 'idle', base: o.state || 'idle', appearance: app, removed: false, onArrive: null,
      facePlayer: o.facePlayer !== false, greet: o.greet !== false, greeted: false, target: null, emoteState: null, emoteT: 0, speed: o.speed || 1.7, hidden: false,
      goTo(tx, tz) { a.target = { x: tx, z: tz }; },
      emote(state, seconds = 2) { a.emoteState = state; a.emoteT = seconds; },
      face(tx, tz) { a.home = Math.atan2(tx - g.position.x, tz - g.position.z); },
      set(state) { a.base = state; },
      remove() { if (a.removed) return; a.removed = true; group.remove(g); const i = list.indexOf(a); if (i >= 0) list.splice(i, 1); },
    };
    list.push(a);
    return a;
  }

  function update(dt) {
    if (!list.length) return;
    clock += dt;
    const cam = game.camera.camera.position, p = game.player;
    const px = p.vehicle ? p.vehicle.pos.x : p.pos.x, pz = p.vehicle ? p.vehicle.pos.z : p.pos.z;
    for (const a of list) {
      const g = a.group;
      const dc = Math.hypot(cam.x - g.position.x, cam.z - g.position.z);
      const vis = !a.hidden && dc < 170;
      if (g.visible !== vis) g.visible = vis;
      if (!vis) continue;
      const dp = Math.hypot(px - g.position.x, pz - g.position.z);
      let state = a.base, speed = 0, want = a.home;
      if (a.target) {
        const dx = a.target.x - g.position.x, dz = a.target.z - g.position.z, d = Math.hypot(dx, dz);
        if (d < 0.25) { a.target = null; if (typeof a.onArrive === 'function') { try { a.onArrive(a); } catch (err) { console.warn(err); } } }
        else {
          const step = Math.min(d, a.speed * dt);
          g.position.x += (dx / d) * step; g.position.z += (dz / d) * step;
          g.position.y = world.heightAt(g.position.x, g.position.z, g.position.y + 0.6);
          want = Math.atan2(dx, dz); state = a.speed > 3.4 ? 'run' : 'walk'; speed = a.speed;
        }
      } else if (a.facePlayer && dp < 16) want = Math.atan2(px - g.position.x, pz - g.position.z);
      if (!a.target) {
        if (a.greet && !a.greeted && dp < 11) { a.greeted = true; a.emoteState = 'wave'; a.emoteT = 2.2; }
        if (a.greeted && dp > 30) a.greeted = false;
        if (a.emoteT > 0) { a.emoteT -= dt; state = a.emoteState; }
      }
      a.heading += angleDiff(a.heading, want) * Math.min(1, 7 * dt);
      g.rotation.y = a.heading;
      a.state = state;
      if (dc < 85) { try { M.animateCharacter(g, { state, speed, steer: 0 }, clock, dt); } catch (err) { /* ignore */ } }
    }
  }

  return { spawn, update, list, group };
}
