// Sezione 45 – Mermaid, fase 2 (docs/ANALISI_MERMAID.md): diagrammi di classi → Classi UML, di stato → Statechart,
// entità-relazione → Entità-relazione (questi ultimi due sono Script dei profili della libreria) (2026-12-16).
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
async function paste(page, text) { await page.locator('.im-text').fill(text); await page.waitForTimeout(450); await ready(page); }
async function doImport(page) {
  await page.locator('.im-go').click();
  await expect(page.locator('.import-report')).toBeVisible();
  const report = await page.locator('.import-report .modal-body').innerText();
  await page.locator('.import-report button').click();
  return report;
}
const last = (page) => page.evaluate(() => {
  const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id), byId = Object.fromEntries(h.objects.map(o => [o.id, o]));
  const name = (o) => o ? (o.uml ? o.uml.name : o.pattrs?.name ?? o.ptype ?? o.text) : null;
  return {
    name: g.name, type: g.layout.type, kind: g.layout.kind, profile: g.layout.profile?.id || null,
    nodes: h.objects.filter(o => o.type !== 'line').map(o => ({ id: o.id, name: name(o), ptype: o.ptype || null, uml: o.uml || null, pattrs: o.pattrs || null, parent: name(byId[o.pparent]), x: o.x, y: o.y, w: o.w, h: o.h })),
    lines: h.objects.filter(o => o.type === 'line').map(o => ({ from: name(byId[o.from]), to: name(byId[o.to]), fromType: byId[o.from]?.ptype, toType: byId[o.to]?.ptype, rel: o.umlRel || null, ends: o.umlEnds || null, head: o.head, text: o.text, pattrs: o.pattrs || null })),
  };
});

const CLASSES = `classDiagram
  direction TB
  class Animal {
    <<abstract>>
    +String name
    #int age
    +makeSound() void
  }
  class Duck { +swim(); +int wings }
  class Flyer
  <<interface>> Flyer
  class Box~T~
  Animal <|-- Duck
  Duck ..|> Flyer
  Zoo "1" *-- "many" Animal : ospita
  Zoo o-- Keeper
  Zoo --> Box
  Keeper ..> Duck
  Zoo : +String city
  Zoo : +open()$
  note for Zoo "uno zoo"`;

test.describe('45 Mermaid, fase 2', () => {
  test('45.1 diagramma di classi → Classi UML: tipi, membri, stereotipi, relazioni nel verso giusto con le molteplicità', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, CLASSES);
    await expect(page.locator('.im-graphopts')).toContainText('Classi UML');
    await expect(page.locator('.im-meta')).toContainText('diventa Classi UML');
    const report = await doImport(page);
    expect(report).toContain('Membri statici'); expect(report).toContain('Note');
    const d = await last(page);
    expect(d).toMatchObject({ type: 'orthogonal', kind: 'class' });
    const c = Object.fromEntries(d.nodes.map(n => [n.uml.name, n.uml]));
    expect(Object.keys(c).sort()).toEqual(['Animal', 'Box<T>', 'Duck', 'Flyer', 'Keeper', 'Zoo']);
    expect(c.Animal).toMatchObject({ kind: 'abstract', attrs: '+name : String\n#age : int', ops: '+makeSound() : void' });
    expect(c.Duck).toMatchObject({ kind: 'class', attrs: '+wings : int', ops: '+swim()' });
    expect(c.Flyer.kind).toBe('interface');
    expect(c.Zoo).toMatchObject({ attrs: '+city : String', ops: '+open()' });
    const rel = (r) => d.lines.filter(l => l.rel === r).map(l => [l.from, l.to]);
    expect(rel('generalization')).toEqual([['Duck', 'Animal']]);
    expect(rel('realization')).toEqual([['Duck', 'Flyer']]);
    expect(rel('composition')).toEqual([['Animal', 'Zoo']]); // il rombo dalla parte del tutto
    expect(rel('aggregation')).toEqual([['Keeper', 'Zoo']]);
    expect(rel('association')).toEqual([['Zoo', 'Box<T>']]);
    expect(rel('dependency')).toEqual([['Keeper', 'Duck']]);
    const comp = d.lines.find(l => l.rel === 'composition');
    expect(comp).toMatchObject({ text: 'ospita', head: 'filledDiamond', ends: { from: { mult: 'many' }, to: { mult: '1' } } });
    const y = Object.fromEntries(d.nodes.map(n => [n.uml.name, n.y]));
    expect(y.Animal).toBeLessThan(y.Duck); // la superclasse sopra
    expect(y.Zoo).toBeLessThan(y.Animal); // il tutto sopra la parte
  });

  test('45.2 diagramma di stato → Statechart: stati composti con i loro sottostati, iniziali e finali, transizioni con evento, guardia e azione', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, `stateDiagram-v2
  [*] --> Spento
  Spento --> Acceso : premi [carica] / accendi
  state Acceso {
    [*] --> Lento
    Lento --> Veloce : su
    Veloce --> Lento : giù
  }
  state "In pausa" as P
  Acceso --> P : ferma
  P --> Spento
  Spento --> [*]
  note right of Spento : la batteria`);
    await expect(page.locator('.im-meta')).toContainText('diventa Statechart');
    const report = await doImport(page);
    expect(report).toContain('Note');
    const d = await last(page);
    expect(d).toMatchObject({ kind: 'script', profile: 'statechart', type: 'orthogonal' });
    const count = (t) => d.nodes.filter(n => n.ptype === t).length;
    expect(count('State')).toBe(5); expect(count('Initial')).toBe(2); expect(count('Final')).toBe(1);
    const s = Object.fromEntries(d.nodes.filter(n => n.ptype === 'State').map(n => [n.name, n]));
    expect(Object.keys(s).sort()).toEqual(['Acceso', 'In pausa', 'Lento', 'Spento', 'Veloce']);
    expect(s.Lento.parent).toBe('Acceso'); expect(s.Veloce.parent).toBe('Acceso'); expect(s.Spento.parent).toBe(null);
    for (const k of [s.Lento, s.Veloce]) { // dentro il composto
      expect(k.x).toBeGreaterThan(s.Acceso.x); expect(k.x + k.w).toBeLessThan(s.Acceso.x + s.Acceso.w);
      expect(k.y).toBeGreaterThan(s.Acceso.y); expect(k.y + k.h).toBeLessThan(s.Acceso.y + s.Acceso.h);
    }
    const inner = d.nodes.find(n => n.ptype === 'Initial' && n.parent === 'Acceso'); expect(inner).toBeTruthy();
    const t = d.lines.find(l => l.from === 'Spento' && l.to === 'Acceso');
    expect(t.pattrs).toMatchObject({ event: 'premi', guard: 'carica', action: 'accendi' });
    expect(t.text).toBe('premi [carica] / accendi');
    expect(d.lines.filter(l => l.toType === 'Final')).toHaveLength(1);
    expect(d.lines).toHaveLength(8);
  });

  test('45.3 entità-relazione → Entità-relazione: attributi con le chiavi, relazioni con le cardinalità e il verbo', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE-ITEM : contains
  CUSTOMER |o..|| ADDRESS : "lives at"
  CUSTOMER {
    int id PK
    string name
    string email UK "unica"
  }
  ORDER {
    int id PK
    int customer FK
  }`);
    await expect(page.locator('.im-meta')).toContainText('diventa Entità-relazione');
    const report = await doImport(page);
    expect(report).toContain('Chiavi esterne'); expect(report).toContain('non identificanti');
    const d = await last(page);
    expect(d).toMatchObject({ kind: 'script', profile: 'er' });
    const e = Object.fromEntries(d.nodes.map(n => [n.name, n.pattrs]));
    expect(Object.keys(e).sort()).toEqual(['ADDRESS', 'CUSTOMER', 'LINE-ITEM', 'ORDER']);
    expect(e.CUSTOMER.columns).toEqual([{ name: 'id', type: 'int', pk: true }, { name: 'name', type: 'string', pk: false }, { name: 'email', type: 'string', pk: false }]);
    const r = Object.fromEntries(d.lines.map(l => [l.from + '>' + l.to, l.pattrs]));
    expect(r['CUSTOMER>ORDER']).toMatchObject({ from_card: 'one', to_card: 'zeroOrMany', verb: 'places' });
    expect(r['ORDER>LINE-ITEM']).toMatchObject({ from_card: 'one', to_card: 'oneOrMany', verb: 'contains' });
    expect(r['CUSTOMER>ADDRESS']).toMatchObject({ from_card: 'zeroOrOne', to_card: 'one', verb: 'lives at' });
    const y = Object.fromEntries(d.nodes.map(n => [n.name, n.y]));
    expect(y.CUSTOMER).toBeLessThan(y.ORDER); expect(y.ORDER).toBeLessThan(y['LINE-ITEM']);
    const big = d.nodes.find(n => n.name === 'CUSTOMER'), small = d.nodes.find(n => n.name === 'LINE-ITEM');
    expect(big.h).toBeGreaterThan(small.h); // alto quanto i suoi attributi
  });

  test('45.4 l\'importazione di uno Script si annulla con un ⌘Z e non lascia altro nella cronologia; un tipo non importato dà errore', async ({ omni, page }) => {
    const before = await page.evaluate(() => Model.History.undo.length);
    await openMermaid(omni, page);
    await paste(page, 'stateDiagram\n  [*] --> A\n  A --> B');
    expect(await page.evaluate(() => Model.History.undo.length)).toBe(before); // l'anteprima non tocca il documento
    await doImport(page);
    expect(await page.evaluate(() => Model.History.undo.length)).toBe(before + 1);
    expect(await page.evaluate(() => App.allObjects().length)).toBeGreaterThan(0);
    await omni.cmd('z');
    expect(await page.evaluate(() => App.allObjects().length)).toBe(0);
    await openMermaid(omni, page);
    await page.locator('.im-text').fill('pie title Animali\n  "Cani" : 3');
    await expect(page.locator('.im-error')).toContainText('per ora si importano solo i diagrammi di flusso, di sequenza, di classi, di stato ed entità-relazione');
  });
});
