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

/* Segmento — the Object tool (js/tools/tools.js): a complex object (a diagram with an automatic layout) where the click
 * is. Two buttons use it: Object lists the diagrams, Model the metamodels (App.objectKind 'script'). */
(function () {
  'use strict';
  const A = App, $ = (s) => document.querySelector(s), esc = Render.esc, tr = I18n.t;
  const model = () => App.objectKind === 'script';
  // The diagrams to choose from, next to the button; a second click closes the list.
  function flyout(btn,ui){
    const old=$('#object-flyout');if(old){old.remove();return;}
    const r=btn.getBoundingClientRect();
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
    f.onclick=e=>{const b=e.target.closest('[data-object-kind]');if(!b)return;A.objectKind=b.dataset.objectKind;f.remove();ui.resetSelectionView();A.setTool('object');ui.refresh();};
    document.body.append(f);
    const away=e=>{if(!f.isConnected){document.removeEventListener('pointerdown',away,true);return;}if(!f.contains(e.target)&&!e.target.closest('[data-rail-object]')){f.remove();document.removeEventListener('pointerdown',away,true);}};
    document.addEventListener('pointerdown',away,true);
  }

  Tools.define('object', {
    palette: false, drag: 'create', deselects: true, chooser: () => model() ? 'meta' : null,
    rail: [
      { order: 70, icon: 'schema', attr: 'data-rail-object', text: 'rail.object', popup: true, active: () => !model(), press(button, choose, ui) { flyout(button, ui); } },
      // the tool is on with the last choice, and the list of what it inserts opens next to the button
      { order: 80, svg: () => Icons.model, attr: 'data-rail-model', text: 'rail.model', popup: true, active: model,
        press(button, choose) { App.objectKind = 'script'; choose(); window.Chooser?.flyout('meta', button); } },
    ],
    down(p, e, I, K) {
      if (model() && window.Chooser) Chooser.placeMetamodel(K.snapPt(p)); else App.createDiagram(App.objectKind || 'hierarchical', K.snapPt(p));
      App.toolDone();
    },
  });
})();
