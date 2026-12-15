// Sezione 27 – Testo v2, fase 3 (docs/ANALISI_TESTO_V2.md): il Markdown si disegna. Titoli, elenchi, grassetto,
// corsivo, sottolineato, codice e formule $…$ / $$…$$, nella forma, nel testo libero e nell'etichetta di una linea;
// lo stesso disegno nelle esportazioni (2026-12-15).
import { test, expect } from './support/omni.mjs';

const EXP = { area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] };
async function mdShape(page, text, extra = {}) {
  return page.evaluate(async ({ text, extra }) => {
    const a = App.makeShape(60, 60, 280, 200, 'shape', { text }); a.textMode = 'markdown'; Object.assign(a, extra);
    App.addObject(a); App.changed();
    if (Markdown.hasMath(text)) { await MathTeX.load(); App.render(); }
    return a.id;
  }, { text, extra });
}
const texts = (omni, id) => omni.svg(id).locator('.md-text text').evaluateAll(ts => ts.map(t => ({ s: t.textContent, w: t.getAttribute('font-weight'), st: t.getAttribute('font-style'), u: t.getAttribute('text-decoration'), f: t.getAttribute('font-family'), size: +t.getAttribute('font-size'), y: +t.getAttribute('y'), x: +t.getAttribute('x') })));

test.describe('27 Markdown', () => {
  test('27.1 lettura: titoli, elenchi, numeri, formule su una riga, segni inline e \\ per tenere un segno', async ({ page }) => {
    const r = await page.evaluate(() => {
      const b = Markdown.parse('# T\n- a\n  - b\n3. c\n$$x$$\n\ntesto');
      const i = Markdown.inline('**g** *c* ++s++ `k` $m$ \\*no\\*');
      return { kinds: b.map(x => x.kind + (x.level || '') + (x.indent ?? '') + (x.num || '')), runs: i.map(x => x.t === 'math' ? 'M:' + x.src : (x.b ? 'B' : '') + (x.i ? 'I' : '') + (x.u ? 'U' : '') + (x.code ? 'C' : '') + ':' + x.s) };
    });
    expect(r.kinds).toEqual(['h1', 'li0', 'li1', 'ol03', 'math', 'gap', 'p']);
    expect(r.runs).toEqual(['B:g', ':' + ' ', 'I:c', ': ', 'U:s', ': ', 'C:k', ': ', 'M:m', ': *no*']);
  });

  test('27.2 nella forma: grassetto, corsivo, sottolineato e codice come testo SVG con il loro stile', async ({ omni, page }) => {
    const id = await mdShape(page, 'Uno **forte** e *piano* e ++sotto++ e `x=1`');
    await expect(omni.svg(id).locator('.md-text')).toHaveCount(1);
    expect(await omni.svg(id).locator('foreignObject').count()).toBe(0);
    const t = await texts(omni, id);
    expect(t.find(x => x.s === 'forte').w).toBe('700');
    expect(t.find(x => x.s === 'piano').st).toBe('italic');
    expect(t.find(x => x.s === 'sotto').u).toBe('underline');
    expect(t.find(x => x.s === 'x=1').f).toMatch(/^Menlo/);
    await expect(omni.svg(id).locator('.md-text rect')).toHaveCount(1);   // il fondo del codice
    expect(await page.evaluate((id) => App.find(id).text, id)).toBe('Uno **forte** e *piano* e ++sotto++ e `x=1`');
  });

  test('27.3 titoli più grandi e in grassetto; elenchi con il segno nel rientro', async ({ omni, page }) => {
    const id = await mdShape(page, '# Grande\n## Medio\ntesto\n- voce\n1. prima', { textAlign: 'left' });
    const t = await texts(omni, id);
    const size = (s) => t.find(x => x.s === s).size;
    expect(size('Grande')).toBeGreaterThan(size('Medio'));
    expect(size('Medio')).toBeGreaterThan(size('testo'));
    expect(t.find(x => x.s === 'Grande').w).toBe('700');
    expect(t.find(x => x.s === '•')).toBeTruthy();
    expect(t.find(x => x.s === '1.')).toBeTruthy();
    expect(t.find(x => x.s === 'voce').x).toBeGreaterThan(t.find(x => x.s === 'testo').x + 5);
  });

  test('27.4 a capo nella larghezza della forma; senza «A capo» una riga sola', async ({ omni, page }) => {
    const long = 'parola '.repeat(30).trim();
    const id = await mdShape(page, long, { w: 160 });
    const lines = async () => new Set((await texts(omni, id)).map(x => x.y)).size;
    expect(await lines()).toBeGreaterThan(3);
    const maxX = await omni.svg(id).locator('.md-text').evaluate(g => g.getBBox().x + g.getBBox().width);
    expect(maxX).toBeLessThanOrEqual(160);
    await page.evaluate((id) => { App.find(id).wrap = false; App.changed(); }, id);
    expect(await lines()).toBe(1);
  });

  test('27.5 formule: $…$ nella riga, $$…$$ su una riga sola; una formula sbagliata è il sorgente in rosso', async ({ omni, page }) => {
    const id = await mdShape(page, 'area $\\pi r^2$ qui\n$$\\frac{a}{b}$$\nma $\\frac{1}{$ no');
    await expect(omni.svg(id).locator('.md-text .math')).toHaveCount(2);
    const red = await omni.svg(id).locator('.md-text text[fill="#c62828"]').allTextContents();
    expect(red.join('')).toContain('$\\frac{1}{$');
  });

  test('27.6 testo libero in Markdown: la misura segue il testo impaginato', async ({ page }) => {
    const r = await page.evaluate(() => {
      const t = App.makeShape(100, 100, 30, 20, 'text', { text: 'x' }); t.isText = true; App.addObject(t);
      t.textMode = 'markdown'; t.text = '# Un titolo lungo\nriga'; App.autosize(t); App.changed();
      const L = Markdown.layout(t.text, t.font, { lineHeight: t.font.lineHeight || 1.2 }), pad = Render.textPad(t);
      return { w: t.w, h: t.h, lw: L.w + pad.x * 2, lh: L.h + pad.y * 2 };
    });
    expect(Math.abs(r.w - r.lw)).toBeLessThan(4);
    expect(Math.abs(r.h - r.lh)).toBeLessThan(2);
  });

  test('27.7 etichetta di una linea in Markdown: righe centrate, grassetto e formula', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await page.evaluate(async (id) => { await MathTeX.load(); const l = App.find(id); l.text = '**usa**\n$\\alpha$'; l.textMode = 'markdown'; App.changed(); }, link.id);
    const lab = omni.svg(link.id).locator('.line-label');
    await expect(lab.locator('.md-text')).toHaveCount(1);
    await expect(lab.locator('.md-text text[font-weight="700"]')).toHaveText('usa');
    await expect(lab.locator('.md-text .math')).toHaveCount(1);
  });

  test('27.8 esportazioni: SVG valido con il Markdown, PDF con grassetto, corsivo e Courier', async ({ page }) => {
    await mdShape(page, '# Titolo\n**g** *c* `k` $x^2$');
    const r = await page.evaluate(async (EXP) => {
      const dec = (f) => typeof f.data === 'string' ? f.data : new TextDecoder('latin1').decode(f.data);
      const svg = dec((await Exporter.generate({ ...EXP, format: 'svg' }))[0]);
      const pdf = dec((await Exporter.generate({ ...EXP, format: 'pdf' }))[0]);
      return { ok: !new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror'), md: svg.includes('md-text'), math: svg.includes('class="math"'), bold: pdf.includes('Helvetica-Bold'), it: pdf.includes('Helvetica-Oblique'), mono: pdf.includes('Courier') };
    }, EXP);
    expect(r).toEqual({ ok: true, md: true, math: true, bold: true, it: true, mono: true });
  });

  test('27.9 allineamento e posizione: a sinistra in alto il testo parte dai margini; senza formule il motore non si carica', async ({ omni, page }) => {
    const loadedBefore = await page.evaluate(() => MathTeX.ready);
    const id = await mdShape(page, 'solo **testo**', { textAlign: 'left', vAlign: 'top' });
    const t = await texts(omni, id);
    expect(t[0].x).toBeCloseTo(4, 0);
    expect(t[0].y).toBeGreaterThan(4); expect(t[0].y).toBeLessThan(20);
    if (!loadedBefore) expect(await page.evaluate(() => MathTeX.ready)).toBe(false);
  });

  test('27.10 barrato: ~~x~~ si disegna con la riga sopra il testo', async ({ omni, page }) => {
    const id = await mdShape(page, 'non ~~questo~~ ma');
    const t = await texts(omni, id);
    expect(t.find(x => x.s === 'questo').u).toBe('line-through');
  });
});
