// Builds the UML diagrams of docs/refactoring (phases C and U) and docs/ottimizzazione (phases F) as Segmento
// documents (.oc), with Segmento itself.
//
//   node scripts/refactoring-diagrams.mjs            → every diagram
//   node scripts/refactoring-diagrams.mjs C1         → only the diagrams whose name starts with C1
//
// The diagrams are described in the diagrammi.mjs of each folder. Each one becomes <name>.oc (to open in Segmento)
// and <name>.svg (to read on GitHub and in the reports).
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const diagrams = [];
for (const folder of ['refactoring', 'ottimizzazione']) {
  const out = path.join(root, 'docs', folder);
  diagrams.push(...(await import(pathToFileURL(path.join(out, 'diagrammi.mjs')).href)).diagrams.map(d => ({ ...d, out })));
}
const only = process.argv[2] || '';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.addInitScript(() => { try { localStorage.setItem('segmento.lang', 'it'); } catch {} });
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForFunction(() => window.App && window.Layout && window.OgClone && window.ModernUI?.ready);

for (const { out, ...d } of diagrams.filter(x => x.name.startsWith(only))) {
  const res = await page.evaluate(async (d) => {
    App.newDocument(); // a clean document for every diagram
    const c = App.canvas(); c.layers.forEach(l => { l.objects = []; }); c.groups = [];
    App.doc.title = d.name; c.name = d.title;
    const layer = App.writableLayer(), put = (o) => { App.addObject(o, layer); return o; };
    const byName = {};
    const T = (s) => String(s ?? '');
    // a title above the diagram
    const title = App.makeShape(40, 20, 900, 30); Object.assign(title, { isText: true, text: T(d.title), fill: { ...title.fill, type: 'none' }, stroke: { ...title.stroke, type: 'none' } });
    title.font = { ...title.font, size: 18, bold: true }; title.textAlign = 'left'; put(title);
    if (d.note) { const n = App.makeShape(40, 52, 1100, 24); Object.assign(n, { isText: true, text: T(d.note), fill: { ...n.fill, type: 'none' }, stroke: { ...n.stroke, type: 'none' } }); n.font = { ...n.font, size: 11, align: 'left', color: '#555555' }; put(n); }
    if (d.kind === 'class') {
      const gid = App.createDiagram('class', { x: 40, y: 100 });
      const h = App.diagramHosts().find(x => x.id === (gid?.id || gid)) || App.diagramHosts()[0];
      const g = h.diagram; g.name = T(d.title);
      layer.objects = layer.objects.filter(o => o.group !== g.id);
      for (const k of d.classes) {
        const o = App.umlClass(k.x + 40, k.y + 100, { kind: k.type || 'class', name: k.name, stereotype: k.stereotype, attrs: (k.attrs || []).join('\n'), ops: (k.ops || []).join('\n') });
        o.group = g.id; if (k.color) o.fill = { ...o.fill, color: k.color }; put(o); byName[k.name] = o;
      }
      for (const r of d.relations || []) {
        const a = byName[r.from], b = byName[r.to]; if (!a || !b) throw new Error('relazione: ' + r.from + ' → ' + r.to);
        const l = App.makeLine(Model.center(a), Model.center(b), a.id, b.id); l.group = g.id; l.umlRel = r.type || 'association';
        if (r.ends) l.umlEnds = r.ends;
        if (r.label) l.label = { ...(l.label || {}), text: r.label };
        put(l);
      }
    } else if (d.kind === 'sequence') {
      App.createDiagram('sequence', { x: 40, y: 100 });
      const h = App.diagramHosts()[0], g = h.diagram; g.name = T(d.title);
      const L = Layout.config(h);
      // lifelines: the example's three lanes, then as many as needed
      const lanes = () => Layout.laneList(h).flat.map(f => f.lane);
      while (lanes().length < d.lifelines.length) App.swimOp(h, 'lane-add');
      while (lanes().length > d.lifelines.length) { const x = lanes().at(-1); layer.objects.splice(layer.objects.indexOf(x), 1); }
      layer.objects = layer.objects.filter(o => o.group !== g.id || Layout.isHeader(o));
      lanes().forEach((x, i) => { x.text = T(d.lifelines[i]); });
      L.laneSize = d.laneSize || 190;
      App.runLayerLayouts?.();
      const laneOf = (n) => lanes()[d.lifelines.indexOf(n)];
      // one activation per message end, at the message's height
      const act = (lane, v, len) => {
        const o = App.makeShape(0, 0, 16, len); o.fill = { ...o.fill, type: 'solid', color: '#ffffff' }; o.magnets = 'lr';
        o.group = g.id; o.layoutLaneId = lane.id; o.layoutPos = { u: Math.round((L.laneSize - 16) / 2), v }; o.layoutAt = { x: o.x, y: o.y }; put(o); return o;
      };
      let v = 30; const step = d.step || 46;
      const open = {}; // lifeline → its current activation
      for (const m of d.messages) {
        const fl = laneOf(m.from), tl = laneOf(m.to); if (!fl || !tl) throw new Error('messaggio: ' + m.from + ' → ' + m.to);
        const from = open[m.from] && !m.newFrom ? open[m.from] : (open[m.from] = act(fl, v - 10, step + 10));
        const to = act(tl, v, m.reply ? 16 : step - 6); if (!m.reply) open[m.to] = to;
        const l = App.makeLine(Model.center(from), Model.center(to), from.id, to.id); l.group = g.id; l.text = T(m.text);
        l.head = m.reply ? 'openArrow' : 'filledArrow';
        if (m.reply) l.stroke = { ...l.stroke, pattern: 'dash' };
        put(l);
        // the activations of the lifelines that are still busy grow to this height
        for (const k of Object.keys(open)) { const o = open[k]; o.h = Math.max(o.h, v + step - o.layoutPos.v); }
        v += step;
      }
    }
    App.changed();
    App.runLayerLayouts?.();
    App.render();
    const bytes = await OgClone.write(App.doc);
    // the SVG of the drawing only (everything selected), not of the whole sheet
    App.selection = App.canvas().layers.flatMap(l => l.objects.map(o => o.id));
    const f = (await Exporter.generate({ format: 'svg', area: 'selection', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: true, sizes: [{ scale: 100, suffix: '' }] }))[0];
    const svg = typeof f.data === 'string' ? f.data : new TextDecoder().decode(f.data);
    App.selection = []; App.render();
    return { oc: Array.from(bytes), svg };
  }, d);
  writeFileSync(path.join(out, d.name + '.oc'), Buffer.from(res.oc));
  if (res.svg) writeFileSync(path.join(out, d.name + '.svg'), res.svg);
  await page.screenshot({ path: path.join(out, '.anteprima-' + d.name + '.png') });
  console.log('ok', d.name);
}
await browser.close();
