// 3.18 Ombre delle forme: ombra esterna (dietro o davanti agli oggetti) e ombra interna (dentro la forma, in Moltiplica),
// anche insieme. Ognuna ha colore, opacità, raggio, distanza, angolo della luce e intensità. L'angolo dice da dove viene
// la luce, in senso orario dalla destra come gli altri angoli dell'app (270° = dall'alto: l'ombra cade in basso), ed è
// quello della pagina: ruotando la forma l'ombra non gira con lei. Il quadrante mostra 0° in alto.
import { test, expect, MOD } from './support/omni.mjs';

const box = async (omni, page) => {
  const o = await omni.drawShape(160, 160, 160, 100);
  await page.evaluate((id) => { const s = App.find(id); s.fill = { ...s.fill, type: 'solid', color: '#ffffff' }; App.changed(); }, o.id);
  return o.id;
};
/** Le primitive del filtro di un'ombra: 's' esterna, 'is' interna. */
const filter = (page, id, kind = 's') => page.evaluate(([id, kind]) => {
  const f = document.querySelector(`#content [data-id="${id}"] filter[id="${kind}-${id}"]`);
  if (!f) return null;
  const a = (sel, k) => f.querySelector(sel)?.getAttribute(k);
  return { dx: +a('feOffset', 'dx'), dy: +a('feOffset', 'dy'), std: +a('feGaussianBlur', 'stdDeviation'), dilate: f.querySelector('feMorphology') ? +a('feMorphology', 'radius') : 0,
    color: a('feFlood', 'flood-color'), opacity: +a('feFlood', 'flood-opacity'), blend: a('feBlend', 'mode') };
}, [id, kind]);
const num = (omni, k) => omni.pane('shadow').locator(`input[type="number"][data-k="${k}"]`);
async function type(omni, k, v) { const f = num(omni, k); await f.fill(String(v)); await f.press('Enter'); }

test.describe('3.18 Ombre delle forme', () => {
  test('3.18.1 sezione Ombra: Esterna e Interna, ciascuna con colore, opacità, raggio, distanza, intensità, angolo', async ({ omni, page }) => {
    await box(omni, page);
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    const pane = omni.pane('shadow');
    await expect(pane.locator('.sh-title')).toHaveText(['Esterna', 'Interna']);
    await expect(pane.locator('[data-k="shadow.type"] option')).toHaveText(['Nessuna', 'Dietro gli oggetti', 'Davanti agli oggetti']);
    await expect(pane.locator('[data-k="innerShadow.type"] option')).toHaveText(['Nessuna', 'Dentro la forma (Moltiplica)']);
    const labels = async (cls) => (await pane.locator(`:is(.irow, .field-range-group)[data-visible="${cls}"]:visible .ilabel`).allTextContents());
    expect(await labels('shadowOn')).toEqual(['Colore', 'Opacità', 'Raggio', 'Distanza', 'Intensità', 'Angolo']);
    expect(await labels('innerShadowOn')).toEqual([]);    // l'interna è spenta
    const outer = pane.locator(':is(.irow, .field-range-group)[data-visible="shadowOn"]:visible');
    await expect(outer.locator('input[type="range"]')).toHaveCount(4);
    await expect(outer.locator('input[type="number"]')).toHaveCount(1); // solo Angolo
    await expect(outer.locator('output[data-pt]')).toHaveText(['4 pt', '2 pt']);
    await expect(pane.locator('[aria-controls="field-angle-shadow.angle"]')).toBeVisible();
    await expect(num(omni, 'shadow.angle')).toHaveValue('180');   // dove cade l'ombra: in basso (la luce, nel file, dall'alto)
    await expect(pane.locator(':is(.irow, .field-range-group)[data-visible="shadowOn"] output[data-pct]')).toHaveText(['45 %', '0 %']);
    await expect(pane.locator('.pane-summary')).toHaveText('Esterna');
  });

  test('Raggio e distanza: cursori in punti, compresi i valori già salvati sopra 40', async ({ omni, page }) => {
    const id = await box(omni, page);
    await omni.addProperty('shadow');
    await page.evaluate(id => { App.find(id).shadow.blur = 52.5; App.changed(); }, id);
    const pane = await omni.openPane('shadow');
    const radius = pane.locator('[data-k="shadow.blur"]');
    await expect(radius).toHaveValue('52.5');
    await expect(pane.locator('[data-visible="shadowOn"] output[data-pt]')).toHaveText(['52,5 pt', '2 pt']);
    await radius.press('ArrowLeft');
    expect((await omni.obj(id)).shadow.blur).toBe(52);
    const distance = pane.locator('[data-k="shadow.distance"]');
    const track = await distance.boundingBox();
    await distance.click({ position: { x: track.width / 2, y: track.height / 2 } });
    expect((await omni.obj(id)).shadow.distance).toBe(20);
    await expect(pane.locator('[data-visible="shadowOn"] output[data-pt]')).toHaveText(['52 pt', '20 pt']);
  });

  test('3.18.2 ombra esterna: distanza e angolo spostano l\'ombra verso l\'angolo scelto (dove cade); l\'intensità rende pieno parte del raggio', async ({ omni, page }) => {
    const id = await box(omni, page);
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    expect(await filter(page, id)).toMatchObject({ dx: 0, dy: 2, std: 2, dilate: 0 });   // predefinita: luce dall'alto, 2 pt in basso
    await omni.setField('shadow.distance', 10, 'shadow');
    await type(omni, 'shadow.angle', 90);                      // l'ombra cade a destra
    expect(await filter(page, id)).toMatchObject({ dx: 10, dy: 0 });
    await type(omni, 'shadow.angle', 135);                     // l'ombra cade in basso a destra
    const f = await filter(page, id);
    expect(f.dx).toBeCloseTo(7.071, 2); expect(f.dy).toBeCloseTo(7.071, 2);
    await omni.setField('shadow.blur', 20, 'shadow');
    await omni.setField('shadow.spread', 0.25, 'shadow');      // un quarto del raggio pieno, il resto sfuma
    expect(await filter(page, id)).toMatchObject({ dilate: 5, std: 7.5 });
    await omni.setField('shadow.opacity', 0.2, 'shadow');
    await omni.choosePaletteColor('shadow.color', '#007aff');
    expect(await filter(page, id)).toMatchObject({ opacity: 0.2, color: '#007aff' });
    expect((await omni.obj(id)).shadow).toEqual({ type: 'drop', color: '#007aff', opacity: 0.2, blur: 20, distance: 10, angle: 225, spread: 0.25 });
    await expect(omni.pane('shadow').locator(':is(.irow, .field-range-group)[data-visible="shadowOn"] output[data-pct]')).toHaveText(['20 %', '25 %']);
    // davanti agli oggetti: la stessa ombra disegnata sopra
    await omni.setField('shadow.type', 'front', 'shadow');
    expect(await filter(page, id)).toMatchObject({ dilate: 5 });
  });

  test('3.18.3 ombra interna: dentro la forma, in Moltiplica, anche insieme all\'esterna; un passo di ⌘Z', async ({ omni, page }) => {
    const id = await box(omni, page);
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    expect(await filter(page, id, 'is')).toBeNull();
    await omni.setField('innerShadow.type', 'inner', 'shadow');
    expect((await omni.obj(id)).innerShadow).toEqual({ type: 'inner', color: '#000000', opacity: 0.5, blur: 6, distance: 3, angle: 270, spread: 0 });
    const f = await filter(page, id, 'is');
    expect(f).toMatchObject({ dx: 0, dy: 3, std: 3, blend: 'multiply', opacity: 0.5 });
    // accenderla è un passo di ⌘Z
    await omni.cmd('z');
    expect((await omni.obj(id)).innerShadow.type).toBe('none');
    expect(await filter(page, id, 'is')).toBeNull();
    await omni.kb.press(`${MOD}+Shift+z`);
    expect((await omni.obj(id)).innerShadow.type).toBe('inner');
    // il filtro va sul corpo della forma, non sul testo; l'esterna resta
    expect(await page.locator(`#content [data-id="${id}"] g.inner-shadow[filter]`).count()).toBe(1);
    expect(await filter(page, id)).not.toBeNull();
    await expect(omni.pane('shadow').locator('.pane-summary')).toHaveText('Esterna e interna');
    const labels = await omni.pane('shadow').locator(':is(.irow, .field-range-group)[data-visible="innerShadowOn"]:visible .ilabel').allTextContents();
    expect(labels).toEqual(['Colore', 'Opacità', 'Raggio', 'Distanza', 'Intensità', 'Angolo']);
    const inner = omni.pane('shadow').locator(':is(.irow, .field-range-group)[data-visible="innerShadowOn"]:visible');
    await expect(inner.locator('input[type="range"]')).toHaveCount(4);
    await expect(inner.locator('input[type="number"]')).toHaveCount(1);
    await omni.setField('innerShadow.blur', 12, 'shadow');
    await expect(inner.locator('output[data-pt]')).toHaveText(['12 pt', '3 pt']);
    await omni.setField('innerShadow.spread', 0.5, 'shadow');
    expect(await filter(page, id, 'is')).toMatchObject({ dilate: 6, std: 3 });
    // solo interna
    await omni.setField('shadow.type', 'none', 'shadow');
    expect(await filter(page, id)).toBeNull();
    expect(await filter(page, id, 'is')).not.toBeNull();
    await expect(omni.pane('shadow').locator('.pane-summary')).toHaveText('Interna');
    await omni.cmd('z');
    expect((await omni.obj(id)).shadow.type).toBe('drop');
  });

  test('3.18.4 la rotella dell\'angolo punta dove cade l\'ombra; ⇧ a scatti di 15°; un passo di ⌘Z', async ({ omni, page }) => {
    const id = await box(omni, page);
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    const pane = omni.pane('shadow');
    const dial = pane.locator('[aria-controls="field-angle-shadow.angle"]');
    await dial.click();
    const panel = pane.locator('[id="field-angle-shadow.angle"]');
    await panel.locator('[data-angle-value="90"]').click();   // l'ombra a destra (nel file: la luce da sinistra, 180)
    expect((await omni.obj(id)).shadow.angle).toBe(180);
    expect((await filter(page, id)).dx).toBeGreaterThan(1.9);

    await dial.click();
    const face = await panel.locator('.field-angle-face').boundingBox();
    const cx = face.x + face.width / 2, cy = face.y + face.height / 2;
    await page.mouse.move(cx - 44, cy);
    await page.mouse.down();
    await page.keyboard.down('Shift');
    await page.mouse.move(cx + 25, cy - 25, { steps: 4 });
    await page.keyboard.up('Shift');
    await page.mouse.up();
    expect((await omni.obj(id)).shadow.angle).toBe(135);      // la rotella in alto a destra: l'ombra lì, la luce dal lato opposto
    await dial.click();
    await omni.cmd('z');
    expect((await omni.obj(id)).shadow.angle).toBe(180);

    await omni.setField('innerShadow.type', 'inner', 'shadow');
    await pane.locator('[aria-controls="field-angle-innerShadow.angle"]').click();
    await pane.locator('[id="field-angle-innerShadow.angle"] [data-angle-value="270"]').click();
    expect((await omni.obj(id)).innerShadow.angle).toBe(0);
    expect((await omni.obj(id)).shadow.angle).toBe(180);
    expect(await filter(page, id, 'is')).toMatchObject({ dx: -3, dy: 0 });
  });

  test('Ombra esterna su linea: il quadrante resta disponibile', async ({ omni }) => {
    const line = await omni.drawLine({ x: 80, y: 180 }, { x: 340, y: 180 });
    await omni.addProperty('shadow');
    const pane = await omni.openPane('shadow');
    await expect(pane.locator('[data-k="innerShadow.type"]')).toBeHidden();
    await pane.locator('[aria-controls="field-angle-shadow.angle"]').click();
    await pane.locator('[id="field-angle-shadow.angle"] [data-angle-value="0"]').click();   // l'ombra in alto: la luce da sotto
    expect((await omni.obj(line.id)).shadow.angle).toBe(90);
  });

  test('3.18.5 la luce è quella della pagina: ruotando la forma l\'ombra cade sempre dallo stesso lato', async ({ omni, page }) => {
    const id = await box(omni, page);
    await page.evaluate((id) => { const o = App.find(id); o.shadow = { ...Model.SHADOW, type: 'drop', distance: 10, angle: 270 }; o.innerShadow = { ...Model.INNER_SHADOW, type: 'inner', distance: 4, angle: 270 }; o.rotation = 90; App.changed(); }, id);
    // nel riferimento della forma ruotata di 90° "in basso sulla pagina" è "a destra"
    expect(await filter(page, id)).toMatchObject({ dx: 10, dy: 0 });
    expect(await filter(page, id, 'is')).toMatchObject({ dx: 4, dy: 0 });
    await page.evaluate((id) => { App.find(id).rotation = 180; App.changed(); }, id);
    expect(await filter(page, id)).toMatchObject({ dx: 0, dy: -10 });
  });

  test('3.18.6 una linea ha solo l\'ombra esterna; i documenti con l\'ombra vecchia (dx, dy) si aprono con distanza e angolo', async ({ omni, page }) => {
    const l = await omni.drawLine({ x: 100, y: 400 }, { x: 300, y: 400 });
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    await expect(omni.pane('shadow').locator('.sh-title:visible')).toHaveText(['Esterna']);
    await expect(omni.pane('shadow').locator('[data-k="innerShadow.type"]')).toBeHidden();
    expect((await omni.obj(l.id)).shadow).toMatchObject({ type: 'drop', distance: 2, angle: 270 });
    // apertura di un documento con le ombre di prima
    const r = await page.evaluate(async () => {
      const d = JSON.parse(App.serialize());
      const o = { id: 'old1', type: 'shape', shape: 'Rectangle', x: 50, y: 50, w: 80, h: 60, fill: { type: 'solid', color: '#ffffff' }, stroke: { type: 'single', color: '#000', width: 1 },
        shadow: { type: 'drop', color: '#000000', opacity: .3, blur: 4, dx: 3, dy: -4 }, textShadow: { type: 'drop', color: '#000', opacity: .5, blur: 3, dx: 1, dy: 2 }, text: '' };
      d.canvases[0].layers[0].objects = [o];
      await App.openBytes(await OgClone.write(d), null, null, 'vecchio.ogclone');
      return App.find('old1');
    });
    expect(r.shadow).toEqual({ type: 'drop', color: '#000000', opacity: 0.3, blur: 4, distance: 5, angle: 127, spread: 0 });
    expect(r.textShadow).toMatchObject({ dx: 1, dy: 2 });   // l'ombra del testo resta com'era
    const f = await filter(page, 'old1');
    expect(f.dx).toBeCloseTo(3, 1); expect(f.dy).toBeCloseTo(-4, 1);
  });
});

test.describe('3.18 Ombre delle forme (seguito)', () => {
  /** Disegna l'oggetto da solo su un canvas e legge l'opacità di alcuni punti (coordinate del documento). */
  const alphaAt = (page, id, pts) => page.evaluate(async ([id, pts]) => {
    const g = document.querySelector(`#content .obj[data-id="${id}"]`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="100 100 400 300">${g.outerHTML}</svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    return pts.map(([x, y]) => ctx.getImageData(x - 100, y - 100, 1, 1).data[3]);
  }, [id, pts]);

  test('3.18.7 una forma senza riempimento proietta un\'ombra sola, fuori dalla forma: niente angoli più scuri', async ({ omni, page }) => {
    const o = await omni.drawShape(160, 160, 160, 100);
    await page.evaluate((id) => { const s = App.find(id); s.fill = { ...s.fill, type: 'none' }; s.shadow = { type: 'drop', color: '#000000', opacity: 0.8, blur: 8, distance: 8, angle: 270, spread: 0 }; App.changed(); }, o.id);
    // la sagoma dell'ombra è piena e l'ombra si toglie dove c'è la forma
    const shape = await page.evaluate((id) => {
      const g = document.querySelector(`#content .obj[data-id="${id}"]`);
      return { fill: g.querySelector('g[filter] path').getAttribute('fill'), out: !!g.querySelector(`filter[id="s-${id}"] feComposite[operator="out"][in2="SourceAlpha"]`) };
    }, o.id);
    expect(shape).toEqual({ fill: '#000', out: true });
    // dentro la forma, vicino agli angoli, l'ombra non si vede; sotto la forma sì
    const [inTopLeft, inBottomLeft, inBottomRight, below] = await alphaAt(page, o.id, [[166, 170], [166, 252], [314, 252], [240, 266]]);
    expect(inTopLeft).toBe(0); expect(inBottomLeft).toBe(0); expect(inBottomRight).toBe(0);
    expect(below).toBeGreaterThan(60);
  });

  test('3.18.8 anche l\'ombra davanti agli oggetti non copre la forma; un tracciato aperto fa l\'ombra solo del tratto', async ({ omni, page }) => {
    const o = await omni.drawShape(160, 160, 160, 100);
    await page.evaluate((id) => { const s = App.find(id); s.fill = { type: 'solid', color: '#ffffff' }; s.shadow = { type: 'front', color: '#000000', opacity: 0.8, blur: 4, distance: 10, angle: 270, spread: 0 }; App.changed(); }, o.id);
    const [inside] = await alphaAt(page, o.id, [[240, 250]]);
    expect(inside).toBe(255);   // il bianco della forma, non grigio
    const colour = await page.evaluate(async (id) => {
      const g = document.querySelector(`#content .obj[data-id="${id}"]`);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="100 100 400 300">${g.outerHTML}</svg>`;
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
      const c = document.createElement('canvas'); c.width = 400; c.height = 300; const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(140, 150, 1, 1).data].slice(0, 3);
    }, o.id);
    expect(colour).toEqual([255, 255, 255]);
    const open = await page.evaluate(() => {
      const o = App.makeShape(60, 60, 100, 60, 'shape', { shape: 'Custom', closed: false, points: [[0, 0], [1, 0], [1, 1]] });
      o.fill = { ...o.fill, type: 'none' }; o.shadow = { type: 'drop', color: '#000000', opacity: .5, blur: 4, distance: 4, angle: 270, spread: 0 };
      App.addObject(o); App.changed();
      return document.querySelector(`#content .obj[data-id="${o.id}"] g[filter] path`).getAttribute('fill');
    });
    expect(open).toBe('none');
  });

  test('3.18.9 il colore dell\'ombra (esterna e interna) e dell\'ombra del testo ha la palette come riempimento e tratto', async ({ omni, page }) => {
    const id = await box(omni, page);
    await omni.addProperty('shadow'); await omni.openPane('shadow');
    await page.evaluate((id) => { const s = App.find(id); s.innerShadow = { ...s.innerShadow, type: 'inner' }; App.changed(); }, id);
    await page.evaluate(() => StyleKit.update(kit => { kit.colors.shared.push('#183a5b'); }));
    const pane = omni.pane('shadow');
    for (const [k, color] of [['shadow.color', '#183a5b'], ['innerShadow.color', '#ff3b30']]) {
      const samples = await omni.openPalette(k, 'shadow');
      expect(await samples.evaluateAll(items => items.map(item => item.dataset.paletteColor))).toEqual(await page.evaluate(() => StyleKit.colorsFor('fill')));
      await pane.locator(`[data-palette-key="${k}"] [data-palette-color="${color}"]`).click();
      expect((await omni.obj(id))[k.split('.')[0]].color).toBe(color);
      await omni.openPalette(k, 'shadow');
      await expect(pane.locator(`[data-palette-key="${k}"] [data-palette-color="${color}"]`)).toHaveAttribute('aria-pressed', 'true');
      await omni.key('Escape');
    }
    await expect(pane.locator('input[type=color]')).toHaveCount(0);
    await page.evaluate((id) => { const s = App.find(id); s.text = 'Ciao'; s.textShadow = { type: 'drop', color: '#000000', opacity: .5, blur: 3, dx: 1, dy: 2 }; App.changed(); }, id);
    await omni.openPane('textShadow');
    const ts = omni.pane('textShadow');
    await omni.choosePaletteColor('textShadow.color', '#007aff', 'textShadow');
    expect((await omni.obj(id)).textShadow.color).toBe('#007aff');
    // il colore e l'opacità stanno su due righe, come nell'ombra della forma
    expect(await ts.locator('.irow[data-visible="textShadowOn"] .ilabel').allInnerTexts()).toEqual(['Colore', 'Opacità', 'Sfocatura', 'Scostamento']);
  });
});
