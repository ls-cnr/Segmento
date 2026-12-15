// Sezione 28 – Testo v2, fase 4 (docs/ANALISI_TESTO_V2.md §3.1): il Markdown si scrive formattato. L'editor mostra
// titoli, elenchi, stili e formule; scorciatoie ⌘B/⌘I/⌘U/⌘E/⌘⇧X; trasformazioni mentre si scrive; alla conferma il
// sorgente Markdown si ricostruisce (2026-12-15).
import { test, expect } from './support/omni.mjs';

const ed = (page) => page.locator('#text-editor');
async function editMd(page, text, extra = {}) {
  return page.evaluate(async ({ text, extra }) => {
    if (Markdown.hasMath(text)) await MathTeX.load();
    const a = App.makeShape(60, 60, 320, 240, 'shape', { text }); a.textMode = 'markdown'; a.textAlign = 'left'; Object.assign(a, extra);
    App.addObject(a); App.select([a.id]); App.changed();
    App.beginTextEdit(a);
    return a.id;
  }, { text, extra });
}
// the caret at the end of the editor
const toEnd = (page) => page.evaluate(() => { const e = document.querySelector('#text-editor'), r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
const commit = (page) => page.evaluate(() => App.commitTextEdit());
const source = (page, id) => page.evaluate((id) => App.find(id).text, id);

test.describe('28 Editor Markdown', () => {
  test('28.1 il testo si apre formattato e, senza cambiamenti, il sorgente resta identico', async ({ page }) => {
    const src = '# Titolo\nCon **grassetto**, *corsivo*, ++sotto++, ~~via~~ e `codice`.\n\n- uno\n  - due con $x^2$\n1. primo\n2. secondo\n$$\\frac{a}{b}$$\n\\# non titolo e 2\\*3';
    const id = await editMd(page, src);
    await expect(ed(page)).toHaveClass(/md-edit/);
    await expect(ed(page).locator('[data-k="h1"]')).toHaveText('Titolo');
    await expect(ed(page).locator('b')).toHaveText('grassetto');
    await expect(ed(page).locator('i')).toHaveText('corsivo');
    await expect(ed(page).locator('u')).toHaveText('sotto');
    await expect(ed(page).locator('s')).toHaveText('via');
    await expect(ed(page).locator('code')).toHaveText('codice');
    await expect(ed(page).locator('[data-k="li"]')).toHaveCount(2);
    await expect(ed(page).locator('[data-k="li"][data-indent="1"]')).toHaveCount(1);
    await expect(ed(page).locator('[data-k="ol"]')).toHaveCount(2);
    await expect(ed(page).locator('.mde-math')).toHaveCount(2);
    await commit(page);
    expect(await source(page, id)).toBe(src);
  });

  test('28.2 scorciatoie sulla parola selezionata: ⌘B, ⌘I, ⌘U, ⌘E, ⌘⇧X', async ({ page }) => {
    const id = await editMd(page, 'alfa bravo ciao delta eco fox');
    const pick = (w) => page.evaluate((w) => { const t = document.querySelector('#text-editor').querySelector('[data-k]'); const w2 = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); let n; while ((n = w2.nextNode())) { const i = n.nodeValue.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); getSelection().removeAllRanges(); getSelection().addRange(r); return true; } } return false; }, w);
    for (const [k, w] of [['ControlOrMeta+b', 'bravo'], ['ControlOrMeta+i', 'ciao'], ['ControlOrMeta+u', 'delta'], ['ControlOrMeta+e', 'eco'], ['ControlOrMeta+Shift+x', 'fox']]) {
      expect(await pick(w)).toBe(true);
      await page.keyboard.press(k);
    }
    await commit(page);
    expect(await source(page, id)).toBe('alfa **bravo** *ciao* ++delta++ `eco` ~~fox~~');
  });

  test('28.3 mentre si scrive: **x**, *x*, ++x++, ~~x~~ e `x` diventano stili, poi si continua in tondo', async ({ page }) => {
    const id = await editMd(page, 'a');
    await toEnd(page);
    await page.keyboard.type(' **forte** e *piano* e ++sotto++ e ~~via~~ e `k` fine');
    await expect(ed(page).locator('b')).toHaveText('forte');
    await expect(ed(page).locator('i')).toHaveText('piano');
    await expect(ed(page).locator('code')).toHaveText('k');
    await commit(page);
    expect(await source(page, id)).toBe('a **forte** e *piano* e ++sotto++ e ~~via~~ e `k` fine');
  });

  test('28.4 righe: "# " titolo, "- " elenco, "1. " numerato; Invio continua l\'elenco, Invio su una voce vuota lo chiude; Tab rientra', async ({ page }) => {
    const id = await editMd(page, 'x');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('# Titolo');
    await expect(ed(page).locator('[data-k="h1"]')).toHaveText('Titolo');
    await page.keyboard.press('Enter');
    await page.keyboard.type('- uno');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.type('due');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');          // voce vuota: fine dell'elenco
    await expect(ed(page).locator('[data-k="p"]')).toHaveCount(1);
    await page.keyboard.type('1. primo');
    await page.keyboard.press('Enter');
    await page.keyboard.type('secondo');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('fine');
    await commit(page);
    expect(await source(page, id)).toBe('# Titolo\n- uno\n  - due\n1. primo\n2. secondo\nfine');   // la voce vuota diventa il paragrafo in cui si scrive
  });

  test('28.5 formule: $…$ diventa formula; un clic la riapre come sorgente; alla conferma resta $…$', async ({ page }) => {
    const id = await editMd(page, 'area');
    await page.evaluate(() => MathTeX.load());
    await toEnd(page);
    await page.keyboard.type(' $\\pi r^2$ ok');
    await expect(ed(page).locator('.mde-math')).toHaveCount(1);
    await ed(page).locator('.mde-math').click();
    await expect(ed(page).locator('.mde-math')).toHaveCount(0);
    await expect(ed(page)).toContainText('$\\pi r^2$');
    await commit(page);
    expect(await source(page, id)).toBe('area $\\pi r^2$ ok');
    await expect(page.locator(`#paper [data-id="${id}"] .md-text .math`)).toHaveCount(1);
  });

  test('28.6 i segni scritti come lettere restano lettere: 2*3*4, a_b', async ({ omni, page }) => {
    const id = await editMd(page, 'x');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('2*3*4 e a_b');
    await commit(page);
    expect(await source(page, id)).toBe('2\\*3\\*4 e a\\_b');
    expect((await omni.svg(id).locator('.md-text text').allTextContents()).join(' ')).toContain('2*3*4');
  });

  test('28.7 Backspace all\'inizio di un titolo o di una voce lo rende un paragrafo', async ({ page }) => {
    const id = await editMd(page, '# Titolo\n- voce');
    await page.evaluate(() => { const b = document.querySelector('#text-editor [data-k="li"]'); const r = document.createRange(); r.setStart(b.firstChild, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await page.keyboard.press('Backspace');
    await commit(page);
    expect(await source(page, id)).toBe('# Titolo\nvoce');
  });

  test('28.8 Esc conferma e ⌘Z torna al testo di prima', async ({ omni, page }) => {
    const id = await editMd(page, 'prima');
    await toEnd(page);
    await page.keyboard.type(' **dopo**');
    await page.keyboard.press('Escape');
    expect(await source(page, id)).toBe('prima **dopo**');
    await omni.cmd('z');
    expect(await source(page, id)).toBe('prima');
  });

  test('28.9 una formula rimasta testo nell\'editor (riaperta con un clic, incollata, motore non caricato) si salva com\'è: _ e \\ non si toccano', async ({ page }) => {
    const f = '$$\\int_{-\\infty}^{+\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}$$';
    const id = await editMd(page, f);
    await expect(ed(page).locator('.mde-math')).toHaveCount(1);
    await ed(page).locator('.mde-math').click();          // torna sorgente
    await expect(ed(page)).toContainText('\\int_{-\\infty}');
    await commit(page);
    expect(await source(page, id)).toBe(f);
    // lo stesso sorgente come testo semplice di un paragrafo, accanto a segni da proteggere
    const r = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<div class="mde-b" data-k="p"></div>'; d.firstChild.textContent = 'a_b e $x_1 * y$ e 2*3 e costa $5 e $6'; return Markdown.fromHTML(d); });
    expect(r).toBe('a\\_b e $x_1 * y$ e 2\\*3 e costa $5 e $6');
    // Markdown e LaTeX disegnano la stessa formula
    const same = await page.evaluate((f) => { const a = MathTeX.formula(f.slice(2, -2), true); return Markdown.layout(f, { family: 'Helvetica', size: 12, color: '#000' }).lines[0].items[0].F === a; }, f);
    expect(same).toBe(true);
  });
});
