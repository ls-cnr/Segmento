// 3.1–3.2 Inspector della forma: ogni campo modificato dall'inspector, verificato su modello e disegno SVG.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';
import { resolve } from 'node:path';

const ICON = resolve('assets/icon.png');

/** Crea un rettangolo con testo e lo lascia selezionato. */
async function box(omni, text = 'Box') {
  const s = await omni.drawShape(120, 120, 160, 90);
  if (text) { await omni.key('Enter'); await omni.kb.type(text); await omni.key('Escape'); await omni.clickObj(s.id); }
  return s.id;
}

test.describe('3.1 Inspector forma', () => {
  test.describe('Geometria', () => {
    for (const [k, v] of [['x', 200], ['y', 50], ['w', 240], ['h', 30]]) {
      test(`3.1.geo-${k} campo ${k.toUpperCase()} = ${v}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.setField(`[data-geo="${k}"]`, v, 'geometry');
        const o = await omni.obj(id);
        expect(o[k]).toBeCloseTo(v, 1);
        const bb = await omni.svg(id).boundingBox(), z = await omni.zoom();
        if (k === 'w') expect(bb.width / z).toBeGreaterThan(v - 4);
        if (k === 'h') expect(bb.height / z).toBeLessThan(v + 25);
      });
    }
    test('3.1.geo-5 i campi Geometria riflettono lo spostamento fatto col mouse', async ({ omni }) => {
      const id = await box(omni);
      await omni.openPane('geometry');
      await omni.dragObj(id, 40, 20);
      await expect(omni.field('[data-geo="x"]', 'geometry')).toHaveValue(/^16\d/);
    });
    test('3.1.geo-6 Mantieni proporzioni: cambiare W adatta H', async ({ omni }) => {
      const id = await box(omni);
      const pane = await omni.openPane('geometry');
      const link = pane.locator('[data-pair-link="lock"]');
      await expect(link).toHaveAttribute('aria-pressed', 'false');
      await expect(link.locator('svg')).toBeVisible();
      const unlinked = await link.locator('svg').innerHTML();
      await link.click();
      await expect(link).toHaveAttribute('aria-pressed', 'true');
      await expect(link.locator('svg')).toBeVisible();
      expect(await link.locator('svg').innerHTML()).not.toBe(unlinked);
      await omni.setField('[data-geo="w"]', 320, 'geometry');
      const o = await omni.obj(id);
      expect(o.h, 'altezza scalata in proporzione (90 → 180)').toBeCloseTo(180, 0);
    });
    test('Geometria: le proporzioni si mantengono per ciascuna forma selezionata', async ({ omni, page }) => {
      const first = await omni.drawShape(100, 100, 80, 40);
      const second = await omni.drawShape(270, 120, 120, 40);
      await page.evaluate(ids => App.select(ids, false, { raw: true }), [first.id, second.id]);
      const pane = await omni.openPane('geometry');
      await pane.locator('[data-pair-link]').click();
      await omni.setField('[data-geo="w"]', 240, 'geometry');
      expect(await omni.obj(first.id)).toMatchObject({ w: 240, h: 120, keepAspect: true });
      expect(await omni.obj(second.id)).toMatchObject({ w: 240, h: 80, keepAspect: true });
      await page.evaluate(() => App.undo());
      expect(await omni.obj(first.id)).toMatchObject({ w: 80, h: 40, keepAspect: true });
      expect(await omni.obj(second.id)).toMatchObject({ w: 120, h: 40, keepAspect: true });
    });
    test('3.1.geo-7 Rotazione dal campo numerico', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('rotation', 30, 'geometry');
      expect((await omni.obj(id)).rotation).toBe(30);
      expect(await omni.svgHTML(id)).toMatch(/rotate\(30/);
    });
    test('3.1.geo-8 Rotazione con la manopola', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.openPane('geometry');
      const pane = omni.pane('geometry');
      const dial = pane.locator('button.field-angle');
      await expect(pane.locator('.control-help')).toHaveText('Trascina la lancetta o scegli un angolo rapido.');
      const helpId = await pane.locator('.control-help').getAttribute('id');
      await expect(pane.locator('[data-k="rotation"]')).toHaveAttribute('aria-describedby', helpId);
      await expect(pane.locator('[data-geo="x"]').locator('xpath=ancestor::span[contains(@class,"ictl")]')).toHaveAttribute('title', /Posizione nell’Area/);
      await dial.click();
      const face = pane.locator('.field-angle-face');
      const b = await face.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y - 44); await page.mouse.down();
      await page.mouse.move(x + 40, y, { steps: 4 }); await page.mouse.up();
      expect((await omni.obj(id)).rotation).toBeCloseTo(90, -1);
      await page.keyboard.press('Escape');
      expect((await omni.obj(id)).rotation || 0).toBe(0);
      await dial.click();
      await pane.locator('[data-angle-value="180"]').click();
      expect((await omni.obj(id)).rotation).toBe(180);
    });
    test('3.1.geo-9 freccia ↑ nel campo numerico incrementa il valore', async ({ omni }) => {
      const id = await box(omni);
      await omni.openPane('geometry');
      const f = omni.pane('geometry').locator('[data-geo="w"]');
      await f.click(); await f.press('ArrowUp'); await f.press('ArrowUp'); await f.press('Enter');
      expect((await omni.obj(id)).w).toBeCloseTo(162, 0);
    });
    test('Geometria: trascinare il prefisso X cambia la posizione in un passo di Annulla', async ({ omni, page }) => {
      const id = await box(omni);
      const pane = await omni.openPane('geometry');
      const initial = (await omni.obj(id)).x, history = (await omni.history()).undo;
      const prefix = pane.locator('[data-pair-prefix="x"]');
      const b = await prefix.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x + 20, y, { steps: 4 });
      expect((await omni.obj(id)).x).toBe(initial + 10);
      await page.mouse.up();
      expect((await omni.history()).undo).toBe(history + 1);
      await page.evaluate(() => App.undo());
      expect((await omni.obj(id)).x).toBe(initial);
    });
    test('3.1.geo-10 Specchia orizzontale e verticale', async ({ omni }) => {
      const id = await box(omni);
      await omni.openPane('geometry');
      const flipH = omni.pane('geometry').locator('[data-toggle="flipH"]'), flipV = omni.pane('geometry').locator('[data-toggle="flipV"]');
      await flipH.click(); await flipV.click();
      await expect(flipH).toHaveAttribute('aria-pressed', 'true'); await expect(flipV).toHaveAttribute('aria-pressed', 'true');
      const o = await omni.obj(id);
      expect(o.flipH).toBe(true); expect(o.flipV).toBe(true);
      expect(o.text, 'il testo resta').toBe('Box');
    });
    test('3.1.geo-11 valore non valido (testo/negativo) non corrompe la forma', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('[data-geo="w"]', -50, 'geometry');
      const o = await omni.obj(id);
      expect(o.w, 'larghezza negativa rifiutata').toBeGreaterThan(0);
    });
  });

  test.describe('Sagoma', () => {
    test('Sagoma: anteprima, griglia a sei colonne e scelta da tastiera', async ({ omni, page }) => {
      const id = await box(omni);
      const pane = await omni.openPane('shape'), trigger = pane.locator('button.field-shape');
      await expect(trigger.locator('.field-shape-preview svg')).toBeVisible();
      await expect(trigger).toHaveAttribute('data-current-shape', 'Rectangle');
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await trigger.press('ArrowDown');
      const grid = pane.locator('.shape-picker'), tiles = grid.locator('[data-shape]');
      await expect(grid.locator('[data-shape="Rectangle"]')).toBeFocused();
      expect(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(6);
      await page.keyboard.press('ArrowDown');
      await expect(tiles.nth(6)).toBeFocused();
      await page.keyboard.press('Escape');
      expect((await omni.obj(id)).shape).toBe('Rectangle');
      await expect(trigger).toBeFocused();
      await trigger.press('Enter');
      await page.keyboard.press('ArrowRight');
      const next = await tiles.nth(1).getAttribute('data-shape');
      await page.keyboard.press('Enter');
      expect((await omni.obj(id)).shape).toBe(next);
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await expect(trigger).toHaveAttribute('data-current-shape', next);
    });

    test('3.1.sag-1 raggio degli angoli arrotonda il rettangolo', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('radius', 12, 'shape');
      expect((await omni.obj(id)).radius).toBe(12);
      expect(await omni.svgHTML(id)).toMatch(/ A12 12/);
    });
    test('3.1.sag-1a arrotondamento con pulsante e cursore', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('radius', 12, 'shape');
      const pane = omni.pane('shape');
      await pane.locator('[data-number-delta="0.5"]').click();
      await pane.locator('button.field-slider').click();
      const slider = pane.locator('[data-k="radius"][type="range"]');
      await expect(slider).toHaveValue('12.5');
      await slider.press('ArrowRight');
      expect((await omni.obj(id)).radius).toBe(13);
    });
    test('3.1.sag-1b la proprietà si chiama "Arrotondamento spigoli"', async ({ omni }) => {
      await box(omni);
      await omni.openPane('shape');
      await expect(omni.pane('shape').locator('.irow:has([data-k="radius"]) .ilabel')).toHaveText('Arrotondamento spigoli');
    });
    for (const shape of ['Hexagon', 'Triangle', 'Diamond', 'Star', 'Callout']) {
      test(`3.1.sag-1c arrotondamento spigoli su ${shape}`, async ({ omni, page }) => {
        const id = await box(omni);
        await omni.openPane('shape');
        await omni.chooseShape(shape);
        const before = await omni.svg(id).locator('path.hit').getAttribute('d');
        const field = omni.pane('shape').locator('[data-k="radius"][type="number"]');
        await expect(field).toBeEnabled();
        await omni.setField('radius', 10, 'shape');
        const after = await omni.svg(id).locator('path.hit').getAttribute('d');
        expect(after).not.toBe(before);
        expect(after, 'gli spigoli diventano curve').toContain('Q');
        // il contorno arrotondato resta dentro il riquadro della forma
        const b = await omni.svg(id).locator('path.hit').evaluate(e => { const r = e.getBBox(); return { w: r.width, h: r.height }; });
        expect(b.w).toBeLessThanOrEqual(160.5); expect(b.h).toBeLessThanOrEqual(90.5);
      });
    }
    test('3.1.sag-1d forme senza spigoli: arrotondamento disattivato', async ({ omni }) => {
      await box(omni);
      await omni.openPane('shape');
      const field = omni.pane('shape').locator('[data-k="radius"][type="number"]');
      for (const shape of ['Circle', 'Cloud']) {
        await omni.chooseShape(shape);
        await expect(field).toBeDisabled();
        await expect(omni.pane('shape').locator('.irow:has([data-k="radius"])')).toHaveAttribute('title', /non ha spigoli/);
      }
      await omni.chooseShape('Pentagon');
      await expect(field).toBeEnabled();
    });
    test('3.1.sag-1e forma disegnata con la Penna: gli spigoli si arrotondano', async ({ omni, page }) => {
      await omni.useTool('pen');
      for (const [x, y] of [[100, 100], [260, 100], [180, 220]]) await omni.clickAt(x, y);
      await omni.clickAt(100, 100);
      const o = await omni.last();
      expect(o.shape).toBe('Custom');
      await omni.clickEmpty(); await omni.clickObj(o.id);
      await omni.openPane('shape');
      await expect(omni.pane('shape').locator('[data-k="radius"][type="number"]')).toBeEnabled();
      await omni.setField('radius', 12, 'shape');
      expect(await omni.svg(o.id).locator('path.hit').getAttribute('d')).toContain('Q');
    });
    test('3.1.sag-1f l\'Editor punti conserva l\'arrotondamento di un poligono', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.openPane('shape');
      await omni.chooseShape('Hexagon');
      await omni.setField('radius', 8, 'shape');
      await page.locator('[data-bar-cmd="edit.pointEditor"]').click();
      await expect(page.locator('#overlay [data-handle="vx"]')).toHaveCount(6);
      const v = page.locator('#overlay [data-handle="vx"]').nth(0), b = await v.boundingBox();
      await omni.dragScreen({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 - 20, y: b.y + b.height / 2 - 20 });
      const o = await omni.obj(id);
      expect(o.shape).toBe('Custom'); expect(o.radius).toBe(8);
      expect(await omni.svg(id).locator('path.hit').getAttribute('d')).toContain('Q');
    });
    test('3.1.sag-2 Unisci non è proposto con un solo oggetto', async ({ omni }) => {
      await box(omni);
      await omni.openPane('shape');
      await expect(omni.pane('shape').locator('[data-cmd="combine"]')).toBeHidden();
    });
  });

  test.describe('Riempimento', () => {
    for (const t of ['none', 'solid', 'linear', 'radial', 'doubleLinear', 'stipple']) {
      test(`3.1.fill-type-${t}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.setField('fill.type', t, 'fill');
        expect((await omni.obj(id)).fill.type).toBe(t);
        const html = await omni.svgHTML(id);
        if (t === 'none') expect(html).toMatch(/fill="none"/);
        if (['linear', 'radial', 'doubleLinear'].includes(t)) expect(html, 'gradiente referenziato nel disegno').toMatch(/url\(#/);
      });
    }
    test('3.1.fill-1 colore dalla palette del documento', async ({ omni }) => {
      const id = await box(omni);
      await omni.choosePaletteColor('fill.color', '#5856d6');
      expect((await omni.obj(id)).fill.color).toBe('#5856d6');
      expect((await omni.svgHTML(id)).toLowerCase()).toContain('#5856d6');
    });
    test('3.1.fill-2 campione colore', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.choosePaletteColor('fill.color', '#ff9500');
      await expect(omni.pane('fill').locator('input[type=color]')).toHaveCount(0);
      expect((await omni.obj(id)).fill.color).toBe('#ff9500');
    });
    test('3.1.fill-3 campione su forma senza riempimento la rende solida', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('fill.type', 'none', 'fill');
      await omni.choosePaletteColor('fill.color', '#34c759');
      const o = await omni.obj(id);
      expect(o.fill.type).toBe('solid'); expect(o.fill.color).toBe('#34c759');
    });
    test('3.1.fill-4 gradiente: secondo colore, scambio e angolo', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('fill.type', 'linear', 'fill');
      await omni.choosePaletteColor('fill.color', '#ff3b30');
      await omni.choosePaletteColor('fill.color2', '#007aff');
      await omni.cmdButton('swapFill');
      let o = await omni.obj(id);
      expect([o.fill.color, o.fill.color2]).toEqual(['#007aff', '#ff3b30']);
      await omni.setField('fill.angle', 45, 'fill');
      o = await omni.obj(id); expect(o.fill.angle).toBe(315);
    });
    test('Angolo del gradiente: quadrante, scatti, Esc e Annulla', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.setField('fill.type', 'doubleLinear', 'fill');
      await omni.setField('fill.angle', -90, 'fill');
      await expect(omni.field('fill.angle', 'fill')).toHaveValue('270');
      expect((await omni.obj(id)).fill.angle).toBe(180);
      const pane = omni.pane('fill');
      const trigger = pane.locator('button.field-angle');
      await trigger.click();
      await pane.locator('[data-angle-value="180"]').click();
      expect((await omni.obj(id)).fill.angle).toBe(90);
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');

      const drag = async () => {
        await trigger.click();
        const face = pane.locator('.field-angle-face');
        const rect = await face.boundingBox(), x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        await page.mouse.move(x, y + 44);
        await page.mouse.down();
        await page.keyboard.down('Shift');
        await page.mouse.move(x + 40, y + 20, { steps: 6 });
        await page.keyboard.up('Shift');
        await page.mouse.up();
        expect((await omni.obj(id)).fill.angle).toBe(30);
        await expect(omni.field('fill.angle', 'fill')).toHaveValue('120');
      };
      const history = (await omni.history()).undo;
      await drag();
      await page.keyboard.press('Escape');
      expect((await omni.obj(id)).fill.angle).toBe(90);
      expect((await omni.history()).undo).toBe(history);
      await drag();
      await trigger.click();
      expect((await omni.history()).undo).toBe(history + 1);
      await page.evaluate(() => App.undo());
      expect((await omni.obj(id)).fill.angle).toBe(90);
    });
    test('3.1.fill-5 i controlli del gradiente compaiono solo con i gradienti', async ({ omni }) => {
      await box(omni);
      await omni.setField('fill.type', 'solid', 'fill');
      await expect(omni.pane('fill').locator('[aria-controls="field-color-fill.color2"]')).toBeHidden();
      await omni.setField('fill.type', 'radial', 'fill');
      await expect(omni.pane('fill').locator('[data-visible="gradient"]')).toHaveCount(2); // secondo colore e Scambia, righe proprie
      for (const row of await omni.pane('fill').locator('[data-visible="gradient"]').all()) await expect(row).toBeVisible();
    });
    test('3.1.fill-6 il secondo colore del gradiente ha la stessa palette del primo', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('fill.type', 'linear', 'fill');
      const first = await omni.openPalette('fill.color');
      const colors = await first.evaluateAll(items => items.map(item => item.dataset.paletteColor));
      await omni.key('Escape');
      const second = await omni.openPalette('fill.color2');
      expect(await second.evaluateAll(items => items.map(item => item.dataset.paletteColor))).toEqual(colors);
      const color = colors[3];
      await second.nth(3).click();
      const o = await omni.obj(id);
      expect(o.fill.type).toBe('linear'); expect(o.fill.color2).toBe(color);
      await omni.openPalette('fill.color2');
      await expect(second.nth(3)).toHaveAttribute('aria-pressed', 'true');
      await omni.key('Escape');
      await omni.setField('fill.type', 'solid', 'fill');
      await expect(omni.pane('fill').locator('[aria-controls="field-color-fill.color2"]')).toBeHidden();
    });
    test('Riempimento multiplo: i colori e l’opacità agiscono solo sulle forme', async ({ omni, page }) => {
      const first = await box(omni);
      await omni.setField('fill.type', 'linear', 'fill');
      const second = (await omni.drawShape(330, 210, 80, 60)).id;
      await omni.setField('fill.type', 'none', 'fill');
      const line = await omni.drawLine({ x: 70, y: 310 }, { x: 260, y: 360 });
      const lineFill = (await omni.obj(line.id)).fill;
      await page.evaluate(ids => App.select(ids, false, { raw: true }), [line.id, first, second]);
      await omni.choosePaletteColor('fill.color', '#007aff');
      expect((await omni.obj(first)).fill).toMatchObject({ type: 'linear', color: '#007aff' });
      expect((await omni.obj(second)).fill).toMatchObject({ type: 'solid', color: '#007aff' });
      const slider = omni.field('fill.opacity', 'fill');
      const track = await slider.boundingBox();
      await slider.click({ position: { x: 8 + (track.width - 16) * 0.4, y: track.height / 2 } });
      expect((await omni.obj(first)).fill.opacity).toBe(0.4);
      expect((await omni.obj(second)).fill.opacity).toBe(0.4);
      await omni.setField('fill.type', 'linear', 'fill');
      await omni.pane('fill').locator('button.field-angle').click();
      await omni.pane('fill').locator('[data-angle-value="270"]').click();
      expect((await omni.obj(first)).fill.angle).toBe(180);
      expect((await omni.obj(second)).fill.angle).toBe(180);
      expect((await omni.obj(line.id)).fill).toEqual(lineFill);
    });
    test('3.1.fill-7 opacità del riempimento: cursore a 100 % senza valore; 40 % si vede nel disegno, solo sul riempimento; nascosto senza riempimento; ⌘Z', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.setField('fill.type', 'solid', 'fill');
      await omni.choosePaletteColor('fill.color', '#ff3b30');
      // senza valore (forme e file di prima): opaco
      expect((await omni.obj(id)).fill.opacity).toBeUndefined();
      await expect(omni.field('fill.opacity', 'fill')).toHaveValue('1');
      await expect(omni.pane('fill').locator('[data-visible="filled"] output[data-pct]')).toHaveText('100 %');
      await omni.setField('fill.opacity', 0.4, 'fill');
      expect((await omni.obj(id)).fill.opacity).toBe(0.4);
      await expect(omni.pane('fill').locator('[data-visible="filled"] output[data-pct]')).toHaveText('40 %');
      const hit = omni.svg(id).locator('path.hit');
      await expect(hit).toHaveAttribute('fill-opacity', '0.4');
      await expect(hit).toHaveAttribute('fill', '#ff3b30');
      expect(await hit.evaluate(e => getComputedStyle(e).strokeOpacity)).toBe('1');          // il tratto resta pieno
      // anche con un gradiente
      await omni.setField('fill.type', 'linear', 'fill');
      await expect(hit).toHaveAttribute('fill-opacity', '0.4');
      // senza riempimento il cursore non c'è
      await omni.setField('fill.type', 'none', 'fill');
      await expect(omni.pane('fill').locator('[data-visible="filled"]')).toBeHidden();
      await omni.cmd('z'); await omni.cmd('z');
      expect((await omni.obj(id)).fill.opacity).toBe(0.4);
      await omni.cmd('z');
      expect((await omni.obj(id)).fill.opacity).toBeUndefined();
    });
    test('3.1.fill-8 una forma semitrasparente lascia vedere quella sotto; la sua ombra si schiarisce', async ({ omni, page }) => {
      const under = await omni.drawShape(100, 100, 120, 80);
      await omni.setField('fill.type', 'solid', 'fill');
      await omni.choosePaletteColor('fill.color', '#007aff');
      const top = await omni.drawShape(160, 120, 120, 80);
      await omni.setField('fill.type', 'solid', 'fill');
      await omni.choosePaletteColor('fill.color', '#ff3b30');
      await omni.setField('fill.opacity', 0.5, 'fill');
      // il colore dove si sovrappongono: metà rosso, metà blu
      // un punto dentro tutte e due: 20 pt dentro l'angolo in alto a sinistra di quella sopra
      await page.evaluate(() => App.select([]));
      const bb = await omni.svg(top.id).locator('path.hit').boundingBox();
      const shot = await page.screenshot({ clip: { x: bb.x + 20, y: bb.y + 20, width: 4, height: 4 } });
      const rgb = await page.evaluate(async (b64) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
        return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3);
      }, shot.toString('base64'));
      const blended = [127.5, 90.5, 151.5]; // media dei due campioni scelti dalla palette
      rgb.forEach((value, channel) => expect(Math.abs(value - blended[channel])).toBeLessThan(3));
      // l'ombra: la sagoma che la proietta ha la stessa opacità del riempimento
      await page.evaluate((id) => App.select([id]), top.id);
      await omni.setField('shadow.type', 'drop', 'shadow');
      await expect(omni.svg(top.id).locator('g[filter] path').first()).toHaveAttribute('fill-opacity', '0.5');
    });
  });

  test.describe('Tratto', () => {
    for (const t of ['none', 'single', 'double']) {
      test(`3.1.stroke-type-${t}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.setField('stroke.type', t, 'stroke');
        expect((await omni.obj(id)).stroke.type).toBe(t);
      });
    }
    test('3.1.stroke-1 colore', async ({ omni }) => {
      const id = await box(omni);
      await omni.choosePaletteColor('stroke.color', '#af52de');
      expect((await omni.obj(id)).stroke.color).toBe('#af52de');
      expect((await omni.svgHTML(id)).toLowerCase()).toContain('#af52de');
    });
    test('3.1.stroke-2 spessore dal campo numerico', async ({ omni }) => {
      const id = await box(omni);
      await omni.openPane('stroke');
      const f = omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]');
      await f.fill('6'); await f.press('Enter');
      expect((await omni.obj(id)).stroke.width).toBe(6);
      expect(await omni.svgHTML(id)).toMatch(/stroke-width="6"/);
    });
    test('3.1.stroke-3 spessore dal cursore aggiorna anche il campo', async ({ omni }) => {
      const id = await box(omni);
      await omni.openPane('stroke');
      await omni.pane('stroke').locator('button.field-slider').click();
      const slider = omni.pane('stroke').locator('input[type=range][data-k="stroke.width"]');
      await expect(slider).toBeFocused();
      await omni.page.keyboard.press('ArrowRight');
      expect((await omni.obj(id)).stroke.width).toBe(1.5); // passo 0,5
      await expect(omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]')).toHaveValue('1.5');
    });
    test('Tratto: la pista è visibile e trascinare da zero cambia lo spessore', async ({ omni, page }) => {
      const id = await box(omni);
      await omni.setField('[data-k="stroke.width"][type="number"]', 0, 'stroke');
      const pane = omni.pane('stroke');
      await pane.locator('button.field-slider').click();
      const slider = pane.locator('input[type="range"][data-k="stroke.width"]');
      await expect(slider).toBeVisible();
      const track = await slider.evaluate(el => ({
        color: getComputedStyle(el.parentElement, '::before').backgroundColor,
        progressLayer: Number(getComputedStyle(el.parentElement, '::after').zIndex) || 0,
        inputLayer: Number(getComputedStyle(el).zIndex) || 0,
      }));
      expect(track.color).toBe('rgb(211, 211, 216)');
      expect(track.inputLayer).toBeGreaterThan(track.progressLayer);
      const rect = await slider.boundingBox();
      expect(rect.width).toBeGreaterThan(200);
      const y = rect.y + rect.height / 2;
      await page.mouse.move(rect.x + 8, y);
      await page.mouse.down();
      await page.mouse.move(rect.x + rect.width * 0.65, y, { steps: 8 });
      expect((await omni.obj(id)).stroke.width).toBeGreaterThan(10);
      await page.mouse.up();
      const width = (await omni.obj(id)).stroke.width;
      await expect(pane.locator('input[type="number"][data-k="stroke.width"]')).toHaveValue(String(width));
      await page.evaluate(() => App.undo());
      expect((await omni.obj(id)).stroke.width).toBe(0);
    });
    for (const p of ['dash', 'longdash', 'dot', 'dashdot', 'fine', 'solid']) {
      test(`3.1.stroke-pattern-${p}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.setField('stroke.pattern', p, 'stroke');
        expect((await omni.obj(id)).stroke.pattern).toBe(p);
        const html = await omni.svgHTML(id);
        if (p === 'solid') expect(html).not.toMatch(/stroke-dasharray="[1-9]/); else expect(html).toMatch(/stroke-dasharray/);
      });
    }
    test('Tratto: palette, anteprime e modifica relativa nella selezione multipla', async ({ omni, page }) => {
      const shape = await box(omni);
      const line = await omni.drawLine({ x: 70, y: 310 }, { x: 260, y: 360 });
      await page.evaluate(([shape, line]) => {
        App.find(shape).stroke.width = 2;
        App.find(line).stroke.width = 4;
        App.select([shape, line], false, { raw: true });
      }, [shape, line.id]);
      await omni.openPane('stroke');
      const pane = omni.pane('stroke'), color = pane.locator('button.field-color');
      await color.click();
      await expect(pane.locator('.field-popover.field-color button:not([data-palette-color])')).toHaveCount(0);
      await expect(pane.locator('input[type=color]')).toHaveCount(0);
      await page.keyboard.press('ArrowRight');
      const swatch = pane.locator('[data-palette-color]').nth(1);
      await expect(swatch).toBeFocused();
      const value = await swatch.getAttribute('data-palette-color');
      await page.keyboard.press('Enter');
      await expect(color).toBeFocused();
      expect((await omni.obj(shape)).stroke.color).toBe(value);
      expect((await omni.obj(line.id)).stroke.color).toBe(value);
      const pattern = pane.locator('[aria-controls="field-choice-stroke.pattern"]');
      await pattern.click();
      await pane.locator('[data-field-choice="dash"]').click();
      expect((await omni.obj(shape)).stroke.pattern).toBe('dash');
      expect((await omni.obj(line.id)).stroke.pattern).toBe('dash');
      await pane.locator('[data-number-delta="0.5"]').click();
      expect((await omni.obj(shape)).stroke.width).toBe(2.5);
      expect((await omni.obj(line.id)).stroke.width).toBe(4.5);
      await pattern.click();
      await page.keyboard.press('Escape');
      await expect(pattern).toBeFocused();
      await expect(pattern).toHaveAttribute('aria-expanded', 'false');

      const before = (await omni.obj(line.id)).fill;
      await omni.setField('fill.type', 'solid', 'fill');
      expect((await omni.obj(shape)).fill.type).toBe('solid');
      expect((await omni.obj(line.id)).fill).toEqual(before);
    });
    test('3.1.stroke-cap-tolta', async ({ omni }) => {
      await box(omni);
      await expect(omni.pane('stroke').locator('[data-seg-k="stroke.cap"]')).toHaveCount(0);
    });
  });

  test.describe('Testo', () => {
    test('3.1.font-1 famiglia del carattere', async ({ omni }) => {
      const id = await box(omni);
      const pane = await omni.openPane('text');
      const trigger = pane.locator('button.field-font');
      await trigger.press('ArrowDown');
      await omni.page.keyboard.type('Geo');
      await expect(pane.locator('[data-font-choice="Georgia"]')).toBeFocused();
      await omni.page.keyboard.press('Enter');
      await expect(trigger).toBeFocused();
      expect((await omni.obj(id)).font.family).toBe('Georgia');
      expect(await omni.svgHTML(id)).toContain('Georgia');
    });
    test('3.1.font-2 dimensione', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('font.size', 24, 'text');
      expect((await omni.obj(id)).font.size).toBe(24);
      expect(await omni.svgHTML(id)).toMatch(/font-size:24px/);
    });
    test('3.1.font-2b il cursore avanza tra le dimensioni standard', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('font.size', 12, 'text');
      const pane = omni.pane('text');
      await pane.locator('button.field-slider').click();
      const slider = pane.locator('[data-range-values]');
      await expect(slider).toHaveAttribute('aria-valuetext', '12 pt');
      await slider.press('ArrowRight');
      await expect(omni.field('font.size', 'text')).toHaveValue('14');
      expect((await omni.obj(id)).font.size).toBe(14);
    });
    test('3.1.font-3 colore', async ({ omni }) => {
      const id = await box(omni);
      await omni.choosePaletteColor('font.color', '#ff3b30');
      expect((await omni.obj(id)).font.color).toBe('#ff3b30');
    });
    for (const k of ['bold', 'italic', 'underline']) {
      test(`3.1.font-${k} pulsante e ripetizione per disattivare`, async ({ omni }) => {
        const id = await box(omni);
        await omni.openPane('text');
        const b = omni.pane('text').locator(`[data-toggle="font.${k}"]`);
        await b.click();
        expect((await omni.obj(id)).font[k]).toBe(true);
        await expect(b).toHaveClass(/on/);
        await b.click();
        expect((await omni.obj(id)).font[k]).toBeFalsy();
      });
    }
    test('3.1.font-7 scorciatoie ⌘B ⌘I ⌘U sulla selezione', async ({ omni }) => {
      const id = await box(omni);
      await omni.page.locator('#paper').hover();
      await omni.cmd('b'); await omni.cmd('i'); await omni.cmd('u');
      const f = (await omni.obj(id)).font;
      expect([f.bold, f.italic, f.underline]).toEqual([true, true, true]);
    });
    test('3.1.font-8 interlinea in percentuale, salvata come rapporto', async ({ omni }) => {
      const id = await box(omni, 'riga 1\nriga 2');
      await expect(omni.field('font.lineHeight', 'text')).toHaveValue('120');
      await omni.setField('font.lineHeight', 200, 'text');
      await expect(omni.field('font.lineHeight', 'text')).toHaveValue('200');
      expect((await omni.obj(id)).font.lineHeight).toBe(2);
    });
    test('3.1.font-9 Ingrandisci / Riduci (⇧⌘= / ⇧⌘−)', async ({ omni }) => {
      const id = await box(omni);
      const s0 = (await omni.obj(id)).font.size;
      await omni.page.locator('#paper').hover();
      await omni.kb.press(`${MOD}+Shift+Equal`);
      expect((await omni.obj(id)).font.size).toBeGreaterThan(s0);
    });
  });

  test.describe('Posizione del testo', () => {
    for (const v of ['left', 'center', 'right', 'justify']) {
      test(`3.1.textpos-align-${v}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.seg('textAlign', v, 'textPosition');
        expect((await omni.obj(id)).textAlign).toBe(v);
      });
    }
    for (const v of ['top', 'middle', 'bottom']) {
      test(`3.1.textpos-valign-${v}`, async ({ omni }) => {
        const id = await box(omni);
        await omni.seg('vAlign', v, 'textPosition');
        expect((await omni.obj(id)).vAlign).toBe(v);
      });
    }
    test('3.1.textpos-left sposta davvero il testo a sinistra', async ({ omni }) => {
      const id = await box(omni);
      await omni.seg('textAlign', 'center', 'textPosition');
      const c = await omni.textRect(id);
      await omni.seg('textAlign', 'left', 'textPosition');
      const l = await omni.textRect(id);
      expect(l.x).toBeLessThan(c.x - 10);
    });
    test('3.1.textpos-fit "Adatta la forma" ingrandisce la forma al testo', async ({ omni }) => {
      const id = await box(omni, 'Un testo molto lungo che non sta nella forma piccola, anzi proprio no. '.repeat(4));
      await omni.setField('textFit', 'resize', 'textPosition');
      const o = await omni.obj(id);
      expect(o.textFit).toBe('resize');
      expect(o.h, 'altezza adattata al testo').toBeGreaterThan(90);
    });
    test('3.1.textpos-crop "Ritaglia alla forma" nasconde il testo eccedente', async ({ omni }) => {
      const id = await box(omni, 'Un testo molto lungo che esce dalla forma piccola, anzi proprio tanto. '.repeat(4));
      const pane = await omni.openPane('textPosition');
      await pane.locator('button.field-preview').click();
      const selected = pane.locator('[data-field-choice][aria-pressed="true"]');
      await expect(selected).toHaveAttribute('data-field-choice', 'overflow');
      expect(await selected.evaluate(el => getComputedStyle(el, '::before').content)).toBe('none');
      await pane.locator('[data-field-choice="crop"]').click();
      const html = await omni.svgHTML(id);
      const visible = await omni.page.evaluate(id => { const fo = document.querySelector(`#content [data-id="${id}"] foreignObject`), d = fo.querySelector('.og-text'); return { clip: getComputedStyle(fo).overflow + '/' + getComputedStyle(d).overflow, over: d.scrollHeight > d.clientHeight }; }, id);
      expect(visible.over, 'il testo di prova eccede davvero la forma').toBe(true);
      expect(html.includes('clip-path') || /hidden/.test(visible.clip), `il testo eccedente è nascosto (overflow ${visible.clip})`).toBe(true);
    });
    test('3.1.units ogni misura dice la sua unità: geometria nell\'unità dell\'area, ombra in pt, opacità e scala in %', async ({ omni, page }) => {
      await page.evaluate(() => { App.canvas().units = 'mm'; App.changed(); });
      await box(omni);
      await omni.openPane('geometry');
      for (const [k, ax] of [['x', 'X'], ['y', 'Y'], ['w', 'W'], ['h', 'H']]) {
        const num = page.locator(`#inspector [data-geo="${k}"]`).locator('xpath=..');
        await expect(num.locator('[data-pair-prefix]')).toHaveText(ax === 'W' ? 'L' : ax === 'H' ? 'A' : ax);
        await expect(num.locator('.unit')).toHaveText('mm');
      }
      await expect(omni.pane('geometry').locator('.pane-summary')).toContainText('mm');
      await omni.addProperty('shadow'); await omni.openPane('shadow');
      await expect(omni.pane('shadow').locator('output[data-pt]:visible')).toHaveText(['4 pt', '2 pt']);
      await expect(omni.pane('shadow').locator('output[data-pct]:visible').first()).toHaveText(/^\d+ %$/);
      await omni.addProperty('image');
      const image = await omni.openPane('image');
      const chooser = page.waitForEvent('filechooser');
      await omni.cmdButton('setImage');
      await (await chooser).setFiles(ICON);
      await expect(image.locator('[data-file-preview]')).toBeVisible();
      await omni.seg('image.placement', 'natural', 'image');
      const readouts = image.locator('[data-range-value]');
      await expect(readouts).toHaveCount(2);
      await expect(readouts).toHaveText([/^\d+ %$/, /^\d+(?:,\d+)? %$/]);
      // nomi e riepiloghi in italiano
      await expect(omni.heading()).toContainText('Rettangolo');
    });
    test('3.1.textpos-wrap disattivare "A capo" mette il testo su una riga', async ({ omni }) => {
      const id = await box(omni, 'parole parole parole parole parole parole parole');
      const before = (await omni.textRect(id)).lines;
      expect(before, 'con "A capo" il testo va su più righe').toBeGreaterThan(1);
      await omni.setField('wrap', false, 'textPosition');
      expect((await omni.obj(id)).wrap).toBe(false);
      expect((await omni.textRect(id)).lines, 'senza "A capo" una sola riga').toBe(1);
    });
  });

  test.describe('Connessioni', () => {
    test('3.1.conn-1 "Consenti collegamenti" disattivato impedisce di collegare linee', async ({ omni }) => {
      const id = await box(omni);
      await omni.setField('allowConnections', false, 'connections');
      const l = await omni.drawLine(id, { x: 500, y: 400 });
      expect(l.from ?? null, 'la linea non si collega alla forma').toBeNull();
    });
    test('3.1.conn-2 "Consenti etichette": la forma trascinata su una linea ne diventa etichetta', async ({ omni }) => {
      const l = await omni.drawLine({ x: 60, y: 400 }, { x: 460, y: 400 });
      const s = await omni.drawShape(100, 100, 60, 30);
      await omni.setField('labelLines', true, 'connections');
      const c = await omni.center(s.id), target = await omni.linePoint(l.id, 0.5);
      await omni.dragScreen(c, target);
      const o = await omni.obj(s.id), line = await omni.obj(l.id);
      const attached = o.labelOf || o.attachedTo || o.labelLine || line.labelShape;
      if (o.labelLines && !attached) nonImpl('l\'opzione viene salvata (labelLines=true) ma trascinare la forma sulla linea non la aggancia come etichetta');
      expect(attached, 'la forma diventa etichetta della linea').toBeTruthy();
    });
  });
});

test.describe('3.2 Proprietà aggiuntive della forma', () => {
  test('3.2.1 + Ombra aggiunge la sezione e applica un\'ombra', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('shadow');
    await expect(omni.pane('shadow')).toBeVisible();
    expect((await omni.obj(id)).shadow.type).toBe('drop');
    expect(await omni.svgHTML(id)).toMatch(/filter|shadow/);
  });
  test('3.2.2 Ombra: davanti, colore, raggio, distanza, angolo, opacità', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('shadow');
    await omni.setField('shadow.type', 'front', 'shadow');
    await omni.choosePaletteColor('shadow.color', '#007aff');
    await omni.setField('shadow.blur', 10, 'shadow');
    await omni.setField('shadow.distance', 5, 'shadow');
    await omni.setField('[data-k="shadow.angle"][type="number"]', 200, 'shadow');
    await omni.setField('shadow.opacity', 0.8, 'shadow');
    expect((await omni.obj(id)).shadow).toMatchObject({ type: 'front', color: '#007aff', blur: 10, distance: 5, angle: 110, opacity: 0.8 });
  });
  test('3.2.3 Ombra "Nessuna" la rimuove', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('shadow');
    await omni.setField('shadow.type', 'none', 'shadow');
    expect((await omni.obj(id)).shadow.type).toBe('none');
  });
  test('3.2.4 + Immagine: Scegli immagine… carica un file e conserva il box', async ({ omni, page }) => {
    const id = await box(omni);
    await omni.addProperty('image');
    const pane = await omni.openPane('image');
    await expect(pane.locator('[data-file-name]')).toHaveText('Nessuna immagine');
    await expect(pane.locator('[data-cmd="removeImage"]')).toBeHidden();
    const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
    await omni.cmdButton('setImage');
    const fc = await chooser;
    if (!fc) { expect(fc, 'Scegli immagine… apre il selettore file').toBeTruthy(); return; }
    await fc.setFiles(ICON);
    await expect.poll(async () => !!(await omni.obj(id)).image).toBe(true);
    const o = await omni.obj(id);
    expect([o.x, o.y, o.w, o.h]).toEqual([120, 120, 160, 90]);
    await expect(omni.svg(id).locator('image')).toHaveCount(1);
    await expect(pane.locator('[data-file-preview]')).toBeVisible();
    await expect(pane.locator('[data-file-name]')).toHaveText('icon.png');
    expect(o.image.name).toBe('icon.png');
  });
  test('3.2.5 Immagine: posizionamento, opacità, scala, rimozione', async ({ omni, page }) => {
    const id = await box(omni);
    await omni.addProperty('image'); await omni.openPane('image');
    const chooser = page.waitForEvent('filechooser');
    await omni.cmdButton('setImage'); await (await chooser).setFiles(ICON);
    await expect.poll(async () => !!(await omni.obj(id)).image).toBe(true);
    const pane = omni.pane('image');
    const stretch = pane.locator('[data-seg-k="image.placement"] [data-v="stretch"]');
    await expect(stretch).toHaveAttribute('aria-pressed', 'true');
    await expect(pane.locator('[data-k="image.scale"]')).toBeHidden();
    await stretch.press('ArrowRight');
    expect((await omni.obj(id)).image.placement).toBe('tile');
    await omni.seg('image.placement', 'natural', 'image');
    expect((await omni.obj(id)).image.placement).toBe('natural');
    await omni.setField('image.opacity', 0.5, 'image');
    await omni.setField('image.scale', Math.log10(2), 'image'); // the slider is logarithmic
    const im = (await omni.obj(id)).image;
    expect(im.opacity).toBe(0.5); expect(im.scale).toBeCloseTo(2, 3);
    await expect(pane.locator('[data-range-value="image.opacity"]')).toHaveText('50 %');
    await expect(pane.locator('[data-range-value="image.scale"]')).toHaveText('200 %');
    await pane.locator('[data-range-value="image.scale"]').click();
    const editor = pane.locator('.img-zoom [data-range-edit]');
    await editor.fill('125'); await editor.press('Enter');
    expect((await omni.obj(id)).image.scale).toBe(1.25);
    await omni.cmdButton('fitImage');
    const o = await omni.obj(id);
    expect(o.image.scale).toBeCloseTo(Math.min(o.w / o.image.nw, o.h / o.image.nh), 6);
    await omni.cmdButton('removeImage');
    expect((await omni.obj(id)).image ?? null).toBeNull();
  });
  test('3.2.5b Immagine: trascinamento su File, nome conservato e un passo di Annulla', async ({ omni, page }) => {
    const id = await box(omni);
    const pane = await omni.openPane('image');
    const dataTransfer = await page.evaluateHandle(async () => {
      const file = new File([await (await fetch('/assets/icon.png')).blob()], 'Logo di prova.png', { type: 'image/png' });
      const data = new DataTransfer();
      data.items.add(file);
      return data;
    });
    const before = (await omni.history()).undo;
    const invalid = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(new File(['testo'], 'documento.txt', { type: 'text/plain' }));
      return data;
    });
    await pane.locator('[data-file-info]').dispatchEvent('drop', { dataTransfer: invalid });
    await expect(pane.locator('[data-file-error]')).toBeVisible();
    expect((await omni.history()).undo).toBe(before);
    await pane.locator('[data-file-info]').dispatchEvent('drop', { dataTransfer });
    await expect(pane.locator('[data-file-name]')).toHaveText('Logo di prova.png');
    expect((await omni.history()).undo).toBe(before + 1);
    expect(await omni.reopen()).toBe(true);
    await page.evaluate(id => App.select([id]), id);
    await omni.openPane('image');
    await expect(pane.locator('[data-file-name]')).toHaveText('Logo di prova.png');
  });
  test('3.2.6 + Magneti: Otto punti / Nessuno', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('magnets');
    await omni.setField('magnets', '8', 'magnets');
    expect(String((await omni.obj(id)).magnets)).toBe('8');
    await omni.setField('magnets', '0', 'magnets');
    expect(String((await omni.obj(id)).magnets)).toBe('0');
  });
  test('3.2.7 + Link e azioni: Apri link con URL', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('action');
    await omni.setField('action.type', 'url', 'action');
    await omni.setField('action.url', 'https://example.org', 'action');
    expect((await omni.obj(id)).action).toMatchObject({ type: 'url', url: 'https://example.org' });
  });
  test('3.2.8 Link e azioni: i campi seguono il tipo di azione', async ({ omni }) => {
    await box(omni);
    await omni.addProperty('action');
    await omni.setField('action.type', 'canvas', 'action');
    await expect(omni.pane('action').locator('[data-k="action.canvas"]')).toBeVisible();
    await expect(omni.pane('action').locator('[data-k="action.url"]')).toBeHidden();
    await omni.setField('action.type', 'layer', 'action');
    await expect(omni.pane('action').locator('[data-k="action.layer"]')).toBeVisible();
  });
  test('3.2.8b Link e azioni: area e livello si scelgono da un menu e il link usa il loro id', async ({ omni, page }) => {
    const id = await box(omni);
    const ids = await page.evaluate(() => { App.addCanvas(); const c2 = App.doc.canvases[1]; App.switchCanvas(0); return { c2: c2.id, l: App.canvas().layers[0].id }; });
    await page.evaluate((oid) => { App.select([oid]); App.render(); }, id);
    await omni.addProperty('action');
    await omni.setField('action.type', 'canvas', 'action');
    const menu = omni.pane('action').locator('[data-k="action.canvas"]');
    expect(await menu.locator('option').count()).toBe(3); // nessuna + due aree
    await omni.setField('action.canvas', ids.c2, 'action');
    expect((await omni.obj(id)).action).toMatchObject({ type: 'canvas', canvas: ids.c2 });
    // rinominata l'area il collegamento regge; eseguendolo si va lì
    await page.evaluate(() => { App.doc.canvases[1].name = 'Altro nome'; });
    await page.evaluate((oid) => App.runAction(App.find(oid)), id);
    expect(await page.evaluate(() => App.canvas().id)).toBe(ids.c2);
    await page.evaluate(() => App.switchCanvas(0));
    await page.evaluate((oid) => { App.select([oid]); App.render(); }, id);
    await omni.setField('action.type', 'layer', 'action');
    await omni.setField('action.layer', ids.l, 'action');
    expect((await omni.obj(id)).action).toMatchObject({ type: 'layer', layer: ids.l });
    await page.evaluate((oid) => App.runAction(App.find(oid)), id);
    expect(await page.evaluate(() => App.canvas().layers[0].visible)).toBe(false);
  });
  test('3.2.9 + Dati oggetto: nome, aggiunta, modifica e rimozione delle coppie', async ({ omni, page }) => {
    const id = await box(omni);
    await omni.addProperty('data');
    await omni.setField('name', 'Nodo A', 'data');
    expect((await omni.obj(id)).name).toBe('Nodo A');
    const pane = omni.pane('data');
    await expect(pane.locator('[data-inspector-placeholder]')).toHaveCount(0);
    await pane.getByRole('button', { name: 'Aggiungi coppia' }).click();
    const row = pane.getByRole('listitem');
    const key = row.getByRole('textbox', { name: 'Chiave' });
    const value = row.getByRole('textbox', { name: 'Valore' });
    await expect(key).toBeFocused();
    await key.fill('owner'); await key.press('Tab');
    await expect(value).toBeFocused();
    await value.fill('Luca'); await value.press('Enter');
    expect((await omni.obj(id)).data).toEqual([{ k: 'owner', v: 'Luca' }]);
    await value.fill('Anna'); await value.press('Tab');
    expect((await omni.obj(id)).data).toEqual([{ k: 'owner', v: 'Anna' }]);
    await row.getByRole('button', { name: 'Togli la coppia 1' }).press('Enter');
    await expect(row).toHaveCount(0);
    expect((await omni.obj(id)).data).toEqual([]);
    await page.locator('#modern-undo').click();
    await expect(value).toHaveValue('Anna');
    expect((await omni.obj(id)).data).toEqual([{ k: 'owner', v: 'Anna' }]);
  });
  test('3.2.10 il nome dell\'oggetto compare nell\'intestazione e in Livelli', async ({ omni, page }) => {
    const id = await box(omni);
    await omni.addProperty('data');
    await omni.setField('name', 'Nodo A', 'data');
    await expect(omni.heading()).toContainText('Nodo A');
    await omni.openPanel('layers');
    await expect(page.locator(`#sb-body .obj-row[data-obj="${id}"]`)).toContainText('Nodo A');
  });
  test('3.2.11 + Note: testo della nota salvato', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('note');
    const f = omni.pane('note').locator('[data-k="notes"]');
    await f.fill('ricordarsi di verificare'); await f.blur();
    expect((await omni.obj(id)).notes).toBe('ricordarsi di verificare');
  });
  test('3.2.12 una proprietà aggiunta sparisce dai chip "Aggiungi"', async ({ omni, page }) => {
    await box(omni);
    await omni.addProperty('shadow');
    await expect(page.locator('[data-add-property="shadow"]')).toHaveCount(0);
  });
  test('3.2.13 le proprietà aggiunte restano dopo aver deselezionato e riselezionato', async ({ omni }) => {
    const id = await box(omni);
    await omni.addProperty('shadow');
    await omni.clickEmpty(); await omni.clickObj(id);
    await expect(omni.pane('shadow')).toBeVisible();
  });
  test('3.2.14 sezioni richiudibili: clic sull\'intestazione apre e chiude', async ({ omni }) => {
    await box(omni);
    const p = omni.pane('stroke');
    const was = await p.evaluate(e => e.classList.contains('collapsed'));
    await p.locator('header').first().click();
    expect(await p.evaluate(e => e.classList.contains('collapsed'))).toBe(!was);
    await p.locator('header').first().click();
    expect(await p.evaluate(e => e.classList.contains('collapsed'))).toBe(was);
  });
  test('3.2.15 ogni modifica dell\'inspector è annullabile con ⌘Z', async ({ omni }) => {
    const id = await box(omni);
    const before = await omni.obj(id);
    await omni.choosePaletteColor('fill.color', '#00c7be');
    await omni.setField('stroke.type', 'double', 'stroke');
    await omni.page.locator('#paper').hover();
    await omni.cmd('z'); await omni.cmd('z');
    const after = await omni.obj(id);
    expect(after.fill.color).toBe(before.fill.color); expect(after.stroke.type).toBe(before.stroke.type);
  });
});
