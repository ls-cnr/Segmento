/* Segmento — the catalogue of fields (docs/ANALISI_REFACTORING.md §10, phase C3).
 *
 * One builder for each kind of field of the inspector and of the editors, instead of copies spread over the files:
 *   colour  colorInput (the only colour input of the app), well (the inspector's colour well), miniWell,
 *           swatches / swatchItems (the palette next to a well), PALETTE (the default colours of a style)
 *   number  num (with unit and stepper), len (a length in the area's unit), range (a slider), dial (an angle)
 *   choice  popup (a menu), check (a checkbox)
 *   forms   form (the fields of declared properties: number, integer, angle, boolean, enum, colour, text — used by the
 *           Computed shape and by the attributes of a Script's profile), table (rows and columns of data)
 *
 * The builders of the inspector return HTML (the inspector is built as a string and wired by data-k / data-ck
 * attributes); form and table return elements with their own listeners.
 */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------- colour ---------- */
  // The default colours of a style (js/stylekit.js) and the inspector's palette when there is no style.
  const PALETTE = ['#000000', '#434343', '#7f7f7f', '#b7b7b7', '#e0e0e0', '#ffffff', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e'];
  // The background colours offered for an area.
  const CANVAS_PALETTE = ['#ffffff', '#f7f3e8', '#eef4fb', '#f1f8ee', '#2b2f36'];
  // The system colour picker: attrs is the rest of the tag (with a leading space), value an optional #rrggbb.
  const colorInput = (attrs = '', value = null) => `<input type="color"${attrs}${value != null ? ` value="${value}"` : ''}>`;
  const well = (k, attr = 'k') => `<label class="well">${colorInput(` data-${attr}="${k}"`)}<span></span></label>`;
  const miniWell = (value) => `<label class="mini-well">${colorInput('', value)}</label>`;
  // The chips of a palette; title(c) gives an optional tooltip (the colour's name in the style).
  const swatchItems = (colors, title = null) => colors.map(c => `<i style="background:${c}" data-c="${c}"${title ? ` title="${esc(title(c))}"` : ''}></i>`).join('');
  const swatches = (k, colors = PALETTE, attr = 'swatch') => `<span class="swatches" data-${attr}="${k}">${swatchItems(colors)}</span>`;

  /* ---------- labels, numbers, choices ---------- */
  // Labels given as keys of js/locales become data-i18n attributes, filled by I18n.apply (and on every language change).
  const lab = (l) => I18n.has(l) ? ` data-i18n="${l}">${esc(tr(l))}` : `>${l}`;
  const opt = (list) => list.map(([v, l]) => l === '-' ? '<option disabled>──────────</option>' : `<option value="${v}"${lab(l)}</option>`).join('');
  const popup = (k, list, attr = 'k', cls = '') => `<select class="popup ${cls}" data-${attr}="${k}">${opt(list)}</select>`;
  const num = (k, unit = 'pt', attr = 'k', extra = '', pre = '') => `<span class="num">${pre ? `<b class="axis">${pre}</b>` : ''}<input type="number" step="any" data-${attr}="${k}" ${extra}><span class="unit">${unit}</span><span class="stepper"><button data-step="1" tabindex="-1">▴</button><button data-step="-1" tabindex="-1">▾</button></span></span>`;
  // a length of the drawing: shown and typed in the area's unit (data-len), stored in points
  const len = (k, attr = 'k', extra = '', pre = '') => num(k, '<i data-len-unit>pt</i>', attr, `data-len ${extra}`, pre);
  const range = (k, min, max, step, attr = 'k', extra = '') => `<span class="slider-wrap"><input type="range" min="${min}" max="${max}" step="${step}" data-${attr}="${k}"${extra ? ' ' + extra : ''}></span>`;
  const check = (k, label, attr = 'k') => `<label class="check"><input type="checkbox" data-${attr}="${k}"><span${lab(label)}</span></label>`;
  const dial = (k, attr = 'k') => `<span class="dial" data-dial-${attr}="${k}"><i></i></span>`;

  /* ---------- values typed by people ---------- */
  // Numbers as people type them: "3,5" and "3.5".
  const parseNum = (s) => { const t = String(s ?? '').trim().replace(/\s/g, ''); if (!t) return null; const v = +t.replace(',', '.'); return Number.isFinite(v) ? v : null; };
  const showNum = (v) => v === null || v === undefined || v === '' ? '' : (I18n.lang === 'it' ? String(v).replace('.', ',') : String(v));

  /* ---------- the properties ---------- */
  // Labels, value labels and validation of a declared property come from js/computed.js (Computed.propLabel,
  // valueLabel, validValue, columnLabel), which reads the declarations.
  // A form for the declared properties. get(name) gives the value, set(name, value, live) stores it
  // (live: while a slider moves, so that the caller can make a single undo step of the gesture).
  function form(o, schema, get, set) {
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
        const c = h(`<span class="computed-color">${colorInput(` data-prop-input="${esc(d.name)}"`, hex)}<input class="field" type="text" value="${esc(v ?? '')}" spellcheck="false"></span>`);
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
  function table(o, cols, rows, fixed, change, extra = null) {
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

  window.Fields = { PALETTE, CANVAS_PALETTE, colorInput, well, miniWell, swatchItems, swatches, lab, opt, popup, num, len, range, check, dial, parseNum, showNum, form, table, esc };
})();
