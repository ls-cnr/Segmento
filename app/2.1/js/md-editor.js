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

/* Segmento — writing Markdown as formatted text (docs/ANALISI_TESTO_V2.md §2.4, §3.1).
 * The text editor shows a Markdown text formatted: one block per line (paragraph, heading, list item, formula), bold,
 * italic, underline, strikethrough, code and formulas inline. The source is rebuilt from the editor when the edit
 * ends, so the file always holds Markdown.
 * Shortcuts: ⌘B bold, ⌘I italic, ⌘U underline, ⌘E code, ⌘⇧X strikethrough; Tab / ⇧Tab move a list item in and
 * out. As you type: "# " "## " "### " make a heading, "- " or "* " a bullet item, "1. " a numbered item at the start
 * of a line; **x** bold, *x* italic, ++x++ underline, ~~x~~ strikethrough, `x` code, $x$ and $$x$$ a formula. A click
 * on a formula turns it back into its $…$ source to change it. Enter on an empty list item ends the list; Backspace
 * at the start of a heading or item makes it a paragraph. ⇧⌘M (or the button by the editor) shows the Markdown source
 * instead, to work on it as text, and back. */
(function () {
  const App = window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const ZW = '​';
  const escA = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const escT = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---------- source → editor ---------- */
  // A formula as an atom of the editor: drawn in ems (it follows the editor's size), its source kept in data-src.
  function mathAtom(src, display, color) {
    const F = window.MathTeX ? MathTeX.formula(src, display) : null;
    const mark = display ? '$$' : '$';
    if (!F || F.err) return escT(mark + src + mark);
    const col = escA(color || '#000');
    return `<span class="mde-math" contenteditable="false" data-src="${escA(src)}" data-display="${display ? 1 : 0}"><svg viewBox="${F.minx} ${F.miny} ${F.vw} ${F.vh}" style="width:${F.w}em;height:${F.h}em;vertical-align:${-(F.h - F.asc)}em" fill="${col}" stroke="${col}" stroke-width="0">${F.body.replace(/__C__/g, col)}</svg></span>`;
  }
  function runsHTML(runs, color) {
    return runs.map(r => {
      if (r.t === 'math') return mathAtom(r.src, r.display, color);
      let h = escT(r.s);
      if (r.code) h = `<code>${h}</code>`;
      if (r.x) h = `<s>${h}</s>`;
      if (r.u) h = `<u>${h}</u>`;
      if (r.i) h = `<i>${h}</i>`;
      if (r.b) h = `<b>${h}</b>`;
      return h;
    }).join('');
  }
  function toHTML(src, color) {
    const blocks = Markdown.parse(src);
    let num = 0;
    return blocks.map(b => {
      if (b.kind === 'gap') { num = 0; return '<div class="mde-b" data-k="p"><br></div>'; }
      if (b.kind !== 'ol') num = 0;
      if (b.kind === 'math') return `<div class="mde-b" data-k="math">${mathAtom(b.src, true, color)}</div>`;
      const k = b.kind === 'h' ? 'h' + b.level : b.kind;
      const extra = b.kind === 'li' || b.kind === 'ol' ? ` data-indent="${b.indent}"` : '';
      const n = b.kind === 'ol' ? ` data-num="${b.num}"` : '';
      const inner = runsHTML(b.runs, color);
      return `<div class="mde-b" data-k="${k}"${extra}${n}>${inner || '<br>'}</div>`;
    }).join('') || '<div class="mde-b" data-k="p"><br></div>';
  }

  /* ---------- editor → source ---------- */
  const STYLE_TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 'x', STRIKE: 'x', DEL: 'x', CODE: 'code' };
  // The inline content of a block as segments { s, b, i, u, x, code } or { math, display }; a <br> in the middle of a
  // block (a soft line break) is a new line of the source.
  function segments(node, st, out) {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) { const s = ch.nodeValue.replace(/​/g, '').replace(/ /g, ' '); if (s) out.push({ ...st, s }); continue; }
      if (ch.nodeType !== 1) continue;
      if (ch.classList.contains('mde-math')) { out.push({ math: ch.dataset.src || '', display: ch.dataset.display === '1' }); continue; }
      if (ch.tagName === 'BR') { out.push({ br: true }); continue; }
      const s2 = { ...st }, tag = STYLE_TAGS[ch.tagName];
      if (tag) s2[tag] = true;
      const cs = ch.style || {};
      if (/bold|[6-9]00/.test(cs.fontWeight || '')) s2.b = true;
      if (cs.fontStyle === 'italic') s2.i = true;
      const deco = `${cs.textDecoration || ''} ${cs.textDecorationLine || ''}`;
      if (/underline/.test(deco)) s2.u = true;
      if (/line-through/.test(deco)) s2.x = true;
      if (ch.tagName === 'DIV' || ch.tagName === 'P') { out.push({ br: true }); segments(ch, s2, out); continue; }
      segments(ch, s2, out);
    }
    return out;
  }
  // Marks that would be read as Markdown are kept as letters.
  // A formula written as text ($…$ or $$…$$, by the same rules as the reader) is TeX: it is kept exactly as written.
  const escPlain = (s) => s.replace(/\\(?=[\\`*_+$#~-])/g, '\\\\').replace(/([`*_])/g, '\\$1').replace(/\+\+/g, '\\+\\+').replace(/~~/g, '\\~\\~');
  function mathSpans(s) {
    const out = [];
    for (let k = 0; k < s.length; k++) {
      if (s[k] !== '$' || s[k - 1] === '\\') continue;
      if (s[k + 1] === '$') { const e = s.indexOf('$$', k + 2); if (e > k + 2) { out.push([k, e + 2]); k = e + 1; } continue; }
      if (!s[k + 1] || s[k + 1] === ' ') continue;
      let e = k + 1;
      while ((e = s.indexOf('$', e)) > 0 && (s[e - 1] === ' ' || s[e - 1] === '\\' || /\d/.test(s[e + 1] || ''))) e++;
      if (e > k + 1) { out.push([k, e + 1]); k = e; }
    }
    return out;
  }
  function escText(s) {
    let out = '', at = 0;
    for (const [a, b] of mathSpans(s)) { out += escPlain(s.slice(at, a)) + s.slice(a, b); at = b; }
    return out + escPlain(s.slice(at));
  }
  function inlineSource(segs) {
    // merge neighbours with the same style
    const m = [];
    for (const s of segs) {
      const last = m[m.length - 1];
      if (last && s.s != null && last.s != null && ['b', 'i', 'u', 'x', 'code'].every(k => !!last[k] === !!s[k])) last.s += s.s;
      else m.push({ ...s });
    }
    return m.map(s => {
      if (s.br) return '\n';
      if (s.math != null) return s.display ? `$$${s.math}$$` : `$${s.math}$`;
      const lead = s.s.match(/^\s*/)[0], trail = s.s.slice(lead.length).match(/\s*$/)[0];
      const core = s.s.slice(lead.length, s.s.length - trail.length);
      if (!core) return s.s;
      let t = s.code ? '`' + core.replace(/`/g, '') + '`' : escText(core);
      if (s.x) t = `~~${t}~~`;
      if (s.u) t = `++${t}++`;
      if (s.i) t = `*${t}*`;
      if (s.b) t = `**${t}**`;
      return lead + t + trail;
    }).join('');
  }
  function blockList(root) {
    const out = []; let loose = null;
    for (const ch of root.childNodes) {
      if (ch.nodeType === 1 && (ch.tagName === 'DIV' || ch.tagName === 'P')) { loose = null; out.push(ch); continue; }
      if (ch.nodeType === 3 && !ch.nodeValue.replace(/​/g, '').trim() && !loose) continue;
      if (!loose) { loose = document.createElement('div'); loose.dataset.k = 'p'; out.push(loose); }
      loose.appendChild(ch.cloneNode(true));
    }
    return out;
  }
  function fromHTML(root) {
    const lines = [];
    const counters = [];
    for (const b of blockList(root)) {
      const k = b.dataset.k || 'p', ind = Math.max(0, Math.min(3, +b.dataset.indent || 0));
      let text = inlineSource(segments(b, {}, [])).replace(/\n+$/, '');
      if (k !== 'ol') counters.length = 0;
      if (k === 'math') { const a = b.querySelector('.mde-math'); lines.push(a ? `$$${a.dataset.src}$$` : text); continue; }
      if (k === 'p' && /^(#{1,3}\s|[-*+]\s|\d{1,4}[.)]\s)/.test(text)) text = '\\' + text;
      const pad = '  '.repeat(ind);
      if (/^h[123]$/.test(k)) lines.push('#'.repeat(+k[1]) + ' ' + text);
      else if (k === 'li') lines.push(pad + '- ' + text);
      else if (k === 'ol') { counters.length = ind + 1; counters[ind] = (counters[ind] || 0) + 1; lines.push(pad + counters[ind] + '. ' + text); }
      else lines.push(text);
    }
    return lines.join('\n').replace(/\s+$/, '');
  }
  // the numbers of the numbered items, as the source will have them
  function renumber(root) {
    const counters = [];
    for (const b of blockList(root)) {
      if (b.dataset.k !== 'ol') { counters.length = 0; continue; }
      const ind = +b.dataset.indent || 0; counters.length = ind + 1; counters[ind] = (counters[ind] || 0) + 1;
      b.dataset.num = counters[ind];
    }
  }

  /* ---------- editing ---------- */
  const ed = () => $('#text-editor');
  const isMd = () => { const e = ed(); return !!(e && e.classList.contains('md-edit') && App.editingId); };
  function blockAt(node) {
    const root = ed();
    while (node && node.parentNode !== root) node = node.parentNode;
    return node && node.nodeType === 1 ? node : null;
  }
  function caret() { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; }
  function placeAt(node, off) { const r = document.createRange(); r.setStart(node, off); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  function atBlockStart(b, r) { const pre = document.createRange(); pre.selectNodeContents(b); pre.setEnd(r.startContainer, r.startOffset); return !pre.toString().replace(/​/g, ''); }
  function setKind(b, k, indent) {
    b.dataset.k = k;
    if (k === 'li' || k === 'ol') b.dataset.indent = indent ?? b.dataset.indent ?? 0; else { delete b.dataset.indent; delete b.dataset.num; }
    renumber(ed());
  }
  // A styled element around the selection (or, for an empty selection, a new one to type into).
  function wrapSelection(tag) {
    const r = caret(); if (!r) return;
    const inside = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
    const own = inside.closest(tag);
    if (own && ed().contains(own)) { // toggle off: unwrap
      const p = own.parentNode; while (own.firstChild) p.insertBefore(own.firstChild, own); p.removeChild(own); p.normalize(); return;
    }
    const el = document.createElement(tag);
    if (r.collapsed) { el.textContent = ZW; r.insertNode(el); placeAt(el.firstChild, 1); return; }
    el.appendChild(r.extractContents()); r.insertNode(el);
    const after = document.createTextNode(ZW); el.after(after); placeAt(after, 1);
  }

  function onKey(e) {
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && e.shiftKey && !e.altKey && k === 'm' && toggleSource()) return true;
    if (!isMd()) return false;
    if (mod && !e.altKey) {
      if (!e.shiftKey && k === 'b') { document.execCommand('bold'); return true; }
      if (!e.shiftKey && k === 'i') { document.execCommand('italic'); return true; }
      if (!e.shiftKey && k === 'u') { document.execCommand('underline'); return true; }
      if (!e.shiftKey && k === 'e') { wrapSelection('code'); return true; }
      if (e.shiftKey && k === 'x') { document.execCommand('strikeThrough'); return true; }
    }
    const r = caret(); if (!r) return false;
    const b = blockAt(r.startContainer); if (!b) return false;
    const kind = b.dataset.k || 'p', list = kind === 'li' || kind === 'ol';
    if (e.key === 'Tab' && list) { const i = Math.max(0, Math.min(3, (+b.dataset.indent || 0) + (e.shiftKey ? -1 : 1))); b.dataset.indent = i; renumber(ed()); return true; }
    if (e.key === 'Backspace' && r.collapsed && kind !== 'p' && atBlockStart(b, r)) { setKind(b, 'p'); return true; }
    if (e.key === 'Enter' && !mod) {
      const empty = !b.textContent.replace(/​/g, '').trim() && !b.querySelector('.mde-math');
      if (list && empty) { setKind(b, 'p'); return true; }
      // split the block at the caret; a heading or a formula is followed by a paragraph, an item by an item
      if (!r.collapsed) r.deleteContents();
      const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(b, b.childNodes.length);
      const nb = document.createElement('div'); nb.className = 'mde-b';
      nb.dataset.k = list ? kind : 'p'; if (list) nb.dataset.indent = b.dataset.indent || 0;
      nb.appendChild(tail.extractContents());
      if (!nb.textContent.replace(/​/g, '') && !nb.querySelector('.mde-math')) nb.innerHTML = '<br>';
      if (!b.textContent.replace(/​/g, '') && !b.querySelector('.mde-math')) b.innerHTML = '<br>';
      b.after(nb); renumber(ed());
      const first = nb.firstChild && nb.firstChild.nodeType === 3 ? nb.firstChild : null;
      if (first) placeAt(first, 0); else placeAt(nb, 0);
      App.setDirty(true);
      return true;
    }
    return false;
  }

  // As-you-type: line prefixes and inline marks become formatting.
  const INLINE = [
    { re: /\$\$([^$]+)\$\$$/, math: true, display: true },
    { re: /(?<![$\\])\$([^$\s][^$]*?)\$$/, math: true, display: false },
    { re: /\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, tag: 'b' },
    { re: /(?<![*\\\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, tag: 'i' },
    { re: /\+\+([^+\s](?:[^+]*[^+\s])?)\+\+$/, tag: 'u' },
    { re: /~~([^~\s](?:[^~]*[^~\s])?)~~$/, tag: 's' },
    { re: /`([^`]+)`$/, tag: 'code' },
  ];
  function onInput(e) {
    if (!isMd()) return;
    const r = caret(); if (!r || !r.collapsed) return;
    const node = r.startContainer; if (node.nodeType !== 3) return;
    const b = blockAt(node); if (!b) return;
    const before = node.nodeValue.slice(0, r.startOffset);
    // a prefix at the start of a paragraph
    if ((b.dataset.k || 'p') === 'p' && node === firstText(b)) {
      const m = /^​?(#{1,3}|[-*+]|\d{1,4}[.)]) $/.exec(before);
      if (m) {
        const p = m[1];
        node.nodeValue = node.nodeValue.slice(r.startOffset);
        if (p[0] === '#') setKind(b, 'h' + p.length);
        else if (/\d/.test(p)) setKind(b, 'ol', 0);
        else setKind(b, 'li', 0);
        if (!node.nodeValue) node.nodeValue = ZW;
        placeAt(node, node.nodeValue === ZW ? 1 : 0);
        return;
      }
    }
    if (node.parentNode && node.parentNode.closest && node.parentNode.closest('code')) return;
    for (const T of INLINE) {
      const m = T.re.exec(before); if (!m) continue;
      const start = r.startOffset - m[0].length;
      const after = node.splitText(r.startOffset);
      node.nodeValue = node.nodeValue.slice(0, start);
      let el;
      if (T.math) { const t = document.createElement('span'); t.innerHTML = mathAtom(m[1], T.display, App.find(App.editingId)?.font?.color); el = t.firstChild; }
      else { el = document.createElement(T.tag); el.textContent = m[1]; }
      node.after(el);
      const gap = document.createTextNode(ZW); el.after(gap);
      if (!after.nodeValue) after.remove();
      placeAt(gap, 1);
      if (T.math && window.MathTeX && !MathTeX.ready) MathTeX.load();
      return;
    }
  }
  function firstText(b) { const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); return w.nextNode(); }

  // A click on a formula: back to its source, the caret before the closing $.
  function onPointerDown(e) {
    if (!isMd()) return;
    const atom = e.target.closest && e.target.closest('.mde-math'); if (!atom || !ed().contains(atom)) return;
    e.preventDefault();
    const mark = atom.dataset.display === '1' ? '$$' : '$', t = document.createTextNode(mark + (atom.dataset.src || '') + mark);
    atom.replaceWith(t); ed().focus(); placeAt(t, t.nodeValue.length - mark.length);
  }
  function onPaste(e) {
    if (!isMd()) return;
    const s = e.clipboardData && e.clipboardData.getData('text/plain'); if (s == null) return;
    e.preventDefault(); document.execCommand('insertText', false, s);
  }

  /* ---------- changing the type of a text (docs/ANALISI_TESTO_V2.md §5) ----------
   * Simple → Rich: the same letters (marks that Markdown would read are kept as letters); a bold, italic or underlined
   *   block becomes bold, italic or underlined text.
   * Simple → Math, Math → Simple: nothing changes (the text is the source).
   * Rich → Simple: what is read (headings and paragraphs as lines, "• " and "1. " for list items, formulas as $…$);
   *   the styles of parts of the text are lost.
   * Rich → Math: a text that is one formula ($…$ or $$…$$) becomes that formula; otherwise what is read, as Rich → Simple.
   * Math → Rich: the formula as a formula on its own line ($$…$$). */
  function plainOf(src) {
    let num = [];
    return Markdown.parse(src).map(b => {
      if (b.kind === 'gap') { num = []; return ''; }
      if (b.kind === 'math') return `$$${b.src}$$`;
      const text = b.runs.map(r => r.t === 'math' ? (r.display ? `$$${r.src}$$` : `$${r.src}$`) : r.s).join('');
      if (b.kind !== 'ol') num = [];
      if (b.kind === 'li') return '  '.repeat(b.indent) + '• ' + text;
      if (b.kind === 'ol') { num.length = b.indent + 1; num[b.indent] = (num[b.indent] || 0) + 1; return '  '.repeat(b.indent) + num[b.indent] + '. ' + text; }
      return text;
    }).join('\n');
  }
  function richOf(text, font) {
    const wrap = (l) => {
      const lead = l.match(/^\s*/)[0], trail = l.slice(lead.length).match(/\s*$/)[0], core = l.slice(lead.length, l.length - trail.length);
      if (!core) return l;
      let t = core;
      if (font && font.underline) t = `++${t}++`;
      if (font && font.italic) t = `*${t}*`;
      if (font && font.bold) t = `**${t}**`;
      return lead + t + trail;
    };
    return String(text || '').split('\n').map(l => {
      let e = escPlain(l).replace(/\$/g, '\\$');
      if (/^(#{1,3}\s|[-*+]\s|\d{1,4}[.)]\s)/.test(e)) e = '\\' + e;
      return wrap(e);
    }).join('\n');
  }
  function onlyFormula(src) {
    const s = String(src || '').trim(), m = /^\$\$([\s\S]+)\$\$$/.exec(s) || /^\$([^$][\s\S]*)\$$/.exec(s);
    return m && !m[1].includes('$') ? m[1].trim() : null;
  }
  function convertTextMode(o, mode) {
    const from = App.textModeOf(o), to = mode === 'markdown' || mode === 'latex' ? mode : 'simple';
    if (from === to || App.textModeFixed(o)) { if (to === 'simple') delete o.textMode; else o.textMode = to; return; }
    const t = o.text || '';
    if (from === 'simple' && to === 'markdown') {
      o.text = richOf(t, o.font);
      if (o.font) o.font = { ...o.font, bold: false, italic: false, underline: false };
      delete o.textEnvelope; delete o.kernPairs;
    } else if (from === 'simple' && to === 'latex') { delete o.textEnvelope; delete o.kernPairs; }
    else if (from === 'markdown') {
      // to simple: a style on all the text (all bold, all italic…) becomes the style of the block, as it came
      if (to === 'simple') {
        const runs = Markdown.parse(t).flatMap(b => b.runs || []).filter(r => r.t !== 'math' && r.s && r.s.trim());
        const all = (k) => runs.length > 0 && runs.every(r => r[k]);
        if (all('b') || all('i') || all('u')) o.font = { ...(o.font || window.Model.clone(window.Model.defaultShapeStyle().font)), bold: all('b'), italic: all('i'), underline: all('u') };
      }
      o.text = to === 'latex' ? (onlyFormula(t) ?? plainOf(t)) : plainOf(t);
    }
    else if (from === 'latex' && to === 'markdown') o.text = t.trim() ? `$$${t.trim()}$$` : '';
    if (to === 'simple') delete o.textMode; else o.textMode = to;
  }

  /* ---------- the source of a Rich text, while it is edited ----------
   * ⇧⌘M, or the button by the editor, switches between the formatted text and its Markdown source (monospaced); the
   * edit ends in either, and the source is what is saved. */
  function toggleSource() {
    const e = ed(); if (!App.editingId) return false;
    const o = App.find(App.editingId); if (!o || App.textModeOf(o) !== 'markdown') return false;
    if (e.classList.contains('md-edit')) {
      const src = fromHTML(e);
      e.classList.remove('md-edit'); e.classList.add('md-source');
      e.textContent = src;
    } else {
      const src = e.innerText.replace(/\n$/, '');
      e.classList.remove('md-source'); e.classList.add('md-edit');
      e.innerHTML = toHTML(src, (o.font || {}).color);
    }
    e.focus();
    const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);
    sourceButton(o);
    return true;
  }
  function sourceButton(o) {
    let b = $('#md-source-toggle');
    if (!o) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'md-source-toggle'; b.type = 'button';
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); toggleSource(); });
      $('#stage').append(b);
    }
    const src = ed().classList.contains('md-source');
    b.textContent = I18n.t(src ? 'md.showFormatted' : 'md.showSource');
    b.title = I18n.t('md.toggleTitle');
    b.setAttribute('aria-pressed', String(src));
    const r = ed().getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
    Object.assign(b.style, { left: (r.right - sr.left) + 'px', top: (r.top - sr.top - 24) + 'px' });
    b.hidden = false;
  }

  Object.assign(App, {
    convertTextMode, toggleMarkdownSource: toggleSource,
    // The text being edited, as it will be saved: Markdown rebuilt from the formatted editor, or the plain text.
    editorText() {
      const e = ed();
      return e.classList.contains('md-edit') ? fromHTML(e) : e.innerText.replace(/\n$/, ''); // (the source view: plain text)
    },
    mdEditKey: onKey,
    beginMarkdownEdit(o) {
      const e = ed();
      e.classList.add('md-edit');
      try { document.execCommand('styleWithCSS', false, false); } catch (err) { /* older engines */ }
      e.innerHTML = toHTML(o.text || '', (o.font || {}).color);
      e.style.whiteSpace = 'pre-wrap';
      sourceButton(o);
      if (window.MathTeX && !MathTeX.ready && Markdown.hasMath(o.text)) MathTeX.load().then(() => { if (App.editingId === o.id && isMd()) { e.innerHTML = toHTML(App.editorText(), (o.font || {}).color); } });
    },
    endMarkdownEdit() { ed().classList.remove('md-edit', 'md-source'); sourceButton(null); },
  });
  Object.assign(window.Markdown, { toHTML, fromHTML });
  document.addEventListener('input', onInput, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('paste', onPaste, true);
})();
