// Sezione 65 – Annulla e documenti di prova (2026-12-26): le anteprime dello strumento Modello e l'importazione
// Mermaid lavorano in un documento di prova; la storia dell'utente resta la sua anche quando è piena (200 passi).
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

// Una forma spostata tante volte quante servono: ogni passo di Annulla la riporta indietro di 1 pt.
const fill = (page, steps) => page.evaluate((steps) => {
  App.checkpoint(); const o = App.makeShape(60, 60, 80, 50); o.text = 'Mia'; App.addObject(o); App.changed();
  for (let i = 1; i < steps; i++) { App.checkpoint(); App.find(o.id).x += 1; App.changed(); }
  return o.id;
}, steps);
const state = (page, id) => page.evaluate((id) => ({ x: App.find(id)?.x ?? null, text: App.find(id)?.text ?? null, undo: Model.History.undo.length, objects: App.allObjects().length }), id);
const history = (page) => page.evaluate(() => JSON.stringify([Model.History.undo, Model.History.redo]));

test.describe('65 Annulla e documenti di prova', () => {
  for (const steps of [20, 200]) {
    test(`65.1 dopo le anteprime dello strumento Modello la storia (${steps} passi) è la stessa e ⌘Z torna indietro di un passo`, async ({ omni, page }) => {
      const id = await fill(page, steps), before = await state(page, id), kept = await history(page);
      expect(before.undo).toBe(steps);
      await page.locator('[data-rail-model]').click();
      await expect(page.locator('#chooser-flyout')).toBeVisible();
      await expect.poll(() => page.locator('#chooser-flyout [data-choose-item^="uml:"] svg').count()).toBeGreaterThan(2);
      await page.evaluate(() => Chooser._queue); // tutte le anteprime
      expect(await history(page)).toBe(kept);
      await omni.key('Escape'); await omni.cmd('z');
      expect(await state(page, id)).toEqual({ ...before, x: before.x - 1, undo: steps - 1 });
    });
  }

  test('65.2 importare da Mermaid un diagramma ER con la storia piena aggiunge un solo passo; ⌘Z toglie il diagramma e lascia il disegno', async ({ omni, page }) => {
    const id = await fill(page, 200), before = await state(page, id);
    await omni.openPanel('commands');
    await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
    await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
    await page.locator('.im-text').fill('erDiagram\n  CLIENTE ||--o{ ORDINE : effettua\n');
    await expect(page.locator('.im-preview img')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.im-go')).toBeEnabled({ timeout: 15_000 });
    const [last] = await page.evaluate(() => [Model.History.undo.at(-1)]);
    expect(last).toContain('"Mia"'); // l'anteprima non ha lasciato passi suoi
    await page.locator('.im-go').click();
    await expect(page.locator('.import-report')).toBeVisible();
    await page.locator('.import-report button').click();
    expect((await state(page, id)).objects).toBeGreaterThan(1);
    await omni.cmd('z');
    expect(await state(page, id)).toEqual({ ...before, undo: 199 });
    await omni.cmd('z');
    expect((await state(page, id)).x).toBe(before.x - 1);
  });
});
