// Sezione 34 – Forme Computed: i cursori si trascinano senza interrompersi (anche in WebKit), Griglia non dipende da Assi,
// Area non sposta la griglia. Diagramma di sequenza: i tipi di messaggio (sincrono, asincrono, ritorno, distruzione,
// creazione, automessaggio) con il loro aspetto e il loro posto (2026-12-15).
import { test, expect } from './support/omni.mjs';

// a Computed shape from a preset, placed and selected
async function computed(page, preset, props = {}, at = { x: 80, y: 80 }) {
  return page.evaluate(async ({ preset, props, at }) => {
    const t = Computed.create(preset, props), o = App.makeShape(at.x, at.y, t.w, t.h, 'shape', t);
    Object.assign(o, t, { x: at.x, y: at.y }); App.addObject(o); App.selection = [o.id]; App.changed();
    for (let i = 0; i < 100 && !Computed.view(o).fresh; i++) await new Promise(r => setTimeout(r, 50));
    return o.id;
  }, { preset, props, at });
}
const strokes = (page, id) => page.evaluate((id) => { const c = App.find(id).computedCache; return { muted: c.items.filter(i => i.stroke === 'muted').length, axis: c.items.filter(i => i.stroke === 'axis').length, labels: c.labels.length, grid: c.items.filter(i => i.stroke === 'muted').map(i => i.d) }; }, id);
const settle = (page, id) => page.waitForFunction((id) => Computed.view(App.find(id)).fresh, id);

// A sequence diagram: three lifelines, activations a1 (lane 1), b1 and b2 (lane 2), c1 (lane 3), and the messages
// a1→b1 (sync), b1→b2 (self), b1→a1 (reply), a1→head of lane 3 (create), a1→c1 (destroy).
async function sequence(page) {
  return page.evaluate(() => {
    const M = Model;
    const gid = App.createDiagram('sequence', { x: 30, y: 30 }); App.changed();
    const host = App.host(gid), L = host.objects.filter(o => o.layoutLane === 'lane');
    const act = (lane, v, h) => { const o = App.makeShape(0, 0, 16, h); o.magnets = 'lr'; o.layoutLaneId = lane.id; o.layoutPos = { u: 92, v }; o.layoutAt = { x: o.x, y: o.y }; App.addObject(o, host); return o; };
    const a1 = act(L[0], 20, 260), b1 = act(L[1], 30, 90), b2 = act(L[1], 60, 30), c1 = act(L[2], 150, 50);
    const line = (p, q, t) => { const l = App.addObject(App.makeLine(M.center(p), M.center(q), p.id, q.id), host); if (t) l.text = t; return l; };
    const sync = line(a1, b1, 'richiesta()'), self = line(b1, b2, 'calcola()'), reply = line(b1, a1, 'esito');
    const create = line(a1, L[2], 'nuovo()'), destroy = line(a1, c1);
    reply.seqMsg = 'reply'; destroy.seqMsg = 'destroy'; create.layoutMsgAt = 150;
    App.changed();
    return { gid, lanes: L.map(l => l.id), a1: a1.id, b1: b1.id, b2: b2.id, c1: c1.id, sync: sync.id, self: self.id, reply: reply.id, create: create.id, destroy: destroy.id };
  });
}
const look = (page, id) => page.evaluate((id) => { const l = App.find(id); return [l.seqMsg, l.head, l.stroke.pattern, l.text || '']; }, id);

test.describe('34 Computed: cursori, griglia e assi', () => {
  test('34.1 il cursore «Spazio» del grafico a barre si trascina a passi senza che il pannello lo sostituisca; un solo passo di annulla', async ({ omni, page }) => {
    const id = await computed(page, 'bars');
    await page.locator('[data-prop="gap"] button.field-slider').click(); // il cursore è nel popover del numero
    const range = page.locator('[data-prop="gap"] input[type=range]');
    await expect(range).toBeVisible();
    await range.evaluate(el => { window.__gapRange = el; });
    const b = await range.boundingBox();
    const y = b.y + b.height / 2, x0 = b.x + b.width * 0.25 / 0.9;
    await page.mouse.move(x0, y); await page.mouse.down();
    for (let i = 1; i <= 8; i++) { await page.mouse.move(x0 + i * 8, y); await page.waitForTimeout(40); }
    expect(await range.evaluate(el => el === window.__gapRange)).toBe(true); // still the same slider under the pointer
    await page.mouse.up();
    const gap = await page.evaluate((id) => App.find(id).computed.props.gap, id);
    expect(gap).toBeGreaterThan(0.25); // moved by the drag (the slider in the popover is shorter)
    await page.evaluate(() => App.undo());
    expect(await page.evaluate((id) => App.find(id).computed.props.gap, id)).toBe(0.25);
  });

  test('34.2 i cursori di torta, linee, dispersione e funzione cambiano il disegno', async ({ omni, page }) => {
    for (const [preset, prop, v] of [['pie', 'inner', 0.5], ['lines', 'width', 5], ['scatter', 'radius', 10], ['function', 'samples', 50], ['function', 'width', 6]]) {
      const id = await computed(page, preset);
      const before = await page.evaluate((id) => JSON.stringify(App.find(id).computedCache.items), id);
      const range = page.locator(`[data-prop="${prop}"] input[type=range]`);
      await range.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      await settle(page, id);
      expect(await page.evaluate(({ id, prop }) => App.find(id).computed.props[prop], { id, prop })).toBe(v);
      expect(await page.evaluate((id) => JSON.stringify(App.find(id).computedCache.items), id)).not.toBe(before);
      await page.evaluate((id) => { App.selection = [id]; App.deleteSelection(); }, id);
    }
  });

  test('34.3 senza Assi la griglia resta: tolti solo gli assi e le loro etichette (linee, dispersione, funzione, barre)', async ({ omni, page }) => {
    for (const preset of ['lines', 'scatter', 'function', 'bars']) {
      const on = await computed(page, preset, { axes: true, grid: true });
      const off = await computed(page, preset, { axes: false, grid: true }, { x: 420, y: 80 });
      const a = await strokes(page, on), b = await strokes(page, off);
      expect(a.axis).toBeGreaterThan(0);
      expect(b.axis, preset).toBe(0);
      expect(b.muted, preset).toBeGreaterThan(0);
      const none = await computed(page, preset, { axes: false, grid: false }, { x: 420, y: 340 });
      expect((await strokes(page, none)).muted, preset).toBe(0);
      await page.evaluate(() => { App.selection = App.activeLayer().objects.map(o => o.id); App.deleteSelection(); });
    }
  });

  test('34.4 Area nel grafico a linee non sposta la griglia', async ({ omni, page }) => {
    // values far from zero: before, the area stretched the range down to 0 and the grid moved
    const id = await page.evaluate(async () => {
      const t = Computed.create('lines'); t.computed.data.rows = t.computed.data.rows.map(r => [r[0], r[1] + 100, r[2] + 100]);
      const o = App.makeShape(80, 80, t.w, t.h, 'shape', t); Object.assign(o, t, { x: 80, y: 80 }); App.addObject(o); App.changed();
      for (let i = 0; i < 100 && !Computed.view(o).fresh; i++) await new Promise(r => setTimeout(r, 50));
      return o.id;
    });
    const before = (await strokes(page, id)).grid;
    await page.evaluate((id) => { App.find(id).computed.props = { ...App.find(id).computed.props, area: true }; App.changed(); }, id);
    await settle(page, id);
    expect((await strokes(page, id)).grid).toEqual(before);
  });
});

test.describe('34 Sequenza: tipi di messaggio', () => {
  test('34.5 ogni tipo ha il suo aspetto: sincrono, automessaggio, ritorno, creazione, distruzione', async ({ omni, page }) => {
    const s = await sequence(page);
    expect(await look(page, s.sync)).toEqual(['sync', 'filledArrow', 'solid', 'richiesta()']);
    expect(await look(page, s.self)).toEqual(['self', 'openArrow', 'solid', 'calcola()']);
    expect(await look(page, s.reply)).toEqual(['reply', 'openArrow', 'dash', 'esito']);
    expect(await look(page, s.create)).toEqual(['create', 'openArrow', 'dash', '«create»\nnuovo()']);
    expect(await look(page, s.destroy)).toEqual(['destroy', 'filledArrow', 'solid', '«destroy»']);
    // asynchronous: chosen in the inspector, see 34.9
  });

  test('34.6 creazione: la testa dell\'oggetto creato scende al messaggio, la sua linea di vita parte da lì', async ({ omni, page }) => {
    const s = await sequence(page);
    const r = await page.evaluate((s) => {
      const h = App.host(s.gid), g = Layout.lanes(h), heads = s.lanes.map(id => App.find(id)), l = App.find(s.create);
      const end = l.points.at(-1), H = heads[2];
      return { y: heads.map(o => o.y), mid: H.y + H.h / 2, endY: end.y, endX: end.x, left: H.x, startY: l.points[0].y, y1: g.lanes.map(x => x.line.y1), bottom: H.y + H.h, c1: App.find(s.c1).y };
    }, s);
    expect(r.y[0]).toBe(r.y[1]);
    expect(r.y[2]).toBeGreaterThan(r.y[0] + 50);
    expect(r.endY).toBeCloseTo(r.startY, 3); // horizontal
    expect(r.endX).toBeCloseTo(r.left, 3);   // on the side of the head
    expect(Math.abs(r.mid - r.endY)).toBeLessThan(1);
    expect(r.y1[2]).toBeCloseTo(r.bottom, 3);
    expect(r.c1).toBeGreaterThan(r.bottom);  // its activations below its head
  });

  test('34.7 automessaggio: l\'attivazione chiamata è annidata mezza larghezza a destra, la linea è una U ortogonale', async ({ omni, page }) => {
    const s = await sequence(page);
    const r = await page.evaluate((s) => { const p = App.find(s.b1), q = App.find(s.b2), l = App.find(s.self); return { dx: q.x - p.x, w: q.w, pts: l.points.map(t => [t.x, t.y]) }; }, s);
    expect(r.dx).toBe(r.w / 2);
    expect(r.pts).toHaveLength(4);
    const [a, b, c, d] = r.pts;
    expect(b[1]).toBe(a[1]); expect(c[0]).toBe(b[0]); expect(d[1]).toBe(c[1]); // horizontal, vertical, horizontal
    expect(b[0]).toBeGreaterThan(Math.max(a[0], d[0]));                         // out to the right
    expect(d[1]).toBeGreaterThan(a[1]);                                          // back lower down
  });

  test('34.8 distruzione: il messaggio finisce sulla linea di vita, che termina su una X', async ({ omni, page }) => {
    const s = await sequence(page);
    const r = await page.evaluate((s) => {
      const g = Layout.lanes(App.host(s.gid)), ln = g.lanes.find(x => x.id === s.lanes[2]), l = App.find(s.destroy), end = l.points.at(-1);
      return { end: [end.x, end.y], line: ln.line, cross: ln.cross, xs: document.querySelectorAll('.lane-destroy').length, others: g.lanes.filter(x => x.cross).length };
    }, s);
    expect(r.cross).toEqual({ x: r.end[0], y: r.end[1] });
    expect(r.line.x1).toBe(r.end[0]);
    expect(r.line.y2).toBe(r.end[1]);
    expect(r.xs).toBe(1); expect(r.others).toBe(1);
  });

  test('34.9 nell\'inspector si sceglie il tipo (Asincrono…); creazione e automessaggio non hanno scelta', async ({ omni, page }) => {
    const s = await sequence(page);
    await page.evaluate((s) => { App.enterFocus(s.gid); App.selection = [s.sync]; App.changed(); }, s);
    const kind = page.locator('#inspector [aria-controls="field-choice-seq-msg"]');   // menu con l'anteprima (select/preview)
    const choose = async k => { await kind.click(); await page.locator(`[id="field-choice-seq-msg"] [data-field-choice="${k}"]`).click(); };
    await expect(kind).toContainText('Sincrono');
    await choose('async');
    expect(await look(page, s.sync)).toEqual(['async', 'openArrow', 'solid', 'richiesta()']);
    await expect(page.locator('[data-seq-msg-hint]')).toHaveText('Il chiamante non attende: linea continua, punta aperta.');
    await choose('destroy');
    expect(await look(page, s.sync)).toEqual(['destroy', 'filledArrow', 'solid', '«destroy»\nrichiesta()']);
    await page.evaluate(() => App.undo());
    expect(await look(page, s.sync)).toEqual(['async', 'openArrow', 'solid', 'richiesta()']);
    await page.evaluate((s) => { App.selection = [s.create]; App.changed(); }, s);
    await expect(kind).toBeHidden();
    await expect(page.locator('[data-seq-msg-hint]')).toContainText('Crea l\'oggetto');
  });

  test('34.10 una linea da un\'attivazione a sé stessa crea l\'attivazione annidata e un automessaggio', async ({ omni, page }) => {
    const s = await sequence(page);
    await page.evaluate((s) => { App.enterFocus(s.gid); App.selection = []; App.changed(); }, s);
    const p = await page.evaluate((s) => { const o = App.find(s.a1); return { x: o.x + o.w / 2, y: o.y + 40 }; }, s);
    await page.keyboard.press('c');
    await omni.drag(p.x, p.y, p.x + 2, p.y + 30);
    const r = await page.evaluate((s) => {
      const l = App.find(App.selection[0]), q = App.find(l.to), a = App.find(s.a1);
      return { kind: l.seqMsg, from: l.from, nested: q !== a && q.layoutLaneId === a.layoutLaneId, dx: q.x - a.x, w: a.w };
    }, s);
    expect(r).toEqual({ kind: 'self', from: s.a1, nested: true, dx: r.w / 2, w: r.w });
  });

  test('34.11 i tipi restano salvando e riaprendo; un file senza tipo lo prende dalla punta', async ({ omni, page }) => {
    const s = await sequence(page);
    await page.evaluate((s) => { const l = App.find(s.sync); l.seqMsg = 'async'; App.changed(); }, s);
    await omni.reopen();
    expect(await look(page, s.sync)).toEqual(['async', 'openArrow', 'solid', 'richiesta()']);
    expect(await look(page, s.destroy)).toEqual(['destroy', 'filledArrow', 'solid', '«destroy»']);
    // drawn before the kinds: an open head was an asynchronous message
    await page.evaluate((s) => { const l = App.find(s.sync); delete l.seqMsg; l.head = 'openArrow'; l.stroke = { ...l.stroke, pattern: 'dash' }; App.changed(); }, s);
    expect((await look(page, s.sync))[0]).toBe('reply');
  });
});
