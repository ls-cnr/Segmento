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
  const parseNum = (s) => { const t = String(s ?? '').trim().replace(/\s/g, ''); if (!t) return null; const v = +t.replace(',', '.'); return Number.isFinite(v) ? v : null; };
  const showNum = (v) => v === null || v === undefined || v === '' ? '' : (I18n.lang === 'it' ? String(v).replace('.', ',') : String(v));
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

  /* ---------- the properties ---------- */
  // A form for the declared properties. get(name) gives the value, set(name, value, live) stores it
  // (live: while a slider moves, so that the caller can make a single undo step of the gesture).
  function propsForm(o, schema, get, set) {
    const box = h('<div class="computed-props"></div>');
    if (!schema) { box.append(h(`<p class="hint">${esc(tr('computed.readingSchema'))}</p>`)); return box; }
    if (schema.error) box.append(h(`<p class="uml-warning">${esc(schema.error)}</p>`));
    if (!schema.props.length) { if (!schema.error) box.append(h(`<p class="hint">${esc(tr('computed.noProps'))}</p>`)); return box; }
    for (const d of schema.props) {
      const label = Computed.propLabel(o, d), v = get(d);
      const row = h(`<div class="irow" data-prop="${esc(d.name)}"><span class="ilabel" title="${esc(d.name)}">${esc(label)}</span><span class="ictl"></span></div>`);
      const ctl = row.lastElementChild;
      const step = Number.isFinite(+d.step) && +d.step > 0 ? +d.step : d.type === 'integer' ? 1 : d.type === 'angle' ? 1 : null;
      if (d.type === 'boolean') {
        const c = h(`<label class="check"><input type="checkbox"${v ? ' checked' : ''} data-prop-input="${esc(d.name)}"><span></span></label>`);
        c.firstElementChild.addEventListener('change', (e) => set(d, e.target.checked, false));
        ctl.append(c);
      } else if (d.type === 'enum') {
        const sel = h(`<select class="popup" data-prop-input="${esc(d.name)}">${(d.values || []).map((x, i) => `<option value="${i}"${x === v ? ' selected' : ''}>${esc(Computed.valueLabel(o, d, x, i))}</option>`).join('')}</select>`);
        sel.addEventListener('change', () => set(d, d.values[+sel.value], false));
        ctl.append(sel);
      } else if (d.type === 'color') {
        const hex = /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000';
        const c = h(`<span class="computed-color"><input type="color" value="${hex}" data-prop-input="${esc(d.name)}"><input class="field" type="text" value="${esc(v ?? '')}" spellcheck="false"></span>`);
        const [pick, text] = c.children;
        pick.addEventListener('input', () => { text.value = pick.value; set(d, pick.value, true); });
        pick.addEventListener('change', () => set(d, pick.value, false));
        text.addEventListener('change', () => { const x = Computed.validValue(d, text.value.trim()); if (x === undefined) { text.value = get(d) ?? ''; return; } set(d, x, false); });
        ctl.append(c);
      } else if (d.type === 'text') {
        const t = h(`<input class="field" type="text" value="${esc(v ?? '')}" data-prop-input="${esc(d.name)}">`);
        t.addEventListener('change', () => set(d, t.value, false));
        ctl.append(t);
      } else { // number, integer, angle
        const hasRange = Number.isFinite(+d.min) && Number.isFinite(+d.max);
        const wrap = h(`<span class="computed-num"></span>`);
        const num = h(`<input class="field" type="text" inputmode="decimal" value="${esc(showNum(v))}" data-prop-input="${esc(d.name)}"${d.type === 'angle' ? ' aria-describedby=""' : ''}>`);
        const store = (x, live) => { const n = Computed.validValue(d, x); if (n === undefined) { num.value = showNum(get(d)); return; } num.value = showNum(n); if (range) range.value = n; set(d, n, live); };
        let range = null;
        if (hasRange) {
          range = h(`<input type="range" min="${+d.min}" max="${+d.max}" step="${step || 'any'}" value="${v ?? +d.min}" aria-label="${esc(label)}">`);
          range.addEventListener('input', () => store(+range.value, true));
          range.addEventListener('change', () => store(+range.value, false));
          wrap.append(range);
        }
        num.addEventListener('change', () => store(parseNum(num.value), false));
        num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); });
        wrap.append(num);
        if (d.type === 'angle') wrap.append(h('<span class="computed-unit">°</span>'));
        ctl.append(wrap);
      }
      box.append(row);
    }
    return box;
  }

  /* ---------- the data table ---------- */
  // cols: [{name, type}], rows: arrays in the order of cols. change(cols, rows) stores both.
  // fixed: how many columns (the first ones) the script declares; extra: the type of the columns that may be added
  // (null: any, when the script declares none).
  // The cell Tab moves to: a change commits and redraws the inspector, so the table puts the focus back there.
  let refocus = null;
  function dataTable(o, cols, rows, fixed, change, extra = null) {
    const free = !fixed || !!extra; // columns can be added
    const box = h(`<div class="computed-data"></div>`);
    const draw = () => {
      box.textContent = '';
      const table = h(`<table class="computed-table"><thead><tr></tr></thead><tbody></tbody></table>`);
      const head = table.tHead.rows[0], body = table.tBodies[0];
      cols.forEach((c, ci) => {
        const th = document.createElement('th');
        if (ci < fixed) th.textContent = Computed.columnLabel(o, c);
        else {
          const name = h(`<input class="field" type="text" value="${esc(c.name)}" spellcheck="false" aria-label="${esc(tr('computed.columnName'))}" data-col-name="${ci}">`);
          name.addEventListener('change', () => { const n = name.value.trim(); if (!n || cols.some((x, i) => i !== ci && x.name === n)) { name.value = c.name; return; } cols = cols.map((x, i) => i === ci ? { ...x, name: n } : x); commit(); });
          const kind = extra ? null : h(`<select class="popup" aria-label="${esc(tr('computed.columnType'))}">${['text', 'number'].map(t => `<option value="${t}"${c.type === t ? ' selected' : ''}>${esc(tr('computed.colType.' + t))}</option>`).join('')}</select>`);
          kind?.addEventListener('change', () => { cols = cols.map((x, i) => i === ci ? { ...x, type: kind.value } : x); rows = rows.map(r => r.map((v, i) => i === ci ? convert(v, kind.value) : v)); commit(); });
          const del = h(`<button type="button" class="computed-x" title="${esc(tr('computed.removeColumn'))}" aria-label="${esc(tr('computed.removeColumn'))}">×</button>`);
          del.addEventListener('click', () => { cols = cols.filter((_, i) => i !== ci); rows = rows.map(r => r.filter((_, i) => i !== ci)); commit(); });
          th.append(...[name, kind, del].filter(Boolean));
        }
        head.append(th);
      });
      head.append(document.createElement('th'));
      rows.forEach((r, ri) => {
        const tr_ = document.createElement('tr');
        cols.forEach((c, ci) => {
          const td = document.createElement('td');
          const input = h(`<input class="field" type="text" spellcheck="false"${c.type === 'number' ? ' inputmode="decimal"' : ''} data-cell="${ri}:${ci}">`);
          input.value = c.type === 'number' ? showNum(r[ci]) : r[ci] ?? '';
          input.addEventListener('change', () => { const v = convert(input.value, c.type); rows[ri][ci] = v; if (c.type === 'number') input.value = showNum(v); commit(); });
          input.addEventListener('focus', () => { refocus = null; });
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') { const all = [...box.querySelectorAll('[data-cell]')], k = all.indexOf(input) + (e.shiftKey ? -1 : 1); refocus = all[k] ? all[k].dataset.cell : null; }
            if (e.key === 'Enter') { e.preventDefault(); const next = box.querySelector(`[data-cell="${ri + 1}:${ci}"]`); if (next) next.focus(); else input.blur(); } });
          input.addEventListener('paste', (e) => {
            const text = e.clipboardData?.getData('text/plain') || '';
            if (!/[\t\n]/.test(text)) return;
            e.preventDefault();
            paste(text, ri, ci);
          });
          td.append(input); tr_.append(td);
        });
        const td = document.createElement('td');
        const del = h(`<button type="button" class="computed-x" title="${esc(tr('computed.removeRow'))}" aria-label="${esc(tr('computed.removeRow'))}" data-remove-row="${ri}">×</button>`);
        del.addEventListener('click', () => { rows.splice(ri, 1); commit(); });
        td.append(del); tr_.append(td);
        body.append(tr_);
      });
      const bar = h(`<div class="computed-data-bar"><button type="button" class="push" data-add-row>${esc(tr('computed.addRow'))}</button>${free ? `<button type="button" class="push" data-add-col>${esc(tr(extra ? 'computed.addSeries' : 'computed.addColumn'))}</button>` : ''}<span class="hint">${esc(tr('computed.pasteHint'))}</span></div>`);
      bar.querySelector('[data-add-row]').addEventListener('click', () => { rows.push(cols.map(() => null)); commit(); box.querySelector(`[data-cell="${rows.length - 1}:0"]`)?.focus(); });
      bar.querySelector('[data-add-col]')?.addEventListener('click', () => {
        const base = extra ? tr('computed.seriesName') : 'col';
        let n = cols.length - fixed + 1; while (cols.some(c => c.name === base + ' ' + n || c.name === base + n)) n++;
        const name = extra ? base + ' ' + n : base + n;
        cols = [...cols, { name, type: extra || 'text' }]; rows = rows.map(r => [...r, null]); commit();
      });
      box.append(cols.length ? table : h(`<p class="hint">${esc(tr('computed.noColumns'))}</p>`), bar);
      if (refocus) { const want = refocus; requestAnimationFrame(() => { if (refocus !== want || !box.isConnected) return; const el = box.querySelector(`[data-cell="${want}"]`); refocus = null; if (el && document.activeElement !== el) { el.focus(); el.select?.(); } }); }
    };
    const convert = (v, type) => type === 'number' ? (typeof v === 'number' ? v : parseNum(v)) : (v === null || v === undefined ? null : String(v));
    // Text from a spreadsheet or a CSV file: tabs, or ";" / "," between cells. A first line with the column names is skipped.
    function paste(text, r0, c0) {
      const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
      const sep = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ',';
      let cells = lines.map(l => l.split(sep).map(x => x.trim().replace(/^"(.*)"$/, '$1')));
      const names = cols.map(c => c.name.toLowerCase()), shown = cols.map(c => Computed.columnLabel(o, c).toLowerCase());
      if (cells.length > 1 && cells[0].every((x, i) => !x || names[c0 + i] === x.toLowerCase() || shown[c0 + i] === x.toLowerCase())) cells = cells.slice(1);
      cells.forEach((line, i) => {
        const ri = r0 + i;
        while (rows.length <= ri) rows.push(cols.map(() => null));
        line.forEach((x, j) => { const ci = c0 + j; if (ci < cols.length) rows[ri][ci] = convert(x, cols[ci].type); });
      });
      commit();
    }
    function commit() { change(cols, rows); draw(); }
    rows = rows.map(r => cols.map((_, i) => r[i] ?? null));
    draw();
    return box;
  }

  /* ---------- in the inspector ---------- */
  let gesture = null; // the property being moved with a slider: one undo step for the whole movement
  function store(o, fn, live) {
    if (!o || (App.isLocked && App.isLocked(o))) return;
    const key = o.id;
    if (gesture !== key) App.checkpoint(); // the end of a slider movement (live = false) is still the same step
    gesture = live ? key : null;
    fn(o.computed);
    App.changed();
  }
  // Fills the inspector's Computed pane for o: the properties and the data. Kept as it is while one of its fields
  // has the focus, so that typing is never interrupted by a redraw.
  function inspect(pane, o) {
    const props = pane.querySelector('[data-computed="props"]'), data = pane.querySelector('[data-computed="data"]');
    if (!props || !data) return;
    const sc = Computed.schema(o), c = o.computed;
    const key = JSON.stringify([o.id, I18n.lang, !!sc, sc && Computed.hashOf({ ...o, computed: { ...c, props: {}, data: {} } }), sc?.error, c.props, c.data, c.preset, c.source]);
    if (pane.dataset.computedKey === key) return;
    if (pane.contains(document.activeElement) && document.activeElement.matches('input, select, textarea') && pane.dataset.computedId === o.id) return;
    pane.dataset.computedKey = key; pane.dataset.computedId = o.id;
    props.replaceChildren(propsForm(o, sc, (d) => Computed.propValue(o, d), (d, v, live) => store(o, (cc) => { cc.props = { ...(cc.props || {}), [d.name]: v }; }, live)));
    data.replaceChildren();
    if (!sc) return;
    const { cols, fixed, extra } = columnsOf(sc, c.data);
    if (!fixed && c.preset) return; // a preset without data
    data.append(h(`<div class="computed-sub">${esc(tr('computed.data'))}</div>`));
    data.append(dataTable(o, cols.map(x => ({ ...x })), aligned(c.data, cols), fixed,
      (nc, nr) => store(o, (cc) => { cc.data = { columns: nc.map(x => ({ name: x.name, type: x.type })), rows: clone(nr) }; }, false), extra));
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
        App.checkpoint();
        const keep = S.preset && S.source === Computed.sourceOf({ preset: S.preset });
        o.computed = keep
          ? { ...o.computed, props: clone(S.props), data: clone(S.data) }
          : { api: Computed.API, preset: null, source: S.source, props: clone(S.props), data: clone(S.data) };
        App.changed();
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
  Commands.define('computed.editScript', { label: 'computed.editScript', icon: 'code', group: 'domain', applies: oneComputed, run: (sel) => ScriptEditor.open(sel[0]) });
  Commands.define('computed.convert', { label: 'computed.convert', icon: 'transform', group: 'domain', applies: oneComputed, run: (sel) => App.convertComputed(sel[0]) });
})();
