// Sezione 31 – Testo: «Comportamento» con cinque voci (la distorsione è la quinta), «Ritaglia» taglia al contorno anche
// sullo schermo, i tipi Semplice · Ricco · Formula e cosa succede al testo quando si cambia tipo, il sorgente del testo
// Ricco durante la modifica, «Etichetta» nella barra dei Comandi (2026-12-15).
import { test, expect } from './support/omni.mjs';

const mode = (page) => page.locator('#inspector .seg[data-seg-k="textMode"]');
async function shape(omni, page, text, extra = {}, box = [120, 120, 200, 90]) {
  const a = await omni.drawShape(...box);
  await page.evaluate(([id, t, x]) => { const o = App.find(id); o.text = t; Object.assign(o, x); App.changed(); }, [a.id, text, extra]);
  await omni.clickObj(a.id);
  return a.id;
}
const obj = (page, id) => page.evaluate((i) => JSON.parse(JSON.stringify(App.find(i))), id);

test.describe('31 Comportamento e tipi del testo', () => {
  test('31.1 «Eccedenza»: cinque voci; «Distorci nella forma» accende la distorsione, un\'altra voce la spegne', async ({ omni, page }) => {
    const id = await shape(omni, page, 'AVA');
    const pane = await omni.openPane('textPosition');
    const menu = pane.locator('[aria-controls="field-choice-textFit"]');
    await expect(menu).toHaveAccessibleName('Eccedenza: Fuori dalla forma');
    await menu.click();
    await expect(pane.locator('[data-field-choice]')).toHaveText(['Fuori dalla forma', 'Ritaglia alla forma', 'Adatta la forma al testo', 'Adatta il testo alla forma', 'Distorci nella forma']);
    await pane.locator('[data-field-choice="envelope"]').click();
    expect((await obj(page, id)).textEnvelope).toBe(true);
    await expect(menu).toHaveText('Distorci nella forma');
    await menu.click();
    await pane.locator('[data-field-choice="size"]').click();
    expect(await obj(page, id)).toMatchObject({ textFit: 'size' });
    expect((await obj(page, id)).textEnvelope).toBeUndefined();
  });

  test('31.2 «Ritaglia alla forma» taglia al contorno anche sullo schermo; «Fuori dalla forma» no', async ({ omni, page }) => {
    const long = 'Un testo molto lungo che non ci sta nella forma piccola e quindi esce sopra e sotto il bordo';
    const a = await shape(omni, page, long, { shape: 'Circle', textFit: 'crop' }, [100, 100, 140, 80]);
    const b = await shape(omni, page, long, { shape: 'Circle', textFit: 'overflow' }, [400, 100, 140, 80]);
    await expect(omni.svg(a).locator('g[clip-path] foreignObject .og-text')).toHaveCount(1);
    await expect(omni.svg(b).locator('g[clip-path]')).toHaveCount(0);
  });

  test('31.3 i tipi si chiamano Semplice · Ricco · Formula', async ({ omni, page }) => {
    await shape(omni, page, 'x');
    await omni.openPane('text');
    expect(await mode(page).locator('button').allTextContents()).toEqual(['Semplice', 'Ricco', 'Formula']);
  });

  test('31.4 Semplice → Ricco: le stesse lettere, lo stile del blocco diventa Markdown; e ritorno identico', async ({ omni, page }) => {
    const text = 'Titolo *importante*\n# non titolo\nprezzo $5';
    const id = await shape(omni, page, text, { font: { family: 'Helvetica', size: 12, color: '#000000', bold: true } });
    await omni.openPane('text');
    await mode(page).locator('button[data-v="markdown"]').click();
    const o = await obj(page, id);
    expect(o.textMode).toBe('markdown'); expect(o.font.bold).toBe(false);
    expect(o.text).toBe('**Titolo \\*importante\\***\n**\\# non titolo**\n**prezzo \\$5**');
    // nel disegno: le lettere come erano, in grassetto, senza titoli né formule
    await expect(omni.svg(id).locator('.md-text .math')).toHaveCount(0);
    expect((await omni.svg(id).locator('.md-text text').allTextContents()).join(' ')).toContain('*importante*');
    await mode(page).locator('button[data-v="simple"]').click();
    const back = await obj(page, id);
    expect(back.text).toBe(text); expect(back.font.bold).toBe(true); expect(back.textMode).toBeUndefined();
  });

  test('31.5 Ricco → Semplice legge il testo (elenchi con • e numeri); Ricco ↔ Formula per una sola formula', async ({ omni, page }) => {
    const a = await shape(omni, page, '# Titolo\n- uno\n- **due**\n1. a\n1. b\nvale $x^2$', { textMode: 'markdown' });
    await omni.openPane('text');
    await mode(page).locator('button[data-v="simple"]').click();
    expect((await obj(page, a)).text).toBe('Titolo\n• uno\n• due\n1. a\n2. b\nvale $x^2$');
    const b = await shape(omni, page, '$$\\frac{a}{b}$$', { textMode: 'markdown' }, [420, 120, 200, 90]);
    await omni.openPane('text');
    await mode(page).locator('button[data-v="latex"]').click();
    expect(await obj(page, b)).toMatchObject({ textMode: 'latex', text: '\\frac{a}{b}' });
    await mode(page).locator('button[data-v="markdown"]').click();
    expect(await obj(page, b)).toMatchObject({ textMode: 'markdown', text: '$$\\frac{a}{b}$$' });
    // Semplice ↔ Formula: il testo non cambia; ⌘Z annulla il cambio con il testo
    await mode(page).locator('button[data-v="simple"]').click();
    await omni.cmd('z');
    expect(await obj(page, b)).toMatchObject({ textMode: 'markdown', text: '$$\\frac{a}{b}$$' });
  });

  test('31.6 Ricco: durante la modifica ⇧⌘M (o il pulsante) mostra il sorgente Markdown; si salva da lì', async ({ omni, page }) => {
    const id = await shape(omni, page, '# Titolo\n- **uno**', { textMode: 'markdown' });
    await page.evaluate((i) => App.beginTextEdit(App.find(i)), id);
    const ed = page.locator('#text-editor'), btn = page.locator('#md-source-toggle');
    await expect(btn).toHaveText('Sorgente Markdown');
    await omni.kb.press('Meta+Shift+m');
    await expect(ed).toHaveClass(/md-source/);
    await expect(ed).toHaveText('# Titolo\n- **uno**', { useInnerText: true });
    await expect(btn).toHaveText('Testo formattato');
    await omni.kb.press('End'); await omni.kb.type('\n- ~~due~~');
    await btn.dispatchEvent('pointerdown');           // di nuovo formattato
    await expect(ed).toHaveClass(/md-edit/);
    await expect(ed.locator('s, strike, del')).toHaveText('due');
    await omni.kb.press('Meta+Shift+m');             // e si conferma dal sorgente
    await page.evaluate(() => App.commitTextEdit());
    expect((await obj(page, id)).text).toBe('# Titolo\n- **uno**\n- ~~due~~');
    await expect(btn).toBeHidden();
  });

  test('31.7 «Etichetta» è il primo comando della linea nella barra: Aggiungi, poi Modifica', async ({ omni, page }) => {
    const { link } = await omni.scene();
    await omni.clickObj(link.id);
    const tile = omni.barCmd('line.editLabel');
    await expect(tile).toHaveAttribute('title', /Aggiungi etichetta/);
    expect(await page.evaluate(() => { CommandBar.render(); return CommandBar.state.shown[0]; })).toBe('line.editLabel');
    await tile.click();
    await expect(page.locator('#text-editor')).toBeVisible();
    await omni.kb.type('a'); await omni.key('Escape');
    await omni.clickObj(link.id);
    await expect(omni.barCmd('line.editLabel')).toHaveAttribute('title', /Modifica etichetta/);
  });
});
