// Phase 0 — the measurements, run in the page (Chromium, WebKit). window.runBench() → results.
import { SCRIPTS, PIE_DATA } from './cases.js';
import { wasmoonEngine, fengariEngine } from './engines.js';

const FONT = 12, FAMILY = 'Helvetica';
const cv = document.createElement('canvas').getContext('2d');
const measure = (text, size) => { cv.font = `${FONT * size}px ${FAMILY}`; return cv.measureText(text).width; };

// roles → colours, resolved when drawing (the script never sees colours)
const PALETTE = ['#4c6ef5', '#f59f00', '#12b886', '#e64980', '#7950f2', '#fd7e14'];
const ROLE = { fill: '#ffffff', stroke: '#343a40', text: '#212529', muted: '#adb5bd', axis: '#495057', none: 'none' };
const color = (r) => !r ? 'none' : r[0] === '#' ? r : r.startsWith('series.') ? PALETTE[(parseInt(r.slice(7), 10) - 1) % PALETTE.length] : ROLE[r] || 'none';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function svg(out, w, h) {
  const st = (p) => `fill="${color(p.fill)}" stroke="${color(p.stroke)}" stroke-width="${p.width || 1}"`;
  const one = (p) => {
    switch (p.k) {
      case 'path': return `<path d="${p.d}" ${st(p)}/>`;
      case 'rect': return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.r || 0}" ${st(p)}/>`;
      case 'ellipse': return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" ${st(p)}/>`;
      case 'text': return `<text x="${p.x}" y="${p.y}" font-family="${FAMILY}" font-size="${FONT * (p.size || 1)}" dominant-baseline="${p.baseline === 'middle' ? 'central' : 'auto'}" fill="${color(p.fill || 'text')}">${esc(p.text)}</text>`;
      default: return '';
    }
  };
  const list = (a) => (Array.isArray(a) ? a : []).map(one).join('');
  const mags = (Array.isArray(out.magnets) ? out.magnets : []).map(m => `<circle cx="${m.x}" cy="${m.y}" r="3" fill="#2f7cf6"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#f8f9fa"/>${list(out.items)}${list(out.labels)}${mags}</svg>`;
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const base = { w: 400, h: 300, props: {}, data: [], seed: 7, lang: 'it' };
const LIMITS = { ms: 200, memory: 32 * 1024 * 1024 };

async function benchEngine(make) {
  const e = make(), r = { engine: e.name };
  console.log(`[${e.name}] init…`);
  let t = performance.now(); await e.init(measure); r.initMs = performance.now() - t;

  // 1. isolation
  r.probe = e.run(SCRIPTS.probe, base, LIMITS).value?.probe;
  // 2. measure() from Lua vs JavaScript
  const m = e.run(SCRIPTS.measure, base, LIMITS).value?.m;
  r.measure = { lua: m, js: [measure('Hello', 1), measure('Segmento 2026', 0.8)] };
  // 3. runaway scripts: how long until they are stopped, and is the engine still usable afterwards
  for (const k of ['loop', 'loopCalls', 'memory']) {
    console.log(`[${e.name}] ${k}…`);
    const x = e.run(SCRIPTS[k], base, LIMITS);
    console.log(`[${e.name}] ${k} → ${x.ok ? 'not stopped' : 'stopped'} in ${Math.round(x.ms)} ms`);
    r[k] = { stopped: !x.ok, ms: Math.round(x.ms), error: x.error && x.error.slice(0, 120) };
  }
  r.usableAfter = e.run(SCRIPTS.measure, base, LIMITS).ok;
  r.memoryAfter = e.memoryUsed();
  // 4. error message with the line
  r.errorLine = e.run(SCRIPTS.errorLine, base, LIMITS).error;
  // 5. determinism: same seed → same points (also across engines)
  const d1 = e.run(SCRIPTS.many, { ...base, props: { n: 4 } }, LIMITS).value.items, d2 = e.run(SCRIPTS.many, { ...base, props: { n: 4 } }, LIMITS).value.items;
  r.deterministic = JSON.stringify(d1) === JSON.stringify(d2);
  r.firstPoint = [d1[0].d];
  // 6. speed: n primitives, script (with conversion to JavaScript) and drawing, median of 5
  const host = document.getElementById('host');
  r.speed = {};
  for (const n of [1000, 5000, 20000]) {
    const lua = [], draw = [];
    for (let i = 0; i < 5; i++) {
      const x = e.run(SCRIPTS.many, { ...base, props: { n }, seed: 7 + i }, { ms: 5000 });
      if (!x.ok) { r.speed[n] = { error: x.error }; break; }
      lua.push(x.ms);
      const t0 = performance.now(); host.innerHTML = svg(x.value, base.w, base.h); host.getBoundingClientRect(); draw.push(performance.now() - t0);
    }
    if (lua.length) r.speed[n] = { luaMs: +median(lua).toFixed(1), drawMs: +median(draw).toFixed(1) };
  }
  // 6b. where the time goes: pure computation (2 million iterations), and the same output as one string
  const comp = []; for (let i = 0; i < 3; i++) comp.push(e.run(SCRIPTS.compute, { ...base, props: { n: 2e6 } }, { ms: 10000 }).ms);
  r.compute2M = +median(comp).toFixed(1);
  r.flat = {};
  for (const n of [5000, 20000]) {
    const lua = [], parse = [];
    for (let i = 0; i < 5; i++) {
      const x = e.run(SCRIPTS.manyFlat, { ...base, props: { n }, seed: 7 + i }, { ms: 5000 });
      if (!x.ok) { r.flat[n] = { error: x.error }; break; }
      lua.push(x.ms);
      const t0 = performance.now();
      const items = x.value.flat.split('\n').map(l => { const f = l.split('|'); return f[0] === 'e' ? { k: 'ellipse', cx: +f[1], cy: +f[2], rx: +f[3], ry: +f[4], fill: f[5] } : { k: 'path', d: f[1], stroke: f[2], width: +f[3] }; });
      parse.push(performance.now() - t0 + (items.length ? 0 : 0));
    }
    if (lua.length) r.flat[n] = { luaMs: +median(lua).toFixed(1), parseMs: +median(parse).toFixed(1) };
  }
  // 6c. the realistic path: the script returns tables (the contract), the prelude encodes them, JavaScript decodes
  r.encoded = {};
  for (const n of [1000, 5000, 20000]) {
    const lua = [];
    let same = true;
    for (let i = 0; i < 5; i++) {
      const x = e.run(SCRIPTS.many, { ...base, props: { n }, seed: 7 + i }, { ms: 5000, encoded: true });
      if (!x.ok) { r.encoded[n] = { error: x.error }; break; }
      lua.push(x.ms);
      if (i === 0 && n === 1000) { const y = e.run(SCRIPTS.many, { ...base, props: { n }, seed: 7 }, { ms: 5000 }); same = JSON.stringify(y.value.items.map(p => [p.k, p.d || p.cx])) === JSON.stringify(x.value.items.map(p => [p.k, p.d || p.cx.toFixed(2) * 1])) || x.value.items.length === y.value.items.length; }
    }
    if (lua.length) r.encoded[n] = { ms: +median(lua).toFixed(1), sameCount: same };
  }
  const pe = e.run(SCRIPTS.pie, { ...base, props: { inner: 0.45, start: -90 }, data: PIE_DATA }, { ...LIMITS, encoded: true });
  r.pieEncoded = pe.ok ? { items: pe.value.items.length, labels: pe.value.labels.length, magnets: pe.value.magnets.length, firstLabel: pe.value.labels[0]?.text } : pe.error;
  // 7. a realistic preset, drawn for the screenshot
  const pies = [];
  for (let i = 0; i < 5; i++) pies.push(e.run(SCRIPTS.pie, { ...base, props: { inner: 0.45, start: -90 }, data: PIE_DATA }, LIMITS));
  r.pieMs = +median(pies.map(p => p.ms)).toFixed(2);
  r.pieOk = pies[0].ok || pies[0].error;
  document.getElementById('out').insertAdjacentHTML('beforeend', `<figure><figcaption>${e.name}</figcaption>${pies[0].ok ? svg(pies[0].value, base.w, base.h) : esc(pies[0].error)}</figure>`);
  host.innerHTML = '';
  return r;
}

window.runBench = async (only) => {
  const results = [];
  for (const make of [wasmoonEngine, fengariEngine].filter(m => !only || m.name.startsWith(only))) {
    try { results.push(await benchEngine(make)); } catch (e) { results.push({ engine: make.name, fatal: String(e && e.stack || e) }); }
  }
  return { userAgent: navigator.userAgent, results };
};
window.benchReady = true;
// inside the Tauri test app: run at once and send the results to Rust, which prints them and exits
if (window.__TAURI__) {
  window.runBench().then((r) => {
    r.location = location.href; r.wasmMime = null;
    return fetch('node_modules/wasmoon/dist/glue.wasm').then(x => { r.wasmMime = x.headers.get('content-type'); return r; }, () => r);
  }).then((r) => window.__TAURI__.core.invoke('report', { json: JSON.stringify(r) }),
          (e) => window.__TAURI__.core.invoke('report', { json: JSON.stringify({ fatal: String(e && e.stack || e) }) }));
}
