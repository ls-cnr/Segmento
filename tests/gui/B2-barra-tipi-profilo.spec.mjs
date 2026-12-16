// Sezione 22 – Barra dei Comandi, opzione A (docs/ANALISI_BARRA_COMANDI.md §4): in uno Script i «+ Tipo» del profilo
// stanno nella riga del diagramma, al posto di + Nodo, + Figlio e + Fratello generici (2026-12-15).
import { test, expect } from './support/omni.mjs';

const make = (page, id) => page.evaluate(async (id) => { await Profile.load(); const e = ProfileLib.list().find(x => x.id === id); return App.createDiagram('script', { x: 120, y: 120, source: e.source }); }, id);
const pick = (page, gid, type) => page.evaluate(({ gid, type }) => { App.enterFocus(gid); const o = App.host(gid).objects.find(x => x.ptype === type); App.select([o.id]); return o.id; }, { gid, type });
const top = (page) => page.locator('#command-row [data-bar-cmd]').allInnerTexts();
// the full names (the tile shows the icon + and the name under it; the full name is the title)
const row = (page) => page.locator('#layout-bar button:visible').evaluateAll(bs => bs.map(b => b.title || b.textContent));

test.describe('22 «+ Tipo» del profilo nella riga del diagramma', () => {
  test('22.1 goal model: con un Goal i «+» sono tutti nella riga del diagramma; sopra solo i comandi sulla selezione', async ({ omni, page }) => {
    const gid = await make(page, 'goal-model');
    await pick(page, gid, 'Goal');
    await expect.poll(() => row(page)).toEqual(expect.arrayContaining(['+ Sottogoal', '+ Task', '+ Softgoal', '+ Risorsa']));
    const r = await row(page), t = await top(page);
    expect(r.filter(x => /^[+＋]/.test(x.trim())).map(x => x.trim())).toEqual(['+ Sottogoal', '+ Task', '+ Softgoal', '+ Risorsa']);   // niente «＋ Nodo»
    expect(t.some(x => x.trim().startsWith('+'))).toBe(false);
    expect(t.map(x => x.trim())).toEqual(expect.arrayContaining(['Elimina']));
    await expect(page.locator('#layout-bar [data-layout-op="add-node"]')).toHaveCount(0);
    await expect(page.locator('#layout-bar [data-layout-op="compact"]')).toBeVisible();   // le altre operazioni del layout restano
    // le tessere dei tipi: l'icona + sopra e il nome del tipo sotto
    await expect(page.locator('#layout-bar [title="+ Task"] .cb-label')).toHaveText('Task');
    await expect(page.locator('#layout-bar [title="+ Task"] .cb-icon svg')).toHaveCount(1);
  });

  test('22.2 architettura a servizi, la Coda: un solo «+ Servizio» (la relazione che parte dalla coda, consumes)', async ({ omni, page }) => {
    const gid = await make(page, 'services');
    const q = await pick(page, gid, 'Queue');
    await expect.poll(() => row(page)).toContain('+ Servizio');
    expect((await row(page)).filter(x => x.trim() === '+ Servizio')).toHaveLength(1);
    expect(await page.evaluate((id) => App.scriptGrowOptions(App.find(id)).map(g => g.type + ':' + g.edge + ':' + g.dir), q)).toEqual(['Service:consumes:out']);
    await page.locator('#layout-bar [title="+ Servizio"]').click();
    const s = await page.evaluate(() => App.selectedObjects()[0]);
    expect(s.ptype).toBe('Service');
    expect(await page.evaluate(({ q, s }) => App.allObjects().some(l => l.type === 'line' && l.from === q && l.to === s && l.ptype === 'consumes'), { q, s: s.id })).toBe(true);
  });

  test('22.3 lo Script intero (nessun nodo scelto): un «+ Tipo» per ogni tipo concreto; il nodo nasce senza collegamenti, un passo di ⌘Z', async ({ omni, page }) => {
    const gid = await make(page, 'services');
    await page.evaluate((gid) => App.select(App.host(gid).objects.map(o => o.id)), gid);
    await expect.poll(() => row(page)).toEqual(expect.arrayContaining(['+ Servizio', '+ Database', '+ Coda']));
    expect((await row(page)).some(x => /Nodo|Figlio|Fratello/.test(x))).toBe(false);
    const n0 = await page.evaluate((gid) => App.host(gid).objects.filter(o => o.ptype === 'Database').length, gid);
    await page.locator('#layout-bar [title="+ Database"]').click();
    const d = await page.evaluate(() => App.selectedObjects()[0]);
    expect(d.ptype).toBe('Database');
    expect(await page.evaluate((gid) => App.host(gid).objects.filter(o => o.ptype === 'Database').length, gid)).toBe(n0 + 1);
    expect(await page.evaluate((id) => App.allObjects().some(l => l.type === 'line' && (l.from === id || l.to === id)), d.id)).toBe(false);
    await omni.cmd('z');
    expect(await page.evaluate((id) => !!App.find(id), d.id)).toBe(false);
  });

  test('22.4 un diagramma che non è uno Script tiene + Figlio e + Fratello (un albero ha una sola radice: niente + Nodo)', async ({ omni, page }) => {
    await page.evaluate(() => { App.createDiagram('hierarchical', { x: 120, y: 120 }); });
    await page.evaluate(() => { const h = App.selectedDiagram(); App.enterFocus(h.diagram.id); App.select([h.objects.find(o => o.type !== 'line').id]); });
    await expect(page.locator('#layout-bar [data-layout-op="add-child"]')).toBeVisible();
    await expect(page.locator('#layout-bar [data-layout-op="add-sibling"]')).toBeVisible();
    await expect(page.locator('#layout-bar [data-layout-op="add-node"]')).toHaveCount(0);
    await expect(page.locator('#layout-bar [data-lb-grow]')).toHaveCount(0);
  });
});
