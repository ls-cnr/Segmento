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

/* Segmento — the interaction on the drawing, one handler for each kind of drag (docs/ANALISI_REFACTORING.md §10,
 * phase C5).
 *
 * js/app.js decides, when the pointer goes down, what kind of drag starts (moving, resizing, drawing a line…) and
 * then only hands the pointer to its handler:
 *
 *   Interact.handler('resize', {
 *     move(drag, p, e, I, K) { … },   // while the pointer moves
 *     end(d, p, e, I, K) { … },       // when it is released (missing: the overlay is drawn again)
 *     hints: { constrain: 'hint.resize.constrain', … },   // what each modifier key does (for phase U1)
 *   })
 *
 * The modifier keys are read in one place, here, and become INTENTIONS, with the same keys as before (the grammar of
 * phase U4 changes the map, not the handlers):
 *   constrain  ⇧         keep the axis, the proportions, steps of 15°
 *   alternate  ⌥         the variant: duplicate, from the centre, a sibling instead of a child
 *   free       ⌘ (Ctrl outside the Mac)  ignore the rules: no snapping, no guides, no magnets, no «becomes a child»
 *   special    ⇧⌥        the special action: copies on a grid, a straight line up to the outline it crosses
 * (phase U4: one meaning per key; on the Mac Ctrl is left to the context menu)
 *
 * Who writes here: js/interact/view.js, create.js, edit.js, layout.js.
 */
(function () {
  'use strict';
  const handlers = new Map();
  const INTENTS = ['constrain', 'alternate', 'free', 'special'];
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

  const Interact = {
    INTENTS,
    // The intentions of an event (or of anything with its modifier keys).
    intents(e) {
      if (window.Keymap) return Object.fromEntries(INTENTS.map(k => [k, Keymap.held(e, k)])); // the user's keys (Settings ▸ Keyboard)
      const shift = !!e?.shiftKey, alt = !!e?.altKey, primary = MAC ? !!e?.metaKey : !!e?.ctrlKey;
      return { constrain: shift, alternate: alt, free: primary, special: shift && alt };
    },
    // A handler for one kind of drag. Describing it again replaces it.
    handler(kind, spec) { handlers.set(kind, { kind, hints: {}, ...spec }); return Interact; },
    get(kind) { return handlers.get(kind) || null; },
    has(kind) { return handlers.has(kind); },
    list() { return [...handlers.values()].map(h => ({ kind: h.kind, move: !!h.move, end: !!h.end, hints: { ...h.hints } })); },
    // The pointer moves during a drag.
    move(drag, p, e, I, K) { const h = handlers.get(drag.kind); if (h?.move) h.move(drag, p, e, I, K); },
    // The pointer is released: the handler ends the drag; without one, the overlay is drawn again.
    end(d, p, e, I, K) { const h = handlers.get(d.kind); if (h?.end) h.end(d, p, e, I, K); else window.App.renderOverlay(); },
    // What the modifier keys do in a drag: { constrain: text, … } (texts from the language tables).
    // With the drag in progress, a handler may answer for that drag (hintsFor).
    hints(kind, drag = null) {
      const h = handlers.get(kind), H = (drag && h?.hintsFor?.(drag)) || h?.hints || {}, out = {};
      for (const k of INTENTS) if (H[k]) out[k] = I18n.t(H[k]);
      return out;
    },
  };
  window.Interact = Interact;
})();
