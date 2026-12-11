// 5. Stili, sagome personali (fasi 3 e 4 di docs/ANALISI_PANNELLO_STILI.md): «Salva come sagoma», selettore Forma,
// importazione da SVG e .ocshapes, esportazione, sagome nel documento (.oc 1.1) e nello stile (.ocstyle versione 2);
// inserimento come copia o riferimento con il popup in alto (fase 4).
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
  await omni.pane('shape').locator(`[data-shape="${shape}"]`).click();
  await openShapes(omni);
  await panel(omni.page).locator('[data-sk-action="save-shape"]').click();
  const f = panel(omni.page).locator('[data-sk-shape-name]'); await f.fill(name); await f.press('Enter');
  return s;
}
const svgFile = (name, svg) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
const CORNICE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M10 10 H190 V90 H10 Z M40 30 V70 H160 V30 Z" fill="#c00"/><text x="5" y="5">x</text></svg>';

test.describe('5 Stili — sagome personali', () => {
  test('5.20 Salva come sagoma: una forma diventa una sagoma dello stile e del selettore Forma', async ({ omni, page }) => {
    await openShapes(omni);
    await expect(panel(page).locator('[data-sk-action="save-shape"]'), 'senza una forma selezionata non si salva').toBeDisabled();
    const s = await saveAsShape(omni, 'Stellina');
    await expect(page.locator('#flash')).toContainText('Sagoma «Stellina» salvata');
    expect(await defs(page)).toMatchObject([{ id: 'stellina', name: 'Stellina', parts: [{ geometry: { shape: 'Star' } }] }]);
    expect((await kit(page)).shapes.at(-1)).toBe('sagoma:stellina');
    expect((await omni.obj(s.id)).sagoma, 'la forma di partenza resta una forma libera').toBeUndefined();
    await expect(panel(page).locator('[data-sk-shape="sagoma:stellina"]')).toHaveClass(/custom/);
    // un'altra forma prende la sagoma dal selettore Forma
    const r = await omni.drawShape(300, 100, 80, 50);
    await omni.clickObj(r.id); await omni.openPane('shape');
    const b = omni.pane('shape').locator('[data-sagoma="stellina"]');
    await expect(b).toBeVisible(); await b.click();
    expect(await omni.obj(r.id)).toMatchObject({ shape: 'Star', sagoma: 'stellina' });
    await expect(b).toHaveClass(/\bon\b/);
    await expect(page.locator('#inspector')).toContainText('Stellina');
    // una sagoma inclusa toglie il collegamento
    await omni.pane('shape').locator('[data-shape="Circle"]').click();
    expect((await omni.obj(r.id)).sagoma).toBeUndefined();
    // Annulla: ogni passo uno alla volta, fino a prima del salvataggio
    for (let i = 0; i < 2; i++) await page.locator('#modern-undo').click();
    expect((await omni.obj(r.id)).shape).toBe('Rectangle');
    for (let i = 0; i < 2; i++) await page.locator('#modern-undo').click(); // il disegno della forma, poi il salvataggio
    expect(await page.evaluate(() => App.doc.shapes), 'Annulla toglie la sagoma salvata').toBeUndefined();
    expect((await kit(page)).shapes).not.toContain('sagoma:stellina');
  });

  test('5.21 lo stesso nome chiede Sostituisci e le forme collegate seguono il nuovo contorno', async ({ omni, page }) => {
    await saveAsShape(omni, 'Segnale');
    const r = await omni.drawShape(300, 260, 120, 60);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.pane('shape').locator('[data-sagoma="segnale"]').click();
    const h = await omni.drawShape(100, 400, 80, 50);
    await omni.clickObj(h.id); await omni.pane('shape').locator('[data-shape="Hexagon"]').click();
    await panel(page).locator('[data-sk-action="save-shape"]').click();
    const f = panel(page).locator('[data-sk-shape-name]'); await f.fill('segnale');
    await expect(panel(page).locator('[data-sk-shape-note]')).toContainText('esiste già');
    await expect(panel(page).locator('[data-sk-action="confirm-shape"]')).toHaveText('Sostituisci');
    await panel(page).locator('[data-sk-action="confirm-shape"]').click();
    await expect(page.locator('#flash')).toContainText('sostituita');
    expect((await defs(page)).filter(d => d.id === 'segnale')).toMatchObject([{ name: 'Segnale', parts: [{ geometry: { shape: 'Hexagon' } }] }]);
    expect(await omni.obj(r.id), 'la forma collegata cambia contorno e tiene il suo riquadro').toMatchObject({ shape: 'Hexagon', sagoma: 'segnale', w: 120, h: 60 });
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
    await omni.pane('shape').locator('[data-sagoma="cornice"]').click();
    const o = await omni.obj(r.id);
    expect(o).toMatchObject({ shape: 'Compound', sagoma: 'cornice', keepAspect: true });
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

  test('5.23 .ocshapes: Esporta e Importa; i magneti della sagoma valgono per le linee', async ({ omni, page }) => {
    await saveAsShape(omni, 'Valvola', 'Diamond');
    const dl = page.waitForEvent('download');
    await panel(page).locator('[data-sk-action="export-shapes"]').click();
    const file = await dl;
    expect(file.suggestedFilename()).toBe('Predefinito.ocshapes');
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'));
    expect(json).toMatchObject({ format: 'segmento-shapes', version: 1, shapes: [{ id: 'valvola', name: 'Valvola' }] });
    // in un documento nuovo, una libreria con magneti propri e una sagoma a più parti (non ancora supportata)
    await page.evaluate(() => Documents.newTab());
    await expect(panel(page).locator('[data-sk-action="export-shapes"]'), 'nessuna sagoma personale: niente da esportare').toBeDisabled();
    json.shapes[0].magnets = [[0.5, 0], [0.5, 1]];
    json.shapes.push({ id: 'doppia', name: 'Doppia', parts: [{ geometry: { shape: 'Circle' } }, { geometry: { shape: 'Rectangle' } }] });
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles({ name: 'lib.ocshapes', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.locator('#flash')).toContainText('Sagoma «Valvola» importata');
    await expect(page.locator('#flash')).toContainText('a più parti');
    expect((await defs(page)).map(d => d.id)).toEqual(['valvola']);
    const r = await omni.drawShape(200, 200, 100, 60);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.pane('shape').locator('[data-sagoma="valvola"]').click();
    const mags = await page.evaluate((id) => Model.magnetPoints(App.find(id), App.find).map(p => [Math.round(p.x), Math.round(p.y)]), r.id);
    const o = await omni.obj(r.id);
    expect(mags).toEqual([[Math.round(o.x + o.w / 2), Math.round(o.y)], [Math.round(o.x + o.w / 2), Math.round(o.y + o.h)]]);
  });

  test('5.24 × toglie una sagoma personale: dal documento solo se nessuna forma la usa', async ({ omni, page }) => {
    await saveAsShape(omni, 'Usata');
    await saveAsShape(omni, 'Libera', 'Cloud', [300, 300]);
    await panel(page).locator('[data-sk-shape="sagoma:usata"]').dblclick(); // un riferimento: una forma la usa
    await omni.clickEmpty();
    for (const n of ['usata', 'libera']) {
      const t = panel(page).locator(`[data-sk-shape="sagoma:${n}"]`); await t.hover(); await t.locator('[data-sk-remove-shape]').click();
    }
    expect((await kit(page)).shapes.filter(n => n.startsWith('sagoma:'))).toEqual([]);
    expect((await defs(page)).map(d => d.id), 'la sagoma usata da una forma resta nel documento').toEqual(['usata']);
    await panel(page).locator('[data-sk-action="add-shape"]').click();
    await expect(panel(page).locator('[data-sk-add-shape="sagoma:usata"]'), '+ la propone di nuovo').toBeVisible();
  });

  test('5.25 .oc: le sagome si salvano (formato 1.1) e si rileggono; quelle illeggibili si riparano', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    await panel(page).locator('[data-sk-shape="sagoma:stellina"]').dblclick(); // un riferimento
    const s = { id: (await page.evaluate(() => App.selection[0])) };
    const version = () => page.evaluate(async () => { const zip = OgClone.zipRead(await OgClone.write(App.doc)); return JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('manifest.json')))).formatVersion; });
    expect(await version()).toBe('1.1');
    await omni.reopen();
    expect(await defs(page)).toMatchObject([{ id: 'stellina' }]);
    expect((await omni.obj(s.id)).sagoma).toBe('stellina');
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
    expect((await omni.obj('a')).sagoma).toBe('buona');
    expect(await omni.obj('b'), 'la forma tiene il contorno ma non il collegamento').toMatchObject({ shape: 'Custom' });
    expect((await omni.obj('b')).sagoma).toBeUndefined();
    await expect(page.locator('.open-report')).toContainText('2 sagome personali illeggibili tolte');
    await expect(page.locator('.open-report')).toContainText('1 forme non più collegate');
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
  /* ---------- fase 4: copia o riferimento ---------- */
  const choice = (page) => page.locator('#sagoma-choice');
  const sel = (page) => page.evaluate(() => { const o = App.find(App.selection[0]); return o && JSON.parse(JSON.stringify(o)); });

  test('5.27 doppio clic su una sagoma la inserisce; il popup sceglie Copia o Riferimento e ricorda la scelta', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    const n0 = (await omni.objects()).length, steps = await page.evaluate(() => Model.History.undo.length);
    await panel(page).locator('[data-sk-shape="sagoma:stellina"]').dblclick();
    expect((await omni.objects()).length).toBe(n0 + 1);
    expect(await sel(page), 'la prima volta è un riferimento').toMatchObject({ shape: 'Star', sagoma: 'stellina' });
    await expect(choice(page)).toBeVisible();
    await expect(choice(page)).toContainText('Stellina');
    await expect(choice(page).locator('[data-sg-mode="ref"]')).toHaveAttribute('aria-pressed', 'true');
    await choice(page).locator('[data-sg-mode="copy"]').click();
    const o = await sel(page);
    expect(o.shape).toBe('Star'); expect(o.sagoma, 'Copia toglie il collegamento').toBeUndefined();
    await expect(choice(page).locator('[data-sg-mode="copy"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => Model.History.undo.length), 'cambiare scelta non aggiunge passi di Annulla').toBe(steps + 1);
    // un clic altrove chiude il popup; la scelta resta per il prossimo inserimento
    await omni.clickEmpty();
    await expect(choice(page)).toBeHidden();
    await panel(page).locator('[data-sk-shape="sagoma:stellina"]').dblclick();
    expect((await sel(page)).sagoma, 'la scelta ricordata è Copia').toBeUndefined();
    await expect(choice(page).locator('[data-sg-mode="copy"]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(choice(page), 'anche Esc lo chiude').toBeHidden();
    await page.locator('#modern-undo').click();
    expect((await omni.objects()).length, 'un ⌘Z toglie la forma inserita').toBe(n0 + 1);
    // una sagoma inclusa si inserisce senza popup
    await panel(page).locator('[data-sk-shape="Hexagon"]').dblclick();
    expect((await sel(page)).shape).toBe('Hexagon');
    await expect(choice(page)).toBeHidden();
  });

  test('5.28 trascinare una sagoma dal pannello sul disegno la inserisce dove la si lascia', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    const n0 = (await omni.objects()).length;
    const paper = await page.locator('#paper').boundingBox(), z = await omni.zoom();
    await panel(page).locator('[data-sk-shape="sagoma:stellina"]').dragTo(page.locator('#scroller'), { targetPosition: { x: paper.x - (await page.locator('#scroller').boundingBox()).x + 400 * z, y: paper.y - (await page.locator('#scroller').boundingBox()).y + 300 * z } });
    expect((await omni.objects()).length).toBe(n0 + 1);
    const o = await sel(page);
    expect(o).toMatchObject({ shape: 'Star', sagoma: 'stellina' });
    expect(o.x + o.w / 2).toBeCloseTo(400, -1); expect(o.y + o.h / 2).toBeCloseTo(300, -1);
    await expect(choice(page)).toBeVisible();
  });

  test('5.29 una forma riferita non si modifica: niente Editor punti; «Rendi copia» la scollega', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    await panel(page).locator('[data-sk-shape="sagoma:stellina"]').dblclick();
    const id = (await sel(page)).id;
    await omni.clickEmpty(); await omni.clickObj(id);
    expect(await page.evaluate(() => { App.togglePointEdit(true); return App.pointEdit; }), 'l\'Editor punti non si apre su un riferimento').toBe(false);
    await omni.openPane('shape');
    const box = page.locator('#inspector .sagoma-ref');
    await expect(box).toBeVisible();
    await expect(box).toContainText('Riferimento a «Stellina»');
    await box.locator('[data-sagoma-unlink]').click();
    expect((await omni.obj(id)).sagoma).toBeUndefined();
    await expect(box).toBeHidden();
    expect(await page.evaluate(() => { App.togglePointEdit(true); const on = App.pointEdit; App.togglePointEdit(false); return on; }), 'la copia si modifica').toBe(true);
    await page.locator('#modern-undo').click();
    expect((await omni.obj(id)).sagoma, '«Rendi copia» è un passo di Annulla').toBe('stellina');
  });

  test('5.30 Sostituisci aggiorna i riferimenti e lascia stare le copie', async ({ omni, page }) => {
    await saveAsShape(omni, 'Segno');
    await panel(page).locator('[data-sk-shape="sagoma:segno"]').dblclick();
    const ref = (await sel(page)).id;
    await choice(page).locator('[data-sg-mode="ref"]').click();
    await omni.clickEmpty();
    await panel(page).locator('[data-sk-shape="sagoma:segno"]').dblclick();
    await choice(page).locator('[data-sg-mode="copy"]').click();
    const copy = (await sel(page)).id;
    await omni.clickEmpty();
    const h = await omni.drawShape(100, 400, 80, 50);
    await omni.clickObj(h.id); await omni.openPane('shape'); await omni.pane('shape').locator('[data-shape="Cloud"]').click();
    await panel(page).locator('[data-sk-action="save-shape"]').click();
    const f = panel(page).locator('[data-sk-shape-name]'); await f.fill('Segno'); await f.press('Enter');
    expect((await omni.obj(ref)).shape, 'il riferimento segue la sagoma').toBe('Cloud');
    expect((await omni.obj(copy)).shape, 'la copia no').toBe('Star');
  });

  test('5.31 anche il selettore Forma mostra il popup e rispetta la scelta ricordata', async ({ omni, page }) => {
    await saveAsShape(omni, 'Stellina');
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'copy'));
    const r = await omni.drawShape(300, 260, 120, 60);
    await omni.clickObj(r.id); await omni.openPane('shape');
    await omni.pane('shape').locator('[data-sagoma="stellina"]').click();
    expect((await omni.obj(r.id)).shape).toBe('Star');
    expect((await omni.obj(r.id)).sagoma).toBeUndefined();
    await expect(choice(page).locator('[data-sg-mode="copy"]')).toHaveAttribute('aria-pressed', 'true');
    await choice(page).locator('[data-sg-mode="ref"]').click();
    expect(await omni.obj(r.id), 'Riferimento tiene il riquadro della forma').toMatchObject({ sagoma: 'stellina', w: 120, h: 60 });
    expect(await page.evaluate(() => localStorage.getItem('segmento.sagoma.mode'))).toBe('ref');
  });
});
