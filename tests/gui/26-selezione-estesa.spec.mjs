// 2.13 Selezione estesa: Oggetti simili (confronto degli attributi di stile, criteri da ignorare, livello o area)
// e Oggetti connessi (estensione a catena lungo le linee, antenati, discendenti), con la barra in alto per affinare.
import { test, expect } from './support/omni.mjs';

const bar = (page) => page.locator('#select-bar');
const sorted = (a) => [...a].sort();
/** Usa i comandi della barra dei Comandi (Oggetti simili in vista, Oggetti connessi anche in «Altro»); le direzioni restano nella barra Connessi. */
async function command(omni, page, label) {
  const id = label === 'Oggetti simili' ? 'edit.similarObjects' : 'edit.connectedObjects';
  const direct = page.locator(`[data-bar-cmd="${id}"]`);
  if (await direct.count()) await direct.click();
  else { await page.locator('[data-bar-more]').click(); await page.locator('.popup-menu .pm-item', { hasText: label === 'Oggetti simili' ? 'Oggetti simili' : 'Oggetti connessi' }).click(); }
  if (label === 'Antenati' || label === 'Discendenti')
    await bar(page).locator(`[data-dir="${label === 'Antenati' ? 'up' : 'down'}"]`).click();
}
/** Imposta stile e sagoma di un oggetto disegnato (preparazione della scena). */
const style = (page, id, props) => page.evaluate(([id, props]) => { Object.assign(App.find(id), props); App.changed(); }, [id, props]);
const fill = (color) => ({ fill: { type: 'solid', color, color2: '#ffffff', angle: 90 } });
const criterion = (page, label) => bar(page).locator('.sel-crit label', { hasText: label }).locator('input');

test.describe('2.13 Selezione estesa', () => {
  test('2.13.1 Oggetti simili: stessa sagoma e stile; i criteri si ignorano dalla barra; Fine la chiude', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 100, 60), b = await omni.drawShape(220, 60, 100, 60);
    const c = await omni.drawShape(380, 60, 100, 60), d = await omni.drawShape(60, 200, 100, 60);
    const e = await omni.drawLine({ x: 260, y: 220 }, { x: 420, y: 260 });
    await style(page, a.id, fill('#ff3b30')); await style(page, b.id, fill('#ff3b30'));
    await style(page, c.id, fill('#007aff')); await style(page, d.id, { shape: 'Circle', ...fill('#ff3b30') });
    await omni.key('Escape'); await omni.clickObj(a.id);
    await command(omni, page, 'Oggetti simili');
    await expect(bar(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute('aria-label', 'Oggetti simili');
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id]));
    await expect(bar(page).locator('[data-sel-count]')).toHaveText('2 oggetti');
    // i criteri delle linee non valgono per una forma
    await expect(criterion(page, 'Tipo di linea')).toBeDisabled();
    await expect(criterion(page, 'Punte')).toBeDisabled();
    await expect(criterion(page, 'Dimensioni')).not.toBeChecked();
    // ignorando il riempimento entra il rettangolo blu
    await criterion(page, 'Riempimento').uncheck();
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id, c.id]));
    // con il riempimento ma senza la sagoma entra l'ellisse rossa
    await criterion(page, 'Riempimento').check();
    await criterion(page, 'Sagoma').uncheck();
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id, d.id]));
    expect(await omni.selection()).not.toContain(e.id);
    await bar(page).locator('[data-sel-done]').click();
    await expect(bar(page)).toBeHidden();
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id, d.id]));
  });

  test('2.13.2 Oggetti simili: nel livello o in tutta l\'area; una linea trova le linee uguali; Esc e un clic chiudono la barra', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 100, 60), b = await omni.drawShape(220, 60, 100, 60);
    const l1 = await omni.drawLine({ x: 60, y: 300 }, { x: 200, y: 300 }), l2 = await omni.drawLine({ x: 60, y: 360 }, { x: 200, y: 360 });
    await style(page, l2.id, { head: 'filledArrow' });
    await page.evaluate(() => App.addLayer()); // nuovo livello attivo
    await omni.drawShape(380, 60, 100, 60);
    const c = await omni.obj((await omni.selection())[0]); // il livello nuovo sta sopra: la forma nuova non è l'ultima dell'area
    expect(await page.evaluate(([x, y]) => App.layerOf(x).id !== App.layerOf(y).id, [c.id, a.id])).toBe(true);
    await omni.key('Escape'); await omni.clickObj(a.id);
    await command(omni, page, 'Oggetti simili');
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id]));
    await bar(page).locator('[data-scope]').selectOption('area');
    expect(sorted(await omni.selection())).toEqual(sorted([a.id, b.id, c.id]));
    await omni.key('Escape');
    await expect(bar(page)).toBeHidden();
    // una linea: le punte contano, finché non si ignorano
    await omni.clickEmpty(); await omni.clickObj(l1.id);
    await command(omni, page, 'Oggetti simili');
    expect(await omni.selection()).toEqual([l1.id]);
    await expect(criterion(page, 'Sagoma')).toBeDisabled();
    await criterion(page, 'Punte').uncheck();
    expect(sorted(await omni.selection())).toEqual(sorted([l1.id, l2.id]));
    // un clic sul disegno cambia la selezione e chiude la barra
    await omni.clickAt(300, 480);
    expect(await omni.selection()).toEqual([]);
    await expect(bar(page)).toBeHidden();
  });

  test('2.13.3 Oggetti connessi: vicini diretti, poi la catena intera con il cursore; antenati e discendenti', async ({ omni, page }) => {
    const A = await omni.drawShape(40, 80, 80, 50), B = await omni.drawShape(200, 80, 80, 50);
    const C = await omni.drawShape(360, 80, 80, 50), D = await omni.drawShape(520, 80, 80, 50);
    const X = await omni.drawShape(200, 260, 80, 50);
    const ab = await omni.drawLine(A.id, B.id), bc = await omni.drawLine(B.id, C.id), cd = await omni.drawLine(C.id, D.id);
    expect([(await omni.obj(ab.id)).from, (await omni.obj(ab.id)).to]).toEqual([A.id, B.id]);
    await omni.key('Escape'); await omni.clickObj(B.id);
    await command(omni, page, 'Oggetti connessi');
    await expect(bar(page)).toHaveAttribute('aria-label', 'Oggetti connessi');
    expect(sorted(await omni.selection())).toEqual(sorted([A.id, B.id, C.id, ab.id, bc.id]));
    const range = bar(page).locator('[data-depth]');
    await expect(range).toHaveAttribute('max', '2');
    await range.fill('2');
    expect(sorted(await omni.selection())).toEqual(sorted([A.id, B.id, C.id, D.id, ab.id, bc.id, cd.id]));
    await expect(bar(page).locator('[data-depth-out]')).toContainText('tutta');
    expect(await omni.selection()).not.toContain(X.id);
    // antenati: a monte di B solo A
    await bar(page).locator('[data-dir="up"]').click();
    expect(sorted(await omni.selection())).toEqual(sorted([A.id, B.id, ab.id]));
    // discendenti: a valle di B fino in fondo
    await bar(page).locator('[data-dir="down"]').click();
    expect(sorted(await omni.selection())).toEqual(sorted([B.id, C.id, D.id, bc.id, cd.id]));
    await bar(page).locator('[data-dir="down"]').evaluate(b => b.getAttribute('aria-pressed')).then(v => expect(v).toBe('true'));
    // il cursore limita anche i discendenti
    await bar(page).locator('[data-depth]').fill('1');
    expect(sorted(await omni.selection())).toEqual(sorted([B.id, C.id, bc.id]));
    await bar(page).locator('[data-sel-done]').click();
    await expect(bar(page)).toBeHidden();
    // i comandi Antenati e Discendenti aprono la barra già nella loro direzione, fino in fondo
    await omni.clickEmpty(); await omni.clickObj(D.id);
    await command(omni, page, 'Antenati');
    expect(sorted(await omni.selection())).toEqual(sorted([A.id, B.id, C.id, D.id, ab.id, bc.id, cd.id]));
    await expect(bar(page).locator('[data-dir="up"]')).toHaveClass(/on/);
  });

  test('2.13.4 in una gerarchia: antenati di una foglia fino alla radice, discendenti della radice; le altre foglie restano fuori', async ({ omni, page }) => {
    await page.locator('[data-rail-object]').click();
    await page.locator('#object-flyout [data-object-kind="hierarchical"]').click();
    await omni.clickAt(200, 150);
    const gid = await page.evaluate(() => App.selectedDiagram()?.id);
    const parts = await page.evaluate((gid) => App.host(gid).objects.map(o => ({ id: o.id, type: o.type, text: o.text, from: o.from, to: o.to, x: o.x, y: o.y, w: o.w, h: o.h })), gid);
    const shapes = parts.filter(p => p.type !== 'line'), lines = parts.filter(p => p.type === 'line');
    const root = shapes.find(s => s.text === 'Radice'), leaves = shapes.filter(s => s.id !== root.id);
    expect(leaves.length).toBe(2);
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2); // entra nell'oggetto
    const leaf = leaves[0];
    await omni.clickAt(leaf.x + leaf.w / 2, leaf.y + leaf.h / 2);
    expect(await omni.selection()).toEqual([leaf.id]);
    await command(omni, page, 'Antenati');
    const up = lines.find(l => l.to === leaf.id);
    expect(sorted(await omni.selection())).toEqual(sorted([leaf.id, root.id, up.id]));
    expect(await page.evaluate(() => App.focusGroup)).toBe(gid); // si resta dentro l'oggetto
    await omni.key('Escape'); await expect(bar(page)).toBeHidden();
    const other = leaves[1]; // un clic su un oggetto già selezionato non cambia la selezione: prima l'altra foglia
    await omni.clickAt(other.x + other.w / 2, other.y + other.h / 2);
    await omni.clickAt(root.x + root.w / 2, root.y + root.h / 2);
    expect(await omni.selection()).toEqual([root.id]);
    await command(omni, page, 'Discendenti');
    expect(sorted(await omni.selection())).toEqual(sorted(parts.map(p => p.id)));
    // risalire dalla radice non trova niente sopra
    await bar(page).locator('[data-dir="up"]').click();
    expect(await omni.selection()).toEqual([root.id]);
    await expect(bar(page).locator('[data-depth]')).toBeDisabled();
  });
});
