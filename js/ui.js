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

/* Window chrome: toolbar, menu bar, sidebar, inspectors, stencil browser, style tray. */
(function () {
  const M = window.Model, R = window.Render, I = window.Icons, App = window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = R.esc;
  const fmt = (v) => (Math.round(v * 100) / 100).toString();
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('omniclone.prefs')) || {}; } catch (e) { return {}; } })();
  const savePrefs = () => { try { localStorage.setItem('omniclone.prefs', JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
  const tr = I18n.t, tx = I18n.text, ta = I18n.attr;
  // A menu item's label: a key of js/locales (or a function returning one), otherwise shown as it is.
  const menuLabel = (it) => { const l = typeof it === 'string' ? it : typeof it.label === 'function' ? it.label() : (it.label ?? it.header); return (I18n.has(l) ? tr(l) : l) + (typeof it !== 'string' && it.suffix?.() ? ' ' + it.suffix() : ''); };

  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  const setPath = (o, p, v) => {
    const ks = p.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = {}; a = a[ks[i]]; }
    a[ks[ks.length - 1]] = v;
  };

  /* =================== generic popup menu =================== */
  let openMenu = null;
  function closeMenus() {
    $$('.popup-menu').forEach(m => m.remove());
    $$('.menubar .mb-item.open').forEach(m => m.classList.remove('open'));
    openMenu = null;
  }
  function popupMenu(items, x, y, opts = {}) {
    if (!opts.keep) closeMenus();
    const m = document.createElement('div');
    m.className = 'popup-menu';
    items.forEach(it => {
      if (it && it.appOnly && !window.native) return;
      if (it === '-') { m.insertAdjacentHTML('beforeend', '<div class="pm-sep"></div>'); return; }
      if (it.header) { m.insertAdjacentHTML('beforeend', `<div class="pm-header">${esc(menuLabel(it.header))}</div>`); return; }
      const el = document.createElement('div');
      const disabled = typeof it.enabled === 'function' ? !it.enabled() : it.enabled === false;
      const checked = typeof it.checked === 'function' ? it.checked() : it.checked;
      el.className = 'pm-item' + (disabled ? ' disabled' : '') + (it.sub ? ' has-sub' : '');
      el.innerHTML = `<span class="pm-check">${checked ? '✓' : ''}</span><span class="pm-label">${esc(menuLabel(it))}</span><span class="pm-sc">${it.sc ? scLabel(shortcutOf(it)) : it.sub ? '›' : ''}</span>`;
      if (it.sub) {
        el.addEventListener('mouseenter', () => {
          $$('.popup-menu.sub').forEach(s => { if (+s.dataset.depth > (opts.depth || 0)) s.remove(); });
          const r = el.getBoundingClientRect();
          const sm = popupMenu(it.sub, r.right - 4, r.top - 5, { keep: true, depth: (opts.depth || 0) + 1 });
          sm.classList.add('sub'); sm.dataset.depth = (opts.depth || 0) + 1;
        });
      } else {
        el.addEventListener('mouseenter', () => $$('.popup-menu.sub').forEach(s => { if (+s.dataset.depth > (opts.depth || 0)) s.remove(); }));
      }
      if (!disabled && it.action) el.addEventListener('click', (e) => { e.stopPropagation(); closeMenus(); if (it.id) Commands.run(it.id); else it.action(); });
      m.appendChild(el);
    });
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
    m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
    return m;
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.popup-menu, .menubar')) closeMenus(); });

  /* =================== shortcuts =================== */
  const KEYSYM = { cmd: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃' };
  function scLabel(sc) {
    const parts = sc.split('+');
    const key = parts.pop();
    const order = ['ctrl', 'alt', 'shift', 'cmd'];
    const mods = order.filter(m => parts.includes(m)).map(m => KEYSYM[m]).join('');
    const names = { backspace: '⌫', '=': '+', left: '←', right: '→', up: '↑', down: '↓', enter: '↩', esc: '⎋' };
    return I18n.keys(mods + (names[key] || key.toUpperCase()));
  }
  function eventCombo(e) {
    let k = e.code || '';
    if (!k) k = { ' ': 'space' }[e.key] || String(e.key || '').toLowerCase(); // on-screen keyboards and remote desktops send no code
    else if (k.startsWith('Key')) k = k.slice(3).toLowerCase();
    else if (k.startsWith('Digit')) k = k.slice(5);
    else k = { Equal: '=', Minus: '-', Quote: "'", Semicolon: ';', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', Backspace: 'backspace', F2: 'f2', F3: 'f3', F4: 'f4' }[k] || k.toLowerCase();
    const mods = [];
    if (e.metaKey || e.ctrlKey) mods.push('cmd');
    if (e.shiftKey) mods.push('shift');
    if (e.altKey) mods.push('alt');
    return [...mods, k].join('+');
  }
  // Shortcut shown and accepted: in a browser some items use another key, because the browser takes theirs first.
  const shortcutOf = (it) => { const d = (!window.native && it.scWeb) || it.sc; return window.Keymap ? Keymap.combo('menu:' + it.label, d) : d; }; // the user's keys first (Settings ▸ Keyboard)
  const normalize = (sc) => { const p = sc.split('+'); const k = p.pop(); return [...['cmd', 'shift', 'alt'].filter(m => p.includes(m)), k].join('+'); };

  /* =================== menu bar =================== */
  const has = () => App.selection.length > 0;
  const fontToggle = (k) => () => applyAll(`font.${k}`, !App.targets()[0].font?.[k]);
  const MENUS = [
    { label: 'menu.segmento', bold: true, items: [
      { label: 'menu.segmento.aboutSegmento', action: () => about() },
      { label: 'menu.segmento.checkUpdates', action: () => window.Updater?.checkNow() },
      { label: 'menu.segmento.settings', sc: 'cmd+,', action: () => window.Settings?.open() },
      '-',
      { label: 'menu.segmento.keyboardShortcuts', action: () => showShortcuts() },
      '-',
      { label: 'menu.segmento.setCurrentAsDefaultSettings', action: () => setAsDefaults() },
      { label: 'menu.segmento.restoreFactoryDefaultSettings', enabled: () => !!App.defaults, action: () => restoreDefaults() },
    ] },
    { label: 'menu.file', items: [
      { label: 'menu.file.new', sc: 'cmd+n', action: () => App.newDocument() },
      { label: 'menu.file.open', sc: 'cmd+o', action: () => App.openFile() },
      { label: 'menu.file.openRecent', role: 'recentDocuments', appOnly: true },
      { label: 'menu.file.openSampleDiagram', action: () => loadSample() },
      '-',
      { label: 'menu.file.close', sc: 'cmd+w', appOnly: true, action: () => (window.native && native.closeWindow ? native.closeWindow() : window.close()) },
      { label: 'menu.file.save', sc: 'cmd+s', action: () => App.saveFile() },
      { label: 'menu.file.saveAs', sc: 'cmd+shift+s', action: () => App.saveFile(true) },
      { label: 'menu.file.rename', enabled: () => !App.filePath, action: () => { const t = prompt(tr('prompt.documentName'), App.doc.title); if (t) { App.doc.title = t; App.changed(); App.syncWindow(); } } },
      '-',
      { label: 'menu.file.export', sc: 'cmd+alt+e', action: () => Exporter.open() },
      { label: 'menu.file.exportSelection', enabled: has, action: () => Exporter.open({ area: 'selection' }) },
      { label: 'menu.file.exportGraffle', action: () => Exporter.open({ format: 'graffle' }) },
      '-',
      { label: 'menu.file.pageSetup', sc: 'cmd+shift+p', enabled: false },
      { label: 'menu.file.print', sc: 'cmd+p', action: () => window.print() },
    ] },
    { label: 'menu.edit', items: [
      { label: 'menu.edit.undo', suffix: () => App.stepName('undo'), sc: 'cmd+z', edit: 'undo', enabled: () => M.History.undo.length > 0, action: () => App.undo() },
      { label: 'menu.edit.redo', suffix: () => App.stepName('redo'), sc: 'cmd+shift+z', edit: 'redo', enabled: () => M.History.redo.length > 0, action: () => App.redo() },
      '-',
      { label: 'menu.edit.cut', sc: 'cmd+x', edit: 'cut', enabled: has, action: () => App.cut() },
      { label: 'menu.edit.copy', sc: 'cmd+c', edit: 'copy', enabled: has, action: () => App.copy() },
      { label: 'menu.edit.paste', sc: 'cmd+v', edit: 'paste', enabled: () => !!App.clipboard, action: () => App.paste() },
      { label: 'menu.edit.duplicate', sc: 'cmd+d', enabled: has, action: () => App.duplicate() },
      { label: 'menu.edit.delete', enabled: has, action: () => App.deleteSelection() },
      '-',
      { label: 'menu.edit.selectAll', sc: 'cmd+a', edit: 'selectAll', action: () => App.selectAll() },
      { label: 'menu.edit.deselectAll', sc: 'cmd+shift+a', action: () => App.select([]) },
      { label: 'menu.edit.select', sub: [
        { label: 'menu.edit.allShapes', action: () => App.select(visibleObjs().filter(o => o.type !== 'line').map(o => o.id)) },
        { label: 'menu.edit.allLines', action: () => App.select(visibleObjs().filter(o => o.type === 'line').map(o => o.id)) },
        { label: 'menu.edit.similarObjects', enabled: has, action: () => selectSimilar() },
        { label: 'menu.edit.connectedObjects', enabled: has, action: () => window.SelectMore?.connected() },
        { label: 'menu.edit.ancestors', enabled: has, action: () => window.SelectMore?.ancestors() },
        { label: 'menu.edit.descendants', enabled: has, action: () => window.SelectMore?.descendants() },
      ] },
    ] },
    { label: 'menu.format', items: [
      { label: 'menu.format.bold', sc: 'cmd+b', action: fontToggle('bold'), checked: () => !!App.targets()[0].font?.bold },
      { label: 'menu.format.italic', sc: 'cmd+i', action: fontToggle('italic'), checked: () => !!App.targets()[0].font?.italic },
      { label: 'menu.format.underline', sc: 'cmd+u', action: fontToggle('underline'), checked: () => !!App.targets()[0].font?.underline },
      { label: 'menu.format.bigger', sc: 'cmd+shift+=', action: () => applyAll('font.size', (App.targets()[0].font?.size || 12) + 1) },
      { label: 'menu.format.smaller', sc: 'cmd+shift+-', action: () => applyAll('font.size', Math.max(4, (App.targets()[0].font?.size || 12) - 1)) },
      '-',
      { label: 'menu.format.text', sub: [
        { label: 'menu.format.alignLeft', action: () => applyAll('textAlign', 'left') },
        { label: 'menu.format.center', action: () => applyAll('textAlign', 'center') },
        { label: 'menu.format.alignRight', action: () => applyAll('textAlign', 'right') },
        { label: 'menu.format.justify', action: () => applyAll('textAlign', 'justify') },
      ] },
      { label: 'menu.format.shape', sub: M.SHAPE_NAMES.map(n => ({ label: () => M.shapeLabel(n), action: () => applyAll('shape', n) })) },
      '-',
      { label: 'menu.format.copyStyle', sc: 'cmd+alt+c', scWeb: 'cmd+shift+alt+c', enabled: has, action: () => { { const o0 = App.selectedObjects()[0]; App.copiedSize = o0 && o0.type !== 'line' ? { w: o0.w, h: o0.h } : null; } App.copiedStyle = App.styleOf(App.selectedObjects()[0]); flash(tr('flash.styleCopied', { keys: I18n.keys(window.native ? '⌥⌘V' : '⌥⇧⌘V') })); App.listeners.forEach(fn => fn({ selection: true })); } },
      { label: 'menu.format.pasteStyle', sc: 'cmd+alt+v', scWeb: 'cmd+shift+alt+v', enabled: () => has() && !!App.copiedStyle, action: () => window.PasteStyle ? PasteStyle.run() : (App.checkpoint(), App.selectedObjects().forEach(o => App.applyStyle(o, App.copiedStyle)), App.changed()) },
    ] },
    { label: 'menu.arrange', items: [
      { label: 'menu.arrange.bringToFront', sc: 'cmd+shift+f', enabled: has, action: () => App.arrange('front') },
      { label: 'menu.arrange.bringForward', sc: 'cmd+alt+f', enabled: has, action: () => App.arrange('forward') },
      { label: 'menu.arrange.sendBackward', sc: 'cmd+alt+b', enabled: has, action: () => App.arrange('backward') },
      { label: 'menu.arrange.sendToBack', sc: 'cmd+shift+b', enabled: has, action: () => App.arrange('back') },
      '-',
      { label: 'menu.arrange.group', sc: 'cmd+shift+g', enabled: () => App.selectedUnits().length > 1, action: () => App.groupSelection() },
      { label: 'menu.arrange.ungroup', sc: 'cmd+shift+u', enabled: () => App.selectedUnits().some(u => M.isGroupId(App.canvas(), u)), action: () => App.ungroupSelection() },
      '-',
      { label: 'menu.arrange.align', sub: [
        { label: 'menu.arrange.leftEdges', action: () => App.align('left') },
        { label: 'menu.arrange.horizontalCenters', action: () => App.align('hcenter') },
        { label: 'menu.arrange.rightEdges', action: () => App.align('right') },
        '-',
        { label: 'menu.arrange.topEdges', action: () => App.align('top') },
        { label: 'menu.arrange.verticalCenters', action: () => App.align('vcenter') },
        { label: 'menu.arrange.bottomEdges', action: () => App.align('bottom') },
        '-',
        { label: 'menu.arrange.distributeHorizontally', action: () => App.align('spreadH') },
        { label: 'menu.arrange.distributeVertically', action: () => App.align('spreadV') },
      ] },
      { label: 'menu.arrange.size', sub: [
        { label: 'menu.arrange.makeSameWidth', action: () => sameSize('w') },
        { label: 'menu.arrange.makeSameHeight', action: () => sameSize('h') },
        { label: 'menu.arrange.sizeToFitText', action: () => { App.checkpoint(); App.selectedObjects().filter(o => o.type !== 'line' && !App.isLocked(o)).forEach(o => App.autosize(o)); App.changed(); } },
      ] },
      '-',
      { label: 'menu.arrange.lock', sc: 'cmd+l', enabled: has, action: () => App.lockSelection(true) },
      { label: 'menu.arrange.unlock', sc: 'cmd+alt+l', enabled: has, action: () => App.lockSelection(false) },
    ] },
    { label: 'menu.canvas', items: [
      { label: 'menu.canvas.newCanvas', action: () => App.addCanvas() },
      { label: 'menu.canvas.duplicateCanvas', action: () => App.duplicateCanvas() },
      { label: 'menu.canvas.deleteCanvas', enabled: () => App.doc.canvases.length > 1, action: () => App.deleteCanvas() },
      '-',
      { label: 'menu.canvas.previousCanvas', sc: 'cmd+alt+up', enabled: () => App.ci > 0, action: () => App.switchCanvas(App.ci - 1) },
      { label: 'menu.canvas.nextCanvas', sc: 'cmd+alt+down', enabled: () => App.ci < App.doc.canvases.length - 1, action: () => App.switchCanvas(App.ci + 1) },
      '-',
      { label: 'menu.canvas.newLayer', action: () => App.addLayer() },
      { label: 'menu.canvas.duplicateLayer', action: () => App.duplicateLayer() },
      { label: 'menu.canvas.deleteLayer', enabled: () => App.canvas().layers.length > 1, action: () => App.deleteLayer() },
      '-',
      { label: 'menu.canvas.sizeToFitObjects', action: () => { const c = App.canvas(); c.mode = 'flexible'; c.minPagesX = 1; c.minPagesY = 1; App.changed(); } },
    ] },
    { label: 'menu.view', items: [
      { label: 'menu.view.zoomIn', sc: 'cmd+=', action: () => App.setZoom(nextZoom(1)) },
      { label: 'menu.view.zoomOut', sc: 'cmd+-', action: () => App.setZoom(nextZoom(-1)) },
      { label: 'menu.view.actualSize', sc: 'cmd+0', action: () => App.setZoom(1) },
      { label: 'menu.view.zoomToFit', sc: 'cmd+alt+0', action: () => App.zoomFit() },
      { label: 'menu.view.zoomToSelection', sc: 'cmd+alt+9', enabled: has, action: () => zoomToSelection() },
      '-',
      { label: 'menu.view.rulers', sc: 'cmd+r', checked: () => App.showRulers, action: () => toggleRulers() },
      { label: 'menu.view.gridLines', sc: "cmd+'", checked: () => App.canvas().grid.show, action: () => { const g = App.canvas().grid; g.show = !g.show; App.changed(); } },
      { label: 'menu.view.snapToGrid', sc: 'cmd+alt+;', checked: () => App.canvas().grid.snap, action: () => { const g = App.canvas().grid; g.snap = !g.snap; App.changed(); } },
      { label: 'menu.view.pageBreaks', checked: () => App.showPageBreaks, action: () => { App.showPageBreaks = !App.showPageBreaks; App.render(); } },
      { label: 'menu.view.smartGuides', sc: 'cmd+;', checked: () => App.smartGuidesOn, action: () => { App.smartGuidesOn = !App.smartGuidesOn; } },
      { label: 'menu.view.magnets', checked: () => App.showMagnets, action: () => { App.showMagnets = !App.showMagnets; App.renderOverlay(); } },
      '-',
      { label: () => App.showSidebar ? 'menu.view.hideSidebar' : 'menu.view.showSidebar', sc: 'cmd+alt+1', action: () => toggleSidebar() },
      { label: 'menu.view.layers', sc: 'cmd+alt+2', action: () => setSidebarTab('layers') },
      { label: 'menu.view.guides', sc: 'cmd+alt+3', action: () => setSidebarTab('guides') },
      { label: 'menu.view.outline', sc: 'cmd+alt+4', action: () => setSidebarTab('outline') },
      { label: 'menu.view.selection', sc: 'cmd+alt+5', action: () => setSidebarTab('selection') },
      '-',
      { label: 'menu.view.enterFullScreen', action: () => document.documentElement.requestFullscreen?.() },
    ] },
    { label: 'menu.inspectors', items: [
      { label: 'menu.inspectors.object', sc: 'cmd+1', action: () => setInspectorTab('object') },
      { label: 'menu.inspectors.properties', sc: 'cmd+2', action: () => setInspectorTab('properties') },
      { label: 'menu.inspectors.canvas', sc: 'cmd+3', action: () => setInspectorTab('canvas') },
      { label: 'menu.inspectors.document', sc: 'cmd+4', action: () => setInspectorTab('document') },
      { label: 'menu.inspectors.stencilBrowser', sc: 'cmd+5', action: () => setInspectorTab('stencils') },
      '-',
      { label: () => App.showInspector ? 'menu.inspectors.hideInspectors' : 'menu.inspectors.showInspectors', sc: 'cmd+shift+i', action: () => toggleInspector() },
      { label: 'menu.inspectors.expandAllInspectors', action: () => { $$('.pane').forEach(p => p.classList.remove('collapsed')); savePanes(); } },
      { label: 'menu.inspectors.collapseAllInspectors', action: () => { $$('.pane').forEach(p => p.classList.add('collapsed')); savePanes(); } },
      '-',
      { header: 'menu.inspectors.workspaces' },
      { label: 'menu.inspectors.sidebar', sc: 'f2', checked: true, action: () => {} },
      { label: 'menu.inspectors.floating', sc: 'f3', enabled: false },
      { label: 'menu.inspectors.palettes', sc: 'f4', enabled: false },
    ] },
    { label: 'menu.window', items: [
      { label: 'menu.window.minimize', enabled: false },
      { label: 'menu.window.zoom', action: () => document.documentElement.requestFullscreen?.() },
      '-',
      { label: () => `${App.doc.title}`, checked: true, action: () => {} },
    ] },
    { label: 'menu.help', items: [
      { label: 'menu.help.keyboardShortcuts', action: () => showShortcuts() },
    ] },
  ];
  // The menu items are the commands of js/commands.js: MENUS is only the menus' layout from now on (phase C2).
  Commands.adoptMenus(MENUS);
  // Their place in the command bar: icon, order from left to right, and whether they are a button (important) or in «More».
  for (const [id, props] of Object.entries({
    'edit.similarObjects': { order: 60, important: true }, 'edit.connectedObjects': { order: 61 },
    'arrange.bringToFront': { icon: 'front', order: 70, important: true }, 'arrange.sendToBack': { icon: 'back', order: 71, important: true },
    'arrange.bringForward': { order: 72, important: false }, 'arrange.sendBackward': { order: 73, important: false },
    'arrange.group': { order: 20, important: true }, 'arrange.ungroup': { order: 21, important: true },
    'edit.duplicateGrid': { icon: 'duplicate' }, 'format.copyStyle': { order: 91, important: false }, 'format.pasteStyle': { order: 92, important: false },
    'arrange.lock': { icon: 'lockClosed', order: 93, important: false }, 'arrange.unlock': { icon: 'lockOpen', order: 94, important: false },
    'edit.delete': { icon: 'trash', order: 999, important: true },
  })) Commands.decorate(id, props);
  // The bar's Duplicate: a copy beside the selection, with the grid of copies open (rows, columns, steps), as after a
  // ⇧⌥ drag; Cancel keeps the one copy. ⌘D (edit.duplicate) stays the quick copy.
  Commands.define('segmento.credits', { label: 'commands.credits', icon: 'info', group: 'segmento', run: () => about() });
  Commands.define('edit.duplicateGrid', { label: 'cb.duplicateGrid', group: 'edit', order: 998, important: true,
    applies: (sel) => sel.length > 0, enabled: () => !!App.writableLayer(), run: () => App.duplicateGrid() });
  // The inspector's generic buttons (data-cmd): commands too. Their code stays in runCmd until phase C6.
  const INSPECTOR_COMMANDS = {
    swapFill: 'fill.swapColors', swapLineEnds: 'line.swapEnds', reverseLine: 'line.reverse', flipH: 'shape.flipH', flipV: 'shape.flipV',
    setImage: 'image.set', removeImage: 'image.remove', setBg: 'canvas.setBackground', removeBg: 'canvas.removeBackground',
    setDefaults: 'style.setDefaults', restoreDefaults: 'style.restoreDefaults', editLabel: 'line.editLabel',
    retractHandles: 'points.retractHandles', fitImage: 'image.fit', panImage: 'image.panToggle', addData: 'data.add', combine: 'shape.combine',
  };
  for (const [name, id] of Object.entries(INSPECTOR_COMMANDS)) Commands.define(id, { group: 'inspector', run: () => runCmd(name) });
  // Mirror a shape: tiles of the command bar, lit while the shape is mirrored.
  for (const [id, key, label] of [['shape.flipH', 'flipH', 'ins.flipHorizontal'], ['shape.flipV', 'flipV', 'ins.flipVertical']]) {
    const shapes = () => App.selectedObjects().filter(o => o.type !== 'line' && !o.isText);
    Commands.decorate(id, { label, icon: key, applies: () => shapes().length > 0 && !App.selectedDiagram?.(), enabled: () => shapes().some(o => !App.isLocked(o)), checked: () => shapes().every(o => !!o[key]) });
  }
  // The rail's modes.
  Commands.define('edit.pointEditor', { label: 'rail.points', icon: 'pointEditor', order: 10, important: true, group: 'edit', applies: () => !!App.pointTarget(), checked: () => !!App.pointEdit, run: () => App.togglePointEdit() });
  Commands.define('view.guideMode', { label: 'rail.guides', icon: 'straighten', group: 'view', run: () => App.toggleGuideMode() });
  const ALL_SHORTCUTS = [];
  (function collect(items) { items.forEach(it => { if (it && it.sc && it.action && !(it.appOnly && !window.native)) { ALL_SHORTCUTS.push(it); window.Keymap?.register('menu:' + it.label, (!window.native && it.scWeb) || it.sc); } if (it && Array.isArray(it.sub)) collect(it.sub); }); })(MENUS.flatMap(m => m.items));

  function buildMenubar() {
    const bar = $('#menubar');
    bar.innerHTML = '<div class="mb-logo">' + I.shape + '</div>' + MENUS.map((m, i) => `<div class="mb-item${m.bold ? ' bold' : ''}" data-i="${i}">${esc(menuLabel(m))}</div>`).join('') +
      '<div class="mb-spacer"></div><div class="mb-clock"></div>';
    const open = (el) => {
      closeMenus();
      el.classList.add('open');
      const r = el.getBoundingClientRect();
      popupMenu(MENUS[+el.dataset.i].items, r.left, r.bottom, { keep: true });
      openMenu = el;
    };
    $$('.mb-item', bar).forEach(el => {
      el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (openMenu === el) closeMenus(); else open(el); });
      el.addEventListener('mouseenter', () => { if (openMenu && openMenu !== el) open(el); });
    });
    const clock = $('.mb-clock', bar);
    const tick = () => { const d = new Date(); clock.textContent = d.toLocaleDateString(I18n.locale, { weekday: 'short', day: 'numeric', month: 'short' }) + '  ' + d.toLocaleTimeString(I18n.locale, { hour: '2-digit', minute: '2-digit' }); };
    tick(); setInterval(tick, 15000);
  }

  function handleShortcut(e) {
    if (window.native?.menuBar) return false; // the Mac's menu bar handles key equivalents
    const combo = normalize(eventCombo(e));
    const custom = (i) => !!window.Keymap && Keymap.custom('menu:' + i.label);
    const it = ALL_SHORTCUTS.find(i => { const s = shortcutOf(i); return (s && normalize(s) === combo) || (!custom(i) && (normalize(i.sc) === combo || (i.scWeb && normalize(i.scWeb) === combo))); });
    if (!it) return false;
    const disabled = typeof it.enabled === 'function' ? !it.enabled() : it.enabled === false;
    if (it.id) Commands.run(it.id); else if (!disabled) it.action();
    return true;
  }

  /* =================== native menu (app) =================== */
  const ACCEL_KEYS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', backspace: 'Backspace', esc: 'Escape', enter: 'Return' };
  function accel(sc) {
    const p = sc.split('+'), key = p.pop();
    const mods = { cmd: 'CmdOrCtrl', shift: 'Shift', alt: 'Alt', ctrl: 'Ctrl' };
    return [...p.map(m => mods[m]), ACCEL_KEYS[key] || key.toUpperCase()].join('+');
  }
  let nativeItems = new Map();
  const isEditable = (el) => !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  function nativeTemplate() {
    let n = 0;
    const reg = new Map();
    const conv = (items) => items.map(it => {
      if (it === '-') return { type: 'separator' };
      if (it.header) return { header: menuLabel(it.header) };
      const id = `m${n++}`;
      if (it.role) return { id, role: it.role, label: menuLabel(it) };
      const label = menuLabel(it);
      let enabled = typeof it.enabled === 'function' ? !!it.enabled() : it.enabled !== false;
      if (it.edit) enabled = true; // text fields need these even when nothing is selected
      const o = { id, label, enabled };
      if (it.edit) o.edit = it.edit;
      if (it.checked !== undefined) o.checked = typeof it.checked === 'function' ? !!it.checked() : !!it.checked;
      if (it.sc && shortcutOf(it)) o.accelerator = accel(shortcutOf(it));
      if (Array.isArray(it.sub)) o.submenu = conv(it.sub); else reg.set(id, it);
      return o;
    });
    const tpl = MENUS.map(m => ({ key: m.label, label: menuLabel(m), submenu: conv(m.items) }));
    nativeItems = reg;
    return tpl;
  }
  let menuTimer = 0, lastMenu = '';
  function syncNativeMenu() {
    if (!window.native?.menuBar) return;
    clearTimeout(menuTimer);
    menuTimer = setTimeout(() => {
      const tpl = nativeTemplate(), json = JSON.stringify(tpl);
      if (json !== lastMenu) { lastMenu = json; native.setMenu(tpl); }
    }, 120);
  }
  function onNativeMenu(id) {
    const it = nativeItems.get(id);
    if (!it) return;
    if (it.edit && isEditable(document.activeElement)) { native.editCommand(it.edit); return; }
    if (window.ScriptEditor?.isOpen() || window.ProfileUI?.isOpen()) return; // the script and profile editors cover the drawing: its commands wait
    const disabled = typeof it.enabled === 'function' ? !it.enabled() : it.enabled === false;
    if (it.id) Commands.run(it.id); else if (!disabled && it.action) it.action();
  }

  /* =================== toolbar =================== */
  function buildToolbar() {
    const tb = $('#toolbar');
    tb.innerHTML = `
      <div class="traffic"><span class="tl red"></span><span class="tl yellow"></span><span class="tl green"></span></div>
      <button class="tb-btn" id="tb-sidebar" title="${I18n.keys('Hide/Show Sidebar (⌥⌘1)')}">${I.sidebar}</button>
      <div class="doc-title"><span class="doc-icon"></span><div><div class="doc-name"></div><div class="doc-sub"></div></div></div>
      <div class="tb-flex"></div>
      <div class="tb-group center">
        <button class="style-well" id="style-well" title="Style Well — the style of new objects"><span class="sw-preview"></span><span class="sw-caret">${I.chevronDown}</span></button>
        <div class="tool-palette" id="tool-palette"></div>
      </div>
      <div class="tb-flex"></div>
      <div class="tb-group">
        <button class="tb-btn" id="tb-canvas" title="New Canvas">${I.newCanvas}</button>
        <button class="tb-btn" id="tb-layer" title="New Layer">${I.newLayer}</button>
      </div>
      <div class="tb-group">
        <button class="tb-btn" id="tb-front" title="${I18n.keys('Bring to Front (⇧⌘F)')}">${I.front}</button>
        <button class="tb-btn" id="tb-back" title="${I18n.keys('Send to Back (⇧⌘B)')}">${I.back}</button>
      </div>
      <button class="tb-btn" id="tb-export" title="${I18n.keys('Export… (⌥⌘E)')}">${I.share}</button>
      <button class="tb-btn" id="tb-stencils" title="Stencils">${I.stencils}</button>
      <button class="tb-btn" id="tb-inspect" title="${I18n.keys('Hide/Show Inspectors (⇧⌘I)')}">${I.inspect}</button>`;
    const pal = $('#tool-palette');
    const expanded = prefs.paletteExpanded !== false;
    pal.innerHTML = App.TOOLS.map(t => `<button class="tool${t.extra ? ' extra' : ''}" data-tool="${t.id}" title="${t.name}${t.key ? ` (${t.key.toUpperCase()})` : t.hint ? ` (${t.hint})` : ''}">${I[t.icon]}</button>`).join('')
      .replace('<button class="tool extra"', `<button class="palette-toggle" title="Show/Hide more tools">${expanded ? I.chevronLeft : I.chevronRight}</button><button class="tool extra"`);
    pal.classList.toggle('collapsed', !expanded);
    pal.addEventListener('click', (e) => {
      const tg = e.target.closest('.palette-toggle');
      if (tg) {
        pal.classList.toggle('collapsed');
        prefs.paletteExpanded = !pal.classList.contains('collapsed'); savePrefs();
        tg.innerHTML = prefs.paletteExpanded ? I.chevronLeft : I.chevronRight;
        return;
      }
      const b = e.target.closest('.tool');
      if (b && e.detail < 2) App.setTool(b.dataset.tool, false);
    });
    pal.addEventListener('dblclick', (e) => { const b = e.target.closest('.tool'); if (b) App.setTool(b.dataset.tool, true); });
    $('#tb-sidebar').onclick = toggleSidebar;
    $('#tb-inspect').onclick = toggleInspector;
    $('#tb-stencils').onclick = () => { if (!App.showInspector) toggleInspector(); setInspectorTab('stencils'); };
    $('#tb-canvas').onclick = () => App.addCanvas();
    $('#tb-layer').onclick = () => App.addLayer();
    $('#tb-front').onclick = () => App.arrange('front');
    $('#tb-back').onclick = () => App.arrange('back');
    $('#tb-export').onclick = () => Exporter.open();
    $('#style-well').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const kind = App.styleKind();
      popupMenu([
        { header: 'Current Style' },
        { label: kind === 'line' ? 'Line' : kind === 'text' ? 'Text' : 'Shape', checked: true },
        '-',
        { header: 'Favorite Styles' },
        ...FAVORITES[kind].map(f => ({ label: f.name, action: () => { Object.assign(App.styles[kind], M.clone(f.style)); refreshAll(); } })),
        '-',
        { label: 'Reset to Default', action: () => { const d = kind === 'line' ? M.defaultLineStyle() : kind === 'text' ? M.defaultTextStyle() : M.defaultShapeStyle(); Object.assign(App.styles[kind], d); refreshAll(); } },
        { label: 'Use Selection Style', enabled: has, action: () => { Object.assign(App.styles[kind], App.styleOf(App.selectedObjects()[0])); refreshAll(); } },
      ], r.left, r.bottom + 4);
    };
  }
  const FAVORITES = {
    shape: [
      { name: 'Plain', style: { fill: { type: 'solid', color: '#ffffff', color2: '#b8c8dc', angle: 90 }, stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid' }, radius: 0, shadow: { type: 'none', color: '#000000', opacity: .45, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Soft Blue', style: { fill: { type: 'solid', color: '#d7e8fb', color2: '#9cc3f2', angle: 90 }, stroke: { type: 'single', color: '#4a86d0', width: 1, pattern: 'solid' }, radius: 8, shadow: { type: 'none', color: '#000000', opacity: .45, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Sunny Gradient', style: { fill: { type: 'linear', color: '#fff6c7', color2: '#ffd35b', angle: 90 }, stroke: { type: 'single', color: '#b98a00', width: 1, pattern: 'solid' }, radius: 6, shadow: { type: 'drop', color: '#000000', opacity: .3, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Dark', style: { fill: { type: 'solid', color: '#3a3f47', color2: '#22262b', angle: 90 }, stroke: { type: 'none', color: '#000000', width: 1, pattern: 'solid' }, radius: 4, font: { family: 'Helvetica', size: 12, color: '#ffffff', bold: false, italic: false } } },
      { name: 'Dashed Outline', style: { fill: { type: 'none', color: '#ffffff', color2: '#ffffff', angle: 90 }, stroke: { type: 'single', color: '#666666', width: 1, pattern: 'dash' }, radius: 0 } },
    ],
    line: [
      { name: 'Arrow', style: { lineType: 'straight', head: 'filledArrow', tail: 'none', stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid' } } },
      { name: 'Orthogonal Arrow', style: { lineType: 'orthogonal', head: 'filledArrow', tail: 'none', radius: 6 } },
      { name: 'Curved', style: { lineType: 'curved', head: 'openArrow', tail: 'none' } },
      { name: 'Dashed Dependency', style: { lineType: 'straight', head: 'openArrow', tail: 'none', stroke: { type: 'single', color: '#555555', width: 1, pattern: 'dash' } } },
      { name: 'UML Composition', style: { lineType: 'orthogonal', head: 'none', tail: 'filledDiamond' } },
    ],
    text: [
      { name: 'Body', style: { font: { family: 'Helvetica', size: 12, color: '#000000', bold: false, italic: false } } },
      { name: 'Title', style: { font: { family: 'Helvetica Neue', size: 24, color: '#000000', bold: true, italic: false } } },
      { name: 'Caption', style: { font: { family: 'Helvetica', size: 10, color: '#6b6b6b', bold: false, italic: true } } },
    ],
  };

  function refreshToolbar() { if (window.ModernUI?.ready) ModernUI.toolbar(); }

  function toggleSidebar() { if (window.ModernUI?.ready) ModernUI.panel(ModernUI.panelName ? null : 'layers'); }
  function toggleInspector() { if (window.ModernUI?.ready) ModernUI.inspector(); }
  function toggleRulers() { App.showRulers = !App.showRulers; document.body.classList.toggle('no-rulers', !App.showRulers); refreshAreaBar(); setTimeout(() => App.drawRulers(), 0); }

  /* =================== sidebar =================== */
  let sidebarTab = prefs.sidebarTab || 'layers';
  const collapsedGroups = new Set(); // groups are open unless collapsed in this session
  const collapsedCanvases = new Set(prefs.collapsedCanvases || []); // areas are open unless the user collapses them
  const CHEVRON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Layers start expanded; only the user's own collapse button hides their content (selection never does).
  const collapsedLayers = new Set(prefs.collapsedLayers || []);
  let sidebarSearch = '';

  function buildSidebar() {
    const sb = $('#sidebar');
    sb.innerHTML = `
      <div class="sb-tabs">
        <button data-tab="layers"${ta('title','sb.tab.layers')}>${I.sbLayers}</button>
        <button data-tab="guides"${ta('title','sb.tab.guides')}>${I.sbGuides}</button>
        <button data-tab="outline"${ta('title','sb.tab.outline')}>${I.sbOutline}</button>
        <button data-tab="selection"${ta('title','sb.tab.selection')}>${I.sbSelection}</button>
      </div>
      <div class="sb-body" id="sb-body"></div>
      <div class="sb-footer">
        <button class="sb-foot-btn" id="sb-add"${ta('title','common.add')}>${I.plus}</button>
        <button class="sb-foot-btn" id="sb-action"${ta('title','sb.actions')}>${I.gear}<span class="mini-caret">▾</span></button>
        <div class="sb-search">${I.search}<input type="search"${ta('placeholder','common.search')} id="sb-search"></div>
      </div>`;
    $$('.sb-tabs button', sb).forEach(b => b.onclick = () => setSidebarTab(b.dataset.tab));
    $('#sb-search').addEventListener('input', (e) => { sidebarSearch = e.target.value.toLowerCase(); renderSidebar(); });
    $('#sb-add').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      popupMenu([{ label: 'sb.newArea', action: () => App.addCanvas() }, { label: 'sb.newLayer', action: () => App.addLayer() },
        '-', { label: 'sb.newHGuide', action: () => addGuide('h') }, { label: 'sb.newVGuide', action: () => addGuide('v') }], r.left, r.top - 130);
    };
    $('#sb-action').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      popupMenu([
        { label: 'sb.newLayer', action: () => App.addLayer() },
        { label: 'sb.duplicateLayer', action: () => App.duplicateLayer() },
        { label: 'sb.deleteLayer', enabled: () => App.canvas().layers.length > 1, action: () => App.deleteLayer() },
        '-',
        { label: 'sb.newArea', action: () => App.addCanvas() },
        { label: 'sb.duplicateArea', action: () => App.duplicateCanvas() },
        { label: 'sb.deleteArea', enabled: () => App.doc.canvases.length > 1, action: () => App.deleteCanvas() },
        '-',
        { label: 'sb.newHGuide', action: () => addGuide('h') },
        { label: 'sb.newVGuide', action: () => addGuide('v') },
        '-',
        { label: 'sb.smallIcons', checked: () => !!prefs.smallIcons, action: () => { prefs.smallIcons = !prefs.smallIcons; savePrefs(); renderSidebar(); } },
      ], r.left, r.top - 290);
    };
    setSidebarTab(sidebarTab);
  }
  function addGuide(axis) {
    App.checkpoint();
    const c = App.canvas();
    c.guides.push({ axis, pos: axis === 'h' ? c.height / 2 : c.width / 2 });
    App.changed();
    setSidebarTab('guides');
  }
  function setSidebarTab(t) { if (window.ModernUI?.ready) ModernUI.showSidebar(t); }
  // The list of the layers panel (areas, layers, objects; selection, outline, guides): js/modern.js shows it.
  function showLayers(t) {
    sidebarTab = t; prefs.sidebarTab = t; savePrefs();
    if (!App.showSidebar) toggleSidebar();
    $$('.sb-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    renderLayers();
  }

  function objName(o) {
    if (o.name) return o.name;
    if (o.uml) return o.uml.name || tr('uml.kinds.class');
    if (o.text) return o.text.split('\n')[0].slice(0, 40);
    if (o.type === 'line') return tr('object.line');
    if (o.image && o.image.src) return tr('ins.image');
    return o.shape === 'Rectangle' && o.radius ? tr('shape.roundedRectangle') : M.shapeLabel(o.shape);
  }
  function objGlyph(o) {
    if (o.type === 'line') return `<svg viewBox="0 0 16 16" width="14" height="14"><line x1="2" y1="14" x2="14" y2="2" stroke="currentColor" stroke-width="1.2"/></svg>`;
    if (o.isText) return `<svg viewBox="0 0 16 16" width="14" height="14"><text x="8" y="12.5" text-anchor="middle" font-size="12" font-family="Helvetica" fill="currentColor">T</text></svg>`;
    const d = (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(12, 12 * Math.min(1.2, Math.max(.5, o.h / o.w)), Math.min(o.radius || 0, 3), o);
    const f = o.fill && o.fill.type !== 'none' ? o.fill.color : 'none';
    return `<svg viewBox="-2 -2 16 16" width="14" height="14"><path d="${d}" fill="${f}" stroke="currentColor" stroke-width="1"/></svg>`;
  }

  function thumb(c, idx, w, h) {
    const s = Math.min(w / c.width, h / c.height);
    return `<svg class="thumb" viewBox="0 0 ${c.width} ${c.height}" width="${Math.max(4, c.width * s)}" height="${Math.max(4, c.height * s)}">${R.canvasSVG(c, { pfx: `t${idx}-`, zoom: s })}</svg>`;
  }

  function renderSidebar() { if (window.ModernUI?.ready) ModernUI.sidebar(); }
  function renderLayers() {
    const body = $('#sb-body'); if (!body) return;
    const small = !!prefs.smallIcons;
    if (sidebarTab === 'layers') {
      let h = '';
      App.doc.canvases.forEach((c, ci) => {
        const active = ci === App.ci;
        const open = !collapsedCanvases.has(c.id);
        h += `<div class="row canvas-row${active ? ' current' : ''}" data-ci="${ci}" draggable="true">
          <button type="button" class="disc area-disc${open ? ' open' : ''}" data-toggle-canvas="${c.id}" title="${tr(open ? 'sb.collapse' : 'sb.expand')}" aria-label="${tr(open ? 'sb.collapse' : 'sb.expand')}" aria-expanded="${open}">${CHEVRON}</button>
          ${small ? `<span class="row-glyph">${I.tabCanvas}</span>` : `<span class="thumb-box big">${thumb(c, ci, 34, 34)}</span>`}
          <span class="row-name" data-rename="canvas" data-ci="${ci}">${esc(M.displayName(c.name))}</span>
          ${c.mode === 'fixed' && c.pagesX * c.pagesY > 1 ? `<span class="row-badge">${c.pagesX * c.pagesY}</span>` : ''}
        </div>`;
        if (!open) return;
        c.layers.forEach(l => {
          const lact = active && l.id === App.activeLayer().id;
          const lopen = !collapsedLayers.has(l.id);
          const objs = [...l.objects].reverse().filter(o => !sidebarSearch || objName(o).toLowerCase().includes(sidebarSearch) || (o.notes || '').toLowerCase().includes(sidebarSearch));
          h += `<div class="row layer-row${lact ? ' active-layer' : ''}" data-ci="${ci}" data-layer="${l.id}" draggable="true">
            <span class="indent"></span>
            <button type="button" class="disc layer-disc${lopen ? ' open' : ''}${l.objects.length ? '' : ' empty'}" data-toggle-layer="${l.id}" title="${tr(lopen ? 'sb.collapse' : 'sb.expand')}" aria-label="${tr(lopen ? 'sb.collapse' : 'sb.expand')}" aria-expanded="${lopen}">${CHEVRON}</button>
            <span class="pencil${lact ? ' on' : ''}${l.locked ? ' locked' : ''}" data-draw-layer="${l.id}" title="${tr(lact ? 'sb.drawingLayer' : 'sb.drawOnLayer')}">${I.pencil}</span>
            ${small ? '' : `<span class="thumb-box">${thumb(Object.assign({}, c, { layers: [l] }), `${ci}-${l.id}`, 26, 22)}</span>`}
            <span class="row-name" data-rename="layer" data-layer="${l.id}">${esc(M.displayName(l.name))}</span>
            <span class="layer-toggles">
              <button data-lt="visible" title="${tr(l.visible ? 'sb.visible' : 'sb.hidden')}" class="${l.visible ? '' : 'off'}">${l.visible ? I.eye : I.eyeOff}</button>
              <button data-lt="printable" title="${tr(l.printable ? 'sb.printable' : 'sb.notPrintable')}" class="${l.printable ? '' : 'off'}">${l.printable ? I.printer : I.printerOff}</button>
              <button data-lt="locked" title="${tr(l.locked ? 'sb.locked' : 'sb.unlocked')}" class="${l.locked ? 'on' : ''}">${l.locked ? I.lockClosed : I.lockOpen}</button>
            </span>
          </div>`;
          // A combined shape is a special group: its original shapes are listed below it (read-only; a click selects
          // the combined shape).
          const objRow = (o, depth) => {
            const parts = o.combined && o.combined.originals || [], open = parts.length && !collapsedGroups.has(o.id);
            const disc = parts.length ? `<button type="button" class="disc group-disc${open ? ' open' : ''}" data-toggle-group="${o.id}" aria-expanded="${!!open}" aria-label="${tr(open ? 'sb.collapseOriginals' : 'sb.expandOriginals')}" title="${tr(open ? 'sb.collapseOriginals' : 'sb.expandOriginals')}">${CHEVRON}</button>` : '';
            let r = `<div class="row obj-row${App.selection.includes(o.id) && active ? ' selected' : ''}${o.group ? ' in-group' : ''}${parts.length ? ' compound-row' : ''}" data-ci="${ci}" data-obj="${o.id}" draggable="true">
              ${'<span class="indent"></span>'.repeat(2 + depth)}${disc}
              <span class="row-glyph">${objGlyph(o)}</span>
              <span class="row-name" data-rename="obj" data-obj="${o.id}">${esc(objName(o))}</span>
              ${parts.length ? `<small class="row-count">${parts.length}</small>` : ''}
              ${o.locked ? `<span class="row-lock">${I.lockClosed}</span>` : ''}
            </div>`;
            if (open) r += [...parts].reverse().map(x => `<div class="row part-row" data-ci="${ci}" data-part-of="${o.id}" title="${esc(tr('sb.originalShape'))}">
              ${'<span class="indent"></span>'.repeat(3 + depth)}
              <span class="row-glyph">${objGlyph(x)}</span>
              <span class="row-name">${esc(objName(x))}</span>
            </div>`).join('');
            return r;
          };
          // Units under `parent` (null = the layer), front first; a group lists its members indented below it.
          const tree = (list, parent, depth) => {
            const seen = new Set(); let out = '';
            for (const o of list) {
              const chain = M.groupChain(c, o), i = parent ? chain.indexOf(parent) : chain.length;
              if (i < 0) continue;
              const unit = i === 0 ? o.id : chain[i - 1];
              if (seen.has(unit)) continue; seen.add(unit);
              if (unit === o.id) { out += objRow(o, depth); continue; }
              const members = list.filter(x => M.groupChain(c, x).includes(unit)), all = M.groupObjects(c, unit);
              const open = !collapsedGroups.has(unit), sel = active && all.every(x => App.selection.includes(x.id));
              out += `<div class="row group-row${sel ? ' selected' : ''}${active && App.focusGroup === unit ? ' focused' : ''}" data-ci="${ci}" data-group="${unit}" draggable="true">
                ${'<span class="indent"></span>'.repeat(2 + depth)}
                <button type="button" class="disc group-disc${open ? ' open' : ''}" data-toggle-group="${unit}" aria-expanded="${open}" aria-label="${tr(open ? 'sb.collapseGroup' : 'sb.expandGroup')}" title="${tr(open ? 'sb.collapseGroup' : 'sb.expandGroup')}">${CHEVRON}</button>
                <span class="row-glyph group-glyph"><svg viewBox="0 0 16 16" width="14" height="14"><rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" stroke-dasharray="2.5 1.5"/><rect x="4" y="4" width="4" height="4" fill="currentColor"/><rect x="8.5" y="8.5" width="4" height="4" fill="none" stroke="currentColor"/></svg></span>
                <span class="row-name">${esc(M.groupById(c, unit)?.name || tr('sb.group'))}</span>
                <small class="row-count">${M.groupChildren(c, unit).length}</small>
              </div>`;
              if (open) out += tree(members, unit, depth + 1);
            }
            return out;
          };
          if (sidebarSearch) objs.forEach(o => { h += objRow(o, 0); });
          else if (lopen) h += tree(objs, null, 0);
        });
      });
      body.innerHTML = h;
    } else if (sidebarTab === 'guides') {
      const g = App.canvas().guides;
      const u = M.measure(App.canvas());
      body.innerHTML = `<div class="sb-section-title">${esc(tr('sb.rulerGuides'))}</div>` + (g.length ? g.map((x, i) => `
        <div class="row guide-row" data-guide="${i}">
          <span class="guide-glyph ${x.axis || 'a'}"${x.axis ? '' : ` style="--guide-angle:${x.angle}deg"`}></span>
          <span class="row-name">${esc(tr(x.axis === 'h' ? 'sb.guideH' : x.axis === 'v' ? 'sb.guideV' : 'sb.guideAngled'))}</span>
          ${x.axis ? `<input class="guide-pos" type="number" step="1" value="${fmt(x.pos / u.f)}"><span class="unit">${u.abbr}</span>` : `<input class="guide-pos" data-guide-k="angle" type="number" step="1" value="${fmt(x.angle)}"><span class="unit">°</span>`}
          ${Fields.miniWell(x.color || App.GUIDE_COLOR)}
          <button class="icon-btn guide-del" title="${esc(tr('common.delete'))}">${I.trash}</button>
        </div>`).join('') : `<div class="sb-empty">${esc(tr('sb.guidesEmpty'))}</div>`);
    } else if (sidebarTab === 'outline') {
      const objs = App.allObjects().filter(o => o.type !== 'line');
      const lines = App.allObjects().filter(o => o.type === 'line' && o.from && o.to);
      const kids = {}; const hasParent = new Set();
      lines.forEach(l => { (kids[l.from] = kids[l.from] || []).push(l.to); hasParent.add(l.to); });
      const seen = new Set();
      const walk = (o, d) => {
        if (!o || seen.has(o.id)) return '';
        seen.add(o.id);
        return `<div class="row outline-row${App.selection.includes(o.id) ? ' selected' : ''}" data-obj="${o.id}" style="padding-left:${10 + d * 16}px"><span class="bullet"></span><span class="row-name" data-rename="obj" data-obj="${o.id}">${esc(objName(o))}</span></div>` +
          (kids[o.id] || []).map(id => walk(App.find(id), d + 1)).join('');
      };
      const roots = objs.filter(o => !hasParent.has(o.id));
      let h = roots.map(o => walk(o, 0)).join('');
      objs.forEach(o => { if (!seen.has(o.id)) h += walk(o, 0); });
      body.innerHTML = h || `<div class="sb-empty">${esc(tr('sb.outlineEmpty'))}</div>`;
    } else if (sidebarTab === 'selection') {
      const groups = {};
      App.allObjects().forEach(o => {
        const key = o.type === 'line' ? `line|${o.stroke.color}|${o.stroke.width}|${o.lineType}|${o.head}|${o.stroke.pattern}` : `shape|${o.shape}|${o.fill.type}|${o.fill.color}|${o.stroke.type}|${o.stroke.color}|${o.stroke.width}|${o.radius}`;
        (groups[key] = groups[key] || []).push(o);
      });
      const keys = Object.keys(groups);
      body.innerHTML = `<div class="sb-section-title">${esc(tr('sb.selectByStyle'))} <span class="muted">· ${esc(M.displayName(App.canvas().name))}</span></div>` +
        (keys.length ? `<div class="style-grid">${keys.map(k => {
          const o = groups[k][0];
          let prev;
          if (o.type === 'line') prev = R.lineSVG(Object.assign(M.clone(o), { id: 'sel' + o.id, points: [{ x: 6, y: 30 }, { x: 40, y: 8 }], from: null, to: null, text: '' }), { find: () => null, pfx: 'ss' });
          else prev = R.shapeSVG(Object.assign(M.clone(o), { id: 'sel' + o.id, x: 8, y: 8, w: 30, h: 22, text: '', image: null }), { pfx: 'ss' });
          return `<button class="style-chip" data-key="${esc(k)}" title="${esc(tr('sb.nObjects', { n: groups[k].length }))}"><svg viewBox="0 0 46 38" width="46" height="38">${prev}</svg><span>${groups[k].length}</span></button>`;
        }).join('')}</div>` : `<div class="sb-empty">${esc(tr('sb.noObjects'))}</div>`);
      body._groups = groups;
    }
  }

  function sidebarEvents() {
    const body = $('#sb-body');
    body.addEventListener('click', (e) => {
      const t = e.target;
      const tc = t.closest('[data-toggle-canvas]');
      const tg = t.closest('[data-toggle-group]');
      if (tg) { const id = tg.dataset.toggleGroup; collapsedGroups.has(id) ? collapsedGroups.delete(id) : collapsedGroups.add(id); renderSidebar(); return; }
      const part = t.closest('.part-row');
      if (part) {
        if (+part.dataset.ci !== App.ci) App.switchCanvas(+part.dataset.ci);
        const o = App.find(part.dataset.partOf);
        if (o) { if (App.focusGroup !== (o.group || null)) { App.focusGroup = o.group || null; App.render(); } App.select(o.id, false, { raw: true }); }
        renderSidebar(); return;
      }
      const gr = t.closest('.group-row');
      if (gr) {
        if (+gr.dataset.ci !== App.ci) App.switchCanvas(+gr.dataset.ci);
        const c = App.canvas(), ids = M.groupObjects(c, gr.dataset.group).map(o => o.id);
        if (e.shiftKey || e.metaKey || (!Keymap.MAC && e.ctrlKey)) App.select(ids.every(id => App.selection.includes(id)) ? App.selection.filter(id => !ids.includes(id)) : [...App.selection, ...ids], false, { raw: true });
        else { App.focusGroup = M.groupById(c, gr.dataset.group)?.parent || null; App.render(); App.select(ids, false, { raw: true }); }
        renderSidebar(); return;
      }
      if (tc) { const id = tc.dataset.toggleCanvas; collapsedCanvases.has(id) ? collapsedCanvases.delete(id) : collapsedCanvases.add(id); prefs.collapsedCanvases = [...collapsedCanvases]; savePrefs(); renderSidebar(); return; }
      const tl = t.closest('[data-toggle-layer]');
      if (tl) { const id = tl.dataset.toggleLayer; collapsedLayers.has(id) ? collapsedLayers.delete(id) : collapsedLayers.add(id); prefs.collapsedLayers = [...collapsedLayers]; savePrefs(); renderSidebar(); return; }
      const lt = t.closest('[data-lt]');
      if (lt) {
        const row = lt.closest('.layer-row');
        App.switchCanvas(+row.dataset.ci);
        const l = App.canvas().layers.find(x => x.id === row.dataset.layer);
        App.checkpoint();
        l[lt.dataset.lt] = !l[lt.dataset.lt];
        if (lt.dataset.lt === 'locked' && l.locked) {
          App.selection = App.selection.filter(id => !l.objects.some(o => o.id === id));
          if (App.activeLayer().id === l.id) App.activeLayerId = App.writableLayer()?.id ?? l.id; // a locked layer cannot stay the drawing layer
        }
        App.changed();
        return;
      }
      const chip = t.closest('.style-chip');
      if (chip) { App.select(body._groups[chip.dataset.key].map(o => o.id), e.shiftKey); return; }
      if (t.closest('.guide-del')) { App.checkpoint(); App.canvas().guides.splice(+t.closest('.guide-row').dataset.guide, 1); App.changed(); return; }
      const row = t.closest('.row');
      if (!row) return;
      if (row.dataset.ci !== undefined && +row.dataset.ci !== App.ci) App.switchCanvas(+row.dataset.ci);
      if (row.classList.contains('layer-row')) { App.activeLayerId = row.dataset.layer; renderSidebar(); }
      if (row.dataset.obj) {
        const id = row.dataset.obj;
        const o = App.find(id);
        if (e.shiftKey || e.metaKey || (!Keymap.MAC && e.ctrlKey)) App.select(App.selection.includes(id) ? App.selection.filter(x => x !== id) : [...App.selection, id], false, { raw: true });
        else { if (App.focusGroup !== (o?.group || null)) { App.focusGroup = o?.group || null; App.render(); } App.select(id, false, { raw: true }); }
        renderSidebar();
      }
      if (row.classList.contains('canvas-row') && +row.dataset.ci === App.ci) { App.select([]); }
    });
    body.addEventListener('dblclick', (e) => {
      const n = e.target.closest('[data-rename]');
      if (!n) return;
      const kind = n.dataset.rename;
      let target;
      if (kind === 'canvas') target = App.doc.canvases[+n.dataset.ci];
      else if (kind === 'layer') target = App.canvas().layers.find(l => l.id === n.dataset.layer);
      else target = App.find(n.dataset.obj);
      if (!target) return;
      const inp = document.createElement('input');
      inp.className = 'rename-input';
      inp.value = kind === 'obj' ? (target.name || objName(target)) : target.name;
      n.replaceWith(inp); inp.focus(); inp.select();
      const done = (ok) => {
        if (ok && inp.value.trim()) { App.checkpoint(); target.name = inp.value.trim(); App.changed(); } else renderSidebar();
      };
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); ev.stopPropagation(); });
      inp.addEventListener('blur', () => done(true));
    });
    body.addEventListener('change', (e) => {
      const row = e.target.closest('.guide-row'); if (!row) return;
      const g = App.canvas().guides[+row.dataset.guide];
      App.checkpoint();
      if (e.target.type === 'color') g.color = e.target.value;
      else if (e.target.dataset.guideK === 'angle') App.setGuide(g, App.guideAnchor(g), parseFloat(e.target.value) || 0);
      else g.pos = parseFloat(e.target.value) * M.measure(App.canvas()).f;
      App.changed();
    });
    // Outline keyboard: Return = sibling, Tab = child, Shift-Tab = outdent
    body.tabIndex = 0;
    body.addEventListener('keydown', (e) => {
      if (sidebarTab !== 'outline' || App.selection.length !== 1 || e.target !== body || !App.writableLayer()) return;
      const o = App.find(App.selection[0]); if (!o || o.type === 'line') return;
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const parentLine = App.allObjects().find(l => l.type === 'line' && l.to === o.id);
        const parent = e.key === 'Tab' && !e.shiftKey ? o : (e.shiftKey && parentLine ? App.allObjects().find(l => l.type === 'line' && l.to === parentLine.from) && App.find(App.allObjects().find(l => l.type === 'line' && l.to === parentLine.from).from) : parentLine && App.find(parentLine.from));
        App.checkpoint();
        const n = App.makeShape(o.x, o.y + o.h + 30, o.w, o.h, 'shape', { text: 'Topic' });
        App.addObject(n);
        if (parent) App.addObject(App.makeLine(M.center(parent), M.center(n), parent.id, n.id));
        App.selection = [n.id];
        App.changed();
        body.focus();
      }
    });
  }

  /* =================== inspectors =================== */
  let inspectorTab = prefs.inspectorTab || 'object';
  const collapsedPanes = new Set(prefs.collapsedPanes || ['image', 'action', 'data', 'bgimage', 'margins', 'docdata', 'note']);
  function savePanes() { prefs.collapsedPanes = $$('.pane.collapsed').map(p => p.dataset.pane); savePrefs(); }

  // ---- control builders ----
  // Labels given as keys of js/locales become data-i18n attributes, filled by I18n.apply (and on every language change).
  // The fields come from the catalogue (js/fields.js); seg stays here because it draws the app's icons.
  /* =================== inspector and stencils: js/ui-inspector.js, js/ui-stencils.js =================== */
  // They fill impl with their functions; ui.js reaches them through these, with the same names.
  const impl = {};
  function applyAll(...a) { return impl.applyAll(...a); }
  function applyGeo(...a) { return impl.applyGeo(...a); }
  function buildInspector(...a) { return impl.buildInspector(...a); }
  function buildStencils(...a) { return impl.buildStencils(...a); }
  function canvasDropEvents(...a) { return impl.canvasDropEvents(...a); }
  function dropStencil(...a) { return impl.dropStencil(...a); }
  function refreshInspector(...a) { return impl.refreshInspector(...a); }
  function refreshInspectorValues(...a) { return impl.refreshInspectorValues(...a); }
  function refreshScriptPalette(...a) { return impl.refreshScriptPalette(...a); }
  function runCmd(...a) { return impl.runCmd(...a); }
  function setCanvas(...a) { return impl.setCanvas(...a); }
  function setInspectorTab(...a) { return impl.setInspectorTab(...a); }
  function stencilObjects(...a) { return impl.stencilObjects(...a); }
  function trayEvents(...a) { return impl.trayEvents(...a); }

  /* =================== status bar =================== */
  const ZOOMS = [.25, .5, .75, 1, 1.25, 1.5, 2, 3, 4];
  function nextZoom(dir) {
    const z = App.zoom;
    if (dir > 0) return ZOOMS.find(v => v > z + 1e-3) || z * 1.25;
    return [...ZOOMS].reverse().find(v => v < z - 1e-3) || z / 1.25;
  }
  function zoomToSelection() {
    const bb = M.bbox(App.selectedObjects(), App.find); if (!bb) return;
    const sc = $('#scroller');
    App.setZoom(Math.min(4, Math.min((sc.clientWidth - 100) / bb.w, (sc.clientHeight - 100) / bb.h)));
    const paper = $('#paper').getBoundingClientRect(), r = sc.getBoundingClientRect();
    sc.scrollLeft += paper.left + (bb.x + bb.w / 2) * App.zoom - (r.left + r.width / 2);
    sc.scrollTop += paper.top + (bb.y + bb.h / 2) * App.zoom - (r.top + r.height / 2);
    App.drawRulers();
  }
  // The bar at the bottom right: list of the document's areas (hover = thumbnail, click = switch), rulers, zoom, fit width.
  const SVG_PREV = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 2.5 L4 6 L7.5 9.5"/></svg>';
  const SVG_NEXT = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.5 L8 6 L4.5 9.5"/></svg>';
  const SVG_GUIDES = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><line x1="2.5" y1="7" x2="17.5" y2="7" stroke-dasharray="2 1.6"/><line x1="12" y1="2.5" x2="12" y2="17.5" stroke-dasharray="2 1.6"/><rect x="4" y="9.5" width="5.5" height="6" rx=".8"/></svg>';
  const SVG_RULERS = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="15" height="6" rx="1"/><line x1="5.5" y1="7" x2="5.5" y2="9.5"/><line x1="8.5" y1="7" x2="8.5" y2="10.5"/><line x1="11.5" y1="7" x2="11.5" y2="9.5"/><line x1="14.5" y1="7" x2="14.5" y2="10.5"/></svg>';
  const SVG_FITW = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="15" height="12" rx="1.5"/><line x1="5.5" y1="10" x2="14.5" y2="10"/><path d="M7.5 8 L5.5 10 L7.5 12"/><path d="M12.5 8 L14.5 10 L12.5 12"/></svg>';
  const areaName = (c) => M.displayName(c.name);
  function buildStatus() {
    const st = $('#statusbar');
    st.innerHTML = `<span id="status-coords" class="status-coords"></span><span class="status-mid" id="status-mid"></span>
      <span class="area-switch" id="area-switch" role="group"${ta('aria-label','status.areas')}>
        <button id="area-prev" class="area-arrow" ${ta('title','status.areasPrev')}${ta('aria-label','status.areasPrev')}>${SVG_PREV}</button>
        <span id="area-list" class="area-list" role="tablist"></span>
        <button id="area-next" class="area-arrow" ${ta('title','status.areasNext')}${ta('aria-label','status.areasNext')}>${SVG_NEXT}</button>
        <button id="area-add" class="area-arrow area-add" ${ta('title','status.areaAdd')}${ta('aria-label','status.areaAdd')}>+</button>
      </span><i class="status-sep"></i>
      <button id="rulers-toggle" class="status-btn" ${ta('title','status.rulers')}${ta('aria-label','status.rulers')} aria-pressed="false">${SVG_RULERS}</button><button id="guides-toggle" class="status-btn" ${ta('title','rail.guidesTitle')}${ta('aria-label','rail.guides')} aria-pressed="false">${SVG_GUIDES}</button><i class="status-sep"></i>
      <span class="zoom-ctl"><button id="zoom-out"${ta('title','status.zoomOut')}>−</button><button id="zoom-pop" class="zoom-pop">100%</button><button id="zoom-in"${ta('title','status.zoomIn')}>+</button></span><i class="status-sep"></i>
      <button id="fit-width" class="status-btn" ${ta('title','status.fitWidth')}${ta('aria-label','status.fitWidth')}>${SVG_FITW}</button>`;
    $('#zoom-out').onclick = () => App.setZoom(nextZoom(-1));
    $('#zoom-in').onclick = () => App.setZoom(nextZoom(1));
    $('#zoom-pop').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      popupMenu([...ZOOMS.map(z => ({ label: `${Math.round(z * 100)}%`, checked: Math.abs(App.zoom - z) < 1e-3, action: () => App.setZoom(z) })), '-',
        { label: 'status.fitWindow', action: () => App.zoomFit() }, { label: 'status.fitSelection', enabled: has, action: zoomToSelection }, '-',
        { label: 'status.rulers', checked: App.showRulers, action: () => toggleRulers() }], r.left, r.top - 370);
    };
    $('#rulers-toggle').onclick = () => toggleRulers();
    $('#guides-toggle').onclick = () => { Commands.run('view.guideMode'); window.ModernUI?.refresh?.(); };
    $('#fit-width').onclick = () => App.zoomFitWidth();
    const list = $('#area-list');
    const step = () => Math.max(60, list.clientWidth * 0.7);
    $('#area-prev').onclick = () => { list.scrollLeft -= step(); areaArrows(); };
    $('#area-next').onclick = () => { list.scrollLeft += step(); areaArrows(); };
    list.addEventListener('scroll', areaArrows);
    list.addEventListener('wheel', (e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d || list.scrollWidth <= list.clientWidth) return; e.preventDefault(); list.scrollLeft += d; }, { passive: false });
    list.addEventListener('click', (e) => { const t = e.target.closest('.area-tab'); if (t && !t.querySelector('input')) { hideAreaThumb(); App.switchCanvas(+t.dataset.areaIndex); } });
    // «+» adds an area after the last one; a double click on a tab renames the area there
    $('#area-add').onclick = () => { hideAreaThumb(); App.addCanvas(); };
    list.addEventListener('dblclick', (e) => {
      const t = e.target.closest('.area-tab'); if (!t || t.querySelector('input')) return;
      const c = App.doc.canvases[+t.dataset.areaIndex]; if (!c) return;
      hideAreaThumb();
      const inp = document.createElement('input');
      inp.className = 'rename-input area-rename'; inp.value = areaName(c); inp.setAttribute('aria-label', I18n.t('status.areaRename'));
      t.textContent = ''; t.append(inp); inp.focus(); inp.select();
      let over = false;
      const done = (ok) => {
        if (over) return; over = true;
        const v = inp.value.trim();
        if (ok && v && v !== areaName(c)) { App.checkpoint(); c.name = v; App.changed(); }
        areaSig = ''; refreshAreaBar();
      };
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); ev.stopPropagation(); });
      inp.addEventListener('blur', () => done(true));
      inp.addEventListener('click', (ev) => ev.stopPropagation());
    });
    list.addEventListener('mouseover', (e) => { const t = e.target.closest('.area-tab'); if (t) showAreaThumb(t); });
    list.addEventListener('mouseleave', hideAreaThumb);
    window.addEventListener('resize', areaArrows);
  }
  let areaSig = '';
  function refreshAreaBar() {
    const list = $('#area-list'); if (!list) return;
    const sig = App.ci + '|' + I18n.lang + '|' + App.doc.canvases.map(c => c.id + ':' + areaName(c)).join('|');
    if (sig !== areaSig) {
      areaSig = sig; hideAreaThumb();
      list.innerHTML = App.doc.canvases.map((c, i) => `<button class="area-tab${i === App.ci ? ' active' : ''}" role="tab" aria-selected="${i === App.ci}" data-area-index="${i}" title="${esc(areaName(c))}">${esc(areaName(c))}</button>`).join('');
      const a = list.querySelector('.area-tab.active');
      if (a) { if (a.offsetLeft < list.scrollLeft) list.scrollLeft = a.offsetLeft; else if (a.offsetLeft + a.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = a.offsetLeft + a.offsetWidth - list.clientWidth; }
    }
    $('#rulers-toggle')?.setAttribute('aria-pressed', String(!!App.showRulers));
    { const g = $('#guides-toggle'); if (g) { g.setAttribute('aria-pressed', String(!!App.guideMode)); g.classList.toggle('mode-on', !!App.guideMode); } }
    areaArrows();
  }
  // the arrows appear only when the names do not all fit; each is off at its end of the list
  function areaArrows() {
    const list = $('#area-list'), sw = $('#area-switch'); if (!list || !sw) return;
    const over = list.scrollWidth > list.clientWidth + 1;
    sw.classList.toggle('overflow', over);
    $('#area-prev').disabled = !over || list.scrollLeft <= 0;
    $('#area-next').disabled = !over || list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  }
  // thumbnail of an area while the pointer is on its name: the same image as the .oc file preview, cached until the area changes
  const thumbCache = new Map();
  let thumbFor = null;
  async function showAreaThumb(tab) {
    const i = +tab.dataset.areaIndex, c = App.doc.canvases[i]; if (!c || !window.Exporter?.previewPNG) return;
    if (thumbFor === tab && $('#area-thumb')) return;
    thumbFor = tab;
    let box = $('#area-thumb');
    if (!box) { box = document.createElement('div'); box.id = 'area-thumb'; box.className = 'area-thumb'; document.body.appendChild(box); }
    box.dataset.areaIndex = i;
    box.innerHTML = `<div class="area-thumb-img"></div><div class="area-thumb-name">${esc(areaName(c))}</div>`;
    const ratio = c.height / Math.max(1, c.width), w = ratio > 1 ? Math.round(160 / ratio) : 160, h = Math.round(w * ratio);
    const holder = box.firstChild; holder.style.width = w + 'px'; holder.style.height = h + 'px';
    const place = () => { const r = tab.getBoundingClientRect(), b = box.getBoundingClientRect(); box.style.left = Math.max(4, Math.min(r.left + r.width / 2 - b.width / 2, innerWidth - b.width - 4)) + 'px'; box.style.top = Math.max(4, r.top - b.height - 10) + 'px'; };
    place(); box.classList.add('visible');
    const key = JSON.stringify(c);
    let hit = thumbCache.get(c.id);
    if (!hit || hit.key !== key) {
      let url = null;
      try { url = URL.createObjectURL(new Blob([await Exporter.previewPNG(c)], { type: 'image/png' })); } catch (e) { url = null; }
      if (hit?.url) URL.revokeObjectURL(hit.url);
      hit = { key, url }; thumbCache.set(c.id, hit);
    }
    if (thumbFor !== tab || !hit.url || box.dataset.areaIndex !== String(i)) return;
    holder.innerHTML = `<img alt="${esc(tr('status.thumbOf', { name: areaName(c) }))}" src="${hit.url}">`;
    box.classList.add('loaded');
  }
  function hideAreaThumb() { thumbFor = null; $('#area-thumb')?.remove(); }
  function refreshStatus() { refreshAreaBar(); if (window.ModernUI?.ready) ModernUI.status(); }

  /* =================== dialogs =================== */
  function modal(title, html) {
    const m = document.createElement('div');
    m.className = 'modal-back';
    m.innerHTML = `<div class="modal"><div class="modal-title">${title}</div><div class="modal-body">${html}</div><div class="modal-btns"><button class="push primary">${esc(tr('common.ok'))}</button></div></div>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.querySelector('.primary').onclick = close;
    m.addEventListener('pointerdown', (e) => { if (e.target === m) close(); });
    addEventListener('keydown', function k(e) { if (e.key === 'Escape' || e.key === 'Enter') { close(); removeEventListener('keydown', k); } });
    return m;
  }
  // Credits: from Commands ▸ File ▸ Credits and Segmento ▸ About Segmento
  function about() {
    const REPO = 'https://github.com/ls-cnr/Segmento', line = (k, v) => `<dt>${esc(tr(k))}</dt><dd>${v}</dd>`;
    const m = modal(esc(tr('commands.credits')), `<div class="credits"><img class="credits-icon" src="assets/icon.png" alt="" width="96" height="96">
      <h2>Segmento</h2><p class="muted">${esc(tr('credits.version', { v: window.APP_VERSION || '' }))}</p>
      <p>${esc(tr('about.tagline'))}</p>
      <dl>${line('credits.authorRole', '<strong>Luca Sabatucci</strong>')}${line('credits.agentsRole', 'Claude, ChatGPT')}
      ${line('credits.source', `<a href="${REPO}" target="_blank" rel="noopener noreferrer" data-credits-repo>github.com/ls-cnr/Segmento</a>`)}
      ${line('credits.license', `<a href="LICENSE" target="_blank" rel="noopener noreferrer">${esc(tr('about.license'))}</a>`)}</dl>
      <p class="muted">${esc(tr('about.copyright'))}</p></div>`);
    m.querySelector('[data-credits-repo]').onclick = (e) => { if (window.native?.openExternal) { e.preventDefault(); window.native.openExternal(REPO); } };
  }
  function showShortcuts() {
    const tk = (t) => t.key ? (window.Keymap ? Keymap.combo('tool:' + t.id, t.key) : t.key) : '';
    const tools = App.TOOLS.map(t => `<tr><td>${t.name}</td><td>${tk(t) ? tk(t).toUpperCase() : t.hint || ''}${t.num ? ` · ${t.num}` : ''}</td></tr>`).join('');
    const menus = ALL_SHORTCUTS.map(s => `<tr><td>${esc(menuLabel(s))}</td><td>${scLabel(shortcutOf(s))}</td></tr>`).join('');
    const x = (k) => esc(tr(k));
    modal(x('shortcuts.title'), `<div class="sc-cols"><table><tr><th colspan="2">${x('shortcuts.tools')}</th></tr>${tools}<tr><td>${x('shortcuts.dblTool')}</td><td>${x('shortcuts.keepSelected')}</td></tr><tr><td>${x('shortcuts.nudge')}</td><td>${x('shortcuts.arrows')}</td></tr><tr><td>${x('shortcuts.editText')}</td><td>${x('shortcuts.returnDbl')}</td></tr></table><table><tr><th colspan="2">${x('shortcuts.menus')}</th></tr>${menus}</table></div>`);
  }
  function showPrefs() {
    const m = modal('Preferences', `<div class="prefs">
      <label class="check"><input type="checkbox" id="pf-smart" ${App.smartGuidesOn ? 'checked' : ''}><span>Show smart alignment guides</span></label>
      <label class="check"><input type="checkbox" id="pf-small" ${prefs.smallIcons ? 'checked' : ''}><span>Use small icons in the sidebar</span></label>
      <label class="check"><input type="checkbox" id="pf-dark" ${prefs.theme === 'dark' ? 'checked' : ''}><span>Dark appearance</span></label></div>`);
    m.addEventListener('change', (e) => {
      if (e.target.id === 'pf-smart') App.smartGuidesOn = e.target.checked;
      if (e.target.id === 'pf-small') { prefs.smallIcons = e.target.checked; renderSidebar(); }
      if (e.target.id === 'pf-dark') { prefs.theme = e.target.checked ? 'dark' : 'light'; document.documentElement.dataset.theme = prefs.theme; App.drawRulers(); }
      savePrefs();
    });
  }

  /* =================== settings =================== */
  // Settings (Segmento ▸ Settings…, ⌘,): one tab per group of options; General holds the language, which
  // applies at once to every window (js/i18n.js).
  const Settings = window.Settings = {
    open(tab = 'general') {
      if ($('.settings-back')) return;
      const back = document.createElement('div');
      back.className = 'modal-back modern-modal settings-back';
      const langs = Object.entries(I18n.LANGUAGES).map(([v, name]) => `<option value="${v}" lang="${v}">${esc(name)}</option>`).join('');
      back.innerHTML = `<div class="modal settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="modal-title" id="settings-title" data-i18n="settings.title"></div>
        <div class="settings-tabs" role="tablist">
          <button type="button" role="tab" id="settings-tab-general" data-settings-tab="general" aria-controls="settings-page-general"><span class="ms" aria-hidden="true">tune</span><span data-i18n="settings.tab.general"></span></button>
          <button type="button" role="tab" id="settings-tab-keys" data-settings-tab="keys" aria-controls="settings-page-keys"><svg class="tab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M6 13.5h1M17 13.5h1M9 14.5h6" stroke-linecap="round"/></svg><span data-i18n="settings.tab.keys"></span></button>
        </div>
        <div class="modal-body settings-page" id="settings-page-general" data-settings-page="general" role="tabpanel" aria-labelledby="settings-tab-general">
          <div class="settings-row"><label for="settings-lang" data-i18n="settings.language"></label><select class="popup" id="settings-lang">${langs}</select></div>
          <p class="hint" data-i18n="settings.languageHint"></p>
          <div class="settings-row"><label for="settings-zoom" data-i18n="settings.startZoom"></label><select class="popup" id="settings-zoom">${StartZoom.MODES.map(m => `<option value="${m}" data-i18n="settings.startZoom.${m}"></option>`).join('')}</select></div>
          <p class="hint" data-i18n="settings.startZoomHint"></p>
          <div class="settings-row"><label class="check"><input type="checkbox" id="settings-rulers"><span data-i18n="settings.newRulers"></span></label></div>
          <p class="hint" data-i18n="settings.newRulersHint"></p>
          <div class="settings-row"><label class="check"><input type="checkbox" id="settings-color-marks"><span data-i18n="settings.colorMarks"></span></label></div>
          <p class="hint" data-i18n="settings.colorMarksHint"></p>
        </div>
        <div class="modal-body settings-page" id="settings-page-keys" data-settings-page="keys" role="tabpanel" aria-labelledby="settings-tab-keys" hidden></div>
        <div class="modal-btns"><button type="button" class="push primary" data-settings-close data-i18n="common.done"></button></div></div>`;
      I18n.apply(back);
      document.body.appendChild(back);
      const select = $('#settings-lang', back);
      select.value = I18n.lang;
      select.addEventListener('change', () => I18n.setLang(select.value));
      const zoom = $('#settings-zoom', back); zoom.value = StartZoom.mode;
      zoom.addEventListener('change', () => { StartZoom.mode = zoom.value; });
      const rulers = $('#settings-rulers', back); rulers.checked = ViewPrefs.rulers();
      rulers.addEventListener('change', () => { ViewPrefs.rulers(rulers.checked); });
      const marks = $('#settings-color-marks', back); marks.checked = ViewPrefs.colorMarks();
      marks.addEventListener('change', () => { ViewPrefs.colorMarks(marks.checked); });
      window.Updater?.fillSettings($('#settings-page-general', back)); // js/updater.js
      window.SettingsKeys?.fill($('[data-settings-page="keys"]', back), back); // js/settings-keys.js
      const show = (t) => $$('[data-settings-tab]', back).forEach(b => { const on = b.dataset.settingsTab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); $(`[data-settings-page="${b.dataset.settingsTab}"]`, back).hidden = !on; });
      back.addEventListener('click', (e) => { const b = e.target.closest('[data-settings-tab]'); if (b) show(b.dataset.settingsTab); if (e.target.closest('[data-settings-close]')) Settings.close(); });
      back.addEventListener('pointerdown', (e) => { if (e.target === back) Settings.close(); });
      back._onKey = (e) => { if (back._recording) { back._recording(e); return; } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); Settings.close(); } else if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); };
      addEventListener('keydown', back._onKey, true);
      show($(`[data-settings-tab="${tab}"]`, back) ? tab : 'general');
      select.focus();
    },
    close() { const back = $('.settings-back'); if (!back) return; removeEventListener('keydown', back._onKey, true); back.remove(); },
    isOpen: () => !!$('.settings-back'),
  };

  // How a new document (or one saved without its view) is shown: the area as wide as the window, the whole page,
  // 100%, or the last zoom used. Stored per user, for every document and session (js/app/files.js, applyStartZoom).
  const START_ZOOM = 'segmento.startZoom', LAST_ZOOM = 'segmento.lastZoom';
  const kept = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const StartZoom = window.StartZoom = {
    MODES: ['width', 'page', '100', 'last'],
    get mode() { const m = kept.get(START_ZOOM); return this.MODES.includes(m) ? m : 'width'; },
    set mode(m) { if (this.MODES.includes(m)) kept.set(START_ZOOM, m); },
    last() { const z = +kept.get(LAST_ZOOM); return z >= 0.1 && z <= 8 ? z : 1; },
    apply() {
      const sc = $('#scroller'); if (!sc || !$('#paper')) return;
      const m = this.mode;
      if (m === 'width') { App.zoomFitWidth(); return; }
      if (m === 'page') App.zoomFit(); else App.setZoom(m === '100' ? 1 : this.last());
      // from the top (the command bar floats over it), centred when narrower than the window, else from its left edge
      const paper = $('#paper').getBoundingClientRect(), r = sc.getBoundingClientRect();
      sc.scrollLeft += paper.width < sc.clientWidth ? (paper.left + paper.width / 2) - (r.left + sc.clientWidth / 2) : paper.left - (r.left + 12);
      sc.scrollTop = 0;
      App.drawRulers();
    },
  };
  // Whether a new document opens with the rulers shown (Settings ▸ General); without a choice, the saved defaults say.
  const NEW_RULERS = 'segmento.newRulers', COLOR_MARKS = 'segmento.colorMarks';
  const ViewPrefs = window.ViewPrefs = {
    rulers(v) {
      if (v !== undefined) { kept.set(NEW_RULERS, v ? '1' : '0'); return !!v; }
      const s = kept.get(NEW_RULERS); return s === '1' ? true : s === '0' ? false : !!App.defaults?.view?.showRulers;
    },
    // whether the colour fields of the inspector show what they colour (fill, stroke, text): on unless turned off
    colorMarks(v) {
      if (v !== undefined) { kept.set(COLOR_MARKS, v ? '1' : '0'); document.body.classList.toggle('color-marks', !!v); }
      return kept.get(COLOR_MARKS) !== '0';
    },
  };
  document.body.classList.toggle('color-marks', ViewPrefs.colorMarks());
  App.listeners.push((e) => { if (e && e.zoom) kept.set(LAST_ZOOM, String(Math.round(App.zoom * 1000) / 1000)); });

  /* =================== defaults =================== */
  function setAsDefaults() {
    App.saveCurrentAsDefaults();
    flash(tr('defaults.saved'));
    refreshAll();
  }
  function restoreDefaults() {
    if (!confirm(tr('defaults.restoreConfirm'))) return;
    App.restoreFactoryDefaults();
    flash(tr('defaults.restored'));
    refreshAll();
  }
  let flashTimer = 0;
  function flash(msg) {
    let el = $('#flash');
    if (!el) { el = document.createElement('div'); el.id = 'flash'; el.className = 'flash'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(flashTimer); flashTimer = setTimeout(() => el.classList.toggle('show', false), 2600);
  }

  /* =================== misc =================== */
  function visibleObjs() { return App.canvas().layers.filter(l => l.visible && !l.locked).flatMap(l => l.objects); }
  function selectSimilar() { window.SelectMore?.similar(); } // js/selectmore.js: style comparison with a refining bar
  function sameSize(k) {
    const sel = App.selectedObjects().filter(o => o.type !== 'line' && !App.isLocked(o));
    if (sel.length < 2) return;
    App.checkpoint(); sel.forEach(o => { o[k] = sel[0][k]; }); App.changed();
  }
  /* =================== context menus (right-click / ⌃-click) =================== */
  const LINE_TYPES = [['straight', 'Straight'], ['curved', 'Curved'], ['orthogonal', 'Orthogonal'], ['bezier', 'Bézier']];
  const editItems = () => [
    { label: 'Cut', sc: 'cmd+x', enabled: has, action: () => App.cut() },
    { label: 'Copy', sc: 'cmd+c', enabled: has, action: () => App.copy() },
    { label: 'Paste', sc: 'cmd+v', enabled: () => !!App.clipboard, action: () => App.paste() },
    { label: 'Duplicate', sc: 'cmd+d', enabled: has, action: () => App.duplicate() },
    { label: 'Delete', enabled: has, action: () => App.deleteSelection() },
  ];
  const arrangeItems = () => [
    { label: 'Arrange', sub: [
      { label: 'Bring to Front', sc: 'cmd+shift+f', action: () => App.arrange('front') },
      { label: 'Bring Forward', sc: 'cmd+alt+f', action: () => App.arrange('forward') },
      { label: 'Send Backward', sc: 'cmd+alt+b', action: () => App.arrange('backward') },
      { label: 'Send to Back', sc: 'cmd+shift+b', action: () => App.arrange('back') },
      '-',
      { label: 'Group', sc: 'cmd+shift+g', enabled: () => App.selectedUnits().length > 1, action: () => App.groupSelection() },
      { label: 'Ungroup', sc: 'cmd+shift+u', enabled: () => App.selectedUnits().some(u => M.isGroupId(App.canvas(), u)), action: () => App.ungroupSelection() },
    ] },
    { label: 'Move to Layer', sub: App.canvas().layers.map(l => ({ label: l.name, checked: () => App.selectedObjects().every(o => App.layerOf(o.id) === l), action: () => moveSelectionToLayer(l.id) })) },
  ];
  const styleItems = () => [
    { label: 'Copy Style', sc: 'cmd+alt+c', scWeb: 'cmd+shift+alt+c', action: () => { { const o0 = App.selectedObjects()[0]; App.copiedSize = o0 && o0.type !== 'line' ? { w: o0.w, h: o0.h } : null; } App.copiedStyle = App.styleOf(App.selectedObjects()[0]); flash(tr('flash.styleCopied', { keys: I18n.keys(window.native ? '⌥⌘V' : '⌥⇧⌘V') })); App.listeners.forEach(fn => fn({ selection: true })); } },
    { label: 'Paste Style', sc: 'cmd+alt+v', scWeb: 'cmd+shift+alt+v', enabled: () => !!App.copiedStyle, action: () => window.PasteStyle ? PasteStyle.run() : (App.checkpoint(), App.selectedObjects().forEach(o => App.applyStyle(o, App.copiedStyle)), App.changed()) },
  ];
  const lockItem = () => App.selectedObjects().some(o => o.locked)
    ? { label: 'Unlock', sc: 'cmd+alt+l', action: () => App.lockSelection(false) }
    : { label: 'Lock', sc: 'cmd+l', action: () => App.lockSelection(true) };

  function shapeMenu(o, p) {
    return [
      { label: 'Edit Text', enabled: () => App.selection.length === 1, action: () => App.beginTextEdit(o) },
      { label: 'Add Connected Shape', enabled: () => !App.isLocked(o), action: () => App.diagramChild(o) },
      '-', ...editItems(),
      { label: 'Export Selection…', action: () => Exporter.open({ area: 'selection' }) }, '-',
      { label: 'Shape', sub: M.SHAPE_NAMES.map(n => ({ label: n, checked: o.shape === n, action: () => applyAll('shape', n) })) },
      { label: 'Size to Fit Text', enabled: () => !!o.text, action: () => { App.checkpoint(); App.selectedObjects().filter(x => x.type !== 'line' && !App.isLocked(x)).forEach(x => App.autosize(x)); App.changed(); } },
      { label: 'Rotate', sub: [0, 45, 90, 180, 270].map(a => ({ label: `${a}°`, checked: (o.rotation || 0) === a, action: () => applyAll('rotation', a) })) },
      ...arrangeItems(), lockItem(), '-', ...styleItems(), '-',
      { label: 'Inspect Object', sc: 'cmd+1', action: () => setInspectorTab('object') },
      { label: 'Inspect Properties', sc: 'cmd+2', action: () => setInspectorTab('properties') },
    ];
    void p;
  }
  function lineMenu(o, p) {
    const n = o.points.length;
    return [
      { label: 'Add Point Here', enabled: () => !App.isLocked(o), action: () => App.addLinePoint(o, p) },
      { label: 'Remove All Points', enabled: n > 2, action: () => App.straightenLine(o) },
      { label: 'Line Type', sub: LINE_TYPES.map(([v, l]) => ({ label: l, checked: o.lineType === v, action: () => App.setLineType(v, [o]) })) },
      { label: 'Head', sub: [['none', 'None'], ['filledArrow', 'Filled Arrow'], ['openArrow', 'Open Arrow'], ['hollowArrow', 'Hollow Arrow'], ['filledDiamond', 'Filled Diamond'], ['filledCircle', 'Filled Ball'], ['crowFoot', 'Crow’s Foot']].map(([v, l]) => ({ label: l, checked: o.head === v, action: () => applyAll('head', v) })) },
      { label: 'Reverse Direction', action: () => Commands.run('line.reverse') },
      { label: 'Detach Ends', enabled: !!(o.from || o.to) && !App.laidOut(o), action: () => { App.checkpoint(); if (o.from) App.detachEnd(o, 0); if (o.to) App.detachEnd(o, 1); App.changed(); } },
      '-',
      { label: o.text ? 'Edit Label' : 'Add Label', action: () => App.beginTextEdit(o) },
      '-', ...editItems(),
      { label: 'Export Selection…', action: () => Exporter.open({ area: 'selection' }) }, '-', ...arrangeItems(), lockItem(), '-', ...styleItems(), '-',
      { label: 'Inspect Line', sc: 'cmd+1', action: () => setInspectorTab('object') },
    ];
  }
  function pointMenu(o, i) {
    const n = o.points.length, end = i === 0 || i === n - 1;
    const pt = o.points[i];
    const curvy = o.lineType === 'curved' || o.lineType === 'bezier';
    return [
      { header: end ? (i === 0 ? 'Line Tail' : 'Line Head') : `Control Point ${i}` },
      { label: 'Delete Point', sc: 'backspace', enabled: !end, action: () => App.removeLinePoint(o, i) },
      { label: 'Sharp Corner', checked: !!pt.corner, enabled: curvy && !end, action: () => App.setLinePointCorner(true, o, i) },
      { label: 'Smooth', checked: curvy && !pt.corner, enabled: curvy && !end, action: () => App.setLinePointCorner(false, o, i) },
      { label: 'Retract Handles', enabled: o.lineType === 'bezier', action: () => { App.checkpoint(); M.ensureHandles(o, App.find); Object.assign(o.points[i].h, { ix: 0, iy: 0, ox: 0, oy: 0 }); o.points[i].corner = true; App.changed(); } },
      '-',
      { label: 'Detach from Shape', enabled: ((i === 0 && !!o.from) || (i === n - 1 && !!o.to)) && !App.laidOut(o), action: () => { App.checkpoint(); App.detachEnd(o, i === 0 ? 0 : 1); App.changed(); } },
      { label: 'Line Type', sub: LINE_TYPES.map(([v, l]) => ({ label: l, checked: o.lineType === v, action: () => App.setLineType(v, [o]) })) },
      { label: 'Remove All Points', enabled: n > 2, action: () => App.straightenLine(o) },
    ];
  }
  function canvasMenu(p) {
    const c = App.canvas();
    return [
      { label: 'Paste', sc: 'cmd+v', enabled: () => !!App.clipboard, action: () => App.paste() },
      { label: 'Select All', sc: 'cmd+a', action: () => App.selectAll() },
      '-',
      { label: 'New Shape Here', enabled: () => !!App.writableLayer(), action: () => { if (!App.writableLayer()) return; App.checkpoint(); const s = App.styles.shape; const o = App.addObject(App.makeShape(p.x - s.w / 2, p.y - s.h / 2, s.w, s.h)); App.selection = [o.id]; App.changed(); } },
      { label: 'New Text Here', enabled: () => !!App.writableLayer(), action: () => { if (!App.writableLayer()) return; App.checkpoint(); const t = App.addObject(App.makeShape(p.x, p.y - 10, 40, 20, 'text', { isText: true })); App.selection = [t.id]; App.changed(); App.beginTextEdit(t); } },
      { label: 'New Guide', sub: [
        { label: 'Horizontal Guide Here', action: () => { App.checkpoint(); c.guides.push({ axis: 'h', pos: p.y }); App.changed(); } },
        { label: 'Vertical Guide Here', action: () => { App.checkpoint(); c.guides.push({ axis: 'v', pos: p.x }); App.changed(); } },
      ] },
      '-',
      { label: 'Grid Lines', sc: "cmd+'", checked: c.grid.show, action: () => { c.grid.show = !c.grid.show; App.changed(); } },
      { label: 'Snap to Grid', checked: c.grid.snap, action: () => { c.grid.snap = !c.grid.snap; App.changed(); } },
      { label: 'Rulers', sc: 'cmd+r', checked: App.showRulers, action: () => toggleRulers() },
      { label: 'Canvas Size', sub: [
        { label: 'Flexible', checked: c.mode !== 'fixed', action: () => setCanvas('mode', 'flexible') },
        { label: 'Fixed', checked: c.mode === 'fixed', action: () => setCanvas('mode', 'fixed') },
      ] },
      { label: 'Zoom', sub: [
        { label: 'Zoom In', sc: 'cmd+=', action: () => App.setZoom(nextZoom(1)) },
        { label: 'Zoom Out', sc: 'cmd+-', action: () => App.setZoom(nextZoom(-1)) },
        { label: 'Actual Size', sc: 'cmd+0', action: () => App.setZoom(1) },
        { label: 'Zoom to Fit', sc: 'cmd+alt+0', action: () => App.zoomFit() },
      ] },
      '-',
      { label: 'Export Canvas…', action: () => Exporter.open({ area: 'canvas' }) },
      { label: 'Inspect Canvas', sc: 'cmd+3', action: () => setInspectorTab('canvas') },
    ];
  }
  function rulerMenu(axis, e) {
    const c = App.canvas();
    const p = App.toPage(e);
    return [
      { header: 'Ruler Units' },
      ...Object.entries(M.UNITS).map(([k, u]) => ({ label: u.label, checked: c.units === k, action: () => setCanvas('units', k) })),
      '-',
      { label: axis === 'h' ? 'New Vertical Guide Here' : 'New Horizontal Guide Here', action: () => { App.checkpoint(); c.guides.push(axis === 'h' ? { axis: 'v', pos: p.x } : { axis: 'h', pos: p.y }); App.changed(); } },
      { label: 'Remove All Guides', enabled: c.guides.length > 0, action: () => { App.checkpoint(); c.guides = []; App.changed(); } },
      '-',
      { label: 'Hide Rulers', sc: 'cmd+r', action: () => toggleRulers() },
    ];
  }
  function canvasRowMenu(ci) {
    const n = App.doc.canvases.length;
    return [
      { label: 'Rename Canvas', action: () => startRename(`.canvas-row[data-ci="${ci}"] [data-rename]`) },
      '-',
      { label: 'New Canvas', action: () => App.addCanvas() },
      { label: 'Duplicate Canvas', action: () => { App.switchCanvas(ci); App.duplicateCanvas(); } },
      { label: 'sb.deleteArea', enabled: n > 1, action: () => { App.switchCanvas(ci); App.deleteCanvas(); } },
      '-',
      { label: 'Move Up', enabled: ci > 0, action: () => moveCanvas(ci, -1) },
      { label: 'Move Down', enabled: ci < n - 1, action: () => moveCanvas(ci, 1) },
      '-',
      { label: 'Inspect Canvas', action: () => { App.switchCanvas(ci); setInspectorTab('canvas'); } },
    ];
  }
  function layerRowMenu(lid) {
    const c = App.canvas(), l = c.layers.find(x => x.id === lid), i = c.layers.indexOf(l);
    const toggle = (k) => () => { App.checkpoint(); l[k] = !l[k]; App.changed(); };
    return [
      { label: 'Rename Layer', action: () => startRename(`.layer-row[data-layer="${lid}"] [data-rename]`) },
      '-',
      { label: 'New Layer', action: () => { App.activeLayerId = lid; App.addLayer(); } },
      { label: 'Duplicate Layer', action: () => { App.activeLayerId = lid; App.duplicateLayer(); } },
      { label: 'sb.deleteLayer', enabled: c.layers.length > 1, action: () => { App.activeLayerId = lid; App.deleteLayer(); } },
      '-',
      { label: 'Move Up', enabled: i > 0, action: () => moveLayer(lid, -1) },
      { label: 'Move Down', enabled: i < c.layers.length - 1, action: () => moveLayer(lid, 1) },
      '-',
      { label: 'Visible', checked: l.visible, action: toggle('visible') },
      { label: 'Printable', checked: l.printable, action: toggle('printable') },
      { label: 'Locked', checked: l.locked, action: toggle('locked') },
      '-',
      { label: 'Select Objects in Layer', enabled: l.objects.length > 0 && !l.locked, action: () => App.select(l.objects.map(o => o.id)) },
      { label: 'Move Selection to This Layer', enabled: has, action: () => moveSelectionToLayer(lid) },
    ];
  }
  function objectRowMenu(id) {
    const o = App.find(id);
    if (!o) return [];
    if (!App.selection.includes(id)) App.select(id);
    return [
      { label: 'Rename', action: () => startRename(`.obj-row[data-obj="${id}"] [data-rename]`) },
      { label: 'Zoom to Object', action: () => Commands.run('view.zoomToSelection') },
      '-', ...editItems(), '-', ...arrangeItems(), lockItem(),
    ];
  }
  function paneMenu(paneEl) {
    const page = paneEl.parentElement;
    return [
      { label: 'Collapse Others', action: () => { $$('.pane', page).forEach(x => x.classList.toggle('collapsed', x !== paneEl)); savePanes(); } },
      { label: 'Expand All', action: () => { $$('.pane', page).forEach(x => x.classList.remove('collapsed')); savePanes(); } },
      { label: 'Collapse All', action: () => { $$('.pane', page).forEach(x => x.classList.add('collapsed')); savePanes(); } },
    ];
  }
  function stencilMenu(tile) {
    return [
      { label: `Place “${tile.dataset.name}” on Canvas`, action: () => { const sc = $('#scroller').getBoundingClientRect(); dropStencil(tile.dataset.sec, tile.dataset.name, App.toPage({ clientX: sc.left + sc.width / 2, clientY: sc.top + sc.height / 2 })); } },
      '-',
      { label: 'Expand All Folders', action: () => $$('.stencil-sec').forEach(x => x.classList.add('open')) },
      { label: 'Collapse All Folders', action: () => $$('.stencil-sec').forEach(x => x.classList.remove('open')) },
    ];
  }
  function toolbarMenu(e) {
    const tool = e.target.closest('.tool');
    const items = [];
    if (tool) {
      const t = App.TOOLS.find(x => x.id === tool.dataset.tool);
      items.push({ header: t.name }, { label: 'Select Tool', action: () => App.setTool(t.id) },
        { label: 'Keep Tool Selected', checked: App.tool === t.id && App.sticky, action: () => App.setTool(t.id, !(App.tool === t.id && App.sticky)) }, '-');
    }
    items.push(
      { label: 'Show All Tools', checked: !$('#tool-palette').classList.contains('collapsed'), action: () => $('.palette-toggle').click() },
      { label: App.showSidebar ? 'Hide Sidebar' : 'Show Sidebar', sc: 'cmd+alt+1', action: () => toggleSidebar() },
      { label: App.showInspector ? 'Hide Inspectors' : 'Show Inspectors', sc: 'cmd+shift+i', action: () => toggleInspector() },
      '-',
      { label: 'Customize Toolbar…', enabled: false },
    );
    return items;
  }

  function startRename(sel) {
    renderSidebar();
    const el = $(sel);
    if (el) el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  }
  function moveCanvas(ci, dir) {
    const cs = App.doc.canvases, j = ci + dir;
    if (j < 0 || j >= cs.length) return;
    App.checkpoint();
    const cur = App.canvas();
    [cs[ci], cs[j]] = [cs[j], cs[ci]];
    App.ci = cs.indexOf(cur);
    App.changed();
  }
  function moveLayer(lid, dir) {
    const ls = App.canvas().layers, i = ls.findIndex(l => l.id === lid), j = i + dir;
    if (j < 0 || j >= ls.length) return;
    App.checkpoint();
    [ls[i], ls[j]] = [ls[j], ls[i]];
    App.changed();
  }
  function moveSelectionToLayer(lid) {
    const target = App.canvas().layers.find(l => l.id === lid);
    const ids = new Set(App.selectedObjects().filter(o => !App.isLocked(o)).map(o => o.id));
    if (!target || target.locked || !ids.size) return;
    App.checkpoint();
    App.canvas().layers.forEach(l => {
      if (l === target) return;
      const moving = l.objects.filter(o => ids.has(o.id));
      l.objects = l.objects.filter(o => !ids.has(o.id));
      target.objects.push(...moving);
    });
    App.activeLayerId = lid;
    App.changed();
  }

  // Secondary-click menus are intentionally disabled throughout the editor.
  // The retired actions are inventoried in docs/NOTE_MENU_CONTESTUALI_2026-12-07.md.
  function onContextMenu(e) {
    e.preventDefault();
    closeMenus();
  }

  function loadSample() {
    App.checkpoint();
    const d = M.newDocument();
    d.title = tr('sample.title');
    const c = d.canvases[0];
    const L = c.layers[0];
    // the sample keeps white shapes and arrowheads, whatever the defaults for new objects
    const sh = (x, y, w, h, text, extra = {}) => Object.assign({ id: M.uid(), type: 'shape', shape: 'Rectangle', x, y, w, h, text, rotation: 0 }, M.defaultShapeStyle(), { fill: { type: 'solid', color: '#ffffff', color2: '#b8c8dc', angle: 90 } }, extra);
    const blue = { fill: { type: 'solid', color: '#e3eefc', color2: '#b8c8dc', angle: 90 }, stroke: { type: 'single', color: '#4a86d0', width: 1, pattern: 'solid' } };
    const start = sh(228, 60, 120, 44, tr('sample.start'), Object.assign({ radius: 22 }, M.clone(blue)));
    const read = sh(213, 150, 150, 60, tr('sample.read'), { shape: 'Parallelogram' });
    const dec = sh(218, 255, 140, 90, tr('sample.valid'), { shape: 'Diamond', fill: { type: 'solid', color: '#fff6d6', color2: '#fff', angle: 90 } });
    const proc = sh(213, 395, 150, 60, tr('sample.process'), M.clone(blue));
    const err = sh(418, 270, 120, 60, tr('sample.logError'), { shape: 'Document', fill: { type: 'solid', color: '#fde7e7', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#d05a5a', width: 1, pattern: 'solid' } });
    const db = sh(243, 500, 90, 80, tr('sample.store'), { shape: 'Cylinder', fill: { type: 'linear', color: '#f4f8fd', color2: '#c9dbf1', angle: 90 } });
    const note = sh(40, 380, 130, 90, tr('sample.note'), { shape: 'Note', fill: { type: 'solid', color: '#fff4a3', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#d6b400', width: 1, pattern: 'solid' }, textAlign: 'left', vAlign: 'top', font: Object.assign(M.defaultShapeStyle().font, { size: 11 }), shadow: { type: 'drop', color: '#000000', opacity: .2, blur: 5, distance: 3, angle: 270, spread: 0 } });
    const title = Object.assign(sh(40, 24, 160, 30, tr('sample.heading'), { isText: true }), M.defaultTextStyle(), { font: { family: 'Helvetica Neue', size: 22, color: '#1d1d1f', bold: true, italic: false }, isText: true, text: tr('sample.heading'), x: 40, y: 24, w: 140, h: 30 });
    const ln = (a, b, extra = {}) => Object.assign({ id: M.uid(), type: 'line', points: [M.center(a), M.center(b)], from: a.id, to: b.id }, M.defaultLineStyle(), { head: 'filledArrow' }, extra);
    L.objects.push(title, start, read, dec, proc, err, db, note,
      ln(start, read), ln(read, dec), ln(dec, proc, { text: tr('sample.yes') }), ln(dec, err, { text: tr('sample.no') }), ln(proc, db),
      ln(err, read, { lineType: 'curved', stroke: { type: 'single', color: '#d05a5a', width: 1, pattern: 'dash' } }));
    const c2 = M.newCanvas(tr('sample.notes'));
    d.canvases.push(c2);
    App.doc = d; App.ci = 0; App.selection = []; App.activeLayerId = c.layers[0].id;
    App.changed({ canvasSwitch: true });
  }

  // The language changed (Settings ▸ General, here or in another window): everything built once is written again;
  // the rest follows from refreshAll, whose caches include the language.
  function onLanguageChange() {
    closeMenus();
    $$('#menubar .mb-item').forEach(el => { el.textContent = menuLabel(MENUS[+el.dataset.i]); });
    $('#stencil-browser')?._render?.();
    App.syncWindow();
    if (App.guideMode) App.showGuideBar();
    App.render();
    refreshAll();
    if (window.ModernUI?.ready) { ModernUI.refresh(); ModernUI.context?.(); }
    window.StyleKit?.render?.();
    window.SelectMore?.refresh?.();
  }

  function refreshAll() {
    refreshToolbar(); renderSidebar(); refreshInspector(); refreshStatus(); syncNativeMenu();
    refreshScriptPalette();
  }

  /* =================== init =================== */
  window.UI = {
    parts: { INSPECTOR_COMMANDS, refreshScriptPalette, menuLabel, sidebarRevision:()=>[...collapsedGroups,'|',...collapsedCanvases,...collapsedLayers,sidebarSearch].join('|'), MENUS, renderSidebar, showLayers, refreshInspectorValues, setSidebarTab, setInspectorTab, applyAll, applyGeo, runCmd, dropStencil, buildStencils, stencilObjects, zoomToSelection, toggleRulers, refreshAreaBar, loadSample, objName, thumb, addGuide, showPrefs },
    handleShortcut, popupMenu, refreshAll, flash, shortcutOf, scLabel, eventCombo, normalize, ALL_SHORTCUTS,
    // Windows and Linux: the recent documents, which on the Mac are in File ▸ Open Recent
    async openRecent() {
      const list = await window.native.recent(), row = [...document.querySelectorAll('.command-row')].find(b => b.textContent.includes(tr('menu.file.openRecent')));
      const r = row ? row.getBoundingClientRect() : { left: 80, bottom: 80 };
      popupMenu([...(list.length ? list.map((name, i) => ({ label: name, action: () => window.native.openRecent(i) })) : [{ label: tr('native.noRecent'), enabled: false, action() {} }])], r.left, r.bottom);
    },
    refreshShortcuts() { if ($('.menubar')) buildMenubar(); syncNativeMenu(); },
    // What js/ui-inspector.js and js/ui-stencils.js take from here, and where they put their functions (impl).
    kit: { impl, $, $$, INSPECTOR_COMMANDS, buildStencils, collapsedPanes, esc, fmt, getPath, prefs, refreshAll, refreshToolbar, restoreDefaults, savePanes, savePrefs, setAsDefaults, setPath, ta, tr },
    init() {
      if (window.native) {
        document.body.classList.add('is-app');
        document.body.classList.toggle('is-mac', native.platform === 'darwin');
        native.onMenu(onNativeMenu);
      }
      document.body.classList.toggle('no-rulers', !App.showRulers);
      if (prefs.theme) document.documentElement.dataset.theme = prefs.theme;
      buildMenubar(); buildToolbar(); buildSidebar(); buildInspector(); buildStatus();
      sidebarEvents(); trayEvents(); canvasDropEvents();
      document.addEventListener('contextmenu', onContextMenu);
      // Esc closes an open popup/context menu before any other Escape handling (deselect, tool reset).
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && $('.popup-menu')) { closeMenus(); e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
      setInspectorTab(inspectorTab);
      let raf = 0;
      App.on((o) => {
        if (o.zoom) { refreshStatus(); return; }
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(refreshAll);
      });
      // update the sidebar selection highlight & inspector after selection changes
      refreshAll();
      I18n.onChange(onLanguageChange);
    },
  };
})();
