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

/* Segmento — the inspector's sections and the command bar of the core's own objects: multipart connections and complex
 * objects (js/inspector.js, js/kinds.js). They were in js/app/multipart.js and js/app/diagrams.js until phase F6. */
(function () {
  'use strict';
  const { tr } = Inspector.helpers, A = () => window.App;
  const { HUB_STYLES, HUB_PREVIEW } = App;

  /* ----- multipart connections ----- */
  Inspector
    // ---- the centre node of a multipart connection: its label, the heads of its branches, new branches ----------
    // Declared (catalogue §2): the style with its preview; label and outline only for the «label» style
    .section('multipart', {
      target: ctx => ctx.o && A().isHub(ctx.o) ? ctx.o : null,
      fields: [
        { label: 'multipart.style', type: 'select/preview', property: 'style', params: {
          binding: 'model', popupId: 'field-choice-hub-style', options: HUB_STYLES.map(key => [key, 'multipart.style.' + key]),
          preview: key => `<svg viewBox="0 0 28 18" width="36" height="16" aria-hidden="true">${HUB_PREVIEW[key]}</svg>`,
          bind: { read: o => A().hubStyle(o), write: (o, value) => A().setHub(o, 'style', value) } } },
        { label: 'multipart.label', type: 'text', property: 'label', visible: o => A().hubStyle(o) === 'label',
          active: o => !A().typedPart(o) || tr('multipart.labelFromScript'),
          params: { binding: 'model', placeholderKey: 'multipart.labelNone', attrs: { 'data-hub-label-row': '' },
            bind: { read: o => o.text || '', write: (o, value) => A().setHub(o, 'label', value) } } },
        { label: 'multipart.outlineRow', type: 'checkbox', property: 'outline', visible: o => A().hubStyle(o) === 'label',
          params: { binding: 'model', text: 'multipart.outline', bind: { read: o => o.multipart.outline !== false, write: (o, value) => A().setHub(o, 'outline', value) } } },
        { type: 'readout', bare: true, property: 'count', params: { tag: 'p', className: 'hint', binding: 'model', attrs: { 'data-hub-count': '' },
          bind: { read: o => tr('multipart.branches', { n: A().hubBranches(o).length }) } } },
      ],
    });
  // the centre with its fill and stroke, and the text of a label; in a Script the profile gives fill and text
  const free = ctx => !A().typedPart(ctx.o);
  Inspector.box('multipartBox', ['multipart', ['fill', free], 'stroke', ['text', ctx => free(ctx) && ctx.sel.every(o => A().isHub(o) && A().hubStyle(o) === 'label')]], { title: 'pane.multipart', main: 'multipart' });
  Kinds
    // the centre node of a multipart connection
    .layout('hub', {
      sections: [['multipartBox', 'open'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => ({ title: tr('pane.multipart'), subtitle: tr('ins.multipartSubtitle', { n: A().hubBranches(ctx.o).length }), glyph: 'multipart' }),
    })
    .bar('hub', { shown: ['multipart.addBranch', '@order', '@style'] });

  /* ----- complex objects ----- */
  Kinds
    // the operations of its layout are the first panel of the bar (js/commandbar.js), Convert to drawing among them
    .bar('diagram', { shown: ['@order'], more: ['@style'] })
    .layout('diagram', {
      // a kind may add its own first (a Script the box of its profile)
      sections: () => [...(A().hook(A().selectedDiagram(), 'sections') || []), ['geometry', 'open'], ['stroke', 'closed'], ['fill', 'closed'], ['text', 'closed'], ['shadow', 'closed']],
      heading: ctx => { const h = ctx.diagram, kind = A().diagramKind(h.layout); return { title: tr('ins.diagramTitle', { kind: A().diagramLabel(kind) }), subtitle: tr('ins.diagramSubtitle', { name: h.diagram.name, n: ctx.sel.length }), glyph: 'schema' }; },
    });
})();
