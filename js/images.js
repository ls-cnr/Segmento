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

/* Segmento — the images of the open documents, one copy each (docs/ANALISI_PATTERN.md §5.7, phase F2).
 * An object keeps its image as before, as a data: address in image.src. This table gives the same image a short name:
 *   Images.pack(doc, fn)   runs fn while the images of doc are replaced by their names: for the undo steps
 *   Images.unpack(doc)     puts them back, the same string for every object that has that image
 *   Images.url(src)        the address to draw it with on screen: a blob: address, short and decoded once
 * Files and exported drawings keep the real data: only the screen and the undo list use the names. */
(function () {
  const NAME = 'shared-image:', SMALL = 2048; // a shorter image stays where it is
  const bySrc = new Map(), byName = new Map();
  let next = 0;

  const entry = (src) => {
    let e = bySrc.get(src);
    if (!e) { e = { name: NAME + (++next), src, url: null }; bySrc.set(src, e); byName.set(e.name, e); }
    return e;
  };
  const shareable = (src) => typeof src === 'string' && src.length > SMALL && src.startsWith('data:');
  // The places of a document that hold an image: its objects and the background of its areas.
  function* holders(doc) {
    for (const c of doc?.canvases || []) {
      if (c.background) yield c.background;
      for (const l of c.layers || []) for (const o of l.objects || []) if (o.image) yield o.image;
    }
  }
  function blobOf(src) {
    const comma = src.indexOf(','), head = src.slice(5, comma), body = src.slice(comma + 1);
    const base64 = /;base64$/i.test(head), type = head.replace(/;base64$/i, '') || 'text/plain';
    const text = base64 ? atob(body) : decodeURIComponent(body);
    return new Blob([base64 ? Uint8Array.from(text, ch => ch.charCodeAt(0)) : text], { type });
  }

  window.Images = {
    pack(doc, fn) {
      const changed = [];
      try {
        for (const h of holders(doc)) if (shareable(h.src)) { changed.push([h, h.src]); h.src = entry(h.src).name; }
        return fn();
      } finally { for (const [h, src] of changed) h.src = src; }
    },
    unpack(doc) {
      for (const h of holders(doc)) { const e = byName.get(h.src); if (e) h.src = e.src; }
      return doc;
    },
    url(src) {
      if (!shareable(src)) return src;
      const e = entry(src);
      if (!e.url) {
        try { e.url = URL.createObjectURL(blobOf(src)); e.kept = new Image(); e.kept.src = e.url; } // kept: stays decoded while its shape is redrawn
        catch { e.url = src; } // not a readable data: address: drawn as it is
      }
      return e.url;
    },
    // Forgets the images that no open document and no undo step uses any more.
    prune(docs, steps) {
      const used = new Set();
      for (const s of new Set(steps)) for (const m of s.matchAll(/shared-image:\d+/g)) used.add(m[0]);
      for (const d of docs) for (const h of holders(d)) { const e = bySrc.get(h.src); if (e) used.add(e.name); }
      for (const e of [...byName.values()]) if (!used.has(e.name)) {
        if (e.url?.startsWith('blob:')) URL.revokeObjectURL(e.url);
        bySrc.delete(e.src); byName.delete(e.name);
      }
    },
    get count() { return byName.size; },
  };
})();
