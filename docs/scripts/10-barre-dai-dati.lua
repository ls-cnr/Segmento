-- 10 · Leggere una tabella dati: un grafico a barre scritto a mano
-- Cosa impari: dichiarare le colonne in shape.data, leggere ctx.data, scalare i valori, ctx.format.
--
-- Le colonne dichiarate compaiono nell'inspector come tabella: si modificano le celle o si incolla da un
-- foglio di calcolo. ctx.data è una lista di righe; ogni riga ha i campi con i nomi delle colonne.
-- ctx.format(n, decimali) scrive il numero come nella lingua dell'interfaccia (virgola in italiano).
-- Per un grafico vero c'è il preset «Grafico a barre»: questo esempio mostra le idee di base.

shape = {
  api = 1,
  name = { en = "Simple bars", it = "Barre semplici" },
  props = {
    { name = "decimals", type = "integer", min = 0, max = 3, default = 1, label = { en = "Decimals", it = "Decimali" } },
  },
  data = { columns = { { name = "label", type = "text" }, { name = "value", type = "number" } } },
}

function render(ctx)
  local P, rows = ctx.props, ctx.data
  local items, labels = {}, {}
  if #rows == 0 then
    return { labels = { { k = "text", x = ctx.w / 2, y = ctx.h / 2, text = "—", anchor = "middle", baseline = "middle", fill = "muted" } } }
  end
  -- il valore più grande decide la scala
  local max = 0
  for _, r in ipairs(rows) do max = math.max(max, tonumber(r.value) or 0) end
  if max == 0 then max = 1 end
  local _, lh = ctx.measure("Mg", 0.85)
  local top, bottom = lh + 4, ctx.h - lh - 6        -- spazio per i valori sopra e i nomi sotto
  local step = ctx.w / #rows
  for i, r in ipairs(rows) do
    local v = math.max(0, tonumber(r.value) or 0)
    local bh = (bottom - top) * v / max
    local x = (i - 1) * step + step * 0.15
    items[#items + 1] = { k = "rect", x = x, y = bottom - bh, w = step * 0.7, h = bh, fill = "series." .. i }
    labels[#labels + 1] = { k = "text", x = x + step * 0.35, y = bottom - bh - 3, text = ctx.format(v, P.decimals), size = 0.85, anchor = "middle", baseline = "bottom", fill = "text" }
    labels[#labels + 1] = { k = "text", x = x + step * 0.35, y = bottom + 4, text = tostring(r.label or ""), size = 0.85, anchor = "middle", baseline = "top", fill = "text" }
  end
  items[#items + 1] = { k = "path", d = path():move(0, bottom):line(ctx.w, bottom):d(), stroke = "axis", width = 1 }
  return { items = items, labels = labels }
end
