// Sezione 40 – Gantt: nome modificabile (inspector e colonna), risorse con la loro colonna, linea scura dei periodi,
// nomi dentro le barre (2026-12-16).
import { test, expect } from './support/omni.mjs';

async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.changed(); App.enterFocus(gid);
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio') };
  });
}
const select = (page, id) => page.evaluate((id) => { App.selection = [id]; App.changed(); }, id);
const param = (page, gid, k, v) => page.evaluate(([gid, k, v]) => App.setLayoutParam(App.host(gid), k, v), [gid, k, v]);
const text = (page, id) => page.evaluate((id) => App.find(id).text, id);

test.describe('40 Gantt: nomi, risorse, linea scura, nomi nelle barre', () => {
  test('40.1 il nome si cambia dal campo Nome dell\'inspector; ⌘Z lo riporta', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.d);
    const f = page.locator('#inspector [data-pane="ganttel"] [data-model="name"]');
    await expect(f).toHaveValue('Sviluppo');
    await f.fill('Implementazione'); await f.press('Enter');
    expect(await text(page, ids.d)).toBe('Implementazione');
    await expect(page.locator(`#content .gantt-name[data-gantt-name="${ids.d}"]`)).toHaveText('Implementazione');
    await omni.cmd('z');
    expect(await text(page, ids.d)).toBe('Sviluppo');
  });

  test('40.2 un clic sul nome nella colonna seleziona l\'elemento; il doppio clic lo modifica lì, Invio conferma', async ({ omni, page }) => {
    const ids = await gantt(page);
    const name = page.locator(`#content .gantt-name-hit[data-gantt-name="${ids.a}"]`);
    await name.click();
    expect(await page.evaluate(() => App.selection)).toEqual([ids.a]);
    await name.dblclick();
    const ed = page.locator('#text-editor');
    await expect(ed).toBeVisible();
    const nb = await name.boundingBox(), eb = await ed.boundingBox();
    expect(Math.abs(eb.y + eb.height / 2 - (nb.y + nb.height / 2))).toBeLessThan(8); // in the row of the name, not on the bar
    expect(eb.x).toBeLessThan(nb.x + 20);
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
    await page.keyboard.type('Studio');
    await page.keyboard.press('Enter');
    await expect(ed).toBeHidden();
    expect(await text(page, ids.a)).toBe('Studio');
  });

  test('40.3 risorse: si aggiungono con Invio (anche più d\'una con la virgola), si tolgono con ×; la colonna le mostra', async ({ omni, page }) => {
    const ids = await gantt(page);
    await param(page, ids.gid, 'resources', true);
    await select(page, ids.a);
    const pane = omni.pane('ganttel');
    await expect(pane.locator('[data-inspector-placeholder]')).toHaveCount(0);
    const add = page.locator('#inspector [data-field-tags="resources"] [data-tags-entry]');
    await add.fill('Anna, Luca'); await add.press('Enter');
    expect(await page.evaluate((id) => App.find(id).gantt.resources, ids.a)).toEqual(['Anna', 'Luca']);
    await expect(pane.getByRole('listitem')).toHaveCount(2);
    await expect(page.locator(`#content .gantt-res[data-gantt-res="${ids.a}"]`)).toHaveText('Anna, Luca');
    const remove = pane.getByRole('button', { name: 'Togli la risorsa Anna' });
    await remove.press('Enter');
    expect(await page.evaluate((id) => App.find(id).gantt.resources, ids.a)).toEqual(['Luca']);
    await expect(pane.getByRole('button', { name: 'Togli la risorsa Luca' })).toBeFocused();
    // the other elements are offered the resources already used
    await select(page, ids.d);
    const suggestions = pane.locator('datalist#gantt-res-list option');
    await expect(suggestions).toHaveCount(1); // the inspector updates after the selection
    await expect(suggestions.first()).toHaveAttribute('value', 'Luca');
    await add.fill('Luca'); await add.press('Enter');
    expect(await page.evaluate((id) => App.find(id).gantt.resources, ids.d)).toEqual(['Luca']);
    await page.locator('#modern-undo').click();
    await expect(pane.getByRole('listitem')).toHaveCount(0);
  });

  test('40.4 la colonna delle risorse sta fra i nomi e le barre e sposta le barre; spenta sparisce', async ({ omni, page }) => {
    const ids = await gantt(page);
    const x0 = (await omni.obj(ids.a)).x;
    await param(page, ids.gid, 'resources', true);
    expect((await omni.obj(ids.a)).x).toBe(x0 + 120);
    await expect(page.locator('#content .gantt-grid text', { hasText: 'Risorse' })).toHaveCount(1);
    await param(page, ids.gid, 'resources', false);
    expect((await omni.obj(ids.a)).x).toBe(x0);
    await expect(page.locator('#content .gantt-grid text', { hasText: 'Risorse' })).toHaveCount(0);
  });

  test('40.5 linea scura: senza data ogni 7 giorni; con la data all\'inizio di ogni mese; le scelte dipendono dall\'unità', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate((gid) => { App.selection = App.host(gid).objects.map(o => o.id); App.changed(); }, ids.gid);
    const params = page.locator('#layout-params');
    const every = params.getByRole('group', { name: 'Ogni', exact: true });
    await expect(every).toHaveCount(0);
    const show = params.locator('.irow:has([data-layout-k="majorOn"])');
    await expect(show.locator('.ilabel')).toHaveText('Mostra');
    await expect(params.locator('.field-subgroup [data-layout-k="majorOn"]')).toHaveCount(0);
    await show.getByRole('checkbox', { name: 'Linea scura' }).check();
    expect(await page.evaluate((gid) => Gantt.grid(App.host(gid)).majors, ids.gid)).toEqual([7]);
    await expect(page.locator('#content .gantt-major')).toHaveCount(1);
    const segments = every.getByRole('button');
    await expect(every).toHaveClass(/field-text-segments/);
    await expect(segments).toHaveCount(4); // day: week, month, quarter, year
    await expect(every.getByRole('button', { name: 'Settimana' })).toHaveAttribute('aria-pressed', 'true');
    const widths = await segments.evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().width));
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
    const labels = await params.locator('.irow:has([data-seg-layout-k="major"], [data-layout-k="totalUnits"], [data-layout-k="startDate"]) > .ilabel')
      .evaluateAll(rows => rows.map(label => ({ left: label.getBoundingClientRect().left, align: getComputedStyle(label).textAlign })));
    expect(labels).toHaveLength(3);
    expect(labels.every(label => label.left === labels[0].left && label.align === 'left')).toBe(true);
    await every.getByRole('button', { name: 'Settimana' }).press('ArrowRight');
    await expect(every.getByRole('button', { name: 'Mese' })).toHaveAttribute('aria-pressed', 'true');
    await expect(every.getByRole('button', { name: 'Mese' })).toBeFocused();
    await param(page, ids.gid, 'startDate', '2027-01-27');
    expect(await page.evaluate((gid) => Gantt.grid(App.host(gid)).majors, ids.gid)).toEqual([5]); // 1 February
    await param(page, ids.gid, 'unit', 'month');
    await expect(page.locator('#layout-params [data-layout-set^="major:"]')).toHaveCount(2); // month: quarter, year
  });

  test('40.6 nomi nelle barre: la colonna dei nomi resta (41.2), il nome sta nella barra (bianco sul riepilogo) o dopo il traguardo', async ({ omni, page }) => {
    const ids = await gantt(page);
    await param(page, ids.gid, 'barLabels', true);
    await expect(page.locator('#content .gantt-name')).toHaveCount(4);
    const lab = (id) => page.locator(`#content .gantt-bar-label[data-gantt-name="${id}"]`);
    await expect(lab(ids.s)).toHaveAttribute('fill', '#ffffff');
    const m = await omni.obj(ids.m), mx = +(await lab(ids.m).getAttribute('x'));
    expect(mx).toBeGreaterThan(m.x + m.w);
    const d = await omni.obj(ids.d), dx = +(await lab(ids.d).getAttribute('x'));
    expect(dx).toBeGreaterThan(d.x); expect(dx).toBeLessThan(d.x + d.w);
    // the triangle of the summary is still there
    await page.locator(`#content rect[data-gantt-twisty="${ids.s}"]`).click();
    expect(await page.evaluate((id) => App.find(id).gantt.collapsed, ids.s)).toBe(true);
  });

  test('40.7 .graffle e Converti in disegno: risorse, linea scura e nomi nelle barre (davanti alle barre)', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate(({ gid, a }) => { const h = App.host(gid); App.setGanttResources(App.find(a), ['Anna']); App.setLayoutParam(h, 'resources', true); App.setLayoutParam(h, 'majorOn', true); App.setLayoutParam(h, 'barLabels', true); }, ids);
    const r = await page.evaluate((gid) => {
      const h = App.host(gid), objs = h.layer.objects; App.convertDiagram(h);
      const mine = objs.filter(o => o.group === gid), idx = (t) => mine.map((o, i) => o.type !== 'line' && !o.gantt && o.text === t ? i : -1).filter(i => i >= 0).pop() ?? -1; // the last: the name in the bar (the column has it too)
      return { anna: idx('Anna') >= 0, label: idx('Sviluppo'), bar: mine.findIndex(o => o.gantt && o.text === 'Sviluppo'), major: mine.some(o => o.type === 'line' && o.stroke && o.stroke.color === '#7d8596') };
    }, ids.gid);
    expect(r.anna).toBe(true);
    expect(r.major).toBe(true);
    expect(r.label).toBeGreaterThan(r.bar); // drawn over its bar
  });

  test('40.8 risorse solo sui task: un nome scritto si aggiunge anche uscendo dal campo; riepilogo e traguardo non hanno la lista', async ({ omni, page }) => {
    const ids = await gantt(page);
    await param(page, ids.gid, 'resources', true);
    await select(page, ids.d);
    const add = page.locator('#inspector [data-field-tags="resources"] [data-tags-entry]');
    await add.fill('Marco'); await add.press('Enter');
    await add.fill('Giulia'); await add.blur();
    expect(await page.evaluate((id) => App.find(id).gantt.resources, ids.d)).toEqual(['Marco', 'Giulia']);
    await expect(page.locator(`#content .gantt-res[data-gantt-res="${ids.d}"]`)).toHaveText('Marco, Giulia');
    for (const id of [ids.s, ids.m]) {
      await select(page, id);
      await expect(page.locator('#inspector .gantt-res-edit')).toBeHidden();
      await page.evaluate((id) => App.setGanttResources(App.find(id), ['X']), id);
      expect(await page.evaluate((id) => App.find(id).gantt.resources, id)).toBeUndefined();
    }
  });
});
