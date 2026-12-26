const reducedRotation=matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.deck').forEach(deck=>{
 const slides=[...deck.querySelectorAll('article')], [back,next]=deck.querySelectorAll('button');
 const status=deck.querySelector('output'),controls=deck.querySelector('.controls');
 const toggle=document.createElement('button');
 const menu=document.createElement('select');
 const formats=deck.closest('#formats');
 const delay=formats?5000:4000;
 let current=0,start,timer,visible=false,auto=!reducedRotation.matches;
 deck.setAttribute('role','region');
 deck.setAttribute('aria-roledescription','carousel');
 deck.setAttribute('aria-label',formats?'Import and export':'Charts and functions');
 if(formats){
  menu.setAttribute('aria-label','Choose a file format');
  slides.forEach((slide,i)=>menu.add(new Option(slide.querySelector('figcaption').textContent,i)));
  controls.prepend(menu);
  menu.onchange=()=>show(menu.selectedIndex);
  menu.onblur=()=>schedule();
  menu.onfocus=()=>clearTimeout(timer);
 }
 controls.append(toggle);
 function schedule(){
  clearTimeout(timer);
  if(auto&&visible&&!document.hidden&&!document.querySelector('dialog[open]')&&
     document.activeElement!==menu&&!deck.querySelector('article:focus-within')&&!start)
   timer=setTimeout(()=>show(current+1),delay);
 }
 function show(index){
  current=(index+slides.length)%slides.length;
  slides.forEach((slide,i)=>slide.hidden=i!==current);
  if(formats)menu.selectedIndex=current;
  status.textContent=(current+1)+' / '+slides.length;
  status.setAttribute('aria-label',slides[current].querySelector('h4').textContent);
  schedule();
 }
 function rotate(enabled){
  auto=enabled;
  toggle.textContent=auto?'Ⅱ':'▶';
  toggle.title=auto?'Pause slideshow':'Play slideshow';
  toggle.setAttribute('aria-label',toggle.title);
  status.setAttribute('aria-live',auto?'off':'polite');
  schedule();
 }
 toggle.onclick=()=>rotate(!auto);
 back.onclick=()=>show(current-1);
 next.onclick=()=>show(current+1);
 deck.onkeydown=e=>{
  if(e.target===menu)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();show(current+(e.key==='ArrowRight'?1:-1));
   if(e.target.closest('article'))next.focus({preventScroll:true});
  }
 };
 deck.addEventListener('focusin',schedule);
 deck.addEventListener('focusout',()=>queueMicrotask(schedule));
 deck.addEventListener('touchstart',e=>{start=e.touches[0];schedule()},{passive:true});
 deck.addEventListener('touchcancel',()=>{start=null;schedule()});
 deck.addEventListener('touchend',e=>{
  if(!start)return;
  const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
  start=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*2)show(current-Math.sign(dx));
  else schedule();
 });
 new IntersectionObserver(([entry])=>{
  visible=entry.intersectionRatio>=.4;schedule();
 },{threshold:.4}).observe(deck);
 document.addEventListener('visibilitychange',schedule);
 document.querySelectorAll('dialog').forEach(el=>new MutationObserver(schedule).observe(el,{attributes:true,attributeFilter:['open']}));
 reducedRotation.addEventListener('change',()=>rotate(!reducedRotation.matches));
 rotate(auto);show(0);
});
