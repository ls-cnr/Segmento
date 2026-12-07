// 4. Lavoro da utente: spostare, ridimensionare, ruotare, copiare, annullare, ordinare, bloccare,
// modificare punti ed etichette, guide, stili, menu contestuali e una sessione libera completa.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';

const handle = (page, id, h) => page.locator(`#overlay .handle[data-id="${id}"][data-handle="${h}"]`);
async function center(page, loc) { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
const order = (omni) => omni.page.evaluate(() => App.canvas().layers.flatMap(l => l.objects.map(o => o.id)));

test.describe('4 Lavoro da utente', () => {
  test.describe('4.1 Spostare', () => {
    test('4.1.1 trascinare una forma la sposta della stessa distanza', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.dragObj(s.id, 73, 41, { lateMods: [MOD] }); // ⌘ a trascinamento iniziato disattiva l'aggancio
      const o = await omni.obj(s.id);
      expect(o.x).toBeCloseTo(173, 0); expect(o.y).toBeCloseTo(141, 0);
    });
    test('4.1.2 trascinare senza selezione prima: seleziona e sposta in un gesto', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.clickEmpty();
      await omni.dragObj(s.id, 50, 0);
      expect(await omni.selection()).toEqual([s.id]);
      expect((await omni.obj(s.id)).x).toBeGreaterThan(140);
    });
    test('4.1.3 ⇧ vincola lo spostamento all\'asse prevalente', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.dragObj(s.id, 120, 25, { lateMods: ['Shift'] });
      const o = await omni.obj(s.id);
      expect(o.y).toBeCloseTo(100, 0); expect(o.x).toBeGreaterThan(200);
    });
    test('4.1.4 frecce: 1 punto, ⇧+frecce: 10 punti', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.key('ArrowRight'); await omni.key('ArrowRight'); await omni.key('ArrowDown');
      await omni.key('Shift+ArrowLeft');
      const o = await omni.obj(s.id);
      expect([o.x, o.y]).toEqual([92, 101]);
    });
    test('4.1.5 selezione multipla: le distanze relative restano costanti', async ({ omni }) => {
      const { a, b, c } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.clickObj(c.id, { mods: ['Shift'] });
      const before = (await omni.objects()).filter(o => [a.id, b.id, c.id].includes(o.id));
      await omni.dragObj(b.id, 30, 60);
      const after = (await omni.objects()).filter(o => [a.id, b.id, c.id].includes(o.id));
      const d = after.map((o, i) => [o.x - before[i].x, o.y - before[i].y]);
      for (const v of d) { expect(v[0]).toBeCloseTo(d[0][0], 3); expect(v[1]).toBeCloseTo(d[0][1], 3); }
      expect(Math.abs(d[0][0]) + Math.abs(d[0][1])).toBeGreaterThan(40);
    });
    test('4.1.6 spostare una linea libera sposta entrambi gli estremi', async ({ omni }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 300, y: 300 });
      const p = await omni.linePoint(l.id, 0.5), z = await omni.zoom();
      await omni.dragScreen(p, { x: p.x + 40 * z, y: p.y + 30 * z }, { lateMods: [MOD] });
      const o = await omni.obj(l.id);
      expect(o.points[0].x).toBeCloseTo(140, 0); expect(o.points[1].y).toBeCloseTo(330, 0);
    });
    test('4.1.7 spostare una linea collegata non la stacca dalle forme', async ({ omni }) => {
      const { link, a, b } = await omni.scene();
      const p = await omni.linePoint(link.id, 0.5);
      await omni.dragScreen(p, { x: p.x, y: p.y + 60 });
      const o = await omni.obj(link.id);
      expect([o.from, o.to]).toEqual([a.id, b.id]);
    });
    test('4.1.8 guide di allineamento rosse quando i bordi coincidono', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(300, 220, 80, 50);
      const c = await omni.center(b.id), z = await omni.zoom();
      await omni.mouse.move(c.x, c.y); await omni.mouse.down();
      await omni.mouse.move(c.x - 10, c.y - 60 * z, { steps: 5 }); await omni.mouse.move(c.x - 2, c.y - 118 * z, { steps: 5 });
      const guides = await page.evaluate(() => (App.smartGuides || []).length);
      const red = await page.locator('#overlay [stroke="#E5484D" i], #overlay [stroke="#e5484d"], #overlay .smart-guide').count();
      await omni.mouse.up();
      expect(guides + red, 'compaiono guide di allineamento').toBeGreaterThan(0);
      expect((await omni.obj(b.id)).y, 'aggancio al bordo superiore di A').toBeCloseTo(100, 0);
      void a;
    });
    test('4.1.9 quote "=" magenta durante la creazione con larghezza uguale', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 120, 50);
      await omni.useTool('shape');
      const a = await omni.pt(300, 250), b = await omni.pt(420, 330);
      await omni.mouse.move(a.x, a.y); await omni.mouse.down(); await omni.mouse.move(b.x, b.y, { steps: 6 });
      await expect(page.locator('#overlay .dimension-matches path')).not.toHaveCount(0);
      await omni.mouse.up();
    });
    test('4.1.10 Spazio + trascinamento sposta la vista (mano)', async ({ omni, page }) => {
      await page.locator('#zoom-in').click(); await page.locator('#zoom-in').click();
      const sc0 = await page.evaluate(() => [scroller.scrollLeft, scroller.scrollTop]);
      await page.locator('#paper').hover();
      await omni.kb.down('Space');
      await omni.dragScreen({ x: 700, y: 500 }, { x: 600, y: 420 });
      await omni.kb.up('Space');
      const sc1 = await page.evaluate(() => [scroller.scrollLeft, scroller.scrollTop]);
      expect(sc1).not.toEqual(sc0);
      expect(await omni.count(), 'la panoramica non crea oggetti').toBe(0);
    });
  });

  test.describe('4.2 Ridimensionare', () => {
    const cases = { e: [40, 0, { w: 140, h: 60 }], w: [-40, 0, { x: 60, w: 140 }], s: [0, 30, { h: 90 }], n: [0, -30, { y: 70, h: 90 }],
      se: [40, 30, { w: 140, h: 90 }], nw: [-40, -30, { x: 60, y: 70, w: 140, h: 90 }], ne: [40, -30, { y: 70, w: 140, h: 90 }], sw: [-40, 30, { x: 60, w: 140, h: 90 }] };
    for (const [h, [dx, dy, exp]] of Object.entries(cases)) {
      test(`4.2.${h} maniglia ${h.toUpperCase()}`, async ({ omni, page }) => {
        const s = await omni.drawShape(100, 100, 100, 60);
        const c = await center(page, handle(page, s.id, h)), z = await omni.zoom();
        await omni.dragScreen(c, { x: c.x + dx * z, y: c.y + dy * z }, { lateMods: [MOD] });
        const o = await omni.obj(s.id);
        for (const [k, v] of Object.entries(exp)) expect(o[k], `${k} dopo la maniglia ${h}`).toBeCloseTo(v, 0);
      });
    }
    test('4.2.shift ⇧ mantiene le proporzioni', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 100, 50);
      const c = await center(page, handle(page, s.id, 'se'));
      await omni.dragScreen(c, { x: c.x + 100, y: c.y + 10 }, { mods: ['Shift'] });
      const o = await omni.obj(s.id);
      expect(o.w / o.h).toBeCloseTo(2, 1);
    });
    test('4.2.flip trascinare oltre il lato opposto non produce dimensioni negative', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 100, 60);
      const c = await center(page, handle(page, s.id, 'e'));
      await omni.dragScreen(c, { x: c.x - 200, y: c.y });
      const o = await omni.obj(s.id);
      expect(o.w).toBeGreaterThan(0); expect(o.h).toBeGreaterThan(0);
    });
    test('4.2.text il testo della forma si ridistribuisce dopo il ridimensionamento', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 200, 60);
      await omni.key('Enter'); await omni.kb.type('uno due tre quattro cinque sei'); await omni.key('Escape'); await omni.clickObj(s.id);
      const l0 = (await omni.textRect(s.id)).lines;
      const c = await center(page, handle(page, s.id, 'e'));
      await omni.dragScreen(c, { x: c.x - 140, y: c.y }, { lateMods: [MOD] });
      expect((await omni.textRect(s.id)).lines).toBeGreaterThan(l0);
    });
    test('4.2.line la linea collegata segue il ridimensionamento', async ({ omni, page }) => {
      const { a, link } = await omni.scene();
      await omni.clickObj(a.id);
      const r0 = await page.evaluate(id => Model.routePoints(App.find(id), App.find)[0], link.id);
      const c = await center(page, handle(page, a.id, 'e'));
      await omni.dragScreen(c, { x: c.x + 60, y: c.y });
      const r1 = await page.evaluate(id => Model.routePoints(App.find(id), App.find)[0], link.id);
      expect(r1.x).toBeGreaterThan(r0.x + 20);
    });
  });

  test.describe('4.3 Ruotare', () => {
    test('4.3.1 ⌘ + trascinamento di una maniglia d\'angolo ruota la forma', async ({ omni, page }) => {
      const s = await omni.drawShape(200, 200, 100, 60);
      const c = await center(page, handle(page, s.id, 'ne')), o = await omni.center(s.id);
      await omni.dragScreen(c, { x: o.x + (o.y - c.y), y: o.y + (c.x - o.x) }, { mods: [MOD] });
      const r = (await omni.obj(s.id)).rotation;
      expect(r, 'rotazione applicata').toBeGreaterThan(45); expect(r).toBeLessThan(135);
    });
    test('4.3.2 ⌘⇧ + trascinamento ruota a scatti di 15°', async ({ omni, page }) => {
      const s = await omni.drawShape(200, 200, 100, 60);
      const c = await center(page, handle(page, s.id, 'se'));
      await omni.dragScreen(c, { x: c.x - 13, y: c.y + 37 }, { mods: [MOD, 'Shift'] });
      expect((await omni.obj(s.id)).rotation % 15).toBe(0);
    });
    test('4.3.3 le maniglie seguono la rotazione', async ({ omni, page }) => {
      const s = await omni.drawShape(200, 200, 100, 60);
      await omni.setField('rotation', 90, 'geometry');
      const h = await center(page, handle(page, s.id, 'e')), o = await omni.center(s.id);
      expect(Math.abs(h.x - o.x), 'maniglia E sopra/sotto il centro dopo 90°').toBeLessThan(5);
    });
  });

  test.describe('4.4 Copia, incolla, duplica', () => {
    test('4.4.1 ⌘C ⌘V: copia spostata e selezionata, indipendente dall\'originale', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('c'); await omni.cmd('v');
      expect(await omni.count()).toBe(2);
      const [sel] = await omni.selection();
      expect(sel).not.toBe(s.id);
      const copy = await omni.obj(sel);
      expect(copy.x).not.toBe(100);
      await omni.setField('fill.color', '#ff0000', 'fill');
      expect((await omni.obj(s.id)).fill.color, 'l\'originale non cambia').not.toBe('#ff0000');
    });
    test('4.4.2 incollare più volte crea copie distinte e sfalsate', async ({ omni }) => {
      await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('c'); await omni.cmd('v'); await omni.cmd('v'); await omni.cmd('v');
      const xs = (await omni.objects()).map(o => `${o.x},${o.y}`);
      expect(new Set(xs).size, 'nessuna copia sovrapposta esattamente').toBe(4);
    });
    test('4.4.3 ⌘X taglia, ⌘V rimette', async ({ omni }) => {
      await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('x');
      expect(await omni.count()).toBe(0);
      await omni.cmd('v');
      expect(await omni.count()).toBe(1);
    });
    test('4.4.4 ⌘D duplica', async ({ omni }) => {
      await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('d');
      expect(await omni.count()).toBe(2);
    });
    test('4.4.5 ⌥-trascinamento duplica lasciando l\'originale al suo posto', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.dragObj(s.id, 150, 0, { mods: ['Alt'] });
      expect(await omni.count()).toBe(2);
      expect((await omni.obj(s.id)).x).toBe(100);
    });
    test('4.4.6 copiare due forme e la loro linea: la copia della linea collega le copie', async ({ omni }) => {
      const { a, b, link } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      const p = await omni.linePoint(link.id); await omni.withKeys(['Shift'], () => omni.mouse.click(p.x, p.y));
      await omni.cmd('c'); await omni.cmd('v');
      const sel = await omni.selection(), objs = await omni.objects();
      const line = objs.find(o => sel.includes(o.id) && o.type === 'line');
      expect(line, 'la linea è copiata').toBeTruthy();
      expect(sel).toContain(line.from); expect(sel).toContain(line.to);
    });
    test('4.4.7 copiare una linea da sola: la copia non resta agganciata alle forme originali', async ({ omni }) => {
      const { a, b, link } = await omni.scene();
      const p = await omni.linePoint(link.id); await omni.mouse.click(p.x, p.y);
      await omni.cmd('c'); await omni.cmd('v');
      const copy = await omni.obj((await omni.selection())[0]);
      expect(copy.type).toBe('line');
      nota(`copia: from=${copy.from ?? '-'} to=${copy.to ?? '-'}`);
      void a; void b;
    });
    test('4.4.8 Copia stile / Incolla stile', async ({ omni }) => {
      const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(300, 100, 80, 50);
      await omni.clickObj(a.id);
      await omni.setField('fill.color', '#123abc', 'fill');
      await omni.setField('stroke.type', 'double', 'stroke');
      await omni.page.locator('#paper').hover();
      await omni.kb.press(`${MOD}+Alt+c`);
      await omni.clickObj(b.id);
      await omni.kb.press(`${MOD}+Alt+v`);
      const o = await omni.obj(b.id);
      expect(o.fill.color).toBe('#123abc'); expect(o.stroke.type).toBe('double');
      expect([o.x, o.w]).toEqual([300, 80]);
    });
    test('4.4.9 Copia stile / Incolla stile dal pannello Comandi, con conferma', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(300, 100, 80, 50);
      await omni.clickObj(a.id);
      await omni.setField('fill.color', '#aa3300', 'fill');
      await omni.openPanel('commands');
      await page.locator('[data-quick="copy-style"]').click();
      await expect(page.locator('#flash')).toContainText('Stile copiato');
      await omni.clickObj(b.id);
      await page.locator('[data-quick="paste-style"]').click();
      expect((await omni.obj(b.id)).fill.color).toBe('#aa3300');
      await page.locator('#modern-undo').click();
      expect((await omni.obj(b.id)).fill.color, 'annullabile').not.toBe('#aa3300');
    });
    test('4.4.8b nel browser Copia/Incolla stile anche con ⌥⇧⌘C / ⌥⇧⌘V (⌥⌘C è riservata dal browser)', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(300, 100, 80, 50);
      await omni.clickObj(a.id);
      await omni.setField('fill.color', '#2266aa', 'fill');
      await page.locator('#paper').hover();
      await omni.kb.press(`${MOD}+Alt+Shift+KeyC`);
      await expect(page.locator('#flash')).toContainText('⌥⇧⌘V');
      await omni.clickObj(b.id);
      await omni.kb.press(`${MOD}+Alt+Shift+KeyV`);
      expect((await omni.obj(b.id)).fill.color).toBe('#2266aa');
      await omni.openPanel('commands');
      await expect(page.locator('#command-list')).toContainText('⌥⇧⌘V');
    });
    test('4.4.10 Copia stile tra linee porta anche le dimensioni delle punte', async ({ omni, page }) => {
      const l1 = await omni.drawLine({ x: 100, y: 300 }, { x: 260, y: 300 });
      const id1 = (await omni.selection())[0];
      await page.evaluate(id => { const o = App.find(id); o.headScale = 2.5; o.tailScale = 1.5; o.tail = 'filledArrow'; App.changed(); }, id1);
      await omni.drawLine({ x: 100, y: 400 }, { x: 260, y: 400 });
      const id2 = (await omni.selection())[0];
      const p = await omni.linePoint(id1); await omni.mouse.click(p.x, p.y);
      await page.locator('#paper').hover();
      await omni.kb.press(`${MOD}+Alt+c`);
      const q = await omni.linePoint(id2); await omni.mouse.click(q.x, q.y);
      await omni.kb.press(`${MOD}+Alt+v`);
      const o = await omni.obj(id2);
      expect([o.tail, o.headScale, o.tailScale]).toEqual(['filledArrow', 2.5, 1.5]);
      void l1;
    });
    test('4.4.11 Copia stile dai controlli rapidi e Incolla stile su un\'altra forma', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50), b = await omni.drawShape(300, 100, 80, 50);
      await page.evaluate(id => { const o = App.find(id); o.stroke.width = 4; o.stroke.color = '#0055aa'; App.changed(); }, a.id);
      await omni.clickObj(a.id);
      await omni.openPanel('commands');
      await page.locator('[data-quick="copy-style"]').click();
      await omni.clickObj(b.id);
      await page.locator('[data-quick="paste-style"]').click();
      expect((await omni.obj(b.id)).stroke).toMatchObject({ width: 4, color: '#0055aa' });
    });
  });

  test.describe('4.5 Eliminare, annullare, ripetere', () => {
    test('4.5.1 ⌫ elimina la selezione, ⌘Z la ripristina con le proprietà', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.setField('fill.color', '#abcdef', 'fill');
      await omni.clickObj(s.id); await omni.key('Backspace');
      expect(await omni.count()).toBe(0);
      await omni.cmd('z');
      expect((await omni.obj(s.id))?.fill.color).toBe('#abcdef');
    });
    test('4.5.2 eliminare una forma collegata: la linea resta con l\'estremo libero o viene rimossa, senza errori', async ({ omni }) => {
      const { a, link } = await omni.scene();
      await omni.clickObj(a.id); await omni.key('Delete');
      const l = await omni.obj(link.id);
      if (l) expect(l.from ?? null, 'la linea non punta a una forma inesistente').toBeNull();
      nota(l ? 'la linea resta libera' : 'la linea viene eliminata con la forma');
    });
    test('4.5.3 annullare e ripristinare una sessione intera (10 passi)', async ({ omni }) => {
      const snapshots = [];
      const snap = async () => snapshots.push(JSON.stringify(await omni.objects()));
      await snap();
      const a = await omni.drawShape(80, 80, 100, 60); await snap();
      const b = await omni.drawShape(300, 80, 100, 60); await snap();
      await omni.drawLine(a.id, b.id); await snap();
      await omni.drawShape(150, 250, 60, 40); await snap();
      await omni.dragObj(b.id, 0, 100); await snap();
      await omni.clickObj(a.id); await omni.addProperty('fill'); await snap(); await omni.setField('fill.color', '#ff0000', 'fill'); await snap();
      await omni.key('Escape'); await omni.clickObj(b.id); await omni.cmd('d'); await snap();
      await omni.key('Backspace'); await snap();
      await omni.page.locator('#paper').hover();
      for (let i = snapshots.length - 2; i >= 0; i--) { await omni.cmd('z'); expect(JSON.stringify(await omni.objects()), `annulla verso il passo ${i}`).toBe(snapshots[i]); }
      for (let i = 1; i < snapshots.length; i++) { await omni.kb.press(`${MOD}+Shift+z`); expect(JSON.stringify(await omni.objects()), `ripeti verso il passo ${i}`).toBe(snapshots[i]); }
    });
    test('4.5.6 creare un testo libero si annulla con un solo ⌘Z', async ({ omni }) => {
      await omni.drawShape(80, 80, 100, 60);
      const before = JSON.stringify(await omni.objects());
      await omni.addText(150, 250, 'Nota');
      await omni.page.locator('#paper').hover(); await omni.cmd('z');
      const after = await omni.objects();
      expect(after.length, 'dopo un ⌘Z non deve restare un testo vuoto (la creazione e la digitazione sono due passi separati)').toBe(1);
      expect(JSON.stringify(after)).toBe(before);
    });
    test('4.5.7 ripetere dopo l\'annulla ricrea il testo completo', async ({ omni }) => {
      await omni.addText(150, 250, 'Nota');
      await omni.page.locator('#paper').hover();
      await omni.cmd('z'); expect(await omni.count()).toBe(0);
      await omni.kb.press(`${MOD}+Shift+z`);
      expect((await omni.last())?.text).toBe('Nota');
    });
    test('4.5.8 un testo nuovo lasciato vuoto non aggiunge passi alla cronologia', async ({ omni, page }) => {
      await omni.drawShape(80, 80, 100, 60);
      const h0 = await omni.history();
      await omni.useTool('text'); await omni.clickAt(200, 250); await omni.key('Escape');
      expect(await omni.count()).toBe(1);
      expect((await omni.history()).undo).toBe(h0.undo);
    });
    test('4.5.4 una nuova azione dopo l\'annulla svuota "Ripeti"', async ({ omni, page }) => {
      await omni.drawShape(80, 80, 100, 60);
      await page.locator('#modern-undo').click();
      await omni.drawShape(200, 80, 100, 60);
      await expect(page.locator('#modern-redo')).toBeDisabled();
    });
    test('4.5.5 un semplice clic (senza spostamento) non aggiunge passi alla cronologia', async ({ omni }) => {
      const s = await omni.drawShape(80, 80, 100, 60);
      const h0 = await omni.history();
      await omni.clickObj(s.id); await omni.clickEmpty(); await omni.clickObj(s.id);
      expect((await omni.history()).undo).toBe(h0.undo);
    });
  });

  test.describe('4.6 Ordine', () => {
    const three = async (omni) => { const a = await omni.drawShape(100, 100, 100, 80), b = await omni.drawShape(140, 120, 100, 80), c = await omni.drawShape(180, 140, 100, 80); return [a.id, b.id, c.id]; };
    for (const [name, keys, expected] of [
      ['Porta in primo piano', 'Shift+f', (a, b, c) => [b, c, a]],
      ['Porta sullo sfondo', 'Shift+b', (a, b, c) => [c, a, b]],
      ['Porta avanti', 'Alt+f', (a, b, c) => [b, a, c]],
      ['Porta indietro', 'Alt+b', (a, b, c) => [a, c, b]],
    ]) {
      test(`4.6 ${name} (⌘${keys})`, async ({ omni }) => {
        const [a, b, c] = await three(omni);
        // si seleziona con un clic sulla parte visibile: A in alto a sinistra, C in basso a destra
        if (name.includes('sfondo') || name.includes('indietro')) await omni.clickAt(270, 210); else await omni.clickAt(110, 110);
        expect(await omni.selection()).toEqual([name.includes('sfondo') || name.includes('indietro') ? c : a]);
        await omni.kb.press(`${MOD}+${keys}`);
        expect(await order(omni)).toEqual(expected(a, b, c));
      });
    }
    test('4.6.5 l\'oggetto in primo piano riceve il clic dove si sovrappone', async ({ omni }) => {
      const a = await omni.drawShape(100, 100, 100, 80), b = await omni.drawShape(150, 130, 100, 80);
      await omni.clickAt(170, 150);
      expect(await omni.selection()).toEqual([b.id]);
      await omni.kb.press(`${MOD}+Shift+b`);
      await omni.clickEmpty(); await omni.clickAt(170, 150);
      expect(await omni.selection()).toEqual([a.id]);
    });
  });

  test.describe('4.7 Blocco', () => {
    test('4.7.1 ⌘L blocca: l\'oggetto non si sposta né si elimina; ⌥⌘L sblocca', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('l');
      await omni.dragObj(s.id, 80, 80);
      expect((await omni.obj(s.id)).x).toBe(100);
      await omni.clickObj(s.id); await omni.key('Backspace');
      expect(await omni.count(), 'un oggetto bloccato non si elimina').toBe(1);
      await omni.clickObj(s.id); await omni.kb.press(`${MOD}+Alt+l`);
      await omni.dragObj(s.id, 80, 0);
      expect((await omni.obj(s.id)).x).toBeGreaterThan(150);
    });
    test('4.7.2 oggetto bloccato: niente maniglie di ridimensionamento', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.cmd('l');
      await expect(handle(page, s.id, 'se')).toHaveCount(0);
    });
    test('4.7.3 Proteggi dal pannello Livelli', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await omni.openPanel('layers');
      await page.locator('[data-layer-action="lock"]').click();
      expect(await page.evaluate(id => App.isLocked(App.find(id)), s.id)).toBe(true);
    });
  });

  test.describe('4.8 Punti ed etichette delle linee', () => {
    test('4.8.1 doppio clic sul percorso aggiunge un punto; ⌫ sul punto selezionato lo rimuove', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 400, y: 300 });
      const p = await omni.linePoint(l.id, 0.5); await omni.mouse.dblclick(p.x, p.y);
      expect((await omni.obj(l.id)).points.length).toBe(3);
      await page.locator(`#overlay .handle[data-handle="pt"][data-id="${l.id}"][data-index="1"]`).click();
      expect(await page.evaluate(() => App.selPoint?.index)).toBe(1);
      await omni.key('Backspace');
      expect((await omni.obj(l.id)).points.length).toBe(2);
      expect(await omni.count(), 'la linea non viene eliminata').toBe(1);
    });
    test('4.8.2 trascinare un punto intermedio piega la linea', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 400, y: 300 });
      const p = await omni.linePoint(l.id, 0.5); await omni.mouse.dblclick(p.x, p.y);
      const h = await center(page, page.locator(`#overlay .handle[data-handle="pt"][data-id="${l.id}"][data-index="1"]`));
      await omni.dragScreen(h, { x: h.x, y: h.y - 80 }, { lateMods: [MOD] });
      expect((await omni.obj(l.id)).points[1].y).toBeCloseTo(220, 0);
    });
    test('4.8.3 trascinare l\'estremo libero su una forma la collega', async ({ omni, page }) => {
      const s = await omni.drawShape(400, 250, 100, 80);
      const l = await omni.drawLine({ x: 100, y: 100 }, { x: 250, y: 120 });
      const h = await center(page, page.locator(`#overlay .handle[data-handle="pt"][data-id="${l.id}"][data-index="1"]`));
      await omni.dragScreen(h, await omni.center(s.id));
      expect((await omni.obj(l.id)).to).toBe(s.id);
    });
    test('4.8.4 trascinare l\'estremo collegato nel vuoto lo scollega', async ({ omni, page }) => {
      const { link } = await omni.scene();
      const p = await omni.linePoint(link.id); await omni.mouse.click(p.x, p.y);
      const h = await center(page, page.locator(`#overlay .handle[data-handle="pt"][data-id="${link.id}"][data-index="1"]`));
      await omni.dragScreen(h, await omni.pt(520, 520));
      expect((await omni.obj(link.id)).to ?? null).toBeNull();
    });
    test('4.8.5 trascinare l\'etichetta la fa scorrere lungo il percorso', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 500, y: 300 });
      await omni.addProperty('label'); await omni.kb.type('etichetta'); await omni.key('Escape');
      const lab = page.locator(`#content [data-id="${l.id}"] .line-label`).first();
      const c = await center(page, lab);
      await omni.dragScreen(c, { x: c.x + 120, y: c.y + 40 });
      const o = await omni.obj(l.id);
      expect(o.labelPosition).toBeGreaterThan(0.7);
      expect(o.points[0].x, 'la linea non si sposta').toBeCloseTo(100, 0);
    });
    test('4.8.6 Bézier: maniglie arancioni sui punti intermedi', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 400, y: 300 });
      await omni.setField('lineType', 'bezier', 'line');
      const p = await omni.linePoint(l.id, 0.5); await omni.mouse.dblclick(p.x, p.y);
      await page.locator(`#overlay .handle[data-handle="pt"][data-id="${l.id}"][data-index="1"]`).click();
      await expect(page.locator(`#overlay .handle[data-handle="bz"][data-id="${l.id}"]`)).not.toHaveCount(0);
    });
  });

  test.describe('4.9 Menu contestuali rimossi', () => {
    test('4.9.1 clic destro sulla forma non apre menu e conserva la selezione', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 120, 70);
      const b = await omni.drawShape(300, 100, 120, 70);
      await omni.clickObj(a.id);
      await omni.clickObj(b.id, { button: 'right' });
      await expect(page.locator('.popup-menu')).toHaveCount(0);
      expect(await omni.selection()).toEqual([a.id]);
      await expect(page.locator('#text-editor')).toBeHidden();
    });
    test('4.9.2 clic destro sulla linea non aggiunge punti', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 300 }, { x: 400, y: 300 });
      const before = await omni.obj(l.id), p = await omni.linePoint(l.id, .4);
      await omni.mouse.click(p.x, p.y, { button: 'right' });
      await expect(page.locator('.popup-menu')).toHaveCount(0);
      expect((await omni.obj(l.id)).points).toEqual(before.points);
    });
    test('4.9.3 clic destro sul vuoto non crea oggetti né deseleziona', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 120, 70), p = await omni.pt(400, 400);
      await omni.mouse.click(p.x, p.y, { button: 'right' });
      await expect(page.locator('.popup-menu')).toHaveCount(0);
      expect(await omni.count()).toBe(1);
      expect(await omni.selection()).toEqual([a.id]);
    });
    test('4.9.4 anche pannelli, livelli e campi impediscono il menu nativo', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 120, 70);
      await omni.openPane('fill');
      await omni.openPanel('layers');
      for (const selector of ['.pane > header', '.layer-row', '[data-k="fill.color"]']) {
        expect(await page.locator(selector).first().evaluate(el => {
          const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
          el.dispatchEvent(e); return e.defaultPrevented;
        })).toBe(true);
        await expect(page.locator('.popup-menu')).toHaveCount(0);
      }
    });
  });

  test.describe('4.10 Sessione libera', () => {
    test('4.10.1 un piccolo diagramma di flusso costruito, rifinito e riorganizzato', async ({ omni, page }) => {
      // Inizio → Decisione → (sì) Azione / (no) Fine, con stencil, etichette e allineamento
      const start = await omni.drawShape(200, 40, 120, 50);
      await omni.key('Enter'); await omni.kb.type('Inizio'); await omni.key('Escape');
      await omni.clickObj(start.id); await omni.openPane('shape'); await omni.pane('shape').locator('[data-shape="Circle"]').click();
      const dec = await omni.drawShape(200, 160, 120, 80);
      await omni.openPane('shape'); await omni.pane('shape').locator('[data-shape="Diamond"]').click();
      await omni.key('Enter'); await omni.kb.type('OK?'); await omni.key('Escape');
      const act = await omni.drawShape(60, 320, 120, 60);
      await omni.key('Enter'); await omni.kb.type('Azione'); await omni.key('Escape');
      const end = await omni.drawShape(340, 320, 120, 60);
      await omni.key('Enter'); await omni.kb.type('Fine'); await omni.key('Escape');
      const l1 = await omni.drawLine(start.id, dec.id);
      const l2 = await omni.drawLine(dec.id, act.id);
      await omni.addProperty('label'); await omni.kb.type('sì'); await omni.key('Escape');
      const l3 = await omni.drawLine(dec.id, end.id);
      await omni.addProperty('label'); await omni.kb.type('no'); await omni.key('Escape');
      await omni.setField('lineType', 'orthogonal', 'line');
      // allinea i centri orizzontali di Inizio e Decisione
      await omni.clickObj(start.id); await omni.clickObj(dec.id, { mods: ['Shift'] });
      await omni.openPane('align'); await page.locator('#inspector [data-align="hcenter"]').click();
      // sposta tutto il diagramma
      await omni.cmd('a'); await omni.dragObj(dec.id, 40, 40);
      const objs = await omni.objects();
      expect(objs.filter(o => o.type === 'line').map(o => [o.from, o.to])).toEqual([[start.id, dec.id], [dec.id, act.id], [dec.id, end.id]]);
      expect(objs.find(o => o.id === l2.id).text).toBe('sì');
      expect(objs.find(o => o.id === l3.id).lineType).toBe('orthogonal');
      const s = objs.find(o => o.id === start.id), d = objs.find(o => o.id === dec.id);
      expect(s.x + s.w / 2).toBeCloseTo(d.x + d.w / 2, 1);
      expect(s.shape).toBe('Circle'); expect(d.shape).toBe('Diamond');
      // nessun oggetto spurio
      expect(objs.length).toBe(7);
      void l1;
    });
    test('4.10.2 trascinamenti rapidi e ripetuti non lasciano stati sospesi', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      for (let i = 0; i < 15; i++) await omni.dragObj(s.id, i % 2 ? -30 : 30, i % 3 ? 10 : -10, { steps: 2 });
      expect(await page.evaluate(() => [!!App.marquee, !!App.previewBox, App.ghost || ''])).toEqual([false, false, '']);
      expect(await omni.count()).toBe(1);
    });
    test('4.10.3 cambiare strumento a metà lavoro non lascia oggetti incompleti', async ({ omni }) => {
      await omni.useTool('pen'); await omni.clickAt(100, 100); await omni.clickAt(200, 120);
      await omni.useTool('shape'); await omni.drag(300, 300, 380, 360);
      const objs = await omni.objects();
      expect(objs.filter(o => o.type !== 'line' || (o.points || []).length >= 2).length).toBe(objs.length);
      nota(`oggetti dopo il cambio: ${objs.length}`);
    });
  });
});
