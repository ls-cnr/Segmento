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

/* Segmento — the drawing on screen, kept up to date piece by piece (phase F2).
 * Render.canvasParts() describes the area as a list of pieces: { key, svg }, or { key, open, parts } for a layer.
 * draw() compares each piece with the one on screen and replaces only the nodes of those that differ, so what is
 * on screen is always what a full drawing would give. Whoever touches the nodes by hand says so with move(),
 * replace() or reset(). */
(function () {
  const NS = 'http://www.w3.org/2000/svg', CUT = 'cut';
  let root = null, shown = new Map(); // key → { svg, nodes } or, for a layer, { svg: its opening tag, nodes: [its <g>], inside: Map }
  let redrawn = 0;

  // Several pieces of markup → the nodes of each.
  function build(list) {
    if (!list.length) return [];
    const holder = document.createElementNS(NS, 'g'), out = [[]];
    holder.innerHTML = list.join(`<!--${CUT}-->`);
    for (const n of [...holder.childNodes]) if (n.nodeType === 8 && n.data === CUT) out.push([]); else out.at(-1).push(n);
    return out;
  }
  function sync(parent, was, parts) {
    const now = new Map(), fresh = [];
    if (!was.size && !parent.firstChild && parts.length && parts.every(p => p.key.startsWith('o:'))) {
      // a whole layer for the first time: written in one go, one node for each object
      parent.innerHTML = parts.map(p => p.svg).join('');
      const nodes = [...parent.childNodes];
      if (nodes.length === parts.length && nodes.every((n, i) => 'o:' + n.dataset?.id === parts[i].key)) {
        parts.forEach((p, i) => { let key = p.key; while (now.has(key)) key += '+'; now.set(key, { svg: p.svg, nodes: [nodes[i]] }); });
        redrawn += nodes.length;
        return now;
      }
      parent.replaceChildren();
    }
    for (const p of parts) {
      let key = p.key; while (now.has(key)) key += '+'; // two objects with the same id
      const svg = p.parts ? p.open + '</g>' : p.svg, old = was.get(key);
      if (old && old.svg === svg && old.nodes.every(n => n.parentNode === parent)) { now.set(key, old); was.delete(key); }
      else { const item = { svg, nodes: [] }; now.set(key, item); fresh.push(item); }
    }
    for (const old of was.values()) for (const n of old.nodes) if (n.parentNode === parent) n.remove();
    build(fresh.map(i => i.svg)).forEach((nodes, i) => { fresh[i].nodes = nodes; });
    redrawn += fresh.length;
    // the order: nodes already in their place stay, the others go in together
    let at = parent.firstChild, run = [];
    const flush = () => { if (run.length) { const f = document.createDocumentFragment(); f.append(...run); parent.insertBefore(f, at); run = []; } };
    for (const item of now.values()) for (const n of item.nodes) {
      if (n === at) { flush(); at = at.nextSibling; } else run.push(n);
    }
    flush();
    let i = 0;
    const items = [...now.values()];
    for (const p of parts) { const item = items[i++]; if (p.parts) item.inside = sync(item.nodes[0], item.inside || new Map(), p.parts); }
    return now;
  }
  const itemOf = (id) => { for (const l of shown.values()) { const i = l.inside?.get('o:' + id); if (i) return i; } return null; };

  window.Scene = {
    draw(el, parts) {
      if (el !== root) { root = el; shown = new Map(); }
      if (!shown.size) el.replaceChildren();
      redrawn = 0;
      shown = sync(el, shown, parts);
    },
    // An object moved by changing only its transform: its nodes stay (WebKit keeps the shadow it has drawn).
    move(id, transform) { const i = itemOf(id); if (!i?.nodes[0]) return; i.nodes[0].setAttribute('transform', transform); i.svg = null; },
    // One object drawn again, in its place.
    replace(id, svg) {
      const i = itemOf(id); if (!i || i.svg === svg) return;
      const [nodes] = build([svg]);
      if (i.nodes[0]) i.nodes[0].before(...nodes);
      i.nodes.forEach(n => n.remove()); i.nodes = nodes; i.svg = svg;
    },
    has: (id) => !!itemOf(id)?.nodes.length,
    reset() { shown = new Map(); },
    get redrawn() { return redrawn; }, // pieces drawn by the last draw()
  };
})();
