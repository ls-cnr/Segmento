(()=>{
 const lab=document.querySelector('#rules');
 const get=selector=>lab.querySelector(selector);
 function sync(){
  const required=Number(get(':checked[name=minimum]').value);
  const bikes=get('#link-bikes').checked,docks=get('#link-docks').checked;
  const count=Number(bikes)+Number(docks),mask=Number(bikes)+2*Number(docks);
  const id='map-'+required+'-'+mask;
  const state=window.mapStates[id],status=get('.rule-status');
  get('#rule-count').textContent=required;
  get('#map-art').innerHTML=state.svg;
  get('#map-art').setAttribute('aria-label','Show a live map supports '+([bikes&&'Find a bike',docks&&'Find a free dock'].filter(Boolean).join(' and ')||'no goals'));
  status.classList.toggle('warning',state.warning);
  const missing=required-count;
  status.textContent=state.warning?'⚠  '+count+' linked · Connect '+missing+' more goal'+(missing===1?'':'s')+'.':'✓  Rule satisfied · '+count+' goal'+(count===1?'':'s')+' linked.';
  get('#open-map').href='app/2.0/index.html?example='+id;
  get('#save-map').href='examples/'+id+'.yaml';
 }
 lab.addEventListener('change',sync);sync();
})();
