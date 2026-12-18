// 3.19 Connessione multipart: un nodo centrale (un pallino scuro, o una pillola con l'etichetta) da cui partono i rami,
// linee normali che collegano due o più forme. Un ramo può essere l'origine (senza punta); gli altri hanno la punta
// della connessione. Si crea selezionando le forme («Collega (multipart)»); nuovi rami dall'inspector («Aggiungi
// derivazione») o con ⌥+trascinamento dal nodo centrale. Spostando il nodo centrale i rami lo seguono; eliminandolo
// se ne vanno anche i rami.
import { test, expect } from './support/omni.mjs';

const hubOf = (page) => page.evaluate(() => { const o = App.selectedObjects()[0]; return o && o.multipart ? JSON.parse(JSON.stringify(o)) : null; });
const branches = (page, hub) => page.evaluate((id) => App.hubBranches(App.find(id)).map(l => ({ id: l.id, to: l.to, head: l.head, branch: l.branch || null })), hub);

/** Tre forme: A in alto, B e C sotto; selezionate in quest'ordine e collegate dall'inspector. */
async function joined(omni, page) {
  const a = await omni.drawShape(250, 80, 100, 50), b = await omni.drawShape(120, 300, 100, 50), c = await omni.drawShape(380, 300, 100, 50);
  await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.clickObj(c.id, { mods: ['Shift'] });
  await omni.barRun('multipart.join');
  const hub = await hubOf(page);
  return { a: a.id, b: b.id, c: c.id, hub: hub.id };
}

test.describe('3.19 Connessione multipart', () => {
  test('3.19.1 «Collega (multipart)» sulle forme selezionate: un nodo centrale e un ramo per forma; la prima è l’origine', async ({ omni, page }) => {
    const ids = await joined(omni, page);
    const hub = await omni.obj(ids.hub);
    expect(hub.multipart).toEqual({});
    expect([hub.shape, hub.w, hub.h, hub.fill.color]).toEqual(['Circle', 12, 12, '#1d1d1f']);
    // tra l'origine e le altre
    const ca = await page.evaluate((id) => Model.center(App.find(id)), ids.a);
    expect(hub.y + 6).toBeGreaterThan(ca.y);
    const bs = await branches(page, ids.hub);
    expect(bs.map(b => [b.to, b.branch]).sort()).toEqual([[ids.a, 'source'], [ids.b, null], [ids.c, null]].sort());
    // l'inspector del nodo centrale
    await expect(page.locator('#inspector .pane[data-pane="multipart"]')).toHaveCount(1);
    await expect(page.locator('#inspector [data-hub-count]')).toHaveText('3 rami');
    // un'unica operazione da annullare
    await omni.cmd('z');
    expect(await page.evaluate(() => App.allObjects().filter(o => o.multipart || o.type === 'line').length)).toBe(0);
  });

  test('3.19.2 etichetta, punta dei rami e origine dall’inspector', async ({ omni, page }) => {
    const ids = await joined(omni, page);
    // lo stile del nodo centrale: l'etichetta (con il suo contorno) solo per «Etichetta»
    const label = page.locator('#inspector [data-model="label"]'), style = page.locator('#inspector [aria-controls="field-choice-hub-style"]');
    const choose = async k => { await style.click(); await page.locator(`[id="field-choice-hub-style"] [data-field-choice="${k}"]`).click(); };
    await expect(style).toContainText('Punto');
    await expect(label).toBeHidden();
    for (const [v, shape] of [['circle', 'Circle'], ['square', 'Rectangle'], ['triangle', 'Triangle']]) { await choose(v); expect((await omni.obj(ids.hub)).shape).toBe(shape); }
    await choose('label');
    await expect(label).toBeVisible();
    await label.fill('AND'); await label.press('Enter');
    let hub = await omni.obj(ids.hub);
    expect(hub.text).toBe('AND');
    expect(hub.shape).toBe('Rectangle');
    expect(hub.w).toBeGreaterThan(24);
    expect(hub.radius).toBe(hub.h / 2);
    expect(hub.fill.color).toBe('#ffffff');
    await page.locator('#inspector [data-model="outline"]').uncheck();
    expect((await omni.obj(ids.hub)).stroke.type).toBe('none');
    await expect(page.locator('#inspector [data-pane="text"]')).toBeVisible(); // font, colore e tipo di testo dell'etichetta
    // niente più «Origine» e «Punta dei rami»: ogni ramo ha la sua punta, solo all'arrivo
    await expect(page.locator('#inspector [data-model="head"], #inspector [data-model="source"]')).toHaveCount(0);
    const bs = await branches(page, ids.hub);
    await omni.clickObj(bs.find(b => b.branch !== 'source').id);
    await omni.openPane('arrowheads');
    await expect(page.locator('#inspector button[aria-controls="field-choice-tail"]')).toBeDisabled();
    await expect(page.locator('#inspector button[aria-controls="field-choice-head"]')).toBeEnabled();
    // senza etichetta torna un pallino, nello stesso punto
    await omni.clickObj(ids.hub);
    const c0 = await page.evaluate((id) => Model.center(App.find(id)), ids.hub);
    await label.fill(''); await label.press('Enter');
    hub = await omni.obj(ids.hub);
    expect([hub.shape, hub.w, hub.fill.color]).toEqual(['Circle', 10, '#1d1d1f']);
    expect(await page.evaluate((id) => Model.center(App.find(id)), ids.hub)).toEqual(c0);
  });

  test('3.19.3 nuovi rami: «Aggiungi derivazione» con l’estremo libero, e ⌥+trascinamento dal nodo centrale fino a una forma', async ({ omni, page }) => {
    const ids = await joined(omni, page);
    const d = await omni.drawShape(600, 300, 100, 50), e2 = await omni.drawShape(600, 440, 100, 50);
    await omni.clickObj(ids.hub);
    await omni.barRun('multipart.addBranch');
    const free = await page.evaluate(() => JSON.parse(JSON.stringify(App.selectedObjects()[0])));
    expect([free.type, free.from, free.to]).toEqual(['line', ids.hub, null]);
    // l'estremo libero si trascina sulla forma D
    const end = page.locator('#overlay .handle[data-handle="pt"][data-index="1"]');
    const eb = await end.boundingBox();
    await omni.dragScreen({ x: eb.x + eb.width / 2, y: eb.y + eb.height / 2 }, await omni.center(d.id));
    expect((await omni.obj(free.id)).to).toBe(d.id);
    // ⌥ dal nodo centrale: un ramo nuovo fino a E (il nodo non si copia)
    const before = await page.evaluate(() => App.allObjects().length);
    await omni.dragScreen(await omni.center(ids.hub), await omni.center(e2.id), { mods: ['Alt'] });
    const bs = await branches(page, ids.hub);
    expect(bs.map(b => b.to)).toContain(e2.id);
    expect(await page.evaluate(() => App.allObjects().filter(o => o.multipart).length)).toBe(1);
    expect(await page.evaluate(() => App.allObjects().length)).toBe(before + 1);
    expect(bs).toHaveLength(5);
  });

  test('3.19.4 spostando il nodo centrale i rami lo seguono; eliminandolo se ne vanno anche i rami (⌘Z li riporta)', async ({ omni, page }) => {
    const ids = await joined(omni, page);
    await omni.dragObj(ids.hub, 60, 20);
    const c = await page.evaluate((id) => Model.center(App.find(id)), ids.hub);
    for (const b of await branches(page, ids.hub)) {
      const r = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), b.id);
      expect(Math.hypot(r[0].x - c.x, r[0].y - c.y)).toBeLessThanOrEqual(8); // il ramo parte dal bordo del nodo centrale
    }
    await omni.clickObj(ids.hub);
    await omni.key('Backspace');
    expect(await page.evaluate(() => App.allObjects().filter(o => o.type === 'line' || o.multipart).length)).toBe(0);
    expect(await page.evaluate(() => App.allObjects().filter(o => o.type !== 'line').length)).toBe(3);
    await omni.cmd('z');
    expect(await branches(page, ids.hub)).toHaveLength(3);
  });

  test('3.19.5 .oc: nodo centrale e origine si salvano (formato 1.1) e si rileggono; i valori sbagliati si riparano', async ({ omni, page }) => {
    const ids = await joined(omni, page);
    await page.evaluate((id) => { App.setHub(App.find(id), 'label', 'OR'); App.setHub(App.find(id), 'head', 'openArrow'); }, ids.hub);
    const r = await page.evaluate(async () => {
      const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes), dec = new TextDecoder();
      const man = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('manifest.json'))));
      const doc = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('document.json'))));
      const objs = doc.canvases[0].layers.flatMap(l => l.objects);
      return { version: man.formatVersion || man.version, hub: objs.find(o => o.multipart), src: objs.filter(o => o.branch).length };
    });
    expect(r.version).toBe('1.1');
    expect(r.hub).toMatchObject({ multipart: { head: 'openArrow' }, text: 'OR' });
    expect(r.src).toBe(1);
    await omni.reopen();
    expect((await omni.obj(ids.hub)).multipart).toEqual({ head: 'openArrow', style: 'label' });
    // riparazioni: multipart non oggetto, branch su una forma o con un altro valore
    const fixed = await page.evaluate(async (ids) => {
      const doc = JSON.parse(JSON.stringify(App.doc)), objs = doc.canvases[0].layers.flatMap(l => l.objects);
      objs.find(o => o.id === ids.a).multipart = 'sì';
      objs.find(o => o.id === ids.b).branch = 'source';
      objs.find(o => o.type === 'line' && !o.branch).branch = 'target';
      const res = await OgClone.read(await OgClone.write(doc));
      const all = res.doc.canvases[0].layers.flatMap(l => l.objects);
      return { a: all.find(o => o.id === ids.a).multipart, b: all.find(o => o.id === ids.b).branch, wrong: all.filter(o => o.branch && o.branch !== 'source').length };
    }, ids);
    expect(fixed).toEqual({ a: undefined, b: undefined, wrong: 0 });
  });
});
