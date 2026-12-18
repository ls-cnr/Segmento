// 10. Computed shape, fase 1 (docs/ANALISI_COMPUTED_SHAPE.md, docs/FORMATO_OGCLONE.md §16): una forma disegnata da
// uno script Lua (wasmoon). Si crea dallo Stencil (preset Torta), si disegna dal risultato salvato, lo script riparte
// solo quando cambiano gli ingressi; il formato .oc diventa 1.1 solo con queste forme; script isolato e limitato.
import { test, expect, MOD } from './support/omni.mjs';
import { readFile, readdir } from 'node:fs/promises';

/** Inserisce il Grafico a torta (come lo strumento Computed) e aspetta il primo risultato. */
async function insertPie(omni, page) {
  await page.evaluate(() => { App.checkpoint(); const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create('pie')); App.addObject(o); App.select(o.id); App.changed(); });
  const o = await omni.last();
  await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
  return o;
}
const cache = (page, id) => page.evaluate((id) => { const c = App.find(id).computedCache; return c && JSON.parse(JSON.stringify(c)); }, id);
/** Un documento con una Computed shape fatta a mano (script dell'utente: in questa fase non si scrive dall'interfaccia). */
const customDoc = (page, sources) => page.evaluate((sources) => {
  const d = Model.newDocument(), l = d.canvases[0].layers[0];
  sources.forEach((src, i) => l.objects.push({ ...Model.defaultShapeStyle(), id: 'cs' + i, type: 'shape', shape: 'Computed', text: '', x: 60 + i * 230, y: 80, w: 200, h: 140, rotation: 0,
    computed: { api: 1, preset: null, source: src, props: {}, data: { columns: [], rows: [] } } }));
  return d;
}, sources);
async function save(page) {
  await page.evaluate(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; });
  const dl = page.waitForEvent('download');
  await page.locator('#modern-save').click();
  return readFile(await (await dl).path());
}
const unpack = (page, buf) => page.evaluate(async (b64) => {
  const b = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), zip = OgClone.zipRead(b), dec = new TextDecoder();
  const text = async (n) => dec.decode(await OgClone.entryBytes(zip.get(n)));
  return { manifest: JSON.parse(await text('manifest.json')), doc: JSON.parse(await text('document.json')) };
}, buf.toString('base64'));

test.describe('10 Computed shape', () => {
  test('10.1 lo Stencil ha il Grafico a torta: doppio clic lo inserisce, lo script lo disegna, l\'inspector lo descrive', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    expect(o.shape).toBe('Computed');
    expect(o.computed).toMatchObject({ api: 1, preset: 'pie', presetVersion: 1, source: null });
    expect(o.computed.data.rows.map(r => r[0])).toEqual(['Ricerca', 'Didattica', 'Progetti', 'Altro']);   // dati d'esempio nella lingua
    const svg = omni.svg(o.id);
    await expect(svg.locator('.computed-body path')).toHaveCount(4);
    await expect(svg.locator('.computed-body text')).toHaveText(['Ricerca 42,0%', 'Didattica 27,0%', 'Progetti 19,0%', 'Altro 12,0%']);
    // i colori sono ruoli: gli spicchi prendono la palette del documento senza i grigi, il bordo degli spicchi è il riempimento
    const fills = await svg.locator('.computed-body path').evaluateAll(ps => ps.map(p => [p.getAttribute('fill'), p.getAttribute('stroke')]));
    expect(fills).toEqual([['#ff3b30', '#ffffff'], ['#ff9500', '#ffffff'], ['#ffcc00', '#ffffff'], ['#34c759', '#ffffff']]);
    await expect(omni.heading()).toContainText('Grafico a torta');
    expect(await omni.panes()).toContain('computed');
    await expect(page.locator('#inspector [data-computed="state"]')).toHaveText('Aggiornata');
    await expect(page.locator('#inspector [data-computed="preset"]')).toHaveText('Grafico a torta');
    expect(await omni.panes()).not.toContain('textPosition');
  });

  test('10.2 il doppio clic non apre la modifica del testo; ⌘Z toglie la forma', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await omni.clickObj(o.id, { clickCount: 2 });
    expect(await page.evaluate(() => App.editingId)).toBeNull();
    await omni.cmd('z');
    expect(await omni.count('all')).toBe(0);
  });

  test('10.3 ridimensionare stira il disegno e lo script lo rifà alla nuova misura; ⌘Z ritrova subito quello di prima', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    const before = await cache(page, o.id);
    await page.evaluate((id) => { App.select(id); }, o.id);
    const h = page.locator('#overlay .handle[data-handle="se"]');
    const box = await h.boundingBox();
    await omni.dragScreen({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, { x: box.x + 120, y: box.y + 60 });
    const after = await omni.obj(o.id);
    expect(after.w).toBeGreaterThan(o.w + 80);
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok');
    await expect.poll(async () => (await cache(page, o.id)).w).toBeCloseTo(after.w, 2);
    expect((await cache(page, o.id)).hash).not.toBe(before.hash);
    await omni.cmd('z');
    expect((await omni.obj(o.id)).w).toBeCloseTo(o.w, 2);
    expect((await cache(page, o.id)).hash).toBe(before.hash);
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok');
  });

  test('10.4 i magneti sono quelli dello script e seguono la forma quando si sposta', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    const local = (await cache(page, o.id)).magnets;
    expect(local).toHaveLength(4);
    const mags = () => page.evaluate((id) => Model.magnetPoints(App.find(id), App.find), o.id);
    let m = await mags();
    expect(m.map(p => [Math.round(p.x - o.x), Math.round(p.y - o.y)])).toEqual(local.map(p => [Math.round(p.x), Math.round(p.y)]));
    await omni.dragObj(o.id, 40, 30);
    const moved = await omni.obj(o.id);
    m = await mags();
    expect(m.map(p => [Math.round(p.x - moved.x), Math.round(p.y - moved.y)])).toEqual(local.map(p => [Math.round(p.x), Math.round(p.y)]));
  });

  test('10.5 cambiando lingua lo script riparte: le percentuali seguono il formato della lingua', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await page.locator('#modern-settings').click();
    await page.locator('#settings-lang').selectOption('en');
    await page.locator('[data-settings-close]').click();
    await expect(omni.svg(o.id).locator('.computed-body text').first()).toHaveText('Ricerca 42.0%');
    await expect(page.locator('#inspector [data-computed="preset"]')).toHaveText('Pie chart');
  });

  test('10.6 Salva scrive il formato 1.1 con la ricetta e il risultato; riaprendo la forma si disegna senza caricare il motore', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    const saved = await cache(page, o.id);
    const bytes = await save(page);
    const z = await unpack(page, bytes);
    expect(z.manifest.formatVersion).toBe('1.1');
    const f = z.doc.canvases[0].layers[0].objects[0];
    expect(f).toMatchObject({ type: 'shape', shape: 'Computed', computed: { api: 1, preset: 'pie', presetVersion: 1 } });
    expect(f.computedCache).toBeUndefined();
    expect(f.cache.computed).toMatchObject({ hash: saved.hash, engine: 'wasmoon-1.16/lua-5.4', w: saved.w, h: saved.h });
    expect(f.cache.computed.items).toHaveLength(4);
    expect(f.cache.computed.labels).toHaveLength(4);
    expect(f.cache.computed.magnets).toHaveLength(4);
    // una pagina nuova, senza il motore: il file si apre e la torta si disegna dal risultato salvato
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
    expect(await page.evaluate(() => !!window.wasmoon)).toBe(false);
    await page.evaluate(async (b64) => App.openBytes(Uint8Array.from(atob(b64), c => c.charCodeAt(0)), null, null, 'torta.oc'), bytes.toString('base64'));
    const id = (await omni.objects())[0].id;
    await expect(omni.svg(id)).toHaveAttribute('data-computed-state', 'ok');
    await expect(omni.svg(id).locator('.computed-body path')).toHaveCount(4);
    expect(await page.evaluate(() => !!window.wasmoon)).toBe(false);
  });

  test('10.7 un documento senza Computed shape resta nel formato 1.0', async ({ omni, page }) => {
    await omni.drawShape(100, 100, 120, 80);
    const z = await unpack(page, await save(page));
    expect(z.manifest.formatVersion).toBe('1.0');
  });

  test('10.8 apertura: una ricetta illeggibile diventa un rettangolo, una ricetta su un\'altra sagoma si toglie, le righe dei dati si sistemano', async ({ omni, page }) => {
    const doc = await page.evaluate(() => {
      const d = Model.newDocument(), l = d.canvases[0].layers[0], base = { ...Model.defaultShapeStyle(), type: 'shape', text: '', x: 50, y: 50, w: 100, h: 80, rotation: 0 };
      l.objects.push({ ...base, id: 'a', shape: 'Computed' });                                                   // senza ricetta
      l.objects.push({ ...base, id: 'b', shape: 'Rectangle', computed: { api: 1, preset: 'pie' } });                // sagoma cambiata
      l.objects.push({ ...base, id: 'c', shape: 'Computed', computed: { api: 1, preset: 'pie', presetVersion: 1, props: {},
        data: { columns: [{ name: 'label', type: 'text' }, { name: 'value', type: 'number' }], rows: [['A', 3, 'x'], ['B']] } } });
      return d;
    });
    await omni.openDoc(doc);
    const objs = await omni.objects();
    expect(objs.find(o => o.id === 'a')).toMatchObject({ shape: 'Rectangle' });
    expect(objs.find(o => o.id === 'a').computed).toBeUndefined();
    expect(objs.find(o => o.id === 'b').computed).toBeUndefined();
    expect(objs.find(o => o.id === 'c').computed.data.rows).toEqual([['A', 3], ['B', null]]);
    await expect(omni.svg('c')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await expect(omni.svg('c').locator('.computed-body path')).toHaveCount(1);
    await expect(page.locator('.open-report')).toContainText('2 Computed shape avevano una ricetta illeggibile');
  });

  test('10.9 lo script è isolato: niente file, sistema, caricamento di codice né string.dump', async ({ omni, page }) => {
    const probe = String.raw`
function render(ctx)
  local out = {}
  for _, n in ipairs({ "io", "os", "require", "load", "loadstring", "dofile", "loadfile", "debug", "collectgarbage", "getmetatable", "print", "coroutine", "_G", "__run" }) do
    out[#out + 1] = n .. "=" .. type(_ENV[n])
  end
  out[#out + 1] = "dump=" .. type(string.dump) .. "/" .. type(("").dump)
  return { items = { { k = "text", x = 4, y = 4, baseline = "top", text = table.concat(out, " ") } } }
end`;
    await omni.openDoc(await customDoc(page, [probe]));
    await expect(omni.svg('cs0')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    const t = await omni.svg('cs0').locator('.computed-body text').textContent();
    expect(t.split(' ').every(x => /=nil(\/nil)?$/.test(x))).toBe(true);
    expect(t).toContain('dump=nil/nil');
  });

  test('10.10 errori: riga dell\'errore, ciclo infinito fermato a 200 ms, troppe primitive; le altre forme continuano a funzionare', async ({ omni, page }) => {
    const bad = 'function render(ctx)\n  local t = nil\n  return t.x\nend';
    const loop = 'function render(ctx)\n  while true do end\nend';
    const many = 'function render(ctx)\n  local t = {}\n  for i = 1, 30000 do t[i] = { k = "rect", x = 0, y = 0, w = 1, h = 1 } end\n  return { items = t }\nend';
    const good = 'function render(ctx)\n  return { items = { { k = "rect", x = 0, y = 0, w = ctx.w, h = ctx.h, fill = "series.1" } } }\nend';
    await omni.openDoc(await customDoc(page, [bad, loop, many, good]));
    for (const id of ['cs0', 'cs1', 'cs2']) await expect(omni.svg(id)).toHaveAttribute('data-computed-state', 'error', { timeout: 10000 });
    await expect(omni.svg('cs3')).toHaveAttribute('data-computed-state', 'ok');
    const msg = (id) => page.evaluate((id) => Computed.status(App.find(id)).error, id);
    expect(await msg('cs0')).toMatch(/^script:3: attempt to index a nil value/);
    expect(await msg('cs1')).toBe('Lo script ha superato 200 ms: forse un ciclo che non finisce?');
    expect(await msg('cs2')).toBe('Lo script ha disegnato più di 20000 primitive.');
    await expect(omni.svg('cs0').locator('.computed-error')).toHaveCount(1);
    await page.evaluate(() => App.select('cs1'));
    await expect(page.locator('#inspector [data-computed="error"]')).toHaveText('Lo script ha superato 200 ms: forse un ciclo che non finisce?');
    await expect(page.locator('#inspector [data-computed="state"]')).toHaveText('Errore');
    await expect(page.locator('#inspector [data-computed="preset"]')).toHaveText('Script personale');
  });

  test('10.11 l\'esportazione SVG contiene il disegno dello script', async ({ omni, page }) => {
    await insertPie(omni, page);
    const EXP = { area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: true, sizes: [{ scale: 100, suffix: '' }] };
    const svg = await page.evaluate(async (opts) => { const f = (await Exporter.generate({ ...opts, format: 'svg' }))[0]; return typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data); }, EXP);
    expect((svg.match(/<path /g) || []).length).toBeGreaterThanOrEqual(4);
    expect(svg).toContain('Ricerca 42,0%');
  });

  test('10.12 script oltre 256 KB e dati oltre 10 000 righe non si eseguono: errore con il limite', async ({ omni, page }) => {
    const long = 'function render(ctx) return { items = {} } end\n' + '-- ' + 'x'.repeat(270 * 1024);
    const doc = await customDoc(page, [long, 'function render(ctx) return { items = {} } end']);
    doc.canvases[0].layers[0].objects[1].computed.data = { columns: [{ name: 'v', type: 'number' }], rows: Array.from({ length: 10001 }, (_, i) => [i]) };
    await omni.openDoc(doc);
    for (const id of ['cs0', 'cs1']) await expect(omni.svg(id)).toHaveAttribute('data-computed-state', 'error', { timeout: 10000 });
    const msg = (id) => page.evaluate((id) => Computed.status(App.find(id)).error, id);
    expect(await msg('cs0')).toBe('Lo script supera 256 KB.');
    expect(await msg('cs1')).toBe('I dati hanno più di 10000 righe.');
  });

  test('10.13 con index.html aperto come file (file://) il motore si carica lo stesso e la torta si disegna', async ({ page }) => {
    await page.goto(new URL('../../index.html', import.meta.url).href);
    await page.waitForFunction(() => window.App?.doc && window.Computed);
    expect(await page.evaluate(() => location.protocol)).toBe('file:');
    const st = await page.evaluate(async () => {
      const o = { ...Model.defaultShapeStyle(), ...Computed.create('pie'), type: 'shape', id: 'f', x: 0, y: 0, rotation: 0 };
      await Computed.refresh({ canvases: [{ layers: [{ objects: [o] }] }] });
      return { ...Computed.status(o), slices: o.computedCache?.items?.length };
    });
    expect(st).toEqual({ state: 'ok', error: null, slices: 4 });
  });

  // ---------- fasi 2 e 4: proprietà, dati, editor degli script ----------
  const ins = (page, sel) => page.locator(`#inspector [data-pane="computed"] ${sel}`);
  // the table of data is in the data sheet (§4.17), opened with «Dati…» in the inspector
  const sheet = (page, sel) => page.locator(`#data-sheet ${sel}`);
  async function openSheet(page) {
    if (await page.locator('#data-sheet:not([hidden])').count()) return;
    await page.locator('#inspector [data-data-open]').click();
    await expect(page.locator('#data-sheet')).toBeVisible();
  }
  const props = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(App.find(id).computed.props)), id);
  const rows = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(App.find(id).computed.data.rows)), id);
  const editor = (page) => page.locator('.script-editor');
  // CodeMirror reads the modifier from the platform the page reports (the test devices may report Windows): Ctrl or ⌘.
  const edMod = (page) => page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform) ? 'Meta' : 'Control');
  async function typeCode(page, text) {
    await page.locator('.script-editor .cm-content').click();
    await page.keyboard.press(`${await edMod(page)}+a`);
    await page.waitForFunction(() => { const v = ScriptEditor.state.view, m = v.state.selection.main; return m.from === 0 && m.to === v.state.doc.length; });
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(text);
  }

  test('10.14 l\'inspector mostra le proprietà dichiarate dallo script, con le etichette nella lingua; ogni modifica ridisegna ed è un passo di annullamento', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await expect(ins(page, '[data-prop] .ilabel')).toHaveText(['Foro centrale', 'Angolo iniziale', 'Etichette']);
    await expect(ins(page, '[data-bool-group] .ilabel')).toHaveText('Opzioni');              // i sì/no: un gruppo di caselle, col nome accanto
    await expect(ins(page, '[data-prop="percent"]')).toHaveText('Percentuali');
    await expect(ins(page, '[data-prop="labels"] option')).toHaveText(['Nessuna', 'Dentro', 'Fuori']);
    const h0 = (await cache(page, o.id)).hash;
    await ins(page, '[data-prop="labels"] select').selectOption({ label: 'Dentro' });
    expect((await props(page, o.id)).labels).toBe('inside');
    await expect.poll(async () => (await cache(page, o.id)).hash).not.toBe(h0);
    // dentro: le etichette stanno nel cerchio
    const lab = await cache(page, o.id);
    expect(lab.labels.every(l => Math.hypot(l.x - 130, l.y - 100) < 100)).toBe(true);
    // numero: con la virgola, riportato nei limiti dello schema (0..0,9)
    // il numero del catalogo (§4.1): fuori dai limiti torna al limite
    const n = ins(page, '[data-prop="inner"] input[type="number"]');
    await n.fill('1.5'); await n.press('Enter');
    expect((await props(page, o.id)).inner).toBe(0.9);
    await expect(n).toHaveValue('0.9');
    await ins(page, '[data-prop="percent"] input[type="checkbox"]').uncheck();
    expect((await props(page, o.id)).percent).toBe(false);
    await expect.poll(async () => (await cache(page, o.id)).labels.map(l => l.text)).toEqual(['Ricerca', 'Didattica', 'Progetti', 'Altro']);
    // tre modifiche, tre passi
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await props(page, o.id)).percent).toBe(true);
    await omni.cmd('z'); expect((await props(page, o.id)).inner).toBe(0);
    await omni.cmd('z'); expect((await props(page, o.id)).labels).toBe('outside');
  });

  test('10.15 il cursore fa un solo passo di annullamento per tutto il movimento', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    // il cursore è nel popover del numero (number/single+slider)
    await ins(page, '[data-prop="inner"] button.field-slider').click();
    const r = ins(page, '[data-prop="inner"] input[type="range"]');
    await expect(r).toBeVisible();
    const box = await r.boundingBox();
    await page.mouse.move(box.x + 4, box.y + box.height / 2); await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(box.x + 4 + i * box.width / 8, box.y + box.height / 2);
    await page.mouse.up();
    const v = (await props(page, o.id)).inner;
    expect(v).toBeGreaterThan(0);
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await props(page, o.id)).inner).toBe(0);
  });

  test('10.16 tabella dati: modificare, aggiungere e togliere righe, incollare da un foglio di calcolo; il grafico segue', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await openSheet(page);
    await expect(sheet(page, '.computed-table th')).toHaveText(['Etichetta', 'Valore', '']);
    const cell = (r, c) => sheet(page, `[data-cell="${r}:${c}"]`);
    await cell(0, 1).fill('58'); await cell(0, 1).press('Tab');
    expect((await rows(page, o.id))[0]).toEqual(['Ricerca', 58]);
    await expect.poll(async () => (await cache(page, o.id)).labels[0].text).toBe('Ricerca 50,0%');
    await sheet(page, '[data-add-row]').click();
    await cell(4, 0).fill('Nuovo'); await cell(4, 0).press('Tab');
    await cell(4, 1).fill('2,5'); await cell(4, 1).press('Tab');
    expect((await rows(page, o.id))[4]).toEqual(['Nuovo', 2.5]);
    await sheet(page, '[data-remove-row="1"]').click();
    expect((await rows(page, o.id)).map(r => r[0])).toEqual(['Ricerca', 'Progetti', 'Altro', 'Nuovo']);
    // incolla: righe separate da a capo, celle da tabulazioni, con la riga dei nomi delle colonne
    await cell(0, 0).evaluate((el) => {
      const dt = new DataTransfer(); dt.setData('text/plain', 'Etichetta\tValore\nA\t1\nB\t3\n');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    expect((await rows(page, o.id)).slice(0, 2)).toEqual([['A', 1], ['B', 3]]);
    await expect.poll(async () => (await cache(page, o.id)).items.length).toBe(4);
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await rows(page, o.id))[0]).toEqual(['Ricerca', 58]);
  });

  test('10.17 Stella dello strumento Computed: la forma nasce con uno script di partenza e disegna subito; «Modifica script…» apre l\'editor a tutta finestra, con anteprima', async ({ omni, page }) => {
    await page.evaluate(() => { App.checkpoint(); const o = Object.assign(App.makeShape(100, 100, 200, 200), Computed.create('custom')); App.addObject(o); App.select(o.id); App.changed(); }); // the Star of the Computed tool
    // la Stella disegna subito, come le altre forme: l'editor si apre da «Modifica script…»
    await expect.poll(() => page.evaluate(() => Computed.status(App.selectedObjects()[0]).state)).toBe('ok');
    await expect(editor(page)).toHaveCount(0);
    await omni.barRun('computed.editScript');
    await expect(editor(page)).toBeVisible();
    const o = await omni.last();
    expect(o.computed).toMatchObject({ preset: null });
    expect(o.computed.source).toContain('-- Una Computed shape: render(ctx)');
    await expect(page.locator('.se-title')).toHaveText('Script — Stella');
    await expect(page.locator('[data-se-status]')).toHaveText(/1 primitive in \d+ ms/);
    await expect(page.locator('[data-se-preview] .computed-body polygon')).toHaveCount(1);
    await expect(page.locator('[data-se-props] [data-prop] .ilabel')).toHaveText(['Punte', 'Raggio interno', 'Rotazione', 'Didascalia']);
    // la finestra copre quasi tutta l'app, pannelli compresi
    const r = await editor(page).boundingBox(), vp = page.viewportSize();
    expect(r.width).toBeGreaterThan(vp.width - 40); expect(r.height).toBeGreaterThan(vp.height - 40);
    await expect(page.locator('.script-editor .cm-editor')).toBeVisible();
    // le proprietà dell'editor cambiano l'anteprima
    await page.locator('[data-se-props] [data-prop="points"] input.field').fill('8');
    await page.locator('[data-se-props] [data-prop="points"] input.field').press('Enter');
    await expect.poll(() => page.locator('[data-se-preview] polygon').getAttribute('points').then(p => p.split(' ').length)).toBe(16);
    // Applica: un passo di annullamento; l'inspector mostra le proprietà dello script
    await page.locator('[data-se-apply]').click();
    await expect(editor(page)).toHaveCount(0);
    expect((await props(page, o.id)).points).toBe(8);
    await expect(ins(page, '[data-prop] .ilabel')).toHaveText(['Punte', 'Raggio interno', 'Rotazione', 'Didascalia']);
    await expect(omni.heading()).toContainText('Stella');
  });

  test('10.18 nell\'editor: scrivere aggiorna anteprima e proprietà; un errore segna la riga; Applica cambia lo script in un passo', async ({ omni, page }) => {
    await page.evaluate(() => { App.checkpoint(); const o = Object.assign(App.makeShape(100, 100, 200, 200), Computed.create('custom')); App.addObject(o); App.select(o.id); App.changed(); }); // the Star of the Computed tool
    await omni.barRun('computed.editScript');
    await expect(page.locator('.script-editor .cm-editor')).toBeVisible();
    const o = await omni.last();
    await typeCode(page, 'shape = { props = { { name = "n", type = "integer", min = 1, max = 9, default = 3, label = "Quanti" } } }\nfunction render(ctx)\n  local t = {}\n  for i = 1, ctx.props.n do t[i] = { k = "rect", x = (i - 1) * 20, y = 0, w = 16, h = ctx.h, fill = "series." .. i } end\n  return { items = t }\nend\n');
    await expect(page.locator('[data-se-status]')).toHaveText(/^3 primitive/);
    await expect(page.locator('[data-se-props] [data-prop] .ilabel')).toHaveText(['Quanti']);
    await expect(page.locator('[data-se-preview] .computed-body rect')).toHaveCount(3);
    // un errore: messaggio con la riga, segno nella riga dell'editor, l'anteprima resta quella di prima (attenuata)
    await page.keyboard.insertText('local x = nil + 1\n');
    await expect(page.locator('[data-se-status]')).toHaveText(/^script:7: attempt to perform arithmetic/);
    await expect(page.locator('[data-se-status]')).toHaveClass(/error/);
    await expect(page.locator('.script-editor .cm-lint-marker-error')).toHaveCount(1);
    await expect(page.locator('[data-se-preview]')).toHaveClass(/stale/);
    for (let i = 0; i < 'local x = nil + 1\n'.length; i++) await page.keyboard.press('Backspace');
    await expect(page.locator('[data-se-status]')).toHaveText(/^3 primitive/);
    expect(await omni.count('all')).toBe(1);
    await page.keyboard.press(`${MOD}+Enter`); // Applica
    await expect(editor(page)).toHaveCount(0);
    const after = await omni.obj(o.id);
    expect(after.computed.source).toContain('name = "n"');
    await expect(omni.svg(o.id).locator('.computed-body rect')).toHaveCount(3);
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await omni.obj(o.id)).computed.source).toContain('-- Una Computed shape');
  });

  test('10.19 editor su un preset: avviso; Applica senza cambiare il testo lo lascia preset, cambiandolo diventa script personale; Esc chiede conferma', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await omni.barRun('computed.editScript');
    await expect(page.locator('.se-note')).toContainText('Questo è un preset di Segmento');
    await expect(page.locator('.se-title')).toHaveText('Script — Grafico a torta');
    await page.locator('[data-se-props] [data-prop="labels"] select').selectOption({ label: 'Nessuna' });
    await page.locator('[data-se-apply]').click();
    expect((await omni.obj(o.id)).computed).toMatchObject({ preset: 'pie', props: { labels: 'none' } });
    await omni.barRun('computed.editScript');
    await page.locator('.script-editor .cm-content').click();
    await page.keyboard.press(`${await edMod(page)}+End`);
    await page.keyboard.insertText('\n-- mio\n');
    // Esc con modifiche: chiede conferma (qui rifiutata) e l'editor resta
    await page.keyboard.press('Escape');
    await expect(editor(page)).toBeVisible();
    await page.locator('[data-se-apply]').click();
    const c = (await omni.obj(o.id)).computed;
    expect(c.preset).toBeNull();
    expect(c.source).toContain('-- mio');
    expect(c.props.labels).toBe('none');
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok');
    await expect(page.locator('#inspector [data-computed="preset"]')).toHaveText('Pie chart');
  });

  test('10.20 i tasti nell\'editor non arrivano al disegno: Backspace e ⌘Z non toccano la forma', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    await omni.barRun('computed.editScript');
    await page.locator('.script-editor .cm-content').click();
    await page.keyboard.press('Backspace'); await page.keyboard.press(`${MOD}+z`); await page.keyboard.press(`${await edMod(page)}+z`); await page.keyboard.press('ArrowLeft');
    expect(await omni.count('all')).toBe(1);
    expect((await omni.obj(o.id)).x).toBe(o.x);
    // anche con il fuoco fuori dai campi (clic su uno spazio vuoto dell'editor)
    await page.locator('.se-block-title').first().click();
    await page.keyboard.press('Backspace'); await page.keyboard.press(`${MOD}+z`); await page.keyboard.press('ArrowRight');
    expect(await omni.count('all')).toBe(1);
    expect((await omni.obj(o.id)).x).toBe(o.x);
    await page.keyboard.press('Escape');
    await expect(editor(page)).toHaveCount(0);
  });

  test('10.21 proprietà fuori schema nel file: si usano riportate nei limiti o al valore predefinito', async ({ omni, page }) => {
    const doc = await page.evaluate(() => {
      const d = Model.newDocument(), o = { ...Model.defaultShapeStyle(), ...Computed.create('pie'), type: 'shape', id: 'p', x: 50, y: 50, rotation: 0 };
      o.computed.props = { inner: 5, labels: 'qualcosa', percent: 'sì' }; d.canvases[0].layers[0].objects.push(o); return d;
    });
    await omni.openDoc(doc);
    await expect(omni.svg('p')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await page.evaluate(() => App.select('p'));
    await expect(ins(page, '[data-prop="inner"] input[type="number"]')).toHaveValue('0.9');
    await expect(ins(page, '[data-prop="labels"] select option:checked')).toHaveText('Fuori');
    await expect(ins(page, '[data-prop="percent"] input[type="checkbox"]')).toBeChecked();
    expect((await cache(page, 'p')).labels[0].text).toBe('Ricerca 42,0%');
  });
  // ---------- fase 3: gli altri preset ----------
  /** Inserisce un preset dallo Stencil e aspetta il risultato. */
  async function insertPreset(omni, page, name) {
    const PRESET = { 'Pie Chart': ['pie'], 'Donut Chart': ['pie', { inner: 0.55 }], 'Bar Chart': ['bars'], 'Line Chart': ['lines'], 'Scatter Plot': ['scatter'], 'Function Plot': ['function'], 'Polygon': ['polygon'] }[name];
    await page.evaluate(([pr, props]) => { const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create(pr, props)); App.addObject(o); App.select(o.id); App.changed(); }, PRESET);
    const o = await omni.last();
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    return o;
  }
  /** Una Computed shape di un preset con proprietà o dati scelti, già disegnata. */
  async function presetDoc(omni, page, list) {
    const doc = await page.evaluate((list) => {
      const d = Model.newDocument(), l = d.canvases[0].layers[0];
      list.forEach(([preset, props, data], i) => {
        const o = { ...Model.defaultShapeStyle(), type: 'shape', id: 'q' + i, x: 40 + (i % 3) * 340, y: 40 + Math.floor(i / 3) * 260, rotation: 0, ...Computed.create(preset, props) };
        if (data) o.computed.data = data;
        l.objects.push(o);
      });
      return d;
    }, list);
    await omni.openDoc(doc);
    for (let i = 0; i < list.length; i++) await expect(omni.svg('q' + i)).toHaveAttribute('data-computed-state', /ok|error/, { timeout: 10000 });
  }

  test('10.22 i preset non sono più negli Stencil; ognuno si inserisce, si disegna e ha il suo nome nell\'inspector', async ({ omni, page }) => {
    await omni.openPanel('stencil');
    await expect(page.locator('#stencil-browser .stencil-tile[data-name="Pie Chart"]')).toHaveCount(0);
    const want = [['Pie Chart', 'pie', 'Grafico a torta'], ['Donut Chart', 'pie', 'Grafico a torta'], ['Bar Chart', 'bars', 'Grafico a barre'], ['Line Chart', 'lines', 'Grafico a linee'],
      ['Scatter Plot', 'scatter', 'Grafico a dispersione'], ['Function Plot', 'function', 'Grafico di funzione'], ['Polygon', 'polygon', 'Poligono']];
    for (const [tile, preset, name] of want) {
      const o = await insertPreset(omni, page, tile);
      expect(o.computed.preset).toBe(preset);
      await expect(page.locator('#ins-heading')).toContainText(name);
    }
    // il Grafico ad anello è la torta con il foro
    const all = await omni.objects();
    expect(all[1].computed.props.inner).toBe(0.55);
    expect(all.every(o => o.computedCache && o.computedCache.items.length > 0)).toBe(true);
  });

  test('10.23 barre: una barra per valore; impilate e orizzontali; i valori sulle barre; si aggiunge una serie dall\'inspector', async ({ omni, page }) => {
    const o = await insertPreset(omni, page, 'Bar Chart');
    const bars = omni.svg(o.id).locator('.computed-body rect');
    await openSheet(page);
    // 4 categorie × 2 serie, più i 2 quadratini della legenda
    await expect(bars).toHaveCount(10);
    await expect(sheet(page, '.computed-table th')).toHaveCount(4);
    await expect(sheet(page, '.computed-table th').first()).toHaveText('Categoria');  // colonna dichiarata: nome fisso
    expect(await sheet(page, '.computed-table th input').evaluateAll(i => i.map(x => x.value))).toEqual(['2024', '2025']);  // serie: nome modificabile
    await expect(sheet(page, '.computed-table th select')).toHaveCount(0);           // le serie sono sempre numeri
    await ins(page, '[data-prop="mode"] select').selectOption({ label: 'Impilate' });
    await expect.poll(async () => (await props(page, o.id)).mode).toBe('stacked');
    // impilate: la barra del 2025 parte dove finisce quella del 2024 (stessa x, una sopra l'altra)
    await expect.poll(async () => {
      const r = (await cache(page, o.id)).items.filter(i => i.k === 'rect' && i.w > 15);
      return Math.abs(r[0].x - r[1].x) < 0.01 && Math.abs(r[1].y + r[1].h - r[0].y) < 0.01;
    }).toBe(true);
    await ins(page, '[data-prop="direction"] select').selectOption({ label: 'Orizzontali' });
    await ins(page, '[data-prop="values"] input[type="checkbox"]').check();
    await expect.poll(async () => (await cache(page, o.id)).labels.map(l => l.text)).toEqual(expect.arrayContaining(['12', '15', 'Q1', 'Q4']));
    // una serie in più: «Serie 3», tre barre per categoria
    await sheet(page, '[data-add-col]').click();
    await expect(sheet(page, '[data-add-col]')).toHaveText('Aggiungi serie');
    const data = await page.evaluate((id) => JSON.parse(JSON.stringify(App.find(id).computed.data)), o.id);
    expect(data.columns.map(c => c.name)).toEqual(['label', '2024', '2025', 'Serie 3']);   // la terza serie
    expect(data.columns[3].type).toBe('number');
    await sheet(page, '[data-cell="0:3"]').fill('7'); await sheet(page, '[data-cell="0:3"]').press('Tab');
    await expect.poll(async () => (await cache(page, o.id)).items.filter(i => i.k === 'rect').length).toBe(4 * 2 + 1 + 3);
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await props(page, o.id)).direction).toBe('horizontal');
  });

  test('10.24 barre con valori negativi: la linea dello zero e le barre verso il basso', async ({ omni, page }) => {
    await presetDoc(omni, page, [['bars', { values: true }, { columns: [{ name: 'label', type: 'text' }, { name: 'Saldo', type: 'number' }], rows: [['A', 5], ['B', -3], ['C', 8.5], ['D', -6]] }]]);
    const c = await cache(page, 'q0');
    const r = c.items.filter(i => i.k === 'rect');
    expect(r).toHaveLength(4);                                                      // una serie sola: niente legenda
    // B e D scendono sotto lo zero, A e C salgono: le barre negative cominciano dove finiscono le positive
    expect(r[1].y).toBeCloseTo(r[0].y + r[0].h, 2);
    expect(r[3].y).toBeCloseTo(r[2].y + r[2].h, 2);
    expect(c.labels.map(l => l.text)).toEqual(expect.arrayContaining(['5', '-3', '8,5', '-6']));
    expect(c.labels.some(l => l.text === '-10' || l.text === '10')).toBe(true);    // tacche "belle"
  });

  test('10.25 linee: una linea per serie, punti, area, curve smussate; le etichette dei mesi nella lingua', async ({ omni, page }) => {
    const o = await insertPreset(omni, page, 'Line Chart');
    let c = await cache(page, o.id);
    expect(c.labels.map(l => l.text)).toEqual(expect.arrayContaining(['Gen', 'Giu', 'Visite', 'Iscrizioni']));
    expect(c.items.filter(i => i.k === 'ellipse')).toHaveLength(12);              // 6 mesi × 2 serie
    const lines = () => c.items.filter(i => i.k === 'path' && /^series\./.test(i.stroke || ''));
    expect(lines()).toHaveLength(2);
    expect(lines()[0].d).not.toContain('C');
    // etichette della x dentro la forma
    const xs = c.labels.filter(l => l.text === 'Gen' || l.text === 'Giu').map(l => l.x);
    expect(Math.min(...xs)).toBeGreaterThan(5); expect(Math.max(...xs)).toBeLessThan(o.w - 5);
    await ins(page, '[data-prop="smooth"] input[type="checkbox"]').check();
    await ins(page, '[data-prop="area"] input[type="checkbox"]').check();
    await ins(page, '[data-prop="points"] input[type="checkbox"]').uncheck();
    await expect.poll(async () => { c = await cache(page, o.id); return c.items.filter(i => i.k === 'ellipse').length; }).toBe(0);
    expect(lines()[0].d).toContain('C');
    expect(c.items.filter(i => i.k === 'path' && /^series\./.test(i.fill || '') && i.opacity === 0.25)).toHaveLength(2);
  });

  test('10.26 dispersione: un punto per riga, colori per gruppo, linea di tendenza', async ({ omni, page }) => {
    const o = await insertPreset(omni, page, 'Scatter Plot');
    await openSheet(page);
    await expect(sheet(page, '.computed-table th')).toHaveText(['x', 'y', 'Dimensione', 'Gruppo', '']);
    let c = await cache(page, o.id);
    const dots = c.items.filter(i => i.k === 'ellipse');
    expect(dots).toHaveLength(24);
    expect(new Set(dots.map(d => d.fill))).toEqual(new Set(['series.1', 'series.2']));
    expect(c.labels.map(l => l.text)).toEqual(expect.arrayContaining(['A', 'B']));
    await ins(page, '[data-prop="trend"] input[type="checkbox"]').check();
    await expect.poll(async () => { c = await cache(page, o.id); return c.items.filter(i => i.dash).length; }).toBe(1);
    // la colonna Dimensione cambia la grandezza dei punti
    await sheet(page, '[data-cell="0:2"]').fill('10'); await sheet(page, '[data-cell="0:2"]').press('Tab');
    await sheet(page, '[data-cell="1:2"]').fill('2,5'); await sheet(page, '[data-cell="1:2"]').press('Tab');
    await expect.poll(async () => { const d = (await cache(page, o.id)).items.filter(i => i.k === 'ellipse'); return d[0].rx / d[1].rx; }).toBeCloseTo(2, 2);
  });

  test('10.27 grafico di funzione: la formula si cambia dall\'inspector; un errore lo dice; gli asintoti interrompono la curva; la formula è isolata', async ({ omni, page }) => {
    const o = await insertPreset(omni, page, 'Function Plot');
    await expect(page.locator('#inspector [data-data-open]')).toBeHidden();          // nessuna tabella dati: niente «Dati…»
    const formula = ins(page, '[data-prop="formula"] input');
    await expect(formula).toHaveValue('sin(x) * exp(-x / 5)');
    await formula.fill('x^2 - 3'); await formula.press('Enter');
    await expect.poll(async () => (await props(page, o.id)).formula).toBe('x^2 - 3');
    await expect.poll(async () => (await cache(page, o.id)).labels.map(l => l.text)).toEqual(expect.arrayContaining(['400']));
    await formula.fill('sin(x'); await formula.press('Enter');
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'error', { timeout: 10000 });
    await expect(page.locator('#inspector [data-pane="computed"]')).toContainText('formula non valida');
    await omni.clickEmpty(); await omni.cmd('z');
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    // tan(x) fra -6 e 6: quattro asintoti, quindi cinque tratti
    await presetDoc(omni, page, [['function', { formula: 'tan(x)', xmin: -6, xmax: 6 }], ['function', { formula: 'os.exit()' }], ['function', { formula: 'load("x")' }],
      ['function', { formula: 'string.rep("a", 9)' }], ['function', { formula: 'math.sqrt(x) + pi + e' }]]);
    const d = (await cache(page, 'q0')).items.find(i => i.stroke === 'series.1').d;
    expect(d.match(/M/g)).toHaveLength(5);
    for (const id of ['q1', 'q2', 'q3']) await expect(omni.svg(id)).toHaveAttribute('data-computed-state', 'error');
    await expect(omni.svg('q4')).toHaveAttribute('data-computed-state', 'ok');
  });

  test('10.28 poligono e stella: lati, punte e rotazione dall\'inspector; un magnete per vertice', async ({ omni, page }) => {
    const o = await insertPreset(omni, page, 'Polygon');
    await expect(omni.svg(o.id).locator('.computed-body polygon')).toHaveCount(1);
    let c = await cache(page, o.id);
    expect(c.magnets).toHaveLength(6);
    expect(c.magnets[0].x).toBeCloseTo(o.w / 2, 1); expect(c.magnets[0].y).toBeLessThan(5);   // un vertice in alto
    await ins(page, '[data-prop="sides"] input[type="number"]').fill('5'); await ins(page, '[data-prop="sides"] input[type="number"]').press('Enter');
    await ins(page, '[data-prop="star"] input[type="checkbox"]').check();
    await expect.poll(async () => { c = await cache(page, o.id); return c.magnets.length; }).toBe(5);
    expect(await omni.svg(o.id).locator('.computed-body polygon').getAttribute('points').then(p => p.split(' ').length)).toBe(10);
    await ins(page, '[data-prop="rotation"] input[type="number"]').fill('36'); await ins(page, '[data-prop="rotation"] input[type="number"]').press('Enter');
    await expect.poll(async () => (await cache(page, o.id)).magnets[0].x).toBeGreaterThan(o.w / 2 + 20);  // la prima punta ruota a destra
  });

  test('10.29 la libreria degli script: tacche "belle", scale, formato dei numeri nella lingua', async ({ omni, page }) => {
    const src = `shape = { api = 1 }
function render(ctx)
  local t, step = chart.ticks(0, 1, 5)
  local lo, hi = chart.nice(3, 97, 5)
  local s = chart.scale(0, 10, 100, 0)
  local labels = {}
  for i, v in ipairs(t) do labels[#labels + 1] = { k = "text", x = 10, y = i * 10, text = ctx.format(v, chart.decimals(step)) } end
  labels[#labels + 1] = { k = "text", x = 10, y = 90, text = lo .. ".." .. hi .. " " .. s(2.5) }
  return { items = { { k = "path", d = path():move(0, 0):line(10, 10):close():d(), stroke = "stroke" },
                     { k = "polyline", points = geom.polygon(4, 50, 50, 10), closed = true } }, labels = labels }
end`;
    await omni.openDoc(await customDoc(page, [src]));
    await expect(omni.svg('cs0')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    const c = await cache(page, 'cs0');
    // le tacche hanno tutte gli stessi decimali, con la virgola in italiano
    expect(c.labels.map(l => l.text)).toEqual(['0,0', '0,2', '0,4', '0,6', '0,8', '1,0', '0.0..100.0 75.0']);
    expect(c.items[0].d).toBe('M0.000 0.000L10.000 10.000Z');
    expect(c.items[1].points.length ?? String(c.items[1].points).split(/[\s,]+/).length).toBeGreaterThan(0);
  });
  // ---------- lo strumento Computed e gli script di esempio (docs/scripts) ----------
  test('10.30 strumento Computed nella barra, dopo Oggetto: clic o trascinamento creano una forma con lo script modello e aprono l\'editor', async ({ omni, page }) => {
    const rail = await page.locator('#tool-rail .rail-tools > .rail-item').evaluateAll(b => b.map(x => x.dataset.railTool || (x.hasAttribute('data-rail-object') ? 'object' : x.hasAttribute('data-rail-model') ? 'model' : x.dataset.railMode || x.dataset.railArrange || '?')));
    expect(rail.slice(0, 9)).toEqual(['select', 'shape', 'line', 'pen', 'multipart', 'text', 'object', 'model', 'computed']);
    const btn = page.locator('[data-rail-tool="computed"]');
    await expect(btn).toHaveAttribute('title', /Computed shape/);
    await expect(btn.locator('svg')).toHaveCount(1);
    // trascinamento: la forma prende la misura del rettangolo tracciato; «Vuoto» (l'ultimo) apre l'editor
    await btn.click();
    await page.locator('#chooser-flyout [data-choose-item="template"]').click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    const box = await page.locator('#paper').boundingBox();
    await page.mouse.move(box.x + 200, box.y + 200); await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 260); await page.mouse.move(box.x + 440, box.y + 330); await page.mouse.up();
    await expect(editor(page)).toHaveCount(1);
    await expect(page.locator('.script-editor .se-title')).toHaveText('Script — La mia forma');
    const code = await page.locator('.script-editor .cm-content').innerText();
    expect(code).toContain('function render(ctx)');
    expect(code).toContain("-- disegna qui");
    await expect(page.locator('[data-se-status]')).toContainText('0 primitive');
    await page.keyboard.press('Escape');
    await expect(editor(page)).toHaveCount(0);
    const o = await omni.last();
    expect(o).toMatchObject({ shape: 'Computed', computed: { preset: null } });
    expect(Math.round(o.w)).toBeGreaterThan(200); expect(Math.round(o.h)).toBeGreaterThan(100);
    // finché lo script non disegna nulla, sul disegno c'è un riquadro tratteggiato con un avviso; nell'export niente
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok');
    await expect(omni.svg(o.id).locator('text')).toHaveText('Lo script non disegna ancora nulla');
    expect(await page.evaluate((id) => Computed.svg(App.find(id), { clean: true }), o.id)).not.toContain('non disegna');
    expect(await page.evaluate(() => App.tool)).toBe('select');
    // clic semplice: la misura predefinita, 200 × 160
    await btn.click();
    await page.mouse.click(box.x + 600, box.y + 420);
    await expect(editor(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    const o2 = await omni.last();
    expect([o2.w, o2.h]).toEqual([200, 160]);
    await omni.cmd('z');
    expect(await omni.count('all')).toBe(1);
  });

  test('10.31 gli script di esempio di docs/scripts girano tutti senza errori e hanno il nome in italiano e in inglese; il seme predefinito vale su ogni forma', async ({ omni, page }) => {
    const dir = new URL('../../docs/scripts/', import.meta.url);
    const files = (await readdir(dir)).filter(f => f.endsWith('.lua')).sort();
    expect(files.length).toBeGreaterThanOrEqual(14);
    const list = await Promise.all(files.map(async f => [f, await readFile(new URL(f, dir), 'utf8')]));
    const res = await page.evaluate(async (list) => {
      const out = [];
      for (const [f, src] of list) {
        const o = { ...Model.defaultShapeStyle(), id: f, type: 'shape', shape: 'Computed', text: '', x: 0, y: 0, w: 220, h: 180, rotation: 0,
          computed: { api: 1, preset: null, source: src, props: {}, data: { columns: [], rows: [] } } };
        const sc = await Computed.schemaFor(src);
        // dati d'esempio: due righe con le colonne dichiarate (testi e numeri)
        if (sc?.columns?.length) {
          o.computed.data = { columns: sc.columns.map(c => ({ ...c })), rows: [0, 1].map(i => sc.columns.map((c, j) => c.type === 'number' ? (i + 1) * (j + 2) : (j === sc.columns.length - 1 && /side/.test(c.name) ? 'out' : 'r' + i))) };
          if (sc.extra) { o.computed.data.columns.push({ name: 'A', type: 'number' }); o.computed.data.rows.forEach((r, i) => r.push(i + 3)); }
        }
        const r = await Computed.execute(o);
        out.push([f, r.error || null, sc?.name?.it || null, sc?.name?.en || null, r.result ? r.result.items.length + r.result.labels.length : 0]);
      }
      return out;
    }, list);
    for (const [f, error, it, en, n] of res) {
      expect(error, f).toBeNull();
      expect(it && en, `${f}: nome in italiano e in inglese`).toBeTruthy();
      expect(n, `${f}: disegna qualcosa`).toBeGreaterThan(0);
    }
    // l'albero (proprietà seed mai toccata): lo stesso disegno su due forme diverse, cioè conta il seme predefinito
    const tree = list.find(([f]) => f.startsWith('09'))[1];
    const same = await page.evaluate(async (src) => {
      const mk = (id) => ({ ...Model.defaultShapeStyle(), id, type: 'shape', shape: 'Computed', text: '', x: 0, y: 0, w: 220, h: 180, rotation: 0,
        computed: { api: 1, preset: null, source: src, props: {}, data: { columns: [], rows: [] } } });
      const a = await Computed.execute(mk('uno')), b = await Computed.execute(mk('due')), c = await Computed.execute({ ...mk('tre'), computed: { ...mk('tre').computed, props: { seed: 8 } } });
      const d = (r) => r.result.items.map(i => i.d).join();
      return [d(a) === d(b), d(a) === d(c)];
    }, tree);
    expect(same).toEqual([true, false]);
  });
  // ---------- Converti in disegno ----------
  test('10.32 Converti in disegno: la torta diventa un gruppo di forme e testi con gli stessi colori; le linee collegate si staccano; ⌘Z; il file torna 1.0', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    // una forma collegata alla torta con una linea
    const other = await omni.drawShape(40, 40, 60, 40);
    const line = await page.evaluate(([a, b]) => { App.checkpoint(); const l = App.addObject(App.makeLine({ x: 0, y: 0 }, { x: 1, y: 1 }, a, b)); App.changed(); return l.id; }, [other.id, o.id]);
    const end = await page.evaluate((id) => { const l = App.find(id); return Model.routePoints(l, App.find).at(-1); }, line);
    const before = await page.evaluate((id) => [...document.querySelectorAll(`[data-id="${id}"] .computed-body path`)].map(e => e.getAttribute('fill')), o.id);
    await page.evaluate((id) => App.select([id]), o.id);
    const btn = omni.barCmd('computed.convert');
    await expect(btn).toHaveText('In disegno'); await expect(btn).toHaveAttribute('title', 'Converti in disegno');
    await expect(btn).toBeEnabled();
    await btn.click();
    const objs = await omni.objects();
    expect(objs.some(x => x.shape === 'Computed')).toBe(false);
    const parts = objs.filter(x => x.id !== other.id && x.id !== line);
    expect(parts.filter(x => x.shape === 'Custom')).toHaveLength(4);                 // i quattro spicchi
    expect(parts.filter(x => x.text).map(x => x.text)).toEqual(['Ricerca 42,0%', 'Didattica 27,0%', 'Progetti 19,0%', 'Altro 12,0%']);
    expect(parts.filter(x => x.shape === 'Custom').map(x => x.fill.color)).toEqual(before);
    // un gruppo con il nome della forma, selezionato
    const gid = parts[0].group;
    expect(parts.every(x => x.group === gid)).toBe(true);
    expect(await page.evaluate((g) => App.canvas().groups.find(x => x.id === g).name, gid)).toBe('Grafico a torta');
    expect((await omni.selection()).sort()).toEqual(parts.map(x => x.id).sort());
    // la linea resta dov'era, ma non è più agganciata
    const l = await omni.obj(line);
    expect(l.to).toBeNull();
    expect(l.points.at(-1).x).toBeCloseTo(end.x, 1); expect(l.points.at(-1).y).toBeCloseTo(end.y, 1);
    // salvato, il documento non ha più Computed shape: formato 1.0
    expect((await unpack(page, await save(page))).manifest.formatVersion).toBe('1.0');
    // ⌘Z: torna la Computed shape, con la linea agganciata
    await omni.clickEmpty(); await omni.cmd('z');
    expect((await omni.obj(o.id)).shape).toBe('Computed');
    expect((await omni.obj(line)).to).toBe(o.id);
    await expect(omni.svg(o.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
  });

  test('10.33 Converti in disegno segue la forma ruotata e ridimensionata; assi e tacche diventano linee; disattivato se bloccata o vuota', async ({ omni, page }) => {
    await presetDoc(omni, page, [['polygon', { sides: 5 }], ['bars', {}]]);
    // il poligono ruotato: i vertici del disegno restano dove sono i magneti
    await page.evaluate(() => { const o = App.find('q0'); App.checkpoint(); o.rotation = 30; o.w = 200; App.changed(); });
    await expect(omni.svg('q0')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    const mags = await page.evaluate(() => Computed.magnets(App.find('q0')));
    expect(mags).toHaveLength(5);
    await page.evaluate(() => App.convertComputed(App.find('q0')));
    const poly = (await omni.objects()).find(x => x.shape === 'Custom');
    expect(poly.rotation).toBe(0);
    const pts = poly.points.map(([u, v]) => ({ x: poly.x + u * poly.w, y: poly.y + v * poly.h }));
    for (const m of mags) expect(Math.min(...pts.map(p => Math.hypot(p.x - m.x, p.y - m.y)))).toBeLessThan(0.5);
    expect(poly.group ?? null).toBeNull();                                           // un oggetto solo: niente gruppo
    // le barre: rettangoli per le barre, linee per assi e tacche, testi per i numeri
    await page.evaluate(() => App.convertComputed(App.find('q1')));
    const bars = (await omni.objects()).filter(x => x.id !== poly.id);
    expect(bars.filter(x => x.type === 'line').length).toBeGreaterThan(5);
    expect(bars.filter(x => x.type === 'line').every(x => x.head === 'none' && x.tail === 'none')).toBe(true);
    expect(bars.filter(x => x.shape === 'Rectangle' && !x.text).length).toBeGreaterThanOrEqual(10);
    expect(bars.filter(x => x.text).map(x => x.text)).toEqual(expect.arrayContaining(['Q1', 'Q4', '2024', '2025']));
    // bloccata, o uno script che non disegna nulla: il pulsante è disattivato
    await presetDoc(omni, page, [['pie', {}]]);
    await page.evaluate(() => { App.find('q0').locked = true; App.select(['q0']); App.changed(); });
    await expect.poll(async () => (await omni.barState('computed.convert')).enabled).toBe(false);
    await omni.openDoc(await customDoc(page, ['shape = { api = 1 }\nfunction render(ctx) return {} end']));
    await expect(omni.svg('cs0')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await page.evaluate(() => App.select(['cs0']));
    await expect.poll(async () => (await omni.barState('computed.convert')).enabled).toBe(false);
    expect(await page.evaluate(() => App.convertComputed(App.find('cs0')))).toBe(false);
  });
  // ---------- esportazione .graffle (fase 5) ----------
  test('10.34 Esporta ▸ .graffle: una Computed shape diventa un gruppo di forme e testi con il suo nome; il resoconto lo dice; il documento non cambia; riaperto in Segmento è un gruppo', async ({ omni, page }) => {
    const o = await insertPie(omni, page);
    const other = await omni.drawShape(40, 40, 60, 40);
    await page.evaluate(([a, b]) => { App.checkpoint(); App.addObject(App.makeLine({ x: 0, y: 0 }, { x: 1, y: 1 }, a, b)); App.changed(); }, [other.id, o.id]);
    // una seconda Computed shape che non disegna nulla resta un rettangolo, con il suo avviso
    await page.evaluate(() => { App.checkpoint(); App.addObject({ ...Model.defaultShapeStyle(), id: 'vuota', type: 'shape', shape: 'Computed', text: '', x: 400, y: 400, w: 120, h: 80, rotation: 0,
      computed: { api: 1, preset: null, source: 'shape = { api = 1 }\nfunction render(ctx) return {} end', props: {}, data: { columns: [], rows: [] } } }); App.changed(); });
    await expect(omni.svg('vuota')).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await page.evaluate(() => { delete window.showSaveFilePicker; Exporter.open({ format: 'graffle' }); });
    await expect(page.locator('.ex-meta')).toContainText('kB');
    await expect(page.locator('.ex-warnings li')).toHaveText([
      'Computed shape: sono diventate gruppi di forme, linee e testi; script, proprietà e dati non sono nel file .graffle.',
      'Computed shape senza disegno (lo script non è riuscito o non disegna nulla): sono diventate rettangoli vuoti.',
    ]);
    const dl = page.waitForEvent('download');
    await page.locator('.ex-go').click();
    const bytes = await readFile(await (await dl).path());
    const gl = await page.evaluate(async (b) => {
      const u = await Graffle.unpack(Uint8Array.from(b));
      return JSON.parse(JSON.stringify(u.root.Sheets[0].GraphicsList, (k, v) => v instanceof Uint8Array ? null : v));
    }, [...bytes]);
    const group = gl.find(g => g.Class === 'Group' && g.Name === 'Grafico a torta');
    expect(group).toBeTruthy();
    expect(group.Graphics).toHaveLength(8);                                       // 4 spicchi e 4 etichette
    expect(group.Graphics.filter(g => g.Shape === 'Bezier')).toHaveLength(4);
    expect(group.Graphics.filter(g => g.Shape === 'Rectangle' && /Ricerca|Didattica|Progetti|Altro/.test(g.Text?.Text || ''))).toHaveLength(4);
    // la linea c'è, con il suo percorso, ma non è agganciata a niente della torta
    const line = gl.find(g => g.Class === 'LineGraphic');
    expect(line.Head).toBeUndefined(); expect(line.Tail).toBeTruthy();
    // il documento non è cambiato: la torta è ancora una Computed shape agganciata alla linea
    expect((await omni.obj(o.id)).shape).toBe('Computed');
    expect((await omni.objects()).find(x => x.type === 'line').to).toBe(o.id);
    // riaperto in Segmento: un gruppo con lo stesso nome, quattro forme e quattro testi
    await page.evaluate(async (b) => { await App.openBytes(Uint8Array.from(b), null, null, 'torta.graffle'); }, [...bytes]);
    const back = await page.evaluate(() => {
      const c = App.canvas(), g = (c.groups || []).find(x => x.name === 'Grafico a torta');
      const parts = c.layers.flatMap(l => l.objects).filter(x => g && x.group === g.id);
      return { group: !!g, n: parts.length, texts: parts.filter(x => x.text).map(x => x.text).sort() };
    });
    expect(back).toEqual({ group: true, n: 8, texts: ['Altro 12,0%', 'Didattica 27,0%', 'Progetti 19,0%', 'Ricerca 42,0%'] });
  });
  test('10.35 Converti in disegno: le curve aperte diventano linee senza frecce (dritte o Bézier), non forme; in .graffle sono linee', async ({ omni, page }) => {
    await presetDoc(omni, page, [['function', {}], ['lines', { smooth: true, points: false, axes: false, legend: false }]]);
    // la curva della funzione: una linea dritta con molti punti; assi e griglia: linee di due punti; nessuna forma libera
    const fn = await page.evaluate(() => Computed.toDrawing(App.find('q0')));
    expect(fn.some(x => x.shape === 'Custom' || x.shape === 'Compound')).toBe(false);
    const curve = fn.filter(x => x.type === 'line').sort((a, b) => b.points.length - a.points.length)[0];
    expect(curve).toMatchObject({ lineType: 'straight', head: 'none', tail: 'none', from: null, to: null });
    expect(curve.points.length).toBeGreaterThan(30);
    expect(curve.points.length).toBeLessThan(401);                                   // i punti allineati si tolgono
    // le linee smussate: linee Bézier con le maniglie del tracciato, un punto per dato
    const sm = await page.evaluate(() => Computed.toDrawing(App.find('q1')).filter(x => x.type === 'line' && x.lineType === 'bezier'));
    expect(sm).toHaveLength(2);
    expect(sm.map(l => l.points.length)).toEqual([6, 6]);
    expect(sm[0].points.every(q => q.h && 'ox' in q.h && 'ix' in q.h)).toBe(true);
    // convertita, la linea tiene lo spessore della serie
    await page.evaluate(() => App.convertComputed(App.find('q1')));
    const line = (await omni.objects()).find(x => x.type === 'line' && x.lineType === 'bezier');
    expect(line.stroke.width).toBe(2);
    // in .graffle: la curva della funzione è una linea, non una forma
    await page.evaluate(() => { delete window.showSaveFilePicker; Exporter.open({ format: 'graffle' }); });
    await expect(page.locator('.ex-meta')).toContainText('kB');
    const dl = page.waitForEvent('download');
    await page.locator('.ex-go').click();
    const bytes = await readFile(await (await dl).path());
    const gl = await page.evaluate(async (b) => {
      const u = await Graffle.unpack(Uint8Array.from(b));
      const flat = (l) => l.flatMap(g => g.Graphics ? flat(g.Graphics) : [g]);
      return flat(u.root.Sheets[0].GraphicsList).map(g => ({ cls: g.Class, n: (g.Points || []).length, bezier: g.Style?.stroke?.Bezier || null }));
    }, [...bytes]);
    expect(gl.some(g => g.cls === 'LineGraphic' && g.n > 30)).toBe(true);
    expect(gl.filter(g => g.cls === 'LineGraphic' && g.bezier === 'YES')).toHaveLength(2);
  });
  test('10.36 Converti in disegno: le aree semitrasparenti restano semitrasparenti (colore della serie, opacità 25 %), così quella dietro si vede', async ({ omni, page }) => {
    await presetDoc(omni, page, [['lines', { area: true }]]);
    const before = await page.evaluate(() => Computed.svg(App.find('q0'), { clean: true }).match(/opacity="0.25"/g)?.length || 0);
    expect(before).toBe(2);
    const areas = await page.evaluate(() => Computed.toDrawing(App.find('q0')).filter(x => x.type === 'shape' && x.fill.type === 'solid' && x.fill.opacity !== undefined).map(x => [x.fill.color, x.fill.opacity]));
    expect(areas).toHaveLength(2);
    expect(areas.every(([c, a]) => /^#[0-9a-f]{6}$/i.test(c) && a === 0.25)).toBe(true);
    expect(new Set(areas.map(([c]) => c)).size).toBe(2);                          // due serie, due colori pieni
    // nel disegno convertito l'area davanti lascia vedere quella dietro
    await page.evaluate(() => App.convertComputed(App.find('q0')));
    const ops = await page.evaluate(() => [...document.querySelectorAll('#content path.hit[fill-opacity]')].map(e => e.getAttribute('fill-opacity')));
    expect(ops).toEqual(['0.25', '0.25']);
  });
});
