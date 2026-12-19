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

  // What these sections show, read from the selection (ctx): a text, or '' when there is nothing to say.
  const groupHint = (ctx) => {
    const App = A(), g = ctx.group && M().groupById(App.canvas(), ctx.group);
    return App.focusGroup ? tr('group.editingHint') : g?.sagoma ? '' : ctx.group ? tr('group.clickAgainHint') : '';
  };
  const sagomaNote = (ctx) => {
    const g = ctx.group && M().groupById(A().canvas(), ctx.group), d = g && g.sagoma && window.ShapeLib?.find(g.sagoma);
    return d ? tr('shp.refNoteGroup', { name: d.name }) : '';
  };
  // the operations with shapes are commands of the bar: why one is off is in the tooltip of its tile (js/app/shapeops.js)
  // a readout of the selection: its text from read(ctx), hidden when there is nothing to show
  const said = (property, read, params = {}, visible = ctx => !!read(ctx)) => ({ type: 'readout', bare: true, property, visible,
    params: { tag: 'p', className: 'hint', binding: 'model', bind: { read }, ...params } });

  Inspector
    // ---- several objects: group them, the operations with shapes; a closed reference to a custom shape ----------
    // Declared (catalogue §2): each line is a readout of the selection with its own visibility; no update().
    .section('group', {
      target: ctx => ctx,
      fields: [
        said('groupHint', groupHint, { attrs: { 'data-group-hint': '' } }),
        said('sagomaNote', sagomaNote, { className: 'hint sagoma-ref', attrs: { 'data-sagoma-ref': '' } }),
      ],
    })
    // ---- a shape combined from others: which operation, and the way back --------------------------------------
    .section('compound', {
      target: ctx => ctx.o?.combined ? ctx.o : null,
      fields: [
        said('combined', o => tr('compound.info', { op: opName(o.combined), n: o.combined.originals.length }), { className: 'compound-info', attrs: { 'data-compound-info': '' } }),
      ],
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
