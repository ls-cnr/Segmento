/* Segmento — Mermaid export (docs/ANALISI_MERMAID.md, phase 4)
 *
 * A complex object as Mermaid text, written so that js/mermaid.js reads it back into the same model:
 *   - Hierarchical → flowchart (a tree)            - Radial → mindmap
 *   - UML Classes → classDiagram                   - Activity → flowchart with one subgraph per lane
 *   - Sequence → sequenceDiagram                   - Statechart (Script) → stateDiagram-v2
 *   - Entity-relationship (Script) → erDiagram
 * MermaidIO.exportKind(host) says which (null: this object has none); MermaidIO.write(host) gives the text. */
(function () {
  'use strict';
  const M = window.Model;

  // What a complex object becomes in Mermaid, or null
  function exportKind(h) {
    const L = h && h.layout; if (!L) return null;
    if (L.kind === 'script') { const id = L.profile && L.profile.id; return id === 'statechart' ? 'state' : id === 'er' ? 'er' : null; }
    if (L.type === 'hierarchical') return 'tree';
    if (L.type === 'radial') return 'mindmap';
    if (L.type === 'orthogonal' && L.kind === 'class') return 'class';
    if (L.type === 'swimlane') return L.kind === 'sequence' ? 'sequence' : 'activity';
    return null;
  }

  // A label inside the brackets of a node: quoted, with what Mermaid would read as syntax escaped
  const label = (t) => '"' + String(t ?? '').replace(/"/g, '#quot;').replace(/\r?\n/g, '<br>') + '"';
  const line1 = (t) => String(t ?? '').replace(/\r?\n/g, ' ').trim();
  const nodesOf = (h) => h.objects.filter(o => o.type !== 'line' && !Layout.isHeader(o));
  const linesOf = (h) => h.objects.filter(o => o.type === 'line' && o.from && o.to);
  const ids = (list, prefix) => new Map(list.map((o, i) => [o.id, prefix + (i + 1)]));
  // the nodes in reading order: top to bottom, then left to right
  const reading = (list) => list.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));

  // A shape of a flowchart: its Mermaid brackets
  function flowShape(o) {
    const t = label(o.text), s = o.shape || 'Rectangle';
    if (s === 'Circle' || s === 'Ellipse') return '((' + t + '))';
    if (s === 'Terminator') return '([' + t + '])';
    if (s === 'Cylinder') return '[(' + t + ')]';
    if (s === 'Hexagon') return '{{' + t + '}}';
    if (s === 'Diamond') return '{' + t + '}';
    if (s === 'Parallelogram') return o.flipH ? '[\\' + t + '\\]' : '[/' + t + '/]';
    if (s === 'Trapezoid') return o.flipV ? '[\\' + t + '/]' : '[/' + t + '\\]';
    if (s === 'Callout' && o.flag) return '>' + t + ']';
    return (+o.radius > 0 ? '(' + t + ')' : '[' + t + ']');
  }
  function edge(a, b, l) {
    const dash = l.stroke && l.stroke.pattern && l.stroke.pattern !== 'solid', arrow = l.head && l.head !== 'none';
    const tok = dash ? (arrow ? '-.->' : '-.-') : (arrow ? '-->' : '---'), t = line1(l.text);
    return `  ${a} ${tok}${t ? '|' + label(t) + '|' : ''} ${b}`;
  }

  /* ---------- Hierarchical → flowchart ---------- */
  function writeTree(h) {
    const L = h.layout, dir = { TB: 'TD', BT: 'BT', LR: 'LR', RL: 'RL' }[L.direction] || 'TD';
    const ns = reading(nodesOf(h)), id = ids(ns, 'n'), out = ['flowchart ' + dir];
    ns.forEach(o => out.push(`  ${id.get(o.id)}${flowShape(o)}`));
    linesOf(h).forEach(l => { if (id.has(l.from) && id.has(l.to)) out.push(edge(id.get(l.from), id.get(l.to), l)); });
    return out;
  }

  /* ---------- Radial → mindmap ---------- */
  function mindShape(o) {
    const t = String(o.text ?? '').replace(/\r?\n/g, ' ').trim(), q = /[()[\]{}]/.test(t) ? label(t) : t, s = o.shape || 'Rectangle';
    if (s === 'Circle' || s === 'Ellipse') return '((' + q + '))';
    if (s === 'Cloud') return ')' + q + '(';
    if (s === 'Star') return '))' + q + '((';
    if (s === 'Hexagon') return '{{' + q + '}}';
    return (+o.radius > 0 ? '(' + q + ')' : '[' + q + ']');
  }
  function writeMindmap(h) {
    const ns = nodesOf(h), root = Layout.rootOf(h) || ns[0], id = ids(ns, 'n'), out = ['mindmap'];
    const adj = new Map(ns.map(o => [o.id, []]));
    for (const l of linesOf(h)) if (adj.has(l.from) && adj.has(l.to)) { adj.get(l.from).push(l.to); adj.get(l.to).push(l.from); }
    const byId = new Map(ns.map(o => [o.id, o])), seen = new Set();
    // the children in the order they stand around their parent (the layout's order)
    const order = (a, b) => (byId.get(a).layoutOrder ?? 0) - (byId.get(b).layoutOrder ?? 0);
    const walk = (oid, depth) => {
      seen.add(oid); out.push('  '.repeat(depth + 1) + id.get(oid) + mindShape(byId.get(oid)));
      adj.get(oid).filter(k => !seen.has(k)).sort(order).forEach(k => { if (!seen.has(k)) walk(k, depth + 1); });
    };
    if (root) walk(root.id, 0);
    return out;
  }

  /* ---------- UML Classes → classDiagram ---------- */
  const tilde = (s) => String(s).replace(/<([^<>]*)>/g, '~$1~');
  // +name : String → +String name · +deposit(amount) : bool → +deposit(amount) bool
  function member(s, op) {
    const m = /^([+\-#~]?)\s*([\s\S]*)$/.exec(String(s).trim()), vis = m[1], rest = m[2].trim();
    if (op) { const r = /^(.*\))\s*(?::\s*(.*))?$/.exec(rest); return vis + tilde(r ? r[1] + (r[2] ? ' ' + r[2].trim() : '') : rest); }
    const a = /^(\S+)\s*:\s*(\S+)$/.exec(rest);
    return vis + tilde(a ? a[2] + ' ' + a[1] : rest);
  }
  const CLASS_TOKENS = { generalization: '<|--', realization: '<|..', composition: '*--', aggregation: 'o--' }; // written from the whole / the parent
  function writeClasses(h) {
    const cs = reading(nodesOf(h).filter(o => o.uml)), out = ['classDiagram'], id = new Map();
    const used = new Set();
    cs.forEach((o, i) => {
      const name = String(o.uml.name || ''), base = name.replace(/<[^<>]*>$/, ''), plain = /^[A-Za-z_][\w]*$/.test(base) && !used.has(base);
      const cid = plain ? base : 'C' + (i + 1); used.add(cid); id.set(o.id, cid);
      const head = plain ? (name !== base ? tilde(name) : cid) : `${cid}["${name.replace(/"/g, "'")}"]`;
      const body = [];
      const kind = { interface: 'interface', abstract: 'abstract', enum: 'enumeration' }[o.uml.kind];
      if (kind) body.push(`<<${kind}>>`);
      if (o.uml.stereotype) body.push(`<<${String(o.uml.stereotype).replace(/^«|»$/g, '')}>>`);
      String(o.uml.attrs || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => body.push(member(x, false)));
      String(o.uml.ops || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => body.push(member(x, true)));
      if (!body.length) { out.push('  class ' + head); return; }
      out.push(`  class ${head} {`); body.forEach(b => out.push('    ' + b)); out.push('  }');
    });
    const q = (s) => s ? ` "${String(s).replace(/"/g, "'")}"` : '';
    for (const l of linesOf(h)) {
      const a = id.get(l.from), b = id.get(l.to); if (!a || !b) continue;
      const rel = l.umlRel || 'association', e = l.umlEnds || {}, fm = e.from?.mult || '', tm = e.to?.mult || '', t = line1(l.text);
      const tail = t ? ' : ' + t : '';
      if (CLASS_TOKENS[rel]) out.push(`  ${b}${q(tm)} ${CLASS_TOKENS[rel]}${q(fm)} ${a}${tail}`);
      else out.push(`  ${a}${q(fm)} ${rel === 'dependency' ? '..>' : l.head && l.head !== 'none' ? '-->' : '--'}${q(tm)} ${b}${tail}`);
    }
    return out;
  }

  /* ---------- Activity → flowchart with one subgraph per lane ---------- */
  function writeActivity(h) {
    const L = h.layout, lanes = h.objects.filter(o => o.layoutLane === 'lane').sort((a, b) => (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0));
    const ns = reading(nodesOf(h)), id = ids(ns, 'n'), out = ['flowchart ' + (L.orient === 'horizontal' ? 'LR' : 'TD')];
    lanes.forEach((ln, i) => {
      const mine = ns.filter(o => o.layoutLaneId === ln.id); // an empty lane too: it stays a lane
      out.push(`  subgraph L${i + 1}[${label(line1(ln.text))}]`);
      mine.forEach(o => out.push(`    ${id.get(o.id)}${flowShape(o)}`));
      out.push('  end');
    });
    ns.filter(o => !lanes.some(ln => ln.id === o.layoutLaneId)).forEach(o => out.push(`  ${id.get(o.id)}${flowShape(o)}`));
    linesOf(h).forEach(l => { if (id.has(l.from) && id.has(l.to)) out.push(edge(id.get(l.from), id.get(l.to), l)); });
    return out;
  }

  /* ---------- Sequence → sequenceDiagram ---------- */
  const SEQ_TOKENS = { sync: '->>', async: '-)', reply: '-->>', destroy: '->>', create: '->>', self: '->>' };
  function writeSequence(h) {
    const lanes = h.objects.filter(o => o.layoutLane === 'lane').sort((a, b) => (a.layoutOrder ?? 0) - (b.layoutOrder ?? 0));
    const byId = new Map(h.objects.map(o => [o.id, o])), pid = new Map(lanes.map((ln, i) => [ln.id, 'P' + (i + 1)]));
    const laneOf = (o) => !o ? null : o.layoutLane === 'lane' ? o.id : o.layoutLaneId;
    const msgs = linesOf(h).filter(l => l.seqMsg && pid.has(laneOf(byId.get(l.from))) && pid.has(laneOf(byId.get(l.to))))
      .sort((a, b) => Math.min(...a.points.map(p => p.y)) - Math.min(...b.points.map(p => p.y)));
    const created = new Set(msgs.filter(l => l.seqMsg === 'create').map(l => l.to));
    const out = ['sequenceDiagram'], name = (ln) => line1(ln.text) || pid.get(ln.id);
    const as = (ln) => { const n = name(ln); return n === pid.get(ln.id) ? '' : ' as ' + n; };
    lanes.forEach(ln => { if (!created.has(ln.id)) out.push(`  participant ${pid.get(ln.id)}${as(ln)}`); });
    // the activations: opened at the first message that touches them, closed after the last one (a self message's
    // nested activation is made by the reader itself)
    const nested = new Set(msgs.filter(l => l.seqMsg === 'self').map(l => l.to));
    const span = new Map();
    msgs.forEach((l, i) => [['src', l.from], ['dst', l.to]].forEach(([side, oid]) => {
      const o = byId.get(oid); if (!o || o.layoutLane || nested.has(oid)) return;
      const s = span.get(oid) || { first: i, side, last: i }; s.last = i; span.set(oid, s);
    }));
    const gone = new Set();
    msgs.forEach((l, i) => {
      const a = pid.get(laneOf(byId.get(l.from))), bl = laneOf(byId.get(l.to)), b = pid.get(bl), k = l.seqMsg;
      for (const [oid, s] of span) if (s.first === i && s.side === 'src') out.push(`  activate ${pid.get(laneOf(byId.get(oid)))}`);
      if (k === 'create') out.push(`  create participant ${b}${as(byId.get(bl))}`);
      if (k === 'destroy') out.push(`  destroy ${b}`);
      const r = M.SEQ_MSGS[k], text = line1(String(l.text || '').replace(r && r.stereo ? new RegExp('^' + r.stereo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n?') : /^$/, ''));
      out.push(`  ${a}${SEQ_TOKENS[k] || '->>'}${b}: ${text}`);
      if (k === 'destroy') gone.add(b);
      for (const [oid, s] of span) if (s.first === i && s.side === 'dst' && k !== 'destroy') out.push(`  activate ${pid.get(laneOf(byId.get(oid)))}`); // a destroyed lifeline: its last activation is the reader's own
      const closing = [...span].filter(([, s]) => s.last === i).reverse();
      for (const [oid] of closing) { const p = pid.get(laneOf(byId.get(oid))); if (!gone.has(p)) out.push(`  deactivate ${p}`); }
    });
    return out;
  }

  /* ---------- Statechart → stateDiagram-v2 ---------- */
  function writeStates(h) {
    const ns = nodesOf(h).filter(o => o.ptype), states = reading(ns.filter(o => o.ptype === 'State')), id = new Map(), used = new Set();
    states.forEach((o, i) => { const n = String(o.pattrs?.name ?? ''), plain = /^[A-Za-z_]\w*$/.test(n) && !used.has(n); const sid = plain ? n : 'S' + (i + 1); used.add(sid); id.set(o.id, sid); });
    const byId = new Map(ns.map(o => [o.id, o])), scopeOf = (o) => (o.pparent && byId.has(o.pparent) ? o.pparent : null);
    const trans = linesOf(h).filter(l => byId.has(l.from) && byId.has(l.to));
    const lab = (l) => { const p = l.pattrs || {}; const s = [p.event || '', p.guard ? `[${p.guard}]` : '', p.action ? `/ ${p.action}` : ''].filter(Boolean).join(' '); return s ? ' : ' + line1(s) : ''; };
    const ref = (o) => o.ptype === 'State' ? id.get(o.id) : '[*]';
    const out = ['stateDiagram-v2'], done = new Set();
    const block = (scope, depth) => {
      const pad = '  '.repeat(depth + 1);
      states.filter(o => scopeOf(o) === scope).forEach(o => {
        const n = String(o.pattrs?.name ?? ''), sid = id.get(o.id);
        if (n !== sid) out.push(`${pad}state "${n.replace(/"/g, "'")}" as ${sid}`);
        const kids = ns.some(k => scopeOf(k) === o.id);
        if (kids) { out.push(`${pad}state ${sid} {`); block(o.id, depth + 1); out.push(`${pad}}`); }
        else if (n === sid) out.push(`${pad}${sid}`);
      });
      // the transitions from this scope's initial state and to its final state: written in the scope (where [*] is)
      trans.forEach(l => {
        const a = byId.get(l.from), b = byId.get(l.to);
        if ((a.ptype === 'Initial' && scopeOf(a) === scope) || (b.ptype === 'Final' && scopeOf(b) === scope)) { done.add(l.id); out.push(`${pad}${ref(a)} --> ${ref(b)}${lab(l)}`); }
      });
    };
    block(null, 0);
    trans.forEach(l => { if (done.has(l.id)) return; const a = byId.get(l.from), b = byId.get(l.to); if (a.ptype === 'State' && b.ptype === 'State') out.push(`  ${ref(a)} --> ${ref(b)}${lab(l)}`); });
    return out;
  }

  /* ---------- Entity-relationship → erDiagram ---------- */
  const ER_L = { zeroOrOne: '|o', one: '||', zeroOrMany: '}o', oneOrMany: '}|' }, ER_R = { zeroOrOne: 'o|', one: '||', zeroOrMany: 'o{', oneOrMany: '|{' };
  function writeER(h) {
    const es = reading(nodesOf(h).filter(o => o.ptype === 'Entity')), id = new Map(), used = new Set(), out = ['erDiagram'];
    es.forEach((o, i) => {
      const n = String(o.pattrs?.name ?? ''), plain = /^[A-Za-z_][\w-]*$/.test(n) && !used.has(n), eid = plain ? n : 'E' + (i + 1);
      used.add(eid); id.set(o.id, eid);
      const cols = Array.isArray(o.pattrs?.columns) ? o.pattrs.columns : [];
      const head = plain ? eid : `${eid}["${n.replace(/"/g, "'")}"]`;
      if (!cols.length) { out.push('  ' + head); return; }
      out.push(`  ${head} {`);
      cols.forEach(c => out.push(`    ${tilde(String(c.type || 'string').replace(/\s+/g, '_'))} ${String(c.name || 'col').replace(/\s+/g, '_')}${c.pk ? ' PK' : ''}`));
      out.push('  }');
    });
    for (const l of linesOf(h)) {
      const a = id.get(l.from), b = id.get(l.to); if (!a || !b) continue;
      const p = l.pattrs || {}, v = String(p.verb ?? '').trim();
      out.push(`  ${a} ${ER_L[p.from_card] || '||'}--${ER_R[p.to_card] || '||'} ${b} : ${/^[\w-]+$/.test(v) ? v : '"' + v.replace(/"/g, "'") + '"'}`);
    }
    return out;
  }

  const WRITERS = { tree: writeTree, mindmap: writeMindmap, class: writeClasses, activity: writeActivity, sequence: writeSequence, state: writeStates, er: writeER };
  function write(h) {
    const k = exportKind(h); if (!k) return null;
    const out = WRITERS[k](h), name = String(h.name || h.diagram?.name || '').trim();
    const head = name ? ['---', 'title: ' + name.replace(/\n/g, ' '), '---'] : [];
    return head.concat(out).join('\n') + '\n';
  }

  Object.assign(window.MermaidIO = window.MermaidIO || {}, { exportKind, write });

  /* ---------- in the application ---------- */
  Object.assign(App, {
    // «Mermaid»: the working complex object (or the one of the selection) as Mermaid text, downloaded as .mmd
    mermaidExport() {
      const h = this.workingLayoutLayer && this.workingLayoutLayer();
      const text = h && window.MermaidIO && MermaidIO.write && MermaidIO.write(h); if (!text) return null;
      const base = String(h.name || this.doc.title || 'Diagram').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Diagram';
      this.download(base + '.mmd', text, 'text/plain;charset=utf-8');
      return text;
    },
  });
  const wl = () => App.workingLayoutLayer(), isAuto = () => App.isAutoLayer(wl());
  Commands.define('layout.mermaid', { label: 'mermaid.export', icon: 'mermaidExport', group: 'structure', applies: () => !!(window.MermaidIO && MermaidIO.exportKind && MermaidIO.exportKind(wl())), run: () => App.mermaidExport() });
})();
