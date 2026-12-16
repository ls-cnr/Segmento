// Sezione 15 – Inspector con solo proprietà (docs/ANALISI_REFACTORING.md §10, fase U3).
import { test, expect } from './support/omni.mjs';
import fs from 'node:fs';

// le azioni uscite dall'inspector con U3, e il comando della barra che le sostituisce
const MOVED = {
  group: 'arrange.group', ungroup: 'arrange.ungroup', 'multipart-join': 'multipart.join', 'exit-focus': 'diagram.exitParts',
  'op-union': 'shape.union', 'op-intersection': 'shape.intersection', 'op-difference': 'shape.difference', 'restore-shapes': 'shape.restore',
  'diagram-edit': 'diagram.editParts', 'diagram-convert': 'diagram.convert', 'script-profile': 'script.editProfile', 'script-update': 'script.updateProfile',
  'script-lib-save': 'script.saveToLibrary', 'script-export': 'script.exportProfile',
  'hub-add': 'multipart.addBranch', 'uml-reverse': 'line.reverse', 'computed-convert': 'computed.convert', 'computed-edit': 'computed.editScript',
  'detach-from': 'line.detachFrom', 'detach-to': 'line.detachTo',
};
const SOURCES = ['js/inspector.js', 'js/inspector-sections.js', 'js/computed-ui.js', 'js/profile-ui.js', 'js/stylekit.js', 'js/app/uml.js', 'js/app/multipart.js', 'js/app/diagrams.js', 'js/app/script.js'];
/** I pulsanti d'azione presenti nell'inspector. */
const inspectorActions = (page) => page.evaluate((moved) => [...document.querySelectorAll('#inspector [data-modern-action], #inspector [data-sagoma-unlink]')]
  .map(b => b.dataset.modernAction || 'sagoma-unlink').filter(a => a === 'sagoma-unlink' || a in moved), MOVED);

test.describe('15 Inspector con solo proprietà', () => {
  test('15.1 nei sorgenti delle sezioni non c\'è più nessuno dei pulsanti d\'azione spostati nella barra', async () => {
    const left = [];
    for (const f of SOURCES) {
      const s = fs.readFileSync(f, 'utf8');
      for (const a of Object.keys(MOVED)) if (s.includes(`data-modern-action="${a}"`)) left.push(`${f}: ${a}`);
      if (/<button[^>]*data-sagoma-unlink/.test(s)) left.push(`${f}: Rendi copia`);
    }
    expect(left).toEqual([]);
  });

  test('15.2 forme, gruppi, forma combinata, linea collegata: l\'inspector mostra proprietà e note, la barra i comandi', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 100, 60), b = await omni.drawShape(120, 90, 100, 60);
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    await omni.openPane('group');
    expect(await inspectorActions(page)).toEqual([]);
    await expect(omni.pane('group').locator('[data-shape-ops-hint]')).toContainText('una sola forma');   // la nota resta: dice cosa si può fare
    for (const id of ['arrange.group', 'shape.union', 'shape.intersection', 'shape.difference', 'multipart.join']) expect((await omni.barState(id)).offered, id).toBe(true);
    await omni.barRun('shape.union');
    expect(await inspectorActions(page)).toEqual([]);
    await expect(omni.pane('compound').locator('[data-compound-info]')).toContainText('Unione di 2 forme');
    await expect(omni.barCmd('shape.restore')).toBeEnabled();
    // linea collegata: chi è agganciato resta nell'inspector, Stacca è nella barra
    const c = await omni.drawShape(400, 60, 80, 50), d = await omni.drawShape(400, 260, 80, 50);
    const l = await omni.drawLine(c.id, d.id);
    await omni.clickEmpty(); await omni.clickObj(l.id);
    await omni.openPane('line-connections');
    await expect(omni.pane('line-connections').locator('.connection-summary')).toContainText('Coda');
    expect(await inspectorActions(page)).toEqual([]);
    expect((await omni.barState('line.detachFrom')).enabled).toBe(true);
    expect((await omni.barState('line.detachTo')).enabled).toBe(true);
    await omni.barRun('line.detachFrom');
    expect((await omni.obj(l.id)).from).toBeFalsy();
    expect((await omni.barState('line.detachFrom')).enabled).toBe(false);
  });

  test('15.3 Computed shape, oggetto complesso, Script e multipart: niente pulsanti nell\'inspector; le condizioni di prima valgono nella barra', async ({ omni, page }) => {
    // Computed shape: Converti è disattivato se la forma è bloccata, come lo era il pulsante
    await page.evaluate(() => { const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create('pie')); App.addObject(o); App.select(o.id); }); // the Computed presets are no longer in the Stencils
    const pie = await omni.last();
    await expect(omni.svg(pie.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await omni.openPane('computed');
    expect(await inspectorActions(page)).toEqual([]);
    await expect(omni.barCmd('computed.convert')).toBeEnabled();
    await expect(omni.barCmd('computed.editScript')).toBeEnabled();
    await page.evaluate((id) => { App.find(id).locked = true; App.changed(); window.ModernUI.refresh(); }, pie.id);
    await expect.poll(async () => (await omni.barState('computed.convert')).enabled).toBe(false);
    await expect.poll(async () => (await omni.barState('computed.editScript')).enabled).toBe(false);
    // Script: lo stato del profilo resta nell'inspector; Modifica profilo, libreria e Converti nella barra
    await omni.clickEmpty();
    await page.locator('[data-rail-model]').click();
    await page.locator('#chooser-flyout button.on').click();
    await omni.clickAt(300, 420);
    await expect.poll(() => page.evaluate(() => App.isScript(App.selectedDiagram()))).toBe(true);
    await expect(page.locator('#inspector [data-sp="state"]')).toHaveText('Valido');
    expect(await inspectorActions(page)).toEqual([]);
    for (const id of ['diagram.editParts', 'script.editProfile', 'diagram.convert', 'script.saveToLibrary', 'script.exportProfile']) expect((await omni.barState(id)).offered, id).toBe(true);
    expect(await page.evaluate(() => Commands.has('script.importProfile'))).toBe(false);   // uno Script tiene il suo profilo (20.2)
    expect((await omni.barState('script.saveToLibrary')).enabled).toBe(true);
    const gid = await page.evaluate(() => App.selectedDiagram().id);
    await page.evaluate((gid) => App.setScriptProfile(App.host(gid), 'id: x\nnodes: 3\n'), gid);
    await expect.poll(async () => (await omni.barState('script.saveToLibrary')).enabled, 'un profilo con errori non si salva').toBe(false);
    // multipart: stile del nodo centrale nell'inspector; + Ramo nella barra
    await omni.clickEmpty();
    const p = await omni.drawShape(700, 60, 80, 40), q = await omni.drawShape(640, 220, 80, 40), r = await omni.drawShape(760, 220, 80, 40);
    await page.evaluate((ids) => App.select(ids), [p.id, q.id, r.id]);
    await omni.barRun('multipart.join');
    await expect.poll(() => page.evaluate(() => App.selectedObjects().some(o => App.isHub(o)))).toBe(true);
    await expect(page.locator('#inspector [data-hub="style"]')).toBeVisible();
    expect(await inspectorActions(page)).toEqual([]);
    const before = await page.evaluate(() => App.hubBranches(App.selectedObjects().find(o => App.isHub(o))).length);
    await omni.barRun('multipart.addBranch');
    await expect.poll(() => page.evaluate(() => { const h = App.allObjects().find(o => App.isHub(o)); return App.hubBranches(h).length; })).toBe(before + 1);
  });

  test('15.4 riferimento a una sagoma personale: la nota resta nell\'inspector, «Rendi copia» è nella barra', async ({ omni, page }) => {
    const s = await omni.drawShape(100, 100, 80, 50);
    await omni.clickObj(s.id); await omni.openPane('shape');
    await omni.pane('shape').locator('[data-shape="Star"]').click();
    await omni.openPanel('styles');
    const h = page.locator('[data-sk-toggle="shapes"]'); if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
    await page.locator('[data-sk-action="save-shape"]').click();
    const f = page.locator('[data-sk-shape-name]'); await f.fill('Stellina'); await f.press('Enter');
    await page.locator('[data-sk-shape="sagoma:stellina"]').dblclick();
    const id = await page.evaluate(() => App.selectedObjects()[0].id);
    await omni.openPane('shape');
    const box = page.locator('#inspector .shape-picker + .sagoma-ref');
    await expect(box).toContainText('Riferimento a «Stellina»');
    expect(await inspectorActions(page)).toEqual([]);
    await expect(box.locator('button')).toHaveCount(0);
    await omni.barRun('sagoma.unlink');
    expect((await omni.obj(id)).sagoma).toBeUndefined();
  });
});
