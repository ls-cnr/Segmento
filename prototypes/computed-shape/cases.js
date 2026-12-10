// Phase 0 — the Lua side shared by both engines: the isolating prelude and the test scripts.

// Runs once in the full Lua state. Afterwards scripts only see the environment built by __run.
export const PRELUDE = String.raw`
local load, pairs, ipairs, type, tostring, tonumber, select, error, pcall, setmetatable, next, assert =
      load, pairs, ipairs, type, tostring, tonumber, select, error, pcall, setmetatable, next, assert
local host_measure, host_expired, sethook = __measure, __expired, debug.sethook
__measure, __expired = nil, nil
string.dump = nil            -- also unreachable through the string metatable ("").dump
local FONT = 12

local function copy(t) local r = {} for k, v in pairs(t) do r[k] = v end return r end

-- deterministic random numbers, same sequence in every engine (Park–Miller, exact in doubles)
local function rng(seed)
  local s = math.floor(seed) % 2147483647
  if s <= 0 then s = s + 2147483646 end
  return function(a, b)
    s = (s * 16807) % 2147483647
    local r = (s - 1) / 2147483646
    if a == nil then return r end
    if b == nil then a, b = 1, a end
    return a + math.floor(r * (b - a + 1))
  end
end

local function format(lang)
  return function(n, d)
    local s = string.format("%." .. (d or 0) .. "f", n)
    if lang == "it" then s = s:gsub("%.", ",") end
    return s
  end
end

-- The result travels to JavaScript as one string: one primitive per line, fields in a fixed order separated by
-- the unit separator (\31). Much cheaper than converting thousands of tables one field at a time.
local FIELDS = {
  path = { "d", "fill", "stroke", "width", "dash", "opacity" },
  rect = { "x", "y", "w", "h", "r", "fill", "stroke", "width", "dash", "opacity" },
  ellipse = { "cx", "cy", "rx", "ry", "fill", "stroke", "width", "dash", "opacity" },
  text = { "x", "y", "text", "size", "anchor", "baseline", "bold", "italic", "rotate", "fill" },
}
local concat, tostr, SEP = table.concat, tostring, "\31"
local function encode(list, out)
  if type(list) ~= "table" then return end
  for _, p in ipairs(list) do
    local f = FIELDS[p.k]
    if f then
      local row = { p.k }
      for i = 1, #f do local v = p[f[i]]; row[i + 1] = v == nil and "" or tostr(v) end
      out[#out + 1] = concat(row, SEP)
    end
  end
end
function __runEncoded(...)
  local r = __run(...)
  if type(r) ~= "table" then error("script: render must return a table", 0) end
  local items, labels, mags = {}, {}, {}
  encode(r.items, items); encode(r.labels, labels)
  if type(r.magnets) == "table" then for _, m in ipairs(r.magnets) do mags[#mags + 1] = tostr(m.x) .. SEP .. tostr(m.y) end end
  return concat(items, "\n") .. "\30" .. concat(labels, "\n") .. "\30" .. concat(mags, "\n")
end

function __run(src, w, h, props, data, seed, lang)
  local m = copy(math); m.random = rng(seed); m.randomseed = nil
  local env = {
    math = m, string = copy(string), table = copy(table), utf8 = copy(utf8),
    pairs = pairs, ipairs = ipairs, type = type, tostring = tostring, tonumber = tonumber,
    select = select, error = error, pcall = pcall, setmetatable = setmetatable, next = next, assert = assert,
  }
  local chunk, err = load(src, "=script", "t", env)
  if not chunk then error(err, 0) end
  -- the time limit: every 1000 instructions ask the host whether the time is up
  sethook(function() if host_expired() then sethook(); error("timeout: the script ran too long", 0) end end, "", 1000)
  chunk()
  if type(env.render) ~= "function" then sethook(); error("script: render(ctx) is missing", 0) end
  local ctx = {
    w = w, h = h, props = props, data = data, format = format(lang),
    measure = function(text, size) size = size or 1; return host_measure(tostring(text), size), size * FONT * 1.2 end,
  }
  local out = env.render(ctx)
  sethook()
  return out
end
`;

export const SCRIPTS = {
  // isolation: what a script can reach
  probe: String.raw`
function render(ctx)
  local out = {}
  for _, n in ipairs({ "io", "os", "require", "load", "loadstring", "dofile", "loadfile", "debug",
                       "collectgarbage", "getmetatable", "rawget", "rawset", "print", "coroutine", "_G", "__run" }) do
    out[#out + 1] = n .. "=" .. type(_ENV[n])
  end
  out[#out + 1] = "string.dump=" .. type(string.dump)
  out[#out + 1] = "(''):dump=" .. type(("").dump)
  return { items = {}, magnets = {}, probe = table.concat(out, " ") }
end`,

  // measure() called from Lua: widths compared with the JavaScript measure
  measure: String.raw`
function render(ctx)
  local w1 = ctx.measure("Hello", 1)
  local w2, h2 = ctx.measure("Segmento 2026", 0.8)
  return { items = {}, magnets = {}, m = { w1, w2, h2 } }
end`,

  loop: String.raw`
function render(ctx)
  while true do end
end`,

  // a loop that also calls functions (the hook must fire inside them too)
  loopCalls: String.raw`
local function f(x) return math.sin(x) end
function render(ctx)
  local x = 0
  while true do x = x + f(x) end
end`,

  memory: String.raw`
function render(ctx)
  local t, i = {}, 0
  while true do i = i + 1; t[i] = string.rep("x", 1000) .. i end
end`,

  errorLine: String.raw`
function render(ctx)
  local values = ctx.data
  local total = 0
  return values.missing.field
end`,

  // n primitives: half dots, half short paths built with string.format
  many: String.raw`
function render(ctx)
  local items, n = {}, ctx.props.n
  for i = 1, n do
    local x, y = math.random() * ctx.w, math.random() * ctx.h
    if i % 2 == 0 then
      items[i] = { k = "ellipse", cx = x, cy = y, rx = 1.5, ry = 1.5, fill = "series." .. (i % 6 + 1) }
    else
      items[i] = { k = "path", d = string.format("M%.2f %.2fL%.2f %.2f", x, y, x + 6, y + 3), stroke = "series." .. (i % 6 + 1), width = 0.5 }
    end
  end
  return { items = items, magnets = {} }
end`,

  // pure computation, almost nothing returned: the engine's own speed
  compute: String.raw`
function render(ctx)
  local x = 0
  for i = 1, ctx.props.n do x = x + math.sin(i) * math.sqrt(i) end
  return { items = {}, magnets = {}, x = x }
end`,

  // the same n primitives as "many", returned as one compact string (one record per line) instead of tables
  manyFlat: String.raw`
function render(ctx)
  local out, n = {}, ctx.props.n
  for i = 1, n do
    local x, y = math.random() * ctx.w, math.random() * ctx.h
    if i % 2 == 0 then
      out[i] = string.format("e|%.2f|%.2f|1.5|1.5|series.%d", x, y, i % 6 + 1)
    else
      out[i] = string.format("p|M%.2f %.2fL%.2f %.2f|series.%d|0.5", x, y, x + 6, y + 3, i % 6 + 1)
    end
  end
  return { flat = table.concat(out, "\n"), magnets = {} }
end`,

  // a realistic preset: pie / doughnut with outside labels placed with measure()
  pie: String.raw`
shape = { api = 1, name = "Pie chart" }
local function arc(cx, cy, r0, r1, a0, a1)
  local large = (a1 - a0) > math.pi and 1 or 0
  local function p(r, a) return cx + r * math.cos(a), cy + r * math.sin(a) end
  local x0, y0 = p(r1, a0); local x1, y1 = p(r1, a1)
  local d = string.format("M%.2f %.2fA%.2f %.2f 0 %d 1 %.2f %.2f", x0, y0, r1, r1, large, x1, y1)
  if r0 > 0 then
    local x2, y2 = p(r0, a1); local x3, y3 = p(r0, a0)
    d = d .. string.format("L%.2f %.2fA%.2f %.2f 0 %d 0 %.2f %.2fZ", x2, y2, r0, r0, large, x3, y3)
  else
    d = d .. string.format("L%.2f %.2fZ", cx, cy)
  end
  return d
end
function render(ctx)
  local items, labels, total = {}, {}, 0
  for _, row in ipairs(ctx.data) do total = total + row.value end
  local cx, cy = ctx.w / 2, ctx.h / 2
  local r = math.min(ctx.w, ctx.h) / 2 - 40
  local a = math.rad(ctx.props.start or -90)
  for i, row in ipairs(ctx.data) do
    local span = row.value / total * 2 * math.pi
    items[#items + 1] = { k = "path", d = arc(cx, cy, r * (ctx.props.inner or 0), r, a, a + span), fill = "series." .. i, stroke = "fill", width = 1.5 }
    local mid = a + span / 2
    local text = row.label .. " " .. ctx.format(row.value / total * 100, 1) .. "%"
    local tw = ctx.measure(text, 0.85)
    local lx, ly = cx + (r + 12) * math.cos(mid), cy + (r + 12) * math.sin(mid)
    labels[#labels + 1] = { k = "text", x = math.cos(mid) >= 0 and lx or lx - tw, y = ly, text = text, size = 0.85, baseline = "middle", fill = "text" }
    a = a + span
  end
  return { items = items, labels = labels, magnets = { { x = cx, y = 0 }, { x = ctx.w, y = cy }, { x = cx, y = ctx.h }, { x = 0, y = cy } } }
end`,
};

export const PIE_DATA = [
  { label: 'Ricerca', value: 42 }, { label: 'Didattica', value: 23 }, { label: 'Progetti', value: 18 },
  { label: 'Amministrazione', value: 9 }, { label: 'Altro', value: 8 },
];
