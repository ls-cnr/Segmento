// Sezione 72 – Riempimento a reticolo (fill.type "pattern", js/patterns.js)
import { test, expect } from './support/omni.mjs';

const field = (page, k) => page.locator(`#inspector [data-k="${k}"]`);

test.describe('72 Riempimento a reticolo', () => {
  test('72.1 dall\'inspector: motivo, modulo, spessore, angolo, colori; un passo di Annulla per modifica', async ({ omni, page }) => {
    const { id } = await omni.drawShape(60, 60, 160, 120);
   
    const fill = async () => (await omni.obj(id)).fill, drawn = page.locator(`#content [data-id="${id}"] pattern`);
    await omni.setField('fill.type', 'solid', 'fill'); await expect(field(page, 'fill.pattern')).toBeHidden();
    await omni.setField('fill.type', 'pattern', 'fill');
    await expect(drawn).toHaveAttribute('data-motif', 'lines 12 1 0 0 0');
    await expect(field(page, 'fill.size')).toHaveValue('12'); await expect(field(page, 'fill.line')).toHaveValue('1');
    await omni.setField('fill.pattern', 'bricks', 'fill'); expect((await fill()).pattern).toBe('bricks');
    await omni.setField('fill.size', '20', 'fill'); await omni.setField('fill.line', '2', 'fill'); await omni.setField('fill.turn', '30', 'fill');
    await expect(drawn).toHaveAttribute('data-motif', 'bricks 20 2 30 0 0');
    await omni.choosePaletteColor('fill.color2', '#007aff');
    await expect(drawn.locator('path')).toHaveAttribute('stroke', '#007aff');
    await page.evaluate(() => App.undo()); await page.evaluate(() => App.undo());
    expect((await fill()).turn).toBeUndefined(); expect((await fill()).line).toBe(2);
    await omni.setField('fill.type', 'solid', 'fill'); await expect(drawn).toHaveCount(0); await expect(field(page, 'fill.size')).toBeHidden();
  });

  test('72.2 ogni motivo si ripete senza giunture: <pattern> e tracciati estesi danno lo stesso disegno', async ({ page }) => {
    const bad = await page.evaluate(async () => {
      const pixels = async (inner, defs = '') => {
        const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">${defs}<rect width="120" height="120" fill="#fff"/>${inner}</svg>`);
        await img.decode(); const c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, 240, 240).data;
      };
      const out = [];
      for (const pattern of Patterns.NAMES) for (const turn of [0, 30]) {
        const f = { pattern, size: 10, line: 1.5, turn, color: '#ffffff', color2: '#000000' }, at = { x: 3, y: 5 };
        const a = await pixels('<rect width="120" height="120" fill="url(#p)"/>', `<defs>${Patterns.def('p', f, at)}</defs>`), b = await pixels(Patterns.cover(f, { x: 0, y: 0, w: 120, h: 120 }, at));
        let diff = 0, ink = 0; for (let i = 0; i < a.length; i += 4) { diff += Math.abs(a[i] - b[i]); ink += 255 - b[i]; }
        if (!(ink > 0) || diff / ink > .3) out.push([pattern, turn, +(diff / ink).toFixed(3)]);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('72.3 formato 1.3: si salva e si riapre uguale, i valori errati si riparano; senza reticoli la versione non cambia', async ({ omni, page }) => {
    const { id } = await omni.drawShape(60, 60, 100, 80);
    const r = await page.evaluate(async (id) => {
      const o = App.find(id), before = OgClone.needsVersion(App.doc), fill = { ...o.fill, type: 'pattern', pattern: 'slabs', size: 18, line: .5, turn: 15 };
      o.fill = { ...fill }; const version = OgClone.needsVersion(App.doc), good = await OgClone.read(await OgClone.write(App.doc));
      o.fill = { ...fill, pattern: 'marmo', size: -4, turn: 'x' }; const fixed = await OgClone.read(await OgClone.write(App.doc));
      const of = (d) => d.doc.canvases[0].layers.flatMap(l => l.objects).find(q => q.id === id).fill;
      return { before, version, same: JSON.stringify(of(good)) === JSON.stringify(fill), warnings: good.warnings.length, fixed: of(fixed), repaired: fixed.warnings.length };
    }, id);
    expect(r).toMatchObject({ before: '1.0', version: '1.3', same: true, warnings: 0, fixed: { pattern: 'lines', size: 2, line: .5, turn: 0 } });
    expect(r.repaired).toBeGreaterThan(0);
  });

  test('72.4 EPS (stesso percorso del PDF): linee vettoriali; un reticolo semitrasparente diventa immagine', async ({ omni, page }) => {
    const { id } = await omni.drawShape(60, 60, 100, 80);
    const eps = async (fill) => page.evaluate(async ([id, fill]) => {
      const o = App.find(id); o.fill = { ...o.fill, type: 'pattern', pattern: 'bricks', size: 12, line: 1, opacity: 1, color: '#eeeeee', color2: '#aa3300', ...fill }; App.render();
      const [f] = await Exporter.generate({ format: 'eps', area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, scale: 1, margin: 0, sizes: [] });
      const v = f.data ?? f.bytes ?? f; return typeof v === 'string' ? v : new TextDecoder('latin1').decode(v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : v);
    }, [id, fill]);
    const lines = (s) => (s.match(/ lineto/g) || []).length, picture = (s) => /colorimage|\bimage\b/.test(s);
    const sharp = await eps({}); expect(lines(sharp)).toBeGreaterThan(60); expect(picture(sharp)).toBe(false);
    expect(picture(await eps({ opacity: .5 }))).toBe(true);
    expect(picture(await eps({ pattern: 'grid', size: 2, line: .2, opacity: 1 }))).toBe(false);
  });

  test('72.5 .graffle: resta il colore di fondo, con un avviso; «Seleziona simili» distingue i motivi', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 100, 80), b = await omni.drawShape(200, 60, 100, 80);
    const r = await page.evaluate(([a, b]) => {
      for (const [id, pattern] of [[a, 'bricks'], [b, 'waves']]) Object.assign(App.find(id).fill, { type: 'pattern', pattern, color: '#abcdef' });
      App.render(); return [...document.querySelectorAll('#content pattern')].map(p => p.dataset.motif.split(' ')[0]);
    }, [a.id, b.id]);
    expect(r).toEqual(['bricks', 'waves']);
    const back = await page.evaluate(async () => { const w = await Graffle.write(App.doc), d = await Graffle.read(w.bytes || w.data || w, 'x'); return d.doc.canvases[0].layers.flatMap(l => l.objects).map(o => [o.fill.type, o.fill.color]); });
    expect(back).toEqual([['solid', '#abcdef'], ['solid', '#abcdef']]);
  });
});
