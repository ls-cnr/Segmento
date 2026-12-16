// 3.11 Layout automatico di un livello: stile Gerarchico (Sugiyama). Parametri nella barra in alto, operazioni sui nodi,
// operazioni manuali inibite nel livello automatico, gli altri livelli restano manuali.
import { test, expect, MOD } from './support/omni.mjs';

/** Crea nel livello attivo i nodi (in posizioni sparse) e le linee indicate; ritorna { nome: id }. */
async function diagram(page, names, edges, { layout = true, params = {} } = {}) {
  return page.evaluate(([names, edges, layout, params]) => {
    const ids = {};
    names.forEach((n, i) => { const o = App.makeShape(60 + ((i * 137) % 420), 60 + ((i * 89) % 300), 100, 50); o.text = n; App.addObject(o); ids[n] = o.id; });
    edges.forEach(([a, b]) => { const A = App.find(ids[a]), B = App.find(ids[b]); App.addObject(App.makeLine(Model.center(A), Model.center(B), A.id, B.id)); });
    App.changed();
    if (layout) { App.diagramFrom(null, 'hierarchical'); App.focusGroup = T().id; if (Object.keys(params).length) { T().layout = { ...T()?.layout, ...params }; App.changed(); } }
    App.select([]);
    return ids;
  }, [names, edges, layout, params]);
}
const box = (page, id) => page.evaluate((id) => { const o = App.find(id); return { x: o.x, y: o.y, w: o.w, h: o.h, cx: o.x + o.w / 2, cy: o.y + o.h / 2 }; }, id);
const boxes = async (page, ids) => Object.fromEntries(await Promise.all(Object.entries(ids).map(async ([k, id]) => [k, await box(page, id)])));
/** Livello di ogni nodo (indice della riga) lungo l'asse indicato. */
function ranksOf(b, axis = 'cy') { const vals = [...new Set(Object.values(b).map(v => Math.round(v[axis])))].sort((p, q) => p - q); return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, vals.indexOf(Math.round(v[axis]))])); }
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const lineOf = (page, from, to) => page.evaluate(([f, t]) => App.canvas().layers.flatMap(l => l.objects).find(o => o.type === 'line' && o.from === f && o.to === t), [from, to]);
const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
const TREE = [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E']];

test.describe('3.11 Layout gerarchico', () => {
  // il diagramma della scena è un oggetto complesso: T() è il suo host (come un livello, con i soli membri)
  test.beforeEach(async ({ page }) => { await page.evaluate(() => { window.T = () => App.diagramHosts()[0] || null; }); });
  test('3.11.1 i livelli non hanno layout: il diagramma è un oggetto complesso, la barra compare lavorando su di esso', async ({ omni, page }) => {
    await diagram(page, ['A', 'B'], [['A', 'B']], { layout: false });
    await expect(bar(page)).toBeHidden();
    // nel riquadro Livello non c'è più la scelta del layout
    await page.evaluate(() => ModernUI.selectEntity('layer', App.activeLayer().id));
    await expect(page.locator('#inspector [data-pane="layer-props"]')).toBeVisible();
    await expect(page.locator('[data-layer-layout], [data-layer-layout-hint]')).toHaveCount(0);
    // A molle e Circolare sono stati tolti; Pila e Griglia non sono ancora disponibili
    const types = await page.evaluate(() => ({ all: Layout.TYPES.map(t => t[0]), ready: Layout.READY }));
    for (const v of ['force', 'circular']) expect(types.all).not.toContain(v);
    expect(types.ready).not.toContain('stack');
    await page.evaluate(() => { ModernUI.resetSelectionView(); App.diagramFrom(null, 'hierarchical'); App.select([]); });
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'hierarchical', direction: 'TB', rankSep: 60, nodeSep: 40, ranking: 'simplex', align: 'center', cycles: 'greedy' });
    expect(await page.evaluate(() => App.activeLayer().layout)).toBeUndefined();
    // niente selezionato: niente barra; selezionato l'oggetto (o entrandoci) la barra c'è
    await expect(bar(page)).toBeHidden();
    await page.evaluate(() => { App.select(T().objects.map(o => o.id), false, { raw: true }); App.render(); });
    await expect(bar(page)).toBeVisible();
    await expect(bar(page)).toContainText('Gerarchico');
    await page.evaluate(() => App.convertDiagram(T()));
    expect(await page.evaluate(() => T())).toBeNull();
    await expect(bar(page)).toBeHidden();
  });

  test('3.11.2 albero dall\'alto in basso: livelli, distanze, genitore centrato sui figli, nessuna sovrapposizione', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E'], TREE);
    const b = await boxes(page, ids), r = ranksOf(b);
    expect(r).toEqual({ A: 0, B: 1, C: 1, D: 2, E: 2 });
    expect(b.B.y - (b.A.y + b.A.h)).toBeCloseTo(60, 0);                 // distanza tra livelli
    expect(Math.abs(b.C.x - b.B.x) - 100).toBeGreaterThanOrEqual(40 - .5); // distanza tra nodi
    expect(b.B.cx).toBeCloseTo((b.D.cx + b.E.cx) / 2, 0);               // B centrato sui figli
    expect(b.A.cx).toBeCloseTo((Math.min(b.B.cx, b.C.cx) + Math.max(b.B.cx, b.C.cx)) / 2, 0);
    const all = Object.values(b);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i], all[j])).toBe(false);
  });

  test('3.11.3 direzione del flusso: basso-alto, sinistra-destra, destra-sinistra', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['B', 'C']]);
    await ui(page).locator('[data-layout-set="direction:BT"]').click();
    let b = await boxes(page, ids);
    expect(b.A.y).toBeGreaterThan(b.B.y); expect(b.B.y).toBeGreaterThan(b.C.y);
    await ui(page).locator('[data-layout-set="direction:LR"]').click();
    b = await boxes(page, ids);
    expect(b.B.x - (b.A.x + b.A.w)).toBeCloseTo(60, 0); expect(b.A.cy).toBeCloseTo(b.B.cy, 0);
    await ui(page).locator('[data-layout-set="direction:RL"]').click();
    b = await boxes(page, ids);
    expect(b.A.x).toBeGreaterThan(b.B.x); expect(b.B.x).toBeGreaterThan(b.C.x);
    await expect(ui(page).locator('[data-layout-set="direction:RL"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('3.11.4 distanza tra livelli e tra nodi con i cursori della barra', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['A', 'C']]);
    await expect(ui(page).locator('input[type="range"][data-layout-k="rankSep"]')).toBeVisible();
    await ui(page).locator('[data-layout-k="rankSep"]').fill('100');
    await ui(page).locator('[data-layout-k="nodeSep"]').fill('16');
    await expect(ui(page).locator('[data-layout-out="rankSep"]')).toHaveText('100 pt');
    const b = await boxes(page, ids);
    expect(b.B.y - (b.A.y + b.A.h)).toBeCloseTo(100, 0);
    expect(Math.abs(b.C.x - b.B.x) - 100).toBeCloseTo(16, 0);
    await page.keyboard.press(`${MOD}+z`);
    expect(await page.evaluate(() => T()?.layout.nodeSep)).toBe(40);
    await expect(ui(page).locator('[data-layout-out="nodeSep"]')).toHaveText('40 pt');
    // trascinando il cursore il diagramma segue dal vivo; tutto il trascinamento è un solo passo di ⌘Z
    const undo0 = await page.evaluate(() => Model.History.undo.length);
    const rb = await ui(page).locator('[data-layout-k="rankSep"]').boundingBox();
    await page.mouse.move(rb.x + rb.width * 0.4, rb.y + rb.height / 2); await page.mouse.down();
    const ys = [];
    for (const f of [0.6, 0.8, 0.95]) { await page.mouse.move(rb.x + rb.width * f, rb.y + rb.height / 2, { steps: 3 }); ys.push((await box(page, ids.B)).y); }
    await page.mouse.up();
    expect(ys[1]).toBeGreaterThan(ys[0]); expect(ys[2]).toBeGreaterThan(ys[1]);
    expect(await page.evaluate(() => T()?.layout.rankSep)).toBeGreaterThan(200);
    expect(await page.evaluate(() => Model.History.undo.length)).toBe(undo0 + 1);
    await page.keyboard.press(`${MOD}+z`);
    expect(await page.evaluate(() => T()?.layout.rankSep)).toBe(100);
  });

  test('3.11.5 livelli: frecce il più corte possibile, nessuna scelta nella barra', async ({ page }) => {
    // A→B→C→D è la catena lunga; E è una foglia di A; S è una seconda radice che punta a C
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E', 'S'], [['A', 'B'], ['B', 'C'], ['C', 'D'], ['A', 'E'], ['S', 'C']]);
    await expect(ui(page).locator('[data-layout-k="ranking"]')).toHaveCount(0);
    await expect(bar(page)).not.toContainText('Livelli');
    const r = ranksOf(await boxes(page, ids));
    expect(r.A).toBe(0); expect(r.E).toBe(1); expect(r.S, 'la radice S scende accanto a suo figlio').toBe(r.C - 1);
    const len = (r) => [['A', 'B'], ['B', 'C'], ['C', 'D'], ['A', 'E'], ['S', 'C']].reduce((t, [a, b]) => t + r[b] - r[a], 0);
    expect(len(r)).toBe(5);   // ogni freccia lunga un solo livello
  });

  test('3.11.6 allineamento nel livello: centro, sinistra, destra', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['A', 'C']]);
    await page.evaluate((id) => { App.find(id).w = 240; App.changed(); }, ids.A);
    for (const v of ['left', 'center', 'right']) {   // icone, non scritte
      const b = ui(page).locator(`[data-layout-set="align:${v}"]`);
      await expect(b.locator('svg')).toHaveCount(1); await expect(b).toHaveText(''); await expect(b).toHaveAttribute('title', /Genitore/);
    }
    await ui(page).locator('[data-layout-set="align:left"]').click();
    let b = await boxes(page, ids);
    expect(Math.min(b.B.x, b.C.x)).toBeCloseTo(b.A.x, 0);
    await ui(page).locator('[data-layout-set="align:right"]').click();
    b = await boxes(page, ids);
    expect(Math.max(b.B.x + b.B.w, b.C.x + b.C.w)).toBeCloseTo(b.A.x + b.A.w, 0);
    await ui(page).locator('[data-layout-set="align:center"]').click();
    b = await boxes(page, ids);
    expect((Math.min(b.B.x, b.C.x) + Math.max(b.B.x + b.B.w, b.C.x + b.C.w)) / 2).toBeCloseTo(b.A.cx, 0);
  });

  test('3.11.7 cicli: le frecce che tornano indietro non rompono la gerarchia', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['B', 'C'], ['C', 'A']]);
    let r = ranksOf(await boxes(page, ids));
    expect(r).toEqual({ A: 0, B: 1, C: 2 });
    // la freccia di ritorno C→A attraversa un livello: si piega
    expect((await lineOf(page, ids.C, ids.A)).points.length).toBe(3);
  });

  test('3.11.8 le linee lunghe si piegano tra i nodi; gli incroci si riducono', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['B', 'C'], ['A', 'C']]);
    const l = await lineOf(page, ids.A, ids.C);
    expect(l.points.length).toBe(3);
    const b = await boxes(page, ids), bend = l.points[1];
    expect(bend.y).toBeCloseTo(b.B.cy, 0);
    expect(overlap({ x: bend.x - 1, y: bend.y - 1, w: 2, h: 2 }, b.B)).toBe(false);
    // P1→C2, P2→C1: i figli si scambiano per non incrociare le linee
    const k = await page.evaluate(() => { App.activeLayer().objects = []; App.changed(); return true; });
    expect(k).toBe(true);
    const ids2 = await diagram(page, ['P1', 'P2', 'C1', 'C2'], [['P1', 'C2'], ['P2', 'C1']]);
    const b2 = await boxes(page, ids2);
    expect(Math.sign(b2.P1.x - b2.P2.x)).toBe(Math.sign(b2.C2.x - b2.C1.x));
  });

  test('3.11.9 nodo, figlio e fratello dalla barra, senza entrare nel testo', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B'], [['A', 'B']]);
    await expect(ui(page).locator('[data-layout-op="add-child"]')).toBeDisabled();
    await page.evaluate((id) => App.select([id]), ids.B);
    await ui(page).locator('[data-layout-op="add-child"]').click();
    // il nuovo nodo è selezionato, non in modifica: la barra resta e si continua con la struttura
    await expect(page.locator('#text-editor')).toBeHidden();
    await expect(bar(page)).toBeVisible();
    const child = await page.evaluate(() => App.selection[0]);
    expect(await lineOf(page, ids.B, child)).toBeTruthy();
    await ui(page).locator('[data-layout-op="add-child"]').click();   // subito un nipote
    const grand = await page.evaluate(() => App.selection[0]);
    expect(await lineOf(page, child, grand)).toBeTruthy();
    let b = await boxes(page, { ...ids, F: child, N: grand });
    expect(ranksOf(b)).toEqual({ A: 0, B: 1, F: 2, N: 3 });
    // stile copiato dal nodo di partenza
    expect(await page.evaluate(([a, b]) => [App.find(a).w, App.find(a).h], [grand, ids.B])).toEqual([100, 50]);
    await page.evaluate((id) => App.select([id]), ids.B);
    await ui(page).locator('[data-layout-op="add-sibling"]').click();
    const sib = await page.evaluate(() => App.selection[0]);
    expect(await lineOf(page, ids.A, sib)).toBeTruthy();
    b = await boxes(page, { ...ids, S: sib });
    expect(ranksOf(b).S).toBe(1); expect(b.S.x).toBeGreaterThan(b.B.x);   // subito a destra di B
    // una sola radice: niente «＋ Nodo», e la radice non ha fratelli
    await expect(ui(page).locator('[data-layout-op="add-node"]')).toHaveCount(0);
    await page.evaluate((id) => App.select([id]), ids.A);
    await expect(ui(page).locator('[data-layout-op="add-sibling"]')).toBeDisabled();
    await expect(page.locator('#text-editor')).toBeHidden();
    for (let i = 0; i < 3; i++) await omni.cmd('z');   // fratello, nipote, figlio: un passo ciascuno
    expect(await page.evaluate(() => App.activeLayer().objects.length)).toBe(3);
  });

  test('3.11.10 niente Promuovi e Retrocedi: i livelli li decide la struttura', async ({ page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['B', 'C']]);
    await page.evaluate((id) => App.select([id]), ids.C);
    for (const o of ['promote', 'demote']) await expect(ui(page).locator(`[data-layout-op="${o}"]`)).toHaveCount(0);
    await expect(ui(page).locator('.lb-row', { hasText: /Promuovi|Retrocedi/ })).toHaveCount(0);
    // un vecchio spostamento di livello rimasto su un nodo non conta più
    await page.evaluate((id) => { App.find(id).layoutRankShift = 2; App.changed(); }, ids.C);
    const r = ranksOf(await boxes(page, ids));
    expect([r.A, r.B, r.C]).toEqual([0, 1, 2]);
  });

  test('3.11.11 collassa ed espandi un sotto-albero, con il badge dei nodi nascosti', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E'], TREE);
    await page.evaluate((id) => App.select([id]), ids.B);
    await ui(page).locator('[data-layout-op="collapse"]').click();
    expect(await page.evaluate(([d, e]) => [App.find(d).layoutHidden, App.find(e).layoutHidden], [ids.D, ids.E])).toEqual([true, true]);
    await expect(omni.svg(ids.D)).toHaveCount(0);
    await expect(page.locator('.layout-badge text')).toHaveText('+2');
    await expect(ui(page).locator('[data-layout-op="collapse"]')).toContainText('Espandi');
    // ⌘A non seleziona i nascosti
    await page.evaluate(() => App.selectAll());
    expect(await page.evaluate(() => App.selection.length)).toBe(5 - 2 + 4 - 2);
    // il resto si ricompone senza i nascosti
    const r = ranksOf(await boxes(page, { A: ids.A, B: ids.B, C: ids.C }));
    expect(r).toEqual({ A: 0, B: 1, C: 1 });
    // clic sul badge (con il nodo ancora selezionato: la cornice di selezione non lo copre)
    const bb = await page.locator('.layout-badge circle').boundingBox();
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await expect(omni.svg(ids.D)).toHaveCount(1);
    expect(await page.evaluate((id) => App.find(id).layoutCollapsed, ids.B)).toBeUndefined();
  });

  test('3.11.13 nel livello automatico i nodi non si spostano a mano; gli altri livelli sì', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B'], [['A', 'B']]);
    await page.evaluate(([a, b]) => App.select([a, b]), [ids.A, ids.B]);
    await expect.poll(() => omni.panes()).not.toContain('align');      // niente Allinea e distribuisci
    await page.evaluate(() => App.select([]));
    const b0 = await box(page, ids.B);
    await omni.dragObj(ids.B, 120, 80);
    expect(await box(page, ids.B)).toEqual(b0);
    await page.evaluate((id) => App.select([id]), ids.B);
    await omni.key('ArrowRight');
    expect(await box(page, ids.B)).toEqual(b0);
    await page.evaluate(() => UI.parts.applyGeo('x', 400));       // anche il campo X: il layout lo rimette al suo posto
    expect((await box(page, ids.B)).x).toBeCloseTo(b0.x, 0);
    // ingrandire un nodo ricompone il livello
    await page.evaluate((id) => { App.checkpoint(); App.find(id).h = 120; App.changed(); }, ids.A);
    expect((await box(page, ids.B)).y).toBeCloseTo(b0.y + 70, 0);
    // un altro livello resta manuale
    const free = await page.evaluate(() => { const l = Model.newLayer('Manuale'); App.canvas().layers.unshift(l); const o = App.makeShape(600, 500, 80, 40); App.addObject(o, l); App.changed(); return o.id; });
    const f0 = await box(page, free);
    await omni.dragObj(free, 50, 30);
    expect((await box(page, free)).x).toBeGreaterThan(f0.x + 30);
  });

  test('3.11.14 salvataggio; tornando a Manuale i nodi nascosti ricompaiono', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E'], TREE, { params: { direction: 'LR', ranking: 'longest' } });
    await page.evaluate((id) => { App.select([id]); App.layoutOp('collapse'); }, ids.B);
    expect(await omni.reopen('layout.oc')).toBe(true);
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'hierarchical', direction: 'LR', ranking: 'longest' });
    expect(await page.evaluate((id) => App.find(id).layoutHidden, ids.D)).toBe(true);
    await page.evaluate(() => App.diagramFrom(null, 'none'));
    expect(await page.evaluate((id) => App.find(id).layoutHidden, ids.D)).toBeUndefined();
    await expect(bar(page)).toBeHidden();
  });

  test('3.11.15 parametri nell\'inspector, operazioni nella barra; niente Cicli né Scambia; spiegazioni nei tooltip', async ({ page }) => {
    await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['A', 'C']]);
    await expect(ui(page).locator('[data-layout-k="cycles"]')).toHaveCount(0);
    await expect(ui(page).locator('[data-layout-op="swap"]')).toHaveCount(0);
    await expect(ui(page).locator('[data-layout-hint]')).toHaveCount(0);
    // i parametri (Direzione, distanze, Allinea) stanno nell'inspector, nella sezione «Parametri del layout»
    const params = page.locator('#inspector #layout-params');
    await expect(params).toBeVisible();
    await expect(params).toContainText('Parametri del layout');
    await expect(params.locator('[data-layout-set^="direction:"]')).toHaveCount(4);
    await expect(params.locator('[data-layout-set^="align:"]')).toHaveCount(3);
    await expect(params.locator('[data-layout-k="rankSep"]')).toHaveCount(1);
    await expect(params.locator('[data-layout-op]')).toHaveCount(0);
    // nella barra in alto restano le operazioni, in ordine
    const order = await bar(page).evaluate(r => [...r.querySelectorAll('[data-layout-set], [data-layout-k], [data-layout-op]')].map(e => e.dataset.layoutOp || 'param'));
    expect(order).toEqual(['add-child', 'add-sibling', 'collapse', 'mermaid']);
    // le spiegazioni restano nei tooltip
    await expect(ui(page).locator('[data-layout-op="add-child"]')).toHaveAttribute('title', /figlio/);
    await expect(ui(page).locator('.lb-title')).toHaveAttribute('title', /con ⌥ suo fratello/);
    // la barra sta in due righe anche alla larghezza della finestra di prova
    const h = await bar(page).evaluate(b => b.getBoundingClientRect().height);
    expect(h).toBeLessThan(90);
  });

  test('3.11.16 la cornice del diagramma: sposta tutto e allarga le distanze', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E'], TREE);
    const move = page.locator('[data-handle="layout-move"]').first(), size = page.locator('rect[data-handle="layout-resize"]');
    await expect(move).toBeVisible(); await expect(size).toBeVisible();
    const b0 = await boxes(page, ids), z = await omni.zoom();
    // si afferra il bordo sinistro della cornice (l'angolo in alto può stare sotto la barra)
    const fr = await page.locator('.layout-frame > rect').first().boundingBox();
    let h = { x: fr.x - 6, y: fr.y + fr.height / 2 - 6, width: 12, height: 12 };
    await omni.dragScreen({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 + 150 * z, y: h.y + h.height / 2 + 90 * z });
    let b = await boxes(page, ids);
    for (const k of Object.keys(ids)) { expect(b[k].x - b0[k].x).toBeCloseTo(150, 0); expect(b[k].y - b0[k].y).toBeCloseTo(90, 0); }
    // allargando la cornice crescono le distanze; l'angolo in alto a sinistra resta fermo
    h = await size.boundingBox();
    await omni.dragScreen({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 + 120 * z, y: h.y + h.height / 2 + 80 * z });
    const L = await page.evaluate(() => T()?.layout);
    expect(L.rankSep).toBeCloseTo(100, -1); expect(L.nodeSep).toBeGreaterThan(40);
    const b2 = await boxes(page, ids);
    expect(Math.min(...Object.values(b2).map(v => v.x))).toBeCloseTo(Math.min(...Object.values(b).map(v => v.x)), 0);
    expect(b2.A.y).toBeCloseTo(b.A.y, 0);
    const span = (bb) => Math.max(...Object.values(bb).map(v => v.y + v.h)) - Math.min(...Object.values(bb).map(v => v.y));
    expect(span(b2) - span(b)).toBeCloseTo(80, -1);
    // con ⌥ si ridimensionano anche i nodi, in proporzione
    const L2 = await page.evaluate(() => ({ ...T()?.layout }));
    h = await size.boundingBox();
    await omni.dragScreen({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 + 100 * z, y: h.y + h.height / 2 + 60 * z }, { lateMods: ['Alt'] });
    const b3 = await boxes(page, ids);
    expect(b3.A.w).toBeGreaterThan(110); expect(b3.A.h).toBeGreaterThan(55);
    expect(b3.A.w / 100).toBeCloseTo(b3.D.w / 100, 2);                     // tutti i nodi con la stessa scala
    const L3 = await page.evaluate(() => T()?.layout);
    expect(L3.rankSep / L2.rankSep).toBeCloseTo(b3.A.h / 50, 1);
    expect(span(b3) / span(b2)).toBeCloseTo(b3.A.h / 50, 1);
    await omni.cmd('z');
    expect((await boxes(page, ids)).A.w).toBe(100);
    await omni.cmd('z'); await omni.cmd('z');
    expect(await boxes(page, ids)).toEqual(b0);
  });

  test('3.11.17 trascinare un nodo su un altro lo rende suo figlio', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C', 'D', 'E'], TREE);
    const lineE = (await lineOf(page, ids.B, ids.E)).id;
    // E (figlio di B) su C
    const c = await omni.center(ids.C), e = await omni.center(ids.E);
    await omni.dragScreen(e, c);
    expect(await page.evaluate((id) => App.find(id).from, lineE)).toBe(ids.C);
    let r = ranksOf(await boxes(page, ids));
    expect(r.E).toBe(2);
    let b = await boxes(page, ids);
    expect(b.E.cx).toBeCloseTo(b.C.cx, 0);                     // unico figlio, centrato sotto C
    // un nodo non può finire sotto un suo discendente: B su D non cambia nulla
    const before = await page.evaluate(() => JSON.stringify(App.activeLayer().objects));
    await omni.dragScreen(await omni.center(ids.B), await omni.center(ids.D));
    expect(await page.evaluate(() => JSON.stringify(App.activeLayer().objects))).toBe(before);
    // ⌘Z riporta E sotto B
    await page.evaluate(() => App.select([]));
    await omni.cmd('z');
    expect(await page.evaluate((id) => App.find(id).from, lineE)).toBe(ids.B);
    // con ⌥ diventa fratello: D su C → figlio di A, subito a destra di C; la scritta cambia appena si preme ⌥
    const d = await omni.center(ids.D), c2 = await omni.center(ids.C);
    await page.mouse.move(d.x, d.y); await page.mouse.down();
    await page.mouse.move(c2.x, c2.y, { steps: 6 });
    await expect(page.locator('#overlay text, svg text').filter({ hasText: 'diventa figlio' })).toHaveCount(1);
    await page.keyboard.down('Alt');
    await expect(page.locator('#overlay text, svg text').filter({ hasText: 'diventa fratello' })).toHaveCount(1);
    await page.mouse.up(); await page.keyboard.up('Alt');
    const lineD = await page.evaluate((id) => App.canvas().layers.flatMap(l => l.objects).find(o => o.type === 'line' && o.to === id), ids.D);
    expect(lineD.from).toBe(ids.A);
    b = await boxes(page, ids);
    expect(ranksOf(b).D).toBe(1); expect(b.D.x).toBeGreaterThan(b.C.x);
    const order = await page.evaluate(([b, c, d]) => [b, c, d].map(id => App.find(id).layoutOrder), [ids.B, ids.C, ids.D]);
    expect(order[2]).toBe(order[1] + 1);
    await omni.cmd('z');
    expect(await page.evaluate((id) => App.canvas().layers.flatMap(l => l.objects).find(o => o.type === 'line' && o.to === id).from, ids.D)).toBe(ids.B);
    // una radice trascinata su un nodo riceve una nuova linea
    const root = await page.evaluate(() => { const o = App.makeShape(700, 60, 100, 50); o.text = 'R'; App.addObject(o); App.changed(); return o.id; });
    // una forma libera (fuori dall'oggetto) lasciata su un nodo entra nell'oggetto come sua figlia; mentre la si trascina compare «diventa figlio»
    const steps = await page.evaluate(() => Model.History.undo.length);
    const rc = await omni.center(root), dc = await omni.center(ids.D);
    await page.mouse.move(rc.x, rc.y); await page.mouse.down();
    await page.mouse.move(dc.x, dc.y, { steps: 8 });
    await expect(page.locator('#overlay text').filter({ hasText: 'diventa figlio' })).toHaveCount(1);
    await page.mouse.up();
    await expect(page.locator('#overlay text').filter({ hasText: 'diventa figlio' })).toHaveCount(0);
    expect(await lineOf(page, ids.D, root)).toBeTruthy();
    expect(await page.evaluate((id) => App.find(id).group, root)).toBe(await page.evaluate(() => T().id));
    expect(ranksOf(await boxes(page, { ...ids, R: root })).R).toBe(3);
    expect(await page.evaluate(() => Model.History.undo.length), 'un solo passo di Annulla').toBe(steps + 1);
    await omni.cmd('z');
    expect(await lineOf(page, ids.D, root)).toBeFalsy();
    expect(await page.evaluate((id) => App.find(id).group, root)).toBeFalsy();
  });

  test('3.11.18 le frecce del layout si selezionano ma non si scollegano', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['A', 'C']]);
    const line = await lineOf(page, ids.A, ids.B);
    await page.evaluate((id) => App.select([id]), line.id);
    expect(await page.evaluate(() => App.selection.length)).toBe(1);
    await expect(page.locator(`[data-handle="pt"][data-id="${line.id}"]`)).toHaveCount(0);   // niente maniglie dei capi
    // trascinare il capo sulla tela non lo stacca
    const end = await page.evaluate((id) => { const o = App.find(id), r = Model.routePoints(o, App.find); return r[r.length - 1]; }, line.id);
    await omni.drag(end.x, end.y, end.x + 150, end.y + 120);
    expect(await page.evaluate((id) => [App.find(id).from, App.find(id).to], line.id)).toEqual([ids.A, ids.B]);
    // Connessioni: «Stacca» disattivato; anche il comando diretto non fa nulla
    await page.evaluate((id) => App.select([id]), line.id);
    await omni.openPane('line-connections');
    await expect.poll(async () => (await omni.barState('line.detachFrom')).enabled).toBe(false);
    await expect.poll(async () => (await omni.barState('line.detachTo')).enabled).toBe(false);
    await page.evaluate((id) => { App.detachEnd(App.find(id), 0); App.detachEnd(App.find(id), 1); App.changed(); }, line.id);
    expect(await page.evaluate((id) => [App.find(id).from, App.find(id).to], line.id)).toEqual([ids.A, ids.B]);
  });

  test('3.11.19 spostando la cornice compaiono le guide e il diagramma si aggancia', async ({ omni, page }) => {
    const ids = await diagram(page, ['A', 'B', 'C'], [['A', 'B'], ['A', 'C']]);
    const free = await page.evaluate(() => { const l = Model.newLayer('Altro'); App.canvas().layers.unshift(l); const o = App.makeShape(560, 520, 80, 40); App.addObject(o, l); App.changed(); App.select([]); App.setActiveLayer ? App.setActiveLayer(App.canvas().layers[1].id) : null; return o.id; });
    await page.evaluate(() => App.select([]));
    // si lavora sul livello del diagramma
    await page.evaluate((id) => App.select([id]), ids.A); await page.evaluate(() => App.select([]));
    const bb0 = await page.evaluate(() => Layout.bounds(T()));
    const fr = await page.locator('.layout-frame > rect').first().boundingBox(), z = await omni.zoom();
    const start = { x: fr.x - 6 + 6, y: fr.y + fr.height / 2 };
    // porta il bordo sinistro del diagramma a 3 pt dal bordo sinistro della forma libera (x = 560)
    const dx = 560 + 3 - bb0.x;
    await page.mouse.move(start.x, start.y); await page.mouse.down();
    await page.mouse.move(start.x + dx * z / 2, start.y + 20 * z, { steps: 4 });
    await page.mouse.move(start.x + dx * z, start.y + 40 * z, { steps: 4 });
    expect(await page.evaluate(() => (App.smartGuides || []).length)).toBeGreaterThan(0);
    await expect(page.locator('#overlay line, svg line').first()).toBeAttached();
    await page.mouse.up();
    const bb1 = await page.evaluate(() => Layout.bounds(T()));
    expect(bb1.x).toBeCloseTo(560, 0);                      // agganciato al bordo della forma
    expect(await page.evaluate(() => App.smartGuides)).toBeFalsy();
    // con ⌘ niente aggancio
    await omni.cmd('z');
    await page.mouse.move(start.x, start.y); await page.mouse.down();
    await page.keyboard.down('Meta'); await page.keyboard.down('Control');
    await page.mouse.move(start.x + dx * z, start.y + 40 * z, { steps: 6 });
    await page.mouse.up(); await page.keyboard.up('Meta'); await page.keyboard.up('Control');
    expect((await page.evaluate(() => Layout.bounds(T()))).x).toBeCloseTo(563, 0);
  });
});
