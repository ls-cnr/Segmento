const q=s=>document.querySelector(s),world=q('#world'),viewer=q('.viewer');
const scheme=matchMedia('(prefers-color-scheme: dark)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
function syncBrand(){q('link[rel=icon]').href=scheme.matches?'app-icon-dark.png':'app-icon.png'}
scheme.onchange=syncBrand;syncBrand();
const names=['Overview','Goal model','Gantt','Architecture','Sequence','Pie chart','Math formulas'];
const samples=['overview','goal','gantt','architecture','sequence','fleet','station'];
const tips=['','Edit the goals and their AND relationship.','Change a task duration or dependency.','Move a service and follow its connections.','Edit participants and messages.','Change the chart data to update the slices.','Select a formula to edit its LaTeX source.'];
const intro=q('#hint').textContent;
function showExample(){
 q('#hint').textContent=tips[current]||intro;
 q('#edit').textContent=current?'Open in Segmento ↗':'Open full canvas ↗';
 q('#edit').href='app/2.0/index.html?example='+samples[current];
 q('#download').href='examples/'+samples[current]+'.oc';
}
const views=[[2592,1466,5400],[842,494,1690],[2592,494,1690],[4342,494,1690],[4342,2440,1690],[2592,2440,1690],[842,2440,1690]];
let current=0,pos=views[0],frame,timer,running=false;
showExample();
function draw([x,y,w]){
 pos=[x,y,w];const h=w*9/16;
 world.setAttribute('viewBox',[x-w/2,y-h/2,w,h].join(' '));
}
function stop(){running=false;clearTimeout(timer);q('#play').textContent='▶ Play tour'}
function go(i,auto=false){
 if(!auto)stop();
 cancelAnimationFrame(frame);
 current=(i+views.length)%views.length;
 document.querySelectorAll(".hitbox").forEach((el,j)=>el.classList.toggle("active",j+1===current));
 showExample();
 const target=views[current],start=pos,t0=performance.now(),duration=reduce.matches?0:1450;
 q('#label').textContent=names[current];
 document.querySelectorAll('.jump button').forEach((el,j)=>el.setAttribute('aria-pressed',j+1===current));
 function tick(now){
  const t=duration?Math.min(1,Math.max(0,(now-t0)/duration)):1;
  const u=t*t*(3-2*t);
  const v=start.map((a,j)=>a+(target[j]-a)*u);
  v[2]+=Math.sin(Math.PI*u)**2*Math.hypot(start[0]-target[0],start[1]-target[1])*.48;
  draw(v);
  if(t<1)frame=requestAnimationFrame(tick);
  else if(auto&&running){
   if(!current)stop();
   else timer=setTimeout(()=>go(current+1,true),4900);
  }
 }
 tick(t0)
}
views.slice(1).forEach(([x,y],j)=>{
 const image=document.createElementNS(world.namespaceURI,'image');
 image.setAttribute('href','examples/'+samples[j+1]+'.svg');
 image.setAttribute('x',x-755);
 image.setAttribute('y',y-430);
 image.setAttribute('width',1510);
 image.setAttribute('height',860);
 q('#diagrams').append(image);
 const rect=document.createElementNS(world.namespaceURI,'rect');
 for(const [k,v] of Object.entries({x:x-780,y:y-439,width:1560,height:878,rx:25,class:'hitbox'}))rect.setAttribute(k,v);
 rect.onclick=()=>go(current===j+1?0:j+1);
 world.append(rect);
 const btn=document.createElement('button');btn.textContent=names[j+1];btn.onclick=()=>go(j+1);q('.jump').append(btn);
});
q('#play').onclick=()=>{if(running)return stop();running=true;q('#play').textContent='Ⅱ Pause';go(current===6?1:current+1,true)};
q('#back').onclick=()=>go(current-1);
q('#next').onclick=()=>go(current+1);
q('#all').onclick=()=>go(0);
function expand(){
 const large=viewer.classList.toggle('large');
 q('#expand').textContent=large?'×':'⛶';
 q('#expand').setAttribute('aria-label',q('#expand').title=large?'Close expanded view':'Expand tour');
}
q('#expand').onclick=expand;
viewer.onkeydown=e=>{
 if(e.key==='Escape'&&viewer.classList.contains('large'))expand();
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1))}
};
q('#edit').onclick=q('#download').onclick=stop;
document.onvisibilitychange=()=>{if(document.hidden)stop()};
draw(pos);
function openPanel(id){
 const panel=document.getElementById(id+'-dialog');
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
 if(id==='film')panel.querySelector('video').play().catch(()=>{});
}
for(const id of ['tour','versions','film']){
 const panel=q('#'+id+'-dialog');
 document.querySelectorAll('a[href="#'+id+'"]').forEach(a=>a.onclick=e=>{e.preventDefault();openPanel(id)});
 panel.addEventListener('close',()=>{if(id==='tour'){stop();if(viewer.classList.contains('large'))expand()}});
 panel.addEventListener('cancel',e=>{if(viewer.classList.contains('large')){e.preventDefault();expand()}});
 if(location.hash==='#'+id)openPanel(id);
}
if(location.hash==='#rules')q('#rules').closest('details').open=true;

document.querySelector('#film-dialog').addEventListener('close',()=>document.querySelector('#film-dialog video').pause());
