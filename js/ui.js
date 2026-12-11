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
  const menuLabel = (it) => { const l = typeof it === 'string' ? it : typeof it.label === 'function' ? it.label() : (it.label ?? it.header); return I18n.has(l) ? tr(l) : l; };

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
    return mods + (names[key] || key.toUpperCase());
  }
  function eventCombo(e) {
    let k = e.code;
    if (k.startsWith('Key')) k = k.slice(3).toLowerCase();
    else if (k.startsWith('Digit')) k = k.slice(5);
    else k = { Equal: '=', Minus: '-', Quote: "'", Semicolon: ';', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', Backspace: 'backspace', F2: 'f2', F3: 'f3', F4: 'f4' }[k] || k.toLowerCase();
    const mods = [];
    if (e.metaKey || e.ctrlKey) mods.push('cmd');
    if (e.shiftKey) mods.push('shift');
    if (e.altKey) mods.push('alt');
    return [...mods, k].join('+');
  }
  // Shortcut shown and accepted: in a browser some items use another key, because the browser takes theirs first.
  const shortcutOf = (it) => (!window.native && it.scWeb) || it.sc;
  const normalize = (sc) => { const p = sc.split('+'); const k = p.pop(); return [...['cmd', 'shift', 'alt'].filter(m => p.includes(m)), k].join('+'); };

  /* =================== menu bar =================== */
  const has = () => App.selection.length > 0;
  const fontToggle = (k) => () => applyAll(`font.${k}`, !App.targets()[0].font?.[k]);
  const MENUS = [
    { label: 'menu.segmento', bold: true, items: [
      { label: 'menu.segmento.aboutSegmento', action: () => about() },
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
      { label: 'menu.edit.undo', sc: 'cmd+z', edit: 'undo', enabled: () => M.History.undo.length > 0, action: () => App.undo() },
      { label: 'menu.edit.redo', sc: 'cmd+shift+z', edit: 'redo', enabled: () => M.History.redo.length > 0, action: () => App.redo() },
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
      { label: 'menu.format.copyStyle', sc: 'cmd+alt+c', scWeb: 'cmd+shift+alt+c', enabled: has, action: () => { App.copiedStyle = App.styleOf(App.selectedObjects()[0]); flash(tr('flash.styleCopied', { keys: window.native ? '⌥⌘V' : '⌥⇧⌘V' })); App.listeners.forEach(fn => fn({ selection: true })); } },
      { label: 'menu.format.pasteStyle', sc: 'cmd+alt+v', scWeb: 'cmd+shift+alt+v', enabled: () => has() && !!App.copiedStyle, action: () => { App.checkpoint(); App.selectedObjects().forEach(o => App.applyStyle(o, App.copiedStyle)); App.changed(); } },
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
      { label: 'menu.help.quickTour', action: () => about() },
    ] },
  ];
  // The menu items are the commands of js/commands.js: MENUS is only the menus' layout from now on (phase C2).
  Commands.adoptMenus(MENUS);
  // The inspector's generic buttons (data-cmd): commands too. Their code stays in runCmd until phase C6.
  const INSPECTOR_COMMANDS = {
    swapFill: 'fill.swapColors', swapLineEnds: 'line.swapEnds', reverseLine: 'line.reverse', flipH: 'shape.flipH', flipV: 'shape.flipV',
    setImage: 'image.set', removeImage: 'image.remove', setBg: 'canvas.setBackground', removeBg: 'canvas.removeBackground',
    setDefaults: 'style.setDefaults', restoreDefaults: 'style.restoreDefaults', removePoint: 'points.remove', editLabel: 'line.editLabel',
    retractHandles: 'points.retractHandles', pointCorner: 'points.corner', straighten: 'points.straighten', addData: 'data.add', combine: 'shape.combine',
  };
  for (const [name, id] of Object.entries(INSPECTOR_COMMANDS)) Commands.define(id, { group: 'inspector', run: () => runCmd(name) });
  // The rail's modes.
  Commands.define('edit.pointEditor', { label: 'rail.points', icon: 'polyline', group: 'edit', run: () => App.togglePointEdit() });
  Commands.define('view.guideMode', { label: 'rail.guides', icon: 'straighten', group: 'view', run: () => App.toggleGuideMode() });
  const ALL_SHORTCUTS = [];
  (function collect(items) { items.forEach(it => { if (it && it.sc && it.action && !(it.appOnly && !window.native)) ALL_SHORTCUTS.push(it); if (it && Array.isArray(it.sub)) collect(it.sub); }); })(MENUS.flatMap(m => m.items));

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
    if (window.native) return false; // the native menu bar handles key equivalents
    const combo = normalize(eventCombo(e));
    const it = ALL_SHORTCUTS.find(i => normalize(i.sc) === combo || (i.scWeb && normalize(i.scWeb) === combo));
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
      if (it.sc) o.accelerator = accel(it.sc);
      if (Array.isArray(it.sub)) o.submenu = conv(it.sub); else reg.set(id, it);
      return o;
    });
    const tpl = MENUS.map(m => ({ key: m.label, label: menuLabel(m), submenu: conv(m.items) }));
    nativeItems = reg;
    return tpl;
  }
  let menuTimer = 0, lastMenu = '';
  function syncNativeMenu() {
    if (!window.native) return;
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
      <button class="tb-btn" id="tb-sidebar" title="Hide/Show Sidebar (⌥⌘1)">${I.sidebar}</button>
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
        <button class="tb-btn" id="tb-front" title="Bring to Front (⇧⌘F)">${I.front}</button>
        <button class="tb-btn" id="tb-back" title="Send to Back (⇧⌘B)">${I.back}</button>
      </div>
      <button class="tb-btn" id="tb-export" title="Export… (⌥⌘E)">${I.share}</button>
      <button class="tb-btn" id="tb-stencils" title="Stencils">${I.stencils}</button>
      <button class="tb-btn" id="tb-inspect" title="Hide/Show Inspectors (⇧⌘I)">${I.inspect}</button>`;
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
      { name: 'Plain', style: { fill: { type: 'solid', color: '#ffffff', color2: '#b8c8dc', angle: 90 }, stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, radius: 0, shadow: { type: 'none', color: '#000000', opacity: .45, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Soft Blue', style: { fill: { type: 'solid', color: '#d7e8fb', color2: '#9cc3f2', angle: 90 }, stroke: { type: 'single', color: '#4a86d0', width: 1, pattern: 'solid', join: 'round', cap: 'round' }, radius: 8, shadow: { type: 'none', color: '#000000', opacity: .45, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Sunny Gradient', style: { fill: { type: 'linear', color: '#fff6c7', color2: '#ffd35b', angle: 90 }, stroke: { type: 'single', color: '#b98a00', width: 1, pattern: 'solid', join: 'round', cap: 'round' }, radius: 6, shadow: { type: 'drop', color: '#000000', opacity: .3, blur: 4, distance: 2, angle: 270, spread: 0 } } },
      { name: 'Dark', style: { fill: { type: 'solid', color: '#3a3f47', color2: '#22262b', angle: 90 }, stroke: { type: 'none', color: '#000000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, radius: 4, font: { family: 'Helvetica', size: 12, color: '#ffffff', bold: false, italic: false } } },
      { name: 'Dashed Outline', style: { fill: { type: 'none', color: '#ffffff', color2: '#ffffff', angle: 90 }, stroke: { type: 'single', color: '#666666', width: 1, pattern: 'dash', join: 'miter', cap: 'butt' }, radius: 0 } },
    ],
    line: [
      { name: 'Arrow', style: { lineType: 'straight', head: 'filledArrow', tail: 'none', stroke: { type: 'single', color: '#000000', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } } },
      { name: 'Orthogonal Arrow', style: { lineType: 'orthogonal', head: 'filledArrow', tail: 'none', radius: 6 } },
      { name: 'Curved', style: { lineType: 'curved', head: 'openArrow', tail: 'none' } },
      { name: 'Dashed Dependency', style: { lineType: 'straight', head: 'openArrow', tail: 'none', stroke: { type: 'single', color: '#555555', width: 1, pattern: 'dash', join: 'miter', cap: 'butt' } } },
      { name: 'UML Composition', style: { lineType: 'orthogonal', head: 'none', tail: 'filledDiamond' } },
    ],
    text: [
      { name: 'Body', style: { font: { family: 'Helvetica', size: 12, color: '#000000', bold: false, italic: false } } },
      { name: 'Title', style: { font: { family: 'Helvetica Neue', size: 24, color: '#000000', bold: true, italic: false } } },
      { name: 'Caption', style: { font: { family: 'Helvetica', size: 10, color: '#6b6b6b', bold: false, italic: true } } },
    ],
  };

  function refreshToolbar() {
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.toolbar();
    $$('#tool-palette .tool').forEach(b => {
      b.classList.toggle('active', b.dataset.tool === App.tool);
      b.classList.toggle('sticky', b.dataset.tool === App.tool && App.sticky);
    });
    $('#tb-sidebar').classList.toggle('on', App.showSidebar);
    $('#tb-inspect').classList.toggle('on', App.showInspector);
    $('.doc-name').textContent = App.doc.title;
    $('.doc-sub').textContent = [App.doc.canvases.length > 1 ? App.canvas().name : '', App.dirty ? 'Edited' : ''].filter(Boolean).join(' — ');
    // style well preview
    const kind = App.styleKind();
    const st = App.styles[kind];
    let prev;
    if (kind === 'line') {
      const ln = Object.assign(M.clone(st), { id: 'swl', points: [{ x: 4, y: 18 }, { x: 30, y: 4 }], from: null, to: null });
      prev = R.lineSVG(ln, { find: () => null, pfx: 'sw' });
    } else if (kind === 'text') {
      prev = `<text x="17" y="16" text-anchor="middle" font-family="${st.font.family}" font-size="14" font-weight="${st.font.bold ? 700 : 400}" fill="${st.font.color}">Aa</text>`;
    } else {
      const o = Object.assign(M.clone(st), { id: 'sws', x: 5, y: 3, w: 24, h: 16, text: '' });
      prev = R.shapeSVG(o, { pfx: 'sw' });
    }
    $('.sw-preview').innerHTML = `<svg viewBox="0 0 34 22" width="34" height="22">${prev}</svg>`;
  }

  function toggleSidebar() { if (window.ModernUI?.ready) { ModernUI.panel(ModernUI.panelName ? null : 'layers'); return; }  App.showSidebar = !App.showSidebar; document.body.classList.toggle('no-sidebar', !App.showSidebar); refreshToolbar(); setTimeout(() => App.drawRulers(), 0); }
  function toggleInspector() { if (window.ModernUI?.ready) { ModernUI.inspector(); return; }  App.showInspector = !App.showInspector; document.body.classList.toggle('no-inspector', !App.showInspector); refreshToolbar(); setTimeout(() => App.drawRulers(), 0); }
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
  function setSidebarTab(t) {
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.showSidebar(t);
    sidebarTab = t; prefs.sidebarTab = t; savePrefs();
    if (!App.showSidebar) toggleSidebar();
    $$('.sb-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    renderSidebar();
  }

  function objName(o) {
    if (o.name) return o.name;
    if (o.uml) return o.uml.name || tr('uml.kinds.class');
    if (o.text) return o.text.split('\n')[0].slice(0, 40);
    if (o.type === 'line') return tr('object.line');
    if (o.image && o.image.src) return tr('ins.image');
    if (o.sagoma && window.ShapeLib?.find(o.sagoma)) return ShapeLib.find(o.sagoma).name;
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

  function renderSidebar() {
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.sidebar();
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
          <label class="mini-well"><input type="color" value="${x.color || App.GUIDE_COLOR}"></label>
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
        if (e.shiftKey || e.metaKey) App.select(ids.every(id => App.selection.includes(id)) ? App.selection.filter(id => !ids.includes(id)) : [...App.selection, ...ids], false, { raw: true });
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
        if (e.shiftKey || e.metaKey) App.select(App.selection.includes(id) ? App.selection.filter(x => x !== id) : [...App.selection, id], false, { raw: true });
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
  const lab = (l) => I18n.has(l) ? ` data-i18n="${l}">${esc(tr(l))}` : `>${l}`;
  const opt = (list) => list.map(([v, l]) => l === '-' ? '<option disabled>──────────</option>' : `<option value="${v}"${lab(l)}</option>`).join('');
  const popup = (k, list, attr = 'k', cls = '') => `<select class="popup ${cls}" data-${attr}="${k}">${opt(list)}</select>`;
  const well = (k, attr = 'k') => `<label class="well"><input type="color" data-${attr}="${k}"><span></span></label>`;
  // a length of the drawing: shown and typed in the area's unit (data-len), stored in points
  const len = (k, attr = 'k', extra = '', pre = '') => num(k, '<i data-len-unit>pt</i>', attr, `data-len ${extra}`, pre);
  const num = (k, unit = 'pt', attr = 'k', extra = '', pre = '') => `<span class="num">${pre ? `<b class="axis">${pre}</b>` : ''}<input type="number" step="any" data-${attr}="${k}" ${extra}><span class="unit">${unit}</span><span class="stepper"><button data-step="1" tabindex="-1">▴</button><button data-step="-1" tabindex="-1">▾</button></span></span>`;
  const check = (k, label, attr = 'k') => `<label class="check"><input type="checkbox" data-${attr}="${k}"><span${lab(label)}</span></label>`;
  const seg = (k, items, attr = 'k') => `<span class="seg" data-seg-${attr}="${k}">${items.map(([v, icon, t]) => `<button data-v="${v}"${I18n.has(t) ? ta('title', t) : ` title="${t}"`}>${I[icon] || icon}</button>`).join('')}</span>`;
  const dial = (k, attr = 'k') => `<span class="dial" data-dial-${attr}="${k}"><i></i></span>`;
  // the controls of a shadow (outer or inner): colour, opacity, radius, distance, angle of the light, intensity
  const shadowRows = (k, name, cls) => {
    const what = tr(name === 'esterna' ? 'ins.shadowOuter' : 'ins.shadowInner'), aria = (k2) => `aria-label="${esc(tr(k2, { what }))}"`;
    const range = (key, min, max, step, label) => `<span class="slider-wrap"><input type="range" min="${min}" max="${max}" step="${step}" data-k="${k}.${key}" ${aria(label)}></span>`;
    return row('ins.color', `${well(`${k}.color`)}${swatches(`${k}.color`)}`, cls) +
      row('ins.opacity', `${range('opacity', 0, 1, 0.01, 'ins.aria.shadowOpacity')}<output class="range-out" data-pct></output>`, cls) +
      row('ins.radius', `${range('blur', 0, 40, 0.5, 'ins.aria.shadowRadius')}${num(`${k}.blur`, 'pt', 'k', `min="0" ${aria('ins.aria.shadowRadiusPt')}`)}`, cls) +
      row('ins.distance', `${range('distance', 0, 40, 0.5, 'ins.aria.shadowDistance')}${num(`${k}.distance`, 'pt', 'k', `min="0" ${aria('ins.aria.shadowDistancePt')}`)}`, cls) +
      row('ins.angle', `${dial(`${k}.angle`)}${num(`${k}.angle`, '°', 'k', `${aria('ins.aria.shadowAngle')} title="${esc(tr('ins.shadowAngleTitle'))}"`)}`, cls) +
      row('ins.intensity', `${range('spread', 0, 1, 0.01, 'ins.aria.shadowIntensity')}<output class="range-out" data-pct></output>`, cls);
  };
  // the colour palette next to a colour well, as for fill and stroke
  const swatches = (key) => `<span class="swatches" data-swatch="${key}">${SWATCHES.map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('')}</span>`;
  const row = (label, html, cls = '') => `<div class="irow ${cls}"><span class="ilabel"${lab(label)}</span><span class="ictl">${html}</span></div>`;
  const pane = (id, title, icon, body, forWhat = 'any') =>
    `<section class="pane${collapsedPanes.has(id) ? ' collapsed' : ''}" data-pane="${id}" data-for="${forWhat}">
      <header><span class="disc">▸</span><span class="pane-icon">${I[icon]}</span><span class="pane-title"${lab(title)}</span><span class="pane-summary"></span></header>
      <div class="pane-body">${body}</div></section>`;

  const FILL_TYPES = [['none', 'No Fill'], ['solid', 'Solid'], ['linear', 'Linear Gradient'], ['radial', 'Radial Gradient'], ['doubleLinear', 'Double Linear Gradient'], ['stipple', 'Stipple']];
  const STROKE_TYPES = [['none', 'No Stroke'], ['single', 'Single Stroke'], ['double', 'Double Stroke']];
  const PATTERNS = [['solid', '────────'], ['dash', '─ ─ ─ ─ ─'], ['longdash', '── ── ──'], ['dot', '· · · · · · ·'], ['dashdot', '─ · ─ · ─'], ['fine', '- - - - - - -']];
  const HEADS = [['none', 'None'], ['filledArrow', 'Filled Arrow'], ['openArrow', 'Open Arrow'], ['sharpArrow', 'Sharp Arrow'], ['hollowArrow', 'Hollow Arrow'], ['filledDiamond', 'Filled Diamond'], ['openDiamond', 'Open Diamond'], ['filledCircle', 'Filled Ball'], ['openCircle', 'Open Ball'], ['bar', 'Bar'], ['crowFoot', 'Crow’s Foot'], ['one', 'One'], ['zeroOrOne', 'Zero or one'], ['oneOrMany', 'One or many'], ['zeroOrMany', 'Zero or many']];
  const FONTS = ['Helvetica', 'Helvetica Neue', 'Arial', 'Avenir Next', 'Futura', 'Gill Sans', 'Georgia', 'Times New Roman', 'Palatino', 'Menlo', 'Courier New', 'American Typewriter', 'Marker Felt', 'Chalkboard SE', 'Optima', 'Verdana'];
  const SWATCHES = ['#000000', '#434343', '#7f7f7f', '#b7b7b7', '#e0e0e0', '#ffffff', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e'];

  function buildInspector() {
    const ins = $('#inspector');
    const unit = '<span class="geo-unit">pt</span>';
    void unit;
    const objectTab = [
      pane('fill', 'ins.fill', 'pFill',
        row('', popup('fill.type', FILL_TYPES)) +
        row('ins.color', `${well('fill.color')}<span class="swatches" data-swatch="fill.color">${SWATCHES.map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('')}</span>`, 'fill-color') +
        row('ins.second', `<span class="well-stack">${well('fill.color2')}<button class="mini-btn" data-cmd="swapFill" data-i18n-title="ins.swapColors">${I.swap}</button></span><span class="swatches" data-swatch="fill.color2">${SWATCHES.map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('')}</span>`, 'when-gradient') +
        row('ins.angle', `${dial('fill.angle')}${num('fill.angle', '°')}`, 'when-angle') +
        row('ins.opacity', `<span class="slider-wrap"><input type="range" min="0" max="1" step="0.05" data-k="fill.opacity" data-i18n-aria-label="ins.aria.fillOpacity"></span><output class="range-out" data-pct></output>`, 'when-fill'), 'shape'),
      pane('stroke', 'ins.stroke', 'pStroke',
        row('', popup('stroke.type', STROKE_TYPES)) +
        row('ins.color', `${well('stroke.color')}<span class="swatches" data-swatch="stroke.color">${SWATCHES.map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('')}</span>`) +
        row('ins.width', `<span class="slider-wrap"><input type="range" min="0" max="20" step="0.1" data-k="stroke.width" data-i18n-aria-label="ins.strokeWidth"></span>${num('stroke.width', 'pt', 'k', 'min="0" data-i18n-aria-label="ins.strokeWidthInPoints"')}`) +
        row('ins.pattern', popup('stroke.pattern', PATTERNS, 'k', 'mono')) +
        row('ins.joins', seg('stroke.join', [['miter', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 16 V4 H16" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="miter"/></svg>', 'ins.miter'], ['round', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 16 V4 H16" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg>', 'ins.round'], ['bevel', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 16 V4 H16" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="bevel"/></svg>', 'ins.bevel']]) +
          seg('stroke.cap', [['butt', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="butt"/></svg>', 'ins.buttCap'], ['round', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>', 'ins.roundCap'], ['square', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="square"/></svg>', 'ins.squareCap']])), 'shape line'),
      pane('textshadow', 'ins.textShadow', 'pShadow',
        row('', popup('textShadow.type', [['none', 'ins.none'], ['drop', 'ins.underTheText']])) +
        row('ins.color', `${well('textShadow.color')}${swatches('textShadow.color')}`, 'when-text-shadow') +
        row('ins.opacity', `<span class="slider-wrap"><input type="range" min="0" max="1" step="0.05" data-k="textShadow.opacity" data-i18n-aria-label="ins.aria.textShadowOpacity"></span><output class="range-out" data-pct></output>`, 'when-text-shadow') +
        row('ins.blur', num('textShadow.blur', 'pt', 'k', 'min="0" data-i18n-aria-label="ins.aria.textShadowBlur"'), 'when-text-shadow') +
        row('ins.offset', `${num('textShadow.dx', 'pt', 'k', 'data-i18n-aria-label="ins.aria.textShadowDx"', 'X')}${num('textShadow.dy', 'pt', 'k', 'data-i18n-aria-label="ins.aria.textShadowDy"', 'Y')}`, 'when-text-shadow'), 'shape'),
      pane('shadow', 'ins.shadow', 'pShadow',
        `<div class="sh-title" data-i18n="ins.outer"></div>` +
        row('', popup('shadow.type', [['none', 'ins.none'], ['drop', 'ins.behindTheObjects'], ['front', 'ins.inFrontOfTheObjects']]).replace('<select', '<select data-i18n-aria-label="ins.outerShadow"')) +
        shadowRows('shadow', 'esterna', 'when-shadow') +
        `<div class="sh-title shape-only" data-i18n="ins.inner"></div>` +
        row('', popup('innerShadow.type', [['none', 'ins.none'], ['inner', 'ins.insideTheShapeMultiply']]).replace('<select', '<select data-i18n-aria-label="ins.innerShadow"'), 'shape-only') +
        shadowRows('innerShadow', 'interna', 'when-inner-shadow'), 'shape line'),
      pane('shape', 'ins.shape', 'pShape',
        `<div class="shape-picker">${M.SHAPE_NAMES.map(n => `<button data-shape="${n}" title="${M.SHAPE_LABELS[n] || n}"><svg viewBox="-2 -2 24 20" width="26" height="22"><path d="${M.SHAPES[n](20, 16, n === 'Rectangle' ? 0 : 0)}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>`).join('')}</div>` +
        row('ins.cornerRounding', len('radius', 'k', 'min="0" data-i18n-aria-label="ins.cornerRounding2"'), 'when-corners label-above') +
        `<div class="irow multi-only"><span class="ilabel"></span><span class="ictl"><button class="push" data-cmd="combine" data-i18n="ins.combineShapes"></button></span></div>`, 'shape'),
      pane('line', 'ins.line', 'pLine',
        row('ins.type', popup('lineType', [['straight', 'ins.straight'], ['curved', 'ins.curved'], ['orthogonal', 'ins.orthogonal'], ['bezier', 'ins.bezier']])) +
        row('ins.tail', `${popup('tail', HEADS)}`) +
        row('ins.head', `${popup('head', HEADS)}`) +
        row('', `<button class="push" data-cmd="reverseLine">${I.swap} Reverse</button>`) +
        row('', `<button class="push" data-cmd="editLabel" data-i18n="ins.addEditLabel"></button>`, 'single-line') +
        row('ins.headSize', `<span class="slider-wrap"><input type="range" min="0.5" max="3" step="0.1" data-k="headScale"></span>`) +
        row('ins.cornerRadius', len('radius', 'k', 'min="0"'), 'when-ortho') +
        row('ins.points', `<span class="point-info muted"></span>`, 'single-line') +
        row('', `<button class="push" data-cmd="removePoint" data-i18n="ins.removePoint"></button><button class="push" data-cmd="pointCorner" data-i18n="ins.makeSharp"></button><button class="push" data-cmd="straighten" data-i18n="ins.removeAll"></button>`, 'single-line') +
        row('', `<button class="push" data-cmd="retractHandles" data-i18n-title="ins.selectAPointOfTheLine" data-i18n="ins.retractPointHandles"></button>`, 'single-line') +
        `<p class="hint single-line" data-i18n="ins.clickASelectedLineToAdd"></p>`, 'line'),
      pane('image', 'ins.image', 'pImage',
        row('', `<button class="push" data-cmd="setImage" data-i18n="ins.setImage"></button><button class="push" data-cmd="removeImage" data-i18n="ins.remove"></button>`) +
        row('ins.placement', seg('image.placement', [['natural', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="16" height="16" fill="none" stroke="currentColor"/><rect x="6" y="6" width="8" height="8" fill="currentColor"/></svg>', 'ins.naturalSize'], ['stretch', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="16" height="16" fill="currentColor"/></svg>', 'ins.stretch'], ['tile', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="7" height="7" fill="currentColor"/><rect x="11" y="2" width="7" height="7" fill="currentColor"/><rect x="2" y="11" width="7" height="7" fill="currentColor"/><rect x="11" y="11" width="7" height="7" fill="currentColor"/></svg>', 'ins.tile']])) +
        row('ins.opacity', `<span class="slider-wrap"><input type="range" min="0" max="1" step="0.05" data-k="image.opacity"></span><output class="range-out" data-pct></output>`) +
        row('ins.zoom', `<span class="slider-wrap"><input type="range" min="0.1" max="3" step="0.05" data-k="image.scale"></span><output class="range-out" data-pct></output>`), 'shape'),
      pane('font', 'ins.text', 'pFont',
        row('', `<select class="popup" data-k="font.family">${FONTS.map(f => `<option value="${f}" style="font-family:'${f}'">${f}</option>`).join('')}</select>`) +
        row('', `${num('font.size', 'pt', 'k', 'min="1"')}${well('font.color')}` +
          `<span class="seg toggles"><button data-toggle="font.bold" data-i18n-title="ins.bold"><b>B</b></button><button data-toggle="font.italic" data-i18n-title="ins.italic"><i style="font-family:Georgia">I</i></button><button data-toggle="font.underline" data-i18n-title="ins.underline"><u>U</u></button></span>`) +
        row('', check('textEnvelope', 'ins.envelopeDistortionTheTextFillsThe'), 'when-not-line'), 'shape line'),
      pane('textpos', 'ins.textPosition', 'pTextPos',
        row('ins.alignment', seg('textAlign', [['left', 'tLeft', 'ins.left'], ['center', 'tCenter', 'ins.center'], ['right', 'tRight', 'ins.right'], ['justify', 'tJustify', 'ins.justified']])) +
        row('ins.vertical', seg('vAlign', [['top', 'vTop', 'ins.top'], ['middle', 'vMiddle', 'ins.middle'], ['bottom', 'vBottom', 'ins.bottom']])) +
        row('ins.text', popup('textFit', [['overflow', 'ins.overflow'], ['crop', 'ins.clipToShape'], ['resize', 'ins.resizeShapeToFit']])) +
        row('', check('wrap', 'ins.wrapToShape')) +
        row('ins.innerMargins', `<span class="pad-pair"><span class="pad-l" data-i18n-title="ins.horizontalMarginLeftAndRight">↔</span>${num('textPaddingX', 'pt', 'k', 'min="0" step="1" placeholder="4" data-i18n-aria-label="ins.horizontalInnerMargin"')}<span class="pad-l" data-i18n-title="ins.verticalMarginTopAndBottom">↕</span>${num('textPaddingY', 'pt', 'k', 'min="0" step="1" placeholder="4" data-i18n-aria-label="ins.verticalInnerMargin"')}</span>`, 'label-above'), 'shape'),
      pane('typo', 'ins.typography', 'pFont',
        row('ins.spacingTracking', `<span class="slider-wrap"><input type="range" min="-200" max="500" step="5" data-k="font.tracking" data-i18n-aria-label="ins.tracking"></span>${num('font.tracking', '‰', 'k', 'step="5" data-i18n-aria-label="ins.trackingInThousandthsOfAnEm"')}`, 'label-above') +
        row('', check('font.kerning', 'ins.fontKerningAutomatic')) +
        row('ins.pairKerning', `<div class="kern-pairs" data-kern-list></div>`, 'label-above') +
        row('', `<input class="kern-new" data-kern-new maxlength="2" placeholder="AV" data-i18n-aria-label="ins.letterPair"><span class="num"><input type="number" step="5" data-kern-val value="-50" data-i18n-aria-label="ins.kerningInThousandthsOfAnEm"><span class="unit">‰</span></span><button class="push" data-kern-add data-i18n="ins.add"></button>`) +
        `<p class="hint" data-i18n="ins.whileEditingTheTextAndBetween"></p>`, 'shape'),
      pane('geometry', 'ins.geometry', 'pGeometry',
        row('ins.position', `${num('x', '<i data-len-unit>pt</i>', 'geo', '', 'X')}${num('y', '<i data-len-unit>pt</i>', 'geo', '', 'Y')}`) +
        row('ins.size', `${num('w', '<i data-len-unit>pt</i>', 'geo', '', 'W')}${num('h', '<i data-len-unit>pt</i>', 'geo', '', 'H')}`, 'shape-only') +
        row('', check('keepAspect', 'ins.maintainAspectRatio'), 'shape-only not-diagram') +
        row('ins.rotation', `${dial('rotation')}${num('rotation', '°')}`, 'shape-only not-diagram') +
        row('ins.flip', `<span class="seg"><button data-cmd="flipH" data-i18n-title="ins.flipHorizontal">${I.flipH}</button><button data-cmd="flipV" data-i18n-title="ins.flipVertical">${I.flipV}</button></span>`, 'shape-only not-diagram'), 'any'),
      pane('align', 'ins.alignment', 'pAlign',
        row('ins.alignTo', popup('alignTo', [['shape', 'ins.firstSelectedObject'], ['canvas', 'ins.area']], 'pref')) +
        `<div class="align-grid">
          <button data-align="left" data-i18n-title="ins.alignLeftEdges">${I.alLeft}</button><button data-align="hcenter" data-i18n-title="ins.alignHorizontalCenters">${I.alHCenter}</button><button data-align="right" data-i18n-title="ins.alignRightEdges">${I.alRight}</button>
          <button data-align="spreadH" data-i18n-title="ins.spreadHorizontally">${I.spreadH}</button>
          <button data-align="top" data-i18n-title="ins.alignTopEdges">${I.alTop}</button><button data-align="vcenter" data-i18n-title="ins.alignVerticalCenters">${I.alVCenter}</button><button data-align="bottom" data-i18n-title="ins.alignBottomEdges">${I.alBottom}</button>
          <button data-align="spreadV" data-i18n-title="ins.spreadVertically">${I.spreadV}</button></div>`, 'selected'),
    ].join('');

    const propertiesTab = [
      pane('connections', 'ins.connections', 'pConnect',
        row('', check('allowConnections', 'ins.allowConnectionsFromLines')) +
        row('', check('labelLines', 'ins.allowShapesToBecomeLabels')) +
        row('ins.magnets', popup('magnets', [['0', 'ins.noMagnets'], ['4', 'ins.fourSides'], ['corners', 'ins.fourCorners'], ['8', 'ins.eightAround'], ['12', 'ins.twelveAround'], ['16', 'ins.sixteenAround'], ['vertices', 'ins.shapeVertices'], ['vertices-sides', 'ins.verticesAndSides'], ['lr', 'ins.leftAndRightDense'], ['tb', 'ins.topAndBottomDense']])), 'shape'),
      pane('action', 'ins.linksAndActions', 'pAction',
        row('ins.onClick', popup('action.type', [['none', 'ins.doesNothing'], ['url', 'ins.opensAURL'], ['canvas', 'ins.jumpsToArea'], ['next', 'ins.jumpsToNextArea'], ['prev', 'ins.jumpsToPreviousArea'], ['layer', 'ins.showsOrHidesALayer']])) +
        row('ins.url', `<input class="field" type="text" placeholder="https://" data-k="action.url">`, 'when-url') +
        row('ins.area', `<select class="popup" data-k="action.canvas" data-choices="canvases"></select>`, 'when-canvas') +
        row('ins.layer', `<select class="popup" data-k="action.layer" data-choices="layers"></select>`, 'when-layer') +
        `<p class="hint" data-i18n="ins.tryTheActionsWithTheBrowse"></p>`, 'selected'),
      pane('note', 'ins.notes', 'pNote', `<textarea class="field area" data-k="notes" data-i18n-placeholder="ins.aNoteAboutThisObject"></textarea>`, 'selected'),
      pane('data', 'ins.objectData', 'pData',
        row('ins.name', `<input class="field" type="text" data-k="name" data-i18n-placeholder="ins.objectName">`) +
        `<div class="kv" id="kv"></div><div class="kv-btns"><button class="mini-btn" data-cmd="addData">${I.plus}</button></div>`, 'selected'),
    ].join('');

    const canvasTab = [
      pane('csize', 'ins.size', 'pCanvasSize',
        row('ins.mode', popup('mode', [['flexible', 'ins.flexible'], ['fixed', 'ins.fixed']], 'ck')) +
        row('ins.pages', `${num('pagesX', '↔', 'ck', 'min="1" step="1"')}${num('pagesY', '↕', 'ck', 'min="1" step="1"')}`, 'when-fixed') +
        row('ins.size', `<span class="readout" id="canvas-size-readout"></span>`) +
        row('', check('showPageBreaks', 'ins.showPageBreaks', 'ck'), 'when-fixed') +
        `<p class="hint when-flexible" data-i18n="ins.aFlexibleAreaIsASingle"></p>`, 'canvas'),
      pane('cfill', 'ins.background', 'pBackground',
        row('', popup('fill.type', [['solid', 'ins.solid'], ['none', 'ins.transparent']], 'ck')) +
        row('ins.color', `${well('fill.color', 'ck')}<span class="swatches" data-swatch-c="fill.color">${['#ffffff', '#f7f3e8', '#eef4fb', '#f1f8ee', '#2b2f36'].map(c => `<i style="background:${c}" data-c="${c}"></i>`).join('')}</span>`), 'canvas'),
      pane('bgimage', 'ins.backgroundImage', 'pImage',
        row('', `<button class="push" data-cmd="setBg" data-i18n="ins.setImage"></button><button class="push" data-cmd="removeBg" data-i18n="ins.remove"></button>`) +
        row('ins.opacity', `<span class="slider-wrap"><input type="range" min="0" max="1" step="0.05" data-ck="background.opacity"></span><output class="range-out" data-pct></output>`), 'canvas'),
      pane('units', 'ins.units', 'pUnits',
        row('ins.rulerUnits', popup('units', Object.entries(M.UNITS).map(([k, u]) => [k, `${u.label} (${u.abbr})`]), 'ck')) +
        row('ins.scale', `<span class="scale-eq">1 <i data-len-unit>pt</i> =</span>${num('scale', 'px', 'ck', 'min="0.001" data-i18n-aria-label="ins.pixelsPerUnit"')}`) +
        `<p class="hint" data-i18n="ins.howManyDrawingPixelsAt100"></p>`, 'canvas'),
      pane('grid', 'ins.grid', 'pGrid',
        row('ins.majorSpacing', len('grid.major', 'ck', 'min="0.01"')) +
        row('ins.minorSteps', num('grid.minor', '', 'ck', 'min="1" step="1"')) +
        row('', check('grid.show', 'ins.showGridLines', 'ck')) +
        row('', check('grid.showMajor', 'ins.majorLines', 'ck')) +
        row('', check('grid.snap', 'ins.snapToGrid', 'ck')) +
        row('', check('grid.front', 'ins.gridInFront', 'ck')) +
        row('', check('grid.print', 'ins.printGrid', 'ck')), 'canvas'),
      pane('cdata', 'ins.areaData', 'pData',
        row('ins.name', `<input class="field" type="text" data-ck="name">`) +
        `<textarea class="field area" data-ck="notes" data-i18n-placeholder="ins.areaNote"></textarea>`, 'canvas'),
    ].join('');

    const documentTab = [

      pane('margins', 'ins.margins', 'pMargins',
        row('', check('margins.usePrinter', 'ins.usePrinterMargins', 'dk')) +
        row('ins.topBottom', `${len('margins.top', 'dk')}${len('margins.bottom', 'dk')}`) +
        row('ins.leftRight', `${len('margins.left', 'dk')}${len('margins.right', 'dk')}`), 'document'),
      pane('defaults', 'ins.defaultSettings', 'gear',
        `<p class="hint" style="margin-top:4px" data-i18n="ins.newDocumentsStartAsABlank"></p>` +
        row('', `<button class="push primary" data-cmd="setDefaults" data-i18n="ins.setCurrentAsDefault"></button>`) +
        row('', `<button class="push" data-cmd="restoreDefaults" data-i18n="ins.restoreFactoryDefaults"></button>`) +
        `<p class="hint defaults-info"></p>`, 'document'),
      pane('docdata', 'ins.documentData', 'pDocData',
        row('ins.title', `<input class="field" type="text" data-dk="title">`) +
        row('ins.subject', `<input class="field" type="text" data-dk="info.subject">`) +
        row('ins.authors', `<input class="field" type="text" data-dk="info.authors">`) +
        row('ins.version', `<input class="field" type="text" data-dk="info.version">`) +
        row('ins.copyright', `<input class="field" type="text" data-dk="info.copyright">`) +
        `<textarea class="field area" data-dk="info.description" data-i18n-placeholder="ins.description"></textarea>`, 'document'),
    ].join('');

    ins.innerHTML = `
      <div class="ins-tabs">
        <button data-tab="object" data-i18n-title="ins.object1">${I.tabObject}</button>
        <button data-tab="properties" data-i18n-title="ins.properties2">${I.tabProperties}</button>
        <button data-tab="canvas" data-i18n-title="ins.area3">${I.tabCanvas}</button>
        <button data-tab="document" data-i18n-title="ins.document4">${I.tabDocument}</button>
        <button data-tab="stencils" data-i18n-title="ins.stencils5">${I.tabStencils}</button>
      </div>
      <div class="ins-heading" id="ins-heading"></div>
      <div class="ins-scroll">
        <div class="ins-page" data-page="object">${objectTab}</div>
        <div class="ins-page" data-page="properties">${propertiesTab}</div>
        <div class="ins-page" data-page="canvas">${canvasTab}</div>
        <div class="ins-page" data-page="document">${documentTab}</div>
        <div class="ins-page" data-page="stencils" id="stencil-browser"></div>
      </div>
      <div class="style-tray" id="style-tray"></div>`;

    I18n.apply(ins);
    $$('.ins-tabs button', ins).forEach(b => b.onclick = () => setInspectorTab(b.dataset.tab));
    ins.addEventListener('click', (e) => {
      const h = e.target.closest('.pane > header');
      if (h) {
        const p = h.parentElement;
        if (e.altKey) $$('.pane', p.parentElement).forEach(x => x.classList.toggle('collapsed', x !== p));
        else if (e.shiftKey) { const c = !p.classList.contains('collapsed'); $$('.pane', p.parentElement).forEach(x => x.classList.toggle('collapsed', c)); }
        else p.classList.toggle('collapsed');
        savePanes();
      }
    });
    bindInspector(ins);
    buildStencils();
  }

  function setInspectorTab(t) {
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.inspect(t);
    inspectorTab = t; prefs.inspectorTab = t; savePrefs();
    if (!App.showInspector) toggleInspector();
    $$('.ins-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    $$('.ins-page').forEach(p => p.classList.toggle('active', p.dataset.page === t));
    refreshInspector();
  }

  // ---- applying values ----
  function setObjectValue(o,path,value){
    if (path.startsWith('innerShadow')) { if (o.type === 'line') return; if (!o.innerShadow) o.innerShadow = M.clone(M.INNER_SHADOW); }
    if (path.startsWith('shadow.') && !o.shadow) o.shadow = M.clone(M.SHADOW);
    setPath(o,path,value);
    if(path==='linkEndSizes'&&value&&o.head!==undefined)o.tailScale=o.headScale||1;
    if(o.linkEndSizes&&['headScale','tailScale'].includes(path))o[path==='headScale'?'tailScale':'headScale']=value;
  }
  function applyAll(path, value) {
    if(['headScale','tailScale'].includes(path))value=Math.max(.5,Math.min(3,Number(value)||1));
    if(path==='stroke.width')value=Math.max(0,Number(value)||0);
    if(path==='font.lineHeight')value=Math.max(.5,Math.min(4,Number(value)||1.2));
    const ts = App.targets();
    const editable = ts.filter(o => o.id.startsWith('style-') || Kinds.can(o, 'modify'));
    if (!editable.length) return;
    const isStyle = editable[0].id.startsWith('style-');
    if (!isStyle) App.checkpoint();
    const diagramShapesOnly = !!(App.selectedDiagram && App.selectedDiagram());
    editable.forEach(o => {
      if (path.startsWith('fill') && o.type === 'line') return;
      if (diagramShapesOnly && path.startsWith('shadow') && o.type === 'line') return;
      if (getPath(o, path.split('.')[0]) === undefined && path.includes('.') && !['action', 'image', 'font', 'innerShadow'].includes(path.split('.')[0])) return;
      if (path.startsWith('font') && !o.font) o.font = M.clone(M.defaultShapeStyle().font);
      if (path === 'lineType' && value === 'bezier' && o.type === 'line' && o.points && o.points.length > 1 && o.lineType !== 'bezier') { o.lineType = 'curved'; M.ensureHandles(o, App.find); }
      if (path === 'shape' && o.type !== 'line') delete o.sagoma; // a built-in shape: no longer a custom one
      if (['magnets', 'shape'].includes(path) && o.type !== 'line' && !isStyle) App.keepMagnets(o, () => setObjectValue(o, path, value));
      else if (path === 'labelMode' && o.type === 'line' && !isStyle) {
        // pinned: the label keeps its place (or sits just above the line); leader: it starts up and to the right of the anchor
        const before = o.text ? R.lineLabelBox(o, App.find) : null;
        setObjectValue(o, path, value);
        if (before && value === 'leader') { delete o.labelAt; const b = R.lineLabelBox(o, App.find); o.labelAt = { x: b.cx, y: b.cy }; }
        if (before && value === 'pinned') { const A = R.labelAnchor(o, App.find), dx = before.cx - A.x, dy = before.cy - A.y, ux = Math.cos(A.a), uy = Math.sin(A.a); o.labelOffset = { t: dx * ux + dy * uy, n: dx * uy - dy * ux }; if (Math.hypot(dx, dy) < 1) delete o.labelOffset; }
      }
      else setObjectValue(o, path, value);
      if (path === 'textFit' && value === 'resize' && o.type !== 'line') App.autosize(o, !o.isText);
      if ((path.startsWith('font') || /^textPadding[XY]?$/.test(path)) && M.autoText(o)) App.autosize(o);
    });
    if (isStyle) refreshAll(); else App.changed();
  }
  function applyGeo(k, v) {
    const dh = App.selectedDiagram && App.selectedDiagram();
    if (dh) { // a complex object: X and Y move it whole, W and H spread or tighten it (as the corner of its frame)
      const b = Layout.bounds(dh); if (!b || dh.locked) return;
      const val = v * M.measure(App.canvas()).f;
      App.checkpoint();
      if (k === 'x' || k === 'y') App.shiftDiagram(dh, k === 'x' ? val - b.x : 0, k === 'y' ? val - b.y : 0);
      else Layout.fit(dh, k === 'w' ? Math.max(20, val) : b.w, k === 'h' ? Math.max(20, val) : b.h);
      App.changed(); return;
    }
    const ts = App.selectedObjects().filter(o => !App.isLocked(o));
    if (!ts.length) return;
    const f = M.measure(App.canvas()).f;
    App.checkpoint();
    ts.forEach(o => {
      const val = v * f;
      if (o.type === 'line') {
        const bb = M.bbox([o], App.find);
        if (k === 'x') App.moveObjects([o], val - bb.x, 0);
        if (k === 'y') App.moveObjects([o], 0, val - bb.y);
        return;
      }
      if ((k === 'w' || k === 'h') && o.keepAspect) {
        const ar = o.w / o.h;
        if (k === 'w') { o.w = Math.max(1, val); o.h = o.w / ar; } else { o.h = Math.max(1, val); o.w = o.h * ar; }
      } else o[k] = (k === 'w' || k === 'h') ? Math.max(1, val) : val;
    });
    App.changed();
  }

  function bindInspector(ins) {
    const valOf = (el) => el.type === 'checkbox' ? el.checked : (el.type === 'number' || el.type === 'range') ? parseFloat(el.value) * (el.dataset.len !== undefined ? lenF(el) : 1) : el.value;
    // kerning pairs
    const kernTargets = () => App.selectedObjects().filter(o => o.type !== 'line' && !App.isLocked(o));
    ins.addEventListener('click', (e) => {
      if (e.target.closest('[data-kern-add]')) {
        const pair = $('[data-kern-new]', ins).value, v = +$('[data-kern-val]', ins).value;
        if ([...pair].length !== 2 || !v || !kernTargets().length) return;
        App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, v)); $('[data-kern-new]', ins).value = ''; App.changed();
      }
      const del = e.target.closest('[data-kern-del]');
      if (del) { const pair = del.closest('[data-pair]').dataset.pair; App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, 0)); App.changed(); }
    });
    ins.addEventListener('change', (e) => {
      const el = e.target;
      el._typing = false;
      if (el.matches('[data-kern-pair-val]')) { const pair = el.closest('[data-pair]').dataset.pair; App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, +el.value)); el.blur(); App.changed(); return; }
      if (el.matches('[data-kern-new], [data-kern-val]')) return;
      if (ins._liveEdit?.element === el) {
        const wasStyle=ins._liveEdit.isStyle;ins._liveEdit=null;
        if(wasStyle)refreshAll();else App.changed();refreshInspectorValues();return;
      }
      if (el.dataset.k) {
        let v = valOf(el);
        if (el.type === 'number' && isNaN(v)) return;
        if (el.dataset.k === 'magnets' && v !== '' && !isNaN(+v)) v = +v;
        applyAll(el.dataset.k, v);
        if(el.type==='number'){const actual=common(App.targets(),el.dataset.k);if(typeof actual==='number')el.value=fmt(el.dataset.len !== undefined ? actual / lenF(el) : actual);}
      } else if (el.dataset.geo) { const v = parseFloat(el.value); if (!isNaN(v)) applyGeo(el.dataset.geo, v); }
      else if (el.dataset.ck) { setCanvas(el.dataset.ck, valOf(el)); }
      else if (el.dataset.dk) { App.checkpoint(); setPath(App.doc, el.dataset.dk, valOf(el)); App.changed(); }
      else if (el.dataset.pref) { prefs[el.dataset.pref] = el.value; savePrefs(); }
      else if (el.closest('.kv')) saveKV();
    });
    // live updates for color wells and sliders
    ins.addEventListener('input', (e) => {
      const el = e.target;
      if (el.tagName === 'INPUT' && !['color', 'range', 'checkbox'].includes(el.type)) el._typing = true;
      if ((el.type === 'color' || el.type === 'range') && (el.dataset.k || el.dataset.ck)) {
        if (ins._liveEdit?.element !== el) {
          ins._liveEdit={element:el,isStyle:!el.dataset.ck&&App.targets().every(o=>o.id.startsWith('style-'))};
          if (App.selectedObjects().length || el.dataset.ck) App.checkpoint();
        }
        const v = el.type === 'range' ? parseFloat(el.value) : el.value;
        if (el.dataset.k) {
          App.targets().filter(o => o.id.startsWith('style-') || !App.isLocked(o)).forEach(o => { if (!(el.dataset.k.startsWith('fill') && o.type === 'line') && !(el.dataset.k.startsWith('shadow') && o.type === 'line' && App.selectedDiagram && App.selectedDiagram())) setObjectValue(o, el.dataset.k, v); });
        } else { setPath(canvasTarget(), el.dataset.ck, v); inheritanceAfterEdit(el.dataset.ck); }
        App.render();
        if(App.selectedObjects().length||el.dataset.ck)App.setDirty(true);
        refreshToolbar(); refreshInspectorValues();
      }
    });
    ins.addEventListener('click', (e) => {
      const st = e.target.closest('[data-step]');
      if (st) {
        const inp = st.closest('.num').querySelector('input');
        const step = parseFloat(inp.step) > 0 ? parseFloat(inp.step) : 1;
        const cur = parseFloat(inp.value) || 0;
        let v = cur + (+st.dataset.step) * (e.shiftKey ? step * 10 : step);
        if (inp.min !== '' && v < parseFloat(inp.min)) v = parseFloat(inp.min);
        inp.value = fmt(v);
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      const sb = e.target.closest('.seg button[data-v]');
      if (sb) {
        const segEl = sb.closest('.seg');
        if (segEl.dataset.segK) applyAll(segEl.dataset.segK, sb.dataset.v);
        if (segEl.dataset.segCk) setCanvas(segEl.dataset.segCk, sb.dataset.v);
        return;
      }
      const tg = e.target.closest('[data-toggle]');
      if (tg) { applyAll(tg.dataset.toggle, !tg.classList.contains('on')); return; }
      const sw = e.target.closest('.swatches i');
      if (sw) {
        const s = sw.parentElement;
        if (s.dataset.swatch) { if (s.dataset.swatch === 'fill.color' && App.targets()[0].fill?.type === 'none') applyAll('fill.type', 'solid'); applyAll(s.dataset.swatch, sw.dataset.c); }
        else setCanvas(s.dataset.swatchC, sw.dataset.c);
        return;
      }
      const sp = e.target.closest('[data-shape]');
      if (sp) { if (sp.dataset.sagoma) { window.ShapeLib?.applySelection(sp.dataset.sagoma); return; } applyAll('shape', sp.dataset.shape); return; }
      const al = e.target.closest('[data-align]');
      if (al) { App.align(al.dataset.align, prefs.alignTo === 'canvas'); return; }
      const cmd = e.target.closest('[data-cmd]');
      if (cmd) { const id = INSPECTOR_COMMANDS[cmd.dataset.cmd]; if (id) Commands.run(id); else runCmd(cmd.dataset.cmd); }
    });
    // Commit direct numeric entries on focus exit too (including scripted/accessibility input).
    ins.addEventListener('focusout',e=>{
      const el=e.target;if(el.type!=='number'||!el.dataset.k||el.value==='')return;
      const value=Number(el.value);if(!Number.isFinite(value))return;
      if(common(App.targets(),el.dataset.k)!==value)el.dispatchEvent(new Event('change',{bubbles:true}));
    });
    // rotary dials
    ins.addEventListener('pointerdown', (e) => {
      const d = e.target.closest('.dial');
      if (!d) return;
      e.preventDefault();
      const key = d.dataset.dialK || d.dataset.dialCk;
      const r = d.getBoundingClientRect();
      let first = true;
      const move = (ev) => {
        let a = Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        a = Math.round((a + 360) % 360);
        if (first) { App.checkpoint(); first = false; }
        App.targets().filter(o => o.id.startsWith('style-') || !App.isLocked(o)).forEach(o => setPath(o, key, a));
        d.querySelector('i').style.transform = `rotate(${a}deg)`;
        App.render(); refreshInspectorValues();
      };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); App.changed(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
      move(e);
    });
    // arrow keys in number fields step values
    ins.addEventListener('keydown', (e) => {
      if (e.target.type === 'number' && e.key === 'Enter') { e.target.dispatchEvent(new Event('change', { bubbles: true })); e.target.blur(); }
    });
  }
  // With "Documento" selected, the area controls edit the Document's master values.
  const editingMaster = () => window.ModernUI?.entity === 'document';
  // points per unit for a length field: the Document's unit for its margins, the edited area (or master) for its settings, else the area
  function lenF(el) { return M.measure(el.dataset.dk ? M.ensureInheritance(App.doc).master : el.dataset.ck ? canvasTarget() : App.canvas()).f; }
  const canvasTarget = () => editingMaster() ? M.ensureInheritance(App.doc).master : App.canvas();
  // After an edit: a master change reaches every area that inherits it; an area edit makes that section its own.
  function inheritanceAfterEdit(path) {
    const section = M.sectionOf(path); if (!section) return;
    if (editingMaster()) M.applyMaster(App.doc);
    else { M.ensureInheritance(App.doc); App.canvas().inherit[section] = false; }
  }
  function setCanvas(path, v) {
    App.checkpoint();
    if (path === 'units') { M.setUnits(canvasTarget(), v); inheritanceAfterEdit(path); App.changed(); return; }
    if (path === 'scale') { const t = canvasTarget(); if (!(v > 0)) return; const real = M.UNITS[t.units]?.f || 1; if (Math.abs(v - real) < 1e-9) delete t.scale; else t.scale = v; inheritanceAfterEdit(path); App.changed(); return; }
    if (editingMaster()) {
      const m = canvasTarget();
      if (path === 'pagesX' || path === 'pagesY') { v = Math.max(1, Math.round(v)); m[path] = v; m[path === 'pagesX' ? 'minPagesX' : 'minPagesY'] = v; }
      else setPath(m, path, v);
      if (path === 'mode' && v === 'flexible') { m.minPagesX = m.pagesX = 1; m.minPagesY = m.pagesY = 1; }
      inheritanceAfterEdit(path); App.changed(); return;
    }
    const c = App.canvas();
    if (path === 'pagesX' || path === 'pagesY') {
      v = Math.max(1, Math.round(v));
      if (path === 'pagesX') c.minPagesX = v; else c.minPagesY = v;
      if (c.mode === 'fixed') { c[path] = v; c.width = c.pagesX * M.PAGE_W; c.height = c.pagesY * M.PAGE_H; }
    } else setPath(c, path, v);
    if (path === 'mode' && v === 'fixed') { c.minPagesX = c.pagesX; c.minPagesY = c.pagesY; }
    if (path === 'mode' && v === 'flexible') { c.minPagesX = 1; c.minPagesY = 1; }
    inheritanceAfterEdit(path);
    App.changed();
  }

  function runCmd(cmd) {
    const sel = App.selectedObjects().filter(o => !App.isLocked(o));
    const editable = App.targets().filter(o => !App.isLocked(o));
    if (['swapFill', 'reverseLine', 'flipH', 'flipV', 'setImage', 'removeImage', 'addData'].includes(cmd) && !editable.length) return;
    switch (cmd) {
      case 'swapFill': { App.checkpoint(); editable.forEach(o => { if (o.fill) [o.fill.color, o.fill.color2] = [o.fill.color2, o.fill.color]; }); App.changed(); refreshAll(); break; }
      case 'swapLineEnds': {
        const lines=editable.filter(o=>o.type==='line');if(!lines.length)return;
        App.checkpoint();for(const o of lines){[o.head,o.tail]=[o.tail,o.head];[o.headScale,o.tailScale]=[o.tailScale||1,o.headScale||1];}App.changed();break;
      }
      case 'reverseLine': {
        App.checkpoint();
        editable.filter(o => o.type === 'line').forEach(o => {
          if (o.points) { o.points.reverse(); o.points.forEach(p => { if (p.h) [p.h.ix, p.h.iy, p.h.ox, p.h.oy] = [p.h.ox, p.h.oy, p.h.ix, p.h.iy]; }); }
          [o.from, o.to] = [o.to, o.from];
          [o.head, o.tail] = [o.tail, o.head];
          if (o.umlEnds) { const { from, to } = o.umlEnds; o.umlEnds = {}; if (to) o.umlEnds.from = to; if (from) o.umlEnds.to = from; } // the ends stay with their classes
          if(o.labelPosition!==undefined)o.labelPosition=1-o.labelPosition;
        });
        App.changed(); refreshAll(); break;
      }
      case 'flipH': case 'flipV': {
        App.checkpoint(); const k = cmd; sel.forEach(o => { if (o.type !== 'line') o[k] = !o[k]; }); App.changed(); break;
      }
      case 'setImage': {
        const doc = App.doc, targets = editable.filter(o => o.type !== 'line');
        pickImage((src, nw, nh) => {
          if (App.doc !== doc) return;
          const current = targets.filter(o => !App.isLocked(o) &&
            (App.find(o.id) === o || Object.values(App.styles).includes(o)));
          if (!current.length) return;
          App.checkpoint();
          current.forEach(o => { o.image = { src, nw, nh, placement: 'stretch', opacity: 1, scale: 1 }; });
          App.changed();
        });
        break;
      }
      case 'removeImage': App.checkpoint(); editable.forEach(o => { delete o.image; }); App.changed(); break;
      case 'setBg': pickImage((src) => { App.checkpoint(); App.canvas().background = { src, opacity: 1, mode: 'fit' }; App.changed(); }); break;
      case 'removeBg': App.checkpoint(); delete App.canvas().background; App.changed(); break;
      case 'setDefaults': setAsDefaults(); break;
      case 'restoreDefaults': restoreDefaults(); break;
      case 'removePoint': App.removeLinePoint(); break;
      case 'editLabel': App.beginTextEdit(App.selectedLine()); break;
      case 'retractHandles': { App.retractLineHandles(); break; }
      case 'pointCorner': { const l = App.selectedLine(); if (l && App.selPoint) App.setLinePointCorner(!l.points[App.selPoint.index].corner); break; }
      case 'straighten': App.straightenLine(); break;
      case 'addData': { const o = sel[0]; if (!o) return; App.checkpoint(); o.data = o.data || []; o.data.push({ k: '', v: '' }); App.changed(); break; }
      case 'combine': {
        App.combineShapes('union');
        break;
      }
    }
  }
  function pickImage(cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { const img = new Image(); img.onload = () => cb(rd.result, img.naturalWidth, img.naturalHeight); img.src = rd.result; };
      rd.readAsDataURL(f);
    };
    inp.click();
  }
  function saveKV() {
    const o = App.selectedObjects()[0]; if (!o || App.isLocked(o)) return;
    App.checkpoint();
    o.data = $$('#kv .kv-row').map(r => ({ k: r.querySelector('.k').value, v: r.querySelector('.v').value })).filter(x => x.k || x.v);
    App.changed();
  }

  // ---- refreshing ----
  function common(objs, path) {
    const vals = objs.map(o => {const value=getPath(o,path);if(value===undefined&&path==='fill.opacity'&&o.fill)return 1;/* opaque until set */return value===undefined&&o.type==='line'&&path.startsWith('font.')?getPath(M.defaultShapeStyle(),path):value;});
    const defined = vals.filter(v => v !== undefined);
    if (!defined.length) return undefined;
    return defined.every(v => v === defined[0]) ? defined[0] : '__mixed__';
  }
  function refreshInspector() {
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.inspector();
    const ins = $('#inspector'); if (!ins) return;
    const sel = App.selectedObjects();
    const ts = App.targets();
    const kinds = new Set(ts.map(o => o.type === 'line' ? 'line' : 'shape'));
    const heading = $('#ins-heading');
    const tabName = { object: 'Object', properties: 'Properties', canvas: 'Canvas', document: 'Document', stencils: 'Stencils' }[inspectorTab];
    if (inspectorTab === 'object' || inspectorTab === 'properties') {
      heading.innerHTML = sel.length
        ? `<b>${tabName}</b><span>${sel.length === 1 ? esc(objName(sel[0])) : `${sel.length} objects selected`}</span>`
        : `<b>${tabName}</b><span class="muted">No selection — editing the ${App.styleKind()} tool style</span>`;
    } else if (inspectorTab === 'canvas') heading.innerHTML = `<b>Canvas</b><span>${esc(App.canvas().name)}</span>`;
    else if (inspectorTab === 'document') heading.innerHTML = `<b>Document</b><span>${esc(App.doc.title)}</span>`;
    else heading.innerHTML = `<b>Stencils</b><span class="muted">Drag items onto the canvas</span>`;

    $$('.pane', ins).forEach(p => {
      const f = p.dataset.for.split(' ');
      let show = true;
      if (f.includes('selected')) show = sel.length > 0;
      else if (f.includes('shape') || f.includes('line')) show = [...kinds].some(k => f.includes(k));
      p.classList.toggle('hidden', !show);
      p.classList.toggle('multi', sel.length > 1);
    });
    refreshInspectorValues();
  }

  function refreshInspectorValues() {
    const ins = $('#inspector'); if (!ins) return;
    const ts = App.targets();
    const sel = App.selectedObjects();
    const c = App.canvas();
    const u = M.measure(c);
    const targetKey=ts.map(o=>o.id).join('|'),selectionChanged=ins._valueTargets!==targetKey;ins._valueTargets=targetKey;
    const setCtl = (el, v) => {
      if (!selectionChanged && el === document.activeElement && el._typing && !['checkbox','color','range'].includes(el.type) && el.tagName !== 'SELECT') return; // keep what the user is typing
      if (el.type === 'checkbox') { el.checked = v === true || (v === undefined && ['allowConnections', 'font.kerning'].includes(el.dataset.k)); el.indeterminate = v === '__mixed__'; }
      else if (el.type === 'color') { el.value = v && v !== '__mixed__' ? v : '#000000'; el.parentElement.classList.toggle('mixed', v === '__mixed__'); el.parentElement.style.setProperty('--c', el.value); }
      else if (v === '__mixed__') { el.value = ''; if (el.tagName === 'SELECT') el.selectedIndex = -1; }
      else if (v === undefined) { el.value = el.tagName === 'SELECT' ? (el.options[0] && el.options[0].value) : ''; }
      else el.value = typeof v === 'number' ? fmt(el.dataset.len !== undefined ? v / lenF(el) : v) : v;
    };
    // links point to areas and layers by id (renaming keeps them); the menus list the document's areas and the area's layers
    $$('select[data-choices]', ins).forEach(el => {
      const list = el.dataset.choices === 'canvases' ? App.doc.canvases.map(c => [c.id, c.name]) : App.canvas().layers.map(l => [l.id, l.name]);
      const key = JSON.stringify(list), q = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      if (el._choices !== key) { el._choices = key; el.innerHTML = '<option value="">—</option>' + list.map(([v, n]) => `<option value="${q(v)}">${q(n)}</option>`).join(''); }
    });
    $$('[data-k]', ins).forEach(el => setCtl(el, common(ts, el.dataset.k)));
    const ct = canvasTarget();
    $$('[data-ck]', ins).forEach(el => setCtl(el, getPath(ct, el.dataset.ck)));
    $$('[data-dk]', ins).forEach(el => setCtl(el, getPath(App.doc, el.dataset.dk)));
    $$('[data-ck="scale"]', ins).forEach(el => setCtl(el, M.measure(ct).f));
    $$('output[data-pct]', ins).forEach(o => { const r = o.previousElementSibling?.querySelector('input[type="range"]'); o.textContent = r && r.value !== '' ? `${Math.round(+r.value * 100)} %` : ''; }); // without a scale of its own: the unit's real size
    $$('[data-len-unit]', ins).forEach(el => { const dk = el.closest('.num')?.querySelector('[data-dk]'); el.textContent = M.measure(dk ? M.ensureInheritance(App.doc).master : el.closest('[data-pane="units"],[data-pane="grid"]') ? ct : c).abbr; });
    $$('[data-pref]', ins).forEach(el => { el.value = prefs[el.dataset.pref] || el.options[0].value; });
    $$('.swatches[data-swatch]', ins).forEach(s=>{const color=common(ts,s.dataset.swatch);$$('i',s).forEach(i=>i.classList.toggle('on',i.dataset.c===color));});
    $$('.seg[data-seg-k]', ins).forEach(s => { const v = common(ts, s.dataset.segK); $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
    $$('.seg[data-seg-ck]', ins).forEach(s => { const v = getPath(ct, s.dataset.segCk); $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
    $$('[data-toggle]', ins).forEach(b => b.classList.toggle('on', common(ts, b.dataset.toggle) === true));
    $$('.dial', ins).forEach(d => { const v = d.dataset.dialK ? common(ts, d.dataset.dialK) : getPath(c, d.dataset.dialCk); d.querySelector('i').style.transform = `rotate(${typeof v === 'number' ? v : 0}deg)`; });
    { const sg = common(ts, 'sagoma'), cur = sg ? 'sagoma:' + sg : common(ts, 'shape'); $$('[data-shape]', ins).forEach(b => b.classList.toggle('on', cur === b.dataset.shape)); }

    // geometry in canvas units
    const geoTargets = sel.length ? sel : [], geoDiagram = App.selectedDiagram && App.selectedDiagram(), geoBox = geoDiagram && Layout.bounds(geoDiagram);
    $$('[data-geo]', ins).forEach(el => {
      const k = el.dataset.geo;
      if (!geoTargets.length) { el.value = ''; el.disabled = true; return; }
      el.disabled = false;
      if (geoBox) { if (el !== document.activeElement) el.value = fmt(geoBox[k] / u.f); el.placeholder = ''; return; } // a complex object: its box
      const vals = geoTargets.map(o => o.type === 'line' ? (M.bbox([o], App.find) || {})[k] : o[k]);
      const same = vals.every(v => Math.abs(v - vals[0]) < 1e-6);
      if (el !== document.activeElement) el.value = same ? fmt(vals[0] / u.f) : '';
      el.placeholder = same ? '' : '--';
    });
    $$('.ins-page[data-page="canvas"] .num .unit, .ins-page[data-page="object"] [data-pane="geometry"] .geo-unit', ins).forEach(() => {});
    const di = $('.defaults-info', ins);
    if (di) di.textContent = App.defaults ? tr('ins.defaultsSaved', { date: new Date(App.defaults.saved || Date.now()).toLocaleString(I18n.locale) }) : tr('ins.defaultsFactory');
    $$('[data-cmd="restoreDefaults"]', ins).forEach(b => { b.disabled = !App.defaults; });
    if (editingMaster()) { const mu = M.measure(ct); $('#canvas-size-readout').textContent = `${fmt(ct.pagesX * M.PAGE_W / mu.f)} × ${fmt(ct.pagesY * M.PAGE_H / mu.f)} ${mu.abbr}`; }
    else $('#canvas-size-readout').textContent = `${fmt(c.width / u.f)} × ${fmt(c.height / u.f)} ${u.abbr}`;

    // conditional rows
    const fillType = common(ts, 'fill.type');
    $$('.when-gradient', ins).forEach(r => r.classList.toggle('hidden', !['linear', 'radial', 'doubleLinear', 'stipple'].includes(fillType)));
    $$('.when-angle', ins).forEach(r => r.classList.toggle('hidden', !['linear', 'doubleLinear'].includes(fillType)));
    $$('.fill-color', ins).forEach(r => r.classList.toggle('dim', fillType === 'none'));
    $$('.when-fill', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(fillType)));
    $$('.when-text-shadow', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(common(ts, 'textShadow.type'))));
    $$('.when-shadow', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(common(ts, 'shadow.type'))));
    $$('.when-inner-shadow', ins).forEach(r => r.classList.toggle('hidden', (nl => !nl.length || common(nl, 'innerShadow.type') !== 'inner')(ts.filter(o => o.type !== 'line'))));
    $$('.when-ortho', ins).forEach(r => r.classList.toggle('hidden', common(ts, 'lineType') !== 'orthogonal'));
    { // kerning pairs of the selected shape or text
      const kl = $('[data-kern-list]', ins), one = ts.length === 1 && ts[0].type !== 'line' ? ts[0] : null, pairs = (one && one.kernPairs) || {};
      const key = JSON.stringify([one && one.id, pairs]);
      if (kl && kl._key !== key && !(kl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) {
        kl._key = key;
        kl.innerHTML = Object.keys(pairs).length ? Object.entries(pairs).map(([p, v]) => `<span class="kern-pair" data-pair="${R.esc(p)}"><b>${R.esc(p)}</b><input type="number" step="5" data-kern-pair-val value="${v}" aria-label="${R.esc(tr('ins.kernPair', { pair: p }))}"><span class="unit">‰</span><button class="icon-btn" data-kern-del title="${R.esc(tr('ins.kernPairDelete'))}" aria-label="${R.esc(tr('ins.kernPairDeleteNamed', { pair: p }))}">×</button></span>`).join('') : `<span class="muted">${esc(tr('ins.noKernPairs'))}</span>`;
      }
    }
    $$('.when-not-line', ins).forEach(r => r.classList.toggle('hidden', !ts.length || ts.some(o => o.type === 'line')));
    { // with the envelope the text fills the shape: its size no longer matters
      const env = ts.length > 0 && ts.every(o => o.type !== 'line' && o.textEnvelope);
      $$('[data-k="font.size"]', ins).forEach(el => { el.disabled = env; el.title = env ? tr('ins.envelopeSizeHint') : ''; });
    }
    $$('.when-label-path', ins).forEach(r => r.classList.toggle('hidden', common(ts, 'labelMode') !== 'path'));
    $$('.when-label-anchor', ins).forEach(r => r.classList.toggle('hidden', !['pinned', 'leader'].includes(common(ts, 'labelMode'))));
    // corner rounding only applies to shapes with corners (polygons, rectangles, Custom outlines with corner points)
    { const shapes = ts.filter(o => o.type !== 'line' && !String(o.id).startsWith('style-')), ok = !shapes.length || shapes.some(o => M.hasCorners(o));
      $$('.when-corners', ins).forEach(r => { r.classList.toggle('disabled-row', !ok); r.title = ok ? '' : tr('ins.noCorners'); $$('input', r).forEach(i => { i.disabled = !ok; }); }); }
    const at = common(ts, 'action.type');
    $$('.when-url', ins).forEach(r => r.classList.toggle('hidden', at !== 'url'));
    $$('.when-canvas', ins).forEach(r => r.classList.toggle('hidden', at !== 'canvas'));
    $$('.when-layer', ins).forEach(r => r.classList.toggle('hidden', at !== 'layer'));
    const onlyLines = ts.every(o => o.type === 'line');
    $$('.single-line', ins).forEach(r => r.classList.toggle('hidden', !App.selectedLine()));
    $$('.shape-only', ins).forEach(r => r.classList.toggle('hidden', onlyLines));
    { const dg = App.selectedDiagram && App.selectedDiagram(); $$('.not-diagram', ins).forEach(r => r.classList.toggle('hidden', onlyLines || !!dg)); } // a complex object: no rotation, flip, aspect
    $$('.multi-only', ins).forEach(r => r.classList.toggle('hidden', sel.length < 2));
    $$('.when-fixed', ins).forEach(r => r.classList.toggle('hidden', ct.mode !== 'fixed'));
    $$('.when-flexible', ins).forEach(r => r.classList.toggle('hidden', ct.mode === 'fixed'));
    const sl = App.selectedLine(), sp = sl && App.selPoint;
    const midSel = sp && sp.index > 0 && sp.index < sl.points.length - 1;
    const setDis = (cmd, off) => $$(`[data-cmd="${cmd}"]`, ins).forEach(b => { b.disabled = off; });
    setDis('removePoint', !midSel);
    setDis('retractHandles', !sp || !sl || sl.lineType !== 'bezier' || App.isLocked(sl));
    $$('[data-cmd="retractHandles"]', ins).forEach(b => { b.hidden = !sl || sl.lineType !== 'bezier'; b.closest('.irow').hidden = b.hidden; });
    setDis('pointCorner', !sp || !sl || sl.lineType === 'straight' || sl.lineType === 'orthogonal');
    setDis('straighten', !sl || sl.points.length < 3);
    $$('[data-cmd="pointCorner"]', ins).forEach(b => { b.textContent = sp && sl && sl.points[sp.index] && sl.points[sp.index].corner ? tr('ins.makeSmooth') : tr('ins.makeSharp'); });
    $$('.point-info', ins).forEach(el => { el.textContent = sl ? tr(sl.points.length === 3 ? 'ins.midPoint1' : 'ins.midPoints', { n: sl.points.length - 2 }) + (sp ? tr('ins.pointSelected', { n: sp.index + 1 }) : '') : ''; });

    // pane summaries (shown in the header, like .graffle's collapsed panes)
    const t0 = ts[0];
    const sumSwatch = (col) => `<i class="sum-swatch" style="background:${col}"></i>`;
    const summaries = {
      fill: t0.fill ? (t0.fill.type === 'none' ? esc(tr('ins.sum.none')) : sumSwatch(t0.fill.color)) : '',
      stroke: t0.stroke ? (t0.stroke.type === 'none' ? esc(tr('ins.sum.none')) : `${fmt(t0.stroke.width)} pt ${sumSwatch(t0.stroke.color)}`) : '',
      shadow: (() => { const out = t0.shadow && t0.shadow.type && t0.shadow.type !== 'none', inn = t0.type !== 'line' && t0.innerShadow?.type === 'inner'; return esc(out && inn ? tr('ins.sum.outerInner') : out ? tr('ins.outer') : inn ? tr('ins.inner') : t0.shadow || t0.innerShadow ? tr('ins.none') : ''); })(),
      shape: t0.shape ? esc(M.shapeLabel(t0.shape)) : '',
      line: t0.lineType ? esc(I18n.has('ins.' + t0.lineType) ? tr('ins.' + t0.lineType) : t0.lineType) : '',
      font: t0.font ? `${t0.font.family} ${t0.font.size}` : '',
      geometry: sel.length === 1 && sel[0].type !== 'line' ? `${fmt(sel[0].w / u.f)} × ${fmt(sel[0].h / u.f)} ${u.abbr}` : '',
      csize: c.mode === 'fixed' ? tr(c.pagesX * c.pagesY > 1 ? 'ins.sum.pages' : 'ins.sum.page', { n: c.pagesX * c.pagesY }) : tr('ins.flexible'),
      units: M.measure(canvasTarget()).abbr,
      grid: tr(c.grid.show ? 'ins.sum.gridShown' : 'ins.sum.gridHidden'),
      cfill: sumSwatch(c.fill.color),
    };
    $$('.pane', ins).forEach(p => { $('.pane-summary', p).innerHTML = summaries[p.dataset.pane] || ''; });

    // key/value table
    const kv = $('#kv');
    if (kv && !kv.contains(document.activeElement)) {
      const o = sel[0];
      kv.innerHTML = o ? `<div class="kv-head"><span>${esc(tr('ins.kvKey'))}</span><span>${esc(tr('ins.kvValue'))}</span></div>` + (o.data || []).map(d => `<div class="kv-row"><input class="field k" value="${esc(d.k)}"><input class="field v" value="${esc(d.v)}"></div>`).join('') : '';
    }
    refreshStyleTray();
  }

  /* =================== style tray =================== */
  const TRAY = [
    { id: 'all', label: 'Summary', keys: ['fill', 'stroke', 'shadow', 'font', 'textAlign', 'vAlign', 'radius', 'lineType', 'head', 'tail'] },
    { id: 'fill', label: 'Fill', keys: ['fill'] },
    { id: 'stroke', label: 'Stroke', keys: ['stroke', 'radius'] },
    { id: 'shadow', label: 'Shadow', keys: ['shadow'] },
    { id: 'shape', label: 'Shape', keys: ['shape'] },
    { id: 'font', label: 'Font', keys: ['font'] },
    { id: 'textpos', label: 'Text Position', keys: ['textAlign', 'vAlign'] },
  ];
  function refreshStyleTray() {
    const tray = $('#style-tray'); if (!tray) return;
    const o = App.targets()[0];
    const isLine = o.type === 'line';
    const sample = (inner) => `<svg viewBox="0 0 30 30" width="30" height="30">${inner}</svg>`;
    const f = o.fill || { type: 'none' }, s = o.stroke, sh = o.shadow, ft = o.font || M.defaultShapeStyle().font;
    const previews = {
      all: isLine ? R.lineSVG(Object.assign(M.clone(o), { id: 'tr-all', points: [{ x: 4, y: 26 }, { x: 26, y: 4 }], from: null, to: null, text: '' }), { find: () => null, pfx: 'tr' })
        : R.shapeSVG(Object.assign(M.clone(o), { id: 'tr-all', x: 5, y: 7, w: 20, h: 16, text: '', image: null }), { pfx: 'tr' }),
      fill: `<rect x="5" y="5" width="20" height="20" rx="2" fill="${f.type === 'none' ? 'none' : f.color}" stroke="${f.type === 'none' ? '#bbb' : 'none'}" stroke-dasharray="${f.type === 'none' ? '2 2' : ''}"/>`,
      stroke: `<rect x="6" y="6" width="18" height="18" rx="${Math.min(o.radius || 0, 6)}" fill="none" stroke="${s && s.type !== 'none' ? s.color : '#bbb'}" stroke-width="${s && s.type !== 'none' ? Math.min(4, Math.max(1, s.width)) : 1}"/>`,
      shadow: `<rect x="7" y="7" width="16" height="16" fill="#fff" stroke="#999" stroke-width=".7" ${sh && sh.type !== 'none' ? 'filter="url(#tray-shadow)"' : ''}/>`,
      shape: `<path transform="translate(5 6)" d="${isLine ? 'M0 18 L20 0' : (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(20, 18, Math.min(o.radius || 0, 5), o)}" fill="none" stroke="currentColor"/>`,
      font: `<text x="15" y="20" text-anchor="middle" font-family="${ft.family}" font-size="14" font-weight="${ft.bold ? 700 : 400}" font-style="${ft.italic ? 'italic' : 'normal'}" fill="${ft.color}">Aa</text>`,
      textpos: `<g stroke="currentColor" stroke-width="1.2">${[0, 1, 2].map(i => { const w = [16, 12, 14][i]; const x = o.textAlign === 'left' ? 7 : o.textAlign === 'right' ? 23 - w : 15 - w / 2; const y0 = o.vAlign === 'top' ? 8 : o.vAlign === 'bottom' ? 16 : 12; return `<line x1="${x}" x2="${x + w}" y1="${y0 + i * 3}" y2="${y0 + i * 3}"/>`; }).join('')}</g>`,
    };
    tray.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="tray-shadow"><feDropShadow dx="1" dy="2" stdDeviation="1.4" flood-opacity=".45"/></filter></svg>` +
      TRAY.filter(t => !(isLine && ['fill', 'font', 'textpos'].includes(t.id))).map(t => `<div class="tray-item" draggable="true" data-tray="${t.id}" title="${t.label} — drag onto an object to apply">${sample(previews[t.id])}</div>`).join('');
  }
  function trayEvents() {
    const tray = $('#style-tray');
    tray.addEventListener('dragstart', (e) => {
      const it = e.target.closest('.tray-item'); if (!it) return;
      const t = TRAY.find(x => x.id === it.dataset.tray);
      const src = App.styleOf(App.targets()[0]);
      e.dataTransfer.setData('application/x-omniclone-style', JSON.stringify({ keys: t.keys, style: src }));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }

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
      </span><i class="status-sep"></i>
      <button id="rulers-toggle" class="status-btn" ${ta('title','status.rulers')}${ta('aria-label','status.rulers')} aria-pressed="false">${SVG_RULERS}</button><i class="status-sep"></i>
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
    $('#fit-width').onclick = () => App.zoomFitWidth();
    const list = $('#area-list');
    const step = () => Math.max(60, list.clientWidth * 0.7);
    $('#area-prev').onclick = () => { list.scrollLeft -= step(); areaArrows(); };
    $('#area-next').onclick = () => { list.scrollLeft += step(); areaArrows(); };
    list.addEventListener('scroll', areaArrows);
    list.addEventListener('wheel', (e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d || list.scrollWidth <= list.clientWidth) return; e.preventDefault(); list.scrollLeft += d; }, { passive: false });
    list.addEventListener('click', (e) => { const t = e.target.closest('.area-tab'); if (t) { hideAreaThumb(); App.switchCanvas(+t.dataset.areaIndex); } });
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
  function refreshStatus() {
    refreshAreaBar();
    if (window.ModernUI?.ready && !ModernUI.legacy) return ModernUI.status();
    $('#zoom-pop').textContent = `${Math.round(App.zoom * 100)}%`;
    const sel = App.selectedObjects();
    const c = App.canvas();
    const u = M.measure(c);
    let t;
    if (!sel.length) t = `${c.name} · ${c.mode === 'fixed' ? `${c.pagesX * c.pagesY} page${c.pagesX * c.pagesY > 1 ? 's' : ''}` : `${fmt(c.width / u.f)} × ${fmt(c.height / u.f)} ${u.abbr}`} · ${App.allObjects().length} objects`;
    else if (sel.length === 1) {
      const o = sel[0];
      t = o.type === 'line' ? `Line selected${o.from || o.to ? ` · ${[o.from && 'tail', o.to && 'head'].filter(Boolean).join(' & ')} connected` : ''}` : `${objName(o)} · ${fmt(o.w / u.f)} × ${fmt(o.h / u.f)} ${u.abbr}`;
    } else t = `${sel.length} objects selected`;
    const toolHint = {
      shape: 'Click or drag to draw a shape. Hold ⇧ to constrain.', line: 'Drag between shapes to connect them.', text: 'Click to add text.',
      pen: 'Click to add points. Click the first point to close, Return to finish.', diagram: 'Click a shape to add a connected child.',
      brush: App.brushStyle ? 'Click objects to apply the picked-up style.' : 'Click an object to pick up its style.',
      stamp: App.stampObj ? 'Click on the canvas to stamp copies.' : 'Click an object to pick it up.', zoom: 'Click to zoom in, ⌥-click to zoom out.',
      hand: 'Drag to scroll the canvas.', browse: 'Click objects to run their actions.', magnet: 'Magnets are shown on all shapes.',
      point: 'Point Editor: select a line to edit its points.', divider: 'Divider: not available.',
    }[App.tool];
    $('#status-mid').textContent = toolHint || t;
  }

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
  function about() {
    modal('Segmento', `<div class="about"><div class="about-icon">${I.shape}</div>
      <p class="about-description">${esc(tr('about.description'))}</p>
      <p class="muted">${esc(tr('about.tagline'))}</p>
      <p><a href="LICENSE" target="_blank" rel="noopener noreferrer">${esc(tr('about.license'))}</a></p>
      <p class="muted">${esc(tr('about.copyright'))}</p>
    </div>`);
  }
  function showShortcuts() {
    const tools = App.TOOLS.map(t => `<tr><td>${t.name}</td><td>${t.key ? t.key.toUpperCase() : t.hint || ''}${t.num ? ` · ${t.num}` : ''}</td></tr>`).join('');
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
        </div>
        <div class="modal-body settings-page" id="settings-page-general" data-settings-page="general" role="tabpanel" aria-labelledby="settings-tab-general">
          <div class="settings-row"><label for="settings-lang" data-i18n="settings.language"></label><select class="popup" id="settings-lang">${langs}</select></div>
          <p class="hint" data-i18n="settings.languageHint"></p>
        </div>
        <div class="modal-btns"><button type="button" class="push primary" data-settings-close data-i18n="common.done"></button></div></div>`;
      I18n.apply(back);
      document.body.appendChild(back);
      const select = $('#settings-lang', back);
      select.value = I18n.lang;
      select.addEventListener('change', () => I18n.setLang(select.value));
      const show = (t) => $$('[data-settings-tab]', back).forEach(b => { const on = b.dataset.settingsTab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); $(`[data-settings-page="${b.dataset.settingsTab}"]`, back).hidden = !on; });
      back.addEventListener('click', (e) => { const b = e.target.closest('[data-settings-tab]'); if (b) show(b.dataset.settingsTab); if (e.target.closest('[data-settings-close]')) Settings.close(); });
      back.addEventListener('pointerdown', (e) => { if (e.target === back) Settings.close(); });
      back._onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); Settings.close(); } else if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); };
      addEventListener('keydown', back._onKey, true);
      show($(`[data-settings-tab="${tab}"]`, back) ? tab : 'general');
      select.focus();
    },
    close() { const back = $('.settings-back'); if (!back) return; removeEventListener('keydown', back._onKey, true); back.remove(); },
    isOpen: () => !!$('.settings-back'),
  };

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
    { label: 'Copy Style', sc: 'cmd+alt+c', scWeb: 'cmd+shift+alt+c', action: () => { App.copiedStyle = App.styleOf(App.selectedObjects()[0]); flash(tr('flash.styleCopied', { keys: window.native ? '⌥⌘V' : '⌥⇧⌘V' })); App.listeners.forEach(fn => fn({ selection: true })); } },
    { label: 'Paste Style', sc: 'cmd+alt+v', scWeb: 'cmd+shift+alt+v', enabled: () => !!App.copiedStyle, action: () => { App.checkpoint(); App.selectedObjects().forEach(o => App.applyStyle(o, App.copiedStyle)); App.changed(); } },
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
    const blue = { fill: { type: 'solid', color: '#e3eefc', color2: '#b8c8dc', angle: 90 }, stroke: { type: 'single', color: '#4a86d0', width: 1, pattern: 'solid', join: 'round', cap: 'round' } };
    const start = sh(228, 60, 120, 44, tr('sample.start'), Object.assign({ radius: 22 }, M.clone(blue)));
    const read = sh(213, 150, 150, 60, tr('sample.read'), { shape: 'Parallelogram' });
    const dec = sh(218, 255, 140, 90, tr('sample.valid'), { shape: 'Diamond', fill: { type: 'solid', color: '#fff6d6', color2: '#fff', angle: 90 } });
    const proc = sh(213, 395, 150, 60, tr('sample.process'), M.clone(blue));
    const err = sh(418, 270, 120, 60, tr('sample.logError'), { shape: 'Document', fill: { type: 'solid', color: '#fde7e7', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#d05a5a', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' } });
    const db = sh(243, 500, 90, 80, tr('sample.store'), { shape: 'Cylinder', fill: { type: 'linear', color: '#f4f8fd', color2: '#c9dbf1', angle: 90 } });
    const note = sh(40, 380, 130, 90, tr('sample.note'), { shape: 'Note', fill: { type: 'solid', color: '#fff4a3', color2: '#fff', angle: 90 }, stroke: { type: 'single', color: '#d6b400', width: 1, pattern: 'solid', join: 'miter', cap: 'butt' }, textAlign: 'left', vAlign: 'top', font: Object.assign(M.defaultShapeStyle().font, { size: 11 }), shadow: { type: 'drop', color: '#000000', opacity: .2, blur: 5, distance: 3, angle: 270, spread: 0 } });
    const title = Object.assign(sh(40, 24, 160, 30, tr('sample.heading'), { isText: true }), M.defaultTextStyle(), { font: { family: 'Helvetica Neue', size: 22, color: '#1d1d1f', bold: true, italic: false }, isText: true, text: tr('sample.heading'), x: 40, y: 24, w: 140, h: 30 });
    const ln = (a, b, extra = {}) => Object.assign({ id: M.uid(), type: 'line', points: [M.center(a), M.center(b)], from: a.id, to: b.id }, M.defaultLineStyle(), { head: 'filledArrow' }, extra);
    L.objects.push(title, start, read, dec, proc, err, db, note,
      ln(start, read), ln(read, dec), ln(dec, proc, { text: tr('sample.yes') }), ln(dec, err, { text: tr('sample.no') }), ln(proc, db),
      ln(err, read, { lineType: 'curved', stroke: { type: 'single', color: '#d05a5a', width: 1, pattern: 'dash', join: 'miter', cap: 'butt' } }));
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
    parts: { INSPECTOR_COMMANDS, refreshScriptPalette, menuLabel, FONTS, SWATCHES, sidebarRevision:()=>[...collapsedGroups,'|',...collapsedCanvases,...collapsedLayers,sidebarSearch].join('|'), MENUS, STENCILS, renderSidebar, refreshInspectorValues, setSidebarTab, setInspectorTab, applyAll, applyGeo, runCmd, dropStencil, buildStencils, stencilObjects, zoomToSelection, toggleRulers, refreshAreaBar, loadSample, objName, thumb, addGuide, showPrefs },
    handleShortcut, popupMenu, refreshAll, flash, shortcutOf, scLabel,
    init() {
      if (window.native) {
        document.body.classList.add('is-app');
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
