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

/* Selezione estesa: oggetti simili e oggetti connessi.
 *
 * Tutti e due i comandi selezionano subito e aprono una barra in alto al centro (come la Copia multipla), che
 * affina la selezione partendo sempre dagli oggetti di partenza:
 *   - Oggetti simili: confronta gli attributi di stile (tipo, sagoma, riempimento, bordo, ombra, testo, linea…);
 *     ogni criterio si può ignorare, e la ricerca vale nel livello degli oggetti di partenza o in tutta l'area.
 *   - Oggetti connessi: segue le linee agganciate (ai magneti o al centro) per un numero di passi scelto con il
 *     cursore, fino all'intera catena; in tutte le direzioni, solo a monte (antenati) o solo a valle (discendenti).
 *     Una linea va dall'oggetto di partenza (from) a quello di arrivo (to).
 * La barra si chiude con Fine, Esc o quando la selezione cambia per altre vie. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const A = () => window.App, M = () => window.Model;

  /* ---------- criteri degli oggetti simili ---------- */
  const isLine = (o) => o.type === 'line';
  const none = (p) => !p || p.type === 'none';
  const CRITERIA = [
    { id: 'kind', label: 'sm.kind', title: 'sm.kindT', get: (o) => isLine(o) ? 'line' : o.image ? 'image' : o.isText ? 'text' : 'shape' },
    { id: 'shape', label: 'sm.shape', title: 'sm.shapeT', get: (o) => isLine(o) ? undefined : o.shape },
    { id: 'fill', label: 'sm.fill', title: 'sm.fillT', get: (o) => isLine(o) ? undefined : none(o.fill) ? 'none' : [o.fill.type, o.fill.color, ...(o.fill.type === 'solid' ? [] : o.fill.type === 'pattern' ? [o.fill.color2, ...Object.values(Patterns.of(o.fill))] : [o.fill.color2, o.fill.angle])].join('|') },
    { id: 'strokeColor', label: 'sm.strokeColor', get: (o) => none(o.stroke) ? 'none' : o.stroke.color },
    { id: 'strokeWidth', label: 'sm.strokeWidth', get: (o) => none(o.stroke) ? 'none' : +o.stroke.width },
    { id: 'strokeType', label: 'sm.strokeType', title: 'sm.strokeTypeT', get: (o) => none(o.stroke) ? 'none' : `${o.stroke.type}|${o.stroke.pattern || 'solid'}` },
    { id: 'shadow', label: 'sm.shadow', get: (o) => isLine(o) ? undefined : JSON.stringify([none(o.shadow) ? 'none' : o.shadow, none(o.innerShadow) ? 'none' : o.innerShadow]) },
    { id: 'font', label: 'sm.font', title: 'sm.fontT', get: (o) => o.font ? [o.font.family, o.font.size, !!o.font.bold, !!o.font.italic, !!o.font.underline, o.font.color].join('|') : undefined },
    { id: 'lineType', label: 'sm.lineType', title: 'sm.lineTypeT', get: (o) => isLine(o) ? o.lineType : undefined },
    { id: 'ends', label: 'sm.ends', get: (o) => isLine(o) ? `${o.tail || 'none'}|${o.head || 'none'}` : undefined },
    { id: 'size', label: 'sm.size', title: 'sm.sizeT', off: true, get: (o) => isLine(o) ? undefined : `${Math.round(o.w)}|${Math.round(o.h)}` },
  ];

  const S = {
    mode: null,          // 'similar' | 'connected'
    seeds: [],           // ids degli oggetti di partenza
    applied: null,       // l'ultima selezione impostata dalla barra
    similar: { on: Object.fromEntries(CRITERIA.map(c => [c.id, !c.off])), scope: 'layer' },
    connected: { dir: 'all', depth: 1, max: 1 },
  };

  /* ---------- calcolo ---------- */
  // Oggetti selezionabili uno per uno al livello attuale (fuori dai gruppi, o dentro il gruppo in modifica).
  function singles(objs) {
    const app = A(), c = app.canvas();
    return objs.filter(o => M().unitOf(c, o, app.focusGroup) === o.id);
  }
  function similarIds() {
    const app = A(), c = app.canvas();
    const seeds = S.seeds.map(id => app.find(id)).filter(Boolean);
    const refs = singles(seeds).length ? singles(seeds) : seeds;
    const layers = S.similar.scope === 'layer' ? new Set(refs.map(o => app.layerOf(o.id)?.id)) : null;
    const pool = c.layers.filter(l => l.visible && !l.locked && (!layers || layers.has(l.id))).flatMap(l => l.objects);
    const crit = CRITERIA.filter(k => S.similar.on[k.id]);
    const keys = refs.map(r => crit.map(k => [k, k.get(r)]).filter(([, v]) => v !== undefined));
    const match = (o) => keys.some(pairs => pairs.every(([k, v]) => k.get(o) === v));
    const out = singles(pool).filter(match).map(o => o.id);
    for (const r of refs) if (!out.includes(r.id)) out.unshift(r.id); // gli oggetti di partenza restano selezionati
    return out;
  }
  // Grafo delle connessioni dell'area: per ogni oggetto le linee che vi arrivano o ne partono.
  function graph() {
    const app = A(), all = app.allObjects(), ids = new Set(all.map(o => o.id));
    const lines = all.filter(o => isLine(o) && ((o.from && ids.has(o.from)) || (o.to && ids.has(o.to))));
    const out = new Map(), inn = new Map();
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const l of lines) { if (l.from && ids.has(l.from)) push(out, l.from, l); if (l.to && ids.has(l.to)) push(inn, l.to, l); }
    return { lines, out, inn, ids };
  }
  // Visita a ondate: depth passi (Infinity = tutta la catena). Restituisce oggetti raggiunti, linee e profondità massima.
  function walk(dir, depth) {
    const app = A(), G = graph();
    const seeds = S.seeds.map(id => app.find(id)).filter(Boolean);
    const nodes = new Set(), lines = new Set();
    for (const o of seeds) {
      if (isLine(o)) { lines.add(o.id); for (const e of [o.from, o.to]) if (e && G.ids.has(e)) nodes.add(e); }
      else nodes.add(o.id);
    }
    let frontier = [...nodes], level = 0;
    while (frontier.length && level < depth) {
      const next = [];
      for (const id of frontier) {
        const steps = [];
        if (dir !== 'up') for (const l of G.out.get(id) || []) steps.push([l, l.to]);
        if (dir !== 'down') for (const l of G.inn.get(id) || []) steps.push([l, l.from]);
        for (const [l, other] of steps) {
          lines.add(l.id);
          if (other && G.ids.has(other) && !nodes.has(other)) { nodes.add(other); next.push(other); }
        }
      }
      if (!next.length) break;
      frontier = next; level++;
    }
    // anche le linee che uniscono due oggetti già raggiunti (nella direzione scelta)
    for (const l of G.lines) if (nodes.has(l.from) && nodes.has(l.to)) lines.add(l.id);
    return { ids: [...nodes, ...lines], level };
  }
  // Quanti passi servono per arrivare in fondo alla catena (il massimo del cursore).
  const chainLength = (dir) => walk(dir, Infinity).level;

  function apply() {
    const app = A();
    const ids = S.mode === 'similar' ? similarIds() : walk(S.connected.dir, S.connected.depth >= S.connected.max ? Infinity : S.connected.depth).ids;
    S.applying = true;
    try { app.select(ids); } finally { S.applying = false; }
    S.applied = app.selection.slice().sort().join(',');
    app.render?.();
    update();
  }

  /* ---------- barra ---------- */
  function bar() {
    let el = $('#select-bar');
    if (el) return el;
    el = document.createElement('div'); el.id = 'select-bar'; el.className = 'grid-copy select-bar'; el.setAttribute('role', 'dialog'); el.hidden = true;
    window.CommandBar.slot().append(el);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.crit) { S.similar.on[t.dataset.crit] = t.checked; apply(); }
      if (t.dataset.scope !== undefined) { S.similar.scope = t.value; apply(); }
    });
    el.addEventListener('input', (e) => {
      if (e.target.dataset.depth !== undefined) { S.connected.depth = +e.target.value; apply(); }
    });
    el.addEventListener('click', (e) => {
      const d = e.target.closest('[data-dir]');
      if (d) setDir(d.dataset.dir);
      if (e.target.closest('[data-sel-done]')) close();
      if (e.target.closest('[data-sel-cancel]')) cancel();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter') close(); else cancel(); }
    });
    return el;
  }
  function setDir(dir) {
    S.connected.dir = dir;
    S.connected.max = Math.max(1, chainLength(dir));
    // antenati e discendenti arrivano fino in fondo; tutti i collegamenti partono dai vicini diretti
    S.connected.depth = dir === 'all' ? Math.min(S.connected.depth, S.connected.max) : S.connected.max;
    render(); apply();
  }
  function render() {
    const el = bar();
    if (S.mode === 'similar') {
      const app = A(), refs = S.seeds.map(id => app.find(id)).filter(Boolean);
      el.setAttribute('aria-label', tr('sm.similar'));
      el.innerHTML = `<b>${esc(tr('sm.similar'))}</b>
        <span class="sel-crit">${CRITERIA.map(k => {
          const usable = refs.some(r => k.get(r) !== undefined);
          return `<label title="${esc(tr(k.title || k.label))}"${usable ? '' : ' class="off"'}><input type="checkbox" data-crit="${k.id}" ${S.similar.on[k.id] ? 'checked' : ''} ${usable ? '' : 'disabled'}>${esc(tr(k.label))}</label>`;
        }).join('')}</span>
        <label>${esc(tr('sm.searchIn'))} <select class="popup" data-scope><option value="layer" ${S.similar.scope === 'layer' ? 'selected' : ''}>${esc(tr('sm.scopeLayer'))}</option><option value="area" ${S.similar.scope === 'area' ? 'selected' : ''}>${esc(tr('sm.scopeArea'))}</option></select></label>
        <span class="grid-count" data-sel-count></span>
        <span class="cb-foot"><button type="button" class="push" data-sel-cancel>${esc(tr('common.cancel'))}</button><button type="button" class="push primary" data-sel-done>${esc(tr('common.done'))}</button></span>`;
    } else {
      const c = S.connected;
      el.setAttribute('aria-label', tr('sm.connected'));
      el.innerHTML = `<b>${esc(tr('sm.connected'))}</b>
        <span class="seg sel-dir" role="group" aria-label="${esc(tr('sm.direction'))}">${['all', 'up', 'down'].map(v => [v, tr('sm.dir.' + v), tr('sm.dir.' + v + 'T')]).map(([v, l, t]) => `<button type="button" data-dir="${v}" title="${t}" aria-pressed="${c.dir === v}" class="${c.dir === v ? 'on' : ''}">${l}</button>`).join('')}</span>
        <label title="${esc(tr('sm.depthT'))}">${esc(tr('sm.depth'))} <input type="range" min="1" max="${c.max}" step="1" value="${Math.min(c.depth, c.max)}" data-depth ${c.max <= 1 ? 'disabled' : ''}><output data-depth-out></output></label>
        <span class="grid-count" data-sel-count></span>
        <span class="cb-foot"><button type="button" class="push" data-sel-cancel>${esc(tr('common.cancel'))}</button><button type="button" class="push primary" data-sel-done>${esc(tr('common.done'))}</button></span>`;
    }
    el.hidden = false;
    update();
    window.CommandBar.render();
  }
  function update() {
    const el = $('#select-bar'); if (!el || el.hidden) return;
    const n = A().selection.length;
    const cnt = $('[data-sel-count]', el); if (cnt) cnt.textContent = tr(n === 1 ? 'import.objects1' : 'import.objects', { n });
    const out = $('[data-depth-out]', el);
    if (out) { const c = S.connected; out.textContent = c.depth >= c.max ? tr('sm.depthAll', { n: c.max }) : String(c.depth); }
  }
  function close() {
    const el = $('#select-bar'); if (el) el.hidden = true;
    S.mode = null; S.seeds = []; S.applied = null;
    window.CommandBar?.render();
  }
  // Annulla (o Esc): torna la selezione di partenza.
  function cancel() {
    const app = A(), seeds = S.seeds.filter(id => app.find(id));
    close();
    app.select(seeds); app.render?.();
  }

  /* ---------- comandi ---------- */
  function start(mode, opts = {}) {
    const app = A(); if (!app || !app.selection.length) return;
    if (app.gridCopy) return; // prima si finisce la copia multipla
    window.PasteStyle?.close(); window.SaveShape?.close();
    S.mode = mode; S.seeds = app.selection.slice();
    if (mode === 'connected') {
      const dir = opts.dir || 'all';
      S.connected.dir = dir;
      S.connected.max = Math.max(1, chainLength(dir));
      S.connected.depth = dir === 'all' ? 1 : S.connected.max;
    }
    render(); apply();
  }

  function init() {
    const app = A(); if (!app || S.ready) return; S.ready = true;
    // la barra si chiude quando la selezione cambia per altre vie (clic, ⌘A, cancellazione…)
    app.on(() => {
      if (!S.mode || S.applying) return;
      if (app.selection.slice().sort().join(',') !== S.applied) close();
    });
    // un clic sul disegno chiude la barra (la selezione che ne segue è dell'utente)
    document.addEventListener('pointerdown', (e) => { if (S.mode && e.target.closest?.('#stage') && !e.target.closest('#select-bar')) close(); }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.mode && !e.target.closest?.('input, textarea, [contenteditable="true"]')) { e.preventDefault(); e.stopPropagation(); cancel(); }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init);

  window.SelectMore = {
    similar: () => start('similar'),
    connected: (dir = 'all') => start('connected', { dir }),
    ancestors: () => start('connected', { dir: 'up' }),
    descendants: () => start('connected', { dir: 'down' }),
    close, CRITERIA,
    refresh: () => { if (S.mode) render(); }, // after a language change
    get state() { return S; },
  };
})();
