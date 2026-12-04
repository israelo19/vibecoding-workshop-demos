// The Lua half of the Pegtown API. It receives the host table `H` (thin JS functions) and the debug
// traceback function, and defines the friendly globals that game scripts use. Nothing else leaks out.
export const PRELUDE = String.raw`
local H, traceback = ...
local type, tostring, tonumber, pairs, ipairs, select, rawget, rawset, setmetatable, getmetatable, error =
      type, tostring, tonumber, pairs, ipairs, select, rawget, rawset, setmetatable, getmetatable, error
local floor, sqrt, huge = math.floor, math.sqrt, math.huge
local co_create, co_resume, co_yield, co_running = coroutine.create, coroutine.resume, coroutine.yield, coroutine.running
local concat = table.concat

-- keep the watchdog alive across pcall (see runtime.js)
local raw_pcall, raw_xpcall, fixhook = pcall, xpcall, H.fixhook
pcall = function(f, ...) return fixhook(raw_pcall(f, ...)) end
xpcall = function(f, h, ...) return fixhook(raw_xpcall(f, h, ...)) end

---------------------------------------------------------------- vectors
local Vec = {}
local vec

local function comp(v, level)
  local t = type(v)
  if t == 'number' then return v, v, v end
  if t ~= 'table' then error('expected a position like {x, y, z}, got ' .. t, (level or 2) + 1) end
  local id = rawget(v, '_id')
  if id then return H.part_get(id, 'pos') end
  return v.x or v[1] or 0, v.y or v[2] or 0, v.z or v[3] or 0
end

Vec.__index = function(v, k)
  if k == 1 then return rawget(v, 'x') elseif k == 2 then return rawget(v, 'y') elseif k == 3 then return rawget(v, 'z') end
  return Vec[k]
end
Vec.__add = function(a, b) local ax, ay, az = comp(a) local bx, by, bz = comp(b) return vec(ax + bx, ay + by, az + bz) end
Vec.__sub = function(a, b) local ax, ay, az = comp(a) local bx, by, bz = comp(b) return vec(ax - bx, ay - by, az - bz) end
Vec.__mul = function(a, b) local ax, ay, az = comp(a) local bx, by, bz = comp(b) return vec(ax * bx, ay * by, az * bz) end
Vec.__div = function(a, b) local ax, ay, az = comp(a) local bx, by, bz = comp(b) return vec(ax / bx, ay / by, az / bz) end
Vec.__unm = function(a) return vec(-a.x, -a.y, -a.z) end
Vec.__eq = function(a, b) return a.x == b.x and a.y == b.y and a.z == b.z end
Vec.__len = function() return 3 end
Vec.__tostring = function(a) return '{' .. tostring(a.x) .. ', ' .. tostring(a.y) .. ', ' .. tostring(a.z) .. '}' end
function Vec.length(a) return sqrt(a.x * a.x + a.y * a.y + a.z * a.z) end
function Vec.unit(a) local l = sqrt(a.x * a.x + a.y * a.y + a.z * a.z) if l == 0 then return vec(0, 0, 0) end return vec(a.x / l, a.y / l, a.z / l) end
function Vec.distance(a, b) local bx, by, bz = comp(b) local dx, dy, dz = a.x - bx, a.y - by, a.z - bz return sqrt(dx * dx + dy * dy + dz * dz) end

vec = function(x, y, z)
  if type(x) == 'table' then x, y, z = comp(x) end
  return setmetatable({ x = x or 0, y = y or 0, z = z or 0 }, Vec)
end

local function v3(x, y, z)
  if x == nil then return nil end
  return vec(x, y, z)
end

---------------------------------------------------------------- tasks (so wait() works)
local function resume(co, ...)
  local ok, err = co_resume(co, ...)
  if not ok then error(traceback(co, tostring(err)), 0) end
end

local function task(fn, ...)
  if type(fn) ~= 'function' then error('task needs a function', 2) end
  local co = co_create(fn)
  resume(co, ...)
  return co
end

local function wait(sec)
  local co, main = co_running()
  if main then error("wait() can't be used here - put it inside task(function() ... end)", 2) end
  H.after(tonumber(sec) or 0, function() resume(co) end)
  return co_yield()
end

-- wrap a user callback so it runs as its own task
local function cb(fn, what, level)
  if type(fn) ~= 'function' then error(what .. ' needs a function', (level or 2) + 1) end
  return function(...) return task(fn, ...) end
end

---------------------------------------------------------------- parts
local objs = {}
local Part = {}
local PROP = {
  pos = 1, position = 1, rot = 1, rotation = 1, size = 1, conveyor = 1,
  color = 2, colour = 2, material = 2, shape = 2, solid = 2, visible = 2, name = 2,
  kill = 2, bounce = 2, slippery = 2, x = 2, y = 2, z = 2,
  id = 3, exists = 3,
}
local part_mt = {}
local player

local function pid(self, method)
  local id = type(self) == 'table' and rawget(self, '_id')
  if not id then error('use a colon to call this: p:' .. method .. '(...)', 3) end
  return id
end

part_mt.__index = function(t, k)
  local m = Part[k]
  if m ~= nil then return m end
  local kind = PROP[k]
  if kind == 1 then return v3(H.part_get(rawget(t, '_id'), k)) end
  if kind then return H.part_get(rawget(t, '_id'), k) end
  return nil
end
part_mt.__newindex = function(t, k, v)
  local kind = PROP[k]
  if kind == 3 then error('"' .. tostring(k) .. '" is read-only', 2) end
  if kind then H.part_set(rawget(t, '_id'), k, v) else rawset(t, k, v) end
end
part_mt.__tostring = function(t)
  local id = rawget(t, '_id')
  local name = H.part_get(id, 'name')
  if name and name ~= '' then return 'part "' .. name .. '"' end
  return 'part #' .. tostring(id)
end

local function wrap(id)
  if not id then return nil end
  local o = objs[id]
  if o then return o end
  o = setmetatable({ _id = id }, part_mt)
  objs[id] = o
  return o
end

local function part(spec)
  if type(spec) ~= 'table' then error('part needs a table, like part{ size = {4, 1, 4}, pos = {0, 2, 0} }', 2) end
  local o = wrap(H.part_new(spec))
  if spec.onTouch then o:onTouch(spec.onTouch) end
  if spec.onLeave then o:onLeave(spec.onLeave) end
  return o
end

function Part:move(d, dy, dz)
  local id = pid(self, 'move')
  local dx
  if type(d) == 'table' then dx, dy, dz = comp(d) else dx, dy, dz = d or 0, dy or 0, dz or 0 end
  local x, y, z = H.part_get(id, 'pos')
  H.part_set(id, 'pos', { x + dx, y + dy, z + dz })
  return self
end
function Part:destroy()
  local id = pid(self, 'destroy')
  H.part_destroy(id)
  objs[id] = nil
end
function Part:tween(goal, duration, opts)
  local id = pid(self, 'tween')
  if opts and type(opts.onDone) == 'function' then
    local o = {}
    for k, v in pairs(opts) do o[k] = v end
    o.onDone = cb(opts.onDone, 'onDone')
    opts = o
  end
  H.part_tween(id, goal, duration or 1, opts)
  return self
end
function Part:stop() H.part_stop(pid(self, 'stop')) return self end
function Part:spin(v, y, z)
  local id = pid(self, 'spin')
  if type(v) == 'number' then v = { v, y or 0, z or 0 } end
  H.part_spin(id, v)
  return self
end
function Part:label(text, opts) H.part_label(pid(self, 'label'), text ~= nil and tostring(text) or nil, opts) return self end
function Part:onTouch(fn)
  local id = pid(self, 'onTouch')
  if type(fn) ~= 'function' then error('onTouch needs a function, like p:onTouch(function(plr) ... end)', 2) end
  local me = self
  H.part_on(id, 'touch', function() return task(fn, player, me) end)
  return self
end
function Part:onLeave(fn)
  local id = pid(self, 'onLeave')
  if type(fn) ~= 'function' then error('onLeave needs a function', 2) end
  local me = self
  H.part_on(id, 'leave', function() return task(fn, player, me) end)
  return self
end
function Part:touching() return H.part_touching(pid(self, 'touching')) end
function Part:clone(over)
  pid(self, 'clone')
  local spec = {
    shape = self.shape, size = self.size, pos = self.pos, rot = self.rot, color = self.color, material = self.material,
    solid = self.solid, visible = self.visible, kill = self.kill, bounce = self.bounce, slippery = self.slippery,
    conveyor = self.conveyor,
  }
  if over then for k, v in pairs(over) do spec[k] = v end end
  return part(spec)
end

---------------------------------------------------------------- player
local Player = {}
local PLAYER_VEC = { pos = true, position = true, vel = true, velocity = true, checkpoint = true }
local PLAYER_PROP = {
  pos = true, position = true, vel = true, velocity = true, checkpoint = true, x = true, y = true, z = true,
  speed = true, jumpPower = true, doubleJump = true, frozen = true, facing = true, airControl = true,
}
local PLAYER_RO = { onGround = true, alive = true, name = true }
player = setmetatable({}, {
  __index = function(t, k)
    local m = Player[k]
    if m ~= nil then return m end
    if PLAYER_VEC[k] then return v3(H.player_get(k)) end
    return H.player_get(k)
  end,
  __newindex = function(t, k, v)
    if PLAYER_RO[k] then error('player.' .. k .. ' is read-only', 2) end
    if PLAYER_PROP[k] then H.player_set(k, v) else rawset(t, k, v) end
  end,
  __tostring = function() return 'player' end,
})
local function pargs(self, a, b, c)
  if self ~= player then return self, a, b end
  return a, b, c
end
function Player.teleport(self, a, b, c)
  a, b, c = pargs(self, a, b, c)
  local x, y, z
  if type(a) == 'table' then x, y, z = comp(a) else x, y, z = a or 0, b or 0, c or 0 end
  H.player_teleport(x, y, z)
end
function Player.kill() H.player_kill() end
function Player.respawn() H.player_respawn() end
function Player.boost(self, a, b, c)
  a, b, c = pargs(self, a, b, c)
  local x, y, z
  if type(a) == 'table' then x, y, z = comp(a) else x, y, z = a or 0, b or 0, c or 0 end
  H.player_boost(x, y, z)
end
function Player.emote(self, a, b)
  a, b = pargs(self, a, b)
  H.player_emote(tostring(a or 'wave'), tonumber(b) or 2)
end

---------------------------------------------------------------- game
local game = {}
-- lets beginners write game.message(...) or game:message(...)
local function G(f)
  return function(a, ...)
    if a == game then return f(...) end
    return f(a, ...)
  end
end
local function timerHandle(id)
  return { cancel = function() H.cancel(id) end, stop = function() H.cancel(id) end }
end
game.title = G(function(s) H.game_title(tostring(s)) end)
game.sky = G(function(s) H.game_sky(tostring(s)) end)
game.gravity = G(function(n) H.game_gravity(n) end)
game.music = G(function(s) H.game_music(s) end)
game.message = G(function(text, sec) H.game_message(tostring(text), sec) end)
game.hint = G(function(text) H.game_hint(text ~= nil and tostring(text) or '') end)
game.win = G(function(text) H.game_win(text ~= nil and tostring(text) or nil) end)
game.lose = G(function(text) H.game_lose(text ~= nil and tostring(text) or nil) end)
game.reset = G(function() H.game_reset() end)
game.time = G(function() return H.game_time() end)
game.fallLimit = G(function(y) H.game_fall(y) end)
game.camera = G(function(t) H.game_camera(t) end)
game.seed = G(function(n) H.seed(n) end)
game.onUpdate = G(function(fn)
  if type(fn) ~= 'function' then error('game.onUpdate needs a function, like game.onUpdate(function(dt) ... end)', 3) end
  H.on_update(fn)
end)
game.after = G(function(sec, fn)
  if type(sec) ~= 'number' then error('game.after needs seconds first, like game.after(2, function() ... end)', 3) end
  return timerHandle(H.after(sec, cb(fn, 'game.after', 3)))
end)
game.every = G(function(sec, fn)
  if type(sec) ~= 'number' then error('game.every needs seconds first, like game.every(1, function() ... end)', 3) end
  return timerHandle(H.every(sec, cb(fn, 'game.every', 3)))
end)
game.onKey = G(function(key, fn)
  if type(key) == 'function' then key, fn = '*', key end
  H.on_key(tostring(key), cb(fn, 'game.onKey', 3))
end)
game.isKeyDown = G(function(key) return H.key_down(tostring(key)) end)
game.onDeath = G(function(fn) H.on_death(cb(fn, 'game.onDeath', 3)) end)
game.onRespawn = G(function(fn) H.on_respawn(cb(fn, 'game.onRespawn', 3)) end)
game.stat = G(function(name, value, icon) H.stat_set(tostring(name), value == nil and 0 or value, icon) end)
game.addStat = G(function(name, n) return H.stat_add(tostring(name), n == nil and 1 or n) end)
game.getStat = G(function(name) return H.stat_get(tostring(name)) end)
game.timer = {
  start = function() H.timer('start') end,
  stop = function() H.timer('stop') end,
  reset = function() H.timer('reset') end,
  get = function() return H.timer('get') end,
  hide = function() H.timer('hide') end,
  countdown = function(a, b, c)
    if type(a) == 'table' then a, b = b, c end
    H.timer('countdown', a, b and cb(b, 'game.timer.countdown') or nil)
  end,
}

---------------------------------------------------------------- set pieces
local function copy(t)
  local o = {}
  for k, v in pairs(t) do o[k] = v end
  return o
end
local function withPlayer(spec, key)
  local fn = spec[key]
  if type(fn) == 'function' then spec[key] = function() return task(fn, player) end end
end

local Handle = {}
Handle.__index = function(t, k)
  if k == 'destroy' then return function() H.obj_destroy(rawget(t, '_h')) end end
  if k == 'pos' then return v3(H.obj_get(rawget(t, '_h'), 'pos')) end
  return H.obj_get(rawget(t, '_h'), k)
end
Handle.__newindex = function(t, k, v) H.obj_set(rawget(t, '_h'), k, v) end
local function handle(h) return setmetatable({ _h = h }, Handle) end

local function need(spec, what, example)
  if type(spec) ~= 'table' then error(what .. ' needs a table, like ' .. example, 3) end
end

local function coin(spec)
  need(spec, 'coin', 'coin{ pos = {0, 3, 0} }')
  spec = copy(spec) withPlayer(spec, 'onCollect')
  return handle(H.collectible('coin', spec))
end
local function gem(spec)
  need(spec, 'gem', 'gem{ pos = {0, 3, 0} }')
  spec = copy(spec) withPlayer(spec, 'onCollect')
  return handle(H.collectible('gem', spec))
end
local function checkpoint(spec)
  need(spec, 'checkpoint', 'checkpoint{ pos = {0, 3, 0} }')
  spec = copy(spec) withPlayer(spec, 'onReach')
  return handle(H.checkpoint(spec))
end
local function goal(spec)
  need(spec, 'goal', 'goal{ pos = {0, 3, 0} }')
  spec = copy(spec) withPlayer(spec, 'onReach')
  return handle(H.goal(spec))
end
local function spawn(spec)
  need(spec, 'spawn', 'spawn{ pos = {0, 3, 0} }')
  H.spawn(spec)
end
local function decor(spec)
  need(spec, 'decor', 'decor{ kind = "tree", pos = {0, 0, 0} }')
  return handle(H.decor(spec))
end
local function label(spec)
  need(spec, 'label', 'label{ text = "Hello", pos = {0, 4, 0} }')
  return handle(H.label(spec))
end
local function zone(spec)
  need(spec, 'zone', 'zone{ pos = {0, 2, 0}, size = {6, 4, 6}, onEnter = function(plr) end }')
  local s = {
    shape = spec.shape or 'block', size = spec.size or { 4, 4, 4 }, pos = spec.pos, rot = spec.rot,
    solid = false, visible = spec.visible == true, color = spec.color or 'robin blue', material = spec.material or 'glass',
    name = spec.name, kill = spec.kill,
  }
  local z = wrap(H.part_new(s))
  if spec.onEnter then z:onTouch(spec.onEnter) end
  if spec.onLeave then z:onLeave(spec.onLeave) end
  return z
end

---------------------------------------------------------------- helpers
local function random(a, b)
  if a == nil then return H.random() end
  if b == nil then a, b = 1, a end
  if type(a) ~= 'number' or type(b) ~= 'number' then error('random needs numbers, like random(1, 6)', 2) end
  if b < a then a, b = b, a end
  if floor(a) == a and floor(b) == b then return floor(a + H.random() * (b - a + 1)) end
  return a + H.random() * (b - a)
end
local function pick(t, ...)
  if type(t) ~= 'table' then t = { t, ... } end
  local n = #t
  if n == 0 then return nil end
  return t[floor(H.random() * n) + 1]
end

local color = {}
function color.random() return H.color_random() end
function color.rgb(r, g, b) return H.color_rgb(r, g, b) end
function color.hsv(h, s, v) return H.color_hsv(h, s == nil and 0.6 or s, v == nil and 0.85 or v) end
function color.mix(a, b, t) return H.color_mix(a, b, t == nil and 0.5 or t) end
function color.names() return { H.color_names() } end

local function fmt(v, depth)
  local t = type(v)
  if t == 'string' then if depth > 0 then return '"' .. v .. '"' end return v end
  if t ~= 'table' then return tostring(v) end
  local mt = getmetatable(v)
  if mt and mt.__tostring then return tostring(v) end
  if depth >= 2 then return '{...}' end
  local out, n = {}, 0
  for i, x in ipairs(v) do n = n + 1 if n > 12 then out[#out + 1] = '...' break end out[#out + 1] = fmt(x, depth + 1) end
  local len = #v
  for k, x in pairs(v) do
    if not (type(k) == 'number' and k >= 1 and k <= len and floor(k) == k) then
      n = n + 1
      if n > 12 then out[#out + 1] = '...' break end
      out[#out + 1] = tostring(k) .. ' = ' .. fmt(x, depth + 1)
    end
  end
  return '{' .. concat(out, ', ') .. '}'
end
local function print_(...)
  local n = select('#', ...)
  local out = {}
  for i = 1, n do out[i] = fmt((select(i, ...)), 0) end
  H.print(concat(out, '  '))
end

local function lerp(a, b, t)
  if type(a) == 'table' then
    local ax, ay, az = comp(a) local bx, by, bz = comp(b)
    return vec(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)
  end
  return a + (b - a) * t
end
local function clamp(v, lo, hi) if v < lo then return lo elseif v > hi then return hi end return v end
local function distance(a, b)
  local ax, ay, az = comp(a) local bx, by, bz = comp(b)
  local dx, dy, dz = ax - bx, ay - by, az - bz
  return sqrt(dx * dx + dy * dy + dz * dz)
end
local function round(v, step) step = step or 1 return floor(v / step + 0.5) * step end

local string_rep = string.rep
string.rep = function(s, n, sep)
  if type(n) == 'number' and n * (#tostring(s) + (sep and #sep or 0)) > 1000000 then error('string.rep: result too long', 2) end
  return string_rep(s, n, sep)
end
math.random = function(a, b) return random(a, b) end
math.randomseed = function(n) H.seed(n) end

---------------------------------------------------------------- exports
local env = _G
env.part, env.coin, env.gem, env.checkpoint, env.goal, env.spawn, env.zone, env.decor, env.label =
  part, coin, gem, checkpoint, goal, spawn, zone, decor, label
env.player, env.game, env.color, env.colour = player, game, color, color
env.sound = function(name, opts) H.sound(tostring(name), opts) end
env.fx = function(kind, pos, opts)
  local x, y, z
  if pos == nil then x, y, z = H.player_get('pos') y = y + 1 else x, y, z = comp(pos) end
  H.fx(tostring(kind), x, y, z, opts)
end
env.random, env.pick, env.print, env.vec, env.lerp, env.clamp, env.distance, env.round =
  random, pick, print_, vec, lerp, clamp, distance, round
env.task, env.wait = task, wait
env.find = function(name) return wrap(H.find(tostring(name))) end
env.findAll = function(name)
  local ids, out = { H.find_all(tostring(name)) }, {}
  for i, id in ipairs(ids) do out[i] = wrap(id) end
  return out
end
env.unpack = table.unpack

-- entry point used by the host: run the game chunk as a task so top-level wait() works
return function(chunk) return task(chunk) end
`;
