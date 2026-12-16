// Sezione 35 – Gantt predefinito, fase 1: modello, layout e disegno (righe, intestazione, colonna dei nomi, task,
// traguardi, riepiloghi ricavati dai figli, riepilogo chiuso). docs/ANALISI_GANTT.md (2026-12-15).
import { test, expect } from './support/omni.mjs';

// a new Gantt at (40, 40): Project (summary) with Analysis (0+3, 100%), Development (3+5, 40%), Release (milestone at 8)
async function gantt(page, at = { x: 40, y: 40 }) {
  return page.evaluate((at) => {
    const gid = App.createDiagram('gantt', at), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio') };
  }, at);
}
const el = (page, id) => page.evaluate((id) => { const o = App.find(id); return { x: o.x, y: o.y, w: o.w, h: o.h, shape: o.shape, g: { ...o.gantt }, hidden: !!o.layoutHidden }; }, id);
const L = (page, gid) => page.evaluate((gid) => ({ ...Gantt.DEFAULTS, ...App.host(gid).layout }), gid);

test.describe('35 Gantt, fase 1: modello e disegno', () => {
  test('35.1 Modello elenca Gantt fra i diagrammi predefiniti, con l\'anteprima e senza icona script; Oggetto no', async ({ omni, page }) => {
    await page.locator('[data-rail-model]').click();
    const item = page.locator('#chooser-flyout [data-choose-item="uml:gantt"]');
    await expect(item).toBeVisible();
    await expect(item.locator('[data-picture] svg')).toHaveCount(1, { timeout: 15000 });
    await expect(item.locator('.cf-script')).toHaveCount(0);
    await item.click();
    await omni.clickAt(120, 120);
    expect(await page.evaluate(() => App.selectedDiagram()?.layout.type)).toBe('gantt');
    await page.locator('[data-rail-object]').click();
    await expect(page.locator('#object-flyout [data-object-kind="gantt"]')).toHaveCount(0);
  });

  test('35.2 una riga per elemento nell\'ordine dell\'albero; barre da start a start + duration; il traguardo centrato sul suo tick', async ({ omni, page }) => {
    const ids = await gantt(page), C = await L(page, ids.gid);
    const x0 = 40 + C.nameWidth, y0 = 40 + 18 + C.headerHeight, U = C.unitWidth, R = C.rowHeight; // 18: the row of the periods above the units
    const [s, a, d, m] = [await el(page, ids.s), await el(page, ids.a), await el(page, ids.d), await el(page, ids.m)];
    [s, a, d, m].forEach((o, i) => expect(o.y + o.h / 2).toBeCloseTo(y0 + i * R + R / 2, 5));
    expect([a.x, a.w]).toEqual([x0, 3 * U]);
    expect([d.x, d.w]).toEqual([x0 + 3 * U, 5 * U]);
    expect(m.shape).toBe('Diamond');
    expect(m.x + m.w / 2).toBe(x0 + 8 * U);
    expect(s.h).toBeGreaterThan(a.h); // a summary is taller than a task
    // the end is never stored
    expect(Object.keys(a.g).includes('end')).toBe(false);
  });

  test('35.3 il riepilogo prende inizio, fine e avanzamento dai figli (media pesata sulla durata)', async ({ omni, page }) => {
    const ids = await gantt(page);
    let s = await el(page, ids.s);
    expect([s.g.start, s.g.duration, s.g.progress]).toEqual([0, 8, Math.round((100 * 3 + 40 * 5) / 8)]);
    await page.evaluate((id) => { Object.assign(App.find(id).gantt, { start: 6, duration: 6 }); App.changed(); }, ids.d);
    s = await el(page, ids.s);
    expect([s.g.start, s.g.duration]).toEqual([0, 12]);
    const C = await L(page, ids.gid);
    expect(s.w).toBe(12 * C.unitWidth);
  });

  test('35.4 un task dura almeno 1; un traguardo dura 0', async ({ omni, page }) => {
    const ids = await gantt(page), C = await L(page, ids.gid);
    await page.evaluate(({ a, m }) => { App.find(a).gantt.duration = 0; App.find(m).gantt.duration = 4; App.changed(); }, ids);
    expect((await el(page, ids.a)).w).toBe(C.unitWidth);
    expect((await el(page, ids.m)).g.duration).toBe(0);
  });

  test('35.5 colonna dei nomi: rientro per livello, riepilogo in grassetto con il triangolo; intestazione 0, 1, 2…', async ({ omni, page }) => {
    await gantt(page);
    const names = await page.locator('#content .gantt-name').evaluateAll(ts => ts.map(t => [t.textContent, +t.getAttribute('x'), t.getAttribute('font-weight')]));
    expect(names.map(n => n[0])).toEqual(['Progetto', 'Analisi', 'Sviluppo', 'Rilascio']);
    expect(names[1][1]).toBeGreaterThan(names[0][1]);
    expect(names[1][1]).toBe(names[2][1]);
    expect(names.map(n => n[2])).toEqual(['bold', null, null, null]);
    await expect(page.locator('#content .gantt-twisty')).toHaveCount(1);
    const ticks = await page.locator('#content .gantt-tick').allTextContents();
    expect(ticks.slice(0, 3)).toEqual(['0', '1', '2']);
  });

  test('35.6 con la data d\'avvio l\'intestazione mostra le date (giorni, settimane, mesi); gli elementi restano relativi', async ({ omni, page }) => {
    const ids = await gantt(page);
    const ticks = async () => page.locator('#content .gantt-tick').allTextContents();
    // columns wide enough for a date each (narrower, the header shows one date every few columns)
    await page.evaluate((gid) => { App.setLayoutParam(App.host(gid), 'unitWidth', 60); App.setLayoutParam(App.host(gid), 'startDate', '2027-01-04'); }, ids.gid);
    expect((await ticks())[0]).toBe('L'); // days: the weekday, the dates are in the row of the weeks (41.5)
    await page.evaluate((gid) => { App.setLayoutParam(App.host(gid), 'unit', 'week'); }, ids.gid);
    expect((await ticks()).slice(0, 2)).toEqual(['04/01', '11/01']);
    await page.evaluate((gid) => { App.setLayoutParam(App.host(gid), 'unit', 'month'); }, ids.gid);
    expect((await ticks())[1]).toBe('feb'); // months: the name, the year above
    expect((await el(page, ids.d)).g.start).toBe(3);
    await page.evaluate((gid) => { App.setLayoutParam(App.host(gid), 'startDate', 'domani'); }, ids.gid);
    expect((await ticks())[0]).toBe('0');
  });

  test('35.7 un riepilogo chiuso nasconde le righe dei figli; le righe sotto salgono', async ({ omni, page }) => {
    const ids = await gantt(page);
    const g2 = await gantt(page, { x: 40, y: 300 });
    await page.evaluate((s) => { App.find(s).gantt.collapsed = true; App.changed(); }, ids.s);
    for (const k of ['a', 'd', 'm']) expect((await el(page, ids[k])).hidden).toBe(true);
    const b = await page.evaluate((gid) => Layout.bounds(App.host(gid)), ids.gid), C = await L(page, ids.gid);
    expect(b.h).toBe(18 + C.headerHeight + C.rowHeight);
    expect((await el(page, g2.a)).hidden).toBe(false);
  });

  test('35.8 parametri del layout nell\'inspector: Unità, Colonna, Riga, Nomi, Avvio', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate((gid) => { App.selection = App.host(gid).objects.map(o => o.id); App.changed(); }, ids.gid);
    for (const k of ['unitWidth', 'rowHeight', 'nameWidth', 'startDate']) await expect(page.locator(`[data-layout-k="${k}"]`)).toHaveCount(1);
    await page.locator('[data-layout-set="unit:week"]').click();
    expect((await L(page, ids.gid)).unit).toBe('week');
    await page.evaluate((gid) => App.setLayoutParam(App.host(gid), 'unitWidth', 40), ids.gid);
    expect((await el(page, ids.d)).w).toBe(5 * 40);
  });

  test('35.9 salvando e riaprendo il Gantt resta uguale; l\'avanzamento si disegna nella barra', async ({ omni, page }) => {
    const ids = await gantt(page);
    const before = await el(page, ids.d);
    await expect(page.locator(`#content [data-id="${ids.d}"] .gantt-progress`)).toHaveAttribute('width', String(before.w * .4));
    await omni.reopen();
    const after = await el(page, ids.d);
    expect(after).toEqual(before);
    await expect(page.locator('#content .gantt-name')).toHaveCount(4);
  });
});
