// 61. Editor punti: ⇧, ⌘, griglia, linee guida e guide intelligenti; orientamento delle pagine (Documento e Area).
import { test, expect } from './support/omni.mjs';

const vertex = (page, i) => page.locator(`#overlay [data-handle="vx"][data-index="${i}"]`);
const points = (page, id) => page.evaluate((id) => { const o = App.find(id); return App.shapePoints(o).map(p => App.shapeToPage(o, p.x, p.y)); }, id);
/** Trascina il punto i di (dx, dy) punti del documento, col mouse vero e i tasti dati; `during` si valuta prima di lasciare. */
async function drag(page, i, dx, dy, keys = [], during = null) {
  const b = await vertex(page, i).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 });
  const r = during ? await page.evaluate(during) : null;
  await page.mouse.up(); for (const k of keys) await page.keyboard.up(k);
  return r;
}
async function edit(omni, page) {
  const a = await omni.drawShape(100, 200, 160, 100);
  await omni.clickEmpty(); await omni.clickObj(a.id); await page.locator('[data-bar-cmd="edit.pointEditor"]').click();
  return a;
}
const area = async (omni) => { await omni.page.locator('#area-caption').click(); };
/** Uguali a meno di un pixel: WebKit arrotonda la posizione del mouse. */
const near = (a, b) => expect(Math.abs(a - b), `${a} vicino a ${b}`).toBeLessThan(1.1);

test.describe('61 Punti e orientamento della pagina', () => {
  test('61.1 ⇧: il punto si sposta in linea retta da dove era', async ({ omni, page }) => {
    const a = await edit(omni, page), p0 = (await points(page, a.id))[2];
    await drag(page, 2, 63, 9, ['Shift', 'Meta']);
    let p = (await points(page, a.id))[2];
    expect(p.y).toBeCloseTo(p0.y, 1); near(p.x - p0.x, 63);
    await page.locator('#modern-undo').click();
    await drag(page, 2, 40, 46, ['Shift']); // a 45°, anche senza ⌘
    p = (await points(page, a.id))[2];
    expect(p.x - p0.x).toBeCloseTo(p.y - p0.y, 1); expect(p.x - p0.x).toBeGreaterThan(35);
  });

  test('61.2 guide intelligenti: il punto si allinea alle altre forme e agli altri punti; ⌘ le ignora', async ({ omni, page }) => {
    const b = await omni.drawShape(400, 420, 90, 60), a = await edit(omni, page);
    const p0 = (await points(page, a.id))[2], bx = (await omni.obj(b.id)).x, dx = bx - p0.x - 3;
    const lines = await drag(page, 2, dx, 57, [], () => App.smartGuides.length);
    expect(lines).toBe(1); expect((await points(page, a.id))[2].x).toBeCloseTo(bx, 1);
    expect(await page.evaluate(() => App.smartGuides)).toBeNull();
    await page.locator('#modern-undo').click();
    await drag(page, 2, dx, 57, ['Meta']);
    near((await points(page, a.id))[2].x, bx - 3);
    await page.locator('#modern-undo').click();
    await drag(page, 2, -57, 3); // la stessa altezza del punto accanto
    const q = await points(page, a.id); expect(q[2].y).toBeCloseTo(q[3].y, 1);
  });

  test('61.3 griglia e linee guida; con ⇧ l\'aggancio vale solo lungo la direzione', async ({ omni, page }) => {
    const a = await edit(omni, page), p0 = (await points(page, a.id))[2];
    await page.evaluate(() => { App.canvas().grid.snap = true; App.smartGuidesOn = false; });
    await drag(page, 2, 40, 31);
    let p = (await points(page, a.id))[2]; const off = (v) => Math.abs(v - Math.round(v / 9) * 9);
    expect(off(p.x)).toBeLessThan(0.02); expect(off(p.y)).toBeLessThan(0.02);
    await page.locator('#modern-undo').click();
    await page.evaluate((x) => { App.canvas().grid.snap = false; App.canvas().guides.push({ axis: 'v', pos: x }); App.changed(); }, p0.x + 50);
    await drag(page, 2, 46, 33);
    p = (await points(page, a.id))[2]; expect(p.x).toBeCloseTo(p0.x + 50, 1); near(p.y - p0.y, 33);
    await page.locator('#modern-undo').click();
    await drag(page, 2, 46, 4, ['Shift']);
    p = (await points(page, a.id))[2]; expect(p.x).toBeCloseTo(p0.x + 50, 1); expect(p.y).toBeCloseTo(p0.y, 1);
  });

  test('61.4 i suggerimenti della barra sono quelli dei punti', async ({ omni, page }) => {
    await edit(omni, page);
    const h = page.locator('#command-hints');
    await expect(h).toContainText('Trascinando un punto, premi:'); await expect(h).toContainText('in linea retta dal punto di partenza'); await expect(h).toContainText('ignora aggancio e guide');
  });

  test('61.5 Orientamento dell\'Area: orizzontale scambia i lati di ogni pagina, un passo di annulla', async ({ omni, page }) => {
    await area(omni); await omni.openPane('csize');
    const sel = page.locator('#inspector [data-ck="orientation"]'), size = () => page.evaluate(() => { const c = App.canvas(); return [c.width, c.height, c.orientation]; });
    await expect(sel).toHaveValue('portrait');
    await sel.selectOption('landscape'); expect(await size()).toEqual([733, 576, 'landscape']);
    await page.evaluate(() => { const c = App.canvas(); c.mode = 'fixed'; c.pagesX = c.minPagesX = 2; c.pagesY = c.minPagesY = 1; App.changed(); });
    expect(await size()).toEqual([1466, 576, 'landscape']);
    await sel.selectOption('portrait'); expect(await size()).toEqual([1152, 733, undefined]);
    await page.locator('#modern-undo').click(); expect(await size()).toEqual([1466, 576, 'landscape']);
    const back = await page.evaluate(async () => { const r = await OgClone.read(await OgClone.write(App.doc)); const c = (r.doc || r).canvases[0]; return [c.width, c.height, c.orientation]; });
    expect(back).toEqual([1466, 576, 'landscape']);
  });

  test('61.6 Orientamento del Documento: vale per le aree che lo ereditano', async ({ page }) => {
    const r = await page.evaluate(() => {
      Model.ensureInheritance(App.doc); const c2 = Model.newCanvas('Due'); App.doc.canvases.push(c2); Model.inheritAll(App.doc, c2);
      App.canvas().inherit.csize = false; Model.setOrientation(App.doc.master, 'landscape'); Model.applyMaster(App.doc); App.changed();
      return App.doc.canvases.map(c => [c.width, c.height]);
    });
    expect(r).toEqual([[576, 733], [733, 576]]);
  });

  test('61.7 .graffle: la pagina orizzontale resta tale nel giro di andata e ritorno', async ({ page }) => {
    const r = await page.evaluate(async () => {
      Model.setOrientation(App.canvas(), 'landscape'); App.changed();
      const w = await Graffle.write(App.doc), d = await Graffle.read(w.data, 'x.graffle');
      return d.doc.canvases[0].orientation;
    });
    expect(r).toBe('landscape');
  });

  test('61.8 maniglie Bézier: ⌥ separa quelle di un punto liscio e riallinea quelle di un punto ad angolo', async ({ omni, page }) => {
    const l = await omni.drawLine({ x: 100, y: 300 }, { x: 500, y: 300 });
    await page.evaluate((id) => {
      const o = App.find(id); Object.assign(o, { lineType: 'bezier', points: [{ x: 100, y: 300 }, { x: 300, y: 220 }, { x: 500, y: 300 }] });
      Model.ensureHandles(o, App.find); App.changed(); App.select([id]);
    }, l.id);
    const st = () => page.evaluate((id) => { const p = App.find(id).points[1]; return { corner: !!p.corner, ...p.h, cross: Math.abs(p.h.ix * p.h.oy - p.h.iy * p.h.ox) / (Math.hypot(p.h.ix, p.h.iy) * Math.hypot(p.h.ox, p.h.oy)) }; }, l.id);
    const pull = async (dy, keys = [], index = 1) => {
      const b = await page.locator(`#overlay .handle[data-handle="bz"][data-side="out"][data-index="${index}"]`).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      for (const k of keys) await page.keyboard.down(k);
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy, { steps: 4 });
      const hints = await page.locator('#command-hints').innerText();
      await page.mouse.up(); for (const k of keys) await page.keyboard.up(k); return hints;
    };
    await pull(40); let s = await st(); expect(s.corner).toBe(false); expect(s.cross).toBeLessThan(0.01);
    const before = s;
    expect(await pull(40, ['Alt'])).toContain('maniglie indipendenti');
    s = await st(); expect(s.corner).toBe(true); expect([s.ix, s.iy]).toEqual([before.ix, before.iy]); expect(s.cross).toBeGreaterThan(0.05);
    await pull(-30); let t = await st(); expect(t.corner, 'senza ⌥ resta ad angolo').toBe(true); expect([t.ix, t.iy]).toEqual([s.ix, s.iy]);
    const len = Math.hypot(t.ix, t.iy);
    expect(await pull(-50, ['Alt'])).toContain('maniglie riallineate');
    t = await st(); expect(t.corner).toBe(false); expect(t.cross).toBeLessThan(0.01); expect(Math.hypot(t.ix, t.iy)).toBeCloseTo(len, 3);
    await page.locator('#modern-undo').click(); expect((await st()).corner).toBe(true);
    expect(await pull(30, ['Alt'], 0), 'un\'estremità ha una maniglia sola').not.toContain('maniglie');
    expect(await page.evaluate((id) => !!App.find(id).points[0].corner, l.id)).toBe(false);
  });
});
