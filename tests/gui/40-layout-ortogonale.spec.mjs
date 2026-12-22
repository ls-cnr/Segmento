// 3.14 Layout automatico di un livello: stile Ortogonale, un grafo libero (diagrammi UML, ontologie). L'utente mette e
// collega le forme come vuole; il layout le aggancia alla griglia e instrada ogni linea con tratti orizzontali e
// verticali, alla distanza minima da forme e altre linee, con penalità di piega, stile degli incroci, distribuzione
// delle porte, compattazione, trascinamento di un tratto e ricollegamento degli estremi.
import { test, expect, MOD } from './support/omni.mjs';

// Un piccolo diagramma delle classi, con le forme in posizioni qualsiasi (non sulla griglia).
const POS = { Persona: [263, 97], Studente: [123, 297], Docente: [403, 293], Corso: [263, 497], Esame: [583, 437], Aula: [603, 157] };
const EDGES = [['Studente', 'Persona'], ['Docente', 'Persona'], ['Studente', 'Corso'], ['Docente', 'Corso'], ['Corso', 'Aula'], ['Studente', 'Esame'], ['Esame', 'Corso']];

async function ortho(page, params = {}) {
  return page.evaluate(([pos, edges, params]) => {
    const ids = {};
    for (const [k, [x, y]] of Object.entries(pos)) { const o = App.makeShape(x, y, 103, 57); o.text = k; App.addObject(o); ids[k] = o.id; }
    edges.forEach(([a, b]) => { const A = App.find(ids[a]), B = App.find(ids[b]); const l = App.makeLine(Model.center(A), Model.center(B), A.id, B.id); App.addObject(l); ids[`${a}-${b}`] = l.id; });
    App.changed();
    App.diagramFrom(null, 'orthogonal'); App.focusGroup = T().id;
    if (Object.keys(params).length) { Object.assign(T()?.layout, params); App.changed(); }
    App.select([]); App.zoom = 0.8; App.render();
    return ids;
  }, [POS, EDGES, params]);
}
const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
/** Nodi e percorsi completi delle linee del livello. */
const geo = (page) => page.evaluate(() => {
  const L = App.activeLayer(), nodes = {}, lines = {};
  L.objects.forEach(o => {
    if (o.type === 'line') lines[o.id] = { from: o.from, to: o.to, hops: o.hops, pts: Model.routePoints(o, App.find).map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) })) };
    else nodes[o.id] = { x: o.x, y: o.y, w: o.w, h: o.h };
  });
  return { nodes, lines };
});
const stats = (page) => page.evaluate(() => { Layout.apply(T()); App.render(); return Layout.stats(); });
const bbox = (g) => { const v = Object.values(g.nodes); return { w: Math.max(...v.map(o => o.x + o.w)) - Math.min(...v.map(o => o.x)), h: Math.max(...v.map(o => o.y + o.h)) - Math.min(...v.map(o => o.y)) }; };
const segs = (pts) => pts.slice(1).map((b, i) => [pts[i], b]);
const near = (v, g) => Math.abs(v / g - Math.round(v / g)) < 1e-6;
const axis = ([a, b]) => Math.abs(a.x - b.x) < .01 || Math.abs(a.y - b.y) < .01;
const onEdge = (p, r) => (Math.abs(p.x - r.x) < .5 || Math.abs(p.x - r.x - r.w) < .5) && p.y >= r.y - .5 && p.y <= r.y + r.h + .5 || (Math.abs(p.y - r.y) < .5 || Math.abs(p.y - r.y - r.h) < .5) && p.x >= r.x - .5 && p.x <= r.x + r.w + .5;
/** Distanza tra un segmento allineato agli assi e un rettangolo (0 se lo attraversa). */
function segRectDist([a, b], r) {
  const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
  const dx = Math.max(r.x - x2, x1 - (r.x + r.w), 0), dy = Math.max(r.y - y2, y1 - (r.y + r.h), 0);
  return Math.hypot(dx, dy);
}
/** Ogni linea: tratti orizzontali e verticali, estremi sul bordo delle sue forme, lontana dalle altre forme. */
function checkRoutes(g, D = 10) {
  for (const l of Object.values(g.lines)) {
    if (!l.from || !l.to) continue;
    for (const s of segs(l.pts)) expect(axis(s)).toBe(true);
    expect(onEdge(l.pts[0], g.nodes[l.from])).toBe(true);
    expect(onEdge(l.pts.at(-1), g.nodes[l.to])).toBe(true);
    for (const [id, r] of Object.entries(g.nodes)) if (id !== l.from && id !== l.to) for (const s of segs(l.pts)) expect(segRectDist(s, r)).toBeGreaterThanOrEqual(D - .5);
  }
}

test.describe('3.14 Layout ortogonale (grafo libero)', () => {
  // il diagramma della scena è un oggetto complesso: T() è il suo host (come un livello, con i soli membri)
  test.beforeEach(async ({ page }) => { await page.evaluate(() => { window.T = () => App.diagramHosts()[0] || null; }); });
  test('3.14.1 si sceglie nel riquadro Livello; barra in due righe senza operazioni da albero', async ({ page }) => {
    await ortho(page);
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'orthogonal', grid: 10, minDist: 10, bendPenalty: 3, jumps: 'arc', ports: 'sides' });
    await expect(bar(page)).toContainText('Ortogonale');
    for (const k of ['grid', 'minDist', 'bendPenalty']) await expect(ui(page).locator(`input[type="range"][data-layout-k="${k}"]`)).toBeVisible();
    await expect(ui(page).locator('#field-choice-layout-jumps [data-field-choice]')).toHaveCount(4);
    for (const v of ['ports:sides', 'ports:flow', 'ports:perimeter']) await expect(ui(page).locator(`[data-layout-set="${v}"]`)).toHaveCount(1);
    for (const o of ['compact', 'add-node']) await expect(ui(page).locator(`[data-layout-op="${o}"]`)).toHaveCount(1);
    for (const o of ['add-child', 'add-sibling', 'collapse', 'promote']) await expect(ui(page).locator(`[data-layout-op="${o}"]`)).toHaveCount(0);
    await expect(ui(page).locator('[data-layout-set^="direction:"]')).toHaveCount(0);
    expect(await bar(page).evaluate(b => b.getBoundingClientRect().height)).toBeLessThan(90);
  });

  test('3.14.2 le forme restano dove sono, agganciate alla griglia; linee ortogonali lontane dalle altre forme; riapertura identica', async ({ omni, page }) => {
    const ids = await ortho(page);
    const g = await geo(page);
    for (const [k, [x, y]] of Object.entries(POS)) {
      const n = g.nodes[ids[k]];
      expect(n.x).toBe(Math.round(x / 10) * 10); expect(n.y).toBe(Math.round(y / 10) * 10);
      expect(n.w).toBe(100); expect(n.h).toBe(60); // tutti e quattro gli angoli sulla griglia
    }
    checkRoutes(g);
    for (const l of Object.values(g.lines)) for (const p of l.pts.slice(1, -1)) expect(near(p.x, 10) || near(p.y, 10)).toBe(true);
    expect((await stats(page)).violations).toBe(0);
    expect(await omni.reopen('ortogonale.oc')).toBe(true);
    expect(await geo(page)).toEqual(g);
  });

  test('3.14.3 una forma trascinata si muove a passi di griglia e le linee la seguono durante il trascinamento; frecce da tastiera; ⌘Z', async ({ omni, page }) => {
    const ids = await ortho(page);
    const g0 = await geo(page), d0 = g0.nodes[ids.Docente];
    const c = await omni.center(ids.Docente), z = await omni.zoom();
    await omni.mouse.move(c.x, c.y); await omni.mouse.down();
    await omni.mouse.move(c.x + 40 * z, c.y - 20 * z, { steps: 3 }); await omni.mouse.move(c.x + 133 * z, c.y - 47 * z, { steps: 4 });
    // a metà trascinamento: già sulla griglia, linee già ricalcolate attorno alla nuova posizione
    const mid = await geo(page), dm = mid.nodes[ids.Docente];
    expect(near(dm.x, 10) && near(dm.y, 10)).toBe(true);
    expect(dm.x).not.toBe(d0.x);
    checkRoutes(mid);
    await omni.mouse.up();
    const g1 = await geo(page), d1 = g1.nodes[ids.Docente];
    expect(d1.x).toBe(d0.x + 130); expect(d1.y).toBe(d0.y - 50);
    checkRoutes(g1);
    // le altre forme non si muovono
    for (const k of ['Persona', 'Studente', 'Corso']) expect(g1.nodes[ids[k]]).toEqual(g0.nodes[ids[k]]);
    // frecce: un passo di griglia
    await page.keyboard.press('ArrowRight');
    expect((await geo(page)).nodes[ids.Docente].x).toBe(d1.x + 10);
    await page.keyboard.press('Shift+ArrowDown');
    expect((await geo(page)).nodes[ids.Docente].y).toBe(d1.y + 10);
    for (let i = 0; i < 3; i++) await omni.cmd('z');
    expect(await geo(page)).toEqual(g0);
  });

  test('3.14.4 forme e collegamenti nuovi: aggancio alla griglia e linea ortogonale; ＋ Nodo accanto alla forma selezionata, collegato', async ({ page }) => {
    const ids = await ortho(page);
    const made = await page.evaluate(([a]) => {
      const o = App.makeShape(527, 363, 87, 43); o.text = 'Tesi'; App.addObject(o); // dentro la cornice (fuori resterebbe libera)
      const A = App.find(a), l = App.makeLine(Model.center(A), Model.center(o), A.id, o.id); App.addObject(l);
      App.changed(); return { o: o.id, l: l.id };
    }, [ids.Studente]);
    let g = await geo(page);
    expect(g.nodes[made.o]).toEqual({ x: 530, y: 360, w: 90, h: 40 });
    expect(g.lines[made.l].pts.length).toBeGreaterThan(2);
    checkRoutes(g);
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.Aula);
    await ui(page).locator('[data-layout-op="add-node"]').click();
    const n = await page.evaluate(() => App.selectedObjects()[0]);
    g = await geo(page);
    const a = g.nodes[ids.Aula], b = g.nodes[n.id];
    expect(b.x).toBeGreaterThan(a.x + a.w); expect(near(b.x, 10) && near(b.y, 10)).toBe(true);
    expect(Object.values(g.lines).some(l => l.from === ids.Aula && l.to === n.id)).toBe(true);
    checkRoutes(g);
  });

  test('3.14.5 trascinando un estremo su un\'altra forma la linea si ricollega e si ricalcola; ⌘Z', async ({ omni, page }) => {
    const ids = await ortho(page);
    const id = ids['Corso-Aula'], g0 = await geo(page);
    await page.evaluate((id) => { App.select([id]); App.render(); }, id);
    await expect(page.locator(`[data-handle="pt"][data-id="${id}"]`)).toHaveCount(2);
    const eb = await page.locator(`[data-handle="pt"][data-id="${id}"]`).last().boundingBox(), target = await omni.center(ids.Esame);
    await omni.dragScreen({ x: eb.x + eb.width / 2, y: eb.y + eb.height / 2 }, target);
    const l = await page.evaluate((id) => App.find(id), id);
    expect(l.from).toBe(ids.Corso); expect(l.to).toBe(ids.Esame);
    const g1 = await geo(page);
    checkRoutes(g1);
    expect(g1.nodes).toEqual(g0.nodes);
    await omni.cmd('z');
    expect(await geo(page)).toEqual(g0);
    // i tratti interni restano del layout: nessuna maniglia di punto intermedio
    await page.evaluate((id) => { App.select([id]); App.render(); }, id);
    await expect(page.locator(`[data-handle="pt"][data-id="${id}"]`)).toHaveCount(2);
  });

  test('3.14.6 passo della griglia e distanza minima con i cursori, un ⌘Z per cursore', async ({ page }) => {
    await ortho(page);
    const g0 = await geo(page);
    const grid = ui(page).locator('[data-layout-k="grid"]');
    await grid.fill('20');
    await expect(grid).toHaveAttribute('aria-valuetext', '20 pt');
    const g1 = await geo(page);
    for (const n of Object.values(g1.nodes)) for (const v of [n.x, n.y, n.w, n.h]) expect(near(v, 20)).toBe(true);
    for (const l of Object.values(g1.lines)) for (const p of l.pts.slice(1, -1)) expect(near(p.x, 20) || near(p.y, 20)).toBe(true);
    await page.keyboard.press(`${MOD}+z`);
    expect(await geo(page)).toEqual(g0);
    const distance = ui(page).locator('[data-layout-k="minDist"]');
    await distance.fill('20');
    checkRoutes(await geo(page), 20);
    await page.keyboard.press(`${MOD}+z`);
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ grid: 10, minDist: 10 });
  });

  test('3.14.7 penalità di piega: più alta, meno pieghe', async ({ page }) => {
    await ortho(page, { bendPenalty: 0 });
    const loose = (await stats(page)).bends;
    const bends = ui(page).locator('[data-layout-k="bendPenalty"]');
    await bends.fill('10');
    await expect(bends).toHaveValue('10');
    const strict = (await stats(page)).bends;
    expect(strict).toBeLessThanOrEqual(loose);
    const g = await geo(page);
    expect(Object.values(g.lines).reduce((t, l) => t + l.pts.length - 2, 0)).toBe(strict);
  });

  test('3.14.8 porte: lati (verso l\'altra forma), flusso (uscite a destra, ingressi a sinistra), perimetro (attacchi distinti)', async ({ page }) => {
    const ids = await ortho(page);
    let g = await geo(page);
    // Lati: Studente sta sotto Persona, la linea esce dall'alto ed entra dal basso
    const sp = g.lines[ids['Studente-Persona']];
    expect(sp.pts[0].y).toBeCloseTo(g.nodes[ids.Studente].y, 1); expect(sp.pts.at(-1).y).toBeCloseTo(g.nodes[ids.Persona].y + 60, 1);
    await ui(page).locator('[data-layout-set="ports:flow"]').click();
    g = await geo(page);
    for (const l of Object.values(g.lines)) {
      const f = g.nodes[l.from], t = g.nodes[l.to];
      expect(l.pts[0].x).toBeCloseTo(f.x + f.w, 1); expect(l.pts.at(-1).x).toBeCloseTo(t.x, 1);
    }
    checkRoutes(g);
    await ui(page).locator('[data-layout-set="ports:perimeter"]').click();
    g = await geo(page);
    const used = {};
    for (const l of Object.values(g.lines)) for (const [id, p] of [[l.from, l.pts[0]], [l.to, l.pts.at(-1)]]) { expect(onEdge(p, g.nodes[id])).toBe(true); (used[id] ||= []).push(`${p.x},${p.y}`); }
    for (const v of Object.values(used)) expect(new Set(v).size).toBe(v.length);
    for (const l of Object.values(g.lines)) for (const s of segs(l.pts)) expect(axis(s)).toBe(true);
  });

  test('3.14.9 stile degli incroci: ponte, interruzione, nessuno, giunzione con i pallini', async ({ page }) => {
    await ortho(page);
    const jumps = async (v) => { await ui(page).locator('[aria-controls="field-choice-layout-jumps"]').click(); await page.locator(`#field-choice-layout-jumps [data-field-choice="${v}"]`).click(); };
    const hops = async () => [...new Set(Object.values((await geo(page)).lines).map(l => l.hops))];
    expect(await hops()).toEqual(['arc']);
    await expect(page.locator('.layout-junctions circle')).toHaveCount(0);
    await jumps('gap');
    expect(await hops()).toEqual(['gap']);
    await jumps('none');
    expect(await hops()).toEqual(['none']);
    // con le uscite sullo stesso lato (Flusso) le linee di una forma condividono il tronco
    await ui(page).locator('[data-layout-set="ports:flow"]').click();
    await jumps('dot');
    expect(await hops()).toEqual(['none']);
    const dots = page.locator('.layout-junctions circle');
    expect(await dots.count()).toBeGreaterThan(0);
    const g = await geo(page), j = await page.evaluate(() => T()?.layout.junctions);
    for (const p of j) {
      const through = Object.values(g.lines).filter(l => segs(l.pts).some(s => segRectDist(s, { x: p.x, y: p.y, w: 0, h: 0 }) < .5));
      expect(through.length).toBeGreaterThanOrEqual(2);
      expect(new Set(through.map(l => l.from)).size).toBe(1);
    }
    expect(await page.evaluate(() => Render.canvasSVG(App.canvas(), { svgText: true, clean: true, noBackground: true, zoom: 1 }).includes('layout-junctions'))).toBe(true);
    await jumps('arc');
    await expect(dots).toHaveCount(0);
  });

  test('3.14.10 Compatta: spazi vuoti stretti, stesso ordine e stessi allineamenti, nessuna sovrapposizione; un ⌘Z', async ({ page }) => {
    const ids = await ortho(page);
    // una forma lontana: tanto spazio vuoto
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.x += 300; o.y += 200; App.changed(); }, ids.Esame);
    const g0 = await geo(page);
    await ui(page).locator('[data-layout-op="compact"]').click();
    const g1 = await geo(page), b0 = bbox(g0), b1 = bbox(g1);
    expect(b1.w * b1.h).toBeLessThan(b0.w * b0.h * .8);
    const ns = Object.keys(g0.nodes);
    for (const a of ns) for (const b of ns) {
      if (a === b) continue;
      const A0 = g0.nodes[a], B0 = g0.nodes[b], A1 = g1.nodes[a], B1 = g1.nodes[b];
      // ordine e allineamenti conservati
      expect(Math.sign(A1.x - B1.x)).toBe(Math.sign(A0.x - B0.x)); expect(Math.sign(A1.y - B1.y)).toBe(Math.sign(A0.y - B0.y));
      // nessuna sovrapposizione
      const sep = A1.x + A1.w <= B1.x || B1.x + B1.w <= A1.x || A1.y + A1.h <= B1.y || B1.y + B1.h <= A1.y;
      expect(sep).toBe(true);
    }
    for (const n of Object.values(g1.nodes)) expect(near(n.x, 10) && near(n.y, 10)).toBe(true);
    checkRoutes(g1);
    await page.keyboard.press(`${MOD}+z`);
    expect(await geo(page)).toEqual(g0);
  });

  test('3.14.11 trascinare un tratto centrale lo sposta; i vicini restano ortogonali; ⌘Z', async ({ omni, page }) => {
    await ortho(page);
    const g0 = await geo(page);
    const id = Object.keys(g0.lines).find(k => g0.lines[k].pts.length >= 4);
    expect(id).toBeTruthy();
    await page.evaluate((id) => { App.select([id]); App.render(); }, id);
    const h = page.locator(`[data-handle="lseg"][data-id="${id}"]`).first();
    const k = +(await h.getAttribute('data-index')), [a, b] = [g0.lines[id].pts[k], g0.lines[id].pts[k + 1]], horiz = Math.abs(a.y - b.y) < .01;
    const box = await h.boundingBox(), z = await omni.zoom(), c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await omni.dragScreen(c, horiz ? { x: c.x, y: c.y + 30 * z } : { x: c.x + 30 * z, y: c.y });
    const v = (await page.evaluate((id) => App.find(id).layoutSegs, id))[k];
    expect(near(v, 10)).toBe(true);
    const pts = (await geo(page)).lines[id].pts;
    for (const s of segs(pts)) expect(axis(s)).toBe(true);
    expect(pts[0]).toEqual(g0.lines[id].pts[0]); expect(pts.at(-1)).toEqual(g0.lines[id].pts.at(-1));
    expect(segs(pts).some(([p, q]) => horiz ? Math.abs(p.y - v) < .01 && Math.abs(q.y - v) < .01 : Math.abs(p.x - v) < .01 && Math.abs(q.x - v) < .01)).toBe(true);
    await omni.cmd('z');
    expect(await geo(page)).toEqual(g0);
  });

  test('3.14.12 la cornice sposta tutto a passi di griglia; tornando a Manuale le linee ritrovano stile e salti', async ({ omni, page }) => {
    const ids = await ortho(page);
    const g0 = await geo(page);
    const hb = await page.locator('.layout-frame g.handle[data-handle="layout-move"] rect').boundingBox(), z = await omni.zoom();
    await omni.dragScreen({ x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }, { x: hb.x + hb.width / 2 + 43 * z, y: hb.y + hb.height / 2 + 27 * z }, { lateMods: ['Meta'] });
    const g1 = await geo(page);
    for (const k of Object.keys(g0.nodes)) { expect(g1.nodes[k].x).toBe(g0.nodes[k].x + 40); expect(g1.nodes[k].y).toBe(g0.nodes[k].y + 30); }
    const before = await page.evaluate((id) => { const l = App.find(id); return { lineType: l.layoutOrig?.lineType, hops: l.layoutOrig?.hops }; }, ids['Esame-Corso']);
    await page.evaluate(() => App.diagramFrom(null, 'none'));
    const l = await page.evaluate((id) => App.find(id), ids['Esame-Corso']);
    expect(l.fromPort).toBeUndefined(); expect(l.layoutOrig).toBeUndefined();
    expect(l.lineType).toBe(before.lineType); expect(l.hops).toBe(before.hops);
    // le forme restano dove sono
    expect((await geo(page)).nodes).toEqual(g1.nodes);
  });

  test('3.14.13 giunzione anche sulle linee che entrano nella stessa forma (sottoclassi verso la superclasse)', async ({ page }) => {
    const ids = await page.evaluate(() => {
      const ids = {}, mk = (k, x, y) => { const o = App.makeShape(x, y, 100, 60); o.text = k; App.addObject(o); ids[k] = o.id; return o; };
      const P = mk('Persona', 300, 100);
      for (const [k, x] of [['Studente', 100], ['Docente', 300], ['Tecnico', 500]]) { const o = mk(k, x, 300); App.addObject(App.makeLine(Model.center(o), Model.center(P), o.id, P.id)); }
      App.changed(); App.diagramFrom(null, 'orthogonal'); App.focusGroup = T().id;
      T().layout.jumps = 'dot'; App.changed(); App.select([]); App.render();
      return ids;
    });
    const g = await geo(page), ls = Object.values(g.lines);
    // tutte entrano dallo stesso punto, sul lato di sotto della superclasse
    const ends = new Set(ls.map(l => `${l.pts.at(-1).x},${l.pts.at(-1).y}`));
    expect(ends.size).toBe(1);
    expect(ls[0].pts.at(-1).y).toBeCloseTo(g.nodes[ids.Persona].y + 60, 1);
    checkRoutes(g);
    // pallini dove le linee si separano, ciascuno su linee dirette alla stessa forma
    const j = await page.evaluate(() => T()?.layout.junctions);
    expect(j.length).toBeGreaterThanOrEqual(1);
    await expect(page.locator('.layout-junctions circle')).toHaveCount(j.length);
    for (const p of j) {
      const through = ls.filter(l => segs(l.pts).some(s => segRectDist(s, { x: p.x, y: p.y, w: 0, h: 0 }) < .5));
      expect(through.length).toBeGreaterThanOrEqual(2);
      expect(new Set(through.map(l => l.to)).size).toBe(1);
    }
  });
});
