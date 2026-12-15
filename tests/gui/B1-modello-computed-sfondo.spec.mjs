// Sezione 19 – Strumento Modello, scelta di Computed con anteprime, Stella, sfondo per pagina, unità tradotte (2026-12-15).
import { test, expect } from './support/omni.mjs';

const fly = (page) => page.locator('#chooser-flyout');
const items = (page) => fly(page).locator('[data-choose-item]');
// le anteprime arrivano una alla volta: si aspetta che nessuna sia più in attesa
const pictured = (page) => expect.poll(() => fly(page).locator('.cf-wait').count(), { timeout: 20000 }).toBe(0);

test.describe('19 Modello, Computed, sfondo e unità', () => {
  test('19.1 Modello è un pulsante sotto Oggetto: elenco dei metamodelli con anteprima, «Vuoto» per ultimo senza; il documento non cambia', async ({ omni, page }) => {
    const rail = await page.locator('#tool-rail .rail-tools > .rail-item').evaluateAll(b => b.map(x => x.dataset.railTool || (x.hasAttribute('data-rail-object') ? 'object' : x.hasAttribute('data-rail-model') ? 'model' : '?')));
    expect(rail.indexOf('model')).toBe(rail.indexOf('object') + 1);
    await expect(page.locator('[data-rail-model]')).toContainText('Modello');
    // Oggetto non ha più il metamodello
    await page.locator('[data-rail-object]').click();
    await expect(page.locator('#object-flyout [data-object-kind="script"]')).toHaveCount(0);
    await page.locator('[data-rail-object]').click();
    const before = await page.evaluate(() => [Model.History.undo.length, App.dirty, App.allObjects().length, document.title]);
    await page.locator('[data-rail-model]').click();
    await expect(page.locator('[data-rail-model]')).toHaveClass(/active/);
    await expect(page.locator('[data-rail-object]')).not.toHaveClass(/active/);
    await expect(items(page).locator('.cf-name')).toHaveText(['Classi UML', 'Attività', 'Sequenza', 'Gantt', 'Architettura a servizi', 'Statechart', 'Entità-relazione', 'Diagramma di Gantt', 'Goal model', 'Vuoto']);   // i modelli UML in testa (32.1)
    await pictured(page);
    for (let i = 0; i < 9; i++) await expect(items(page).nth(i).locator('.cf-picture svg')).toHaveCount(1);
    await expect(items(page).last().locator('.cf-picture')).toHaveClass(/cf-empty/);
    await expect(items(page).last().locator('.cf-picture svg')).toHaveCount(0);
    // l'anteprima è il diagramma di partenza del profilo (sample): per lo statechart, i suoi stati
    expect(await items(page).nth(5).locator('.cf-picture svg').innerHTML()).toContain('Attesa');
    expect(await page.evaluate(() => [Model.History.undo.length, App.dirty, App.allObjects().length, document.title])).toEqual(before);
    // scelta, poi un clic nel disegno
    await fly(page).locator('[data-choose-item="er"]').click();
    await expect(fly(page)).toHaveCount(0);
    await expect(page.locator('#command-choose select')).toHaveValue('er');
    await omni.clickAt(300, 200);
    await expect.poll(() => page.evaluate(() => App.selectedDiagram()?.layout?.profile?.id)).toBe('er');
    // la scelta è ricordata
    await omni.clickEmpty();
    await page.locator('[data-rail-model]').click();
    await expect(fly(page).locator('button.on')).toHaveAttribute('data-choose-item', 'er');
  });

  test('19.2 Computed: elenco degli script con anteprima grande, Stella e «Vuoto» per ultimo; solo «Vuoto» apre l\'editor', async ({ omni, page }) => {
    await page.locator('[data-rail-tool="computed"]').click();
    await expect(page.locator('[data-rail-tool="computed"]')).toHaveClass(/active/);
    const names = await items(page).locator('.cf-name').allInnerTexts();
    expect(names.slice(-2)).toEqual(['Stella', 'Vuoto']);
    expect(names).toEqual(expect.arrayContaining(['Grafico a torta', 'Grafico a barre']));
    await pictured(page);
    const n = names.length;
    for (let i = 0; i < n - 1; i++) await expect(items(page).nth(i).locator('.cf-picture svg')).toHaveCount(1);
    await expect(items(page).last().locator('.cf-picture svg')).toHaveCount(0);
    const box = await items(page).first().locator('.cf-picture').boundingBox();
    expect(box.width).toBeGreaterThan(140); expect(box.height).toBeGreaterThan(90);
    // Stella: disegna subito, senza editor
    await fly(page).locator('[data-choose-item="custom"]').click();
    await omni.clickAt(400, 300);
    await expect.poll(() => page.evaluate(() => Computed.status(App.selectedObjects()[0]).state)).toBe('ok');
    await expect(page.locator('.script-editor')).toHaveCount(0);
    expect(await page.evaluate(() => Computed.presetName(App.selectedObjects()[0]))).toBe('Stella');
    // Vuoto: l'editor si apre
    await omni.clickEmpty();
    await page.locator('[data-rail-tool="computed"]').click();
    await fly(page).locator('[data-choose-item="template"]').click();
    await omni.clickAt(700, 300);
    await expect(page.locator('.script-editor')).toHaveCount(1);
  });

  test('19.3 la Stella dagli stencil disegna subito, come le altre forme, senza aprire l\'editor', async ({ omni, page }) => {
    await omni.openPanel('stencil');
    const tile = page.locator('#stencil-browser .stencil-tile[data-name="Custom Script"]');
    await expect(tile).toContainText('Stella');
    await tile.dblclick();
    await expect.poll(() => page.evaluate(() => Computed.status(App.selectedObjects()[0]).state)).toBe('ok');
    await expect(page.locator('.script-editor')).toHaveCount(0);
  });

  test('19.4 Immagine di sfondo in un\'area fissa di più pagine: unica su tutta l\'area o ripetuta in ogni pagina', async ({ omni, page }) => {
    const src = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#9cf"/></svg>').toString('base64');
    await page.evaluate((src) => { const c = App.canvas(); c.mode = 'fixed'; c.pagesX = 2; c.pagesY = 2; c.background = { src, opacity: 1, mode: 'fit' }; App.changed(); ModernUI.selectEntity('area'); }, src);
    const images = () => page.evaluate(() => [...document.querySelectorAll('#content image')].filter(i => i.getAttribute('href').startsWith('data:image/svg')).map(i => [+i.getAttribute('x'), +i.getAttribute('y'), +i.getAttribute('width'), +i.getAttribute('height')]));
    expect(await images()).toEqual([[0, 0, 576 * 2, 733 * 2]]);
    await omni.openPane('bgimage');
    const sel = page.locator('#inspector [data-ck="background.repeat"]');
    await expect(sel.locator('option')).toHaveText(['Unica su tutta l’area', 'Ripetuta in ogni pagina']);
    await expect(sel).toHaveValue('area');
    await sel.selectOption('page');
    expect(await page.evaluate(() => App.canvas().background.repeat)).toBe('page');
    expect(await images()).toEqual([[0, 0, 576, 733], [576, 0, 576, 733], [0, 733, 576, 733], [576, 733, 576, 733]]);
    // l'esportazione SVG ripete anche lei l'immagine
    expect(await page.evaluate(() => (R => (R.canvasSVG(App.canvas(), { clean: true }).match(/<image /g) || []).length)(Render))).toBe(4);
    // ⌘Z torna all'immagine unica; un'area flessibile ne ha sempre una sola
    await omni.cmd('z');
    expect(await images()).toHaveLength(1);
    await page.evaluate(() => { const c = App.canvas(); c.background.repeat = 'page'; c.mode = 'flexible'; App.changed(); });
    expect(await images()).toHaveLength(1);
    // la scelta resta se si cambia immagine
    await page.evaluate(() => { App.canvas().mode = 'fixed'; App.changed(); });
    expect(await page.evaluate(() => App.canvas().background.repeat)).toBe('page');
  });

  test('19.5 in inglese le unità di misura dell\'area sono tradotte', async ({ omni, page }) => {
    await page.evaluate(() => I18n.setLang('en', { store: false }));
    await page.evaluate(() => ModernUI.selectEntity('area'));
    const units = page.locator('#inspector [data-ck="units"] option');
    await expect(units).toHaveText(['Points (pt)', 'Pixels (px)', 'Picas (p)', 'Inches (in)', 'Centimeters (cm)', 'Millimeters (mm)']);
    expect(await page.evaluate(() => Model.UNITS.cm.label)).toBe('Centimeters');
    await page.evaluate(() => I18n.setLang('it', { store: false }));
    await expect(units).toHaveText(['Punti (pt)', 'Pixel (px)', 'Pica (p)', 'Pollici (in)', 'Centimetri (cm)', 'Millimetri (mm)']);
  });
});
