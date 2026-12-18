// Sezione 29 – Testo v2, fase 5 (docs/ANALISI_TESTO_V2.md §2.7): «Adatta alla forma». Il testo prende la misura di
// serie più grande con cui sta nella forma (andando a capo senza spezzare le parole), la segue quando la forma cambia,
// e vale per testo semplice, Markdown e LaTeX (2026-12-15).
import { test, expect } from './support/omni.mjs';

const drawnSize = (page, id) => page.evaluate((id) => {
  const g = document.querySelector(`#paper [data-id="${id}"]`);
  const div = g.querySelector('.og-text'); if (div) return parseFloat(div.style.fontSize);
  const t = g.querySelector('.md-text text'); return t ? +t.getAttribute('font-size') : null;
}, id);

test.describe('29 Adatta alla forma', () => {
  test('29.1 la voce nel riquadro: misura di serie che ci sta, campo dimensione bloccato con la misura scelta', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 200, 100);
    await page.evaluate((id) => { App.find(id).text = 'Testo che si adatta'; App.changed(); }, a.id);
    await omni.clickObj(a.id);
    await omni.setField('textFit', 'size', 'textPosition');
    const r = await page.evaluate((id) => ({ fit: App.find(id).textFit, size: App.find(id).font.size, chosen: Render.fitSize(App.find(id)) }), a.id);
    expect(r.fit).toBe('size');
    expect(r.size).toBe(12);                                    // la misura del testo resta nel file
    expect(await page.evaluate(() => Render.STANDARD_SIZES)).toContain(r.chosen);
    expect(r.chosen).toBeGreaterThan(12);
    expect(await drawnSize(page, a.id)).toBe(r.chosen);
    await omni.openPane('text');
    const f = page.locator('#inspector [data-k="font.size"]').first();
    await expect(f).toBeDisabled();
    await expect(f).toHaveValue(String(r.chosen));
    await expect(f).toHaveAttribute('title', /Adatta alla forma/);
  });

  test('29.2 la misura segue la forma: più grande, più piccola', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const a = App.makeShape(80, 80, 160, 80, 'shape', { text: 'Ciao mondo' }); a.textFit = 'size'; App.addObject(a); App.changed(); return a.id; });
    const s1 = await drawnSize(page, id);
    await page.evaluate((id) => { const o = App.find(id); o.w = 400; o.h = 200; App.changed(); }, id);
    const s2 = await drawnSize(page, id);
    await page.evaluate((id) => { const o = App.find(id); o.w = 80; o.h = 40; App.changed(); }, id);
    const s3 = await drawnSize(page, id);
    expect(s2).toBeGreaterThan(s1); expect(s3).toBeLessThan(s1);
  });

  test('29.3 nessuna parola spezzata; se non ci sta nemmeno alla misura minima, la minima', async ({ page }) => {
    const r = await page.evaluate(() => {
      const mk = (w, h, t) => { const a = App.makeShape(50, 50, w, h, 'shape', { text: t }); a.textFit = 'size'; App.addObject(a); return a; };
      const a = mk(120, 200, 'Precipitevolissimevolmente'), b = mk(30, 12, 'Un testo troppo lungo per una forma così piccola');
      App.changed();
      const S = Render.fitSize(a), w = Render.measureText('Precipitevolissimevolmente', { ...a.font, size: S }).width;
      const next = Render.STANDARD_SIZES[Render.STANDARD_SIZES.indexOf(S) + 1];
      const wNext = Render.measureText('Precipitevolissimevolmente', { ...a.font, size: next }).width;
      return { w, wNext, room: a.w - 8, small: Render.fitSize(b) };
    });
    expect(r.w).toBeLessThanOrEqual(r.room + .5);
    expect(r.wNext).toBeGreaterThan(r.room);
    expect(r.small).toBe(6);
  });

  test('29.4 Markdown e LaTeX si adattano anche loro', async ({ page }) => {
    const r = await page.evaluate(async () => {
      await MathTeX.load();
      const mk = (t, m) => { const a = App.makeShape(50, 50, 220, 120, 'shape', { text: t }); a.textFit = 'size'; a.textMode = m; App.addObject(a); return a; };
      const md = mk('# Titolo\n**uno**', 'markdown'), lx = mk('\\frac{a+b}{c}', 'latex');
      App.changed();
      const pad = 4, F = MathTeX.formula(lx.text), S = Render.fitSize(lx);
      const L = Markdown.layout(md.text, { ...md.font, size: Render.fitSize(md) }, { maxW: 212, lineHeight: 1.2 });
      return { md: Render.fitSize(md), lx: S, lxW: F.w * S, lxH: F.h * S, mdW: L.w, mdH: L.h, room: [220 - pad * 2, 120 - pad * 2] };
    });
    expect(r.md).toBeGreaterThan(12); expect(r.lx).toBeGreaterThan(12);
    expect(r.lxW).toBeLessThanOrEqual(r.room[0] + .5); expect(r.lxH).toBeLessThanOrEqual(r.room[1] + .5);
    expect(r.mdW).toBeLessThanOrEqual(r.room[0] + .5); expect(r.mdH).toBeLessThanOrEqual(r.room[1] + .5);
  });

  test('29.5 si salva (file 1.2) e si riapre; l\'SVG esportato usa la misura scelta; la modifica è alla stessa misura', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const a = App.makeShape(80, 80, 300, 120, 'shape', { text: 'Grande' }); a.textFit = 'size'; App.addObject(a); App.changed(); return a.id; });
    const S = await page.evaluate((id) => Render.fitSize(App.find(id)), id);
    expect(await omni.reopen('adatta.oc')).toBe(true);
    const o = await page.evaluate(() => App.canvas().layers[0].objects[0]);
    expect(o.textFit).toBe('size');
    const svg = await page.evaluate(async () => { const f = (await Exporter.generate({ area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }], format: 'svg' }))[0]; return typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data); });
    expect(svg).toContain(`font-size="${S}"`);
    await page.evaluate(() => { const o = App.canvas().layers[0].objects[0]; App.select([o.id]); App.beginTextEdit(o); });
    expect(parseFloat(await page.locator('#text-editor').evaluate(e => e.style.fontSize))).toBeCloseTo(S * await page.evaluate(() => App.zoom), 1);
    await page.evaluate(() => App.commitTextEdit(true));
  });
});
