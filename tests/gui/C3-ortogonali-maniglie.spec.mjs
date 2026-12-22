// §60 — linee ortogonali con una maniglia per ogni tratto, arrotondamento degli angoli, parametri del layout allineati,
// menu «Incroci», minipannello «Specchia» (docs/PIANO_TEST_GUI.md §60).
import { test, expect } from './support/omni.mjs';

const ui = (page) => page.locator('#inspector');
const handles = (page, id) => page.locator(`#overlay .handle[data-handle="lseg"][data-id="${id}"]`);
const route = (page, id) => page.evaluate((id) => Model.routePoints(App.find(id), App.find).map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) })), id);
const square = (r) => r.slice(1).every((p, i) => Math.abs(p.x - r[i].x) < .02 || Math.abs(p.y - r[i].y) < .02);
async function dragHandle(omni, page, id, k, dx, dy, key) {
  const b = await page.locator(`#overlay .handle[data-handle="lseg"][data-id="${id}"][data-index="${k}"]`).boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  if (key) await page.keyboard.down(key);
  await omni.mouse.move(x, y); await omni.mouse.down(); await omni.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await omni.mouse.move(x + dx, y + dy, { steps: 4 }); await omni.mouse.up();
  if (key) await page.keyboard.up(key);
}
// due forme e una linea ortogonale libera fra loro
async function joined(omni, page, extra = {}) {
  const a = await omni.drawShape(80, 120, 100, 60), b = await omni.drawShape(420, 320, 100, 60), l = await omni.drawLine(a.id, b.id);
  await page.evaluate(([id, extra]) => { Object.assign(App.find(id), { lineType: 'orthogonal', radius: 0 }, extra); App.changed(); App.select([id]); }, [l.id, extra]);
  return { a: a.id, b: b.id, l: l.id };
}

test.describe('60 linee ortogonali, inspector e barra', () => {
  test('60.1 una maniglia per ogni tratto, tranne quelli che arrivano a una forma; le altre linee no', async ({ omni, page }) => {
    const { l } = await joined(omni, page);
    expect((await route(page, l)).length).toBe(4);
    await expect(handles(page, l)).toHaveCount(1); // primo e ultimo arrivano alle forme
    await expect(handles(page, l)).toHaveAttribute('data-index', '1');
    const free = await page.evaluate((id) => { // staccata dalla seconda forma: anche l'ultimo tratto ha la maniglia
      const o = App.find(id), to = o.to; App.detachEnd(o, 1); App.changed(); const n = document.querySelectorAll(`#overlay .handle[data-handle="lseg"][data-id="${id}"]`).length; o.to = to; App.changed(); return n;
    }, l);
    expect(free).toBe(2);
    await expect(page.locator(`#overlay .handle[data-handle="pt"][data-id="${l}"]`)).toHaveCount(2);
    await page.evaluate((id) => { App.find(id).lineType = 'straight'; App.changed(); }, l);
    await expect(handles(page, l)).toHaveCount(0);
  });

  test('60.2 il tratto in mezzo si sposta, le estremità restano attaccate, un solo annulla', async ({ omni, page }) => {
    const { l, a, b } = await joined(omni, page);
    const r0 = await route(page, l), u0 = (await omni.history()).undo;
    await dragHandle(omni, page, l, 1, 70, 0, 'Meta');
    const r1 = await route(page, l), o = await omni.obj(l);
    expect(r1.length).toBe(4); expect(square(r1)).toBe(true);
    expect(r1[1].x - r0[1].x).toBeCloseTo(70, 0);
    expect([r1[0], r1[3]]).toEqual([r0[0], r0[3]]);
    expect([o.from, o.to]).toEqual([a, b]);
    expect((await omni.history()).undo).toBe(u0 + 1);
    await page.evaluate(() => App.undo());
    expect(await route(page, l)).toEqual(r0);
  });

  test('60.3 spostando una forma la linea regolata a mano resta ortogonale e attaccata', async ({ omni, page }) => {
    const { l, a, b } = await joined(omni, page);
    await dragHandle(omni, page, l, 1, 60, 0, 'Meta');
    const x = (await route(page, l))[1].x;
    await page.evaluate((id) => { App.moveObjects([App.find(id)], 30, -40); App.changed(); }, a);
    const r = await route(page, l), s = await omni.obj(a), t = await omni.obj(b);
    expect(square(r)).toBe(true); expect(r[1].x).toBeCloseTo(x, 1);
    expect(r[0]).toEqual({ x: s.x + s.w, y: s.y + s.h / 2 });
    expect(r.at(-1)).toEqual({ x: t.x, y: t.y + t.h / 2 });
    // la forma arriva sopra al tratto regolato: la linea esce dal contorno, senza tratti dentro la forma
    await page.evaluate(([id, x]) => { const s = App.find(id); App.moveObjects([s], x - s.x - s.w + 20, 0); App.changed(); }, [a, x]);
    const q = await route(page, l), s2 = await omni.obj(a);
    expect(square(q)).toBe(true); expect(q[0]).toEqual({ x, y: s2.y + s2.h });
  });

  test('60.4 un\'estremità libera si sposta col suo tratto; dal magnete la linea non si muove', async ({ omni, page }) => {
    const free = await omni.drawLine({ x: 100, y: 100 }, { x: 400, y: 260 });
    await page.evaluate((id) => { Object.assign(App.find(id), { lineType: 'orthogonal' }); App.changed(); App.select([id]); }, free.id);
    await expect(handles(page, free.id)).toHaveCount(3);
    const p0 = (await omni.obj(free.id)).points[0];
    await dragHandle(omni, page, free.id, 0, 0, -30, 'Meta');
    const p1 = (await omni.obj(free.id)).points[0];
    expect(p1.y - p0.y).toBeCloseTo(-30, 0); expect(p1.x).toBeCloseTo(p0.x, 1);
    await page.evaluate(() => { App.selection = App.allObjects().map(o => o.id); App.deleteSelection(); });
    const { l, a } = await joined(omni, page);
    await page.evaluate(([id, a]) => { // il magnete a metà del lato destro
      const s = App.find(a), pts = Model.magnetPoints(s, App.find);
      App.find(id).fromMagnet = pts.findIndex(p => Math.abs(p.x - s.x - s.w) < 1 && Math.abs(p.y - s.y - s.h / 2) < 1); App.changed();
    }, [l, a]);
    await expect(handles(page, l)).toHaveCount(1);
    await dragHandle(omni, page, l, 1, 40, 0, 'Meta');
    const r = await route(page, l), s = await omni.obj(a);
    expect(square(r)).toBe(true); expect(r[0]).toEqual({ x: s.x + s.w, y: s.y + s.h / 2 });
  });

  test('60.5 doppio clic divide un tratto; tratti riallineati si uniscono; il cambio di tipo tiene il disegno', async ({ omni, page }) => {
    const { l } = await joined(omni, page);
    const r0 = await route(page, l), m = await omni.linePoint(l, 0.5);
    await omni.mouse.dblclick(m.x + 0.5, m.y + 25);
    expect(await route(page, l)).toEqual(r0);
    await expect(handles(page, l)).toHaveCount(2); // le due metà del tratto in mezzo
    await dragHandle(omni, page, l, 1, 50, 0, 'Meta');
    let r = await route(page, l);
    expect(r.length).toBe(6); expect(square(r)).toBe(true);
    // riportato vicino all'altra metà ci si aggancia e torna un tratto solo
    await dragHandle(omni, page, l, 1, -48, 0);
    expect((await route(page, l)).length).toBe(4);
    await dragHandle(omni, page, l, 1, 60, 0, 'Meta');
    r = await route(page, l);
    await omni.setField('lineType', 'straight', 'path');
    const o = await omni.obj(l);
    expect(o.ortho).toBeUndefined();
    expect(o.points.slice(1, -1).map(p => [Math.round(p.x), Math.round(p.y)])).toEqual(r.slice(1, -1).map(p => [Math.round(p.x), Math.round(p.y)]));
  });

  test('60.6 un cappio ortogonale si regola; salvata e riaperta la linea resta uguale; invertire la direzione non la cambia', async ({ omni, page }) => {
    const a = await omni.drawShape(200, 200, 120, 80);
    const id = await page.evaluate((a) => {
      const c = Model.center(App.find(a)), l = App.makeLine({ ...c }, { ...c });
      Object.assign(l, { from: a, to: a, loop: 'right', lineType: 'orthogonal', radius: 0 }); App.addObject(l); App.changed(); App.select([l.id]); return l.id;
    }, a.id);
    await expect(handles(page, id)).toHaveCount(1);
    await dragHandle(omni, page, id, 1, 40, 0, 'Meta');
    const r = await route(page, id), s = await omni.obj(a.id);
    expect(square(r)).toBe(true); expect(r.length).toBe(4); expect(r[0].x).toBeCloseTo(s.x + s.w, 0);
    expect((await omni.obj(id)).loop).toBe('free');
    const again = await page.evaluate((id) => { const d = JSON.parse(JSON.stringify(App.doc)), find = (x) => d.canvases.flatMap(c => c.layers).flatMap(l => l.objects).find(o => o.id === x); return Model.routePoints(find(id), find).map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) })); }, id);
    expect(again).toEqual(r);
    await page.evaluate((id) => { App.select([id]); Commands.run('line.reverse'); }, id);
    expect(await route(page, id)).toEqual([...r].reverse());
  });

  test('60.7 Percorso: arrotondamento solo per le linee ortogonali, e niente pulsanti dei punti', async ({ omni, page }) => {
    const plain = await omni.drawLine({ x: 60, y: 60 }, { x: 160, y: 60 });
    expect((await omni.obj(plain.id)).radius).toBe(1); // il valore di partenza
    const { l } = await joined(omni, page, { radius: 8 });
    const pane = await omni.openPane('path'), field = pane.locator('input[type="number"][data-k="radius"]');
    await expect(field).toBeVisible(); await expect(field).toHaveValue('8');
    const d = () => page.evaluate((id) => Render.lineSVG ? '' : [...document.querySelectorAll(`[data-id="${id}"] path`)].map(p => p.getAttribute('d')).join('|'), l);
    const before = await d();
    await omni.setField('radius', '0', 'path');
    expect((await omni.obj(l)).radius).toBe(0);
    if (before) expect(await d()).not.toBe(before);
    await expect(pane.locator('[data-cmd="removePoint"], [data-cmd="pointCorner"], [data-cmd="straighten"]')).toHaveCount(0);
    await omni.setField('lineType', 'straight', 'path');
    await expect(field).toBeHidden();
  });

  test('60.8 parametri del layout: una griglia sola, «Incroci» è un menu con i disegni, niente Allinea', async ({ page }) => {
    for (const kind of ['hierarchical', 'radial', 'orthogonal', 'class']) {
      await page.evaluate((kind) => { App.selection = []; const g = App.createDiagram(kind, { x: 60, y: 60 }); App.changed(); App.enterFocus?.(g); App.changed(); }, kind);
      const box = ui(page).locator('#layout-params'); await expect(box).toBeVisible();
      const m = await box.evaluate((el) => {
        const out = { left: [], width: [], align: [], cut: [], ctl: [], over: [] };
        for (const l of el.querySelectorAll('.ilabel')) { const b = l.getBoundingClientRect(), s = getComputedStyle(l); out.left.push(Math.round(b.left)); out.align.push(s.textAlign); out.cut.push(l.scrollWidth > l.clientWidth + 1 ? l.textContent : ''); }
        for (const c of el.querySelectorAll('.ictl')) { const b = c.getBoundingClientRect(); out.ctl.push(Math.round(b.left)); }
        for (const c of el.querySelectorAll('.seg button')) if (c.scrollWidth > c.clientWidth + 1) out.over.push(c.textContent);
        return out;
      });
      expect(new Set(m.left).size, kind).toBe(1);
      expect(new Set(m.ctl).size, kind).toBeLessThanOrEqual(1);
      expect(m.align.every(a => a === 'left' || a === 'start'), kind).toBe(true);
      expect(m.cut.filter(Boolean), kind).toEqual([]);
      expect(m.over, kind).toEqual([]);
      await expect(box.locator('[data-layout-set^="align:"]')).toHaveCount(0);
    }
    const trigger = ui(page).locator('[aria-controls="field-choice-layout-jumps"]');
    await trigger.click();
    const panel = page.locator('#field-choice-layout-jumps');
    await expect(panel.locator('[data-field-choice] svg')).toHaveCount(4);
    await panel.locator('[data-field-choice="gap"]').click();
    expect(await page.evaluate(() => App.workingLayoutLayer().layout.jumps)).toBe('gap');
    await expect(trigger).toHaveAccessibleName('Incroci: Interruzione');
    await expect(trigger.locator('svg').first()).toBeVisible();
  });

  test('60.9 «Specchia» è nella barra fra Seleziona e Ordine, non nell\'inspector', async ({ omni, page }) => {
    const s = await omni.drawShape(120, 160, 120, 80, 'Triangle');
    await omni.clickObj(s.id);
    const panels = await page.evaluate(() => CommandBar.state.panels);
    expect(panels.indexOf('flip')).toBe(panels.indexOf('select') + 1);
    expect(panels.indexOf('order')).toBe(panels.indexOf('flip') + 1);
    await omni.barRun('shape.flipH');
    expect((await omni.obj(s.id)).flipH).toBe(true);
    await expect(page.locator('#command-bar [data-bar-cmd="shape.flipH"]')).toHaveAttribute('aria-pressed', 'true');
    await omni.barRun('shape.flipH');
    expect((await omni.obj(s.id)).flipH).toBe(false);
    await omni.openPane('geometry');
    await expect(omni.pane('geometry').locator('[data-toggle^="flip"]')).toHaveCount(0);
  });

  test('60.10 da un magnete di un lato la linea esce e arriva ad angolo retto, mai lungo il bordo', async ({ omni, page }) => {
    const a = await omni.drawShape(80, 100, 100, 60), b = await omni.drawShape(260, 320, 100, 60), l = await omni.drawLine(a.id, b.id);
    // più distanti in verticale che in orizzontale, agganciate ai lati che si guardano
    const go = (fp, tp) => page.evaluate(([id, fp, tp]) => { Object.assign(App.find(id), { lineType: 'orthogonal', radius: 0, fromMagnet: null, toMagnet: null, fromPort: fp, toPort: tp }); App.changed(); }, [l.id, fp, tp]);
    const A = await omni.obj(a.id), B = await omni.obj(b.id), mid = (o) => o.y + o.h / 2, near = (p, x, y) => { expect(p.x).toBeCloseTo(x, 0); expect(p.y).toBeCloseTo(y, 0); };
    await go({ fx: 1, fy: .5 }, { fx: 0, fy: .5 });
    let r = await route(page, l.id);
    expect(r.length).toBe(4); expect(square(r)).toBe(true);
    near(r[1], (A.x + A.w + B.x) / 2, mid(A)); near(r[2], (A.x + A.w + B.x) / 2, mid(B));
    await go({ fx: 1, fy: .5 }, { fx: .5, fy: 0 }); // lato destro → lato in alto: un angolo solo
    r = await route(page, l.id);
    expect(r.length).toBe(3); near(r[1], B.x + B.w / 2, mid(A));
  });
});
