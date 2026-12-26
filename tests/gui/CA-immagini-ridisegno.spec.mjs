// Sezione 67 – F2, immagini condivise e ridisegno parziale (docs/ANALISI_DUE_PRODOTTI.md §8, 2026-12-26):
// js/images.js (Images) e js/scene.js (Scene).
import { test, expect } from './support/omni.mjs';

// Un'immagine vera, più lunga della soglia di Images: un quadrato di punti a caso.
const texture = (page, seed = 1) => page.evaluate((seed) => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64);
  let n = seed * 7919; for (let i = 0; i < d.data.length; i++) { n = (n * 1103515245 + 12345) % 2147483648; d.data[i] = i % 4 === 3 ? 255 : n % 256; }
  x.putImageData(d, 0, 0); return c.toDataURL('image/png');
}, seed);
// n forme con la stessa immagine, ognuna con la propria copia dei dati
const shapes = (page, src, n, placement = 'tile') => page.evaluate(([src, n, placement]) => {
  const out = [];
  for (let i = 0; i < n; i++) { const o = App.makeShape(40 + (i % 8) * 70, 40 + Math.floor(i / 8) * 70, 60, 60); o.image = { src, name: 'trama.png', nw: 64, nh: 64, scale: 0.5, opacity: 1, placement }; App.addObject(o); out.push(o.id); }
  App.changed(); return out;
}, [src, n, placement]);
// gli oggetti ridisegnati da fn (nodi aggiunti)
const redrawnBy = (page, fn, arg) => page.evaluate(async ([code, arg]) => {
  const got = [], mo = new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => got.push(n.dataset?.id || n.getAttribute?.('class') || n.nodeName))));
  mo.observe(document.querySelector('#content'), { childList: true, subtree: true });
  (0, eval)('(' + code + ')')(arg); mo.takeRecords().forEach(m => m.addedNodes.forEach(n => got.push(n.dataset?.id || n.getAttribute?.('class') || n.nodeName)));
  mo.disconnect(); return got;
}, [fn.toString(), arg]);
const sameAsFull = (page) => page.evaluate(() => { const now = document.querySelector('#content').innerHTML; Scene.reset(); App.render(); return now === document.querySelector('#content').innerHTML; });

test.describe('67 Immagini condivise e ridisegno parziale (F2)', () => {
  test('67.1 un passo di Annulla non contiene immagini; Annulla e Ripeti le rimettono, sugli oggetti e sullo sfondo', async ({ page }) => {
    const src = await texture(page), ids = await shapes(page, src, 6);
    const r = await page.evaluate(([src, ids]) => {
      App.edit(() => { App.canvas().background = { src, name: 'fondo.png', opacity: 1, mode: 'fit' }; });
      App.edit(() => { App.find(ids[0]).x += 5; });
      const steps = Model.History.undo.slice(-2), live = App.find(ids[1]).image.src === src;
      App.edit(() => { for (const id of ids) delete App.find(id).image; delete App.canvas().background; });
      App.undo(); const back = ids.every(id => App.find(id).image.src === src) && App.canvas().background.src === src;
      App.redo(); const gone = !App.find(ids[0]).image && !App.canvas().background; App.undo();
      return { data: steps.some(s => s.includes('data:image')), small: steps.at(-1).length < src.length * 2, live, back, gone, table: Images.count };
    }, [src, ids]);
    expect(r).toEqual({ data: false, small: true, live: true, back: true, gone: true, table: 1 });
  });

  test('67.2 una modifica che fallisce rimette anche le immagini; l\'avviso dice quale oggetto ha cambiato immagine', async ({ page }) => {
    const src = await texture(page), other = await texture(page, 2), ids = await shapes(page, src, 2);
    const r = await page.evaluate(([src, other, ids]) => {
      try { App.edit(() => { App.find(ids[0]).image.src = other; throw new Error('ahi'); }); } catch { /* atteso */ }
      const back = App.find(ids[0]).image.src === src; let ch; const off = App.on('document', e => { ch = e.changes; });
      App.edit(() => { App.find(ids[1]).image.src = other; }); off();
      return { back, changed: ch.changed.join() === ids[1], added: ch.added.length };
    }, [src, other, ids]);
    expect(r).toEqual({ back: true, changed: true, added: 0 });
  });

  test('67.3 sullo schermo un indirizzo breve, lo stesso per tutti; l\'immagine si vede davvero', async ({ omni, page }) => {
    const src = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#d02040'; x.fillRect(0, 0, 300, 300); for (let i = 0; i < 300; i++) { x.fillStyle = `rgb(208,${30 + i % 5},${60 + i % 7})`; x.fillRect((i * 37) % 300, (i * 91) % 300, 9, 9); } return c.toDataURL('image/png'); });
    expect(src.length).toBeGreaterThan(2048);
    for (const placement of ['tile', 'stretch', 'natural']) await shapes(page, src, 2, placement);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('#content image')].map(i => i.getAttribute('href')));
    expect(hrefs).toHaveLength(6); expect(new Set(hrefs).size).toBe(1); expect(hrefs[0]).toMatch(/^blob:/);
    await omni.useTool('select'); await omni.clickEmpty();
    const p = await omni.pt(70, 70);
    await expect.poll(async () => {
      const shot = await page.screenshot({ clip: { x: Math.round(p.x), y: Math.round(p.y), width: 4, height: 4 } });
      return page.evaluate(async (b) => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 1, 1).data; return d[0] > 180 && d[1] < 80 && d[2] < 110; }, shot.toString('base64'));
    }).toBe(true);
  });

  test('67.4 i file tengono le immagini vere: SVG esportato, documento salvato e riaperto', async ({ omni, page }) => {
    const src = await texture(page), ids = await shapes(page, src, 2);
    const svg = await page.evaluate(() => Render.canvasSVG(App.canvas(), { clean: true, svgText: true }));
    expect(svg).toContain('data:image/png'); expect(svg).not.toContain('blob:');
    expect(await page.evaluate(() => App.serialize())).not.toContain('shared-image:');
    await omni.reopen();
    expect(await page.evaluate(([ids, src]) => ids.every(id => App.find(id).image.src === src), [ids, src])).toBe(true);
  });

  test('67.5 un cambio di colore ridisegna un solo oggetto; senza cambi non si ridisegna nulla', async ({ page }) => {
    const ids = await page.evaluate(() => { const out = []; for (let i = 0; i < 30; i++) { const o = App.makeShape(40 + (i % 10) * 50, 40 + Math.floor(i / 10) * 50, 40, 40); App.addObject(o); out.push(o.id); } App.changed(); return out; });
    expect(await redrawnBy(page, (id) => App.edit(() => { App.find(id).fill = { type: 'solid', color: '#ff0000' }; }), ids[7])).toEqual([ids[7]]);
    expect(await redrawnBy(page, () => { App.render(); App.changed(); })).toEqual([]);
    expect(await redrawnBy(page, () => App.undo())).toEqual([ids[7]]);
    expect(await sameAsFull(page)).toBe(true);
  });

  test('67.6 spostare una forma ridisegna anche le linee collegate e quelle che le scavalcano, non le altre', async ({ page }) => {
    const r = await page.evaluate(() => {
      const [a, b, c, d] = [[40, 40], [240, 40], [40, 240], [240, 240]].map(([x, y]) => App.addObject(App.makeShape(x, y, 50, 50)));
      const l1 = App.addObject(App.makeLine(Model.center(a), Model.center(b), a.id, b.id)), l2 = App.addObject(App.makeLine(Model.center(c), Model.center(d), c.id, d.id));
      App.changed(); return { a: a.id, l1: l1.id, l2: l2.id };
    });
    const got = await redrawnBy(page, (id) => App.edit(() => { App.find(id).y += 30; }), r.a);
    expect(got.sort()).toEqual([r.a, r.l1].sort()); expect(await sameAsFull(page)).toBe(true);
  });

  test('67.7 ordine, livelli, eliminazione, copia e Annulla: lo schermo resta uguale a un ridisegno completo', async ({ page }) => {
    const r = await page.evaluate(() => {
      const el = document.querySelector('#content'), bad = [], check = (what) => { const now = el.innerHTML; Scene.reset(); App.render(); if (now !== el.innerHTML) bad.push(what); };
      const ids = []; for (let i = 0; i < 12; i++) ids.push(App.addObject(App.makeShape(40 + i * 20, 40 + i * 10, 60, 40)).id); App.changed(); check('aggiunta');
      const L = () => App.activeLayer().objects;
      App.edit(() => { L().reverse(); }); check('rovesciati');
      App.edit(() => { const o = L(); o.push(o.shift()); }); check('primo in fondo');
      App.edit(() => { const o = L(); o.unshift(o.pop()); o.splice(3, 0, o.pop()); }); check('spostati');
      App.edit(() => { L().splice(2, 4); }); check('tolti');
      App.select([L()[0].id]); App.duplicate(); check('duplicato');
      App.addLayer(); App.addObject(App.makeShape(10, 10, 30, 30)); App.changed(); check('nuovo livello');
      App.edit(() => { App.canvas().layers.reverse(); }); check('livelli rovesciati');
      App.edit(() => { App.canvas().layers[0].visible = false; }); check('livello nascosto');
      for (let i = 0; i < 6; i++) { App.undo(); check('annulla ' + i); } for (let i = 0; i < 6; i++) { App.redo(); check('ripeti ' + i); }
      App.setZoom(2); check('zoom');
      return bad;
    });
    expect(r).toEqual([]);
  });

  test('67.8 trascinamento vero di una forma con una linea, e di tutto il livello: nessun nodo doppio, schermo uguale al ridisegno completo', async ({ omni, page }) => {
    const a = await omni.drawShape(120, 120, 80, 50), b = await omni.drawShape(360, 120, 80, 50);
    await page.evaluate(([a, b]) => { App.addObject(App.makeLine(Model.center(App.find(a)), Model.center(App.find(b)), a, b)); App.changed(); }, [a.id, b.id]);
    await omni.useTool('select');
    const drag = async (id) => { const p = await omni.center(id); await page.mouse.move(p.x, p.y); await page.mouse.down(); for (let i = 1; i <= 5; i++) await page.mouse.move(p.x + i * 9, p.y + i * 14); await page.mouse.up(); };
    const nodes = () => page.evaluate(() => [document.querySelectorAll('#content .obj').length, new Set([...document.querySelectorAll('#content .obj')].map(e => e.dataset.id)).size]);
    await omni.clickEmpty(); await drag(a.id); expect(await nodes()).toEqual([3, 3]); expect(await sameAsFull(page)).toBe(true);
    await page.evaluate(() => { const l = App.activeLayer(); App.edit(() => { l.objects = l.objects.filter(o => o.type !== 'line'); }); App.select(l.objects.map(o => o.id)); });
    await drag(a.id); expect(await nodes()).toEqual([2, 2]); expect(await sameAsFull(page)).toBe(true);
  });

  test('67.9 chiusa la scheda, le sue immagini si dimenticano; quelle degli altri documenti e della loro storia restano', async ({ page }) => {
    const one = await texture(page, 3), two = await texture(page, 4);
    const [id] = await shapes(page, one, 1);
    await page.evaluate((id) => App.edit(() => { delete App.find(id).image; }), id); // resta solo nella storia
    const first = await page.evaluate(() => Documents.activeId);
    await page.evaluate(() => { Documents.newTab(); }); await shapes(page, two, 1);
    expect(await page.evaluate(() => Images.count)).toBe(2);
    const second = await page.evaluate(() => { App.dirty = false; return Documents.activeId; });
    await page.evaluate((id) => Documents.close(id), second);
    expect(await page.evaluate(() => [Documents.activeId, Images.count])).toEqual([first, 1]);
    expect(await page.evaluate(([id, src]) => { App.undo(); return App.find(id).image.src === src; }, [id, one])).toBe(true);
  });

  test('67.10 fine del gruppo in modifica: nessun oggetto resta sbiadito', async ({ page }) => {
    const r = await page.evaluate(() => {
      const [a, b, c] = [40, 140, 240].map(x => App.addObject(App.makeShape(x, 40, 50, 50))); App.changed(); App.select([a.id, b.id]); App.groupSelection();
      App.focusGroup = App.canvas().groups[0].id; App.render(); const n = () => document.querySelectorAll('#content .out-of-focus').length, during = n();
      App.focusGroup = null; App.render(); return { during, after: n(), c: !!c };
    });
    expect(r).toEqual({ during: 1, after: 0, c: true });
  });
});
