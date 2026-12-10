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

-- A fresh environment with the script loaded and its top level run (which declares shape and render).
local function loaded(src, seed)
  local m = copy(math); m.random = rng(seed); m.randomseed = nil
  local env = {
    math = m, string = copy(string), table = copy(table), utf8 = copy(utf8),
    pairs = pairs, ipairs = ipairs, type = type, tostring = tostring, tonumber = tonumber,
    select = select, error = error, pcall = pcall, setmetatable = setmetatable, next = next, assert = assert,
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

local function run(src, w, h, props, data, seed, lang)
  local env = loaded(src, seed)
  if type(env.render) ~= "function" then sethook(); error("@norender", 0) end
  props = withDefaults(env.shape, props)
  local ctx = {
    w = w, h = h, props = props, data = data, format = formatter(lang),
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
-- What the script declares: its name, its properties, the columns of its data.
function __schema(src)
  local env = loaded(src, 1)
  sethook()
  local s, out = env.shape, {}
  out.props = propList(s)
  if type(s) == "table" then
    if type(s.name) == "string" or type(s.name) == "table" then out.name = s.name end
    if type(s.data) == "table" and type(s.data.columns) == "table" then out.columns = s.data.columns end
  end
  return json(out)
end

function __run(src, w, h, props, data, seed, lang, font, max)
  __FONT, MAX = font, max
  local r = run(src, w, h, props, data, seed, lang)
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

  /* ---------- presets ---------- */
  // Scripts included in the app. A preset is not copied into the file: the file names it (preset, presetVersion).
  const PIE = String.raw`
shape = {
  api = 1, name = "Pie chart",
  props = {
    { name = "inner", type = "number", min = 0, max = 0.9, step = 0.05, default = 0, label = "Hole" },
    { name = "start", type = "angle", default = -90, label = "Start angle" },
    { name = "labels", type = "enum", values = { "none", "inside", "outside" }, default = "outside", label = "Labels" },
    { name = "percent", type = "boolean", default = true, label = "Percentages" },
  },
  data = { columns = { { name = "label", type = "text" }, { name = "value", type = "number" } } },
}

local function arc(cx, cy, r0, r1, a0, a1)
  local function p(r, a) return cx + r * math.cos(a), cy + r * math.sin(a) end
  if a1 - a0 >= 2 * math.pi - 1e-9 then -- a single slice: two half circles
    local d = string.format("M%.3f %.3fA%.3f %.3f 0 1 1 %.3f %.3fA%.3f %.3f 0 1 1 %.3f %.3fZ", cx + r1, cy, r1, r1, cx - r1, cy, r1, r1, cx + r1, cy)
    if r0 > 0 then d = d .. string.format("M%.3f %.3fA%.3f %.3f 0 1 0 %.3f %.3fA%.3f %.3f 0 1 0 %.3f %.3fZ", cx + r0, cy, r0, r0, cx - r0, cy, r0, r0, cx + r0, cy) end
    return d
  end
  local large = (a1 - a0) > math.pi and 1 or 0
  local x0, y0 = p(r1, a0); local x1, y1 = p(r1, a1)
  local d = string.format("M%.3f %.3fA%.3f %.3f 0 %d 1 %.3f %.3f", x0, y0, r1, r1, large, x1, y1)
  if r0 > 0 then
    local x2, y2 = p(r0, a1); local x3, y3 = p(r0, a0)
    return d .. string.format("L%.3f %.3fA%.3f %.3f 0 %d 0 %.3f %.3fZ", x2, y2, r0, r0, large, x3, y3)
  end
  return d .. string.format("L%.3f %.3fZ", cx, cy)
end

function render(ctx)
  local P = ctx.props
  local inner = math.max(0, math.min(0.9, tonumber(P.inner) or 0))
  local mode = P.labels or "outside"
  local rows, total = {}, 0
  for _, row in ipairs(ctx.data) do
    local v = tonumber(row.value)
    if v and v > 0 then rows[#rows + 1] = { label = tostring(row.label or ""), value = v }; total = total + v end
  end
  local cx, cy = ctx.w / 2, ctx.h / 2
  local items, labels = {}, {}
  local _, lh = ctx.measure("Mg", 0.85)
  local room = mode == "outside" and lh * 1.5 + 6 or 2
  local r = math.max(4, math.min(ctx.w, ctx.h) / 2 - room)
  if total <= 0 then
    items[1] = { k = "ellipse", cx = cx, cy = cy, rx = r, ry = r, fill = "none", stroke = "muted", width = 1, dash = "4 3" }
    return { items = items, labels = labels, magnets = {} }
  end
  local a = math.rad(tonumber(P.start) or -90)
  for i, row in ipairs(rows) do
    local span = row.value / total * 2 * math.pi
    items[#items + 1] = { k = "path", d = arc(cx, cy, r * inner, r, a, a + span), fill = "series." .. i, stroke = "fill", width = 1 }
    if mode ~= "none" then
      local mid = a + span / 2
      local text = row.label
      if P.percent ~= false then text = (text ~= "" and text .. " " or "") .. ctx.format(row.value / total * 100, 1) .. "%" end
      local tw = ctx.measure(text, 0.85)
      local c, s = math.cos(mid), math.sin(mid)
      if mode == "inside" then
        local rr = r * (inner + 1) / 2
        labels[#labels + 1] = { k = "text", x = cx + rr * c, y = cy + rr * s, text = text, size = 0.85, anchor = "middle", baseline = "middle", fill = "text" }
      else
        local lx, ly = cx + (r + 6) * c, cy + (r + 6) * s
        labels[#labels + 1] = { k = "text", x = lx, y = ly, text = text, size = 0.85, anchor = c >= 0 and "start" or "end", baseline = "middle", fill = "text" }
      end
    end
    a = a + span
  end
  return { items = items, labels = labels,
           magnets = { { x = cx, y = cy - r }, { x = cx + r, y = cy }, { x = cx, y = cy + r }, { x = cx - r, y = cy } } }
end
`;
  // The starting point of a custom script: a star, with every kind of property and the contract in comments.
  // The starting point of a custom script, in the interface language: a star, with several kinds of property and
  // the contract in comments. Labels may be a string or { en = …, it = … }.
  const STARTER_TEXT = {
    en: ["A Computed shape: render(ctx) draws it in its own box, from 0,0 to ctx.w,ctx.h.",
      "ctx.w, ctx.h   the size of the shape        ctx.props   the values of the properties below",
      "ctx.data       the rows of the data table    ctx.measure(text, size) → width, height of a text",
      "ctx.format(n, decimals) → a number written as in the interface language",
      "Primitives: path (d), rect, ellipse, polyline (points, closed), text (x, y, text, size in em, anchor, baseline).",
      "Colours: \"fill\", \"stroke\", \"text\", \"muted\", \"axis\", \"series.1\", \"series.2\"… (from the style), or \"#rrggbb\".",
      "Reference: the Reference button above."],
    it: ["Una Computed shape: render(ctx) la disegna nel suo riquadro, da 0,0 a ctx.w,ctx.h.",
      "ctx.w, ctx.h   la misura della forma        ctx.props   i valori delle proprietà qui sotto",
      "ctx.data       le righe della tabella dati    ctx.measure(testo, dimensione) → larghezza, altezza di un testo",
      "ctx.format(n, decimali) → un numero scritto come nella lingua dell'interfaccia",
      "Primitive: path (d), rect, ellipse, polyline (points, closed), text (x, y, text, size in em, anchor, baseline).",
      "Colori: \"fill\", \"stroke\", \"text\", \"muted\", \"axis\", \"series.1\", \"series.2\"… (dallo stile), oppure \"#rrggbb\".",
      "Guida: il pulsante Guida qui sopra."],
  };
  const starter = () => (STARTER_TEXT[lang()] || STARTER_TEXT.en).map(l => '-- ' + l).join('\n') + '\n' + String.raw`
shape = {
  api = 1, name = { en = "Star", it = "Stella" },
  props = {
    { name = "points", type = "integer", min = 3, max = 24, default = 5, label = { en = "Points", it = "Punte" } },
    { name = "depth", type = "number", min = 0.1, max = 1, step = 0.05, default = 0.5, label = { en = "Inner radius", it = "Raggio interno" } },
    { name = "turn", type = "angle", default = 0, label = { en = "Rotation", it = "Rotazione" } },
    { name = "caption", type = "text", default = "", label = { en = "Caption", it = "Didascalia" } },
  },
}

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h / 2
  local r = math.min(ctx.w, ctx.h) / 2 - 2
  local pts = {}
  for i = 0, 2 * P.points - 1 do
    local a = math.rad(P.turn - 90) + i * math.pi / P.points
    local rr = (i % 2 == 0) and r or r * P.depth
    pts[#pts + 1] = cx + rr * math.cos(a)
    pts[#pts + 1] = cy + rr * math.sin(a)
  end
  local items = { { k = "polyline", points = pts, closed = true, fill = "fill", stroke = "stroke" } }
  if P.caption ~= "" then
    items[#items + 1] = { k = "text", x = cx, y = cy, text = P.caption, anchor = "middle", baseline = "middle", fill = "text" }
  end
  return { items = items, magnets = { { x = cx, y = cy - r }, { x = cx, y = cy + r * P.depth } } }
end
`;
  const PRESETS = {
    pie: {
      version: 1, source: PIE.replace(/^\n/, ''), size: [260, 200],
      sample: () => ({
        columns: [{ name: 'label', type: 'text' }, { name: 'value', type: 'number' }],
        rows: [[tr('computed.sample.pie.a'), 42], [tr('computed.sample.pie.b'), 27], [tr('computed.sample.pie.c'), 19], [tr('computed.sample.pie.d'), 12]],
      }),
      props: () => ({ inner: 0, start: -90, labels: 'outside', percent: true }),
      icon: '<svg viewBox="0 0 54 40" width="54" height="40"><path d="M27 6A14 14 0 0 1 40.3 24.3L27 20Z" fill="#007aff"/><path d="M40.3 24.3A14 14 0 0 1 20 32.1L27 20Z" fill="#ff9500"/><path d="M20 32.1A14 14 0 0 1 27 6L27 20Z" fill="#34c759"/></svg>',
    },
  };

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
      return { e, run: e.global.get('__run'), schema: e.global.get('__schema') };
    })().catch((err) => { enginePromise = null; throw err; });
    return enginePromise;
  }
  // The host's words for the prelude's errors; Lua's own messages (with the line) stay as they are.
  function message(err) {
    const m = String(err && err.message || err || '');
    if (m.includes('@timeout')) return tr('computed.err.timeout', { ms: LIMITS.ms });
    if (m.includes('@norender')) return tr('computed.err.noRender');
    if (m.includes('@notable')) return tr('computed.err.notTable');
    if (m.includes('@toomany')) return tr('computed.err.tooMany', { n: LIMITS.primitives });
    if (/not enough memory/i.test(m)) return tr('computed.err.memory', { mb: LIMITS.memory / 1048576 });
    if (/^Aborted\(|failed to asynchronously prepare wasm|WebAssembly/i.test(m)) return tr('computed.err.engine'); // the engine did not load
    return m.replace(/^Error:\s*/, '');
  }
  // Values for Lua: wasmoon does not take null, so an empty cell or property is simply missing (nil in the script).
  const plain = (v) => v === null || v === undefined ? undefined : Array.isArray(v) ? v.map(x => plain(x) ?? false)
    : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]).filter(([, x]) => x !== undefined)) : v;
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
      const out = eng.run(src, round(o.w), round(o.h), plain(c.props || {}), rowsOf(c.data), seed, lang(), font.size, LIMITS.primitives);
      return { result: decode(out) };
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
    return { name: raw?.name ?? null, props, columns };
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
    if (c) {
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

  /* ---------- creating ---------- */
  function create(preset) {
    if (preset === 'custom') return {
      shape: 'Computed', w: 200, h: 200, text: '',
      fill: { type: 'solid', color: '#ffd60a', color2: '#b8c8dc', angle: 90 },
      computed: { api: API, preset: null, source: starter(), props: {}, data: { columns: [], rows: [] } },
    };
    const p = PRESETS[preset]; if (!p) return null;
    return {
      shape: 'Computed', w: p.size[0], h: p.size[1], text: '',
      fill: { type: 'solid', color: '#ffffff', color2: '#b8c8dc', angle: 90 }, // the "fill" role: here, the line between the slices
      computed: { api: API, preset, presetVersion: p.version, source: null, props: p.props(), data: p.sample() },
    };
  }
  const status = (o) => { const v = view(o); return { state: v.fresh ? 'ok' : v.error ? 'error' : 'pending', error: v.error }; };
  // The name shown for a shape: the preset's, or the one its script declares, or "Custom script".
  const presetName = (o) => {
    if (o?.computed?.preset) return I18n.has('computed.preset.' + o.computed.preset) ? tr('computed.preset.' + o.computed.preset) : o.computed.preset;
    const sc = o?.computed ? schemas.get(srcKey(o.computed.source || '')) : null;
    return localText(sc?.name) || tr('computed.userScript');
  };

  window.Computed = { API, ENGINE, LIMITS, PRESETS, starter, isComputed, hashOf, view, svg, magnets, refresh, settle, create, status, presetName, decode,
    sourceOf, schema, schemaFor, validValue, propValue, propLabel, valueLabel, columnLabel, execute, body, engine,
    // for the tests
    _memo: memo, _errors: errors, run: async (o) => execute(o), engineLoaded: () => !!window.wasmoon };
})();
