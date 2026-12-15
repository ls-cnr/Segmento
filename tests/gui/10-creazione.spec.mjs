// 1. Creazione: forme, sagome, stencil, linee libere e connesse, etichette, testo.
import { test, expect, nonImpl, nota, MOD } from './support/omni.mjs';

test.describe('1 Creazione', () => {
  test.describe('1.1 Forme', () => {
    test('1.1.1 trascinamento: posizione e dimensioni seguono il mouse', async ({ omni }) => {
      const s = await omni.drawShape(100, 120, 140, 64);
      expect(s.type).not.toBe('line');
      expect(s.x).toBeCloseTo(100, -1); expect(s.y).toBeCloseTo(120, -1);
      expect(s.w).toBeCloseTo(140, -1); expect(s.h).toBeCloseTo(64, -1);
    });
    test('1.1.2 la forma creata è selezionata, inspector "Forma", strumento torna a Seleziona', async ({ omni }) => {
      const s = await omni.drawShape(100, 120, 140, 64);
      expect(await omni.selection()).toEqual([s.id]);
      await expect(omni.heading()).toContainText('Forma');
      expect(await omni.tool()).toBe('select');
    });
    test('1.1.3 trascinamento verso l\'alto a sinistra normalizza il rettangolo', async ({ omni }) => {
      await omni.useTool('shape'); await omni.drag(300, 300, 200, 240);
      const s = await omni.last();
      expect(s.x).toBeCloseTo(200, -1); expect(s.y).toBeCloseTo(240, -1);
      expect(s.w).toBeCloseTo(100, -1); expect(s.h).toBeCloseTo(60, -1);
    });
    test('1.1.4 clic semplice crea una forma con le dimensioni predefinite', async ({ omni }) => {
      await omni.useTool('shape'); await omni.clickAt(200, 200);
      const n = await omni.count();
      if (n === 0) { nota('il clic senza trascinamento non crea nulla'); }
      expect(n, 'un clic con lo strumento Forma deve creare una forma').toBe(1);
      const s = await omni.last();
      expect(s.w).toBeGreaterThan(10); expect(s.h).toBeGreaterThan(10);
    });
    test('1.1.5 ⇧ durante il trascinamento crea un quadrato', async ({ omni }) => {
      const s = await omni.drawShape(100, 100, 150, 60, { mods: ['Shift'] });
      expect(Math.abs(s.w - s.h)).toBeLessThan(1);
    });
    test('1.1.6 ⌥ durante il trascinamento crea dal centro', async ({ omni }) => {
      const s = await omni.drawShape(300, 300, 50, 30, { mods: ['Alt'] });
      expect(s.x + s.w / 2).toBeCloseTo(300, -1); expect(s.y + s.h / 2).toBeCloseTo(300, -1);
      expect(s.w).toBeCloseTo(100, -1);
    });
    test('1.1.7 Esc durante il trascinamento annulla la creazione', async ({ omni }) => {
      await omni.useTool('shape');
      const a = await omni.pt(100, 100), b = await omni.pt(200, 200);
      await omni.mouse.move(a.x, a.y); await omni.mouse.down(); await omni.mouse.move(b.x, b.y, { steps: 5 });
      await omni.key('Escape'); await omni.mouse.up();
      expect(await omni.count()).toBe(0);
      expect(await omni.tool()).toBe('select');
    });
    test('1.1.8 anteprima tratteggiata con etichetta delle dimensioni durante il trascinamento', async ({ omni, page }) => {
      await omni.useTool('shape');
      const a = await omni.pt(100, 100), b = await omni.pt(240, 164);
      await omni.mouse.move(a.x, a.y); await omni.mouse.down(); await omni.mouse.move(b.x, b.y, { steps: 5 });
      await expect(page.locator('#overlay .creation-preview')).toHaveCount(1);
      await expect(page.locator('#overlay')).toContainText('×');
      await omni.mouse.up();
    });
    test('1.1.9 doppio clic sullo strumento lo rende persistente (più forme di seguito)', async ({ omni }) => {
      await omni.rail('shape').dblclick();
      await omni.drag(50, 50, 100, 100); await omni.drag(150, 50, 200, 100);
      expect(await omni.tool(), 'strumento persistente dopo la prima forma').toBe('shape');
      expect(await omni.count()).toBe(2);
    });
    test('1.1.10 forma disegnata fuori dal foglio flessibile lo fa crescere', async ({ omni, page }) => {
      const w0 = await page.evaluate(() => App.canvas().width);
      const box = await omni.paper();
      await omni.useTool('shape');
      await omni.dragScreen({ x: box.x + box.width - 40, y: box.y + 100 }, { x: box.x + box.width + 60, y: box.y + 160 });
      const w1 = await page.evaluate(() => App.canvas().width);
      expect(w1, 'la larghezza dell\'area flessibile cresce').toBeGreaterThan(w0);
    });
  });

  test.describe('1.2 Sagome', () => {
    test('1.2.1 ogni sagoma del selettore si applica conservando dimensioni e testo', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 120, 80);
      await omni.key('Enter'); await omni.kb.type('Testo'); await omni.key('Escape');
      await omni.openPane('shape');
      const names = await page.locator('#inspector [data-pane="shape"] [data-shape]').evaluateAll(b => b.map(x => x.dataset.shape));
      expect(names.length).toBeGreaterThan(5);
      const wrong = [];
      for (const n of names) {
        await page.locator(`#inspector [data-pane="shape"] [data-shape="${n}"]`).click();
        const o = await omni.obj(s.id);
        if (o.shape !== n || Math.abs(o.w - 120) > 0.5 || Math.abs(o.h - 80) > 0.5 || o.text !== 'Testo') wrong.push(`${n}: shape=${o.shape} ${o.w}×${o.h} text=${o.text}`);
        const d = await page.locator(`#content [data-id="${s.id}"] path`).first().getAttribute('d').catch(() => null);
        if (!d) wrong.push(`${n}: nessun path disegnato`);
      }
      expect(wrong, 'sagome applicate in modo errato').toEqual([]);
      nota(`${names.length} sagome provate`);
    });
  });

  test.describe('1.3 Stencil', () => {
    test('1.3.1 doppio clic su uno stencil lo inserisce al centro e lo seleziona', async ({ omni, page }) => {
      await omni.openPanel('stencil');
      const tile = page.locator('#stencil-browser .stencil-sec[data-sec="Basic"] .stencil-tile').first(); // una forma di base (prima ci sono i profili di Script)
      await expect(tile).toBeVisible();
      await tile.dblclick();
      expect(await omni.count('all')).toBeGreaterThan(0);
      expect((await omni.selection()).length).toBeGreaterThan(0);
    });
    test('1.3.2 trascinare uno stencil sul canvas crea l\'oggetto nel punto di rilascio', async ({ omni, page }) => {
      await omni.openPanel('stencil');
      const tile = page.locator('#stencil-browser .stencil-sec[data-sec="Basic"] .stencil-tile').first(); // una forma di base (prima ci sono i profili di Script)
      const target = await omni.pt(300, 300);
      await tile.dragTo(page.locator('#paper'), { targetPosition: { x: target.x - (await omni.paper()).x, y: target.y - (await omni.paper()).y } });
      const objs = await omni.objects();
      expect(objs.length, 'lo stencil trascinato crea almeno un oggetto').toBeGreaterThan(0);
      const o = objs.find(o => o.type !== 'line');
      if (o) { expect(o.x + o.w / 2).toBeCloseTo(300, -2); }
      await expect(omni.heading()).toContainText(/Stencil|Forma|oggetti/);
    });
    test('1.3.3 la ricerca filtra le tessere', async ({ omni, page }) => {
      await omni.openPanel('stencil');
      const visible = () => page.locator('#stencil-browser .stencil-tile:visible').count();
      const all = await visible();
      await page.locator('#stencil-search').fill('decision');
      await expect.poll(visible).toBeLessThan(all);
    });
  });

  test.describe('1.4 Linee libere', () => {
    test('1.4.1 linea da vuoto a vuoto, estremi liberi', async ({ omni }) => {
      const l = await omni.drawLine({ x: 100, y: 100 }, { x: 300, y: 180 });
      expect(l.type).toBe('line');
      expect(l.from ?? null).toBeNull(); expect(l.to ?? null).toBeNull();
      expect(l.points[0].x).toBeCloseTo(100, -1); expect(l.points.at(-1).x).toBeCloseTo(300, -1);
      await expect(omni.heading()).toContainText('libera → libera');
    });
    test('1.4.1b disegnando una linea compaiono lunghezza (nell\'unità dell\'area) e angolo; i tasti della linea nella barra dei Comandi', async ({ omni, page }) => {
      await page.evaluate(() => { App.canvas().units = 'cm'; App.canvas().scale = 10; App.changed(); });
      await omni.useTool('line');
      const a = await omni.pt(100, 100), b = await omni.pt(400, 100);
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 });
      await expect(page.locator('#overlay .line-badge')).toHaveText('30 cm · 0°');
      await expect(page.locator('#command-hints')).toContainText('retta');
      await expect(page.locator('#command-hints')).not.toContainText('proporzioni');
      const c = await omni.pt(100, 400);
      await page.mouse.move(c.x, c.y, { steps: 6 });
      await expect(page.locator('#overlay .line-badge')).toHaveText('30 cm · 90°');   // verso il basso: angoli in senso orario
      await page.mouse.up();
      await expect(page.locator('#overlay .line-badge')).toHaveCount(0);
      // trascinando un estremo della linea il segmento mostra di nuovo lunghezza e angolo
      const ln = await omni.last();
      const h = await page.locator(`#overlay .handle[data-handle="pt"][data-index="1"]`).boundingBox();
      const d = await omni.pt(200, 100);
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(d.x, d.y, { steps: 6 });
      await expect(page.locator('#overlay .line-badge')).toHaveText('10 cm · 0°');
      await page.mouse.up();
      expect((await omni.obj(ln.id)).points.at(-1).x).toBeCloseTo(200, 0);
      // con lo strumento Forma i tasti tornano quelli delle forme
      await omni.useTool('shape');
      const s = await omni.pt(300, 300), e = await omni.pt(380, 360);
      await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.move(e.x, e.y, { steps: 4 });
      await expect(page.locator('#command-hints')).toContainText('proporzioni');
      await page.mouse.up();
    });
    test('1.4.2 un semplice clic con lo strumento Linea non crea linee degeneri', async ({ omni }) => {
      await omni.useTool('line'); await omni.clickAt(200, 200);
      const lines = (await omni.objects()).filter(o => o.type === 'line');
      for (const l of lines) expect(Math.hypot(l.points[0].x - l.points.at(-1).x, l.points[0].y - l.points.at(-1).y), 'linea di lunghezza zero').toBeGreaterThan(1);
    });
    test('1.4.3 Penna: clic successivi e Invio creano una polilinea', async ({ omni }) => {
      await omni.useTool('pen');
      for (const [x, y] of [[100, 100], [200, 80], [260, 160], [180, 220]]) await omni.clickAt(x, y);
      await omni.key('Enter');
      const o = await omni.last();
      expect(o, 'la penna crea un oggetto').toBeTruthy();
      expect((o.points || []).length, 'la polilinea conserva i punti cliccati').toBe(4);
      expect(o.type, 'la polilinea aperta è una linea').toBe('line');
    });
    test('1.4.4 Penna: clic sul primo punto chiude il poligono', async ({ omni }) => {
      await omni.useTool('pen');
      for (const [x, y] of [[100, 100], [220, 100], [160, 200], [100, 100]]) await omni.clickAt(x, y);
      const o = await omni.last();
      expect(o, 'il poligono chiuso è creato').toBeTruthy();
      expect(o.type, 'il poligono chiuso è una forma').not.toBe('line');
    });
    test('1.4.5 Penna: Esc annulla il tracciato in corso', async ({ omni }) => {
      await omni.useTool('pen');
      await omni.clickAt(100, 100); await omni.clickAt(200, 100);
      await omni.key('Escape');
      expect(await omni.count()).toBe(0);
    });
  });

  test.describe('1.5 Linee connesse', () => {
    test('1.5.1 forma → forma: entrambi gli estremi collegati', async ({ omni }) => {
      const a = await omni.drawShape(80, 80, 100, 60), b = await omni.drawShape(360, 80, 100, 60);
      const l = await omni.drawLine(a.id, b.id);
      expect(l.from).toBe(a.id); expect(l.to).toBe(b.id);
      await expect(omni.heading()).toContainText('collegata → collegata');
    });
    test('1.5.2 il percorso parte dal bordo della forma, non dal centro', async ({ omni, page }) => {
      const a = await omni.drawShape(80, 80, 100, 60), b = await omni.drawShape(360, 80, 100, 60);
      const l = await omni.drawLine(a.id, b.id);
      const r = await page.evaluate(id => Model.routePoints(App.find(id), App.find), l.id);
      expect(r[0].x).toBeCloseTo(180, -1); expect(r.at(-1).x).toBeCloseTo(360, -1);
    });
    test('1.5.3 solo la coda collegata', async ({ omni }) => {
      const a = await omni.drawShape(80, 80, 100, 60);
      const l = await omni.drawLine(a.id, { x: 400, y: 300 });
      expect(l.from).toBe(a.id); expect(l.to ?? null).toBeNull();
      await expect(omni.heading()).toContainText('collegata → libera');
    });
    test('1.5.4 solo la punta collegata', async ({ omni }) => {
      const b = await omni.drawShape(300, 200, 100, 60);
      const l = await omni.drawLine({ x: 80, y: 80 }, b.id);
      expect(l.from ?? null).toBeNull(); expect(l.to).toBe(b.id);
    });
    test('1.5.5 stessa forma alle due estremità crea un anello esterno', async ({ omni, page }) => {
      const a = await omni.drawShape(200, 200, 120, 80);
      await omni.useTool('line');
      const c = await omni.center(a.id);
      await omni.dragScreen(c, { x: c.x + 20, y: c.y + 10 });
      const l = (await omni.objects()).find(o => o.type === 'line');
      expect(l, 'una linea è creata').toBeTruthy();
      expect(l.from).toBe(a.id); expect(l.to).toBe(a.id);
      const r = await page.evaluate(id => Model.routePoints(App.find(id), App.find), l.id);
      expect(r.length, 'percorso esterno con più punti').toBeGreaterThan(2);
    });
    test('1.5.6 la linea collegata segue la forma spostata', async ({ omni, page }) => {
      const a = await omni.drawShape(80, 80, 100, 60), b = await omni.drawShape(360, 80, 100, 60);
      const l = await omni.drawLine(a.id, b.id);
      const before = await page.evaluate(id => Model.routePoints(App.find(id), App.find).at(-1), l.id);
      await omni.dragObj(b.id, 0, 150);
      const after = await page.evaluate(id => Model.routePoints(App.find(id), App.find).at(-1), l.id);
      expect((await omni.obj(l.id)).to).toBe(b.id);
      expect(after.y - before.y).toBeGreaterThan(100);
    });
    test('1.5.7 evidenziazione della forma bersaglio mentre si trascina la linea', async ({ omni, page }) => {
      const a = await omni.drawShape(80, 80, 100, 60), b = await omni.drawShape(360, 80, 100, 60);
      await omni.useTool('line');
      const ca = await omni.center(a.id), cb = await omni.center(b.id);
      await omni.mouse.move(ca.x, ca.y); await omni.mouse.down(); await omni.mouse.move(cb.x, cb.y, { steps: 6 });
      expect(await page.evaluate(() => App.hoverTarget)).toBe(b.id);
      await omni.mouse.up();
    });
  });

  test.describe('1.6 Etichette delle linee', () => {
    test('1.6.1 strumento Testo su una linea crea l\'etichetta', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 200 }, { x: 400, y: 200 });
      await omni.useTool('text');
      const p = await omni.linePoint(l.id, 0.5);
      await omni.mouse.click(p.x, p.y);
      await expect(page.locator('#text-editor'), 'l\'editor di testo resta aperto dopo il clic con lo strumento Testo su un oggetto esistente (in WebKit un blur immediato conferma la modifica, app.js:1463)').toBeVisible();
      await omni.kb.type('sì'); await omni.key('Escape');
      expect((await omni.obj(l.id)).text).toBe('sì');
      expect(await omni.count('line'), 'nessun testo libero aggiuntivo').toBe(1);
      expect(await omni.count()).toBe(1);
      await expect(page.locator(`#content [data-id="${l.id}"]`)).toContainText('sì');
    });
    test('1.6.2 "+ Etichetta" dall\'inspector apre l\'editor sulla linea', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 200 }, { x: 400, y: 200 });
      await omni.addProperty('label');
      await expect(page.locator('#text-editor')).toBeVisible();
      await omni.kb.type('no'); await omni.key('Escape');
      expect((await omni.obj(l.id)).text).toBe('no');
      await expect(omni.pane('label')).toBeVisible();
    });
    test('1.6.3 doppio clic sull\'etichetta la modifica', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 200 }, { x: 400, y: 200 });
      await omni.addProperty('label'); await omni.kb.type('A'); await omni.key('Escape');
      await page.locator(`#content [data-id="${l.id}"] .line-label`).first().dblclick();
      await expect(page.locator('#text-editor')).toBeVisible();
      await omni.cmd('a'); await omni.kb.type('B'); await omni.key('Escape');
      expect((await omni.obj(l.id)).text).toBe('B');
    });
    test('1.6.4 etichetta su linea collegata', async ({ omni, page }) => {
      const a = await omni.drawShape(80, 80, 100, 60), b = await omni.drawShape(360, 80, 100, 60);
      const l = await omni.drawLine(a.id, b.id);
      await omni.addProperty('label'); await omni.kb.type('flusso'); await omni.key('Escape');
      const o = await omni.obj(l.id);
      expect(o.text).toBe('flusso'); expect(o.from).toBe(a.id); expect(o.to).toBe(b.id);
    });
    test('1.6.5 linea senza etichetta: nessun testo disegnato e "+ Etichetta" disponibile', async ({ omni, page }) => {
      const l = await omni.drawLine({ x: 100, y: 200 }, { x: 400, y: 200 });
      await expect(page.locator(`#content [data-id="${l.id}"] .line-label`)).toHaveCount(0);
      await expect(page.locator('[data-add-property="label"]')).toBeVisible();
    });
  });

  test.describe('1.7 Testo', () => {
    test('1.7.1 strumento Testo: clic, digitazione, Esc conferma', async ({ omni, page }) => {
      const t = await omni.addText(200, 200, 'Ciao mondo');
      expect(t.isText).toBe(true); expect(t.text).toBe('Ciao mondo');
      await expect(page.locator(`#content [data-id="${t.id}"]`)).toContainText('Ciao mondo');
      expect(await omni.tool()).toBe('select');
    });
    test('1.7.2 l\'inspector del testo mostra "Testo · libero"', async ({ omni }) => {
      const t = await omni.addText(200, 200, 'Ciao');
      await omni.clickObj(t.id);
      await expect(omni.heading()).toContainText('Testo · libero');
    });
    test('1.7.3 testo libero vuoto non lascia oggetti', async ({ omni }) => {
      await omni.useTool('text'); await omni.clickAt(200, 200); await omni.key('Escape');
      expect(await omni.count(), 'un testo vuoto abbandonato viene rimosso').toBe(0);
    });
    test('1.7.4 doppio clic su una forma per scrivere il testo', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 140, 80);
      await omni.clickObj(s.id, { clickCount: 2 });
      await expect(page.locator('#text-editor')).toBeVisible();
      await omni.kb.type('Inizio'); await omni.key('Escape');
      expect((await omni.obj(s.id)).text).toBe('Inizio');
    });
    test('1.7.5 Invio sulla forma selezionata avvia la modifica del testo', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 140, 80);
      await omni.key('Enter');
      await expect(page.locator('#text-editor')).toBeVisible();
      await omni.kb.type('X'); await omni.cmd('Enter');
      expect((await omni.obj(s.id)).text).toBe('X');
    });
    test('1.7.6 testo multilinea con Invio', async ({ omni, page }) => {
      await omni.useTool('text'); await omni.clickAt(200, 200);
      await omni.kb.type('riga 1'); await omni.key('Enter'); await omni.kb.type('riga 2'); await omni.key('Escape');
      const t = await omni.last();
      expect(t.text.split('\n')).toEqual(['riga 1', 'riga 2']);
    });
    test('1.7.7 strumento Testo su una forma esistente ne modifica il testo', async ({ omni, page }) => {
      const s = await omni.drawShape(100, 100, 140, 80);
      await omni.useTool('text'); await omni.clickObj(s.id);
      await expect(page.locator('#text-editor'), 'l\'editor di testo resta aperto dopo il clic con lo strumento Testo su un oggetto esistente (in WebKit un blur immediato conferma la modifica, app.js:1463)').toBeVisible();
      await omni.kb.type('Dentro'); await omni.key('Escape');
      expect(await omni.count()).toBe(1);
      expect((await omni.obj(s.id)).text).toBe('Dentro');
    });
    test('1.7.8 caratteri accentati e simboli Unicode', async ({ omni }) => {
      const t = await omni.addText(200, 200, 'Perché → ✓ €');
      expect(t.text).toBe('Perché → ✓ €');
    });
  });
});
