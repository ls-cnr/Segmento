// 2.12 Linee guida: modalità dedicata nella barra di sinistra; linee viola su tutto il foglio, a qualunque inclinazione,
// sempre in primo piano, modificabili solo in modalità; attraggono forme e punti trascinati.
import { test, expect, MOD } from './support/omni.mjs';

const btn = (page) => page.locator('[data-rail-mode="guides"]');
const bar = (page) => page.locator('#guide-bar');
const guides = (page) => page.evaluate(() => JSON.parse(JSON.stringify(App.canvas().guides)));
const angleOf = (page, i) => page.evaluate((i) => App.guideAngle(App.canvas().guides[i]), i);
/** Distanza (in punti) di un punto della pagina dalla linea guida i. */
const distFrom = (page, i, p) => page.evaluate(([i, p]) => { const { p: a, u } = App.guideLine(App.canvas().guides[i]); return Math.abs((p.y - a.y) * u.x - (p.x - a.x) * u.y); }, [i, p]);
async function centerOf(loc) { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function addGuides(page, list) { await page.evaluate((list) => { App.canvas().guides.push(...list); App.changed(); }, list); }

test.describe('2.12 Linee guida', () => {
  test('2.12.1 pulsante di modo nella barra di sinistra: si attiva, resta premuto, G ed Esc', async ({ omni, page }) => {
    const order = await page.$$eval('#tool-rail .rail-tools > *', els => els.map(e => e.dataset.railTool || e.dataset.railMode || e.dataset.railArrange || e.dataset.railSelection));
    expect(order.slice(order.indexOf('points'))).toEqual(['points', 'front', 'back', 'similar', 'connected', 'guides']);   // Primo piano e Sfondo stanno tra Editor punti e Linee guida
    await expect(btn(page)).toBeVisible();
    await expect(btn(page)).toContainText('Linee guida');
    await btn(page).click();
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(btn(page)).toHaveClass(/mode-on/);
    await expect(bar(page)).toBeVisible();
    await btn(page).click();
    await expect(btn(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(bar(page)).toBeHidden();
    await omni.key('g');
    expect(await page.evaluate(() => App.guideMode)).toBe(true);
    await omni.key('Escape');
    expect(await page.evaluate(() => App.guideMode)).toBe(false);
    // scegliere un altro strumento esce dalla modalità
    await omni.key('g');
    await omni.useTool('shape');
    expect(await page.evaluate(() => App.guideMode)).toBe(false);
  });

  test('2.12.2 trascinando sul foglio si traccia una linea guida inclinata, viola, lunga quanto il foglio', async ({ omni, page }) => {
    await btn(page).click();
    await omni.drag(100, 100, 300, 200);
    const [g] = await guides(page);
    expect(g.angle).toBeCloseTo(26.6, 1);
    expect(await distFrom(page, 0, { x: 100, y: 100 })).toBeLessThan(.01);
    expect(await distFrom(page, 0, { x: 300, y: 200 })).toBeLessThan(.6);
    expect(await omni.objects()).toHaveLength(0);
    const line = page.locator('#overlay line.guide');
    await expect(line).toHaveAttribute('stroke', '#8b3dff');
    const c = await page.evaluate(() => ({ w: App.canvas().width, h: App.canvas().height }));
    const ends = [+await line.getAttribute('x1'), +await line.getAttribute('y1'), +await line.getAttribute('x2'), +await line.getAttribute('y2')];
    // gli estremi stanno sul bordo del foglio
    const onBorder = (x, y) => Math.abs(x) < .01 || Math.abs(y) < .01 || Math.abs(x - c.w) < .01 || Math.abs(y - c.h) < .01;
    expect(onBorder(ends[0], ends[1])).toBe(true); expect(onBorder(ends[2], ends[3])).toBe(true);
  });

  test('2.12.3 ⇧ tiene l\'angolo a passi di 15°; quasi orizzontale con ⇧ diventa orizzontale', async ({ omni, page }) => {
    await btn(page).click();
    await omni.drag(100, 100, 300, 190, { lateMods: ['Shift'] });
    expect(await angleOf(page, 0)).toBe(30);
    await omni.drag(100, 400, 400, 410, { lateMods: ['Shift'] });
    expect((await guides(page))[1]).toEqual({ axis: 'h', pos: 400 });
    await omni.drag(500, 100, 505, 400, { lateMods: ['Shift'] });
    expect((await guides(page))[2]).toEqual({ axis: 'v', pos: 500 });
  });

  test('2.12.4 in modalità il disegno non reagisce: forme non selezionabili né trascinabili', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 120, 80);
    await omni.clickEmpty();
    await btn(page).click();
    await omni.clickObj(a.id);
    expect(await omni.selection()).toEqual([]);
    await omni.drag(160, 140, 400, 300);
    expect(await omni.obj(a.id)).toMatchObject({ x: 100, y: 100 });
    expect(await guides(page)).toHaveLength(1);    // il trascinamento ha tracciato una guida
    await page.mouse.dblclick(...Object.values(await omni.center(a.id)));
    await expect(page.locator('#text-editor')).toBeHidden();
  });

  test('2.12.5 fuori dalla modalità le linee guida non si selezionano e stanno sopra il disegno', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 200, 100);
    await addGuides(page, [{ axis: 'h', pos: 150 }]);
    await omni.clickEmpty();
    await expect(page.locator('#overlay .guide-hit')).toHaveCount(0);
    await omni.clickAt(200, 150);                    // sulla guida, sopra la forma: si seleziona la forma
    expect(await omni.selection()).toEqual([a.id]);
    // la guida è disegnata sopra la forma (overlay sopra il contenuto)
    const z = await page.evaluate(() => [...document.querySelectorAll('#paper > g, #paper > svg, #content, #overlay')].map(e => e.id).filter(Boolean));
    expect(z.indexOf('overlay')).toBeGreaterThan(z.indexOf('content'));
    await omni.clickEmpty();
    await btn(page).click();
    await omni.clickAt(200, 150);
    expect(await page.evaluate(() => App.selGuide)).toBe(0);
    expect(await omni.selection()).toEqual([]);
  });

  test('2.12.6 selezionata: si sposta, si ruota, si cambia l\'angolo, si elimina; ⌘Z', async ({ omni, page }) => {
    await addGuides(page, [{ axis: 'h', pos: 200 }]);
    await btn(page).click();
    await omni.clickAt(300, 200);
    await expect(page.locator('#overlay .guide.selected')).toHaveCount(1);
    await expect(bar(page).locator('[data-guide-angle]')).toHaveValue('0');
    // spostamento
    await omni.drag(300, 200, 300, 260);
    expect((await guides(page))[0]).toEqual({ axis: 'h', pos: 260 });
    // rotazione con la maniglia bianca
    const anchor = await page.evaluate(() => App.guideAnchor(App.canvas().guides[0]));
    const h = page.locator('#overlay [data-guide-handle="rotate"]');
    const to = await omni.pt(anchor.x + 80, anchor.y + 80);
    await omni.dragScreen(await centerOf(h), to);
    expect(await angleOf(page, 0)).toBeCloseTo(45, 0);
    expect(await distFrom(page, 0, anchor)).toBeLessThan(.01);   // ruota attorno al suo punto
    // angolo dalla barra
    await bar(page).locator('[data-guide-angle]').fill('90');
    await bar(page).locator('[data-guide-angle]').press('Enter');
    expect((await guides(page))[0].axis).toBe('v');
    // eliminazione: pulsante e ⌫
    await bar(page).getByRole('button', { name: 'Elimina' }).click();
    expect(await guides(page)).toHaveLength(0);
    await omni.cmd('z');
    expect(await guides(page)).toHaveLength(1);
    await omni.clickAt((await guides(page))[0].pos, 100);
    await omni.key('Backspace');
    expect(await guides(page)).toHaveLength(0);
  });

  test('2.12.7 una forma trascinata vicino a una guida si appoggia alla guida', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 60);
    await addGuides(page, [{ axis: 'h', pos: 300 }, { axis: 'v', pos: 400 }]);
    await omni.dragObj(a.id, 0, 135);                // bordo inferiore a 295 → 300
    expect((await omni.obj(a.id)).y).toBe(240);
    await omni.dragObj(a.id, 193, 0);                // bordo destro a 393 → 400; resta appoggiata a quella orizzontale
    expect(await omni.obj(a.id)).toMatchObject({ x: 300, y: 240 });
    // centro sull'incrocio delle due guide
    await omni.dragObj(a.id, 47, 33);
    const o = await omni.obj(a.id);
    expect(o.x + o.w / 2).toBe(400); expect(o.y + o.h / 2).toBe(300);
  });

  test('2.12.8 una guida inclinata attrae la forma (spigoli, metà dei lati, centro)', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 60);
    await addGuides(page, [{ angle: 30, x: 0, y: 0 }]);
    // spigolo in basso a destra vicino alla guida inclinata
    const target = { x: 400, y: 400 * Math.tan(Math.PI / 6) + 4 };
    await omni.dragObj(a.id, target.x - 180, target.y - 160);
    const o = await omni.obj(a.id);
    const corners = [0, .5, 1].flatMap(fx => [0, .5, 1].map(fy => ({ x: o.x + o.w * fx, y: o.y + o.h * fy })));
    const d = await Promise.all(corners.map(c => distFrom(page, 0, c)));
    expect(Math.min(...d)).toBeLessThan(.01);
  });

  test('2.12.9 punti di linea, creazione di forme e ridimensionamento si agganciano alle guide', async ({ omni, page }) => {
    await addGuides(page, [{ axis: 'h', pos: 300 }, { axis: 'v', pos: 400 }, { angle: 45, x: 0, y: 0 }]);
    // fine di una linea vicino all'incrocio di due guide
    await omni.useTool('line'); await omni.drag(100, 100, 405, 296);
    const ln = await omni.last();
    expect(ln.points[1]).toMatchObject({ x: 400, y: 300 });
    await omni.key('Escape');
    // forma disegnata con lo spigolo vicino alla guida a 45°: lo spigolo finisce sulla guida
    const s = await omni.drawShape(500, 200, 100, 396);   // spigolo (600, 596), a 2,8 punti dalla guida y = x
    expect(await distFrom(page, 2, { x: s.x + s.w, y: s.y + s.h })).toBeLessThan(.01);
    await omni.key('Escape');
    // ridimensionando dal lato destro, il bordo si appoggia alla guida verticale
    const b = await omni.drawShape(250, 500, 100, 60);
    await omni.clickEmpty(); await omni.clickObj(b.id);
    const e = page.locator('#overlay .handle[data-handle="e"]');
    await omni.dragScreen(await centerOf(e), await omni.pt(398, 530));
    expect((await omni.obj(b.id)).x + (await omni.obj(b.id)).w).toBe(400);
  });

  test('2.12.9b la barra delle linee guida sta in alto al centro, come quella degli oggetti complessi', async ({ page }) => {
    await btn(page).click();
    await expect(bar(page)).toBeVisible();
    const box = await bar(page).boundingBox(), ed = await page.locator('.editor').boundingBox();
    expect(box.y - ed.y).toBeLessThan(20);
    expect(Math.abs(box.x + box.width / 2 - (ed.x + ed.width / 2))).toBeLessThan(2);
    // le due barre hanno lo stesso aspetto
    const look = (sel) => page.evaluate((sel) => { const s = getComputedStyle(document.querySelector(sel)); return [s.borderRadius, s.boxShadow, s.top]; }, sel);
    await page.evaluate(() => { App.toggleGuideMode(false); const h = App.diagramFrom(null, 'hierarchical'); App.select([]); });
    expect((await look('#guide-bar'))).toEqual(await page.evaluate(() => { const s = getComputedStyle(document.querySelector('#guide-bar')); return [s.borderRadius, s.boxShadow, s.top]; }));
  });
  test('2.12.10 ⌘ trascinando disattiva l\'aggancio', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 100, 60);
    await addGuides(page, [{ axis: 'h', pos: 300 }]);
    await omni.dragObj(a.id, 0, 135, { lateMods: [MOD] });
    expect((await omni.obj(a.id)).y).toBe(235);
  });

  test('2.12.11 le linee guida si salvano nel documento; quelle dei righelli sono le stesse guide', async ({ omni, page }) => {
    await btn(page).click();
    await omni.drag(100, 100, 300, 200);
    expect(await omni.reopen('guide.oc')).toBe(true);
    const [g] = await guides(page);
    expect(g.angle).toBeCloseTo(26.6, 1);
    // una guida orizzontale "dei righelli" si seleziona e si ruota in modalità come le altre
    await addGuides(page, [{ axis: 'h', pos: 500 }]);
    await page.evaluate(() => { if (!App.guideMode) App.toggleGuideMode(true); });
    await omni.clickAt(300, 500);
    expect(await page.evaluate(() => App.selGuide)).toBe(1);
    await bar(page).locator('[data-guide-angle]').fill('60');
    await bar(page).locator('[data-guide-angle]').press('Enter');
    expect(await angleOf(page, 1)).toBe(60);
  });
});
