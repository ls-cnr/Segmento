// Sezione 32 – Lo strumento Modello raccoglie anche i diagrammi UML (classi, attività, sequenza), con le anteprime;
// l'icona script segna i modelli disegnati da uno Script e tutte le forme Computed. Spostando un diagramma libero
// (ortogonale) le sue linee lo seguono con angoli ed etichette (2026-12-15).
import { test, expect } from './support/omni.mjs';

test.describe('32 Modello: UML e icona script', () => {
  test('32.1 Modello: prima i tre UML (senza icona script), poi i metamodelli e Vuoto (con l\'icona); Oggetto senza UML', async ({ omni, page }) => {
    await page.locator('[data-rail-model]').click();
    const items = page.locator('#chooser-flyout [data-choose-item]');
    const ids = await items.evaluateAll(bs => bs.map(b => b.dataset.chooseItem));
    expect(ids.slice(0, 3)).toEqual(['uml:class', 'uml:activity', 'uml:sequence']);
    expect(ids.at(-1)).toBe('__empty');
    const badges = await items.evaluateAll(bs => bs.map(b => !!b.querySelector('.cf-script')));
    expect(badges).toEqual(ids.map(id => !id.startsWith('uml:')));
    await expect(page.locator('#chooser-flyout [data-choose-item="uml:class"] [data-picture] svg')).toHaveCount(1, { timeout: 15000 });
    await expect(page.locator('#chooser-flyout .cf-script').first()).toHaveAttribute('title', 'Disegnato da uno script');
    await page.keyboard.press('Escape');
    await page.locator('[data-rail-object]').click();
    await expect(page.locator('#object-flyout [data-object-kind]')).toHaveCount(3);
  });

  test('32.2 un modello UML scelto in Modello si inserisce con un clic, senza Script', async ({ omni, page }) => {
    await page.locator('[data-rail-model]').click();
    await page.locator('#chooser-flyout [data-choose-item="uml:sequence"]').click();
    await omni.clickAt(200, 200);
    expect(await page.evaluate(() => { const h = App.selectedDiagram(); return h && [h.layout.type, h.layout.kind, App.isScript(h)]; })).toEqual(['swimlane', 'sequence', false]);
  });

  test('32.3 Computed: l\'icona script su tutte le voci, anche Stella e Vuoto', async ({ page }) => {
    await page.locator('[data-rail-tool="computed"]').click();
    const items = page.locator('#chooser-flyout [data-choose-item]');
    await expect(items.first()).toBeVisible();
    expect(await items.evaluateAll(bs => bs.every(b => !!b.querySelector('.cf-script')))).toBe(true);
  });

  test('32.4 spostando un diagramma ortogonale le linee lo seguono con angoli ed etichette con richiamo', async ({ omni, page }) => {
    const r = await page.evaluate(async () => {
      await Profile.load();
      const sc = Chooser.metamodels().find(m => m.id === 'statechart');
      const gid = App.createDiagram('script', { x: 60, y: 60, source: sc.source }), h = App.host(gid);
      const l = h.objects.find(o => o.type === 'line' && o.text);
      l.labelMode = 'leader'; l.labelAt = { x: 300, y: 40 }; App.changed();
      const before = { ...l.labelAt };
      App.checkpoint(); App.shiftDiagram(h, 40, 100); App.changed();
      return { before, after: App.find(l.id).labelAt };
    });
    expect(r.after).toEqual({ x: r.before.x + 40, y: r.before.y + 100 });
  });
});
