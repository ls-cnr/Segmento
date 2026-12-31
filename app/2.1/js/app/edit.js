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

/* Segmento — changing the document: undo steps and notices (docs/ANALISI_PATTERN.md §5.2–5.3, phase F1).
 * Part of the App object (js/app.js). Loaded right after it, before the other js/app/*.js.
 *
 *   App.edit('Thickness', () => { o.stroke.width = 3; })
 *       one change of the document: one undo step, one drawing, one notice. Nothing changed → no step, and Redo stays.
 *       An error → the document comes back as it was, and the error goes on to the caller. The function is synchronous.
 *       Inside it, checkpoint() and other edit() calls join this change, and changed() only brings the layouts up to date.
 *
 *   const tx = App.begin('Thickness'); …App.render() or App.changed() while the slider moves…; tx.commit()
 *       the same for a gesture that lasts: one step, dropped at the end if nothing changed.
 *
 *   App.on('document', ({ name, step, changes }) => …)   changes: { all, added, changed, removed, structure }
 *   App.on('selection', ({ ids }) => …)   App.on('view', ({ zoom }) => …)   App.on('tool', ({ tool }) => …)
 *       returns the function that stops listening. `changes` is worked out when it is read: read it in the notice.
 *       all: true → what changed is not known (code that still calls changed() by itself, another document or area).
 *       Who listens does not change the document.
 *
 * checkpoint() … changed(), the way before F1, still works; new code uses edit(). */
(function () {
  const App = window.App, M = window.Model, H = M.History;
  const $ = (s) => document.querySelector(s);
  // the state of the document as text, with the names of its images in place of the images (js/images.js)
  const state = () => Images.pack(App.doc, () => JSON.stringify({ doc: App.doc, ci: App.ci }));
  const restore = (step) => { const s = JSON.parse(plain(step)); Images.unpack(s.doc); return s; };
  const named = (name, s) => (name ? '#' + name + '\n' : '') + s;
  const plain = (s) => s[0] === '#' ? s.slice(s.indexOf('\n') + 1) : s; // a step without its name
  let open = null; // the edit() in progress: { opts, shift }
  let last = null; // the last step taken, to drop it: { top, undo, redo } (the lists as they were before it)

  // What differs between a saved state and the document now: ids of objects, and structure for everything else
  // (order, layers, groups, settings of the areas and of the document).
  function diff(before) {
    const read = (doc) => {
      const objects = new Map();
      const canvases = doc.canvases.map(c => ({ ...c, layers: c.layers.map(l => ({ ...l, objects: l.objects.map(o => { objects.set(o.id, JSON.stringify(o)); return o.id; }) })) }));
      return { objects, frame: { ...doc, canvases } };
    };
    const was = read(JSON.parse(before).doc), now = read(JSON.parse(state()).doc);
    // the frames are compared without the objects added and removed, which are told apart
    const frame = (a, b) => JSON.stringify({ ...a.frame, canvases: a.frame.canvases.map(c => ({ ...c, layers: c.layers.map(l => ({ ...l, objects: l.objects.filter(id => b.objects.has(id)) })) })) });
    return { all: false,
      added: [...now.objects.keys()].filter(id => !was.objects.has(id)),
      changed: [...now.objects].filter(([id, s]) => was.objects.has(id) && was.objects.get(id) !== s).map(([id]) => id),
      removed: [...was.objects.keys()].filter(id => !now.objects.has(id)),
      structure: frame(was, now) !== frame(now, was) };
  }
  const EVERYTHING = Object.freeze({ all: true, added: [], changed: [], removed: [], structure: true });
  // The notice of a change of the document; before: the state it started from, when it is known.
  const documentEvent = (before, name = '', step = 'edit') => {
    let found = null;
    return { name, step, get changes() { return found || (found = before ? diff(before) : EVERYTHING); } };
  };

  // Everything that follows from a change, before drawing: inherited settings, groups, layouts, size of the area.
  function settle() {
    M.ensureInheritance(App.doc);
    App.doc.canvases.forEach(c => M.cleanupGroups(c));
    if (App.focusGroup && !M.groupById(App.canvas(), App.focusGroup)) App.focusGroup = null;
    App.runLayerLayouts();
    App.settleBackdrops(false);
    return App.fitCanvas();
  }
  function draw(shift) {
    App.render();
    if (shift && (shift.dx || shift.dy)) { // keep the view still when the canvas grew up/left
      const sc = $('#scroller');
      sc.scrollLeft += shift.dx * App.zoom; sc.scrollTop += shift.dy * App.zoom;
    }
  }
  const plus = (a, b) => ({ dx: (a?.dx || 0) + (b?.dx || 0), dy: (a?.dy || 0) + (b?.dy || 0) });

  // The end of an edit() or of a gesture: top is its step, still at the top of the undo list unless others came later.
  function finish(name, top, opts = {}, shift = null) {
    const before = plain(top), same = state() === before;
    if (same && H.undo.at(-1) === top) App.dropStep();
    draw(shift);
    if (!same) App.setDirty(true);
    App.notify({ ...opts, ...(same ? { unchanged: true } : { document: documentEvent(before, name) }) });
  }

  // One undo or redo: the state now goes to the other list.
  function travel(from, to, step) {
    if (!H[from].length) return;
    const name = App.stepName(from), now = state(), s = restore(H[from].at(-1));
    H[from].pop(); H[to].push(named(name, now));
    App.doc = s.doc; App.ci = Math.min(s.ci, App.doc.canvases.length - 1);
    App.selection = App.selection.filter(id => App.find(id));
    App.changed({ document: documentEvent(now, name, step) });
  }

  const CHANNELS = {
    document: (e) => e.document || (e.canvasSwitch || e.tabs ? documentEvent(null, '', 'switch') : null),
    selection: () => ({ ids: [...App.selection] }),
    view: (e) => e.zoom ? { zoom: App.zoom } : null,
    tool: (e) => e.tool ? { tool: App.tool } : null,
  };

  Object.assign(App, {
    edit(name, fn) {
      if (typeof name === 'function') { fn = name; name = ''; }
      if (open) return fn(); // part of the change in progress
      App.checkpoint(name);
      const top = H.undo.at(-1), mine = open = { opts: {}, shift: null };
      let result;
      try {
        result = fn();
        mine.shift = plus(mine.shift, settle());
      } catch (error) {
        const s = restore(top);
        open = null; App.dropStep();
        App.doc = s.doc; App.ci = s.ci; App.selection = App.selection.filter(id => App.find(id));
        App.changed({ clean: true });
        throw error;
      } finally { open = null; }
      if (typeof result?.then === 'function') console.error('App.edit: the function must be synchronous', name);
      finish(name, top, mine.opts, mine.shift);
      return result;
    },
    begin(name = '') {
      App.checkpoint(name);
      const top = H.undo.at(-1);
      let done = false;
      return { commit() { if (done) return; done = true; finish(name, top, {}, settle()); } };
    },

    /* ----- history ----- */
    // a step of undo; name: what it undoes («Spessore»), shown as «Annulla Spessore» (kept in front of the snapshot)
    checkpoint(name) {
      if (open) return; // the edit in progress has its step already
      last = { undo: H.undo.slice(), redo: H.redo.slice() };
      H.push(named(name, state())); last.top = H.undo.at(-1);
    },
    // Forgets the last step, for a gesture that changed nothing: Redo comes back too, and a full list its oldest step.
    dropStep() {
      if (last && H.undo.at(-1) === last.top) { H.undo.splice(0, H.undo.length, ...last.undo); H.redo.splice(0, H.redo.length, ...last.redo); }
      else H.undo.pop();
      last = null;
    },
    // After a tab is closed: the images only it had. others: the open tabs, { doc, undo, redo }.
    forgetImages(others) {
      Images.prune([App.doc, ...others.map(t => t.doc)], [...H.undo, ...H.redo, ...(last ? [...last.undo, ...last.redo] : []), ...others.flatMap(t => [...t.undo, ...t.redo])]);
    },
    stepName(which = 'undo') { const s = H[which].at(-1); return s?.[0] === '#' ? s.slice(1, s.indexOf('\n')) : ''; },
    undo() { travel('undo', 'redo', 'undo'); },
    redo() { travel('redo', 'undo', 'redo'); },

    /* ----- notices ----- */
    // After a change made without edit(): layouts, drawing, notices.
    changed(opts = {}) {
      const shift = settle();
      if (open) { open.shift = plus(open.shift, shift); Object.assign(open.opts, opts); return; } // edit() draws and tells, once
      draw(shift);
      if (!opts.clean && !opts.canvasSwitch) App.setDirty(true);
      if (!opts.quiet) App.notify({ ...opts, document: opts.document || documentEvent(null, '', opts.canvasSwitch ? 'switch' : 'edit') });
    },
    // Tells the listeners: { selection }, { zoom }, { tool }, { document }…
    notify(what = {}) { [...App.listeners].forEach(fn => fn(what)); },
    // on(fn): every notice as it is; on(channel, fn): only those of the channel, with what they carry.
    on(channel, fn) {
      let listener = channel;
      if (typeof channel === 'string') {
        const of = CHANNELS[channel]; if (!of) throw new Error('App.on: unknown channel ' + channel);
        let ids = App.selection.join(); // a selection made by assigning App.selection is told at the next notice
        listener = (e) => {
          if (channel === 'selection') { const now = App.selection.join(); if (!e.selection && now === ids) return; ids = now; }
          const event = of(e); if (event) fn(event);
        };
      }
      const list = App.listeners; list.push(listener);
      return () => { const i = list.indexOf(listener); if (i >= 0) list.splice(i, 1); };
    },
  });
})();
