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

// The interface of the Computed shapes (js/computed.js, docs/ANALISI_COMPUTED_SHAPE.md §6.3–6.4):
// - the fields of the properties a script declares and its data table, in the inspector and in the script editor;
// - the script editor: a window over the whole app, with CodeMirror (js/vendor/codemirror, loaded when it opens),
//   a live preview, the properties and the data. Apply makes one undo step.
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const clone = (v) => JSON.parse(JSON.stringify(v ?? null));

  /* ---------- values ---------- */
  // Numbers as people type them: "3,5" and "3.5".
  const { parseNum, form: propsForm, table: dataTable } = Fields; // the catalogue of fields (js/fields.js)
  // The rows of data in the order of the given columns (cells found by column name).
  function aligned(data, cols) {
    const have = Array.isArray(data?.columns) ? data.columns.map(c => c?.name) : [];
    return (Array.isArray(data?.rows) ? data.rows : []).map(r => cols.map(c => { const i = have.indexOf(c.name); return i >= 0 && Array.isArray(r) ? r[i] ?? null : null; }));
  }
  // The columns shown: the ones the script declares (fixed), then, when the script allows more (extra) or declares
  // none, the other columns of the data, which the user names, adds and removes.
  function columnsOf(schema, data) {
    const have = Array.isArray(data?.columns) ? data.columns.filter(c => c && typeof c.name === 'string') : [];
    const declared = schema?.columns || [];
    if (declared.length && !schema.extra) return { cols: declared, fixed: declared.length, extra: null };
    const more = have.filter(c => !declared.some(d => d.name === c.name)).map(c => schema?.extra ? { name: c.name, type: schema.extra } : c);
    return { cols: [...declared, ...more], fixed: declared.length, extra: schema?.extra || null };
  }

  /* ---------- in the inspector ---------- */
  let gesture = null; // a slider being moved, { key, step }: one undo step for the whole movement
  function store(o, fn, live) {
    if (!o || (App.isLocked && App.isLocked(o))) return;
    const key = o.id;
    if (live) {
      if (gesture?.key !== key) gesture = { key, step: App.begin() };
      fn(o.computed); App.changed(); return;
    }
    const step = gesture?.key === key ? gesture.step : null; gesture = null;
    if (step) { fn(o.computed); step.commit(); } // the end of a slider movement is still the same step
    else App.edit(() => fn(o.computed));
  }
  // Fills the inspector's Computed pane for o: the properties and the data. Kept as it is while one of its fields
  // has the focus, so that typing is never interrupted by a redraw.
  function inspect(pane, o) {
    const props = pane.querySelector('[data-computed="props"]');
    if (!props) return;
    const sc = Computed.schema(o), c = o.computed;
    const key = JSON.stringify([o.id, I18n.lang, !!sc, sc && Computed.hashOf({ ...o, computed: { ...c, props: {}, data: {} } }), sc?.error, c.props, c.data, c.preset, c.source]);
    if (pane.dataset.computedKey === key) return;
    if (gesture?.key === o.id && pane.dataset.computedId === o.id) return; // a slider is moving: rebuilt when it is let go
    if (pane.contains(document.activeElement) && document.activeElement.matches('input, select, textarea') && pane.dataset.computedId === o.id) return;
    pane.dataset.computedKey = key; pane.dataset.computedId = o.id;
    props.replaceChildren(propsForm(o, sc, (d) => Computed.propValue(o, d), (d, v, live) => store(o, (cc) => { cc.props = { ...(cc.props || {}), [d.name]: v }; }, live), 'computed'));
  }

  /* ---------- the script editor ---------- */
  const vendor = (file) => new URL('js/vendor/' + file, document.baseURI).href;
  let cmPromise = null;
  const loadCM = () => cmPromise || (cmPromise = new Promise((res, rej) => {
    if (window.CM) return res(window.CM);
    const s = document.createElement('script'); s.src = vendor('codemirror/codemirror.js');
    s.onload = () => window.CM ? res(window.CM) : rej(new Error('CodeMirror'));
    s.onerror = () => { cmPromise = null; rej(new Error('CodeMirror')); };
    document.head.append(s);
  }));

  const ScriptEditor = {
    state: null,
    isOpen: () => !!document.querySelector('.script-editor-back'),
    async open(o) {
      if (!o || !Computed.isComputed(o) || this.isOpen()) return;
      const c = o.computed;
      const S = this.state = {
        id: o.id, preset: c.preset || null, source: Computed.sourceOf(c) ?? '', props: clone(c.props || {}), data: clone(c.data || { columns: [], rows: [] }),
        original: null, schema: null, timer: 0, run: 0, view: null,
      };
      S.original = JSON.stringify([S.source, S.props, S.data]);
      const back = h(`<div class="script-editor-back modern-modal" role="presentation">
        <div class="script-editor" role="dialog" aria-modal="true" aria-labelledby="se-title">
          <header class="se-head">
            <span class="ms" aria-hidden="true">edit</span>
            <div class="se-titles"><div class="se-title" id="se-title"></div><div class="se-sub"></div></div>
            <span class="se-spacer"></span>
            <button type="button" class="push" data-se-help aria-pressed="false">${esc(tr('computed.editor.help'))}</button>
            <button type="button" class="push" data-se-cancel>${esc(tr('common.cancel'))}</button>
            <button type="button" class="push primary" data-se-apply>${esc(tr('computed.editor.apply'))}</button>
          </header>
          ${S.preset ? `<p class="se-note">${esc(tr('computed.editor.presetNote'))}</p>` : ''}
          <div class="se-main">
            <section class="se-code-col">
              <div class="se-code" aria-label="${esc(tr('computed.editor.code'))}"><p class="hint se-loading">${esc(tr('computed.editor.loading'))}</p></div>
              <div class="se-status" data-se-status role="status"></div>
            </section>
            <aside class="se-side">
              <div class="se-block"><div class="se-block-title">${esc(tr('computed.editor.preview'))}</div><div class="se-preview" data-se-preview></div></div>
              <div class="se-block"><div class="se-block-title">${esc(tr('computed.editor.properties'))}</div><div data-se-props></div></div>
              <div class="se-block"><div class="se-block-title">${esc(tr('computed.data'))}</div><div data-se-data></div></div>
              <div class="se-block se-help" data-se-help-text hidden>${tr('computed.editor.helpText')}</div>
            </aside>
          </div>
        </div></div>`);
      document.body.append(back);
      // Keys stay in the editor: the drawing's shortcuts (⌘Z, Delete, arrows…) must not act behind it.
      back.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); this.cancel(); }
        else if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) { e.preventDefault(); this.apply(); }
        e.stopPropagation();
      });
      // …also when the focus is outside it (a click on an empty spot gives the focus to the page)
      this.guard = (e) => { if (back.contains(e.target)) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); this.cancel(); } };
      addEventListener('keydown', this.guard, true);
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-se-cancel]')) this.cancel();
        if (e.target.closest('[data-se-apply]')) this.apply();
        const help = e.target.closest('[data-se-help]');
        if (help) { const t = back.querySelector('[data-se-help-text]'); t.hidden = !t.hidden; help.setAttribute('aria-pressed', String(!t.hidden)); if (!t.hidden) t.scrollIntoView({ block: 'nearest' }); }
      });
      this.titles();
      this.side();
      this.preview();
      let CM;
      try { CM = await loadCM(); } catch (err) {
        back.querySelector('.se-code').innerHTML = `<p class="uml-warning">${esc(tr('computed.editor.noEditor'))}</p>`;
        return;
      }
      if (this.state !== S) return;
      const host = back.querySelector('.se-code'); host.textContent = '';
      S.view = new CM.EditorView({
        parent: host,
        state: CM.EditorState.create({
          doc: S.source,
          extensions: [CM.basicSetup, CM.keymap.of([CM.indentWithTab]), CM.indentUnit.of('  '), CM.lua(), CM.lintGutter(),
            CM.EditorView.updateListener.of((u) => { if (u.docChanged) { S.source = u.state.doc.toString(); this.changed(); } }),
            CM.EditorView.theme({ '&': { height: '100%', fontSize: '13px' }, '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } })],
        }),
      });
      S.view.focus();
    },
    // Text changed: the schema and the preview follow after a short pause.
    changed() {
      const S = this.state; if (!S) return;
      clearTimeout(S.timer);
      S.timer = setTimeout(() => { this.side(); this.preview(); }, 250);
    },
    temp() {
      const S = this.state, o = App.find(S.id);
      if (!o) return null;
      return { ...clone(o), computedCache: undefined, computed: { api: Computed.API, preset: null, source: S.source, props: S.props, data: S.data } };
    },
    titles() {
      const S = this.state, back = document.querySelector('.script-editor-back'); if (!S || !back) return;
      const o = App.find(S.id); if (!o) return;
      const same = S.preset && S.source === Computed.sourceOf({ preset: S.preset });
      const name = same ? Computed.presetName(o) : Computed.presetName({ computed: { preset: null, source: S.source } });
      back.querySelector('.se-title').textContent = tr('computed.editor.title', { name });
      back.querySelector('.se-sub').textContent = S.preset ? tr('computed.editor.fromPreset', { preset: Computed.presetName(App.find(S.id)) }) : tr('computed.userScript');
    },
    // Properties and data, from the schema of the text being edited.
    async side() {
      const S = this.state, back = document.querySelector('.script-editor-back'); if (!S || !back) return;
      const src = S.source, sc = await Computed.schemaFor(src);
      if (this.state !== S || S.source !== src) return;
      const was = JSON.stringify(S.schema);
      S.schema = sc;
      this.titles();
      if (was === JSON.stringify(sc) && back.querySelector('[data-se-props]').childElementCount) return;
      const o = { ...this.temp(), computed: { preset: S.preset } }; // the preset's words for its own properties
      const get = (d) => { const v = Computed.validValue(d, S.props[d.name]); return v !== undefined ? v : Computed.validValue(d, d.default); };
      back.querySelector('[data-se-props]').replaceChildren(propsForm(o, sc.error && !sc.props.length ? { ...sc, error: null } : sc, get, (d, v) => { S.props = { ...S.props, [d.name]: v }; this.preview(); }));
      const { cols, fixed, extra } = columnsOf(sc, S.data);
      back.querySelector('[data-se-data]').replaceChildren(dataTable(o, cols.map(x => ({ ...x })), aligned(S.data, cols), fixed, (nc, nr) => {
        S.data = { columns: nc.map(x => ({ name: x.name, type: x.type })), rows: clone(nr) }; this.preview();
      }, extra));
    },
    // Runs the text being edited on a copy of the shape and draws the result (or says what went wrong, with the line).
    async preview() {
      const S = this.state, back = document.querySelector('.script-editor-back'); if (!S || !back) return;
      const t = this.temp(); if (!t) return;
      const run = ++S.run, t0 = performance.now();
      const r = await Computed.execute(t);
      if (this.state !== S || run !== S.run) return;
      const ms = Math.max(1, Math.round(performance.now() - t0));
      const status = back.querySelector('[data-se-status]'), box = back.querySelector('[data-se-preview]');
      if (r.error) {
        status.className = 'se-status error'; status.textContent = r.error;
        box.classList.add('stale');
        this.mark(r.error);
        return;
      }
      this.mark(null);
      const n = (r.result.items?.length || 0) + (r.result.labels?.length || 0);
      status.className = 'se-status ok'; status.textContent = tr('computed.editor.ok', { n, ms });
      box.classList.remove('stale');
      const pad = 8;
      box.innerHTML = `<svg viewBox="${-pad} ${-pad} ${t.w + pad * 2} ${t.h + pad * 2}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(tr('computed.editor.preview'))}">` +
        `<rect x="0" y="0" width="${t.w}" height="${t.h}" fill="none" stroke="#c7c7cc" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` +
        `<g class="computed-body">${Computed.body(t, r.result)}</g>` +
        (r.result.magnets || []).map(m => `<circle cx="${m.x}" cy="${m.y}" r="3" fill="#fff" stroke="#007aff" vector-effect="non-scaling-stroke"/>`).join('') + `</svg>`;
    },
    // The line of an error, marked in the editor ("script:12: …").
    mark(err) {
      const S = this.state; if (!S?.view || !window.CM) return;
      const m = err && /script:(\d+):/.exec(err), doc = S.view.state.doc;
      const diags = [];
      if (m) { const line = doc.line(Math.min(Math.max(1, +m[1]), doc.lines)); diags.push({ from: line.from, to: line.to, severity: 'error', message: err }); }
      S.view.dispatch(CM.setDiagnostics(S.view.state, diags));
    },
    dirty() { const S = this.state; return !!S && JSON.stringify([S.source, S.props, S.data]) !== S.original; },
    // One undo step: the shape gets the text, the properties and the data (a preset becomes a custom script).
    apply() {
      const S = this.state; if (!S) return;
      const o = App.find(S.id);
      if (o && this.dirty() && !(App.isLocked && App.isLocked(o))) {
        const keep = S.preset && S.source === Computed.sourceOf({ preset: S.preset });
        App.edit(() => {
          o.computed = keep
            ? { ...o.computed, props: clone(S.props), data: clone(S.data) }
            : { api: Computed.API, preset: null, source: S.source, props: clone(S.props), data: clone(S.data) };
        });
      }
      this.close();
    },
    cancel() {
      if (this.dirty() && !confirm(tr('computed.editor.discard'))) return;
      this.close();
    },
    close() {
      const S = this.state; if (S) clearTimeout(S.timer);
      S?.view?.destroy();
      this.state = null;
      if (this.guard) { removeEventListener('keydown', this.guard, true); this.guard = null; }
      document.querySelector('.script-editor-back')?.remove();
      window.ModernUI?.refresh?.();
    },
  };

  window.ComputedUI = { propsForm, dataTable, inspect, aligned, columnsOf, parseNum };
  window.ScriptEditor = ScriptEditor;

  // The Computed shape's commands (js/commands.js).
  const oneComputed = (sel) => sel.length === 1 && Kinds.is(sel[0], 'computed') && !!sel[0].computed;
  Commands.define('computed.editScript', { label: 'computed.editScript', icon: 'pencil', order: 10, important: true, group: 'domain', applies: oneComputed, enabled: (sel) => !App.isLocked(sel[0]), run: (sel) => ScriptEditor.open(sel[0]) });
  // The Computed shape in the inspector (phase C4): its section and its layout. Fill, stroke and font give the
  // colours and the font its script draws with.
  {
    const { tx, ta, $ } = Inspector.helpers;
    Inspector.section('computed', {
      fields: [
        ...['preset', 'state'].map(key => ({ label: 'computed.' + key, type: 'readout', property: key,
          params: { binding: 'computed', className: 'computed-value' },
        })),
        { type: 'slot', bare: true, params: { tag: 'p', className: 'uml-warning', attrs: { 'data-computed': 'error', hidden: '' } } },
        { type: 'slot', bare: true, params: { attrs: { 'data-computed': 'props' } } },
      ],
      update(cp, ctx) {
        const A = window.App, o = ctx.o && ctx.o.shape === 'Computed' && ctx.o.computed && window.Computed ? ctx.o : null; if (!o) return;
        const st = Computed.status(o);
        $('[data-computed="preset"]', cp).textContent = Computed.presetName(o); $('[data-computed="state"]', cp).textContent = I18n.t('computed.status.' + st.state);
        const er = $('[data-computed="error"]', cp); er.hidden = !st.error; er.textContent = st.error || '';
        inspect(cp, o);
      },
    });
    // «Dati» (tableData, §4.17): the button that opens the data sheet; the table itself is not in the inspector
    Inspector.section('tableData', {
      title: 'data.title', icon: 'table_chart',
      fields: [{ label: 'data.table', type: 'data', property: 'computed.data', params: { binding: 'data' } }],
      update(cp, ctx) {
        const sel = ctx.sel || [], one = sel.length === 1 ? sel[0] : null;
        const button = $('[data-data-open]', cp); if (!button) return;
        const charts = sel.filter(o => window.DataSheet?.hasData(o));
        const mixed = charts.length > 1, c = one ? DataSheet.count(one) : { empty: true };
        const count = mixed ? I18n.t('data.charts', { n: charts.length }) : DataSheet.countText(c);
        $('[data-data-count]', cp).textContent = count;
        button.disabled = mixed;
        button.setAttribute('aria-label', `${I18n.t('data.open')} ${count}`);
        button.setAttribute('aria-pressed', String(!!one && DataSheet.isOpen() && DataSheet.id === one.id));
        $('[data-data-help]', cp).textContent = I18n.t(mixed ? 'data.helpMixed' : c.empty ? 'data.helpEmpty' : 'data.help');
      },
      on: { click(e, ctx) { const b = e.target.closest('[data-data-open]'); if (!b || b.disabled) return; const o = App.selectedObjects()[0]; window.DataSheet?.toggle(o); } },
    });
    Kinds.layout('computed', {
      sections: [['computed', 'open'], ['tableData', 'open', 'tableData'], ['geometry', 'closed'], ['fill', 'closed'], ['stroke', 'closed'], ['text', 'closed'], ['connections', 'closed'], ['action', 'opt'], ['data', 'opt'], ['note', 'opt']],
      heading: ctx => ({ title: Computed.presetName(ctx.o), subtitle: I18n.t('ins.computedSubtitle'), glyph: 'dashboard' }),
    });
  }
  window.Kinds?.bar('computed', { shown: ['@computed', '@order'], more: ['@flip', '@style'] });
  // «Save in library»: the shape (script, properties, data and look) goes to the Computed tool's list, under a name
  Commands.define('computed.saveToLibrary', { label: 'clib.save', icon: 'library', order: 85, group: 'domain', applies: oneComputed,
    run: (sel, opts) => { const o = sel[0], name = (opts && opts.name) || prompt(I18n.t('clib.namePrompt'), Computed.presetName(o)); if (!name) return; const r = window.ComputedLib.save(o, name); if (r.ok) App.toast(r.message); } });
  Commands.define('computed.convert', { label: 'diagram.convert', order: 80, important: true, group: 'domain', applies: oneComputed, enabled: (sel) => { const o = sel[0], c = o.computedCache; return !App.isLocked(o) && !!(c && ((c.items || []).length || (c.labels || []).length)); }, run: (sel) => App.convertComputed(sel[0]) });
})();
