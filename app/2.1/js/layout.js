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

/* Segmento — automatic layout of a layer.
 *
 * A layer with `layer.layout = { type: 'hierarchical', … }` is laid out by the program: its shapes are the nodes, the
 * lines that join two of them are the edges. Hierarchical (Sugiyama) layout:
 *   1. cycles: the edges that close a loop are reversed for the computation (depth-first or greedy Eades heuristic);
 *   2. ranking: longest path (leaves aligned at the bottom), tight tree (sources pulled down next to their children) or
 *      network simplex (shortest total length of the edges);
 *   3. edges longer than one rank get invisible "dummy" nodes, which become the bends of the line;
 *   4. order inside each rank: barycentre sweeps that reduce the crossings; equal places keep the sibling order;
 *   5. coordinates: each rank packed with the node separation, nodes aligned (centre, left, right) to parents and children.
 * Per node: o.layoutOrder (order among siblings), o.layoutCollapsed
 * (descendants hidden: they get o.layoutHidden, with their lines).
 *
 * Radial layout: a root at the centre (the node with most connections, or one chosen by the user) and the others on
 * concentric rings by distance from it, along a spanning tree visited in sibling order. Each leaf gets an equal slice of
 * the angular span (360°, 180° or 90°), adjacent sub-trees are kept apart by a minimum angle, a parent sits in the middle
 * of its sub-tree. Rings are at least `radius` apart and grow when the nodes of a ring would touch. The text can stay
 * horizontal or follow the radius (the node is rotated: o.layoutRotated marks the rotation as the layout's).
 *
 * Orthogonal layout: a free graph (UML class diagrams, ontologies). The user places and joins the shapes as they like;
 * the layout keeps their corners on a grid (a shape dragged moves in grid steps) and routes every line with horizontal and vertical segments only, on the grid, around the shapes. Each end leaves its shape
 * from a port (line.fromPort / line.toPort) chosen by the port distribution: inputs and outputs on opposite sides (flow),
 * the side that faces the other node, or spread over the whole perimeter. The route is a cheapest path where a bend costs
 * the bend penalty, a segment closer than the minimum distance to another line (or running on it) costs much more, and
 * a crossing costs a little. With junction dots the lines leaving the same node share one port and one trunk, and a dot
 * marks where they split. Segments moved by hand are kept (line.layoutSegs: segment index → coordinate).
 *
 * Swimlanes: the lanes are header shapes of the layer (o.layoutLane 'lane', or 'pool' for a container of lanes:
 * lane.layoutPool), in o.layoutOrder; the program places them side by side (vertical lanes: columns, the flow goes
 * down; horizontal lanes: rows, the flow goes right, the header turned by 90°). A header can be edited (shape, text,
 * colours) but not moved: dragging it reorders the lanes. Every other node belongs to a lane (o.layoutLaneId, the
 * role / owner) at a place inside it (o.layoutPos: u across the lane, v along the flow from the top of its body):
 * moved by hand anywhere (the last laid out box is o.layoutAt), it joins the lane its centre is in and is kept inside
 * it. Activity diagrams: the nodes stay where they are put, the lines are routed orthogonally (or left free).
 * Sequence diagrams: a lane collapses to its lifeline, the nodes sit on it and only slide along it; a line between
 * two nodes whose spans overlap is a horizontal message. Lane size: fixed (or set by resizing the header), or
 * adaptive (as many nodes side by side as the lane holds). Headers at the start, or repeated on every page.
 *
 * Each layout is a strategy (phase F4): Layout.define(type, spec), here for these four, in its own module for the others
 * (js/gantt-app.js). The rest of the app asks Layout.of(layer) and does not compare the type. All but apply optional:
 *   defaults, apply(layer, L)                       the settings it starts from; puts the objects in place
 *   tree, lanes, free, reconnect, junctions         what it is: one root; lane headers; shapes placed by the user on a
 *                                                   grid (its lines are the layout's); line ends moved by hand; dots
 *   bounds(layer), frame(layer), fit(layer, w, h, L)  its box; its box when it draws past its objects; a given size
 *   owns(o, layer, L)                               does the layout place this object? (not moved by hand)
 *   signature(line), part(node), badge(layer, node)  what else it depends on; where the badge of a closed node goes
 *   back(h, ctx), front(h, ctx)                     what it draws behind and over its objects
 *   hit(target), press(target, e), textBox(o, h)    parts it draws that take the pointer; where a text is edited
 *   dragOf(objs, layerOf), snap(o, layer)           the steps of a drag, of a resize
 *   asShapes(h), expand                             what it draws, as ordinary shapes; also in a .graffle file
 *   ops, panel, params(L, kit), sliders, quiet, sync   the interface: its commands, its settings in the inspector
 */
(function () {
  'use strict';
  const M = window.Model;
  // The objects a layout works on: those of a layer, without the members of the complex objects placed in it (each lays
  // itself out), or the members of a complex object (a group with a layout of its own, seen as a layer: `layer.diagram`).
  const own = (layer) => layer.diagram || !window.Layout || !window.Layout.inDiagram ? layer.objects : layer.objects.filter(o => !window.Layout.inDiagram(o));

  const DEFAULTS = { type: 'hierarchical', direction: 'TB', rankSep: 60, nodeSep: 40, ranking: 'simplex', align: 'center', cycles: 'greedy' };
  const RADIAL = { type: 'radial', root: null, radius: 140, span: 360, gap: 6, rotation: 0, text: 'horizontal' };
  // direction: only for the 'flow' ports (inputs on the left, outputs on the right)
  // routing 'straight': a plain graph (a Script extending `graph`): the shapes stay where they are put, the lines are straight
  const ORTHO = { type: 'orthogonal', direction: 'LR', grid: 10, minDist: 10, bendPenalty: 3, jumps: 'arc', ports: 'sides', routing: 'orthogonal' };
  const SWIM = { type: 'swimlane', kind: 'activity', orient: 'vertical', sizing: 'fixed', laneSize: 200, headerSize: 40, routing: 'orthogonal', length: 300, pad: 20 };
  const TYPES = [['hierarchical', 'Gerarchico'], ['radial', 'Radiale'], ['orthogonal', 'Ortogonale'], ['swimlane', 'Corsie'], ['stack', 'Pila (Flexbox)'], ['grid', 'Griglia']];
  const strategies = new Map(), READY = [];
  function define(type, spec) { strategies.set(type, { type, ...spec }); if (!READY.includes(type)) READY.push(type); }
  const of = (layer) => layer && layer.layout && strategies.get(layer.layout.type) || null;
  const defaultsFor = (type) => strategies.get(type)?.defaults || DEFAULTS;
  const isHeader = (o) => !!o && o.type !== 'line' && (o.layoutLane === 'lane' || o.layoutLane === 'pool');

  const config = (layer) => layer && layer.layout && READY.includes(layer.layout.type) ? { ...defaultsFor(layer.layout.type), ...layer.layout } : null;

  /* ---------- graph of a layer ---------- */
  // Nodes: unlocked shapes and texts of the layer (a free text not joined to anything stays where it is). Edges: lines
  // between two nodes.
  function graph(layer) {
    const lines = own(layer).filter(o => o.type === 'line');
    const joined = new Set(lines.flatMap(l => [l.from, l.to]).filter(Boolean));
    // lane headers belong to the swimlane style: under any other style they are ordinary objects left where they are
    const swim = of(layer)?.lanes;
    const nodes = own(layer).filter(o => o.type !== 'line' && !o.locked && (!o.isText || joined.has(o.id)) && (swim || !isHeader(o)));
    const ids = new Set(nodes.map(n => n.id));
    // the role of a relation of a domain profile (js/app/script.js scriptEnforce): 'ignore' is out of the layout; 'cross' does
    // not make the tree of the hierarchical and radial styles, it is drawn after them from node to node
    const tree = !layer.layout || of(layer)?.tree;
    const joins = lines.filter(l => l.from && l.to && l.from !== l.to && ids.has(l.from) && ids.has(l.to) && l.layoutRole !== 'ignore');
    const edges = joins.filter(l => !(tree && l.layoutRole === 'cross')), cross = joins.filter(l => tree && l.layoutRole === 'cross');
    const out = {}, inc = {};
    nodes.forEach(n => { out[n.id] = []; inc[n.id] = []; });
    edges.forEach(e => { out[e.from].push(e.to); inc[e.to].push(e.from); });
    return { nodes, edges, cross, ids, out, inc, byId: Object.fromEntries(nodes.map(n => [n.id, n])) };
  }
  // Joined lines (layoutJoin, from a domain profile's theme: e.g. the AND refinements of a goal): the lines with the
  // same key meet in one point, half a level before their common end, marked with a dot, then go on together.
  function joinLines(layer, L, edges, byId) {
    const groups = new Map(), dots = [];
    for (const e of edges) if (e.layoutJoin) { if (!groups.has(e.layoutJoin)) groups.set(e.layoutJoin, []); groups.get(e.layoutJoin).push(e); }
    for (const list of groups.values()) {
      const b = byId[list[0].to]; if (list.length < 2 || !b || list.some(e => e.to !== b.id)) continue;
      const c = M.center(b), vert = vertical(L);
      const src = list.map(e => M.center(byId[e.from])), avg = src.reduce((t, p) => ({ x: t.x + p.x / src.length, y: t.y + p.y / src.length }), { x: 0, y: 0 });
      const J = vert ? { x: c.x, y: avg.y > c.y ? b.y + b.h + L.rankSep / 2 : b.y - L.rankSep / 2 } : { x: avg.x > c.x ? b.x + b.w + L.rankSep / 2 : b.x - L.rankSep / 2, y: c.y };
      J.x = Math.round(J.x * 100) / 100; J.y = Math.round(J.y * 100) / 100;
      for (const e of list) { const p = e.points; e.points = [...p.slice(0, -1), { ...J }, p[p.length - 1]]; e.lineType = 'straight'; }
      dots.push(J);
    }
    if (dots.length) layer.layout.junctions = dots; else delete layer.layout.junctions;
  }
  // Cross-links after the nodes are placed: straight from node to node (a hidden end hides the line).
  function routeCross(g) {
    for (const e of g.cross) {
      const a = g.byId[e.from], b = g.byId[e.to];
      if (a.layoutHidden || b.layoutHidden) { e.layoutHidden = true; continue; }
      delete e.layoutHidden;
      e.points = [M.center(a), M.center(b)]; if (e.lineType === 'bezier') e.lineType = 'curved';
    }
  }

  const vertical = (L) => L.direction === 'TB' || L.direction === 'BT';
  const orderKey = (L, n) => n.layoutOrder ?? (vertical(L) ? n.x + n.w / 2 : n.y + n.h / 2);
  const byOrder = (L) => (a, b) => orderKey(L, a) - orderKey(L, b);

  // Children / parents of a node, in sibling order.
  function children(layer, id) { const g = graph(layer), L = config(layer) || DEFAULTS; return (g.out[id] || []).map(i => g.byId[i]).sort(byOrder(L)); }
  function parents(layer, id) { const g = graph(layer), L = config(layer) || DEFAULTS; return (g.inc[id] || []).map(i => g.byId[i]).sort(byOrder(L)); }
  function siblings(layer, id) {
    const ps = parents(layer, id), g = graph(layer), L = config(layer) || DEFAULTS;
    if (!ps.length) return g.nodes.filter(n => !g.inc[n.id].length && !n.layoutHidden).sort(byOrder(L));
    return children(layer, ps[0].id);
  }

  /* ---------- collapsed sub-trees ---------- */
  // Hidden: descendants of a collapsed node that cannot be reached from the rest of the diagram without crossing it.
  function hiddenSet(g) {
    const below = new Set();
    const down = (id, seen) => g.out[id].forEach(t => { if (!seen.has(t)) { seen.add(t); down(t, seen); } });
    g.nodes.filter(n => n.layoutCollapsed).forEach(n => down(n.id, below));
    const reached = new Set(), stack = g.nodes.filter(n => !below.has(n.id) || !g.inc[n.id].length).map(n => n.id);
    stack.forEach(id => reached.add(id));
    while (stack.length) {
      const id = stack.pop(); if (g.byId[id].layoutCollapsed) continue;
      g.out[id].forEach(t => { if (!reached.has(t)) { reached.add(t); stack.push(t); } });
    }
    return new Set(g.nodes.filter(n => !reached.has(n.id)).map(n => n.id));
  }
  // How many nodes a collapsed node hides (for its badge).
  function hiddenBelow(layer, id) {
    const g = graph(layer), seen = new Set(), down = (i) => g.out[i].forEach(t => { if (!seen.has(t)) { seen.add(t); down(t); } });
    down(id);
    return [...seen].filter(i => g.byId[i].layoutHidden).length;
  }

  /* ---------- 1. cycles ---------- */
  function acyclic(L, nodes, edges) {
    const out = {}; nodes.forEach(n => { out[n.id] = []; });
    edges.forEach(e => out[e.from].push(e));
    const reversed = new Set();
    if (L.cycles === 'greedy') {
      // Eades–Lin–Smyth: sinks to the end, sources to the front, otherwise the node with the largest out − in
      const left = new Set(nodes.map(n => n.id)), head = [], tail = [];
      const depth = {}, roots = nodes.filter(n => !edges.some(e => e.to === n.id && e.from !== n.id)).map(n => n.id);
      roots.forEach(id => { depth[id] = 0; });
      for (const q = roots.slice(); q.length;) { const id = q.shift(); out[id].forEach(e => { if (depth[e.to] === undefined) { depth[e.to] = depth[id] + 1; q.push(e.to); } }); }
      nodes.forEach(n => { if (depth[n.id] === undefined) depth[n.id] = Infinity; });
      const deg = (id, dir) => edges.filter(e => left.has(e.from) && left.has(e.to) && (dir === 'out' ? e.from === id : e.to === id) && e.from !== e.to).length;
      const sorted = () => nodes.filter(n => left.has(n.id)).sort(byOrder(L)).map(n => n.id);
      while (left.size) {
        let changed = true;
        while (changed) {
          changed = false;
          for (const id of sorted()) if (!deg(id, 'out')) { tail.unshift(id); left.delete(id); changed = true; }
          for (const id of sorted()) if (left.has(id) && !deg(id, 'in')) { head.push(id); left.delete(id); changed = true; }
        }
        if (!left.size) break;
        // ties: the node nearest to the roots goes first, so the edge reversed is the one that really goes back
        const best = sorted().reduce((b, id) => { const d = deg(id, 'out') - deg(id, 'in'); return !b || d > b.d || (d === b.d && depth[id] < depth[b.id]) ? { id, d } : b; }, null);
        head.push(best.id); left.delete(best.id);
      }
      const pos = Object.fromEntries([...head, ...tail].map((id, i) => [id, i]));
      edges.forEach(e => { if (pos[e.from] > pos[e.to]) reversed.add(e.id); });
    } else {
      // depth first from the sources (then from whatever is left), in sibling order: an edge back to the path is reversed
      const state = {};
      const visit = (id) => {
        state[id] = 1;
        out[id].slice().sort((a, b) => orderKey(L, nodes.find(n => n.id === a.to)) - orderKey(L, nodes.find(n => n.id === b.to))).forEach(e => {
          if (state[e.to] === 1) reversed.add(e.id);
          else if (!state[e.to]) visit(e.to);
        });
        state[id] = 2;
      };
      const indeg = {}; nodes.forEach(n => { indeg[n.id] = 0; }); edges.forEach(e => { indeg[e.to]++; });
      nodes.slice().sort(byOrder(L)).filter(n => !indeg[n.id]).forEach(n => { if (!state[n.id]) visit(n.id); });
      nodes.slice().sort(byOrder(L)).forEach(n => { if (!state[n.id]) visit(n.id); });
    }
    return reversed;
  }

  /* ---------- 2. ranks ---------- */
  function ranks(L, nodes, dag) {
    const ids = nodes.map(n => n.id), succ = {}, pred = {};
    ids.forEach(id => { succ[id] = []; pred[id] = []; });
    dag.forEach(([a, b]) => { succ[a].push(b); pred[b].push(a); });
    // topological order
    const indeg = Object.fromEntries(ids.map(id => [id, pred[id].length])), topo = [], q = ids.filter(id => !indeg[id]);
    while (q.length) { const id = q.shift(); topo.push(id); succ[id].forEach(t => { if (--indeg[t] === 0) q.push(t); }); }
    const r = {};
    if (L.ranking === 'longest') {
      // every leaf on the last rank: rank = H − (longest path down to a leaf)
      const h = {};
      topo.slice().reverse().forEach(id => { h[id] = succ[id].length ? 1 + Math.max(...succ[id].map(t => h[t])) : 0; });
      const H = Math.max(0, ...Object.values(h));
      ids.forEach(id => { r[id] = (succ[id].length || pred[id].length) ? H - h[id] : 0; });
    } else {
      topo.forEach(id => { r[id] = pred[id].length ? 1 + Math.max(...pred[id].map(p => r[p])) : 0; });
      const pull = (id) => {
        const lo = pred[id].length ? Math.max(...pred[id].map(p => r[p])) + 1 : -Infinity;
        const hi = succ[id].length ? Math.min(...succ[id].map(s => r[s])) - 1 : Infinity;
        const d = pred[id].length - succ[id].length; // in − out: moving down lengthens the in-edges
        const v = d > 0 ? lo : d < 0 ? hi : r[id];
        if (Number.isFinite(v) && v !== r[id]) { r[id] = v; return true; }
        return false;
      };
      if (L.ranking === 'tight') {
        // compact tree: every node as high as it can go, so all the roots are on the first rank
      } else {
        // network simplex (by coordinate descent): each node moves to the place that shortens its edges the most
        for (let it = 0, moved = true; moved && it < 60; it++) { moved = false; topo.forEach(id => { if (pull(id)) moved = true; }); }
      }
    }
    const min = Math.min(0, ...Object.values(r).filter(Number.isFinite));
    ids.forEach(id => { r[id] = (Number.isFinite(r[id]) ? r[id] : 0) - min; });
    // rank_by of a domain profile: nodes with the same key share the deepest of their levels, and what follows them
    // moves down to stay below
    const keyed = nodes.filter(n => n.layoutRankKey != null);
    if (keyed.length) for (let it = 0, moved = true; moved && it < 50; it++) {
      moved = false;
      const deep = new Map(); keyed.forEach(n => deep.set(n.layoutRankKey, Math.max(deep.get(n.layoutRankKey) ?? 0, r[n.id])));
      keyed.forEach(n => { const v = deep.get(n.layoutRankKey); if (r[n.id] !== v) { r[n.id] = v; moved = true; } });
      topo.forEach(id => { const lo = pred[id].length ? 1 + Math.max(...pred[id].map(q => r[q])) : 0; if (r[id] < lo) { r[id] = lo; moved = true; } });
    }
    return r;
  }

  /* ---------- 4. order: crossing reduction ---------- */
  function crossings(rows, up) {
    let n = 0;
    for (let k = 1; k < rows.length; k++) {
      const pos = Object.fromEntries(rows[k].map((v, i) => [v.id, i])), es = [];
      rows[k - 1].forEach((v, i) => v.down.forEach(t => { if (pos[t] !== undefined) es.push([i, pos[t]]); }));
      for (let a = 0; a < es.length; a++) for (let b = a + 1; b < es.length; b++) if ((es[a][0] - es[b][0]) * (es[a][1] - es[b][1]) < 0) n++;
    }
    return n;
  }
  function order(L, rows, V) {
    const sweep = (dir) => {
      const range = dir > 0 ? rows.map((_, i) => i).slice(1) : rows.map((_, i) => i).slice(0, -1).reverse();
      for (const k of range) {
        const ref = rows[k - dir], pos = Object.fromEntries(ref.map((v, i) => [v.id, i]));
        const cur = Object.fromEntries(rows[k].map((v, i) => [v.id, i]));
        const bary = (v) => { const ns = (dir > 0 ? v.up : v.down).filter(id => pos[id] !== undefined); return ns.length ? ns.reduce((t, id) => t + pos[id], 0) / ns.length : cur[v.id]; };
        rows[k] = rows[k].map(v => ({ v, b: bary(v) })).sort((a, b) => a.b - b.b || a.v.key - b.v.key).map(x => x.v);
      }
    };
    // transposition: swap two neighbours of a rank when that removes crossings (small diagrams only)
    const small = rows.reduce((t, r) => t + r.length, 0) <= 250;
    const transpose = () => {
      for (let pass = 0, better = true; better && pass < 8; pass++) {
        better = false;
        for (const row of rows) for (let i = 0; i < row.length - 1; i++) {
          const before = crossings(rows); [row[i], row[i + 1]] = [row[i + 1], row[i]];
          if (crossings(rows) < before) better = true; else [row[i], row[i + 1]] = [row[i + 1], row[i]];
        }
      }
    };
    rows[0].sort((a, b) => a.key - b.key);
    sweep(1);
    if (small) transpose();
    let best = rows.map(r => r.slice()), bestN = crossings(rows);
    for (let it = 0; it < 6 && bestN; it++) {
      sweep(-1); sweep(1);
      if (small) transpose();
      const n = crossings(rows); if (n < bestN) { bestN = n; best = rows.map(r => r.slice()); }
    }
    return best;
  }

  /* ---------- 5. coordinates ---------- */
  // Least-squares placement of an ordered row with minimum gaps (pool-adjacent-violators on the left edges).
  function placeRow(row, target, sep) {
    const off = []; let acc = 0;
    row.forEach((v, i) => { off.push(acc); acc += v.w + (i < row.length - 1 ? sep(v, row[i + 1]) : 0); });
    const blocks = [];
    row.forEach((v, i) => {
      blocks.push({ sum: target[i] - off[i], n: 1, first: i });
      while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].n > blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n) {
        const b = blocks.pop(), a = blocks[blocks.length - 1]; a.sum += b.sum; a.n += b.n;
      }
    });
    blocks.forEach((b, k) => { const y = b.sum / b.n, end = k < blocks.length - 1 ? blocks[k + 1].first : row.length; for (let i = b.first; i < end; i++) row[i].x = y + off[i]; });
  }
  function coordinates(L, rows, V) {
    const sep = (a, b) => (a.dummy || b.dummy ? L.nodeSep / 2 : L.nodeSep);
    rows.forEach(row => { let x = 0; row.forEach((v, i) => { v.x = x; x += v.w + (i < row.length - 1 ? sep(v, row[i + 1]) : 0); }); });
    const anchor = (ns, mode) => {
      const l = Math.min(...ns.map(n => n.x)), r = Math.max(...ns.map(n => n.x + n.w));
      return mode === 'left' ? l : mode === 'right' ? r : (l + r) / 2;
    };
    const pass = (dir) => {
      const ks = dir > 0 ? rows.map((_, i) => i).slice(1) : rows.map((_, i) => i).slice(0, -1).reverse();
      for (const k of ks) {
        const row = rows[k], target = row.map(v => v.x);
        // children of the same parent are laid side by side and aligned as a block to the parent (or vice versa)
        const groups = new Map();
        row.forEach((v, i) => {
          const ns = (dir > 0 ? v.up : v.down).map(id => V[id]); if (!ns.length) return;
          const key = dir > 0 ? ns.slice().sort((a, b) => a.x - b.x)[0].id : 'self-' + v.id;
          if (!groups.has(key)) groups.set(key, { ns, items: [] });
          groups.get(key).items.push(i);
        });
        for (const { ns, items } of groups.values()) {
          const width = items.reduce((t, i, j) => t + row[i].w + (j ? sep(row[items[j - 1]], row[i]) : 0), 0);
          const a = anchor(ns, L.align);
          let x = L.align === 'left' ? a : L.align === 'right' ? a - width : a - width / 2;
          items.forEach((i, j) => { if (j) x += sep(row[items[j - 1]], row[i]); target[i] = x; x += row[i].w; });
        }
        placeRow(row, target, sep);
      }
    };
    for (let it = 0; it < 4; it++) { pass(1); pass(-1); }
    if (L.align !== 'center') pass(1);
    const min = Math.min(...rows.flat().map(v => v.x));
    rows.flat().forEach(v => { v.x -= min; });
  }

  /* ---------- the whole layout ---------- */
  // The visible nodes and edges, with the edges reversed to break the cycles.
  function prepare(layer, L) {
    const g = graph(layer), hidden = hiddenSet(g);
    const nodes = g.nodes.filter(n => !hidden.has(n.id)), edges = g.edges.filter(e => !hidden.has(e.from) && !hidden.has(e.to));
    const reversed = acyclic(L, nodes, edges);
    return { g, hidden, nodes, edges, reversed, dag: edges.map(e => reversed.has(e.id) ? [e.to, e.from] : [e.from, e.to]) };
  }
  // Rotations set by the radial layout ("text along the radius") are the layout's: undone when it no longer applies.
  function unrotate(objs) { objs.forEach(o => { if (o.layoutRotated) { delete o.rotation; delete o.layoutRotated; } }); }
  // What the orthogonal layout puts on its lines (ports, jumps, polyline): undone when another style (or none) applies.
  function unroute(objs) {
    objs.forEach(o => {
      if (o.type !== 'line') return;
      delete o.fromPort; delete o.toPort;
      if ('layoutOrig' in o) { const k = o.layoutOrig || {}; if (k.hops === undefined) delete o.hops; else o.hops = k.hops; if (k.lineType) o.lineType = k.lineType; delete o.layoutOrig; }
    });
  }
  // Everything an automatic layout leaves on the objects, removed (back to manual).
  function clear(layer) { unrotate(own(layer)); unroute(own(layer)); own(layer).forEach(o => { delete o.layoutHidden; delete o.layoutPinned; delete o.layoutMsgAt; }) } // layoutPinned: left by the former force-directed style
  function apply(layer) {
    const L = config(layer); if (!L) return false;
    const S = of(layer);
    if (!S.free) unroute(own(layer));
    return S.apply(layer, L);
  }
  function applyLayered(layer, L) {
    unrotate(own(layer));
    const { g, hidden, nodes, edges, reversed, dag } = prepare(layer, L);
    // hidden objects: the descendants of collapsed nodes and their lines
    own(layer).forEach(o => {
      const h = o.type === 'line' ? !!(hidden.has(o.from) || hidden.has(o.to)) : hidden.has(o.id);
      if (h) o.layoutHidden = true; else delete o.layoutHidden;
    });
    if (!nodes.length) return true;
    // sibling order: the first time, from where the nodes are
    nodes.slice().sort(byOrder(L)).forEach((n, i) => { if (n.layoutOrder == null) n.layoutOrder = i; });
    const vert = vertical(L);
    // top-left corner of the diagram: kept in the layout (it moves only with the frame), the first time where the nodes are
    if (!L.origin) { const b = M.bbox(nodes, () => null) || { x: 40, y: 40 }; layer.layout.origin = { x: Math.round(b.x), y: Math.round(b.y) }; }
    const origin = layer.layout.origin;
    const rank = ranks(L, nodes, dag);
    // virtual graph: real nodes plus a dummy per rank crossed by a long edge
    const V = {};
    nodes.forEach(n => { V[n.id] = { id: n.id, n, w: vert ? n.w : n.h, d: vert ? n.h : n.w, rank: rank[n.id], up: [], down: [], key: n.layoutOrder }; });
    const chains = {};
    edges.forEach((e, k) => {
      const [a, b] = dag[k]; if (rank[a] === rank[b]) return;
      let prev = a; const chain = [];
      for (let r = rank[a] + 1; r < rank[b]; r++) {
        const id = `${e.id}~${r}`; V[id] = { id, dummy: true, w: 0, d: 0, rank: r, up: [prev], down: [], key: V[a].key }; V[prev].down.push(id); prev = id; chain.push(id);
      }
      V[prev].down.push(b); V[b].up.push(prev);
      chains[e.id] = chain;
    });
    const rows = [];
    Object.values(V).forEach(v => { (rows[v.rank] = rows[v.rank] || []).push(v); });
    for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || [];
    const ordered = order(L, rows, V);
    coordinates(L, ordered, V);
    // ranks: bands as deep as their deepest node
    const depth = ordered.map(row => Math.max(0, ...row.map(v => v.d)));
    const total = depth.reduce((t, d) => t + d, 0) + L.rankSep * Math.max(0, ordered.length - 1);
    let at = 0; const band = depth.map(d => { const y = at; at += d + L.rankSep; return y; });
    const width = Math.max(...ordered.flat().map(v => v.x + v.w));
    const place = (v) => {
      let along = v.x, across = band[v.rank] + (depth[v.rank] - v.d) / 2;
      if (L.direction === 'BT' || L.direction === 'RL') across = total - across - v.d;
      return vert ? { x: origin.x + along, y: origin.y + across } : { x: origin.x + across, y: origin.y + along };
    };
    nodes.forEach(n => { const p = place(V[n.id]); n.x = Math.round(p.x * 100) / 100; n.y = Math.round(p.y * 100) / 100; });
    // lines: straight from node to node, bending at the dummies of long edges
    edges.forEach(e => {
      const pts = (chains[e.id] || []).map(id => place(V[id]));
      if (reversed.has(e.id)) pts.reverse();
      const a = M.center(g.byId[e.from]), b = M.center(g.byId[e.to]);
      e.points = [a, ...pts.map(p => ({ x: p.x, y: p.y })), b];
      if (e.lineType === 'bezier') e.lineType = 'curved';
    });
    joinLines(layer, L, edges, g.byId);
    routeCross(g);
    void width;
    return true;
  }

  /* ---------- radial ---------- */
  function markHidden(layer, hidden) {
    own(layer).forEach(o => {
      const h = o.type === 'line' ? !!(hidden.has(o.from) || hidden.has(o.to)) : hidden.has(o.id);
      if (h) o.layoutHidden = true; else delete o.layoutHidden;
    });
  }
  // The centre, always automatic: among the nodes no arrow points to (the roots of the tree: all nodes if every one is in
  // a cycle), the one with most connections (first in sibling order). A root chosen in older files is ignored.
  function rootOf(layer, L = config(layer)) {
    const g = graph(layer), hidden = hiddenSet(g), nodes = g.nodes.filter(n => !hidden.has(n.id));
    if (!nodes.length) return null;
    const deg = (n) => g.out[n.id].filter(i => !hidden.has(i)).length + g.inc[n.id].filter(i => !hidden.has(i)).length;
    const sources = nodes.filter(n => !g.inc[n.id].some(i => !hidden.has(i)));
    return (sources.length ? sources : nodes).slice().sort((a, b) => deg(b) - deg(a) || (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0))[0];
  }
  // Spanning tree from the root (edges in both directions; other components hang from the root as extra sub-trees).
  function radialTree(layer, L, root, nodes, edges) {
    const ids = new Set(nodes.map(n => n.id)), nb = {}, byId = Object.fromEntries(nodes.map(n => [n.id, n]));
    nodes.forEach(n => { nb[n.id] = []; });
    edges.forEach(e => { if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) { nb[e.from].push(e.to); nb[e.to].push(e.from); } });
    const ord = (a, b) => (byId[a].layoutOrder ?? 0) - (byId[b].layoutOrder ?? 0);
    const kids = {}, depth = { [root.id]: 0 }, seen = new Set([root.id]);
    const bfs = (start) => {
      const q = [start];
      while (q.length) {
        const id = q.shift(); kids[id] = [];
        for (const t of [...new Set(nb[id])].sort(ord)) if (!seen.has(t)) { seen.add(t); depth[t] = depth[id] + 1; kids[id].push(t); q.push(t); }
      }
    };
    bfs(root.id);
    for (const n of nodes.slice().sort((a, b) => ord(a.id, b.id))) if (!seen.has(n.id)) { seen.add(n.id); depth[n.id] = 1; kids[root.id].push(n.id); bfs(n.id); }
    return { kids, depth, byId };
  }
  const RAD = Math.PI / 180;
  // Angle (degrees, clockwise from 12 o'clock) of a node seen from the centre of the radial layout.
  function angleOf(layer, o) {
    const root = rootOf(layer); if (!root || root === o) return null;
    const a = M.center(root), b = M.center(o);
    return (Math.atan2(b.x - a.x, -(b.y - a.y)) / RAD + 360) % 360;
  }
  function applyRadial(layer, L) {
    const g = graph(layer), hidden = hiddenSet(g);
    markHidden(layer, hidden);
    const nodes = g.nodes.filter(n => !hidden.has(n.id)), edges = g.edges.filter(e => !hidden.has(e.from) && !hidden.has(e.to));
    if (!nodes.length) return true;
    nodes.slice().sort(byOrder(L)).forEach((n, i) => { if (n.layoutOrder == null) n.layoutOrder = i; });
    if (!L.origin) { const b = M.bbox(nodes, () => null) || { x: 40, y: 40 }; layer.layout.origin = { x: Math.round(b.x), y: Math.round(b.y) }; }
    const root = rootOf(layer, L), { kids, depth, byId } = radialTree(layer, L, root, nodes, edges);
    // leaves in visiting order; a gap between leaves of different parents (different sub-trees)
    const leaves = [], parentOf = {};
    const walk = (id) => { kids[id].forEach(k => { parentOf[k] = id; }); if (!kids[id].length && id !== root.id) leaves.push(id); kids[id].forEach(walk); };
    walk(root.id);
    const full = L.span >= 360, S = Math.min(360, Math.max(10, L.span));
    const theta = {};
    if (leaves.length) {
      const bound = leaves.map((id, i) => i > 0 && parentOf[id] !== parentOf[leaves[i - 1]] ? 1 : 0);
      const nb = bound.reduce((t, b) => t + b, 0) + (full && leaves.length > 1 && parentOf[leaves[0]] !== parentOf[leaves[leaves.length - 1]] ? 1 : 0);
      const slots = full ? leaves.length : Math.max(1, leaves.length - 1);
      const gap = Math.min(L.gap, (S * .5) / Math.max(1, nb));
      const unit = Math.max(0, S - nb * gap) / slots;
      const start = (full ? 0 : 180 - S / 2) + (+L.rotation || 0);
      let at = full ? unit / 2 : (leaves.length === 1 ? S / 2 : 0);
      leaves.forEach((id, i) => { if (i > 0) at += unit + bound[i] * gap; theta[id] = start + at; });
    }
    const mid = (id) => { if (theta[id] != null) return theta[id]; const ks = kids[id].map(mid); return (theta[id] = ks.length ? (ks[0] + ks[ks.length - 1]) / 2 : 0); };
    kids[root.id].forEach(mid);
    // rings: at least `radius` apart, larger when neighbouring nodes of the ring would overlap
    const ring = [], maxD = Math.max(0, ...Object.values(depth));
    const size = (n) => Math.hypot(n.w, n.h);
    let r = 0, prevHalf = size(root) / 2;
    for (let d = 1; d <= maxD; d++) {
      const on = nodes.filter(n => depth[n.id] === d).sort((a, b) => theta[a.id] - theta[b.id]);
      const half = Math.max(0, ...on.map(n => size(n) / 2));
      let need = r + Math.max(+L.radius || 0, prevHalf + half + 8);
      for (let i = 0; i < on.length; i++) {
        const a = on[i], b = on[(i + 1) % on.length]; if (a === b || (i === on.length - 1 && !full)) continue;
        let dt = (theta[b.id] - theta[a.id]) * RAD; if (dt <= 0) dt += 2 * Math.PI;
        const want = (size(a) + size(b)) / 2 * .8 + 6;
        if (dt > 1e-6) need = Math.max(need, want / (2 * Math.sin(Math.min(Math.PI / 2, dt / 2))));
      }
      ring[d] = r = need; prevHalf = half;
    }
    const centre = {};
    nodes.forEach(n => {
      const d = depth[n.id];
      if (!d) { centre[n.id] = { x: 0, y: 0 }; return; }
      const t = theta[n.id] * RAD;
      centre[n.id] = { x: ring[d] * Math.sin(t), y: -ring[d] * Math.cos(t) };
    });
    // text along the radius: the node turns with its angle, upside-down halves flipped to stay readable
    nodes.forEach(n => {
      if (L.text === 'radial' && n !== root) {
        let a = ((theta[n.id] - 90) % 360 + 360) % 360; if (a > 90 && a < 270) a -= 180; else if (a >= 270) a -= 360;
        n.rotation = Math.round(a * 100) / 100; n.layoutRotated = true;
      } else if (n.layoutRotated) { delete n.rotation; delete n.layoutRotated; }
    });
    // the diagram's top-left corner at the origin
    const minX = Math.min(...nodes.map(n => centre[n.id].x - n.w / 2)), minY = Math.min(...nodes.map(n => centre[n.id].y - n.h / 2));
    const o = layer.layout.origin;
    nodes.forEach(n => { n.x = Math.round((o.x + centre[n.id].x - n.w / 2 - minX) * 100) / 100; n.y = Math.round((o.y + centre[n.id].y - n.h / 2 - minY) * 100) / 100; });
    edges.forEach(e => { e.points = [M.center(byId[e.from]), M.center(byId[e.to])]; if (e.lineType === 'bezier') e.lineType = 'curved'; });
    routeCross(g);
    return true;
  }



  /* ---------- orthogonal ---------- */
  // Binary heap of [cost, state].
  function Heap() { const a = []; return {
    get size() { return a.length; },
    push(c, v) { a.push([c, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
    pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; },
  }; }
  const SIDES = { top: { nx: 0, ny: -1 }, bottom: { nx: 0, ny: 1 }, left: { nx: -1, ny: 0 }, right: { nx: 1, ny: 0 } };
  const flowSides = (L) => ({ TB: ['bottom', 'top'], BT: ['top', 'bottom'], LR: ['right', 'left'], RL: ['left', 'right'] })[L.direction] || ['bottom', 'top'];
  // A point of the box at fraction t (0…1) along one side.
  const sidePoint = (n, side, t) => side === 'top' ? { x: n.x + n.w * t, y: n.y } : side === 'bottom' ? { x: n.x + n.w * t, y: n.y + n.h } : side === 'left' ? { x: n.x, y: n.y + n.h * t } : { x: n.x + n.w, y: n.y + n.h * t };
  // Ports: for every visible edge, where it leaves its source and enters its target, with the outward direction.
  function assignPorts(L, nodes, edges, byId) {
    const ends = new Map(nodes.map(n => [n.id, []]));
    const [outSide, inSide] = flowSides(L), bus = L.jumps === 'dot';
    edges.forEach(e => {
      const a = byId[e.from], b = byId[e.to];
      ends.get(a.id).push({ e, which: 'from', self: a, other: b, out: true });
      ends.get(b.id).push({ e, which: 'to', self: b, other: a, out: false });
    });
    const ports = new Map(); // `${edge.id}:from|to` → { p, side, fx, fy }
    const facing = (self, other) => {
      const dx = (other.x + other.w / 2 - self.x - self.w / 2) / Math.max(1, self.w), dy = (other.y + other.h / 2 - self.y - self.h / 2) / Math.max(1, self.h);
      return Math.abs(dy) >= Math.abs(dx) ? (dy >= 0 ? 'bottom' : 'top') : (dx >= 0 ? 'right' : 'left');
    };
    const along = (side, o) => side === 'top' || side === 'bottom' ? o.x + o.w / 2 : o.y + o.h / 2;
    const snapT = (n, side, t) => { // the port on a grid line when the grid leaves room for it
      const g = +L.grid || 0; if (g <= 0) return t;
      const horiz = side === 'top' || side === 'bottom', start = horiz ? n.x : n.y, len = horiz ? n.w : n.h;
      const v = Math.round((start + len * t) / g) * g;
      return v > start + 1 && v < start + len - 1 ? (v - start) / len : t;
    };
    // a port of a domain profile's theme fixes the side of that end (e.layoutSides, js/app/script.js scriptEnforce)
    const fixed = (end) => end.e.layoutSides && end.e.layoutSides[end.which];
    for (const n of nodes) {
      const all = ends.get(n.id); if (!all.length) continue;
      const list = all.filter(end => !fixed(end));
      const put = (end, side, t) => { const q = sidePoint(n, side, t); ports.set(end.e.id + ':' + end.which, { p: q, side, fx: (q.x - n.x) / n.w, fy: (q.y - n.y) / n.h }); };
      if (L.ports === 'perimeter' && list.length) {
        // evenly round the box, in the order of the directions of the other ends, starting where the first one points
        const ang = (o) => Math.atan2(o.y + o.h / 2 - n.y - n.h / 2, o.x + o.w / 2 - n.x - n.w / 2);
        const sorted = list.slice().sort((a, b) => ang(a.other) - ang(b.other) || (a.e.id < b.e.id ? -1 : 1));
        const per = 2 * (n.w + n.h), k = sorted.length;
        // perimeter position of a direction: walk clockwise from the top-left corner
        const posOf = (a) => { const c = { x: n.x + n.w / 2 + Math.cos(a) * 1e4, y: n.y + n.h / 2 + Math.sin(a) * 1e4 }, b = M.boundaryPoint(n, c.x, c.y);
          if (Math.abs(b.y - n.y) < .5) return b.x - n.x; if (Math.abs(b.x - n.x - n.w) < .5) return n.w + b.y - n.y; if (Math.abs(b.y - n.y - n.h) < .5) return n.w + n.h + n.x + n.w - b.x; return 2 * n.w + n.h + n.y + n.h - b.y; };
        // the turn of the evenly spaced slots that puts each end nearest to the direction of its other node
        const target = sorted.map(e => posOf(ang(e.other))), circ = (u, v) => { const d = Math.abs(u - v) % per; return Math.min(d, per - d); };
        let start = 0, bestCost = Infinity;
        for (let j = 0; j < k; j++) {
          const st = target[j] - per * (j + .5) / k, c = target.reduce((t, v, i) => t + circ(st + per * (i + .5) / k, v), 0);
          if (c < bestCost - 1e-6) { bestCost = c; start = st; }
        }
        sorted.forEach((end, i) => {
          let d = ((start + per * (i + .5) / k) % per + per) % per;
          const corner = 6; // keep off the corners
          let side, t;
          if (d < n.w) { side = 'top'; t = d / n.w; } else if (d < n.w + n.h) { side = 'right'; t = (d - n.w) / n.h; } else if (d < 2 * n.w + n.h) { side = 'bottom'; t = 1 - (d - n.w - n.h) / n.w; } else { side = 'left'; t = 1 - (d - 2 * n.w - n.h) / n.h; }
          const len = side === 'top' || side === 'bottom' ? n.w : n.h, m = Math.min(.45, corner / len);
          put(end, side, Math.max(m, Math.min(1 - m, t)));
        });
        if (list.length === all.length) continue; // the fixed ends go on their sides below
      }
      const bySide = { top: [], bottom: [], left: [], right: [] };
      all.filter(fixed).forEach(end => bySide[fixed(end)].push(end));
      if (L.ports !== 'perimeter') list.forEach(end => { bySide[L.ports === 'sides' ? facing(n, end.other) : end.out ? outSide : inSide].push(end); });
      for (const [side, arr] of Object.entries(bySide)) {
        if (!arr.length) continue;
        arr.sort((a, b) => along(side, a.other) - along(side, b.other) || (a.e.id < b.e.id ? -1 : 1));
        // junction dots: the lines leaving a side share one port, and so do the lines entering it (a bus: e.g. the
        // subclasses' arrows into their superclass); without them the ends spread evenly along the side
        const outs = bus ? arr.filter(a => a.out) : [], ins = bus ? arr.filter(a => !a.out) : [], rest = bus ? [] : arr;
        const k = rest.length + (outs.length ? 1 : 0) + (ins.length ? 1 : 0);
        let i = 0;
        const slot = () => snapT(n, side, (++i) / (k + 1));
        if (outs.length) { const t = slot(); outs.forEach(end => put(end, side, t)); }
        if (ins.length) { const t = slot(); ins.forEach(end => put(end, side, t)); }
        rest.forEach(end => put(end, side, slot()));
      }
    }
    return ports;
  }
  let lastStats = null;
  function applyOrtho(layer, L) {
    if (L.routing === 'straight') { unroute(own(layer).filter(o => o.type === 'line' && 'layoutOrig' in o)); delete layer.layout.junctions; lastStats = null; return true; }
    const g = graph(layer), hidden = L.free ? new Set() : hiddenSet(g);
    const nodes = g.nodes.filter(n => !hidden.has(n.id)), edges = g.edges.filter(e => !hidden.has(e.from) && !hidden.has(e.to) && e.from !== e.to);
    const G = Math.max(1, +L.grid || 10), D = Math.max(0, +L.minDist || 0), bendCost = Math.max(0, +L.bendPenalty || 0) * G;
    // node corners on the grid (free graph: the size too, so all four corners are on it)
    nodes.forEach(n => { if (isHeader(n)) return; n.x = Math.round(n.x / G) * G; n.y = Math.round(n.y / G) * G; if (L.free) { n.w = Math.max(G, Math.round(n.w / G) * G); n.h = Math.max(G, Math.round(n.h / G) * G); } }); // lane headers are the swimlanes'
    // a line no longer joining two shapes (an end dragged off) is the user's again
    if (L.free) unroute(own(layer).filter(o => o.type === 'line' && !edges.includes(o) && 'layoutOrig' in o));
    const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
    const ports = assignPorts(L, nodes, edges, byId);
    // stub: from the port straight out to the first grid line at least the minimum distance away
    const stub = (pt) => { const { nx, ny } = SIDES[pt.side], d = Math.max(D, G / 2);
      const x = nx ? (nx > 0 ? Math.ceil((pt.p.x + d) / G) * G : Math.floor((pt.p.x - d) / G) * G) : pt.p.x;
      const y = ny ? (ny > 0 ? Math.ceil((pt.p.y + d) / G) * G : Math.floor((pt.p.y - d) / G) * G) : pt.p.y;
      return { x, y }; };
    const plan = edges.map(e => { const a = ports.get(e.id + ':from'), b = ports.get(e.id + ':to'); return { e, a, b, sa: stub(a), sb: stub(b) }; });
    // nets (junction dots): the lines sharing their start port, or else their end port, are one net and may share a trunk
    const pk = (id, pt) => `${id}|${Math.round(pt.p.x * 100)},${Math.round(pt.p.y * 100)}`, cnt = new Map(), bump = (k) => cnt.set(k, (cnt.get(k) || 0) + 1);
    plan.forEach(q => { bump('o' + pk(q.e.from, q.a)); bump('i' + pk(q.e.to, q.b)); });
    const netOf = new Map(plan.map(q => [q.e.id, L.jumps !== 'dot' ? 'e:' + q.e.id : cnt.get('o' + pk(q.e.from, q.a)) > 1 ? 'n:' + pk(q.e.from, q.a) : cnt.get('i' + pk(q.e.to, q.b)) > 1 ? 't:' + pk(q.e.to, q.b) : 'e:' + q.e.id]));
    // the routing grid: grid lines over the diagram (with a margin) plus the coordinates of the stubs
    const bb = M.bbox(nodes, () => null) || { x: 0, y: 0, w: 0, h: 0 }, pad = 4 * G + D;
    const x0 = Math.floor((bb.x - pad) / G) * G, x1 = Math.ceil((bb.x + bb.w + pad) / G) * G, y0 = Math.floor((bb.y - pad) / G) * G, y1 = Math.ceil((bb.y + bb.h + pad) / G) * G;
    const key = (v) => Math.round(v * 100) / 100;
    const XS = new Set(), YS = new Set();
    for (let x = x0; x <= x1; x += G) XS.add(key(x));
    for (let y = y0; y <= y1; y += G) YS.add(key(y));
    plan.forEach(q => { XS.add(key(q.sa.x)); XS.add(key(q.sb.x)); YS.add(key(q.sa.y)); YS.add(key(q.sb.y)); });
    const xs = [...XS].sort((a, b) => a - b), ys = [...YS].sort((a, b) => a - b), nx = xs.length, ny = ys.length;
    const xi = new Map(xs.map((v, i) => [v, i])), yi = new Map(ys.map((v, i) => [v, i]));
    // blocked points: inside a shape grown by the minimum distance
    // a container of a domain profile (layoutBox) holds other nodes: lines go in and out of it freely
    const inside = (x, y) => nodes.some(n => !n.layoutBox && x > n.x - D + .01 && x < n.x + n.w + D - .01 && y > n.y - D + .01 && y < n.y + n.h + D - .01);
    const blocked = new Uint8Array(nx * ny);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) blocked[i * ny + j] = inside(xs[i], ys[j]) ? 1 : 0;
    // segments already routed, by row / column: on it (crossing), near it (parallel closer than the minimum distance)
    const hOn = Array.from({ length: ny }, () => []), vOn = Array.from({ length: nx }, () => []), hNear = Array.from({ length: ny }, () => []), vNear = Array.from({ length: nx }, () => []);
    const near = (arr, v) => { const out = []; for (let k = 0; k < arr.length; k++) if (Math.abs(arr[k] - v) < Math.max(D, .01) - 1e-6 || Math.abs(arr[k] - v) < 1e-6) out.push(k); return out; };
    const record = (route, net) => {
      for (let k = 0; k < route.length - 1; k++) {
        const a = route[k], b = route[k + 1];
        if (Math.abs(a.y - b.y) < .01) { const s = { lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x), at: a.y, net }; const j = yi.get(key(a.y)); if (j != null) hOn[j].push(s); near(ys, a.y).forEach(j2 => hNear[j2].push(s)); }
        else { const s = { lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y), at: a.x, net }; const i = xi.get(key(a.x)); if (i != null) vOn[i].push(s); near(xs, a.x).forEach(i2 => vNear[i2].push(s)); }
      }
    };
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const dirOf = (side) => ({ right: 0, left: 1, bottom: 2, top: 3 })[side];
    const crossCost = G * 2, nearCost = G * 30, onCost = G * 200;
    let violations = 0, bends = 0, crossings = 0;
    const route = (q, net) => {
      const si = xi.get(key(q.sa.x)), sj = yi.get(key(q.sa.y)), ti = xi.get(key(q.sb.x)), tj = yi.get(key(q.sb.y));
      const start = (si * ny + sj) * 4 + dirOf(q.a.side), goalDir = dirOf(q.b.side) ^ 1; // arrive moving into the target
      const N4 = nx * ny * 4, dist = new Float64Array(N4).fill(Infinity), prev = new Int32Array(N4).fill(-1);
      const h = (i, j) => Math.abs(xs[i] - xs[ti]) + Math.abs(ys[j] - ys[tj]);
      const heap = Heap(); dist[start] = 0; heap.push(h(si, sj), start);
      let end = -1;
      while (heap.size) {
        const [, st] = heap.pop(), d0 = dist[st], cell = st >> 2, dir = st & 3, i = (cell / ny) | 0, j = cell % ny;
        if (i === ti && j === tj) { end = st; if (dir === goalDir) break; }
        for (let nd = 0; nd < 4; nd++) {
          if (nd === (dir ^ 1)) continue; // no U-turn
          const i2 = i + DIRS[nd][0], j2 = j + DIRS[nd][1];
          if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
          const isEnd = i2 === ti && j2 === tj;
          if (blocked[i2 * ny + j2] && !isEnd) continue;
          const mx = (xs[i] + xs[i2]) / 2, my = (ys[j] + ys[j2]) / 2;
          if (inside(mx, my) && !blocked[i * ny + j]) continue; // a step through a shape (a point already inside may get out)
          const horiz = nd < 2, len = horiz ? Math.abs(xs[i2] - xs[i]) : Math.abs(ys[j2] - ys[j]);
          let c = len + (nd !== dir ? bendCost : 0);
          const lo = horiz ? Math.min(xs[i], xs[i2]) : Math.min(ys[j], ys[j2]), hi = horiz ? Math.max(xs[i], xs[i2]) : Math.max(ys[j], ys[j2]);
          for (const sg of horiz ? hNear[j] : vNear[i]) {
            if (Math.min(hi, sg.hi) - Math.max(lo, sg.lo) <= .01) continue;
            if (sg.net === net) { c -= len * .5; continue; } // the same net may share the trunk
            c += Math.abs(sg.at - (horiz ? ys[j] : xs[i])) < .01 ? onCost : nearCost;
          }
          for (const sg of horiz ? vOn[i2] : hOn[j2]) { // crossing at the point we arrive on
            const v = horiz ? ys[j2] : xs[i2];
            if (sg.net !== net && v > sg.lo + .01 && v < sg.hi - .01) c += crossCost;
          }
          const st2 = (i2 * ny + j2) * 4 + nd, d2 = d0 + Math.max(.01, c);
          if (d2 < dist[st2]) { dist[st2] = d2; prev[st2] = st; heap.push(d2 + h(i2, j2), st2); }
        }
      }
      if (end < 0) return null;
      // the best arrival at the target, a final turn into it counted as a bend
      let best = -1, bc = Infinity; const tc = (ti * ny + tj) * 4;
      for (let d = 0; d < 4; d++) { const c = dist[tc + d] + (d === goalDir ? 0 : bendCost); if (c < bc) { bc = c; best = tc + d; } }
      const pts = []; for (let st = best; st >= 0; st = prev[st]) { const cell = st >> 2; pts.push({ x: xs[(cell / ny) | 0], y: ys[cell % ny] }); }
      return pts.reverse();
    };
    // shorter lines first: they take the direct ways, longer ones go round
    const order = plan.slice().sort((p, q) => (Math.abs(p.sa.x - p.sb.x) + Math.abs(p.sa.y - p.sb.y)) - (Math.abs(q.sa.x - q.sb.x) + Math.abs(q.sa.y - q.sb.y)) || (p.e.id < q.e.id ? -1 : 1));
    const simplify = (r) => { const out = []; r.forEach(p => { if (out.length && Math.abs(out[out.length - 1].x - p.x) < .01 && Math.abs(out[out.length - 1].y - p.y) < .01) return; out.push({ x: p.x, y: p.y }); });
      for (let k = out.length - 2; k > 0; k--) { const a = out[k - 1], b = out[k], c = out[k + 1]; if ((Math.abs(a.x - b.x) < .01 && Math.abs(b.x - c.x) < .01) || (Math.abs(a.y - b.y) < .01 && Math.abs(b.y - c.y) < .01)) out.splice(k, 1); }
      return out; };
    const junctions = [];
    for (const q of order) {
      const e = q.e, net = netOf.get(e.id);
      const mid = route(q, net) || [q.sa, { x: q.sb.x, y: q.sa.y }, q.sb];
      let r = simplify([q.a.p, ...mid, q.b.p]);
      // segments moved by hand: kept when the route still has that segment with the same direction (not the end stubs)
      for (const [k, v] of Object.entries(e.layoutSegs || {})) {
        const i = +k; if (i < 1 || i > r.length - 3) continue;
        const a = r[i], b = r[i + 1];
        if (Math.abs(a.y - b.y) < .01) { a.y = b.y = v; } else { a.x = b.x = v; }
      }
      record(r, net);
      if (!('layoutOrig' in e)) e.layoutOrig = { hops: e.hops, lineType: e.lineType };
      e.points = r; e.lineType = 'straight'; delete e.ortho; e.hops = L.jumps === 'arc' || L.jumps === 'gap' ? L.jumps : 'none';
      delete e.fromMagnet; delete e.toMagnet;
      e.fromPort = { fx: q.a.fx, fy: q.a.fy }; e.toPort = { fx: q.b.fx, fy: q.b.fy };
      bends += Math.max(0, r.length - 2);
    }
    // quality: lines of different nets running closer than the minimum distance, and crossings
    const segs = []; plan.forEach(q => { const r = q.e.points, net = netOf.get(q.e.id); for (let k = 0; k < r.length - 1; k++) segs.push({ a: r[k], b: r[k + 1], net, h: Math.abs(r[k].y - r[k + 1].y) < .01 }); });
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      const s1 = segs[i], s2 = segs[j]; if (s1.net === s2.net) continue;
      if (s1.h === s2.h) {
        const at1 = s1.h ? s1.a.y : s1.a.x, at2 = s2.h ? s2.a.y : s2.a.x, l1 = s1.h ? [s1.a.x, s1.b.x] : [s1.a.y, s1.b.y], l2 = s2.h ? [s2.a.x, s2.b.x] : [s2.a.y, s2.b.y];
        const ov = Math.min(Math.max(...l1), Math.max(...l2)) - Math.max(Math.min(...l1), Math.min(...l2));
        if (ov > .01 && Math.abs(at1 - at2) < D - .01) violations++;
      } else {
        const hS = s1.h ? s1 : s2, vS = s1.h ? s2 : s1, x = vS.a.x, y = hS.a.y;
        if (x > Math.min(hS.a.x, hS.b.x) + .01 && x < Math.max(hS.a.x, hS.b.x) - .01 && y > Math.min(vS.a.y, vS.b.y) + .01 && y < Math.max(vS.a.y, vS.b.y) - .01) crossings++;
      }
    }
    // junction dots: where lines of the same net part
    if (L.jumps === 'dot') {
      // a net into one port is walked from that port: the routes reversed
      const byNet = new Map(); plan.forEach(q => { const k = netOf.get(q.e.id); if (k.startsWith('e:')) return; if (!byNet.has(k)) byNet.set(k, []); byNet.get(k).push(k.startsWith('t:') ? q.e.points.slice().reverse() : q.e.points); });
      for (const rs of byNet.values()) for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i], b = rs[j]; let k = 0;
        const onSeg = (p, r) => { for (let m = 0; m < r.length - 1; m++) { const u = r[m], v = r[m + 1]; if (Math.abs(u.x - v.x) < .01 ? Math.abs(p.x - u.x) < .01 && p.y >= Math.min(u.y, v.y) - .01 && p.y <= Math.max(u.y, v.y) + .01 : Math.abs(p.y - u.y) < .01 && p.x >= Math.min(u.x, v.x) - .01 && p.x <= Math.max(u.x, v.x) + .01) return true; } return false; };
        // the last point of a that still lies on b's path, walking from the shared start
        let split = null;
        for (k = 1; k < a.length; k++) { if (onSeg(a[k], b)) split = a[k]; else { // the split is along the segment a[k-1]→a[k]: last point of it on b
            const u = a[k - 1], v = a[k], steps = 40; for (let t = 1; t <= steps; t++) { const p = { x: u.x + (v.x - u.x) * t / steps, y: u.y + (v.y - u.y) * t / steps }; if (onSeg(p, b)) split = p; else break; }
            break; } }
        if (split && Math.hypot(split.x - a[0].x, split.y - a[0].y) > .5 && !junctions.some(p => Math.hypot(p.x - split.x, p.y - split.y) < .5)) junctions.push({ x: Math.round(split.x * 100) / 100, y: Math.round(split.y * 100) / 100 });
      }
    }
    layer.layout.junctions = junctions.length ? junctions : undefined; if (!junctions.length) delete layer.layout.junctions;
    lastStats = { bends, violations, crossings };
    return true;
  }
  // Compaction: the empty bands between the shapes (columns, then rows) shrink to a small margin; the shapes keep their
  // order and their alignments, so no line gets new bends from it.
  function compact(layer) {
    const L = config(layer); if (!L || L.type !== 'orthogonal') return false;
    const G = Math.max(1, +L.grid || 10), D = Math.max(0, +L.minDist || 0), gap = Math.max(4 * G, Math.ceil((2 * D + 2 * G) / G) * G);
    const nodes = graph(layer).nodes;
    for (const [p, s] of [['x', 'w'], ['y', 'h']]) {
      const sorted = nodes.slice().sort((a, b) => a[p] - b[p]), shift = new Map();
      let end = -Infinity, total = 0;
      sorted.forEach(n => { if (end > -Infinity && n[p] - end > gap) total += Math.floor((n[p] - end - gap) / G) * G; shift.set(n, total); end = Math.max(end, n[p] + n[s]); });
      nodes.forEach(n => { n[p] -= shift.get(n); });
    }
    apply(layer);
    return true;
  }
  const stats = () => lastStats;

  /* ---------- swimlanes ---------- */
  // Lanes in order, pools expanded into their lanes (a pool without lanes is laid out as a lane of its own); groups:
  // the pools with their lanes; top: the pools and the lanes outside pools, in order.
  const byLaneOrder = (a, b) => (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0) || (a.id < b.id ? -1 : 1);
  function laneList(layer) {
    const hs = own(layer).filter(isHeader), pools = hs.filter(o => o.layoutLane === 'pool'), lanes = hs.filter(o => o.layoutLane === 'lane');
    const poolIds = new Set(pools.map(p => p.id));
    const top = [...pools, ...lanes.filter(l => !poolIds.has(l.layoutPool))].sort(byLaneOrder);
    const flat = [], groups = [];
    top.forEach(t => {
      const inner = t.layoutLane === 'pool' ? lanes.filter(l => l.layoutPool === t.id).sort(byLaneOrder) : [];
      if (inner.length) { groups.push({ pool: t, lanes: inner }); inner.forEach(l => flat.push({ lane: l, pool: t })); }
      else flat.push({ lane: t, pool: null });
    });
    return { flat, groups, top, hasPool: groups.length > 0 };
  }
  // The headers a header is reordered among: the lanes of its pool, or the pools and lanes outside pools.
  function laneSiblings(layer, h) {
    const list = laneList(layer), g = h.layoutLane === 'lane' && list.groups.find(x => x.pool.id === h.layoutPool);
    return g ? g.lanes : list.top;
  }
  // Box of a shape turned by a multiple of 90° (as drawn).
  const turned = (b, rot) => { const r = (((rot || 0) % 180) + 180) % 180; if (Math.abs(r - 90) > 1) return { x: b.x, y: b.y, w: b.w, h: b.h }; const cx = b.x + b.w / 2, cy = b.y + b.h / 2; return { x: cx - b.h / 2, y: cy - b.w / 2, w: b.h, h: b.w }; };
  const textWidth = (o) => Math.max(0, ...String(o.text || '').split('\n').map(t => t.length)) * (+(o.font && o.font.size) || 12) * .6;
  function applySwim(layer, L) {
    unrotate(own(layer).filter(o => !isHeader(o)));
    own(layer).forEach(o => { delete o.layoutHidden; });
    const list = laneList(layer); if (!list.flat.length) return true;
    const vert = L.orient !== 'horizontal', seq = L.kind === 'sequence', pad = Math.max(0, +L.pad || 0);
    const A = (b) => vert ? { s: b.x, e: b.x + b.w } : { s: b.y, e: b.y + b.h }, F = (b) => vert ? { s: b.y, e: b.y + b.h } : { s: b.x, e: b.x + b.w };
    const across = (n) => vert ? n.w : n.h, along = (n) => vert ? n.h : n.w;
    const g = graph(layer), nodes = g.nodes.filter(n => !isHeader(n));
    const headers = [...list.flat.map(f => f.lane), ...list.groups.map(x => x.pool)];
    // sequence: a header detached from its neighbours sits inside its lane with a margin on both sides
    const inset = (h) => seq && h.layoutLane === 'lane' && h.layoutLaneInset ? 16 : 0;
    // a header resized by hand: its lane keeps that size (or all lanes, constant size), all headers that thickness
    let H = Math.max(10, +L.headerSize || 40);
    headers.forEach(h => {
      const at = h.layoutAt; if (!at || (Math.abs(h.w - at.w) < .5 && Math.abs(h.h - at.h) < .5)) return;
      if (h.layoutLane === 'lane' && Math.abs(h.w - at.w) >= .5) { const w = Math.max(20, Math.round(h.w + 2 * inset(h))); if (L.sizing === 'constant') layer.layout.laneSize = w; else h.layoutLaneSize = w; }
      if (Math.abs(h.h - at.h) >= .5) { const standalone = !list.flat.find(f => f.lane === h)?.pool && list.hasPool && h.layoutLane === 'lane'; H = Math.max(10, Math.round(standalone ? h.h / 2 : h.h)); layer.layout.headerSize = H; }
    });
    // where the lanes are now (as last laid out): a node moved by hand joins the lane its centre is in
    const nowBox = (h) => h.layoutAt ? turned(h.layoutAt, h.layoutRotated ? h.rotation : 0) : M.bbox([h], () => null);
    const prev = list.flat.map(f => ({ id: f.lane.id, ...A(nowBox(f.lane)) })), prevBody = Math.max(...list.flat.map(f => F(nowBox(f.lane)).e - (+f.lane.layoutCreated || 0)));
    if (!L.origin) { const b = M.bbox(headers, () => null); layer.layout.origin = { x: Math.round(b.x), y: Math.round(b.y) }; }
    const laneIds = new Set(prev.map(p => p.id));
    nodes.forEach(n => {
      const at = n.layoutAt, moved = !at || Math.abs(n.x - at.x) > .01 || Math.abs(n.y - at.y) > .01 || !laneIds.has(n.layoutLaneId) || !n.layoutPos;
      if (!moved) return;
      const c = (A(n).s + A(n).e) / 2;
      let best = prev[0], bd = Infinity;
      prev.forEach(p => { const d = c < p.s ? p.s - c : c > p.e ? c - p.e : 0; if (d < bd - 1e-9) { bd = d; best = p; } });
      n.layoutLaneId = best.id; n.layoutPos = { u: Math.round(A(n).s - best.s), v: Math.round(F(n).s - prevBody) };
    });
    // lane sizes
    const inLane = new Map(prev.map(p => [p.id, []])); nodes.forEach(n => inLane.get(n.layoutLaneId).push(n));
    const minW = (h) => Math.max(60, textWidth(h) + 2 * pad);
    const widths = list.flat.map(f => {
      const ns = inLane.get(f.lane.id), fixed = (L.sizing === 'constant' ? 0 : +f.lane.layoutLaneSize) || +L.laneSize || 200;
      if (L.sizing !== 'adaptive') return Math.round(fixed);
      if (seq) return Math.round(Math.max(minW(f.lane), +f.lane.layoutLaneSize || 0, ...ns.map(n => across(n) + 2 * pad)));
      // the most nodes side by side (overlapping along the flow), with their margins
      let most = 0;
      ns.forEach(a => { const s0 = a.layoutPos.v, e0 = s0 + along(a), par = ns.filter(b => b.layoutPos.v < e0 && b.layoutPos.v + along(b) > s0); most = Math.max(most, par.reduce((t, b) => t + across(b), 0) + pad * (par.length + 1)); });
      return Math.round(Math.max(minW(f.lane), +f.lane.layoutLaneSize || 0, most));
    });
    // places
    const o = layer.layout.origin, oA = vert ? o.x : o.y, oF = vert ? o.y : o.x, poolRow = list.hasPool ? H : 0, bodyF = oF + poolRow + H;
    const G = !seq && L.routing === 'orthogonal' ? 10 : 1, snapG = (v) => Math.round(v / G) * G;
    let a = oA; const at = new Map();
    list.flat.forEach((f, i) => { at.set(f.lane.id, { s: a, W: widths[i] }); a += widths[i]; });
    // sequence: an activation called by a self message (a line between two activations of the same lifeline) is
    // nested in its caller, half its width further across, one step for every caller above it
    const nest = new Map();
    if (seq) {
      const selfs = g.edges.filter(e => { const p = g.byId[e.from], q = g.byId[e.to]; return !isHeader(p) && !isHeader(q) && p.layoutLaneId === q.layoutLaneId; });
      const depth = (n, seen) => {
        if (nest.has(n.id)) return nest.get(n.id);
        if (seen.has(n.id)) return 0; seen.add(n.id);
        const up = selfs.filter(e => e.to === n.id).map(e => g.byId[e.from]);
        const d = up.length ? 1 + Math.max(...up.map(p => depth(p, seen))) : 0;
        nest.set(n.id, d); return d;
      };
      nodes.forEach(n => depth(n, new Set()));
    }
    nodes.forEach(n => {
      const ln = at.get(n.layoutLaneId), p = n.layoutPos, w = across(n);
      let u = seq || ln.W - 2 * pad < w ? (ln.W - w) / 2 : Math.max(pad, Math.min(p.u, ln.W - pad - w));
      if (seq) u += (nest.get(n.id) || 0) * w / 2;
      let S = bodyF + Math.max(pad, p.v);
      if (!seq) p.u = Math.round(u); p.v = Math.round(S - bodyF); // kept before the grid rounding: moving the lanes does not make them drift
      let x0 = ln.s + u; if (!seq) { x0 = snapG(x0); if (x0 < ln.s + Math.min(pad, (ln.W - w) / 2) - .01) x0 += G; if (x0 + w > ln.s + ln.W - Math.min(pad, (ln.W - w) / 2) + .01) x0 -= G; }
      S = snapG(S); if (S < bodyF + pad - .01) S += G;
      if (vert) { n.x = x0; n.y = S; } else { n.x = S; n.y = x0; }
      n.layoutAt = { x: n.x, y: n.y };
    });
    // headers: lanes, then the pools above (or before) their lanes
    const place = (h, a0, f0, W, T) => {
      if (vert) { h.x = a0; h.y = f0; h.w = W; h.h = T; if (h.rotation) h.rotation = 0; delete h.layoutRotated; }
      else { const cx = f0 + T / 2, cy = a0 + W / 2; h.w = W; h.h = T; h.x = cx - W / 2; h.y = cy - T / 2; h.rotation = -90; h.layoutRotated = true; }
      h.layoutAt = { x: h.x, y: h.y, w: h.w, h: h.h };
    };
    const headF = (f) => f.pool ? oF + poolRow : oF, headT = (f) => f.pool || !list.hasPool ? H : H + poolRow;
    const placeLane = (f, f0) => { const l = at.get(f.lane.id), m = Math.min(inset(f.lane), l.W / 4); place(f.lane, l.s + m, f0, l.W - 2 * m, headT(f)); };
    list.flat.forEach(f => { delete f.lane.layoutCreated; placeLane(f, headF(f)); });
    list.groups.forEach(x => { const ls = x.lanes.map(l => at.get(l.id)); place(x.pool, ls[0].s, oF, ls.reduce((t, l) => t + l.W, 0), H); });
    // lines
    if (seq) { // messages: horizontal between two nodes whose spans along the flow overlap
      // Where a message sits along the flow: at the magnet the user attached it to (kept as an offset from the start of
      // its source, so it follows the node), else at the first free place 10 pt apart from the other messages.
      const used = new Map(), take = (n, m) => { if (!used.has(n.id)) used.set(n.id, []); used.get(n.id).push(m); };
      const busy = (n, m) => (used.get(n.id) || []).some(x => Math.abs(x - m) < 5);
      const magnetAt = (n, k) => { if (k == null) return null; const pt = M.magnetPoints(n, (id) => g.byId[id])[k]; return pt ? (vert ? pt.y : pt.x) : null; };
      // creation: a message to the head of an object, which comes down to it (its lifeline starts there)
      const made = new Map(), headBox = (q) => turned({ x: q.x, y: q.y, w: q.w, h: q.h }, q.layoutRotated ? q.rotation : 0);
      g.edges.forEach(e => {
        const p = g.byId[e.from], q = g.byId[e.to], f = list.flat.find(x => x.lane === q);
        if (isHeader(p) || !f || p.layoutLaneId === q.id || e.seqMsg === 'destroy') return;
        let m = magnetAt(p, e.fromMagnet); if (m == null && e.layoutMsgAt != null) m = F(p).s + e.layoutMsgAt;
        if (m == null) { m = F(p).s + Math.min(10, along(p) / 2); for (let t = m; t <= F(p).e; t += 10) if (!busy(p, t)) { m = t; break; } }
        m = Math.min(F(p).e - Math.min(2, along(p) / 2), Math.max(F(p).s + Math.min(2, along(p) / 2), m));
        e.layoutMsgAt = Math.round((m - F(p).s) * 100) / 100; take(p, m);
        const f0 = Math.max(headF(f), m - headT(f) / 2);
        if (f0 > headF(f) + .5) { placeLane(f, f0); q.layoutCreated = Math.round((f0 - headF(f)) * 100) / 100; }
        // the activations of the new object start below its head
        const top = F(headBox(q)).e + Math.max(pad, 6);
        nodes.filter(n => n.layoutLaneId === q.id && F(n).s < top).forEach(n => {
          const d = top - F(n).s; if (vert) n.y += d; else n.x += d;
          n.layoutAt = { x: n.x, y: n.y }; n.layoutPos.v = Math.round(n.layoutPos.v + d);
        });
        made.set(e.id, m);
      });
      const msgs = g.edges.filter(e => { const p = g.byId[e.from], q = g.byId[e.to]; return !isHeader(p) && !isHeader(q) && p.layoutLaneId !== q.layoutLaneId; });
      // the ones with a place of their own first, so the others make room for them
      msgs.sort((a, b) => (b.fromMagnet != null || b.toMagnet != null || b.layoutMsgAt != null) - (a.fromMagnet != null || a.toMagnet != null || a.layoutMsgAt != null));
      const place = new Map();
      msgs.forEach(e => {
        const p = g.byId[e.from], q = g.byId[e.to];
        const lo = Math.max(F(p).s, F(q).s), hi = Math.min(F(p).e, F(q).e); if (hi - lo < 1) return;
        const clamp = (m) => Math.min(hi - Math.min(2, (hi - lo) / 2), Math.max(lo + Math.min(2, (hi - lo) / 2), m));
        let m = magnetAt(p, e.fromMagnet); if (m == null) m = magnetAt(q, e.toMagnet);
        if (m == null && e.layoutMsgAt != null) m = F(p).s + e.layoutMsgAt;
        if (m == null && e.seqMsg === 'destroy') m = F(q).e;
        if (m != null) m = clamp(m);
        else {
          m = F(q).s >= F(p).s ? lo + Math.min(10, (hi - lo) / 2) : hi - Math.min(10, (hi - lo) / 2);
          const step = F(q).s >= F(p).s ? 10 : -10;
          for (let t = m; t >= lo && t <= hi; t += step) if (!busy(p, t) && !busy(q, t)) { m = t; break; }
        }
        e.layoutMsgAt = Math.round((m - F(p).s) * 100) / 100;
        take(p, m); take(q, m); place.set(e.id, m);
      });
      const keep = (e) => { if (!('layoutOrig' in e)) e.layoutOrig = { hops: e.hops, lineType: e.lineType }; e.lineType = 'straight'; delete e.ortho; delete e.fromMagnet; delete e.toMagnet; };
      const at2 = (n, port) => ({ x: n.x + port.fx * n.w, y: n.y + port.fy * n.h });
      g.edges.forEach(e => {
        const p = g.byId[e.from], q = g.byId[e.to];
        if (isHeader(p)) return;
        if (isHeader(q) && e.seqMsg === 'destroy') { // destruction: to the lifeline of the object, which ends there on an X
          const l = at.get(q.id); if (!l || p.layoutLaneId === q.id) return;
          const c = l.s + l.W / 2, k = along(p), m = F(p).s + Math.min(k - Math.min(2, k / 2), Math.max(Math.min(2, k / 2), e.layoutMsgAt != null ? +e.layoutMsgAt : k / 2));
          e.layoutMsgAt = Math.round((m - F(p).s) * 100) / 100; take(p, m);
          const first = A(p).s < c;
          keep(e);
          e.fromPort = vert ? { fx: first ? 1 : 0, fy: (m - p.y) / p.h } : { fx: (m - p.x) / p.w, fy: first ? 1 : 0 };
          const end = vert ? { x: c, y: m } : { x: m, y: c };
          e.toPort = { fx: (end.x - q.x) / (q.w || 1), fy: (end.y - q.y) / (q.h || 1) };
          e.points = [at2(p, e.fromPort), end];
          return;
        }
        if (isHeader(q)) { // creation: straight to the side of the head
          if (!made.has(e.id)) return;
          const hb = headBox(q), first = A(p).s < A(hb).s;
          const m = Math.min(F(hb).e - 2, Math.max(F(hb).s + 2, made.get(e.id)));
          keep(e);
          e.fromPort = vert ? { fx: first ? 1 : 0, fy: (m - p.y) / p.h } : { fx: (m - p.x) / p.w, fy: first ? 1 : 0 };
          // a turned header (horizontal lanes): its top side is the right one before the turn
          e.toPort = vert ? { fx: first ? 0 : 1, fy: (m - hb.y) / hb.h } : { fx: first ? 1 : 0, fy: .5 };
          e.points = [at2(p, e.fromPort), vert ? { x: first ? hb.x : hb.x + hb.w, y: m } : { x: m, y: first ? hb.y : hb.y + hb.h }];
          return;
        }
        if (p.layoutLaneId === q.layoutLaneId) { // a self message: a U out to the side, from the caller to the nested activation
          const m2 = F(q).s + Math.min(8, along(q) / 2);
          const m1 = Math.max(F(p).s + Math.min(2, along(p) / 2), Math.min(F(p).e - Math.min(2, along(p) / 2), m2 - 16));
          const out = Math.max(A(p).e, A(q).e) + 24;
          keep(e);
          e.fromPort = vert ? { fx: 1, fy: (m1 - p.y) / p.h } : { fx: (m1 - p.x) / p.w, fy: 1 };
          e.toPort = vert ? { fx: 1, fy: (m2 - q.y) / q.h } : { fx: (m2 - q.x) / q.w, fy: 1 };
          const a = at2(p, e.fromPort), b = at2(q, e.toPort);
          e.points = vert ? [a, { x: out, y: a.y }, { x: out, y: b.y }, b] : [a, { x: a.x, y: out }, { x: b.x, y: out }, b];
          return;
        }
        if (!place.has(e.id)) return;
        const m = place.get(e.id), first = A(p).s < A(q).s;
        const port = (n, out) => { const side = out === first ? 1 : 0; return vert ? { fx: side, fy: (m - n.y) / n.h } : { fx: (m - n.x) / n.w, fy: side }; };
        keep(e);
        e.fromPort = port(p, true); e.toPort = port(q, false);
        if (e.seqMsg === 'destroy') { // it ends on the lifeline, where the X is
          const l = at.get(q.layoutLaneId), c = l.s + l.W / 2;
          e.toPort = vert ? { fx: (c - q.x) / q.w, fy: e.toPort.fy } : { fx: e.toPort.fx, fy: (c - q.y) / q.h };
        }
        e.points = [at2(p, e.fromPort), at2(q, e.toPort)];
      });
    } else if (L.routing === 'orthogonal') applyOrtho(layer, { ...ORTHO, direction: vert ? 'TB' : 'LR', ports: 'sides', jumps: 'arc', grid: 10, minDist: 10, bendPenalty: 3 });
    return true;
  }
  // Where the lanes are drawn (from the headers as laid out): bodies, pools, the page starts where headers repeat.
  function lanes(layer) {
    const L = config(layer); if (!L || L.type !== 'swimlane') return null;
    const list = laneList(layer); if (!list.flat.length) return null;
    const vert = L.orient !== 'horizontal', pad = Math.max(0, +L.pad || 0), H = Math.max(10, +L.headerSize || 40);
    const A = (b) => vert ? { s: b.x, e: b.x + b.w } : { s: b.y, e: b.y + b.h }, F = (b) => vert ? { s: b.y, e: b.y + b.h } : { s: b.x, e: b.x + b.w };
    const box = (o) => M.bbox([o], () => null);
    const ls = list.flat.map(f => ({ ...f, hb: box(f.lane), drop: L.kind === 'sequence' ? +f.lane.layoutCreated || 0 : 0 }));
    const bodyStart = Math.max(...ls.map(l => F(l.hb).e - l.drop));
    const nodes = graph(layer).nodes.filter(n => !isHeader(n) && !n.layoutHidden);
    const end = Math.max(bodyStart + (+L.length || 0), ...nodes.map(n => F(n).e + pad));
    const rect = (a0, a1, f0, f1) => vert ? { x: a0, y: f0, w: a1 - a0, h: f1 - f0 } : { x: f0, y: a0, w: f1 - f0, h: a1 - a0 };
    // sequence: the first destruction message of a lifeline ends it on an X
    const lineObjs = L.kind === 'sequence' ? own(layer).filter(o => o.type === 'line' && o.seqMsg === 'destroy' && o.points && o.points.length >= 2) : [];
    const byId = Object.fromEntries(own(layer).map(o => [o.id, o]));
    const out = ls.map(l => {
      const a = A(l.hb), c = (a.s + a.e) / 2, s0 = l.drop ? F(l.hb).e : bodyStart;
      const ends = lineObjs.filter(o => byId[o.to] && (byId[o.to].layoutLaneId === l.lane.id || o.to === l.lane.id)).map(o => { const q = o.points[o.points.length - 1]; return vert ? q.y : q.x; });
      const e0 = ends.length ? Math.min(...ends) : end;
      return { id: l.lane.id, header: l.lane, pool: l.pool, body: rect(a.s, a.e, bodyStart, end),
        line: vert ? { x1: c, y1: s0, x2: c, y2: e0 } : { x1: s0, y1: c, x2: e0, y2: c },
        cross: ends.length ? (vert ? { x: c, y: e0 } : { x: e0, y: c }) : null };
    });
    const pools = list.groups.map(x => { const pb = box(x.pool), a = A(pb); return { id: x.pool.id, header: x.pool, box: rect(a.s, a.e, F(pb).s, end) }; });
    const all = [...ls.map(l => l.hb), ...out.map(l => l.body), ...pools.map(p => p.box)];
    const x0 = Math.min(...all.map(b => b.x)), y0 = Math.min(...all.map(b => b.y)), x1 = Math.max(...all.map(b => b.x + b.w)), y1 = Math.max(...all.map(b => b.y + b.h));
    return { vert, kind: L.kind, H, lanes: out, pools, bodyStart, end, bounds: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
  }
  // The lane whose body (or header) holds a point of the page.
  function laneAt(layer, p) {
    const g = lanes(layer); if (!g) return null;
    const hit = g.lanes.find(l => { const b = l.body, h = M.bbox([l.header], () => null); return (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) || (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h); });
    return hit ? hit.header : null;
  }

  // Box of the visible nodes of the layout.
  function bounds(layer) {
    const b = of(layer)?.bounds?.(layer); if (b) return b;
    const g = graph(layer), nodes = g.nodes.filter(n => !n.layoutHidden);
    return nodes.length ? M.bbox(nodes, () => null) : null;
  }
  // Spacing that makes the diagram w × h (as near as the nodes allow): rank separation exactly, node separation by two
  // trial layouts (the width grows almost linearly with it).
  function fit(layer, w, h) {
    const L = config(layer); if (!L) return;
    const S = of(layer); if (S.fit) { S.fit(layer, w, h, L); return; }
    const vert = vertical(L), size = () => { apply(layer); const b = bounds(layer); return b ? (vert ? b.w : b.h) : 0; };
    const depthOf = () => { apply(layer); const b = bounds(layer); return b ? (vert ? b.h : b.w) : 0; };
    const across = vert ? h : w, along = vert ? w : h;
    const nRanks = (() => { const P = prepare(layer, L); return new Set(Object.values(ranks(L, P.nodes, P.dag))).size; })();
    if (nRanks > 1) { const d0 = depthOf(), gaps = nRanks - 1; layer.layout.rankSep = Math.max(0, Math.round(L.rankSep + (across - d0) / gaps)); }
    const s0 = layer.layout.nodeSep, w0 = size(); layer.layout.nodeSep = s0 + 20; const w1 = size();
    const k = (w1 - w0) / 20;
    layer.layout.nodeSep = k > .01 ? Math.max(0, Math.round(s0 + (along - w0) / k)) : s0;
    apply(layer);
  }

  // Where the badge of a collapsed node sits: on the side its children were.
  function badgeCenter(layer, o) {
    const L = config(layer) || DEFAULTS;
    const at = of(layer)?.badge?.(layer, o); if (at) return at;
    return { TB: { x: o.x + o.w / 2, y: o.y + o.h }, BT: { x: o.x + o.w / 2, y: o.y }, LR: { x: o.x + o.w, y: o.y + o.h / 2 }, RL: { x: o.x, y: o.y + o.h / 2 } }[L.direction] || { x: o.x + o.w / 2, y: o.y + o.h };
  }
  const BADGE_R = 10;
  // The collapsed node whose badge is under a point of the page, if any.
  function badgeAt(layers, p, zoom = 1) {
    for (const l of layers) {
      if (!config(l) || !l.visible) continue;
      for (const o of l.objects) if (o.layoutCollapsed && !o.layoutHidden && o.type !== 'line') {
        const c = badgeCenter(l, o); if (Math.hypot(p.x - c.x, p.y - c.y) <= BADGE_R + 2 / zoom) return o;
      }
    }
    return null;
  }

  // What the layout depends on: when it changes (a node added, resized, moved by hand…), the layer is laid out again.
  function signature(layer) {
    const L = config(layer); if (!L) return '';
    const g = graph(layer), S = of(layer);
    const lane = (n) => S.lanes ? [n.layoutLane, n.layoutPool, n.layoutLaneSize, n.layoutLaneInset, n.layoutLaneId, isHeader(n) ? [n.text, n.font && n.font.size] : 0] : 0;
    const msg = (e) => S.signature ? S.signature(e) : 0;
    return JSON.stringify([L, g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h, n.rotation, n.layoutOrder, n.layoutCollapsed, lane(n), n.layoutRankKey, n.layoutBox, n.layoutLaneId, n.layoutPos, S.part ? S.part(n) : 0, n.text, n.font && n.font.size]), g.edges.map(e => [e.id, e.from, e.to, e.layoutSegs, msg(e), e.layoutSides, e.layoutJoin]), g.cross.map(e => [e.id, e.from, e.to])]);
  }

  // Free graph: the space between the shapes spreads (or shrinks) to the new size.
  function fitFree(layer, w, h, L) {
    const nodes = graph(layer).nodes, b = bounds(layer); if (!b) return;
    const mw = Math.max(...nodes.map(n => n.w)), mh = Math.max(...nodes.map(n => n.h));
    const kx = b.w - mw > 1 ? Math.max(0, (w - mw) / (b.w - mw)) : 1, ky = b.h - mh > 1 ? Math.max(0, (h - mh) / (b.h - mh)) : 1;
    nodes.forEach(n => { n.x = b.x + (n.x - b.x) * kx; n.y = b.y + (n.y - b.y) * ky; });
    apply(layer);
  }
  // Lane sizes (all in proportion, also those set by hand) and the lane length.
  function fitLanes(layer, w, h, L) {
    const g = lanes(layer); if (!g) return;
    const vert = g.vert, tot = vert ? g.bounds.w : g.bounds.h, k = (vert ? w : h) / Math.max(1, tot);
    layer.layout.laneSize = Math.max(20, Math.round((L.laneSize || 200) * k));
    laneList(layer).flat.forEach(f => { if (f.lane.layoutLaneSize) f.lane.layoutLaneSize = Math.max(20, Math.round(f.lane.layoutLaneSize * k)); });
    layer.layout.length = Math.max(20, Math.round((vert ? h : w) - (g.bodyStart - (vert ? g.bounds.y : g.bounds.x))));
    apply(layer);
  }
  // The size never shrinks as the ring distance grows (rings may be held apart by the nodes): bisection.
  function fitRadial(layer, w, h, L) {
    const target = (w + h) / 2, sz = (r) => { layer.layout.radius = r; apply(layer); const b = bounds(layer); return b ? (b.w + b.h) / 2 : 0; };
    let lo = 10, hi = Math.max(40, L.radius);
    while (sz(hi) < target && hi < 5000) { lo = hi; hi *= 2; }
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (sz(m) < target) lo = m; else hi = m; }
    sz(Math.round(hi));
  }
  // The badge of a closed node of a radial layout: on the outer side of the node.
  function radialBadge(layer, o) {
    const a = angleOf(layer, o), c = M.center(o); if (a == null) return { x: c.x, y: o.y + o.h };
    const ux = Math.sin(a * RAD), uy = -Math.cos(a * RAD), t = Math.min(Math.abs(ux) > 1e-6 ? o.w / 2 / Math.abs(ux) : 1e9, Math.abs(uy) > 1e-6 ? o.h / 2 / Math.abs(uy) : 1e9);
    return { x: c.x + ux * t, y: c.y + uy * t };
  }

  /* ---------- the four layouts of the engine ---------- */
  const isEdge = (o, layer) => o.type === 'line' && graph(layer).edges.includes(o);
  define('hierarchical', { defaults: DEFAULTS, tree: true, junctions: true, apply: applyLayered,
    ops: ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.mermaid', 'diagram.convert'] });
  define('radial', { defaults: RADIAL, tree: true, apply: applyRadial, fit: fitRadial, badge: radialBadge,
    ops: ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.branch-axis', 'layout.mermaid', 'diagram.convert'] });
  define('orthogonal', {
    defaults: ORTHO, free: true, reconnect: true, junctions: true, fit: fitFree, owns: isEdge,
    ops: ['layout.add-node', 'layout.compact', 'layout.mermaid', 'diagram.convert'],
    apply(layer, L) { // the nodes stay where the user put them (on the grid): only the lines are the layout's
      unrotate(own(layer)); own(layer).forEach(o => { delete o.layoutHidden; });
      return applyOrtho(layer, { ...L, free: true });
    },
  });
  define('swimlane', {
    defaults: SWIM, lanes: true, reconnect: true, panel: 'lanes', apply: applySwim, fit: fitLanes,
    ops: ['layout.lane-add', 'layout.pool-add', 'layout.add-node', '|', 'layout.pool-remove', 'layout.lane-detach', 'layout.mermaid', 'diagram.convert'],
    bounds: (layer) => lanes(layer)?.bounds, frame: (layer) => lanes(layer)?.bounds,
    // the nodes move by hand inside their lanes; the headers are placed by the layout
    owns: (o, layer, L) => o.type === 'line' ? (L.kind === 'sequence' || L.routing === 'orthogonal') && isEdge(o, layer) : isHeader(o),
    signature: (e) => [e.fromMagnet, e.toMagnet, e.layoutMsgAt, e.seqMsg],
    back: (h) => window.Render.layoutLanes(h), front: (h) => window.Render.layoutCrosses(h),
  });
  // What the layouts that draw parts of their own answer: the first that recognises the element.
  const ask = (hook, ...a) => { for (const S of strategies.values()) { const r = S[hook] && S[hook](...a); if (r) return r; } return null; };
  // The step of the grid a free graph moves on; 0 for the others.
  const step = (layer) => of(layer)?.free ? Math.max(1, +config(layer).grid || 10) : 0;

  window.Layout = { define, of, step, unrotate, hit: (target) => ask('hit', target), press: (target, e) => ask('press', target, e), dragOf: (objs, layerOf) => ask('dragOf', objs, layerOf), inDiagram: null, DEFAULTS, RADIAL, ORTHO, SWIM, isHeader, laneList, laneSiblings, lanes, laneAt, compact, stats, clear, TYPES, READY, BADGE_R, defaultsFor, config, graph, children, parents, siblings, hiddenBelow, badgeCenter, badgeAt, apply, signature, bounds, fit, rootOf, angleOf, unrotate };
})();
