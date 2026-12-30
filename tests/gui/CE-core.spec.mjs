// Sezione 71 – F6: il core da solo, senza l'interfaccia di Segmento (core.json, js/shell.js)
import { test as base, expect } from '@playwright/test';
import { test as omniTest } from './support/omni.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');
const core = JSON.parse(read('core.json'));
const html = (dir = '', more = '', product = '') => `<!DOCTYPE html><html><head><meta charset="utf-8"><base href="/">
  ${core.styles.map(f => `<link rel="stylesheet" href="${dir}${f}">`).join('')}<style>html,body{height:100%;margin:0}</style></head>
  <body data-tool="select"><div id="scroller" class="scroller" style="position:absolute;inset:0"><div id="stage" class="stage">
  <svg id="paper" xmlns="http://www.w3.org/2000/svg"><g id="content"></g><g id="overlay"></g></svg>
  <div id="text-editor" class="text-editor" contenteditable="true" spellcheck="false"></div></div></div><div id="measure" class="measure"></div>${product && `<script>window.PRODUCT=${product}</script>`}
  ${core.scripts.map(f => `<script src="${dir}${f}"></script>`).join('')}<script>${more};App.init()</script></body></html>`;

// La pagina con la sola area di disegno; gli errori non attesi fanno fallire il caso
const test = base.extend({
  open: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('dialog', d => d.accept());
    await use(async (dir, more, product) => {
      await page.route('**/solo-core.html', r => r.fulfill({ contentType: 'text/html', body: html(dir, more, product) }));
      if (dir) await page.route(`**/${dir}**`, r => r.fulfill({ path: root + new URL(r.request().url()).pathname.slice(1 + dir.length) }));
      await page.goto('/solo-core.html'); await page.waitForFunction(() => window.App?.doc);
    });
    expect(errors).toEqual([]);
  },
});
const drag = async (page, a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 5 }); await page.mouse.up(); };

test.describe('71 Il core senza interfaccia', () => {
  test('71.1 con la sola area di disegno: si disegna, si sposta, si scrive, si annulla, si dispone e si esporta', async ({ page, open }) => {
    await open();
    expect(await page.evaluate(() => ['UI', 'ModernUI', 'Inspector', 'CommandBar', 'Documents', 'Gantt', 'Profile'].filter(k => k in window))).toEqual([]);
    await page.evaluate(() => App.setTool('shape')); await drag(page, [200, 200], [320, 280]);
    const box = () => page.evaluate(() => { const o = App.allObjects()[0]; return [o.x, o.y, o.w, o.h]; });
    const was = await box(); expect(was.slice(2)).toEqual([120, 80]);
    await drag(page, [260, 240], [360, 300]);
    const now = await box(); expect(now[0]).toBeGreaterThan(was[0] + 80); expect(now[1]).toBeGreaterThan(was[1] + 40);
    await page.mouse.dblclick(360, 300); await page.keyboard.type('ciao'); await page.keyboard.press('Escape');
    expect(await page.evaluate(() => App.allObjects()[0].text)).toBe('ciao');
    await page.evaluate(() => { App.undo(); App.undo(); }); expect(await box()).toEqual(was);
    // la linea, la penna con Esc, la copia in griglia non hanno bisogno di barre
    await page.evaluate(() => App.setTool('pen')); await page.mouse.click(500, 200); await page.keyboard.press('Escape');
    const n = await page.evaluate(() => { App.createDiagram('hierarchical', { x: 300, y: 300 }); App.setZoom(1.5); return App.allObjects().length; });
    expect(n).toBe(6); await expect(page.locator('#content .obj')).toHaveCount(6);
    const files = await page.evaluate(async () => (await Exporter.generate({ format: 'png', area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] })).map(f => f.data.length));
    expect(files).toHaveLength(1); expect(files[0]).toBeGreaterThan(1000);
  });

  test('71.2 un documento .oc scritto dal core si riapre nel core', async ({ page, open }) => {
    await open();
    const r = await page.evaluate(async () => {
      App.addObject(App.makeShape(50, 60, 70, 80)); App.createDiagram('radial', { x: 300, y: 300 });
      const before = App.allObjects().map(o => o.id), bytes = await App.documentBytes();
      App.blankDocument(); const empty = App.allObjects().length;
      await Shell.open(bytes, null, null, 'prova.oc'); return { before, empty, after: App.allObjects().map(o => o.id) };
    });
    expect(r.empty).toBe(0); expect(r.after).toEqual(r.before);
  });

  test('71.3 il core in un\'altra cartella trova da solo formule e script', async ({ page, open }) => {
    await open('nucleo/');
    await page.evaluate(() => {
      const t = App.addObject(App.makeShape(40, 40, 160, 80)); t.textMode = 'latex'; t.text = 'x^2';
      App.addObject(Object.assign(App.makeShape(260, 40, 160, 120), Computed.create('template'))); App.changed();
    });
    await expect.poll(() => page.evaluate(() => [!!window.MathJax?.tex2svg, !!window.wasmoon]), { timeout: 20000 }).toEqual([true, true]);
  });

  test('71.4 un\'altra interfaccia risponde al core con Shell.use; una voce sconosciuta è un errore', async ({ page, open }) => {
    await open('', `window.log=[];Shell.use({ shortcut(e){ if(e.key!=='j')return false; log.push('j'); return true; }, sizeNote:(b)=>' ['+Math.round(b.w)+']',
      overlay:()=>'<circle id="mio" r="3"/>', pointer:(t)=>{window.where=t}, refreshBar(){log.push('bar')} })`);
    await expect(page.locator('#overlay #mio')).toHaveCount(1);
    await page.keyboard.press('j'); await page.evaluate(() => App.setTool('shape'));
    await page.mouse.move(200, 200); await page.mouse.down(); await page.mouse.move(300, 260, { steps: 4 });
    await expect(page.locator('#overlay text', { hasText: '[100]' })).toHaveCount(1); await page.mouse.up();
    expect(await page.evaluate(() => where)).toMatch(/\d+, \d+/);
    await page.evaluate(() => App.setTool('pen')); await page.mouse.click(500, 200); await page.keyboard.press('Escape');
    expect(await page.evaluate(() => log)).toEqual(['j', 'bar']);
    expect(await page.evaluate(() => { try { Shell.use({ sbagliata() {} }); } catch (e) { return e.message; } })).toContain('sbagliata');
  });

  test('71.8 un\'altra app ha il suo nome nei file, la sua estensione e le sue preferenze, senza toccare quelle di Segmento', async ({ page, open }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('segmento.lang')) localStorage.setItem('segmento.lang', 'it'); });
    await open('', '', `{ name: 'Mappe', ext: 'ocmap', store: 'mappe/' }`);
    const r = await page.evaluate(async () => {
      I18n.setLang('en'); App.saveCurrentAsDefaults(); Keymap.setCombo('tool:shape', 'k'); App.addObject(App.makeShape(10, 10, 50, 50));
      const z = OgClone.zipRead(await App.documentBytes()), dec = new TextDecoder();
      const opt = { area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] };
      const text = async (format) => new TextDecoder('latin1').decode((await Exporter.generate({ ...opt, format }))[0].data);
      return { keys: Object.keys(localStorage).sort(), lang: localStorage.getItem('segmento.lang'), app: JSON.parse(dec.decode(await OgClone.entryBytes(z.get('manifest.json')))).generator.app, eps: /%%Creator: Mappe/.test(await text('eps')) };
    });
    expect(r.lang).toBe('it'); expect(r.keys.filter(k => k !== 'segmento.lang').length).toBeGreaterThanOrEqual(2);
    expect(r.keys.filter(k => !k.startsWith('mappe/'))).toEqual(['segmento.lang']); expect(r.eps).toBe(true);
    expect(r.app).toBe('Mappe');
    const got = page.waitForEvent('download'); // senza la finestra di salvataggio del browser
    await page.evaluate(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; App.doc.title = 'Cripta'; App.saveFile(); });
    expect((await got).suggestedFilename()).toBe('Cripta.ocmap');
    expect(await page.evaluate(() => ['Cripta.ocmap', 'a.b.OC', 'x.ogclone', 'nota.txt'].map(Product.withoutExt))).toEqual(['Cripta', 'a.b', 'x', 'nota.txt']);
  });

  test('71.5 core.json: i file esistono e hanno lo stesso ordine di index.html', () => {
    const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
    expect(core.scripts).toEqual(scripts.filter(f => core.scripts.includes(f)));
    for (const f of [...core.scripts, ...core.styles, ...core.lazy, ...core.notices]) expect(existsSync(root + f), f).toBe(true);
    const styles = [...read('index.html').matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
    expect(styles.slice(0, core.styles.length)).toEqual(core.styles);
  });

  test('71.6 il confine: nessun file del core nomina un oggetto definito fuori dal core', () => {
    const all = ['js', 'js/app', 'js/interact', 'js/tools'].flatMap(d => readdirSync(root + d).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`));
    const names = new Set();
    for (const f of all) if (!core.scripts.includes(f)) for (const m of read(f).matchAll(/window\.([A-Z]\w+)\s*=(?!=)/g)) names.add(m[1]);
    for (const f of core.scripts) if (!f.includes('/vendor/')) for (const m of read(f).matchAll(/window\.([A-Z]\w+)\s*=(?!=)/g)) names.delete(m[1]); // of the core too
    names.delete('APP_VERSION'); // each application has its own
    expect(names.size).toBeGreaterThan(20);
    const word = new RegExp(`(?<![\\w.'"])(?:window\\.)?(${[...names].join('|')})(?=\\??\\.|\\()|window\\.(${[...names].join('|')})\\b`), out = [];
    for (const f of core.scripts) if (!/vendor|locales/.test(f)) for (const [i, l] of read(f).replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, '')).split('\n').entries()) {
      const code = l.replace(/(^|\s)\/\/.*$/, ''); if (word.test(code)) out.push(`${f}:${i + 1} ${code.trim().slice(0, 100)}`);
    }
    expect(out).toEqual([]);
  });
});

omniTest('71.7 in Segmento le risposte sono le sue: la barra dei Comandi, le misure uguali nel riquadro', async ({ omni, page }) => {
  await omni.drawShape(100, 100, 120, 80);
  await page.evaluate(() => App.setTool('shape'));
  const a = await omni.pt(300, 300), b = await omni.pt(420, 380);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 });
  await expect(page.locator('#overlay text', { hasText: /= \d+ oggetti/ })).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('#status-coords')).toHaveText(/\d+, \d+/);
});

omniTest('71.9 scegliere un file: l\'elemento resta nella pagina fino alla scelta, poi sparisce', async ({ page }) => {
  await page.evaluate(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
  const fc = page.waitForEvent('filechooser');
  await page.evaluate(() => { App.openFile(); });
  const chooser = await fc; expect(await page.locator('body > input[type=file]').count()).toBe(1);
  const bytes = await page.evaluate(async () => { const d = Model.newDocument(); d.title = 'x'; return [...await App.documentBytes(d)]; });
  await chooser.setFiles({ name: 'Cripta.oc', mimeType: '', buffer: Buffer.from(bytes) });
  await expect(page.locator('body > input[type=file]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => App.doc.title)).toBe('Cripta');
});

omniTest('71.10 un fondale (Kinds.backdrop): disegnato dagli oggetti del livello, anche mentre si trascina, mai nel file', async ({ omni, page }) => {
  await omni.drawShape(100, 100, 120, 80);
  await page.evaluate(() => {
    window.calls = [];
    Kinds.backdrop('prova', { match: l => l.objects.some(o => o.fondale),
      back: l => l.objects.map(o => ({ key: o.id, svg: `<rect class="fondale" x="${o.x - 10}" y="${o.y - 10}" width="${o.w + 20}" height="${o.h + 20}" fill="#ccc"/>` })),
      front: () => '<path class="sopra" d="M0 0H9"/>', settle: (l, c, live) => { calls.push(live); } });
    App.render();
  });
  await expect(page.locator('.fondale')).toHaveCount(0); // il livello non lo chiede
  await page.evaluate(() => App.edit('x', () => { App.canvas().layers[0].objects[0].fondale = true; }));
  await expect(page.locator('.fondale')).toHaveAttribute('x', '90'); await expect(page.locator('.sopra')).toHaveCount(1);
  expect(await page.evaluate(() => { const k = [...document.querySelector('.layer').children].map(n => n.getAttribute('class')); return [k.indexOf('fondale') < k.indexOf('obj'), k.indexOf('sopra') > k.indexOf('obj'), calls.includes(false)]; })).toEqual([true, true, true]);
  const a = await omni.pt(160, 140), b = await omni.pt(220, 200);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 });
  const live = await page.evaluate(() => [+document.querySelector('.fondale').getAttribute('x') + 10, App.canvas().layers[0].objects[0].x]);
  expect(live[0]).toBe(live[1]); expect(live[1]).toBeGreaterThan(130);
  await page.mouse.up();
  const r = await page.evaluate(async () => {
    const z = OgClone.zipRead(await App.documentBytes()), doc = new TextDecoder().decode(await OgClone.entryBytes(z.get('document.json')));
    const opt = { area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }], format: 'svg' };
    return { inFile: /class=/.test(doc), svg: /class="fondale"/.test(new TextDecoder().decode((await Exporter.generate(opt))[0].data)) };
  });
  expect(r).toEqual({ inFile: false, svg: true });
});

test('71.11 un tipo che si aggancia dal centro (snapEdges): trascinato resta centrato sulla griglia; gli altri dal bordo', async ({ page, open }) => {
  await open(); await page.evaluate(() => {
    Kinds.trait('perno', { match: o => !!o.perno, caps: { snapEdges: false } }); Object.assign(App.canvas().grid, { major: 40, minor: 2, snap: true });
    const put = (x, perno) => { const o = App.makeShape(x, 90, 20, 20); if (perno) o.perno = true; App.addObject(o); }; put(90, true); put(190, false); put(290, true); App.setTool('select'); App.select([]); App.render();
  });
  const at = (x, y) => page.evaluate(([x, y]) => { const r = document.querySelector('#paper').getBoundingClientRect(); return [r.left + x * App.zoom, r.top + y * App.zoom]; }, [x, y]);
  const mids = () => page.evaluate(() => App.allObjects().map(o => [o.x + o.w / 2, o.y + o.h / 2]));
  await drag(page, await at(100, 100), await at(143, 163)); expect((await mids())[0]).toEqual([140, 160]);
  await drag(page, await at(200, 100), await at(243, 163)); expect((await mids())[1]).toEqual([250, 170]); // bordo a 240, 160
  await page.evaluate(() => App.select([App.allObjects()[0].id, App.allObjects()[2].id])); // insieme: contano come il primo
  await drag(page, await at(300, 100), await at(322, 121)); const m = await mids(); expect([m[0], m[2]]).toEqual([[160, 180], [320, 120]]);
});

test('71.12 un oggetto ruotato: il puntatore sulle maniglie segue la direzione che hanno sulla pagina', async ({ page, open }) => {
  await open(); const all = (turn) => page.evaluate((turn) => {
    const o = App.allObjects()[0] || App.addObject(App.makeShape(200, 200, 120, 80)); o.rotation = turn; App.setTool('select'); App.select([o.id]); App.render();
    return Object.fromEntries([...document.querySelectorAll('#overlay [data-handle]')].filter(e => e.dataset.handle.length <= 2).map(e => [e.dataset.handle, getComputedStyle(e).cursor.replace('-resize', '')]));
  }, turn);
  const flat = { n: 'ns', s: 'ns', e: 'ew', w: 'ew', nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' }, quarter = { n: 'ew', s: 'ew', e: 'ns', w: 'ns', nw: 'nesw', se: 'nesw', ne: 'nwse', sw: 'nwse' };
  expect(await all(0)).toEqual(flat); expect(await all(90)).toEqual(quarter); expect(await all(270)).toEqual(quarter); expect(await all(-90)).toEqual(quarter); expect(await all(180)).toEqual(flat); expect(await all(20)).toEqual(flat);
  expect(await all(45)).toEqual({ n: 'nesw', s: 'nesw', e: 'nwse', w: 'nwse', nw: 'ns', se: 'ns', ne: 'ew', sw: 'ew' });
});

test('71.13 una pagina molto grande si vede intera, anche sotto il 10%', async ({ page, open }) => {
  await open(); const size = (w, h) => page.evaluate(([w, h]) => { const c = App.canvas(); c.width = w; c.height = h; App.render(); App.setZoom(.001); const sc = document.querySelector('#scroller'); return { z: App.zoom, whole: w * App.zoom <= sc.clientWidth && h * App.zoom <= sc.clientHeight }; }, [w, h]);
  expect((await size(800, 600)).z).toBeCloseTo(.1, 6);
  const big = await size(30000, 24000); expect(big.z).toBeLessThan(.1); expect(big.whole).toBe(true);
  const back = await page.evaluate(() => { App.zoomFit(); const z = App.zoom; App.recordView(); App.setZoom(1); App.applyView(); return [z, App.zoom]; });
  expect(back[0]).toBeLessThan(.1); expect(back[1]).toBeCloseTo(back[0], 3);
});

test('71.14 con ⌘ premuto le maniglie d’angolo mostrano il puntatore della rotazione, anche su un oggetto ruotato; lasciato, tornano le frecce', async ({ page, open }) => {
  await open(); await page.evaluate(() => { const o = App.addObject(App.makeShape(200, 200, 120, 80)); o.rotation = 30; App.setTool('select'); App.select([o.id]); App.render(); });
  const cursors = () => page.evaluate(() => Object.fromEntries(['nw', 'ne', 'se', 'sw', 'n'].map(h => [h, getComputedStyle(document.querySelector(`#overlay [data-handle="${h}"]`)).cursor.replace(/^url.*, /s, '')])));
  const b = await page.locator('#overlay [data-handle="se"]').boundingBox(); await page.mouse.move(b.x + 2, b.y + 2); const flat = await cursors(); expect(flat.se).toMatch(/resize/);
  await page.keyboard.down('Meta'); await page.mouse.move(b.x + 3, b.y + 3); expect(await cursors()).toEqual({ nw: 'alias', ne: 'alias', se: 'alias', sw: 'alias', n: flat.n });
  await page.keyboard.up('Meta'); await page.mouse.move(b.x + 2, b.y + 2); expect(await cursors()).toEqual(flat);
});
