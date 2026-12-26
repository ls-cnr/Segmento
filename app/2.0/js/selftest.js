/*
Copyright (C) 2026 Luca Sabatucci
SPDX-License-Identifier: GPL-3.0-or-later

This file is part of Segmento.
Segmento is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.
Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.
*/

// App self-test: runs only when the app is started with SEGMENTO_TEST=1 (npm run test:app),
// prints a report on stdout and quits.
(function () {
  if (!window.__SEGMENTO_TEST__ || !window.native) return;
  const { invoke } = window.__TAURI__.core;
  const out = (k, v) => invoke('selftest_log', { line: `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}` });
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.addEventListener('load', async () => {
    try {
      await wait(800);
      await out('startup', { app: document.body.classList.contains('is-app'), objects: App.allObjects().length, title: App.doc.title, dirty: App.dirty, menubarHidden: getComputedStyle(document.querySelector('#menubar')).display });
      const menus = async () => { const i = await invoke('selftest_info'); i.menu = i.menu || []; return i; }; // no menu bar on Windows and Linux
      let info = await menus();
      const tmp = info.tmp;
      await out('menu', info.menu.map(m => m.label));
      await out('file menu', (info.menu.find(m => m.label === 'File') || { items: [] }).items);
      await out('edit menu', (info.menu.find(m => m.label === 'Edit') || { items: [] }).items.slice(0, 4));
      App.checkpoint(); App.addObject(App.makeShape(100, 100, 120, 60)); App.changed();
      await wait(200);
      info = await menus();
      await out('after edit', { dirty: App.dirty, window: info.window, title: info.title });
      App.filePath = tmp;
      const saved = await App.saveFile();
      await wait(200);
      info = await menus();
      await out('after save', { saved: !!saved, dirty: App.dirty, window: info.window, title: info.title });
      // text field focus switches Edit to the standard text actions
      const inp = document.createElement('input'); document.body.appendChild(inp); inp.focus();
      await wait(400);
      info = await menus();
      await out('edit menu (text focus)', (info.menu.find(m => m.label === 'Edit') || { items: [] }).items.slice(0, 4));
      inp.remove(); document.activeElement && document.activeElement.blur();
      App.styles.shape.fill.color = '#ff0000'; App.canvas().grid.show = true; App.canvas().units = 'cm';
      App.saveCurrentAsDefaults();
      App.blankDocument();
      const r = { objects: App.allObjects().length, fill: App.styles.shape.fill.color, grid: App.canvas().grid.show, units: App.canvas().units, pristine: App.isPristine() };
      App.restoreFactoryDefaults(); App.blankDocument();
      r.afterReset = { fill: App.styles.shape.fill.color, grid: App.canvas().grid.show, units: App.canvas().units };
      await out('defaults', r);
      App.syncWindow();
      await wait(200);
      await invoke('selftest_open', { path: tmp }); // the blank window is reused
      await wait(800);
      info = await menus();
      await out('after open', { objects: App.allObjects().length, title: App.doc.title, filePath: App.filePath === tmp, dirty: App.dirty, windows: info.windows.length });
      // a shortcut as the page receives it: Ctrl+A, handled here where there is no menu bar
      if (!native.menuBar) { App.select([]); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', ctrlKey: true, bubbles: true, cancelable: true })); await out('ctrl+a', { selected: App.selection.length }); }
      await out('web view', { popover: 'popover' in HTMLElement.prototype, has: CSS.supports('selector(:has(a))'), oklch: CSS.supports('color', 'oklch(.5 .1 200)'), inflate: typeof DecompressionStream, platform: native.platform, agent: navigator.userAgent });
      const files = await Exporter.generate({ format: 'pdf', area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] });
      await out('export', files.map(x => x.name + ' ' + x.data.length));
      const png = await Exporter.generate({ format: 'png', area: 'document', transparent: false, includeNonPrinting: false, resolution: 144, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] });
      await out('export png', png.map(x => x.name + ' ' + x.data.length));
      await out('binary bridge', await invoke('selftest_raw', png[0].data, { headers: { 'x-name': encodeURIComponent(png[0].name) } }));
      // an image: drawn from a short address, and the real picture in undo, in the file and in the export
      const cv = document.createElement('canvas'); cv.width = cv.height = 200; const g2 = cv.getContext('2d'); // large enough not to stay a data: address (js/images.js)
      for (let y = 0; y < 200; y += 2) for (let x = 0; x < 200; x += 2) { g2.fillStyle = `rgb(${(x * y) % 40},${140 + (x * 7 + y * 13) % 60},${(x + y * 3) % 100})`; g2.fillRect(x, y, 2, 2); }
      const src = cv.toDataURL('image/png');
      App.blankDocument();
      const id = App.edit(() => App.addObject(App.makeShape(80, 80, 120, 120, 'shape', { text: '', image: { src, nw: 200, nh: 200, placement: 'stretch', opacity: 1, scale: 1 } }))).id;
      await wait(300);
      const href = document.querySelector(`#content [data-id="${id}"] image`)?.getAttribute('href') || '';
      const drawn = await new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = href; });
      App.edit(() => { App.find(id).x = 200; }); App.undo(); App.undo(); App.redo();
      const back = App.find(id)?.image?.src === src;
      App.filePath = tmp; await App.saveFile(); App.blankDocument();
      await invoke('selftest_open', { path: tmp }); await wait(800);
      const again = App.allObjects()[0]?.image?.src || '';
      const pic = await Exporter.generate({ format: 'png', area: 'document', transparent: false, includeNonPrinting: false, resolution: 72, resUnit: 'in', quality: .8, notes: false, pretty: false, sizes: [{ scale: 100, suffix: '' }] });
      const bmp = await createImageBitmap(new Blob([pic[0].data])), pc = document.createElement('canvas'); pc.width = bmp.width; pc.height = bmp.height; pc.getContext('2d').drawImage(bmp, 0, 0);
      const px = pc.getContext('2d').getImageData(0, 0, bmp.width, bmp.height).data; let green = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 60 && px[i + 1] > 120 && px[i + 2] < 130) green++;
      const image = { address: href.split(':')[0], drawn, undo: back, file: again.startsWith('data:image/png'), exported: green > 100 };
      await out('image', image);
      if (!(image.address === 'blob' && image.drawn === 200 && image.undo && image.file && image.exported)) throw new Error('image: ' + JSON.stringify(image));
      await out('done', 'ok');
    } catch (e) {
      await out('error', e && (e.stack || String(e)));
    } finally {
      invoke('selftest_exit');
    }
  });
})();
