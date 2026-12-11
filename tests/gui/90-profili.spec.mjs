// 11. Profili di dominio, fasi 0–5 (docs/PROFILO_LINGUAGGIO.md, docs/ANALISI_PROFILO_DOMINIO.md): il profilo YAML di un
// oggetto complesso Script si legge e si valida con riga e colonna di ogni errore; lo Script si crea dal menu Oggetto
// con il profilo di partenza (architettura a servizi), eredita il layout che il profilo estende, mostra nell'inspector
// lo stato del profilo; il file .oc diventa 1.1 e uno Script illeggibile si ripara.
import { test, expect, MOD } from './support/omni.mjs';
import fs from 'node:fs';

const ER = fs.readFileSync(new URL('../../docs/profili/er.yaml', import.meta.url), 'utf8');
const GOALS = fs.readFileSync(new URL('./fixtures/goal-tree.yaml', import.meta.url), 'utf8'); // il goal model gerarchico (giunzioni)
const GOAL_GRAPH = fs.readFileSync(new URL('../../docs/profili/goal-model.yaml', import.meta.url), 'utf8');
const STATES = fs.readFileSync(new URL('../../docs/profili/statechart.yaml', import.meta.url), 'utf8');
const GANTT = fs.readFileSync(new URL('../../docs/profili/gantt.yaml', import.meta.url), 'utf8');

const check = (page, src) => page.evaluate(async (src) => {
  const r = await Profile.check(src);
  return { ok: r.ok, errors: r.errors.map(e => `${e.line}:${e.col} ${e.message}`), warnings: r.warnings.map(e => `${e.line}:${e.col} ${e.message}`) };
}, src);
const scriptGroup = (page) => page.evaluate(() => { const g = (App.canvas().groups || []).find(g => g.layout && g.layout.kind === 'script'); return g ? JSON.parse(JSON.stringify(g)) : null; });
/** Crea uno Script dal menu Oggetto con un clic nel disegno. */
async function createScript(omni, page) {
  await page.locator('[data-rail-object]').click();
  await page.locator('#object-flyout [data-object-kind="script"]').click();
  await omni.clickAt(300, 200);
  await expect.poll(() => scriptGroup(page).then(g => !!g)).toBe(true);
  return scriptGroup(page);
}

test.describe('11. Profili di dominio (fasi 0–5)', () => {
  test('11.1 il profilo di partenza è valido: tipi concreti, attributi ereditati, estremi astratti espansi, layout e temi letti', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const res = await Profile.check(Profile.template()), P = res.profile;
      return { ok: res.ok, errors: res.errors.length, warnings: res.warnings.length, id: P.id, version: P.version, name: Profile.text(P.name), base: P.base,
        concrete: P.concrete, service: Object.keys(P.nodes.Service.attributes), ancestors: P.nodes.Database.ancestors, text: P.nodes.Queue.text,
        calls: P.edges.calls.to, reads: [P.edges.reads.role, P.edges.reads.ports], rules: P.rules.length, layout: P.layout, themes: Object.keys(P.themes) };
    });
    expect(r).toEqual({ ok: true, errors: 0, warnings: 0, id: 'services', version: 1, name: 'Architettura a servizi', base: 'hierarchical',
      concrete: ['Service', 'Database', 'Queue'], service: ['name', 'criticality', 'replicas'], ancestors: ['Component'], text: '{name}',
      calls: ['Service', 'Queue'], reads: ['cross-link', { from: 'out', to: 'storage' }], rules: 3, layout: { direction: 'TB', rankSep: 70 }, themes: ['default', 'print-bw'] });
  });

  test('11.2 gli errori di significato hanno riga, colonna e il nome più simile', async ({ page }) => {
    const r = await check(page, [
      'id: x',
      'nodes:',
      '  Service: { ports: [in, out], atributes: { name: text } }',
      '  Db: { extends: Servise }',
      '  A: { extends: B }',
      '  B: { extends: A }',
      'edges:',
      '  reads:',
      '    from: [Servise]',
      '    to: [Db]',
      '    role: crosslink',
      '    label: "{proto"',
      'rules:',
      '  - { edge: reads, max_per_source: -1 }',
      '  - { node: Service, max_per_source: 2, max_count: 1 }',
      'layout:',
      '  direction: XX',
      '  grid: 10',
      'themes:',
      '  default:',
      '    nodes:',
      '      Service: { fill: rosso, shape: Cilinder }',
    ].join('\n'));
    expect(r.ok).toBe(false);
    expect(r.errors).toEqual([
      '3:32 «atributes»: chiave sconosciuta. Forse «attributes»?',
      '4:18 «Servise»: tipo di nodo inesistente. Forse «Service»?',
      '5:17 «A»: «extends» gira in tondo.',
      '9:12 «Servise»: tipo di nodo inesistente. Forse «Service»?',
      '11:11 «role» deve essere uno di: tree, cross-link, ignore. Forse «cross-link»?',
      '12:12 Modello di testo con una graffa non chiusa o un nome sbagliato: scrivi {name} o {?name: …}; {{ e }} per le graffe.',
      '14:36 «max_per_source» dovrebbe essere un numero da 0 in su.',
      '15:22 «max_per_source» non è un vincolo per una regola su «node».',
      '17:14 «direction» deve essere uno di: TB, BT, LR, RL.',
      '18:3 «grid» è un parametro di orthogonal, non del layout che questo profilo estende.',
      '22:24 «rosso» non è un colore: usa #rgb, #rrggbb, fill, stroke, text o series.N.',
      '22:38 «shape» deve essere uno di: Rectangle, Circle, Diamond, Triangle, RightTriangle, Pentagon, Hexagon, Octagon, Parallelogram, Trapezoid, Cross, Star, Arrow, DoubleArrow, Cylinder, Document, Cloud, Note, Callout, Custom, compartments, computed. Forse «Cylinder»?',
    ]);
  });

  test('11.3 sintassi YAML: errori con la riga, chiavi doppie, «no» resta testo, ancore e testi su più righe; check (Lua) è un testo', async ({ page }) => {
    expect((await check(page, 'nodes:\n  A: { ports: [in\n  B: 1\n')).errors[0]).toMatch(/^3:3 Sintassi YAML: /);
    expect((await check(page, 'id: a\nid: b\nnodes: { A: }\n')).errors).toEqual(['2:1 Questa chiave compare due volte nella stessa mappa.']);
    // YAML 1.2: «no» è un valore di un enum, non falso; un'ancora si riusa; «check» (Lua) è accettato (le sue righe partono dalla 8)
    const r = await check(page, [
      'id: a',
      'nodes:',
      '  A: { attributes: { answer: { type: enum, values: [yes, no], default: no } } }',
      'edges:',
      '  e1: &link { from: A, to: A }',
      '  e2: *link',
      'check: |',
      '  function check(g) return {} end',
    ].join('\n'));
    expect(r).toEqual({ ok: true, errors: [], warnings: [] });
    expect(await page.evaluate(async () => { const P = (await Profile.check('id: a\nnodes: { A: {} }\ncheck: |\n  function check(g) return {} end\n')).profile; return [P.check, P.checkLine]; })).toEqual(['function check(g) return {} end\n', 4]);
    expect((await check(page, 'id: a\nnodes: { A: {} }\ncheck: 3\n')).errors[0]).toMatch(/^3:8 «check»/);
    const p = await page.evaluate(async () => { const P = (await Profile.check('id: a\nnodes:\n  A: { attributes: { answer: { type: enum, values: [yes, no], default: no } } }\n')).profile; return P.nodes.A.attributes.answer; });
    expect(p).toEqual({ type: 'enum', values: ['yes', 'no'], default: 'no' });
  });

  test('11.4 regole, liste, modelli e temi: i vincoli si verificano sul tipo giusto', async ({ page }) => {
    const r = await check(page, [
      'id: er',
      'extends: orthogonal',
      'nodes:',
      '  Entity:',
      '    text: "{name}{?kind: ({kind})}"',
      '    attributes:',
      '      name: { type: text, required: true }',
      '      kind: { type: enum, values: [strong, weak], default: strong }',
      '      columns: { type: list, of: { name: text, pk: boolean } }',
      'edges:',
      '  rel:',
      '    from: Entity',
      '    to: Entity',
      '    label: "{verb}"',
      '    attributes: { verb: text }',
      '    ends: { to: { cardinality: [one, many] } }',
      'rules:',
      '  - { node: Entity, unique: name }',
      '  - { node: Entity, list: columns, min: 1, where: { pk: true }, severity: warning, message: { it: "{name} senza chiave" } }',
      '  - { edge: rel, unique: true, message: "{from.name} → {to.name}" }',
      '  - { node: Entity, list: name, min: 1 }',
      '  - { edge: rel, same_attribute: verb }',
      'themes:',
      '  default:',
      '    nodes: { Entity: { shape: Rectangle, when: [ { if: { kind: weak }, pattern: dash }, { if: { kind: medium } } ] } }',
    ].join('\n'));
    expect(r.errors).toEqual([
      '21:27 «name» non è un attributo di tipo list.',
      '22:5 Manca «per».',
      '25:103 Questo valore non va bene per l\'attributo «kind».',
    ]);
  });

  test('11.5 il menu Oggetto crea uno Script con il profilo di partenza; l\'inspector mostra profilo e stato', async ({ omni, page }) => {
    await page.locator('[data-rail-object]').click();
    await expect(page.locator('#object-flyout [data-object-kind]')).toHaveText(['Gerarchia', 'Radiale', 'Ortogonale', 'Classi UML', 'Attività', 'Sequenza', 'Script']);
    await page.locator('#object-flyout [data-object-kind="script"]').click();
    await omni.clickAt(300, 200);
    await expect.poll(() => scriptGroup(page).then(g => !!g)).toBe(true);
    const g = await scriptGroup(page);
    expect(g.name).toBe('Script');
    expect(g.layout).toMatchObject({ type: 'hierarchical', kind: 'script', direction: 'TB', rankSep: 70, profile: { id: 'services', version: 1 } });
    expect(g.layout.profile.source).toBe(await page.evaluate(() => Profile.template()));
    const box = page.locator('#inspector [data-script-profile]');
    await expect(box).toBeVisible();
    await expect(box.locator('[data-sp="name"]')).toHaveText('Architettura a servizi');
    await expect(box.locator('[data-sp="id"]')).toHaveText('services · v1');
    await expect(box.locator('[data-sp="state"]')).toHaveText('Valido');
    await expect(page.locator('#ins-heading')).toContainText('Script');
    // la barra del layout è quella del Gerarchico, con i valori del profilo
    await expect(page.locator('#layout-bar')).toContainText('Gerarchico');
    // le altre cose degli oggetti complessi valgono anche qui: un solo passo di annullamento
    await omni.cmd('z');
    expect(await scriptGroup(page)).toBeNull();
  });

  test('11.6 un profilo con errori resta com\'è scritto ma lo Script tiene il layout dell\'ultimo valido; uno valido cambia layout; ⌘Z', async ({ omni, page }) => {
    const g = await createScript(omni, page);
    const r = await page.evaluate(async (id) => { const h = App.host(id); const res = await App.setScriptProfile(h, 'id: x\nnodes:\n  A: { extends: Bx }\n'); return { ok: res.ok, type: h.layout.type, rankSep: h.layout.rankSep, src: h.layout.profile.source, id: h.layout.profile.id }; }, g.id);
    expect(r).toEqual({ ok: false, type: 'hierarchical', rankSep: 70, src: 'id: x\nnodes:\n  A: { extends: Bx }\n', id: 'services' });
    const box = page.locator('#inspector [data-script-profile]');
    await expect(box.locator('[data-sp="state"]')).toHaveText('1 errore: lo Script tiene il suo ultimo profilo valido');
    await expect(box.locator('[data-sp="errors"] li')).toHaveText(['Riga 3, colonna 17: «Bx»: tipo di nodo inesistente.']);
    // un profilo valido che estende l'ortogonale: il layout cambia, con i parametri del profilo
    const o = await page.evaluate(async (id) => { const h = App.host(id); await App.setScriptProfile(h, 'id: er\nversion: 2\nextends: orthogonal\nnodes:\n  Entity: {}\nlayout: { grid: 20 }\n'); return { type: h.layout.type, kind: h.layout.kind, grid: h.layout.grid, ports: h.layout.ports, profile: { id: h.layout.profile.id, version: h.layout.profile.version } }; }, g.id);
    expect(o).toEqual({ type: 'orthogonal', kind: 'script', grid: 20, ports: 'sides', profile: { id: 'er', version: 2 } });
    await expect(box.locator('[data-sp="id"]')).toHaveText('er · v2');
    await expect(box.locator('[data-sp="state"]')).toHaveText('Valido');
    // un profilo che estende le corsie fa le corsie, senza il cambio Attività/Sequenza nella barra
    await page.evaluate(async (id) => { await App.setScriptProfile(App.host(id), 'id: plan\nextends: activity\nnodes:\n  Task: {}\nlayout: { orient: horizontal }\n'); }, g.id);
    const s = await page.evaluate((id) => { const h = App.host(id); return { type: h.layout.type, kind: h.layout.kind, orient: h.layout.orient, lanes: h.objects.filter(o => Layout.isHeader(o)).length >= 2 }; }, g.id);
    expect(s).toEqual({ type: 'swimlane', kind: 'script', orient: 'horizontal', lanes: true });
    await expect(page.locator('#layout-bar [data-layout-set^="kind:"]')).toHaveCount(0);
    // ogni profilo è un passo di annullamento
    await page.evaluate(() => App.undo());
    expect((await scriptGroup(page)).layout).toMatchObject({ type: 'orthogonal', profile: { id: 'er' } });
    await page.evaluate(() => App.undo());
    expect((await scriptGroup(page)).layout.profile.source).toBe('id: x\nnodes:\n  A: { extends: Bx }\n');
  });

  test('11.7 nel file .oc: lo Script rende il documento 1.1 e si rilegge uguale; uno Script senza profilo leggibile torna oggetto complesso normale', async ({ omni, page }) => {
    await createScript(omni, page);
    const r = await page.evaluate(async () => {
      const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes), dec = new TextDecoder();
      const man = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('manifest.json')))), doc = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('document.json'))));
      await App.openBytes(bytes, null, null, 'servizi.oc');
      const g = App.canvas().groups.find(g => g.layout && g.layout.kind === 'script');
      // lo stesso documento con il profilo rotto
      doc.canvases[0].groups.find(g => g.layout && g.layout.kind === 'script').layout.profile = { id: 'services', source: 42 };
      const bad = await OgClone.zipWrite([{ name: 'mimetype', data: new TextEncoder().encode('application/vnd.omniclone+zip'), store: true }, { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(man)) }, { name: 'document.json', data: new TextEncoder().encode(JSON.stringify(doc)) }]);
      await App.openBytes(bad, null, null, 'rotto.oc');
      const g2 = App.canvas().groups.find(g => g.layout);
      return { version: man.formatVersion, same: g.layout.profile.source === Profile.template(), kind: App.diagramKind(g.layout), repaired: { type: g2.layout.type, kind: g2.layout.kind ?? null, profile: g2.layout.profile ?? null } };
    });
    expect(r).toEqual({ version: '1.1', same: true, kind: 'script', repaired: { type: 'hierarchical', kind: null, profile: null } });
    await expect(page.locator('.open-report')).toContainText('1 oggetti Script senza un profilo leggibile');
  });

  test('11.8 in inglese: messaggi, nome del tipo e profilo di partenza in inglese', async ({ omni, page }) => {
    await page.evaluate(() => I18n.setLang('en'));
    const r = await check(page, 'id: x\nnodes:\n  A: { extends: Bx }\n');
    expect(r.errors).toEqual(['3:17 “Bx”: no such node type.']);
    expect(await page.evaluate(() => Profile.template().split('\n')[0])).toBe('# The profile of a Script complex object: the kinds of nodes and relations of the diagram,');
    await createScript(omni, page);
    await expect(page.locator('#inspector [data-script-profile] [data-sp="name"]')).toHaveText('Service architecture');
    await expect(page.locator('#inspector [data-script-profile] [data-sp="state"]')).toHaveText('Valid');
  });

  // ---------- l'editor del profilo ----------
  const pe = (page, sel = '') => page.locator(`.profile-editor ${sel}`);
  async function openEditor(omni, page) {
    const g = await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="script-profile"]').click();
    await expect(pe(page, '.cm-content')).toBeVisible();
    await expect(pe(page, '[data-pe-problems]')).toHaveText('Nessun problema');
    return g;
  }

  test('11.10 Modifica profilo… mostra il testo del profilo, colorato, con quello che definisce', async ({ omni, page }) => {
    const g = await openEditor(omni, page);
    await expect(pe(page, '#pe-title')).toHaveText('Profilo – Architettura a servizi');
    expect(await page.evaluate(() => ProfileUI.state.view.state.doc.toString())).toBe(g.layout.profile.source);
    await expect(pe(page, '.cm-content')).toContainText('extends: hierarchical');
    expect(await pe(page, '.cm-content span[class]').count()).toBeGreaterThan(20); // colorazione YAML
    await expect(pe(page, '[data-pe-status]')).toHaveText('Valido');
    const c = pe(page, '[data-pe-content]');
    await expect(c).toContainText('Layout: Gerarchia');
    await expect(c).toContainText('Tipi di nodo (4)');
    await expect(c).toContainText('Service Servizio (estende Component · porte in, out)');
    await expect(c).toContainText('reads Service → Database · cross-link');
    await expect(c).toContainText('Regole: 3 · Temi: default, print-bw');
    // i tasti restano nell'editor: Backspace non cancella lo Script dietro
    await pe(page, '.cm-content').click();
    await page.keyboard.press('Backspace');
    expect(await scriptGroup(page)).not.toBeNull();
  });

  test('11.11 errori mentre si scrive: elenco con riga e colonna, segno nel testo, clic che porta al punto; Annulla non cambia nulla', async ({ omni, page }) => {
    const g = await openEditor(omni, page);
    await page.evaluate(() => { const v = ProfileUI.state.view, l = v.state.doc.line(5); v.dispatch({ changes: { from: l.from, insert: 'extens: radial\n' } }); });
    await expect(pe(page, '[data-pe-problems] li')).toHaveText(['Riga 5, colonna 1: «extens»: chiave sconosciuta. Forse «extends»?']);
    await expect(pe(page, '[data-pe-status]')).toHaveText('1 errore: lo Script tiene il suo ultimo profilo valido');
    await expect(pe(page, '.cm-lintRange-error')).toHaveText('extens');
    await pe(page, '[data-pe-at]').click();
    expect(await page.evaluate(() => { const v = ProfileUI.state.view, h = v.state.selection.main.head; return v.state.doc.lineAt(h).number; })).toBe(5);
    // Annulla chiede conferma: rifiutata, l'editor resta aperto; accettata, si chiude senza cambiare nulla
    await pe(page, '[data-pe-cancel]').click();
    await expect(pe(page)).toHaveCount(1);
    await page.evaluate(() => { window.confirm = () => true; });
    await pe(page, '[data-pe-cancel]').click();
    await expect(pe(page)).toHaveCount(0);
    expect((await scriptGroup(page)).layout.profile.source).toBe(g.layout.profile.source);
  });

  test('11.12 Applica dà il testo allo Script in un passo di annullamento; uno Script bloccato si vede in sola lettura', async ({ omni, page }) => {
    await openEditor(omni, page);
    // passare all'ortogonale con rankSep (del gerarchico) è un errore; cambiare la distanza tra i livelli no
    const replace = (from, to) => page.evaluate(([from, to]) => { const v = ProfileUI.state.view, i = v.state.doc.toString().indexOf(from); v.dispatch({ changes: { from: i, to: i + from.length, insert: to } }); }, [from, to]);
    await replace('extends: hierarchical', 'extends: orthogonal');
    await expect(pe(page, '[data-pe-problems] li')).toHaveText([/«rankSep» è un parametro di hierarchical/]);
    await replace('extends: orthogonal', 'extends: hierarchical');
    await replace('rankSep: 70', 'rankSep: 110');
    await expect(pe(page, '[data-pe-problems]')).toHaveText('Nessun problema');
    await pe(page, '[data-pe-apply]').click();
    await expect(pe(page)).toHaveCount(0);
    await expect.poll(() => scriptGroup(page).then(g => g.layout.rankSep)).toBe(110);
    await omni.cmd('z');
    expect((await scriptGroup(page)).layout.rankSep).toBe(70);
    // livello bloccato: niente Applica, testo non modificabile
    await page.evaluate(() => { App.activeLayer().locked = true; App.changed(); });   // un oggetto complesso è bloccato con il suo livello
    await page.locator('#inspector [data-modern-action="script-profile"]').click();
    await expect(pe(page, '.cm-content')).toHaveAttribute('contenteditable', 'false');
    await expect(pe(page, '[data-pe-apply]')).toHaveCount(0);
    await expect(pe(page, '.se-sub')).toHaveText('Lo Script è bloccato: solo lettura');
    await page.keyboard.press('Escape');
    await expect(pe(page)).toHaveCount(0);
  });

  // ---------- fase 1: tipi e attributi sugli oggetti ----------
  const parts = (page) => page.evaluate(() => { const g = App.canvas().groups.find(g => g.layout?.kind === 'script'); return App.host(g.id).objects.map(o => ({ id: o.id, type: o.type, ptype: o.ptype ?? null, pattrs: o.pattrs ?? null, shape: o.shape, text: o.text || '', from: o.from, to: o.to })); });
  /** Crea uno Script, entra in «Modifica parti» e seleziona la parte che soddisfa find. */
  async function editPart(omni, page, find) {
    await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    const id = (await parts(page)).find(find).id;
    await page.evaluate((id) => App.select([id]), id);
    await expect(page.locator('#inspector [data-pane="ptype"]')).toBeVisible();
    return id;
  }
  const ptypePane = (page, sel = '') => page.locator(`#inspector [data-pane="ptype"] ${sel}`);
  const addLine = (page, a, b) => page.evaluate(([a, b]) => { const x = App.find(a), y = App.find(b); App.checkpoint(); const l = App.makeLine(Model.center(x), Model.center(y), x.id, y.id); App.addObject(l, App.host(App.diagramOf(x).id)); App.changed(); return l.id; }, [a, b]);

  test('11.13 uno Script nuovo ha nodi e relazioni dei tipi del profilo: sagome del tema, testi e etichette dai modelli', async ({ omni, page }) => {
    await createScript(omni, page);
    const ps = await parts(page);
    expect(ps.filter(o => o.type !== 'line').map(o => [o.ptype, o.shape, o.text])).toEqual([['Service', 'Rectangle', 'Servizio 1'], ['Service', 'Rectangle', 'Servizio 2'], ['Queue', 'Hexagon', 'Coda 1']]);
    expect(ps.find(o => o.ptype === 'Service').pattrs).toEqual({ name: 'Servizio 1', criticality: 'medium', replicas: 1 });
    expect(ps.filter(o => o.type === 'line').map(o => [o.ptype, o.pattrs, o.text])).toEqual([['calls', { protocol: 'http' }, 'http'], ['calls', { protocol: 'http' }, 'http']]);
  });

  test('11.14 lo Stencil mostra i tipi di nodo dello Script selezionato; il doppio clic ne aggiunge uno', async ({ omni, page }) => {
    await createScript(omni, page);
    await omni.openPanel('stencil');
    const pal = page.locator('#stencil-browser .script-palette');
    await expect(pal.locator('header')).toContainText('Script: Architettura a servizi');
    await expect(pal.locator('.stencil-tile')).toHaveText(['Servizio', 'Database', 'Coda']);
    await pal.locator('.stencil-tile[data-name="Database"]').dblclick();
    const db = (await parts(page)).find(o => o.ptype === 'Database');
    expect(db).toMatchObject({ shape: 'Cylinder', text: 'Database 1', pattrs: { name: 'Database 1', criticality: 'medium' } });
    expect(await page.evaluate(() => App.selection.length)).toBe(1);
    await omni.cmd('z');
    expect((await parts(page)).some(o => o.ptype === 'Database')).toBe(false);
    // senza uno Script su cui lavorare la sezione non c'è
    await page.evaluate(() => App.select([]));
    await expect(pal).toHaveCount(0);
  });

  test('11.15 inspector di un nodo: tipo e attributi dal profilo; il nome è il testo della forma e viceversa; un passo di annullamento', async ({ omni, page }) => {
    const id = await editPart(omni, page, o => o.ptype === 'Service');
    await expect(page.locator('#ins-heading')).toContainText('Servizio');
    await expect(ptypePane(page, '[data-ptype-select] option')).toHaveText(['Non tipizzato', 'Servizio', 'Database', 'Coda']);
    await expect(ptypePane(page, '.ilabel')).toHaveText(['Tipo', 'Nome', 'Criticità', 'Repliche']);
    await ptypePane(page, '[data-prop-input="name"]').fill('api');
    await ptypePane(page, '[data-prop-input="name"]').press('Enter');
    await expect.poll(() => page.evaluate((id) => App.find(id).text, id)).toBe('api');
    await ptypePane(page, 'select[data-prop-input="criticality"]').selectOption('2');
    await ptypePane(page, '[data-prop-input="replicas"]').fill('0');
    await ptypePane(page, '[data-prop-input="replicas"]').press('Enter');
    await expect.poll(() => page.evaluate((id) => App.find(id).pattrs, id)).toEqual({ name: 'api', criticality: 'high', replicas: 1 }); // min 1
    await omni.cmd('z');
    expect(await page.evaluate((id) => App.find(id).pattrs.criticality, id)).toBe('medium');
    // scrivere nella forma cambia l'attributo del modello «{name}»
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.text = 'gateway'; App.changed(); }, id);
    expect(await page.evaluate((id) => App.find(id).pattrs.name, id)).toBe('gateway');
  });

  test('11.16 cambiare tipo: gli attributi comuni restano, gli altri prendono il predefinito, la sagoma segue il tema', async ({ omni, page }) => {
    const id = await editPart(omni, page, o => o.ptype === 'Service');
    await ptypePane(page, '[data-ptype-select]').selectOption('Database');
    await expect.poll(() => page.evaluate((id) => { const o = App.find(id); return [o.ptype, o.shape, o.pattrs]; }, id)).toEqual(['Database', 'Cylinder', { name: 'Servizio 1', criticality: 'medium' }]);
    await expect(ptypePane(page, '.ilabel')).toHaveText(['Tipo', 'Nome', 'Criticità']);
    await ptypePane(page, '[data-ptype-select]').selectOption('');
    expect(await page.evaluate((id) => { const o = App.find(id); return [o.ptype ?? null, o.pattrs ?? null]; }, id)).toEqual([null, null]);
    await expect(page.locator('#ins-heading')).toContainText('Non tipizzato');
  });

  test('11.17 una linea tra due nodi tipizzati prende il primo tipo di relazione ammesso; l\'inspector offre solo quelli ammessi', async ({ omni, page }) => {
    const svc = await editPart(omni, page, o => o.ptype === 'Service');
    await page.locator('#inspector [data-modern-action]').first(); // resta in Modifica parti
    await page.evaluate(() => { const h = App.paletteScript(); App.scriptAddNode(h, 'Database', { x: 600, y: 300 }); });
    const db = (await parts(page)).find(o => o.ptype === 'Database').id;
    const reads = await addLine(page, svc, db);
    expect((await parts(page)).find(o => o.id === reads)).toMatchObject({ ptype: 'reads', pattrs: {}, text: '' });
    const other = (await parts(page)).filter(o => o.ptype === 'Service')[1].id;
    const calls = await addLine(page, other, svc);
    expect((await parts(page)).find(o => o.id === calls)).toMatchObject({ ptype: 'calls', pattrs: { protocol: 'http' }, text: 'http' });
    await page.evaluate((id) => App.select([id]), calls);
    await expect(ptypePane(page, '[data-ptype-select] option')).toHaveText(['Non tipizzato', 'calls']);
    await ptypePane(page, 'select[data-prop-input="protocol"]').selectOption('1');
    await expect.poll(() => page.evaluate((id) => App.find(id).text, calls)).toBe('grpc');
    // tra Database e Servizio il profilo non ha relazioni: la linea resta senza tipo
    const none = await addLine(page, db, svc);
    expect((await parts(page)).find(o => o.id === none).ptype).toBeNull();
    await page.evaluate((id) => App.select([id]), none);
    await expect(ptypePane(page, '.hint').first()).toHaveText('Il profilo non ha relazioni tra questi due tipi.');
  });

  test('11.18 + Figlio crea il tipo a cui porta la relazione del genitore; + Fratello lo stesso tipo', async ({ omni, page }) => {
    await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    const ps = await parts(page), q = ps.find(o => o.ptype === 'Queue').id, s1 = ps.find(o => o.ptype === 'Service').id;
    await page.evaluate((id) => { App.select([id]); App.layoutOp('add-child'); }, q);
    let now = await parts(page), kid = now.find(o => o.id === (now.find(l => l.type === 'line' && l.from === q)?.to));
    expect(kid).toMatchObject({ ptype: 'Service', text: 'Servizio 3' });
    expect(now.find(l => l.type === 'line' && l.from === q).ptype).toBe('consumes');
    await page.evaluate((id) => { App.select([id]); App.layoutOp('add-sibling'); }, q);
    now = await parts(page);
    expect(now.filter(o => o.ptype === 'Queue').map(o => o.text)).toEqual(['Coda 1', 'Coda 2']);
  });

  test('11.19 nel file .oc tipi e attributi si salvano e si rileggono; valori sbagliati si riparano', async ({ omni, page }) => {
    await createScript(omni, page);
    const r = await page.evaluate(async () => {
      const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes), dec = new TextDecoder();
      const man = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('manifest.json')))), doc = JSON.parse(dec.decode(await OgClone.entryBytes(zip.get('document.json'))));
      const objs = doc.canvases[0].layers[0].objects, saved = objs.filter(o => o.ptype).map(o => o.ptype), marker = objs.some(o => '_ptext' in o);
      objs[0].ptype = 7; objs[1].pattrs = [1, 2];
      const bad = await OgClone.zipWrite([{ name: 'mimetype', data: new TextEncoder().encode('application/vnd.omniclone+zip'), store: true }, { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(man)) }, { name: 'document.json', data: new TextEncoder().encode(JSON.stringify(doc)) }]);
      await App.openBytes(bad, null, null, 'rotto.oc');
      const g = App.canvas().groups.find(g => g.layout?.kind === 'script'), back = App.host(g.id).objects;
      return { saved, marker, first: [back[0].ptype ?? null, back[0].pattrs ?? null], second: [back[1].ptype, back[1].pattrs ?? null] };
    });
    expect(r).toEqual({ saved: ['Service', 'Service', 'calls', 'Queue', 'calls'], marker: false, first: [null, null], second: ['Service', null] });
    await expect(page.locator('.open-report')).toBeVisible();
  });

  // ---------- fase 2: regole ----------
  test('11.20 il catalogo delle regole: ogni vincolo trova le parti in difetto, con il messaggio del profilo o quello dell\'app', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const src = [
        'id: t',
        'nodes:',
        '  Base: { abstract: true, attributes: { name: { type: text, required: true } } }',
        '  Klass: { extends: Base, attributes: { cols: { type: list, of: { pk: boolean } }, start: { type: integer } } }',
        '  Iface: { extends: Base }',
        '  Db: { attributes: { name: text } }',
        'edges:',
        '  gen: { from: [Base], to: [Base] }',
        '  uses: { from: Klass, to: [Klass, Db], attributes: { mode: { type: enum, values: [r, w] } } }',
        '  dep: { from: Klass, to: Klass, role: cross-link }',
        'rules:',
        '  - { edge: uses, max_per_source: 1 }',
        '  - { edge: uses, to: Db, min_per_target: 1, severity: warning }',
        '  - { edge: gen, no_self: true }',
        '  - { edge: gen, unique: true }',
        '  - { edges: [gen], acyclic: true, message: "ciclo da {from.name} a {to.name}" }',
        '  - { edge: gen, same_family: true }',
        '  - { edge: uses, same_attribute: mode, per: source }',
        '  - { edge: dep, compare: { from: start, to: start, op: "<" } }',
        '  - { node: Db, max_count: 1 }',
        '  - { node: Iface, min_count: 1 }',
        '  - { node: Base, unique: name }',
        '  - { node: Klass, list: cols, min: 1, where: { pk: true } }',
        '  - { node: Klass, when: leaf, min_outgoing: { edge: uses, count: 1 }, severity: warning }',
      ].join('\n');
      const res = await Profile.check(src);
      if (!res.ok) return res.errors;
      const n = (id, ptype, pattrs) => ({ id, ptype, pattrs }), e = (id, ptype, from, to, pattrs = {}) => ({ id, ptype, from, to, pattrs });
      const G = {
        nodes: [n('A', 'Klass', { name: 'A', cols: [{ pk: true }], start: 1 }), n('B', 'Klass', { name: 'A', cols: [], start: 5 }), n('C', 'Klass', { name: 'C', cols: [{ pk: false }], start: 2 }),
          n('D1', 'Db', { name: 'd1' }), n('D2', 'Db', {}), n('X', null, {}), n('E', 'Klass', { cols: [{ pk: true }] })],
        edges: [e('u1', 'uses', 'A', 'D1', { mode: 'r' }), e('u2', 'uses', 'A', 'B', { mode: 'w' }), e('g1', 'gen', 'A', 'A'), e('g2', 'gen', 'B', 'C'), e('g3', 'gen', 'C', 'B'), e('g4', 'gen', 'B', 'C'),
          e('d1', 'dep', 'B', 'C'), e('bad', 'uses', 'D1', 'A'), e('free', 'uses', 'A', null)],
      };
      return Profile.problems(res.profile, G).map(p => `${p.severity[0]} ${p.code} [${p.ids.sort().join(',')}] ${p.message}`);
    });
    expect(r).toEqual([
      'w untypedNode [X] Nodo senza un tipo del profilo',
      'e required [E] Klass: «name» non ha un valore',
      'e badFrom [D1,bad] uses non può partire da Db',
      'e freeEnd [free] uses: la relazione deve unire due nodi',
      'e max_per_source [A,u1,u2] Al massimo 1 «uses» dallo stesso nodo (ora 2)',
      'w min_per_target [D2] Almeno 1 «uses» verso questo nodo (ora 0)',
      'e no_self [g1] «gen» non può unire un nodo a sé stesso',
      'e unique_edge [g2,g4] Un solo «gen» tra gli stessi due nodi',
      'e acyclic [A,B,C,g1,g2,g3,g4] ciclo da A a A',
      'e same_attribute [u1,u2] «uses»: «mode» deve essere uguale su queste relazioni',
      'e compare [B,C,d1] «start» < «start» non vale',
      'e max_count [D1,D2] Al massimo 1 Db (ora 2)',
      'e min_count [] Almeno 1 Iface (ora 0)',
      'e unique_attr [A,B] Base: «name» ripetuto (A)',
      'e list_min [B] «cols»: almeno 1 righe (ora 0)',
      'e list_min [C] «cols»: almeno 1 righe (ora 0)',
      'w min_outgoing [E] Almeno 1 «uses» in uscita (ora 0)', // A, B e C non sono foglie: hanno «gen» (tree) in arrivo
    ]);
  });

  test('11.21 nel diagramma: le parti in difetto sono segnate (rosso gli errori, arancione gli avvisi) e lo Script le elenca', async ({ omni, page }) => {
    await createScript(omni, page);
    const box = page.locator('#inspector [data-script-profile]');
    await expect(box.locator('[data-sp="problems"]')).toHaveText('Nessun problema');
    const ps = await parts(page), [s1, s2] = ps.filter(o => o.ptype === 'Service').map(o => o.id);
    await page.evaluate(([s1, s2]) => {
      const o = App.find(s2); App.checkpoint(); o.text = 'Servizio 1'; // lo stesso nome del primo
      App.addObject(App.makeLine(Model.center(o), Model.center(App.find(s1)), s2, s1), App.host(App.diagramOf(o).id)); App.changed();
    }, [s1, s2]);
    await page.evaluate((id) => App.select([id]), s1); // seleziona di nuovo lo Script
    await expect(box.locator('[data-sp="problems-head"]')).toHaveText('Problemi · 1 errori, 1 avvisi');
    await expect(box.locator('[data-sp="problems"] li')).toHaveText(['Le chiamate girano in tondo', 'Component: «Nome» ripetuto (Servizio 1)']);
    const stroke = (id) => page.evaluate((id) => document.querySelector(`#content [data-id="${id}"] path, #content [data-id="${id}"] rect`)?.getAttribute('stroke'), id);
    expect(await stroke(s1)).toBe('#e5484d');
    const back = (await parts(page)).find(o => o.type === 'line' && o.from === s2 && o.to === s1).id;
    expect(await page.evaluate((id) => App.find(id)._pmark, back)).toBe('warning');
    // niente segni nelle esportazioni e nel file
    const out = await page.evaluate(async () => { const svg = Render.canvasSVG(App.canvas(), { svgText: true, clean: true, noBackground: true, zoom: 1 }); const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes); const doc = new TextDecoder().decode(await OgClone.entryBytes(zip.get('document.json'))); return { svgMarked: svg.includes('#e5484d'), fileMarked: doc.includes('_pmark') }; });
    expect(out.fileMarked).toBe(false);
    expect(out.svgMarked).toBe(false);
    // ⌘Z toglie il problema
    await omni.cmd('z');
    await expect(box.locator('[data-sp="problems"]')).toHaveText('Nessun problema');
  });

  test('11.22 un clic su un problema porta alle parti in difetto; l\'inspector di una parte mostra i suoi problemi', async ({ omni, page }) => {
    await createScript(omni, page);
    const s2 = (await parts(page)).filter(o => o.ptype === 'Service')[1].id;
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.pattrs = { ...o.pattrs, name: '' }; o.text = ''; o._ptext = ''; App.changed(); }, s2);
    await page.evaluate((id) => App.select([App.diagramOf(App.find(id)).id ? App.host(App.diagramOf(App.find(id)).id).objects[0].id : id]), s2);
    const item = page.locator('#inspector [data-script-profile] [data-sp="problems"] li button');
    await expect(item).toHaveText('Servizio: «Nome» non ha un valore');
    await item.click();
    expect(await page.evaluate(() => [App.focusGroup !== null, App.selection])).toEqual([true, [s2]]);
    await expect(page.locator('#inspector [data-pane="ptype"] .sp-problems li')).toHaveText('Servizio: «Nome» non ha un valore');
  });

  test('11.23 mentre si disegna, una regola di errore non lascia agganciare la linea e dice perché', async ({ omni, page }) => {
    await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    await page.evaluate(() => App.scriptAddNode(App.paletteScript(), 'Database', { x: 760, y: 300 }));
    const ps = await parts(page), db = ps.find(o => o.ptype === 'Database').id, s1 = ps.find(o => o.ptype === 'Service').id;
    expect(await page.evaluate(([a, b]) => App.scriptBlocks(a, b), [db, s1])).toBe('Il profilo non ha relazioni da Database a Servizio');
    expect(await page.evaluate(([a, b]) => App.scriptBlocks(a, b), [s1, db])).toBe('');
    // con il mouse: la linea resta libera e il suggerimento compare accanto al cursore
    const at = (id) => page.evaluate((id) => { const r = document.querySelector(`#content [data-id="${id}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
    await page.evaluate(() => App.setTool('line'));
    const a = await at(db), c = await at(s1);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + c.x) / 2, (a.y + c.y) / 2, { steps: 4 }); await page.mouse.move(c.x, c.y, { steps: 6 });
    await expect(page.locator('#rule-tip')).toHaveText('Il profilo non ha relazioni da Database a Servizio');
    await page.mouse.up();
    await expect(page.locator('#rule-tip')).toBeHidden();
    const last = (await parts(page)).filter(o => o.type === 'line').at(-1);
    expect([last.from, last.to]).toEqual([db, null]);
    // un vincolo di conteggio: con max_per_source 1 la seconda lettura è rifiutata
    const h = await page.evaluate(() => App.paletteScript().id);
    await page.evaluate(async (gid) => { const g = App.host(gid); await App.setScriptProfile(g, g.layout.profile.source.replace('max_per_source: 8', 'max_per_source: 1')); }, h);
    await page.evaluate(() => App.scriptAddNode(App.paletteScript(), 'Database', { x: 900, y: 300 }));
    const db2 = (await parts(page)).filter(o => o.ptype === 'Database')[1].id;
    await page.evaluate(([a, b]) => { App.checkpoint(); App.addObject(App.makeLine(Model.center(App.find(a)), Model.center(App.find(b)), a, b), App.paletteScript()); App.changed(); }, [s1, db]);
    expect(await page.evaluate(([a, b]) => App.scriptBlocks(a, b), [s1, db2])).toBe('Al massimo 1 «reads» dallo stesso nodo (ora 2)');
  });

  // ---------- fase 3: temi ----------
  const look = (page) => page.evaluate(() => { const g = App.canvas().groups.find(g => g.layout?.kind === 'script'); return App.host(g.id).objects.map(o => ({ id: o.id, type: o.type, ptype: o.ptype, shape: o.shape, fill: o.fill?.type === 'none' ? 'none' : o.fill?.color, stroke: o.stroke?.color, width: o.stroke?.width, pattern: o.stroke?.pattern, bold: o.font?.bold, head: o.head, tail: o.tail, pown: o.pown ?? null })); });
  /** Uno Script con il profilo ER di docs/profili/er.yaml: Cliente (con chiave) → Ordine (senza), con una relazione. */
  async function erScript(omni, page) {
    const g = await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    return page.evaluate(async ({ gid, src }) => {
      const h = App.host(gid); const res = await App.setScriptProfile(h, src); if (!res.ok) return res.errors;
      const keep = h.objects.find(o => o.type !== 'line');
      App.select(h.objects.filter(o => o !== keep).map(o => o.id)); App.deleteSelection(); App.setPType(keep, 'Entity');
      const a = App.find(keep.id), b = App.scriptAddNode(App.host(gid), 'Entity', { x: 700, y: 400 });
      App.checkpoint();
      a.pattrs = { name: 'Cliente', columns: [{ name: 'id', type: 'int', pk: true }, { name: 'nome', type: 'text' }] };
      b.pattrs = { name: 'Ordine', columns: [{ name: 'numero', type: 'int' }] };
      App.addObject(App.makeLine(Model.center(a), Model.center(b), a.id, b.id), App.host(gid)); App.changed();
      await Computed.settle();
      return { a: a.id, b: b.id, gid };
    }, { gid: g.id, src: ER });
  }

  test('11.24 il tema dà a nodi e relazioni sagoma, colori, tratto, testo e punte; gli stili condizionati seguono gli attributi', async ({ omni, page }) => {
    await createScript(omni, page);
    let L = await look(page);
    const [s1] = L.filter(o => o.ptype === 'Service');
    expect([s1.shape, s1.fill, s1.stroke, s1.width, s1.bold]).toEqual(['Rectangle', '#e8f0fe', '#3a5a8c', 1, false]);
    expect(L.find(o => o.ptype === 'Queue')).toMatchObject({ shape: 'Hexagon', fill: '#e3f5e6', stroke: '#3a5a8c' });
    expect(L.find(o => o.ptype === 'calls')).toMatchObject({ head: 'filledArrow', pattern: 'solid' });
    // criticità alta: lo stile condizionato; tornando normale, lo stile del tipo
    await page.evaluate((id) => App.setPAttr(App.find(id), 'criticality', 'high'), s1.id);
    expect((await look(page)).find(o => o.id === s1.id)).toMatchObject({ fill: '#ffe0de', stroke: '#d70015', width: 2, bold: true, pown: null });
    await page.evaluate((id) => App.setPAttr(App.find(id), 'criticality', 'low'), s1.id);
    expect((await look(page)).find(o => o.id === s1.id)).toMatchObject({ fill: '#e8f0fe', stroke: '#3a5a8c', width: 1, bold: false, pown: null });
    // la palette dello Stencil ha i colori del tema
    await omni.openPanel('stencil');
    expect(await page.locator('.script-palette .stencil-tile[data-name="Queue"] svg path').first().getAttribute('fill')).toBe('#e3f5e6');
    // un profilo senza temi non tocca lo stile delle parti
    const gid = (await scriptGroup(page)).id;
    await page.evaluate(async (gid) => { const h = App.host(gid), s = h.objects.find(o => o.ptype === 'Queue'); App.checkpoint(); s.fill = { ...s.fill, color: '#123456' }; App.changed(); await App.setScriptProfile(h, h.layout.profile.source.replace(/\nthemes:[\s\S]*$/, '\n')); }, gid);
    L = await look(page);
    expect(L.find(o => o.ptype === 'Queue')).toMatchObject({ fill: '#123456', pown: ['fill'] });
  });

  test('11.25 più temi: il menu Tema dell\'inspector cambia l\'aspetto senza toccare le regole; ⌘Z lo annulla', async ({ omni, page }) => {
    await createScript(omni, page);
    const menu = page.locator('#inspector [data-sp="theme"]');
    await expect(menu).toBeVisible();
    expect(await menu.locator('option').allTextContents()).toEqual(['default', 'print-bw']);
    await expect(menu).toHaveValue('default');
    await menu.selectOption('print-bw');
    let L = await look(page);
    expect(L.filter(o => o.type !== 'line' && o.ptype).every(o => o.fill === '#ffffff' && o.stroke === '#000000')).toBe(true);
    expect(L.find(o => o.ptype === 'Queue').shape).toBe('Hexagon'); // la sagoma viene da default
    expect((await scriptGroup(page)).layout.theme).toBe('print-bw');
    await expect(page.locator('#inspector [data-sp="problems"]')).toHaveText('Nessun problema');
    await omni.cmd('z');
    L = await look(page);
    expect(L.find(o => o.ptype === 'Queue').fill).toBe('#e3f5e6');
    expect((await scriptGroup(page)).layout.theme).toBeUndefined();
  });

  test('11.26 lo stile cambiato a mano vince sul tema fino a «Stile del tema»; nel file restano le chiavi cambiate, non i valori del tema', async ({ omni, page }) => {
    await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    const s1 = (await look(page)).find(o => o.ptype === 'Service').id;
    await page.evaluate((id) => App.select([id]), s1);
    // a mano dall'inspector: il colore del riempimento
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.fill = { ...o.fill, color: '#00ff00' }; App.changed(); }, s1);
    expect((await look(page)).find(o => o.id === s1)).toMatchObject({ fill: '#00ff00', pown: ['fill'] });
    await expect(page.locator('#inspector [data-pane="ptype"] [data-ptype-restyle]')).toBeVisible();
    // il tema cambia: il colore scelto a mano resta, il resto segue
    const gid = (await scriptGroup(page)).id;
    await page.evaluate((gid) => App.setScriptTheme(App.host(gid), 'print-bw'), gid);
    expect((await look(page)).find(o => o.id === s1)).toMatchObject({ fill: '#00ff00', stroke: '#000000' });
    // nel file: pown sì, i valori del tema in memoria no
    const file = await page.evaluate(async (id) => { const zip = OgClone.zipRead(await OgClone.write(App.doc)); const doc = JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('document.json')))); const o = doc.canvases[0].layers.flatMap(l => l.objects).find(o => o.id === id); return { pown: o.pown, plook: '_plook' in o, theme: doc.canvases[0].groups.find(g => g.layout?.kind === 'script').layout.theme }; }, s1);
    expect(file).toEqual({ pown: ['fill'], plook: false, theme: 'print-bw' });
    // «Stile del tema» lo rimette, in un passo di annullamento
    await page.locator('#inspector [data-pane="ptype"] [data-ptype-restyle]').click();
    expect((await look(page)).find(o => o.id === s1)).toMatchObject({ fill: '#ffffff', pown: null });
    await omni.cmd('z');
    expect((await look(page)).find(o => o.id === s1)).toMatchObject({ fill: '#00ff00', pown: ['fill'] });
    // anche dall'inspector dello Script, per tutte le parti
    await page.evaluate((gid) => { App.exitFocus?.(); App.select([App.host(gid).objects[0].id]); App.focusGroup = null; App.select([gid]); }, gid);
    await page.evaluate((gid) => App.scriptRestyle(App.host(gid)), gid);
    expect((await look(page)).every(o => o.pown === null)).toBe(true);
  });

  test('11.27 profilo ER: scomparti dagli attributi, punte a zampa di gallina dalla cardinalità, regola sulla chiave primaria', async ({ omni, page }) => {
    const r = await erScript(omni, page);
    expect(r.a).toBeTruthy();
    const info = await page.evaluate(({ a, b }) => [App.find(a), App.find(b)].map(o => ({ shape: o.shape, preset: o.computed?.preset, sections: o.computed?.props.sections.map(s => s.lines.map(l => l.t)), w: o.w, h: o.h, mark: o._pmark ?? null })), r);
    expect(info[0]).toMatchObject({ shape: 'Computed', preset: 'compartments', sections: [['Cliente'], ['PK id : int', 'nome : text']], mark: null });
    expect(info[1]).toMatchObject({ sections: [['Ordine'], ['numero : int']], mark: 'error' });
    expect(info[0].h).toBeGreaterThan(info[1].h); // una riga in più
    // il disegno dello script: le righe ci sono, e il contorno rosso sull'entità senza chiave
    await expect(page.locator(`#content [data-id="${r.a}"] text`, { hasText: 'PK id : int' })).toHaveCount(1);
    await expect(page.locator(`#content [data-id="${r.b}"] rect[stroke="#e5484d"]`)).toHaveCount(1);
    // la cardinalità sceglie le punte
    let l = (await look(page)).find(o => o.ptype === 'rel');
    expect([l.tail, l.head]).toEqual(['one', 'zeroOrMany']);
    await page.evaluate((id) => { const o = App.find(id); App.setPAttr(o, 'to_card', 'oneOrMany'); App.setPAttr(App.find(id), 'from_card', 'zeroOrOne'); }, l.id);
    l = (await look(page)).find(o => o.ptype === 'rel');
    expect([l.tail, l.head]).toEqual(['zeroOrOne', 'oneOrMany']);
    // una riga aggiunta allunga l'entità
    const h0 = info[1].h;
    await page.evaluate(async (b) => { App.setPAttr(App.find(b), 'columns', [{ name: 'numero', type: 'int', pk: true }, { name: 'data', type: 'date' }]); await Computed.settle(); }, r.b);
    const after = await page.evaluate((b) => ({ h: App.find(b).h, mark: App.find(b)._pmark ?? null }), r.b);
    expect(after.h).toBeGreaterThan(h0);
    expect(after.mark).toBeNull();
    // nell'inspector di un'entità c'è il tipo con i suoi attributi, non il pannello della Computed shape
    await page.evaluate((a) => App.select([a]), r.a);
    await expect(page.locator('#inspector [data-pane="ptype"]')).toBeVisible();
    await expect(page.locator('#ins-heading')).toContainText('Entità');
  });

  test('11.28 le punte della notazione ER si disegnano e si scelgono anche a mano; i temi sbagliati danno errori con la riga', async ({ omni, page }) => {
    const svg = await page.evaluate(() => ['one', 'zeroOrOne', 'oneOrMany', 'zeroOrMany'].map(k => Render.lineSVG({ ...Model.defaultLineStyle(), id: 'x', type: 'line', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], head: k }, { find: () => null, zoom: 1 })));
    expect(svg[0]).toContain('M'); expect(svg[1]).toContain('<circle'); expect(svg[3]).toContain('<circle');
    expect(svg.every(s => s.length > 0)).toBe(true);
    await page.evaluate(() => { const l = App.makeLine({ x: 100, y: 100 }, { x: 300, y: 100 }); App.addObject(l); App.select([l.id]); App.changed(); });
    const heads = await page.locator('#inspector select[data-k="head"] option').evaluateAll(os => os.map(o => o.value));
    expect(heads).toEqual(expect.arrayContaining(['one', 'zeroOrOne', 'oneOrMany', 'zeroOrMany']));
    const r = await check(page, [
      'id: t', 'nodes:', '  A: { attributes: { name: text, rows: { type: list, of: { x: text } } } }', 'edges:', '  e: { from: A, to: A }',
      'themes:', '  default:', '    nodes:', '      A:', '        shape: compartments', '        compartments:', '          - "{name}"', '          - { list: name }', '          - { row: "{x}" }', '          - 42',
      '    edges:', '      e: { head: zeroOrMny }',
    ].join('\n'));
    expect(r.ok).toBe(false);
    expect(r.errors.map(e => e.split(' ')[0])).toEqual(['13:21', '14:13', '15:13', '17:18']);
  });

  // ---------- fase 4: layout ----------
  /** Uno Script con il profilo src: tolte le parti di partenza, i nodi { chiave: [tipo, nome] } e le linee [da, a]. */
  async function build(omni, page, src, nodes, lines) {
    const g = await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    return page.evaluate(async ({ gid, src, nodes, lines }) => {
      const h = App.host(gid); const res = await App.setScriptProfile(h, src); if (!res.ok) return res.errors;
      const keep = h.objects.find(o => o.type !== 'line'), ids = {};
      App.select(h.objects.filter(o => o !== keep).map(o => o.id)); App.deleteSelection();
      let first = true;
      for (const [k, [type, name]] of Object.entries(nodes)) {
        let o;
        if (first) { App.setPType(App.find(keep.id), type); o = App.find(keep.id); first = false; } else o = App.scriptAddNode(App.host(gid), type, { x: 400, y: 400 });
        App.checkpoint(); o.pattrs = { ...o.pattrs, name }; App.changed(); ids[k] = o.id;
      }
      App.checkpoint();
      for (const [a, b] of lines) { const x = App.find(ids[a]), y = App.find(ids[b]); App.addObject(App.makeLine(Model.center(x), Model.center(y), x.id, y.id), App.host(gid)); }
      App.changed(); await Computed.settle();
      return { gid, ids };
    }, { gid: g.id, src, nodes, lines });
  }
  const lineOf = (page, from, to) => page.evaluate(([a, b]) => { const l = App.canvas().layers.flatMap(x => x.objects).find(o => o.type === 'line' && o.from === a && o.to === b); return JSON.parse(JSON.stringify(l)); }, [from, to]);

  test('11.29 ruoli: una relazione cross-link non fa i livelli del gerarchico e va diritta da nodo a nodo; ignore resta fuori dal layout', async ({ omni, page }) => {
    await createScript(omni, page);
    const gid = (await scriptGroup(page)).id;
    const r = await page.evaluate((gid) => {
      const h = App.host(gid), [s1] = h.objects.filter(o => o.ptype === 'Service');
      const db = App.scriptAddNode(h, 'Database', { x: 700, y: 400 });
      App.checkpoint(); App.addObject(App.makeLine(Model.center(s1), Model.center(db), s1.id, db.id), h); App.changed();
      const l = h.objects.find(o => o.to === db.id);
      return { s1: s1.id, db: db.id, rootY: s1.y, dbY: App.find(db.id).y, role: l.layoutRole, pts: l.points.length, kids: Layout.children(h, s1.id).map(o => o.ptype) };
    }, gid);
    expect(r.role).toBe('cross');
    expect(r.pts).toBe(2);
    expect(r.dbY).toBe(r.rootY);                 // nessun livello sotto il servizio: il Database è una radice
    expect(r.kids).toEqual(['Service', 'Queue']); // e non è un figlio
    // role: ignore: la linea resta com'è anche quando il layout si rifà
    await page.evaluate(async (gid) => { const h = App.host(gid); await App.setScriptProfile(h, h.layout.profile.source.replace('    role: cross-link\n', '    role: ignore\n')); }, gid);
    const before = await lineOf(page, r.s1, r.db);
    expect(before.layoutRole).toBe('ignore');
    await page.evaluate((gid) => { const h = App.host(gid); App.checkpoint(); h.layout.rankSep = 120; App.changed(); }, gid);
    expect((await lineOf(page, r.s1, r.db)).points).toEqual(before.points);
  });

  test('11.30 porte: nel gerarchico le porte del tema diventano i magneti degli estremi; un magnete cambiato a mano resta', async ({ omni, page }) => {
    await createScript(omni, page);
    const gid = (await scriptGroup(page)).id;
    const ids = await page.evaluate((gid) => {
      const h = App.host(gid), [s1] = h.objects.filter(o => o.ptype === 'Service'), db = App.scriptAddNode(h, 'Database', { x: 700, y: 400 });
      App.checkpoint(); App.addObject(App.makeLine(Model.center(s1), Model.center(db), s1.id, db.id), h); App.changed(); return { s1: s1.id, db: db.id };
    }, gid);
    let l = await lineOf(page, ids.s1, ids.db);
    expect([l.fromMagnet, l.toMagnet, l.layoutSides]).toEqual([2, 0, { from: 'bottom', to: 'top' }]); // out: bottom, storage: top
    expect((await lineOf(page, (await parts(page)).filter(o => o.ptype === 'Service')[0].id, (await parts(page)).filter(o => o.ptype === 'Service')[1].id)).fromMagnet ?? null).toBeNull(); // calls non ha porte
    await page.evaluate((id) => { const o = App.canvas().layers.flatMap(x => x.objects).find(o => o.id === id); App.checkpoint(); o.fromMagnet = 1; App.changed(); }, l.id);
    l = await lineOf(page, ids.s1, ids.db);
    expect([l.fromMagnet, l.pown]).toEqual([1, ['fromMagnet']]);
  });

  test('11.31 porte: nell\'ortogonale un estremo con una porta del tema esce dal lato indicato', async ({ omni, page }) => {
    const src = ['id: p', 'extends: orthogonal', 'nodes:', '  Box: { ports: [n, e], text: "{name}", attributes: { name: text } }', 'edges:', '  link: { from: Box, to: Box, ports: { from: e, to: n } }',
      'themes:', '  default:', '    ports:', '      Box: { n: top, e: right }'].join('\n');
    const r = await build(omni, page, src, { a: ['Box', 'A'], b: ['Box', 'B'] }, [['a', 'b']]);
    // B sotto A: senza porte la linea uscirebbe dal basso; con la porta esce da destra ed entra dall'alto
    await page.evaluate(({ ids }) => { App.checkpoint(); const b = App.find(ids.b), a = App.find(ids.a); b.x = a.x; b.y = a.y + 200; App.changed(); }, r);
    const l = await lineOf(page, r.ids.a, r.ids.b);
    expect(l.layoutSides).toEqual({ from: 'right', to: 'top' });
    expect([l.fromPort.fx, l.toPort.fy]).toEqual([1, 0]);
  });

  test('11.32 goal model: i raffinamenti AND si uniscono in un punto prima del goal, gli OR no; regole su AND/OR e goal foglia', async ({ omni, page }) => {
    const r = await build(omni, page, GOALS,
      { top: ['Goal', 'Cliente soddisfatto'], a: ['Goal', 'Ordine gestito'], b: ['Goal', 'Pagamento ricevuto'], t: ['Task', 'Spedisci'], s: ['Softgoal', 'Rapidità'], ag: ['Agent', 'Magazzino'] },
      [['a', 'top'], ['b', 'top'], ['t', 'a'], ['t', 's'], ['ag', 't']]);
    const info = await page.evaluate(({ gid, ids }) => {
      const h = App.host(gid), g = App.canvas().groups.find(x => x.id === gid), y = (k) => App.find(ids[k]).y;
      return { j: g.layout.junctions, top: y('top'), a: y('a'), t: y('t'), problems: App.scriptProblems(h).map(p => [p.message, p.ids.map(i => App.find(i).pattrs?.name).filter(Boolean)]) };
    }, r);
    expect(info.top).toBeLessThan(info.a); // BT: il goal sopra, i sottogoal sotto
    expect(info.a).toBeLessThan(info.t);
    expect(info.j).toHaveLength(1);
    const la = await lineOf(page, r.ids.a, r.ids.top), lb = await lineOf(page, r.ids.b, r.ids.top);
    expect(la.points).toHaveLength(3);
    expect(la.points[1]).toEqual(info.j[0]); expect(lb.points[1]).toEqual(info.j[0]);
    await expect(page.locator('#content .layout-junctions circle')).toHaveCount(1);
    expect((await lineOf(page, r.ids.t, r.ids.s)).layoutRole).toBe('cross');
    expect(info.problems).toEqual([['Goal foglia senza responsabile', ['Pagamento ricevuto']]]);
    // un raffinamento OR: niente giunzione per quella linea, e la regola AND/OR lo segnala
    await page.evaluate((id) => App.setPAttr(App.canvas().layers.flatMap(x => x.objects).find(o => o.id === id), 'mode', 'or'), lb.id);
    expect((await lineOf(page, r.ids.b, r.ids.top)).points).toHaveLength(2);
    expect(await page.evaluate((gid) => App.canvas().groups.find(x => x.id === gid).layout.junctions ?? null, r.gid)).toBeNull();
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => p.message), r.gid)).toContain('I raffinamenti di un goal sono tutti AND o tutti OR');
  });

  test('11.33 nel file: ruoli, lati e giunzioni non si salvano sulle linee (vengono dal profilo); i punti di giunzione stanno nella cache', async ({ omni, page }) => {
    const r = await build(omni, page, GOALS, { top: ['Goal', 'G'], a: ['Goal', 'A'], b: ['Goal', 'B'] }, [['a', 'top'], ['b', 'top']]);
    const f = await page.evaluate(async (gid) => {
      const zip = OgClone.zipRead(await OgClone.write(App.doc)); const doc = JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('document.json'))));
      const lines = doc.canvases[0].layers.flatMap(l => l.objects).filter(o => o.type === 'line'), g = doc.canvases[0].groups.find(x => x.id === gid);
      return { derived: lines.some(l => 'layoutRole' in l || 'layoutSides' in l || 'layoutJoin' in l), cached: !!(g.cache && g.cache.junctions), inLayout: 'junctions' in g.layout };
    }, r.gid);
    expect(f).toEqual({ derived: false, cached: true, inLayout: false });
  });

  test('11.42 tabella di un attributo lista: dopo «Aggiungi riga» si scrive una cella e Tab porta alla successiva, anche se la cella è cambiata', async ({ omni, page }) => {
    const ids = await erScript(omni, page);
    await omni.clickObj(ids.b);
    const table = page.locator('#inspector .computed-data').first();
    await table.locator('[data-add-row]').click();
    const row = await page.evaluate((id) => App.find(id).pattrs.columns.length - 1, ids.b);
    await expect(table.locator(`[data-cell="${row}:0"]`)).toBeFocused();
    await page.keyboard.type('totale'); await page.keyboard.press('Tab');
    await expect(table.locator(`[data-cell="${row}:1"]`)).toBeFocused();
    await page.keyboard.type('decimal'); await page.keyboard.press('Tab');
    await expect(page.locator(`#inspector .computed-data [data-cell="${row}:2"]`)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(`#inspector .computed-data [data-cell="${row}:1"]`)).toBeFocused();
    const last = await page.evaluate((id) => App.find(id).pattrs.columns.at(-1), ids.b);
    expect(last).toMatchObject({ name: 'totale', type: 'decimal' });
  });

  test('11.43 un profilo nuovo, o parti incollate da un altro Script: i tipi che il profilo non ammette si azzerano, quelli validi restano', async ({ omni, page }) => {
    await createScript(omni, page);
    const gid = (await scriptGroup(page)).id;
    // un profilo con i soli servizi: niente Coda, e «calls» solo tra servizi
    const r = await page.evaluate(async ({ gid }) => {
      const h = App.host(gid);
      const cut = ['id: services-lite', 'extends: hierarchical', 'nodes:', '  Service: { text: "{name}", attributes: { name: { type: text, required: true } } }',
        'edges:', '  calls: { from: [Service], to: [Service] }'].join('\n');
      const res = await App.setScriptProfile(h, cut);
      const parts = App.host(gid).objects.map(o => ({ id: o.id, type: o.type, ptype: o.ptype || null, attrs: !!o.pattrs, from: o.from, to: o.to }));
      return { ok: res.ok, errors: res.errors.map(e => e.message), parts };
    }, { gid });
    expect(r.errors).toEqual([]);
    const shapes = r.parts.filter(p => p.type !== 'line'), lines = r.parts.filter(p => p.type === 'line');
    expect(shapes.map(p => p.ptype).sort()).toEqual(['Service', 'Service', null]); // la Coda non ha più tipo né attributi
    expect(shapes.find(p => !p.ptype).attrs).toBe(false);
    const queue = shapes.find(p => !p.ptype).id;
    expect(lines.find(l => l.to === queue).ptype).toBeNull();          // la chiamata verso la Coda non è più ammessa
    expect(lines.find(l => l.to !== queue).ptype).toBe('calls');        // quella tra due servizi sì
    // parti copiate da uno Script ER e incollate in questo: i tipi ER si azzerano
    const er = await page.evaluate(async ({ gid, ER }) => {
      const before = new Set((App.canvas().groups || []).map(g => g.id));
      App.createDiagram('script', { x: 900, y: 120 });
      const other = App.canvas().groups.find(g => !before.has(g.id) && g.layout);
      const h2 = App.host(other.id); await App.setScriptProfile(h2, ER);
      const ent = h2.objects.find(o => o.type !== 'line'); App.setPType(ent, 'Entity');
      App.focusGroup = other.id; App.select([ent.id]); App.copy();
      App.focusGroup = gid; App.select([]); App.paste(20);
      const pasted = App.selectedObjects()[0];
      return { group: pasted.group, ptype: pasted.ptype || null, attrs: pasted.pattrs || null };
    }, { gid, ER });
    expect(er).toEqual({ group: gid, ptype: null, attrs: null });
  });

  /* ----- goal model come grafo, con le decomposizioni multipart ----- */
  test('11.44 goal model: grafo semplice (extends: graph), i nodi stanno dove li metti e le linee sono dritte', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GOAL_GRAPH, {
      g: ['Goal', { name: 'Ordine evaso' }, { x: 300, y: 120 }],
      t: ['Task', { name: 'Prepara il pacco' }, { x: 303, y: 333 }],
      r: ['Resource', { name: 'Magazzino' }, { x: 557, y: 341 }],
    });
    const L = await page.evaluate((gid) => App.host(gid).layout, gid);
    expect([L.type, L.routing]).toEqual(['orthogonal', 'straight']);
    expect((await part(page, ids.t)).x).toBe(303); // niente griglia
    await omni.drawLine(await page.evaluate((id) => Model.center(App.find(id)), ids.t), await page.evaluate((id) => Model.center(App.find(id)), ids.g));
    await omni.drawLine(await page.evaluate((id) => Model.center(App.find(id)), ids.t), await page.evaluate((id) => Model.center(App.find(id)), ids.r));
    const lines = await page.evaluate((gid) => App.host(gid).objects.filter(o => o.type === 'line').map(l => ({ ptype: l.ptype, n: l.points.length, head: l.head, pattern: l.stroke.pattern })), gid);
    expect(lines).toEqual([{ ptype: 'realizes', n: 2, head: 'filledArrow', pattern: 'solid' }, { ptype: 'uses', n: 2, head: 'openArrow', pattern: 'dot' }]);
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => p.message), gid)).toEqual([]);
  });

  test('11.45 goal model: una linea da un goal a un sottogoal crea la decomposizione multipart (AND); la seconda entra nella stessa; OR vale per tutti i figli', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GOAL_GRAPH, {
      g: ['Goal', { name: 'Cliente servito' }, { x: 320, y: 100 }],
      a: ['Goal', { name: 'Ordine gestito' }, { x: 160, y: 330 }],
      b: ['Goal', { name: 'Pagamento ricevuto' }, { x: 480, y: 330 }],
    });
    const c = (id) => page.evaluate((id) => Model.center(App.find(id)), id);
    await omni.drawLine(await c(ids.g), await c(ids.a));
    const hubs = () => page.evaluate((gid) => App.host(gid).objects.filter(o => o.multipart).map(o => ({ id: o.id, ptype: o.ptype, kind: o.pattrs?.kind, text: o.text,
      branches: App.hubBranches(o).map(l => ({ to: l.to, source: l.branch === 'source', head: l.head, typed: !!l.ptype })) })), gid);
    let H = await hubs();
    expect(H).toHaveLength(1);
    expect(H[0]).toMatchObject({ ptype: 'decomposes', kind: 'AND', text: 'AND' });
    expect(H[0].branches).toEqual(expect.arrayContaining([{ to: ids.g, source: true, head: 'none', typed: false }, { to: ids.a, source: false, head: 'filledArrow', typed: false }]));
    // il nodo centrale sta fra il goal e il sottogoal
    const hc = await c(H[0].id), gc = await c(ids.g), ac = await c(ids.a);
    expect(hc.y).toBeGreaterThan(gc.y); expect(hc.y).toBeLessThan(ac.y);
    // la seconda linea dallo stesso goal diventa un ramo della stessa decomposizione
    await omni.drawLine(await c(ids.g), await c(ids.b));
    H = await hubs();
    expect(H).toHaveLength(1);
    expect(H[0].branches.filter(b => !b.source).map(b => b.to).sort()).toEqual([ids.a, ids.b].sort());
    // per le regole sono due relazioni «decomposes» dal goal ai sottogoal
    const edges = await page.evaluate((gid) => App.scriptGraph(App.host(gid)).edges.map(e => [e.ptype, e.from, e.to]), gid);
    expect(edges.sort()).toEqual([['decomposes', ids.g, ids.a], ['decomposes', ids.g, ids.b]].sort());
    // OR dall'inspector del nodo centrale: l'etichetta cambia e vale per tutti i figli
    await omni.clickObj(H[0].id);
    await expect(page.locator('#inspector .pane[data-pane="ptype"]')).toHaveCount(1);
    await expect(page.locator('#inspector .pane[data-pane="multipart"]')).toHaveCount(1);
    const opts = await page.locator('#inspector [data-ptype-select] option').allTextContents();
    expect(opts.slice(1)).toEqual(['decomposes']); // solo le relazioni multipart
    await page.locator('#inspector .pane[data-pane="ptype"] select').nth(1).selectOption('OR');
    H = await hubs();
    expect(H[0]).toMatchObject({ kind: 'OR', text: 'OR' });
    // la pillola è grande quanto l'etichetta
    expect((await part(page, H[0].id)).shape).toBe('Rectangle');
  });

  test('11.46 goal model: impatti dei softgoal con l’etichetta, task senza goal segnalato; un profilo che non ha la decomposizione toglie il tipo al nodo centrale', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GOAL_GRAPH, {
      g: ['Goal', { name: 'Consegna' }, { x: 300, y: 100 }],
      s: ['Softgoal', { name: 'Rapidità' }, { x: 560, y: 100 }],
      t: ['Task', { name: 'Usa il corriere' }, { x: 300, y: 330 }],
      a: ['Goal', { name: 'Ritiro' }, { x: 100, y: 330 }],
    });
    const c = (id) => page.evaluate((id) => Model.center(App.find(id)), id);
    await omni.drawLine(await c(ids.s), await c(ids.t));
    const imp = await page.evaluate((gid) => { const l = App.host(gid).objects.find(o => o.type === 'line'); return { ptype: l.ptype, text: l.text, head: l.head }; }, gid);
    expect(imp).toEqual({ ptype: 'impact', text: '+', head: 'openArrow' });
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => p.message), gid)).toContain('Un task che non realizza nessun goal');
    await omni.drawLine(await c(ids.g), await c(ids.a));
    // il profilo senza «decomposes»: il nodo centrale resta un nodo centrale, ma senza tipo né etichetta
    const r = await page.evaluate(async ({ gid, src }) => {
      const res = await App.setScriptProfile(App.host(gid), src.replace(/\n  decomposes:[\s\S]*?(?=\n  realizes:)/, '').replace(/\n  - \{ edge: decomposes[^\n]*/g, '').replace(/\n      decomposes:[^\n]*/, ''));
      const hub = App.host(gid).objects.find(o => o.multipart);
      return { ok: res.ok, errors: res.errors.map(e => e.message), hub: hub && { ptype: hub.ptype || null, text: hub.text, shape: hub.shape } };
    }, { gid, src: GOAL_GRAPH });
    expect(r.errors).toEqual([]);
    expect(r.hub).toEqual({ ptype: null, text: '', shape: 'Circle' });
  });

  test('11.47 .oc: il nodo centrale tipizzato di una decomposizione si salva e si rilegge con tipo, attributi e rami', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GOAL_GRAPH, {
      g: ['Goal', { name: 'G' }, { x: 300, y: 100 }], a: ['Goal', { name: 'A' }, { x: 160, y: 330 }], b: ['Goal', { name: 'B' }, { x: 460, y: 330 }],
    }, [['g', 'a'], ['g', 'b']]);
    const snap = () => page.evaluate((gid) => App.host(gid).objects.filter(o => o.multipart).map(o => ({ ptype: o.ptype, pattrs: o.pattrs, text: o.text, n: App.hubBranches(o).length })), gid);
    const before = await snap();
    expect(before).toEqual([{ ptype: 'decomposes', pattrs: { kind: 'AND' }, text: 'AND', n: 3 }]);
    await omni.reopen();
    expect(await snap()).toEqual(before);
  });

  test('11.9 con index.html aperto come file (file://) la libreria dei profili si carica lo stesso', async ({ page }) => {
    await page.goto(new URL('../../index.html', import.meta.url).href);
    await page.waitForFunction(() => window.App?.doc && window.Profile);
    expect(await page.evaluate(() => location.protocol)).toBe('file:');
    expect(await page.evaluate(async () => (await Profile.check(Profile.template())).ok)).toBe(true);
  });

  /* ----- fase 5: contenimento, disposizione dai dati, tempo del Gantt ----- */
  // Uno Script col profilo dato, in «Modifica parti», con i nodi { chiave: [tipo, attributi, {x, y, w, h}] } e le linee.
  async function build5(omni, page, src, nodes, lines = []) {
    const g = await createScript(omni, page);
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    return page.evaluate(async ({ gid, src, nodes, lines }) => {
      const h = App.host(gid); const res = await App.setScriptProfile(h, src); if (!res.ok) return res.errors;
      const keep = h.objects.find(o => o.type !== 'line' && !o.layoutLane), ids = {};
      App.select(h.objects.filter(o => o !== keep && !o.layoutLane).map(o => o.id)); App.deleteSelection();
      let first = true;
      for (const [k, [type, attrs, box]] of Object.entries(nodes)) {
        let o;
        if (first) { App.setPType(App.find(keep.id), type); o = App.find(keep.id); first = false; } else o = App.scriptAddNode(App.host(gid), type, { x: 400, y: 400 });
        App.checkpoint(); o.pattrs = { ...o.pattrs, ...attrs }; if (box) Object.assign(o, box); App.changed(); ids[k] = o.id;
      }
      App.checkpoint();
      for (const [a, b] of lines) { const x = App.find(ids[a]), y = App.find(ids[b]); App.addObject(App.makeLine(Model.center(x), Model.center(y), x.id, y.id), App.host(gid)); }
      App.changed(); await Computed.settle();
      return { gid, ids };
    }, { gid: g.id, src, nodes, lines });
  }
  const part = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(App.find(id))), id);

  test('11.34 statechart: uno stato trascinato dentro uno stato composto diventa suo figlio; il contenitore cresce, sta dietro e porta con sé i figli', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, STATES, {
      S: ['State', { name: 'Attivo' }, { x: 300, y: 300, w: 300, h: 200 }],
      A: ['State', { name: 'Pronto' }, { x: 700, y: 300 }],
      I: ['Initial', {}, { x: 120, y: 120 }],
    }, [['I', 'A']]);
    expect((await part(page, ids.A)).pparent).toBeUndefined();
    // trascinato dentro: diventa figlio, ed è disegnato davanti al contenitore
    const s = await part(page, ids.S);
    await omni.dragObj(ids.A, s.x + 100 - 700, s.y + 90 - 300);
    const a = await part(page, ids.A);
    expect(a.pparent).toBe(ids.S);
    const z = await page.evaluate(({ gid, ids }) => { const h = App.host(gid); return [h.objects.findIndex(o => o.id === ids.S), h.objects.findIndex(o => o.id === ids.A)]; }, { gid, ids });
    expect(z[0]).toBeLessThan(z[1]);
    // il nome del contenitore sta in alto; la linea dall'iniziale entra nel contenitore e arriva allo stato
    expect((await part(page, ids.S)).vAlign).toBe('top');
    const line = await page.evaluate((id) => { const l = App.canvas().layers.flatMap(x => x.objects).find(o => o.type === 'line' && o.to === id); return { pts: l.points.length, ok: !!l.layoutOrig || l.points.length >= 2 }; }, ids.A);
    expect(line.ok).toBe(true);
    // il contenitore cresce attorno a un figlio portato oltre il bordo
    await page.evaluate(({ id, s }) => { const o = App.find(id), S = App.find(s); App.checkpoint(); o.x = S.x + S.w - o.w + 30; App.changed(); }, { id: ids.A, s: ids.S }); // oltre il bordo, col centro ancora dentro
    const grown = await part(page, ids.S), a2 = await part(page, ids.A);
    expect(a2.pparent).toBe(ids.S);
    expect(grown.x + grown.w).toBeGreaterThanOrEqual(a2.x + a2.w + 20);
    // spostando il contenitore il figlio lo segue
    const before = await part(page, ids.A);
    await omni.dragObj(ids.S, 0, 120);
    const after = await part(page, ids.A);
    expect(after.y - before.y).toBeCloseTo(120, -1);
    expect(after.pparent).toBe(ids.S);
    // e trascinato fuori torna al livello più alto
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.x += 700; App.changed(); }, ids.A);
    expect((await part(page, ids.A)).pparent).toBeUndefined();
  });

  test('11.35 regole per contenitore (per: container): uno stato iniziale per regione, contato separatamente in ogni stato composto', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, STATES, {
      S: ['State', { name: 'Attivo' }, { x: 300, y: 300, w: 300, h: 200 }],
      A: ['State', { name: 'Pronto' }, { x: 360, y: 380 }],
      I1: ['Initial', {}, { x: 100, y: 100 }],
      I2: ['Initial', {}, { x: 100, y: 200 }],
    });
    const probs = () => page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => ({ m: p.message, sev: p.severity, ids: p.ids })), gid);
    let p = await probs();
    // due iniziali al livello più alto: errore; lo stato composto non ha il suo: avviso
    expect(p.find(x => x.m === 'Un solo stato iniziale per regione')).toMatchObject({ sev: 'error' });
    expect(p.find(x => x.m === 'Una regione senza stato iniziale')).toMatchObject({ sev: 'warning', ids: [ids.S] });
    // uno dei due entra nello stato composto: tutto a posto
    await page.evaluate(({ id, s }) => { const o = App.find(id), S = App.find(s); App.checkpoint(); o.x = S.x + 40; o.y = S.y + S.h - 40; App.changed(); }, { id: ids.I2, s: ids.S });
    expect((await part(page, ids.I2)).pparent).toBe(ids.S);
    p = await probs();
    expect(p.filter(x => /stato iniziale/.test(x.m))).toEqual([]);
  });

  test('11.36 Gantt: la corsia viene dalla fase, posizione e lunghezza della barra dalle date; sopra le corsie il righello del tempo', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GANTT, {
      a: ['Task', { name: 'Analisi', phase: 'Studio', start: '2026-01-05', duration: 5 }],
      b: ['Task', { name: 'Progetto', phase: 'Studio', start: '2026-01-12', duration: 3 }],
      c: ['Task', { name: 'Codice', phase: 'Sviluppo', start: '2026-01-15', duration: 10 }],
      m: ['Milestone', { name: 'Rilascio', phase: 'Sviluppo', start: '2026-01-26' }],
    }, [['a', 'b'], ['b', 'c']]);
    const r = await page.evaluate(({ gid, ids }) => {
      const h = App.host(gid), f = (k) => { const o = App.find(ids[k]); return { x: o.x, w: o.w, lane: App.find(o.layoutLaneId)?.text }; };
      return { type: h.layout.type, orient: h.layout.orient, a: f('a'), b: f('b'), c: f('c'), m: f('m'), lanes: h.objects.filter(o => o.layoutLane === 'lane').map(o => o.text), time: h.layout.time,
        ruler: [...document.querySelectorAll('.time-ruler-band text')].map(t => t.textContent) };
    }, { gid, ids });
    expect([r.type, r.orient]).toEqual(['swimlane', 'horizontal']);
    expect(r.lanes).toEqual(expect.arrayContaining(['Studio', 'Sviluppo']));
    expect([r.a.lane, r.b.lane, r.c.lane, r.m.lane]).toEqual(['Studio', 'Studio', 'Sviluppo', 'Sviluppo']);
    // 24 pt al giorno (a meno della griglia da 10 pt)
    expect(r.a.w).toBe(120); expect(r.b.w).toBe(72); expect(r.c.w).toBe(240);
    expect(Math.abs((r.b.x - r.a.x) - 7 * 24)).toBeLessThanOrEqual(10);
    expect(Math.abs((r.c.x - r.a.x) - 10 * 24)).toBeLessThanOrEqual(10);
    expect(r.time).toMatchObject({ per: 24, unit: 'week', header: true });
    // righello per settimane: comincia dal lunedì 5 gennaio
    expect(r.ruler[0]).toBe('05/01');
    expect(r.ruler).toContain('12/01');
    // le dipendenze: Progetto non comincia prima di Analisi → nessun avviso
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).filter(p => /comincia prima/.test(p.message)).length, gid)).toBe(0);
  });

  test('11.37 Gantt: spostare una barra cambia la data, allungarla la durata, portarla in un’altra corsia la fase', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, GANTT, {
      a: ['Task', { name: 'Analisi', phase: 'Studio', start: '2026-01-05', duration: 5 }],
      c: ['Task', { name: 'Codice', phase: 'Sviluppo', start: '2026-01-15', duration: 10 }],
    }, [['a', 'c']]);
    const attrs = (k) => page.evaluate((id) => App.find(id).pattrs, ids[k]);
    // trascinata a destra di 3 giorni
    await omni.dragObj(ids.a, 72, 0);
    expect((await attrs('a')).start).toBe('2026-01-08');
    // allungata di 2 giorni (come con la maniglia di ridimensionamento)
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.w += 48; App.changed(); }, ids.a);
    expect((await attrs('a')).duration).toBe(7);
    expect((await part(page, ids.a)).w).toBe(168);
    // portata nella corsia di Codice: cambia fase
    const c = await part(page, ids.c), a = await part(page, ids.a);
    await omni.dragObj(ids.a, 0, c.y - a.y);
    expect((await attrs('a')).phase).toBe('Sviluppo');
    // ora Codice comincia prima che Analisi finisca? no: la regola confronta gli inizi; spostiamo Codice prima di Analisi
    await page.evaluate((id) => { const o = App.find(id); App.checkpoint(); o.pattrs = { ...o.pattrs, start: '2026-01-02' }; App.changed(); }, ids.c);
    expect((await part(page, ids.c)).x).toBeLessThan((await part(page, ids.a)).x);
    expect(await page.evaluate((gid) => App.scriptProblems(App.host(gid)).map(p => p.message), gid)).toContain('Codice comincia prima di Analisi');
  });

  test('11.38 rank_by e order_by: stesso valore, stesso livello; i fratelli in ordine di un attributo', async ({ omni, page }) => {
    const src = ['id: livelli', 'extends: hierarchical', 'layout: { direction: TB, rank_by: tier, order_by: name }',
      'nodes:', '  N: { text: "{name}", attributes: { name: text, tier: integer } }',
      'edges:', '  e: { from: [N], to: [N] }'].join('\n');
    const { gid, ids } = await build5(omni, page, src, {
      r: ['N', { name: 'radice', tier: 0 }], c: ['N', { name: 'c', tier: 1 }], a: ['N', { name: 'a', tier: 1 }],
      d: ['N', { name: 'd', tier: 2 }], x: ['N', { name: 'x', tier: 2 }],
    }, [['r', 'c'], ['r', 'a'], ['a', 'd'], ['r', 'x']]);
    const p = await page.evaluate((ids) => Object.fromEntries(Object.entries(ids).map(([k, id]) => { const o = App.find(id); return [k, { x: o.x, y: o.y }]; })), ids);
    // x è figlio della radice ma ha tier 2: sta al livello di d
    expect(p.x.y).toBe(p.d.y);
    expect(p.x.y).toBeGreaterThan(p.a.y);
    expect(p.a.y).toBe(p.c.y);
    // i figli della radice in ordine di nome: a prima di c
    expect(p.a.x).toBeLessThan(p.c.x);
  });

  test('11.39 nel gerarchico uno Script rifiuta di trascinare un nodo sotto un padre che il profilo non ammette, e dice perché', async ({ omni, page }) => {
    await createScript(omni, page);
    const gid = (await scriptGroup(page)).id;
    await page.locator('#inspector [data-modern-action="diagram-edit"]').click();
    const ids = await page.evaluate((gid) => {
      const h = App.host(gid), [s1, s2] = h.objects.filter(o => o.ptype === 'Service'), q = h.objects.find(o => o.ptype === 'Queue');
      const db = App.scriptAddNode(h, 'Database', { x: 900, y: 300 }), s3 = App.scriptAddNode(h, 'Service', { x: 900, y: 500 });
      return { s1: s1.id, s2: s2.id, s3: s3.id, q: q.id, db: db.id };
    }, gid);
    // sopra il Database: riquadro rosso con il motivo, e al rilascio non cambia nulla
    const a = await omni.center(ids.s2), b = await omni.center(ids.db);
    await page.mouse.move(a.x, a.y); await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await expect(page.locator('#overlay text', { hasText: 'che formino l’albero' })).toHaveCount(1);
    await page.mouse.up();
    const parentOf = (id) => page.evaluate((id) => { const l = App.canvas().layers.flatMap(x => x.objects).find(o => o.type === 'line' && o.to === id); return l && [l.from, l.ptype]; }, id);
    expect(await parentOf(ids.s2)).toEqual([ids.s1, 'calls']);
    // sopra la Coda neppure: da Coda a Servizio c'è solo «consumes», che è cross-link e non fa l'albero
    await omni.dragScreen(await omni.center(ids.s2), await omni.center(ids.q));
    expect(await parentOf(ids.s2)).toEqual([ids.s1, 'calls']);
    // sopra un altro Servizio: ammesso
    await omni.dragScreen(await omni.center(ids.s2), await omni.center(ids.s3));
    expect(await parentOf(ids.s2)).toEqual([ids.s3, 'calls']);
  });

  test('11.40 .oc: il contenitore di ogni stato e l’origine del tempo si salvano; righello e dati derivati no', async ({ omni, page }) => {
    const { gid, ids } = await build5(omni, page, STATES, {
      S: ['State', { name: 'Attivo' }, { x: 300, y: 300, w: 300, h: 200 }],
      A: ['State', { name: 'Pronto' }, { x: 360, y: 380 }],
    });
    expect((await part(page, ids.A)).pparent).toBe(ids.S);
    const doc = await page.evaluate(async () => { const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes); return JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('document.json')))); });
    const all = [], walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.id) all.push(v); Object.values(v).forEach(walk); } }; walk(doc);
    const A = all.find(o => o.id === ids.A), S = all.find(o => o.id === ids.S);
    expect(A.pparent).toBe(ids.S);
    for (const k of ['layoutBox', '_ppos', '_pbox', 'layoutRankKey']) { expect(A[k]).toBeUndefined(); expect(S[k]).toBeUndefined(); }
    await omni.reopen();
    expect((await part(page, ids.A)).pparent).toBe(ids.S);
  });

  test('11.41 .oc del Gantt: l’origine del tempo si salva, il righello si rifà all’apertura', async ({ omni, page }) => {
    const { gid } = await build5(omni, page, GANTT, { a: ['Task', { name: 'Analisi', phase: 'Studio', start: '2026-01-05', duration: 5 }] });
    const doc = await page.evaluate(async () => { const bytes = await OgClone.write(App.doc), zip = OgClone.zipRead(bytes); return JSON.parse(new TextDecoder().decode(await OgClone.entryBytes(zip.get('document.json')))); });
    const g = doc.canvases.flatMap(c => c.groups || []).find(x => x.id === gid);
    expect(g.layout.timeOrigin).toBe(20458);   // 2026-01-05 in giorni dal 1970
    expect(g.layout.time).toBeUndefined();
    await omni.reopen();
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('.time-ruler-band text').length)).toBeGreaterThan(0);
  });

});
