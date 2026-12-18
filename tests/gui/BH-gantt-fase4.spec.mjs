// Sezione 38 – Gantt predefinito, fase 4: collasso dei riepiloghi (triangolo e comando), dipendenze agganciate ai
// bordi del riepilogo chiuso, + Task / + Riepilogo / + Traguardo nella barra, riquadro dell'elemento nell'inspector.
import { test, expect } from './support/omni.mjs';

async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.changed(); App.enterFocus(gid);
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio') };
  });
}
const g = (page, id) => page.evaluate((id) => ({ ...App.find(id).gantt }), id);
const rows = (page, gid) => page.evaluate((gid) => Gantt.tree(App.host(gid)).rows.filter(r => !r.hidden).map(r => r.o.text), gid);
const select = (page, ids) => page.evaluate((ids) => { App.selection = ids; App.changed(); }, ids);
const op = (page, o) => page.locator(`[data-layout-op="${o}"]`);

test.describe('38 Gantt, fase 4: collasso, comandi, inspector', () => {
  test('38.1 un clic sul triangolo chiude e riapre il riepilogo; ⌘Z annulla', async ({ omni, page }) => {
    const ids = await gantt(page);
    const twisty = page.locator(`#content rect[data-gantt-twisty="${ids.s}"]`);
    await twisty.click();
    expect((await g(page, ids.s)).collapsed).toBe(true);
    expect(await rows(page, ids.gid)).toEqual(['Progetto']);
    await page.locator(`#content rect[data-gantt-twisty="${ids.s}"]`).click();
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Analisi', 'Sviluppo', 'Rilascio']);
    await omni.cmd('z');
    expect((await g(page, ids.s)).collapsed).toBe(true);
  });

  test('38.2 Chiudi/Apri nella barra, attivo solo su un riepilogo con elementi', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, [ids.a]);
    await expect(op(page, 'gantt-collapse')).toBeDisabled();
    await select(page, [ids.s]);
    await expect(op(page, 'gantt-collapse')).toBeEnabled();
    await op(page, 'gantt-collapse').click();
    expect((await g(page, ids.s)).collapsed).toBe(true);
    await expect(op(page, 'gantt-collapse')).toContainText('Apri');
  });

  test('38.3 chiuso il riepilogo, una dipendenza verso fuori parte dal suo bordo; quelle interne si nascondono', async ({ omni, page }) => {
    const ids = await gantt(page);
    const out = await page.evaluate(({ gid, d }) => {
      const h = App.host(gid); App.selection = []; App.ganttAdd('task');
      const t = App.find(App.selection[0]); t.gantt.start = 11;
      const l = App.makeLine({ x: 0, y: 0 }, { x: 1, y: 1 }, d, t.id); App.addObject(l, h); App.changed();
      return { t: t.id, l: l.id, inner: h.objects.filter(o => o.type === 'line' && o.id !== l.id).map(o => o.id) };
    }, ids);
    await select(page, [ids.s]);
    await op(page, 'gantt-collapse').click();
    const r = await page.evaluate(({ l, s, t, inner }) => {
      const L = App.find(l), S = App.find(s), T = App.find(t), E = Model.endpoints(L, App.find).pts;
      return { hidden: !!L.layoutHidden, start: E[0], sEdge: { x: S.x + S.w, y: S.y + S.h / 2 }, end: E.at(-1), tEdge: { x: T.x, y: T.y + T.h / 2 }, inner: inner.map(id => !!App.find(id).layoutHidden) };
    }, { ...out, s: ids.s });
    expect(r.hidden).toBe(false);
    expect(r.start).toEqual(r.sEdge);
    expect(r.end).toEqual(r.tEdge);
    expect(r.inner).toEqual([true, true]);
  });

  test('38.4 + Task dopo l\'elemento selezionato, nel suo riepilogo, dove finisce; selezionato', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, [ids.a]);
    await op(page, 'gantt-task').click();
    const id = await page.evaluate(() => App.selection[0]);
    expect(await g(page, id)).toMatchObject({ kind: 'task', start: 3, duration: 2, parent: ids.s });
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Analisi', 'Task', 'Sviluppo', 'Rilascio']);
  });

  test('38.5 + Riepilogo e + Traguardo; con il riepilogo selezionato l\'elemento nuovo va in fondo al gruppo; senza selezione in fondo al Gantt', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, [ids.s]);
    await op(page, 'gantt-milestone').click();
    const m2 = await page.evaluate(() => App.selection[0]);
    expect(await g(page, m2)).toMatchObject({ kind: 'milestone', parent: ids.s, start: 8 });
    expect(await page.evaluate((id) => App.find(id).shape, m2)).toBe('Diamond');
    await select(page, []);
    await op(page, 'gantt-summary').click();
    const s2 = await page.evaluate(() => App.selection[0]);
    expect((await g(page, s2)).kind).toBe('summary');
    expect((await g(page, s2)).parent).toBeUndefined();
    expect((await rows(page, ids.gid)).at(-1)).toBe('Riepilogo');
    await omni.cmd('z');
    expect((await rows(page, ids.gid)).at(-1)).toBe('Traguardo');
  });

  test('38.6 inspector: inizio, durata e avanzamento di un task; quelli del riepilogo sono ricavati e bloccati', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, [ids.d]);
    const field = (k) => page.locator(`#inspector [data-pane="ganttel"] [data-model="${k}"]`);
    await expect(field('start')).toHaveValue('4'); // start 3 in the model, unit 4 counted from 1
    const startRow = page.locator('#inspector [data-pane="ganttel"] .irow:has([data-model="start"])');
    await startRow.getByRole('button', { name: 'Aumenta valore' }).click();
    expect((await g(page, ids.d)).start).toBe(4);
    await startRow.getByRole('button', { name: 'Diminuisci valore' }).click();
    expect((await g(page, ids.d)).start).toBe(3);
    await field('progress').fill('75'); await field('progress').press('Enter');
    expect((await g(page, ids.d)).progress).toBe(75);
    await field('duration').fill('0'); await field('duration').press('Enter');
    expect((await g(page, ids.d)).duration).toBe(1);
    await select(page, [ids.s]);
    await expect(field('start')).toBeDisabled();
    await expect(startRow.getByRole('button', { name: 'Aumenta valore' })).toBeDisabled();
    await expect(page.locator('#inspector [data-gantt-el-hint]')).not.toBeEmpty();
    await select(page, [ids.m]);
    await expect(page.locator('#inspector [data-pane="ganttel"] .irow:has([data-model="duration"])')).toBeHidden();
  });
});
