// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
import { test, expect } from './support/omni.mjs';

test('2.15 una griglia 10x10 con ombra conserva i filtri durante il trascinamento; annulla', async ({ omni, page }) => {
  const ids = await page.evaluate(() => {
    const layer = App.activeLayer();
    for (let i = 0; i < 100; i++) {
      const o = App.makeShape(50 + (i % 10) * 24, 60 + Math.floor(i / 10) * 24, 12, 12);
      o.fill = { type: 'solid', color: '#88bbff' };
      o.shadow = { ...Model.SHADOW, type: 'drop' }; layer.objects.push(o);
    }
    App.canvas().grid.snap = false; App.smartGuidesOn = false;
    App.changed(); App.selectAll();
    return layer.objects.map(o => o.id);
  });
  const old = await omni.obj(ids[0]), p = await omni.center(ids[0]);
  await page.evaluate(() => { window.shadowFilterBeforeDrag = document.querySelector('#content filter'); });
  await omni.mouse.move(p.x, p.y); await omni.mouse.down();
  await omni.mouse.move(p.x + 30, p.y + 20, { steps: 8 });
  expect(await page.evaluate(() => window.shadowFilterBeforeDrag.isConnected)).toBe(true);
  await omni.mouse.up();
  expect(await page.locator('#content filter').count()).toBe(100);
  expect((await omni.obj(ids[0])).x).toBeGreaterThan(old.x);
  await omni.cmd('z');
  expect((await omni.obj(ids[0])).x).toBe(old.x);
  expect((await omni.obj(ids[0])).shadow.type).toBe('drop');
});
