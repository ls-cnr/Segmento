/* Segmento — Mermaid: reading diagrams written in Mermaid (docs/ANALISI_MERMAID.md) and turning them into the app's
 * complex objects. Own parsers, no Mermaid library: they cover the common syntax, what they do not understand goes to
 * the import report.
 *   - flowchart / graph: with subgraphs → Activity (a lane per subgraph); a tree → Hierarchical; else Orthogonal
 *     (or independent shapes, as the import panel asks);
 *   - sequenceDiagram → Sequence: participants → lifelines, messages → messages between activations (sync, async,
 *     reply, create, destroy, self), activate / deactivate and +/- → activations;
 *   - classDiagram → UML Classes; stateDiagram → a Script of the Statechart profile; erDiagram → a Script of the ER
 *     profile (the Scripts made by the app itself in a scratch document, App.inScratch);
 *   - gantt → Gantt (sections → summaries, milestones, after → FS); mindmap → Radial; pie → Computed pie;
 *     xychart-beta → Computed bars (or lines, when it has only lines).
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
    return /^(flowchart|graph)$/i.test(k) ? 'flowchart' : k === 'sequenceDiagram' ? 'sequence' : /^classDiagram(-v2)?$/.test(k) ? 'class' : /^stateDiagram(-v2)?$/.test(k) ? 'state' : k === 'erDiagram' ? 'er' : k === 'gantt' ? 'gantt' : k === 'mindmap' ? 'mindmap' : k === 'pie' ? 'pie' : /^xychart(-beta)?$/.test(k) ? 'xy' : k;
  }
  function parse(text) {
    const p = prep(text), kind = kindOf(text);
    if (!p.keyword) throw fail(tr('imp.err.mermaidEmpty'));
    if (kind === 'flowchart') return parseFlowchart(p.src, p.title);
    if (kind === 'sequence') return parseSequence(p.src.split('\n'), p.title);
    if (kind === 'class') return parseClasses(p.src.split('\n'), p.title);
    if (kind === 'state') return parseStates(p.src.split('\n'), p.title);
    if (kind === 'er') return parseER(p.src.split('\n'), p.title);
    if (kind === 'gantt') return parseGantt(p.src.split('\n'), p.title);
    if (kind === 'mindmap') return parseMindmap(p.src.split('\n'), p.title);
    if (kind === 'pie') return parsePie(p.src.split('\n'), p.title);
    if (kind === 'xy') return parseXY(p.src.split('\n'), p.title);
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
      if (s.stack.length) { const a = s.stack[s.stack.length - 1]; a.to = Math.max(a.to, at); return { a, open: true }; }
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
          if (last && last.dst === id && last.dstInfo && !last.dstInfo.open) { // not when it ended on an activation already open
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
      const a = act.get(x.src), b = x.create || x.kind === 'destroy' ? head.get(x.dst) : act.get(x.dstAct); if (!a || !b) continue; // a destruction ends on the lifeline, where the X is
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

  /* ---------- Placing the nodes once (the layered layout over some pairs), then they stay where they are ---------- */
  function arrange(nodes, pairs, dir) {
    const I = H(), lines = pairs.filter(([a, b]) => a !== b).map(([a, b]) => I.lineObj([{ x: 0, y: 0 }, { x: 1, y: 1 }], { from: a, to: b }));
    const host = { id: 'arrange', diagram: { layout: { ...Layout.defaultsFor('hierarchical'), type: 'hierarchical', direction: dir || 'TB', origin: { x: 0, y: 0 } } }, objects: [...nodes, ...lines] };
    Object.defineProperty(host, 'layout', { get() { return host.diagram.layout; }, set(v) { host.diagram.layout = v; } });
    Layout.apply(host); Layout.clear(host);
    nodes.forEach(o => { delete o.layoutAt; delete o.layoutOrder; });
  }
  const DIRS = { TB: 'TB', TD: 'TB', BT: 'BT', LR: 'LR', RL: 'RL' };
  const unq = (s) => String(s).trim().replace(/^"([\s\S]*)"$/, '$1');

  /* ---------- Class diagrams → UML Classes ---------- */
  // [token, relation, the side the line starts from]: our line goes from the child, the part, the client (head at `to`)
  const CLASS_RELS = [['<|--', 'generalization', 'b'], ['--|>', 'generalization', 'a'], ['<|..', 'realization', 'b'], ['..|>', 'realization', 'a'],
    ['*--', 'composition', 'b'], ['--*', 'composition', 'a'], ['o--', 'aggregation', 'b'], ['--o', 'aggregation', 'a'],
    ['<--', 'association', 'b'], ['-->', 'association', 'a'], ['<..', 'dependency', 'b'], ['..>', 'dependency', 'a'], ['--', 'association', 'a'], ['..', 'dependency', 'a']];
  const CLASS_REL = new RegExp('^("[^"]+"|[\\w.$-]+(?:~[^~]*~)?)\\s*(?:"([^"]*)"\\s*)?(' + CLASS_RELS.map(r => r[0].replace(/[|*.()]/g, '\\$&')).join('|') + ')\\s*(?:"([^"]*)"\\s*)?("[^"]+"|[\\w.$-]+(?:~[^~]*~)?)\\s*(?::\\s*(.*))?$');
  const generic = (s) => String(s).replace(/~([^~]*)~/g, '<$1>');
  // +String owner → +owner : String · +deposit(amount) bool → +deposit(amount) : bool
  function classMember(s, note) {
    s = s.trim(); if (/[$*]$/.test(s)) { note('imp.w.classStatic'); s = s.slice(0, -1).trim(); }
    const m = /^([+\-#~]?)\s*([\s\S]*)$/.exec(s), vis = m[1]; let rest = generic(m[2]).trim();
    if (rest.includes('(')) { const r = /^(.*\))\s*(.*)$/.exec(rest); return { op: true, text: vis + (r ? r[1] + (r[2].trim() ? ' : ' + r[2].trim() : '') : rest) }; }
    const a = /^(\S+)\s+(\S+)$/.exec(rest); if (a && !rest.includes(':')) rest = a[2] + ' : ' + a[1];
    return { op: false, text: vis + rest };
  }
  function parseClasses(lines, title) {
    const m = { mm: 'class', title, classes: new Map(), rels: [], notes: [], dir: 'TB' };
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    const cls = (raw) => {
      const id = unq(raw).replace(/~[^~]*~$/, '');
      let c = m.classes.get(id); if (!c) { c = { id, name: generic(unq(raw)), attrs: [], ops: [], kind: 'class', stereo: '' }; m.classes.set(id, c); }
      if (/~[^~]*~$/.test(unq(raw))) c.name = generic(unq(raw));
      return c;
    };
    const stereo = (c, s) => { const k = s.trim().toLowerCase(); if (k === 'interface') c.kind = 'interface'; else if (k === 'abstract') c.kind = 'abstract'; else if (k === 'enumeration' || k === 'enum') c.kind = 'enum'; else c.stereo = '«' + s.trim() + '»'; };
    const blocks = []; let r, seen = false;
    for (const raw of lines) {
      const s = raw.trim(); if (!s) continue;
      if (!seen) { seen = true; if (/^classDiagram(-v2)?\b/.test(s)) continue; }
      const open = blocks[blocks.length - 1];
      if (open && open.type === 'class') { // inside class X { … }
        if (s === '}') { blocks.pop(); continue; }
        if ((r = /^<<(.+)>>$/.exec(s))) { stereo(open.c, r[1]); continue; }
        const mb = classMember(s, note); (mb.op ? open.c.ops : open.c.attrs).push(mb.text); continue;
      }
      if (s === '}') { blocks.pop(); continue; }
      if ((r = /^direction\s+(\w+)$/i.exec(s))) { m.dir = DIRS[r[1].toUpperCase()] || 'TB'; continue; }
      if ((r = /^namespace\s+\S+\s*\{?$/.exec(s))) { note('imp.w.classNamespaces'); blocks.push({ type: 'ns' }); continue; }
      if (/^note\b/i.test(s)) { note('imp.w.mmNotes'); continue; }
      if (/^(classDef|cssClass|style|click|link|callback)\b/.test(s)) { note('imp.w.mmStyles'); continue; }
      if ((r = /^<<(.+)>>\s*(\S+)$/.exec(s))) { stereo(cls(r[2]), r[1]); continue; }
      if ((r = /^class\s+("[^"]+"|[\w.$-]+(?:~[^~]*~)?)\s*\{(.*)\}$/.exec(s))) { // on one line: class X { +member; +other() }
        const c = cls(r[1]); r[2].split(';').map(x => x.trim()).filter(Boolean).forEach(x => { if (/^<<(.+)>>$/.test(x)) stereo(c, x.slice(2, -2)); else { const mb = classMember(x, note); (mb.op ? c.ops : c.attrs).push(mb.text); } });
        continue;
      }
      if ((r = /^class\s+("[^"]+"|[\w.$-]+(?:~[^~]*~)?)(?:\s*\["([^"]*)"\])?(?::::[\w-]+)?\s*(\{)?\s*(?:<<(.+)>>)?\s*$/.exec(s))) {
        const c = cls(r[1]); if (r[2]) c.name = r[2]; if (r[4]) stereo(c, r[4]);
        if (r[3]) blocks.push({ type: 'class', c });
        continue;
      }
      if ((r = CLASS_REL.exec(s))) {
        const [, a, ca, tok, cb, b, label] = r, def = CLASS_RELS.find(x => x[0] === tok);
        const A = cls(a), B = cls(b), fromA = def[2] === 'a';
        m.rels.push({ from: fromA ? A.id : B.id, to: fromA ? B.id : A.id, rel: def[1], text: label ? mmText(label) : '', fromMult: fromA ? ca : cb, toMult: fromA ? cb : ca });
        continue;
      }
      if ((r = /^("[^"]+"|[\w.$-]+)\s*:\s*(.+)$/.exec(s))) { const c = cls(r[1]), mb = classMember(r[2], note); (mb.op ? c.ops : c.attrs).push(mb.text); continue; }
      note('imp.w.unknownLines');
    }
    if (!m.classes.size) throw fail(tr('imp.err.mermaidNoNodes'));
    return m;
  }
  function fromClasses(m, title) {
    const I = H(), frag = I.newFragment(title), objs = frag.layers[0].objects, gid = M.uid('g'), ids = new Map();
    m.notes.forEach(n => frag.notes.warn(n));
    for (const c of m.classes.values()) {
      const o = I.shapeObj(0, 0, 120, 60, { text: '', radius: 0, fill: I.solid('#ffffff') });
      o.uml = { kind: c.kind, name: c.name, attrs: c.attrs.join('\n'), ops: c.ops.join('\n') }; if (c.stereo) o.uml.stereotype = c.stereo;
      const L = Render.umlLayout(o); o.w = L.w; o.h = L.h; o.group = gid;
      ids.set(c.id, o.id); objs.push(o);
    }
    const UP = ['generalization', 'realization', 'composition', 'aggregation']; // drawn below what they point to
    const pairs = [];
    for (const r of m.rels) {
      const a = ids.get(r.from), b = ids.get(r.to), R = M.UML_RELS[r.rel];
      const l = I.lineObj([{ x: 0, y: 0 }, { x: 1, y: 1 }], { from: a, to: b, head: R.head, tail: 'none', text: r.text, stroke: I.stroke('#000000', 1, R.pattern), font: I.font({ size: 11 }) });
      l.umlRel = r.rel; l.group = gid;
      if (R.ends && (r.fromMult || r.toMult)) l.umlEnds = { from: { mult: r.fromMult || '', role: '' }, to: { mult: r.toMult || '', role: '' } };
      objs.push(l); pairs.push(UP.includes(r.rel) ? [b, a] : [a, b]);
    }
    arrange(objs.filter(o => o.type !== 'line'), pairs, m.dir);
    place(frag, gid, m.title || title, { ...Layout.defaultsFor('orthogonal'), type: 'orthogonal', kind: 'class', origin: { x: 0, y: 0 } }, objs);
    frag.target = 'class';
    return frag;
  }

  /* ---------- Script diagrams (a profile of the library), made in a scratch document by the app itself ---------- */
  async function scriptFragment(file, title, name, fill) {
    if (!window.YAML) await Profile.load();
    const b = (window.PROFILE_BUILTIN || []).find(x => x.file === file); if (!b) throw fail(tr('imp.err.noProfile', { name: file }));
    const frag = H().newFragment(title);
    App.inScratch((c) => {
      const gid = App.createDiagram('script', { x: 0, y: 0, source: b.source }), layer = App.activeLayer();
      const sample = new Set(layer.objects.filter(o => o.group === gid).map(o => o.id));
      const h = App.host(gid), P = Profile.parse(h.layout.profile.source).profile;
      const node = (type, attrs) => {
        const o = App.makeShape(0, 0, 120, 60); o.group = gid; layer.objects.push(o);
        App.scriptTypeShape(App.host(gid), P, o, type); o.pattrs = { ...o.pattrs, ...attrs };
        const T = P.nodes[type]; if (T && T.text) { o.text = Profile.render(T.text, o.pattrs); o._ptext = o.text; }
        return o;
      };
      const edge = (type, a, z, attrs) => {
        const l = App.makeLine(M.center(a), M.center(z), a.id, z.id); l.group = gid; layer.objects.push(l);
        const E = P.edges[type]; l.ptype = type; l.pattrs = { ...Profile.defaults(E), ...attrs }; if (E.label) l.text = Profile.render(E.label, l.pattrs);
        return l;
      };
      const settle = () => { App.changed(); };
      fill({ node, edge, settle, drop: () => { layer.objects = layer.objects.filter(o => !sample.has(o.id)); } });
      App.changed();
      const g = c.groups.find(x => x.id === gid); g.name = name || title;
      frag.layers[0].objects.push(...layer.objects.filter(o => o.group === gid)); frag.groups.push(g);
    });
    return frag;
  }

  /* ---------- State diagrams → Statechart ---------- */
  function parseStates(lines, title) {
    const m = { mm: 'state', title, states: new Map(), trans: [], notes: [], dir: 'TB' };
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    const scope = [null], cur = () => scope[scope.length - 1];
    const st = (id) => { let s = m.states.get(id); if (!s) { s = { id, name: id, type: 'State', parent: cur() }; m.states.set(id, s); } return s; };
    const pseudo = (type) => { const id = `[*]${type}@${cur() || ''}`; let s = m.states.get(id); if (!s) { s = { id, name: '', type, parent: cur() }; m.states.set(id, s); } return s; };
    let r, seen = false, inNote = false;
    for (const raw of lines) {
      const s = raw.trim(); if (!s) continue;
      if (!seen) { seen = true; if (/^stateDiagram(-v2)?\b/.test(s)) continue; }
      if (inNote) { if (/^end\s+note$/i.test(s)) inNote = false; continue; }
      if ((r = /^direction\s+(\w+)$/i.exec(s))) { m.dir = DIRS[r[1].toUpperCase()] || 'TB'; continue; }
      if (/^note\b/i.test(s)) { note('imp.w.mmNotes'); if (!/:/.test(s)) inNote = true; continue; }
      if (s === '}') { scope.pop(); if (!scope.length) scope.push(null); continue; }
      if (s === '--') { note('imp.w.stateConcurrency'); continue; }
      if (/^(classDef|class|style|click)\b/.test(s)) { note('imp.w.mmStyles'); continue; }
      if ((r = /^state\s+"([^"]*)"\s+as\s+(\S+?)\s*(\{)?$/.exec(s))) { const x = st(r[2]); x.name = mmText(r[1]); if (r[3]) scope.push(x.id); continue; }
      if ((r = /^state\s+(\S+?)\s*(?:<<(\w+)>>)?\s*(\{)?$/.exec(s))) { const x = st(r[1]); if (r[2]) note('imp.w.statePseudo'); if (r[3]) scope.push(x.id); continue; }
      if ((r = /^(\S+?)\s*-->\s*(\S+?)\s*(?::\s*(.*))?$/.exec(s))) {
        const a = r[1] === '[*]' ? pseudo('Initial') : st(r[1].replace(/:::[\w-]+$/, '')), b = r[2] === '[*]' ? pseudo('Final') : st(r[2].replace(/:::[\w-]+$/, ''));
        const lab = /^([^[/]*?)\s*(?:\[([^\]]*)\])?\s*(?:\/\s*(.*))?$/.exec(r[3] ? mmText(r[3]) : '') || [];
        m.trans.push({ from: a.id, to: b.id, event: (lab[1] || '').trim(), guard: (lab[2] || '').trim(), action: (lab[3] || '').trim() });
        continue;
      }
      if ((r = /^(\S+?)\s*:\s*(.+)$/.exec(s))) { st(r[1]).name = mmText(r[2]); continue; }
      if (/^\S+$/.test(s)) { st(s); continue; }
      note('imp.w.unknownLines');
    }
    if (!m.states.size) throw fail(tr('imp.err.mermaidNoNodes'));
    return m;
  }
  function fromStates(m, title) {
    const I = H();
    return scriptFragment('statechart', title, m.title || title, ({ node, edge, settle, drop }) => {
      const obj = new Map();
      for (const s of m.states.values()) {
        const o = node(s.type, s.type === 'State' ? { name: s.name } : {});
        if (s.type === 'State') o.w = Math.max(o.w, Math.round(I.measure(s.name, o.font).w + 30));
        obj.set(s.id, o);
      }
      drop(); settle();
      // each composite state: its children placed inside it first (bottom up), then the composite among its siblings
      const kids = (id) => [...m.states.values()].filter(s => s.parent === id);
      const under = (sid, scopeId) => { let s = m.states.get(sid); while (s && s.parent !== scopeId) s = m.states.get(s.parent); return s ? s.id : null; };
      const rel = new Map(), PAD = 20, TOP = 34;
      const level = (scopeId) => {
        const ks = kids(scopeId); ks.forEach(k => { if (kids(k.id).length) level(k.id); });
        const pairs = m.trans.map(t => [under(t.from, scopeId), under(t.to, scopeId)]).filter(([a, b]) => a && b && a !== b).map(([a, b]) => [obj.get(a).id, obj.get(b).id]);
        const os = ks.map(k => obj.get(k.id)); arrange(os, pairs, m.dir);
        if (scopeId) { // the composite around its children
          const b = M.bbox(os, () => null), box = obj.get(scopeId);
          box.w = Math.max(box.w, Math.round(b.w + 2 * PAD)); box.h = Math.round(b.h + PAD + TOP);
          os.forEach(o => rel.set(o.id, { x: o.x - b.x + PAD, y: o.y - b.y + TOP }));
        }
      };
      level(null);
      const put = (scopeId) => kids(scopeId).forEach(k => {
        const o = obj.get(k.id), p = scopeId && obj.get(scopeId), q = rel.get(o.id);
        if (p && q) { o.x = p.x + q.x; o.y = p.y + q.y; o.pparent = p.id; }
        put(k.id);
      });
      put(null);
      for (const t of m.trans) edge('transition', obj.get(t.from), obj.get(t.to), { event: t.event, guard: t.guard, action: t.action });
    }).then(f => { m.notes.forEach(n => f.notes.warn(n)); f.target = 'state'; return f; });
  }

  /* ---------- Entity-relationship diagrams → Entity-relationship ---------- */
  const ER_LEFT = { '|o': 'zeroOrOne', '||': 'one', '}o': 'zeroOrMany', '}|': 'oneOrMany' }, ER_RIGHT = { 'o|': 'zeroOrOne', '||': 'one', 'o{': 'zeroOrMany', '|{': 'oneOrMany' };
  const ER_REL = /^("[^"]+"|[\w.-]+)\s*(\|o|\|\||\}o|\}\|)(--|\.\.)(o\||\|\||o\{|\|\{)\s*("[^"]+"|[\w.-]+)\s*:\s*(.*)$/;
  function parseER(lines, title) {
    const m = { mm: 'er', title, entities: new Map(), rels: [], notes: [], dir: 'TB' };
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    const ent = (raw, label) => { const id = unq(raw); let e = m.entities.get(id); if (!e) { e = { id, name: id, columns: [] }; m.entities.set(id, e); } if (label) e.name = label; return e; };
    let r, seen = false, open = null;
    for (const raw of lines) {
      const s = raw.trim(); if (!s) continue;
      if (!seen) { seen = true; if (/^erDiagram\b/.test(s)) continue; }
      if (open) {
        if (s === '}') { open = null; continue; }
        if ((r = /^(\S+)\s+(\S+)(?:\s+((?:PK|FK|UK)(?:\s*,\s*(?:PK|FK|UK))*))?(?:\s+"([^"]*)")?$/.exec(s))) {
          const keys = (r[3] || '').split(/\s*,\s*/).filter(Boolean);
          if (keys.some(k => k !== 'PK') || r[4]) note('imp.w.erKeys');
          open.columns.push({ name: r[2], type: generic(r[1]), pk: keys.includes('PK') });
        } else note('imp.w.unknownLines');
        continue;
      }
      if ((r = /^direction\s+(\w+)$/i.exec(s))) { m.dir = DIRS[r[1].toUpperCase()] || 'TB'; continue; }
      if (/^(classDef|class|style)\b/.test(s)) { note('imp.w.mmStyles'); continue; }
      if ((r = /^("[^"]+"|[\w.-]+)(?:\s*\[\s*"?([^"\]]*)"?\s*\])?\s*\{$/.exec(s))) { open = ent(r[1], r[2]); continue; }
      if ((r = ER_REL.exec(s))) {
        if (r[3] === '..') note('imp.w.erNonIdentifying');
        m.rels.push({ from: ent(r[1]).id, to: ent(r[5]).id, from_card: ER_LEFT[r[2]], to_card: ER_RIGHT[r[4]], verb: unq(r[6] || '') });
        continue;
      }
      if ((r = /^("[^"]+"|[\w.-]+)(?:\s*\[\s*"?([^"\]]*)"?\s*\])?$/.exec(s))) { ent(r[1], r[2]); continue; }
      note('imp.w.unknownLines');
    }
    if (!m.entities.size) throw fail(tr('imp.err.mermaidNoNodes'));
    // Mermaid often leaves the keys out: by convention the first attribute of an entity without a PK is its primary key
    for (const e of m.entities.values()) if (e.columns.length && !e.columns.some(c => c.pk)) { e.columns[0].pk = true; note('imp.w.erFirstPk'); }
    return m;
  }
  function fromER(m, title) {
    return scriptFragment('er', title, m.title || title, ({ node, edge, settle, drop }) => {
      const obj = new Map();
      for (const e of m.entities.values()) obj.set(e.id, node('Entity', { name: e.name, columns: e.columns }));
      drop(); settle(); // the entities get the size of their compartments
      arrange([...obj.values()], m.rels.map(r => [obj.get(r.from).id, obj.get(r.to).id]), m.dir);
      for (const r of m.rels) edge('rel', obj.get(r.from), obj.get(r.to), { from_card: r.from_card, to_card: r.to_card, verb: r.verb });
    }).then(f => { m.notes.forEach(n => f.notes.warn(n)); f.target = 'er'; return f; });
  }


  /* ---------- Gantt → Gantt ---------- */
  const DAY = 86400000;
  // A date written in the dateFormat (YYYY, YY, MM, M, DD, D, HH, mm, ss) → days since 1970 (UTC), or null
  function readDate(s, fmt) {
    const toks = [], re = fmt.replace(/YYYY|YY|MM|M|DD|D|HH|H|mm|ss|[.*+?^${}()|[\]\\]/g, (t) => {
      if (/^(YYYY|YY|MM|M|DD|D|HH|H|mm|ss)$/.test(t)) { toks.push(t); return t === 'YYYY' ? '(\\d{4})' : '(\\d{1,2})'; }
      return '\\' + t;
    });
    const m = new RegExp('^' + re + '$').exec(s.trim()); if (!m) return null;
    const v = { Y: 1970, M: 1, D: 1, h: 0, m: 0, s: 0 };
    toks.forEach((t, i) => { const n = +m[i + 1]; if (t === 'YYYY') v.Y = n; else if (t === 'YY') v.Y = 2000 + n; else if (t[0] === 'M') v.M = n; else if (t[0] === 'D') v.D = n; else if (t[0] === 'H') v.h = n; else if (t === 'mm') v.m = n; else v.s = n; });
    const t = Date.UTC(v.Y, v.M - 1, v.D, v.h, v.m, v.s); return isNaN(t) ? null : t / DAY;
  }
  const DUR = { ms: 1 / DAY, s: 1 / 86400, m: 1 / 1440, h: 1 / 24, d: 1, w: 7, M: 30, y: 365 };
  const readDuration = (s) => { const m = /^(\d+(?:\.\d+)?)(ms|s|m|h|d|w|M|y)$/.exec(s.trim()); return m ? +m[1] * DUR[m[2]] : null; };
  function parseGantt(lines, title) {
    const m = { mm: 'gantt', title, items: [], sections: [], notes: [], fmt: 'YYYY-MM-DD' };
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    const byId = new Map(); let section = null, prevEnd = null, seen = false, r, n = 0;
    for (const raw of lines) {
      const s = raw.trim().replace(/;$/, ''); if (!s) continue;
      if (!seen) { seen = true; if (/^gantt\b/.test(s)) continue; }
      if ((r = /^title\s+(.+)$/i.exec(s))) { m.title = r[1].trim(); continue; }
      if ((r = /^dateFormat\s+(.+)$/i.exec(s))) { m.fmt = r[1].trim(); continue; }
      if (/^(axisFormat|tickInterval|todayMarker|weekday|inclusiveEndDates|topAxis|displayMode|accTitle|accDescr)\b/i.test(s)) continue;
      if (/^(excludes|includes)\b/i.test(s)) { note('imp.w.ganttExcludes'); continue; }
      if (/^(click|classDef|class|style)\b/.test(s)) { note('imp.w.mmStyles'); continue; }
      if ((r = /^section\s+(.+)$/i.exec(s))) { section = { id: '§s' + m.sections.length, name: r[1].trim() }; m.sections.push(section); m.items.push({ section }); continue; }
      if (!(r = /^(.+?)\s*:\s*(.*)$/.exec(s))) { note('imp.w.unknownLines'); continue; }
      const parts = r[2].split(',').map(x => x.trim()).filter(Boolean), tags = new Set();
      while (parts.length && /^(done|active|crit|milestone)$/.test(parts[0])) tags.add(parts.shift());
      if (tags.has('crit')) note('imp.w.ganttCrit');
      let id = null, a = null, b = null;
      if (parts.length >= 3) [id, a, b] = parts; else if (parts.length === 2) [a, b] = parts; else b = parts[0] || null;
      if (parts.length === 2 && !readDate(a, m.fmt) && !/^after\s/.test(a) && (readDate(b, m.fmt) != null || /^after\s/.test(b))) { id = a; a = b; b = null; } // id, start
      const deps = [];
      let start = null;
      if (a && /^after\s/.test(a)) {
        for (const d of a.slice(6).trim().split(/\s+/)) { const x = byId.get(d); if (x) { deps.push(x); start = Math.max(start ?? -Infinity, x.end); } else note('imp.w.ganttUnknownRef'); }
      } else if (a) { start = readDate(a, m.fmt); if (start == null) note('imp.w.ganttBadDate'); }
      if (start == null) start = prevEnd ?? 0;
      let end = null;
      if (b && /^until\s/.test(b)) { const x = byId.get(b.slice(6).trim()); if (x) end = x.start; else note('imp.w.ganttUnknownRef'); }
      else if (b) { const d = readDuration(b); end = d != null ? start + d : readDate(b, m.fmt); if (end == null) note('imp.w.ganttBadDate'); }
      if (end == null) end = start + (tags.has('milestone') ? 0 : 1);
      const it = { key: id || '§t' + (n++), name: mmText(r[1]), start, end: Math.max(start, end), milestone: tags.has('milestone'), progress: tags.has('done') ? 100 : tags.has('active') ? 50 : 0, section, deps };
      if (id) byId.set(id, it);
      m.items.push(it); prevEnd = it.end;
    }
    if (!m.items.some(x => !x.section || x.name)) throw fail(tr('imp.err.mermaidNoNodes'));
    if (!m.items.some(x => x.name)) throw fail(tr('imp.err.mermaidNoNodes'));
    return m;
  }
  function fromGantt(m, title) {
    const I = H(), frag = I.newFragment(title), objs = frag.layers[0].objects, gid = M.uid('g');
    m.notes.forEach(n => frag.notes.warn(n));
    const tasks = m.items.filter(x => x.name);
    const t0 = Math.floor(Math.min(...tasks.map(x => x.start))), t1 = Math.max(...tasks.map(x => x.end)), span = t1 - t0;
    const unit = span > 730 ? 'month' : span > 120 ? 'week' : 'day';
    const d0 = new Date(t0 * DAY), first = unit === 'month' ? Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1) / DAY : t0;
    const monthOf = (t) => { const d = new Date(t * DAY); return d.getUTCFullYear() * 12 + d.getUTCMonth() + (d.getUTCDate() - 1) / new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); };
    const at = (t) => unit === 'day' ? t - first : unit === 'week' ? (t - first) / 7 : monthOf(t) - monthOf(first);
    const iso = new Date(first * DAY).toISOString().slice(0, 10);
    const el = (kind, text, g) => { const o = App.ganttElement(kind, 0, 0); o.text = text; Object.assign(o.gantt, g); o.group = gid; objs.push(o); return o; };
    const sums = new Map(), order = new Map(), next = (p) => { const k = p || ''; const v = order.get(k) || 0; order.set(k, v + 1); return v; };
    const made = new Map();
    for (const x of m.items) {
      if (!x.name) { sums.set(x.section, el('summary', x.section.name, { order: next(null) })); continue; }
      const p = x.section ? sums.get(x.section).id : null, s = Math.max(0, Math.round(at(x.start)));
      const g = { order: next(p), start: s, progress: x.progress }; if (p) g.parent = p;
      if (!x.milestone) g.duration = Math.max(1, Math.round(at(x.end)) - s);
      made.set(x, el(x.milestone ? 'milestone' : 'task', x.name, g));
    }
    for (const x of tasks) for (const d of x.deps) {
      const a = made.get(d), b = made.get(x); if (!a || !b) continue;
      const l = App.makeLine(M.center(a), M.center(b), a.id, b.id); l.ganttDep = 'FS'; l.group = gid; objs.push(l);
    }
    place(frag, gid, m.title || title, { ...Gantt.DEFAULTS, type: 'gantt', unit, startDate: iso, origin: { x: 0, y: 0 } }, objs);
    frag.target = 'gantt';
    return frag;
  }

  /* ---------- Mind maps → Radial ---------- */
  const MIND_SHAPES = [['((', '))', 'Circle', { round: true }], ['))', '((', 'Star', {}], [')', '(', 'Cloud', {}], ['{{', '}}', 'Hexagon', {}], ['(', ')', 'Rectangle', { radius: 10 }], ['[', ']', 'Rectangle', {}]];
  function parseMindmap(lines, title) {
    const g = { mm: 'mindmap', directed: true, direction: 'TB', nodes: new Map(), edges: [], clusters: 0, title, notes: [] };
    const note = (k) => { const s = tr(k); if (!g.notes.includes(s)) g.notes.push(s); };
    const stack = []; let seen = false, k = 0, root = null;
    for (const raw of lines) {
      if (!raw.trim()) continue;
      if (!seen) { seen = true; if (/^\s*mindmap\b/.test(raw)) continue; }
      const indent = raw.replace(/\t/g, '  ').match(/^ */)[0].length; let s = raw.trim();
      if (/^::icon\(/.test(s)) { note('imp.w.mindIcons'); continue; }
      if (/:::[\w\s-]+$/.test(s)) { note('imp.w.mmStyles'); s = s.replace(/\s*:::[\w\s-]+$/, ''); }
      let label = s, shape = 'Rectangle', extra = { radius: 10 }, round = false;
      for (const [o, c, sh, ex] of MIND_SHAPES) {
        const i = s.indexOf(o); if (i < 0 || !s.endsWith(c) || s.length < i + o.length + c.length) continue;
        if (/[\s]/.test(s.slice(0, i))) continue; // the id has no spaces: else it is plain text with brackets
        label = s.slice(i + o.length, s.length - c.length); shape = sh; extra = { ...ex }; round = !!ex.round; delete extra.round; break;
      }
      const id = '§m' + (k++), n = { id, label: mmText(label), shapeName: shape, extra, round, fill: '#ECECFF', stroke: '#9370DB', strokeWidth: 1 };
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack.length ? stack[stack.length - 1].id : root;
      if (!stack.length && root) note('imp.w.mindRoots');
      g.nodes.set(id, n); if (parent) g.edges.push({ from: parent, to: id, label: '', head: 'none', tail: 'none', pattern: 'solid', width: 1 });
      if (!root) root = id;
      stack.push({ indent, id });
    }
    if (!g.nodes.size) throw fail(tr('imp.err.mermaidNoNodes'));
    return g;
  }
  function fromMindmap(g, title) {
    const frag = H().fromGraph(g, { result: 'complex', engine: 'radial', edges: 'connectors' }, title, g.notes);
    frag.target = 'mindmap';
    return frag;
  }

  /* ---------- Pie and XY charts → Computed charts ---------- */
  function parsePie(lines, title) {
    const m = { mm: 'pie', title, rows: [], notes: [] }; let seen = false, r;
    for (const raw of lines) {
      const s = raw.trim(); if (!s) continue;
      if (!seen) { seen = true; if ((r = /^pie\b(?:\s+showData)?(?:\s+title\s+(.+))?$/.exec(s))) { if (r[1]) m.title = r[1].trim(); continue; } }
      if ((r = /^title\s+(.+)$/.exec(s))) { m.title = r[1].trim(); continue; }
      if (/^showData$/.test(s)) continue;
      if ((r = /^"([^"]*)"\s*:\s*(-?[\d.]+)$/.exec(s))) { m.rows.push([r[1], +r[2]]); continue; }
      const t = tr('imp.w.unknownLines'); if (!m.notes.includes(t)) m.notes.push(t);
    }
    if (!m.rows.length) throw fail(tr('imp.err.mermaidNoNodes'));
    return m;
  }
  const list = (s) => s.replace(/^\[|\]$/g, '').split(',').map(x => unq(x.trim())).filter(x => x !== '');
  function parseXY(lines, title) {
    const m = { mm: 'xy', title, x: [], series: [], horizontal: false, notes: [] }; let seen = false, r;
    const note = (k) => { const s = tr(k); if (!m.notes.includes(s)) m.notes.push(s); };
    for (const raw of lines) {
      const s = raw.trim(); if (!s) continue;
      if (!seen) { seen = true; if ((r = /^xychart(?:-beta)?\b\s*(horizontal)?/.exec(s))) { m.horizontal = !!r[1]; continue; } }
      if ((r = /^title\s+(.+)$/.exec(s))) { m.title = unq(r[1]); continue; }
      if ((r = /^x-axis\s*(?:("[^"]*"|\w+)\s*)?(\[.*\])$/.exec(s))) { m.x = list(r[2]); continue; }
      if ((r = /^x-axis\b/.exec(s))) { note('imp.w.xyAxes'); continue; }
      if (/^y-axis\b/.test(s)) { note('imp.w.xyAxes'); continue; }
      if ((r = /^(bar|line)\s*(?:("[^"]*"|\w+)\s*)?(\[.*\])$/.exec(s))) { m.series.push({ kind: r[1], name: r[2] ? unq(r[2]) : '', values: list(r[3]).map(Number) }); continue; }
      note('imp.w.unknownLines');
    }
    if (!m.series.length) throw fail(tr('imp.err.mermaidNoNodes'));
    return m;
  }
  function chartFragment(m, title, preset, data, props) {
    const I = H(), frag = I.newFragment(title), objs = frag.layers[0].objects;
    m.notes.forEach(n => frag.notes.warn(n));
    const c = Computed.create(preset, props); const o = I.shapeObj(0, 30, c.w, c.h, c); o.computed.data = data;
    if (m.title) objs.push(I.shapeObj(0, 0, c.w, 24, { text: m.title, fill: I.fillNone(), stroke: I.noStroke(), font: I.font({ size: 14, bold: true }) }));
    objs.push(o);
    frag.target = preset;
    return frag;
  }
  function fromPie(m, title) {
    return chartFragment(m, title, 'pie', { columns: [{ name: 'label', type: 'text' }, { name: 'value', type: 'number' }], rows: m.rows });
  }
  function fromXY(m, title) {
    const bars = m.series.some(s => s.kind === 'bar');
    if (bars && m.series.some(s => s.kind === 'line')) m.notes.push(tr('imp.w.xyMixed'));
    const n = Math.max(m.x.length, ...m.series.map(s => s.values.length));
    const names = m.series.map((s, i) => s.name || (m.series.length > 1 ? tr('imp.xy.series', { n: i + 1 }) : (m.title || tr('imp.xy.values'))));
    const data = { columns: [{ name: bars ? 'label' : 'x', type: 'text' }, ...names.map(name => ({ name, type: 'number' }))],
      rows: Array.from({ length: n }, (_, i) => [m.x[i] ?? String(i + 1), ...m.series.map(s => Number.isFinite(s.values[i]) ? s.values[i] : null)]) };
    return chartFragment(m, title, bars ? 'bars' : 'lines', data, bars ? { direction: m.horizontal ? 'horizontal' : 'vertical', legend: m.series.length > 1 } : { legend: m.series.length > 1 });
  }

  // A parsed diagram → a fragment for the import (a promise: the Script profiles may still have to be loaded)
  async function build(g, opt, title) {
    if (g.mm === 'sequence') return fromSequence(g, title);
    if (g.mm === 'class') return fromClasses(g, title);
    if (g.mm === 'state') return fromStates(g, title);
    if (g.mm === 'er') return fromER(g, title);
    if (g.mm === 'gantt') return fromGantt(g, title);
    if (g.mm === 'mindmap') return fromMindmap(g, title);
    if (g.mm === 'pie') return fromPie(g, title);
    if (g.mm === 'xy') return fromXY(g, title);
    return fromFlowchart(g, opt, title);
  }

  window.MermaidIO = { prep, kindOf, parse, flowTarget, fromFlowchart, build };
})();
