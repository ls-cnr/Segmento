-- Segmento 2.0 · a reusable bike station with twelve docking points
shape = {
  api = 1, name = "Bike station",
  props = {
    { name = "bikes", type = "integer", min = 0, max = 12, step = 1, default = 8, label = "Available bikes" },
    { name = "accent", type = "enum", values = {"Mint", "Sky", "Lilac"}, default = "Mint", label = "Accent" }
  }
}

function render(ctx)
  local colors = { Mint = "#a9e8d5", Sky = "#bedaff", Lilac = "#d6c5ff" }
  local accent = colors[ctx.props.accent] or colors.Mint
  local n = math.max(0, math.min(12, ctx.props.bikes or 8))
  local sx, sy = ctx.w/540, ctx.h/272
  local scale = math.min(sx,sy)
  local items, labels = {}, {}
  local function rect(x,y,w,h,r,c)
    items[#items+1] = {k="rect",x=x*sx,y=y*sy,w=w*sx,h=h*sy,r=r*scale,fill=c}
  end
  local function label(x,y,t,z,c)
    labels[#labels+1] = {k="text",x=x*sx,y=y*sy,text=t,size=z*scale,bold=true,anchor="start",baseline="middle",fill=c}
  end
  rect(0,0,540,272,24,"#172238")
  label(32,43,"Riverside",1.65,"#ffffff")
  label(32,106,tostring(n)..(n==1 and " bike" or " bikes"),2.7,accent)
  label(33,152,tostring(12-n)..(n==11 and " free dock" or " free docks"),1.15,"#dbe5f4")
  for _,x in ipairs({371,469}) do
    items[#items+1]={k="ellipse",cx=x*sx,cy=114*sy,rx=31*scale,ry=31*scale,stroke=accent,width=5*scale,fill="none"}
  end
  local function line(points)
    local p=path():move(points[1]*sx,points[2]*sy)
    for i=3,#points,2 do p:line(points[i]*sx,points[i+1]*sy) end
    items[#items+1]={k="path",d=p:d(),stroke=accent,width=5*scale,fill="none"}
  end
  line({371,114,399,73,420,114,371,114})
  line({420,114,455,73,399,73,392,59})
  line({379,59,405,59})
  line({469,114,450,54,473,54})
  for i=1,12 do rect(32+(i-1)*40,193,35,47,7,i<=n and accent or "#394964") end
  return {items=items,labels=labels}
end
