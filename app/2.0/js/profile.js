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

// Domain profiles (docs/PROFILO_LINGUAGGIO.md, docs/ANALISI_PROFILO_DOMINIO.md): the YAML text that programs a
// Script complex object - its kinds of nodes and relations, their attributes, the rules, the layout it inherits and
// its themes.
//
// Profile.check(source) reads and validates a profile: { ok, profile, errors, warnings }, where every error and
// warning has the line and column of the value it is about, and a message in the language of the interface. The yaml
// library (js/vendor/yaml) is loaded the first time a profile is read; Profile.parse is the same, synchronous, once
// it is loaded. A valid profile becomes a plain object (`profile`): inheritance between node types resolved,
// abstract types expanded at the ends of relations.
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);

  /* ---------- the library ---------- */
  const base = () => new URL('js/vendor/', document.baseURI).href;
  let loading = null;
  function load() {
    if (window.YAML) return Promise.resolve(window.YAML);
    return loading || (loading = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = base() + 'yaml/yaml.js';
      s.onload = () => window.YAML ? res(window.YAML) : rej(new Error(tr('profile.err.library')));
      s.onerror = () => { loading = null; rej(new Error(tr('profile.err.library'))); };
      document.head.append(s);
    }));
  }

  /* ---------- the language ---------- */
  const BASES = { hierarchical: 'hierarchical', radial: 'radial', orthogonal: 'orthogonal', graph: 'orthogonal', activity: 'swimlane' };
  const ROOT_KEYS = ['id', 'version', 'name', 'description', 'extends', 'nodes', 'edges', 'rules', 'layout', 'themes', 'check', 'sample'];
  const NODE_KEYS = ['abstract', 'extends', 'label', 'attributes', 'ports', 'text', 'container'];
  const EDGE_KEYS = ['from', 'to', 'role', 'directed', 'label', 'attributes', 'ports', 'ends', 'multipart'];
  const ATTR_KEYS = ['type', 'label', 'required', 'default', 'min', 'max', 'values', 'of', 'compute'];
  const ATTR_TYPES = ['text', 'number', 'integer', 'boolean', 'enum', 'color', 'date', 'list'];
  const ROLES = ['tree', 'cross-link', 'ignore'];
  const END_KEYS = ['mult', 'role', 'cardinality'];
  const RULE_COMMON = ['per', 'severity', 'message'];
  const EDGE_RULE = { counts: ['max_per_source', 'min_per_source', 'max_per_target', 'min_per_target'], flags: ['acyclic', 'no_self', 'unique', 'same_family'], other: ['same_attribute', 'compare'], filters: ['from', 'to', 'where'] };
  const EDGES_RULE = ['acyclic', 'no_self', 'unique'];
  const NODE_RULE = { counts: ['max_count', 'min_count'], degree: ['min_incoming', 'max_incoming', 'min_outgoing', 'max_outgoing'], other: ['unique', 'list'], filters: ['where', 'when'], listOnly: ['min', 'max'] };
  const PERS = ['diagram', 'container', 'source', 'target'];
  const OPS = ['<', '<=', '=', '!=', '>=', '>'];
  const LAYOUT_EXTRA = { order_by: null, rank_by: ['hierarchical'], lane_by: ['activity'], place: ['activity'], timescale: ['activity'] };
  const DIRECTIONS = ['TB', 'BT', 'LR', 'RL'];
  const UNITS = ['day', 'week', 'month'];
  const THEME_KEYS = ['extends', 'nodes', 'edges', 'ports'];
  const NODE_STYLE = ['shape', 'radius', 'fill', 'stroke', 'width', 'pattern', 'font', 'size', 'compartments', 'computed', 'when'];
  const EDGE_STYLE = ['stroke', 'width', 'pattern', 'head', 'tail', 'headScale', 'tailScale', 'lineType', 'font', 'join', 'when'];
  const FONT_KEYS = ['family', 'size', 'bold', 'italic', 'color'];
  const PATTERNS = ['solid', 'dash', 'dot', 'dashdot', 'longdash', 'fine'];
  const HEADS = ['none', 'filledArrow', 'sharpArrow', 'openArrow', 'hollowArrow', 'filledDiamond', 'openDiamond', 'filledCircle', 'openCircle', 'bar', 'crowFoot', 'one', 'zeroOrOne', 'oneOrMany', 'zeroOrMany'];
  const LINE_TYPES = ['straight', 'curved', 'orthogonal', 'bezier'];
  const SIDES = ['top', 'bottom', 'left', 'right'];
  const NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/, ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

  /* ---------- the YAML tree, with positions ---------- */
  // Every value as { t: 'map' | 'seq' | 'string' | 'number' | 'boolean' | 'null', v, m (Map of key → { at, v }),
  // a (array), at: { line, col } }.
  function wrap(node, ctx, fallback) {
    const Y = window.YAML;
    if (node && Y.isAlias(node)) node = node.resolve(ctx.doc);
    const at = (n) => n && n.range ? ctx.lc.linePos(n.range[0]) : fallback || { line: 1, col: 1 };
    if (node == null) return { t: 'null', v: null, at: fallback || { line: 1, col: 1 } };
    if (Y.isMap(node)) {
      const m = new Map();
      for (const p of node.items) {
        const kat = at(p.key);
        if (!Y.isScalar(p.key) || p.key.value == null || typeof p.key.value === 'object') { ctx.err(kat, 'badKey'); continue; }
        m.set(String(p.key.value), { at: kat, v: wrap(p.value, ctx, kat) });
      }
      return { t: 'map', m, at: at(node) };
    }
    if (Y.isSeq(node)) return { t: 'seq', a: node.items.map(i => wrap(i, ctx, at(node))), at: at(node) };
    if (Y.isScalar(node)) {
      const v = node.value;
      const t = v === null ? 'null' : typeof v === 'number' || typeof v === 'bigint' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string';
      return { t, v: t === 'number' ? Number(v) : t === 'string' ? String(v) : v, at: at(node) };
    }
    return { t: 'null', v: null, at: at(node) };
  }
  const plain = (V) => !V ? undefined : V.t === 'map' ? Object.fromEntries([...V.m].map(([k, e]) => [k, plain(e.v)])) : V.t === 'seq' ? V.a.map(plain) : V.v;
  const get = (V, k) => V && V.t === 'map' && V.m.has(k) ? V.m.get(k).v : undefined;
  const keyAt = (V, k) => V && V.t === 'map' && V.m.has(k) ? V.m.get(k).at : V ? V.at : { line: 1, col: 1 };

  /* ---------- near names, for "did you mean" ---------- */
  function distance(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function hint(name, choices) {
    let best = null, bd = Infinity;
    for (const c of choices) { const k = distance(String(name), c); if (k < bd) { bd = k; best = c; } }
    return best !== null && bd <= Math.max(1, Math.floor(String(name).length / 3)) ? tr('profile.hint', { name: best }) : '';
  }

  /* ---------- text templates (§4.3) ---------- */
  // { names: [...] } or { error: code }
  function parseTemplate(s) {
    const names = [];
    function run(i, nested) {
      while (i < s.length) {
        const c = s[i];
        if (c === '{' && s[i + 1] === '{') { i += 2; continue; }
        if (c === '}' && s[i + 1] === '}' && !nested) { i += 2; continue; }
        if (c === '}') { if (nested) return i + 1; return -1; }
        if (c === '{') {
          if (s[i + 1] === '?') {
            const colon = s.indexOf(':', i + 2); if (colon < 0) return -1;
            const name = s.slice(i + 2, colon).trim(); if (!/^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*)?$/.test(name)) return -1;
            names.push(name);
            i = run(colon + 1, true); if (i < 0) return -1;
            continue;
          }
          const end = s.indexOf('}', i + 1); if (end < 0) return -1;
          const name = s.slice(i + 1, end).trim(); if (!/^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*)?$/.test(name)) return -1;
          names.push(name); i = end + 1; continue;
        }
        i++;
      }
      return nested ? -1 : i;
    }
    return run(0, false) < 0 ? { error: true } : { names };
  }

  /* ---------- validation ---------- */
  function validate(root, ctx) {
    const { err, warn } = ctx;
    const word = (k) => tr('profile.t.' + k);
    const keys = (V, allowed, where) => {
      if (!V || V.t !== 'map') return;
      for (const [k, e] of V.m) if (!allowed.includes(k)) err(e.at, 'unknownKey', { key: k, where: where || '', hint: hint(k, allowed) });
    };
    const isMap = (V) => V && V.t === 'map';
    const expect = (V, ok, key, what) => { if (V && !ok(V)) { err(V.at, 'badType', { key, expected: word(what) }); return false; } return !!V; };
    const str = (V) => V.t === 'string';
    const bool = (V) => V.t === 'boolean';
    const int = (V) => V.t === 'number' && Number.isInteger(V.v);
    const num = (V) => V.t === 'number' && Number.isFinite(V.v);
    const text = (V) => str(V) || (isMap(V) && [...V.m.keys()].every(k => ['en', 'it'].includes(k)) && [...V.m.values()].every(e => str(e.v)));
    const list = (V) => V.t === 'seq';
    const oneOrList = (V) => str(V) || (list(V) && V.a.every(str));
    const enumOf = (V, values, key) => { if (!V) return; if (V.t !== 'string' || !values.includes(V.v)) err(V.at, 'badEnum', { key, values: values.join(', '), hint: V.t === 'string' ? hint(V.v, values) : '' }); };
    const color = (V, key) => { if (!V) return; if (!(str(V) && (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(V.v) || ['fill', 'stroke', 'text'].includes(V.v) || /^series\.[1-9]\d*$/.test(V.v)))) err(V.at, 'badColor', { key, value: plain(V) }); };
    const out = {};

    if (!isMap(root)) { err(root.at, 'root'); return null; }
    keys(root, ROOT_KEYS);
    // header
    const id = get(root, 'id');
    if (!id) err(root.at, 'missing', { key: 'id' });
    else if (!str(id) || !ID.test(id.v)) err(id.at, 'badId');
    else out.id = id.v;
    const version = get(root, 'version');
    out.version = 1;
    if (version) { if (!int(version) || version.v < 1) err(version.at, 'badVersion'); else out.version = version.v; }
    for (const k of ['name', 'description']) { const V = get(root, k); if (expect(V, text, k, 'text')) out[k] = plain(V); }
    if (!out.name && out.id) out.name = out.id;
    const ext = get(root, 'extends');
    out.extends = 'hierarchical';
    if (ext) { enumOf(ext, Object.keys(BASES), 'extends'); if (str(ext) && BASES[ext.v]) out.extends = ext.v; }
    out.base = BASES[out.extends];

    /* attributes (§4) */
    function attribute(name, V, where) {
      if (V.t === 'string') {
        if (!ATTR_TYPES.includes(V.v)) { err(V.at, 'badEnum', { key: name, values: ATTR_TYPES.join(', '), hint: hint(V.v, ATTR_TYPES) }); return null; }
        if (V.v === 'enum' || V.v === 'list') { err(V.at, V.v === 'enum' ? 'enumValues' : 'listOf', { name }); return null; }
        return { type: V.v };
      }
      if (!isMap(V)) { err(V.at, 'badType', { key: name, expected: word('attribute') }); return null; }
      keys(V, ATTR_KEYS, name);
      const T = get(V, 'type');
      if (!T) { err(V.at, 'missing', { key: 'type' }); return null; }
      enumOf(T, ATTR_TYPES, 'type');
      if (!str(T) || !ATTR_TYPES.includes(T.v)) return null;
      const a = { type: T.v };
      const label = get(V, 'label'); if (expect(label, text, 'label', 'text')) a.label = plain(label);
      const req = get(V, 'required'); if (expect(req, bool, 'required', 'boolean')) a.required = req.v;
      const numeric = a.type === 'number' || a.type === 'integer';
      for (const k of ['min', 'max']) {
        const B = get(V, k); if (!B) continue;
        if (!numeric) { err(keyAt(V, k), 'onlyFor', { key: k, types: 'number, integer' }); continue; }
        if (expect(B, a.type === 'integer' ? int : num, k, a.type)) a[k] = B.v;
      }
      if (a.min !== undefined && a.max !== undefined && a.min > a.max) err(get(V, 'min').at, 'minMax');
      const values = get(V, 'values');
      if (a.type === 'enum') {
        if (!values) err(V.at, 'enumValues', { name });
        else if (!list(values) || !values.a.length || !values.a.every(x => x.t === 'string' || x.t === 'number')) err(values.at, 'enumValues', { name });
        else { const seen = new Set(); for (const x of values.a) { if (seen.has(x.v)) err(x.at, 'dupValue', { value: x.v }); seen.add(x.v); } a.values = values.a.map(x => x.v); }
      } else if (values) err(keyAt(V, 'values'), 'onlyFor', { key: 'values', types: 'enum' });
      const of = get(V, 'of');
      if (a.type === 'list') {
        if (!of || !isMap(of)) err(of ? of.at : V.at, 'listOf', { name });
        else {
          a.of = {};
          for (const [f, e] of of.m) {
            if (!NAME.test(f)) { err(e.at, 'badName', { name: f }); continue; }
            const fd = attribute(f, e.v, where);
            if (fd && fd.type === 'list') { err(e.v.at, 'listOfList'); continue; }
            if (fd) a.of[f] = fd;
          }
        }
      } else if (of) err(keyAt(V, 'of'), 'onlyFor', { key: 'of', types: 'list' });
      const comp = get(V, 'compute'); if (expect(comp, str, 'compute', 'text')) a.compute = comp.v;
      const def = get(V, 'default');
      if (def && def.t !== 'null') {
        if (!valueOk(a, def)) err(def.at, 'badDefault', { name });
        else a.default = plain(def);
      }
      return a;
    }
    function valueOk(a, V) {
      switch (a.type) {
        case 'text': return V.t === 'string';
        case 'number': return num(V) && (a.min === undefined || V.v >= a.min) && (a.max === undefined || V.v <= a.max);
        case 'integer': return int(V) && (a.min === undefined || V.v >= a.min) && (a.max === undefined || V.v <= a.max);
        case 'boolean': return bool(V);
        case 'enum': return (a.values || []).includes(V.v);
        case 'color': return str(V) && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(V.v);
        case 'date': { if (!str(V) || !/^\d{4}-\d{2}-\d{2}$/.test(V.v)) return false; const d = new Date(V.v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === V.v; }
        case 'list': return list(V) && V.a.every(r => isMap(r) && [...r.m].every(([f, e]) => a.of && a.of[f] && valueOk(a.of[f], e.v)));
      }
      return false;
    }
    function attributes(V, where) {
      const res = {};
      if (!V) return res;
      if (!isMap(V)) { err(V.at, 'badType', { key: 'attributes', expected: word('map') }); return res; }
      for (const [k, e] of V.m) {
        if (!NAME.test(k)) { err(e.at, 'badName', { name: k }); continue; }
        const a = attribute(k, e.v, where); if (a) res[k] = a;
      }
      return res;
    }
    const tpl = (V, key, known, choices) => {
      if (!V) return;
      const one = (S) => {
        if (!str(S)) { err(S.at, 'badType', { key, expected: word('text') }); return; }
        const r = parseTemplate(S.v);
        if (r.error) { err(S.at, 'template'); return; }
        for (const n of r.names) if (!known(n)) err(S.at, 'unknownAttr', { name: n, hint: hint(n, choices) });
      };
      if (isMap(V)) { keys(V, ['en', 'it'], key); for (const e of V.m.values()) one(e.v); } else one(V);
    };

    /* node types (§3) */
    const nodesV = get(root, 'nodes');
    const nodeDefs = new Map();
    if (!nodesV) err(root.at, 'missing', { key: 'nodes' });
    else if (!isMap(nodesV)) err(nodesV.at, 'badType', { key: 'nodes', expected: word('map') });
    else for (const [n, e] of nodesV.m) {
      if (!NAME.test(n)) { err(e.at, 'badName', { name: n }); continue; }
      if (e.v.t !== 'null' && !isMap(e.v)) { err(e.v.at, 'badType', { key: n, expected: word('map') }); continue; }
      keys(e.v, NODE_KEYS, n);
      nodeDefs.set(n, { V: e.v, at: e.at });
    }
    const nodeNames = [...nodeDefs.keys()];
    // inheritance: parents first, no cycles
    const parentOf = new Map();
    for (const [n, d] of nodeDefs) {
      const P = get(d.V, 'extends'); if (!P) continue;
      if (!str(P)) { err(P.at, 'badType', { key: 'extends', expected: word('text') }); continue; }
      if (!nodeDefs.has(P.v)) { err(P.at, 'unknownNode', { name: P.v, hint: hint(P.v, nodeNames) }); continue; }
      parentOf.set(n, P.v);
    }
    const order = [], state = new Map();
    const visit = (n) => {
      if (state.get(n) === 2) return;
      if (state.get(n) === 1) { err(get(nodeDefs.get(n).V, 'extends').at, 'cycle', { name: n }); parentOf.delete(n); return; } // closes a cycle
      state.set(n, 1);
      if (parentOf.has(n)) visit(parentOf.get(n));
      state.set(n, 2); order.push(n);
    };
    nodeNames.forEach(visit);
    const nodes = {};
    for (const n of order) {
      const d = nodeDefs.get(n), V = d.V, P = parentOf.has(n) ? nodes[parentOf.get(n)] || null : null, p = P ? P.name : null;
      const node = { name: n, extends: p || null, ancestors: P ? [p, ...P.ancestors] : [], abstract: false, container: P ? P.container : false, label: null,
        attributes: { ...(P ? P.attributes : {}) }, ports: [...(P ? P.ports : [])], text: P ? P.text : null };
      const ab = get(V, 'abstract'); if (expect(ab, bool, 'abstract', 'boolean')) node.abstract = ab.v;
      const co = get(V, 'container'); if (expect(co, bool, 'container', 'boolean')) node.container = co.v;
      const la = get(V, 'label'); if (expect(la, text, 'label', 'text')) node.label = plain(la);
      const own = attributes(get(V, 'attributes'), n);
      const AV = get(V, 'attributes');
      for (const [k, a] of Object.entries(own)) { if (P && P.attributes[k]) err(keyAt(AV, k), 'redefined', { name: k, type: n }); else node.attributes[k] = a; }
      const PV = get(V, 'ports');
      if (PV) {
        if (!list(PV) || !PV.a.every(str)) err(PV.at, 'badType', { key: 'ports', expected: word('names') });
        else for (const x of PV.a) {
          if (!NAME.test(x.v)) err(x.at, 'badName', { name: x.v });
          else if (node.ports.includes(x.v)) err(x.at, P && P.ports.includes(x.v) ? 'redefined' : 'dupName', { name: x.v, type: n });
          else node.ports.push(x.v);
        }
      }
      const TV = get(V, 'text');
      if (TV) { tpl(TV, 'text', (k) => !!node.attributes[k], Object.keys(node.attributes)); if (str(TV)) node.text = TV.v; }
      nodes[n] = node;
    }
    const descendants = (n) => Object.values(nodes).filter(x => x.name === n || x.ancestors.includes(n)).map(x => x.name);
    const concreteOf = (n) => descendants(n).filter(x => !nodes[x].abstract);
    out.nodes = nodes;
    out.concrete = Object.values(nodes).filter(x => !x.abstract).map(x => x.name);
    if (nodesV && isMap(nodesV) && !out.concrete.length && nodeDefs.size) err(nodesV.at, 'noConcrete');

    // a list of node types: names checked, expanded to the concrete ones
    const nodeList = (V, key) => {
      if (!V) return null;
      if (!oneOrList(V)) { err(V.at, 'badType', { key, expected: word('nodeTypes') }); return null; }
      const items = V.t === 'seq' ? V.a : [V], res = new Set();
      for (const x of items) {
        if (!nodes[x.v]) { err(x.at, 'unknownNode', { name: x.v, hint: hint(x.v, nodeNames) }); continue; }
        concreteOf(x.v).forEach(c => res.add(c));
      }
      return [...res];
    };
    const attrsOfAll = (types) => { const s = new Set(); (types || []).forEach(t => Object.keys(nodes[t].attributes).forEach(a => s.add(a))); return s; };
    const attrsOfEach = (types) => (types || []).length ? Object.keys(nodes[types[0]].attributes).filter(a => types.every(t => nodes[t].attributes[a])) : [];

    /* relation types (§5) */
    const edgesV = get(root, 'edges'), edges = {};
    if (edgesV && !isMap(edgesV)) err(edgesV.at, 'badType', { key: 'edges', expected: word('map') });
    else if (edgesV) for (const [n, e] of edgesV.m) {
      if (!NAME.test(n)) { err(e.at, 'badName', { name: n }); continue; }
      if (nodes[n] || nodeDefs.has(n)) { err(e.at, 'nameClash', { name: n }); continue; }
      const V = e.v;
      if (!isMap(V)) { err(V.at, 'badType', { key: n, expected: word('map') }); continue; }
      keys(V, EDGE_KEYS, n);
      const edge = { name: n, role: 'tree', directed: true, label: null, attributes: {}, ports: {}, ends: {}, multipart: false };
      for (const end of ['from', 'to']) {
        const X = get(V, end);
        if (!X) { err(V.at, 'missing', { key: end }); edge[end] = []; continue; }
        edge[end] = nodeList(X, end) || [];
        edge[end + 'Types'] = plain(X);
      }
      const R = get(V, 'role'); if (R) { enumOf(R, ROLES, 'role'); if (str(R) && ROLES.includes(R.v)) edge.role = R.v; }
      const D = get(V, 'directed'); if (expect(D, bool, 'directed', 'boolean')) edge.directed = D.v;
      const MP = get(V, 'multipart'); if (expect(MP, bool, 'multipart', 'boolean')) edge.multipart = MP.v; // drawn as one multipart connection per source
      edge.attributes = attributes(get(V, 'attributes'), n);
      const L = get(V, 'label');
      if (L) { tpl(L, 'label', (k) => !!edge.attributes[k], Object.keys(edge.attributes)); edge.label = plain(L); }
      const PO = get(V, 'ports');
      if (PO) {
        if (!isMap(PO)) err(PO.at, 'badType', { key: 'ports', expected: word('map') });
        else {
          keys(PO, ['from', 'to'], 'ports');
          for (const end of ['from', 'to']) {
            const X = get(PO, end); if (!X) continue;
            if (!str(X)) { err(X.at, 'badType', { key: end, expected: word('text') }); continue; }
            const missing = (edge[end] || []).filter(t => !nodes[t].ports.includes(X.v));
            if (missing.length) err(X.at, 'unknownPort', { port: X.v, type: missing.join(', '), hint: hint(X.v, attrsPorts(edge[end])) });
            else edge.ports[end] = X.v;
          }
        }
      }
      const EN = get(V, 'ends');
      if (EN) {
        if (!isMap(EN)) err(EN.at, 'badType', { key: 'ends', expected: word('map') });
        else {
          keys(EN, ['from', 'to'], 'ends');
          for (const end of ['from', 'to']) {
            const X = get(EN, end); if (!X) continue;
            if (!isMap(X)) { err(X.at, 'badType', { key: end, expected: word('map') }); continue; }
            keys(X, END_KEYS, end);
            const res = {};
            for (const k of ['mult', 'role']) { const B = get(X, k); if (expect(B, bool, k, 'boolean')) res[k] = B.v; }
            const C = get(X, 'cardinality');
            if (C) { if (!list(C) || !C.a.length || !C.a.every(str)) err(C.at, 'badType', { key: 'cardinality', expected: word('names') }); else res.cardinality = C.a.map(x => x.v); }
            edge.ends[end] = res;
          }
        }
      }
      edges[n] = edge;
    }
    function attrsPorts(types) { const s = new Set(); (types || []).forEach(t => nodes[t].ports.forEach(p => s.add(p))); return [...s]; }
    out.edges = edges;
    const edgeNames = Object.keys(edges);

    /* rules (§6) */
    const rulesV = get(root, 'rules');
    out.rules = [];
    if (rulesV && !list(rulesV)) err(rulesV.at, 'badType', { key: 'rules', expected: word('list') });
    else if (rulesV) for (const R of rulesV.a) {
      if (!isMap(R)) { err(R.at, 'badType', { key: 'rules', expected: word('map') }); continue; }
      const subj = ['node', 'edge', 'edges'].filter(k => R.m.has(k));
      if (subj.length !== 1) { err(R.at, 'ruleSubject'); continue; }
      const kind = subj[0], S = get(R, kind);
      let allowed, constraints;
      const rule = { severity: 'error' };
      let subjectOk = true, edgeT = null, nodeT = null;
      if (kind === 'node') {
        constraints = [...NODE_RULE.counts, ...NODE_RULE.degree, ...NODE_RULE.other];
        allowed = ['node', ...constraints, ...NODE_RULE.filters, ...NODE_RULE.listOnly, ...RULE_COMMON];
        if (!str(S) || !nodes[S.v]) { err(S.at, 'unknownNode', { name: plain(S), hint: str(S) ? hint(S.v, nodeNames) : '' }); subjectOk = false; } else { rule.node = S.v; nodeT = concreteOf(S.v); }
      } else if (kind === 'edge') {
        constraints = [...EDGE_RULE.counts, ...EDGE_RULE.flags, ...EDGE_RULE.other];
        allowed = ['edge', ...constraints, ...EDGE_RULE.filters, ...RULE_COMMON];
        if (!str(S) || !edges[S.v]) { err(S.at, 'unknownEdge', { name: plain(S), hint: str(S) ? hint(S.v, edgeNames) : '' }); subjectOk = false; } else { rule.edge = S.v; edgeT = edges[S.v]; }
      } else {
        constraints = EDGES_RULE;
        allowed = ['edges', ...constraints, ...RULE_COMMON];
        if (!list(S) || !S.a.length || !S.a.every(str)) { err(S.at, 'badType', { key: 'edges', expected: word('edgeTypes') }); subjectOk = false; }
        else { for (const x of S.a) if (!edges[x.v]) { err(x.at, 'unknownEdge', { name: x.v, hint: hint(x.v, edgeNames) }); subjectOk = false; } rule.edges = S.a.map(x => x.v); }
      }
      // a constraint of another subject is "not for" this one; anything else is unknown
      const everyConstraint = new Set([...EDGE_RULE.counts, ...EDGE_RULE.flags, ...EDGE_RULE.other, ...NODE_RULE.counts, ...NODE_RULE.degree, ...NODE_RULE.other, ...NODE_RULE.listOnly, 'when']);
      for (const [k, e] of R.m) if (!allowed.includes(k)) {
        if (everyConstraint.has(k)) err(e.at, 'ruleNotFor', { key: k, subject: kind });
        else err(e.at, 'unknownKey', { key: k, where: '', hint: hint(k, allowed) });
      }
      if (!constraints.some(k => R.m.has(k))) err(R.at, 'ruleEmpty');
      const edgeAttrs = edgeT ? Object.keys(edgeT.attributes) : [];
      const nodeAttrs = rule.node ? Object.keys(nodes[rule.node].attributes) : [];
      const nodeAttr = (a) => rule.node ? nodes[rule.node].attributes[a] || null : null;
      for (const [k, e] of R.m) {
        if (!allowed.includes(k)) continue;
        const V = e.v;
        if ([...EDGE_RULE.counts, ...NODE_RULE.counts].includes(k)) { if (!int(V) || V.v < 0) err(V.at, 'badCount', { key: k }); else rule[k] = V.v; }
        else if (EDGE_RULE.flags.includes(k) && kind !== 'node') { if (!(bool(V) && V.v)) err(V.at, 'badFlag', { key: k }); else rule[k] = true; }
        else if (k === 'unique' && kind === 'node') {
          if (!str(V)) err(V.at, 'badType', { key: k, expected: word('attributeName') });
          else if (subjectOk && !nodeAttrs.includes(V.v)) err(V.at, 'unknownAttr', { name: V.v, hint: hint(V.v, nodeAttrs) });
          else rule.unique = V.v;
        }
        else if (k === 'same_attribute') {
          if (!str(V)) err(V.at, 'badType', { key: k, expected: word('attributeName') });
          else if (subjectOk && !edgeAttrs.includes(V.v)) err(V.at, 'unknownAttr', { name: V.v, hint: hint(V.v, edgeAttrs) });
          else rule.same_attribute = V.v;
        }
        else if (k === 'compare') {
          if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
          keys(V, ['from', 'to', 'op'], 'compare');
          for (const end of ['from', 'to']) {
            const X = get(V, end), types = edgeT ? edgeT[end] : [];
            if (!X) { err(V.at, 'missing', { key: end }); continue; }
            const each = attrsOfEach(types);
            if (!str(X)) err(X.at, 'badType', { key: end, expected: word('attributeName') });
            else if (subjectOk && !each.includes(X.v)) err(X.at, 'unknownAttr', { name: X.v, hint: hint(X.v, each) });
          }
          const op = get(V, 'op'); if (!op) err(V.at, 'missing', { key: 'op' }); else enumOf(op, OPS, 'op');
          rule.compare = plain(V);
        }
        else if (k === 'list') {
          const A = str(V) ? nodeAttr(V.v) : null;
          if (!str(V)) err(V.at, 'badType', { key: k, expected: word('attributeName') });
          else if (subjectOk && (!A || A.type !== 'list')) err(V.at, 'notList', { name: V.v, hint: hint(V.v, nodeAttrs.filter(a => nodeAttr(a).type === 'list')) });
          else rule.list = V.v;
          if (!R.m.has('min') && !R.m.has('max')) err(e.at, 'listMinMax');
        }
        else if (k === 'min' || k === 'max') { if (!R.m.has('list')) err(e.at, 'onlyWith', { key: k, other: 'list' }); else if (!int(V) || V.v < 0) err(V.at, 'badCount', { key: k }); else rule[k] = V.v; }
        else if (NODE_RULE.degree.includes(k)) {
          if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
          keys(V, ['edge', 'count'], k);
          const E = get(V, 'edge'), C = get(V, 'count');
          if (!E) err(V.at, 'missing', { key: 'edge' }); else if (!str(E) || !edges[E.v]) err(E.at, 'unknownEdge', { name: plain(E), hint: str(E) ? hint(E.v, edgeNames) : '' });
          if (!C) err(V.at, 'missing', { key: 'count' }); else if (!int(C) || C.v < 0) err(C.at, 'badCount', { key: 'count' });
          rule[k] = plain(V);
        }
        else if (k === 'from' || k === 'to') { const l = nodeList(V, k); if (l) rule[k] = l; }
        else if (k === 'where') {
          if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
          // on the rows of the list, the relation or the node
          let pool;
          if (R.m.has('list')) { const L = get(R, 'list'), A = str(L) ? nodeAttr(L.v) : null; pool = (A && A.of) || {}; }
          else if (kind === 'edge') pool = edgeT ? edgeT.attributes : {};
          else pool = rule.node ? nodes[rule.node].attributes : {};
          for (const [a, x] of V.m) {
            if (!pool[a]) { if (subjectOk) err(x.at, 'unknownAttr', { name: a, hint: hint(a, Object.keys(pool)) }); continue; }
            const vals = x.v.t === 'seq' ? x.v.a : [x.v];
            for (const y of vals) if (!valueOk(pool[a], y)) err(y.at, 'badValue', { name: a });
          }
          rule.where = plain(V);
        }
        else if (k === 'when') { enumOf(V, ['leaf', 'root'], 'when'); rule.when = plain(V); }
        else if (k === 'per') {
          enumOf(V, PERS, 'per');
          if (str(V) && (V.v === 'source' || V.v === 'target') && !R.m.has('same_attribute')) err(V.at, 'onlyWith', { key: 'per: ' + V.v, other: 'same_attribute' });
          rule.per = plain(V);
        }
        else if (k === 'severity') { enumOf(V, ['error', 'warning'], 'severity'); if (str(V)) rule.severity = V.v; }
        else if (k === 'message') {
          const known = (n) => {
            const m = /^(from|to)\.(.+)$/.exec(n);
            if (m) { const types = kind === 'edge' && edgeT ? [edgeT] : kind === 'edges' ? (rule.edges || []).map(x => edges[x]).filter(Boolean) : []; return types.some(t => attrsOfAll(t[m[1]]).has(m[2])); }
            return kind === 'edge' ? edgeAttrs.includes(n) : nodeAttrs.includes(n);
          };
          tpl(V, 'message', subjectOk ? known : () => true, kind === 'edge' ? edgeAttrs : nodeAttrs);
          rule.message = plain(V);
        }
      }
      if (R.m.has('same_attribute') && !R.m.has('per')) err(R.at, 'missing', { key: 'per' });
      rule.at = R.at;
      out.rules.push(rule);
    }

    /* layout (§7) */
    const layoutV = get(root, 'layout');
    out.layout = {};
    if (layoutV && !isMap(layoutV)) err(layoutV.at, 'badType', { key: 'layout', expected: word('map') });
    else if (layoutV) {
      const defaults = window.Layout ? Layout.defaultsFor(out.base) : {};
      const params = Object.keys(defaults).filter(k => k !== 'type' && k !== 'kind');
      const allAttrs = [...attrsOfAll(out.concrete.concat(Object.keys(nodes)))];
      for (const [k, e] of layoutV.m) {
        const V = e.v;
        if (params.includes(k)) {
          const d = defaults[k];
          const ok = d === null ? (V.t === 'string' || V.t === 'null') : typeof d === 'number' ? num(V) : typeof d === 'boolean' ? bool(V) : str(V);
          if (!ok) { err(V.at, 'badType', { key: k, expected: word(typeof d === 'number' ? 'number' : typeof d === 'boolean' ? 'boolean' : 'text') }); continue; }
          if (k === 'direction') { enumOf(V, DIRECTIONS, k); if (!DIRECTIONS.includes(V.v)) continue; }
          if (k === 'orient') { enumOf(V, ['vertical', 'horizontal'], k); if (!['vertical', 'horizontal'].includes(V.v)) continue; }
          out.layout[k] = V.v;
        } else if (k in LAYOUT_EXTRA) {
          const only = LAYOUT_EXTRA[k];
          if (only && !only.includes(out.extends)) { err(e.at, 'layoutNotFor', { key: k, base: only.join(', ') }); continue; }
          const attr = (X, key) => { if (!X) { err(V.at, 'missing', { key }); return; } if (!str(X)) err(X.at, 'badType', { key, expected: word('attributeName') }); else if (!allAttrs.includes(X.v)) err(X.at, 'unknownAttr', { name: X.v, hint: hint(X.v, allAttrs) }); };
          if (k === 'place') {
            if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
            keys(V, ['along', 'length', 'unit', 'scale'], k);
            attr(get(V, 'along'), 'along'); if (get(V, 'length')) attr(get(V, 'length'), 'length');
            enumOf(get(V, 'unit'), UNITS, 'unit');
            const sc = get(V, 'scale'); if (sc && !(num(sc) && sc.v > 0)) err(sc.at, 'badCount', { key: 'scale' });
          } else if (k === 'timescale') {
            if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
            keys(V, ['unit', 'header'], k);
            enumOf(get(V, 'unit'), UNITS, 'unit'); expect(get(V, 'header'), bool, 'header', 'boolean');
          } else attr(V, k);
          out.layout[k] = plain(V);
        } else {
          const others = window.Layout ? Object.keys(BASES).filter((b, i, all) => all.findIndex(x => BASES[x] === BASES[b]) === i && BASES[b] !== BASES[out.extends] && k !== 'type' && k !== 'kind' && k in Layout.defaultsFor(BASES[b])) : [];
          if (others.length) err(e.at, 'layoutNotFor', { key: k, base: others.join(', ') });
          else err(e.at, 'unknownKey', { key: k, where: 'layout', hint: hint(k, [...params, ...Object.keys(LAYOUT_EXTRA)]) });
        }
      }
    }

    /* themes (§8) */
    const themesV = get(root, 'themes');
    out.themes = {};
    if (themesV && !isMap(themesV)) err(themesV.at, 'badType', { key: 'themes', expected: word('map') });
    else if (themesV) {
      const names = [...themesV.m.keys()];
      const shapes = [...(window.Model ? Model.SHAPE_NAMES : []), 'Custom', 'compartments', 'computed'];
      const style = (S, keysAllowed, owner, attrs) => {
        if (!isMap(S)) { err(S.at, 'badType', { key: owner, expected: word('map') }); return; }
        keys(S, keysAllowed, owner);
        for (const [k, e] of S.m) {
          const V = e.v;
          if (k === 'shape') enumOf(V, shapes, k);
          else if (k === 'fill' || k === 'stroke') color(V, k);
          else if (['radius', 'width', 'headScale', 'tailScale'].includes(k)) { if (!(num(V) && V.v >= 0)) err(V.at, 'badCount', { key: k }); }
          else if (k === 'pattern') enumOf(V, PATTERNS, k);
          else if (k === 'head' || k === 'tail') enumOf(V, HEADS, k);
          else if (k === 'lineType') enumOf(V, LINE_TYPES, k);
          else if (k === 'join') expect(V, bool, k, 'boolean');
          else if (k === 'size') {
            if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
            keys(V, ['w', 'h'], k); for (const d of ['w', 'h']) { const X = get(V, d); if (X && !(num(X) && X.v > 0)) err(X.at, 'badCount', { key: d }); }
          } else if (k === 'font') {
            if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
            keys(V, FONT_KEYS, k);
            expect(get(V, 'family'), str, 'family', 'text');
            const sz = get(V, 'size'); if (sz && !(num(sz) && sz.v > 0)) err(sz.at, 'badCount', { key: 'size' });
            expect(get(V, 'bold'), bool, 'bold', 'boolean'); expect(get(V, 'italic'), bool, 'italic', 'boolean');
            color(get(V, 'color'), 'color');
          } else if (k === 'compartments') {
            // a list: "template" (one centred line; the first one bold), { list: attribute, row: template } or { text: template }
            if (!list(V)) { err(V.at, 'badType', { key: k, expected: word('list') }); continue; }
            for (const C of V.a) {
              if (str(C)) continue;
              if (!isMap(C)) { err(C.at, 'badType', { key: k, expected: word('map') }); continue; }
              keys(C, ['list', 'row', 'text', 'center'], k);
              const Lst = get(C, 'list'), Tx = get(C, 'text');
              if (!Lst && !Tx) err(C.at, 'missing', { key: 'list | text' });
              if (Lst) { if (!str(Lst) || !attrs[Lst.v]) err(Lst.at, 'unknownAttr', { name: plain(Lst), hint: str(Lst) ? hint(Lst.v, Object.keys(attrs)) : '' }); else if (attrs[Lst.v].type !== 'list') err(Lst.at, 'notList', { name: Lst.v }); }
              expect(get(C, 'row'), str, 'row', 'text'); expect(Tx, str, 'text', 'text'); expect(get(C, 'center'), bool, 'center', 'boolean');
            }
          } else if (k === 'computed') {
            if (!isMap(V)) { err(V.at, 'badType', { key: k, expected: word('map') }); continue; }
            keys(V, ['preset', 'source', 'props'], k);
            if (!V.m.has('preset') && !V.m.has('source')) err(V.at, 'missing', { key: 'preset | source' });
          } else if (k === 'when') {
            if (!list(V)) { err(V.at, 'badType', { key: k, expected: word('list') }); continue; }
            for (const W of V.a) {
              if (!isMap(W)) { err(W.at, 'badType', { key: k, expected: word('map') }); continue; }
              const IF = get(W, 'if');
              if (!IF) err(W.at, 'missing', { key: 'if' });
              else if (!isMap(IF)) err(IF.at, 'badType', { key: 'if', expected: word('map') });
              else for (const [a, x] of IF.m) {
                if (!attrs[a]) { err(x.at, 'unknownAttr', { name: a, hint: hint(a, Object.keys(attrs)) }); continue; }
                for (const y of x.v.t === 'seq' ? x.v.a : [x.v]) if (!valueOk(attrs[a], y)) err(y.at, 'badValue', { name: a });
              }
              const rest = { t: 'map', m: new Map([...W.m].filter(([kk]) => kk !== 'if')), at: W.at };
              style(rest, keysAllowed.filter(kk => kk !== 'when'), k, attrs);
            }
          }
        }
      };
      const themeParent = new Map();
      for (const [tn, e] of themesV.m) {
        if (!NAME.test(tn)) { err(e.at, 'badName', { name: tn }); continue; }
        const T = e.v;
        if (!isMap(T)) { err(T.at, 'badType', { key: tn, expected: word('map') }); continue; }
        keys(T, THEME_KEYS, tn);
        const X = get(T, 'extends');
        if (X) { if (!str(X) || !themesV.m.has(X.v) || X.v === tn) err(X.at, 'unknownTheme', { name: plain(X), hint: str(X) ? hint(X.v, names.filter(n => n !== tn)) : '' }); else themeParent.set(tn, { name: X.v, at: X.at }); }
        const N = get(T, 'nodes');
        if (N) { if (!isMap(N)) err(N.at, 'badType', { key: 'nodes', expected: word('map') }); else for (const [t, s] of N.m) { if (!nodes[t]) { err(s.at, 'unknownNode', { name: t, hint: hint(t, nodeNames) }); continue; } style(s.v, NODE_STYLE, t, nodes[t].attributes); } }
        const E = get(T, 'edges');
        if (E) { if (!isMap(E)) err(E.at, 'badType', { key: 'edges', expected: word('map') }); else for (const [t, s] of E.m) { if (!edges[t]) { err(s.at, 'unknownEdge', { name: t, hint: hint(t, edgeNames) }); continue; } style(s.v, EDGE_STYLE, t, edges[t].attributes); } }
        const P = get(T, 'ports');
        if (P) {
          if (!isMap(P)) err(P.at, 'badType', { key: 'ports', expected: word('map') });
          else for (const [t, s] of P.m) {
            if (!nodes[t]) { err(s.at, 'unknownNode', { name: t, hint: hint(t, nodeNames) }); continue; }
            if (!isMap(s.v)) { err(s.v.at, 'badType', { key: t, expected: word('map') }); continue; }
            for (const [port, side] of s.v.m) {
              if (!nodes[t].ports.includes(port)) err(side.at, 'unknownPort', { port, type: t, hint: hint(port, nodes[t].ports) });
              else enumOf(side.v, SIDES, port);
            }
          }
        }
        out.themes[tn] = plain(T);
      }
      // no cycles of extends between themes
      for (const tn of themeParent.keys()) {
        const seen = new Set([tn]); let cur = themeParent.get(tn);
        while (cur) { if (seen.has(cur.name)) { err(themeParent.get(tn).at, 'cycle', { name: tn }); break; } seen.add(cur.name); cur = themeParent.get(cur.name); }
      }
    }

    // sample: the diagram a new Script of this profile starts with (it should break no rule)
    const sample = get(root, 'sample');
    if (sample) {
      if (!isMap(sample)) err(sample.at, 'badType', { key: 'sample', expected: word('map') });
      else {
        keys(sample, ['nodes', 'edges'], 'sample');
        const S = { nodes: [], edges: [] }, ids = new Set();
        const sn = get(sample, 'nodes'), se = get(sample, 'edges');
        if (sn && !list(sn)) err(sn.at, 'badType', { key: 'nodes', expected: word('list') });
        if (sn && list(sn)) for (const N of sn.a) {
          if (!isMap(N)) { err(N.at, 'badType', { key: 'nodes', expected: word('map') }); continue; }
          keys(N, ['id', 'type', 'at', 'attrs', 'size'], 'sample.nodes');
          const T = get(N, 'type'), I = get(N, 'id'), A = get(N, 'at'), V = get(N, 'attrs'), Z = get(N, 'size');
          if (!T || !str(T) || !out.nodes || !out.nodes[T.v] || out.nodes[T.v].abstract) { err((T || N).at, 'unknownNode', { name: T ? plain(T) : '', hint: '' }); continue; }
          const at = A && list(A) && A.a.length === 2 && A.a.every(x => typeof x.v === 'number') ? A.a.map(x => x.v) : [0, 0];
          if (A && at === undefined) err(A.at, 'badType', { key: 'at', expected: '[x, y]' });
          const nid = I && str(I) ? I.v : 'n' + S.nodes.length; ids.add(nid);
          S.nodes.push({ id: nid, type: T.v, at, attrs: V && isMap(V) ? plain(V) : {}, size: Z && list(Z) && Z.a.length === 2 ? Z.a.map(x => +x.v) : null });
        }
        if (se && !list(se)) err(se.at, 'badType', { key: 'edges', expected: word('list') });
        if (se && list(se)) for (const E of se.a) {
          if (!isMap(E)) { err(E.at, 'badType', { key: 'edges', expected: word('map') }); continue; }
          keys(E, ['type', 'from', 'to', 'attrs'], 'sample.edges');
          const T = get(E, 'type'), F = get(E, 'from'), To = get(E, 'to'), V = get(E, 'attrs');
          if (!T || !str(T) || !out.edges || !out.edges[T.v]) { err((T || E).at, 'unknownEdge', { name: T ? plain(T) : '', hint: '' }); continue; }
          if (!F || !str(F) || !ids.has(F.v)) { err((F || E).at, 'missing', { key: 'from' }); continue; }
          const tos = To && str(To) ? [To.v] : To && list(To) ? To.a.map(x => x.v) : [];
          if (!tos.length || !tos.every(t => ids.has(t))) { err((To || E).at, 'missing', { key: 'to' }); continue; }
          S.edges.push({ type: T.v, from: F.v, to: tos, attrs: V && isMap(V) ? plain(V) : {} });
        }
        out.sample = S;
      }
    }
    const check = get(root, 'check');
    if (check && expect(check, str, 'check', 'text')) { // Lua: its lines count from the line after `check: |`
      out.check = check.v;
      const l = String(ctx.source || '').split('\n')[check.at.line - 1] || '', rest = l.slice(check.at.col - 1).trim();
      out.checkLine = /^[|>]/.test(rest) ? check.at.line + 1 : check.at.line;
    }
    return out;
  }

  /* ---------- reading ---------- */
  function parse(source) {
    const Y = window.YAML;
    if (!Y) throw new Error('Profile.parse before Profile.load');
    const errors = [], warnings = [];
    const lc = new Y.LineCounter();
    const doc = Y.parseDocument(String(source ?? ''), { lineCounter: lc, prettyErrors: false, uniqueKeys: true, version: '1.2', schema: 'core', strict: true });
    const pos = (off) => lc.linePos(off || 0);
    for (const e of doc.errors) {
      const at = pos(e.pos && e.pos[0]);
      errors.push({ line: at.line, col: at.col, code: e.code === 'DUPLICATE_KEY' ? 'dupKey' : 'yaml', message: e.code === 'DUPLICATE_KEY' ? tr('profile.e.dupKey') : tr('profile.e.yaml', { msg: String(e.message).split('\n')[0].replace(/ at line \d+, column \d+.*$/, '') }) });
    }
    let profile = null;
    if (!errors.length) {
      const ctx = { doc, lc, source: String(source ?? ''),
        err: (at, code, p) => errors.push({ line: at.line, col: at.col, code, message: tr('profile.e.' + code, p || {}) }),
        warn: (at, code, p) => warnings.push({ line: at.line, col: at.col, code, message: tr('profile.e.' + code, p || {}) }) };
      const root = doc.contents ? wrap(doc.contents, ctx) : { t: 'null', v: null, at: { line: 1, col: 1 } };
      profile = validate(root, ctx);
    }
    const byPlace = (a, b) => a.line - b.line || a.col - b.col;
    errors.sort(byPlace); warnings.sort(byPlace);
    return { ok: !errors.length && !!profile, profile: errors.length ? null : profile, errors, warnings };
  }
  // Results by language and text: a profile is read once (and again only when it or the language changes).
  const cache = new Map();
  async function check(source) {
    await load();
    const key = I18n.lang + '\u0000' + source;
    if (!cache.has(key)) { if (cache.size > 50) cache.clear(); cache.set(key, parse(source)); }
    return cache.get(key);
  }
  // The result for a text already read - or read now, if the library is already loaded (it is synchronous then).
  function cached(source) {
    const key = I18n.lang + '\u0000' + source;
    if (!cache.has(key) && window.YAML) { if (cache.size > 50) cache.clear(); cache.set(key, parse(source)); }
    return cache.get(key) || null;
  }
  // A translated text of a profile (`{ en, it }` or a plain text) in the language of the interface.
  const text = (t) => t && typeof t === 'object' ? (t[I18n.lang] ?? t.en ?? t.it ?? Object.values(t)[0] ?? '') : (t ?? '');

  /* ---------- the starting profile of a new Script ---------- */
  // The first test profile (docs/ANALISI_PROFILO_DOMINIO.md §4.1), with comments in the language of the interface.
  const TEMPLATE = {
    en: `# The profile of a Script complex object: the kinds of nodes and relations of the diagram,
# their attributes, the rules, the layout it inherits and how it looks.
# Language: docs/PROFILO_LINGUAGGIO.md
id: services
version: 1
name: { en: Service architecture, it: Architettura a servizi }
extends: hierarchical            # hierarchical, radial, orthogonal or activity

nodes:
  Component:                     # abstract: not in the palette, what services, databases and queues share
    abstract: true
    text: "{name}"
    attributes:
      name: { type: text, required: true, label: { en: Name, it: Nome } }
      criticality: { type: enum, values: [low, medium, high], default: medium, label: { en: Criticality, it: Criticità } }
  Service:
    extends: Component
    label: { en: Service, it: Servizio }
    ports: [in, out]
    attributes:
      replicas: { type: integer, min: 1, default: 1, label: { en: Replicas, it: Repliche } }
  Database:
    extends: Component
    label: { en: Database, it: Database }
    ports: [storage]
  Queue:
    extends: Component
    label: { en: Queue, it: Coda }
    ports: [in, out]

edges:
  calls:                         # a tree relation: it makes the levels
    from: [Service]
    to: [Service, Queue]
    label: "{protocol}"
    attributes:
      protocol: { type: enum, values: [http, grpc, amqp], default: http }
  reads:                         # drawn after the levels, it moves nothing
    from: [Service]
    to: [Database]
    role: cross-link
    ports: { from: out, to: storage }
  consumes:
    from: [Queue]
    to: [Service]
    role: cross-link

rules:
  - { edge: reads, max_per_source: 8 }
  - { edge: calls, acyclic: true, severity: warning, message: { en: "Calls go round in a circle", it: "Le chiamate girano in tondo" } }
  - { node: Component, unique: name }

layout:
  direction: TB
  rankSep: 70

themes:
  default:
    nodes:
      Component: { shape: Rectangle, radius: 6, fill: "#e8f0fe", stroke: "#3a5a8c" }
      Database: { shape: Cylinder, fill: "#fdf1dc" }
      Queue: { shape: Hexagon, fill: "#e3f5e6" }
      Service:
        when:
          - { if: { criticality: high }, fill: "#ffe0de", stroke: "#d70015", width: 2, font: { bold: true } }
    edges:
      calls: { head: filledArrow }
      reads: { head: openArrow, pattern: dash }
      consumes: { head: openArrow, pattern: dot }
    ports:
      Service: { in: top, out: bottom }
      Database: { storage: top }
      Queue: { in: left, out: right }
  print-bw:                      # for black and white printing: same rules, another look
    extends: default
    nodes:
      Component: { fill: "#ffffff", stroke: "#000000" }
`,
    it: `# Il profilo di un oggetto complesso Script: i tipi di nodo e di relazione del diagramma,
# i loro attributi, le regole, il layout che eredita e il suo aspetto.
# Linguaggio: docs/PROFILO_LINGUAGGIO.md
id: services
version: 1
name: { en: Service architecture, it: Architettura a servizi }
extends: hierarchical            # hierarchical, radial, orthogonal o activity

nodes:
  Component:                     # astratto: non è nella palette, raccoglie ciò che servizi, database e code hanno in comune
    abstract: true
    text: "{name}"
    attributes:
      name: { type: text, required: true, label: { en: Name, it: Nome } }
      criticality: { type: enum, values: [low, medium, high], default: medium, label: { en: Criticality, it: Criticità } }
  Service:
    extends: Component
    label: { en: Service, it: Servizio }
    ports: [in, out]
    attributes:
      replicas: { type: integer, min: 1, default: 1, label: { en: Replicas, it: Repliche } }
  Database:
    extends: Component
    label: { en: Database, it: Database }
    ports: [storage]
  Queue:
    extends: Component
    label: { en: Queue, it: Coda }
    ports: [in, out]

edges:
  calls:                         # relazione ad albero: fa i livelli
    from: [Service]
    to: [Service, Queue]
    label: "{protocol}"
    attributes:
      protocol: { type: enum, values: [http, grpc, amqp], default: http }
  reads:                         # disposta dopo i livelli, non sposta nulla
    from: [Service]
    to: [Database]
    role: cross-link
    ports: { from: out, to: storage }
  consumes:
    from: [Queue]
    to: [Service]
    role: cross-link

rules:
  - { edge: reads, max_per_source: 8 }
  - { edge: calls, acyclic: true, severity: warning, message: { en: "Calls go round in a circle", it: "Le chiamate girano in tondo" } }
  - { node: Component, unique: name }

layout:
  direction: TB
  rankSep: 70

themes:
  default:
    nodes:
      Component: { shape: Rectangle, radius: 6, fill: "#e8f0fe", stroke: "#3a5a8c" }
      Database: { shape: Cylinder, fill: "#fdf1dc" }
      Queue: { shape: Hexagon, fill: "#e3f5e6" }
      Service:
        when:
          - { if: { criticality: high }, fill: "#ffe0de", stroke: "#d70015", width: 2, font: { bold: true } }
    edges:
      calls: { head: filledArrow }
      reads: { head: openArrow, pattern: dash }
      consumes: { head: openArrow, pattern: dot }
    ports:
      Service: { in: top, out: bottom }
      Database: { storage: top }
      Queue: { in: left, out: right }
  print-bw:                      # per la stampa in bianco e nero: stesse regole, altro aspetto
    extends: default
    nodes:
      Component: { fill: "#ffffff", stroke: "#000000" }
`,
  };
  const template = () => TEMPLATE[I18n.lang] || TEMPLATE.en;
  // id, version and name of a profile from its top lines, without the YAML library (the Stencil lists the library with
  // it). A profile is read in full when it is used.
  function header(src) {
    const s = String(src || ''), line = (k) => { const m = s.match(new RegExp('^' + k + ':[ \\t]*(.*?)[ \\t]*(?:#.*)?$', 'm')); return m ? m[1] : null; };
    const unq = (v) => v.replace(/^(["'])(.*)\1$/, '$2');
    const id = line('id'), v = line('version'), n = line('name');
    let name = null;
    if (n) {
      const m = n.match(/^\{(.*)\}$/);
      if (m) { const parts = Object.fromEntries(m[1].split(',').map(x => x.split(':')).filter(x => x.length >= 2).map(([k, ...r]) => [k.trim(), unq(r.join(':').trim())])); name = parts[I18n.lang] || parts.en || Object.values(parts)[0] || null; }
      else name = unq(n);
    }
    return { id: id ? unq(id) : null, version: v && /^\d+$/.test(v) ? +v : 1, name: name || (id ? unq(id) : null) };
  }

  /* ---------- using a valid profile (phase 1: types and attributes on the objects of a Script) ---------- */
  // An attribute "has a value" for {?name: …}: not missing, not empty, not false, not an empty list.
  const hasValue = (v) => !(v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length));
  const show = (v) => Array.isArray(v) ? String(v.length) : typeof v === 'number' ? String(+v.toFixed(6)) : String(v ?? '');
  // The text of a template (§4.3 of the language) with these attribute values; get(name) may read "from.x" too.
  function render(tpl, get) {
    tpl = text(tpl);
    if (!tpl) return '';
    const val = typeof get === 'function' ? get : (k) => (get || {})[k];
    function run(i, nested) {
      let out = '';
      while (i < tpl.length) {
        const c = tpl[i];
        if (c === '{' && tpl[i + 1] === '{') { out += '{'; i += 2; continue; }
        if (c === '}' && tpl[i + 1] === '}' && !nested) { out += '}'; i += 2; continue; }
        if (c === '}' && nested) return [out, i + 1];
        if (c === '{' && tpl[i + 1] === '?') {
          const colon = tpl.indexOf(':', i + 2), name = tpl.slice(i + 2, colon).trim();
          const [inner, next] = run(colon + 1, true);
          if (hasValue(val(name))) out += inner; // the space after the colon is part of it: "{event}{?guard: [{guard}]}" → "click [ok]"
          i = next; continue;
        }
        if (c === '{') { const end = tpl.indexOf('}', i + 1); out += show(val(tpl.slice(i + 1, end).trim())); i = end + 1; continue; }
        out += c; i++;
      }
      return [out, i];
    }
    return run(0, false)[0];
  }
  // The single attribute a template shows by itself ("{name}"), or null: editing the text then edits that attribute.
  const soleAttribute = (tpl) => { const m = /^\{([A-Za-z_][\w-]*)\}$/.exec(String(text(tpl) || '').trim()); return m ? m[1] : null; };
  // The starting values of a type's attributes: their defaults (a copy).
  function defaults(type) {
    const out = {};
    for (const [k, a] of Object.entries((type && type.attributes) || {})) if (a.default !== undefined) out[k] = JSON.parse(JSON.stringify(a.default));
    return out;
  }
  // A value fitted to an attribute: undefined when it does not fit (and the attribute keeps no value).
  function fit(a, v) {
    if (v === undefined || v === null || v === '') return undefined;
    switch (a.type) {
      case 'text': return String(v);
      case 'number': case 'integer': {
        let n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
        if (!Number.isFinite(n)) return undefined;
        if (a.type === 'integer') n = Math.round(n);
        if (a.min !== undefined) n = Math.max(a.min, n);
        if (a.max !== undefined) n = Math.min(a.max, n);
        return n;
      }
      case 'boolean': return v === true || v === 'true';
      case 'enum': return (a.values || []).find(x => String(x) === String(v));
      case 'color': return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? String(v) : undefined;
      case 'date': { const s = String(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s ? s : undefined; }
      case 'list': return Array.isArray(v) ? v.filter(r => r && typeof r === 'object').map(r => { const o = {}; for (const [f, fa] of Object.entries(a.of || {})) { const x = fit(fa, r[f]); if (x !== undefined) o[f] = x; } return o; }) : undefined;
    }
    return undefined;
  }
  // The relation types a line from a node of type a to one of type b may have, in the order of the profile.
  const edgesFor = (P, a, b) => Object.values(P.edges).filter(e => e.from.includes(a) && e.to.includes(b)).map(e => e.name);
  // The type a node made from one of type a gets: the first concrete target of a tree relation from a (then of any).
  function childType(P, a) {
    for (const role of ['tree', null]) for (const e of Object.values(P.edges)) if (e.from.includes(a) && (!role || e.role === role) && e.to.length) return e.to[0];
    return null;
  }
  // The name of a type, in the language of the interface: its label, or its name.
  const typeLabel = (t) => t ? (t.label ? text(t.label) : t.name) : '';

  // The look of a node type in the profile's first theme (`default` if there is one), with what themes and types
  // inherit: { shape, radius, size: { w, h } } so far (phase 1; the rest of the themes is phase 3).
  function nodeLook(P, type) {
    const names = Object.keys(P.themes || {}), first = P.themes.default ? 'default' : names[0], chain = [];
    for (let t = first, n = 0; t && P.themes[t] && n < 20; t = P.themes[t].extends, n++) chain.unshift(P.themes[t]);
    const T = P.nodes[type], kinds = T ? [...T.ancestors].reverse().concat(type) : [];
    const out = {};
    for (const th of chain) for (const k of kinds) { const st = th.nodes && th.nodes[k]; if (st) for (const key of ['shape', 'radius', 'size']) if (st[key] !== undefined) out[key] = st[key]; }
    return out;
  }

  // The style a theme gives a node or a relation (phase 3): the theme and the themes it extends, from the farthest,
  // and in each of them the type's ancestors then the type, each followed by its `when` entries whose `if` holds for
  // attrs. Returns a flat map: shape, radius, size, fill, stroke, width, pattern, font {…}, head, tail, headScale,
  // tailScale, lineType, computed, compartments (colours still as written: "#rrggbb" or a role).
  function themeChain(P, theme) {
    const names = Object.keys(P.themes || {});
    let t = theme && P.themes[theme] ? theme : P.themes.default ? 'default' : names[0];
    const chain = [];
    for (let n = 0; t && P.themes[t] && n < 20; t = P.themes[t].extends, n++) chain.unshift(P.themes[t]);
    return chain;
  }
  function look(P, theme, kind, type, attrs = {}) {
    const out = {}, kinds = kind === 'edge' ? [type] : (P.nodes[type] ? [...P.nodes[type].ancestors].reverse().concat(type) : []);
    const put = (st) => { for (const [k, v] of Object.entries(st)) { if (k === 'when' || k === 'if') continue; out[k] = k === 'font' ? { ...(out.font || {}), ...v } : v; } };
    const holds = (IF) => Object.entries(IF || {}).every(([a, v]) => (Array.isArray(v) ? v : [v]).some(x => String(x) === String(attrs[a])));
    for (const th of themeChain(P, theme)) for (const k of kinds) {
      const st = th[kind === 'edge' ? 'edges' : 'nodes']?.[k]; if (!st) continue;
      put(st);
      for (const w of st.when || []) if (holds(w.if)) put(w);
    }
    return out;
  }
  // The style keys any theme of the profile sets for nodes or for relations, `when` included: the ones the app keeps
  // in line with the theme (a profile without themes leaves the style of its parts alone).
  function themedKeys(P, kind) {
    const out = new Set();
    const add = (st) => { for (const [k, v] of Object.entries(st)) { if (k === 'when') { for (const w of v || []) add(w); continue; } if (k === 'if') continue; if (k === 'font') for (const f of Object.keys(v || {})) out.add('font.' + f); else out.add(k); } };
    for (const th of Object.values(P.themes || {})) for (const st of Object.values(th[kind === 'edge' ? 'edges' : 'nodes'] || {})) add(st);
    return out;
  }
  // Where a theme puts the ports of a node type: { port: side }.
  function portSides(P, theme, type) {
    const out = {}, kinds = P.nodes[type] ? [...P.nodes[type].ancestors].reverse().concat(type) : [];
    for (const th of themeChain(P, theme)) for (const k of kinds) Object.assign(out, th.ports?.[k] || {});
    return out;
  }

  /* ---------- checking a diagram against its profile (phase 2) ---------- */
  // G: { nodes: [{ id, ptype, pattrs }], edges: [{ id, ptype, pattrs, from, to }] } - from and to are node ids or null.
  // Returns the problems: [{ ids, severity: 'error' | 'warning', message, code }], where ids are the objects it is
  // about (none: the whole diagram). Nothing is changed: the app marks and lists them.
  function problems(P, G) {
    const out = [], node = new Map(G.nodes.map(n => [n.id, n]));
    const add = (ids, severity, code, params, rule, ctx) => {
      let message = '';
      if (rule && rule.message) message = render(rule.message, (k) => { const m = /^(from|to)\.(.+)$/.exec(k); return m ? ((ctx && ctx[m[1]]) || {})[m[2]] : ((ctx && ctx.self) || {})[k]; });
      if (!message) message = tr('rule.' + code, params || {});
      out.push({ ids: [...new Set(ids)], severity, message, code });
    };
    const attrsOf = (x) => x.pattrs || {};
    const T = (n) => n && P.nodes[n.ptype] && !P.nodes[n.ptype].abstract ? P.nodes[n.ptype] : null;
    const label = (t) => typeLabel(t);
    // the objects themselves: types, attributes that must have a value, ends of the relations
    for (const n of G.nodes) {
      if (!n.ptype) { add([n.id], 'warning', 'untypedNode'); continue; }
      const t = P.nodes[n.ptype];
      if (!t) { add([n.id], 'error', 'unknownNode', { name: n.ptype }); continue; }
      if (t.abstract) { add([n.id], 'error', 'abstractNode', { name: label(t) }); continue; }
      for (const [k, a] of Object.entries(t.attributes)) if (a.required && !hasValue(attrsOf(n)[k])) add([n.id], 'error', 'required', { attr: text(a.label) || k, type: label(t) });
    }
    for (const e of G.edges) {
      if (!e.ptype) { add([e.id], 'warning', 'untypedEdge'); continue; }
      const t = P.edges[e.ptype];
      if (!t) { add([e.id], 'error', 'unknownEdge', { name: e.ptype }); continue; }
      const a = node.get(e.from), b = node.get(e.to);
      if (!a || !b) { add([e.id], 'error', 'freeEnd', { name: e.ptype }); continue; }
      if (T(a) && !t.from.includes(a.ptype)) add([e.id, a.id], 'error', 'badFrom', { name: e.ptype, type: label(T(a)) });
      if (T(b) && !t.to.includes(b.ptype)) add([e.id, b.id], 'error', 'badTo', { name: e.ptype, type: label(T(b)) });
      for (const [k, at] of Object.entries(t.attributes)) if (at.required && !hasValue(attrsOf(e)[k])) add([e.id], 'error', 'required', { attr: text(at.label) || k, type: e.ptype });
    }
    // the rules
    const matches = (attrs, where) => !where || Object.entries(where).every(([k, v]) => (Array.isArray(v) ? v : [v]).some(x => String(x) === String(attrs[k])));
    const concrete = (name) => Object.values(P.nodes).filter(t => !t.abstract && (t.name === name || t.ancestors.includes(name))).map(t => t.name);
    const treeOut = new Map(), treeIn = new Map();
    for (const e of G.edges) if (P.edges[e.ptype] && P.edges[e.ptype].role === 'tree' && node.has(e.from) && node.has(e.to)) { treeOut.set(e.from, (treeOut.get(e.from) || 0) + 1); treeIn.set(e.to, (treeIn.get(e.to) || 0) + 1); }
    const family = (name) => { const t = P.nodes[name]; if (!t) return name; const chain = [...t.ancestors].reverse().concat(name); return chain[1] || chain[0]; };
    const cmp = (x, y, op) => {
      const num = typeof x === 'number' && typeof y === 'number';
      const a = num ? x : String(x), b = num ? y : String(y);
      return op === '<' ? a < b : op === '<=' ? a <= b : op === '=' ? a === b : op === '!=' ? a !== b : op === '>=' ? a >= b : a > b;
    };
    for (const r of P.rules) {
      const sev = r.severity || 'error';
      if (r.edge || r.edges) {
        const types = r.edges || [r.edge];
        const es = G.edges.filter(e => types.includes(e.ptype) && node.has(e.from) && node.has(e.to)
          && (!r.from || r.from.includes(node.get(e.from).ptype)) && (!r.to || r.to.includes(node.get(e.to).ptype)) && matches(attrsOf(e), r.where));
        const ctxOf = (e) => ({ self: attrsOf(e), from: attrsOf(node.get(e.from)), to: attrsOf(node.get(e.to)) });
        const name = types.join(', ');
        for (const [end, key] of [['from', 'source'], ['to', 'target']]) {
          const max = r['max_per_' + key], min = r['min_per_' + key];
          if (max === undefined && min === undefined) continue;
          const by = new Map(); for (const e of es) { const k = e[end]; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
          if (max !== undefined) for (const [id, list] of by) if (list.length > max) add([id, ...list.map(e => e.id)], sev, 'max_per_' + key, { name, n: max, count: list.length }, r, ctxOf(list[0]));
          if (min !== undefined) {
            const kinds = r[end] || (r.edge ? P.edges[r.edge][end] : []);
            for (const n of G.nodes) if (kinds.includes(n.ptype) && (by.get(n.id) || []).length < min) add([n.id], sev, 'min_per_' + key, { name, n: min, count: (by.get(n.id) || []).length }, r, { self: attrsOf(n), from: attrsOf(n), to: attrsOf(n) });
          }
        }
        if (r.no_self) for (const e of es) if (e.from === e.to) add([e.id], sev, 'no_self', { name }, r, ctxOf(e));
        if (r.unique) { const seen = new Map(); for (const e of es) { const k = e.from + '>' + e.to; if (seen.has(k)) add([e.id, seen.get(k)], sev, 'unique_edge', { name }, r, ctxOf(e)); else seen.set(k, e.id); } }
        if (r.acyclic) { // the relations that lie on a cycle (Tarjan's strongly connected components)
          const adj = new Map(); for (const e of es) { if (!adj.has(e.from)) adj.set(e.from, []); adj.get(e.from).push(e.to); }
          let idx = 0; const index = new Map(), low = new Map(), stack = [], on = new Set(), comp = new Map();
          const visit = (v) => {
            index.set(v, idx); low.set(v, idx); idx++; stack.push(v); on.add(v);
            for (const w of adj.get(v) || []) { if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); } else if (on.has(w)) low.set(v, Math.min(low.get(v), index.get(w))); }
            if (low.get(v) === index.get(v)) { let w; do { w = stack.pop(); on.delete(w); comp.set(w, v); } while (w !== v); }
          };
          for (const v of adj.keys()) if (!index.has(v)) visit(v);
          const cyc = es.filter(e => e.from === e.to || comp.get(e.from) === comp.get(e.to));
          if (cyc.length) add(cyc.flatMap(e => [e.id, e.from, e.to]), sev, 'acyclic', { name }, r, ctxOf(cyc[0]));
        }
        if (r.same_family) for (const e of es) { const a = node.get(e.from), b = node.get(e.to); if (T(a) && T(b) && family(a.ptype) !== family(b.ptype)) add([e.id], sev, 'same_family', { name, from: label(T(a)), to: label(T(b)) }, r, ctxOf(e)); }
        if (r.same_attribute) {
          const end = r.per === 'target' ? 'to' : 'from', by = new Map();
          for (const e of es) { if (!by.has(e[end])) by.set(e[end], []); by.get(e[end]).push(e); }
          for (const list of by.values()) { const vals = new Set(list.map(e => JSON.stringify(attrsOf(e)[r.same_attribute] ?? null))); if (vals.size > 1) add(list.map(e => e.id), sev, 'same_attribute', { name, attr: r.same_attribute }, r, ctxOf(list[0])); }
        }
        if (r.compare) for (const e of es) {
          const x = attrsOf(node.get(e.from))[r.compare.from], y = attrsOf(node.get(e.to))[r.compare.to];
          if (hasValue(x) && hasValue(y) && !cmp(x, y, r.compare.op)) add([e.id, e.from, e.to], sev, 'compare', { from: r.compare.from, to: r.compare.to, op: r.compare.op }, r, ctxOf(e));
        }
      } else if (r.node) {
        const kinds = concrete(r.node), t = P.nodes[r.node];
        const ns = G.nodes.filter(n => kinds.includes(n.ptype) && (r.list || matches(attrsOf(n), r.where))
          && (r.when !== 'leaf' || !treeIn.get(n.id)) && (r.when !== 'root' || !treeOut.get(n.id))); // §6.3: a leaf has no tree relation coming in (from its children), a root none going out (to a parent)
        const name = label(t), self = (n) => ({ self: attrsOf(n) });
        // the scope: the whole diagram, or each container (per: container) - the top level and every node that holds others
        const scopes = r.per === 'container' ? [...new Set([null, ...G.nodes.map(n => n.parent || null)])].map(c => ({ c, ns: ns.filter(n => (n.parent || null) === c) })) : [{ c: null, ns }];
        for (const { c, ns: list } of scopes) {
          const where = c ? [c] : [];
          if (r.max_count !== undefined && list.length > r.max_count) add(list.map(n => n.id), sev, 'max_count', { type: name, n: r.max_count, count: list.length }, r, self(list[0]));
          if (r.min_count !== undefined && list.length < r.min_count) add(where, sev, 'min_count', { type: name, n: r.min_count, count: list.length }, r, { self: {} });
        }
        if (r.unique) for (const { ns } of scopes) { const by = new Map(); for (const n of ns) { const v = attrsOf(n)[r.unique]; if (!hasValue(v)) continue; const k = JSON.stringify(v); if (!by.has(k)) by.set(k, []); by.get(k).push(n); }
          for (const list of by.values()) if (list.length > 1) add(list.map(n => n.id), sev, 'unique_attr', { type: name, attr: text(t.attributes[r.unique]?.label) || r.unique, value: attrsOf(list[0])[r.unique] }, r, self(list[0])); }
        if (r.list) for (const n of ns) {
          const count = (Array.isArray(attrsOf(n)[r.list]) ? attrsOf(n)[r.list] : []).filter(x => matches(x || {}, r.where)).length; // `where` is on the rows here
          if ((r.min !== undefined && count < r.min) || (r.max !== undefined && count > r.max)) add([n.id], sev, r.min !== undefined && count < r.min ? 'list_min' : 'list_max', { attr: text(t.attributes[r.list]?.label) || r.list, n: r.min !== undefined && count < r.min ? r.min : r.max, count }, r, self(n));
        }
        for (const [k, end, dir] of [['min_incoming', 'to', 'min'], ['max_incoming', 'to', 'max'], ['min_outgoing', 'from', 'min'], ['max_outgoing', 'from', 'max']]) {
          const c = r[k]; if (!c) continue;
          for (const n of ns) {
            const count = G.edges.filter(e => e.ptype === c.edge && e[end] === n.id).length;
            if (dir === 'min' ? count < c.count : count > c.count) add([n.id], sev, k, { name: c.edge, n: c.count, count }, r, self(n));
          }
        }
      }
    }
    return out;
  }
  // Would a new relation from a to b (node objects) break an error rule? The message of the first broken rule, or ''.
  // The relation gets the first type the profile allows between them, as when it is drawn.
  function blocks(P, G, a, b) {
    if (!P.nodes[a.ptype] || !P.nodes[b.ptype]) return '';
    const type = edgesFor(P, a.ptype, b.ptype)[0];
    if (!type) return tr('rule.noRelation', { from: typeLabel(P.nodes[a.ptype]), to: typeLabel(P.nodes[b.ptype]) });
    const probe = { id: '\u0000probe', ptype: type, pattrs: defaults(P.edges[type]), from: a.id, to: b.id };
    const before = new Set(problems(P, G).filter(p => p.severity === 'error').map(p => p.message + '|' + p.code));
    const after = problems(P, { nodes: G.nodes, edges: [...G.edges, probe] }).filter(p => p.severity === 'error' && p.ids.includes(probe.id) && p.code !== 'required');
    const fresh = after.find(p => !before.has(p.message + '|' + p.code)) || after[0];
    return fresh ? fresh.message : '';
  }

  window.Profile = { load, parse, check, cached, text, template, header, BASES, problems, blocks, look, themedKeys, portSides, themeChain, nodeLook, render, soleAttribute, defaults, fit, hasValue, edgesFor, childType, typeLabel };
})();
