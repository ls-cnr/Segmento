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

// Updates (docs/ANALISI_AGGIORNAMENTI.md). latest.json, on the project's site, says the newest version.
// The check is quiet: 3 s after start and at most once a day, errors ignored; a newer version shows a pill
// in the toolbar, never a window of its own. The pill opens a sheet with the release notes and, by edition:
//   app  — «Install and restart» when latest.json has a signed package for this platform
//          (tauri-plugin-updater, src-tauri/src/main.rs), else «Download» (the release page in the browser);
//   web  — «Open Segmento x.y» (its own folder on the site); only for a new minor or major version,
//          since the patches of x.y arrive with a reload;
//   file — the downloaded web edition: «Download».
(function () {
  const DEFAULT_URL = 'https://ls-cnr.github.io/Segmento/latest.json';
  const K = { last: 'segmento.update.lastCheck', skipped: 'segmento.update.skipped', auto: 'segmento.update.auto', later: 'segmento.update.later', found: 'segmento.update.found', local: 'segmento.update.local' };
  const DAY = 24 * 3600e3, START_DELAY = 3000, TIMEOUT = 5000;
  const kept = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } },
  };
  const tr = (k, p) => (window.I18n ? I18n.t(k, p) : k);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- versions (SemVer, pre-releases included: 2.1.0-beta.1 < 2.1.0) ---------- */
  function parse(v) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v ?? '').trim());
    return m ? { n: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split('.') : [] } : null;
  }
  function compare(a, b) {
    const x = parse(a), y = parse(b);
    if (!x || !y) return NaN;
    for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] < y.n[i] ? -1 : 1;
    if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : x.pre.length ? -1 : 1;
    for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
      const p = x.pre[i], q = y.pre[i];
      if (p === undefined) return -1;
      if (q === undefined) return 1;
      const np = /^\d+$/.test(p), nq = /^\d+$/.test(q);
      if (np && nq) { if (+p !== +q) return +p < +q ? -1 : 1; } else if (np !== nq) return np ? -1 : 1;
      else if (p !== q) return p < q ? -1 : 1;
    }
    return 0;
  }
  const minorOf = (v) => (parse(v)?.n || []).slice(0, 2).join('.');
  // 2.1.0 → "2.1"; a patch or a pre-release keeps its full version
  const short = (v) => { const p = parse(v); return p && !p.n[2] && !p.pre.length ? minorOf(v) : String(v); };
  const edition = () => (window.native ? 'app' : /^https?:$/.test(location.protocol) ? 'web' : 'file');
  const isLocal = () => edition() !== 'app' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  // The release notes are a little Markdown: headings, bullets, **bold**, *italic*, `code`.
  function notesHTML(md) {
    const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>');
    let out = '', list = false;
    for (const raw of String(md || '').split('\n')) {
      const line = raw.trimEnd(), item = /^\s*[-*]\s+(.*)$/.exec(line), head = /^#{1,6}\s+(.*)$/.exec(line);
      if (!item && list) { out += '</ul>'; list = false; }
      if (item) { if (!list) { out += '<ul>'; list = true; } out += `<li>${inline(item[1])}</li>`; } else if (head) out += `<h4>${inline(head[1])}</h4>`;
      else if (line.trim()) out += `<p>${inline(line)}</p>`;
    }
    return out + (list ? '</ul>' : '');
  }

  const U = window.Updater = {
    url: kept.get('segmento.update.url') || window.SEGMENTO_UPDATE_URL || DEFAULT_URL, // the others are for trying a release before publishing it
    compare, short, edition, notesHTML,
    get current() { return window.APP_VERSION || '0.0.0'; },
    get auto() { return kept.get(K.auto) !== '0'; },
    set auto(v) { kept.set(K.auto, v ? '1' : '0'); if (!v) { this.available = null; this.refresh(); } },
    state: 'idle', // idle · checking · none · found · error
    latest: null, // the last latest.json read
    available: null, // the latest.json of a version that deserves the pill
    target: null, // the app's updater target, e.g. "darwin-aarch64"
    lastCheck() { return +kept.get(K.last) || 0; },

    // whether this edition should offer that version
    worth(r) {
      if (!r || !(compare(r.version, this.current) > 0)) return false;
      if (r.version === kept.get(K.skipped)) return false;
      if (edition() === 'web' && minorOf(r.version) === minorOf(this.current)) return false;
      return true;
    },
    canInstall(r = this.available) { return edition() === 'app' && !!(this.target && r?.platforms?.[this.target]?.url); },

    async fetchLatest() {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT);
      try {
        const res = await fetch(this.url, { cache: 'no-store', signal: ctl.signal });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const r = await res.json();
        if (!r || !parse(r.version)) throw new Error('latest.json without a version');
        return r;
      } finally { clearTimeout(timer); }
    },
    // Reads latest.json. An error leaves the time of the last check alone, so the next start tries again.
    async check() {
      if (this._checking) return this._checking;
      this.state = 'checking'; this.refresh();
      this._checking = (async () => {
        try {
          const r = await this.fetchLatest();
          kept.set(K.last, String(Date.now()));
          kept.del(K.later); // «Later» lasts until the next check
          this.latest = r;
          this.available = this.worth(r) ? r : null;
          if (this.available) kept.set(K.found, JSON.stringify(r)); else kept.del(K.found);
          this.state = this.available ? 'found' : 'none';
        } catch (e) {
          this.state = 'error'; this.error = String(e?.message || e);
        }
        this._checking = null;
        this.refresh();
        // a trial build (scripts/stage-web.mjs) goes straight on to the installation
        if (window.SEGMENTO_UPDATE_AUTOINSTALL && this.canInstall()) { this.openSheet(); this.install(); }
        return this.state;
      })();
      return this._checking;
    },
    // Segmento ▸ Check for Updates…: always answers, since the user asked.
    async checkNow() {
      this.openSheet('status');
      const s = await this.check();
      if (s === 'found' && this.sheet()) this.openSheet();
    },
    autoCheck() {
      if (!this.auto || (isLocal() && kept.get(K.local) !== '1')) return; // the dev server and the tests stay offline
      if (Date.now() - this.lastCheck() < DAY) return;
      this.check();
    },
    start() {
      // a version found by an earlier check keeps its pill until the next one
      if (this.auto) { try { const f = JSON.parse(kept.get(K.found) || 'null'); if (this.worth(f)) this.available = f; } catch (e) { /* ignore */ } }
      if (edition() === 'app') window.native.updateTarget?.().then((t) => { this.target = t; }).catch(() => {});
      this.refresh();
      setTimeout(() => (window.SEGMENTO_UPDATE_AUTOINSTALL ? this.check() : this.autoCheck()), START_DELAY);
      setInterval(() => this.autoCheck(), 3600e3); // an app left open for days still checks once a day
    },

    /* ---------- pill ---------- */
    pillShown() { return !!this.available && kept.get(K.later) !== this.available.version; },
    refreshPill() {
      const b = document.getElementById('update-pill');
      if (!b) return;
      const on = this.pillShown();
      b.hidden = !on;
      if (on) {
        b.querySelector('span').textContent = tr('update.pill', { v: short(this.available.version) });
        b.title = tr('update.pill.t', { v: this.available.version });
      }
    },
    refresh() { this.refreshPill(); this.fillSettings(); this.refreshSheet(); },

    /* ---------- sheet ---------- */
    sheet: () => document.querySelector('.update-back'),
    openSheet(mode = 'update') {
      this.closeSheet();
      const back = document.createElement('div');
      back.className = 'modal-back modern-modal update-back';
      back.dataset.mode = mode;
      back.innerHTML = '<div class="modal update-sheet" role="dialog" aria-modal="true" aria-labelledby="update-title"></div>';
      document.body.appendChild(back);
      back.addEventListener('click', (e) => { const b = e.target.closest('[data-update]'); if (b && !b.disabled) this.act(b.dataset.update); });
      back.addEventListener('pointerdown', (e) => { if (e.target === back && !this.installing) this.closeSheet(); });
      back._onKey = (e) => { if (e.key === 'Escape' && !this.installing) { e.preventDefault(); e.stopPropagation(); this.closeSheet(); } else if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); };
      addEventListener('keydown', back._onKey, true);
      this.refreshSheet();
      back.querySelector('.push.primary')?.focus();
    },
    closeSheet() { const b = this.sheet(); if (!b) return; removeEventListener('keydown', b._onKey, true); b.remove(); },
    refreshSheet() {
      const back = this.sheet();
      if (!back || this.installing) return;
      const box = back.querySelector('.update-sheet');
      if (back.dataset.mode === 'status') {
        const msg = { checking: tr('update.checking'), none: tr('update.upToDate', { v: this.current }), error: tr('update.error'), found: tr('update.statusFound', { v: this.available?.version }) }[this.state] || '';
        box.innerHTML = `<div class="modal-title" id="update-title">${esc(tr('update.title'))}</div>
          <div class="modal-body"><p class="update-status${this.state === 'checking' ? ' busy' : ''}" data-update-status>${esc(msg)}</p></div>
          <div class="modal-btns"><button type="button" class="push primary" data-update="close">${esc(tr('common.ok'))}</button></div>`;
        return;
      }
      const r = this.available || this.latest;
      if (!r) { back.dataset.mode = 'status'; this.refreshSheet(); return; }
      const lang = window.I18n?.lang || 'en';
      const notes = r['notes_' + lang] || r.notes || '';
      const ed = edition();
      const main = this.canInstall(r) ? ['install', tr('update.install')] : ed === 'web' ? ['open', tr('update.openWeb', { v: minorOf(r.version) })] : ['download', tr('update.download')];
      box.innerHTML = `<div class="modal-title" id="update-title">${esc(tr('update.available', { v: r.version }))}</div>
        <div class="modal-body">
          <p class="update-versions">${esc(tr('update.installed', { v: this.current }))}</p>
          ${notes ? `<div class="update-notes" data-update-notes>${notesHTML(notes)}</div>` : ''}
          <div class="update-progress" hidden><div class="update-bar"><i></i></div><p class="hint" data-update-progress></p></div>
        </div>
        <div class="modal-btns">
          <button type="button" class="push" data-update="skip">${esc(tr('update.skip'))}</button>
          <span class="spacer"></span>
          <button type="button" class="push" data-update="later">${esc(tr('update.later'))}</button>
          <button type="button" class="push primary" data-update="${main[0]}">${esc(main[1])}</button>
        </div>`;
    },
    act(what) {
      const r = this.available || this.latest;
      if (what === 'close') this.closeSheet();
      else if (what === 'later') { if (r) kept.set(K.later, r.version); this.closeSheet(); this.refresh(); }
      else if (what === 'skip') { if (r) kept.set(K.skipped, r.version); kept.del(K.found); this.available = null; this.closeSheet(); this.refresh(); }
      else if (what === 'open') { window.open(r.web, '_blank', 'noopener'); this.closeSheet(); }
      else if (what === 'download') { if (edition() === 'app') window.native.openExternal(r.release); else window.open(r.release, '_blank', 'noopener'); this.closeSheet(); }
      else if (what === 'install') this.install();
      else if (what === 'cancel') window.native?.updateCancel?.();
      else if (what === 'restart') window.native?.updateRestart?.();
    },
    // Downloads the signed package, checks it and puts it in place of the app, then restarts through the
    // usual questions on unsaved documents; if the user cancels one, the new version starts next time.
    async install() {
      const back = this.sheet();
      if (!back || this.installing) return;
      this.installing = true;
      const box = back.querySelector('.update-sheet'), prog = box.querySelector('.update-progress'), bar = box.querySelector('.update-bar i'), text = box.querySelector('[data-update-progress]');
      const btns = box.querySelector('.modal-btns');
      prog.hidden = false;
      text.textContent = tr('update.downloading');
      btns.innerHTML = `<span class="spacer"></span><button type="button" class="push" data-update="cancel">${esc(tr('common.cancel'))}</button>`;
      const mb = (n) => (n / 1048576).toFixed(1);
      try {
        await window.native.updateInstall((p) => {
          if (p.total) { bar.style.width = Math.min(100, (100 * p.done) / p.total) + '%'; text.textContent = tr('update.progress', { done: mb(p.done), total: mb(p.total) }); }
          else { bar.parentNode.classList.add('busy'); text.textContent = tr('update.progressNoTotal', { done: mb(p.done) }); }
          if (p.phase === 'install') text.textContent = tr('update.installing');
        });
      } catch (e) {
        this.installing = false;
        const msg = String(e?.message || e);
        if (/cancel/i.test(msg)) { this.refreshSheet(); return; }
        prog.hidden = false; bar.parentNode.hidden = true;
        text.textContent = tr('update.installFailed', { error: msg });
        btns.innerHTML = `<span class="spacer"></span><button type="button" class="push" data-update="close">${esc(tr('common.close'))}</button><button type="button" class="push primary" data-update="download">${esc(tr('update.download'))}</button>`;
        return;
      }
      this.installing = false;
      kept.del(K.found);
      bar.style.width = '100%';
      text.textContent = tr('update.restarting');
      btns.innerHTML = `<span class="spacer"></span><button type="button" class="push" data-update="close">${esc(tr('update.restartLater'))}</button><button type="button" class="push primary" data-update="restart">${esc(tr('update.restartNow'))}</button>`;
      window.native.updateRestart();
    },

    /* ---------- Settings ▸ General ---------- */
    fillSettings(page) {
      page = page || document.getElementById('settings-page-general');
      if (!page) return;
      let box = page.querySelector('[data-update-settings]');
      if (!box) {
        box = document.createElement('div');
        box.dataset.updateSettings = '';
        box.innerHTML = `<div class="settings-row"><label class="check"><input type="checkbox" id="settings-updates"><span data-i18n="settings.updates"></span></label>
          <button type="button" class="push" id="settings-check-now" data-i18n="settings.checkNow"></button></div><p class="hint" id="settings-update-status"></p>`;
        page.appendChild(box);
        window.I18n?.apply(box);
        box.querySelector('#settings-updates').addEventListener('change', (e) => { this.auto = e.target.checked; });
        box.querySelector('#settings-check-now').addEventListener('click', async () => { const s = await this.check(); if (s === 'found') this.openSheet(); });
      }
      box.querySelector('#settings-updates').checked = this.auto;
      box.querySelector('#settings-check-now').disabled = this.state === 'checking';
      const when = this.lastCheck() ? new Date(this.lastCheck()).toLocaleString(window.I18n?.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
      const st = { checking: tr('update.checking'), none: tr('update.upToDate', { v: this.current }), error: tr('update.error'), found: tr('update.statusFound', { v: this.available?.version }) }[this.state]
        || (when ? tr('update.lastCheck', { v: this.current, when }) : tr('update.version', { v: this.current }));
      box.querySelector('#settings-update-status').textContent = st;
    },
  };

  window.I18n?.onChange(() => U.refresh());
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => U.start()); else U.start();
})();
