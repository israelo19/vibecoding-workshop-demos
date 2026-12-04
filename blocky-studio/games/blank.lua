-- MY GAME — a blank template. Press Run (or just type: the world rebuilds live).
-- Tip: open the Docs tab below for every command, with snippets you can click to insert.

game.title("My Game")
game.sky("day")          -- day, sunset, night, space, candy, storm

-- A floor to stand on. pos is the CENTRE of a part, so this floor's top is at y = 0.
part{ size = {16, 1, 16}, pos = {0, -0.5, 0}, color = "sage", material = "grass" }

-- Where the player starts (facing +Z, "forward").
spawn{ pos = {0, 0, -4} }

-- A few steps up…
for i = 1, 4 do
  part{ size = {4, 1, 4}, pos = {0, i * 1.2, 4 + i * 5}, color = pick{ "mustard", "clay pink", "robin blue" } }
  coin{ pos = {0, i * 1.2 + 2, 4 + i * 5} }
end

-- …to the finish. Touching the goal wins the game.
part{ size = {8, 1, 8}, pos = {0, 5.5, 31}, color = "leaf", material = "grass" }
goal{ pos = {0, 6, 31} }

-- Ideas to try next:
--   local p = part{ size = {4, 1, 4}, pos = {6, 2, 0}, color = "plum" }
--   p:tween({ by = {0, 4, 0} }, 2, { loop = true, yoyo = true })     -- a lift
--   p:onTouch(function(plr) game.message("Hello!") end)              -- react to the player
--   part{ size = {6, 1, 6}, pos = {-8, 0, 0}, material = "lava", kill = true }
