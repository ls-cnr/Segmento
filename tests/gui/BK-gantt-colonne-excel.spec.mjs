// Sezione 41 – Gantt: triangolo nella barra del riepilogo, colonna Attività separata dai nomi nelle barre, durata del
// progetto, colonne Inizio/Fine/Durata e %, intestazione a due righe con l'unità, «Esporta come Excel» (2026-12-16).
import { test, expect, MOD } from './support/omni.mjs';

async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.changed(); App.enterFocus(gid);
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio') };
  });
}
const param = (page, gid, k, v) => page.evaluate(([gid, k, v]) => App.setLayoutParam(App.host(gid), k, v), [gid, k, v]);
const grid = (page, gid) => page.evaluate((gid) => { const g = Gantt.grid(App.host(gid)); return { units: g.units, xt: g.xt, x0: g.x0, cols: g.columns.map(c => c.key), groups: g.groups.map(p => p.text), labels: g.labels.map(t => t.text), weekend: g.weekend }; }, gid);

test.describe('41 Gantt: colonne, intestazione, Excel', () => {
  test('41.1 il triangolo del riepilogo sta dentro la sua barra e lo chiude; la colonna dei nomi non lo ha più', async ({ omni, page }) => {
    const ids = await gantt(page);
    const tw = page.locator(`#content rect.gantt-twisty-hit[data-gantt-twisty="${ids.s}"]`);
    await expect(tw).toHaveCount(1);
    const b = await omni.obj(ids.s), x = +(await tw.getAttribute('x')), y = +(await tw.getAttribute('y'));
    expect(x).toBeGreaterThanOrEqual(b.x); expect(x + 14).toBeLessThanOrEqual(b.x + b.w);
    expect(y).toBeGreaterThanOrEqual(b.y - 2); expect(y + 14).toBeLessThanOrEqual(b.y + b.h + 2);
    await expect(page.locator('#content .gantt-grid [data-gantt-twisty]')).toHaveCount(0);
    await tw.click();
    expect(await page.evaluate((id) => App.find(id).gantt.collapsed, ids.s)).toBe(true);
  });

  test('41.2 «Nomi nelle barre» non toglie la colonna Attività; «Colonna Attività» spenta la toglie e le barre si spostano', async ({ omni, page }) => {
    const ids = await gantt(page);
    const x0 = (await omni.obj(ids.a)).x;
    await param(page, ids.gid, 'barLabels', true);
    await expect(page.locator('#content .gantt-name')).toHaveCount(4);
    await expect(page.locator('#content .gantt-bar-label')).toHaveCount(4);
    expect((await omni.obj(ids.a)).x).toBe(x0);
    await page.evaluate((gid) => { App.selection = App.host(gid).objects.map(o => o.id); App.changed(); }, ids.gid);
    await page.locator('#layout-params [data-layout-k="nameCol"]').uncheck();
    await expect(page.locator('#content .gantt-name')).toHaveCount(0);
    expect((await omni.obj(ids.a)).x).toBe(x0 - 160);
    await expect(page.locator('#layout-params [data-layout-k="nameWidth"]')).toHaveCount(0);
  });

  test('41.3 la durata del progetto allunga il diagramma anche senza elementi fin lì; 0 torna a quanto serve', async ({ omni, page }) => {
    const ids = await gantt(page);
    const before = (await grid(page, ids.gid)).units;
    await page.evaluate((gid) => { App.selection = App.host(gid).objects.map(o => o.id); App.changed(); }, ids.gid);
    const f = page.locator('#layout-params [data-layout-k="totalUnits"]');
    await f.fill('40'); await f.press('Enter');
    expect((await grid(page, ids.gid)).units).toBe(40);
    const duration = page.locator('#layout-params .irow:has([data-layout-k="totalUnits"])');
    const increase = duration.getByRole('button', { name: 'Aumenta valore' });
    const decrease = duration.getByRole('button', { name: 'Diminuisci valore' });
    await increase.click();
    expect((await grid(page, ids.gid)).units).toBe(41);
    await decrease.click();
    expect((await grid(page, ids.gid)).units).toBe(40);
    await f.fill('1'); await f.press('Enter');
    await decrease.click();                       // sotto 1: vuoto, cioè automatica
    await expect(f).toHaveValue('');
    await decrease.click();
    await expect(f).toHaveValue('');
    expect((await grid(page, ids.gid)).units).toBe(before);
  });

  test('41.3b dimensioni a punti, Mostra/Nascondi e inizio del progetto', async ({ page }) => {
    const { gid } = await gantt(page);
    const params = page.locator('#layout-params');
    const config = () => page.evaluate(id => App.host(id).layout, gid);
    await expect(params.locator('[data-inspector-placeholder]')).toHaveCount(0);
    const columns = params.getByRole('group', { name: 'Mostra/Nascondi', exact: true });
    const group = columns.getByRole('group', { name: 'Opzioni di visibilità del Gantt' });
    await expect(group.locator('.check')).toHaveText([
      'Attività', 'Nomi nelle barre', 'Risorse', 'Inizio, scadenza e durata', 'Percentuale completata',
    ]);
    const [first, second] = await group.locator('.check').evaluateAll(rows => rows.map(row => row.getBoundingClientRect().top));
    expect(second - first).toBe(24);
    const resources = group.getByRole('checkbox', { name: 'Risorse', exact: true });
    await resources.press('Space');
    await expect(resources).toBeChecked();
    await expect(resources).toBeFocused();
    await resources.press('Space');
    await expect(resources).not.toBeChecked();
    await expect(columns.locator('[data-layout-k="nameWidth"]')).toHaveCount(0);
    await expect(params.locator('.lp-body > .field-range-group:has([data-layout-k="nameWidth"]) + .field-subgroup')).toHaveCount(1);
    expect(await params.getByRole('slider').evaluateAll(inputs => inputs.map(input => input.dataset.layoutK)))
      .toEqual(['unitWidth', 'rowHeight', 'nameWidth']);

    await params.getByRole('slider', { name: 'Colonna', exact: true }).fill('32');
    expect((await config()).unitWidth).toBe(32);
    await expect(params.locator('[data-layout-out="unitWidth"]')).toHaveText('32 pt');
    await page.keyboard.press(`${MOD}+z`);
    expect((await config()).unitWidth).toBe(24);

    await params.getByRole('slider', { name: 'Riga', exact: true }).fill('34');
    expect((await config()).rowHeight).toBe(34);
    await params.getByRole('slider', { name: 'Nomi', exact: true }).fill('200');
    expect((await config()).nameWidth).toBe(200);
    await expect(params.locator('[data-layout-out="nameWidth"]')).toHaveText('200 pt');
    await params.locator('input[type="date"][data-layout-k="startDate"]').fill('2027-02-01');
    expect((await config()).startDate).toBe('2027-02-01');
  });

  test('41.3c campo data nativo, conferma, ripristino e validazione', async ({ page }) => {
    const { gid } = await gantt(page);
    const params = page.locator('#layout-params');
    const start = params.locator('[data-date-input][data-layout-k="startDate"]');
    const value = () => page.evaluate(id => App.host(id).layout.startDate, gid);
    await expect(start).toHaveAttribute('type', 'date');
    await expect(start).toHaveValue('');
    await start.fill('2027-02-01');
    expect(await value()).toBe('2027-02-01');

    // A native keyboard edit can emit change for one part before Enter or Tab confirms it.
    await start.dispatchEvent('keydown', { key: 'ArrowUp' });
    await start.fill('2027-03-01');
    expect(await value()).toBe('2027-02-01');
    await start.press('Escape');
    await expect(start).toHaveValue('2027-02-01');

    await start.dispatchEvent('keydown', { key: 'ArrowUp' });
    await start.fill('2027-03-01');
    await start.press('Tab');
    expect(await value()).toBe('2027-03-01');

    await start.evaluate(input => { input.min = '2027-01-01'; });
    await start.fill('2026-12-01');
    await expect(start).toHaveAttribute('aria-invalid', 'true');
    await expect(params.locator('[data-date-error]')).toBeVisible();
    await expect(start).toBeFocused();
    expect(await value()).toBe('2027-03-01');
    await start.press('Escape');
    await expect(params.locator('[data-date-error]')).toBeHidden();
    await expect(start).toHaveValue('2027-03-01');

    await start.fill('');
    expect(await value()).toBe('');
    await page.locator('#modern-undo').click();
    await expect(start).toHaveValue('2027-03-01');
  });

  test('41.4 colonne Inizio, Fine, Durata (insieme) e %: numeri senza data, date con la data d\'avvio', async ({ omni, page }) => {
    const ids = await gantt(page);
    await param(page, ids.gid, 'dates', true); await param(page, ids.gid, 'percent', true);
    expect((await grid(page, ids.gid)).cols).toEqual(['name', 'start', 'due', 'dur', 'pct']);
    const cells = (id) => page.locator(`#content .gantt-cell[data-gantt-cell="${id}"]`).allTextContents();
    expect(await cells(ids.a)).toEqual(['1', '3', '3', '100%']); // units counted from 1
    expect(await cells(ids.m)).toEqual(['9', '9', '0']); // a milestone has no %
    await param(page, ids.gid, 'startDate', '2027-01-04');
    expect(await cells(ids.a)).toEqual(['04/01/27', '07/01/27', '3', '100%']);
    await expect(page.locator('#content .gantt-col-unit')).toHaveText('giorni');
    await param(page, ids.gid, 'dates', false);
    expect((await grid(page, ids.gid)).cols).toEqual(['name', 'pct']);
  });

  test('41.5 intestazione a due righe: settimane sopra i giorni (numerati, fine settimana con la data), mesi sopra le settimane', async ({ omni, page }) => {
    const ids = await gantt(page);
    let g = await grid(page, ids.gid);
    expect(g.groups.slice(0, 2)).toEqual(['Sett. 1', 'Sett. 2']);
    expect(g.labels.slice(0, 2)).toEqual(['1', '2']);
    await param(page, ids.gid, 'startDate', '2027-01-04'); // a Monday
    g = await grid(page, ids.gid);
    expect(g.groups[0]).toBe('Sett. 1'); // always relative: the dates are in the Start and Due columns
    expect(g.labels.slice(0, 7)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(g.weekend.slice(0, 2)).toEqual([5, 6]);
    await expect(page.locator('#content .gantt-weekend').first()).toBeAttached();
    await param(page, ids.gid, 'unit', 'week');
    g = await grid(page, ids.gid);
    expect(g.groups[0]).toBe('Mese 1');
  });

  test('41.6 «Excel» nella barra dei Comandi scarica un .xlsx con la tabella del Gantt', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate(({ a }) => App.setGanttResources(App.find(a), ['Anna', 'Luca']), ids);
    await param(page, ids.gid, 'startDate', '2027-01-04');
    const dl = page.waitForEvent('download');
    await page.locator('#layout-bar [data-layout-op="gantt-excel"]').click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
    const r = await page.evaluate(async () => {
      const bytes = await GanttXlsx.build(App.workingLayoutLayer()), z = OgClone.zipRead(bytes);
      const txt = async (n) => new TextDecoder().decode(await OgClone.entryBytes(z.get(n)));
      return { names: [...z.keys()].sort(), sheet: await txt('xl/worksheets/sheet1.xml'), styles: await txt('xl/styles.xml') };
    });
    expect(r.names).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
    for (const t of ['Attività', 'Progetto', 'Anna, Luca', '1.1', 'Sett. 1', '◆']) expect(r.sheet).toContain(t);
    expect(r.sheet).toContain('<v>46391</v>'); // 4 January 2027 as an Excel date
    expect(r.sheet).toContain('outlineLevel="1"');
    expect(r.styles).toContain('dd/mm/yy');
    expect(await page.evaluate((s) => new DOMParser().parseFromString(s, 'application/xml').getElementsByTagName('parsererror').length, r.sheet)).toBe(0);
  });

  test('41.7 Converti in disegno: le colonne e l\'intestazione a due righe diventano forme', async ({ omni, page }) => {
    const ids = await gantt(page);
    await param(page, ids.gid, 'dates', true); await param(page, ids.gid, 'percent', true);
    const texts = await page.evaluate((gid) => { const h = App.host(gid), objs = h.layer.objects; App.convertDiagram(h); return objs.filter(o => o.group === gid && !o.gantt && o.text).map(o => o.text); }, ids.gid);
    for (const t of ['Inizio', 'Fine', 'Durata', 'giorni', '%', 'Sett. 1', '100%']) expect(texts).toContain(t);
  });
});
