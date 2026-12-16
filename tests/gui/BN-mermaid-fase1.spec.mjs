// Sezione 44 – Mermaid, fase 1 (docs/ANALISI_MERMAID.md): riconoscimento del tipo; un diagramma di flusso diventa da
// solo Attività (con sottografi: una corsia ciascuno), Gerarchico (un albero) od Ortogonale; un diagramma di sequenza
// diventa l'oggetto Sequenza, con attivazioni e tipi di messaggio (2026-12-16).
import { test, expect } from './support/omni.mjs';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'import');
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
async function chooseFile(page, name) {
  const fc = page.waitForEvent('filechooser');
  await page.locator('.im-choose').click();
  await (await fc).setFiles({ name, mimeType: '', buffer: await readFile(join(FIX, name)) });
  await ready(page);
}
async function doImport(page) {
  await page.locator('.im-go').click();
  await expect(page.locator('.import-report')).toBeVisible();
  const report = await page.locator('.import-report .modal-body').innerText();
  await page.locator('.import-report button').click();
  return report;
}
const diagram = (page) => page.evaluate(() => {
  const c = App.canvas(), g = c.groups[c.groups.length - 1], h = App.host(g.id), byId = Object.fromEntries(h.objects.map(o => [o.id, o]));
  const lanes = h.objects.filter(o => o.layoutLane === 'lane').sort((a, b) => a.layoutOrder - b.layoutOrder);
  return {
    name: g.name, layout: { type: g.layout.type, kind: g.layout.kind, orient: g.layout.orient, direction: g.layout.direction },
    lanes: lanes.map(l => l.text), created: lanes.map(l => +l.layoutCreated || 0),
    nodes: h.objects.filter(o => o.type !== 'line' && !o.layoutLane).map(o => ({ text: o.text, lane: byId[o.layoutLaneId]?.text ?? null, x: o.x, y: o.y, w: o.w, h: o.h })),
    lines: h.objects.filter(o => o.type === 'line').map(o => ({ text: o.text, kind: o.seqMsg || null, head: o.head, pattern: o.stroke.pattern, from: byId[o.from]?.layoutLaneId ? byId[byId[o.from].layoutLaneId].text : byId[o.from]?.text, to: byId[o.to]?.layoutLane ? 'head:' + byId[o.to].text : byId[o.to]?.layoutLaneId ? byId[byId[o.to].layoutLaneId].text : byId[o.to]?.text, ys: o.points.map(p => Math.round(p.y)) })),
    crosses: (Layout.lanes(h)?.lanes || []).map(l => !!l.cross),
  };
});

test.describe('44 Mermaid, fase 1', () => {
  test('44.1 il tipo si riconosce: la sequenza non ha opzioni, il diagramma di flusso solo la direzione; la riga sotto il nome dice cosa diventa', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, 'sequenceDiagram\n  A->>B: ciao');
    await expect(page.locator('.import-sheet [data-opt="graph.result"]')).toHaveCount(0);
    await expect(page.locator('.im-graphopts')).toContainText('Diventa un diagramma di Sequenza');
    await expect(page.locator('.im-meta')).toContainText('diventa Sequenza');
    await paste(page, 'flowchart TD\n  A --> B\n  A --> C');
    await expect(page.locator('.import-sheet [data-opt="graph.result"]')).toHaveCount(1);
    await expect(page.locator('.import-sheet [data-opt="graph.engine"]')).toHaveCount(0);
    await expect(page.locator('.import-sheet [data-opt="graph.direction"]')).toHaveCount(1);
    await expect(page.locator('.im-meta')).toContainText('diventa Gerarchico');
    // il menu dice già quale oggetto complesso diventa; forme indipendenti: niente da scegliere
    await expect(page.locator('.import-sheet [data-opt="graph.result"] option').first()).toHaveText('Oggetto complesso: Gerarchia');
    await page.locator('.import-sheet [data-opt="graph.result"]').selectOption('shapes'); await ready(page);
    await expect(page.locator('.import-sheet [data-opt="graph.engine"]')).toHaveCount(0);
    await expect(page.locator('.import-sheet [data-opt="graph.direction"]')).toHaveCount(0);
    await expect(page.locator('.import-sheet [data-opt="graph.edges"]')).toHaveCount(0);
    await expect(page.locator('.im-meta')).not.toContainText('diventa');
    // un file di sequenza scelto in un'altra scheda va nella scheda Mermaid
    await page.locator('.im-fmt', { hasText: 'SVG' }).click();
    await chooseFile(page, 'sequenza.mmd');
    await expect(page.locator('.im-fmt.on > span')).toHaveText('Mermaid');
    await expect(page.locator('.im-meta')).toContainText('diventa Sequenza');
  });

  test('44.2 un albero diventa Gerarchico, un grafo con un ciclo Ortogonale', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, 'graph LR\n  R[Radice] --> A & B\n  A --> C');
    await doImport(page);
    let d = await diagram(page);
    expect(d.layout).toMatchObject({ type: 'hierarchical', direction: 'LR' });
    await openMermaid(omni, page);
    await paste(page, 'flowchart TD\n  A --> B --> C --> A');
    await expect(page.locator('.im-meta')).toContainText('diventa Ortogonale');
    await doImport(page);
    d = await diagram(page);
    expect(d.layout.type).toBe('orthogonal');
    const y = Object.fromEntries(d.nodes.map(n => [n.text, n.y]));
    expect(y.B).toBeGreaterThan(y.A); expect(y.C).toBeGreaterThan(y.B); // disposti dall'alto in basso, poi lasciati dove sono
  });

  test('44.3 con sottografi diventa Attività: una corsia per sottografo, i nodi fuori in un\'altra; LR dà le corsie orizzontali', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await chooseFile(page, 'corsie.mmd');
    await expect(page.locator('.im-meta')).toContainText('diventa Attività');
    await doImport(page);
    let d = await diagram(page);
    expect(d.layout).toMatchObject({ type: 'swimlane', kind: 'activity', orient: 'vertical' });
    expect(d.lanes).toEqual(['Cliente', 'Il negozio', 'Corsia 3']);
    const lane = Object.fromEntries(d.nodes.map(n => [n.text, n.lane]));
    expect(lane).toEqual({ Ordina: 'Cliente', Paga: 'Cliente', 'Disponibile?': 'Il negozio', Spedisci: 'Il negozio', Rimborsa: 'Il negozio', Fine: 'Corsia 3' });
    const n = Object.fromEntries(d.nodes.map(o => [o.text, o]));
    expect(n['Disponibile?'].y).toBeGreaterThan(n.Paga.y); // il flusso scende
    expect(Math.abs(n.Spedisci.y - n.Rimborsa.y)).toBeLessThan(1); // stesso livello, affiancati senza toccarsi
    expect(Math.min(n.Rimborsa.x, n.Spedisci.x) + n.Spedisci.w).toBeLessThan(Math.max(n.Rimborsa.x, n.Spedisci.x));
    expect(d.lines).toHaveLength(6);
    await openMermaid(omni, page);
    await paste(page, 'flowchart LR\n  subgraph Uno\n    A --> B\n  end\n  subgraph Due\n    C\n  end\n  B --> C');
    await doImport(page);
    d = await diagram(page);
    expect(d.layout).toMatchObject({ kind: 'activity', orient: 'horizontal' });
    expect(d.lanes).toEqual(['Uno', 'Due']);
  });

  test('44.4 sequenza: partecipanti, tipi di messaggio, creazione e distruzione; il resoconto dice cosa manca', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await chooseFile(page, 'sequenza-completa.mmd');
    const report = await doImport(page);
    expect(report).toContain('Attori');
    expect(report).toContain('Note');
    expect(report).toContain('Frammenti combinati');
    const d = await diagram(page);
    expect(d.name).toBe('Ordine online');
    expect(d.layout).toMatchObject({ type: 'swimlane', kind: 'sequence' });
    expect(d.lanes).toEqual(['Cliente', 'Server', 'Database']);
    const kinds = d.lines.map(l => [l.text.replace(/^«\w+»\n/, ''), l.kind, l.from, l.to]);
    expect(kinds).toEqual([
      ['1. richiesta', 'sync', 'Cliente', 'Server'],
      ['2. controlla', 'self', 'Server', 'Server'],
      ['3. apri', 'create', 'Server', 'head:Database'],
      ['4. scrivi', 'async', 'Server', 'Database'],
      ['5. ok', 'reply', 'Database', 'Server'],
      ['6. chiudi', 'destroy', 'Server', 'head:Database'], // the destruction ends on the lifeline (its lane), where the X is
      ['7. stato', 'reply', 'Server', 'Cliente'],
      ['8. risposta', 'reply', 'Server', 'Cliente'],
    ]);
    const L = Object.fromEntries(d.lines.map(l => [l.kind + l.text.slice(-6), l]));
    for (const l of d.lines.filter(x => x.kind !== 'self')) expect(new Set(l.ys).size).toBe(1); // orizzontali
    const ys = d.lines.filter(x => x.kind !== 'self').map(l => l.ys[0]);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys); // nell'ordine del testo, dall'alto
    expect(d.lines.find(l => l.kind === 'reply')).toMatchObject({ head: 'openArrow', pattern: 'dash' });
    expect(d.lines.find(l => l.kind === 'async')).toMatchObject({ head: 'openArrow', pattern: 'solid' });
    expect(d.created[2]).toBeGreaterThan(0); // la testa del Database scende al messaggio che lo crea
    expect(d.crosses).toEqual([false, false, true]); // la sua linea di vita finisce con la X
    expect(L).toBeTruthy();
  });

  test('44.5 attivazioni: + e - sul messaggio, activate e deactivate; i messaggi arrivano sull\'attivazione aperta', async ({ omni, page }) => {
    await openMermaid(omni, page);
    await paste(page, 'sequenceDiagram\n  A->>+B: uno\n  B->>C: due\n  activate C\n  C-->>B: tre\n  deactivate C\n  B-->>-A: quattro\n  A->>B: cinque');
    await doImport(page);
    const d = await diagram(page);
    const on = (lane) => d.nodes.filter(n => n.lane === lane).sort((a, b) => a.y - b.y);
    const B = on('B'), C = on('C');
    expect(B).toHaveLength(2); // l'attivazione aperta da + e chiusa da -, poi una nuova per «cinque»
    expect(C).toHaveLength(1); // activate: il messaggio «due» arriva sull'attivazione esplicita, senza un'altra prima
    const y = Object.fromEntries(d.lines.map(l => [l.text, l.ys[0]]));
    expect(y.uno).toBeGreaterThan(B[0].y); expect(y.quattro).toBeLessThan(B[0].y + B[0].h); // + e - la delimitano
    expect(y.cinque).toBeGreaterThan(B[0].y + B[0].h);
    expect(y['due']).toBeGreaterThan(C[0].y); expect(y['tre']).toBeLessThan(C[0].y + C[0].h);
  });
});
