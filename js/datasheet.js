/*
 * The data sheet (catalogue §4.17, `data:sheet`): the table of an object with data (a Computed chart), in a panel
 * docked to the left edge of the inspector, over the canvas. The inspector only has the «Dati…» button
 * (the `data` component, js/fields.js); values, series, rows and paste live here.
 *
 *   DataSheet.open(o)      opens it on o (a Computed shape with data)        DataSheet.close()  closes it
 *   DataSheet.toggle(o)    the «Dati…» button                                DataSheet.isOpen() / DataSheet.id
 *   DataSheet.count(o)     { rows, series, empty } for the button's count
 *
 * Not modal: the canvas stays usable. It follows the selection: another chart shows its data, anything else
 * closes it. The grid is Fields.table (cells, Tab and Enter, ⌘V from a cell, + row, + series).
 */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const WIDTH_KEY = 'segmento.dataSheetWidth', MIN = 320;
  let panel = null, id = null, key = '';

  // the table of o: its columns (cols), rows, how many columns the script declares (fixed) and the type of extra ones
  function tableOf(o) {
    if (!o || o.shape !== 'Computed' || !o.computed) return null;
    const sc = window.Computed && Computed.schema(o);
    if (!sc) return null;
    const { cols, fixed, extra } = ComputedUI.columnsOf(sc, o.computed.data);
    if (!fixed && o.computed.preset) return null; // a preset without data
    return { cols: cols.map(x => ({ ...x })), rows: ComputedUI.aligned(o.computed.data, cols), fixed, extra };
  }
  const hasData = o => !!(o && o.shape === 'Computed' && o.computed && tableOf(o));
  function count(o) {
    const t = o && tableOf(o);
    if (!t) return { rows: 0, series: 0, empty: true };
    const rows = t.rows.filter(r => r.some(v => v !== null && v !== '')).length;
    const series = t.cols.filter(c => c.type === 'number').length;
    return { rows, series, empty: !rows };
  }
  const countText = c => c.empty ? tr('data.none') : tr('data.count', { rows: c.rows, series: c.series });
  // one undo step for each change of the table
  function write(o, cols, rows) {
    if (!o || App.isLocked?.(o)) return;
    App.checkpoint(tr('data.title'));
    o.computed.data = { columns: cols.map(x => ({ name: x.name, type: x.type })), rows: JSON.parse(JSON.stringify(rows)) };
    App.changed();
  }
  const target = () => id && App.find(id);

  // Text from a spreadsheet (tabs) or a CSV (";" or ","): the whole table. First row and first column are headings
  // when they hold text where the table has numbers.
  function parseTable(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').filter(l => l.trim());
    if (!lines.length) return null;
    const sep = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ',';
    const cells = lines.map(l => l.split(sep).map(x => x.trim().replace(/^"(.*)"$/, '$1')));
    if (cells.length < 1 || cells.every(r => r.length < 2) && cells.length < 2) return null;
    return cells;
  }
  function replaceAll(o, cells) {
    const t = tableOf(o); if (!t) return false;
    const isNum = s => s !== '' && Number.isFinite(ComputedUI.parseNum(s));
    let cols = t.cols, body = cells;
    const head = cells.length > 1 && cells[0].slice(1).some(x => x && !isNum(x));
    if (head) {
      body = cells.slice(1);
      if (t.fixed === 0 || t.extra) { // the series take the names of the first row
        const width = Math.max(...cells.map(r => r.length));
        const names = cells[0];
        cols = Array.from({ length: width }, (_, i) => i < t.fixed ? t.cols[i]
          : { name: names[i] || (t.extra ? tr('computed.seriesName') + ' ' + (i - t.fixed + 1) : 'col' + (i + 1)), type: t.extra || (i === 0 ? 'text' : 'number') });
      }
    }
    const conv = (v, c) => c.type === 'number' ? (v === '' ? null : (Number.isFinite(ComputedUI.parseNum(v)) ? ComputedUI.parseNum(v) : null)) : (v === '' ? null : v);
    const rows = body.map(r => cols.map((c, i) => conv(r[i] ?? '', c)));
    write(o, cols, rows);
    return true;
  }
  // rows ↔ series: possible with a text column of categories and then number columns that the user may add
  function canSwap(t) { return !!t && t.cols.length > 1 && t.cols[0].type === 'text' && t.cols.slice(1).every(c => c.type === 'number') && (t.fixed <= 1) && (!!t.extra || !t.fixed); }
  function swap(o) {
    const t = tableOf(o); if (!canSwap(t)) return;
    const used = new Set();
    const cols = [t.cols[0], ...t.rows.map((r, i) => { let n = String(r[0] ?? '') || tr('computed.seriesName') + ' ' + (i + 1); while (used.has(n)) n += '′'; used.add(n); return { name: n, type: 'number' }; })];
    const rows = t.cols.slice(1).map((c, j) => [Computed.columnLabel(o, c), ...t.rows.map(r => r[j + 1] ?? null)]);
    write(o, cols, rows);
  }

  function build() {
    const width = Math.max(MIN, +localStorage.getItem(WIDTH_KEY) || 420);
    panel = h(`<aside id="data-sheet" class="data-sheet" role="dialog" aria-modal="false" aria-label="${esc(tr('data.sheet'))}" style="width:${width}px">
      <div class="data-sheet-grip" data-sheet-grip title="${esc(tr('data.resize'))}"></div>
      <header class="data-sheet-head">
        <div class="data-sheet-title"><strong>${esc(tr('data.title'))}</strong><small data-sheet-name></small></div>
        <button type="button" class="data-sheet-icon" data-sheet-swap title="${esc(tr('data.swap'))}" aria-label="${esc(tr('data.swap'))}"><span class="data-sheet-svg" aria-hidden="true">${window.Icons?.swap || ''}</span></button>
        <button type="button" class="data-sheet-icon" data-sheet-csv title="${esc(tr('data.importCsv'))}" aria-label="${esc(tr('data.importCsv'))}"><span class="ms" aria-hidden="true">upload</span></button>
        <button type="button" class="push data-sheet-paste" data-sheet-paste><span class="ms" aria-hidden="true">content_paste</span>${esc(tr('data.paste'))}</button>
        <button type="button" class="push primary" data-sheet-done>${esc(tr('data.done'))}</button>
      </header>
      <p class="data-sheet-msg" data-sheet-msg role="status" hidden></p>
      <div class="data-sheet-grid" data-sheet-grid role="grid"></div>
      <footer class="data-sheet-foot"><span data-sheet-count></span><span>${esc(tr('data.pasteHint'))}</span></footer>
    </aside>`);
    document.body.append(panel);
    const msg = text => { const m = panel.querySelector('[data-sheet-msg]'); m.textContent = text || ''; m.hidden = !text; };
    panel.addEventListener('click', async (e) => {
      const o = target();
      if (e.target.closest('[data-sheet-done]')) { close(); return; }
      if (!o) return;
      if (e.target.closest('[data-sheet-swap]')) { swap(o); return; }
      if (e.target.closest('[data-sheet-csv]')) {
        const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv,.tsv,.txt,text/csv,text/plain';
        input.onchange = async () => { const f = input.files[0]; if (!f) return; const cells = parseTable(await f.text()); if (!cells || !replaceAll(o, cells)) msg(tr('data.noTable')); else msg(''); };
        input.click(); return;
      }
      if (e.target.closest('[data-sheet-paste]')) {
        let text = '';
        try { text = await navigator.clipboard.readText(); } catch { msg(tr('data.noClipboard')); return; }
        const cells = parseTable(text);
        if (!cells || !replaceAll(o, cells)) msg(tr('data.noTable')); else msg('');
      }
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const f = document.activeElement;
      e.stopPropagation();
      if (f && f.matches('input') && panel.contains(f) && f.dataset.editing) { f.value = f.dataset.editing; delete f.dataset.editing; f.blur(); return; }
      close();
    });
    panel.addEventListener('focusin', (e) => { if (e.target.matches('input[data-cell]')) e.target.dataset.editing = e.target.value || ' '; });
    panel.addEventListener('input', (e) => { if (e.target.matches('input[data-cell]') && !e.target.dataset.editing) e.target.dataset.editing = ' '; });
    // the width: the left edge, from 320 px to half the window; remembered
    panel.querySelector('[data-sheet-grip]').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const x0 = e.clientX, w0 = panel.offsetWidth, grip = e.currentTarget; grip.setPointerCapture(e.pointerId);
      const move = ev => { panel.style.width = Math.round(Math.min(innerWidth / 2, Math.max(MIN, w0 + x0 - ev.clientX))) + 'px'; };
      const up = () => { grip.removeEventListener('pointermove', move); localStorage.setItem(WIDTH_KEY, String(panel.offsetWidth)); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up, { once: true });
    });
  }
  function place() {
    const ins = document.getElementById('inspector'); if (!panel || !ins) return;
    const r = ins.getBoundingClientRect();
    panel.style.right = Math.max(0, innerWidth - r.left) + 'px';
    panel.style.top = (r.top + 14) + 'px'; panel.style.height = Math.max(200, r.height - 28) + 'px';
  }
  function render() {
    const o = target(); if (!panel || !o) return;
    const t = tableOf(o); if (!t) { close(); return; }
    const k = JSON.stringify([o.id, I18n.lang, o.computed.data, t.cols]);
    place();
    panel.querySelector('[data-sheet-name]').textContent = Computed.presetName(o);
    panel.querySelector('[data-sheet-count]').textContent = countText(count(o));
    panel.querySelector('[data-sheet-swap]').disabled = !canSwap(t);
    if (k === key) return;
    const grid = panel.querySelector('[data-sheet-grid]');
    if (grid.contains(document.activeElement) && document.activeElement.matches('input')) return; // never while typing
    key = k;
    grid.replaceChildren(Fields.table(o, t.cols, t.rows, t.fixed, (cols, rows) => write(o, cols, rows), t.extra));
  }
  function open(o) {
    if (!hasData(o)) return;
    if (!panel) build();
    id = o.id; key = ''; panel.hidden = false;
    render();
    document.querySelector('#inspector [data-data-open]')?.setAttribute('aria-pressed', 'true');
    requestAnimationFrame(() => panel.querySelector('[data-cell]')?.focus());
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true; id = null; key = '';
    const button = document.querySelector('#inspector [data-data-open]');
    if (button) { button.setAttribute('aria-pressed', 'false'); button.focus(); }
  }
  // follow the selection and the document
  function sync() {
    if (!panel || panel.hidden) return;
    const sel = App.selectedObjects ? App.selectedObjects() : [];
    if (sel.length === 1 && hasData(sel[0])) { if (sel[0].id !== id) { id = sel[0].id; key = ''; } render(); }
    else close();
  }
  addEventListener('resize', () => { if (panel && !panel.hidden) place(); });
  const start = () => App.on(() => sync());
  if (window.App && App.on) start(); else addEventListener('DOMContentLoaded', start);

  window.DataSheet = {
    open, close, sync, hasData, count, countText, tableOf, parseTable,
    toggle(o) { if (this.isOpen() && id === o?.id) close(); else open(o); },
    isOpen: () => !!panel && !panel.hidden,
    get id() { return id; },
  };
})();
