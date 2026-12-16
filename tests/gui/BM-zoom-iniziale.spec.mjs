// Sezione 43 – Zoom iniziale nelle Impostazioni: adatta alla finestra (predefinito), pagina intera, 100%, ricorda
// l'ultimo zoom; vale per i documenti nuovi e per i file senza vista, resta fra le sessioni (2026-12-16).
import { test, expect } from './support/omni.mjs';

const zoom = (page) => page.evaluate(() => App.zoom);
const newDoc = async (page) => { await page.evaluate(() => App.newDocument()); await page.waitForTimeout(100); };

test.describe('43 Zoom iniziale', () => {
  test('43.1 le Impostazioni offrono le quattro scelte; la scelta resta dopo il riavvio e vale per i documenti nuovi', async ({ omni, page }) => {
    await page.evaluate(() => Settings.open());
    const sel = page.locator('#settings-zoom');
    await expect(sel.locator('option')).toHaveText(['Adatta alla finestra', 'Pagina intera', '100%', "Ricorda l'ultimo zoom"]);
    await expect(sel).toHaveValue('100'); // the tests start at 100%
    await sel.selectOption('page');
    await page.evaluate(() => Settings.close());
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc); await page.waitForTimeout(100);
    expect(await page.evaluate(() => StartZoom.mode)).toBe('page');
    const fit = await page.evaluate(() => { const sc = document.querySelector('#scroller'), c = App.canvas(); return Math.floor(Math.min((sc.clientWidth - 80) / c.width, (sc.clientHeight - 80) / c.height) * 100) / 100; });
    expect(await zoom(page)).toBeCloseTo(fit, 2);
    await page.evaluate(() => App.setZoom(2)); await newDoc(page);
    expect(await zoom(page)).toBeCloseTo(fit, 2);
  });

  test('43.2 senza scelta vale «Adatta alla finestra»: l\'area è larga quanto la finestra', async ({ omni, page }) => {
    await page.evaluate(() => localStorage.removeItem('segmento.startZoom'));
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc); await page.waitForTimeout(100);
    expect(await page.evaluate(() => StartZoom.mode)).toBe('width');
    const r = await page.evaluate(() => ({ paper: document.querySelector('#paper').getBoundingClientRect().width, sc: document.querySelector('#scroller').clientWidth }));
    expect(Math.abs(r.paper - (r.sc - 24))).toBeLessThan(3);
  });

  test('43.3 «Ricorda l\'ultimo zoom»: un documento nuovo e il riavvio riprendono lo zoom usato per ultimo', async ({ omni, page }) => {
    await page.evaluate(() => { StartZoom.mode = 'last'; App.setZoom(1.7); });
    await newDoc(page);
    expect(await zoom(page)).toBeCloseTo(1.7, 2);
    await page.evaluate(() => App.setZoom(0.6));
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc); await page.waitForTimeout(100);
    expect(await zoom(page)).toBeCloseTo(0.6, 2);
  });

  test('43.4 un file salvato con la sua vista la tiene; uno senza vista prende lo zoom iniziale', async ({ omni, page }) => {
    await page.evaluate(() => { StartZoom.mode = '100'; });
    const z = await page.evaluate(async () => {
      const d = Model.newDocument(); d.canvases[0].view = { zoom: 1.5, scrollX: 0, scrollY: 0 };
      await Documents.open(await OgClone.write(d), null, null, 'con-vista.oc'); const a = App.zoom;
      const e = Model.newDocument(); delete e.canvases[0].view;
      await Documents.open(await OgClone.write(e), null, null, 'senza-vista.oc'); await new Promise(r => setTimeout(r, 100));
      return [a, App.zoom];
    });
    expect(z).toEqual([1.5, 1]);
  });
});
