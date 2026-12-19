// 2. Selezione singola e multipla: inspector per tipo, chip, funzioni attive solo con più oggetti.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';

const handles = (page) => page.locator('#overlay .handle[data-handle]:not([data-handle="pt"]):not([data-handle="bz"]):not([data-multi-handle])');
const multiHandles = (page) => page.locator('#overlay [data-multi-handle]');
/** Apre Livelli e, come farebbe un utente, espande il livello se le righe degli oggetti non sono visibili. */
async function layerRow(omni, id) {
  await omni.openPanel('layers');
  const row = omni.page.locator(`#sb-body .obj-row[data-obj="${id}"]`);
  if (!(await row.isVisible())) await omni.page.locator('#sb-body [data-toggle-layer]').first().click();
  await expect(row).toBeVisible();
  return row;
}

test.describe('2 Selezione', () => {
  test.describe('2.1 Selezione singola', () => {
    test('2.1.1 clic su una forma: inspector Forma con le sezioni previste e 8 maniglie', async ({ omni, page }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id);
      expect(await omni.selection()).toEqual([a.id]);
      await expect(omni.heading()).toContainText('Forma · Rettangolo');
      expect(await omni.panes(), 'una forma senza testo non mostra Testo e Posizione').toEqual(['geometry', 'shape', 'stroke', 'connections']);
      await expect(handles(page)).toHaveCount(8);
    });
    test('2.1.1b forma con testo: compaiono Testo e Posizione del testo', async ({ omni }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id, { clickCount: 2 });
      await omni.kb.type('Avvio'); await omni.key('Escape');
      await omni.clickObj(a.id);
      expect((await omni.obj(a.id)).text).toBe('Avvio');
      expect(await omni.panes()).toEqual(['geometry', 'shape', 'stroke', 'text', 'textPosition', 'connections']);
    });
    test('2.1.1c "+ Testo" su una forma apre la scrittura e mostra le sezioni del testo', async ({ omni, page }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id);
      await omni.addProperty('text-group');
      await expect(page.locator('#text-editor')).toBeFocused();
      await omni.kb.type('Nota'); await omni.key('Escape');
      expect((await omni.obj(a.id)).text).toBe('Nota');
      await omni.clickObj(a.id);
      for (const p of ['text', 'textPosition']) expect(await omni.panes()).toContain(p);
      // Tipografia e Ombra del testo si possono aggiungere solo ora che c'è il testo
      await expect(page.locator('[data-add-property="typography"]')).toBeVisible();
      await expect(page.locator('[data-add-property="textShadow"]')).toBeVisible();
    });
    test('2.1.1d doppio clic senza scrivere non aggiunge il testo', async ({ omni }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id, { clickCount: 2 });
      await omni.key('Escape');
      await omni.clickObj(a.id);
      expect(await omni.panes()).not.toContain('text');
    });
    test('2.1.2 clic su un testo: inspector Testo (Geometria, Testo, Posizione), senza Sagoma', async ({ omni }) => {
      const { t } = await omni.scene();
      await omni.clickObj(t.id);
      await expect(omni.heading()).toContainText('Testo · libero');
      expect(await omni.panes()).toEqual(['geometry', 'text', 'textPosition']);
      await expect(omni.pane('text')).not.toHaveClass(/collapsed/);
    });
    test('2.1.3 clic su una linea collegata: inspector Connettore con Tratto, Punte, Percorso, Connessioni', async ({ omni, page }) => {
      const { link } = await omni.scene();
      const p = await omni.linePoint(link.id, 0.5); await omni.mouse.click(p.x, p.y);
      expect(await omni.selection()).toEqual([link.id]);
      await expect(omni.heading()).toContainText('Linea · collegata → collegata');
      expect(await omni.panes()).toEqual(['stroke', 'path', 'text', 'line-connections']);
      await expect(page.locator('#overlay .handle[data-handle="pt"]')).toHaveCount(2);
    });
    test('2.1.4 clic su una linea libera: sottotitolo "libera → libera"', async ({ omni }) => {
      const { free } = await omni.scene();
      const p = await omni.linePoint(free.id, 0.3); await omni.mouse.click(p.x, p.y);
      await expect(omni.heading()).toContainText('libera → libera');
    });
    test('2.1.5 clic vicino (3 px) a una linea sottile la seleziona comunque', async ({ omni }) => {
      const { free } = await omni.scene();
      const p = await omni.linePoint(free.id, 0.5); await omni.mouse.click(p.x + 3, p.y - 3);
      expect(await omni.selection()).toEqual([free.id]);
    });
    test('2.1.6 clic sul vuoto deseleziona', async ({ omni }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickEmpty();
      expect(await omni.selection()).toEqual([]);
      await expect(omni.heading()).toContainText('Nessuna selezione');
    });
    test('2.1.7 Esc deseleziona', async ({ omni }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id); await omni.key('Escape');
      expect(await omni.selection()).toEqual([]);
    });
    test('2.1.8 clic su un altro oggetto sostituisce la selezione', async ({ omni }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id);
      expect(await omni.selection()).toEqual([b.id]);
    });
    test('2.1.9 aggiunte proprietà disponibili per la forma', async ({ omni, page }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id);
      await expect(page.locator('#add-properties [data-add-property]')).toHaveText(['+ Riempimento', '+ Testo', '+ Ombra', '+ Immagine', '+ Magneti', '+ Link e azioni', '+ Dati oggetto', '+ Note']);
    });
  });

  test.describe('2.2 Selezione multipla', () => {
    test('2.2.1 ⇧-clic aggiunge e ⇧-clic su un selezionato lo toglie', async ({ omni }) => {
      const { a, b, c } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.clickObj(c.id, { mods: ['Shift'] });
      expect((await omni.selection()).sort()).toEqual([a.id, b.id, c.id].sort());
      await omni.clickObj(b.id, { mods: ['Shift'] });
      expect((await omni.selection()).sort()).toEqual([a.id, c.id].sort());
    });
    test('2.2.2 ⌘-clic aggiunge alla selezione come ⇧', async ({ omni }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: [MOD] });
      expect((await omni.selection()).sort()).toEqual([a.id, b.id].sort());
    });
    test('2.2.3 rettangolo di selezione: basta toccare l\'oggetto', async ({ omni }) => {
      const { a, b } = await omni.scene();
      // il rettangolo copre solo l'angolo destro di A e l'angolo sinistro di B
      await omni.drag(170, 60, 380, 100);
      const sel = await omni.selection();
      expect(sel, 'gli oggetti toccati dal rettangolo sono selezionati').toEqual(expect.arrayContaining([a.id, b.id]));
    });
    test('2.2.4 rettangolo di selezione disegnato da destra a sinistra', async ({ omni }) => {
      const { a, b } = await omni.scene();
      await omni.drag(500, 170, 60, 60);
      expect(await omni.selection()).toEqual(expect.arrayContaining([a.id, b.id]));
    });
    test('2.2.5 il rettangolo di selezione tocca anche le linee', async ({ omni }) => {
      const { free } = await omni.scene();
      const mid = await omni.page.evaluate(id => { const p = Model.routePoints(App.find(id), App.find); return { x: (p[0].x + p.at(-1).x) / 2, y: (p[0].y + p.at(-1).y) / 2 }; }, free.id);
      await omni.drag(mid.x - 8, mid.y - 8, mid.x + 8, mid.y + 8);
      expect(await omni.selection()).toContain(free.id);
    });
    test('2.2.6 ⇧ + rettangolo aggiunge alla selezione esistente', async ({ omni }) => {
      const { a, c } = await omni.scene();
      await omni.clickObj(c.id);
      await omni.drag(60, 60, 120, 100, { mods: ['Shift'] });
      expect((await omni.selection()).sort()).toEqual([a.id, c.id].sort());
    });
    test('2.2.7 rettangolo che si chiude in un punto vuoto deseleziona tutto', async ({ omni }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id);
      await omni.drag(520, 520, 560, 560);
      expect(await omni.selection()).toEqual([]);
    });
    test('2.2.8 ⌘A seleziona tutto, ⇧⌘A deseleziona', async ({ omni }) => {
      await omni.scene();
      await omni.cmd('a');
      expect((await omni.selection()).length).toBe(6);
      await omni.kb.press(`${MOD}+Shift+a`);
      expect(await omni.selection()).toEqual([]);
    });
    test('2.2.9 intestazione "N oggetti" e chip dei tipi', async ({ omni, page }) => {
      await omni.scene(); await omni.cmd('a');
      await expect(omni.heading()).toContainText('6 oggetti');
      await expect(omni.heading()).toContainText('Proprietà comuni');
      const chips = page.locator('#selection-chips [data-selection-kind]');
      await expect(chips).toHaveCount(3);
      await expect(page.locator('#selection-chips')).toContainText('3 forme');
      await expect(page.locator('#selection-chips')).toContainText('2 linee');
      await expect(page.locator('#selection-chips')).toContainText('1 testi');
    });
    test('2.2.10 clic su un chip restringe la selezione a quel tipo', async ({ omni, page }) => {
      const { link, free } = await omni.scene(); await omni.cmd('a');
      await page.locator('#selection-chips [data-selection-kind="line"]').click({ position: { x: 8, y: 8 } });
      expect((await omni.selection()).sort()).toEqual([link.id, free.id].sort());
    });
    test('2.2.11 chip che lascia un solo oggetto porta all\'inspector singolo', async ({ omni, page }) => {
      await omni.scene(); await omni.cmd('a');
      await page.locator('#selection-chips [data-selection-kind="text"]').click({ position: { x: 8, y: 8 } });
      await expect(omni.heading()).toContainText('Testo · libero');
    });
    test('2.2.12 × su un chip esclude quel tipo', async ({ omni, page }) => {
      const { a, b, c } = await omni.scene(); await omni.cmd('a');
      await page.locator('#selection-chips [data-selection-kind="line"] [data-exclude-kind]').click();
      await page.locator('#selection-chips [data-selection-kind="text"] [data-exclude-kind]').click();
      expect((await omni.selection()).sort()).toEqual([a.id, b.id, c.id].sort());
    });
    test('2.2.13 selezione multipla: riquadro tratteggiato con 8 maniglie di gruppo', async ({ omni, page }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await expect(multiHandles(page)).toHaveCount(8);
    });
    test('2.2.14 nessuna barra contestuale sulle selezioni multiple', async ({ omni, page }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await expect(page.locator('#object-contextbar')).toHaveCount(0); // la barra contestuale non c'è più: i comandi sono nella barra in alto (U1)
    });
  });

  test.describe('2.3 Inspector della selezione multipla', () => {
    test('2.3.1 forme + linea: tutte le sezioni comuni, chiuse (Allinea e Gruppo sono comandi della barra); niente da aggiungere', async ({ omni, page }) => {
      const { a, b, link } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      const p = await omni.linePoint(link.id); await omni.withKeys(['Shift'], () => omni.mouse.click(p.x, p.y));
      expect(await omni.panes()).toEqual(['geometry', 'fill', 'shadow', 'stroke', 'text', 'textPosition', 'typography', 'path', 'label']);
      const open = await page.$$eval('#inspector .ins-scroll > .pane:not(.collapsed)', ps => ps.map(p => p.dataset.pane));
      expect(open).toEqual([]);
      await expect(page.locator('#add-properties [data-add-property]')).toHaveCount(0);
      const path = await omni.openPane('path');
      await expect(path.locator('[data-k="lineType"]')).toBeHidden();
      await omni.setField('hops', 'arc', 'path');
      expect((await omni.obj(link.id)).hops).toBe('arc');
      expect((await omni.obj(a.id)).hops).toBeUndefined();
      expect((await omni.obj(b.id)).hops).toBeUndefined();
    });
    test('2.3.2 solo forme: le proprietà delle forme (niente Allinea e Gruppo)', async ({ omni }) => {
      const { a, b, c } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.clickObj(c.id, { mods: ['Shift'] });
      expect(await omni.panes()).toEqual(['geometry', 'fill', 'shadow', 'stroke', 'text', 'textPosition', 'typography']);
    });
    test('2.3.3 forme + testo: tutte le proprietà della forma', async ({ omni }) => {
      const { a, t } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(t.id, { mods: ['Shift'] });
      const panes = await omni.panes();
      for (const p of ['geometry', 'fill', 'stroke', 'text', 'textShadow']) expect(panes).toContain(p);
      expect(panes).not.toContain('align');
      expect(panes).not.toContain('path');
      await expect(omni.page.locator('#selection-chips')).toContainText('1 forme');
      await expect(omni.page.locator('#selection-chips')).toContainText('1 testi');
    });
    test('2.3.4 solo linee: le proprietà delle linee, niente Allinea né Gruppo', async ({ omni }) => {
      const { link, free } = await omni.scene();
      let p = await omni.linePoint(link.id); await omni.mouse.click(p.x, p.y);
      p = await omni.linePoint(free.id); await omni.withKeys(['Shift'], () => omni.mouse.click(p.x, p.y));
      const panes = await omni.panes();
      expect(panes).not.toContain('align');
      expect(panes).toEqual(['shadow', 'stroke', 'arrowheads', 'path', 'label', 'text', 'line-connections']);
    });
    test('2.3.5 "Misto" quando i valori differiscono', async ({ omni, page }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id);
      await omni.choosePaletteColor('fill.color', '#ff3b30');
      await omni.clickObj(b.id, { mods: ['Shift'] });
      await expect(omni.pane('fill').locator('.pane-summary')).toHaveText('Misto');
    });
    test('2.3.6 valori uguali non mostrano "Misto"', async ({ omni }) => {
      const { a, b } = await omni.scene();
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await expect(omni.pane('fill').locator('.pane-summary')).not.toHaveText('Misto');
    });
    test('2.3.7 select con valori diversi mostra l\'opzione "Misto"', async ({ omni, page }) => {
      const { link, free } = await omni.scene();
      let p = await omni.linePoint(link.id); await omni.mouse.click(p.x, p.y);
      await omni.setField('lineType', 'curved', 'path');
      p = await omni.linePoint(free.id); await omni.withKeys(['Shift'], () => omni.mouse.click(p.x, p.y));
      await omni.openPane('path');
      const pane = omni.pane('path');
      const trigger = pane.locator('[aria-controls="field-choice-lineType"]');
      await expect(trigger).toHaveText('Misto');
      await trigger.click();
      await expect(pane.locator('[id="field-choice-lineType"] [data-field-choice][aria-pressed="true"]')).toHaveCount(0);
    });
  });

  test.describe('2.4 Funzioni della selezione multipla', () => {
    const three = async (omni) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 120, 120, 60), c = await omni.drawShape(420, 30, 60, 100);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] }); await omni.clickObj(c.id, { mods: ['Shift'] });
      return [a, b, c];
    };
    // allineare e distribuire sono comandi della barra dei Comandi (il riquadro Allinea dell'inspector è uscito)
    const ALIGN = { left: 'arrange.leftEdges', right: 'arrange.rightEdges', hcenter: 'arrange.horizontalCenters', top: 'arrange.topEdges',
      bottom: 'arrange.bottomEdges', vcenter: 'arrange.verticalCenters', spreadH: 'arrange.distributeHorizontally', spreadV: 'arrange.distributeVertically' };
    for (const [how, check] of [
      ['left', (os) => os.map(o => o.x)],
      ['right', (os) => os.map(o => o.x + o.w)],
      ['hcenter', (os) => os.map(o => o.x + o.w / 2)],
      ['top', (os) => os.map(o => o.y)],
      ['bottom', (os) => os.map(o => o.y + o.h)],
      ['vcenter', (os) => os.map(o => o.y + o.h / 2)],
    ]) {
      test(`2.4.align-${how} allinea i tre oggetti`, async ({ omni, page }) => {
        const ids = (await three(omni)).map(o => o.id);
        await omni.barRun(ALIGN[how]);
        const os = (await omni.objects()).filter(o => ids.includes(o.id));
        const v = check(os);
        expect(Math.max(...v) - Math.min(...v), `valori dopo "${how}": ${v.join(', ')}`).toBeLessThan(0.5);
      });
    }
    test('2.4.7 distribuisci orizzontalmente: spazi uguali', async ({ omni, page }) => {
      const ids = (await three(omni)).map(o => o.id);
      await omni.barRun(ALIGN.spreadH);
      const os = (await omni.objects()).filter(o => ids.includes(o.id)).sort((p, q) => p.x - q.x);
      const g1 = os[1].x - (os[0].x + os[0].w), g2 = os[2].x - (os[1].x + os[1].w);
      expect(Math.abs(g1 - g2), `spazi ${g1.toFixed(1)} e ${g2.toFixed(1)}`).toBeLessThan(0.5);
    });
    test('2.4.8 distribuisci verticalmente: spazi uguali', async ({ omni, page }) => {
      const ids = (await three(omni)).map(o => o.id);
      await omni.barRun(ALIGN.spreadV);
      const os = (await omni.objects()).filter(o => ids.includes(o.id)).sort((p, q) => p.y - q.y);
      const g1 = os[1].y - (os[0].y + os[0].h), g2 = os[2].y - (os[1].y + os[1].h);
      expect(Math.abs(g1 - g2), `spazi ${g1.toFixed(1)} e ${g2.toFixed(1)}`).toBeLessThan(0.5);
    });
    test('2.4.9 più oggetti: niente riquadri Allinea e Gruppo nell\'inspector (i comandi sono nella barra dei Comandi)', async ({ omni }) => {
      await three(omni);
      const panes = await omni.panes();
      expect(panes).not.toContain('align');
      expect(panes).not.toContain('group');
      await expect(omni.barCmd('arrange.group')).toBeEnabled();
    });
    test('2.4.10 un solo oggetto: Allinea assente dall\'inspector', async ({ omni }) => {
      const a = await omni.drawShape(60, 60, 80, 40);
      expect(await omni.panes()).not.toContain('align');
    });
    test('2.4.11 ridimensionamento con le maniglie del gruppo scala tutti gli oggetti', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 100, 50), b = await omni.drawShape(250, 100, 50, 50);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      const h = page.locator('#overlay [data-multi-handle][data-handle="se"]');
      const box = await h.boundingBox(), z = await omni.zoom();
      await omni.dragScreen({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, { x: box.x + box.width / 2 + 200 * z, y: box.y + box.height / 2 + 50 * z });
      const A = await omni.obj(a.id), B = await omni.obj(b.id);
      expect(A.w).toBeCloseTo(200, -1); expect(B.w).toBeCloseTo(100, -1);
      expect(B.x).toBeCloseTo(400, -1);
    });
    test('2.4.12 modificare il colore di riempimento con più forme le cambia tutte', async ({ omni }) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await omni.choosePaletteColor('fill.color', '#34c759');
      expect((await omni.obj(a.id)).fill.color).toBe('#34c759');
      expect((await omni.obj(b.id)).fill.color).toBe('#34c759');
    });
    test('2.4.13 spessore del tratto su forme + linea', async ({ omni }) => {
      const { a, link } = await omni.scene();
      await omni.clickObj(a.id); const p = await omni.linePoint(link.id); await omni.withKeys(['Shift'], () => omni.mouse.click(p.x, p.y));
      await omni.openPane('stroke');
      await omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]').fill('4');
      await omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]').press('Enter');
      expect((await omni.obj(a.id)).stroke.width).toBe(4);
      expect((await omni.obj(link.id)).stroke.width).toBe(4);
    });
    test('2.4.14 Geometria con più forme: spostare X sposta l\'insieme o ogni oggetto in modo coerente', async ({ omni }) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await omni.openPane('geometry');
      const x = omni.pane('geometry').locator('[data-geo="x"]');
      await x.fill('100'); await x.press('Enter');
      const A = await omni.obj(a.id), B = await omni.obj(b.id);
      const keepsDistance = Math.abs((B.x - A.x) - 160) < 0.5, allSame = A.x === 100 && B.x === 100;
      expect(keepsDistance || allSame, `A.x=${A.x} B.x=${B.x}`).toBe(true);
      nota(keepsDistance ? 'X sposta l\'insieme' : 'X imposta lo stesso valore a ogni oggetto');
    });
  });

  test.describe('2.5 Gruppi e Unisci', () => {
    test('2.5.1 Raggruppa', async ({ omni, page }) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      const btn = omni.barCmd('arrange.group');   // nella barra dei Comandi (U3)
      await expect(btn).toBeEnabled();
      await btn.click();
      expect((await omni.obj(a.id)).group).toBeTruthy();
      expect((await omni.obj(b.id)).group).toBe((await omni.obj(a.id)).group);
    });
    test('2.5.2 Unione di forme sovrapposte', async ({ omni, page }) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(110, 85, 80, 40);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      await omni.barRun('shape.union');
      const objs = await omni.objects();
      expect(objs).toHaveLength(1);
      expect(objs[0].shape).toBe('Compound');
    });
    test('2.5.3 Layout della selezione', async ({ omni }) => {
      const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
      await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
      nonImpl('Layout limitato alla selezione: non ancora disponibile (il pulsante segnaposto è uscito dall\'inspector con U3)');
    });
  });

  test.describe('2.6 Livelli ↔ canvas', () => {
    test('2.6.1 clic su una riga oggetto in Livelli seleziona l\'oggetto', async ({ omni, page }) => {
      const { b } = await omni.scene();
      await (await layerRow(omni, b.id)).click();
      expect(await omni.selection()).toEqual([b.id]);
      await expect(omni.heading()).toContainText('Forma');
    });
    test('2.6.2 selezione sul canvas evidenzia la riga in Livelli', async ({ omni, page }) => {
      const { c } = await omni.scene();
      await omni.openPanel('layers');
      await omni.clickObj(c.id);
      await expect(page.locator(`#sb-body .obj-row[data-obj="${c.id}"]`)).toHaveClass(/sel|selected|active/);
    });
    test('2.6.3 ⇧/⌘-clic in Livelli estende la selezione', async ({ omni, page }) => {
      const { a, b } = await omni.scene();
      await (await layerRow(omni, a.id)).click();
      await (await layerRow(omni, b.id)).click({ modifiers: ['Shift'] });
      expect(await omni.selection()).toEqual(expect.arrayContaining([a.id, b.id]));
    });
    test('2.6.4 Documento in Livelli deseleziona gli oggetti e mostra i predefiniti', async ({ omni, page }) => {
      const { a } = await omni.scene();
      await omni.clickObj(a.id);
      await omni.openPanel('layers');
      await page.locator('[data-entity="document"]').click();
      expect(await omni.selection()).toEqual([]);
      await expect(omni.heading()).toContainText('Documento');
    });
    test('2.6.5 Area in Livelli: evidenziata sul canvas e inspector Area', async ({ omni, page }) => {
      await omni.scene();
      await omni.openPanel('layers');
      await page.locator('#sb-body .canvas-row').first().click();
      await expect(omni.heading()).toContainText('Area 1');
      await expect(page.locator('#paper')).toHaveClass(/area-selected/);
      await expect(page.locator('#area-caption')).toHaveClass(/selected/);
    });
    test('2.6.6 clic sulla didascalia dell\'area la seleziona', async ({ omni, page }) => {
      await page.locator('#area-caption').click();
      await expect(omni.heading()).toContainText('Area 1');
    });
    test('2.6.7 selezionare un oggetto dopo l\'Area toglie l\'evidenziazione dell\'Area', async ({ omni, page }) => {
      const { a } = await omni.scene();
      await page.locator('#area-caption').click();
      await omni.clickObj(a.id);
      await expect(page.locator('#paper')).not.toHaveClass(/area-selected/);
      await expect(omni.heading()).toContainText('Forma');
    });
  });

  test.describe('2.7 Livelli: selezione, disegno, compressione', () => {
    const layers = (page) => page.evaluate(() => App.canvas().layers.map(l => ({ id: l.id, name: l.name, n: l.objects.length, visible: l.visible, printable: l.printable, locked: l.locked })));
    const active = (page) => page.evaluate(() => App.activeLayer().id);
    const layerOf = (page, id) => page.evaluate(id => App.canvas().layers.find(l => l.objects.some(o => o.id === id))?.id, id);
    const row = (page, lid) => page.locator(`#sb-body .layer-row[data-layer="${lid}"]`);
    /** Una forma su Livello 1, un nuovo livello dal piè di pagina e una forma su di esso. */
    async function twoLayers(omni) {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.openPanel('layers');
      await omni.page.locator('[data-layer-action="layer"]').click();
      await omni.drawShape(300, 100, 80, 50);
      const b = await omni.obj((await omni.selection())[0]);
      const l1 = await layerOf(omni.page, a.id), l2 = await layerOf(omni.page, b.id);
      expect(l2, 'la seconda forma va sul nuovo livello').not.toBe(l1);
      return { a, b, l1, l2 };
    }
    test('2.7.1 con più livelli il contenuto di tutti resta visibile', async ({ omni, page }) => {
      const { a, b } = await twoLayers(omni);
      await omni.openPanel('layers');
      const ra = page.locator(`#sb-body .obj-row[data-obj="${a.id}"]`), rb = page.locator(`#sb-body .obj-row[data-obj="${b.id}"]`);
      await expect(ra).toBeVisible(); await expect(rb).toBeVisible();
      await ra.click();
      await expect(rb, 'selezionare un oggetto non comprime l\'altro livello').toBeVisible();
      await rb.click();
      await expect(ra).toBeVisible();
    });
    test('2.7.2 il pulsante del livello comprime e mostra il contenuto', async ({ omni, page }) => {
      const { a, l1 } = await twoLayers(omni);
      await omni.openPanel('layers');
      const disc = row(page, l1).locator('[data-toggle-layer]'), ra = page.locator(`#sb-body .obj-row[data-obj="${a.id}"]`);
      await expect(disc).toHaveAttribute('aria-expanded', 'true');
      await disc.click();
      await expect(ra).toBeHidden(); await expect(disc).toHaveAttribute('aria-expanded', 'false');
      await expect(omni.heading(), 'comprimere non seleziona il livello').not.toContainText('Livello 1');
      await disc.click();
      await expect(ra).toBeVisible();
    });
    test('2.7.3 clic sul livello: inspector Livello e livello di disegno', async ({ omni, page }) => {
      const { a, l1 } = await twoLayers(omni);
      await omni.clickObj(a.id);
      await omni.openPanel('layers');
      await row(page, l1).locator('.row-name').click();
      await expect(omni.heading()).toContainText('Livello 1');
      expect(await omni.panes()).toEqual(['layer-props']);
      expect(await omni.selection()).toEqual([]);
      await expect(row(page, l1)).toHaveClass(/selected/);
      expect(await active(page)).toBe(l1);
      await expect(omni.pane('layer-props').locator('[data-layer-draw-state]')).toContainText('Livello di disegno');
      await expect(omni.pane('layer-props').locator('[data-layer-count]')).toHaveText('1');
      await omni.drawShape(100, 300, 60, 40);
      const c = { id: (await omni.selection())[0] };
      expect(await layerOf(page, c.id), 'si disegna sul livello scelto').toBe(l1);
    });
    test('2.7.4 Visibile, Stampabile e Bloccato dall\'inspector del livello', async ({ omni, page }) => {
      const { a, l1 } = await twoLayers(omni);
      await row(page, l1).locator('.row-name').click();
      const pane = omni.pane('layer-props'), box = (k) => pane.locator(`[data-layer-k="${k}"]`);
      await expect(box('visible')).toBeChecked(); await expect(box('locked')).not.toBeChecked();
      await box('visible').uncheck();
      await expect(omni.svg(a.id)).toBeHidden();
      await expect(row(page, l1).locator('[data-lt="visible"]')).toHaveClass(/off/);
      await box('printable').uncheck();
      await box('locked').check();
      const l = (await layers(page)).find(x => x.id === l1);
      expect([l.visible, l.printable, l.locked]).toEqual([false, false, true]);
      await expect(pane.locator('[data-layer-draw-state]')).toContainText('Bloccato');
      await expect(pane.locator('[data-modern-action="draw-on-layer"]')).toBeHidden();
      await page.locator('#modern-undo').click();
      expect((await layers(page)).find(x => x.id === l1).locked).toBe(false);
      await expect(box('locked'), 'l\'inspector segue l\'annulla').not.toBeChecked();
    });
    test('2.7.5 la matita sceglie il livello di disegno senza cambiare selezione', async ({ omni, page }) => {
      const { b, l1, l2 } = await twoLayers(omni);
      await omni.clickObj(b.id);
      await omni.openPanel('layers');
      expect(await active(page)).toBe(l2);
      await row(page, l1).locator('[data-draw-layer]').click();
      expect(await active(page)).toBe(l1);
      await expect(row(page, l1).locator('[data-draw-layer]')).toHaveClass(/\bon\b/);
      expect(await omni.selection()).toEqual([b.id]);
      await omni.clickEmpty();
      await omni.drawShape(100, 300, 60, 40);
      const c = { id: (await omni.selection())[0] };
      expect(await layerOf(page, c.id)).toBe(l1);
    });
    test('2.7.6 "Disegna su questo livello" dall\'inspector', async ({ omni, page }) => {
      const { l1, l2 } = await twoLayers(omni);
      await row(page, l1).locator('.row-name').click();
      await row(page, l2).locator('[data-draw-layer]').click();
      await expect(omni.heading(), 'il livello selezionato resta Livello 1').toContainText('Livello 1');
      const btn = omni.pane('layer-props').locator('[data-modern-action="draw-on-layer"]');
      await expect(omni.pane('layer-props').locator('[data-layer-draw-state]')).toContainText('Livello 2');
      await btn.click();
      expect(await active(page)).toBe(l1);
      await expect(btn).toBeHidden();
    });
    test('2.7.7 un livello bloccato non diventa livello di disegno', async ({ omni, page }) => {
      const { l1, l2 } = await twoLayers(omni);
      await omni.openPanel('layers');
      await row(page, l1).locator('[data-lt="locked"]').click();
      await row(page, l1).locator('[data-draw-layer]').click();
      expect(await active(page)).toBe(l2);
      await row(page, l1).locator('.row-name').click();
      await expect(omni.heading()).toContainText('Livello 1');
      expect(await active(page)).toBe(l2);
    });
    test('2.7.8 nome, duplica ed elimina dall\'inspector del livello', async ({ omni, page }) => {
      const { l1 } = await twoLayers(omni);
      await row(page, l1).locator('.row-name').click();
      const pane = omni.pane('layer-props');
      const name = pane.locator('[data-layer-k="name"]'); await name.fill('Sfondo'); await name.press('Enter');
      expect((await layers(page)).find(x => x.id === l1).name).toBe('Sfondo');
      await expect(row(page, l1)).toContainText('Sfondo');
      await pane.locator('[data-modern-action="duplicate-layer"]').click();
      expect((await layers(page)).length).toBe(3);
      await pane.locator('[data-modern-action="delete-layer"]').click();
      expect((await layers(page)).length).toBe(2);
    });
    test('2.7.10 tutte le aree restano aperte; la freccia comprime e mostra senza selezionare', async ({ omni, page }) => {
      const a = await omni.drawShape(100, 100, 80, 50);
      await omni.openPanel('layers');
      await page.locator('[data-layer-action="area"]').click();
      await omni.drawShape(100, 100, 80, 50);
      const rowA = page.locator(`#sb-body .obj-row[data-obj="${a.id}"]`);
      await expect(rowA, 'il contenuto dell\'Area 1 resta visibile lavorando sull\'Area 2').toBeVisible();
      await expect(page.locator('#sb-body .canvas-row .row-name')).toHaveText(['Area 1', 'Area 2']);
      await page.locator('#sb-body .canvas-row').nth(1).click();
      await expect(rowA, 'selezionare un\'area non comprime le altre').toBeVisible();
      const disc = page.locator('#sb-body .canvas-row').first().locator('[data-toggle-canvas]');
      await expect(disc).toHaveAttribute('aria-expanded', 'true');
      await disc.click();
      await expect(rowA).toBeHidden();
      await expect(page.locator('#sb-body .layer-row[data-ci="0"]')).toHaveCount(0);
      expect(await page.evaluate(() => App.ci), 'la freccia non cambia area').toBe(1);
      await disc.click();
      await expect(rowA).toBeVisible();
      await expect(page.locator('#sb-body .obj-row[data-ci="0"] .object-kind')).toHaveText('forma');
    });
    test('2.7.9 "Elimina livello" disabilitato con un solo livello', async ({ omni, page }) => {
      await omni.openPanel('layers');
      await page.locator('#sb-body .layer-row .row-name').first().click();
      await expect(omni.pane('layer-props').locator('[data-modern-action="delete-layer"]')).toBeDisabled();
    });
  });
});
