-- 12 · Un diagramma di Gantt: scale, fasce e assi della libreria
-- Cosa impari: chart.scale, chart.band, chart.ticks, chart.axis per costruire un grafico da zero;
-- colonne di tipo diverso; la stessa forma ridisegnata quando cambia la misura.
--
-- Ogni riga della tabella è un'attività con inizio e fine (in giorni, settimane… come preferisci).
-- La colonna "done" (0–1) disegna la parte già svolta.

shape = {
  api = 1,
  name = { en = "Gantt chart", it = "Diagramma di Gantt" },
  props = {
    { name = "grid", type = "boolean", default = true, label = { en = "Grid", it = "Griglia" } },
    { name = "progress", type = "boolean", default = true, label = { en = "Progress", it = "Avanzamento" } },
  },
  data = { columns = {
    { name = "task", type = "text" }, { name = "start", type = "number" },
    { name = "finish", type = "number" }, { name = "done", type = "number" },
  } },
}

function render(ctx)
  local P, rows = ctx.props, ctx.data
  local out = { items = {}, labels = {} }
  if #rows == 0 then return out end
  local size = 0.8
  local _, lh = ctx.measure("Mg", size)
  -- a sinistra lo spazio per il nome più lungo, in basso per l'asse
  local namew = 0
  for _, r in ipairs(rows) do namew = math.max(namew, (ctx.measure(tostring(r.task or ""), size))) end
  local box = { x0 = namew + 10, y0 = 2, x1 = ctx.w - 8, y1 = ctx.h - lh - 10 }
  -- l'intervallo del tempo: dal primo inizio all'ultima fine, allargato a tacche "belle"
  local lo, hi = chart.extent(rows, "start")
  local _, hi2 = chart.extent(rows, "finish")
  lo, hi = lo or 0, math.max(hi or 1, hi2 or 1)
  local n = math.max(2, math.floor((box.x1 - box.x0) / 50))
  local t0, t1, step = chart.nice(lo, hi, n)
  local x = chart.scale(t0, t1, box.x0, box.x1)
  chart.axis(out, ctx, box, "bottom", x, chart.ticks(t0, t1, n), chart.decimals(step), P.grid, size)
  local band = chart.band(#rows, box.y0, box.y1, 0.35)
  for i, r in ipairs(rows) do
    local y, h = band(i)
    local s, f = tonumber(r.start), tonumber(r.finish)
    out.labels[#out.labels + 1] = { k = "text", x = box.x0 - 6, y = y + h / 2, text = tostring(r.task or ""), size = size, anchor = "end", baseline = "middle", fill = "text" }
    if s and f and f > s then
      out.items[#out.items + 1] = { k = "rect", x = x(s), y = y, w = x(f) - x(s), h = h, r = 3, fill = "series." .. i, opacity = P.progress and 0.35 or 1 }
      local d = math.max(0, math.min(1, tonumber(r.done) or 0))
      if P.progress and d > 0 then
        out.items[#out.items + 1] = { k = "rect", x = x(s), y = y, w = (x(f) - x(s)) * d, h = h, r = 3, fill = "series." .. i }
      end
    end
  end
  return out
end
