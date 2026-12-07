// 3.10 Ombra del testo: un'ombra delle lettere, distinta dall'ombra della sagoma.
import { test, expect } from './support/omni.mjs';

async function shapeWithText(page, text = 'Ombra', extra = {}, box = [100, 100, 200, 120]) {
  return page.evaluate(([text, extra, box]) => {
    const o = App.makeShape(...box); Object.assign(o, { text }, extra);
    App.addObject(o); App.changed(); App.select([o.id]); return o.id;
  }, [text, extra, box]);
}
const exportSVG = (page, id) => page.evaluate((id) => Render.shapeSVG(App.find(id), { svgText: true, find: App.find }), id);
const textShadowCSS = (omni, id) => omni.svg(id).locator('.og-text').evaluate(e => getComputedStyle(e).textShadow);
const EXP = { area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: true, sizes: [{ scale: 100, suffix: '' }] };

test.describe('3.10 Ombra del testo', () => {
  test('3.10.1 il riquadro si aggiunge dal chip, per forme e testi, non per le linee', async ({ omni, page }) => {
    const id = await shapeWithText(page);
    await expect(omni.pane('textshadow')).toHaveCount(0);
    await expect(page.locator('[data-add-property="textshadow"]')).toBeVisible();
    await omni.addProperty('textshadow');
    await expect(omni.pane('textshadow')).toBeVisible();
    await expect(omni.pane('textshadow')).toContainText('Ombra del testo');
    expect((await omni.obj(id)).textShadow).toMatchObject({ type: 'drop', color: '#000000', blur: 3, dx: 1, dy: 2 });
    // l'ombra della sagoma resta spenta: sono due cose diverse
    expect((await omni.obj(id)).shadow.type).toBe('none');
    await expect(omni.pane('shadow')).toHaveCount(0);
    // testo indipendente
    const t = await omni.addText(400, 420, 'Testo'); await omni.key('Escape');
    await page.evaluate((id) => App.select([id]), t.id);
    await expect(page.locator('[data-add-property="textshadow"]')).toBeVisible();
    // linea
    const l = await omni.drawLine({ x: 100, y: 400 }, { x: 300, y: 400 });
    await page.evaluate((id) => App.select([id]), l.id);
    await expect(page.locator('[data-add-property="textshadow"]')).toHaveCount(0);
  });

  test('3.10.2 l\'ombra è delle lettere, non della sagoma', async ({ omni, page }) => {
    const id = await shapeWithText(page);
    expect(await textShadowCSS(omni, id)).toBe('none');
    await omni.addProperty('textshadow');
    const css = await textShadowCSS(omni, id);
    expect(css).toContain('1px 2px 3px');
    // nessun filtro sulla sagoma
    expect(await omni.svg(id).locator('[filter]').count()).toBe(0);
  });

  test('3.10.3 colore, opacità, sfocatura e spostamento dal riquadro', async ({ omni, page }) => {
    const id = await shapeWithText(page);
    await omni.addProperty('textshadow');
    await omni.setField('textShadow.blur', 6, 'textshadow');
    await omni.setField('textShadow.dx', 4, 'textshadow');
    await omni.setField('textShadow.dy', -3, 'textshadow');
    await page.evaluate(() => UI.parts.applyAll('textShadow.color', '#ff0000'));
    await page.evaluate(() => UI.parts.applyAll('textShadow.opacity', 0.8));
    expect((await omni.obj(id)).textShadow).toMatchObject({ type: 'drop', color: '#ff0000', opacity: 0.8, blur: 6, dx: 4, dy: -3 });
    const css = await textShadowCSS(omni, id);
    expect(css).toContain('rgba(255, 0, 0, 0.8)'); expect(css).toContain('4px -3px 6px');
    // Nessuna: le righe dei valori spariscono e l'ombra pure
    await omni.setField('textShadow.type', 'none', 'textshadow');
    await expect(omni.pane('textshadow').getByText('Sfocatura')).toBeHidden();
    expect(await textShadowCSS(omni, id)).toBe('none');
    await omni.cmd('z');
    expect((await omni.obj(id)).textShadow.type).toBe('drop');
  });

  test('3.10.4 esportazione SVG, involucro, PDF e salvataggio', async ({ omni, page }) => {
    const id = await shapeWithText(page, 'Ombra', { textShadow: { type: 'drop', color: '#0000ff', opacity: 0.6, blur: 2, dx: 3, dy: 3 } });
    const svg = await exportSVG(page, id);
    expect(svg).toContain('<feDropShadow dx="3" dy="3" stdDeviation="1" flood-color="#0000ff" flood-opacity="0.6"/>');
    expect(svg).toMatch(/<g class="text-body" filter="url\(#ts-/);
    // con l'involucro l'ombra segue il testo deformato
    await page.evaluate((id) => { App.find(id).textEnvelope = true; App.changed(); }, id);
    await expect(omni.svg(id).locator('.text-envelope[filter]')).toHaveCount(1);
    await page.evaluate((id) => { App.find(id).textEnvelope = false; App.changed(); }, id);
    // PDF: l'ombra sfocata è un'immagine, le lettere restano testo vero sopra di essa
    const pdf = await page.evaluate(async (opts) => { const f = (await Exporter.generate({ ...opts, format: 'pdf' }))[0]; return new TextDecoder('latin1').decode(f.data); }, EXP);
    expect(pdf).toContain('/Subtype /Image');
    expect(pdf).toMatch(/BT\n[\d. ]+ rg\n\/\w+ [\d.]+ Tf/);
    expect(pdf.indexOf(' Do')).toBeLessThan(pdf.lastIndexOf(' Tj'));
    // salvataggio
    expect(await omni.reopen('ombra.oc')).toBe(true);
    expect((await omni.obj(id)).textShadow).toMatchObject({ type: 'drop', color: '#0000ff', dx: 3 });
    await page.evaluate((id) => App.select([id]), id);
    await expect(omni.pane('textshadow')).toBeVisible();
  });

  test('3.10.5 un testo con ombra senza tutti i valori usa quelli predefiniti', async ({ omni, page }) => {
    const id = await shapeWithText(page, 'Parziale', { textShadow: { type: 'drop', color: '#00aa00' } });
    expect(await textShadowCSS(omni, id)).toContain('1px 2px 3px');
    expect(await exportSVG(page, id)).toContain('flood-color="#00aa00"');
  });
});
