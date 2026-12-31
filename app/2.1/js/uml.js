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

/* Segmento — UML: the kinds, relations and messages, their rules, and the drawing of a class. A module (phase F4): it adds
 * to Model and Render what the engine does not have, and says through Kinds.drawing how a class is drawn. The part
 * that works on the document is in js/app/uml.js. */
(function () {
  'use strict';
  const M = window.Model, tr = (k, p) => I18n.t(k, p), esc = Render.esc, measureText = Render.measureText;

  /* ---------- UML class diagrams ----------
   * A class node is a shape with o.uml = { kind, name, stereotype, attrs, ops, showAttrs }: attrs and ops hold one
   * member per line ("- nome : String", "+ paga(importo : Double) : Boolean"); "{static}" underlines a member,
   * "{abstract}" sets it in italics. A relation is a line with o.umlRel; its look (head, dashes) follows from the kind
   * and the symbol always sits at the target end: A → B reads "A is part of / specialises / realises / depends on B". */
  const UML_KINDS = Object.defineProperties({}, Object.fromEntries(['class', 'abstract', 'interface', 'enum'].map(k => [k, { enumerable: true, get: () => tr('uml.kinds.' + k) }])));
  const UML_STEREOTYPES = { class: '', abstract: '«abstract»', interface: '«interface»', enum: '«enumeration»' };
  const UML_RELS = {
    association: { head: 'none', pattern: 'solid', scale: 1, ends: true },
    aggregation: { head: 'openDiamond', pattern: 'solid', scale: 1.5, ends: true },
    composition: { head: 'filledDiamond', pattern: 'solid', scale: 1.5, ends: true },
    generalization: { head: 'hollowArrow', pattern: 'solid', scale: 1.8 },
    realization: { head: 'hollowArrow', pattern: 'dash', scale: 1.8 },
    dependency: { head: 'openArrow', pattern: 'dash', scale: 1.5 },
  };
  /* Messages of a sequence diagram (a line between activations, line.seqMsg): the kind gives the look. Sync, async,
   * reply and destroy are chosen; create (to the head of an object) and self (between two activations of the same
   * lifeline) follow from where the line goes. */
  const SEQ_MSGS = {
    sync: { head: 'filledArrow', pattern: 'solid' },
    async: { head: 'openArrow', pattern: 'solid' },
    reply: { head: 'openArrow', pattern: 'dash' },
    destroy: { head: 'filledArrow', pattern: 'solid', stereo: '«destroy»' },
    create: { head: 'openArrow', pattern: 'dash', stereo: '«create»', auto: true },
    self: { head: 'openArrow', pattern: 'solid', auto: true },
  };
  // label and hint in the current language (js/locales: uml.rels.<kind>, uml.relHints.<kind>)
  for (const [k, r] of Object.entries(UML_RELS)) Object.defineProperties(r, { label: { get: () => tr('uml.rels.' + k) }, hint: { get: () => tr('uml.relHints.' + k) } });
  // Optional ends of an association (also aggregation, composition): line.umlEnds = { from: { mult, role }, to: { mult, role } },
  // written next to the class at that end. Common multiplicities, offered as suggestions:
  const UML_MULTS = ['1', '0..1', '*', '0..*', '1..*'];
  // Why a relation cannot join two nodes (null when it can). a and b are the uml data of source and target.
  function umlRelProblem(rel, a, b, self) {
    if (!a || !b || !UML_RELS[rel]) return null;
    const family = (k) => k === 'interface' ? 'interface' : k === 'enum' ? 'enum' : 'class';
    if (rel === 'generalization') {
      if (self) return tr('uml.problem.selfSpecialize');
      if (a.kind === 'enum' || b.kind === 'enum') return tr('uml.problem.enumSpecialize');
      if (family(a.kind) !== family(b.kind)) return tr('uml.problem.familySpecialize');
    }
    if (rel === 'realization') {
      if (self) return tr('uml.problem.selfRealize');
      if (b.kind !== 'interface') return tr('uml.problem.realizeInterface');
      if (a.kind === 'interface') return tr('uml.problem.interfaceRealize');
    }
    if ((rel === 'aggregation' || rel === 'composition') && family(b.kind) !== 'class') return tr('uml.problem.wholeClass');
    return null;
  }
  // The relation a new line between two nodes starts as.
  const umlDefaultRel = (a, b) => b && b.kind === 'interface' ? (a && a.kind === 'interface' ? 'generalization' : 'realization') : 'association';
  Object.assign(M, { UML_KINDS, UML_STEREOTYPES, UML_RELS, UML_MULTS, umlRelProblem, umlDefaultRel, SEQ_MSGS });

  /* ---------- UML classes ----------
   * Compartments stacked without gaps, all as wide as the node: the header (stereotype, small and plain; the name in
   * bold, bold italic for an abstract class), the attributes (or the values of an enumeration) and the operations,
   * left aligned. "{static}" underlines a member, "{abstract}" sets it in italics; the operations of an interface are
   * italic. Interfaces have no attributes compartment (unless shown) and a dashed outline; an enumeration shows its
   * operations only when it has some. Padding: 8 across, 6 down. Sizes are on the 10 pt grid of the class diagram. */
  const UML_PAD = { x: 8, y: 6 }, UML_GRID = 10, UML_MIN_W = 120, UML_EMPTY = 14;
  function umlMember(line, italic) {
    let t = String(line).replace(/\s+$/, ''), underline = false, it = !!italic;
    if (/\{static\}/i.test(t)) { underline = true; t = t.replace(/\s*\{static\}\s*/ig, ' '); }
    if (/\{abstract\}/i.test(t)) { it = true; t = t.replace(/\s*\{abstract\}\s*/ig, ' '); }
    return { t: t.trim(), italic: it, underline };
  }
  // Which compartments a node shows: 'name', 'attrs', 'ops'.
  function umlFields(o) {
    const u = o.uml || {}, k = u.kind || 'class';
    if (k === 'interface') return u.showAttrs ? ['name', 'attrs', 'ops'] : ['name', 'ops'];
    if (k === 'enum') return String(u.ops || '').trim() ? ['name', 'attrs', 'ops'] : ['name', 'attrs'];
    return ['name', 'attrs', 'ops'];
  }
  // Lines and boxes of every compartment, and the size the node needs.
  function umlLayout(o) {
    const u = o.uml || {}, k = u.kind || 'class', f = o.font || { family: 'Helvetica', size: 12, color: '#000' };
    const fs = +f.size || 12, lh = Math.round(fs * 1.3 * 100) / 100, small = Math.max(7, fs - 2);
    const lines = (s) => String(s || '').split('\n').filter(x => x.trim());
    const stereo = (u.stereotype ?? M.UML_STEREOTYPES[k] ?? '').trim();
    const sections = umlFields(o).map(field => {
      let rows;
      if (field === 'name') {
        rows = [];
        if (stereo) rows.push({ t: stereo, size: small, align: 'center' });
        rows.push({ t: u.name || 'Classe', size: fs, bold: true, italic: k === 'abstract', align: 'center' });
      } else rows = lines(u[field]).map(l => ({ ...umlMember(l, field === 'ops' && k === 'interface'), size: fs, align: 'left' }));
      return { field, rows };
    });
    let wNeed = UML_MIN_W;
    sections.forEach(s => s.rows.forEach(r => { r.w = measureText(r.t, { ...f, size: r.size, bold: !!r.bold, italic: !!r.italic }).width; wNeed = Math.max(wNeed, r.w + UML_PAD.x * 2); }));
    const W = Math.ceil(wNeed / UML_GRID) * UML_GRID;
    let y = 0;
    sections.forEach(s => {
      const hh = s.rows.reduce((a, r) => a + (r.size === fs ? lh : small * 1.3), 0);
      s.y = y; s.h = s.rows.length ? hh + UML_PAD.y * 2 : UML_EMPTY; y += s.h;
    });
    const H = Math.ceil(y / UML_GRID) * UML_GRID;
    if (sections.length) sections[sections.length - 1].h += H - y; // the last compartment takes the rest of the grid step
    return { w: W, h: H, sections, fs, lh, small };
  }
  // The compartments as drawn at the node's current size (its height spread over them as the layout made it).
  function umlSections(o) {
    const L = umlLayout(o), last = L.sections[L.sections.length - 1];
    if (last) last.h += Math.max(0, o.h - L.h);
    return L;
  }
  // The compartment under a point of the page ('name', 'attrs' or 'ops').
  function umlFieldAt(o, p) {
    const L = umlSections(o), y = p.y - o.y;
    const s = L.sections.find(s => y >= s.y && y < s.y + s.h) || L.sections[y < 0 ? 0 : L.sections.length - 1];
    return s ? s.field : 'name';
  }
  function umlSectionBox(o, field) {
    const L = umlSections(o), s = L.sections.find(s => s.field === field) || L.sections[0];
    return { x: o.x, y: o.y + s.y, w: o.w, h: s.h };
  }
  function umlSVG(o, hideField) {
    const L = umlSections(o), f = o.font || {}, color = f.color || '#000', st = o.stroke || {};
    const line = st.type === 'none' ? '' : `stroke="${st.color}" stroke-width="${st.width}"`;
    let out = '';
    L.sections.forEach((s, i) => {
      if (i && line) out += `<line class="uml-sep" x1="0" y1="${s.y}" x2="${o.w}" y2="${s.y}" ${line}/>`;
      if (s.field === hideField) return;
      let y = s.y + UML_PAD.y;
      s.rows.forEach(r => {
        const h = r.size === L.fs ? L.lh : r.size * 1.3;
        const x = r.align === 'center' ? o.w / 2 : UML_PAD.x;
        out += `<text class="uml-${s.field}" x="${x}" y="${(y + h / 2).toFixed(2)}" dominant-baseline="central" text-anchor="${r.align === 'center' ? 'middle' : 'start'}" font-family="${esc(f.family || 'Helvetica')}, Helvetica, Arial, sans-serif" font-size="${r.size}" font-weight="${r.bold ? 700 : 400}" font-style="${r.italic ? 'italic' : 'normal'}"${r.underline ? ' text-decoration="underline"' : ''} fill="${color}">${esc(r.t)}</text>`;
        y += h;
      });
    });
    return `<g class="uml-class" pointer-events="none">${out}</g>`;
  }
  Object.assign(Render, { umlLayout, umlSectionBox, umlFieldAt, umlFields });

  Kinds.drawing('uml', {
    match: o => !!o.uml, fixedText: true,
    text: (o, ctx) => umlSVG(o, ctx.editingId === o.id ? ctx.editingField : null),
    look: (o) => o.uml.kind === 'interface' && o.stroke && o.stroke.pattern !== 'dash' ? { ...o, stroke: { ...o.stroke, pattern: 'dash' } } : o, // an interface: dashed outline
    name: (o) => o.uml.name || tr('uml.kinds.class'),
    fieldAt: umlFieldAt, // the compartment a double click edits
    edit: (o, field) => App.beginUmlEdit(o, field || 'name'),
    commit: (o, field, txt) => App.setUml(o, field, field === 'name' ? txt : txt.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).join('\n')),
  });
})();
