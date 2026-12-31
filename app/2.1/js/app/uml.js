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

/* Segmento — UML class diagrams: classes, relations and their rules.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  const diagramHint = name => ({ type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { [name]: '' } } });
  // the rule of a member of a UML class: read it from o.uml, write it with setUml (one step of undo)
  const lines = text => text.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).join('\n');
  // the syntax of a member, line by line (§4.18): nothing if it is right, else what is wrong
  const VIS = '[+\\-#~]?\\s*', MODS = '(\\s*\\{(static|abstract)\\})*';
  const attrCheck = line => {
    if (/^\s*[+\-#~]?\s*:/.test(line)) return I18n.t('uml.err.noName');
    if (/:\s*(=|$)/.test(line.replace(/\{(static|abstract)\}/g, '').trimEnd())) return I18n.t('uml.err.noType');
    return new RegExp(`^\\s*${VIS}[\\p{L}_][\\p{L}\\p{N}_]*\\s*(\\[[^\\]]*\\])?(\\s*:\\s*[^=]+)?(\\s*=.*)?${MODS}\\s*$`, 'u').test(line) ? '' : I18n.t('uml.err.attr');
  };
  const opCheck = line => {
    if (!line.includes('(')) return I18n.t('uml.err.noParens');
    if ((line.match(/\(/g) || []).length !== (line.match(/\)/g) || []).length) return I18n.t('uml.err.parens');
    if (/\)\s*:\s*$/.test(line.replace(/\{(static|abstract)\}/g, '').trimEnd())) return I18n.t('uml.err.noReturn');
    return new RegExp(`^\\s*${VIS}[\\p{L}_][\\p{L}\\p{N}_]*\\s*\\(.*\\)(\\s*:\\s*\\S.*?)?${MODS}\\s*$`, 'u').test(line) ? '' : I18n.t('uml.err.op');
  };
  const UML_SYNTAX = [['uml.syntax.visibility', '+ − # ~'], ['uml.syntax.attribute', '- nome : Tipo [= valore]'],
    ['uml.syntax.operation', '+ nome(param : Tipo) : Ritorno'], ['uml.syntax.modifiers', '{static} {abstract}']];
  const member = (key, read, parse) => ({ read: read || (o => o.uml[key] ?? ''), write: (o, value) => App.setUml(o, key, value), parse });

  Object.assign(App, {
    isClassDiagram(h) { return !!(h && h.layout && h.layout.type === 'orthogonal' && h.layout.kind === 'class'); },
    /* ----- UML class diagrams (an orthogonal diagram whose nodes are UML classes) ----- */
    // A UML class node at (x, y), sized to its compartments.
    umlClass(x, y, uml) {
      const o = this.makeShape(x, y, 120, 60);
      o.uml = { kind: 'class', name: 'NuovaClasse', attrs: '', ops: '', ...uml };
      o.text = ''; o.radius = 0; o.fill = { ...o.fill, type: 'solid', color: '#ffffff' };
      this.fitUml(o); return o;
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
    // ----- sequence diagrams: the messages between the activations
    isSequenceDiagram(h) { return !!(h && h.layout && h.layout.type === 'swimlane' && h.layout.kind === 'sequence'); },
    // The sequence diagram a message belongs to.
    // The end of a message dragged in a sequence diagram (js/interact/edit.js): dropped on the lifeline of another
    // object, or (for a destruction) on one of its activations, it destroys that object there. true when handled.
    seqDropEnd(o, p) {
      const A0 = this.find(o.from), sd = A0 && this.sequenceDiagramOf(A0); if (!sd || !A0.layoutPos || A0.layoutLane) return false;
      const t = o.to && this.find(o.to), vert = sd.layout.orient !== 'horizontal', g = Layout.lanes(sd); if (!g) return false;
      let lane = g.lanes.find(ln => ln.id !== A0.layoutLaneId && (vert ? Math.abs(p.x - ln.line.x1) <= 10 && p.y >= ln.line.y1 && p.y <= ln.line.y2 + 30 : Math.abs(p.y - ln.line.y1) <= 10 && p.x >= ln.line.x1 && p.x <= ln.line.x2 + 30));
      // on an activation: an ordinary message attaches to it; a destruction destroys its object
      if (t && !t.layoutLane) { if (o.seqMsg !== 'destroy' || !t.layoutLaneId || t.layoutLaneId === A0.layoutLaneId) return false; lane = g.lanes.find(ln => ln.id === t.layoutLaneId); }
      if (!lane) return false;
      o.to = lane.id; o.seqMsg = 'destroy'; delete o.toMagnet;
      o.layoutMsgAt = Math.max(0, Math.min(vert ? A0.h : A0.w, vert ? p.y - A0.y : p.x - A0.x));
      o.points = [o.points[0], o.points[o.points.length - 1]];
      return true;
    },
    sequenceDiagramOf(o) { const g = this.diagramOf(o), h = g && this.host(g.id); return this.isSequenceDiagram(h) ? h : null; },
    // The kind a message of a sequence diagram must have: create to the head of an object, self between two
    // activations of the same lifeline, otherwise the one chosen (sync when none). null: not a message.
    seqKindOf(l) {
      const a = this.find(l.from), b = this.find(l.to);
      if (l.type !== 'line' || !a || !b || a === b || Layout.isHeader(a)) return null;
      if (Layout.isHeader(b)) return b.layoutLane === 'lane' && a.layoutLaneId !== b.id ? (l.seqMsg === 'destroy' ? 'destroy' : 'create') : null; // to the head: creation; to the lifeline: destruction
      if (a.layoutLaneId === b.layoutLaneId) return 'self';
      if (['sync', 'async', 'reply', 'destroy'].includes(l.seqMsg)) return l.seqMsg;
      if (l.seqMsg) return 'sync';
      return l.head === 'openArrow' ? (l.stroke && l.stroke.pattern === 'dash' ? 'reply' : 'async') : 'sync'; // drawn before the kinds
    },
    // Every message shows its kind: head, dashes, and «create» / «destroy» above its label.
    seqEnforce(h) {
      for (const l of h.objects) {
        const k = l.type === 'line' ? this.seqKindOf(l) : null;
        if (!k) { if (l.seqMsg) delete l.seqMsg; continue; }
        const r = M.SEQ_MSGS[k];
        l.seqMsg = k; l.head = r.head; l.tail = 'none';
        if (!l.stroke || l.stroke.pattern !== r.pattern) l.stroke = { ...l.stroke, pattern: r.pattern };
        const bare = String(l.text || '').replace(/^«(create|destroy)»\s*/, '');
        const text = r.stereo ? (bare ? r.stereo + '\n' + bare : r.stereo) : bare;
        if ((l.text || '') !== text) l.text = text;
      }
    },
    setSeqMsg(line, k) {
      if (!line || this.isLocked(line) || !['sync', 'async', 'reply', 'destroy'].includes(k)) return;
      const now = this.seqKindOf(line); if (!now || M.SEQ_MSGS[now].auto || now === k) return;
      const to = this.find(line.to); if (to && Layout.isHeader(to)) return; // a destruction on the lifeline stays one (redraw it to an activation for another kind)
      this.checkpoint(); line.seqMsg = k;
      // a destruction ends on the lifeline of the object (where the X is), not on its activation
      if (k === 'destroy' && to && to.layoutLaneId) { const hd = this.find(to.layoutLaneId); if (hd) { line.to = hd.id; delete line.toMagnet; } }
      this.changed();
    },
    fitUml(o) { if (!o || !o.uml) return; const L = R.umlLayout(o); o.w = L.w; o.h = L.h; },
    // The class diagram a node or relation belongs to.
    classDiagramOf(o) { const g = this.diagramOf(o), h = g && this.host(g.id); return this.isClassDiagram(h) ? h : null; },
    // Why a relation of this kind could not join the line's two classes (null if it can): the UML rules, and no circular inheritance.
    umlRelProblem(line, rel) {
      const a = this.find(line.from), b = this.find(line.to); if (!a || !b || !a.uml || !b.uml) return null;
      const p = M.umlRelProblem(rel, a.uml, b.uml, a === b); if (p) return p;
      if (rel === 'generalization' || rel === 'realization') { // circular inheritance: the target already inherits (through other lines) from the source
        const h = this.classDiagramOf(line), up = (id, seen) => { if (id === a.id) return true; if (seen.has(id)) return false; seen.add(id);
          return (h ? h.objects : []).some(l => l !== line && l.type === 'line' && l.from === id && ['generalization', 'realization'].includes(l.umlRel) && up(l.to, seen)); };
        if (up(b.id, new Set())) return tr('uml.problem.circular');
      }
      return null;
    },
    // Keeps a class diagram UML: shapes are classes sized to their content, and every relation has a kind whose look
    // (head, dashes) it always shows; a relation the two classes do not allow is marked (drawn in red).
    umlEnforce(h) {
      for (const o of h.objects) if (o.type !== 'line' && !o.isText && !o.uml && !o.layoutLane) { o.uml = { kind: 'class', name: (o.text || '').split('\n')[0].trim() || 'NuovaClasse', attrs: '', ops: '' }; o.text = ''; o.radius = 0; }
      for (const o of h.objects) if (o.uml) { const L = R.umlLayout(o); if (o.w !== L.w || o.h !== L.h) { o.w = L.w; o.h = L.h; } }
      for (const l of h.objects) {
        if (l.type !== 'line') continue;
        const a = this.find(l.from), b = this.find(l.to);
        if (!a || !b || !a.uml || !b.uml) { delete l.umlInvalid; continue; }
        if (!M.UML_RELS[l.umlRel]) l.umlRel = M.umlDefaultRel(a.uml, b.uml);
        const r = M.UML_RELS[l.umlRel];
        l.head = r.head; l.tail = 'none'; l.headScale = r.scale; l.stroke = { ...l.stroke, pattern: r.pattern };
        if (this.umlRelProblem(l, l.umlRel)) l.umlInvalid = true; else delete l.umlInvalid;
      }
    },
    // An optional end of an association: its multiplicity or role name ('' removes it).
    setUmlEnd(line, end, key, v) {
      if (!line || !['from', 'to'].includes(end) || !['mult', 'role'].includes(key) || this.isLocked(line)) return;
      v = String(v ?? '').trim();
      if ((line.umlEnds?.[end]?.[key] || '') === v) return;
      this.checkpoint();
      const E = line.umlEnds = line.umlEnds || {}, e = E[end] = E[end] || {};
      if (v) e[key] = v; else delete e[key];
      if (!e.mult && !e.role) delete E[end];
      if (!E.from && !E.to) delete line.umlEnds;
      this.changed();
    },
    setUmlRel(line, rel) { if (!line || !M.UML_RELS[rel] || line.umlRel === rel) return; this.edit(() => { line.umlRel = rel; }); },
    setUml(o, key, v) {
      if (!o || !o.uml || this.isLocked(o)) return;
      if (key === 'name') v = String(v).split('\n')[0].trim() || o.uml.name;
      if (o.uml[key] === v) return;
      this.checkpoint();
      if (key === 'kind') { // a new kind takes its usual stereotype, unless the user wrote another one
        const old = M.UML_STEREOTYPES[o.uml.kind] || '';
        if ((o.uml.stereotype ?? old) === old) delete o.uml.stereotype;
      }
      o.uml[key] = v; this.fitUml(o); this.changed();
    },
  });

  // Kinds of UML (js/kinds.js). A class has no points of its own to edit: the Point editor would turn it into a
  // loose outline over its compartments.
  Kinds.trait('uml', { match: o => !!o.uml, caps: { pointEdit: false } })
    .kind('umlclass', { order: 70, match: o => !!o.uml })
    .kind('umlline', { order: 50, match: o => o.type === 'line' && !!o.umlRel && !!App.classDiagramOf(o) });

  // The inspector's sections and layouts of UML (js/inspector.js, js/kinds.js); in js/inspector-sections.js until
  // phase C6 of the refactoring.
  {
    const { tr, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    const REL_ICONS = { association: '<path d="M3 9h22"/>', aggregation: '<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="#fff"/>', composition: '<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="currentColor"/>', generalization: '<path d="M3 9h14"/><path d="M17 4l8 5-8 5z" fill="#fff"/>', realization: '<path d="M3 9h14" stroke-dasharray="3 2"/><path d="M17 4l8 5-8 5z" fill="#fff"/>', dependency: '<path d="M3 9h21" stroke-dasharray="3 2"/><path d="M19 4l6 5-6 5" fill="none"/>' };
    Inspector
      // ---- a class of a UML class diagram ----------------------------------------------------------------------
      .section('umlclass', {
        // the class it edits; every control reads and writes the class through its rule (setUml keeps the size)
        target: ctx => ctx.o?.uml ? ctx.o : null,
        fields: [
          { label: 'uml.kind', type: 'select/text', property: 'kind', params: {
            binding: 'model', ariaLabel: 'uml.kindAria', options: Object.keys(M().UML_KINDS).map(key => [key, 'uml.kinds.' + key]),
            bind: member('kind', o => o.uml.kind || 'class'),
          } },
          { label: 'common.name', type: 'text', property: 'name', params: { binding: 'model', ariaLabel: 'uml.nameAria', bind: member('name') } },
          { label: 'uml.stereotype', type: 'text', property: 'stereotype', params: { binding: 'model', placeholderKey: 'uml.stereotypeNone',
            bind: member('stereotype', o => o.uml.stereotype ?? M().UML_STEREOTYPES[o.uml.kind || 'class'] ?? '') } },
          // the members: a temporary exception to the catalogue (a text/multi+mono will replace the textarea)
          // the members: structured text, one per line, checked line by line, with the syntax reminder under the last one
          { label: 'uml.attributes', type: 'text/multi+wide+mono', property: 'attrs', className: 'uml-attrs', labelAttrs: { 'data-uml-attrs-label': '' },
            visible: o => o.uml.kind !== 'interface' || !!o.uml.showAttrs,
            params: { binding: 'model', className: 'uml-members', lineCheck: attrCheck, bind: member('attrs', null, lines) } },
          { type: 'checkbox', property: 'showAttrs', className: 'uml-show-attrs', visible: o => o.uml.kind === 'interface',
            params: { binding: 'model', text: 'uml.showAttributes', bind: member('showAttrs', o => !!o.uml.showAttrs) } },
          { label: 'uml.operations', type: 'text/multi+wide+mono', property: 'ops', className: 'uml-ops',
            params: { binding: 'model', className: 'uml-members', lineCheck: opCheck, bind: member('ops', null, lines), syntax: UML_SYNTAX } },
          { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-uml-hint': '' } } },
        ],
        update(up, ctx) { // the words that follow the kind of the class
          const o = ctx.o && ctx.o.uml ? ctx.o : null; if (!o) return;
          const k = o.uml.kind || 'class';
          $('[data-uml-attrs-label]', up).textContent = tr(k === 'enum' ? 'uml.values' : 'uml.attributes');
          $('[data-uml-hint]', up).textContent = k === 'enum' || k === 'interface' ? tr(k === 'enum' ? 'uml.enumHint' : 'uml.interfaceHint') : ''; // the syntax of the members is behind «Sintassi»
        },
      })
      // ---- a relation between two classes ------------------------------------------------------------------------
      .section('umlrel', {
        target: ctx => ctx.o?.type === 'line' && ctx.o.umlRel ? ctx.o : null,
        fields: [
          { label: 'uml.relKind', type: 'select/preview', property: 'kind', params: {
            binding: 'model', popupId: 'field-choice-uml-rel-kind', bind: { read: l => l.umlRel, write: (l, value) => App.setUmlRel(l, value) }, options: Object.keys(M().UML_RELS).map(key => [key, 'uml.rels.' + key]),
            preview: key => `<svg viewBox="0 0 28 18" width="36" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${REL_ICONS[key]}</svg>`,
          } },
          diagramHint('data-uml-rel-hint'),
          { type: 'slot', bare: true, params: { tag: 'p', className: 'uml-warning', attrs: { 'data-uml-warning': '', hidden: '' } } },
          { type: 'slot', bare: true, params: { className: 'uml-ends', fields: [
            { render: () => `<datalist id="uml-mults">${M().UML_MULTS.map(m => `<option value="${esc(m)}">`).join('')}</datalist>` },
            ...[['from', 'source'], ['to', 'target']].map(([end, label]) => ({
              label: 'uml.' + label, labelAttrs: { 'data-uml-end-label': end }, controlClass: 'uml-end-pair',
              controls: [['mult', 'Mult'], ['role', 'Role']].map(([property, suffix]) => ({
                type: 'text', property: end + '.' + property, params: { binding: 'model', placeholderKey: 'uml.' + property + 'Short',
                  bind: { read: l => l.umlEnds?.[end]?.[property] || '', write: (l, value) => App.setUmlEnd(l, end, property, value) },
                  ariaLabel: 'uml.' + label + suffix, attrs: property === 'mult' ? { list: 'uml-mults' } : {},
                },
              })),
            })),
            { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', text: 'uml.endsHint' } },
          ] } },
        ],
        update(rp, ctx) {
          const l = ctx.o && ctx.o.type === 'line' && ctx.o.umlRel ? ctx.o : null; if (!l) return;
          const App = A(), Model = M();
          const select = $('select[data-model="kind"]', rp); // the kinds that the two classes do not allow are off, with the reason
          for (const b of $$('.field-popover [data-field-choice]', select.parentElement)) {
            const k = b.dataset.fieldChoice, why = App.umlRelProblem(l, k);
            b.disabled = !!why && l.umlRel !== k;
            b.title = why || tr('uml.relHints.' + k);
          }
          select.nextElementSibling.disabled = App.isLocked(l);
          $('[data-uml-rel-hint]', rp).textContent = Model.UML_RELS[l.umlRel] ? tr('uml.relHints.' + l.umlRel) : '';
          {
            const ends = $('.uml-ends', rp), a = App.find(l.from), b = App.find(l.to); ends.hidden = !Model.UML_RELS[l.umlRel]?.ends;
            $('[data-uml-end-label="from"]', rp).title = a?.uml?.name || ''; $('[data-uml-end-label="to"]', rp).title = b?.uml?.name || '';
          }
          const w = $('[data-uml-warning]', rp), why = App.umlRelProblem(l, l.umlRel); w.hidden = !why; w.textContent = why ? tr('uml.notAllowed', { why }) : '';
        },
      });
    Kinds
      // a class of a UML class diagram, and a relation between two classes (its look follows from its kind)
      .layout('umlclass', {
        sections: [['umlclass', 'open'], ['geometry', 'closed'], ['fill', 'closed'], ['stroke', 'closed'], ['text', 'closed'], ['shadow', 'opt'], ['connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => { const o = ctx.o; return { title: o.uml.name || tr('uml.kinds.class'), subtitle: tr('ins.umlClassSubtitle', { kind: tr('uml.kinds.' + (M().UML_KINDS[o.uml.kind] ? o.uml.kind : 'class')) }), glyph: 'schema' }; },
      })
      .bar('umlclass', { shown: ['@order', 'edit.connectedObjects'] })
      .bar('umlline', { shown: ['line.reverse'], more: ['edit.connectedObjects'] })
      .layout('umlline', {
        sections: [['umlrel', 'open'], ['stroke', 'closed'], ['path', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => { const o = ctx.o; return { title: tr('pane.umlrel'), subtitle: (M().UML_RELS[o.umlRel] ? tr('uml.rels.' + o.umlRel) : '') + (o.umlInvalid ? tr('ins.umlNotAllowed') : ''), glyph: 'conversion_path' }; },
      });
  }

  // A message of a sequence diagram: its kind (sync, async, reply, destroy; create and self follow from where the line
  // goes) in the inspector, like the kind of a relation of a class diagram.
  {
    const { tr, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model;
    const CHOSEN = ['sync', 'async', 'reply', 'destroy'];
    const ICONS = {
      sync: '<path d="M3 9h16"/><path d="M18 5l7 4-7 4z" fill="currentColor"/>',
      async: '<path d="M3 9h21"/><path d="M18 5l7 4-7 4"/>',
      reply: '<path d="M3 9h21" stroke-dasharray="3 2"/><path d="M18 5l7 4-7 4"/>',
      destroy: '<path d="M3 9h12"/><path d="M12 5l7 4-7 4z" fill="currentColor"/><path d="M21 5l6 8M27 5l-6 8"/>',
    };
    Kinds.kind('seqline', { order: 50, match: o => o.type === 'line' && !!o.seqMsg && !!App.sequenceDiagramOf(o) });
    const preview = icons => key => `<svg viewBox="0 0 28 18" width="36" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
    Inspector.section('seqmsg', {
      target: ctx => ctx.o?.type === 'line' && ctx.o.seqMsg ? ctx.o : null,
      fields: [
        { label: 'seq.msgKind', type: 'select/preview', property: 'seqMsg',
          visible: l => !M().SEQ_MSGS[l.seqMsg]?.auto,
          // a destruction drawn on the lifeline stays one (redraw it to an activation for another kind)
          active: l => !(l.seqMsg === 'destroy' && !!window.Layout && Layout.isHeader(A().find(l.to))) || tr('seq.destroyStays'),
          params: { binding: 'model', popupId: 'field-choice-seq-msg', options: CHOSEN.map(key => [key, 'seq.msgs.' + key]), preview: preview(ICONS),
            bind: { read: l => l.seqMsg, write: (l, value) => A().setSeqMsg(l, value) } } },
        { type: 'readout', bare: true, property: 'seqHint', params: { tag: 'p', className: 'hint', binding: 'model', attrs: { 'data-seq-msg-hint': '' },
          bind: { read: l => tr('seq.msgHints.' + l.seqMsg) } } },
      ],
    });
    Kinds
      .bar('seqline', { shown: ['line.editLabel'], more: ['edit.connectedObjects'] })
      .layout('seqline', {
        sections: [['seqmsg', 'open'], ['stroke', 'closed'], ['path', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => ({ title: tr('pane.seqmsg'), subtitle: tr('seq.msgs.' + ctx.o.seqMsg), glyph: 'conversion_path' }),
      });
  }

  // The complex objects UML adds: classes on the free graph, messages between lifelines on the lanes.
  Kinds.diagram('class', {
    order: 40, type: 'orthogonal', sub: true, match: L => L.type === 'orthogonal' && L.kind === 'class', list: 'model', panel: 'class', addLabel: 'lb.op.add-node2',
    create({ p, put, link }) { // two classes, one attribute and one operation each, and an association between them
      const x = Math.round(p.x / 10) * 10, y = Math.round(p.y / 10) * 10;
      const a = put(this.umlClass(x, y, { name: tr('diagram.uml.classA'), attrs: '-id : Integer', ops: '+ operation() : void' }));
      const b = put(this.umlClass(x + 260, y, { name: tr('diagram.uml.classB'), attrs: '-id : Integer', ops: '+ operation() : void' }));
      link(a, b).umlRel = 'association';
    },
    enforce(h) { this.umlEnforce(h); },
    newNode(src) {
      const o = this.umlClass(0, 0);
      if (src) { o.font = M.clone(src.font); o.stroke = M.clone(src.stroke); o.fill = M.clone(src.fill); this.fitUml(o); }
      return o;
    },
  });
  Kinds.diagram('sequence', {
    order: 60, type: 'swimlane', sub: true, match: L => L.type === 'swimlane' && L.kind === 'sequence', list: 'model', panel: 'sequence',
    create({ p, put }) { this.startLanes(p, put); },
    enforce(h) { this.seqEnforce(h); },
    dropEnd(o, p) { return this.seqDropEnd(o, p); },
    // A line drawn from an activation. No message between two activations of the same lifeline (a self message goes from
    // an activation to itself); one dropped on the lifeline of another object destroys it (the X ends it there).
    newLink(d) {
      const A0 = this.find(d.from), sd = this.sequenceDiagramOf(A0); if (!sd || !A0.layoutPos || A0.layoutLane) return null;
      const B0 = d.to && this.find(d.to), vert = sd.layout.orient !== 'horizontal';
      if (B0 && B0 !== A0 && !B0.layoutLane && B0.layoutLaneId === A0.layoutLaneId) { this.toast(tr('seq.sameLane')); return false; }
      const g = d.to ? null : Layout.lanes(sd);
      const lifeline = g && g.lanes.find(ln => ln.id !== A0.layoutLaneId && (vert ? Math.abs(d.end.x - ln.line.x1) <= 10 && d.end.y >= ln.line.y1 && d.end.y <= ln.line.y2 + 30 : Math.abs(d.end.y - ln.line.y1) <= 10 && d.end.x >= ln.line.x1 && d.end.x <= ln.line.x2 + 30));
      return {
        made: (made) => {
          if (!lifeline) return;
          made.to = lifeline.id; made.seqMsg = 'destroy'; delete made.toMagnet;
          made.layoutMsgAt = Math.max(0, Math.min(vert ? A0.h : A0.w, vert ? d.end.y - A0.y : d.end.x - A0.x));
        },
        // its kind and look follow (seqEnforce); one drawn from an activation to itself is a self message, to a new
        // activation nested in it a little further down
        added: (ln) => {
          if (ln.to !== A0.id) return;
          const N = M.clone(A0);
          N.id = M.uid(); N.text = ''; delete N.layoutAt;
          if (vert) N.h = 40; else N.w = 40;
          N.layoutPos = { u: A0.layoutPos.u, v: Math.round(A0.layoutPos.v + Math.min(20, (vert ? A0.h : A0.w) / 2)) };
          N.x = A0.x; N.y = A0.y; N.layoutAt = { x: N.x, y: N.y };
          this.addObject(N, sd);
          ln.to = N.id; ln.points = [ln.points[0], ln.points[ln.points.length - 1]]; delete ln.toMagnet; delete ln.fromMagnet;
        },
      };
    },
  });
})();
