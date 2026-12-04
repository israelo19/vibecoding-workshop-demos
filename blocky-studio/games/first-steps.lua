-- FIRST STEPS — a short obstacle course that shows off every Pegtown mechanic.
-- Open it in the Studio, change a number, and watch the world rebuild as you type.

game.title("First Steps")
game.sky("day")
game.music("obby")
game.stat("Coins", 0)

-- A little helper: a platform whose TOP is at height y (parts are positioned by their centre).
local function platform(x, y, z, w, d, color, material)
  return part{ size = {w, 1, d}, pos = {x, y - 0.5, z}, color = color, material = material or "paint" }
end

---------------------------------------------------------------- 1. the start
platform(0, 0, 0, 12, 12, "leaf", "grass")
spawn{ pos = {0, 0, -2}, facing = 0 }
part{ shape = "arch", size = {7, 5.6, 1.2}, pos = {0, 2.8, 5}, color = "barn red" }
decor{ kind = "signpost", pos = {3.6, 0, 1.5}, text = "WASD + Space", rot = 180 }
decor{ kind = "tree", pos = {-4.2, 0, -3.5} }
decor{ kind = "bush", pos = {4.4, 0, -4} }
decor{ kind = "flower", pos = {-3.5, 0, 2.5} }

---------------------------------------------------------------- 2. hops (each one a little higher)
local hopColors = { "mustard", "clay pink", "robin blue" }
for i = 1, 3 do
  local z, top = 3 + i * 6, i * 0.5
  local stone = platform(0, top, z, 4, 4, hopColors[i])
  if i == 1 then stone:label("Hop!") end
  coin{ pos = {0, top + 1.6, z} }
end

---------------------------------------------------------------- 3. a ramp (wedges are walkable)
platform(0, 1.5, 28, 8, 6, "sage")
part{ shape = "wedge", size = {6, 3, 8}, pos = {0, 3, 35}, rot = {0, 180, 0}, color = "mustard", material = "wood", label = "Ramp" }
platform(0, 4.5, 43, 8, 8, "sage")
checkpoint{ pos = {0, 4.5, 43} }

---------------------------------------------------------------- 4. moving platforms carry you
local ferry = platform(0, 4.5, 50, 4, 4, "plum")
ferry.name = "ferry"
ferry:label("Ferry")
ferry:tween({ by = {0, 0, 8} }, 3, { loop = true, yoyo = true })
coin{ pos = {0, 6.2, 54} }

platform(0, 4.5, 65, 8, 6, "sage")
local lift = platform(0, 4.5, 71, 4, 4, "robin blue")
lift.name = "lift"
lift:label("Lift")
lift:tween({ by = {0, 5, 0} }, 2.5, { loop = true, yoyo = true })
platform(0, 9.5, 77.5, 8, 8, "sage")
checkpoint{ pos = {0, 9.5, 77.5} }

---------------------------------------------------------------- 5. a conveyor, then ice
part{ size = {4, 1, 12}, pos = {0, 9, 88}, color = "slate", material = "metal", conveyor = {0, 0, 6}, label = "Conveyor" }
for i = 0, 2 do coin{ pos = {0, 11, 84 + i * 4} } end

local ice = part{ size = {5, 1, 12}, pos = {0, 9, 100}, material = "ice", slippery = true, label = "Ice!" }
zone{ pos = {0, 11, 100}, size = {5, 3, 12},
  onEnter = function() game.hint("Whoa, slippery. Steer gently.") end,
  onLeave = function() game.hint("") end }

platform(0, 9.5, 110, 8, 8, "sage")
checkpoint{ pos = {0, 9.5, 110} }

---------------------------------------------------------------- 6. lava and a bounce pad
part{ size = {14, 1, 12}, pos = {0, 7, 120}, material = "lava", kill = true, label = "Lava: don't touch" }
part{ size = {4, 1, 4}, pos = {0, 9, 116.5}, color = "coral", material = "bouncy", bounce = 32, label = "Bounce!" }
platform(0, 14.5, 125.5, 8, 9, "sage")
gem{ pos = {0, 19.6, 120} }

---------------------------------------------------------------- 7. the sweeper
part{ shape = "cylinder", size = {16, 1, 16}, pos = {0, 13.96, 137.5}, color = "cream", material = "wood" }
local bar = part{ size = {15, 1, 1}, pos = {0, 15, 137.5}, color = "barn red", name = "sweeper", label = "Jump the sweeper" }
bar:spin{0, 70, 0}
part{ shape = "cylinder", size = {1.6, 1.6, 1.6}, pos = {0, 15.3, 137.5}, color = "ink" }
for i = 1, 6 do
  local a = i / 6 * math.pi * 2
  coin{ pos = {math.cos(a) * 5, 16, 137.5 + math.sin(a) * 5} }
end
platform(0, 14.5, 149, 8, 8, "sage")
checkpoint{ pos = {0, 14.5, 149} }

---------------------------------------------------------------- 8. a button that builds a bridge
local button = part{ shape = "cylinder", size = {2.4, 0.4, 2.4}, pos = {2.4, 14.7, 151}, color = "barn red", label = "Press me" }
local pressed = false
button:onTouch(function()
  if pressed then return end
  pressed = true
  button.color = "leaf"
  button:label(nil)
  sound("button")
  game.message("A bridge!", 1.5)
  for i = 1, 4 do
    local plank = part{ size = {3, 0.6, 2.6}, pos = {0, 8, 151.5 + i * 3}, color = "toffee", material = "wood" }
    plank:tween({ pos = {0, 14.2, 151.5 + i * 3} }, 0.6, { ease = "backOut", delay = i * 0.15 })
  end
end)

---------------------------------------------------------------- 9. a gem that teaches the double jump
platform(0, 14.5, 169, 8, 8, "sage")
checkpoint{ pos = {0, 14.5, 167} }
gem{ pos = {0, 15.8, 171}, color = "plum", onCollect = function(plr)
  plr.doubleJump = true
  sound("power-up")
  game.message("Double jump unlocked!\nJump, then jump again in the air.", 3.5)
end }

-- this gap is too wide for a single jump
platform(0, 14.5, 186.5, 10, 10, "leaf", "grass")
decor{ kind = "flag", pos = {-4, 14.5, 190} }
decor{ kind = "flag", pos = {4, 14.5, 190} }
decor{ kind = "tree", pos = {-3.6, 14.5, 184} }
goal{ pos = {0, 14.5, 188} }

---------------------------------------------------------------- go!
game.timer.start()
game.message("Reach the star!", 2.5)
