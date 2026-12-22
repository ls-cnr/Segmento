// 3.3 Inspector della linea: Tratto, Punte, Percorso, Connessioni, Etichetta, Ombra, Dati, Note.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';

/** Due forme collegate da una linea selezionata. */
async function connected(omni) {
  const a = await omni.drawShape(80, 120, 100, 60), b = await omni.drawShape(380, 260, 100, 60);
  const l = await omni.drawLine(a.id, b.id);
  return { a, b, l: l.id };
}
async function free(omni) { return (await omni.drawLine({ x: 80, y: 200 }, { x: 420, y: 200 })).id; }
const pathD = (omni, id) => omni.svg(id).locator('path').first().getAttribute('d');

test.describe('3.3 Inspector linea', () => {
  test.describe('Tratto', () => {
    test('3.3.stroke-1 colore e spessore della linea', async ({ omni }) => {
      const id = await free(omni);
      await omni.choosePaletteColor('stroke.color', '#ff2d55');
      await omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]').fill('5');
      await omni.pane('stroke').locator('input[type=number][data-k="stroke.width"]').press('Enter');
      const o = await omni.obj(id);
      expect(o.stroke.color).toBe('#ff2d55'); expect(o.stroke.width).toBe(5);
      expect((await omni.svgHTML(id)).toLowerCase()).toContain('#ff2d55');
    });
    test('3.3.stroke-2 tratteggio', async ({ omni }) => {
      const id = await free(omni);
      await omni.setField('stroke.pattern', 'dash', 'stroke');
      expect(await omni.svgHTML(id)).toMatch(/stroke-dasharray/);
    });
    test('3.3.stroke-3 Tratto "Nessuno" su una linea', async ({ omni }) => {
      const id = await free(omni);
      await omni.setField('stroke.type', 'none', 'stroke');
      expect((await omni.obj(id)).stroke.type).toBe('none');
    });
    test('3.3.stroke-4 tratto doppio', async ({ omni }) => {
      const id = await free(omni);
      await omni.setField('stroke.type', 'double', 'stroke');
      expect((await omni.obj(id)).stroke.type).toBe('double');
      expect(await omni.svg(id).locator('path').count()).toBeGreaterThan(1);
    });
  });

  test.describe('Punte', () => {
    test('3.3.arrows-1 la combo mostra anteprime grafiche per tutti i tipi', async ({ omni, page }) => {
      await free(omni);
      await omni.openPane('arrowheads');
      await page.locator('button[aria-controls="field-choice-head"]').click();
      const options = page.locator('[id="field-choice-head"] [data-field-choice]');
      await expect(options).toHaveCount(15);
      expect(await options.locator('svg').count()).toBe(15);
      await omni.key('Escape');
      await expect(page.locator('[id="field-choice-head"]')).toBeHidden();
    });
    for (const end of ['head', 'tail']) {
      for (const kind of ['openArrow', 'filledDiamond', 'openCircle', 'crowFoot', 'none']) {
        test(`3.3.arrows-${end}-${kind}`, async ({ omni, page }) => {
          const id = await free(omni);
          await omni.openPane('arrowheads');
          await page.locator(`button[aria-controls="field-choice-${end}"]`).click();
          await page.locator(`[id="field-choice-${end}"] [data-field-choice="${kind}"]`).click();
          expect((await omni.obj(id))[end]).toBe(kind);
          await expect(page.locator(`button[aria-controls="field-choice-${end}"]`)).toContainText(kind === 'none' ? 'Nessuna' : /\w/);
        });
      }
    }
    test('3.3.arrows-kbd la combo si usa da tastiera (↓, ↓, Invio)', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');
      await page.locator('button[aria-controls="field-choice-tail"]').focus();
      await omni.key('ArrowDown');
      await expect(page.locator('[id="field-choice-tail"]')).toBeVisible();
      await omni.key('ArrowDown');
      await expect(page.locator('[id="field-choice-tail"] [data-field-choice="filledArrow"]')).toBeFocused();
      await omni.key('Enter');
      await expect(page.locator('#text-editor'), 'Invio su un\'opzione della combo non deve aprire l\'editor dell\'etichetta della linea (scorciatoia globale Invio)').toBeHidden();
      expect((await omni.obj(id)).tail, 'la coda cambia scegliendo da tastiera').toBe('filledArrow');
    });
    test('3.3.arrows-size dimensione della punta (campo e cursore)', async ({ omni }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');
      const f = omni.pane('arrowheads').locator('[data-pair-input][data-k="headScale"]');
      await f.fill('200%'); await f.press('Enter');
      expect((await omni.obj(id)).headScale).toBe(2);
      await omni.pane('arrowheads').locator('input[type=range][data-k="tailScale"]').fill('150');
      expect((await omni.obj(id)).tailScale).toBe(1.5);
    });
    test('3.3.arrows-link collega le dimensioni: cambiando la punta cambia anche la coda', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');
      const link = page.locator('[data-pane="arrowheads"] [data-pair-link="lock"]');
      await expect(link).toHaveAttribute('aria-pressed', 'false');
      await link.click();
      await expect(link).toHaveAttribute('aria-pressed', 'true');
      await expect(link).toHaveAccessibleName('Stessa dimensione per coda e punta');
      const f = omni.pane('arrowheads').locator('[data-pair-input][data-k="headScale"]');
      await f.fill('250'); await f.press('Enter');
      const o = await omni.obj(id);
      expect(o.headScale).toBe(2.5); expect(o.tailScale, 'coda allineata alla punta').toBe(2.5);
    });
    test('3.3.arrows-link-2 dimensioni collegate: valore digitato aggiorna campo e cursore della coda', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');
      await page.locator('[data-pane="arrowheads"] [data-pair-link]').click();
      const ctl = (k, t) => omni.pane('arrowheads').locator(`input[type=${t}][data-k="${k}"]`);
      for (const [v, key] of [['250', 'Enter'], ['150', 'Tab'], ['300', 'Tab']]) {
        await ctl('headScale', 'text').fill(v); await ctl('headScale', 'text').press(key);
        expect((await omni.obj(id)).tailScale).toBe(+v / 100);
        await expect(ctl('tailScale', 'text')).toHaveValue(v);
        await expect(ctl('tailScale', 'range'), `cursore della coda a ${v} dopo ${key}`).toHaveValue(v);
      }
      await ctl('tailScale', 'text').fill('200'); await ctl('tailScale', 'text').press('Tab');
      expect((await omni.obj(id)).headScale).toBe(2);
      await expect(ctl('headScale', 'range')).toHaveValue('200');
      const undoBefore = (await omni.history()).undo;
      await ctl('headScale', 'range').fill('180');
      expect(await omni.obj(id)).toMatchObject({ headScale: 1.8, tailScale: 1.8 });
      await expect(ctl('tailScale', 'text')).toHaveValue('180');
      expect((await omni.history()).undo).toBe(undoBefore + 1);
    });
    test('3.3.arrows-swap Inverti coda e punta', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');                       // aggiunge le Punte: punta piena
      const o0 = await omni.obj(id);
      expect(o0.head).toBe('filledArrow');
      await expect(page.locator('#inspector [data-cmd="swapLineEnds"], #inspector [data-cmd="reverseLine"]')).toHaveCount(0); // ora è nella barra dei Comandi
      await omni.barRun('line.swapEnds');
      const o = await omni.obj(id);
      expect([o.head, o.tail]).toEqual([o0.tail, o0.head]);
      expect(o.points).toEqual(o0.points);
    });
    test('3.3.arrows-mixed la modifica rispetta il vincolo di ogni linea', async ({ omni, page }) => {
      const first = await free(omni);
      const second = await omni.drawLine({ x: 120, y: 370 }, { x: 360, y: 390 });
      await page.evaluate(([a, b]) => {
        Object.assign(App.find(a), { head: 'filledArrow', headScale: 1.5, tailScale: 1.5, linkEndSizes: true });
        Object.assign(App.find(b), { head: 'openArrow', headScale: 2, tailScale: 1, linkEndSizes: false });
        App.select([a, b]);
        App.changed();
      }, [first, second.id]);
      const pane = await omni.openPane('arrowheads');
      await expect(pane.locator('[aria-controls="field-choice-head"]')).toContainText('Misto');
      await expect(pane.locator('[data-pair-link]')).toHaveAttribute('aria-pressed', 'mixed');
      await pane.locator('[data-pair-range][data-k="headScale"]').fill('180');
      expect(await omni.obj(first)).toMatchObject({ headScale: 1.8, tailScale: 1.8 });
      expect(await omni.obj(second.id)).toMatchObject({ headScale: 1.8, tailScale: 1 });
      await expect(pane.locator('[data-pair-input][data-k="headScale"]')).toHaveValue('180');
      await expect(pane.locator('[data-pair-input][data-k="tailScale"]')).toHaveAttribute('placeholder', 'Misto');
    });
    test('3.3.arrows-kbd-2 Spazio su un\'opzione della combo la sceglie', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.openPane('arrowheads');
      await page.locator('button[aria-controls="field-choice-tail"]').focus();
      await omni.key('ArrowDown'); await omni.key('ArrowDown');
      await omni.key('Space');
      expect((await omni.obj(id)).tail, 'Spazio su un pulsante opzione deve sceglierlo (ora attiva la mano/panoramica)').toBe('filledArrow');
    });
  });

  test.describe('Percorso', () => {
    for (const t of ['curved', 'orthogonal', 'bezier', 'straight']) {
      test(`3.3.path-${t} tipo di linea`, async ({ omni }) => {
        const { l } = await connected(omni);
        const d0 = await pathD(omni, l);
        await omni.setField('lineType', t, 'path');
        expect((await omni.obj(l)).lineType).toBe(t);
        const d = await pathD(omni, l);
        if (t === 'orthogonal') expect(d, 'percorso ortogonale con tratti H/V o più punti').not.toBe(d0);
        if (t === 'curved' || t === 'bezier') expect(d).toMatch(/[CQS]/);
      });
    }
    test('3.3.path-radius il Percorso ortogonale ha il campo degli angoli e conserva il raggio', async ({ omni }) => {
      const { l } = await connected(omni);
      const radius = (await omni.obj(l)).radius;
      await omni.setField('lineType', 'orthogonal', 'path');
      await expect(omni.pane('path').locator('input[type="number"][data-k="radius"]')).toHaveValue(String(radius));
      expect((await omni.obj(l)).radius).toBe(radius);
    });
    test('3.3.path-points i pulsanti dei punti non sono più nell\'inspector', async ({ omni }) => {
      await free(omni);
      await omni.openPane('path');
      await expect(omni.pane('path').locator('[data-cmd="removePoint"], [data-cmd="pointCorner"], [data-cmd="straighten"]')).toHaveCount(0);
    });
    test('3.3.path-points-2 aggiungere un punto (doppio clic) e rimuoverlo con Canc', async ({ omni }) => {
      const id = await free(omni);
      const p = await omni.linePoint(id, 0.5);
      await omni.mouse.dblclick(p.x, p.y);
      expect((await omni.obj(id)).points.length).toBe(3);
      await omni.openPane('path');
      const handle = omni.page.locator(`#overlay .handle[data-handle="pt"][data-id="${id}"][data-index="1"]`);
      await handle.click();
      await omni.key('Backspace');
      expect((await omni.obj(id)).points.length).toBe(2);
    });
    test('3.3.path-points-3 "Rimuovi tutti" raddrizza la linea', async ({ omni }) => {
      const id = await free(omni);
      for (const t of [0.3, 0.7]) { const p = await omni.linePoint(id, t); await omni.mouse.dblclick(p.x, p.y); }
      expect((await omni.obj(id)).points.length).toBe(4);
      await omni.openPane('path');
      await omni.page.locator(`#overlay .handle[data-handle="pt"][data-id="${id}"][data-index="1"]`).click();
      await omni.page.evaluate(() => App.straightenLine());
      expect((await omni.obj(id)).points.length).toBe(2);
    });
    test('3.3.path-points-4 curvo: punto "ad angolo"', async ({ omni }) => {
      const id = await free(omni);
      await omni.setField('lineType', 'curved', 'path');
      const p = await omni.linePoint(id, 0.5); await omni.mouse.dblclick(p.x, p.y);
      await omni.page.locator(`#overlay .handle[data-handle="pt"][data-id="${id}"][data-index="1"]`).click();
      await omni.openPane('path');
      await omni.page.evaluate(() => App.setLinePointCorner(true));
      const pt = (await omni.obj(id)).points[1];
      expect(pt.sharp ?? pt.corner ?? pt.type, 'il punto diventa ad angolo').toBeTruthy();
    });
    test('3.3.path-crossings Arco e Interruzione in coda a Percorso', async ({ omni, page }) => {
      const back = (await omni.drawLine({ x: 200, y: 100 }, { x: 200, y: 400 })).id;
      const front = await free(omni);
      const d0 = await pathD(omni, front);
      const pane = await omni.openPane('path');
      await expect(pane.locator('.pane-title')).toHaveText('Percorso');
      await expect(pane.locator('.pane-body > .irow').last().locator('[aria-controls="field-choice-hops"]')).toHaveAccessibleName('Incroci: Nessuno');
      await expect(page.locator('[data-add-property="hops"], [data-pane="hops"]')).toHaveCount(0);
      await omni.setField('hops', 'arc', 'path');
      expect((await omni.obj(front)).hops).toBe('arc');
      const d1 = await pathD(omni, front);
      expect(d1, 'il percorso cambia con il salto ad arco').not.toBe(d0);
      await omni.setField('hops', 'gap', 'path');
      expect((await omni.obj(front)).hops).toBe('gap');
      expect((await omni.obj(front)).from ?? null, 'i salti non creano connessioni').toBeNull();
      void back;
    });
  });

  test.describe('Connessioni', () => {
    test('3.3.conn-1 riepilogo coda/punta con i nomi delle forme', async ({ omni, page }) => {
      const { a, b, l } = await connected(omni);
      await page.evaluate(([a, b]) => {
        App.find(a).name = 'Origine';
        App.find(b).text = 'Destinazione';
        App.changed();
      }, [a.id, b.id]);
      const pane = await omni.openPane('line-connections');
      await expect(pane.locator('.ilabel')).toHaveText(['Coda', 'Punta']);
      await expect(pane.locator('[data-connection-end="from"]')).toHaveText('Origine');
      await expect(pane.locator('[data-connection-end="to"]')).toHaveText('Destinazione');
      await expect(pane.locator('button')).toHaveCount(0);

      const other = await free(omni);
      await page.evaluate(ids => App.select(ids), [l, other]);
      await omni.openPane('line-connections');
      await expect(pane.locator('[data-connection-end]')).toHaveText(['Misto', 'Misto']);
    });
    test('3.3.conn-2 Scollega coda', async ({ omni }) => {
      const { l } = await connected(omni);
      await omni.openPane('line-connections');
      await omni.barRun('line.detachFrom');
      const o = await omni.obj(l);
      expect(o.from ?? null).toBeNull(); expect(o.to).toBeTruthy();
      await expect(omni.heading()).toContainText('libera → collegata');
      await expect(omni.pane('line-connections').locator('[data-connection-end="from"]')).toHaveText('Estremità libera');
      await expect.poll(async () => (await omni.barState('line.detachFrom')).enabled).toBe(false);
    });
    test('3.3.conn-3 Scollega punta: la linea resta dov\'era', async ({ omni, page }) => {
      const { l } = await connected(omni);
      const end0 = await page.evaluate(id => Model.routePoints(App.find(id), App.find).at(-1), l);
      await omni.openPane('line-connections');
      await omni.barRun('line.detachTo');
      const o = await omni.obj(l);
      expect(o.to ?? null).toBeNull();
      expect(o.points.at(-1).x).toBeCloseTo(end0.x, 0); expect(o.points.at(-1).y).toBeCloseTo(end0.y, 0);
    });
    test('3.3.conn-4 linea libera: scollega disabilitati e "Estremità libera"', async ({ omni }) => {
      await free(omni);
      await omni.openPane('line-connections');
      await expect(omni.pane('line-connections')).toContainText('Estremità libera');
      await expect.poll(async () => (await omni.barState('line.detachFrom')).enabled).toBe(false);
    });
  });

  test.describe('Proprietà aggiuntive', () => {
    test('3.3.label-1 sezione Etichetta con Testo (font) dopo "+ Etichetta"', async ({ omni }) => {
      const id = await free(omni);
      await omni.addProperty('label'); await omni.kb.type('ciao'); await omni.key('Escape');
      await omni.clickObj(id);
      const panes = await omni.panes();
      expect(panes).toContain('label'); expect(panes).toContain('text');
    });
    test('3.3.label-2 il font dell\'etichetta si cambia dall\'inspector', async ({ omni }) => {
      const id = await free(omni);
      await omni.addProperty('label'); await omni.kb.type('ciao'); await omni.key('Escape');
      await omni.clickObj(id);
      await omni.setField('font.size', 20, 'text');
      expect((await omni.obj(id)).font.size).toBe(20);
    });
    test('3.3.label-3 «Etichetta» nella barra dei Comandi riapre l\'editor', async ({ omni, page }) => {
      const id = await free(omni);
      await omni.addProperty('label'); await omni.kb.type('a'); await omni.key('Escape');
      await omni.clickObj(id);
      await expect(page.locator('#inspector [data-cmd="editLabel"]')).toHaveCount(0);
      await omni.barCmd('line.editLabel').click();
      await expect(page.locator('#text-editor')).toBeVisible();
      await omni.key('Escape');
    });
    test('3.3.shadow ombra sulla linea', async ({ omni }) => {
      const id = await free(omni);
      await omni.addProperty('shadow');
      expect((await omni.obj(id)).shadow.type).toBe('drop');
    });
    test('3.3.data nome della linea', async ({ omni }) => {
      const id = await free(omni);
      await omni.addProperty('data');
      await omni.setField('name', 'flusso principale', 'data');
      expect((await omni.obj(id)).name).toBe('flusso principale');
    });
    test('3.3.note nota sulla linea', async ({ omni }) => {
      const id = await free(omni);
      await omni.addProperty('note');
      const f = omni.pane('note').locator('[data-k="notes"]');
      await f.fill('da rivedere'); await f.blur();
      expect((await omni.obj(id)).notes).toBe('da rivedere');
    });
  });
});
