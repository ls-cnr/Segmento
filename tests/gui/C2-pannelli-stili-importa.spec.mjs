// 59. I pannelli dei comandi dentro la barra dei Comandi (Incolla stile, Copia multipla, Oggetti simili, Oggetti
// collegati, Salva sagoma), la libreria degli stili dell'app e «Importa da…» (Design Tokens, ASE, Coolors, Typespiration).
import { test, expect } from './support/omni.mjs';

const slot = (page) => page.locator('#command-bar #command-slot');
const panel = (page) => page.locator('#style-panel');
const sheet = (page) => page.locator('.style-import-sheet');
const kit = (page) => page.evaluate(() => JSON.parse(JSON.stringify(StyleKit.kit)));
const menu = async (page, action) => { await panel(page).locator('[data-sk-action="menu"]').click(); if (action) await panel(page).locator(`.sk-menu [data-sk-action="${action}"]`).click(); };
/** Il pannello sta fra le icone e i suggerimenti, dentro la barra. */
async function inside(page, id) {
  const p = slot(page).locator(id); await expect(p).toBeVisible();
  const b = async (l) => l.boundingBox();
  const [bar, row, box, hints] = [await b(page.locator('#command-bar')), await b(page.locator('#command-row')), await b(p), await b(page.locator('#command-hints'))];
  expect(box.y).toBeGreaterThanOrEqual(row.y + row.height - 1); expect(box.y + box.height).toBeLessThanOrEqual(hints.y + 1);
  expect(box.x).toBeGreaterThanOrEqual(bar.x); expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5);
}

test.describe('59 Pannelli nella barra dei Comandi, stili dell\'app, Importa da…', () => {
  test('59.1 Incolla stile e Copia multipla si aprono dentro la barra, fra le icone e i suggerimenti', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    await omni.clickObj(a.id); await page.evaluate(() => Commands.run('format.copyStyle'));
    await omni.clickEmpty(); await omni.clickObj(b.id); await page.evaluate(() => Commands.run('format.pasteStyle'));
    await inside(page, '#paste-style-bar');
    await page.locator('#paste-style-bar [data-ps-done]').click();
    await expect(slot(page)).toBeHidden(); await expect(page.locator('#command-bar')).toBeVisible();
    await page.locator('[data-bar-cmd="edit.duplicateGrid"]').click();
    await inside(page, '#grid-copy');
    await expect(page.locator('#grid-copy')).toContainText('1 copia');
    expect(await page.evaluate(() => document.querySelector('#command-row').inert), 'prima si finisce la copia').toBe(true);
    await page.locator('#grid-copy [data-grid-cancel]').click();
    await expect(slot(page)).toBeHidden();
    expect(await page.evaluate(() => document.querySelector('#command-row').inert)).toBe(false);
  });

  test('59.2 Oggetti simili e collegati: dentro la barra, con Annulla (e Esc) che riporta la selezione di partenza', async ({ omni, page }) => {
    const { a, b } = await omni.scene();
    for (const [cmd, ends] of [['edit.similarObjects', 'cancel'], ['edit.connectedObjects', 'cancel'], ['edit.similarObjects', 'Escape'], ['edit.connectedObjects', 'done']]) {
      await omni.clickEmpty(); await omni.clickObj(a.id);
      await page.locator(`[data-bar-cmd="${cmd}"]`).click();
      await inside(page, '#select-bar');
      const more = await omni.selection(); expect(more, cmd).toContain(b.id);
      if (ends === 'Escape') await page.keyboard.press('Escape'); else await page.locator(`#select-bar [data-sel-${ends}]`).click();
      await expect(page.locator('#select-bar')).toBeHidden();
      expect((await omni.selection()).sort(), `${cmd} ${ends}`).toEqual(ends === 'done' ? more.sort() : [a.id]);
    }
  });

  test('59.3 un pannello alla volta', async ({ omni, page }) => {
    const { a } = await omni.scene();
    await omni.clickObj(a.id);
    await omni.barRun('shape.saveAs'); await inside(page, '#save-shape-bar');
    await page.evaluate(() => SelectMore.similar());
    await expect(slot(page).locator('> :not([hidden])')).toHaveCount(1); await expect(page.locator('#select-bar')).toBeVisible();
    await page.evaluate(() => { Commands.run('format.copyStyle'); PasteStyle.run(); });
    await expect(slot(page).locator('> :not([hidden])')).toHaveCount(1); await expect(page.locator('#paste-style-bar')).toBeVisible();
  });

  test('59.4 la riga dei suggerimenti non è tagliata', async ({ omni, page }) => {
    const { a } = await omni.scene(); await omni.clickObj(a.id);
    const r = await page.evaluate(() => { const h = document.querySelector('#command-hints').getBoundingClientRect(); return [...document.querySelectorAll('#command-hints .cb-hint')].map(x => x.getBoundingClientRect()).every(x => x.top >= h.top - 0.5 && x.bottom <= h.bottom + 0.5); });
    expect(r).toBe(true);
  });

  test('59.5 lo stile scelto si salva nel documento .oc; gli altri restano nell\'app, per ogni documento e dopo un riavvio', async ({ omni, page }) => {
    await omni.openPanel('styles');
    await menu(page, 'import'); await sheet(page).locator('[data-si-file]').setInputFiles({ name: 'uno.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ c: { $type: 'color', a: { $value: '#112233' } } })) });
    await expect(sheet(page).locator('.ex-name')).toHaveText('uno'); await sheet(page).locator('[data-si-go]').click();
    await expect(panel(page).locator('[data-sk-title]')).toHaveText('uno');
    await omni.reopen();
    expect((await kit(page)).colors.shared).toEqual(['#112233']); expect((await kit(page)).name).toBe('uno');
    // un altro stile, poi «Salva nei miei stili» dopo una modifica
    await menu(page); await panel(page).locator('[data-sk-pick="inc:mono"]').click();
    await panel(page).locator('[data-sk-color="#000000"]').click(); await panel(page).locator('[data-sk-action="remove-color"]').click();
    await menu(page, 'rename'); const n = panel(page).locator('[data-sk-name]'); await n.fill('Grigi'); await n.press('Enter');
    await menu(page, 'to-library'); await expect(page.locator('#flash')).toContainText('«Grigi» salvato nei miei stili');
    await menu(page); await expect(panel(page).locator('.sk-menu [data-sk-action="to-library"]'), 'già salvato').toBeDisabled();
    expect(await page.evaluate(() => StyleKit.styles().map(k => k.name))).toEqual(['uno', 'Grigi']);
    // più di sei stili restano tutti (prima erano i sei più recenti)
    expect(await page.evaluate(() => { for (let i = 0; i < 9; i++) StyleKit.remember({ ...StyleKit.kit, name: 'S' + i }); return StyleKit.styles().length; })).toBe(11);
    // tolto dalla libreria: il documento non cambia
    await page.evaluate(() => StyleKit.render());
    await panel(page).locator('[data-sk-forget="Grigi"]').click();
    expect(await page.evaluate(() => StyleKit.styles().some(k => k.name === 'Grigi'))).toBe(false);
    expect((await kit(page)).name).toBe('Grigi');
  });

  test('59.6 «Importa da…» sta subito dopo «Carica da file…»; Coolors dal link: solo i colori, un passo di annulla', async ({ omni, page }) => {
    await omni.openPanel('styles');
    await menu(page);
    expect(await panel(page).locator('.sk-menu [data-sk-action]').evaluateAll(l => l.map(b => b.dataset.skAction))).toEqual(['rename', 'to-library', 'save', 'load', 'import', 'reset']);
    const fonts = (await kit(page)).fonts;
    await panel(page).locator('.sk-menu [data-sk-action="import"]').click();
    await expect(sheet(page).locator('[data-si-tab]')).toHaveText([/Design Tokens/, /Adobe ASE/, /Coolors/]); // Typespiration solo nell'app
    await sheet(page).locator('[data-si-tab="coolors"]').click();
    const go = sheet(page).locator('[data-si-go]'), txt = sheet(page).locator('[data-si-text]');
    await expect(go).toBeDisabled();
    await txt.fill('https://coolors.co/palettes/font');
    await expect(sheet(page).locator('.ex-error')).toContainText('apri una palette'); await expect(go).toBeDisabled();
    await txt.fill('https://coolors.co/cdb4db-ffc8dd-ffafcc-bde0fe-a2d2ff');
    await expect(sheet(page).locator('.si-color')).toHaveCount(5); await expect(sheet(page).locator('.ex-meta')).toHaveText('5 colori');
    await expect(sheet(page).locator('[data-si-what]'), 'solo palette: niente «Importa:»').toHaveCount(0);
    await expect(sheet(page).locator('.si-about')).toContainText('Su https://coolors.co si trovano');
    await expect(sheet(page).locator('.si-about a')).toHaveAttribute('href', 'https://coolors.co'); await expect(sheet(page).locator('.si-about a')).toHaveAttribute('target', '_blank');
    expect(await page.evaluate(() => App.doc.styleKit), 'l\'anteprima non tocca il documento').toBeUndefined();
    await go.click(); await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('#flash')).toContainText('Stile «Coolors» importato: 5 colori');
    const k = await kit(page);
    expect(k.colors.shared).toEqual(['#cdb4db', '#ffc8dd', '#ffafcc', '#bde0fe', '#a2d2ff']); expect(k.fonts).toEqual(fonts);
    await page.locator('#modern-undo').click();
    expect(await page.evaluate(() => App.doc.styleKit)).toBeUndefined();
    // un'altra palette con lo stesso nome non sostituisce la prima
    await menu(page, 'import'); await expect(sheet(page).locator('[data-si-tab="coolors"]'), 'si riapre sull\'ultima scheda usata').toHaveClass(/on/);
    await txt.fill('coolors.co/palette/264653-2a9d8f'); await expect(go).toBeEnabled(); await go.click();
    expect((await kit(page)).name).toBe('Coolors 2');
    expect(await page.evaluate(() => StyleKit.styles().map(x => x.name))).toEqual(['Coolors', 'Coolors 2']);
  });

  test('59.7 Design Tokens: formato W3C e Tokens Studio, riferimenti, nomi, font; il resto si segnala', async ({ omni, page }) => {
    const r = await page.evaluate(() => [StyleImport.designTokens({
      brand: { $type: 'color', primary: { $value: '#0a7cff' }, soft: { $value: { colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 1 } }, link: { $value: '{brand.primary}' }, glass: { $value: '#11223380' }, hsl: { $value: { colorSpace: 'hsl', components: [120, 100, 50] } } },
      font: { body: { $type: 'fontFamily', $value: ['Georgia', 'serif'] }, title: { $type: 'typography', $value: { fontFamily: '{font.body}', fontSize: '12px' } } },
      space: { s: { $type: 'dimension', $value: '4px' } } }, 'W3C'),
    StyleImport.designTokens({ $themes: [], global: { red: { value: '#f00', type: 'color' }, ff: { value: 'Helvetica Neue', type: 'fontFamilies' } }, light: { danger: { value: '{red}', type: 'color' }, loop: { value: '{loop}', type: 'color' } } }, 'TS'),
    StyleImport.designTokens({ a: 1 }, 'x')]);
    expect(r[0].colors.map(c => c.hex)).toEqual(['#0a7cff', '#ff8000', '#112233', '#00ff00']);
    expect(r[0].colors[0].name).toBe('brand primary'); expect(r[0].fonts).toEqual(['Georgia']); expect(r[0].other).toBe(true);
    expect(r[1].colors.map(c => c.hex)).toEqual(['#ff0000']); expect(r[1].fonts).toEqual(['Helvetica Neue']); expect(r[1].other).toBe(false);
    expect(r[2]).toBeNull();
    await omni.openPanel('styles'); await menu(page, 'import');
    const file = sheet(page).locator('[data-si-file]');
    await file.setInputFiles({ name: 'vuoto.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await expect(sheet(page).locator('.ex-error')).toContainText('non contiene colori né font');
    // anteprima, nome e scelta di che cosa importare
    await file.setInputFiles({ name: 'marca.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ c: { $type: 'color', blu: { $value: '#0a7cff' } }, f: { $type: 'fontFamily', testo: { $value: 'Font Che Non Esiste' } }, s: { $type: 'dimension', $value: '4px' } })) });
    await expect(sheet(page).locator('.im-filename')).toHaveText('marca.json');
    await expect(sheet(page).locator('.ex-meta')).toHaveText('1 colore, 1 font');
    await expect(sheet(page).locator('.si-font.missing')).toContainText('non installato'); await expect(sheet(page).locator('.im-warnings')).toContainText('spaziature');
    const before = await kit(page);
    await sheet(page).locator('[data-si-what]').selectOption('fonts');
    await expect(sheet(page).locator('.si-color')).toHaveCount(0);
    await sheet(page).locator('[data-si-name]').fill('La marca'); await sheet(page).locator('[data-si-go]').click();
    const k = await kit(page);
    expect(k.name).toBe('La marca'); expect(k.fonts[0]).toBe('Font Che Non Esiste'); expect(k.colors).toEqual(before.colors);
  });

  test('59.8 Adobe Swatch Exchange: RGB, CMYK, grigio e LAB con i nomi; un file rotto non cambia niente', async ({ omni, page }) => {
    const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }, f32 = (n) => { const b = Buffer.alloc(4); b.writeFloatBE(n); return b; };
    const str = (s) => Buffer.concat([u16(s.length + 1), ...[...s].map(c => u16(c.charCodeAt(0))), u16(0)]);
    const block = (type, body) => Buffer.concat([u16(type), u32(body.length), body]);
    const color = (name, model, v) => block(1, Buffer.concat([str(name), Buffer.from(model), ...v.map(f32), u16(2)]));
    const ase = Buffer.concat([Buffer.from('ASEF'), u16(1), u16(0), u32(6), block(0xC001, str('Mare')), color('Blu', 'RGB ', [0, 0.4, 1]), color('Rosso', 'CMYK', [0, 1, 1, 0]), color('Grigio', 'Gray', [0.5]), color('Bianco', 'LAB ', [1, 0, 0]), block(0xC002, Buffer.alloc(0))]);
    await omni.openPanel('styles'); await menu(page, 'import');
    const file = sheet(page).locator('[data-si-file]');
    await file.setInputFiles({ name: 'x.ase', mimeType: 'application/octet-stream', buffer: ase });
    await expect(sheet(page).locator('[data-si-tab="ase"]')).toHaveClass(/on/); // il file decide la scheda
    await expect(sheet(page).locator('.si-color')).toHaveText(['Blu', 'Rosso', 'Grigio', 'LAB'].map((n, i) => (i < 3 ? n : /./)));
    await sheet(page).locator('[data-si-go]').click();
    await expect(page.locator('#flash')).toContainText('Stile «Mare» importato: 4 colori');
    const k = await kit(page);
    expect(k.colors.shared.slice(0, 3)).toEqual(['#0066ff', '#ff0000', '#808080']);
    expect(k.colors.shared[3]).toMatch(/^#f[c-f]f[c-f]f[c-f]$/);
    expect(k.names['#0066ff']).toBe('Blu');
    await menu(page, 'import');
    await file.setInputFiles({ name: 'rotto.ase', mimeType: 'application/octet-stream', buffer: ase.subarray(0, 40) });
    await expect(sheet(page).locator('.ex-error')).toContainText('non è un file .ase leggibile'); await expect(sheet(page).locator('[data-si-go]')).toBeDisabled();
    await page.keyboard.press('Escape'); await expect(sheet(page)).toHaveCount(0);
    expect(await kit(page)).toEqual(k);
  });

  test('59.9 Typespiration: scheda solo nell\'app; nel browser vale il testo della pagina incollato; font non installati segnalati', async ({ omni, page }) => {
    await omni.openPanel('styles'); await menu(page, 'import');
    await sheet(page).locator('[data-si-tab="coolors"]').click();
    const go = sheet(page).locator('[data-si-go]'), txt = sheet(page).locator('[data-si-text]');
    await txt.fill('https://typespiration.com/design/the-getaway/');
    await expect(sheet(page).locator('.ex-error')).toContainText('incollali nella scheda Design Tokens');
    await sheet(page).locator('[data-si-tab="tokens"]').click();
    await txt.fill('Fonts\nSix Caps (Google Fonts)\nMerriweather (Google Fonts)\nColors\n#111111 Click to copy\n#6016AE Click to copy\n#DD7700');
    await expect(sheet(page).locator('.ex-meta')).toHaveText('3 colori, 2 font'); await go.click();
    await expect(page.locator('#flash')).toContainText('3 colori, 2 font');
    let k = await kit(page);
    expect(k.colors.shared).toEqual(['#111111', '#6016ae', '#dd7700']); expect(k.fonts.slice(0, 2)).toEqual(['Six Caps', 'Merriweather']);
    // l'app legge la pagina: solo il riquadro del progetto, non quelli proposti sotto
    // con window.native la pagina si crede l'app: senza il controllo degli aggiornamenti resta fuori dalla rete
    await page.evaluate(() => { Updater.auto = false; window.native = { ...(window.native || {}), fetchStylePage: async (u) => { window.__url = u; return `<title>The Getaway - typespiration.com</title><div class="type-info-fonts"><h3>Fonts</h3><a><span>Six Caps</span> <em>(Google Fonts)</em></a></div><div class="type-info-colors"><li><em>#111111</em></li><li><em>#DD7700</em></li></div><div class="type-info-colors"><em>#abcdef</em></div><script>window.__bad=1</script>`; } }; });
    const r = await page.evaluate(() => StyleImport.fromText('typespiration.com/design/the-getaway'));
    expect(r).toMatchObject({ name: 'The Getaway', fonts: ['Six Caps'] }); expect(r.colors.map(c => c.hex)).toEqual(['#111111', '#dd7700']);
    expect(await page.evaluate(() => [window.__url, window.__bad])).toEqual(['https://typespiration.com/design/the-getaway/', undefined]);
    await expect(page.evaluate(() => StyleImport.fromText('https://example.com/x').catch(e => e.message))).resolves.toContain('non si può importare');
    await menu(page, 'import'); await sheet(page).locator('[data-si-tab="typespiration"]').click();
    await txt.fill('https://typespiration.com/design/the-getaway/');
    await expect(sheet(page).locator('.ex-name')).toHaveText('The Getaway'); await expect(sheet(page).locator('.ex-meta')).toHaveText('2 colori, 1 font');
  });

  test('59.10 l\'alone del riquadro di testo non è tagliato e non tocca il pulsante sopra (Importa da… e Importa)', async ({ omni, page }) => {
    const check = async (root) => {
      const g = await page.evaluate((root) => {
        const q = (s) => document.querySelector(root + ' ' + s), t = q('.im-text'); t.focus();
        const b = t.getBoundingClientRect(), c = q('.ex-left').getBoundingClientRect(), u = q('.im-filerow').getBoundingClientRect(), cs = getComputedStyle(t);
        return { ring: parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset), left: b.left - c.left, right: c.right - b.right, top: b.top - u.bottom };
      }, root);
      expect(g.ring).toBeGreaterThan(0); for (const k of ['left', 'right', 'top']) expect(g[k], k).toBeGreaterThanOrEqual(g.ring);
    };
    await omni.openPanel('styles'); await menu(page, 'import'); await check('.style-import-sheet'); await page.keyboard.press('Escape');
    await page.evaluate(() => Importer.open({ format: 'dot' })); await check('.import-back');
  });

  test('59.11 importare in uno stile nuovo o al posto di colori e font dello stile in uso', async ({ omni, page }) => {
    await omni.openPanel('styles'); await menu(page, 'import'); await sheet(page).locator('[data-si-tab="coolors"]').click();
    const go = sheet(page).locator('[data-si-go]'), txt = sheet(page).locator('[data-si-text]'), into = sheet(page).locator('[data-si-into]'), name = sheet(page).locator('[data-si-name]');
    await txt.fill('https://coolors.co/264653-2a9d8f'); await expect(go).toBeEnabled(); await expect(into).toHaveValue('new');
    await name.fill('Mare'); await go.click();
    const before = await kit(page);
    // si sostituisce: nome, font e sagome restano, la libreria non riceve stili nuovi
    await menu(page, 'import'); await txt.fill('https://coolors.co/ff0000-00ff00-0000ff'); await expect(go).toBeEnabled();
    await expect(into.locator('option[value="replace"]')).toHaveText('Sostituisci in «Mare»');
    await into.selectOption('replace'); await expect(name).toBeHidden(); await expect(sheet(page).locator('.ex-name')).toHaveText('Mare');
    await go.click(); await expect(page.locator('#flash')).toContainText('Stile «Mare» aggiornato: 3 colori');
    const k = await kit(page);
    expect(k.colors.shared).toEqual(['#ff0000', '#00ff00', '#0000ff']); expect([k.name, k.fonts, k.shapes]).toEqual(['Mare', before.fonts, before.shapes]);
    expect(await page.evaluate(() => StyleKit.styles().map(x => x.name))).toEqual(['Mare']);
    await page.locator('#modern-undo').click(); expect((await kit(page)).colors.shared).toEqual(['#264653', '#2a9d8f']);
    // la scelta c'è in ogni scheda; dai Design Tokens si possono sostituire solo i font
    await menu(page, 'import'); await sheet(page).locator('[data-si-tab="ase"]').click(); await expect(into).toBeVisible();
    await sheet(page).locator('[data-si-tab="tokens"]').click();
    await txt.fill('{"c":{"$type":"color","$value":"#123456"},"f":{"$type":"fontFamily","$value":"Georgia"}}'); await expect(go).toBeEnabled();
    await sheet(page).locator('[data-si-what]').selectOption('fonts'); await into.selectOption('replace'); await go.click();
    const f = await kit(page); expect(f.fonts[0]).toBe('Georgia'); expect([f.name, f.colors.shared]).toEqual(['Mare', ['#264653', '#2a9d8f']]);
    // solo font in un sito di palette: niente da importare
    await menu(page, 'import'); await sheet(page).locator('[data-si-tab="coolors"]').click();
    await txt.fill('body { font-family: Georgia; }'); await expect(sheet(page).locator('.ex-error')).toContainText('non ci sono colori'); await expect(go).toBeDisabled();
  });
});
