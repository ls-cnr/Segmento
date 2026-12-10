-- 11 · Un indicatore (gauge) con la libreria: chart.arc e le soglie
-- Cosa impari: usare la libreria di Segmento (chart.arc, chart.scale), colori calcolati, testi grandi.
--
-- chart.arc(cx, cy, r0, r1, a0, a1) restituisce il tracciato di un anello fra due angoli (in radianti).
-- chart.scale(d0, d1, r0, r1) trasforma un valore da un intervallo all'altro.
-- Il colore della lancetta dipende dalla soglia: verde, arancio, rosso.

shape = {
  api = 1,
  name = { en = "Gauge", it = "Indicatore" },
  props = {
    { name = "value", type = "number", min = 0, max = 100, step = 1, default = 68, label = { en = "Value", it = "Valore" } },
    { name = "warn", type = "number", min = 0, max = 100, step = 1, default = 60, label = { en = "Warning from", it = "Attenzione da" } },
    { name = "alarm", type = "number", min = 0, max = 100, step = 1, default = 85, label = { en = "Alarm from", it = "Allarme da" } },
    { name = "unit", type = "text", default = "%", label = { en = "Unit", it = "Unità" } },
  },
}

local GREEN, ORANGE, RED = "#34c759", "#ff9500", "#ff3b30"

function render(ctx)
  local P = ctx.props
  local cx, cy = ctx.w / 2, ctx.h * 0.62
  local R = math.min(ctx.w / 2, ctx.h * 0.6) - 4
  -- l'arco va dal basso a sinistra al basso a destra passando per l'alto: 240° in tutto
  -- (gli angoli crescono in senso orario, perché la y cresce verso il basso)
  local a0, a1 = math.rad(150), math.rad(390)
  local angle = chart.scale(0, 100, a0, a1)
  local items, labels = {}, {}
  local warn, alarm = math.min(P.warn, P.alarm), math.max(P.warn, P.alarm)
  local bands = { { 0, warn, GREEN }, { warn, alarm, ORANGE }, { alarm, 100, RED } }
  for _, b in ipairs(bands) do
    if b[2] > b[1] then
      items[#items + 1] = { k = "path", d = chart.arc(cx, cy, R * 0.78, R, angle(b[1]), angle(b[2])), fill = b[3], opacity = 0.85 }
    end
  end
  -- la lancetta
  local v = math.max(0, math.min(100, P.value))
  local a = angle(v)
  local tip = path():move(cx + R * 0.9 * math.cos(a), cy + R * 0.9 * math.sin(a))
    :line(cx + 5 * math.cos(a + math.pi / 2), cy + 5 * math.sin(a + math.pi / 2))
    :line(cx + 5 * math.cos(a - math.pi / 2), cy + 5 * math.sin(a - math.pi / 2)):close()
  local color = v >= alarm and RED or v >= warn and ORANGE or GREEN
  items[#items + 1] = { k = "path", d = tip:d(), fill = color }
  items[#items + 1] = { k = "ellipse", cx = cx, cy = cy, rx = 7, ry = 7, fill = "stroke" }
  labels[#labels + 1] = { k = "text", x = cx, y = cy + R * 0.38, text = ctx.format(v, 0) .. " " .. P.unit, size = math.max(1, R / 40), bold = true, anchor = "middle", baseline = "middle", fill = color }
  return { items = items, labels = labels }
end
