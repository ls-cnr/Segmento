// Sezione 33 – Testo v2, fase 7: esportazione .graffle. Il testo Ricco diventa RTF con i suoi stili; le formule (testi
// Formula, testi Ricchi con formule, etichette Formula) diventano immagini; «Adatta il testo alla forma» scrive la
// misura con cui il testo è disegnato (2026-12-15).
import { test, expect } from './support/omni.mjs';

// Esporta il documento in .graffle e ne legge data.plist: i testi RTF, le immagini, gli avvisi.
async function graffle(page) {
  return page.evaluate(async () => {
    const out = await Graffle.write(App.doc), zip = OgClone.zipRead(out.data);
    const plist = new TextDecoder().decode(await OgClone.entryBytes(zip.get('data.plist')));
    const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const texts = [...plist.matchAll(/<key>Text<\/key>\s*<string>([\s\S]*?)<\/string>/g)].map(m => un(m[1]));
    const images = [...zip.keys()].filter(n => /^image\d+\.png$/.test(n));
    const sizes = [];
    for (const n of images) { const b = await OgClone.entryBytes(zip.get(n)); const bm = await createImageBitmap(new Blob([b], { type: 'image/png' })); sizes.push([bm.width, bm.height]); }
    return { texts, images, sizes, imageIDs: [...plist.matchAll(/<key>ImageID<\/key>\s*<integer>(\d+)/g)].length, warnings: out.warnings };
  });
}
async function add(page, objs) {
  await page.evaluate(async (objs) => {
    await MathTeX.load();
    for (const d of objs) {
      if (d.line) { const [a, b] = d.line.map(([x, y]) => { const s = App.makeShape(x, y, 60, 40); App.addObject(s); return s; }); const l = App.makeLine(Model.center(a), Model.center(b), a.id, b.id); Object.assign(l, d.props); App.addObject(l); }
      else { const s = App.makeShape(...d.box); Object.assign(s, d.props); App.addObject(s); }
    }
    App.changed();
  }, objs);
}

test.describe('33 .graffle e testo v2', () => {
  test('33.1 testo Ricco → RTF con titolo, grassetto, corsivo, sottolineato, barrato, codice, elenchi', async ({ page }) => {
    await add(page, [{ box: [40, 40, 240, 140], props: { textMode: 'markdown', text: '# Titolo\n- **uno** e *due*\n- ++tre++ ~~quattro~~ `cinque`\n3. a' } }]);
    const g = await graffle(page);
    const t = g.texts.find(s => s.includes('Titolo'));
    expect(t).toContain('Menlo-Regular');                                // il font del codice
    expect(t).toMatch(/\\fs38\\b\\i0\\ulnone\\strike0 \\cf2 Titolo/);     // titolo: 12 × 1,6 ≈ 19 pt, grassetto
    expect(t).toMatch(/\\b\\i0\\ulnone\\strike0 \\cf2 uno/);
    expect(t).toMatch(/\\b0\\i\\ulnone\\strike0 \\cf2 due/);
    expect(t).toMatch(/\\ul\\strike0 \\cf2 tre/);
    expect(t).toMatch(/\\strike\\strikec0 \\cf2 quattro/);
    expect(t).toMatch(/\\f1\\fs24[^ ]* \\cf2 cinque/);
    expect(t).toContain('\\u8226 \\tab');                               // il punto dell'elenco
    expect(t).toContain('3.\\tab');                                      // il numero come scritto
    expect(t).toContain('\\li360\\fi-240');                              // il rientro delle voci
    expect(g.images).toHaveLength(0);
  });

  test('33.2 formule come immagini: testo Formula, testo Ricco con formula, etichetta Formula; con l\'avviso', async ({ page }) => {
    await add(page, [
      { box: [40, 40, 160, 80], props: { textMode: 'latex', text: '\\frac{a}{b}' } },
      { box: [240, 40, 200, 80], props: { textMode: 'markdown', text: 'Area: $\\pi r^2$' } },
      { line: [[40, 220], [300, 220]], props: { textMode: 'latex', text: 'x^2' } },
    ]);
    const g = await graffle(page);
    expect(g.images).toHaveLength(3);
    expect(g.imageIDs).toBe(3);
    for (const [w, h] of g.sizes) { expect(w).toBeGreaterThan(20); expect(h).toBeGreaterThan(20); }   // ingrandite (fino a 4×)
    expect(g.texts.some(s => s.includes('frac') || s.includes('Area'))).toBe(false);                  // niente sorgente come testo
    expect(g.warnings.join(' ')).toContain('immagini');
  });

  test('33.3 una formula con un errore resta testo (il sorgente); il testo semplice non cambia', async ({ page }) => {
    await add(page, [
      { box: [40, 40, 160, 80], props: { textMode: 'latex', text: '\\frac{a' } },
      { box: [240, 40, 160, 80], props: { text: 'Semplice **non** Markdown' } },
    ]);
    const g = await graffle(page);
    expect(g.images).toHaveLength(0);
    expect(g.texts.some(s => s.includes('\\\\frac\\{a'))).toBe(true);
    expect(g.texts.some(s => s.includes('Semplice **non** Markdown'))).toBe(true);
  });

  test('33.4 «Adatta il testo alla forma»: nel file la misura con cui il testo è disegnato', async ({ page }) => {
    await add(page, [{ box: [40, 40, 200, 60], props: { text: 'Adatta', textFit: 'size' } }]);
    const size = await page.evaluate(() => Render.fitSize(App.canvas().layers[0].objects.at(-1)));
    expect(size).toBeGreaterThan(12);
    const g = await graffle(page);
    expect(g.texts.find(s => s.includes('Adatta'))).toContain(`\\fs${size * 2} `);
  });

  test('33.5 il .graffle esportato si riapre: il testo Ricco come testo con gli elenchi', async ({ page }) => {
    await add(page, [{ box: [40, 40, 240, 120], props: { textMode: 'markdown', text: '# Titolo\n- **uno**\n- due' } }]);
    const text = await page.evaluate(async () => {
      const out = await Graffle.write(App.doc), back = await Graffle.read(out.data, 'x.graffle');
      return (back.doc || back).canvases[0].layers.flatMap(l => l.objects).find(o => o.text && o.text.includes('Titolo')).text;
    });
    expect(text).toBe('Titolo\n•\tuno\n•\tdue');
  });
});
