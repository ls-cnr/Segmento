// Sezione 64 – Windows e Linux (2026-12-22): nomi dei tasti, app senza barra dei menu nativa, latest.json.
// Il sistema è simulato: navigator.platform dice Win32 e window.__TAURI__ è un ponte finto.
import { readFileSync } from 'node:fs';
import { test as base, expect } from './support/omni.mjs';

const asWindows = (page, app) => page.addInitScript((app) => {
  Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
  if (!app) return;
  window.__calls = [];
  const invoke = async (cmd, args) => { window.__calls.push([cmd, args]); return { recent_list: ['uno.oc', 'due.oc'], update_target: 'windows-x86_64' }[cmd] ?? null; };
  const win = { listen: async () => () => {}, startDragging() {}, toggleMaximize() {}, minimize() {} };
  window.__TAURI__ = { core: { invoke }, webviewWindow: { getCurrentWebviewWindow: () => win } };
}, app);
const reload = async (page) => { await page.evaluate(() => { App.dirty = false; }); await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready); };

base.describe('64 Windows e Linux', () => {
  base('64.1 sul Mac i segni dei tasti restano; altrove diventano Ctrl, Alt e Shift', async ({ page }) => {
    const mac = await page.evaluate(() => [I18n.keys('⇧⌘Z'), Keymap.modLabel('special')]);
    expect(mac).toEqual(['⇧⌘Z', '⇧⌥']);
    await asWindows(page, false); await reload(page);
    const win = await page.evaluate(() => ['⇧⌘Z', '⌥⇧⌘C', '(⌘,)', '⌃⌥← e', '⌥+trascinamento', '⌥-drag', '⇧ ×10', '⌘-', '⌫ elimina', '⇧⌥', '⌘1)'].map(I18n.keys));
    expect(win).toEqual(['Ctrl+Shift+Z', 'Ctrl+Alt+Shift+C', '(Ctrl+,)', 'Ctrl+Alt+← e', 'Alt+trascinamento', 'Alt-drag', 'Shift ×10', 'Ctrl+-', 'Backspace elimina', 'Alt+Shift', 'Ctrl+1)']);
  });

  base('64.2 fuori dal Mac nessun segno del Mac nella finestra, nei Comandi, nella barra e nelle Impostazioni', async ({ page }) => {
    await asWindows(page, false); await reload(page);
    const seen = await page.evaluate(async () => {
      const wait = () => new Promise(r => setTimeout(r, 250)), bad = new Set();
      const scan = () => { for (const e of document.body.querySelectorAll('*')) for (const t of [e.title, ...[...e.childNodes].filter(n => n.nodeType === 3 && !/SCRIPT|STYLE/.test(e.tagName)).map(n => n.data)]) if (/[⌘⌥⇧⌃⌫⎋]/.test(t || '')) bad.add(t.trim().slice(0, 80)); };
      const o = App.makeShape(80, 80, 120, 80); App.addObject(o); App.select([o.id]); App.changed();
      ModernUI.panel('commands'); await wait(); scan();
      Settings.open('keys'); await wait(); scan(); Settings.close();
      return [...bad];
    });
    expect(seen).toEqual([]);
    await expect(page.locator('.command-row', { hasText: 'Salva' }).first().locator('kbd')).toHaveText('Ctrl+S');
  });

  base('64.3 app per Windows: niente menu nativo, scorciatoie nella pagina anche da un campo di testo', async ({ page }) => {
    await asWindows(page, true); await reload(page);
    expect(await page.evaluate(() => [native.platform, native.menuBar, document.body.classList.contains('is-mac'), document.querySelector('.modern-traffic').getBoundingClientRect().width])).toEqual(['windows', false, false, 0]);
    await page.evaluate(() => { App.addObject(App.makeShape(80, 80, 120, 80)); App.select([]); App.changed(); });
    await page.keyboard.press('Control+a');
    expect(await page.evaluate(() => App.selection.length)).toBe(1);
    expect(await page.evaluate(() => window.__calls.some(c => c[0] === 'set_menu'))).toBe(false);
    await page.evaluate(() => { const i = document.createElement('input'); i.id = 'prova'; document.body.appendChild(i); i.focus(); });
    await page.keyboard.press('Control+s');
    await expect.poll(() => page.evaluate(() => window.__calls.some(c => c[0] === 'save_document'))).toBe(true);
  });

  base('64.4 app per Windows: «Apri recente» e «Salva col nome» nei Comandi', async ({ page }) => {
    await asWindows(page, true); await reload(page);
    await page.evaluate(() => ModernUI.panel('commands'));
    const label = await page.evaluate(() => [I18n.t('menu.file.openRecent'), I18n.t('menu.file.saveAs')]);
    await expect(page.locator('.command-row', { hasText: label[1] })).toBeVisible();
    await page.locator('.command-row', { hasText: label[0] }).click();
    await page.locator('.popup-menu').getByText('due.oc').click();
    expect(await page.evaluate(() => window.__calls.find(c => c[0] === 'open_recent')[1])).toEqual({ index: 1 });
  });

  base('64.6 una scorciatoia senza la posizione del tasto (tastiera su schermo, desktop remoto) si riconosce dal carattere', async ({ page }) => {
    const n = await page.evaluate(() => {
      App.addObject(App.makeShape(80, 80, 120, 80)); App.select([]); App.changed();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: '', ctrlKey: true, bubbles: true, cancelable: true }));
      return App.selection.length;
    });
    expect(n).toBe(1);
  });

  base('64.5 pacchetti: icona per Windows, macOS 12, obiettivi degli aggiornamenti', async () => {
    const file = (p) => readFileSync(new URL('../../' + p, import.meta.url));
    const conf = JSON.parse(file('src-tauri/tauri.conf.json'));
    expect(conf.bundle.icon).toContain('icons/icon.ico');
    expect([...file('src-tauri/icons/icon.ico').subarray(0, 4)]).toEqual([0, 0, 1, 0]);
    expect(conf.bundle.macOS.minimumSystemVersion).toBe('12.0');
    for (const t of ['darwin-aarch64', 'darwin-x86_64', 'windows-x86_64', 'linux-x86_64']) expect(String(file('scripts/latest-json.mjs'))).toContain(`'${t}'`);
  });
});
