// 2.11 Operazioni con le forme (sezione del riquadro Gruppo): Unione, Intersezione, Sottrai; forma combinata ripristinabile.
import { test, expect, MOD } from './support/omni.mjs';

const OPS = { Unione: 'shape.union', Intersezione: 'shape.intersection', Sottrai: 'shape.difference' };   // nella barra dei Comandi (U3)
const can = async (omni, name) => (await omni.barState(OPS[name])).enabled;
/** Oggetto sotto un punto della pagina (id) o null. */
async function hit(omni, x, y) {
  const p = await omni.pt(x, y);
  return omni.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#content .obj')?.dataset.id || null, [p.x, p.y]);
}
async function circle(omni, page, x, y, d) {
  const o = await omni.drawShape(x, y, d, d);
  await page.evaluate((id) => { App.find(id).shape = 'Circle'; App.changed(); }, o.id);
  return o;
}
async function selectAll(omni, page, ids) {
  await page.evaluate((ids) => App.select(ids, false, { raw: true }), ids);
  await page.evaluate(() => CommandBar.render());
}
// il perché di un'operazione disattivata: nel suggerimento del suo pulsante (il riquadro Gruppo è uscito dalla selezione multipla)
const why = (omni, name) => omni.barCmd(OPS[name]).getAttribute('title');

test.describe('2.11 Operazioni con le forme', () => {
  test('2.11.1 le operazioni con le forme sono nella barra dei Comandi, non nell\'inspector', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    expect(await omni.panes()).not.toContain('group');
    for (const n of ['Unione', 'Intersezione', 'Sottrai']) expect(await can(omni, n)).toBe(true);
  });

  test('2.11.2 forme che non si toccano: operazioni disabilitate', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 80, 60), b = await omni.drawShape(300, 300, 80, 60);
    await selectAll(omni, page, [a.id, b.id]);
    for (const n of ['Unione', 'Intersezione', 'Sottrai']) expect(await can(omni, n)).toBe(false);
    expect(await why(omni, 'Unione')).toContain('non si toccano');
  });

  test('2.11.3 con linee o testi nella selezione le operazioni non sono disponibili', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await omni.drawShape(150, 150, 120, 100);
    const t = await omni.addText(400, 420, 'Testo'); await omni.key('Escape');
    await selectAll(omni, page, [a.id, b.id, t.id]);
    expect(await can(omni, 'Unione')).toBe(false);
  });

  test('2.11.4 Unione: un\'unica forma con il contorno complessivo e lo stile della forma più indietro', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await page.evaluate((id) => { const o = App.find(id); o.fill = { ...o.fill, type: 'solid', color: '#ff0000' }; o.shadow = { type: 'drop', color: '#000000', opacity: .3, blur: 4, distance: 3, angle: 225, spread: 0 }; App.changed(); }, a.id);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    const objs = await omni.objects();
    expect(objs).toHaveLength(1);
    const u = objs[0];
    expect(u.shape).toBe('Compound');
    expect(u.fill.color).toBe('#ff0000');
    expect(u.shadow.type).toBe('drop');
    expect([Math.round(u.x), Math.round(u.y), Math.round(u.w), Math.round(u.h)]).toEqual([100, 100, 180, 150]);
    expect(await hit(omni, 110, 110)).toBe(u.id);      // solo quadrato
    expect(await hit(omni, 260, 220)).toBe(u.id);      // solo cerchio
    expect(await hit(omni, 200, 180)).toBe(u.id);      // area comune
    expect(await hit(omni, 270, 110)).toBeNull();      // fuori da entrambe
    expect(await omni.svg(u.id).locator('path.hit').getAttribute('d')).not.toMatch(/M.*M/); // un solo contorno, niente bordi interni
  });

  test('2.11.5 l\'inspector dice che è una forma combinata e permette di ripristinare', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    await expect(omni.heading()).toContainText('Forma combinata');
    await expect(omni.heading()).toContainText('Unione di 2 forme');
    expect((await omni.panes())[0]).toBe('compound');
    await omni.openPane('compound');
    await omni.barRun('shape.restore');
    const objs = await omni.objects();
    expect(objs.map(o => o.id).sort()).toEqual([a.id, b.id].sort());
    expect(await omni.obj(b.id)).toMatchObject({ shape: 'Circle', x: 180, y: 150, w: 100, h: 100 });
    expect((await omni.selection()).sort()).toEqual([a.id, b.id].sort());
  });

  test('2.11.6 Intersezione: resta solo l\'area comune', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Intersezione']);
    const [o] = await omni.objects();
    expect(o.shape).toBe('Compound');
    expect(await hit(omni, 205, 185)).toBe(o.id);
    expect(await hit(omni, 110, 110)).toBeNull();
    expect(await hit(omni, 260, 220)).toBeNull();
    expect(Math.round(o.x)).toBe(180); expect(Math.round(o.y)).toBe(151);   // il cerchio entra nel quadrato a x=220, y≈151
  });

  test('2.11.7 Sottrai: la forma davanti morde quella dietro', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Sottrai']);
    const [o] = await omni.objects();
    expect(await hit(omni, 110, 110)).toBe(o.id);
    expect(await hit(omni, 205, 185)).toBeNull();      // morso
    expect(await hit(omni, 260, 220)).toBeNull();      // la forma davanti scompare
    expect(Math.round(o.w)).toBe(120);
  });

  test('2.11.8 Sottrai con la forma davanti tutta dentro: un buco', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 200, 160), b = await circle(omni, page, 160, 140, 80);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Sottrai']);
    const [o] = await omni.objects();
    expect(await hit(omni, 200, 180)).toBeNull();      // il buco
    expect(await hit(omni, 110, 110)).toBe(o.id);
    expect(await hit(omni, 290, 250)).toBe(o.id);
    expect(o.polygons[0]).toHaveLength(2);             // contorno esterno + buco
  });

  test('2.11.9 forme che condividono un lato: Unione sì, Intersezione no', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 80), b = await omni.drawShape(200, 100, 100, 80);
    await selectAll(omni, page, [a.id, b.id]);
    expect(await can(omni, 'Intersezione')).toBe(false);
    await omni.barRun(OPS['Unione']);
    const [o] = await omni.objects();
    expect([Math.round(o.x), Math.round(o.w), Math.round(o.h)]).toEqual([100, 200, 80]);
    expect(o.polygons).toHaveLength(1);
  });

  test('2.11.10 tre forme, una lontana: operazioni disabilitate', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 80), b = await omni.drawShape(150, 130, 100, 80), c = await omni.drawShape(400, 400, 60, 60);
    await selectAll(omni, page, [a.id, b.id, c.id]);
    expect(await can(omni, 'Unione')).toBe(false);
    await selectAll(omni, page, [a.id, b.id]);
    expect(await can(omni, 'Unione')).toBe(true);
  });

  test('2.11.11 ⌘Z annulla l\'operazione', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    await omni.cmd('z');
    expect((await omni.objects()).map(o => o.id).sort()).toEqual([a.id, b.id].sort());
  });

  test('2.11.12 ripristino dopo aver spostato e ridimensionato la forma combinata', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 100), b = await omni.drawShape(150, 150, 100, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    const [u] = await omni.objects();
    await page.evaluate((id) => { const o = App.find(id); o.x += 50; o.w *= 2; App.changed(); }, u.id);
    await page.evaluate(() => App.restoreShapes());
    expect(await omni.obj(a.id)).toMatchObject({ x: 150, y: 100, w: 200, h: 100 });
    expect(await omni.obj(b.id)).toMatchObject({ x: 250, y: 150, w: 200, h: 100 });
  });

  test('2.11.13 una linea collegata passa alla forma combinata e torna all\'originale', async ({ omni, page }) => {
    const a = await omni.drawShape(300, 100, 120, 80), b = await omni.drawShape(360, 140, 120, 80);
    await omni.useTool('line'); await omni.drag(100, 300, 302, 139);
    const ln = await omni.last();
    expect(ln.to).toBe(a.id); expect(ln.toMagnet).toBe(3);
    await omni.key('Escape');
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    const u = (await omni.objects()).find(o => o.shape === 'Compound');
    expect((await omni.obj(ln.id)).to).toBe(u.id);
    await page.evaluate(() => App.restoreShapes());
    const l = await omni.obj(ln.id);
    expect(l.to).toBe(a.id); expect(l.toMagnet).toBe(3);
  });

  test('2.11.14 la forma combinata si salva, si riapre e si copia', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Sottrai']);
    expect(await omni.reopen('combinata.oc')).toBe(true);
    const [o] = await omni.objects();
    expect(o.shape).toBe('Compound'); expect(o.combined.op).toBe('difference');
    await page.evaluate((id) => App.select([id], false, { raw: true }), o.id);
    await omni.cmd('c'); await omni.cmd('v');
    const copy = (await omni.selection())[0];
    await page.evaluate(() => App.restoreShapes());
    await page.evaluate((id) => { App.select([id], false, { raw: true }); App.restoreShapes(); }, o.id);
    const ids = (await omni.objects()).map(x => x.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size, 'nessun id doppio').toBe(4);
    expect(copy).toBeTruthy();
  });

  test('2.11.15 la forma combinata ha l\'Editor punti; l\'inspector ha le sezioni di una forma, Testo compreso', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    await expect(page.locator('[data-bar-cmd="edit.pointEditor"]')).toBeVisible();
    // dopo il refactoring: come le altre forme (prima mancavano Testo, Ombra, Magneti…)
    expect(await omni.panes()).toEqual(expect.arrayContaining(['compound', 'geometry', 'fill', 'stroke', 'connections']));
    await expect(page.locator('[data-add-property="text-group"]')).toBeVisible();
    await page.locator('[data-add-property="text-group"]').click();
    expect(await omni.panes()).toEqual(expect.arrayContaining(['text', 'textPosition']));
  });

  test('2.11.16 in Livelli la forma combinata mostra le forme originali sotto di sé', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 100), b = await circle(omni, page, 180, 150, 100);
    const c = await omni.drawShape(400, 400, 60, 60);
    await selectAll(omni, page, [a.id, b.id]);
    await omni.barRun(OPS['Unione']);
    const [u] = (await omni.objects()).filter(o => o.shape === 'Compound');
    await omni.clickEmpty();
    await omni.openPanel('layers');
    const row = page.locator(`#sb-body .obj-row[data-obj="${u.id}"]`), parts = page.locator(`#sb-body .part-row[data-part-of="${u.id}"]`);
    await expect(row).toContainText('Forma combinata');
    await expect(row.locator('.row-count')).toHaveText('2');
    await expect(parts).toHaveCount(2);
    await expect(parts.nth(0)).toContainText('Ellisse');   // in alto la forma più avanti, come nel livello
    await expect(parts.nth(1)).toContainText('Rettangolo');
    const indent = (loc) => loc.locator(':scope > .indent').count();
    expect(await indent(parts.nth(0))).toBe(await indent(row) + 1);
    expect(await indent(row)).toBe(await indent(page.locator(`#sb-body .obj-row[data-obj="${c.id}"]`)));
    // le forme originali non sono oggetti: un clic seleziona la forma combinata
    await parts.nth(1).click();
    expect(await omni.selection()).toEqual([u.id]);
    await expect(omni.heading()).toContainText('Forma combinata');
    // si comprime e si riapre come un gruppo
    await row.locator('[data-toggle-group]').click();
    await expect(parts).toHaveCount(0);
    await row.locator('[data-toggle-group]').click();
    await expect(parts).toHaveCount(2);
    // ripristinate le forme, la gerarchia sparisce
    await page.evaluate(() => App.restoreShapes());
    await expect(page.locator('#sb-body .part-row')).toHaveCount(0);
    await expect(page.locator(`#sb-body .obj-row[data-obj="${a.id}"]`)).toBeVisible();
  });
});
