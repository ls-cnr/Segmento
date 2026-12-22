// 3.4–3.7 Inspector di testo libero, Area, Documento e stile iniziale degli strumenti.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';

async function selectArea(omni) { await omni.page.locator('#area-caption').click(); await expect(omni.heading()).toContainText('Area 1'); }
const canvas = (omni) => omni.page.evaluate(() => JSON.parse(JSON.stringify(App.canvas())));
const ck = (omni, k) => omni.page.locator(`#inspector .ins-scroll [data-ck="${k}"]:visible`).first();

test.describe('3.4 Inspector testo libero', () => {
  test('3.4.1 Geometria: spostare il testo dall\'inspector', async ({ omni }) => {
    const t = await omni.addText(200, 200, 'Etichetta');
    await omni.clickObj(t.id);
    await omni.setField('[data-geo="x"]', 50, 'geometry');
    expect((await omni.obj(t.id)).x).toBeCloseTo(50, 1);
  });
  test('3.4.2 Testo: dimensione e grassetto', async ({ omni }) => {
    const t = await omni.addText(200, 200, 'Etichetta');
    await omni.clickObj(t.id);
    await omni.setField('font.size', 30, 'text');
    await omni.pane('text').locator('[data-toggle="font.bold"]').click();
    const o = await omni.obj(t.id);
    expect(o.font.size).toBe(30); expect(o.font.bold).toBe(true);
  });
  test('3.4.3 il testo libero si adatta al contenuto quando cresce la dimensione', async ({ omni }) => {
    const t = await omni.addText(200, 200, 'Etichetta');
    await omni.clickObj(t.id);
    const w0 = (await omni.obj(t.id)).w;
    await omni.setField('font.size', 36, 'text');
    expect((await omni.obj(t.id)).w, 'la larghezza del testo libero segue il font').toBeGreaterThan(w0 * 1.5);
  });
  test('3.4.4 + Sagoma aggiunge al testo Sagoma, Riempimento e Tratto', async ({ omni, page }) => {
    const t = await omni.addText(200, 200, 'Etichetta');
    await omni.clickObj(t.id);
    await expect(page.locator('#add-properties [data-add-property]')).toHaveText(['+ Posizione del testo e tipografia', '+ Sagoma, riempimento e tratto', '+ Ombra e ombra del testo', '+ Magneti e connessioni', '+ Link e azioni', '+ Dati oggetto', '+ Note']);
    await omni.addProperty('outline');
    expect(await omni.panes()).toEqual(['geometry', 'text', 'outline']);
    for (const id of ['shape', 'fill', 'stroke']) await expect(omni.pane(id)).toBeVisible();
    await expect(page.locator('#add-properties [data-add-property]')).toHaveText(['+ Posizione del testo e tipografia', '+ Ombra e ombra del testo', '+ Magneti e connessioni', '+ Link e azioni', '+ Dati oggetto', '+ Note']);
    await expect(omni.pane('fill')).toBeVisible();
    await omni.setField('fill.type', 'solid', 'fill');
    await omni.choosePaletteColor('fill.color', '#ffcc00');
    await omni.setField('stroke.type', 'single', 'stroke');
    const o = await omni.obj(t.id);
    expect(o.fill).toMatchObject({ type: 'solid', color: '#ffcc00' });
    expect(o.stroke.type).toBe('single');
    await omni.clickEmpty(); await omni.clickObj(t.id);
    await expect.poll(() => omni.panes(), { message: 'un testo con riempimento mostra la Sagoma anche dopo' }).toContain('outline');
  });
  test('3.4.4b Posizione del testo su un Testo: Fuori, Ritaglia e Adatta si comportano in modo diverso', async ({ omni, page }) => {
    const t = await omni.addText(200, 200, 'Un testo abbastanza lungo per uscire dal riquadro');
    await omni.clickObj(t.id);
    expect((await omni.obj(t.id)).textFit, 'un testo nuovo si adatta al contenuto').toBe('resize');
    const w0 = (await omni.obj(t.id)).w;
    await omni.setField('textFit', 'overflow', 'textPosition');
    await omni.setField('[data-geo="w"]', 60, 'geometry');
    const box = () => page.evaluate(id => { const fo = document.querySelector(`#content [data-id="${id}"] foreignObject`), d = fo.querySelector('.og-text'); return { over: d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1, overflow: getComputedStyle(d).overflow }; }, t.id);
    let o = await omni.obj(t.id);
    expect([o.w, o.isText], 'Fuori: il riquadro resta di 60 e l\'oggetto resta un Testo').toEqual([60, true]);
    let b = await box();
    expect(b.over, 'Fuori: il testo esce dal riquadro').toBe(true);
    expect(b.overflow).toBe('visible');
    await omni.setField('textFit', 'crop', 'textPosition');
    b = await box();
    expect(b.overflow, 'Ritaglia: il testo eccedente è nascosto').toBe('hidden');
    expect((await omni.obj(t.id)).w).toBe(60);
    await omni.setField('textFit', 'resize', 'textPosition');
    o = await omni.obj(t.id);
    expect(o.w, 'Adatta: il riquadro torna alla misura del testo').toBeCloseTo(w0, -1);
    expect((await box()).over).toBe(false);
  });
  test('3.4.4c ridimensionare un Testo a mano lo passa a "Fuori" senza farlo diventare Forma', async ({ omni, page }) => {
    const t = await omni.addText(200, 200, 'Testo da ridimensionare');
    await omni.clickObj(t.id);
    const h = page.locator('#overlay .handle[data-handle="e"]').first();
    const r = await h.boundingBox();
    await omni.dragScreen({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, { x: r.x + 80, y: r.y + r.height / 2 });
    const o = await omni.obj(t.id);
    expect(o.isText).toBe(true); expect(o.textFit).toBe('overflow');
    await expect(omni.heading()).toContainText('Testo');
  });
  test('3.4.5 + Link e azioni sul testo', async ({ omni }) => {
    const t = await omni.addText(200, 200, 'Sito');
    await omni.clickObj(t.id);
    await omni.addProperty('action');
    await omni.setField('action.type', 'url', 'action');
    await omni.setField('action.url', 'https://example.org', 'action');
    expect((await omni.obj(t.id)).action.url).toBe('https://example.org');
  });
  test('3.4.6 il titolo dell\'inspector mostra il testo', async ({ omni }) => {
    const t = await omni.addText(200, 200, 'Mio titolo');
    await omni.clickObj(t.id);
    await expect(omni.heading()).toContainText('Mio titolo');
  });
});

test.describe('3.5 Inspector Area', () => {
  test('3.5.1 sezioni dell\'Area', async ({ omni }) => {
    await selectArea(omni);
    expect(await omni.panes()).toEqual(['csize', 'units', 'grid', 'cfill', 'bgimage', 'cdata', 'inheritance']);
  });
  test('3.5.2 Dimensioni: modalità Fissa con 2 × 2 pagine', async ({ omni, page }) => {
    await selectArea(omni);
    await omni.openPane('csize');
    await ck(omni, 'mode').selectOption('fixed');
    for (const k of ['pagesX', 'pagesY']) { const f = ck(omni, k); await f.fill('2'); await f.press('Enter'); }
    const c = await canvas(omni);
    expect(c.mode).toBe('fixed'); expect([c.pagesX, c.pagesY]).toEqual([2, 2]);
    const r = await omni.paper();
    expect(r.width).toBeGreaterThan(1000);
    await expect(page.locator('#area-caption')).toContainText('2 × 2 pagine');
  });
  test('3.5.3 Dimensioni: interruzioni di pagina visibili in modalità Fissa', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('csize');
    await ck(omni, 'mode').selectOption('fixed');
    const f = ck(omni, 'pagesX'); await f.fill('2'); await f.press('Enter');
    await expect(ck(omni, 'showPageBreaks')).toBeVisible();
    await ck(omni, 'showPageBreaks').setChecked(false);
    expect((await canvas(omni)).showPageBreaks).toBe(false);
  });
  test('3.5.4 Sfondo: colore e campione, trasparente', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill'); // palette del documento
    expect((await canvas(omni)).fill.color).toBe('#e0e0e0');
    await ck(omni, 'fill.type').selectOption('none');
    expect((await canvas(omni)).fill.type).toBe('none');
  });
  test('3.5.5 Unità: centimetri aggiornano la didascalia', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('units');
    const opts = await ck(omni, 'units').locator('option').evaluateAll(os => os.map(o => o.value));
    const cm = opts.find(v => /cm|centim/i.test(v)) || opts[1];
    await ck(omni, 'units').selectOption(cm);
    expect((await canvas(omni)).units).toBe(cm);
    await expect(page.locator('#area-caption')).toContainText(' cm');
  });
  test('3.5.6 Griglia: passo, suddivisioni e opzioni', async ({ omni }) => {
    await selectArea(omni); await omni.openPane('grid');
    let f = ck(omni, 'grid.major'); await f.fill('36'); await f.press('Enter');
    f = ck(omni, 'grid.minor'); await f.fill('3'); await f.press('Enter');
    for (const k of ['grid.show', 'grid.snap', 'grid.front']) await ck(omni, k).setChecked(true);
    const g = (await canvas(omni)).grid;
    expect(g).toMatchObject({ major: 36, minor: 3, show: true, snap: true, front: true });
  });
  test('3.5.7 Griglia: "Aggancia alla griglia" fa scattare la creazione sulla griglia', async ({ omni }) => {
    await selectArea(omni); await omni.openPane('grid');
    const f = ck(omni, 'grid.major'); await f.fill('20'); await f.press('Enter');
    const m = ck(omni, 'grid.minor'); await m.fill('1'); await m.press('Enter');
    await ck(omni, 'grid.snap').setChecked(true);
    const s = await omni.drawShape(103, 107, 91, 47);
    for (const v of [s.x, s.y, s.w, s.h]) expect(v % 20, `valore ${v} non agganciato al passo 20`).toBeCloseTo(0, 5);
  });
  test('3.5.8 Dati area: nome dell\'area aggiorna didascalia e Livelli', async ({ omni, page }) => {
    await selectArea(omni);
    await omni.openPane('cdata');
    const f = ck(omni, 'name'); await f.fill('Processo'); await f.press('Enter'); await f.blur();
    expect((await canvas(omni)).name).toBe('Processo');
    await expect(page.locator('#area-caption')).toContainText('Processo');
  });
  test('3.5.9 l\'area non ha un layout proprio: niente riquadro Layout né "Applica layout" (si usano gli oggetti complessi)', async ({ omni, page }) => {
    await selectArea(omni);
    expect(await omni.panes()).not.toContain('layout');
    expect(await page.evaluate(() => 'layout' in App.canvas())).toBe(false);
    expect(await page.evaluate(() => typeof App.layout)).toBe('undefined');
  });
  test('3.5.10 Immagine di sfondo: Scegli immagine…', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('bgimage');
    const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
    await omni.pane('bgimage').locator('[data-cmd="setBg"]').click();
    const fc = await chooser;
    expect(fc, 'il selettore file si apre').toBeTruthy();
    await fc.setFiles('assets/icon.png');
    await expect.poll(async () => !!(await canvas(omni)).background?.src || !!(await canvas(omni)).background?.image).toBe(true);
  });
  test('3.5.11 badge Ereditato → Personalizzato e ripristino dal Documento', async ({ omni }) => {
    await selectArea(omni);
    const badge = (id) => omni.pane(id).locator('[data-inherited-badge]');
    for (const id of ['csize', 'units', 'grid', 'cfill']) await expect(badge(id)).toHaveText(/Ereditato/);
    await omni.openPane('grid');
    const f = ck(omni, 'grid.major'); await f.fill('40'); await f.press('Enter');
    await expect(badge('grid')).toHaveText(/Personalizzato/);
    await expect(badge('csize')).toHaveText(/Ereditato/);
    expect((await canvas(omni)).inherit.grid).toBe(false);
    const master = await omni.page.evaluate(() => App.doc.master.grid.major);
    await badge('grid').locator('[data-reset-section="grid"]').click();
    await expect(badge('grid')).toHaveText(/Ereditato/);
    await expect(omni.pane('grid'), 'il ripristino non comprime la sezione').not.toHaveClass(/collapsed/);
    expect((await canvas(omni)).grid.major).toBe(master);
    await omni.page.locator('#modern-undo').click();
    expect((await canvas(omni)).grid.major, 'il ripristino è annullabile').toBe(40);
  });
  test('3.5.12 sezione Ereditarietà: riepilogo e "Ripristina tutto dal Documento"', async ({ omni }) => {
    await selectArea(omni); await omni.openPane('inheritance');
    const pane = omni.pane('inheritance'), btn = pane.locator('[data-modern-action="reset-all-inheritance"]');
    await expect(pane).toContainText('Tutte le sezioni seguono il Documento');
    await expect(btn).toBeDisabled();
    await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill'); // palette del documento
    await omni.openPane('units');
    const opts = await ck(omni, 'units').locator('option').evaluateAll(os => os.map(o => o.value));
    await ck(omni, 'units').selectOption(opts.find(v => v !== opts[0]));
    await expect(pane).toContainText('Sfondo'); await expect(pane).toContainText('Unità');
    await btn.click();
    const c = await canvas(omni), m = await omni.page.evaluate(() => App.doc.master);
    expect(c.inherit).toEqual({ csize: true, units: true, grid: true, cfill: true });
    expect([c.fill.color, c.units]).toEqual([m.fill.color, m.units]);
    await expect(btn).toBeDisabled();
  });
  test('3.5.14 Unità: la scala (5 px = 1 cm) vale per geometria, griglia, arrotondamento, margini e barra del layout', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('units');
    await ck(omni, 'units').selectOption('cm');
    await expect(ck(omni, 'scale')).toHaveValue('28.35');            // senza scala: il cm vero
    const sc = ck(omni, 'scale'); await sc.fill('5'); await sc.press('Enter');
    expect(await canvas(omni)).toMatchObject({ units: 'cm', scale: 5 });
    await expect(omni.pane('units').locator('[data-len-unit]')).toHaveText('cm');
    await expect(page.locator('#area-caption')).toContainText(' cm');
    // la griglia (72 pt) si legge e si scrive in cm
    await omni.openPane('grid');
    await expect(ck(omni, 'grid.major')).toHaveValue('14.4');
    await expect(omni.pane('grid').locator('[data-len-unit]')).toHaveText('cm');
    const g = ck(omni, 'grid.major'); await g.fill('4'); await g.press('Enter');
    expect((await canvas(omni)).grid.major).toBe(20);
    // un rettangolo di 100 × 50 px misura 20 × 10 cm; W = 30 cm lo porta a 150 px
    const s = await omni.drawShape(100, 100, 100, 50);
    await omni.openPane('geometry');
    await expect(page.locator('#inspector [data-geo="w"]')).toHaveValue('20');
    await expect(page.locator('#inspector [data-geo="h"]')).toHaveValue('10');
    const w = page.locator('#inspector [data-geo="w"]'); await w.fill('30'); await w.press('Enter');
    expect((await omni.obj(s.id)).w).toBe(150);
    // arrotondamento degli spigoli in cm
    await omni.openPane('shape');
    const r = page.locator('#inspector [data-k="radius"]:visible').first(); await r.fill('2'); await r.press('Enter');
    expect((await omni.obj(s.id)).radius).toBe(10);
    await expect(r).toHaveValue('2');
    // cambiare unità conserva la scala: 5 px = 1 cm diventa 0,5 px = 1 mm
    await selectArea(omni); await omni.openPane('units');
    await ck(omni, 'units').selectOption('mm');
    expect((await canvas(omni)).scale).toBeCloseTo(0.5, 6);
    // le distanze della barra del layout sono nell'unità
    await page.evaluate(() => { App.canvas().units = 'cm'; App.canvas().scale = 5; App.diagramFrom(null, 'hierarchical'); App.select(App.diagramHosts()[0].objects.map(o => o.id), false, { raw: true }); App.render(); });
    const rank = page.locator('#layout-params [data-layout-k="rankSep"]');
    await expect(rank).toHaveAttribute('aria-valuetext', '12 cm');
    await rank.fill('80');
    await expect(rank).toHaveAttribute('aria-valuetext', '16 cm');
    expect(await page.evaluate(() => App.diagramHosts()[0].layout.rankSep)).toBe(80);
  });
  test('3.5.15 Documento: i margini sono nell\'unità del Documento', async ({ omni, page }) => {
    await page.evaluate(() => { const m = Model.ensureInheritance(App.doc).master; m.units = 'cm'; m.scale = 10; Model.applyMaster(App.doc); App.doc.margins.top = 50; App.changed(); });
    await page.evaluate(() => ModernUI.selectEntity('document'));
    await omni.openPane('margins');
    const top = page.locator('#inspector [data-dk="margins.top"]');
    await expect(top).toHaveValue('5');
    await top.fill('2'); await top.press('Enter');
    expect(await page.evaluate(() => App.doc.margins.top)).toBe(20);
  });
  test('3.5.16 Ereditarietà: trasferire una sezione al Documento la passa alle aree che ereditano', async ({ omni, page }) => {
    await page.evaluate(() => { App.addCanvas(); App.switchCanvas(0); });
    await selectArea(omni); await omni.openPane('grid');
    const f = ck(omni, 'grid.major'); await f.fill('40'); await f.press('Enter');
    const badge = (id) => omni.pane(id).locator('[data-inherited-badge]');
    await expect(badge('grid')).toHaveText(/Personalizzato/);
    await badge('grid').locator('[data-push-section="grid"]').click();
    await expect(badge('grid')).toHaveText(/Ereditato/);
    const st = await page.evaluate(() => ({ m: App.doc.master.grid.major, a: App.doc.canvases[0].grid.major, b: App.doc.canvases[1].grid.major, inh: App.doc.canvases[0].inherit.grid }));
    expect(st).toEqual({ m: 40, a: 40, b: 40, inh: true });
    await omni.page.locator('#modern-undo').click();
    expect(await page.evaluate(() => [App.doc.master.grid.major, App.doc.canvases[1].grid.major])).not.toEqual([40, 40]);
  });
  test('3.5.17 Ereditarietà: "Trasferisci tutto al Documento" con unità e scala', async ({ omni, page }) => {
    await page.evaluate(() => { App.addCanvas(); App.switchCanvas(0); });
    await selectArea(omni); await omni.openPane('inheritance');
    const pane = omni.pane('inheritance'), btn = pane.locator('[data-modern-action="push-all-inheritance"]');
    await expect(btn).toBeDisabled();
    await omni.openPane('units');
    await ck(omni, 'units').selectOption('cm');
    const sc = ck(omni, 'scale'); await sc.fill('5'); await sc.press('Enter');
    await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill'); // palette del documento
    await expect(btn).toBeEnabled();
    await btn.click();
    const st = await page.evaluate(() => ({ m: [App.doc.master.units, App.doc.master.scale, App.doc.master.fill.color], b: [App.doc.canvases[1].units, App.doc.canvases[1].scale, App.doc.canvases[1].fill.color], inh: App.doc.canvases[0].inherit }));
    expect(st.m).toEqual(['cm', 5, '#e0e0e0']);
    expect(st.b).toEqual(['cm', 5, '#e0e0e0']);
    expect(st.inh).toEqual({ csize: true, units: true, grid: true, cfill: true });
    await expect(btn).toBeDisabled();
  });
  test('3.5.13 le modifiche dell\'Area sono annullabili', async ({ omni }) => {
    await selectArea(omni); await omni.openPane('cfill');
    const c0 = (await canvas(omni)).fill.color;
    await omni.choosePaletteColor('fill.color', '#b7b7b7', 'cfill'); // palette del documento
    await omni.page.locator('#modern-undo').click();
    expect((await canvas(omni)).fill.color).toBe(c0);
  });
});

test.describe('3.6 Inspector Documento', () => {
  const openDoc = async (omni) => { await omni.openPanel('layers'); await omni.page.locator('[data-entity="document"]').click(); await expect(omni.heading()).toContainText('Documento'); };
  test('3.6.1 sezioni del Documento', async ({ omni }) => {
    await openDoc(omni);
    const panes = await omni.panes();
    for (const p of ['csize', 'units', 'grid', 'cfill', 'navigation']) expect(panes).toContain(p);
  });
  test('3.6.2 i valori master del Documento passano alle aree che ereditano', async ({ omni, page }) => {
    await openDoc(omni);
    await omni.openPane('grid');
    await expect(ck(omni, 'grid.major')).toBeEnabled();
    const f = ck(omni, 'grid.major'); await f.fill('48'); await f.press('Enter');
    expect(await page.evaluate(() => App.doc.master.grid.major)).toBe(48);
    expect((await canvas(omni)).grid.major).toBe(48);
    await omni.openPane('csize');
    await ck(omni, 'mode').selectOption('fixed');
    expect((await canvas(omni)).mode).toBe('fixed');
    await page.locator('#modern-undo').click();
    expect((await canvas(omni)).mode, 'annullabile').not.toBe('fixed');
  });
  test('3.6.6 una sezione personalizzata nell\'Area non segue il Documento', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#b7b7b7', 'cfill'); // palette del documento
    await openDoc(omni); await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill'); // palette del documento
    await omni.openPane('grid');
    const f = ck(omni, 'grid.major'); await f.fill('30'); await f.press('Enter');
    const c = await canvas(omni);
    expect(c.fill.color, 'sfondo personalizzato invariato').toBe('#b7b7b7');
    expect(c.grid.major, 'griglia ereditata aggiornata').toBe(30);
  });
  test('3.6.7 una nuova area eredita i valori del Documento', async ({ omni, page }) => {
    await openDoc(omni); await omni.openPane('cfill');
    await omni.choosePaletteColor('fill.color', '#e0e0e0', 'cfill'); // palette del documento
    await page.locator('[data-layer-action="area"]').click();
    await expect(omni.heading()).toContainText('Area 2');
    const c = await canvas(omni);
    expect(c.fill.color).toBe('#e0e0e0');
    expect(Object.values(c.inherit).every(Boolean)).toBe(true);
    await expect(omni.pane('cfill').locator('[data-inherited-badge]')).toHaveText(/Ereditato/);
  });
  test('3.6.3 Navigazione documento: Guide apre il pannello Guide', async ({ omni, page }) => {
    await openDoc(omni); await omni.openPane('navigation');
    await page.locator('[data-modern-action="guides"]').click();
    await expect(page.locator('#modern-panel-head strong')).toHaveText('Guide');
  });
  test('3.6.4 Navigazione documento: Outline apre il pannello Outline', async ({ omni, page }) => {
    await omni.scene();
    await openDoc(omni); await omni.openPane('navigation');
    await page.locator('[data-modern-action="outline"]').click();
    await expect(page.locator('#modern-panel-head strong')).toHaveText('Outline');
  });
  test('3.6.5 il Documento non ha più Formato e Compressione (il file .oc è sempre uno ZIP compresso)', async ({ omni, page }) => {
    await openDoc(omni);
    expect(await omni.panes()).not.toContain('format');
    await expect(page.locator('#inspector [data-dk="format"], #inspector [data-dk="compress"]')).toHaveCount(0);
    expect(await page.evaluate(() => ['format', 'compress'].filter(k => k in App.doc))).toEqual([]);
  });
});

test.describe('3.7 Stile iniziale degli strumenti', () => {
  test('3.7.1 con lo strumento Forma, il colore scelto vale per le forme successive', async ({ omni }) => {
    await omni.useTool('shape');
    await omni.choosePaletteColor('fill.color', '#ff2d55');
    await omni.drag(100, 100, 200, 160);
    expect((await omni.last()).fill.color).toBe('#ff2d55');
  });
  test('3.7.2 la sagoma scelta nello stile iniziale si usa per le forme nuove', async ({ omni, page }) => {
    await omni.useTool('shape');
    await omni.openPane('shape');
    await omni.chooseShape('Circle');
    await omni.drag(100, 100, 200, 160);
    expect((await omni.last()).shape).toBe('Circle');
  });
  test('3.7.3 con lo strumento Linea, la punta scelta vale per le linee successive', async ({ omni, page }) => {
    await omni.useTool('line');
    await expect(omni.heading()).toContainText('Nuova linea');
    await omni.openPane('arrowheads');
    await page.locator('button[aria-controls="field-choice-head"]').click();
    await page.locator('[id="field-choice-head"] [data-field-choice="openDiamond"]').click();
    await omni.drag(100, 300, 300, 300);
    expect((await omni.last()).head).toBe('openDiamond');
  });
  test('3.7.4 lo stile iniziale non modifica gli oggetti esistenti', async ({ omni }) => {
    const s = await omni.drawShape(300, 300, 80, 50);
    const c0 = (await omni.obj(s.id)).fill.color;
    await omni.useTool('shape');
    await omni.choosePaletteColor('fill.color', '#00c7be');
    expect((await omni.obj(s.id)).fill.color).toBe(c0);
  });
  test('3.7.5 lo stile iniziale del Testo', async ({ omni }) => {
    await omni.useTool('text');
    await expect(omni.heading()).toContainText('Nuovo testo');
    await omni.setField('font.size', 22, 'text');
    await omni.clickAt(200, 200); await omni.kb.type('Grande'); await omni.key('Escape');
    expect((await omni.last()).font.size).toBe(22);
  });
});
