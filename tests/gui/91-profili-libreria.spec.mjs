// 11. Profili di dominio, fasi 6 e 7 (docs/ANALISI_PROFILO_DOMINIO.md, docs/PROFILO_LINGUAGGIO.md §6.6 e §10):
// la libreria dei profili (i cinque inclusi, quelli dell'utente, i file .ocprofile, l'aggiornamento del profilo di uno
// Script) e le regole scritte in Lua (check:), che girano nel motore delle Computed shape con gli stessi limiti.
import { test, expect } from './support/omni.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const doc = (f) => fs.readFileSync(new URL('../../docs/profili/' + f, import.meta.url), 'utf8');
const scriptGroup = (page) => page.evaluate(() => { const g = (App.canvas().groups || []).find(g => g.layout && g.layout.kind === 'script'); return g ? JSON.parse(JSON.stringify(g)) : null; });
const toast = (page) => page.locator('.app-toast.on');
const services = (page) => page.evaluate(() => Profile.template());

/** Uno Script dal menu Oggetto, poi selezionato intero. */
async function createScript(omni, page) {
  await page.locator('[data-rail-object]').click();
  await page.locator('#object-flyout [data-object-kind="script"]').click();
  await omni.clickAt(300, 200);
  await expect.poll(() => scriptGroup(page).then(g => !!g)).toBe(true);
  return scriptGroup(page);
}
// la libreria dei metamodelli è nella barra dei Comandi dello strumento Oggetto ▸ Metamodello (js/chooser.js)
const chooser = (page) => page.locator('#command-choose');
const options = (page) => chooser(page).locator('select option');
async function metaTool(page) {
  await page.evaluate(() => { App.selection = []; App.render(); });
  await page.locator('[data-rail-object]').click();
  await page.locator('#object-flyout [data-object-kind="script"]').click();
  await expect(chooser(page)).toBeVisible();
}
// le finestre di conferma: l'ambiente dei test le rifiuta tutte; qui si sceglie la risposta
const answer = (page, yes) => page.evaluate((yes) => { window.confirm = () => yes; }, yes);

test.describe('11. Profili di dominio (fasi 6–7)', () => {
  test('11.48 Oggetto ▸ Metamodello: i cinque profili inclusi e «Metamodello vuoto» nella barra dei Comandi; il clic crea lo Script con quel profilo', async ({ omni, page }) => {
    await metaTool(page);
    await expect(options(page)).toHaveText(['Architettura a servizi', 'Statechart', 'Entità-relazione', 'Diagramma di Gantt', 'Goal model', 'Metamodello vuoto']);
    await chooser(page).locator('select').selectOption('er');
    await omni.clickAt(300, 200);
    await expect.poll(() => scriptGroup(page).then(g => g && g.layout.profile.id)).toBe('er');
    const g = await scriptGroup(page);
    expect(g.layout.profile.source).toBe(doc('er.yaml'));
    expect(await page.evaluate((gid) => [...new Set(App.host(gid).objects.filter(o => o.ptype).map(o => o.ptype))].sort(), g.id)).toEqual(['Entity', 'rel']);
    // «Metamodello vuoto»: lo Script con un nodo e una relazione generici, e l'editor del profilo aperto
    await metaTool(page);
    await chooser(page).locator('select').selectOption('__empty');
    await omni.clickAt(700, 500);
    await expect(page.locator('.profile-editor')).toBeVisible();
    expect(await page.evaluate(() => App.canvas().groups.filter(g => g.layout?.kind === 'script').map(g => g.layout.profile.id))).toEqual(['er', 'metamodel']);
  });

  test('11.49 «Salva nella libreria»: un profilo modificato prende il posto di quello incluso con lo stesso id; × lo toglie e torna quello incluso', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const v2 = (await services(page)).replace(/^version: 1$/m, 'version: 2').replace('name: { en: Service architecture, it: Architettura a servizi }', 'name: { en: My services, it: I miei servizi }');
    await page.evaluate(({ gid, src }) => App.setScriptProfile(App.host(gid), src), { gid: g.id, src: v2 });
    await omni.barRun('script.saveToLibrary');
    await expect(toast(page)).toHaveText('«I miei servizi» è nella libreria.');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('segmento.profiles')).length)).toBe(1);
    await metaTool(page);
    await expect(options(page)).toHaveText(['Statechart', 'Entità-relazione', 'Diagramma di Gantt', 'Goal model', 'I miei servizi', 'Metamodello vuoto']);
    await page.evaluate(() => App.setTool('select'));
    await page.evaluate((gid) => App.select(App.host(gid).objects.map(o => o.id)), g.id);
    // un profilo con errori non si salva
    await page.evaluate(({ gid }) => App.setScriptProfile(App.host(gid), 'id: x\nnodes: 3\n'), { gid: g.id });
    await expect.poll(async () => (await omni.barState('script.saveToLibrary')).enabled).toBe(false);
    // «Togli dalla libreria» toglie il profilo dell'utente (con conferma); per quelli inclusi è disattivato
    await metaTool(page);
    await chooser(page).locator('select').selectOption('statechart');
    await expect(chooser(page).locator('[data-choose-act="remove"]')).toBeDisabled();
    await chooser(page).locator('select').selectOption('services');
    await answer(page, true);
    await chooser(page).locator('[data-choose-act="remove"]').click();
    await expect(options(page).first()).toHaveText('Architettura a servizi');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('segmento.profiles')))).toEqual([]);
  });

  test('11.50 una versione più nuova nella libreria: l’inspector lo dice, «Aggiorna» dà il profilo nuovo allo Script (un ⌘Z)', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const v2 = (await services(page)).replace(/^version: 1$/m, 'version: 2').replace(/^nodes:$/m, 'nodes:\n  Cache: { extends: Component, label: { en: Cache, it: Cache } }');
    await page.evaluate((src) => ProfileLib.save(src), v2);
    await page.evaluate(() => window.ModernUI.refresh());
    const up = page.locator('#inspector [data-sp="update"]');
    await expect(up).toBeVisible();
    await expect(up).toContainText('Nella libreria c’è la versione 2 di questo profilo (questo Script ha la 1).');
    await omni.barRun('script.updateProfile');   // «Aggiorna» è nella barra dei Comandi (U3); l'inspector dice solo che c'è
    await expect.poll(() => scriptGroup(page).then(x => x.layout.profile.version)).toBe(2);
    await expect(up).toBeHidden();
    await expect(toast(page)).toContainText('aggiornato alla versione 2');
    expect(await page.evaluate((gid) => App.scriptP(App.host(gid)).concrete.includes('Cache'), g.id)).toBe(true);
    await page.evaluate(() => App.undo());
    await expect.poll(() => scriptGroup(page).then(x => x.layout.profile.version)).toBe(1);
  });

  test('11.51 Inspector ▸ Profilo: un altro profilo della libreria, con conferma; i tipi che non ha si azzerano', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const sel = page.locator('#inspector [data-sp="lib"]');
    await expect(sel).toHaveValue('services');
    expect(await sel.locator('option').allTextContents()).toEqual(['Architettura a servizi', 'Statechart', 'Entità-relazione', 'Diagramma di Gantt', 'Goal model']);
    await answer(page, false);
    await sel.selectOption('statechart');
    await expect(sel).toHaveValue('services');
    expect((await scriptGroup(page)).layout.profile.id).toBe('services');
    await answer(page, true);
    await sel.selectOption('statechart');
    await expect.poll(() => scriptGroup(page).then(x => x.layout.profile.id)).toBe('statechart');
    expect(await page.evaluate((gid) => App.host(gid).objects.filter(o => o.ptype).length, g.id)).toBe(0);
  });

  test('11.52 .ocprofile: «Esporta…» scarica il testo del profilo; «Importa…» lo dà allo Script e alla libreria; un file sbagliato non cambia nulla', async ({ omni, page }, info) => {
    const g = await createScript(omni, page);
    const [dl] = await Promise.all([page.waitForEvent('download'), omni.barRun('script.exportProfile')]);
    expect(dl.suggestedFilename()).toBe('services.ocprofile');
    expect(fs.readFileSync(await dl.path(), 'utf8')).toBe(await services(page));
    // importa il goal model nello Script
    const good = info.outputPath('goal.ocprofile'), bad = info.outputPath('rotto.ocprofile');
    fs.writeFileSync(good, doc('goal-model.yaml')); fs.writeFileSync(bad, 'id: x\nnodes:\n  A: { extends: B }\n');
    let [fc] = await Promise.all([page.waitForEvent('filechooser'), omni.barRun('script.importProfile')]);
    await fc.setFiles(good);
    await expect.poll(() => scriptGroup(page).then(x => x.layout.profile.id)).toBe('goal-model');
    await expect(toast(page)).toHaveText('«Goal model» è nella libreria.');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('segmento.profiles')).length)).toBe(1);
    // un file che non è un profilo valido: il messaggio con la riga, lo Script resta com'era
    [fc] = await Promise.all([page.waitForEvent('filechooser'), omni.barRun('script.importProfile')]);
    await fc.setFiles(bad);
    await expect(toast(page)).toContainText('«rotto.ocprofile» non è un profilo valido (1 errori). Riga 3, colonna');
    expect((await scriptGroup(page)).layout.profile.id).toBe('goal-model');
    // «Importa…» dello strumento Metamodello: solo nella libreria
    const keep = (await scriptGroup(page)).id;
    await metaTool(page);
    fs.writeFileSync(good, doc('statechart.yaml').replace(/^id: statechart$/m, 'id: my-states'));
    [fc] = await Promise.all([page.waitForEvent('filechooser'), chooser(page).locator('[data-choose-act="import"]').click()]);
    await fc.setFiles(good);
    await expect.poll(() => options(page).allTextContents()).toContain('Statechart');
    await expect.poll(() => page.evaluate(() => ProfileLib.list().some(e => e.id === 'my-states'))).toBe(true);
    expect(keep).toBeTruthy();
    expect((await scriptGroup(page)).layout.profile.id).toBe('goal-model');
  });

  const LUA = `
check: |
  -- a service with a single replica is a warning; a database read by more than one service is an error
  function check(graph)
    local out, readers = {}, {}
    for _, n in ipairs(graph.nodes) do
      if n.type == "Service" and (n.attrs.replicas or 1) < 2 then
        out[#out + 1] = { message = "Una sola replica: " .. (n.attrs.name or "?"), id = n.id, severity = "warning" }
      end
    end
    for _, e in ipairs(graph.edges) do
      if e.type == "reads" then readers[e.to] = (readers[e.to] or 0) + 1 end
    end
    for id, k in pairs(readers) do
      if k > 1 then out[#out + 1] = { message = graph.byId[id].attrs.name .. " letto da " .. k .. " servizi", ids = { id } } end
    end
    return out
  end
`;
  test('11.53 regole in Lua (check:): avvisi ed errori con le parti segnate; cambiando i dati si ricalcolano', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const ids = await page.evaluate(async ({ gid, src }) => {
      const h = App.host(gid); await App.setScriptProfile(h, src);
      const svc = h.objects.filter(o => o.ptype === 'Service'), db = App.scriptAddNode(h, 'Database', { x: 600, y: 400 });
      App.checkpoint(); db.pattrs = { ...db.pattrs, name: 'Ordini' };
      for (const s of svc) App.addObject(App.makeLine(Model.center(s), Model.center(db), s.id, db.id), h);
      App.changed(); App.select(h.objects.map(o => o.id)); // di nuovo lo Script intero, con l'elenco dei problemi
      return { svc: svc.map(o => o.id), db: db.id };
    }, { gid: g.id, src: (await services(page)) + LUA });
    const lua = () => page.evaluate((gid) => App.scriptProblems(App.host(gid)).filter(p => p.code === 'lua').map(p => [p.severity, p.message]).sort(), g.id);
    await expect.poll(lua).toEqual([['error', 'Ordini letto da 2 servizi'], ['warning', 'Una sola replica: Servizio 1'], ['warning', 'Una sola replica: Servizio 2']]);
    expect(await page.evaluate((id) => App.find(id)._pmark, ids.db)).toBe('error');
    await expect(page.locator('#inspector [data-sp="problems"]')).toContainText('Ordini letto da 2 servizi');
    // tre repliche al primo servizio: il suo avviso sparisce
    await page.evaluate((id) => App.setPAttr(App.find(id), 'replicas', 3), ids.svc[0]);
    await expect.poll(lua).toEqual([['error', 'Ordini letto da 2 servizi'], ['warning', 'Una sola replica: Servizio 2']]);
  });

  test('11.54 regole in Lua sbagliate: errore con la riga del profilo, ciclo infinito fermato, funzione mancante; il resto continua a funzionare', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const base = await services(page);
    const lineOf = (src, k) => src.split('\n').indexOf('check: |') + 1 + k; // la riga k dopo «check: |»
    const run = async (src) => {
      await page.evaluate(({ gid, src }) => App.setScriptProfile(App.host(gid), src), { gid: g.id, src });
      await expect.poll(() => page.evaluate((gid) => App.scriptProblems(App.host(gid)).filter(p => p.code === 'lua').length, g.id)).toBe(1);
      return page.evaluate((gid) => App.scriptProblems(App.host(gid)).find(p => p.code === 'lua').message, g.id);
    };
    const bad = base + '\ncheck: |\n  function check(graph)\n    local x = nil + 1\n  end\n';
    expect(await run(bad)).toBe(`Regole in Lua: riga ${lineOf(bad, 2)}: attempt to perform arithmetic on a nil value`);
    expect(await run(base + '\ncheck: |\n  function check(graph) while true do end end\n')).toBe('Regole in Lua: Lo script ha superato 200 ms: forse un ciclo che non finisce?');
    expect(await run(base + '\ncheck: |\n  local y = 1\n')).toBe('Regole in Lua: «check» non definisce una funzione check(graph).');
    expect(await run(base + '\ncheck: |\n  function check(graph) return { os.exit() } end\n')).toMatch(/^Regole in Lua: riga \d+: attempt to index a nil value \(global 'os'\)$/);
    // le regole del catalogo valgono sempre
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).filter(p => p.code !== 'lua').length, g.id)).toBe(0);
  });

  test('11.55 i profili inclusi sono i file di docs/profili (js/profile-builtin.js aggiornato) e sono tutti validi', async ({ page }) => {
    expect(() => execFileSync('node', ['scripts/build-profiles.mjs', '--check'], { cwd: new URL('../..', import.meta.url).pathname, stdio: 'pipe' })).not.toThrow();
    const r = await page.evaluate(async () => Promise.all(ProfileLib.list().map(async e => [e.id, (await Profile.check(e.source)).errors.length])));
    expect(r).toEqual([['services', 0], ['statechart', 0], ['er', 0], ['gantt', 0], ['goal-model', 0]]);
  });
});
