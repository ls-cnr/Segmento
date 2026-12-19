// Sezione 55 – inspector, la lista dopo i tre fronti: i cursori che vanno insieme sono un gruppo (ombre, parametri
// dei layout), le caselle «Permetti» delle Connessioni un gruppo di caselle, le scelte con un disegno un menu con
// l'anteprima (stile del nodo multipart, messaggio di sequenza, dipendenza del Gantt), il box del profilo solo per
// uno Script, niente «Intestazioni» nell'Attività, i sì/no delle forme Computed in un gruppo, Area e Documento con
// pulsanti a tutta larghezza.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

const ui = (page) => page.locator('#layout-bar, #layout-params');

test.describe('55 Inspector, la lista dopo i tre fronti', () => {
  test('55.1 Ombra: opacità, raggio, distanza e intensità sono un gruppo di cursori (number/range+group) con il valore letto', async ({ omni, page }) => {
    const a = (await omni.scene()).a.id;
    await page.evaluate((id) => { const o = App.find(id); o.shadow = { ...o.shadow, type: 'drop', opacity: 0.5, blur: 6, distance: 4, spread: 0.2 }; App.select([id]); App.changed(); ModernUI.inspector(); }, a);
    await omni.openPane('shadow');
    const group = omni.pane('shadow').locator('.shadow-sliders').first();
    await expect(group).toHaveAttribute('role', 'group');
    await expect(group.locator('.field-range-row')).toHaveCount(4);
    await expect(group.locator('.range-out')).toHaveText(['50 %', '6 pt', '4 pt', '20 %']);
    await group.locator('input[data-k="shadow.blur"]').fill('10');
    await expect.poll(() => page.evaluate((id) => App.find(id).shadow.blur, a)).toBe(10);
    await expect(group.locator('.range-out').nth(1)).toHaveText('10 pt');
  });

  test('55.2 Parametri dei layout: Gerarchia, Radiale, Ortogonale e Classi UML hanno i cursori in un gruppo', async ({ page }) => {
    for (const [kind, keys] of [['hierarchical', ['rankSep', 'nodeSep']], ['radial', ['radius', 'gap']], ['orthogonal', ['grid', 'minDist', 'bendPenalty']], ['class', ['grid', 'minDist', 'bendPenalty']]]) {
      await page.evaluate((kind) => { App.newDocument?.(); const g = App.createDiagram(kind, { x: 40, y: 40 }); App.changed(); App.enterFocus(g); App.select([]); App.render(); }, kind);
      const group = ui(page).locator('.field-range-group').filter({ has: page.locator(`[data-layout-k="${keys[0]}"]`) });
      await expect(group, kind).toHaveCount(1);
      for (const k of keys) await expect(group.locator(`input[type="range"][data-layout-k="${k}"]`), kind + ' ' + k).toHaveCount(1);
      await page.evaluate(() => App.exitFocus?.());
    }
  });

  test('55.3 Connessioni: la casella è nel gruppo «Permetti» (niente «Consenti etichette», mai fatta); il passo di annulla ha il nome della casella', async ({ omni, page }) => {
    const a = (await omni.scene()).a.id;
    await omni.clickObj(a);
    await omni.openPane('connections');
    const group = omni.pane('connections').locator('.field-check-group');
    await expect(group.locator('input[type="checkbox"]')).toHaveCount(1);
    await expect(omni.pane('connections').getByText('Consenti etichette')).toHaveCount(0);
    const label = await group.locator('label').first().innerText();
    await group.locator('label').first().click();
    expect(await page.evaluate((id) => App.find(id).allowConnections, a)).toBe(false);
    expect(await page.evaluate(() => App.stepName('undo'))).toBe(label.trim());
  });

  test('55.4 Messaggio di sequenza e dipendenza del Gantt: il tipo è un menu con l\'anteprima (select/preview)', async ({ page }) => {
    const ids = await page.evaluate(() => {
      const g = App.createDiagram('gantt', { x: 40, y: 40 }); App.changed();
      const dep = App.host(g).objects.find(o => o.type === 'line' && o.ganttDep);
      App.enterFocus(g); App.select([dep.id]); App.changed(); return { dep: dep.id };
    });
    const kind = page.locator('#inspector [aria-controls="field-choice-gantt-dep"]');
    await expect(kind).toHaveClass(/field-preview/);
    await kind.click();
    await expect(page.locator('[id="field-choice-gantt-dep"] [data-field-choice] svg')).toHaveCount(4);
    await page.locator('[id="field-choice-gantt-dep"] [data-field-choice="SS"]').click();
    expect(await page.evaluate((id) => App.find(id).ganttDep, ids.dep)).toBe('SS');
    await expect(page.locator('#inspector [data-gantt-dep-hint]')).toContainText('Inizio → inizio');
  });

  test('55.5 Multipart: lo stile del nodo centrale ha l\'anteprima; etichetta e contorno solo per «Etichetta»', async ({ omni, page }) => {
    const p = await omni.drawShape(300, 60, 80, 40), q = await omni.drawShape(200, 240, 80, 40), r = await omni.drawShape(400, 240, 80, 40);
    await page.evaluate((ids) => App.select(ids), [p.id, q.id, r.id]);
    await omni.barRun('multipart.join');
    const style = page.locator('#inspector [aria-controls="field-choice-hub-style"]');
    await expect(style).toHaveClass(/field-preview/);
    await expect(page.locator('#inspector [data-model="label"]')).toBeHidden();
    await expect(page.locator('#inspector [data-hub-count]')).toHaveText('3 rami');
    await style.click();
    await expect(page.locator('[id="field-choice-hub-style"] [data-field-choice]')).toHaveCount(5);
    await page.locator('[id="field-choice-hub-style"] [data-field-choice="label"]').click();
    await expect(page.locator('#inspector [data-model="label"]')).toBeVisible();
    await expect(page.locator('#inspector [data-model="outline"]')).toBeVisible();
  });

  test('55.6 Il box del profilo c\'è solo per uno Script; senza profilo nessun box vuoto', async ({ omni, page }) => {
    await page.evaluate(() => { const g = App.createDiagram('hierarchical', { x: 40, y: 40 }); App.changed(); App.select(App.host(g).objects.map(o => o.id), false, { raw: true }); App.changed(); });
    await expect.poll(() => omni.panes()).toContain('geometry');
    expect(await omni.panes()).not.toContain('diagram');
  });

  test('55.7 Attività: niente più «Intestazioni» nella barra del layout', async ({ page }) => {
    await page.evaluate(() => { const g = App.createDiagram('activity', { x: 40, y: 40 }); App.changed(); App.enterFocus(g); App.select([]); App.render(); });
    await expect(ui(page).locator('[data-layout-set="routing:orthogonal"]')).toHaveCount(1);
    await expect(ui(page).locator('[data-layout-set^="header:"]')).toHaveCount(0);
  });

  test('55.8 Forme Computed: i sì/no consecutivi sono un gruppo «Opzioni», ognuno col suo nome accanto', async ({ page }) => {
    await page.evaluate(() => { const o = Object.assign(App.makeShape(120, 120, 300, 220), Computed.create('bars')); App.addObject(o); App.select(o.id); App.changed(); });
    const group = page.locator('#inspector [data-bool-group]');
    await expect(group).toHaveCount(1, { timeout: 10000 });
    await expect(group.locator('.ilabel')).toHaveText('Opzioni');
    await expect(group.locator('.field-check-group > label')).toHaveText(['Assi', 'Griglia', 'Valori sulle barre', 'Legenda']);
    await group.locator('[data-prop="values"] input').check();
    expect(await page.evaluate(() => App.selectedObjects()[0].computed.props.values)).toBe(true);
  });

  test('55.9 Area e Documento: Ereditarietà e Impostazioni predefinite con un pulsante a tutta larghezza per riga; Sfondo con «Tipo»', async ({ omni, page }) => {
    await page.locator('#area-caption').click();
    await omni.openPane('inheritance');
    const buttons = omni.pane('inheritance').locator('button[data-modern-action]');
    await expect(buttons).toHaveCount(2);
    const [b1, b2] = [await buttons.nth(0).boundingBox(), await buttons.nth(1).boundingBox()];
    expect(b2.y).toBeGreaterThan(b1.y + b1.height - 1);                       // uno sotto l'altro
    expect(Math.abs(b1.width - b2.width)).toBeLessThan(2);
    expect(await buttons.nth(0).evaluate(b => b.scrollWidth <= b.clientWidth + 1)).toBe(true);   // il testo non esce
    await omni.openPane('cfill');
    await expect(omni.pane('cfill').locator('.irow .ilabel').first()).toHaveText('Tipo');
    await page.evaluate(() => { ModernUI.entity = 'document'; ModernUI.inspector(); });
    await omni.openPane('defaults');
    const d = omni.pane('defaults').locator('[data-cmd="setDefaults"], [data-cmd="restoreDefaults"]');
    await expect(d).toHaveCount(2);
    const [d1, d2] = [await d.nth(0).boundingBox(), await d.nth(1).boundingBox()];
    expect(Math.abs(d1.x - d2.x)).toBeLessThan(2);
    expect(Math.abs(d1.width - d2.width)).toBeLessThan(2);
  });
});
