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
  window.ProfileUI = ProfileUI;
})();
