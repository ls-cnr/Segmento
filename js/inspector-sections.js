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
 * custom shapes. Since phase U3 they hold properties and hints only: the actions are in the command bar (js/commandbar.js).
 * Each is a description (js/inspector.js) and a layout (js/kinds.js). The sections of the other domains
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
      fields: [
        { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-group-hint': '' } } },
        { type: 'slot', bare: true, params: { className: 'sagoma-ref', attrs: { hidden: '' }, fields: [
          { type: 'slot', bare: true, params: { tag: 'span', className: 'sagoma-ref-t' } },
        ] } },
        { type: 'slot', bare: true, params: { className: 'shape-ops', attrs: { 'data-shape-ops': '' }, fields: [
          { render: () => `<span class="sub-title"${tx('group.shapeOps')}</span>` },
          { type: 'slot', bare: true, params: { tag: 'p', className: 'hint', attrs: { 'data-shape-ops-hint': '' } } },
        ] } },
      ],
      update(gp, ctx) {
        const App = A(), Model = M(), sel = ctx.sel, selGroup = ctx.group, units = App.selectedUnits(), c = App.canvas();
        $('[data-group-hint]', gp).innerHTML = App.focusGroup ? esc(tr('group.editingHint')) : selGroup && Model.groupById(c, selGroup)?.sagoma ? '' : selGroup ? esc(tr('group.clickAgainHint')) : '';
        // a closed reference: say where its parts come from (Make a copy is in the command bar)
        {
          const box = $('.sagoma-ref', gp);
          const g = selGroup && Model.groupById(c, selGroup), d = g && g.sagoma && window.ShapeLib?.find(g.sagoma); box.hidden = !d;
          if (d) { $('.sagoma-ref-t', box).textContent = tr('shp.refNoteGroup', { name: d.name }); }
        }
        const box = $('[data-shape-ops]', gp), st = App.shapeOpState();
        box.hidden = !sel.length || sel.length < 2 || !App.selectedObjects().some(o => Kinds.can(o, 'operand')) || App.selectedObjects().some(o => Kinds.is(o, 'sagomaPart')); // the parts of a closed reference do not change
        const why = !st ? tr('group.opsOnlyShapes') : !st.union.ok ? tr('group.opsUnavailable', { reason: st.union.reason }) : !st.intersection.ok ? tr('group.intersectionUnavailable', { reason: st.intersection.reason.toLowerCase() }) : tr('group.opsResult');
        $('[data-shape-ops-hint]', gp).textContent = why;
      },
    })
    // ---- a shape combined from others: which operation, and the way back --------------------------------------
    .section('compound', {
      fields: [
        { type: 'slot', bare: true, params: { tag: 'p', className: 'compound-info', attrs: { 'data-compound-info': '' } } },
      ],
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
      // a combined shape is a shape: text, shadow, magnets and the rest, like the others (they were missing)
      sections: [['compound', 'open'], ['geometry', 'closed'], ['fill', 'open'], ['stroke', 'open'], ['text-group', 'opt'], ['typography', 'opt', 'text'], ['textShadow', 'opt', 'text'], ['shadow', 'opt'], ['magnets', 'opt'], ['connections', 'closed'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => { const c = ctx.o.combined; return { title: tr('pane.compound'), subtitle: tr('ins.compoundSubtitle', { op: opName(c), n: c.originals.length }), glyph: 'shape_line' }; },
    });
})();
