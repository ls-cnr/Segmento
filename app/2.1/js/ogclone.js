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

/* The native .ogclone format, version 1.0 (docs/FORMATO_OGCLONE.md): a ZIP archive with
 *   mimetype        (first, stored)  application/vnd.omniclone+zip
 *   manifest.json   (deflate)        what the package holds
 *   document.json   (deflate)        the document, with images moved out to assets/ and derived data in `cache`
 *   assets/<sha256>.<ext>            images, one copy per content
 *   preview.png     (stored)         thumbnail of the first area
 * OgClone.write(doc) gives the bytes; OgClone.read(bytes) gives { doc, warnings, manifest } or throws an Error whose
 * message completes the sentence "“name” …". The reader repairs what it can and lists the repairs (§10). */
(function () {
  const M = window.Model;
  const MIME = 'application/vnd.omniclone+zip', FORMAT = 'segmento', VERSION = '1.3', APP_VERSION = window.APP_VERSION || '0.0.0';
  // The version a document needs: 1.1 only with Computed shapes (§16) or see-through fills (fill.opacity below 1,
  // §5.3), so that files without them still open in 1.0 without the "newer version" notice. 1.0 opens see-through
  // fills too, and draws them opaque.
  // or Script complex objects (layout.kind "script", §17; their parts may have ptype and pattrs).
  // or custom shapes (doc.shapes, §19).
  // 1.2 (§15): a text in Markdown or LaTeX, or «Fit to shape» (textFit "size"); a 1.1 reader shows the source as text
  const TEXT_MODES = new Set(['markdown', 'latex']);
  const usesTextModes = (d) => (d.canvases || []).some(c => (c.layers || []).some(l => (l.objects || []).some(o => o && (TEXT_MODES.has(o.textMode) || o.textFit === 'size'))));
  // 1.2 also with a Gantt (layout.type "gantt", docs/ANALISI_GANTT.md): a 1.1 reader keeps the bars where they are, without the grid
  const usesGantt = (d) => (d.canvases || []).some(c => (c.groups || []).some(g => g && g.layout && g.layout.type === 'gantt'));
  // 1.3 with a pattern fill (fill.type "pattern", §5.4): a 1.2 reader leaves those shapes without a fill
  const usesPatterns = (d) => (d.canvases || []).some(c => (c.layers || []).some(l => (l.objects || []).some(o => o && o.fill && o.fill.type === 'pattern')));
  const needsVersion = (d) => usesPatterns(d) ? '1.3' : usesTextModes(d) || usesGantt(d) ? '1.2' : needsVersion11(d);
  const needsVersion11 = (d) => (Array.isArray(d.shapes) && d.shapes.length) || (d.canvases || []).some(c => (c.groups || []).some(g => g && g.layout && g.layout.kind === 'script') ||
    (c.layers || []).some(l => (l.objects || []).some(o => o && ((o.shape === 'Computed' && o.computed) || o.multipart || (o.fill && typeof o.fill.opacity === 'number' && o.fill.opacity < 1))))) ? '1.1' : '1.0';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const tr = (k, p) => I18n.t(k, p);
  const fail = (msg) => { const e = new Error(msg); e.ogclone = true; return e; };

  /* ---------- ZIP ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
  const deflate = (b) => pipe(b, new CompressionStream('deflate-raw'));
  const inflate = (b) => pipe(b, new DecompressionStream('deflate-raw'));

  // entries: [{ name, data: Uint8Array, store }] in archive order
  async function zipWrite(entries) {
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let off = 0;
    for (const e of entries) {
      const name = enc.encode(e.name), crc = crc32(e.data), body = e.store ? e.data : await deflate(e.data), method = e.store ? 0 : 8;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true);
      h.setUint32(22, e.data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, body);
      central.push({ name, crc, method, csize: body.length, usize: e.data.length, off });
      off += 30 + name.length + body.length;
    }
    const cdStart = off;
    for (const c of central) {
      const h = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, c.method, true);
      h.setUint16(12, time, true); h.setUint16(14, date, true); h.setUint32(16, c.crc, true); h.setUint32(20, c.csize, true); h.setUint32(24, c.usize, true);
      h.setUint16(28, c.name.length, true); h.setUint32(42, c.off, true);
      parts.push(new Uint8Array(h.buffer), c.name);
      off += 46 + c.name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length, true); end.setUint16(10, central.length, true);
    end.setUint32(12, off - cdStart, true); end.setUint32(16, cdStart, true);
    parts.push(new Uint8Array(end.buffer));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  // The archive's entries by name; the data is read (and checked) on demand.
  function zipRead(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw fail(tr('oc.err.zipIncomplete'));
    const count = v.getUint16(eocd + 10, true), cdOff = v.getUint32(eocd + 16, true);
    if (cdOff === 0xffffffff || count === 0xffff) throw fail(tr('oc.err.zip64'));
    const map = new Map();
    let p = cdOff;
    for (let i = 0; i < count; i++) {
      if (p + 46 > bytes.length || v.getUint32(p, true) !== 0x02014b50) throw fail(tr('oc.err.indexUnreadable'));
      const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
      const csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (flags & 1) throw fail(tr('oc.err.encrypted'));
      if (lo + 30 > bytes.length || v.getUint32(lo, true) !== 0x04034b50) throw fail(tr('oc.err.entryUnreadable'));
      const start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      if (start + csize > bytes.length) throw fail(tr('oc.err.truncated'));
      if (name.startsWith('/') || name.split('/').includes('..')) continue; // never a path outside the archive
      map.set(name, { name, method, crc, usize, raw: bytes.subarray(start, start + csize), first: i === 0 });
    }
    return map;
  }
  async function entryBytes(e) {
    if (!e) return null;
    let data;
    if (e.method === 0) data = e.raw;
    else if (e.method === 8) { try { data = await inflate(e.raw); } catch (err) { return null; } }
    else return null;
    if (data.length !== e.usize || crc32(data) !== e.crc) return null;
    return data;
  }

  /* ---------- assets ---------- */
  const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
  const STORED = new Set(['png', 'jpg', 'gif', 'webp']);
  // the real type of some bytes (the name or the data: URL may lie)
  function sniff(b) {
    if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
    if (b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif';
    if (b.length > 12 && dec.decode(b.subarray(0, 4)) === 'RIFF' && dec.decode(b.subarray(8, 12)) === 'WEBP') return 'webp';
    const head = dec.decode(b.subarray(0, 1024)).toLowerCase();
    if (head.includes('<svg')) return 'svg';
    return null;
  }
  function fromDataURL(url) {
    const m = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(url);
    if (!m) return null;
    if (m[2]) { try { const s = atob(m[3]); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; } catch (e) { return null; } }
    try { return enc.encode(decodeURIComponent(m[3])); } catch (e) { return null; }
  }
  function toDataURL(b, ext) {
    let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return `data:${TYPES[ext]};base64,${btoa(s)}`;
  }
  async function sha256(b) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
    return [...h].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async function imageSize(b, ext) {
    if (!window.createImageBitmap || ext === 'svg') return null;
    try { const bm = await createImageBitmap(new Blob([b], { type: TYPES[ext] })); const s = { width: bm.width, height: bm.height }; bm.close && bm.close(); return s; } catch (e) { return null; }
  }
  // every { src } of the document (image of a shape, background of an area, anywhere they nest)
  function eachSrc(node, fn) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => eachSrc(n, fn)); return; }
    if (typeof node.src === 'string') fn(node);
    for (const k in node) if (node[k] && typeof node[k] === 'object') eachSrc(node[k], fn);
  }

  /* ---------- derived data (§7) ---------- */
  const CACHE_KEYS = ['layoutAt', 'layoutHidden', 'layoutRotated', 'layoutOrig', 'layoutSegs', 'fromPort', 'toPort'];
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const CACHE_OK = {
    layoutAt: (v) => v && typeof v === 'object' && ['x', 'y'].every(k => v[k] === undefined || isNum(v[k])),
    layoutHidden: (v) => typeof v === 'boolean',
    layoutRotated: (v) => typeof v === 'boolean' || isNum(v),
    layoutOrig: (v) => v && typeof v === 'object',
    layoutSegs: (v) => v && typeof v === 'object',
    fromPort: (v) => v && typeof v === 'object' && Object.values(v).every(x => isNum(x) || typeof x === 'string'),
    toPort: (v) => v && typeof v === 'object' && Object.values(v).every(x => isNum(x) || typeof x === 'string'),
    junctions: (v) => Array.isArray(v) && v.every(p => p && isNum(p.x) && isNum(p.y)),
    computed: (v) => v && typeof v === 'object' && typeof v.hash === 'string' && isNum(v.w) && isNum(v.h)
      && ['items', 'labels', 'magnets'].every(k => v[k] === undefined || (Array.isArray(v[k]) && v[k].every(x => x && typeof x === 'object'))),
  };
  function cacheOut(d) {
    for (const c of d.canvases || []) {
      for (const g of c.groups || []) if (g.layout) delete g.layout.time; // the Gantt ruler: derived after every layout
      for (const g of c.groups || []) if (g.layout && g.layout.junctions) { g.cache = { ...(g.cache || {}), junctions: g.layout.junctions }; delete g.layout.junctions; }
      for (const l of c.layers || []) for (const o of l.objects || []) {
        const cache = {};
        for (const k of CACHE_KEYS) if (o[k] !== undefined) { cache[k] = o[k]; delete o[k]; }
        if (o.stroke) { delete o.stroke.join; delete o.stroke.cap; } // joins and caps were removed: corners mitred, ends flat
        delete o._ptext; delete o._pmark; delete o._plook; delete o.layoutRole; delete o.layoutSides; delete o.layoutJoin; delete o.layoutRankKey; delete o.layoutBox; delete o._ppos; delete o._pbox; delete o._plane; delete o._pplace; // derived from the profile // what a Script keeps of its template and rules (js/app.js scriptEnforce): memory only
        // the result of a Computed shape's script (§16.3): o.computedCache in memory
        if (o.computedCache !== undefined) { if (o.shape === 'Computed' && o.computed) cache.computed = o.computedCache; delete o.computedCache; }
        if (Object.keys(cache).length) o.cache = { ...(o.cache || {}), ...cache };
      }
    }
  }
  function cacheIn(d, note) {
    let dropped = 0;
    const take = (o, keys, put) => {
      if (o.cache === undefined) return;
      const cache = o.cache; delete o.cache;
      if (!cache || typeof cache !== 'object' || Array.isArray(cache)) { dropped++; return; }
      for (const k in cache) {
        if (!keys.includes(k)) { (o._cacheKeep = o._cacheKeep || {})[k] = cache[k]; continue; } // a newer version's cache: kept as it was
        if (CACHE_OK[k](cache[k])) put(k, cache[k]); else dropped++;
      }
      if (o._cacheKeep) { o.cache = o._cacheKeep; delete o._cacheKeep; }
    };
    for (const c of d.canvases || []) {
      for (const g of c.groups || []) take(g, ['junctions'], (k, v) => { if (g.layout) g.layout.junctions = v; });
      for (const l of c.layers || []) for (const o of l.objects || []) take(o, [...CACHE_KEYS, 'computed'], (k, v) => { if (k === 'computed') o.computedCache = v; else o[k] = v; });
    }
    if (dropped) note(tr('oc.w.badComputed'));
  }

  /* ---------- writing ---------- */
  // opts: { created (ISO date of the first save), preview (PNG bytes) }
  async function write(doc, opts = {}) {
    if (window.Computed) await Computed.refresh(doc); // the saved results match the saved inputs (§16.3)
    const d = M.clone(doc);
    const assets = new Map(); // sha.ext → { path, type, data }
    const pending = [];
    eachSrc(d, (node) => {
      if (!node.src.startsWith('data:')) return;
      pending.push((async () => {
        const b = fromDataURL(node.src); if (!b) return;
        const ext = sniff(b); if (!ext) return; // not a type the format admits: stays as it is
        const name = `${await sha256(b)}.${ext}`;
        if (!assets.has(name)) assets.set(name, { path: `assets/${name}`, type: TYPES[ext], ext, data: b });
        node.src = `asset:${name}`;
      })());
    });
    await Promise.all(pending);
    cacheOut(d);
    // a simple text is written without its mode (absent = simple, §15)
    for (const c of d.canvases || []) for (const l of c.layers || []) for (const o of l.objects || []) if (o && o.textMode === 'simple') delete o.textMode;
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const list = [...assets.values()].sort((a, b) => a.path < b.path ? -1 : 1);
    const manifest = {
      format: FORMAT, formatVersion: needsVersion(d),
      generator: { app: Product.name, version: APP_VERSION, platform: window.native ? ({ darwin: 'macos' }[native.platform] || native.platform || 'macos') : 'web' },
      created: opts.created || now, modified: now,
      document: 'document.json',
      ...(opts.preview ? { preview: 'preview.png' } : {}),
      assets: [],
    };
    for (const a of list) manifest.assets.push({ path: a.path, type: a.type, bytes: a.data.length, ...(await imageSize(a.data, a.ext) || {}) });
    const entries = [
      { name: 'mimetype', data: enc.encode(MIME), store: true },
      { name: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 1)) },
      { name: 'document.json', data: enc.encode(JSON.stringify(d, null, 1)) },
      ...list.map(a => ({ name: a.path, data: a.data, store: STORED.has(a.ext) })),
      ...(opts.preview ? [{ name: 'preview.png', data: opts.preview, store: true }] : []),
    ];
    return zipWrite(entries);
  }

  /* ---------- reading ---------- */
  async function read(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (!bytes.length) throw fail(tr('oc.err.empty'));
    const first = bytes.subarray(0, 64).findIndex(b => b > 32);
    if (first >= 0 && bytes[first] === 0x7b) { // "{": the JSON of the versions before the ZIP format
      let old = null; try { old = JSON.parse(dec.decode(bytes)); } catch (e) { old = null; }
      if (old && Array.isArray(old.canvases)) throw fail(tr('oc.err.oldJson'));
      throw fail(tr('oc.err.notSegmento'));
    }
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4)) throw fail(tr('oc.err.notSegmento'));
    const zip = zipRead(bytes);
    const mt = await entryBytes(zip.get('mimetype'));
    if (!mt || dec.decode(mt).trim() !== MIME) throw fail(tr('oc.err.notSegmento'));
    const warnings = [], note = (w) => warnings.push(w);
    let manifest = null;
    try { manifest = JSON.parse(dec.decode(await entryBytes(zip.get('manifest.json')))); } catch (e) { manifest = null; }
    if (!manifest || typeof manifest !== 'object') { manifest = {}; note(tr('oc.w.noManifest')); }
    const [maj, min] = String(manifest.formatVersion || VERSION).split('.').map(n => parseInt(n, 10) || 0);
    const [cmaj, cmin] = VERSION.split('.').map(Number);
    if (maj > cmaj) throw fail(tr('oc.err.needsNewer', { format: manifest.formatVersion }));
    const newer = maj === cmaj && min > cmin;
    if (newer) note(tr('oc.w.newer'));
    const docEntry = zip.get(typeof manifest.document === 'string' ? manifest.document : 'document.json') || zip.get('document.json');
    if (!docEntry) throw fail(tr('oc.err.noDocument'));
    let doc = null;
    const db = await entryBytes(docEntry);
    try { doc = db && JSON.parse(dec.decode(db)); } catch (e) { doc = null; }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw fail(tr('oc.err.documentUnreadable'));
    // images back into the model; a missing one keeps its reference (drawn as a placeholder)
    const missing = new Set(), loaded = new Map(), refs = [];
    eachSrc(doc, (node) => { if (node.src.startsWith('asset:')) refs.push(node); });
    for (const node of refs) {
      const name = node.src.slice(6);
      if (!loaded.has(name)) {
        const b = await entryBytes(zip.get(`assets/${name}`));
        const ext = b && sniff(b);
        loaded.set(name, b && ext ? toDataURL(b, ext) : null);
      }
      const url = loaded.get(name);
      if (url) node.src = url; else missing.add(name);
    }
    if (missing.size) note(missing.size === 1 ? tr('oc.w.imageMissing1') : tr('oc.w.imagesMissing', { n: missing.size }));
    cacheIn(doc, note);
    repair(doc, note);
    return { doc, warnings: [...new Set(warnings)], manifest, newer };
  }

  /* ---------- repairs on opening (§10) ---------- */
  const HEX = /^#[0-9a-f]{6}$/i, HEX3 = /^#[0-9a-f]{3}$/i;
  function repair(d, note) {
    const count = {};
    const tally = (k) => { count[k] = (count[k] || 0) + 1; };
    const seen = new Set();
    const claim = (o, p) => {
      if (typeof o.id === 'string' && o.id && !seen.has(o.id)) { seen.add(o.id); return; }
      if (typeof o.id === 'string' && o.id) tally('dup'); else tally('noid');
      let id; do id = M.uid(p); while (seen.has(id)); seen.add(id); o.id = id;
    };
    const color = (obj, key, def) => {
      if (!obj || obj[key] === undefined) return;
      const v = obj[key];
      if (typeof v === 'string' && HEX.test(v)) { obj[key] = v.toLowerCase(); return; }
      if (typeof v === 'string' && HEX3.test(v)) { obj[key] = ('#' + [...v.slice(1)].map(c => c + c).join('')).toLowerCase(); return; }
      if (typeof v === 'string' && window.CSS && CSS.supports('color', v)) return;
      obj[key] = def; tally('value');
    };
    // Computed shapes (§16.4): a recipe that cannot be read makes a plain rectangle; a recipe on a shape whose outline
    // was changed (with a version that did not know it) is dropped; data rows take the number of cells of the columns.
    // the mode of a text (§15): an unknown one is simple
    const textModeRepair = (o) => {
      if (o.textMode === undefined) return;
      if (o.textMode === 'simple') { delete o.textMode; return; }
      if (!TEXT_MODES.has(o.textMode)) { delete o.textMode; tally('value'); return; }
      // a Rich or Math label along the path (not written by Segmento): the label stays where a simple one sits
      if (o.type === 'line' && o.labelMode === 'path' && o.textMode !== 'simple') { o.labelMode = 'simple'; tally('value'); }
    };
    const computedRepair = (o) => {
      const c = o.computed, isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
      if (o.shape !== 'Computed') { if (c !== undefined || o.computedCache !== undefined) { delete o.computed; delete o.computedCache; tally('computed'); } return; }
      const ok = isObj(c) && (typeof c.preset === 'string' || typeof c.source === 'string');
      if (!ok) { o.shape = 'Rectangle'; delete o.computed; delete o.computedCache; tally('computed'); return; }
      if (!isNum(c.api)) c.api = 1;
      if (!isObj(c.props)) { if (c.props !== undefined) tally('value'); c.props = {}; }
      if (!isObj(c.data)) { if (c.data !== undefined) tally('value'); c.data = { columns: [], rows: [] }; }
      const d = c.data;
      if (!Array.isArray(d.columns) || !d.columns.every(x => isObj(x) && typeof x.name === 'string')) { if (d.columns !== undefined) tally('value'); d.columns = []; }
      if (!Array.isArray(d.rows)) { if (d.rows !== undefined) tally('value'); d.rows = []; }
      d.rows = d.rows.map(r => {
        const row = Array.isArray(r) ? r : [];
        if (row.length !== d.columns.length) tally('value');
        return d.columns.map((_, i) => row[i] === undefined ? null : row[i]);
      });
    };
    const num = (obj, key, def, min) => {
      if (!obj || obj[key] === undefined) return;
      let v = obj[key];
      if (!isNum(v)) { obj[key] = def; tally('value'); return; }
      if (min !== undefined && v < min) { obj[key] = min === 0 ? Math.abs(v) : def; tally('value'); }
    };
    if (!Array.isArray(d.canvases) || !d.canvases.length) { d.canvases = [M.newCanvas(tr('canvas.defaultName', { n: 1 }))]; note(tr('oc.w.noAreas')); }
    d.canvases = d.canvases.filter(c => c && typeof c === 'object');
    if (!d.canvases.length) d.canvases = [M.newCanvas(tr('canvas.defaultName', { n: 1 }))];
    for (const c of d.canvases) {
      claim(c, 'c');
      if (!Array.isArray(c.layers) || !c.layers.length) { c.layers = [M.newLayer(tr('layer.defaultName', { n: 1 }))]; tally('layer'); }
      c.layers = c.layers.filter(l => l && typeof l === 'object');
      if (!c.layers.length) { c.layers = [M.newLayer(tr('layer.defaultName', { n: 1 }))]; tally('layer'); }
      color(c.fill, 'color', '#ffffff');
      if (c.view && (typeof c.view !== 'object' || !(isNum(c.view.zoom) && c.view.zoom >= 0.1 && c.view.zoom <= 8) || !isNum(c.view.scrollX) || !isNum(c.view.scrollY))) delete c.view;
      for (const x of [c, c === d.canvases[0] ? d.master : null]) if (x && x.orientation !== undefined && x.orientation !== 'landscape') { if (x.orientation !== 'portrait') tally('value'); delete x.orientation; }
      if (!Array.isArray(c.groups)) delete c.groups;
      // what an area needs and the file left out takes the default (a file written by hand may be minimal)
      const blank = M.newCanvas(c.name || 'Area');
      for (const k in blank) if (c[k] === undefined && !['id', 'layers'].includes(k)) c[k] = blank[k];
      if (typeof c.name !== 'string') c.name = 'Area';
      for (const l of c.layers) {
        claim(l, 'l');
        for (const [k, v] of [['name', 'Livello'], ['visible', true], ['printable', true], ['locked', false]]) if (l[k] === undefined) l[k] = v;
        if (!Array.isArray(l.objects)) l.objects = [];
        l.objects = l.objects.filter(o => {
          if (!o || typeof o !== 'object' || !['shape', 'line'].includes(o.type)) { tally('object'); return false; }
          if (o.type === 'line') {
            if (!Array.isArray(o.points)) o.points = [];
            const before = o.points.length;
            o.points = o.points.filter(p => p && isNum(p.x) && isNum(p.y));
            if (o.points.length !== before) tally('value');
            if (o.points.length < 2) { tally('object'); return false; }
            if (o.ortho !== undefined && !['h', 'v'].includes(o.ortho)) { delete o.ortho; tally('value'); }
          } else {
            for (const k of ['x', 'y']) num(o, k, 0);
            for (const k of ['w', 'h']) { if (o[k] === undefined) { o[k] = 1; tally('value'); } num(o, k, 1, 0); }
            num(o, 'rotation', 0);
          }
          return true;
        });
        for (const o of l.objects) {
          claim(o, 'o');
          // the style parts every object is drawn with: missing ones (or missing keys in them) take the defaults
          const base = o.type === 'line' ? M.defaultLineStyle() : o.isText ? M.defaultTextStyle() : M.defaultShapeStyle();
          for (const k of o.type === 'line' ? ['stroke'] : ['fill', 'stroke', 'font']) o[k] = { ...base[k], ...(o[k] && typeof o[k] === 'object' ? o[k] : {}) };
          if (o.type === 'line') { for (const k of ['lineType', 'head', 'tail']) if (o[k] === undefined) o[k] = base[k]; }
          else { if (typeof o.shape !== 'string') o.shape = 'Rectangle'; if (typeof o.text !== 'string') o.text = ''; for (const k of ['textAlign', 'vAlign']) if (o[k] === undefined) o[k] = base[k]; }
          if (o.type === 'shape') computedRepair(o);
          textModeRepair(o);
          // the type and attributes of a node or a relation of a Script (§17): a name, and a map of values
          if (o.ptype !== undefined && (typeof o.ptype !== 'string' || !o.ptype)) { delete o.ptype; delete o.pattrs; tally('value'); }
          if (o.pattrs !== undefined && (!o.pattrs || typeof o.pattrs !== 'object' || Array.isArray(o.pattrs) || !o.ptype)) { delete o.pattrs; tally('value'); }
          // the centre of a multipart connection (§18): an object with the head of its branches; a source branch
          if (o.multipart !== undefined) {
            if (o.type === 'line' || !o.multipart || typeof o.multipart !== 'object' || Array.isArray(o.multipart)) { delete o.multipart; tally('value'); }
            else if (o.multipart.head !== undefined && typeof o.multipart.head !== 'string') { delete o.multipart.head; tally('value'); }
            if (o.multipart && o.multipart.style !== undefined && !['point', 'circle', 'square', 'triangle', 'label'].includes(o.multipart.style)) { delete o.multipart.style; tally('value'); }
            if (o.multipart && o.multipart.outline !== undefined && typeof o.multipart.outline !== 'boolean') { delete o.multipart.outline; tally('value'); }
          }
          if (o.branch !== undefined && (o.type !== 'line' || o.branch !== 'source')) { delete o.branch; tally('value'); }
          if (o.pparent !== undefined && (typeof o.pparent !== 'string' || o.pparent === o.id || !o.group)) { delete o.pparent; tally('value'); } // the container node it is in (a Script's part)
          if (o.pown !== undefined && (!Array.isArray(o.pown) || !o.ptype || o.pown.some(k => typeof k !== 'string'))) { delete o.pown; tally('value'); } // style keys the user changed by hand
          for (const k of ['fill', 'stroke', 'font', 'shadow', 'innerShadow']) color(o[k], 'color', k === 'fill' ? '#ffffff' : '#000000');
          color(o.fill, 'color2', '#ffffff');
          if (o.stroke) num(o.stroke, 'width', 1, 0);
          if (o.fill && o.fill.type === 'pattern') { // §5.4: what is missing takes the default; a wrong value is put right
            const right = Patterns.of(o.fill);
            for (const k of Object.keys(right)) if (o.fill[k] !== undefined && o.fill[k] !== right[k]) { o.fill[k] = right[k]; tally('value'); }
          }
          if (o.font) num(o.font, 'size', 12, 1);
          if (o.fill && o.fill.opacity !== undefined) { num(o.fill, 'opacity', 1, 0); if (o.fill.opacity > 1) { o.fill.opacity = 1; tally('value'); } }
        }
      }
      for (const g of c.groups || []) claim(g, 'g');
    }
    // references
    for (const c of d.canvases) {
      const ids = new Set(), groups = new Map((c.groups || []).filter(g => g && typeof g === 'object').map(g => [g.id, g]));
      if (c.groups) c.groups = [...groups.values()];
      for (const l of c.layers) for (const o of l.objects) ids.add(o.id);
      for (const l of c.layers) for (const o of l.objects) {
        if (o.type !== 'line') continue;
        for (const end of ['from', 'to']) if (o[end] && !ids.has(o[end])) { o[end] = null; tally('link'); }
      }
      for (const l of c.layers) for (const o of l.objects) if (o.group !== undefined && !groups.has(o.group)) { delete o.group; tally('group'); }
      for (const g of groups.values()) {
        if (g.parent && (!groups.has(g.parent) || g.parent === g.id)) { g.parent = null; tally('group'); }
        const chain = new Set([g.id]);
        for (let p = g.parent; p; p = groups.get(p) && groups.get(p).parent) { if (chain.has(p)) { g.parent = null; tally('group'); break; } chain.add(p); }
        if (g.layout && !(window.Layout && Layout.READY.includes(g.layout.type))) { delete g.layout; tally('layout'); }
        // a Script without a profile text it can read is the complex object of the layout it extended (§17)
        if (g.layout && g.layout.kind === 'script') {
          const P = g.layout.profile;
          if (!P || typeof P !== 'object' || typeof P.source !== 'string') { delete g.layout.kind; delete g.layout.profile; if (g.layout.type === 'swimlane') g.layout.kind = 'activity'; tally('script'); }
          else { if (P.id !== undefined && typeof P.id !== 'string') { delete P.id; tally('value'); } if (P.version !== undefined && !(Number.isInteger(P.version) && P.version >= 1)) { P.version = 1; tally('value'); }
            if (g.layout.timeOrigin !== undefined && !Number.isInteger(g.layout.timeOrigin)) { delete g.layout.timeOrigin; tally('value'); } // the day the Gantt time starts
            if (g.layout.theme !== undefined && (typeof g.layout.theme !== 'string' || !g.layout.theme)) { delete g.layout.theme; tally('value'); } } // a theme the profile no longer has falls back to default
        }
      }
      // a group lives in one layer: members elsewhere join the layer of the first one
      const root = (gid) => { let g = groups.get(gid), n = 0; while (g && g.parent && groups.has(g.parent) && n++ < 1000) g = groups.get(g.parent); return g && g.id; };
      const home = new Map();
      for (const l of c.layers) for (const o of [...l.objects]) {
        if (!o.group) continue;
        const r = root(o.group);
        if (!home.has(r)) { home.set(r, l); continue; }
        const target = home.get(r);
        if (target !== l) { l.objects.splice(l.objects.indexOf(o), 1); target.objects.push(o); tally('layerMove'); }
      }
      if (c.groups) { const before = c.groups.length; M.cleanupGroups(c); if ((c.groups ? c.groups.length : 0) !== before) tally('groupGone'); }
    }
    if (d.view && (typeof d.view !== 'object' || !d.canvases.some(c => c.id === d.view.canvas))) delete d.view;
    // custom shapes (§19): invalid definitions go; a shape whose definition is missing keeps its outline but not the link
    if (d.shapes !== undefined && Shell.cleanShape) {
      const list = Array.isArray(d.shapes) ? d.shapes : [], seen = new Set();
      const ok = list.map(s => Shell.cleanShape(s)).filter(x => x && !seen.has(x.id) && seen.add(x.id));
      for (let i = Math.max(Array.isArray(d.shapes) ? 0 : 1, list.length - ok.length); i > 0; i--) tally('shapes');
      if (ok.length) d.shapes = ok; else delete d.shapes;
    }
    // references to custom shapes (before 2.0): ordinary shapes and groups, with the outline and the magnets they had
    for (const c of d.canvases) for (const g of c.groups || []) if (g.sagoma !== undefined) { delete g.sagoma; tally('sagoma'); }
    for (const c of d.canvases) for (const l of c.layers) for (const o of l.objects) {
      if (o.sagoma !== undefined) {
        const def = (d.shapes || []).find(s => s.id === o.sagoma);
        if (def?.magnets && o.type !== 'line') o.outlineMagnets = def.magnets.map(m => [...m]);
        delete o.sagoma; tally('sagoma');
      }
      if (o.outlineMagnets !== undefined) {
        const ok = (Array.isArray(o.outlineMagnets) ? o.outlineMagnets : []).filter(m => Array.isArray(m) && Number.isFinite(m[0]) && Number.isFinite(m[1])).slice(0, 64);
        if (ok.length && o.type !== 'line') o.outlineMagnets = ok; else delete o.outlineMagnets;
      }
    }
    if (d.styleKit && Shell.cleanStyles) { try { d.styleKit = Shell.cleanStyles(d.styleKit); } catch (e) { delete d.styleKit; tally('style'); } }
    const MSG = {
      dup: (n) => tr('oc.w.dup', { n }),
      noid: (n) => tr('oc.w.noid', { n }),
      layer: (n) => tr('oc.w.layer', { n }),
      object: (n) => tr('oc.w.object', { n }),
      value: (n) => tr('oc.w.value', { n }),
      link: (n) => tr('oc.w.link', { n }),
      group: (n) => tr('oc.w.group', { n }),
      layout: (n) => tr('oc.w.layout', { n }),
      layerMove: (n) => tr('oc.w.layerMove', { n }),
      groupGone: () => tr('oc.w.groupGone'),
      style: () => tr('oc.w.style'),
      computed: (n) => tr('oc.w.computed', { n }),
      script: (n) => tr('oc.w.script', { n }),
      shapes: (n) => tr('oc.w.shapes', { n }),
      sagoma: (n) => tr('oc.w.sagoma', { n }),
    };
    for (const k in count) note(MSG[k](count[k]));
  }

  window.OgClone = { MIME, VERSION, needsVersion, write, read, zipWrite, zipRead, entryBytes, crc32 };
})();
