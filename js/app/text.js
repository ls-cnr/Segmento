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

/* Segmento — editing text on the drawing: the text editor, UML fields, autosize, kerning, the pen.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- text editing ----- */
    beginTextEdit(o, field) {
      if (!o || this.isLocked(o)) return;
      this.commitTextEdit();
      if (o.uml) return this.beginUmlEdit(o, field || 'name');
      if (!Kinds.can(o, 'textEdit')) return; // the text of a Computed shape comes from its script; a part of a referenced custom shape is closed
      this.editingId = o.id;
      this._editStart = o.text || '';
      this.render();
      const ed = $('#text-editor');
      const z = this.zoom;
      const paper = $('#paper'), stage = $('#stage');
      const pr = paper.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const f = o.font || this.styles.shape.font;
      let x, y, w, h;
      if (o.type === 'line') {
        const box = R.lineLabelBox(o, this.find);
        w = Math.max(120, box.w); h = box.h; x = box.cx - w / 2; y = box.cy - h / 2;
        ed.style.textAlign = 'center';
        ed.style.justifyContent = 'center';
      } else {
        x = o.x; y = o.y; w = o.w; h = o.h;
        ed.style.textAlign = o.textAlign;
        ed.style.justifyContent = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[o.vAlign];
      }
      Object.assign(ed.style, {
        display: 'flex', left: (pr.left - sr.left + x * z) + 'px', top: (pr.top - sr.top + y * z) + 'px',
        width: M.autoText(o) ? 'auto' : w * z + 'px', minWidth: w * z + 'px', minHeight: h * z + 'px',
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size * z + 'px', color: f.color,
        fontWeight: f.bold ? 700 : 400, fontStyle: f.italic ? 'italic' : 'normal',
        lineHeight: Math.max(.5,f.lineHeight||(o.type==='line'?1.4:1.2)),
        whiteSpace: o.wrap === false || M.autoText(o) ? 'pre' : 'pre-wrap',
        transform: o.rotation ? `rotate(${o.rotation}deg)` : '',
        padding: o.type === 'line' ? '' : `${R.textPad(o).y * z}px ${R.textPad(o).x * z}px`,
        letterSpacing: o.type !== 'line' && f.tracking ? f.tracking / 1000 + 'em' : '',
        fontKerning: f.kerning === false ? 'none' : '',
      });
      // kerning pairs show in the editor too; one wrapper keeps the letters a single run in the flex editor
      if (o.type !== 'line' && o.kernPairs) ed.innerHTML = `<span>${R.kernedHTML(o, o.text || '')}</span>`; else ed.textContent = o.text || '';
      ed.focus();
      const sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(range);
    },
    // A compartment of a UML class in the text editor: the name (one line, centred) or the members (one per line).
    beginUmlEdit(o, field) {
      if (!R.umlFields(o).includes(field)) field = 'name';
      this.editingId = o.id; this.editField = field;
      this._editStart = field === 'name' ? (o.uml.name || '') : (o.uml[field] || '');
      this.render();
      const ed = $('#text-editor'), z = this.zoom, pr = $('#paper').getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
      const b = R.umlSectionBox(o, field), f = o.font || this.styles.shape.font;
      Object.assign(ed.style, {
        display: 'flex', left: (pr.left - sr.left + b.x * z) + 'px', top: (pr.top - sr.top + b.y * z) + 'px', width: 'auto', minWidth: b.w * z + 'px', minHeight: b.h * z + 'px',
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size * z + 'px', color: f.color, fontWeight: field === 'name' ? 700 : 400, fontStyle: 'normal',
        lineHeight: 1.3, whiteSpace: 'pre', transform: '', padding: `${6 * z}px ${8 * z}px`, letterSpacing: '', fontKerning: '',
        textAlign: field === 'name' ? 'center' : 'left', justifyContent: 'flex-start',
      });
      ed.textContent = this._editStart;
      ed.focus();
      const sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(range);
    },
    commitTextEdit(cancel) {
      if (!this.editingId) return;
      const ed = $('#text-editor');
      const o = this.find(this.editingId);
      if (this.editField) { // a compartment of a UML class
        const field = this.editField, txt = ed.innerText.replace(/\n+$/, '');
        ed.style.display = 'none'; this.editingId = null; this.editField = null;
        if (document.activeElement === ed) ed.blur();
        if (o && o.uml && !cancel && txt !== this._editStart) this.setUml(o, field, field === 'name' ? txt : txt.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).join('\n'));
        else this.changed();
        return;
      }
      const txt = ed.innerText.replace(/\n$/, '');
      ed.style.display = 'none';
      this.editingId = null;
      // A text object just created by the Text tool already has its creation checkpoint:
      // typing its first content belongs to the same undo step.
      const fresh = o && this._freshTextId === o.id;
      this._freshTextId = null;
      if (document.activeElement === ed) ed.blur();
      if (fresh && o.isText && (cancel || !txt)) M.History.undo.pop();
      if (o && !cancel && txt !== this._editStart) {
        if (!fresh) this.checkpoint();
        o.text = txt;
        if (M.autoText(o)) this.autosize(o);
        else if (!o.isText && o.textFit === 'resize' && o.type !== 'line') this.autosize(o, true);
      }
      // empty free-standing text objects vanish, when left empty
      if (o && o.isText && !o.text) {
        const l = this.layerOf(o.id); l.objects = l.objects.filter(x => x !== o);
        this.selection = this.selection.filter(id => id !== o.id);
      }
      this.changed();
    },
    autosize(o, heightOnly) {
      const m = $('#measure');
      const f = o.font, pad = R.textPad(o);
      Object.assign(m.style, {
        fontFamily: `${f.family}, Helvetica, Arial, sans-serif`, fontSize: f.size + 'px',
        fontWeight: f.bold ? 700 : 400, fontStyle: f.italic ? 'italic' : 'normal', lineHeight: Math.max(.5,f.lineHeight||1.2),
        whiteSpace: heightOnly ? 'pre-wrap' : 'pre', width: heightOnly ? Math.max(1, o.w - pad.x * 2) + 'px' : 'auto',
        letterSpacing: f.tracking ? f.tracking / 1000 + 'em' : '', fontKerning: f.kerning === false ? 'none' : '',
      });
      m.innerHTML = R.kernedHTML(o, (o.text || ' ') + (o.text && o.text.endsWith('\n') ? ' ' : ''));
      const r = m.getBoundingClientRect();
      if (!heightOnly) o.w = Math.ceil(r.width + pad.x * 2 + 2);
      o.h = Math.max(heightOnly ? o.h : 0, Math.ceil(r.height + pad.y * 2));
    },
    // Kerning of one pair of letters (thousandths of an em) on a shape or text; 0 removes the pair.
    setKernPair(o, pair, value) {
      if (!o || o.type === 'line' || [...pair].length !== 2) return;
      const v = Math.round(+value || 0);
      o.kernPairs = { ...(o.kernPairs || {}) };
      if (v) o.kernPairs[pair] = v; else delete o.kernPairs[pair];
      if (!Object.keys(o.kernPairs).length) delete o.kernPairs;
      if (M.autoText(o)) this.autosize(o);
    },
    // While editing: ⌃⌥← / ⌃⌥→ tighten or loosen the pair of letters around the caret (⇧: in bigger steps).
    kernAtCaret(dir, big) {
      const o = this.find(this.editingId), ed = $('#text-editor'); if (!o || o.type === 'line') return false;
      const sel = window.getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
      // the caret's place in the typed text: a marker dropped at the caret, found in the editor's text, then removed
      const mark = document.createTextNode('\u2063'), r0 = sel.getRangeAt(0); r0.insertNode(mark);
      const withMark = ed.innerText; mark.remove(); ed.normalize();
      const at = [...withMark.slice(0, withMark.indexOf('\u2063'))].length, text = [...ed.innerText.replace(/\n$/, '')];
      if (at < 1 || at >= text.length || text[at - 1] === '\n' || text[at] === '\n') return false;
      const pair = text[at - 1] + text[at];
      this.checkpoint();
      this.setKernPair(o, pair, ((o.kernPairs && o.kernPairs[pair]) || 0) + dir * (big ? 50 : 10));
      // show the new spacing in the editor, keeping the caret where it was
      const typed = text.join('');
      ed.innerHTML = `<span>${R.kernedHTML(o, typed)}</span>`;
      let left = at; const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let node;
      while ((node = walker.nextNode())) { const n = [...node.data].length; if (left <= n) { const r = document.createRange(); r.setStart(node, [...node.data].slice(0, left).join('').length); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); break; } left -= n; }
      this.setDirty(true);
      return true;
    },
  });
})();
