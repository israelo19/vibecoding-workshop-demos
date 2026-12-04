-- COLOUR SCRAMBLE — a party game made of RULES rather than level design: rounds, timers, luck and twists.
-- A colour is called, a countdown ticks, then every tile that is NOT that colour drops away. Survive 10 rounds!

game.title("Colour Scramble")
game.sky("day")
game.music("race")
game.camera{ yaw = 0, pitch = 62, distance = 32 }   -- high up, so the whole floor is in view
game.fallLimit(-6)                                  -- falls are over quickly

---------------------------------------------------------------- change these!
-- Five paints that differ in LIGHTNESS as well as hue (pale to dark), so everybody can tell them apart.
local COLOURS = {
  { name = "WHITE",  paint = "snow" },
  { name = "YELLOW", paint = "gold" },
  { name = "BLUE",   paint = "robin blue" },
  { name = "RED",    paint = "barn red" },
  { name = "PURPLE", paint = "grape" },
}

-- The difficulty curve, one line per round. safe = how many tiles get the called colour · think = seconds to
-- look around · tick = seconds per countdown beat · hold = seconds the floor stays away · twists = how many are on
local ROUNDS = {
  { safe = 10, think = 3.0, tick = 0.9, hold = 3.0, twists = 0 },
  { safe = 9,  think = 2.6, tick = 0.9, hold = 3.0, twists = 0 },
  { safe = 8,  think = 2.3, tick = 0.8, hold = 3.0, twists = 0 },
  { safe = 7,  think = 2.0, tick = 0.8, hold = 3.0, twists = 0 },
  { safe = 6,  think = 2.0, tick = 0.7, hold = 3.5, twists = 1 },
  { safe = 5,  think = 1.8, tick = 0.7, hold = 3.5, twists = 2 },
  { safe = 4,  think = 1.6, tick = 0.7, hold = 3.5, twists = 3 },
  { safe = 3,  think = 1.5, tick = 0.6, hold = 4.0, twists = 4 },
  { safe = 2,  think = 1.5, tick = 0.6, hold = 4.0, twists = 4 },
  { safe = 1,  think = 2.5, tick = 1.0, hold = 4.5, twists = 0 },   -- the finale: ONE tile is left
}

local GRID, TILE = 6, 4               -- a 6 x 6 floor; the tiles sit 4 units apart
local HEARTS, COINS = 3, 3            -- falls you can afford; coins that pop up each round
local DROP, RETURN_TIME = 38.7, 1.8   -- how far the tiles fall (down to the play table); seconds until they are back

game.stat("Round", "0/" .. #ROUNDS, "flag")
game.stat("Hearts", HEARTS, "heart")
game.stat("Coins", 0, "coin")
game.message("Stand on the colour that gets called!", 3)

---------------------------------------------------------------- the arena
-- Each tile is a part plus what the game remembers about it: its place in the grid (gx, gz) and its colour.
local tiles = {}
for row = 1, GRID do
  for col = 1, GRID do
    local gx, gz = (col - (GRID + 1) / 2) * TILE, (row - (GRID + 1) / 2) * TILE
    local block = part{ size = {TILE - 0.2, 1, TILE - 0.2}, pos = {gx, -0.5, gz}, name = "tile" }   -- bare wood, for now
    tiles[#tiles + 1] = { part = block, gx = gx, gz = gz }
  end
end
spawn{ pos = {0, 0, 0} }

-- The signal: a hoop and four beacons that glow in the called colour (solid = false: they are just for show).
local signal = { part{ shape = "ring", size = {44, 1.4, 44}, pos = {0, -3, 0}, color = "ink", solid = false } }
for i = 1, 12 do
  local angle = math.rad(i * 30 + 15)
  local x, z = math.cos(angle) * 21.3, math.sin(angle) * 21.3
  if i % 3 == 1 then   -- every third post is a beacon, the others are bunting in the five paints
    part{ shape = "cylinder", size = {1, 9, 1}, pos = {x, 1.5, z}, color = "cream", material = "wood", solid = false }
    signal[#signal + 1] = part{ shape = "ball", size = {3.4, 3.4, 3.4}, pos = {x, 7, z}, color = "ink", material = "neon", solid = false }
    decor{ kind = "cloud", pos = {x, -5.5, z}, scale = 1.5 }
  else
    decor{ kind = "flag", pos = {x, -2.6, z}, color = COLOURS[i % #COLOURS + 1].paint }
  end
end

---------------------------------------------------------------- floor helpers
local floorAngle = 0   -- the whole floor can turn (see the Spinning floor twist)...
local function slot(tile)   -- ...so this works out where a tile belongs right now
  local a = math.rad(floorAngle)
  return vec(tile.gx * math.cos(a) + tile.gz * math.sin(a), -0.5, tile.gz * math.cos(a) - tile.gx * math.sin(a))
end

local function turnFloor(degrees)
  floorAngle = floorAngle + degrees
  for _, tile in ipairs(tiles) do
    tile.part.pos = slot(tile)
    tile.part.rot = {0, floorAngle, 0}
  end
end

local function anotherColour(notThis)
  local colour
  repeat colour = pick(COLOURS) until colour ~= notThis
  return colour
end

-- Give a tile a new colour and, if it has fallen, fly it back to its place: one tween does both.
local function paint(tile, colour)
  tile.colour = colour
  tile.part:tween({ color = colour.paint, pos = slot(tile) }, 0.7, { ease = "cubicOut", delay = random() * 0.3 })
end
for i, tile in ipairs(tiles) do paint(tile, COLOURS[i % #COLOURS + 1]) end   -- the game opens on a rainbow floor...

-- Which tile in the list is farthest from you and from all the tiles in `others`? (Returns its place in the list.)
local function farthest(list, others)
  local best, bestGap = 1, -1
  for i, tile in ipairs(list) do
    local gap = distance(slot(tile), player)
    for _, other in ipairs(others) do gap = math.min(gap, distance(slot(tile), slot(other))) end
    if gap > bestGap then best, bestGap = i, gap end
  end
  return best
end

-- Repaint the floor for round r: r.safe tiles get the safe colour, every other tile gets one of the others.
local function paintFloor(r)
  local rest = { table.unpack(tiles) }   -- a copy of the list, so we can take tiles out of it
  r.safeTiles = {}
  for n = 1, r.safe do
    local choice = r.farApart and farthest(rest, r.safeTiles) or random(#rest)
    r.safeTiles[n] = table.remove(rest, choice)
    paint(r.safeTiles[n], r.colour)
  end
  for _, tile in ipairs(rest) do paint(tile, anotherColour(r.colour)) end
end

-- Light the signal in a colour and put its name on screen.
local function announce(colour, lead)
  for _, lamp in ipairs(signal) do lamp:tween({ color = colour.paint }, 0.2) end
  game.message((lead or "") .. colour.name .. "!", 2)
  game.hint("Stand on " .. colour.name)
end

---------------------------------------------------------------- twists (from round 5, one more joins in each round)
-- A twist is one small function. It runs while a round is being set up and is handed that round's settings, r.
-- It can change them, or use game.after to do something later (r.dropTime = seconds until the floor drops).
local function spinningFloor(r) r.spin = pick{ -16, 16 } end   -- degrees a second, from the call until the drop
local function farApart(r) r.farApart = true end               -- paintFloor then spreads the safe tiles out

local function sweeper(r)
  game.after(r.dropTime, function()                  -- while the floor is away a bar slides across: jump it!
    local x = pick{ -20, 20 }
    r.bar = part{ size = {1.2, 1, 36}, pos = {x, 0.9, 0}, color = "pumpkin", material = "candy", name = "sweeper", label = "Jump!" }
    r.bar:tween({ pos = {-x, 0.9, 0} }, r.hold, { ease = "linear", onDone = function() r.bar:destroy() end })
  end)
end

local function decoyCall(r)
  r.call = anotherColour(r.colour)                   -- the WRONG colour is called first...
  r.safe = r.safe + 2                                -- (two extra safe tiles keep it fair)
  game.after(r.dropTime - 2.5 * r.tick, function()   -- ...and put right between beats 3 and 2
    if game.getStat("Hearts") == 0 then return end   -- (too late: the game is already lost)
    r.call = r.colour
    announce(r.colour, "No, wait... ")
    sound("error")
  end)
end

local TWISTS = {   -- to invent your own, write a function like the ones above and add it to this list
  { name = "Spinning floor", start = spinningFloor },
  { name = "Far apart",      start = farApart },
  { name = "Sweeper",        start = sweeper },
  { name = "Decoy call",     start = decoyCall },
}
local deck = {}   -- the twists in the order they will join in: different every game
while #TWISTS > 0 do deck[#deck + 1] = table.remove(TWISTS, random(#TWISTS)) end

---------------------------------------------------------------- the round loop: a little state machine
--   shuffle -> calling -> countdown -> drop -> shuffle -> ...   then "won" (or "over" if the hearts run out)
-- Each state is a function that does its job ONCE, then returns how long to stay and which state comes next.
local states = {}
local state, timeLeft, nextState = "intro", 3, "shuffle"   -- three seconds to read the opening message, then round 1
local roundNumber, thisRound, beats, coins = 0, {}, 0, {}   -- thisRound holds the settings of the round being played

local function enter(name)
  state = name
  timeLeft, nextState = states[name]()
end

-- SHUFFLE: set the next round up, then bring the floor back with fresh paint.
function states.shuffle()
  roundNumber = roundNumber + 1
  local text = "Round " .. roundNumber
  if roundNumber == #ROUNDS then text = "FINAL ROUND\nOnly ONE tile will stay!" end
  local r = {}
  for key, value in pairs(ROUNDS[roundNumber]) do r[key] = value end   -- a copy, so twists can change it
  r.twists = math.min(r.twists, #deck)                -- (there are only so many twists)
  r.colour = anotherColour(thisRound.colour)          -- the safe colour (never the same twice running)
  r.call = r.colour                                   -- the colour that gets announced
  r.dropTime = RETURN_TIME + r.think + 3 * r.tick     -- seconds from now until the floor drops
  if r.twists > (thisRound.twists or 0) then text = text .. "\nNew twist: " .. deck[r.twists].name end
  for i = 1, r.twists do deck[i].start(r) end
  thisRound = r
  for _, c in ipairs(coins) do c:destroy() end        -- clear away the coins nobody took
  for _, lamp in ipairs(signal) do lamp:tween({ color = "ink" }, 0.2) end   -- lights out until the call
  paintFloor(r)
  game.stat("Round", roundNumber .. "/" .. #ROUNDS)
  game.message(text, RETURN_TIME)
  sound("pop")
  return RETURN_TIME, "calling"
end

-- CALLING: announce the colour and give everyone a moment to look.
function states.calling()
  announce(thisRound.call)
  sound("chime")
  beats = 3
  return thisRound.think, "countdown"
end

-- COUNTDOWN: three beats. This state leads back to itself until the beats run out.
function states.countdown()
  game.message(thisRound.call.name .. " — " .. beats, thisRound.tick)
  sound("countdown")
  beats = beats - 1
  return thisRound.tick, beats > 0 and "countdown" or "drop"
end

-- DROP: every tile of the wrong colour falls away, and coins pop up on a few of the tiles that stay.
function states.drop()
  local finale = roundNumber == #ROUNDS
  for _, tile in ipairs(tiles) do
    if tile.colour ~= thisRound.colour then
      local delay = random() * 0.25                                         -- usually the floor goes all at once;
      if finale then delay = 1.2 - distance(tile.part, player) / 20 end     -- the finale crumbles in towards you
      tile.part:tween({ by = {0, -DROP, 0} }, 0.9, { ease = "quadIn", delay = delay })
    end
  end
  for i = 1, math.min(COINS, #thisRound.safeTiles) do coins[i] = coin{ pos = thisRound.safeTiles[i].part.pos + {0, 1.9, 0} } end
  if finale then game.camera{ distance = 40 } end    -- pull back for the big moment
  game.hint("")
  sound("whoosh")
  return thisRound.hold, finale and "won" or "shuffle"
end

function states.won()
  for i, tile in ipairs(tiles) do paint(tile, COLOURS[i % #COLOURS + 1]) end   -- ...and closes on one
  for _, lamp in ipairs(signal) do fx("fireworks", lamp.pos + {0, 5, 0}) end
  game.win("You survived all " .. #ROUNDS .. " rounds!")
  return math.huge   -- stay here for ever
end

-- The engine room: turn the floor if it is spinning, run the state's clock down, then move to the next state.
game.onUpdate(function(dt)
  if thisRound.spin and (state == "calling" or state == "countdown") then turnFloor(thisRound.spin * dt) end
  timeLeft = timeLeft - dt
  if timeLeft <= 0 then enter(nextState) end
end)

---------------------------------------------------------------- hearts
game.onDeath(function()
  if game.addStat("Hearts", -1) <= 0 then
    game.lose("Out of hearts on round " .. roundNumber .. " of " .. #ROUNDS)
    state, timeLeft = "over", math.huge   -- stop the round loop
  end
end)

-- After a fall you come back on a tile that is up at floor level (a safe one, if this round has any up yet).
game.onRespawn(function()
  if thisRound.bar then thisRound.bar:destroy() end   -- (and a sweeper that knocked you off goes away)
  local home
  for _, tile in ipairs(tiles) do
    if tile.part.y > -1 and (not home or tile.colour == thisRound.colour) then home = tile end
  end
  player.pos = home.part.pos + {0, 1, 0}
end)
