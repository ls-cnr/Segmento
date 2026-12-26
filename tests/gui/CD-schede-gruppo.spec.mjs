// Sezione 70 – il gruppo in modifica resta della sua scheda (2.0.1, js/documents.js)
import { test, expect } from './support/omni.mjs';

test.describe('70 Schede e gruppo in modifica', () => {
  test('70.1 cambiando scheda e tornando si è ancora dentro il gruppo; la scheda nuova non lo eredita; Esc ne esce', async ({ omni, page }) => {
    const g = await page.evaluate(() => {
      App.blankDocument(); const g = App.createDiagram('hierarchical', { x: 80, y: 80 });
      App.enterFocus(g); App.select([App.host(g).objects[0].id]); return g;
    });
    const sel = await page.evaluate(() => App.selection.slice()), first = await page.evaluate(() => Documents.activeId);
    await page.evaluate(() => Documents.newTab());
    expect(await page.evaluate(() => [App.focusGroup || null, document.body.classList.contains('group-focus')])).toEqual([null, false]);
    await omni.drawShape(100, 100, 80, 50); expect(await omni.count('all')).toBe(1);
    const second = await page.evaluate(() => Documents.activeId);
    await page.evaluate((id) => Documents.activate(id), first);
    expect(await page.evaluate(() => [App.focusGroup, App.selection])).toEqual([g, sel]);
    await expect(page.locator('body')).toHaveClass(/group-focus/);
    await page.evaluate((id) => Documents.activate(id), second);
    expect(await page.evaluate(() => App.focusGroup || null)).toBeNull(); expect(await omni.count('all')).toBe(1);
    await page.evaluate((id) => Documents.activate(id), first);
    await page.evaluate(() => App.exitFocus());
    await expect(page.locator('body')).not.toHaveClass(/group-focus/);
  });
});
