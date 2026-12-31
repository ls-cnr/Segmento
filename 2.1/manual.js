// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
(() => {
  const input=document.querySelector('#manual-search'),box=document.querySelector('#search-results');
  if(!input||!box)return;
  input.addEventListener('input',()=>{
    const query=input.value.trim().toLowerCase();box.replaceChildren();box.hidden=!query;
    if(!query)return;
    const terms=query.split(/\s+/),results=(window.SEGMENTO_MANUAL_INDEX||[]).filter(p=>terms.every(t=>(p.title+' '+p.text).toLowerCase().includes(t)));
    const heading=document.createElement('strong');heading.textContent=results.length?`${results.length} chapter${results.length===1?'':'s'} found`:'No chapters found. Try a shorter search.';box.append(heading);
    for(const result of results){const a=document.createElement('a');a.href=result.url;a.textContent=result.title;const text=document.createElement('p');const i=result.text.toLowerCase().indexOf(terms[0]);text.textContent=(i>70?'…':'')+result.text.slice(Math.max(0,i-70),Math.max(0,i-70)+210)+'…';box.append(a,text);}
  });
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.value='';box.hidden=true;input.blur();}});
})();
