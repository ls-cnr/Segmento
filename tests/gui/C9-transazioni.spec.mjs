// Sezione 66 – F1, transazioni e avvisi (docs/ANALISI_DUE_PRODOTTI.md §8, 2026-12-26): App.edit, App.begin,
// App.on(canale) in js/app/edit.js. L'inspector modifica il documento solo così.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });
const hist = (page) => page.evaluate(() => [Model.History.undo.length, Model.History.redo.length]);

test.describe('66 Transazioni e avvisi (F1)', () => {
  test('66.1 edit: un passo col suo nome, un solo disegno e un solo avviso, anche con edit, checkpoint e changed al suo interno', async ({ page }) => {
    const r = await page.evaluate(() => {
      const o = App.makeShape(50, 50, 80, 40); App.addObject(o); App.changed();
      const render = App.render; let draws = 0, notices = 0;
      App.render = function () { draws++; return render.call(this); };
      const off = App.on('document', () => notices++), n = Model.History.undo.length;
      const back = App.edit('Prova', () => { o.x = 70; App.checkpoint('dentro'); App.changed(); App.edit('annidata', () => { o.y = 90; }); return 'esito'; });
      off(); App.render = render;
      const out = { back, draws, notices, steps: Model.History.undo.length - n, name: App.stepName(), dirty: App.dirty };
      App.undo(); const u = App.find(o.id); out.undone = [u.x, u.y];
      App.redo(); const v = App.find(o.id); out.redone = [v.x, v.y];
      return out;
    });
    expect(r).toEqual({ back: 'esito', draws: 1, notices: 1, steps: 1, name: 'Prova', dirty: true, undone: [50, 50], redone: [70, 90] });
  });

  test('66.2 edit che non cambia nulla: nessun passo, Ripeti resta, il documento non risulta modificato', async ({ page }) => {
    const r = await page.evaluate(() => {
      const o = App.makeShape(50, 50, 80, 40); App.addObject(o); App.changed();
      App.edit(() => { o.x = 60; }); App.undo(); App.dirty = false;
      const before = [Model.History.undo.length, Model.History.redo.length]; let told = 0;
      const off = App.on('document', () => told++);
      App.edit('Niente', () => { App.find(o.id).x = 50; }); off();
      return { before, after: [Model.History.undo.length, Model.History.redo.length], told, dirty: App.dirty };
    });
    expect(r.after).toEqual(r.before); expect(r.before[1]).toBe(1);
    expect(r.told).toBe(0); expect(r.dirty).toBe(false);
  });

  test('66.3 edit che fallisce: il documento, la storia e Ripeti tornano com\'erano, l\'errore arriva a chi ha chiamato e l\'app continua', async ({ page }) => {
    const r = await page.evaluate(() => {
      const o = App.makeShape(50, 50, 80, 40); App.addObject(o); App.changed(); App.select([o.id]);
      App.edit(() => { o.x = 60; }); App.undo();
      const doc = JSON.stringify(App.doc), h = [Model.History.undo.length, Model.History.redo.length]; let error = '';
      try { App.edit('Rotta', () => { App.find(o.id).x = 999; App.addObject(App.makeShape(1, 1, 5, 5)); throw new Error('ahi'); }); } catch (e) { error = e.message; }
      const out = { error, same: JSON.stringify(App.doc) === doc, h: [Model.History.undo.length, Model.History.redo.length].join() === h.join(), selected: App.selection.length };
      App.edit('Dopo', () => { App.find(o.id).x = 55; });
      return { ...out, next: App.stepName(), steps: Model.History.undo.length - h[0] };
    });
    expect(r).toEqual({ error: 'ahi', same: true, h: true, selected: 1, next: 'Dopo', steps: 1 });
  });

  test('66.4 l\'avviso dice che cosa è cambiato: aggiunti, cambiati, tolti, struttura; anche la linea spostata dal suo oggetto e con Annulla', async ({ page }) => {
    const r = await page.evaluate(() => {
      const [a, b, c] = [50, 250, 450].map(x => { const o = App.makeShape(x, 100, 80, 40); App.addObject(o); return o; }); App.changed();
      const got = [], off = App.on('document', ({ name, step, changes }) => got.push({ name, step, ...changes }));
      App.edit('Colore', () => { a.fill = { type: 'solid', color: '#ff0000' }; });
      let d; App.edit('Nuova', () => { d = App.makeShape(50, 300, 20, 20); App.addObject(d); });
      App.edit('Togli', () => { const l = App.activeLayer(); l.objects = l.objects.filter(o => o !== c); });
      App.edit('Ordine', () => { App.activeLayer().objects.reverse(); });
      App.undo();
      App.edit('Area', () => { App.canvas().name = 'Pianta'; });
      App.changed(); off(); App.edit(() => { App.canvas().name = 'x'; });
      const ids = { [a.id]: 'a', [b.id]: 'b', [c.id]: 'c', [d.id]: 'd' };
      return got.map(g => [g.name, g.step, g.all, ...['added', 'changed', 'removed'].map(k => g[k].map(i => ids[i]).join('')), g.structure]);
    });
    expect(r).toEqual([
      ['Colore', 'edit', false, '', 'a', '', false], ['Nuova', 'edit', false, 'd', '', '', false], ['Togli', 'edit', false, '', '', 'c', false],
      ['Ordine', 'edit', false, '', '', '', true], ['Ordine', 'undo', false, '', '', '', true], ['Area', 'edit', false, '', '', '', true],
      ['', 'edit', true, '', '', '', true]]);
  });

  test('66.5 un layout automatico sposta altri nodi: l\'avviso comprende anche loro', async ({ page }) => {
    const r = await page.evaluate(() => {
      const gid = App.createDiagram('hierarchical', { x: 60, y: 60 }), h = App.host(gid), n = h.objects.find(o => o.type !== 'line');
      let ch; const off = App.on('document', (e) => { ch = e.changes; }), was = Object.fromEntries(h.objects.map(o => [o.id, JSON.stringify(o)]));
      App.edit(() => { App.find(n.id).h += 40; }); off();
      const really = App.host(gid).objects.filter(o => was[o.id] !== JSON.stringify(o)).map(o => o.id);
      return { told: [...ch.changed].sort(), really: really.sort() };
    });
    expect(r.really.length).toBeGreaterThan(1); expect(r.told).toEqual(r.really);
  });

  test('66.6 canali: selezione (anche assegnata direttamente), vista e strumento; un canale sconosciuto è un errore', async ({ omni, page }) => {
    const o = await omni.drawShape(200, 200, 80, 50);
    const r = await page.evaluate((id) => {
      const got = []; const offs = [App.on('selection', e => got.push(['sel', e.ids.length])), App.on('view', e => got.push(['zoom', e.zoom])), App.on('tool', e => got.push(['tool', e.tool]))];
      App.select([]); App.selection = [id]; App.changed(); App.changed(); App.setZoom(2); App.setTool('line');
      offs.forEach(f => f()); App.select([]);
      let bad = ''; try { App.on('boh', () => {}); } catch (e) { bad = e.message; }
      return { got, bad };
    }, o.id);
    expect(r.got.filter(x => x[0] === 'sel')).toEqual([['sel', 0], ['sel', 1], ['sel', 0]]); // lo strumento Linea toglie la selezione
    expect(r.got.filter(x => x[0] === 'zoom').at(-1)).toEqual(['zoom', 2]);
    expect(r.got.filter(x => x[0] === 'tool').at(-1)).toEqual(['tool', 'line']);
    expect(r.bad).toContain('boh');
  });

  test('66.7 begin: un gesto è un passo; se torna al punto di partenza non lascia passi e Ripeti resta', async ({ page }) => {
    const r = await page.evaluate(() => {
      const o = App.makeShape(50, 50, 80, 40); App.addObject(o); App.changed();
      App.edit(() => { o.x = 60; }); App.undo();
      const n = () => [Model.History.undo.length, Model.History.redo.length], h = n(), s = () => App.find(o.id);
      const nothing = App.begin('Cursore'); s().x = 80; App.changed(); s().x = 50; App.changed(); nothing.commit(); const after = n();
      const tx = App.begin('Cursore'); for (const x of [51, 52, 53]) { s().x = x; App.changed(); } tx.commit(); tx.commit();
      return { h, after, steps: n()[0] - h[0], name: App.stepName(), redo: n()[1] };
    });
    expect(r.after).toEqual(r.h); expect(r.steps).toBe(1); expect(r.name).toBe('Cursore'); expect(r.redo).toBe(0);
  });

  test('66.8 un clic su una maniglia senza trascinare non lascia passi e non svuota Ripeti', async ({ omni, page }) => {
    const o = await omni.drawShape(200, 200, 100, 60);
    await omni.useTool('select'); await omni.clickObj(o.id);
    await page.evaluate((id) => { App.edit(() => { App.find(id).fill = { type: 'solid', color: '#ff0000' }; }); App.undo(); }, o.id);
    const before = await hist(page); expect(before[1]).toBe(1);
    const b = await page.locator('[data-handle="se"]').first().boundingBox();
    await omni.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    expect(await hist(page)).toEqual(before);
  });

  test('66.9 l\'inspector: riscrivere lo stesso valore non crea passi; un valore nuovo ne crea uno, col suo nome', async ({ omni, page }) => {
    const o = await omni.drawShape(200, 200, 100, 60);
    await omni.useTool('select'); await omni.clickObj(o.id);
    const set = (v) => page.evaluate((v) => UI.parts.applyAll('stroke.width', v), v);
    await set(3); const before = await hist(page);
    await set(3); expect(await hist(page)).toEqual(before);
    await set(5); expect(await hist(page)).toEqual([before[0] + 1, 0]);
    expect(await page.evaluate(() => App.stepName())).toBe('Spessore');
  });

  test('66.10 il conto dei checkpoint: nessuno nell\'inspector e nei suoi pannelli; negli altri file può solo scendere; nessuno scorre App.listeners da sé', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const files = [...document.querySelectorAll('script[src^="js/"]')].map(s => s.getAttribute('src')).filter(f => !/vendor|locales|export-fonts/.test(f) && f !== 'js/app/edit.js');
      const src = Object.fromEntries(await Promise.all(files.map(f => fetch(f).then(x => x.text()).then(t => [f, t]))));
      const count = (re, list = files) => list.reduce((n, f) => n + (src[f].match(re) || []).length, 0);
      return { panels: count(/\.checkpoint\(/g, ['js/ui-inspector.js', 'js/inspector-schema.js', 'js/modern.js', 'js/stylekit.js', 'js/computed-ui.js', 'js/datasheet.js', 'js/shapelib.js']),
        all: count(/\.checkpoint\(/g), loops: count(/listeners\??\.forEach\(fn/g), pops: count(/History\.undo\.pop\(/g) };
    });
    expect(r.panels).toBe(0); expect(r.loops).toBe(0); expect(r.pops).toBe(0);
    expect(r.all).toBeLessThanOrEqual(103); // 128 alla fine di F1, 112 dopo F3, 103 dopo F4: chi converte altri punti lo abbassa
  });
});
