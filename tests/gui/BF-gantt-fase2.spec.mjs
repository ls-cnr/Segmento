// Sezione 36 – Gantt predefinito, fase 2: interazioni (spostamento a scatti di un'unità e di una riga, allungamento
// solo orizzontale, durata minima 1, riepilogo trascinato in blocco, riordino e cambio di riepilogo). docs/ANALISI_GANTT.md.
import { test, expect } from './support/omni.mjs';

// a new Gantt at (40, 40), with its parts editable: Progetto (summary) > Analisi (0+3), Sviluppo (3+5), Rilascio (◆ 8)
async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.changed(); App.enterFocus(gid);
    const C = { ...Gantt.DEFAULTS, ...h.layout };
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio'), U: C.unitWidth, R: C.rowHeight };
  });
}
const g = (page, id) => page.evaluate((id) => ({ ...App.find(id).gantt }), id);
const rows = (page, gid) => page.evaluate((gid) => Gantt.tree(App.host(gid)).rows.map(r => r.o.text), gid);
const select = (page, id) => page.evaluate((id) => { App.selection = [id]; App.changed(); }, id);
async function handle(page, omni, id, h, dx, dy = 0) {
  await select(page, id);
  const b = await page.locator(`[data-handle="${h}"][data-id="${id}"]`).boundingBox(), z = await omni.zoom();
  const p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await omni.dragScreen(p, { x: p.x + dx * z, y: p.y + dy * z });
}

test.describe('36 Gantt, fase 2: interazioni', () => {
  test('36.1 trascinato in orizzontale, un task si sposta a scatti di un\'unità: cambia l\'inizio, non la durata', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.d);
    await omni.dragObj(ids.d, 2.3 * ids.U, 0);
    expect(await g(page, ids.d)).toMatchObject({ start: 5, duration: 5 });
    const o = await omni.obj(ids.d), x0 = 40 + 160;
    expect(o.x).toBe(x0 + 5 * ids.U); // back on the grid
    // the summary follows its children
    expect(await g(page, ids.s)).toMatchObject({ start: 0, duration: 10 });
    await omni.cmd('z');
    expect((await g(page, ids.d)).start).toBe(3);
  });

  test('36.2 un task non va prima dell\'avvio; il traguardo si sposta col centro sul tick', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.a);
    await omni.dragObj(ids.a, -4 * ids.U, 0);
    expect((await g(page, ids.a)).start).toBe(0);
    await select(page, ids.m);
    await omni.dragObj(ids.m, 2 * ids.U, 0);
    expect((await g(page, ids.m)).start).toBe(10);
    const m = await omni.obj(ids.m);
    expect(m.x + m.w / 2).toBe(40 + 160 + 10 * ids.U);
  });

  test('36.3 la maniglia destra allunga la durata a scatti; mai sotto 1 unità; la sinistra sposta l\'inizio', async ({ omni, page }) => {
    const ids = await gantt(page);
    await expect(page.locator(`[data-handle="n"][data-id="${ids.d}"]`)).toHaveCount(0); // only along the time
    await handle(page, omni, ids.d, 'e', 2 * ids.U);
    expect(await g(page, ids.d)).toMatchObject({ start: 3, duration: 7 });
    await handle(page, omni, ids.d, 'e', -20 * ids.U);
    expect(await g(page, ids.d)).toMatchObject({ start: 3, duration: 1 });
    await handle(page, omni, ids.a, 'w', 1 * ids.U);
    expect(await g(page, ids.a)).toMatchObject({ start: 1, duration: 2 });
  });

  test('36.4 riepilogo e traguardo non hanno maniglie di ridimensionamento', async ({ omni, page }) => {
    const ids = await gantt(page);
    for (const id of [ids.s, ids.m]) {
      await select(page, id);
      await expect(page.locator(`[data-handle="e"][data-id="${id}"]`)).toHaveCount(0);
    }
  });

  test('36.5 trascinando il riepilogo di delta, tutto ciò che contiene trasla di delta', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.s);
    await omni.dragObj(ids.s, 3 * ids.U, 0);
    expect((await g(page, ids.a)).start).toBe(3);
    expect((await g(page, ids.d)).start).toBe(6);
    expect((await g(page, ids.m)).start).toBe(11);
    expect(await g(page, ids.s)).toMatchObject({ start: 3, duration: 8 });
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Analisi', 'Sviluppo', 'Rilascio']);
  });

  test('36.6 trascinato in verticale, un elemento cambia riga a scatti; i tempi non cambiano', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.m);
    await omni.dragObj(ids.m, 0, -1.1 * ids.R);
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Analisi', 'Rilascio', 'Sviluppo']);
    expect((await g(page, ids.m)).start).toBe(8);
    const m = await omni.obj(ids.m), d = await omni.obj(ids.d);
    expect(m.y + m.h / 2).toBeLessThan(d.y + d.h / 2);
  });

  test('36.7 portato sopra il riepilogo un task esce dal gruppo; portato sotto un riepilogo aperto ci entra', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.d);
    await omni.dragObj(ids.d, 0, -2 * ids.R);
    expect(await rows(page, ids.gid)).toEqual(['Sviluppo', 'Progetto', 'Analisi', 'Rilascio']);
    expect((await g(page, ids.d)).parent).toBeUndefined();
    expect(await g(page, ids.s)).toMatchObject({ start: 0, duration: 8 }); // the milestone at 8 still ends it
    await select(page, ids.d);
    await omni.dragObj(ids.d, 0, 1 * ids.R);
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Sviluppo', 'Analisi', 'Rilascio']);
    expect((await g(page, ids.d)).parent).toBe(ids.s);
  });

  test('36.8 le frecce spostano di un\'unità e di una riga (con il riepilogo, ciò che contiene)', async ({ omni, page }) => {
    const ids = await gantt(page);
    await select(page, ids.d);
    await omni.key('ArrowRight'); await omni.key('ArrowRight');
    expect((await g(page, ids.d)).start).toBe(5);
    await omni.key('ArrowLeft');
    expect((await g(page, ids.d)).start).toBe(4);
    await omni.key('ArrowDown');
    expect(await rows(page, ids.gid)).toEqual(['Progetto', 'Analisi', 'Rilascio', 'Sviluppo']);
    await select(page, ids.s);
    await omni.key('ArrowRight');
    expect((await g(page, ids.a)).start).toBe(1);
    expect((await g(page, ids.d)).start).toBe(5);
  });
});
