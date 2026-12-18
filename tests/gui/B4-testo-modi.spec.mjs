// Sezione 25 – Testo v2, fase 1 (docs/ANALISI_TESTO_V2.md): il tipo di testo (Semplice · Markdown · LaTeX) nel
// riquadro Testo, le voci che valgono per ciascun tipo, i testi che restano semplici (2026-12-15).
import { test, expect } from './support/omni.mjs';

const mode = (page) => page.locator('#inspector .seg[data-seg-k="textMode"]');
const shown = (page, sel) => page.locator(`#inspector ${sel}`).first().evaluate(el => { const r = el.closest('.irow') || el; return !el.closest('.hidden,.tm-hidden') && getComputedStyle(r).display !== 'none'; });

test.describe('25 Tipo di testo', () => {
  test('25.1 forma: Semplice è il tipo iniziale; LaTeX nasconde font, B/I/U, distorsione, interlinea, a capo; ⌘Z torna a Semplice', async ({ omni, page }) => {
    const a = await omni.drawShape(120, 120, 160, 90);
    await page.evaluate((id) => { App.find(id).text = 'a^2 + b^2'; App.changed(); }, a.id);
    await omni.clickObj(a.id);
    await omni.openPane('text');
    await expect(mode(page).locator('button.on')).toHaveText('Semplice');
    for (const s of ['[data-k="font.family"]', '[data-toggle="font.bold"]', '[data-k="font.lineHeight"]', '[data-k="wrap"]']) expect(await shown(page, s), s).toBe(true);
    await expect(page.locator('#inspector select[data-k="textFit"] option[value="envelope"]').first()).toBeEnabled();
    await mode(page).locator('button[data-v="latex"]').click();
    expect(await page.evaluate((id) => App.find(id).textMode, a.id)).toBe('latex');
    await expect(page.locator('#inspector select[data-k="textFit"] option[value="envelope"]').first()).toBeDisabled();   // la distorsione: solo testo semplice
    await expect(mode(page).locator('button.on')).toHaveText('Formula');
    for (const s of ['[data-k="font.family"]', '[data-toggle="font.bold"]', '[data-k="font.lineHeight"]', '[data-k="wrap"]']) expect(await shown(page, s), s).toBe(false);
    for (const s of ['[data-k="font.size"]', '[data-seg-k="textAlign"]']) expect(await shown(page, s), s).toBe(true);
    await omni.cmd('z');
    expect(await page.evaluate((id) => App.find(id).textMode || 'simple', a.id)).toBe('simple');
    await expect(mode(page).locator('button.on')).toHaveText('Semplice');
  });

  test('25.2 Markdown: tiene font, dimensione, colore, interlinea e a capo; niente B/I/U, distorsione e Tipografia', async ({ omni, page }) => {
    const a = await omni.drawShape(120, 120, 160, 90);
    await page.evaluate((id) => { App.find(id).text = 'a^2 + b^2'; App.changed(); }, a.id);
    await omni.clickObj(a.id);
    await omni.openPane('text');
    await mode(page).locator('button[data-v="markdown"]').click();
    for (const s of ['[data-k="font.family"]', '[data-k="font.size"]', '[data-k="font.lineHeight"]', '[data-k="wrap"]']) expect(await shown(page, s), s).toBe(true);
    for (const s of ['[data-toggle="font.bold"]']) expect(await shown(page, s), s).toBe(false);
    await expect(page.locator('#inspector')).toHaveAttribute('data-text-mode', 'markdown');
    expect(await page.locator('#inspector [data-pane="typography"]').evaluateAll(ps => ps.every(p => getComputedStyle(p).display === 'none'))).toBe(true);
  });

  test('25.3 linea: anche la sua etichetta ha un tipo; lungo il percorso la scelta non c\'è', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await page.evaluate((id) => { App.find(id).text = 'x^2'; App.select([id]); App.changed(); }, link.id);
    await omni.openPane('text');
    await expect(mode(page)).toBeVisible();
    await mode(page).locator('button[data-v="latex"]').click();
    expect(await page.evaluate((id) => App.find(id).textMode, link.id)).toBe('latex');
    await page.evaluate((id) => { const l = App.find(id); l.textMode = 'simple'; l.labelMode = 'path'; App.changed(); App.select([id]); }, link.id);
    await expect(mode(page)).toBeHidden();   // lungo il percorso: niente scelta del tipo
  });

  test('25.4 i testi generati restano semplici: parte di uno Script, classe UML, forma Computed', async ({ omni, page }) => {
    const ids = await page.evaluate(async () => {
      await Profile.load();
      const gid = App.createDiagram('script', { x: 80, y: 80, source: ProfileLib.find('goal-model').source });
      const part = App.host(gid).objects.find(o => o.ptype === 'Goal').id;
      const pie = App.makeShape(400, 400, 160, 120); pie.shape = 'Computed'; pie.computed = { api: 1, preset: 'pie', props: {}, data: null }; App.addObject(pie);
      App.changed();
      return { gid, part, pie: pie.id };
    });
    expect(await page.evaluate((ids) => [App.textModeFixed(App.find(ids.part)), App.textModeFixed(App.find(ids.pie))], ids)).toEqual([true, true]);
    // anche se il file dicesse altro, il testo generato si disegna come semplice
    expect(await page.evaluate((id) => { const o = App.find(id); o.textMode = 'latex'; return App.textModeOf(o); }, ids.part)).toBe('simple');
    await page.evaluate((ids) => { App.enterFocus(ids.gid); App.select([ids.part]); }, ids);
    await omni.openPane('text');
    expect(await shown(page, '.seg[data-seg-k="textMode"]')).toBe(false);
    await page.evaluate((id) => { App.exitFocus(); App.select([id]); }, ids.pie);
    expect(await shown(page, '.seg[data-seg-k="textMode"]')).toBe(false);
  });
});
