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

// Build and exercise an isolated native app. Never changes the user's document/preferences.
import { cpSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.env.FUNCTIONAL_OUTPUT || mkdtempSync(join(tmpdir(), 'omniclone-functional-')));
if (out === root || out.startsWith(root + '/')) throw new Error('FUNCTIONAL_OUTPUT must be outside the application project');
mkdirSync(out, { recursive: true });
for (const d of ['exports', 'failures', 'web-dist']) mkdirSync(join(out, d), { recursive: true });
for (const p of ['index.html', 'css', 'js', 'assets', 'LICENSE', 'NOTICE.md']) cpSync(join(root, p), join(out, 'web-dist', p), { recursive: true });
cpSync(join(root, 'src-tauri'), join(out, 'src-tauri'), { recursive: true, filter: p => !['target', 'gen'].includes(p.split('/').at(-1)) });
const edit = (p, fn) => writeFileSync(p, fn(readFileSync(p, 'utf8')));
edit(join(out, 'src-tauri/Cargo.toml'), s => s.replace('name = "segmento"', 'name = "segmento-functional"'));
const config = JSON.parse(readFileSync(join(out, 'src-tauri/tauri.conf.json')));
config.identifier = 'local.omniclone.functional.p1'; config.productName = 'Segmento Functional';
config.build = { frontendDist: '../web-dist' }; config.bundle.active = false;
writeFileSync(join(out, 'src-tauri/tauri.conf.json'), JSON.stringify(config, null, 2));
edit(join(out, 'src-tauri/src/main.rs'), s => s.replace('.visible(false)', '.visible(false)\n    .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)'));
edit(join(out, 'web-dist/js/ui.js'), s => s.replace('window.UI = {', 'window.FunctionalHooks = { applyAll, applyGeo, runCmd, setCanvas, MENUS, setSidebarTab, setInspectorTab, layerRowMenu, canvasRowMenu, moveLayer, moveCanvas, dropStencil, buildStencils, STENCILS, FILL_TYPES, STROKE_TYPES, PATTERNS, HEADS, TRAY, FONTS, loadSample, zoomToSelection, objectRowMenu, shapeMenu, lineMenu, canvasMenu, rulerMenu, paneMenu, toolbarMenu, onContextMenu, toggleInspector, toggleSidebar }; window.UI = {'));
edit(join(out, 'web-dist/js/app.js'), s => s.replace('App.startGuideDrag =', 'window.FunctionalAppHooks = {onPointerDown,onPointerMove,onPointerUp,resizeTo,smartSnap,shapeAtPoint}; App.startGuideDrag ='));
cpSync(join(root, 'scripts/tests/functional.js'), join(out, 'web-dist/js/functional.js'));
cpSync(join(root, 'scripts/tests/redesign.js'), join(out, 'web-dist/js/redesign-tests.js'));
edit(join(out, 'web-dist/index.html'), s => s.replace('<script src="js/selftest.js"></script>', `<script>window.__FUNCTIONAL_P1_ONLY__=${process.env.FUNCTIONAL_P1_ONLY === "1"};window.__FUNCTIONAL_TEST_OUTPUT__=${JSON.stringify(out)};</script><script src="js/redesign-tests.js"></script><script src="js/functional.js"></script>`));
console.log('Functional output:', out);

if (process.env.FUNCTIONAL_WEB_ONLY === '1') {
  edit(join(out,'web-dist/js/functional.js'), s => s
    .replace("if(!window.__OMNICLONE_TEST__ || window.__TAURI__.webviewWindow.getCurrentWebviewWindow().label!=='doc1')return;", "if(!window.__FUNCTIONAL_WEB_TEST__)return;")
    .replace(" const {invoke}=window.__TAURI__.core;", ` const invoke=async(name,args)=>{
      if(name==='write_file'){const response=await fetch('/__results',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:args.filePath.slice(out.length+1),content:args.content})});if(!response.ok)throw Error('Result write failed');return args.filePath;}
      if(name==='selftest_log'){document.querySelector('#test-progress').textContent=args.line;return;}
      if(name==='selftest_exit'){document.querySelector('#test-progress').textContent='COMPLETE';return;}
      throw Error('Native-only command '+name);
    };`)
    .replace("if(id==='UI-02')return;", "if(id.startsWith('DOC-')||['UI-02','USE-02','P1-F01'].includes(id))return;")
    .replaceAll('WebKit nativo isolato; eventi DOM e callback UI reali','Browser localhost; eventi DOM e callback UI reali'));
  edit(join(out,'web-dist/index.html'), s => s.replace('window.__FUNCTIONAL_P1_ONLY__=', 'window.__FUNCTIONAL_WEB_TEST__=true;window.__FUNCTIONAL_P1_ONLY__=').replace(/src="(js\/[^"?]+)"/g, (_,src)=>`src="${src}?functional=${Date.now()}"`).replace('</body>','<div id="test-progress" style="position:fixed;bottom:0;left:0;z-index:99999;background:white">START</div></body>'));
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    try {
      if(req.method==='POST' && req.url==='/__results'){
        let body='';for await(const chunk of req)body+=chunk;
        const {name,content}=JSON.parse(body),path=resolve(out,name),rel=relative(out,path);
        if(isAbsolute(name)||rel.startsWith('..'))throw Error('Invalid result path');
        mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);res.end('ok');return;
      }
      const url=new URL(req.url,'http://localhost'),path=resolve(out,'web-dist','.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(relative(join(out,'web-dist'),path).startsWith('..'))throw Error('Invalid asset path');
      res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css'}[extname(path)]||'application/octet-stream'));res.end(readFileSync(path));
    } catch {res.statusCode=404;res.end('Not found');}
  });
  const port=Number(process.env.FUNCTIONAL_PORT||8768);
  server.listen(port,'127.0.0.1',()=>console.log(`Open http://127.0.0.1:${server.address().port}/ to run the web matrix.`));
} else {
const target = join(root, 'src-tauri/target');
const build = spawnSync('cargo', ['build', '--offline', '--manifest-path', join(out, 'src-tauri/Cargo.toml'), '--target-dir', target], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status || 1);
const run = spawnSync(join(target, 'debug/segmento-functional'), [], { env: { ...process.env, OMNICLONE_TEST: '1' }, stdio: 'inherit', timeout: 240000 });
if (run.error) throw run.error;
const result = JSON.parse(readFileSync(join(out, 'native-complete.json')));
console.log(JSON.stringify(result, null, 2));
const cases = JSON.parse(readFileSync(join(out, 'native-results.json'))).results;
// Only the deliberately deferred P3 text-editor case may fail in the full matrix.
process.exit(!result.runtimeErrors.length && cases.filter(x => x.id.startsWith('P1-')).length >= 13 && cases.every(x => x.status === 'PASS' || (x.id === 'TXT-07' && x.variant === 'testo vuoto e uscita senza cambiamenti')) ? 0 : 1);

}
