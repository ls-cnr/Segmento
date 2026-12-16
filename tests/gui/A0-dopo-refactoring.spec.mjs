// Sezione 17 – Correzioni dopo il refactoring (2026-12-12).
import fs from 'node:fs';
import { test, expect } from './support/omni.mjs';

test.describe('17 Correzioni dopo il refactoring', () => {
  test('17.1 i comandi dichiarano icona, ordine e importanza; un comando non ancora dichiarato riceve i valori quando lo è', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      Commands.decorate('test.later', { order: 5, important: true, icon: 'plus' });
      Commands.define('test.later', { label: 'x', run: () => {} });
      const c = Commands.get('test.later'), pe = Commands.get('edit.pointEditor'), del = Commands.get('edit.delete');
      return { later: [c.order, c.important, c.icon], pe: [pe.icon, pe.order, pe.important], del: [del.icon, del.order, del.important], menu: Commands.get('edit.delete') === Commands.get('edit.delete') };
    });
    expect(r.later).toEqual([5, true, 'plus']);
    expect(r.pe).toEqual(['pointEditor', 10, true]);
    expect(r.del).toEqual(['trash', 99, true]);
  });

  test('17.2 con i righelli visibili la barra dei Comandi sta sotto il righello', async ({ omni, page }) => {
    const a = await omni.drawShape(100, 100, 80, 40);
    await omni.clickEmpty(); await omni.clickObj(a.id);
    if (!(await page.evaluate(() => App.showRulers))) await omni.cmd('r');
    await expect(page.locator('#ruler-h')).toBeVisible();
    await page.evaluate(() => window.CommandBar.render());
    const [rb, bb] = await page.evaluate(() => [document.getElementById('ruler-h').getBoundingClientRect().bottom, document.getElementById('command-bar').getBoundingClientRect().top]);
    expect(bb).toBeGreaterThanOrEqual(rb);
  });

  test('17.3 Giunzioni: il pulsante cambia il modello e il disegno (si vede con un tratto spesso)', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const l = App.makeLine({ x: 0, y: 0 }, { x: 0, y: 0 }); l.points = [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }]; l.stroke.width = 14; App.addObject(l); App.select(l.id); return l.id; });
    await omni.openPane('stroke');
    for (const v of ['round', 'bevel', 'miter']) {
      await page.locator('#inspector .seg[data-seg-k="stroke.join"] button[data-v="' + v + '"]').click();
      expect(await page.evaluate((id) => App.find(id).stroke.join, id)).toBe(v);
      expect(await page.evaluate((id) => document.querySelector(`[data-id="${id}"] [stroke-linejoin]`).getAttribute('stroke-linejoin'), id)).toBe(v);
    }
  });

  test('17.4 una forma combinata mostra il suo testo', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const a = App.makeShape(100, 100, 100, 80), b = App.makeShape(150, 130, 100, 80); App.addObject(a); App.addObject(b); App.select([a.id, b.id]); Commands.run('shape.union'); const u = App.selectedObjects()[0]; u.text = 'Unione'; App.changed(); return u.id; });
    expect(await page.evaluate((id) => document.querySelector(`[data-id="${id}"]`).textContent, id)).toContain('Unione');
  });

  test('17.5 barra in basso: «+» aggiunge un\'area, il doppio clic sul nome la rinomina (Esc annulla)', async ({ omni, page }) => {
    const n0 = await page.evaluate(() => App.doc.canvases.length);
    await page.locator('#area-add').click();
    expect(await page.evaluate(() => [App.doc.canvases.length, App.ci])).toEqual([n0 + 1, n0]);
    const tab = page.locator('#area-list .area-tab').nth(n0);
    await tab.dblclick();
    const inp = page.locator('#area-list .area-rename');
    await expect(inp).toBeFocused();
    await inp.fill('Schema dati'); await inp.press('Enter');
    expect(await page.evaluate((i) => App.doc.canvases[i].name, n0)).toBe('Schema dati');
    await expect(page.locator('#area-list .area-tab').nth(n0)).toHaveText('Schema dati');
    await page.locator('#area-list .area-tab').nth(n0).dblclick();
    await page.locator('#area-list .area-rename').fill('Altro'); await page.locator('#area-list .area-rename').press('Escape');
    expect(await page.evaluate((i) => App.doc.canvases[i].name, n0)).toBe('Schema dati');
    // un solo ⌘Z annulla la rinomina
    await omni.cmd('z');
    expect(await page.evaluate((i) => App.doc.canvases[i].name, n0)).not.toBe('Schema dati');
  });

  test('17.6 multipart: il centro non si ridimensiona; i rami restano attaccati al centro e si spostano solo dall\'altro lato', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const a = App.makeShape(80, 300, 80, 40), b = App.makeShape(300, 200, 80, 40), c = App.makeShape(300, 400, 80, 40);
      [a, b, c].forEach(x => App.addObject(x)); App.multipartJoin([a.id, b.id, c.id]);
      const hub = App.allObjects().find(x => x.multipart), br = App.hubBranches(hub);
      App.select(hub.id); return { hub: hub.id, br: br.map(l => l.id) };
    });
    await expect(page.locator(`.handle[data-id="${ids.hub}"]`)).toHaveCount(0);
    expect(await page.evaluate((id) => Kinds.can(App.find(id), 'resize'), ids.hub)).toBe(false);
    // un ramo: niente maniglia all'estremo sul centro, la maniglia all'altro estremo c'è
    await page.evaluate((id) => App.select(id), ids.br[0]);
    const last = await page.evaluate((id) => App.find(id).points.length - 1, ids.br[0]);
    await expect(page.locator(`.handle[data-handle="pt"][data-id="${ids.br[0]}"][data-index="0"]`)).toHaveCount(0);
    await expect(page.locator(`.handle[data-handle="pt"][data-id="${ids.br[0]}"][data-index="${last}"]`)).toHaveCount(1);
    expect((await omni.barState('line.detachFrom')).offered).toBe(false);
    // il centro si sposta ancora, e i rami lo seguono
    const before = await page.evaluate((id) => App.find(id).x, ids.hub);
    await page.evaluate((id) => App.select(id), ids.hub);
    const c = await omni.center(ids.hub);
    await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x + 40, c.y + 10, { steps: 5 }); await page.mouse.up();
    expect(await page.evaluate((id) => App.find(id).x, ids.hub)).toBeGreaterThan(before + 20);
    expect(await page.evaluate((ids) => ids.br.every(b => App.find(b).from === ids.hub), ids)).toBe(true);
  });

  test('17.7 Incolla stile apre la scelta delle parti: togliere una parte la rimette com\'era, un solo ⌘Z', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const a = App.makeShape(80, 80, 160, 90), b = App.makeShape(320, 80, 60, 40);
      a.fill = { ...a.fill, type: 'solid', color: '#ff0000' }; a.stroke = { ...a.stroke, color: '#0000ff', width: 5 };
      App.addObject(a); App.addObject(b); return { a: a.id, b: b.id };
    });
    const b0 = await omni.obj(ids.b);
    await page.evaluate((id) => App.select(id), ids.a);
    await page.evaluate(() => Commands.run('format.copyStyle'));
    await page.evaluate((id) => App.select(id), ids.b);
    await page.evaluate(() => Commands.run('format.pasteStyle'));
    const bar = page.locator('#paste-style-bar');
    await expect(bar).toBeVisible();
    let b = await omni.obj(ids.b);
    expect([b.fill.color, b.stroke.color, b.w]).toEqual(['#ff0000', '#0000ff', b0.w]); // tutto tranne le dimensioni
    // togli il riempimento: torna quello di prima; aggiungi le dimensioni: prende 160 × 90 attorno al centro
    await bar.locator('[data-part="fill"]').uncheck();
    await bar.locator('[data-part="size"]').check();
    b = await omni.obj(ids.b);
    expect(b.fill.color).toBe(b0.fill.color);
    expect([b.stroke.color, b.w, b.h]).toEqual(['#0000ff', 160, 90]);
    expect(b.x + b.w / 2).toBeCloseTo(b0.x + b0.w / 2, 3);
    await bar.locator('[data-ps-done]').click();
    await expect(bar).toBeHidden();
    await omni.cmd('z');
    b = await omni.obj(ids.b);
    expect([b.fill.color, b.stroke.color, b.w]).toEqual([b0.fill.color, b0.stroke.color, b0.w]);
    // la scelta resta per la volta dopo
    await page.evaluate(() => Commands.run('format.pasteStyle'));
    await expect(bar.locator('[data-part="fill"]')).not.toBeChecked();
    await expect(bar.locator('[data-part="size"]')).toBeChecked();
    await page.keyboard.press('Escape');
  });

  for (const kind of ['sequence', 'activity']) test(`17.8 ${kind}: l'estremo di un collegamento si riaggancia a un altro nodo; lasciato sul vuoto torna dov'era`, async ({ omni, page }) => {
    const ids = await page.evaluate((kind) => {
      const L = App.diagramFrom(null, 'swimlane'); App.focusGroup = L.id; L.layout.kind = kind; App.changed();
      const hs = Layout.laneList(L).flat.map(f => f.lane), ids = {};
      const mk = (k, lane) => { App.select([lane.id]); App.layoutOp('add-node'); const o = App.selectedObjects()[0]; if (kind === 'sequence') { o.h = 200; o.layoutPos.v = 20; } ids[k] = o.id; App.changed(); return o; };
      mk('A', hs[0]); mk('B', hs[1]); mk('C', hs[2]);
      const l = App.makeLine(Model.center(App.find(ids.A)), Model.center(App.find(ids.B)), ids.A, ids.B); App.addObject(l); ids.l = l.id;
      App.select([l.id]); App.changed(); return ids;
    }, kind);
    const endPt = async () => { const h = page.locator(`.handle[data-handle="pt"][data-id="${ids.l}"]`).last(); await expect(h).toBeVisible(); const r = await h.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    // sul vuoto: torna com'era
    let s = await endPt();
    await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(s.x + 30, s.y + 400, { steps: 6 }); await page.mouse.up();
    expect((await omni.obj(ids.l)).to).toBe(ids.B);
    // su C: riagganciato
    s = await endPt(); const c = await omni.center(ids.C);
    await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps: 8 }); await page.mouse.up();
    expect((await omni.obj(ids.l)).to).toBe(ids.C);
    expect((await omni.obj(ids.l)).from).toBe(ids.A);
    await omni.cmd('z');
    expect((await omni.obj(ids.l)).to).toBe(ids.B);
  });

  test('17.9 esempi iniziali: Ortogonale con Nodo A e Nodo B; ogni profilo incluso parte senza problemi', async ({ omni, page }) => {
    await page.evaluate(() => App.createDiagram('orthogonal', { x: 100, y: 100 }));
    expect(await page.evaluate(() => App.diagramHosts()[0].objects.filter(o => o.type !== 'line').map(o => o.text).sort())).toEqual(['Nodo A', 'Nodo B']);
    const r = await page.evaluate(async () => {
      await Profile.load(); const out = {};
      for (const e of ProfileLib.list()) { App.addCanvas(); const gid = App.createDiagram('script', { x: 100, y: 100, source: e.source }); const h = App.host(gid);
        out[e.id] = { problems: App.scriptProblems(h).length, nodes: h.objects.filter(o => o.ptype && o.type !== 'line' && !App.isHub(o)).length, whole: App.selectedDiagram()?.id === gid }; }
      return out;
    });
    for (const [id, v] of Object.entries(r)) { expect(v.problems, id).toBe(0); expect(v.nodes, id).toBeGreaterThan(1); expect(v.whole, id).toBe(true); }
    expect(Object.keys(r)).toEqual(expect.arrayContaining(['services', 'statechart', 'er', 'goal-model']));
  });

  const make = (page, id) => page.evaluate(async (id) => { await Profile.load(); const e = ProfileLib.list().find(x => x.id === id); const gid = App.createDiagram('script', { x: 120, y: 120, source: e.source }); App.focusGroup = gid; App.select([]); App.render(); return gid; }, id);

  test('17.10 statechart: cambiare tipo prende la misura del nuovo tipo; Inverti verso ricontrolla le regole', async ({ omni, page }) => {
    const gid = await make(page, 'statechart');
    const ids = await page.evaluate((gid) => { const h = App.host(gid); return { s: h.objects.find(o => o.ptype === 'State' && o.pattrs.name === 'In corso').id, t: h.objects.find(o => o.type === 'line' && App.find(o.from).ptype === 'Initial').id }; }, gid);
    const c0 = await page.evaluate((id) => Model.center(App.find(id)), ids.s);
    await page.evaluate((id) => { App.select([id]); App.setPType(App.find(id), 'Initial'); }, ids.s);
    const o = await omni.obj(ids.s);
    expect([o.w, o.h]).toEqual([20, 20]);
    expect(o.x + o.w / 2).toBeCloseTo(c0.x, 3);
    await page.evaluate((id) => App.setPType(App.find(id), 'State'), ids.s);
    // la transizione che esce dallo stato iniziale, girata, entra nello stato iniziale: errore; girata di nuovo, sparisce
    await page.evaluate((id) => App.select([id]), ids.t);
    expect((await omni.barState('line.reverse')).offered).toBe(true);
    await omni.barRun('line.reverse');
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => p.message), gid)).toContain('Nessuna transizione entra nello stato iniziale');
    await omni.barRun('line.reverse');
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).length, gid)).toBe(0);
  });

  test('17.11 Gantt (il profilo di docs/profili, non più fra i modelli): orizzontale, traguardo senza testo, le barre si allungano solo lungo il tempo', async ({ omni, page }) => {
    const src = fs.readFileSync(new URL('../../docs/profili/gantt.yaml', import.meta.url), 'utf8');
    const gid = await page.evaluate(async (src) => { await Profile.load(); const gid = App.createDiagram('script', { x: 120, y: 120, source: src }); App.focusGroup = gid; App.select([]); App.render(); return gid; }, src);
    expect(await page.evaluate((gid) => App.host(gid).layout.orient, gid)).toBe('horizontal');
    const ids = await page.evaluate((gid) => { const h = App.host(gid); return { m: h.objects.find(o => o.ptype === 'Milestone').id, t: h.objects.find(o => o.ptype === 'Task').id }; }, gid);
    expect((await omni.obj(ids.m)).text || '').toBe('');
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.t);
    const hs = await page.locator(`.handle[data-id="${ids.t}"]`).evaluateAll(es => es.map(e => e.dataset.handle).filter(h => h.length <= 2).sort());
    expect(hs).toEqual(['e', 'w']);
  });

  test('17.12 goal model: pulsanti + Sottogoal, + Task, + Softgoal, + Risorsa; il sottogoal entra nella decomposizione', async ({ omni, page }) => {
    const gid = await make(page, 'goal-model');
    const g = await page.evaluate((gid) => App.host(gid).objects.find(o => o.ptype === 'Goal' && o.pattrs.name === 'Obiettivo').id, gid);
    await page.evaluate((id) => App.select([id]), g);
    await expect(page.locator('#layout-bar [title="+ Sottogoal"]')).toBeVisible();
    await expect(page.locator('#layout-bar [title="+ Task"]')).toBeVisible();
    await expect(page.locator('#layout-bar [title="+ Risorsa"]')).toBeVisible();
    const n0 = await page.evaluate((gid) => App.hubBranches(App.host(gid).objects.find(o => App.isHub(o))).length, gid);
    await page.locator('#layout-bar [title="+ Sottogoal"]').click();
    expect(await page.evaluate(() => App.selectedObjects()[0].ptype)).toBe('Goal');
    expect(await page.evaluate((gid) => App.hubBranches(App.host(gid).objects.find(o => App.isHub(o))).length, gid)).toBe(n0 + 1);
    await page.evaluate((id) => App.select([id]), g);
    await page.locator('#layout-bar [title="+ Task"]').click();
    const t = await page.evaluate(() => App.selectedObjects()[0]);
    expect(t.ptype).toBe('Task');
    expect(await page.evaluate(({ t, g }) => App.allObjects().some(l => l.type === 'line' && l.from === t && l.to === g && l.ptype === 'realizes'), { t: t.id, g })).toBe(true);
    await omni.cmd('z');
    expect(await page.evaluate((id) => !!App.find(id), t.id)).toBe(false);
  });

  test('17.13 Modello: la barra dei Comandi sceglie il metamodello e ricorda «Apri gli stencil»; il clic lo inserisce senza errori', async ({ omni, page }) => {
    await page.locator('[data-rail-model]').click();
    await page.locator('#chooser-flyout button.on').click();
    const ch = page.locator('#command-choose');
    await expect(ch).toBeVisible();
    expect(await ch.locator('select option').allInnerTexts()).toEqual(expect.arrayContaining(['Statechart', 'Entità-relazione', 'Goal model', 'Vuoto']));
    expect(await ch.locator('select option').allInnerTexts()).not.toContain('Diagramma di Gantt'); // the Gantt profile is retired: Gantt is a native diagram
    await expect(page.locator('#command-hints')).toContainText('Clicca nel punto in cui vuoi inserire il layout');
    await expect(ch.locator('[data-choose="stencils"]')).toBeChecked();
    await ch.locator('select').selectOption('statechart');
    await omni.clickAt(220, 220);
    const r = await page.evaluate(() => { const h = App.selectedDiagram(); return { id: Profile.header(h.layout.profile.source).id, problems: App.scriptProblems(h).length, panel: ModernUI.panelName, palette: !!document.querySelector('.script-palette'), libs: !!document.querySelector('.profile-lib') }; });
    expect(r).toEqual({ id: 'statechart', problems: 0, panel: 'stencil', palette: true, libs: false });
    // la scelta e la casella restano: senza stencil, metamodello vuoto
    await omni.clickEmpty(); await page.evaluate(() => ModernUI.panel(null));
    await page.locator('[data-rail-model]').click(); await page.locator('#chooser-flyout button.on').click();
    await expect(ch.locator('select')).toHaveValue('statechart');
    await ch.locator('[data-choose="stencils"]').uncheck();
    await ch.locator('select').selectOption('__empty');
    await omni.clickAt(700, 500);
    const e = await page.evaluate(() => { const h = App.selectedDiagram(); return { problems: App.scriptProblems(h).length, nodes: h.objects.filter(o => o.ptype === 'Node').length, panel: ModernUI.panelName }; });
    expect(e).toEqual({ problems: 0, nodes: 2, panel: null });
    expect(await page.evaluate(() => [localStorage.getItem('segmento.metamodel.choice'), localStorage.getItem('segmento.metamodel.openStencils')])).toEqual(['__empty', '0']);
  });

  test('17.14 Computed: la barra dei Comandi sceglie lo script da inserire; il clic inserisce quello scelto', async ({ omni, page }) => {
    await page.locator('[data-rail-tool="computed"]').click();
    await page.locator('#chooser-flyout button.on').click();
    const ch = page.locator('#command-choose');
    await expect(ch).toBeVisible();
    await expect(page.locator('#command-hints')).toContainText('inserire l’oggetto');
    expect(await ch.locator('select option').allInnerTexts()).toEqual(expect.arrayContaining(['Vuoto', 'Grafico a torta', 'Grafico a barre', 'Stella']));
    await ch.locator('select').selectOption('bars');
    await omni.clickAt(400, 300);
    expect(await page.evaluate(() => App.selectedObjects()[0].computed.preset)).toBe('bars');
    await omni.clickEmpty();
    await page.locator('[data-rail-tool="computed"]').click();
    await expect(page.locator('#chooser-flyout button.on')).toHaveAttribute('data-choose-item', 'bars');
    await page.locator('#chooser-flyout button.on').click();
    await expect(ch.locator('select')).toHaveValue('bars');
  });

  test('17.15 torta: incollare righe da un foglio di calcolo o un CSV riempie la tabella dei dati', async ({ omni, page }) => {
    await page.locator('[data-rail-tool="computed"]').click();
    await page.locator('#chooser-flyout button.on').click();
    await page.locator('#command-choose select').selectOption('pie');
    await omni.clickAt(400, 300);
    const cell = page.locator('[data-cell="0:0"]').first();
    await cell.focus();
    await cell.evaluate((el) => { const dt = new DataTransfer(); dt.setData('text/plain', 'Etichetta;Valore\nNord;12\nSud;30,5\nEst;7\n'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
    const rows = await page.evaluate(() => App.selectedObjects()[0].computed.data.rows.slice(0, 3));
    expect(rows.map(r => r[0])).toEqual(['Nord', 'Sud', 'Est']);
    expect(rows.map(r => r[1])).toEqual([12, 30.5, 7]);
  });
});
