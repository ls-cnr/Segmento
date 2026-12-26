// 0. Interfaccia generale: avvio, rail, pannelli, barra superiore, zoom, comandi, funzioni dummy.
import { test, expect, MOD } from './support/omni.mjs';

test.describe('0 Interfaccia generale', () => {
  test.describe('0.1 Avvio', () => {
    test('0.1.1 stato iniziale: Seleziona attivo, nessun pannello, inspector vuoto', async ({ omni, page }) => {
      expect(await omni.tool(), 'strumento iniziale').toBe('select');
      await expect(omni.rail('select')).toHaveAttribute('aria-pressed', 'true');
      for (const p of ['layers', 'stencil', 'commands']) await expect(page.locator(`[data-rail-panel="${p}"]`)).toHaveAttribute('aria-pressed', 'false');
      await expect(page.locator('body')).toHaveClass(/no-sidebar/);
      await expect(omni.heading()).toContainText('Nessuna selezione');
      expect(await omni.count()).toBe(0);
    });
    test('0.1.2 didascalia area e pillola zoom visibili', async ({ page }) => {
      await expect(page.locator('#area-caption')).toContainText('Area 1');
      await expect(page.locator('#zoom-pop')).toHaveText('100%');
    });
    test('0.1.3 scheda documento "Senza titolo" attiva, annulla/ripeti disabilitati', async ({ page }) => {
      await expect(page.locator('.document-tab.active')).toContainText('Senza titolo');
      await expect(page.locator('#modern-undo')).toBeDisabled();
      await expect(page.locator('#modern-redo')).toBeDisabled();
    });
  });

  test.describe('0.2 Rail strumenti', () => {
    for (const [tool, key] of [['shape', 's'], ['line', 'c'], ['text', 't'], ['pen', 'e'], ['select', 'v']]) {
      test(`0.2.${tool} clic e scorciatoia "${key.toUpperCase()}" attivano ${tool}`, async ({ omni }) => {
        if (tool === 'select') await omni.useTool('shape');
        await omni.useTool(tool);
        expect(await omni.tool()).toBe(tool);
        await expect(omni.rail(tool)).toHaveAttribute('aria-pressed', 'true');
        await expect(omni.page.locator('[data-rail-tool][aria-pressed="true"]')).toHaveCount(1);
        await omni.useTool(tool === 'select' ? 'shape' : 'select');
        await omni.page.locator('#paper').hover();
        await omni.key(key);
        expect(await omni.tool(), `il tasto ${key} attiva ${tool}`).toBe(tool);
      });
    }
    test('0.2.6 lo strumento Forma mostra "Nuova forma" con stile iniziale e scorciatoie', async ({ omni, page }) => {
      await omni.useTool('shape');
      await expect(omni.heading()).toContainText('Nuova forma');
      await expect(page.locator('#command-hints .cb-lead')).toHaveText('Disegnando, premi:');   // i tasti sempre, con la frase iniziale (2026-12-19)
    });
    test('0.2.7 Esc da strumento di disegno torna a Seleziona', async ({ omni }) => {
      await omni.useTool('line'); await omni.key('Escape');
      expect(await omni.tool()).toBe('select');
    });
  });

  test.describe('0.3 Pannelli sinistri', () => {
    test('0.3.1 i pannelli sono mutuamente esclusivi', async ({ omni, page }) => {
      await omni.openPanel('layers');
      await expect(page.locator('#modern-panel-head strong')).toHaveText('Livelli');
      await page.locator('[data-rail-panel="stencil"]').click();
      await expect(page.locator('#modern-panel-head strong')).toHaveText('Stencil');
      await expect(page.locator('[data-rail-panel="layers"]')).toHaveAttribute('aria-pressed', 'false');
      await page.locator('[data-rail-panel="commands"]').click();
      await expect(page.locator('#modern-panel-head strong')).toHaveText('Comandi');
      await expect(page.locator('[data-rail-panel][aria-pressed="true"]')).toHaveCount(1);
    });
    test('0.3.2 secondo clic sullo stesso pannello lo chiude e allarga il canvas', async ({ omni, page }) => {
      const before = (await page.locator('#scroller').boundingBox()).width;
      await omni.openPanel('layers');
      const open = (await page.locator('#scroller').boundingBox()).width;
      expect(open).toBeLessThan(before);
      await page.locator('[data-rail-panel="layers"]').click();
      await expect(page.locator('body')).toHaveClass(/no-sidebar/);
      expect((await page.locator('#scroller').boundingBox()).width).toBeCloseTo(before, 0);
    });
    test('0.3.3 Livelli mostra Documento, Area 1, Livello 1 e gli oggetti creati', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50);
      await omni.addText(300, 100, 'Nota');
      await omni.openPanel('layers');
      const body = page.locator('#sb-body');
      await expect(body.locator('[data-entity="document"]')).toBeVisible();
      await expect(body).toContainText('Area 1');
      await expect(body).toContainText('Livello 1');
      await expect(body.locator('.obj-row')).toHaveCount(2);
      expect((await body.locator('.object-kind').allTextContents()).sort()).toEqual(['forma', 'testo']);
    });
    test('0.3.4 l\'inspector non cambia aprendo un pannello', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 80, 50);
      await expect(omni.heading()).toContainText('Forma');
      await omni.openPanel('stencil');
      await expect(omni.heading()).toContainText('Forma');
      expect(await omni.selection()).toEqual([s.id]);
    });
  });

  test.describe('0.4 Barra superiore e schede', () => {
    test('0.4.1 annulla/ripeti si abilitano con la cronologia', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50);
      await expect(page.locator('#modern-undo')).toBeEnabled();
      await page.locator('#modern-undo').click();
      expect(await omni.count()).toBe(0);
      await expect(page.locator('#modern-redo')).toBeEnabled();
      await page.locator('#modern-redo').click();
      expect(await omni.count()).toBe(1);
    });
    test('0.4.2 punto "modifiche non salvate" su Salva e sulla scheda', async ({ omni, page }) => {
      await expect(page.locator('#modern-save')).not.toHaveClass(/dirty/);
      await omni.drawShape(100, 100, 80, 50);
      await expect(page.locator('#modern-save')).toHaveClass(/dirty/);
      await expect(page.locator('.document-tab.active .tab-dirty')).toBeVisible();
    });
    test('0.4.3 nuova scheda: documento vuoto e indipendente, ritorno alla prima', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50);
      await page.locator('#new-document').click();
      await expect(page.locator('.document-tab')).toHaveCount(2);
      expect(await omni.count(), 'la nuova scheda è vuota').toBe(0);
      await omni.drawShape(50, 50, 40, 40); await omni.drawShape(150, 50, 40, 40);
      await page.locator('.document-tab').first().click();
      expect(await omni.count(), 'la prima scheda conserva i suoi oggetti').toBe(1);
      await page.locator('.document-tab').nth(1).click();
      expect(await omni.count()).toBe(2);
    });
    test('0.4.4 chiudere una scheda senza modifiche la rimuove', async ({ omni, page }) => {
      await page.locator('#new-document').click();
      await expect(page.locator('.document-tab')).toHaveCount(2);
      await page.locator('.document-tab.active [data-close-tab]').click();
      await expect(page.locator('.document-tab')).toHaveCount(1);
    });
    test('0.4.5 cronologia indipendente per scheda', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50);
      await page.locator('#new-document').click();
      await expect(page.locator('#modern-undo')).toBeDisabled();
    });
  });

  test.describe('0.5 Zoom', () => {
    test('0.5.1 pulsanti + e − cambiano lo zoom e la percentuale', async ({ omni, page }) => {
      await page.locator('#zoom-in').click();
      const z1 = await omni.zoom(); expect(z1).toBeGreaterThan(1);
      await expect(page.locator('#zoom-pop')).toHaveText(Math.round(z1 * 100) + '%');
      await page.locator('#zoom-out').click(); await page.locator('#zoom-out').click();
      expect(await omni.zoom()).toBeLessThan(1);
    });
    test('0.5.2 scorciatoie ⌘+ ⌘− ⌘0', async ({ omni, page }) => {
      await page.locator('#paper').hover();
      await omni.cmd('Equal'); expect(await omni.zoom()).toBeGreaterThan(1);
      await omni.cmd('0'); expect(await omni.zoom()).toBe(1);
      await omni.cmd('Minus'); expect(await omni.zoom()).toBeLessThan(1);
    });
    test('0.5.3 il pinch mantiene il disegno SVG durante il gesto e converge alla scala richiesta', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 120, 80);
      const state = await page.evaluate(async () => {
        const sc = document.querySelector('#scroller'), content = document.querySelector('#content'), node = content.firstChild;
        let changes = 0; // disegni chiesti: dalla fase F2 un disegno sostituisce solo i nodi cambiati, che qui possono essere nessuno
        const render = App.render; App.render = function (...a) { changes++; return render.apply(this, a); };
        const gesture = (type, scale) => {
          const e = new Event(type, { bubbles: true, cancelable: true });
          Object.defineProperty(e, 'scale', { value: scale }); sc.dispatchEvent(e);
        };
        gesture('gesturestart', 1);
        gesture('gesturechange', 1.8);
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
        const intermediate = App.zoom, stable = content.firstChild === node, liveChanges = changes;
        gesture('gestureend', 1.8);
        await new Promise(resolve => setTimeout(resolve, 300)); App.render = render;
        return { intermediate, stable, liveChanges, final: App.zoom, changes };
      });
      expect(state.intermediate).toBeGreaterThan(1); expect(state.intermediate).toBeLessThan(1.8);
      expect(state.stable).toBe(true); expect(state.liveChanges).toBe(0);
      expect(state.final).toBeCloseTo(1.8, 6); expect(state.changes).toBe(1);
      await expect(page.locator('#zoom-pop')).toHaveText('180%');
    });
    test('0.5.4 il menu dello zoom ha Adatta alla finestra, Adatta alla selezione e Righelli', async ({ omni, page }) => {
      await page.locator('#zoom-pop').click();
      const menu = page.locator('.popup-menu');
      await expect(menu.locator('.pm-label')).toHaveText(['25%', '50%', '75%', '100%', '125%', '150%', '200%', '300%', '400%', 'Adatta alla finestra', 'Adatta alla selezione', 'Righelli']);
      // il menu resta dentro la finestra
      const box = await menu.boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(880);
      await expect(menu.locator('.pm-item', { hasText: 'Righelli' }).locator('.pm-check')).toHaveText('');
      await menu.locator('.pm-item', { hasText: 'Righelli' }).click();
      await expect(page.locator('body')).not.toHaveClass(/no-rulers/);
      await expect(page.locator('#ruler-h, .ruler-h, canvas.ruler').first()).toBeVisible();
      await page.locator('#zoom-pop').click();
      await expect(page.locator('.popup-menu .pm-item', { hasText: 'Righelli' }).locator('.pm-check')).toHaveText('✓');
      await page.locator('.popup-menu .pm-item', { hasText: 'Righelli' }).click();
      await expect(page.locator('body')).toHaveClass(/no-rulers/);
    });
    test('0.5.5 Adatta alla finestra nel menu dello zoom', async ({ omni, page }) => {
      await page.locator('#zoom-in').click(); await page.locator('#zoom-in').click();
      await page.locator('#zoom-pop').click();
      await page.locator('.popup-menu .pm-item', { hasText: 'Adatta alla finestra' }).click();
      const fit = await omni.zoom();
      await page.evaluate(() => App.setZoom(3)); await page.evaluate(() => App.zoomFit());
      expect(await omni.zoom()).toBeCloseTo(fit, 5);
    });
    test('0.5.3 con lo zoom la creazione resta nelle coordinate del documento', async ({ omni, page }) => {
      await page.locator('#zoom-in').click();
      const s = await omni.drawShape(100, 100, 80, 40);
      expect(s.x).toBeCloseTo(100, -1); expect(s.w).toBeCloseTo(80, -1);
    });
  });

  test.describe('0.6 Pannello Comandi', () => {
    test('0.6.1 niente ricerca né comandi rapidi: solo l\'elenco', async ({ omni, page }) => {
      await omni.openPanel('commands');
      expect(await page.locator('.command-row').count()).toBeGreaterThan(10);
      await expect(page.locator('#sidebar input:visible, [data-panel-search], .command-quick')).toHaveCount(0);
    });
    test('0.6.2 "Tutto" seleziona tutti gli oggetti', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50); await omni.drawShape(300, 100, 80, 50);
      await omni.clickEmpty();
      await omni.openPanel('commands');
      await page.locator('.command-row', { hasText: /^.*Tutto/ }).first().click();
      expect((await omni.selection()).length).toBe(2);
    });
    test('0.6.3 comandi che richiedono selezione sono disabilitati senza selezione', async ({ omni, page }) => {
      await omni.openPanel('commands');
      const row = page.locator('.command-row', { hasText: 'Oggetti connessi' });
      await expect(row).toBeVisible();
      expect(await row.evaluate(r => r.disabled || r.classList.contains('disabled') || r.getAttribute('aria-disabled') === 'true')).toBe(true);
    });
    test('0.6.4 "Oggetti connessi" prende i vicini diretti e i connettori', async ({ omni, page }) => {
      const { a, b, c, link } = await omni.scene();
      await omni.clickObj(a.id);
      await omni.openPanel('commands');
      await page.locator('.command-row', { hasText: 'Oggetti connessi' }).click();
      expect((await omni.selection()).sort()).toEqual([a.id, b.id, link.id].sort());
      expect(await omni.selection()).not.toContain(c.id);
    });
  });

  test.describe('0.7 Pulizia dell\'interfaccia', () => {
    test('0.7.1 Impostazioni: un solo pulsante nella barra e la voce Segmento ▸ Impostazioni…, niente vecchie Preferenze', async ({ page }) => {
      await expect(page.locator('#modern-settings')).toHaveCount(1);
      expect(await page.evaluate(() => JSON.stringify(UI.parts.MENUS.map(m => m.items.map(i => i && i.label))))).not.toContain('Preferences');
      expect(await page.evaluate(() => UI.parts.MENUS[0].items.filter(i => i && i.label === 'menu.segmento.settings').length)).toBe(1);
      await page.locator('#modern-settings').click();
      await expect(page.locator('.settings-sheet')).toHaveCount(1);
      await expect(page.locator('.settings-sheet .modal-title')).toHaveText('Impostazioni');
    });
    test('0.7.2 nel browser niente semaforo disegnato: ci sono già i controlli della finestra', async ({ page }) => {
      await expect(page.locator('[data-window]')).toHaveCount(0);
      await expect(page.locator('.modern-traffic')).toBeHidden();
      // la prima scheda parte dal bordo sinistro della barra
      const tab = await page.locator('.document-tab').first().boundingBox();
      expect(tab.x).toBeLessThan(40);
    });
    test('0.7.3 nell\'app desktop resta solo lo spazio per il semaforo nativo', async ({ page }) => {
      await page.evaluate(() => document.body.classList.add('is-app', 'is-mac'));
      const t = page.locator('.modern-traffic');
      expect(await t.evaluate(e => [getComputedStyle(e).display, getComputedStyle(e).visibility, e.getBoundingClientRect().width])).toEqual(['block', 'hidden', 64]);
      await expect(t.locator('button')).toHaveCount(0);
    });
    test('0.7.4 Comandi: solo comandi implementati, niente "Altri comandi"', async ({ omni, page }) => {
      await omni.openPanel('commands');
      const cats = await page.locator('.command-category h3').allInnerTexts();
      expect(cats.map(c => c.replace(/^expand_more\s*/, '').trim())).toEqual(['FILE', 'MODIFICA', 'SELEZIONA']);
      const rows = await page.locator('.command-row span:not(.ms)').allInnerTexts();
      for (const gone of ['Impostazioni', 'Divider', 'Divisore', 'Importa SVG…', 'Esporta .graffle…', 'Diagramma', 'Pennello stile', 'Timbro', 'Magneti', 'Scala', 'Mano', 'Azioni', 'Guide', 'Outline', 'Stili e predefiniti', 'Antenati', 'Discendenti', 'Editor punti']) expect(rows).not.toContain(gone);
      expect(rows).toContain('Importa…'); // implementato il 2026-12-07 (62-importazione)
      expect(rows.slice(0, 2)).toEqual(['Crediti', 'Nuovo']);
      expect(rows).toContain('Esporta…');
      for (const gone of ['Scorciatoie da tastiera', 'Presentazione rapida']) expect(rows).not.toContain(gone);
      await expect(page.locator('#command-list')).not.toContainText('Altri comandi');
    });
    test('0.7.5 Comandi ▸ Crediti: icona, autore, agenti, GitHub e licenza', async ({ omni, page }) => {
      await omni.openPanel('commands');
      await page.locator('.command-row').first().click();
      const m = page.locator('.modal-back').last();
      await expect(m.locator('.modal-title')).toHaveText('Crediti');
      await expect(m).toContainText('Luca Sabatucci'); await expect(m).toContainText('Claude, ChatGPT');
      await expect(m).toContainText(await page.evaluate(() => APP_VERSION));
      await expect(m.locator('.credits-icon')).toHaveAttribute('src', 'assets/icon.png');
      expect(await m.locator('.credits-icon').evaluate(async i => { await i.decode(); return i.naturalWidth; })).toBe(256);
      await expect(m.locator('[data-credits-repo]')).toHaveAttribute('href', 'https://github.com/ls-cnr/Segmento');
      await expect(m.locator('a[href="LICENSE"]')).toContainText('GNU GPL v3.0');
      // nell'app il link si apre nel browser del sistema
      const url = await page.evaluate(() => { let u = null; const old = window.native; window.native = { openExternal: (x) => { u = x; } }; document.querySelector('[data-credits-repo]').click(); window.native = old; return u; });
      expect(url).toBe('https://github.com/ls-cnr/Segmento');
      await page.keyboard.press('Escape'); await expect(m).toHaveCount(0);
    });
    test('0.7.6 ogni pannello di sinistra si ritira dal pulsante in alto a destra e si riapre dalla barra; gli Stencil tengono la ricerca', async ({ omni, page }) => {
      const b = page.locator('[data-panel-collapse]');
      for (const p of ['layers', 'stencil', 'styles', 'commands']) {
        await omni.openPanel(p);
        await expect(b).toBeVisible();
        const [r, side] = [await b.boundingBox(), await page.locator('#sidebar').boundingBox()];
        expect(side.x + side.width - (r.x + r.width), p).toBeLessThan(20); expect(r.y - side.y, p).toBeLessThan(20);
        if (p === 'stencil') await expect(page.locator('#stencil-search')).toBeVisible();
        await b.click();
        await expect(page.locator('#sidebar')).toBeHidden();
        await expect(page.locator(`[data-rail-panel="${p}"]`)).toHaveAttribute('aria-pressed', 'false');
      }
      await expect(page.locator('#sb-search')).toBeHidden();
    });
  });

  test.describe('0.9 Primo piano e sfondo nella barra dei Comandi', () => {
    test('0.9.1 i pulsanti compaiono nella barra dei Comandi con una selezione; la barra a sinistra non cambia', async ({ omni, page }) => {
      const front = page.locator('[data-bar-cmd="arrange.bringToFront"]'), back = page.locator('[data-bar-cmd="arrange.sendToBack"]');
      const rail = () => page.locator('.rail-tools > button').evaluateAll(bs => bs.map(b => b.dataset.railTool || ('railModel' in b.dataset ? 'model' : 'object')));
      const before = await rail();
      await expect(front).toBeHidden(); await expect(back).toBeHidden();
      const a = await omni.drawShape(100, 100, 120, 80);
      await expect(front).toBeVisible(); await expect(back).toBeVisible();
      await expect(front).toHaveText('Davanti'); await expect(front).toHaveAttribute('title', 'Porta in primo piano');   // nel pannello «Porta» il nome breve
      await expect(back).toHaveText('Dietro'); await expect(back).toHaveAttribute('title', 'Porta sullo sfondo');
      expect(await rail()).toEqual(before);
      expect(before).toEqual(['select', 'shape', 'line', 'pen', 'multipart', 'text', 'object', 'model', 'computed']);
      await omni.clickEmpty();
      await expect(front).toBeHidden();
    });
    test('0.9.2 Primo piano e Sfondo cambiano l\'ordine degli oggetti, con annulla', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 120, 80), b = await omni.drawShape(200, 150, 120, 80);
      const ids = () => page.evaluate(() => App.activeLayer().objects.map(o => o.id));
      expect(await ids()).toEqual([a.id, b.id]);
      await omni.clickObj(a.id);
      await page.locator('[data-bar-cmd="arrange.bringToFront"]').click();
      expect(await ids()).toEqual([b.id, a.id]);
      await page.locator('[data-bar-cmd="arrange.sendToBack"]').click();
      expect(await ids()).toEqual([a.id, b.id]);
      await omni.cmd('z');
      expect(await ids()).toEqual([b.id, a.id]);
    });
    test('0.9.3 un oggetto bloccato ha i pulsanti disattivati', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 120, 80);
      await page.evaluate((id) => { App.find(id).locked = true; App.select([id]); App.changed(); }, a.id);
      await expect(page.locator('[data-bar-cmd="arrange.bringToFront"]')).toBeDisabled();
    });
  });

  test.describe('0.8 Esporta', () => {
    test('0.8.1 il pulsante Esporta apre la finestra di export', async ({ omni, page }) => {
      await omni.drawShape(100, 100, 80, 50);
      await page.locator('#tb-export').click();
      const dlg = page.locator('.modal-back').last();
      await expect(dlg).toBeVisible();
      await expect(dlg).toContainText(/PNG|PDF|SVG/);
      await omni.key('Escape');
    });
  });
});
