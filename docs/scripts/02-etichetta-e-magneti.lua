-- 02 · Un'etichetta al centro e quattro magneti
-- Cosa impari: testi (labels), ellissi, il colore "text" e i magneti a cui agganciare le linee.
--
-- I testi vanno in labels: size è in em (1 = la dimensione del font della forma, inspector ▸ Testo).
-- anchor dice dove sta x rispetto al testo (start, middle, end); baseline dove sta y (top, middle, bottom).
-- I magneti sono punti nel riquadro della forma: l'app li sposta, ridimensiona e ruota insieme alla forma.

shape = {
  api = 1,
  name = { en = "Labelled circle", it = "Cerchio con etichetta" },
}

function render(ctx)
  local cx, cy = ctx.w / 2, ctx.h / 2
  return {
    items = {
      { k = "ellipse", cx = cx, cy = cy, rx = ctx.w / 2 - 1, ry = ctx.h / 2 - 1, fill = "fill", stroke = "stroke", width = 1.5 },
    },
    labels = {
      { k = "text", x = cx, y = cy, text = "Segmento", size = 1.2, bold = true, anchor = "middle", baseline = "middle", fill = "text" },
    },
    -- in alto, a destra, in basso, a sinistra
    magnets = { { x = cx, y = 0 }, { x = ctx.w, y = cy }, { x = cx, y = ctx.h }, { x = 0, y = cy } },
  }
end
