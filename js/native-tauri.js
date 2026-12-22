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

// Bridge to the Tauri shell (src-tauri/src/main.rs). Defines window.native only inside the app;
// in a browser it does nothing and the page uses its web fallbacks.
(function () {
  const T = window.__TAURI__;
  if (!T || !T.core) return;
  const { invoke } = T.core;
  const win = T.webviewWindow.getCurrentWebviewWindow();
  const enc = new TextEncoder();
  const bytes = (d) => (typeof d === 'string' ? enc.encode(d) : d instanceof Uint8Array ? d : new Uint8Array(d));
  const h = encodeURIComponent;
  const platform = /Mac/.test(navigator.platform) ? 'darwin' : /Win/.test(navigator.platform) ? 'windows' : 'linux';
  const menuBar = platform === 'darwin'; // elsewhere the window has no menu bar: commands are in the page, as on the web

  // The menu is rebuilt when a text field gains or loses focus, so ⌘C/⌘V/⌘Z act on the text there.
  let lastMenu = null, textFocus = false;
  const editable = (el) => !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  const sendMenu = () => { if (lastMenu && menuBar) invoke('set_menu', { menus: lastMenu, textFocus }); };
  const checkFocus = () => { const f = editable(document.activeElement); if (f !== textFocus) { textFocus = f; sendMenu(); } };
  document.addEventListener('focusin', checkFocus);
  document.addEventListener('focusout', () => setTimeout(checkFocus, 0));

  // The toolbar doubles as the title bar: drag the window from its empty parts, double-click to zoom.
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !e.target.closest('.toolbar')) return;
    if (e.target.closest('button, input, select, textarea, .document-tab, .tool-palette, .style-well, [contenteditable="true"]')) return;
    if (e.detail === 2) win.toggleMaximize(); else win.startDragging();
  });

  // Without a menu bar the document's shortcuts must also work from a text field, and the web view's own
  // keys (reload, print, find, save page) must not act on the app.
  if (!menuBar) {
    const DOCUMENT = new Set(['cmd+s', 'cmd+shift+s', 'cmd+n', 'cmd+o', 'cmd+p']);
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      const covered = window.ScriptEditor?.isOpen() || window.ProfileUI?.isOpen();
      if (editable(e.target) && !covered && window.UI && DOCUMENT.has(UI.normalize(UI.eventCombo(e)))) UI.handleShortcut(e);
      if (e.key === 'F5' || e.key === 'F3' || (e.ctrlKey && !e.altKey && /^[rpsfgnoju]$/i.test(e.key))) e.preventDefault();
    });
  }

  // The texts of the native menus and dialogs (keys native.*), sent again when the language changes.
  const sendStrings = () => { if (!window.I18n) return; const out = {}; for (const k of Object.keys(I18n.tables.en || {})) if (k.startsWith('native.')) out[k] = I18n.t(k); invoke('set_strings', { strings: out }).catch(() => {}); };
  sendStrings();
  window.I18n?.onChange(sendStrings);

  window.native = {
    isApp: true,
    platform, menuBar,
    open: () => invoke('open_dialog'),
    pickImage: (extensions) => invoke('pick_image', { extensions }),
    // .oc files are ZIP archives: the bytes go as the raw body, names and paths in headers
    saveDocument: ({ suggestedName, data, currentPath }) => invoke('save_document', bytes(data), { headers: { 'x-name': h(suggestedName || ''), 'x-path': h(currentPath || '') } }),
    writeDocument: (filePath, data) => invoke('write_document', bytes(data), { headers: { 'x-path': h(filePath) } }),
    exportFile: ({ name, data, filterName, ext }) =>
      invoke('export_file', bytes(data), { headers: { 'x-name': h(name), 'x-filter': h(filterName || ''), 'x-ext': h(ext || '') } }),
    exportFiles: async ({ files }) => {
      const dir = await invoke('export_files_begin', { names: files.map(f => f.name) });
      if (!dir) return null;
      for (const f of files) await invoke('write_bytes', bytes(f.data), { headers: { 'x-name': h(f.name) } });
      return dir;
    },
    setMenu: (tpl) => { lastMenu = tpl; sendMenu(); },
    setState: (s) => invoke('set_state', { edited: !!s.edited, filePath: s.filePath || null, title: s.title || 'Untitled', pristine: !!s.pristine }),
    closeOK: () => invoke('close_ok'),
    cancelClose: () => invoke('cancel_close'),
    closeWindow: () => invoke('close_window'),
    newWindow: () => invoke('new_window'),
    recent: () => invoke('recent_list'),
    openRecent: (index) => invoke('open_recent', { index }),
    onNew: (cb) => win.listen('doc:new', cb),
    minimize: () => win.minimize(),
    toggleMaximize: () => win.toggleMaximize(),
    editCommand: (cmd) => document.execCommand(cmd),
    reveal: (p) => invoke('reveal', { path: p }),
    onMenu: (cb) => win.listen('menu:action', (e) => cb(e.payload)),
    // also asks for a document the window was opened with
    onOpen: (cb) => {
      win.listen('doc:open', (e) => cb(e.payload));
      invoke('window_ready').then((p) => { if (p) cb(p); });
    },
    onSaveBeforeClose: (cb) => win.listen('doc:save-before-close', () => cb()),
    // updates (js/updater.js): a page of the project's site in the browser; the updater's target
    // ("darwin-aarch64"); download and install with its progress; restart through the usual save questions
    openExternal: (url) => invoke('open_external', { url }),
    fetchStylePage: (url) => invoke('fetch_style_page', { url }), // a Typespiration page, for «Import from…» of the styles
    updateTarget: () => invoke('update_target'),
    updateInstall: (onProgress) => new Promise((resolve, reject) => {
      const offs = [];
      const end = (f) => (v) => { offs.forEach((off) => off()); f(v); };
      Promise.all([
        win.listen('update:progress', (e) => onProgress?.(e.payload)),
        win.listen('update:done', end(() => resolve())),
        win.listen('update:failed', end((e) => reject(new Error(String(e.payload))))),
      ]).then((o) => { offs.push(...o); return invoke('update_install'); }).catch(end(reject));
    }),
    updateCancel: () => invoke('update_cancel'),
    updateRestart: () => invoke('update_restart'),
  };
})();
