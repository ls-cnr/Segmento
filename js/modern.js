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
  const esc=R.esc,icon=n=>`<span class="ms" aria-hidden="true">${n}</span>`;
  const P=()=>UI.parts;
  const tr=I18n.t,tx=I18n.text,ta=I18n.attr;
  const headKindsAll=['none','filledArrow','openArrow','sharpArrow','hollowArrow','filledDiamond','openDiamond','filledCircle','openCircle','bar','crowFoot','one','zeroOrOne','oneOrMany','zeroOrMany'];
  // Optional properties made of several sections: "+ Testo" on a shape, "+ Sagoma" (outline, fill, stroke) on a text.
  const paneGroups={'text-group':{panes:['font','textpos'],after:'stroke'},'outline-group':{panes:['shape','fill','stroke'],after:'geometry'}};
  /* Sections of the inspector for each kind of selection: [section, 'open' | 'closed' | 'opt', condition].
   * open/closed: shown, and open or closed the first time (then each kind remembers its own choice);
   * opt: missing until added with its "+" button (or until the object uses it); the condition says when the button exists. */
  const INSPECTOR_LAYOUT={
    shape:[['geometry','closed'],['shape','open'],['fill','opt'],['stroke','open'],['text-group','opt'],['typo','opt','text'],['textshadow','opt','text'],['shadow','opt'],['image','opt'],['magnets','opt'],['connections','closed'],['action','opt'],['data','opt'],['note','opt']],
    line:[['stroke','open'],['line','open'],['arrows','opt'],['label','opt'],['shadow','opt'],['hops','opt'],['line-connections','closed'],['data','opt'],['note','opt']],
    text:[['geometry','closed'],['font','open'],['typo','opt'],['textpos','open'],['outline-group','opt'],['shadow','opt','outline'],['textshadow','opt'],['action','opt'],['data','opt'],['note','opt']],
    multi:[['geometry','closed','nonLine'],['align','open','nonLine'],['group','open'],['fill','closed','nonLine'],['shadow','closed'],['stroke','closed'],['font','closed','nonLine'],['textpos','closed','nonLine'],['typo','closed','nonLine'],['textshadow','closed','anyText'],['arrows','closed','allLines'],['line','closed','allLines'],['hops','closed','anyLine'],['label','closed','anyLine'],['line-connections','closed','allLines']],
    group:[['group','open'],['fill','open'],['stroke','open']],
    sagoma:[['group','open']], // a reference to a custom shape with several parts: closed, its parts come from the shape
    diagram:[['diagram','open'],['geometry','open'],['stroke','closed'],['fill','closed'],['font','closed'],['shadow','closed']],
    // a class of a UML class diagram, and a relation between two classes (its look follows from its kind)
    umlclass:[['umlclass','open'],['geometry','closed'],['fill','closed'],['stroke','closed'],['font','closed'],['shadow','opt'],['connections','closed'],['data','opt'],['note','opt']],
    umlline:[['umlrel','open'],['stroke','closed'],['line','closed'],['label','opt'],['line-connections','closed'],['data','opt'],['note','opt']],
    compound:[['compound','open'],['fill','open'],['stroke','open']],
    // a Computed shape (js/computed.js): fill, stroke and font give the colours and the font its script draws with
    // a node and a relation of a Script complex object: its type and attributes from the profile first
    get pnode(){return [['ptype','open'],...this.shape];},
    get pline(){return [['ptype','open'],...this.line];},
    phub:[['ptype','open'],['multipart','open'],['stroke','closed'],['data','opt'],['note','opt']],
    // the centre node of a multipart connection: its label, the heads of its branches, new branches
    hub:[['multipart','open'],['fill','closed'],['stroke','closed'],['font','closed'],['data','opt'],['note','opt']],
    computed:[['computed','open'],['geometry','closed'],['fill','closed'],['stroke','closed'],['font','closed'],['connections','closed'],['action','opt'],['data','opt'],['note','opt']],
  };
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
  let paneMap=new Map(),initialKind='',inspectorKey='',panelRevision='',stencilKey='',commands=[],lastTool='',legacySidebar='layers',raf=0;
  const extraPanes=new Set(),toolbarHost=()=>$('#toolbar');
  const modern=window.ModernUI={ready:false,legacy:false,panelName:null,entity:null,stencilSelection:null,contextBar:false,inspectorOverride:null,
    resetSelectionView(){this.entity=null;this.layerId=null;this.stencilSelection=null;this.inspectorOverride=null;},
    callLegacy(fn){const was=this.legacy;this.legacy=true;try{return fn();}finally{this.legacy=was;}},
    refresh(){if(!this.ready)return;window.UI?.parts?.refreshScriptPalette?.();this.toolbar();this.sidebar();this.inspector();this.status();},
    init(){
      if(this.ready)return;
      document.body.classList.add('modern');document.documentElement.dataset.theme='light';
      A.showRulers=false;A.showInspector=true;A.showSidebar=false;document.body.classList.add('no-rulers','no-sidebar');document.body.classList.remove('no-inspector');
      // Preserve the actual, event-bound controls while reorganising their presentation.
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),stencil=$('#stencil-browser'),pool=document.createElement('div');pool.id='property-store';pool.hidden=true;
      for(const pane of $$('.pane',ins)){paneMap.set(pane.dataset.pane,pane);pool.append(pane);const title=$('.pane-title',pane);if(I18n.has(paneKey(pane.dataset.pane))){title.dataset.i18n=paneKey(pane.dataset.pane);title.textContent=paneName(pane.dataset.pane);}}
      scroll.replaceChildren();ins.append(pool);
      $$('[data-cmd="combine"]',ins).forEach(b=>{b.disabled=true;b.title=tr('group.combineSoon');});
      const opIcon=(op)=>{const a='<rect x="2" y="2" width="10" height="10" rx="1"',b='<circle cx="12" cy="12" r="5.5"';const clip=`<defs><clipPath id="op-${op}-a"><rect x="2" y="2" width="10" height="10" rx="1"/></clipPath></defs>`;
        return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${clip}${op==='union'?`${a} fill="currentColor"/>${b} fill="currentColor"/>`:op==='intersection'?`${a} fill="none" stroke="currentColor"/>${b} fill="none" stroke="currentColor"/><circle cx="12" cy="12" r="5.5" fill="currentColor" clip-path="url(#op-${op}-a)"/>`:`${a} fill="currentColor"/>${b} fill="#fff" stroke="currentColor"/>`}</svg>`;};
      const addPane=(id,title,html)=>{const s=document.createElement('section');s.className='pane collapsed';s.dataset.pane=id;s.innerHTML=`<header><span class="disc">▸</span><span class="pane-title"${tx(title)}</span><span class="pane-summary"></span></header><div class="pane-body">${html}</div>`;pool.append(s);paneMap.set(id,s);return s;};
      addPane('umlclass','pane.umlclass',`<div class="irow"><span class="ilabel"${tx('uml.kind')}</span><span class="ictl"><select class="popup" data-uml="kind"${ta('aria-label','uml.kindAria')}>${Object.keys(M.UML_KINDS).map(k=>`<option value="${k}"${tx('uml.kinds.'+k)}</option>`).join('')}</select></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('common.name')}</span><span class="ictl"><input class="field" type="text" data-uml="name"${ta('aria-label','uml.nameAria')}></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('uml.stereotype')}</span><span class="ictl"><input class="field" type="text" data-uml="stereotype"${ta('placeholder','uml.stereotypeNone')}${ta('aria-label','uml.stereotype')}></span></div>`+
        `<div class="irow uml-attrs"><span class="ilabel" data-uml-attrs-label${tx('uml.attributes')}</span><span class="ictl"><textarea class="field area uml-members" data-uml="attrs" rows="3" spellcheck="false"${ta('aria-label','uml.attributes')}></textarea></span></div>`+
        `<div class="irow uml-show-attrs"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-uml="showAttrs"><span${tx('uml.showAttributes')}</span></label></span></div>`+
        `<div class="irow uml-ops"><span class="ilabel"${tx('uml.operations')}</span><span class="ictl"><textarea class="field area uml-members" data-uml="ops" rows="3" spellcheck="false"${ta('aria-label','uml.operations')}></textarea></span></div>`+
        `<p class="hint" data-uml-hint></p>`);
      addPane('computed','pane.computed',`<div class="irow"><span class="ilabel"${tx('computed.preset')}</span><span class="ictl"><span class="computed-value" data-computed="preset"></span></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('computed.state')}</span><span class="ictl"><span class="computed-value" data-computed="state"></span></span></div>`+
        `<p class="uml-warning" data-computed="error" hidden></p><div data-computed="props"></div><div data-computed="data"></div>`+
        `<div class="computed-actions"><button type="button" class="push" data-modern-action="computed-convert"${ta('title','computed.convertTitle')}${tx('diagram.convert')}</button><button type="button" class="push" data-modern-action="computed-edit"${tx('computed.editScript')}</button></div>`);
      addPane('umlrel','pane.umlrel',`<div class="uml-rels" role="group"${ta('aria-label','uml.relKind')}>${Object.keys(M.UML_RELS).map(k=>`<button type="button" class="uml-rel" data-uml-rel="${k}"><svg viewBox="0 0 28 18" width="34" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${({association:'<path d="M3 9h22"/>',aggregation:'<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="#fff"/>',composition:'<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="currentColor"/>',generalization:'<path d="M3 9h14"/><path d="M17 4l8 5-8 5z" fill="#fff"/>',realization:'<path d="M3 9h14" stroke-dasharray="3 2"/><path d="M17 4l8 5-8 5z" fill="#fff"/>',dependency:'<path d="M3 9h21" stroke-dasharray="3 2"/><path d="M19 4l6 5-6 5" fill="none"/>'})[k]}</svg><span${tx('uml.rels.'+k)}</span></button>`).join('')}</div>`+
        `<p class="hint" data-uml-rel-hint></p><p class="uml-warning" data-uml-warning hidden></p>`+
        `<div class="uml-ends"><datalist id="uml-mults">${M.UML_MULTS.map(m=>`<option value="${m}">`).join('')}</datalist>`+
        `<div class="irow"><span class="ilabel" data-uml-end-label="from"${tx('uml.source')}</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="from" data-uml-end-k="mult"${ta('placeholder','uml.multShort')}${ta('aria-label','uml.sourceMult')}><input class="field" type="text" data-uml-end="from" data-uml-end-k="role"${ta('placeholder','uml.roleShort')}${ta('aria-label','uml.sourceRole')}></span></div>`+
        `<div class="irow"><span class="ilabel" data-uml-end-label="to"${tx('uml.target')}</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="to" data-uml-end-k="mult"${ta('placeholder','uml.multShort')}${ta('aria-label','uml.targetMult')}><input class="field" type="text" data-uml-end="to" data-uml-end-k="role"${ta('placeholder','uml.roleShort')}${ta('aria-label','uml.targetRole')}></span></div>`+
        `<p class="hint"${tx('uml.endsHint')}</p></div>`+
        `<div class="group-actions"><button class="push" data-modern-action="uml-reverse"${ta('title','uml.reverseTitle')}${tx('uml.reverse')}</button></div>`);
      addPane('ptype','pane.ptype','<div data-ptype></div>');
      addPane('diagram','pane.diagram',`<div class="script-profile" data-script-profile hidden><div class="sp-head"><span class="sp-label"${tx('script.profile')}</span> <strong data-sp="name"></strong> <span class="sp-id" data-sp="id"></span></div><div class="sp-state" data-sp="state"></div><ul class="sp-errors" data-sp="errors"></ul><label class="sp-theme" data-sp="theme-row" hidden><span${tx('script.theme')}</span> <select data-sp="theme"></select></label><div class="sp-problems-head" data-sp="problems-head"></div><ul class="sp-problems" data-sp="problems"></ul><div class="sp-update" data-sp="update" hidden><span data-sp="update-text"></span><button class="push" data-modern-action="script-update"${tx('plib.update')}</button></div><label class="sp-lib"><span${tx('plib.fromLibrary')}</span> <select data-sp="lib"></select></label><div class="computed-actions"><button class="push" data-modern-action="script-profile"${tx('script.editProfile')}</button><button class="push" data-modern-action="script-restyle" hidden${ta('title','script.restyleTitle')}${tx('script.restyle')}</button></div><div class="computed-actions"><button class="push" data-modern-action="script-lib-save"${ta('title','plib.saveTitle')}${tx('plib.save')}</button><button class="push" data-modern-action="script-export"${ta('title','plib.exportTitle')}${tx('plib.export')}</button><button class="push" data-modern-action="script-import"${ta('title','plib.importScriptTitle')}${tx('plib.importDots')}</button></div></div><div class="group-actions"><button class="push" data-modern-action="diagram-edit"${ta('title','diagram.editPartsTitle')}${tx('diagram.editParts')}</button><button class="push" data-modern-action="diagram-convert"${ta('title','diagram.convertTitle')}${tx('diagram.convert')}</button></div><p class="hint"${tx('diagram.hint')}</p>`);
      addPane('multipart','pane.multipart',`<div class="irow"><span class="ilabel"${tx('multipart.label')}</span><span class="ictl"><input class="field" type="text" data-hub="label"${ta('placeholder','multipart.labelNone')}${ta('aria-label','multipart.label')}></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('multipart.head')}</span><span class="ictl"><select class="popup" data-hub="head"${ta('aria-label','multipart.head')}>${headKindsAll.map(k=>`<option value="${k}">${esc(tr('arrow.heads.'+k))}</option>`).join('')}</select></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('multipart.source')}</span><span class="ictl"><select class="popup" data-hub="source"${ta('aria-label','multipart.source')}></select></span></div>`+
        `<div class="irow"><span class="ilabel"></span><span class="ictl"><span class="hint" data-hub-count></span></span></div>`+
        `<div class="group-actions"><button type="button" class="push" data-modern-action="hub-add"${ta('title','multipart.addTitle')}${tx('multipart.add')}</button></div>`);
      addPane('group','pane.group',`<div class="group-actions"><button class="push" data-modern-action="group"${ta('title','group.groupTitle')}${tx('group.group')}</button><button class="push" data-modern-action="ungroup"${ta('title','group.ungroupTitle')}${tx('group.ungroup')}</button><button class="push" disabled${ta('title','common.notYetAvailable')}${tx('group.layout')}</button><button class="push" data-modern-action="multipart-join"${ta('title','multipart.joinTitle')}${tx('multipart.join')}</button></div><p class="hint" data-group-hint></p><div class="shape-ops" data-shape-ops><span class="sub-title"${tx('group.shapeOps')}</span><div class="shape-op-buttons"><button class="push shape-op" data-modern-action="op-union"${ta('title','group.unionTitle')}>${opIcon('union')}<span${tx('group.union')}</span></button><button class="push shape-op" data-modern-action="op-intersection"${ta('title','group.intersectionTitle')}>${opIcon('intersection')}<span${tx('group.intersection')}</span></button><button class="push shape-op" data-modern-action="op-difference"${ta('title','group.differenceTitle')}>${opIcon('difference')}<span${tx('group.difference')}</span></button></div><p class="hint" data-shape-ops-hint></p></div>`);
      addPane('compound','pane.compound',`<p class="compound-info" data-compound-info></p><button class="push" data-modern-action="restore-shapes"${tx('compound.restore')}</button>`);
      addPane('hops','pane.hops',`<div class="irow"><span class="ilabel"${tx('hops.crossings')}</span><span class="ictl"><select class="popup" data-k="hops"><option value="none"${tx('hops.none')}</option><option value="arc"${tx('hops.arc')}</option><option value="gap"${tx('hops.gap')}</option></select></span></div><p class="hint"${tx('hops.hint')}</p>`);
      paneMap.get('font').querySelector('.pane-body').insertAdjacentHTML('beforeend',`<div class="irow"><span class="ilabel"${tx('font.lineHeight')}</span><span class="ictl"><span class="num"><input type="number" min="0.5" max="4" step="0.1" data-k="font.lineHeight"${ta('aria-label','font.lineHeightAria')}><span class="unit">×</span></span></span></div>`);
      addPane('arrows','pane.arrows','');addPane('label','pane.label',`<div class="irow"><span class="ilabel"${tx('label.mode')}</span><span class="ictl"><select class="popup" data-k="labelMode"${ta('aria-label','label.modeAria')}>${['simple','pinned','leader','path'].map(v=>`<option value="${v}"${tx('label.modes.'+v)}</option>`).join('')}</select></span></div><div class="irow when-label-path"><span class="ilabel"${tx('label.pathStyle')}</span><span class="ictl"><select class="popup" data-k="labelPath"${ta('aria-label','label.pathStyleAria')}>${['rainbow','skew','ribbon','stair'].map(v=>`<option value="${v}"${tx('label.paths.'+v)}</option>`).join('')}</select></span></div><div class="irow when-label-path"><span class="ilabel"${tx('label.side')}</span><span class="ictl"><select class="popup" data-k="labelSide"${ta('aria-label','label.sideAria')}>${['above','on','below'].map(v=>`<option value="${v}"${tx('label.sides.'+v)}</option>`).join('')}</select></span></div><p class="hint when-label-anchor"${tx('label.anchorHint')}</p>`);addPane('magnets','pane.magnets','');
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
      const reverse=$('[data-cmd="reverseLine"]',paneMap.get('line'));reverse.dataset.cmd='swapLineEnds';reverse.dataset.i18n='arrow.swapEnds';arrowBody.append(reverse.closest('.irow'));
      const editLabel=$('[data-cmd="editLabel"]',paneMap.get('line'));paneMap.get('label').querySelector('.pane-body').append(editLabel.closest('.irow'));
      const magnets=$('[data-k="magnets"]',paneMap.get('connections'));paneMap.get('magnets').querySelector('.pane-body').append(magnets.closest('.irow'));
      addPane('line-connections','pane.connections',`<div class="connection-summary"></div><div class="detach-actions"><button class="push" data-modern-action="detach-from"${tx('connections.detachTail')}</button><button class="push" data-modern-action="detach-to"${tx('connections.detachHead')}</button></div>`);
      addPane('navigation','pane.navigation',`<button class="push" data-modern-action="guides"${tx('navigation.guides')}</button> <button class="push" data-modern-action="outline"${tx('navigation.outline')}</button>`);
      addPane('inheritance','pane.inheritance',`<p class="hint" data-inheritance-summary></p><button class="push" data-modern-action="reset-all-inheritance"${tx('inheritance.resetAll')}</button> <button class="push" data-modern-action="push-all-inheritance"${ta('title','inheritance.pushAllTitle')}${tx('inheritance.pushAll')}</button>`);
      addPane('layer-props','pane.layer',`<div class="irow"><span class="ilabel"${tx('common.name')}</span><span class="ictl"><input class="field" type="text" data-layer-k="name"${ta('aria-label','layer.nameAria')}></span></div>`+
        ['visible','printable','locked'].map(k=>`<div class="irow"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-layer-k="${k}"><span${tx('layer.'+k)}</span></label></span></div>`).join('')+
        `<div class="irow"><span class="ilabel"${tx('layer.drawing')}</span><span class="ictl layer-facts"><span class="draw-state" data-layer-draw-state></span><button class="push" data-modern-action="draw-on-layer">${icon('edit')} <span${tx('layer.drawOnThis')}</span></button></span></div>`+
        `<div class="irow"><span class="ilabel"${tx('layer.objects')}</span><span class="ictl"><span data-layer-count></span></span></div>`+

        `<div class="irow"><span class="ilabel"></span><span class="ictl"><button class="push" data-modern-action="duplicate-layer"${tx('menu.canvas.duplicateLayer')}</button><button class="push" data-modern-action="delete-layer"${tx('menu.canvas.deleteLayer')}</button></span></div>`);
      stencil.classList.remove('ins-page');$('#sidebar').append(stencil);stencil.hidden=true;
      const rail=document.createElement('nav');rail.id='tool-rail';rail.dataset.i18nAriaLabel='rail.aria';$('.main').prepend(rail);
      rail.innerHTML=`<div class="rail-tools">${[['select','near_me'],['shape','shapes'],['line','conversion_path'],['text','title'],['pen','draw']].map(([id,ic])=>`<button class="rail-item" data-tool="${id}" data-rail-tool="${id}"${ta('title','rail.'+id+'Title')}>${icon(ic)}<span${tx('rail.'+id)}</span></button>`).join('')}<button class="rail-item" data-rail-object aria-haspopup="true"${ta('title','rail.objectTitle')}>${icon('schema')}<span${tx('rail.object')}</span></button><button class="rail-item" data-tool="computed" data-rail-tool="computed"${ta('title','rail.computedTitle')}>${window.Icons.computed}<span${tx('rail.computed')}</span></button><button class="rail-item rail-mode" data-rail-mode="points" aria-pressed="false" hidden${ta('title','rail.pointsTitle')}>${icon('polyline')}<span${tx('rail.points')}</span></button><button class="rail-item rail-arrange" data-rail-arrange="front" hidden${ta('title','rail.frontTitle')}>${window.Icons.front}<span${tx('rail.front')}</span></button><button class="rail-item rail-arrange" data-rail-arrange="back" hidden${ta('title','rail.backTitle')}>${window.Icons.back}<span${tx('rail.back')}</span></button><button class="rail-item rail-selection" data-rail-selection="similar" hidden${ta('title','rail.similarTitle')}>${icon('content_copy')}<span${tx('rail.similar')}</span></button><button class="rail-item rail-selection" data-rail-selection="connected" hidden${ta('title','rail.connectedTitle')}>${icon('schema')}<span${tx('rail.connected')}</span></button><button class="rail-item rail-mode" data-rail-mode="guides" aria-pressed="false"${ta('title','rail.guidesTitle')}>${icon('straighten')}<span${tx('rail.guides')}</span></button></div><div class="rail-panels"><span class="rail-caption"${tx('rail.panels')}</span>${[['layers','layers'],['stencil','category'],['styles','palette'],['commands','menu']].map(([id,ic])=>`<button class="rail-item" data-rail-panel="${id}">${icon(ic)}<span${tx('panel.'+id)}</span></button>`).join('')}</div>`;
      rail.ondblclick=e=>{const tool=e.target.closest('[data-rail-tool]');if(tool)A.setTool(tool.dataset.railTool,true);};
      rail.onclick=e=>{const selection=e.target.closest('[data-rail-selection]');if(selection){if(A.selection.length)window.SelectMore[selection.dataset.railSelection]();return;}if(e.target.closest('[data-rail-object]')){this.objectFlyout();return;}if(e.target.closest('[data-rail-mode="points"]')){A.togglePointEdit();this.refresh();return;}if(e.target.closest('[data-rail-mode="guides"]')){A.toggleGuideMode();this.refresh();return;}{const ar=e.target.closest('[data-rail-arrange]');if(ar){A.arrange(ar.dataset.railArrange);this.refresh();return;}}const tool=e.target.closest('[data-rail-tool]'),panel=e.target.closest('[data-rail-panel]');if(tool){this.resetSelectionView();A.setTool(tool.dataset.railTool);this.refresh();}if(panel){if(panel.dataset.railPanel==='layers')legacySidebar='layers';this.panel(this.panelName===panel.dataset.railPanel?null:panel.dataset.railPanel);}};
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
      const setTool=A.setTool.bind(A);A.setTool=(...args)=>{this.inspectorOverride=null;this.stencilSelection=null;this.entity=null;if(['shape','line','text','pen','object'].includes(args[0])&&args[0]!==A.tool)A.select([]);if(args[0]!=='object')$('#object-flyout')?.remove();setTool(...args);this.inspector();};
      const scroller=$('#scroller');scroller.addEventListener('scroll',()=>this.context(),{passive:true});
      const label=document.createElement('button');label.id='area-caption';label.className='area-caption';label.onclick=()=>this.selectEntity('area');$('#stage').prepend(label);
      const context=document.createElement('div');context.id='object-contextbar';context.hidden=true;$('.editor').append(context);
      const lbar=document.createElement('div');lbar.id='layout-bar';lbar.hidden=true;lbar.setAttribute('role','toolbar');lbar.dataset.i18nAriaLabel='layoutBar.aria';$('.editor').append(lbar);
      lbar.addEventListener('change',e=>{const k=e.target.dataset.layoutK;if(!k)return;if(e.target.type==='range'){e.target._live=false;return;}A.setLayoutParam(A.workingLayoutLayer(),k,e.target.value);});
      // sliders: the diagram follows while dragging, a single ⌘Z step for the whole drag
      lbar.addEventListener('input',e=>{const el=e.target,k=el.dataset.layoutK,layer=A.workingLayoutLayer();if(el.type!=='range'||!k||!layer)return;if(!el._live){A.checkpoint();el._live=true;}const t=A.layoutParamTarget(layer,k);t.obj[t.key]=+el.value;const out=$(`[data-layout-out="${k}"]`,lbar);if(out)out.textContent=window.ModernUI.sliderText(+el.value,el.dataset.unit);A.changed();});
      lbar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.layoutSet){const [k,v]=b.dataset.layoutSet.split(':');A.setLayoutParam(A.workingLayoutLayer(),k,v);}else if(b.dataset.layoutOp)A.layoutOp(b.dataset.layoutOp);});
      lbar.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.layoutK){e.target.blur();}if(!e.metaKey&&!e.ctrlKey)e.stopPropagation();});
      const multi=document.createElement('div');multi.id='selection-chips';$('#ins-heading').after(multi);
      const add=document.createElement('div');add.id='add-properties';scroll.after(add);
      ins.addEventListener('click',e=>{
        if(e.target.closest('.pane > header')&&this.paneCategory){for(const p of $$('.ins-scroll > .pane',ins))rememberPane(this.paneCategory,p.dataset.pane,!p.classList.contains('collapsed'));savePaneMemory();}
        const chip=e.target.closest('[data-add-property]');if(chip){const id=chip.dataset.addProperty;for(const o of A.selectedObjects())extraPanes.add(o.id+':'+id);if(!A.selection.length)extraPanes.add('tool:'+id);for(const pid of paneGroups[id]?.panes||[id]){paneMap.get(pid)?.classList.remove('collapsed');rememberPane(this.paneCategory,pid,true);}savePaneMemory();if(id==='text-group'&&A.selection.length===1&&!A.isLocked(A.selectedObjects()[0])){this.inspector();A.beginTextEdit(A.selectedObjects()[0]);return;}if(id==='shadow')P().applyAll('shadow.type','drop');if(id==='fill'||id==='arrows'){const ts=A.selectedObjects().filter(o=>!A.isLocked(o)&&(id==='fill'?o.type!=='line'&&(!o.fill||o.fill.type==='none'):o.type==='line'&&!this.paneApplied(o,'arrows')));if(ts.length){A.checkpoint();ts.forEach(o=>{if(id==='fill')o.fill={type:'solid',color:'#ffffff',color2:'#b8c8dc',angle:90,...(o.fill||{}),type:'solid'};else o.head='filledArrow';});A.changed();}}if(id==='textshadow'){const ts=A.selectedObjects().filter(o=>o.type!=='line'&&!A.isLocked(o));if(ts.length){A.checkpoint();ts.forEach(o=>{o.textShadow={type:'drop',color:'#000000',opacity:.5,blur:3,dx:1,dy:2,...(o.textShadow||{}),type:'drop'};});A.changed();}}this.inspector();if(id==='label')A.beginTextEdit(A.selectedLine());}
        const action=e.target.closest('[data-modern-action]')?.dataset.modernAction;if(action==='guides'||action==='outline')this.showSidebar(action);
        if(action==='detach-from'||action==='detach-to'){const which=action==='detach-from'?0:1,field=which?'to':'from',lines=A.selectedObjects().filter(o=>o.type==='line'&&!A.isLocked(o)&&!A.laidOut(o)&&o[field]);if(lines.length){A.checkpoint();for(const line of lines)A.detachEnd(line,which);A.changed();}}
        if(action==='hub-add'){const o=A.selectedObjects()[0];if(A.isHub(o))A.multipartAdd(o);}
        if(action==='multipart-join')A.multipartJoin();
        if(action==='computed-convert'){const o=A.selectedObjects()[0];if(o)A.convertComputed(o);}
        if(action==='computed-edit'){const o=A.selectedObjects()[0];if(o&&window.ScriptEditor)ScriptEditor.open(o);}
        if(action==='group')A.groupSelection();
        if(action?.startsWith('op-'))A.combineShapes(action.slice(3));
        if(action==='restore-shapes')A.restoreShapes();
        if(action==='ungroup')A.ungroupSelection();
        if(action==='diagram-edit'){const h=A.selectedDiagram();if(h)A.enterFocus(h.id);}
        if(action==='script-profile'){const h=A.selectedDiagram();if(h&&window.ProfileUI)ProfileUI.open(h.id);}
        if(action==='script-update'){const h=A.selectedDiagram(),e=h&&window.ProfileLib&&ProfileLib.newer(h);if(e&&!h.locked)A.setScriptProfile(h,e.source).then(()=>{this.refresh();A.toast(tr('plib.updated',{name:e.name||e.id,v:e.version}));});}
        if(action==='script-lib-save'){const h=A.selectedDiagram();if(h&&window.ProfileLib)ProfileLib.save(h.layout.profile.source).then(r=>A.toast(r.message));}
        if(action==='script-export'){const h=A.selectedDiagram();if(h&&window.ProfileLib)ProfileLib.exportFile(h.layout.profile.source);}
        if(action==='script-import'){const h=A.selectedDiagram();if(h&&!h.locked&&window.ProfileLib)ProfileLib.pick().then(async f=>{if(!f)return;const r=await ProfileLib.readFile(f);if(!r.ok){A.toast(r.message);return;}await A.setScriptProfile(h,r.source);const s=await ProfileLib.save(r.source);this.refresh();A.toast(s.message);});}
        if(action==='script-restyle'){const h=A.selectedDiagram();if(h)A.scriptRestyle(h);}
        if(action==='diagram-convert'){const h=A.selectedDiagram();if(h)A.convertDiagram(h);}
        if(action==='uml-reverse'){P().runCmd('reverseLine');}
        const relBtn=e.target.closest('[data-uml-rel]');if(relBtn&&!relBtn.disabled){const l=A.selectedObjects()[0];if(l)A.setUmlRel(l,relBtn.dataset.umlRel);}
        if(action==='exit-focus')A.exitFocus();
        if(action==='reset-all-inheritance'){A.checkpoint();for(const id of M.SECTIONS)M.resetSection(A.doc,A.canvas(),id);A.changed();}
        if(action==='push-all-inheritance'){A.checkpoint();M.ensureInheritance(A.doc);for(const id of M.SECTIONS)if(!A.canvas().inherit[id])M.pushSection(A.doc,A.canvas(),id);A.changed();}
        const layerNow=this.selectedLayer();
        if(layerNow&&action==='draw-on-layer')this.drawOn(layerNow);
        if(layerNow&&action==='duplicate-layer'){A.activeLayerId=layerNow.id;A.duplicateLayer();this.selectEntity('layer',A.activeLayerId);}
        if(layerNow&&action==='delete-layer'&&A.canvas().layers.length>1){A.activeLayerId=layerNow.id;A.deleteLayer();this.selectEntity('area');}
        if(action==='link-end-sizes'){const targets=A.targets();P().applyAll('linkEndSizes',!targets.every(o=>o.linkEndSizes));this.inspector();}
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
      ins.addEventListener('change',e=>{
        const ee=e.target.closest('[data-uml-end]');if(ee){const l=A.selectedObjects()[0];if(l&&l.type==='line')A.setUmlEnd(l,ee.dataset.umlEnd,ee.dataset.umlEndK,ee.value);return;}
        const he=e.target.closest('[data-hub]');if(he){const o=A.selectedObjects()[0];if(A.isHub(o))A.setHub(o,he.dataset.hub,he.value);return;}
        const ue=e.target.closest('[data-uml]');if(ue){const o=A.selectedObjects()[0];if(o&&o.uml){const k=ue.dataset.uml;A.setUml(o,k,ue.type==='checkbox'?ue.checked:k==='attrs'||k==='ops'?ue.value.split('\n').map(l=>l.replace(/\s+$/,'')).filter(l=>l.trim()).join('\n'):ue.value);}return;}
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
      this.buildToolbar();this.buildCommands();this.ready=true;this.panel(null);this.refresh();
      A.on(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>this.refresh());});
      // Native close/create commands and the browser command palette share the same tab actions.
      const close=this.findMenu('menu.file.close');if(close)close.action=()=>Documents.close(Documents.activeId);
      window.addEventListener('resize',()=>{this.status();this.context();});
    },
    buildToolbar(){
      toolbarHost().innerHTML=`<div class="modern-traffic" aria-hidden="true"></div><div id="document-tabs" role="tablist"${ta('aria-label','toolbar.documents')}></div><button class="icon-button new-document" id="new-document"${ta('title','toolbar.newTab')}>${icon('add')}</button><div class="window-drag" data-tauri-drag-region></div><div class="file-actions"><button class="icon-button" id="modern-undo"${ta('title','toolbar.undo')}>${icon('undo')}</button><button class="icon-button" id="modern-redo"${ta('title','toolbar.redo')}>${icon('redo')}</button><i></i><button id="modern-open">${icon('folder_open')}<span${tx('toolbar.open')}</span></button><button id="modern-save">${icon('save')}<span${tx('toolbar.save')}</span><b class="save-dot"></b></button><i></i><button id="tb-export">${icon('ios_share')}<span${tx('toolbar.export')}</span></button><button class="icon-button" id="modern-settings"${ta('title','toolbar.settings')}>${icon('settings')}</button></div>`;
      $('#new-document').onclick=()=>Documents.newTab();$('#modern-open').onclick=()=>A.openFile();$('#modern-save').onclick=()=>A.saveFile();$('#tb-export').onclick=()=>Exporter.open();$('#modern-undo').onclick=()=>A.undo();$('#modern-redo').onclick=()=>A.redo();$('#modern-settings').onclick=()=>window.Settings?.open();
      $('#document-tabs').onclick=e=>{const tab=e.target.closest('[data-document-id]');if(!tab)return;if(e.target.closest('[data-close-tab]'))Documents.close(tab.dataset.documentId);else Documents.activate(tab.dataset.documentId);};
    },
    toolbar(){
      const host=$('#document-tabs');if(!host)return;
      const tabs=Documents.list();const key=JSON.stringify(tabs.map(t=>[t.id,t.doc?.title,t.dirty]))+Documents.activeId+I18n.lang;
      if(host.dataset.key!==key){host.dataset.key=key;host.innerHTML=tabs.map(t=>`<div class="document-tab${t.id===Documents.activeId?' active':''}" role="tab" tabindex="0" aria-selected="${t.id===Documents.activeId}" data-document-id="${t.id}">${icon('schema')}<span>${esc(this.docTitle(t.doc.title))}</span>${t.dirty?`<b class="tab-dirty" title="${esc(tr('toolbar.unsaved'))}"></b>`:''}<button data-close-tab title="${esc(tr('toolbar.closeTab'))}">${icon('close')}</button></div>`).join('');host.onkeydown=e=>{const tab=e.target.closest('[data-document-id]');if(tab&&(e.key==='Enter'||e.key===' ')){e.preventDefault();Documents.activate(tab.dataset.documentId);}if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const i=tabs.findIndex(t=>t.id===Documents.activeId),step=e.key==='ArrowRight'?1:-1;Documents.activate(tabs[(i+step+tabs.length)%tabs.length].id);$(`[data-document-id="${Documents.activeId}"]`,host)?.focus();}};}
      $('#modern-undo').disabled=!M.History.undo.length;$('#modern-redo').disabled=!M.History.redo.length;$('#modern-save').classList.toggle('dirty',A.dirty);$('#modern-save').disabled=Documents.saving;
      {const gb=$('[data-rail-mode="guides"]');if(gb){gb.classList.toggle('mode-on',!!A.guideMode);gb.setAttribute('aria-pressed',String(!!A.guideMode));}}{const pb=$('[data-rail-mode="points"]');if(pb){pb.hidden=!A.pointTarget();pb.classList.toggle('mode-on',!!A.pointEdit);pb.setAttribute('aria-pressed',String(!!A.pointEdit));}}
      $$('[data-rail-selection]').forEach(b=>{b.hidden=!A.selection.length;});
      {const free=A.selectedObjects().some(o=>!A.isLocked(o));$$('[data-rail-arrange]').forEach(b=>{b.hidden=!free;});}
      $$('[data-rail-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.railTool===A.tool);b.setAttribute('aria-pressed',String(b.dataset.railTool===A.tool));});
      {const ob=$('[data-rail-object]');if(ob){ob.classList.toggle('active',A.tool==='object');ob.setAttribute('aria-pressed',String(A.tool==='object'));}}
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
      legacySidebar=tab==='selection'?'selection':tab==='outline'?'outline':tab==='guides'?'guides':'layers';this.panel('layers');
      $('#modern-panel-head strong').textContent=tr(legacySidebar==='guides'?'navigation.guides':legacySidebar==='outline'?'navigation.outline':'panel.layers');
    },
    sidebar(){
      if(!this.ready)return;
      const name=this.panelName,body=$('#sb-body'),content=$('#modern-panel-content'),stencil=$('#stencil-browser');
      const styles=window.StyleKit?.host();if(styles)styles.hidden=name!=='styles';$('[data-panel-search]').hidden=name==='styles'||name==='layers';
      body.hidden=name!=='layers';content.hidden=name!=='commands';stencil.hidden=name!=='stencil';$('#layer-actions').hidden=name!=='layers';$('.sb-footer').hidden=name!=='layers';
      $('#modern-panel-head strong').textContent=tr(name==='stencil'?'panel.stencil':name==='styles'?'panel.styles':name==='commands'?'panel.commands':legacySidebar==='guides'?'navigation.guides':legacySidebar==='outline'?'navigation.outline':'panel.layers');
      if(name==='layers'){
        const revision=JSON.stringify([I18n.lang,A.doc,A.ci,A.selection,A.focusGroup,A.pointEdit,A.selVertex,A.activeLayerId,this.entity,this.layerId,legacySidebar,P().sidebarRevision()]);
        if(revision!==panelRevision){
          this.callLegacy(()=>P().setSidebarTab(legacySidebar));
          if(legacySidebar==='layers')body.insertAdjacentHTML('afterbegin',`<button class="document-master${this.entity==='document'?' selected':''}" data-entity="document">${icon('tune')}<span>${esc(tr('layers.document'))}</span><small>${esc(tr('layers.documentDefaults'))}</small></button>`);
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
        script:g('<path d="M5 2.8h9l4.5 4.5v13.9H5z"/><path d="M14 2.8v4.5h4.5"/><path d="M9.2 10.8 7.2 13l2 2.2M13.8 10.8l2 2.2-2 2.2"/><path d="M12.4 10.2l-1.4 5.6"/>'),
        sequence:g('<rect x="2.5" y="3" width="6" height="4" rx="1"/><rect x="15.5" y="3" width="6" height="4" rx="1"/><path d="M5.5 7v14M18.5 7v14" stroke-dasharray="2 2"/><path d="M5.5 11h11m-2-2 2 2-2 2M18.5 16h-11m2-2-2 2 2 2"/>')};
      const f=document.createElement('div');f.id='object-flyout';f.className='object-flyout';f.setAttribute('role','menu');
      f.style.left=(r.right+6)+'px';f.style.top=r.top+'px';
      f.innerHTML=Object.keys(A.DIAGRAM_KINDS).map(k=>{const label=esc(A.diagramLabel(k));return `<button role="menuitem" data-object-kind="${k}" class="${A.tool==='object'&&A.objectKind===k?'on':''}" title="${esc(tr('object.placeTitle',{kind:A.diagramLabel(k)}))}">${ICONS[k]}<span>${label}</span></button>`;}).join('');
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
    // The problems of a Script (or of one of its parts) as a list: a click selects the objects a problem is about,
    // inside the Script ("Modifica parti").
    problemList(ul,list,h,head){
      if(!ul)return;
      const P=A.scriptP(h),e=list.filter(p=>p.severity==='error').length,w=list.length-e;
      if(head)head.textContent=P?tr('script.problems')+(list.length?' · '+tr('script.problemCount',{e,w}):''):'';
      if(!P){ul.innerHTML='';return;}
      const key=JSON.stringify(list);if(ul.dataset.key===key)return;ul.dataset.key=key;
      ul.innerHTML=list.length?list.slice(0,30).map((p,i)=>`<li class="${p.severity}"><button type="button" data-problem="${i}">${esc(p.message)}${p.ids.length?'':` <span class="pe-dim">(${esc(tr('script.diagramWide'))})</span>`}</button></li>`).join('')+(list.length>30?`<li class="more">${esc(tr('script.more',{n:list.length-30}))}</li>`:''):`<li class="none">${esc(tr('script.noProblems'))}</li>`;
      ul.onclick=(ev)=>{const b=ev.target.closest('[data-problem]');if(!b)return;const p=list[+b.dataset.problem];if(!p||!p.ids.length)return;if(A.focusGroup!==h.id)A.enterFocus(h.id);A.select(p.ids.filter(id=>A.find(id)));this.refresh();};
    },
    // The profile of a Script complex object in its inspector: name, id and version, and whether it is valid, with the
    // first mistakes at their line and column. A profile not read yet is read in the background, then shown.
    scriptProfilePane(dp,h){
      const box=$('[data-script-profile]',dp);if(!box)return;
      const A=window.App,on=A.isScript(h);box.hidden=!on;if(!on)return;
      const src=h.layout.profile.source,res=A.scriptProfile(h),sp=(k)=>$(`[data-sp="${k}"]`,box);
      if(!res){sp('state').textContent=tr('script.reading');sp('errors').innerHTML='';if(box._reading!==src){box._reading=src;Profile.check(src).then(()=>{if(box._reading===src)this.refresh();},()=>{});}return;}
      const P=res.profile,L=h.layout.profile;
      sp('name').textContent=P?Profile.text(P.name):(L.id||tr('script.unnamed'));
      sp('id').textContent=L.id?`${L.id} · v${L.version||1}`:'';
      const st=sp('state');st.className='sp-state '+(res.ok?(res.warnings.length?'warn':'ok'):'bad');
      st.textContent=res.ok?(res.warnings.length?tr('script.validWarnings',{n:res.warnings.length}):tr('script.valid')):tr(res.errors.length===1?'script.error1':'script.errors',{n:res.errors.length});
      this.problemList(sp('problems'),A.scriptProblems(h),h,sp('problems-head'));
      // the theme: a menu when the profile has more than one; «Stile del tema» when parts have hand-made styles
      const names=P?Object.keys(P.themes||{}):[],row=sp('theme-row'),sel=sp('theme');row.hidden=names.length<2;
      if(names.length>1){const key=names.join('|')+'/'+A.scriptTheme(h,P);if(sel.dataset.key!==key){sel.dataset.key=key;sel.innerHTML=names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');sel.value=A.scriptTheme(h,P);sel.onchange=()=>A.setScriptTheme(h,sel.value);}sel.disabled=!!h.locked;}
      const rs=$('[data-modern-action="script-restyle"]',box);rs.hidden=!h.objects.some(o=>o.pown&&o.pown.length);rs.disabled=!!h.locked;
      // the library (phase 6): a newer version of this profile, another profile, save, export, import
      if(window.ProfileLib){
        const nw=ProfileLib.newer(h),up=sp('update');up.hidden=!nw;if(nw){sp('update-text').textContent=tr('plib.newer',{v:nw.version,cur:L.version||1});$('[data-modern-action="script-update"]',box).disabled=!!h.locked;}
        const lib=ProfileLib.list().filter(e=>e.id),ls=sp('lib'),cur=lib.some(e=>e.id===L.id)?L.id:'',key=lib.map(e=>e.id+':'+e.version+':'+e.name).join('|')+'/'+cur+'/'+I18n.lang;
        if(ls.dataset.key!==key){ls.dataset.key=key;ls.innerHTML=(cur?'':`<option value="">${esc(L.id||tr('script.unnamed'))}</option>`)+lib.map(e=>`<option value="${esc(e.id)}">${esc(e.name||e.id)}${e.builtin?'':' ★'}</option>`).join('');ls.value=cur;
          ls.onchange=()=>{const e=ProfileLib.find(ls.value);if(!e||e.id===h.layout.profile.id&&e.source===h.layout.profile.source)return;if(!confirm(tr('plib.replaceConfirm',{name:e.name||e.id}))){ls.value=cur;return;}A.setScriptProfile(h,e.source).then(()=>this.refresh());};}
        ls.disabled=!!h.locked;
        $('[data-modern-action="script-lib-save"]',box).disabled=!res.ok||!(P&&P.id);
        $('[data-modern-action="script-import"]',box).disabled=!!h.locked;
      }
      const list=[...res.errors,...res.warnings].slice(0,6);
      sp('errors').innerHTML=list.map(e=>`<li class="${res.errors.includes(e)?'bad':'warn'}"><span class="sp-at">${esc(tr('script.at',{line:e.line,col:e.col}))}</span> ${esc(e.message)}</li>`).join('')+(res.errors.length+res.warnings.length>list.length?`<li class="more">${esc(tr('script.more',{n:res.errors.length+res.warnings.length-list.length}))}</li>`:'');
    },
    inspector(){
      if(!this.ready)return;
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),pool=$('#property-store'),heading=$('#ins-heading'),sel=A.selectedObjects(),types=[...new Set(sel.map(o=>this.kind(o)))];
      let title='',subtitle='',glyph='near_me',base=[],optional=[],dummyDocument=false,layout='';
      const creating=!sel.length&&!this.entity&&A.tool!=='select'&&!['hand','zoom','browse'].includes(A.tool);
      if(this.entity==='document'){
        title=tr('layers.document');subtitle=tr('ins.documentSubtitle');glyph='tune';base=['csize','units','grid','cfill','navigation','defaults','docdata','margins'];
      }else if(this.entity==='layer'&&this.selectedLayer()){
        const layer=this.selectedLayer();title=this.layerName(layer);subtitle=tr('ins.layerSubtitle',{area:M.displayName(A.canvas().name),n:layer.objects.length});glyph='layers';base=['layer-props'];
      }else if(this.entity==='area'){
        title=M.displayName(A.canvas().name);subtitle=tr('ins.areaSubtitle',{n:A.canvas().layers.length});glyph='description';base=['csize','units','grid','cfill','bgimage','cdata','inheritance'];
      }else if(this.stencilSelection&&sel.length&&!(sel.length===1&&sel[0].shape==='Computed'&&sel[0].computed)){
        title=M.stencilName(this.stencilSelection.name);subtitle=tr('ins.stencilSubtitle',{section:M.stencilSection(this.stencilSelection.sec)});glyph='category';
        base=['geometry','fill','stroke','font','connections'];optional=['shadow','image','magnets','data'];
      }else if(!sel.length&&!creating){
        heading.innerHTML=`<div class="empty-inspector">${icon('near_me')}<strong>${esc(tr('ins.noSelection'))}</strong><p>${tr('ins.noSelectionHint')}</p></div>`;
      }else if(creating){
        title=tr(A.tool==='line'?'ins.newLine':A.tool==='text'?'ins.newText':'ins.newShape');subtitle=tr('ins.initialStyle');glyph=A.tool==='line'?'conversion_path':A.tool==='text'?'title':'shapes';base=A.tool==='line'?['stroke','arrows','line']:['shape','fill','stroke','font','typo','textpos'];optional=['shadow','image'];
      }else if(sel.length===1){
        const o=sel[0],kind=this.kind(o);title=kind==='line'?tr('ins.connector'):P().objName(o);subtitle=kind==='line'?tr('ins.lineSubtitle',{from:tr(o.from?'ins.attached':'ins.free'),to:tr(o.to?'ins.attached':'ins.free')}):kind==='text'?tr('ins.textSubtitle'):tr('ins.shapeSubtitle',{shape:(o.sagoma&&window.ShapeLib?.find(o.sagoma)?.name)||M.shapeLabel(o.shape)});glyph=kind==='line'?'conversion_path':kind==='text'?'title':'crop_square';
        layout=kind;
        if(A.isHub(o)&&!(o.ptype&&A.scriptOf(o))){title=tr('pane.multipart');subtitle=tr('ins.multipartSubtitle',{n:A.hubBranches(o).length});glyph='hub';layout='hub';}
        else if(o.shape==='Computed'&&o.computed&&window.Computed&&!(o.ptype&&A.scriptOf(o))){title=Computed.presetName(o);subtitle=tr('ins.computedSubtitle');glyph='dashboard';layout='computed';}
        else if(o.uml){title=o.uml.name||tr('uml.kinds.class');subtitle=tr('ins.umlClassSubtitle',{kind:tr('uml.kinds.'+(M.UML_KINDS[o.uml.kind]?o.uml.kind:'class'))});glyph='schema';layout='umlclass';}
        else if(!o.isText&&!o.layoutLane&&A.scriptOf(o)){const rel=A.isRel(o),P=A.scriptP(A.scriptOf(o)),T=P&&o.ptype&&(rel?P.edges[o.ptype]:P.nodes[o.ptype]);title=T?(rel?T.name:Profile.typeLabel(T)):tr(o.ptype?'ptype.unknownShort':'ptype.untyped');subtitle=tr(rel?'ptype.relationOf':'ptype.nodeOf',{name:P?Profile.text(P.name):'Script'});glyph=A.isHub(o)?'hub':'schema';layout=A.isHub(o)?'phub':o.type==='line'?'pline':'pnode';}
        else if(o.type==='line'&&o.umlRel&&A.classDiagramOf(o)){title=tr('pane.umlrel');subtitle=(M.UML_RELS[o.umlRel]?tr('uml.rels.'+o.umlRel):'')+(o.umlInvalid?tr('ins.umlNotAllowed'):'');glyph='conversion_path';layout='umlline';}
      }else{
        title=tr('ins.nObjects',{n:sel.length});subtitle=tr('ins.commonProperties');glyph='select_all';layout='multi';
      }
      if(sel.length===1&&sel[0].combined){const c=sel[0].combined,opName=tr({union:'group.union',intersection:'group.intersection',difference:'ins.subtraction'}[c.op]||'ins.operation');title=tr('pane.compound');subtitle=tr('ins.compoundSubtitle',{op:opName,n:c.originals.length});glyph='shape_line';layout='compound';}
      const selGroup=sel.length>1?A.selectedGroup():null;
      if(selGroup){const kids=M.groupChildren(A.canvas(),selGroup).length;title=M.groupById(A.canvas(),selGroup)?.name||tr('pane.group');subtitle=tr('ins.groupSubtitle',{kids,n:sel.length});glyph='select_all';layout='group';}
      const selRef=selGroup&&M.groupById(A.canvas(),selGroup)?.sagoma?window.ShapeLib?.find(M.groupById(A.canvas(),selGroup).sagoma):null;
      if(selRef){title=selRef.name;subtitle=tr('ins.sagomaSubtitle',{n:selRef.parts.length});glyph='category';layout='sagoma';}
      const selDiagram=selGroup?A.selectedDiagram():null;
      if(selDiagram){const kind=A.diagramKind(selDiagram.layout);title=tr('ins.diagramTitle',{kind:A.diagramLabel(kind)});subtitle=tr('ins.diagramSubtitle',{name:selDiagram.diagram.name,n:sel.length});glyph='schema';layout='diagram';}
      const paneDefaults={};
      if(layout){
        // the sections of this kind of selection, in order: open, closed, or optional (added with a "+" button)
        const applied=(id)=>sel.some(o=>extraPanes.has(o.id+':'+id))||sel.some(o=>this.paneApplied(o,id));
        const nonLine=sel.some(o=>o.type!=='line'),anyLine=sel.some(o=>o.type==='line');
        const when={text:()=>applied('text-group'),outline:()=>applied('outline-group'),anyText:()=>sel.some(o=>o.isText||!!o.text),anyLine:()=>anyLine,nonLine:()=>nonLine,allLines:()=>!nonLine};
        for(const [id,mode,req] of INSPECTOR_LAYOUT[layout]){
          if(req&&!when[req]())continue;
          if(id==='align'&&sel.every(o=>A.laidOut(o)))continue; // the automatic layout places them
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
      {const o=sel.length===1?sel[0]:null,pp=paneMap.get('ptype');if(o&&pp&&window.ProfileUI&&A.scriptOf(o))ProfileUI.inspect(pp,o);}
      {const dp=paneMap.get('diagram'),h=A.selectedDiagram();if(dp&&h){$('[data-modern-action="diagram-convert"]',dp).disabled=h.locked;this.scriptProfilePane(dp,h);}}
      {const o=sel.length===1&&A.isHub(sel[0])?sel[0]:null,hp=paneMap.get('multipart');if(o&&hp){
        const lab=hp.querySelector('[data-hub="label"]');if(document.activeElement!==lab)lab.value=o.text||'';lab.readOnly=!!(o.ptype&&A.scriptOf(o));
        hp.querySelector('[data-hub="head"]').value=o.multipart.head||'none';
        const bs=A.hubBranches(o),name=(l)=>{const t=l.to&&A.find(l.to);return t?(P().objName(t)||'?'):tr('multipart.free');};
        hp.querySelector('[data-hub="source"]').innerHTML=`<option value="">${esc(tr('multipart.noSource'))}</option>`+bs.map(l=>`<option value="${l.id}"${l.branch==='source'?' selected':''}>${esc(name(l))}</option>`).join('');
        hp.querySelector('[data-hub-count]').textContent=tr('multipart.branches',{n:bs.length});
        for(const x of hp.querySelectorAll('[data-hub],[data-modern-action="hub-add"]'))x.disabled=A.isLocked(o);}}
      {const o=sel.length===1&&sel[0].shape==='Computed'&&sel[0].computed&&window.Computed?sel[0]:null,cp=paneMap.get('computed');if(o&&cp){const st=Computed.status(o);
        $('[data-computed="preset"]',cp).textContent=Computed.presetName(o);$('[data-computed="state"]',cp).textContent=tr('computed.status.'+st.state);
        const er=$('[data-computed="error"]',cp);er.hidden=!st.error;er.textContent=st.error||'';
        $('[data-modern-action="computed-edit"]',cp).disabled=A.isLocked(o);$('[data-modern-action="computed-convert"]',cp).disabled=A.isLocked(o)||!(o.computedCache&&((o.computedCache.items||[]).length||(o.computedCache.labels||[]).length));if(window.ComputedUI)ComputedUI.inspect(cp,o);}}
      {const o=sel.length===1&&sel[0].uml?sel[0]:null,up=paneMap.get('umlclass');if(o&&up){const u=o.uml,k=u.kind||'class';
        for(const el of $$('[data-uml]',up)){if(el===document.activeElement)continue;const key=el.dataset.uml;
          if(el.type==='checkbox')el.checked=!!u[key];else el.value=key==='stereotype'?(u.stereotype??M.UML_STEREOTYPES[k]??''):(u[key]??'');el.disabled=A.isLocked(o);}
        $('[data-uml-attrs-label]',up).textContent=tr(k==='enum'?'uml.values':'uml.attributes');
        $('.uml-attrs',up).hidden=k==='interface'&&!u.showAttrs;$('.uml-show-attrs',up).hidden=k!=='interface';
        $('[data-uml-hint]',up).textContent=tr(k==='enum'?'uml.enumHint':k==='interface'?'uml.interfaceHint':'uml.membersHint');}}
      {const l=sel.length===1&&sel[0].type==='line'&&sel[0].umlRel?sel[0]:null,rp=paneMap.get('umlrel');if(l&&rp){
        for(const b of $$('[data-uml-rel]',rp)){const k=b.dataset.umlRel,why=A.umlRelProblem(l,k),on=l.umlRel===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.disabled=A.isLocked(l)||(!!why&&!on);b.title=why?why:tr('uml.relHints.'+k);}
        $('[data-uml-rel-hint]',rp).textContent=M.UML_RELS[l.umlRel]?tr('uml.relHints.'+l.umlRel):'';
        {const ends=$('.uml-ends',rp),a=A.find(l.from),b=A.find(l.to);ends.hidden=!M.UML_RELS[l.umlRel]?.ends;
          $('[data-uml-end-label="from"]',rp).title=a?.uml?.name||'';$('[data-uml-end-label="to"]',rp).title=b?.uml?.name||'';
          for(const el of $$('[data-uml-end]',rp)){if(el!==document.activeElement)el.value=l.umlEnds?.[el.dataset.umlEnd]?.[el.dataset.umlEndK]||'';el.disabled=A.isLocked(l);}}
        const w=$('[data-uml-warning]',rp),why=A.umlRelProblem(l,l.umlRel);w.hidden=!why;w.textContent=why?tr('uml.notAllowed',{why}):'';}}
      {const gp=paneMap.get('group'),units=A.selectedUnits(),c=A.canvas();
        $('[data-modern-action="group"]',gp).disabled=units.length<2;
        $('[data-modern-action="ungroup"]',gp).disabled=!units.some(u=>M.isGroupId(c,u));
        $('[data-group-hint]',gp).innerHTML=A.focusGroup?`${esc(tr('group.editingHint'))} <button class="link-button" data-modern-action="exit-focus">${esc(tr('group.exit'))}</button>`:selGroup&&M.groupById(c,selGroup)?.sagoma?'':selGroup?esc(tr('group.clickAgainHint')):'';
        // a closed reference: say where its parts come from, and offer to make it a copy
        {let box=$('.sagoma-ref',gp);if(!box){$('[data-group-hint]',gp).insertAdjacentHTML('afterend','<div class="sagoma-ref" hidden><span class="sagoma-ref-t"></span><button type="button" class="push" data-sagoma-unlink></button></div>');box=$('.sagoma-ref',gp);}
          const g=selGroup&&M.groupById(c,selGroup),d=g&&g.sagoma&&window.ShapeLib?.find(g.sagoma);box.hidden=!d;
          if(d){$('.sagoma-ref-t',box).textContent=tr('shp.refNoteGroup',{name:d.name});const b=$('[data-sagoma-unlink]',box);b.textContent=tr('shp.unlink');b.title=tr('shp.unlinkHint');b.disabled=sel.every(o=>A.isLocked(o));}}}
      {const gp=paneMap.get('group'),box=$('[data-shape-ops]',gp),st=A.shapeOpState();
        box.hidden=!sel.length||sel.length<2||!A.selectedObjects().some(o=>M.canOperate(o))||A.selectedObjects().some(o=>window.ShapeLib?.refGroup(o)); // the parts of a closed reference do not change
        for(const op of ['union','intersection','difference']){const b=$(`[data-modern-action="op-${op}"]`,gp);b.disabled=!st||!st[op].ok;}
        const why=!st?tr('group.opsOnlyShapes'):!st.union.ok?tr('group.opsUnavailable',{reason:st.union.reason}):!st.intersection.ok?tr('group.intersectionUnavailable',{reason:st.intersection.reason.toLowerCase()}):tr('group.opsResult');
        $('[data-shape-ops-hint]',gp).textContent=why;}
      {const cp=paneMap.get('compound'),o=sel.length===1?sel[0]:null;
        if(o?.combined){const c=o.combined,opName=tr({union:'group.union',intersection:'group.intersection',difference:'ins.subtraction'}[c.op]||'ins.operation');$('[data-compound-info]',cp).textContent=tr('compound.info',{op:opName,n:c.originals.length});}}
      window.StyleKit?.syncSelection();
      this.callLegacy(()=>P().refreshInspectorValues());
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
        const own=M.SECTIONS.filter(id=>!inherit[id]),inh=paneMap.get('inheritance');
        $('[data-inheritance-summary]',inh).textContent=own.length?tr('inheritance.summary',{sections:own.map(paneName).join(', ')}):tr('inheritance.allFollow');
        $('[data-modern-action="reset-all-inheritance"]',inh).disabled=!own.length;$('[data-modern-action="push-all-inheritance"]',inh).disabled=!own.length;
      }
      const layer=this.selectedLayer();
      if(layer){
        const pane=paneMap.get('layer-props'),target=A.writableLayer(),drawing=target?.id===layer.id;
        for(const el of $$('[data-layer-k]',pane)){if(el.type==='checkbox')el.checked=!!layer[el.dataset.layerK];else if(el!==document.activeElement)el.value=this.layerName(layer);}
        $('[data-layer-draw-state]',pane).innerHTML=drawing?`${icon('edit')}${esc(tr('layer.drawingLayer'))}`:esc(layer.locked?tr('layer.lockedHint'):(target?tr('layer.drawingOn',{name:this.layerName(target)}):tr('layer.noDrawingLayer')));
        $('[data-modern-action="draw-on-layer"]',pane).hidden=drawing||layer.locked;
        $('[data-layer-count]',pane).textContent=String(layer.objects.length);
        $('[data-modern-action="delete-layer"]',pane).disabled=A.canvas().layers.length<2;
        paneMap.get('layer-props').classList.remove('collapsed');
      }
      if(sel.length>1)for(const id of ['fill','stroke','font','shadow','geometry']){const values=sel.map(o=>JSON.stringify(o[id]));if(values.some(v=>v!==values[0])){const summary=$('.pane-summary',paneMap.get(id));if(summary)summary.textContent=tr('common.mixed');}}
      if(this.entity==='document'&&!$('#document-defaults-note',heading)){heading.insertAdjacentHTML('beforeend',`<span id="document-defaults-note" class="dummy-label"${tx('ins.documentNote')}</span>`);}
      const connection=$('.connection-summary',paneMap.get('line-connections')),lines=sel.filter(o=>o.type==='line');
      if(lines.length){
        const endName=field=>{const names=lines.map(o=>o[field]?(A.find(o[field])?.text||P().objName(A.find(o[field])||{type:'shape',shape:'Rectangle'})):tr('connections.freeEnd'));return names.every(n=>n===names[0])?names[0]:tr('common.mixed');};
        connection.innerHTML=`<div><span>${esc(tr('connections.tail'))}</span><b>${esc(endName('from'))}</b></div><div><span>${esc(tr('connections.head'))}</span><b>${esc(endName('to'))}</b></div>`;
        for(const [action,field]of [['detach-from','from'],['detach-to','to']])$(`[data-modern-action="${action}"]`,paneMap.get('line-connections')).disabled=!lines.some(o=>o[field]&&!A.isLocked(o)&&!A.laidOut(o));
      }
      for(const end of ['tail','head']){const values=A.targets().map(o=>o[end]||'none'),mixed=values.some(v=>v!==values[0]),select=$(`select[data-k="${end}"]`,ins),name=mixed?tr('common.mixed'):tr('arrow.heads.'+(headKindsAll.includes(values[0])?values[0]:'none'));$(`[data-arrow-preview="${end}"]`,ins).innerHTML=(mixed?'':this.arrowPreview(values[0],end))+`<span>${esc(name)}</span>`+icon('expand_more');$$(`[data-arrow-choices="${end}"] button`,ins).forEach(b=>{b.setAttribute('aria-selected',String(!mixed&&b.dataset.arrowKind===values[0]));b.setAttribute('aria-pressed',String(!mixed&&b.dataset.arrowKind===values[0]));});}
      const linked=A.targets().every(o=>o.linkEndSizes),link=$('[data-modern-action="link-end-sizes"]',ins);link.setAttribute('aria-pressed',String(linked));link.innerHTML=icon(linked?'link':'lock_open')+`<span>${esc(tr(linked?'arrow.linked':'arrow.independent'))}</span>`;link.title=tr(linked?'arrow.linkedTitle':'arrow.independentTitle');
      const lineHeightControl=$('[data-k="font.lineHeight"]',ins);if(lineHeightControl&&lineHeightControl!==document.activeElement&&!lineHeightControl.value)lineHeightControl.value=sel.every(o=>o.type==='line')&&sel.length?'1.4':'1.2';
      for(const element of $$('[data-k]',ins))if(['INPUT','SELECT'].includes(element.tagName)&&sel.length>1){
        const vals=sel.map(o=>element.dataset.k.split('.').reduce((v,k)=>v?.[k],o));const mixed=vals.some(v=>JSON.stringify(v)!==JSON.stringify(vals[0]));
        if(element.tagName==='SELECT'){let option=element.querySelector('[data-mixed-option]');if(mixed){if(!option){option=new Option(tr('common.mixed'),'__mixed__');option.disabled=true;option.dataset.mixedOption='1';element.add(option);}element.value='__mixed__';}else option?.remove();}else if(element.type==='number'||element.type==='text')element.placeholder=mixed?tr('common.mixed'):'';
      }
      $('#add-properties').innerHTML=title&&optional.some(id=>!this.paneShown(id,base))?`<small>${esc(tr('ins.addProperty'))}</small><div>${optional.filter(id=>!this.paneShown(id,base)).map(id=>`<button data-add-property="${id}">+ ${esc(paneName(id))}</button>`).join('')}</div>`:'';
      if(creating){ // the keys of the tool being used: lines have their own
        const isLine=A.tool==='line',help=tr(isLine?'ins.lineKeys':'ins.shapeKeys');
        let box=$('#creation-help',scroll);if(!box){scroll.insertAdjacentHTML('beforeend','<div id="creation-help"></div>');box=$('#creation-help',scroll);}
        if(box.dataset.tool!==A.tool+I18n.lang){box.dataset.tool=A.tool+I18n.lang;box.innerHTML=help;}
      }else $('#creation-help')?.remove();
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
    run(label){const item=this.findMenu(label);if(item){const enabled=typeof item.enabled==='function'?item.enabled():item.enabled!==false;if(enabled)item.action?.();}},
    selectConnected(){window.SelectMore.connected();}, // js/selectmore.js: chain extension, ancestors, descendants
    buildCommands(){
      // Labels and categories are keys of js/locales, resolved when the list is drawn.
      const rows=[];const add=(cat,label,ic,action,enabled=true,shortcut='')=>rows.push({cat,label,ic,action,enabled,shortcut});
      add('menu.file','menu.file.new','note_add',()=>Documents.newTab(),true,'⌘N');add('menu.file','menu.file.open','folder_open',()=>A.openFile(),true,'⌘O');add('menu.file','menu.file.save','save',()=>A.saveFile(),true,'⌘S');add('menu.file','commands.import','download',()=>Importer.open(),true);add('menu.file','menu.file.export','ios_share',()=>Exporter.open(),true,'⌥⌘E');add('menu.file','menu.file.print','print',()=>window.print(),true,'⌘P');add('menu.file','menu.segmento.settings','settings',()=>window.Settings?.open(),true,'⌘,');
      for(const [label,ic,key]of [['menu.edit.undo','undo','⌘Z'],['menu.edit.redo','redo','⇧⌘Z'],['menu.edit.cut','content_cut','⌘X'],['menu.edit.copy','content_copy','⌘C'],['menu.edit.paste','content_paste','⌘V'],['menu.format.copyStyle','format_color_fill','⌥⌘C'],['menu.format.pasteStyle','format_color_fill','⌥⌘V']]){const it=this.findMenu(label);add('menu.edit',label,ic,()=>this.run(label),()=>typeof it?.enabled==='function'?it.enabled():it?.enabled!==false,it?.scWeb?UI.scLabel(UI.shortcutOf(it)):key);}
      add('menu.edit.select','menu.edit.selectAll','select_all',()=>A.selectAll(),true,'⌘A');add('menu.edit.select','menu.edit.deselectAll','select_all',()=>A.select([]),true,'⇧⌘A');add('menu.edit.select','menu.edit.similarObjects','content_copy',()=>this.run('menu.edit.similarObjects'),()=>A.selection.length>0);add('menu.edit.select','menu.edit.connectedObjects','schema',()=>this.selectConnected(),()=>A.selection.length>0);
      for(const cat of P().MENUS.filter(m=>m.label==='menu.help')){const walk=(items,path=[])=>{for(const it of items){if(!it||typeof it!=='object')continue;if(it.sub)walk(it.sub,[...path,it]);else if(it.action)add(cat.label,()=>[...path,it].map(x=>P().menuLabel(x)).join(' › '),'help',()=>it.action(),()=>typeof it.enabled==='function'?it.enabled():it.enabled!==false,it.sc||'');}};walk(cat.items);}
      commands=rows;
      $('#modern-panel-content').innerHTML=`<label class="command-search">${icon('search')}<input id="command-search" type="search"${ta('placeholder','commands.filter')}${ta('aria-label','commands.filter')}></label><div class="command-quick"><button data-quick="copy-style"${tx('menu.format.copyStyle')}</button><button data-quick="paste-style"${tx('menu.format.pasteStyle')}</button><button data-quick="connected"${tx('commands.selectConnected')}</button></div><div id="command-list"></div><p class="command-note"${tx('commands.layersNote')}</p>`;
      $('#command-search').oninput=()=>{stencilKey='';this.refreshCommands();};$('#modern-panel-content').onclick=e=>{const command=e.target.closest('[data-command-index]');if(command){const row=commands[+command.dataset.commandIndex];if(typeof row.enabled==='function'?row.enabled():row.enabled)row.action();}const quick=e.target.closest('[data-quick]');if(quick?.dataset.quick==='connected')this.selectConnected();if(quick?.dataset.quick==='copy-style')this.run('menu.format.copyStyle');if(quick?.dataset.quick==='paste-style')this.run('menu.format.pasteStyle');};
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
      const bar=$('#layout-bar');if(!bar)return;const layer=A.workingLayoutLayer(),L=layer&&Layout.config(layer);
      bar.hidden=!L||!!A.editingId||!!A.gridCopy||!!A.guideMode;/* one bar at the top at a time */if(bar.hidden){bar._key='';return;}
      const radial=L.type==='radial',n=A.layoutNode(),kids=n?Layout.children(layer,n.id).length:0;
      const SLIDERS={rankSep:['lb.slider.rankSep',0,240,2,'len','lb.slider.rankSep.t'],nodeSep:['lb.slider.nodeSep',0,240,2,'len','lb.slider.nodeSep.t'],
        radius:['lb.slider.radius',20,400,2,'len','lb.slider.radius.t'],
        grid:['lb.slider.grid',2,40,1,'len','lb.slider.grid.t'],minDist:['lb.slider.minDist',0,40,1,'len','lb.slider.minDist.t'],
        bendPenalty:['lb.slider.bendPenalty',0,10,.5,'','lb.slider.bendPenalty.t'],
        laneSize:['lb.slider.laneSize',40,400,10,'len','lb.slider.laneSize.t'],
        gap:['lb.slider.gap',0,30,1,'°','lb.slider.gap.t'],rotation:['lb.slider.rotation',-180,180,1,'°','lb.slider.rotation.t']};
      const key=JSON.stringify([I18n.lang,layer.id,Object.fromEntries(Object.entries(L).filter(([k])=>!SLIDERS[k]&&k!=='origin'&&k!=='center'))]);
      if(bar._key!==key){
        bar._key=key;
        const seg=(k,opts)=>`<span class="seg" role="group">${opts.map(([v,label,title])=>`<button data-layout-set="${k}:${v}" class="${String(L[k])===String(v)?'on':''}" aria-pressed="${String(L[k])===String(v)}" title="${title}">${label}</button>`).join('')}</span>`;
        const slider=(k)=>{const [lk,min,max,step,unit,tk]=SLIDERS[k],label=esc(tr(lk)),title=esc(tr(tk));return `<label class="lb-item" title="${title}">${label} <input type="range" min="${min}" max="${max}" step="${step}" data-layout-k="${k}" data-unit="${unit}" value="${L[k]}" aria-label="${label}"><output data-layout-out="${k}">${this.sliderText(L[k],unit)}</output></label>`;};
        // parent bar above two children: the parent's position says how it lines up with them
        const alignIcon=(px)=>`<svg class="lb-align-icon" viewBox="0 0 22 16" width="22" height="16" aria-hidden="true"><rect x="${px}" y="1.5" width="8" height="5" rx="1" fill="currentColor"/><rect x="2" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="12" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
        const op=(o,label,title)=>`<button data-layout-op="${o}" title="${title}">${label}</button>`,sep='<span class="lb-sep"></span>';
        const grow=op('add-node',tr('lb.op.add-node'),tr('lb.op.add-node.t'))+op('add-child',tr('lb.op.add-child'),tr('lb.op.add-child.t'))+op('add-sibling',tr('lb.op.add-sibling'),tr('lb.op.add-sibling.t'));
        const collapse=`<button data-layout-op="collapse" title="${esc(tr('lb.op.collapse.t'))}"><span data-collapse-label>${esc(tr('lb.op.collapse'))}</span></button>`;
        const title=(name)=>`<strong class="lb-title" title="${esc(tr(L.type==='orthogonal'?'lb.title.orthogonal.t':L.type==='swimlane'?'lb.title.swimlane.t':'lb.title.tree.t'))}">${icon('schema')}${esc(tr(name))} <small>${esc(this.layerName(layer))}</small></strong>`;
        bar.innerHTML=L.type==='swimlane'
          ? `<div class="lb-row">${title('lb.title.swimlane')}`+
            (L.kind==='script'?'':`<label class="lb-item">${esc(tr('lb.label.diagram'))} ${seg('kind',[['activity',tr('lb.kind.activity'),tr('lb.kind.activity.t')],['sequence',tr('lb.kind.sequence'),tr('lb.kind.sequence.t')]])}</label>`)+
            `<label class="lb-item">${esc(tr('lb.label.lanes'))} ${seg('orient',[['vertical',tr('lb.orient.vertical'),tr('lb.orient.vertical.t')],['horizontal',tr('lb.orient.horizontal'),tr('lb.orient.horizontal.t')]])}</label>`+
            `<label class="lb-item">${esc(tr('lb.label.width'))} ${seg('sizing',[['fixed',tr('lb.sizing.fixed'),tr('lb.sizing.fixed.t')],['constant',tr('lb.sizing.constant'),tr('lb.sizing.constant.t')],['adaptive',tr('lb.sizing.adaptive'),tr('lb.sizing.adaptive.t')]])}</label>`+
            slider('laneSize')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">${esc(tr('lb.label.headers'))} ${seg('header',[['start',tr('lb.header.start'),tr('lb.header.start.t')],['repeat',tr('lb.header.repeat'),tr('lb.header.repeat.t')]])}</label>`+
            (L.kind==='sequence'?'':`<label class="lb-item">${esc(tr('lb.label.lines'))} ${seg('routing',[['orthogonal',tr('lb.routing.orthogonal'),tr('lb.routing.orthogonal.t')],['free',tr('lb.routing.free'),tr('lb.routing.free.t')]])}</label>`)+
            sep+op('lane-add',tr('lb.op.lane-add'),tr('lb.op.lane-add.t'))+op('pool-add',tr('lb.op.pool-add'),tr('lb.op.pool-add.t'))+op('pool-remove',tr('lb.op.pool-remove'),tr('lb.op.pool-remove.t'))+(L.kind==='sequence'?`<button data-layout-op="lane-detach" title="${esc(tr('lb.op.lane-detach.t'))}"><span data-detach-label>${esc(tr('lb.op.lane-detach'))}</span></button>`:'')+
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
      }
      for(const r of $$('input[type="range"]',bar)){const k=r.dataset.layoutK,v=A.layoutParamTarget(layer,k).value;if(!r._live&&+r.value!==+v){r.value=v;$(`[data-layout-out="${k}"]`,bar).textContent=this.sliderText(v,r.dataset.unit);}}
      // the unit can change while the bar stays: distances are shown in the area's unit
      for(const o of $$('output[data-layout-out]',bar)){const r=$(`[data-layout-k="${o.dataset.layoutOut}"]`,bar);if(r&&r.dataset.unit==='len'&&!r._live)o.textContent=this.sliderText(+r.value,'len');}
      const root=radial&&Layout.rootOf(layer);
      const dis=(o,v)=>{const b=$(`[data-layout-op="${o}"]`,bar);if(b)b.disabled=!v||layer.locked;};
      dis('add-node',true);dis('add-child',!!n);dis('add-sibling',!!n);dis('collapse',!!n&&kids>0);
      dis('focus',!!n&&n!==root);
dis('branch-axis',!!n&&n!==root);
      if(L.type==='swimlane'){const lane=A.laneOfSelection(layer),sel=A.selectedObjects();dis('lane-add',true);dis('pool-add',Layout.laneList(layer).top.some(x=>x.layoutLane==='lane'));dis('pool-remove',!!A.poolOfSelection(layer));if(L.kind==='sequence'){const ln=lane&&lane.layoutLane==='lane'?lane:null;dis('lane-detach',!!ln);$('[data-detach-label]',bar).textContent=tr(ln?.layoutLaneInset?'lb.op.lane-reattach':'lb.op.lane-detach');}
        const node=sel.length===1&&!Layout.isHeader(sel[0])&&sel[0].layoutLaneId&&lane;$('[data-lane-of]',bar).textContent=node?tr('lb.laneOf',{name:String(lane.text||'—').split('\n')[0]}):'';return;}
      const cl=$('[data-collapse-label]',bar);if(cl)cl.textContent=tr(n?.layoutCollapsed?'lb.op.expand':'lb.op.collapse');
    },
    context(){
      this.layoutBar();
      const bar=$('#object-contextbar');if(!bar)return;const sel=A.selectedObjects();bar.hidden=!this.contextBar||sel.length!==1||!!A.editingId;if(bar.hidden)return;
      const o=sel[0],bb=M.bbox([o],A.find),paper=$('#paper').getBoundingClientRect(),editor=$('.editor').getBoundingClientRect();
      bar.innerHTML=[['fill','format_color_fill','pane.fill'],['stroke','straighten','pane.stroke'],['text','title','pane.font'],['link','link','context.link'],['front','layers','rail.front'],['more','more_horiz','context.more']].map(([k,ic,t])=>`<button data-context="${k}" title="${esc(tr(t))}">${icon(ic)}</button>`).join('');
      bar.style.left=Math.max(16,Math.min(editor.width-240,paper.left-editor.left+(bb.x+bb.w/2)*A.zoom-110))+'px';bar.style.top=Math.max(12,paper.top-editor.top+bb.y*A.zoom-48)+'px';bar.onclick=e=>{switch(e.target.closest('[data-context]')?.dataset.context){case'fill':case'stroke':case'link':{const k=e.target.closest('[data-context]').dataset.context,id=k==='link'?'action':k;extraPanes.add(o.id+':'+id);this.inspector();paneMap.get(id)?.classList.remove('collapsed');break;}case'text':A.beginTextEdit(o);break;case'front':A.arrange('front');break;case'more':this.panel('commands');break;}};
    }
  };
})();
