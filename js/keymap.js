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

/* Segmento — the user's keys (Settings ▸ Keyboard), stored per user for every document and session.
 *
 *   Keymap.mods()            the modifier keys of the four intentions of a drag (js/interact/interact.js):
 *                            { constrain: 'shift', alternate: 'alt', free: 'primary', special: 'shift+alt' }
 *   Keymap.setMod(intent, v) one of Keymap.MOD_CHOICES; refused when another intention already has it
 *   Keymap.modLabel(intent)  ⇧, ⌥, ⌘ (Ctrl off the Mac), ⇧⌥…
 *   Keymap.combo(id, def)    the shortcut of a menu item or a tool ('menu:<label>' or 'tool:<id>'): the user's, or def
 *   Keymap.setCombo(id, c)   a new shortcut ('' = none; the default when c is null); the item that had it loses it:
 *                            { ok, took: id of that item or null }
 *   Keymap.reset()           every key back to the default
 */
(function () {
  'use strict';
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const MODS = 'segmento.modKeys', KEYS = 'segmento.keymap';
  const DEF_MODS = { constrain: 'shift', alternate: 'alt', free: 'primary', special: 'shift+alt' };
  // primary: ⌘ on the Mac, Ctrl elsewhere; on the Mac ⌃ alone is the context menu's, so it is not offered
  const MOD_CHOICES = ['shift', 'alt', 'primary', 'shift+alt', 'shift+primary', 'alt+primary'];
  const GLYPH = { shift: '⇧', alt: '⌥', primary: MAC ? '⌘' : 'Ctrl' };
  const read = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: this session only */ } };
  // the defaults of the items, registered by who owns them (js/ui.js: menus and tools), to find who has a key
  const defaults = new Map();

  const Keymap = {
    MAC, MOD_CHOICES, DEF_MODS,
    mods() {
      const u = read(MODS), out = { ...DEF_MODS };
      for (const k of Object.keys(DEF_MODS)) if (MOD_CHOICES.includes(u[k])) out[k] = u[k];
      // a stored set with two intentions on the same keys (edited by hand): the defaults
      return new Set(Object.values(out)).size === 4 ? out : { ...DEF_MODS };
    },
    setMod(intent, v) {
      if (!(intent in DEF_MODS) || !MOD_CHOICES.includes(v)) return false;
      const m = this.mods(); if (Object.entries(m).some(([k, x]) => k !== intent && x === v)) return false;
      m[intent] = v; write(MODS, m); this.changed(); return true;
    },
    modLabel(intent) { return (this.mods()[intent] || '').split('+').map(p => GLYPH[p]).join(''); },
    choiceLabel(v) { return v.split('+').map(p => GLYPH[p]).join(''); },
    // Whether the event has the keys of an intention (all of them; others may be held too, as before: ⇧⌥ is also ⇧)
    held(e, intent) {
      const has = { shift: !!e?.shiftKey, alt: !!e?.altKey, primary: MAC ? !!e?.metaKey : !!e?.ctrlKey };
      return (this.mods()[intent] || '').split('+').every(p => has[p]);
    },

    register(id, def) { defaults.set(id, def || ''); },
    combo(id, def) { const u = read(KEYS); return typeof u[id] === 'string' ? u[id] : (def ?? defaults.get(id) ?? ''); },
    custom(id) { return typeof read(KEYS)[id] === 'string'; },
    norm(c) { if (!c) return ''; const p = String(c).toLowerCase().split('+'), k = p.pop(); return [...['cmd', 'shift', 'alt'].filter(m => p.includes(m)), k].join('+'); },
    // Who has this shortcut now (another item of the same family: menus with menus, tools with tools).
    owner(c, except) {
      const n = this.norm(c); if (!n) return null;
      const fam = (id) => id.split(':')[0];
      for (const id of defaults.keys()) if (id !== except && (!except || fam(id) === fam(except)) && this.norm(this.combo(id)) === n) return id;
      return null;
    },
    setCombo(id, c) {
      const u = read(KEYS);
      if (c === null) { delete u[id]; write(KEYS, u); this.changed(); return { ok: true, took: null }; }
      const took = c ? this.owner(c, id) : null;
      if (took) u[took] = '';
      u[id] = c ? this.norm(c) : ''; write(KEYS, u); this.changed();
      return { ok: true, took };
    },
    reset() { try { localStorage.removeItem(KEYS); localStorage.removeItem(MODS); } catch (e) { /* ignore */ } this.changed(); },
    changed() { window.CommandBar?.render?.(); window.UI?.refreshShortcuts?.(); },
  };
  window.Keymap = Keymap;
})();
