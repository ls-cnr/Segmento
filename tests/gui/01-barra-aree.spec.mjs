// 0.10 Barra in basso a destra: elenco delle aree (miniatura al passaggio, cambio area, frecce),
// Righelli, zoom − % + e Adatta alla larghezza.
import { test, expect } from './support/omni.mjs';

/** Aggiunge aree dal pannello Livelli, poi lo chiude e torna alla prima area con la barra. */
async function addAreas(page, n) {
  await page.locator('[data-rail-panel="layers"]').click();
  for (let i = 0; i < n; i++) await page.locator('[data-layer-action="area"]').click();
  await page.locator('[data-rail-panel="layers"]').click();
  await expect(page.locator('body')).toHaveClass(/no-sidebar/);
}
/** Quota di pixel non bianchi dell'immagine (0–1). */
const inkOf = (img) => img.evaluate((el) => {
  const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(el, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) ink++;
  return ink / (d.length / 4);
});

test.describe('0.10 Barra delle aree, righelli e zoom', () => {
  test('0.10.1 la barra ha elenco delle aree, Righelli, − % + e Adatta alla larghezza', async ({ page }) => {
    const bar = page.locator('#statusbar');
    await expect(bar.locator('.area-tab')).toHaveText(['Area 1']);
    await expect(bar.locator('.area-tab.active')).toHaveText('Area 1');
    for (const id of ['#rulers-toggle', '#zoom-out', '#zoom-pop', '#zoom-in', '#fit-width']) await expect(bar.locator(id)).toBeVisible();
    // le voci dell'elenco sono solo testo
    await expect(bar.locator('.area-tab svg, .area-tab img')).toHaveCount(0);
    // ordine: elenco, Righelli, zoom, Adatta alla larghezza
    const xs = await Promise.all(['#area-list', '#rulers-toggle', '#zoom-pop', '#fit-width'].map(async s => (await bar.locator(s).boundingBox()).x));
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    // con una sola area le frecce non servono
    await expect(page.locator('#area-prev')).toBeHidden();
    await expect(page.locator('#area-next')).toBeHidden();
  });

  test('0.10.2 l\'elenco segue le aree del documento', async ({ page }) => {
    await addAreas(page, 2);
    await expect(page.locator('.area-tab')).toHaveText(['Area 1', 'Area 2', 'Area 3']);
    // l'area aggiunta per ultima è quella attiva
    await expect(page.locator('.area-tab.active')).toHaveText('Area 3');
    await expect(page.locator('.area-tab.active')).toHaveAttribute('aria-selected', 'true');
  });

  test('0.10.3 il clic su una voce passa a quell\'area senza aprire Livelli', async ({ omni, page }) => {
    await addAreas(page, 2);
    await page.locator('.area-tab', { hasText: 'Area 1' }).click();
    expect(await page.evaluate(() => App.ci)).toBe(0);
    await expect(page.locator('#area-caption')).toContainText('Area 1');
    await expect(page.locator('.area-tab.active')).toHaveText('Area 1');
    await expect(page.locator('body')).toHaveClass(/no-sidebar/);
    // si disegna nell'area scelta
    await omni.drawShape(100, 100, 80, 60);
    await page.locator('.area-tab', { hasText: 'Area 2' }).click();
    expect(await page.evaluate(() => App.ci)).toBe(1);
    await expect(page.locator('#area-caption')).toContainText('Area 2');
    expect(await omni.count()).toBe(0);
    await page.locator('.area-tab', { hasText: 'Area 1' }).click();
    expect(await omni.count()).toBe(1);
  });

  test('0.10.4 al passaggio del mouse appare la miniatura dell\'area, che sparisce uscendo', async ({ omni, page }) => {
    await omni.drawShape(40, 40, 480, 600); // un grande rettangolo nell'Area 1: il suo contorno si vede nella miniatura
    await addAreas(page, 1);                 // Area 2 vuota, attiva
    await page.locator('.area-tab', { hasText: 'Area 1' }).hover();
    const thumb = page.locator('#area-thumb');
    await expect(thumb).toBeVisible();
    await expect(thumb.locator('.area-thumb-name')).toHaveText('Area 1');
    const img = thumb.locator('img');
    await expect(img).toHaveCount(1, { timeout: 5000 });
    await expect.poll(() => img.evaluate(e => e.complete && e.naturalWidth)).toBeGreaterThan(0);
    expect(await inkOf(img), 'la miniatura dell\'Area 1 mostra la forma').toBeGreaterThan(0.005);
    // sta sopra la barra, dentro la finestra
    const tb = await thumb.boundingBox(), bb = await page.locator('#statusbar').boundingBox();
    expect(tb.y + tb.height).toBeLessThanOrEqual(bb.y);
    expect(tb.x).toBeGreaterThanOrEqual(0); expect(tb.x + tb.width).toBeLessThanOrEqual(1440);
    // passando su un'altra voce la miniatura cambia: l'Area 2 è vuota
    await page.locator('.area-tab', { hasText: 'Area 2' }).hover();
    await expect(thumb.locator('.area-thumb-name')).toHaveText('Area 2');
    await expect(thumb.locator('img')).toHaveCount(1, { timeout: 5000 });
    await expect.poll(() => thumb.locator('img').evaluate(e => e.complete && e.naturalWidth)).toBeGreaterThan(0);
    expect(await inkOf(thumb.locator('img')), 'la miniatura dell\'Area 2 è vuota').toBeLessThan(0.001);
    // uscendo dall'elenco sparisce
    await page.mouse.move(700, 400);
    await expect(thumb).toHaveCount(0);
    // e il passaggio non cambia area
    expect(await page.evaluate(() => App.ci)).toBe(1);
  });

  test('0.10.5 le frecce compaiono quando le aree non ci stanno e scorrono l\'elenco', async ({ page }) => {
    await addAreas(page, 9); // 10 aree
    await expect(page.locator('.area-tab')).toHaveCount(10);
    const list = page.locator('#area-list');
    const prev = page.locator('#area-prev'), next = page.locator('#area-next');
    await expect(prev).toBeVisible(); await expect(next).toBeVisible();
    // l'area attiva (l'ultima) è mostrata: l'elenco è scorso fino in fondo
    await expect(next).toBeDisabled(); await expect(prev).toBeEnabled();
    await expect(page.locator('.area-tab', { hasText: 'Area 10' })).toBeInViewport();
    // torna all'inizio con la freccia sinistra
    for (let i = 0; i < 10 && await prev.isEnabled(); i++) await prev.click();
    await expect(prev).toBeDisabled();
    expect(await list.evaluate(e => e.scrollLeft)).toBe(0);
    await expect(page.locator('.area-tab', { hasText: 'Area 1' }).first()).toBeInViewport();
    // la freccia destra scorre in avanti
    await next.click();
    expect(await list.evaluate(e => e.scrollLeft)).toBeGreaterThan(0);
    await expect(prev).toBeEnabled();
    // la barra resta dentro l'editor
    const bb = await page.locator('#statusbar').boundingBox(), eb = await page.locator('.editor').boundingBox();
    expect(bb.x).toBeGreaterThanOrEqual(eb.x);
    // una voce raggiunta con le frecce si sceglie con il clic
    for (let i = 0; i < 10 && await next.isEnabled(); i++) await next.click();
    await page.locator('.area-tab', { hasText: 'Area 9' }).click();
    expect(await page.evaluate(() => App.ci)).toBe(8);
  });

  test('0.10.6 Righelli mostra e nasconde i righelli e segue il menu dello zoom', async ({ page }) => {
    const btn = page.locator('#rulers-toggle');
    await expect(page.locator('body')).toHaveClass(/no-rulers/);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await btn.click();
    await expect(page.locator('body')).not.toHaveClass(/no-rulers/);
    await expect(page.locator('#ruler-h')).toBeVisible();
    await expect(page.locator('#ruler-v')).toBeVisible();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await btn.click();
    await expect(page.locator('body')).toHaveClass(/no-rulers/);
    await expect(page.locator('#ruler-h')).toBeHidden();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    // dal menu della percentuale il pulsante si aggiorna
    await page.locator('#zoom-pop').click();
    await page.locator('.popup-menu .pm-item', { hasText: 'Righelli' }).click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  test('0.10.7 Adatta alla larghezza: l\'area occupa la larghezza con un minimo margine grigio', async ({ omni, page }) => {
    for (const rulers of [false, true]) {
      if (rulers) await page.locator('#rulers-toggle').click();
      await page.locator('#zoom-out').click();
      await page.locator('#fit-width').click();
      const m = await page.evaluate(() => {
        const sc = document.querySelector('#scroller'), r = sc.getBoundingClientRect(), p = document.querySelector('#paper').getBoundingClientRect();
        return { left: p.left - r.left, right: r.left + sc.clientWidth - p.right, width: p.width, avail: sc.clientWidth, top: p.top - r.top };
      });
      expect(m.left, 'margine sinistro').toBeGreaterThan(4); expect(m.left).toBeLessThan(20);
      expect(m.right, 'margine destro').toBeGreaterThan(4); expect(m.right).toBeLessThan(20);
      expect(m.width / m.avail).toBeGreaterThan(0.96);
      // l'inizio dell'area resta visibile
      expect(m.top).toBeGreaterThanOrEqual(0); expect(m.top).toBeLessThan(80);
      // la percentuale segue lo zoom
      const z = await omni.zoom();
      await expect(page.locator('#zoom-pop')).toHaveText(Math.round(z * 100) + '%');
    }
    // anche per un'area diversa, dopo il cambio dall'elenco
    await addAreas(page, 1);
    await page.locator('.area-tab', { hasText: 'Area 1' }).click();
    await page.locator('#fit-width').click();
    const left = await page.evaluate(() => document.querySelector('#paper').getBoundingClientRect().left - document.querySelector('#scroller').getBoundingClientRect().left);
    expect(left).toBeGreaterThan(4); expect(left).toBeLessThan(20);
  });
});
