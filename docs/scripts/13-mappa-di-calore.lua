-- 13 · Una mappa di calore: colori calcolati e colonne aggiunte dall'utente
-- Cosa impari: data.extra (l'utente aggiunge colonne numeriche), ctx.columns, colori #rrggbb calcolati,
-- testo ruotato (rotate), il colore del testo scelto per contrasto.
--
-- La prima colonna è il nome della riga; ogni colonna in più (Aggiungi serie) è una colonna della mappa.
-- ctx.columns elenca le colonne nell'ordine della tabella, con il tipo.

shape = {
  api = 1,
  name = { en = "Heat map", it = "Mappa di calore" },
  props = {
    { name = "low", type = "color", default = "#e8f1ff", label = { en = "Low colour", it = "Colore basso" } },
    { name = "high", type = "color", default = "#0a4fb3", label = { en = "High colour", it = "Colore alto" } },
    { name = "values", type = "boolean", default = true, label = { en = "Show values", it = "Mostra valori" } },
  },
  data = { columns = { { name = "row", type = "text" } }, extra = "number" },
}

local function rgb(hex) return tonumber(hex:sub(2, 3), 16), tonumber(hex:sub(4, 5), 16), tonumber(hex:sub(6, 7), 16) end
-- il colore a metà strada (t da 0 a 1) fra due colori
local function mix(a, b, t)
  local r1, g1, b1 = rgb(a)
  local r2, g2, b2 = rgb(b)
  local function c(x, y) return math.floor(x + (y - x) * t + 0.5) end
  return string.format("#%02x%02x%02x", c(r1, r2), c(g1, g2), c(b1, b2)), (c(r1, r2) * 0.3 + c(g1, g2) * 0.59 + c(b1, b2) * 0.11) / 255
end

function render(ctx)
  local P, rows = ctx.props, ctx.data
  local out = { items = {}, labels = {} }
  local cols = {}
  for _, c in ipairs(ctx.columns) do if c.type == "number" then cols[#cols + 1] = c.name end end
  if #rows == 0 or #cols == 0 then return out end
  local lo, hi
  for _, r in ipairs(rows) do for _, c in ipairs(cols) do
    local v = tonumber(r[c])
    if v then lo = lo and math.min(lo, v) or v; hi = hi and math.max(hi, v) or v end
  end end
  if not lo then return out end
  if hi == lo then hi = lo + 1 end
  local size = 0.8
  local rw = 0
  for _, r in ipairs(rows) do rw = math.max(rw, (ctx.measure(tostring(r.row or ""), size))) end
  local hh = 0
  for _, c in ipairs(cols) do hh = math.max(hh, (ctx.measure(c, size))) end
  local x0, y0 = rw + 8, math.min(hh, ctx.h / 3) + 8         -- i nomi delle colonne sono scritti in obliquo
  local cw, ch = (ctx.w - x0) / #cols, (ctx.h - y0) / #rows
  for j, c in ipairs(cols) do
    out.labels[#out.labels + 1] = { k = "text", x = x0 + (j - 0.5) * cw, y = y0 - 4, text = c, size = size, rotate = -35, anchor = "start", baseline = "bottom", fill = "text" }
  end
  for i, r in ipairs(rows) do
    out.labels[#out.labels + 1] = { k = "text", x = x0 - 6, y = y0 + (i - 0.5) * ch, text = tostring(r.row or ""), size = size, anchor = "end", baseline = "middle", fill = "text" }
    for j, c in ipairs(cols) do
      local v = tonumber(r[c])
      local x, y = x0 + (j - 1) * cw, y0 + (i - 1) * ch
      if v then
        local color, light = mix(P.low, P.high, (v - lo) / (hi - lo))
        out.items[#out.items + 1] = { k = "rect", x = x + 1, y = y + 1, w = cw - 2, h = ch - 2, r = 2, fill = color }
        if P.values then
          out.labels[#out.labels + 1] = { k = "text", x = x + cw / 2, y = y + ch / 2, text = ctx.format(v, v % 1 == 0 and 0 or 1), size = size,
            anchor = "middle", baseline = "middle", fill = light > 0.55 and "#1d1d1f" or "#ffffff" }
        end
      else
        out.items[#out.items + 1] = { k = "rect", x = x + 1, y = y + 1, w = cw - 2, h = ch - 2, r = 2, fill = "none", stroke = "muted", width = 0.75, dash = "3 2" }
      end
    end
  end
  return out
end
