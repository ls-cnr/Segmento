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
    // una riga sola: le icone delle tessere, dentro e fuori dai minipannelli, sono alla stessa altezza
    const tops = await page.locator('#command-row .cb-icon').evaluateAll(ts => [...new Set(ts.map(t => Math.round(t.getBoundingClientRect().top)))]);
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

  test('23.4 Polilinea: il doppio clic la lascia aperta; aperta è una linea con i vertici come punti, tratti dritti; ⌘Z', async ({ omni, page }) => {
    await omni.useTool('pen');
    for (const [x, y] of [[200, 200], [300, 260]]) await omni.clickAt(x, y);
    await omni.clickAt(220, 340, { clickCount: 2 });
    const o = await page.evaluate(() => { const o = App.selectedObjects()[0]; return o && { type: o.type, n: o.points.length, lineType: o.lineType, from: o.from, to: o.to }; });
    expect(o).toEqual({ type: 'line', n: 3, lineType: 'straight', from: null, to: null });
    expect(await page.evaluate(() => [!!App.pen, App.editingId || null])).toEqual([false, null]);
    // i vertici sono quelli cliccati, in ordine
    const pts = await page.evaluate(() => App.selectedObjects()[0].points);
    const p0 = await omni.pt(200, 200), p2 = await omni.pt(220, 340);
    const toPage = (q) => page.evaluate((q) => App.toPage({ clientX: q.x, clientY: q.y }), q);
    const a = await toPage(p0), c = await toPage(p2);
    expect(Math.hypot(pts[0].x - a.x, pts[0].y - a.y)).toBeLessThan(12);
    expect(Math.hypot(pts[2].x - c.x, pts[2].y - c.y)).toBeLessThan(12);
    await omni.cmd('z');
    expect(await omni.count()).toBe(0);
  });

  test('23.5 Polilinea: la barra dei Comandi spiega cosa fare, passo per passo', async ({ omni, page }) => {
    const hints = page.locator('#command-hints');
    await omni.useTool('pen');
    await expect(hints).toBeVisible();
    await expect(hints.locator('[data-hint="poly-add"]')).toContainText('primo vertice');
    await expect(hints.locator('[data-hint="poly-close"]')).toHaveCount(0);
    await omni.clickAt(200, 200);
    await expect(hints.locator('[data-hint="poly-add"]')).toContainText('un altro vertice');
    await expect(hints.locator('[data-hint="poly-cancel"]')).toContainText('annulla');
    await omni.clickAt(300, 260);
    await expect(hints.locator('[data-hint="poly-open"]')).toContainText('doppio clic');
    await expect(hints.locator('[data-hint="poly-close"]')).toHaveCount(0);   // con due vertici non si chiude ancora
    await omni.clickAt(220, 340);
    await expect(hints.locator('[data-hint="poly-close"]')).toContainText('primo vertice');
    await omni.key('Escape');
    expect(await page.evaluate(() => !!App.pen)).toBe(false);
    await expect(hints.locator('[data-hint="poly-add"]')).toContainText('primo vertice');
  });

  test('23.6 Polilinea sta subito sotto Linea, prima di Multipart', async ({ omni, page }) => {
    const ids = await page.locator('[data-rail-tool]').evaluateAll(bs => bs.map(b => b.dataset.railTool));
    expect(ids.slice(0, 5)).toEqual(['select', 'shape', 'line', 'pen', 'multipart']);
  });
});
