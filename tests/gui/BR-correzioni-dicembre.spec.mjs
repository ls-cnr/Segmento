// Sezione 48 – correzioni del 2026-12-16: magneti (Quattro lati di partenza, Fitti), Tipografia solo per il testo
// semplice, «Trasforma in sagoma», Allinea con un gruppo, una sola radice nel Gerarchico, regole dei messaggi di
// sequenza (stessa linea di vita, distruzione sulla linea di vita), linee vincolate dello statechart, Gantt da 1,
// niente forme Computed negli stencil.
import { test, expect } from './support/omni.mjs';

const ui = (page) => page.locator('#inspector .ins-scroll');

test.describe('48 Correzioni di dicembre', () => {
  test('48.1 magneti: una forma nuova mostra «Quattro lati» (non «Nessuno»); «Fitti» li mette su tutti i lati; niente «Misti»', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 120, 80);
    await page.locator('#add-properties [data-add-property="magnets"]').click();
    const sel = ui(page).locator('[data-k="magnets"]');
    await expect(sel).toHaveValue('4');
    expect(await sel.locator('option').evaluateAll(os => os.map(o => o.value))).not.toContain('');
    await sel.selectOption('dense');
    const m = await page.evaluate((id) => { const o = App.find(id); return { set: o.magnets, n: Model.magnetPoints(o, App.find).length, sides: new Set(Model.magnetPoints(o, App.find).map(p => p.x <= o.x + .5 ? 'l' : p.x >= o.x + o.w - .5 ? 'r' : p.y <= o.y + .5 ? 't' : 'b')).size }; }, r.id);
    expect(m.set).toBe('dense'); expect(m.n).toBeGreaterThan(8); expect(m.sides).toBe(4);
    await omni.reopen();
    expect((await omni.obj(r.id)).magnets).toBe('dense');
  });

  test('48.2 Tipografia: offerta per il testo semplice, non per Ricco o Formula', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 160, 80);
    await page.evaluate((id) => { const o = App.find(id); o.text = 'Ciao'; App.changed(); App.select([id]); }, r.id);
    await expect(page.locator('#add-properties [data-add-property="typography"]')).toHaveCount(1);
    await page.evaluate((id) => { App.find(id).textMode = 'markdown'; App.changed(); App.select([id]); }, r.id);
    await expect(page.locator('#add-properties [data-add-property="typography"]')).toHaveCount(0);
  });

  test('48.3 una linea con le estremità sovrapposte diventa una sagoma chiusa con «Trasforma in sagoma»; le linee attaccate la seguono', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const l = App.makeLine({ x: 100, y: 100 }, { x: 100, y: 100 }); l.points = [{ x: 100, y: 100 }, { x: 220, y: 100 }, { x: 160, y: 200 }, { x: 100, y: 100 }];
      App.checkpoint(); App.addObject(l);
      const s = App.makeShape(400, 100, 80, 60); App.addObject(s);
      const link = App.addObject(App.makeLine({ x: 400, y: 130 }, { x: 160, y: 140 }, s.id, l.id));
      App.select([l.id]); App.changed();
      return { l: l.id, link: link.id };
    });
    expect((await omni.barState('line.toShape')).offered).toBe(true);
    await omni.barRun('line.toShape');
    const r = await page.evaluate((ids) => { const o = App.selectedObjects()[0], link = App.find(ids.link); return { type: o.type, shape: o.shape, gone: !App.find(ids.l), to: link.to === o.id, w: Math.round(o.w), h: Math.round(o.h) }; }, ids);
    expect(r).toEqual({ type: 'shape', shape: 'Custom', gone: true, to: true, w: 120, h: 100 });
    // una linea aperta non ha il comando
    await page.evaluate(() => { const l = App.addObject(App.makeLine({ x: 100, y: 400 }, { x: 300, y: 400 })); App.select([l.id]); App.changed(); });
    expect((await omni.barState('line.toShape')).offered).toBe(false);
  });

  test('48.4 Allinea: un gruppo si allinea come una forma sola, le sue forme restano dove stanno fra loro', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      App.checkpoint();
      const a = App.addObject(App.makeShape(100, 100, 60, 40)), b = App.addObject(App.makeShape(200, 180, 60, 40)), c = App.addObject(App.makeShape(400, 300, 60, 40));
      App.select([a.id, b.id]); App.groupSelection();
      App.select([a.id, b.id, c.id]); App.align('top');
      const A = App.find(a.id), B = App.find(b.id), C = App.find(c.id);
      return { gap: [B.x - A.x, B.y - A.y], top: [A.y, C.y] };
    });
    expect(r.gap).toEqual([100, 80]);
    expect(r.top[0]).toBe(r.top[1]);
  });

  test('48.5 Gerarchico: una sola radice; niente «＋ Nodo», la radice non ha fratelli, nemmeno trascinando', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const gid = App.createDiagram('hierarchical', { x: 150, y: 150 }), h = App.host(gid); App.changed();
      const g = Layout.graph(h), root = g.nodes.find(n => !Layout.parents(h, n.id).length), kid = g.nodes.find(n => Layout.parents(h, n.id).length);
      App.enterFocus(gid); App.select([root.id]); App.changed();
      const before = h.objects.length;
      App.layoutOp('add-sibling'); App.layoutOp('add-node');
      const block = App.layoutDropBlock(kid, root, true), moved = App.layoutReparent(kid, root, true);
      return { added: h.objects.length - before, block: !!block, moved, roots: Layout.graph(h).nodes.filter(n => !Layout.parents(h, n.id).length).length };
    });
    expect(r).toEqual({ added: 0, block: true, moved: false, roots: 1 });
    await expect(page.locator('#layout-bar [data-layout-op="add-node"]')).toHaveCount(0);
    await expect(page.locator('#layout-bar [data-layout-op="add-sibling"]')).toBeDisabled();
  });

  test('48.6 sequenza: niente messaggio fra due attivazioni della stessa linea di vita; trascinato sulla linea di vita di un altro oggetto è una distruzione, con la X in fondo', async ({ omni, page }) => {
    const s = await page.evaluate(() => {
      const gid = App.createDiagram('sequence', { x: 30, y: 30 }); App.changed();
      const host = App.host(gid), L = host.objects.filter(o => o.layoutLane === 'lane');
      const act = (lane, v, h) => { const o = App.makeShape(0, 0, 16, h); o.magnets = 'lr'; o.layoutLaneId = lane.id; o.layoutPos = { u: 92, v }; o.layoutAt = { x: o.x, y: o.y }; App.addObject(o, host); return o; };
      const a1 = act(L[0], 20, 300), b1 = act(L[1], 20, 40), b2 = act(L[1], 160, 40);
      App.changed(); App.enterFocus(gid); App.selection = []; App.changed();
      return { gid, l2: L[2].id, a1: a1.id, b1: b1.id, b2: b2.id };
    });
    const lines = () => page.evaluate((gid) => App.host(gid).objects.filter(o => o.type === 'line').length, s.gid);
    const n0 = await lines();
    const c = (id) => page.evaluate((id) => { const o = App.find(id); return { x: o.x + o.w / 2, y: o.y + o.h / 2 }; }, id);
    const b1 = await c(s.b1), b2 = await c(s.b2);
    await page.keyboard.press('c');
    await omni.drag(b1.x, b1.y, b2.x, b2.y);
    expect(await lines()).toBe(n0);
    // sulla linea di vita del terzo oggetto, sotto la sua testa
    const life = await page.evaluate((s) => { const g = Layout.lanes(App.host(s.gid)), ln = g.lanes.find(x => x.id === s.l2), a = App.find(s.a1); return { x: ln.line.x1, y: a.y + 200, ax: a.x + a.w / 2 }; }, s);
    await page.keyboard.press('c');
    await omni.drag(life.ax, life.y, life.x, life.y);
    const r = await page.evaluate((s) => {
      const l = App.find(App.selection[0]), g = Layout.lanes(App.host(s.gid)), ln = g.lanes.find(x => x.id === s.l2), end = l.points[l.points.length - 1];
      return { kind: l.seqMsg, to: l.to === s.l2, cross: !!ln.cross, atEnd: Math.abs(ln.cross.y - end.y) < 1 && Math.abs(ln.cross.x - end.x) < 1, lifeEnds: Math.abs(ln.line.y2 - end.y) < 1 };
    }, s);
    expect(r).toEqual({ kind: 'destroy', to: true, cross: true, atEnd: true, lifeEnds: true });
    expect(await lines()).toBe(n0 + 1);
  });

  test('48.7 statechart: una transizione non offre l\'etichetta né le punte (le decide il profilo); il doppio clic non la modifica', async ({ omni, page }) => {
    await omni.openPanel('commands');
    await page.locator('#command-search').fill('Importa');
    await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
    await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
    await page.locator('.im-text').fill('stateDiagram-v2\n  [*] --> Pronto\n  Pronto --> Attivo : avvia [ok] / log');
    await expect(page.locator('.im-go:enabled')).toBeVisible({ timeout: 15_000 });
    await page.locator('.im-go').click();
    await page.locator('.import-report button').click();
    const id = await page.evaluate(() => { const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id); const l = h.objects.find(o => o.type === 'line' && /avvia/.test(o.text || '')); App.enterFocus(g.id); App.select([l.id]); App.changed(); return l.id; });
    for (const p of ['label', 'arrowheads']) await expect(page.locator(`#add-properties [data-add-property="${p}"]`)).toHaveCount(0);
    expect(await omni.panes()).not.toContain('arrowheads');
    expect((await omni.barState('line.editLabel')).offered).toBe(false);
    const before = await page.evaluate((id) => App.find(id).text, id);
    await page.evaluate((id) => App.beginTextEdit(App.find(id)), id);
    await expect(page.locator('#text-editor')).toBeHidden();
    expect(await page.evaluate((id) => App.find(id).text, id)).toBe(before);
  });

  test('48.8 Gantt nuovo: durata del progetto 10, intestazione da 1; niente forme Computed negli stencil', async ({ omni, page }) => {
    const r = await page.evaluate(() => { const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid); App.changed(); return { total: h.layout.totalUnits, texts: [...document.querySelectorAll('#content .gantt-grid text')].map(t => t.textContent) }; });
    expect(r.total).toBe(10);
    expect(r.texts).toContain('1'); expect(r.texts).toContain('10'); expect(r.texts).not.toContain('0');
    await omni.openPanel('stencil');
    expect(await page.locator('.stencil-sec').evaluateAll(ss => ss.map(s => s.dataset.sec))).not.toContain('Computed');
    await expect(page.locator('.stencil-sec[data-sec="Basic"]')).toHaveCount(1);
  });
});
