-- 05 · Trigonometria: un poligono regolare con un magnete per vertice
-- Cosa impari: math.cos e math.sin, le polilinee (polyline) e i magneti calcolati.
--
-- I vertici stanno su un cerchio: l'angolo del vertice i è rotazione + i × 360° / lati.
-- points è una lista piatta { x1, y1, x2, y2, … }; closed = true chiude la figura.
-- (Segmento ha anche geom.polygon, che fa lo stesso calcolo: qui lo scriviamo a mano per capirlo.)

shape = {
  api = 1,
  name = { en = "Regular polygon", it = "Poligono regolare" },
  props = {
    { name = "sides", type = "integer", min = 3, max = 24, default = 5, label = { en = "Sides", it = "Lati" } },
    { name = "rotation", type = "angle", default = 0, label = { en = "Rotation", it = "Rotazione" } },
  },
}

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h / 2
  local rx, ry = ctx.w / 2 - 1, ctx.h / 2 - 1      -- un'ellisse, così il poligono riempie anche una forma non quadrata
  local points, magnets = {}, {}
  for i = 0, P.sides - 1 do
    local a = math.rad(P.rotation - 90 + i * 360 / P.sides)   -- -90: il primo vertice in alto
    local x, y = cx + rx * math.cos(a), cy + ry * math.sin(a)
    points[#points + 1] = x
    points[#points + 1] = y
    magnets[#magnets + 1] = { x = x, y = y }
  end
  return {
    items = { { k = "polyline", points = points, closed = true, fill = "fill", stroke = "stroke", width = 1.5 } },
    magnets = magnets,
  }
end
