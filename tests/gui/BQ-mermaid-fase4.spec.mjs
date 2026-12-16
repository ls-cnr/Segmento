// Sezione 47 – Mermaid, fase 4 (docs/ANALISI_MERMAID.md): «Mermaid» nella barra dei Comandi scarica l'oggetto come .mmd;
// esportato e reimportato, ogni oggetto torna con lo stesso modello. «Importa» accanto a «Esporta» nella barra in alto (2026-12-16).
import { test, expect } from './support/omni.mjs';

test.use({ trace: 'off' });

async function openMermaid(omni, page) {
  await omni.openPanel('commands');
  await page.locator('#command-search').fill('Importa');
  await page.locator('.command-row', { hasText: 'Importa…' }).first().click();
  await expect(page.locator('.import-sheet')).toBeVisible();
  await page.locator('.im-fmt', { hasText: 'Mermaid' }).click();
}
async function ready(page) {
  await expect(page.locator('.im-go:enabled, .im-error.err')).toBeVisible({ timeout: 15_000 });
  if (await page.locator('.im-go:enabled').count()) await expect(page.locator('.im-preview img')).toBeVisible({ timeout: 15_000 });
}
async function importText(omni, page, text) {
  await openMermaid(omni, page);
  await page.locator('.im-text').fill(text); await page.waitForTimeout(450); await ready(page);
  await page.locator('.im-go').click();
  await expect(page.locator('.import-report')).toBeVisible();
  await page.locator('.import-report button').click();
  return page.evaluate(() => { const c = App.canvas(); return c.groups[c.groups.length - 1].id; });
}
// The model of a complex object, without positions and ids: what an export and an import must keep
const model = (page, gid) => page.evaluate((gid) => {
  const h = App.host(gid), byId = Object.fromEntries(h.objects.map(o => [o.id, o]));
  const header = (o) => o && o.layoutLane === 'lane' ? o : o && byId[o.layoutLaneId];
  const name = (o) => !o ? null : o.uml ? o.uml.name : o.pattrs?.name ?? (o.ptype && o.ptype !== 'State' ? o.ptype : null) ?? (o.layoutLaneId ? 'act:' + header(o)?.text : o.text);
  const seq = h.layout.kind === 'sequence';
  const nodes = h.objects.filter(o => o.type !== 'line' && !Layout.isHeader(o)).map(o => JSON.stringify({
    n: name(o), shape: seq || o.uml || o.ptype ? undefined : o.shape, round: seq || o.uml || o.ptype ? undefined : +o.radius > 0, uml: o.uml, ptype: o.ptype, pattrs: o.pattrs,
    lane: seq ? undefined : header(o)?.text, parent: name(byId[o.pparent]) })).sort();
  const lines = h.objects.filter(o => o.type === 'line').map(o => ({ y: Math.min(...o.points.map(p => p.y)), v: JSON.stringify({
    from: name(byId[o.from]), to: name(byId[o.to]), text: o.text || '', rel: o.umlRel, ends: o.umlEnds, msg: o.seqMsg, pattrs: o.pattrs, dash: (o.stroke?.pattern || 'solid') !== 'solid' }) }));
  lines.sort((a, b) => seq ? a.y - b.y : a.v < b.v ? -1 : 1);
  const lanes = h.objects.filter(o => o.layoutLane === 'lane').sort((a, b) => a.layoutOrder - b.layoutOrder).map(o => o.text);
  return { type: h.layout.type, kind: h.layout.kind || null, profile: h.layout.profile?.id || null, name: h.name || null, lanes, nodes, lines: lines.map(l => l.v) };
}, gid);
const exportText = (page, gid) => page.evaluate((gid) => { App.enterFocus(gid); App.selection = []; App.changed(); return App.mermaidExport(); }, gid);

const SAMPLES = {
  tree: ['flowchart', `flowchart LR
  A[Capo] --> B(Uno)
  A --> C{Due}
  C -->|sì| D((Tre))
  C -.-> E[["Quattro, con virgola"]]`],
  mindmap: ['mindmap', `mindmap
  root((Segmento))
    Disegno
      Forme
      Linee
    Oggetti[Oggetti complessi]
      Gantt
    Esporta)Formati(
    Note{{Appunti}}`],
  class: ['classDiagram', `classDiagram
  class Animal {
    <<abstract>>
    +String name
    +makeSound() void
  }
  class Duck { +swim(); +int wings }
  class Flyer
  <<interface>> Flyer
  class Box~T~
  class Spazio["Spazio vitale"]
  Animal <|-- Duck
  Duck ..|> Flyer
  Zoo "1" *-- "many" Animal : ospita
  Zoo o-- Keeper
  Zoo --> Box
  Keeper ..> Duck
  Spazio -- Zoo`],
  activity: ['flowchart', `flowchart TD
  subgraph U[Utente]
    a([Inizio]) --> b[Ordina]
  end
  subgraph S["Sistema"]
    c{Disponibile?} -->|sì| d[Spedisci]
  end
  b --> c
  c -->|no| e[Avvisa]`],
  sequence: ['sequenceDiagram', `sequenceDiagram
  participant A as Alice
  participant B as Bob
  A->>+B: ciao
  B->>B: pensa
  B-->>-A: risposta
  A-)B: notifica
  create participant C as Carla
  A->>C: crea
  A->>+C: lavora
  C-->>-A: fatto
  destroy C
  A->>C: fine`],
  state: ['stateDiagram-v2', `stateDiagram-v2
  [*] --> Spento
  Spento --> Acceso : premi [carica] / accendi
  state Acceso {
    [*] --> Lento
    Lento --> Veloce : su
    Veloce --> Lento : giù
    Veloce --> [*]
  }
  state "In pausa" as P
  Acceso --> P : ferma
  P --> Spento
  Spento --> [*]`],
  er: ['erDiagram', `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE-ITEM : contains
  CUSTOMER |o--|| ADDRESS : "lives at"
  CUSTOMER {
    int id PK
    string name
  }
  ORDER {
    int id PK
    date created
  }`],
};

test.describe('47 Mermaid, fase 4', () => {
  for (const [k, [keyword, text]] of Object.entries(SAMPLES)) {
    test(`47.${Object.keys(SAMPLES).indexOf(k) + 1} ${k}: esportato in Mermaid e reimportato, torna lo stesso modello`, async ({ omni, page }) => {
      const g1 = await importText(omni, page, text), m1 = await model(page, g1);
      const mmd = await exportText(page, g1);
      expect(mmd).toContain(keyword);
      if (k === 'sequence') { // valid Mermaid: nothing on a lifeline after its destruction
        const after = mmd.split('destroy ')[1].split('\n').slice(1).join('\n');
        expect(after).not.toMatch(/activate P3|deactivate P3/);
        expect(mmd).toContain('create participant P3 as Carla');
      }
      await page.evaluate(() => App.newDocument());
      const g2 = await importText(omni, page, mmd), m2 = await model(page, g2);
      expect(m2).toEqual(m1);
    });
  }

  test('47.8 il comando «Mermaid» nella barra dei Comandi: c\'è per i sette oggetti, non per gli altri; scarica un .mmd col nome dell\'oggetto', async ({ omni, page }) => {
    const has = (kind) => page.evaluate(async (kind) => {
      App.blankDocument();
      let gid;
      if (kind === 'statechart' || kind === 'er' || kind === 'goal-model') { await Profile.load?.(); gid = App.createDiagram('script', { x: 40, y: 40, source: PROFILE_BUILTIN.find(x => x.file === kind).source }); }
      else gid = App.createDiagram(kind, { x: 40, y: 40 });
      App.enterFocus(gid); App.selection = []; App.changed();
      await new Promise(r => setTimeout(r, 150));
      return !!document.querySelector('[data-layout-op="mermaid"]');
    }, kind);
    for (const k of ['hierarchical', 'radial', 'class', 'activity', 'sequence', 'statechart', 'er']) expect(await has(k), k).toBe(true);
    for (const k of ['orthogonal', 'gantt', 'goal-model']) expect(await has(k), k).toBe(false);
    await page.evaluate(() => { App.blankDocument(); const gid = App.createDiagram('class', { x: 40, y: 40 }); App.canvas().groups.find(g => g.id === gid).name = 'Dominio'; App.enterFocus(gid); App.selection = []; App.changed(); });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-layout-op="mermaid"]').click()]);
    expect(dl.suggestedFilename()).toBe('Dominio.mmd');
    const text = await (await dl.createReadStream()).toArray().then(b => Buffer.concat(b).toString('utf8'));
    expect(text).toContain('title: Dominio'); expect(text).toContain('classDiagram');
  });

  test('47.9 «Importa» accanto a «Esporta» nella barra in alto apre l\'importazione', async ({ page }) => {
    const imp = page.locator('#tb-import'), exp = page.locator('#tb-export');
    await expect(imp).toBeVisible(); await expect(imp).toContainText('Importa');
    const [a, b] = [await imp.boundingBox(), await exp.boundingBox()];
    expect(b.x - (a.x + a.width)).toBeLessThan(12); // subito prima di Esporta
    await imp.click();
    await expect(page.locator('.import-sheet')).toBeVisible();
  });
});
