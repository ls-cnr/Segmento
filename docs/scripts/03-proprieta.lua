-- 03 · Proprietà modificabili dall'inspector
-- Cosa impari: dichiarare proprietà in shape.props e leggerle in ctx.props.
--
-- Ogni proprietà diventa un campo dell'inspector: number e integer (con min e max diventano un cursore),
-- angle, boolean (casella), enum (menu), color (selettore), text (campo di testo).
-- L'app garantisce che ctx.props abbia sempre un valore valido: il predefinito se manca, i limiti se è fuori.
-- label può essere un testo solo o una tabella { en = …, it = … }, come name; per un enum, labels dà
-- l'etichetta di ogni valore, nello stesso ordine di values.

shape = {
  api = 1,
  name = { en = "Badge", it = "Distintivo" },
  props = {
    { name = "caption", type = "text", default = "NEW", label = { en = "Text", it = "Testo" } },
    { name = "radius", type = "number", min = 0, max = 0.5, step = 0.05, default = 0.25, label = { en = "Corner radius", it = "Raggio angoli" } },
    { name = "accent", type = "color", default = "#ff3b30", label = { en = "Accent", it = "Colore accento" } },
    { name = "stripe", type = "boolean", default = true, label = { en = "Stripe", it = "Banda" } },
    { name = "align", type = "enum", values = { "start", "middle", "end" }, default = "middle",
      labels = { { en = "Left", it = "Sinistra" }, { en = "Centre", it = "Centro" }, { en = "Right", it = "Destra" } },
      label = { en = "Alignment", it = "Allineamento" } },
  },
}

function render(ctx)
  local P = ctx.props
  local r = math.min(ctx.w, ctx.h) * P.radius
  local items = {
    { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, r = r, fill = "fill", stroke = P.accent, width = 2 },
  }
  if P.stripe then
    -- la banda rientra quanto il raggio degli angoli, così resta dentro la forma
    local inset = math.max(6, r)
    items[#items + 1] = { k = "rect", x = inset, y = ctx.h - 10, w = ctx.w - 2 * inset, h = 4, r = 2, fill = P.accent }
  end
  local x = ({ start = 12, middle = ctx.w / 2, ["end"] = ctx.w - 12 })[P.align]
  return {
    items = items,
    labels = { { k = "text", x = x, y = ctx.h / 2, text = P.caption, size = 1.4, bold = true, anchor = P.align, baseline = "middle", fill = P.accent } },
  }
end
