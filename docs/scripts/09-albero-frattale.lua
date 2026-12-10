-- 09 · Un albero frattale con il caso: numeri casuali ripetibili
-- Cosa impari: la ricorsione su rami, math.random e il seme (seed), lo spessore che cambia col livello.
--
-- math.random è "con seme": lo stesso script disegna sempre lo stesso albero, anche su un altro computer,
-- e lo stesso albero torna uguale dopo aver salvato e riaperto. Per un altro albero cambia la proprietà seed:
-- l'app la passa al generatore dei numeri casuali.

shape = {
  api = 1,
  name = { en = "Fractal tree", it = "Albero frattale" },
  props = {
    { name = "depth", type = "integer", min = 1, max = 11, default = 8, label = { en = "Depth", it = "Livelli" } },
    { name = "spread", type = "angle", default = 25, label = { en = "Spread", it = "Apertura" } },
    { name = "chaos", type = "number", min = 0, max = 1, step = 0.05, default = 0.35, label = { en = "Randomness", it = "Casualità" } },
    { name = "seed", type = "integer", min = 1, max = 9999, default = 7, label = { en = "Seed", it = "Seme" } },
  },
}

function render(ctx)
  local P, items = ctx.props, {}
  local function jitter(x) return x * (1 + P.chaos * (math.random() * 2 - 1)) end
  local function branch(x, y, len, heading, level)
    local a = math.rad(heading)
    local x2, y2 = x + len * math.cos(a), y + len * math.sin(a)
    items[#items + 1] = {
      k = "path", d = path():move(x, y):line(x2, y2):d(),
      stroke = level > 2 and "stroke" or "#34c759",    -- le foglie (gli ultimi due livelli) in verde
      width = math.max(0.5, level * 0.9),
    }
    if level > 1 then
      branch(x2, y2, jitter(len * 0.72), heading - jitter(P.spread), level - 1)
      branch(x2, y2, jitter(len * 0.72), heading + jitter(P.spread), level - 1)
    end
  end
  -- il tronco parte dal centro in basso e sale (-90°: verso l'alto)
  branch(ctx.w / 2, ctx.h, ctx.h * 0.28, -90, P.depth)
  return { items = items, magnets = { { x = ctx.w / 2, y = ctx.h } } }
end
