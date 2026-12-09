// 9. Localizzazione: tabelle js/locales (en, it) con le stesse chiavi, Impostazioni ▸ Generale ▸ Lingua,
// cambio immediato senza riavvio, inglese al primo avvio, nomi dei nuovi oggetti e degli stencil nella lingua scelta.
import { test, expect, MOD } from './support/omni.mjs';

const ready = (page) => page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
/** Riavvia la pagina come al primo avvio: nessuna lingua scelta. */
async function firstRun(page) {
  await page.evaluate(() => localStorage.removeItem('segmento.lang'));
  await page.reload(); await ready(page);
}
async function openSettings(page) {
  await page.locator('#modern-settings').click();
  await expect(page.locator('.settings-sheet')).toBeVisible();
}
async function chooseLanguage(page, lang) {
  await openSettings(page);
  await page.locator('#settings-lang').selectOption(lang);
  await page.locator('[data-settings-close]').click();
  await expect(page.locator('.settings-sheet')).toHaveCount(0);
}
// parole che in un'interfaccia inglese non devono comparire
const ITALIAN = /\b(della|delle|dello|degli|nella|nessun[ao]?|livell[oi]|riempimento|annulla|seleziona|forma|forme|testo|ombra|colore|sfondo|griglia|righelli|aggiungi|elimina|chiudi|salva|apri|nuov[oa]|dimensioni|oggett[oi]|collegament[oi]|impostazioni|lingua|scheda|predefinit[oi])\b/i;

test.describe('9 Localizzazione', () => {
  test('9.1 al primo avvio l\'interfaccia è in inglese', async ({ page }) => {
    await firstRun(page);
    expect(await page.evaluate(() => I18n.lang)).toBe('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.document-tab.active')).toContainText('Untitled');
    await expect(page.locator('#ins-heading')).toContainText('No Selection');
    await expect(page.locator('#tb-export')).toContainText('Export');
    // i nomi dati ai nuovi oggetti sono inglesi
    expect(await page.evaluate(() => [App.doc.title, App.canvas().name, App.canvas().layers[0].name])).toEqual(['Untitled', 'Area 1', 'Layer 1']);
  });

  test('9.2 Impostazioni si apre dal pulsante e con ⌘, e mostra la scheda Generale con la lingua corrente', async ({ page }) => {
    await openSettings(page);
    await expect(page.locator('[data-settings-tab="general"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-settings-tab="general"]')).toContainText('Generale');
    await expect(page.locator('#settings-lang')).toHaveValue('it');
    await expect(page.locator('#settings-lang option')).toHaveText(['English', 'Italiano']);
    await page.keyboard.press('Escape');
    await expect(page.locator('.settings-sheet')).toHaveCount(0);
    await page.locator('#paper').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press(`${MOD}+Comma`);
    await expect(page.locator('.settings-sheet')).toBeVisible();
    await expect(page.locator('.settings-sheet .modal-title')).toHaveText('Impostazioni');
  });

  test('9.3 il cambio di lingua è immediato, senza riavvio, e si può tornare indietro', async ({ omni, page }) => {
    await omni.drawShape(100, 100, 120, 80);
    await omni.openPanel('layers');
    await chooseLanguage(page, 'en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#modern-panel-head strong')).toHaveText('Layers');
    await expect(page.locator('.document-tab.active')).toContainText('Untitled');
    await expect(page.locator('#ins-heading')).toContainText('Rectangle');
    await expect(page.locator('#modern-settings')).toHaveAttribute('title', /Settings/);
    // il documento esistente non cambia nome: è stato creato in italiano
    await expect(page.locator('#sb-body .layer-row .row-name').first()).toHaveText('Livello 1');
    await chooseLanguage(page, 'it');
    await expect(page.locator('#modern-panel-head strong')).toHaveText('Livelli');
    await expect(page.locator('#ins-heading')).toContainText('Rettangolo');
  });

  test('9.4 la lingua scelta resta dopo il riavvio', async ({ page }) => {
    await chooseLanguage(page, 'en');
    expect(await page.evaluate(() => localStorage.getItem('segmento.lang'))).toBe('en');
    await page.reload(); await ready(page);
    expect(await page.evaluate(() => I18n.lang)).toBe('en');
    await expect(page.locator('#ins-heading')).toContainText('No Selection');
  });

  test('9.5 le tabelle inglese e italiana hanno le stesse chiavi, nessun testo vuoto e gli stessi segnaposto', async ({ page }) => {
    const r = await page.evaluate(() => {
      const { en, it } = I18n.tables, ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
      return {
        onlyEn: Object.keys(en).filter(k => !(k in it)), onlyIt: Object.keys(it).filter(k => !(k in en)),
        empty: Object.keys(en).filter(k => !String(en[k]).trim() || !String(it[k] ?? 'x').trim()),
        params: Object.keys(en).filter(k => k in it && ph(en[k]) !== ph(it[k])),
        count: Object.keys(en).length,
      };
    });
    expect(r.onlyEn, 'chiavi solo in inglese').toEqual([]);
    expect(r.onlyIt, 'chiavi solo in italiano').toEqual([]);
    expect(r.empty, 'testi vuoti').toEqual([]);
    expect(r.params, 'segnaposto diversi').toEqual([]);
    expect(r.count).toBeGreaterThan(1000);
  });

  test('9.6 nessuna chiave mancante usando pannelli, inspector, esportazione e impostazioni nelle due lingue', async ({ omni, page }) => {
    await page.addInitScript(() => { window.__SEGMENTO_I18N_MISSING__ = new Set(); });
    await page.reload(); await ready(page);
    for (const lang of ['it', 'en']) {
      await chooseLanguage(page, lang);
      for (const p of ['layers', 'stencil', 'commands', 'layers']) await omni.openPanel(p);
      const s = await omni.drawShape(80 + (lang === 'en' ? 300 : 0), 80, 120, 70);
      await omni.useTool('line');
      await omni.drag(100, 300, 260, 360);
      await omni.useTool('select');
      await page.locator('#tb-export').click();
      await expect(page.locator('.export-sheet')).toBeVisible();
      await page.keyboard.press('Escape');
      expect(s).toBeTruthy();
    }
    expect(await page.evaluate(() => [...window.__SEGMENTO_I18N_MISSING__])).toEqual([]);
  });

  test('9.7 in inglese non resta testo italiano in vista, nei titoli o nelle etichette accessibili', async ({ omni, page }) => {
    await firstRun(page); // un documento nato in inglese: i nomi di area e livello sono inglesi
    const scan = () => page.evaluate((src) => {
      const re = new RegExp(src, 'i'), out = new Set();
      const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('#paper, #legacy-toolbar, .toolbar-legacy, #menubar, .style-well, #style-tray, svg')) continue;
        if (!visible(el)) continue;
        for (const v of [el.childElementCount ? '' : el.textContent, el.getAttribute('title'), el.getAttribute('aria-label'), el.getAttribute('placeholder')]) if (v && re.test(v)) out.add(v.trim().slice(0, 80));
      }
      return [...out];
    }, ITALIAN.source);
    await omni.drawShape(100, 100, 120, 80);
    for (const p of ['layers', 'stencil', 'commands']) { await omni.openPanel(p); expect(await scan(), `pannello ${p}`).toEqual([]); }
    await page.locator('#tb-export').click();
    expect(await scan(), 'esportazione').toEqual([]);
    await page.keyboard.press('Escape');
    await openSettings(page);
    expect(await scan(), 'impostazioni').toEqual([]);
  });

  test('9.8 i nuovi oggetti prendono il nome nella lingua scelta; gli stencil inseriscono testi tradotti', async ({ omni, page }) => {
    await chooseLanguage(page, 'en');
    await omni.openPanel('layers');
    await page.locator('[data-layer-action="layer"]').click();
    await page.locator('[data-layer-action="area"]').click();
    expect(await page.evaluate(() => [App.doc.canvases.at(-1).name, App.doc.canvases[0].layers.map(l => l.name)])).toEqual(['Area 2', ['Layer 2', 'Livello 1']]);
    await omni.openPanel('stencil');
    const tile = page.locator('#stencil-browser .stencil-tile[data-name="Process"]');
    await expect(tile).toContainText('Process');
    await tile.dblclick();
    expect((await omni.last()).text).toBe('Process');
    await chooseLanguage(page, 'it');
    await expect(tile).toContainText('Processo');
    await tile.dblclick();
    expect((await omni.last()).text).toBe('Processo');
    await omni.openPanel('layers');
    await page.locator('[data-layer-action="layer"]').click();
    expect(await page.evaluate(() => App.canvas().layers.map(l => l.name))).toContain('Livello 2');
  });
});
