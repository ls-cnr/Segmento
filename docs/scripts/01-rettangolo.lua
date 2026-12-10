-- 01 · Il primo script: un rettangolo
-- Cosa impari: la struttura minima di uno script, cioè la tabella shape e la funzione render(ctx).
--
-- render(ctx) riceve la misura della forma (ctx.w, ctx.h) e restituisce le cose da disegnare.
-- Le coordinate partono da 0,0 in alto a sinistra e arrivano a ctx.w,ctx.h in basso a destra.
-- "fill" e "stroke" non sono colori fissi: sono i colori della forma (inspector ▸ Riempimento e Tratto).

shape = {
  api = 1,
  name = { en = "Rectangle", it = "Rettangolo" },
}

function render(ctx)
  return {
    items = {
      { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, fill = "fill", stroke = "stroke", width = 1 },
    },
  }
end
