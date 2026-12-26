// Sezione 68 – F3, strumenti e menu in un registro (docs/ANALISI_DUE_PRODOTTI.md §8, 2026-12-26):
// js/tools/*.js (Tools), js/menus.js (Menus), js/menu-layout.js.
import { test, expect } from './support/omni.mjs';

test.describe('68 Strumenti e menu (F3)', () => {
  test('68.1 uno strumento nuovo, definito da fuori: pulsante nella barra, tasto, stile, clic, suggerimenti, stato e Annulla', async ({ omni, page }) => {
    await page.evaluate(() => Tools.define('muro', {
      name: 'Muro', key: 'q', order: 50, rail: { order: 25, icon: 'shapes' }, style: 'line', writes: true, deselects: true, state: { wall: null },
      inspector: { opens: ['path'] },
      hints: () => [{ key: 'Esc', text: 'Finisce il muro', id: 'muro-fine' }],
      down(p, e, I, K) {
        const q = K.snapPt(p); if (!App.wall) { App.wall = q; return; }
        App.edit('Muro', () => { App.addObject(App.makeLine(App.wall, q)); }); App.wall = null; App.toolDone();
      },
      onKey(e) { if (e.key !== 'Escape' || !App.wall) return false; App.wall = null; return true; },
    }));
    const ids = await page.locator('.rail-tools [data-rail-tool]').evaluateAll(l => l.map(b => b.dataset.railTool));
    expect(ids.slice(0, 4)).toEqual(['select', 'shape', 'muro', 'line']);
    const button = page.locator('[data-rail-tool="muro"]');
    await expect(button).toContainText('Muro'); await button.click(); await expect(button).toHaveClass(/active/);
    await expect(page.locator('#command-hints [data-hint="muro-fine"]')).toContainText('Finisce il muro');
    await omni.clickAt(200, 200); expect(await page.evaluate(() => !!App.wall)).toBe(true);
    await page.keyboard.press('Escape'); expect(await page.evaluate(() => [App.wall, App.tool])).toEqual([null, 'muro']);
    await omni.clickAt(200, 200); await omni.clickAt(400, 200);
    expect(await omni.count('line')).toBe(1); expect(await omni.tool()).toBe('select'); expect(await page.evaluate(() => App.stepName())).toBe('Muro');
    await omni.cmd('z'); expect(await omni.count('line')).toBe(0);
    await page.keyboard.press('q'); expect(await omni.tool()).toBe('muro');
    await omni.clickAt(100, 100); await page.keyboard.press('v'); // cambiando strumento lo stato si azzera
    expect(await page.evaluate(() => [App.tool, App.wall])).toEqual(['select', null]);
  });

  test('68.2 il doppio clic sul pulsante di uno strumento nuovo lo tiene selezionato; le Impostazioni ne elencano il tasto', async ({ omni, page }) => {
    await page.evaluate(() => Tools.define('porta', { name: 'Porta', key: 'q', rail: { order: 26, icon: 'shapes' }, down(p) { App.edit(() => App.addObject(App.makeShape(p.x, p.y, 20, 20))); App.toolDone(); } }));
    await page.locator('[data-rail-tool="porta"]').dblclick();
    await omni.clickAt(150, 150); await omni.clickAt(250, 150);
    expect(await omni.count('all')).toBe(2); expect(await omni.tool()).toBe('porta');
    await page.evaluate(() => Settings.open());
    expect(await page.evaluate(() => TOOLS_LIST.some(t => t.id === 'porta' && t.name === 'Porta' && t.key === 'q'))).toBe(true);
  });

  test('68.3 nessun file fuori da js/tools confronta il nome di uno strumento; app.js, ui.js e modern.js non ne elencano', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const files = [...document.querySelectorAll('script[src^="js/"]')].map(s => s.getAttribute('src')).filter(f => !/vendor|locales|js\/tools\//.test(f));
      const names = Tools.list().map(t => t.id).join('|'), bad = [];
      for (const f of files) {
        const t = await (await fetch(f)).text();
        for (const m of t.matchAll(new RegExp(`\\b[tT]ool ?[!=]==? ?'(?:${names})'|\\bsetTool\\('(?:${names})'|\\.tool ?= ?'(?:${names})'`, 'g'))) bad.push(f + ': ' + m[0]);
      }
      return { bad, tools: Tools.list().length };
    });
    expect(r.tools).toBe(17);
    expect(r.bad).toEqual([]);
  });

  test('68.4 i menu si compongono da id: ogni id della disposizione esiste, ogni voce fornita è in un menu', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const t = await (await fetch('js/menu-layout.js')).text(), ids = [...t.slice(t.indexOf('Menus.layout')).matchAll(/'([a-z]+\.\w+)'(?!:)/g)].map(m => m[1]).filter(id => !id.startsWith('menu.'));
      const shown = []; const walk = (l) => l.forEach(it => { if (Array.isArray(it?.sub) && !it.menuId && !/shape$/.test(it.label)) walk(it.sub); else if (it !== '-' && !it.header) shown.push(it.menuId || it.label.replace(/^menu\./, '')); });
      UI.parts.MENUS.forEach(m => walk(m.items));
      return { missing: ids.filter(id => !shown.includes(id)), extra: shown.filter(id => !ids.includes(id)), twice: ids.filter((id, i) => ids.indexOf(id) !== i), n: ids.length };
    });
    expect(r.n).toBeGreaterThan(80); expect([r.missing, r.extra, r.twice]).toEqual([[], [], []]);
  });

  test('68.5 una voce nuova entra in un menu con il suo id, con la scorciatoia, e se ne può togliere una', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const labels = () => UI.parts.MENUS.find(m => m.id === 'edit').items.map(i => i === '-' ? '-' : i.label), before = labels();
      Menus.insert('edit', ['mappa.stanze'], { after: 'edit.duplicate' }); const unknown = labels().join() === before.join();
      window.__run = 0; Menus.provide([{ menuId: 'mappa.stanze', label: 'Unisci stanze', sc: 'cmd+alt+j', action: () => { window.__run++; } }]);
      const after = labels(); Menus.remove('edit.delete');
      let error = ''; try { Menus.insert('boh', ['x']); } catch (e) { error = e.message; }
      return { unknown, after: after.slice(after.indexOf('menu.edit.duplicate'), after.indexOf('menu.edit.duplicate') + 3), gone: !labels().includes('menu.edit.delete'), command: Commands.has('edit.delete'), error };
    });
    expect(r).toEqual({ unknown: true, after: ['menu.edit.duplicate', 'Unisci stanze', 'menu.edit.delete'], gone: true, command: true, error: 'Menus.insert: unknown menu boh' });
    await omni.clickEmpty(); await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Alt+j' : 'Control+Alt+j');
    expect(await page.evaluate(() => window.__run)).toBe(1);
  });

  test('68.6 polilinea, multipart, pennello e timbro: lo stato di ognuno si azzera cambiando strumento', async ({ omni, page }) => {
    const o = await omni.drawShape(200, 200, 80, 50);
    for (const [tool, field] of [['brush', 'brushStyle'], ['stamp', 'stampObj'], ['multipart', 'mpPick']]) {
      await page.evaluate((t) => App.setTool(t), tool); await omni.clickObj(o.id);
      expect(await page.evaluate((f) => !!App[f], field), tool).toBe(true);
      await page.evaluate(() => App.setTool('select')); expect(await page.evaluate((f) => App[f], field), tool).toBe(null);
    }
    await page.evaluate(() => App.setTool('pen')); await omni.clickAt(400, 300); await omni.clickAt(460, 340);
    await page.keyboard.press('v'); // la polilinea iniziata si conclude aperta, come prima
    expect(await page.evaluate(() => App.pen)).toBe(null); expect(await omni.count('line')).toBe(1);
  });

  test('68.7 pennello: il primo clic prende lo stile, il secondo lo applica con un passo; sullo stesso stile nessun passo', async ({ omni, page }) => {
    const a = await omni.drawShape(150, 150, 80, 50), b = await omni.drawShape(350, 150, 80, 50);
    await page.evaluate((id) => App.edit(() => { App.find(id).fill = { type: 'solid', color: '#ff8800' }; }), a.id);
    await page.evaluate(() => App.setTool('brush', true)); const n = (await omni.history()).undo;
    await omni.clickObj(a.id); await omni.clickObj(b.id);
    expect((await omni.obj(b.id)).fill.color).toBe('#ff8800'); expect((await omni.history()).undo).toBe(n + 1);
    await page.waitForTimeout(500); await omni.clickObj(b.id); expect((await omni.history()).undo).toBe(n + 1);
  });
});
