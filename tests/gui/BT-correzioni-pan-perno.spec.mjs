// Sezione 50 – correzioni del 2026-12-16 (2): niente Estremità nel Tratto, «Sposta immagine» dentro la forma, contorno
// viola dell'oggetto perno (allineamento e sottrazione), ER Mermaid con la prima colonna chiave, Gantt sempre numerato
// nell'intestazione, forme disegnate dentro un albero figlie del nodo più vicino, estremo di una distruzione spostato
// su un'altra linea di vita.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });
const ui = (page) => page.locator('#inspector .ins-scroll');

test.describe('50 Correzioni di dicembre (2)', () => {
  test('50.1 Estremità: niente controllo; il tratto è sempre piatto e un file vecchio la perde', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 120, 80);
    await expect(page.locator('[data-seg-k="stroke.cap"]')).toHaveCount(0);
    await page.evaluate((id) => { App.find(id).stroke.cap = 'round'; App.changed(); }, r.id);
    expect(await omni.svgHTML(r.id)).toContain('stroke-linecap="butt"');
    await omni.reopen();
    expect((await omni.obj(r.id)).stroke.cap).toBeUndefined();
  });

  test('50.2 «Sposta» nel riquadro Immagine: trascinando nella forma l\'immagine si sposta, la forma no; Esc finisce, «Adatta» la ricentra', async ({ omni, page }) => {
    const r = await omni.drawShape(100, 100, 120, 90);
    await page.evaluate((id) => {
      const c = document.createElement('canvas'); c.width = 200; c.height = 120; c.getContext('2d').fillRect(0, 0, 200, 120);
      App.find(id).image = { src: c.toDataURL(), nw: 200, nh: 120, placement: 'natural', opacity: 1, scale: 1 }; App.changed(); App.select([id]);
    }, r.id);
    await ui(page).locator('[data-cmd="panImage"]').click();
    await expect(page.locator('#overlay [data-handle="img-pan"]')).toHaveCount(1);
    await expect(page.locator('[data-bar-cmd="image.pan"]')).toHaveClass(/mode-on/);
    const o0 = await omni.obj(r.id);
    await omni.drag(160, 145, 190, 165);
    const o1 = await omni.obj(r.id);
    expect([o1.x, o1.y]).toEqual([o0.x, o0.y]);
    expect(o1.image.ox).toBeCloseTo(30, 0); expect(o1.image.oy).toBeCloseTo(20, 0);
    expect(await omni.svgHTML(r.id)).toMatch(/<image[^>]+x="(-?[\d.]+)"/);
    const x = +(await omni.svgHTML(r.id)).match(/<image[^>]+x="(-?[\d.]+)"/)[1];
    expect(x).toBeCloseTo((120 - 200) / 2 + 30, 0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay [data-handle="img-pan"]')).toHaveCount(0);
    await ui(page).locator('[data-cmd="fitImage"]').click();
    const o2 = await omni.obj(r.id);
    expect(o2.image.ox).toBeUndefined(); expect(o2.image.oy).toBeUndefined();
  });

  test('50.3 perno: contorno viola sul primo selezionato; un clic su un altro selezionato lo fa perno; Allinea e Sottrai lo seguono', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const mk = (x, y, w, h) => { const o = App.makeShape(x, y, w, h); App.addObject(o); return o.id; };
      const a = mk(60, 60, 80, 60), b = mk(220, 100, 80, 60), c = mk(380, 140, 80, 60);
      App.changed(); App.select([a, b, c]); return { a, b, c };
    });
    await expect(page.locator('#overlay [data-pivot]')).toHaveAttribute('data-pivot', ids.a);
    const p = await page.evaluate((id) => { const o = App.find(id); return { x: o.x + o.w / 2, y: o.y + o.h / 2 }; }, ids.c);
    await omni.drag(p.x, p.y, p.x, p.y);
    await expect(page.locator('#overlay [data-pivot]')).toHaveAttribute('data-pivot', ids.c);
    expect(await page.evaluate(() => App.selection.length)).toBe(3);
    await page.evaluate(() => App.align('left'));
    const xs = await page.evaluate((ids) => [ids.a, ids.b, ids.c].map(id => App.find(id).x), ids);
    expect(xs).toEqual([380, 380, 380]);
    // sottrazione: il perno resta, gli altri vengono tolti da esso
    const d = await page.evaluate(() => {
      const back = App.makeShape(100, 300, 100, 100), front = App.makeShape(150, 300, 100, 100);
      App.addObject(back); App.addObject(front); App.changed();
      App.select([front.id, back.id]); // the front one is the pivot
      const id = App.combineShapes('difference'), o = App.find(id);
      return { x: Math.round(o.x), w: Math.round(o.w) };
    });
    expect(d).toEqual({ x: 200, w: 50 });
  });

  test('50.4 ER Mermaid senza PK: il primo attributo di ogni entità è la chiave primaria, e il resoconto lo dice', async ({ omni, page }) => {
    await omni.openPanel('commands');
    await page.locator('#command-search').fill('Importa');
    await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
    await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
    await page.locator('.im-text').fill(`erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : includes
    CUSTOMER {
        string id
        string name
        string email
    }
    ORDER {
        string id
        date orderDate
        string status
    }
    PRODUCT {
        string id
        string name
        float price
    }
    ORDER_ITEM {
        int quantity
        float price
    }`);
    await expect(page.locator('.im-go:enabled')).toBeVisible({ timeout: 15_000 });
    await page.locator('.im-go').click();
    await expect(page.locator('.import-report')).toBeVisible();
    expect(await page.locator('.import-report .modal-body').innerText()).toContain('primo attributo');
    await page.locator('.import-report button').click();
    const cols = await page.evaluate(() => {
      const c = App.canvas(), h = App.host(c.groups[c.groups.length - 1].id);
      return Object.fromEntries(h.objects.filter(o => o.type !== 'line').map(o => [o.pattrs.name, o.pattrs.columns.map(x => x.pk)]));
    });
    expect(cols).toEqual({ CUSTOMER: [true, false, false], ORDER: [true, false, false], PRODUCT: [true, false, false], ORDER_ITEM: [true, false] });
    expect(await page.evaluate(() => App.allObjects().filter(o => o._pmark === 'error').length)).toBe(0);
  });

  test('50.5 Gantt con la data d\'avvio: intestazione sempre 1, 2, 3… e «Sett. 1»; le date nelle colonne Inizio e Fine', async ({ omni, page }) => {
    const gid = await page.evaluate(() => { const g = App.createDiagram('gantt', { x: 30, y: 40 }); App.changed(); return g; });
    await page.evaluate((gid) => { const h = App.host(gid); App.setLayoutParam(h, 'unitWidth', 40); App.setLayoutParam(h, 'startDate', '2027-01-06'); App.setLayoutParam(h, 'dates', true); }, gid);
    const g = await page.evaluate((gid) => { const g = Gantt.grid(App.host(gid)); return { labels: g.labels.map(t => t.text), groups: g.groups.map(t => t.text) }; }, gid);
    expect(g.labels.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(g.groups[0]).toBe('Sett. 1');
    expect((await page.locator('#content .gantt-tick').allTextContents()).slice(0, 3)).toEqual(['1', '2', '3']);
    expect((await page.locator('#content .gantt-cell').allTextContents()).some(t => /^\d\d\/\d\d\/27$/.test(t))).toBe(true);
  });

  test('50.6 Gerarchico: una forma disegnata dentro l\'oggetto diventa figlia del nodo più vicino, mai una seconda radice', async ({ omni, page }) => {
    const s = await page.evaluate(() => {
      const gid = App.createDiagram('hierarchical', { x: 60, y: 60 }); App.changed(); App.enterFocus(gid);
      const h = App.host(gid), n = Layout.graph(h).nodes, c2 = n.reduce((a, b) => b.x > a.x ? b : a); // the child on the right
      return { gid, c2: c2.id, x: c2.x + c2.w / 2, y: c2.y + c2.h + 4 };
    });
    await omni.drawShape(s.x - 20, s.y - 10, 40, 20);
    const o = { id: await page.evaluate(() => App.selection[0]) }; // the new shape (the last object is its line)
    const r = await page.evaluate(({ gid, id }) => {
      const h = App.host(gid), g = Layout.graph(h);
      return { inside: App.find(id).group === gid, parents: Layout.parents(h, id).map(n => n.id), roots: g.nodes.filter(n => !Layout.parents(h, n.id).length).length };
    }, { gid: s.gid, id: o.id });
    expect(r).toEqual({ inside: true, parents: [s.c2], roots: 1 });
    await page.keyboard.press('Meta+z');
    expect(await page.evaluate((gid) => App.host(gid).objects.length, s.gid)).toBe(5);
  });

  test('50.7 sequenza: l\'estremo di una distruzione trascinato su un\'altra linea di vita distrugge quell\'oggetto', async ({ omni, page }) => {
    const s = await page.evaluate(() => {
      const gid = App.createDiagram('sequence', { x: 30, y: 30 }); App.changed();
      const host = App.host(gid), L = host.objects.filter(o => o.layoutLane === 'lane');
      const a = App.makeShape(0, 0, 16, 300); a.magnets = 'lr'; a.layoutLaneId = L[0].id; a.layoutPos = { u: 92, v: 20 }; a.layoutAt = { x: a.x, y: a.y }; App.addObject(a, host);
      App.changed(); App.enterFocus(gid);
      const g = Layout.lanes(host), A = App.find(a.id);
      const d = App.makeLine({ x: A.x + A.w, y: A.y + 150 }, { x: g.lanes[1].line.x1, y: A.y + 150 }, A.id, L[1].id);
      d.seqMsg = 'destroy'; d.layoutMsgAt = 150; App.addObject(d); App.changed(); App.select([d.id]);
      return { gid, d: d.id, l1: L[1].id, l2: L[2].id };
    });
    const pos = await page.evaluate((s) => { const l = App.find(s.d), e = l.points[l.points.length - 1], g = Layout.lanes(App.host(s.gid)); return { ex: e.x, ey: e.y, x: g.lanes.find(x => x.id === s.l2).line.x1 }; }, s);
    await omni.drag(pos.ex, pos.ey, pos.x, pos.ey);
    const r = await page.evaluate((s) => {
      const l = App.find(s.d), g = Layout.lanes(App.host(s.gid));
      return { to: l.to === s.l2, kind: l.seqMsg, cross2: !!g.lanes.find(x => x.id === s.l2).cross, cross1: !!g.lanes.find(x => x.id === s.l1).cross };
    }, s);
    expect(r).toEqual({ to: true, kind: 'destroy', cross2: true, cross1: false });
  });

  test('50.8 Gantt in giorni: sabato e domenica più scuri anche senza data (giorni 6 e 7 di ogni settimana); niente in settimane', async ({ omni, page }) => {
    const gid = await page.evaluate(() => { const g = App.createDiagram('gantt', { x: 30, y: 40 }); App.changed(); App.setLayoutParam(App.host(g), 'totalUnits', 20); return g; });
    const we = () => page.evaluate((gid) => Gantt.grid(App.host(gid)).weekend, gid);
    expect((await we()).slice(0, 4)).toEqual([5, 6, 12, 13]);
    await expect(page.locator('#content .gantt-weekend')).not.toHaveCount(0);
    await page.evaluate((gid) => App.setLayoutParam(App.host(gid), 'startDate', '2027-01-06'), gid); // a Wednesday
    expect((await we()).slice(0, 2)).toEqual([3, 4]);
    await page.evaluate((gid) => App.setLayoutParam(App.host(gid), 'unit', 'week'), gid);
    expect(await we()).toEqual([]);
    await expect(page.locator('#content .gantt-weekend')).toHaveCount(0);
  });
});
