// Sezione 23 – Barra dei Comandi a tessere (icona sopra, nome sotto), larghezza fissa, «Altro» come seconda fila;
// lo strumento Penna si chiama Polilinea (2026-12-15).
import { test, expect } from './support/omni.mjs';

const width = (page) => page.evaluate(() => Math.round(document.querySelector('#command-bar').getBoundingClientRect().width));

test.describe('23 Barra a tessere e Polilinea', () => {
  test('23.1 la barra ha la stessa larghezza per una forma, più forme e un oggetto complesso', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    await omni.clickObj(a.id);
    await expect(page.locator('#command-bar')).toBeVisible();
    await expect.poll(() => width(page)).toBeGreaterThan(300);
    const w1 = await width(page);
    await omni.clickObj(b.id, { mods: ['Shift'] });
    await expect.poll(() => page.evaluate(() => CommandBar.state.layout)).toBe('multi');
    expect(await width(page)).toBe(w1);
    await page.evaluate(() => App.createDiagram('hierarchical', { x: 200, y: 420 }));
    await expect(page.locator('#layout-bar')).toBeVisible();
    expect(await width(page)).toBe(w1);
    // più forme: i comandi non stanno tutti in una riga, l'ultima tessera è «Altro»; senza menu a tendina
    await omni.clickEmpty(); await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    const tiles = page.locator('#command-row .cb-tile');
    await expect(tiles.last()).toHaveAttribute('data-bar-more', '');
    const tops = await tiles.evaluateAll(ts => [...new Set(ts.map(t => Math.round(t.getBoundingClientRect().top)))]);
    expect(tops).toHaveLength(1);
    // «Altro» apre e chiude la seconda fila; un'altra selezione la chiude
    await page.locator('[data-bar-more]').click();
    await expect(page.locator('#command-more')).toBeVisible();
    await page.locator('[data-bar-more]').click();
    await expect(page.locator('#command-more')).toBeHidden();
    await page.locator('[data-bar-more]').click();
    await omni.clickEmpty(); await omni.clickObj(a.id);
    await expect.poll(() => page.evaluate(() => CommandBar.state.layout)).toBe('shape');
    await expect(page.locator('#command-more')).toBeHidden();
  });

  test('23.2 le operazioni del layout sono tessere con icona; il nome senza il segno davanti, il titolo per intero', async ({ omni, page }) => {
    await page.evaluate(() => App.createDiagram('activity', { x: 80, y: 250 }));
    const lane = page.locator('#layout-bar [data-layout-op="lane-add"]');
    await expect(lane).toHaveClass(/cb-tile/);
    await expect(lane.locator('.cb-icon svg')).toHaveCount(1);
    await expect(lane.locator('.cb-label')).toHaveText('Corsia');
    await expect(page.locator('#layout-bar [data-layout-op="add-node"] .cb-label')).toHaveText('Attività');
  });

  test('23.3 lo strumento Penna si chiama Polilinea (Polyline), con la sua icona; nel disegno resta lo stesso', async ({ omni, page }) => {
    const pen = page.locator('[data-rail-tool="pen"]');
    await expect(pen).toContainText('Polilinea');
    await expect(pen).toHaveAttribute('title', /Polilinea \(E\)/);
    await expect(pen.locator('svg rect')).toHaveCount(4);   // i vertici
    await page.evaluate(() => I18n.setLang('en', { store: false }));
    await expect(pen).toContainText('Polyline');
    await page.evaluate(() => I18n.setLang('it', { store: false }));
    await omni.useTool('pen');
    for (const [x, y] of [[200, 200], [300, 260], [220, 320]]) await omni.clickAt(x, y);
    await omni.clickAt(200, 200);   // il primo punto la chiude
    const o = await page.evaluate(() => App.selectedObjects()[0]);
    expect(o.shape).toBe('Custom'); expect(o.closed).toBe(true);
  });
});
