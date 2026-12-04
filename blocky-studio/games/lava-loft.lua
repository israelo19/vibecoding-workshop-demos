-- LAVA LOFT — the floor of the toy attic is lava! Cross the room on the furniture.
-- Five short sections with a checkpoint between them, and a gem on a risky side route in each.

game.title("Lava Loft")
game.sky("sunset")
game.music("obby")
game.camera{ yaw = 0, pitch = 24, distance = 15 }
game.stat("Gems", 0)
game.stat("Falls", 0)

---------------------------------------------------------------- numbers to play with (change these!)
local LAVA     = { level = -2, riseSpeed = 0.5 }      -- how high it sits; how fast it climbs at the end
local STONES   = { sizes = {5, 4.4, 3.8, 3.2, 2.8, 2.4}, gap = 3 }
local SLIDERS  = { seconds = {3.2, 2.4, 3.6}, travel = 10 }   -- one slider per entry: seconds to cross
local SWEEPERS = { speeds = {60, -85, 65} }           -- degrees per second; negative turns the other way
local PLANKS   = { sideways = {0, 0, -3, 3, -3}, holdTime = 0.6, awayTime = 2.5 }   -- one plank per entry
local BOUNCE   = { pads = 3, power = 28, rise = 2 }
local LIFTS    = { seconds = {2.6, 2.2, 2.8}, rise = 6 }      -- one lift per entry: seconds to go up
local TIPS = {
  "Stepping stones: each one is smaller than the last",
  "Sliders: wait for one to come to you, then hop",
  "Sweepers: jump over the bars",
  "Crumbling planks: keep moving, then bounce!",
  "The lava is rising! Ride the lifts up to the toy chest",
}

---------------------------------------------------------------- helpers
-- The course runs along +Z and climbs as it goes. These two remember how far we have built:
local edge = 6    -- where the last platform ended (the start platform ends at z = 6)
local top = 0     -- the height of the surface you walk on

-- Leave a gap after the last platform and return the middle of the next one.
local function nextSpot(gap, depth)
  local middle = edge + gap + depth / 2
  edge = middle + depth / 2
  return middle
end

-- -1, 1, -1, 1 … for things that take turns on the right and the left.
local function side(i)
  return (i % 2 == 0) and 1 or -1
end

-- Furniture: a tall block standing in the lava. y is the height of its top.
local function furniture(x, y, z, w, d, color, material)
  local feet = LAVA.level - 4
  return part{ size = {w, y - feet, d}, pos = {x, (y + feet) / 2, z}, color = color, material = material or "paint" }
end

-- A thin floating board. Everything that moves is a board.
local function board(x, y, z, w, d, color)
  return part{ size = {w, 0.8, d}, pos = {x, y - 0.4, z}, color = color, material = "wood" }
end

-- A plank laid across the gap just ahead, so there is no need to jump it.
local function bridge(gap)
  part{ size = {4, 0.4, gap + 2}, pos = {0, top - 0.1, edge + gap / 2}, color = "natural beech", material = "wood" }
end

-- A gem on a little stool off to the side: optional, risky, and it counts on the win card.
local gemTotal = 0
local function gemStool(x, y, z)
  gemTotal = gemTotal + 1
  furniture(x, y, z, 2.4, 2.4, "cream")
  gem{ pos = {x, y + 1.3, z}, onCollect = function()
    game.message("Gem " .. game.getStat("Gems") .. " of " .. gemTotal .. "!", 1.5)
  end }
end

-- A safe platform with a checkpoint. Reaching it shows the tip for the section that comes next.
local function restStop(nextSection, onReach)
  local z = nextSpot(2.5, 8)
  furniture(0, top, z, 8, 8, "natural beech", "wood")
  decor{ kind = "lantern", pos = {3, top, z + 3} }
  checkpoint{ pos = {0, top, z}, facing = 0, onReach = function()
    game.hint(TIPS[nextSection])
    if onReach then onReach() end
  end }
end

---------------------------------------------------------------- the lava floor and the start
local lava = part{
  size = {500, 4, 700}, pos = {0, LAVA.level - 2, 130},   -- 4 thick, so its surface is at lava.y + 2
  color = "brick", material = "lava", kill = true,
}
furniture(0, 0, 0, 12, 12, "natural beech", "wood")
spawn{ pos = {0, 0, -2} }
decor{ kind = "signpost", pos = {4, 0, 3}, text = "The floor is lava!", rot = 180 }
decor{ kind = "crate", pos = {-4, 0, -3.5} }
decor{ kind = "lantern", pos = {-4.5, 0, 4.5} }

---------------------------------------------------------------- 1. stepping stones: each one is smaller
for i, w in ipairs(STONES.sizes) do
  local z = nextSpot(STONES.gap, w)
  if i > 3 then top = top + 0.5 end                   -- the twist: the last three also step upwards
  furniture(side(i) * 1.2, top, z, w, w, i % 2 == 0 and "mustard" or "terracotta")
  if i == 4 then gemStool(7.5, top, z) end
end
restStop(2)

---------------------------------------------------------------- 2. sliders: boards that glide side to side
for i, seconds in ipairs(SLIDERS.seconds) do
  local z = nextSpot(2, 4.5)
  local from = side(i) * SLIDERS.travel / 2           -- neighbours start on opposite sides
  local slider = board(from, top, z, 4.5, 4.5, "mustard")
  slider:tween({ by = {-2 * from, 0, 0} }, seconds, { loop = true, yoyo = true })
  if i == 3 then gemStool(from + side(i) * 6, top, z) end   -- hop off at the far end of its ride
end
-- the twist: from a little dock, a ferry glides forwards over a gap too wide to jump
furniture(0, top, nextSpot(2, 3), 3, 3, "terracotta")
local ferry = board(0, top, nextSpot(2, 4.5), 4.5, 4.5, "barn red")
ferry:tween({ by = {0, 0, 9} }, 3, { loop = true, yoyo = true })
ferry:label("Ferry")
edge = edge + 9
restStop(3)

---------------------------------------------------------------- 3. sweepers: spinning bars to jump
for i, speed in ipairs(SWEEPERS.speeds) do
  bridge(2)
  local z = nextSpot(2, 11)
  part{ shape = "cylinder", size = {11, 8, 11}, pos = {0, top - 4, z}, color = "cream", material = "wood" }
  part{ shape = "cylinder", size = {1.6, 1.4, 1.6}, pos = {0, top + 0.7, z}, color = "ink" }
  local bar = part{ size = {10.4, 0.9, 0.9}, pos = {0, top + 0.55, z}, color = "barn red" }
  bar:spin{0, speed, 0}
  if i == 2 then gemStool(9.3, top, z) end
  if i == 3 then                                      -- the twist: a second bar makes a cross
    bar:clone{ rot = {0, 90, 0} }:spin{0, speed, 0}
  end
end
bridge(2.5)
restStop(4)

---------------------------------------------------------------- 4. crumbling planks, then bounce pads
local function crumblingPlank(x, z)
  local plank = board(x, top, z, 3.4, 3.4, "cream")
  local home, busy = plank.pos, false
  plank:onTouch(function()
    if busy then return end
    busy = true
    plank:tween({ color = "barn red" }, PLANKS.holdTime)                -- it blushes as a warning…
    wait(PLANKS.holdTime)
    sound("pop")
    plank:tween({ pos = home - {0, 8, 0} }, 0.5, { ease = "quadIn" })   -- …drops into the lava…
    wait(PLANKS.awayTime)
    plank.color = "cream"
    plank:tween({ pos = home }, 0.6, { ease = "backOut" })              -- …and pops back up
    wait(0.7)
    busy = false
  end)
  return plank
end

for i, x in ipairs(PLANKS.sideways) do                -- the twist: the last ones zig-zag
  local z = nextSpot(2.2, 3.4)
  local plank = crumblingPlank(x, z)
  if i == 1 then plank:label("Crumbles!") end
  if i == 2 then                                      -- a side branch to a gem
    crumblingPlank(5.6, z)
    gemStool(10.6, top, z)
  end
end
furniture(0, top, nextSpot(2.2, 3), 3, 3, "terracotta")   -- catch your breath here

for i = 1, BOUNCE.pads do
  local z = nextSpot(3, 5)
  furniture(0, top - 0.5, z, 3.6, 3.6, "natural beech", "wood")
  local pad = part{ size = {5, 0.5, 5}, pos = {0, top - 0.25, z}, color = "barn red",
    material = "bouncy", bounce = BOUNCE.power }
  if i == 1 then pad:label("Bounce!") end
  top = top + BOUNCE.rise                             -- each pad sits higher than the last
end

---------------------------------------------------------------- 5. the lava rises! lifts up to the toy chest
local rising = false
local function startLava()
  rising = true
  local climb = (top - 4.5) - LAVA.level              -- `top` has ended up as the height of the toy chest
  lava:stop()
  lava.y = LAVA.level - 2                             -- back down to the floor (after a fall)…
  lava:tween({ by = {0, climb, 0} }, climb / LAVA.riseSpeed, { ease = "linear", delay = 1.5 })   -- …and up
end

restStop(5, function()
  game.message("The lava is rising!\nClimb!", 3)
  game.music("race")
  game.camera{ pitch = 14, distance = 17 }            -- look up at the climb
  sound("whoosh")
  startLava()
end)

local x = 0                                           -- the climb zig-zags between x = 0 and x = -6.3
for i, seconds in ipairs(LIFTS.seconds) do
  local z = nextSpot(2, 4.6)
  local lift = board(x, top, z, 4.6, 4.6, "mustard")
  if i == 1 then lift:label("Lift") end
  top = top + LIFTS.rise
  if i < #LIFTS.seconds then
    lift:tween({ by = {0, LIFTS.rise, 0} }, seconds, { loop = true, yoyo = true })
    if i == 2 then gemStool(x - 6, top + 0.5, z) end
    x = (x == 0) and -6.3 or 0                        -- step off sideways onto a shelf; the next lift leaves from it
    furniture(x, top, z, 5, 5, "terracotta")
  else                                                -- the twist: the last lift also carries you forwards
    lift:tween({ by = {0, LIFTS.rise, 7} }, seconds, { loop = true, yoyo = true })
    edge = edge + 7
  end
end

---------------------------------------------------------------- the toy chest and the finish
local function finish()
  rising = false
  lava:stop()
  local t = game.timer.get()
  local time = string.format("%d:%04.1f", math.floor(t / 60), t % 60)
  local gems = game.getStat("Gems") .. " of " .. gemTotal .. " gems"
  local falls = game.getStat("Falls")
  if falls == 0 then
    game.win("Flawless run! " .. time .. " with " .. gems .. ".")
  else
    game.win("You made it! " .. time .. " with " .. gems .. " and " .. falls .. (falls == 1 and " fall." or " falls."))
  end
end

local z = nextSpot(2, 10)
furniture(0, top - 4, z, 12, 8, "natural beech", "wood")                      -- the cupboard it sits on
part{ size = {13, 3.2, 9}, pos = {0, top - 2.4, z}, color = "barn red" }       -- the chest
part{ size = {13.6, 0.8, 9.6}, pos = {0, top - 0.4, z}, color = "mustard" }    -- its lid
part{ size = {1.6, 2, 0.5}, pos = {0, top - 1.6, z - 4.6}, color = "cream" }   -- the latch
for i = 1, 2 do
  part{ size = {1, 3.3, 9.3}, pos = {side(i) * 4.5, top - 2.4, z}, color = "mustard" }   -- two straps
  decor{ kind = "flag", pos = {side(i) * 5.5, top, z + 3.5} }
end
goal{ pos = {0, top, z + 1}, label = "Toy chest", onReach = finish }

---------------------------------------------------------------- attic rafters overhead (ghosts: nothing to bump)
for z = 0, 280, 40 do
  for i = 1, 2 do
    part{ size = {2, 66, 2}, pos = {side(i) * 20, 23, z}, rot = {0, 0, side(i) * 38.7},
      color = "walnut", material = "wood", solid = false }
  end
end
part{ size = {1.6, 1.6, 300}, pos = {0, 48.5, 140}, color = "walnut", material = "wood", solid = false }

---------------------------------------------------------------- falls, respawns and go!
game.onDeath(function()
  game.addStat("Falls", 1)
  fx("sizzle", player.pos)
end)
game.onRespawn(function()
  if rising then startLava() end                      -- be fair: the lava starts again from the bottom
end)
game.every(0.5, function()                            -- a ticking warning when the lava is close below you
  if rising and player.y - (lava.y + 2) < 5 then sound("tick") end
end)

game.timer.start()
game.hint(TIPS[1])
game.message("The floor is lava!\nReach the toy chest.", 3)
