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

/* Segmento — the guides: lines across the page, guide mode, snapping to guides.
 * Part of the App object (js/app.js): these methods were in js/app.js until the refactoring split it by domain
 * (docs/ANALISI_REFACTORING.md §10, phase C6). Loaded right after js/app.js. */
(function () {
  const App = window.App, M = window.Model, R = window.Render;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = (k, p) => I18n.t(k, p);
  Object.assign(App, {
    /* ----- guide lines (Linee guida): purple lines across the whole sheet, at any angle, always in front. They are
     * edited only in guide mode and attract the points and shapes being dragged. ----- */
    GUIDE_COLOR: '#8b3dff',
    // A guide is { axis: 'h'|'v', pos } (the form the rulers make) or { angle, x, y } (any point on it, angle in degrees).
    guideLine(g) {
      const c = this.canvas();
      let p, u;
      if (g.axis === 'h') { p = { x: c.width / 2, y: g.pos }; u = { x: 1, y: 0 }; }
      else if (g.axis === 'v') { p = { x: g.pos, y: c.height / 2 }; u = { x: 0, y: 1 }; }
      else { const a = (g.angle || 0) * Math.PI / 180; p = { x: g.x, y: g.y }; u = { x: Math.cos(a), y: Math.sin(a) }; }
      return { p, u };
    },
    guideAngle(g) { return g.axis === 'h' ? 0 : g.axis === 'v' ? 90 : +(g.angle || 0); },
    // The point of the guide nearest to the middle of the sheet: where its handles sit, and the pivot for rotating it.
    guideAnchor(g) {
      const c = this.canvas(), { p, u } = this.guideLine(g), t = (c.width / 2 - p.x) * u.x + (c.height / 2 - p.y) * u.y;
      return { x: p.x + u.x * t, y: p.y + u.y * t };
    },
    // Puts guide g through point p at the given angle; horizontal and vertical guides keep the ruler form.
    setGuide(g, p, angle) {
      angle = Math.round((((angle % 180) + 180) % 180) * 100) / 100; if (angle >= 180) angle = 0;
      for (const k of ['axis', 'pos', 'angle', 'x', 'y']) delete g[k];
      if (angle === 0) Object.assign(g, { axis: 'h', pos: p.y });
      else if (angle === 90) Object.assign(g, { axis: 'v', pos: p.x });
      else Object.assign(g, { angle, x: p.x, y: p.y });
      return g;
    },
    // The part of the guide inside the sheet ({ a, b }), or null when it misses the sheet.
    guideSegment(g) {
      const c = this.canvas(), { p, u } = this.guideLine(g); let t0 = -Infinity, t1 = Infinity;
      for (const [pc, uc, max] of [[p.x, u.x, c.width], [p.y, u.y, c.height]]) {
        if (Math.abs(uc) < 1e-12) { if (pc < 0 || pc > max) return null; continue; }
        let a = -pc / uc, b = (max - pc) / uc; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      }
      return t0 > t1 ? null : { a: { x: p.x + u.x * t0, y: p.y + u.y * t0 }, b: { x: p.x + u.x * t1, y: p.y + u.y * t1 } };
    },
    toggleGuideMode(on = !this.guideMode) {
      if (on) { if (this.pointEdit) this.togglePointEdit(false); if (this.tool !== 'select') this.setTool('select'); this.select([]); }
      this.guideMode = on; this.selGuide = null; this.activeGuides = null;
      document.body.classList.toggle('guide-mode', on);
      this.showGuideBar();
      this.renderOverlay();
      this.listeners.forEach(fn => fn({ selection: true }));
      return on;
    },
    selectGuide(i) { this.selGuide = i == null ? null : i; this.showGuideBar(); this.renderOverlay(); },
    removeGuide(i = this.selGuide) {
      const c = this.canvas(); if (i == null || !c.guides[i]) return false;
      this.checkpoint(); c.guides.splice(i, 1); this.selGuide = null; this.showGuideBar(); this.changed();
      return true;
    },
    // Moves the selected guide by (dx, dy), or turns it to an angle.
    nudgeGuide(dx, dy) {
      const g = this.canvas().guides[this.selGuide]; if (!g) return;
      this.checkpoint(); const a = this.guideAnchor(g); this.setGuide(g, { x: a.x + dx, y: a.y + dy }, this.guideAngle(g)); this.changed();
    },
    setGuideAngle(angle) {
      const g = this.canvas().guides[this.selGuide]; if (!g || !Number.isFinite(angle)) return;
      this.checkpoint(); this.setGuide(g, this.guideAnchor(g), angle); this.changed();
    },
    // The bar of guide mode (at the top, like the other tool bars): what to do, and the angle of the selected guide.
    showGuideBar() {
      let bar = $('#guide-bar');
      if (!this.guideMode) { if (bar) bar.hidden = true; return; }
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'guide-bar'; bar.className = 'grid-copy guide-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('data-i18n-aria-label', 'guides.bar');
        bar.innerHTML = `<b data-i18n="guides.bar"></b><span class="guide-hint" data-guide-hint></span>
          <label data-guide-sel data-i18n-title="guides.angleTitle"><span data-i18n="guides.angle"></span> <input type="number" step="1" data-guide-angle>°</label>
          <button type="button" class="push" data-guide-del data-guide-sel data-i18n="common.delete"></button>
          <button type="button" class="push primary" data-guide-done data-i18n="common.done"></button>`;
        I18n.apply(bar);
        (document.querySelector('.editor') || document.body).appendChild(bar);
        bar.addEventListener('change', (e) => { if (e.target.matches('[data-guide-angle]')) this.setGuideAngle(+e.target.value); });
        bar.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
        bar.addEventListener('click', (e) => {
          if (e.target.closest('[data-guide-del]')) this.removeGuide();
          if (e.target.closest('[data-guide-done]')) this.toggleGuideMode(false);
        });
      }
      bar.hidden = false;
      const g = this.canvas().guides[this.selGuide];
      bar.querySelector('[data-guide-hint]').textContent = tr(g ? 'guides.hintSelected' : 'guides.hint');
      bar.querySelectorAll('[data-guide-sel]').forEach(el => { el.hidden = !g; });
      const inp = bar.querySelector('[data-guide-angle]');
      if (g && document.activeElement !== inp) inp.value = +this.guideAngle(g).toFixed(2);
    },
    guideOverlay() {
      const c = this.canvas(), z = this.zoom; let s = '';
      c.guides.forEach((g, i) => {
        const seg = this.guideSegment(g); if (!seg) return;
        const on = this.guideMode && this.selGuide === i, hot = this.activeGuides && this.activeGuides.includes(i);
        const L = `x1="${seg.a.x}" y1="${seg.a.y}" x2="${seg.b.x}" y2="${seg.b.y}"`;
        s += `<line class="guide${on ? ' selected' : ''}${hot ? ' hot' : ''}" data-guide="${i}" ${L} stroke="${g.color || this.GUIDE_COLOR}" stroke-width="${(on || hot ? 2 : 1) / z}" pointer-events="none"/>`;
        if (this.guideMode) s += `<line class="guide-hit" data-guide="${i}" ${L} stroke="transparent" stroke-width="${9 / z}"/>`;
      });
      const g = this.guideMode && c.guides[this.selGuide];
      if (g) {
        const a = this.guideAnchor(g), { u } = this.guideLine(g), r = { x: a.x + u.x * 70 / z, y: a.y + u.y * 70 / z }, col = g.color || this.GUIDE_COLOR;
        s += `<circle class="guide-handle" data-guide-handle="move" data-guide="${this.selGuide}" cx="${a.x}" cy="${a.y}" r="${5 / z}" fill="${col}" stroke="#fff" stroke-width="${1.5 / z}"><title>${tr('guides.dragMove')}</title></circle>`;
        s += `<circle class="guide-handle" data-guide-handle="rotate" data-guide="${this.selGuide}" cx="${r.x}" cy="${r.y}" r="${5 / z}" fill="#fff" stroke="${col}" stroke-width="${2 / z}"><title>${tr('guides.dragRotate')}</title></circle>`;
      }
      return s;
    },
    // Guides within reach of page point p: the point moved onto the nearest guide, or onto the crossing of two.
    guideSnapPoint(p) {
      const lines = this.canvas().guides.map((g, i) => ({ i, ...this.guideLine(g) }));
      if (!lines.length) return null;
      const reach = 8 / this.zoom, dist = (L, q) => (q.y - L.p.y) * L.u.x - (q.x - L.p.x) * L.u.y;
      const near = lines.map(L => ({ L, d: dist(L, p) })).filter(c => Math.abs(c.d) < reach).sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
      if (!near.length) return null;
      const A = near[0].L, q = { x: p.x + A.u.y * near[0].d, y: p.y - A.u.x * near[0].d };
      for (const { L: B } of near.slice(1)) {
        const k = B.u.x * A.u.y - B.u.y * A.u.x; // u_A · n_B
        if (Math.abs(k) < 1e-6) continue;
        const t = -dist(B, q) / k, X = { x: q.x + A.u.x * t, y: q.y + A.u.y * t };
        if (Math.hypot(X.x - p.x, X.y - p.y) < reach * 1.5) { this.activeGuides = [A.i, B.i]; return X; }
      }
      this.activeGuides = [A.i];
      return q;
    },
    // Guides within reach of a box being moved (its corners, edge middles and centre): the shift that lays the box on
    // the nearest guide, and, sliding along it, on a second one.
    guideSnapBox(b) {
      const lines = this.canvas().guides.map((g, i) => ({ i, ...this.guideLine(g) }));
      if (!lines.length) return null;
      const reach = 8 / this.zoom, dist = (L, q) => (q.y - L.p.y) * L.u.x - (q.x - L.p.x) * L.u.y;
      const refs = [0, .5, 1].flatMap(fx => [0, .5, 1].map(fy => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })));
      let best = null;
      for (const L of lines) for (const r of refs) { const d = dist(L, r); if (Math.abs(d) < reach && (!best || Math.abs(d) < Math.abs(best.d))) best = { L, d }; }
      if (!best) return null;
      const A = best.L; let dx = A.u.y * best.d, dy = -A.u.x * best.d, sec = null;
      for (const L of lines) {
        const k = L.u.x * A.u.y - L.u.y * A.u.x; if (Math.abs(k) < 1e-6) continue;
        for (const r of refs) { const t = -dist(L, { x: r.x + dx, y: r.y + dy }) / k; if (Math.abs(t) < reach && (!sec || Math.abs(t) < Math.abs(sec.t))) sec = { L, t }; }
      }
      if (sec) { dx += A.u.x * sec.t; dy += A.u.y * sec.t; }
      this.activeGuides = sec ? [A.i, sec.L.i] : [A.i];
      return { dx, dy };
    },
    // Nearest horizontal ('h') or vertical ('v') guide within reach of coordinate v, or null.
    guideSnapAxis(v, axis) {
      const reach = 8 / this.zoom; let best = null;
      this.canvas().guides.forEach((g, i) => { if (g.axis === axis && Math.abs(g.pos - v) < reach && (!best || Math.abs(g.pos - v) < Math.abs(best.pos - v))) best = { pos: g.pos, i }; });
      if (best) this.activeGuides = [...(this.activeGuides || []), best.i];
      return best && best.pos;
    },
  });
})();
