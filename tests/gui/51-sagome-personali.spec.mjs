// 5. Stili, sagome personali: «Salva sagoma» (barra dei Comandi), selettore Forma, importazione da SVG e .ocshapes,
// sagome nel documento (.oc 1.1) e nello stile (.ocstyle versione 2). Dal dicembre 2026 niente riferimenti: rimandati alla 3.0.
import { test, expect } from './support/omni.mjs';

const panel = (page) => page.locator('#style-panel');
const kit = (page) => page.evaluate(() => JSON.parse(JSON.stringify(StyleKit.kit)));
const defs = (page) => page.evaluate(() => JSON.parse(JSON.stringify(App.doc.shapes || [])));
async function openShapes(omni) {
  await omni.openPanel('styles');
  const h = panel(omni.page).locator('[data-sk-toggle="shapes"]');
  if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
}
// disegna una forma, le dà una sagoma inclusa e la salva come sagoma personale con quel nome
async function saveAsShape(omni, name, shape = 'Star', at = [100, 100]) {
  const s = await omni.drawShape(at[0], at[1], 80, 50);
  await omni.clickObj(s.id); await omni.openPane('shape');
  await omni.chooseShape(shape);
  await omni.barRun('shape.saveAs');
  const f = omni.page.locator('#save-shape-bar [data-ss-name]'); await f.fill(name); await f.press('Enter');
  await openShapes(omni);
  return s;
}
const svgFile = (name, svg) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
const CORNICE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M10 10 H190 V90 H10 Z M40 30 V70 H160 V30 Z" fill="#c00"/><text x="5" y="5">x</text></svg>';

test.describe('5 Stili — sagome personali', () => {
  test('5.20 Salva come sagoma: una forma diventa una sagoma dello stile e del selettore Forma', async ({ omni, page }) => {
    const s = await saveAsShape(omni, 'Stellina');
    await expect(page.locator('#flash')).toContainText('Sagoma «Stellina» salvata');
    expect(await defs(page)).toMatchObject([{ id: 'stellina', name: 'Stellina', parts: [{ geometry: { shape: 'Star' } }] }]);
    expect((await kit(page)).shapes.at(-1)).toBe('sagoma:stellina');
    expect((await omni.obj(s.id)).sagoma, 'la forma di partenza resta una forma libera').toBeUndefined();
    await expect(panel(page).locator('[data-sk-shape="sagoma:stellina"]')).toHaveClass(/custom/);
    // un'altra forma prende la sagoma dal selettore Forma
    const r = await omni.drawShape(300, 100, 80, 50);
    await omni.clickObj(r.id); await omni.openPane('shape');
    const b = (await omni.openShapePicker()).locator('[data-sagoma="stellina"]');
    await expect(b).toBeVisible(); await b.click();
    expect(await omni.obj(r.id)).toMatchObject({ shape: 'Star' });
    expect((await omni.obj(r.id)).sagoma, 'nessun collegamento alla sagoma').toBeUndefined();
    await omni.chooseShape('Circle');
    // Annulla: ogni passo uno alla volta, fino a prima del salvataggio
    for (let i = 0; i < 2; i++) await page.locator('#modern-undo').click();
    expect((await omni.obj(r.id)).shape).toBe('Rectangle');
    for (let i = 0; i < 2; i++) await page.locator('#modern-undo').click(); // il disegno della forma, poi il salvataggio
    expect(await page.evaluate(() => App.doc.shapes), 'Annulla toglie la sagoma salvata').toBeUndefined();
    expect((await kit(page)).shapes).not.toContain('sagoma:stellina');
  });

  test('5.21 lo stesso nome chiede Sostituisci ; le forme già disegnate non cambiano', async ({ omni, page }) => {
    await saveAsShape(omni, 'Segnale');
    const r = await omni.drawShape(300, 260, 120, 60);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.chooseShape('sagoma:segnale');
    const h = await omni.drawShape(100, 400, 80, 50);
    await omni.clickObj(h.id); await omni.chooseShape('Hexagon');
    await omni.barRun('shape.saveAs');
    const bar = page.locator('#save-shape-bar'); await bar.locator('[data-ss-name]').fill('segnale');
    await expect(bar.locator('[data-ss-note]')).toContainText('esiste già');
    await expect(bar.locator('[data-ss-save]')).toHaveText('Sostituisci');
    await bar.locator('[data-ss-save]').click();
    await expect(page.locator('#flash')).toContainText('sostituita');
    expect((await defs(page)).filter(d => d.id === 'segnale')).toMatchObject([{ name: 'Segnale', parts: [{ geometry: { shape: 'Hexagon' } }] }]);
    expect(await omni.obj(r.id), 'la forma già disegnata resta com\'era').toMatchObject({ shape: 'Star', w: 120, h: 60 });
  });

  test('5.22 Importa un SVG: i contorni diventano una sagoma, il resto si perde con un avviso', async ({ omni, page }) => {
    await openShapes(omni);
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('cornice.svg', CORNICE));
    await expect(page.locator('#flash')).toContainText('Sagoma «cornice» importata');
    await expect(page.locator('#flash')).toContainText('Non importati: testi');
    const [d] = await defs(page);
    expect(d).toMatchObject({ id: 'cornice', keepAspect: true, parts: [{ geometry: { shape: 'Compound' } }] });
    expect(d.aspect).toBeCloseTo(180 / 80, 1);
    expect(d.parts[0].geometry.polygons[0], 'il buco resta un contorno a sé').toHaveLength(2);
    const xs = d.parts[0].geometry.polygons.flat(2).map(p => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(0, 2); expect(Math.max(...xs)).toBeCloseTo(1, 2);
    // una forma che la prende tiene le proporzioni della sagoma
    const r = await omni.drawShape(300, 100, 90, 90);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.chooseShape('sagoma:cornice');
    const o = await omni.obj(r.id);
    expect(o).toMatchObject({ shape: 'Compound', keepAspect: true });
    expect(o.w / o.h).toBeCloseTo(d.aspect, 1);
    // un SVG non esegue nulla e un file non valido non cambia niente
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('trappola.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__x=1"><script>window.__y=1</script><circle cx="5" cy="5" r="4" onclick="window.__z=1"/></svg>'));
    await expect(page.locator('#flash')).toContainText('«trappola» importata');
    expect(await page.evaluate(() => [window.__x, window.__y, window.__z])).toEqual([undefined, undefined, undefined]);
    const before = await defs(page);
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('rotto.svg', '<svg><path d='));
    await expect(page.locator('#flash')).toContainText('non si può leggere');
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles({ name: 'altro.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await expect(page.locator('#flash')).toContainText('non è un file di sagome');
    expect(await defs(page)).toEqual(before);
  });

  test('5.23 .ocshapes si importa ancora (le sagome a più parti si saltano); i magneti della sagoma valgono per le linee', async ({ omni, page }) => {
    await openShapes(omni);
    const json = { format: 'segmento-shapes', version: 1, shapes: [{ id: 'valvola', name: 'Valvola', parts: [{ geometry: { shape: 'Diamond' } }] }] };
    json.shapes[0].magnets = [[0.5, 0], [0.5, 1]];
    json.shapes.push({ id: 'doppia', name: 'Doppia', parts: [{ geometry: { shape: 'Circle' } }, { geometry: { shape: 'Rectangle' } }] });
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles({ name: 'lib.ocshapes', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.locator('#flash')).toContainText('Sagoma «Valvola» importata');
    expect((await defs(page)).map(d => d.id)).toEqual(['valvola']);
    const r = await omni.drawShape(200, 200, 100, 60);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.chooseShape('sagoma:valvola');
    const mags = await page.evaluate((id) => Model.magnetPoints(App.find(id), App.find).map(p => [Math.round(p.x), Math.round(p.y)]), r.id);
    const o = await omni.obj(r.id);
    expect(mags).toEqual([[Math.round(o.x + o.w / 2), Math.round(o.y)], [Math.round(o.x + o.w / 2), Math.round(o.y + o.h)]]);
  });

  test('5.24 × toglie una sagoma personale dallo stile e dal documento; le forme disegnate restano', async ({ omni, page }) => {
    await saveAsShape(omni, 'Usata');
    const r = await omni.drawShape(300, 300, 80, 50); await omni.clickObj(r.id); await omni.openPane('shape'); await omni.chooseShape('sagoma:usata');
    const t = panel(page).locator('[data-sk-shape="sagoma:usata"]'); await t.hover(); await t.locator('[data-sk-remove-shape]').click();
    expect((await kit(page)).shapes.filter(n => n.startsWith('sagoma:'))).toEqual([]);
    expect(await defs(page)).toEqual([]);
    expect((await omni.obj(r.id)).shape).toBe('Star');
    await page.locator('#modern-undo').click();
    expect((await defs(page)).map(d => d.id)).toEqual(['usata']);
  });

  test('5.25 .oc: le sagome si salvano (formato 1.1) e si rileggono; quelle illeggibili si riparano', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    const version = () => page.evaluate(async () => { const zip = OgClone.zipRead(await OgClone.write(App.doc)); return JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('manifest.json')))).formatVersion; });
    expect(await version()).toBe('1.1');
    await omni.reopen();
    expect(await defs(page)).toMatchObject([{ id: 'stellina' }]);
    expect((await kit(page)).shapes).toContain('sagoma:stellina');
    await page.evaluate(() => Documents.newTab());
    expect(await version(), 'senza sagome personali il file resta 1.0').toBe('1.0');
    const doc = await page.evaluate(() => {
      const d = Model.newDocument(), l = d.canvases[0].layers[0], base = { ...Model.defaultShapeStyle(), type: 'shape', text: '', x: 50, y: 50, w: 100, h: 80, rotation: 0 };
      d.shapes = [{ id: 'buona', name: 'Buona', parts: [{ geometry: { shape: 'Star' } }] }, { id: 'rotta', name: 'Rotta', parts: [{ geometry: { shape: 'Boh' } }] }, 'x'];
      l.objects.push({ ...base, id: 'a', shape: 'Star', sagoma: 'buona' }, { ...base, id: 'b', shape: 'Custom', points: [[0, 0, 0], [1, 0, 0], [1, 1, 0]], sagoma: 'rotta' });
      return d;
    });
    await omni.openDoc(doc);
    expect((await defs(page)).map(d => d.id)).toEqual(['buona']);
    expect((await omni.obj('a')).shape).toBe('Star'); expect((await omni.obj('a')).sagoma).toBeUndefined();
    expect(await omni.obj('b'), 'la forma tiene il contorno ma non il collegamento').toMatchObject({ shape: 'Custom' });
    expect((await omni.obj('b')).sagoma).toBeUndefined();
    await expect(page.locator('.open-report')).toContainText('2 sagome personali illeggibili tolte');
    await expect(page.locator('.open-report')).toContainText('2 forme o gruppi erano collegati');
  });

  test('5.26 .ocstyle versione 2: lo stile porta con sé le sue sagome personali', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    const dl = page.waitForEvent('download');
    await panel(page).locator('[data-sk-action="menu"]').click(); await panel(page).locator('.sk-menu [data-sk-action="save"]').click();
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(await (await dl).path(), 'utf8'));
    expect(json).toMatchObject({ format: 'segmento-style', version: 2, customShapes: [{ id: 'stellina', name: 'Stellina' }] });
    expect(json.shapes).toContain('sagoma:stellina');
    // un documento nuovo con un'altra sagoma «stellina» diversa: quella dello stile entra con un altro id
    await page.evaluate(() => Documents.newTab());
    await page.evaluate(() => { App.checkpoint(); App.doc.shapes = [{ id: 'stellina', name: 'Altra', keepAspect: false, aspect: 1, parts: [{ id: 'p1', box: [0, 0, 1, 1], geometry: { shape: 'Cloud' }, role: 'body', style: null, text: null }] }]; App.changed(); });
    await omni.openPanel('styles');
    await panel(page).locator('[data-sk-file]').setInputFiles({ name: 's.ocstyle', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.locator('#flash')).toContainText('Predefinito');
    const d = await defs(page);
    expect(d.map(x => [x.id, x.name])).toEqual([['stellina', 'Altra'], ['stellina-2', 'Stellina']]);
    expect((await kit(page)).shapes).toContain('sagoma:stellina-2');
    expect((await kit(page)).shapes).not.toContain('sagoma:stellina');
    await page.locator('#modern-undo').click();
    expect((await defs(page)).length, 'caricare lo stile è un solo passo di Annulla').toBe(1);
    // uno stile versione 1 (senza sagome personali) resta versione 1
    await page.evaluate(() => Documents.newTab());
    const dl2 = page.waitForEvent('download');
    await panel(page).locator('[data-sk-action="menu"]').click(); await panel(page).locator('.sk-menu [data-sk-action="save"]').click();
    const j2 = JSON.parse(await (await import('node:fs/promises')).readFile(await (await dl2).path(), 'utf8'));
    expect(j2.version).toBe(1); expect(j2.customShapes).toBeUndefined();
  });
  /* ---------- dicembre 2026: niente riferimenti, niente inserimento dal pannello (tornano nella 3.0) ---------- */
  test('5.27 dal pannello Stili una sagoma non si trascina sul disegno e il doppio clic non inserisce; niente Esporta né Salva come sagoma', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina'); await openShapes(omni);
    const n0 = (await omni.objects()).length, tile = panel(page).locator('[data-sk-shape="sagoma:stellina"]');
    await tile.dblclick();
    await tile.dragTo(page.locator('#scroller'), { targetPosition: { x: 300, y: 400 } });
    expect((await omni.objects()).length).toBe(n0);
    await expect(panel(page).locator('[data-sk-action="export-shapes"],[data-sk-action="save-shape"]')).toHaveCount(0);
    await expect(panel(page).locator('[data-sk-action="import-shapes"]')).toBeVisible();
    await expect(page.locator('#sagoma-choice')).toHaveCount(0);
  });

  test('5.28 «Salva sagoma» è nella barra, dopo Stile, solo per una forma sola; Annulla ed Esc non salvano', async ({ omni, page }) => {
    const { a, b, link, t } = await omni.scene();
    const ids = () => page.evaluate(() => { CommandBar.render(); return [...CommandBar.state.shown, ...CommandBar.state.more]; });
    await omni.clickObj(a.id);
    const l = await ids();
    expect(l).toContain('shape.saveAs'); expect(l.indexOf('shape.saveAs')).toBe(l.indexOf('format.pasteStyle') + 1);
    for (const sel of [[link.id], [t.id], [a.id, b.id]]) { await page.evaluate((s) => App.select(s), sel); expect(await ids()).not.toContain('shape.saveAs'); }
    await omni.clickEmpty(); await omni.clickObj(a.id);
    const bar = page.locator('#command-bar #save-shape-bar');
    await omni.barRun('shape.saveAs'); await expect(bar).toBeVisible();
    await bar.locator('[data-ss-cancel]').click(); await expect(bar).toBeHidden();
    await omni.barRun('shape.saveAs'); await bar.locator('[data-ss-name]').press('Escape'); await expect(bar).toBeHidden();
    expect(await defs(page)).toEqual([]);
    // un'altra selezione chiude il pannello
    await omni.barRun('shape.saveAs'); await omni.clickObj(b.id); await expect(bar).toBeHidden();
  });

  test('5.29 un file con riferimenti si apre con forme e gruppi normali: stesso contorno, stessi magneti, avviso', async ({ omni, page }) => {
    const doc = await page.evaluate(() => {
      const d = Model.newDocument(), c = d.canvases[0], base = { ...Model.defaultShapeStyle(), type: 'shape', text: '', x: 50, y: 50, w: 100, h: 80, rotation: 0 };
      d.shapes = [{ id: 'valvola', name: 'Valvola', magnets: [[0.5, 0], [0.5, 1]], parts: [{ geometry: { shape: 'Diamond' } }] },
        { id: 'doppia', name: 'Doppia', parts: [{ geometry: { shape: 'Circle' } }, { geometry: { shape: 'Rectangle' } }] }];
      c.groups = [{ id: 'g1', parent: null, name: 'Doppia', sagoma: 'doppia' }];
      c.layers[0].objects.push({ ...base, id: 'a', shape: 'Diamond', sagoma: 'valvola' }, { ...base, id: 'b', x: 250, shape: 'Circle', group: 'g1' }, { ...base, id: 'c', x: 250, shape: 'Rectangle', group: 'g1' });
      return d;
    });
    await omni.openDoc(doc);
    await expect(page.locator('.open-report')).toContainText('ora sono indipendenti');
    const r = await page.evaluate(() => ({ a: JSON.parse(JSON.stringify(App.find('a'))), g: App.canvas().groups[0], enter: Kinds.canGroup(App.canvas().groups[0], 'enter'), point: Kinds.can(App.find('a'), 'pointEdit'),
      mags: Model.magnetPoints(App.find('a'), App.find).map(p => [Math.round(p.x), Math.round(p.y)]) }));
    expect(r.a.shape).toBe('Diamond'); expect(r.a.sagoma).toBeUndefined(); expect(r.g.sagoma).toBeUndefined();
    expect([r.enter, r.point]).toEqual([true, true]);
    expect(r.mags).toEqual([[100, 50], [100, 130]]);
    // salvato e riaperto: i magneti restano, l'avviso no
    await omni.reopen();
    expect(await page.evaluate(() => Model.magnetPoints(App.find('a'), App.find).length)).toBe(2);
    // la sagoma a più parti resta nel documento ma non si propone
    expect((await defs(page)).map(d => d.id)).toContain('doppia');
    expect(await page.evaluate(() => StyleKit.library().includes('sagoma:doppia'))).toBe(false);
  });

  test('5.30 SVG esportato da Segmento e reimportato come sagoma: solo il contorno della forma, senza la cornice dello sfondo', async ({ omni, page }) => {
    // un cerchio con una punta, senza riempimento, come nel file segnalato
    const svg = await page.evaluate(async () => {
      const o = App.makeShape(200, 200, 40, 70, 'shape', { shape: 'Custom', points: [[0, .3, 1], [.5, 0, 1], [1, .3, 1], [.5, 1, 0]], closed: true }); o.fill = { ...o.fill, type: 'none' };
      App.addObject(o); App.select(o.id); App.changed();
      const [f] = await Exporter.generate({ format: 'svg', area: 'selection', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: 0.8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] });
      return typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data instanceof Blob ? await f.data.arrayBuffer() : f.data);
    });
    expect(svg, 'l\'esportazione ha lo sfondo bianco').toMatch(/<rect [^>]*fill="#ffffff"/i);
    await openShapes(omni);
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('puntina.svg', svg));
    await expect(page.locator('#flash')).toContainText('«puntina» importata');
    const [d] = await defs(page);
    expect(d.parts[0].geometry, 'un solo contorno, chiuso').toMatchObject({ shape: 'Custom', closed: true });
    expect(d.aspect).toBeLessThan(0.8);
    // un rettangolo che copre la pagina da solo, o con un bordo, è un contorno
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('solo.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40" fill="#fff"/></svg>'));
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles(svgFile('bordo.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40" fill="#fff" stroke="#000"/><circle cx="40" cy="20" r="9"/></svg>'));
    await expect.poll(async () => (await defs(page)).map(x => [x.id, x.parts[0].geometry.shape])).toEqual([['puntina', 'Custom'], ['solo', 'Custom'], ['bordo', 'Compound']]);
  });
});
