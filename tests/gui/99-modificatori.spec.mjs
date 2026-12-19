// Sezione 16 – Grammatica dei modificatori (docs/ANALISI_REFACTORING.md §8.2 e §10, fase U4):
// ⇧ vincola, ⌥ variante, ⌘ (Ctrl fuori dal Mac) ignora le regole, ⇧⌥ speciale.
import { test, expect } from './support/omni.mjs';

async function tree(page) {
  return page.evaluate(() => {
    const ids = {};
    ['A', 'B', 'C', 'D'].forEach((n, i) => { const o = App.makeShape(60 + i * 140, 60 + (i % 2) * 120, 100, 50); o.text = n; App.addObject(o); ids[n] = o.id; });
    for (const [a, b] of [['A', 'B'], ['A', 'C'], ['B', 'D']]) { const A = App.find(ids[a]), B = App.find(ids[b]); App.addObject(App.makeLine(Model.center(A), Model.center(B), A.id, B.id)); }
    App.changed(); App.diagramFrom(null, 'hierarchical'); App.focusGroup = App.diagramHosts()[0].id; App.select([]);
    return ids;
  });
}
const parentOf = (page, id) => page.evaluate((id) => App.allObjects().find(o => o.type === 'line' && o.to === id)?.from || null, id);
const word = (page, text) => page.locator('#overlay text').filter({ hasText: text });

test.describe('16 Grammatica dei modificatori', () => {
  test('16.1 nel layout, ⌘ mentre si trascina un nodo su un altro: niente «diventa figlio», nessun cambio di genitore', async ({ omni, page }) => {
    const ids = await tree(page);
    const d = await omni.center(ids.D), c = await omni.center(ids.C);
    await page.mouse.move(d.x, d.y); await page.mouse.down();
    await page.keyboard.down('Meta');
    await page.mouse.move(c.x, c.y, { steps: 8 });
    await expect(word(page, 'diventa figlio')).toHaveCount(0);
    await page.mouse.up(); await page.keyboard.up('Meta');
    expect(await parentOf(page, ids.D)).toBe(ids.B);
    // senza ⌘ la stessa mossa lo rende figlio di C
    await page.mouse.move(d.x, d.y); await page.mouse.down();
    await page.mouse.move(c.x, c.y, { steps: 8 });
    await expect(word(page, 'diventa figlio')).toHaveCount(1);
    await page.mouse.up();
    expect(await parentOf(page, ids.D)).toBe(ids.C);
  });

  test('16.2 una forma libera trascinata con ⌘ su un nodo resta libera', async ({ omni, page }) => {
    const ids = await tree(page);
    await page.evaluate(() => { App.focusGroup = null; App.select([]); });
    const free = await page.evaluate(() => { const o = App.makeShape(700, 300, 100, 50); o.text = 'R'; App.addObject(o); App.changed(); return o.id; });
    const r = await omni.center(free), dn = await omni.center(ids.D);
    await page.mouse.move(r.x, r.y); await page.mouse.down();
    await page.keyboard.down('Meta');
    await page.mouse.move(dn.x + 30, dn.y + 30, { steps: 8 });
    await expect(word(page, 'diventa figlio')).toHaveCount(0);
    await page.mouse.up(); await page.keyboard.up('Meta');
    expect(await page.evaluate((id) => App.find(id).group || null, free)).toBeNull();
    expect(await parentOf(page, free)).toBeNull();
  });

  test('16.3 ⌘-clic aggiunge e toglie dalla selezione; su Mac Ctrl non ignora più l\'aggancio (resta al menu contestuale)', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(240, 60, 80, 40);
    await omni.clickEmpty(); await omni.clickObj(a.id);
    await omni.clickObj(b.id, { mods: ['Meta'] });
    expect((await omni.selection()).sort()).toEqual([a.id, b.id].sort());
    await omni.clickObj(a.id, { mods: ['Meta'] });
    expect(await omni.selection()).toEqual([b.id]);
    const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''));
    const I = await page.evaluate(() => [Interact.intents({ metaKey: true }).free, Interact.intents({ ctrlKey: true }).free]);
    expect(I).toEqual(mac ? [true, false] : [false, true]);
  });

  test('16.4 i suggerimenti, sempre (durante il trascinamento quelli del trascinamento): linea (⌘ al bordo, ⇧⌥ retta fino al bordo), forma, nodo', async ({ omni, page }) => {
    const hints = page.locator('#command-hints');
    const keyOf = (text) => hints.locator('.cb-hint', { hasText: text }).locator('kbd');
    const mid = async (from, to, fn) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 6 }); try { await fn(); } finally { await page.mouse.up(); } };
    await omni.useTool('line');
    await mid(await omni.pt(100, 500), await omni.pt(260, 540), async () => {
      await expect(hints).toContainText('fino al bordo, senza collegare');
      await expect(hints).toContainText('retta fino al bordo incrociato');
      await expect(keyOf('fino al bordo, senza collegare')).toHaveText('⌘');
    });
    const a = await omni.drawShape(60, 60, 80, 40);
    await omni.clickEmpty(); await omni.clickObj(a.id);
    await expect(hints.locator('.cb-lead')).toHaveText('Trascinando la selezione, premi:');   // sempre visibili (2026-12-19)
    await mid(await omni.center(a.id), await omni.pt(200, 140), async () => {
      await expect(hints).toContainText('duplica');
      await expect(hints).toContainText('ignora aggancio e guide');   // «diventa figlio» lo dice solo il trascinamento nei layout
      await expect(hints).not.toContainText('diventa figlio');
      await expect(keyOf('duplica')).toHaveText('⌥');
    });
    await omni.clickEmpty();
    const ids = await tree(page);
    await omni.clickObj(ids.D);
    await mid(await omni.center(ids.D), await omni.center(ids.C), async () => {
      await expect(hints).toContainText('diventa fratello invece di figlio');
      await expect(hints).toContainText('non cambia genitore');
      await expect(keyOf('non cambia genitore')).toHaveText('⌘');
    });
  });
});
