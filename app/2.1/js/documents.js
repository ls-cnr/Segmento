/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

/* Document tabs. The SVG editor remains the single active view; state and history belong to each tab. */
(function () {
  const A=window.App,M=window.Model;
  const fields=['doc','ci','activeLayerId','selection','focusGroup','selPoint','styles','tool','sticky','zoom','showRulers','showGrid','showPageBreaks','smartGuidesOn','dirty','filePath','fileHandle','fileCreated'];
  let entries=[],active=null,next=0,busy=null,restoring=false;
  const original={};
  function capture(){
    const tab=entries.find(t=>t.id===active);if(!tab)return;
    for(const k of fields)tab[k]=A[k];
    tab.undo=M.History.undo.slice();tab.redo=M.History.redo.slice();
  }
  function refresh(){A.syncWindow();A.notify({tabs:true,canvasSwitch:true});}
  function activate(id){
    if(busy||id===active)return false;
    const target=entries.find(t=>t.id===id);if(!target)return false;
    A.commitTextEdit();Tools.current?.leave?.();capture();
    restoring=true;
    try{
      active=id;for(const k of fields)A[k]=target[k];
      M.History.undo.length=0;M.History.redo.length=0;
      M.History.undo.push(...target.undo);M.History.redo.push(...target.redo);
      document.body.classList.toggle('no-rulers',!A.showRulers);document.body.dataset.tool=A.tool;
      A.ghost='';A.smartGuides=null;A.hoverTarget=null;A.marquee=null;
      if(window.ModernUI?.ready)ModernUI.resetSelectionView();
      A.changed({canvasSwitch:true,clean:true});refresh();
    }finally{restoring=false;}
    return true;
  }
  function newTab(){
    if(busy)return false;
    A.commitTextEdit();Tools.current?.leave?.();capture();
    active='doc-tab-'+(++next);entries.push({id:active,undo:[],redo:[]});
    original.blankDocument.call(A);A.tool=Tools.HOME;A.sticky=false;A.showRulers=window.ViewPrefs?ViewPrefs.rulers():!!A.defaults?.view?.showRulers;document.body.classList.toggle('no-rulers',!A.showRulers);document.body.dataset.tool=Tools.HOME;
    if(next>1)A.doc.title=I18n.t('doc.untitledN',{n:next});capture();
    if(window.ModernUI?.ready)ModernUI.resetSelectionView();
    refresh();return active;
  }
  // Opens an .oc file (bytes) in a tab: the one of the same file if it is open, else a new one (the empty
  // untouched tab is reused). A file that cannot be read leaves the tabs as they are.
  async function open(bytes,path,handle,name){
    if(busy){await busy;return open(bytes,path,handle,name);}
    capture();
    const existing=entries.find(t=>(path&&t.filePath===path)||(handle&&t.fileHandle===handle));
    if(existing){activate(existing.id);return true;}
    let res;
    try{res=await A.readBytes(bytes,path||handle?.name||name);}catch(e){alert(`“${String(path||handle?.name||name||I18n.t('doc.untitled')).split(/[\\/]/).pop().replace(/\.(oc|ogclone|graffle)$/i,'')}” ${e.ogclone||e.graffle?e.message:I18n.t('doc.cannotOpen',{message:e.message})}`);return false;}
    capture();
    if(!A.isPristine()||A.allObjects().length||A.doc.canvases.length>1)newTab();
    // an imported .graffle file is a new document: no file of its own, the name for its title only
    const ok=res.imported?original.loadDocument.call(A,res,null,null,path||handle?.name||name):original.loadDocument.call(A,res,path,handle,name);if(window.ModernUI?.ready)ModernUI.resetSelectionView();capture();refresh();A.applyView();return ok;
  }
  function askClose(tab){
    return new Promise(resolve=>{
      const shade=document.createElement('div');shade.className='modal-shade tab-close-dialog';
      const box=document.createElement('div');box.className='modal tab-close-card';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');
      const title=document.createElement('h2');title.textContent=I18n.t('doc.saveChangesTitle',{title:tab.doc.title});box.append(title);
      const p=document.createElement('p');p.textContent=I18n.t('doc.unsavedChanges');box.append(p);
      const actions=document.createElement('div');actions.className='tab-close-actions';
      const finish=value=>{document.removeEventListener('keydown',onKey,true);shade.remove();resolve(value);};
      const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish('cancel');}};
      for(const [text,value]of [[I18n.t('common.cancel'),'cancel'],[I18n.t('doc.dontSave'),'discard'],[I18n.t('doc.save'),'save']]){
        const b=document.createElement('button');b.textContent=text;b.className=value==='save'?'primary':'';b.onclick=()=>finish(value);actions.append(b);
      }
      box.append(actions);shade.append(box);document.body.append(shade);document.addEventListener('keydown',onKey,true);actions.firstElementChild.focus();
    });
  }
  async function close(id){
    if(busy)return false;
    if(id===active)A.commitTextEdit();capture();
    const tab=entries.find(t=>t.id===id);if(!tab)return false;
    if(tab.dirty){
      const choice=await askClose(tab);if(choice==='cancel')return false;
      if(choice==='save'){
        if(id!==active)activate(id);
        if(!await A.saveFile())return false;
      }
    }
    const index=entries.indexOf(tab);if(index<0)return false;
    if(id===active){
      if(entries.length===1){entries=[];active=null;newTab();A.forgetImages(entries);return true;}
      // Do not write the just-closed state back when activating the next tab.
      entries.splice(index,1);active=null;activate(entries[Math.min(index,entries.length-1)].id);
    }else{entries.splice(index,1);refresh();}
    A.forgetImages(entries);
    return true;
  }
  async function saveAllBeforeClose(){
    if(busy)await busy;
    A.commitTextEdit();capture();const previous=active;
    for(const tab of [...entries])if(tab.dirty){activate(tab.id);if(!await A.saveFile()){if(previous!==active)activate(previous);return false;}}
    if(previous!==active)activate(previous);return true;
  }
  const D=window.Documents={
    get ready(){return entries.length>0;},get activeId(){return active;},get saving(){return !!busy;},
    list(){capture();return entries.slice();},activate,newTab,open,close,saveAllBeforeClose,
    init(){
      if(entries.length)return;
      for(const k of ['blankDocument','loadDocument','saveFile'])original[k]=A[k];
      active='doc-tab-'+(++next);entries.push({id:active,undo:[],redo:[]});capture();
      A.newDocument=()=>newTab();
      A.blankDocument=function(){const result=original.blankDocument.call(A);if(window.ModernUI?.ready){A.showRulers=window.ViewPrefs?ViewPrefs.rulers():!!A.defaults?.view?.showRulers;document.body.classList.toggle('no-rulers',!A.showRulers);ModernUI.resetSelectionView();}capture();return result;};
      A.saveFile=function(...args){
        if(busy)return busy;
        busy=original.saveFile.apply(A,args).finally(()=>{busy=null;capture();refresh();});
        refresh();return busy;
      };
      A.syncWindow=function(){
        if(!restoring)capture();
        const dirty=entries.some(t=>t.dirty),count=entries.length;
        document.title=A.doc.title+(A.dirty?I18n.t('doc.editedSuffix'):'');
        if(window.native)native.setState({edited:dirty,filePath:A.filePath,title:count>1?I18n.t('doc.titleWithCount',{title:A.doc.title,n:count}):A.doc.title,pristine:count===1&&A.isPristine()});
      };
      window.addEventListener('beforeunload',e=>{capture();if(entries.some(t=>t.dirty)){e.preventDefault();e.returnValue='';}});
      if(window.native?.onNew)native.onNew(()=>newTab());
      window.addEventListener('keydown',e=>{
        if(!(e.metaKey||e.ctrlKey))return;
        if(e.key.toLowerCase()==='w'&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();close(active);}
      },true);
      refresh();
    }
  };
})();
