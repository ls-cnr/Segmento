// 63 Segni diversi per i colori di riempimento, tratto e testo (PIANO §63): una prova, si spegne dalle Impostazioni
import { test, expect } from './support/omni.mjs';

/** Cosa si vede nel campo: rettangolo pieno, linea o «Aa», con il suo colore. */
const mark = (el) => el.evaluate(n => {
  const s = n.querySelector('.field-color-sample') || n, b = s.querySelector('b'), line = getComputedStyle(s, '::before');
  if (getComputedStyle(b).display !== 'none') return ['Aa', getComputedStyle(b).color];
  return line.content !== 'none' ? ['linea', line.backgroundColor] : ['rettangolo', getComputedStyle(s).backgroundColor];
});

test.describe('63 Segni dei campi colore', () => {
  test('63.1 rettangolo per il riempimento, linea per il tratto, «Aa» per il testo; anche nella palette, che ha il suo titolo', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 140, 90);
    await page.evaluate((id) => { const o = App.find(id); o.text = 'Nota'; o.fill = { ...o.fill, type: 'solid', color: '#ff3b30' }; o.stroke.color = '#007aff'; o.font.color = '#34c759'; App.select([id]); App.changed(); }, a.id);
    const want = [['fill', 'rettangolo', 'rgb(255, 59, 48)', 'Riempimento'], ['stroke', 'linea', 'rgb(0, 122, 255)', 'Tratto'], ['text', 'Aa', 'rgb(52, 199, 89)', 'Testo']];
    for (const [id, kind, color, title] of want) {
      const pane = await omni.openPane(id), field = pane.locator('button.field-color').first();
      await expect.poll(() => mark(field)).toEqual([kind, color]);
      await field.click();
      const pop = pane.locator('.field-popover.field-color:popover-open');
      await expect(pop.locator('.field-color-title')).toHaveText(new RegExp(title)); await expect(pop.locator('.field-color-title')).toBeVisible();
      expect((await mark(pop.locator('.field-color-title')))).toEqual([kind, color]);
      const chip = pop.locator('[data-palette-color]').first();
      expect(await chip.evaluate(n => [getComputedStyle(n.querySelector('b')).display !== 'none', getComputedStyle(n, '::before').content !== 'none'])).toEqual([kind === 'Aa', kind === 'linea']);
      await page.keyboard.press('Escape');
    }
    // si sceglie come prima
    await omni.choosePaletteColor('stroke.color', '#ff3b30');
    expect((await omni.obj(a.id)).stroke.color).toBe('#ff3b30');
  });

  test('63.2 un colore chiaro di linea o testo ha un contorno sottile, senza fondo; più oggetti con colori diversi', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 60), b = await omni.drawShape(300, 100, 100, 60);
    await page.evaluate((id) => { App.find(id).stroke.color = '#ffffff'; App.select([id]); App.changed(); }, a.id);
    const field = (await omni.openPane('stroke')).locator('button.field-color');
    await expect(field).toHaveClass(/light/);
    expect(await field.locator('.field-color-sample').evaluate(n => [getComputedStyle(n).backgroundColor, getComputedStyle(n, '::before').boxShadow !== 'none'])).toEqual(['rgba(0, 0, 0, 0)', true]);
    // nella palette nessun provino ha un fondo; il contorno solo dove serve
    await field.click();
    const chips = await page.locator('.field-popover:popover-open [data-palette-color]').evaluateAll(l => l.map(n => [n.dataset.paletteColor, getComputedStyle(n).backgroundColor, getComputedStyle(n, '::before').boxShadow !== 'none']));
    expect(chips.filter(c => c[1] !== 'rgba(0, 0, 0, 0)')).toEqual([]);
    expect(chips.find(c => c[0] === '#ffffff')[2]).toBe(true); expect(chips.find(c => c[0] === '#000000')[2]).toBe(false);
    await page.keyboard.press('Escape');
    await page.evaluate((ids) => App.select(ids), [a.id, b.id]); await omni.openPane('stroke');
    await expect(field).toHaveClass(/mixed/); await expect(field).not.toHaveClass(/light/);
  });

  test('63.3 Impostazioni ▸ Generale: spento, i campi tornano com\'erano, e la scelta resta', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 140, 90); await page.evaluate((id) => { App.find(id).stroke.color = '#007aff'; App.select([id]); App.changed(); }, a.id);
    const field = (await omni.openPane('stroke')).locator('button.field-color');
    await expect.poll(() => mark(field)).toEqual(['linea', 'rgb(0, 122, 255)']);
    await page.evaluate(() => Settings.open('general')); const box = page.locator('#settings-color-marks');
    await expect(box).toBeChecked(); await box.uncheck(); await page.evaluate(() => Settings.close());
    expect(await mark(field)).toEqual(['rettangolo', 'rgb(0, 122, 255)']);
    await field.click(); await expect(page.locator('.field-popover:popover-open .field-color-title')).toBeHidden(); await page.keyboard.press('Escape');
    await page.evaluate(() => { App.dirty = false; }); // niente domanda di salvataggio
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
    expect(await page.evaluate(() => [ViewPrefs.colorMarks(), document.body.classList.contains('color-marks')])).toEqual([false, false]);
  });

  test('63.4 il secondo clic sul campo chiude il pannello, il terzo lo riapre: colori, forma, carattere, tratteggio', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 140, 90);
    await page.evaluate((id) => { const o = App.find(id); o.text = 'Nota'; o.fill = { ...o.fill, type: 'solid' }; App.select([id]); App.changed(); }, a.id);
    const open = page.locator('#inspector .field-popover:popover-open');
    for (const [id, sel] of [['fill', 'button.field-color'], ['stroke', 'button.field-color'], ['stroke', 'button.field-preview'], ['shape', 'button.field-shape'], ['text', 'button.field-color'], ['text', 'button.field-font']]) {
      const b = (await omni.openPane(id)).locator(sel).first(); await b.scrollIntoViewIfNeeded();
      for (const n of [1, 0, 1, 0]) { await b.click(); await expect(open, `${id} ${sel}`).toHaveCount(n); await expect(b).toHaveAttribute('aria-expanded', String(!!n)); }
    }
    // dopo una scelta un clic riapre subito; da un campo all'altro basta un clic
    const f = (await omni.openPane('fill')).locator('button.field-color').first(), s = (await omni.openPane('stroke')).locator('button.field-color');
    await f.click(); await open.locator('[data-palette-color]').first().click(); await expect(open).toHaveCount(0);
    await f.click(); await expect(open).toHaveCount(1); await page.keyboard.press('Escape');
    await s.click(); await expect(s).toHaveAttribute('aria-expanded', 'true');
  });
});
