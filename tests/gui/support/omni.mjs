// Fixture e helper per guidare Segmento come farebbe un utente:
// mouse e tastiera reali di Playwright, coordinate espresse nel sistema della pagina del documento.
// Lo stato dell'applicazione (App) viene letto solo per verificare il risultato, mai per provocarlo.
import { test as base, expect } from '@playwright/test';

/** Riquadro dell'inspector che contiene una proprietà: il prefisso, tranne font → text. */
const paneOfKey = key => ({ font: 'text' })[key.split('.')[0]] || key.split('.')[0];

export { expect };

/** Marca il caso come NON IMPL (funzione assente o dummy) e lo interrompe. */
export function nonImpl(reason) {
  base.info().annotations.push({ type: 'esito', description: 'NON IMPL: ' + reason });
  base.skip(true, 'NON IMPL: ' + reason);
}
/** Aggiunge una nota libera al rapporto. */
export function nota(text) { base.info().annotations.push({ type: 'nota', description: text }); }

export const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

export class Omni {
  constructor(page, errors) { this.page = page; this.errors = errors; this.mouse = page.mouse; this.kb = page.keyboard; }

  /* ---------- lettura dello stato ---------- */
  objects() { return this.page.evaluate(() => JSON.parse(JSON.stringify(App.allObjects()))); }
  async obj(id) { return (await this.objects()).find(o => o.id === id); }
  async last() { return (await this.objects()).at(-1); }
  selection() { return this.page.evaluate(() => [...App.selection]); }
  tool() { return this.page.evaluate(() => App.tool); }
  zoom() { return this.page.evaluate(() => App.zoom); }
  async count(filter = 'all') {
    const objs = await this.objects();
    return objs.filter(o => filter === 'all' || (filter === 'line' ? o.type === 'line' : filter === 'text' ? o.isText : o.type !== 'line' && !o.isText)).length;
  }
  history() { return this.page.evaluate(() => ({ undo: Model.History.undo.length, redo: Model.History.redo.length })); }

  /* ---------- coordinate ---------- */
  async paper() { return this.page.locator('#paper').boundingBox(); }
  /** Punto della pagina del documento → punto sullo schermo. */
  async pt(x, y) { const r = await this.paper(), z = await this.zoom(); return { x: r.x + x * z, y: r.y + y * z }; }
  async center(id) {
    return this.page.evaluate((id) => {
      const o = App.find(id), r = document.querySelector('#paper').getBoundingClientRect(), z = App.zoom;
      let c;
      if (o.type === 'line') { const pts = Model.routePoints(o, App.find); const a = pts[Math.floor((pts.length - 1) / 2)], b = pts[Math.floor((pts.length - 1) / 2) + 1] || a; c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
      else c = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
      return { x: r.left + c.x * z, y: r.top + c.y * z };
    }, id);
  }
  /** Punto della linea alla frazione t del percorso (0 = coda, 1 = punta). */
  async linePoint(id, t = 0.5) {
    return this.page.evaluate(([id, t]) => {
      const o = App.find(id), pts = Model.routePoints(o, App.find), r = document.querySelector('#paper').getBoundingClientRect(), z = App.zoom;
      let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      let goal = total * t, p = pts[0];
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (goal <= l) { const k = l ? goal / l : 0; p = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k }; break; } goal -= l; p = pts[i]; }
      return { x: r.left + p.x * z, y: r.top + p.y * z };
    }, [id, t]);
  }

  /* ---------- gesti elementari ---------- */
  async withKeys(mods, fn) { for (const m of mods) await this.kb.down(m); try { return await fn(); } finally { for (const m of [...mods].reverse()) await this.kb.up(m); } }
  /** Trascinamento. `mods` premuti prima del clic; `lateMods` premuti a trascinamento iniziato (es. ⌘ per ignorare l'aggancio). */
  async dragScreen(a, b, { mods = [], lateMods = [], steps = 8 } = {}) {
    await this.withKeys(mods, async () => {
      await this.mouse.move(a.x, a.y); await this.mouse.down();
      await this.mouse.move(a.x + (b.x - a.x) / 4, a.y + (b.y - a.y) / 4, { steps: 2 });
      await this.withKeys(lateMods, async () => {
        await this.mouse.move(a.x + (b.x - a.x) / 2, a.y + (b.y - a.y) / 2, { steps });
        await this.mouse.move(b.x, b.y, { steps }); await this.mouse.up();
      });
    });
  }
  async drag(x1, y1, x2, y2, opts) { await this.dragScreen(await this.pt(x1, y1), await this.pt(x2, y2), opts); }
  async clickAt(x, y, { mods = [], button = 'left', clickCount = 1 } = {}) { const p = await this.pt(x, y); await this.withKeys(mods, () => this.mouse.click(p.x, p.y, { button, clickCount })); }
  async clickObj(id, { mods = [], button = 'left', clickCount = 1 } = {}) { const p = await this.center(id); await this.withKeys(mods, () => this.mouse.click(p.x, p.y, { button, clickCount })); }
  async dragObj(id, dx, dy, opts = {}) { const p = await this.center(id), z = await this.zoom(); await this.dragScreen(p, { x: p.x + dx * z, y: p.y + dy * z }, opts); }
  async key(k) { await this.kb.press(k); }
  async cmd(k) { await this.kb.press(`${MOD}+${k}`); }
  async emptySpot() { return { x: 700, y: 650 }; }
  async clickEmpty() { await this.clickAt(700, 650); }

  /* ---------- rail, strumenti e pannelli ---------- */
  rail(tool) { return this.page.locator(`[data-rail-tool="${tool}"]`); }
  async useTool(tool) { await this.rail(tool).click(); }
  async openPanel(panel) { const b = this.page.locator(`[data-rail-panel="${panel}"]`); if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click(); }

  /* ---------- creazione ---------- */
  async drawShape(x, y, w, h, opts = {}) { await this.useTool('shape'); await this.drag(x, y, x + w, y + h, opts); return this.last(); }
  async drawLine(a, b, opts = {}) {
    await this.useTool('line');
    const pa = typeof a === 'string' ? await this.center(a) : await this.pt(a.x, a.y);
    const pb = typeof b === 'string' ? await this.center(b) : await this.pt(b.x, b.y);
    await this.dragScreen(pa, pb, opts);
    return this.last();
  }
  async addText(x, y, text) {
    await this.useTool('text'); await this.clickAt(x, y);
    await expect(this.page.locator('#text-editor')).toBeVisible();
    await this.kb.type(text); await this.kb.press('Escape');
    return this.last();
  }
  /** Scena standard: due rettangoli, un'ellisse, una linea connessa, una linea libera, un testo. */
  async scene() {
    const a = await this.drawShape(80, 80, 120, 70);
    const b = await this.drawShape(360, 80, 120, 70);
    const c = await this.drawShape(80, 300, 100, 100);
    const link = await this.drawLine(a.id, b.id);
    const free = await this.drawLine({ x: 300, y: 320 }, { x: 480, y: 400 });
    const t = await this.addText(300, 220, 'Titolo');
    await this.key('Escape'); await this.clickEmpty();
    return { a, b, c, link, free, t };
  }

  /* ---------- inspector ---------- */
  get ins() { return this.page.locator('#inspector'); }
  heading() { return this.page.locator('#ins-heading'); }
  pane(id) { return this.page.locator(`#inspector .ins-scroll [data-pane="${id}"]:not([hidden])`); } // un box, o una sezione dentro un box
  /** A command of the selection, in the command bar (U3: the actions are no longer in the inspector). */
  barCmd(id) { return this.page.locator(`#command-bar [data-bar-cmd="${id}"]:visible`); }
  /** Whether the command is offered for the selection, in sight or in «More», and whether it can be run. */
  async barState(id) {
    await this.page.evaluate(() => window.CommandBar?.render());
    return this.page.evaluate((id) => { const s = CommandBar.state, c = Commands.get(id); return { offered: s.shown.includes(id) || s.more.includes(id), enabled: !!c && Commands.enabled(id) }; }, id);
  }
  /** Runs a command of the selection with a click: on its button, or from «More». */
  async barRun(id) {
    // «Modifica parti» non è più nella barra (dicembre 2026): si entra nell'oggetto con un secondo clic
    if (id === 'diagram.editParts') { await this.page.evaluate(() => Commands.run('diagram.editParts')); return; }
    await this.page.evaluate(() => window.CommandBar?.render());
    const b = this.barCmd(id);
    if (await b.count()) { await b.click(); return; }
    // in «More»: it opens a second row of tiles
    const inMore = await this.page.evaluate((id) => CommandBar.state.more.includes(id), id);
    if (!inMore) throw new Error(`il comando ${id} non è nella barra dei Comandi`);
    await this.page.locator('#command-row [data-bar-more]').click();
    await this.barCmd(id).click();
  }
  async panes() { return this.page.$$eval('#inspector .ins-scroll > .pane', ps => ps.map(p => p.dataset.pane)); }
  // Il box che contiene una sezione, se questa selezione la mostra dentro un box di più sezioni (Inspector.box)
  async boxOfPart(id) {
    return this.page.evaluate(async id => {
      // l'inspector si aggiorna al fotogramma dopo la selezione
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const q = i => document.querySelector(`#inspector .ins-scroll > [data-pane="${i}"], #add-properties [data-add-property="${i}"]`);
      return Inspector.boxes().filter(b => b.parts.some(p => p.id === id)).map(b => b.id).find(q) || null;
    }, id);
  }
  async openPane(id) {
    const box = await this.boxOfPart(id);
    if (box) { await this.openPane(box); await expect(this.pane(id), `Sezione "${id}" nel box "${box}"`).toBeVisible(); return this.pane(id); }
    const p = this.pane(id);
    // una sezione opzionale non ancora aggiunta (Riempimento, Punte, Tipografia…) si aggiunge con il suo "+"
    const chip = this.page.locator(`#add-properties [data-add-property="${id}"]`);
    if (!(await p.count()) && await chip.count()) await chip.click();
    await expect(p, `Sezione "${id}" presente nell'inspector`).toBeVisible();
    if (await p.evaluate(e => e.classList.contains('collapsed'))) await p.locator('header').first().click();
    await expect(p).not.toHaveClass(/collapsed/);
    return p;
  }
  field(k, pane) { return (pane ? this.pane(pane) : this.page.locator('#inspector .ins-scroll')).locator(k.startsWith('[') ? `${k}:visible` : `[data-k="${k}"]:visible`).first(); }
  async setField(k, value, pane) {
    if (pane) await this.openPane(pane);
    const f = this.field(k, pane);
    const tag = await f.evaluate(e => e.tagName + ':' + (e.type || ''));
    if (tag.startsWith('SELECT')) await f.selectOption(String(value));
    else if (tag.endsWith('checkbox')) await f.setChecked(!!value);
    else if (tag.endsWith('color') || tag.endsWith('range')) await f.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(value));
    else { await f.fill(String(value)); await f.press('Enter'); }
  }
  async openShapePicker() {
    const pane = await this.openPane('shape');
    const trigger = pane.locator('button.field-shape');
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
    return pane.locator('.shape-picker');
  }
  async chooseShape(name) {
    await (await this.openShapePicker()).locator(`[data-shape="${name}"]`).click();
  }
  async openFontPicker() {
    const pane = await this.openPane('text');
    const trigger = pane.locator('button.field-font');
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
    return pane.locator('.field-font-list');
  }
  async chooseFont(family) {
    await (await this.openFontPicker()).locator(`[data-font-choice="${family}"]`).click();
  }
  async openPalette(key, section = paneOfKey(key)) {
    const pane = await this.openPane(section);
    await pane.locator(`[aria-controls="field-color-${key}"], [aria-controls$="-${key}"][aria-controls^="field-color-"]`).first().click(); // anche Area e Documento (field-color-ck-…)
    return pane.locator(`[data-palette-key="${key}"] [data-palette-color]`);
  }
  async choosePaletteColor(key, color, section = paneOfKey(key)) {
    await this.openPalette(key, section);
    await this.pane(section).locator(`[data-palette-key="${key}"] [data-palette-color="${color}"]`).click();
  }
  /** Clic su un pulsante di un controllo segmentato (data-seg-k / data-seg-ck). */
  async seg(k, v, pane) { if (pane) await this.openPane(pane); await this.page.locator(`#inspector .ins-scroll [data-seg-k="${k}"] [data-v="${v}"]:visible, #inspector .ins-scroll [data-seg-ck="${k}"] [data-v="${v}"]:visible`).first().click(); }
  /** Disegno SVG dell'oggetto. */
  svg(id) { return this.page.locator(`#content [data-id="${id}"]`).first(); }
  /** Rettangolo effettivo dei glifi del testo di un oggetto (misurato con un Range DOM). */
  async textRect(id) {
    return this.page.evaluate((id) => {
      const el = document.querySelector(`#content [data-id="${id}"] .og-text`); if (!el) return null;
      const rects = []; const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const r = document.createRange(); r.selectNodeContents(n); rects.push(...[...r.getClientRects()].filter(q => q.width > 0)); }
      if (!rects.length) return null;
      const x = Math.min(...rects.map(q => q.left)), y = Math.min(...rects.map(q => q.top));
      return { x, y, w: Math.max(...rects.map(q => q.right)) - x, h: Math.max(...rects.map(q => q.bottom)) - y, lines: new Set(rects.map(q => Math.round(q.top))).size };
    }, id);
  }
  async svgHTML(id) { return this.svg(id).evaluate(e => e.outerHTML); }
  /* ---------- file .oc ---------- */
  // Salva e riapri: il documento diventa un file .oc (ZIP) e si riapre da quei byte, come Salva e poi Apri.
  async reopen(name = 'documento.oc') { return this.page.evaluate(async (n) => App.openBytes(await App.documentBytes(), null, null, n), name); }
  // Apre un documento costruito nel test (oggetto JS), scritto come file .oc.
  async openDoc(doc, name = 'documento.oc') { return this.page.evaluate(async ([d, n]) => App.openBytes(await OgClone.write(d), null, null, n), [doc, name]); }
  // I byte di un file .oc scritto dalla pagina, come Buffer.
  async fileBytes(doc) { return Buffer.from(await this.page.evaluate(async (d) => { const b = d ? await OgClone.write(d) : await App.documentBytes(); let s = ''; b.forEach(x => s += String.fromCharCode(x)); return btoa(s); }, doc || null), 'base64'); }
  async addProperty(id) {
    const box = await this.boxOfPart(id);
    if (box && await this.pane(box).count()) await this.openPane(box); // il box c'è già
    else await this.page.locator(`[data-add-property="${box || id}"]`).click();
    // «+ Ombra e ombra del testo» accende l'ombra della forma: quella del testo si sceglie nel box
    if (box && id === 'textShadow' && await this.field('textShadow.type', 'textShadow').inputValue() === 'none') await this.setField('textShadow.type', 'drop', 'textShadow');
  }
  async cmdButton(cmd) { await this.page.locator(`#inspector .ins-scroll [data-cmd="${cmd}"]:visible`).first().click(); }

  /* ---------- menu contestuale ---------- */
  async contextMenuAt(p) { await this.mouse.click(p.x, p.y, { button: 'right' }); return this.page.locator('.ctx-menu, .popup-menu, .menu-popup').last(); }
}

/** Con SCENE_CHECK=1: dopo ogni ridisegno parziale (js/scene.js) lo schermo è uguale a un ridisegno completo.
 *  Con questa opzione 8.2.1 e 8.2.2 falliscono per l'avviso dell'iframe protetto, che rifiuta anche questo script. */
function checkScene() {
  document.addEventListener('DOMContentLoaded', () => {
    const draw = Scene.draw, NS = 'http://www.w3.org/2000/svg';
    const plain = (el) => { const c = el.cloneNode(true); c.querySelectorAll('.out-of-focus, .grid-excluded').forEach(n => n.classList.remove('out-of-focus', 'grid-excluded')); return c.innerHTML; };
    const joined = (parts) => parts.map(p => p.parts ? p.open + joined(p.parts) + '</g>' : p.svg).join('');
    Scene.draw = (el, parts) => {
      draw.call(Scene, el, parts);
      const full = document.createElementNS(NS, 'g'); full.innerHTML = joined(parts);
      const a = plain(el), b = full.innerHTML; if (a === b) return;
      let i = 0; while (a[i] === b[i]) i++;
      console.error('SCENE_CHECK: ' + a.slice(Math.max(0, i - 80), i + 80) + ' ≠ ' + b.slice(Math.max(0, i - 80), i + 80));
    };
  });
}

export const test = base.extend({
  omni: [async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => { const at = (e.stack || '').split('\n').find(l => /\.js:\d+/.test(l)) || ''; const msg = 'pageerror: ' + e.message + (at ? ' @ ' + at.trim().replace(/^at\s+/, '').replace(/https?:\/\/[^/]+\//, '') : ''); if (!errors.includes(msg)) errors.push(msg); });
    page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console: ' + m.text()); });
    page.on('dialog', d => d.dismiss().catch(() => {}));
    if (process.env.SCENE_CHECK) await page.addInitScript(checkScene);
    await page.goto('/index.html');
    // I casi esistenti descrivono l'interfaccia italiana: la lingua si fissa qui (quella predefinita è l'inglese).
    // Lo zoom iniziale è 100%, come quando i casi sono stati scritti (il predefinito è adatta alla finestra, sezione 43).
    await page.evaluate(() => { try { localStorage.clear(); localStorage.setItem('segmento.lang', 'it'); localStorage.setItem('segmento.startZoom', '100'); } catch (e) {} });
    await page.reload();
    await page.waitForFunction(() => window.ModernUI?.ready && window.App?.doc);
    const omni = new Omni(page, errors);
    await use(omni);
    expect(errors, 'Errori JavaScript rilevati durante il caso').toEqual([]);
  }, { auto: true }],
});
