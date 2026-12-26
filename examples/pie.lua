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
