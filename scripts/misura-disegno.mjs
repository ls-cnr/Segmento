// Misura la velocità del disegno e il peso di un passo di Annulla, in Chromium e WebKit (docs/ANALISI_DUE_PRODOTTI.md §5).
//   node scripts/misura-disegno.mjs            serve l'app su 127.0.0.1:4317 (npx http-server . -p 4317 -c-1 -s)
// Tempi in ms fino al fotogramma disegnato, mediane; dura circa un minuto.
import { chromium, webkit } from '@playwright/test';
const url = process.env.URL || 'http://127.0.0.1:4317/index.html';
const med = (a) => +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(1);
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await type.launch();
  for (const [n, kind] of [[1000, 'forme'], [5000, 'forme'], [10000, 'forme'], [200, 'texture'], [3000, 'mappa']]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 880 } });
    await page.goto(url); await page.waitForFunction(() => window.App?.doc);
    const r = await page.evaluate(async ([n, kind]) => {
      // mappa: forme con texture diverse, etichette e linee; tutta visibile
      const tex = []; for (let k = 0; k < (kind === 'forme' ? 0 : kind === 'texture' ? 1 : 6); k++) {
        const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), d = x.createImageData(512, 512);
        for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256; x.putImageData(d, 0, 0); tex.push(c.toDataURL('image/jpeg', .9)); }
      const L = App.activeLayer(), side = Math.ceil(Math.sqrt(n * 1.4)), step = kind === 'texture' ? 40 : 20, names = ['Rectangle', 'Hexagon', 'Diamond', 'Circle'];
      for (let i = 0; i < n; i++) {
        const x = 40 + (i % side) * step, y = 40 + Math.floor(i / side) * step;
        if (kind === 'mappa' && i % 10 === 9) { const l = App.makeLine({ x, y }, { x: x + step, y: y + step }); L.objects.push(l); continue; }
        const o = App.makeShape(x, y, step - 4, step - 4); o.shape = names[i % 4]; o.fill = { type: 'solid', color: '#c8b48c' }; if (o.shadow) o.shadow.type = 'none';
        if (tex.length && (kind === 'texture' || i % 5 === 0)) o.image = { src: tex[i % tex.length], placement: 'tile', nw: 512, nh: 512, scale: .1, opacity: 1 };
        if (kind === 'mappa' && i % 20 === 1) o.text = 'S' + i;
        L.objects.push(o);
      }
      App.changed(); if (kind === 'mappa') App.setZoom(Math.min(1, 800 / App.canvas().height));
      const frame = () => new Promise(r => requestAnimationFrame(() => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0); }));
      const time = async (k, fn) => { const a = []; for (let i = 0; i < k; i++) { await frame(); const t = performance.now(); fn(i); await frame(); a.push(performance.now() - t); } return a; };
      await new Promise(r => setTimeout(r, 500));
      const o = L.objects[side + 2]; window.Scene?.reset && await frame();
      const full = await time(5, () => { window.Scene?.reset(); App.render(); });
      const one = await time(7, (i) => { App.checkpoint(); o.fill = { type: 'solid', color: i % 2 ? '#ff0000' : '#00ff00' }; App.changed(); });
      const js = []; for (let i = 0; i < 5; i++) { const t = performance.now(); App.render(); js.push(performance.now() - t); }
      return { full, one, js, kb: Math.round(Model.History.undo.at(-1).length / 1024) };
    }, [n, kind]);
    console.log(`${name.padEnd(8)} ${String(n).padStart(5)} ${kind.padEnd(8)} ridisegno completo ${med(r.full)} · un colore ${med(r.one)} · senza cambi ${med(r.js)} · passo di Annulla ${r.kb} KB`);
    await page.close();
  }
  await browser.close();
}
