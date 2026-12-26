// Only the packaged examples can be requested. Never open an arbitrary URL.
(async()=>{
 const id=new URLSearchParams(location.search).get('example');
 if(!/^map-[12]-[0-3]$/.test(id)&&!['bars','classes','activity','function','basics','logo','docks','bike-sharing','overview','goal','gantt','architecture','sequence','fleet','station'].includes(id))return;
 const ext=id==='bike-sharing'?'.graffle':'.oc';
 const base='../../examples/'+id;
 try{
  let bytes;
  if(location.protocol==='file:'){
   // file: pages cannot fetch local files. The staging script embeds identical bytes.
   await new Promise((ok,fail)=>{
    const script=document.createElement('script');
    script.src=base+'.js';script.onload=ok;script.onerror=fail;document.head.append(script);
   });
   bytes=Uint8Array.from(atob(window.bikeSample),c=>c.charCodeAt(0));
   delete window.bikeSample;
  }else{
   const response=await fetch(base+ext);
   if(!response.ok)throw Error(response.statusText);
   bytes=new Uint8Array(await response.arrayBuffer());
  }
  if(await Documents.open(bytes,null,null,id==='logo'?'Segmento logo.oc':id==='bike-sharing'?id+ext:'Bike sharing - '+id+ext)){
   if(id==='docks'){
    const params=new URLSearchParams(location.search);
    const props=App.allObjects().find(o=>o.computed).computed.props;
    const bikes=Number(params.get('bikes')),accent=params.get('accent');
    if(params.has('bikes')&&Number.isInteger(bikes)&&bikes>=0&&bikes<=12)props.bikes=bikes;
    if(['Mint','Sky','Lilac'].includes(accent))props.accent=accent;
    App.changed();await Computed.refresh(App.doc);
   }
   requestAnimationFrame(()=>requestAnimationFrame(()=>App.zoomFit()));
  }
 }catch(e){console.error(e);alert('Unable to open this example. Download the sample file and open it in Segmento.')}
})();
