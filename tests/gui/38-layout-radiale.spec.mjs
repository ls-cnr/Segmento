// 3.12 Layout automatico di un livello: stile Radiale. Radice al centro, gli altri nodi su anelli concentrici;
// parametri (ampiezza, testo, raggio, separazione, rotazione) e operazioni (radice, ramo sull'asse) nella barra in alto.
import { test, expect, MOD } from './support/omni.mjs';

// R → A, B, C; A → A1, A2; B → B1, B2; C → C1; A1 → A11
const TREE = [['R', 'A'], ['R', 'B'], ['R', 'C'], ['A', 'A1'], ['A', 'A2'], ['B', 'B1'], ['B', 'B2'], ['C', 'C1'], ['A1', 'A11']];
const NAMES = ['R', 'A', 'B', 'C', 'A1', 'A2', 'B1', 'B2', 'C1', 'A11'];

/** Crea nel livello attivo i nodi (in posizioni sparse) e le linee; applica il layout radiale; ritorna { nome: id }. */
async function radial(page, names = NAMES, edges = TREE, params = {}) {
  return page.evaluate(([names, edges, params]) => {
    const ids = {};
    names.forEach((n, i) => { const o = App.makeShape(60 + ((i * 137) % 420), 60 + ((i * 89) % 300), 70, 30); o.text = n; App.addObject(o); ids[n] = o.id; });
    edges.forEach(([a, b]) => { const A = App.find(ids[a]), B = App.find(ids[b]); App.addObject(App.makeLine(Model.center(A), Model.center(B), A.id, B.id)); });
    App.changed();
    App.diagramFrom(null, 'radial'); App.focusGroup = T().id;
    if (Object.keys(params).length) { Object.assign(T()?.layout, params); App.changed(); }
    App.select([]);
    return ids;
  }, [names, edges, params]);
}
const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
/** Centro, distanza dal centro del diagramma e angolo (gradi, in senso orario da ore 12) di ogni nodo. */
const polar = (page, ids, centreId) => page.evaluate(([ids, c]) => {
  const C = Model.center(App.find(ids[c]));
  return Object.fromEntries(Object.entries(ids).map(([k, id]) => {
    const p = Model.center(App.find(id)), dx = p.x - C.x, dy = p.y - C.y;
    return [k, { x: p.x, y: p.y, r: Math.hypot(dx, dy), a: (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, rot: App.find(id).rotation || 0 }];
  }));
}, [ids, centreId]);
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const angDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

test.describe('3.12 Layout radiale', () => {
  // il diagramma della scena è un oggetto complesso: T() è il suo host (come un livello, con i soli membri)
  test.beforeEach(async ({ page }) => { await page.evaluate(() => { window.T = () => App.diagramHosts()[0] || null; }); });
  test('3.12.1 si sceglie nel riquadro Livello; barra Radiale in due righe', async ({ page }) => {
    await radial(page);
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'radial', radius: 140, span: 360, gap: 6, rotation: 0, text: 'horizontal' });
    await expect(bar(page)).toBeVisible();
    await expect(bar(page)).toContainText('Radiale');
    await expect(ui(page).locator('.lb-row')).toHaveCount(2);
    await expect(ui(page).locator('input[type="range"][data-layout-k="radius"]')).toBeVisible();
    await expect(ui(page).locator('input[type="range"][data-layout-k="gap"]')).toBeVisible();
    await expect(ui(page).locator('[aria-controls="field-angle-layout-k-rotation"]')).toBeVisible();
    await expect(ui(page).locator('[data-layout-op="promote"]')).toHaveCount(0);   // i livelli sono gli anelli
    // passando a Gerarchico ognuno riparte dai suoi valori; il posto del diagramma resta
    const origin = await page.evaluate(() => T()?.layout.origin);
    await page.evaluate(() => App.setLayerLayout(T(), 'hierarchical'));
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'hierarchical', rankSep: 60, origin });
    expect(await page.evaluate(() => T()?.layout.radius)).toBeUndefined();
  });

  test('3.12.2 radice al centro, figli sul primo anello, nipoti più fuori, nessuna sovrapposizione', async ({ page }) => {
    const ids = await radial(page);
    expect(await page.evaluate(() => Layout.rootOf(T()).text)).toBe('R');
    const p = await polar(page, ids, 'R');
    const ring1 = ['A', 'B', 'C'].map(k => p[k].r), ring2 = ['A1', 'A2', 'B1', 'B2', 'C1'].map(k => p[k].r);
    for (const r of ring1) expect(r).toBeCloseTo(ring1[0], 0);
    for (const r of ring2) expect(r).toBeCloseTo(ring2[0], 0);
    expect(ring1[0]).toBeGreaterThanOrEqual(140 - .5);
    expect(ring2[0] - ring1[0]).toBeGreaterThanOrEqual(140 - .5);
    expect(p.A11.r).toBeGreaterThan(ring2[0] + 139);
    // un genitore sta nel mezzo dei suoi figli
    expect(angDiff(p.B.a, (p.B1.a + p.B2.a) / 2)).toBeLessThan(1);
    const all = await page.evaluate((ids) => Object.values(ids).map(id => { const o = App.find(id); return { x: o.x, y: o.y, w: o.w, h: o.h }; }), ids);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i], all[j])).toBe(false);
    // le linee vanno dritte da centro a centro
    const l = await page.evaluate(([a, b]) => App.activeLayer().objects.find(o => o.type === 'line' && o.from === a && o.to === b).points.length, [ids.R, ids.A]);
    expect(l).toBe(2);
  });

  test('3.12.3 raggio e separazione con i cursori, un solo ⌘Z', async ({ page }) => {
    const ids = await radial(page);
    const p0 = await polar(page, ids, 'R');
    const radius = ui(page).locator('[data-layout-k="radius"]');
    await radius.fill('220');
    await expect(radius).toHaveValue('220');
    const p1 = await polar(page, ids, 'R');
    expect(p1.A.r).toBeCloseTo(220, 0);
    expect(p1.A1.r).toBeGreaterThan(p0.A1.r + 100);
    // separazione: tra foglie dello stesso genitore resta un passo, tra sotto-alberi vicini si aggiunge l'angolo scelto
    const leaves = { A11: 'A1', A2: 'A', B1: 'B', B2: 'B', C1: 'C' };
    const nearestOther = (p, k) => Math.min(...Object.keys(leaves).filter(j => leaves[j] !== leaves[k]).map(j => angDiff(p[k].a, p[j].a)));
    const inside0 = angDiff(p1.B1.a, p1.B2.a), extra0 = Math.min(nearestOther(p1, 'B1'), nearestOther(p1, 'B2')) - inside0;
    expect(extra0).toBeCloseTo(6, 0);
    await ui(page).locator('[data-layout-k="gap"]').fill('24');
    const p2 = await polar(page, ids, 'R');
    const inside2 = angDiff(p2.B1.a, p2.B2.a);
    expect(Math.min(nearestOther(p2, 'B1'), nearestOther(p2, 'B2')) - inside2).toBeCloseTo(24, 0);
    expect(inside2).toBeLessThan(inside0);                                 // le foglie si stringono per far posto
    await page.keyboard.press(`${MOD}+z`);
    expect(await page.evaluate(() => T()?.layout.gap)).toBe(6);
    await page.keyboard.press(`${MOD}+z`);
    expect(await page.evaluate(() => T()?.layout.radius)).toBe(140);
  });

  test('3.12.4 ampiezza: cerchio, semicerchio, quarto', async ({ page }) => {
    const ids = await radial(page);
    const spread = (p) => { const as = Object.entries(p).filter(([k]) => k !== 'R').map(([, v]) => v.a); return as; };
    let as = spread(await polar(page, ids, 'R'));
    expect(Math.max(...as) - Math.min(...as)).toBeGreaterThan(250);      // tutto attorno
    await ui(page).locator('[data-layout-set="span:180"]').click();
    as = spread(await polar(page, ids, 'R'));
    for (const a of as) expect(angDiff(a, 180)).toBeLessThanOrEqual(90 + .5); // ventaglio verso il basso
    await ui(page).locator('[data-layout-set="span:90"]').click();
    as = spread(await polar(page, ids, 'R'));
    for (const a of as) expect(angDiff(a, 180)).toBeLessThanOrEqual(45 + .5);
    await expect(ui(page).locator('[data-layout-set="span:90"]')).toHaveAttribute('aria-pressed', 'true');
    // nessuna sovrapposizione anche nel ventaglio stretto
    const all = await page.evaluate((ids) => Object.values(ids).map(id => { const o = App.find(id); return { x: o.x, y: o.y, w: o.w, h: o.h }; }), ids);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i], all[j])).toBe(false);
  });

  test('3.12.5 testo orizzontale o a raggiera', async ({ page }) => {
    const ids = await radial(page);
    await ui(page).locator('[data-layout-set="text:radial"]').click();
    let p = await polar(page, ids, 'R');
    expect(p.R.rot).toBe(0);                                              // la radice resta dritta
    for (const k of ['A', 'B', 'C', 'A1', 'B2']) {
      // il nodo segue il raggio: la sua direzione (o l'opposta, per restare leggibile) è quella del raggio
      const d = angDiff(((p[k].rot + 90) % 360 + 360) % 360, p[k].a); expect(Math.min(d, 180 - d)).toBeLessThan(1);
      expect(Math.abs(p[k].rot)).toBeLessThanOrEqual(90);                // mai capovolto
    }
    await ui(page).locator('[data-layout-set="text:horizontal"]').click();
    p = await polar(page, ids, 'R');
    for (const k of Object.keys(ids)) expect(p[k].rot).toBe(0);
    // tornando a Manuale le rotazioni del layout spariscono
    await ui(page).locator('[data-layout-set="text:radial"]').click();
    await page.evaluate(() => App.diagramFrom(null, 'none'));
    expect(await page.evaluate((ids) => Object.values(ids).map(id => App.find(id).rotation || 0), ids)).toEqual(Object.values(ids).map(() => 0));
  });

  test('3.12.6 radice: porta al centro il nodo selezionato, poi di nuovo automatica', async ({ page }) => {
    const ids = await radial(page);
    await expect(ui(page).locator('[data-layout-op="focus"]')).toBeDisabled();
    await page.evaluate((id) => App.select([id]), ids.B1);
    await ui(page).locator('[data-layout-op="focus"]').click();
    expect(await page.evaluate(() => T()?.layout.root)).toBe(ids.B1);
    let p = await polar(page, ids, 'B1');
    // anelli attorno a B1: B sul primo, R e B2 sul secondo, A e C sul terzo
    expect(p.B.r).toBeCloseTo(140, 0);
    expect(p.R.r).toBeCloseTo(p.B2.r, 0); expect(p.R.r).toBeGreaterThan(p.B.r + 139);
    expect(p.A.r).toBeCloseTo(p.C.r, 0); expect(p.A.r).toBeGreaterThan(p.R.r + 139);
    await expect(ui(page).locator('[data-layout-op="focus"]')).toHaveAttribute('aria-pressed', 'true');
    await ui(page).locator('[data-layout-op="root-auto"]').click();
    expect(await page.evaluate(() => T()?.layout.root)).toBeUndefined();
    p = await polar(page, ids, 'R');
    expect(p.A.r).toBeCloseTo(140, 0);
  });

  test('3.12.7 rotazione del diagramma e ramo sull\'asse', async ({ page }) => {
    const ids = await radial(page);
    const p0 = await polar(page, ids, 'R');
    const rotation = ui(page).locator('[data-layout-k="rotation"]');
    await rotation.fill('40'); await rotation.press('Enter');
    await expect(rotation).toHaveValue('40');
    const p1 = await polar(page, ids, 'R');
    for (const k of ['A', 'B', 'A1', 'C1']) expect(angDiff(p1[k].a, p0[k].a + 40)).toBeLessThan(.5);
    expect(p1.A.r).toBeCloseTo(p0.A.r, 0);
    await ui(page).locator('[aria-controls="field-angle-layout-k-rotation"]').click();
    await ui(page).locator('[data-angle-value="270"]').click();
    await expect(rotation).toHaveValue('-90');
    const preset = await polar(page, ids, 'R');
    expect(angDiff(preset.A.a, p0.A.a - 90)).toBeLessThan(.5);
    // ramo sull'asse: C va in alto (ore 12), tutto il resto ruota con lui
    await page.evaluate((id) => App.select([id]), ids.C);
    await ui(page).locator('[data-layout-op="branch-axis"]').click();
    const p2 = await polar(page, ids, 'R');
    expect(angDiff(p2.C.a, 0)).toBeLessThan(1);
    expect(angDiff(p2.C1.a, 0)).toBeLessThan(1);
    expect(angDiff(p2.A.a - p2.C.a, p0.A.a - p0.C.a)).toBeLessThan(1);
    // nel semicerchio l'asse è quello del ventaglio (verso il basso)
    await ui(page).locator('[data-layout-set="span:180"]').click();
    await ui(page).locator('[data-layout-op="branch-axis"]').click();
    expect(angDiff((await polar(page, ids, 'R')).C.a, 180)).toBeLessThan(1);
  });

  test('3.12.8 operazioni sulla struttura: figlio, fratello, collassa, trascina come figlio', async ({ omni, page }) => {
    const ids = await radial(page);
    await page.evaluate((id) => App.select([id]), ids.C1);
    await ui(page).locator('[data-layout-op="add-child"]').click();
    await expect(page.locator('#text-editor')).toBeHidden();
    const kid = await page.evaluate(() => App.selection[0]);
    let p = await polar(page, { ...ids, K: kid }, 'R');
    expect(p.K.r).toBeCloseTo(p.A11.r, 0);                                // terzo anello
    await ui(page).locator('[data-layout-op="add-sibling"]').click();
    const sib = await page.evaluate(() => App.selection[0]);
    expect(await page.evaluate(([c, s]) => App.activeLayer().objects.some(o => o.type === 'line' && o.from === c && o.to === s), [ids.C1, sib])).toBe(true);
    // collassa A: spariscono A1, A2, A11; il badge dice +3 ed è sul lato esterno di A
    await page.evaluate((id) => App.select([id]), ids.A);
    await ui(page).locator('[data-layout-op="collapse"]').click();
    await expect(omni.svg(ids.A1)).toHaveCount(0);
    await expect(page.locator('.layout-badge text')).toHaveText('+3');
    const badge = await page.evaluate((id) => Layout.badgeCenter(T(), App.find(id)), ids.A);
    const pa = (await polar(page, ids, 'R')).A, R = (await polar(page, ids, 'R')).R;
    expect(Math.hypot(badge.x - R.x, badge.y - R.y)).toBeGreaterThan(pa.r);
    await ui(page).locator('[data-layout-op="collapse"]').click();
    // trascinare B2 su C lo rende figlio di C
    await page.evaluate(() => App.select([]));
    await omni.dragScreen(await omni.center(ids.B2), await omni.center(ids.C));
    expect(await page.evaluate(([c, b]) => App.activeLayer().objects.some(o => o.type === 'line' && o.from === c && o.to === b), [ids.C, ids.B2])).toBe(true);
    p = await polar(page, ids, 'R');
    expect(p.B2.r).toBeCloseTo(p.C1.r, 0);
  });

  test('3.12.9 cornice: sposta e allarga (con ⌥ anche i nodi); salvataggio', async ({ omni, page }) => {
    const ids = await radial(page, NAMES, TREE, { radius: 60, gap: 0 });
    const size = page.locator('rect[data-handle="layout-resize"]'), z = await omni.zoom();
    const b0 = await page.evaluate(() => Layout.bounds(T()));
    let h = await size.boundingBox();
    await omni.dragScreen({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 + 120 * z, y: h.y + h.height / 2 + 120 * z });
    const L = await page.evaluate(() => T()?.layout);
    expect(L.radius).toBeGreaterThan(80);
    const b1 = await page.evaluate(() => Layout.bounds(T()));
    expect((b1.w + b1.h) / 2).toBeCloseTo((b0.w + b0.h) / 2 + 120, -1);
    expect(b1.x).toBeCloseTo(b0.x, 0); expect(b1.y).toBeCloseTo(b0.y, 0);
    h = await size.boundingBox();
    await omni.dragScreen({ x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2 + 80 * z, y: h.y + h.height / 2 + 80 * z }, { lateMods: ['Alt'] });
    expect((await omni.obj(ids.A)).w).toBeGreaterThan(70);
    // salvataggio e riapertura
    await page.evaluate(() => { T().layout.text = 'radial'; T().layout.root = App.activeLayer().objects.find(o => o.text === 'B').id; App.changed(); });
    expect(await omni.reopen('radiale.oc')).toBe(true);
    expect(await page.evaluate(() => T()?.layout)).toMatchObject({ type: 'radial', text: 'radial', root: ids.B });
    expect(await page.evaluate(() => Layout.rootOf(T()).text)).toBe('B');
  });
});
