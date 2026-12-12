/* Segmento — registry of the commands (docs/ANALISI_REFACTORING.md §7.2, phase C2).
 *
 * Every action the interface offers is a command here, with an id. The menu bar (web and native), the keyboard
 * shortcuts, the Commands panel, the inspector's buttons, the tool rail and the layout bar all run commands through
 * Commands.run(id) instead of calling the code behind them directly.
 *
 *   Commands.define('computed.convert', {
 *     label: 'computed.convert',          // locale key (or a function returning the text)
 *     icon: 'transform',                  // optional
 *     sc: 'cmd+shift+f', scWeb: '…',      // optional shortcut (scWeb: the one used in a browser)
 *     group: 'domain',                    // edit · arrange · structure · domain · view · file · app
 *     applies: (sel) => …,                // optional: does it concern this selection at all
 *     enabled: (sel) => …,                // optional: can it run now
 *     run: (sel, ...args) => …,           // what it does
 *   });
 *   Commands.run('computed.convert')     → true if it ran
 *
 * Who writes here (each module, at start-up): js/ui.js the menu bar's commands (its MENUS lists command objects and
 * is now only the menus' layout) and the inspector's generic ones; js/computed-ui.js the Computed shape's;
 * js/profile-ui.js the Script's; js/modern.js the panels' (layers, sidebar tabs); js/app/*.js those of their domains
 * (lines, shape operations, multipart connections, complex objects and the layout bar).
 *
 * Undo: each command opens its own undo step where it needs one (some, like selecting or the view, open none); the
 * registry does not open it for them (docs/ANALISI_REFACTORING.md, phase C6).
 */
(function () {
  'use strict';
  const all = new Map();
  const value = (v, ...a) => (typeof v === 'function' ? v(...a) : v);
  const selection = () => (window.App && App.selectedObjects ? App.selectedObjects() : []);

  const pending = new Map(); // decorations of commands not declared yet
  const Commands = {
    // Declares a command, or completes one already declared. A menu item object may be passed as spec: the same object
    // becomes the command (its `action` is what it runs), so the menus keep reading it as before.
    define(id, spec) {
      if (!id) throw new Error('Commands.define: id mancante');
      const c = spec && spec.__menuItem ? spec : { ...(all.get(id) || {}), ...spec };
      c.id = id;
      if (pending.has(id)) { Object.assign(c, pending.get(id)); pending.delete(id); }
      if (!c.run && c.action) c.run = () => c.action();
      if (!c.action && c.run) c.action = () => c.run(selection());
      all.set(id, c);
      return c;
    },
    // Completes a command already declared without making a new object (the menu items stay the same objects): used for
    // the place of a command in the command bar — icon, order (left to right), important (a button; otherwise «More»).
    // A command not declared yet gets the values when it is.
    decorate(id, props) { const c = all.get(id); if (c) Object.assign(c, props); else pending.set(id, { ...(pending.get(id) || {}), ...props }); return Commands; },
    get(id) { return all.get(id) || null; },
    has(id) { return all.has(id); },
    // Does the command concern the selection, and can it run now?
    applies(id, sel = selection()) { const c = all.get(id); return !!c && (c.applies ? !!c.applies(sel) : true); },
    enabled(id, sel = selection()) {
      const c = all.get(id); if (!c || !Commands.applies(id, sel)) return false;
      return c.enabled === undefined ? true : !!value(c.enabled, sel);
    },
    // Runs the command if it applies and is enabled; true if it ran.
    run(id, ...args) {
      const c = all.get(id);
      if (!c) { console.warn('Commands.run: comando sconosciuto', id); return false; }
      const sel = selection();
      if (!Commands.enabled(id, sel)) return false;
      c.run(sel, ...args);
      return true;
    },
    // The commands, optionally filtered: { group, applies: selection }.
    list(filter = {}) {
      let out = [...all.values()];
      if (filter.group) out = out.filter(c => c.group === filter.group);
      if (filter.applies) out = out.filter(c => Commands.applies(c.id, filter.applies));
      return out;
    },
    // The menu bar's items become commands: the id is the label's key without "menu." (menu.edit.copy → edit.copy).
    // Items without a key of their own (the window list) stay plain menu items.
    adoptMenus(menus) {
      const walk = (items) => items.forEach(it => {
        if (!it || typeof it !== 'object') return;
        if (Array.isArray(it.sub)) { walk(it.sub); return; }
        if (typeof it.label !== 'string' || !it.label.startsWith('menu.') || !it.action) return;
        Object.defineProperty(it, '__menuItem', { value: true });
        const group = it.label.split('.')[1];
        if (!it.group) it.group = group;
        Commands.define(it.label.slice(5), it);
      });
      menus.forEach(m => walk(m.items || []));
    },
  };

  window.Commands = Commands;
})();
