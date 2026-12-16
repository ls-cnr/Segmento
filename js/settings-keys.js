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

/* Segmento — Settings ▸ Keyboard: the keys of the four intentions of a drag (Constrain, Variant, Ignore, Special)
 * and the shortcuts of the tools and of the commands, each one changed by pressing the new keys (js/keymap.js). */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const INTENTS = ['constrain', 'alternate', 'free', 'special'];
  const MODKEYS = new Set(['Shift', 'Alt', 'Meta', 'Control', 'CapsLock', 'Fn']);

  // the shortcuts: tools (a single key) and the commands of the menus (with their modifiers)
  function items() {
    const tools = (window.TOOLS_LIST || []).filter(t => t.key).map(t => ({ id: 'tool:' + t.id, name: I18n.has('tool.' + t.id) ? tr('tool.' + t.id) : t.name, def: t.key, tool: true }));
    tools.push({ id: 'tool:guides', name: tr('keys.tool.guides'), def: 'g', tool: true });
    tools.forEach(t => Keymap.register(t.id, t.def));
    const U = window.UI, menus = (U?.ALL_SHORTCUTS || []).map(it => ({ id: 'menu:' + it.label, name: U.parts.menuLabel(it), def: (!window.native && it.scWeb) || it.sc }));
    return { tools, menus };
  }
  const label = (c) => !c ? tr('keys.none') : window.UI ? UI.scLabel(c) : c;

  const SettingsKeys = window.SettingsKeys = {
    fill(page, back) {
      if (!page || !window.Keymap) return;
      const draw = (note = '') => {
        const { tools, menus } = items(), m = Keymap.mods(), q = (page.querySelector('[data-keys-search]')?.value || '').trim().toLowerCase();
        const row = (x) => `<tr data-key-row="${esc(x.id)}"${q && !x.name.toLowerCase().includes(q) ? ' hidden' : ''}><td>${esc(x.name)}</td>` +
          `<td><button type="button" class="push key-combo" data-key-id="${esc(x.id)}"${x.tool ? ' data-key-tool' : ''}>${esc(label(Keymap.combo(x.id, x.def)))}</button>` +
          `${Keymap.custom(x.id) ? ` <button type="button" class="push key-reset" data-key-reset="${esc(x.id)}" title="${esc(tr('keys.reset'))}">↺</button>` : ''}</td></tr>`;
        page.innerHTML =
          `<h4 data-i18n="keys.modsTitle">${esc(tr('keys.modsTitle'))}</h4><p class="hint">${esc(tr('keys.modsHint'))}</p>` +
          INTENTS.map(k => `<div class="settings-row"><label for="keys-mod-${k}">${esc(tr('keys.intent.' + k))}</label><select class="popup" id="keys-mod-${k}" data-key-mod="${k}">` +
            Keymap.MOD_CHOICES.map(v => `<option value="${v}"${m[k] === v ? ' selected' : ''}>${esc(Keymap.choiceLabel(v))}</option>`).join('') + `</select></div>`).join('') +
          `<p class="hint key-note" data-key-note role="status">${esc(note)}</p>` +
          `<p class="hint">${esc(tr('keys.recordHint'))}</p>` +
          `<div class="settings-row"><input class="field" type="search" data-keys-search placeholder="${esc(tr('keys.search'))}" value="${esc(q)}"></div>` +
          `<table class="keys-table"><tr><th colspan="2">${esc(tr('keys.toolsTitle'))}</th></tr>${tools.map(row).join('')}` +
          `<tr><th colspan="2">${esc(tr('keys.menusTitle'))}</th></tr>${menus.map(row).join('')}</table>` +
          `<div class="settings-row"><button type="button" class="push" data-keys-reset-all>${esc(tr('keys.resetAll'))}</button></div>`;
        const s = page.querySelector('[data-keys-search]'); if (q && s) { s.focus(); s.setSelectionRange(q.length, q.length); }
      };
      const nameOf = (id) => { const { tools, menus } = items(); return ([...tools, ...menus].find(x => x.id === id) || {}).name || id; };
      const stop = () => { back._recording = null; page.querySelector('.key-combo.recording')?.classList.remove('recording'); };
      page.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-key-mod]'); if (!sel) return;
        const k = sel.dataset.keyMod;
        if (Keymap.setMod(k, sel.value)) { draw(); return; }
        const other = INTENTS.find(x => x !== k && Keymap.mods()[x] === sel.value);
        draw(tr('keys.modTaken', { other: tr('keys.intent.' + other) }));
      });
      page.addEventListener('input', (e) => { if (e.target.closest('[data-keys-search]')) draw(); });
      page.addEventListener('click', (e) => {
        const reset = e.target.closest('[data-key-reset]');
        if (reset) { Keymap.setCombo(reset.dataset.keyReset, null); draw(); return; }
        if (e.target.closest('[data-keys-reset-all]')) { if (confirm(tr('keys.resetAllConfirm'))) { Keymap.reset(); draw(); } return; }
        const b = e.target.closest('[data-key-id]'); if (!b) return;
        stop(); b.classList.add('recording'); b.textContent = tr('keys.press');
        const id = b.dataset.keyId, tool = b.hasAttribute('data-key-tool');
        back._recording = (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (MODKEYS.has(ev.key)) return; // wait for the key that goes with them
          if (ev.key === 'Escape') { stop(); draw(); return; }
          const plain = !ev.metaKey && !ev.ctrlKey && !ev.altKey && !ev.shiftKey;
          if (ev.key === 'Backspace' && plain) { stop(); Keymap.setCombo(id, ''); draw(); return; }
          let combo = UI.normalize(UI.eventCombo(ev));
          if (tool) { if (!plain || !/^[a-z0-9]$/.test(combo)) return; } // a tool: one letter or digit
          else if (plain && /^[a-z0-9]$/.test(combo)) return; // a command needs a modifier: a bare letter is a tool's
          stop();
          const r = Keymap.setCombo(id, combo);
          draw(r.took ? tr('keys.took', { name: nameOf(r.took) }) : '');
        };
      });
      draw();
    },
  };
})();
