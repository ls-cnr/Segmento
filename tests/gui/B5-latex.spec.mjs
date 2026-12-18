// Sezione 26 – Testo v2, fase 2 (docs/ANALISI_TESTO_V2.md): LaTeX con MathJax. La formula si disegna come tracciati
// nella forma e nell'etichetta di una linea; un errore mostra il sorgente in rosso e il messaggio nel riquadro Testo;
// la modifica mostra il sorgente con l'anteprima; le esportazioni contengono la formula (2026-12-15).
import { test, expect } from './support/omni.mjs';

const EXP = { area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] };
async function formulaShape(page, text, extra = {}) {
  return page.evaluate(async ({ text, extra }) => {
    const a = App.makeShape(80, 80, 220, 110, 'shape', { text }); a.textMode = 'latex'; Object.assign(a, extra);
    App.addObject(a); App.select([a.id]); App.changed();
    await MathTeX.load(); App.render();
    return a.id;
  }, { text, extra });
}

test.describe('26 LaTeX', () => {
  test('26.1 una formula nella forma: tracciati nel colore del testo, centrata nella forma; il sorgente resta nel testo', async ({ omni, page }) => {
    const id = await formulaShape(page, '\\frac{a}{b} + \\sqrt{x}', { font: { family: 'Helvetica', size: 18, color: '#1d4ed8' } });
    const g = omni.svg(id).locator('.math');
    await expect(g).toHaveCount(1);
    expect(await g.locator('path').count()).toBeGreaterThan(3);
    expect(await g.evaluate(e => [...e.querySelectorAll('path')].every(p => p.getAttribute('fill') === '#1d4ed8'))).toBe(true);
    // centrata: il riquadro della formula ha lo stesso centro della forma
    const c = await page.evaluate((id) => {
      const o = App.find(id), r = document.querySelector(`#paper [data-id="${id}"] .math`).getBoundingClientRect(), s = document.querySelector(`#paper [data-id="${id}"] .hit`).getBoundingClientRect();
      return { dx: Math.abs((r.left + r.right) / 2 - (s.left + s.right) / 2), dy: Math.abs((r.top + r.bottom) / 2 - (s.top + s.bottom) / 2), text: o.text };
    }, id);
    expect(c.dx).toBeLessThan(2); expect(c.dy).toBeLessThan(2);
    expect(c.text).toBe('\\frac{a}{b} + \\sqrt{x}');
    expect(await omni.svg(id).locator('foreignObject').count()).toBe(0);
  });

  test('26.2 allineamento: a sinistra e in alto la formula parte dai margini', async ({ omni, page }) => {
    const id = await formulaShape(page, 'x^2', { textAlign: 'left', vAlign: 'top' });
    const d = await page.evaluate((id) => {
      const z = App.zoom, r = document.querySelector(`#paper [data-id="${id}"] .math`).getBoundingClientRect(), s = document.querySelector(`#paper [data-id="${id}"] .hit`).getBoundingClientRect();
      return { x: (r.left - s.left) / z, y: (r.top - s.top) / z };
    }, id);
    expect(d.x).toBeGreaterThan(2); expect(d.x).toBeLessThan(8);
    expect(d.y).toBeGreaterThan(2); expect(d.y).toBeLessThan(8);
  });

  test('26.3 una formula sbagliata: il sorgente in rosso e il messaggio nel riquadro Testo', async ({ omni, page }) => {
    const id = await formulaShape(page, '\\frac{a}{', { text: '\\frac{a}{' });
    await expect(omni.svg(id).locator('.math')).toHaveCount(0);
    await expect(omni.svg(id).locator('.og-text')).toHaveCSS('color', 'rgb(198, 40, 40)');
    await omni.openPane('text');
    await expect(page.locator('#inspector [data-tm-error]')).toBeVisible();
    await expect(page.locator('#inspector [data-tm-error]')).toContainText('Errore nella formula');
  });

  test('26.4 modifica: il sorgente in monospazio e l\'anteprima che segue quello che si scrive; Invio conferma', async ({ omni, page }) => {
    const id = await formulaShape(page, 'a+b');
    await page.evaluate((id) => App.beginTextEdit(App.find(id)), id);
    const ed = page.locator('#text-editor');
    await expect(ed).toHaveClass(/latex-source/);
    expect(await ed.evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/monospace|Menlo/);
    await expect(omni.svg(id).locator('.math')).toHaveCount(0);   // mentre si scrive, la formula è nell'anteprima
    const pv = page.locator('#latex-preview');
    await expect(pv).toBeVisible();
    await expect(pv.locator('svg .math')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('\\frac{1}{');
    await expect(pv.locator('.lp-err')).toBeVisible();
    await page.keyboard.type('2}');
    await expect(pv.locator('svg .math')).toHaveCount(1);
    await page.evaluate(() => App.commitTextEdit());
    await expect(pv).toBeHidden();
    expect(await page.evaluate((id) => App.find(id).text, id)).toBe('\\frac{1}{2}');
    await expect(omni.svg(id).locator('.math')).toHaveCount(1);
  });

  test('26.5 testo libero in LaTeX: la sua misura è quella della formula', async ({ page }) => {
    const r = await page.evaluate(async () => {
      await MathTeX.load();
      const t = App.makeShape(100, 100, 40, 20, 'text', { text: 'x' }); t.isText = true; App.addObject(t); App.select([t.id]);
      App.inspectorSet ? null : null;
      t.textMode = 'latex'; t.text = '\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}'; App.autosize(t); App.changed();
      const F = MathTeX.formula(t.text), pad = Render.textPad(t);
      return { w: t.w, h: t.h, fw: F.w * t.font.size + pad.x * 2, fh: F.h * t.font.size + pad.y * 2 };
    });
    expect(Math.abs(r.w - r.fw)).toBeLessThan(4);
    expect(Math.abs(r.h - r.fh)).toBeLessThan(2);
  });

  test('26.6 etichetta di una linea in LaTeX: la formula al centro, sul fondo dell\'etichetta', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await page.evaluate(async (id) => { await MathTeX.load(); const l = App.find(id); l.text = '\\alpha \\to \\beta'; l.textMode = 'latex'; App.changed(); }, link.id);
    const lab = omni.svg(link.id).locator('.line-label');
    await expect(lab.locator('.math')).toHaveCount(1);
    await expect(lab.locator('text')).toHaveCount(0);
    const box = await page.evaluate((id) => { const b = Render.lineLabelBox(App.find(id), App.find.bind(App)); return { w: b.w, h: b.h, math: !!b.math }; }, link.id);
    expect(box.math).toBe(true);
    expect(box.h).toBeGreaterThan(8);
  });

  test('26.7 esportazioni: SVG e PDF contengono la formula come tracciati nel suo colore, EPS e PNG si generano', async ({ page }) => {
    await formulaShape(page, 'e^{i\\pi} + 1 = 0', { font: { family: 'Helvetica', size: 16, color: '#ff0000' } });
    const r = await page.evaluate(async (EXP) => {
      const dec = (f) => typeof f.data === 'string' ? f.data : new TextDecoder('latin1').decode(f.data);
      const svg = dec((await Exporter.generate({ ...EXP, format: 'svg' }))[0]);
      const pdf = dec((await Exporter.generate({ ...EXP, format: 'pdf' }))[0]);
      const eps = dec((await Exporter.generate({ ...EXP, format: 'eps' }))[0]);
      const png = (await Exporter.generate({ ...EXP, format: 'png' }))[0];
      return { svgMath: (svg.match(/class="math"/g) || []).length, svgRed: svg.includes('fill="#ff0000"'), svgOdd: svg.includes('currentColor') || svg.includes('__C__'), pdfRed: (pdf.match(/1 0 0 rg/g) || []).length, epsLen: eps.length, png: (png.data.byteLength || png.data.length) > 500 };
    }, EXP);
    expect(r.svgMath).toBe(1); expect(r.svgRed).toBe(true); expect(r.svgOdd).toBe(false);
    expect(r.pdfRed).toBeGreaterThan(3);
    expect(r.epsLen).toBeGreaterThan(1000); expect(r.png).toBe(true);
  });

  test('26.8 senza il motore la formula si vede come sorgente; caricato, si ridisegna da sola', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const a = App.makeShape(80, 80, 200, 100, 'shape', { text: 'x_1' }); a.textMode = 'latex'; App.addObject(a); App.changed();
      const before = { math: document.querySelectorAll(`#paper [data-id="${a.id}"] .math`).length, src: document.querySelector(`#paper [data-id="${a.id}"] .og-text`)?.textContent };
      await MathTeX.load(); await new Promise(r => setTimeout(r, 50));
      return { before, ready: MathTeX.ready, after: document.querySelectorAll(`#paper [data-id="${a.id}"] .math`).length };
    });
    if (r.before.math === 0) expect(r.before.src).toBe('x_1');   // primo disegno prima del caricamento: il sorgente
    expect(r.ready).toBe(true);
    expect(r.after).toBe(1);
  });

  test('26.9 l\'SVG esportato con etichette di linea semplici e in LaTeX è XML valido', async ({ omni, page }) => {
    const { link } = await omni.scene();
    const r = await page.evaluate(async ({ id, EXP }) => {
      await MathTeX.load();
      App.find(id).text = 'sì'; App.changed();
      const parse = async () => { const f = (await Exporter.generate({ ...EXP, format: 'svg' }))[0]; const s = typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data); return !new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'); };
      const simple = await parse();
      const l = App.find(id); l.text = '\\alpha'; l.textMode = 'latex'; App.changed();
      return { simple, latex: await parse() };
    }, { id: link.id, EXP });
    expect(r).toEqual({ simple: true, latex: true });
  });
});
