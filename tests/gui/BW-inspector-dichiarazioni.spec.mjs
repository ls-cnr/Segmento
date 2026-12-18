// Sezione 53 – inspector dichiarativo (fronte 2): visibile e attivo dichiarati con condizioni con nome, regole di
// lettura e scrittura e minimi dichiarati, nome del passo di annulla («Annulla Spessore»), sezioni con target
// (classe UML, relazione UML, elemento del Gantt) che leggono e scrivono attraverso le regole dei campi.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

test.describe('53 Inspector dichiarativo', () => {
  test('53.1 le righe condizionali dichiarano visibile e attivo; nessuna condizione sconosciuta', async ({ omni, page }) => {
    const warnings = [];
    page.on('console', m => { if (m.type() === 'warning' && /unknown condition/.test(m.text())) warnings.push(m.text()); });
    const { a } = await omni.scene();
    await page.evaluate((id) => { App.find(id).fill = { ...App.find(id).fill, type: 'solid' }; App.select([id]); App.changed(); }, a.id);
    await expect.poll(() => omni.panes()).toContain('fill');
    await omni.openPane('fill');
    const fill = omni.pane('fill');
    await expect(fill.locator('[data-visible="gradient"]')).toHaveCount(2);
    await expect(fill.locator('[data-visible="gradient"]').first()).toBeHidden();
    await page.evaluate((id) => { App.find(id).fill.type = 'linear'; App.changed(); }, a.id);
    await expect(fill.locator('[data-visible="gradient"]').first()).toBeVisible();
    await expect(fill.locator('[data-visible="fillAngle"]')).toBeVisible();
    // nessuna vecchia classe condizionale nel markup
    expect(await page.locator('#inspector :is(.when-gradient, .when-fill, .shape-only, .single-line, .multi-only, .tm-simple)').count()).toBe(0);
    expect(warnings).toEqual([]);
  });

  test('53.2 attivo con il motivo: l\'arrotondamento è spento su una forma senza angoli e dice perché', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await page.evaluate((id) => { App.find(id).shape = 'Circle'; App.select([id]); App.changed(); }, a.id);
    await expect.poll(() => omni.panes()).toContain('stroke');
    await omni.openPane('stroke');
    const row = page.locator('#inspector .irow[data-active="corners"]');
    await expect(row).toHaveClass(/disabled-row/);
    await expect(row).toHaveAttribute('title', /.+/);
    await expect(row.locator('input').first()).toBeDisabled();
    await page.evaluate((id) => { App.find(id).shape = 'Rectangle'; App.changed(); }, a.id);
    await expect(row).not.toHaveClass(/disabled-row/);
  });

  test('53.3 il passo di annulla ha il nome della proprietà, nel menu e nel pulsante; Ripeti lo conserva', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await page.evaluate((id) => App.select([id]), a.id);
    await omni.setField('stroke.width', '3');
    expect(await page.evaluate(() => App.stepName('undo'))).toBe('Spessore');
    await expect(page.locator('#modern-undo')).toHaveAttribute('title', 'Annulla Spessore (⌘Z)');
    await omni.cmd('z');
    expect(await page.evaluate(() => App.stepName('redo'))).toBe('Spessore');
    await expect(page.locator('#modern-redo')).toHaveAttribute('title', 'Ripeti Spessore (⇧⌘Z)');
  });

  test('53.4 regole dichiarate: minimo del tratto, interlinea letta e scritta in %, angolo normalizzato', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await page.evaluate((id) => { App.find(id).text = 'Testo'; App.find(id).fill.type = 'linear'; App.select([id]); App.changed(); }, a.id);
    expect(await page.evaluate(() => [Inspector.minimum('stroke.width'), !!Inspector.binding('font.lineHeight')?.read, !!Inspector.binding('textFit')?.write])).toEqual([0, true, true]);
    await omni.setField('stroke.width', '-4');
    expect((await omni.obj(a.id)).stroke.width).toBe(0);
    await omni.setField('font.lineHeight', '150');
    expect((await omni.obj(a.id)).font.lineHeight).toBe(1.5);
    await expect(page.locator('#inspector [data-k="font.lineHeight"]')).toHaveValue('150');
    await page.evaluate(() => { const i = document.querySelector('#inspector [data-k="fill.angle"]'); i.value = '370'; i.dispatchEvent(new Event('change', { bubbles: true })); });
    const angle = (await omni.obj(a.id)).fill.angle; expect(angle >= 0 && angle < 360).toBe(true); // normalizzato dalla regola dichiarata
  });

  test('53.5 sezione con target: la classe UML si legge e si scrive dai campi, un passo di annulla per modifica', async ({ omni, page }) => {
    const id = await page.evaluate(() => {
      const gid = App.createDiagram('class', { x: 40, y: 40 }); App.changed(); App.enterFocus(gid);
      const c = App.host(gid).objects.find(o => o.uml); App.select([c.id]); return c.id;
    });
    const pane = page.locator('#inspector [data-pane="umlclass"]');
    const name = pane.locator('[data-model="name"]');
    await expect(name).toHaveValue(await page.evaluate((i) => App.find(i).uml.name, id));
    await name.fill('Fattura'); await name.blur();
    expect((await omni.obj(id)).uml.name).toBe('Fattura');
    await pane.locator('[data-model="kind"]').selectOption('interface');
    await expect(pane.locator('.uml-attrs')).toBeHidden();       // visibile dichiarato come funzione dell'oggetto
    await expect(pane.locator('.uml-show-attrs')).toBeVisible();
    await omni.cmd('z');
    expect((await omni.obj(id)).uml).toMatchObject({ kind: 'class', name: 'Fattura' });
  });

  test('53.6 elemento del Gantt: inizio contato da 1 e − / + attraverso la regola; riepilogo bloccato con il motivo', async ({ omni, page }) => {
    const { task, summary } = await page.evaluate(() => {
      const gid = App.createDiagram('gantt', { x: 30, y: 40 }); App.changed(); App.enterFocus(gid);
      const els = App.host(gid).objects.filter(o => o.gantt);
      return { task: els.find(o => o.gantt.kind === 'task').id, summary: els.find(o => o.gantt.kind === 'summary').id };
    });
    await page.evaluate((i) => App.select([i]), task);
    const pane = page.locator('#inspector [data-pane="ganttel"]');
    const start = pane.locator('[data-model="start"]');
    const before = (await omni.obj(task)).gantt.start;
    await expect(start).toHaveValue(String(before + 1));
    await start.locator('xpath=ancestor::*[contains(@class,"field-number")][1]').locator('button').last().click();
    expect((await omni.obj(task)).gantt.start).toBe(before + 1);
    await page.evaluate((i) => App.select([i]), summary);
    const dur = pane.locator('[data-model="duration"]');
    await expect(dur).toBeDisabled();
    await expect(pane.locator('.irow:has([data-model="duration"])')).toHaveAttribute('title', /.+/);
  });
});
