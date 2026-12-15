// Sezione 18 – Selezione per parole nel testo e linee curve ortogonali al contorno (2026-12-15).
import { test, expect } from './support/omni.mjs';

// Mette il cursore all'inizio del testo in modifica.
const caretAtStart = (page) => page.evaluate(() => {
  const ed = document.getElementById('text-editor'), w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT), n = w.nextNode();
  const r = document.createRange(); r.setStart(n, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
});

// Per un estremo di una linea curva: direzione della tangente (verso l'esterno della forma), normale del contorno
// calcolata a parte dal poligono della forma, e se un punto appena fuori lungo la tangente è fuori dalla forma.
const endCheck = (page, lineId, which) => page.evaluate(([lineId, which]) => {
  const l = App.find(lineId), g = Model.lineGeometry(l, App.find), S = g.segs;
  const sg = which === 'to' ? S[S.length - 1] : S[0];
  const p = which === 'to' ? sg.p3 : sg.p0, h = which === 'to' ? sg.c2 : sg.c1;
  const tl = Math.hypot(h.x - p.x, h.y - p.y), t = { x: (h.x - p.x) / tl, y: (h.y - p.y) / tl };
  const shape = App.find(which === 'to' ? l.to : l.from), poly = Model.pagePolyline(shape, App.find);
  let best = null, bd = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; if (!L) continue;
    const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)), d = Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
    if (d < bd - 1e-6) { bd = d; best = { x: dx / Math.sqrt(L), y: dy / Math.sqrt(L) }; }
  }
  const inside = (q) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  return { onOutline: bd, along: Math.abs(t.x * best.x + t.y * best.y), outside: !inside({ x: p.x + t.x * 4, y: p.y + t.y * 4 }), t };
}, [lineId, which]);

test.describe('18 Selezione per parole e linee curve ortogonali', () => {
  test('18.1 mentre si scrive, ⇧⌥→ seleziona la parola seguente e ⌥→ salta di parola, senza toccare testo né crenatura', async ({ omni, page }) => {
    const id = await page.evaluate(() => { const o = App.makeShape(100, 100, 220, 60); o.text = 'uno due tre'; App.addObject(o); App.select(o.id); return o.id; });
    await page.evaluate((id) => App.beginTextEdit(App.find(id)), id);
    await expect(page.locator('#text-editor')).toBeVisible();
    await caretAtStart(page);
    await page.keyboard.press('Shift+Alt+ArrowRight');
    expect((await page.evaluate(() => getSelection().toString())).trim()).toBe('uno');
    await page.keyboard.press('Shift+Alt+ArrowRight');
    expect((await page.evaluate(() => getSelection().toString())).trim()).toBe('uno due');
    await caretAtStart(page);
    await page.keyboard.press('Alt+ArrowRight'); await page.keyboard.press('Alt+ArrowRight');
    await page.keyboard.press('Shift+Alt+ArrowLeft');
    expect((await page.evaluate(() => getSelection().toString())).trim()).toBe('due');
    await omni.key('Escape');
    const o = await omni.obj(id);
    expect(o.text).toBe('uno due tre');
    expect(o.kernPairs).toBeUndefined();
  });

  const cases = [
    ['rettangolo a destra in basso', { shape: 'Rectangle' }, [420, 330]],
    ['rettangolo in diagonale', { shape: 'Rectangle' }, [420, 420]],
    ['cerchio', { shape: 'Circle' }, [400, 360]],
    ['rombo', { shape: 'Diamond' }, [430, 260]],
    ['esagono', { shape: 'Hexagon' }, [150, 380]],
    ['rettangolo ruotato di 30°', { shape: 'Rectangle', rotation: 30 }, [420, 300]],
    ['rettangolo riflesso e ruotato', { shape: 'Triangle', rotation: 20, flipH: true }, [380, 360]],
  ];
  for (const [name, style, [bx, by]] of cases) {
    test(`18.2 linea curva fra due forme: parte e arriva ortogonale al contorno — ${name}`, async ({ omni, page }) => {
      const lid = await page.evaluate(([style, bx, by]) => {
        const a = App.makeShape(100, 100, 120, 70), b = Object.assign(App.makeShape(bx, by, 120, 80), style);
        App.addObject(a); App.addObject(b);
        const l = App.makeLine(Model.center(a), Model.center(b), a.id, b.id); l.lineType = 'curved'; l.head = 'filledArrow';
        App.addObject(l); return l.id;
      }, [style, bx, by]);
      for (const which of ['from', 'to']) {
        const r = await endCheck(page, lid, which);
        expect(r.onOutline).toBeLessThan(1);
        expect(r.along).toBeLessThan(0.05);    // perpendicolare al lato toccato
        expect(r.outside).toBe(true);          // e rivolta verso l'esterno
      }
    });
  }

  test('18.3 linea curva su un magnete: arriva ortogonale al lato del magnete, da qualunque parte venga', async ({ omni, page }) => {
    const r = await page.evaluate(() => {
      const out = [];
      for (const [m, ax, ay] of [[0, 500, 500], [1, 100, 100], [2, 100, 100], [3, 500, 120]]) {   // alto, destra, basso, sinistra
        const b = App.makeShape(300, 300, 120, 80), a = App.makeShape(ax, ay, 60, 40); App.addObject(a); App.addObject(b);
        const l = App.makeLine(Model.center(a), Model.center(b), a.id, b.id); l.lineType = 'curved'; l.toMagnet = m; App.addObject(l);
        const g = Model.lineGeometry(l, App.find), s = g.segs[g.segs.length - 1], dx = s.p3.x - s.c2.x, dy = s.p3.y - s.c2.y, L = Math.hypot(dx, dy);
        out.push([Math.round(dx / L * 100) / 100 + 0, Math.round(dy / L * 100) / 100 + 0]);
      }
      return out;
    });
    expect(r).toEqual([[0, 1], [-1, 0], [0, -1], [1, 0]]);
  });

  test('18.4 spostando una forma col mouse la linea curva resta ortogonale al lato su cui ora arriva', async ({ omni, page }) => {
    const ids = await page.evaluate(() => {
      const a = App.makeShape(100, 100, 120, 70), b = App.makeShape(420, 120, 120, 70); App.addObject(a); App.addObject(b);
      const l = App.makeLine(Model.center(a), Model.center(b), a.id, b.id); l.lineType = 'curved'; App.addObject(l); App.changed(); return { b: b.id, l: l.id };
    });
    let r = await endCheck(page, ids.l, 'to');
    expect(r.t.x).toBeLessThan(-0.99);                        // arriva sul lato sinistro, orizzontale
    await omni.clickEmpty();
    await omni.dragObj(ids.b, -320, 265);                     // sotto la prima forma
    r = await endCheck(page, ids.l, 'to');
    expect(r.t.y).toBeLessThan(-0.99);                        // ora arriva dall'alto, verticale
    expect(r.outside).toBe(true);
  });
});
