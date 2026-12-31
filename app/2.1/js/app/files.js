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

/* Segmento — files: reading, opening, saving, the opening report, the view of a document.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  const baseName = (p) => Product.withoutExt(String(p || 'Untitled').split(/[\\/]/).pop().replace(/\.json$/i, '')).replace(/\.graffle$/i, '') || 'Untitled';
  Object.assign(App, {
    /* ----- files ----- */
    // A snapshot of the document (to compare states); the file itself is written by documentBytes.
    serialize() { return JSON.stringify(this.doc); },
    resetHistory() { M.History.undo.length = 0; M.History.redo.length = 0; },
    // Read a file's bytes: an .oc document, or an .graffle file to import (res.imported). Throws an Error whose
    // message completes "“name” …" (e.ogclone / e.graffle) when the file cannot be read.
    async readBytes(bytes, name) {
      return Shell.readOther(bytes, baseName(name)) || window.OgClone.read(bytes);
    },
    // Read an .oc file (bytes) and open it in this window; an .graffle file opens as a new, unsaved document.
    // Returns true when it opened.
    async openBytes(bytes, filePath, handle, name) {
      let res;
      try { res = await this.readBytes(bytes, filePath || (handle && handle.name) || name); } catch (e) {
        alert(`“${baseName(filePath || (handle && handle.name) || name)}” ${e.ogclone || e.graffle ? e.message : 'non si può aprire: ' + e.message}`);
        return false;
      }
      if (res.imported) return this.loadDocument(res, null, null, filePath || (handle && handle.name) || name);
      return this.loadDocument(res, filePath, handle, name);
    },
    // Replace this window's document with one read by OgClone.read: { doc, warnings, manifest }.
    loadDocument(res, filePath, handle, name) {
      const d = res && res.doc;
      if (!d || !Array.isArray(d.canvases) || !d.canvases.length) return false;
      M.upgradeShadows(d);
      this.commitTextEdit();
      const vc = d.view && d.canvases.findIndex(c => c.id === d.view.canvas);
      this.doc = d; this.ci = vc > 0 ? vc : 0; this.selection = []; this.selPoint = null;
      this.resetHistory();
      this.activeLayerId = this.canvas().layers[0].id;
      this.filePath = filePath || null; this.fileHandle = handle || null;
      this.fileCreated = (res.manifest && res.manifest.created) || null;
      if (filePath || handle || name) this.doc.title = baseName(filePath || (handle && handle.name) || name);
      // repaired on opening: the document counts as modified, and the repairs are listed; an imported document
      // is new: it has no file of its own until it is saved
      this.dirty = !!(res.imported || (res.warnings && res.warnings.length));
      this.changed({ canvasSwitch: true, clean: true });
      this.applyView();
      this.syncWindow();
      if (res.imported) this.importReport(this.doc.title, res);
      else if (res.warnings && res.warnings.length) this.openReport(this.doc.title, res.warnings);
      return true;
    },
    // What an import from another program could only approximate.
    importReport(title, res) {
      const back = document.createElement('div'); back.className = 'modal-back modern-modal open-report import-report';
      const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const n = this.doc.canvases.length, objs = this.doc.canvases.reduce((k, c) => k + c.layers.reduce((j, l) => j + l.objects.length, 0), 0);
      const w = res.warnings || [];
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(tr('import.dialog'))}"><div class="modal-title">${esc(tr('import.title', { title, format: res.imported.format }))}</div>` +
        `<div class="modal-body"><p>${esc(tr(n === 1 ? 'import.areas1' : 'import.areas', { n }))}, ${esc(tr(objs === 1 ? 'import.objects1' : 'import.objects', { n: objs }))}.</p>` +
        (w.length ? `<p>${esc(tr('import.approximated'))}</p><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(tr('import.complete'))}</p>`) +
        `<p>${esc(tr('import.newDocument'))}</p></div>` +
        `<div class="modal-btns"><button class="push primary">${esc(tr('common.ok'))}</button></div></div>`;
      document.body.append(back);
      const close = () => back.remove();
      back.querySelector('button').onclick = close;
      back.onclick = (e) => { if (e.target === back) close(); };
      back.querySelector('button').focus();
      return back;
    },
    // What was repaired while opening a file (§10 of the format).
    openReport(title, warnings) {
      const back = document.createElement('div'); back.className = 'modal-back modern-modal open-report';
      const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(tr('repair.dialog'))}"><div class="modal-title">${esc(tr('repair.title', { title }))}</div>` +
        `<div class="modal-body"><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p>${esc(tr('repair.modified'))}</p></div>` +
        `<div class="modal-btns"><button class="push primary">${esc(tr('common.ok'))}</button></div></div>`;
      document.body.append(back);
      const ok = back.querySelector('button'); ok.onclick = () => back.remove(); ok.focus();
    },
    /* ----- where the user left the document: zoom and scroll of each area, and the active area ----- */
    // scrolling in points of the area from its top-left corner
    recordView() {
      const sc = $('#scroller'), paper = $('#paper'); const c = this.canvas();
      if (!sc || !paper || !c) return;
      const sr = sc.getBoundingClientRect(), pr = paper.getBoundingClientRect();
      const r = (v) => Math.round(v * 100) / 100;
      c.view = { zoom: this.zoom < 0.1 ? Math.round(this.zoom * 1e4) / 1e4 : r(this.zoom), scrollX: r((sr.left - pr.left) / this.zoom), scrollY: r((sr.top - pr.top) / this.zoom) };
      this.doc.view = { canvas: c.id };
    },
    applyView() {
      const v = this.canvas().view;
      if (!v || !(v.zoom >= 0.01 && v.zoom <= 8) || !Number.isFinite(v.scrollX) || !Number.isFinite(v.scrollY)) { this.applyStartZoom(); return; } // no view saved: as a new document
      const sc = $('#scroller'); if (!sc) return;
      this.zoom = v.zoom; this.render();
      const sr = sc.getBoundingClientRect(), pr = $('#paper').getBoundingClientRect();
      sc.scrollLeft += (pr.left + v.scrollX * v.zoom) - sr.left;
      sc.scrollTop += (pr.top + v.scrollY * v.zoom) - sr.top;
      this.drawRulers();
      this.notify({ zoom: true });
    },
    // A blank sheet with the default settings.
    blankDocument() {
      this.commitTextEdit();
      this.applyDefaults();
      this.doc = M.newDocument(); this.ci = 0; this.selection = []; this.selPoint = null;
      this.resetHistory();
      this.activeLayerId = this.canvas().layers[0].id;
      this.filePath = null; this.fileHandle = null; this.dirty = false;
      this.changed({ canvasSwitch: true, clean: true });
      this.syncWindow();
      this.applyStartZoom();
    },
    // The zoom of a new document, from the Settings (Shell.startZoom); after the page is drawn
    // (only if that document is still the one shown: opening a file first makes an empty tab)
    applyStartZoom() { const d = this.doc, c = this.ci; setTimeout(() => { if (this.doc === d && this.ci === c) Shell.startZoom(); }, 0); },
    newDocument() {
      if (window.native) { native.newWindow(); return; }
      if (this.dirty && !confirm(tr('doc.discardConfirm'))) return;
      this.blankDocument();
    },
    async openFile() {
      if (window.native) { await native.open(); return; } // the app routes the file to a window
      const openIt = (bytes, h, name) => Shell.open(bytes, null, h, name);
      if (window.showOpenFilePicker) {
        try {
          const [h] = await window.showOpenFilePicker({ types: [{ description: tr('file.segmentoDocument'), accept: { [window.OgClone.MIME]: Product.opens.map(x => '.' + x) } }, { description: tr('file.graffleDocument'), accept: { 'application/octet-stream': ['.graffle'] } }] });
          const f = await h.getFile();
          await openIt(new Uint8Array(await f.arrayBuffer()), h, f.name);
        } catch (e) { if (e.name !== 'AbortError') alert(e.message); }
        return;
      }
      // no accept filter: Safari greys out unknown extensions such as .oc; the content is checked on load
      this.pickFile('', async (f) => openIt(new Uint8Array(await f.arrayBuffer()), null, f.name));
    },
    // The browser's window to choose a file; use(file) only if one is chosen. The element stays in the page until then:
    // a forgotten one may be collected before its window opens, and nothing happens.
    pickFile(accept, use) {
      const inp = document.createElement('input');
      inp.type = 'file'; if (accept) inp.accept = accept; inp.hidden = true;
      inp.oncancel = () => inp.remove();
      inp.onchange = () => { const f = inp.files[0]; inp.remove(); if (f) use(f); };
      document.body.append(inp); inp.click();
    },
    // The document as an .oc file (bytes), with the view and a preview of the first area.
    async documentBytes(doc) {
      if (!doc) { this.recordView(); doc = M.clone(this.doc); }
      let preview = null;
      try { preview = window.Exporter && Exporter.previewPNG ? await Exporter.previewPNG(doc.canvases[0]) : null; } catch (e) { preview = null; }
      if (!this.fileCreated) this.fileCreated = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      return window.OgClone.write(doc, { created: this.fileCreated, preview });
    },
    // Returns true only when the current document is fully saved, including pending edits.
    async saveFile(asAs) {
      this.commitTextEdit();
      const savedDoc = this.doc;
      const createdBefore = this.fileCreated;
      try {
        this.recordView();
        const content = this.serialize(); // what is saved, to tell apart the edits made while writing
        const data = await this.documentBytes(JSON.parse(content));
        if (window.native) {
          const p = !asAs && this.filePath
            ? await native.writeDocument(this.filePath, data)
            : await native.saveDocument({ suggestedName: this.doc.title, data, currentPath: this.filePath });
          if (!p) { this.fileCreated = createdBefore; return false; }
          if (this.doc !== savedDoc) return false;
          this.filePath = p;
        } else if (window.showSaveFilePicker) {
          let h = !asAs && this.fileHandle;
          if (!h) h = await window.showSaveFilePicker({ suggestedName: `${this.doc.title}.${Product.ext}`, types: [{ description: tr('file.segmentoDocument'), accept: { [window.OgClone.MIME]: ['.' + Product.ext] } }] });
          const w = await h.createWritable(); await w.write(data); await w.close();
          if (this.doc !== savedDoc) return false;
          this.fileHandle = h;
        } else this.download(`${this.doc.title}.${Product.ext}`, data, window.OgClone.MIME);
        if (data.length > 200 * 1024 * 1024) alert(tr('file.tooLarge', { mb: Math.round(data.length / 1048576) }));
        if (this.doc !== savedDoc) return false;
        const pendingText = this.editingId && (this.editorText ? this.editorText() : $('#text-editor').innerText.replace(/\n$/, '')) !== this._editStart;
        const unchanged = this.serialize() === content && !pendingText;
        if (this.filePath) this.doc.title = baseName(this.filePath);
        else if (this.fileHandle) this.doc.title = baseName(this.fileHandle.name);
        this.dirty = !unchanged;
        this.syncWindow();
        this.notify({});
        // A close-after-save must not close over edits made while the write was pending.
        return unchanged;
      } catch (e) {
        if (e.name !== 'AbortError') alert(tr('file.saveFailed', { message: e.message }));
        return false;
      }
    },
  });
})();
