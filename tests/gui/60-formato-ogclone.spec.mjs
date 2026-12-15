// 6. File .oc 1.0 (docs/FORMATO_OGCLONE.md): Salva scrive un archivio ZIP con mimetype, manifest.json,
// document.json, le immagini in assets/ (una copia per contenuto) e preview.png; Apri lo rilegge, ripara ciò che può e
// lo dice; il documento si riapre con la stessa area, lo stesso zoom e lo stesso scorrimento.
import { test, expect } from './support/omni.mjs';
import { readFile } from 'node:fs/promises';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
/** Il contenuto di un archivio scritto dalla pagina: nomi delle voci in ordine, metodo, e i JSON decodificati. */
async function unpack(page, b64) {
  return page.evaluate(async (b64) => {
    const b = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), zip = OgClone.zipRead(b), dec = new TextDecoder();
    const text = async (n) => dec.decode(await OgClone.entryBytes(zip.get(n)));
    const prev = zip.get('preview.png') && await OgClone.entryBytes(zip.get('preview.png'));
    const dv = prev && new DataView(prev.buffer, prev.byteOffset);
    return {
      names: [...zip.keys()], methods: Object.fromEntries([...zip.values()].map(e => [e.name, e.method])),
      mimetype: await text('mimetype'), manifest: JSON.parse(await text('manifest.json')), doc: JSON.parse(await text('document.json')),
      preview: dv ? { w: dv.getUint32(16), h: dv.getUint32(20) } : null,
    };
  }, b64);
}
/** Salva con il pulsante Salva (senza selettori di file: scarica) e restituisce i byte del file. */
async function save(page) {
  await page.evaluate(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; });
  const dl = page.waitForEvent('download');
  await page.locator('#modern-save').click();
  return readFile(await (await dl).path());
}
/** Apre dei byte con Apri (selettore di file), raccogliendo gli avvisi. */
async function open(page, buffer, name = 'documento.oc') {
  await page.evaluate(() => { delete window.showOpenFilePicker; });
  const alerts = [];
  const onDialog = (d) => { alerts.push(d.message()); };   // il fixture le chiude
  page.on('dialog', onDialog);
  const fc = page.waitForEvent('filechooser');
  await page.evaluate(() => App.openFile());
  await (await fc).setFiles({ name, mimeType: '', buffer });
  await page.waitForTimeout(300);
  page.off('dialog', onDialog);
  return alerts;
}
/** Un archivio costruito nel test, voce per voce (per i file danneggiati o di altre versioni). */
const rawZip = (page, entries) => page.evaluate(async (entries) => {
  const enc = new TextEncoder();
  const b = await OgClone.zipWrite(entries.map(([name, data, store]) => ({ name, data: typeof data === 'string' ? enc.encode(data) : new Uint8Array(data), store: !!store })));
  let s = ''; b.forEach(x => s += String.fromCharCode(x)); return btoa(s);
}, entries).then(b64 => Buffer.from(b64, 'base64'));
const docJSON = (page) => page.evaluate(() => { const d = JSON.parse(App.serialize()); delete d.view; d.canvases.forEach(c => delete c.view); return d; });

test.describe('6. File .oc', () => {
  test('6.1 Salva scrive un archivio ZIP: mimetype per primo e non compresso, manifest, documento, immagini in assets/, anteprima', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(300, 100, 120, 80);
    await page.evaluate(([a, b, png]) => { for (const id of [a, b]) App.find(id).image = { src: png, nw: 1, nh: 1, placement: 'stretch', opacity: 1, scale: 1 }; App.canvas().background = { src: png, opacity: .5, mode: 'fit' }; App.changed(); }, [a.id, b.id, PNG]);
    const bytes = await save(page);
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('PK\x03\x04');
    expect(bytes.subarray(30, 38).toString('latin1')).toBe('mimetype');
    expect(bytes.subarray(38, 67).toString('latin1')).toBe('application/vnd.omniclone+zip');
    const z = await unpack(page, bytes.toString('base64'));
    const asset = 'assets/bc09c2590d2502c8ffaf1a3c09aa89df222e03d186a8daa0c7fce6321fb6e928.png';
    expect(z.names).toEqual(['mimetype', 'manifest.json', 'document.json', asset, 'preview.png']);   // una sola copia dell'immagine
    expect(z.methods).toEqual({ mimetype: 0, 'manifest.json': 8, 'document.json': 8, [asset]: 0, 'preview.png': 0 });
    expect(z.manifest).toMatchObject({ format: 'segmento', formatVersion: '1.0', generator: { app: 'Segmento' }, document: 'document.json', preview: 'preview.png',
      assets: [{ path: asset, type: 'image/png', bytes: 70, width: 1, height: 1 }] });
    expect(z.manifest.created).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    // nel documento solo riferimenti alle risorse, niente data: URL
    const objs = z.doc.canvases[0].layers[0].objects;
    expect(objs.map(o => o.image.src)).toEqual([`asset:${asset.slice(7)}`, `asset:${asset.slice(7)}`]);
    expect(z.doc.canvases[0].background.src).toBe(`asset:${asset.slice(7)}`);
    expect(JSON.stringify(z.doc)).not.toContain('data:image');
    expect(z.doc.format).toBeUndefined(); expect(z.doc.version).toBeUndefined();
    // anteprima: la prima area, lato lungo 1024 px (prima 512; portata a 1024 il 2026-12-07)
    const c = await page.evaluate(() => [App.canvas().width, App.canvas().height]);
    expect(Math.max(z.preview.w, z.preview.h)).toBe(1024);
    expect(z.preview.w / z.preview.h).toBeCloseTo(c[0] / c[1], 1);
    // il documento salvato non è più modificato; il titolo viene dal file
    expect(await page.evaluate(() => App.dirty)).toBe(false);
  });

  test('6.2 riaprendo il file il documento è lo stesso: forme, linee, gruppi, oggetti complessi, guide, immagini, dati', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(320, 100, 120, 80);
    await omni.drawLine(a.id, b.id);
    await page.evaluate(([a, png]) => {
      const o = App.find(a); o.image = { src: png, nw: 1, nh: 1, placement: 'stretch', opacity: 1, scale: 1 }; o.data = [{ k: 'chiave', v: 'valore' }]; o.notes = 'una nota';
      App.canvas().guides.push({ axis: 'v', pos: 144 });
      App.createDiagram('class', { x: 60, y: 300 });
      App.addCanvas && App.addCanvas();
      App.changed();
    }, [a.id, PNG]);
    const before = await docJSON(page);
    const bytes = await save(page);
    await page.evaluate(() => Documents.newTab());
    expect(await open(page, bytes, 'riaperto.oc')).toEqual([]);
    expect(await page.evaluate(() => App.doc.title)).toBe('riaperto');
    const after = await docJSON(page);
    expect({ ...after, title: before.title }).toEqual(before);
    expect(await page.evaluate(() => [App.dirty, document.querySelectorAll('.open-report').length])).toEqual([false, 0]);
  });

  test('6.3 i dati calcolati dal layout stanno nella cache dell\'oggetto e tornano al loro posto in apertura', async ({ omni, page }) => {
    await page.evaluate(() => { App.createDiagram('activity', { x: 80, y: 100 }); App.createDiagram('class', { x: 80, y: 420 }); });
    const mem = await page.evaluate(() => App.allObjects().filter(o => o.layoutAt || o.fromPort || o.layoutOrig).map(o => o.id));
    expect(mem.length).toBeGreaterThan(0);
    const z = await unpack(page, (await omni.fileBytes()).toString('base64'));
    const objs = z.doc.canvases[0].layers.flatMap(l => l.objects);
    for (const k of ['layoutAt', 'layoutHidden', 'layoutRotated', 'layoutOrig', 'layoutSegs', 'fromPort', 'toPort']) expect(objs.some(o => k in o), k).toBe(false);
    expect(objs.filter(o => o.cache).map(o => o.id).sort()).toEqual([...mem].sort());
    const before = await docJSON(page);
    expect(await omni.reopen('cache.oc')).toBe(true);
    const after = await docJSON(page);
    expect({ ...after, title: before.title }).toEqual(before);
  });

  test('6.4 il documento si riapre dove lo si era lasciato: area attiva, zoom, scorrimento; la vista non è una modifica', async ({ omni, page }) => {
    await omni.drawShape(100, 100, 120, 80);
    await page.evaluate(() => { App.setZoom(1.5); App.addCanvas(); App.changed(); });
    await page.evaluate(() => { App.switchCanvas(0); App.switchCanvas(1); App.setZoom(2); const sc = document.querySelector('#scroller'); sc.scrollLeft += 120; sc.scrollTop += 90; });
    const v1 = await page.evaluate(() => { App.recordView(); return { ci: App.ci, ...App.canvas().view }; });
    expect(v1.ci).toBe(1);
    const bytes = await save(page);
    // cambiare zoom o area dopo il salvataggio non rende il documento modificato
    await page.evaluate(() => { App.setZoom(.5); App.switchCanvas(0); });
    expect(await page.evaluate(() => App.dirty)).toBe(false);
    await page.evaluate(() => Documents.newTab());
    await open(page, bytes, 'vista.oc');
    const v2 = await page.evaluate(() => { const c = App.canvas(); App.recordView(); return { ci: App.ci, ...c.view }; });
    expect(v2.ci).toBe(1);
    expect(v2.zoom).toBe(2);
    expect(Math.abs(v2.scrollX - v1.scrollX)).toBeLessThanOrEqual(1);
    expect(Math.abs(v2.scrollY - v1.scrollY)).toBeLessThanOrEqual(1);
    // ogni area ricorda la sua vista
    await page.evaluate(() => App.switchCanvas(0));
    expect(await page.evaluate(() => App.zoom)).toBe(1.5);
    await page.evaluate(() => App.switchCanvas(1));
    expect(await page.evaluate(() => App.zoom)).toBe(2);
  });

  test('6.5 un file nel vecchio formato JSON o che non è un documento Segmento non si apre e lo dice', async ({ omni, page }) => {
    const s = await omni.drawShape(100, 100, 80, 50);
    const old = await readFile('tests/gui/fixtures/vecchio-formato-json.ogclone');
    let alerts = await open(page, old, 'vecchio.ogclone');
    expect(alerts).toEqual(['“vecchio” è nel formato JSON delle versioni precedenti di Segmento, che non si apre più: il documento Segmento ora è un archivio ZIP con estensione .oc.']);
    expect((await omni.objects()).map(o => o.id)).toEqual([s.id]);    // il documento aperto resta com'era
    alerts = await open(page, Buffer.from('ciao'), 'testo.oc');
    expect(alerts).toEqual(['“testo” non è un documento Segmento.']);
    alerts = await open(page, await rawZip(page, [['mimetype', 'application/epub+zip', true], ['document.json', '{}']]), 'libro.oc');
    expect(alerts).toEqual(['“libro” non è un documento Segmento.']);
    const ok = (await omni.fileBytes()); const broken = ok.subarray(0, ok.length - 30);
    alerts = await open(page, broken, 'rotto.oc');
    expect(alerts[0]).toMatch(/^“rotto” è danneggiato/);
    alerts = await open(page, await rawZip(page, [['mimetype', 'application/vnd.omniclone+zip', true], ['manifest.json', '{"format":"omniclone","formatVersion":"1.0"}']]), 'vuoto.oc');
    expect(alerts).toEqual(['“vuoto” è danneggiato: manca il documento (document.json).']);
    expect((await omni.objects()).map(o => o.id)).toEqual([s.id]);
  });

  test('6.6 versioni: una maggiore più alta non si apre; una minore più alta si apre con un avviso e conserva i campi sconosciuti', async ({ omni, page }) => {
    const doc = await page.evaluate(() => { const d = Model.newDocument(); d.futuro = { x: 1 }; d.canvases[0].futuro = 'area'; d.canvases[0].layers[0].objects.push({ id: 'o1', type: 'shape', shape: 'Rectangle', x: 10, y: 10, w: 50, h: 40, fill: { type: 'solid', color: '#ffffff' }, stroke: { type: 'single', color: '#000000', width: 1 }, text: '', futuro: [1, 2] }); return d; });
    const pkg = (v) => rawZip(page, [['mimetype', 'application/vnd.omniclone+zip', true], ['manifest.json', JSON.stringify({ format: 'omniclone', formatVersion: v })], ['document.json', JSON.stringify(doc)]]);
    expect(await open(page, await pkg('2.0'), 'futuro.oc')).toEqual(['“futuro” richiede una versione più recente di Segmento (formato 2.0).']);
    expect(await open(page, await pkg('1.3'), 'recente.oc')).toEqual([]);
    await expect(page.locator('.open-report')).toContainText('versione più recente');
    await page.locator('.open-report button').click();
    expect(await page.evaluate(() => App.dirty)).toBe(true);
    const z = await unpack(page, (await omni.fileBytes()).toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.0');
    expect(z.doc.futuro).toEqual({ x: 1 });
    expect(z.doc.canvases[0].futuro).toBe('area');
    expect(z.doc.canvases[0].layers[0].objects[0].futuro).toEqual([1, 2]);
  });

  test('6.7 un file con difetti si apre riparato: elenco delle correzioni, documento modificato, segnaposto per l\'immagine mancante', async ({ omni, page }) => {
    const doc = {
      title: 'Rotto', canvases: [
        { id: 'c1', name: 'Area 1', width: 576, height: 733, fill: { type: 'solid', color: 'rossastro' }, groups: [{ id: 'g1', parent: 'g9', layout: { type: 'spirale' } }, { id: 'g2', parent: null }],
          layers: [{ id: 'l1', name: 'Livello 1', visible: true, printable: true, locked: false, objects: [
            { id: 'a', type: 'shape', shape: 'Rectangle', x: 10, y: 10, w: 'largo', h: 40, fill: { type: 'solid', color: '#FFF' }, stroke: { type: 'single', color: '#000000', width: 1 }, text: '', image: { src: 'asset:manca.png', nw: 10, nh: 10, placement: 'stretch', opacity: 1, scale: 1 }, group: 'g1' },
            { id: 'a', type: 'shape', shape: 'Rectangle', x: 100, y: 10, w: 50, h: 40, fill: { type: 'solid', color: '#ffffff' }, stroke: { type: 'single', color: '#000000', width: 1 }, text: '', group: 'g1' },
            { id: 'l', type: 'line', points: [{ x: 0, y: 0 }, { x: 50, y: 50 }], from: 'a', to: 'fantasma', stroke: { type: 'single', color: '#000000', width: 1 }, group: 'g7' },
            { id: 'z', type: 'boh' },
          ] }] },
        { id: 'c2', name: 'Area 2', width: 576, height: 733, fill: { type: 'solid', color: '#ffffff' }, layers: [] },
      ],
    };
    const bytes = await rawZip(page, [['mimetype', 'application/vnd.omniclone+zip', true], ['manifest.json', JSON.stringify({ format: 'omniclone', formatVersion: '1.0' })], ['document.json', JSON.stringify(doc)]]);
    expect(await open(page, bytes, 'rotto.oc')).toEqual([]);
    const report = page.locator('.open-report');
    await expect(report).toContainText('“rotto” è stato aperto con alcune correzioni');
    const items = await report.locator('li').allTextContents();
    for (const t of ['immagine manca', 'identificatori doppi', 'valori non validi', 'estremi di linea', 'gruppi inesistenti', 'tipo sconosciuto', 'senza livelli', 'oggetti non leggibili']) expect(items.join('\n'), t).toContain(t);
    await report.locator('button').click();
    const r = await page.evaluate(() => ({ dirty: App.dirty, ids: App.doc.canvases[0].layers[0].objects.map(o => o.id), w: App.doc.canvases[0].layers[0].objects[0].w, fill: App.doc.canvases[0].fill.color,
      color: App.doc.canvases[0].layers[0].objects[0].fill.color, line: App.doc.canvases[0].layers[0].objects[2], groups: App.doc.canvases[0].groups, layers2: App.doc.canvases[1].layers.length, src: App.doc.canvases[0].layers[0].objects[0].image.src }));
    expect(r.dirty).toBe(true);
    expect(r.ids[0]).toBe('a'); expect(r.ids[1]).not.toBe('a'); expect(r.ids).toHaveLength(3);
    expect(r.w).toBe(1); expect(r.fill).toBe('#ffffff'); expect(r.color).toBe('#ffffff');
    expect(r.line.from).toBe('a'); expect(r.line.to).toBeNull(); expect(r.line.group).toBeUndefined();
    expect(r.layers2).toBe(1);
    expect(r.src).toBe('asset:manca.png');
    await expect(page.locator('#content .missing-image')).toHaveCount(1);
    await expect(page.locator('#content .missing-image')).toContainText('immagine mancante');
    // il riferimento resta: un nuovo salvataggio non perde l'informazione
    const z = await unpack(page, (await omni.fileBytes()).toString('base64'));
    expect(z.doc.canvases[0].layers[0].objects[0].image.src).toBe('asset:manca.png');
  });

  test('6.8 la data di creazione resta quella del primo salvataggio; Esporta non offre più il documento Segmento', async ({ omni, page }) => {
    await open(page, await readFile('tests/gui/fixtures/senza-titolo-3.oc'), 'senza-titolo-3.oc');
    expect(await page.evaluate(() => App.allObjects().length)).toBe(7);
    const z = await unpack(page, (await save(page)).toString('base64'));
    expect(z.manifest.created).toBe('2026-12-04T19:20:00Z');
    expect(z.manifest.modified > z.manifest.created).toBe(true);
    expect(await page.evaluate(() => Exporter.FORMATS.map(f => f.ext))).not.toContain('ogclone');
  });

  test('6.9 Salva usa l\'estensione .oc; un file .ogclone si apre ancora', async ({ omni, page }) => {
    await omni.drawShape(100, 100, 120, 80);
    // download (Safari): il nome del file è <titolo>.oc
    await page.evaluate(() => { delete window.showOpenFilePicker; delete window.showSaveFilePicker; });
    const dl = page.waitForEvent('download');
    await page.locator('#modern-save').click();
    expect((await dl).suggestedFilename()).toBe('Senza titolo.oc');
    // selettore di file (Chrome): nome proposto e filtro .oc
    const opts = await page.evaluate(async () => {
      let seen;
      window.showSaveFilePicker = async (o) => { seen = o; return { name: 'x.oc', createWritable: async () => ({ write: async () => {}, close: async () => {} }) }; };
      await App.saveFile(true);
      return { name: seen.suggestedName, accept: Object.values(seen.types[0].accept).flat() };
    });
    expect(opts).toEqual({ name: 'Senza titolo.oc', accept: ['.oc'] });
    // un archivio con il vecchio nome .ogclone si apre e il titolo perde l'estensione
    const bytes = await omni.fileBytes();
    expect(await open(page, bytes, 'progetto.ogclone')).toEqual([]);
    expect(await page.evaluate(() => App.doc.title)).toBe('progetto');
    expect(await open(page, bytes, 'nuovo.oc')).toEqual([]);
    expect(await page.evaluate(() => App.doc.title)).toBe('nuovo');
  });
  test('6.10 opacità del riempimento: si salva e si rilegge; con un riempimento semitrasparente il file è 1.1, senza resta 1.0; un valore sbagliato si ripara', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    await page.evaluate((id) => { const o = App.find(id); o.fill = { type: 'solid', color: '#ff0000', color2: '#b8c8dc', angle: 90, opacity: 1 }; App.changed(); }, a.id);
    let z = await unpack(page, (await save(page)).toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.0');                                   // opaco: niente di nuovo
    await page.evaluate((id) => { App.find(id).fill.opacity = 0.35; App.changed(); }, a.id);
    const bytes = await save(page);
    z = await unpack(page, bytes.toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.1');
    expect(z.doc.canvases[0].layers[0].objects[0].fill.opacity).toBe(0.35);
    expect(await open(page, bytes, 'trasparente.oc')).toEqual([]);
    expect(await page.evaluate(() => App.canvas().layers[0].objects[0].fill.opacity)).toBe(0.35);
    // fuori da 0–1 o non numerica: riparata e detta nel resoconto
    const doc = JSON.parse(JSON.stringify(z.doc));
    doc.canvases[0].layers[0].objects[0].fill.opacity = 7;
    const bad = await rawZip(page, [['mimetype', 'application/vnd.omniclone+zip', true], ['manifest.json', JSON.stringify(z.manifest)], ['document.json', JSON.stringify(doc)]]);
    await open(page, bad, 'rotto.oc');
    expect(await page.evaluate(() => App.canvas().layers[0].objects[0].fill.opacity)).toBe(1);
    await expect(page.locator('.open-report')).toContainText('“rotto” è stato aperto con alcune correzioni');
  });
  test('6.11 tipo di testo (§15): Markdown o LaTeX fanno il file 1.2 e si rileggono; Semplice non si scrive; un tipo sconosciuto diventa semplice', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    await page.evaluate((id) => { const o = App.find(id); o.text = '\\frac{a}{b}'; o.textMode = 'simple'; App.changed(); }, a.id);
    let z = await unpack(page, (await save(page)).toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.0');
    expect('textMode' in z.doc.canvases[0].layers[0].objects[0]).toBe(false);
    expect(await page.evaluate((id) => App.find(id).textMode, a.id)).toBe('simple');   // il documento aperto non cambia
    await page.evaluate((id) => { App.find(id).textMode = 'latex'; App.changed(); }, a.id);
    const bytes = await save(page);
    z = await unpack(page, bytes.toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.2');
    expect(z.doc.canvases[0].layers[0].objects[0]).toMatchObject({ textMode: 'latex', text: '\\frac{a}{b}' });
    expect(await open(page, bytes, 'formula.oc')).toEqual([]);
    expect(await page.evaluate(() => App.canvas().layers[0].objects[0].textMode)).toBe('latex');
    // Adatta alla forma da sola fa il file 1.2
    await page.evaluate(() => { const o = App.canvas().layers[0].objects[0]; delete o.textMode; o.textFit = 'size'; App.changed(); });
    z = await unpack(page, (await save(page)).toString('base64'));
    expect(z.manifest.formatVersion).toBe('1.2');
    // un tipo che non esiste: semplice, e il resoconto lo dice
    const doc = JSON.parse(JSON.stringify(z.doc));
    doc.canvases[0].layers[0].objects[0].textMode = 'rtf';
    const bad = await rawZip(page, [['mimetype', 'application/vnd.omniclone+zip', true], ['manifest.json', JSON.stringify(z.manifest)], ['document.json', JSON.stringify(doc)]]);
    await open(page, bad, 'rotto.oc');
    expect(await page.evaluate(() => App.canvas().layers[0].objects[0].textMode)).toBeUndefined();
    await expect(page.locator('.open-report')).toContainText('correzioni');
  });
});
