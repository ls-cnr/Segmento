// Sezione 13 – La barra dei Comandi (docs/ANALISI_REFACTORING.md §6.2 e §10, fase U1).
import { test, expect } from './support/omni.mjs';

const bar = (page) => page.locator('#command-bar');
const hints = (page) => page.locator('#command-hints');
const shown = (page) => page.evaluate(() => CommandBar.state.shown);
const more = (page) => page.evaluate(() => CommandBar.state.more);
/** Fa un trascinamento fermandosi a metà: fn guarda la barra mentre il pulsante è premuto. */
async function midDrag(page, from, to, fn) {
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 6 });
  try { await fn(); } finally { await page.mouse.up(); }
}

test.describe('13 Barra dei Comandi', () => {
  test('13.1 i tasti compaiono solo durante il trascinamento: forma, linea', async ({ omni, page }) => {
    await expect(bar(page)).toBeHidden(); // niente selezione, strumento Seleziona: la barra non c'è
    await omni.useTool('shape');
    await expect(bar(page)).toBeHidden();   // a riposo niente suggerimenti
    await midDrag(page, await omni.pt(300, 300), await omni.pt(400, 380), async () => {
      await expect(hints(page)).toBeVisible();
      await expect(hints(page)).toContainText('mantieni le proporzioni');
      await expect(hints(page)).toContainText('dal centro');
    });
    await expect(hints(page)).toBeHidden();
    await omni.useTool('line');
    await midDrag(page, await omni.pt(100, 500), await omni.pt(260, 540), async () => {
      await expect(hints(page)).toContainText('retta');
      await expect(hints(page)).toContainText('fino al bordo, senza collegare');
      await expect(hints(page)).not.toContainText('proporzioni');
    });
    // i suggerimenti non stanno più in fondo all'inspector
    await expect(page.locator('#creation-help')).toHaveCount(0);
  });

  test('13.2 una forma, un testo, una linea: i comandi del loro tipo, poi «Altro»', async ({ omni, page }) => {
    const { a, link, t } = await omni.scene();
    await omni.clickObj(a.id);
    await expect(bar(page)).toBeVisible();
    // l'ordine e l'importanza li dichiarano i comandi: Editor punti, Oggetti simili, Primo piano, Sfondo, … Elimina in fondo
    await expect.poll(() => shown(page)).toEqual(['edit.pointEditor', 'edit.similarObjects', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.delete']);
    await expect(page.locator('#command-row')).toContainText('Editor punti');
    // i comandi con un'icona la mostrano accanto al nome
    for (const id of ['edit.pointEditor', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.delete']) await expect(page.locator(`[data-bar-cmd="${id}"] .cb-icon svg`)).toHaveCount(1);
    await expect.poll(() => more(page)).toEqual(expect.arrayContaining(['edit.connectedObjects', 'edit.duplicate', 'arrange.lock']));
    await expect(hints(page)).toBeHidden(); // i tasti solo trascinando
    await omni.clickObj(t.id);
    await expect.poll(() => shown(page)).toEqual(['edit.similarObjects', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.delete']);
    await page.evaluate((id) => App.select(id), link.id);
    await expect(page.locator('#command-row')).toContainText('Inverti coda e punta');
    await expect.poll(() => shown(page)).toEqual(expect.arrayContaining(['line.detachFrom', 'line.detachTo', 'edit.delete']));
    // Elimina dalla barra
    await page.locator('[data-bar-cmd="edit.delete"]').click();
    expect(await page.evaluate((id) => !!App.find(id), link.id)).toBe(false);
  });

  test('13.3 più forme e un gruppo: Raggruppa, operazioni, Separa', async ({ omni, page }) => {
    const { a, b, c } = await omni.scene();
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    await expect.poll(() => shown(page)).toEqual(['arrange.group', 'shape.union', 'shape.intersection', 'shape.difference', 'multipart.join', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.delete']);
    await expect.poll(() => more(page)).toEqual(expect.arrayContaining(['arrange.leftEdges', 'arrange.distributeHorizontally']));
    await page.locator('[data-bar-cmd="arrange.group"]').click();
    expect(await page.evaluate(() => App.selectedGroup())).toBeTruthy();
    await expect.poll(() => shown(page)).toEqual(['arrange.ungroup', 'edit.similarObjects', 'arrange.bringToFront', 'arrange.sendToBack', 'edit.delete']);
    await page.locator('[data-bar-cmd="arrange.ungroup"]').click();
    expect(await page.evaluate(() => App.selectedGroup())).toBeFalsy();
    // «Altro ▾» apre il menu con gli altri comandi, e un clic li esegue
    await omni.clickEmpty(); await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    const before = await page.evaluate((id) => App.find(id).x, b.id);
    await page.locator('[data-bar-more]').click();
    await page.locator('.popup-menu .pm-item', { hasText: 'Bordi sinistri' }).click();
    const after = await page.evaluate(({ a, b }) => [App.find(a).x, App.find(b).x], { a: a.id, b: b.id });
    expect(after[1]).toBeCloseTo(after[0], 0);
    expect(after[1]).not.toBeCloseTo(before, 0);
  });

  test('13.4 Computed shape, centro di una multipart, riferimento a una sagoma: i comandi del loro dominio', async ({ omni, page }) => {
    const ids = await page.evaluate(async () => {
      const pie = App.makeShape(80, 120, 200, 160); pie.shape = 'Computed'; pie.computed = { api: 1, preset: 'pie', props: {}, data: null };
      App.addObject(pie); await Computed.refresh(App.doc);
      const a = App.makeShape(80, 420, 80, 40), b = App.makeShape(260, 380, 80, 40), c = App.makeShape(260, 480, 80, 40);
      [a, b, c].forEach(x => App.addObject(x)); App.multipartJoin([a.id, b.id, c.id]);
      const hub = App.canvas().layers[0].objects.find(x => x.multipart);
      const ref = App.makeShape(500, 120, 100, 60); ref.sagoma = 'nessuna'; App.addObject(ref);
      App.select([]); App.render();
      return { pie: pie.id, hub: hub.id, ref: ref.id };
    });
    await page.evaluate((id) => App.select(id), ids.pie);
    await expect.poll(() => shown(page)).toEqual(['computed.editScript', 'arrange.bringToFront', 'arrange.sendToBack', 'computed.convert', 'edit.delete']);
    await expect(page.locator('#command-row')).toContainText('Converti in disegno');
    await page.evaluate((id) => App.select(id), ids.hub);
    await expect.poll(() => shown(page)).toContain('multipart.addBranch');
    const n = await page.evaluate((id) => App.hubBranches(App.find(id)).length, ids.hub);
    await page.locator('[data-bar-cmd="multipart.addBranch"]').click();
    expect(await page.evaluate((id) => App.hubBranches(App.find(id)).length, ids.hub)).toBe(n + 1);
    await page.evaluate((id) => App.select(id), ids.ref);
    await expect.poll(() => shown(page)).toContain('sagoma.unlink');
    await expect(page.locator('#command-row')).toContainText('Rendi copia');
    await page.locator('[data-bar-cmd="sagoma.unlink"]').click();
    expect(await page.evaluate((id) => App.find(id).sagoma, ids.ref)).toBeUndefined();
    await expect.poll(() => shown(page)).not.toContain('sagoma.unlink');
  });

  test('13.5 oggetto complesso: comandi, poi la sua sezione con parametri e operazioni; Modifica parti ed Esci', async ({ omni, page }) => {
    await page.evaluate(() => App.createDiagram('hierarchical', { x: 200, y: 150 }));
    await expect(bar(page)).toBeVisible();
    await expect.poll(() => shown(page)).toEqual(expect.arrayContaining(['diagram.editParts', 'diagram.convert', 'edit.delete']));
    expect((await shown(page))[0]).toBe('diagram.editParts'); expect((await shown(page)).at(-1)).toBe('edit.delete');
    // la barra del layout è una sezione della barra dei Comandi, sotto i comandi
    await expect(page.locator('#command-bar > #layout-bar')).toBeVisible();
    await expect(page.locator('#layout-bar')).toContainText('Gerarchico');
    await expect(hints(page)).toBeHidden();
    await page.locator('[data-bar-cmd="diagram.editParts"]').click();
    expect(await page.evaluate(() => !!App.focusGroup)).toBe(true);
    const node = await page.evaluate(() => App.diagramHosts()[0].objects.find(o => o.type !== 'line').id);
    await page.evaluate((id) => App.select(id), node);
    // niente pulsante Esci: il suggerimento dice che Esc torna all'oggetto intero
    await expect.poll(() => shown(page)).not.toContain('diagram.exitParts');
    await expect(page.locator('[data-bar-cmd="diagram.exitParts"]')).toHaveCount(0);
    await expect(hints(page)).toBeVisible();
    await expect(hints(page).locator('[data-hint="exit-parts"]')).toHaveText('Esctorna all’oggetto intero');
    await omni.key('Escape');
    expect(await page.evaluate(() => !!App.focusGroup)).toBe(false);
    await expect(hints(page).locator('[data-hint="exit-parts"]')).toHaveCount(0);
  });

  test('13.6 durante un trascinamento il tasto premuto si accende', async ({ omni, page }) => {
    await omni.useTool('shape');
    const s = await omni.pt(300, 300), e = await omni.pt(400, 380);
    await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(e.x, e.y, { steps: 4 });
    const lit = () => page.locator('#command-hints .cb-hint.on').allInnerTexts();
    expect(await lit()).toEqual([]);
    await page.keyboard.down('Shift'); await page.mouse.move(e.x + 5, e.y + 5);
    await expect(page.locator('#command-hints [data-intent="constrain"]')).toHaveClass(/\bon\b/);
    await page.keyboard.down('Alt'); await page.mouse.move(e.x + 8, e.y + 8);
    // ⇧⌥ insieme è il tasto speciale: si accende solo quello
    await expect(page.locator('#command-hints [data-intent="constrain"]')).not.toHaveClass(/\bon\b/);
    await page.keyboard.up('Alt'); await page.keyboard.up('Shift'); await page.mouse.move(e.x, e.y);
    await expect(page.locator('#command-hints .cb-hint.on')).toHaveCount(0);
    await page.mouse.up();
    // finito il trascinamento non resta acceso niente
    await page.keyboard.down('Shift');
    await expect(page.locator('#command-hints .cb-hint.on')).toHaveCount(0);
    await page.keyboard.up('Shift');
  });

  test('13.7 una sola barra in alto: niente barra contestuale; la barra si nasconde scrivendo un testo e con le linee guida', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await expect(page.locator('#object-contextbar')).toHaveCount(0);
    await omni.clickObj(a.id);
    await expect(bar(page)).toBeVisible();
    await omni.clickObj(a.id, { clickCount: 2 });
    await expect(bar(page)).toBeHidden();
    await omni.key('Escape'); await omni.clickObj(a.id);
    await expect(bar(page)).toBeVisible();
    await page.evaluate(() => App.toggleGuideMode(true));
    await expect(bar(page)).toBeHidden();
    await page.evaluate(() => App.toggleGuideMode(false));
  });

  test('13.8 ogni tipo di selezione ha i suoi comandi; ogni comando della barra è nel registro', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const layouts = ['shape', 'text', 'line', 'multi', 'group', 'sagoma', 'compound', 'computed', 'hub', 'umlclass', 'umlline', 'diagram', 'pnode', 'pline', 'phub'];
      const missing = layouts.filter(l => !Kinds.barOf(l));
      const ids = layouts.flatMap(l => { const B = Kinds.barOf(l); return B ? [...B.shown, ...B.more].map(e => (Array.isArray(e) ? e[0] : e)) : []; });
      return { missing, unknown: [...new Set(ids)].filter(id => !Commands.has(id)) };
    });
    expect(r.missing).toEqual([]);
    expect(r.unknown).toEqual([]);
  });
});
