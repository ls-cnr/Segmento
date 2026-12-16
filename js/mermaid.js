/* Segmento — Mermaid: reading diagrams written in Mermaid (docs/ANALISI_MERMAID.md) and turning them into the app's
 * complex objects. Own parsers, no Mermaid library: they cover the common syntax, what they do not understand goes to
 * the import report.
 *   - flowchart / graph: with subgraphs → Activity (a lane per subgraph); a tree → Hierarchical; else Orthogonal
 *     (or independent shapes, as the import panel asks);
 *   - sequenceDiagram → Sequence: participants → lifelines, messages → messages between activations (sync, async,
 *     reply, create, destroy, self), activate / deactivate and +/- → activations.
 * Used by js/importer.js (the Mermaid tab), which lends its helpers (Importer._h: shapes, lines, fonts, fragments). */
(function () {
  'use strict';
  const M = window.Model;
  const tr = (k, p) => I18n.t(k, p);
  const fail = (msg) => { const e = new Error(msg); e.importer = true; return e; };
  const H = () => window.Importer._h;
  const cssColor = (v) => H().cssColor(v);

  // The text without front matter (its title kept), directives and comments; the keyword of the first line.
  function prep(text) {
    let src = String(text).replace(/\r\n?/g, '\n'), title = '';
    const front = /^\s*---\n([\s\S]*?)\n---\s*\n/.exec(src);
    if (front) { const t = /^\s*title:\s*(.+)$/m.exec(front[1]); if (t) title = t[1].trim().replace(/^["']|["']$/g, ''); src = src.slice(front[0].length); }
    src = src.replace(/%%\{[\s\S]*?\}%%/g, '').split('\n').filter(l => !/^\s*%%/.test(l)).join('\n');
    const first = src.split('\n').map(l => l.trim()).find(Boolean) || '';
    return { src, title, keyword: (first.split(/[\s;]/)[0] || '') };
  }
  // 'flowchart', 'sequence', or the keyword of a kind not read (yet), '' for an empty text
  function kindOf(text) {
    const k = prep(text).keyword;
    return /^(flowchart|graph)$/i.test(k) ? 'flowchart' : k === 'sequenceDiagram' ? 'sequence' : k;
  }
  function parse(text) {
    const p = prep(text), kind = kindOf(text);
    if (!p.keyword) throw fail(tr('imp.err.mermaidEmpty'));
    if (kind === 'flowchart') return parseFlowchart(p.src, p.title);
    if (kind === 'sequence') return parseSequence(p.src.split('\n'), p.title);
    throw fail(tr('imp.err.mermaidKind', { kind: kind.replace(/[^\w-]/g, '') || '?' }));
  }
  // subgraph id [Title] · subgraph id["Title"] · subgraph Title with spaces · subgraph
  function subgraphOf(rest, n) {
    const s = String(rest).trim(), b = /^([^\s[\]"]+)\s*\[([\s\S]*)\]$/.exec(s);
    if (b) return { id: b[1], title: mmText(b[2]) };
    if (!s) return { id: '§sg' + n, title: '' };
    return { id: s.replace(/^"([\s\S]*)"$/, '$1'), title: mmText(s) };
  }

  /* ---------- Flowcharts (graph / flowchart) ---------- */
  const MM_SHAPES = [ // opening, closing, shape, extra — the longest openings first
    ['(((', ')))', 'Circle', { round: true }], ['([', '])', 'Terminator', {}], ['[[', ']]', 'Rectangle', { sub: true }], ['[(', ')]', 'Cylinder', {}],
    ['((', '))', 'Circle', { round: true }], ['{{', '}}', 'Hexagon', {}], ['[/', '/]', 'Parallelogram', {}], ['[\\', '\\]', 'Parallelogram', { flipH: true }],
    ['[/', '\\]', 'Trapezoid', {}], ['[\\', '/]', 'Trapezoid', { flipV: true }], ['(', ')', 'Rectangle', { radius: 10 }], ['[', ']', 'Rectangle', {}],
    ['{', '}', 'Diamond', {}], ['>', ']', 'Callout', { flag: true }],
  ];
  const MM_NEW_SHAPES = { rect: 'Rectangle', rectangle: 'Rectangle', proc: 'Rectangle', process: 'Rectangle', rounded: 'Rectangle', event: 'Rectangle', stadium: 'Terminator', pill: 'Terminator', terminal: 'Terminator', circle: 'Circle', circ: 'Circle', 'sm-circ': 'Circle', 'dbl-circ': 'Circle', diam: 'Diamond', diamond: 'Diamond', decision: 'Diamond', question: 'Diamond', hex: 'Hexagon', hexagon: 'Hexagon', prepare: 'Hexagon', cyl: 'Cylinder', cylinder: 'Cylinder', database: 'Cylinder', db: 'Cylinder', doc: 'Document', document: 'Document', lean: 'Parallelogram', 'lean-r': 'Parallelogram', 'lean-l': 'Parallelogram', trap: 'Trapezoid', 'trap-b': 'Trapezoid', 'trap-t': 'Trapezoid', tri: 'Triangle', triangle: 'Triangle', 'notch-rect': 'Note', card: 'Note', cloud: 'Cloud', flag: 'Callout' };
  const mmText = (s) => String(s).trim().replace(/^"([\s\S]*)"$/, '$1').replace(/^`([\s\S]*)`$/, '$1').replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"').replace(/#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\*\*(.+?)\*\*/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '').trim();
  function mmStyle(s) {
    const o = {};
    for (const part of String(s).split(',')) {
      const m = /^\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(part); if (!m) continue;
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'fill') o.fill = cssColor(v); else if (k === 'stroke') o.stroke = cssColor(v); else if (k === 'color') o.fontColor = cssColor(v);
      else if (k === 'stroke-width') o.width = parseFloat(v) || 1; else if (k === 'stroke-dasharray') o.dashed = true; else if (k === 'font-weight') o.bold = /bold|[6-9]00/.test(v);
    }
    return o;
  }
  function parseFlowchart(src, title) {
    // statements: lines, and ';' outside quotes and brackets
    const stmts = []; let cur = '', depth = 0, quote = false;
    for (const ch of src) {
      if (ch === '"') quote = !quote;
      if (!quote) { if ('[({'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1); }
      if ((ch === '\n' || (ch === ';' && !quote && !depth))) { if (cur.trim()) stmts.push(cur.trim()); cur = ''; if (ch === '\n') { depth = 0; quote = false; } continue; }
      cur += ch;
    }
    if (cur.trim()) stmts.push(cur.trim());
    if (!stmts.length) throw fail('il testo è vuoto.');
    const head = /^(flowchart|graph)(?:\s+(TB|TD|BT|RL|LR))?\s*(.*)$/i.exec(stmts[0]);
    if (!head) {
      const kind = (stmts[0].split(/\s/)[0] || '').replace(/[^\w-]/g, '');
      throw fail(tr('imp.err.mermaidKind', { kind: kind || '?' }));
    }
    const dir = (head[2] || 'TB').toUpperCase();
    const g = { mm: 'flowchart', directed: true, direction: dir === 'TD' ? 'TB' : dir, nodes: new Map(), edges: [], clusters: 0, subgraphs: [], title, notes: [] };
    if (head[3]) stmts.splice(1, 0, head[3]);
    const classes = new Map(), pending = [], subs = [], allSubs = []; // subs: the subgraphs open here (a node joins the outermost)
    const node = (id) => { let n = g.nodes.get(id); if (!n) { n = { id, label: id, shapeName: 'Rectangle', extra: {} }; g.nodes.set(id, n); } if (subs.length && !n.sub) n.sub = subs[0].id; return n; };
    const ID = /^[^\s\-=.~<>&|"[\](){}:;,]+(?:-(?![-.>])[^\s\-=.~<>&|"[\](){}:;,]*)*/; // "-" only inside an id, not before an arrow
    // A node reference at s[i]: id, optional shape and label, optional :::class. Returns { id, end }.
    const readNode = (s, i) => {
      const m = ID.exec(s.slice(i)); if (!m) return null;
      const id = m[0]; let j = i + id.length;
      const n = node(id);
      if (s.startsWith('@{', j)) { // new syntax: A@{ shape: rect, label: "…" }
        const close = s.indexOf('}', j); const body = s.slice(j + 2, close < 0 ? s.length : close);
        const sh = /shape\s*:\s*"?([\w-]+)"?/.exec(body), lb = /label\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(body) || /label\s*:\s*([^,]+)/.exec(body);
        if (sh) n.shapeName = MM_NEW_SHAPES[sh[1]] || (g.notes.push(tr('imp.w.mermaidShapes')), 'Rectangle');
        if (sh && sh[1] === 'rounded') n.extra = { radius: 10 }; if (sh && /circ/.test(sh[1])) n.round = true;
        if (lb) n.label = mmText(lb[1]);
        j = close < 0 ? s.length : close + 1;
      } else {
        for (const [open, closeTok, shape, extra] of MM_SHAPES) {
          if (!s.startsWith(open, j)) continue;
          let k = j + open.length, q = false, end = -1;
          for (; k < s.length; k++) { if (s[k] === '"') q = !q; if (!q && s.startsWith(closeTok, k)) { end = k; break; } }
          if (end < 0) continue;
          n.label = mmText(s.slice(j + open.length, end)); n.shapeName = shape; n.extra = { ...extra }; n.round = !!extra.round;
          delete n.extra.round; delete n.extra.sub; delete n.extra.flag;
          if (extra.sub) n.note = 'subroutine'; if (extra.flag) g.notes.push(tr('imp.w.asymmetric'));
          j = end + closeTok.length; break;
        }
      }
      const cls = /^:::([\w-]+)/.exec(s.slice(j)); if (cls) { pending.push([id, cls[1]]); j += cls[0].length; }
      return { id, end: j };
    };
    const ARROW = /^\s*(<|o|x)?(-{2,}|={2,}|-\.+-|~{3,})(>|o(?=[\s|])|x(?=[\s|]))?/;
    const TEXTARROW = /^\s*(<|o|x)?(--|==|-\.)\s+([^|]+?)\s+(-{2,}|={2,}|\.-+)(>|o|x)?(?=\s|$|[^\s])/;
    const readEdge = (s, i) => {
      let m = TEXTARROW.exec(s.slice(i)), label = '', tail, body, headTok;
      if (m && !/-->|==>|-\.->/.test(m[3])) { tail = m[1]; body = m[2]; label = mmText(m[3]); headTok = m[5]; i += m[0].length; }
      else {
        m = ARROW.exec(s.slice(i)); if (!m) return null;
        tail = m[1]; body = m[2]; headTok = m[3]; i += m[0].length;
        const lab = /^\s*\|([^|]*)\|/.exec(s.slice(i)); if (lab) { label = mmText(lab[1]); i += lab[0].length; }
      }
      const end = (t) => t === '>' || t === '<' ? 'filledArrow' : t === 'o' ? 'openCircle' : t === 'x' ? 'bar' : 'none';
      if (headTok === 'x' || tail === 'x') g.notes.push(tr('imp.w.crossArrows'));
      return { end: i, edge: { label, head: end(headTok), tail: end(tail), pattern: body[0] === '-' && body.includes('.') ? 'dot' : 'solid', width: body[0] === '=' ? 2.5 : 1, invisible: body[0] === '~' } };
    };
    const skip = (s, i) => { while (i < s.length && /\s/.test(s[i])) i++; return i; };
    for (const st of stmts.slice(1)) {
      let m;
      if ((m = /^subgraph\b\s*(.*)$/i.exec(st))) {
        const sg = subgraphOf(m[1], allSubs.length); allSubs.push(sg); g.clusters++;
        if (subs.length) g.notes.push(tr('imp.w.nestedSubgraphs')); else g.subgraphs.push(sg);
        subs.push(sg); continue;
      }
      if (/^end$/i.test(st)) { subs.pop(); continue; }
      if (/^direction\s+\w+$/i.test(st)) { g.notes.push(tr('imp.w.subgraphDir')); continue; }
      if ((m = /^classDef\s+([\w,-]+)\s+(.+)$/i.exec(st))) { const s = mmStyle(m[2]); m[1].split(',').forEach(c => classes.set(c.trim(), s)); continue; }
      if ((m = /^class\s+(.+?)\s+([\w-]+)$/i.exec(st))) { m[1].split(',').forEach(id => pending.push([id.trim(), m[2]])); continue; }
      if ((m = /^style\s+(\S+)\s+(.+)$/i.exec(st))) { Object.assign(node(m[1]), { style: { ...(node(m[1]).style || {}), ...mmStyle(m[2]) } }); continue; }
      if (/^(linkStyle|click|accTitle|accDescr|title)\b/i.test(st)) { g.notes.push(tr('imp.w.linkStyle')); continue; }
      // a chain: A & B --> C -- text --> D
      let i = 0, groupPrev = null;
      const readGroup = () => {
        const ids = [];
        for (;;) {
          i = skip(st, i); const r = readNode(st, i); if (!r) break;
          ids.push(r.id); i = skip(st, r.end);
          if (st[i] === '&') { i++; continue; } break;
        }
        return ids;
      };
      groupPrev = readGroup();
      if (!groupPrev.length) { g.notes.push(tr('imp.w.unknownLines')); continue; }
      for (;;) {
        const e = readEdge(st, i); if (!e) break;
        i = e.end; const next = readGroup(); if (!next.length) break;
        for (const f of groupPrev) for (const t of next) g.edges.push({ from: f, to: t, ...e.edge });
        groupPrev = next;
      }
      if (skip(st, i) < st.length) g.notes.push(tr('imp.w.partialLines'));
    }
    // an edge to a subgraph (Mermaid allows it) has no node to go to: it is left out
    for (const sg of allSubs) if (g.nodes.has(sg.id)) { g.nodes.delete(sg.id); g.edges = g.edges.filter(e => e.from !== sg.id && e.to !== sg.id); g.notes.push(tr('imp.w.subgraphEdges')); }
    g.subgraphs = g.subgraphs.filter(sg => [...g.nodes.values()].some(n => n.sub === sg.id));
    for (const [id, cls] of pending) { const s = classes.get(cls) || (cls === 'default' ? null : null); if (s && g.nodes.has(id)) node(id).style = { ...s, ...(node(id).style || {}) }; }
    if (classes.has('default')) for (const n of g.nodes.values()) n.style = { ...classes.get('default'), ...(n.style || {}) };
    for (const n of g.nodes.values()) {
      const s = n.style || {};
      Object.assign(n, { fill: s.fill || '#ECECFF', stroke: s.stroke || '#9370DB', fontColor: s.fontColor || null, strokeWidth: s.width || 1, dashed: !!s.dashed, bold: !!s.bold });
    }
    if (!g.nodes.size) throw fail('il diagramma non ha nodi.');
    return g;
  }


  /* ---------- Sequence diagrams ---------- */
  // Time runs down in steps: each message has its place t; each activation a span [from, to] on its lifeline. A
  // message ends on an activation: the one opened on that lifeline (activate, +), else an implicit one that spans its
  // lifeline's messages since the last explicit activation.
  const SEQ_ARROWS = { '->>': 'sync', '-->>': 'reply', '-)': 'async', '--)': 'reply', '->': 'sync', '-->': 'reply', '-x': 'async', '--x': 'reply', '<<->>': 'sync', '<<-->>': 'reply' };
  const SEQ_MSG = /^(.+?)\s*(<<-->>|<<->>|-->>|->>|--x|-x|--\)|-\)|-->|->)\s*([+-]?)\s*([^:]+?)\s*(?::(.*))?$/;
  const STEP = 40;
  function parseSequence(lines, title) {
    const m = { mm: 'sequence', title, parts: [], acts: [], msgs: [], notes: [] };
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    const byId = new Map(), state = new Map();
    const part = (id, label) => { let p = byId.get(id); if (!p) { p = { id, label: label || id }; byId.set(id, p); m.parts.push(p); } else if (label) p.label = label; return p; };
    const S = (id) => { if (!state.has(id)) state.set(id, { stack: [], imp: null }); return state.get(id); };
    const newAct = (id, from, explicit) => { const a = { p: id, from, to: from, explicit }; m.acts.push(a); return a; };
    // the activation a message at `at` starts from or ends on
    const endpoint = (id, at) => {
      const s = S(id);
      if (s.stack.length) { const a = s.stack[s.stack.length - 1]; a.to = Math.max(a.to, at); return { a }; }
      if (s.imp) { const prev = s.imp.to; s.imp.to = at; return { a: s.imp, prev }; }
      s.imp = newAct(id, at, false); return { a: s.imp, made: true };
    };
    const creating = new Set(), destroying = new Set(), gone = new Set();
    let t = STEP, last = null, auto = false, num = 0, seen = false;
    for (const raw of lines) {
      const s = raw.trim().replace(/;$/, ''); let r;
      if (!s) continue;
      if (!seen) { seen = true; if (/^sequenceDiagram\b/.test(s)) continue; }
      if ((r = /^title\s*:?\s*(.+)$/i.exec(s))) { m.title = r[1].trim(); continue; }
      if (/^autonumber\b/i.test(s)) { auto = true; continue; }
      if ((r = /^(create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(s))) {
        const id = r[3].trim(); part(id, r[4] ? mmText(r[4]) : null);
        if (r[2].toLowerCase() === 'actor') note('imp.w.seqActors');
        if (r[1]) creating.add(id);
        continue;
      }
      if ((r = /^(activate|deactivate)\s+(.+)$/i.exec(s))) {
        const id = r[2].trim(), s0 = S(id), at = last ? last.t : t; part(id);
        if (r[1].toLowerCase() === 'activate') {
          const a = newAct(id, at, true);
          // the message just before ends on the new activation, not on the implicit one made for it
          if (last && last.dst === id && last.dstInfo) {
            if (last.dstInfo.made) m.acts.splice(m.acts.indexOf(last.dstInfo.a), 1); else if (last.dstInfo.prev != null) last.dstInfo.a.to = last.dstInfo.prev;
            last.dstAct = a; last.dstInfo = null;
          }
          s0.stack.push(a); s0.imp = null;
        } else { const a = s0.stack.pop(); if (a) a.to = Math.max(a.to, at); }
        continue;
      }
      if ((r = /^destroy\s+(.+)$/i.exec(s))) { destroying.add(r[1].trim()); continue; }
      if (/^note\b/i.test(s)) { note('imp.w.seqNotes'); continue; }
      if (/^(loop|alt|else|opt|par|par_over|and|critical|option|break|rect|box|end)\b/i.test(s)) { note('imp.w.seqFragments'); continue; }
      if (/^(links?|properties|details)\b/i.test(s)) { note('imp.w.linkStyle'); continue; }
      if (!(r = SEQ_MSG.exec(s))) { note('imp.w.unknownLines'); continue; }
      const a = r[1].trim(), arrow = r[2], mod = r[3], b = r[4].trim();
      if (gone.has(a) || gone.has(b)) { note('imp.w.seqAfterDestroy'); continue; }
      part(a); part(b);
      if (/x|<</.test(arrow) || arrow === '->' || arrow === '-->') note('imp.w.seqArrows');
      let text = r[5] != null ? mmText(r[5]) : '';
      if (auto) text = (++num + '. ' + text).trim();
      const x = { t, text, kind: SEQ_ARROWS[arrow], src: null, dst: b, dstAct: null, dstInfo: null, self: a === b, create: false };
      if (creating.has(b) && !x.self) { // creation: to the head of the new object, which comes down to it
        creating.delete(b); x.create = true; x.src = endpoint(a, t).a;
        m.msgs.push(x); last = x; t += STEP * 2;
        if (mod === '+') { const act = newAct(b, t - 10, true); S(b).stack.push(act); }
        continue;
      }
      if (mod === '-') { const s0 = S(a), top = s0.stack.pop(); if (top) { top.to = Math.max(top.to, t); x.src = top; } else x.src = endpoint(a, t).a; }
      else x.src = endpoint(a, t).a;
      if (x.self) { // to a short activation nested in the caller
        const act = newAct(a, t + 6, mod === '+'); act.to = t + 26;
        if (mod === '+') { S(a).stack.push(act); S(a).imp = null; }
        if (!x.src.explicit) x.src.to = Math.max(x.src.to, t + 26);
        x.dstAct = act; t += 20;
      } else if (mod === '+') { const act = newAct(b, t, true); S(b).stack.push(act); S(b).imp = null; x.dstAct = act; }
      else { const e = endpoint(b, t); x.dstAct = e.a; x.dstInfo = e; }
      if (destroying.has(b) && !x.self) { // ends the lifeline of b on an X
        x.kind = 'destroy'; destroying.delete(b); gone.add(b);
        const s0 = S(b); s0.stack.forEach(q => { q.to = Math.max(q.to, t); }); s0.stack = []; s0.imp = null;
      } else if (destroying.has(a)) { destroying.delete(a); gone.add(a); note('imp.w.seqDestroySelf'); }
      m.msgs.push(x); last = x; t += STEP;
    }
    const end = last ? last.t : t; // activations still open close at the last message
    for (const s0 of state.values()) s0.stack.forEach(a => { a.to = Math.max(a.to, end); });
    if (!m.parts.length) throw fail(tr('imp.err.mermaidNoParts'));
    return m;
  }
  function fromSequence(m, title) {
    const I = H(), frag = I.newFragment(title), objs = frag.layers[0].objects;
    m.notes.forEach(n => frag.notes.warn(n));
    const gid = M.uid('g'), f = I.font({ size: 11 }), hf = I.font({ bold: true });
    const widest = Math.max(0, ...m.msgs.map(x => I.measure(x.text || ' ', f).w), ...m.parts.map(p => I.measure(p.label, hf).w));
    const laneSize = Math.round(Math.max(160, Math.min(360, widest + 60)));
    const L = { ...Layout.defaultsFor('swimlane'), type: 'swimlane', kind: 'sequence', laneSize, origin: { x: 0, y: 0 } };
    const head = new Map(), act = new Map();
    m.parts.forEach((p, i) => {
      const o = I.shapeObj(0, 0, laneSize, L.headerSize, { text: p.label, fill: I.solid('#e8edf6'), font: hf });
      Object.assign(o, { layoutLane: 'lane', layoutOrder: i, group: gid }); head.set(p.id, o); objs.push(o);
    });
    for (const a of m.acts) { // 10 pt above its first message and below its last
      const o = I.shapeObj(0, 0, 16, Math.max(20, a.to - a.from + 20), { fill: I.solid('#ffffff') });
      Object.assign(o, { magnets: 'lr', layoutLaneId: head.get(a.p).id, layoutPos: { u: Math.round((laneSize - 16) / 2), v: a.from - 10 }, layoutAt: { x: 0, y: 0 }, group: gid }); // layoutAt: not moved by hand
      act.set(a, o); objs.push(o);
    }
    for (const x of m.msgs) {
      const a = act.get(x.src), b = x.create ? head.get(x.dst) : act.get(x.dstAct); if (!a || !b) continue;
      const k = x.create ? 'create' : x.self ? 'self' : x.kind, r = M.SEQ_MSGS[k];
      const l = I.lineObj([{ x: 0, y: 0 }, { x: 10, y: 0 }], { from: a.id, to: b.id, head: r.head, tail: 'none', text: r.stereo ? (x.text ? r.stereo + '\n' + x.text : r.stereo) : x.text, stroke: I.stroke('#000000', 1, r.pattern), font: f });
      l.seqMsg = k; l.group = gid;
      if (!x.self) l.layoutMsgAt = x.t - (x.src.from - 10); // its place: from the top of the activation it leaves
      objs.push(l);
    }
    place(frag, gid, m.title || title, L, objs);
    frag.target = 'sequence';
    return frag;
  }

  /* ---------- Flowcharts as complex objects ---------- */
  // What a flowchart becomes: Activity when it has subgraphs (its lanes), Hierarchical when it is a tree (one root,
  // one parent per node, all reached), Orthogonal otherwise.
  function flowTarget(g) {
    if (g.subgraphs && g.subgraphs.length) return 'activity';
    const n = g.nodes.size, es = g.edges, indeg = new Map();
    if (es.length !== n - 1) return 'orthogonal';
    for (const e of es) { if (e.from === e.to) return 'orthogonal'; indeg.set(e.to, (indeg.get(e.to) || 0) + 1); }
    if ([...indeg.values()].some(v => v > 1)) return 'orthogonal';
    const roots = [...g.nodes.keys()].filter(id => !indeg.has(id)); if (roots.length !== 1) return 'orthogonal';
    const seen = new Set([roots[0]]), todo = [roots[0]];
    while (todo.length) { const id = todo.pop(); for (const e of es) if (e.from === id && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to); } }
    return seen.size === n ? 'hierarchical' : 'orthogonal';
  }
  // The fragment's complex object: laid out once here (the document lays it out again)
  function place(frag, gid, name, L, objs) {
    const group = { id: gid, parent: null, name, layout: L };
    const host = { id: gid, diagram: group, objects: objs, get layout() { return group.layout; }, set layout(v) { group.layout = v; }, name };
    try { Layout.apply(host); } catch (e) { throw fail(tr('imp.err.layout', { message: e.message })); }
    frag.groups.push(group);
    return host;
  }
  function fromFlowchart(g, opt, title) {
    const I = H();
    if (opt.result === 'shapes') return I.fromGraph(g, opt, title, g.notes);
    const target = flowTarget(g);
    if (target === 'hierarchical') { const frag = I.fromGraph(g, { ...opt, engine: 'hierarchical' }, title, g.notes); frag.target = target; return frag; }
    const frag = I.newFragment(title), objs = frag.layers[0].objects;
    g.notes.forEach(n => frag.notes.warn(n));
    const { ids } = I.graphObjects(g, { ...opt, edges: 'connectors' }, frag);
    const dir = opt.direction && opt.direction !== 'file' ? opt.direction : g.direction, gid = M.uid('g');
    objs.forEach(o => { o.group = gid; });
    // the nodes placed by the layered layout first, then kept (Orthogonal) or brought into their lanes (Activity)
    const first = { id: gid, diagram: { layout: { ...Layout.defaultsFor('hierarchical'), type: 'hierarchical', direction: dir, origin: { x: 0, y: 0 } } }, objects: objs };
    Object.defineProperty(first, 'layout', { get() { return first.diagram.layout; }, set(v) { first.diagram.layout = v; } });
    Layout.apply(first); Layout.clear(first);
    objs.forEach(o => { delete o.layoutAt; delete o.layoutOrder; });
    let L;
    if (target === 'orthogonal') L = { ...Layout.defaultsFor('orthogonal'), type: 'orthogonal', direction: /LR|RL/.test(dir) ? 'LR' : 'TB', origin: { x: 0, y: 0 } };
    else {
      const vert = !/LR|RL/.test(dir), rev = /BT|RL/.test(dir), pad = 20, hf = I.font({ bold: true });
      L = { ...Layout.defaultsFor('swimlane'), type: 'swimlane', kind: 'activity', orient: vert ? 'vertical' : 'horizontal', sizing: 'adaptive', origin: { x: 0, y: 0 } };
      const nodeOf = new Map([...ids].map(([nid, oid]) => [oid, g.nodes.get(nid)]));
      const nodes = objs.filter(o => o.type !== 'line');
      const lanes = g.subgraphs.map(s => ({ key: s.id, title: s.title }));
      if (nodes.some(o => !nodeOf.get(o.id).sub)) lanes.push({ key: undefined, title: tr('diagram.lane', { n: lanes.length + 1 }) });
      const along = (o) => vert ? [o.y, o.h] : [o.x, o.w], across = (o) => vert ? o.w : o.h;
      const lo = Math.min(...nodes.map(o => along(o)[0])), hi = Math.max(...nodes.map(o => along(o)[0] + along(o)[1]));
      const vOf = (o) => { const [s, l] = along(o); return Math.round(pad + (rev ? hi - (s + l) : s - lo)); };
      const heads = lanes.map((ln, i) => {
        const hd = I.shapeObj(0, 0, 200, L.headerSize, { text: ln.title, fill: I.solid('#e8edf6'), font: hf });
        Object.assign(hd, { layoutLane: 'lane', layoutOrder: i, group: gid });
        // the nodes of the lane, in runs that overlap along the flow: side by side, the run centred
        const mine = nodes.filter(o => nodeOf.get(o.id).sub === ln.key).map(o => ({ o, v: vOf(o), a: across(o), l: along(o)[1] })).sort((p, q) => p.v - q.v);
        const runs = [];
        for (const n of mine) { const r = runs[runs.length - 1]; if (r && n.v < r.end) { r.list.push(n); r.end = Math.max(r.end, n.v + n.l); } else runs.push({ list: [n], end: n.v + n.l }); }
        const gap = 40, span = (r) => r.list.reduce((t, n) => t + n.a, 0) + gap * (r.list.length - 1); // gap: kept after the grid rounding
        const W = Math.round(Math.max(200, I.measure(ln.title, hf).w + 40, ...runs.map(r => span(r) + 2 * pad)));
        hd.layoutLaneSize = W;
        runs.forEach(r => { let u = (W - span(r)) / 2; r.list.forEach(n => { n.o.layoutLaneId = hd.id; n.o.layoutPos = { u: Math.round(u), v: n.v }; n.o.layoutAt = { x: n.o.x, y: n.o.y }; u += n.a + gap; }); });
        return hd;
      });
      objs.unshift(...heads);
    }
    place(frag, gid, g.title || title, L, objs);
    frag.target = target;
    return frag;
  }
  function build(g, opt, title) { return g.mm === 'sequence' ? fromSequence(g, title) : fromFlowchart(g, opt, title); }

  window.MermaidIO = { prep, kindOf, parse, flowTarget, build };
})();
