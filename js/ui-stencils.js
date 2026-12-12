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

/* Segmento — the stencils: the library of shapes, the palette of a Script, dropping on the drawing.
 * In js/ui.js until phase C6 of the refactoring split it (docs/ANALISI_REFACTORING.md §10). What it takes from js/ui.js
 * comes from UI.kit; js/ui.js reaches the functions below through small forwarding functions of the same name. */
(function () {
  const M = window.Model, R = window.Render, I = window.Icons, App = window.App;
  const { $, esc, prefs, savePrefs, tr } = UI.kit;

  /* =================== stencils =================== */
  const S = (shape, w, h, extra = {}) => Object.assign({ shape, w, h }, extra);
  const STENCILS = [
    { name: 'Basic', items: [
      ['Rectangle', S('Rectangle', 100, 70)], ['Rounded Rectangle', S('Rectangle', 100, 70, { radius: 10 })], ['Circle', S('Circle', 80, 80)],
      ['Ellipse', S('Circle', 110, 70)], ['Diamond', S('Diamond', 90, 90)], ['Triangle', S('Triangle', 90, 78)], ['Right Triangle', S('RightTriangle', 80, 80)],
      ['Pentagon', S('Pentagon', 84, 80)], ['Hexagon', S('Hexagon', 96, 80)], ['Octagon', S('Octagon', 84, 84)], ['Star', S('Star', 90, 86)], ['Cross', S('Cross', 80, 80)],
      ['Parallelogram', S('Parallelogram', 110, 64)], ['Trapezoid', S('Trapezoid', 110, 64)], ['Cylinder', S('Cylinder', 72, 90)], ['Cloud', S('Cloud', 120, 80)],
      ['Arrow', S('Arrow', 110, 56)], ['Double Arrow', S('DoubleArrow', 120, 56)],
    ] },
    { name: 'Flowchart', items: [
      ['Process', S('Rectangle', 110, 60, { text: 'Process' })], ['Decision', S('Diamond', 110, 80, { text: 'Decision?' })], ['Terminator', S('Terminator', 110, 44, { shape: 'Rectangle', radius: 22, text: 'Start' })],
      ['Data', S('Parallelogram', 120, 56, { text: 'Data' })], ['Document', S('Document', 100, 70, { text: 'Document' })], ['Database', S('Cylinder', 80, 90, { text: 'Database' })],
      ['Connector', S('Circle', 36, 36)], ['Manual Operation', S('Trapezoid', 110, 56, { flipV: true, text: 'Manual' })], ['Off-page', S('Pentagon', 60, 60, { flipV: true })],
    ] },
    { name: 'Annotations', items: [
      ['Sticky Note', S('Note', 120, 100, { fill: { type: 'solid', color: '#fff4a3', color2: '#ffe066', angle: 90 }, stroke: { type: 'single', color: '#d6b400', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Note', textAlign: 'left', vAlign: 'top', shadow: { type: 'drop', color: '#000000', opacity: .25, blur: 5, distance: 3, angle: 270, spread: 0 } })],
      ['Callout', S('Callout', 130, 80, { fill: { type: 'solid', color: '#eaf3ff', color2: '#cfe2ff', angle: 90 }, stroke: { type: 'single', color: '#4a86d0', width: 1, pattern: 'solid', join: 'round', cap: 'round' }, text: 'Callout', vAlign: 'top' })],
      ['Label', S('Rectangle', 80, 20, { isText: true, fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Label' })],
      ['Title', S('Rectangle', 160, 34, { isText: true, fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Title', font: { family: 'Helvetica Neue', size: 24, color: '#000000', bold: true, italic: false } })],
      ['Highlight', S('Rectangle', 140, 60, { fill: { type: 'solid', color: '#fff3b0', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } })],
      ['Group Frame', S('Rectangle', 220, 160, { fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#8a8a8a', width: 1, pattern: 'dash', join: 'miter', cap: 'butt' }, radius: 8, text: 'Group', vAlign: 'top', textAlign: 'left', font: { family: 'Helvetica', size: 11, color: '#6b6b6b', bold: true, italic: false } })],
    ] },
    { name: 'Wireframe', items: [
      ['Button', S('Rectangle', 96, 30, { radius: 6, fill: { type: 'solid', color: '#007aff', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Button', font: { family: 'Helvetica Neue', size: 13, color: '#ffffff', bold: false, italic: false } })],
      ['Text Field', S('Rectangle', 180, 28, { radius: 4, stroke: { type: 'single', color: '#b8b8b8', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Placeholder', textAlign: 'left', font: { family: 'Helvetica Neue', size: 13, color: '#a0a0a0', bold: false, italic: false } })],
      ['Window', [
        S('Rectangle', 300, 200, { radius: 8, stroke: { type: 'single', color: '#b8b8b8', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, shadow: { type: 'drop', color: '#000000', opacity: .2, blur: 10, distance: 4, angle: 270, spread: 0 } }),
        S('Rectangle', 300, 28, { y: 0, radius: 0, fill: { type: 'solid', color: '#ececec', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
        S('Circle', 11, 11, { x: 10, y: 9, fill: { type: 'solid', color: '#ff5f57', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
        S('Circle', 11, 11, { x: 27, y: 9, fill: { type: 'solid', color: '#febc2e', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
        S('Circle', 11, 11, { x: 44, y: 9, fill: { type: 'solid', color: '#28c840', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
      ]],
      ['Image Placeholder', [
        S('Rectangle', 140, 100, { fill: { type: 'solid', color: '#f0f0f0', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#b0b0b0', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
        S('Triangle', 60, 40, { x: 40, y: 45, fill: { type: 'solid', color: '#c8c8c8', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
        S('Circle', 16, 16, { x: 100, y: 18, fill: { type: 'solid', color: '#c8c8c8', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }),
      ]],
      ['Checkbox', [S('Rectangle', 14, 14, { radius: 3, stroke: { type: 'single', color: '#8a8a8a', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } }), S('Rectangle', 80, 16, { x: 20, y: -1, isText: true, fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Option', font: { family: 'Helvetica Neue', size: 13, color: '#000000', bold: false, italic: false } })]],
    ] },
    { name: 'Software', items: [
      ['Class', [
        S('Rectangle', 140, 110, {}),
        S('Rectangle', 140, 26, { text: 'ClassName', fill: { type: 'solid', color: '#e8eef7', color2: '#fff', angle: 90 }, font: { family: 'Helvetica', size: 12, color: '#000000', bold: true, italic: false } }),
        S('Rectangle', 140, 42, { y: 26, text: '- attribute: Type', textAlign: 'left', vAlign: 'top' }),
        S('Rectangle', 140, 42, { y: 68, text: '+ operation()', textAlign: 'left', vAlign: 'top' }),
      ]],
      ['Actor', [S('Circle', 20, 20, { x: 10 }), S('Rectangle', 40, 20, { y: 46, isText: true, fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 }, stroke: { type: 'none', color: '#000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, text: 'Actor', textAlign: 'center' }), S('Custom', 40, 26, { y: 20, closed: false, points: [[.5, 0], [.5, .6], [0, 1], [.5, .6], [1, 1], [.5, .6], [.5, .25], [0, .3], [.5, .25], [1, .3]], fill: { type: 'none', color: '#fff', color2: '#fff', angle: 90 } })]],
      ['Use Case', S('Circle', 130, 60, { text: 'Use Case' })],
      ['Component', S('Rectangle', 130, 70, { text: '«component»\nName', radius: 2 })],
      ['Server', S('Rectangle', 60, 90, { radius: 4, fill: { type: 'linear', color: '#f2f2f2', color2: '#cfcfcf', angle: 90 }, text: 'Server', vAlign: 'bottom' })],
      ['Database', S('Cylinder', 80, 90, { fill: { type: 'linear', color: '#eaf3ff', color2: '#b9d3f2', angle: 90 }, text: 'DB' })],
    ] },
    // shapes drawn by a script (js/computed.js): computedPreset names the preset, stencilObjects builds the recipe
    { name: 'Computed', items: [
      ['Pie Chart', S('Computed', 260, 200, { computedPreset: 'pie' })],
      ['Donut Chart', S('Computed', 260, 200, { computedPreset: 'pie', computedProps: { inner: 0.55 } })],
      ['Bar Chart', S('Computed', 300, 200, { computedPreset: 'bars' })],
      ['Line Chart', S('Computed', 300, 200, { computedPreset: 'lines' })],
      ['Scatter Plot', S('Computed', 280, 220, { computedPreset: 'scatter' })],
      ['Function Plot', S('Computed', 300, 200, { computedPreset: 'function' })],
      ['Polygon', S('Computed', 160, 160, { computedPreset: 'polygon' })],
      ['Custom Script', S('Computed', 200, 200, { computedPreset: 'custom' })],
    ] },
  ];

  function stencilObjects(spec) {
    const parts = Array.isArray(spec) ? spec : [spec];
    return parts.map(p => {
      const st = p.isText ? M.defaultTextStyle() : M.defaultShapeStyle();
      const o = Object.assign({ id: M.uid(), type: 'shape', x: 0, y: 0, text: '', rotation: 0 }, st, M.clone(p));
      if (o.text) o.text = M.stencilText(o.text);
      if (p.font) o.font = Object.assign(M.defaultShapeStyle().font, p.font);
      if (o.shape === 'Terminator') o.shape = 'Rectangle';
      if (o.computedPreset) { if (window.Computed) Object.assign(o, Computed.create(o.computedPreset, o.computedProps)); delete o.computedPreset; delete o.computedProps; }
      return o;
    });
  }
  function buildStencils() {
    const sb = $('#stencil-browser');
    const openSet = new Set(prefs.openStencils || ['Basic', 'Flowchart']);
    const render = (q = '') => {
      sb.innerHTML = `<div class="stencil-top"><div class="sb-search wide">${I.search}<input type="search" placeholder="${esc(tr('stencil.search'))}" id="stencil-search" value="${esc(q)}"></div></div>` +
        scriptPalette(q) + profilePalette(q, openSet) + STENCILS.map(sec => {
          const items = sec.items.filter(([n]) => !q || M.stencilName(n).toLowerCase().includes(q.toLowerCase()) || n.toLowerCase().includes(q.toLowerCase()));
          if (!items.length) return '';
          const open = q || openSet.has(sec.name);
          return `<div class="stencil-sec${open ? ' open' : ''}" data-sec="${sec.name}"><header><span class="disc">▸</span><span class="st-folder">${I.tabStencils}</span>${esc(M.stencilSection(sec.name))}<span class="muted">${items.length}</span></header>
          <div class="stencil-grid">${items.map(([n, spec]) => {
            const objs = stencilObjects(spec);
            const bb = M.bbox(objs, () => null);
            const pad = 6;
            return `<div class="stencil-tile" draggable="true" data-sec="${sec.name}" data-name="${esc(n)}" title="${esc(M.stencilName(n))}"><svg viewBox="${bb.x - pad} ${bb.y - pad} ${bb.w + pad * 2} ${bb.h + pad * 2}" width="54" height="40">${objs.map(o => R.shapeSVG(o, { pfx: 'st' })).join('')}</svg><span>${esc(M.stencilName(n))}</span></div>`;
          }).join('')}</div></div>`;
        }).join('');
      const inp = $('#stencil-search');
      inp.addEventListener('input', () => { const pos = inp.selectionStart; render(inp.value); const ni = $('#stencil-search'); ni.focus(); ni.setSelectionRange(pos, pos); });
    };
    render();
    sb._render = () => render($('#stencil-search')?.value || ''); // again on a language change
    sb.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-profile-remove]');
      if (rm) { e.stopPropagation(); const id = rm.dataset.profileRemove; if (confirm(tr('plib.removeConfirm', { name: rm.dataset.label }))) window.ProfileLib?.remove(id); return; }
      const im = e.target.closest('[data-profile-import]');
      if (im) { e.stopPropagation(); importProfile(); return; }
      const h = e.target.closest('.stencil-sec > header');
      if (h) { const s = h.parentElement; s.classList.toggle('open'); s.classList.contains('open') ? openSet.add(s.dataset.sec) : openSet.delete(s.dataset.sec); prefs.openStencils = [...openSet]; savePrefs(); return; }
    });
    sb.addEventListener('dblclick', (e) => {
      const t = e.target.closest('.stencil-tile'); if (!t) return;
      const sc = $('#scroller').getBoundingClientRect();
      if (t.dataset.sec === SCRIPT_SEC) { dropScriptNode(t.dataset.name, null); return; }
      if (t.dataset.sec === PROFILE_SEC) { dropProfile(t.dataset.name, App.toPage({ clientX: sc.left + sc.width / 2 - 120, clientY: sc.top + sc.height / 2 - 100 })); return; }
      dropStencil(t.dataset.sec, t.dataset.name, App.toPage({ clientX: sc.left + sc.width / 2, clientY: sc.top + sc.height / 2 }));
    });
    sb.addEventListener('dragstart', (e) => {
      const t = e.target.closest('.stencil-tile'); if (!t) return;
      if (e.target.closest('[data-profile-remove]')) { e.preventDefault(); return; }
      e.dataTransfer.setData('application/x-omniclone-stencil', JSON.stringify({ sec: t.dataset.sec, name: t.dataset.name }));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }
  // The palette of a Script (docs/ANALISI_PROFILO_DOMINIO.md §7): the concrete node types of the profile of the Script
  // that is selected or being edited, first in the Stencil, each with the shape of its type. A double click adds one to
  // that Script (beside its nodes, or where it is dropped); the layout then places it.
  const SCRIPT_SEC = '__script';
  // The library of profiles (phase 6): a Script for every profile included or saved by the user, and «Custom profile»,
  // which starts from the commented starter profile in the profile editor. The user's profiles can be removed here;
  // «Import…» in the header adds an .ocprofile file.
  const PROFILE_SEC = '__profiles', CUSTOM_PROFILE = '__custom';
  const PROFILE_ICON = `<svg viewBox="0 0 54 40" width="54" height="40"><g fill="#eef3fb" stroke="#5b7bb0" stroke-width="1.2"><rect x="19" y="3" width="16" height="10" rx="2"/><rect x="4" y="27" width="16" height="10" rx="2"/><rect x="34" y="27" width="16" height="10" rx="2"/></g><path d="M27 13 L12 27 M27 13 L42 27" stroke="#5b7bb0" stroke-width="1.2" fill="none"/></svg>`;
  const CUSTOM_ICON = `<svg viewBox="0 0 54 40" width="54" height="40"><rect x="9" y="4" width="36" height="32" rx="3" fill="#fff" stroke="#8a8a8a"/><path d="M15 12h18M15 18h24M15 24h14M15 30h20" stroke="#5b7bb0" stroke-width="1.6"/></svg>`;
  function profilePalette(q, openSet) {
    if (!window.ProfileLib) return '';
    const ql = q.toLowerCase(), match = (s) => !q || String(s || '').toLowerCase().includes(ql);
    const items = ProfileLib.list().filter(e => e.id && (match(e.name) || match(e.id))).map(e => ({ key: e.id, label: e.name || e.id, icon: PROFILE_ICON, user: !e.builtin }));
    const custom = tr('plib.custom');
    if (match(custom) || match('script')) items.push({ key: CUSTOM_PROFILE, label: custom, icon: CUSTOM_ICON });
    if (!items.length) return '';
    const open = q || openSet.has(PROFILE_SEC);
    return `<div class="stencil-sec profile-lib${open ? ' open' : ''}" data-sec="${PROFILE_SEC}"><header><span class="disc">▸</span><span class="st-folder">${I.tabStencils}</span>${esc(tr('plib.section'))}<span class="muted">${items.length}</span><button class="plib-import" data-profile-import title="${esc(tr('plib.importTitle'))}">${esc(tr('plib.import'))}</button></header>
      <div class="stencil-grid">${items.map(it => `<div class="stencil-tile${it.user ? ' user' : ''}" draggable="true" data-sec="${PROFILE_SEC}" data-name="${esc(it.key)}" title="${esc(it.label)}">${it.icon}<span>${esc(it.label)}</span>${it.user ? `<button class="plib-remove" data-profile-remove="${esc(it.key)}" data-label="${esc(it.label)}" title="${esc(tr('plib.remove'))}">×</button>` : ''}</div>`).join('')}</div></div>`;
  }
  // A new Script with a profile of the library (or the starter one, in the editor).
  async function dropProfile(key, p) {
    if (!App.writableLayer()) return;
    try { await Profile.load(); } catch (e) { (App.toast || alert)(e.message); return; }
    const custom = key === CUSTOM_PROFILE, e = custom ? null : ProfileLib.find(key);
    if (!custom && !e) return;
    const gid = App.createDiagram('script', { x: p.x, y: p.y, source: custom ? Profile.template() : e.source });
    if (gid && custom && window.ProfileUI) ProfileUI.open(gid);
  }
  // «Import…»: an .ocprofile file into the library.
  async function importProfile() {
    const file = await ProfileLib.pick(); if (!file) return;
    const r = await ProfileLib.readFile(file);
    if (!r.ok) { (App.toast || alert)(r.message); return; }
    const s = await ProfileLib.save(r.source); (App.toast || alert)(s.message);
  }
  window.SegmentoStencil = Object.assign(window.SegmentoStencil || {}, { dropProfile, importProfile });
  let paletteKey = '';
  function scriptPalette(q) {
    const h = App.paletteScript && App.paletteScript(), P = h && App.scriptP(h);
    paletteKey = P ? h.id + '|' + h.layout.profile.source.length + '|' + I18n.lang + '|' + App.scriptTheme(h, P) : '';
    if (!P) return '';
    const items = P.concrete.map(t => P.nodes[t]).filter(T => !q || Profile.typeLabel(T).toLowerCase().includes(q.toLowerCase()) || T.name.toLowerCase().includes(q.toLowerCase()));
    if (!items.length) return '';
    return `<div class="stencil-sec open script-palette" data-sec="${SCRIPT_SEC}"><header><span class="disc">▸</span><span class="st-folder">${I.tabStencils}</span>${esc(tr('stencil.scriptTypes', { name: Profile.text(P.name) }))}<span class="muted">${items.length}</span></header>
      <div class="stencil-grid">${items.map(T => {
        const look = Profile.look(P, App.scriptTheme(h, P), 'node', T.name), o = Object.assign({ id: 'pal-' + T.name, type: 'shape', x: 0, y: 0, rotation: 0 }, M.defaultShapeStyle(), { w: look.size?.w || 120, h: look.size?.h || 60, text: Profile.typeLabel(T) });
        for (const k of ['shape', 'radius', 'fill', 'stroke', 'width', 'pattern']) if (look[k] !== undefined && (k !== 'shape' || M.SHAPE_NAMES.includes(look[k]))) App.styleSet(o, k, ['fill', 'stroke'].includes(k) ? App.themeColor(look[k]) : look[k]);
        return `<div class="stencil-tile" draggable="true" data-sec="${SCRIPT_SEC}" data-name="${esc(T.name)}" title="${esc(Profile.typeLabel(T))}"><svg viewBox="-6 -6 ${o.w + 12} ${o.h + 12}" width="54" height="40">${R.shapeSVG({ ...o, text: '' }, { pfx: 'st' })}</svg><span>${esc(Profile.typeLabel(T))}</span></div>`;
      }).join('')}</div></div>`;
  }
  // The palette follows the Script being worked on.
  function refreshScriptPalette() {
    const h = App.paletteScript && App.paletteScript(), P = h && App.scriptP(h);
    const key = P ? h.id + '|' + h.layout.profile.source.length + '|' + I18n.lang + '|' + App.scriptTheme(h, P) : '';
    if (key !== paletteKey) $('#stencil-browser')?._render?.();
  }
  function dropScriptNode(type, p) {
    const h = App.paletteScript(); if (!h) return;
    if (!p) { // beside the nodes of the Script
      const nodes = h.objects.filter(o => o.type !== 'line' && !o.layoutLane), b = nodes.length ? M.bbox(nodes, App.find.bind(App)) : null;
      p = b ? { x: b.x + b.w + 90, y: b.y + 30 } : { x: 200, y: 200 };
    }
    App.scriptAddNode(h, type, p);
  }
  function dropStencil(sec, name, p) {
    if (sec === SCRIPT_SEC) { dropScriptNode(name, p); return; }
    if (sec === PROFILE_SEC) { dropProfile(name, p); return; }
    if (!App.writableLayer()) return;
    const spec = STENCILS.find(s => s.name === sec).items.find(([n]) => n === name)[1];
    const objs = stencilObjects(spec);
    const bb = M.bbox(objs, () => null);
    App.checkpoint();
    objs.forEach(o => { o.x += p.x - bb.x - bb.w / 2; o.y += p.y - bb.y - bb.h / 2; App.addObject(o); });
    App.selection = objs.map(o => o.id);
    if(window.ModernUI?.ready){ModernUI.resetSelectionView();ModernUI.stencilSelection={sec,name};}
    App.changed();
    // a custom script starts in the script editor
    if (objs.length === 1 && objs[0].computed && !objs[0].computed.preset && window.ScriptEditor) ScriptEditor.open(objs[0]);
  }
  function canvasDropEvents() {
    const sc = $('#scroller');
    sc.addEventListener('dragover', (e) => {
      if ([...e.dataTransfer.types].some(t => t.startsWith('application/x-omniclone') || t === 'Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
      const g = document.elementsFromPoint(e.clientX, e.clientY).map(el => el.closest && el.closest('#content .obj')).find(Boolean);
      const id = g && [...e.dataTransfer.types].includes('application/x-omniclone-style') ? g.dataset.id : null;
      if (id !== App.hoverTarget) { App.hoverTarget = id; App.renderOverlay(); }
    });
    sc.addEventListener('dragleave', () => { if (App.hoverTarget) { App.hoverTarget = null; App.renderOverlay(); } });
    sc.addEventListener('drop', (e) => {
      e.preventDefault();
      App.hoverTarget = null;
      const p = App.toPage(e);
      const st = e.dataTransfer.getData('application/x-omniclone-stencil');
      if (st) { const { sec, name } = JSON.parse(st); dropStencil(sec, name, p); return; }
      const sg = e.dataTransfer.getData('application/x-omniclone-sagoma');
      if (sg) { window.ShapeLib?.insert(sg, p); return; }
      const sty = e.dataTransfer.getData('application/x-omniclone-style');
      if (sty) {
        const { keys, style } = JSON.parse(sty);
        const g = document.elementsFromPoint(e.clientX, e.clientY).map(el => el.closest && el.closest('#content .obj')).find(Boolean);
        const o = g && App.find(g.dataset.id);
        if (o && !App.isLocked(o)) { App.checkpoint(); App.applyStyle(o, style, keys); App.changed(); }
        else App.renderOverlay();
        return;
      }
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) {
        const rd = new FileReader();
        rd.onload = () => {
          const img = new Image();
          img.onload = () => {
            if (!App.writableLayer()) return;
            App.checkpoint();
            const w = Math.min(img.naturalWidth, 400), h = w * img.naturalHeight / img.naturalWidth;
            const o = App.makeShape(p.x - w / 2, p.y - h / 2, w, h, 'shape', { image: { src: rd.result, nw: img.naturalWidth, nh: img.naturalHeight, placement: 'stretch', opacity: 1, scale: 1 } });
            o.stroke.type = 'none';
            App.addObject(o); App.selection = [o.id]; App.changed();
          };
          img.src = rd.result;
        };
        rd.readAsDataURL(file);
      }
    });
  }

  Object.assign(UI.kit.impl, { stencilObjects, buildStencils, refreshScriptPalette, dropStencil, canvasDropEvents });
  Object.assign(UI.parts, { STENCILS });
})();
