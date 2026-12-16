// 8. Importazione da altri formati (js/importer.js): Comandi ▸ File ▸ Importa… apre un pannello con una scheda per
// formato (SVG, DXF / DWG, DOT, Mermaid), le opzioni comuni (destinazione, livello) e quelle del formato, un'anteprima
// e gli avvisi. Importa mette il disegno nell'area corrente, in una nuova area o in un nuovo documento, e mostra un
// resoconto. Le librerie (dxf, LibreDWG, dotparser) sono in js/vendor e si caricano solo quando servono.
import { test, expect } from './support/omni.mjs';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'import');
// L'SVG si legge in un iframe isolato (sandbox senza script): la registrazione delle tracce di Playwright vi inietta
// i suoi script, e il browser li blocca scrivendo un errore in console. In questo file le tracce restano spente.
test.use({ trace: 'off' });

/** Apre il pannello da Comandi ▸ Importa… e, se indicata, sceglie la scheda del formato (SVG, DXF / DWG, DOT, Mermaid). */
async function openImport(omni, page, tab = null) {
  await omni.openPanel('commands');
  await page.locator('#command-search').fill('Importa');
  await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
  await expect(page.locator('.import-sheet')).toBeVisible();
  if (tab) { await page.locator('.im-fmt', { hasText: tab }).click(); await expect(page.locator('.im-fmt.on > span')).toHaveText(tab); }
}
/** Sceglie un file con «Scegli file…» e aspetta anteprima e pulsante Importa (o un errore). */
async function chooseFile(page, name) {
  const fc = page.waitForEvent('filechooser');
  await page.locator('.im-choose').click();
  await (await fc).setFiles({ name, mimeType: '', buffer: await readFile(join(FIX, name)) });
  await ready(page);
}
async function ready(page) {
  await expect(page.locator('.im-go:enabled, .im-error.err')).toBeVisible({ timeout: 15_000 });
  if (await page.locator('.im-go:enabled').count()) await expect(page.locator('.im-preview img')).toBeVisible({ timeout: 15_000 });
}
/** Cambia un'opzione del pannello e aspetta il nuovo risultato. */
async function option(page, opt, value) {
  const el = page.locator(`.import-sheet [data-opt="${opt}"]`);
  if (typeof value === 'boolean') await el.setChecked(value); else await el.selectOption(value);
  await ready(page);
}
async function doImport(page) {
  await page.locator('.im-go').click();
  await expect(page.locator('.import-sheet')).toHaveCount(0);
  await expect(page.locator('.import-report')).toBeVisible();
  const report = await page.locator('.import-report .modal-body').innerText();
  const title = await page.locator('.import-report .modal-title').innerText();
  await page.locator('.import-report button').click();
  return { report, title };
}
const state = (page) => page.evaluate(() => {
  const c = App.canvas();
  return {
    canvases: App.doc.canvases.length, ci: App.ci, title: App.doc.title, units: c.units, scale: c.scale ?? null,
    layers: c.layers.map(l => ({ name: l.name, visible: l.visible, n: l.objects.length })),
    groups: (c.groups || []).map(g => ({ id: g.id, name: g.name, layout: g.layout ? { type: g.layout.type, direction: g.layout.direction } : null })),
    objs: JSON.parse(JSON.stringify(App.allObjects())), selection: App.selection.length, undo: Model.History.undo.length,
  };
});

test.describe('8. Importazione da altri formati', () => {
  test.describe('8.1 Pannello', () => {
    test('8.1.1 Comandi ▸ File ha solo il generico «Importa…»; il pannello ha quattro schede', async ({ omni, page }) => {
      await omni.openPanel('commands');
      await page.locator('#command-search').fill('Importa');
      const rows = (await page.locator('.command-row span:not(.ms)').allInnerTexts()).filter(t => /Importa/.test(t));
      expect(rows).toEqual(['Importa…']);
      await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
      await expect(page.locator('.im-fmt > span')).toHaveText(['SVG', 'DXF / DWG', 'DOT', 'Mermaid']);
      await expect(page.locator('.im-fmt.on > span')).toHaveText('SVG');
      await expect(page.locator('.im-go')).toBeDisabled();
      await expect(page.locator('[data-opt="dest"] option')).toHaveText(['Area corrente', 'Nuova area', 'Nuovo documento']);
      await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
      await expect(page.locator('.im-text')).toBeVisible();
      await expect(page.locator('[data-opt="graph.result"] option')).toHaveText(['Oggetto complesso con layout', 'Forme indipendenti']);
      await page.locator('.im-fmt', { hasText: 'DOT' }).click(); // anche in DOT l'oggetto si sceglie da solo (sezione 44)
      await expect(page.locator('[data-opt="graph.engine"]')).toHaveCount(0);
      await expect(page.locator('.im-fmt svg text')).toHaveText(['SVG', 'DXF', 'DOT', 'MMD']); // le immagini dei documenti, come in Esporta
    });
    test('8.1.2 le schede mostrano le opzioni del formato; Esc e Annulla chiudono senza cambiare niente', async ({ omni, page }) => {
      await openImport(omni, page, 'DXF / DWG');
      await expect(page.locator('.im-fmt.on > span')).toHaveText('DXF / DWG');
      await expect(page.locator('[data-opt="dxf.view"]')).toBeVisible();
      await expect(page.locator('[data-opt="dxf.unit"] option')).toHaveText(['mm', 'cm', 'm', 'pollici', 'piedi']);
      await expect(page.locator('[data-opt="dxf.fit"]')).toBeChecked();
      await page.keyboard.press('Escape');
      await expect(page.locator('.import-sheet')).toHaveCount(0);
      await openImport(omni, page, 'DOT');
      await expect(page.locator('.im-fmt.on > span')).toHaveText('DOT');
      await page.locator('.im-cancel').click();
      await expect(page.locator('.import-sheet')).toHaveCount(0);
      expect((await state(page)).objs.length).toBe(0);
    });
  });

  test.describe('8.2 SVG', () => {
    test('8.2.1 forme, sfumatura, tracciati, testo e immagine; nessuno script eseguito; un passo di Annulla', async ({ omni, page }) => {
      await openImport(omni, page, 'SVG');
      await chooseFile(page, 'disegno.svg');
      await expect(page.locator('.im-meta')).toContainText('12 oggetti');
      await expect(page.locator('.im-warnings')).toContainText('Immagini collegate a file esterni');
      const { title, report } = await doImport(page);
      expect(title).toContain('“disegno” è stato importato da SVG');
      expect(report).toContain('12 oggetti');
      const s = await state(page);
      expect(s.layers[0]).toMatchObject({ name: 'disegno', n: 12 });
      expect(s.selection).toBe(12);
      expect(await page.evaluate(() => !!window.__svgScript)).toBe(false);
      const by = (f) => s.objs.filter(f);
      // rettangolo con classe CSS, rettangolo arrotondato con sfumatura, cerchio, ellisse ruotata
      const blu = by(o => o.shape === 'Rectangle' && o.fill?.color === '#1e6fd9')[0];
      expect(blu).toMatchObject({ x: expect.any(Number), w: 100, h: 60 });
      expect(blu.stroke).toMatchObject({ color: '#0b3d7a', width: 2 });
      const grad = by(o => o.fill?.type === 'linear')[0];
      expect(grad).toMatchObject({ radius: 12 }); expect(grad.fill).toMatchObject({ color: '#ffcc00', color2: '#ff3300', angle: 0 });
      expect(by(o => o.shape === 'Circle' && o.fill?.color === '#2bb673')).toHaveLength(1);
      const ell = by(o => o.shape === 'Circle' && o.stroke?.color === '#cc0000')[0];
      expect(ell.rotation).toBeCloseTo(30, 3); expect(ell.w).toBeCloseTo(100, 3); expect(ell.stroke.pattern).toBe('dash');
      // goccia: forma personalizzata; anello: forma composta con il foro; onda: linea Bézier con la punta
      expect(by(o => o.shape === 'Custom' && o.fill?.color === '#7a5cff')).toHaveLength(1);
      const ring = by(o => o.shape === 'Compound')[0];
      expect(ring.polygons[0].length).toBe(2);
      const wave = by(o => o.type === 'line' && o.lineType === 'bezier')[0];
      expect(wave.head).toBe('filledArrow'); expect(wave.points.length).toBe(3);
      expect(by(o => o.type === 'line' && o.lineType === 'straight')[0].points.length).toBe(4);
      expect(by(o => o.isText)[0]).toMatchObject({ text: 'Titolo\nseconda riga' });
      expect(by(o => o.isText)[0].font).toMatchObject({ size: 18, bold: true });
      expect(by(o => o.image)).toHaveLength(1);
      expect(by(o => o.shape === 'Custom' && o.fill?.color === '#e0a800')).toHaveLength(1); // il simbolo <use>
      // i tre gruppi nidificati sono diventati uno, il gruppo vuoto è sparito
      expect(s.groups).toHaveLength(1);
      expect(by(o => o.group === s.groups[0].id)).toHaveLength(2);
      await omni.cmd('z');
      expect((await state(page)).objs.length).toBe(0);
    });
    test('8.2.2 scala (pixel, dimensioni reali, adatta al foglio), gruppi nidificati e livelli Inkscape', async ({ omni, page }) => {
      await openImport(omni, page, 'SVG');
      await chooseFile(page, 'disegno.svg');
      await expect(page.locator('.im-meta')).toContainText('400 × 300 pt');
      await option(page, 'svg.scale', 'real');
      await expect(page.locator('.im-meta')).toContainText('300 × 225 pt');
      await option(page, 'svg.scale', 'fit');
      await expect(page.locator('.im-meta')).toContainText('504 × 378 pt');
      await option(page, 'svg.flatten', false);
      await option(page, 'layer', 'file');
      await expect(page.locator('.im-meta')).toContainText('2 livelli');
      await doImport(page);
      const s = await state(page);
      expect(s.layers.slice(0, 2).map(l => l.name).sort()).toEqual(['Disegno', 'Sfondo']);
      expect(s.groups.map(g => g.name)).toEqual(['interno']);
      const bg = s.objs.find(o => o.fill?.color === '#f4f4f8');
      expect(bg.w).toBeCloseTo(504, 1);
    });
    test('8.2.3 un file che non è SVG dà un errore e Importa resta disattivato', async ({ omni, page }) => {
      await openImport(omni, page, 'SVG');
      const fc = page.waitForEvent('filechooser');
      await page.locator('.im-choose').click();
      await (await fc).setFiles({ name: 'rotto.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect></svg') });
      await expect(page.locator('.im-error')).toContainText('non è un file SVG leggibile');
      await expect(page.locator('.im-go')).toBeDisabled();
    });
  });

  test.describe('8.3 DXF e DWG', () => {
    test('8.3.1 DXF adattato al foglio, in una nuova area, con i livelli del file', async ({ omni, page }) => {
      await openImport(omni, page, 'DXF / DWG');
      await chooseFile(page, 'pianta.dxf');
      await expect(page.locator('.im-meta')).toContainText('18 oggetti');
      await expect(page.locator('.im-meta')).toContainText('5 livelli');
      await expect(page.locator('[data-opt="dxf.view"] option')).toHaveText(['Model Space', 'Paper Space: Paper Space']);
      await option(page, 'dest', 'area');
      const { report } = await doImport(page);
      expect(report).toContain('nella nuova area «pianta»');
      const s = await state(page);
      expect(s.canvases).toBe(2); expect(s.ci).toBe(1);
      expect(s.layers.map(l => l.name)).toEqual(['NASCOSTO', 'QUOTE', 'ASSI', 'MURI', '0']);
      expect(s.layers.find(l => l.name === 'NASCOSTO').visible).toBe(false);
      // il disegno è largo 7000 mm (l'asse va da −500 a 6500): adattato ai 504 pt utili del foglio, 0,072 pt per mm;
      // i righelli dell'area sono in millimetri del disegno
      expect(s.units).toBe('mm'); expect(s.scale).toBeCloseTo(0.072, 4);
      const wall = s.objs.find(o => o.shape === 'Custom' && o.stroke?.color === '#ff0000');
      expect(wall.w).toBeCloseTo(432, 0);
      expect(s.objs.find(o => o.type === 'line' && o.stroke.color === '#00ff00').stroke.pattern).toBe('dashdot');
      expect(s.groups.map(g => g.name).sort()).toEqual(['PORTA', 'PORTA', 'Quota']);
      // le porte sono sul livello 0 del blocco: prendono il colore del livello dell'inserimento (MURI, rosso)
      const door = s.groups.find(g => g.name === 'PORTA');
      expect(s.objs.filter(o => o.group === door.id).every(o => o.stroke.color === '#ff0000')).toBe(true);
      expect(s.objs.find(o => o.isText && o.text === 'Nota tecnica\nseconda riga')).toBeTruthy();
      expect(s.objs.find(o => o.isText && o.text === '6000').font.color).toBe('#0000ff');
      expect(s.objs.filter(o => o.fill?.type === 'solid' && !o.isText)).toHaveLength(2); // tratteggi
    });
    test('8.3.2 unità, dimensioni reali e opzioni (quote, testi, tratteggi, blocchi)', async ({ omni, page }) => {
      await openImport(omni, page, 'DXF / DWG');
      await chooseFile(page, 'pianta.dxf');
      await option(page, 'dxf.fit', false);
      await expect(page.locator('.im-meta')).toContainText('19843 × 16441 pt');
      await option(page, 'dxf.unit', 'cm');
      await expect(page.locator('.im-meta')).toContainText('198425 × 164409 pt');
      await option(page, 'dxf.unit', 'mm');
      await option(page, 'dxf.dims', false);
      await expect(page.locator('.im-warnings')).toContainText('Quote escluse dalle opzioni');
      await option(page, 'dxf.texts', false);
      await option(page, 'dxf.hatch', false);
      await option(page, 'dxf.blocks', false);
      await option(page, 'layer', 'new');
      // 18 − 4 della quota − 2 testi − 2 tratteggi − 1 sul livello spento (con «Nuovo livello» non si importa)
      await expect(page.locator('.im-meta')).toContainText('9 oggetti');
      await expect(page.locator('.im-warnings')).toContainText('livelli spenti o congelati');
      await doImport(page);
      const s = await state(page);
      expect(s.groups).toHaveLength(0);
      expect(s.objs.some(o => o.isText)).toBe(false);
      expect(s.layers[0]).toMatchObject({ name: 'pianta', n: 9 });
      const wall = s.objs.find(o => o.shape === 'Custom');
      expect(wall.w).toBeCloseTo(6000 * 72 / 25.4, 0);
      expect(s.units).toBe('pt'); // l'area corrente non cambia unità
    });
    test('8.3.3 Paper Space: riquadro, cartiglio e finestra sul Model Space in scala', async ({ omni, page }) => {
      await openImport(omni, page, 'DXF / DWG');
      await chooseFile(page, 'pianta.dxf');
      await option(page, 'dxf.fit', false);
      await option(page, 'dxf.view', 'layout:Paper Space');
      await expect(page.locator('.im-meta')).toContainText('1191 × 842 pt'); // A3, 420 × 297 mm
      await expect(page.locator('.im-warnings')).toContainText('Finestre di Paper Space');
      await doImport(page);
      const s = await state(page);
      expect(s.objs.find(o => o.isText && o.text === 'Tavola 1 - Pianta')).toBeTruthy();
      const win = s.groups.find(g => g.name === 'Finestra su Model Space');
      expect(win).toBeTruthy();
      // la finestra mostra 5500 mm di modello in 220 mm di foglio: il muro di 6000 mm è largo 240 mm
      const wall = s.objs.find(o => o.shape === 'Custom' && o.stroke?.color === '#ff0000');
      expect(wall.w).toBeCloseTo(240 * 72 / 25.4, 0);
    });
    test('8.3.4 DWG: convertito con LibreDWG e letto come DXF, con i suoi layout', async ({ omni, page }) => {
      test.setTimeout(60_000);
      await openImport(omni, page, 'DXF / DWG');
      await chooseFile(page, 'arco-2004.dwg');
      await expect(page.locator('.im-meta')).toContainText('1 oggetto');
      await expect(page.locator('.im-warnings')).toContainText('convertito in DXF con LibreDWG');
      await expect(page.locator('[data-opt="dxf.view"] option')).toHaveText(['Model Space', 'Paper Space: Layout1', 'Paper Space: Layout2']);
      await expect(page.locator('.ex-row', { hasText: '1 unità' })).toContainText('nel file: in');
      const { title } = await doImport(page);
      expect(title).toContain('importato da DWG');
      const s = await state(page);
      expect(s.objs).toHaveLength(1);
      expect(s.objs[0].type).toBe('line');
      expect(s.objs[0].points.length).toBeGreaterThan(10);
    });
    test('8.3.5 un file che non è DXF dà un errore', async ({ omni, page }) => {
      await openImport(omni, page, 'DXF / DWG');
      const fc = page.waitForEvent('filechooser');
      await page.locator('.im-choose').click();
      await (await fc).setFiles({ name: 'falso.dxf', mimeType: '', buffer: Buffer.from('questo non è un disegno') });
      await expect(page.locator('.im-error')).toContainText('non è un file DXF leggibile');
      await expect(page.locator('.im-go')).toBeDisabled();
    });
  });

  test.describe('8.4 DOT (Graphviz)', () => {
    test('8.4.1 oggetto complesso (Ortogonale: il grafo ha un ciclo) nella direzione del file, archi come connettori', async ({ omni, page }) => {
      await openImport(omni, page, 'DOT');
      await chooseFile(page, 'grafo.dot');
      await expect(page.locator('.im-text')).toHaveValue(/digraph Processo/);
      await expect(page.locator('.im-meta')).toContainText('8 oggetti');
      await expect(page.locator('.im-warnings')).toContainText('Sottografi');
      await expect(page.locator('[data-opt="graph.result"] option').first()).toHaveText('Oggetto complesso: Ortogonale');
      await doImport(page);
      const s = await state(page);
      expect(s.groups).toHaveLength(1);
      expect(s.groups[0]).toMatchObject({ name: 'Processo', layout: { type: 'orthogonal', direction: 'LR' } });
      const nodes = s.objs.filter(o => o.type !== 'line'), lines = s.objs.filter(o => o.type === 'line');
      expect(nodes.map(n => n.text).sort()).toEqual(['Analisi', 'Fine', 'Inizio', 'Va\nbene?']);
      expect(lines).toHaveLength(4);
      expect(lines.every(l => l.from && l.to && l.group === s.groups[0].id)).toBe(true);
      const x = (t) => nodes.find(n => n.text === t).x;
      expect(x('Inizio')).toBeLessThan(x('Analisi')); expect(x('Analisi')).toBeLessThan(x('Fine'));
      const shape = (t) => nodes.find(n => n.text === t).shape;
      expect([shape('Inizio'), shape('Va\nbene?'), shape('Fine'), shape('Analisi')]).toEqual(['Circle', 'Diamond', 'Circle', 'Rectangle']);
      expect(nodes.find(n => n.text === 'Analisi')).toMatchObject({ radius: 8 });
      expect(lines.find(l => l.text === 'no').stroke.pattern).toBe('dash');
      expect(lines.every(l => l.head === 'filledArrow')).toBe(true);
    });
    test('8.4.2 un albero diventa Gerarchia; forme indipendenti senza opzioni, unite da connettori', async ({ omni, page }) => {
      await openImport(omni, page, 'DOT');
      await page.locator('.im-text').fill('graph { a -- b; a -- c; a -- d; a -- e }');
      await ready(page);
      await expect(page.locator('[data-opt="graph.result"] option').first()).toHaveText('Oggetto complesso: Gerarchia');
      await expect(page.locator('[data-opt="graph.direction"] option')).toHaveCount(5); // dal file, ↓ ↑ → ←
      await option(page, 'graph.result', 'shapes');
      for (const k of ['graph.engine', 'graph.direction', 'graph.edges']) await expect(page.locator(`[data-opt="${k}"]`)).toHaveCount(0);
      await doImport(page);
      const s = await state(page);
      expect(s.groups).toHaveLength(0);
      const lines = s.objs.filter(o => o.type === 'line');
      expect(lines).toHaveLength(4);
      expect(lines.every(l => l.from && l.to)).toBe(true);
    });
    test('8.4.3 un DOT con errori di sintassi indica la riga', async ({ omni, page }) => {
      await openImport(omni, page, 'DOT');
      await page.locator('.im-text').fill('digraph {\n a -> ;\n}');
      await expect(page.locator('.im-error')).toContainText('riga 2');
      await expect(page.locator('.im-go')).toBeDisabled();
    });
  });

  test.describe('8.5 Mermaid', () => {
    test('8.5.1 diagramma di flusso: forme, etichette, stili, frecce e titolo', async ({ omni, page }) => {
      await openImport(omni, page, 'Mermaid');
      await chooseFile(page, 'flusso.mmd');
      await expect(page.locator('.im-meta')).toContainText('12 oggetti');
      await option(page, 'dest', 'document');
      const before = await page.locator('.doc-tab, [role="tab"]').count();
      const { report } = await doImport(page);
      expect(report).toContain('in un documento nuovo');
      const s = await state(page);
      expect(s.title).toBe('flusso');
      expect(await page.locator('.doc-tab, [role="tab"]').count()).toBeGreaterThanOrEqual(before);
      expect(s.groups[0]).toMatchObject({ name: 'Ordine', layout: { type: 'orthogonal', direction: 'LR' } }); // un ciclo: Ortogonale (sezione 44)
      const node = (t) => s.objs.find(o => o.type !== 'line' && o.text === t);
      expect(node('Ricevi ordine').shape).toBe('Terminator');
      expect(node('Disponibile?').shape).toBe('Diamond');
      expect(node('Magazzino').shape).toBe('Cylinder');
      expect(node('Fine')).toMatchObject({ shape: 'Circle' }); expect(node('Fine').w).toBe(node('Fine').h);
      expect(node('Fattura').shape).toBe('Parallelogram');
      expect(node('Spedisci').fill.color).toBe('#ffd7d7'); expect(node('Spedisci').stroke.color).toBe('#cc0000');
      expect(node('Fine').fill.color).toBe('#d4f7d4');
      const lines = s.objs.filter(o => o.type === 'line');
      expect(lines).toHaveLength(6);
      expect(lines.map(l => l.text).filter(Boolean).sort()).toEqual(['No', 'Sì']);
      expect(lines.filter(l => l.stroke.pattern === 'dot')).toHaveLength(1);
      expect(lines.filter(l => l.stroke.width === 2.5)).toHaveLength(2);
    });
    test('8.5.2 testo incollato, livello corrente; un tipo Mermaid non ancora importato dà errore', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 40);
      await openImport(omni, page, 'Mermaid');
      await page.locator('.im-text').fill('graph TD\n  A --> B\n  A --> C');
      await ready(page);
      await expect(page.locator('.im-meta')).toContainText('5 oggetti');
      await option(page, 'layer', 'current');
      await doImport(page);
      const s = await state(page);
      expect(s.layers).toHaveLength(1);
      expect(s.layers[0].n).toBe(6);
      const g = s.groups[0];
      expect(s.objs.find(o => o.text === 'B').y).toBeGreaterThan(s.objs.find(o => o.text === 'A').y); // TD: dall'alto in basso
      expect(g.layout).toMatchObject({ type: 'hierarchical', direction: 'TB' });
      await openImport(omni, page, 'Mermaid');
      await page.locator('.im-text').fill('journey\n  title Una giornata\n  section Mattina\n    Sveglia: 3: Io');
      await expect(page.locator('.im-error')).toContainText('«journey», che per ora non si importa');
      await expect(page.locator('.im-go')).toBeDisabled();
    });
  });

  test.describe('8.6 Riconoscimento del file', () => {
    test('8.6.1 un file scelto nella scheda sbagliata passa alla scheda del suo formato', async ({ omni, page }) => {
      await openImport(omni, page, 'SVG');
      await chooseFile(page, 'grafo.dot');
      await expect(page.locator('.im-fmt.on > span')).toHaveText('DOT');
      await expect(page.locator('.im-meta')).toContainText('8 oggetti');
    });
  });
});
