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

/* Segmento — Settings ▸ Keyboard: the shortcuts of the tools and of the commands, in tabs by subject, each one
 * changed by pressing the new keys (js/keymap.js). */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TABS = ['tools', 'file', 'edit', 'format', 'arrange', 'view', 'panels'];
  // the tab of a command, from its menu; the parts of the window (side panels, inspector) have their own
  const tabOf = (id) => {
    const [, menu, name] = /menu\.(\w+)\.(\w+)/.exec(id) || [];
    if (menu === 'inspectors' || (menu === 'view' && /^(hideSidebar|showSidebar|layers|guides|outline|selection)$/.test(name))) return 'panels';
    return menu === 'canvas' ? 'view' : TABS.includes(menu) ? menu : 'file';
  };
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
      let tab = 'tools';
      const draw = (note = '') => {
        const { tools, menus } = items(), typed = page.querySelector('[data-keys-search]')?.value || '', q = typed.trim().toLowerCase();
        // a search looks in every tab
        const list = [...tools, ...menus].filter(x => q ? x.name.toLowerCase().includes(q) : (x.tool ? 'tools' : tabOf(x.id)) === tab);
        const row = (x) => `<div class="key-row" data-key-row="${esc(x.id)}"><span title="${esc(x.name)}">${esc(x.name)}</span>` +
          `${Keymap.custom(x.id) ? `<button type="button" class="push key-reset" data-key-reset="${esc(x.id)}" title="${esc(tr('keys.reset'))}" aria-label="${esc(tr('keys.reset'))}">↺</button>` : ''}` +
          `<button type="button" class="push key-combo" data-key-id="${esc(x.id)}"${x.tool ? ' data-key-tool' : ''}>${esc(label(Keymap.combo(x.id, x.def)))}</button></div>`;
        page.innerHTML =
          `<div class="keys-tabs" role="tablist">${TABS.map(t => `<button type="button" role="tab" data-keys-tab="${t}" aria-selected="${!q && t === tab}">${esc(tr('keys.tab.' + t))}</button>`).join('')}</div>` +
          `<div class="keys-list" role="tabpanel">${list.map(row).join('') || `<p class="keys-empty">${esc(tr('keys.noMatch'))}</p>`}</div>` +
          `<p class="hint key-note" data-key-note role="status">${esc(note)}</p>` +
          `<p class="hint">${esc(tr('keys.recordHint'))}</p>` +
          `<div class="settings-row keys-foot"><input class="field" type="search" data-keys-search placeholder="${esc(tr('keys.search'))}" aria-label="${esc(tr('keys.search'))}" value="${esc(typed)}"><button type="button" class="push" data-keys-reset-all>${esc(tr('keys.resetAll'))}</button></div>`;
      };
      const nameOf = (id) => { const { tools, menus } = items(); return ([...tools, ...menus].find(x => x.id === id) || {}).name || id; };
      const stop = () => { back._recording = null; page.querySelector('.key-combo.recording')?.classList.remove('recording'); };
      page.addEventListener('input', (e) => {
        if (!e.target.closest('[data-keys-search]')) return;
        const at = e.target.selectionStart; stop(); draw();
        const f = page.querySelector('[data-keys-search]'); f.focus(); f.setSelectionRange(at, at);
      });
      page.addEventListener('click', (e) => {
        const t = e.target.closest('[data-keys-tab]');
        if (t) { stop(); tab = t.dataset.keysTab; page.querySelector('[data-keys-search]').value = ''; draw(); page.querySelector(`[data-keys-tab="${tab}"]`).focus(); return; }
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
