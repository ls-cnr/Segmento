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
    const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    const REL_ICONS = { association: '<path d="M3 9h22"/>', aggregation: '<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="#fff"/>', composition: '<path d="M3 9h12"/><path d="M15 9l5-4 5 4-5 4z" fill="currentColor"/>', generalization: '<path d="M3 9h14"/><path d="M17 4l8 5-8 5z" fill="#fff"/>', realization: '<path d="M3 9h14" stroke-dasharray="3 2"/><path d="M17 4l8 5-8 5z" fill="#fff"/>', dependency: '<path d="M3 9h21" stroke-dasharray="3 2"/><path d="M19 4l6 5-6 5" fill="none"/>' };
    Inspector
      // ---- a class of a UML class diagram ----------------------------------------------------------------------
      .section('umlclass', {
        body: () => `<div class="irow"><span class="ilabel"${tx('uml.kind')}</span><span class="ictl"><select class="popup" data-uml="kind"${ta('aria-label', 'uml.kindAria')}>${Object.keys(M().UML_KINDS).map(k => `<option value="${k}"${tx('uml.kinds.' + k)}</option>`).join('')}</select></span></div>` +
          `<div class="irow"><span class="ilabel"${tx('common.name')}</span><span class="ictl"><input class="field" type="text" data-uml="name"${ta('aria-label', 'uml.nameAria')}></span></div>` +
          `<div class="irow"><span class="ilabel"${tx('uml.stereotype')}</span><span class="ictl"><input class="field" type="text" data-uml="stereotype"${ta('placeholder', 'uml.stereotypeNone')}${ta('aria-label', 'uml.stereotype')}></span></div>` +
          `<div class="irow uml-attrs"><span class="ilabel" data-uml-attrs-label${tx('uml.attributes')}</span><span class="ictl"><textarea class="field area uml-members" data-uml="attrs" rows="3" spellcheck="false"${ta('aria-label', 'uml.attributes')}></textarea></span></div>` +
          `<div class="irow uml-show-attrs"><span class="ilabel"></span><span class="ictl"><label class="check"><input type="checkbox" data-uml="showAttrs"><span${tx('uml.showAttributes')}</span></label></span></div>` +
          `<div class="irow uml-ops"><span class="ilabel"${tx('uml.operations')}</span><span class="ictl"><textarea class="field area uml-members" data-uml="ops" rows="3" spellcheck="false"${ta('aria-label', 'uml.operations')}></textarea></span></div>` +
          `<p class="hint" data-uml-hint></p>`,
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
        body: () => `<div class="uml-rels" role="group"${ta('aria-label', 'uml.relKind')}>${Object.keys(M().UML_RELS).map(k => `<button type="button" class="uml-rel" data-uml-rel="${k}"><svg viewBox="0 0 28 18" width="34" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${REL_ICONS[k]}</svg><span${tx('uml.rels.' + k)}</span></button>`).join('')}</div>` +
          `<p class="hint" data-uml-rel-hint></p><p class="uml-warning" data-uml-warning hidden></p>` +
          `<div class="uml-ends"><datalist id="uml-mults">${M().UML_MULTS.map(m => `<option value="${m}">`).join('')}</datalist>` +
          `<div class="irow"><span class="ilabel" data-uml-end-label="from"${tx('uml.source')}</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="from" data-uml-end-k="mult"${ta('placeholder', 'uml.multShort')}${ta('aria-label', 'uml.sourceMult')}><input class="field" type="text" data-uml-end="from" data-uml-end-k="role"${ta('placeholder', 'uml.roleShort')}${ta('aria-label', 'uml.sourceRole')}></span></div>` +
          `<div class="irow"><span class="ilabel" data-uml-end-label="to"${tx('uml.target')}</span><span class="ictl uml-end-pair"><input class="field" type="text" list="uml-mults" data-uml-end="to" data-uml-end-k="mult"${ta('placeholder', 'uml.multShort')}${ta('aria-label', 'uml.targetMult')}><input class="field" type="text" data-uml-end="to" data-uml-end-k="role"${ta('placeholder', 'uml.roleShort')}${ta('aria-label', 'uml.targetRole')}></span></div>` +
          `<p class="hint"${tx('uml.endsHint')}</p></div>`,
        update(rp, ctx) {
          const l = ctx.o && ctx.o.type === 'line' && ctx.o.umlRel ? ctx.o : null; if (!l) return;
          const App = A(), Model = M();
          for (const b of $$('[data-uml-rel]', rp)) { const k = b.dataset.umlRel, why = App.umlRelProblem(l, k), on = l.umlRel === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = App.isLocked(l) || (!!why && !on); b.title = why ? why : tr('uml.relHints.' + k); }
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
    const { tr, tx, ta, $, $$ } = Inspector.helpers;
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
      body: () => `<div class="uml-rels" role="group" data-seq-msgs${ta('aria-label', 'seq.msgKind')}>${CHOSEN.map(k => `<button type="button" class="uml-rel" data-seq-msg="${k}"><svg viewBox="0 0 28 18" width="34" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg><span${tx('seq.msgs.' + k)}</span></button>`).join('')}</div>` +
        `<p class="hint" data-seq-msg-hint></p>`,
      update(up, ctx) {
        const l = ctx.o && ctx.o.type === 'line' && ctx.o.seqMsg ? ctx.o : null; if (!l) return;
        const auto = !!M().SEQ_MSGS[l.seqMsg]?.auto;
        $('[data-seq-msgs]', up).hidden = auto;
        for (const b of $$('[data-seq-msg]', up)) { const on = l.seqMsg === b.dataset.seqMsg; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = A().isLocked(l) || (l.seqMsg === 'destroy' && b.dataset.seqMsg !== 'destroy' && !!window.Layout && Layout.isHeader(A().find(l.to))); b.title = tr('seq.msgHints.' + b.dataset.seqMsg); }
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
    const { tr, ta, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    const ICONS = {
      FS: '<rect x="2" y="2" width="10" height="5" rx="1"/><rect x="16" y="11" width="10" height="5" rx="1"/><path d="M12 4.5h2v9h1.5"/>',
      SS: '<rect x="5" y="2" width="10" height="5" rx="1"/><rect x="9" y="11" width="10" height="5" rx="1"/><path d="M5 4.5H2.5v9h5.5"/>',
      FF: '<rect x="4" y="2" width="10" height="5" rx="1"/><rect x="8" y="11" width="12" height="5" rx="1"/><path d="M14 4.5h11v9h-3.5"/>',
      SF: '<rect x="16" y="2" width="10" height="5" rx="1"/><rect x="2" y="11" width="10" height="5" rx="1"/><path d="M16 4.5h-2v9h-0.5"/>',
    };
    Kinds.kind('ganttdep', { order: 50, match: o => o.type === 'line' && !!o.ganttDep && !!App.ganttOf(o) });
    Inspector.section('ganttdep', {
      body: () => `<div class="uml-rels" role="group" data-gantt-deps${ta('aria-label', 'gantt.depKind')}>${Gantt.DEPS.map(k => `<button type="button" class="uml-rel" data-gantt-dep="${k}"><svg viewBox="0 0 28 18" width="34" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg><span>${k}</span></button>`).join('')}</div>` +
        `<p class="hint" data-gantt-dep-hint></p>`,
      update(up, ctx) {
        const l = ctx.o && ctx.o.type === 'line' && ctx.o.ganttDep ? ctx.o : null; if (!l) return;
        for (const b of $$('[data-gantt-dep]', up)) { const on = l.ganttDep === b.dataset.ganttDep; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = A().isLocked(l); b.title = tr('gantt.deps.' + b.dataset.ganttDep); }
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
    const { tr, ta, $, $$ } = Inspector.helpers;
    const A = () => window.App;
    Kinds.kind('ganttel', { order: 50, match: o => o.type !== 'line' && !!o.gantt && !!App.ganttOf(o) });
    const field = (k, max) => `<label class="lp-row" data-gantt-row="${k}"><span>${tr('gantt.field.' + k)}</span> <input class="field" type="number" min="${k === 'start' ? 1 : 0}"${max ? ` max="${max}"` : ''} step="1" data-gantt-k="${k}"${ta('aria-label', 'gantt.field.' + k)}></label>`;
    Inspector.section('ganttel', {
      body: () => `<label class="lp-row"><span>${tr('gantt.field.name')}</span> <input class="field" type="text" data-gantt-name-field${ta('aria-label', 'gantt.field.name')}></label>` +
        `<p class="hint" data-gantt-kind></p>` + field('start') + field('duration') + field('progress', 100) + `<p class="hint" data-gantt-el-hint></p>` +
        `<div class="lp-row gantt-res-edit"><span>${tr('gantt.field.resources')}</span><div class="gantt-chips" data-gantt-chips></div>` +
        `<input class="field" type="text" list="gantt-res-list" data-gantt-res-add placeholder="${tr('gantt.resAdd')}"${ta('aria-label', 'gantt.field.resources')}><datalist id="gantt-res-list" data-gantt-res-list></datalist></div>`,
      update(up, ctx) {
        const o = ctx.o && ctx.o.gantt ? ctx.o : null; if (!o) return;
        const k = Gantt.kindOf(o), derived = k === 'summary';
        $('[data-gantt-kind]', up).textContent = tr('gantt.kinds.' + k);
        for (const inp of $$('[data-gantt-k]', up)) {
          const f = inp.dataset.ganttK;
          $(`[data-gantt-row="${f}"]`, up).hidden = k === 'milestone' && f !== 'start';
          inp.disabled = derived || A().isLocked(o);
          if (document.activeElement !== inp) inp.value = String(Math.round(+o.gantt[f] || 0) + (f === 'start' ? 1 : 0)); // units counted from 1
        }
        $('[data-gantt-el-hint]', up).textContent = derived ? tr('gantt.derived') : '';
        const nf = $('[data-gantt-name-field]', up); if (document.activeElement !== nf) nf.value = String(o.text || '').split('\n')[0]; nf.disabled = A().isLocked(o);
        const res = Array.isArray(o.gantt.resources) ? o.gantt.resources : [], esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        $('[data-gantt-chips]', up).innerHTML = res.map(r => `<span class="gantt-chip">${esc(r)}<button type="button" data-gantt-res-del="${esc(r)}" title="${esc(tr('gantt.resRemove'))}" aria-label="${esc(tr('gantt.resRemove'))}">×</button></span>`).join('');
        $('[data-gantt-res-list]', up).innerHTML = Gantt.allResources(A().ganttOf(o)).filter(r => !res.includes(r)).map(r => `<option value="${esc(r)}"></option>`).join('');
        $('[data-gantt-res-add]', up).disabled = A().isLocked(o);
        $('.gantt-res-edit', up).hidden = o.gantt.kind !== 'task'; // resources are assigned to tasks
      },
      on: {
        click(e) {
          const b = e.target.closest('[data-gantt-res-del]'); if (!b) return false;
          const o = A().selectedObjects()[0]; if (o && o.gantt) A().setGanttResources(o, (o.gantt.resources || []).filter(r => r !== b.dataset.ganttResDel));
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
          const add = e.target.closest('[data-gantt-res-add]'); if (add) { const o = A().selectedObjects()[0], v = add.value.split(',').map(x => x.trim()).filter(Boolean); add.value = ''; if (o && o.gantt && v.length) A().setGanttResources(o, [...(o.gantt.resources || []), ...v]); return true; } // Return or leaving the field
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
