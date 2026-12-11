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
    const btn = page.locator('[data-rail-mode="points"]');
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
});
