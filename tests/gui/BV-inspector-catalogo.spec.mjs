// Sezione 52 – inspector secondo il catalogo dei componenti (fronte 1): nomi dei tipi e degli id dei riquadri come
// nella specifica, tipi nuovi (toggles, number/range+group, tags, buttons/one, buttons/grid), interlinea in %,
// spaziatura, punte, palette del documento per ombre e Area, Durata del Gantt con validazione, Risorse come tag,
// tipo di relazione UML come menu con anteprima, Esc che riporta il valore di un campo numerico.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });
const ui = (page) => page.locator('#inspector .ins-scroll');

async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 30, y: 40 }); App.changed(); App.enterFocus(gid);
    const task = App.host(gid).objects.find(o => o.gantt && o.gantt.kind === 'task');
    return { gid, task: task.id };
  });
}

test.describe('52 Inspector secondo il catalogo', () => {
  test('52.1 catalogo: i tipi hanno i nomi della specifica e i vecchi nomi non ci sono più', async ({ page }) => {
    const types = await page.evaluate(() => Fields.controlTypes());
    for (const t of ['color', 'number/single', 'number/single+slider', 'number/range', 'number/range+group', 'number/angle', 'number/pair',
      'number/pair+link', 'number/pair+link+slider', 'select/text', 'select/preview', 'segmented/text', 'segmented/icons', 'toggles',
      'checkbox', 'checkbox/group', 'buttons/one', 'buttons/two', 'list', 'date', 'file', 'tags', 'font', 'shape']) expect(types).toContain(t);
    for (const t of ['select', 'color/palette', 'color/well', 'number/slider', 'number', 'number/value', 'segmented', 'button', 'button/group']) expect(types).not.toContain(t);
    // number/pair+link senza etichetta del collegamento è un errore di dichiarazione
    const err = await page.evaluate(() => { try { Fields.inspectorControl({ type: 'number/pair+link', property: ['a', 'b'], params: { first: [], second: [] } }); return ''; } catch (e) { return e.message; } });
    expect(err).not.toBe('');
  });

  test('52.2 id dei riquadri come nella specifica; la linea ha il riquadro Testo, dopo Etichetta quando c\'è', async ({ omni, page }) => {
    const { link, a } = await omni.scene();
    await page.evaluate((id) => { App.find(id).text = 'Testo'; App.select([id]); App.changed(); }, a.id);
    await expect.poll(() => omni.panes()).toContain('textPosition');
    let panes = await omni.panes();
    for (const id of ['geometry', 'shape', 'stroke', 'text', 'textPosition']) expect(panes).toContain(id);
    for (const id of ['font', 'textpos', 'typo', 'textshadow', 'line', 'arrows']) expect(panes).not.toContain(id);
    await expect(page.locator('[data-add-property="typography"]')).toHaveText(/Tipografia/);
    await page.evaluate((id) => App.select([id]), link.id);
    await expect.poll(() => omni.panes()).toContain('path');
    panes = await omni.panes();
    expect(panes).toEqual(['stroke', 'path', 'text', 'line-connections']);   // la linea ha sempre il riquadro Testo
    await page.evaluate((id) => { App.find(id).text = 'etichetta'; App.changed(); }, link.id);
    await expect.poll(() => omni.panes()).toContain('label');
    panes = await omni.panes();
    expect(panes.indexOf('text')).toBe(panes.indexOf('label') + 1);
  });

  test('52.3 toggles: grassetto e specchia con aria-pressed; valori diversi nella selezione multipla = misto', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(300, 100, 120, 80);
    await page.evaluate(([x, y]) => { for (const id of [x, y]) App.find(id).text = 'Testo'; App.find(x).font.bold = true; App.changed(); App.select([x, y]); }, [a.id, b.id]);
    const bold = ui(page).locator('[data-toggle="font.bold"]');
    await omni.openPane('text');
    await expect(bold).toHaveAttribute('aria-pressed', 'mixed');
    await expect(bold).toHaveClass(/mixed/);
    await bold.click();
    await expect(bold).toHaveAttribute('aria-pressed', 'true');
    expect((await omni.obj(b.id)).font.bold).toBe(true);
    await omni.clickObj(a.id);
    await omni.openPane('geometry');
    const flip = ui(page).locator('[data-toggle="flipH"]');
    await expect(flip).toHaveAttribute('aria-pressed', 'false');
    await expect(flip).toHaveAttribute('title', /Specchia orizzontalmente|orizzontal/i);
  });

  test('52.4 interlinea in % a passi di 5; Esc riporta il valore che il campo aveva', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 160, 90);
    await page.evaluate((id) => { App.find(id).text = 'riga 1\nriga 2'; App.changed(); App.select([id]); }, r.id);
    await omni.openPane('text');
    const lh = omni.field('font.lineHeight', 'text');
    await expect(lh).toHaveValue('120');
    await expect(lh).toHaveAttribute('step', '5');
    await lh.fill('150'); await lh.press('Enter');
    expect((await omni.obj(r.id)).font.lineHeight).toBe(1.5);
    await lh.fill('300'); await lh.press('Escape');
    await expect(lh).toHaveValue('150');
    expect((await omni.obj(r.id)).font.lineHeight).toBe(1.5);
  });

  test('52.5 punte da 0 a 400 %, spaziatura −100…300 sul cursore, tratto a passi di 0,5, ombra con la palette del documento', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 160, 90);
    await page.evaluate((id) => { App.find(id).text = 'Testo'; App.changed(); App.select([id]); }, r.id);
    await omni.addProperty('typography');
    const tracking = omni.pane('typography').locator('input[type="range"][data-k="font.tracking"]');
    await expect(tracking).toHaveAttribute('min', '-100'); await expect(tracking).toHaveAttribute('max', '300');
    await omni.openPane('stroke');
    await expect(omni.pane('stroke').locator('[data-number-delta="0.5"]')).toHaveCount(1);
    await omni.addProperty('shadow');
    await expect(omni.pane('shadow').locator('[data-palette-key="shadow.color"]')).toHaveAttribute('data-palette-role', 'document');
    const l = await page.evaluate(() => { const l = App.makeLine({ x: 100, y: 300 }, { x: 300, y: 300 }); App.addObject(l); App.select([l.id]); App.changed(); return l.id; });
    await omni.addProperty('arrowheads');
    const sliders = omni.pane('arrowheads').locator('input[type="range"]');
    expect(await sliders.count()).toBeGreaterThan(0);
    for (const s of await sliders.all()) { await expect(s).toHaveAttribute('min', '0'); await expect(s).toHaveAttribute('max', '400'); }
    expect(l).toBeTruthy();
  });

  test('52.6 Gantt: Colonna, Riga e Nomi in un gruppo di cursori; Durata progetto vuota = automatica, 0 rifiutato con il messaggio', async ({ omni, page }) => {
    const { gid } = await gantt(page);
    const lp = page.locator('#layout-params');
    const rows = lp.locator('.field-range-group .field-range-row');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Colonna'); await expect(rows.nth(1)).toContainText('Riga'); await expect(rows.nth(2)).toContainText('Nomi');
    const total = lp.locator('input[data-layout-k="totalUnits"]');
    await expect(total).toHaveAttribute('placeholder', 'auto');
    await total.fill('0'); await total.press('Enter');
    await expect(lp.locator('[data-number-error]')).toBeVisible();
    await expect(lp.locator('[data-number-error]')).toHaveText('Serve un numero maggiore di 0.');
    expect(await page.evaluate((id) => +App.host(id).layout.totalUnits || 0, gid), 'lo 0 non si applica').toBe(10);
    await total.fill('20'); await total.press('Enter');
    expect(await page.evaluate((id) => App.host(id).layout.totalUnits, gid)).toBe(20);
    await expect(lp.locator('[data-number-error]')).toBeHidden();
    await lp.locator('input[data-layout-k="totalUnits"]').fill(''); await lp.locator('input[data-layout-k="totalUnits"]').press('Enter');
    expect(await page.evaluate((id) => +App.host(id).layout.totalUnits || 0, gid)).toBe(0);
  });

  test('52.7 Gantt: le Risorse sono tag — virgola e Invio aggiungono, il doppione è rifiutato, ⌫ due volte toglie l\'ultima', async ({ omni, page }) => {
    const { task } = await gantt(page);
    await page.evaluate((id) => { App.selection = [id]; App.changed(); }, task);
    const tags = ui(page).locator('[data-field-tags="resources"]');
    const entry = tags.locator('[data-tags-entry]');
    await entry.fill('Anna, Bruno'); await entry.press('Enter');
    await expect(tags.locator('.field-tag')).toHaveCount(2);
    expect((await omni.obj(task)).gantt.resources).toEqual(['Anna', 'Bruno']);
    await entry.fill('anna'); await entry.press('Enter');
    await expect(tags.locator('[data-tags-error]')).toContainText('c\'è già');
    await expect(tags.locator('.field-tag')).toHaveCount(2);
    await entry.fill(''); await entry.press('Backspace');
    await expect(tags.locator('.field-tag').last()).toHaveClass(/chosen/);
    await entry.press('Backspace');
    await expect(tags.locator('.field-tag')).toHaveCount(1);
    expect((await omni.obj(task)).gantt.resources).toEqual(['Anna']);
    await tags.locator('.field-tag-remove').click();
    expect((await omni.obj(task)).gantt.resources || []).toEqual([]);
  });

  test('52.8 Area: colore dalla palette del documento; −/+ sui margini del Documento cambiano il valore', async ({ omni, page }) => {
    await page.evaluate(() => ModernUI.selectEntity('area'));
    await omni.openPane('cfill');
    await expect(omni.pane('cfill').locator('[data-palette-key="fill.color"]')).toHaveAttribute('data-palette-role', 'document');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill');
    expect(await page.evaluate(() => App.canvas().fill.color)).toBe('#e0e0e0');
    await page.evaluate(() => ModernUI.selectEntity('document'));
    await omni.openPane('margins');
    const top = page.locator('#inspector [data-dk="margins.top"]');
    const before = await page.evaluate(() => App.doc.margins.top);
    await top.locator('xpath=ancestor::*[contains(@class,"field-number")][1]').locator('[data-number-delta]').last().click();
    await expect.poll(() => page.evaluate(() => App.doc.margins.top)).toBeGreaterThan(before);
  });
});
