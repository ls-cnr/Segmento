/* Segmento — registry of the kinds of objects (docs/ANALISI_REFACTORING.md §7.1, phase C1).
 *
 * The rest of the app asks this registry what an object is and what may be done with it, instead of testing its
 * fields here and there. Each module declares, once, the kinds and traits it brings:
 *
 *   - a KIND is what the object is, for the interface: one per object, the first that matches in `order` (highest
 *     first). It names the inspector's layout (and, from phase C2, the commands in view).
 *       Kinds.kind('computed', { order: 80, match: o => …, layout: 'computed' })
 *       Kinds.of(o)            → { name, layout, … }
 *
 *   - a TRAIT is something the object has (a line, a text, a part of a closed custom shape, locked…). An object
 *     has any number of traits; a trait may withdraw capabilities (`caps: { textEdit: false }`).
 *       Kinds.trait('computed', { match: o => …, caps: { textEdit: false, … } })
 *       Kinds.is(o, 'computed') → does the object have that trait (or kind)?
 *       Kinds.can(o, 'textEdit') → true unless one of its traits withdraws it
 *
 *   - GROUP kinds, for the groups of canvas.groups (a plain group, a reference to a custom shape, a complex object).
 *       Kinds.group('sagomaRef', { order: 50, match: g => !!g.sagoma, caps: { enter: false } })
 *       Kinds.ofGroup(g), Kinds.canGroup(g, 'enter')
 *
 *   - LAYOUTS of the inspector (phase C4): which sections a kind of selection shows, in order, and its heading.
 *     A kind names its layout (`layout`, its own name unless said otherwise); the module that brings it declares it.
 *       Kinds.layout('computed', { sections: [['computed','open'], …], heading: ctx => ({ title, subtitle, glyph }) })
 *       Kinds.layoutOf('computed') → { name, sections: [...], heading }   (sections may be a function of the others)
 *     The sections themselves are described in js/inspector.js.
 *
 * Capabilities (the names the app asks for):
 *   textEdit    the object's text is typed into the drawing (double click, Return)
 *   pointEdit   the Point editor may open on it
 *   operand     it can take part in Union / Intersection / Subtract
 *   modify      its look and outline may be changed (not locked, not a part of a closed reference)
 *   adopt       dropped on a node of a tree, it may join the complex object
 *   asSagoma    it may be saved as a custom shape by itself
 *   asSagomaPart it may become a part of a custom shape saved from a group
 *   enter       (groups) a double click enters its parts
 *
 * Who writes here: js/kinds.js the basic kinds and traits; js/computed.js the Computed shape; js/shapelib.js the
 * custom shapes; js/app/multipart.js, uml.js and script.js multipart connections, UML and Script parts.
 */
(function () {
  'use strict';
  const kinds = [], traits = new Map(), groups = [], layouts = new Map(), bars = new Map();
  const byOrder = (list) => list.sort((a, b) => b.order - a.order);
  const test = (fn, x) => { try { return !!fn(x); } catch (e) { return false; } };

  const Kinds = {
    // A kind of object. spec: { order, match(o), layout?, … }; the base kinds have order 0.
    kind(name, spec) {
      const i = kinds.findIndex(k => k.name === name); if (i >= 0) kinds.splice(i, 1);
      kinds.push({ name, order: 0, layout: name, ...spec }); byOrder(kinds);
      return Kinds;
    },
    trait(name, spec) { traits.set(name, { name, caps: {}, ...spec }); return Kinds; },
    group(name, spec) {
      const i = groups.findIndex(k => k.name === name); if (i >= 0) groups.splice(i, 1);
      groups.push({ name, order: 0, caps: {}, ...spec }); byOrder(groups);
      return Kinds;
    },

    // The kind of an object: the first that matches, highest order first.
    of(o) { if (!o) return null; for (const k of kinds) if (test(k.match, o)) return k; return null; },
    // The traits of an object, by name.
    traits(o) { if (!o) return []; return [...traits.values()].filter(t => test(t.match, o)).map(t => t.name); },
    is(o, name) {
      if (!o) return false;
      const t = traits.get(name); if (t) return test(t.match, o);
      const k = kinds.find(x => x.name === name); return !!k && test(k.match, o);
    },
    // A capability: allowed unless a trait of the object withdraws it (false, or a function returning false).
    can(o, cap) {
      if (!o) return false;
      for (const t of traits.values()) {
        if (!(cap in t.caps) || !test(t.match, o)) continue;
        const v = t.caps[cap]; if (v === false || (typeof v === 'function' && !v(o))) return false;
      }
      return true;
    },
    // Why a capability is withdrawn: the names of the traits that withdraw it (for the diagrams and the tests).
    why(o, cap) { return [...traits.values()].filter(t => cap in t.caps && test(t.match, o) && (t.caps[cap] === false || (typeof t.caps[cap] === 'function' && !t.caps[cap](o)))).map(t => t.name); },

    // A layout of the inspector. spec: { sections: rows | (() => rows), heading?(ctx) }.
    layout(name, spec) { layouts.set(name, { name, ...spec }); return Kinds; },
    layoutOf(name) {
      const L = layouts.get(name); if (!L) return null;
      return { ...L, sections: typeof L.sections === 'function' ? L.sections() : (L.sections || []) };
    },

    // The commands of the bar at the top (js/commandbar.js) for a layout of the inspector (the same names: shape, line,
    // multi, group, diagram, computed…). spec: { shown: [ids], more: [ids] }; an id may be [id, label key] when the
    // command has no label of its own. Only the commands that apply to the selection appear.
    bar(name, spec) { bars.set(name, { name, shown: [], more: [], ...spec }); return Kinds; },
    barOf(name) { return bars.get(name) || null; },

    ofGroup(g) { if (!g) return null; for (const k of groups) if (test(k.match, g)) return k; return null; },
    canGroup(g, cap) { const k = Kinds.ofGroup(g); if (!k) return false; const v = k.caps[cap]; return !(v === false || (typeof v === 'function' && !v(g))); },

    // What is registered (for the documentation and the tests).
    list() { return { kinds: kinds.map(k => ({ name: k.name, order: k.order, layout: k.layout })), traits: [...traits.values()].map(t => ({ name: t.name, caps: Object.keys(t.caps) })), groups: groups.map(g => ({ name: g.name, order: g.order, caps: Object.keys(g.caps) })), layouts: [...layouts.keys()].map(n => ({ name: n, sections: Kinds.layoutOf(n).sections.map(r => r[0]) })) , bars: [...bars.keys()] }; },
  };

  /* ----- the basic kinds and traits ----- */
  const shape = (o) => o.type !== 'line';
  Kinds
    .kind('line', { match: o => o.type === 'line' })
    .kind('text', { match: o => shape(o) && !!o.isText })
    .kind('shape', { order: -1, match: o => shape(o) })
    // a shape made by Union / Intersection / Subtract, that remembers its originals: it wins over every other kind
    .kind('compound', { order: 100, match: o => !!o.combined })

    .trait('line', { match: o => o.type === 'line', caps: { pointEdit: false, operand: false, adopt: false, asSagoma: false, asSagomaPart: false } })
    .trait('text', { match: o => shape(o) && !!o.isText, caps: { pointEdit: false, operand: false, adopt: false, asSagoma: false } })
    .trait('locked', { match: o => !!window.App && !!App.isLocked(o), caps: { textEdit: false, pointEdit: false, modify: false, adopt: false } })
    .trait('grouped', { match: o => !!o.group, caps: { adopt: false } })

    .group('group', { order: -1, match: () => true })
    .group('diagram', { order: 80, match: g => !!g.layout });

  window.Kinds = Kinds;
})();
