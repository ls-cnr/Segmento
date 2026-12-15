/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

// Computed shapes: shapes drawn by a Lua script (docs/ANALISI_COMPUTED_SHAPE.md, docs/FORMATO_OGCLONE.md §16).
//
// A Computed shape is a shape with shape "Computed" and a `computed` recipe { api, preset, presetVersion, source,
// props, data }. The script sees only its inputs (size, props, data, a text measure) and returns vector primitives in
// its own coordinates 0..w × 0..h, labels and magnets. The result is kept in o.computedCache (cache.computed in the
// file) with the hash of the inputs it came from: the shape is drawn from the cache, and the script runs again, in
// the background, only when the inputs change. Colours are roles, resolved when drawing.
//
// The engine is wasmoon (Lua 5.4 in WebAssembly), loaded the first time a script has to run. The prelude below hides
// everything but math, string, table and utf8, and enforces the limits (time with debug.sethook, memory with the
// allocator of wasmoon, number of primitives).
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const now = () => performance.now();

  const API = 1, ENGINE = 'wasmoon-1.16/lua-5.4';
  const LIMITS = { ms: 200, primitives: 20000, memory: 32 * 1024 * 1024, source: 256 * 1024, rows: 10000 };

  /* ---------- the Lua prelude ---------- */
  // Runs once in the full state. Scripts run in an environment of their own, built by __run for every execution.
  // Errors raised by the prelude start with "@" and are translated by the host (see message()).
  const PRELUDE = String.raw`
local load, pairs, ipairs, type, tostring, tonumber, select, error, pcall, setmetatable, next, assert =
      load, pairs, ipairs, type, tostring, tonumber, select, error, pcall, setmetatable, next, assert
local floor, concat = math.floor, table.concat
local host_measure, host_expired, sethook = __measure, __expired, debug.sethook
__measure, __expired = nil, nil
string.dump = nil -- also out of reach through the string metatable: ("").dump
local LINE = 1.2

local function copy(t) local r = {} for k, v in pairs(t) do r[k] = v end return r end

-- the same random numbers in every engine and on every machine (Park–Miller, exact in doubles)
local function rng(seed)
  local s = floor(seed) % 2147483647
  if s <= 0 then s = s + 2147483646 end
  return function(a, b)
    s = (s * 16807) % 2147483647
    local r = (s - 1) / 2147483646
    if a == nil then return r end
    if b == nil then a, b = 1, a end
    return a + floor(r * (b - a + 1))
  end
end

local function formatter(lang)
  return function(n, d)
    local s = string.format("%." .. floor(d or 0) .. "f", tonumber(n) or 0)
    if lang == "it" then s = s:gsub("%.", ",") end
    return s
  end
end

-- ---------- the library every script sees: chart, geom, path (docs/ANALISI_COMPUTED_SHAPE.md §5) ----------
local fmt = string.format
local chart, geom = {}, {}

-- path():move(x, y):line(x, y):curve(x1, y1, x2, y2, x, y):quad(x1, y1, x, y):arc(rx, ry, rot, large, sweep, x, y):close():d()
local Path = {}
Path.__index = Path
local function path() return setmetatable({ n = 0 }, Path) end
local function put(self, s) self.n = self.n + 1; self[self.n] = s; return self end
function Path:move(x, y) return put(self, fmt("M%.3f %.3f", x, y)) end
function Path:line(x, y) return put(self, fmt("L%.3f %.3f", x, y)) end
function Path:curve(a, b, c, d, x, y) return put(self, fmt("C%.3f %.3f %.3f %.3f %.3f %.3f", a, b, c, d, x, y)) end
function Path:quad(a, b, x, y) return put(self, fmt("Q%.3f %.3f %.3f %.3f", a, b, x, y)) end
function Path:arc(rx, ry, rot, large, sweep, x, y) return put(self, fmt("A%.3f %.3f %.3f %d %d %.3f %.3f", rx, ry, rot, large and 1 or 0, sweep and 1 or 0, x, y)) end
function Path:close() return put(self, "Z") end
function Path:d() return concat(self, "", 1, self.n) end

-- minimum and maximum of a column (numbers only), or nil
function chart.extent(rows, col)
  local lo, hi
  for _, r in ipairs(rows) do
    local v = tonumber(r[col])
    if v and v == v then lo = lo and math.min(lo, v) or v; hi = hi and math.max(hi, v) or v end
  end
  return lo, hi
end
-- "nice" ticks (1, 2, 5 × 10^k) covering lo..hi, about n of them; also returns the step
function chart.ticks(lo, hi, n)
  n = math.max(1, floor(tonumber(n) or 5))
  if lo > hi then lo, hi = hi, lo end
  if lo == hi then lo, hi = lo - 1, hi + 1 end
  local span = (hi - lo) / n
  local mag = 10 ^ floor(math.log(span, 10))
  local e = span / mag
  local step = mag * (e >= 7.5 and 10 or e >= 3.5 and 5 or e >= 1.5 and 2 or 1)
  local t, i = {}, math.ceil(lo / step - 1e-9)
  while i * step <= hi + step * 1e-9 and #t < 200 do
    local v = i * step
    t[#t + 1] = math.abs(v) < step * 1e-9 and 0 or v
    i = i + 1
  end
  return t, step
end
-- lo..hi widened to whole ticks: lo, hi, step
function chart.nice(lo, hi, n)
  if lo > hi then lo, hi = hi, lo end
  if lo == hi then lo, hi = lo - 1, hi + 1 end
  local _, step = chart.ticks(lo, hi, n)
  return floor(lo / step + 1e-9) * step, math.ceil(hi / step - 1e-9) * step, step
end
-- the decimals needed to write the multiples of step
function chart.decimals(step)
  local d = 0
  while d < 8 and math.abs(step * 10 ^ d - floor(step * 10 ^ d + 0.5)) > 1e-6 * 10 ^ d do d = d + 1 end
  return d
end
-- a linear scale: d0..d1 → r0..r1 (for a vertical axis pass r0 = bottom, r1 = top: y grows downwards)
function chart.scale(d0, d1, r0, r1)
  local k = d1 == d0 and 0 or (r1 - r0) / (d1 - d0)
  return function(v) return r0 + (v - d0) * k end
end
-- n bands over r0..r1 with a gap (0..1): band(i) → start, width; also the step
function chart.band(n, r0, r1, gap)
  gap = math.max(0, math.min(0.95, tonumber(gap) or 0.2))
  local step = (r1 - r0) / math.max(1, n)
  local w = step * (1 - gap)
  return function(i) return r0 + (i - 1) * step + (step - w) / 2, w end, step
end
-- the path of a slice (r0 = 0) or of a ring sector, angles in radians
function chart.arc(cx, cy, r0, r1, a0, a1)
  local function p(r, a) return cx + r * math.cos(a), cy + r * math.sin(a) end
  if a1 - a0 >= 2 * math.pi - 1e-9 then
    local d = fmt("M%.3f %.3fA%.3f %.3f 0 1 1 %.3f %.3fA%.3f %.3f 0 1 1 %.3f %.3fZ", cx + r1, cy, r1, r1, cx - r1, cy, r1, r1, cx + r1, cy)
    if r0 > 0 then d = d .. fmt("M%.3f %.3fA%.3f %.3f 0 1 0 %.3f %.3fA%.3f %.3f 0 1 0 %.3f %.3fZ", cx + r0, cy, r0, r0, cx - r0, cy, r0, r0, cx + r0, cy) end
    return d
  end
  local large = (a1 - a0) > math.pi and 1 or 0
  local x0, y0 = p(r1, a0); local x1, y1 = p(r1, a1)
  local d = fmt("M%.3f %.3fA%.3f %.3f 0 %d 1 %.3f %.3f", x0, y0, r1, r1, large, x1, y1)
  if r0 > 0 then
    local x2, y2 = p(r0, a1); local x3, y3 = p(r0, a0)
    return d .. fmt("L%.3f %.3fA%.3f %.3f 0 %d 0 %.3f %.3fZ", x2, y2, r0, r0, large, x3, y3)
  end
  return d .. fmt("L%.3f %.3fZ", cx, cy)
end
-- a smooth path through points {x1, y1, x2, y2, …} (Catmull-Rom as cubic curves), or straight when smooth is false
function chart.line(pts, smooth, p)
  p = p or path()
  local n = #pts // 2
  if n == 0 then return p end
  p:move(pts[1], pts[2])
  for i = 2, n do
    local x, y = pts[2 * i - 1], pts[2 * i]
    if smooth and n > 2 then
      local x0, y0 = pts[2 * i - 3], pts[2 * i - 2]
      local xa, ya = pts[math.max(1, 2 * i - 5)], pts[math.max(2, 2 * i - 4)]
      local xb, yb = pts[math.min(2 * n - 1, 2 * i + 1)], pts[math.min(2 * n, 2 * i + 2)]
      p:curve(x0 + (x - xa) / 6, y0 + (y - ya) / 6, x - (xb - x0) / 6, y - (yb - y0) / 6, x, y)
    else p:line(x, y) end
  end
  return p
end
-- An axis along one side of the plot box {x0, y0, x1, y1}: line, ticks, labels and, with grid, grid lines.
-- side: "left" (values up the left side) or "bottom". s: the scale. dec: decimals of the labels.
function chart.axis(out, ctx, box, side, s, ticks, dec, grid, size)
  local items, labels = out.items, out.labels
  size = size or 0.8
  for _, v in ipairs(ticks) do
    local q = s(v)
    if side == "left" then
      if grid then items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fH%.3f", box.x0, q, box.x1), stroke = "muted", width = 0.5 } end
      items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fH%.3f", box.x0 - 4, q, box.x0), stroke = "axis", width = 1 }
      labels[#labels + 1] = { k = "text", x = box.x0 - 6, y = q, text = ctx.format(v, dec), size = size, anchor = "end", baseline = "middle", fill = "text" }
    else
      if grid then items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fV%.3f", q, box.y0, box.y1), stroke = "muted", width = 0.5 } end
      items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fV%.3f", q, box.y1, box.y1 + 4), stroke = "axis", width = 1 }
      labels[#labels + 1] = { k = "text", x = q, y = box.y1 + 6, text = ctx.format(v, dec), size = size, anchor = "middle", baseline = "top", fill = "text" }
    end
  end
  if side == "left" then items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fV%.3f", box.x0, box.y0, box.y1), stroke = "axis", width = 1 }
  else items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fH%.3f", box.x0, box.y1, box.x1), stroke = "axis", width = 1 } end
end
-- The grid lines alone, at the ticks: "left" draws horizontal lines (values up the left side), "bottom" vertical ones.
function chart.grid(out, box, side, s, ticks)
  local items = out.items
  for _, v in ipairs(ticks) do
    local q = s(v)
    if side == "left" then items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fH%.3f", box.x0, q, box.x1), stroke = "muted", width = 0.5 }
    else items[#items + 1] = { k = "path", d = fmt("M%.3f %.3fV%.3f", q, box.y0, box.y1), stroke = "muted", width = 0.5 } end
  end
end
-- the widest label of some numbers
function chart.labelWidth(ctx, ticks, dec, size)
  local w = 0
  for _, v in ipairs(ticks) do w = math.max(w, (ctx.measure(ctx.format(v, dec), size or 0.8))) end
  return w
end
-- A legend in a row (wrapping) from x, y within width: swatches in the series colours. Returns its height.
function chart.legend(out, ctx, names, x, y, width, size)
  size = size or 0.8
  local _, lh = ctx.measure("Mg", size)
  local sw, cx, cy = lh * 0.7, x, y
  for i, name in ipairs(names) do
    local tw = ctx.measure(name, size)
    if cx > x and cx + sw + 4 + tw > x + width then cx = x; cy = cy + lh + 2 end
    out.items[#out.items + 1] = { k = "rect", x = cx, y = cy + (lh - sw) / 2, w = sw, h = sw, r = 1.5, fill = "series." .. i }
    out.labels[#out.labels + 1] = { k = "text", x = cx + sw + 4, y = cy + lh / 2, text = name, size = size, anchor = "start", baseline = "middle", fill = "text" }
    cx = cx + sw + 4 + tw + 12
  end
  return cy - y + lh
end

-- formulas of x: chart.formula("sin(x) * exp(-x / 5)") → function(x) or nil, message. The text sees only the
-- functions of math (also without the prefix) and pi, e; the only use of load allowed to scripts.
local MATHFN = {}
for k, v in pairs(math) do if k ~= "random" and k ~= "randomseed" then MATHFN[k] = v end end
MATHFN.e = math.exp(1); MATHFN.ln = math.log
function chart.formula(text)
  if type(text) ~= "string" or text:match("^%s*$") then return nil, "empty formula" end
  if #text > 1000 then return nil, "formula too long" end
  local env = copy(MATHFN); env.math = copy(MATHFN)
  local f, err = load("return function(x) return (" .. text .. ") end", "=formula", "t", env)
  if not f then return nil, (tostring(err):gsub("^formula:%d+: ", "")) end
  local ok, fn = pcall(f)
  if not ok or type(fn) ~= "function" then return nil, tostring(fn) end
  return fn
end

-- regular polygons and stars as flat point lists {x1, y1, …}; rot in degrees, 0 = a vertex at the top
function geom.polygon(n, cx, cy, r, rot)
  local pts = {}
  for i = 0, n - 1 do
    local a = math.rad((rot or 0) - 90) + i * 2 * math.pi / n
    pts[#pts + 1] = cx + r * math.cos(a); pts[#pts + 1] = cy + r * math.sin(a)
  end
  return pts
end
function geom.star(n, cx, cy, r, inner, rot)
  local pts = {}
  for i = 0, 2 * n - 1 do
    local a = math.rad((rot or 0) - 90) + i * math.pi / n
    local rr = i % 2 == 0 and r or r * (inner or 0.5)
    pts[#pts + 1] = cx + rr * math.cos(a); pts[#pts + 1] = cy + rr * math.sin(a)
  end
  return pts
end
local CHART, GEOM = chart, geom

-- A fresh environment with the script loaded and its top level run (which declares shape and render).
local function loaded(src, seed)
  local m = copy(math); m.random = rng(seed); m.randomseed = nil
  local env = {
    math = m, string = copy(string), table = copy(table), utf8 = copy(utf8),
    pairs = pairs, ipairs = ipairs, type = type, tostring = tostring, tonumber = tonumber,
    select = select, error = error, pcall = pcall, setmetatable = setmetatable, next = next, assert = assert,
    chart = copy(CHART), geom = copy(GEOM), path = path,
  }
  local chunk, err = load(src, "=script", "t", env)
  if not chunk then error(err, 0) end
  sethook(function() if host_expired() then sethook(); error("@timeout", 0) end end, "", 1000)
  chunk()
  return env
end

-- The properties a script declares in shape.props: a list of { name = …, type = …, … } (in the order shown) or a
-- table name → { type = …, … } (shown by name). Types: number, integer, angle, boolean, enum, color, text.
local function propList(shape)
  local list, p = {}, type(shape) == "table" and shape.props
  if type(p) ~= "table" then return list end
  if #p > 0 then
    for _, d in ipairs(p) do if type(d) == "table" and type(d.name) == "string" then list[#list + 1] = d end end
  else
    local names = {}
    for k, d in pairs(p) do if type(k) == "string" and type(d) == "table" then names[#names + 1] = k end end
    table.sort(names)
    for _, k in ipairs(names) do local d = copy(p[k]); d.name = k; list[#list + 1] = d end
  end
  return list
end
-- A value made valid for its declaration, or nil.
local function valid(d, v)
  local t = d.type or "number"
  if t == "number" or t == "integer" or t == "angle" then
    v = tonumber(v); if v == nil or v ~= v then return nil end
    if t == "integer" then v = floor(v + 0.5) end
    if tonumber(d.min) and v < tonumber(d.min) then v = tonumber(d.min) end
    if tonumber(d.max) and v > tonumber(d.max) then v = tonumber(d.max) end
    return v
  elseif t == "boolean" then
    if type(v) == "boolean" then return v end -- (not "and v or nil": false would become nil)
    return nil
  elseif t == "enum" then
    if type(d.values) == "table" then for _, x in ipairs(d.values) do if x == v then return v end end end
    return nil
  elseif t == "color" then
    return type(v) == "string" and (v:match("^#%x%x%x%x%x%x$") or v:match("^%a[%w%.]*$")) and v or nil
  end
  if type(v) == "string" then return v elseif type(v) == "number" then return tostring(v) end
  return nil
end
local function withDefaults(shape, props)
  local out = copy(props)
  for _, d in ipairs(propList(shape)) do
    local v = valid(d, props[d.name])
    if v == nil then v = valid(d, d.default) end
    out[d.name] = v
  end
  return out
end

local function run(src, w, h, props, data, seed, lang, columns)
  local env = loaded(src, seed)
  if type(env.render) ~= "function" then sethook(); error("@norender", 0) end
  props = withDefaults(env.shape, props)
  -- a numeric property named seed chooses the random numbers, its default included (not only once it is edited)
  if type(props.seed) == "number" and type(env.math) == "table" then env.math.random = rng(props.seed) end
  local ctx = {
    w = w, h = h, props = props, data = data, columns = columns, lang = lang, format = formatter(lang),
    measure = function(text, size) size = tonumber(size) or 1; return host_measure(tostring(text), size), size * __FONT * LINE end,
  }
  local out = env.render(ctx)
  sethook()
  return out
end

-- The result travels to JavaScript as one string (converting thousands of tables one field at a time is slow):
-- items, labels and magnets separated by \30, one primitive per line, fields in a fixed order separated by \31.
local FIELDS = {
  path = { "d", "fill", "stroke", "width", "dash", "opacity" },
  rect = { "x", "y", "w", "h", "r", "fill", "stroke", "width", "dash", "opacity" },
  ellipse = { "cx", "cy", "rx", "ry", "fill", "stroke", "width", "dash", "opacity" },
  polyline = { "points", "closed", "fill", "stroke", "width", "dash", "opacity" },
  text = { "x", "y", "text", "size", "anchor", "baseline", "bold", "italic", "rotate", "fill", "opacity" },
}
local SEP, MAX = "\31", 0
local function encode(list, out, count)
  if type(list) ~= "table" then return count end
  for _, p in ipairs(list) do
    local f = type(p) == "table" and FIELDS[p.k]
    if f then
      count = count + 1
      if count > MAX then error("@toomany", 0) end
      local row = { p.k }
      for i = 1, #f do
        local v = p[f[i]]
        if type(v) == "table" then v = concat(v, " ") end
        row[i + 1] = v == nil and "" or tostring(v):gsub("[\30\31\n]", " ")
      end
      out[#out + 1] = concat(row, SEP)
    end
  end
  return count
end
-- JSON for the schema (strings, numbers, booleans, lists and tables with string keys; functions are left out).
local function json(v)
  local t = type(v)
  if t == "string" then return '"' .. (v:gsub('[%c"\\]', function(c) return string.format("\\u%04x", c:byte()) end)) .. '"' end
  if t == "number" then if v ~= v or v == math.huge or v == -math.huge then return "null" end return string.format("%.17g", v) end
  if t == "boolean" then return tostring(v) end
  if t == "table" then
    local o = {}
    if #v > 0 or next(v) == nil then for i, x in ipairs(v) do o[i] = json(x) end return "[" .. concat(o, ",") .. "]" end
    for k, x in pairs(v) do if type(k) == "string" and type(x) ~= "function" then o[#o + 1] = json(k) .. ":" .. json(x) end end
    return "{" .. concat(o, ",") .. "}"
  end
  return "null"
end
-- The rules in Lua of a domain profile (check:, docs/PROFILO_LINGUAGGIO.md §6.6): the chunk defines check(graph), which
-- returns a list of problems. The graph is a copy: changing it changes nothing in the diagram.
function __check(src, graph)
  local env = loaded(src, 1)
  if type(env.check) ~= "function" then sethook(); error("@nocheck", 0) end
  local by = {}
  for _, n in ipairs(graph.nodes or {}) do by[n.id] = n end
  for _, e in ipairs(graph.edges or {}) do by[e.id] = e end
  graph.byId = by
  local ok, r = pcall(env.check, graph)
  sethook()
  if not ok then error(r, 0) end
  if r == nil then return "[]" end
  if type(r) ~= "table" then error("@notable", 0) end
  local out = {}
  for _, p in ipairs(r) do
    if type(p) == "string" then out[#out + 1] = { message = p, severity = "error", ids = {} }
    elseif type(p) == "table" then
      local ids = {}
      if type(p.ids) == "table" then for _, i in ipairs(p.ids) do if type(i) == "string" then ids[#ids + 1] = i end end end
      if type(p.id) == "string" then ids[#ids + 1] = p.id end
      out[#out + 1] = { message = tostring(p.message or "?"), severity = p.severity == "warning" and "warning" or "error", ids = ids }
    end
    if #out >= 500 then break end
  end
  return json(out)
end
-- What the script declares: its name, its properties, the columns of its data.
function __schema(src)
  local env = loaded(src, 1)
  sethook()
  local s, out = env.shape, {}
  out.props = propList(s)
  if type(s) == "table" then
    if type(s.name) == "string" or type(s.name) == "table" then out.name = s.name end
    if type(s.data) == "table" and type(s.data.columns) == "table" then out.columns = s.data.columns end
    -- more columns of this type may follow the declared ones (several series)
    if type(s.data) == "table" and (s.data.extra == "number" or s.data.extra == "text") then out.extra = s.data.extra end
  end
  return json(out)
end

function __run(src, w, h, props, data, seed, lang, font, max, columns)
  __FONT, MAX = font, max
  local r = run(src, w, h, props, data, seed, lang, columns)
  if type(r) ~= "table" then error("@notable", 0) end
  local items, labels, mags = {}, {}, {}
  local n = encode(r.items, items, 0)
  encode(r.labels, labels, n)
  if type(r.magnets) == "table" then
    for _, m in ipairs(r.magnets) do
      if type(m) == "table" and tonumber(m.x) and tonumber(m.y) then mags[#mags + 1] = tostring(m.x) .. SEP .. tostring(m.y) end
    end
  end
  return concat(items, "\n") .. "\30" .. concat(labels, "\n") .. "\30" .. concat(mags, "\n")
end
`;

  const FIELDS = {
    path: ['d', 'fill', 'stroke', 'width', 'dash', 'opacity'],
    rect: ['x', 'y', 'w', 'h', 'r', 'fill', 'stroke', 'width', 'dash', 'opacity'],
    ellipse: ['cx', 'cy', 'rx', 'ry', 'fill', 'stroke', 'width', 'dash', 'opacity'],
    polyline: ['points', 'closed', 'fill', 'stroke', 'width', 'dash', 'opacity'],
    text: ['x', 'y', 'text', 'size', 'anchor', 'baseline', 'bold', 'italic', 'rotate', 'fill', 'opacity'],
  };
  const NUM = new Set(['x', 'y', 'w', 'h', 'r', 'cx', 'cy', 'rx', 'ry', 'width', 'opacity', 'size', 'rotate']);
  function decode(all) {
    const [items = '', labels = '', mags = ''] = String(all).split('\x1e');
    const list = (s) => !s ? [] : s.split('\n').map(line => {
      const v = line.split('\x1f'), k = v[0], f = FIELDS[k], p = { k };
      if (!f) return null;
      for (let i = 0; i < f.length; i++) {
        const x = v[i + 1];
        if (x === '' || x === undefined) continue;
        p[f[i]] = NUM.has(f[i]) ? +x : x === 'true' ? true : x === 'false' ? false : x;
      }
      return p;
    }).filter(Boolean);
    return { items: list(items), labels: list(labels), magnets: !mags ? [] : mags.split('\n').map(l => { const [x, y] = l.split('\x1f'); return { x: +x, y: +y }; }) };
  }

  /* ---------- presets: js/computed-presets.js ---------- */
  const { PRESETS, starter, template } = window.ComputedPresets;

  /* ---------- the inputs and their hash ---------- */
  // cyrb53: a fast 53-bit string hash (public domain, bryc). Enough to tell whether the inputs changed.
  function cyrb53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }
  const canonical = (v) => v === null || typeof v !== 'object' ? JSON.stringify(v) ?? 'null'
    : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
    : '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  const fontOf = (o) => ({ family: o.font?.family || 'Helvetica', size: +o.font?.size || 12, bold: !!o.font?.bold, italic: !!o.font?.italic });
  const lang = () => (window.I18n && I18n.lang) || 'en';
  const round = (v) => Math.round(v * 1000) / 1000;
  function inputs(o) {
    const c = o.computed || {};
    return [API, c.preset || null, c.preset ? (c.presetVersion || 1) : null, c.preset ? null : (c.source || ''), c.props || {}, c.data || {}, round(o.w), round(o.h), fontOf(o), lang()];
  }
  const hashOf = (o) => cyrb53(canonical(inputs(o))).toString(36);
  const isComputed = (o) => !!o && o.type === 'shape' && o.shape === 'Computed' && !!o.computed;
  const sourceOf = (c) => c.preset ? PRESETS[c.preset]?.source : c.source;

  /* ---------- the engine ---------- */
  const base = () => new URL('js/vendor/', document.baseURI).href;
  let enginePromise = null, deadline = Infinity, font = fontOf({});
  function loadScript(file, global) {
    if (window[global]) return Promise.resolve(window[global]);
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = base() + file;
      s.onload = () => window[global] ? res(window[global]) : rej(new Error(tr('computed.err.engine')));
      s.onerror = () => rej(new Error(tr('computed.err.engine')));
      document.head.append(s);
    });
  }
  // Where the engine's WebAssembly comes from. Over http(s) (and tauri://) the file itself; in a page opened as
  // file://, browsers refuse to read it, so the same bytes come from a script (glue.wasm.js) through a blob: URL.
  async function wasmURL() {
    if (location.protocol !== 'file:') return base() + 'wasmoon/glue.wasm';
    await loadScript('wasmoon/glue.wasm.js', 'WASMOON_GLUE_WASM');
    const bytes = Uint8Array.from(atob(window.WASMOON_GLUE_WASM), c => c.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));
  }
  function engine() {
    if (!enginePromise) enginePromise = (async () => {
      const wasmoon = await loadScript('wasmoon/wasmoon.js', 'wasmoon');
      const factory = new wasmoon.LuaFactory(await wasmURL());
      const e = await factory.createEngine({ openStandardLibs: true, injectObjects: false, enableProxy: false, traceAllocations: true });
      e.global.set('__measure', (t, s) => window.Render ? Render.measureText(String(t), { ...font, size: font.size * (+s || 1) }).width : String(t).length * font.size * 0.55 * (+s || 1));
      e.global.set('__expired', () => now() > deadline);
      e.doStringSync(PRELUDE);
      return { e, run: e.global.get('__run'), schema: e.global.get('__schema'), check: e.global.get('__check') };
    })().catch((err) => { enginePromise = null; throw err; });
    return enginePromise;
  }
  // The host's words for the prelude's errors; Lua's own messages (with the line) stay as they are.
  function message(err) {
    const m = String(err && err.message || err || '');
    if (m.includes('@timeout')) return tr('computed.err.timeout', { ms: LIMITS.ms });
    if (m.includes('@norender')) return tr('computed.err.noRender');
    if (m.includes('@nocheck')) return tr('profile.lua.noCheck');
    if (m.includes('@notable')) return tr('computed.err.notTable');
    if (m.includes('@toomany')) return tr('computed.err.tooMany', { n: LIMITS.primitives });
    if (/not enough memory/i.test(m)) return tr('computed.err.memory', { mb: LIMITS.memory / 1048576 });
    if (/^Aborted\(|failed to asynchronously prepare wasm|WebAssembly/i.test(m)) return tr('computed.err.engine'); // the engine did not load
    return m.replace(/^Error:\s*/, '');
  }
  // Values for Lua: wasmoon does not take null, so an empty cell or property is simply missing (nil in the script).
  const plain = (v) => v === null || v === undefined ? undefined : Array.isArray(v) ? v.map(x => plain(x) ?? false)
    : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]).filter(([, x]) => x !== undefined)) : v;
  // The columns in order, for scripts that read every number column (several series).
  const columnsOf = (data) => (Array.isArray(data?.columns) ? data.columns : []).filter(c => c && typeof c.name === 'string').map(c => ({ name: c.name, type: c.type === 'number' ? 'number' : 'text' }));
  const rowsOf = (data) => {
    const cols = Array.isArray(data?.columns) ? data.columns.map(c => String(c && c.name || '')) : [];
    return (Array.isArray(data?.rows) ? data.rows : []).map(r => plain(Object.fromEntries(cols.map((n, i) => [n, Array.isArray(r) ? r[i] : undefined]))));
  };
  // One execution: { result } or { error }.
  async function execute(o) {
    const c = o.computed, src = sourceOf(c);
    if (typeof src !== 'string') return { error: tr('computed.err.noPreset', { preset: c.preset }) };
    if (src.length > LIMITS.source) return { error: tr('computed.err.tooLong', { kb: LIMITS.source / 1024 }) };
    if ((c.data?.rows?.length || 0) > LIMITS.rows) return { error: tr('computed.err.tooManyRows', { n: LIMITS.rows }) };
    let eng;
    try { eng = await engine(); } catch (err) { return { error: tr('computed.err.engine') }; }
    const g = eng.e.global, seed = Number.isFinite(+c.props?.seed) ? +c.props.seed : (cyrb53(String(o.id)) % 2147483646) + 1;
    font = fontOf(o);
    deadline = now() + LIMITS.ms;
    g.setMemoryMax(g.getMemoryUsed() + LIMITS.memory);
    try {
      const out = eng.run(src, round(o.w), round(o.h), plain(c.props || {}), rowsOf(c.data), seed, lang(), font.size, LIMITS.primitives, columnsOf(c.data));
      return { result: decode(out) };
    } catch (err) {
      return { error: message(err) };
    } finally {
      deadline = Infinity; g.setMemoryMax(undefined);
    }
  }

  // The rules in Lua of a domain profile: { problems: [{ message, severity, ids }] } or { error }. Same limits as a
  // Computed shape (time, memory, nothing outside math, string, table and utf8).
  async function checkProfile(src, graph) {
    if (typeof src !== 'string' || !src.trim()) return { problems: [] };
    if (src.length > LIMITS.source) return { error: tr('computed.err.tooLong', { kb: LIMITS.source / 1024 }) };
    let eng;
    try { eng = await engine(); } catch (err) { return { error: tr('computed.err.engine') }; }
    const g = eng.e.global;
    deadline = now() + LIMITS.ms;
    g.setMemoryMax(g.getMemoryUsed() + LIMITS.memory);
    try {
      const out = JSON.parse(eng.check(src, plain(graph)));
      return { problems: Array.isArray(out) ? out : [] };
    } catch (err) {
      return { error: message(err) };
    } finally {
      deadline = Infinity; g.setMemoryMax(undefined);
    }
  }

  /* ---------- the schema: properties and data columns a script declares ---------- */
  const schemas = new Map(), schemaWait = new Map(); // key of the source → schema / promise
  const srcKey = (src) => cyrb53(String(src)).toString(36);
  const SCHEMA_TYPES = ['number', 'integer', 'angle', 'boolean', 'enum', 'color', 'text'];
  function normSchema(raw) {
    const props = (Array.isArray(raw?.props) ? raw.props : []).filter(d => d && typeof d.name === 'string' && d.name)
      .map(d => ({ ...d, type: SCHEMA_TYPES.includes(d.type) ? d.type : 'number' }));
    const columns = (Array.isArray(raw?.columns) ? raw.columns : []).filter(c => c && typeof c.name === 'string' && c.name)
      .map(c => ({ name: c.name, type: ['text', 'number', 'date', 'color'].includes(c.type) ? c.type : 'text' }));
    return { name: raw?.name ?? null, props, columns, extra: ['number', 'text'].includes(raw?.extra) ? raw.extra : null };
  }
  // The schema of a source, read by running the script's top level (with the same limits as a drawing).
  function schemaFor(src) {
    if (typeof src !== 'string') return Promise.resolve({ name: null, props: [], columns: [], error: null });
    const k = srcKey(src);
    if (schemas.has(k)) return Promise.resolve(schemas.get(k));
    if (schemaWait.has(k)) return schemaWait.get(k);
    const pr = (async () => {
      let res = null;
      if (src.length > LIMITS.source) res = { name: null, props: [], columns: [], error: tr('computed.err.tooLong', { kb: LIMITS.source / 1024 }) };
      let eng = null;
      if (!res) try { eng = await engine(); } catch (err) { res = { name: null, props: [], columns: [], error: tr('computed.err.engine') }; }
      if (!res) {
        const g = eng.e.global;
        deadline = now() + LIMITS.ms; g.setMemoryMax(g.getMemoryUsed() + LIMITS.memory);
        try { res = { ...normSchema(JSON.parse(eng.schema(src))), error: null }; }
        catch (err) { res = { name: null, props: [], columns: [], error: message(err) }; }
        finally { deadline = Infinity; g.setMemoryMax(undefined); }
      }
      schemas.set(k, res); schemaWait.delete(k);
      if (schemas.size > 200) schemas.delete(schemas.keys().next().value);
      return res;
    })();
    schemaWait.set(k, pr);
    return pr;
  }
  // The schema of a shape now, or null while it is being read (the inspector is drawn again when it is ready).
  function schema(o) {
    const src = sourceOf(o.computed || {});
    if (typeof src !== 'string') return { name: null, props: [], columns: [], error: tr('computed.err.noPreset', { preset: o.computed?.preset }) };
    const k = srcKey(src);
    if (schemas.has(k)) return schemas.get(k);
    schemaFor(src).then(() => redraw());
    return null;
  }
  // A value made valid for its declaration (the same rules as the prelude), or undefined.
  function validValue(d, v) {
    const t = d.type;
    if (t === 'number' || t === 'integer' || t === 'angle') {
      if (v === null || v === '' || v === undefined || typeof v === 'boolean') return undefined;
      v = +v; if (!Number.isFinite(v)) return undefined;
      if (t === 'integer') v = Math.round(v);
      if (Number.isFinite(+d.min) && v < +d.min) v = +d.min;
      if (Number.isFinite(+d.max) && v > +d.max) v = +d.max;
      return v;
    }
    if (t === 'boolean') return typeof v === 'boolean' ? v : undefined;
    if (t === 'enum') return Array.isArray(d.values) && d.values.includes(v) ? v : undefined;
    if (t === 'color') return typeof v === 'string' && (/^#[0-9a-f]{6}$/i.test(v) || /^[a-z][\w.]*$/i.test(v)) ? v : undefined;
    return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;
  }
  const propValue = (o, d) => { const v = validValue(d, o.computed?.props?.[d.name]); return v !== undefined ? v : validValue(d, d.default); };
  // Words: a preset's come from the language tables; a script's own may be a string or { en = …, it = … }.
  const localText = (v) => typeof v === 'string' ? v : v && typeof v === 'object' ? String(v[lang()] ?? v.en ?? Object.values(v)[0] ?? '') : '';
  function propLabel(o, d) {
    const pre = o.computed?.preset, k = `computed.prop.${pre}.${d.name}`;
    return pre && I18n.has(k) ? tr(k) : localText(d.label) || d.name;
  }
  function valueLabel(o, d, v, i) {
    const pre = o.computed?.preset, k = `computed.prop.${pre}.${d.name}.${v}`;
    return pre && I18n.has(k) ? tr(k) : localText(Array.isArray(d.labels) ? d.labels[i] : null) || String(v);
  }
  function columnLabel(o, c) {
    const pre = o.computed?.preset, k = `computed.col.${pre}.${c.name}`;
    return pre && I18n.has(k) ? tr(k) : c.name;
  }

  /* ---------- results, queue ---------- */
  const memo = new Map(), errors = new Map(), queued = new Map(); // hash → result / message / object
  const MEMO_MAX = 300;
  const remember = (h, r) => { memo.delete(h); memo.set(h, r); if (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value); };
  let running = null, frame = 0;
  const redraw = () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; if (window.App && App.doc) App.render(); if (window.ModernUI?.ready) ModernUI.inspector(); }); };
  function schedule(o, h) {
    if (queued.has(h) || errors.has(h)) return;
    queued.set(h, o);
    if (!running) running = pump();
  }
  async function pump() {
    try {
      while (queued.size) {
        const [h, o] = queued.entries().next().value;
        const r = hashOf(o) === h ? await execute(o) : null; // inputs changed meanwhile: the next drawing asks again
        queued.delete(h);
        if (!r) continue;
        if (r.error) { errors.set(h, r.error); redraw(); continue; }
        const res = { hash: h, engine: ENGINE, w: round(o.w), h: round(o.h), ...r.result };
        remember(h, res);
        if (hashOf(o) === h) o.computedCache = res;
        redraw();
      }
    } finally { running = null; }
  }
  // What to draw for o now. Asks for a new execution when the cache does not match the inputs.
  // opts.preview: a small copy (sidebar, stencil tile): draws what there is, never runs the script.
  function view(o, opts = {}) {
    const h = hashOf(o);
    let cache = o.computedCache && typeof o.computedCache === 'object' ? o.computedCache : null;
    if (!cache || cache.hash !== h) {
      const m = memo.get(h);
      if (m) { if (!opts.preview) o.computedCache = m; cache = m; }
      else if (!opts.preview) schedule(o, h);
    }
    const fresh = !!cache && cache.hash === h;
    return { cache, fresh, error: fresh ? null : errors.get(h) || null, pending: !fresh && queued.has(h) };
  }
  // Brings every Computed shape of a document up to date (before saving or exporting).
  async function refresh(doc) {
    const list = [];
    for (const c of doc?.canvases || []) for (const l of c.layers || []) for (const o of l.objects || []) if (isComputed(o)) list.push(o);
    for (const o of list) view(o);
    while (running) await running;
    for (const o of list) view(o);
  }
  const settle = async () => { while (running) await running; };

  /* ---------- drawing ---------- */
  const SERIES = ['#007aff', '#ff9500', '#34c759', '#af52de', '#ff2d55', '#00c7be', '#ffcc00', '#5856d6', '#a2845e', '#ff3b30'];
  // The series colours: the document palette (Stili) without greys, or the built-in set.
  function series() {
    let cols = [];
    try { cols = (window.StyleKit && StyleKit.colorsFor ? StyleKit.colorsFor('fill') : []) || []; } catch (e) { cols = []; }
    const sat = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0; const n = parseInt(m[1], 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
    const out = cols.filter(c => sat(c) > 0.25);
    return out.length >= 3 ? out : SERIES;
  }
  const mix = (a, b, t) => {
    const p = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  function roles(o) {
    const fill = o.fill && o.fill.type !== 'none' ? o.fill.color : 'none';
    const stroke = o.stroke && o.stroke.type !== 'none' ? o.stroke.color : 'none';
    const text = o.font?.color || '#000000';
    return { fill, stroke, text, muted: mix(text, '#ffffff', 0.6), axis: mix(text, '#ffffff', 0.25), none: 'none', series: series() };
  }
  const color = (R, v, def) => {
    if (v === undefined || v === null || v === '') v = def;
    v = String(v);
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return v;
    if (v.startsWith('series.')) { const n = parseInt(v.slice(7), 10); return R.series[((n > 0 ? n : 1) - 1) % R.series.length]; }
    return R[v] !== undefined ? R[v] : 'none';
  };
  const num = (v) => Number.isFinite(+v) ? +(+v).toFixed(3) : 0;
  function prim(p, R, f) {
    const paint = (dfill, dstroke) => {
      const st = color(R, p.stroke, dstroke);
      return `fill="${color(R, p.fill, dfill)}" stroke="${st}"${st !== 'none' ? ` stroke-width="${num(p.width ?? 1)}"` : ''}${p.dash ? ` stroke-dasharray="${esc(p.dash)}"` : ''}${p.opacity !== undefined ? ` opacity="${num(p.opacity)}"` : ''}`;
    };
    switch (p.k) {
      case 'path': return p.d ? `<path d="${esc(p.d)}" ${paint('none', 'none')}/>` : '';
      case 'rect': return `<rect x="${num(p.x)}" y="${num(p.y)}" width="${Math.max(0, num(p.w))}" height="${Math.max(0, num(p.h))}"${p.r ? ` rx="${num(p.r)}"` : ''} ${paint('none', 'none')}/>`;
      case 'ellipse': return `<ellipse cx="${num(p.cx)}" cy="${num(p.cy)}" rx="${Math.max(0, num(p.rx))}" ry="${Math.max(0, num(p.ry))}" ${paint('none', 'none')}/>`;
      case 'polyline': {
        const pts = String(p.points || '').trim().split(/[\s,]+/).map(Number);
        const pairs = []; for (let i = 0; i + 1 < pts.length; i += 2) pairs.push(`${num(pts[i])},${num(pts[i + 1])}`);
        return pairs.length > 1 ? `<${p.closed ? 'polygon' : 'polyline'} points="${pairs.join(' ')}" ${paint('none', 'stroke')}/>` : '';
      }
      case 'text': {
        const size = f.size * (Number.isFinite(+p.size) && +p.size > 0 ? +p.size : 1);
        // alphabetic baseline everywhere (the exporters read it as it is): the other baselines become an offset
        const dy = { top: 0.8, middle: 0.35, bottom: -0.22 }[p.baseline] ?? 0;
        const x = num(p.x), y = num(+p.y + dy * size);
        const anchor = ['middle', 'end'].includes(p.anchor) ? p.anchor : 'start';
        const bold = p.bold === undefined ? f.bold : !!p.bold, italic = p.italic === undefined ? f.italic : !!p.italic;
        return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${esc(f.family)}, Helvetica, Arial, sans-serif" font-size="${num(size)}" font-weight="${bold ? 700 : 400}" font-style="${italic ? 'italic' : 'normal'}" fill="${color(R, p.fill, 'text')}"${p.opacity !== undefined ? ` opacity="${num(p.opacity)}"` : ''}${p.rotate ? ` transform="rotate(${num(p.rotate)} ${x} ${num(p.y)})"` : ''}>${esc(p.text ?? '')}</text>`;
      }
      default: return '';
    }
  }
  // The primitives of a result as SVG, in the shape's own coordinates, with the colours of its style.
  function body(o, c) {
    const R = roles(o), f = fontOf(o);
    return (c.items || []).map(p => prim(p, R, f)).join('') + (c.labels || []).map(p => prim(p, R, f)).join('');
  }
  // The SVG of a Computed shape: the same frame as the other shapes (group, transform, hit area), then the cached
  // primitives, stretched while the shape is resized and the new result is on its way.
  const PREVIEWS = ['sw', 'ss', 'tr', 'st'];
  const STAR_ICON = '<svg viewBox="0 0 54 40"><path d="M27 4L30.8 15.2L42.2 15.2L33 22.1L36.4 33.3L27 26.5L17.6 33.3L21 22.1L11.8 15.2L23.2 15.2Z" fill="#ffd60a" stroke="#1d1d1f" stroke-width="1"/></svg>';
  function svg(o, ctx = {}) {
    const preview = PREVIEWS.includes(ctx.pfx);
    const icon = o.computed?.preset ? PRESETS[o.computed.preset]?.icon : STAR_ICON;
    if (preview && !o.computedCache && icon) // a stencil tile before the first run: the preset's icon
      return `<g transform="translate(${o.x} ${o.y}) scale(${o.w / 54} ${o.h / 40})">${icon.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
    const v = view(o, { preview }), c = v.cache, f = fontOf(o);
    let xf = `translate(${o.x} ${o.y})`;
    if (o.rotation) xf += ` rotate(${o.rotation} ${o.w / 2} ${o.h / 2})`;
    let content = '';
    if (c && !(c.items?.length || c.labels?.length) && !ctx.clean && !preview) {
      // a script that draws nothing yet (the Computed tool's template): an outline on screen, so the shape can be found
      content = `<rect x="0" y="0" width="${o.w}" height="${o.h}" fill="none" stroke="#8e8e93" stroke-width="1" stroke-dasharray="4 3"/>` +
        `<text x="${o.w / 2}" y="${o.h / 2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${Math.max(7, Math.min(12, o.w / 14))}" fill="#6e6e73">${esc(tr('computed.empty'))}</text>`;
    } else if (c) {
      const sx = c.w ? o.w / c.w : 1, sy = c.h ? o.h / c.h : 1, stretch = Math.abs(sx - 1) > 1e-6 || Math.abs(sy - 1) > 1e-6;
      const flip = o.flipH || o.flipV ? `translate(${o.flipH ? o.w : 0} ${o.flipV ? o.h : 0}) scale(${o.flipH ? -1 : 1} ${o.flipV ? -1 : 1})` : '';
      const inner = body(o, c);
      content = `<g class="computed-body"${flip || stretch ? ` transform="${flip}${stretch ? ` scale(${num(sx)} ${num(sy)})` : ''}"` : ''}>${inner}</g>`;
    } else if (!ctx.clean) {
      content = `<rect x="0" y="0" width="${o.w}" height="${o.h}" fill="none" stroke="#8e8e93" stroke-width="1" stroke-dasharray="4 3"/>` +
        `<text x="${o.w / 2}" y="${o.h / 2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${Math.max(7, Math.min(12, o.w / 14))}" fill="#6e6e73">${esc(v.error ? tr('computed.failed') : tr('computed.computing'))}</text>`;
    }
    const err = v.error && !ctx.clean ? `<g class="computed-error" pointer-events="none"><title>${esc(v.error)}</title><circle cx="${o.w - 8}" cy="8" r="7" fill="#ff3b30"/><text x="${o.w - 8}" y="12" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="11" font-weight="700" fill="#fff">!</text></g>` : '';
    return `<g class="obj computed" data-id="${o.id}" data-computed-state="${v.fresh ? 'ok' : v.error ? 'error' : 'pending'}" transform="${xf}">` +
      `<rect class="hit" x="0" y="0" width="${o.w}" height="${o.h}" fill="transparent" stroke="none"/>${content}${err}</g>`;
  }

  // Magnets on the page (the shape's transform applied), or null when the shape has none of its own yet.
  function magnets(o) {
    const c = o.computedCache;
    if (!c || !Array.isArray(c.magnets) || !c.magnets.length) return null;
    const sx = c.w ? o.w / c.w : 1, sy = c.h ? o.h / c.h : 1;
    return c.magnets.map(m => window.Model.shapeLocalToPage(o, m.x * sx, m.y * sy));
  }


  /* ---------- Convert to Drawing: the result as ordinary objects ---------- */
  // Every primitive of the cached result becomes a Segmento object in page coordinates, with the colours resolved:
  // rect → Rectangle, ellipse → Circle, a closed or filled path or polyline → a free shape (Custom; Compound when it
  // has more than one outline), an open path or polyline without fill → a line without arrows (straight between its
  // points, or Bézier with the path's own handles when it has curves), a text → a text object. The curves of free
  // shapes are flattened into short straight segments. Opacity is mixed with white (Segmento's fills have none). The shape's own transform (size of the
  // result vs. shape, flips, rotation) is applied.
  function flattenPath(d) {
    const segs = window.Exporter ? Exporter.parsePath(d) : [];
    const subs = []; let cur = null, x = 0, y = 0;
    for (const s of segs) {
      if (s.op === 'M') { cur = { pts: [[s.p[0], s.p[1]]], closed: false }; subs.push(cur); x = s.p[0]; y = s.p[1]; }
      else if (!cur) continue;
      else if (s.op === 'L') { cur.pts.push([s.p[0], s.p[1]]); x = s.p[0]; y = s.p[1]; }
      else if (s.op === 'C') {
        const [x1, y1, x2, y2, x3, y3] = s.p;
        const len = Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
        const n = Math.max(4, Math.min(64, Math.ceil(len / 3)));
        for (let i = 1; i <= n; i++) {
          const t = i / n, u = 1 - t;
          cur.pts.push([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
        }
        x = x3; y = y3;
      } else if (s.op === 'Z') { cur.closed = true; x = cur.pts[0][0]; y = cur.pts[0][1]; }
    }
    return subs.filter(sp => sp.pts.length > 1);
  }
  // Fewer points where they are in line (Ramer–Douglas–Peucker, tolerance in points).
  function simplify(pts, tol = 0.15) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop(); let best = 0, at = -1;
      const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1e-9;
      for (let i = a + 1; i < b; i++) {
        const dd = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
        if (dd > best) { best = dd; at = i; }
      }
      if (best > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  const DASHES = { '6 4': 'dash', '1 3': 'dot', '8 3 1 3': 'dashdot', '12 5': 'longdash', '2 2': 'fine' };
  function dashName(dash) {
    if (!dash) return 'solid';
    const v = String(dash).trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (DASHES[v.join(' ')]) return DASHES[v.join(' ')];
    if (v.length >= 4) return 'dashdot';
    return v[0] <= 1.5 ? 'dot' : v[0] >= 10 ? 'longdash' : v[0] <= 2.5 ? 'fine' : 'dash';
  }
  // The open subpaths of a path as lines in page coordinates: [{ points, bezier }]. Curves keep their control points
  // (the mapping to the page is affine); straight runs are simplified.
  function pathLines(d, page) {
    const segs = window.Exporter ? Exporter.parsePath(d) : [];
    const out = []; let cur = null;
    const P = (x, y) => { const r = page(x, y); return { x: r.x, y: r.y }; };
    for (const s of segs) {
      if (s.op === 'M') { cur = { points: [P(s.p[0], s.p[1])], bezier: false }; out.push(cur); }
      else if (!cur) continue;
      else if (s.op === 'L') cur.points.push(P(s.p[0], s.p[1]));
      else if (s.op === 'C') {
        const prev = cur.points.at(-1), c1 = P(s.p[0], s.p[1]), c2 = P(s.p[2], s.p[3]), end = P(s.p[4], s.p[5]);
        prev.h = { ix: prev.h?.ix || 0, iy: prev.h?.iy || 0, ox: c1.x - prev.x, oy: c1.y - prev.y };
        end.h = { ix: c2.x - end.x, iy: c2.y - end.y, ox: 0, oy: 0 };
        cur.points.push(end); cur.bezier = true;
      } else if (s.op === 'Z') { cur.points.push({ x: cur.points[0].x, y: cur.points[0].y }); cur = null; }
    }
    for (const l of out) {
      if (l.bezier) l.points.forEach(q => { if (!q.h) q.h = { ix: 0, iy: 0, ox: 0, oy: 0 }; });
      else l.points = simplify(l.points.map(q => [q.x, q.y])).map(([x, y]) => ({ x, y }));
    }
    return out.filter(l => l.points.length > 1);
  }
  function toDrawing(o) {
    const M = window.Model, c = o.computedCache;
    if (!M || !c) return [];
    const R = roles(o), f = fontOf(o);
    const sx = c.w ? o.w / c.w : 1, sy = c.h ? o.h / c.h : 1, k = Math.sqrt(Math.abs(sx * sy)) || 1;
    const page = (x, y) => M.shapeLocalToPage(o, x * sx, y * sy);
    const paint = (v, op) => {
      if (!v || v === 'none') return null;
      const n = +op;
      if (!(Number.isFinite(n) && n < 1)) return v;
      const hex = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.test(v) ? v.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : v.slice(0, 7);
      return mix(hex, '#ffffff', 1 - Math.max(0, n)); // n of the colour over white
    };
    // fills keep their opacity (fill.opacity); strokes and texts have none in Segmento: their colour is mixed with white
    const fillOf = (p, def) => {
      const col = paint(color(R, p.fill, def), 1), n = +p.opacity;
      if (!col) return { type: 'none', color: '#ffffff', color2: '#b8c8dc', angle: 90 };
      const out = { type: 'solid', color: col, color2: '#b8c8dc', angle: 90 };
      if (Number.isFinite(n) && n < 1) out.opacity = Math.round(Math.max(0, n) * 1000) / 1000;
      return out;
    };
    const strokeOf = (p, def) => {
      const col = paint(color(R, p.stroke, def), p.opacity);
      return col ? { type: 'single', color: col, width: Math.max(0.1, (Number.isFinite(+p.width) ? +p.width : 1) * k), pattern: dashName(p.dash), join: 'round', cap: 'butt' }
        : { type: 'none', color: '#000000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' };
    };
    const base = () => ({ ...M.defaultShapeStyle(), id: M.uid(), type: 'shape', text: '', rotation: 0 });
    // a box given in local coordinates: axis-aligned on the page when the shape is not rotated, otherwise rotated with it
    const boxOf = (x, y, w, h) => {
      const ctr = page(x + w / 2, y + h / 2), W = Math.abs(w * sx), H = Math.abs(h * sy);
      return { x: ctr.x - W / 2, y: ctr.y - H / 2, w: W, h: H, rotation: o.rotation || 0 };
    };
    // a free shape from outlines in page coordinates
    const free = (subs, p, closed) => {
      const all = subs.flat(), xs = all.map(q => q[0]), ys = all.map(q => q[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(0.5, Math.max(...xs) - x0), h = Math.max(0.5, Math.max(...ys) - y0);
      const norm = (pts) => pts.map(q => [(q[0] - x0) / w, (q[1] - y0) / h]);
      const s = { ...base(), x: x0, y: y0, w, h, fill: closed ? fillOf(p, 'none') : fillOf({ fill: 'none' }), stroke: strokeOf(p, 'none') };
      if (subs.length === 1) Object.assign(s, { shape: 'Custom', points: norm(subs[0]), closed });
      else Object.assign(s, { shape: 'Compound', polygons: [subs.map(norm)] });
      return s;
    };
    const out = [];
    for (const p of [...(c.items || []), ...(c.labels || [])]) {
      if (p.k === 'rect') {
        out.push({ ...base(), ...boxOf(+p.x || 0, +p.y || 0, +p.w || 0, +p.h || 0), shape: 'Rectangle', radius: Math.max(0, (+p.r || 0) * Math.min(Math.abs(sx), Math.abs(sy))), fill: fillOf(p, 'none'), stroke: strokeOf(p, 'none') });
      } else if (p.k === 'ellipse') {
        out.push({ ...base(), ...boxOf((+p.cx || 0) - (+p.rx || 0), (+p.cy || 0) - (+p.ry || 0), 2 * (+p.rx || 0), 2 * (+p.ry || 0)), shape: 'Circle', fill: fillOf(p, 'none'), stroke: strokeOf(p, 'none') });
      } else if (p.k === 'path' || p.k === 'polyline') {
        let subs;
        if (p.k === 'path') subs = flattenPath(p.d);
        else {
          const v = (Array.isArray(p.points) ? p.points : String(p.points || '').trim().split(/[\s,]+/)).map(Number), pts = [];
          for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
          subs = pts.length > 1 ? [{ pts, closed: !!p.closed && p.closed !== 'false' }] : [];
        }
        if (!subs.length) continue;
        const filled = color(R, p.fill, p.k === 'polyline' ? 'none' : 'none') !== 'none';
        const closed = filled || subs.every(sp => sp.closed);
        if (!closed) {
          // open and not filled (axes, ticks, grid, curves of functions, spirals, the lines of a line chart): lines
          const stroke = strokeOf(p, 'none');
          if (stroke.type === 'none') continue;
          const lines = p.k === 'path' ? pathLines(p.d, page)
            : subs.map(sp => ({ points: simplify(sp.pts.map(q => { const r = page(q[0], q[1]); return [r.x, r.y]; })).map(([x, y]) => ({ x, y })), bezier: false }));
          for (const ln of lines) out.push({ ...M.defaultLineStyle(), id: M.uid(), type: 'line', points: ln.points, from: null, to: null,
            lineType: ln.bezier ? 'bezier' : 'straight', head: 'none', tail: 'none', stroke: { ...stroke } });
          continue;
        }
        const pageSubs = subs.map(sp => simplify(sp.pts.map(q => { const r = page(q[0], q[1]); return [r.x, r.y]; })));
        out.push(free(pageSubs.map(sp => sp.length > 1 && sp[0][0] === sp.at(-1)[0] && sp[0][1] === sp.at(-1)[1] ? sp.slice(0, -1) : sp), p, true));
      } else if (p.k === 'text') {
        const text = String(p.text ?? ''); if (!text) continue;
        const size = f.size * (Number.isFinite(+p.size) && +p.size > 0 ? +p.size : 1) * k;
        const font = { ...M.defaultShapeStyle().font, family: f.family, size: Math.round(size * 100) / 100, bold: p.bold === true || p.bold === 'true', italic: p.italic === true || p.italic === 'true', color: paint(color(R, p.fill, 'text'), p.opacity) || '#000000' };
        const w = (window.Render ? Render.measureText(text, font).width : text.length * size * 0.55) + 2, h = size * 1.2;
        const anchor = p.anchor === 'middle' ? 0.5 : p.anchor === 'end' ? 1 : 0;
        const dy = { top: 0.8, middle: 0.35, bottom: -0.22 }[p.baseline] ?? 0;
        // the centre of the text box in local coordinates (the text drawn with its baseline at y + dy·size, as in prim)
        const lsz = size / k, lw = w / Math.abs(sx || 1);
        let cx = (+p.x || 0) + (0.5 - anchor) * lw, cy = (+p.y || 0) + (dy - 0.35) * lsz;
        const rot = +p.rotate || 0;
        if (rot) { const a = rot * Math.PI / 180, dx = cx - (+p.x || 0), dyy = cy - (+p.y || 0); cx = (+p.x || 0) + dx * Math.cos(a) - dyy * Math.sin(a); cy = (+p.y || 0) + dx * Math.sin(a) + dyy * Math.cos(a); }
        const ctr = page(cx, cy);
        out.push({ ...M.defaultTextStyle(), id: M.uid(), type: 'shape', shape: 'Rectangle', text, font,
          x: ctr.x - w / 2, y: ctr.y - h / 2, w, h, rotation: ((o.rotation || 0) + rot) % 360,
          textAlign: anchor === 0.5 ? 'center' : anchor === 1 ? 'right' : 'left', vAlign: 'middle', wrap: false, textFit: 'overflow', textPaddingX: 0, textPaddingY: 0 });
      }
    }
    return out;
  }

  // The drawing ready to take the shape's place: more than one part form a new group named like the shape (inside the
  // shape's own group); notes, object data and action go to the first part; a locked shape gives locked parts.
  // { parts, group } (group: the record to add to canvas.groups, or null); no parts without a drawing.
  function asDrawing(o) {
    const parts = toDrawing(o), M = window.Model;
    if (!parts.length) return { parts, group: null };
    let group = null;
    if (parts.length > 1) {
      group = { id: M.uid(), parent: o.group || null, name: presetName(o) };
      parts.forEach(p => { p.group = group.id; });
    } else if (o.group) parts[0].group = o.group;
    for (const k of ['notes', 'data', 'action']) if (o[k] !== undefined) parts[0][k] = M.clone(o[k]);
    if (o.locked) parts.forEach(p => { p.locked = true; });
    return { parts, group };
  }

  /* ---------- creating ---------- */
  function create(preset, overrides) {
    if (preset === 'template') return { // the Computed tool: an empty script to fill in
      shape: 'Computed', w: 200, h: 160, text: '',
      fill: { type: 'solid', color: '#d6e6ff', color2: '#b8c8dc', angle: 90 },
      computed: { api: API, preset: null, source: template(), props: {}, data: { columns: [], rows: [] } },
    };
    if (preset === 'custom') return {
      shape: 'Computed', w: 200, h: 200, text: '',
      fill: { type: 'solid', color: '#ffd60a', color2: '#b8c8dc', angle: 90 },
      computed: { api: API, preset: null, source: starter(), props: {}, data: { columns: [], rows: [] } },
    };
    const p = PRESETS[preset]; if (!p) return null;
    return {
      shape: 'Computed', w: p.size[0], h: p.size[1], text: '',
      // the "fill" role: for charts, the outline of slices and points; for figures, their colour
      fill: { type: 'solid', color: p.fill || '#ffffff', color2: '#b8c8dc', angle: 90 },
      computed: { api: API, preset, presetVersion: p.version, source: null, props: { ...p.props(), ...(overrides || {}) }, data: p.sample() },
    };
  }
  const status = (o) => { const v = view(o); return { state: v.fresh ? 'ok' : v.error ? 'error' : 'pending', error: v.error }; };
  // The name shown for a shape: the preset's, or the one its script declares, or "Custom script".
  const presetName = (o) => {
    if (o?.computed?.preset) return I18n.has('computed.preset.' + o.computed.preset) ? tr('computed.preset.' + o.computed.preset) : o.computed.preset;
    const sc = o?.computed ? schemas.get(srcKey(o.computed.source || '')) : null;
    return localText(sc?.name) || tr('computed.userScript');
  };

  // The Computed shape in the registry of kinds (js/kinds.js). Its trait: the outline and the text come from the
  // script (no text editing, no Point editor: editing its points would turn it into a plain outline). Its kind (the inspector's "Computed shape"): not when it draws a node of a Script, which is that node first.
  window.Kinds?.trait('computed', { match: o => o.type !== 'line' && o.shape === 'Computed', caps: { textEdit: false, pointEdit: false, adopt: false, asSagoma: false, asSagomaPart: false } })
    .kind('computed', { order: 80, match: o => o.type !== 'line' && o.shape === 'Computed' && !!o.computed && !(o.ptype && window.App?.scriptOf(o)) });
  window.Computed = { checkProfile, hashText: (s) => cyrb53(String(s)).toString(36), API, ENGINE, LIMITS, PRESETS, starter, isComputed, hashOf, view, svg, magnets, refresh, settle, create, status, presetName, decode, series,
    template, toDrawing, asDrawing, sourceOf, schema, schemaFor, validValue, propValue, propLabel, valueLabel, columnLabel, execute, body, engine,
    // for the tests
    _memo: memo, _errors: errors, run: async (o) => execute(o), engineLoaded: () => !!window.wasmoon };
})();
