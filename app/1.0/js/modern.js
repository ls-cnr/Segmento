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
  const words={
    File:'File',Edit:'Modifica',Format:'Formato',Arrange:'Organizza',Canvas:'Area',View:'Vista',Inspectors:'Proprietà',Window:'Finestra',Help:'Aiuto','Keyboard Shortcuts':'Scorciatoie da tastiera','Quick Tour':'Presentazione rapida','About Segmento':'Informazioni su Segmento',
    New:'Nuovo','Open…':'Apri…',Save:'Salva','Save As…':'Salva con nome…','Export .graffle…':'Esporta .graffle…',Close:'Chiudi scheda',Undo:'Annulla',Redo:'Ripeti',Cut:'Taglia',Copy:'Copia',Paste:'Incolla',Duplicate:'Duplica',Delete:'Elimina',
    'Select All':'Tutto','Deselect All':'Niente','Copy Style':'Copia stile','Paste Style':'Incolla stile','Similar Objects':'Oggetti simili','Connected Objects':'Oggetti connessi','Ancestors':'Antenati','Descendants':'Discendenti','All Shapes':'Tutte le forme','All Lines':'Tutte le linee',
    'Group':'Raggruppa','Ungroup':'Separa','Bring to Front':'Porta in primo piano','Send to Back':'Porta sullo sfondo','Bring Forward':'Porta avanti','Send Backward':'Porta indietro','Size to Fit Text':'Adatta al testo','Actual Size':'Dimensioni reali',
    'Zoom to Fit':'Adatta alla finestra','Zoom to Selection':'Adatta alla selezione','Show Rulers':'Mostra righelli','Hide Rulers':'Nascondi righelli','Smart Alignment Guides':'Guide di allineamento','Show Grid':'Mostra griglia','Snap to Grid':'Aggancia alla griglia',
    'No Fill':'Nessuno',Solid:'Solido','Linear Gradient':'Gradiente lineare','Radial Gradient':'Gradiente radiale','Double Linear Gradient':'Gradiente doppio',Stipple:'Puntinato',Marker:'Evidenziatore',Plastic:'Plastica',
    'No Stroke':'Nessuno','Single Stroke':'Singolo','Double Stroke':'Doppio',None:'Nessuna',Straight:'Retto',Curved:'Curvo',Orthogonal:'Ortogonale',Bézier:'Bézier',
    'No Shadow':'Nessuna','Shadow Beneath Objects':'Dietro gli oggetti','Shadow In Front of Objects':'Davanti agli oggetti',Color:'Colore',Second:'Secondo colore',Angle:'Angolo',Pattern:'Pattern',Corners:'Angoli',Joins:'Giunzioni',Blur:'Sfocatura',Offset:'Distanza',
    'Corner Radius':'Raggio','Corner Rounding':'Arrotondamento spigoli',Type:'Tipo',Tail:'Coda',Head:'Punta','Head Size':'Dimensione punte',Points:'Punti',Placement:'Posizione',Opacity:'Opacità',Zoom:'Scala',Alignment:'Allineamento',Vertical:'Verticale',Text:'Testo',
    'Wrap to shape':'A capo nella forma',Overflow:'Fuori dalla forma','Clip to Shape':'Ritaglia alla forma','Resize Shape to Fit':'Adatta la forma',Position:'Posizione',Size:'Dimensioni',Rotation:'Rotazione',Flip:'Specchia',
    'Maintain aspect ratio':'Mantieni proporzioni','Allow connections from lines':'Consenti collegamenti','Allow shapes to become labels':'Consenti etichette',Magnets:'Magneti','Four Sides':'Quattro lati','Eight Around':'Otto punti','No Magnets':'Solo centro','Four Corners':'Quattro angoli','Twelve Around':'Dodici punti','Sixteen Around':'Sedici punti','Shape Vertices':'Vertici della sagoma','Vertices and Sides':'Vertici e metà lati','Left and Right, Dense':'Fitti a sinistra e a destra','Top and Bottom, Dense':'Fitti in alto e in basso',
    'On click':'Al clic','Does Nothing':'Nessuna azione','Opens a URL':'Apri link','Jumps to Canvas':'Vai all’area','Jumps to Next Canvas':'Area successiva','Jumps to Previous Canvas':'Area precedente','Shows or Hides a Layer':'Mostra o nascondi livello',
    'Align to':'Allinea a','First Selected Object':'Primo oggetto selezionato',Mode:'Modalità',Flexible:'Flessibile',Fixed:'Fissa',Pages:'Pagine','Show page breaks':'Mostra interruzioni pagina',Transparent:'Trasparente',
    'Ruler units':'Unità','Major spacing':'Passo','Minor steps':'Suddivisioni','Show grid lines':'Mostra griglia','Snap to grid':'Aggancia alla griglia','Grid above shapes':'Griglia davanti','Print grid':'Stampa griglia','Show major lines':'Linee principali',
    'Automatic layout':'Layout automatico',Algorithm:'Algoritmo',Direction:'Direzione','Hierarchical':'Gerarchico',Circular:'Circolare',Radial:'Radiale',Force:'Forze',Down:'Giù',Up:'Su',Left:'Sinistra',Right:'Destra','Rank separation':'Distanza livelli','Object separation':'Distanza oggetti','Lay Out Now':'Applica layout globale',
    Name:'Nome',Title:'Titolo',Subject:'Oggetto',Authors:'Autori',Version:'Versione','Save as':'Salva come','Compress on disk':'Comprimi su disco','Use printer margins':'Margini della stampante','Top / Bottom':'Alto / Basso','Left / Right':'Sinistra / Destra',
    'Set Image…':'Scegli immagine…',Remove:'Rimuovi','Add / Edit Label…':'Aggiungi / modifica etichetta…','Remove Point':'Elimina punto','Make Sharp':'Punto ad angolo','Remove All':'Rimuovi tutti','Reverse':'Inverti',
    'New Canvas':'Nuova area','New Layer':'Nuovo livello','Duplicate Canvas':'Duplica area','Delete Canvas':'Elimina area','Duplicate Layer':'Duplica livello','Delete Layer':'Elimina livello','New Horizontal Guide':'Nuova guida orizzontale','New Vertical Guide':'Nuova guida verticale',
    'Set Current as Default':'Salva impostazioni predefinite','Restore Factory Defaults':'Ripristina predefiniti','Combine Shapes':'Unisci — prossimamente','Rename…':'Rinomina…','Open Sample Diagram':'Apri diagramma di esempio',
    'Selection':'Seleziona','Shape':'Forma','Line':'Linea','Pen':'Penna','Point Editor':'Editor punti','Diagram':'Diagramma','Style Brush':'Pennello stile','Rubber Stamp':'Timbro','Magnet':'Magneti','Hand':'Mano','Action Browse':'Azioni',Divider:'Divisore',
  };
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
    diagram:[['diagram','open'],['geometry','open'],['stroke','closed'],['fill','closed'],['font','closed'],['shadow','closed']],
    // a class of a UML class diagram, and a relation between two classes (its look follows from its kind)
    umlclass:[['umlclass','open'],['geometry','closed'],['fill','closed'],['stroke','closed'],['font','closed'],['shadow','opt'],['connections','closed'],['data','opt'],['note','opt']],
    umlline:[['umlrel','open'],['stroke','closed'],['line','closed'],['label','opt'],['line-connections','closed'],['data','opt'],['note','opt']],
    compound:[['compound','open'],['fill','open'],['stroke','open']],
  };
  const paneNames={'compound':'Forma combinata','text-group':'Testo','outline-group':'Sagoma','layer-props':'Livello',geometry:'Geometria',fill:'Riempimento',stroke:'Tratto',shadow:'Ombra',shape:'Sagoma',line:'Percorso',image:'Immagine',font:'Testo',textpos:'Posizione del testo',align:'Allinea e distribuisci',connections:'Connessioni',action:'Link e azioni',note:'Note',data:'Dati oggetto',csize:'Dimensioni',cfill:'Sfondo',bgimage:'Immagine di sfondo',units:'Unità',grid:'Griglia',layout:'Layout globale',cdata:'Dati area',format:'Formato documento',margins:'Margini',defaults:'Impostazioni predefinite',docdata:'Dati documento',arrows:'Punte',label:'Etichetta',typo:'Tipografia',textshadow:'Ombra del testo',magnets:'Magneti',hops:'Salti'};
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
    translate:s=>words[s]||s,
    resetSelectionView(){this.entity=null;this.layerId=null;this.stencilSelection=null;this.inspectorOverride=null;},
    callLegacy(fn){const was=this.legacy;this.legacy=true;try{return fn();}finally{this.legacy=was;}},
    refresh(){if(!this.ready)return;this.toolbar();this.sidebar();this.inspector();this.status();},
    init(){
      if(this.ready)return;
      document.body.classList.add('modern');document.documentElement.dataset.theme='light';
      A.showRulers=false;A.showInspector=true;A.showSidebar=false;document.body.classList.add('no-rulers','no-sidebar');document.body.classList.remove('no-inspector');
      // Preserve the actual, event-bound controls while reorganising their presentation.
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),stencil=$('#stencil-browser'),pool=document.createElement('div');pool.id='property-store';pool.hidden=true;
      for(const pane of $$('.pane',ins)){paneMap.set(pane.dataset.pane,pane);pool.append(pane);const title=$('.pane-title',pane);title.textContent=paneNames[pane.dataset.pane]||title.textContent;}
      scroll.replaceChildren();ins.append(pool);
      for(const element of $$('.ilabel, option, .check span, .push',ins)){
        if(!element.children.length)element.textContent=this.translate(element.textContent.trim());
      }
      $$('[data-cmd="combine"]',ins).forEach(b=>{b.disabled=true;b.title='Priorità principale dopo il porting: raggruppamento reale';});
      const opIcon=(op)=>{const a='<rect x="2" y="2" width="10" height="10" rx="1"',b='<circle cx="12" cy="12" r="5.5"';const clip=`<defs><clipPath id="op-${op}-a"><rect x="2" y="2" width="10" height="10" rx="1"/></clipPath></defs>`;
        return `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${clip}${op==='union'?`${a} fill="currentColor"/>${b} fill="currentColor"/>`:op==='intersection'?`${a} fill="none" stroke="currentColor"/>${b} fill="none" stroke="currentColor"/><circle cx="12" cy="12" r="5.5" fill="currentColor" clip-path="url(#op-${op}-a)"/>`:`${a} fill="currentColor"/>${b} fill="#fff" stroke="currentColor"/>`}</svg>`;};
      const addPane=(id,title,html)=>{const s=document.createElement('section');s.className='pane collapsed';s.dataset.pane=id;s.innerHTML=`<header><span class="disc">▸</span><span class="pane-title">${title}</span><span class="pane-summary"></span></header><div class="pane-body">${html}</div>`;pool.append(s);paneMap.set(id,s);return s;};
      addPane('umlclass','Classe UML',`<div class="irow"><span class="ilabel">Tipo</span><span class="ictl"><select class="popup" data-uml="kind" aria-label="Tipo di classe">${Object.entries(M.UML_KINDS).map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></span></div>`+
        `<div class="irow"><span class="ilabel">Nome</span><span class="ictl"><input class="field" type="text" data-uml="name" aria-label="Nome della classe"></span></div>`+
        `<div class="irow"><span class="ilabel">Stereotipo</span><span class="ictl"><input class="field" type="text" data-uml="stereotype" placeholder="nessuno" aria-label="Stereotipo"></span></div>`+
        `<div class="irow uml-attrs"><span class="ilabel" data-uml-attrs-label>Attributi</span><span class="ictl"><textarea class="field area uml-members" data-uml="attrs" rows="3" spellcheck="false" aria-label="Attributi"></textarea></span></div>`+
        `<div class="irow uml-show-attrs"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-uml="showAttrs"><span>Mostra gli attributi</span></label></span></div>`+
        `<div class="irow uml-ops"><span class="ilabel">Operazioni</span><span class="ictl"><textarea class="field area uml-members" data-uml="ops" rows="3" spellcheck="false" aria-label="Operazioni"></textarea></span></div>`+
        `<p class="hint" data-uml-hint></p>`);
      addPane('umlrel','Relazione UML',`<div class="uml-rels" role="group" aria-label="Tipo di relazione">${Object.entries(M.UML_RELS).map(([k,r])=>`<button type="button" class="uml-rel" data-uml-rel="${k}"><svg viewBox="0 0 28 18" width="34" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${({association:'<path d="M3 9h22"/>',aggregation:'<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="#fff"/>',composition:'<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="currentColor"/>',generalization:'<path d="M3 9h14"/><path d="M17 4l8 5-8 5z" fill="#fff"/>',realization:'<path d="M3 9h14" stroke-dasharray="3 2"/><path d="M17 4l8 5-8 5z" fill="#fff"/>',dependency:'<path d="M3 9h21" stroke-dasharray="3 2"/><path d="M19 4l6 5-6 5" fill="none"/>'})[k]}</svg><span>${r.label}</span></button>`).join('')}</div>`+
        `<p class="hint" data-uml-rel-hint></p><p class="uml-warning" data-uml-warning hidden></p>`+
        `<div class="uml-ends"><datalist id="uml-mults">${M.UML_MULTS.map(m=>`<option value="${m}">`).join('')}</datalist>`+
        `<div class="irow"><span class="ilabel" data-uml-end-label="from">Sorgente</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="from" data-uml-end-k="mult" placeholder="molt." aria-label="Molteplicità sorgente"><input class="field" type="text" data-uml-end="from" data-uml-end-k="role" placeholder="ruolo" aria-label="Ruolo sorgente"></span></div>`+
        `<div class="irow"><span class="ilabel" data-uml-end-label="to">Destinazione</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="to" data-uml-end-k="mult" placeholder="molt." aria-label="Molteplicità destinazione"><input class="field" type="text" data-uml-end="to" data-uml-end-k="role" placeholder="ruolo" aria-label="Ruolo destinazione"></span></div>`+
        `<p class="hint">Facoltativi: molteplicità (1, 0..1, *, 1..*) e nome del ruolo, scritti accanto alla classe di quell'estremità.</p></div>`+
        `<div class="group-actions"><button class="push" data-modern-action="uml-reverse" title="Scambia sorgente e destinazione: il simbolo passa all'altra classe">⇄ Inverti verso</button></div>`);
      addPane('diagram','Oggetto complesso',`<div class="group-actions"><button class="push" data-modern-action="diagram-edit" title="Entra nell'oggetto per selezionarne e modificarne le parti (anche: clic di nuovo sull'oggetto); Esc per uscire">Modifica parti</button><button class="push" data-modern-action="diagram-convert" title="L'oggetto diventa un disegno normale (un gruppo): ogni parte si modifica liberamente, ma il layout automatico non c'è più">Converti in disegno</button></div><p class="hint">Trascina l'oggetto per spostarlo; l'angolo in basso a destra della cornice viola lo allarga. La barra in alto ha i comandi del suo stile. Tratto, riempimento, testo e ombra valgono per tutte le sue parti (riempimento e ombra per le forme).</p>`);
      addPane('group','Gruppo',`<div class="group-actions"><button class="push" data-modern-action="group" title="Raggruppa (⇧⌘G)">Raggruppa</button><button class="push" data-modern-action="ungroup" title="Separa (⇧⌘U)">Separa</button><button class="push" disabled title="Non ancora disponibile">Layout</button></div><p class="hint" data-group-hint></p><div class="shape-ops" data-shape-ops><span class="sub-title">Operazioni con le forme</span><div class="shape-op-buttons"><button class="push shape-op" data-modern-action="op-union" title="Unione: fonde le forme in un unico contorno">${opIcon('union')}<span>Unione</span></button><button class="push shape-op" data-modern-action="op-intersection" title="Intersezione: tiene solo l'area comune">${opIcon('intersection')}<span>Intersezione</span></button><button class="push shape-op" data-modern-action="op-difference" title="Sottrai: le forme davanti ritagliano quella dietro">${opIcon('difference')}<span>Sottrai</span></button></div><p class="hint" data-shape-ops-hint></p></div>`);
      addPane('compound','Forma combinata',`<p class="compound-info" data-compound-info></p><button class="push" data-modern-action="restore-shapes">Ripristina forme originali</button>`);
      addPane('hops','Salti','<div class="irow"><span class="ilabel">Incroci</span><span class="ictl"><select class="popup" data-k="hops"><option value="none">Nessuno</option><option value="arc">Arco</option><option value="gap">Interruzione</option></select></span></div><p class="hint">Sulla linea davanti, senza creare connessioni.</p>');
      paneMap.get('font').querySelector('.pane-body').insertAdjacentHTML('beforeend','<div class="irow"><span class="ilabel">Interlinea</span><span class="ictl"><span class="num"><input type="number" min="0.5" max="4" step="0.1" data-k="font.lineHeight" aria-label="Interlinea, moltiplicatore del font"><span class="unit">×</span></span></span></div>');
      addPane('arrows','Punte','');addPane('label','Etichetta','<div class="irow"><span class="ilabel">Disposizione</span><span class="ictl"><select class="popup" data-k="labelMode" aria-label="Disposizione dell\'etichetta"><option value="simple">Semplice</option><option value="pinned">Ancorata</option><option value="leader">Direttrice</option><option value="path">Lungo il percorso</option></select></span></div><div class="irow when-label-path"><span class="ilabel">Stile</span><span class="ictl"><select class="popup" data-k="labelPath" aria-label="Stile del testo sul percorso"><option value="rainbow">Arcobaleno</option><option value="skew">Inclinazione</option><option value="ribbon">Nastro 3D</option><option value="stair">Gradini</option></select></span></div><div class="irow when-label-path"><span class="ilabel">Lato</span><span class="ictl"><select class="popup" data-k="labelSide" aria-label="Lato del testo sul percorso"><option value="above">Sopra la linea</option><option value="on">Sulla linea</option><option value="below">Sotto la linea</option></select></span></div><p class="hint when-label-anchor">Trascina il rombo sulla linea per spostare il punto di ancoraggio.</p>');addPane('magnets','Magneti','');
      for(const key of ['tail','head','headScale']){const el=$(`[data-k="${key}"]`,paneMap.get('line'));if(el)paneMap.get('arrows').querySelector('.pane-body').append(el.closest('.irow'));}
      const arrowPane=paneMap.get('arrows'),arrowBody=$('.pane-body',arrowPane);
      const headNames={none:'Nessuna',filledArrow:'Freccia piena',openArrow:'Freccia aperta',sharpArrow:'Freccia sagomata',hollowArrow:'Freccia vuota',filledDiamond:'Rombo pieno',openDiamond:'Rombo vuoto',filledCircle:'Cerchio pieno',openCircle:'Cerchio vuoto',bar:'Barra',crowFoot:'Zampa di corvo'};
      for(const end of ['tail','head']){
        const select=$(`[data-k="${end}"]`,arrowPane),row=select.closest('.irow');
        select.setAttribute('aria-label',end==='tail'?'Tipo di coda':'Tipo di punta');
        for(const option of select.options)option.textContent=headNames[option.value]||option.textContent;
        select.hidden=true;select.setAttribute('aria-hidden','true');select.tabIndex=-1;
        select.before(Object.assign(document.createElement('button'),{className:'arrow-combobox',type:'button'}));
        const preview=select.previousElementSibling;preview.dataset.arrowPreview=end;preview.setAttribute('role','combobox');preview.setAttribute('aria-label',end==='tail'?'Tipo di coda':'Tipo di punta');preview.setAttribute('aria-haspopup','listbox');preview.setAttribute('aria-controls','arrow-options-'+end);preview.setAttribute('aria-expanded','false');
        const choices=document.createElement('div');choices.className='arrow-choices';choices.hidden=true;choices.dataset.arrowChoices=end;choices.id='arrow-options-'+end;choices.setAttribute('role','listbox');choices.setAttribute('aria-label',end==='tail'?'Tipi di coda':'Tipi di punta');
        choices.innerHTML=Object.entries(headNames).map(([kind,name])=>`<button type="button" role="option" data-arrow-end="${end}" data-arrow-kind="${kind}" title="${name}" aria-label="${name}">${this.arrowPreview(kind,end)}<span>${name}</span></button>`).join('');row.after(choices);
      }
      const sizeRow=$('[data-k="headScale"]',arrowPane).closest('.irow');$('.ilabel',sizeRow).textContent='Dim. punta';
      $('.ictl',sizeRow).insertAdjacentHTML('beforeend','<span class="num"><input type="number" min="0.5" max="3" step="0.1" data-k="headScale" aria-label="Dimensione punta"><span class="unit">×</span></span>');
      $('[type="range"]',sizeRow).setAttribute('aria-label','Dimensione punta');
      const tailSize=sizeRow.cloneNode(true);$('.ilabel',tailSize).textContent='Dim. coda';$$('[data-k]',tailSize).forEach(el=>{el.dataset.k='tailScale';el.setAttribute('aria-label','Dimensione coda');});sizeRow.after(tailSize);tailSize.insertAdjacentHTML('afterend','<div class="irow"><span class="ilabel">Dimensioni</span><button class="push end-size-link" data-modern-action="link-end-sizes" aria-pressed="false">'+icon('lock_open')+'<span>Indipendenti</span></button></div>');
      const reverse=$('[data-cmd="reverseLine"]',paneMap.get('line'));reverse.dataset.cmd='swapLineEnds';reverse.textContent='Inverti coda e punta';arrowBody.append(reverse.closest('.irow'));
      const editLabel=$('[data-cmd="editLabel"]',paneMap.get('line'));paneMap.get('label').querySelector('.pane-body').append(editLabel.closest('.irow'));
      const magnets=$('[data-k="magnets"]',paneMap.get('connections'));paneMap.get('magnets').querySelector('.pane-body').append(magnets.closest('.irow'));
      addPane('line-connections','Connessioni','<div class="connection-summary"></div><div class="detach-actions"><button class="push" data-modern-action="detach-from">Scollega coda</button><button class="push" data-modern-action="detach-to">Scollega punta</button></div>');
      addPane('navigation','Navigazione documento','<button class="push" data-modern-action="guides">Guide</button> <button class="push" data-modern-action="outline">Outline</button>');
      addPane('inheritance','Ereditarietà','<p class="hint" data-inheritance-summary></p><button class="push" data-modern-action="reset-all-inheritance">Ripristina tutto dal Documento</button> <button class="push" data-modern-action="push-all-inheritance" title="I valori personalizzati di quest\'area diventano quelli del Documento e delle aree che li ereditano">Trasferisci tutto al Documento</button>');
      addPane('layer-props','Livello',`<div class="irow"><span class="ilabel">Nome</span><span class="ictl"><input class="field" type="text" data-layer-k="name" aria-label="Nome del livello"></span></div>`+
        [['visible','Visibile'],['printable','Stampabile'],['locked','Bloccato']].map(([k,label])=>`<div class="irow"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-layer-k="${k}"><span>${label}</span></label></span></div>`).join('')+
        `<div class="irow"><span class="ilabel">Disegno</span><span class="ictl layer-facts"><span class="draw-state" data-layer-draw-state></span><button class="push" data-modern-action="draw-on-layer">${icon('edit')} Disegna su questo livello</button></span></div>`+
        `<div class="irow"><span class="ilabel">Oggetti</span><span class="ictl"><span data-layer-count></span></span></div>`+

        `<div class="irow"><span class="ilabel"></span><span class="ictl"><button class="push" data-modern-action="duplicate-layer">Duplica livello</button><button class="push" data-modern-action="delete-layer">Elimina livello</button></span></div>`);
      stencil.classList.remove('ins-page');$('#sidebar').append(stencil);stencil.hidden=true;
      const rail=document.createElement('nav');rail.id='tool-rail';rail.setAttribute('aria-label','Strumenti e pannelli');$('.main').prepend(rail);
      rail.innerHTML=`<div class="rail-tools">${[['select','near_me','Seleziona','V'],['shape','shapes','Forma','S'],['line','conversion_path','Linea','C'],['text','title','Testo','T'],['pen','draw','Penna','E']].map(([id,ic,title,key])=>`<button class="rail-item" data-tool="${id}" data-rail-tool="${id}" title="${title} (${key})">${icon(ic)}<span>${title}</span></button>`).join('')}<button class="rail-item" data-rail-object aria-haspopup="true" title="Oggetto: un diagramma a layout automatico (gerarchia, radiale, ortogonale, attività, sequenza)">${icon('schema')}<span>Oggetto</span></button><button class="rail-item rail-mode" data-rail-mode="points" aria-pressed="false" hidden title="Editor punti (F): sposta, aggiungi ed elimina i punti della sagoma">${icon('polyline')}<span>Editor punti</span></button><button class="rail-item rail-arrange" data-rail-arrange="front" hidden title="Porta in primo piano (⇧⌘F)">${window.Icons.front}<span>Primo piano</span></button><button class="rail-item rail-arrange" data-rail-arrange="back" hidden title="Porta sullo sfondo (⇧⌘B)">${window.Icons.back}<span>Sfondo</span></button><button class="rail-item rail-selection" data-rail-selection="similar" hidden title="Oggetti simili: seleziona e confronta le proprietà">${icon('content_copy')}<span>Oggetti simili</span></button><button class="rail-item rail-selection" data-rail-selection="connected" hidden title="Oggetti connessi: seleziona e segui i collegamenti">${icon('schema')}<span>Oggetti connessi</span></button><button class="rail-item rail-mode" data-rail-mode="guides" aria-pressed="false" title="Linee guida (G): traccia, sposta, ruota ed elimina le linee guida">${icon('straighten')}<span>Linee guida</span></button></div><div class="rail-panels"><span class="rail-caption">PANNELLI</span>${[['layers','layers','Livelli'],['stencil','category','Stencil'],['styles','palette','Stili'],['commands','menu','Comandi']].map(([id,ic,title])=>`<button class="rail-item" data-rail-panel="${id}">${icon(ic)}<span>${title}</span></button>`).join('')}</div>`;
      rail.ondblclick=e=>{const tool=e.target.closest('[data-rail-tool]');if(tool)A.setTool(tool.dataset.railTool,true);};
      rail.onclick=e=>{const selection=e.target.closest('[data-rail-selection]');if(selection){if(A.selection.length)window.SelectMore[selection.dataset.railSelection]();return;}if(e.target.closest('[data-rail-object]')){this.objectFlyout();return;}if(e.target.closest('[data-rail-mode="points"]')){A.togglePointEdit();this.refresh();return;}if(e.target.closest('[data-rail-mode="guides"]')){A.toggleGuideMode();this.refresh();return;}{const ar=e.target.closest('[data-rail-arrange]');if(ar){A.arrange(ar.dataset.railArrange);this.refresh();return;}}const tool=e.target.closest('[data-rail-tool]'),panel=e.target.closest('[data-rail-panel]');if(tool){this.resetSelectionView();A.setTool(tool.dataset.railTool);this.refresh();}if(panel){if(panel.dataset.railPanel==='layers')legacySidebar='layers';this.panel(this.panelName===panel.dataset.railPanel?null:panel.dataset.railPanel);}};
      const panelHeader=document.createElement('div');panelHeader.id='modern-panel-head';panelHeader.innerHTML='<strong>Livelli</strong><button class="icon-button" title="Cerca" data-panel-search>'+icon('search')+'</button>';
      $('#sidebar').prepend(panelHeader);
      const content=document.createElement('div');content.id='modern-panel-content';$('#sidebar').append(content);
      panelHeader.onclick=()=>{$(this.panelName==='stencil'?'#stencil-search':this.panelName==='commands'?'#command-search':'#sb-search')?.focus();};
      const footer=document.createElement('div');footer.id='layer-actions';footer.innerHTML=[['area','note_add','Area'],['layer','layers','Livello'],['duplicate','content_copy','Duplica'],['lock','lock','Proteggi'],['delete','delete','Elimina']].map(([id,ic,name])=>`<button data-layer-action="${id}" title="${name}">${icon(ic)}<span>${name}</span></button>`).join('');$('#sidebar').append(footer);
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
      const lbar=document.createElement('div');lbar.id='layout-bar';lbar.hidden=true;lbar.setAttribute('role','toolbar');lbar.setAttribute('aria-label','Layout automatico');$('.editor').append(lbar);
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
        if(action==='group')A.groupSelection();
        if(action?.startsWith('op-'))A.combineShapes(action.slice(3));
        if(action==='restore-shapes')A.restoreShapes();
        if(action==='ungroup')A.ungroupSelection();
        if(action==='diagram-edit'){const h=A.selectedDiagram();if(h)A.enterFocus(h.id);}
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
      const close=this.findMenu('Close');if(close)close.action=()=>Documents.close(Documents.activeId);
      window.addEventListener('resize',()=>{this.status();this.context();});
    },
    buildToolbar(){
      toolbarHost().innerHTML=`<div class="modern-traffic" aria-hidden="true"></div><div id="document-tabs" role="tablist" aria-label="Documenti"></div><button class="icon-button new-document" id="new-document" title="Nuova scheda (⌘N)">${icon('add')}</button><div class="window-drag" data-tauri-drag-region></div><div class="file-actions"><button class="icon-button" id="modern-undo" title="Annulla (⌘Z)">${icon('undo')}</button><button class="icon-button" id="modern-redo" title="Ripeti (⇧⌘Z)">${icon('redo')}</button><i></i><button id="modern-open">${icon('folder_open')}<span>Apri</span></button><button id="modern-save">${icon('save')}<span>Salva</span><b class="save-dot"></b></button><i></i><button id="tb-export">${icon('ios_share')}<span>Esporta</span></button></div>`;
      $('#new-document').onclick=()=>Documents.newTab();$('#modern-open').onclick=()=>A.openFile();$('#modern-save').onclick=()=>A.saveFile();$('#tb-export').onclick=()=>Exporter.open();$('#modern-undo').onclick=()=>A.undo();$('#modern-redo').onclick=()=>A.redo();
      $('#document-tabs').onclick=e=>{const tab=e.target.closest('[data-document-id]');if(!tab)return;if(e.target.closest('[data-close-tab]'))Documents.close(tab.dataset.documentId);else Documents.activate(tab.dataset.documentId);};
    },
    toolbar(){
      const host=$('#document-tabs');if(!host)return;
      const tabs=Documents.list();const key=JSON.stringify(tabs.map(t=>[t.id,t.doc?.title,t.dirty]))+Documents.activeId;
      if(host.dataset.key!==key){host.dataset.key=key;host.innerHTML=tabs.map(t=>`<div class="document-tab${t.id===Documents.activeId?' active':''}" role="tab" tabindex="0" aria-selected="${t.id===Documents.activeId}" data-document-id="${t.id}">${icon('schema')}<span>${esc(t.doc.title==='Untitled'?'Senza titolo':t.doc.title)}</span>${t.dirty?'<b class="tab-dirty" title="Modifiche non salvate"></b>':''}<button data-close-tab title="Chiudi scheda">${icon('close')}</button></div>`).join('');host.onkeydown=e=>{const tab=e.target.closest('[data-document-id]');if(tab&&(e.key==='Enter'||e.key===' ')){e.preventDefault();Documents.activate(tab.dataset.documentId);}if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const i=tabs.findIndex(t=>t.id===Documents.activeId),step=e.key==='ArrowRight'?1:-1;Documents.activate(tabs[(i+step+tabs.length)%tabs.length].id);$(`[data-document-id="${Documents.activeId}"]`,host)?.focus();}};}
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
      $('#modern-panel-head strong').textContent=legacySidebar==='guides'?'Guide':legacySidebar==='outline'?'Outline':'Livelli';
    },
    sidebar(){
      if(!this.ready)return;
      const name=this.panelName,body=$('#sb-body'),content=$('#modern-panel-content'),stencil=$('#stencil-browser');
      const styles=window.StyleKit?.host();if(styles)styles.hidden=name!=='styles';$('[data-panel-search]').hidden=name==='styles'||name==='layers';
      body.hidden=name!=='layers';content.hidden=name!=='commands';stencil.hidden=name!=='stencil';$('#layer-actions').hidden=name!=='layers';$('.sb-footer').hidden=name!=='layers';
      $('#modern-panel-head strong').textContent=name==='stencil'?'Stencil':name==='styles'?'Stili':name==='commands'?'Comandi':legacySidebar==='guides'?'Guide':legacySidebar==='outline'?'Outline':'Livelli';
      if(name==='layers'){
        const revision=JSON.stringify([A.doc,A.ci,A.selection,A.focusGroup,A.pointEdit,A.selVertex,A.activeLayerId,this.entity,this.layerId,legacySidebar,P().sidebarRevision()]);
        if(revision!==panelRevision){
          this.callLegacy(()=>P().setSidebarTab(legacySidebar));
          if(legacySidebar==='layers')body.insertAdjacentHTML('afterbegin',`<button class="document-master${this.entity==='document'?' selected':''}" data-entity="document">${icon('tune')}<span>Documento</span><small>predefiniti</small></button>`);
          $$('.canvas-row',body).forEach(row=>{row.classList.toggle('selected',this.entity==='area'&&+row.dataset.ci===A.ci);const canvas=A.doc.canvases[+row.dataset.ci];if(canvas){const name=$('.row-name',row);if(name)name.textContent=name.textContent.replace(/^Canvas (\d+)/,'Area $1');}});
          $$('.layer-row .row-name',body).forEach(n=>{n.textContent=n.textContent.replace(/^Layer (\d+)/,'Livello $1');});
          $$('.layer-row',body).forEach(row=>{const on=this.entity==='layer'&&row.dataset.layer===this.layerId&&+row.dataset.ci===A.ci;row.classList.toggle('selected',on);row.setAttribute('aria-selected',String(on));});
          $$('.obj-row',body).forEach(row=>{const o=A.doc.canvases[+row.dataset.ci]?.layers.flatMap(l=>l.objects).find(x=>x.id===row.dataset.obj);if(o)row.insertAdjacentHTML('beforeend',`<small class="object-kind">${o.type==='line'?'linea':o.isText?'testo':'forma'}</small>`);});
          panelRevision=revision;
        }
      }
      if(name==='stencil'){
        const search=$('#stencil-search');if(search){search.placeholder='Cerca stencil';search.setAttribute('aria-label','Cerca stencil');}
        // Existing event-bound stencil browser is moved to the left panel, not recreated/reduced.
        $$('.stencil-tile',stencil).forEach(tile=>tile.classList.toggle('selected',this.stencilSelection?.name===tile.dataset.name&&this.stencilSelection?.sec===tile.dataset.sec));
        if(!$('#stencil-panel-note'))stencil.insertAdjacentHTML('beforeend','<p id="stencil-panel-note">Trascina sul canvas o fai doppio clic per inserire al centro.</p>');
      }
      if(name==='commands')this.refreshCommands();
      if(name==='styles')window.StyleKit?.render();
    },
    selectEntity(kind,layerId=null){A.select([]);this.entity=kind;this.layerId=kind==='layer'?layerId:null;this.stencilSelection=null;this.inspectorOverride=null;this.refresh();},
    selectedLayer(){return this.entity==='layer'?A.canvas().layers.find(l=>l.id===this.layerId)||null:null;},
    layerName:l=>l.diagram?(l.name||'Oggetto'):l.name.replace(/^Layer (\d+)/,'Livello $1'),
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
      f.innerHTML=Object.entries(A.DIAGRAM_KINDS).map(([k,label])=>`<button role="menuitem" data-object-kind="${k}" class="${A.tool==='object'&&A.objectKind===k?'on':''}" title="${label}: fai clic sul disegno per inserirlo">${ICONS[k]}<span>${label}</span></button>`).join('');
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
    inspector(){
      if(!this.ready)return;
      const ins=$('#inspector'),scroll=$('.ins-scroll',ins),pool=$('#property-store'),heading=$('#ins-heading'),sel=A.selectedObjects(),types=[...new Set(sel.map(o=>this.kind(o)))];
      let title='',subtitle='',glyph='near_me',base=[],optional=[],dummyDocument=false,layout='';
      const creating=!sel.length&&!this.entity&&A.tool!=='select'&&!['hand','zoom','browse'].includes(A.tool);
      if(this.entity==='document'){
        title='Documento';subtitle='Valori ereditati dalle aree';glyph='tune';base=['csize','units','grid','cfill','navigation','defaults','docdata','margins'];
      }else if(this.entity==='layer'&&this.selectedLayer()){
        const layer=this.selectedLayer();title=this.layerName(layer);subtitle=`Livello · ${A.canvas().name.replace(/^Canvas /,'Area ')} · ${layer.objects.length} oggetti`;glyph='layers';base=['layer-props'];
      }else if(this.entity==='area'){
        title=A.canvas().name.replace(/^Canvas /,'Area ');subtitle=`Area · ${A.canvas().layers.length} livelli`;glyph='description';base=['csize','units','grid','cfill','bgimage','cdata','inheritance'];
      }else if(this.stencilSelection&&sel.length){
        title=this.stencilSelection.name;subtitle='Stencil · '+this.stencilSelection.sec;glyph='category';
        base=['geometry','fill','stroke','font','connections'];optional=['shadow','image','magnets','data'];
      }else if(!sel.length&&!creating){
        heading.innerHTML=`<div class="empty-inspector">${icon('near_me')}<strong>Nessuna selezione</strong><p>Seleziona un oggetto sul canvas,<br>oppure un’area o “Documento” in Livelli.</p></div>`;
      }else if(creating){
        title=A.tool==='line'?'Nuova linea':A.tool==='text'?'Nuovo testo':'Nuova forma';subtitle='Stile iniziale';glyph=A.tool==='line'?'conversion_path':A.tool==='text'?'title':'shapes';base=A.tool==='line'?['stroke','arrows','line']:['shape','fill','stroke','font','typo','textpos'];optional=['shadow','image'];
      }else if(sel.length===1){
        const o=sel[0],kind=this.kind(o);title=kind==='line'?'Connettore':P().objName(o);subtitle=kind==='line'?`Linea · ${o.from?'collegata':'libera'} → ${o.to?'collegata':'libera'}`:kind==='text'?'Testo · libero':'Forma · '+(M.SHAPE_LABELS[o.shape]||o.shape);glyph=kind==='line'?'conversion_path':kind==='text'?'title':'crop_square';
        layout=kind;
        if(o.uml){title=o.uml.name||'Classe';subtitle='Classe UML · '+(M.UML_KINDS[o.uml.kind]||'Classe');glyph='schema';layout='umlclass';}
        else if(o.type==='line'&&o.umlRel&&A.classDiagramOf(o)){title='Relazione UML';subtitle=(M.UML_RELS[o.umlRel]?.label||'')+(o.umlInvalid?' · non ammessa':'');glyph='conversion_path';layout='umlline';}
      }else{
        title=sel.length+' oggetti';subtitle='Proprietà comuni';glyph='select_all';layout='multi';
      }
      if(sel.length===1&&sel[0].combined){const c=sel[0].combined,opName={union:'Unione',intersection:'Intersezione',difference:'Sottrazione'}[c.op]||'Operazione';title='Forma combinata';subtitle=`${opName} di ${c.originals.length} forme`;glyph='shape_line';layout='compound';}
      const selGroup=sel.length>1?A.selectedGroup():null;
      if(selGroup){const kids=M.groupChildren(A.canvas(),selGroup).length;title=M.groupById(A.canvas(),selGroup)?.name||'Gruppo';subtitle=`Gruppo · ${kids} elementi · ${sel.length} oggetti`;glyph='select_all';layout='group';}
      const selDiagram=selGroup?A.selectedDiagram():null;
      if(selDiagram){const kind=A.diagramKind(selDiagram.layout);title='Oggetto – '+A.DIAGRAM_KINDS[kind];subtitle=`Oggetto complesso · ${selDiagram.diagram.name} · ${sel.length} oggetti`;glyph='schema';layout='diagram';}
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
      const key=[title,subtitle,creating,this.entity,types.join(),base.join()].join('|');
      if(title){heading.innerHTML=`<span class="inspector-symbol">${icon(glyph)}</span><div><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div>`;}
      const chips=$('#selection-chips');chips.innerHTML=sel.length>1&&!selDiagram?types.map(type=>{const n=sel.filter(o=>this.kind(o)===type).length;return `<button data-selection-kind="${type}">${n} ${type==='line'?'linee':type==='text'?'testi':'forme'}<span data-exclude-kind title="Escludi tipo">×</span></button>`;}).join(''):'';
      if(key!==inspectorKey){
        for(const [id,pane] of paneMap){if(!base.includes(id)&&pane.parentElement!==pool)pool.append(pane);pane.classList.remove('hidden','dummy-section');pane.querySelectorAll('[data-inherited-badge]').forEach(b=>b.remove());}
        base.forEach((id,index)=>{const pane=paneMap.get(id);if(pane&&scroll.children[index]!==pane)scroll.insertBefore(pane,scroll.children[index]||null);});
        const nextKind=[this.entity||'',creating?'creating':types.join(),sel.length>1?'multi':'single'].join();
        if(this.paneCategory){for(const id of base)paneMap.get(id)?.classList.toggle('collapsed',!paneOpen(this.paneCategory,id,paneDefaults[id]));initialKind=nextKind;}
        else if(initialKind!==nextKind){for(const id of base)paneMap.get(id)?.classList.toggle('collapsed',!(id==='fill'&&types[0]==='shape'||id==='font'&&types[0]==='text'||id==='stroke'&&types[0]==='line'||id==='align'||creating&&['shape','fill'].includes(id)||this.entity&&id==='csize'));initialKind=nextKind;}
        inspectorKey=key;
      }
      {const dp=paneMap.get('diagram'),h=A.selectedDiagram();if(dp&&h)$('[data-modern-action="diagram-convert"]',dp).disabled=h.locked;}
      {const o=sel.length===1&&sel[0].uml?sel[0]:null,up=paneMap.get('umlclass');if(o&&up){const u=o.uml,k=u.kind||'class';
        for(const el of $$('[data-uml]',up)){if(el===document.activeElement)continue;const key=el.dataset.uml;
          if(el.type==='checkbox')el.checked=!!u[key];else el.value=key==='stereotype'?(u.stereotype??M.UML_STEREOTYPES[k]??''):(u[key]??'');el.disabled=A.isLocked(o);}
        $('[data-uml-attrs-label]',up).textContent=k==='enum'?'Valori':'Attributi';
        $('.uml-attrs',up).hidden=k==='interface'&&!u.showAttrs;$('.uml-show-attrs',up).hidden=k!=='interface';
        $('[data-uml-hint]',up).textContent=k==='enum'?'Un valore per riga, senza visibilità né tipo, per convenzione in MAIUSCOLO. Le operazioni compaiono solo se ce ne sono.'
          :'Un membro per riga. Visibilità: + pubblico, - privato, # protetto, ~ package. Attributo: - nome : Tipo [= valore]. Operazione: + nome(param : Tipo) : Ritorno. {static} sottolinea, {abstract} mette in corsivo'+(k==='interface'?'; le operazioni di un\'interfaccia sono già in corsivo.':'.');}}
      {const l=sel.length===1&&sel[0].type==='line'&&sel[0].umlRel?sel[0]:null,rp=paneMap.get('umlrel');if(l&&rp){
        for(const b of $$('[data-uml-rel]',rp)){const k=b.dataset.umlRel,why=A.umlRelProblem(l,k),on=l.umlRel===k;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));b.disabled=A.isLocked(l)||(!!why&&!on);b.title=why?why:M.UML_RELS[k].hint;}
        $('[data-uml-rel-hint]',rp).textContent=M.UML_RELS[l.umlRel]?.hint||'';
        {const ends=$('.uml-ends',rp),a=A.find(l.from),b=A.find(l.to);ends.hidden=!M.UML_RELS[l.umlRel]?.ends;
          $('[data-uml-end-label="from"]',rp).title=a?.uml?.name||'';$('[data-uml-end-label="to"]',rp).title=b?.uml?.name||'';
          for(const el of $$('[data-uml-end]',rp)){if(el!==document.activeElement)el.value=l.umlEnds?.[el.dataset.umlEnd]?.[el.dataset.umlEndK]||'';el.disabled=A.isLocked(l);}}
        const w=$('[data-uml-warning]',rp),why=A.umlRelProblem(l,l.umlRel);w.hidden=!why;w.textContent=why?'Non ammessa: '+why+'. Scegli un altro tipo o inverti il verso.':'';}}
      {const gp=paneMap.get('group'),units=A.selectedUnits(),c=A.canvas();
        $('[data-modern-action="group"]',gp).disabled=units.length<2;
        $('[data-modern-action="ungroup"]',gp).disabled=!units.some(u=>M.isGroupId(c,u));
        $('[data-group-hint]',gp).innerHTML=A.focusGroup?`Stai modificando un gruppo: i componenti si selezionano uno alla volta. <button class="link-button" data-modern-action="exit-focus">Esci (Esc)</button>`:selGroup?'Fai clic di nuovo sul gruppo per modificarne i componenti.':'';}
      {const gp=paneMap.get('group'),box=$('[data-shape-ops]',gp),st=A.shapeOpState();
        box.hidden=!sel.length||sel.length<2||!A.selectedObjects().some(o=>M.canOperate(o));
        for(const op of ['union','intersection','difference']){const b=$(`[data-modern-action="op-${op}"]`,gp);b.disabled=!st||!st[op].ok;}
        const why=!st?'Le operazioni valgono per sole forme (non linee né testi), sbloccate.':!st.union.ok?st.union.reason+': le operazioni non sono disponibili.':!st.intersection.ok?'Intersezione: '+st.intersection.reason.toLowerCase()+'.':'Il risultato è una sola forma, con lo stile della forma più indietro; si può ripristinare.';
        $('[data-shape-ops-hint]',gp).textContent=why;}
      {const cp=paneMap.get('compound'),o=sel.length===1?sel[0]:null;
        if(o?.combined){const c=o.combined,opName={union:'Unione',intersection:'Intersezione',difference:'Sottrazione'}[c.op];$('[data-compound-info]',cp).textContent=`${opName} di ${c.originals.length} forme. Puoi ripristinare le forme originarie (anche dopo averla spostata o ridimensionata).`;}}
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
            ?`<span data-inherited-badge="${id}" class="custom" title="Questa area usa valori propri">${icon('edit')}Personalizzato<button type="button" data-push-section="${id}" title="Trasferisci al Documento: diventano i valori di tutte le aree che li ereditano" aria-label="Trasferisci ${paneNames[id]||id} al Documento"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M8 13V3.5M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" data-reset-section="${id}" title="Ripristina dal Documento" aria-label="Ripristina ${paneNames[id]||id} dal Documento">${icon('restart_alt')}</button></span>`
            :`<span data-inherited-badge="${id}" class="inherited" title="Valori presi dal Documento">${icon('link')}Ereditato</span>`);
        }
        const own=M.SECTIONS.filter(id=>!inherit[id]),inh=paneMap.get('inheritance');
        $('[data-inheritance-summary]',inh).textContent=own.length?`Personalizzate: ${own.map(id=>paneNames[id]).join(', ')}. Le altre sezioni seguono il Documento.`:'Tutte le sezioni seguono il Documento.';
        $('[data-modern-action="reset-all-inheritance"]',inh).disabled=!own.length;$('[data-modern-action="push-all-inheritance"]',inh).disabled=!own.length;
      }
      const layer=this.selectedLayer();
      if(layer){
        const pane=paneMap.get('layer-props'),target=A.writableLayer(),drawing=target?.id===layer.id;
        for(const el of $$('[data-layer-k]',pane)){if(el.type==='checkbox')el.checked=!!layer[el.dataset.layerK];else if(el!==document.activeElement)el.value=this.layerName(layer);}
        $('[data-layer-draw-state]',pane).innerHTML=drawing?`${icon('edit')}Livello di disegno`:layer.locked?'Bloccato: sbloccalo per disegnarci':(target?`Ora si disegna su “${esc(this.layerName(target))}”`:'Nessun livello disponibile per disegnare');
        $('[data-modern-action="draw-on-layer"]',pane).hidden=drawing||layer.locked;
        $('[data-layer-count]',pane).textContent=String(layer.objects.length);
        $('[data-modern-action="delete-layer"]',pane).disabled=A.canvas().layers.length<2;
        paneMap.get('layer-props').classList.remove('collapsed');
      }
      if(sel.length>1)for(const id of ['fill','stroke','font','shadow','geometry']){const values=sel.map(o=>JSON.stringify(o[id]));if(values.some(v=>v!==values[0])){const summary=$('.pane-summary',paneMap.get(id));if(summary)summary.textContent='Misto';}}
      if(this.entity==='document'&&!$('#document-defaults-note',heading)){heading.insertAdjacentHTML('beforeend','<span id="document-defaults-note" class="dummy-label">Le modifiche valgono per tutte le aree che ereditano</span>');}
      const connection=$('.connection-summary',paneMap.get('line-connections')),lines=sel.filter(o=>o.type==='line');
      if(lines.length){
        const endName=field=>{const names=lines.map(o=>o[field]?(A.find(o[field])?.text||P().objName(A.find(o[field])||{type:'shape',shape:'Rectangle'})):'Estremità libera');return names.every(n=>n===names[0])?names[0]:'Misto';};
        connection.innerHTML=`<div><span>Coda</span><b>${esc(endName('from'))}</b></div><div><span>Punta</span><b>${esc(endName('to'))}</b></div>`;
        for(const [action,field]of [['detach-from','from'],['detach-to','to']])$(`[data-modern-action="${action}"]`,paneMap.get('line-connections')).disabled=!lines.some(o=>o[field]&&!A.isLocked(o)&&!A.laidOut(o));
      }
      for(const end of ['tail','head']){const values=A.targets().map(o=>o[end]||'none'),mixed=values.some(v=>v!==values[0]),select=$(`select[data-k="${end}"]`,ins),name=mixed?'Misto':([...select.options].find(o=>o.value===values[0])?.textContent||'Nessuna');$(`[data-arrow-preview="${end}"]`,ins).innerHTML=(mixed?'':this.arrowPreview(values[0],end))+`<span>${esc(name)}</span>`+icon('expand_more');$$(`[data-arrow-choices="${end}"] button`,ins).forEach(b=>{b.setAttribute('aria-selected',String(!mixed&&b.dataset.arrowKind===values[0]));b.setAttribute('aria-pressed',String(!mixed&&b.dataset.arrowKind===values[0]));});}
      const linked=A.targets().every(o=>o.linkEndSizes),link=$('[data-modern-action="link-end-sizes"]',ins);link.setAttribute('aria-pressed',String(linked));link.innerHTML=icon(linked?'link':'lock_open')+`<span>${linked?'Collegate':'Indipendenti'}</span>`;link.title=linked?'Modificare una dimensione aggiorna anche l’altra':'Collega le dimensioni: usa la dimensione della punta anche per la coda';
      const lineHeightControl=$('[data-k="font.lineHeight"]',ins);if(lineHeightControl&&lineHeightControl!==document.activeElement&&!lineHeightControl.value)lineHeightControl.value=sel.every(o=>o.type==='line')&&sel.length?'1.4':'1.2';
      for(const element of $$('[data-k]',ins))if(['INPUT','SELECT'].includes(element.tagName)&&sel.length>1){
        const vals=sel.map(o=>element.dataset.k.split('.').reduce((v,k)=>v?.[k],o));const mixed=vals.some(v=>JSON.stringify(v)!==JSON.stringify(vals[0]));
        if(element.tagName==='SELECT'){let option=element.querySelector('[data-mixed-option]');if(mixed){if(!option){option=new Option('Misto','__mixed__');option.disabled=true;option.dataset.mixedOption='1';element.add(option);}element.value='__mixed__';}else option?.remove();}else if(element.type==='number'||element.type==='text')element.placeholder=mixed?'Misto':'';
      }
      $('#add-properties').innerHTML=title&&optional.some(id=>!this.paneShown(id,base))?`<small>Aggiungi proprietà</small><div>${optional.filter(id=>!this.paneShown(id,base)).map(id=>`<button data-add-property="${id}">+ ${paneNames[id]||id}</button>`).join('')}</div>`:'';
      if(creating){ // the keys of the tool being used: lines have their own
        const isLine=A.tool==='line',help=isLine?'<div><kbd>⇧</kbd> retta (0°, 45°, 90°…)</div><div><kbd>⌥</kbd> fino al bordo, senza collegare</div><div><kbd>⌘</kbd> ignora aggancio</div><div><kbd>Esc</kbd> annulla</div>':'<div><kbd>⇧</kbd> mantieni proporzioni</div><div><kbd>⌥</kbd> disegna dal centro</div><div><kbd>⌘</kbd> ignora aggancio</div><div><kbd>Esc</kbd> annulla</div>';
        let box=$('#creation-help',scroll);if(!box){scroll.insertAdjacentHTML('beforeend','<div id="creation-help"></div>');box=$('#creation-help',scroll);}
        if(box.dataset.tool!==A.tool){box.dataset.tool=A.tool;box.innerHTML=help;}
      }else $('#creation-help')?.remove();
      this.context();
    },
    // value of a bar slider: distances (stored in points) in the area's unit, angles and weights as they are
    sliderText(v,unit){if(unit!=='len')return v+unit;const u=M.measure(A.canvas());return (Math.round(v/u.f*100)/100)+' '+u.abbr;},
    status(){
      const z=$('#zoom-pop');if(z)z.textContent=Math.round(A.zoom*100)+'%';
      const name=A.canvas().name.replace(/^Canvas /,'Area '),u=M.measure(A.canvas());
      const paper=$('#paper'),stage=$('#stage');if(paper&&stage){const pr=paper.getBoundingClientRect(),sr=stage.getBoundingClientRect();const cap=$('#area-caption');if(cap){cap.style.left=(pr.left-sr.left)+'px';cap.style.top=(pr.top-sr.top-28)+'px';}}
      const label=$('#area-caption');if(label){label.innerHTML=icon('description')+`<span>${esc(name)} · ${A.canvas().mode==='fixed'?A.canvas().pagesX+' × '+A.canvas().pagesY+' pagine':(Math.round(A.canvas().width/u.f*10)/10)+' × '+(Math.round(A.canvas().height/u.f*10)/10)+' '+u.abbr}</span>`;label.classList.toggle('selected',this.entity==='area');}
      $('#paper').classList.toggle('area-selected',this.entity==='area');
      P().refreshAreaBar?.(); // area names read 'Area N' only once this layer is ready
    },
    findMenu(label){const walk=items=>{for(const it of items){if(typeof it!=='object'||!it)continue;if(it.label===label)return it;const found=walk(it.sub||it.items||[]);if(found)return found;}};return walk(P().MENUS);},
    run(label){const item=this.findMenu(label);if(item){const enabled=typeof item.enabled==='function'?item.enabled():item.enabled!==false;if(enabled)item.action?.();}},
    selectConnected(){window.SelectMore.connected();}, // js/selectmore.js: chain extension, ancestors, descendants
    buildCommands(){
      const rows=[];const add=(cat,label,ic,action,enabled=true,shortcut='')=>rows.push({cat,label,ic,action,enabled,shortcut});
      add('File','Nuovo','note_add',()=>Documents.newTab(),true,'⌘N');add('File','Apri…','folder_open',()=>A.openFile(),true,'⌘O');add('File','Salva','save',()=>A.saveFile(),true,'⌘S');add('File','Importa…','download',()=>Importer.open(),true);add('File','Esporta…','ios_share',()=>Exporter.open(),true,'⌥⌘E');add('File','Stampa…','print',()=>window.print(),true,'⌘P');
      for(const [label,ic,key]of [['Undo','undo','⌘Z'],['Redo','redo','⇧⌘Z'],['Cut','content_cut','⌘X'],['Copy','content_copy','⌘C'],['Paste','content_paste','⌘V'],['Copy Style','format_color_fill','⌥⌘C'],['Paste Style','format_color_fill','⌥⌘V']]){const it=this.findMenu(label);add('Modifica',this.translate(label),ic,()=>this.run(label),()=>typeof it?.enabled==='function'?it.enabled():it?.enabled!==false,it?.scWeb?UI.scLabel(UI.shortcutOf(it)):key);}
      add('Seleziona','Tutto','select_all',()=>A.selectAll(),true,'⌘A');add('Seleziona','Niente','select_all',()=>A.select([]),true,'⇧⌘A');add('Seleziona','Oggetti simili','content_copy',()=>this.run('Similar Objects'),()=>A.selection.length>0);add('Seleziona','Oggetti connessi','schema',()=>this.selectConnected(),()=>A.selection.length>0);
      for(const cat of P().MENUS.filter(m=>m.label==='Help')){const walk=(items,path=[])=>{for(const it of items){if(!it||typeof it!=='object')continue;const label=typeof it.label==='function'?it.label():it.label;if(it.sub)walk(it.sub,[...path,this.translate(label)]);else if(it.action)add(this.translate(cat.label),[...path,this.translate(label)].join(' › '),'help',()=>it.action(),()=>typeof it.enabled==='function'?it.enabled():it.enabled!==false,it.sc||'');}};walk(cat.items);}
      commands=rows;
      $('#modern-panel-content').innerHTML=`<label class="command-search">${icon('search')}<input id="command-search" type="search" placeholder="Filtra comandi" aria-label="Filtra comandi"></label><div class="command-quick"><button data-quick="copy-style">Copia stile</button><button data-quick="paste-style">Incolla stile</button><button data-quick="connected">Seleziona connessi</button></div><div id="command-list"></div><p class="command-note">I comandi dei livelli sono nel pannello Livelli.</p>`;
      $('#command-search').oninput=()=>{stencilKey='';this.refreshCommands();};$('#modern-panel-content').onclick=e=>{const command=e.target.closest('[data-command-index]');if(command){const row=commands[+command.dataset.commandIndex];if(typeof row.enabled==='function'?row.enabled():row.enabled)row.action();}const quick=e.target.closest('[data-quick]');if(quick?.dataset.quick==='connected')this.selectConnected();if(quick?.dataset.quick==='copy-style')this.run('Copy Style');if(quick?.dataset.quick==='paste-style')this.run('Paste Style');};
    },
    refreshCommands(){
      const input=$('#command-search'),list=$('#command-list');if(!list)return;
      const q=input.value.toLowerCase(),key=q+'|'+A.selection.join()+'|'+A.dirty+'|'+M.History.undo.length+'|'+M.History.redo.length+'|'+!!A.clipboard;if(stencilKey===key)return;stencilKey=key;
      let category='',html='';commands.forEach((row,i)=>{if(q&&!`${row.label} ${row.cat}`.toLowerCase().includes(q))return;if(row.cat!==category){if(category)html+='</div>';category=row.cat;html+=`<div class="command-category"><h3>${icon('expand_more')}${esc(category.toUpperCase())}</h3>`;}const enabled=typeof row.enabled==='function'?row.enabled():row.enabled;html+=`<button class="command-row" data-command-index="${i}" ${enabled?'':'disabled'} title="${enabled?'':'Comando non disponibile'}">${icon(row.ic)}<span>${esc(row.label)}</span><kbd>${esc(row.shortcut)}</kbd></button>`;});list.innerHTML=html+(category?'</div>':'<p class="no-results">Nessun comando trovato.</p>');
    },
    dummy(title,text){
      const back=document.createElement('div');back.className='modal-back modern-modal';back.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><div class="modal-title">${esc(title)}</div><div class="modal-body"><p>${esc(text)}</p></div><div class="modal-btns"><button class="push primary">Chiudi</button></div></div>`;document.body.append(back);$('button',back).onclick=()=>back.remove();back.onclick=e=>{if(e.target===back)back.remove();};$('button',back).focus();return back;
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
      const SLIDERS={rankSep:['Tra livelli',0,240,2,'len','Spazio tra un livello e il successivo'],nodeSep:['Tra nodi',0,240,2,'len','Spazio minimo tra due nodi dello stesso livello'],
        radius:['Raggio',20,400,2,'len','Distanza minima tra un anello e il successivo'],
        grid:['Griglia',2,40,1,'len','Passo della griglia: angoli dei nodi e tratti delle linee vi si agganciano'],minDist:['Distanza',0,40,1,'len','Distanza minima tra due linee e tra una linea e una forma'],
        bendPenalty:['Pieghe',0,10,.5,'','Quanto evitare le pieghe: più alto, linee più dritte anche se più lunghe'],
        laneSize:['Corsia',40,400,10,'len','Fissa: larghezza della corsia selezionata (senza selezione, delle corsie che non ne hanno una propria). Costante: larghezza di tutte le corsie'],
        gap:['Separazione',0,30,1,'°','Angolo minimo tra sotto-alberi vicini'],rotation:['Rotazione',-180,180,1,'°','Angolo di partenza: ruota tutto il diagramma']};
      const key=JSON.stringify([layer.id,Object.fromEntries(Object.entries(L).filter(([k])=>!SLIDERS[k]&&k!=='origin'&&k!=='center'))]);
      if(bar._key!==key){
        bar._key=key;
        const seg=(k,opts)=>`<span class="seg" role="group">${opts.map(([v,label,title])=>`<button data-layout-set="${k}:${v}" class="${String(L[k])===String(v)?'on':''}" aria-pressed="${String(L[k])===String(v)}" title="${title}">${label}</button>`).join('')}</span>`;
        const slider=(k)=>{const [label,min,max,step,unit,title]=SLIDERS[k];return `<label class="lb-item" title="${title}">${label} <input type="range" min="${min}" max="${max}" step="${step}" data-layout-k="${k}" data-unit="${unit}" value="${L[k]}" aria-label="${label}"><output data-layout-out="${k}">${this.sliderText(L[k],unit)}</output></label>`;};
        // parent bar above two children: the parent's position says how it lines up with them
        const alignIcon=(px)=>`<svg class="lb-align-icon" viewBox="0 0 22 16" width="22" height="16" aria-hidden="true"><rect x="${px}" y="1.5" width="8" height="5" rx="1" fill="currentColor"/><rect x="2" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="12" y="9.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
        const op=(o,label,title)=>`<button data-layout-op="${o}" title="${title}">${label}</button>`,sep='<span class="lb-sep"></span>';
        const grow=op('add-node','＋ Nodo','Nuovo nodo radice')+op('add-child','＋ Figlio','Nuovo figlio del nodo selezionato')+op('add-sibling','＋ Fratello','Nuovo fratello, subito dopo il nodo selezionato');
        const collapse=`<button data-layout-op="collapse" title="Nasconde o mostra i discendenti del nodo (il badge viola dice quanti sono)"><span data-collapse-label>Collassa</span></button>`;
        const title=(name)=>L.type==='orthogonal'?`<strong class="lb-title" title="Disegna e collega le forme come vuoi: trascinate si agganciano alla griglia e le linee si ricalcolano con tratti orizzontali e verticali. Selezionata una linea, le maniglie viola sui tratti centrali li spostano; trascina un estremo verde su un\'altra forma per ricollegarla. Il bordo della cornice viola sposta tutto, l\'angolo in basso a destra allarga gli spazi (con ⌥ anche le forme).">${icon('schema')}${name} <small>${esc(this.layerName(layer))}</small></strong>`:L.type==='swimlane'?`<strong class="lb-title" title="Trascina un nodo dentro la sua corsia o in un\'altra (ne cambia il ruolo). Trascina un\'intestazione per spostare la corsia con tutti i suoi nodi; l\'intestazione si modifica come una forma. Il bordo della cornice viola sposta tutto, l\'angolo in basso a destra allarga le corsie (con ⌥ anche i nodi).">${icon('schema')}${name} <small>${esc(this.layerName(layer))}</small></strong>`:`<strong class="lb-title" title="${'Trascina un nodo su un altro per farlo suo figlio (con ⌥ suo fratello).'}${L.type==='orthogonal'?' Selezionata una linea, le maniglie viola sui tratti centrali li spostano; trascina un estremo verde su un\'altra forma per ricollegarla.':''} Il bordo della cornice viola sposta il diagramma, l'angolo in basso a destra lo allarga (con ⌥ anche i nodi).">${icon('schema')}${name} <small>${esc(this.layerName(layer))}</small></strong>`;
        bar.innerHTML=L.type==='swimlane'
          ? `<div class="lb-row">${title('Corsie')}`+
            `<label class="lb-item">Diagramma ${seg('kind',[['activity','Attività','Diagramma di attività: i nodi stanno dove li metti, dentro la loro corsia'],['sequence','Sequenza','Diagramma di sequenza: ogni corsia è una linea di vita, i nodi scorrono solo lungo la linea']])}</label>`+
            `<label class="lb-item">Corsie ${seg('orient',[['vertical','↓ Verticali','Corsie in colonna, il flusso va dall\'alto in basso'],['horizontal','→ Orizzontali','Corsie in riga, il flusso va da sinistra a destra (intestazioni ruotate)']])}</label>`+
            `<label class="lb-item">Larghezza ${seg('sizing',[['fixed','Fissa','Ogni corsia ha la sua larghezza: il cursore (o il ridimensionamento dell\'intestazione) cambia solo quella selezionata'],['constant','Costante','Tutte le corsie larghe uguali: il cursore le cambia tutte'],['adaptive','Adattiva','Ogni corsia larga quanto i nodi affiancati che contiene']])}</label>`+
            slider('laneSize')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">Intestazioni ${seg('header',[['start','All\'inizio','Intestazione solo all\'inizio della corsia'],['repeat','Su ogni pagina','Intestazione ripetuta all\'inizio di ogni pagina (in stampa e nell\'esportazione)']])}</label>`+
            (L.kind==='sequence'?'':`<label class="lb-item">Linee ${seg('routing',[['orthogonal','Ortogonali','Frecce orizzontali e verticali, ricalcolate attorno alle forme'],['free','Libere','Frecce come le disegni tu']])}</label>`)+
            sep+op('lane-add','＋ Corsia','Nuova corsia dopo quella selezionata')+op('pool-add','＋ Pool','Raggruppa le corsie selezionate (o tutte quelle libere) in un contenitore')+op('pool-remove','Sciogli pool','Toglie il contenitore: le sue corsie restano')+(L.kind==='sequence'?`<button data-layout-op="lane-detach" title="Stacca l\'intestazione selezionata da quelle accanto (o riattaccala)"><span data-detach-label>⇹ Stacca</span></button>`:'')+
            sep+op('add-node',L.kind==='sequence'?'＋ Attivazione':'＋ Attività',L.kind==='sequence'?'Nuova attivazione in fondo alla linea di vita selezionata':'Nuova attività nella corsia selezionata (collegata al nodo selezionato)')+`<span class="lb-lane" data-lane-of></span></div>`
          : L.type==='orthogonal'
          ? `<div class="lb-row">${title(L.kind==='class'?'Classi UML':'Ortogonale')}`+slider('grid')+slider('minDist')+slider('bendPenalty')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">Incroci ${seg('jumps',[['none','Nessuno','Le linee si incrociano senza segni'],['arc','Ponte','Un archetto dove una linea scavalca l\'altra'],['gap','Interruzione','La linea sotto si interrompe all\'incrocio'],['dot','Giunzione','Le linee che partono dalla stessa forma condividono un tratto; un pallino segna dove si separano']])}</label>`+
            `<label class="lb-item">Porte ${seg('ports',[['sides','Lati','Ogni linea esce dal lato rivolto all\'altra forma'],['flow','Flusso','Ingressi a sinistra, uscite a destra'],['perimeter','Perimetro','Attacchi distribuiti su tutto il contorno']])}</label>`+
            sep+op('compact','⇲ Compatta','Stringe gli spazi vuoti tra le forme, mantenendone ordine e allineamenti')+(L.kind==='class'?op('add-node','＋ Classe','Nuova classe accanto a quella selezionata, associata a lei'):op('add-node','＋ Nodo','Nuova forma accanto a quella selezionata, collegata a lei'))+`</div>`
          : radial
          ? `<div class="lb-row">${title('Radiale')}`+
            `<label class="lb-item">Ampiezza ${seg('span',[[360,'360°','Cerchio completo'],[180,'180°','Semicerchio'],[90,'90°','Quarto di cerchio']])}</label>`+
            `<label class="lb-item">Testo ${seg('text',[['horizontal','Orizzontale','Testo sempre orizzontale'],['radial','A raggiera','Testo ruotato lungo il raggio']])}</label>`+
            slider('radius')+slider('gap')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">Radice <span class="seg" role="group"><button data-layout-op="root-auto" class="${L.root?'':'on'}" aria-pressed="${!L.root}" title="Al centro il nodo con più connessioni">Automatica</button><button data-layout-op="focus" class="${L.root?'on':''}" aria-pressed="${!!L.root}" title="Porta al centro il nodo selezionato e ricalcola gli anelli attorno a lui">◎ Al centro</button></span></label>`+
            slider('rotation')+op('branch-axis','⤒ Ramo sull\'asse','Ruota il diagramma per portare il ramo del nodo selezionato sull\'asse principale')+sep+grow+sep+collapse+`</div>`
          : `<div class="lb-row">${title('Gerarchico')}`+
            `<label class="lb-item">Direzione ${seg('direction',[['TB','↓','Dall\'alto in basso'],['BT','↑','Dal basso in alto'],['LR','→','Da sinistra a destra'],['RL','←','Da destra a sinistra']])}</label>`+
            slider('rankSep')+slider('nodeSep')+`</div>`+
            `<div class="lb-row lb-ops"><label class="lb-item">Allinea ${seg('align',[['left',alignIcon(2),'Genitore a sinistra: i figli partono dal suo bordo sinistro'],['center',alignIcon(7),'Genitore al centro dei suoi figli'],['right',alignIcon(12),'Genitore a destra: i figli finiscono al suo bordo destro']])}</label>`+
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
      if(L.type==='swimlane'){const lane=A.laneOfSelection(layer),sel=A.selectedObjects();dis('lane-add',true);dis('pool-add',Layout.laneList(layer).top.some(x=>x.layoutLane==='lane'));dis('pool-remove',!!A.poolOfSelection(layer));if(L.kind==='sequence'){const ln=lane&&lane.layoutLane==='lane'?lane:null;dis('lane-detach',!!ln);$('[data-detach-label]',bar).textContent=ln?.layoutLaneInset?'⇹ Riattacca':'⇹ Stacca';}
        const node=sel.length===1&&!Layout.isHeader(sel[0])&&sel[0].layoutLaneId&&lane;$('[data-lane-of]',bar).textContent=node?'Corsia: '+String(lane.text||'—').split('\n')[0]:'';return;}
      const cl=$('[data-collapse-label]',bar);if(cl)cl.textContent=n?.layoutCollapsed?'Espandi':'Collassa';
    },
    context(){
      this.layoutBar();
      const bar=$('#object-contextbar');if(!bar)return;const sel=A.selectedObjects();bar.hidden=!this.contextBar||sel.length!==1||!!A.editingId;if(bar.hidden)return;
      const o=sel[0],bb=M.bbox([o],A.find),paper=$('#paper').getBoundingClientRect(),editor=$('.editor').getBoundingClientRect();
      bar.innerHTML=`<button data-context="fill" title="Riempimento">${icon('format_color_fill')}</button><button data-context="stroke" title="Tratto">${icon('straighten')}</button><button data-context="text" title="Testo">${icon('title')}</button><button data-context="link" title="Link">${icon('link')}</button><button data-context="front" title="Primo piano">${icon('layers')}</button><button data-context="more" title="Altri comandi">${icon('more_horiz')}</button>`;
      bar.style.left=Math.max(16,Math.min(editor.width-240,paper.left-editor.left+(bb.x+bb.w/2)*A.zoom-110))+'px';bar.style.top=Math.max(12,paper.top-editor.top+bb.y*A.zoom-48)+'px';bar.onclick=e=>{switch(e.target.closest('[data-context]')?.dataset.context){case'fill':case'stroke':case'link':{const k=e.target.closest('[data-context]').dataset.context,id=k==='link'?'action':k;extraPanes.add(o.id+':'+id);this.inspector();paneMap.get(id)?.classList.remove('collapsed');break;}case'text':A.beginTextEdit(o);break;case'front':A.arrange('front');break;case'more':this.panel('commands');break;}};
    }
  };
})();
