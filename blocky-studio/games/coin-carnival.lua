-- COIN CARNIVAL — a 90-second score attack in a wooden-toy fairground.
-- Roam wherever you like and grab coins: every attraction has its own trick and its own stash.
-- With 30 seconds left the golden bonus round begins!

game.title("Coin Carnival")
game.sky("candy")
game.music("obby")
game.camera{ pitch = 12, distance = 15 }

---------------------------------------------------------------- change these!
local RULES  = { seconds = 90, countIn = 3, bonusAt = 30 }   -- countIn = 0 skips the "3, 2, 1"
local MEDALS = { bronze = 50, silver = 90, gold = 130 }      -- coins you need for each medal
local STREAK = { gap = 1.5, every = 5, bonus = 2 }           -- 5 coins in a row (under 1.5 s apart) = 2 extra
local EXTRA  = { every = 10, seconds = 2 }                   -- every 10 coins adds 2 seconds to the clock
local BONUS  = { coins = 40, value = 2, radius = 13 }        -- the golden trail
local WHEEL  = { x = 0, y = 12, z = 28, radius = 9, seats = 8, secondsPerTurn = 12 }
local SLIDE  = { x = 19, z = 22, height = 8.4, steps = 23, speed = 4 }
local STRIPES = { "barn red", "cream", "mustard", "robin blue", "clay pink" }

local function stripe(i) return STRIPES[(i - 1) % #STRIPES + 1] end

-- A spot on a flat circle: turns = 0 is the +X side, 0.25 the +Z side. Also gives the rot that faces a part outwards.
local function around(cx, cz, radius, turns)
  local a = turns * math.pi * 2
  return cx + math.cos(a) * radius, cz + math.sin(a) * radius, -turns * 360
end

---------------------------------------------------------------- scoring: every coin in the fair calls onPrize
game.stat("Coins", 0, "coin")
game.stat("Streak", 0, "bolt")
local playing, coinsLeft = false, 0   -- is the clock running? how many coins are still waiting in the fair?
local streak, bestStreak, lastGrab, nextExtra = 0, 0, -99, EXTRA.every
local timeUp   -- (this function is written near the bottom of the script)

local function onPrize()
  coinsLeft = coinsLeft - 1
  local shout = ""
  -- grab coins quickly one after another to build a streak
  streak = (game.time() - lastGrab <= STREAK.gap) and streak + 1 or 1
  bestStreak = math.max(bestStreak, streak)
  lastGrab = game.time()
  game.stat("Streak", streak)
  if streak % STREAK.every == 0 then
    game.addStat("Coins", STREAK.bonus)
    shout = "Streak x" .. streak .. "!  +" .. STREAK.bonus .. "\n"
    fx("sparkle")
  end
  -- every 10 coins puts a little time back on the clock
  while playing and game.getStat("Coins") >= nextExtra do
    nextExtra = nextExtra + EXTRA.every
    game.timer.countdown(game.timer.get() + EXTRA.seconds, timeUp)
    shout = shout .. "+" .. EXTRA.seconds .. " seconds!"
  end
  if shout ~= "" then game.message(shout, 1.2) end
end

local function prize(x, y, z, value, maker)   -- maker is coin (if you leave it out) or gem
  coinsLeft = coinsLeft + 1
  return (maker or coin){ pos = {x, y, z}, value = value, stat = "Coins", onCollect = onPrize }
end
local function prizeRing(cx, y, cz, radius, count)
  for i = 1, count do
    local x, z = around(cx, cz, radius, i / count)
    prize(x, y, z)
  end
end

---------------------------------------------------------------- the fairground: a round table with a circus kerb
part{ shape = "cylinder", size = {88, 1, 88}, pos = {0, -0.5, 0}, color = "straw", material = "sand" }
for i = 1, 48 do
  local x, z, rot = around(0, 0, 43.5, i / 48)
  part{ size = {1.2, 1.4, 6}, pos = {x, 0.7, z}, rot = {0, rot, 0}, color = stripe(i % 2 + 1) }
end

part{ shape = "cylinder", size = {6.5, 2, 6.5}, pos = {0, 1, -33}, color = "barn red" }   -- you start up on this podium
part{ shape = "wedge", size = {5, 2, 6}, pos = {0, 1, -27}, color = "cream", material = "wood" }
spawn{ pos = {0, 2, -32.5} }
part{ shape = "star", size = {12, 0.1, 12}, pos = {0, 0.05, 0}, color = "clay pink", solid = false }   -- painted on the middle of the fair

---------------------------------------------------------------- 1. a ring of coins to get everyone started
part{ shape = "ring", size = {12, 0.3, 12}, pos = {0, 0.05, -16}, color = "mustard", solid = false }
prizeRing(0, 1.5, -16, 5, 12)

---------------------------------------------------------------- 2. the Big Wheel: ride a seat up and over (hop ahead to go faster)
local W = WHEEL
local deckTop = W.y - W.radius   -- the lowest seat passes level with the boarding deck
part{ shape = "wedge", size = {6, deckTop, 6}, pos = {W.x, deckTop / 2, W.z - 8.9}, rot = {0, 180, 0}, color = "cream", material = "wood" }
part{ size = {18, deckTop, 3.6}, pos = {W.x, deckTop / 2, W.z - 4.1}, color = "robin blue" }
part{ shape = "ring", size = {W.radius * 2 + 0.7, W.radius * 2 + 0.7, 0.7}, pos = {W.x, W.y, W.z}, color = "cream", solid = false }
part{ shape = "cone", size = {7, W.y + 0.5, 1}, pos = {W.x, W.y / 2, W.z + 2.6}, color = "mustard", solid = false }   -- the stand
-- a safety net under the wheel: miss a seat and it bounces you back up
part{ size = {19, 0.6, 4.4}, pos = {W.x, 0.3, W.z}, color = "clay pink", material = "bouncy", bounce = 24, solid = false }
local spokes, seats = {}, {}
for i = 1, W.seats / 2 do spokes[i] = part{ size = {W.radius * 2, 0.5, 0.5}, pos = {W.x, W.y, W.z}, color = "barn red", solid = false } end
for i = 1, W.seats do seats[i] = part{ size = {6, 0.6, 4}, color = stripe(i), material = "wood", name = "seat" } end

local function turnWheel()
  local turn = game.time() / W.secondsPerTurn * 360   -- degrees turned so far
  for i, seat in ipairs(seats) do
    local a = math.rad(turn + i * 360 / W.seats)
    seat.pos = { W.x + math.cos(a) * W.radius, W.y + math.sin(a) * W.radius, W.z }
  end
  for i, spoke in ipairs(spokes) do spoke.rot = { 0, 0, turn + i * 360 / W.seats } end
end
turnWheel()
game.onUpdate(turnWheel)
for i = 1, 16 do   -- coins all the way round, just above where the seats pass
  local a = i / 16 * math.pi * 2
  prize(W.x + math.cos(a) * W.radius, W.y + 1.8 + math.sin(a) * W.radius, W.z)
end

---------------------------------------------------------------- 3. the Carousel: stand on the spinning deck and the coins come to you
local cx, cz, spin = -22, -3, 40   -- spin is in degrees a second
part{ shape = "cylinder", size = {13, 0.5, 13}, pos = {cx, 0.25, cz}, color = "robin blue", material = "wood", spin = {0, spin, 0} }
part{ shape = "cylinder", size = {1.4, 6, 1.4}, pos = {cx, 3.5, cz}, color = "cream", material = "candy" }
part{ shape = "star", size = {16, 0.5, 16}, pos = {cx, 6.3, cz}, color = "cream", solid = false, spin = {0, spin, 0} }
part{ shape = "cone", size = {14, 3.5, 14}, pos = {cx, 8.2, cz}, color = "barn red", solid = false }
local poles = {}
for i = 1, 6 do poles[i] = part{ shape = "cylinder", size = {0.4, 5.6, 0.4}, color = stripe(i), material = "candy", solid = false } end
game.onUpdate(function()   -- the poles ride round with the deck
  for i, pole in ipairs(poles) do
    local x, z = around(cx, cz, 5.4, i / 6 - game.time() * spin / 360)
    pole.pos = {x, 3.3, z}
  end
end)
prizeRing(cx, 2, cz, 5.2, 10)

---------------------------------------------------------------- 4. the Helter-Skelter: run up the ramp, then the slide carries you down
local S = SLIDE
local drop = S.height / (S.steps + 1)   -- how much lower each step of the slide is
part{ shape = "wedge", size = {4, S.height, 12}, pos = {S.x, S.height / 2, S.z - 13}, rot = {0, 180, 0}, color = "robin blue" }
part{ size = {4, 0.5, 4.2}, pos = {S.x, S.height - 0.25, S.z - 4.9}, color = "cream" }
part{ shape = "cylinder", size = {6.4, 0.5, 6.4}, pos = {S.x, S.height - 0.25, S.z}, color = "cream" }
for i = 1, 4 do   -- the striped tower, with a roof on a candy pole
  part{ shape = "cylinder", size = {4, S.height / 4, 4}, pos = {S.x, (i - 0.5) * S.height / 4 - 0.25, S.z}, color = stripe(i % 2 + 1) }
end
part{ shape = "cylinder", size = {0.6, 3.4, 0.6}, pos = {S.x, S.height + 1.7, S.z}, color = "cream", material = "candy" }
part{ shape = "cone", size = {7, 4, 7}, pos = {S.x, S.height + 5.2, S.z}, color = "barn red", solid = false }
for i = 1, 4 do prize(S.x, i * 2 + 1.5, S.z - 19 + i * 2.86) end   -- a few coins lead up the ramp

local function slideSpot(i) return around(S.x, S.z, 3.5, 0.75 - i / 12) end   -- 12 steps for each turn of the spiral
for i = 1, S.steps do
  local x, z, rot = slideSpot(i)
  local nextX, nextZ = slideSpot(i + 1)
  local top = S.height - i * drop
  -- each step is a little conveyor belt that pushes you towards the next step down
  part{ size = {3.1, 0.5, 2.8}, pos = {x, top - 0.25, z}, rot = {0, rot, 0}, color = stripe(i % 2 + 4),
        conveyor = { (nextX - x) * S.speed, 0, (nextZ - z) * S.speed } }
  if i % 2 == 0 then prize(x, top + 1.5, z) end
end

---------------------------------------------------------------- 5. Bounce Row: bounce from cushion to cushion through the arcs of coins
local hop = 5.66   -- the row runs diagonally (hold W and A): 5.66 across and 5.66 forward is 8 units a bounce
for i = 0, 3 do
  local x, z = 8 + i * hop, -13 + i * hop
  -- solid = false: you sink into the cushion and it flings you up
  part{ shape = "cylinder", size = {4.4, 0.8, 4.4}, pos = {x, 0.4, z}, color = stripe(i + 1), material = "bouncy", bounce = 26, solid = false }
  for j = 1, 5 do   -- an arc of coins along your flight: it peaks a little way past the cushion
    local along = j * 1.06 - 2
    prize(x + along, 0.2 + math.sin(j / 6 * math.pi) * 6.2, z + along)
  end
end

---------------------------------------------------------------- 6. the Strongman: stomp the pad and YOU are the puck
local sx, sz = -20, 20
for i = 1, 7 do part{ shape = "cylinder", size = {2, 2, 2}, pos = {sx, i * 2 - 1, sz}, color = stripe(i % 2 + 1) } end   -- the striped tower
local bell = part{ shape = "ball", size = {2.6, 2.6, 2.6}, pos = {sx, 15.2, sz}, color = "mustard", material = "metal" }
local puck = part{ size = {1.6, 0.6, 0.8}, pos = {sx, 1, sz - 1.4}, color = "barn red", solid = false }
local stomp = part{ shape = "cylinder", size = {4.4, 1, 4.4}, pos = {sx, -0.35, sz - 4.5}, color = "barn red", label = "Stomp!" }
stomp:onTouch(function(plr)
  local aim = (stomp.pos - plr.pos) / 0.45   -- wherever you stepped on, you fly up through the gem
  plr.vel = {aim.x, 46, aim.z}
  plr.frozen = true
  sound("boost")
  puck:tween({ by = {0, 12.5, 0} }, 0.45, { ease = "quadOut", yoyo = true })
  wait(0.45)
  plr.frozen = false
  plr.vel = {0, plr.vel.y, 0}   -- no more drifting: you come straight back down (steer away or go again!)
  sound("chime")
  fx("sparkle", bell.pos)
end)
prize(sx, 15.5, sz - 4.5, 10, gem)

---------------------------------------------------------------- signposts, flags and candy lamps
local SIGNS = { {"Big Wheel", 7, 17}, {"Carousel", -13, -8}, {"Helter-Skelter", 14.5, 5}, {"Bounce Row", 15, -19}, {"Strongman", -14, 17} }
for _, s in ipairs(SIGNS) do
  decor{ kind = "signpost", pos = {s[2], 0, s[3]}, text = s[1], rot = 180, scale = 2 }
end
for i = 1, 16 do
  local x, z = around(0, 0, 41.5, (i + 0.5) / 16)
  decor{ kind = "flag", pos = {x, 0, z}, color = (i % 2 == 0) and "mustard" or "barn red", scale = 1.5 }
end
for i = 1, 8 do
  local x, z = around(0, 0, 9, i / 8)
  part{ shape = "cylinder", size = {0.5, 4, 0.5}, pos = {x, 2, z}, color = stripe(i), material = "candy", solid = false }
  part{ shape = "ball", size = {1.1, 1.1, 1.1}, pos = {x, 4.4, z}, color = "cream", material = "neon", solid = false }
end

---------------------------------------------------------------- the golden bonus round
local bonusStarted = false
local function startBonusRound()
  bonusStarted = true
  game.sky("sunset")
  game.music("race")
  sound("power-up")
  game.message("GOLDEN BONUS ROUND!\nFollow the trail: each coin is worth " .. BONUS.value, 3.5)
  for i = 1, BONUS.coins do   -- a lollipop swirl of coins unwinds from the middle of the fair
    local t = math.sqrt(i / BONUS.coins)
    local x, z = around(0, 0, 3 + t * (BONUS.radius - 3), t * 1.75)
    prize(x, 1.5, z, BONUS.value)
    fx("sparkle", {x, 1.5, z})
    wait(0.04)
  end
end

---------------------------------------------------------------- time's up: medals, and fireworks for gold
local targets = "Bronze " .. MEDALS.bronze .. " · Silver " .. MEDALS.silver .. " · Gold " .. MEDALS.gold
timeUp = function()
  if not playing then return end
  playing = false
  game.timer.hide()
  game.stat("Streak", bestStreak)   -- the card at the end shows your best streak
  local score = game.getStat("Coins")
  if score < MEDALS.bronze then
    game.lose(score .. " coins. Bronze needs " .. MEDALS.bronze .. " - have another go!")
  elseif score < MEDALS.silver then
    game.win("Bronze medal! " .. score .. " coins. Silver needs " .. MEDALS.silver)
  elseif score < MEDALS.gold then
    game.win("Silver medal! " .. score .. " coins. Gold needs " .. MEDALS.gold)
  else
    game.win("GOLD medal! " .. score .. " coins")
    for i = 1, 20 do fx("fireworks", {random(-28, 28), random(10, 22), random(-20, 30)}) sound("pop") wait(0.15) end
  end
end

---------------------------------------------------------------- 3, 2, 1, go!
game.hint(targets)
player.frozen = true
task(function()
  for i = RULES.countIn, 1, -1 do game.message(i, 0.9) sound("countdown") wait(1) end
  game.message("GO! Grab the coins!", 1.5)
  sound("go")
  game.camera{ pitch = 20, distance = 13 }   -- swing in closer for the action
  player.frozen = false
  playing = true
  game.timer.countdown(RULES.seconds, timeUp)
end)

game.every(0.2, function()
  if not playing then return end
  if streak > 0 and game.time() - lastGrab > STREAK.gap then streak = 0 game.stat("Streak", 0) end
  local cleared = coinsLeft == 0   -- every coin in the fair has been grabbed
  if not bonusStarted and (cleared or game.timer.get() <= RULES.bonusAt) then
    startBonusRound()
  elseif cleared then   -- the golden trail has gone too: stop the clock, and each second left is worth a coin
    game.message("Fair cleared! +" .. math.floor(game.timer.get()) .. " for the seconds left", 2.5)
    game.addStat("Coins", math.floor(game.timer.get()))
    timeUp()
  end
end)
