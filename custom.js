// Illustrative excerpts, followed by the corresponding Segmento SVG exports.
window.sourceDemo=function(svg,index,part,ease){
 const lua=index===2,accent=lua?'#a9e8d5':'#d6c5ff';
 const lines=lua?[
  'local n = ctx.props.bikes',
  'for i = 1, 12 do',
  '  local color = i <= n',
  '    and accent or "#394964"',
  '  rect(32 + (i-1)*40, 193,',
  '       35, 47, 7, color)',
  'end'
 ]:[
  'edges:',
  '  realizes:',
  '    from: [Task]',
  '    to: [Goal]',
  '  decomposes:',
  '    from: [Goal]',
  '    to: [Goal]',
  '    multipart: true'
 ];
 const layer=svg.querySelector('.layer');
 const editor=part(svg,'g',{'aria-hidden':'true','font-family':'Menlo, monospace','font-size':40,fill:'#f6f9ff'});
 part(editor,'rect',{x:0,y:148,width:1152,height:585,fill:'#172238'});
 part(editor,'text',{x:55,y:224,fill:accent,'font-size':32}).textContent=lua?'docks.lua  ·  excerpt':'goal-model.yaml  ·  excerpt';
 part(editor,'path',{d:'M55 260H1097',stroke:'#42526b','stroke-width':2});
 const code=lines.map((line,i)=>{
  const y=310+i*53;
  part(editor,'text',{x:54,y,fill:'#8698b7','font-size':30}).textContent=i+1;
  const el=part(editor,'text',{x:122,y,fill:lua?(i===0||i===7?accent:'#fff'):line.includes('[')?'#fff':accent});
  el.style.whiteSpace='pre';
  return el;
 });
 const caret=part(editor,'rect',{width:5,height:46,fill:accent});
 const total=lines.join('').length;
 const opacity=(el,n)=>el.setAttribute('opacity',n);
 let previous;
 return (t,still)=>{
  if(still)t=13;
  const progress=Number(t>=5);
  opacity(editor,1-progress);opacity(layer,progress);
  if(t<5.4){
   let count=Math.floor(total*Math.min(1,Math.max(0,(t-.28)/3.55))),row=0;
   lines.forEach((line,i)=>{
    const value=line.slice(0,Math.max(0,count));
    if(code[i].textContent!==value)code[i].textContent=value;
    if(count>0)row=i;
    count-=line.length;
   });
   caret.setAttribute('x',126+code[row].getComputedTextLength());
   caret.setAttribute('y',274+row*53);
   opacity(caret,t<3.65||Math.cos(t*9)>0?1:0);
  }
  if(lua&&progress){
   const count=4+Math.round(4*ease((t-5.7)/2.8));
   if(count!==previous){layer.innerHTML=window.dockFrames[count];previous=count}
  }
 };
};
