// 7. .graffle (js/graffle.js): Apri legge i file .graffle di ogni epoca (.graffle 4–7: plist XML, XML compresso
// gzip, pacchetto a cartella, ZIP con plist XML o binario) e li apre come documenti nuovi; Esporta ▸ .graffle scrive
// un documento .graffle 7 (ZIP con data.plist, immagini e preview.jpeg) che si rilegge uguale.
import { test, expect } from './support/omni.mjs';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'graffle');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

/** Apre dei byte con Apri (selettore di file), raccogliendo gli avvisi. */
async function open(page, buffer, name) {
  await page.evaluate(() => { delete window.showOpenFilePicker; });
  const alerts = [];
  const onDialog = (d) => { alerts.push(d.message()); };
  page.on('dialog', onDialog);
  const fc = page.waitForEvent('filechooser');
  await page.evaluate(() => App.openFile());
  await (await fc).setFiles({ name, mimeType: '', buffer });
  await page.waitForFunction(() => document.querySelector('.import-report') || true);
  await page.waitForTimeout(400);
  page.off('dialog', onDialog);
  return alerts;
}
/** Un pacchetto .graffle (cartella) come lo manda l'app desktop: uno ZIP non compresso dei suoi file. */
async function packageZip(page, dir) {
  const files = [];
  for (const n of (await readdir(dir)).sort()) files.push([n, [...await readFile(join(dir, n))]]);
  const b64 = await page.evaluate(async (files) => {
    const b = await OgClone.zipWrite(files.map(([name, data]) => ({ name, data: new Uint8Array(data), store: true })));
    let s = ''; b.forEach(x => s += String.fromCharCode(x)); return btoa(s);
  }, files);
  return Buffer.from(b64, 'base64');
}
const summary = (page) => page.evaluate(() => ({
  title: App.doc.title, dirty: App.dirty, path: App.filePath, handle: !!App.fileHandle,
  canvases: App.doc.canvases.length, objs: App.doc.canvases.map(c => c.layers.reduce((k, l) => k + l.objects.length, 0)),
  report: document.querySelector('.import-report .modal-title')?.textContent || null,
  body: document.querySelector('.import-report .modal-body')?.textContent || '',
}));
/** Esporta il documento corrente come .graffle (finestra Esporta, download) e restituisce i byte. */
async function exportGraffle(page) {
  await page.evaluate(() => { delete window.showSaveFilePicker; Exporter.open({ format: 'graffle' }); });
  await expect(page.locator('.ex-meta')).toContainText('kB');
  const dl = page.waitForEvent('download');
  await page.locator('.ex-go').click();
  const d = await dl;
  return { name: d.suggestedFilename(), bytes: await readFile(await d.path()) };
}
/** data.plist di un file esportato, letto con il lettore di plist della pagina */
const plistOf = (page, bytes) => page.evaluate(async (b) => {
  const u = await Graffle.unpack(Uint8Array.from(b));
  return { root: JSON.parse(JSON.stringify(u.root, (k, v) => v instanceof Uint8Array ? `<${v.length} bytes>` : v)), names: u.names };
}, [...bytes]);

test.describe('7. .graffle', () => {
  const CASES = [
    ['v5-xml.graffle', '.graffle 5, plist XML', [40]],
    ['v6-gzip.graffle', '.graffle 5, XML compresso', [19]],
    ['v11-gzip.graffle', '.graffle 6, XML compresso', [13]],
    ['v16-gzip.graffle', '.graffle 7, XML compresso', [16]],
    ['v16-zip-binary.graffle', '.graffle 7.19, ZIP con plist binario', [20]],
    ['v16-zip-xml-immagine.graffle', '.graffle 7.18, ZIP con plist XML e immagine', [2]],
  ];
  for (const [file, what, objs] of CASES) {
    test(`7.1 si apre ${file} (${what}) come documento nuovo con il resoconto dell'importazione`, async ({ page }) => {
      const alerts = await open(page, await readFile(join(FIX, file)), file);
      expect(alerts).toEqual([]);
      const s = await summary(page);
      expect(s.objs).toEqual(objs);
      expect(s.title).toBe(file.replace(/\.graffle$/, ''));
      expect(s.dirty).toBe(true);                       // documento nuovo, da salvare
      expect(s.path).toBeNull(); expect(s.handle).toBe(false); // Salva non sovrascrive il .graffle
      expect(s.report).toBe(`“${s.title}” è stato importato da .graffle`);
      expect(s.body).toContain(`${objs[0]} oggetti`);
      expect(s.body).toContain('Salva lo scrive come file .oc');
      await page.locator('.import-report button').click();
      await expect(page.locator('.import-report')).toHaveCount(0);
      expect(await page.locator('#paper .obj').count()).toBeGreaterThan(0);
    });
  }

  test('7.2 un pacchetto .graffle (cartella con data.plist e immagini) si apre con tutte le aree e l\'immagine', async ({ page }) => {
    await open(page, await packageZip(page, join(FIX, 'v16-package.graffle')), 'v16-package.graffle');
    const s = await summary(page);
    expect(s.canvases).toBe(4);
    expect(s.objs).toEqual([57, 5, 25, 94]);   // due testi sotto le icone diventano testi a sé
    expect(s.body).toContain('Forme di stencil che il file non descrive');   // ciò che è approssimato è detto
    const img = await page.evaluate(() => App.doc.canvases.flatMap(c => c.layers.flatMap(l => l.objects)).filter(o => o.image).map(o => o.image.src.slice(0, 22)));
    expect(img.length).toBeGreaterThan(0);
    expect(img.every(s => s.startsWith('data:image/'))).toBe(true);
  });

  test('7.3 un albero di .graffle 7: linee collegate alle forme, frecce, testi e caratteri', async ({ page }) => {
    await open(page, await readFile(join(FIX, 'v16-zip-binary.graffle')), 'albero.graffle');
    const r = await page.evaluate(() => {
      const objs = App.canvas().layers.flatMap(l => l.objects);
      const lines = objs.filter(o => o.type === 'line'), shapes = objs.filter(o => o.type === 'shape');
      return { lines: lines.length, linked: lines.filter(l => App.find(l.from) && App.find(l.to)).length, heads: [...new Set(lines.map(l => l.head))],
        texts: shapes.map(s => s.text).filter(Boolean), font: shapes.find(s => s.text)?.font.family };
    });
    expect(r.lines).toBe(9);
    expect(r.linked).toBe(9);
    expect(r.heads).toEqual(['filledArrow']);
    expect(r.texts).toContain('{B@0,B@1,C@3}');
    expect(r.texts).toContain('t=3 => B, ma fallito C@3');   // va a capo da sé nella forma
    expect(r.font).toBe('Helvetica Neue');
    // spostando una forma le linee la seguono
    const id = await page.evaluate(() => App.canvas().layers[0].objects.find(o => o.text === '{B@0,B@1,C@3}').id);
    await page.locator('.import-report button').click();
    const before = await page.evaluate((id) => App.canvas().layers[0].objects.filter(o => o.type === 'line' && o.from === id).map(l => Model.routePoints(l, App.find)[0].y), id);
    await page.evaluate((id) => { App.find(id).y += 40; App.changed(); }, id);
    const after = await page.evaluate((id) => App.canvas().layers[0].objects.filter(o => o.type === 'line' && o.from === id).map(l => Model.routePoints(l, App.find)[0].y), id);
    after.forEach((y, i) => expect(y).toBeGreaterThan(before[i] + 10));   // l'inizio delle linee scende con la forma
  });

  test('7.4 un file che sembra .graffle ma è rotto dà un messaggio chiaro e non apre nulla', async ({ page }) => {
    const titleBefore = await page.evaluate(() => App.doc.title);
    const gz = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3, 1, 2, 3, 4, 5]);
    expect(await open(page, gz, 'rotto.graffle')).toEqual(['“rotto” è danneggiato: i dati compressi non si leggono.']);
    const noPlist = Buffer.from('<?xml version="1.0"?><plist version="1.0"><dict><key>Foo</key><string>x</string></dict></plist>');
    expect(await open(page, noPlist, 'vuoto.graffle')).toEqual(['“vuoto” non è un documento .graffle: non contiene disegni.']);
    expect(await page.evaluate(() => App.doc.title)).toBe(titleBefore);
  });

  test('7.5 Esporta ▸ .graffle: un documento .graffle 7 (ZIP: data.plist, immagini, preview.jpeg) con un foglio per area', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(320, 100, 120, 80);
    await omni.drawLine(a.id, b.id);
    await page.evaluate(([a, png]) => {
      const o = App.find(a); o.text = 'Città “uno”\nriga {due}'; o.fill = { type: 'solid', color: '#ffd966', color2: '#000', angle: 90 };
      App.find(a).image = { src: png, nw: 1, nh: 1, placement: 'stretch', opacity: 1, scale: 1 };
      App.doc.canvases[0].name = 'Prima';
      App.doc.canvases[0].background = { src: png, opacity: .5, mode: 'fit' };
      App.changed();
    }, [a.id, PNG]);
    await page.evaluate(() => App.addCanvas());
    const n = await page.evaluate(() => App.doc.canvases.length);
    // la finestra Esporta ha il formato .graffle, senza le opzioni delle immagini
    await page.evaluate(() => Exporter.open({ format: 'graffle' }));
    await expect(page.locator('.ex-fmt[data-fmt="graffle"]')).toHaveClass(/on/);
    await expect(page.locator('.ex-area')).toHaveValue('document');   // si sceglie cosa esportare, come negli altri formati
    await expect(page.locator('.ex-area option[value="canvasFull"]')).toHaveCount(0);
    await expect(page.locator('.ex-left')).toContainText('Graffle (.graffle)');
    await expect(page.locator('.ex-preview img')).toBeVisible();   // l'anteprima è la preview.jpeg del file
    await expect(page.locator('.ex-warnings')).toHaveText('Immagini di sfondo delle aree: non sono state esportate.');   // ciò che non passa è detto
    await page.locator('.ex-cancel').click();
    const { name, bytes } = await exportGraffle(page);
    expect(name).toBe('Senza titolo.graffle');
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('PK\x03\x04');
    const p = await plistOf(page, bytes);
    expect(p.names).toEqual(['data.plist', 'image1.png', 'preview.jpeg']);
    expect(p.root.GraphDocumentVersion).toBe(16);
    expect(p.root.ImageList).toEqual(['image1.png']);
    expect(p.root.Sheets.length).toBe(n);
    expect(p.root.Sheets[0].SheetTitle).toBe('Prima');
    // un foglio a pagine, come quelli che scrive .graffle: sfondo dalle 0, 0 e niente CanvasSize (in modalità 2 restava grigio)
    expect(p.root.Sheets[0].CanvasSizingMode).toBe(1);
    expect(p.root.Sheets[0].CanvasSize).toBeUndefined();
    expect(p.root.Sheets[0].BackgroundGraphic.Bounds).toMatch(/^\{\{0, 0\}, /);
    expect(p.root.Sheets[0].BackgroundGraphic.Style.fill.Color).toMatchObject({ r: 1, g: 1, b: 1 });
    const gl = p.root.Sheets[0].GraphicsList;
    const line = gl.find(g => g.Class === 'LineGraphic'), shapes = gl.filter(g => g.Class === 'ShapedGraphic');
    expect(shapes.map(s => s.ID).sort()).toEqual([line.Tail.ID, line.Head.ID].sort());   // la linea è collegata alle due forme
    const s1 = shapes.find(s => s.ImageID === 1);
    expect(s1.Text.Text).toContain('Citt\\u224  \\u8220 uno\\u8221 \\\nriga \\{due\\}');    // RTF: Unicode, a capo, parentesi
    expect(s1.Style.fill.Color).toMatchObject({ r: 1, g: 0.851, b: 0.4 });
    // il documento resta quello di prima
    expect(await page.evaluate(() => [App.filePath, App.doc.title])).toEqual([null, 'Senza titolo']);
  });

  test('7.6 andata e ritorno: esportato e riaperto, il disegno resta lo stesso', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(320, 240, 120, 80);
    const l = await omni.drawLine(a.id, b.id);
    await page.evaluate(([a, b, l]) => {
      const c = App.canvas();
      Object.assign(App.find(a), { text: 'Uno', rotation: 30, shape: 'Hexagon', stroke: { type: 'single', color: '#cc0000', width: 3, pattern: 'dash', join: 'miter', cap: 'butt' }, notes: 'nota', data: [{ k: 'k', v: 'v' }] });
      Object.assign(App.find(b), { text: 'Due', shape: 'Circle', fill: { type: 'linear', color: '#ffffff', color2: '#3366ff', angle: 90 }, font: { family: 'Times', size: 18, color: '#336699', bold: true, italic: false, underline: false } });
      Object.assign(App.find(l), { lineType: 'orthogonal', head: 'filledArrow', tail: 'openDiamond', text: 'collega' });
      const s = App.makeShape(500, 400, 60, 60); s.shape = 'Star'; App.addObject(s);
      const t = App.makeShape(520, 520, 60, 40); App.addObject(t);
      c.groups = c.groups || []; c.groups.push({ id: 'gx', parent: null, name: 'Coppia' }); s.group = 'gx'; t.group = 'gx';
      c.layers.push({ id: 'l2', name: 'Note', visible: false, printable: false, locked: true, objects: [] });
      App.changed();
    }, [a.id, b.id, l.id]);
    const before = await page.evaluate(() => JSON.parse(App.serialize()).canvases[0]);
    const { bytes } = await exportGraffle(page);
    await open(page, bytes, 'ritorno.graffle');
    const after = await page.evaluate(() => JSON.parse(App.serialize()).canvases[0]);
    const pick = (c) => {
      const objs = c.layers.flatMap(x => x.objects), byId = new Map(objs.map(o => [o.id, o]));
      const sh = objs.filter(o => o.type === 'shape').map(o => ({ x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), h: Math.round(o.h), text: o.text, rot: Math.round(o.rotation || 0), fill: o.fill.type, sw: o.stroke.width, pat: o.stroke.pattern, font: [o.font.family, o.font.size, o.font.bold, o.font.color], group: !!o.group, notes: o.notes || '', data: (o.data || []).length }));
      const ln = objs.filter(o => o.type === 'line').map(o => ({ type: o.lineType, head: o.head, tail: o.tail, text: o.text, from: byId.get(o.from)?.text, to: byId.get(o.to)?.text }));
      return { sh, ln, layers: c.layers.map(x => [x.name, x.visible, x.printable, x.locked]) };
    };
    const A = pick(before), B = pick(after);
    // le coordinate partono da 0, 0 come nell'area d'origine (che inizia a 0, 0)
    expect(B.ln).toEqual(A.ln);
    expect(B.layers).toEqual(A.layers);
    expect(B.sh.map(s => s.text)).toEqual(A.sh.map(s => s.text));
    for (let i = 0; i < A.sh.length; i++) {
      for (const k of ['rot', 'fill', 'sw', 'pat', 'font', 'group', 'notes', 'data', 'w', 'h']) expect([i, k, B.sh[i][k]]).toEqual([i, k, A.sh[i][k]]);
      expect(Math.abs(B.sh[i].x - A.sh[i].x)).toBeLessThanOrEqual(1); expect(Math.abs(B.sh[i].y - A.sh[i].y)).toBeLessThanOrEqual(1);
    }
    // la stella e l'esagono tornano come forme con gli stessi vertici
    const star = after.layers.flatMap(x => x.objects).find(o => o.group && o.shape === 'Custom');
    expect(star.points.length).toBe(10);
    expect(after.groups.map(g => g.name)).toContain('Coppia');
  });

  test('7.7 la linea ortogonale tiene il suo percorso; le etichette di .graffle diventano il testo della linea', async ({ page }) => {
    // un foglio .graffle scritto a mano: due forme, una linea ortogonale con un gomito e un'etichetta
    const plist = await page.evaluate(() => Graffle.plistXML({ GraphDocumentVersion: 16, Sheets: [{ SheetTitle: 'Uno', CanvasSize: '{600, 400}', GraphicsList: [
      { Class: 'ShapedGraphic', ID: 4, Bounds: '{{30, 50}, {40, 20}}', Line: { ID: 3, Position: 0.5 }, Style: { stroke: { Draws: 'NO' }, shadow: { Draws: 'NO' } }, Text: { Text: '{\\rtf1\\ansi{\\fonttbl\\f0\\fswiss Helvetica;}\\f0\\fs24 sopra}' } },
      { Class: 'LineGraphic', ID: 3, Points: ['{100, 70}', '{150, 30}', '{250, 30}'], Tail: { ID: 1 }, Head: { ID: 2 }, Style: { stroke: { LineType: 2, HeadArrow: 'FilledArrow' } } },
      { Class: 'ShapedGraphic', ID: 1, Bounds: '{{50, 70}, {100, 60}}', Shape: 'Rectangle' },
      { Class: 'ShapedGraphic', ID: 2, Bounds: '{{250, 10}, {100, 40}}', Shape: 'Circle' },
    ] }] }));
    await open(page, Buffer.from(plist), 'mano.graffle');
    const r = await page.evaluate(() => {
      const objs = App.canvas().layers[0].objects, line = objs.find(o => o.type === 'line');
      return { n: objs.length, text: line.text, route: Model.routePoints(line, App.find).map(p => [Math.round(p.x), Math.round(p.y)]), type: line.lineType };
    });
    expect(r.n).toBe(3);                // l'etichetta non è più una forma a sé
    expect(r.text).toBe('sopra');
    expect(r.type).toBe('orthogonal');
    // esce in alto dalla prima forma, sale fino a y=30, va a destra fino al bordo sinistro del cerchio
    const dx = r.route[0][0] - 100;     // l'area è spostata in modo da contenere tutto: si confronta la forma del percorso
    const dy = r.route[0][1] - 70;
    expect(r.route.map(([x, y]) => [x - dx, y - dy])).toEqual([[100, 70], [100, 30], [250, 30]]);
  });

  test('7.9 una linea che finisce su un\'altra linea resta nel punto toccato; la griglia ha il passo di .graffle', async ({ page }) => {
    // un resistore come in «circuito equivalente»: uno zig-zag (linea con 5 punti) e due fili attaccati ai suoi estremi
    const plist = await page.evaluate(() => Graffle.plistXML({ GraphDocumentVersion: 16, Sheets: [{ SheetTitle: 'Uno', CanvasSize: '{400, 300}',
      GridInfo: { GridSpacing: 10, MajorGridSpacing: 1, DrawMajorGrid: 'NO', ShowsGrid: 'YES' }, GraphicsList: [
      { Class: 'LineGraphic', ID: 7, Points: ['{200, 100}', '{180, 100}'], Head: { ID: 10, Info: 10 }, Style: { stroke: { TailArrow: 'Ball' } } },
      { Class: 'LineGraphic', ID: 8, Points: ['{100, 100}', '{120, 100}'], Head: { ID: 10 }, Style: { stroke: { TailArrow: 'Ball' } } },
      { Class: 'LineGraphic', ID: 9, Points: ['{150, 160}', '{150, 103}'], Head: { ID: 10 } },
      { Class: 'LineGraphic', ID: 10, Points: ['{120, 100}', '{135, 107}', '{150, 93}', '{165, 107}', '{180, 100}'] },
    ] }] }));
    await open(page, Buffer.from(plist), 'resistore.graffle');
    const r = await page.evaluate(() => {
      const objs = App.canvas().layers[0].objects, zig = objs.find(o => o.points.length === 5), Z = zig.points;
      const wire = (y0, x0) => objs.find(o => o !== zig && Math.round(o.points[0].x - Z[0].x) === x0 && Math.round(o.points[0].y - Z[0].y) === y0);
      const end = (o) => { const q = Model.routePoints(o, App.find).at(-1); return [Math.round(q.x - Z[0].x), Math.round(q.y - Z[0].y)]; };
      const a = wire(0, 80), b = wire(0, -20), c = wire(60, 30);
      return { a: [a.to === zig.id, end(a)], b: [b.to === zig.id, end(b)], c: [c.to, end(c)], grid: App.canvas().grid };
    });
    expect(r.a).toEqual([true, [60, 0]]);     // sull'ultimo punto dello zig-zag
    expect(r.b).toEqual([true, [0, 0]]);      // sul primo
    expect(r.c).toEqual([null, [30, 3]]);     // tocca lo zig-zag altrove: estremo libero, dove era
    expect(r.grid).toMatchObject({ major: 10, minor: 1, showMajor: false, show: true });
    // ed esportando torna com'era
    await page.locator('.import-report button').click();
    const { bytes } = await exportGraffle(page);
    const p = await plistOf(page, bytes);
    expect(p.root.Sheets[0].GridInfo).toMatchObject({ GridSpacing: 10, MajorGridSpacing: 1, DrawMajorGrid: 'NO', ShowsGrid: 'YES' });
    const gl = p.root.Sheets[0].GraphicsList, zz = gl.find(g => g.Points && g.Points.length === 5);
    expect(gl.filter(g => g.Head && g.Head.ID === zz.ID).length).toBe(2);
  });

  test('7.10 il testo posto da .graffle sotto la forma resta sotto, centrato; un\'area interna diventa margine', async ({ page }) => {
    const rtf = (s) => `{\\rtf1\\ansi{\\fonttbl\\f0\\fswiss Helvetica;}\\pard\\qc\\f0\\fs24 ${s}}`;
    const plist = await page.evaluate((T) => Graffle.plistXML({ GraphDocumentVersion: 16, Sheets: [{ SheetTitle: 'Uno', CanvasSize: '{400, 300}', GraphicsList: [
      { Class: 'ShapedGraphic', ID: 1, Bounds: '{{100, 50}, {40, 50}}', Shape: 'Rectangle', TextRelativeArea: '{{0, 1}, {1, 1}}', Wrap: 'NO', Text: { Text: T[0] } },
      { Class: 'ShapedGraphic', ID: 2, Bounds: '{{200, 50}, {100, 100}}', Shape: 'Rectangle', TextRelativeArea: '{{0, 0.1}, {1, 0.8}}', Text: { Text: T[1] } },
    ] }] }), [rtf('Goal @Runtime'), rtf('dentro')]);
    const alerts = await open(page, Buffer.from(plist), 'icone.graffle');
    expect(await page.locator('.import-report .modal-body').textContent()).toContain('fuori dalla loro forma');
    const r = await page.evaluate(() => {
      const objs = App.canvas().layers[0].objects, by = (t) => objs.find(o => o.text === t);
      const icon = objs.find(o => o.text === '' && o.w === 40), lab = by('Goal @Runtime'), inner = by('dentro');
      const g = (App.canvas().groups || []).find(x => x.name === 'Forma con testo');
      return { n: objs.length, icon: icon && [icon.x, icon.y, icon.group === g?.id], lab: lab && [lab.x - icon.x, lab.y - icon.y, lab.w, lab.h, lab.group === g?.id, lab.textAlign, lab.wrap],
        inner: inner && [inner.textPaddingY, inner.w, inner.h] };
    });
    expect(alerts).toEqual([]);
    expect(r.icon[2]).toBe(true);                         // forma e testo raggruppati
    expect(r.lab).toEqual([0, 50, 40, 50, true, 'center', false]); // il testo sta nell'area sotto l'icona, centrato, senza a capo
    expect(r.inner[0]).toBeGreaterThanOrEqual(10);        // area interna: 10% sopra e sotto diventa margine
    expect(r.inner.slice(1)).toEqual([100, 100]);
  });

  test('7.11 una curva da centro a centro con un punto dentro la forma esce dal bordo e tiene la sua punta', async ({ page }) => {
    // come in «28 [davide]…»: da Decide a Sindaco, punto intermedio dentro Decide, punta sul lato di Decide
    const plist = await page.evaluate(() => Graffle.plistXML({ GraphDocumentVersion: 16, Sheets: [{ SheetTitle: 'Uno', CanvasSize: '{400, 300}', GraphicsList: [
      { Class: 'ShapedGraphic', ID: 1, Bounds: '{{100, 150}, {86, 28}}', Shape: 'Rectangle' },
      { Class: 'LineGraphic', ID: 3, Points: ['{143, 164}', '{133, 152}', '{134, 70}'], Tail: { ID: 1 }, Head: { ID: 2 }, Style: { stroke: { LineType: 1, TailArrow: 'SharpArrow' } } },
      { Class: 'ShapedGraphic', ID: 2, Bounds: '{{92, 47}, {85, 47}}', Shape: 'Rectangle' },
    ] }] }));
    await open(page, Buffer.from(plist), 'curva.graffle');
    const r = await page.evaluate(() => {
      const objs = App.canvas().layers[0].objects, line = objs.find(o => o.type === 'line'), box = objs.find(o => o.w === 86);
      const route = Model.routePoints(line, App.find);
      return { n: line.points.length, tail: line.tail, startY: Math.round(route[0].y - box.y), up: route.slice(1, 6).every(p => p.y < box.y) };
    });
    expect(r.n).toBe(2);           // il punto nascosto dentro la forma è scartato
    expect(r.tail).not.toBe('none');
    expect(r.startY).toBe(0);      // parte dal bordo superiore…
    expect(r.up).toBe(true);       // …e non rientra nella forma: la punta resta visibile
  });

  test('7.12 una griglia di .graffle troppo fitta (passo 1 pt) non colora l\'area; una normale si vede', async ({ page }) => {
    const sheet = (title, step) => ({ SheetTitle: title, CanvasSize: '{300, 200}', GridInfo: { GridSpacing: step, MajorGridSpacing: 1, ShowsGrid: 'YES', SnapsToGrid: 'YES' },
      GraphicsList: [{ Class: 'ShapedGraphic', ID: 1, Bounds: '{{20, 20}, {40, 40}}', Shape: 'Rectangle' }] });
    const plist = await page.evaluate((S) => Graffle.plistXML({ GraphDocumentVersion: 16, Sheets: S }), [sheet('Fitta', 1), sheet('Normale', 10)]);
    await open(page, Buffer.from(plist), 'griglie.graffle');
    await page.locator('.import-report button').click();
    const grids = [];
    for (let k = 0; k < 2; k++) {
      await page.evaluate((k) => App.switchCanvas(k), k);
      await page.waitForTimeout(150);
      grids.push(await page.evaluate(() => [App.canvas().grid.major, App.canvas().grid.show, document.querySelectorAll('#canvas rect.grid, rect.grid').length > 0]));
    }
    expect(grids[0]).toEqual([1, true, false]);   // il passo resta (per l'aggancio), ma le righe non si disegnano
    expect(grids[1]).toEqual([10, true, true]);
  });

  test('7.13 Esporta ▸ .graffle: Export Area sceglie tutto il documento, l\'area corrente o gli oggetti selezionati', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(320, 100, 120, 80), c = await omni.drawShape(100, 300, 120, 80);
    await omni.drawLine(a.id, b.id);
    await page.evaluate(() => { App.doc.canvases[0].name = 'Prima'; App.addCanvas(); App.doc.canvases[1].name = 'Seconda'; App.switchCanvas(0); });
    const sheets = async (area, sel) => {
      await page.evaluate((sel) => { App.selection = sel; App.changed && App.render && App.render(); }, sel);
      await page.evaluate(() => { delete window.showSaveFilePicker; Exporter.open({ format: 'graffle' }); });
      await page.locator('.ex-area').selectOption(area);
      await expect(page.locator('.ex-meta')).toContainText('kB');
      const dl = page.waitForEvent('download');
      await page.locator('.ex-go').click();
      const p = await plistOf(page, await readFile(await (await dl).path()));
      return p.root.Sheets.map(s => [s.SheetTitle, s.GraphicsList.filter(g => g.Class === 'ShapedGraphic').length, s.GraphicsList.filter(g => g.Class === 'LineGraphic').length]);
    };
    expect(await sheets('document', [])).toEqual([['Prima', 3, 1], ['Seconda', 0, 0]]);
    expect(await sheets('canvas', [])).toEqual([['Prima', 3, 1]]);
    expect(await sheets('selection', [a.id, c.id])).toEqual([['Prima', 2, 0]]);
  });

  test('7.8 Comandi ha solo il generico "Esporta…"; .graffle si sceglie tra i formati della finestra Esporta', async ({ omni, page }) => {
    await omni.openPanel('commands');
    await page.locator('#command-search').fill('Esporta');
    expect((await page.locator('.command-row span:not(.ms)').allInnerTexts()).filter(t => /Esporta/.test(t))).toEqual(['Esporta…']);
    await page.locator('.command-row', { hasText: 'Esporta…' }).click();
    await expect(page.locator('.export-sheet')).toBeVisible();
    await page.locator('.ex-fmt[data-fmt="graffle"]').click();
    await expect(page.locator('.ex-fmt[data-fmt="graffle"]')).toHaveClass(/on/);
    await expect(page.locator('.ex-name')).toHaveText('Senza titolo.graffle');
  });
  test('7.14 opacità del riempimento: in .graffle è il canale alfa del colore (anche nei gradienti); riaperto torna opacità con il colore pieno', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(300, 100, 120, 80);
    await page.evaluate(([a, b]) => {
      App.find(a).fill = { type: 'solid', color: '#ff0000', color2: '#b8c8dc', angle: 90, opacity: 0.25 };
      App.find(b).fill = { type: 'linear', color: '#0000ff', color2: '#00ff00', angle: 90, opacity: 0.5 };
      App.changed();
    }, [a.id, b.id]);
    const { bytes } = await exportGraffle(page);
    const p = await plistOf(page, bytes);
    const gl = p.root.Sheets[0].GraphicsList, fills = gl.filter(g => g.Style && g.Style.fill && g.Style.fill.Color).map(g => g.Style.fill);
    expect(fills.map(f => f.Color.a).sort()).toEqual([0.25, 0.5]);
    expect(fills.find(f => f.FillType === 2).GradientColor.a).toBe(0.5);
    await open(page, bytes, 'trasparenze.graffle');
    const back = await page.evaluate(() => App.canvas().layers[0].objects.map(o => [o.fill.type, o.fill.color, o.fill.opacity]).sort());
    expect(back).toEqual([['linear', '#0000ff', 0.5], ['solid', '#ff0000', 0.25]]);
  });
});
