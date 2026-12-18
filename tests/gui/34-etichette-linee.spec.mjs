// 3.8 Etichette delle linee: disposizione Semplice, Ancorata, Direttrice, Lungo il percorso (Arcobaleno, Inclinazione,
// Nastro 3D, Gradini) e lato rispetto alla linea.
import { test, expect, MOD } from './support/omni.mjs';

/** Linea con etichetta, già selezionata con il riquadro Etichetta aperto. */
async function labelled(omni, page, pts, text = 'Etichetta', extra = {}) {
  const id = await page.evaluate(([pts, text, extra]) => {
    const ln = App.makeLine({ ...pts[0] }, { ...pts[pts.length - 1] }, null, null);
    if (pts.length > 2) ln.points = pts.map(p => ({ x: p.x, y: p.y }));
    Object.assign(ln, extra, { text });
    App.addObject(ln); App.changed(); App.select([ln.id]);
    return ln.id;
  }, [pts, text, extra]);
  await omni.openPane('label');
  return id;
}
const mode = (omni) => omni.pane('label').locator('[data-k="labelMode"]');
const label = (page, id) => page.locator(`#content [data-id="${id}"] .line-label`);
const chars = (page, id) => page.$$eval(`#content [data-id="${id}"] .label-char`, els => els.map(e => ({
  ch: e.textContent, x: +e.getAttribute('x'), y: +e.getAttribute('y'), anchor: e.getAttribute('text-anchor'), tf: e.getAttribute('transform') || '',
})));
const rot = (tf) => { const m = /rotate\(([-\d.e]+)/.exec(tf); return m ? +m[1] : null; };
/** Centro dell'etichetta sulla pagina (coordinate del documento). */
const center = (page, id) => page.evaluate((id) => { const b = Render.lineLabelBox(App.find(id), App.find); return { x: b.cx, y: b.cy }; }, id);
const anchor = (page, id) => page.evaluate((id) => Render.labelAnchor(App.find(id), App.find), id);
async function centerOf(loc) { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }

test.describe('3.8 Etichette delle linee', () => {
  test('3.8.1 il riquadro Etichetta offre le disposizioni; Stile e Lato solo lungo il percorso', async ({ omni, page }) => {
    await labelled(omni, page, [{ x: 100, y: 100 }, { x: 400, y: 100 }]);
    const pane = omni.pane('label');
    const trigger = key => pane.locator(`[aria-controls="field-choice-${key}"]`);
    const choices = key => pane.locator(`[id="field-choice-${key}"] [data-field-choice]`);
    const style = trigger('labelPath'), side = trigger('labelSide');
    const placement = trigger('labelMode');
    await expect(placement).toHaveText('Al centro della linea');
    await expect(style).toBeHidden();
    await expect(side).toBeHidden();
    await placement.press('ArrowDown');
    await expect(choices('labelMode')).toHaveText(['Al centro della linea', 'Ancorata', 'Direttrice', 'Lungo il percorso']);
    await expect(choices('labelMode').first()).toBeFocused();
    expect(await choices('labelMode').locator('svg').count()).toBe(0);
    await page.keyboard.press('l');
    await expect(choices('labelMode').last()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(mode(omni)).toHaveValue('path');
    await expect(placement).toHaveAttribute('aria-expanded', 'false');
    await expect(style).toBeVisible();
    await expect(side).toBeVisible();
    await style.click();
    await expect(choices('labelPath')).toHaveText(['Arcobaleno', 'Inclinazione', 'Nastro 3D', 'Gradini']);
    await page.keyboard.press('Escape');
    await side.click();
    await expect(choices('labelSide')).toHaveText(['Sopra la linea', 'Sulla linea', 'Sotto la linea']);
    await choices('labelSide').last().click();
    await expect(pane.locator('[data-k="labelSide"]')).toHaveValue('below');
  });

  test('3.8.2 Semplice: come prima, orizzontale al centro della linea', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 100 }, { x: 300, y: 300 }]);
    await expect(label(page, id)).toHaveAttribute('transform', /^translate\([^)]*\)$/);
    const c = await center(page, id);
    expect(c.x).toBeCloseTo(200, 1); expect(c.y).toBeCloseTo(200, 1);
  });

  test('3.8.3 Ancorata: ruota con la linea e la segue mantenendo la distanza', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 100 }, { x: 300, y: 300 }]);
    await mode(omni).selectOption('pinned');
    await expect(label(page, id)).toHaveAttribute('transform', /rotate\(45(\.0+)?\)/);
    const a0 = await anchor(page, id), c0 = await center(page, id), d0 = Math.hypot(c0.x - a0.x, c0.y - a0.y);
    expect(d0).toBeGreaterThan(5);                   // sopra la linea, non sopra il tratto
    // la linea cambia forma: l'etichetta segue con la stessa distanza e lo stesso orientamento rispetto alla linea
    await page.evaluate((id) => { const o = App.find(id); o.points[1] = { x: 500, y: 100 }; App.changed(); }, id);
    const a1 = await anchor(page, id), c1 = await center(page, id);
    expect(Math.hypot(c1.x - a1.x, c1.y - a1.y)).toBeCloseTo(d0, 1);
    expect(c1.y).toBeLessThan(a1.y);                 // resta dalla stessa parte (sopra)
    await expect(label(page, id)).toHaveAttribute('transform', /^translate\([^)]*\)$/);   // linea orizzontale: testo dritto
    // trascinando l'etichetta cambia la distanza
    await omni.dragScreen(await centerOf(label(page, id)), await omni.pt(c1.x, c1.y - 30));
    const c2 = await center(page, id), a2 = await anchor(page, id);
    expect(a2.y - c2.y).toBeCloseTo(a1.y - c1.y + 30, 0);
  });

  test('3.8.4 il rombo sposta il punto di ancoraggio lungo la linea e si aggancia ai vertici', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 300 }, { x: 300, y: 100 }, { x: 500, y: 300 }]);
    await mode(omni).selectOption('pinned');
    const h = page.locator('#overlay [data-handle="label-anchor"]');
    await expect(h).toHaveCount(1);
    const A = await anchor(page, id);
    expect(A.x).toBeCloseTo(300, 0); expect(A.y).toBeCloseTo(100, 0);   // metà = il vertice
    await omni.dragScreen(await centerOf(h), await omni.pt(150, 250));
    let o = await omni.obj(id);
    expect(o.labelPosition).toBeCloseTo(.125, 2);
    await omni.dragScreen(await centerOf(h), await omni.pt(296, 106));   // vicino al vertice: si aggancia
    o = await omni.obj(id);
    expect(o.labelPosition).toBeCloseTo(.5, 3);
  });

  test('3.8.5 Direttrice: il testo resta dove è, la direttrice segue la linea', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 300, 100, 60), b = await omni.drawShape(500, 300, 100, 60);
    await omni.useTool('line'); await omni.drag(150, 330, 550, 330);
    const ln = await omni.last(); await omni.key('Escape');
    await page.evaluate((id) => { App.find(id).text = 'Nota'; App.changed(); App.select([id]); }, ln.id);
    await omni.openPane('label');
    await mode(omni).selectOption('leader');
    const c0 = await center(page, ln.id);
    await omni.dragScreen(await centerOf(label(page, ln.id)), await omni.pt(c0.x - 50, c0.y - 120));
    const c1 = await center(page, ln.id);
    expect(c1.y).toBeCloseTo(c0.y - 120, 0);
    const leader = page.locator(`#content [data-id="${ln.id}"] .label-leader path`);
    await expect(leader).toHaveCount(1);
    // si sposta una forma collegata: il testo resta fermo, la direttrice arriva al nuovo punto di ancoraggio
    await omni.clickEmpty(); await omni.dragObj(b.id, 0, 150);
    const c2 = await center(page, ln.id), A = await anchor(page, ln.id);
    expect(c2).toEqual(c1);
    const d = await leader.getAttribute('d'), end = d.trim().split(/[ML ]+/).filter(Boolean).slice(-2).map(Number);
    expect(end[0]).toBeCloseTo(A.x, 1); expect(end[1]).toBeCloseTo(A.y, 1);
    expect(a.id).toBeTruthy();
  });

  test('3.8.6 Direttrice: trascinando o copiando la linea, il testo viaggia con essa', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 200 }, { x: 400, y: 200 }], 'Nota');
    await mode(omni).selectOption('leader');
    const c0 = await center(page, id);
    await page.evaluate((id) => App.select([id]), id);
    await omni.key('ArrowDown');
    expect((await center(page, id)).y).toBeCloseTo(c0.y + 1, 3);
    await omni.cmd('d');
    const copy = (await omni.selection())[0];
    expect(copy).not.toBe(id);
    const cc = await center(page, copy), o = await omni.obj(copy), src = await omni.obj(id);
    expect(cc.x - c0.x).toBeCloseTo(o.points[0].x - src.points[0].x, 3);
  });

  test('3.8.7 Lungo il percorso (Arcobaleno): un carattere per lettera, ruotati come la linea', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 100 }, { x: 300, y: 300 }, { x: 500, y: 100 }], 'Percorso spezzato');
    await mode(omni).selectOption('path');
    const cs = await chars(page, id);
    expect(cs.map(c => c.ch).join('')).toBe('Percorso spezzato');
    const angles = cs.map(c => rot(c.tf));
    expect(angles[0]).toBeCloseTo(45, 0);
    expect(angles[angles.length - 1]).toBeCloseTo(-45, 0);
    // le lettere stanno sopra la linea (dal lato esterno della V)
    expect(cs[0].y).toBeLessThan(cs[0].x);
  });

  test('3.8.8 una linea disegnata da destra a sinistra si legge comunque da sinistra a destra', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 500, y: 200 }, { x: 100, y: 200 }], 'Leggibile');
    await mode(omni).selectOption('path');
    const cs = await chars(page, id);
    expect(cs[0].x).toBeLessThan(cs[cs.length - 1].x);
    for (const c of cs) { expect(Math.abs(rot(c.tf))).toBeLessThan(1e-6); expect(c.y).toBeLessThan(200); }
  });

  test('3.8.9 Inclinazione, Nastro 3D, Gradini: lettere che non ruotano', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 100 }, { x: 400, y: 280 }], 'Montagne russe');
    await mode(omni).selectOption('path');
    const style = omni.pane('label').locator('[data-k="labelPath"]');
    await style.selectOption('skew');
    let cs = await chars(page, id);
    for (const c of cs) { expect(c.tf).toMatch(/skewY\(30\.96\)/); expect(c.tf).not.toMatch(/rotate/); }
    await style.selectOption('ribbon');
    cs = await chars(page, id);
    for (const c of cs) {
      const m = /matrix\(([^)]*)\)/.exec(c.tf).slice(1)[0].split(/[ ,]+/).map(Number);
      expect(m[1]).toBe(0);                          // i bordi orizzontali restano orizzontali
      expect(m[0]).toBeCloseTo(Math.cos(Math.atan2(180, 300)), 2);  // scorciati in prospettiva
    }
    await style.selectOption('stair');
    cs = await chars(page, id);
    for (const c of cs) { expect(c.tf).toBe(''); expect(c.anchor).toBe('start'); }
    for (let i = 1; i < cs.length; i++) expect(cs[i].y).toBeGreaterThan(cs[i - 1].y);   // scalini che scendono con la linea
  });

  test('3.8.10 lo stile Gravità non esiste più: un documento che lo usa mostra Arcobaleno', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 200 }, { x: 400, y: 100 }], 'Vecchio', { labelMode: 'path', labelPath: 'gravity' });
    await expect(page.locator(`#content [data-id="${id}"] .path-label`)).toHaveAttribute('data-label-style', 'rainbow');
    const pane = omni.pane('label');
    await expect(pane.locator('[aria-controls="field-choice-labelPath"]')).toHaveText('Arcobaleno');
    expect(await pane.locator('[data-k="labelPath"] option[value="gravity"]').count()).toBe(0);
  });

  test('3.8.11 Lato: sopra, sulla linea, sotto', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 200 }, { x: 500, y: 200 }], 'Lato');
    await mode(omni).selectOption('path');
    const side = omni.pane('label').locator('[data-k="labelSide"]');
    let cs = await chars(page, id);
    expect(cs[0].y).toBeLessThan(200);
    await side.selectOption('on');
    cs = await chars(page, id);
    expect(cs[0].y).toBeGreaterThan(200); expect(cs[0].y).toBeLessThan(206);   // la linea attraversa le lettere
    await side.selectOption('below');
    cs = await chars(page, id);
    expect(cs[0].y).toBeGreaterThan(210);
  });

  test('3.8.12 lungo il percorso: si trascina lungo la linea, si modifica con doppio clic, si salva, ⌘Z', async ({ omni, page }) => {
    const id = await labelled(omni, page, [{ x: 100, y: 200 }, { x: 500, y: 200 }], 'Sposta');
    await mode(omni).selectOption('path');
    await omni.dragScreen(await centerOf(label(page, id)), await omni.pt(400, 195));
    expect((await omni.obj(id)).labelPosition).toBeGreaterThan(.7);
    await label(page, id).dblclick();
    await expect(page.locator('#text-editor')).toBeVisible();
    await page.keyboard.press(`${MOD}+a`); await page.keyboard.type('Nuovo'); await omni.key('Escape');
    expect((await chars(page, id)).map(c => c.ch).join('')).toBe('Nuovo');
    expect(await omni.reopen('etichette.oc')).toBe(true);
    expect(await omni.obj(id)).toMatchObject({ labelMode: 'path', text: 'Nuovo' });
    await page.evaluate((id) => App.select([id]), id);
    await omni.openPane('label');
    await mode(omni).selectOption('simple');
    await omni.cmd('z');
    expect((await omni.obj(id)).labelMode).toBe('path');
  });
});
