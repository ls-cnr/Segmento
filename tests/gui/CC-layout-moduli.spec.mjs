// Sezione 69 – F4, layout, tipi e Factory (docs/ANALISI_DUE_PRODOTTI.md §8, 2026-12-26):
// Layout.define, Kinds.diagram, Kinds.drawing, js/objects.js e i moduli Gantt, UML, profili e Mermaid.
import { test, expect } from './support/omni.mjs';

const MODULES = {
  gantt: /\/js\/gantt[a-z-]*\.js/,
  uml: /\/js\/(uml|app\/uml)\.js/,
  profili: /\/js\/(profile[a-z-]*|app\/script)\.js/,
  mermaid: /\/js\/mermaid[a-z-]*\.js/,
};
/** Ricarica la pagina senza i file di un modulo; restituisce gli errori della pagina. */
async function without(page, ...names) {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  for (const n of names) await page.route(MODULES[n], r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready);
  await page.evaluate(() => App.blankDocument());
  return errors;
}
const make = (page, kind) => page.evaluate((k) => {
  App.blankDocument(); const g = App.createDiagram(k, { x: 100, y: 100 });
  return { type: App.host(g).layout.type, drawn: document.querySelectorAll('#content .obj').length, objects: App.host(g).objects.length };
}, kind);

test.describe('69 Layout, tipi e moduli (F4)', () => {
  test('69.1 senza Gantt, UML, profili e Mermaid il motore parte e disegna: forme, alberi, grafo libero, corsie, Annulla', async ({ omni, page }) => {
    const errors = await without(page, ...Object.keys(MODULES));
    expect(await page.evaluate(() => Object.keys(App.DIAGRAM_KINDS))).toEqual(['hierarchical', 'radial', 'orthogonal', 'activity']);
    for (const [kind, type] of [['hierarchical', 'hierarchical'], ['radial', 'radial'], ['orthogonal', 'orthogonal'], ['activity', 'swimlane']]) {
      const r = await make(page, kind); expect(r.type, kind).toBe(type); expect(r.objects, kind).toBeGreaterThan(1); expect(r.drawn, kind).toBeGreaterThan(1);
      await page.evaluate(() => { App.enterFocus(App.canvas().groups[0].id); App.select([App.host(App.canvas().groups[0].id).objects[0].id]); App.layoutOp('add-node'); App.undo(); });
      expect(await page.evaluate(() => App.convertDiagram(App.host(App.canvas().groups[0].id))), kind).toBe(true);
    }
    await page.evaluate(() => App.blankDocument());
    await omni.drawShape(100, 100, 120, 60); expect(await omni.count('all')).toBe(1);
    await omni.cmd('z'); expect(await omni.count('all')).toBe(0);
    expect(errors).toEqual([]);
  });

  for (const name of Object.keys(MODULES)) test(`69.2 senza il solo modulo ${name} gli altri oggetti complessi funzionano`, async ({ page }) => {
    const errors = await without(page, name);
    const kinds = await page.evaluate(async () => { if (window.Profile && !window.YAML) await Profile.load(); return Object.keys(App.DIAGRAM_KINDS); });
    const gone = { gantt: ['gantt'], uml: ['class', 'sequence'], profili: ['script'], mermaid: [] }[name];
    expect(kinds).toEqual(['hierarchical', 'radial', 'orthogonal', 'class', 'activity', 'sequence', 'gantt', 'script'].filter(k => !gone.includes(k)));
    for (const k of kinds) expect((await make(page, k)).drawn, k).toBeGreaterThan(1);
    expect(await page.evaluate(() => Chooser.metamodels().filter(m => m.kind).map(m => m.kind))).toEqual(['class', 'activity', 'sequence', 'gantt'].filter(k => !gone.includes(k)));
    expect(errors).toEqual([]);
  });

  test('69.3 un documento con Gantt, classi e Script si apre senza i loro moduli: gli oggetti restano, e i dati tornano nel file', async ({ page }) => {
    const text = await page.evaluate(async () => {
      if (!window.YAML) await Profile.load(); App.blankDocument();
      App.createDiagram('gantt', { x: 60, y: 60 }); App.createDiagram('class', { x: 60, y: 400 }); App.createDiagram('script', { x: 700, y: 60 });
      const t = JSON.stringify(App.doc); App.blankDocument(); return t; // niente di non salvato: la pagina si ricarica
    });
    const errors = await without(page, ...Object.keys(MODULES));
    const r = await page.evaluate((t) => {
      App.loadDocument({ doc: JSON.parse(t) }, null, null, "prova.oc"); App.render();
      const objs = App.canvas().layers.flatMap(l => l.objects);
      return { drawn: document.querySelectorAll('#content .obj').length, objs: objs.length, gantt: objs.filter(o => o.gantt).length, uml: objs.filter(o => o.uml).length, typed: objs.filter(o => o.ptype).length, layouts: App.canvas().groups.map(g => g.layout && (g.layout.kind || g.layout.type)) };
    }, text);
    const was = JSON.parse(text).canvases[0].layers.flatMap(l => l.objects);
    expect(r.objs).toBe(was.length); expect(r.drawn).toBeGreaterThanOrEqual(was.filter(o => o.type !== 'line').length);
    expect([r.gantt, r.uml, r.typed]).toEqual([was.filter(o => o.gantt).length, was.filter(o => o.uml).length, was.filter(o => o.ptype).length]);
    expect(r.layouts).toEqual(['gantt', 'class', 'script']);
    expect(errors).toEqual([]);
  });

  test('69.4 un layout e un tipo nuovi, definiti da fuori: posizioni, sfondo, comandi, spostamento a passi, parametri, conversione', async ({ page }) => {
    const r = await page.evaluate(() => {
      const nodes = h => h.objects.filter(o => o.type !== 'line');
      Commands.define('layout.stanza', { label: 'Stanza', icon: 'plus', applies: () => App.workingLayoutLayer()?.layout.type === 'celle', run: () => App.edit('Stanza', () => App.addObject(App.makeShape(0, 0, 40, 40), App.workingLayoutLayer())) });
      Layout.define('celle', {
        defaults: { cell: 60 }, ops: ['layout.stanza', 'diagram.convert'],
        apply(h, L) { nodes(h).forEach((o, i) => { o.x = L.origin.x + i * L.cell; o.y = L.origin.y; o.w = o.h = L.cell; }); },
        back: (h) => `<rect class="celle-sfondo" x="${h.layout.origin.x}" y="${h.layout.origin.y}" width="300" height="60" fill="#eee"/>`,
        bounds: (h) => ({ x: h.layout.origin.x, y: h.layout.origin.y, w: 300, h: 60 }),
        owns: () => false, params: (L) => `<span class="celle-parametri">${L.cell}</span>`,
        asShapes: () => [App.makeShape(1, 2, 300, 60)],
      });
      Kinds.diagram('dungeon', { order: 35, type: 'celle', list: 'object', create({ node }) { node(0, 0, 'A'); node(0, 0, 'B'); } });
      App.blankDocument(); const g = App.createDiagram('dungeon', { x: 100, y: 100 }), h = () => App.host(g);
      const out = { kinds: Object.keys(App.DIAGRAM_KINDS), xs: nodes(h()).map(o => o.x), back: !!document.querySelector('.celle-sfondo'), kind: App.diagramKind(h().layout) };
      App.enterFocus(g); App.select([nodes(h())[0].id]);
      Commands.run('layout.stanza'); out.after = nodes(h()).map(o => o.x);
      App.undo(); out.undone = nodes(h()).length;
      App.convertDiagram(h()); out.converted = App.canvas().layers[0].objects.length; out.left = !!document.querySelector('.celle-sfondo');
      return out;
    });
    expect(r.kinds.slice(0, 4)).toEqual(['hierarchical', 'radial', 'orthogonal', 'dungeon']);
    expect(r).toMatchObject({ xs: [100, 160], back: true, kind: 'dungeon', after: [100, 160, 220], undone: 2, converted: 3, left: false });
    // la barra dei Comandi e i parametri nell'inspector
    await page.evaluate(() => { App.blankDocument(); const g = App.createDiagram('dungeon', { x: 100, y: 100 }); App.enterFocus(g); App.select([App.host(g).objects[0].id]); });
    await expect(page.locator('[data-bar-cmd="layout.stanza"]')).toHaveCount(1);
    await expect(page.locator('.celle-parametri')).toHaveText('60');
  });

  test('69.5 un oggetto con un disegno proprio, definito da fuori: testo, contorno, nome nella barra laterale', async ({ omni, page }) => {
    await page.evaluate(() => Kinds.drawing('porta', { match: o => !!o.porta, name: () => 'Porta di prova', text: o => `<text class="porta-testo">${o.porta}</text>`, look: o => ({ ...o, stroke: { ...o.stroke, color: '#aa0000' } }), over: () => '<circle class="porta-pomello" r="3"/>' }));
    const o = await omni.drawShape(100, 100, 120, 60);
    await page.evaluate((id) => { App.edit(() => { App.find(id).porta = 'chiusa'; }); }, o.id);
    const g = page.locator(`#content .obj[data-id="${o.id}"]`);
    await expect(g.locator('.porta-testo')).toHaveText('chiusa'); await expect(g.locator('.porta-pomello')).toHaveCount(1);
    expect(await g.locator('path.hit').getAttribute('stroke')).toBe('#aa0000');
    expect(await page.evaluate((id) => App.find(id).stroke.color, o.id)).not.toBe('#aa0000'); // solo l'aspetto
    await page.locator('[data-rail-panel="layers"]').click();
    await expect(page.locator('#sidebar, .sidebar').first()).toContainText('Porta di prova');
  });

  test('69.6 la Factory: campi obbligatori, id nuovi, stile copiato e mai condiviso; nessun altro file crea oggetti da sé', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const style = { id: 'x', fill: { type: 'solid', color: '#123456' } }, a = Objects.shape({ x: 5, text: 'a' }, style), b = Objects.shape({}, style);
      a.fill.color = '#000000';
      const l = Objects.line({ from: 'p' }), t = Objects.text({ text: 't' });
      const files = [...document.querySelectorAll('script[src^="js/"]')].map(s => s.getAttribute('src')).filter(f => !/vendor|locales|js\/objects\.js/.test(f));
      const raw = [];
      for (const f of files) { const src = await (await fetch(f)).text(); if (/\bid: M\.uid\(\), type: '(shape|line)'|type: '(shape|line)',[^\n]*\bid: M\.uid\(\)/.test(src)) raw.push(f); }
      return { a: [a.x, a.y, a.text, a.type], ids: new Set([a.id, b.id, l.id, t.id, 'x']).size, shared: [style.fill.color, b.fill.color], l: [l.type, l.from, l.to, l.points.length, !!l.stroke], t: [t.isText, t.type, !!t.font], raw };
    });
    expect(r).toEqual({ a: [5, 0, 'a', 'shape'], ids: 5, shared: ['#123456', '#123456'], l: ['line', 'p', null, 0, true], t: [true, 'shape', true], raw: [] });
  });

  test('69.7 il confine: il motore non nomina Gantt, profili, Mermaid né i tipi UML', async ({ page }) => {
    const found = await page.evaluate(async () => {
      const files = [...document.querySelectorAll('script[src^="js/"]')].map(s => s.getAttribute('src'))
        .filter(f => /^js\/(app|render|layout|model|kinds|objects|scene|images|commands|menus|commandbar)\.js$|^js\/(interact|tools)\/|^js\/app\/(edit|diagrams|text|lines|multipart|points|shapeops|guides)\.js$/.test(f));
      const names = /\bGantt|[a-z.]gantt|'gantt|\bProfile(UI|Lib)?\.|MermaidIO|\bis(Script|ClassDiagram|SequenceDiagram|Gantt)\b|\bscript(Of|P|Blocks|Enforce)\b|\bumlClass\b|\bUML_KINDS|SEQ_MSGS/, out = [];
      for (const f of files) for (const [i, l] of (await (await fetch(f)).text()).split('\n').entries()) {
        const code = l.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/.*$/, '').replace(/^\s*\*.*$/, ''); if (names.test(code)) out.push(`${f}:${i + 1} ${code.trim().slice(0, 100)}`);
      }
      return { n: files.length, out };
    });
    expect(found.n).toBeGreaterThan(25); expect(found.out).toEqual([]);
  });

  test('69.8 senza Mermaid l\'importazione non lo offre e un grafo DOT entra come forme', async ({ page }) => {
    const errors = await without(page, 'mermaid');
    await page.evaluate(() => Importer.open());
    await expect(page.locator('.im-fmt')).toHaveCount(3); await expect(page.locator('.im-fmt[data-fmt="mermaid"]')).toHaveCount(0);
    await page.locator('.im-fmt[data-fmt="dot"]').click();
    await page.locator('.im-text, .modal-back textarea').first().fill('digraph { a -> b; b -> c }');
    await expect(page.locator('.im-graphopts [data-opt="graph.result"] option')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
