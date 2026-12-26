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

/* Segmento — the menus, composed from ids (phase F3).
 *
 *   Menus.provide([item, …])      entries that can go in a menu: { label: 'menu.edit.copy', sc, enabled, action… }; the
 *                                 id is the label without «menu.», or menuId. The commands of js/commands.js need no
 *                                 provide: their id is enough.
 *   Menus.layout([menu, …])       the menu bar: { id, label, items: ['edit.copy', '-', { header }, { label, items }] }
 *   Menus.insert('edit', ['map.rooms'], { after: 'edit.paste' })     adds entries (before: …; neither: at the end)
 *   Menus.remove('file.exportGraffle')     takes an entry out of the menus (the command stays)
 *   Menus.build()                 the menus with the entries in place of their ids, as js/ui.js shows them
 *
 * An id nobody has provided yet is left out: it appears when it is. */
(function () {
  'use strict';
  const items = new Map(), listeners = [];
  let menus = [], ready = false;
  const idOf = (it) => it.menuId || (typeof it.label === 'string' ? it.label.replace(/^menu\./, '') : null);
  const changed = () => { if (ready) for (const fn of listeners) fn(); };
  const resolve = (list) => {
    const out = [];
    for (const x of list) {
      if (x === '-') { if (out.length && out.at(-1) !== '-') out.push(x); continue; } // no line at the top, nor two in a row
      if (typeof x === 'string') { const it = items.get(x) || Commands.get(x); if (it) out.push(it); continue; }
      if (x.items) { const sub = resolve(x.items); if (sub.length) out.push({ label: x.label, sub }); continue; }
      out.push(x);
    }
    while (out.at(-1) === '-') out.pop();
    return out;
  };
  const copy = (list) => list.map(x => (x?.items ? { ...x, items: copy(x.items) } : x));
  // The list that holds an id, and its place there.
  const find = (id, list) => {
    const i = list.indexOf(id); if (i >= 0) return { list, i };
    for (const x of list) if (x?.items) { const f = find(id, x.items); if (f) return f; }
    return null;
  };

  window.Menus = {
    provide(list) { for (const it of list) items.set(idOf(it), it); changed(); },
    layout(list) { menus = copy(list); changed(); },
    insert(menu, ids, { after, before } = {}) {
      const m = menus.find(x => x.id === menu); if (!m) throw new Error('Menus.insert: unknown menu ' + menu);
      const f = (after || before) && find(after || before, m.items);
      if (f) f.list.splice(f.i + (after ? 1 : 0), 0, ...ids); else m.items.push(...ids);
      changed();
    },
    remove(id) { for (const m of menus) { const f = find(id, m.items); if (f) f.list.splice(f.i, 1); } changed(); },
    build() { ready = true; return menus.map(({ items: list, ...m }) => ({ ...m, items: resolve(list) })); },
    onChange(fn) { listeners.push(fn); },
  };
})();
