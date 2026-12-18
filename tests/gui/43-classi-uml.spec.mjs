// 3.17 Classi UML: oggetto complesso derivato da Ortogonale. I nodi sono classi UML (classe, classe astratta,
// interfaccia, enumerazione) a compartimenti impilati, grandi quanto il loro contenuto; le linee sono relazioni UML
// (associazione, aggregazione, composizione, generalizzazione, realizzazione, dipendenza) il cui aspetto segue il tipo.
// Il simbolo sta sempre sulla destinazione; una relazione che le due classi non ammettono è segnata in rosso.
import { test, expect, MOD } from './support/omni.mjs';

// il tipo di relazione è un menu con anteprima (select/preview): le scelte stanno nel suo popover
const relOpt = (page, k) => page.locator(`[id="field-choice-uml-rel-kind"] [data-field-choice${k ? `="${k}"` : ''}]`);
async function pickRel(page, k) {
  await page.locator('#inspector [aria-controls="field-choice-uml-rel-kind"]').click();
  await relOpt(page, k).click();
}

const bar = (page) => page.locator('#layout-bar');
// the layout's operations are in the command bar, its parameters in the inspector (fixes after the refactoring)
const ui = (page) => page.locator('#layout-bar, #layout-params');
/** Inserisce un diagramma delle classi nel punto (x, y) con lo strumento Oggetto. Il diagramma nuovo ha due classi
 *  (vedi 3.17.1); per gli altri casi lo si riempie con l'esempio di prova: un'interfaccia IPagabile, Ordine che la
 *  realizza e Cliente associato a Ordine (fresh: true lascia il diagramma come nasce). */
async function place(omni, page, x = 60, y = 120, { fresh = false } = {}) {
  await page.locator('[data-rail-model]').click();
  await page.locator('#chooser-flyout [data-choose-item="uml:class"]').click();
  await omni.clickAt(x, y);
  if (!fresh) await page.evaluate(() => {
    const h = App.selectedDiagram(), layer = h.layer, gid = h.id, ids = new Set(h.objects.map(o => o.id));
    layer.objects = layer.objects.filter(o => !ids.has(o.id));
    const put = (o) => { o.group = gid; layer.objects.push(o); return o; };
    const link = (a, b) => put(App.makeLine(Model.center(a), Model.center(b), a.id, b.id));
    const org = App.canvas().groups.find(g => g.id === gid).layout.origin, x0 = Math.round(org.x / 10) * 10, y0 = Math.round(org.y / 10) * 10;
    const i = put(App.umlClass(x0 + 260, y0, { kind: 'interface', name: 'IPagabile', ops: '+ paga(importo : Double) : Boolean' }));
    const o = put(App.umlClass(x0 + 260, y0 + 140, { name: 'Ordine', attrs: '- numero : Integer\n- totale : Double', ops: '+ calcolaTotale(iva : Float) : Double\n+ conta() : Integer {static}' }));
    const k = put(App.umlClass(x0, y0 + 140, { name: 'Cliente', attrs: '- nome : String\n- codiceFiscale : String', ops: '+ ordina() : Ordine' }));
    k.y = o.y + Math.round((o.h - k.h) / 20) * 10; i.x = o.x + Math.round((o.w - i.w) / 20) * 10;
    link(o, i).umlRel = 'realization'; const ko = link(k, o); ko.umlRel = 'association'; ko.umlEnds = { from: { mult: '1' }, to: { mult: '0..*', role: 'ordini' } };
    App.selection = App.host(gid).objects.map(x => x.id); App.changed();
  });
  return page.evaluate(() => App.selectedDiagram()?.id);
}
const ids = (page) => page.evaluate(() => Object.fromEntries(App.diagramHosts()[0].objects.filter(o => o.uml).map(o => [o.uml.name, o.id])));
const rels = (page) => page.evaluate(() => App.diagramHosts()[0].objects.filter(o => o.type === 'line').map(l => ({ id: l.id, from: App.find(l.from)?.uml?.name, to: App.find(l.to)?.uml?.name, rel: l.umlRel, head: l.head, tail: l.tail, pattern: l.stroke.pattern, invalid: !!l.umlInvalid })));
const enter = (page) => page.evaluate(() => { App.focusGroup = App.diagramHosts()[0].id; App.select([]); App.render(); });
const sel = (page, id) => page.evaluate((id) => { App.focusGroup = App.diagramHosts()[0].id; App.select([id]); App.render(); }, id);
/** Riquadro sullo schermo di un oggetto. */
const screenBox = (page, id) => page.evaluate((id) => { const o = App.find(id), r = document.querySelector('#paper').getBoundingClientRect(), z = App.zoom; return { x: r.left + o.x * z, y: r.top + o.y * z, w: o.w * z, h: o.h * z }; }, id);
/** I testi disegnati di una classe, per compartimento. */
const texts = (page, id) => page.evaluate((id) => [...document.querySelectorAll(`#content [data-id="${id}"] .uml-class text`)].map(t => ({
  part: t.getAttribute('class').replace('uml-', ''), t: t.textContent, bold: t.getAttribute('font-weight') === '700', italic: t.getAttribute('font-style') === 'italic',
  underline: t.getAttribute('text-decoration') === 'underline', anchor: t.getAttribute('text-anchor'), size: +t.getAttribute('font-size') })), id);
const seps = (page, id) => page.locator(`#content [data-id="${id}"] .uml-sep`).count();

test.describe('3.17 Classi UML', () => {
  test('3.17.1 Oggetto ▸ Classi UML inserisce due classi (un attributo e un metodo ciascuna) e un\'associazione; barra Classi UML con ＋ Classe', async ({ omni, page }) => {
    const gid = await place(omni, page, 60, 120, { fresh: true });
    expect(gid).toBeTruthy();
    expect(await page.evaluate(() => App.diagramHosts()[0].layout)).toMatchObject({ type: 'orthogonal', kind: 'class' });
    await expect(page.locator('#inspector .ins-heading')).toContainText('Classi UML');
    const n = await ids(page);
    expect(Object.keys(n).sort()).toEqual(['Classe A', 'Classe B']);
    for (const id of Object.values(n)) {
      const u = await page.evaluate((id) => App.find(id).uml, id);
      expect(u.kind).toBe('class');
      expect(String(u.attrs)).toContain('-id : Integer');
      expect(String(u.ops)).toContain('+ operation() : void');
    }
    const r = await rels(page);
    expect(r).toEqual([expect.objectContaining({ from: 'Classe A', to: 'Classe B', rel: 'association', head: 'none', pattern: 'solid', invalid: false })]);
    await expect(bar(page)).toContainText('Classi UML');
    for (const key of ['grid', 'minDist', 'bendPenalty']) {
      await expect(ui(page).locator(`input[type="range"][data-layout-k="${key}"]`)).toBeVisible();
    }
    await expect(ui(page).locator('[data-layout-op="add-node"]')).toHaveText('Classe');
  });

  test('3.17.2 la classe: tre compartimenti impilati, nome in grassetto al centro, membri a sinistra, {static} sottolineato', async ({ omni, page }) => {
    await place(omni, page);
    const { Ordine } = await ids(page);
    const t = await texts(page, Ordine);
    expect(await seps(page, Ordine)).toBe(2);
    expect(t[0]).toMatchObject({ part: 'name', t: 'Ordine', bold: true, italic: false, anchor: 'middle' });
    expect(t.filter(x => x.part === 'attrs').map(x => x.t)).toEqual(['- numero : Integer', '- totale : Double']);
    expect(t.filter(x => x.part === 'attrs').every(x => x.anchor === 'start' && !x.bold)).toBe(true);
    const ops = t.filter(x => x.part === 'ops');
    expect(ops.map(x => x.t)).toEqual(['+ calcolaTotale(iva : Float) : Double', '+ conta() : Integer']);
    expect(ops.map(x => x.underline)).toEqual([false, true]);
    // le misure stanno sulla griglia di 10 e seguono il contenuto
    const o = await omni.obj(Ordine);
    expect(o.w % 10).toBe(0); expect(o.h % 10).toBe(0);
  });

  test('3.17.3 varianti: interfaccia (tratteggiata, «interface», operazioni in corsivo, senza attributi), astratta (grassetto corsivo), enumerazione (valori, niente operazioni)', async ({ omni, page }) => {
    await place(omni, page);
    const { IPagabile, Ordine, Cliente } = await ids(page);
    let t = await texts(page, IPagabile);
    expect(t[0]).toMatchObject({ part: 'name', t: '«interface»', bold: false });
    expect(t[0].size).toBeLessThan(t[1].size);
    expect(t[1]).toMatchObject({ t: 'IPagabile', bold: true });
    expect(await seps(page, IPagabile)).toBe(1);
    expect(t.filter(x => x.part === 'ops').every(x => x.italic)).toBe(true);
    expect(await page.locator(`#content [data-id="${IPagabile}"] path.hit`).getAttribute('stroke-dasharray')).toBeTruthy();
    // gli attributi dell'interfaccia si possono mostrare
    await page.evaluate((id) => App.setUml(App.find(id), 'showAttrs', true), IPagabile);
    expect(await seps(page, IPagabile)).toBe(2);
    // astratta: «abstract» e nome in grassetto corsivo; {abstract} mette un metodo in corsivo
    await page.evaluate((id) => { const o = App.find(id); App.setUml(o, 'kind', 'abstract'); App.setUml(o, 'ops', '+ calcola() : Double {abstract}\n+ stampa() : void'); }, Ordine);
    t = await texts(page, Ordine);
    expect(t[0].t).toBe('«abstract»');
    expect(t[1]).toMatchObject({ t: 'Ordine', bold: true, italic: true });
    expect(t.filter(x => x.part === 'ops').map(x => [x.t, x.italic])).toEqual([['+ calcola() : Double', true], ['+ stampa() : void', false]]);
    // enumerazione: «enumeration», i valori, e il compartimento delle operazioni solo se ce ne sono
    await page.evaluate((id) => { const o = App.find(id); App.setUml(o, 'kind', 'enum'); App.setUml(o, 'attrs', 'NUOVO\nPAGATO\nSPEDITO'); App.setUml(o, 'ops', ''); }, Cliente);
    t = await texts(page, Cliente);
    expect(t[0].t).toBe('«enumeration»');
    expect(t.filter(x => x.part === 'attrs').map(x => x.t)).toEqual(['NUOVO', 'PAGATO', 'SPEDITO']);
    expect(await seps(page, Cliente)).toBe(1);
  });

  test('3.17.4 la dimensione segue il contenuto: una riga in più allunga, un nome lungo allarga', async ({ omni, page }) => {
    await place(omni, page);
    const { Cliente } = await ids(page);
    const before = await omni.obj(Cliente);
    await page.evaluate((id) => { const o = App.find(id); App.setUml(o, 'attrs', o.uml.attrs + '\n- email : String\n- telefono : String'); }, Cliente);
    const taller = await omni.obj(Cliente);
    expect(taller.h).toBeGreaterThan(before.h); expect(taller.w).toBe(before.w);
    await page.evaluate((id) => App.setUml(App.find(id), 'name', 'ClienteConUnNomeMoltoMoltoLungoDavvero'), Cliente);
    expect((await omni.obj(Cliente)).w).toBeGreaterThan(before.w);
  });

  test('3.17.5 inspector Classe UML: tipo, nome, stereotipo, attributi e operazioni; ogni modifica è un passo di ⌘Z', async ({ omni, page }) => {
    await place(omni, page);
    const { Ordine } = await ids(page);
    await sel(page, Ordine);
    await expect(page.locator('#inspector .ins-heading')).toContainText('Classe UML');
    const pane = page.locator('#inspector [data-pane="umlclass"]');
    await expect(pane).toBeVisible();
    await expect(page.locator('#inspector [data-pane="arrowheads"]')).toBeHidden();
    await pane.locator('[data-uml="name"]').fill('Fattura'); await pane.locator('[data-uml="name"]').press('Enter'); await pane.locator('[data-uml="name"]').blur();
    expect((await omni.obj(Ordine)).uml.name).toBe('Fattura');
    await pane.locator('[data-uml="attrs"]').fill('- numero : Integer\n# data : Date\n\n'); await pane.locator('[data-uml="attrs"]').blur();
    expect((await omni.obj(Ordine)).uml.attrs).toBe('- numero : Integer\n# data : Date');
    await pane.locator('[data-uml="kind"]').selectOption('enum');
    await expect(pane.locator('[data-uml-attrs-label]')).toHaveText('Valori');
    await expect(pane.locator('[data-uml="stereotype"]')).toHaveValue('«enumeration»');
    await pane.locator('[data-uml="kind"]').selectOption('interface');
    await expect(pane.locator('.uml-attrs')).toBeHidden();
    await expect(pane.locator('.uml-show-attrs')).toBeVisible();
    await omni.cmd('z');
    expect((await omni.obj(Ordine)).uml.kind).toBe('enum');
    await omni.cmd('z'); await omni.cmd('z');
    expect((await omni.obj(Ordine)).uml).toMatchObject({ kind: 'class', name: 'Fattura' });
  });

  test('3.17.6 doppio clic su un compartimento lo modifica sul disegno; ⌘Invio conferma, ⌘Z annulla', async ({ omni, page }) => {
    await place(omni, page);
    const { Cliente } = await ids(page);
    await enter(page);
    const b = await screenBox(page, Cliente);
    await page.mouse.dblclick(b.x + 20, b.y + 45);   // gli attributi
    await expect(page.locator('#text-editor')).toBeVisible();
    expect(await page.evaluate(() => App.editField)).toBe('attrs');
    await expect(page.locator('#text-editor')).toHaveText(/codiceFiscale/);
    await page.keyboard.press(`${MOD}+a`);
    await page.keyboard.type('- email : String\n+ id : Long {static}');
    await page.keyboard.press(`${MOD}+Enter`);
    await expect(page.locator('#text-editor')).toBeHidden();
    expect((await omni.obj(Cliente)).uml.attrs).toBe('- email : String\n+ id : Long {static}');
    const t = await texts(page, Cliente);
    expect(t.filter(x => x.part === 'attrs').map(x => x.underline)).toEqual([false, true]);
    // il nome si modifica nel compartimento in alto
    await page.mouse.dblclick(b.x + b.w / 2, b.y + 10);
    expect(await page.evaluate(() => App.editField)).toBe('name');
    await page.keyboard.press(`${MOD}+a`); await page.keyboard.type('Utente'); await page.keyboard.press(`${MOD}+Enter`);
    expect((await omni.obj(Cliente)).uml.name).toBe('Utente');
    await omni.cmd('z');
    expect((await omni.obj(Cliente)).uml.name).toBe('Cliente');
  });

  test('3.17.7 una linea disegnata tra due classi diventa una relazione: verso un\'interfaccia è una realizzazione, altrimenti un\'associazione', async ({ omni, page }) => {
    await place(omni, page);
    const { Cliente, IPagabile, Ordine } = await ids(page);
    await enter(page);
    await omni.drawLine(Cliente, IPagabile);
    await omni.drawLine(Ordine, Cliente);
    const r = await rels(page);
    expect(r.find(x => x.from === 'Cliente' && x.to === 'IPagabile')).toMatchObject({ rel: 'realization', head: 'hollowArrow', pattern: 'dash' });
    expect(r.find(x => x.from === 'Ordine' && x.to === 'Cliente')).toMatchObject({ rel: 'association', head: 'none' });
    // una forma disegnata dentro la cornice dell'oggetto diventa una classe (fuori resterebbe libera, 3.16.8)
    await omni.drawShape(80, 140, 100, 50);
    expect(Object.keys(await ids(page))).toHaveLength(4);
  });

  test('3.17.8 riquadro Relazione UML: sei tipi, aspetto che segue il tipo, tipi non ammessi disattivati con il motivo', async ({ omni, page }) => {
    await place(omni, page);
    const r0 = (await rels(page)).find(x => x.from === 'Cliente');
    await sel(page, r0.id);
    await expect(page.locator('#inspector .ins-heading')).toContainText('Relazione UML');
    const pane = page.locator('#inspector [data-pane="umlrel"]');
    await expect(pane.locator('[aria-controls="field-choice-uml-rel-kind"]')).toHaveClass(/field-preview/); // tipo di relazione: menu con anteprima
    await page.locator('#inspector [aria-controls="field-choice-uml-rel-kind"]').click();   // le scelte si leggono a menu aperto
    for (const [index, name] of ['Associazione', 'Aggregazione', 'Composizione', 'Generalizzazione', 'Realizzazione', 'Dipendenza'].entries()) {
      await expect(relOpt(page).nth(index)).toHaveAccessibleName(new RegExp(name + '$'));
    }
    await expect(relOpt(page, 'association')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#inspector [data-pane="arrowheads"]')).toBeHidden();   // le punte le decide il tipo
    // classe → classe: realizzazione non ammessa (si realizza solo un'interfaccia)
    await expect(relOpt(page, 'realization')).toBeDisabled();
    await expect(relOpt(page, 'realization')).toHaveAttribute('title', /solo un'interfaccia/);
    const look = { composition: ['filledDiamond', 'solid'], aggregation: ['openDiamond', 'solid'], generalization: ['hollowArrow', 'solid'], dependency: ['openArrow', 'dash'], association: ['none', 'solid'] };
    for (const [k, [head, pattern]] of Object.entries(look)) {
      await pickRel(page, k);
      expect((await rels(page)).find(x => x.id === r0.id)).toMatchObject({ rel: k, head, pattern, tail: 'none' });
    }
    // le punte non si cambiano a mano: il tipo le rimette
    await page.evaluate((id) => { App.checkpoint(); App.find(id).head = 'filledCircle'; App.changed(); }, r0.id);
    expect((await rels(page)).find(x => x.id === r0.id).head).toBe('none');
  });

  test('3.17.9 cambiare il tipo di una classe segna in rosso le relazioni non più ammesse; Inverti verso; ereditarietà circolare', async ({ omni, page }) => {
    await place(omni, page);
    const { IPagabile, Ordine } = await ids(page);
    // IPagabile diventa una classe: la realizzazione Ordine → IPagabile non è più ammessa
    await page.evaluate((id) => App.setUml(App.find(id), 'kind', 'class'), IPagabile);
    const real = (await rels(page)).find(x => x.from === 'Ordine');
    expect(real.invalid).toBe(true);
    await sel(page, real.id);
    const pane = page.locator('#inspector [data-pane="umlrel"]');
    await expect(pane.locator('[data-uml-warning]')).toBeVisible();
    await expect(pane.locator('[data-uml-warning]')).toContainText('Si realizza solo un\'interfaccia');
    await expect(page.locator(`#content [data-id="${real.id}"] path`).first()).toHaveAttribute('stroke', '#e5484d');
    // Generalizzazione la sistema
    await pickRel(page, 'generalization');
    expect((await rels(page)).find(x => x.id === real.id)).toMatchObject({ rel: 'generalization', invalid: false });
    await expect(pane.locator('[data-uml-warning]')).toBeHidden();
    // una generalizzazione al contrario chiuderebbe un cerchio: non è ammessa
    await omni.drawLine(IPagabile, Ordine);
    const back = (await rels(page)).find(x => x.from === 'IPagabile' && x.to === 'Ordine');
    await sel(page, back.id);
    await expect(relOpt(page, 'generalization')).toBeDisabled();
    await expect(relOpt(page, 'generalization')).toHaveAttribute('title', /circolare/);
    // Inverti verso scambia sorgente e destinazione
    await omni.barRun('line.reverse');
    expect((await rels(page)).find(x => x.id === back.id)).toMatchObject({ from: 'Ordine', to: 'IPagabile' });
  });

  test('3.17.10 ＋ Classe aggiunge una classe accanto a quella selezionata, associata a lei; Converti in disegno tiene le classi', async ({ omni, page }) => {
    await place(omni, page);
    const { Cliente } = await ids(page);
    await sel(page, Cliente);
    await ui(page).locator('[data-layout-op="add-node"]').click();
    const n = await ids(page);
    expect(n.NuovaClasse).toBeTruthy();
    expect((await rels(page)).find(x => x.to === 'NuovaClasse')).toMatchObject({ from: 'Cliente', rel: 'association' });
    await omni.cmd('z');
    expect((await ids(page)).NuovaClasse).toBeUndefined();
    await page.evaluate(() => App.convertDiagram(App.diagramHosts()[0]));
    expect(await page.evaluate(() => App.diagramHosts().length)).toBe(0);
    expect(await page.locator('#content .uml-class').count()).toBe(3);
  });

  test('3.17.11 estremità facoltative dell\'associazione: molteplicità e ruolo accanto a ciascuna classe, con ⌘Z', async ({ omni, page }) => {
    await place(omni, page);
    const r0 = (await rels(page)).find(x => x.from === 'Cliente');
    const ends = () => page.evaluate((id) => [...document.querySelectorAll(`#content [data-id="${id}"] .uml-end`)].map(t => `${t.dataset.end}.${t.dataset.part}=${t.textContent}`).sort(), r0.id);
    // l'esempio ne ha già: 1 dal lato di Cliente, 0..* e «ordini» dal lato di Ordine
    expect(await ends()).toEqual(['from.mult=1', 'to.mult=0..*', 'to.role=ordini']);
    await sel(page, r0.id);
    const pane = page.locator('#inspector [data-pane="umlrel"]');
    await expect(pane.locator('.uml-ends')).toBeVisible();
    const f = (end, k) => pane.locator(`[data-uml-end="${end}"][data-uml-end-k="${k}"]`);
    await expect(f('from', 'mult')).toHaveValue('1');
    await expect(f('to', 'role')).toHaveValue('ordini');
    expect(await f('from', 'mult').getAttribute('list')).toBe('uml-mults');
    expect(await page.locator('#uml-mults option').evaluateAll(os => os.map(o => o.value))).toEqual(['1', '0..1', '*', '0..*', '1..*']);
    // aggiungere un ruolo, togliere una molteplicità
    await f('from', 'role').fill('cliente'); await f('from', 'role').blur();
    await f('to', 'mult').fill(''); await f('to', 'mult').blur();
    expect(await ends()).toEqual(['from.mult=1', 'from.role=cliente', 'to.role=ordini']);
    expect((await omni.obj(r0.id)).umlEnds).toEqual({ from: { mult: '1', role: 'cliente' }, to: { role: 'ordini' } });
    // svuotate tutte, il campo sparisce dalla linea
    for (const [e, k] of [['from', 'mult'], ['from', 'role'], ['to', 'role']]) { await f(e, k).fill(''); await f(e, k).blur(); }
    expect((await omni.obj(r0.id)).umlEnds).toBeUndefined();
    expect(await ends()).toEqual([]);
    await omni.cmd('z');
    expect(await ends()).toEqual(['to.role=ordini']);   // un passo: torna l'ultimo valore tolto
  });

  test('3.17.12 le estremità seguono il tipo e il verso: solo per associazione, aggregazione e composizione; Inverti verso le lascia alla loro classe', async ({ omni, page }) => {
    await place(omni, page);
    const r0 = (await rels(page)).find(x => x.from === 'Cliente');
    const ends = () => page.evaluate((id) => [...document.querySelectorAll(`#content [data-id="${id}"] .uml-end`)].map(t => `${t.dataset.end}.${t.dataset.part}=${t.textContent}`).sort(), r0.id);
    await sel(page, r0.id);
    const pane = page.locator('#inspector [data-pane="umlrel"]');
    await pickRel(page, 'composition');
    expect(await ends()).toHaveLength(3);
    await expect(pane.locator('.uml-ends')).toBeVisible();
    // una dipendenza non ha estremità: i valori restano ma non si disegnano
    await pickRel(page, 'dependency');
    expect(await ends()).toEqual([]);
    await expect(pane.locator('.uml-ends')).toBeHidden();
    await pickRel(page, 'association');
    expect(await ends()).toHaveLength(3);
    // Inverti verso: 0..* e «ordini» restano accanto a Ordine, che ora è la sorgente
    await omni.barRun('line.reverse');
    expect((await omni.obj(r0.id)).umlEnds).toEqual({ from: { mult: '0..*', role: 'ordini' }, to: { mult: '1' } });
    expect(await ends()).toEqual(['from.mult=0..*', 'from.role=ordini', 'to.mult=1']);
    // molteplicità e ruolo stanno ai due lati della linea, vicino alla classe
    const pos = await page.evaluate((id) => { const l = App.find(id), o = App.find(l.from); const t = [...document.querySelectorAll(`#content [data-id="${id}"] .uml-end[data-end="from"]`)].map(t => +t.getAttribute('y')); return { ys: t, near: [...document.querySelectorAll(`#content [data-id="${id}"] .uml-end[data-end="from"]`)].every(t => Math.abs(+t.getAttribute('x') - o.x) < 10 || Math.abs(+t.getAttribute('x') - (o.x + o.w)) < 10) }; }, r0.id);
    expect(pos.near).toBe(true);
    expect(Math.sign(pos.ys[0] - pos.ys[1])).not.toBe(0);
  });
});
