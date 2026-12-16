// Sezione 46 – Mermaid, fase 3 (docs/ANALISI_MERMAID.md): gantt → Gantt, mindmap → Radiale, pie → Computed «Torta»,
// xychart-beta → Computed «Barre» o «Linee» (2026-12-16).
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

async function openMermaid(omni, page) {
  await omni.openPanel('commands');
  await page.locator('#command-search').fill('Importa');
  await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
  await expect(page.locator('.import-sheet')).toBeVisible();
  await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
}
async function ready(page) {
  await expect(page.locator('.im-go:enabled, .im-error.err')).toBeVisible({ timeout: 15_000 });
  if (await page.locator('.im-go:enabled').count()) await expect(page.locator('.im-preview img')).toBeVisible({ timeout: 15_000 });
}
async function paste(page, text) { await page.locator('.im-text').fill(text); await page.waitForTimeout(450); await ready(page); }
async function doImport(page) {
  await page.locator('.im-go').click();
  await expect(page.locator('.import-report')).toBeVisible();
  const report = await page.locator('.import-report .modal-body').innerText();
  await page.locator('.import-report button').click();
  return report;
}

test.describe('46 Mermaid, fase 3', () => {
  test('46.1 gantt → Gantt: sezioni come riepiloghi, date nell\'unità scelta, after come dipendenze FS, traguardi, avanzamento', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, `gantt
  title Progetto
  dateFormat YYYY-MM-DD
  excludes weekends
  Avvio :k0, 2026-01-05, 2d
  section Analisi
  Requisiti :done, a1, 2026-01-05, 5d
  Disegno :active, a2, after a1, 1w
  section Sviluppo
  Codice :crit, b1, after a2, 10d
  Test :b2, after b1, 4d
  Rilascio :milestone, m1, after b2, 0d`);
    await expect(page.locator('.im-meta')).toContainText('diventa Gantt');
    const report = await doImport(page);
    expect(report).toContain('Giorni esclusi'); expect(report).toContain('critiche');
    const d = await page.evaluate(() => {
      const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id), byId = Object.fromEntries(h.objects.map(o => [o.id, o]));
      return { name: g.name, type: g.layout.type, unit: g.layout.unit, startDate: g.layout.startDate,
        els: h.objects.filter(o => o.gantt).map(o => ({ text: o.text, ...o.gantt, parent: byId[o.gantt.parent]?.text ?? null })),
        deps: h.objects.filter(o => o.type === 'line').map(o => [byId[o.from].text, byId[o.to].text, o.ganttDep]) };
    });
    expect(d).toMatchObject({ name: 'Progetto', type: 'gantt', unit: 'day', startDate: '2026-01-05' });
    const e = Object.fromEntries(d.els.map(x => [x.text, x]));
    expect(e.Analisi).toMatchObject({ kind: 'summary', parent: null });
    expect(e.Avvio).toMatchObject({ kind: 'task', start: 0, duration: 2, parent: null });
    expect(e.Requisiti).toMatchObject({ kind: 'task', start: 0, duration: 5, progress: 100, parent: 'Analisi' });
    expect(e.Disegno).toMatchObject({ start: 5, duration: 7, progress: 50, parent: 'Analisi' });
    expect(e.Codice).toMatchObject({ start: 12, duration: 10, parent: 'Sviluppo' });
    expect(e.Test).toMatchObject({ start: 22, duration: 4 });
    expect(e.Rilascio).toMatchObject({ kind: 'milestone', start: 26, parent: 'Sviluppo' });
    expect(e.Avvio.order).toBeLessThan(e.Analisi.order); expect(e.Analisi.order).toBeLessThan(e.Sviluppo.order); // nell'ordine del testo
    expect(d.deps).toEqual([['Requisiti', 'Disegno', 'FS'], ['Disegno', 'Codice', 'FS'], ['Codice', 'Test', 'FS'], ['Test', 'Rilascio', 'FS']]);
  });

  test('46.2 un progetto lungo passa a settimane o a mesi; until, durate in settimane, dateFormat diverso', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, 'gantt\n  dateFormat DD/MM/YYYY\n  A :a, 01/03/2026, 10w\n  B :b, after a, 8w\n  C :c, 01/03/2026, until b');
    await doImport(page);
    let d = await page.evaluate(() => { const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id); return { unit: g.layout.unit, startDate: g.layout.startDate, els: h.objects.filter(o => o.gantt).map(o => [o.text, o.gantt.start, o.gantt.duration]) }; });
    expect(d).toMatchObject({ unit: 'week', startDate: '2026-03-01' });
    expect(d.els).toEqual([['A', 0, 10], ['B', 10, 8], ['C', 0, 10]]);
    await openMermaid(omni, page);
    await paste(page, 'gantt\n  A :2026-01-01, 2026-12-31\n  B :2027-01-01, 365d\n  C :2028-01-15, 30d');
    await doImport(page);
    d = await page.evaluate(() => { const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id); return { unit: g.layout.unit, startDate: g.layout.startDate, els: h.objects.filter(o => o.gantt).map(o => [o.text, o.gantt.start, o.gantt.duration]) }; });
    expect(d).toMatchObject({ unit: 'month', startDate: '2026-01-01' });
    expect(d.els).toEqual([['A', 0, 12], ['B', 12, 12], ['C', 24, 1]]);
  });

  test('46.3 mindmap → Radiale: la radice al centro, i figli dal rientro, le forme dei nodi', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, `mindmap
  root((Segmento))
    Disegno
      Forme
      Linee
    Oggetti[Oggetti complessi]
      Gantt
      ::icon(fa fa-book)
      UML
    Esporta)Formati(
    Note{{Appunti}}`);
    await expect(page.locator('.im-meta')).toContainText('diventa Radiale');
    const report = await doImport(page);
    expect(report).toContain('Icone');
    const d = await page.evaluate(() => {
      const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id), byId = Object.fromEntries(h.objects.map(o => [o.id, o]));
      return { type: g.layout.type, nodes: Object.fromEntries(h.objects.filter(o => o.type !== 'line').map(o => [o.text, { shape: o.shape, cx: o.x + o.w / 2, cy: o.y + o.h / 2, w: o.w, h: o.h }])),
        edges: h.objects.filter(o => o.type === 'line').map(o => [byId[o.from].text, byId[o.to].text]) };
    });
    expect(d.type).toBe('radial');
    expect(Object.keys(d.nodes).sort()).toEqual(['Appunti', 'Disegno', 'Formati', 'Forme', 'Gantt', 'Linee', 'Oggetti complessi', 'Segmento', 'UML']);
    expect(d.edges).toEqual([['Segmento', 'Disegno'], ['Disegno', 'Forme'], ['Disegno', 'Linee'], ['Segmento', 'Oggetti complessi'], ['Oggetti complessi', 'Gantt'], ['Oggetti complessi', 'UML'], ['Segmento', 'Formati'], ['Segmento', 'Appunti']]);
    expect(d.nodes.Segmento.shape).toBe('Circle'); expect(d.nodes.Segmento.w).toBe(d.nodes.Segmento.h);
    expect(d.nodes.Formati.shape).toBe('Cloud'); expect(d.nodes.Appunti.shape).toBe('Hexagon');
    // la radice al centro: i nodi del primo anello alla stessa distanza da lei
    const r = ['Disegno', 'Oggetti complessi', 'Formati', 'Appunti'].map(k => Math.hypot(d.nodes[k].cx - d.nodes.Segmento.cx, d.nodes[k].cy - d.nodes.Segmento.cy));
    for (const x of r) expect(x).toBeCloseTo(r[0], 0);
  });

  test('46.4 pie → Torta e xychart → Barre (o Linee): i valori diventano i dati della forma, il titolo un testo sopra', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, 'pie showData title Animali\n  "Cani" : 386\n  "Gatti" : 85.5\n  "Topi" : 15');
    await expect(page.locator('.im-meta')).toContainText('diventa Torta');
    await doImport(page);
    let s = await page.evaluate(() => App.allObjects().map(o => ({ shape: o.shape, text: o.text, preset: o.computed?.preset ?? null, data: o.computed?.data ?? null, props: o.computed?.props ?? null })));
    expect(s.find(o => o.text === 'Animali')).toBeTruthy();
    const pie = s.find(o => o.preset === 'pie');
    expect(pie.data.rows).toEqual([['Cani', 386], ['Gatti', 85.5], ['Topi', 15]]);
    await page.evaluate(() => App.newDocument());
    await openMermaid(omni, page);
    await paste(page, 'xychart-beta horizontal\n  title "Vendite"\n  x-axis [gen, feb, "mar"]\n  y-axis "Euro" 0 --> 100\n  bar [50, 60, 75]\n  line [40, 62, 70]');
    await expect(page.locator('.im-meta')).toContainText('diventa Barre');
    const report = await doImport(page);
    expect(report).toContain('assi'); expect(report).toContain('anche le linee diventano barre');
    s = await page.evaluate(() => App.allObjects().map(o => ({ preset: o.computed?.preset ?? null, data: o.computed?.data ?? null, props: o.computed?.props ?? null })));
    const bars = s.find(o => o.preset === 'bars');
    expect(bars.props).toMatchObject({ direction: 'horizontal', legend: true });
    expect(bars.data.columns.map(c => c.name)).toEqual(['label', 'Serie 1', 'Serie 2']);
    expect(bars.data.rows).toEqual([['gen', 50, 40], ['feb', 60, 62], ['mar', 75, 70]]);
    await page.evaluate(() => App.newDocument());
    await openMermaid(omni, page);
    await paste(page, 'xychart-beta\n  x-axis [a, b]\n  line [1, 2]');
    await expect(page.locator('.im-meta')).toContainText('diventa Linee');
    await doImport(page);
    s = await page.evaluate(() => App.allObjects().map(o => ({ preset: o.computed?.preset ?? null, data: o.computed?.data ?? null })));
    expect(s.find(o => o.preset === 'lines').data.rows).toEqual([['a', 1], ['b', 2]]);
  });
});
