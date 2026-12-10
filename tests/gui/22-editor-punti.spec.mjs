// 2.9 Editor punti: pulsante contestuale sotto Penna; i punti della sagoma si spostano, si aggiungono e si eliminano.
import { test, expect, MOD } from './support/omni.mjs';

const btn = (page) => page.locator('[data-rail-mode="points"]');
const vertices = (page) => page.locator('#overlay [data-handle="vx"]');
const mids = (page) => page.locator('#overlay [data-handle="vmid"]');
const resizeHandles = (page) => page.locator('#overlay .handle[data-handle="se"]');
async function centerOf(loc) { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
/** Posizione sulla pagina (coordinate del documento) di ogni punto della sagoma. */
const pagePoints = (page, id) => page.evaluate((id) => { const o = App.find(id); return App.shapePoints(o).map(p => App.shapeToPage(o, p.x, p.y)); }, id);
async function editRect(omni, page) {
  const a = await omni.drawShape(100, 100, 160, 100);
  await omni.clickEmpty(); await omni.clickObj(a.id);
  await btn(page).click();
  return a;
}

test.describe('2.9 Editor punti', () => {
  test('2.9.1 il pulsante compare sotto Penna, Oggetto e Computed solo con una forma selezionata', async ({ omni, page }) => {
    const { a, link, t } = await omni.scene();
    await expect(btn(page)).toBeHidden();
    const order = await page.$$eval('#tool-rail .rail-tools > *', els => els.map(e => e.dataset.railTool || e.dataset.railMode || ('railObject' in e.dataset ? 'object' : '')));
    expect(order.indexOf('object')).toBe(order.indexOf('pen') + 1);
    expect(order.indexOf('computed')).toBe(order.indexOf('object') + 1);   // poi lo strumento Computed (10.30)
    expect(order.indexOf('points')).toBe(order.indexOf('computed') + 1);
    await omni.clickObj(a.id);
    await expect(btn(page)).toBeVisible();
    await expect(btn(page)).toContainText('Editor punti');
    const p = await omni.linePoint(link.id, 0.5); await page.mouse.click(p.x, p.y);
    await expect(btn(page)).toBeHidden();
    await omni.clickObj(t.id);
    await expect(btn(page)).toBeHidden();
  });

  test('2.9.2 è un pulsante di modo: resta premuto finché non lo si ripreme', async ({ omni, page }) => {
    await editRect(omni, page);
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(btn(page)).toHaveClass(/mode-on/);
    expect(await page.evaluate(() => App.tool)).toBe('select');
    await btn(page).click();
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => App.pointEdit)).toBe(false);
  });

  test('2.9.3 in modalità punti la forma mostra i suoi punti al posto delle maniglie', async ({ omni, page }) => {
    await editRect(omni, page);
    await expect(vertices(page)).toHaveCount(4);
    await expect(mids(page)).toHaveCount(4);
    await expect(resizeHandles(page)).toHaveCount(0);
    await expect(page.locator('#overlay .point-outline')).toHaveCount(1);
    await btn(page).click();
    await expect(vertices(page)).toHaveCount(0);
    await expect(resizeHandles(page)).toHaveCount(1);
  });

  test('2.9.4 trascinare un punto modifica la sagoma; gli altri punti restano fermi', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    const before = await pagePoints(page, a.id);
    await omni.dragScreen(await centerOf(vertices(page).nth(2)), await omni.pt(320, 260));
    const o = await omni.obj(a.id);
    expect(o.shape).toBe('Custom');
    const after = await pagePoints(page, a.id);
    expect(after).toHaveLength(4);
    expect(after[2].x).toBeCloseTo(320, 0); expect(after[2].y).toBeCloseTo(260, 0);
    for (const i of [0, 1, 3]) { expect(after[i].x).toBeCloseTo(before[i].x, 1); expect(after[i].y).toBeCloseTo(before[i].y, 1); }
    expect(o.w).toBeCloseTo(220, 0); expect(o.h).toBeCloseTo(160, 0);
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'true');
  });

  test('2.9.5 clic sul punto intermedio aggiunge un punto; trascinandolo si sposta', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    await mids(page).nth(0).click();
    await expect(vertices(page)).toHaveCount(5);
    await omni.dragScreen(await centerOf(mids(page).nth(2)), await omni.pt(300, 150));
    await expect(vertices(page)).toHaveCount(6);
    const pts = await pagePoints(page, a.id);
    expect(pts.some(p => Math.abs(p.x - 300) < 1 && Math.abs(p.y - 150) < 1)).toBe(true);
  });

  test('2.9.6 un punto selezionato si elimina con ⌫ (minimo tre punti)', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    await vertices(page).nth(1).click();
    await expect(vertices(page).nth(1)).toHaveAttribute('fill', '#ff8a00');
    await omni.key('Backspace');
    await expect(vertices(page)).toHaveCount(3);
    expect(await omni.obj(a.id)).toBeTruthy();
    await vertices(page).nth(0).click(); await omni.key('Backspace');
    await expect(vertices(page)).toHaveCount(3);
    expect(await omni.obj(a.id), 'eliminare un punto non elimina la forma').toBeTruthy();
  });

  test('2.9.7 cerchio: punti curvi; trascinandone uno la sagoma resta curva', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 120);
    await page.evaluate((id) => { App.find(id).shape = 'Circle'; App.changed(); }, a.id);
    await omni.clickEmpty(); await omni.clickObj(a.id); await btn(page).click();
    await expect(vertices(page)).toHaveCount(8);
    await expect(page.locator('#overlay [data-handle="vx"][data-smooth]')).toHaveCount(8);
    await omni.dragScreen(await centerOf(vertices(page).nth(0)), await omni.pt(60, 160));
    const o = await omni.obj(a.id);
    expect(o.points.every(p => p[2] === 1)).toBe(true);
    expect(await omni.svg(a.id).locator('path.hit').getAttribute('d')).toContain('C');
  });

  test('2.9.8 ⌥-clic su un punto alterna angolo e curva', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    await vertices(page).nth(0).click({ modifiers: ['Alt'] });
    expect((await omni.obj(a.id)).points[0][2]).toBe(1);
    await expect(page.locator('#overlay [data-handle="vx"][data-smooth]')).toHaveCount(1);
    await vertices(page).nth(0).click({ modifiers: ['Alt'] });
    expect((await omni.obj(a.id)).points[0][2]).toBe(0);
  });

  test('2.9.9 Annulla riporta la forma originale', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    await omni.dragScreen(await centerOf(vertices(page).nth(0)), await omni.pt(60, 60));
    expect((await omni.obj(a.id)).shape).toBe('Custom');
    await omni.cmd('z');
    const o = await omni.obj(a.id);
    expect(o.shape).toBe('Rectangle');
    expect([o.x, o.y, o.w, o.h]).toEqual([a.x, a.y, a.w, a.h]);
  });

  test('2.9.10 Esc, deselezione e F escono dalla modalità; un\'altra forma resta in modalità', async ({ omni, page }) => {
    const a = await editRect(omni, page);
    const b = await page.evaluate(() => { const o = App.makeShape(400, 300, 100, 80); App.addObject(o); App.changed(); return o.id; });
    await omni.clickObj(b);
    expect(await page.evaluate(() => App.pointEdit)).toBe(true);
    await expect(vertices(page)).toHaveCount(4);
    await omni.key('Escape');
    expect(await page.evaluate(() => App.pointEdit)).toBe(false);
    expect(await omni.selection()).toEqual([b]);
    await omni.key('f');
    expect(await page.evaluate(() => App.pointEdit)).toBe(true);
    await omni.key('f');
    expect(await page.evaluate(() => App.pointEdit)).toBe(false);
    await btn(page).click();
    await omni.clickEmpty();
    expect(await page.evaluate(() => App.pointEdit)).toBe(false);
    await expect(btn(page)).toBeHidden();
    await omni.clickObj(a.id);
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('2.9.11 forma ruotata: il punto segue il puntatore', async ({ omni, page }) => {
    const a = await omni.drawShape(150, 150, 160, 100);
    await page.evaluate((id) => { App.find(id).rotation = 30; App.changed(); }, a.id);
    await omni.clickEmpty(); await omni.clickObj(a.id); await btn(page).click();
    const before = await pagePoints(page, a.id);
    await omni.dragScreen(await centerOf(vertices(page).nth(1)), await omni.pt(380, 140));
    const after = await pagePoints(page, a.id);
    expect(after[1].x).toBeCloseTo(380, 0); expect(after[1].y).toBeCloseTo(140, 0);
    expect(after[3].x).toBeCloseTo(before[3].x, 1); expect(after[3].y).toBeCloseTo(before[3].y, 1);
    expect((await omni.obj(a.id)).rotation).toBe(30);
  });

  test('2.9.12 un gruppo selezionato non attiva l\'Editor punti; in focus sì', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    await omni.kb.press(`${MOD}+Shift+g`);
    await expect(btn(page)).toBeHidden();
    await omni.clickObj(a.id);
    expect(await omni.selection()).toEqual([a.id]);
    await btn(page).click();
    await expect(vertices(page)).toHaveCount(4);
    await omni.dragScreen(await centerOf(vertices(page).nth(0)), await omni.pt(40, 40));
    expect((await omni.obj(a.id)).group).toBeTruthy();
  });

  test.describe('Forme combinate', () => {
    /** Punti di ogni contorno (e buco) della forma combinata, in coordinate della pagina. */
    const rings = (page, id) => page.evaluate((id) => { const o = App.find(id); return App.pointRings(o).map(r => r.pts.map(p => App.shapeToPage(o, p.x, p.y))); }, id);
    const near = (pts, x, y) => pts.findIndex(p => Math.abs(p.x - x) < .5 && Math.abs(p.y - y) < .5);
    async function combine(omni, page, op, shapes) {
      const ids = [];
      for (const [x, y, w, h, shape] of shapes) {
        const o = await omni.drawShape(x, y, w, h);
        if (shape) await page.evaluate(([id, shape]) => { App.find(id).shape = shape; App.changed(); }, [o.id, shape]);
        ids.push(o.id);
      }
      await page.evaluate((ids) => App.select(ids, false, { raw: true }), ids);
      await omni.openPane('group');
      await omni.pane('group').getByRole('button', { name: op }).click();
      const [o] = await omni.objects();
      await omni.clickEmpty(); await page.evaluate((id) => App.select([id]), o.id);   // il centro può cadere in un buco
      await btn(page).click();
      return o;
    }

    test('2.9.13 l\'Editor punti funziona sulla forma combinata', async ({ omni, page }) => {
      const u = await combine(omni, page, 'Unione', [[100, 100, 100, 100], [150, 150, 100, 100]]);
      await expect(btn(page)).toHaveAttribute('aria-pressed', 'true');
      await expect(vertices(page)).toHaveCount(8);        // il contorno dell'unione: 8 spigoli
      const [outer] = await rings(page, u.id), i = near(outer, 100, 100);
      expect(i).toBeGreaterThanOrEqual(0);
      await omni.dragScreen(await centerOf(vertices(page).nth(i)), await omni.pt(60, 60));
      const o = await omni.obj(u.id), [after] = await rings(page, u.id);
      expect(o.shape).toBe('Compound');
      expect(near(after, 60, 60)).toBe(i);
      expect(near(after, 250, 250)).toBeGreaterThanOrEqual(0);  // gli altri punti restano dove erano
      expect([Math.round(o.x), Math.round(o.y), Math.round(o.w), Math.round(o.h)]).toEqual([60, 60, 190, 190]);
      expect(o.combined.op).toBe('union');                // resta una forma combinata, ripristinabile
    });

    test('2.9.14 contorno e buco si modificano separatamente; ogni contorno tiene almeno tre punti', async ({ omni, page }) => {
      const d = await combine(omni, page, 'Sottrai', [[100, 100, 200, 160], [160, 140, 80, 60]]);
      await expect(vertices(page)).toHaveCount(8);
      await expect(page.locator('#overlay [data-handle="vx"][data-ring="1"]')).toHaveCount(4);
      const [outer0, hole0] = await rings(page, d.id), h = near(hole0, 160, 140);
      await omni.dragScreen(await centerOf(page.locator(`#overlay [data-handle="vx"][data-ring="1"][data-index="${h}"]`)), await omni.pt(140, 120));
      let [outer, hole] = await rings(page, d.id);
      expect(near(hole, 140, 120)).toBe(h);
      expect(outer.map(p => [Math.round(p.x), Math.round(p.y)])).toEqual(outer0.map(p => [Math.round(p.x), Math.round(p.y)]));
      // eliminare punti del buco: si scende a tre, non oltre
      for (let k = 0; k < 3; k++) {
        await page.locator('#overlay [data-handle="vx"][data-ring="1"]').first().click();
        await omni.key('Backspace');
      }
      [outer, hole] = await rings(page, d.id);
      expect(hole).toHaveLength(3); expect(outer).toHaveLength(4);
      expect((await omni.objects())).toHaveLength(1);
    });

    test('2.9.15 curve combinate: pochi punti, e se ne possono aggiungere', async ({ omni, page }) => {
      const u = await combine(omni, page, 'Unione', [[100, 100, 120, 100], [180, 150, 100, 100, 'Circle']]);
      const n = await vertices(page).count();
      expect(n).toBeGreaterThan(8); expect(n).toBeLessThan(48);   // il cerchio campionato è semplificato
      await mids(page).nth(0).click();
      await expect(vertices(page)).toHaveCount(n + 1);
      expect((await omni.obj(u.id)).shape).toBe('Compound');
    });

    test('2.9.16 ⌘Z annulla la modifica dei punti della forma combinata', async ({ omni, page }) => {
      const u = await combine(omni, page, 'Unione', [[100, 100, 100, 100], [150, 150, 100, 100]]);
      const before = await omni.obj(u.id);
      await omni.dragScreen(await centerOf(vertices(page).nth(0)), await omni.pt(40, 300));
      expect((await omni.obj(u.id)).polygons).not.toEqual(before.polygons);
      await omni.cmd('z');
      const o = await omni.obj(u.id);
      expect(o.polygons).toEqual(before.polygons);
      expect([o.x, o.y, o.w, o.h]).toEqual([before.x, before.y, before.w, before.h]);
    });
  });
});
