// Sezione 37 – Gantt predefinito, fase 3: dipendenze FS, SS, FF, SF con percorso ortogonale (tratto di 12 pt prima
// della prima e dopo l'ultima curva; FS a 5 segmenti quando il successore comincia prima della fine del predecessore),
// riquadro Dipendenza nell'inspector, linea nuova fra due elementi = FS. docs/ANALISI_GANTT.md.
import { test, expect } from './support/omni.mjs';

async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.changed(); App.enterFocus(gid);
    const deps = h.objects.filter(o => o.type === 'line').map(o => o.id);
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio'), ad: deps[0], dm: deps[1] };
  });
}
const line = (page, id) => page.evaluate((id) => { const l = App.find(id); return { dep: l.ganttDep, pts: l.points.map(p => ({ x: p.x, y: p.y })), head: l.head, tail: l.tail, type: l.lineType }; }, id);
const box = (page, id) => page.evaluate((id) => { const o = App.find(id); return { x: o.x, y: o.y, w: o.w, h: o.h, cy: o.y + o.h / 2 }; }, id);
const set = (page, f, ...a) => page.evaluate(([f, a]) => { new Function('App', 'args', f)(App, a); App.changed(); }, [f, a]);
const orthogonal = (pts) => pts.slice(1).every((p, i) => Math.abs(p.x - pts[i].x) < .01 || Math.abs(p.y - pts[i].y) < .01);

test.describe('37 Gantt, fase 3: dipendenze', () => {
  test('37.1 l\'esempio ha due dipendenze FS; dalla destra del predecessore alla sinistra del successore, con la punta piena', async ({ omni, page }) => {
    const ids = await gantt(page);
    const l = await line(page, ids.ad), a = await box(page, ids.a), d = await box(page, ids.d);
    expect(l).toMatchObject({ dep: 'FS', head: 'filledArrow', tail: 'none', type: 'straight' });
    expect(l.pts[0]).toEqual({ x: a.x + a.w, y: a.cy });
    expect(l.pts.at(-1)).toEqual({ x: d.x, y: d.cy });
    expect(orthogonal(l.pts)).toBe(true);
  });

  test('37.2 FS: tre segmenti se c\'è spazio, cinque (a metà fra le righe) se il successore comincia prima della fine', async ({ omni, page }) => {
    const ids = await gantt(page);
    await set(page, 'App.find(args[0]).gantt.start = 5', ids.d); // Analisi 0–3, Sviluppo da 5
    let l = await line(page, ids.ad);
    expect(l.pts.length).toBe(4);
    expect(l.pts[1].x - l.pts[0].x).toBe(12); // the stub out of A
    await set(page, 'App.find(args[0]).gantt.start = 3', ids.d); // starts exactly where A ends
    l = await line(page, ids.ad);
    const a = await box(page, ids.a), R = 28;
    expect(l.pts.length).toBe(6);
    expect(l.pts[1].x - l.pts[0].x).toBe(12);
    expect(l.pts.at(-1).x - l.pts.at(-2).x).toBe(12); // the stub into B
    expect(l.pts[2].y).toBe(a.cy + R / 2); // halfway between the two rows
    expect(orthogonal(l.pts)).toBe(true);
  });

  test('37.3 SS a «C» a sinistra, FF a «C» rovesciata a destra, SF dalla sinistra di A alla destra di B', async ({ omni, page }) => {
    const ids = await gantt(page);
    const a = await box(page, ids.a), d = await box(page, ids.d), m = await box(page, ids.m);
    await set(page, 'App.find(args[0]).ganttDep = "SS"', ids.ad);
    let l = await line(page, ids.ad);
    expect([l.pts[0].x, l.pts.at(-1).x, l.pts.length]).toEqual([a.x, d.x, 4]);
    expect(l.pts[1].x).toBe(Math.min(a.x, d.x) - 12);
    await set(page, 'App.find(args[0]).ganttDep = "FF"', ids.dm);
    l = await line(page, ids.dm);
    expect([l.pts[0].x, l.pts.at(-1).x]).toEqual([d.x + d.w, m.x + m.w]);
    expect(l.pts[1].x).toBe(Math.max(d.x + d.w, m.x + m.w) + 12);
    await set(page, 'App.find(args[0]).ganttDep = "SF"', ids.dm);
    l = await line(page, ids.dm);
    expect([l.pts[0].x, l.pts.at(-1).x]).toEqual([d.x, m.x + m.w]);
    expect(orthogonal(l.pts)).toBe(true);
  });

  test('37.4 il percorso segue gli elementi quando si spostano', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate((id) => { App.selection = [id]; App.changed(); }, ids.d);
    await omni.key('ArrowRight'); await omni.key('ArrowRight');
    const l = await line(page, ids.ad), d = await box(page, ids.d);
    expect(l.pts.at(-1)).toEqual({ x: d.x, y: d.cy });
    expect(l.pts.length).toBe(4);
  });

  test('37.5 riquadro Dipendenza: FS, SS, FF, SF; il clic cambia il tipo e si annulla con ⌘Z', async ({ omni, page }) => {
    const ids = await gantt(page);
    await page.evaluate((id) => { App.selection = [id]; App.changed(); }, ids.ad);
    const kind = page.locator('#inspector [aria-controls="field-choice-gantt-dep"]');  // menu con l'anteprima (select/preview)
    await expect(kind).toContainText('Fine → inizio');
    await kind.click();
    await expect(page.locator('[id="field-choice-gantt-dep"] [data-field-choice]')).toHaveCount(4);
    await page.locator('[id="field-choice-gantt-dep"] [data-field-choice="FF"]').click();
    expect((await line(page, ids.ad)).dep).toBe('FF');
    await expect(page.locator('#inspector [data-gantt-dep-hint]')).toContainText('Fine → fine');
    await omni.cmd('z');
    expect((await line(page, ids.ad)).dep).toBe('FS');
  });

  test('37.6 una linea disegnata fra due elementi diventa una dipendenza FS', async ({ omni, page }) => {
    const ids = await gantt(page);
    const l = await omni.drawLine(ids.a, ids.m);
    const r = await line(page, l.id), a = await box(page, ids.a), m = await box(page, ids.m);
    expect(r.dep).toBe('FS');
    expect(r.pts[0]).toEqual({ x: a.x + a.w, y: a.cy });
    expect(r.pts.at(-1)).toEqual({ x: m.x, y: m.cy }); // the left vertex of the diamond
  });

  test('37.7 il tipo resta salvando e riaprendo; un riepilogo chiuso nasconde le dipendenze dei figli', async ({ omni, page }) => {
    const ids = await gantt(page);
    await set(page, 'App.find(args[0]).ganttDep = "SF"', ids.dm);
    await omni.reopen();
    expect((await line(page, ids.dm)).dep).toBe('SF');
    await set(page, 'App.find(args[0]).gantt.collapsed = true', ids.s);
    expect(await page.evaluate((id) => !!App.find(id).layoutHidden, ids.ad)).toBe(true);
  });
});
