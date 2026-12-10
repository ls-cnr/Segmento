-- 14 · Un componente per i diagrammi: porte dai dati, magneti con un nome
-- Cosa impari: una forma pensata per essere collegata. Le righe della tabella sono le porte d'ingresso e
-- d'uscita; ogni porta è un magnete, quindi le linee si agganciano proprio lì e seguono la forma.
-- Mette insieme quasi tutto: proprietà, dati, misura dei testi, primitive diverse, magneti calcolati.

shape = {
  api = 1,
  name = { en = "Component", it = "Componente" },
  props = {
    { name = "title", type = "text", default = "OrderService", label = { en = "Name", it = "Nome" } },
    { name = "stereotype", type = "text", default = "service", label = { en = "Stereotype", it = "Stereotipo" } },
    { name = "accent", type = "color", default = "#007aff", label = { en = "Accent", it = "Colore accento" } },
  },
  data = { columns = { { name = "port", type = "text" }, { name = "side", type = "text" } } },  -- side: in oppure out
}

function render(ctx)
  local P, rows = ctx.props, ctx.data
  local items, labels, magnets = {}, {}, {}
  local size = 0.85
  local _, lh = ctx.measure("Mg", 1)
  local head = lh * 2 + 10
  -- il corpo e l'intestazione
  items[#items + 1] = { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, r = 6, fill = "fill", stroke = P.accent, width = 1.5 }
  items[#items + 1] = { k = "path", d = path():move(0, head):line(ctx.w, head):d(), stroke = P.accent, width = 1 }
  -- l'icona dei componenti UML, in alto a destra
  local ix, iy = ctx.w - 22, 8
  items[#items + 1] = { k = "rect", x = ix, y = iy, w = 14, h = 16, fill = "fill", stroke = P.accent, width = 1 }
  items[#items + 1] = { k = "rect", x = ix - 3, y = iy + 3, w = 6, h = 3, fill = "fill", stroke = P.accent, width = 1 }
  items[#items + 1] = { k = "rect", x = ix - 3, y = iy + 10, w = 6, h = 3, fill = "fill", stroke = P.accent, width = 1 }
  labels[#labels + 1] = { k = "text", x = ctx.w / 2, y = 6, text = "«" .. P.stereotype .. "»", size = size, italic = true, anchor = "middle", baseline = "top", fill = "muted" }
  labels[#labels + 1] = { k = "text", x = ctx.w / 2, y = head - 6, text = P.title, bold = true, anchor = "middle", baseline = "bottom", fill = "text" }
  -- le porte: ingressi a sinistra, uscite a destra, distribuite sotto l'intestazione
  local ins, outs = {}, {}
  for _, r in ipairs(rows) do
    if tostring(r.side or ""):lower() == "out" then outs[#outs + 1] = r.port else ins[#ins + 1] = r.port end
  end
  local function place(list, left)
    for i, name in ipairs(list) do
      local y = head + (ctx.h - head) * i / (#list + 1)
      local x = left and 0 or ctx.w
      items[#items + 1] = { k = "rect", x = x - 5, y = y - 5, w = 10, h = 10, fill = left and "fill" or P.accent, stroke = P.accent, width = 1.25 }
      labels[#labels + 1] = { k = "text", x = left and 10 or ctx.w - 10, y = y, text = tostring(name or ""), size = size, anchor = left and "start" or "end", baseline = "middle", fill = "text" }
      magnets[#magnets + 1] = { x = x, y = y }
    end
  end
  place(ins, true)
  place(outs, false)
  return { items = items, labels = labels, magnets = magnets }
end
