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

/* Segmento — the presets of the Computed shape: their Lua sources (pie, bars, lines and areas, scatter, function,
 * polygon, compartments), the starter script and the template of a new custom one. In js/computed.js until phase C6 of
 * the refactoring (docs/ANALISI_REFACTORING.md §10); loaded right before it, which takes them from ComputedPresets. */
(function () {
  const tr = (k, p) => I18n.t(k, p);
  const lang = () => (window.I18n && I18n.lang) || 'en';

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
  // The empty template of the Computed tool: the shape table and render to fill in, with commented examples.
  const TEMPLATE_TEXT = {
    en: { name: 'My shape', props: 'the properties shown in the inspector, for example:', data: 'a data table (optional), for example:',
      draw: 'draw here: add primitives to out.items, texts to out.labels, connection points to out.magnets', ex: 'for example:' },
    it: { name: 'La mia forma', props: "le proprietà mostrate nell'inspector, per esempio:", data: 'una tabella dati (facoltativa), per esempio:',
      draw: 'disegna qui: primitive in out.items, testi in out.labels, punti di collegamento in out.magnets', ex: 'per esempio:' },
  };
  const template = () => {
    const t = TEMPLATE_TEXT[lang()] || TEMPLATE_TEXT.en;
    return (STARTER_TEXT[lang()] || STARTER_TEXT.en).map(l => '-- ' + l).join('\n') + '\n' + String.raw`
shape = {
  api = 1,
  name = "${t.name}",
  props = {
    -- ${t.props}
    -- { name = "size", type = "number", min = 0, max = 1, step = 0.05, default = 0.5, label = "Size" },
  },
  -- ${t.data}
  -- data = { columns = { { name = "label", type = "text" }, { name = "value", type = "number" } } },
}

function render(ctx)
  local out = { items = {}, labels = {}, magnets = {} }
  -- ${t.draw}
  -- ${t.ex}
  -- out.items[#out.items + 1] = { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, r = 8, fill = "fill", stroke = "stroke" }
  return out
end
`;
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
  const BARS_SRC = String.raw`shape = {
  api = 1, name = "Bar chart",
  props = {
    { name = "direction", type = "enum", values = { "vertical", "horizontal" }, default = "vertical", label = "Direction" },
    { name = "mode", type = "enum", values = { "grouped", "stacked" }, default = "grouped", label = "Several series" },
    { name = "gap", type = "number", min = 0, max = 0.9, step = 0.05, default = 0.25, label = "Gap" },
    { name = "axes", type = "boolean", default = true, label = "Axes" },
    { name = "grid", type = "boolean", default = true, label = "Grid" },
    { name = "values", type = "boolean", default = false, label = "Values on bars" },
    { name = "legend", type = "boolean", default = true, label = "Legend" },
  },
  data = { columns = { { name = "label", type = "text" } }, extra = "number" }, -- then one number column per series
}

function render(ctx)
  local P, out = ctx.props, { items = {}, labels = {} }
  local horiz, stacked = P.direction == "horizontal", P.mode == "stacked"
  -- the series: every number column, in order
  local series = {}
  for _, c in ipairs(ctx.columns) do if c.type == "number" then series[#series + 1] = c.name end end
  local cats, rows = {}, ctx.data
  for i, r in ipairs(rows) do cats[i] = tostring(r.label or "") end
  -- the value range: from 0 to the tallest bar (or stack)
  local lo, hi = 0, 0
  for _, r in ipairs(rows) do
    local pos, neg = 0, 0
    for _, s in ipairs(series) do
      local v = tonumber(r[s]) or 0
      if stacked then if v >= 0 then pos = pos + v else neg = neg + v end
      else lo, hi = math.min(lo, v), math.max(hi, v) end
    end
    if stacked then lo, hi = math.min(lo, neg), math.max(hi, pos) end
  end
  if lo == hi then hi = lo + 1 end
  local size = 0.8
  local _, lh = ctx.measure("Mg", size)
  -- legend on top, when there is more than one series
  local top = 4
  if P.legend and #series > 1 then top = top + chart.legend(out, ctx, series, 4, 4, ctx.w - 8, size) + 8 end
  local box = { x0 = 4, y0 = top, x1 = ctx.w - 6, y1 = ctx.h - 4 }
  -- room for the labels of the axes
  local along = horiz and (box.x1 - box.x0) or (box.y1 - box.y0)
  local vlo, vhi, step = chart.nice(lo, hi, math.max(2, math.floor(along / 45)))
  local ticks = chart.ticks(vlo, vhi, math.max(2, math.floor(along / 45)))
  local dec = chart.decimals(step)
  local catw = 0
  for _, c in ipairs(cats) do catw = math.max(catw, (ctx.measure(c, size))) end
  if horiz then
    box.x0 = box.x0 + catw + 8
    if P.axes then box.y1 = box.y1 - lh - 8 end
  else
    if P.axes then box.x0 = box.x0 + chart.labelWidth(ctx, ticks, dec, size) + 8 end
    box.y1 = box.y1 - lh - 6
  end
  if box.x1 - box.x0 < 10 or box.y1 - box.y0 < 10 then return out end
  local s = horiz and chart.scale(vlo, vhi, box.x0, box.x1) or chart.scale(vlo, vhi, box.y1, box.y0)
  if P.grid then chart.grid(out, box, horiz and "bottom" or "left", s, ticks) end
  if P.axes then chart.axis(out, ctx, box, horiz and "bottom" or "left", s, ticks, dec, false, size) end
  local band = chart.band(#rows, horiz and box.y0 or box.x0, horiz and box.y1 or box.x1, P.gap)
  for i, r in ipairs(rows) do
    local b0, bw = band(i)
    -- the category label, under (or beside) its bars
    if horiz then out.labels[#out.labels + 1] = { k = "text", x = box.x0 - 6, y = b0 + bw / 2, text = cats[i], size = size, anchor = "end", baseline = "middle", fill = "text" }
    else out.labels[#out.labels + 1] = { k = "text", x = b0 + bw / 2, y = box.y1 + 6, text = cats[i], size = size, anchor = "middle", baseline = "top", fill = "text" } end
    local pos, neg = 0, 0
    for j, name in ipairs(series) do
      local v = tonumber(r[name])
      if v then
        local a, b, c0, cw
        if stacked then
          if v >= 0 then a, b = pos, pos + v; pos = b else a, b = neg, neg + v; neg = b end
          c0, cw = b0, bw
        else
          a, b = 0, v
          cw = bw / #series; c0 = b0 + (j - 1) * cw
        end
        local p, q = s(a), s(b)
        local item = horiz and { k = "rect", x = math.min(p, q), y = c0, w = math.abs(q - p), h = cw }
                            or { k = "rect", x = c0, y = math.min(p, q), w = cw, h = math.abs(q - p) }
        item.fill = "series." .. j
        out.items[#out.items + 1] = item
        if P.values and stacked then
          -- in a stack the value sits in the middle of its own piece, when it fits
          local t = ctx.format(v, v % 1 == 0 and 0 or 1)
          local tw, th = ctx.measure(t, size * 0.9)
          local room = horiz and math.abs(q - p) or cw
          if tw + 4 <= room and th <= (horiz and cw or math.abs(q - p)) then
            out.labels[#out.labels + 1] = horiz and { k = "text", x = (p + q) / 2, y = c0 + cw / 2, text = t, size = size * 0.9, anchor = "middle", baseline = "middle", fill = "text" }
                                              or { k = "text", x = c0 + cw / 2, y = (p + q) / 2, text = t, size = size * 0.9, anchor = "middle", baseline = "middle", fill = "text" }
          end
        elseif P.values then
          local t = ctx.format(v, v % 1 == 0 and 0 or 1)
          if horiz then out.labels[#out.labels + 1] = { k = "text", x = q + (v >= 0 and 3 or -3), y = c0 + cw / 2, text = t, size = size * 0.9, anchor = v >= 0 and "start" or "end", baseline = "middle", fill = "text" }
          else out.labels[#out.labels + 1] = { k = "text", x = c0 + cw / 2, y = q + (v >= 0 and -3 or 3), text = t, size = size * 0.9, anchor = "middle", baseline = v >= 0 and "bottom" or "top", fill = "text" } end
        end
      end
    end
  end
  -- the zero line when the values cross it
  if vlo < 0 and vhi > 0 then
    local z = s(0)
    out.items[#out.items + 1] = horiz and { k = "path", d = string.format("M%.3f %.3fV%.3f", z, box.y0, box.y1), stroke = "axis", width = 1 }
                                       or { k = "path", d = string.format("M%.3f %.3fH%.3f", box.x0, z, box.x1), stroke = "axis", width = 1 }
  end
  out.magnets = { { x = ctx.w / 2, y = 0 }, { x = ctx.w, y = ctx.h / 2 }, { x = ctx.w / 2, y = ctx.h }, { x = 0, y = ctx.h / 2 } }
  return out
end
`;
  const LINES_SRC = String.raw`shape = {
  api = 1, name = "Line chart",
  props = {
    { name = "points", type = "boolean", default = true, label = "Points" },
    { name = "area", type = "boolean", default = false, label = "Area" },
    { name = "smooth", type = "boolean", default = false, label = "Smooth" },
    { name = "width", type = "number", min = 0.5, max = 8, step = 0.5, default = 2, label = "Line width" },
    { name = "axes", type = "boolean", default = true, label = "Axes" },
    { name = "grid", type = "boolean", default = true, label = "Grid" },
    { name = "legend", type = "boolean", default = true, label = "Legend" },
  },
  data = { columns = { { name = "x", type = "text" } }, extra = "number" }, -- then one number column per series
}

function render(ctx)
  local P, out = ctx.props, { items = {}, labels = {} }
  local series = {}
  for _, c in ipairs(ctx.columns) do if c.type == "number" then series[#series + 1] = c.name end end
  local rows = ctx.data
  -- x: numbers when every x is a number, otherwise categories at equal steps
  local numeric = #rows > 0
  for _, r in ipairs(rows) do if tonumber(r.x) == nil then numeric = false end end
  local lo, hi
  for _, r in ipairs(rows) do for _, s in ipairs(series) do
    local v = tonumber(r[s]); if v then lo = lo and math.min(lo, v) or v; hi = hi and math.max(hi, v) or v end
  end end
  if not lo then lo, hi = 0, 1 end
  local size = 0.8
  local _, lh = ctx.measure("Mg", size)
  local top = 4
  if P.legend and #series > 1 then top = top + chart.legend(out, ctx, series, 4, 4, ctx.w - 8, size) + 8 end
  local box = { x0 = 4, y0 = top + lh / 2, x1 = ctx.w - 8, y1 = ctx.h - 4 }
  local ny = math.max(2, math.floor((box.y1 - box.y0) / 40))
  local ylo, yhi, ystep = chart.nice(lo, hi, ny)
  local yt, ydec = chart.ticks(ylo, yhi, ny), chart.decimals(ystep)
  if P.axes then box.x0 = box.x0 + chart.labelWidth(ctx, yt, ydec, size) + 8; box.y1 = box.y1 - lh - 8 end
  if box.x1 - box.x0 < 10 or box.y1 - box.y0 < 10 then return out end
  local sy = chart.scale(ylo, yhi, box.y1, box.y0)
  local sx, xs = nil, {}
  if not numeric and P.axes and #rows > 0 then
    -- room for half of the first and of the last label, which sit on the ends
    local a = ctx.measure(tostring(rows[1].x or ""), size) / 2
    local b = ctx.measure(tostring(rows[#rows].x or ""), size) / 2
    box.x0 = math.max(box.x0, 4 + a); box.x1 = math.min(box.x1, ctx.w - 4 - b)
  end
  if numeric then
    local a, b = chart.extent(rows, "x")
    if a == b then a, b = a - 1, b + 1 end
    sx = chart.scale(a, b, box.x0, box.x1)
    for i, r in ipairs(rows) do xs[i] = sx(tonumber(r.x)) end
    local all, step = chart.ticks(a, b, math.max(2, math.floor((box.x1 - box.x0) / 60)))
    local xt = {}
    for _, v in ipairs(all) do if v >= a - 1e-9 and v <= b + 1e-9 then xt[#xt + 1] = v end end
    if P.grid then chart.grid(out, box, "bottom", sx, xt) end
    if P.axes then chart.axis(out, ctx, box, "bottom", sx, xt, chart.decimals(step), false, size) end
  else
    local n = #rows
    for i = 1, n do xs[i] = n == 1 and (box.x0 + box.x1) / 2 or box.x0 + (i - 1) * (box.x1 - box.x0) / (n - 1) end
    if P.axes then
      out.items[#out.items + 1] = { k = "path", d = string.format("M%.3f %.3fH%.3f", box.x0, box.y1, box.x1), stroke = "axis", width = 1 }
      for i, r in ipairs(rows) do
        out.items[#out.items + 1] = { k = "path", d = string.format("M%.3f %.3fV%.3f", xs[i], box.y1, box.y1 + 4), stroke = "axis", width = 1 }
        out.labels[#out.labels + 1] = { k = "text", x = xs[i], y = box.y1 + 6, text = tostring(r.x or ""), size = size, anchor = "middle", baseline = "top", fill = "text" }
      end
    end
  end
  if P.grid then chart.grid(out, box, "left", sy, yt) end
  if P.axes then chart.axis(out, ctx, box, "left", sy, yt, ydec, false, size) end
  local base = sy(math.max(ylo, math.min(yhi, 0)))
  for j, name in ipairs(series) do
    -- one run of points per stretch without gaps
    local runs, cur = {}, {}
    for i, r in ipairs(rows) do
      local v = tonumber(r[name])
      if v then cur[#cur + 1] = xs[i]; cur[#cur + 1] = sy(v)
      elseif #cur > 0 then runs[#runs + 1] = cur; cur = {} end
    end
    if #cur > 0 then runs[#runs + 1] = cur end
    for _, pts in ipairs(runs) do
      if P.area and #pts >= 4 then
        local p = chart.line(pts, P.smooth)
        p:line(pts[#pts - 1], base):line(pts[1], base):close()
        out.items[#out.items + 1] = { k = "path", d = p:d(), fill = "series." .. j, opacity = 0.25 }
      end
      out.items[#out.items + 1] = { k = "path", d = chart.line(pts, P.smooth):d(), stroke = "series." .. j, width = P.width }
      if P.points then
        for i = 1, #pts, 2 do
          out.items[#out.items + 1] = { k = "ellipse", cx = pts[i], cy = pts[i + 1], rx = P.width + 1.5, ry = P.width + 1.5, fill = "series." .. j, stroke = "fill", width = 1 }
        end
      end
    end
  end
  out.magnets = { { x = ctx.w / 2, y = 0 }, { x = ctx.w, y = ctx.h / 2 }, { x = ctx.w / 2, y = ctx.h }, { x = 0, y = ctx.h / 2 } }
  return out
end
`;
  const SCATTER_SRC = String.raw`shape = {
  api = 1, name = "Scatter plot",
  props = {
    { name = "radius", type = "number", min = 1, max = 20, step = 0.5, default = 4, label = "Point size" },
    { name = "trend", type = "boolean", default = false, label = "Trend line" },
    { name = "axes", type = "boolean", default = true, label = "Axes" },
    { name = "grid", type = "boolean", default = true, label = "Grid" },
    { name = "legend", type = "boolean", default = true, label = "Legend" },
  },
  data = { columns = { { name = "x", type = "number" }, { name = "y", type = "number" }, { name = "size", type = "number" }, { name = "group", type = "text" } } },
}

function render(ctx)
  local P, out = ctx.props, { items = {}, labels = {} }
  local pts, groups, index = {}, {}, {}
  for _, r in ipairs(ctx.data) do
    local x, y = tonumber(r.x), tonumber(r.y)
    if x and y then
      local g = r.group ~= nil and tostring(r.group) or ""
      if index[g] == nil then groups[#groups + 1] = g; index[g] = #groups end
      pts[#pts + 1] = { x = x, y = y, size = tonumber(r.size), g = index[g] }
    end
  end
  local size = 0.8
  local _, lh = ctx.measure("Mg", size)
  local top = 4
  local named = {}
  for _, g in ipairs(groups) do if g ~= "" then named[#named + 1] = g end end
  if P.legend and #named > 1 then top = top + chart.legend(out, ctx, groups, 4, 4, ctx.w - 8, size) + 8 end
  local xlo, xhi = chart.extent(pts, "x")
  local ylo, yhi = chart.extent(pts, "y")
  if not xlo then xlo, xhi, ylo, yhi = 0, 1, 0, 1 end
  local box = { x0 = 4, y0 = top + lh / 2, x1 = ctx.w - 8, y1 = ctx.h - 4 }
  local ny = math.max(2, math.floor((box.y1 - box.y0) / 40))
  local a, b, ys = chart.nice(ylo, yhi, ny)
  local yt, ydec = chart.ticks(a, b, ny), chart.decimals(ys)
  if P.axes then box.x0 = box.x0 + chart.labelWidth(ctx, yt, ydec, size) + 8; box.y1 = box.y1 - lh - 8 end
  if box.x1 - box.x0 < 10 or box.y1 - box.y0 < 10 then return out end
  local nx = math.max(2, math.floor((box.x1 - box.x0) / 60))
  local c, d, xs = chart.nice(xlo, xhi, nx)
  local sx, sy = chart.scale(c, d, box.x0, box.x1), chart.scale(a, b, box.y1, box.y0)
  local xt = chart.ticks(c, d, nx)
  if P.grid then chart.grid(out, box, "left", sy, yt); chart.grid(out, box, "bottom", sx, xt) end
  if P.axes then
    chart.axis(out, ctx, box, "left", sy, yt, ydec, false, size)
    chart.axis(out, ctx, box, "bottom", sx, xt, chart.decimals(xs), false, size)
  end
  -- sizes: the size column scales the area of the points
  local smax = 0
  for _, p in ipairs(pts) do if p.size and p.size > smax then smax = p.size end end
  for _, p in ipairs(pts) do
    local r = P.radius
    if p.size and smax > 0 then r = P.radius * math.sqrt(math.max(0, p.size) / smax) * 2 end
    out.items[#out.items + 1] = { k = "ellipse", cx = sx(p.x), cy = sy(p.y), rx = r, ry = r, fill = "series." .. p.g, stroke = "fill", width = 0.75, opacity = 0.85 }
  end
  -- least squares over every point
  if P.trend and #pts >= 2 then
    local n, sx1, sy1, sxx, sxy = #pts, 0, 0, 0, 0
    for _, p in ipairs(pts) do sx1 = sx1 + p.x; sy1 = sy1 + p.y; sxx = sxx + p.x * p.x; sxy = sxy + p.x * p.y end
    local den = n * sxx - sx1 * sx1
    if math.abs(den) > 1e-12 then
      local m = (n * sxy - sx1 * sy1) / den
      local q = (sy1 - m * sx1) / n
      local y0, y1 = m * c + q, m * d + q
      out.items[#out.items + 1] = { k = "path", d = string.format("M%.3f %.3fL%.3f %.3f", sx(c), sy(y0), sx(d), sy(y1)), stroke = "axis", width = 1.5, dash = "6 4" }
    end
  end
  out.magnets = { { x = ctx.w / 2, y = 0 }, { x = ctx.w, y = ctx.h / 2 }, { x = ctx.w / 2, y = ctx.h }, { x = 0, y = ctx.h / 2 } }
  return out
end
`;
  const FUNCTION_SRC = String.raw`shape = {
  api = 1, name = "Function plot",
  props = {
    { name = "formula", type = "text", default = "sin(x) * exp(-x / 5)", label = "y =" },
    { name = "xmin", type = "number", default = 0, label = "x from" },
    { name = "xmax", type = "number", default = 20, label = "x to" },
    { name = "samples", type = "integer", min = 10, max = 4000, default = 400, label = "Samples" },
    { name = "width", type = "number", min = 0.5, max = 8, step = 0.5, default = 2, label = "Line width" },
    { name = "axes", type = "boolean", default = true, label = "Axes" },
    { name = "grid", type = "boolean", default = true, label = "Grid" },
  },
}

function render(ctx)
  local P, out = ctx.props, { items = {}, labels = {} }
  local it = ctx.lang == "it"
  local f, err = chart.formula(P.formula)
  if not f then error((it and "formula non valida: " or "invalid formula: ") .. tostring(err), 0) end
  local a, b = P.xmin, P.xmax
  if a == b then b = a + 1 end
  if a > b then a, b = b, a end
  -- the samples; values that are not finite numbers break the curve
  local n, xs, ys, vals = P.samples, {}, {}, {}
  for i = 0, n do
    local x = a + (b - a) * i / n
    local ok, y = pcall(f, x)
    y = ok and tonumber(y) or nil
    if y and (y ~= y or y == math.huge or y == -math.huge) then y = nil end
    xs[i + 1], ys[i + 1] = x, y
    if y then vals[#vals + 1] = y end
  end
  if #vals == 0 then error(it and "la formula non ha valori finiti in questo intervallo di x" or "the formula has no finite value in this range of x", 0) end
  -- the y range without the extremes of asymptotes (from the 2nd to the 98th percentile when they are far apart)
  table.sort(vals)
  local lo, hi = vals[1], vals[#vals]
  local plo, phi = vals[math.max(1, math.floor(#vals * 0.02))], vals[math.min(#vals, math.ceil(#vals * 0.98))]
  if (hi - lo) > 20 * math.max(phi - plo, 1e-9) then lo, hi = plo, phi end
  if lo == hi then lo, hi = lo - 1, hi + 1 end
  local size = 0.8
  local _, lh = ctx.measure("Mg", size)
  local box = { x0 = 4, y0 = 4 + lh / 2, x1 = ctx.w - 8, y1 = ctx.h - 4 }
  local ny = math.max(2, math.floor((box.y1 - box.y0) / 40))
  local ylo, yhi, ystep = chart.nice(lo, hi, ny)
  local yt, ydec = chart.ticks(ylo, yhi, ny), chart.decimals(ystep)
  if P.axes then box.x0 = box.x0 + chart.labelWidth(ctx, yt, ydec, size) + 8; box.y1 = box.y1 - lh - 8 end
  if box.x1 - box.x0 < 10 or box.y1 - box.y0 < 10 then return out end
  local sx, sy = chart.scale(a, b, box.x0, box.x1), chart.scale(ylo, yhi, box.y1, box.y0)
  local nx = math.max(2, math.floor((box.x1 - box.x0) / 60))
  local xt, step = chart.ticks(a, b, nx)
  if P.grid then chart.grid(out, box, "left", sy, yt); chart.grid(out, box, "bottom", sx, xt) end
  if P.axes then
    chart.axis(out, ctx, box, "left", sy, yt, ydec, false, size)
    chart.axis(out, ctx, box, "bottom", sx, xt, chart.decimals(step), false, size)
    -- the x axis (y = 0) when it is inside
    if ylo < 0 and yhi > 0 then out.items[#out.items + 1] = { k = "path", d = string.format("M%.3f %.3fH%.3f", box.x0, sy(0), box.x1), stroke = "axis", width = 0.75 } end
  end
  -- the curve, broken where a value is missing or far outside the range
  -- a jump from above the plot to below it (or back) is an asymptote: no line across it
  local span = yhi - ylo
  local p, open, side = path(), false, 0
  for i = 1, #xs do
    local y = ys[i]
    if y and y >= ylo - span and y <= yhi + span then
      local now = y > yhi and 1 or y < ylo and -1 or 0
      if open and now ~= 0 and now == -side then open = false end
      local cy = math.max(box.y0 - 2, math.min(box.y1 + 2, sy(y)))
      if open then p:line(sx(xs[i]), cy) else p:move(sx(xs[i]), cy); open = true end
      side = now
    else open = false; side = 0 end
  end
  out.items[#out.items + 1] = { k = "path", d = p:d(), stroke = "series.1", width = P.width }
  out.magnets = { { x = ctx.w / 2, y = 0 }, { x = ctx.w, y = ctx.h / 2 }, { x = ctx.w / 2, y = ctx.h }, { x = 0, y = ctx.h / 2 } }
  return out
end
`;
  const POLYGON_SRC = String.raw`shape = {
  api = 1, name = "Polygon",
  props = {
    { name = "sides", type = "integer", min = 3, max = 48, default = 6, label = "Sides" },
    { name = "star", type = "boolean", default = false, label = "Star" },
    { name = "inner", type = "number", min = 0.05, max = 1, step = 0.05, default = 0.5, label = "Inner radius" },
    { name = "rotation", type = "angle", default = 0, label = "Rotation" },
  },
}

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h / 2
  local r = math.min(ctx.w, ctx.h) / 2 - 1
  local pts = P.star and geom.star(P.sides, cx, cy, r, P.inner, P.rotation) or geom.polygon(P.sides, cx, cy, r, P.rotation)
  local mags, step = {}, P.star and 4 or 2
  for i = 1, #pts, step do mags[#mags + 1] = { x = pts[i], y = pts[i + 1] } end
  return { items = { { k = "polyline", points = pts, closed = true, fill = "fill", stroke = "stroke" } }, magnets = mags }
end
`;
  // The compartments of a node of a domain profile (themes, docs/PROFILO_LINGUAGGIO.md §8): the app gives the lines
  // of each compartment, already written from the node's attributes, in props.sections; not in the Stencil.
  const COMPARTMENTS_SRC = String.raw`shape = { api = 1, name = "Compartments", props = {} }

local PAD_X, PAD_Y = 8, 4
function render(ctx)
  local S, r = ctx.props.sections or {}, ctx.props.radius or 0
  local _, lh = ctx.measure("Ag", 1)
  local items = { { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, r = r, fill = "fill", stroke = "stroke" } }
  local labels, y = {}, 0
  for i, s in ipairs(S) do
    if i > 1 then items[#items + 1] = { k = "path", d = string.format("M0 %.2f H%.2f", y, ctx.w), stroke = "stroke" } end
    local lines = s.lines or {}
    y = y + PAD_Y
    for _, l in ipairs(lines) do
      local x, anchor = PAD_X, "start"
      if l.c then x, anchor = ctx.w / 2, "middle" end
      labels[#labels + 1] = { k = "text", x = x, y = y + lh / 2, text = l.t, size = 1, anchor = anchor, baseline = "middle", bold = l.b, italic = l.i, fill = "text" }
      y = y + lh
    end
    if #lines == 0 then y = y + lh / 2 end
    y = y + PAD_Y
  end
  local w, h = ctx.w, ctx.h
  return { items = items, labels = labels, magnets = { { x = w / 2, y = 0 }, { x = w, y = h / 2 }, { x = w / 2, y = h }, { x = 0, y = h / 2 } } }
end
`;
  const PRESETS = {
    compartments: {
      version: 1, source: COMPARTMENTS_SRC, size: [160, 80], hidden: true,
      sample: () => ({ columns: [], rows: [] }), props: () => ({ sections: [] }),
      icon: '<svg viewBox="0 0 54 40"><rect x="9" y="4" width="36" height="32" fill="#fff" stroke="#1d1d1f"/><path d="M9 14H45M9 26H45" stroke="#1d1d1f"/></svg>',
    },
    pie: {
      version: 1, source: PIE.replace(/^\n/, ''), size: [260, 200],
      sample: () => ({
        columns: [{ name: 'label', type: 'text' }, { name: 'value', type: 'number' }],
        rows: [[tr('computed.sample.pie.a'), 42], [tr('computed.sample.pie.b'), 27], [tr('computed.sample.pie.c'), 19], [tr('computed.sample.pie.d'), 12]],
      }),
      props: () => ({ inner: 0, start: -90, labels: 'outside', percent: true }),
      icon: '<svg viewBox="0 0 54 40" width="54" height="40"><path d="M27 6A14 14 0 0 1 40.3 24.3L27 20Z" fill="#007aff"/><path d="M40.3 24.3A14 14 0 0 1 20 32.1L27 20Z" fill="#ff9500"/><path d="M20 32.1A14 14 0 0 1 27 6L27 20Z" fill="#34c759"/></svg>',
    },
    bars: {
      version: 1, source: BARS_SRC, size: [300, 200],
      sample: () => ({
        columns: [{ name: 'label', type: 'text' }, { name: '2024', type: 'number' }, { name: '2025', type: 'number' }],
        rows: [['Q1', 12, 15], ['Q2', 18, 21], ['Q3', 9, 14], ['Q4', 16, 19]],
      }),
      props: () => ({ direction: 'vertical', mode: 'grouped', gap: 0.25, axes: true, grid: true, values: false, legend: true }),
      icon: '<svg viewBox="0 0 54 40"><path d="M10 34H46" stroke="#8e8e93"/><rect x="13" y="16" width="5" height="18" fill="#007aff"/><rect x="18" y="10" width="5" height="24" fill="#ff9500"/><rect x="29" y="22" width="5" height="12" fill="#007aff"/><rect x="34" y="14" width="5" height="20" fill="#ff9500"/></svg>',
    },
    lines: {
      version: 1, source: LINES_SRC, size: [300, 200],
      sample: () => ({
        columns: [{ name: 'x', type: 'text' }, { name: tr('computed.sample.lines.a'), type: 'number' }, { name: tr('computed.sample.lines.b'), type: 'number' }],
        rows: [1, 2, 3, 4, 5, 6].map((m, i) => [tr('computed.sample.month.' + m), [12, 15, 14, 19, 23, 26][i], [9, 10, 12, 12, 14, 15][i]]),
      }),
      props: () => ({ points: true, area: false, smooth: false, width: 2, axes: true, grid: true, legend: true }),
      icon: '<svg viewBox="0 0 54 40"><path d="M9 34H47M9 6V34" stroke="#8e8e93"/><path d="M11 28L20 22L28 25L36 14L45 9" fill="none" stroke="#007aff" stroke-width="2"/><path d="M11 31L20 29L28 27L36 25L45 21" fill="none" stroke="#ff9500" stroke-width="2"/></svg>',
    },
    scatter: {
      version: 1, source: SCATTER_SRC, size: [280, 220],
      sample: () => {
        const rows = [];
        for (let i = 0; i < 24; i++) { // two groups along a rising line, the same points every time
          const x = 1 + (i * 7) % 23 + (i % 3) * 0.4, g = i % 2 ? 'B' : 'A';
          rows.push([+x.toFixed(1), +(x * (g === 'A' ? 1.1 : 0.7) + 3 + ((i * 13) % 7) - 3).toFixed(1), null, g]);
        }
        return { columns: [{ name: 'x', type: 'number' }, { name: 'y', type: 'number' }, { name: 'size', type: 'number' }, { name: 'group', type: 'text' }], rows };
      },
      props: () => ({ radius: 4, trend: false, axes: true, grid: true, legend: true }),
      icon: '<svg viewBox="0 0 54 40"><path d="M9 34H47M9 6V34" stroke="#8e8e93"/><g fill="#007aff"><circle cx="15" cy="28" r="2.2"/><circle cx="22" cy="24" r="2.2"/><circle cx="30" cy="18" r="2.2"/><circle cx="41" cy="11" r="2.2"/></g><g fill="#ff9500"><circle cx="18" cy="30" r="2.2"/><circle cx="27" cy="27" r="2.2"/><circle cx="36" cy="22" r="2.2"/><circle cx="44" cy="20" r="2.2"/></g></svg>',
    },
    function: {
      version: 1, source: FUNCTION_SRC, size: [300, 200],
      sample: () => ({ columns: [], rows: [] }),
      props: () => ({ formula: 'sin(x) * exp(-x / 5)', xmin: 0, xmax: 20, samples: 400, width: 2, axes: true, grid: true }),
      icon: '<svg viewBox="0 0 54 40"><path d="M9 20H47M9 6V34" stroke="#8e8e93"/><path d="M10 20C13 4 16 4 19 20S25 32 28 20S33 12 36 20S41 24 46 20" fill="none" stroke="#007aff" stroke-width="2"/></svg>',
    },
    polygon: {
      version: 1, source: POLYGON_SRC, size: [160, 160],
      sample: () => ({ columns: [], rows: [] }),
      props: () => ({ sides: 6, star: false, inner: 0.5, rotation: 0 }),
      fill: '#d6e6ff',
      icon: '<svg viewBox="0 0 54 40"><path d="M27 4L40.9 12V28L27 36L13.1 28V12Z" fill="#d6e6ff" stroke="#1d1d1f"/></svg>',
    },
  };

  window.ComputedPresets = { PRESETS, starter, template };
})();
