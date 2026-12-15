// 3.15 Layout automatico di un livello: stile Corsie (swimlane). Intestazioni di corsia (forme modificabili, non
// spostabili: trascinate riordinano le corsie), nodi liberi dentro la loro corsia (diagramma di attività) o sulla linea
// di vita (diagramma di sequenza), cambio di corsia trascinando, orientamento, larghezza fissa o adattiva, pool,
// intestazioni ripetute su ogni pagina.
import { test, expect, MOD } from './support/omni.mjs';

/** Livello a corsie con tre corsie (Cliente, Vendite, Logistica) e cinque nodi collegati. */
async function lanes(page, params = {}) {
  return page.evaluate((params) => {
    const L = App.diagramFrom(null, 'swimlane'); App.focusGroup = L.id;
    Object.assign(L.layout, params);
    const hs = Layout.laneList(L).flat.map(f => f.lane);
    ['Cliente', 'Vendite', 'Logistica'].forEach((t, i) => { hs[i].text = t; });
    App.changed();
    const ids = { lanes: hs.map(h => h.id) };
    const mk = (k, lane, v) => { App.select([lane.id]); App.layoutOp('add-node'); const o = App.selectedObjects()[0]; o.layoutPos.v = v; o.text = k; ids[k] = o.id; App.changed(); return o; };
    const a = mk('Ordina', hs[0], 20), b = mk('Ricevi', hs[1], 40), c = mk('Prepara', hs[1], 140), d = mk('Spedisci', hs[2], 160), e = mk('Merce', hs[0], 260);
    const line = (p, q) => { const l = App.makeLine(Model.center(p), Model.center(q), p.id, q.id); App.addObject(l, L); return l.id; };
    ids.ab = line(a, b); ids.bc = line(b, c); ids.cd = line(c, d); ids.de = line(d, e);
    App.changed(); App.select([]); App.zoom = 0.8; App.render();
    return ids;
  }, params);
}
const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
const box = (page, id) => page.evaluate((id) => { const o = App.find(id), b = Model.bbox([o], App.find); return { x: b.x, y: b.y, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2, lane: o.layoutLaneId, rot: o.rotation || 0 }; }, id);
const geo = (page) => page.evaluate(() => { const g = Layout.lanes(T()); return g && JSON.parse(JSON.stringify({ ...g, lanes: g.lanes.map(l => ({ id: l.id, body: l.body, line: l.line, pool: l.pool && l.pool.id })), pools: g.pools.map(p => ({ id: p.id, box: p.box })) })); });
const state = (page) => page.evaluate(() => JSON.stringify(App.activeLayer().objects.map(o => [o.id, o.x, o.y, o.w, o.h, o.layoutLaneId, o.layoutOrder, o.points])));
const inside = (b, r, m = 0) => b.x >= r.x - m - .01 && b.y >= r.y - m - .01 && b.x + b.w <= r.x + r.w + m + .01 && b.y + b.h <= r.y + r.h + m + .01;
const laneBody = (g, id) => g.lanes.find(l => l.id === id).body;
const orthogonal = (page, id) => page.evaluate((id) => Model.routePoints(App.find(id), App.find).every((p, i, a) => !i || Math.abs(p.x - a[i - 1].x) < .01 || Math.abs(p.y - a[i - 1].y) < .01), id);

test.describe('3.15 Layout a corsie', () => {
  // il diagramma della scena è un oggetto complesso: T() è il suo host (come un livello, con i soli membri)
  test.beforeEach(async ({ page }) => { await page.evaluate(() => { window.T = () => App.diagramHosts()[0] || null; }); });
  test('3.15.1 un oggetto a corsie ha tre corsie pronte; barra Corsie in due righe', async ({ page }) => {
    await page.evaluate(() => { const h = App.diagramFrom(null, 'swimlane'); App.focusGroup = h.id; });
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'swimlane', kind: 'activity', orient: 'vertical', sizing: 'fixed', laneSize: 200, headerSize: 40, header: 'start', routing: 'orthogonal' });
    const hs = await page.evaluate(() => Layout.laneList(T()).flat.map(f => ({ text: f.lane.text, x: f.lane.x, y: f.lane.y, w: f.lane.w, h: f.lane.h })));
    expect(hs.map(h => h.text)).toEqual(['Corsia 1', 'Corsia 2', 'Corsia 3']);
    for (let i = 0; i < 3; i++) { expect(hs[i].w).toBe(200); expect(hs[i].h).toBe(40); expect(hs[i].y).toBe(hs[0].y); if (i) expect(hs[i].x).toBe(hs[i - 1].x + 200); }
    await page.evaluate(() => { App.select([]); App.render(); });
    await expect(bar(page)).toContainText('Corsie');
    await expect(ui(page).locator('.lb-row')).toHaveCount(2);
    for (const v of ['kind:activity', 'kind:sequence', 'orient:vertical', 'orient:horizontal', 'sizing:fixed', 'sizing:adaptive', 'header:start', 'header:repeat', 'routing:orthogonal', 'routing:free']) await expect(ui(page).locator(`[data-layout-set="${v}"]`)).toHaveCount(1);
    await expect(ui(page).locator('input[type="range"][data-layout-k="laneSize"]')).toBeVisible();
    for (const o of ['lane-add', 'pool-add', 'pool-remove', 'add-node']) await expect(ui(page).locator(`[data-layout-op="${o}"]`)).toHaveCount(1);
    expect(await bar(page).evaluate(b => b.getBoundingClientRect().height)).toBeLessThan(90);
    // le corsie sono disegnate: tre corpi sotto le intestazioni
    await expect(page.locator('#content .lane-body')).toHaveCount(3);
  });

  test('3.15.2 le forme già presenti finiscono nella corsia sopra di loro, dentro il suo corpo; riapertura identica', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const ids = [];
      [[100, 200], [140, 320], [420, 260], [700, 220]].forEach(([x, y]) => { const o = App.makeShape(x, y, 90, 40); App.addObject(o); ids.push(o.id); });
      App.changed(); App.diagramFrom(null, 'swimlane'); App.focusGroup = T().id; App.select([]); App.render();
      return ids;
    });
    const hs = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.id));
    expect(hs.length).toBeGreaterThanOrEqual(2);
    const g = await geo(page);
    const lane = await Promise.all(ids.map(id => box(page, id)));
    // in ordine da sinistra a destra: la prima forma nella prima corsia, l'ultima nell'ultima
    expect(lane[0].lane).toBe(hs[0]); expect(lane[3].lane).toBe(hs.at(-1));
    for (const b of lane) expect(inside(b, laneBody(g, b.lane))).toBe(true);
    const s0 = await state(page);
    expect(await omni.reopen('corsie.oc')).toBe(true);
    expect(await state(page)).toBe(s0);
  });

  test('3.15.3 un nodo si trascina dove si vuole nella corsia; trascinato in un\'altra cambia corsia; ⌘Z', async ({ omni, page }) => {
    const ids = await lanes(page);
    const g = await geo(page), b0 = await box(page, ids.Prepara), s0 = await state(page);
    // dentro la stessa corsia: segue il puntatore lungo il flusso
    await omni.dragObj(ids.Prepara, 0, 80);
    let b1 = await box(page, ids.Prepara);
    expect(b1.lane).toBe(ids.lanes[1]);
    expect(Math.abs(b1.y - b0.y - 80)).toBeLessThanOrEqual(10);
    expect(inside(b1, laneBody(await geo(page), ids.lanes[1]))).toBe(true);
    // oltre il bordo, con il centro ancora nella corsia: resta dentro
    await omni.dragObj(ids.Prepara, 60, 0);
    b1 = await box(page, ids.Prepara);
    expect(b1.lane).toBe(ids.lanes[1]);
    expect(inside(b1, laneBody(await geo(page), ids.lanes[1]))).toBe(true);
    // nella corsia accanto: cambia ruolo, le frecce si ricalcolano
    const c = await omni.center(ids.Prepara), z = await omni.zoom();
    await omni.mouse.move(c.x, c.y); await omni.mouse.down();
    await omni.mouse.move(c.x + 60 * z, c.y, { steps: 3 }); await omni.mouse.move(c.x + 200 * z, c.y + 10 * z, { steps: 4 });
    await expect(page.locator('.lane-target-label')).toContainText('Logistica');
    await omni.mouse.up();
    await expect(page.locator('.lane-target-label')).toHaveCount(0);
    const b2 = await box(page, ids.Prepara);
    expect(b2.lane).toBe(ids.lanes[2]);
    expect(inside(b2, laneBody(await geo(page), ids.lanes[2]))).toBe(true);
    for (const l of [ids.bc, ids.cd]) expect(await orthogonal(page, l)).toBe(true);
    // la nuova corsia vale come attributo del nodo e si vede nella barra
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.Prepara);
    await expect(ui(page).locator('[data-lane-of]')).toHaveText('Corsia: Logistica');
    // un passo di annullamento per trascinamento
    for (let i = 0; i < 3; i++) await omni.cmd('z');
    expect(await state(page)).toBe(s0);
    expect(g).toEqual(await geo(page));
  });

  test('3.15.4 l\'intestazione non si sposta: trascinata riordina le corsie, che portano con sé i loro nodi; ⌘Z', async ({ omni, page }) => {
    const ids = await lanes(page);
    const s0 = await state(page), h0 = await box(page, ids.lanes[0]), n0 = await box(page, ids.Ordina);
    // trascinata oltre la terza corsia
    const c = await omni.center(ids.lanes[0]), z = await omni.zoom();
    await omni.mouse.move(c.x, c.y); await omni.mouse.down();
    await omni.mouse.move(c.x + 100 * z, c.y + 30 * z, { steps: 3 }); await omni.mouse.move(c.x + 520 * z, c.y + 30 * z, { steps: 4 });
    await expect(page.locator('.lane-insert')).toHaveCount(1);
    await omni.mouse.up();
    const order = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.id));
    expect(order).toEqual([ids.lanes[1], ids.lanes[2], ids.lanes[0]]);
    const h1 = await box(page, ids.lanes[0]), n1 = await box(page, ids.Ordina);
    expect(h1.y).toBe(h0.y); expect(h1.x).toBe(h0.x + 400);
    // il nodo segue la sua corsia, allo stesso posto dentro di essa
    expect(n1.x - h1.x).toBe(n0.x - h0.x); expect(n1.y).toBe(n0.y); expect(n1.lane).toBe(ids.lanes[0]);
    await omni.cmd('z');
    expect(await state(page)).toBe(s0);
    // un clic senza trascinare non lascia passi di annullamento
    const n = (await omni.history()).undo;
    await omni.clickObj(ids.lanes[1]);
    expect((await omni.history()).undo).toBe(n);
    expect((await box(page, ids.lanes[1])).x).toBe(h0.x + 200);
  });

  test('3.15.5 l\'intestazione si modifica come una forma: testo, colore; ridimensionata allarga solo la sua corsia', async ({ omni, page }) => {
    const ids = await lanes(page);
    await page.evaluate((id) => { const h = App.find(id); App.checkpoint(); h.text = 'Magazzino'; h.fill = { ...h.fill, type: 'solid', color: '#ffd8a8' }; h.shape = 'Rounded Rectangle'; App.changed(); }, ids.lanes[2]);
    const h = await page.evaluate((id) => JSON.parse(JSON.stringify(App.find(id))), ids.lanes[2]);
    expect(h.text).toBe('Magazzino'); expect(h.fill.color).toBe('#ffd8a8');
    // il corpo della corsia prende il colore dell'intestazione
    await expect(page.locator(`#content .lane-body[data-lane="${ids.lanes[2]}"]`)).toHaveAttribute('fill', '#ffd8a8');
    // ridimensionamento con la maniglia destra
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.lanes[1]);
    const hb = await box(page, ids.lanes[1]), z = await omni.zoom(), p = await omni.pt(hb.x + hb.w, hb.cy);
    await page.locator('[data-handle="e"]').first().waitFor();
    const handle = await page.locator('[data-handle="e"]').first().boundingBox();
    await omni.dragScreen({ x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, { x: handle.x + handle.width / 2 + 100 * z, y: handle.y + handle.height / 2 });
    expect(p).toBeTruthy();
    const ws = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.w));
    expect(ws[1]).toBeGreaterThanOrEqual(290); expect(ws[0]).toBe(200); expect(ws[2]).toBe(200);
    expect(await page.evaluate((id) => App.find(id).layoutLaneSize, ids.lanes[1])).toBe(ws[1]);
    // la corsia dopo si sposta, i suoi nodi con lei
    expect((await box(page, ids.lanes[2])).x).toBe(hb.x + ws[1]);
    expect(inside(await box(page, ids.Spedisci), laneBody(await geo(page), ids.lanes[2]))).toBe(true);
  });

  test('3.15.6 diagramma di sequenza: linee di vita, nodi sulla linea che scorrono solo lungo di essa, messaggi orizzontali', async ({ omni, page }) => {
    const ids = await lanes(page, { kind: 'sequence' });
    await expect(page.locator('#content .lane-lifeline')).toHaveCount(3);
    await expect(page.locator('#content .lane-body')).toHaveCount(0);
    await expect(ui(page).locator('[data-layout-set^="routing:"]')).toHaveCount(0);
    const g = await geo(page);
    // Prepara, chiamata da Ricevi sulla stessa linea di vita (automessaggio), è annidata mezza larghezza a destra
    for (const k of ['Ordina', 'Ricevi', 'Prepara', 'Spedisci', 'Merce']) { const b = await box(page, ids[k]), ln = g.lanes.find(l => l.id === b.lane).line; expect(b.cx).toBeCloseTo(ln.x1 + (k === 'Prepara' ? b.w / 2 : 0), 5); }
    // Ordina → Ricevi si sovrappongono lungo il flusso: messaggio orizzontale
    let pts = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), ids.ab);
    expect(pts[0].y).toBeCloseTo(pts.at(-1).y, 5);
    // una chiamata sulla stessa linea di vita (Ricevi → Prepara) esce di lato con un anello, non passa sopra i nodi
    const bc = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), ids.bc), rv = await box(page, ids.Ricevi);
    expect(bc.length).toBe(4); expect(bc[1].x).toBeGreaterThan(rv.x + rv.w); expect(bc[2].x).toBe(bc[1].x);
    // trascinato di lato e in giù: resta sulla sua linea, scende
    const b0 = await box(page, ids.Ricevi);
    await omni.dragObj(ids.Ricevi, 40, 60);
    const b1 = await box(page, ids.Ricevi);
    expect(b1.cx).toBeCloseTo(b0.cx, 5); expect(Math.abs(b1.y - b0.y - 60)).toBeLessThanOrEqual(2);
    // portato in linea con Spedisci (aggancio), il messaggio Prepara → Spedisci resta orizzontale; su un'altra linea di vita cambia partecipante
    await page.evaluate(() => { App.select([]); App.render(); });
    await omni.dragObj(ids.Prepara, 200, 0);
    const b2 = await box(page, ids.Prepara);
    expect(b2.lane).toBe(ids.lanes[2]);
    expect(b2.cx).toBeCloseTo(g.lanes[2].line.x1, 5);
    await omni.cmd('z');
    pts = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), ids.cd);
    expect(pts[0].y).toBeCloseTo(pts.at(-1).y, 5);
    // le frecce non si staccano
    expect(await page.evaluate((id) => App.laidOut(App.find(id)), ids.cd)).toBe(true);
  });

  test('3.15.7 corsie orizzontali: righe con intestazione ruotata a sinistra; tornando verticali la rotazione sparisce', async ({ page }) => {
    const ids = await lanes(page);
    await ui(page).locator('[data-layout-set="orient:horizontal"]').click();
    const hs = await Promise.all(ids.lanes.map(id => box(page, id)));
    for (let i = 0; i < 3; i++) { expect(hs[i].rot).toBe(-90); expect(hs[i].w).toBeCloseTo(40, 5); expect(hs[i].h).toBeCloseTo(200, 5); expect(hs[i].x).toBeCloseTo(hs[0].x, 5); if (i) expect(hs[i].y).toBeCloseTo(hs[i - 1].y + 200, 5); }
    const g = await geo(page);
    for (const k of ['Ordina', 'Ricevi', 'Spedisci']) { const b = await box(page, ids[k]); expect(inside(b, laneBody(g, b.lane))).toBe(true); expect(b.x).toBeGreaterThan(hs[0].x + 40); }
    for (const l of [ids.ab, ids.bc, ids.cd, ids.de]) expect(await orthogonal(page, l)).toBe(true);
    await ui(page).locator('[data-layout-set="orient:vertical"]').click();
    expect((await box(page, ids.lanes[0])).rot).toBe(0);
    expect(await page.evaluate((id) => App.find(id).layoutRotated, ids.lanes[0])).toBeUndefined();
  });

  test('3.15.8 larghezza adattiva e cursore Corsia, un ⌘Z ciascuno', async ({ omni, page }) => {
    const ids = await lanes(page);
    // due nodi affiancati nella corsia Vendite
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.layoutPos.v = 40; App.changed(); }, ids.Prepara);
    await ui(page).locator('[data-layout-set="sizing:adaptive"]').click();
    let ws = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.w));
    expect(ws[1]).toBeGreaterThanOrEqual(2 * 120 + 3 * 20); // due attività da 120 con i margini
    expect(ws[2]).toBeLessThan(200);                       // una sola attività: più stretta
    expect(ws[1]).toBeGreaterThan(ws[2]);
    const g = await geo(page);
    for (const k of ['Ricevi', 'Prepara', 'Spedisci']) { const b = await box(page, ids[k]); expect(inside(b, laneBody(g, b.lane))).toBe(true); }
    await omni.cmd('z');
    ws = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.w));
    expect(ws).toEqual([200, 200, 200]);
    await ui(page).locator('[data-layout-k="laneSize"]').fill('260');
    await expect(ui(page).locator('[data-layout-out="laneSize"]')).toHaveText('260 pt');
    ws = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.w));
    expect(ws).toEqual([260, 260, 260]);
    await omni.cmd('z');
    expect(await page.evaluate(() => T()?.layout.laneSize)).toBe(200);
  });

  test('3.15.9 pool: raggruppa le corsie selezionate sotto un contenitore; Sciogli pool; ⌘Z', async ({ omni, page }) => {
    const ids = await lanes(page);
    const s0 = await state(page);
    await page.evaluate((a) => { App.select(a); App.render(); }, [ids.lanes[1], ids.lanes[2]]);
    await ui(page).locator('[data-layout-op="pool-add"]').click();
    const pool = await page.evaluate(() => App.activeLayer().objects.find(o => o.layoutLane === 'pool'));
    expect(pool.text).toBe('Pool');
    const pb = await box(page, pool.id), v = await box(page, ids.lanes[1]), l = await box(page, ids.lanes[2]), c = await box(page, ids.lanes[0]);
    // il pool sta sopra le sue due corsie e le copre; le corsie del pool scendono di una riga, quella fuori è alta due righe
    expect(pb.x).toBe(v.x); expect(pb.w).toBe(v.w + l.w); expect(v.y).toBe(pb.y + pb.h);
    expect(c.y).toBe(pb.y); expect(c.h).toBe(pb.h + v.h);
    expect(await page.evaluate((id) => App.find(id).layoutPool, ids.lanes[1])).toBe(pool.id);
    await expect(page.locator('#content .lane-pool')).toHaveCount(1);
    await expect(ui(page).locator('[data-layout-op="pool-remove"]')).toBeEnabled();
    // trascinare il pool lo sposta con le sue corsie
    const pc = await omni.center(pool.id), z = await omni.zoom();
    await omni.dragScreen(pc, { x: pc.x - 360 * z, y: pc.y + 10 * z });
    expect(await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.text))).toEqual(['Vendite', 'Logistica', 'Cliente']);
    await omni.cmd('z');
    await page.evaluate((id) => { App.select([id]); App.render(); }, pool.id);
    await ui(page).locator('[data-layout-op="pool-remove"]').click();
    expect(await page.evaluate(() => App.activeLayer().objects.some(o => o.layoutLane === 'pool'))).toBe(false);
    expect(await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.text))).toEqual(['Cliente', 'Vendite', 'Logistica']);
    expect((await box(page, ids.lanes[1])).y).toBe(c.y);
    await omni.cmd('z'); await omni.cmd('z');
    expect(await state(page)).toBe(s0);
  });

  test('3.15.10 intestazioni ripetute su ogni pagina: copie al cambio pagina, nodi fuori dalle copie, anche nell\'esportazione', async ({ page }) => {
    const ids = await lanes(page, { length: 1200 });
    await expect(page.locator('#content .lane-repeat')).toHaveCount(0);
    await page.evaluate((id) => { const o = App.find(id); o.layoutPos.v = 640; App.changed(); }, ids.Merce);
    await ui(page).locator('[data-layout-set="header:repeat"]').click();
    const g = await geo(page);
    expect(g.strips.length).toBeGreaterThanOrEqual(1);
    await expect(page.locator('#content .lane-repeat')).toHaveCount(3 * g.strips.length);
    for (const k of ['Ordina', 'Ricevi', 'Prepara', 'Spedisci', 'Merce']) {
      const b = await box(page, ids[k]);
      for (const s of g.strips) expect(b.y + b.h <= s || b.y >= s + g.H).toBe(true);
    }
    // il foglio contiene tutte le corsie
    const c = await page.evaluate(() => ({ w: App.canvas().width, h: App.canvas().height }));
    expect(c.h).toBeGreaterThanOrEqual(g.bounds.y + g.bounds.h);
    const svg = await page.evaluate(() => Render.canvasSVG(App.canvas(), { svgText: true, clean: true, noBackground: true, zoom: 1 }));
    expect(svg).toContain('lane-repeat'); expect(svg).toContain('lane-body');
  });

  test('3.15.11 ＋ Corsia dopo la selezionata, ＋ Attività nella corsia e collegata al nodo selezionato', async ({ page }) => {
    const ids = await lanes(page);
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.lanes[0]);
    await ui(page).locator('[data-layout-op="lane-add"]').click();
    const order = await page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.text));
    expect(order).toEqual(['Cliente', 'Corsia 4', 'Vendite', 'Logistica']);
    // i nodi delle corsie spostate restano nelle loro corsie
    const g = await geo(page);
    for (const k of ['Ricevi', 'Spedisci']) { const b = await box(page, ids[k]); expect(inside(b, laneBody(g, b.lane))).toBe(true); }
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.Spedisci);
    await ui(page).locator('[data-layout-op="add-node"]').click();
    const made = await page.evaluate(() => App.selectedObjects()[0]);
    expect(made.layoutLaneId).toBe(ids.lanes[2]);
    const sp = await box(page, ids.Spedisci), nb = await box(page, made.id);
    expect(nb.y).toBeGreaterThan(sp.y + sp.h);
    expect(await page.evaluate(([a, b]) => App.activeLayer().objects.some(o => o.type === 'line' && o.from === a && o.to === b), [ids.Spedisci, made.id])).toBe(true);
    await expect(ui(page).locator('[data-lane-of]')).toHaveText('Corsia: Logistica');
  });

  test('3.15.12 la cornice sposta tutto e allarga le corsie; tornando a Manuale le intestazioni restano forme normali', async ({ omni, page }) => {
    const ids = await lanes(page);
    const h0 = await box(page, ids.lanes[0]), n0 = await box(page, ids.Ordina);
    await page.evaluate(() => { App.select([]); App.render(); });
    const edge = await page.locator('.layout-frame g.handle[data-handle="layout-move"] rect').boundingBox(), z = await omni.zoom();
    await omni.dragScreen({ x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 }, { x: edge.x + edge.width / 2 + 40 * z, y: edge.y + edge.height / 2 + 30 * z }, { lateMods: ['Meta'] });
    const h1 = await box(page, ids.lanes[0]), n1 = await box(page, ids.Ordina);
    expect(h1.x - h0.x).toBeCloseTo(40, -1); expect(h1.y - h0.y).toBeCloseTo(30, -1);
    expect(n1.x - h1.x).toBe(n0.x - h0.x); expect(n1.y - h1.y).toBe(n0.y - h0.y);
    const rz = await page.locator('[data-handle="layout-resize"]').boundingBox();
    await omni.dragScreen({ x: rz.x + rz.width / 2, y: rz.y + rz.height / 2 }, { x: rz.x + rz.width / 2 + 150 * z, y: rz.y + rz.height / 2 });
    expect(await page.evaluate(() => T()?.layout.laneSize)).toBeGreaterThan(205);
    // Manuale: le corsie spariscono, le intestazioni restano forme, le frecce tornano come prima
    await page.evaluate(() => App.diagramFrom(null, 'none'));
    await expect(page.locator('#content .lane-body')).toHaveCount(0);
    const h = await page.evaluate((id) => App.find(id), ids.lanes[0]);
    expect(h).toBeTruthy(); expect(h.rotation || 0).toBe(0);
    const l = await page.evaluate((id) => App.find(id), ids.ab);
    expect(l.fromPort).toBeUndefined(); expect(l.lineType).toBe('straight');
    // con un altro stile le intestazioni non entrano nel diagramma (si torna all'oggetto e gli si cambia stile)
    await page.evaluate(() => App.undo());
    await page.evaluate(() => App.setLayerLayout(T(), 'hierarchical'));
    expect(await page.evaluate((id) => Layout.graph(T()).ids.has(id), ids.lanes[0])).toBe(false);
    expect((await box(page, ids.lanes[0])).x).toBe(h.x);
  });

  test('3.15.13 sequenza: le attivazioni hanno magneti fitti sui lati dove arrivano i messaggi', async ({ page }) => {
    const ids = await lanes(page, { kind: 'sequence' });
    const m = await page.evaluate((id) => { const o = App.find(id); return { set: o.magnets, pts: Model.magnetPoints(o, App.find), o: { x: o.x, y: o.y, w: o.w, h: o.h } }; }, ids.Ricevi);
    expect(m.set).toBe('lr');
    expect(m.pts.length).toBeGreaterThanOrEqual(8);
    for (const p of m.pts) expect(Math.abs(p.x - m.o.x) < .01 || Math.abs(p.x - m.o.x - m.o.w) < .01).toBe(true);
    expect(new Set(m.pts.map(p => Math.round(p.y))).size).toBe(m.pts.length / 2);
    // con le corsie orizzontali: in alto e in basso
    await page.evaluate(() => { App.setLayoutParam(T(), 'orient', 'horizontal'); const l = Layout.laneList(T()).flat[0].lane; App.select([l.id]); App.layoutOp('add-node'); });
    expect(await page.evaluate(() => App.selectedObjects()[0].magnets)).toBe('tb');
  });

  test('3.15.14 sequenza: Stacca separa un\'intestazione dalle vicine, Riattacca la rimette; ⌘Z', async ({ omni, page }) => {
    const ids = await lanes(page, { kind: 'sequence' });
    const h0 = await Promise.all(ids.lanes.map(id => box(page, id))), g0 = await geo(page);
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.lanes[0]);
    const btn = ui(page).locator('[data-layout-op="lane-detach"]');
    await expect(btn).toHaveText('Stacca');
    await btn.click();
    const h1 = await Promise.all(ids.lanes.map(id => box(page, id))), g1 = await geo(page);
    // margine su entrambi i lati, la linea di vita resta al centro; le altre intestazioni non cambiano
    expect(h1[0].x).toBe(h0[0].x + 16); expect(h1[0].w).toBe(h0[0].w - 32);
    expect(g1.lanes[0].line).toEqual(g0.lanes[0].line);
    expect(h1[1]).toEqual(h0[1]); expect(h1[2]).toEqual(h0[2]);
    await expect(btn).toHaveText('Riattacca');
    // la forma dell'intestazione si può cambiare senza toccare le vicine
    await page.evaluate((id) => { const h = App.find(id); App.checkpoint(); h.shape = 'Cylinder'; App.changed(); }, ids.lanes[0]);
    await omni.cmd('z'); await omni.cmd('z');
    expect(await Promise.all(ids.lanes.map(id => box(page, id)))).toEqual(h0);
    // in un diagramma di attività il pulsante non c'è
    await ui(page).locator('[data-layout-set="kind:activity"]').click();
    await expect(ui(page).locator('[data-layout-op="lane-detach"]')).toHaveCount(0);
  });

  test('3.15.15 larghezza Fissa: il cursore cambia solo la corsia selezionata; Costante: tutte uguali', async ({ omni, page }) => {
    const ids = await lanes(page);
    const widths = () => page.evaluate(() => Layout.laneList(T()).flat.map(f => f.lane.w));
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.Ricevi); // un nodo della corsia Vendite
    const slider = ui(page).locator('[data-layout-k="laneSize"]');
    await slider.fill('300');
    expect(await widths()).toEqual([200, 300, 200]);
    expect(await page.evaluate((id) => App.find(id).layoutLaneSize, ids.lanes[1])).toBe(300);
    // il nodo resta nella sua corsia, quelli della corsia dopo si spostano con lei
    const g = await geo(page);
    for (const k of ['Ricevi', 'Spedisci']) { const b = await box(page, ids[k]); expect(inside(b, laneBody(g, b.lane))).toBe(true); }
    // selezionando un'altra corsia il cursore mostra la sua larghezza
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.lanes[0]);
    await expect(ui(page).locator('[data-layout-out="laneSize"]')).toHaveText('200 pt');
    await page.evaluate((id) => { App.select([id]); App.render(); }, ids.lanes[1]);
    await expect(ui(page).locator('[data-layout-out="laneSize"]')).toHaveText('300 pt');
    await omni.cmd('z');
    expect(await widths()).toEqual([200, 200, 200]);
    await slider.fill('300');
    // Costante: tutte uguali, il cursore le cambia tutte
    await ui(page).locator('[data-layout-set="sizing:constant"]').click();
    expect(await widths()).toEqual([200, 200, 200]);
    await slider.fill('240');
    expect(await widths()).toEqual([240, 240, 240]);
    // tornando a Fissa la corsia ritrova la sua larghezza
    await ui(page).locator('[data-layout-set="sizing:fixed"]').click();
    expect(await widths()).toEqual([240, 300, 240]);
  });

  test('3.15.16 sequenza: il messaggio resta al magnete dove lo si disegna; più messaggi non si sovrappongono', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const L = App.diagramFrom(null, 'swimlane'); App.focusGroup = L.id; L.layout.kind = 'sequence'; App.changed();
      const hs = Layout.laneList(L).flat.map(f => f.lane), ids = {};
      const mk = (k, lane) => { App.select([lane.id]); App.layoutOp('add-node'); const o = App.selectedObjects()[0]; o.h = 200; o.layoutPos.v = 20; ids[k] = o.id; App.changed(); return o; };
      mk('A', hs[0]); mk('B', hs[1]);
      App.select([]); App.render(); return ids;
    });
    const a = await box(page, ids.A), b = await box(page, ids.B);
    const ys = async (id) => page.evaluate((id) => Model.routePoints(App.find(id), App.find).map(p => p.y), id);
    // disegnate col mouse tra i lati delle due attivazioni, a 40 e a 140 pt dall'alto
    const l1 = await omni.drawLine({ x: a.x + a.w, y: a.y + 40 }, { x: b.x, y: b.y + 40 });
    const l2 = await omni.drawLine({ x: a.x + a.w, y: a.y + 140 }, { x: b.x, y: b.y + 140 });
    for (const [l, y] of [[l1, 40], [l2, 140]]) {
      const v = await ys(l.id);
      expect(v[0]).toBeCloseTo(v.at(-1), 5);
      expect(Math.abs(v[0] - a.y - y)).toBeLessThanOrEqual(6);
    }
    // a metà: si aggancia a metà, non in cima
    const l3 = await omni.drawLine({ x: a.x + a.w, y: a.y + 100 }, { x: b.x, y: b.y + 100 });
    expect(Math.abs((await ys(l3.id))[0] - a.y - 100)).toBeLessThanOrEqual(6);
    // collegate senza magnete: ciascuna al primo posto libero, mai sovrapposte
    const free = await page.evaluate((ids) => { const out = []; for (let i = 0; i < 2; i++) { const l = App.makeLine(Model.center(App.find(ids.A)), Model.center(App.find(ids.B)), ids.A, ids.B); App.addObject(l); out.push(l.id); } App.changed(); return out; }, ids);
    const all = await Promise.all([l1.id, l2.id, l3.id, ...free].map(async id => (await ys(id))[0]));
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) expect(Math.abs(all[i] - all[j])).toBeGreaterThanOrEqual(5);
    // l'attivazione di partenza si sposta: il messaggio la segue, alla stessa altezza su di essa
    await page.evaluate(() => { App.select([]); App.render(); });
    await omni.dragObj(ids.A, 0, 20);
    const a2 = await box(page, ids.A);
    expect(a2.y - a.y).toBeGreaterThan(10);
    expect(Math.abs((await ys(l2.id))[0] - a2.y - 140)).toBeLessThanOrEqual(6);
  });

  test('3.15.17 sequenza: un messaggio disegnato tra due attivazioni nasce sincrono, con la punta piena; la punta la decide il tipo', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const L = App.diagramFrom(null, 'swimlane'); App.focusGroup = L.id; L.layout.kind = 'sequence'; App.changed();
      const hs = Layout.laneList(L).flat.map(f => f.lane), ids = {};
      const mk = (k, lane) => { App.select([lane.id]); App.layoutOp('add-node'); const o = App.selectedObjects()[0]; o.h = 200; o.layoutPos.v = 20; ids[k] = o.id; App.changed(); return o; };
      mk('A', hs[0]); mk('B', hs[1]);
      App.select([]); App.render(); return ids;
    });
    const a = await box(page, ids.A), b = await box(page, ids.B);
    const l = await omni.drawLine({ x: a.x + a.w, y: a.y + 60 }, { x: b.x, y: b.y + 60 });
    expect([l.seqMsg, l.head]).toEqual(['sync', 'filledArrow']); // messaggio sincrono (sezione 34)
    // tolta a mano, la punta torna: l'aspetto segue il tipo del messaggio, come per le relazioni UML
    await page.evaluate((id) => { App.checkpoint(); App.find(id).head = 'none'; App.changed(); }, l.id);
    expect((await omni.obj(l.id)).head).toBe('filledArrow');
  });
});
