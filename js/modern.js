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

/* Modern presentation layer. Property controls and commands reuse the editor's existing handlers. */
(function(){
  const A=App,M=Model,R=Render,I=Icons,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  // the layout operations as tiles of the command bar: their icons, and their names without the leading sign
  const LB_ICON={'add-node':'plus','add-child':'addChild','add-sibling':'addSibling','lane-add':'lane','pool-add':'lanes','pool-remove':'poolOff','compact':'compact','branch-axis':'branchAxis','collapse':'collapse','lane-detach':'laneDetach','gantt-task':'ganttTask','gantt-summary':'ganttSummary','gantt-milestone':'ganttMilestone','gantt-excel':'ganttExcel','mermaid':'mermaid','gantt-collapse':'collapse'};
  const opText=(t)=>String(t).replace(/^[＋+⇲⤒⇹]\s*/,'');
  const esc=R.esc,icon=n=>`<span class="ms" aria-hidden="true">${n}</span>`;
  const P=()=>UI.parts;
  const tr=I18n.t,tx=I18n.text,ta=I18n.attr;
  const headKindsAll=Inspector.HEADS;
  // Optional properties made of several sections: "+ Testo" on a shape, "+ Sagoma" (outline, fill, stroke) on a text.
  const paneGroups={'text-group':{panes:['font','textpos'],after:'stroke'},'outline-group':{panes:['shape','fill','stroke'],after:'geometry'}};
  // The sections each kind of selection shows, in order, are its layout in the registry of kinds (Kinds.layout,
  // phase C4); the sections themselves are descriptions in js/inspector.js.
  // Inspector section titles: js/locales, keys pane.<section id>.
  const paneKey=id=>'pane.'+(id==='layer-props'?'layer':id),paneName=id=>I18n.has(paneKey(id))?tr(paneKey(id)):id;
  /* Open/closed inspector sections, remembered across sessions for each kind of selection:
   * shape, line, text, group (groups and combined shapes), multi (multiple selection). All open by default except
   * Geometria and Connessioni. */
  const PANE_MEMORY='omniclone.inspectorPanes',CLOSED_BY_DEFAULT=['geometry','connections','line-connections'];
  const paneMemory=(()=>{try{const v=JSON.parse(localStorage.getItem(PANE_MEMORY));return v&&typeof v==='object'?v:{};}catch(e){return {};}})();
  const savePaneMemory=()=>{try{localStorage.setItem(PANE_MEMORY,JSON.stringify(paneMemory));}catch(e){}};
  const paneOpen=(cat,id,def)=>paneMemory[cat]?.[id]??def??!CLOSED_BY_DEFAULT.includes(id);
  const rememberPane=(cat,id,open)=>{if(!cat||!id)return;(paneMemory[cat]||(paneMemory[cat]={}))[id]=open;};
  let paneMap=new Map(),initialKind='',inspectorKey='',panelRevision='',stencilKey='',commands=[],lastTool='',layersTab='layers',raf=0;
  const extraPanes=new Set(),toolbarHost=()=>$('#toolbar');
  // The inspector's action buttons (data-modern-action) and the commands they run (js/commands.js, phase C2).
  const MODERN_ACTIONS={'detach-from':'line.detachFrom','detach-to':'line.detachTo','hub-add':'multipart.addBranch','multipart-join':'multipart.join','computed-convert':'computed.convert','computed-edit':'computed.editScript','group':'arrange.group','ungroup':'arrange.ungroup','restore-shapes':'shape.restore','diagram-edit':'diagram.editParts','diagram-convert':'diagram.convert','exit-focus':'diagram.exitParts','script-profile':'script.editProfile','script-update':'script.updateProfile','script-lib-save':'script.saveToLibrary','script-export':'script.exportProfile','script-restyle':'script.restyle','uml-reverse':'line.reverse','reset-all-inheritance':'inheritance.resetAll','push-all-inheritance':'inheritance.pushAll','draw-on-layer':'layer.drawOn','duplicate-layer':'layer.duplicate','delete-layer':'layer.delete','link-end-sizes':'line.linkEndSizes','guides':'sidebar.guides','outline':'sidebar.outline'};
  const modern=window.ModernUI={actions:MODERN_ACTIONS,ready:false,panelName:null,entity:null,stencilSelection:null,inspectorOverride:null,
    resetSelectionView(){this.entity=null;this.layerId=null;this.stencilSelection=null;this.inspectorOverride=null;},
    refresh(){if(!this.ready)return;window.UI?.parts?.refreshScriptPalette?.();this.toolbar();this.sidebar();this.inspector();this.status();},
    init(){
      if(this.ready)return;
      document.body.classList.add('modern');document.documentElement.dataset.theme='light';
      A.showRulers=window.ViewPrefs?ViewPrefs.rulers():false;A.showInspector=true;A.showSidebar=false;document.body.classList.add('no-sidebar');document.body.classList.toggle('no-rulers',!A.showRulers);document.body.classList.remove('no-inspector');
      // Preserve the actual, event-bound controls while reorganising their presentation.
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),stencil=$('#stencil-browser'),pool=document.createElement('div');pool.id='property-store';pool.hidden=true;
      for(const pane of $$('.pane',ins)){paneMap.set(pane.dataset.pane,pane);pool.append(pane);const title=$('.pane-title',pane);if(I18n.has(paneKey(pane.dataset.pane))){title.dataset.i18n=paneKey(pane.dataset.pane);title.textContent=paneName(pane.dataset.pane);}}
      scroll.replaceChildren();ins.append(pool);
      $$('[data-cmd="combine"]',ins).forEach(b=>{b.disabled=true;b.title=tr('group.combineSoon');});
      // the sections of the modern inspector only, built from their descriptions (js/inspector.js, phase C4)
      for(const s of Inspector.list({page:null}))if(!paneMap.has(s.id)){const el=Inspector.build(s.id);pool.append(el);paneMap.set(s.id,el);}
      paneMap.get('font').querySelector('.pane-body').insertAdjacentHTML('beforeend',`<div class="irow tm-not-latex"><span class="ilabel"${tx('font.lineHeight')}</span><span class="ictl"><span class="num"><input type="number" min="0.5" max="4" step="0.1" data-k="font.lineHeight"${ta('aria-label','font.lineHeightAria')}><span class="unit">×</span></span></span></div>`);
      for(const key of ['tail','head','headScale']){const el=$(`[data-k="${key}"]`,paneMap.get('line'));if(el)paneMap.get('arrows').querySelector('.pane-body').append(el.closest('.irow'));}
      const arrowPane=paneMap.get('arrows'),arrowBody=$('.pane-body',arrowPane);
      const headKinds=headKindsAll;
      for(const end of ['tail','head']){
        const select=$(`[data-k="${end}"]`,arrowPane),row=select.closest('.irow');
        select.dataset.i18nAriaLabel=end==='tail'?'arrow.tailKind':'arrow.headKind';
        for(const option of select.options)if(headKinds.includes(option.value))option.dataset.i18n='arrow.heads.'+option.value;
        select.hidden=true;select.setAttribute('aria-hidden','true');select.tabIndex=-1;
        select.before(Object.assign(document.createElement('button'),{className:'arrow-combobox',type:'button'}));
        const preview=select.previousElementSibling;preview.dataset.arrowPreview=end;preview.setAttribute('role','combobox');preview.dataset.i18nAriaLabel=end==='tail'?'arrow.tailKind':'arrow.headKind';preview.setAttribute('aria-haspopup','listbox');preview.setAttribute('aria-controls','arrow-options-'+end);preview.setAttribute('aria-expanded','false');
        const choices=document.createElement('div');choices.className='arrow-choices';choices.hidden=true;choices.dataset.arrowChoices=end;choices.id='arrow-options-'+end;choices.setAttribute('role','listbox');choices.dataset.i18nAriaLabel=end==='tail'?'arrow.tailKinds':'arrow.headKinds';
        choices.innerHTML=headKinds.map(kind=>`<button type="button" role="option" data-arrow-end="${end}" data-arrow-kind="${kind}"${ta('title','arrow.heads.'+kind)}${ta('aria-label','arrow.heads.'+kind)}>${this.arrowPreview(kind,end)}<span${tx('arrow.heads.'+kind)}</span></button>`).join('');row.after(choices);
      }
      const sizeRow=$('[data-k="headScale"]',arrowPane).closest('.irow');$('.ilabel',sizeRow).dataset.i18n='arrow.headSizeShort';
      $('.ictl',sizeRow).insertAdjacentHTML('beforeend','<span class="num"><input type="number" min="0.5" max="3" step="0.1" data-k="headScale" data-i18n-aria-label="arrow.headSize"><span class="unit">×</span></span>');
      $('[type="range"]',sizeRow).dataset.i18nAriaLabel='arrow.headSize';
      const tailSize=sizeRow.cloneNode(true);$('.ilabel',tailSize).dataset.i18n='arrow.tailSizeShort';$$('[data-k]',tailSize).forEach(el=>{el.dataset.k='tailScale';el.dataset.i18nAriaLabel='arrow.tailSize';});sizeRow.after(tailSize);tailSize.insertAdjacentHTML('afterend',`<div class="irow"><span class="ilabel"${tx('arrow.sizes')}</span><button class="push end-size-link" data-modern-action="link-end-sizes" aria-pressed="false">${icon('lock_open')}<span data-end-size-state${tx('arrow.independent')}</span></button></div>`);
      // Reverse / swap ends is a command of the bar (line.swapEnds): the inspector keeps only properties
      $('[data-cmd="reverseLine"]',paneMap.get('line')).closest('.irow').remove();
      
      const magnets=$('[data-k="magnets"]',paneMap.get('connections'));paneMap.get('magnets').querySelector('.pane-body').append(magnets.closest('.irow'));
      stencil.classList.remove('ins-page');$('#sidebar').append(stencil);stencil.hidden=true;
      const rail=document.createElement('nav');rail.id='tool-rail';rail.dataset.i18nAriaLabel='rail.aria';$('.main').prepend(rail);
      rail.innerHTML=`<div class="rail-tools">${[['select','near_me'],['shape','shapes'],['line','conversion_path'],['pen',''],['multipart',''],['text','title']].map(([id,ic])=>`<button class="rail-item" data-tool="${id}" data-rail-tool="${id}"${ta('title','rail.'+id+'Title')}>${id==='multipart'?window.Icons.multipart:id==='pen'?window.Icons.polyline:id==='line'?window.Icons.arrowLine:icon(ic)}<span${tx('rail.'+id)}</span></button>`).join('')}<button class="rail-item" data-rail-object aria-haspopup="true"${ta('title','rail.objectTitle')}>${icon('schema')}<span${tx('rail.object')}</span></button><button class="rail-item" data-rail-model aria-haspopup="true"${ta('title','rail.modelTitle')}>${window.Icons.model}<span${tx('rail.model')}</span></button><button class="rail-item" data-tool="computed" data-rail-tool="computed" aria-haspopup="true"${ta('title','rail.computedTitle')}>${window.Icons.computed}<span${tx('rail.computed')}</span></button></div><div class="rail-panels"><span class="rail-caption"${tx('rail.panels')}</span>${[['layers','layers'],['stencil','category'],['styles','palette'],['commands','menu']].map(([id,ic])=>`<button class="rail-item" data-rail-panel="${id}">${icon(ic)}<span${tx('panel.'+id)}</span></button>`).join('')}</div>`;
      rail.ondblclick=e=>{const tool=e.target.closest('[data-rail-tool]');if(tool)A.setTool(tool.dataset.railTool,true);};
      // Model and Computed: the tool is on with the last choice, and the list of what they insert opens next to the button
      rail.onclick=e=>{if(e.target.closest('[data-rail-object]')){this.objectFlyout();return;}const model=e.target.closest('[data-rail-model]');if(model){this.resetSelectionView();A.objectKind='script';A.setTool('object');this.refresh();window.Chooser?.flyout('meta',model);return;}const tool=e.target.closest('[data-rail-tool]'),panel=e.target.closest('[data-rail-panel]');if(tool){this.resetSelectionView();A.setTool(tool.dataset.railTool);this.refresh();if(tool.dataset.railTool==='computed')window.Chooser?.flyout('script',tool);}if(panel){if(panel.dataset.railPanel==='layers')layersTab='layers';this.panel(this.panelName===panel.dataset.railPanel?null:panel.dataset.railPanel);}};
      const panelHeader=document.createElement('div');panelHeader.id='modern-panel-head';panelHeader.innerHTML=`<strong${tx('panel.layers')}</strong><button class="icon-button"${ta('title','common.search')} data-panel-search>${icon('search')}</button>`;
      $('#sidebar').prepend(panelHeader);
      const content=document.createElement('div');content.id='modern-panel-content';$('#sidebar').append(content);
      panelHeader.onclick=()=>{$(this.panelName==='stencil'?'#stencil-search':this.panelName==='commands'?'#command-search':'#sb-search')?.focus();};
      const footer=document.createElement('div');footer.id='layer-actions';footer.innerHTML=['area','layer','duplicate','lock','delete'].map(id=>`<button data-layer-action="${id}"${ta('title','layers.footer.'+id)}>${icon({area:'note_add',layer:'layers',duplicate:'content_copy',lock:'lock',delete:'delete'}[id])}<span${tx('layers.footer.'+id)}</span></button>`).join('');$('#sidebar').append(footer);
      footer.onclick=e=>{const b=e.target.closest('[data-layer-action]');if(!b)return;switch(b.dataset.layerAction){case'area':A.addCanvas();this.selectEntity('area');break;case'layer':A.addLayer();break;case'duplicate':A.selection.length?A.duplicate():A.duplicateLayer();break;case'lock':if(A.selection.length)A.lockSelection(!A.selectedObjects().every(o=>A.isLocked(o)));else{A.checkpoint();const l=A.activeLayer();l.locked=!l.locked;if(l.locked)A.activeLayerId=A.writableLayer()?.id??l.id;A.changed();}break;case'delete':A.selection.length?A.deleteSelection():A.deleteLayer();}}
      $('#sb-body').addEventListener('click',e=>{
        if(e.target.closest('[data-lt],[data-toggle-canvas],[data-toggle-layer]'))return;
        if(e.target.closest('[data-entity="document"]')){e.stopImmediatePropagation();this.selectEntity('document');return;}
        const layerRow=e.target.closest('.layer-row');
        if(layerRow&&!e.target.closest('[data-toggle-layer],[data-lt],input')){
          e.stopImmediatePropagation();
          if(+layerRow.dataset.ci!==A.ci)A.switchCanvas(+layerRow.dataset.ci);
          const layer=A.canvas().layers.find(l=>l.id===layerRow.dataset.layer);if(!layer)return;
          // The pencil only chooses the drawing layer; the rest of the row selects the layer (and draws on it unless locked).
          if(e.target.closest('[data-draw-layer]')){this.drawOn(layer);return;}
          if(!layer.locked)A.activeLayerId=layer.id;
          this.selectEntity('layer',layer.id);return;
        }
        const row=e.target.closest('.canvas-row');if(row&&!e.target.closest('[data-toggle-canvas]')){e.stopImmediatePropagation();A.switchCanvas(+row.dataset.ci);this.selectEntity('area');}
      },true);
      const select=A.select.bind(A);A.select=(...args)=>{this.resetSelectionView();select(...args);};
      const beginTextEdit=A.beginTextEdit.bind(A);A.beginTextEdit=(o,field)=>{if(o?.type==='line'&&!A.isLocked(o))extraPanes.add(o.id+':label');const result=beginTextEdit(o,field);if(o?.type==='line'&&A.editingId===o.id){this.inspector();paneMap.get('label').classList.remove('collapsed');paneMap.get('font').classList.remove('collapsed');}return result;};
      const setTool=A.setTool.bind(A);A.setTool=(...args)=>{this.inspectorOverride=null;this.stencilSelection=null;this.entity=null;if(['shape','line','multipart','text','pen','object','computed'].includes(args[0])&&args[0]!==A.tool)A.select([]);if(args[0]!=='object')$('#object-flyout')?.remove();$('#chooser-flyout')?.remove();setTool(...args);this.inspector();};
      const scroller=$('#scroller');scroller.addEventListener('scroll',()=>this.context(),{passive:true});
      const label=document.createElement('button');label.id='area-caption';label.className='area-caption';label.onclick=()=>this.selectEntity('area');$('#stage').prepend(label);
      // the command bar at the top (js/commandbar.js): the commands of the selection, the complex object, the keys
      const cbar=document.createElement('div');cbar.id='command-bar';cbar.hidden=true;cbar.setAttribute('role','toolbar');cbar.dataset.i18nAriaLabel='cb.aria';
      cbar.innerHTML='<div class="cb-commands" id="command-row"></div><div class="cb-hints" id="command-hints" aria-live="polite"></div>';$('.editor').append(cbar);
      const lbar=document.createElement('div');lbar.id='layout-bar';lbar.hidden=true;lbar.setAttribute('role','group');lbar.dataset.i18nAriaLabel='layoutBar.aria';$('#command-hints',cbar).before(lbar);
      window.CommandBar?.init();
      // the layout's parameters live in the inspector (a section at the top), its operations in the command bar
      const lpar=document.createElement('section');lpar.id='layout-params';lpar.className='ins-section layout-params';lpar.hidden=true;lpar.setAttribute('role','group');
      for(const lbar of [cbar.querySelector('#layout-bar'),lpar]){
      lbar.addEventListener('change',e=>{const k=e.target.dataset.layoutK;if(!k)return;if(e.target.type==='range'){e.target._live=false;return;}A.setLayoutParam(A.workingLayoutLayer(),k,e.target.type==='checkbox'?e.target.checked:e.target.value);});
      // sliders: the diagram follows while dragging, a single ⌘Z step for the whole drag
      lbar.addEventListener('input',e=>{const el=e.target,k=el.dataset.layoutK,layer=A.workingLayoutLayer();if(el.type!=='range'||!k||!layer)return;if(!el._live){A.checkpoint();el._live=true;}const t=A.layoutParamTarget(layer,k);t.obj[t.key]=+el.value;const out=$(`[data-layout-out="${k}"]`,lbar);if(out)out.textContent=window.ModernUI.sliderText(+el.value,el.dataset.unit);A.changed();});
      lbar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.layoutSet){const [k,v]=b.dataset.layoutSet.split(':');Commands.run('layout.set',k,v);}else if(b.dataset.layoutOp){const id='layout.'+b.dataset.layoutOp;if(Commands.has(id))Commands.run(id);else A.layoutOp(b.dataset.layoutOp);}});
      lbar.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.layoutK){e.target.blur();}if(!e.metaKey&&!e.ctrlKey)e.stopPropagation();});
      }
      const multi=document.createElement('div');multi.id='selection-chips';$('#ins-heading').after(multi);scroll.before(lpar);
      const add=document.createElement('div');add.id='add-properties';scroll.after(add);
      ins.addEventListener('click',e=>{
        if(e.target.closest('.pane > header')&&this.paneCategory){for(const p of $$('.ins-scroll > .pane',ins))rememberPane(this.paneCategory,p.dataset.pane,!p.classList.contains('collapsed'));savePaneMemory();}
        const chip=e.target.closest('[data-add-property]');if(chip){const id=chip.dataset.addProperty;for(const o of A.selectedObjects())extraPanes.add(o.id+':'+id);if(!A.selection.length)extraPanes.add('tool:'+id);for(const pid of paneGroups[id]?.panes||[id]){paneMap.get(pid)?.classList.remove('collapsed');rememberPane(this.paneCategory,pid,true);}savePaneMemory();if(id==='text-group'&&A.selection.length===1&&!A.isLocked(A.selectedObjects()[0])){this.inspector();A.beginTextEdit(A.selectedObjects()[0]);return;}if(id==='shadow')P().applyAll('shadow.type','drop');if(id==='fill'||id==='arrows'){const ts=A.selectedObjects().filter(o=>!A.isLocked(o)&&(id==='fill'?o.type!=='line'&&(!o.fill||o.fill.type==='none'):o.type==='line'&&!this.paneApplied(o,'arrows')));if(ts.length){A.checkpoint();ts.forEach(o=>{if(id==='fill')o.fill={type:'solid',color:'#ffffff',color2:'#b8c8dc',angle:90,...(o.fill||{}),type:'solid'};else o.head='filledArrow';});A.changed();}}if(id==='textshadow'){const ts=A.selectedObjects().filter(o=>o.type!=='line'&&!A.isLocked(o));if(ts.length){A.checkpoint();ts.forEach(o=>{o.textShadow={type:'drop',color:'#000000',opacity:.5,blur:3,dx:1,dy:2,...(o.textShadow||{}),type:'drop'};});A.changed();}}this.inspector();if(id==='label')A.beginTextEdit(A.selectedLine());}
        const action=e.target.closest('[data-modern-action]')?.dataset.modernAction;if(action&&MODERN_ACTIONS[action])Commands.run(MODERN_ACTIONS[action]);if(action?.startsWith('op-'))Commands.run('shape.'+action.slice(3));
        Inspector.dispatch('click',e);
        const preview=e.target.closest('[data-arrow-preview]');if(preview){this.toggleArrowMenu(preview.dataset.arrowPreview);}
        const choice=e.target.closest('[data-arrow-kind]');if(choice){P().applyAll(choice.dataset.arrowEnd,choice.dataset.arrowKind);this.closeArrowMenus();this.inspector();$(`[data-arrow-preview="${choice.dataset.arrowEnd}"]`,ins).focus();}
      });
      document.addEventListener('pointerdown',e=>{if(!e.target.closest('.arrow-combobox,.arrow-choices'))this.closeArrowMenus();});
      ins.addEventListener('click',e=>{
        const push=e.target.closest('[data-push-section]');
        if(push){e.stopPropagation();e.preventDefault();A.checkpoint();M.pushSection(A.doc,A.canvas(),push.dataset.pushSection);A.changed();return;}
        const reset=e.target.closest('[data-reset-section]');if(!reset)return;
        e.stopPropagation();e.preventDefault();A.checkpoint();M.resetSection(A.doc,A.canvas(),reset.dataset.resetSection);A.changed();
      },true);
      ins.addEventListener('keydown',e=>{Inspector.dispatch('keydown',e);});
      ins.addEventListener('change',e=>{
        if(Inspector.dispatch('change',e))return; // a section's own controls (UML, multipart)
        const el=e.target.closest('[data-layer-k]'),layer=this.selectedLayer();if(!el||!layer)return;
        const k=el.dataset.layerK,v=el.type==='checkbox'?el.checked:el.value.trim();if(k==='name'&&!v){this.inspector();return;}
        A.checkpoint();layer[k]=v;
        if(k==='locked'&&v){A.selection=A.selection.filter(id=>!layer.objects.some(o=>o.id===id));if(A.activeLayer().id===layer.id)A.activeLayerId=A.writableLayer()?.id??layer.id;}
        A.changed();
      });
      ins.addEventListener('keydown',e=>{
        const combo=e.target.closest('[data-arrow-preview]'),choice=e.target.closest('[data-arrow-kind]');
        if(e.key==='Escape'&&(combo||choice)){e.preventDefault();e.stopPropagation();this.closeArrowMenus();if(choice)$(`[data-arrow-preview="${choice.dataset.arrowEnd}"]`,ins).focus();return;}
        if(combo&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();if(combo.getAttribute('aria-expanded')!=='true')this.toggleArrowMenu(combo.dataset.arrowPreview);const items=$$(`[data-arrow-choices="${combo.dataset.arrowPreview}"] button`,ins);(items.find(b=>b.getAttribute('aria-selected')==='true')||items[0]).focus();}
        if(choice&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const items=$$('button',choice.parentElement),i=items.indexOf(choice);items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();}
      });
      $('.ins-scroll',ins).addEventListener('scroll',()=>this.closeArrowMenus());
      window.addEventListener('resize',()=>this.closeArrowMenus());
      $('#selection-chips').onclick=e=>{const button=e.target.closest('[data-selection-kind]');if(!button)return;const type=button.dataset.selectionKind,exclude=e.target.closest('[data-exclude-kind]');const ids=A.selectedObjects().filter(o=>(this.kind(o)===type)!==!!exclude).map(o=>o.id);A.select(ids);this.refresh();};
      this.defineCommands();this.buildToolbar();this.buildCommands();this.ready=true;this.panel(null);this.refresh();A.applyStartZoom();/* the first document, as the Settings say */
      A.on(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>this.refresh());});
      // Native close/create commands and the browser command palette share the same tab actions.
      const close=Commands.get('file.close');if(close)close.action=()=>Documents.close(Documents.activeId);
      window.addEventListener('resize',()=>{this.status();this.context();});
    },
    buildToolbar(){
      toolbarHost().innerHTML=`<div class="modern-traffic" aria-hidden="true"></div><div id="document-tabs" role="tablist"${ta('aria-label','toolbar.documents')}></div><button class="icon-button new-document" id="new-document"${ta('title','toolbar.newTab')}>${icon('add')}</button><div class="window-drag" data-tauri-drag-region></div><div class="file-actions"><button class="icon-button" id="modern-undo"${ta('title','toolbar.undo')}>${icon('undo')}</button><button class="icon-button" id="modern-redo"${ta('title','toolbar.redo')}>${icon('redo')}</button><i></i><button id="modern-open">${icon('folder_open')}<span${tx('toolbar.open')}</span></button><button id="modern-save">${icon('save')}<span${tx('toolbar.save')}</span><b class="save-dot"></b></button><i></i><button id="tb-import"${ta('title','toolbar.import.t')}>${icon('download')}<span${tx('toolbar.import')}</span></button><button id="tb-export">${icon('ios_share')}<span${tx('toolbar.export')}</span></button><button class="update-pill" id="update-pill" hidden><b class="update-dot"></b><span></span></button><button class="icon-button" id="modern-settings"${ta('title','toolbar.settings')}>${icon('settings')}</button></div>`;
      $('#new-document').onclick=()=>Documents.newTab();$('#modern-open').onclick=()=>A.openFile();$('#modern-save').onclick=()=>A.saveFile();$('#tb-export').onclick=()=>Exporter.open();$('#tb-import').onclick=()=>Importer.open();$('#modern-undo').onclick=()=>A.undo();$('#modern-redo').onclick=()=>A.redo();$('#modern-settings').onclick=()=>window.Settings?.open();$('#update-pill').onclick=()=>window.Updater?.openSheet();window.Updater?.refreshPill();
      $('#document-tabs').onclick=e=>{const tab=e.target.closest('[data-document-id]');if(!tab)return;if(e.target.closest('[data-close-tab]'))Documents.close(tab.dataset.documentId);else Documents.activate(tab.dataset.documentId);};
    },
    toolbar(){
      const host=$('#document-tabs');if(!host)return;
      const tabs=Documents.list();const key=JSON.stringify(tabs.map(t=>[t.id,t.doc?.title,t.dirty]))+Documents.activeId+I18n.lang;
      if(host.dataset.key!==key){host.dataset.key=key;host.innerHTML=tabs.map(t=>`<div class="document-tab${t.id===Documents.activeId?' active':''}" role="tab" tabindex="0" aria-selected="${t.id===Documents.activeId}" data-document-id="${t.id}">${icon('schema')}<span>${esc(this.docTitle(t.doc.title))}</span>${t.dirty?`<b class="tab-dirty" title="${esc(tr('toolbar.unsaved'))}"></b>`:''}<button data-close-tab title="${esc(tr('toolbar.closeTab'))}">${icon('close')}</button></div>`).join('');host.onkeydown=e=>{const tab=e.target.closest('[data-document-id]');if(tab&&(e.key==='Enter'||e.key===' ')){e.preventDefault();Documents.activate(tab.dataset.documentId);}if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const i=tabs.findIndex(t=>t.id===Documents.activeId),step=e.key==='ArrowRight'?1:-1;Documents.activate(tabs[(i+step+tabs.length)%tabs.length].id);$(`[data-document-id="${Documents.activeId}"]`,host)?.focus();}};}
      $('#modern-undo').disabled=!M.History.undo.length;$('#modern-redo').disabled=!M.History.redo.length;$('#modern-save').classList.toggle('dirty',A.dirty);$('#modern-save').disabled=Documents.saving;
      {const gb=$('#guides-toggle');if(gb){gb.classList.toggle('mode-on',!!A.guideMode);gb.setAttribute('aria-pressed',String(!!A.guideMode));}}
      // the rail does not change with the selection: only which tool is on (Model is the Object tool placing a metamodel)
      $$('[data-rail-tool]').forEach(b=>{const on=b.dataset.railTool===A.tool;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
      {const meta=A.tool==='object'&&A.objectKind==='script';for(const[sel,on]of[['[data-rail-object]',A.tool==='object'&&!meta],['[data-rail-model]',meta]]){const b=$(sel);if(b){b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}}}
    },
    panel(name){
      if(name===null||['layers','stencil','styles','commands'].includes(name)){this.panelName=name;}else this.panelName='layers';
      A.showSidebar=!!this.panelName;document.body.classList.toggle('no-sidebar',!this.panelName);
      $$('[data-rail-panel]').forEach(b=>{b.classList.toggle('active',b.dataset.railPanel===this.panelName);b.setAttribute('aria-pressed',String(b.dataset.railPanel===this.panelName));});
      panelRevision='';this.sidebar();this.status();this.context();
    },
    showSidebar(tab){
      if(tab==='stencils'||tab==='stencil'){this.panel('stencil');return;}
      if(tab==='commands'){this.panel('commands');return;}
      if(tab==='styles'){this.panel('styles');return;}
      layersTab=tab==='selection'?'selection':tab==='outline'?'outline':tab==='guides'?'guides':'layers';this.panel('layers');
      $('#modern-panel-head strong').textContent=tr(layersTab==='guides'?'navigation.guides':layersTab==='outline'?'navigation.outline':'panel.layers');
    },
    sidebar(){
      if(!this.ready)return;
      const name=this.panelName,body=$('#sb-body'),content=$('#modern-panel-content'),stencil=$('#stencil-browser');
      const styles=window.StyleKit?.host();if(styles)styles.hidden=name!=='styles';$('[data-panel-search]').hidden=name==='styles'||name==='layers';
      body.hidden=name!=='layers';content.hidden=name!=='commands';stencil.hidden=name!=='stencil';$('#layer-actions').hidden=name!=='layers';$('.sb-footer').hidden=name!=='layers';
      $('#modern-panel-head strong').textContent=tr(name==='stencil'?'panel.stencil':name==='styles'?'panel.styles':name==='commands'?'panel.commands':layersTab==='guides'?'navigation.guides':layersTab==='outline'?'navigation.outline':'panel.layers');
      if(name==='layers'){
        const revision=JSON.stringify([I18n.lang,A.doc,A.ci,A.selection,A.focusGroup,A.pointEdit,A.selVertex,A.activeLayerId,this.entity,this.layerId,layersTab,P().sidebarRevision()]);
        if(revision!==panelRevision){
          P().showLayers(layersTab);
          if(layersTab==='layers')body.insertAdjacentHTML('afterbegin',`<button class="document-master${this.entity==='document'?' selected':''}" data-entity="document">${icon('tune')}<span>${esc(tr('layers.document'))}</span><small>${esc(tr('layers.documentDefaults'))}</small></button>`);
          $$('.canvas-row',body).forEach(row=>{row.classList.toggle('selected',this.entity==='area'&&+row.dataset.ci===A.ci);});
          $$('.layer-row',body).forEach(row=>{const on=this.entity==='layer'&&row.dataset.layer===this.layerId&&+row.dataset.ci===A.ci;row.classList.toggle('selected',on);row.setAttribute('aria-selected',String(on));});
          $$('.obj-row',body).forEach(row=>{const o=A.doc.canvases[+row.dataset.ci]?.layers.flatMap(l=>l.objects).find(x=>x.id===row.dataset.obj);if(o)row.insertAdjacentHTML('beforeend',`<small class="object-kind">${esc(tr(o.type==='line'?'layers.kind.line':o.isText?'layers.kind.text':'layers.kind.shape'))}</small>`);});
          panelRevision=revision;
        }
      }
      if(name==='stencil'){
        const search=$('#stencil-search');if(search){search.placeholder=tr('stencil.search');search.setAttribute('aria-label',tr('stencil.search'));}
        // Existing event-bound stencil browser is moved to the left panel, not recreated/reduced.
        $$('.stencil-tile',stencil).forEach(tile=>tile.classList.toggle('selected',this.stencilSelection?.name===tile.dataset.name&&this.stencilSelection?.sec===tile.dataset.sec));
        if(!$('#stencil-panel-note'))stencil.insertAdjacentHTML('beforeend',`<p id="stencil-panel-note"${tx('stencil.note')}</p>`);
      }
      if(name==='commands')this.refreshCommands();
      if(name==='styles')window.StyleKit?.render();
    },
    selectEntity(kind,layerId=null){A.select([]);this.entity=kind;this.layerId=kind==='layer'?layerId:null;this.stencilSelection=null;this.inspectorOverride=null;this.refresh();},
    selectedLayer(){return this.entity==='layer'?A.canvas().layers.find(l=>l.id===this.layerId)||null:null;},
    layerName:l=>l.diagram?(l.name||tr('rail.object')):M.displayName(l.name),
    // A document's title as shown: the untitled one in the current language.
    docTitle:title=>!title||title==='Untitled'||title==='Senza titolo'?tr('doc.untitled'):title,
    // The kinds of complex object, next to the Oggetto button of the rail: a click picks the kind, then a click on the canvas places it.
    objectFlyout(){
      const old=$('#object-flyout');if(old){old.remove();return;}
      const btn=$('[data-rail-object]');if(!btn)return;const r=btn.getBoundingClientRect();
      const g=(body)=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
      const ICONS={hierarchical:g('<rect x="8.5" y="3" width="7" height="5" rx="1"/><rect x="2.5" y="16" width="7" height="5" rx="1"/><rect x="14.5" y="16" width="7" height="5" rx="1"/><path d="M12 8v4H6v4M12 12h6v4"/>'),
        radial:g('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="3.5" r="1.8"/><circle cx="12" cy="20.5" r="1.8"/><circle cx="3.5" cy="12" r="1.8"/><circle cx="20.5" cy="12" r="1.8"/><path d="M12 9V5.3M12 15v3.7M9 12H5.3M15 12h3.7"/>'),
        orthogonal:g('<rect x="2.5" y="3" width="8" height="6" rx="1"/><rect x="13.5" y="15" width="8" height="6" rx="1"/><path d="M10.5 6H16v9"/><rect x="2.5" y="15" width="6" height="6" rx="1"/><path d="M5.5 9v6"/>'),
        activity:g('<rect x="2.5" y="3" width="19" height="18" rx="1"/><path d="M9 3v18M15 3v18M2.5 7h19"/><rect x="3.8" y="10" width="3.8" height="3" rx="1"/><rect x="10.2" y="14.5" width="3.8" height="3" rx="1"/>'),
        class:g('<rect x="3" y="2.5" width="9" height="11" rx=".5"/><path d="M3 6h9M3 10h9"/><rect x="14" y="13" width="7" height="8.5" rx=".5"/><path d="M14 16h7M14 19h7M17.5 13V9.5L12 8"/><path d="M15.8 9.9l1.7-2.2 1.7 2.2z"/>'),
        sequence:g('<rect x="2.5" y="3" width="6" height="4" rx="1"/><rect x="15.5" y="3" width="6" height="4" rx="1"/><path d="M5.5 7v14M18.5 7v14" stroke-dasharray="2 2"/><path d="M5.5 11h11m-2-2 2 2-2 2M18.5 16h-11m2-2-2 2 2 2"/>')};
      const f=document.createElement('div');f.id='object-flyout';f.className='object-flyout';f.setAttribute('role','menu');
      f.style.left=(r.right+6)+'px';f.style.top=r.top+'px';
      f.innerHTML=Object.keys(A.DIAGRAM_KINDS).filter(k=>!['script','class','activity','sequence','gantt'].includes(k)).map(k=>{const label=esc(A.diagramLabel(k));return `<button role="menuitem" data-object-kind="${k}" class="${A.tool==='object'&&A.objectKind===k?'on':''}" title="${esc(tr('object.placeTitle',{kind:A.diagramLabel(k)}))}">${ICONS[k]}<span>${label}</span></button>`;}).join('');
      f.onclick=e=>{const b=e.target.closest('[data-object-kind]');if(!b)return;A.objectKind=b.dataset.objectKind;f.remove();this.resetSelectionView();A.setTool('object');this.refresh();};
      document.body.append(f);
      const away=e=>{if(!f.isConnected){document.removeEventListener('pointerdown',away,true);return;}if(!f.contains(e.target)&&!e.target.closest('[data-rail-object]')){f.remove();document.removeEventListener('pointerdown',away,true);}};
      document.addEventListener('pointerdown',away,true);
    },
    drawOn(layer){if(layer.locked)return;A.activeLayerId=layer.id;this.refresh();P().renderSidebar?.();},
    inspect(tab){
      if(tab==='stencils'){this.panel('stencil');return;}
      if(tab==='canvas'){this.selectEntity('area');return;}
      if(tab==='document'){this.selectEntity('document');return;}
      this.inspectorOverride=tab==='properties'?'properties':null;this.inspector();
    },
    closeArrowMenus(){for(const end of ['tail','head']){const list=$(`[data-arrow-choices="${end}"]`),combo=$(`[data-arrow-preview="${end}"]`);if(list)list.hidden=true;combo?.setAttribute('aria-expanded','false');}},
    toggleArrowMenu(end){const list=$(`[data-arrow-choices="${end}"]`),combo=$(`[data-arrow-preview="${end}"]`),open=list.hidden;this.closeArrowMenus();if(!open)return;list.hidden=false;combo.setAttribute('aria-expanded','true');const r=combo.getBoundingClientRect();list.style.width='264px';list.style.left=Math.max(8,Math.min(innerWidth-272,r.right-264))+'px';const h=Math.min(330,list.scrollHeight);list.style.top=(innerHeight-r.bottom>h+8?r.bottom+4:Math.max(8,r.top-h-4))+'px';},
    arrowPreview(kind,end){const tail=end==='tail',tip={x:tail?8:48,y:14},from={x:tail?48:8,y:14};return `<svg viewBox="0 0 56 28" aria-hidden="true"><path d="M8 14 H48" fill="none" stroke="currentColor" stroke-width="1.5"/>${Render.arrowHead(kind,tip,from,1.5,'currentColor',1)}</svg>`;},
    kind:o=>o.type==='line'?'line':o.isText?'text':'shape',
    paneName:id=>paneName(id),
    // does the object already use this optional section?
    paneApplied(o,id){switch(id){
      case 'fill':return !!o.fill?.type&&o.fill.type!=='none';
      case 'arrows':return o.type==='line'&&[o.head,o.tail].some(k=>k&&k!=='none');
      case 'typo':return !!(+o.font?.tracking||o.font?.kerning===false||(o.kernPairs&&Object.keys(o.kernPairs).length));
      case 'shadow':return (!!o.shadow?.type&&o.shadow.type!=='none')||o.innerShadow?.type==='inner';
      case 'textshadow':return !!o.textShadow?.type&&o.textShadow.type!=='none';
      case 'image':return !!o.image;
      case 'magnets':return o.type!=='line'&&o.magnets!=null&&String(o.magnets)!=='4';
      case 'label':return o.type==='line'&&!!o.text;
      case 'hops':return !!o.hops&&o.hops!=='none';
      case 'data':return !!o.data?.length;
      case 'action':return !!o.action?.type&&o.action.type!=='none';
      case 'note':return !!o.notes;
      case 'text-group':return !!o.text;
      case 'outline-group':return this.hasOutline(o);
    }return false;},
    paneShown:(id,base)=>paneGroups[id]?paneGroups[id].panes.every(p=>base.includes(p)):base.includes(id),
    hasOutline:o=>!!o.isText&&((o.fill?.type&&o.fill.type!=='none')||(o.stroke?.type&&o.stroke.type!=='none')||(!!o.shape&&o.shape!=='Rectangle')),
    inspector(){
      if(!this.ready)return;
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),pool=$('#property-store'),heading=$('#ins-heading'),sel=A.selectedObjects(),types=[...new Set(sel.map(o=>this.kind(o)))];
      let title='',subtitle='',glyph='near_me',base=[],optional=[],dummyDocument=false,layout='';
      const ctx=Inspector.context(sel,this);
      const creating=!sel.length&&!this.entity&&A.tool!=='select'&&!['hand','zoom','browse'].includes(A.tool);
      if(this.entity==='document'){
        title=tr('layers.document');subtitle=tr('ins.documentSubtitle');glyph='tune';base=['csize','units','grid','cfill','navigation','defaults','docdata','margins'];
      }else if(this.entity==='layer'&&this.selectedLayer()){
        const layer=this.selectedLayer();title=this.layerName(layer);subtitle=tr('ins.layerSubtitle',{area:M.displayName(A.canvas().name),n:layer.objects.length});glyph='layers';base=['layer-props'];
      }else if(this.entity==='area'){
        title=M.displayName(A.canvas().name);subtitle=tr('ins.areaSubtitle',{n:A.canvas().layers.length});glyph='description';base=['csize','units','grid','cfill','bgimage','cdata','inheritance'];
      }else if(this.stencilSelection&&sel.length&&!(sel.length===1&&Kinds.is(sel[0],'computed')&&sel[0].computed)){
        title=M.stencilName(this.stencilSelection.name);subtitle=tr('ins.stencilSubtitle',{section:M.stencilSection(this.stencilSelection.sec)});glyph='category';
        base=['geometry','fill','stroke','font','connections'];optional=['shadow','image','magnets','data'];
      }else if(!sel.length&&!creating){
        heading.innerHTML=`<div class="empty-inspector">${icon('near_me')}<strong>${esc(tr('ins.noSelection'))}</strong><p>${tr('ins.noSelectionHint')}</p></div>`;
      }else if(creating){
        const lineTool=A.tool==='line'||A.tool==='multipart';title=tr(A.tool==='multipart'?'rail.multipart':lineTool?'ins.newLine':A.tool==='text'?'ins.newText':'ins.newShape');subtitle=tr('ins.initialStyle');glyph=lineTool?'conversion_path':A.tool==='text'?'title':'shapes';base=lineTool?['stroke','arrows','line']:['shape','fill','stroke','font','typo','textpos'];optional=['shadow','image'];
      }else{
        // one object, several, a group, a reference to a custom shape, a complex object: the layout of its kind
        ({title,subtitle,glyph}=Inspector.heading(ctx));layout=ctx.layout;
      }
      // a combined shape and a group (with its reference or complex object) show their own layout in any case
      if(layout!==ctx.layout&&(ctx.group||ctx.layout==='compound')){({title,subtitle,glyph}=Inspector.heading(ctx));layout=ctx.layout;}
      const selGroup=ctx.group,selDiagram=ctx.diagram;
      const paneDefaults={};
      if(layout){
        // the sections of this kind of selection, in order: open, closed, or optional (added with a "+" button)
        const applied=(id)=>sel.some(o=>extraPanes.has(o.id+':'+id))||sel.some(o=>this.paneApplied(o,id));
        const nonLine=sel.some(o=>o.type!=='line'),anyLine=sel.some(o=>o.type==='line');
        const when={text:()=>applied('text-group'),outline:()=>applied('outline-group'),anyText:()=>sel.some(o=>o.isText||!!o.text),anyLine:()=>anyLine,nonLine:()=>nonLine,allLines:()=>!nonLine};
        for(const [id,mode,req] of Kinds.layoutOf(layout)?.sections||[]){
          if(req&&!when[req]())continue;
          if(id==='align'&&sel.every(o=>A.laidOut(o)))continue; // the automatic layout places them
          if(id==='typo'&&sel.some(o=>o.type!=='line'&&A.textModeOf(o)!=='simple'))continue; // Markdown and LaTeX have no typography: not even offered
          if(mode==='opt'){optional.push(id);if(!applied(id))continue;}
          for(const pid of paneGroups[id]?.panes||[id])if(!base.includes(pid)){base.push(pid);paneDefaults[pid]=mode!=='closed';}
        }
      }
      if(this.inspectorOverride==='properties'&&sel.length){base=[...new Set([...base,'connections','action','note','data'])];}
      if(sel.length&&types.length===1&&types[0]==='line'&&base.includes('label')&&!base.includes('font')){base.splice(base.indexOf('label')+1,0,'font');paneDefaults.font=paneDefaults.label;}
      this.paneCategory=layout||null;
      const key=[I18n.lang,title,subtitle,creating,this.entity,types.join(),base.join()].join('|');
      if(title){heading.innerHTML=`<span class="inspector-symbol">${icon(glyph)}</span><div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div>`;}
      const chips=$('#selection-chips');chips.innerHTML=sel.length>1&&!selDiagram?types.map(type=>{const n=sel.filter(o=>this.kind(o)===type).length;return `<button data-selection-kind="${type}">${esc(tr('ins.chip.'+type,{n}))}<span data-exclude-kind title="${esc(tr('ins.excludeKind'))}">×</span></button>`;}).join(''):'';
      if(key!==inspectorKey){
        for(const [id,pane] of paneMap){if(!base.includes(id)&&pane.parentElement!==pool)pool.append(pane);pane.classList.remove('hidden','dummy-section');pane.querySelectorAll('[data-inherited-badge]').forEach(b=>b.remove());}
        base.forEach((id,index)=>{const pane=paneMap.get(id);if(pane&&scroll.children[index]!==pane)scroll.insertBefore(pane,scroll.children[index]||null);});
        const nextKind=[this.entity||'',creating?'creating':types.join(),sel.length>1?'multi':'single'].join();
        if(this.paneCategory){for(const id of base)paneMap.get(id)?.classList.toggle('collapsed',!paneOpen(this.paneCategory,id,paneDefaults[id]));initialKind=nextKind;}
        else if(initialKind!==nextKind){for(const id of base)paneMap.get(id)?.classList.toggle('collapsed',!(id==='fill'&&types[0]==='shape'||id==='font'&&types[0]==='text'||id==='stroke'&&types[0]==='line'||id==='align'||creating&&['shape','fill'].includes(id)||this.entity&&id==='csize'));initialKind=nextKind;}
        inspectorKey=key;
      }
      Inspector.update(ctx,id=>paneMap.get(id));
      window.StyleKit?.syncSelection();
      P().refreshInspectorValues();
      for(const pane of paneMap.values()){
        const isDummy=dummyDocument&&['csize','units','grid','cfill'].includes(pane.dataset.pane);pane.classList.toggle('dummy-section',isDummy);
        for(const input of $$('input,select,button,textarea',pane)){
          if(isDummy){if(!input.disabled)input.dataset.disabledByDummy='1';input.disabled=true;}else if(input.dataset.disabledByDummy){input.disabled=false;delete input.dataset.disabledByDummy;}
        }
      }
      for(const id of M.SECTIONS)paneMap.get(id)?.querySelectorAll('[data-inherited-badge]').forEach(b=>b.remove());
      if(this.entity==='area'){
        M.ensureInheritance(A.doc);const inherit=A.canvas().inherit;
        for(const id of M.SECTIONS){
          const header=$('header',paneMap.get(id)),own=!inherit[id];
          header.insertAdjacentHTML('beforeend',own
            ?`<span data-inherited-badge="${id}" class="custom" title="${esc(tr('inheritance.customTitle'))}">${icon('edit')}${esc(tr('inheritance.custom'))}<button type="button" data-push-section="${id}" title="${esc(tr('inheritance.pushTitle'))}" aria-label="${esc(tr('inheritance.pushAria',{section:paneName(id)}))}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M8 13V3.5M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" data-reset-section="${id}" title="${esc(tr('inheritance.resetTitle'))}" aria-label="${esc(tr('inheritance.resetAria',{section:paneName(id)}))}">${icon('restart_alt')}</button></span>`
            :`<span data-inherited-badge="${id}" class="inherited" title="${esc(tr('inheritance.inheritedTitle'))}">${icon('link')}${esc(tr('inheritance.inherited'))}</span>`);
        }
      }
      if(sel.length>1)for(const id of ['fill','stroke','font','shadow','geometry']){const values=sel.map(o=>JSON.stringify(o[id]));if(values.some(v=>v!==values[0])){const summary=$('.pane-summary',paneMap.get(id));if(summary)summary.textContent=tr('common.mixed');}}
      if(this.entity==='document'&&!$('#document-defaults-note',heading)){heading.insertAdjacentHTML('beforeend',`<span id="document-defaults-note" class="dummy-label"${tx('ins.documentNote')}</span>`);}
      Inspector.update(ctx,id=>paneMap.get(id),true); // the area's inheritance, the layer, the ends of the lines
      {const branches=A.targets().length>0&&A.targets().every(o=>o.type==='line'&&Kinds.is(o,'branch'));const p=$('[data-arrow-preview="tail"]',ins);if(p){p.disabled=branches;p.title=branches?tr('multipart.noTail'):'';}$$('[data-k="tailScale"]',ins).forEach(el=>{el.disabled=branches;});} // a branch of a multipart connection: only the end at the shape has a head
      for(const end of ['tail','head']){const values=A.targets().map(o=>o[end]||'none'),mixed=values.some(v=>v!==values[0]),select=$(`select[data-k="${end}"]`,ins),name=mixed?tr('common.mixed'):tr('arrow.heads.'+(headKindsAll.includes(values[0])?values[0]:'none'));$(`[data-arrow-preview="${end}"]`,ins).innerHTML=(mixed?'':this.arrowPreview(values[0],end))+`<span>${esc(name)}</span>`+icon('expand_more');$$(`[data-arrow-choices="${end}"] button`,ins).forEach(b=>{b.setAttribute('aria-selected',String(!mixed&&b.dataset.arrowKind===values[0]));b.setAttribute('aria-pressed',String(!mixed&&b.dataset.arrowKind===values[0]));});}
      const linked=A.targets().every(o=>o.linkEndSizes),link=$('[data-modern-action="link-end-sizes"]',ins);link.setAttribute('aria-pressed',String(linked));link.innerHTML=icon(linked?'link':'lock_open')+`<span>${esc(tr(linked?'arrow.linked':'arrow.independent'))}</span>`;link.title=tr(linked?'arrow.linkedTitle':'arrow.independentTitle');
      const lineHeightControl=$('[data-k="font.lineHeight"]',ins);if(lineHeightControl&&lineHeightControl!==document.activeElement&&!lineHeightControl.value)lineHeightControl.value=sel.every(o=>o.type==='line')&&sel.length?'1.4':'1.2';
      for(const element of $$('[data-k]',ins))if(['INPUT','SELECT'].includes(element.tagName)&&sel.length>1&&element.dataset.k!=='magnets'){ // magnets: no «Mixed» entry (the menu stays blank)
        const vals=sel.map(o=>element.dataset.k.split('.').reduce((v,k)=>v?.[k],o));const mixed=vals.some(v=>JSON.stringify(v)!==JSON.stringify(vals[0]));
        if(element.tagName==='SELECT'){let option=element.querySelector('[data-mixed-option]');if(mixed){if(!option){option=new Option(tr('common.mixed'),'__mixed__');option.disabled=true;option.dataset.mixedOption='1';element.add(option);}element.value='__mixed__';}else option?.remove();}else if(element.type==='number'||element.type==='text')element.placeholder=mixed?tr('common.mixed'):'';
      }
      $('#add-properties').innerHTML=title&&optional.some(id=>!this.paneShown(id,base))?`<small>${esc(tr('ins.addProperty'))}</small><div>${optional.filter(id=>!this.paneShown(id,base)).map(id=>`<button data-add-property="${id}">+ ${esc(paneName(id))}</button>`).join('')}</div>`:'';
      this.context();
    },
    // value of a bar slider: distances (stored in points) in the area's unit, angles and weights as they are
    sliderText(v,unit){if(unit!=='len')return v+unit;const u=M.measure(A.canvas());return (Math.round(v/u.f*100)/100)+' '+u.abbr;},
    status(){
      const z=$('#zoom-pop');if(z)z.textContent=Math.round(A.zoom*100)+'%';
      const name=M.displayName(A.canvas().name),u=M.measure(A.canvas());
      const paper=$('#paper'),stage=$('#stage');if(paper&&stage){const pr=paper.getBoundingClientRect(),sr=stage.getBoundingClientRect();const cap=$('#area-caption');if(cap){cap.style.left=(pr.left-sr.left)+'px';cap.style.top=(pr.top-sr.top-28)+'px';}}
      const label=$('#area-caption');if(label){label.innerHTML=icon('description')+`<span>${esc(name)} · ${A.canvas().mode==='fixed'?tr('status.pages',{x:A.canvas().pagesX,y:A.canvas().pagesY}):(Math.round(A.canvas().width/u.f*10)/10)+' × '+(Math.round(A.canvas().height/u.f*10)/10)+' '+u.abbr}</span>`;label.classList.toggle('selected',this.entity==='area');}
      $('#paper').classList.toggle('area-selected',this.entity==='area');
      P().refreshAreaBar?.(); // area names read 'Area N' only once this layer is ready
    },
    findMenu(label){const walk=items=>{for(const it of items){if(typeof it!=='object'||!it)continue;if(it.label===label)return it;const found=walk(it.sub||it.items||[]);if(found)return found;}};return walk(P().MENUS);},
    run(label){Commands.run(label.replace(/^menu\./,''));},
    // The commands of the panels and of the inspector's own sections (js/commands.js).
    defineCommands(){
      const C=Commands,ui=this;
      C.define('document.newTab',{label:'menu.file.new',icon:'note_add',group:'file',run:()=>Documents.newTab()});
      C.define('file.import',{label:'commands.import',icon:'download',group:'file',run:()=>Importer.open()});
      C.define('sidebar.guides',{label:'menu.view.guides',group:'view',run:()=>ui.showSidebar('guides')});
      C.define('sidebar.outline',{label:'menu.view.outline',group:'view',run:()=>ui.showSidebar('outline')});
      C.define('layer.drawOn',{label:'layer.drawOnThis',group:'structure',applies:()=>!!ui.selectedLayer(),run:()=>ui.drawOn(ui.selectedLayer())});
      C.define('layer.duplicate',{label:'menu.canvas.duplicateLayer',group:'structure',applies:()=>!!ui.selectedLayer(),run:()=>{const l=ui.selectedLayer();A.activeLayerId=l.id;A.duplicateLayer();ui.selectEntity('layer',A.activeLayerId);}});
      C.define('layer.delete',{label:'menu.canvas.deleteLayer',group:'structure',applies:()=>!!ui.selectedLayer(),enabled:()=>A.canvas().layers.length>1,run:()=>{const l=ui.selectedLayer();A.activeLayerId=l.id;A.deleteLayer();ui.selectEntity('area');}});
      C.define('line.linkEndSizes',{label:'arrow.linked',group:'inspector',run:()=>{const targets=A.targets();P().applyAll('linkEndSizes',!targets.every(o=>o.linkEndSizes));ui.inspector();}});
      C.define('inheritance.resetAll',{label:'inheritance.resetAll',group:'inspector',run:()=>{A.checkpoint();for(const id of M.SECTIONS)M.resetSection(A.doc,A.canvas(),id);A.changed();}});
      C.define('inheritance.pushAll',{label:'inheritance.pushAll',group:'inspector',run:()=>{A.checkpoint();M.ensureInheritance(A.doc);for(const id of M.SECTIONS)if(!A.canvas().inherit[id])M.pushSection(A.doc,A.canvas(),id);A.changed();}});
    },
    selectConnected(){window.SelectMore.connected();}, // js/selectmore.js: chain extension, ancestors, descendants
    buildCommands(){
      // Labels and categories are keys of js/locales, resolved when the list is drawn.
      const rows=[];const add=(cat,label,ic,action,enabled=true,shortcut='')=>rows.push({cat,label,ic,action,enabled,shortcut});
      const cmd=(cat,id,ic,key='')=>{const c=Commands.get(id);if(c)add(cat,c.label,ic,()=>Commands.run(id),()=>Commands.enabled(id),c.scWeb?UI.scLabel(UI.shortcutOf(c)):key);};
      cmd('menu.file','document.newTab','note_add','⌘N');cmd('menu.file','file.open','folder_open','⌘O');cmd('menu.file','file.save','save','⌘S');cmd('menu.file','file.import','download');cmd('menu.file','file.export','ios_share','⌥⌘E');cmd('menu.file','file.print','print','⌘P');cmd('menu.file','segmento.settings','settings','⌘,');
      for(const [id,ic,key]of [['edit.undo','undo','⌘Z'],['edit.redo','redo','⇧⌘Z'],['edit.cut','content_cut','⌘X'],['edit.copy','content_copy','⌘C'],['edit.paste','content_paste','⌘V'],['format.copyStyle','format_color_fill','⌥⌘C'],['format.pasteStyle','format_color_fill','⌥⌘V']])cmd('menu.edit',id,ic,key);
      cmd('menu.edit.select','edit.selectAll','select_all','⌘A');cmd('menu.edit.select','edit.deselectAll','select_all','⇧⌘A');cmd('menu.edit.select','edit.similarObjects','content_copy');cmd('menu.edit.select','edit.connectedObjects','schema');
      for(const c of Commands.list({group:'help'}))add('menu.help',c.label,'help',()=>Commands.run(c.id),()=>Commands.enabled(c.id),c.sc||'');
      commands=rows;
      $('#modern-panel-content').innerHTML=`<label class="command-search">${icon('search')}<input id="command-search" type="search"${ta('placeholder','commands.filter')}${ta('aria-label','commands.filter')}></label><div class="command-quick"><button data-quick="copy-style"${tx('menu.format.copyStyle')}</button><button data-quick="paste-style"${tx('menu.format.pasteStyle')}</button><button data-quick="connected"${tx('commands.selectConnected')}</button></div><div id="command-list"></div><p class="command-note"${tx('commands.layersNote')}</p>`;
      $('#command-search').oninput=()=>{stencilKey='';this.refreshCommands();};$('#modern-panel-content').onclick=e=>{const command=e.target.closest('[data-command-index]');if(command){const row=commands[+command.dataset.commandIndex];if(typeof row.enabled==='function'?row.enabled():row.enabled)row.action();}const quick=e.target.closest('[data-quick]');if(quick?.dataset.quick==='connected')this.selectConnected();if(quick?.dataset.quick==='copy-style')Commands.run('format.copyStyle');if(quick?.dataset.quick==='paste-style')Commands.run('format.pasteStyle');};
    },
    refreshCommands(){
      const input=$('#command-search'),list=$('#command-list');if(!list)return;
      const q=input.value.toLowerCase(),key=I18n.lang+'|'+q+'|'+A.selection.join()+'|'+A.dirty+'|'+M.History.undo.length+'|'+M.History.redo.length+'|'+!!A.clipboard;if(stencilKey===key)return;stencilKey=key;
      let category='',html='';const L=x=>typeof x==='function'?x():tr(x);commands.forEach((row,i)=>{const label=L(row.label),cat=L(row.cat);if(q&&!`${label} ${cat}`.toLowerCase().includes(q))return;if(row.cat!==category){if(category)html+='</div>';category=row.cat;html+=`<div class="command-category"><h3>${icon('expand_more')}${esc(cat.toUpperCase())}</h3>`;}const enabled=typeof row.enabled==='function'?row.enabled():row.enabled;html+=`<button class="command-row" data-command-index="${i}" ${enabled?'':'disabled'} title="${enabled?'':esc(tr('commands.unavailable'))}">${icon(row.ic)}<span>${esc(label)}</span><kbd>${esc(row.shortcut)}</kbd></button>`;});list.innerHTML=html+(category?'</div>':`<p class="no-results">${esc(tr('commands.none'))}</p>`);
    },
    dummy(title,text){
      const back=document.createElement('div');back.className='modal-back modern-modal';back.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><div class="modal-title">${esc(title)}</div><div class="modal-body"><p>${esc(text)}</p></div><div class="modal-btns"><button class="push primary">${esc(tr('common.close'))}</button></div></div>`;document.body.append(back);$('button',back).onclick=()=>back.remove();back.onclick=e=>{if(e.target===back)back.remove();};$('button',back).focus();return back;
    },
    sizeMatches(box){
      if(!box)return [];
      return A.allObjects().filter(o=>o.type!=='line'&&!A.selection.includes(o.id)&&(Math.abs(o.w-box.w)<=.5||Math.abs(o.h-box.h)<=.5));
    },
    overlay(){
      const box=A.previewBox;if(!box)return '';
      const z=A.zoom,color='oklch(0.6 0.2 330)',matches=this.sizeMatches(box);let out='';
      const width=(b)=>{const y=b.y-14/z;return `<path d="M${b.x} ${y-3/z} V${y+3/z} M${b.x} ${y} H${b.x+b.w} M${b.x+b.w} ${y-3/z} V${y+3/z}" fill="none" stroke="${color}" stroke-width="${1/z}"/><text x="${b.x+b.w/2}" y="${y-3/z}" text-anchor="middle" fill="${color}" font-size="${11/z}">=</text>`;};
      const height=(b)=>{const x=b.x-14/z;return `<path d="M${x-3/z} ${b.y} H${x+3/z} M${x} ${b.y} V${b.y+b.h} M${x-3/z} ${b.y+b.h} H${x+3/z}" fill="none" stroke="${color}" stroke-width="${1/z}"/><text x="${x-5/z}" y="${b.y+b.h/2}" text-anchor="middle" fill="${color}" font-size="${11/z}">=</text>`;};
      for(const o of matches){if(Math.abs(o.w-box.w)<=.5)out+=width(o);if(Math.abs(o.h-box.h)<=.5)out+=height(o);}
      if(matches.some(o=>Math.abs(o.w-box.w)<=.5))out+=width(box);
      if(matches.some(o=>Math.abs(o.h-box.h)<=.5))out+=height(box);
      return `<g class="dimension-matches" pointer-events="none">${out}</g>`;
    },
    // Bar of the automatic layout: parameters and operations of the layer being worked on.
    layoutBar(){
      const bar=$('#layout-bar');if(!bar)return;const params=$('#layout-params'),layer=A.workingLayoutLayer(),L=layer&&Layout.config(layer);
      bar.hidden=!L||!!A.editingId||!!A.gridCopy||!!A.guideMode;/* one bar at the top at a time */if(params)params.hidden=!L;if(bar.hidden){bar._key='';if(!L&&params)params.innerHTML='';return;}
      const radial=L.type==='radial',n=A.layoutNode(),kids=n?Layout.children(layer,n.id).length:0;
      const SLIDERS={rankSep:['lb.slider.rankSep',0,240,2,'len','lb.slider.rankSep.t'],nodeSep:['lb.slider.nodeSep',0,240,2,'len','lb.slider.nodeSep.t'],
        radius:['lb.slider.radius',20,400,2,'len','lb.slider.radius.t'],
        grid:['lb.slider.grid',2,40,1,'len','lb.slider.grid.t'],minDist:['lb.slider.minDist',0,40,1,'len','lb.slider.minDist.t'],
        bendPenalty:['lb.slider.bendPenalty',0,10,.5,'','lb.slider.bendPenalty.t'],
        laneSize:['lb.slider.laneSize',40,400,10,'len','lb.slider.laneSize.t'],
        unitWidth:['lb.slider.unitWidth',6,80,1,'len','lb.slider.unitWidth.t'],rowHeight:['lb.slider.rowHeight',16,60,1,'len','lb.slider.rowHeight.t'],nameWidth:['lb.slider.nameWidth',0,400,10,'len','lb.slider.nameWidth.t'],resourceWidth:['lb.slider.resourceWidth',40,400,10,'len','lb.slider.resourceWidth.t'],
        gap:['lb.slider.gap',0,30,1,'°','lb.slider.gap.t'],rotation:['lb.slider.rotation',-180,180,1,'°','lb.slider.rotation.t']};
      const key=JSON.stringify([I18n.lang,layer.id,Object.fromEntries(Object.entries(L).filter(([k])=>!SLIDERS[k]&&k!=='origin'&&k!=='center'))]);
      if(bar._key!==key){
        bar._key=key;bar._script=false;
        const seg=(k,opts)=>`<span class="seg" role="group">${opts.map(([v,label,title])=>`<button data-layout-set="${k}:${v}" class="${String(L[k])===String(v)?'on':''}" aria-pressed="${String(L[k])===String(v)}" title="${title}">${label}</button>`).join('')}</span>`;
        const slider=(k)=>{const [lk,min,max,step,unit,tk]=SLIDERS[k],label=esc(tr(lk)),title=esc(tr(tk));return `<label class="lb-item" title="${title}">${label} <input type="range" min="${min}" max="${max}" step="${step}" data-layout-k="${k}" data-unit="${unit}" value="${L[k]}" aria-label="${label}"><output data-layout-out="${k}">${this.sliderText(L[k],unit)}</output></label>`;};
        // parent bar above two children: the parent's position says how it lines up with them
        const alignIcon=(px)=>`<svg class="lb-align-icon" viewBox="0 0 22 16" width="22" height="16" aria-hidden="true"><rect x="${px}" y="1.5" width="8" height="5" rx="1" fill="currentColor"/><rect x="2" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="12" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
        // the operations are tiles like the commands above: an icon, the name without its leading sign (＋ ⇲ ⤒ ⇹)
        const op=(o,label,title,data='')=>`<button class="cb-tile" data-layout-op="${o}" title="${esc(title)}"><span class="cb-icon" aria-hidden="true">${window.Icons[LB_ICON[o]||'dot']}</span><span class="cb-label"${data}>${esc(opText(label))}</span></button>`,sep='<span class="lb-sep"></span>';
        const grow=op('add-child',tr('lb.op.add-child'),tr('lb.op.add-child.t'))+op('add-sibling',tr('lb.op.add-sibling'),tr('lb.op.add-sibling.t'));
        const collapse=op('collapse',tr('lb.op.collapse'),tr('lb.op.collapse.t'),' data-collapse-label');
        const title=(name)=>`<strong class="lb-title" title="${esc(tr(L.type==='orthogonal'?'lb.title.orthogonal.t':L.type==='swimlane'?'lb.title.swimlane.t':'lb.title.tree.t'))}">${icon('schema')}${esc(tr(name))} <small>${esc(this.layerName(layer))}</small></strong>`;
        bar.innerHTML=L.type==='gantt'
          ? `<div class="lb-row">${title('lb.title.gantt')}`+
            `<label class="lb-item">${esc(tr('lb.label.unit'))} ${seg('unit',[['day',tr('lb.unit.day'),tr('lb.unit.day.t')],['week',tr('lb.unit.week'),tr('lb.unit.week.t')],['month',tr('lb.unit.month'),tr('lb.unit.month.t')]])}</label>`+
            slider('unitWidth')+slider('rowHeight')+
            `<label class="lb-item lp-check" title="${esc(tr('lb.nameCol.t'))}"><input type="checkbox" data-layout-k="nameCol"${L.nameCol!==false?' checked':''}> ${esc(tr('lb.nameCol'))}</label>`+
            (L.nameCol!==false?slider('nameWidth'):'')+
            `<label class="lb-item lp-check" title="${esc(tr('lb.barLabels.t'))}"><input type="checkbox" data-layout-k="barLabels"${L.barLabels?' checked':''}> ${esc(tr('lb.barLabels'))}</label>`+
            `<label class="lb-item lp-check" title="${esc(tr('lb.resources.t'))}"><input type="checkbox" data-layout-k="resources"${L.resources?' checked':''}> ${esc(tr('lb.resources'))}</label>`+
            (L.resources?slider('resourceWidth'):'')+
            `<label class="lb-item lp-check" title="${esc(tr('lb.dates.t'))}"><input type="checkbox" data-layout-k="dates"${L.dates?' checked':''}> ${esc(tr('lb.dates'))}</label>`+`<label class="lb-item lp-check" title="${esc(tr('lb.percent.t'))}"><input type="checkbox" data-layout-k="percent"${L.percent?' checked':''}> ${esc(tr('lb.percent'))}</label>`+
            `<label class="lb-item" title="${esc(tr('lb.totalUnits.t'))}">${esc(tr('lb.label.totalUnits'))} <input class="field" type="number" min="0" max="2000" step="1" data-layout-k="totalUnits" value="${+L.totalUnits||0}"></label>`+
            `<label class="lb-item lp-check" title="${esc(tr('lb.major.t'))}"><input type="checkbox" data-layout-k="majorOn"${L.majorOn?' checked':''}> ${esc(tr('lb.major'))}</label>`+
            (L.majorOn?`<label class="lb-item">${esc(tr('lb.label.majorEvery'))} ${seg('major',Gantt.MAJORS[L.unit||'day'].map(p=>[p,tr('lb.major.'+p),tr('lb.major.'+p)]))}</label>`:'')+
            `<label class="lb-item" title="${esc(tr('lb.startDate.t'))}">${esc(tr('lb.label.startDate'))} <input class="field" type="date" data-layout-k="startDate" value="${esc(L.startDate||'')}"></label></div>`+
            `<div class="lb-row lb-ops">${op('gantt-task',tr('gantt.add.task'),tr('gantt.add.task.t'))+op('gantt-summary',tr('gantt.add.summary'),tr('gantt.add.summary.t'))+op('gantt-milestone',tr('gantt.add.milestone'),tr('gantt.add.milestone.t'))+sep+op('gantt-collapse',tr('gantt.collapse'),tr('gantt.collapse.t'),' data-gantt-collapse-label')+sep+op('gantt-excel',tr('gantt.excel.short'),tr('gantt.excel.t'))}</div>`
          : L.type==='swimlane'
          ? `<div class="lb-row">${title('lb.title.swimlane')}`+
            (L.kind==='script'?'':`<label class="lb-item">${esc(tr('lb.label.diagram'))} ${seg('kind',[['activity',tr('lb.kind.activity'),tr('lb.kind.activity.t')],['sequence',tr('lb.kind.sequence'),tr('lb.kind.sequence.t')]])}</label>`)+
            `<label class="lb-item">${esc(tr('lb.label.lanes'))} ${seg('orient',[['vertical',tr('lb.orient.vertical'),tr('lb.orient.vertical.t')],['horizontal',tr('lb.orient.horizontal'),tr('lb.orient.horizontal.t')]])}</label>`+
            `<label class="lb-item">${esc(tr('lb.label.width'))} ${seg('sizing',[['fixed',tr('lb.sizing.fixed'),tr('lb.sizing.fixed.t')],['constant',tr('lb.sizing.constant'),tr('lb.sizing.constant.t')],['adaptive',tr('lb.sizing.adaptive'),tr('lb.sizing.adaptive.t')]])}</label>`+
            slider('laneSize')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">${esc(tr('lb.label.headers'))} ${seg('header',[['start',tr('lb.header.start'),tr('lb.header.start.t')],['repeat',tr('lb.header.repeat'),tr('lb.header.repeat.t')]])}</label>`+
            (L.kind==='sequence'?'':`<label class="lb-item">${esc(tr('lb.label.lines'))} ${seg('routing',[['orthogonal',tr('lb.routing.orthogonal'),tr('lb.routing.orthogonal.t')],['free',tr('lb.routing.free'),tr('lb.routing.free.t')]])}</label>`)+
            sep+op('lane-add',tr('lb.op.lane-add'),tr('lb.op.lane-add.t'))+op('pool-add',tr('lb.op.pool-add'),tr('lb.op.pool-add.t'))+op('pool-remove',tr('lb.op.pool-remove'),tr('lb.op.pool-remove.t'))+(L.kind==='sequence'?op('lane-detach',tr('lb.op.lane-detach'),tr('lb.op.lane-detach.t'),' data-detach-label'):'')+
            sep+op('add-node',tr(L.kind==='sequence'?'lb.op.add-activation':'lb.op.add-activity'),tr(L.kind==='sequence'?'lb.op.add-activation.t':'lb.op.add-activity.t'))+`<span class="lb-lane" data-lane-of></span></div>`
          : L.type==='orthogonal'
          ? `<div class="lb-row">${title(L.kind==='class'?'lb.title.class':'lb.title.orthogonal')}`+slider('grid')+slider('minDist')+slider('bendPenalty')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">${esc(tr('lb.label.jumps'))} ${seg('jumps',[['none',tr('lb.jumps.none'),tr('lb.jumps.none.t')],['arc',tr('lb.jumps.arc'),tr('lb.jumps.arc.t')],['gap',tr('lb.jumps.gap'),tr('lb.jumps.gap.t')],['dot',tr('lb.jumps.dot'),tr('lb.jumps.dot.t')]])}</label>`+
            `<label class="lb-item">${esc(tr('lb.label.ports'))} ${seg('ports',[['sides',tr('lb.ports.sides'),tr('lb.ports.sides.t')],['flow',tr('lb.ports.flow'),tr('lb.ports.flow.t')],['perimeter',tr('lb.ports.perimeter'),tr('lb.ports.perimeter.t')]])}</label>`+
            sep+op('compact',tr('lb.op.compact'),tr('lb.op.compact.t'))+(L.kind==='class'?op('add-node',tr('lb.op.add-node2'),tr('lb.op.add-node2.t')):op('add-node',tr('lb.op.add-node'),tr('lb.op.add-node3.t')))+`</div>`
          : radial
          ? `<div class="lb-row">${title('lb.title.radial')}`+
            `<label class="lb-item">${esc(tr('lb.label.span'))} ${seg('span',[[360,tr('lb.span.360'),tr('lb.span.360.t')],[180,tr('lb.span.180'),tr('lb.span.180.t')],[90,tr('lb.span.90'),tr('lb.span.90.t')]])}</label>`+
            `<label class="lb-item">${esc(tr('lb.label.text'))} ${seg('text',[['horizontal',tr('lb.text.horizontal'),tr('lb.text.horizontal.t')],['radial',tr('lb.text.radial'),tr('lb.text.radial.t')]])}</label>`+
            slider('radius')+slider('gap')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">${esc(tr('lb.label.root'))} <span class="seg" role="group"><button data-layout-op="root-auto" class="${L.root?'':'on'}" aria-pressed="${!L.root}" title="${esc(tr('lb.root.auto.t'))}">${esc(tr('lb.root.auto'))}</button><button data-layout-op="focus" class="${L.root?'on':''}" aria-pressed="${!!L.root}" title="${esc(tr('lb.root.focus.t'))}">${esc(tr('lb.root.focus'))}</button></span></label>`+
            slider('rotation')+op('branch-axis',tr('lb.op.branch-axis'),tr('lb.op.branch-axis.t'))+sep+grow+sep+collapse+`</div>`
          : `<div class="lb-row">${title('lb.title.hierarchical')}`+
            `<label class="lb-item">${esc(tr('lb.label.direction'))} ${seg('direction',[['TB',tr('lb.direction.TB'),tr('lb.direction.TB.t')],['BT',tr('lb.direction.BT'),tr('lb.direction.BT.t')],['LR',tr('lb.direction.LR'),tr('lb.direction.LR.t')],['RL',tr('lb.direction.RL'),tr('lb.direction.RL.t')]])}</label>`+
            slider('rankSep')+slider('nodeSep')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">${esc(tr('lb.label.align'))} ${seg('align',[['left',alignIcon(2),tr('lb.align.left.t')],['center',alignIcon(7),tr('lb.align.center.t')],['right',alignIcon(12),tr('lb.align.right.t')]])}</label>`+
            sep+grow+sep+collapse+`</div>`;
        // the parameters (the items with a choice or a slider) go to the inspector, under a title; the operations stay
        if(params){
          const items=$$('.lb-item',bar).filter(it=>it.querySelector('[data-layout-set],[data-layout-k]'));
          params.innerHTML=`<header class="ins-section-head"><h3>${esc(tr('lb.params'))}</h3></header><div class="lp-body"></div>`;
          const body=$('.lp-body',params);for(const it of items){it.classList.add('lp-row');body.append(it);}
          for(const s of $$('.lb-sep',bar))if(!s.previousElementSibling||!s.nextElementSibling||s.previousElementSibling.classList.contains('lb-sep'))s.remove();
          for(const r of $$('.lb-row',bar))if(!r.children.length)r.remove();
        }
      }
      // a Script: the profile's «+ Type» take the place of the generic + Node, + Child, + Sibling (ANALISI_BARRA_COMANDI §4, A)
      if(A.isScript(layer))this.scriptGrowRow(bar,layer);
      // «Mermaid»: the object as a .mmd file, for the seven objects with a Mermaid form (docs/ANALISI_MERMAID.md)
      if(window.MermaidIO&&MermaidIO.exportKind&&MermaidIO.exportKind(layer)&&!$('[data-layout-op="mermaid"]',bar)){
        let row=$('.lb-ops',bar);if(!row){row=document.createElement('div');row.className='lb-row lb-ops';bar.append(row);}
        if(row.children.length){const sp=document.createElement('span');sp.className='lb-sep';row.append(sp);}
        row.insertAdjacentHTML('beforeend',`<button class="cb-tile" data-layout-op="mermaid" title="${esc(tr('mermaid.export.t'))}"><span class="cb-icon" aria-hidden="true">${window.Icons.mermaid}</span><span class="cb-label">${esc(tr('mermaid.export.short'))}</span></button>`);}
      const pr=params||bar;
      for(const r of $$('input[type="range"]',pr)){const k=r.dataset.layoutK,v=A.layoutParamTarget(layer,k).value;if(!r._live&&+r.value!==+v){r.value=v;$(`[data-layout-out="${k}"]`,pr).textContent=this.sliderText(v,r.dataset.unit);}}
      // the unit can change while the bar stays: distances are shown in the area's unit
      for(const o of $$('output[data-layout-out]',pr)){const r=$(`[data-layout-k="${o.dataset.layoutOut}"]`,pr);if(r&&r.dataset.unit==='len'&&!r._live)o.textContent=this.sliderText(+r.value,'len');}
      const root=radial&&Layout.rootOf(layer);
      const dis=(o,v)=>{const b=$(`[data-layout-op="${o}"]`,bar);if(b)b.disabled=!v||layer.locked;};
      dis('add-node',true);dis('add-child',!!n);dis('add-sibling',!!n&&(L.type!=='hierarchical'&&L.type!=='radial'||Layout.parents(layer,n.id).length>0));dis('collapse',!!n&&kids>0);
      dis('focus',!!n&&n!==root);
dis('branch-axis',!!n&&n!==root);
      if(L.type==='swimlane'){const lane=A.laneOfSelection(layer),sel=A.selectedObjects();dis('lane-add',true);dis('pool-add',Layout.laneList(layer).top.some(x=>x.layoutLane==='lane'));dis('pool-remove',!!A.poolOfSelection(layer));if(L.kind==='sequence'){const ln=lane&&lane.layoutLane==='lane'?lane:null;dis('lane-detach',!!ln);$('[data-detach-label]',bar).textContent=opText(tr(ln?.layoutLaneInset?'lb.op.lane-reattach':'lb.op.lane-detach'));}
        const node=sel.length===1&&!Layout.isHeader(sel[0])&&sel[0].layoutLaneId&&lane;$('[data-lane-of]',bar).textContent=node?tr('lb.laneOf',{name:String(lane.text||'—').split('\n')[0]}):'';return;}
      const cl=$('[data-collapse-label]',bar);if(cl)cl.textContent=opText(tr(n?.layoutCollapsed?'lb.op.expand':'lb.op.collapse'));
      if(L.type==='gantt'){const s=A.selectedObjects(),o=s.length===1&&s[0].gantt&&s[0].type!=='line'?s[0]:null,sum=o&&Gantt.kindOf(o)==='summary'?o:null;
        dis('gantt-task',true);dis('gantt-excel',true);dis('gantt-summary',true);dis('gantt-milestone',true);dis('gantt-collapse',!!sum&&layer.objects.some(x=>x.gantt&&x.gantt.parent===sum.id));
        const gl=$('[data-gantt-collapse-label]',bar);if(gl)gl.textContent=opText(tr(sum&&sum.gantt.collapsed?'gantt.expand':'gantt.collapse'));}
    },
    // The «+ Type» of a Script in the layout row: what the selected node can grow (script.grow.k) or, with no single node,
    // a node of each concrete type (script.add.k). Commands of the registry, run by the command bar's own click handler.
    scriptGrowRow(bar,layer){
      if(!bar._script){bar._script=true;for(const b of $$('[data-layout-op="add-node"],[data-layout-op="add-child"],[data-layout-op="add-sibling"]',bar))b.remove();
        for(const s of $$('.lb-sep',bar))if(!s.previousElementSibling||!s.nextElementSibling||s.previousElementSibling.classList.contains('lb-sep')||s.nextElementSibling.classList.contains('lb-sep'))s.remove();
        let row=$('.lb-ops',bar);if(!row){row=document.createElement('div');row.className='lb-row lb-ops';bar.append(row);}
        const g=document.createElement('span');g.className='lb-grow';g.dataset.lbGrow='';row.prepend(g);if(row.children.length>1){const sp=document.createElement('span');sp.className='lb-sep';g.after(sp);}}
      const g=$('[data-lb-grow]',bar);if(!g)return;
      const sel=A.selectedObjects(),ids=[0,1,2,3,4,5].map(k=>'script.grow.'+k).concat([0,1,2,3,4,5].map(k=>'script.add.'+k)).filter(id=>Commands.applies(id,sel));
      const html=ids.map(id=>CommandBar.commandTile(id,sel)).join('');if(g._key===html)return;g._key=html;g.innerHTML=html;g.hidden=!ids.length;
      const sep=g.nextElementSibling;if(sep&&sep.classList.contains('lb-sep'))sep.hidden=!ids.length;
    },
    // The bar at the top: the complex object being worked on, then the commands and the keys (js/commandbar.js).
    context(){
      this.layoutBar();
      window.CommandBar?.render();
    }
  };
})();
