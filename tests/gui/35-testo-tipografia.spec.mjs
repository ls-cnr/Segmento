// 3.9 Proprietà del testo (testo indipendente e testo nelle forme): margini interni, tracking, crenatura delle coppie e
// del font, distorsione con involucro.
import { test, expect, MOD } from './support/omni.mjs';

/** Forma con testo, selezionata. */
async function shapeWithText(omni, page, text = 'AVATAR', extra = {}, box = [100, 100, 240, 120]) {
  const id = await page.evaluate(([text, extra, box]) => {
    const o = App.makeShape(...box); Object.assign(o, { text }, extra);
    if (extra.font) o.font = { ...App.makeShape(0, 0, 1, 1).font, ...extra.font };
    App.addObject(o); App.changed(); App.select([o.id]); return o.id;
  }, [text, extra, box]);
  return id;
}
const exportSVG = (page, id) => page.evaluate((id) => Render.shapeSVG(App.find(id), { svgText: true, find: App.find }), id);
/** Righe (in coordinate locali della forma) dove l'involucro lascia inchiostro: rasterizza il testo esportato. */
const inkRows = (page, id, noClip = false) => page.evaluate(async ([id, noClip]) => {
  const o = App.find(id);
  let body = Render.shapeSVG({ ...o, x: 0, y: 0, rotation: 0, fill: { ...o.fill, type: 'none', color: 'transparent' }, stroke: { ...o.stroke, width: 0 }, shadow: null }, { svgText: true, find: App.find });
  // noClip: the strips are drawn whole, so ink that the shape would cut off shows below it
  if (noClip) body = body.replace(/ clip-path="url\(#[^)]*env-[^)]*\)"/g, '');
  const W = Math.ceil(o.w), H = Math.ceil(o.h) * (noClip ? 2 : 1), k = 2;
  const src = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); await img.decode();
  const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, rows = [];
  for (let y = 0; y < c.height; y++) { let n = 0; for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) n++; rows.push(n); }
  const first = rows.findIndex(n => n), last = rows.length - 1 - [...rows].reverse().findIndex(n => n);
  return { top: first / k, bottom: (last + 1) / k };
}, [id, noClip]);
const tspanXs = (svg) => [...svg.matchAll(/<tspan x="([-\d.]+)"/g)].map(m => +m[1]);

test.describe('3.9 Proprietà del testo', () => {
  test('3.9.1 riquadro Tipografia per forme e testi; margini e distorsione (Comportamento) in Posizione del testo', async ({ omni, page }) => {
    await shapeWithText(omni, page);
    // Tipografia è facoltativa: si aggiunge con il suo "+"
    await expect(omni.pane('typography')).toHaveCount(0);
    await expect(page.locator('[data-add-property="typography"]')).toBeVisible();
    await omni.openPane('typography');
    await expect(omni.pane('typography')).toContainText('Spaziatura (tracking)');
    await expect(omni.pane('typography')).toContainText('Crenatura delle coppie');
    await omni.openPane('textPosition');
    await expect(omni.pane('textPosition')).toContainText('Margini interni');
    // la distorsione è la quinta voce di «Comportamento», in Posizione del testo
    await expect(omni.pane('textPosition').locator('select[data-k="textFit"] option[value="envelope"]')).toHaveText('Distorci nella forma');
    await expect(omni.pane('text')).not.toContainText('Distorsione con involucro');
    const t = await omni.addText(400, 420, 'Testo'); await omni.key('Escape');
    await page.evaluate((id) => App.select([id]), t.id);
    await expect(page.locator('[data-add-property="typography"]')).toBeVisible();
    // le linee non hanno Tipografia
    const l = await omni.drawLine({ x: 100, y: 400 }, { x: 300, y: 400 });
    await page.evaluate((id) => App.select([id]), l.id);
    await expect(omni.pane('typography')).toHaveCount(0);
    await expect(page.locator('[data-add-property="typography"]')).toHaveCount(0);
    await expect(omni.pane('text').getByText('Distorsione con involucro')).toBeHidden();
  });

  test('3.9.2 margini interni: il testo si stacca dal bordo della forma', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'Margini', { textAlign: 'left', vAlign: 'top' });
    const z = await omni.zoom(), box = await omni.svg(id).locator('path.hit').boundingBox();
    let r = await omni.textRect(id);
    expect(r.x - box.x).toBeLessThan(8 * z);                 // predefinito: 4 pt
    await omni.setField('textPaddingX', 20, 'textPosition');
    r = await omni.textRect(id);
    expect(r.x - box.x).toBeGreaterThan(19 * z); expect(r.x - box.x).toBeLessThan(23 * z);
    expect(r.y - box.y).toBeLessThan(8 * z);                 // il verticale resta 4
    await omni.setField('textPaddingY', 30, 'textPosition');
    r = await omni.textRect(id);
    expect(r.x - box.x).toBeLessThan(23 * z);
    expect(r.y - box.y).toBeGreaterThan(29 * z); expect(r.y - box.y).toBeLessThan(33 * z);
    // anche nell'esportazione (testo SVG)
    const svg = await exportSVG(page, id);
    expect(tspanXs(svg)[0]).toBe(20);
    expect(+svg.match(/<tspan x="[-\d.]+" y="([-\d.]+)"/)[1]).toBeGreaterThan(30);
  });

  test('3.9.2b un documento con il vecchio margine unico lo usa in entrambe le direzioni', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'Vecchio', { textAlign: 'left', vAlign: 'top', textPadding: 18 });
    const z = await omni.zoom(), box = await omni.svg(id).locator('path.hit').boundingBox(), r = await omni.textRect(id);
    expect(r.x - box.x).toBeGreaterThan(17 * z); expect(r.y - box.y).toBeGreaterThan(17 * z);
    expect(await page.evaluate((id) => Render.textPad(App.find(id)), id)).toEqual({ x: 18, y: 18 });
    await omni.setField('textPaddingY', 2, 'textPosition');
    expect(await page.evaluate((id) => Render.textPad(App.find(id)), id)).toEqual({ x: 18, y: 2 });
  });

  test('3.9.2c il lucchetto applica lo stesso margine alle due direzioni', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'Margini', { textPadding: 8 });
    const pane = await omni.openPane('textPosition');
    const lock = pane.locator('[data-pair-link]');
    await expect(lock).toHaveAttribute('aria-pressed', 'false');
    await lock.click();
    await expect(lock).toHaveAttribute('aria-pressed', 'true');
    await omni.setField('textPaddingX', 15, 'textPosition');
    expect(await omni.obj(id)).toMatchObject({ textPaddingX: 15, textPaddingY: 15, linkTextPadding: true });
    await lock.click();
    await omni.setField('textPaddingY', 11, 'textPosition');
    expect(await omni.obj(id)).toMatchObject({ textPaddingX: 15, textPaddingY: 11 });
  });

  test('3.9.3 un testo indipendente cresce con i margini', async ({ omni, page }) => {
    const t = await omni.addText(200, 200, 'Titolo'); await omni.key('Escape');
    await page.evaluate((id) => App.select([id]), t.id);
    const before = await omni.obj(t.id);
    await omni.setField('textPaddingX', 12, 'textPosition');
    let after = await omni.obj(t.id);
    expect(after.w - before.w).toBeCloseTo(16, 0); expect(after.h - before.h).toBeCloseTo(0, 0);
    await omni.setField('textPaddingY', 10, 'textPosition');
    after = await omni.obj(t.id);
    expect(after.w - before.w).toBeCloseTo(16, 0); expect(after.h - before.h).toBeCloseTo(12, 0);
  });

  test('3.9.4a il valore della spaziatura si digita nel campo e si annulla; il cursore va da −100 a 300', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'Spaziatura');
    const pane = await omni.openPane('typography');
    const field = pane.locator('input[type="number"][data-k="font.tracking"]');
    await field.fill('137'); await field.press('Enter');
    await expect(field).toHaveValue('137');
    expect((await omni.obj(id)).font.tracking).toBe(137);
    await field.fill('245'); await field.press('Escape');   // Esc rimette il valore di prima
    await expect(field).toHaveValue('137');
    expect((await omni.obj(id)).font.tracking).toBe(137);
    const slider = pane.locator('input[type="range"][data-k="font.tracking"]');
    await expect(slider).toHaveAttribute('min', '-100');
    await expect(slider).toHaveAttribute('max', '300');
    await field.fill('450'); await field.press('Enter');   // il campo accetta oltre il cursore, fino a 500
    expect((await omni.obj(id)).font.tracking).toBe(450);
  });

  test('3.9.4 tracking: allarga o stringe tutte le lettere', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'Spaziatura');
    const w0 = (await omni.textRect(id)).w;
    await omni.setField('font.tracking', 200, 'typography');
    expect((await omni.obj(id)).font.tracking).toBe(200);
    const w1 = (await omni.textRect(id)).w;
    expect(w1 - w0).toBeGreaterThan(9 * .2 * 12 * (await omni.zoom()) - 2);   // 9 spazi in più da 0,2 em
    await omni.setField('font.tracking', -100, 'typography');
    expect((await omni.textRect(id)).w).toBeLessThan(w0);
    // esportazione: una lettera per tspan, a distanze crescenti
    const xs = tspanXs(await exportSVG(page, id));
    expect(xs).toHaveLength('Spaziatura'.length);
  });

  test('3.9.5 crenatura di una coppia dal riquadro: aggiungi, modifica, elimina', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'AVATAR');
    await omni.openPane('typography');
    const w0 = (await omni.textRect(id)).w;
    const pane = omni.pane('typography');
    const list = pane.locator('[data-field-list="kerning-pairs"]');
    await expect(pane.locator('[data-inspector-placeholder]')).toHaveCount(0);
    await list.locator('[data-kern-new]').fill('AV');
    await list.locator('[data-kern-val]').fill('-150');
    await list.getByRole('button', { name: 'Aggiungi coppia' }).click();
    expect((await omni.obj(id)).kernPairs).toEqual({ AV: -150 });
    await expect(omni.svg(id).locator('.og-text span.kern')).toHaveCount(1);
    expect((await omni.textRect(id)).w).toBeLessThan(w0);
    const row = list.getByRole('listitem');
    const pair = row.getByRole('textbox', { name: 'Coppia di lettere' });
    const amount = row.getByRole('spinbutton', { name: 'Crenatura in millesimi di em' });
    await expect(pair).toHaveValue('AV');
    await expect(row.locator('.unit')).toHaveText('‰');
    await amount.fill('-60'); await amount.press('Enter');
    expect((await omni.obj(id)).kernPairs).toEqual({ AV: -60 });
    await pair.fill('TA'); await pair.press('Tab');
    await expect(amount).toBeFocused();
    expect((await omni.obj(id)).kernPairs).toEqual({ TA: -60 });
    await row.getByRole('button', { name: 'Elimina la coppia TA' }).press('Enter');
    expect((await omni.obj(id)).kernPairs).toBeUndefined();
    await expect(row).toHaveCount(0);
    await page.locator('#modern-undo').click();
    await expect(pair).toHaveValue('TA');
    expect((await omni.obj(id)).kernPairs).toEqual({ TA: -60 });
  });

  test('3.9.6 mentre si scrive, ⌃⌥← e ⌃⌥→ tra due lettere regolano quella coppia', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'AVA');
    await page.evaluate((id) => App.beginTextEdit(App.find(id)), id);
    await expect(page.locator('#text-editor')).toBeVisible();
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');   // inizio, poi tra A e V
    await page.keyboard.press('Control+Alt+ArrowLeft'); await page.keyboard.press('Control+Alt+ArrowLeft');
    await page.keyboard.press('Control+Shift+Alt+ArrowLeft');
    expect((await omni.obj(id)).kernPairs).toEqual({ AV: -70 });
    await page.keyboard.press('ArrowRight');                                       // tra V e A
    await page.keyboard.press('Control+Alt+ArrowRight');
    expect((await omni.obj(id)).kernPairs).toEqual({ AV: -70, VA: 10 });
    await page.keyboard.type('X');                                                 // il cursore è rimasto al suo posto
    await omni.key('Escape');
    expect((await omni.obj(id)).text).toBe('AVXA');
    await omni.cmd('z'); await omni.cmd('z');
    expect((await omni.obj(id)).kernPairs).toEqual({ AV: -70 });
  });

  test('3.9.7 la crenatura del font è attiva di base e si può spegnere', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'AVATAR');
    await omni.openPane('typography');
    const cb = omni.pane('typography').locator('[data-k="font.kerning"]');
    await expect(cb).toBeChecked();
    await cb.uncheck();
    expect((await omni.obj(id)).font.kerning).toBe(false);
    expect(await omni.svg(id).locator('.og-text').evaluate(e => getComputedStyle(e).fontKerning)).toBe('none');
    expect(await exportSVG(page, id)).toContain('font-kerning="none"');
  });

  test('3.9.8 involucro: il testo si deforma per riempire la sagoma', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'GONFIA\nCERCHIO', { shape: 'Circle', font: { size: 24, bold: true } }, [100, 100, 200, 200]);
    await omni.setField('textFit', 'envelope', 'textPosition');
    expect((await omni.obj(id)).textEnvelope).toBe(true);
    await expect(omni.svg(id).locator('.og-text')).toHaveCount(0);
    const env = omni.svg(id).locator('.text-envelope');
    await expect(env).toHaveCount(1);
    const strips = await env.locator('clipPath rect').evaluateAll(rs => rs.map(r => ({ x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width') })));
    expect(strips.length).toBeGreaterThan(100);
    // ogni striscia è larga quanto il cerchio a quell'altezza (meno i margini)
    for (const s of strips) {
      const dy = s.y + 1 - 100, half = Math.sqrt(Math.max(0, 100 * 100 - dy * dy));
      expect(s.x + 1).toBeGreaterThanOrEqual(100 - half + 4 - 2);
      expect(s.x + s.w - 1).toBeLessThanOrEqual(100 + half - 4 + 2);
    }
    const mid = strips[Math.floor(strips.length / 2)];
    expect(mid.w - 2).toBeGreaterThan(185);
    // il testo arriva fino in cima e in fondo
    const ink = await inkRows(page, id);
    expect(ink.top).toBeLessThan(6); expect(ink.bottom).toBeGreaterThan(194);
  });

  test('3.9.8b involucro: le lettere senza maiuscole riempiono la forma, senza spazio sopra né tagli sotto', async ({ omni, page }) => {
    // «prova»: occhio medio in alto, discendente della p in basso; senza margini interni
    const id = await shapeWithText(omni, page, 'prova', { textEnvelope: true, textPadding: 0, font: { size: 36 } }, [100, 100, 200, 160]);
    const ink = await inkRows(page, id);
    expect(ink.top).toBeLessThan(3);                 // nessuno spazio bianco sopra
    expect(ink.bottom).toBeGreaterThan(157);         // la p arriva in fondo
    expect((await inkRows(page, id, true)).bottom).toBeLessThan(163);   // e non è tagliata: nulla oltre il fondo
    const big = await shapeWithText(omni, page, 'AVA', { textEnvelope: true, textPadding: 0 }, [400, 100, 200, 160]);
    const ink2 = await inkRows(page, big);
    expect(ink2.top).toBeLessThan(3); expect(ink2.bottom).toBeGreaterThan(157);
  });

  test('3.9.8c con l\'involucro la dimensione del font è disattivata', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'GONFIO');
    await omni.openPane('text');
    const size = omni.pane('text').locator('[data-k="font.size"]').first();
    await expect(size).toBeEnabled();
    await omni.setField('textFit', 'envelope', 'textPosition');
    await expect(size).toBeDisabled();
    await omni.setField('textFit', 'overflow', 'textPosition');
    await expect(size).toBeEnabled();
    expect((await omni.obj(id)).textEnvelope).toBeUndefined();
  });

  test('3.9.9 involucro con margini, nell\'esportazione e dopo il salvataggio', async ({ omni, page }) => {
    const id = await shapeWithText(omni, page, 'ESAGONO', { shape: 'Hexagon', textEnvelope: true, textPaddingX: 25, textPaddingY: 15, font: { tracking: 50 }, kernPairs: { GO: -40 } }, [100, 100, 260, 160]);
    const rects = await omni.svg(id).locator('.text-envelope clipPath rect').evaluateAll(rs => rs.map(r => +r.getAttribute('y')));
    expect(Math.min(...rects)).toBeCloseTo(15, 0);
    // a metà altezza l'esagono è largo 260: la striscia lascia 25 per lato
    const xs = await omni.svg(id).locator('.text-envelope clipPath rect').evaluateAll(rs => rs.map(r => [+r.getAttribute('x') + 1, +r.getAttribute('width') - 2]));
    const widest = xs.reduce((a, b) => b[1] > a[1] ? b : a);
    expect(widest[0]).toBeGreaterThanOrEqual(24.5); expect(widest[0]).toBeLessThan(27); expect(widest[1]).toBeGreaterThan(205); expect(widest[1]).toBeLessThanOrEqual(210.5);
    expect(await exportSVG(page, id)).toContain('class="text-envelope"');
    expect(await omni.reopen('testo.oc')).toBe(true);
    expect(await omni.obj(id)).toMatchObject({ textEnvelope: true, textPaddingX: 25, textPaddingY: 15, kernPairs: { GO: -40 }, font: { tracking: 50 } });
  });
});
