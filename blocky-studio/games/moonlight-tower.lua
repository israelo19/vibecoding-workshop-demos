-- MOONLIGHT TOWER — a calm climb at night. Spiral up the toy tower, find the moon gems, light the lantern.
-- A "builder" walks round the tower: nextPiece() moves it on, and put{} drops a part where it stands.
game.title("Moonlight Tower")
game.sky("night")
game.music("chill")

---------------------------------------------------------------- numbers to play with (change these!)
local TOWER  = { radius = 8, path = 11, width = 6 }       -- the tower's radius, the route's radius, the route's width
local STEPS  = { count = 8, gap = 3, rise = 1.6, length = 4.5 }      -- the first spiral
local LAST   = { count = 9, gap = 3, rise = 2, length = 4.5 }        -- the final spiral
local FADE   = { count = 6, warning = 1, gone = 2, rest = 1.5 }      -- moonbeams: seconds blinking, vanished, all solid
local LIFT   = { rise = 16, seconds = 9, armSpeed = 40 }  -- the moon dial; armSpeed is in degrees per second
local GUST   = { count = 3, push = 3.5 }                  -- how many windy stretches, and how hard they shove
local CAMERA = { lean = 7, follow = 8 }                   -- how far it turns towards the tower, how fast it catches up
local FALL, WAVE = 7, 4               -- drop this far and it is back to the balcony; seconds for the finale's wave of light

---------------------------------------------------------------- the builder
-- Where it stands: degrees round the tower, height, distance from the middle, and half the last piece's length.
local at = { angle = 200, y = 0, radius = TOWER.path, half = 0 }
local lights, gemCount = {}, 0        -- the parts that light up in the finale (and their glow colours); how many gems are hidden

-- Walk on to the middle of the next piece of route: leave a gap after the last piece, climb, make room for this one.
local function nextPiece(gap, rise, length)
  at.angle = at.angle + math.deg((at.half + gap + length / 2) / at.radius)
  at.y, at.half = at.y + rise, length / 2
end

-- A position beside the builder. out = sideways (+ is away from the tower), up = height, along = further on.
local function spot(out, up, along)
  local a, r = math.rad(at.angle) + (along or 0) / at.radius, at.radius + (out or 0)
  return { math.sin(a) * r, at.y + (up or 0), math.cos(a) * r }, math.deg(a)
end

-- Make a part where the builder stands, turned to follow the curve of the tower.
local function put(spec)
  local pos, angle = spot(spec.out, spec.up, spec.along)
  spec.pos, spec.rot = pos, { 0, angle, 0 }
  return part(spec)
end

local function glows(p, litColor) lights[#lights + 1] = { part = p, color = litColor } return p end   -- for the finale
local function slab(gap, rise, length, color, material)   -- the usual piece of route: its top is at the builder's height
  nextPiece(gap, rise, length)
  return glows(put{ size = { length, 1, TOWER.width }, up = -0.5, color = color, material = material or "wood" }, color)
end

local function lamp(out)              -- a lantern post beside the route
  put{ shape = "cylinder", size = { 0.3, 2.6, 0.3 }, out = out, up = 1.3, color = "charcoal", solid = false }
  glows(put{ shape = "ball", size = { 0.9, 0.9, 0.9 }, out = out, up = 2.9, color = "apricot", material = "neon", solid = false }, "butter")
end

local function alcove(out, up)        -- a little arch with a moon gem tucked inside (out < 0: against the tower wall)
  put{ size = { 3.4, up + 0.6, 3.4 }, out = out, up = (up - 0.6) / 2, color = "ice blue", material = "glass" }  -- a glass pedestal
  put{ shape = "arch", size = { 3.2, 3.6, 0.8 }, out = out + (out > 0 and 1.4 or -1.4), up = up + 1.8, color = "cream", solid = false }
  gem{ pos = spot(out, up + 0.9), stat = "Moon gems", color = "ice blue" }
  gemCount = gemCount + 1
end

local function balcony(name, hint)    -- a wide rest stop with a view: fall, and this is where you come back
  nextPiece(2.5, 1, 8)
  local floor = glows(put{ size = { 8, 1, 9 }, out = 1.5, up = -0.5, color = "cream", material = "wood" }, "cream")
  put{ size = { 8, 0.3, 0.3 }, out = 5.8, up = 1.3, color = "lilac", solid = false }
  decor{ kind = "lantern", pos = spot(5, 0) }
  checkpoint{ pos = spot(0, 0), facing = at.angle + 90 + CAMERA.lean, name = name }
  local home = spot(0, 0.3)           -- (stepping anywhere on the balcony counts, not just on the flag's little pad)
  floor:onTouch(function() player.checkpoint = home game.hint(hint) end)
end

-- A lift waits for you, carries you up, and goes home once you have stepped off (or fallen off!).
local function makeLift(platform, rise, seconds)
  local home, busy = platform.pos, false
  platform:onTouch(function()
    if busy then return end
    busy = true
    sound("whoosh")
    platform:tween({ by = { 0, rise, 0 } }, seconds)
    repeat wait(0.25) until distance(player, platform) > 7
    platform:tween({ pos = home }, 3)
    wait(3.2)
    busy = false
  end)
end

---------------------------------------------------------------- 1. the terrace and the lantern spiral
local camYaw = at.angle + 90 + CAMERA.lean                           -- the camera starts behind you, looking along the route
spawn{ pos = spot(1, 0), facing = camYaw }
decor{ kind = "signpost", pos = spot(5.5, 0, 2), text = "Up we go!", rot = at.angle + 270 }
decor{ kind = "pine", pos = spot(8, 0, 12), scale = 1.5 }
for i = 1, STEPS.count do
  slab(STEPS.gap, STEPS.rise, STEPS.length, i % 2 == 0 and "lilac" or "ice blue")
  lamp(2.6)
  if i > 1 and i < 5 then              -- the lowest steps stand on big stair blocks: nothing to fall into yet
    put{ size = { STEPS.length + STEPS.gap, at.y - 1, TOWER.width }, up = -(at.y + 1) / 2, along = -STEPS.gap / 2, color = "cornflower" }
  end
  if i == 3 then alcove(5.2, 0) end
  if i == 7 then alcove(5.2, 1.6) end
end
balcony("Lantern Balcony", "Listen for the chime: the blinking moonbeams are about to fade.")

---------------------------------------------------------------- 2. moonbeams: two teams take turns to fade away
local teams = { {}, {} }
for i = 1, FADE.count do
  table.insert(teams[i % 2 + 1], slab(3, 1.3, 4.5, "ice blue", "neon"))
  if i == 4 then alcove(5.2, 0.8) end
end
balcony("Moonbeam Balcony", "Ride the moon dial up (hop over its arm), then find the button.")

local function fade(team)             -- one team blinks (with a chime), fades out, then comes back
  if math.abs(player.y - team[1].y) < 8 then sound("chime") end      -- only chime when you are near enough to care
  for _, beam in ipairs(team) do beam:tween({ color = "lavender" }, FADE.warning / 4, { loop = 3, yoyo = true }) end
  wait(FADE.warning)
  for _, beam in ipairs(team) do beam.solid = false beam.material = "glass" end
  wait(FADE.gone)
  for _, beam in ipairs(team) do beam.solid = true beam.material = "neon" end
  wait(FADE.rest)
end
task(function() while true do fade(teams[1]) fade(teams[2]) end end)

---------------------------------------------------------------- 3. the moon dial: a lift with a slow sweeper arm
nextPiece(0.4, 0, 9)
local dial = put{ shape = "cylinder", size = { 9, 1, 9 }, out = 2, up = -0.5, color = "cream", material = "wood" }
local arm = put{ size = { 8.4, 0.9, 0.9 }, out = 2, up = 0.45, color = "clay pink", spin = { 0, LIFT.armSpeed, 0 } }
makeLift(dial, LIFT.rise, LIFT.seconds)

---------------------------------------------------------------- 4. inside the tower: a button, a door and a bridge
nextPiece(0.4, LIFT.rise, 12)
put{ size = { 12, 1, 9 }, out = -1.5, up = -0.5, color = "oatmeal", material = "wood" }                 -- the hall floor
for bay = 0, 5 do                      -- six bays of glass roof, each with a pillar and a hanging lamp
  put{ size = { 8, 0.8, 8.4 }, out = 0.8, up = 7.4 + (bay % 2) * 0.25, along = bay * 6 - 3, color = "cornflower", material = "glass" }
  put{ shape = "cylinder", size = { 0.9, 7, 0.9 }, out = 3.7, up = 3.5, along = bay * 6 - 6, color = "cream", solid = false }
  glows(put{ shape = "ball", size = { 1.2, 1.2, 1.2 }, up = 6.2, along = bay * 6 - 3, color = "apricot", material = "neon", solid = false }, "butter")
end
alcove(-1.3, 0.3)
local button = put{ size = { 2, 0.4, 2 }, out = 2, up = 0.2, along = 2.5, color = "apricot", material = "neon", label = "Press me" }
local door, planks = put{ size = { 1, 7, TOWER.width }, up = 3.5, along = 5.5, color = "plum", material = "wood" }, {}
for i = 1, 6 do                        -- six planks wait inside the wall, each a little higher than the last
  nextPiece(0, 0.2, 3)
  planks[i] = put{ size = { 3, 0.6, TOWER.width }, out = -6.6, up = -0.3, color = "toffee", material = "wood" }
end
slab(0, 0.2, 6, "oatmeal")
alcove(5.2, 1.2)
button:onTouch(function()
  if button.color == "butter" then return end                        -- already pressed
  button.color = "butter" button:label(nil)
  sound("button")
  game.message("A door opens… a bridge slides out!", 3)
  -- the door slides INTO the tower wall (to 0.4 times as far from the middle); the planks slide OUT of it (2.5 times)
  door:tween({ pos = door.pos * { 0.4, 1, 0.4 } }, 1, { ease = "cubicOut", onDone = function() sound("door") end })
  for i, plank in ipairs(planks) do
    plank:tween({ pos = plank.pos * { 2.5, 1, 2.5 } }, 0.7, { ease = "cubicOut", delay = i * 0.3 })
  end
end)
balcony("Wind Balcony", "The cloud carries you up to the windy ledge. Watch the wisps!")

---------------------------------------------------------------- 5. a cloud lift, then the windy ledge
nextPiece(0.4, 0, 6)
makeLift(put{ size = { 6, 1, 6 }, up = -0.5, color = "snow", material = "cloud", label = "Hop on" }, 10, 4)
at.radius = TOWER.path + 3             -- the ledge runs further out from the tower: there is a drop on both sides
local function calmPad(gap, rise)      -- pads sit a little higher than the icy slabs and overlap them (no cracks on the curve)
  nextPiece(gap, rise, 4.4)
  put{ size = { 4.4, 1, 4 }, up = -0.5, color = "lilac", material = "wood" }
  lamp(1.6)
end
calmPad(0, 10)
for i = 1, GUST.count do
  nextPiece(-0.7, -0.25, 7)
  local dir, a = i % 2 == 1 and 1 or -1, math.rad(at.angle)          -- odd gusts blow away from the tower, even ones towards it
  local wind = { math.sin(a) * GUST.push * dir, 0, math.cos(a) * GUST.push * dir }
  put{ size = { 7, 1, 4 }, up = -0.5, color = "ice blue", material = "ice", conveyor = wind, onTouch = function() sound("whoosh") end }
  local wisp = put{ size = { 2, 0.15, 0.3 }, out = -2.6 * dir, up = 0.8, color = "snow", material = "cloud", solid = false }
  wisp:tween({ pos = spot(2.6 * dir, 0.8) }, 1.1, { loop = true, ease = "linear" })       -- a wisp shows which way the wind blows
  calmPad(-0.7, 0.25)
  if i == 2 then alcove(-4.3, 0) end
end
at.radius = TOWER.path
balcony("Star Balcony", "Nearly there! The lantern room is just above you.")

---------------------------------------------------------------- 6. the last spiral, and the lantern room on top
for i = 1, LAST.count do
  slab(LAST.gap, LAST.rise, LAST.length, i % 2 == 0 and "lilac" or "ice blue")
  lamp(2.6)
  if i == 5 then alcove(5.2, 2.4) end
end
slab(2.5, 1, 8, "cream")
local TOP = at.y
part{ shape = "cylinder", size = { 16.4, 1, 16.4 }, pos = { 0, TOP - 0.5, 0 }, color = "cream", material = "wood", solid = false }
put{ shape = "cylinder", size = { 3.4, 3, 3.4 }, out = -at.radius, up = 1.5, color = "navy" }
local lantern = glows(put{ shape = "ball", size = { 6, 6, 6 }, out = -at.radius, up = 5.5, color = "denim", material = "glass" }, "butter")
put{ shape = "cone", size = { 8, 3.5, 8 }, out = -at.radius, up = 9.8, color = "plum", solid = false }
at.angle = at.angle + 90               -- a quarter of the way round the roof: a door, and the lookout beyond it
put{ shape = "arch", size = { 5, 6, 1.2 }, out = -3.2, up = 3, color = "lilac", solid = false, label = "Light the lantern" }
local lookout = put{ shape = "cylinder", size = { 7, 1, 7 }, out = 0.6, up = -0.5, color = "cream", material = "wood" }
local star = put{ shape = "star", size = { 2, 2, 0.6 }, out = 0.6, up = 3.6, color = "gold", material = "neon", solid = false, spin = { 0, 120, 0 } }
alcove(-16.5, 0.3)                     -- one last gem hides on the far side of the great lantern

---------------------------------------------------------------- the finale: every light switches on, bottom to top
lookout:onTouch(function()
  if player.frozen then return end     -- (the show has already started)
  player.frozen = true
  game.timer.stop() game.hint("")
  game.message("The lantern wakes up…", 3)
  sound("power-up") star:destroy()
  lookout:tween({ pos = lookout.pos * { 3.6, 1, 3.6 } }, 5)          -- the lookout floats out from the tower…
  CAMERA.lean = 58                                                   -- …the camera turns to look back at the whole climb…
  for i = 1, 150 do                                                  -- …and rises and pulls away
    game.camera{ pitch = 14 + i * 0.1, distance = 16 + i * 0.16 }
    wait(1 / 60)
  end
  for _, l in ipairs(lights) do                                      -- the higher a light is, the later it comes on
    game.after(l.part.y / TOP * WAVE, function()
      l.part.material = "neon"
      l.part:tween({ color = l.color }, 0.6)
    end)
  end
  for i = 0, 7 do game.after(i * WAVE / 8, function() sound("chime") end) end
  wait(WAVE + 1)
  for i = 1, 6 do                                                    -- fireworks, all the way from the lookout to the lantern
    fx("fireworks", lerp(lookout, lantern, random()) + { 0, random(1, 7), 0 })
    sound("pop") wait(0.4)
  end
  local gems, seconds = game.getStat("Moon gems"), math.floor(game.timer.get())
  game.win(string.format("You lit the tower! %d of %d moon gems in %d:%02d", gems, gemCount, seconds // 60, seconds % 60))
end)

---------------------------------------------------------------- the tower itself (built last, now we know how tall the climb is)
-- The painted drums are only for show. One invisible cylinder is the wall you bump into, so the camera can see past it.
local wide, floorHeight = TOWER.radius * 2, (TOP - 1) / 7
part{ shape = "cylinder", size = { wide, TOP, wide }, pos = { 0, TOP / 2, 0 }, visible = false }
part{ shape = "cylinder", size = { 46, 40, 46 }, pos = { 0, -21, 0 }, color = "navy" }                    -- down to the play table
part{ shape = "cylinder", size = { 50, 1, 50 }, pos = { 0, -0.5, 0 }, color = "slate", material = "wood" } -- the terrace
at.radius = TOWER.radius               -- the builder now walks round the wall itself, floor by floor
for floor = 1, 7 do
  at.y = floor * floorHeight
  part{ shape = "cylinder", size = { wide, floorHeight, wide }, pos = { 0, at.y - floorHeight / 2, 0 }, solid = false,
    color = floor % 2 == 1 and "denim" or "cornflower" }
  glows(put{ shape = "cylinder", size = { wide + 1.2, 0.7, wide + 1.2 }, out = -at.radius, up = -0.4, color = "lilac", solid = false }, "apricot")
  for w = 1, 5 do                                                    -- five dimly glowing windows round each floor
    at.angle = at.angle + 83
    glows(put{ size = { 1.3, 2.2, 0.5 }, up = -floorHeight / 2, color = "toffee", material = "neon", solid = false }, "butter")
  end
end

---------------------------------------------------------------- every frame: the camera, the lift's arm, and falling
local lastGround = 0
game.camera{ pitch = 14, distance = 16 }
game.onUpdate(function(dt)
  -- the camera swings round the tower with you, so "forward" always follows the route
  local where = player.alive and player.pos or player.checkpoint     -- (knocked out? it turns to face the balcony)
  local want = math.deg(math.atan(where.x, where.z)) + 90 + CAMERA.lean
  camYaw = camYaw + ((want - camYaw + 180) % 360 - 180) * math.min(1, dt * CAMERA.follow)
  game.camera{ yaw = camYaw }
  arm.y = dial.y + 0.95                 -- the sweeper arm rides up and down with the moon dial
  if player.onGround or not player.alive then lastGround = player.y  -- remember where you last stood…
  elseif player.y < lastGround - FALL then player:kill() end         -- …a long drop below that is a fall: back to the balcony
end)

---------------------------------------------------------------- go!
game.timer.start()
game.hint("Follow the lanterns up the tower. Moon gems hide in little alcoves.")
game.message("Climb to the lantern room\nand light up the night!", 3.5)
