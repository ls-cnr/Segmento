// Sezione 14 – Strumenti statici (docs/ANALISI_REFACTORING.md §10, fase U2).
import { test, expect } from './support/omni.mjs';

const railItems = (page) => page.locator('#tool-rail .rail-tools > button').evaluateAll(bs => bs.map(b => b.dataset.railTool || ('railObject' in b.dataset ? 'object' : '?')));
const shapes = (page) => page.evaluate(() => {
  const a = App.makeShape(80, 80, 100, 60), b = App.makeShape(360, 40, 100, 60), c = App.makeShape(360, 240, 100, 60), d = App.makeShape(80, 300, 100, 60);
  [a, b, c, d].forEach(o => App.addObject(o)); App.select([]); App.render();
  return { a: a.id, b: b.id, c: c.id, d: d.id };
});

test.describe('14 Strumenti statici', () => {
  test('14.1 la barra a sinistra non cambia con la selezione: solo strumenti e pannelli', async ({ omni, page }) => {
    const empty = await railItems(page);
    expect(empty).toEqual(['select', 'shape', 'line', 'text', 'pen', 'object', 'computed']);
    const { a, b } = await shapes(page);
    for (const sel of [[a], [a, b]]) {
      await page.evaluate((ids) => App.select(ids), sel);
      expect(await railItems(page)).toEqual(empty);
      await expect(page.locator('#tool-rail .rail-tools button:visible')).toHaveCount(empty.length);
    }
    // i comandi che c'erano prima stanno nella barra dei Comandi
    await page.evaluate((id) => App.select(id), a);
    for (const id of ['edit.pointEditor', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.similarObjects']) await expect(page.locator(`[data-bar-cmd="${id}"]`)).toBeVisible();
  });

  test('14.2 Linea è un gruppo: il segno nell\'angolo (o il clic destro) apre Linea e Multipart; il pulsante mostra lo strumento scelto', async ({ omni, page }) => {
    const line = page.locator('[data-rail-tool="line"]');
    await page.locator('[data-rail-group="line"]').click();
    const fly = page.locator('#line-flyout');
    await expect(fly.locator('[data-line-tool] span:not(.ms)')).toHaveText(['Linea', 'Multipart']);
    await fly.locator('[data-line-tool="multipart"]').click();
    await expect(fly).toHaveCount(0);
    expect(await omni.tool()).toBe('multipart');
    await expect(line).toHaveClass(/active/);
    await expect(line).toContainText('Multipart');
    // un clic sul pulsante riprende lo strumento scelto nel gruppo
    await omni.key('Escape'); expect(await omni.tool()).toBe('select');
    await line.click(); expect(await omni.tool()).toBe('multipart');
    // clic destro: di nuovo il gruppo; si torna a Linea
    await line.click({ button: 'right' });
    await page.locator('#line-flyout [data-line-tool="line"]').click();
    expect(await omni.tool()).toBe('line');
    await expect(line).toContainText('Linea');
    // il tasto C resta lo strumento Linea
    await omni.key('Escape'); await page.locator('#paper').hover(); await omni.key('c');
    expect(await omni.tool()).toBe('line');
  });

  test('14.3 strumento Multipart: clic sull\'origine, poi sulle destinazioni; un passo di ⌘Z per ciascuna; clic sul vuoto per finire', async ({ omni, page }) => {
    const ids = await shapes(page);
    await page.evaluate(() => App.setTool('multipart'));
    await expect(page.locator('#command-hints')).toContainText('clic sulla forma di origine, poi sulle destinazioni');
    const hubs = () => page.evaluate(() => App.allObjects().filter(o => o.multipart).map(h => ({ id: h.id, to: App.hubBranches(h).map(l => [l.to, l.branch || '']) })));
    await omni.clickObj(ids.a);
    expect(await hubs()).toEqual([]);
    expect(await omni.selection()).toEqual([ids.a]);
    await omni.clickObj(ids.b);
    let h = await hubs();
    expect(h).toHaveLength(1);
    expect(h[0].to).toEqual([[ids.a, 'source'], [ids.b, '']]);
    await omni.clickObj(ids.c);
    await omni.clickObj(ids.c); // la stessa destinazione due volte: un ramo solo
    await omni.clickObj(ids.d);
    h = await hubs();
    expect(h[0].to.map(t => t[0])).toEqual([ids.a, ids.b, ids.c, ids.d]);
    expect(await omni.tool()).toBe('multipart');
    await omni.clickEmpty();
    expect(await omni.tool()).toBe('select');
    expect(await omni.selection()).toEqual([h[0].id]);
    // ⌘Z toglie un ramo alla volta, poi la connessione
    await omni.cmd('z');
    expect((await hubs())[0].to.map(t => t[0])).toEqual([ids.a, ids.b, ids.c]);
    await omni.cmd('z'); await omni.cmd('z');
    expect(await hubs()).toEqual([]);
  });

  test('14.4 strumento Multipart: Esc finisce; con il doppio clic sul pulsante resta attivo; senza destinazioni non crea niente', async ({ omni, page }) => {
    const ids = await shapes(page);
    await page.evaluate(() => App.setTool('multipart'));
    await omni.clickObj(ids.a); await omni.key('Escape');
    expect(await omni.tool()).toBe('select');
    expect(await page.evaluate(() => App.allObjects().some(o => o.multipart))).toBe(false);
    // dal gruppo, poi doppio clic: lo strumento resta dopo aver finito
    await page.locator('[data-rail-group="line"]').click(); await page.locator('#line-flyout [data-line-tool="multipart"]').click();
    await page.locator('[data-rail-tool="line"]').dblclick();
    await omni.clickObj(ids.a); await omni.clickObj(ids.b); await omni.key('Escape');
    expect(await omni.tool()).toBe('multipart');
    await omni.clickObj(ids.c); await omni.clickObj(ids.d); await omni.clickEmpty();
    expect(await page.evaluate(() => App.allObjects().filter(o => o.multipart).length)).toBe(2);
    expect(await omni.tool()).toBe('multipart');
  });

  test('14.5 «Collega (multipart)» resta come comando per le forme già selezionate', async ({ omni, page }) => {
    const ids = await shapes(page);
    await page.evaluate((s) => App.select([s.a, s.b, s.c]), ids);
    await page.locator('[data-bar-cmd="multipart.join"]').click();
    expect(await page.evaluate(() => App.allObjects().filter(o => o.multipart).length)).toBe(1);
  });

  test('14.6 Linee guida nella barra in basso: si accende, G ed Esc, stato in sincronia', async ({ omni, page }) => {
    const g = page.locator('#statusbar #guides-toggle');
    await expect(g).toHaveAttribute('aria-pressed', 'false');
    await g.click();
    expect(await page.evaluate(() => App.guideMode)).toBe(true);
    await expect(g).toHaveAttribute('aria-pressed', 'true');
    await expect(g).toHaveClass(/mode-on/);
    await omni.key('Escape');
    expect(await page.evaluate(() => App.guideMode)).toBe(false);
    await expect(g).toHaveAttribute('aria-pressed', 'false');
    await omni.key('g');
    await expect(g).toHaveAttribute('aria-pressed', 'true');
    await omni.key('g');
    await expect(g).toHaveAttribute('aria-pressed', 'false');
  });
});
