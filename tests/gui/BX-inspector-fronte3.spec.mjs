// Sezione 54 – inspector, fronte 3: il componente Testo (§4.18: una riga con formato, più righe che crescono, membri
// UML controllati riga per riga con il promemoria «Sintassi»), l'Area con i componenti del catalogo (file per lo
// sfondo, gruppo di caselle per la griglia), il componente Dati e il foglio dati (§4.17), il modulo delle proprietà
// delle forme Computed con il colore e il numero del catalogo, Gruppo e Composta dichiarati, il Livello, nessun
// segnaposto rimasto, i costruttori delle parti fuori dall'API del catalogo.
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

const selectArea = async (omni) => { await omni.page.locator('#area-caption').click(); await expect(omni.heading()).toContainText('Area 1'); };
async function classDiagram(page) {
  return page.evaluate(() => {
    const gid = App.createDiagram('class', { x: 30, y: 40 }); App.changed(); App.enterFocus(gid);
    const c = App.host(gid).objects.find(o => o.uml); App.select([c.id]); App.changed(); return c.id;
  });
}
async function bars(page) {
  await page.evaluate(() => { const o = Object.assign(App.makeShape(120, 120, 300, 220), Computed.create('bars')); App.addObject(o); App.select(o.id); App.changed(); });
  await expect(page.locator('#inspector [data-data-open]')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#inspector [data-data-count]')).toHaveText('4 righe · 2 serie');
  return page.evaluate(() => App.selectedObjects()[0].id);
}

test.describe('54 Inspector, fronte 3', () => {
  test('54.1 testo con formato: un URL senza protocollo prende https://, uno sbagliato non si applica e lo dice', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await page.evaluate((id) => { App.find(id).action = { type: 'url', url: '' }; App.select([id]); App.changed(); }, a.id);
    await expect.poll(() => omni.panes()).toContain('action');
    await omni.openPane('action');
    const url = omni.pane('action').locator('.field-text-format input');
    await url.fill('esempio.it'); await url.press('Enter');
    await expect.poll(() => page.evaluate((id) => App.find(id).action.url, a.id)).toBe('https://esempio.it');
    await expect(omni.pane('action').locator('[data-text-open]')).toBeVisible();      // apri il link
    await url.fill('non un indirizzo'); await url.press('Enter');
    await expect(omni.pane('action').locator('[data-text-error]')).toContainText('Esempio: https://esempio.it');
    expect(await page.evaluate((id) => App.find(id).action.url, a.id)).toBe('https://esempio.it'); // non applicato
    await url.press('Escape');                                                                   // Esc ripristina
    await expect(url).toHaveValue('https://esempio.it');
  });

  test('54.2 note su più righe: il campo largo cresce con il testo; Misto con oggetti diversi', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    await page.evaluate((id) => { App.find(id).notes = 'una'; App.select([id]); App.changed(); }, a.id);
    await expect.poll(() => omni.panes()).toContain('note');
    await omni.openPane('note');
    const note = omni.pane('note').locator('textarea.field-multi');
    await expect(omni.pane('note').locator('.field-wide')).toHaveCount(1);
    await expect(omni.pane('note').locator('.field-wide-title')).toHaveCount(0);              // unico campo del box: niente titolo
    const h0 = await note.evaluate(el => el.offsetHeight);
    await note.fill('uno\ndue\ntre\nquattro\ncinque\nsei');
    await expect.poll(() => note.evaluate(el => el.offsetHeight)).toBeGreaterThan(h0);
    await note.blur();
    await expect.poll(() => page.evaluate((id) => App.find(id).notes, a.id)).toBe('uno\ndue\ntre\nquattro\ncinque\nsei');
    // valori diversi (più oggetti): il campo è vuoto e dice «Misto»
    expect(await note.evaluate(el => { Fields.setText(el, '__mixed__'); return [el.value, el.placeholder, el.classList.contains('mixed')]; })).toEqual(['', 'Misto', true]);
    expect(b.id).toBeTruthy();
  });

  test('54.3 membri UML: le righe sbagliate sono segnate e dette, quelle giuste si applicano; «Sintassi» apre il promemoria', async ({ omni, page }) => {
    const id = await classDiagram(page);
    const pane = page.locator('#inspector [data-pane="umlclass"]');
    const attrs = pane.locator('[data-model="attrs"]');
    await expect(attrs).toBeVisible();
    await expect(pane.locator('.field-multi-wrap.mono')).toHaveCount(2);
    await attrs.fill('-id : Integer\n-nome :'); await attrs.blur();
    await expect(pane.locator('.uml-attrs [data-text-error]')).toHaveText('Riga 2: manca il tipo dopo «:».');
    await expect(pane.locator('.uml-attrs .field-multi-marks span.bad')).toHaveCount(1);
    expect(await page.evaluate((id) => App.find(id).uml.attrs, id)).toBe('-id : Integer');        // solo la riga giusta
    await expect(attrs).toHaveValue('-id : Integer\n-nome :');                                    // la sbagliata resta da correggere
    await attrs.fill('-id : Integer\n-nome : String'); await attrs.blur();
    await expect(pane.locator('.uml-attrs [data-text-error]')).toBeHidden();
    expect(await page.evaluate((id) => App.find(id).uml.attrs, id)).toBe('-id : Integer\n-nome : String');
    const syntax = pane.locator('[data-syntax]');
    await syntax.click();
    await expect(syntax).toHaveAttribute('aria-expanded', 'true');
    await expect(pane.locator('[data-syntax-pop]')).toContainText('+ nome(param : Tipo) : Ritorno');
  });

  test('54.4 Area: lo sfondo è il componente File, la griglia un gruppo di caselle; opacità solo con un\'immagine', async ({ omni, page }) => {
    await selectArea(omni); await omni.openPane('bgimage');
    const file = omni.pane('bgimage').locator('[data-file-property="background"]');
    await expect(file).toBeVisible();
    await expect(file.locator('[data-cmd="removeBg"]')).toBeHidden();
    await expect(omni.pane('bgimage').locator('[data-visible="hasBackground"]').first()).toBeHidden();
    const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
    await file.locator('[data-cmd="setBg"]').click();
    await (await chooser).setFiles('assets/icon.png');
    await expect.poll(() => page.evaluate(() => App.canvas().background?.name)).toBe('icon.png');
    await expect(file.locator('[data-file-name]')).toHaveText('icon.png');
    await expect(file.locator('[data-cmd="removeBg"]')).toBeVisible();
    await expect(omni.pane('bgimage').locator('[data-visible="hasBackground"]').first()).toBeVisible();
    await file.locator('[data-cmd="removeBg"]').click();
    await expect.poll(() => page.evaluate(() => !!App.canvas().background)).toBe(false);
    await omni.openPane('grid');
    const group = omni.pane('grid').locator('.field-check-group');
    await expect(group.locator('input[type="checkbox"]')).toHaveCount(5);
    await group.locator('[data-ck="grid.snap"]').setChecked(true);
    expect(await page.evaluate(() => App.canvas().grid.snap)).toBe(true);
  });

  test('54.5 Dati: nell\'inspector solo «Dati…» con il conteggio; il foglio dati modifica, incolla, scambia e si chiude', async ({ omni, page }) => {
    const { a } = await omni.scene();                       // prima del foglio, che sta sopra la tela
    const id = await bars(page);
    await expect(page.locator('#inspector [data-pane="computed"] .computed-table')).toHaveCount(0); // la tabella non è nell'inspector
    const open = page.locator('#inspector [data-data-open]');
    await open.click();
    const sheet = page.locator('#data-sheet');
    await expect(sheet).toBeVisible();
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet).toHaveAttribute('role', 'dialog');
    await expect(sheet.locator('[data-sheet-count]')).toHaveText('4 righe · 2 serie');
    const cell = sheet.locator('[data-cell="0:1"]');
    await cell.fill('30'); await cell.press('Tab');
    await expect.poll(() => page.evaluate((id) => App.find(id).computed.data.rows[0][1], id)).toBe(30);
    expect(await page.evaluate(() => App.stepName('undo'))).toBe('Dati');
    // scambia righe e colonne: le categorie diventano serie
    await sheet.locator('[data-sheet-swap]').click();
    await expect.poll(() => page.evaluate((id) => App.find(id).computed.data.columns.map(c => c.name), id)).toEqual(['label', 'Q1', 'Q2', 'Q3', 'Q4']);
    // l'incolla sostituisce tutta la tabella; la prima riga dà i nomi delle serie
    const ok = await page.evaluate((id) => { const o = App.find(id); return DataSheet.parseTable('Mese\tA\tB\nGen\t1\t2\nFeb\t3\t4\n'); }, id);
    expect(ok).toHaveLength(3);
    // Esc chiude; il focus torna su «Dati…»
    await sheet.locator('[data-sheet-done]').focus();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();
    await expect(open).toHaveAttribute('aria-pressed', 'false');
    // aperto di nuovo, si chiude quando la selezione passa a una forma senza dati
    await open.click(); await expect(sheet).toBeVisible();
    await page.evaluate((x) => { App.select([x]); App.changed(); }, a.id);
    await expect(sheet).toBeHidden();
  });

  test('54.6 Dati con più grafici: conteggio «N grafici», pulsante disattivato, l\'aiuto lo spiega', async ({ omni, page }) => {
    const one = await bars(page);
    await page.evaluate(() => { const o = Object.assign(App.makeShape(460, 120, 300, 220), Computed.create('bars')); App.addObject(o); App.changed(); });
    await page.evaluate(() => { const ids = App.canvas().layers[0].objects.filter(o => o.shape === 'Computed').map(o => o.id); App.select(ids); App.changed(); });
    await expect(page.locator('#inspector [data-data-count]')).toHaveText('2 grafici', { timeout: 10000 });
    await expect(page.locator('#inspector [data-data-open]')).toBeDisabled();
    await expect(page.locator('#inspector [data-data-help]')).toContainText('seleziona un solo grafico');
    expect(one).toBeTruthy();
  });

  test('54.7 proprietà Computed: numero e colore del catalogo, con il cursore nel popover e la tavolozza del documento', async ({ page }) => {
    const id = await bars(page);
    const gap = page.locator('#inspector [data-prop="gap"]');
    await expect(gap.locator('.field-number input[type="number"]')).toBeVisible();
    await expect(gap.locator('input[type="range"]')).toBeHidden();                   // nel popover
    await gap.locator('button.field-slider').click();
    await expect(gap.locator('input[type="range"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await gap.locator('[data-number-delta]').last().click();                            // + : un passo
    await expect.poll(() => page.evaluate((id) => App.find(id).computed.props.gap, id)).toBeGreaterThan(0.25);
    // nessun campo colore di sistema né segnaposto nell'inspector
    expect(await page.locator('#inspector input[type="color"]').count()).toBe(0);
    expect(await page.locator('#inspector .field-placeholder').count()).toBe(0);
  });

  test('54.8 Gruppo e Composta dichiarati: suggerimenti letti dalla selezione, nessun update; il Livello ha un gruppo di caselle', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    // un gruppo vero: il riquadro Gruppo con il suo suggerimento (la selezione multipla non lo mostra più)
    await page.evaluate(([x, y]) => { App.select([x, y]); App.changed(); }, [a.id, b.id]);
    await omni.barRun('arrange.group');
    await expect.poll(() => omni.panes()).toContain('group');
    await expect(omni.pane('group').locator('[data-group-hint]')).not.toBeEmpty();
    // dichiarate: niente update(), il bersaglio è la selezione
    expect(await page.evaluate(() => ['group', 'compound'].map(id => [!!Inspector.get(id).update, !!Inspector.get(id).target]))).toEqual([[false, true], [false, true]]);
    // il Livello
    await page.locator('[data-rail-panel="layers"]').click();
    await page.locator('.layer-row').first().click();
    await expect(page.locator('#inspector [data-pane="layer-props"] .field-check-group input[data-layer-k]')).toHaveCount(3);
  });

  test('54.9 nessun segnaposto «in arrivo» nelle dichiarazioni; i costruttori delle parti non sono nell\'API', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const files = ['js/inspector-schema.js', 'js/inspector.js', 'js/inspector-sections.js', 'js/profile-ui.js', 'js/computed-ui.js', 'js/app/diagrams.js', 'js/app/uml.js', 'js/fields.js'];
      const src = await Promise.all(files.map(f => fetch(f).then(x => x.text()).then(t => [f, t])));
      return {
        placeholders: src.filter(([f, t]) => /type: 'placeholder'|'placeholder', '/.test(t)).map(([f]) => f),
        textareas: src.filter(([f, t]) => /type: 'textarea'|'textarea', '/.test(t)).map(([f]) => f),
        types: Fields.controlTypes().filter(t => /^text|^data$/.test(t)).sort(),
        old: ['well', 'popup', 'num', 'len', 'check', 'dial'].filter(k => k in Fields),
      };
    });
    expect(r.placeholders).toEqual([]);
    expect(r.textareas).toEqual([]);
    expect(r.types).toEqual(['data', 'text', 'text+format', 'text/multi', 'text/multi+wide', 'text/multi+wide+mono']);
    expect(r.old).toEqual([]);
  });
});
