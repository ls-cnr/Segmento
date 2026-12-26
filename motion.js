(()=>{
 const ns='http://www.w3.org/2000/svg',ink='#172c49';
 const part=(root,type,attrs)=>{
  const el=document.createElementNS(ns,type);root.append(el);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  return el;
 };
 const unit=x=>Math.min(1,Math.max(0,x));
 const ease=x=>{const t=unit(x);return t*t*(3-2*t)};
 const shift=(el,x)=>el.setAttribute('transform','translate('+x+' 0)');
 function schedule(svg){
  const at=x=>svg.querySelector('[transform="translate('+x+')"]');
  const build=at('344 393').querySelector('path'),summary=at('261 260.5').querySelector('path');
  const test=at('593 521'),milestone=at('657 582');
  const lines=svg.querySelectorAll('.obj.line'),dock=lines[3].querySelectorAll('path');
  const grip=part(svg,'g',{});
  part(grip,'circle',{r:16,fill:'#8560d7',opacity:.25});
  part(grip,'circle',{r:7,fill:ink,stroke:'white','stroke-width':3});
  const flag=part(grip,'g',{});
  part(flag,'rect',{x:-51,y:-51,width:102,height:33,rx:9,fill:ink});
  const label=part(flag,'text',{x:0,y:-29,fill:'white','font-size':17,'font-weight':600,'text-anchor':'middle'});
  return t=>{
   const dx=83*(ease((t-1)/1.6)-ease((t-5.3)/1.4));
   build.setAttribute('transform','scale('+(1+dx/249)+' 1)');
   summary.setAttribute('transform','scale('+(1+dx/415)+' 1)');
   test.setAttribute('transform','translate('+(593+dx)+' 521)');
   milestone.setAttribute('transform','translate('+(657+dx)+' 582)');
   shift(lines[1],dx);shift(lines[4],dx);shift(dock[1],dx);
   dock[0].setAttribute('d','M510 473H522V537H'+(583+dx));
   grip.setAttribute('transform','translate('+(593+dx)+' 409)');
   grip.setAttribute('opacity',ease((t-.3)/.45)*(1-ease((t-6.7)/.5)));
   label.textContent=dx>42?'4 weeks':'3 weeks';
  };
 }
 function math(svg){
  const source='N_{t+1}=N_t+R_t-D_t', [formula,result]=svg.querySelectorAll('.math');
  const edit=part(svg,'g',{});
  part(edit,'rect',{x:316,y:190,width:520,height:99,rx:15,fill:ink});
  const input=part(edit,'text',{x:340,y:251,fill:'#e4efff','font-family':'monospace','font-size':36});
  const caret=part(edit,'rect',{y:216,width:4,height:43,fill:'#a9e8d5'});
  return t=>{
   const a=ease((t-.45)/.45)*(1-ease((t-4.1)/.4));
   edit.setAttribute('opacity',a);formula.setAttribute('opacity',1-a);
   input.textContent=source.slice(0,Math.floor(source.length*unit((t-1)/2.45)));
   caret.setAttribute('x',345+input.getComputedTextLength());
   caret.setAttribute('opacity',t<3.45||Math.cos(t*10)>0?1:0);
   result.setAttribute('opacity',1-ease((t-.45)/.45)+ease((t-4.85)/.55));
  };
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const demos=[];let active,chosen,last,frame;
 const demosById={
  0:[schedule,7.6,'Extend the build by one week'],
  1:[math,7.6,'From LaTeX to a formula'],
  4:[svg=>sourceDemo(svg,4,part,ease),9.5,'YAML → Goal model'],
  9:[svg=>workspaceDemo(svg,part,ease),18.5,'Draw and style a connection'],
  10:[svg=>sourceDemo(svg,2,part,ease),10,'Lua → Bike station']
 };
 document.querySelectorAll('figure[data-motion]').forEach(figure=>{
  const i=Number(figure.dataset.motion),svg=figure.querySelector('svg');
  if(i===10)svg.innerHTML='<g class="layer" transform="translate(-39 -342) scale(2.13)"></g>';
  else if(i!==9)svg.innerHTML=window.featureArt[i===4?2:i];
  const [init,duration,title]=demosById[i],draw=init(svg);
  const caption=document.createElement('figcaption'),btn=document.createElement('button'),label=document.createElement('span');
  label.textContent=title;
  caption.append(label,btn);figure.append(caption);
  let t=0,paused=reduced.matches;
  function paint(time,still){const message=draw(time,still);if(i===9)label.textContent=message}
  const demo={svg,btn,get ready(){return !paused&&t<duration},
   step(dt){t=Math.min(duration,t+dt);paint(t)},
   update(){btn.textContent=active===demo?'Ⅱ Pause':t>=duration?'↻ Replay':t?'▶ Resume':'▶ Play'}};
  demos.push(demo);
  btn.onclick=()=>{paused=active===demo;if(t>=duration)t=0;chosen=demo;sync()};
  function reset(){paused=reduced.matches;t=0;paint(duration,true);demo.update()}
  reduced.addEventListener('change',()=>{reset();sync()});reset();
 });
 function tick(now){
  active.step(last?Math.min(.1,(now-last)/1000):0);last=now;
  if(active.ready)frame=requestAnimationFrame(tick);else sync();
 }
 function sync(){
  let best=null,dist=Infinity;
  if(!document.hidden&&!document.querySelector('dialog[open]')){
   for(const demo of demos){
    const {top,bottom,height}=demo.svg.getBoundingClientRect();
    if(!height||Math.min(innerHeight,bottom)-Math.max(top,0)<.36*Math.min(innerHeight,height))continue;
    const d=chosen===demo?-1:Math.abs(top+bottom-innerHeight);
    if(d<dist){best=demo;dist=d}
   }
  }
  if(best!==chosen)chosen=null;
  const next=best?.ready?best:null;
  if(active!==next){cancelAnimationFrame(frame);active=next;last=0;if(active)frame=requestAnimationFrame(tick)}
  demos.forEach(d=>d.update());
 }
 addEventListener('scroll',sync,{passive:true});addEventListener('resize',sync);
 document.addEventListener('visibilitychange',sync);
 document.querySelectorAll('dialog,details').forEach(el=>new MutationObserver(sync).observe(el,{attributes:true,attributeFilter:['open']}));
 sync();
})();
