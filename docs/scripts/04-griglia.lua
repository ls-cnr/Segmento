-- 04 · Cicli: una griglia di celle
-- Cosa impari: i cicli for, le proprietà intere e il calcolo delle posizioni.
--
-- Con righe e colonne nell'inspector la griglia si adatta alla misura della forma.
-- Le celle "a scacchiera" usano due colori della forma: "fill" e "muted" (un grigio tenue).

shape = {
  api = 1,
  name = { en = "Grid", it = "Griglia" },
  props = {
    { name = "rows", type = "integer", min = 1, max = 30, default = 4, label = { en = "Rows", it = "Righe" } },
    { name = "cols", type = "integer", min = 1, max = 30, default = 6, label = { en = "Columns", it = "Colonne" } },
    { name = "gap", type = "number", min = 0, max = 20, step = 1, default = 4, label = { en = "Gap", it = "Spazio" } },
    { name = "checker", type = "boolean", default = true, label = { en = "Checkerboard", it = "Scacchiera" } },
  },
}

function render(ctx)
  local P, items = ctx.props, {}
  local cw = (ctx.w - P.gap * (P.cols - 1)) / P.cols
  local ch = (ctx.h - P.gap * (P.rows - 1)) / P.rows
  for r = 1, P.rows do
    for c = 1, P.cols do
      local dark = P.checker and (r + c) % 2 == 0
      items[#items + 1] = {
        k = "rect",
        x = (c - 1) * (cw + P.gap), y = (r - 1) * (ch + P.gap), w = cw, h = ch, r = 2,
        fill = dark and "muted" or "fill", stroke = "stroke", width = 0.75,
      }
    end
  end
  return { items = items }
end
