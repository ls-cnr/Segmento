// 5. Stili: palette di colori (unica o per riempimento/tratto/testo), font e sagome preferite,
// mostrati dall'inspector; salvataggio e caricamento da file.
import { test, expect } from './support/omni.mjs';

const panel = (page) => page.locator('#style-panel');
const kit = (page) => page.evaluate(() => JSON.parse(JSON.stringify(StyleKit.kit)));
const swatchColors = (omni, path) => omni.page.locator(`#inspector .ins-scroll .swatches[data-swatch="${path}"] i`).evaluateAll(is => is.map(i => i.dataset.c));
async function openStyles(omni) { await omni.openPanel('styles'); await expect(panel(omni.page)).toBeVisible(); }
async function removeColor(page, role, color) {
  const chip = page.locator(`#style-panel [data-sk-role="${role}"] .sk-color`, { has: page.locator(`[data-sk-remove-color="${color}"]`) });
  await chip.hover(); await chip.locator('button').click();
}
async function textBox(omni) { const t = await omni.addText(300, 300, 'Titolo'); await omni.key('Escape'); await omni.clickObj(t.id); return t; }

test.describe('5 Stili', () => {
  test('5.1 il pulsante Stili sta tra Stencil e Comandi e apre il pannello', async ({ omni, page }) => {
    expect(await page.locator('[data-rail-panel]').evaluateAll(bs => bs.map(b => b.dataset.railPanel))).toEqual(['layers', 'stencil', 'styles', 'commands']);
    await openStyles(omni);
    await expect(page.locator('#modern-panel-head strong')).toHaveText('Stili');
    for (const s of ['colors', 'fonts', 'shapes']) await expect(panel(page).locator(`[data-sk-section="${s}"]`)).toBeVisible();
    await omni.openPanel('commands');
    await expect(panel(page)).toBeHidden();
  });

  test('5.2 un solo set: togliere e aggiungere colori cambia riempimento, tratto e testo', async ({ omni, page }) => {
    const s = await omni.drawShape(100, 100, 80, 50);
    await openStyles(omni);
    await removeColor(page, 'shared', '#ff3b30');
    await panel(page).locator('input[data-sk-add-color="shared"]').fill('#123456');
    await omni.clickObj(s.id);
    await omni.openPane('fill'); await omni.openPane('stroke');
    for (const path of ['fill.color', 'stroke.color']) {
      const cs = await swatchColors(omni, path);
      expect(cs, path).not.toContain('#ff3b30'); expect(cs, path).toContain('#123456');
    }
    await omni.pane('fill').locator('.swatches[data-swatch="fill.color"] i[data-c="#123456"]').click();
    expect((await omni.obj(s.id)).fill.color).toBe('#123456');
  });

  test('5.3 tre set: un colore aggiunto ai testi compare solo nel testo', async ({ omni, page }) => {
    await openStyles(omni);
    await panel(page).locator('[data-sk-mode="separate"]').click();
    await expect(panel(page).locator('[data-sk-role]')).toHaveCount(3);
    await panel(page).locator('input[data-sk-add-color="text"]').fill('#a01060');
    expect((await kit(page)).colors).toMatchObject({ mode: 'separate' });
    const t = await textBox(omni);
    await omni.openPane('font');
    expect(await swatchColors(omni, 'font.color')).toContain('#a01060');
    await omni.pane('font').locator('.swatches[data-swatch="font.color"] i[data-c="#a01060"]').click();
    expect((await omni.obj(t.id)).font.color).toBe('#a01060');
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).not.toContain('#a01060');
  });

  test('5.4 font: il selettore mostra solo i font dello stile, più quello già usato', async ({ omni, page }) => {
    const t = await textBox(omni);
    await omni.setField('font.family', 'Arial', 'font');
    await openStyles(omni);
    await panel(page).locator('[data-sk-font="Arial"]').uncheck();
    await panel(page).locator('[data-sk-font="Georgia"]').uncheck();
    await panel(page).locator('[data-sk-font-input]').fill('Didot'); await panel(page).locator('[data-sk-action="add-font"]').click();
    expect((await kit(page)).fonts).toContain('Didot');
    await omni.clickEmpty(); await omni.clickObj(t.id); await omni.openPane('font');
    const opts = await omni.pane('font').locator('select[data-k="font.family"] option').evaluateAll(os => os.map(o => o.value));
    expect(opts).not.toContain('Georgia'); expect(opts).toContain('Didot');
    expect(opts, 'il font in uso resta selezionabile').toContain('Arial');
    await expect(omni.pane('font').locator('select[data-k="font.family"]')).toHaveValue('Arial');
    const s = await omni.drawShape(100, 100, 80, 50); void s;
    await page.locator('[data-rail-tool="text"]').click();
    const tool = await omni.pane('font').locator('select[data-k="font.family"] option').evaluateAll(os => os.map(o => o.value));
    expect(tool).not.toContain('Arial');
  });

  test('5.5 sagome preferite: l\'inspector mostra solo quelle, più la sagoma in uso', async ({ omni, page }) => {
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('shape');
    await omni.pane('shape').locator('[data-shape="Star"]').click();
    expect((await omni.obj(s.id)).shape).toBe('Star');
    await openStyles(omni);
    for (const n of ['Star', 'Cloud']) await panel(page).locator(`[data-sk-shape="${n}"]`).click();
    await expect(panel(page).locator('[data-sk-shape="Cloud"]')).toHaveAttribute('aria-pressed', 'false');
    await omni.clickEmpty(); await omni.clickObj(s.id); await omni.openPane('shape');
    await expect(omni.pane('shape').locator('[data-shape="Cloud"]')).toBeHidden();
    await expect(omni.pane('shape').locator('[data-shape="Star"]'), 'la sagoma in uso resta visibile').toBeVisible();
    const r = await omni.drawShape(300, 100, 80, 50);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await expect(omni.pane('shape').locator('[data-shape="Star"]')).toBeHidden();
    await expect(panel(page).locator('button', { hasText: 'Importa sagome' })).toBeDisabled();
  });

  test('5.6 Salva su file scarica uno stile .ocstyle con le scelte fatte', async ({ omni, page }) => {
    await openStyles(omni);
    const name = panel(page).locator('[data-sk-name]'); await name.fill('Aziendale'); await name.press('Enter');
    await removeColor(page, 'shared', '#000000');
    const dl = page.waitForEvent('download');
    await panel(page).locator('[data-sk-action="save"]').click();
    const file = await dl;
    expect(file.suggestedFilename()).toBe('Aziendale.ocstyle');
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'));
    expect(json).toMatchObject({ format: 'segmento-style', name: 'Aziendale' });
    expect(json.colors.shared).not.toContain('#000000');
    expect(json.fonts.length).toBeGreaterThan(0); expect(json.shapes.length).toBeGreaterThan(0);
  });

  test('5.7 Carica da file applica colori, font e sagome', async ({ omni, page }) => {
    const style = { format: 'segmento-style', version: 1, name: 'Mare', colors: { mode: 'separate', shared: ['#000000'], fill: ['#0a3d62', '#3c6382'], stroke: ['#0a3d62'], text: ['#111111'] }, fonts: ['Avenir Next', 'Menlo'], shapes: ['Rectangle', 'Circle', 'NonEsiste'] };
    await openStyles(omni);
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 'mare.ocstyle', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(style)) });
    await expect(page.locator('#flash')).toContainText('Mare');
    await expect(panel(page).locator('[data-sk-name]')).toHaveValue('Mare');
    const k = await kit(page);
    expect(k.shapes, 'le sagome sconosciute vengono ignorate').toEqual(['Rectangle', 'Circle']);
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).toEqual(['#0a3d62', '#3c6382']);
    await omni.openPane('shape');
    expect(await omni.pane('shape').locator('[data-shape]:visible').evaluateAll(bs => bs.map(b => b.dataset.shape))).toEqual(['Rectangle', 'Circle']);
  });

  test('5.8 un file non valido viene rifiutato e lo stile non cambia', async ({ omni, page }) => {
    await openStyles(omni);
    const before = await kit(page);
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 'x.ocstyle', mimeType: 'application/json', buffer: Buffer.from('{"qualcosa":1}') });
    await expect(page.locator('#flash')).toContainText('non è uno stile');
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 'y.ocstyle', mimeType: 'application/json', buffer: Buffer.from('non json') });
    await expect(page.locator('#flash')).toContainText('né un documento');
    expect(await kit(page)).toEqual(before);
  });

  test('5.9 lo stile è del documento: si salva con lui, si annulla e ogni documento ha il suo', async ({ omni, page }) => {
    await openStyles(omni);
    await expect(panel(page)).toContainText('stile predefinito');
    await removeColor(page, 'shared', '#ff9500');
    const saved = JSON.parse(await page.evaluate(() => App.serialize()));
    expect(saved.styleKit.colors.shared, 'lo stile è nel file del documento').not.toContain('#ff9500');
    await page.locator('#modern-undo').click();
    expect((await kit(page)).colors.shared, 'Annulla ripristina il colore').toContain('#ff9500');
    await expect(panel(page).locator('[data-sk-role="shared"] [data-sk-remove-color="#ff9500"]')).toHaveCount(1);
    await page.locator('#modern-redo').click();
    expect((await kit(page)).colors.shared).not.toContain('#ff9500');
    await page.evaluate(() => Documents.newTab());
    expect((await kit(page)).colors.shared, 'un nuovo documento parte dallo stile predefinito').toContain('#ff9500');
    await page.locator('.document-tab').first().click();
    expect((await kit(page)).colors.shared, 'tornando al primo documento torna il suo stile').not.toContain('#ff9500');
    await panel(page).locator('[data-sk-action="reset"]').click();
    expect(await page.evaluate(() => App.doc.styleKit), 'Ripristina toglie lo stile dal documento').toBeUndefined();
  });
  test('5.9b aprire un documento con uno stile applica quello stile', async ({ omni, page }) => {
    await page.evaluate(async () => {
      const d = Model.newDocument();
      d.styleKit = { format: 'segmento-style', name: 'Bosco', colors: { mode: 'shared', shared: ['#2d6a4f', '#95d5b2'] }, fonts: ['Georgia'], shapes: ['Rectangle', 'Diamond'] };
      await App.openBytes(await OgClone.write(d), null, null, 'bosco.oc');
    });
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).toEqual(['#2d6a4f', '#95d5b2']);
    await openStyles(omni);
    await expect(panel(page).locator('[data-sk-name]')).toHaveValue('Bosco');
  });

  test('5.11 i selettori di file non filtrano per estensione (Safari ingrigisce .oc e .ocstyle)', async ({ omni, page }) => {
    await openStyles(omni);
    let fc = page.waitForEvent('filechooser');
    await panel(page).locator('[data-sk-action="load"]').click();
    expect(await (await fc).element().getAttribute('accept'), 'Carica da file (stile)').toBeNull();
    await page.evaluate(() => { delete window.showOpenFilePicker; });
    fc = page.waitForEvent('filechooser');
    await page.evaluate(() => App.openFile());
    expect(await (await fc).element().getAttribute('accept'), 'Apri (documento)').toBeNull();
  });
  test('5.12 Apri carica un documento salvato dall\'app e ne conserva lo stile', async ({ omni, page }) => {
    await page.evaluate(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; });
    await omni.drawShape(100, 100, 80, 50);
    await openStyles(omni);
    await removeColor(page, 'shared', '#ff9500');
    const dl = page.waitForEvent('download');
    await page.locator('#modern-save').click();
    const file = await (await dl).path();
    const bytes = await (await import('node:fs/promises')).readFile(file);
    expect(bytes.subarray(0, 4).toString('latin1'), 'il file è un archivio ZIP').toBe('PK\x03\x04');
    const saved = await page.evaluate(async (b64) => (await OgClone.read(Uint8Array.from(atob(b64), c => c.charCodeAt(0)))).doc, bytes.toString('base64'));
    expect(saved.styleKit.colors.shared).not.toContain('#ff9500');
    const fc = page.waitForEvent('filechooser');
    await page.evaluate(() => App.openFile());
    await (await fc).setFiles({ name: 'salvato.oc', mimeType: '', buffer: bytes });
    await expect.poll(() => page.evaluate(() => App.doc.title)).toBe('salvato');
    expect((await kit(page)).colors.shared, 'lo stile del documento è applicato').not.toContain('#ff9500');
    const fc2 = page.waitForEvent('filechooser');
    await page.evaluate(() => App.openFile());
    await (await fc2).setFiles('tests/gui/fixtures/senza-titolo-3.oc');
    await expect.poll(() => page.evaluate(() => App.doc.title)).toBe('senza-titolo-3');
    expect(await page.evaluate(() => App.allObjects().length)).toBe(7);
    expect((await kit(page)).colors.shared, 'un documento senza stile usa il predefinito').toContain('#ff9500');
  });
  test('5.13 Carica da file prende lo stile anche da un documento .oc', async ({ omni, page }) => {
    await openStyles(omni);
    const doc = await page.evaluate(() => { const d = Model.newDocument(); d.styleKit = { name: 'Dal documento', colors: { mode: 'shared', shared: ['#334455'] }, fonts: ['Menlo'], shapes: ['Circle'] }; return d; });
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 'altro.oc', mimeType: '', buffer: await omni.fileBytes(doc) });
    await expect(page.locator('#flash')).toContainText('Dal documento');
    expect((await kit(page)).colors.shared).toEqual(['#334455']);
    const before = await kit(page);
    await panel(page).locator('[data-sk-file]').setInputFiles('tests/gui/fixtures/senza-titolo-3.oc');
    await expect(page.locator('#flash')).toContainText('stile predefinito');
    expect(await kit(page)).toEqual(before);
  });
  test('5.10 almeno un colore, un font e una sagoma restano sempre', async ({ omni, page }) => {
    await page.evaluate(() => StyleKit.set({ format: 'segmento-style', colors: { mode: 'shared', shared: ['#222222'] }, fonts: ['Menlo'], shapes: ['Circle'] }));
    await openStyles(omni);
    await removeColor(page, 'shared', '#222222');
    await panel(page).locator('[data-sk-font="Menlo"]').click();
    await panel(page).locator('[data-sk-shape="Circle"]').click();
    const k = await kit(page);
    expect([k.colors.shared, k.fonts, k.shapes]).toEqual([['#222222'], ['Menlo'], ['Circle']]);
    await expect(panel(page).locator('[data-sk-font="Menlo"]')).toBeChecked();
  });
});
