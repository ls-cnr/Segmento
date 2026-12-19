// 56 Cappio, ombre, selezione multipla: la linea da una forma alla stessa forma, l'angolo dell'ombra e l'ombra interna
// senza riempimento, «Consenti etichette» tolta, niente Allinea e Gruppo nella selezione multipla, oggetti complessi
// trascinati interi insieme ad altri oggetti.
import { test, expect } from './support/omni.mjs';

test.describe('56 Cappio, ombre e selezione multipla', () => {
  test('56.1 una linea dalla forma alla stessa forma fa un cappio fuori dal lato scelto, che segue la forma', async ({ omni, page }) => {
    const s = await page.evaluate(() => { const s = App.makeShape(200, 200, 100, 80, 'shape', {}); App.addObject(s); App.changed(); return s.id; });
    // la linea si disegna con lo strumento: dalla forma alla stessa forma
    const c = await omni.center(s);
    await page.evaluate(() => App.setTool('line'));
    const z = await omni.zoom();
    await omni.dragScreen({ x: c.x + 30 * z, y: c.y }, { x: c.x - 30 * z, y: c.y });
    const line = (await omni.objects()).find(o => o.type === 'line');
    expect(line && line.from).toBe(s);
    expect(line.to).toBe(s);
    const route = (id) => page.evaluate((id) => Model.lineGeometry(App.find(id), App.find).route, id);
    // nuovo cappio: a destra, tutto fuori dalla forma tranne le estremità
    let r = await route(line.id);
    expect(Math.max(...r.map(p => p.x))).toBeGreaterThan(300 + 15);
    expect(r[0].x).toBeCloseTo(300, 0); expect(r[r.length - 1].x).toBeCloseTo(300, 0);
    // il riquadro Percorso ha il menu Cappio
    await omni.openPane('path');
    const loop = omni.pane('path').locator('select[data-k="loop"]');
    await expect(loop).toBeVisible();
    await expect(loop).toHaveValue('right');
    await loop.selectOption('top');
    expect((await omni.obj(line.id)).loop).toBe('top');
    expect(await page.evaluate(() => App.stepName('undo'))).toBe('Cappio');
    r = await route(line.id);
    expect(Math.min(...r.map(p => p.y))).toBeLessThan(200 - 15);
    // segue la forma
    await page.evaluate((id) => { const o = App.find(id); o.x += 50; o.y += 40; App.changed(); }, s);
    r = await route(line.id);
    expect(r[0].y).toBeCloseTo(240, 0);
    // «Libero»: i punti dell'utente, come prima
    await loop.selectOption('free');
    expect(await page.evaluate((id) => Model.loopSide(App.find(id), App.find), line.id)).toBeNull();
  });

  test('56.2 una linea fra due forme diverse non ha il menu Cappio', async ({ omni }) => {
    const { link } = await omni.scene();
    const p = await omni.linePoint(link.id);
    await omni.mouse.click(p.x, p.y);
    await omni.openPane('path');
    await expect(omni.pane('path').locator('select[data-k="loop"]')).toBeHidden();
  });

  test('56.3 il cappio del file dell\'utente (punti lontani, due magneti) si disegna vicino alla forma', async ({ omni, page }) => {
    await omni.openDoc({
      format: 'ogclone', version: '1.2', canvases: [{ id: 'c1', name: 'Area 1', width: 576, height: 733, layers: [{ id: 'l1', name: 'Livello 1', visible: true, locked: false, printable: true, objects: [
        { id: 'r1', type: 'shape', shape: 'Rectangle', x: 69, y: 471, w: 100, h: 81 },
        { id: 'l1x', type: 'line', from: 'r1', to: 'r1', fromMagnet: 8, toMagnet: 31, lineType: 'straight',
          points: [{ x: 69, y: 89 }, { x: 219, y: 431 }, { x: 219, y: 593 }, { x: 159, y: 120 }] },
      ] }] }],
    });
    const r = await page.evaluate(() => Model.lineGeometry(App.find('l1x'), App.find).route);
    // un file vecchio con i suoi punti resta «Libero» finché non si sceglie un lato
    expect(await page.evaluate(() => Model.loopSide(App.find('l1x'), App.find))).toBeNull();
    await page.evaluate(() => { App.select(['l1x']); App.changed(); });
    await omni.openPane('path');
    const loop = omni.pane('path').locator('select[data-k="loop"]');
    await expect(loop).toHaveValue('free');
    await loop.selectOption('right');
    const o = await omni.obj('l1x');
    expect(o.points).toHaveLength(2);
    const q = await page.evaluate(() => Model.lineGeometry(App.find('l1x'), App.find).route);
    for (const p of q) { expect(p.y).toBeGreaterThan(471 - 1); expect(p.y).toBeLessThan(552 + 1); }
    expect(r.length).toBeGreaterThan(0);
  });

  test('56.4 ombra esterna: l\'angolo dell\'inspector è dove cade l\'ombra; sotto i cursori c\'è l\'aiuto', async ({ omni, page }) => {
    const s = await omni.drawShape(200, 200, 100, 80);
    await page.evaluate((id) => { const o = App.find(id); o.shadow = { ...Model.SHADOW, type: 'drop', distance: 10, angle: 270 }; App.changed(); App.select([id]); App.changed(); }, s.id);
    await omni.openPane('shadow');
    const angle = omni.pane('shadow').locator('input[data-k="shadow.angle"]');
    // la luce dall'alto (270 nel file): l'ombra cade sotto; il quadrante dell'inspector è una bussola (0 su, 90 destra, 180 giù)
    await expect(angle).toHaveValue('180');
    await angle.fill('90'); await angle.press('Enter');
    // 90 = a destra: l'ombra si sposta a destra
    const off = await page.evaluate((id) => Model.shadowOffset(App.find(id).shadow), s.id);
    expect(off.dx).toBeCloseTo(10, 1); expect(off.dy).toBeCloseTo(0, 1);
    await expect(omni.pane('shadow').locator('.hint', { hasText: 'Intensità' }).first()).toBeVisible();
  });

  test('56.5 ombra interna anche senza riempimento: si disegna dentro il contorno', async ({ omni, page }) => {
    const s = await omni.drawShape(200, 200, 100, 80);
    await page.evaluate((id) => { const o = App.find(id); o.fill = { ...o.fill, type: 'none' }; o.innerShadow = { ...Model.INNER_SHADOW, type: 'inner' }; App.changed(); }, s.id);
    const g = page.locator(`#content [data-id="${s.id}"] .inner-shadow`);
    await expect(g).toHaveCount(1);
    // il filtro disegna l'ombra da sola (niente fusione con un riempimento che non c'è) su un contorno pieno
    expect(await page.locator(`#content [data-id="${s.id}"] filter[id$="is-${s.id}"] feBlend`).count()).toBe(0);
    expect(await g.locator('path').first().getAttribute('fill')).toBe('#fff');
    // con il riempimento, come prima: moltiplicata sopra
    await page.evaluate((id) => { App.find(id).fill = { type: 'solid', color: '#ffd27a' }; App.changed(); }, s.id);
    expect(await page.locator(`#content [data-id="${s.id}"] filter[id$="is-${s.id}"] feBlend`).count()).toBe(1);
  });

  test('56.6 Connessioni: niente «Consenti etichette» (non era fatta)', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    await omni.openPane('connections');
    await expect(omni.pane('connections').getByText('Consenti etichette')).toHaveCount(0);
    await expect(omni.pane('connections').locator('input[type="checkbox"]')).toHaveCount(1);
  });

  test('56.7 più oggetti: niente Allinea e Gruppo nell\'inspector; il perché di un\'operazione spenta è nel suggerimento', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(300, 300, 80, 40);
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    const panes = await omni.panes();
    expect(panes).not.toContain('align');
    expect(panes).not.toContain('group');
    await page.evaluate(() => CommandBar.render());
    await expect(omni.barCmd('shape.union')).toBeDisabled();
    expect(await omni.barCmd('shape.union').getAttribute('title')).toContain('non si toccano');
  });

  test('56.8 un oggetto complesso in una selezione multipla si trascina intero, insieme agli altri', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const s = App.makeShape(420, 80, 80, 50, 'shape', {}); App.addObject(s);
      const g = App.createDiagram('hierarchical', { x: 60, y: 60 }); App.changed();
      App.select([]); App.changed(); // appena creato è selezionato: un clic sopra entrerebbe nelle sue parti
      return { s: s.id, g, kids: App.host(g).objects.filter(o => o.type !== 'line').map(o => o.id) };
    });
    // un clic su un nodo seleziona il diagramma; Maiusc+clic aggiunge la forma
    await omni.clickObj(ids.kids[1]);
    await omni.clickObj(ids.s, { mods: ['Shift'] });
    expect(await page.evaluate(() => App.selectedHosts().length), 'il diagramma è selezionato intero').toBe(1);
    const before = await omni.objects();
    await omni.dragObj(ids.s, 40, 60);
    const after = await omni.objects();
    const moved = (id) => { const p = before.find(o => o.id === id), q = after.find(o => o.id === id); return [Math.round(q.x - p.x), Math.round(q.y - p.y)]; };
    expect(moved(ids.s)).toEqual([40, 60]);
    for (const k of ids.kids) expect(moved(k), k).toEqual([40, 60]);
    // un solo passo di annulla
    await omni.cmd('z');
    const back = await omni.objects();
    for (const k of [ids.s, ...ids.kids]) expect(back.find(o => o.id === k).x).toBeCloseTo(before.find(o => o.id === k).x, 1);
  });
});
