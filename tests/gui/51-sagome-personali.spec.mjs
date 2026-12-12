// 5. Stili, sagome personali (fasi 3–5 di docs/ANALISI_PANNELLO_STILI.md): «Salva come sagoma», selettore Forma,
// importazione da SVG e .ocshapes, esportazione, sagome nel documento (.oc 1.1) e nello stile (.ocstyle versione 2);
// inserimento come copia o riferimento con il popup in alto (fase 4); sagome a più parti da un gruppo (fase 5);
// esportazioni (fase 6).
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
    // in un documento nuovo, una libreria con magneti propri e una sagoma a più parti
    await page.evaluate(() => Documents.newTab());
    await expect(panel(page).locator('[data-sk-action="export-shapes"]'), 'nessuna sagoma personale: niente da esportare').toBeDisabled();
    json.shapes[0].magnets = [[0.5, 0], [0.5, 1]];
    json.shapes.push({ id: 'doppia', name: 'Doppia', parts: [{ geometry: { shape: 'Circle' } }, { geometry: { shape: 'Rectangle' } }] });
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles({ name: 'lib.ocshapes', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.locator('#flash')).toContainText('2 sagome importate');
    expect((await defs(page)).map(d => d.id)).toEqual(['valvola', 'doppia']);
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
    const box = page.locator('#inspector .shape-picker + .sagoma-ref');
    await expect(box).toBeVisible();
    await expect(box).toContainText('Riferimento a «Stellina»');
    await omni.barRun('sagoma.unlink');   // «Rendi copia» è nella barra dei Comandi (U3)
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
  /* ---------- fase 5: sagome a più parti ---------- */
  // un semaforo: corpo grigio e tre luci colorate, raggruppati e selezionati
  async function semaforo(page, x = 100, y = 100) {
    return page.evaluate(([x, y]) => {
      App.checkpoint();
      const mk = (dx, dy, w, h, shape, color, text = '') => { const o = App.makeShape(x + dx, y + dy, w, h, 'shape', { shape, text }); o.fill = { ...o.fill, type: 'solid', color }; App.addObject(o); return o.id; };
      const ids = [mk(0, 0, 60, 150, 'Rectangle', '#555555', 'Stop'), mk(10, 10, 40, 40, 'Circle', '#ff3b30'), mk(10, 55, 40, 40, 'Circle', '#ffcc00'), mk(10, 100, 40, 40, 'Circle', '#34c759')];
      App.selection = ids; App.changed();
      return App.groupSelection();
    }, [x, y]);
  }
  async function saveGroup(omni, name) {
    await openShapes(omni);
    await panel(omni.page).locator('[data-sk-action="save-shape"]').click();
    const f = panel(omni.page).locator('[data-sk-shape-name]'); await f.fill(name); await f.press('Enter');
  }
  const groupOf = (page, gid) => page.evaluate((gid) => { const c = App.canvas(), g = Model.groupById(c, gid); return g && { ...JSON.parse(JSON.stringify(g)), parts: Model.groupObjects(c, gid).map(o => ({ id: o.id, shape: o.shape, fill: o.fill.color, text: o.text, x: o.x, y: o.y, w: o.w, h: o.h })) }; }, gid);
  const selGroupId = (page) => page.evaluate(() => Model.groupChain(App.canvas(), App.find(App.selection[0]))[0]);

  test('5.32 Salva come sagoma da un gruppo: una sagoma a più parti con i colori e i testi delle parti', async ({ omni, page }) => {
    await openShapes(omni);
    await semaforo(page);
    await expect(panel(page).locator('[data-sk-action="save-shape"]'), 'con un gruppo selezionato si salva').toBeEnabled();
    await saveGroup(omni, 'Semaforo');
    const [d] = await defs(page);
    expect(d).toMatchObject({ id: 'semaforo', name: 'Semaforo', keepAspect: true });
    expect(d.aspect).toBeCloseTo(60 / 150, 3);
    expect(d.parts.map(p => [p.geometry.shape, p.style.fill.color, p.text])).toEqual([['Rectangle', '#555555', 'Stop'], ['Circle', '#ff3b30', ''], ['Circle', '#ffcc00', ''], ['Circle', '#34c759', '']]);
    expect(d.parts[1].box.map(v => +v.toFixed(3))).toEqual([0.167, 0.067, 0.667, 0.267]);
    expect((await kit(page)).shapes).toContain('sagoma:semaforo');
    await expect(panel(page).locator('[data-sk-shape="sagoma:semaforo"] svg path'), 'l\'icona disegna tutte le parti').toHaveCount(4);
    // non entra nel selettore Forma (non si applica a una forma sola)
    const r = await omni.drawShape(300, 300, 60, 60); await omni.clickObj(r.id); await omni.openPane('shape');
    await expect(omni.pane('shape').locator('[data-sagoma="semaforo"]')).toHaveCount(0);
    // un oggetto complesso non si salva come sagoma
    await page.evaluate(() => App.createDiagram('hierarchical', { x: 300, y: 450 }));
    await expect(panel(page).locator('[data-sk-action="save-shape"]')).toBeDisabled();
  });

  test('5.33 inserita come riferimento è un gruppo chiuso: non si entra nelle parti e non si ricolora', async ({ omni, page }) => {
    await semaforo(page); await saveGroup(omni, 'Semaforo');
    await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'ref'));
    const n0 = (await omni.objects()).length;
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    expect((await omni.objects()).length).toBe(n0 + 4);
    const gid = await selGroupId(page), g = await groupOf(page, gid);
    expect(g).toMatchObject({ name: 'Semaforo', sagoma: 'semaforo' });
    expect(g.parts.map(p => p.fill)).toEqual(['#555555', '#ff3b30', '#ffcc00', '#34c759']);
    expect(g.parts[0].text).toBe('Stop');
    expect(Math.max(...g.parts.map(p => p.h)), 'lato lungo 100 pt').toBeCloseTo(100, 0);
    await expect(page.locator('#sagoma-choice')).toBeVisible();
    await omni.clickEmpty();
    // inspector: titolo della sagoma, solo il riquadro Gruppo, la nota e «Rendi copia»; niente operazioni sulle forme
    await omni.clickObj(g.parts[1].id);
    await expect(page.locator('#inspector .inspector-heading strong, #inspector .ins-heading strong').first()).toHaveText('Semaforo');
    await expect(omni.pane('fill')).toHaveCount(0);
    await expect(omni.pane('group').locator('.sagoma-ref')).toContainText('Riferimento a «Semaforo»');
    await expect(omni.pane('group').locator('[data-shape-ops]')).toBeHidden();
    // un secondo clic non entra nelle parti
    await omni.clickObj(g.parts[1].id);
    expect(await page.evaluate(() => App.focusGroup)).toBeNull();
    expect((await page.evaluate(() => App.selection)).length, 'resta selezionato tutto il gruppo').toBe(4);
    // le modifiche di stile e di testo non toccano le parti
    const steps = await page.evaluate(() => Model.History.undo.length);
    await page.evaluate(() => { App.beginTextEdit(App.find(App.selection[0])); });
    expect(await page.evaluate(() => App.editingId)).toBeNull();
    expect(await page.evaluate((id) => { App.selection = [id]; return App.pointTarget(); }, g.parts[1].id), 'niente Editor punti su una parte').toBeNull();
    expect(await page.evaluate(() => Model.History.undo.length)).toBe(steps);
    // si sposta e si ridimensiona come un tutto
    await omni.clickEmpty(); await omni.clickObj(g.parts[0].id);
    await page.keyboard.press('ArrowRight');
    expect((await groupOf(page, gid)).parts[0].x).toBeCloseTo(g.parts[0].x + 1, 3);
  });

  test('5.34 Copia dà un gruppo normale; «Rendi copia» apre un riferimento', async ({ omni, page }) => {
    await semaforo(page); await saveGroup(omni, 'Semaforo');
    await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'ref'));
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    const gid = await selGroupId(page), steps = await page.evaluate(() => Model.History.undo.length);
    await page.locator('#sagoma-choice [data-sg-mode="copy"]').click();
    expect((await groupOf(page, gid)).sagoma, 'Copia toglie il collegamento al gruppo').toBeUndefined();
    expect(await page.evaluate(() => Model.History.undo.length), 'nello stesso passo di Annulla').toBe(steps);
    await omni.clickEmpty();
    const g = await groupOf(page, gid);
    await omni.clickObj(g.parts[2].id); await omni.clickObj(g.parts[2].id);
    expect(await page.evaluate(() => App.focusGroup), 'nella copia si entra nelle parti').toBe(gid);
    await omni.openPane('fill'); await omni.pane('fill').locator('.swatches i[data-c="#007aff"]').first().click();
    expect((await groupOf(page, gid)).parts[2].fill, 'e la si ricolora').toBe('#007aff');
    // un riferimento diventa copia con «Rendi copia»
    await page.keyboard.press('Escape'); await omni.clickEmpty();
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    await page.locator('#sagoma-choice [data-sg-mode="ref"]').click();
    const gid2 = await selGroupId(page);
    await omni.clickEmpty(); await omni.clickObj((await groupOf(page, gid2)).parts[0].id);
    await omni.barRun('sagoma.unlink');
    expect((await groupOf(page, gid2)).sagoma).toBeUndefined();
    await page.locator('#modern-undo').click();
    expect((await groupOf(page, gid2)).sagoma, '«Rendi copia» è un passo di Annulla').toBe('semaforo');
  });

  test('5.35 Sostituisci ricostruisce i riferimenti a più parti e lascia stare le copie; i due tipi non si scambiano', async ({ omni, page }) => {
    const src = await semaforo(page); await saveGroup(omni, 'Semaforo');
    await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'ref'));
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    const ref = await selGroupId(page); await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'copy'));
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    const copy = await selGroupId(page); await omni.clickEmpty();
    const before = await groupOf(page, ref);
    // il gruppo di partenza perde la luce gialla e viene salvato di nuovo con lo stesso nome
    await page.evaluate((gid) => { const c = App.canvas(), y = Model.groupObjects(c, gid)[2]; App.checkpoint(); for (const l of c.layers) l.objects = l.objects.filter(o => o !== y); App.changed(); App.selection = Model.groupObjects(c, gid).map(o => o.id); App.changed(); }, src);
    await saveGroup(omni, 'Semaforo');
    await expect(panel(page).locator('[data-sk-shape-name]')).toHaveCount(0);
    const after = await groupOf(page, ref);
    expect(after.parts.map(p => p.fill), 'il riferimento ha le parti nuove').toEqual(['#555555', '#ff3b30', '#34c759']);
    expect(after.sagoma).toBe('semaforo');
    const bb = (g) => [Math.min(...g.parts.map(p => p.x)), Math.min(...g.parts.map(p => p.y))];
    expect(bb(after), 'nello stesso posto').toEqual(bb(before));
    expect((await groupOf(page, copy)).parts.length, 'la copia resta com\'era').toBe(4);
    await page.locator('#modern-undo').click();
    expect((await groupOf(page, ref)).parts.length, 'un ⌘Z rimette le parti').toBe(4);
    // una forma sola non sostituisce una sagoma a più parti
    const s = await omni.drawShape(400, 500, 60, 40); await omni.clickObj(s.id);
    await saveGroup(omni, 'Semaforo');
    await expect(page.locator('#flash')).toContainText('è una sagoma a più parti');
    expect((await defs(page))[0].parts.length).toBe(4);
  });

  test('5.36 .oc e .ocshapes: un riferimento a più parti si salva (formato 1.1), si rilegge e si ripara', async ({ omni, page }) => {
    await semaforo(page); await saveGroup(omni, 'Semaforo');
    await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'ref'));
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    const gid = await selGroupId(page);
    await omni.reopen();
    expect(await groupOf(page, gid)).toMatchObject({ sagoma: 'semaforo', name: 'Semaforo' });
    expect((await defs(page))[0].parts).toHaveLength(4);
    // un riferimento a una sagoma che manca torna un gruppo normale, e il resoconto lo dice
    const r = await page.evaluate(async () => {
      const d = JSON.parse(JSON.stringify(App.doc)); d.canvases[0].groups.find(g => g.sagoma).sagoma = 'manca';
      const out = await OgClone.read(await OgClone.write(d));
      return { g: out.doc.canvases[0].groups.find(g => g.name === 'Semaforo' && Model.groupObjects(out.doc.canvases[0], g.id).length === 4), w: out.warnings };
    });
    expect(r.g.sagoma).toBeUndefined();
    expect(JSON.stringify(r.w)).toMatch(/sagom/i);
    // un documento con un solo riferimento a più parti (nessuna forma con sagoma) è comunque 1.1
    const v = await page.evaluate(async () => { const zip = OgClone.zipRead(await OgClone.write(App.doc)); return JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('manifest.json')))).formatVersion; });
    expect(v).toBe('1.1');
    // .ocshapes: esportata e reimportata in un documento nuovo resta a più parti
    await openShapes(omni);
    const dl = page.waitForEvent('download');
    await panel(page).locator('[data-sk-action="export-shapes"]').click();
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(await (await dl).path(), 'utf8'));
    expect(json.shapes.find(d => d.id === 'semaforo').parts).toHaveLength(4);
    await page.evaluate(() => Documents.newTab());
    await openShapes(omni);
    await panel(page).locator('[data-sk-shapes-file]').setInputFiles({ name: 'lib.ocshapes', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
    expect((await defs(page)).find(d => d.id === 'semaforo').parts[3].style.fill.color).toBe('#34c759');
  });
  /* ---------- fase 6: esportazioni ---------- */
  test('5.37 Esportazioni: SVG, PDF ed EPS disegnano le sagome; .graffle le scrive come forme e gruppi normali, con un avviso', async ({ omni, page }) => {
    await semaforo(page); await saveGroup(omni, 'Semaforo');
    await omni.clickEmpty();
    await page.evaluate(() => localStorage.setItem('segmento.sagoma.mode', 'ref'));
    await panel(page).locator('[data-sk-shape="sagoma:semaforo"]').dblclick();
    await omni.clickEmpty();
    // una cornice con il foro come sagoma semplice, inserita come riferimento
    await page.evaluate(() => {
      App.checkpoint();
      const o = App.makeShape(350, 120, 160, 80, 'shape', { shape: 'Compound', polygons: [[[[0, 0], [1, 0], [1, 1], [0, 1]], [[.2, .2], [.2, .8], [.8, .8], [.8, .2]]]] });
      o.fill = { ...o.fill, type: 'solid', color: '#2266cc' }; App.addObject(o); App.selection = [o.id]; App.changed();
    });
    const f = panel(page).locator('[data-sk-shape-name]');
    await panel(page).locator('[data-sk-action="save-shape"]').click(); await f.fill('Cornice'); await f.press('Enter');
    await omni.clickEmpty();
    await panel(page).locator('[data-sk-shape="sagoma:cornice"]').dblclick();
    await omni.clickEmpty();
    const ex = (format) => page.evaluate(async (format) => {
      const [file] = await Exporter.generate({ format, area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: 0.8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] });
      const d = file.data instanceof Blob ? new Uint8Array(await file.data.arrayBuffer()) : typeof file.data === 'string' ? new TextEncoder().encode(file.data) : file.data;
      return { text: new TextDecoder('latin1').decode(d), b64: btoa(Array.from(d, c => String.fromCharCode(c)).join('')), warnings: file.warnings || [] };
    }, format);
    const svg = (await ex('svg')).text;
    for (const c of ['#555555', '#ff3b30', '#ffcc00', '#34c759', '#2266cc']) expect(svg, `SVG: ${c}`).toContain(c);
    expect(svg, 'SVG: il testo della parte').toContain('Stop');
    expect(svg, 'SVG: la cornice ha il foro').toMatch(/d="M[^"]*Z M[^"]*Z"/);
    const pdf = (await ex('pdf')).text;
    expect(pdf.startsWith('%PDF')).toBe(true);
    expect(pdf, 'PDF: il rosso della luce').toMatch(/1 0\.231 0\.188 rg/);
    const eps = (await ex('eps')).text;
    expect(eps, 'EPS: il blu della cornice').toContain('0.133 0.4 0.8 setrgbcolor');
    // .graffle: gruppi e forme normali, con l'avviso; riletto in Segmento il semaforo è un gruppo di 4 forme senza collegamento
    const g = await ex('graffle');
    expect(g.warnings.join(' ')).toContain('Sagome personali: i riferimenti sono diventati forme e gruppi normali');
    const back = await page.evaluate(async (b) => {
      const r = await Graffle.read(Uint8Array.from(atob(b), c => c.charCodeAt(0))), c = r.doc.canvases[0];
      return { groups: (c.groups || []).map(x => ({ name: x.name, sagoma: x.sagoma, fills: Model.groupObjects(c, x.id).map(o => o.fill.color) })), sagome: c.layers.flatMap(l => l.objects).filter(o => o.sagoma).length };
    }, g.b64);
    expect(back.groups.find(x => x.name === 'Semaforo')).toMatchObject({ fills: ['#555555', '#ff3b30', '#ffcc00', '#34c759'] });
    expect(back.groups.every(x => x.sagoma === undefined)).toBe(true);
    expect(back.sagome).toBe(0);
    // il documento non cambia
    expect(await page.evaluate(() => App.canvas().groups.filter(x => x.sagoma).length)).toBe(1);
  });
});
