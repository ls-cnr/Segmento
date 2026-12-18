// 2.10 Magneti: le linee si agganciano ai magneti delle forme (centro compreso) e ai punti e al centro delle linee.
import { test, expect, MOD } from './support/omni.mjs';

const magnets = (page, id) => page.evaluate((id) => Model.magnetPoints(App.find(id), App.find), id);
const center = (page, id) => page.evaluate((id) => Model.magnetCenter(App.find(id), App.find), id);
const ends = (page, id) => page.evaluate((id) => { const r = Model.routePoints(App.find(id), App.find); return [r[0], r[r.length - 1]]; }, id);
const setMagnets = (page, id, v) => page.evaluate(([id, v]) => { App.find(id).magnets = v; App.changed(); }, [id, v]);
const near = (a, b, tol = 0.6) => Math.hypot(a.x - b.x, a.y - b.y) < tol;
/** Disegna una linea con lo strumento Linea tra due punti della pagina. */
async function line(omni, from, to) { await omni.useTool('line'); await omni.drag(from.x, from.y, to.x, to.y); return omni.last(); }

test.describe('2.10 Magneti', () => {
  test('2.10.1 il riquadro Magneti offre più insiemi di magneti', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    await omni.clickEmpty(); await omni.clickObj(a.id);
    await omni.addProperty('magnets');
    const pane = await omni.openPane('magnets');
    const menu = pane.locator('[aria-controls="field-choice-magnets"]');
    await menu.click();
    await expect(pane.locator('[data-field-choice]')).toHaveText(['Solo centro', 'Quattro lati', 'Quattro angoli', 'Otto punti', 'Dodici punti', 'Sedici punti', 'Vertici della sagoma', 'Vertici e metà lati', 'Fitti a sinistra e a destra', 'Fitti in alto e in basso', 'Fitti su tutti i lati']);
    await pane.locator('[data-field-choice="corners"]').click();
    expect((await omni.obj(a.id)).magnets).toBe('corners');
    await expect(menu).toHaveText('Quattro angoli');
    await omni.setField('magnets', '12', 'magnets');
    expect((await omni.obj(a.id)).magnets).toBe(12);
    expect(await magnets(page, a.id)).toHaveLength(12);
    // fitti su due lati opposti, circa ogni 10 pt (le attivazioni dei diagrammi di sequenza)
    await omni.setField('magnets', 'lr', 'magnets');
    const lr = await magnets(page, a.id), o = await omni.obj(a.id);
    expect(lr.length).toBe(2 * (Math.round(o.h / 10) - 1));
    for (const m of lr) expect(Math.abs(m.x - o.x) < .01 || Math.abs(m.x - o.x - o.w) < .01).toBe(true);
  });

  test('2.10.2 gli insiemi: lati, angoli, otto punti, vertici della sagoma, solo centro', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    const m4 = await magnets(page, a.id);
    expect(m4).toHaveLength(4);
    for (const p of [{ x: 160, y: 100 }, { x: 220, y: 140 }, { x: 160, y: 180 }, { x: 100, y: 140 }]) expect(m4.some(m => near(m, p))).toBe(true);
    await setMagnets(page, a.id, 'corners');
    const mc = await magnets(page, a.id);
    for (const p of [{ x: 100, y: 100 }, { x: 220, y: 100 }, { x: 220, y: 180 }, { x: 100, y: 180 }]) expect(mc.some(m => near(m, p))).toBe(true);
    await setMagnets(page, a.id, 8);
    expect(await magnets(page, a.id)).toHaveLength(8);
    await page.evaluate((id) => { App.find(id).shape = 'Triangle'; App.find(id).magnets = 'vertices'; App.changed(); }, a.id);
    const mv = await magnets(page, a.id);
    expect(mv).toHaveLength(3);
    expect(mv.some(m => near(m, { x: 160, y: 100 }))).toBe(true);
    await setMagnets(page, a.id, 'vertices-sides');
    expect(await magnets(page, a.id)).toHaveLength(6);
    await setMagnets(page, a.id, 0);
    expect(await magnets(page, a.id)).toHaveLength(0);
  });

  test('2.10.3 con lo strumento Linea i magneti e il centro sono visibili', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    await omni.useTool('line');
    await expect(page.locator(`#overlay .magnet[data-magnet-of="${a.id}"]:not(.magnet-center)`)).toHaveCount(4);
    await expect(page.locator(`#overlay .magnet-center[data-magnet-of="${a.id}"]`)).toHaveCount(1);
    // vicino a un magnete, quello è evidenziato
    const p = await omni.pt(219, 141); await page.mouse.move(p.x, p.y);
    await expect(page.locator(`#overlay .magnet.hot[data-magnet-of="${a.id}"]`)).toHaveCount(1);
  });

  test('2.10.4 una linea portata vicino a un magnete si aggancia lì', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 302, y: 139 });   // vicino al magnete del lato sinistro
    expect(ln.to).toBe(a.id);
    expect(ln.toMagnet).toBe(3);
    const [, e] = await ends(page, ln.id);
    expect(near(e, { x: 300, y: 140 })).toBe(true);
  });

  test('2.10.5 lontano dai magneti la linea va al centro, come prima', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 140 }, { x: 340, y: 125 });
    expect(ln.to).toBe(a.id);
    expect(ln.toMagnet ?? null).toBeNull();
    const [, e] = await ends(page, ln.id);
    expect(e.x).toBeCloseTo(300, 0);   // ritagliata sul bordo verso il centro
  });

  test('2.10.6 aggancio al centro di una forma tramite il suo magnete centrale', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 361, y: 139 });
    expect(ln.to).toBe(a.id);
    expect(ln.toMagnet ?? null).toBeNull();
  });

  test('2.10.7 aggancio a uno spigolo (angoli) e partenza da un magnete', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(350, 250, 100, 100);
    await setMagnets(page, a.id, 'corners'); await setMagnets(page, b.id, 8);
    const ln = await line(omni, { x: 219, y: 179 }, { x: 351, y: 251 });
    expect(ln.from).toBe(a.id); expect(ln.to).toBe(b.id);
    const [s, e] = await ends(page, ln.id);
    expect(near(s, { x: 220, y: 180 })).toBe(true);
    expect(near(e, { x: 350, y: 250 })).toBe(true);
  });

  test('2.10.8 il magnete segue la forma quando si sposta o ruota', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 360, y: 181 });   // magnete in basso
    expect(ln.toMagnet).toBe(2);
    await omni.key('Escape'); await omni.clickEmpty();
    await omni.dragObj(a.id, 40, -20);
    let [, e] = await ends(page, ln.id);
    expect(near(e, { x: 400, y: 160 })).toBe(true);
    await page.evaluate((id) => { App.find(id).rotation = 90; App.changed(); }, a.id);
    [, e] = await ends(page, ln.id);
    const m = (await magnets(page, a.id))[2];
    expect(near(e, m)).toBe(true);
    expect(near(e, { x: 360, y: 120 })).toBe(true);
  });

  test('2.10.9 una linea si collega al centro di un\'altra linea', async ({ omni, page }) => {
    const base = await line(omni, { x: 100, y: 100 }, { x: 400, y: 100 });
    await omni.key('Escape');
    const ln = await line(omni, { x: 250, y: 300 }, { x: 251, y: 101 });
    expect(ln.to).toBe(base.id);
    expect(ln.toMagnet ?? null).toBeNull();
    let [, e] = await ends(page, ln.id);
    expect(near(e, { x: 250, y: 100 })).toBe(true);
    // spostando la linea di base l'estremo collegato la segue
    await page.evaluate((id) => { const l = App.find(id); l.points.forEach(p => { p.y += 50; }); l.points[1].x = 500; App.changed(); }, base.id);
    [, e] = await ends(page, ln.id);
    expect(near(e, { x: 300, y: 150 })).toBe(true);
  });

  test('2.10.10 i punti di una linea sono magneti', async ({ omni, page }) => {
    const base = await line(omni, { x: 100, y: 100 }, { x: 400, y: 100 });
    await omni.key('Escape');
    const ln = await line(omni, { x: 250, y: 300 }, { x: 399, y: 102 });
    expect(ln.to).toBe(base.id);
    expect(ln.toMagnet).toBe(1);
    expect(near((await ends(page, ln.id))[1], { x: 400, y: 100 })).toBe(true);
    // e mentre si collega, la linea vicina mostra i suoi magneti
    await omni.useTool('line');
    const p = await omni.pt(180, 103); await page.mouse.move(p.x, p.y);
    await expect(page.locator(`#overlay .magnet[data-magnet-of="${base.id}"]`)).toHaveCount(3);
  });

  test('2.10.11 trascinare l\'estremo di una linea esistente su un magnete la ricollega', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 150, y: 300 });
    expect(ln.to).toBeNull();
    const h = page.locator(`#overlay .handle[data-handle="pt"][data-index="1"]`);
    const b = await h.boundingBox();
    await omni.dragScreen({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, await omni.pt(420, 141));
    const o = await omni.obj(ln.id);
    expect(o.to).toBe(a.id); expect(o.toMagnet).toBe(1);
    expect(near((await ends(page, ln.id))[1], { x: 420, y: 140 })).toBe(true);
  });

  test('2.10.12 eliminare la forma stacca la linea dove si trovava', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 302, y: 139 });
    await omni.key('Escape'); await omni.clickEmpty();
    await omni.clickObj(a.id); await omni.key('Backspace');
    const o = await omni.obj(ln.id);
    expect(o.to).toBeNull(); expect(o.toMagnet).toBeUndefined();
    expect(near(o.points[1], { x: 300, y: 140 })).toBe(true);
  });

  test('2.10.13 copia e incolla conserva il magnete; ⌘Z annulla il collegamento', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 302, y: 139 });
    await omni.key('Escape'); await omni.clickEmpty();
    await page.evaluate(([a, l]) => App.select([a, l], false, { raw: true }), [a.id, ln.id]);
    await omni.cmd('c'); await omni.cmd('v');
    const copies = await page.evaluate(() => App.selectedObjects().map(o => JSON.parse(JSON.stringify(o))));
    const cl = copies.find(o => o.type === 'line'), cs = copies.find(o => o.type !== 'line');
    expect(cl.to).toBe(cs.id); expect(cl.toMagnet).toBe(3);
    await omni.cmd('z'); await omni.cmd('z');
    expect(await omni.obj(ln.id)).toBeUndefined();
  });

  test('2.10.14 due linee collegate l\'una all\'altra non bloccano il disegno', async ({ omni, page }) => {
    const A = await line(omni, { x: 100, y: 100 }, { x: 400, y: 100 }); await omni.key('Escape');
    const B = await line(omni, { x: 250, y: 300 }, { x: 251, y: 101 }); await omni.key('Escape');
    // l'inizio di A va sul centro di B, che a sua volta termina sul centro di A
    await page.evaluate(([a, b]) => { const l = App.find(a); l.from = b; App.changed(); }, [A.id, B.id]);
    const ra = await ends(page, A.id), rb = await ends(page, B.id);
    for (const p of [...ra, ...rb]) { expect(Number.isFinite(p.x)).toBe(true); expect(Number.isFinite(p.y)).toBe(true); }
  });

  test('2.10.15 cambiando i magneti dall\'inspector la linea passa al nuovo magnete più vicino', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80);
    const ln = await line(omni, { x: 100, y: 300 }, { x: 302, y: 139 });   // lato sinistro (quattro lati)
    expect(ln.toMagnet).toBe(3);
    await omni.key('Escape'); await omni.clickEmpty(); await omni.clickObj(a.id);
    await omni.addProperty('magnets');
    await omni.setField('magnets', '16', 'magnets');
    let o = await omni.obj(ln.id), e = (await ends(page, ln.id))[1];
    expect(o.toMagnet).toBe(12);
    expect(near(e, { x: 300, y: 140 })).toBe(true);
    await omni.setField('magnets', 'corners', 'magnets');                    // nessun magnete sul lato: l'angolo più vicino
    o = await omni.obj(ln.id); e = (await ends(page, ln.id))[1];
    expect([0, 3]).toContain(o.toMagnet);
    expect(e.x).toBeCloseTo(300, 0);
    await omni.setField('magnets', '0', 'magnets');                          // solo centro
    o = await omni.obj(ln.id);
    expect(o.to).toBe(a.id); expect(o.toMagnet).toBeUndefined();
    await omni.cmd('z');
    expect([0, 3]).toContain((await omni.obj(ln.id)).toMagnet);
  });
});
