// 57 Barra dei Comandi a minipannelli: comandi collegati sotto un titolo (Seleziona, Porta, Combina, Allinea, Distribuisci,
// Rendi uguale), mai divisi fra la riga e «Altro»; Blocca/Sblocca e Raggruppa/Separa uno alla volta; Duplica (con le copie
// in griglia) penultimo, Elimina ultimo.
import { test, expect } from './support/omni.mjs';

const state = (page) => page.evaluate(() => { CommandBar.render(); return CommandBar.state; });
const panel = (page, id) => page.locator(`#command-bar [data-cb-panel="${id}"]`);

test.describe('57 Barra dei Comandi a minipannelli', () => {
  test('57.1 più forme: Combina, Porta, Allinea, Distribuisci, Rendi uguale sono pannelli interi, mai divisi', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    const st = await state(page);
    expect(st.panels).toEqual(expect.arrayContaining(['combine', 'order', 'align', 'spread', 'make', 'style']));
    const members = {
      combine: ['shape.union', 'shape.intersection', 'shape.difference'],
      order: ['arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack'],
      align: ['arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges', 'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges'],
      spread: ['arrange.distributeVertically', 'arrange.distributeHorizontally'],
      make: ['arrange.makeSameWidth', 'arrange.makeSameHeight'],
    };
    for (const [id, ms] of Object.entries(members)) {
      const n = ms.filter(m => st.shown.includes(m)).length;
      expect([0, ms.length], `${id}: tutto in vista o tutto in «Altro»`).toContain(n);
      // nel pannello, nell'ordine del pannello
      await expect(panel(page, id).locator('[data-bar-cmd]')).toHaveCount(ms.length);
      expect(await panel(page, id).locator('[data-bar-cmd]').evaluateAll(bs => bs.map(b => b.dataset.barCmd))).toEqual(ms);
    }
    await expect(panel(page, 'combine').locator('.cb-panel-title')).toHaveText('Combina');
    await expect(panel(page, 'spread').locator('.cb-label')).toHaveText(['In colonna', 'In riga']);
    await expect(panel(page, 'make').locator('.cb-label')).toHaveText(['Larghezza', 'Altezza']);
    // un comando del pannello in «Altro» funziona
    await page.locator('[data-bar-more]').click();
    await panel(page, 'align').locator('[data-bar-cmd="arrange.topEdges"]').click();
    const os = await omni.objects();
    expect(os.find(o => o.id === b.id).y).toBeCloseTo(os.find(o => o.id === a.id).y, 0);
  });

  test('57.2 una forma: Seleziona (Simili, Collegati), Ordine nel livello (Davanti, Avanti, Indietro, Dietro), Stile (Copia, Incolla)', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    await state(page);
    await expect(panel(page, 'select').locator('.cb-panel-title')).toHaveText('Seleziona');
    await expect(panel(page, 'select').locator('.cb-label')).toHaveText(['Simili', 'Collegati']);
    await expect(panel(page, 'order').locator('.cb-panel-title')).toHaveText('Ordine nel livello');
    await expect(panel(page, 'order').locator('.cb-label')).toHaveText(['Davanti', 'Avanti', 'Indietro', 'Dietro']);
    await expect(panel(page, 'style').locator('.cb-panel-title')).toHaveText('Stile');
    await expect(panel(page, 'style').locator('.cb-label')).toHaveText(['Copia', 'Incolla']);
    // il nome intero resta nel suggerimento
    await expect(panel(page, 'order').locator('[data-bar-cmd="arrange.bringForward"]')).toHaveAttribute('title', /Porta avanti/);
  });

  test('57.3 Blocca e Sblocca, Raggruppa e Separa: uno solo alla volta, quello che può agire', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    await omni.clickObj(a.id);
    let st = await state(page), all = [...st.shown, ...st.more];
    expect(all).toContain('arrange.lock'); expect(all).not.toContain('arrange.unlock');
    await omni.barRun('arrange.lock');
    st = await state(page); all = [...st.shown, ...st.more];
    expect(all).toContain('arrange.unlock'); expect(all).not.toContain('arrange.lock');
    await omni.barRun('arrange.unlock');
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    st = await state(page); all = [...st.shown, ...st.more];
    expect(all).toContain('arrange.group'); expect(all).not.toContain('arrange.ungroup');
  });

  test('57.4 in fondo Duplica, Blocca, Elimina; Duplica apre le copie in griglia (un passo di annulla)', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    const st = await state(page);
    expect(st.shown.slice(-3)).toEqual(['edit.duplicateGrid', 'arrange.lock', 'edit.delete']);
    const n0 = (await omni.objects()).length;
    await page.locator('[data-bar-cmd="edit.duplicateGrid"]').click();
    await expect(page.locator('#grid-copy')).toBeVisible();
    await expect(page.locator('#command-bar #grid-copy')).toBeVisible();   // dentro la barra, sotto i comandi
    expect((await omni.objects()).length).toBe(n0 + 1);
    // tre colonne: due copie accanto all'originale
    const cols = page.locator('#grid-copy [data-grid="cols"]');
    await cols.fill('3');
    await page.locator('#grid-copy [data-grid-ok]').click();
    expect((await omni.objects()).length).toBe(n0 + 2);
    await omni.cmd('z');
    expect((await omni.objects()).length).toBe(n0 + 1);
    await omni.cmd('z');
    expect((await omni.objects()).length).toBe(n0);
    // Annulla: resta la sola copia
    await omni.clickObj(a.id);
    await page.locator('[data-bar-cmd="edit.duplicateGrid"]').click();
    await page.locator('#grid-copy [data-grid-cancel]').click();
    expect((await omni.objects()).length).toBe(n0 + 1);
  });
});
