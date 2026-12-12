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

/* Segmento — the inspector's sections of groups: groups and operations with shapes, combined shapes, references to
 * custom shapes. Each is a description (js/inspector.js) and a layout (js/kinds.js). The sections of the other domains
 * are in their modules since phase C6: js/app/uml.js, multipart.js, diagrams.js, script.js.
 */
(function () {
  'use strict';
  const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
  const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
  const opName = (c) => tr({ union: 'group.union', intersection: 'group.intersection', difference: 'ins.subtraction' }[c.op] || 'ins.operation');

  Inspector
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
    .layout('compound', {
      sections: [['compound', 'open'], ['fill', 'open'], ['stroke', 'open']],
      heading: ctx => { const c = ctx.o.combined; return { title: tr('pane.compound'), subtitle: tr('ins.compoundSubtitle', { op: opName(c), n: c.originals.length }), glyph: 'shape_line' }; },
    });
})();
