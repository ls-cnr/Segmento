-- 08 · Grafica della tartaruga e ricorsione: il fiocco di Koch
-- Cosa impari: scrivere una piccola "tartaruga" (come in Logo) e usare funzioni ricorsive.
--
-- La tartaruga ha una posizione e una direzione: avanti(n) traccia un segmento, gira(gradi) ruota.
-- Il lato del fiocco di Koch al livello d è fatto da quattro lati del livello d-1, con giri di 60° e 120°.
-- Attenzione al livello: ogni livello moltiplica i segmenti per 4 (al livello 6 sono 12 288).

shape = {
  api = 1,
  name = { en = "Koch snowflake", it = "Fiocco di Koch" },
  props = {
    { name = "depth", type = "integer", min = 0, max = 6, default = 3, label = { en = "Depth", it = "Livello" } },
    { name = "filled", type = "boolean", default = true, label = { en = "Filled", it = "Riempito" } },
  },
}

-- una tartaruga che registra il suo percorso in un path()
local function turtle(x, y, heading)
  local t = { x = x, y = y, heading = heading, p = path():move(x, y) }
  function t.forward(n)
    local a = math.rad(t.heading)
    t.x, t.y = t.x + n * math.cos(a), t.y + n * math.sin(a)
    t.p:line(t.x, t.y)
  end
  function t.turn(deg) t.heading = t.heading + deg end
  return t
end

local function koch(t, len, depth)
  if depth == 0 then t.forward(len); return end
  koch(t, len / 3, depth - 1); t.turn(-60)
  koch(t, len / 3, depth - 1); t.turn(120)
  koch(t, len / 3, depth - 1); t.turn(-60)
  koch(t, len / 3, depth - 1)
end

function render(ctx)
  local P = ctx.props
  -- Il fiocco è largo quanto il lato del triangolo di partenza e alto 4/3 della sua altezza:
  -- il lato più grande che sta nella forma, e il fiocco centrato.
  local side = math.min(ctx.w, ctx.h / (2 / math.sqrt(3))) - 4
  local h = side * math.sqrt(3) / 2
  local x0 = (ctx.w - side) / 2
  local y0 = (ctx.h - h * 4 / 3) / 2 + h / 3     -- la base del triangolo: le punte di sopra stanno h/3 più in alto
  -- si parte dall'angolo in alto a sinistra verso destra; girando di 120° il triangolo punta in basso
  local t = turtle(x0, y0, 0)
  for _ = 1, 3 do koch(t, side, P.depth); t.turn(120) end
  t.p:close()
  return { items = { { k = "path", d = t.p:d(), fill = P.filled and "fill" or "none", stroke = "stroke", width = 1 } } }
end
