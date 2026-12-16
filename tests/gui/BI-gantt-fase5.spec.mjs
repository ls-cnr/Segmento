// Sezione 39 – Gantt predefinito, fase 5: formato (.oc 1.2, valori non validi all'apertura), esportazioni (SVG, PDF,
// .graffle con griglia e nomi), Converti in disegno, profilo «Diagramma di Gantt» ritirato da Modello.
import fs from 'node:fs';
import { test, expect } from './support/omni.mjs';

const EXP = { area: 'canvasFull', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .85, notes: false, pretty: true, sizes: [{ scale: 100, suffix: '' }] };
async function gantt(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('gantt', { x: 40, y: 40 }), h = App.host(gid), by = (t) => h.objects.find(o => o.text === t).id;
    App.selection = []; App.changed();
    return { gid, s: by('Progetto'), a: by('Analisi'), d: by('Sviluppo'), m: by('Rilascio') };
  });
}

test.describe('39 Gantt, fase 5: formato, esportazioni, profilo ritirato', () => {
  test('39.1 un documento con un Gantt si salva come .oc 1.2; senza Gantt la versione non cambia', async ({ omni, page }) => {
    expect(await page.evaluate(() => OgClone.needsVersion(App.doc))).not.toBe('1.2');
    await gantt(page);
    expect(await page.evaluate(() => OgClone.needsVersion(App.doc))).toBe('1.2');
  });

  test('39.2 all\'apertura un tipo sconosciuto vale task, una dipendenza sconosciuta FS, numeri non validi 0', async ({ omni, page }) => {
    const ids = await gantt(page);
    const r = await page.evaluate(async (ids) => {
      const doc = JSON.parse(JSON.stringify(App.doc)), objs = doc.canvases[0].layers.flatMap(l => l.objects), by = (id) => objs.find(o => o.id === id);
      by(ids.a).gantt.kind = 'epica'; by(ids.a).gantt.start = 'ieri'; by(ids.d).gantt.duration = -4;
      objs.find(o => o.type === 'line').ganttDep = 'XY';
      await App.openBytes(await OgClone.write(doc), null, null, 'rotto.oc');
      const f = (id) => App.find(id);
      return { a: Gantt.kindOf(f(ids.a)), aStart: f(ids.a).gantt.start, dDur: f(ids.d).gantt.duration, dep: App.allObjects().find(o => o.type === 'line').ganttDep };
    }, ids);
    expect(r).toEqual({ a: 'task', aStart: 0, dDur: 1, dep: 'FS' });
  });

  test('39.3 SVG e PDF contengono la griglia, l\'intestazione e la colonna dei nomi', async ({ omni, page }) => {
    await gantt(page);
    const r = await page.evaluate(async (EXP) => {
      const svg = (await Exporter.generate({ ...EXP, format: 'svg' }))[0], s = typeof svg.data === 'string' ? svg.data : new TextDecoder().decode(svg.data);
      const pdf = new TextDecoder('latin1').decode((await Exporter.generate({ ...EXP, format: 'pdf' }))[0].data);
      return { names: ['Progetto', 'Analisi', 'Sviluppo', 'Rilascio', 'Attività'].every(n => s.includes('>' + n + '<')), ticks: (s.match(/class="gantt-tick"/g) || []).length, pdf: pdf.length };
    }, EXP);
    expect(r.names).toBe(true);
    expect(r.ticks).toBeGreaterThan(5);
    expect(r.pdf).toBeGreaterThan(2000);
  });

  test('39.4 .graffle: la griglia e i nomi diventano forme e linee del gruppo, dietro le barre', async ({ omni, page }) => {
    await gantt(page);
    const r = await page.evaluate(async (EXP) => {
      const g = (await Exporter.generate({ ...EXP, area: 'document', format: 'graffle' }))[0];
      const doc = (await Graffle.read(g.data, 'x.graffle')).doc;
      const objs = doc.canvases[0].layers.flatMap(l => l.objects), text = (o) => String(o.text || '');
      return { names: ['Progetto', 'Analisi', 'Sviluppo', 'Rilascio'].map(n => objs.filter(o => text(o).includes(n)).length), lines: objs.filter(o => o.type === 'line').length, n: objs.length };
    }, EXP);
    expect(r.names.every(k => k >= 2)).toBe(true); // the bar and its name in the column
    expect(r.lines).toBeGreaterThan(10); // grid and ticks, besides the two dependencies
  });

  test('39.5 Converti in disegno: la griglia e i nomi restano come forme; niente più automatico', async ({ omni, page }) => {
    const ids = await gantt(page);
    const r = await page.evaluate((gid) => { const h = App.host(gid); const n0 = h.objects.length; App.convertDiagram(h); const g = App.host(gid); return { n0, n: App.allObjects().filter(o => o.group === gid).length, layout: !!(g && g.layout) }; }, ids.gid);
    expect(r.layout).toBe(false);
    expect(r.n).toBeGreaterThan(r.n0 + 10);
  });

  test('39.6 Modello non offre più il profilo «Diagramma di Gantt»; uno Script che lo usa si apre e funziona come prima', async ({ omni, page }) => {
    await page.locator('[data-rail-model]').click();
    await expect(page.locator('#chooser-flyout [data-choose-item="uml:gantt"]')).toBeVisible();
    await expect(page.locator('#chooser-flyout .cf-name', { hasText: 'Diagramma di Gantt' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    const src = fs.readFileSync(new URL('../../docs/profili/gantt.yaml', import.meta.url), 'utf8');
    const r = await page.evaluate(async (src) => {
      await Profile.load(); const gid = App.createDiagram('script', { x: 100, y: 100, source: src }); App.changed();
      await App.openBytes(await App.documentBytes(), null, null, 'vecchio.oc');
      const h = App.diagramHosts()[0];
      return { script: App.isScript(h), problems: App.scriptProblems(h).length, id: Profile.header(h.layout.profile.source).id };
    }, src);
    expect(r).toEqual({ script: true, problems: 0, id: 'gantt' });
  });
});
