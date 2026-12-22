// 3.16 Oggetti complessi: diagrammi a layout automatico inseriti come oggetti nel disegno (strumento Oggetto della
// barra a sinistra), in alternativa al layout di un intero livello. Un oggetto è un gruppo con un layout proprio: si
// seleziona, sposta e ridimensiona intero; con un secondo clic (o Modifica parti) si lavora sulle sue parti con la
// barra del suo stile; l'inspector ne cambia lo stile o lo converte in un disegno normale.
import { test, expect } from './support/omni.mjs';

const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
const flyout = (page) => page.locator('#object-flyout');
/** Inserisce un oggetto del tipo dato con un clic nel punto (x, y) della pagina. */
async function place(omni, page, kind, x, y) {
  if (['class', 'activity', 'sequence'].includes(kind)) { // i modelli UML sono nello strumento Modello
    await page.locator('[data-rail-model]').click();
    await page.locator(`#chooser-flyout [data-choose-item="uml:${kind}"]`).click();
  } else {
    await page.locator('[data-rail-object]').click();
    await flyout(page).locator(`[data-object-kind="${kind}"]`).click();
  }
  await omni.clickAt(x, y);
  return page.evaluate(() => { const h = App.selectedDiagram(); return h && h.id; });
}
/** L'oggetto: gruppo, layout, membri e loro geometria. */
const diagram = (page, gid) => page.evaluate((gid) => {
  const g = Model.groupById(App.canvas(), gid), h = App.host(gid);
  return g && { name: g.name, layout: g.layout && JSON.parse(JSON.stringify(g.layout)), members: h ? h.objects.map(o => ({ id: o.id, type: o.type, text: o.text, x: o.x, y: o.y, w: o.w, h: o.h, header: !!o.layoutLane, from: o.from, to: o.to })) : [],
    bounds: h && Layout.config(h) ? Layout.bounds(h) : null };
}, gid);
const nodes = (d) => d.members.filter(m => m.type !== 'line' && !m.header);

test.describe('3.16 Oggetti complessi', () => {
  test('3.16.1 Oggetto, sotto Penna, apre in orizzontale i cinque tipi; un clic sul disegno inserisce una gerarchia già disposta e selezionata', async ({ omni, page }) => {
    const items = await page.locator('.rail-tools > .rail-item').evaluateAll(bs => bs.map(b => b.querySelector('span:not(.ms)')?.textContent));
    expect(items.indexOf('Oggetto')).toBe(items.indexOf('Testo') + 1);
    expect(items.indexOf('Modello')).toBe(items.indexOf('Oggetto') + 1);      // lo strumento Modello (19.1)
    expect(items.indexOf('Computed')).toBe(items.indexOf('Modello') + 1);     // lo strumento Computed (10.30)
    expect(items.at(-1)).toBe('Computed'); // l'ultimo strumento: l'Editor punti è nella barra dei Comandi (U2)
    await page.locator('[data-rail-object]').click();
    const kinds = flyout(page).locator('[data-object-kind]');
    await expect(kinds).toHaveText(['Gerarchia', 'Radiale', 'Ortogonale']);   // metamodelli e UML nello strumento Modello (19.1, 32.1)
    // in riga, a destra del pulsante
    const bb = await kinds.evaluateAll(bs => bs.map(b => b.getBoundingClientRect().toJSON())), rb = await page.locator('[data-rail-object]').boundingBox();
    expect(new Set(bb.map(b => Math.round(b.top))).size).toBe(1);
    for (let i = 1; i < bb.length; i++) expect(bb[i].left).toBeGreaterThan(bb[i - 1].left);
    expect(bb[0].left).toBeGreaterThan(rb.x + rb.width);
    // un clic altrove lo chiude
    await omni.clickAt(600, 500);
    await expect(flyout(page)).toHaveCount(0);
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    expect(gid).toBeTruthy();
    await expect(flyout(page)).toHaveCount(0);
    expect(await page.evaluate(() => App.tool)).toBe('select');
    const d = await diagram(page, gid);
    expect(d.name).toBe('Gerarchia');
    expect(d.layout.type).toBe('hierarchical');
    // radice e due figli, già disposti: i figli sotto la radice, l'angolo in alto a sinistra nel punto del clic
    const ns = nodes(d), root = ns.find(n => n.text === 'Radice');
    expect(ns.length).toBe(3); expect(d.members.filter(m => m.type === 'line').length).toBe(2);
    for (const n of ns) if (n !== root) expect(n.y).toBeGreaterThan(root.y + root.h);
    expect(Math.abs(d.bounds.x - 200)).toBeLessThanOrEqual(10); expect(Math.abs(d.bounds.y - 150)).toBeLessThanOrEqual(10);
    // il livello resta senza layout; l'oggetto è selezionato intero: inspector, cornice viola e barra del suo stile
    expect(await page.evaluate(() => App.activeLayer().layout)).toBeFalsy();
    await expect(page.locator('#inspector .inspector-heading strong, #inspector strong').first()).toHaveText('Oggetto – Gerarchia');
    await expect(page.locator('.layout-frame')).toHaveCount(1);
    await expect(page.locator('.handle[data-multi-handle]')).toHaveCount(0);
    await expect(page.locator('#overlay [data-group-frame]')).toHaveCount(0); // niente cornice del gruppo, solo quella viola
    await expect(page.locator('#selection-chips button')).toHaveCount(0);
    await expect(bar(page)).toBeVisible();
    await expect(bar(page)).toContainText('Gerarchia');
  });

  test('3.16.2 i cinque tipi: radiale, ortogonale, attività con le corsie, sequenza con le linee di vita; due oggetti indipendenti', async ({ omni, page }) => {
    const r = await place(omni, page, 'radial', 100, 100);
    let d = await diagram(page, r);
    expect(d.layout.type).toBe('radial'); expect(nodes(d).length).toBe(5);
    const o = await place(omni, page, 'orthogonal', 100, 600);
    d = await diagram(page, o);
    expect(d.layout.type).toBe('orthogonal');
    const line = d.members.find(m => m.type === 'line');
    const pts = await page.evaluate((id) => Model.routePoints(App.find(id), App.find), line.id);
    for (let i = 1; i < pts.length; i++) expect(Math.abs(pts[i].x - pts[i - 1].x) < .01 || Math.abs(pts[i].y - pts[i - 1].y) < .01).toBe(true);
    const a = await place(omni, page, 'activity', 700, 100);
    d = await diagram(page, a);
    expect(d.layout).toMatchObject({ type: 'swimlane', kind: 'activity' });
    expect(d.members.filter(m => m.header).map(m => m.text)).toEqual(['Corsia 1', 'Corsia 2', 'Corsia 3']);
    await expect(page.locator('#content .lane-body')).toHaveCount(3);
    const s = await place(omni, page, 'sequence', 700, 600);
    d = await diagram(page, s);
    expect(d.layout).toMatchObject({ type: 'swimlane', kind: 'sequence' });
    await expect(page.locator('#content .lane-lifeline')).toHaveCount(3);
    await expect(page.locator('#content .lane-body')).toHaveCount(3);
    // quattro oggetti, ciascuno col suo gruppo; il livello non ha layout
    expect(await page.evaluate(() => App.canvas().groups.filter(g => g.layout).length)).toBe(4);
    expect(await page.evaluate(() => App.activeLayer().layout)).toBeFalsy();
    // la sequenza: ＋ Attivazione, entrando nell'oggetto e selezionata una corsia, aggiunge un'attivazione all'oggetto
    await page.evaluate((gid) => { const h = App.host(gid); App.enterFocus(gid, h.objects[0]); App.render(); }, s);
    await ui(page).locator('[data-layout-op="add-node"]').click();
    const act = await page.evaluate(() => { const o = App.selectedObjects()[0]; return { group: o.group, magnets: o.magnets }; });
    expect(act).toEqual({ group: s, magnets: 'lr' });
  });

  test('3.16.3 trascinato si sposta intero e il layout lo segue; frecce; ⌘Z', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    const d0 = await diagram(page, gid), root = nodes(d0).find(n => n.text === 'Radice');
    await omni.drag(root.x + root.w / 2, root.y + root.h / 2, root.x + root.w / 2 + 200, root.y + root.h / 2 + 100);
    const d1 = await diagram(page, gid);
    for (const n of nodes(d1)) { const m = nodes(d0).find(x => x.id === n.id); expect(Math.abs(n.x - m.x - 200)).toBeLessThanOrEqual(10); expect(Math.abs(n.y - m.y - 100)).toBeLessThanOrEqual(10); }
    // resta selezionato intero (non è entrato nell'oggetto)
    expect(await page.evaluate(() => App.focusGroup)).toBeFalsy();
    expect(await page.evaluate(() => App.selectedDiagram()?.id)).toBe(gid);
    await omni.key('ArrowRight');
    const d2 = await diagram(page, gid);
    expect(d2.bounds.x).toBeCloseTo(d1.bounds.x + 1, 5);
    await omni.cmd('z'); await omni.cmd('z');
    expect(nodes(await diagram(page, gid))).toEqual(nodes(d0));
  });

  test('3.16.4 un secondo clic entra nell\'oggetto: si selezionano le parti e la barra le modifica; i nuovi nodi ne fanno parte; Esc esce', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    const root = nodes(await diagram(page, gid)).find(n => n.text === 'Radice');
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2);
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid);
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2);
    expect(await page.evaluate(() => App.selection)).toEqual([root.id]);
    await ui(page).locator('[data-layout-op="add-child"]').click();
    const d = await diagram(page, gid);
    expect(nodes(d).length).toBe(4);
    const child = await page.evaluate(() => App.selectedObjects()[0]);
    expect(child.group).toBe(gid);
    expect(child.y).toBeGreaterThan(root.y + root.h);
    // anche la linea verso il nuovo figlio è dell'oggetto
    expect(d.members.filter(m => m.type === 'line').length).toBe(3);
    await page.evaluate(() => document.activeElement.blur()); // il pulsante della barra non tiene più la tastiera
    await omni.key('Escape');
    expect(await page.evaluate(() => App.focusGroup)).toBeFalsy();
    // anche dal pulsante dell'inspector
    await page.evaluate((gid) => { App.select(App.host(gid).objects.map(o => o.id), false, { raw: true }); App.render(); }, gid);
    await omni.barRun('diagram.editParts');
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid);
  });

  test('3.16.5 Converti in disegno: un gruppo normale; attività e sequenza tengono corsie e linee di vita come forme; ⌘Z', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    // lo stile non si cambia dall'inspector
    await expect(page.locator('[data-diagram-kind]')).toHaveCount(0);
    const d = await diagram(page, gid);
    await omni.barRun('diagram.convert');
    expect(await page.evaluate((gid) => { const g = Model.groupById(App.canvas(), gid); return g && !g.layout; }, gid)).toBe(true);
    expect(await page.evaluate(() => App.selectedDiagram())).toBeNull();
    await expect(page.locator('#inspector strong').first()).toHaveText('Gerarchia');
    const n = nodes(d)[0];
    await omni.clickAt(n.x + n.w / 2, n.y + n.h / 2); // entra nel gruppo
    await omni.drag(n.x + n.w / 2, n.y + n.h / 2, n.x + n.w / 2 + 60, n.y + n.h / 2);
    expect(await page.evaluate((id) => App.find(id).x, n.id)).toBeCloseTo(n.x + 60, 0);
    await omni.cmd('z'); await omni.cmd('z');
    expect((await diagram(page, gid)).layout.type).toBe('hierarchical');
    // attività: i corpi delle corsie diventano rettangoli dietro alle intestazioni, del colore dell'intestazione schiarito
    const a = await place(omni, page, 'activity', 100, 500);
    const lanes0 = await page.evaluate(() => [...document.querySelectorAll('#content .lane-body')].map(r => ['x', 'y', 'width', 'height'].map(k => +r.getAttribute(k))));
    await omni.barRun('diagram.convert');
    await expect(page.locator('#content .lane-body')).toHaveCount(0);
    let parts = await page.evaluate((gid) => App.activeLayer().objects.filter(o => o.group === gid).map(o => ({ type: o.type, text: o.text, box: [o.x, o.y, o.w, o.h], fill: o.fill && o.fill.type !== 'none' ? o.fill.color : null })), a);
    const bodies = parts.filter(o => o.type !== 'line' && !o.text);
    expect(bodies.map(b => b.box)).toEqual(lanes0);
    for (const b of bodies) expect(b.fill).toBe('#fbfcfd');
    expect(parts.findIndex(o => o.text === 'Corsia 1')).toBeGreaterThan(parts.findIndex(o => !o.text)); // dietro alle intestazioni
    // sequenza: le linee di vita diventano linee tratteggiate, non collegate, dell'oggetto
    const q = await place(omni, page, 'sequence', 800, 100);
    const life0 = await page.evaluate(() => [...document.querySelectorAll('#content .lane-lifeline')].slice(-3).map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k))));
    await omni.barRun('diagram.convert');
    await expect(page.locator('#content .lane-lifeline')).toHaveCount(0);
    parts = await page.evaluate((gid) => App.activeLayer().objects.filter(o => o.group === gid && o.type === 'line').map(o => ({ pts: Model.routePoints(o, App.find).flatMap(p => [p.x, p.y]), pattern: o.stroke.pattern, from: o.from, to: o.to })), q);
    expect(parts.map(l => l.pts)).toEqual(life0);
    for (const l of parts) { expect(l.pattern).toBe('dash'); expect(l.from || l.to || null).toBeNull(); }
    await omni.cmd('z');
    await expect(page.locator('#content .lane-lifeline')).toHaveCount(3);
    expect(await page.evaluate((gid) => App.activeLayer().objects.filter(o => o.group === gid && o.type === 'line').length, q)).toBe(0);
  });

  test('3.16.8 inspector dell\'oggetto: geometria dell\'oggetto intero, tratto per tutte le parti, riempimento e ombra per le forme; niente immagine né magneti', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    expect(await omni.panes()).toEqual(['geometry', 'stroke', 'fill', 'text', 'shadow']);   // il box del profilo solo per uno Script
    await expect(page.locator('#add-properties [data-add-property="image"], #add-properties [data-add-property="magnetsConnections"]')).toHaveCount(0);
    // geometria: X e Y dell'oggetto intero, rotazione e capovolgimento nascosti
    const b0 = (await diagram(page, gid)).bounds;
    const geo = omni.pane('geometry');
    await omni.openPane('geometry');
    await expect(geo.locator('[data-geo="x"]')).toHaveValue(String(Math.round(b0.x)));
    await expect(geo.locator('[data-k="rotation"]:visible')).toHaveCount(0);
    await omni.setField('[data-geo="x"]', 300, 'geometry');
    let b = (await diagram(page, gid)).bounds;
    expect(b.x).toBeCloseTo(300, 0); expect(b.y).toBeCloseTo(b0.y, 0); expect(b.w).toBeCloseTo(b0.w, 0);
    // W allarga il diagramma, le forme restano della loro misura
    await omni.setField('[data-geo="w"]', Math.round(b0.w + 120), 'geometry');
    const d1 = await diagram(page, gid);
    expect(d1.bounds.w).toBeGreaterThan(b0.w + 60);
    for (const n of nodes(d1)) { expect(n.w).toBe(100); expect(n.h).toBe(50); }
    // tratto: forme e linee
    await omni.choosePaletteColor('stroke.color', '#ff3b30');
    let parts = await page.evaluate((gid) => App.host(gid).objects.map(o => ({ type: o.type, stroke: o.stroke.color, fill: o.fill && o.fill.type !== 'none' ? o.fill.color : null, shadow: o.shadow && o.shadow.type })), gid);
    for (const p of parts) expect(p.stroke).toBe('#ff3b30');
    // riempimento: solo le forme
    await (await omni.openPalette('fill.color')).nth(2).click();
    parts = await page.evaluate((gid) => App.host(gid).objects.map(o => ({ type: o.type, fill: o.fill && o.fill.type !== 'none' ? o.fill.color : null, shadow: o.shadow && o.shadow.type })), gid);
    const fills = parts.filter(p => p.type !== 'line').map(p => p.fill);
    expect(fills[0]).toBeTruthy(); expect(new Set(fills).size).toBe(1);
    for (const p of parts.filter(p => p.type === 'line')) expect(p.fill).toBeNull();
    // ombra: solo le forme
    await omni.setField('shadow.type', 'drop', 'shadow');
    parts = await page.evaluate((gid) => App.host(gid).objects.map(o => ({ type: o.type, shadow: o.shadow && o.shadow.type })), gid);
    for (const p of parts) expect(p.shadow).toBe(p.type === 'line' ? 'none' : 'drop');
    // testo: la dimensione per tutte le parti col testo
    await omni.setField('font.size', 18, 'text');
    expect(await page.evaluate((gid) => App.host(gid).objects.filter(o => o.type !== 'line').map(o => o.font.size), gid)).toEqual([18, 18, 18]);
  });

  test('3.16.6 un livello con layout non tocca gli oggetti che contiene; copia e incolla di un oggetto', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 500, 400);
    const d0 = await diagram(page, gid);
    // forme libere collegate nello stesso livello, poi layout gerarchico del livello
    await page.evaluate(() => { const a = App.makeShape(60, 60, 80, 40), b = App.makeShape(60, 200, 80, 40); App.addObject(a); App.addObject(b); App.addObject(App.makeLine(Model.center(a), Model.center(b), a.id, b.id)); App.changed(); App.setLayerLayout(App.activeLayer(), 'hierarchical'); });
    expect(await page.evaluate(() => Layout.graph(App.activeLayer()).nodes.length)).toBe(2);
    expect(nodes(await diagram(page, gid))).toEqual(nodes(d0));
    await page.evaluate(() => App.setLayerLayout(App.activeLayer(), 'none'));
    // copia e incolla: un altro oggetto, col suo layout, spostato di poco
    await page.evaluate((gid) => { App.select(App.host(gid).objects.map(o => o.id), false, { raw: true }); App.render(); }, gid);
    await omni.cmd('c'); await omni.cmd('v');
    const copy = await page.evaluate(() => App.selectedDiagram()?.id);
    expect(copy).toBeTruthy(); expect(copy).not.toBe(gid);
    const d1 = await diagram(page, copy);
    expect(d1.layout.type).toBe('hierarchical');
    expect(nodes(d1).length).toBe(3);
    expect(d1.bounds.x).toBeGreaterThan(d0.bounds.x); expect(d1.bounds.x - d0.bounds.x).toBeLessThanOrEqual(30);
    // l'originale non cambia
    expect(nodes(await diagram(page, gid))).toEqual(nodes(d0));
  });

  test('3.16.7 ortogonale: dentro l\'oggetto, forme e linee disegnate ne fanno parte e le linee si instradano', async ({ omni, page }) => {
    const gid = await place(omni, page, 'orthogonal', 200, 200);
    const d0 = await diagram(page, gid), [a] = nodes(d0);
    await omni.clickAt(a.x + a.w / 2, a.y + a.h / 2); // entra
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid);
    const b = d0.bounds;
    const s = await omni.drawShape(b.x + b.w / 2 - 20, b.y + b.h / 2 - 15, 40, 30);
    expect(s.group).toBe(gid);
    const l = await omni.drawLine(a.id, s.id);
    expect(l.group).toBe(gid);
    // la cornice d'esempio è alta quanto i nodi: la forma resta in linea e basta un tratto, ma ortogonale
    const route = () => page.evaluate((id) => Model.routePoints(App.find(id), App.find), l.id);
    const orto = (pts) => { for (let i = 1; i < pts.length; i++) expect(Math.abs(pts[i].x - pts[i - 1].x) < .01 || Math.abs(pts[i].y - pts[i - 1].y) < .01).toBe(true); };
    let pts = await route();
    expect(pts.length).toBeGreaterThanOrEqual(2); orto(pts);
    // spostata più in alto, la linea si piega ad angolo retto
    await page.evaluate((id) => { App.checkpoint(); App.find(id).y -= 80; App.changed(); }, s.id);
    pts = await route();
    expect(pts.length).toBeGreaterThan(2); orto(pts);
    await omni.cmd('z');
    // la forma nuova sta sulla griglia dell'oggetto
    const sh = await page.evaluate((id) => App.find(id), s.id);
    expect(sh.x % 10).toBe(0); expect(sh.y % 10).toBe(0);
  });
  test('3.16.8 una forma disegnata fuori dalla cornice resta indipendente anche durante la modifica delle parti', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    const d = await diagram(page, gid), root = nodes(d).find(n => n.text === 'Radice');
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2);
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid);
    // con uno strumento di disegno attivo la cornice si evidenzia e dice cosa succede
    await page.evaluate(() => App.setTool('shape'));
    await expect(page.locator('#overlay .layout-frame.drawing')).toHaveCount(1);
    await expect(page.locator('#overlay .layout-frame-hint')).toContainText('Disegna dentro la cornice per aggiungere a «Gerarchia»');
    const s = await omni.drawShape(60, 440, 80, 50);
    expect(s.group).toBeFalsy();
    expect(await page.evaluate(() => App.focusGroup)).toBeFalsy();
    await expect(page.locator('.app-toast'), 'un avviso dice che resta libera').toContainText('fuori dalla cornice di «Gerarchia»');
    await expect(page.locator('#overlay .layout-frame-hint')).toHaveCount(0);
    expect((await diagram(page, gid)).members.length).toBe(d.members.length);
    await omni.cmd('z');
    expect(await omni.obj(s.id)).toBeUndefined();
    await omni.cmd('Shift+z');
    expect((await omni.obj(s.id)).group).toBeFalsy();
  });

  test('3.16.9 cancellare una forma dentro l\'oggetto toglie anche le sue connessioni; fuori da un oggetto la linea resta, libera; ⌘Z', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    let d = await diagram(page, gid);
    const lines = d.members.filter(m => m.type === 'line');
    expect(lines.length).toBe(2);
    const root = nodes(d).find(n => n.text === 'Radice'), leaf = nodes(d).find(n => n.id !== root.id);
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2); // entra nell'oggetto
    await omni.clickAt(leaf.x + leaf.w / 2, leaf.y + leaf.h / 2);
    expect(await page.evaluate(() => App.selection)).toEqual([leaf.id]);
    await omni.key('Backspace');
    d = await diagram(page, gid);
    expect(nodes(d).map(n => n.id)).not.toContain(leaf.id);
    const left = d.members.filter(m => m.type === 'line');
    expect(left.length).toBe(1);
    expect(left.every(l => l.from !== leaf.id && l.to !== leaf.id)).toBe(true);
    expect(await page.evaluate((ids) => ids.filter(id => App.find(id)).length, lines.map(l => l.id))).toBe(1);
    await omni.cmd('z');
    d = await diagram(page, gid);
    expect(nodes(d).length).toBe(3); expect(d.members.filter(m => m.type === 'line').length).toBe(2);
    // fuori da un oggetto complesso la linea resta e diventa libera a quell'estremo
    await omni.key('Escape');
    await omni.clickEmpty();
    const a = await omni.drawShape(560, 420, 80, 50), b = await omni.drawShape(760, 420, 80, 50);
    const link = await omni.drawLine(a.id, b.id);
    await omni.key('Escape'); await omni.clickObj(a.id);
    expect(await page.evaluate(() => App.selection)).toEqual([a.id]);
    await omni.key('Backspace');
    const l = await omni.obj(link.id);
    expect(l).toBeTruthy(); expect(l.from).toBeNull(); expect(l.to).toBe(b.id);
  });

  test('3.16.10 «Modifica parti»: un clic su uno spazio vuoto dentro la cornice, o sulla maniglia in alto a sinistra, torna all\u2019oggetto e alle proprietà del layout', async ({ omni, page }) => {
    const gid = await place(omni, page, 'hierarchical', 200, 150);
    const enter = async () => {
      await page.evaluate((gid) => { App.select(App.host(gid).objects.map(o => o.id), false, { raw: true }); App.render(); }, gid);
      await omni.barRun('diagram.editParts');
      const n = await page.evaluate((gid) => App.host(gid).objects.find(o => o.type !== 'line').id, gid);
      await omni.clickObj(n);
      expect(await page.evaluate(() => [App.focusGroup, App.selection.length])).toEqual([gid, 1]);
      expect(await omni.panes()).not.toContain('diagram');
    };
    const atObject = async () => {
      expect(await page.evaluate(() => App.focusGroup)).toBeFalsy();
      expect(await page.evaluate((gid) => { const s = new Set(App.selection); return App.host(gid).objects.every(o => s.has(o.id)); }, gid)).toBe(true);
      expect(await page.evaluate(() => !!App.selectedDiagram())).toBe(true);   // l'oggetto intero (il box del profilo c'è solo per uno Script)
    };
    // uno spazio vuoto dentro la cornice: fra i nodi, lontano da forme e linee
    await enter();
    const spot = await page.evaluate((gid) => {
      const h = App.host(gid), b = Layout.bounds(h), objs = h.objects;
      for (let y = b.y + 4; y < b.y + b.h; y += 6) for (let x = b.x + 4; x < b.x + b.w; x += 6) {
        if (objs.some(o => { const q = Model.bbox([o], App.find); return x > q.x - 12 && x < q.x + q.w + 12 && y > q.y - 12 && y < q.y + q.h + 12; })) continue;
        return { x, y };
      }
      return { x: b.x - 8, y: b.y + b.h / 2 }; // il margine della cornice
    }, gid);
    await omni.clickAt(spot.x, spot.y);
    await atObject();
    // la maniglia in alto a sinistra della cornice, senza trascinare
    await enter();
    const hd = page.locator(`.layout-frame rect[data-handle="layout-move"][data-layer="${gid}"]`).last();
    const r = await hd.boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await atObject();
    // un trascinamento dentro la cornice resta una selezione delle parti
    await enter();
    const b = await page.evaluate((gid) => Layout.bounds(App.host(gid)), gid);
    await omni.drag(b.x - 10, b.y - 10, b.x + b.w + 10, b.y + b.h / 3);
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid);
    expect(await page.evaluate(() => App.selection.length)).toBeGreaterThan(0);
  });
});
