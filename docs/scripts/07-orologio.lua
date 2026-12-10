-- 07 · Un orologio: angoli, tacche, testi disposti in cerchio
-- Cosa impari: comporre molte primitive, ruotare punti, usare ctx.measure per dimensionare i numeri.
--
-- Le ore e i minuti sono proprietà: provale con il cursore e guarda le lancette muoversi.
-- ctx.measure(testo, dimensione) restituisce larghezza e altezza di un testo nel font della forma.

shape = {
  api = 1,
  name = { en = "Clock", it = "Orologio" },
  props = {
    { name = "hours", type = "integer", min = 0, max = 23, default = 10, label = { en = "Hours", it = "Ore" } },
    { name = "minutes", type = "integer", min = 0, max = 59, default = 9, label = { en = "Minutes", it = "Minuti" } },
    { name = "numbers", type = "enum", values = { "none", "quarters", "all" }, default = "all",
      labels = { { en = "None", it = "Nessuno" }, { en = "Quarters", it = "Quarti" }, { en = "All", it = "Tutti" } }, label = { en = "Numbers", it = "Numeri" } },
  },
}

-- il punto a distanza r dal centro, all'angolo di un quadrante (0 = le 12, in senso orario)
local function at(cx, cy, r, frac)
  local a = frac * 2 * math.pi - math.pi / 2
  return cx + r * math.cos(a), cy + r * math.sin(a)
end

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h / 2
  local R = math.min(ctx.w, ctx.h) / 2 - 2
  local items, labels = {}, {}
  items[#items + 1] = { k = "ellipse", cx = cx, cy = cy, rx = R, ry = R, fill = "fill", stroke = "stroke", width = 2 }
  -- 60 tacche: più lunghe ogni 5 minuti
  for i = 0, 59 do
    local long = i % 5 == 0
    local x1, y1 = at(cx, cy, R - (long and 10 or 5), i / 60)
    local x2, y2 = at(cx, cy, R - 2, i / 60)
    items[#items + 1] = { k = "path", d = path():move(x1, y1):line(x2, y2):d(), stroke = "stroke", width = long and 2 or 0.75 }
  end
  -- i numeri, a una distanza che tiene conto della loro misura
  if P.numbers ~= "none" then
    local size = math.max(0.6, R / 70)
    local _, th = ctx.measure("12", size)
    for h = 1, 12 do
      if P.numbers == "all" or h % 3 == 0 then
        local x, y = at(cx, cy, R - 14 - th * 0.7, h / 12)
        labels[#labels + 1] = { k = "text", x = x, y = y, text = tostring(h), size = size, anchor = "middle", baseline = "middle", fill = "text" }
      end
    end
  end
  -- le lancette
  local m = P.minutes / 60
  local h = (P.hours % 12 + m) / 12
  local hx, hy = at(cx, cy, R * 0.5, h)
  local mx, my = at(cx, cy, R * 0.78, m)
  items[#items + 1] = { k = "path", d = path():move(cx, cy):line(hx, hy):d(), stroke = "stroke", width = 4 }
  items[#items + 1] = { k = "path", d = path():move(cx, cy):line(mx, my):d(), stroke = "stroke", width = 2.5 }
  items[#items + 1] = { k = "ellipse", cx = cx, cy = cy, rx = 3.5, ry = 3.5, fill = "#ff3b30" }
  return { items = items, labels = labels }
end
