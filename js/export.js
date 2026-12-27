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

/* Export: area selection, raster encoders (PNG JPG GIF BMP TIFF PSD), vector writers (PDF EPS SVG),
   native document, ZIP packaging and the export sheet UI. Unicode outlines use bundled OpenType/Noto. */
(function () {
  const M = window.Model, R = window.Render, App = window.App, I = window.Icons;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = R.esc;

  /* =================== bytes =================== */
  const latin1 = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
  const utf8 = (s) => new TextEncoder().encode(s);
  class Buf {
    constructor(n = 4096) { this.a = new Uint8Array(n); this.n = 0; }
    ensure(k) { if (this.n + k > this.a.length) { let m = this.a.length * 2; while (m < this.n + k) m *= 2; const b = new Uint8Array(m); b.set(this.a.subarray(0, this.n)); this.a = b; } }
    u8(v) { this.ensure(1); this.a[this.n++] = v & 255; }
    u16le(v) { this.u8(v); this.u8(v >> 8); }
    u32le(v) { this.u16le(v & 0xffff); this.u16le((v >>> 16) & 0xffff); }
    u16be(v) { this.u8(v >> 8); this.u8(v); }
    u32be(v) { this.u16be((v >>> 16) & 0xffff); this.u16be(v & 0xffff); }
    bytes(b) { this.ensure(b.length); this.a.set(b, this.n); this.n += b.length; }
    str(s) { this.bytes(latin1(s)); }
    out() { return this.a.slice(0, this.n); }
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b, start = 0, end = b.length) { let c = 0xffffffff; for (let i = start; i < end; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zip(files) {
    const b = new Buf(1 << 16), central = [];
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(f => {
      const name = utf8(f.name), crc = crc32(f.data), off = b.n, len = f.data.length;
      b.u32le(0x04034b50); b.u16le(20); b.u16le(0x0800); b.u16le(0); b.u16le(time); b.u16le(date);
      b.u32le(crc); b.u32le(len); b.u32le(len); b.u16le(name.length); b.u16le(0); b.bytes(name); b.bytes(f.data);
      central.push({ name, crc, len, off });
    });
    const cd = b.n;
    central.forEach(c => {
      b.u32le(0x02014b50); b.u16le(20); b.u16le(20); b.u16le(0x0800); b.u16le(0); b.u16le(time); b.u16le(date);
      b.u32le(c.crc); b.u32le(c.len); b.u32le(c.len); b.u16le(c.name.length); b.u16le(0); b.u16le(0); b.u16le(0); b.u16le(0); b.u32le(0); b.u32le(c.off); b.bytes(c.name);
    });
    const cdSize = b.n - cd;
    b.u32le(0x06054b50); b.u16le(0); b.u16le(0); b.u16le(files.length); b.u16le(files.length); b.u32le(cdSize); b.u32le(cd); b.u16le(0);
    return b.out();
  }

  /* =================== what to export =================== */
  function canvasFind(c) { return (id) => { for (const l of c.layers) { const o = l.objects.find(x => x.id === id); if (o) return o; } return null; }; }
  function exportBody(c, opts, pfx) {
    const body = R.canvasSVG(c, {
      forPrint: !opts.includeNonPrinting, svgText: true, clean: true, noBackground: true,
      onlyIds: opts.onlyIds || null, pfx, zoom: 1, showGrid: c.grid.print, preview: opts.preview, printGrid: true,
    });
    return body.replace(/<image href="/g, '<image xlink:href="');
  }
  let host = null;
  function measureHost() {
    if (!host) {
      host = document.createElement('div');
      host.style.cssText = 'position:absolute;left:-10000px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden;pointer-events:none';
      document.body.appendChild(host);
    }
    return host;
  }
  // Tight bounds of what will be drawn, padded for strokes and shadows.
  function contentBounds(c, body, opts) {
    const h = measureHost();
    h.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10"><g>${body}</g></svg>`;
    let bb = null;
    try { bb = h.querySelector('svg > g').getBBox(); } catch (e) { bb = null; }
    h.innerHTML = '';
    if (!bb || (!bb.width && !bb.height)) return null;
    let pad = 1;
    c.layers.forEach(l => {
      if (!l.visible || (!opts.includeNonPrinting && !l.printable)) return;
      l.objects.forEach(o => {
        if (opts.onlyIds && !opts.onlyIds.has(o.id)) return;
        let p = 1;
        if (o.stroke && o.stroke.type !== 'none') p += (o.stroke.type === 'double' ? 1.5 : .5) * o.stroke.width;
        if (o.shadow && o.shadow.type !== 'none') { const s = { ...M.SHADOW, ...o.shadow }, d = M.shadowOffset(s); p = Math.max(p, Math.max(Math.abs(d.dx), Math.abs(d.dy)) + (+s.blur || 0) * 1.5); }
        pad = Math.max(pad, p);
      });
    });
    return { x: bb.x - pad, y: bb.y - pad, w: bb.width + pad * 2, h: bb.height + pad * 2 };
  }

  // One entry per canvas/page that the chosen export area produces.
  function planPages(opts) {
    const doc = App.doc;
    const list = [];
    const add = (c, ci, onlyIds, full) => {
      const o = Object.assign({}, opts, { onlyIds });
      const body = exportBody(c, o, `e${ci}-`);
      let region = full ? null : contentBounds(c, body, o);
      if (!region) region = { x: 0, y: 0, w: c.width, h: c.height };
      list.push({ canvas: c, ci, body, region, onlyIds });
    };
    if (opts.area === 'document') doc.canvases.forEach((c, ci) => add(c, ci, null, false));
    else if (opts.area === 'canvasFull') add(App.canvas(), App.ci, null, true);
    else if (opts.area === 'selection') add(App.canvas(), App.ci, new Set(App.selection), false);
    else add(App.canvas(), App.ci, null, false);
    return list;
  }

  function svgDocument(page, scale, transparent) {
    const r = page.region, c = page.canvas;
    const W = Math.max(1, r.w * scale), H = Math.max(1, r.h * scale);
    const bg = transparent || c.fill.type === 'none' ? '' : `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${c.fill.color}"/>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${+W.toFixed(3)}" height="${+H.toFixed(3)}" viewBox="${r.x} ${r.y} ${r.w} ${r.h}">\n` +
      `<title>${esc(App.doc.title)} — ${esc(c.name)}</title>\n${bg}${page.body}\n</svg>\n`;
  }

  /* =================== raster =================== */
  const tr = (k, p) => I18n.t(k, p);
  async function rasterize(svg, w, h, bg) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error(tr('export.renderFailed'))); img.src = url; });
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      g.drawImage(img, 0, 0, w, h);
      return cv;
    } finally { URL.revokeObjectURL(url); }
  }
  const blobBytes = async (cv, type, q) => {
    const blob = await new Promise(r => cv.toBlob(r, type, q));
    if (!blob) throw new Error(tr('export.imageTooLarge'));
    return new Uint8Array(await blob.arrayBuffer());
  };

  async function encodePNG(cv, dpi) {
    const png = await blobBytes(cv, 'image/png');
    // insert a pHYs chunk (pixels per metre) right after IHDR
    const ppm = Math.round(dpi / 0.0254);
    const ch = new Buf(21);
    ch.u32be(9); ch.str('pHYs'); ch.u32be(ppm); ch.u32be(ppm); ch.u8(1);
    const c = ch.out(); const crc = crc32(c, 4);
    const tail = new Buf(4); tail.u32be(crc);
    const out = new Uint8Array(png.length + 21);
    out.set(png.subarray(0, 33)); out.set(c, 33); out.set(tail.out(), 50); out.set(png.subarray(33), 54);
    return out;
  }
  async function encodeJPG(cv, quality, dpi) {
    const j = await blobBytes(cv, 'image/jpeg', quality);
    // JFIF APP0 density
    if (j[2] === 0xff && j[3] === 0xe0 && String.fromCharCode(j[6], j[7], j[8], j[9]) === 'JFIF') {
      j[13] = 1; j[14] = dpi >> 8; j[15] = dpi & 255; j[16] = dpi >> 8; j[17] = dpi & 255;
    }
    return j;
  }
  function encodeBMP(img, dpi) {
    const { width: w, height: h, data } = img;
    const row = Math.ceil(w * 3 / 4) * 4, size = 54 + row * h;
    const b = new Buf(size);
    b.str('BM'); b.u32le(size); b.u32le(0); b.u32le(54);
    b.u32le(40); b.u32le(w); b.u32le(h); b.u16le(1); b.u16le(24); b.u32le(0); b.u32le(row * h);
    const ppm = Math.round(dpi / 0.0254); b.u32le(ppm); b.u32le(ppm); b.u32le(0); b.u32le(0);
    const line = new Uint8Array(row);
    for (let y = h - 1; y >= 0; y--) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, a = data[i + 3] / 255;
        line[x * 3] = data[i + 2] * a + 255 * (1 - a); line[x * 3 + 1] = data[i + 1] * a + 255 * (1 - a); line[x * 3 + 2] = data[i] * a + 255 * (1 - a);
      }
      b.bytes(line);
    }
    return b.out();
  }
  function encodeTIFF(img, dpi, alpha) {
    const { width: w, height: h, data } = img;
    const spp = alpha ? 4 : 3;
    const pix = w * h * spp;
    const entries = [];
    const E = (tag, type, count, value) => entries.push({ tag, type, count, value });
    const nEntries = alpha ? 14 : 13;
    const ifdSize = 2 + nEntries * 12 + 4;
    const extra = 8; // BitsPerSample array
    const bpsOff = 8 + ifdSize, xresOff = bpsOff + extra, yresOff = xresOff + 8, dataOff = yresOff + 8;
    E(256, 4, 1, w); E(257, 4, 1, h); E(258, 3, spp, spp > 2 ? bpsOff : 8); E(259, 3, 1, 1); E(262, 3, 1, 2);
    E(273, 4, 1, dataOff); E(277, 3, 1, spp); E(278, 4, 1, h); E(279, 4, 1, pix);
    E(282, 5, 1, xresOff); E(283, 5, 1, yresOff); E(284, 3, 1, 1); E(296, 3, 1, 2);
    if (alpha) E(338, 3, 1, 2);
    const b = new Buf(dataOff + pix);
    b.str('II'); b.u16le(42); b.u32le(8);
    b.u16le(entries.length);
    entries.forEach(e => { b.u16le(e.tag); b.u16le(e.type); b.u32le(e.count); if (e.type === 3 && e.count === 1) { b.u16le(e.value); b.u16le(0); } else b.u32le(e.value); });
    b.u32le(0);
    for (let i = 0; i < 4; i++) b.u16le(8);
    b.u32le(dpi); b.u32le(1); b.u32le(dpi); b.u32le(1);
    const px = new Uint8Array(pix);
    for (let i = 0, j = 0; i < data.length; i += 4) {
      if (alpha) { px[j++] = data[i]; px[j++] = data[i + 1]; px[j++] = data[i + 2]; px[j++] = data[i + 3]; }
      else { const a = data[i + 3] / 255; px[j++] = data[i] * a + 255 * (1 - a); px[j++] = data[i + 1] * a + 255 * (1 - a); px[j++] = data[i + 2] * a + 255 * (1 - a); }
    }
    b.bytes(px);
    return b.out();
  }
  // PSD records are stored top first, followed by each layer's channel planes.
  function encodePSD(img, dpi, layerName, layers = [{name:layerName,img}]) {
    const {width:w,height:h}=img,n=w*h;
    const planes = data => {
      const ch=Array.from({length:4},()=>new Uint8Array(n));
      for(let p=0;p<n;p++)for(let k=0;k<4;k++)ch[k][p]=data[p*4+k];
      return ch;
    };
    const b=new Buf(n*4+1024),L=new Buf();
    b.str('8BPS');b.u16be(1);for(let i=0;i<6;i++)b.u8(0);
    b.u16be(4);b.u32be(h);b.u32be(w);b.u16be(8);b.u16be(3);b.u32be(0);
    const res=new Buf();res.str('8BIM');res.u16be(0x03ed);res.u16be(0);res.u32be(16);
    res.u32be(dpi*65536);res.u16be(1);res.u16be(1);res.u32be(dpi*65536);res.u16be(1);res.u16be(1);
    b.u32be(res.n);b.bytes(res.out());
    if (!layers.length) layers=[{name:layerName,img}];
    L.u16be((-layers.length)&65535); // negative count: merged transparency channel present
    const channels=[];
    for(const layer of layers){
      const name=String(layer.name||'Layer'),ascii=latin1(name.replace(/[^\x20-\x7e]/g,'?').slice(0,255));
      const extra=new Buf();extra.u32be(0);extra.u32be(0);extra.u8(ascii.length);extra.bytes(ascii);
      while(extra.n%4)extra.u8(0);
      extra.str('8BIM');extra.str('luni');extra.u32be(4+name.length*2);extra.u32be(name.length);
      for(let i=0;i<name.length;i++)extra.u16be(name.charCodeAt(i));
      if(extra.n%2)extra.u8(0);
      L.u32be(0);L.u32be(0);L.u32be(h);L.u32be(w);L.u16be(4);
      for(const id of [0,1,2,-1]){L.u16be(id&65535);L.u32be(n+2);}
      L.str('8BIM');L.str('norm');L.u8(255);L.u8(0);L.u8(8);L.u8(0);
      L.u32be(extra.n);L.bytes(extra.out());channels.push(planes(layer.img.data));
    }
    for(const ch of channels)for(const k of [0,1,2,3]){L.u16be(0);L.bytes(ch[k]);}
    if(L.n%2)L.u8(0);
    b.u32be(L.n+8);b.u32be(L.n);b.bytes(L.out());b.u32be(0);
    b.u16be(0);planes(img.data).forEach(ch=>b.bytes(ch));return b.out();
  }
  function encodeGIF(img, transparent) {
    const { width: w, height: h, data } = img;
    const n = w * h;
    // palette: popularity of 15-bit colour bins, averaged
    const cnt = new Uint32Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
    const keyOf = new Int32Array(n);
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      let r = data[i], g = data[i + 1], bl = data[i + 2];
      const a = data[i + 3];
      if (transparent && a < 128) { keyOf[p] = -1; continue; }
      if (!transparent && a < 255) { const k = a / 255; r = r * k + 255 * (1 - k); g = g * k + 255 * (1 - k); bl = bl * k + 255 * (1 - k); }
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (bl >> 3);
      keyOf[p] = key; cnt[key]++; sr[key] += r; sg[key] += g; sb[key] += bl;
    }
    const keys = [];
    for (let k = 0; k < 32768; k++) if (cnt[k]) keys.push(k);
    keys.sort((a, b) => cnt[b] - cnt[a]);
    const maxColors = transparent ? 255 : 256;
    const pal = keys.slice(0, maxColors).map(k => [Math.round(sr[k] / cnt[k]), Math.round(sg[k] / cnt[k]), Math.round(sb[k] / cnt[k])]);
    if (!pal.length) pal.push([255, 255, 255]);
    const tIndex = transparent ? pal.length : -1;
    if (transparent) pal.push([0, 0, 0]);
    let bits = 1; while ((1 << bits) < pal.length) bits++;
    const map = new Int32Array(32768).fill(-1);
    keys.slice(0, maxColors).forEach((k, i) => { map[k] = i; });
    const nearest = (k) => {
      const r = sr[k] / cnt[k], g = sg[k] / cnt[k], bl = sb[k] / cnt[k];
      let best = 0, bd = Infinity;
      const lim = transparent ? pal.length - 1 : pal.length;
      for (let i = 0; i < lim; i++) { const d = (pal[i][0] - r) ** 2 + (pal[i][1] - g) ** 2 + (pal[i][2] - bl) ** 2; if (d < bd) { bd = d; best = i; } }
      return best;
    };
    const idx = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
      const k = keyOf[p];
      if (k < 0) { idx[p] = tIndex; continue; }
      if (map[k] < 0) map[k] = nearest(k);
      idx[p] = map[k];
    }
    const b = new Buf(n + 2048);
    b.str('GIF89a'); b.u16le(w); b.u16le(h); b.u8(0x80 | 0x70 | (bits - 1)); b.u8(0); b.u8(0);
    for (let i = 0; i < (1 << bits); i++) { const c = pal[i] || [0, 0, 0]; b.u8(c[0]); b.u8(c[1]); b.u8(c[2]); }
    if (transparent) { b.u8(0x21); b.u8(0xf9); b.u8(4); b.u8(1); b.u16le(0); b.u8(tIndex); b.u8(0); }
    b.u8(0x2c); b.u16le(0); b.u16le(0); b.u16le(w); b.u16le(h); b.u8(0);
    const minCode = Math.max(2, bits);
    b.u8(minCode);
    lzw(idx, minCode, b);
    b.u8(0x3b);
    return b.out();
  }
  // GIF LZW with 255-byte sub-blocks (same code-size rules as common GIF writers).
  function lzw(idx, minCode, out) {
    const clear = 1 << minCode, eoi = clear + 1;
    let size = minCode + 1, next = eoi + 1;
    let table = new Map();
    let acc = 0, accBits = 0;
    const block = new Uint8Array(255); let bl = 0;
    const flushByte = (v) => { block[bl++] = v; if (bl === 255) { out.u8(255); out.bytes(block); bl = 0; } };
    const emit = (code) => { acc |= code << accBits; accBits += size; while (accBits >= 8) { flushByte(acc & 255); acc >>>= 8; accBits -= 8; } };
    emit(clear);
    let cur = idx[0];
    for (let i = 1; i < idx.length; i++) {
      const k = idx[i], key = (cur << 8) | k;
      const v = table.get(key);
      if (v !== undefined) { cur = v; continue; }
      emit(cur);
      if (next === 4096) { emit(clear); next = eoi + 1; size = minCode + 1; table = new Map(); }
      else { if (next >= (1 << size)) size++; table.set(key, next++); }
      cur = k;
    }
    emit(cur);
    emit(eoi);
    if (accBits > 0) flushByte(acc & 255);
    if (bl) { out.u8(bl); out.bytes(block.subarray(0, bl)); }
    out.u8(0);
  }

  /* =================== vector: SVG DOM → display list =================== */
  const mmul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const ctm = (el) => { const m = el.getCTM(); return m ? [m.a, m.b, m.c, m.d, m.e, m.f] : [1, 0, 0, 1, 0, 0]; };
  const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;

  let colorCtx = null;
  function parseColor(c) {
    if (!c) return null;
    if (!colorCtx) colorCtx = document.createElement('canvas').getContext('2d');
    colorCtx.fillStyle = '#000'; colorCtx.fillStyle = c;
    const v = colorCtx.fillStyle;
    if (v[0] === '#') return { rgb: [parseInt(v.slice(1, 3), 16) / 255, parseInt(v.slice(3, 5), 16) / 255, parseInt(v.slice(5, 7), 16) / 255], a: 1 };
    const m = v.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(x => parseFloat(x));
    return { rgb: [p[0] / 255, p[1] / 255, p[2] / 255], a: p.length > 3 ? p[3] : 1 };
  }

  function arcToCubics(x1, y1, rx, ry, angle, large, sweep, x2, y2) {
    if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
    const phi = angle * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
    rx = Math.abs(rx); ry = Math.abs(ry);
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
    const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = den ? Math.sqrt(Math.max(0, num / den)) : 0;
    if (large === sweep) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
    const segs = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), d = dt / segs, k = 4 / 3 * Math.tan(d / 4);
    const map = (u, v) => [cx + rx * u * cos - ry * v * sin, cy + rx * u * sin + ry * v * cos];
    const out = [];
    for (let i = 0; i < segs; i++) {
      const a1 = t1 + i * d, a2 = a1 + d;
      const c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
      out.push([...map(c1 - k * s1, s1 + k * c1), ...map(c2 + k * s2, s2 - k * c2), ...map(c2, s2)]);
    }
    return out;
  }
  // Parse SVG path data into absolute M/L/C/Z segments.
  function parsePath(d) {
    const tk = String(d).match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
    const out = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lcx = null, lcy = null, lqx = null, lqy = null;
    const num = () => parseFloat(tk[i++]);
    while (i < tk.length) {
      if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      let pc = null, pq = null;
      switch (C) {
        case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; out.push({ op: 'M', p: [x, y] }); cmd = rel ? 'l' : 'L'; break;
        case 'L': x = ox + num(); y = oy + num(); out.push({ op: 'L', p: [x, y] }); break;
        case 'H': x = (rel ? x : 0) + num(); out.push({ op: 'L', p: [x, y] }); break;
        case 'V': y = (rel ? y : 0) + num(); out.push({ op: 'L', p: [x, y] }); break;
        case 'C': { const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; out.push({ op: 'C', p: a }); pc = [a[2], a[3]]; x = a[4]; y = a[5]; break; }
        case 'S': { const r1 = lcx != null ? [2 * x - lcx, 2 * y - lcy] : [x, y]; const a = [ox + num(), oy + num(), ox + num(), oy + num()]; out.push({ op: 'C', p: [...r1, ...a] }); pc = [a[0], a[1]]; x = a[2]; y = a[3]; break; }
        case 'Q': { const q = [ox + num(), oy + num()], e = [ox + num(), oy + num()]; out.push({ op: 'C', p: [x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y), e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]), e[0], e[1]] }); pq = q; x = e[0]; y = e[1]; break; }
        case 'T': { const q = lqx != null ? [2 * x - lqx, 2 * y - lqy] : [x, y]; const e = [ox + num(), oy + num()]; out.push({ op: 'C', p: [x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y), e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1]), e[0], e[1]] }); pq = q; x = e[0]; y = e[1]; break; }
        case 'A': { const rx = num(), ry = num(), rot = num(), la = num(), sw = num(); const ex = ox + num(), ey = oy + num(); arcToCubics(x, y, rx, ry, rot, la ? 1 : 0, sw ? 1 : 0, ex, ey).forEach(c => out.push({ op: 'C', p: c })); x = ex; y = ey; break; }
        case 'Z': out.push({ op: 'Z', p: [] }); x = sx; y = sy; break;
        default: i++;
      }
      lcx = pc ? pc[0] : null; lcy = pc ? pc[1] : null; lqx = pq ? pq[0] : null; lqy = pq ? pq[1] : null;
    }
    return out;
  }
  function shapeSegs(el) {
    const t = el.tagName.toLowerCase(), A = (k, d = 0) => parseFloat(el.getAttribute(k)) || d;
    if (t === 'path') return parsePath(el.getAttribute('d') || '');
    if (t === 'rect') {
      const x = A('x'), y = A('y'), w = A('width'), h = A('height');
      let rx = A('rx', NaN), ry = A('ry', NaN);
      if (isNaN(rx)) rx = isNaN(ry) ? 0 : ry; if (isNaN(ry)) ry = rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!rx) return parsePath(`M${x} ${y} H${x + w} V${y + h} H${x} Z`);
      return parsePath(`M${x + rx} ${y} H${x + w - rx} A${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V${y + h - ry} A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h} H${x + rx} A${rx} ${ry} 0 0 1 ${x} ${y + h - ry} V${y + ry} A${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`);
    }
    if (t === 'circle' || t === 'ellipse') {
      const cx = A('cx'), cy = A('cy'), rx = t === 'circle' ? A('r') : A('rx'), ry = t === 'circle' ? A('r') : A('ry');
      return parsePath(`M${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy} Z`);
    }
    if (t === 'line') return parsePath(`M${A('x1')} ${A('y1')} L${A('x2')} ${A('y2')}`);
    if (t === 'polygon' || t === 'polyline') {
      const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
      let d = ''; for (let i = 0; i + 1 < p.length; i += 2) d += (i ? ' L' : 'M') + p[i] + ' ' + p[i + 1];
      return parsePath(d + (t === 'polygon' ? ' Z' : ''));
    }
    return [];
  }
  const xform = (segs, m, dx = 0, dy = 0) => segs.map(s => {
    const p = [];
    for (let i = 0; i < s.p.length; i += 2) { const q = ap(m, s.p[i], s.p[i + 1]); p.push(q[0] + dx, q[1] + dy); }
    return { op: s.op, p };
  });

  function buildDisplayList(svg) {
    const ops = [];
    const byUrl = (u) => { const m = /url\(\s*['"]?#([^)'"]+)['"]?\s*\)/.exec(u || ''); return m ? svg.querySelector('#' + CSS.escape(m[1])) : null; };
    const SKIP = new Set(['defs', 'clippath', 'lineargradient', 'radialgradient', 'pattern', 'filter', 'foreignobject', 'title', 'desc', 'style', 'mask', 'symbol', 'metadata', 'script']);

    function paint(el, prop, m) {
      let v = el.getAttribute(prop);
      if (v == null) v = prop === 'fill' ? '#000' : 'none';
      if (v === 'none' || v === 'transparent') return null;
      const op = parseFloat(el.getAttribute(prop + '-opacity'));
      const k = isNaN(op) ? 1 : op;
      const ref = byUrl(v);
      if (ref) {
        const tag = ref.tagName.toLowerCase();
        if (tag === 'lineargradient' || tag === 'radialgradient') {
          const stops = [...ref.querySelectorAll('stop')].map(s => {
            const c = parseColor(s.getAttribute('stop-color') || '#000') || { rgb: [0, 0, 0], a: 1 };
            return { o: parseFloat(s.getAttribute('offset')) || 0, rgb: c.rgb };
          });
          if (!stops.length) return null;
          let bb; try { bb = el.getBBox(); } catch (e) { bb = { x: 0, y: 0, width: 1, height: 1 }; }
          const F = (k2, d) => { const a = ref.getAttribute(k2); if (a == null) return d; return a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a); };
          const P = (fx, fy) => ap(m, bb.x + bb.width * fx, bb.y + bb.height * fy);
          if (tag === 'lineargradient') return { type: 'linear', stops, p0: P(F('x1', 0), F('y1', 0)), p1: P(F('x2', 1), F('y2', 0)), a: k };
          const c = P(F('cx', .5), F('cy', .5));
          return { type: 'radial', stops, c, r: F('r', .5) * (bb.width + bb.height) / 2 * scaleOf(m), a: k };
        }
        if (tag === 'pattern') { const r = ref.querySelector('rect[fill], circle[fill], path[fill]'); const c = r && parseColor(r.getAttribute('fill')); return c ? { type: 'solid', rgb: c.rgb, a: c.a * k } : null; }
        return null;
      }
      const c = parseColor(v);
      if (!c || c.a * k <= 0) return null;
      return { type: 'solid', rgb: c.rgb, a: c.a * k };
    }

    function emit(el, tag, st) {
      const m = ctm(el);
      if (tag === 'text') {
        if (st.shadow) return;
        const fam = (el.getAttribute('font-family') || 'Helvetica').split(',')[0].replace(/["']/g, '').trim();
        const size = parseFloat(el.getAttribute('font-size')) || 12;
        const font = { family: fam, size, bold: (parseInt(el.getAttribute('font-weight'), 10) || 400) >= 600 || el.getAttribute('font-weight') === 'bold', italic: el.getAttribute('font-style') === 'italic' };
        const fill = paint(el, 'fill', m);
        if (!fill || fill.type !== 'solid') return;
        const anchor = el.getAttribute('text-anchor') || 'start';
        const spans = el.querySelectorAll('tspan');
        const runs = spans.length ? [...spans].map(t => ({ x: parseFloat(t.getAttribute('x')) || 0, y: parseFloat(t.getAttribute('y')) || 0, s: t.textContent }))
          : [{ x: parseFloat(el.getAttribute('x')) || 0, y: parseFloat(el.getAttribute('y')) || 0, s: el.textContent }];
        runs.forEach(r => {
          const s = r.s.replace(/\s+$/, '');
          if (!s.trim()) return;
          ops.push({ t: 'text', s, font, anchor, x: r.x, y: r.y, m, color: fill, opacity: st.opacity, clips: st.clips });
          if ((el.getAttribute('text-decoration')||'').includes('line-through')) {
            const width=R.measureText(s,font).width,x=anchor==='middle'?r.x-width/2:anchor==='end'?r.x-width:r.x;
            ops.push({t:'path',segs:xform([{op:'M',p:[x,r.y-size*.3]},{op:'L',p:[x+width,r.y-size*.3]}],m),fill:null,stroke:fill,width:Math.max(.5,size*.06)*scaleOf(m),dash:null,join:0,cap:0,opacity:st.opacity,clips:st.clips});
          }
          if ((el.getAttribute('text-decoration')||'').includes('underline')) {
            const width=R.measureText(s,font).width,x=anchor==='middle'?r.x-width/2:anchor==='end'?r.x-width:r.x;
            ops.push({t:'path',segs:xform([{op:'M',p:[x,r.y+size*.12]},{op:'L',p:[x+width,r.y+size*.12]}],m),fill:null,stroke:fill,width:Math.max(.5,size*.06)*scaleOf(m),dash:null,join:0,cap:0,opacity:st.opacity,clips:st.clips});
          }
        });
        return;
      }
      if (tag === 'image') {
        if (st.shadow) return;
        const href = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
        if (!href) return;
        const A = (k) => parseFloat(el.getAttribute(k)) || 0;
        ops.push({ t: 'image', href, m, x: A('x'), y: A('y'), w: A('width'), h: A('height'), par: el.getAttribute('preserveAspectRatio') || 'xMidYMid meet', opacity: st.opacity * (parseFloat(el.getAttribute('opacity')) || 1), clips: st.clips });
        return;
      }
      let segs = shapeSegs(el);
      if (!segs.length) return;
      let fill = paint(el, 'fill', m), stroke = paint(el, 'stroke', m);
      if (st.shadow) {
        const sc = parseColor(st.shadow.color) || { rgb: [0, 0, 0] };
        const sp = { type: 'solid', rgb: sc.rgb, a: st.shadow.opacity };
        fill = fill && sp; stroke = stroke && sp;
        if (!fill && !stroke) return;
        segs = xform(segs, m, st.shadow.dx, st.shadow.dy);
      } else segs = xform(segs, m);
      const sw = (parseFloat(el.getAttribute('stroke-width')) || 1) * scaleOf(m);
      const dash = (el.getAttribute('stroke-dasharray') || '').split(/[\s,]+/).map(parseFloat).filter(v => !isNaN(v) && v >= 0).map(v => v * scaleOf(m));
      ops.push({
        t: 'path', segs, fill, stroke, width: sw, dash: dash.some(v => v > 0) ? dash : null,
        join: { round: 1, bevel: 2 }[el.getAttribute('stroke-linejoin')] || 0,
        cap: { round: 1, square: 2 }[el.getAttribute('stroke-linecap')] || 0,
        opacity: st.opacity, clips: st.clips,
      });
    }

    function walk(el, st) {
      for (const ch of el.children) {
        const tag = ch.tagName.toLowerCase();
        if (SKIP.has(tag)) continue;
        if (ch.getAttribute('display') === 'none' || ch.getAttribute('visibility') === 'hidden') continue;
        let s = st;
        const op = parseFloat(ch.getAttribute('opacity'));
        if (!isNaN(op) && tag !== 'image') s = Object.assign({}, s, { opacity: s.opacity * op });
        const cp = ch.getAttribute('clip-path');
        if (cp) {
          const clipEl = byUrl(cp);
          if (clipEl) {
            const m = ctm(ch);
            const paths = [...clipEl.querySelectorAll('path, rect, circle, ellipse, polygon')].map(e => xform(shapeSegs(e), m));
            s = Object.assign({}, s, { clips: [...s.clips, ...paths] });
          }
        }
        if (tag === 'g' || tag === 'svg' || tag === 'a') {
          const f = ch.getAttribute('filter');
          const sh = f && byUrl(f) && byUrl(f).querySelector('feDropShadow');
          if (sh && !s.shadow) {
            const m = ctm(ch), dx = parseFloat(sh.getAttribute('dx')) || 0, dy = parseFloat(sh.getAttribute('dy')) || 0;
            walk(ch, Object.assign({}, s, { shadow: { dx: m[0] * dx + m[2] * dy, dy: m[1] * dx + m[3] * dy, color: sh.getAttribute('flood-color') || '#000', opacity: parseFloat(sh.getAttribute('flood-opacity') ?? 1) } }));
          }
          walk(ch, s);
          continue;
        }
        emit(ch, tag, s);
      }
    }
    walk(svg, { opacity: 1, clips: [], shadow: null });
    return ops;
  }

  // A pattern fill (js/patterns.js) as real paths clipped by the shape, so that it stays sharp in PDF and EPS.
  // False when it has to become a picture: under a filter, see-through, or with too many lines.
  let motifs = 0;
  function patternAsPaths(svg, el) {
    const ref = /^url\(#(.+)\)$/.exec(el.getAttribute('fill') || ''), pattern = ref && svg.querySelector('#' + CSS.escape(ref[1]));
    if (!pattern?.dataset.motif || el.hasAttribute('filter') || (parseFloat(el.getAttribute('fill-opacity') ?? 1) < 1)) return false;
    const [name, size, line, turn, x, y] = pattern.dataset.motif.split(' '), b = el.getBBox(), box = { x: b.x, y: b.y, w: b.width, h: b.height };
    const ink = pattern.querySelector('path'), color = ink ? (ink.getAttribute('stroke') || ink.getAttribute('fill')) : '#000';
    const lines = Patterns.cover({ pattern: name, size, line, turn, color2: color }, box, { x: +x, y: +y });
    if (lines === null) return false;
    const id = 'motif-clip-' + (++motifs), g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    if (el.hasAttribute('transform')) g.setAttribute('transform', el.getAttribute('transform'));
    const shape = el.cloneNode(false); for (const k of ['transform', 'stroke', 'class', 'fill']) shape.removeAttribute(k);
    g.innerHTML = `<clipPath id="${id}">${shape.outerHTML}</clipPath><g clip-path="url(#${id})"><rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="${pattern.querySelector('rect').getAttribute('fill')}"/>${lines}</g>`;
    el.before(g); el.setAttribute('fill', 'none');
    return true;
  }

  // Render an export SVG into the hidden host and walk it.
  async function displayListFor(page, scale, transparent) {
    const r = page.region;
    const h = measureHost();
    h.innerHTML = svgDocument(page, scale, transparent).replace(/^<\?xml[^>]*>\s*/, '');
    const svg = h.querySelector('svg');
    // SVG patterns and filter effects are flattened only at the affected element.
    // Text, normal paths and gradients remain vector operations.
    const targets=[...svg.querySelectorAll('[filter], [fill^="url("]')].filter(el=>{
      if(el.closest('defs'))return false;
      const ref=el.getAttribute('fill')||'';
      return el.hasAttribute('filter') || (ref.includes('url(') && svg.querySelector('pattern'+ref.slice(ref.indexOf('#'),ref.indexOf(')'))));
    });
    const defs=[...svg.querySelectorAll('defs')].map(e=>e.outerHTML).join('');
    for(const el of targets){
      if(!el.isConnected||patternAsPaths(svg,el))continue;
      const box=el.getBBox(),padding=el.hasAttribute('filter')?Math.max(box.width,box.height)/2+4:2;
      const x=box.x-padding,y=box.y-padding,w=Math.max(1,box.width+padding*2),hh=Math.max(1,box.height+padding*2);
      const clone=el.cloneNode(true);clone.removeAttribute('transform');
      // text shadow: only the shadow becomes a picture, the letters stay real text on top of it
      const textShadow=el.matches('.text-body, .text-envelope')&&svg.querySelector(`${(el.getAttribute('filter')||'').slice(4,-1)} feDropShadow`);
      let shadowOnly='';
      if(textShadow){const a=(k,d)=>textShadow.getAttribute(k)??d;shadowOnly=`<filter id="shadow-only" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur in="SourceAlpha" stdDeviation="${a('stdDeviation',0)}"/><feOffset dx="${a('dx',0)}" dy="${a('dy',0)}" result="o"/><feFlood flood-color="${a('flood-color','#000')}" flood-opacity="${a('flood-opacity',1)}"/><feComposite in2="o" operator="in"/></filter>`;clone.setAttribute('filter','url(#shadow-only)');}
      const source=`<svg xmlns="http://www.w3.org/2000/svg" width="${w*2}" height="${hh*2}" viewBox="${x} ${y} ${w} ${hh}">${defs}<defs>${shadowOnly}</defs>${clone.outerHTML}</svg>`;
      const canvas=await rasterize(source,Math.ceil(w*2),Math.ceil(hh*2));
      const im=document.createElementNS('http://www.w3.org/2000/svg','image');
      for(const [k,v]of Object.entries({href:canvas.toDataURL(),x,y,width:w,height:hh,preserveAspectRatio:'none'}))im.setAttribute(k,v);
      if(el.hasAttribute('transform'))im.setAttribute('transform',el.getAttribute('transform'));
      if(textShadow){el.before(im);el.removeAttribute('filter');}else el.replaceWith(im);
    }
    const ops = buildDisplayList(svg);
    h.innerHTML = '';
    return { ops, W: r.w * scale, H: r.h * scale };
  }

  // Load image planes without flattening RGB against white; PDF applies alpha once.
  async function loadImages(lists) {
    const map = new Map();
    for (const l of lists) for (const op of l.ops) if (op.t === 'image' && !map.has(op.href)) map.set(op.href, null);
    for (const href of map.keys()) {
      try {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = href; });
        let w = img.naturalWidth, h = img.naturalHeight;
        const k = Math.min(1, 2400 / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * k)), chh = Math.max(1, Math.round(h * k));
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
        const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cw, chh);
        const id = g.getImageData(0, 0, cw, chh);
        let hasAlpha = false;
        const alpha = new Uint8Array(cw * chh), rgb = new Uint8Array(cw * chh * 3), raw = new Uint8Array(cw*chh*3);
        for (let i = 0, p = 0; p < cw * chh; i += 4, p++) {
          const a = id.data[i + 3]; alpha[p] = a; if (a < 255) hasAlpha = true;
          raw[p*3]=id.data[i];raw[p*3+1]=id.data[i+1];raw[p*3+2]=id.data[i+2];
          const f = a / 255;
          rgb[p * 3] = id.data[i] * f + 255 * (1 - f); rgb[p * 3 + 1] = id.data[i + 1] * f + 255 * (1 - f); rgb[p * 3 + 2] = id.data[i + 2] * f + 255 * (1 - f);
        }
        map.set(href, { nw:w, nh:h, w:cw, h:chh, raw, alpha:hasAlpha?alpha:null, rgb });
      } catch (e) { map.set(href, null); }
    }
    return map;
  }
  // Local rectangle actually covered by an <image> given preserveAspectRatio.
  function imageRect(op, info) {
    if (!info || /none/.test(op.par)) return { x: op.x, y: op.y, w: op.w, h: op.h };
    const s = /slice/.test(op.par) ? Math.max(op.w / info.nw, op.h / info.nh) : Math.min(op.w / info.nw, op.h / info.nh);
    const w = info.nw * s, h = info.nh * s;
    const ax = /xMin/.test(op.par) ? 0 : /xMax/.test(op.par) ? 1 : .5, ay = /YMin/.test(op.par) ? 0 : /YMax/.test(op.par) ? 1 : .5;
    return { x: op.x + (op.w - w) * ax, y: op.y + (op.h - h) * ay, w, h };
  }

  /* ---- fonts shared by PDF and EPS ---- */
  function stdFont(f) {
    const fam = f.family.toLowerCase();
    const base = /times|georgia|palatino|garamond|baskerville|serif|cambria/.test(fam) && !/sans/.test(fam) ? 'Times'
      : /courier|menlo|mono|consol|monaco/.test(fam) ? 'Courier' : 'Helvetica';
    if (base === 'Times') return f.bold && f.italic ? 'Times-BoldItalic' : f.bold ? 'Times-Bold' : f.italic ? 'Times-Italic' : 'Times-Roman';
    return base + (f.bold && f.italic ? '-BoldOblique' : f.bold ? '-Bold' : f.italic ? '-Oblique' : '');
  }
  const CSS_FAMILY = { Helvetica: 'Helvetica, Arial', Times: '"Times New Roman", Times', Courier: '"Courier New", Courier' };
  function stdWidth(s, f, name) {
    const fam = name.split('-')[0];
    return R.measureText(s, { family: CSS_FAMILY[fam] ? fam : 'Helvetica', size: f.size, bold: f.bold, italic: f.italic }).width;
  }
  const WINANSI = { 0x20ac: 0x80, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2122: 0x99 };
  const winCode = ch => {
    const c = ch.codePointAt(0);
    return c < 128 || (c >= 160 && c <= 255) ? c : WINANSI[c];
  };
  const toWinAnsi = s => [...s].map(ch => {
    const code = winCode(ch);
    if (code === undefined) throw new Error('Unicode text requires an embedded glyph');
    return code;
  });
  let fallbackFonts;
  const glyphCache = new Map();
  function unicodeGlyph(ch) {
    if (glyphCache.has(ch)) return glyphCache.get(ch);
    if (!fallbackFonts) fallbackFonts = Object.values(window.ExportFontData).map(data => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      return window.opentype.parse(bytes.buffer);
    });
    const font = fallbackFonts.find(f => f.charToGlyphIndex(ch));
    let result;
    if (font) {
      const glyph = font.charToGlyph(ch), commands = glyph.getPath(0, 0, 1000).commands;
      let x = 0, y = 0;
      const segs = commands.map(c => {
        let seg;
        if (c.type === 'M' || c.type === 'L') seg = { op: c.type, p: [c.x, -c.y] };
        else if (c.type === 'C') seg = { op: 'C', p: [c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y] };
        else if (c.type === 'Q') seg = { op: 'C', p: [x + 2 / 3 * (c.x1 - x), -y - 2 / 3 * (c.y1 - y), c.x + 2 / 3 * (c.x1 - c.x), -c.y - 2 / 3 * (c.y1 - c.y), c.x, -c.y] };
        else seg = { op: 'Z', p: [] };
        if (c.x !== undefined) { x = c.x; y = c.y; }
        return seg;
      });
      result = { width: glyph.advanceWidth / font.unitsPerEm * 1000, segs };
    } else {
      // Scripts outside the bundled fonts use the platform font fallback, as a glyph mask.
      // A PDF ToUnicode map still preserves the original character for copy/search.
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
      const ctx = cv.getContext('2d'); ctx.font = '256px sans-serif';
      ctx.fillText(ch, 0, 288);
      const rgba = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const bits = new Uint8Array(cv.width * cv.height / 8);
      for (let i = 0; i < cv.width * cv.height; i++) if (rgba[i * 4 + 3] >= 128) bits[i >> 3] |= 128 >> (i & 7);
      result = { width: ctx.measureText(ch).width / 256 * 1000, mask: bits, w: cv.width, h: cv.height };
    }
    glyphCache.set(ch, result);
    return result;
  }
  function glyphPath(g, ps = false) {
    return g.segs.map(s => s.op === 'Z' ? (ps ? 'closepath' : 'h') :
      s.p.map(pn).join(' ') + ' ' + (ps ? { M: 'moveto', L: 'lineto', C: 'curveto' }[s.op] : { M: 'm', L: 'l', C: 'c' }[s.op])).join('\n');
  }
  const hexBytes = bytes => Array.from(bytes, c => c.toString(16).padStart(2, '0')).join('');
  // Preserve the old standard-font path for Latin-only text. Mixed text is placed by
  // measured prefixes so switching to an embedded glyph does not shift its neighbours.
  function textRuns(op, name) {
    const embedded = ch => winCode(ch) === undefined || WINANSI[ch.codePointAt(0)] !== undefined;
    if ([...op.s].every(ch => !embedded(ch))) return [{ s: op.s, x: 0 }];
    let prefix = '';
    return [...op.s].map(ch => {
      const x = stdWidth(prefix, op.font, name); prefix += ch;
      const width = stdWidth(prefix, op.font, name) - x;
      return { s: ch, x, width, glyph: embedded(ch) ? unicodeGlyph(ch) : null };
    });
  }
  const textOrigin = (op, name) => {
    const w = stdWidth(op.s, op.font, name);
    return op.anchor === 'middle' ? op.x - w / 2 : op.anchor === 'end' ? op.x - w : op.x;
  };

  /* =================== PDF =================== */
  const pn = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? '0' : String(r); };
  const utf16hex = (s) => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase(); return `<${h}>`; };
  function pdfColor(c) { return c.rgb.map(pn).join(' '); }

  function pdfFunction(stops) {
    const fn = (a, b) => `<< /FunctionType 2 /Domain [0 1] /C0 [${pdfColor(a)}] /C1 [${pdfColor(b)}] /N 1 >>`;
    if (stops.length === 1) return fn(stops[0], stops[0]);
    if (stops.length === 2) return fn(stops[0], stops[1]);
    const fns = [], bounds = [], enc = [];
    for (let i = 0; i < stops.length - 1; i++) { fns.push(fn(stops[i], stops[i + 1])); if (i) bounds.push(pn(stops[i].o)); enc.push('0 1'); }
    return `<< /FunctionType 3 /Domain [0 1] /Functions [${fns.join(' ')}] /Bounds [${bounds.join(' ')}] /Encode [${enc.join(' ')}] >>`;
  }

  async function buildPDF(pages, opts) {
    const lists = pages.map(p => p.list);
    const images = await loadImages(lists);
    const objs = []; // bodies; index+1 = object number
    const add = (body) => { objs.push(body); return objs.length; };
    const fonts = new Map(), imgObj = new Map();
    const fontRef = (name) => { if (!fonts.has(name)) fonts.set(name, { id: add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`), key: `F${fonts.size + 1}` }); return fonts.get(name).key; };
    const unicodeRef = (ch, glyph) => {
      const name = 'Unicode-' + ch.codePointAt(0).toString(16);
      if (!fonts.has(name)) {
        let drawing;
        if (glyph.mask) drawing = `q 2000 0 0 1500 0 -375 cm BI /W ${glyph.w} /H ${glyph.h} /BPC 1 /IM true /D [1 0] /F /AHx ID\n${hexBytes(glyph.mask)}>\nEI Q`;
        else drawing = glyphPath(glyph) + '\nf';
        const proc = add({ dict: '', data: latin1(`${pn(glyph.width)} 0 d0\n${drawing}\n`) });
        const cmap = add({ dict: '', data: latin1(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /OmniUnicode def /CMapType 2 def 1 begincodespacerange <01> <01> endcodespacerange 1 beginbfchar <01> ${utf16hex(ch).replace('FEFF', '')} endbfchar endcmap CMapName currentdict /CMap defineresource pop end end`) });
        const id = add(`<< /Type /Font /Subtype /Type3 /Name /${name} /FontBBox [-1000 -500 2500 1500] /FontMatrix [.001 0 0 .001 0 0] /CharProcs << /glyph ${proc} 0 R >> /Encoding << /Type /Encoding /Differences [1 /glyph] >> /FirstChar 1 /LastChar 1 /Widths [${pn(glyph.width)}] /Resources << >> /ToUnicode ${cmap} 0 R >>`);
        fonts.set(name, { id, key: `F${fonts.size + 1}` });
      }
      return fonts.get(name).key;
    };
    const imageRef = (href) => {
      if (imgObj.has(href)) return imgObj.get(href);
      const info = images.get(href);
      if (!info) return null;
      let smask = '';
      if (info.alpha) smask = ` /SMask ${add({ dict: `/Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace /DeviceGray /BitsPerComponent 8`, data: info.alpha })} 0 R`;
      const id = add({ dict: `/Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace /DeviceRGB /BitsPerComponent 8${smask}`, data: info.raw });
      const r = { key: `Im${imgObj.size + 1}`, id };
      imgObj.set(href, r);
      return r;
    };
    const catalogId = add(null), pagesId = add(null);
    const pageIds = [];
    pages.forEach(page => {
      const { ops, W, H } = page.list;
      const gs = new Map(), sh = [], xo = new Map();
      const gsKey = (ca, CA) => { const k = `${pn(ca)}_${pn(CA)}`; if (!gs.has(k)) gs.set(k, { name: `GS${gs.size + 1}`, ca, CA }); return gs.get(k).name; };
      const P = (x, y) => `${pn(x)} ${pn(H - y)}`;
      const path = (segs) => segs.map(s => s.op === 'M' ? `${P(s.p[0], s.p[1])} m` : s.op === 'L' ? `${P(s.p[0], s.p[1])} l` : s.op === 'C' ? `${P(s.p[0], s.p[1])} ${P(s.p[2], s.p[3])} ${P(s.p[4], s.p[5])} c` : 'h').join('\n');
      let out = '';
      if (!opts.transparent && page.bg) out += `${pdfColor(page.bg)} rg 0 0 ${pn(W)} ${pn(H)} re f\n`;
      ops.forEach(op => {
        out += 'q\n';
        op.clips.forEach(c => { out += `${path(c)}\nW n\n`; });
        if (op.t === 'path') {
          if (op.fill) {
            const a = op.fill.a * op.opacity;
            if (a < 1) out += `/${gsKey(a, 1)} gs\n`;
            if (op.fill.type === 'solid') out += `${pdfColor(op.fill)} rg\n${path(op.segs)}\nf\n`;
            else {
              const name = `Sh${sh.length + 1}`;
              const g = op.fill;
              const coords = g.type === 'linear' ? `${P(g.p0[0], g.p0[1])} ${P(g.p1[0], g.p1[1])}` : `${P(g.c[0], g.c[1])} 0 ${P(g.c[0], g.c[1])} ${pn(g.r)}`;
              sh.push(`/${name} << /ShadingType ${g.type === 'linear' ? 2 : 3} /ColorSpace /DeviceRGB /Coords [${coords}] /Function ${pdfFunction(g.stops)} /Extend [true true] >>`);
              out += `q\n${path(op.segs)}\nW n\n/${name} sh\nQ\n`;
            }
          }
          if (op.stroke && op.width > 0) {
            const a = op.stroke.a * op.opacity;
            out += `/${gsKey(1, a)} gs\n${op.stroke.type === 'solid' ? pdfColor(op.stroke) : pdfColor({ rgb: op.stroke.stops[0].rgb })} RG\n${pn(op.width)} w ${op.join} j ${op.cap} J${op.join === 0 ? ' 10 M' : ''}\n`;
            out += `[${op.dash ? op.dash.map(pn).join(' ') : ''}] 0 d\n${path(op.segs)}\nS\n`;
          }
        } else if (op.t === 'text') {
          const name = stdFont(op.font), x0 = textOrigin(op, name);
          const a = op.color.a * op.opacity;
          if (a < 1) out += `/${gsKey(a, 1)} gs\n`;
          for (const run of textRuns(op, name)) {
            const key = run.glyph ? unicodeRef(run.s, run.glyph) : fontRef(name);
            const scale = run.glyph && run.glyph.width ? run.width / (run.glyph.width * op.font.size / 1000) : 1;
            const T = mmul([1, 0, 0, -1, 0, H], mmul(op.m, [scale, 0, 0, -1, x0 + run.x, op.y]));
            const hex = run.glyph ? '01' : hexBytes(toWinAnsi(run.s));
            out += `BT\n${pdfColor(op.color)} rg\n/${key} ${pn(op.font.size)} Tf\n${T.map(pn).join(' ')} Tm\n<${hex}> Tj\nET\n`;
          }
        } else if (op.t === 'image') {
          const ref = imageRef(op.href);
          if (ref) {
            const r = imageRect(op, images.get(op.href));
            const T = mmul([1, 0, 0, -1, 0, H], mmul(op.m, [r.w, 0, 0, -r.h, r.x, r.y + r.h]));
            if (op.opacity < 1) out += `/${gsKey(op.opacity, op.opacity)} gs\n`;
            xo.set(ref.key, ref.id);
            out += `${T.map(pn).join(' ')} cm\n/${ref.key} Do\n`;
          }
        }
        out += 'Q\n';
      });
      const contentId = add({ dict: '', data: latin1(out) });
      const res = `<< /ProcSet [/PDF /Text /ImageB /ImageC] /Font << ${[...fonts.values()].map(f => `/${f.key} ${f.id} 0 R`).join(' ')} >>` +
        ` /ExtGState << ${[...gs.values()].map(g => `/${g.name} << /Type /ExtGState /ca ${pn(g.ca)} /CA ${pn(g.CA)} >>`).join(' ')} >>` +
        ` /Shading << ${sh.join(' ')} >> /XObject << ${[...xo].map(([k, id]) => `/${k} ${id} 0 R`).join(' ')} >> >>`;
      const annots = (page.notes || []).map(n => add(`<< /Type /Annot /Subtype /Text /Rect [${pn(n.x)} ${pn(H - n.y - 18)} ${pn(n.x + 18)} ${pn(H - n.y)}] /Contents ${utf16hex(n.text)} /T ${utf16hex(n.title)} /Name /Note /Open false /C [1 0.85 0.2] >>`));
      pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pn(W)} ${pn(H)}] /Contents ${contentId} 0 R /Resources ${res}${annots.length ? ` /Annots [${annots.map(a => `${a} 0 R`).join(' ')}]` : ''} >>`));
    });
    objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(i => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    const info = add(`<< /Title ${utf16hex(App.doc.title || 'Untitled')} /Producer ${utf16hex(Product.name)} /Creator ${utf16hex(Product.name)}${App.doc.info && App.doc.info.authors ? ` /Author ${utf16hex(App.doc.info.authors)}` : ''}${App.doc.info && App.doc.info.subject ? ` /Subject ${utf16hex(App.doc.info.subject)}` : ''} >>`);
    // serialise
    const b = new Buf(1 << 16);
    b.str('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    const offs = [];
    objs.forEach((o, i) => {
      offs.push(b.n);
      b.str(`${i + 1} 0 obj\n`);
      if (o && typeof o === 'object') { b.str(`<< ${o.dict} /Length ${o.data.length} >>\nstream\n`); b.bytes(o.data); b.str('\nendstream'); }
      else b.str(o);
      b.str('\nendobj\n');
    });
    const xref = b.n;
    b.str(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
    offs.forEach(o => b.str(`${String(o).padStart(10, '0')} 00000 n \n`));
    b.str(`trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return b.out();
  }

  /* =================== EPS =================== */
  async function buildEPS(page, opts, title) {
    const { ops, W, H } = page.list;
    const images = await loadImages([page.list]);
    const blend = (c, a) => c.rgb.map(v => pn(v * a + (1 - a))).join(' '); // no transparency in PostScript: mix with white
    const P = (x, y) => `${pn(x)} ${pn(H - y)}`;
    const path = (segs) => 'newpath ' + segs.map(s => s.op === 'M' ? `${P(s.p[0], s.p[1])} moveto` : s.op === 'L' ? `${P(s.p[0], s.p[1])} lineto` : s.op === 'C' ? `${P(s.p[0], s.p[1])} ${P(s.p[2], s.p[3])} ${P(s.p[4], s.p[5])} curveto` : 'closepath').join(' ');
    const usedFonts = new Set();
    let body = '';
    if (!opts.transparent && page.bg) body += `${blend(page.bg, 1)} setrgbcolor newpath 0 0 moveto ${pn(W)} 0 lineto ${pn(W)} ${pn(H)} lineto 0 ${pn(H)} lineto closepath fill\n`;
    ops.forEach(op => {
      body += 'gsave\n';
      op.clips.forEach(c => { body += `${path(c)} clip\n`; });
      if (op.t === 'path') {
        if (op.fill) {
          if (op.fill.type === 'solid') body += `${path(op.segs)} ${blend(op.fill, op.fill.a * op.opacity)} setrgbcolor fill\n`;
          else {
            const g = op.fill;
            const coords = g.type === 'linear' ? `${P(g.p0[0], g.p0[1])} ${P(g.p1[0], g.p1[1])}` : `${P(g.c[0], g.c[1])} 0 ${P(g.c[0], g.c[1])} ${pn(g.r)}`;
            body += `gsave ${path(op.segs)} clip << /ShadingType ${g.type === 'linear' ? 2 : 3} /ColorSpace /DeviceRGB /Coords [${coords}] /Function ${pdfFunction(g.stops)} /Extend [true true] >> shfill grestore\n`;
          }
        }
        if (op.stroke && op.width > 0) {
          const col = op.stroke.type === 'solid' ? op.stroke : { rgb: op.stroke.stops[0].rgb, a: 1 };
          body += `${path(op.segs)} ${pn(op.width)} setlinewidth ${op.join} setlinejoin ${op.cap} setlinecap [${op.dash ? op.dash.map(pn).join(' ') : ''}] 0 setdash ${blend(col, (col.a ?? 1) * op.opacity)} setrgbcolor stroke\n`;
        }
      } else if (op.t === 'text') {
        const name = stdFont(op.font), x0 = textOrigin(op, name);
        usedFonts.add(name);
        body += `${blend(op.color, op.color.a * op.opacity)} setrgbcolor\n`;
        for (const run of textRuns(op, name)) {
          const T = mmul([1, 0, 0, -1, 0, H], mmul(op.m, [1, 0, 0, -1, x0 + run.x, op.y]));
          body += `gsave [${T.map(pn).join(' ')}] concat\n`;
          if (run.glyph) {
            const g = run.glyph, sx = g.width ? run.width / g.width : op.font.size / 1000;
            body += `% Unicode U+${run.s.codePointAt(0).toString(16).toUpperCase()}\n${pn(sx)} ${pn(op.font.size / 1000)} scale\n`;
            if (g.mask) body += `2000 1500 scale 0 -.25 translate ${g.w} ${g.h} true [${g.w} 0 0 -${g.h} 0 ${g.h}] {<${hexBytes(g.mask)}>} imagemask\n`;
            else body += `newpath ${glyphPath(g, true)} fill\n`;
          } else body += `/${name}-L1 findfont ${pn(op.font.size)} scalefont setfont 0 0 moveto <${hexBytes(toWinAnsi(run.s))}> show\n`;
          body += 'grestore\n';
        }
      } else if (op.t === 'image') {
        const info = images.get(op.href);
        if (info) {
          const r = imageRect(op, info);
          const T = mmul([1, 0, 0, -1, 0, H], mmul(op.m, [r.w, 0, 0, -r.h, r.x, r.y + r.h]));
          let hex = '';
          const a = op.opacity;
          for (let i = 0; i < info.rgb.length; i++) { hex += Math.round(info.rgb[i] * a + 255 * (1 - a)).toString(16).padStart(2, '0'); if (i % 39 === 38) hex += '\n'; }
          body += `[${T.map(pn).join(' ')}] concat /DeviceRGB setcolorspace\n<< /ImageType 1 /Width ${info.w} /Height ${info.h} /BitsPerComponent 8 /Decode [0 1 0 1 0 1] /ImageMatrix [${info.w} 0 0 -${info.h} 0 ${info.h}] /DataSource currentfile /ASCIIHexDecode filter >> image\n${hex}>\n`;
        }
      }
      body += 'grestore\n';
    });
    const bw = Math.ceil(W), bh = Math.ceil(H);
    const head = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ${bw} ${bh}\n%%HiResBoundingBox: 0 0 ${pn(W)} ${pn(H)}\n%%Creator: ${Product.name}\n%%Title: ${title.replace(/[\r\n]/g, ' ')}\n%%CreationDate: ${new Date().toISOString()}\n%%LanguageLevel: 3\n%%Pages: 1\n%%EndComments\n%%BeginProlog\n` +
      `/OCRE { findfont dup length dict begin { 1 index /FID ne { def } { pop pop } ifelse } forall /Encoding ISOLatin1Encoding def currentdict end definefont pop } bind def\n%%EndProlog\n%%Page: 1 1\nsave\n` +
      [...usedFonts].map(f => `/${f}-L1 /${f} OCRE\n`).join('');
    return latin1(head + body + 'restore\nshowpage\n%%EOF\n');
  }

  /* =================== pipeline =================== */
  const FORMATS = [
    { id: 'png', label: 'PNG', get name() { return tr('export.fmt.png'); }, ext: 'png', color: '#7b61ff', raster: true, transparent: true, mime: 'image/png' },
    { id: 'jpg', label: 'JPG', tag: 'JPEG', get name() { return tr('export.fmt.jpg'); }, ext: 'jpg', color: '#9a6b3f', raster: true, quality: true, mime: 'image/jpeg' },
    { id: 'gif', label: 'GIF', get name() { return tr('export.fmt.gif'); }, ext: 'gif', color: '#2f9e44', raster: true, transparent: true, mime: 'image/gif' },
    { id: 'bmp', label: 'BMP', get name() { return tr('export.fmt.bmp'); }, ext: 'bmp', color: '#3b73d9', raster: true, mime: 'image/bmp' },
    { id: 'tiff', label: 'TIFF', get name() { return tr('export.fmt.tiff'); }, ext: 'tiff', color: '#6b6f76', raster: true, transparent: true, mime: 'image/tiff' },
    { id: 'psd', label: 'PSD', tag: 'Ps', get name() { return tr('export.fmt.psd'); }, ext: 'psd', color: '#0b1f4d', raster: true, transparent: true, mime: 'image/vnd.adobe.photoshop' },
    { id: 'pdf', label: 'PDF', get name() { return tr('export.fmt.pdf'); }, ext: 'pdf', color: '#e03131', vector: true, notes: true, transparent: true, mime: 'application/pdf' },
    { id: 'eps', label: 'EPS', get name() { return tr('export.fmt.eps'); }, ext: 'eps', color: '#495057', vector: true, mime: 'application/postscript' },
    { id: 'svg', label: 'SVG', get name() { return tr('export.fmt.svg'); }, ext: 'svg', color: '#2b8a3e', vector: true, transparent: true, mime: 'image/svg+xml' },
    { id: 'graffle', label: 'Graffle (.graffle)', tag: 'GF', get name() { return tr('file.graffleDocument'); }, ext: 'graffle', color: '#5b9a32', native: true, mime: 'application/vnd.omnigroup.omnigraffle.graffle' },
  ];
  const fmtOf = (id) => FORMATS.find(f => f.id === id);
  const safe = (s) => String(s || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled';
  // Reserve natural names too, so a duplicate "A" cannot take a later canvas's "A (2)".
  function uniqueNames(files) {
    const key = name => name.normalize('NFC').replace(/[. ]+$/, '').toLowerCase();
    const names = files.map(f => safe(f.name)), reserved = new Set(names.map(key)), used = new Set();
    files.forEach((f, i) => {
      const name = names[i], dot = name.lastIndexOf('.');
      const base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
      let candidate = name, n = 2;
      while (used.has(key(candidate))) {
        do { candidate = `${base} (${n++})${ext}`; } while (reserved.has(key(candidate)) || used.has(key(candidate)));
      }
      f.name = candidate; used.add(key(candidate));
    });
    return files;
  }

  // The document to write natively for the chosen export area: every area, the current one, or the current one
  // with only the selected objects (and the lines between them)
  function nativeDoc(o) {
    const doc = App.doc;
    if (o.area === 'document') return doc;
    const c = JSON.parse(JSON.stringify(App.canvas()));
    if (o.area === 'selection') {
      const keep = new Set(App.selection);
      c.layers.forEach(l => { l.objects = l.objects.filter(x => keep.has(x.id)); });
      c.layers.forEach(l => l.objects.forEach(x => { if (x.type === 'line') { if (x.from && !keep.has(x.from)) x.from = null; if (x.to && !keep.has(x.to)) x.to = null; } }));
      const used = new Set(c.layers.flatMap(l => l.objects.map(x => x.group)).filter(Boolean));
      let grew = true;
      while (grew) { grew = false; for (const g of c.groups || []) if (used.has(g.id) && g.parent && !used.has(g.parent)) { used.add(g.parent); grew = true; } }
      c.groups = (c.groups || []).filter(g => used.has(g.id));
    }
    return Object.assign({}, doc, { canvases: [c] });
  }

  // Produce every file for the current options: [{name, data, w, h, preview}]
  async function generate(o) {
    if (window.Computed) await Computed.refresh(App.doc);
    if (window.MathTeX) await MathTeX.prepare(App.doc); // formulas are drawn as paths: MathJax must be loaded // Computed shapes drawn from results that match their inputs
    const f = fmtOf(o.format);
    const title = safe(App.doc.title);
    if (f.native) { // for .graffle 7: the whole document, the current area or the selection, as sheets
      const out = await Shell.writeOther(nativeDoc(o));
      return [{ name: `${title}.${f.ext}`, data: out.data, warnings: out.warnings, preview: out.preview }];
    }
    const pages = planPages(o);
    const multiCanvas = o.area === 'document' && App.doc.canvases.length > 1;
    const sizes = o.sizes.length ? o.sizes : [{ scale: 100, suffix: '' }];
    const ppi = o.resUnit === 'cm' ? o.resolution * 2.54 : o.resolution;
    const files = [];
    const transparent = f.transparent && o.transparent;
    for (const sz of sizes) {
      const scale = Math.max(0.01, (sz.scale || 100) / 100);
      const suffix = sz.suffix || '';
      const fname = (p) => `${title}${multiCanvas ? ` - ${safe(p.canvas.name)}` : ''}${suffix}.${f.ext}`;
      if (f.id === 'pdf') {
        const pdfPages = [];
        for (const p of pages) {
          const list = await displayListFor(p, scale, transparent);
          const bg = p.canvas.fill.type === 'none' ? null : parseColor(p.canvas.fill.color);
          const notes = o.notes ? noteAnnots(p, scale) : [];
          pdfPages.push({ list, bg, notes });
        }
        const data = await buildPDF(pdfPages, { transparent });
        files.push({ name: `${title}${suffix}.pdf`, data, w: pdfPages[0].list.W, h: pdfPages[0].list.H, pages: pages.length, svg: svgDocument(pages[0], scale, transparent) });
        continue;
      }
      for (const p of pages) {
        const svg = svgDocument(p, scale, transparent);
        if (f.id === 'svg') { files.push({ name: fname(p), data: utf8(svg), w: p.region.w * scale, h: p.region.h * scale, svg }); continue; }
        if (f.id === 'eps') {
          let list = await displayListFor(p, scale, transparent);
          const bg = p.canvas.fill.type === 'none' ? null : parseColor(p.canvas.fill.color);
          if (list.ops.some(op=>op.t==='image' || op.opacity<1 || op.fill?.a<1 || op.stroke?.a<1)) {
            const cv=await rasterize(svgDocument(p,scale*2,false),Math.ceil(list.W*2),Math.ceil(list.H*2),'#ffffff');
            list={...list,ops:[{t:'image',href:cv.toDataURL(),m:[1,0,0,1,0,0],x:0,y:0,w:list.W,h:list.H,par:'none',opacity:1,clips:[]}]};
          }
          files.push({ name: fname(p), data: await buildEPS({ list, bg }, { transparent }, `${App.doc.title} — ${p.canvas.name}`), w: list.W, h: list.H, svg });
          continue;
        }
        // raster
        const px = ppi / 72 * scale;
        const W = Math.max(1, Math.ceil(p.region.w * px)), H = Math.max(1, Math.ceil(p.region.h * px));
        if (W > 16000 || H > 16000 || W * H > 120e6) throw new Error(tr('export.pixelsTooLarge', { w: W, h: H }));
        const rsvg = svgDocument(p, px, transparent);
        const opaque = !transparent;
        const bg = opaque ? (p.canvas.fill.type === 'none' ? '#ffffff' : null) : null;
        const cv = await rasterize(rsvg, W, H, bg || (opaque && f.id === 'jpg' ? '#ffffff' : null));
        const dpi = Math.round(ppi);
        let data;
        if (f.id === 'png') data = await encodePNG(cv, dpi);
        else if (f.id === 'jpg') data = await encodeJPG(cv, o.quality, dpi);
        else {
          const img = cv.getContext('2d').getImageData(0, 0, W, H);
          if (f.id === 'gif') data = encodeGIF(img, transparent);
          else if (f.id === 'bmp') data = encodeBMP(img, dpi);
          else if (f.id === 'tiff') data = encodeTIFF(img, dpi, transparent);
          else if (f.id === 'psd') {
            const eligible=p.canvas.layers.filter(l=>l.visible && (o.includeNonPrinting || l.printable));
            const layers=[];
            for (let i=0;i<eligible.length;i++) {
              const c=M.clone(p.canvas);c.layers=c.layers.map(l=>({...l,visible:l.id===eligible[i].id}));
              if(i!==eligible.length-1){c.fill={type:'none',color:'#ffffff'};delete c.background;}
              c.grid.print=p.canvas.grid.print && (p.canvas.grid.front ? i===0 : i===eligible.length-1);
              const body=exportBody(c,{...o,onlyIds:p.onlyIds},`psd${i}-`);
              const layerSVG=svgDocument({...p,canvas:c,body},px,i!==eligible.length-1 || transparent);
              const lc=await rasterize(layerSVG,W,H);
              layers.push({name:eligible[i].name,img:lc.getContext('2d').getImageData(0,0,W,H)});
            }
            data=encodePSD(img,dpi,p.canvas.name,layers);
          }
        }
        files.push({ name: fname(p), data, w: W, h: H, svg: rsvg, raster: true });
      }
    }
    return uniqueNames(files);
  }
  function noteAnnots(page, scale) {
    const c = page.canvas, r = page.region, out = [];
    const find = canvasFind(c);
    c.layers.forEach(l => l.objects.forEach(o => {
      if (!o.notes || (page.onlyIds && !page.onlyIds.has(o.id))) return;
      const bb = M.bbox([o], find);
      out.push({ x: (bb.x + bb.w - r.x) * scale, y: (bb.y - r.y) * scale, text: o.notes, title: o.name || (o.text || '').split('\n')[0] || (o.type === 'line' ? 'Line' : o.shape) });
    }));
    return out;
  }

  function download(name, data, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: mime || 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* =================== the export sheet =================== */
  const OPT_KEY = Product.key('omniclone.export.v1');
  function loadOpts() {
    let o = {};
    try { o = JSON.parse(localStorage.getItem(OPT_KEY)) || {}; } catch (e) { /* ignore */ }
    if (o && o.format && !FORMATS.some(f => f.id === o.format)) delete o.format; // e.g. the old "Segmento document": now Salva con nome
    return Object.assign({ format: 'png', area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: 0.8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] }, o);
  }
  function saveOpts(o) { try { localStorage.setItem(OPT_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }

  function fileIcon(f, size = 34) {
    const tag = f.tag || f.label;
    if (f.native) {
      return `<svg viewBox="0 0 32 38" width="${size}" height="${size * 38 / 32}"><path d="M4 1.5h17l7 7v28H4z" fill="#fff" stroke="#9aa0a6"/><path d="M21 1.5v7h7" fill="none" stroke="#9aa0a6"/>` +
        `<g fill="${f.color}" stroke="${f.color}" stroke-width="1.6"><line x1="16" y1="21" x2="10" y2="15"/><line x1="16" y1="21" x2="22" y2="15"/><line x1="16" y1="21" x2="11" y2="28"/><line x1="16" y1="21" x2="22" y2="28"/><circle cx="16" cy="21" r="3.2"/><circle cx="10" cy="15" r="2"/><circle cx="22" cy="15" r="2"/><circle cx="11" cy="28" r="2"/><circle cx="22" cy="28" r="2"/></g></svg>`;
    }
    return `<svg viewBox="0 0 32 38" width="${size}" height="${size * 38 / 32}"><path d="M4 1.5h17l7 7v28H4z" fill="#fff" stroke="#9aa0a6"/><path d="M21 1.5v7h7" fill="none" stroke="#9aa0a6"/>` +
      (tag === 'Ps' ? `<rect x="8" y="12" width="16" height="15" rx="2" fill="${f.color}"/><text x="16" y="23.5" text-anchor="middle" font-family="-apple-system, Helvetica" font-size="9.5" font-weight="700" fill="#31a8ff">Ps</text>`
        : `<g fill="${f.color}" opacity=".85"><rect x="10" y="10" width="4" height="4"/><rect x="15" y="10" width="4" height="4" opacity=".6"/><rect x="10" y="15" width="4" height="4" opacity=".6"/><rect x="15" y="15" width="4" height="4"/></g>` +
          `<text x="16" y="31" text-anchor="middle" font-family="-apple-system, Helvetica" font-size="${tag.length > 3 ? 6 : 7}" font-weight="600" fill="${f.color}">${tag}</text>`) + '</svg>';
  }
  const kb = (n) => n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n / 1024).toFixed(1)} kB` : `${(n / 1048576).toFixed(1)} MB`;

  function open(initial = {}) {
    if ($('.export-back')) return;
    App.commitTextEdit && App.commitTextEdit();
    const o = Object.assign(loadOpts(), initial);
    if (o.area === 'selection' && !App.selection.length) o.area = 'document';
    let files = [], idx = 0, gen = 0, previewURL = null, busy = false;

    const back = document.createElement('div');
    back.className = 'modal-back export-back';
    back.innerHTML = `<div class="export-sheet" role="dialog" aria-label="${esc(tr('export.title'))}">
      <div class="ex-formats">${FORMATS.map(f => `<button class="ex-fmt" data-fmt="${f.id}" title="${esc(f.name)}">${fileIcon(f)}<span>${f.label}</span></button>`).join('')}</div>
      <div class="ex-main">
        <div class="ex-left"></div>
        <div class="ex-right">
          <div class="ex-name"></div>
          <div class="ex-meta"></div>
          <div class="ex-preview"><div class="ex-preview-inner"></div></div>
          <div class="ex-nav"><button class="ex-prev" title="${esc(tr('export.previous'))}">${I.chevronLeft}</button><span class="ex-count"></span><button class="ex-next" title="${esc(tr('export.next'))}">${I.chevronRight}</button></div>
        </div>
      </div>
      <div class="ex-foot"><button class="ex-help" title="${esc(tr('export.help'))}">?</button><span class="ex-error"></span><button class="push ex-cancel">${esc(tr('common.cancel'))}</button><button class="push primary ex-go">${esc(tr('export.go'))}</button></div>
    </div>`;
    document.body.appendChild(back);
    const sheet = $('.export-sheet', back);
    const left = $('.ex-left', back);

    const close = () => { if (previewURL) URL.revokeObjectURL(previewURL); back.remove(); removeEventListener('keydown', onKey, true); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Enter' && !e.target.closest('input[type="text"]')) { e.preventDefault(); e.stopPropagation(); doExport(); }
      else e.stopPropagation();
    };
    addEventListener('keydown', onKey, true);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });

    function renderLeft() {
      const f = fmtOf(o.format);
      if (f.native && o.area === 'canvasFull') o.area = 'canvas';   // a sheet is always the whole area
      const hasSel = App.selection.length > 0, x = (k) => esc(tr(k));
      const areaSel = `<select class="popup ex-area">
        <option value="document">${x('export.area.document')}</option>
        <option value="canvas">${x('export.area.canvas')}</option>
        ${f.native ? '' : `<option value="canvasFull">${x('export.area.canvasFull')}</option>`}
        <option value="selection" ${hasSel ? '' : 'disabled'}>${x('export.area.selection')}</option></select>`;
      let h = `<div class="ex-row"><span class="ex-label">${x('export.format')}</span>${f.native
        ? `<div class="ex-col"><span>${esc(f.name)}</span>
            <span class="hint">${x('export.graffleHint')}</span>
            <ul class="ex-warnings"></ul></div>`
        : `<span>${esc(f.name)}</span>`}</div>`;
      if (f.notes) h += `<div class="ex-row sub"><label class="check"><input type="checkbox" class="ex-notes"><span>${x('export.notes')}</span></label></div>`;
      if (f.transparent) h += `<div class="ex-row sub"><label class="check"><input type="checkbox" class="ex-transparent"><span>${x('export.transparent')}</span></label></div>`;
      h += `<div class="ex-row gap"><span class="ex-label">${x('export.areaLabel')}</span>${areaSel}</div>`;
      if (!f.native) {
        h += `<div class="ex-row"><label class="check"><input type="checkbox" class="ex-nonprint"><span>${x('export.nonPrinting')}</span></label></div>
          <div class="ex-row"><label class="check disabled"><input type="checkbox" disabled><span>${x('export.artboards')}</span></label></div>`;
      }
      if (f.raster) {
        h += `<div class="ex-row gap"><span class="ex-label">${x('export.resolution')}</span><input class="field ex-res" type="number" min="1" max="2400" step="1"><select class="popup ex-resunit"><option value="in">${x('export.ppi')}</option><option value="cm">${x('export.ppcm')}</option></select></div>`;
      }
      if (f.quality) {
        h += `<div class="ex-row gap"><span class="ex-label">${x('export.quality')}</span><div class="ex-col"><input type="range" class="ex-quality" min="0.1" max="1" step="0.1" list="ex-q-ticks"><datalist id="ex-q-ticks">${[.1, .2, .3, .4, .5, .6, .7, .8, .9, 1].map(v => `<option value="${v}">`).join('')}</datalist><div class="ex-q-labels"><span>${x('export.smaller')}</span><span>${x('export.best')}</span></div></div></div>`;
      }
      if (!f.native) {
        h += `<div class="ex-sizes-title">${x('export.sizes')}</div><div class="ex-sizes"><div class="ex-sizes-head"><span>${x('export.size')}</span><span>${x('export.suffix')}</span></div>${o.sizes.map((s, i) => `
          <div class="ex-size-row" data-i="${i}"><span class="num"><input type="number" class="ex-scale" min="1" max="2000" step="any" value="${s.scale}"><span class="unit">%</span><span class="stepper"><button data-step="10" tabindex="-1">▴</button><button data-step="-10" tabindex="-1">▾</button></span></span>
          <input class="field ex-suffix" type="text" placeholder="${x('export.none')}" value="${esc(s.suffix)}">
          ${o.sizes.length > 1 ? `<button class="push ex-del" title="${x('export.removeSize')}">−</button>` : ''}${i === o.sizes.length - 1 ? `<button class="push ex-add" title="${x('export.addSize')}">+</button>` : ''}</div>`).join('')}</div>`;
      }
      left.innerHTML = h;
      const set = (sel, prop, v) => { const el = $(sel, left); if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } };
      set('.ex-area', 'area', o.area); set('.ex-notes', 'notes', o.notes); set('.ex-transparent', 'transparent', o.transparent);
      set('.ex-nonprint', 'includeNonPrinting', o.includeNonPrinting); set('.ex-res', 'resolution', o.resolution); set('.ex-resunit', 'resUnit', o.resUnit);
      set('.ex-quality', 'quality', o.quality); set('.ex-pretty', 'pretty', o.pretty ? '1' : '0');
      $$('.ex-fmt', back).forEach(b => b.classList.toggle('on', b.dataset.fmt === o.format));
    }

    left.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList.contains('ex-res')) o.resolution = Math.max(1, Math.min(2400, parseFloat(t.value) || 72));
      else if (t.classList.contains('ex-quality')) o.quality = parseFloat(t.value);
      else if (t.classList.contains('ex-scale')) o.sizes[+t.closest('.ex-size-row').dataset.i].scale = Math.max(1, parseFloat(t.value) || 100);
      else if (t.classList.contains('ex-suffix')) o.sizes[+t.closest('.ex-size-row').dataset.i].suffix = t.value;
      else return;
      schedule();
    });
    left.addEventListener('change', (e) => {
      const t = e.target;
      if (t.classList.contains('ex-area')) o.area = t.value;
      else if (t.classList.contains('ex-notes')) o.notes = t.checked;
      else if (t.classList.contains('ex-transparent')) o.transparent = t.checked;
      else if (t.classList.contains('ex-nonprint')) o.includeNonPrinting = t.checked;
      else if (t.classList.contains('ex-resunit')) o.resUnit = t.value;
      else if (t.classList.contains('ex-pretty')) o.pretty = t.value === '1';
      else return;
      schedule();
    });
    left.addEventListener('click', (e) => {
      const st = e.target.closest('[data-step]');
      if (st) {
        const row = st.closest('.ex-size-row'), s = o.sizes[+row.dataset.i];
        s.scale = Math.max(1, Math.round((s.scale + +st.dataset.step) / 10) * 10 || 10);
        $('.ex-scale', row).value = s.scale; schedule(); return;
      }
      if (e.target.closest('.ex-add')) { const last = o.sizes[o.sizes.length - 1]; o.sizes.push({ scale: last.scale * 2, suffix: `@${Math.round(last.scale * 2 / 100)}x` }); renderLeft(); schedule(); return; }
      if (e.target.closest('.ex-del')) { o.sizes.splice(+e.target.closest('.ex-size-row').dataset.i, 1); renderLeft(); schedule(); }
    });
    $('.ex-formats', back).addEventListener('click', (e) => {
      const b = e.target.closest('.ex-fmt'); if (!b) return;
      o.format = b.dataset.fmt; idx = 0; renderLeft(); schedule(0);
    });
    $('.ex-prev', back).onclick = () => { if (idx > 0) { idx--; showPreview(); } };
    $('.ex-next', back).onclick = () => { if (idx < files.length - 1) { idx++; showPreview(); } };
    $('.ex-cancel', back).onclick = close;
    $('.ex-go', back).onclick = () => doExport();
    $('.ex-help', back).onclick = () => {
      const tip = $('.ex-error', back);
      tip.classList.remove('err');
      tip.textContent = tr('export.helpText');
    };

    let timer = 0, pending = false;   // pending: options changed, their files not yet being made
    function schedule(delay = 250) {
      saveOpts(o);
      clearTimeout(timer); pending = true;
      $('.ex-meta', back).textContent = tr('export.calculating');
      timer = setTimeout(run, delay);
    }
    async function run() {
      pending = false;
      const my = ++gen;
      busy = true;
      $('.ex-error', back).textContent = '';
      try {
        const out = await generate(o);
        if (my !== gen || pending) return;   // newer options are waiting: these files are already old
        files = out; idx = Math.min(idx, files.length - 1);
        showPreview();
      } catch (err) {
        if (my !== gen) return;
        files = [];
        $('.ex-meta', back).textContent = '';
        $('.ex-preview-inner', back).innerHTML = '';
        const e = $('.ex-error', back); e.classList.add('err'); e.textContent = err.message || String(err);
      } finally { if (my === gen) busy = false; }
    }
    function showPreview() {
      const f = fmtOf(o.format);
      const file = files[idx];
      if (!file) return;
      $('.ex-name', back).textContent = files.length > 1 && !f.native ? `${file.name}` : file.name;
      const dims = f.native ? '' : f.raster ? `${file.w} × ${file.h} px` : `${Math.round(file.w)} × ${Math.round(file.h)} pt`;
      $('.ex-meta', back).textContent = [dims && `${dims}`, `(${kb(file.data.length)})`, file.pages > 1 ? tr('export.pages', { n: file.pages }) : ''].filter(Boolean).join(' ');
      const box = $('.ex-preview-inner', back);
      if (previewURL) { URL.revokeObjectURL(previewURL); previewURL = null; }
      if (f.native) {
        if (file.preview) { previewURL = URL.createObjectURL(new Blob([file.preview], { type: 'image/jpeg' })); box.innerHTML = `<img alt="${esc(tr('export.preview'))}" src="${previewURL}">`; }
        else box.innerHTML = `<div class="ex-docicon">${fileIcon(f, 120)}</div>`;
        const ul = $('.ex-warnings', back);
        if (ul) ul.innerHTML = (file.warnings || []).map(w => `<li>${esc(w)}</li>`).join('');
      }
      else {
        const showsItself = ['png', 'jpg', 'gif', 'bmp', 'svg'].includes(f.id);
        previewURL = URL.createObjectURL(showsItself ? new Blob([file.data], { type: f.mime }) : new Blob([file.svg], { type: 'image/svg+xml' }));
        box.innerHTML = `<img alt="${esc(tr('export.preview'))}" src="${previewURL}" class="${(f.transparent && o.transparent) ? 'checker' : ''}">`;
      }
      $('.ex-count', back).textContent = files.length > 1 ? tr('export.nOfM', { i: idx + 1, n: files.length }) : '';
      $('.ex-prev', back).disabled = idx <= 0;
      $('.ex-next', back).disabled = idx >= files.length - 1;
      $('.ex-nav', back).classList.toggle('single', files.length < 2);
    }
    // Ask where to save: a save panel for one file, a folder for several.
    async function doExport() {
      if (pending) { clearTimeout(timer); await run(); }   // Export right after a change: make the files for it first
      if (busy) { await new Promise(r => { const t = setInterval(() => { if (!busy) { clearInterval(t); r(); } }, 50); }); }
      if (!files.length) return;
      const f = fmtOf(o.format);
      const seen = new Map();
      const unique = files.map(x => { const n = seen.get(x.name) || 0; seen.set(x.name, n + 1); return n ? Object.assign({}, x, { name: x.name.replace(/(\.[^.]+)$/, ` ${n + 1}$1`) }) : x; });
      const btn = $('.ex-go', back);
      btn.disabled = true;
      try {
        let done = false;
        if (window.native) {
          done = unique.length === 1
            ? !!(await native.exportFile({ name: unique[0].name, data: unique[0].data, filterName: f.name, ext: f.ext }))
            : !!(await native.exportFiles({ files: unique.map(x => ({ name: x.name, data: x.data })) }));
        } else if (unique.length === 1 && window.showSaveFilePicker) {
          const h = await window.showSaveFilePicker({ suggestedName: unique[0].name, types: [{ description: f.name, accept: { [f.mime]: ['.' + f.ext] } }] });
          const w = await h.createWritable(); await w.write(unique[0].data); await w.close();
          done = true;
        } else if (unique.length > 1 && window.showDirectoryPicker) {
          const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
          for (const x of unique) { const h = await dir.getFileHandle(x.name, { create: true }); const w = await h.createWritable(); await w.write(x.data); await w.close(); }
          done = true;
        } else {
          if (unique.length === 1) download(unique[0].name, unique[0].data, f.mime);
          else download(`${safe(App.doc.title)} (${f.label}).zip`, zip(unique), 'application/zip');
          done = true;
        }
        if (done) { close(); Shell.say(unique.length === 1 ? tr('export.done1', { name: unique[0].name }) : tr('export.doneN', { n: unique.length })); }
      } catch (err) {
        if (err.name !== 'AbortError') { const e = $('.ex-error', back); e.classList.add('err'); e.textContent = tr('export.failed', { message: err.message }); }
      } finally { if (btn.isConnected) btn.disabled = false; }
    }
    renderLeft();
    schedule(0);
    sheet.focus && sheet.focus();
  }

  // Thumbnail of an area for the .oc file: the whole area as in the PNG export, without grid or page breaks,
  // long side 1024 px, on the area's background.
  async function previewPNG(c) {
    if (window.Computed) await Computed.refresh({ canvases: [c] });
    if (window.MathTeX) await MathTeX.prepare({ canvases: [c] });
    const cc = { ...c, grid: { ...(c.grid || {}), print: false } };
    const page = { canvas: cc, body: exportBody(cc, { includeNonPrinting: false, preview: true }, 'pv-'), region: { x: 0, y: 0, w: c.width, h: c.height } };
    const k = 1024 / Math.max(c.width, c.height, 1);
    const W = Math.max(1, Math.round(c.width * k)), H = Math.max(1, Math.round(c.height * k));
    const cv = await rasterize(svgDocument(page, k, false), W, H, c.fill && c.fill.type !== 'none' ? null : '#ffffff');
    return blobBytes(cv, 'image/png');
  }
  window.Exporter = { open, generate, previewPNG, fileIcon, FORMATS, zip, encodeGIF, encodeTIFF, encodeBMP, encodePSD, buildPDF, parsePath };
})();
