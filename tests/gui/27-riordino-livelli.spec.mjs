// Riordino e trasferimenti dal pannello Livelli: input reali, lettura dello stato per le verifiche.
import { test, expect } from './support/omni.mjs';

async function dragRow(omni, source, target, side = 'before') {
  const a = await source.boundingBox(), b = await target.boundingBox();
  await omni.dragScreen({ x: a.x + a.width / 2, y: a.y + a.height / 2 },
    { x: b.x + b.width / 2, y: b.y + (side === 'before' ? 3 : b.height - 3) });
}
const layerRow = (page, id) => page.locator(`.layer-row[data-layer="${id}"]`);
const objRow = (page, id) => page.locator(`.obj-row[data-obj="${id}"] .row-name`);
const layers = page => page.evaluate(() => JSON.parse(JSON.stringify(App.doc.canvases.map(c => ({ id: c.id, layers: c.layers })))));

test.describe('2.14 Drag e drop nel pannello Livelli', () => {
  test('2.14.1 riordinare aree mantiene quella attiva; annulla e ripeti', async ({ omni, page }) => {
    await omni.openPanel('layers');
    const first = (await layers(page))[0].id;
    await page.locator('[data-layer-action="area"]').click();
    const active = await page.evaluate(() => App.canvas().id);
    await dragRow(omni, page.locator('.canvas-row[data-ci="0"] .row-name'), page.locator('.canvas-row[data-ci="1"]'), 'after');
    expect((await layers(page))[1].id).toBe(first);
    expect(await page.evaluate(() => App.canvas().id)).toBe(active);
    await omni.cmd('z'); expect((await layers(page))[0].id).toBe(first);
    await omni.cmd('Shift+z'); expect((await layers(page))[1].id).toBe(first);
  });
  test('2.14.2 forma trasferita tra livelli, con annulla', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 50);
    await omni.openPanel('layers');
    const source = (await layers(page))[0].layers[0].id;
    await page.locator('[data-layer-action="layer"]').click();
    const target = await page.evaluate(() => App.activeLayerId);
    await dragRow(omni, objRow(page, a.id), layerRow(page, target));
    expect((await layers(page))[0].layers.find(l => l.id === target).objects.map(o => o.id)).toContain(a.id);
    await omni.cmd('z');
    expect((await layers(page))[0].layers.find(l => l.id === source).objects.map(o => o.id)).toContain(a.id);
  });
  test('2.14.3 ordine degli elementi coerente con primo piano e sfondo', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(260, 100, 80, 50);
    await omni.openPanel('layers');
    await dragRow(omni, objRow(page, a.id), page.locator(`.obj-row[data-obj="${b.id}"]`));
    expect((await layers(page))[0].layers[0].objects.map(o => o.id)).toEqual([b.id, a.id]);
  });
  test('2.14.4 un livello passa a un’altra area senza lasciare l’origine priva di livelli', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 50);
    await omni.openPanel('layers');
    const source = (await layers(page))[0].layers[0].id;
    await page.locator('[data-layer-action="area"]').click();
    await dragRow(omni, layerRow(page, source).locator('.row-name'), page.locator('.canvas-row[data-ci="1"]'));
    const cs = await layers(page);
    expect(cs[0].layers.length).toBeGreaterThan(0);
    expect(cs[0].layers.every(l => l.id !== source)).toBe(true);
    expect(cs[1].layers.find(l => l.id === source).objects.map(o => o.id)).toContain(a.id);
  });
});
