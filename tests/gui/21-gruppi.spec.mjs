// 2.8 Gruppi: raggruppa elementi eterogenei, gerarchia nei Livelli, gruppi annidati, modalità focus.
import { test, expect, MOD } from './support/omni.mjs';

const groups = (page) => page.evaluate(() => JSON.parse(JSON.stringify(App.canvas().groups || [])));
const groupOf = async (omni, id) => (await omni.obj(id)).group || null;

/** Disegna una forma, una linea libera e un testo e li raggruppa con ⇧⌘G. */
async function grouped(omni) {
  const a = await omni.drawShape(80, 80, 120, 70);
  const l = await omni.drawLine({ x: 240, y: 90 }, { x: 340, y: 150 });
  const t = await omni.addText(100, 220, 'Etichetta');
  await omni.key('Escape'); await omni.clickEmpty();
  await omni.clickObj(a.id); await omni.clickObj(l.id, { mods: ['Shift'] }); await omni.clickObj(t.id, { mods: ['Shift'] });
  await omni.kb.press(`${MOD}+Shift+g`);
  return { a, l, t };
}

test.describe('2.8 Gruppi', () => {
  test('2.8.1 ⇧⌘G raggruppa elementi eterogenei (forma, linea, testo)', async ({ omni, page }) => {
    const { a, l, t } = await grouped(omni);
    const gs = await groups(page);
    expect(gs).toHaveLength(1);
    for (const o of [a, l, t]) expect(await groupOf(omni, o.id)).toBe(gs[0].id);
    expect((await omni.selection()).sort()).toEqual([a.id, l.id, t.id].sort());
    await expect(omni.heading()).toContainText('Gruppo');
    expect((await omni.panes())[0]).toBe('group');
  });

  test('2.8.2 pulsanti Raggruppa / Separa nell\'inspector', async ({ omni, page }) => {
    const a = await omni.drawShape(60, 60, 80, 40), b = await omni.drawShape(220, 60, 80, 40);
    await omni.clickObj(a.id); await omni.clickObj(b.id, { mods: ['Shift'] });
    await omni.openPane('group');
    const raggruppa = omni.pane('group').getByRole('button', { name: 'Raggruppa' });
    const separa = omni.pane('group').getByRole('button', { name: 'Separa' });
    await expect(separa).toBeDisabled();
    await raggruppa.click();
    expect(await groups(page)).toHaveLength(1);
    await expect(raggruppa).toBeDisabled();
    await separa.click();
    expect(await groups(page)).toHaveLength(0);
    expect(await groupOf(omni, a.id)).toBeNull();
    expect((await omni.selection()).sort()).toEqual([a.id, b.id].sort());
  });

  test('2.8.3 un clic su un componente seleziona l\'intero gruppo', async ({ omni }) => {
    const { a, l, t } = await grouped(omni);
    await omni.clickEmpty();
    await omni.clickObj(l.id);
    expect((await omni.selection()).sort()).toEqual([a.id, l.id, t.id].sort());
    await expect(omni.page.locator('#overlay [data-group-frame]')).toHaveCount(1);
  });

  test('2.8.4 il gruppo si sposta come un unico elemento', async ({ omni }) => {
    const { a, l, t } = await grouped(omni);
    await omni.clickEmpty();
    const before = await Promise.all([a, l, t].map(o => omni.obj(o.id)));
    await omni.dragObj(a.id, 50, 30);
    const after = await Promise.all([a, l, t].map(o => omni.obj(o.id)));
    expect(after[0].x - before[0].x).toBeCloseTo(50, 0);
    expect(after[2].x - before[2].x).toBeCloseTo(50, 0);
    expect(after[1].points[0].x - before[1].points[0].x).toBeCloseTo(50, 0);
    expect(after[2].y - before[2].y).toBeCloseTo(30, 0);
  });

  test('2.8.5 copia e incolla duplica il gruppo con la sua struttura', async ({ omni, page }) => {
    await grouped(omni);
    await omni.cmd('c'); await omni.cmd('v');
    const gs = await groups(page);
    expect(gs).toHaveLength(2);
    const sel = await omni.selection();
    expect(sel).toHaveLength(3);
    const objs = await omni.objects();
    expect(new Set(sel.map(id => objs.find(o => o.id === id).group))).toEqual(new Set([gs[1].id]));
  });

  test('2.8.6 ⌥-trascinamento duplica il gruppo intero', async ({ omni, page }) => {
    const { a } = await grouped(omni);
    await omni.clickEmpty();
    const n = await omni.count();
    await omni.dragObj(a.id, 0, 200, { mods: ['Alt'] });
    expect(await omni.count()).toBe(n + 3);
    expect(await groups(page)).toHaveLength(2);
  });

  test('2.8.7 gruppi annidati: un gruppo dentro un altro gruppo', async ({ omni, page }) => {
    const { a } = await grouped(omni);
    const c = await omni.drawShape(420, 300, 80, 60);
    await omni.clickObj(a.id); await omni.clickObj(c.id, { mods: ['Shift'] });
    expect(await omni.selection()).toHaveLength(4);
    await omni.kb.press(`${MOD}+Shift+g`);
    const gs = await groups(page);
    expect(gs).toHaveLength(2);
    const outer = gs.find(g => !g.parent), inner = gs.find(g => g.parent);
    expect(inner.parent).toBe(outer.id);
    expect(await groupOf(omni, a.id)).toBe(inner.id);
    expect(await groupOf(omni, c.id)).toBe(outer.id);
    await omni.clickEmpty(); await omni.clickObj(c.id);
    expect(await omni.selection()).toHaveLength(4);
  });

  test('2.8.8 il pannello Livelli mostra la gerarchia dei gruppi', async ({ omni, page }) => {
    const { a, l, t } = await grouped(omni);
    const c = await omni.drawShape(420, 300, 80, 60);
    await omni.clickObj(a.id); await omni.clickObj(c.id, { mods: ['Shift'] });
    await omni.kb.press(`${MOD}+Shift+g`);
    await omni.openPanel('layers');
    const rows = page.locator('#sb-body .group-row');
    await expect(rows).toHaveCount(2);
    const indent = (loc) => loc.locator(':scope > .indent').count();
    const outerRow = rows.nth(0), innerRow = rows.nth(1);
    expect(await indent(innerRow)).toBe(await indent(outerRow) + 1);
    expect(await indent(page.locator(`#sb-body .obj-row[data-obj="${a.id}"]`))).toBe(await indent(innerRow) + 1);
    expect(await indent(page.locator(`#sb-body .obj-row[data-obj="${c.id}"]`))).toBe(await indent(outerRow) + 1);
    // comprimere il gruppo esterno nasconde i componenti
    await outerRow.locator('[data-toggle-group]').click();
    await expect(page.locator(`#sb-body .obj-row[data-obj="${l.id}"]`)).toHaveCount(0);
    await expect(page.locator('#sb-body .group-row')).toHaveCount(1);
    await page.locator('#sb-body .group-row [data-toggle-group]').click();
    await expect(page.locator(`#sb-body .obj-row[data-obj="${t.id}"]`)).toBeVisible();
  });

  test('2.8.9 clic su una riga gruppo in Livelli seleziona il gruppo', async ({ omni, page }) => {
    const { a, l, t } = await grouped(omni);
    await omni.clickEmpty();
    await omni.openPanel('layers');
    await page.locator('#sb-body .group-row .row-name').first().click();
    expect((await omni.selection()).sort()).toEqual([a.id, l.id, t.id].sort());
    await expect(omni.heading()).toContainText('Gruppo');
  });

  test('2.8.10 clic su un gruppo già selezionato: modalità focus', async ({ omni, page }) => {
    const { a, l } = await grouped(omni);
    await omni.clickEmpty();
    await omni.clickObj(a.id);
    expect(await omni.selection()).toHaveLength(3);
    await omni.clickObj(a.id);
    expect(await page.evaluate(() => App.focusGroup)).toBeTruthy();
    expect(await omni.selection()).toEqual([a.id]);
    await expect(page.locator('body')).toHaveClass(/group-focus/);
    await expect(page.locator('#overlay .focus-frame')).toHaveCount(1);
    await omni.clickObj(l.id);
    expect(await omni.selection()).toEqual([l.id]);
  });

  test('2.8.11 in focus: spostare e ridimensionare un componente lo lascia nel gruppo', async ({ omni, page }) => {
    const { a, l, t } = await grouped(omni);
    const gid = await groupOf(omni, a.id);
    await omni.clickEmpty(); await omni.clickObj(a.id); await omni.clickObj(a.id);
    const t0 = await omni.obj(t.id), a0 = await omni.obj(a.id);
    await omni.dragObj(a.id, 40, 0);
    const a1 = await omni.obj(a.id);
    expect(a1.x - a0.x).toBeCloseTo(40, 0);
    expect((await omni.obj(t.id)).x).toBe(t0.x);
    // ridimensiona dalla maniglia in basso a destra
    const h = page.locator('#overlay .handle[data-handle="se"]');
    const box = await h.boundingBox();
    await omni.dragScreen({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, { x: box.x + 40, y: box.y + 30 });
    const a2 = await omni.obj(a.id);
    expect(a2.w).toBeGreaterThan(a1.w + 20);
    expect(a2.group).toBe(gid);
    expect(await groupOf(omni, l.id)).toBe(gid);
  });

  test('2.8.12 in focus: eliminare un componente lo toglie dal gruppo', async ({ omni, page }) => {
    const { a, l, t } = await grouped(omni);
    const gid = await groupOf(omni, a.id);
    await omni.clickEmpty(); await omni.clickObj(t.id); await omni.clickObj(t.id);
    expect(await omni.selection()).toEqual([t.id]);
    await omni.key('Backspace');
    expect(await omni.obj(t.id)).toBeUndefined();
    expect(await groupOf(omni, a.id)).toBe(gid);
    expect(await groupOf(omni, l.id)).toBe(gid);
    // eliminandone un altro il gruppo resta con un solo elemento e si scioglie
    await omni.clickObj(l.id); await omni.key('Backspace');
    expect(await groups(page)).toHaveLength(0);
    expect(await groupOf(omni, a.id)).toBeNull();
  });

  test('2.8.13 Esc esce dal focus e riseleziona il gruppo', async ({ omni, page }) => {
    const { a } = await grouped(omni);
    await omni.clickEmpty(); await omni.clickObj(a.id); await omni.clickObj(a.id);
    await omni.key('Escape');
    expect(await page.evaluate(() => App.focusGroup)).toBeNull();
    expect(await omni.selection()).toHaveLength(3);
    await expect(page.locator('body')).not.toHaveClass(/group-focus/);
  });

  test('2.8.14 focus su gruppi annidati: si scende un livello alla volta', async ({ omni, page }) => {
    const { a } = await grouped(omni);
    const c = await omni.drawShape(420, 300, 80, 60);
    await omni.clickObj(a.id); await omni.clickObj(c.id, { mods: ['Shift'] });
    await omni.kb.press(`${MOD}+Shift+g`);
    await omni.clickEmpty();
    await omni.clickObj(a.id); await omni.clickObj(a.id);   // focus sul gruppo esterno: seleziona il gruppo interno
    expect(await omni.selection()).toHaveLength(3);
    await omni.clickObj(a.id);                               // focus sul gruppo interno
    expect(await omni.selection()).toEqual([a.id]);
    await omni.key('Escape');                                // risale: gruppo interno selezionato
    expect(await omni.selection()).toHaveLength(3);
    await omni.key('Escape');                                // esce: gruppo esterno selezionato
    expect(await omni.selection()).toHaveLength(4);
  });

  test('2.8.15 Annulla ripristina lo stato prima del raggruppamento', async ({ omni, page }) => {
    const { a } = await grouped(omni);
    expect(await groups(page)).toHaveLength(1);
    await omni.cmd('z');
    expect(await groups(page)).toHaveLength(0);
    expect(await groupOf(omni, a.id)).toBeNull();
  });

  test('2.8.16 il gruppo si salva nel documento e sopravvive al ricaricamento', async ({ omni, page }) => {
    await grouped(omni);
    expect(await omni.reopen('gruppi.oc')).toBe(true);
    expect(await groups(page)).toHaveLength(1);
  });
});
