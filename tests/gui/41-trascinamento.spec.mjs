// 4.13 Trascinamento con modificatori: punti di linea (⇧ retta, ⌥ sul bordo senza aggancio), ⌥ copia, ⇧ asse, ⇧⌥ copia multipla.
import { test, expect, MOD } from './support/omni.mjs';

const ends = (page, id) => page.evaluate((id) => { const r = Model.routePoints(App.find(id), App.find); return [r[0], r[r.length - 1]]; }, id);
const endHandle = (page, i) => page.locator(`#overlay .handle[data-handle="pt"][data-index="${i}"]`);
async function centerOf(loc) { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function line(omni, a, b, opts) { await omni.useTool('line'); await omni.drag(a.x, a.y, b.x, b.y, opts); return omni.last(); }
const bar = (page) => page.locator('#grid-copy');
const ghosts = (page) => page.locator('#overlay .grid-ghost');

test.describe('4.13 Trascinamento con modificatori', () => {
  test.describe('Punti di una linea', () => {
    test('4.13.1 ⇧ trascinando un punto: il tratto resta orizzontale', async ({ omni, page }) => {
      const ln = await line(omni, { x: 100, y: 100 }, { x: 300, y: 100 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(380, 130), { lateMods: ['Shift'] });
      const [, e] = await ends(page, ln.id);
      expect(e.y).toBeCloseTo(100, 1); expect(e.x).toBeCloseTo(380, 0);
    });
    test('4.13.2 ⇧ a 45° e in verticale', async ({ omni, page }) => {
      const ln = await line(omni, { x: 100, y: 100 }, { x: 300, y: 100 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(290, 280), { lateMods: ['Shift'] });
      let [s, e] = await ends(page, ln.id);
      expect(e.x - s.x).toBeCloseTo(e.y - s.y, 1);
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(110, 320), { lateMods: ['Shift'] });
      [s, e] = await ends(page, ln.id);
      expect(e.x).toBeCloseTo(100, 1);
    });
    test('4.13.3 ⇧ sopra una forma non aggancia la linea', async ({ omni, page }) => {
      await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 100 }, { x: 200, y: 100 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(360, 100), { lateMods: ['Shift'] });
      const o = await omni.obj(ln.id);
      expect(o.to).toBeNull();
    });
    test('4.13.4 ⌘ porta il punto sul bordo della forma, senza agganciarlo (U4: era ⌥)', async ({ omni, page }) => {
      const a = await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 300 }, { x: 200, y: 300 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(308, 125), { lateMods: ['Meta'] });
      const o = await omni.obj(ln.id);
      expect(o.to).toBeNull(); expect(o.toMagnet).toBeUndefined();
      expect(o.points[1].x).toBeCloseTo(300, 1); expect(o.points[1].y).toBeCloseTo(125, 1);
      // la linea resta indipendente: spostando la forma non la segue
      await omni.key('Escape'); await omni.clickEmpty();
      await omni.dragObj(a.id, 50, 0);
      expect((await omni.obj(ln.id)).points[1].x).toBeCloseTo(300, 1);
    });
    test('4.13.5 ⌘ porta il punto su un\'altra linea, senza agganciarlo (U4: era ⌥)', async ({ omni, page }) => {
      await line(omni, { x: 100, y: 100 }, { x: 400, y: 100 }); await omni.key('Escape');
      const ln = await line(omni, { x: 250, y: 300 }, { x: 250, y: 200 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(262, 108), { lateMods: ['Meta'] });
      const o = await omni.obj(ln.id);
      expect(o.to).toBeNull();
      expect(o.points[1].y).toBeCloseTo(100, 1); expect(o.points[1].x).toBeCloseTo(262, 1);
    });
    test('4.13.6 senza modificatori il punto si aggancia al magnete', async ({ omni, page }) => {
      const a = await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 300 }, { x: 200, y: 300 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(302, 101));
      const o = await omni.obj(ln.id);
      expect(o.to).toBe(a.id); expect(o.toMagnet).toBe(3);
    });
  });

  test.describe('⌥ copia, ⇧ asse', () => {
    const kinds = {
      forma: async (omni) => (await omni.drawShape(100, 100, 100, 60)).id,
      testo: async (omni) => { const t = await omni.addText(120, 120, 'Ciao'); await omni.key('Escape'); return t.id; },
      linea: async (omni) => { const l = await line(omni, { x: 100, y: 120 }, { x: 260, y: 120 }); await omni.key('Escape'); return l.id; },
      gruppo: async (omni) => {
        const a = await omni.drawShape(100, 100, 60, 40), b = await omni.drawShape(200, 100, 60, 40);
        await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.kb.press(`${MOD}+Shift+g`);
        return a.id;
      },
    };
    for (const [name, make] of Object.entries(kinds)) {
      test(`4.13.7 ⌥-trascinamento copia: ${name}`, async ({ omni, page }) => {
        const id = await make(omni);
        await omni.clickEmpty();
        const before = await omni.objects(), n = before.length;
        await omni.dragObj(id, 0, 160, { mods: ['Alt'] });
        const after = await omni.objects();
        expect(after.length).toBe(n * 2);
        const o0 = before.find(o => o.id === id), o1 = after.find(o => o.id === id);
        expect(o1).toEqual(o0);                                  // l'originale resta dov'era
      });
      test(`4.13.8 ⇧-trascinamento mantiene l'asse: ${name}`, async ({ omni, page }) => {
        const id = await make(omni);
        await omni.clickEmpty();
        await omni.clickObj(id);
        const sel0 = await page.evaluate(() => Model.bbox(App.selectedObjects(), App.find));
        await omni.dragObj(id, 120, 17, { lateMods: ['Shift'] });
        const sel1 = await page.evaluate(() => Model.bbox(App.selectedObjects(), App.find));
        expect(sel1.y).toBeCloseTo(sel0.y, 3);
        expect(sel1.x - sel0.x).toBeGreaterThan(100);
      });
    }
  });

  test.describe('⇧⌥ copia multipla', () => {
    test('4.13.9b ⇧⌥ copia multipla: i passi sono nell\'unità dell\'area', async ({ omni, page }) => {
      await page.evaluate(() => { App.canvas().units = 'cm'; App.canvas().scale = 10; App.changed(); });
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      await expect(bar(page).locator('[data-grid="sx"]')).toHaveValue('12');
      await expect(bar(page).locator('[data-grid-unit]').first()).toHaveText('cm');
      await bar(page).locator('[data-grid="sx"]').fill('15');
      expect(await page.evaluate(() => App.gridCopy.sx)).toBe(150);
    });
    test('4.13.9 ⇧⌥-trascinamento: appare la copia e il pannello dentro la barra dei Comandi', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      expect(await omni.count()).toBe(2);
      await expect(bar(page)).toBeVisible();
      await expect(bar(page).locator('[data-grid="rows"]')).toHaveValue('1');
      await expect(bar(page).locator('[data-grid="cols"]')).toHaveValue('2');
      await expect(bar(page).locator('[data-grid="sx"]')).toHaveValue('120');
      await expect(bar(page)).toContainText('1 copia');
      // dentro la barra dei Comandi, in alto al centro del disegno
      await expect(page.locator('#command-bar #grid-copy')).toBeVisible();
      const box = await page.locator('#command-bar').boundingBox(), ed = await page.locator('.editor').boundingBox();
      expect(box.y - ed.y).toBeLessThan(20);
      expect(Math.abs(box.x + box.width / 2 - (ed.x + ed.width / 2))).toBeLessThan(2);
      expect(await omni.obj(a.id)).toMatchObject({ x: 100, y: 100 });
    });
    test('4.13.10 righe e colonne mostrano l\'anteprima; OK crea la griglia', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      await bar(page).locator('[data-grid="rows"]').fill('3');
      await bar(page).locator('[data-grid="cols"]').fill('4');
      await expect(bar(page)).toContainText('11 copie');
      await expect(ghosts(page)).toHaveCount(10);                     // la copia già fatta non è un'anteprima
      expect(await omni.count(), 'l\'anteprima non crea oggetti').toBe(2);
      await bar(page).getByRole('button', { name: 'OK' }).click();
      await expect(bar(page)).toBeHidden();
      await expect(ghosts(page)).toHaveCount(0);
      const objs = await omni.objects();
      expect(objs).toHaveLength(12);
      const sy = 50 + 40;                                             // passo verticale proposto: altezza + lo stesso spazio delle colonne
      const pos = new Set(objs.map(o => `${Math.round(o.x)},${Math.round(o.y)}`));
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) expect(pos.has(`${100 + c * 120},${100 + r * sy}`), `cella ${r},${c}`).toBe(true);
      expect(await omni.selection()).toHaveLength(11);
    });
    test('4.13.11 il passo si può cambiare e la copia lo segue', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      const copy = (await omni.selection())[0];
      await bar(page).locator('[data-grid="sx"]').fill('150');
      expect((await omni.obj(copy)).x).toBeCloseTo(250, 1);
      await bar(page).locator('[data-grid="rows"]').fill('2');
      await bar(page).locator('[data-grid="sy"]').fill('100');
      await bar(page).locator('[data-grid="sy"]').press('Enter');
      const pos = new Set((await omni.objects()).map(o => `${Math.round(o.x)},${Math.round(o.y)}`));
      expect([...pos].sort()).toEqual(['100,100', '100,200', '250,100', '250,200']);
    });
    test('4.13.12 Annulla ed Esc lasciano solo la copia, dove era stata rilasciata', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      await bar(page).locator('[data-grid="cols"]').fill('5');
      await bar(page).locator('[data-grid="sx"]').fill('90');
      await bar(page).getByRole('button', { name: 'Annulla' }).click();
      await expect(bar(page)).toBeHidden();
      const objs = await omni.objects();
      expect(objs).toHaveLength(2);
      expect(objs.map(o => Math.round(o.x)).sort()).toEqual([100, 220]);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 0, 100, { mods: ['Shift', 'Alt'] });
      await expect(bar(page)).toBeVisible();
      await expect(bar(page).locator('[data-grid="rows"]')).toHaveValue('2');
      await omni.key('Escape');
      await expect(bar(page)).toBeHidden();
      expect(await omni.count()).toBe(3);
    });
    test('4.13.13 1×1 toglie anche la copia; ⌘Z torna alla sola copia', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(a.id, 120, 0, { mods: ['Shift', 'Alt'] });
      await bar(page).locator('[data-grid="cols"]').fill('1');
      await expect(page.locator('#content .obj.grid-excluded')).toHaveCount(1);
      await bar(page).getByRole('button', { name: 'OK' }).click();
      expect(await omni.count()).toBe(1);
      await omni.cmd('z');
      expect(await omni.count()).toBe(2);
      await omni.cmd('z');
      expect(await omni.count()).toBe(1);
    });
    test('4.13.14 copia multipla di forme collegate: ogni copia ha la sua linea', async ({ omni, page }) => {
      const a = await omni.drawShape(80, 80, 60, 40), b = await omni.drawShape(200, 80, 60, 40);
      const ln = await line(omni, { x: 110, y: 100 }, { x: 230, y: 100 });
      expect(ln.from).toBe(a.id); expect(ln.to).toBe(b.id);
      await omni.key('Escape');
      await page.evaluate((ids) => App.select(ids, false, { raw: true }), [a.id, b.id, ln.id]);
      await omni.dragObj(a.id, 0, 90, { mods: ['Shift', 'Alt'] });
      await bar(page).locator('[data-grid="rows"]').fill('3');
      await bar(page).getByRole('button', { name: 'OK' }).click();
      const objs = await omni.objects(), lines = objs.filter(o => o.type === 'line');
      expect(objs).toHaveLength(9);
      for (const l of lines) { expect(objs.find(o => o.id === l.from)).toBeTruthy(); expect(objs.find(o => o.id === l.to)).toBeTruthy(); }
      expect(new Set(lines.map(l => l.from)).size).toBe(3);
    });
  });

  test.describe('Creazione di una linea', () => {
    test('4.13.15 ⇧ mentre si disegna: la linea resta orizzontale', async ({ omni, page }) => {
      const ln = await line(omni, { x: 100, y: 100 }, { x: 300, y: 130 }, { lateMods: ['Shift'] });
      const [s, e] = await ends(page, ln.id);
      expect(e.y).toBeCloseTo(s.y, 1); expect(e.x).toBeCloseTo(300, 0);
    });
    test('4.13.16 ⇧ dall\'inizio del trascinamento: 45° e verticale', async ({ omni, page }) => {
      let ln = await line(omni, { x: 100, y: 100 }, { x: 290, y: 280 }, { mods: ['Shift'] });
      let [s, e] = await ends(page, ln.id);
      expect(e.x - s.x).toBeCloseTo(e.y - s.y, 1);
      await omni.key('Escape');
      ln = await line(omni, { x: 400, y: 100 }, { x: 415, y: 300 }, { mods: ['Shift'] });
      [s, e] = await ends(page, ln.id);
      expect(e.x).toBeCloseTo(400, 1); expect(e.y).toBeCloseTo(300, 0);
    });
    test('4.13.17 ⇧ sopra una forma: la linea non si aggancia', async ({ omni, page }) => {
      await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 100 }, { x: 360, y: 104 }, { lateMods: ['Shift'] });
      expect(ln.to).toBeNull(); expect(ln.toMagnet).toBeUndefined();
      const [, e] = await ends(page, ln.id);
      expect(e.x).toBeCloseTo(360, 0); expect(e.y).toBeCloseTo(100, 1);
    });
    test('4.13.18 ⌘ mentre si disegna: la fine va sul bordo della forma, senza agganciarsi (U4: era ⌥)', async ({ omni, page }) => {
      await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 300 }, { x: 308, y: 125 }, { lateMods: ['Meta'] });
      expect(ln.to).toBeNull();
      expect(ln.points[1].x).toBeCloseTo(300, 1); expect(ln.points[1].y).toBeCloseTo(125, 1);
    });
    test('4.13.19 ⇧⌥: retta e fino al bordo della forma, senza agganciarsi', async ({ omni, page }) => {
      const a = await omni.drawShape(300, 60, 120, 80);
      const ln = await line(omni, { x: 100, y: 100 }, { x: 309, y: 106 }, { lateMods: ['Shift', 'Alt'] });
      expect(ln.to).toBeNull(); expect(ln.toMagnet).toBeUndefined();
      expect(ln.points[1].x).toBeCloseTo(300, 1); expect(ln.points[1].y).toBeCloseTo(100, 1);
      // indipendente: spostando la forma la linea non la segue
      await omni.key('Escape'); await omni.clickEmpty();
      await omni.dragObj(a.id, 60, 40);
      const q = (await omni.obj(ln.id)).points[1];
      expect(q.x).toBeCloseTo(300, 3); expect(q.y).toBeCloseTo(100, 3);
    });
    test('4.13.20 ⇧⌥: retta e fino a un\'altra linea, a 45°', async ({ omni, page }) => {
      const v = await line(omni, { x: 300, y: 40 }, { x: 300, y: 400 }); await omni.key('Escape');
      const ln = await line(omni, { x: 100, y: 100 }, { x: 296, y: 302 }, { lateMods: ['Shift', 'Alt'] });
      expect(ln.to).toBeNull();
      expect(ln.points[1].x).toBeCloseTo(300, 1); expect(ln.points[1].y).toBeCloseTo(300, 1);
      expect((await omni.obj(v.id)).points).toHaveLength(2);
    });
    test('4.13.21 ⇧⌥ trascinando un punto: retta e sul bordo, senza agganciarsi', async ({ omni, page }) => {
      await omni.drawShape(300, 260, 120, 80);
      const ln = await line(omni, { x: 100, y: 300 }, { x: 200, y: 300 });
      await omni.dragScreen(await centerOf(endHandle(page, 1)), await omni.pt(306, 312), { lateMods: ['Shift', 'Alt'] });
      const o = await omni.obj(ln.id);
      expect(o.to).toBeNull();
      expect(o.points[1].x).toBeCloseTo(300, 1); expect(o.points[1].y).toBeCloseTo(300, 1);
    });
  });

  test.describe('⇧ con linee spezzate', () => {
    test('4.13.22 ⇧ trascinando una forma collegata da una linea spezzata: il segmento verso il primo vertice diventa orizzontale o verticale', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 60), b = await omni.drawShape(400, 300, 80, 60);
      const l = await page.evaluate(({ a, b }) => {
        const A = App.find(a), B = App.find(b), ln = App.makeLine(Model.center(A), Model.center(B), a, b);
        ln.points = [Model.center(A), { x: 440, y: 130 }, Model.center(B)]; // un vertice sopra B, all'altezza di A
        App.checkpoint(); App.addObject(ln); App.changed(); return ln.id;
      }, { a: a.id, b: b.id });
      const c = (id) => page.evaluate((id) => Model.center(App.find(id)), id);
      // B si trascina un po' a destra e in basso, con ⇧: il centro torna sotto il vertice (segmento verticale)
      const b0 = await c(b.id);
      await omni.dragObj(b.id, 23, 41, { lateMods: ['Shift'] });
      let cb = await c(b.id);
      expect(cb.x).toBeCloseTo(440, 5);
      expect(Math.abs(cb.y - (b0.y + 41))).toBeLessThanOrEqual(1); // in verticale segue il puntatore
      const route = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), l);
      expect(route.at(-1).x).toBeCloseTo(route.at(-2).x, 5);
      // portata quasi all'altezza del vertice: diventa orizzontale
      await omni.dragObj(b.id, 150, 130 - cb.y + 9, { lateMods: ['Shift'] });
      cb = await c(b.id);
      expect(cb.y).toBeCloseTo(130, 5);
      // A non è toccata e, senza linee spezzate, ⇧ blocca l'asse come prima
      const d = await omni.drawShape(100, 400, 60, 40), d0 = await c(d.id);
      await omni.dragObj(d.id, 70, 12, { lateMods: ['Shift'] });
      const d1 = await c(d.id);
      expect(d1.y).toBeCloseTo(d0.y, 5);
    });
  });
});
