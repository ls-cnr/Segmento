// 62 Ordine dei box dell'inspector, box uniti, punto piccolo del Multipart (PIANO §62)
import { test, expect } from './support/omni.mjs';

/** I box della selezione, nell'ordine: chiuso = '-', aperto = '+'; poi quelli da aggiungere. */
const boxes = (page) => page.evaluate(() => ({
  shown: [...document.querySelectorAll('#inspector .ins-scroll > .pane')].map(p => p.dataset.pane + (p.classList.contains('collapsed') ? '-' : '+')),
  offered: [...document.querySelectorAll('#add-properties [data-add-property]')].map(b => b.dataset.addProperty),
}));
const parts = (page, box) => page.$$eval(`#inspector .ins-scroll > [data-pane="${box}"] .sub-pane:not([hidden])`, ps => ps.map(p => p.dataset.pane));
// l'inspector si ridisegna al fotogramma dopo: si aspettano due fotogrammi
const pick = (page, id) => page.evaluate(async (id) => { App.select([id]); App.changed(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, id);

test.describe('62 Ordine e unione dei box', () => {
  test('62.1 Forma: ordine, aperti, chiusi e da aggiungere; Posizione e tipografia compare chiusa con Testo', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80); await pick(page, a.id);
    expect(await boxes(page)).toEqual({ shown: ['geometry-', 'shape+', 'stroke+'], offered: ['fill', 'text', 'image', 'shadows', 'magnetsConnections', 'action', 'data', 'note'] });
    await omni.addProperty('text'); await omni.kb.type('Nota'); await omni.key('Escape'); await pick(page, a.id);
    expect((await boxes(page)).shown).toEqual(['geometry-', 'shape+', 'stroke+', 'text+', 'textLayout-']);
    for (const id of ['note', 'magnetsConnections', 'shadows', 'fill', 'data', 'action', 'image']) await omni.addProperty(id);
    expect((await boxes(page)).shown.map(s => s.slice(0, -1))).toEqual(['geometry', 'shape', 'stroke', 'fill', 'text', 'textLayout', 'image', 'shadows', 'magnetsConnections', 'action', 'data', 'note']);
    expect(await parts(page, 'textLayout')).toEqual(['textPosition', 'typography']);
    expect(await parts(page, 'shadows')).toEqual(['shadow', 'textShadow']);
    expect(await parts(page, 'magnetsConnections')).toEqual(['magnets', 'connections']);
    // «+ Ombra» accende quella della forma; quella del testo si accende dal suo menu, con i suoi valori di partenza
    expect((await omni.obj(a.id)).shadow.type).toBe('drop');
    await expect(omni.field('textShadow.type', 'textShadow')).toHaveValue('none');
    await omni.setField('textShadow.type', 'drop', 'textShadow');
    expect((await omni.obj(a.id)).textShadow).toEqual({ type: 'drop', color: '#000000', opacity: 0.5, blur: 3, dx: 1, dy: 2 });
  });

  test('62.2 Connettore: Tratto e Percorso aperti, il resto da aggiungere; con l\'etichetta compaiono Etichetta e Testo', async ({ omni, page }) => {
    const l = await omni.drawLine({ x: 100, y: 100 }, { x: 300, y: 180 }); await pick(page, l.id);
    expect(await boxes(page)).toEqual({ shown: ['stroke+', 'path+'], offered: ['arrowheads', 'label', 'text', 'shadow', 'line-connections', 'data', 'note'] });
    await page.evaluate((id) => { App.find(id).text = 'sì'; App.changed(); }, l.id);
    await expect.poll(async () => (await boxes(page)).shown).toEqual(['stroke+', 'path+', 'label+', 'text+']);
  });

  test('62.3 Testo: Geometria chiusa, Testo aperto; gli altri si aggiungono aperti, nell\'ordine', async ({ omni, page }) => {
    const t = await omni.addText(200, 200, 'Titolo'); await pick(page, t.id);
    expect(await boxes(page)).toEqual({ shown: ['geometry-', 'text+'], offered: ['textLayout', 'outline', 'shadows', 'magnetsConnections', 'action', 'data', 'note'] });
    // senza sagoma: solo l'ombra delle lettere, e il «+» la accende
    await omni.addProperty('shadows');
    expect(await parts(page, 'shadows')).toEqual(['textShadow']);
    const o = await omni.obj(t.id); expect([o.textShadow.type, o.shadow.type]).toEqual(['drop', 'none']);
    await omni.addProperty('outline'); await omni.addProperty('textLayout');
    expect((await boxes(page)).shown).toEqual(['geometry-', 'text+', 'textLayout+', 'outline+', 'shadows+']);
    expect(await parts(page, 'outline')).toEqual(['shape', 'fill', 'stroke']);
    // con una sagoma c'è anche l'ombra della sagoma
    await omni.setField('fill.type', 'solid', 'fill');
    await expect.poll(() => parts(page, 'shadows')).toEqual(['shadow', 'textShadow']);
  });

  test('62.4 Multipart: un box solo con Riempimento e Tratto (e il testo di un\'etichetta); i valori si scrivono; punto piccolo di 7 pt', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const h = App.makeHub(300, 200); App.addObject(h); App.select([h.id]); App.changed(); return h.id; });
    expect(await boxes(page)).toEqual({ shown: ['multipartBox+'], offered: ['data', 'note'] });
    expect(await parts(page, 'multipartBox')).toEqual(['multipart', 'fill', 'stroke']);
    const h = await omni.obj(id); expect([h.w, h.h, h.x + h.w / 2, h.y + h.h / 2]).toEqual([7, 7, 300, 200]);
    await omni.choosePaletteColor('fill.color', '#ff3b30'); await omni.setField('stroke.width', 2, 'stroke');
    expect([(await omni.obj(id)).fill.color, (await omni.obj(id)).stroke.width]).toEqual(['#ff3b30', 2]);
    await page.evaluate((id) => App.setHub(App.find(id), 'style', 'label'), id);
    await expect.poll(() => parts(page, 'multipartBox')).toEqual(['multipart', 'fill', 'stroke', 'text']);
    await expect(page.locator('#ins-heading .inspector-symbol svg')).toHaveCount(1); // un'icona, non la scritta «hub»
  });

  test('62.5 le parti di un box restano aperte, il box si chiude intero; una sezione torna da sola dove non è in un box', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(300, 100, 120, 80);
    await page.evaluate((ids) => { for (const i of ids) { App.find(i).text = 'x'; App.find(i).shadow = { ...App.find(i).shadow, type: 'drop' }; } App.changed(); }, [a.id, b.id]); await pick(page, a.id);
    await omni.openPane('shadows');
    await expect(omni.pane('shadow').locator('.pane-body')).toBeVisible(); await expect(omni.pane('textShadow').locator('.pane-body')).toBeVisible();
    await omni.pane('shadows').locator(':scope > header').click();
    await expect(omni.pane('shadow')).toBeHidden(); await expect(omni.pane('textShadow')).toBeHidden();
    // più forme: lo stesso box unito; una linea: l'ombra da sola
    await page.evaluate((ids) => App.select(ids, false, { raw: true }), [a.id, b.id]);
    await expect.poll(async () => (await boxes(page)).shown).toEqual(['geometry-', 'stroke-', 'fill-', 'text-', 'textLayout-', 'shadows-']);
    expect(await parts(page, 'shadows')).toEqual(['shadow', 'textShadow']);
    const l = await omni.drawLine({ x: 100, y: 300 }, { x: 300, y: 340 }); await page.evaluate((id) => { const o = App.find(id); o.shadow = { ...o.shadow, type: 'drop' }; App.changed(); }, l.id); await pick(page, l.id);
    await expect(page.locator('#inspector .ins-scroll > [data-pane="shadow"]')).toBeVisible();
    await expect(page.locator('#inspector .ins-scroll > [data-pane="shadow"]')).not.toHaveClass(/sub-pane/);
    await pick(page, a.id);
    expect(await parts(page, 'shadows')).toEqual(['shadow', 'textShadow']);
  });

  test('62.6 strumenti Forma, Linea e Testo: i box dello stile iniziale hanno lo stesso ordine', async ({ omni, page }) => {
    await omni.useTool('shape'); expect((await boxes(page)).shown.slice(0, 3)).toEqual(['shape+', 'stroke+', 'fill-']);
    await omni.useTool('line'); expect((await boxes(page)).shown).toEqual(['stroke+', 'path+', 'arrowheads-']);
    await omni.useTool('text'); expect((await boxes(page)).shown).toEqual(['text+', 'textLayout-', 'outline-']);
  });

  test('62.7 le proprietà da aggiungere hanno un nome, mai un identificatore', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), l = await omni.drawLine({ x: 100, y: 300 }, { x: 300, y: 340 });
    for (const id of [a.id, l.id]) {
      await pick(page, id);
      const chips = await page.locator('#add-properties [data-add-property]').evaluateAll(els => els.map(e => [e.dataset.addProperty, e.textContent.replace(/^\+ /, '')]));
      expect(chips.length).toBeGreaterThan(0);
      for (const [key, name] of chips) expect(name, key).not.toBe(key);
    }
    await expect(page.locator('[data-add-property="line-connections"]')).toHaveText('+ Connessioni');
  });
});
