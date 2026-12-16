// Sezione 42 – Gantt: ogni parte dello sfondo seleziona l'oggetto intero; un'area flessibile cresce con la griglia
// del Gantt (colonne e unità vuote), non solo con le barre (2026-12-16).
import { test, expect } from './support/omni.mjs';

async function gantt(page, at = { x: 40, y: 40 }) {
  return page.evaluate((at) => {
    const gid = App.createDiagram('gantt', at), h = App.host(gid);
    App.changed(); App.selection = []; App.changed();
    return { gid, a: h.objects.find(o => o.text === 'Analisi').id };
  }, at);
}
// a point of the page (pt) on the screen
const screen = (page, x, y) => page.evaluate(([x, y]) => { const m = document.querySelector('#content').getScreenCTM(); return { x: m.a * x + m.e, y: m.d * y + m.f }; }, [x, y]);
const grid = (page, gid) => page.evaluate((gid) => { const g = Gantt.grid(App.host(gid)); return { x0: g.x0, xt: g.xt, y0: g.y0, ym: g.ym, y1: g.y1, U: g.U }; }, gid);

test.describe('42 Gantt: selezione e area flessibile', () => {
  test('42.1 un clic sull\'intestazione, sulla colonna dei nomi fuori dai nomi o su una cella vuota seleziona il Gantt intero', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate((gid) => App.setLayoutParam(App.host(gid), 'dates', true), ids.gid);
    const g = await grid(page, ids.gid);
    for (const [x, y] of [[g.xt + 3 * g.U, g.y0 + 6], [g.xt - 20, g.y1 - 6], [g.xt + 9 * g.U, g.y1 - 6]]) {
      await page.evaluate(() => { App.selection = []; App.changed(); });
      const p = await screen(page, x, y);
      await page.mouse.click(p.x, p.y);
      const sel = await page.evaluate((gid) => ({ n: App.selection.length, all: App.host(gid).objects.length, focus: App.focusGroup }), ids.gid);
      expect(sel.n).toBe(sel.all);
      expect(sel.focus).toBeFalsy();
    }
  });

  test('42.2 dentro il Gantt (Modifica parti) un clic su una cella vuota esce dalle parti e seleziona il Gantt, non un elemento a caso', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate(({ gid, a }) => { App.enterFocus(gid); App.selection = [a]; App.changed(); }, ids);
    const g = await grid(page, ids.gid), p = await screen(page, g.xt + 9 * g.U, g.y1 - 6);
    await page.mouse.click(p.x, p.y);
    const sel = await page.evaluate((gid) => ({ n: App.selection.length, all: App.host(gid).objects.length, focus: App.focusGroup }), ids.gid);
    expect(sel.n).toBe(sel.all);
    expect(sel.focus).toBeFalsy();
  });

  test('42.3 un\'area flessibile cresce con le colonne e con la durata del progetto, e torna indietro', async ({ omni, page }) => {
    const ids = await gantt(page, { x: 300, y: 60 });
    const c = () => page.evaluate(() => ({ px: App.canvas().pagesX, w: App.canvas().width }));
    const start = (await c()).px;
    await page.evaluate((gid) => { const h = App.host(gid); App.setLayoutParam(h, 'resources', true); App.setLayoutParam(h, 'dates', true); App.setLayoutParam(h, 'totalUnits', 36); }, ids.gid);
    const b = await page.evaluate((gid) => Gantt.bounds(App.host(gid)), ids.gid), now = await c();
    expect(now.w).toBeGreaterThanOrEqual(b.x + b.w);
    expect(now.px).toBeGreaterThan(start);
    await page.evaluate((gid) => { const h = App.host(gid); App.setLayoutParam(h, 'resources', false); App.setLayoutParam(h, 'dates', false); App.setLayoutParam(h, 'totalUnits', 0); }, ids.gid);
    expect((await c()).px).toBe(start);
  });
});
