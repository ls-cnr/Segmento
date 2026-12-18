// 3.7 Sezioni dell'inspector: aperte, chiuse o facoltative secondo il tipo di selezione (forma, linea, testo, selezione
// multipla, gruppo, forma combinata) e ricordate per tipo, anche tra un uso e l'altro dell'app.
import { test, expect, MOD } from './support/omni.mjs';

/** Sezioni visibili → aperta (true) / chiusa (false). */
const state = (page) => page.$$eval('#inspector .ins-scroll > .pane', ps => Object.fromEntries(ps.map(p => [p.dataset.pane, !p.classList.contains('collapsed')])));
const toggle = (omni, id) => omni.pane(id).locator('header').first().click();
async function shapeLineText(omni) {
  const a = await omni.drawShape(80, 80, 120, 70), b = await omni.drawShape(300, 80, 120, 70);
  const l = await omni.drawLine({ x: 100, y: 300 }, { x: 260, y: 330 });
  const t = await omni.addText(320, 260, 'Titolo');
  await omni.key('Escape'); await omni.clickEmpty();
  return { a, b, l, t };
}
async function pick(omni, page, ids) {
  const targetKey = await page.evaluate(ids => {
    App.select(ids, false, { raw: true });
    return App.targets().map(o => o.id).join('|');
  }, [].concat(ids));
  await expect.poll(() => page.evaluate(() => document.querySelector('#inspector')._valueTargets)).toBe(targetKey);
}

test.describe('3.7 Sezioni dell\'inspector', () => {
  test('3.7.1 sezioni predefinite: aperte, chiuse e facoltative per forma, linea e testo', async ({ omni, page }) => {
    const { a, l, t } = await shapeLineText(omni);
    await pick(omni, page, a.id);
    // forma nuova: senza riempimento, quindi Riempimento non c'è (si aggiunge con +)
    expect(await state(page)).toEqual({ geometry: false, shape: true, stroke: true, connections: false });
    expect((await omni.obj(a.id)).fill.type).toBe('none');
    await pick(omni, page, l.id);
    // linea nuova: senza punte, quindi Punte non c'è
    expect(await state(page)).toEqual({ stroke: true, path: true, text: false, 'line-connections': false });
    expect([(await omni.obj(l.id)).head, (await omni.obj(l.id)).tail]).toEqual(['none', 'none']);
    await pick(omni, page, t.id);
    expect(await state(page)).toEqual({ geometry: false, text: true, textPosition: true });
  });

  test('3.7.1b le sezioni facoltative aggiunte si aprono al loro posto', async ({ omni, page }) => {
    const { a, l, t } = await shapeLineText(omni);
    await pick(omni, page, a.id);
    await omni.addProperty('fill');
    expect((await omni.obj(a.id)).fill.type).toBe('solid');
    expect(await omni.panes()).toEqual(['geometry', 'shape', 'fill', 'stroke', 'connections']);
    await omni.addProperty('shadow');
    expect(await omni.panes()).toEqual(['geometry', 'shape', 'fill', 'stroke', 'shadow', 'connections']);
    expect((await state(page)).shadow).toBe(true);
    await pick(omni, page, l.id);
    await omni.addProperty('arrowheads');
    expect((await omni.obj(l.id)).head).toBe('filledArrow');
    expect(await omni.panes()).toEqual(['stroke', 'path', 'arrowheads', 'text', 'line-connections']);
    await pick(omni, page, t.id);
    await omni.addProperty('typography');
    expect(await omni.panes()).toEqual(['geometry', 'text', 'typography', 'textPosition']);
  });

  test('3.7.1c selezione multipla, gruppo e forma combinata', async ({ omni, page }) => {
    const { a, b, l, t } = await shapeLineText(omni);
    await pick(omni, page, [a.id, b.id, l.id, t.id]);
    expect(await state(page)).toEqual({ geometry: false, align: true, group: true, fill: false, shadow: false, stroke: false, text: false, textPosition: false, typography: false, textShadow: false, path: false, label: false });
    await pick(omni, page, [a.id, b.id]);
    expect(await state(page)).not.toHaveProperty('textShadow');   // nessun testo
    await omni.kb.press(`${MOD}+Shift+g`);
    await expect(omni.heading()).toContainText('Gruppo');
    expect(await state(page)).toEqual({ group: true, fill: true, stroke: true });
  });

  test('3.7.2 la scelta vale per tutte le forme, non per linee e testi', async ({ omni, page }) => {
    const { a, b, l, t } = await shapeLineText(omni);
    await pick(omni, page, a.id);
    await toggle(omni, 'shape'); await toggle(omni, 'geometry');
    await pick(omni, page, b.id);
    expect(await state(page)).toMatchObject({ geometry: true, shape: false, stroke: true });
    await pick(omni, page, t.id);
    expect(await state(page)).toMatchObject({ geometry: false, text: true });
    await pick(omni, page, l.id);
    expect((await state(page)).stroke).toBe(true);
  });

  test('3.7.3 memoria separata per linee, testi e selezioni multiple', async ({ omni, page }) => {
    const { a, b, l, t } = await shapeLineText(omni);
    await pick(omni, page, l.id); await toggle(omni, 'stroke');
    await pick(omni, page, t.id); await toggle(omni, 'textPosition');
    await pick(omni, page, [a.id, b.id]); await toggle(omni, 'stroke');
    await pick(omni, page, a.id);
    expect(await state(page)).toMatchObject({ shape: true, stroke: true });
    await pick(omni, page, l.id);
    expect((await state(page)).stroke).toBe(false);
    await pick(omni, page, t.id);
    expect((await state(page)).textPosition).toBe(false);
    await pick(omni, page, [a.id, b.id]);
    expect((await state(page)).stroke).toBe(true);
  });

  test('3.7.4 gruppi e forme combinate hanno ciascuno la sua memoria', async ({ omni, page }) => {
    const a = await omni.drawShape(80, 80, 100, 80), b = await omni.drawShape(140, 120, 100, 80);
    const c = await omni.drawShape(320, 80, 100, 80), d = await omni.drawShape(380, 120, 100, 80);
    await pick(omni, page, [a.id, b.id]); await omni.kb.press(`${MOD}+Shift+g`);
    await expect(omni.heading()).toContainText('Gruppo');
    await toggle(omni, 'fill');
    expect((await state(page)).fill).toBe(false);
    await pick(omni, page, [c.id, d.id]);
    expect((await state(page)).fill, 'la selezione multipla ha la sua memoria (chiuso)').toBe(false);
    await toggle(omni, 'fill');
    await omni.barRun('shape.union');
    await expect(omni.heading()).toContainText('Forma combinata');
    expect(await state(page), 'forma combinata: la sua memoria, Riempimento aperto').toEqual({ compound: true, geometry: false, fill: true, stroke: true, connections: false }); // ora con le sezioni di una forma (dopo il refactoring)
    await pick(omni, page, [a.id, b.id]);
    expect((await state(page)).fill, 'il gruppo ricorda la sua scelta').toBe(false);
  });

  test('3.7.5 la memoria resta tra un uso e l\'altro dell\'app', async ({ omni, page }) => {
    const { a } = await shapeLineText(omni);
    await pick(omni, page, a.id);
    await toggle(omni, 'stroke'); await toggle(omni, 'connections');
    // una nuova finestra dell'app (stesse impostazioni salvate): la forma si apre con le sezioni come le avevamo lasciate
    const p2 = await page.context().newPage();
    await p2.goto('/index.html');
    await p2.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
    await p2.evaluate(() => { const o = App.makeShape(100, 100, 80, 60); App.addObject(o); App.changed(); App.select([o.id]); });
    await expect.poll(() => state(p2)).toMatchObject({ geometry: false, shape: true, stroke: false, connections: true });
    await p2.close();
  });

  test('3.7.6 una proprietà aggiunta con il chip resta aperta per quel tipo', async ({ omni, page }) => {
    const { a, b } = await shapeLineText(omni);
    await pick(omni, page, a.id);
    await omni.addProperty('shadow');
    expect((await state(page)).shadow).toBe(true);
    await toggle(omni, 'shadow');
    await pick(omni, page, b.id);
    await omni.addProperty('shadow');
    expect((await state(page)).shadow).toBe(true);
  });
});
