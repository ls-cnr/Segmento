// 5. Stili: palette di colori (unica o per riempimento/tratto/testo), font e sagome preferite,
// mostrati dall'inspector; salvataggio e caricamento da file. Il pannello segue docs/ANALISI_PANNELLO_STILI.md §2:
// una scheda con il menu dello stile e sezioni richiudibili (Colori, Font, Sagome preferite).
import { test, expect } from './support/omni.mjs';

const panel = (page) => page.locator('#style-panel');
const kit = (page) => page.evaluate(() => JSON.parse(JSON.stringify(StyleKit.kit)));
async function swatchColors(omni, path) {
  const swatches = await omni.openPalette(path);
  const colors = await swatches.evaluateAll(items => items.map(item => item.dataset.paletteColor));
  await omni.key('Escape');
  return colors;
}
async function openStyles(omni) { await omni.openPanel('styles'); await expect(panel(omni.page)).toBeVisible(); }
// apre una sezione del pannello se è chiusa
async function openSection(page, s) { const h = panel(page).locator(`[data-sk-toggle="${s}"]`); if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click(); }
// seleziona un colore della palette mostrata e lo toglie col cestino
async function removeColor(page, role, color) {
  await openSection(page, 'colors');
  if (role !== 'shared') await panel(page).locator(`[data-sk-tab="${role}"]`).click();
  await panel(page).locator(`[data-sk-role="${role}"] [data-sk-color="${color}"]`).click();
  await panel(page).locator('[data-sk-action="remove-color"]').click();
}
// «+» apre il selettore; il codice esadecimale scritto e Invio aggiungono il colore
async function addColor(page, role, hex) {
  await openSection(page, 'colors');
  if (role !== 'shared') await panel(page).locator(`[data-sk-tab="${role}"]`).click();
  await panel(page).locator('[data-sk-action="new-color"]').click();
  const f = panel(page).locator('[data-sk-nc-hex]'); await f.fill(hex); await f.press('Enter');
  await expect(panel(page).locator('.sk-color-pop')).toHaveCount(0);
}
async function menu(page, action) { await panel(page).locator('[data-sk-action="menu"]').click(); await panel(page).locator(`.sk-menu [data-sk-action="${action}"]`).click(); }
async function removeFont(page, f) { await openSection(page, 'fonts'); const row = panel(page).locator(`[data-sk-font="${f}"]`); await row.hover(); await row.locator('[data-sk-remove-font]').click(); }
async function removeShape(page, n) { await openSection(page, 'shapes'); const t = panel(page).locator(`[data-sk-shape="${n}"]`); await t.hover(); await t.locator('[data-sk-remove-shape]').click(); }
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
    await addColor(page, 'shared', '#123456');
    await omni.clickObj(s.id);
    await omni.openPane('fill'); await omni.openPane('stroke');
    const fillColors = await swatchColors(omni, 'fill.color');
    expect(fillColors).not.toContain('#ff3b30');
    expect(fillColors).toContain('#123456');
    const stroke = omni.pane('stroke');
    await stroke.locator('button.field-color').click();
    await expect(stroke.locator('[data-palette-color="#ff3b30"]')).toHaveCount(0);
    await expect(stroke.locator('[data-palette-color="#123456"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await omni.choosePaletteColor('fill.color', '#123456');
    expect((await omni.obj(s.id)).fill.color).toBe('#123456');
  });

  test('5.3 tre set: un colore aggiunto ai testi compare solo nel testo', async ({ omni, page }) => {
    await openStyles(omni);
    await panel(page).locator('[data-sk-separate]').check();
    await expect(panel(page).locator('[data-sk-tab]')).toHaveCount(3);
    await addColor(page, 'text', '#a01060');
    expect((await kit(page)).colors).toMatchObject({ mode: 'separate' });
    const t = await textBox(omni);
    await omni.openPane('text');
    expect(await swatchColors(omni, 'font.color')).toContain('#a01060');
    await omni.choosePaletteColor('font.color', '#a01060');
    expect((await omni.obj(t.id)).font.color).toBe('#a01060');
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).not.toContain('#a01060');
  });

  test('5.4 font: il popup mostra i font dello stile e l’anteprima conserva quello in uso', async ({ omni, page }) => {
    const t = await textBox(omni);
    await omni.chooseFont('Arial');
    await openStyles(omni);
    await expect(panel(page).locator('[data-sk-font="Arial"] small'), 'il font usato da un oggetto è segnato «in uso»').toHaveText('in uso');
    await removeFont(page, 'Arial');
    await removeFont(page, 'Georgia');
    await panel(page).locator('[data-sk-action="add-font"]').click();
    await panel(page).locator('[data-sk-font-search]').fill('Didot'); await panel(page).locator('[data-sk-font-search]').press('Enter');
    expect((await kit(page)).fonts).toContain('Didot');
    await omni.clickEmpty(); await omni.clickObj(t.id); await omni.openPane('text');
    const opts = await (await omni.openFontPicker()).locator('[data-font-choice]').evaluateAll(options => options.map(o => o.dataset.fontChoice));
    expect(opts).not.toContain('Georgia'); expect(opts).toContain('Didot');
    expect(opts).not.toContain('Arial');
    await expect(omni.pane('text').locator('button.field-font')).toHaveAttribute('data-current-font', 'Arial');
    await expect(omni.pane('text').locator('[data-font-choice][aria-pressed="true"]')).toHaveCount(0);
    await omni.key('Escape');
    const s = await omni.drawShape(100, 100, 80, 50); void s;
    await page.locator('[data-rail-tool="text"]').click();
    const tool = await (await omni.openFontPicker()).locator('[data-font-choice]').evaluateAll(options => options.map(o => o.dataset.fontChoice));
    expect(tool).not.toContain('Arial');
  });

  test('5.5 sagome preferite nel popup, sagoma in uso nell’anteprima', async ({ omni, page }) => {
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('shape');
    await omni.chooseShape('Star');
    expect((await omni.obj(s.id)).shape).toBe('Star');
    await openStyles(omni);
    for (const n of ['Star', 'Cloud']) await removeShape(page, n);
    await expect(panel(page).locator('[data-sk-shape="Cloud"]')).toHaveCount(0);
    await omni.clickEmpty(); await omni.clickObj(s.id); await omni.openPane('shape');
    await expect(omni.pane('shape').locator('button.field-shape')).toHaveAttribute('data-current-shape', 'Star');
    const grid = await omni.openShapePicker();
    await expect(grid.locator('[data-shape="Cloud"], [data-shape="Star"]')).toHaveCount(0);
    await expect(grid.locator('[aria-pressed="true"]')).toHaveCount(0);
    await omni.key('Escape');
    const r = await omni.drawShape(300, 100, 80, 50);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await expect((await omni.openShapePicker()).locator('[data-shape="Star"]')).toHaveCount(0);
    await expect(panel(page).locator('[data-sk-action="import-shapes"]'), 'Importa SVG…').toHaveText(/download\s*Importa SVG…/);
  });

  test('5.6 Salva su file scarica uno stile .ocstyle con le scelte fatte', async ({ omni, page }) => {
    await openStyles(omni);
    await menu(page, 'rename');
    const name = panel(page).locator('[data-sk-name]'); await name.fill('Aziendale'); await name.press('Enter');
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('Aziendale');
    await removeColor(page, 'shared', '#000000');
    const dl = page.waitForEvent('download');
    await menu(page, 'save');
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
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('Mare');
    const k = await kit(page);
    expect(k.shapes, 'le sagome sconosciute vengono ignorate').toEqual(['Rectangle', 'Circle']);
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).toEqual(['#0a3d62', '#3c6382']);
    await omni.openPane('shape');
    expect(await (await omni.openShapePicker()).locator('[data-shape]:visible').evaluateAll(bs => bs.map(b => b.dataset.shape))).toEqual(['Rectangle', 'Circle']);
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
    await expect(panel(page).locator('.sk-card')).toContainText('Stile predefinito');
    await removeColor(page, 'shared', '#ff9500');
    const saved = JSON.parse(await page.evaluate(() => App.serialize()));
    expect(saved.styleKit.colors.shared, 'lo stile è nel file del documento').not.toContain('#ff9500');
    await page.locator('#modern-undo').click();
    expect((await kit(page)).colors.shared, 'Annulla ripristina il colore').toContain('#ff9500');
    await expect(panel(page).locator('[data-sk-role="shared"] [data-sk-color="#ff9500"]')).toHaveCount(1);
    await page.locator('#modern-redo').click();
    expect((await kit(page)).colors.shared).not.toContain('#ff9500');
    await page.evaluate(() => Documents.newTab());
    expect((await kit(page)).colors.shared, 'un nuovo documento parte dallo stile predefinito').toContain('#ff9500');
    await page.locator('.document-tab').first().click();
    expect((await kit(page)).colors.shared, 'tornando al primo documento torna il suo stile').not.toContain('#ff9500');
    await menu(page, 'reset');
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
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('Bosco');
  });

  test('5.11 i selettori di file non filtrano per estensione (Safari ingrigisce .oc e .ocstyle)', async ({ omni, page }) => {
    await openStyles(omni);
    let fc = page.waitForEvent('filechooser');
    await menu(page, 'load');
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
    await expect(page.locator('#flash')).toContainText('almeno un colore');
    await removeFont(page, 'Menlo');
    await removeShape(page, 'Circle');
    const k = await kit(page);
    expect([k.colors.shared, k.fonts, k.shapes]).toEqual([['#222222'], ['Menlo'], ['Circle']]);
    await expect(panel(page).locator('[data-sk-font="Menlo"]')).toHaveCount(1);
  });
  test('5.14 menu dello stile: stili inclusi, stili recenti, Ripristina', async ({ omni, page }) => {
    await openStyles(omni);
    await panel(page).locator('[data-sk-action="menu"]').click();
    const names = () => panel(page).locator('.sk-menu [data-sk-pick] span:not(.sk-aa):not(.ms)').allInnerTexts();
    expect((await names()).map(s => s.trim())).toEqual(['Predefinito', 'Blueprint', 'Pastello', 'Monocromo']);
    await expect(panel(page).locator('.sk-menu [data-sk-action="reset"]'), 'lo stile predefinito non si ripristina').toBeDisabled();
    await panel(page).locator('.sk-menu [data-sk-pick="inc:mono"]').click();
    await expect(panel(page).locator('.sk-menu')).toHaveCount(0);
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('Monocromo');
    await expect(panel(page).locator('.sk-card')).toContainText('Stile di questo documento');
    const k = await kit(page);
    expect(k.colors.shared.every(c => /^#([0-9a-f]{2})\1\1$/.test(c)), 'Monocromo è in scala di grigi').toBe(true);
    await page.locator('#modern-undo').click();
    expect(await page.evaluate(() => App.doc.styleKit), 'scegliere uno stile è un passo di Annulla').toBeUndefined();
    // uno stile caricato da file entra nei miei stili e resta dopo un nuovo documento
    const style = { format: 'segmento-style', name: 'Laguna', colors: { mode: 'shared', shared: ['#0a3d62', '#60a3bc'] }, fonts: ['Menlo'], shapes: ['Circle'] };
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 'laguna.ocstyle', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(style)) });
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('Laguna');
    await page.evaluate(() => Documents.newTab());
    await panel(page).locator('[data-sk-action="menu"]').click();
    expect((await names()).map(s => s.trim())).toContain('Laguna');
    await panel(page).locator('.sk-menu [data-sk-pick]', { hasText: 'Laguna' }).click();
    expect((await kit(page)).colors.shared).toEqual(['#0a3d62', '#60a3bc']);
    // un clic altrove chiude il menu
    await panel(page).locator('[data-sk-action="menu"]').click();
    await expect(panel(page).locator('.sk-menu')).toBeVisible();
    await omni.clickEmpty();
    await expect(panel(page).locator('.sk-menu')).toHaveCount(0);
  });

  test('5.15 colore selezionato: nome, codice, oggetti che lo usano, Seleziona', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(260, 100, 80, 50), c = await omni.drawShape(420, 100, 80, 50);
    await page.evaluate(([a, b]) => { for (const id of [a, b]) App.find(id).fill.color = '#007aff'; App.render(); }, [a.id, b.id]);
    await openStyles(omni);
    await panel(page).locator('[data-sk-color="#007aff"]').click();
    await expect(panel(page).locator('[data-sk-users]')).toHaveText('Usato da 2 oggetti');
    await panel(page).locator('[data-sk-action="select-users"]').click();
    expect((await omni.selection()).sort()).toEqual([a.id, b.id].sort());
    void c;
    const nm = panel(page).locator('[data-sk-color-name]'); await nm.fill('Blu aziendale'); await nm.press('Enter');
    expect((await kit(page)).names['#007aff']).toBe('Blu aziendale');
    await expect(panel(page).locator('[data-sk-color="#007aff"]')).toHaveAttribute('title', 'Blu aziendale · #007AFF');
    const hx = panel(page).locator('[data-sk-color-hex]'); await hx.fill('#0066cc'); await hx.press('Enter');
    const k = await kit(page);
    expect(k.colors.shared).toContain('#0066cc'); expect(k.colors.shared).not.toContain('#007aff');
    expect(k.names['#0066cc'], 'il nome segue il colore cambiato').toBe('Blu aziendale');
    await omni.clickObj(c.id); await omni.openPane('stroke');
    await omni.pane('stroke').locator('button.field-color').click();
    await expect(omni.pane('stroke').locator('[data-palette-color="#0066cc"]'), 'l\'inspector mostra il nome del colore').toHaveAttribute('title', 'Blu aziendale · #0066CC');
  });

  test('5.16 Nuovo colore: colori standard, selettore, codice; un clic altrove lo chiude', async ({ omni, page }) => {
    await openStyles(omni);
    await panel(page).locator('[data-sk-action="new-color"]').click();
    const pop = panel(page).locator('.sk-color-pop');
    await expect(pop).toBeVisible();
    await expect(pop.locator('[data-sk-std]')).toHaveCount(32);
    await pop.locator('[data-sk-std="#d3f5dc"]').click();
    await expect(pop.locator('[data-sk-nc-hex]')).toHaveValue('#D3F5DC');
    // il selettore del computer: il clic sul link cade sul campo vero (un campo nascosto non si apre in ogni browser)
    const sys = pop.locator('[data-sk-system-color]'), link = await pop.locator('.sk-system').boundingBox();
    await expect(sys).toHaveValue('#d3f5dc');
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).matches('[data-sk-system-color]'), [link.x + link.width / 2, link.y + link.height / 2])).toBe(true);
    await sys.fill('#336699'); await expect(pop.locator('[data-sk-nc-hex]')).toHaveValue('#336699');
    const sv = await pop.locator('[data-sk-sv]').boundingBox();
    await page.mouse.click(sv.x + sv.width - 6, sv.y + 6); // in alto a destra: saturazione e luminosità piene
    const hex = await pop.locator('[data-sk-nc-hex]').inputValue();
    expect(hex, 'il quadrato cambia il colore').not.toBe('#D3F5DC');
    await pop.locator('[data-sk-action="add-color"]').click();
    expect((await kit(page)).colors.shared).toContain(hex.toLowerCase());
    await expect(panel(page).locator(`[data-sk-color="${hex.toLowerCase()}"]`), 'il colore aggiunto è selezionato').toHaveAttribute('aria-pressed', 'true');
    await panel(page).locator('[data-sk-action="new-color"]').click();
    await omni.clickEmpty();
    await expect(pop).toHaveCount(0);
    const before = (await kit(page)).colors.shared.length;
    await panel(page).locator('[data-sk-action="new-color"]').click();
    await pop.locator('[data-sk-action="cancel-color"]').click();
    expect((await kit(page)).colors.shared.length, 'Annulla non aggiunge').toBe(before);
  });

  test('5.17 trascinare riordina colori, font e sagome, e l\'inspector segue l\'ordine', async ({ omni, page }) => {
    await page.evaluate(() => StyleKit.set({ format: 'segmento-style', colors: { mode: 'shared', shared: ['#111111', '#222222', '#333333'] }, fonts: ['Menlo', 'Georgia', 'Arial'], shapes: ['Rectangle', 'Circle', 'Star'] }));
    await openStyles(omni);
    await panel(page).locator('[data-sk-color="#333333"]').dragTo(panel(page).locator('[data-sk-color="#111111"]'), { targetPosition: { x: 2, y: 11 } });
    expect((await kit(page)).colors.shared).toEqual(['#333333', '#111111', '#222222']);
    await openSection(page, 'fonts');
    await panel(page).locator('[data-sk-font="Menlo"]').dragTo(panel(page).locator('[data-sk-font="Arial"]'), { targetPosition: { x: 30, y: 20 } });
    expect((await kit(page)).fonts).toEqual(['Georgia', 'Arial', 'Menlo']);
    await openSection(page, 'shapes');
    await panel(page).locator('[data-sk-shape="Star"]').dragTo(panel(page).locator('[data-sk-shape="Rectangle"]'), { targetPosition: { x: 2, y: 16 } });
    expect((await kit(page)).shapes).toEqual(['Star', 'Rectangle', 'Circle']);
    await page.locator('#modern-undo').click();
    expect((await kit(page)).shapes, 'ogni spostamento è un passo di Annulla').toEqual(['Rectangle', 'Circle', 'Star']);
    await page.locator('#modern-redo').click();
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('fill');
    expect(await swatchColors(omni, 'fill.color')).toEqual(['#333333', '#111111', '#222222']);
    await omni.openPane('shape');
    expect(await (await omni.openShapePicker()).locator('[data-shape]:visible').evaluateAll(bs => bs.map(b => b.dataset.shape))).toEqual(['Star', 'Rectangle', 'Circle']);
    const t = await textBox(omni); void t; await omni.openPane('text');
    expect((await (await omni.openFontPicker()).locator('[data-font-choice]').evaluateAll(options => options.map(o => o.dataset.fontChoice))).slice(0, 3)).toEqual(['Georgia', 'Arial', 'Menlo']);
  });

  test('5.18 le sezioni si chiudono su un riepilogo e il pannello lo ricorda', async ({ omni, page }) => {
    await openStyles(omni);
    const steps = await page.evaluate(() => Model.History.undo.length);
    const sec = (s) => panel(page).locator(`[data-sk-section="${s}"]`);
    await expect(sec('colors').locator('.sk-body')).toBeVisible();
    await expect(sec('fonts').locator('.sk-body')).toBeHidden();
    await expect(sec('fonts').locator('.sk-sum')).toContainText('Helvetica');
    await expect(sec('shapes').locator('.sk-sum svg')).toHaveCount(4);
    await panel(page).locator('[data-sk-toggle="colors"]').click();
    await expect(sec('colors').locator('.sk-body')).toBeHidden();
    await expect(sec('colors').locator('.sk-dots i')).toHaveCount(6);
    await expect(sec('colors').locator('.sk-sum small')).toHaveText('+10');
    await panel(page).locator('[data-sk-toggle="fonts"]').press('Enter');
    await expect(sec('fonts').locator('.sk-body')).toBeVisible();
    await omni.openPanel('layers'); await openStyles(omni);
    await expect(sec('colors').locator('.sk-body'), 'le sezioni restano come le hai lasciate').toBeHidden();
    await expect(sec('fonts').locator('.sk-body')).toBeVisible();
    expect(await page.evaluate(() => Model.History.undo.length), 'aprire e chiudere non è una modifica').toBe(steps);
  });

  test('5.19 Aggiungi font cerca tra i font installati e segna quelli già presenti', async ({ omni, page }) => {
    await openStyles(omni);
    await openSection(page, 'fonts');
    await panel(page).locator('[data-sk-action="add-font"]').click();
    const q = panel(page).locator('[data-sk-font-search]');
    await expect(q).toBeFocused();
    await q.fill('Helvetica');
    const dup = panel(page).locator('[data-sk-hit="Helvetica"]');
    await expect(dup).toBeDisabled(); await expect(dup).toContainText('già presente');
    await q.fill('Zzz Prova');
    await expect(panel(page).locator('[data-sk-hit]')).toHaveCount(1);
    await q.press('Enter');
    expect((await kit(page)).fonts.at(-1), 'un nome scritto per intero si può aggiungere').toBe('Zzz Prova');
    await expect(panel(page).locator('.sk-font-pop')).toHaveCount(0);
    await panel(page).locator('[data-sk-action="add-font"]').click();
    await q.press('Escape');
    await expect(panel(page).locator('.sk-font-pop')).toHaveCount(0);
  });
});
