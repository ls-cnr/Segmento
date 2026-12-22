// Sezione 49 – «Salva in libreria» per le forme Computed; Impostazioni: righelli nei documenti nuovi, tasti delle
// intenzioni del trascinamento, scorciatoie di strumenti e comandi rimappabili (2026-12-16).
import { test, expect } from './support/omni.mjs';

const MODK = process.platform === 'darwin' ? 'Meta' : 'Control';
const sheet = (page) => page.locator('.settings-sheet');
async function openKeys(page) {
  await page.evaluate(() => Settings.open('keys'));
  await expect(sheet(page).locator('[data-settings-page="keys"]')).toBeVisible();
}

const keysTab = async (page, t) => { await sheet(page).locator(`[data-keys-tab="${t}"]`).click(); await expect(sheet(page).locator(`[data-keys-tab="${t}"]`)).toHaveAttribute('aria-selected', 'true'); };

test.describe('49 Libreria Computed e impostazioni della tastiera', () => {
  test('49.1 una forma Computed si salva in libreria: compare nell\'elenco di Computed con l\'anteprima, si inserisce com\'era, si toglie', async ({ omni, page }) => {
    const id = await page.evaluate(async () => {
      const s = Computed.create('pie'), o = Object.assign(App.makeShape(80, 80, s.w, s.h), Model.clone(s));
      App.addObject(o); o.computed.props.inner = 0.5; App.select([o.id]); App.changed(); await Computed.settle(); return o.id;
    });
    expect((await omni.barState('computed.saveToLibrary')).offered).toBe(true);
    await page.evaluate(() => Commands.run('computed.saveToLibrary', { name: 'Ciambella mia' }));
    await page.evaluate(() => { App.selection = []; App.changed(); });
    await omni.useTool('computed');
    const item = page.locator('#chooser-flyout [data-choose-item^="user:"]');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText('Ciambella mia');
    await expect(item.locator('[data-picture] svg')).toHaveCount(1, { timeout: 10_000 });
    await expect(item.locator('.cf-script')).toHaveCount(1);
    await item.click();
    await omni.clickAt(400, 420);
    const r = await page.evaluate(async (old) => { await Computed.settle(); const o = App.selectedObjects()[0]; return { other: o.id !== old, inner: o.computed.props.inner, preset: o.computed.preset }; }, id);
    expect(r).toEqual({ other: true, inner: 0.5, preset: 'pie' });
    // salvata di nuovo con lo stesso nome: sostituisce, non duplica; resta riaprendo l'app
    await page.evaluate((id) => { App.select([id]); Commands.run('computed.saveToLibrary', { name: 'Ciambella mia' }); App.dirty = false; Documents.closeAll?.(); }, id);
    await page.evaluate(() => { window.onbeforeunload = null; });
    page.removeAllListeners('dialog'); page.on('dialog', d => d.accept().catch(() => {}));
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready);
    expect(await page.evaluate(() => ComputedLib.list().map(e => e.name))).toEqual(['Ciambella mia']);
    // «Rimuovi» nella barra, con la scelta della libreria
    await page.evaluate(() => { localStorage.setItem('segmento.computed.choice', ComputedLib.list()[0].id); App.setTool('computed'); window.CommandBar?.render(); });
    await page.locator('[data-choose-act="remove-script"]').click();
    expect(await page.evaluate(() => ComputedLib.list().length)).toBe(0);
  });

  test('49.2 Impostazioni ▸ Generale: «Righelli nei documenti nuovi» vale per i documenti nuovi e resta fra le sessioni', async ({ omni, page }) => {
    await page.evaluate(() => Settings.open('general'));
    const box = sheet(page).locator('#settings-rulers');
    await expect(box).not.toBeChecked();
    await box.check();
    await page.evaluate(() => Settings.close());
    await page.evaluate(() => Documents.newTab());
    expect(await page.evaluate(() => [App.showRulers, document.body.classList.contains('no-rulers')])).toEqual([true, false]);
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
    expect(await page.evaluate(() => App.showRulers)).toBe(true);
    await page.evaluate(() => ViewPrefs.rulers(false));
    await page.evaluate(() => Documents.newTab());
    expect(await page.evaluate(() => App.showRulers)).toBe(false);
  });

  test('49.3 comandi in schede per concetto: tutti e una volta sola, senza scorrimento, stessa altezza; la ricerca guarda in tutte; niente tasti del trascinamento', async ({ omni, page }) => {
    // una scelta fatta quando i tasti del trascinamento si potevano cambiare non vale più
    await page.evaluate(() => localStorage.setItem('segmento.modKeys', JSON.stringify({ constrain: 'shift+primary' })));
    expect(await page.evaluate(() => [Interact.intents({ shiftKey: true }).constrain, Keymap.modLabel('constrain')])).toEqual([true, '⇧']);
    await openKeys(page);
    await expect(sheet(page).locator('[data-key-mod]')).toHaveCount(0);
    const tabs = sheet(page).locator('[data-keys-tab]');
    await expect(tabs).toHaveText(['Strumenti', 'File', 'Modifica', 'Formato', 'Disponi', 'Vista', 'Pannelli']);
    const seen = [], heights = new Set();
    for (const t of ['tools', 'file', 'edit', 'format', 'arrange', 'view', 'panels']) {
      await keysTab(page, t);
      const r = await sheet(page).locator('.keys-list').evaluate(l => ({ ids: [...l.querySelectorAll('[data-key-row]')].map(x => x.dataset.keyRow), scroll: l.scrollHeight > l.clientHeight, page: (p => p.scrollHeight > p.clientHeight + 1)(l.closest('.settings-page')), h: l.closest('.settings-sheet').offsetHeight }));
      expect(r.ids.length, t).toBeGreaterThan(0); expect([r.scroll, r.page], t).toEqual([false, false]);
      seen.push(...r.ids); heights.add(r.h);
    }
    expect(heights.size).toBe(1);
    const all = await page.evaluate(() => [...TOOLS_LIST.filter(t => t.key).map(t => 'tool:' + t.id), 'tool:guides', ...UI.ALL_SHORTCUTS.map(i => 'menu:' + i.label)]);
    expect([...seen].sort()).toEqual([...all].sort());
    const q = sheet(page).locator('[data-keys-search]'); await q.pressSequentially('righelli');
    await expect(sheet(page).locator('[data-key-row]')).toHaveCount(1); await expect(q).toBeFocused();
    await expect(sheet(page).locator('[data-key-row="menu:menu.view.rulers"]')).toBeVisible();
    await q.fill('zzz'); await expect(sheet(page).locator('.keys-empty')).toBeVisible();
    await keysTab(page, 'file'); await expect(q).toHaveValue('');
  });

  test('49.4 una scorciatoia di un comando si cambia premendo i nuovi tasti; chi l\'aveva la perde; Ripristina la riporta', async ({ omni, page }) => {
    await openKeys(page); await keysTab(page, 'view');
    const btn = sheet(page).locator('[data-key-id="menu:menu.view.rulers"]');
    await btn.click();
    await expect(btn).toHaveText('Premi i tasti…');
    await page.keyboard.press(`${MODK}+Shift+Y`);
    expect(await page.evaluate(() => Keymap.combo('menu:menu.view.rulers'))).toBe('cmd+shift+y');
    await page.evaluate(() => Settings.close());
    const before = await page.evaluate(() => App.showRulers);
    await page.keyboard.press(`${MODK}+Shift+Y`);
    expect(await page.evaluate(() => App.showRulers)).toBe(!before);
    // ⌘R non è più dei righelli
    expect(await page.evaluate(() => UI.ALL_SHORTCUTS.some(i => i.label === 'menu.view.rulers' && UI.normalize(UI.shortcutOf(i)) === 'cmd+r'))).toBe(false);
    // una scorciatoia già usata passa al nuovo comando
    await openKeys(page); await keysTab(page, 'view');
    const grid = await page.evaluate(() => UI.ALL_SHORTCUTS.find(i => i.label !== 'menu.view.rulers' && /^cmd\+[a-z]$/.test(i.sc)).label);
    const other = await page.evaluate((l) => UI.ALL_SHORTCUTS.find(i => i.label === l).sc, grid);
    await sheet(page).locator('[data-key-id="menu:menu.view.rulers"]').click();
    await page.keyboard.press(`${MODK}+${other.split('+').pop().toUpperCase()}`);
    await expect(sheet(page).locator('[data-key-note]')).toContainText('Tolto da');
    expect(await page.evaluate((l) => Keymap.combo('menu:' + l), grid)).toBe('');
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready);
    expect(await page.evaluate(() => Keymap.combo('menu:menu.view.rulers'))).toBe(await page.evaluate((o) => o, other));
    // ↺ e «Ripristina tutti»
    await openKeys(page); await keysTab(page, 'view');
    await sheet(page).locator('[data-key-reset="menu:menu.view.rulers"]').click();
    expect(await page.evaluate(() => Keymap.combo('menu:menu.view.rulers'))).toBe('cmd+r');
    page.removeAllListeners('dialog'); page.once('dialog', d => d.accept());
    await sheet(page).locator('[data-keys-reset-all]').click();
    expect(await page.evaluate((l) => Keymap.combo('menu:' + l), grid)).toBe(other);
  });

  test('49.5 il tasto di uno strumento si cambia (una lettera, senza modificatori); vale subito e nell\'elenco delle scorciatoie', async ({ omni, page }) => {
    await openKeys(page);
    const btn = sheet(page).locator('[data-key-id="tool:shape"]');
    await btn.click();
    await page.keyboard.press(`${MODK}+K`);   // con un modificatore: non vale per uno strumento
    await expect(btn).toHaveText('Premi i tasti…');
    await page.keyboard.press('k');
    await expect(btn).toHaveText('K');
    await page.evaluate(() => Settings.close());
    await page.keyboard.press('k');
    expect(await page.evaluate(() => App.tool)).toBe('shape');
    await page.keyboard.press('v');
    await page.keyboard.press('s');   // il vecchio tasto non vale più
    expect(await page.evaluate(() => App.tool)).toBe('select');
  });
});
