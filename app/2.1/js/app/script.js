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

/* Segmento — Script complex objects: profile, types and attributes, rules, containment, time, theme.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  const A = () => window.App;
  Object.assign(App, {
    /* ----- Script complex objects: programmed by a domain profile (js/profile.js, docs/PROFILO_LINGUAGGIO.md) ----- */
    // The layout of a Script is the layout its profile extends (type), with kind 'script' and the profile itself:
    // { type, kind: 'script', profile: { id, version, source }, …the parameters of that layout }.
    isScript(h) { return !!(h && h.layout && h.layout.kind === 'script'); },
    // The result of reading the profile of a Script ({ ok, profile, errors, warnings }), or null while it is read.
    scriptProfile(h) { return this.isScript(h) && window.Profile ? Profile.cached(h.layout.profile.source) : null; },
    // A layout for a valid profile: the layout it extends, with the profile's parameters; the place is kept.
    scriptLayout(prev, res, source) {
      const P = res.profile, L = { ...Layout.defaultsFor(P.base), ...(P.extends === 'graph' ? { routing: 'straight' } : {}), ...P.layout, type: P.base, kind: 'script', profile: { id: P.id, version: P.version, source } };
      for (const k of ['order_by', 'rank_by', 'lane_by', 'place', 'timescale']) delete L[k]; // the profile's own rules stay in the profile
      if (prev && prev.origin && P.base !== 'swimlane') L.origin = prev.origin;
      if (prev && prev.theme && P.themes[prev.theme]) L.theme = prev.theme; // the theme chosen for this Script, while the profile has it
      return L;
    },
    // Gives a Script a new profile text (one undo step). A profile with errors is kept as written - the user's text -
    // but the Script keeps the layout of its last valid profile. Returns the result of reading it.
    async setScriptProfile(h, source) {
      if (!this.isScript(h) || h.locked) return null;
      source = String(source ?? '');
      const res = await Profile.check(source);
      this.checkpoint();
      const prev = h.layout;
      if (res.ok) {
        h.layout = this.scriptLayout(prev, res, source);
        if (h.layout.type === 'swimlane' && !h.objects.some(o => Layout.isHeader(o))) this.makeLanes(h);
        if (prev.type !== h.layout.type && prev.type !== 'orthogonal') Layout.clear(h);
        this.scriptRetype(h, res.profile);
      } else h.layout = { ...prev, profile: { ...prev.profile, source } };
      this.changed();
      return res;
    },
    // Multipart relations of a Script (phase 5 bis): a line typed with one becomes a branch of the multipart connection
    // of its source and type (made, half way, if there is none); two such connections from the same source merge.
    // The centre shows the label of the type.
    scriptMultipart(h, P) {
      const hubs = () => h.objects.filter(o => this.isHub(o));
      const drop = (id) => { const ly = h.layer; if (ly) ly.objects = ly.objects.filter(o => o.id !== id); };
      const sourceOf = (hub) => { const s = this.hubBranches(hub).find(l => l.branch === 'source'); return s && s.to; };
      // two connections of one type from one source: the second one's branches go to the first
      for (const hub of hubs()) {
        if (!hub.ptype || !h.objects.includes(hub)) continue;
        const twin = hubs().find(x => x !== hub && x.ptype === hub.ptype && sourceOf(x) && sourceOf(x) === sourceOf(hub) && h.objects.indexOf(x) < h.objects.indexOf(hub));
        if (!twin) continue;
        for (const l of this.hubBranches(hub)) { if (l.branch === 'source') { drop(l.id); continue; } l.from = twin.id; l.points[0] = M.center(twin); }
        drop(hub.id);
      }
      for (const l of h.objects.slice()) {
        if (l.type !== 'line' || !l.ptype || !P.edges[l.ptype] || !P.edges[l.ptype].multipart || this.isHub(this.find(l.from))) continue;
        const a = this.find(l.from), b = this.find(l.to); if (!a || !b) continue;
        let hub = hubs().find(x => x.ptype === l.ptype && sourceOf(x) === a.id);
        if (!hub) {
          const ca = M.center(a), cb = M.center(b);
          hub = this.makeHub((ca.x + cb.x) / 2, (ca.y + cb.y) / 2); hub.group = h.id; hub.ptype = l.ptype; hub.pattrs = { ...(l.pattrs || Profile.defaults(P.edges[l.ptype])) };
          this.addObject(hub, h);
          this.addObject(this.makeBranch(hub, a, null, true), h);
        }
        l.from = hub.id; delete l.fromMagnet; l.points = [M.center(hub), ...l.points.slice(1)]; delete l.ptype; delete l.pattrs; delete l._ptext; l.text = '';
      }
      for (const hub of hubs()) {
        const E = hub.ptype && P.edges[hub.ptype]; if (!E) continue;
        const want = E.label ? Profile.render(E.label, hub.pattrs || {}) : '';
        if ((hub.text || '') !== want) { hub.text = want; this.fitHub(hub); }
      }
    },
    // Parts whose type the profile does not have (or, for a relation, does not allow between its two ends) lose it
    // with its attributes: after a new profile, or parts pasted from another Script. A relation left without a type
    // then gets the one the profile allows between its ends (scriptEnforce). only: the parts to look at (all if absent).
    scriptRetype(h, P, only = null) {
      const parts = h.objects.filter(o => !o.layoutLane && !(window.Layout && Layout.isHeader(o)) && (!only || only.has(o.id)));
      const drop = (o) => { delete o.ptype; delete o.pattrs; delete o.pown; delete o._plook; delete o._ptext; delete o._pmark; };
      let n = 0;
      for (const o of parts) if (o.type !== 'line' && !this.isHub(o) && o.ptype && !(P.nodes[o.ptype] && !P.nodes[o.ptype].abstract)) { drop(o); n++; }
      for (const o of parts) if (this.isHub(o) && o.ptype) { const E = P.edges[o.ptype], [a, b] = this.relEnds(o); if (!E || !E.multipart || (a && !E.from.includes(a.ptype)) || (b && !E.to.includes(b.ptype))) { drop(o); o.text = ''; this.fitHub(o); n++; } }
      for (const l of parts) {
        if (l.type !== 'line' || !l.ptype) continue;
        const E = P.edges[l.ptype], a = l.from && this.find(l.from), b = l.to && this.find(l.to);
        const ok = E && (!a || E.from.includes(a.ptype)) && (!b || E.to.includes(b.ptype)); // an end without a type (or a type gone) does not fit either
        if (!ok) { drop(l); n++; }
      }
      return n;
    },
    // The valid profile of a Script, or null (none read yet, or its text has errors: types are then left alone).
    scriptP(h) { const r = this.scriptProfile(h); return r && r.ok ? r.profile : null; },
    // The Script a shape or a line is part of, or null.
    scriptOf(o) { const g = o && this.diagramOf(o), h = g && this.host(g.id); return this.isScript(h) ? h : null; },
    // Keeps the objects of a Script in step with its profile (phase 1): texts and labels come from their templates -
    // a template that is one attribute ("{name}") takes back what the user types in the shape - and a line drawn
    // between two typed nodes gets the first relation type the profile allows between them.
    scriptEnforce(h) {
      const src = h.layout.profile.source;
      if (!Profile.cached(src)) { // read in the background, then once more
        if (!window.YAML || !this._profileReading) { this._profileReading = true; Profile.check(src).then(() => { this._profileReading = false; this.runLayerLayouts(); this.render(); window.ModernUI?.refresh?.(); }, () => { this._profileReading = false; }); }
        return;
      }
      const P = this.scriptP(h); if (!P) return;
      const sync = (o, T, tpl) => {
        if (!tpl) return;
        const want = Profile.render(tpl, o.pattrs || {});
        if ((o.text || '') === want) return;
        const sole = o.type !== 'line' && Profile.soleAttribute(tpl), a = sole && T.attributes[sole];
        if (a && a.type === 'text' && o._ptext !== undefined && o._ptext !== o.text) { // the user typed in the shape
          const v = Profile.fit(a, String(o.text || '').trim()); o.pattrs = { ...(o.pattrs || {}) };
          if (v === undefined) delete o.pattrs[sole]; else o.pattrs[sole] = v;
          o.text = Profile.render(tpl, o.pattrs);
        } else o.text = want;
        o._ptext = o.text;
      };
      for (const o of h.objects) {
        if (o.type === 'line' || !o.ptype || !P.nodes[o.ptype]) continue;
        const T = P.nodes[o.ptype];
        if (o._ptext === undefined) o._ptext = o.text || '';
        sync(o, T, T.text);
      }
      for (const l of h.objects) {
        if (l.type !== 'line' || this.isHub(this.find(l.from))) continue;
        const a = this.find(l.from), b = this.find(l.to);
        if (!l.ptype && a && b && a.ptype && b.ptype && P.nodes[a.ptype] && P.nodes[b.ptype]) {
          const t = Profile.edgesFor(P, a.ptype, b.ptype)[0];
          if (t) { l.ptype = t; l.pattrs = Profile.defaults(P.edges[t]); }
        }
        const E = l.ptype && P.edges[l.ptype];
        if (E) sync(l, E, E.label);
      }
      this.scriptMultipart(h, P);
      // the theme (phase 3): the style of every typed part, except what the user changed by hand
      for (const o of h.objects) if (o.ptype && !this.isHub(o) && (o.type === 'line' ? P.edges[o.ptype] : P.nodes[o.ptype])) this.scriptStyle(h, P, o);
      // the branches of a typed multipart centre: the look of its relation type (the source branch without heads)
      for (const hub of h.objects) {
        if (!this.isHub(hub) || !hub.ptype || !P.edges[hub.ptype]) continue;
        for (const l of this.hubBranches(hub)) {
          l.ptype = hub.ptype; l.pattrs = hub.pattrs || {};
          try { this.scriptStyle(h, P, l); } finally { delete l.ptype; delete l.pattrs; }
          if (l.branch === 'source') { l.head = 'none'; l.tail = 'none'; }
          l.text = ''; // the label is on the centre
        }
      }
      // containment and placement from the data (phase 5)
      this.scriptContain(h, P);
      this.scriptPlace(h, P);
      // the layout (phase 4): what the relation types and the theme tell the inherited layout
      const theme = this.scriptTheme(h, P);
      for (const l of h.objects) {
        if (l.type !== 'line') continue;
        const E = l.ptype && P.edges[l.ptype], a = this.find(l.from), b = this.find(l.to);
        if (E && E.role !== 'tree') l.layoutRole = E.role === 'ignore' ? 'ignore' : 'cross'; else delete l.layoutRole;
        const side = (n, port) => port && n && P.nodes[n.ptype] ? Profile.portSides(P, theme, n.ptype)[port] : undefined;
        const sides = E ? { from: side(a, E.ports.from), to: side(b, E.ports.to) } : {};
        if (sides.from || sides.to) l.layoutSides = Object.fromEntries(Object.entries(sides).filter(([, v]) => v)); else delete l.layoutSides;
        const join = E && Profile.look(P, theme, 'edge', l.ptype, l.pattrs || {}).join;
        if (join && l.to) l.layoutJoin = l.to + '|' + l.ptype; else delete l.layoutJoin;
      }
      // the rules (phase 2): nothing is changed, the parts in fault are marked and the Script lists them
      const graph = this.scriptGraph(h), list = Profile.problems(P, graph);
      if (P.check) list.push(...this.scriptCheck(h, P, graph));
      (this._scriptProblems = this._scriptProblems || new Map()).set(h.id, list);
      const mark = new Map();
      for (const pr of list) for (const id of pr.ids) if (mark.get(id) !== 'error') mark.set(id, pr.severity);
      for (const o of h.objects) { const m = mark.get(o.id); if (m) o._pmark = m; else delete o._pmark; }
    },
    /* ----- phase 7: the rules in Lua of a profile (check:) -----
       They run in the engine of the Computed shapes, in the background: the problems of the last run are shown until the
       next one ends, and a run happens only when the profile or the graph changed. */
    scriptCheck(h, P, graph) {
      const cache = this._luaChecks || (this._luaChecks = new Map());
      const sig = (window.Computed ? Computed.hashText(P.check + '\u0000' + JSON.stringify(graph) + '\u0000' + I18n.lang) : '');
      let c = cache.get(h.id);
      if (!c || c.sig !== sig) {
        if (!c || c.pending !== sig) {
          c = { ...(c || { problems: [] }), pending: sig }; cache.set(h.id, c);
          const lua = { nodes: graph.nodes.map(n => ({ id: n.id, type: n.ptype, attrs: n.pattrs || {}, parent: n.parent })),
            edges: graph.edges.map(e => ({ id: e.id, type: e.ptype, attrs: e.pattrs || {}, from: e.from, to: e.to })), lang: I18n.lang };
          Computed.checkProfile(P.check, lua).then((r) => {
            const now = cache.get(h.id); if (!now || now.pending !== sig) return; // a newer run is on its way
            const line = (m) => String(m).replace(/^script:(\d+):\s*/, (_, n) => tr('profile.lua.line', { line: P.checkLine + +n - 1 }) + ' ');
            const problems = r.error ? [{ code: 'lua', severity: 'error', ids: [], message: tr('profile.lua.failed', { msg: line(r.error) }) }]
              : r.problems.map(p => ({ code: 'lua', severity: p.severity, ids: p.ids.filter(id => this.find(id)), message: p.message }));
            cache.set(h.id, { sig, problems });
            this.runLayerLayouts(); this.render(); window.ModernUI?.refresh?.();
          });
        }
        return c.problems || [];
      }
      return c.problems;
    },
    /* ----- phase 5: containment and placement from the data ----- */
    // Nodes whose type is a `container` hold the nodes drawn inside them (pparent, saved): a node dropped inside one
    // becomes its child, a container moved takes its children along, grows around them and stays behind them. Only in
    // the orthogonal style, where the user places the nodes; the router lets lines cross a container's outline.
    scriptContain(h, P) {
      const nodes = h.objects.filter(o => o.type !== 'line' && !o.layoutLane && !(window.Layout && Layout.isHeader(o)));
      const isBox = (o) => !!(o.ptype && P.nodes[o.ptype] && P.nodes[o.ptype].container);
      const boxes = h.layout.type === 'orthogonal' ? nodes.filter(isBox) : [];
      if (!boxes.length) { for (const o of nodes) { delete o.pparent; delete o.layoutBox; delete o._ppos; delete o._pbox; } return; }
      const byId = new Map(nodes.map(o => [o.id, o]));
      const kids = (b) => nodes.filter(o => o.pparent === b.id);
      const below = (b, out = []) => { for (const k of kids(b)) { out.push(k); if (isBox(k)) below(k, out); } return out; };
      // 1. a container moved (not resized): its children that did not move go with it
      for (const b of boxes) {
        const last = b._pbox; if (!last || (last.x === b.x && last.y === b.y) || last.w !== b.w || last.h !== b.h) continue;
        const dx = b.x - last.x, dy = b.y - last.y;
        for (const d of below(b)) if (d._ppos && d._ppos.x === d.x && d._ppos.y === d.y) { d.x += dx; d.y += dy; d._ppos = { x: d.x, y: d.y }; }
      }
      // 2. the parent: the current one while the centre is inside it, else the smallest container around the centre
      const inBox = (o, b) => { const c = M.center(o); return c.x > b.x && c.x < b.x + b.w && c.y > b.y && c.y < b.y + b.h; };
      for (const o of nodes) {
        let p = o.pparent && byId.get(o.pparent);
        if (p && isBox(p) && inBox(o, p) && p.w * p.h > o.w * o.h) continue;
        const banned = new Set([o.id, ...(isBox(o) ? below(o).map(d => d.id) : [])]);
        p = boxes.filter(b => !banned.has(b.id) && inBox(o, b) && b.w * b.h > o.w * o.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
        if (p) o.pparent = p.id; else delete o.pparent;
      }
      // 3. containers grow around their children, the innermost first (a title row on top)
      const depth = (o) => { let d = 0, p = o; while (p && p.pparent && d < 50) { p = byId.get(p.pparent); d++; } return d; };
      for (const b of boxes.slice().sort((a, c) => depth(c) - depth(a))) {
        const ks = kids(b); if (!ks.length) continue;
        const pad = 20, top = Math.max(28, (+b.font?.size || 12) * 1.2 + 14), bb = M.bbox(ks, () => null);
        const x0 = Math.min(b.x, bb.x - pad), y0 = Math.min(b.y, bb.y - top), x1 = Math.max(b.x + b.w, bb.x + bb.w + pad), y1 = Math.max(b.y + b.h, bb.y + bb.h + pad);
        b.x = x0; b.y = y0; b.w = x1 - x0; b.h = y1 - y0;
      }
      // 4. a container's name on top, the container behind what it holds, and memory for the next time
      for (const b of boxes) { b.layoutBox = true; if (kids(b).length) b.vAlign = 'top'; }
      for (const o of nodes) if (!isBox(o)) delete o.layoutBox;
      const layer = this.layerOf(boxes[0].id);
      if (layer) for (const b of boxes.slice().sort((a, c) => depth(c) - depth(a))) {
        const list = layer.objects, i = list.indexOf(b), first = Math.min(...below(b).map(d => list.indexOf(d)).filter(k => k >= 0));
        if (i > first) { list.splice(i, 1); list.splice(first, 0, b); }
      }
      for (const o of nodes) { o._ppos = { x: o.x, y: o.y }; if (isBox(o)) o._pbox = { x: o.x, y: o.y, w: o.w, h: o.h }; }
    },
    // Days since 1970-01-01 of a date "yyyy-mm-dd" (NaN if not one), and back.
    dayOf(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : NaN; },
    dateOf(d) { return new Date(d * 864e5).toISOString().slice(0, 10); },
    unitDays: (u) => u === 'week' ? 7 : u === 'month' ? 30 : 1,
    // The profile's own placement rules, before the layout: order_by (order among siblings), rank_by (same value, same
    // level), lane_by (the lane is the attribute: its value is the lane's name) and place (along the time: start and
    // length from dates and durations, with `scale` pt per `unit`).
    scriptPlace(h, P) {
      const L = P.layout || {}, nodes = h.objects.filter(o => o.type !== 'line' && o.ptype && P.nodes[o.ptype]);
      const val = (o, k) => (o.pattrs || {})[k];
      if (L.order_by) {
        const cmp = (a, b) => { const x = val(a, L.order_by), y = val(b, L.order_by); return x === y ? 0 : x === undefined ? 1 : y === undefined ? -1 : (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))); };
        nodes.slice().sort((a, b) => cmp(a, b) || (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0)).forEach((o, i) => { o.layoutOrder = i; });
      }
      for (const o of nodes) { const v = L.rank_by && val(o, L.rank_by); if (v !== undefined && v !== null && v !== '' && L.rank_by) o.layoutRankKey = String(v); else delete o.layoutRankKey; }
      if (h.layout.type !== 'swimlane') return;
      // a node the user just dragged: the layout finds its new lane and place, then they go back into the attributes
      const moved = (o) => !!o.layoutAt && (Math.abs(o.x - o.layoutAt.x) > .01 || Math.abs(o.y - o.layoutAt.y) > .01);
      if (L.lane_by) {
        const lanes = () => h.objects.filter(o => o.layoutLane === 'lane');
        for (const o of nodes) {
          const v = val(o, L.lane_by); if (v === undefined || v === null || v === '' || moved(o)) continue;
          let lane = lanes().find(l => String(l.text || '').trim() === String(v));
          if (!lane) { lane = this.laneHeader(String(v), lanes()[0]); lane.layoutOrder = Math.max(-1, ...lanes().map(l => l.layoutOrder ?? 0)) + 1; this.addObject(lane, h); }
          if (o.layoutLaneId !== lane.id) { o.layoutLaneId = lane.id; if (o.layoutPos) o.layoutAt = { x: o.x, y: o.y }; }
          o._plane = lane.id;
        }
      }
      const pl = L.place; if (!pl) return;
      const unit = this.unitDays(pl.unit), scale = +pl.scale || 24, per = scale / unit; // pt per day
      const starts = nodes.map(o => this.dayOf(val(o, pl.along))).filter(Number.isFinite);
      if (!starts.length) return;
      const t0 = Math.min(h.layout.timeOrigin ?? Infinity, ...starts); h.layout.timeOrigin = t0;
      const pad = Math.max(0, +h.layout.pad || 0), vert = h.layout.orient !== 'horizontal';
      for (const o of nodes) {
        const d = this.dayOf(val(o, pl.along)); if (!Number.isFinite(d) || moved(o)) continue;
        // a bar stretched by hand: its new length is the duration
        if (pl.length && o._pplace && Math.abs((vert ? o.h : o.w) - o._pplace.len) > .5 && P.nodes[o.ptype].attributes[pl.length]) {
          const x = Profile.fit(P.nodes[o.ptype].attributes[pl.length], Math.max(0, Math.round((vert ? o.h : o.w) / per / unit * 100) / 100));
          if (x !== undefined) o.pattrs = { ...(o.pattrs || {}), [pl.length]: x };
        }
        const len = pl.length ? +val(o, pl.length) : NaN;
        if (Number.isFinite(len) && len > 0) { const L2 = Math.max(4, Math.round(len * unit * per)); if (vert) o.h = L2; else o.w = L2; }
        o.layoutPos = { u: o.layoutPos?.u ?? pad, v: Math.round(pad + (d - t0) * per) };
        o.layoutAt = { x: o.x, y: o.y }; // not moved by hand: the layout keeps layoutPos
        o._pplace = { v: o.layoutPos.v, len: vert ? o.h : o.w };
      }
    },
    // After the layout: what the user did by hand goes back into the attributes (a node dragged to another lane, a bar
    // moved or stretched along the time), and the time ruler of the Gantt.
    scriptReadBack(h) {
      const P = this.scriptP(h); if (!P) return;
      const L = P.layout || {}, nodes = h.objects.filter(o => o.type !== 'line' && o.ptype && P.nodes[o.ptype]);
      let changed = false;
      const set = (o, k, v) => { const T = P.nodes[o.ptype], a = T.attributes[k]; if (!a) return; const x = Profile.fit(a, v); if (x === undefined || JSON.stringify(x) === JSON.stringify((o.pattrs || {})[k])) return; o.pattrs = { ...(o.pattrs || {}), [k]: x }; changed = true; };
      if (h.layout.type === 'swimlane' && L.lane_by) for (const o of nodes) {
        if (!o._plane || o.layoutLaneId === o._plane) continue;
        const lane = this.find(o.layoutLaneId); if (lane) set(o, L.lane_by, String(lane.text || '').trim()); o._plane = o.layoutLaneId;
      }
      const pl = h.layout.type === 'swimlane' && L.place; delete h.layout.time;
      if (!pl || !Number.isFinite(h.layout.timeOrigin)) { if (changed) this.scriptEnforce(h); return; }
      const unit = this.unitDays(pl.unit), per = (+pl.scale || 24) / unit, pad = Math.max(0, +h.layout.pad || 0), vert = h.layout.orient !== 'horizontal';
      for (const o of nodes) {
        const was = o._pplace; if (!was || !o.layoutPos) continue;
        if (o.layoutPos.v !== was.v) set(o, pl.along, this.dateOf(h.layout.timeOrigin + Math.round((o.layoutPos.v - pad) / per)));
        const len = vert ? o.h : o.w;
        if (pl.length && Math.abs(len - was.len) > .5) set(o, pl.length, Math.max(0, Math.round(len / per / unit * 100) / 100));
      }
      // the ruler: where the time origin is on the page, from any placed node
      const ref = nodes.find(o => Number.isFinite(this.dayOf((o.pattrs || {})[pl.along])) && o.layoutPos);
      if (ref && !vert) h.layout.time = { t0: h.layout.timeOrigin, x0: ref.x - (this.dayOf(ref.pattrs[pl.along]) - h.layout.timeOrigin) * per, per, unit: (L.timescale && L.timescale.unit) || pl.unit || 'day', header: !(L.timescale && L.timescale.header === false) && !!L.timescale };
      if (changed) { this.scriptEnforce(h); this.scriptPlace(h, P); Layout.apply(h); }
    },
    // The theme of a Script: the one chosen for it, else `default`, else the first one ('' without themes).
    scriptTheme(h, P = this.scriptP(h)) {
      if (!P) return ''; const names = Object.keys(P.themes || {});
      return h.layout.theme && P.themes[h.layout.theme] ? h.layout.theme : P.themes.default ? 'default' : names[0] || '';
    },
    setScriptTheme(h, name) {
      const P = this.isScript(h) && this.scriptP(h); if (!P || h.locked || !P.themes[name] || this.scriptTheme(h, P) === name) return;
      this.edit(() => { h.layout.theme = name; });
    },
    // A style key of the theme language read from or written on an object (§8 of docs/PROFILO_LINGUAGGIO.md).
    styleGet(o, k) {
      if (k === 'fill') return !o.fill || o.fill.type === 'none' ? 'none' : o.fill.color;
      if (k === 'stroke') return o.stroke?.color; if (k === 'width') return o.stroke?.width; if (k === 'pattern') return o.stroke?.pattern;
      if (k.startsWith('font.')) return o.font?.[k.slice(5)];
      return o[k];
    },
    styleSet(o, k, v) {
      if (k === 'fill') o.fill = v === 'none' ? { ...(o.fill || {}), type: 'none' } : { ...(o.fill || {}), type: !o.fill || o.fill.type === 'none' ? 'solid' : o.fill.type, color: v };
      else if (k === 'stroke') o.stroke = { ...(o.stroke || {}), color: v };
      else if (k === 'width') o.stroke = { ...(o.stroke || {}), width: v };
      else if (k === 'pattern') o.stroke = { ...(o.stroke || {}), pattern: v };
      else if (k.startsWith('font.')) o.font = { ...(o.font || {}), [k.slice(5)]: v };
      else o[k] = v;
    },
    // A colour of a theme: "#rgb", "#rrggbb", or a role of the document's style (fill, stroke, text, series.N).
    themeColor(v) {
      if (typeof v !== 'string') return v;
      if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map(c => c + c).join('').toLowerCase();
      if (v === 'fill') { const f = this.styles.shape.fill; return f && f.type !== 'none' ? f.color : '#ffffff'; }
      if (v === 'stroke') return this.styles.shape.stroke?.color || '#000000';
      if (v === 'text') return this.styles.shape.font?.color || '#000000';
      const m = /^series\.(\d+)$/.exec(v);
      if (m) { const S = window.Computed && Computed.series ? Computed.series() : ['#007aff']; return S[(+m[1] - 1) % S.length]; }
      return v;
    },
    // The theme's style on one part of a Script. Only the keys some theme of the profile sets are kept in line; one the
    // user changed by hand (it differs from what the theme last wrote, kept in _plook) is theirs (pown) until they ask
    // for the theme's style again.
    scriptStyle(h, P, o) {
      const kind = o.type === 'line' ? 'edge' : 'node';
      const keys = Profile.themedKeys(P, kind); if (!keys.size && !(kind === 'edge' && P.edges[o.ptype]?.ports && Object.keys(P.edges[o.ptype].ports).length)) return;
      const lk = Profile.look(P, this.scriptTheme(h, P), kind, o.ptype, o.pattrs || {});
      const base = kind === 'edge' ? M.defaultLineStyle() : M.defaultShapeStyle();
      const want = {};
      // compartments or a Computed shape (§8): the node is drawn by a script, unless the user chose its shape by hand
      const drawn = kind === 'node' && !(o.pown || []).includes('shape') && (lk.shape === 'compartments' || lk.shape === 'computed' || (lk.computed && lk.shape === undefined) || Array.isArray(lk.compartments) && lk.shape === undefined);
      if (kind === 'node') this.scriptDrawn(o, drawn ? lk : null);
      for (const k of keys) {
        let v = k.startsWith('font.') ? lk.font?.[k.slice(5)] : lk[k];
        if (k === 'shape' && drawn) continue;
        if (k === 'shape' && v !== undefined && !M.SHAPE_NAMES.includes(v)) v = undefined;
        if (k === 'size' || k === 'computed' || k === 'compartments' || k === 'join') continue;
        if (v === undefined) v = k === 'shape' ? 'Rectangle' : this.styleGet(base, k);
        if (['fill', 'stroke', 'font.color'].includes(k)) v = this.themeColor(v);
        if (v !== undefined) want[k] = v;
      }
      if (kind === 'edge') { // the magnets of the theme's ports, where the layout leaves the ends to the magnets
        const E = P.edges[o.ptype], base = h.layout.type, theme = this.scriptTheme(h, P);
        if (E.ports && (E.ports.from || E.ports.to) && !['orthogonal', 'swimlane'].includes(base)) {
          const SIDE = { top: 0, right: 1, bottom: 2, left: 3 };
          const idx = (n, port) => { if (!port || !n || !P.nodes[n.ptype]) return undefined; const s = Profile.portSides(P, theme, n.ptype)[port];
            const four = n.shape === 'Computed' ? n.computed?.preset === 'compartments' : M.MAGNET_SETS && (n.magnets == null || String(n.magnets) === '4'); return s && four ? SIDE[s] : undefined; };
          const f = idx(this.find(o.from), E.ports.from), t = idx(this.find(o.to), E.ports.to);
          if (f !== undefined) want.fromMagnet = f; if (t !== undefined) want.toMagnet = t;
        }
      }
      // Source branches have no arrows by design. Do not record that as a manual override.
      if (o.branch === 'source') { want.head = 'none'; want.tail = 'none'; }
      const own = new Set(o.pown || []), last = o._plook || {};
      for (const [k, v] of Object.entries(want)) {
        if (own.has(k)) continue;
        const cur = this.styleGet(o, k);
        if (k in last && JSON.stringify(cur) !== JSON.stringify(last[k])) { own.add(k); continue; } // changed by hand
        if (JSON.stringify(cur) !== JSON.stringify(v)) this.styleSet(o, k, v);
      }
      if (own.size) o.pown = [...own].sort(); else delete o.pown;
      o._plook = Object.fromEntries(Object.keys(want).filter(k => !own.has(k)).map(k => [k, this.styleGet(o, k)]));
    },
    // A node of a Script drawn by a script of its theme: compartments (lines from its attributes) or a Computed shape
    // that gets the attributes as props.attrs. lk null: a node the theme no longer draws so goes back to a plain shape.
    scriptDrawn(o, lk) {
      const C = window.Computed;
      if (!lk) { if (o.shape === 'Computed' && o.computed && o.ptype) { delete o.computed; o.shape = 'Rectangle'; } return; }
      if (!C) return;
      const at = o.pattrs || {};
      let comp;
      if (Array.isArray(lk.compartments) || lk.shape === 'compartments') {
        const sections = (lk.compartments || ['{name}']).map((c, i) => {
          if (typeof c === 'string') return { lines: [{ t: Profile.render(c, at), b: i === 0, c: true }] };
          if (c && c.list) return { lines: (Array.isArray(at[c.list]) ? at[c.list] : []).map(row => ({ t: Profile.render(c.row || '', row || {}), b: false, c: false })) };
          if (c && c.text) return { lines: Profile.render(c.text, at).split('\n').filter(x => x.trim()).map(t => ({ t, b: false, c: !!c.center })) };
          return { lines: [] };
        });
        comp = { api: C.API, preset: 'compartments', presetVersion: 1, props: { sections, radius: lk.radius || 0 }, data: { columns: [], rows: [] } };
        // the size the lines need, as the script lays them out (8 pt sides, 4 pt above and below, 1.2 lines)
        const f = { family: o.font?.family || 'Helvetica', size: +o.font?.size || 12 }, lh = f.size * 1.2;
        let w = 0, hh = 0;
        for (const s of sections) { hh += 8 + (s.lines.length ? s.lines.length * lh : lh / 2); for (const l of s.lines) w = Math.max(w, R.measureText(l.t, { ...f, bold: l.b }).width + 16); }
        o.w = Math.max(Math.ceil(w / 10) * 10, lk.size?.w || 0, 80); o.h = Math.max(Math.ceil(hh), lk.size?.h || 0);
      } else {
        const c = lk.computed || {};
        comp = { api: C.API, ...(c.source ? { source: c.source } : { preset: c.preset, presetVersion: 1 }), props: { ...(c.props || {}), attrs: at }, data: o.computed?.data || { columns: [], rows: [] } };
      }
      if (o.shape !== 'Computed' || JSON.stringify(o.computed) !== JSON.stringify(comp)) { o.shape = 'Computed'; o.computed = comp; }
    },
    // The theme's style again on parts of a Script (all of them without ids): what the user changed by hand goes.
    scriptRestyle(h, ids) {
      const os = h.objects.filter(o => o.pown && (!ids || ids.includes(o.id)) && !this.isLocked(o)); if (!os.length) return;
      this.edit(() => { for (const o of os) { delete o.pown; delete o._plook; } });
    },
    // The nodes and relations of a Script as the rules see them (lane headers and free texts are not part of it).
    scriptGraph(h) {
      const nodes = [], edges = [], hubs = new Set(h.objects.filter(o => this.isHub(o)).map(o => o.id));
      for (const o of h.objects) {
        if (hubs.has(o.id)) { // its branches: from the source to each target, with the type and attributes of the centre
          if (!o.ptype) continue;
          const bs = this.hubBranches(o), s = bs.find(l => l.branch === 'source');
          for (const l of bs) if (l.branch !== 'source') edges.push({ id: l.id, ptype: o.ptype, pattrs: o.pattrs || {}, from: s ? s.to || null : null, to: l.to || null });
          continue;
        }
        if (o.type === 'line' && hubs.has(o.from)) continue;
        if (o.type === 'line') edges.push({ id: o.id, ptype: o.ptype || null, pattrs: o.pattrs || {}, from: o.from || null, to: o.to || null });
        else if (!o.isText && !o.layoutLane && !(window.Layout && Layout.isHeader(o))) nodes.push({ id: o.id, ptype: o.ptype || null, pattrs: o.pattrs || {}, parent: o.pparent || null });
      }
      return { nodes, edges };
    },
    // The problems of a Script ([] when its profile cannot be read), and those of one of its parts.
    scriptProblems(h) { return (this.isScript(h) && this.scriptP(h) && this._scriptProblems && this._scriptProblems.get(h.id)) || []; },
    partProblems(o) { const h = this.scriptOf(o); return h ? this.scriptProblems(h).filter(p => p.ids.includes(o.id)) : []; },
    // Drawing a line from one node of a Script to another: the message of the error rule it would break, or ''.
    scriptBlocks(fromId, toId) {
      const a = this.find(fromId), b = this.find(toId), h = a && this.scriptOf(a);
      if (!h || !b || this.scriptOf(b) !== h) return '';
      const P = this.scriptP(h); return P ? Profile.blocks(P, this.scriptGraph(h), a, b) : '';
    },
    // The starting attributes of a new node: the defaults, and for the first required text attribute (else "name")
    // the type's name and a number ("Servizio 2").
    scriptStartAttrs(h, P, type) {
      const T = P.nodes[type], at = Profile.defaults(T);
      const key = Object.keys(T.attributes).find(k => T.attributes[k].type === 'text' && T.attributes[k].required) || (T.attributes.name?.type === 'text' ? 'name' : null);
      if (key && at[key] === undefined) {
        const base = Profile.typeLabel(T), used = new Set(h.objects.filter(o => o.pattrs).map(o => o.pattrs[key]));
        let n = h.objects.filter(o => o.ptype === type).length + 1; while (used.has(`${base} ${n}`)) n++;
        at[key] = `${base} ${n}`;
      }
      return at;
    },
    // Gives a shape a node type: the look of the type (shape, corners, size) and its starting attributes.
    scriptTypeShape(h, P, o, type) {
      const look = Profile.look(P, this.scriptTheme(h, P), 'node', type);
      if (look.shape && M.SHAPE_NAMES.includes(look.shape)) o.shape = look.shape;
      if (look.radius !== undefined) o.radius = look.radius;
      if (look.size) { if (look.size.w) o.w = look.size.w; if (look.size.h) o.h = look.size.h; }
      o.pattrs = this.scriptStartAttrs(h, P, type); o.ptype = type; // numbered before it counts itself
      const T = P.nodes[type]; if (T.text) { o.text = Profile.render(T.text, o.pattrs); o._ptext = o.text; }
      return o;
    },
    // A new node of a profile type in a Script, centred at p (a click or a drop from the palette); selected.
    scriptAddNode(h, type, p) {
      const P = this.scriptP(h); if (!P || !P.nodes[type] || P.nodes[type].abstract || h.locked) return null;
      this.checkpoint();
      const o = this.scriptTypeShape(h, P, this.makeShape(0, 0, 120, 60), type);
      o.x = Math.round(p.x - o.w / 2); o.y = Math.round(p.y - o.h / 2);
      this.addObject(o, h);
      this.selection = [o.id];
      this.changed();
      return o;
    },
    // What a node of a Script can grow: for each relation of the profile that may start or end at its type, each concrete
    // type at the other end. «+ Subgoal» (the same type, going out), «+ Task» (a Task that realizes it), «+ Resource»…
    // One button per type: when a type can be at the other end both ways (a Queue is called by a Service and consumed
    // by one), the relation going out wins, so the new node goes below.
    scriptGrowOptions(o) {
      const h = o && o.type !== 'line' && this.scriptOf(o), P = h && this.scriptP(h); if (!P || !o.ptype || this.isHub(o) || h.locked) return [];
      const is = (t, list) => { for (let x = t; x; x = P.nodes[x] && P.nodes[x].extends) if (list.includes(x)) return true; return false; };
      const concrete = (list) => Object.keys(P.nodes).filter(t => !P.nodes[t].abstract && is(t, list));
      const out = [];
      const at = new Map();   // type → its place in out, in the order of the profile's relations
      const add = (g) => { const k = at.get(g.type); if (k === undefined) { at.set(g.type, out.length); out.push(g); } else if (g.dir === 'out' && out[k].dir === 'in') out[k] = g; };
      for (const [name, E] of Object.entries(P.edges)) {
        if (is(o.ptype, E.from)) for (const t of concrete(E.to)) add({ edge: name, type: t, dir: 'out' });
        if (is(o.ptype, E.to)) for (const t of concrete(E.from)) add({ edge: name, type: t, dir: 'in' });
      }
      return out.slice(0, 6);
    },
    scriptGrowLabel(o, g) {
      const P = this.scriptP(this.scriptOf(o)), T = P.nodes[g.type], name = Profile.typeLabel(T) || g.type;
      return g.dir === 'out' && g.type === o.ptype ? tr('script.growSub', { type: String(name).toLowerCase() }) : tr('script.grow', { type: name });
    },
    // A new node grown from o (one step of ⌘Z): below it when it goes out, above when it leads to o; linked to o.
    scriptGrow(o, g) {
      const h = this.scriptOf(o), P = h && this.scriptP(h); if (!P || !g) return null;
      this.checkpoint();
      const n = this.scriptTypeShape(h, P, this.makeShape(0, 0, 120, 60), g.type);
      const kin = h.objects.filter(x => x.type === 'line' && (g.dir === 'out' ? x.from === o.id : x.to === o.id)).length;
      const cx = o.x + o.w / 2 + (kin % 2 ? 1 : -1) * Math.ceil(kin / 2) * 160, cy = o.y + o.h / 2 + (g.dir === 'out' ? 140 : -140);
      n.x = Math.round(cx - n.w / 2); n.y = Math.round(cy - n.h / 2);
      this.addObject(n, h);
      const [a, b] = g.dir === 'out' ? [o, n] : [n, o], E = P.edges[g.edge], l = this.makeLine(M.center(a), M.center(b), a.id, b.id);
      l.ptype = g.edge; l.pattrs = Profile.defaults(E); if (E.label) l.text = Profile.render(E.label, l.pattrs);
      this.addObject(l, h);
      this.selection = [n.id];
      this.changed();
      return n;
    },
    // A node just made by the layout's own commands (+ Node, + Child, + Sibling): the type of the node it was made from,
    // if its parent may be linked to it (a sibling); else the type its parent's tree relation leads to; else the type
    // of the node it was made from, or the first one of the profile.
    scriptTypeNew(h, o, src) {
      const P = this.isScript(h) && this.scriptP(h); if (!P || !o || o.type === 'line' || o.layoutLane) return;
      const inLine = h.objects.find(l => l.type === 'line' && l.to === o.id), parent = inLine && this.find(inLine.from);
      const like = src && P.nodes[src.ptype] && !P.nodes[src.ptype].abstract ? src.ptype : null;
      let type = null;
      if (parent && P.nodes[parent.ptype]) type = like && Profile.edgesFor(P, parent.ptype, like).length ? like : Profile.childType(P, parent.ptype);
      if (!type) type = like;
      if (!type) type = P.concrete[0];
      if (type) this.scriptTypeShape(h, P, o, type);
    },
    // The type of a node or a relation of a Script ('' makes it untyped): attributes it keeps, defaults for the rest.
    setPType(o, type) {
      const h = this.scriptOf(o), P = h && this.scriptP(h); if (!P || this.isLocked(o) || (o.ptype || '') === (type || '')) return;
      const rel = this.isRel(o), T = type ? (rel ? P.edges[type] : P.nodes[type]) : null;
      if (type && (!T || (this.isHub(o) && !T.multipart))) return;
      this.checkpoint();
      if (!T) { delete o.ptype; delete o.pattrs; this.changed(); return; }
      const old = o.pattrs || {}, at = rel ? Profile.defaults(T) : this.scriptStartAttrs(h, P, type);
      for (const [k, a] of Object.entries(T.attributes)) { const v = Profile.fit(a, old[k]); if (v !== undefined) at[k] = v; }
      o.ptype = type; o.pattrs = at;
      const tpl = rel ? T.label : T.text; if (tpl) { o.text = Profile.render(tpl, at); o._ptext = o.text; }
      if (!rel && !this.isHub(o)) {
        const look = Profile.look(P, this.scriptTheme(h, P), 'node', type), c = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
        if (look.shape && M.SHAPE_NAMES.includes(look.shape)) o.shape = look.shape;
        if (look.radius !== undefined) o.radius = look.radius;
        o.w = (look.size && look.size.w) || 120; o.h = (look.size && look.size.h) || 60;
        o.x = c.x - o.w / 2; o.y = c.y - o.h / 2;
      }
      if (this.isHub(o)) this.fitHub(o);
      this.changed();
    },
    // One attribute of a node or a relation of a Script (undefined removes it); live: a slider still moving.
    setPAttr(o, name, value, live) {
      const h = this.scriptOf(o), P = h && this.scriptP(h); if (!P || this.isLocked(o) || !o.ptype) return;
      const T = this.isRel(o) ? P.edges[o.ptype] : P.nodes[o.ptype], a = T && T.attributes[name]; if (!a) return;
      const v = Profile.fit(a, value);
      if (v === undefined && value !== undefined && value !== null && value !== '') { this.render(); return; } // a value that does not fit: the old one stays
      if (JSON.stringify(v) === JSON.stringify((o.pattrs || {})[name])) return;
      if (this._pattrGesture !== o.id + name) this.checkpoint();
      this._pattrGesture = live ? o.id + name : null;
      o.pattrs = { ...(o.pattrs || {}) };
      if (v === undefined) delete o.pattrs[name]; else o.pattrs[name] = v;
      const tpl = o.type === 'line' ? T.label : T.text; if (tpl) { o.text = Profile.render(tpl, o.pattrs); o._ptext = o.text; }
      this.changed();
    },
    // The Script whose node types the palette shows: the selected one, the one being edited, or the one of the selection.
    paletteScript() {
      const d = this.selectedDiagram && this.selectedDiagram(); if (this.isScript(d)) return d;
      const w = this.workingLayoutLayer && this.workingLayoutLayer(); if (this.isScript(w)) return w;
      const o = this.selectedObjects()[0]; return o ? this.scriptOf(o) : null;
    },
  });

  // A bar of a Script placed along the time (place.length): only the length can change by hand, the other side is the lane's.
  Kinds.trait('timebar', { match: o => o.type !== 'line' && !!o.ptype && !!window.App && (() => { const h = App.scriptOf(o), P = h && App.scriptP(h), pl = P && P.layout && P.layout.place; return !!(pl && pl.length && P.nodes[o.ptype] && P.nodes[o.ptype].attributes[pl.length]); })(),
    caps: { resizeAcross: false } });
  // + Subgoal, + Task, + Resource…: what the selected node of a Script can grow, as buttons of the command bar
  for (let k = 0; k < 6; k++) {
    const opt = (sel) => sel.length === 1 && App.scriptGrowOptions(sel[0])[k];
    Commands.define('script.grow.' + k, { group: 'structure', order: 30 + k / 10, important: true,
      label: () => { const sel = App.selectedObjects(), g = opt(sel); return g ? App.scriptGrowLabel(sel[0], g) : ''; },
      applies: (sel) => !!opt(sel), run: (sel) => App.scriptGrow(sel[0], opt(sel)) });
  }
  // + Goal, + Service…: with the Script and no single node selected, a new node of each concrete type (the layout row)
  const addable = () => { const h = App.workingLayoutLayer(); if (!h || !App.isScript(h) || App.layoutNode() || h.locked) return null; const P = App.scriptP(h); return P ? { h, P } : null; };
  for (let k = 0; k < 6; k++) {
    const type = () => { const a = addable(); return a && a.P.concrete[k] ? a : null; };
    Commands.define('script.add.' + k, { group: 'structure', order: 30 + k / 10,
      label: () => { const a = type(); return a ? tr('script.grow', { type: Profile.typeLabel(a.P.nodes[a.P.concrete[k]]) || a.P.concrete[k] }) : ''; },
      applies: () => !!type(),
      run: () => { const a = type(); if (!a) return; const b = M.bbox(a.h.objects.filter(o => o.type !== 'line'), App.find); App.scriptAddNode(a.h, a.P.concrete[k], b ? { x: b.x + b.w + 100, y: b.y + 30 } : { x: 200, y: 200 }); } });
  }
  // Kinds of the parts of a Script (js/kinds.js): a part that is also a multipart centre or a Computed shape is a part first.
  const inScript = (o) => !o.isText && !o.layoutLane && !!App.scriptOf(o);
  Kinds.kind('phub', { order: 60, match: o => Kinds.is(o, 'hub') && inScript(o) })
    .kind('pline', { order: 60, match: o => o.type === 'line' && inScript(o) })
    .kind('pnode', { order: 59, match: o => inScript(o) });
  // A constrained relation: its label comes from the profile's template (a transition: event [guard] / action), so it
  // is not typed in the drawing; its heads come from the profile's style (docs/ANALISI_TESTO_V2.md, Free/Constrained)
  const templated = (o) => { const h = App.scriptOf(o), P = h && App.scriptP(h), E = P && o.ptype && P.edges[o.ptype]; return !!(E && E.label); };
  Kinds.trait('plabel', { match: o => o.type === 'line' && inScript(o) && templated(o), caps: { textEdit: false } });

  // The inspector's sections and layouts of the parts of a Script (js/inspector.js, js/kinds.js); in js/inspector-sections.js until
  // phase C6 of the refactoring.
  {
    const { tr, tx, ta, esc, $, $$ } = Inspector.helpers;
    const A = () => window.App, M = () => window.Model, objName = (o) => window.UI.parts.objName(o);
    const shapeRows = () => Kinds.layoutOf('shape').sections, lineRows = () => Kinds.layoutOf('line').sections;
    const scriptHeading = (ctx) => {
      const App = A(), o = ctx.o, rel = App.isRel(o), P = App.scriptP(App.scriptOf(o)), T = P && o.ptype && (rel ? P.edges[o.ptype] : P.nodes[o.ptype]);
      return { title: T ? (rel ? T.name : Profile.typeLabel(T)) : tr(o.ptype ? 'ptype.unknownShort' : 'ptype.untyped'), subtitle: tr(rel ? 'ptype.relationOf' : 'ptype.nodeOf', { name: P ? Profile.text(P.name) : 'Script' }), glyph: App.isHub(o) ? 'multipart' : 'schema' };
    };
    Kinds
      // a node and a relation of a Script complex object: its type and attributes from the profile first
      .layout('pnode', { sections: () => [['ptype', 'open'], ...shapeRows()], heading: scriptHeading })
      // the heads come from the profile; the label too when the relation has a template
      .layout('pline', { sections: () => { const o = A().selectedObjects()[0], tpl = !!o && templated(o); return [['ptype', 'open'], ...lineRows().filter(r => r[0] !== 'arrowheads' && !(tpl && r[0] === 'label'))]; }, heading: scriptHeading })
      .bar('pnode', { shown: ['script.restyle'], more: ['edit.connectedObjects'] })
      .bar('pline', { shown: ['line.reverse', 'script.restyle'], more: ['edit.connectedObjects'] })
      .bar('phub', { shown: ['multipart.addBranch'] })
      .layout('phub', { sections: [['ptype', 'open'], ['multipartBox', 'open'], ['data', 'opt'], ['note', 'opt']], heading: scriptHeading });
  }

  // The Script among the kinds of complex objects: any layout, with the types and the rules of its profile.
  Kinds.diagram('script', {
    order: 80, list: 'script', match: L => L.kind === 'script',
    ready: () => !!window.YAML, load: () => Profile.load(), // the library that reads the profiles
    // it starts from the profile of a service architecture, or from the one given
    layout(p) { const source = typeof p.source === 'string' ? p.source : Profile.template(); return this.scriptLayout(null, Profile.parse(source), source); },
    create({ p, L, gid, put, link }) {
      const SP = Profile.parse(L.profile.source).profile, type = L.type;
      if (SP && SP.sample && SP.sample.nodes.length) { // the profile's own starting diagram
        const h = this.host(gid), made = {};
        // a value may be given per language ({ en: …, it: … })
        const loc = (a) => Object.fromEntries(Object.entries(a || {}).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && ('en' in v || 'it' in v) ? (v[I18n.lang] ?? v.en ?? v.it) : v]));
        // lanes: made from the nodes when the profile says which attribute picks the lane (lane_by), three otherwise
        if (type === 'swimlane' && !(SP.layout && SP.layout.lane_by)) this.startLanes(p, put);
        for (const n of SP.sample.nodes) {
          const o = put(this.makeShape(p.x + n.at[0], p.y + n.at[1], 120, 60));
          o.pattrs = { ...Profile.defaults(SP.nodes[n.type]), ...loc(n.attrs) };
          this.scriptTypeShape(h, SP, o, n.type);
          o.pattrs = { ...o.pattrs, ...loc(n.attrs) };
          if (n.size) { o.w = n.size[0]; o.h = n.size[1]; }
          const T = SP.nodes[n.type]; if (T && T.text) { o.text = Profile.render(T.text, o.pattrs); o._ptext = o.text; }
          made[n.id] = o;
        }
        for (const e of SP.sample.edges) for (const t of e.to) {
          const a = made[e.from], b = made[t]; if (!a || !b) continue;
          const E = SP.edges[e.type], l = link(a, b); l.ptype = e.type; l.pattrs = { ...Profile.defaults(E), ...loc(e.attrs) };
          if (E.label) l.text = Profile.render(E.label, l.pattrs);
        }
      } else if (SP) { // a node of the first type that starts a tree relation, and two of the types it leads to
        const h = this.host(gid), tree = Object.values(SP.edges).find(e => e.role === 'tree' && e.from.length && e.to.length) || Object.values(SP.edges).find(e => e.from.length && e.to.length);
        const typed = (type, x, y) => { const o = put(this.makeShape(p.x + x, p.y + y, 120, 60)); this.scriptTypeShape(h, SP, o, type); return o; };
        if (type === 'swimlane') this.startLanes(p, put);
        if (tree) {
          const r = typed(tree.from[0], 0, 0), kids = [tree.to[0], tree.to[1] || tree.to[0]];
          kids.forEach((t, i) => { const k = typed(t, i * 160, 140), l = link(r, k); l.ptype = tree.name; l.pattrs = Profile.defaults(tree); if (tree.label) l.text = Profile.render(tree.label, l.pattrs); });
        } else if (SP.concrete.length) typed(SP.concrete[0], 0, 0);
      }
    },
    enforce(h) { this.scriptEnforce(h); },
    settle(h) { this.scriptReadBack(h); },
    typed(o) { return !!(o && o.ptype && this.scriptOf(o)); },
    typeNew(h, o, src) { this.scriptTypeNew(h, o, src); },
    // parts pasted from another Script: the types its profile does not have are cleared
    pasted(h, ids) { const P = this.scriptP(h); if (P) this.scriptRetype(h, P, ids); },
    blocks(fromId, toId) { return this.scriptBlocks(fromId, toId); },
    // no relation of the profile from the parent's type to its own that builds the tree, or a rule the new relation breaks
    dropBlock(o, target, asSibling) {
      const layer = this.autoLayer(o), h = this.scriptOf(o); if (!h || !o.ptype) return '';
      const P = this.scriptP(h), parent = asSibling ? Layout.parents(layer, target.id)[0] || null : target;
      if (!P || !parent || !parent.ptype || parent === o) return '';
      const tree = Profile.edgesFor(P, parent.ptype, o.ptype).filter(k => !['cross-link', 'ignore'].includes(P.edges[k].role));
      if (!tree.length) return tr('rule.noTreeRelation', { from: Profile.typeLabel(P.nodes[parent.ptype] || { name: parent.ptype }), to: Profile.typeLabel(P.nodes[o.ptype] || { name: o.ptype }) });
      const g = Layout.graph(layer); if (g.inc[o.id].includes(parent.id)) return '';
      return this.scriptBlocks(parent.id, o.id);
    },
    // the line from the new parent: a relation of the profile that may join the two types
    relink(line, parent, o) {
      const h = this.scriptOf(o), P = h && this.scriptP(h);
      if (P && line.ptype && parent.ptype && o.ptype && !Profile.edgesFor(P, parent.ptype, o.ptype).includes(line.ptype)) {
        const k = Profile.edgesFor(P, parent.ptype, o.ptype).find(x => !['cross-link', 'ignore'].includes(P.edges[x].role));
        if (k) { line.ptype = k; line.pattrs = Object.fromEntries(Object.entries(line.pattrs || {}).filter(([a]) => P.edges[k].attributes[a])); }
      }
    },
    sections() { return [['diagram', 'open']]; }, // the box of its profile
    // its bar: the profile's «+ Type» in place of the layout's + Node, + Child, + Sibling; then the layout's other
    // operations, Script and To library before To drawing; the name is the metamodel's (Goal model, Statechart…)
    members(ids) {
      const GROW = ['layout.add-node', 'layout.add-child', 'layout.add-sibling'], k6 = [0, 1, 2, 3, 4, 5];
      return [...k6.map(k => 'script.grow.' + k), ...k6.map(k => 'script.add.' + k), ...ids.filter(id => !GROW.includes(id) && id !== 'diagram.convert'), 'script.editProfile', 'script.saveToLibrary', 'diagram.convert'];
    },
    panelName(h) {
      const P = this.scriptP(h), n = P && P.name;
      return (n && typeof n === 'object' ? n[I18n.lang] || n.en || Object.values(n)[0] : n) || (P && P.id) || null;
    },
  });
  if (window.Inspector) {
    Inspector
      // ---- a complex object: a Script shows its profile (js/profile-ui.js); Edit parts and Convert are in the command bar
      .section('diagram', {
        fields: [
          { type: 'slot', bare: true, params: { className: 'script-profile', attrs: { 'data-script-profile': '', hidden: '' }, fields: [
            { type: 'slot', bare: true, params: { className: 'sp-head', fields: [
              { type: 'slot', bare: true, params: { tag: 'span', className: 'sp-label', text: 'script.profile' } },
              { type: 'slot', bare: true, params: { tag: 'strong', attrs: { 'data-sp': 'name' } } },
              { type: 'readout', bare: true, property: 'id', params: { binding: 'sp', className: 'sp-id' } },
            ] } },
            { type: 'slot', bare: true, params: { className: 'sp-state', attrs: { 'data-sp': 'state' } } },
            { type: 'slot', bare: true, params: { tag: 'ul', className: 'sp-errors', attrs: { 'data-sp': 'errors' } } },
            { label: 'script.theme', type: 'select/text', property: 'theme', className: 'sp-theme',
              attrs: { 'data-sp': 'theme-row', hidden: '' }, params: { binding: 'sp' } },
            // the problems of the diagram against its profile: a heading and the list, written by ProfileUI.profilePane
            { type: 'slot', bare: true, params: { className: 'sp-problems-head', attrs: { 'data-sp': 'problems-head' } } },
            { type: 'slot', bare: true, params: { tag: 'ul', className: 'sp-problems', attrs: { 'data-sp': 'problems' } } },
            { type: 'slot', bare: true, params: { className: 'sp-update', attrs: { 'data-sp': 'update', hidden: '' }, fields: [
              { type: 'readout', bare: true, property: 'update-text', params: { binding: 'sp' } },
            ] } },
            { type: 'slot', bare: true, params: { className: 'computed-actions', fields: [
              { type: 'buttons/one', bare: true, property: 'script-restyle', params: {
                binding: 'modern-action', title: 'script.restyleTitle', text: 'script.restyle', attrs: { hidden: '' },
              } },
            ] } },
          ] } },
        ],
        update(dp) { const h = A().selectedDiagram(); if (!h) return; window.ProfileUI?.profilePane(dp, h); },
      });
    Kinds.barOf('diagram').more.unshift('script.restyle', 'script.updateProfile', 'script.saveToLibrary', 'script.exportProfile');
  }
})();
