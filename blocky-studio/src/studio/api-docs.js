// THE single source of truth for the Pegtown Lua API.
// The Studio's Docs panel renders this file, and game authors (people and agents) write games from it.
// Every `snippet` is a complete, runnable piece of Lua (tests/peg-core-docs.mjs runs them all).
//
// Shape: API_DOCS = { facts: [...], sections: [{ id, title, icon, blurb, items: [{ name, sig, desc, snippet }] }], lists: {...} }

export const LISTS = {
  shapes: ['block', 'ball', 'cylinder', 'wedge', 'cone', 'arch', 'ring', 'star'],
  materials: ['paint', 'wood', 'glass', 'neon', 'grass', 'lava', 'ice', 'bouncy', 'metal', 'fabric', 'sand', 'water', 'cloud', 'candy'],
  // the ten palette colours first; any '#rrggbb' works too
  colors: ['barn red', 'mustard', 'sage', 'robin blue', 'plum', 'cream', 'clay pink', 'forest', 'ink', 'natural beech',
    'coral', 'poppy', 'terracotta', 'rust', 'pumpkin', 'apricot', 'peach', 'brick', 'honey', 'butter', 'gold', 'straw',
    'leaf', 'moss', 'pistachio', 'mint', 'lime', 'pine', 'olive', 'sky', 'teal', 'lagoon', 'denim', 'navy', 'ice blue', 'cornflower',
    'lilac', 'lavender', 'grape', 'berry', 'rose', 'blush', 'bubblegum', 'walnut', 'cocoa', 'toffee', 'sand', 'oatmeal', 'stone',
    'pebble', 'slate', 'charcoal', 'snow', 'chalk', 'silver',
    'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'white', 'black', 'brown', 'grey'],
  skies: ['day', 'sunset', 'night', 'space', 'candy', 'storm'],
  decor: ['tree', 'pine', 'flower', 'bush', 'cloud', 'flag', 'signpost', 'crate', 'lantern', 'fence', 'mushroom', 'rock', 'cactus', 'snowman', 'rocket', 'turret', 'windmill'],
  sounds: ['jump', 'double-jump', 'land', 'step', 'coin', 'gem', 'checkpoint', 'die', 'respawn', 'win', 'lose', 'bounce', 'button', 'door',
    'error', 'place', 'remove', 'tick', 'countdown', 'go', 'whoosh', 'splash', 'teleport', 'power-up', 'boost', 'pop', 'chime',
    'ui-hover', 'ui-click', 'ui-open', 'ui-close'],
  fx: ['confetti', 'coin', 'dust', 'poof', 'sparkle', 'splash', 'checkpoint', 'fireworks', 'sizzle'],
  music: ['obby', 'chill', 'race', 'spooky', 'space', 'hub', 'victory', 'none'],
  eases: ['sine', 'linear', 'quad', 'quadIn', 'quadOut', 'cubic', 'cubicIn', 'cubicOut', 'back', 'backIn', 'backOut', 'bounce', 'elastic', 'step'],
  statIcons: ['coin', 'star', 'heart', 'clock', 'flag', 'trophy', 'bolt', 'check', 'x'],
  emotes: ['wave', 'cheer', 'dance', 'sit', 'dizzy'],
  keys: ['a…z', '0…9', 'space', 'enter', 'shift', 'up', 'down', 'left', 'right', 'tab'],
};

export const FACTS = [
  'Units: 1 unit is the edge of a small block. Your peg is about 2 tall and 1 wide. Y is up.',
  'A part\'s pos is its CENTRE. A floor part{ size = {8, 1, 8}, pos = {0, 0, 0} } has its top at y = 0.5.',
  'spawn, checkpoint, goal, coin, gem and decor positions are where their BASE sits — put them on top of a floor (floor top y).',
  'The player starts facing +Z ("forward"), with the camera behind. +X is on the player\'s left. facing is in degrees: 0 = +Z, 90 = +X, 180 = −Z.',
  'Jumping: a full jump rises about 3 units and clears a gap up to 6 wide at normal speed (4–5 is comfortable; ledges up to 3 higher can be reached). Holding Space longer jumps higher; a tap is a small hop. Double jump adds about 2.5 more height and 4 more distance.',
  'Walking: kerbs, pads and stairs up to 0.6 high are walked onto without jumping. Anything taller needs a jump.',
  'Defaults: player.speed = 10, player.jumpPower = 20, game.gravity(60).',
  'A wedge is a ramp whose low lip points to +Z and which climbs towards −Z. To climb as you walk forward (+Z) use rot = {0, 180, 0}; to climb towards +X use rot = {0, -90, 0}; towards −X use rot = {0, 90, 0}. Ramps up to about 43° (height ≤ 0.9 × length) can be walked; steeper ones cannot be climbed.',
  'Rings and stars lie flat along their thinnest size: size = {4, 4, 0.6} stands up like a hoop facing +Z, size = {4, 0.6, 4} lies flat like a doughnut. Arches are walked through along Z.',
  'Falling below the lowest part by ~18 units respawns the player at the last checkpoint (or the spawn). Change it with game.fallLimit(y).',
  'Positions and sizes are tables: {x, y, z}. Reading p.pos gives a table with .x .y .z (and you can add them: p.pos + {0, 2, 0}).',
  'Scripts run top to bottom once to build the world; things that happen later go in callbacks (onTouch, game.every, game.onUpdate, game.after) or in task(function() … wait(1) … end).',
  'Up to 6000 parts. Hundreds of part{} calls in loops are fine and fast.',
  'Bounce pads: a pad you LAND on can be solid. A pad you WALK onto from the side should be a cushion that lets you in: part{ size = {4, 1, 4}, pos = {0, 0.5, 6}, bounce = 26, solid = false }. The bounce starts where you touch the pad, not at its middle.',
  'Coins and gems stay where you create them (setting .pos later does nothing). To have coins "ride" something that moves, hang them in its path instead.',
  'After a countdown, call game.timer.hide() before game.win(...) so the win card does not show "Time 0:00". To add time to a running countdown, start it again: game.timer.countdown(game.timer.get() + 2, onDone).',
  'game.camera{ pitch, distance, yaw } changes the view for this game only; the next game starts from the normal view again.',
];

export const SECTIONS = [
  {
    id: 'start', title: 'Start here', icon: 'lightbulb',
    blurb: 'A game is one Lua script. Build some parts, place a spawn and a goal, press Run.',
    items: [
      {
        name: 'A tiny game', sig: 'spawn{ } · part{ } · goal{ }',
        desc: 'The smallest complete game: a floor, somewhere to start and somewhere to finish.',
        snippet: `game.title("My First Game")
game.sky("day")

part{ size = {12, 1, 12}, pos = {0, 0, 0}, color = "sage", material = "grass" }
part{ size = {6, 1, 6}, pos = {0, 1, 12}, color = "mustard" }
part{ size = {6, 1, 6}, pos = {0, 2, 22}, color = "robin blue" }

spawn{ pos = {0, 0.5, 0} }
coin{ pos = {0, 3, 12} }
goal{ pos = {0, 2.5, 22} }`,
      },
      {
        name: 'Build with loops', sig: 'for i = 1, n do part{ } end',
        desc: 'Loops make staircases, grids and bridges in a few lines. pick{} and random() add variety.',
        snippet: `for i = 1, 8 do
  part{
    size = {4, 1, 4},
    pos = {0, i * 1.5, i * 6},
    color = pick{ "barn red", "mustard", "sage", "robin blue", "plum" },
  }
end`,
      },
      {
        name: 'Make things happen', sig: 'p:onTouch(function(plr) … end)',
        desc: 'Callbacks run later, when something happens: a touch, a timer, a key press.',
        snippet: `local button = part{ size = {2, 0.4, 2}, pos = {4, 0.7, 0}, color = "barn red", label = "Press me" }
button:onTouch(function(plr)
  button.color = "sage"
  sound("button")
  game.message("Click!", 1.5)
end)`,
      },
    ],
  },
  {
    id: 'game', title: 'game — the world', icon: 'settings',
    blurb: 'Set the scene and talk to the player.',
    items: [
      { name: 'game.title', sig: 'game.title(text)', desc: 'Name your game. Shown on the HUD and used when you save it to your shelf.', snippet: 'game.title("Lava Loft")' },
      { name: 'game.sky', sig: 'game.sky(name)', desc: 'Choose the sky and lighting: day, sunset, night, space, candy or storm.', snippet: 'game.sky("sunset")' },
      { name: 'game.gravity', sig: 'game.gravity(number)', desc: 'How hard things fall. 60 is normal; 20 feels like the moon.', snippet: 'game.gravity(25)' },
      { name: 'game.music', sig: 'game.music(track)', desc: 'Pick the background music: obby, chill, race, spooky, space, hub — or "none".', snippet: 'game.music("obby")' },
      { name: 'game.message', sig: 'game.message(text, seconds)', desc: 'Pop a message up on screen for a few seconds (default 2.5).', snippet: 'game.message("Go!", 2)' },
      { name: 'game.hint', sig: 'game.hint(text)', desc: 'A small line of text that stays at the bottom of the screen until you change it. game.hint("") removes it.', snippet: 'game.hint("Collect all 5 coins")' },
      { name: 'game.win', sig: 'game.win(text)', desc: 'End the game with a win card (confetti included). Shows the timer and stats.', snippet: 'local trophy = part{ shape = "star", size = {2, 2, 0.6}, pos = {0, 3, 6}, color = "gold", material = "neon", solid = false }\ntrophy:onTouch(function() game.win("You found the star!") end)' },
      { name: 'game.lose', sig: 'game.lose(text)', desc: 'End the game with a "try again" card.', snippet: 'game.after(60, function() game.lose("Out of time!") end)' },
      { name: 'game.reset', sig: 'game.reset()', desc: 'Start the whole game again from the top of the script.', snippet: 'game.onKey("r", function() game.reset() end)' },
      { name: 'game.time', sig: 'game.time() → seconds', desc: 'Seconds since the game started.', snippet: 'game.onKey("t", function() print("Playing for", round(game.time(), 0.1), "seconds") end)' },
      { name: 'game.fallLimit', sig: 'game.fallLimit(y)', desc: 'Falling below this height respawns the player. By default it sits a little under your lowest part.', snippet: 'game.fallLimit(-10)' },
      { name: 'game.camera', sig: 'game.camera{ yaw, pitch, distance }', desc: 'Point the camera. yaw is the direction it looks (degrees, 0 = +Z), pitch is how high it sits (−20 to 80), distance is how far back (4 to 40). The player can still drag to look around.', snippet: 'game.camera{ yaw = 0, pitch = 35, distance = 16 }' },
    ],
  },
  {
    id: 'events', title: 'Events & time', icon: 'clock',
    blurb: 'Run code later, again and again, or when a key is pressed.',
    items: [
      { name: 'game.onUpdate', sig: 'game.onUpdate(function(dt) … end)', desc: 'Runs 60 times a second. dt is the time step in seconds (1/60). Great for custom movement.', snippet: `local ball = part{ shape = "ball", size = {2, 2, 2}, pos = {0, 3, 8}, color = "barn red" }
game.onUpdate(function(dt)
  ball.y = 3 + math.sin(game.time() * 3) * 1.5
end)` },
      { name: 'game.after', sig: 'game.after(seconds, function() … end) → timer', desc: 'Run something once, later. Returns a timer you can :cancel().', snippet: 'game.after(3, function() game.message("Three seconds in!") end)' },
      { name: 'game.every', sig: 'game.every(seconds, function() … end) → timer', desc: 'Run something again and again. Keep the timer to :cancel() it.', snippet: `local n = 0
local ticker
ticker = game.every(1, function()
  n = n + 1
  print("tick", n)
  if n == 5 then ticker:cancel() end
end)` },
      { name: 'task / wait', sig: 'task(function() … wait(seconds) … end)', desc: 'A task is a little story that can pause with wait(). Perfect for countdowns and sequences. (wait also works at the top level of your script and inside touch/timer/key callbacks, but not inside game.onUpdate.)', snippet: `task(function()
  for i = 3, 1, -1 do
    game.message(i, 0.9)
    sound("countdown")
    wait(1)
  end
  game.message("Go!", 1)
  sound("go")
end)` },
      { name: 'game.onKey', sig: 'game.onKey(key, function() … end)', desc: 'Runs when a key is pressed. Keys: letters, digits, "space", "enter", "shift", "up", "down", "left", "right". (W A S D, arrows and Space already move the player.)', snippet: `game.onKey("e", function()
  fx("sparkle", player.pos + {0, 2, 0})
  sound("chime")
end)` },
      { name: 'game.isKeyDown', sig: 'game.isKeyDown(key) → true/false', desc: 'Is this key held down right now? Use it inside game.onUpdate.', snippet: `game.onUpdate(function(dt)
  if game.isKeyDown("shift") then player.speed = 16 else player.speed = 10 end
end)` },
      { name: 'game.onDeath', sig: 'game.onDeath(function(reason) … end)', desc: 'Runs when the player is knocked out. reason is "fall", "hazard", "squash" or "script".', snippet: `game.stat("Lives", 3, "heart")
game.onDeath(function(reason)
  if game.addStat("Lives", -1) <= 0 then game.lose("Out of lives!") end
end)` },
      { name: 'game.onRespawn', sig: 'game.onRespawn(function() … end)', desc: 'Runs each time the player pops back at the checkpoint.', snippet: 'game.onRespawn(function() game.message("Back you go!", 1.2) end)' },
    ],
  },
  {
    id: 'score', title: 'Score & timer', icon: 'trophy',
    blurb: 'Numbers on the HUD.',
    items: [
      { name: 'game.stat', sig: 'game.stat(name, value, icon)', desc: 'Show a number (or text) on the HUD. icon is optional: coin, star, heart, clock, flag, trophy, bolt.', snippet: 'game.stat("Lives", 3, "heart")' },
      { name: 'game.addStat', sig: 'game.addStat(name, amount) → new value', desc: 'Add to a stat (amount can be negative). Returns the new value.', snippet: 'game.stat("Score", 0)\ngame.every(1, function() game.addStat("Score", 10) end)' },
      { name: 'game.getStat', sig: 'game.getStat(name) → value', desc: 'Read a stat.', snippet: 'game.stat("Keys", 2)\nprint("Keys:", game.getStat("Keys"))' },
      { name: 'game.timer', sig: 'game.timer.start() · stop() · reset() · get() · hide()', desc: 'A stopwatch on the HUD. It stops by itself when the player wins, and the time is shown on the win card.', snippet: 'game.timer.start()' },
      { name: 'game.timer.countdown', sig: 'game.timer.countdown(seconds, function() … end)', desc: 'Count down on the HUD and run the function at zero.', snippet: 'game.timer.countdown(45, function() game.lose("Time is up!") end)' },
    ],
  },
  {
    id: 'parts', title: 'Parts — building blocks', icon: 'block',
    blurb: 'Everything you stand on is a part.',
    items: [
      {
        name: 'part', sig: 'part{ shape, size, pos, rot, color, material, solid, visible, name, … } → part',
        desc: 'Make a part. Everything is optional. shape: block (default), ball, cylinder, wedge, cone, arch, ring, star. size = {x, y, z}; pos is the centre; rot is in degrees {x, y, z}. You can also pass kill, bounce, conveyor, slippery, spin, label, onTouch and onLeave right here.',
        snippet: `local p = part{
  shape = "block", size = {6, 1, 6}, pos = {0, 4, 0}, rot = {0, 45, 0},
  color = "mustard", material = "wood", name = "start",
}`,
      },
      { name: 'Properties', sig: 'p.pos · p.x · p.y · p.z · p.size · p.rot · p.color · p.material · p.shape · p.solid · p.visible · p.name', desc: 'Read or change any of these at any time. p.pos returns a table with .x .y .z (a copy — assign a new table to move the part).', snippet: `local p = part{ size = {4, 1, 4}, pos = {0, 2, 6}, color = "sage" }
p.color = "barn red"
p.size = {6, 1, 6}
p.pos = {0, 3, 8}
p.y = p.y + 1
print(p.pos.x, p.pos.y, p.pos.z)` },
      { name: 'p:move', sig: 'p:move{dx, dy, dz}', desc: 'Nudge a part from where it is now.', snippet: 'local p = part{ size = {4, 1, 4}, pos = {0, 2, 6} }\np:move{0, 2, 0}' },
      { name: 'p:destroy', sig: 'p:destroy()', desc: 'Remove a part for good.', snippet: `local tile = part{ size = {4, 1, 4}, pos = {0, 1, 6}, color = "clay pink" }
tile:onTouch(function()
  game.after(0.6, function() tile:destroy() end)
end)` },
      { name: 'p:clone', sig: 'p:clone{ overrides } → part', desc: 'Copy a part, changing whatever you pass.', snippet: `local step = part{ size = {4, 1, 4}, pos = {0, 1, 6}, color = "plum" }
for i = 1, 4 do step:clone{ pos = {0, 1 + i, 6 + i * 5} } end` },
      { name: 'find / findAll', sig: 'find(name) → part or nil · findAll(name) → list', desc: 'Look parts up by their name.', snippet: `part{ size = {4, 1, 4}, pos = {0, 1, 6}, name = "bridge" }
local b = find("bridge")
if b then b.color = "gold" end` },
      { name: 'Ghost parts', sig: 'solid = false · visible = false', desc: 'solid = false lets the player walk through (decoration, pickups, lasers). visible = false hides a part but keeps it solid (secret bridges).', snippet: 'part{ size = {4, 1, 10}, pos = {0, 1, 8}, visible = false, name = "secret bridge" }\npart{ shape = "ring", size = {5, 5, 0.6}, pos = {0, 4, 8}, color = "gold", solid = false }' },
      { name: 'p:label', sig: 'p:label(text)', desc: 'Float a little sign above a part. p:label(nil) removes it. (Or pass label = "…" to part{}.)', snippet: 'local p = part{ size = {4, 1, 4}, pos = {0, 1, 6} }\np:label("Jump here")' },
    ],
  },
  {
    id: 'motion', title: 'Motion — tween & spin', icon: 'bolt',
    blurb: 'Moving platforms carry the player. Spinning bars push them.',
    items: [
      {
        name: 'p:tween', sig: 'p:tween({ pos, by, rot, size, color }, seconds, { ease, loop, yoyo, delay, onDone })',
        desc: 'Glide a part to new values. pos is where to go; by = {dx, dy, dz} moves relative to where it is. loop = true repeats forever (or a number of extra times); yoyo = true goes back and forth; ease: sine (default), linear, quad, cubic, back, bounce, elastic (+ In / Out versions).',
        snippet: `local lift = part{ size = {4, 1, 4}, pos = {0, 1, 8}, color = "robin blue" }
lift:tween({ by = {0, 6, 0} }, 2.5, { loop = true, yoyo = true })`,
      },
      { name: 'Tween a colour', sig: 'p:tween({ color = name }, seconds, opts)', desc: 'Colours fade smoothly too.', snippet: 'local lamp = part{ shape = "ball", size = {2, 2, 2}, pos = {0, 3, 6}, color = "cream", material = "neon" }\nlamp:tween({ color = "barn red" }, 0.8, { loop = true, yoyo = true })' },
      { name: 'Door that opens once', sig: 'opts.onDone = function() … end', desc: 'onDone runs when a tween that does not loop has finished.', snippet: `local door = part{ size = {6, 6, 1}, pos = {0, 3.5, 10}, color = "walnut", material = "wood" }
local plate = part{ size = {3, 0.3, 3}, pos = {0, 0.7, 4}, color = "barn red", label = "Step here" }
part{ size = {12, 1, 24}, pos = {0, 0, 8}, color = "sage", material = "grass" }
plate:onTouch(function()
  plate.color = "sage"
  sound("door")
  door:tween({ by = {0, 7, 0} }, 1.2, { ease = "quadOut", onDone = function() print("door is open") end })
end)` },
      { name: 'p:spin', sig: 'p:spin{x, y, z}', desc: 'Spin forever, in degrees per second around each axis. {0, 90, 0} is a sweeper bar turning once every 4 seconds. p:spin{0, 0, 0} stops it.', snippet: `part{ shape = "cylinder", size = {14, 1, 14}, pos = {0, 0, 10}, color = "cream" }
local bar = part{ size = {12, 1, 1}, pos = {0, 1, 10}, color = "barn red" }
bar:spin{0, 90, 0}` },
      { name: 'p:stop', sig: 'p:stop()', desc: 'Stop all tweens and spinning on a part.', snippet: 'local p = part{ size = {4, 1, 4}, pos = {0, 2, 6} }\np:spin{0, 45, 0}\ngame.after(3, function() p:stop() end)' },
    ],
  },
  {
    id: 'surfaces', title: 'Special surfaces', icon: 'wand',
    blurb: 'One property turns a block into a hazard, a trampoline or a travelator.',
    items: [
      { name: 'p.kill', sig: 'p.kill = true', desc: 'Touching it knocks the player out (they respawn at the last checkpoint). Lava, spikes, lasers.', snippet: 'part{ size = {20, 1, 20}, pos = {0, -2, 10}, color = "pumpkin", material = "lava", kill = true }' },
      { name: 'p.bounce', sig: 'p.bounce = 28', desc: 'A bounce pad: launches the player upward at this speed (20 is a normal jump, 28 reaches about 6.5 high, 40 about 13). Touching its side bumps the player away.', snippet: 'part{ size = {4, 1, 4}, pos = {0, 0.5, 6}, color = "coral", material = "bouncy", bounce = 28 }' },
      { name: 'p.conveyor', sig: 'p.conveyor = {x, y, z}', desc: 'A belt that carries the player along at this speed (units per second).', snippet: 'part{ size = {4, 1, 12}, pos = {0, 0, 10}, color = "slate", material = "metal", conveyor = {0, 0, 6} }' },
      { name: 'p.slippery', sig: 'p.slippery = true', desc: 'Ice: hard to start, hard to stop.', snippet: 'part{ size = {8, 1, 14}, pos = {0, 0, 10}, material = "ice", slippery = true }' },
    ],
  },
  {
    id: 'touch', title: 'Touching things', icon: 'eye',
    blurb: 'React when the player touches or leaves a part or an invisible zone.',
    items: [
      { name: 'p:onTouch', sig: 'p:onTouch(function(plr, self) … end)', desc: 'Runs once each time the player starts touching the part (standing on it counts). plr is the player, self is the part.', snippet: `local pad = part{ size = {4, 1, 4}, pos = {0, 0.5, 6}, color = "plum" }
pad:onTouch(function(plr, self)
  self.color = color.random()
  plr.speed = 16
  sound("power-up")
end)` },
      { name: 'p:onLeave', sig: 'p:onLeave(function(plr, self) … end)', desc: 'Runs when the player stops touching the part.', snippet: `local pad = part{ size = {4, 1, 4}, pos = {0, 0.5, 6}, color = "plum" }
pad:onTouch(function() pad.color = "gold" end)
pad:onLeave(function() pad.color = "plum" end)` },
      { name: 'p:touching', sig: 'p:touching() → true/false', desc: 'Is the player touching this part right now?', snippet: `local pad = part{ size = {4, 1, 4}, pos = {0, 0.5, 6}, color = "teal" }
game.every(0.5, function()
  if pad:touching() then game.addStat("Charge", 1) end
end)` },
      { name: 'zone', sig: 'zone{ pos, size, onEnter, onLeave } → part', desc: 'An invisible box that notices the player. It is a non-solid part, so you can move or tween it. Add kill = true for an invisible hazard, or visible = true to see it while building.', snippet: `zone{
  pos = {0, 3, 12}, size = {8, 6, 4},
  onEnter = function(plr) game.message("Watch out ahead!") end,
  onLeave = function(plr) print("left the zone") end,
}` },
    ],
  },
  {
    id: 'pieces', title: 'Set pieces', icon: 'flag',
    blurb: 'Ready-made game objects. Their pos is where the base sits.',
    items: [
      { name: 'spawn', sig: 'spawn{ pos, facing }', desc: 'Where the player starts. facing is in degrees (0 = +Z). Without a spawn the player starts at {0, 3, 0}.', snippet: 'spawn{ pos = {0, 0.5, 0}, facing = 0 }' },
      { name: 'checkpoint', sig: 'checkpoint{ pos, facing, name, onReach }', desc: 'A pad with a flag. Step on it and that is where you come back after a fall.', snippet: 'checkpoint{ pos = {0, 0.5, 8}, name = "Halfway" }' },
      { name: 'goal', sig: 'goal{ pos, message, label, onReach }', desc: 'The finish pad with a spinning star. Touching it wins the game — or runs onReach(plr) instead if you give one.', snippet: 'goal{ pos = {0, 0.5, 12}, message = "You made it!" }' },
      { name: 'coin', sig: 'coin{ pos, value, stat, onCollect } → coin', desc: 'A spinning coin. Adds value (default 1) to the "Coins" stat (or the stat you name). coin.collected tells you if it has been picked up; coin:destroy() removes it.', snippet: `for i = 1, 5 do
  coin{ pos = {i * 2 - 6, 1.5, 6} }
end` },
      { name: 'gem', sig: 'gem{ pos, value, stat, color, onCollect } → gem', desc: 'A rarer pickup that counts in the "Gems" stat.', snippet: `gem{ pos = {0, 2, 6}, onCollect = function(plr)
  game.message("Shiny!")
  plr.doubleJump = true
end }` },
      { name: 'decor', sig: 'decor{ kind, pos, rot, scale, color, text } → decor', desc: 'Scenery that does not get in the way: tree, pine, flower, bush, cloud, flag, signpost (with text), crate, lantern, fence, mushroom, rock, cactus, snowman, rocket, turret, windmill. rot is degrees around Y. Add solid = true to make it block the player.', snippet: `decor{ kind = "tree", pos = {-5, 0.5, 4} }
decor{ kind = "signpost", pos = {3, 0.5, 4}, text = "This way!", rot = 180 }
decor{ kind = "mushroom", pos = {5, 0.5, 6}, scale = 1.5 }` },
      { name: 'label', sig: 'label{ text, pos, size } → label', desc: 'A floating sign anywhere in the world. Change it later with l.text = "…".', snippet: `local sign = label{ text = "Welcome!", pos = {0, 5, 6}, size = 1.4 }
game.after(4, function() sign.text = "Have fun" end)` },
    ],
  },
  {
    id: 'player', title: 'player', icon: 'avatar',
    blurb: 'The peg doll the player controls. Touch callbacks receive it as plr.',
    items: [
      { name: 'player.pos', sig: 'player.pos · player.x · player.y · player.z', desc: 'Where the player\'s feet are. You can set it too.', snippet: 'game.every(2, function() print("player is at", player.pos) end)' },
      { name: 'player:teleport', sig: 'player:teleport{x, y, z}', desc: 'Jump the player somewhere with a poof.', snippet: `local portal = part{ shape = "ring", size = {4, 4, 0.6}, pos = {0, 2.5, 6}, color = "lavender", material = "neon", solid = false }
portal:onTouch(function(plr)
  plr:teleport{0, 6, 20}
  sound("teleport")
end)
part{ size = {6, 1, 6}, pos = {0, 4, 20}, color = "lavender" }` },
      { name: 'player.speed', sig: 'player.speed = 10', desc: 'Running speed in units per second.', snippet: 'player.speed = 14' },
      { name: 'player.jumpPower', sig: 'player.jumpPower = 20', desc: 'Jump take-off speed. 20 jumps about 3 high; 30 about 7. Set 0 for no jumping.', snippet: 'player.jumpPower = 26' },
      { name: 'player.doubleJump', sig: 'player.doubleJump = true', desc: 'Allow a second jump in mid-air.', snippet: 'player.doubleJump = true' },
      { name: 'player:kill / respawn', sig: 'player:kill() · player:respawn()', desc: 'Knock the player out (they respawn after a moment) or send them straight back to the last checkpoint.', snippet: 'game.onKey("k", function() player:kill() end)' },
      { name: 'player.onGround', sig: 'player.onGround → true/false', desc: 'Is the player standing on something? (read-only; player.alive is there too)', snippet: 'game.onKey("g", function() print("on the ground?", player.onGround) end)' },
      { name: 'player:boost', sig: 'player:boost{x, y, z}', desc: 'Give the player a shove: y launches upward, x and z push sideways (the push fades out).', snippet: `local launcher = part{ size = {4, 0.6, 4}, pos = {0, 0.5, 6}, color = "pumpkin", label = "Launch" }
launcher:onTouch(function(plr)
  plr:boost{0, 30, 14}
  sound("boost")
end)` },
      { name: 'player.vel', sig: 'player.vel → {x, y, z}', desc: 'The player\'s velocity. You can set it.', snippet: 'game.onKey("v", function() print("speed", player.vel:length()) end)' },
      { name: 'player.frozen', sig: 'player.frozen = true', desc: 'Stop the player from moving (for countdowns and cutscenes).', snippet: `player.frozen = true
game.after(2, function() player.frozen = false game.message("Go!") end)` },
      { name: 'player.checkpoint', sig: 'player.checkpoint = {x, y, z}', desc: 'Where the player respawns. Checkpoints set this for you.', snippet: 'player.checkpoint = {0, 3, 0}' },
      { name: 'player:emote', sig: 'player:emote(name, seconds)', desc: 'Play a little animation: wave, cheer, dance, sit, dizzy.', snippet: 'game.onKey("q", function() player:emote("dance", 3) end)' },
    ],
  },
  {
    id: 'helpers', title: 'Helpers', icon: 'dice',
    blurb: 'Sounds, sparkles, randomness and maths.',
    items: [
      { name: 'sound', sig: 'sound(name)', desc: 'Play a sound: coin, gem, button, door, pop, chime, boost, power-up, teleport, splash, whoosh, tick, countdown, go, error, win, lose…', snippet: 'game.onKey("e", function() sound("chime") end)' },
      { name: 'fx', sig: 'fx(kind, {x, y, z})', desc: 'A burst of particles: confetti, coin, dust, poof, sparkle, splash, checkpoint, fireworks, sizzle. Without a position it happens at the player.', snippet: 'game.onKey("f", function() fx("fireworks", player.pos + {0, 5, 0}) end)' },
      { name: 'random', sig: 'random(a, b) · random(n) · random()', desc: 'A random whole number from a to b (or 1 to n). With decimals it gives a decimal. random() is 0 to 1.', snippet: 'for i = 1, 10 do\n  part{ size = {2, random(1, 5), 2}, pos = {random(-10, 10), 1, random(4, 20)}, color = color.random() }\nend' },
      { name: 'pick', sig: 'pick{ a, b, c }', desc: 'Choose one thing from a list at random.', snippet: 'game.sky(pick{ "day", "sunset", "candy" })' },
      { name: 'color', sig: 'color.random() · color.mix(a, b, t) · color.rgb(r, g, b) · color.hsv(h, s, v) · color.names()', desc: 'Colour helpers. Names like "barn red" and hex like "#C8452F" both work everywhere. rgb takes 0–255; hsv takes hue 0–360, then 0–1.', snippet: `for i = 0, 11 do
  part{ size = {2, 1, 2}, pos = {i * 2 - 11, 0.5, 8}, color = color.hsv(i * 30, 0.55, 0.9) }
end` },
      { name: 'vec', sig: 'vec(x, y, z)', desc: 'A position you can do maths with: add, subtract, multiply, :length(), :unit(), :distance(other).', snippet: 'local a = vec(0, 2, 0)\nlocal b = a + {0, 0, 6}\nprint(b, (b - a):length())' },
      { name: 'distance / lerp / clamp / round', sig: 'distance(a, b) · lerp(a, b, t) · clamp(v, lo, hi) · round(v, step)', desc: 'Handy maths. distance and lerp accept positions, parts or the player. All of Lua\'s math, string and table libraries are available too.', snippet: `local lamp = part{ shape = "ball", size = {1.5, 1.5, 1.5}, pos = {0, 3, 8}, color = "cream", material = "neon" }
game.onUpdate(function()
  local d = distance(player, lamp)
  lamp.color = color.mix("gold", "cream", clamp(d / 10, 0, 1))
end)` },
      { name: 'print', sig: 'print(...)', desc: 'Write to the Console tab — the best way to see what your script is doing.', snippet: 'print("Hello from Lua!", 42, {1, 2, 3})' },
    ],
  },
  {
    id: 'recipes', title: 'Recipes', icon: 'book',
    blurb: 'Bigger pieces to borrow.',
    items: [
      {
        name: 'Collect everything to win', sig: 'coins + game.getStat', desc: 'Scatter coins and win when the last one is picked up.',
        snippet: `local total = 6
part{ shape = "cylinder", size = {26, 1, 26}, pos = {0, 0, 12}, color = "sage", material = "grass" }
for i = 1, total do
  local a = i / total * math.pi * 2
  coin{ pos = {math.cos(a) * 9, 1.5, 12 + math.sin(a) * 9}, onCollect = function()
    if game.getStat("Coins") >= total then game.win("All " .. total .. " coins!") end
  end }
end
game.hint("Collect all " .. total .. " coins")`,
      },
      {
        name: 'Disappearing bridge', sig: 'onTouch + tween + destroy', desc: 'Tiles that shake loose after you step on them, then grow back.',
        snippet: `for i = 1, 6 do
  local home = {0, 2, 4 + i * 4}
  local function makeTile()
    local tile = part{ size = {3.6, 0.6, 3.6}, pos = home, color = "clay pink" }
    tile:onTouch(function()
      tile:tween({ color = "barn red" }, 0.5, { onDone = function()
        tile:destroy()
        fx("dust", home)
        game.after(2.5, makeTile)
      end })
    end)
  end
  makeTile()
end`,
      },
      {
        name: 'Falling hazards', sig: 'game.every + tween + kill', desc: 'Rain danger from the sky.',
        snippet: `part{ size = {20, 1, 20}, pos = {0, 0, 10}, color = "slate" }
game.every(0.7, function()
  local x, z = random(-9, 9), random(1, 19)
  local rock = part{ shape = "ball", size = {2, 2, 2}, pos = {x, 22, z}, color = "charcoal", kill = true }
  rock:tween({ pos = {x, 1.5, z} }, 1.6, { ease = "quadIn", onDone = function()
    fx("dust", rock.pos)
    rock:destroy()
  end })
end)`,
      },
      {
        name: 'Race against the clock', sig: 'countdown + goal', desc: 'Freeze, count in, then race the timer.',
        snippet: `part{ size = {8, 1, 40}, pos = {0, 0, 18}, color = "oatmeal" }
spawn{ pos = {0, 0.5, 2} }
goal{ pos = {0, 0.5, 35} }
player.frozen = true
task(function()
  for i = 3, 1, -1 do game.message(i, 0.9) sound("countdown") wait(1) end
  game.message("Go!", 1) sound("go")
  player.frozen = false
  game.timer.countdown(12, function() game.lose("Too slow!") end)
end)`,
      },
      {
        name: 'Patrolling hazard', sig: 'tween + kill', desc: 'A hazard that paces back and forth.',
        snippet: `part{ size = {16, 1, 8}, pos = {0, 0, 10}, color = "sage", material = "grass" }
local spiky = part{ shape = "cone", size = {2, 2.4, 2}, pos = {-6, 1.7, 10}, color = "barn red", kill = true }
spiky:tween({ pos = {6, 1.7, 10} }, 2.2, { loop = true, yoyo = true, ease = "linear" })`,
      },
    ],
  },
];

export const API_DOCS = { facts: FACTS, sections: SECTIONS, lists: LISTS };

// Flat list of every documented name (used by tests and by the editor for highlighting).
export function allSnippets() {
  const out = [];
  for (const s of SECTIONS) for (const it of s.items) if (it.snippet) out.push({ section: s.id, name: it.name, snippet: it.snippet });
  return out;
}
