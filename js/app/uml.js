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
  const diagramKind = (property, label, options, icons, params = {}) => ({
    type: 'segmented/icons', property, bare: true, params: {
      ariaLabel: label, binding: 'diagram-kind', optionBinding: property, options,
      preview: key => `<svg viewBox="0 0 28 18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`,
      ...params,
    },
  });
  const diagramHint = name => ({ type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { [name]: '' } } });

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
    setUmlRel(line, rel) { if (!line || !M.UML_RELS[rel] || line.umlRel === rel) return; this.checkpoint(); line.umlRel = rel; this.changed(); },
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
        fields: [
          { label: 'uml.kind', type: 'select/text', property: 'kind', params: {
            binding: 'uml', ariaLabel: 'uml.kindAria', options: Object.keys(M().UML_KINDS).map(key => [key, 'uml.kinds.' + key]),
          } },
          { label: 'common.name', type: 'text', property: 'name', params: { binding: 'uml', ariaLabel: 'uml.nameAria' } },
          { label: 'uml.stereotype', type: 'text', property: 'stereotype', params: { binding: 'uml', placeholderKey: 'uml.stereotypeNone' } },
          { label: 'uml.attributes', type: 'textarea', property: 'attrs', className: 'uml-attrs', labelAttrs: { 'data-uml-attrs-label': '' },
            params: { binding: 'uml', className: 'uml-members', attrs: { rows: 3, spellcheck: 'false' } } },
          { type: 'checkbox', property: 'showAttrs', className: 'uml-show-attrs', params: { binding: 'uml', text: 'uml.showAttributes' } },
          { label: 'uml.operations', type: 'textarea', property: 'ops', className: 'uml-ops',
            params: { binding: 'uml', className: 'uml-members', attrs: { rows: 3, spellcheck: 'false' } } },
          { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-uml-hint': '' } } },
        ],
        update(up, ctx) {
          const o = ctx.o && ctx.o.uml ? ctx.o : null; if (!o) return;
          const u = o.uml, k = u.kind || 'class';
          for (const el of $$('[data-uml]', up)) {
            if (el === document.activeElement) continue; const key = el.dataset.uml;
            if (el.type === 'checkbox') el.checked = !!u[key]; else el.value = key === 'stereotype' ? (u.stereotype ?? M().UML_STEREOTYPES[k] ?? '') : (u[key] ?? ''); el.disabled = A().isLocked(o);
          }
          $('[data-uml-attrs-label]', up).textContent = tr(k === 'enum' ? 'uml.values' : 'uml.attributes');
          $('.uml-attrs', up).hidden = k === 'interface' && !u.showAttrs; $('.uml-show-attrs', up).hidden = k !== 'interface';
          $('[data-uml-hint]', up).textContent = tr(k === 'enum' ? 'uml.enumHint' : k === 'interface' ? 'uml.interfaceHint' : 'uml.membersHint');
        },
        on: {
          change(e) {
            const ue = e.target.closest('[data-uml]'); if (!ue) return false;
            const o = A().selectedObjects()[0];
            if (o && o.uml) { const k = ue.dataset.uml; A().setUml(o, k, ue.type === 'checkbox' ? ue.checked : k === 'attrs' || k === 'ops' ? ue.value.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).join('\n') : ue.value); }
            return true;
          },
        },
      })
      // ---- a relation between two classes ------------------------------------------------------------------------
      .section('umlrel', {
        fields: [
          diagramKind('uml-rel', 'uml.relKind', Object.keys(M().UML_RELS).map(key =>
            [key, 'uml.rels.' + key, 'uml.relHints.' + key, 'uml.rels.' + key]), REL_ICONS),
          diagramHint('data-uml-rel-hint'),
          { type: 'slot', bare: true, params: { tag: 'p', className: 'uml-warning', attrs: { 'data-uml-warning': '', hidden: '' } } },
          { type: 'slot', bare: true, params: { className: 'uml-ends', fields: [
            { render: () => `<datalist id="uml-mults">${M().UML_MULTS.map(m => `<option value="${esc(m)}">`).join('')}</datalist>` },
            ...[['from', 'source'], ['to', 'target']].map(([end, label]) => ({
              label: 'uml.' + label, labelAttrs: { 'data-uml-end-label': end }, controlClass: 'uml-end-pair',
              controls: [['mult', 'Mult'], ['role', 'Role']].map(([property, suffix]) => ({
                type: 'text', property, params: { binding: 'uml-end-k', placeholderKey: 'uml.' + property + 'Short',
                  ariaLabel: 'uml.' + label + suffix, attrs: { 'data-uml-end': end, ...(property === 'mult' ? { list: 'uml-mults' } : {}) },
                },
              })),
            })),
            { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', text: 'uml.endsHint' } },
          ] } },
        ],
        update(rp, ctx) {
          const l = ctx.o && ctx.o.type === 'line' && ctx.o.umlRel ? ctx.o : null; if (!l) return;
          const App = A(), Model = M();
          for (const b of $$('[data-uml-rel]', rp)) {
            const k = b.dataset.umlRel, why = App.umlRelProblem(l, k);
            b.disabled = App.isLocked(l) || (!!why && l.umlRel !== k);
            b.title = why || tr('uml.relHints.' + k);
          }
          Fields.setSegmentedValue($('[data-seg-diagram-kind]', rp), l.umlRel);
          $('[data-uml-rel-hint]', rp).textContent = Model.UML_RELS[l.umlRel] ? tr('uml.relHints.' + l.umlRel) : '';
          {
            const ends = $('.uml-ends', rp), a = App.find(l.from), b = App.find(l.to); ends.hidden = !Model.UML_RELS[l.umlRel]?.ends;
            $('[data-uml-end-label="from"]', rp).title = a?.uml?.name || ''; $('[data-uml-end-label="to"]', rp).title = b?.uml?.name || '';
            for (const el of $$('[data-uml-end]', rp)) { if (el !== document.activeElement) el.value = l.umlEnds?.[el.dataset.umlEnd]?.[el.dataset.umlEndK] || ''; el.disabled = App.isLocked(l); }
          }
          const w = $('[data-uml-warning]', rp), why = App.umlRelProblem(l, l.umlRel); w.hidden = !why; w.textContent = why ? tr('uml.notAllowed', { why }) : '';
        },
        on: {
          click(e) { const relBtn = e.target.closest('[data-uml-rel]'); if (relBtn && !relBtn.disabled) { const l = A().selectedObjects()[0]; if (l) A().setUmlRel(l, relBtn.dataset.umlRel); } return !!relBtn; },
          change(e) { const ee = e.target.closest('[data-uml-end]'); if (!ee) return false; const l = A().selectedObjects()[0]; if (l && l.type === 'line') A().setUmlEnd(l, ee.dataset.umlEnd, ee.dataset.umlEndK, ee.value); return true; },
        },
      });
    Kinds
      // a class of a UML class diagram, and a relation between two classes (its look follows from its kind)
      .layout('umlclass', {
        sections: [['umlclass', 'open'], ['geometry', 'closed'], ['fill', 'closed'], ['stroke', 'closed'], ['font', 'closed'], ['shadow', 'opt'], ['connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => { const o = ctx.o; return { title: o.uml.name || tr('uml.kinds.class'), subtitle: tr('ins.umlClassSubtitle', { kind: tr('uml.kinds.' + (M().UML_KINDS[o.uml.kind] ? o.uml.kind : 'class')) }), glyph: 'schema' }; },
      })
      .bar('umlclass', { shown: ['arrange.bringToFront', 'arrange.sendToBack', 'edit.connectedObjects'] })
      .bar('umlline', { shown: ['line.reverse'], more: ['edit.connectedObjects'] })
      .layout('umlline', {
        sections: [['umlrel', 'open'], ['stroke', 'closed'], ['line', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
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
    Inspector.section('seqmsg', {
      fields: [
        diagramKind('seq-msg', 'seq.msgKind', CHOSEN.map(key =>
          [key, 'seq.msgs.' + key, 'seq.msgHints.' + key, 'seq.msgs.' + key]), ICONS, { attrs: { 'data-seq-msgs': '' } }),
        diagramHint('data-seq-msg-hint'),
      ],
      update(up, ctx) {
        const l = ctx.o && ctx.o.type === 'line' && ctx.o.seqMsg ? ctx.o : null; if (!l) return;
        const auto = !!M().SEQ_MSGS[l.seqMsg]?.auto;
        $('[data-seq-msgs]', up).hidden = auto;
        for (const b of $$('[data-seq-msg]', up)) {
          b.disabled = A().isLocked(l) || (l.seqMsg === 'destroy' && b.dataset.seqMsg !== 'destroy' && !!window.Layout && Layout.isHeader(A().find(l.to)));
        }
        Fields.setSegmentedValue($('[data-seq-msgs]', up), l.seqMsg);
        $('[data-seq-msg-hint]', up).textContent = tr('seq.msgHints.' + l.seqMsg);
      },
      on: {
        click(e) { const b = e.target.closest('[data-seq-msg]'); if (b && !b.disabled) { const l = A().selectedObjects()[0]; if (l) A().setSeqMsg(l, b.dataset.seqMsg); } return !!b; },
      },
    });
    Kinds
      .bar('seqline', { shown: ['line.editLabel'], more: ['edit.connectedObjects'] })
      .layout('seqline', {
        sections: [['seqmsg', 'open'], ['stroke', 'closed'], ['line', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => ({ title: tr('pane.seqmsg'), subtitle: tr('seq.msgs.' + ctx.o.seqMsg), glyph: 'conversion_path' }),
      });
  }
  // The kind of a dependency of a Gantt (docs/ANALISI_GANTT.md): FS, SS, FF, SF, chosen in the inspector.
  {
    const { tr, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    const ICONS = {
      FS: '<rect x="2" y="2" width="10" height="5" rx="1"/><rect x="16" y="11" width="10" height="5" rx="1"/><path d="M12 4.5h2v9h1.5"/>',
      SS: '<rect x="5" y="2" width="10" height="5" rx="1"/><rect x="9" y="11" width="10" height="5" rx="1"/><path d="M5 4.5H2.5v9h5.5"/>',
      FF: '<rect x="4" y="2" width="10" height="5" rx="1"/><rect x="8" y="11" width="12" height="5" rx="1"/><path d="M14 4.5h11v9h-3.5"/>',
      SF: '<rect x="16" y="2" width="10" height="5" rx="1"/><rect x="2" y="11" width="10" height="5" rx="1"/><path d="M16 4.5h-2v9h-0.5"/>',
    };
    Kinds.kind('ganttdep', { order: 50, match: o => o.type === 'line' && !!o.ganttDep && !!App.ganttOf(o) });
    Inspector.section('ganttdep', {
      fields: [
        diagramKind('gantt-dep', 'gantt.depKind', Gantt.DEPS.map(key =>
          [key, key, 'gantt.deps.' + key, 'gantt.depNames.' + key]), ICONS, { showText: true }),
        diagramHint('data-gantt-dep-hint'),
      ],
      update(up, ctx) {
        const l = ctx.o && ctx.o.type === 'line' && ctx.o.ganttDep ? ctx.o : null; if (!l) return;
        for (const b of $$('[data-gantt-dep]', up)) b.disabled = A().isLocked(l);
        Fields.setSegmentedValue($('[data-seg-diagram-kind]', up), l.ganttDep);
        $('[data-gantt-dep-hint]', up).textContent = tr('gantt.deps.' + l.ganttDep);
      },
      on: {
        click(e) { const b = e.target.closest('[data-gantt-dep]'); if (b && !b.disabled) { const l = A().selectedObjects()[0]; if (l) A().setGanttDep(l, b.dataset.ganttDep); } return !!b; },
      },
    });
    Kinds
      .bar('ganttdep', { shown: ['line.editLabel'], more: ['edit.connectedObjects'] })
      .layout('ganttdep', {
        sections: [['ganttdep', 'open'], ['stroke', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
        heading: ctx => ({ title: tr('pane.ganttdep'), subtitle: tr('gantt.depNames.' + ctx.o.ganttDep), glyph: 'conversion_path' }),
      });
  }
  // An element of a Gantt: its kind, start, duration and progress (a summary's are derived: shown, not editable).
  {
    const { tr, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    Kinds.kind('ganttel', { order: 50, match: o => o.type !== 'line' && !!o.gantt && !!App.ganttOf(o) });
    const field = (key, min, max) => ({ label: 'gantt.field.' + key, type: 'number/single', property: key,
      attrs: { 'data-gantt-row': key },
      params: { binding: 'gantt-k', min, max, step: 1, unit: key === 'progress' ? '%' : '' },
    });
    const suggestions = 'gantt-res-list';
    const addResources = input => {
      const o = A().selectedObjects()[0], names = input.value.split(',').map(name => name.trim()).filter(Boolean);
      input.value = '';
      if (o?.gantt && names.length) A().setGanttResources(o, [...(o.gantt.resources || []), ...names]);
    };
    Inspector.section('ganttel', {
      fields: [
        { label: 'gantt.field.name', type: 'text', property: 'name',
          params: { binding: 'gantt-name-field' } },
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-gantt-kind': '' } } },
        field('start', 1), field('duration', 1), field('progress', 0, 100),
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-gantt-el-hint': '' } } },
        { label: 'gantt.field.resources', type: 'list', property: 'resources', className: 'gantt-res-edit', params: {
          suggestions,
          input: { type: 'text', property: '', params: { binding: 'gantt-res-add', placeholderKey: 'gantt.resAdd', attrs: { list: suggestions } } },
          add: { type: 'button', property: '', params: { binding: 'gantt-res-save', className: 'field-step', icon: 'plus', ariaLabel: 'gantt.addResource' } },
        } },
      ],
      update(up, ctx) {
        const o = ctx.o && ctx.o.gantt ? ctx.o : null; if (!o) return;
        const k = Gantt.kindOf(o), derived = k === 'summary', locked = A().isLocked(o);
        $('[data-gantt-kind]', up).textContent = tr('gantt.kinds.' + k);
        for (const inp of $$('[data-gantt-k]', up)) {
          const f = inp.dataset.ganttK;
          $(`[data-gantt-row="${f}"]`, up).hidden = k === 'milestone' && f !== 'start';
          for (const control of $$('button, input', inp.closest('.field-number'))) control.disabled = derived || locked;
          if (document.activeElement !== inp) inp.value = String(Math.round(+o.gantt[f] || 0) + (f === 'start' ? 1 : 0)); // units counted from 1
        }
        $('[data-gantt-el-hint]', up).textContent = derived ? tr('gantt.derived') : '';
        const nf = $('[data-gantt-name-field]', up); if (document.activeElement !== nf) nf.value = String(o.text || '').split('\n')[0]; nf.disabled = locked;
        const res = Array.isArray(o.gantt.resources) ? o.gantt.resources : [];
        const list = $('[data-field-list="resources"]', up), input = $('[data-gantt-res-add]', list);
        Fields.setListItems(list, res, {
          removeBinding: 'gantt-res-del', removeLabel: name => tr('gantt.resRemoveNamed', { name }), disabled: locked,
        });
        const available = Gantt.allResources(A().ganttOf(o)).filter(name => !res.includes(name));
        const datalist = $(`#${suggestions}`, list);
        if (datalist._key !== JSON.stringify(available)) {
          datalist._key = JSON.stringify(available);
          datalist.replaceChildren(...available.map(name => new Option(name, name)));
        }
        if (list.dataset.object !== o.id) { input.value = ''; list.dataset.object = o.id; }
        input.disabled = $('[data-gantt-res-save]', list).disabled = locked;
        $('.gantt-res-edit', up).hidden = o.gantt.kind !== 'task'; // resources are assigned to tasks
      },
      on: {
        step(e) {
          const input = e.target, key = input.dataset.ganttK, o = A().selectedObjects()[0];
          if (!key) return false;
          if (!input.disabled && o?.gantt) A().setGanttField(o, key, (+o.gantt[key] || 0) + e.delta);
          return true;
        },
        click(e) {
          const b = e.target.closest('[data-gantt-res-del], [data-gantt-res-save]'); if (!b) return false;
          const list = b.closest('[data-field-list]'), input = $('[data-gantt-res-add]', list);
          if (b.hasAttribute('data-gantt-res-save')) {
            addResources(input);
            input.focus();
            return true;
          }
          const o = A().selectedObjects()[0];
          if (o?.gantt) A().setGanttResources(o, (o.gantt.resources || []).filter(name => name !== b.dataset.ganttResDel));
          return true;
        },
        keydown(e) {
          const add = e.target.closest('[data-gantt-res-add]'), nm = e.target.closest('[data-gantt-name-field]');
          if (e.key === 'Enter' && add) { e.preventDefault(); add.dispatchEvent(new Event('change', { bubbles: true })); return true; }
          if (e.key === 'Enter' && nm) { e.preventDefault(); nm.blur(); return true; }
          return false;
        },
        change(e) {
          const nm = e.target.closest('[data-gantt-name-field]'); if (nm) { const o = A().selectedObjects()[0]; if (o && o.gantt) A().setGanttName(o, nm.value); return true; }
          const add = e.target.closest('[data-gantt-res-add]'); if (add) { addResources(add); return true; } // Return or leaving the field
          const inp = e.target.closest('[data-gantt-k]'); if (!inp) return false;
          const o = A().selectedObjects()[0]; if (o && o.gantt) A().setGanttField(o, inp.dataset.ganttK, inp.dataset.ganttK === 'start' ? +inp.value - 1 : inp.value); // the start is shown counted from 1, as in the header
          return true;
        },
      },
    });
    Kinds.bar('ganttel', { shown: ['edit.connectedObjects'], more: ['edit.similarObjects'] });
    Kinds.layout('ganttel', {
      sections: [['ganttel', 'open'], ['fill', 'closed'], ['stroke', 'closed'], ['text-group', 'closed'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => ({ title: String(ctx.o.text || '').split('\n')[0] || tr('gantt.kinds.' + Gantt.kindOf(ctx.o)), subtitle: tr('gantt.kinds.' + Gantt.kindOf(ctx.o)), glyph: 'schema' }),
    });
  }
})();
