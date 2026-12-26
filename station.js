(()=>{
 const slider=document.querySelector('#bike-count'),art=document.querySelector('#station-art');
 const colors={Mint:'#a9e8d5',Sky:'#bedaff',Lilac:'#d6c5ff'};
 function update(){
  const n=slider.valueAsNumber,accent=document.querySelector('input[name=accent]:checked').value;
  art.innerHTML=window.dockFrames[n].replaceAll(colors.Mint,colors[accent]);
  art.setAttribute('aria-label','Riverside, '+n+' bikes and '+(12-n)+' free docks');
  document.querySelector('#bike-number').value=n+' / 12';
  document.querySelector('#open-station').href='app/2.0/index.html?example=docks&bikes='+n+'&accent='+accent;
 }
 slider.oninput=update;
 document.querySelectorAll('input[name=accent]').forEach(r=>r.onchange=update);
 update();
})();
