// Phase 0 runner: serves this folder, opens bench.html in Chromium and WebKit (Playwright from the repository),
// writes results.json and a screenshot per browser.  Usage: npm run bench
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';

const root = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.map': 'application/json' };
const server = http.createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try { const body = await readFile(join(root, path === '/' ? 'bench.html' : path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(4320, '127.0.0.1', r));

const all = {};
for (const [name, type] of [['chromium', chromium], ['webkit', webkit]].filter(([n]) => !process.env.BROWSER || n === process.env.BROWSER)) {
  const browser = await type.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 480 } });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => console.error(`  ${name} ${m.text()}`));
  await page.goto('http://127.0.0.1:4320/bench.html');
  await page.waitForFunction(() => window.benchReady, null, { timeout: 30000 });
  all[name] = await page.evaluate((only) => window.runBench(only), process.env.ONLY || '');
  all[name].pageErrors = errors;
  await page.screenshot({ path: join(root, `pie-${name}.png`) });
  await browser.close();
}
server.close();
await writeFile(join(root, 'results.json'), JSON.stringify(all, null, 2));
console.log(JSON.stringify(all, null, 2));
