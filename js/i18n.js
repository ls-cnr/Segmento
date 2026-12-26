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

/* Localization. Every visible text of the application lives in the tables js/locales/<lang>.js, one per
 * language, under the same keys. English is the default and the fallback for a missing text.
 *
 *   I18n.t('menu.file.save')                 → "Save" / "Salva"
 *   I18n.t('status.objects', { n: 3 })       → placeholders {n} are replaced
 *   <span data-i18n="key">                    → textContent, re-applied when the language changes
 *   data-i18n-title / -placeholder / -aria-label / -html   → the same for those attributes (html: trusted markup)
 *
 * The choice is stored per user (localStorage) and is shared by every window: changing it in one window
 * changes all of them at once, without a restart. */
(function () {
  const STORE = Product.key('segmento.lang'), DEFAULT = 'en';
  const tables = window.SegmentoLocales || {};
  const LANGUAGES = { en: 'English', it: 'Italiano' }; // each language in its own name
  const read = () => { try { return localStorage.getItem(STORE); } catch (e) { return null; } };
  const valid = (l) => (l && tables[l] ? l : DEFAULT);
  let lang = valid(read());
  const listeners = [];
  const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Off the Mac the keys written with the Mac's signs are named: ⇧⌘Z → Ctrl+Shift+Z, ⌥-drag → Alt-drag.
  // Texts and code keep one spelling, the Mac's; everything shown passes through here.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const KEY_NAMES = { '⌫': 'Backspace', '⎋': 'Esc', '↩': 'Enter' };
  function keys(s) {
    if (MAC || !/[⌃⌥⇧⌘⌫⎋↩]/.test(s)) return s;
    return s.replace(/([⌃⌥⇧⌘]+)([\p{L}\p{N}←→↑↓⌫⎋↩]|[,.+\-=;'[\]\\/](?=\)|$))?/gu, (m, mods, key) =>
      [/[⌃⌘]/.test(mods) && 'Ctrl', mods.includes('⌥') && 'Alt', mods.includes('⇧') && 'Shift', key].filter(Boolean).join('+'))
      .replace(/[⌫⎋↩]/g, (c) => KEY_NAMES[c]);
  }

  function t(key, params) {
    let s = tables[lang]?.[key];
    if (s == null) s = tables[DEFAULT]?.[key];
    if (s == null) { if (window.__SEGMENTO_I18N_MISSING__) window.__SEGMENTO_I18N_MISSING__.add(key); return key; }
    if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? params[k] : m));
    return keys(s);
  }
  // Re-applies the texts of the elements marked with data-i18n* under root.
  function apply(root = document) {
    const els = root.querySelectorAll ? [...(root.matches?.('[data-i18n],[data-i18n-title],[data-i18n-placeholder],[data-i18n-aria-label],[data-i18n-html]') ? [root] : []),
      ...root.querySelectorAll('[data-i18n],[data-i18n-title],[data-i18n-placeholder],[data-i18n-aria-label],[data-i18n-html]')] : [];
    for (const el of els) {
      const d = el.dataset, p = d.i18nParams ? JSON.parse(d.i18nParams) : undefined;
      if (d.i18n) el.textContent = t(d.i18n, p);
      if (d.i18nHtml) el.innerHTML = t(d.i18nHtml, p);
      if (d.i18nTitle) el.title = t(d.i18nTitle, p);
      if (d.i18nPlaceholder) el.placeholder = t(d.i18nPlaceholder, p);
      if (d.i18nAriaLabel) el.setAttribute('aria-label', t(d.i18nAriaLabel, p));
    }
  }
  function changed() {
    document.documentElement.lang = lang;
    apply(document);
    for (const fn of listeners) { try { fn(lang); } catch (e) { console.error(e); } }
  }
  function setLang(l, { store = true } = {}) {
    l = valid(l);
    if (store) { try { localStorage.setItem(STORE, l); } catch (e) { /* private mode: this window only */ } }
    if (l === lang) return;
    lang = l; changed();
  }
  // Another window changed the language.
  window.addEventListener('storage', (e) => { if (e.key === STORE) setLang(e.newValue, { store: false }); });
  document.documentElement.lang = lang;

  window.I18n = {
    t, keys, apply, setLang, LANGUAGES,
    get lang() { return lang; },
    // Locale for numbers and dates.
    get locale() { return lang === 'it' ? 'it-IT' : 'en-US'; },
    onChange(fn) { listeners.push(fn); },
    // For HTML built once: `<span class="x"${I18n.text('k')}</span>` and `<button${I18n.attr('title', 'k')}>`,
    // so the text follows later language changes.
    text: (key, params) => ` data-i18n="${key}"${params ? ` data-i18n-params='${JSON.stringify(params).replace(/'/g, '&#39;')}'` : ''}>${escape(t(key, params))}`,
    attr: (name, key) => ` data-i18n-${name}="${key}" ${name}="${escape(t(key))}"`,
    has: (key) => tables[DEFAULT]?.[key] != null,
    tables,
  };
})();
