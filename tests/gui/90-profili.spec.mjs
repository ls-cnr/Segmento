// 11. Profili di dominio, fasi 0 e 1 (docs/PROFILO_LINGUAGGIO.md, docs/ANALISI_PROFILO_DOMINIO.md): il profilo YAML di un
// oggetto complesso Script si legge e si valida con riga e colonna di ogni errore; lo Script si crea dal menu Oggetto
// con il profilo di partenza (architettura a servizi), eredita il layout che il profilo estende, mostra nell'inspector
// lo stato del profilo; il file .oc diventa 1.1 e uno Script illeggibile si ripara.
import { test, expect, MOD } from './support/omni.mjs';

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

test.describe('11. Profili di dominio (fase 0)', () => {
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

  test('11.3 sintassi YAML: errori con la riga, chiavi doppie, «no» resta testo, ancore e testi su più righe; check è rimandato', async ({ page }) => {
    expect((await check(page, 'nodes:\n  A: { ports: [in\n  B: 1\n')).errors[0]).toMatch(/^3:3 Sintassi YAML: /);
    expect((await check(page, 'id: a\nid: b\nnodes: { A: }\n')).errors).toEqual(['2:1 Questa chiave compare due volte nella stessa mappa.']);
    // YAML 1.2: «no» è un valore di un enum, non falso; un'ancora si riusa; «check» (Lua) è accettato con un avviso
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
    expect(r).toEqual({ ok: true, errors: [], warnings: ['7:1 «check» (regole in Lua) non è ancora usato: arriverà in una versione successiva.'] });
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

  test('11.9 con index.html aperto come file (file://) la libreria dei profili si carica lo stesso', async ({ page }) => {
    await page.goto(new URL('../../index.html', import.meta.url).href);
    await page.waitForFunction(() => window.App?.doc && window.Profile);
    expect(await page.evaluate(() => location.protocol)).toBe('file:');
    expect(await page.evaluate(async () => (await Profile.check(Profile.template())).ok)).toBe(true);
  });
});
