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

// The profile editor of a Script complex object ("Modifica profilo…" in its inspector): a window over the whole app,
// like the script editor of the Computed shapes, with the YAML text on the left (CodeMirror, every problem marked at
// its line and column) and on the right the problems, clickable, and what the profile defines - layout, node types,
// relation types, rules, themes. "Apply" gives the text to the Script in one undo step (App.setScriptProfile); a
// locked Script is shown read only.
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  let cmPromise = null;
  const loadCM = () => cmPromise || (cmPromise = new Promise((res, rej) => {
    if (window.CM) return res(window.CM);
    const s = document.createElement('script'); s.src = new URL('js/vendor/codemirror/codemirror.js', document.baseURI).href;
    s.onload = () => window.CM ? res(window.CM) : rej(new Error('CodeMirror'));
    s.onerror = () => { cmPromise = null; rej(new Error('CodeMirror')); };
    document.head.append(s);
  }));

  const ProfileUI = {
    state: null,
    isOpen() { return !!this.state; },
    async open(gid) {
      if (this.state) this.close();
      const g = App.host(gid);
      if (!App.isScript(g)) return;
      const readOnly = !!g.locked;
      const S = this.state = { gid, source: g.layout.profile.source, original: g.layout.profile.source, readOnly, timer: 0, res: null, view: null };
      const back = h(`<div class="script-editor-back modern-modal profile-editor" role="presentation">
        <div class="script-editor" role="dialog" aria-modal="true" aria-labelledby="pe-title">
          <header class="se-head">
            <span class="ms" aria-hidden="true">schema</span>
            <div class="se-titles"><div class="se-title" id="pe-title"></div><div class="se-sub">${esc(tr(readOnly ? 'profile.editor.locked' : 'profile.editor.sub'))}</div></div>
            <span class="se-spacer"></span>
            <button type="button" class="push" data-pe-template${readOnly ? ' disabled' : ''}>${esc(tr('profile.editor.template'))}</button>
            <button type="button" class="push" data-pe-cancel>${esc(tr(readOnly ? 'common.close' : 'common.cancel'))}</button>
            ${readOnly ? '' : `<button type="button" class="push primary" data-pe-apply>${esc(tr('computed.editor.apply'))}</button>`}
          </header>
          <div class="se-main">
            <section class="se-code-col">
              <div class="se-code" aria-label="${esc(tr('profile.editor.code'))}"><p class="hint se-loading">${esc(tr('computed.editor.loading'))}</p></div>
              <div class="se-status" data-pe-status role="status"></div>
            </section>
            <aside class="se-side">
              <div class="se-block"><div class="se-block-title">${esc(tr('profile.editor.problems'))}</div><ul class="pe-problems" data-pe-problems></ul></div>
              <div class="se-block"><div class="se-block-title">${esc(tr('profile.editor.content'))}</div><div class="pe-content" data-pe-content></div></div>
              <div class="se-block"><p class="hint">${tr('profile.editor.helpText')}</p></div>
            </aside>
          </div>
        </div></div>`);
      document.body.append(back);
      back.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); this.cancel(); }
        else if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) { e.preventDefault(); this.apply(); }
        e.stopPropagation();
      });
      this.guard = (e) => { if (back.contains(e.target)) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); this.cancel(); } };
      addEventListener('keydown', this.guard, true);
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-pe-cancel]')) this.cancel();
        else if (e.target.closest('[data-pe-apply]')) this.apply();
        else if (e.target.closest('[data-pe-template]')) this.useTemplate();
        const at = e.target.closest('[data-pe-at]');
        if (at) this.jump(+at.dataset.line, +at.dataset.col);
      });
      this.check();
      let CM;
      try { CM = await loadCM(); } catch (err) {
        back.querySelector('.se-code').innerHTML = `<p class="uml-warning">${esc(tr('computed.editor.noEditor'))}</p>`;
        return;
      }
      if (this.state !== S) return;
      const host = back.querySelector('.se-code'); host.textContent = '';
      S.view = new CM.EditorView({
        parent: host,
        state: CM.EditorState.create({
          doc: S.source,
          extensions: [CM.basicSetup, CM.keymap.of([CM.indentWithTab]), CM.indentUnit.of('  '), CM.yaml(), CM.lintGutter(),
            CM.EditorState.readOnly.of(readOnly), CM.EditorView.editable.of(!readOnly),
            CM.EditorView.updateListener.of((u) => { if (u.docChanged) { S.source = u.state.doc.toString(); this.changed(); } }),
            CM.EditorView.theme({ '&': { height: '100%', fontSize: '13px' }, '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } })],
        }),
      });
      this.mark();
      S.view.focus();
    },
    changed() {
      const S = this.state; if (!S) return;
      clearTimeout(S.timer);
      S.timer = setTimeout(() => this.check(), 250);
    },
    // Reads the text being edited: status, problems, content, marks in the editor.
    async check() {
      const S = this.state, back = document.querySelector('.profile-editor'); if (!S || !back) return;
      const src = S.source;
      let res;
      try { res = await Profile.check(src); } catch (e) { back.querySelector('[data-pe-status]').textContent = e.message; return; }
      if (this.state !== S || S.source !== src) return;
      S.res = res;
      const P = res.profile;
      back.querySelector('#pe-title').textContent = tr('profile.editor.title', { name: P ? Profile.text(P.name) : (App.host(S.gid)?.layout.profile.id || tr('script.unnamed')) });
      const st = back.querySelector('[data-pe-status]');
      st.className = 'se-status ' + (res.ok ? 'ok' : 'error');
      st.textContent = res.ok ? (res.warnings.length ? tr('script.validWarnings', { n: res.warnings.length }) : tr('script.valid'))
        : tr(res.errors.length === 1 ? 'script.error1' : 'script.errors', { n: res.errors.length });
      const all = [...res.errors.map(e => ({ ...e, sev: 'bad' })), ...res.warnings.map(e => ({ ...e, sev: 'warn' }))];
      back.querySelector('[data-pe-problems]').innerHTML = all.length
        ? all.map(e => `<li class="${e.sev}"><button type="button" class="pe-at" data-pe-at data-line="${e.line}" data-col="${e.col}">${esc(tr('script.at', { line: e.line, col: e.col }))}</button> ${esc(e.message)}</li>`).join('')
        : `<li class="none">${esc(tr('profile.editor.noProblems'))}</li>`;
      back.querySelector('[data-pe-content]').innerHTML = P ? this.content(P) : `<p class="hint">${esc(tr('profile.editor.noContent'))}</p>`;
      this.mark();
    },
    // What a valid profile defines, in short.
    content(P) {
      const list = (items) => items.length ? `<ul>${items.join('')}</ul>` : `<p class="hint">—</p>`;
      const name = (n) => `<code>${esc(n)}</code>`;
      const nodes = Object.values(P.nodes).map(n => {
        const attrs = Object.entries(n.attributes).map(([k, a]) => `${esc(k)}: ${esc(a.type)}${a.required ? '*' : ''}`);
        const bits = [n.abstract ? tr('profile.editor.abstract') : '', n.extends ? tr('profile.editor.extends', { name: n.extends }) : '', n.ports.length ? tr('profile.editor.ports', { ports: n.ports.join(', ') }) : ''].filter(Boolean);
        return `<li>${name(n.name)}${n.label ? ` ${esc(Profile.text(n.label))}` : ''}${bits.length ? ` <span class="pe-dim">(${esc(bits.join(' · '))})</span>` : ''}${attrs.length ? `<div class="pe-attrs">${attrs.join(', ')}</div>` : ''}</li>`;
      });
      const edges = Object.values(P.edges).map(e => `<li>${name(e.name)} <span class="pe-dim">${esc(e.from.join(', '))} → ${esc(e.to.join(', '))}${e.role !== 'tree' ? ' · ' + esc(e.role) : ''}</span></li>`);
      return `<div class="pe-row"><span>${esc(tr('profile.editor.layout'))}</span> <strong>${esc(App.diagramLabel(P.extends === 'activity' ? 'activity' : P.extends))}</strong></div>` +
        `<div class="pe-sub">${esc(tr('profile.editor.nodes', { n: Object.keys(P.nodes).length }))}</div>${list(nodes)}` +
        `<div class="pe-sub">${esc(tr('profile.editor.edges', { n: Object.keys(P.edges).length }))}</div>${list(edges)}` +
        `<div class="pe-row">${esc(tr('profile.editor.rules', { n: P.rules.length }))} · ${esc(tr('profile.editor.themes', { names: Object.keys(P.themes).join(', ') || '—' }))}</div>`;
    },
    // Every problem marked in the editor, at its line and column.
    mark() {
      const S = this.state; if (!S?.view || !window.CM || !S.res) return;
      const doc = S.view.state.doc;
      const at = (e) => { const line = doc.line(Math.min(Math.max(1, e.line), doc.lines)); const from = Math.min(line.from + Math.max(0, e.col - 1), line.to); const word = /^[^\s:,{}\[\]]+/.exec(doc.sliceString(from, line.to)); return { from, to: word ? from + word[0].length : line.to }; };
      const diags = [...S.res.errors.map(e => ({ ...at(e), severity: 'error', message: e.message })), ...S.res.warnings.map(e => ({ ...at(e), severity: 'warning', message: e.message }))];
      S.view.dispatch(CM.setDiagnostics(S.view.state, diags));
    },
    jump(line, col) {
      const S = this.state; if (!S?.view) return;
      const doc = S.view.state.doc, l = doc.line(Math.min(Math.max(1, line), doc.lines)), pos = Math.min(l.from + Math.max(0, col - 1), l.to);
      S.view.dispatch({ selection: { anchor: pos }, effects: CM.EditorView.scrollIntoView(pos, { y: 'center' }) });
      S.view.focus();
    },
    // The starting profile, in place of the text (one undo step in the editor).
    useTemplate() {
      const S = this.state; if (!S || S.readOnly) return;
      const t = Profile.template();
      if (S.view) S.view.dispatch({ changes: { from: 0, to: S.view.state.doc.length, insert: t } });
      else { S.source = t; this.check(); }
    },
    dirty() { const S = this.state; return !!S && S.source !== S.original; },
    async apply() {
      const S = this.state; if (!S) return;
      if (S.readOnly) { this.close(); return; }
      const g = App.host(S.gid);
      if (g && this.dirty()) await App.setScriptProfile(g, S.source);
      this.close();
    },
    cancel() {
      if (this.dirty() && !confirm(tr('computed.editor.discard'))) return;
      this.close();
    },
    close() {
      const S = this.state; if (S) clearTimeout(S.timer);
      S?.view?.destroy();
      this.state = null;
      if (this.guard) { removeEventListener('keydown', this.guard, true); this.guard = null; }
      document.querySelector('.profile-editor')?.remove();
      window.ModernUI?.refresh?.();
    },
  };
  // The inspector section of a node or a relation of a Script: its type (a menu of the types the profile allows here)
  // and its attributes, as fields from the profile's schema (lists as tables). Kept as it is while one of its fields
  // has the focus, so that typing is never interrupted.
  ProfileUI.inspect = function (pane, o) {
    const box = pane.querySelector('[data-ptype]'); if (!box) return;
    const h = App.scriptOf(o), res = h && App.scriptProfile(h), P = res && res.ok ? res.profile : null;
    const key = JSON.stringify([o.id, I18n.lang, h && h.layout.profile.source.length, !!res, o.ptype, o.pattrs, o.from, o.to, App.isLocked(o), App.partProblems(o).map(p => p.message), o.pown]);
    if (box.dataset.key === key) return;
    if (box.contains(document.activeElement) && document.activeElement.matches('input, select, textarea') && box.dataset.id === o.id) return;
    box.dataset.key = key; box.dataset.id = o.id;
    box.textContent = '';
    if (!P) { box.append(h_(`<p class="hint">${esc(tr(res ? 'ptype.profileErrors' : 'script.reading'))}</p>`)); return; }
    const line = App.isRel(o), hub = App.isHub(o), table = line ? P.edges : P.nodes;
    let names;
    if (line) {
      const [a, b] = App.relEnds(o);
      names = a && b && P.nodes[a.ptype] && P.nodes[b.ptype] ? Profile.edgesFor(P, a.ptype, b.ptype) : Object.keys(P.edges);
      names = names.filter(n => !!P.edges[n].multipart === hub); // a multipart centre takes a multipart relation, a line the others
    } else names = P.concrete.slice();
    if (o.ptype && !names.includes(o.ptype)) names.push(o.ptype);
    const label = (n) => table[n] ? (line ? n : Profile.typeLabel(table[n])) : n;
    const row = h_(`<div class="irow"><span class="ilabel">${esc(tr('ptype.type'))}</span><span class="ictl"><select class="popup" data-ptype-select${App.isLocked(o) ? ' disabled' : ''}>` +
      `<option value="">${esc(tr('ptype.untyped'))}</option>` + names.map(n => `<option value="${esc(n)}"${n === o.ptype ? ' selected' : ''}>${esc(label(n))}${table[n] ? '' : ' ?'}</option>`).join('') + `</select></span></div>`);
    row.querySelector('select').addEventListener('change', (e) => App.setPType(o, e.target.value));
    box.append(row);
    if (line && !names.length) box.append(h_(`<p class="hint">${esc(tr('ptype.noEdgeHere'))}</p>`));
    const T = o.ptype && table[o.ptype];
    if (o.ptype && !T) { box.append(h_(`<p class="uml-warning">${esc(tr('ptype.unknown', { name: o.ptype }))}</p>`)); return; }
    if (!T) { const probs = App.partProblems(o); if (probs.length) { const ul = h_('<ul class="sp-problems"></ul>'); ul.innerHTML = probs.map(p => `<li class="${p.severity}">${esc(p.message)}</li>`).join(''); box.append(ul); } return; }
    const attrs = Object.entries(T.attributes);
    if (!attrs.length) { box.append(h_(`<p class="hint">${esc(tr('ptype.noAttributes'))}</p>`)); }
    const simple = attrs.filter(([, a]) => a.type !== 'list').map(([name, a]) => ({ name, type: a.type === 'date' ? 'text' : a.type, label: a.label || name, min: a.min, max: a.max, values: a.values, default: a.default }));
    if (simple.length) {
      const get = (d) => { const v = (o.pattrs || {})[d.name]; return v !== undefined ? v : d.type === 'enum' ? undefined : ''; };
      const form = Fields.form({}, { props: simple, error: null }, get, (d, v, live) => App.setPAttr(o, d.name, v, live));
      if (App.isLocked(o)) form.querySelectorAll('input, select').forEach(x => { x.disabled = true; });
      box.append(form);
    }
    for (const [name, a] of attrs.filter(([, a]) => a.type === 'list')) {
      const cols = Object.entries(a.of || {}).map(([f, fa]) => ({ name: f, type: fa.type === 'number' || fa.type === 'integer' ? 'number' : 'text' }));
      const rows = ((o.pattrs || {})[name] || []).map(r => cols.map(c => r[c.name] ?? null));
      box.append(h_(`<div class="computed-sub">${esc(Profile.text(a.label) || name)}</div>`));
      box.append(Fields.table({}, cols, rows, cols.length, (nc, nr) => App.setPAttr(o, name, nr.map(r => Object.fromEntries(nc.map((c, i) => [c.name, r[i]]))), false)));
    }
    const tpl = line ? T.label : T.text;
    if (o.pown && o.pown.length) { // style the user changed by hand: back to the theme
      const b = h_(`<button class="push" type="button" data-ptype-restyle title="${esc(tr('script.restyleTitle'))}">${esc(tr('script.restyle'))}</button>`);
      b.disabled = App.isLocked(o); b.onclick = () => App.scriptRestyle(h, [o.id]);
      box.append(h_(`<p class="hint">${esc(tr('ptype.ownStyle', { keys: o.pown.join(', ') }))}</p>`), b);
    }
    const probs = App.partProblems(o);
    if (probs.length) { const ul = h_('<ul class="sp-problems"></ul>'); ul.innerHTML = probs.map(p => `<li class="${p.severity}">${esc(p.message)}</li>`).join(''); box.append(ul); }
    if (tpl) box.append(h_(`<p class="hint">${esc(tr(Profile.soleAttribute(tpl) && !line ? 'ptype.textFromSole' : 'ptype.textFrom', { tpl: Profile.text(tpl), name: Profile.soleAttribute(tpl) || '' }))}</p>`));
  };
  const h_ = h;
  const $q = (sel, r = document) => r.querySelector(sel);
  // The problems of a Script (or of one of its parts) as a list: a click selects the objects a problem is about,
  // inside the Script ("Modifica parti").
  ProfileUI.problemList = (ul, list, h, head) => {
    if (!ul) return;
    const A = window.App, P = A.scriptP(h), e = list.filter(p => p.severity === 'error').length, w = list.length - e;
    if (head) head.textContent = P ? tr('script.problems') + (list.length ? ' · ' + tr('script.problemCount', { e, w }) : '') : '';
    if (!P) { ul.innerHTML = ''; return; }
    const key = JSON.stringify(list); if (ul.dataset.key === key) return; ul.dataset.key = key;
    ul.innerHTML = list.length ? list.slice(0, 30).map((p, i) => `<li class="${p.severity}"><button type="button" data-problem="${i}">${esc(p.message)}${p.ids.length ? '' : ` <span class="pe-dim">(${esc(tr('script.diagramWide'))})</span>`}</button></li>`).join('') + (list.length > 30 ? `<li class="more">${esc(tr('script.more', { n: list.length - 30 }))}</li>` : '') : `<li class="none">${esc(tr('script.noProblems'))}</li>`;
    ul.onclick = (ev) => { const b = ev.target.closest('[data-problem]'); if (!b) return; const p = list[+b.dataset.problem]; if (!p || !p.ids.length) return; if (A.focusGroup !== h.id) A.enterFocus(h.id); A.select(p.ids.filter(id => A.find(id))); refresh(); };
  };
  // The profile of a Script complex object in its inspector (section «diagram», js/inspector-sections.js): name, id
  // and version, and whether it is valid, with the first mistakes at their line and column. A profile not read yet is
  // read in the background, then shown.
  ProfileUI.profilePane = (dp, h) => {
    const box = $q('[data-script-profile]', dp); if (!box) return;
    const A = window.App, on = A.isScript(h); box.hidden = !on; if (!on) return;
    const src = h.layout.profile.source, res = A.scriptProfile(h), sp = (k) => $q(`[data-sp="${k}"]`, box);
    if (!res) { sp('state').textContent = tr('script.reading'); sp('errors').innerHTML = ''; if (box._reading !== src) { box._reading = src; Profile.check(src).then(() => { if (box._reading === src) refresh(); }, () => {}); } return; }
    const P = res.profile, L = h.layout.profile;
    sp('name').textContent = P ? Profile.text(P.name) : (L.id || tr('script.unnamed'));
    sp('id').textContent = L.id ? `${L.id} · v${L.version || 1}` : '';
    const st = sp('state'); st.className = 'sp-state ' + (res.ok ? (res.warnings.length ? 'warn' : 'ok') : 'bad');
    st.textContent = res.ok ? (res.warnings.length ? tr('script.validWarnings', { n: res.warnings.length }) : tr('script.valid')) : tr(res.errors.length === 1 ? 'script.error1' : 'script.errors', { n: res.errors.length });
    ProfileUI.problemList(sp('problems'), A.scriptProblems(h), h, sp('problems-head'));
    // the theme: a menu when the profile has more than one; «Stile del tema» when parts have hand-made styles
    const names = P ? Object.keys(P.themes || {}) : [], row = sp('theme-row'), sel = sp('theme'); row.hidden = names.length < 2;
    if (names.length > 1) { const key = names.join('|') + '/' + A.scriptTheme(h, P); if (sel.dataset.key !== key) { sel.dataset.key = key; sel.innerHTML = names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''); sel.value = A.scriptTheme(h, P); sel.onchange = () => A.setScriptTheme(h, sel.value); } sel.disabled = !!h.locked; }
    const rs = $q('[data-modern-action="script-restyle"]', box); rs.hidden = !h.objects.some(o => o.pown && o.pown.length); rs.disabled = !!h.locked;
    // the library (phase 6): a newer version of this profile, another profile (save, export, import: command bar)
    if (window.ProfileLib) {
      const nw = ProfileLib.newer(h), up = sp('update'); up.hidden = !nw; if (nw) sp('update-text').textContent = tr('plib.newer', { v: nw.version, cur: L.version || 1 });
      const lib = ProfileLib.list().filter(e => e.id), ls = sp('lib'), cur = lib.some(e => e.id === L.id) ? L.id : '', key = lib.map(e => e.id + ':' + e.version + ':' + e.name).join('|') + '/' + cur + '/' + I18n.lang;
      if (ls.dataset.key !== key) {
        ls.dataset.key = key; ls.innerHTML = (cur ? '' : `<option value="">${esc(L.id || tr('script.unnamed'))}</option>`) + lib.map(e => `<option value="${esc(e.id)}">${esc(e.name || e.id)}${e.builtin ? '' : ' ★'}</option>`).join(''); ls.value = cur;
        ls.onchange = () => { const e = ProfileLib.find(ls.value); if (!e || e.id === h.layout.profile.id && e.source === h.layout.profile.source) return; if (!confirm(tr('plib.replaceConfirm', { name: e.name || e.id }))) { ls.value = cur; return; } A.setScriptProfile(h, e.source).then(() => refresh()); };
      }
      ls.disabled = !!h.locked;
    }
    const list = [...res.errors, ...res.warnings].slice(0, 6);
    sp('errors').innerHTML = list.map(e => `<li class="${res.errors.includes(e) ? 'bad' : 'warn'}"><span class="sp-at">${esc(tr('script.at', { line: e.line, col: e.col }))}</span> ${esc(e.message)}</li>`).join('') + (res.errors.length + res.warnings.length > list.length ? `<li class="more">${esc(tr('script.more', { n: res.errors.length + res.warnings.length - list.length }))}</li>` : '');
  };
  // The type and the attributes of a part of a Script, in the inspector (phase C4).
  Inspector.section('ptype', {
    body: () => '<div data-ptype></div>',
    update(pp, ctx) { const o = ctx.o; if (o && window.App.scriptOf(o)) ProfileUI.inspect(pp, o); },
  });
  window.ProfileUI = ProfileUI;

  /* ----- phase 6: the library of profiles -----
     The profiles included (the service architecture and docs/profili/*.yaml, through js/profile-builtin.js) and the
     user's own, kept per user in this browser or app (localStorage) and moved around as .ocprofile files (the YAML text,
     UTF-8). A profile of the user with the id of an included one takes its place in the list. */
  const KEY = 'segmento.profiles';
  const ProfileLib = {
    user() {
      try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.filter(s => typeof s === 'string') : []; } catch (e) { return []; }
    },
    write(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage unavailable: this session only */ } this.changed(); },
    entry(source, builtin) { const hd = Profile.header(source); return { id: hd.id, version: hd.version, name: hd.name, source, builtin }; },
    list() {
      const user = this.user().map(s => this.entry(s, false)), ids = new Set(user.map(e => e.id));
      const inc = [Profile.template(), ...(window.PROFILE_BUILTIN || []).map(b => b.source)].map(s => this.entry(s, true)).filter(e => !ids.has(e.id));
      return [...inc, ...user];
    },
    find(id) { return id ? this.list().find(e => e.id === id) || null : null; },
    // A newer version of the profile of this Script, if the library has one.
    newer(h) {
      const L = h && h.layout && h.layout.profile, e = L && this.find(L.id);
      return e && e.version > (+L.version || 1) && e.source !== L.source ? e : null;
    },
    // Saves a valid profile with an id (it replaces the user's profile with that id): { ok, message }.
    async save(source) {
      const res = await Profile.check(source);
      if (!res.ok) return { ok: false, message: tr('plib.invalid', { n: res.errors.length }) };
      const id = res.profile.id;
      if (!id) return { ok: false, message: tr('plib.noId') };
      const list = this.user().filter(s => Profile.header(s).id !== id); list.push(source); this.write(list);
      return { ok: true, message: tr('plib.saved', { name: Profile.text(res.profile.name) || id }) };
    },
    remove(id) { this.write(this.user().filter(s => Profile.header(s).id !== id)); },
    fileName(source) { const hd = Profile.header(source); return `${String(hd.id || hd.name || 'profile').replace(/[\\/:*?"<>|]+/g, '-')}.ocprofile`; },
    async exportFile(source) {
      const name = this.fileName(source);
      if (window.native?.exportFile) return !!(await native.exportFile({ name, data: source, filterName: tr('plib.fileType'), ext: 'ocprofile' }));
      App.download(name, source, 'text/yaml'); return true;
    },
    // Reads an .ocprofile file: { ok, source, res, message }.
    async readFile(file) {
      let source;
      try { source = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(await file.arrayBuffer())); } catch (e) { return { ok: false, message: tr('plib.notText', { name: file.name }) }; }
      source = source.replace(/^\uFEFF/, '');
      const res = await Profile.check(source);
      return res.ok ? { ok: true, source, res } : { ok: false, source, res, message: tr('plib.badFile', { name: file.name, n: res.errors.length, first: res.errors[0] ? tr('script.at', { line: res.errors[0].line, col: res.errors[0].col }) + ' ' + res.errors[0].message : '' }) };
    },
    pick() {
      return new Promise((resolve) => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.hidden = true; inp.dataset.profileFile = ''; // no accept: Safari greys out unknown extensions
        inp.onchange = () => { resolve(inp.files && inp.files[0] || null); inp.remove(); };
        inp.addEventListener('cancel', () => { resolve(null); inp.remove(); });
        document.body.append(inp); inp.click();
      });
    },
    changed() { document.querySelector('#stencil-browser')?._render?.(); window.ModernUI?.refresh?.(); },
  };
  window.ProfileLib = ProfileLib;

  // The Script's commands (js/commands.js): they act on the selected complex object.
  const script = () => { const h = App.selectedDiagram(); return App.isScript(h) ? h : null; };
  const refresh = () => window.ModernUI?.refresh?.();
  const scriptCommand = (id, label, run) => Commands.define(id, { label, group: 'domain', applies: () => !!script(), run: () => run(script()) });
  scriptCommand('script.editProfile', 'script.editProfile', (h) => window.ProfileUI?.open(h.id));
  Commands.define('script.updateProfile', { enabled: () => !!script() && !!ProfileLib.newer(script()) && !script().locked });
  scriptCommand('script.updateProfile', 'plib.update', (h) => { const e = ProfileLib.newer(h); if (e && !h.locked) App.setScriptProfile(h, e.source).then(() => { refresh(); App.toast(tr('plib.updated', { name: e.name || e.id, v: e.version })); }); });
  scriptCommand('script.saveToLibrary', 'plib.save', (h) => ProfileLib.save(h.layout.profile.source).then(r => App.toast(r.message)));
  scriptCommand('script.exportProfile', 'plib.export', (h) => ProfileLib.exportFile(h.layout.profile.source));
  // the conditions the inspector's buttons had (phase U3: the buttons are only in the command bar)
  Commands.define('script.saveToLibrary', { enabled: () => { const h = script(), r = h && App.scriptProfile(h); return !!(r && r.ok && r.profile && r.profile.id); } });
  Commands.define('script.importProfile', { enabled: () => !!script() && !script().locked });
  scriptCommand('script.importProfile', 'plib.import', (h) => { if (h.locked) return; ProfileLib.pick().then(async f => { if (!f) return; const r = await ProfileLib.readFile(f); if (!r.ok) { App.toast(r.message); return; } await App.setScriptProfile(h, r.source); const s = await ProfileLib.save(r.source); refresh(); App.toast(s.message); }); });
  scriptCommand('script.restyle', 'script.restyle', (h) => App.scriptRestyle(h));
})();
