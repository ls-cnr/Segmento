// Sezione 30 – Testo v2, fase 6 (docs/ANALISI_TESTO_V2.md §3.5): le etichette delle linee con i tre tipi di testo.
// Markdown e LaTeX nei modi semplice, fissata e con richiamo; «Lungo il percorso» solo per il testo semplice, nei due
// versi; modifica e selezione dell'etichetta (2026-12-15).
import { test, expect } from './support/omni.mjs';

async function label(page, id, text, mode, extra = {}) {
  await page.evaluate(async ({ id, text, mode, extra }) => {
    await MathTeX.load();
    const l = App.find(id); l.text = text; l.textMode = mode; Object.assign(l, extra); App.changed();
  }, { id, text, mode, extra });
}

test.describe('30 Etichette con Markdown e LaTeX', () => {
  test('30.1 «Lungo il percorso» su un\'etichetta Formula la fa Semplice e toglie la scelta del tipo; ⌘Z torna indietro', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await label(page, link.id, 'x^2', 'latex');
    await page.evaluate((id) => App.select([id]), link.id);
    await omni.setField('labelMode', 'path', 'label');
    expect(await page.evaluate((id) => { const l = App.find(id); return [l.labelMode, l.textMode || 'simple', l.text]; }, link.id)).toEqual(['path', 'simple', 'x^2']);
    await omni.openPane('text');
    await expect(page.locator('#inspector .seg[data-seg-k="textMode"]')).toBeHidden();
    await omni.cmd('z');
    expect(await page.evaluate((id) => { const l = App.find(id); return [l.labelMode || 'simple', l.textMode]; }, link.id)).toEqual(['simple', 'latex']);
  });

  test('30.2 un file con un\'etichetta Formula «lungo il percorso»: si apre come etichetta semplice con la formula', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await label(page, link.id, '\\frac{a}{b}', 'latex', { labelMode: 'path' });
    const lab = omni.svg(link.id).locator('.line-label');
    await expect(lab).toHaveAttribute('data-label-mode', 'simple');   // già nel disegno
    await omni.reopen();
    expect(await page.evaluate((id) => { const l = App.find(id); return [l.labelMode, l.textMode]; }, link.id)).toEqual(['simple', 'latex']);
    await expect(omni.svg(link.id).locator('.line-label .math')).toHaveCount(1);
    await page.evaluate((id) => App.select([id]), link.id);
    await expect(page.locator('#inspector [data-visible="labelAlongPath"]').first()).toBeHidden();
  });

  test('30.3 fissata: la formula ruota con la linea; con richiamo: il Markdown al suo posto con la riga di richiamo', async ({ omni, page }) => {
    const { a, b, link } = await omni.scene();
    await page.evaluate((id) => { App.find(id).y += 120; App.changed(); }, b.id);   // la linea si inclina
    await label(page, link.id, '\\frac{dy}{dx}', 'latex', { labelMode: 'pinned' });
    const tf = await omni.svg(link.id).locator('.line-label').getAttribute('transform');
    expect(tf).toMatch(/rotate\((?!0\.00)/);
    await expect(omni.svg(link.id).locator('.line-label .math')).toHaveCount(1);
    await label(page, link.id, '**chiama**\n$O(n)$', 'markdown', { labelMode: 'leader' });
    await expect(omni.svg(link.id).locator('.label-leader')).toHaveCount(1);
    await expect(omni.svg(link.id).locator('.line-label .md-text text[font-weight="700"]')).toHaveText('chiama');
    await expect(omni.svg(link.id).locator('.line-label .md-text .math')).toHaveCount(1);
  });

  test('30.4 modifica: il Markdown si scrive formattato, il LaTeX con l\'anteprima; il sorgente resta', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await label(page, link.id, '**chiama**\n$O(n)$', 'markdown');
    await page.evaluate((id) => { App.select([id]); App.beginTextEdit(App.find(id)); }, link.id);
    await expect(page.locator('#text-editor')).toHaveClass(/md-edit/);
    await expect(page.locator('#text-editor b')).toHaveText('chiama');
    await page.evaluate(() => App.commitTextEdit());
    expect(await page.evaluate((id) => App.find(id).text, link.id)).toBe('**chiama**\n$O(n)$');
    await label(page, link.id, '\\sqrt{2}', 'latex');
    await page.evaluate((id) => App.beginTextEdit(App.find(id)), link.id);
    await expect(page.locator('#latex-preview svg .math')).toHaveCount(1);
    await page.evaluate(() => App.commitTextEdit());
    expect(await page.evaluate((id) => App.find(id).text, link.id)).toBe('\\sqrt{2}');
  });

  test('30.5 un clic sulla formula dell\'etichetta seleziona la linea; il riquadro dell\'etichetta copre la formula', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await label(page, link.id, '\\displaystyle\\sum_{i=1}^{n} x_i', 'latex');
    const box = await page.evaluate((id) => { const b = Render.lineLabelBox(App.find(id), App.find.bind(App)); return { cx: b.cx, cy: b.cy, h: b.h, w: b.w }; }, link.id);
    const g = await omni.svg(link.id).locator('.line-label .math').evaluate(e => { const r = e.getBoundingClientRect(), z = App.zoom; return { w: r.width / z, h: r.height / z }; });
    expect(box.w).toBeGreaterThanOrEqual(g.w); expect(box.h).toBeGreaterThanOrEqual(g.h - 1);
    await omni.clickEmpty();
    await omni.clickAt(box.cx, box.cy - box.h / 2 + 3);    // in alto nell'etichetta, lontano dalla linea
    expect(await page.evaluate(() => App.selection)).toEqual([link.id]);
  });
});
