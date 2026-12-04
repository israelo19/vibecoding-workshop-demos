-- ROCKET RALLY — your toy rocket has landed on a little wooden moon and run out of fuel.
-- Five fuel cells wait at the ends of five spokes. Fetch them in any order, then walk into the rocket.
-- Gravity is low out here, so every jump is a long floaty arc. Change a number below and watch!

---------------------------------------------------------------- change these!
local SPACE     = { gravity = 20, jumpPower = 13, height = 300 }      -- normal gravity is 60, normal jump 20
local CELLS     = 5
local ROCKET    = { scale = 1.6, countdown = 3, climb = 600, seconds = 20 }
local ASTEROIDS = { count = 4, gap = 11, drift = 3, seconds = 3 }
local RING      = { radius = 12, spin = 20, moonlets = 2 }
local COMET     = { length = 42, seconds = 3.4, rise = 5 }
local JELLIES   = { count = 4, gap = 12.5, rise = 3.5, bounce = 16 }
local CAVE      = { stones = 5, gap = 8, ceiling = 5.4 }

game.title("Rocket Rally")
game.sky("space")
game.music("space")
game.gravity(SPACE.gravity)
game.fallLimit(SPACE.height - 16)
player.jumpPower = SPACE.jumpPower                              -- with this gravity a full jump flies 12 units, a tap 6
player.doubleJump = true
game.stat("Fuel cells", "0/" .. CELLS, "bolt")

---------------------------------------------------------------- helpers
-- A round platform whose TOP is at pos (parts are positioned by their centre).
local function pad(pos, width, color, material)
  return part{ shape = "cylinder", size = {width, 1, width}, pos = pos - {0, 0.5, 0}, color = color, material = material or "paint" }
end

-- Every spoke is built along a direction. spoke(angle) gives you a function that turns
-- "d units out from the moon, y above its top, side units to the left" into a place in the world.
local function spoke(angle)
  local a = math.rad(angle)
  return function(d, y, side)
    side = side or 0
    return vec(math.sin(a) * d + math.cos(a) * side, SPACE.height + y, math.cos(a) * d - math.sin(a) * side)
  end
end

---------------------------------------------------------------- fuel cells (each one beams you home)
local HOME = vec(0, SPACE.height, 0)
local TIP = "Find " .. CELLS .. " fuel cells. The signposts point the way."
local cells, lamps = 0, {}

local function collectCell(plr)
  cells = cells + 1
  game.stat("Fuel cells", cells .. "/" .. CELLS)
  lamps[cells].material = "neon"                                -- light a lamp on the launch pad
  lamps[cells].color = "mustard"
  sound("power-up")
  if cells < CELLS then
    game.message("Fuel cell " .. cells .. " of " .. CELLS .. "!\nBeaming you back to the moon...", 2)
    game.hint(TIP)
  else
    game.message("That's all " .. CELLS .. "!\nWalk into the rocket for lift-off.", 4)
    game.hint("The rocket is fuelled. Walk into it!")
  end
  wait(1.2)
  plr.checkpoint = HOME
  plr:teleport(HOME) sound("teleport")
end

-- A fuel cell floating in a spinning hoop. Give it a colour and it gets an island to stand on too.
local function fuelCell(pos, islandColor)
  if islandColor then pad(pos, 8, islandColor) end
  part{ shape = "ring", size = {4.4, 4.4, 0.5}, pos = pos + {0, 2.2, 0}, color = "mustard", material = "neon", solid = false, spin = {0, 60, 0} }
  gem{ pos = pos + {0, 2, 0}, color = "mustard", stat = "Fuel cells", onCollect = collectCell }
end

-- The start of a spoke: a porch on the rim of the moon with a signpost and a checkpoint.
-- It hands back the spoke's "at" function, ready for building the rest.
local function dock(angle, name, color, tip)
  local at = spoke(angle)
  pad(at(14, 0.2), 7, color)
  decor{ kind = "signpost", pos = at(12.5, 0.2, 2.6), text = name, rot = angle + 180, scale = 1.3 }
  label{ text = name, pos = at(12.5, 4.8, 2.6), size = 1.2 }
  checkpoint{ pos = at(15, 0.2), facing = angle, name = name, onReach = function() game.hint(tip) end }
  return at
end

---------------------------------------------------------------- the hub: a little wooden moon
pad(HOME, 24, "cream", "wood")
part{ shape = "ball", size = {31, 31, 31}, pos = HOME - {0, 16, 0}, color = "oatmeal", material = "wood" }
spawn{ pos = HOME, facing = 180 }                                -- looking at the rocket, with the sun behind you
for i, spot in ipairs{ {6, 3}, {-5, 5}, {2.5, 8.5} } do          -- craters
  local w = 2 + i * 0.7
  part{ shape = "ring", size = {w, 0.3, w}, pos = HOME + {spot[1], 0, spot[2]}, color = "oatmeal", material = "wood", solid = false }
end

-- the launch pad, with one lamp for every fuel cell
ROCKET.pos = HOME + {0, 0.2, -7}
part{ shape = "cylinder", size = {7, 0.4, 7}, pos = ROCKET.pos - {0, 0.2, 0}, color = "navy" }
for i = 1, CELLS do
  local a = i / CELLS * math.pi * 2
  lamps[i] = part{ shape = "ball", size = {0.8, 0.8, 0.8}, pos = ROCKET.pos + {math.sin(a) * 3, 0.2, math.cos(a) * 3}, color = "plum", solid = false }
end
for _, x in ipairs{ -4.8, 4.8 } do decor{ kind = "lantern", pos = ROCKET.pos + {x, -0.2, 1.5} } end

---------------------------------------------------------------- spoke 1: a chain of drifting asteroids
do
  local at = dock(216, "Asteroid Drift", "plum", "Asteroids drift. Jump when the next one swings close.")
  for i = 1, ASTEROIDS.count do
    local way = (i % 2 == 0) and 1 or -1                        -- neighbours drift in opposite directions
    local top = at(15 + i * ASTEROIDS.gap, i, -way * ASTEROIDS.drift)
    local swing = at(0, 0, way * ASTEROIDS.drift * 2) - HOME    -- sideways, from one end of its drift to the other
    local rock = { pad(top, 5.6, "lilac", "wood"),
      part{ shape = "ball", size = {6.4, 4.6, 6.4}, pos = top - {0, 2.6, 0}, color = "lavender", material = "wood", solid = false } }
    for n = 1, 3 do                                             -- a few lumps make every rock different
      local a = random() * math.pi * 2
      rock[#rock + 1] = part{ shape = "ball", size = {random(1.8, 3.0), 2, random(1.8, 3.0)},
        pos = top + {math.cos(a) * 2.3, -random(2.2, 3.4), math.sin(a) * 2.3},
        color = pick{ "plum", "lavender" }, material = "wood", solid = false }
    end
    for _, p in ipairs(rock) do
      p:tween({ by = swing }, ASTEROIDS.seconds + i * 0.4, { loop = true, yoyo = true })
    end
  end
  fuelCell(at(27.5 + ASTEROIDS.count * ASTEROIDS.gap, ASTEROIDS.count + 1), "plum")
end

---------------------------------------------------------------- spoke 2: a ringed planet (run around the ring)
do
  local at = dock(288, "Ringed Planet", "robin blue", "The ring turns like a carousel. Hop over the moonlets!")
  local centre = at(22.5 + RING.radius, 0.2)
  part{ shape = "ball", size = {10, 10, 10}, pos = centre, color = "robin blue" }
  pad(centre, RING.radius * 2, "mustard", "wood"):spin{0, RING.spin, 0}
  part{ shape = "ring", size = {RING.radius * 2 + 1, 1, RING.radius * 2 + 1}, pos = centre - {0, 0.5, 0}, color = "navy", solid = false }   -- its rim
  for i = 0, 1 do                                               -- two stripes, so you can see it turn
    part{ size = {RING.radius * 2 - 1, 1.1, 1.4}, pos = centre - {0, 0.5, 0}, rot = {0, i * 90, 0}, color = "navy", spin = {0, RING.spin, 0} }
  end
  -- little moons orbit the other way and shove you about
  local moonlets = {}
  local function orbit(i)
    local a = game.time() * 0.5 + i * math.pi * 2 / RING.moonlets
    return centre + {math.cos(a) * 8.5, 1.3, math.sin(a) * 8.5}
  end
  for i = 1, RING.moonlets do moonlets[i] = part{ shape = "ball", size = {2.6, 2.6, 2.6}, pos = orbit(i), color = "lilac" } end
  game.onUpdate(function()
    for i, m in ipairs(moonlets) do m.pos = orbit(i) end
  end)
  fuelCell(at(22.5 + RING.radius + 8.5, 0.2))                   -- the cell hovers over the far side of the ring
end

---------------------------------------------------------------- spoke 3: a comet you ride
do
  local at = dock(0, "Comet Ride", "mustard", "Hop on the comet when it stops, and hold on!")
  local near, far = at(24.6, 0.2), at(24.6 + COMET.length, 0.2 + COMET.rise)
  local comet = pad(near, 5.2, "butter", "neon")
  local glow = part{ shape = "ball", size = {4.6, 3.6, 4.6}, pos = near - {0, 2, 0}, color = "mustard", material = "neon", solid = false }
  for _, p in ipairs{ comet, glow } do
    p:tween({ by = far - near }, COMET.seconds, { loop = true, yoyo = true })
  end
  comet:onTouch(function() sound("whoosh") end)
  game.every(0.07, function() fx("sparkle", comet.pos) end)     -- the comet's tail
  for i = 1, 3 do                                               -- hoops to fly through
    part{ shape = "ring", size = {11, 11, 0.8}, pos = lerp(near, far, i / 4) + {0, 1.5, 0}, color = "lilac", material = "neon", solid = false }
  end
  fuelCell(at(24.6 + COMET.length + 9.6, 0.2 + COMET.rise), "mustard")
end

---------------------------------------------------------------- spoke 4: a field of bouncy space jellies
do
  local at = dock(72, "Jelly Field", "lilac", "Space jellies are bouncy. Steer in the air!")
  for i = 1, JELLIES.count do
    local d, y = 14.5 + i * JELLIES.gap, 0.2 + (i - 1) * JELLIES.rise
    local color = (i % 2 == 0) and "robin blue" or "lilac"
    -- the bell is a ghost (solid = false): you sink in a little, then boing!
    local jelly = { part{ shape = "ball", size = {6.4, 3.4, 6.4}, pos = at(d, y - 1.7), color = color,
      material = "bouncy", bounce = JELLIES.bounce, solid = false } }
    for t = 1, 5 do                                             -- tentacles
      local a = t / 5 * math.pi * 2
      jelly[#jelly + 1] = part{ shape = "cone", size = {0.7, 3 + t % 2, 0.7}, rot = {180, 0, 0},
        pos = at(d + math.cos(a) * 1.5, y - 4.4, math.sin(a) * 1.5), color = color, material = "bouncy", solid = false }
    end
    for _, side in ipairs{ -0.9, 0.9 } do                       -- eyes that watch you coming
      jelly[#jelly + 1] = part{ shape = "ball", size = {0.5, 0.6, 0.5}, pos = at(d - 2.6, y - 0.95, side), color = "ink", solid = false }
    end
    for _, p in ipairs(jelly) do
      p:tween({ by = {0, 0.5, 0} }, 1.4 + i * 0.2, { loop = true, yoyo = true })
    end
  end
  fuelCell(at(28 + JELLIES.count * JELLIES.gap, 0.2 + JELLIES.count * JELLIES.rise), "lilac")
end

---------------------------------------------------------------- spoke 5: a crystal cave with a low ceiling
do
  local angle = 144
  local at = dock(angle, "Crystal Cave", "navy", "TAP Space for short hops. The pink crystals zap!")
  local first, last = 15.5 + CAVE.gap, 15.5 + CAVE.stones * CAVE.gap
  for i = 1, CAVE.stones do
    pad(at(15.5 + i * CAVE.gap, 0.2), 4.4, "ice blue", "ice")
  end
  part{ size = {11, 0.6, last - first + 12}, pos = at((first + last) / 2, CAVE.ceiling + 2.1), rot = {0, angle, 0},
    color = "lilac", material = "glass" }                       -- the glass roof
  for d = first - 4, last + 4, 4 do
    for side = -1.7, 1.7, 1.7 do                                -- zap crystals hang over the path: a full jump hits them
      part{ shape = "cone", size = {1.4, 1.6, 1.4}, pos = at(d, CAVE.ceiling + 1, side), rot = {180, 0, 0},
        color = "rose", material = "neon", kill = true }
    end
    for _, side in ipairs{ -4.4, 4.4 } do                       -- friendly crystals along the edges
      part{ shape = "cone", size = {1.8, 3.4, 1.8}, pos = at(d + 2, CAVE.ceiling + 0.1, side), rot = {180, 0, 0},
        color = pick{ "robin blue", "lilac", "mustard" }, material = "neon", solid = false }
    end
  end
  fuelCell(at(last + 10, 0.2), "navy")
end

---------------------------------------------------------------- the rocket and the launch
local rocket = decor{ kind = "rocket", pos = ROCKET.pos, scale = ROCKET.scale, color = "mustard" }
local nose = 4.85 * ROCKET.scale - 0.7                          -- how high the rider sits above the rocket's base
local seat = part{ size = {2, 0.4, 2}, pos = ROCKET.pos + {0, nose, 0}, visible = false, solid = false }
local launched, filming = false, false

local function launch(plr)
  launched, filming = true, true
  game.timer.stop() game.hint("")
  seat.solid = true
  plr:teleport(seat.pos + {0, 0.3, 0})                          -- hop onto the nose cone
  plr.frozen = true
  seat:tween({ by = {0.12, 0, 0.08} }, 0.05, { loop = true, yoyo = true })   -- the rumble
  for n = ROCKET.countdown, 1, -1 do
    game.message(n, 0.9)
    sound("countdown") fx("dust", ROCKET.pos)
    wait(1)
  end
  seat:stop()
  seat:tween({ by = {0, ROCKET.climb, 0} }, ROCKET.seconds, { ease = "quadIn" })
  game.every(0.05, function() fx("sizzle", rocket.pos) end)     -- the exhaust trail
  game.message("Lift-off!", 2)
  sound("go") sound("boost")
  wait(5.5)
  local t = round(game.timer.get())
  game.win(string.format("Lift-off! All %d fuel cells in %d:%02d", CELLS, t // 60, t % 60))
  wait(4)
  filming = false                                               -- hand the camera back the way a game normally starts
  game.camera{ pitch = 24, distance = 13 }
end

-- The rocket follows its invisible seat, so tweening the seat shakes and lifts the rocket.
-- During the launch the camera swings from a side view to looking straight down at the shrinking moon.
game.onUpdate(function()
  rocket.pos = seat.pos - {0, nose, 0}
  if filming then
    local up = seat.y - ROCKET.pos.y - nose                    -- how far it has climbed
    game.camera{ pitch = clamp(18 + up * 5, 18, 78), distance = clamp(18 + up, 18, 40) }
  end
end)

zone{ pos = ROCKET.pos + {0, 3, 0}, size = {4.6, 6, 4.6}, onEnter = function(plr)
  if launched then return end
  if cells >= CELLS then return launch(plr) end
  game.message("The rocket needs all " .. CELLS .. " fuel cells.\nYou have " .. cells .. ".", 2.5)
  sound("error")
end }

---------------------------------------------------------------- go!
game.camera{ pitch = 14, distance = 13 }
game.timer.start()
game.hint(TIP)
game.message("Fuel the rocket!\nFind " .. CELLS .. " fuel cells", 3)
