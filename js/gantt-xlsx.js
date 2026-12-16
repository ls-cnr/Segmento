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

/* Segmento — a Gantt as an Excel workbook (.xlsx, Office Open XML). One sheet: two header rows (the periods, then the
 * units), one row per element in the order of the tree (also those of a closed summary, with the outline level of
 * their summary, so Excel can fold them). Columns: ID (1, 1.1, 1.1.1…), activity, resources, start, due, duration,
 * % complete, then one narrow column per unit, coloured with the bar's colour where the element runs (a milestone
 * is a ◆). With a start date, start and due are real dates. Strings are inline, the styles are built as needed. */
(function () {
  'use strict';
  const enc = new TextEncoder();
  const X = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // A1-style column name of a 0-based index
  const colName = (i) => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const hex = (c) => { const x = String(c || '').replace('#', ''); const h = x.length === 3 ? x.split('').map(d => d + d).join('') : x; return /^[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : null; };

  // The styles of the sheet: each distinct { font, fill, align, fmt, border } gets one xf
  function styles() {
    const fonts = ['<font><sz val="10"/><name val="Helvetica"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const fontIx = new Map([['', 0]]), fillIx = new Map(), xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], xfIx = new Map();
    const font = (f) => {
      const key = JSON.stringify(f); if (fontIx.has(key)) return fontIx.get(key);
      fonts.push(`<font>${f.bold ? '<b/>' : ''}<sz val="${f.size || 10}"/>${f.color ? `<color rgb="FF${f.color}"/>` : ''}<name val="Helvetica"/></font>`);
      fontIx.set(key, fonts.length - 1); return fonts.length - 1;
    };
    const fill = (c) => {
      if (!c) return 0; if (fillIx.has(c)) return fillIx.get(c);
      fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`);
      fillIx.set(c, fills.length - 1); return fills.length - 1;
    };
    // fmt: 0 general, 9 percent, 164 the date
    const xf = ({ bold = false, size = 10, color = null, bg = null, align = null, indent = 0, fmt = 0, border = true } = {}) => {
      const key = JSON.stringify([bold, size, color, bg, align, indent, fmt, border]); if (xfIx.has(key)) return xfIx.get(key);
      const fo = font({ bold, size, color }), fi = fill(bg), al = align || indent ? `<alignment${align ? ` horizontal="${align}"` : ''} vertical="center"${indent ? ` indent="${indent}"` : ''}/>` : '<alignment vertical="center"/>';
      xfs.push(`<xf numFmtId="${fmt}" fontId="${fo}" fillId="${fi}" borderId="${border ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf>`);
      xfIx.set(key, xfs.length - 1); return xfs.length - 1;
    };
    const xml = (dateFmt) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="${X(dateFmt)}"/></numFmts>` +
      `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills>` +
      `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5D9E1"/></left><right style="thin"><color rgb="FFD5D9E1"/></right><top style="thin"><color rgb="FFD5D9E1"/></top><bottom style="thin"><color rgb="FFD5D9E1"/></bottom><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return { xf, xml };
  }

  // The workbook of the Gantt `layer` (a complex object): a Uint8Array (zip)
  async function build(layer) {
    const g = Gantt.grid(layer), L = g.conf, T = Gantt.tree(layer), S = styles(), memo = new Map();
    const d0 = /^\d{4}-\d{2}-\d{2}$/.test(L.startDate || '') ? Date.UTC(+L.startDate.slice(0, 4), +L.startDate.slice(5, 7) - 1, +L.startDate.slice(8, 10)) : null;
    // with a start date, unit k as an Excel date (days since 1899-12-30)
    const serial = (k) => {
      const d = new Date(d0);
      if (L.unit === 'month') d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + k * (L.unit === 'week' ? 7 : 1));
      return Math.round((d.getTime() - Date.UTC(1899, 11, 30)) / 864e5);
    };
    const dateFmt = L.unit === 'month' ? 'mm/yyyy' : 'dd/mm/yy';
    const head = ['gantt.xl.id', 'gantt.xl.name', 'gantt.xl.res', 'gantt.col.start', 'gantt.col.due', 'gantt.col.dur', 'gantt.col.pct']
      .map(k => I18n.t(k, { unit: I18n.t('gantt.unitShort.' + (L.unit || 'day')) }));
    const N = head.length, units = g.units, weekend = new Set(g.weekend);
    const H = S.xf({ bold: true, bg: 'F4F6FA', align: 'center' }), HL = S.xf({ bold: true, bg: 'F4F6FA' });
    const rows = [], merges = [];
    const cell = (c, r, v, s) => {
      const ref = colName(c) + r;
      if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${s}"/>`;
      return typeof v === 'number' ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    };
    // header: the titles span the two rows; above the units, the periods
    let r1 = '', r2 = '';
    head.forEach((t, i) => { r1 += cell(i, 1, t, i === 1 || i === 2 ? HL : H); r2 += cell(i, 2, '', H); merges.push(`${colName(i)}1:${colName(i)}2`); });
    const periodOf = new Map(); g.groups.forEach((p, j) => { for (let k = p.k0; k < p.k1; k++) periodOf.set(k, j); });
    for (let k = 0; k < units; k++) {
      const p = g.groups[periodOf.get(k)], alt = (periodOf.get(k) || 0) % 2 ? 'E9EDF5' : 'F4F6FA';
      r1 += cell(N + k, 1, p && p.k0 === k ? p.text : '', S.xf({ bold: true, bg: alt, size: 9 }));
      const lab = g.labels.find(t => t.k === k);
      r2 += cell(N + k, 2, lab ? lab.text : '', S.xf({ bg: weekend.has(k) ? 'E4E7EC' : alt, align: 'center', size: 8 }));
    }
    for (const p of g.groups) if (p.k1 - p.k0 > 1) merges.push(`${colName(N + p.k0)}1:${colName(N + p.k1 - 1)}1`);
    rows.push(`<row r="1" ht="18" customHeight="1">${r1}</row>`, `<row r="2" ht="18" customHeight="1">${r2}</row>`);
    // the elements: ID like 1.2.1, the tree's order (closed summaries too)
    const num = new Map(), count = new Map();
    let r = 3;
    for (const { o, depth } of T.rows) {
      const parent = T.parentOf.get(o.id), n = (count.get(parent || '') || 0) + 1; count.set(parent || '', n);
      const id = parent && num.has(parent) ? `${num.get(parent)}.${n}` : String(n); num.set(o.id, id);
      const k = Gantt.kindOf(o), gg = o.gantt, s = Gantt.span(o, T, memo), sum = k === 'summary';
      const start = sum ? s.start : gg.start, dur = sum ? s.end - s.start : k === 'milestone' ? 0 : gg.duration, prog = sum ? s.progress : gg.progress;
      const bg = sum ? 'EEF0F4' : null, bold = sum;
      const color = hex(o.fill && o.fill.type !== 'none' && o.fill.color) || (sum ? '3F5A8A' : '9AA8C7');
      let row = cell(0, r, id, S.xf({ bold, bg })) + cell(1, r, String(o.text || '').split('\n')[0], S.xf({ bold, bg, indent: depth }))
        + cell(2, r, k === 'task' && Array.isArray(gg.resources) ? gg.resources.join(', ') : '', S.xf({ bg }))
        + cell(3, r, d0 !== null ? serial(start) : start + 1, S.xf({ bold, bg, align: 'center', fmt: d0 !== null ? 164 : 0 }))
        + cell(4, r, d0 !== null ? serial(start + dur) : k === 'milestone' ? start + 1 : start + dur, S.xf({ bold, bg, align: 'center', fmt: d0 !== null ? 164 : 0 }))
        + cell(5, r, dur, S.xf({ bold, bg, align: 'center' }))
        + cell(6, r, k === 'milestone' ? '' : prog / 100, S.xf({ bold, bg, align: 'center', fmt: 9 }));
      for (let u = 0; u < units; u++) {
        const on = k === 'milestone' ? u === start : u >= start && u < start + dur;
        if (k === 'milestone' && on) row += cell(N + u, r, '◆', S.xf({ align: 'center', bg: weekend.has(u) ? 'F1F2F5' : null, color: color }));
        else row += cell(N + u, r, '', S.xf({ bg: on ? color : weekend.has(u) ? 'F1F2F5' : bg }));
      }
      rows.push(`<row r="${r}" ht="18" customHeight="1"${depth ? ` outlineLevel="${Math.min(7, depth)}"` : ''}>${row}</row>`);
      r++;
    }
    const widths = [8, 32, 18, 11, 11, 10, 11].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
      + `<col min="${N + 1}" max="${N + units}" width="${L.unit === 'day' ? 3.2 : 6.5}" customWidth="1"/>`;
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetPr><outlinePr summaryBelow="0"/></sheetPr><dimension ref="A1:${colName(N + units - 1)}${r - 1}"/>` +
      `<sheetViews><sheetView workbookViewId="0"><pane xSplit="${N}" ySplit="2" topLeftCell="${colName(N)}3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="18"/><cols>${widths}</cols><sheetData>${rows.join('')}</sheetData>` +
      `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells></worksheet>`;
    const name = X((layer.name || 'Gantt').slice(0, 31).replace(/[\\/?*[\]:]/g, ' ') || 'Gantt');
    const files = {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': sheet,
      'xl/styles.xml': S.xml(dateFmt),
    };
    return OgClone.zipWrite(Object.entries(files).map(([name, text]) => ({ name, data: enc.encode(text) })));
  }

  window.GanttXlsx = { build, MIME: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
})();
