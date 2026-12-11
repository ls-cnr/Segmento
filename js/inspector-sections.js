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

/* Segmento — the inspector's sections of the domains still inside js/app.js (phase C4): groups and operations with
 * shapes, combined shapes, references to custom shapes, complex objects, multipart connections, UML classes and
 * relations, the parts of a Script. Each is a description (js/inspector.js) and a layout (js/kinds.js); phase C6
 * moves each to the module of its domain.
 */
(function () {
  'use strict';
  const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
  const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
  const opName = (c) => tr({ union: 'group.union', intersection: 'group.intersection', difference: 'ins.subtraction' }[c.op] || 'ins.operation');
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
        `<p class="hint"${tx('uml.endsHint')}</p></div>` +
        `<div class="group-actions"><button class="push" data-modern-action="uml-reverse"${ta('title', 'uml.reverseTitle')}${tx('uml.reverse')}</button></div>`,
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
    })
    // ---- a complex object: edit its parts, convert it; a Script also shows its profile (js/profile-ui.js) ----------
    .section('diagram', {
      body: () => `<div class="script-profile" data-script-profile hidden><div class="sp-head"><span class="sp-label"${tx('script.profile')}</span> <strong data-sp="name"></strong> <span class="sp-id" data-sp="id"></span></div><div class="sp-state" data-sp="state"></div><ul class="sp-errors" data-sp="errors"></ul><label class="sp-theme" data-sp="theme-row" hidden><span${tx('script.theme')}</span> <select data-sp="theme"></select></label><div class="sp-problems-head" data-sp="problems-head"></div><ul class="sp-problems" data-sp="problems"></ul><div class="sp-update" data-sp="update" hidden><span data-sp="update-text"></span><button class="push" data-modern-action="script-update"${tx('plib.update')}</button></div><label class="sp-lib"><span${tx('plib.fromLibrary')}</span> <select data-sp="lib"></select></label><div class="computed-actions"><button class="push" data-modern-action="script-profile"${tx('script.editProfile')}</button><button class="push" data-modern-action="script-restyle" hidden${ta('title', 'script.restyleTitle')}${tx('script.restyle')}</button></div><div class="computed-actions"><button class="push" data-modern-action="script-lib-save"${ta('title', 'plib.saveTitle')}${tx('plib.save')}</button><button class="push" data-modern-action="script-export"${ta('title', 'plib.exportTitle')}${tx('plib.export')}</button><button class="push" data-modern-action="script-import"${ta('title', 'plib.importScriptTitle')}${tx('plib.importDots')}</button></div></div><div class="group-actions"><button class="push" data-modern-action="diagram-edit"${ta('title', 'diagram.editPartsTitle')}${tx('diagram.editParts')}</button><button class="push" data-modern-action="diagram-convert"${ta('title', 'diagram.convertTitle')}${tx('diagram.convert')}</button></div><p class="hint"${tx('diagram.hint')}</p>`,
      update(dp) { const h = A().selectedDiagram(); if (!h) return; $('[data-modern-action="diagram-convert"]', dp).disabled = h.locked; window.ProfileUI?.profilePane(dp, h); },
    })
    // ---- the centre node of a multipart connection: its label, the heads of its branches, new branches ----------
    .section('multipart', {
      body: () => `<div class="irow"><span class="ilabel"${tx('multipart.label')}</span><span class="ictl"><input class="field" type="text" data-hub="label"${ta('placeholder', 'multipart.labelNone')}${ta('aria-label', 'multipart.label')}></span></div>` +
        `<div class="irow"><span class="ilabel"${tx('multipart.head')}</span><span class="ictl"><select class="popup" data-hub="head"${ta('aria-label', 'multipart.head')}>${Inspector.HEADS.map(k => `<option value="${k}">${esc(tr('arrow.heads.' + k))}</option>`).join('')}</select></span></div>` +
        `<div class="irow"><span class="ilabel"${tx('multipart.source')}</span><span class="ictl"><select class="popup" data-hub="source"${ta('aria-label', 'multipart.source')}></select></span></div>` +
        `<div class="irow"><span class="ilabel"></span><span class="ictl"><span class="hint" data-hub-count></span></span></div>` +
        `<div class="group-actions"><button type="button" class="push" data-modern-action="hub-add"${ta('title', 'multipart.addTitle')}${tx('multipart.add')}</button></div>`,
      update(hp, ctx) {
        const App = A(), o = ctx.o && App.isHub(ctx.o) ? ctx.o : null; if (!o) return;
        const lab = hp.querySelector('[data-hub="label"]'); if (document.activeElement !== lab) lab.value = o.text || ''; lab.readOnly = !!(o.ptype && App.scriptOf(o));
        hp.querySelector('[data-hub="head"]').value = o.multipart.head || 'none';
        const bs = App.hubBranches(o), name = (l) => { const t = l.to && App.find(l.to); return t ? (objName(t) || '?') : tr('multipart.free'); };
        hp.querySelector('[data-hub="source"]').innerHTML = `<option value="">${esc(tr('multipart.noSource'))}</option>` + bs.map(l => `<option value="${l.id}"${l.branch === 'source' ? ' selected' : ''}>${esc(name(l))}</option>`).join('');
        hp.querySelector('[data-hub-count]').textContent = tr('multipart.branches', { n: bs.length });
        for (const x of hp.querySelectorAll('[data-hub],[data-modern-action="hub-add"]')) x.disabled = App.isLocked(o);
      },
      on: { change(e) { const he = e.target.closest('[data-hub]'); if (!he) return false; const o = A().selectedObjects()[0]; if (A().isHub(o)) A().setHub(o, he.dataset.hub, he.value); return true; } },
    })
    // ---- several objects: group them, the operations with shapes; a closed reference to a custom shape ----------
    .section('group', {
      body: () => { const opIcon = Inspector.opIcon; return `<div class="group-actions"><button class="push" data-modern-action="group"${ta('title', 'group.groupTitle')}${tx('group.group')}</button><button class="push" data-modern-action="ungroup"${ta('title', 'group.ungroupTitle')}${tx('group.ungroup')}</button><button class="push" disabled${ta('title', 'common.notYetAvailable')}${tx('group.layout')}</button><button class="push" data-modern-action="multipart-join"${ta('title', 'multipart.joinTitle')}${tx('multipart.join')}</button></div><p class="hint" data-group-hint></p><div class="shape-ops" data-shape-ops><span class="sub-title"${tx('group.shapeOps')}</span><div class="shape-op-buttons"><button class="push shape-op" data-modern-action="op-union"${ta('title', 'group.unionTitle')}>${opIcon('union')}<span${tx('group.union')}</span></button><button class="push shape-op" data-modern-action="op-intersection"${ta('title', 'group.intersectionTitle')}>${opIcon('intersection')}<span${tx('group.intersection')}</span></button><button class="push shape-op" data-modern-action="op-difference"${ta('title', 'group.differenceTitle')}>${opIcon('difference')}<span${tx('group.difference')}</span></button></div><p class="hint" data-shape-ops-hint></p></div>`; },
      update(gp, ctx) {
        const App = A(), Model = M(), sel = ctx.sel, selGroup = ctx.group, units = App.selectedUnits(), c = App.canvas();
        $('[data-modern-action="group"]', gp).disabled = units.length < 2;
        $('[data-modern-action="ungroup"]', gp).disabled = !units.some(u => Model.isGroupId(c, u));
        $('[data-group-hint]', gp).innerHTML = App.focusGroup ? `${esc(tr('group.editingHint'))} <button class="link-button" data-modern-action="exit-focus">${esc(tr('group.exit'))}</button>` : selGroup && Model.groupById(c, selGroup)?.sagoma ? '' : selGroup ? esc(tr('group.clickAgainHint')) : '';
        // a closed reference: say where its parts come from, and offer to make it a copy
        {
          let box = $('.sagoma-ref', gp); if (!box) { $('[data-group-hint]', gp).insertAdjacentHTML('afterend', '<div class="sagoma-ref" hidden><span class="sagoma-ref-t"></span><button type="button" class="push" data-sagoma-unlink></button></div>'); box = $('.sagoma-ref', gp); }
          const g = selGroup && Model.groupById(c, selGroup), d = g && g.sagoma && window.ShapeLib?.find(g.sagoma); box.hidden = !d;
          if (d) { $('.sagoma-ref-t', box).textContent = tr('shp.refNoteGroup', { name: d.name }); const b = $('[data-sagoma-unlink]', box); b.textContent = tr('shp.unlink'); b.title = tr('shp.unlinkHint'); b.disabled = sel.every(o => App.isLocked(o)); }
        }
        const box = $('[data-shape-ops]', gp), st = App.shapeOpState();
        box.hidden = !sel.length || sel.length < 2 || !App.selectedObjects().some(o => Kinds.can(o, 'operand')) || App.selectedObjects().some(o => Kinds.is(o, 'sagomaPart')); // the parts of a closed reference do not change
        for (const op of ['union', 'intersection', 'difference']) { const b = $(`[data-modern-action="op-${op}"]`, gp); b.disabled = !st || !st[op].ok; }
        const why = !st ? tr('group.opsOnlyShapes') : !st.union.ok ? tr('group.opsUnavailable', { reason: st.union.reason }) : !st.intersection.ok ? tr('group.intersectionUnavailable', { reason: st.intersection.reason.toLowerCase() }) : tr('group.opsResult');
        $('[data-shape-ops-hint]', gp).textContent = why;
      },
    })
    // ---- a shape combined from others: which operation, and the way back --------------------------------------
    .section('compound', {
      body: () => `<p class="compound-info" data-compound-info></p><button class="push" data-modern-action="restore-shapes"${tx('compound.restore')}</button>`,
      update(cp, ctx) { const o = ctx.o; if (o?.combined) { const c = o.combined; $('[data-compound-info]', cp).textContent = tr('compound.info', { op: opName(c), n: c.originals.length }); } },
    });

  // ---- the layouts of these kinds of selection -------------------------------------------------------------------
  const shapeRows = () => Kinds.layoutOf('shape').sections, lineRows = () => Kinds.layoutOf('line').sections;
  const scriptHeading = (ctx) => {
    const App = A(), o = ctx.o, rel = App.isRel(o), P = App.scriptP(App.scriptOf(o)), T = P && o.ptype && (rel ? P.edges[o.ptype] : P.nodes[o.ptype]);
    return { title: T ? (rel ? T.name : Profile.typeLabel(T)) : tr(o.ptype ? 'ptype.unknownShort' : 'ptype.untyped'), subtitle: tr(rel ? 'ptype.relationOf' : 'ptype.nodeOf', { name: P ? Profile.text(P.name) : 'Script' }), glyph: App.isHub(o) ? 'hub' : 'schema' };
  };
  Kinds
    .layout('group', {
      sections: [['group', 'open'], ['fill', 'open'], ['stroke', 'open']],
      heading: ctx => { const c = A().canvas(), kids = M().groupChildren(c, ctx.group).length; return { title: M().groupById(c, ctx.group)?.name || tr('pane.group'), subtitle: tr('ins.groupSubtitle', { kids, n: ctx.sel.length }), glyph: 'select_all' }; },
    })
    // a reference to a custom shape with several parts: closed, its parts come from the shape
    .layout('sagoma', {
      sections: [['group', 'open']],
      heading: ctx => { const d = window.ShapeLib.find(M().groupById(A().canvas(), ctx.group).sagoma); return { title: d.name, subtitle: tr('ins.sagomaSubtitle', { n: d.parts.length }), glyph: 'category' }; },
    })
    .layout('diagram', {
      sections: [['diagram', 'open'], ['geometry', 'open'], ['stroke', 'closed'], ['fill', 'closed'], ['font', 'closed'], ['shadow', 'closed']],
      heading: ctx => { const h = ctx.diagram, kind = A().diagramKind(h.layout); return { title: tr('ins.diagramTitle', { kind: A().diagramLabel(kind) }), subtitle: tr('ins.diagramSubtitle', { name: h.diagram.name, n: ctx.sel.length }), glyph: 'schema' }; },
    })
    .layout('compound', {
      sections: [['compound', 'open'], ['fill', 'open'], ['stroke', 'open']],
      heading: ctx => { const c = ctx.o.combined; return { title: tr('pane.compound'), subtitle: tr('ins.compoundSubtitle', { op: opName(c), n: c.originals.length }), glyph: 'shape_line' }; },
    })
    // a class of a UML class diagram, and a relation between two classes (its look follows from its kind)
    .layout('umlclass', {
      sections: [['umlclass', 'open'], ['geometry', 'closed'], ['fill', 'closed'], ['stroke', 'closed'], ['font', 'closed'], ['shadow', 'opt'], ['connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => { const o = ctx.o; return { title: o.uml.name || tr('uml.kinds.class'), subtitle: tr('ins.umlClassSubtitle', { kind: tr('uml.kinds.' + (M().UML_KINDS[o.uml.kind] ? o.uml.kind : 'class')) }), glyph: 'schema' }; },
    })
    .layout('umlline', {
      sections: [['umlrel', 'open'], ['stroke', 'closed'], ['line', 'closed'], ['label', 'opt'], ['line-connections', 'closed'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => { const o = ctx.o; return { title: tr('pane.umlrel'), subtitle: (M().UML_RELS[o.umlRel] ? tr('uml.rels.' + o.umlRel) : '') + (o.umlInvalid ? tr('ins.umlNotAllowed') : ''), glyph: 'conversion_path' }; },
    })
    // the centre node of a multipart connection
    .layout('hub', {
      sections: [['multipart', 'open'], ['fill', 'closed'], ['stroke', 'closed'], ['font', 'closed'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => ({ title: tr('pane.multipart'), subtitle: tr('ins.multipartSubtitle', { n: A().hubBranches(ctx.o).length }), glyph: 'hub' }),
    })
    // a node and a relation of a Script complex object: its type and attributes from the profile first
    .layout('pnode', { sections: () => [['ptype', 'open'], ...shapeRows()], heading: scriptHeading })
    .layout('pline', { sections: () => [['ptype', 'open'], ...lineRows()], heading: scriptHeading })
    .layout('phub', { sections: [['ptype', 'open'], ['multipart', 'open'], ['stroke', 'closed'], ['data', 'opt'], ['note', 'opt']], heading: scriptHeading });
})();
