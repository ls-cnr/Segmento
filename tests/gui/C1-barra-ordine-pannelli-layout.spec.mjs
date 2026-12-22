// 58 Barra dei Comandi: ordine di priorità per tipo di selezione, minipannelli Ordine nel livello e Stile, operazioni dei
// layout e del Computed come minipannello col nome dell'oggetto, larghezze fisse, nomi su una riga, inspector accanto al
// disegno nelle finestre strette (2026-12-19).
import { test, expect } from './support/omni.mjs';

const state = (page) => page.evaluate(() => { CommandBar.render(); return CommandBar.state; });

test.describe('58 Barra dei Comandi: priorità e minipannelli dei layout', () => {
  test('58.1 ordine di priorità: linea, testo, multipart, più forme', async ({ omni, page }) => {
    const { a, b, link, t } = await omni.scene();
    await omni.clickObj(link.id);
    let st = await state(page);
    expect([...st.shown, ...st.more].filter(id => ['line.editLabel', 'line.swapEnds', 'edit.similarObjects', 'arrange.bringToFront', 'format.copyStyle'].includes(id)))
      .toEqual(['line.editLabel', 'line.swapEnds', 'edit.similarObjects', 'arrange.bringToFront', 'format.copyStyle']);
    expect(st.shown.slice(-3)).toEqual(['edit.duplicateGrid', 'arrange.lock', 'edit.delete']);
    await omni.clickObj(t.id);
    st = await state(page);
    expect(st.shown[0]).toBe('arrange.sizeToFitText');
    expect(st.panels).toEqual(['order', 'select', 'style']);
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    st = await state(page);
    expect(st.panels).toEqual(['align', 'spread', 'combine', 'order', 'make', 'style', 'flip']);
    // multipart: + Ramo, poi Ordine nel livello e Stile
    const hub = await page.evaluate(() => {
      const x = App.makeShape(80, 420, 80, 40), y = App.makeShape(260, 380, 80, 40), z = App.makeShape(260, 480, 80, 40);
      [x, y, z].forEach(o => App.addObject(o)); App.multipartJoin([x.id, y.id, z.id]);
      return App.canvas().layers[0].objects.find(o => o.multipart).id;
    });
    await page.evaluate((id) => App.select([id]), hub);
    st = await state(page);
    expect(st.shown[0]).toBe('multipart.addBranch');
    expect(st.panels).toEqual(['order', 'style']);
  });

  test('58.2 oggetti complessi: un minipannello col nome dell\'oggetto, prima di tutto; niente Modifica parti', async ({ omni, page }) => {
    const cases = {
      hierarchical: ['Gerarchia', ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.mermaid', 'diagram.convert']],
      radial: ['Radiale', ['layout.add-child', 'layout.add-sibling', 'layout.collapse', 'layout.branch-axis', 'layout.mermaid', 'diagram.convert']],
      orthogonal: ['Ortogonale', ['layout.add-node', 'layout.compact', 'diagram.convert']],
      class: ['Classi UML', ['layout.add-node', 'layout.compact', 'layout.mermaid', 'diagram.convert']],
      sequence: ['Sequenza', ['layout.lane-add', 'layout.pool-add', 'layout.add-node', 'layout.pool-remove', 'layout.lane-detach', 'layout.mermaid', 'diagram.convert']],
      activity: ['Attività', ['layout.lane-add', 'layout.pool-add', 'layout.add-node', 'layout.pool-remove', 'layout.mermaid', 'diagram.convert']],
      gantt: ['Gantt', ['layout.gantt-task', 'layout.gantt-summary', 'layout.gantt-milestone', 'layout.gantt-collapse', 'layout.gantt-excel', 'diagram.convert']],
    };
    for (const [kind, [title, ops]] of Object.entries(cases)) {
      await page.evaluate((k) => { App.select([]); App.createDiagram(k, { x: 200, y: 200 }); App.changed(); }, kind);
      const st = await state(page);
      expect(st.panels[0], kind).toBe('layout');
      await expect(page.locator('#layout-bar .cb-panel-title')).toHaveText(title);
      expect(await page.locator('#layout-bar [data-bar-cmd]').evaluateAll(bs => bs.map(b => b.dataset.barCmd)), kind).toEqual(ops);
      expect([...st.shown, ...st.more]).not.toContain('diagram.editParts');
      await page.evaluate(() => { const h = App.selectedDiagram(); App.select([]); App.removeObjects ? App.removeObjects([h.id]) : null; });
    }
    // Sequenza e Gantt: un divisore fra le aggiunte e le altre operazioni
    await page.evaluate(() => { App.select([]); App.createDiagram('gantt', { x: 200, y: 900 }); App.changed(); });
    await state(page);
    await expect(page.locator('#layout-bar .cb-psep')).toHaveCount(1);
    // Mermaid ed Excel: l'icona del formato con la freccia di esportazione
    await expect(page.locator('#layout-bar [data-bar-cmd="layout.gantt-excel"] .cb-label')).toHaveText('Excel');
    expect(await page.evaluate(() => Commands.get('layout.gantt-excel').icon)).toBe('excelExport');
    expect(await page.evaluate(() => Commands.get('layout.mermaid').icon)).toBe('mermaidExport');
  });

  test('58.3 Computed: minipannello «Oggetto Computed» (Script, In libreria, In disegno), poi Ordine nel livello', async ({ omni, page }) => {
    const id = await page.evaluate(async () => {
      const pie = App.makeShape(80, 120, 200, 160); pie.shape = 'Computed'; pie.computed = { api: 1, preset: 'pie', props: {}, data: null };
      App.addObject(pie); await Computed.refresh(App.doc); App.select([pie.id]); App.render(); return pie.id;
    });
    const st = await state(page);
    expect(st.panels.slice(0, 2)).toEqual(['computed', 'order']);
    await expect(page.locator('[data-cb-panel="computed"] .cb-panel-title')).toHaveText('Oggetto Computed');
    expect(st.shown.slice(0, 3)).toEqual(['computed.editScript', 'computed.saveToLibrary', 'computed.convert']);
  });

  test('58.4 nessun nome va a capo, in italiano e in inglese', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    for (const lang of ['it', 'en']) {
      await page.evaluate((l) => I18n.setLang ? I18n.setLang(l) : (I18n.lang = l), lang);
      await omni.clickEmpty(); await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await state(page);
      await page.locator('[data-bar-more]').click();
      const tall = await page.locator('#command-bar .cb-label:visible').evaluateAll(ls => ls.filter(l => l.getBoundingClientRect().height > 16).map(l => l.textContent));
      expect(tall, lang).toEqual([]);
      // il nome non esce dalla sua tessera
      const over = await page.locator('#command-bar .cb-tile:visible').evaluateAll(ts => ts.filter(t => t.querySelector('.cb-label').scrollWidth > t.clientWidth).map(t => t.dataset.barCmd));
      expect(over, lang).toEqual([]);
      await page.locator('[data-bar-more]').click();
    }
  });

  test('58.5 larghezze fisse secondo la finestra; nelle finestre strette l\'inspector resta accanto al disegno, sotto la barra in alto', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    const widths = [];
    for (const w of [1600, 1280, 1024, 800]) {
      await page.setViewportSize({ width: w, height: 760 });
      await page.waitForTimeout(150);
      const st = await state(page);
      widths.push(st.width);
      expect(Math.round((await page.locator('#command-bar').boundingBox()).width)).toBe(st.width);
    }
    expect(widths.slice(0, 3)).toEqual([1000, 820, 620]);
    // a 800 punti: l'inspector è accanto al disegno (non sopra la barra) e parte subito sotto la barra in alto
    const bar = await page.locator('#command-bar').boundingBox(), ins = await page.locator('#inspector').boundingBox();
    expect(bar.x + bar.width).toBeLessThanOrEqual(ins.x + 1);
    expect(ins.y).toBeLessThan(50);
    await page.setViewportSize({ width: 1440, height: 880 });
  });
});

test.describe('58 Barra dei Comandi: pannello del layout, Script, suggerimenti', () => {
  test('58.6 il minipannello del layout ha lo stesso aspetto degli altri (titolo, margini, tessere)', async ({ omni, page }) => {
    await page.evaluate(() => { App.createDiagram('gantt', { x: 200, y: 200 }); App.changed(); });
    await state(page);
    const look = (sel) => page.locator(sel).evaluate(p => { const c = getComputedStyle(p), t = p.querySelector('.cb-panel-tiles').getBoundingClientRect(), h = p.querySelector('.cb-panel-title').getBoundingClientRect();
      return { pad: c.padding, border: c.borderTopWidth, gap: Math.round(t.top - h.bottom), display: c.display, dir: c.flexDirection }; });
    expect(await look('#layout-bar')).toEqual(await look('[data-cb-panel="order"]'));
    await expect(page.locator('#command-bar .lb-title')).toHaveCount(0);
  });

  test('58.7 Script: il minipannello porta il nome del metamodello e ha Script e In libreria prima di In disegno', async ({ omni, page }) => {
    await page.evaluate(async () => { await Profile.load(); const e = ProfileLib.list().find(x => x.id === 'goal-model'); App.createDiagram('script', { x: 120, y: 120, source: e.source }); App.changed(); });
    await state(page);
    await expect(page.locator('#layout-bar .cb-panel-title')).toHaveText('Goal model');
    const ids = await page.locator('#layout-bar [data-bar-cmd]').evaluateAll(bs => bs.map(b => b.dataset.barCmd));
    expect(ids.slice(-3)).toEqual(['script.editProfile', 'script.saveToLibrary', 'diagram.convert']);
    await expect(page.locator('#layout-bar [data-bar-cmd="script.editProfile"] .cb-label')).toHaveText('Script');
    await expect(page.locator('#layout-bar [data-bar-cmd="script.saveToLibrary"] .cb-label')).toHaveText('In libreria');
  });

  test('58.8 suggerimenti dei tasti sempre visibili: con la selezione «Trascinando la selezione, premi:», durante un ridimensionamento quelli del ridimensionamento', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    const hints = page.locator('#command-hints');
    await expect(hints).toBeVisible();
    await expect(hints.locator('.cb-lead')).toHaveText('Trascinando la selezione, premi:');
    const moveHints = await hints.locator('[data-intent]').allInnerTexts();
    expect(moveHints.length).toBeGreaterThan(0);
    // durante il ridimensionamento: i suggerimenti del ridimensionamento, senza la frase iniziale
    const h = page.locator('#overlay .handle[data-handle="se"]').first();
    const b = await h.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + 30, b.y + 20, { steps: 3 });
    await expect(hints.locator('.cb-lead')).toHaveCount(0);
    expect(await page.evaluate(() => CommandBar.state.drag)).toBe('resize');
    await page.mouse.up();
    await expect(hints.locator('.cb-lead')).toHaveText('Trascinando la selezione, premi:');
    // uno strumento di disegno, senza selezione
    await omni.clickEmpty(); await omni.useTool('shape');
    await expect(hints.locator('.cb-lead')).toHaveText('Disegnando, premi:');
  });
});
