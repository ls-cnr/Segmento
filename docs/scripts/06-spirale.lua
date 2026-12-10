-- 06 · Curve parametriche: una spirale con path()
-- Cosa impari: il costruttore path() (move, line, close, poi d()) e il campionamento di una curva.
--
-- Una curva si disegna calcolando tanti punti vicini e unendoli con segmenti.
-- Più campioni = curva più liscia (e più lavoro: c'è un limite di 200 ms per esecuzione).

shape = {
  api = 1,
  name = { en = "Spiral", it = "Spirale" },
  props = {
    { name = "turns", type = "number", min = 1, max = 20, step = 0.5, default = 5, label = { en = "Turns", it = "Giri" } },
    { name = "kind", type = "enum", values = { "archimedean", "logarithmic" }, default = "archimedean",
      labels = { { en = "Archimedean", it = "Archimedea" }, { en = "Logarithmic", it = "Logaritmica" } }, label = { en = "Kind", it = "Tipo" } },
    { name = "width", type = "number", min = 0.5, max = 8, step = 0.5, default = 2, label = { en = "Line width", it = "Spessore" } },
  },
}

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h / 2
  local R = math.min(ctx.w, ctx.h) / 2 - P.width
  local steps = math.floor(P.turns * 90)
  local p = path()
  for i = 0, steps do
    local t = i / steps                      -- da 0 a 1 lungo la spirale
    local a = t * P.turns * 2 * math.pi
    local r
    if P.kind == "archimedean" then r = R * t
    else r = R * (math.exp(3 * t) - 1) / (math.exp(3) - 1) end
    local x, y = cx + r * math.cos(a), cy + r * math.sin(a)
    if i == 0 then p:move(x, y) else p:line(x, y) end
  end
  return { items = { { k = "path", d = p:d(), stroke = "stroke", width = P.width } } }
end
