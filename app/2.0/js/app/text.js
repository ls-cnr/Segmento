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
      const fs = o.type !== 'line' && R.fitSize(o), f = fs ? { ...o.font, size: fs } : (o.font || this.styles.shape.font); // «Fit to shape»: edited at the size it is drawn at
      let x, y, w, h;
      if (o.type === 'line') {
        const box = R.lineLabelBox(o, this.find);
        w = Math.max(120, box.w); h = box.h; x = box.cx - w / 2; y = box.cy - h / 2;
        ed.style.textAlign = 'center';
        ed.style.justifyContent = 'center';
      } else if (o.gantt && this.ganttOf && this.ganttOf(o)) { // an element of a Gantt: its name, in its cell of the column (or on its bar)
        const nb = Gantt.nameBox(o, this.ganttOf(o));
        if (nb) { x = nb.x; y = nb.y; w = nb.w; h = nb.h; } else { x = o.x; y = o.y; w = Math.max(o.w, 120); h = Math.max(o.h, 18); }
        ed.style.textAlign = 'left'; ed.style.justifyContent = 'center';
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
      // LaTeX (docs/ANALISI_TESTO_V2.md §2.4): the source in a monospaced face, left-aligned, with the formula drawn
      // in a preview under the editor while typing
      const latex = R.textModeOf(o) === 'latex';
      ed.classList.toggle('latex-source', latex);
      if (latex) {
        Object.assign(ed.style, { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontWeight: 400, fontStyle: 'normal', fontSize: Math.max(11, Math.min(16, f.size)) * z + 'px', textAlign: 'left', whiteSpace: 'pre', width: 'auto', letterSpacing: '', lineHeight: 1.35 });
        ed.textContent = o.text || '';
        this.latexPreview(o);
        if (window.MathTeX && !MathTeX.ready) MathTeX.load().then(() => this.editingId === o.id && this.latexPreview(o));
      } else if (R.textModeOf(o) === 'markdown' && this.beginMarkdownEdit) this.beginMarkdownEdit(o);
      else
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
      const txt = this.editorText ? this.editorText() : ed.innerText.replace(/\n$/, '');
      ed.style.display = 'none';
      ed.classList.remove('latex-source');
      this.endMarkdownEdit?.();
      this.latexPreview(null);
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
    // The preview of a formula being edited: under the editor, the formula drawn from what is typed (or its error).
    latexPreview(o) {
      let pv = $('#latex-preview');
      if (!o) { if (pv) pv.hidden = true; return; }
      if (!pv) {
        pv = document.createElement('div'); pv.id = 'latex-preview'; pv.setAttribute('aria-live', 'polite');
        $('#stage').append(pv);
      }
      const ed = $('#text-editor'), src = ed.innerText.replace(/\n$/, ''), f = o.font || this.styles.shape.font, z = this.zoom;
      const F = window.MathTeX ? MathTeX.formula(src, true) : null;
      if (!F) pv.innerHTML = `<span class="lp-wait">${R.esc(tr('latex.loading'))}</span>`;
      else if (F.err) pv.innerHTML = `<span class="lp-err">${R.esc(tr('latex.error', { msg: F.err }))}</span>`;
      else if (!src.trim()) pv.innerHTML = `<span class="lp-wait">${R.esc(tr('latex.empty'))}</span>`;
      else {
        const S = Math.max(10, f.size) * Math.min(2, Math.max(.75, z)), W = F.w * S, H = F.h * S;
        pv.innerHTML = `<svg width="${Math.ceil(W) + 2}" height="${Math.ceil(H) + 2}" viewBox="-1 -1 ${Math.ceil(W) + 2} ${Math.ceil(H) + 2}">${MathTeX.svgAt(F, 0, 0, S, f.color && f.color !== '#ffffff' ? f.color : '#000')}</svg>`;
      }
      const r = ed.getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
      Object.assign(pv.style, { left: (r.left - sr.left) + 'px', top: (r.bottom - sr.top + 6) + 'px' });
      pv.hidden = false;
    },
    autosize(o, heightOnly) {
      const ls = R.latexSize(o) || R.markdownSize(o, heightOnly);
      if (ls) { if (!heightOnly) o.w = Math.ceil(ls.w + 2); o.h = Math.max(heightOnly ? o.h : 0, Math.ceil(ls.h)); return; }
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
    setKernPair(o, pair, value, previous = pair) {
      if (!o || o.type === 'line' || [...pair].length !== 2) return;
      const v = Math.round(+value || 0);
      o.kernPairs = previous !== pair
        ? Object.fromEntries(Object.entries(o.kernPairs || {}).map(([key, amount]) => [key === previous ? pair : key, amount]))
        : { ...(o.kernPairs || {}) };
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
  if (window.MathTeX) MathTeX.onReady(() => {
    // texts sized to their content were measured on the source: measure them again on the formula
    for (const c of App.doc?.canvases || []) for (const l of c.layers || []) for (const o of l.objects || []) if (M.autoText(o) && (R.latexSize(o) || (o.textMode === 'markdown' && Markdown.hasMath(o.text)))) App.autosize(o);
    App.render();
    window.UI?.kit?.impl?.refreshInspectorValues?.(); // the Text pane says whether the formula has an error
  });
  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'text-editor' && App.editingId) { const o = App.find(App.editingId); if (o && R.textModeOf(o) === 'latex') App.latexPreview(o); } });
})();
