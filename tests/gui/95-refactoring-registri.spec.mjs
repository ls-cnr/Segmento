// Sezione 12 – Refactoring: i registri (docs/ANALISI_REFACTORING.md §10).
import { test, expect } from './support/omni.mjs';

test.describe('12 Refactoring – registri', () => {
  test('12.1 registro dei tipi: tipo, tratti e capacità degli oggetti, chi li dichiara', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const L = Kinds.list();
      const shape = App.makeShape(0, 0, 100, 60), text = App.makeShape(0, 0, 100, 30); text.isText = true;
      const line = App.makeLine({ x: 0, y: 0 }, { x: 100, y: 0 });
      const comp = App.makeShape(0, 0, 100, 100); comp.shape = 'Computed'; comp.computed = { api: 1, preset: 'pie', props: {}, data: null };
      const hub = App.makeShape(0, 0, 10, 10); hub.multipart = { label: 'none' };
      const uml = App.umlClass(0, 0, { name: 'A' });
      const ref = App.makeShape(0, 0, 100, 60); ref.sagoma = 'x';
      const caps = ['textEdit', 'pointEdit', 'operand', 'modify', 'adopt', 'asSagoma', 'asSagomaPart'];
      const row = (o) => ({ kind: Kinds.of(o).name, traits: Kinds.traits(o), can: Object.fromEntries(caps.map(c => [c, Kinds.can(o, c)])) });
      return {
        kinds: L.kinds.map(k => k.name), traits: L.traits.map(t => t.name), groups: L.groups.map(g => g.name),
        shape: row(shape), text: row(text), line: row(line), comp: row(comp), hub: row(hub), uml: row(uml), ref: row(ref),
        why: Kinds.why(comp, 'textEdit'),
        groupKinds: [Kinds.ofGroup({ id: 'g' }).name, Kinds.ofGroup({ id: 'g', sagoma: 'x' }).name, Kinds.ofGroup({ id: 'g', layout: { type: 'hierarchical' } }).name],
        enter: [Kinds.canGroup({ id: 'g' }, 'enter'), Kinds.canGroup({ id: 'g', sagoma: 'x' }, 'enter')],
      };
    });
    // ogni modulo ha dichiarato i suoi tipi e tratti (kinds.js, computed.js, shapelib.js, app.js)
    for (const k of ['line', 'text', 'shape', 'compound', 'computed', 'hub', 'umlclass', 'pnode', 'pline', 'phub', 'umlline']) expect(r.kinds).toContain(k);
    for (const t of ['line', 'text', 'locked', 'grouped', 'computed', 'sagoma', 'sagomaPart', 'hub', 'uml']) expect(r.traits).toContain(t);
    expect(r.groups).toEqual(expect.arrayContaining(['group', 'diagram', 'sagomaRef']));
    // il tipo
    expect([r.shape.kind, r.text.kind, r.line.kind, r.comp.kind, r.hub.kind, r.uml.kind]).toEqual(['shape', 'text', 'line', 'computed', 'hub', 'umlclass']);
    // le capacità tolte dai tratti
    expect(r.shape.can).toEqual({ textEdit: true, pointEdit: true, operand: true, modify: true, adopt: true, asSagoma: true, asSagomaPart: true });
    expect(r.text.can).toMatchObject({ textEdit: true, pointEdit: false, operand: false, adopt: false, asSagoma: false, asSagomaPart: true });
    expect(r.line.can).toMatchObject({ pointEdit: false, operand: false, adopt: false, asSagoma: false, asSagomaPart: false });
    expect(r.comp.can).toMatchObject({ textEdit: false, pointEdit: false, adopt: false, asSagoma: false, asSagomaPart: false });
    expect(r.hub.can.pointEdit).toBe(false); expect(r.uml.can.pointEdit).toBe(false);
    expect(r.ref.can).toMatchObject({ pointEdit: false, textEdit: true });
    expect(r.why).toEqual(['computed']);
    // i gruppi
    expect(r.groupKinds).toEqual(['group', 'sagomaRef', 'diagram']);
    expect(r.enter).toEqual([true, false]);
  });

  test('12.2 registro dei tipi: un oggetto bloccato e le parti di una sagoma riferita perdono le capacità di modifica', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const o = App.makeShape(100, 100, 100, 60); App.addObject(o);
      const before = Kinds.can(o, 'modify');
      o.locked = true;
      return { before, after: Kinds.can(o, 'modify'), text: Kinds.can(o, 'textEdit'), why: Kinds.why(o, 'pointEdit') };
    });
    expect(r).toEqual({ before: true, after: false, text: false, why: ['locked'] });
  });

  test('12.3 Editor punti non disponibile su Computed shape, classe UML e centro di una multipart (prima li rovinava)', async ({ omni, page }) => {
    await page.evaluate(() => App.createDiagram('class', { x: 420, y: 90 }));
    await omni.clickEmpty();
    const ids = await page.evaluate(async () => {
      const pie = App.makeShape(80, 120, 200, 160); pie.shape = 'Computed'; pie.computed = { api: 1, preset: 'pie', props: {}, data: null };
      App.addObject(pie); await Computed.refresh(App.doc);
      const a = App.makeShape(80, 420, 80, 40), b = App.makeShape(260, 380, 80, 40), c = App.makeShape(260, 480, 80, 40);
      [a, b, c].forEach(x => App.addObject(x)); App.multipartJoin([a.id, b.id, c.id]);
      const hub = App.canvas().layers[0].objects.find(x => x.multipart);
      const cls = App.diagramHosts()[0].objects.find(x => x.uml && x.uml.kind === 'class');
      const plain = App.makeShape(600, 500, 100, 60); App.addObject(plain);
      App.select([]); App.render();
      return { pie: pie.id, hub: hub.id, cls: cls.id, plain: plain.id };
    });
    const btn = page.locator('[data-bar-cmd="edit.pointEditor"]');
    for (const k of ['pie', 'hub', 'cls', 'plain']) {
      await page.evaluate((id) => { const o = App.find(id); if (o.uml) App.enterFocus(o.group, o); else App.select(id); }, ids[k]);
      const shapeBefore = await page.evaluate((id) => App.find(id).shape, ids[k]);
      const on = await page.evaluate(() => App.togglePointEdit(true));
      if (k === 'plain') { expect(on, 'una forma normale sì').toBe(true); await expect(btn).toBeVisible(); await page.evaluate(() => App.togglePointEdit(false)); continue; }
      expect(on, k + ': l\'Editor punti non si apre').toBe(false);
      await expect(btn, k + ': nessun pulsante Editor punti').toBeHidden();
      await page.keyboard.press('f'); // nemmeno la scorciatoia F apre l'Editor punti
      expect(await page.evaluate(() => App.pointEdit)).toBeFalsy();
      expect(await page.evaluate((id) => App.find(id).shape, ids[k]), k + ': la sagoma resta com\'era').toBe(shapeBefore);
      await omni.clickEmpty();
    }
  });

  test('12.4 registro dei comandi: le voci dei menu sono comandi; run controlla applies ed enabled', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const keys = []; const walk = (items) => items.forEach(it => { if (!it || typeof it !== 'object') return; if (it.sub) walk(it.sub); else if (typeof it.label === 'string' && it.label.startsWith('menu.') && it.action) keys.push(it.label); });
      UI.parts.MENUS.forEach(m => walk(m.items));
      const missing = keys.filter(k => Commands.get(k.slice(5)) == null);
      const a = App.makeShape(100, 100, 80, 50), b = App.makeShape(300, 100, 80, 50); App.addObject(a); App.addObject(b);
      App.select([a.id]);
      const groupOne = Commands.run('arrange.group'), enabledOne = Commands.enabled('arrange.group');
      App.select([a.id, b.id]);
      const groupTwo = Commands.run('arrange.group'), grouped = !!a.group && a.group === b.group;
      const unknown = Commands.run('nessuno.comando');
      const appliesComputed = Commands.applies('computed.convert');
      return { keys: keys.length, missing, groupOne, enabledOne, groupTwo, grouped, unknown, appliesComputed, menuItemIsCommand: Commands.get('edit.copy') === UI.parts.MENUS.find(m => m.label === 'menu.edit').items.find(i => i && i.label === 'menu.edit.copy') };
    });
    expect(r.keys).toBeGreaterThan(90);
    expect(r.missing).toEqual([]);
    expect(r.menuItemIsCommand, 'la voce del menu è lo stesso oggetto del comando').toBe(true);
    expect([r.groupOne, r.enabledOne]).toEqual([false, false]);
    expect([r.groupTwo, r.grouped]).toEqual([true, true]);
    expect(r.unknown).toBe(false);
    expect(r.appliesComputed, 'Converti in disegno non riguarda due forme normali').toBe(false);
  });

  test('12.5 ogni pulsante d\'azione dell\'inspector, della barra Strumenti e del pannello Comandi passa dal registro', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const actions = [...new Set([...document.querySelectorAll('[data-modern-action]')].map(b => b.dataset.modernAction))].filter(a => !a.startsWith('op-'));
      const cmds = [...new Set([...document.querySelectorAll('[data-cmd]')].map(b => b.dataset.cmd))];
      return {
        actions: actions.length, cmds: cmds.length,
        noAction: actions.filter(a => !Commands.has(ModernUI.actions[a])),
        noCmd: cmds.filter(c => !Commands.has(UI.parts.INSPECTOR_COMMANDS[c])),
        ops: ['union', 'difference', 'intersection'].filter(o => !Commands.has('shape.' + o)),
        layoutOps: ['add-child', 'add-node', 'add-sibling', 'collapse', 'compact', 'focus', 'root-auto', 'lane-add', 'lane-detach', 'pool-add', 'pool-remove'].filter(o => !Commands.has('layout.' + o)),
      };
    });
    expect(r.actions).toBeGreaterThan(5); expect(r.cmds).toBeGreaterThan(10);   // U3: le azioni della selezione sono uscite dall'inspector
    expect(r.noAction).toEqual([]); expect(r.noCmd).toEqual([]); expect(r.ops).toEqual([]); expect(r.layoutOps).toEqual([]);
    // Un clic su «Converti in disegno» diventa Commands.run('computed.convert')
    await page.evaluate(() => { const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create('pie')); App.addObject(o); App.select(o.id); }); // the Computed presets are no longer in the Stencils
    const pie = await omni.last();
    await expect(omni.svg(pie.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    await page.evaluate((id) => {
      App.select([id]);
      window.__ran = []; const run = Commands.run; Commands.run = (cid, ...a) => { window.__ran.push(cid); return run(cid, ...a); };
    }, pie.id);
    await omni.barRun('computed.convert');
    expect(await page.evaluate(() => window.__ran)).toContain('computed.convert');
    expect(await page.evaluate(() => App.selectedObjects().some(o => o.shape === 'Computed'))).toBe(false);
    // Il pannello Comandi legge il registro: Seleziona ▸ Tutto seleziona tutto
    await page.evaluate(() => { window.__ran = []; App.select([]); ModernUI.panel('commands'); });
    await page.locator('#command-list [data-command-index]', { hasText: 'Tutto' }).first().click();
    expect(await page.evaluate(() => window.__ran)).toContain('edit.selectAll');
    expect(await page.evaluate(() => App.selection.length)).toBeGreaterThan(0);
  });

  test('12.6 catalogo dei campi: un solo costruttore del selettore di colore e della tavolozza; i campi dell\'inspector e delle forme descritte vengono da Fields', async ({ omni, page }) => {
    const r = await page.evaluate(async () => {
      const src = await Promise.all(['js/ui.js', 'js/ui-inspector.js', 'js/inspector-schema.js', 'js/ui-stencils.js', 'js/modern.js', 'js/stylekit.js', 'js/computed-ui.js', 'js/profile-ui.js', 'js/fields.js'].map(f => fetch(f).then(x => x.text()).then(t => [f, t])));
      const count = (re) => Object.fromEntries(src.map(([f, t]) => [f, (t.match(re) || []).length]).filter(([, n]) => n));
      return {
        colorInputs: count(/<input type="color"/g),
        paletteCopies: count(/\.map\(c => `<i style="background/g),
        sliders: count(/<span class="slider-wrap[^"\n]*"><input type="range"/g),
        api: ['controlTypes', 'inspectorControl', 'inspectorRows', 'colorInput', 'miniWell', 'form', 'table', 'bindText', 'setText'].filter(k => typeof Fields[k] !== 'function'),
        // the builders of single parts are not the catalogue: they stay inside js/fields.js (front 3)
        oldBuilders: ['well', 'swatches', 'opt', 'popup', 'num', 'len', 'range', 'slider', 'check', 'dial', 'numberField', 'numberPair', 'angle'].filter(k => k in Fields),
        sameForm: ComputedUI.propsForm === Fields.form && ComputedUI.dataTable === Fields.table,
        palette: JSON.stringify(UI.parts.SWATCHES) === JSON.stringify(Fields.PALETTE),
        wells: document.querySelectorAll('#inspector label.well input[type=color]').length,
        popupPalettes: [...document.querySelectorAll('#inspector [data-palette-key]')].map(el => el.dataset.paletteKey).sort(),
      };
    });
    expect(r.colorInputs, 'solo fields.js scrive <input type="color">').toEqual({ 'js/fields.js': 1 });
    expect(r.paletteCopies, 'solo fields.js disegna i campioni').toEqual({ 'js/fields.js': 1 });
    expect(r.sliders).toEqual({ 'js/fields.js': 1 });
    expect(r.api).toEqual([]);
    expect(r.sameForm).toBe(true); expect(r.palette).toBe(true);
    expect(r.wells, 'l\'inspector usa solo la tavolozza del catalogo, nessun pozzetto').toBe(0);
    expect(r.popupPalettes).toEqual(['fill.color', 'fill.color', 'fill.color2', 'font.color', 'innerShadow.color', 'shadow.color', 'stroke.color', 'textShadow.color']);
    // il campo colore di una proprietà dichiarata è quello del catalogo e funziona
    await page.evaluate(() => { const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create('pie')); App.addObject(o); App.select(o.id); }); // the Computed presets are no longer in the Stencils
    const pie = await omni.last();
    await expect(omni.svg(pie.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    expect(r.oldBuilders, 'i costruttori delle parti non sono più nell\'API del catalogo').toEqual([]);
  });

  test('12.6b lo schema costruisce i controlli dai tipi, dalle proprietà e dai parametri', async ({ page }) => {
    const result = await page.evaluate(() => {
      const standard = ['stroke', 'fill', 'shadow', 'textShadow', 'shape', 'image', 'text', 'textPosition', 'typography', 'geometry',
        'csize', 'margins', 'arrowheads', 'magnets', 'label', 'path', 'line-connections', 'layer-props'];
      const withoutFields = standard.filter(id => !Inspector.get(id)?.fields?.some(row => row.type || row.controls));
      const outsideSchema = Inspector.list().filter(section => !Array.isArray(section.fields)).map(section => section.id);
      const size = Inspector.get('geometry').fields.find(row => row.label === 'ins.size');
      Inspector.section('test-fields', {
        fields: [
          { type: 'number/single+slider', property: 'test.size', label: 'ins.fontSize', help: 'ins.positionHelp',
            params: { min: 1, step: 1, indexed: [7, 9, 15], unit: 'pt', popupLabel: 'ins.fontSizeSlider' } },
          { type: 'checkbox', property: 'test.flag', params: { binding: 'ck', text: 'ins.showGridLines' } },
          { type: 'color', property: 'test.ink', label: 'ins.color', params: { palette: 'text' } },
        ],
      });
      const pane = Inspector.build('test-fields');
      const number = pane.querySelector('input[type="number"]');
      const slider = pane.querySelector('input[type="range"]');
      return {
        withoutFields, outsideSchema,
        size: [size.type, size.property, size.params.binding],
        number: [number.dataset.k, number.min, number.step],
        slider: [slider.dataset.k, slider.dataset.rangeValues, slider.max],
        helpLinked: number.getAttribute('aria-describedby') === pane.querySelector('.control-help').id,
        checkbox: pane.querySelector('input[type="checkbox"]').dataset.ck,
        palette: pane.querySelector('[data-palette-key="test.ink"]').dataset.paletteRole,
      };
    });
    expect(result).toEqual({
      withoutFields: [], outsideSchema: [],
      size: ['number/pair+link', ['w', 'h'], 'geo'],
      number: ['test.size', '1', '1'],
      slider: ['test.size', '7,9,15', '2'],
      helpLinked: true,
      checkbox: 'test.flag',
      palette: 'text',
    });
  });

  test('12.7 inspector descritto: ogni sezione è una descrizione, ogni tipo ha la sua disposizione, le sezioni speciali stanno nei loro moduli', async ({ omni, page }) => {
    const r = await page.evaluate(async () => {
      const L = Kinds.list(), composite = ['text-group', 'outline-group'];
      const layouts = Object.fromEntries(L.layouts.map(l => [l.name, l.sections]));
      const missing = L.layouts.flatMap(l => l.sections.filter(id => !Inspector.has(id) && !composite.includes(id)).map(id => l.name + ':' + id));
      const noLayout = L.kinds.filter(k => !Kinds.layoutOf(k.layout)).map(k => k.name);
      const noHeading = L.layouts.filter(l => !Kinds.layoutOf(l.name).heading).map(l => l.name);
      const noPane = Inspector.list().filter(s => !document.querySelector(`#inspector [data-pane="${s.id}"]`)).map(s => s.id);
      const src = await Promise.all(['js/modern.js', 'js/ui.js', 'js/ui-inspector.js'].map(f => fetch(f).then(x => x.text()).then(t => [f, t])));
      const leftovers = src.flatMap(([f, t]) => ['INSPECTOR_LAYOUT', 'data-uml="', 'data-hub="', 'data-computed="', 'data-sp="', 'addPane(', 'scriptProfilePane'].filter(k => t.includes(k)).map(k => f + ':' + k));
      return {
        layouts, missing, noLayout, noHeading, noPane, leftovers,
        pages: ['object', 'properties', 'canvas', 'document'].map(p => Inspector.list({ page: p }).length),
        modernOnly: Inspector.list({ page: null }).map(s => s.id),
        api: ['section', 'get', 'has', 'list', 'html', 'context', 'heading', 'build', 'update', 'dispatch'].filter(k => typeof Inspector[k] !== 'function'),
      };
    });
    expect(r.api).toEqual([]);
    // ogni sezione nominata da una disposizione è descritta; ogni tipo ha disposizione e intestazione
    expect(r.missing).toEqual([]); expect(r.noLayout).toEqual([]); expect(r.noHeading).toEqual([]);
    for (const n of ['shape', 'line', 'text', 'multi', 'group', 'sagoma', 'diagram', 'compound', 'computed', 'hub', 'umlclass', 'umlline', 'pnode', 'pline', 'phub']) expect(Object.keys(r.layouts)).toContain(n);
    // pnode e pline: il tipo del profilo, poi le sezioni di forma e linea
    expect(r.layouts.pnode).toEqual(['ptype', ...r.layouts.shape]); expect(r.layouts.pline).toEqual(['ptype', ...r.layouts.line.filter(s => s !== 'arrowheads')]); // the heads come from the profile
    // ogni descrizione ha il suo pannello; le pagine classiche vengono dal registro
    expect(r.noPane).toEqual([]);
    expect(r.pages.every(n => n > 0)).toBe(true);
    for (const id of ['computed', 'ptype', 'umlclass', 'umlrel', 'multipart', 'diagram', 'group', 'compound', 'line-connections', 'layer-props']) expect(r.modernOnly).toContain(id);
    // modern.js e ui.js non disegnano più le sezioni speciali
    expect(r.leftovers).toEqual([]);
    // la disposizione e l'intestazione della selezione: una torta, un gruppo
    await page.evaluate(() => { const o = Object.assign(App.makeShape(100, 100, 260, 200), Computed.create('pie')); App.addObject(o); App.select(o.id); }); // the Computed presets are no longer in the Stencils
    const pie = await omni.last();
    await expect(omni.svg(pie.id)).toHaveAttribute('data-computed-state', 'ok', { timeout: 10000 });
    const one = await page.evaluate(() => { const ctx = Inspector.context(App.selectedObjects(), ModernUI); return { layout: ctx.layout, heading: Inspector.heading(ctx), title: document.querySelector('#ins-heading strong')?.textContent, shown: [...document.querySelectorAll('#inspector .ins-scroll > .pane')].map(p => p.dataset.pane) }; });
    expect(one.layout).toBe('computed'); expect(one.heading.glyph).toBe('dashboard'); expect(one.title).toBe(one.heading.title);
    expect(one.shown[0]).toBe('computed');
    const grp = await page.evaluate(() => {
      const a = App.makeShape(40, 300, 60, 40), b = App.makeShape(140, 300, 60, 40); App.addObject(a); App.addObject(b);
      App.select([a.id, b.id]); Commands.run('arrange.group'); ModernUI.refresh();
      const ctx = Inspector.context(App.selectedObjects(), ModernUI);
      return { layout: ctx.layout, title: document.querySelector('#ins-heading strong')?.textContent, heading: Inspector.heading(ctx).title, shown: [...document.querySelectorAll('#inspector .ins-scroll > .pane')].map(p => p.dataset.pane) };
    });
    expect(grp.layout).toBe('group'); expect(grp.title).toBe(grp.heading); expect(grp.shown.slice(0, 3)).toEqual(['group', 'fill', 'stroke']);
  });

  test('12.8 interazione a gestori: un gestore per tipo di trascinamento; i tasti modificatori letti in un punto e diventati intenzioni', async ({ omni, page }) => {
    const r = await page.evaluate(async () => {
      const kinds = ['pan', 'marquee', 'guide', 'guide-rotate', 'guide-new', 'newguide', 'create', 'newline', 'move', 'multi-resize', 'resize', 'rotate', 'label', 'label-anchor', 'vertex', 'point', 'bz', 'pull', 'layout-move', 'layout-resize', 'layout-seg', 'layout-lane', 'layout-lane-order', 'layout-reparent'];
      const list = Interact.list();
      const app = await fetch('js/app.js').then(x => x.text());
      const fn = (name) => { const i = app.indexOf(`  function ${name}(`); return app.slice(i, app.indexOf('\n  }\n', i)); };
      const inter = await Promise.all(['view', 'create', 'edit', 'layout'].map(f => fetch(`js/interact/${f}.js`).then(x => x.text())));
      const hintKeys = list.flatMap(h => Object.values(h.hints));
      const it = window.SegmentoLocales.it, en = window.SegmentoLocales.en;
      return {
        missing: kinds.filter(k => !Interact.has(k)), empty: list.filter(h => !h.move && !h.end).map(h => h.kind),
        badHints: hintKeys.filter(k => !it[k] || !en[k]),
        badIntents: list.flatMap(h => Object.keys(h.hints).filter(k => !Interact.INTENTS.includes(k))),
        intents: [Interact.intents({}), Interact.intents({ shiftKey: true }), Interact.intents({ altKey: true }), Interact.intents({ ctrlKey: true }), Interact.intents({ metaKey: true }), Interact.intents({ shiftKey: true, altKey: true })],
        moveSwitch: /switch \((drag|d)\.kind\)/.test(fn('onPointerMove') + fn('onPointerUp')),
        moveLines: fn('onPointerMove').split('\n').length, upLines: fn('onPointerUp').split('\n').length,
        keysInApp: (fn('onPointerDown') + fn('onPointerMove') + fn('onPointerUp') + fn('resizeTo')).match(/\be\.(shiftKey|altKey|metaKey|ctrlKey)\b/g) || [],
        keysInHandlers: inter.join('\n').match(/\be\.(shiftKey|altKey|metaKey|ctrlKey)\b/g) || [],
        resizeHints: Interact.hints('resize'),
      };
    });
    expect(r.missing).toEqual([]); expect(r.empty).toEqual([]);
    expect(r.badHints).toEqual([]); expect(r.badIntents).toEqual([]);
    // la grammatica di U4: ⇧ vincola, ⌥ variante, ⌘ (Ctrl fuori dal Mac) ignora le regole, ⇧⌥ speciale; niente più «meta»
    const pick = (i) => [i.constrain, i.alternate, i.free, i.special];
    const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''));
    expect(r.intents.map(pick)).toEqual([[false, false, false, false], [true, false, false, false], [false, true, false, false], [false, false, !mac, false], [false, false, mac, false], [true, true, false, true]]);
    expect(r.intents.every(i => !('meta' in i))).toBe(true);
    // app.js smista soltanto; nessuno legge più i tasti direttamente
    expect(r.moveSwitch).toBe(false);
    expect(r.moveLines).toBeLessThan(30); expect(r.upLines).toBeLessThan(12);
    expect(r.keysInApp).toEqual([]); expect(r.keysInHandlers).toEqual([]);
    expect(Object.keys(r.resizeHints)).toEqual(['constrain', 'alternate']);
    // un trascinamento con ⇧ passa dal gestore: la forma ridimensionata mantiene le proporzioni
    const o = await omni.drawShape(300, 300, 100, 50);
    await omni.useTool('select'); await omni.clickObj(o.id);
    const h = page.locator('[data-handle="se"]').first(), b = await h.boundingBox();
    await omni.dragScreen({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + 80, y: b.y + 10 }, { mods: ['Shift'] });
    const after = await omni.obj(o.id);
    expect(Math.abs(after.w / after.h - 2)).toBeLessThan(0.05);
  });

  test('12.9 una sola interfaccia, file divisi: niente percorso legacy; nessun file oltre ~1500 righe; i domini fuori da app.js; ui.js raggiunge inspector e stencil', async ({ omni, page }) => {
    const r = await page.evaluate(async () => {
      const files = [...document.querySelectorAll('script[src^="js/"]')].map(s => s.getAttribute('src')).filter(f => !f.includes('/vendor/') && !f.includes('/locales/') && f !== 'js/export-fonts.js');
      const src = Object.fromEntries(await Promise.all(files.map(f => fetch(f).then(x => x.text()).then(t => [f, t]))));
      const app = src['js/app.js'], modern = src['js/modern.js'], ui = src['js/ui.js'];
      const domains = ['guides', 'points', 'shapeops', 'gridcopy', 'lines', 'multipart', 'text', 'uml', 'diagrams', 'script', 'files'];
      const methods = { scriptEnforce: 'script', umlEnforce: 'uml', multipartJoin: 'multipart', combineShapes: 'shapeops', openGridCopy: 'gridcopy', setGuide: 'guides', magnetAt: 'points', addLinePoint: 'lines', beginTextEdit: 'text', layoutOp: 'diagrams', saveFile: 'files' };
      return {
        big: files.filter(f => src[f].split('\n').length > 1500).map(f => f + ':' + src[f].split('\n').length),
        legacy: ['ModernUI.legacy', 'callLegacy', 'legacy:'].filter(k => (modern + ui).includes(k)),
        loaded: domains.filter(d => !files.includes(`js/app/${d}.js`)),
        stillInApp: Object.keys(methods).filter(m => new RegExp(`\\n    (async )?${m}\\(`).test(app)),
        notInModule: Object.entries(methods).filter(([m, d]) => !new RegExp(`\\n    (async )?${m}\\(`).test(src[`js/app/${d}.js`])).map(([m]) => m),
        missingMethods: Object.keys(methods).filter(m => typeof App[m] !== 'function'),
        impl: ['applyAll', 'applyGeo', 'buildInspector', 'buildStencils', 'canvasDropEvents', 'dropStencil', 'refreshInspector', 'refreshInspectorValues', 'refreshScriptPalette', 'runCmd', 'setCanvas', 'setInspectorTab', 'stencilObjects', 'trayEvents'].filter(k => typeof UI.kit.impl[k] !== 'function'),
        parts: ['FONTS', 'SWATCHES', 'STENCILS'].filter(k => !UI.parts[k]),
        kinds: ['hub', 'umlclass', 'umlline', 'phub', 'pline', 'pnode'].filter(k => !Kinds.list().kinds.some(x => x.name === k)),
        presets: Object.keys(Computed.PRESETS).length,
      };
    });
    expect(r.big).toEqual([]); expect(r.legacy).toEqual([]); expect(r.loaded).toEqual([]);
    expect(r.stillInApp).toEqual([]); expect(r.notInModule).toEqual([]); expect(r.missingMethods).toEqual([]);
    expect(r.impl).toEqual([]); expect(r.parts).toEqual([]); expect(r.kinds).toEqual([]);
    expect(r.presets).toBeGreaterThan(5);
    // il pannello Livelli, che riusa l'elenco di ui.js senza il vecchio percorso, mostra aree e livelli
    await omni.openPanel('layers');
    await expect(page.locator('#sb-body .canvas-row').first()).toBeVisible();
    await expect(page.locator('#sb-body .layer-row').first()).toBeVisible();
  });
});
