/* Segmento — the catalogue of fields (docs/ANALISI_REFACTORING.md §10, phase C3).
 *
 * One builder for each kind of field of the inspector and of the editors, instead of copies spread over the files:
 *   colour  colorInput (the only colour input of the app), well (the inspector's colour well), miniWell,
 *           swatches / swatchItems (the palette next to a well), PALETTE (the default colours of a style)
 *   number  num (with unit and stepper), len (a length in the area's unit), range (a slider), dial (an angle)
 *   choice  popup (a menu), check (a checkbox)
 *   forms   form (the fields of declared properties: number, integer, angle, boolean, enum, colour, text — used by the
 *           Computed shape and by the attributes of a Script's profile), table (rows and columns of data)
 *
 * The builders of the inspector return HTML (the inspector is built as a string and wired by data-k / data-ck
 * attributes); form and table return elements with their own listeners.
 */
(function () {
  'use strict';
  const tr = (k, p) => I18n.t(k, p);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------- colour ---------- */
  // The default colours of a style (js/stylekit.js) and the inspector's palette when there is no style.
  const PALETTE = ['#000000', '#434343', '#7f7f7f', '#b7b7b7', '#e0e0e0', '#ffffff', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e'];
  // The background colours offered for an area.
  const CANVAS_PALETTE = ['#ffffff', '#f7f3e8', '#eef4fb', '#f1f8ee', '#2b2f36'];
  // The system colour picker: attrs is the rest of the tag (with a leading space), value an optional #rrggbb.
  const colorInput = (attrs = '', value = null) => `<input type="color"${attrs}${value != null ? ` value="${value}"` : ''}>`;
  const well = (k, attr = 'k') => `<label class="well">${colorInput(` data-${attr}="${k}"`)}<span></span></label>`;
  const miniWell = (value) => `<label class="mini-well">${colorInput('', value)}</label>`;
  // The chips of a palette; title(c) gives an optional tooltip (the colour's name in the style).
  const swatchItems = (colors, title = null) => colors.map(c => `<i style="background:${c}" data-c="${c}"${title ? ` title="${esc(title(c))}"` : ''}></i>`).join('');
  const swatches = (k, colors = PALETTE, attr = 'swatch') => `<span class="swatches" data-${attr}="${k}">${swatchItems(colors)}</span>`;

  /* ---------- labels, numbers, choices ---------- */
  // Labels given as keys of js/locales become data-i18n attributes, filled by I18n.apply (and on every language change).
  const lab = (l) => I18n.has(l) ? ` data-i18n="${l}">${esc(tr(l))}` : `>${esc(l)}`;
  const opt = (list, separators = true) => list.map(([v, l]) => separators && l === '-' ? '<option disabled data-choice-separator>──────────</option>' : `<option value="${esc(v)}"${lab(l)}</option>`).join('');
  const popup = (k, list, attr = 'k', cls = '', extra = '', separators = true) => `<select class="popup ${cls}" data-${attr}="${esc(k)}"${extra.trim() ? ' ' + extra.trim() : ''}>${opt(list, separators)}</select>`;
  const num = (k, unit = 'pt', attr = 'k', extra = '', pre = '', step = 'any') => `<span class="num">${pre ? `<b class="axis">${pre}</b>` : ''}<input type="number" step="${step}" data-${attr}="${k}" ${extra}><span class="unit">${unit}</span><span class="stepper"><button data-step="1" tabindex="-1">▴</button><button data-step="-1" tabindex="-1">▾</button></span></span>`;
  // a length of the drawing: shown and typed in the area's unit (data-len), stored in points
  const len = (k, attr = 'k', extra = '', pre = '') => num(k, '<i data-len-unit>pt</i>', attr, `data-len ${extra}`, pre);
  const range = (k, min, max, step, attr = 'k', extra = '', cls = '') => `<span class="slider-wrap${cls ? ' ' + cls : ''}"><input type="range" min="${min}" max="${max}" step="${step}" data-${attr}="${k}"${extra ? ' ' + extra : ''}></span>`;
  const check = (k, label, attr = 'k', p = {}) => `<label class="check"${p.tooltip ? I18n.attr('title', p.tooltip) : ''}><input type="checkbox" data-${attr}="${esc(k)}"${p.checked ? ' checked' : ''}${p.disabled ? ' disabled' : ''}${p.mixed ? ' data-check-mixed' : ''}>${p.group ? '<span class="check-box" aria-hidden="true"></span>' : ''}<span${lab(label)}</span></label>`;
  const dial = (k, attr = 'k') => `<span class="dial" data-dial-${attr}="${k}"><i></i></span>`;

  // An overlay attached to a field. Native popovers stay above the inspector's scroll container.
  const fieldIcon = (name) => `<span class="ms" aria-hidden="true">${name}</span>`;
  const fieldLabel = (label, params) => I18n.has(label)
    ? `aria-label="${esc(tr(label, params))}" data-i18n-aria-label="${esc(label)}"${params ? ` data-i18n-params="${esc(JSON.stringify(params))}"` : ''}`
    : `aria-label="${esc(label)}" data-field-label="${esc(label)}"`;
  const fieldPopover = (id, label, content, trigger, variant = '') =>
    `<button type="button" class="field-trigger ${variant}" data-field-trigger aria-controls="${esc(id)}" aria-expanded="false" ${fieldLabel(label)}>${trigger}</button>
    <div id="${esc(id)}" class="field-popover ${variant}" popover>${content}</div>`;
  const slider = (k, min, max, step, label, params, attrs = '') =>
    range(k, min, max, step, 'k', fieldLabel(label, params) + ' ' + attrs, 'field-range');
  const numberField = (k, unit, label, min, step, params, extra = '', attrs = '', binding = 'k') => {
    const stepper = (sign, symbol, key) => `<button type="button" class="field-step" data-number-delta="${sign * step}" ${fieldLabel(key)}>${symbol}</button>`;
    return `<span class="field-number${extra ? '' : ' field-number-single'}">${stepper(-1, '−', 'ins.decreaseValue')}
      <span class="num"><input type="number" step="${step}" min="${min}" data-${binding}="${esc(k)}" ${fieldLabel(label, params)} ${attrs}><span class="unit">${unit}</span></span>
      ${stepper(1, '+', 'ins.increaseValue')}${extra}
    </span>`;
  };
  const indexedValues = slider => slider.dataset.rangeValues.split(',').map(Number);
  const numberWithSlider = (k, unit, label, min, max, step, { popupLabel = 'ins.widthSlider', length = false, indexed, binding = 'k', rangeBinding = binding, inputAttrs = {}, sliderMin = min, sliderMax = max } = {}) => {
    const lengthAttr = length && binding === 'k' ? 'data-len' : '';
    const track = indexed
      ? slider(k, 0, indexed.length - 1, 1, label, null, `data-range-values="${esc(indexed.join(','))}" data-range-unit="${esc(unit)}"`)
      : range(k, sliderMin, sliderMax, step, rangeBinding, `${fieldLabel(label)} ${lengthAttr}`, 'field-range');
    const id = 'field-slider-' + (binding === 'k' ? k : binding + '-' + k);
    return numberField(k, unit, label, min, step, null,
      fieldPopover(id, popupLabel, track, fieldIcon('tune'), 'field-slider'), lengthAttr + attrs(inputAttrs), binding);
  };
  const pairLinkIcon = (variant, pressed) => {
    const icons = window.Icons;
    const icon = variant === 'lock'
      ? (pressed ? icons.lockClosed : icons.lockOpen)
      : (pressed ? icons.link : icons.unlink);
    return `<span aria-hidden="true">${icon}</span>`;
  };
  function setPairLink(button, state) {
    if (button.getAttribute('aria-pressed') === String(state)) return;
    button.setAttribute('aria-pressed', String(state));
    button.innerHTML = pairLinkIcon(button.dataset.pairLink, state !== false);
  }
  const numberPair = (x, y, linkLabel, attr = 'k', linkVariant = 'chain', sliders) => {
    const errorId = `pair-error-${x[0]}`;
    const prefixMarkup = prefix => Icons[prefix] || `<span${lab(prefix)}</span>`;
    const field = ([key, prefix, label]) => `<span class="num field-pair-value">
      <button type="button" class="field-pair-prefix" data-pair-prefix="${key}" ${fieldLabel(label)}>${prefixMarkup(prefix)}</button>
      <input type="text" inputmode="decimal" maxlength="80" data-${attr}="${key}" data-pair-input aria-describedby="${errorId}" ${fieldLabel(label)}>
      <span class="unit" data-pair-unit>${esc(sliders?.unit)}</span>
    </span>`;
    const tracks = sliders ? [x, y].map(([key, prefix, label]) => `<span class="field-pair-track" data-pair-track>
      <span aria-hidden="true">${prefixMarkup(prefix)}</span>
      ${slider(key, sliders.min, sliders.max, sliders.step, label, null,
        `data-pair-range data-display-scale="${sliders.scale}" data-range-unit="${esc(sliders.unit)}"`)}
    </span>`).join('') : '';
    return `<span class="field-pair-block"><span class="field-pair${linkLabel ? '' : ' unlinked-pair'}">${field(x)}
      ${linkLabel ? `<button type="button" class="field-pair-link" data-pair-link="${linkVariant}" aria-pressed="false" ${fieldLabel(linkLabel)}${I18n.attr('title', linkLabel)}>${pairLinkIcon(linkVariant, false)}</button>` : ''}
      ${field(y)}</span>${tracks}<small id="${errorId}" class="field-pair-error" data-pair-error role="alert" hidden${I18n.text(sliders ? 'ins.invalidNumber' : 'ins.invalidLength')}</small></span>`;
  };

  function numberExpression(value, unit = '') {
    const pattern = unit === '%' ? /^(.+?)(%)?$/ : /^(.+?)(mm|cm|pt|in|px|pc)?$/i;
    const match = pattern.exec(value.trim());
    if (!match || match[1].length > 80) return null;
    const source = match[1].replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
    const tokens = source.match(/\d+(?:[.,]\d*)?|[.,]\d+|[-+*/()]/g);
    if (!tokens || tokens.join('') !== source.replace(/\s/g, '')) return null;
    let index = 0;
    function atom() {
      const token = tokens[index++];
      if (token === '-') return -atom();
      if (token === '+') return atom();
      if (token !== '(') return token && !')*/'.includes(token) ? parseNum(token) : NaN;
      const value = expression();
      return tokens[index++] === ')' ? value : NaN;
    }
    function product() {
      let value = atom();
      while (tokens[index] === '*' || tokens[index] === '/') {
        const operator = tokens[index++], right = atom();
        value = operator === '*' ? value * right : value / right;
      }
      return value;
    }
    function expression() {
      let value = product();
      while (tokens[index] === '+' || tokens[index] === '-') {
        const operator = tokens[index++], right = product();
        value = operator === '+' ? value + right : value - right;
      }
      return value;
    }
    const result = expression();
    return index === tokens.length && Number.isFinite(result) ? { value: result, unit: match[2]?.toLowerCase() } : null;
  }

  function bindNumberPairs(root, { edit, toggle, restore }) {
    let drag, keyboard, clickFocus;
    const finishKeyboard = (commit = true) => {
      const active = keyboard;
      keyboard = null;
      active?.edit.finish(commit);
    };
    const finishDrag = commit => {
      const active = drag;
      drag = null;
      active?.edit.finish(commit);
    };
    const setError = (input, invalid) => {
      if (invalid) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      const block = input.closest('.field-pair-block');
      block.querySelector('[data-pair-error]').hidden = !block.querySelector('[aria-invalid="true"]');
    };
    const inputFor = prefix => prefix.parentElement.querySelector('[data-pair-input]');
    const rangeFor = input => [...input.closest('.field-pair-block').querySelectorAll('[data-pair-range]')]
      .find(slider => slider.dataset.k === input.dataset.k);
    const step = event => event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
    root.addEventListener('pointerdown', event => {
      clickFocus = event.target.closest('[data-pair-input]');
      const prefix = event.target.closest('[data-pair-prefix]');
      if (!prefix || event.button !== 0) return;
      finishKeyboard();
      prefix.focus({ preventScroll: true });
      const input = inputFor(prefix);
      if (input.disabled) return;
      drag = { input, x: event.clientX, id: event.pointerId, edit: edit(input.dataset.geo ?? input.dataset.k, true, rangeFor(input)) };
      prefix.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    root.addEventListener('pointermove', event => {
      if (drag?.id === event.pointerId) drag.edit.preview(Math.trunc((event.clientX - drag.x) / 2) * step(event));
    });
    root.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finishDrag(true); });
    root.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) finishDrag(false); });
    root.addEventListener('click', event => {
      const link = event.target.closest('[data-pair-link]');
      if (link) toggle(link, link.getAttribute('aria-pressed') !== 'true');
    });
    root.addEventListener('focusin', event => {
      if (event.target.matches('[data-pair-input]') && event.target !== clickFocus) event.target.select();
      clickFocus = null;
    });
    root.addEventListener('input', event => {
      if (event.target.matches('[data-pair-input]')) {
        event.target._typing = true;
        finishKeyboard();
      }
    });
    const commit = input => {
      if (keyboard?.input === input) { finishKeyboard(); return true; }
      if (!input._typing) return true;
      const slider = rangeFor(input);
      const parsed = numberExpression(input.value, slider?.dataset.rangeUnit);
      if (!parsed && input.value.trim()) { setError(input, true); return false; }
      setError(input, false);
      input._typing = false;
      if (parsed) {
        const transaction = edit(input.dataset.geo ?? input.dataset.k, false, slider);
        transaction.preview(parsed.value, parsed.unit);
        transaction.finish(true);
      }
      restore();
      return true;
    };
    root.addEventListener('focusout', event => {
      const field = event.target;
      if (field.matches('[data-pair-input]') && !commit(field)) {
        queueMicrotask(() => { if (field._typing && field.getClientRects().length) field.focus({ preventScroll: true }); });
      } else if (field.matches('[data-pair-prefix]')) finishKeyboard();
    });
    root.addEventListener('keydown', event => {
      const input = event.target.closest('[data-pair-input], [data-pair-prefix]');
      if (!input) return;
      if (event.key === 'Escape' && (drag || keyboard || input._typing)) {
        input._typing = false;
        if (input.matches('[data-pair-input]')) setError(input, false);
        finishDrag(false);
        finishKeyboard(false);
        restore();
      } else if (event.key === 'Enter' && input.matches('[data-pair-input]')) commit(input);
      else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) {
        const field = input.matches('[data-pair-input]') ? input : inputFor(input);
        if (field._typing && !commit(field)) {
          event.stopPropagation();
          event.preventDefault();
          return;
        }
        if (keyboard?.input !== field) {
          finishKeyboard();
          keyboard = { input: field, delta: 0, edit: edit(field.dataset.geo ?? field.dataset.k, true, rangeFor(field)) };
        }
        keyboard.delta += (event.key.endsWith('Up') ? 1 : -1) * (event.key.startsWith('Page') ? 10 : step(event));
        keyboard.edit.preview(keyboard.delta);
      } else if (event.key === 'Tab') {
        finishKeyboard();
        if (!input.matches('[data-pair-input]') || commit(input)) return;
      } else return;
      event.stopPropagation();
      event.preventDefault();
    }, true);
    return () => {
      for (const input of root.querySelectorAll('[data-pair-input]')) {
        input._typing = false;
        setError(input, false);
      }
      finishDrag(false);
      finishKeyboard(false);
    };
  }

  const normalizeAngle = value => ((Math.round(value) % 360) + 360) % 360;
  // The dial is clockwise from the top. The gradient model is clockwise from the right.
  const toDialAngle = value => normalizeAngle(value + 90);
  const fromDialAngle = value => normalizeAngle(value - 90);
  const angle = (key, label, params, binding = 'k') => {
    const id = 'field-angle-' + (binding === 'k' ? key : binding + '-' + key);
    const presets = [0, 90, 180, 270].map(value =>
      `<button type="button" class="field-step" data-angle-value="${value}">${value}°</button>`).join('');
    return `<span class="num field-angle-control" data-angle-key="${key}">
      ${fieldPopover(id, 'ins.angleDial', `<div class="field-angle-face" aria-hidden="true"><i></i></div><div class="field-angle-presets">${presets}</div>`,
        '<span class="field-angle-icon" aria-hidden="true"><i></i></span>', 'field-angle')}
      <input type="number" step="1" data-${binding}="${esc(key)}" data-angle-input ${fieldLabel(label, params)}><span class="unit">°</span>
    </span>`;
  };

  // What the colour is for shows in the field and in its palette (body.color-marks, Settings ▸ General): a full
  // rectangle for the fill, a line for the stroke, «Aa» for the text (css/modern.css, «colour marks»).
  const COLOR_ROLES = { fill: 'pane.fill', stroke: 'pane.stroke', text: 'pane.text' };
  const lightColor = (hex) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return !!m && 0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16) > 205; };
  const colorMark = '<b aria-hidden="true">Aa</b>';
  const colorPopover = (k, label, role, binding = 'k') =>
    fieldPopover('field-color-' + (binding === 'k' ? '' : binding + '-') + k, label, `${COLOR_ROLES[role] ? `<div class="field-color-title"><span class="field-color-sample">${colorMark}</span><strong data-i18n="${COLOR_ROLES[role]}"></strong></div>` : ''}<div class="field-palette-heading"><span data-i18n="ins.documentPalette"></span><output></output></div><div class="field-palette" data-palette-role="${role}" data-palette-key="${k}" data-palette-binding="${esc(binding)}"></div>`,
      `<span class="field-color-sample">${colorMark}</span>${fieldIcon('expand_more')}`, 'field-color' + (COLOR_ROLES[role] ? ' mark-' + role : ''));
  const shapePicker = (label, key = 'shape') =>
    fieldPopover('field-' + key, label, '<div class="shape-picker"></div>', '<span class="field-shape-preview"></span>', 'field-shape');
  const menuArrows = '<span class="field-menu-arrows" aria-hidden="true"></span>';
  const fontPicker = (label, key = 'font.family') =>
    fieldPopover(key === 'font.family' ? 'field-font' : 'field-' + key, label, '<div class="field-font-heading" data-i18n="ins.documentFonts"></div><div class="field-font-list"></div>',
      '<span class="field-font-current"></span>' + menuArrows, 'field-font')
      .replace('data-field-trigger', `data-field-trigger data-k="${esc(key)}"`);
  const cssFontName = family => '"' + family.replace(/["\\]/g, '\\$&').replace(/[\n\r\f]/g, ' ') + '"';
  const fontFace = (family, available) => available ? ` style="font-family:${esc(cssFontName(family))}"` : '';
  const fontPreview = (family, available) => `<span class="field-font-name"${fontFace(family, available)}>${esc(family)}${available ? '' : ` <small>${esc(tr('ins.missingFont'))}</small>`}</span>`;
  const fontOptions = (families, current, hasFont) => families.map(family => {
    const available = hasFont(family);
    return `<button type="button" class="field-option" data-font-choice="${esc(family)}" aria-pressed="${family === current}">${fieldIcon('check')}${fontPreview(family, available)}<span class="field-font-sample" aria-hidden="true"${fontFace(family, available)}>Aa 123</span></button>`;
  }).join('');
  const shapeTiles = (choices, current) => choices.length ? choices.map(({ id, name, icon }) =>
    `<button type="button" data-shape="${esc(id)}"${id.startsWith('sagoma:') ? ` data-sagoma="${esc(id.slice(7))}"` : ''} title="${esc(name)}" aria-label="${esc(name)}" aria-pressed="${id === current}">${icon}</button>`
  ).join('') : `<p class="hint">${esc(tr('ins.noPreferredShapes'))}</p>`;
  const selectPreview = (k, label, choices, preview, textMenu = false, params = {}) => {
    const id = params.popupId || 'field-choice-' + (params.binding && params.binding !== 'k' ? `${params.binding}-` : '') + k;
    const variant = textMenu ? `field-preview field-text-menu${params.showCheck === false ? ' field-text-menu-no-check' : ''}` : 'field-preview';
    return popup(k, choices, params.binding, 'field-binding', params.source ? `data-choices="${esc(params.source)}"` : '', params.separators)
      .replace('<select ', '<select tabindex="-1" aria-hidden="true" ') +
      fieldPopover(id, label, textMenu ? '' : choices.map(([v, t]) =>
        `<button type="button" class="field-option${preview ? ' field-option-with-preview' : ''}" data-field-choice="${esc(v)}" aria-pressed="false">${preview?.(v) ?? ''}<span${lab(t)}</span></button>`).join(''),
        `<span class="field-current"></span>${textMenu ? menuArrows : fieldIcon('expand_more')}`, variant);
  };
  function textMenuOptions(select, panel) {
    const choices = [...select.options].filter(option => !option.hasAttribute('data-choice-separator') && !option.dataset.mixedOption);
    const key = JSON.stringify(choices.map(option => [option.value, option.textContent, option.disabled, option.title]));
    if (panel._optionsKey === key) return;
    panel._optionsKey = key;
    panel.innerHTML = choices.map(option =>
      `<button type="button" class="field-option" data-field-choice="${esc(option.value)}" aria-pressed="false"${option.disabled ? ' disabled' : ''}${option.title ? ` title="${esc(option.title)}"` : ''}>${esc(option.textContent)}</button>`).join('');
  }

  function updateSelectPreview(select) {
    const trigger = select.nextElementSibling;
    const panel = trigger.nextElementSibling;
    if (trigger.matches('.field-text-menu')) {
      textMenuOptions(select, panel);
      trigger.disabled = select.disabled;
    }
    const options = [...panel.querySelectorAll('[data-field-choice]')];
    const selected = options.find(option => option.dataset.fieldChoice === select.value);
    const current = trigger.querySelector('.field-current');
    const content = selected?.innerHTML ?? esc(tr('common.mixed'));
    if (current.innerHTML !== content) current.innerHTML = content;
    const label = trigger.dataset.fieldLabel ?? tr(trigger.dataset.i18nAriaLabel);
    trigger.setAttribute('aria-label', label ? `${label}: ${current.textContent}` : current.textContent);
    for (const option of options) option.setAttribute('aria-pressed', String(option === selected));
  }

  function closePopover(root) {
    root.querySelector('.field-popover:popover-open')?.hidePopover();
  }
  function bindPopovers(root, { colors, colorLabel, choose, step, editAngle, shapes, chooseShape, fonts, hasFont }) {
    const scroll = root.querySelector('.ins-scroll');
    let scrollAtOpen, angleEdit, drag, skipClick, pressedAt = 0, optionSearch = '', lastOptionKey = 0, cancelAngle = false;
    const triggerFor = (panel) => panel.previousElementSibling;
    const groupFor = (panel) => panel.closest('[data-angle-key]');
    const open = (trigger, panel) => {
      panel.showPopover();
      const bounds = root.getBoundingClientRect(), group = groupFor(panel);
      const row = (group || trigger.closest('.irow')).getBoundingClientRect(), height = panel.getBoundingClientRect().height, gap = group ? 6 : panel.classList.contains('field-shape') ? 2 : 4;
      panel.style.left = `${group ? group.getBoundingClientRect().left : bounds.left + 14}px`;
      panel.style.top = `${row.bottom + height + gap <= bounds.bottom ? row.bottom + gap : Math.max(bounds.top + 4, row.top - height - gap)}px`;
      const selected = panel.querySelector('[aria-pressed="true"]:not(:disabled)');
      (selected || panel.querySelector('input, button:not(:disabled)'))?.focus({ preventScroll: true });
      if (selected && panel.matches('.field-preview')) {
        panel.scrollTop += selected.getBoundingClientRect().top - panel.getBoundingClientRect().top
          - (panel.clientHeight - selected.offsetHeight) / 2;
      }
      const fontList = panel.querySelector('.field-font-list');
      const currentFont = fontList?.querySelector('[aria-pressed="true"]');
      if (currentFont) fontList.scrollTop = currentFont.offsetTop - fontList.clientHeight / 2 + currentFont.offsetHeight / 2;
      scrollAtOpen = scroll?.scrollTop;
    };
    root.addEventListener('beforetoggle', ev => {
      const panel = ev.target;
      if (!panel.matches('.field-popover')) return;
      const opened = ev.newState === 'open';
      triggerFor(panel).setAttribute('aria-expanded', String(opened));
      if (!opened) panel._closedAt = performance.now();
      if (!opened && groupFor(panel)) {
        const edit = angleEdit;
        angleEdit = null;
        if (drag?.panel === panel) drag = null;
        edit?.finish(!cancelAngle);
        cancelAngle = false;
      }
    }, true);
    const previewAngle = (panel, value) => {
      const group = groupFor(panel);
      angleEdit ??= editAngle(group.dataset.angleKey, group);
      angleEdit?.preview(value);
    };
    // some browsers close an open panel just before they report the press that closes it: a short margin
    root.addEventListener('pointerdown', () => { pressedAt = performance.now() - 50; }, true);
    root.addEventListener('pointerdown', (ev) => {
      skipClick = null;
      const surface = ev.target.closest('.field-angle-face, button.field-angle');
      if (!surface || ev.button !== 0) return;
      const panel = surface.matches('button') ? surface.nextElementSibling : surface.closest('.field-popover');
      drag = { surface, panel, x: ev.clientX, y: ev.clientY, id: ev.pointerId, moved: false };
      surface.setPointerCapture(ev.pointerId);
      if (surface.matches('.field-angle-face')) ev.preventDefault();
    });
    root.addEventListener('pointermove', (ev) => {
      const current = drag;
      if (!current || ev.pointerId !== current.id) return;
      const { surface, panel } = current;
      if (!current.moved) {
        if (Math.hypot(ev.clientX - current.x, ev.clientY - current.y) < 3) return;
        current.moved = true;
        if (!panel.matches(':popover-open')) open(surface, panel);
      }
      const rect = surface.getBoundingClientRect();
      const degrees = Math.atan2(ev.clientY - rect.top - rect.height / 2, ev.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
      previewAngle(panel, toDialAngle(ev.shiftKey ? Math.round(degrees / 15) * 15 : degrees));
    });
    root.addEventListener('pointerup', (ev) => {
      if (!drag || drag.id !== ev.pointerId) return;
      const { surface, panel, moved } = drag;
      drag = null;
      if (moved && surface.matches('button')) {
        skipClick = surface;
        panel.hidePopover();
      }
    });
    root.addEventListener('pointercancel', (ev) => {
      if (drag?.id !== ev.pointerId) return;
      const { panel } = drag;
      drag = null;
      if (panel.matches(':popover-open')) { cancelAngle = true; panel.hidePopover(); }
    });
    root.addEventListener('click', (ev) => {
      const trigger = ev.target.closest('[data-field-trigger]');
      if (trigger) {
        if (trigger === skipClick) { skipClick = null; return; }
        const panel = trigger.nextElementSibling;
        if (panel.matches(':popover-open')) { panel.hidePopover(); return; }
        if (ev.detail && panel._closedAt >= pressedAt) { panel._closedAt = 0; return; } // this same click has just closed it, as a click outside the panel
        const palette = panel.querySelector('[data-palette-role]');
        if (palette) {
          const current = palette.dataset.value || '';
          const mixed = trigger.classList.contains('mixed');
          palette.innerHTML = colors(palette.dataset.paletteRole).map(c => {
            const label = esc(colorLabel(c));
            return `<button type="button" data-palette-color="${esc(c)}"${lightColor(c) ? ' class="light"' : ''} aria-label="${label}" title="${label}" aria-pressed="${!mixed && c.toLowerCase() === current.toLowerCase()}" style="--sample:${esc(c)}">${colorMark}</button>`;
          }).join('');
          panel.style.setProperty('--sample', current || '#000000'); panel.classList.toggle('light', !mixed && lightColor(current)); panel.classList.toggle('mixed', mixed);
          panel.querySelector('output').textContent = mixed ? tr('common.mixed') : current.toUpperCase();
        }
        const grid = panel.querySelector('.shape-picker');
        if (grid) grid.innerHTML = shapeTiles(shapes(), trigger.dataset.currentShape);
        const fontList = panel.querySelector('.field-font-list');
        optionSearch = '';
        if (fontList) {
          fontList.innerHTML = fontOptions(fonts(), trigger.dataset.currentFont, hasFont);
        }
        open(trigger, panel);
        return;
      }
      const preset = ev.target.closest('[data-angle-value]');
      if (preset) {
        const panel = preset.closest('.field-popover');
        previewAngle(panel, +preset.dataset.angleValue);
        panel.hidePopover();
        triggerFor(panel).focus();
        return;
      }
      const delta = ev.target.closest('[data-number-delta]');
      if (delta) {
        const input = delta.closest('.field-number').querySelector('input'), by = +delta.dataset.numberDelta * (ev.shiftKey ? 10 : 1);
        // a control with its own handler (a form of properties) takes the step with field-step
        if (input.dispatchEvent(new CustomEvent('field-step', { detail: by, bubbles: true, cancelable: true }))) step?.(input, by);
        return;
      }
      const shape = ev.target.closest('.shape-picker [data-shape]');
      if (shape) {
        const panel = shape.closest('.field-popover');
        panel.hidePopover();
        triggerFor(panel).focus();
        chooseShape(shape.dataset.shape);
        return;
      }
      const option = ev.target.closest('[data-field-choice], [data-palette-color], [data-font-choice]');
      if (!option) return;
      const panel = option.closest('.field-popover'), anchor = triggerFor(panel);
      panel.hidePopover();
      anchor.focus();
      if (option.hasAttribute('data-field-choice')) {
        const select = anchor.previousElementSibling;
        select.value = option.dataset.fieldChoice;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        const palette = option.closest('[data-palette-key]');
        const key = option.hasAttribute('data-font-choice') ? anchor.dataset.k : palette.dataset.paletteKey;
        const value = option.dataset.paletteColor ?? option.dataset.fontChoice;
        // a control with its own handler (a form of properties) takes the colour with field-color
        if (!palette || palette.dispatchEvent(new CustomEvent('field-color', { detail: { key, value }, bubbles: true, cancelable: true })))
          choose?.(key, value, palette?.dataset.paletteBinding ?? 'k');
      }
    });
    root.addEventListener('pointerover', (ev) => {
      const color = ev.target.closest('[data-palette-color]');
      if (color) color.closest('.field-popover').querySelector('output').textContent = color.dataset.paletteColor.toUpperCase();
    });
    root.addEventListener('keydown', (ev) => {
      if (['Enter', ' '].includes(ev.key) && !ev.metaKey && !ev.ctrlKey &&
        ev.target.matches('button[data-number-delta], .field-list button')) {
        ev.stopPropagation(); // Keep native button activation; the canvas also binds Enter and Space.
        return;
      }
      const panel = ev.target.closest('.field-popover') || ev.target.closest('[data-field-trigger]')?.nextElementSibling;
      const shapeTrigger = ev.target.matches('button.field-shape');
      const shapeTile = ev.target.matches('.shape-picker [data-shape]');
      const fontTrigger = ev.target.matches('button.field-font');
      const choiceTrigger = ev.target.matches('button.field-preview');
      const choiceOption = ev.target.matches('[data-field-choice]:not(:disabled)');
      const fontOption = ev.target.matches('[data-font-choice]');
      if ((shapeTrigger || shapeTile || fontTrigger || fontOption || choiceTrigger || choiceOption) && ['Enter', ' '].includes(ev.key)
        || (shapeTrigger || fontTrigger || choiceTrigger) && ['ArrowDown', 'ArrowUp'].includes(ev.key) && !panel?.matches(':popover-open')) {
        ev.target.click();
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      if (!panel?.matches(':popover-open')) return;
      if (ev.key === 'Escape' || ev.key === 'Tab') {
        cancelAngle = ev.key === 'Escape' && !!groupFor(panel);
        panel.hidePopover();
        triggerFor(panel).focus();
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); }
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key) && shapeTile) {
        const tiles = [...panel.querySelectorAll('[data-shape]')];
        const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 }[ev.key];
        const index = tiles.indexOf(ev.target) + move;
        tiles[index]?.focus();
        ev.preventDefault();
        ev.stopPropagation();
      } else if (['ArrowLeft', 'ArrowRight'].includes(ev.key) && ev.target.matches('[data-angle-value]')) {
        const presets = [...panel.querySelectorAll('[data-angle-value]')];
        const index = presets.indexOf(ev.target) + (ev.key === 'ArrowRight' ? 1 : -1);
        presets[(index + presets.length) % presets.length].focus();
        ev.preventDefault();
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key) && (choiceOption || fontOption)) {
        const options = [...panel.querySelectorAll('.field-option:not(:disabled)')];
        const index = ev.key === 'Home' ? 0 : ev.key === 'End' ? options.length - 1
          : (options.indexOf(ev.target) + (ev.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[index].focus();
        ev.preventDefault();
        ev.stopPropagation();
      } else if ((fontOption || choiceOption) && ev.key.length === 1 && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
        const letter = ev.key.toLocaleLowerCase();
        optionSearch = ev.timeStamp - lastOptionKey > 650 ? letter : optionSearch + letter;
        lastOptionKey = ev.timeStamp;
        const match = [...panel.querySelectorAll('.field-option:not(:disabled)')].find(button =>
          (button.dataset.fontChoice ?? button.textContent.trim()).toLocaleLowerCase().startsWith(optionSearch));
        match?.focus();
        ev.preventDefault();
        ev.stopPropagation();
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)
        && ev.target.matches('[data-palette-color]')) {
        const choices = [...panel.querySelectorAll('[data-palette-color]')];
        const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[ev.key];
        const index = Math.max(0, Math.min(choices.length - 1, choices.indexOf(ev.target) + move));
        choices[index].focus();
        const color = choices[index].dataset.paletteColor;
        if (color) panel.querySelector('output').textContent = color.toUpperCase();
        ev.preventDefault();
      }
    }, true);
    scroll?.addEventListener('scroll', () => {
      if (scroll.scrollTop !== scrollAtOpen) closePopover(root);
    });
    window.addEventListener('resize', () => closePopover(root));
    // closed by a choice made in it, not by a press outside: the next click on its field opens it again
    root.addEventListener('click', ev => { const panel = ev.target.closest('.field-popover'); if (panel) panel._closedAt = 0; });
  }

  /* ---------- values typed by people ---------- */
  // Numbers as people type them: "3,5" and "3.5".
  const parseNum = (s) => { const t = String(s ?? '').trim().replace(/\s/g, ''); if (!t) return null; const v = +t.replace(',', '.'); return Number.isFinite(v) ? v : null; };
  const showNum = (v) => v === null || v === undefined || v === '' ? '' : (I18n.lang === 'it' ? String(v).replace('.', ',') : String(v));

  /* ---------- the properties ---------- */
  // Labels, value labels and validation of a declared property come from js/computed.js (Computed.propLabel,
  // valueLabel, validValue, columnLabel), which reads the declarations.
  // A form for the declared properties. get(name) gives the value, set(name, value, live) stores it
  // (live: while a slider moves, so that the caller can make a single undo step of the gesture).
  function form(o, schema, get, set, inspectorKind) {
    const box = h('<div class="computed-props"></div>');
    if (!schema) { box.append(h(`<p class="hint">${esc(tr('computed.readingSchema'))}</p>`)); return box; }
    if (schema.error) box.append(h(`<p class="uml-warning">${esc(schema.error)}</p>`));
    if (!schema.props.length) { if (!schema.error) box.append(h(`<p class="hint">${esc(tr('computed.noProps'))}</p>`)); return box; }
    for (const d of schema.props) {
      const label = Computed.propLabel(o, d), v = get(d);
      const row = h(`<div class="irow" data-prop="${esc(d.name)}"><span class="ilabel" title="${esc(d.name)}">${esc(label)}</span><span class="ictl"></span></div>`);
      const ctl = row.lastElementChild;
      const field = (type, params) => inspectorControl({
        type, property: d.name, label, params: { binding: 'prop-input', ...params },
      });
      const step = Number.isFinite(+d.step) && +d.step > 0 ? +d.step : d.type === 'integer' ? 1 : d.type === 'angle' ? 1 : null;
      if (d.type === 'boolean') {
        // consecutive yes/no properties are one group of checkboxes, each with its name beside it (checkbox/group)
        const previous = box.lastElementChild?.matches?.('[data-bool-group]') ? box.lastElementChild : null;
        const c = h(check(d.name, label, 'prop-input', { checked: !!v, group: true }));
        c.querySelector('input').addEventListener('change', (e) => set(d, e.target.checked, false));
        c.dataset.prop = d.name; c.title = d.name;
        if (previous) { previous.querySelector('.field-check-group').append(c); continue; }
        row.dataset.boolGroup = ''; delete row.dataset.prop;
        row.firstElementChild.textContent = tr('ins.options'); row.firstElementChild.removeAttribute('title');
        const group = h(`<div class="field-check-group" role="group" aria-label="${esc(tr('ins.options'))}"></div>`);
        group.append(c); ctl.append(group);
      } else if (d.type === 'enum') {
        const template = document.createElement('template');
        template.innerHTML = field('select/text', {
          options: (d.values || []).map((value, i) => [i, Computed.valueLabel(o, d, value, i)]), separators: false,
          popupId: `field-choice-${inspectorKind || 'editor'}-prop-${d.name}`,
        });
        ctl.append(template.content);
        const sel = ctl.querySelector('select');
        const index = d.values?.indexOf(v) ?? -1;
        if (index >= 0) sel.value = String(index);
        updateSelectPreview(sel);
        sel.addEventListener('change', () => set(d, d.values[+sel.value], false));
      } else if (d.type === 'color' && !inspectorKind) { // outside the inspector (the script editor): the system's picker
        const c = h(`<span class="computed-color">${colorInput(` aria-label="${esc(label)}"`, /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000')}</span>`);
        c.firstElementChild.addEventListener('change', e => set(d, e.target.value, false));
        ctl.append(c);
      } else if (d.type === 'color') {
        // the colour of the catalogue, with the document palette (§4.5)
        const c = h(`<span class="computed-color">${inspectorControl({ type: 'color', property: d.name, label, params: { binding: 'prop-input', palette: 'document', ariaLabel: label } })}</span>`);
        const trigger = c.querySelector('button'), palette = c.querySelector('[data-palette-key]');
        const showColor = value => { const hex = /^#[0-9a-f]{6}$/i.test(value || '') ? value : ''; trigger.style.setProperty('--sample', hex || '#000000'); palette.dataset.value = hex; trigger.setAttribute('aria-label', `${label}: ${hex || '—'}`); };
        showColor(v);
        c.addEventListener('field-color', e => { e.preventDefault(); showColor(e.detail.value); set(d, e.detail.value, false); });
        ctl.append(c);
      } else if (d.type === 'date') {
        const template = document.createElement('template');
        template.innerHTML = field('text+format', { format: 'date', ariaLabel: label, placeholder: tr('ins.datePlaceholder') });
        ctl.append(template.content);
        const input = ctl.querySelector('input'); input.value = v ?? '';
        input.addEventListener('change', () => set(d, input.value, false));
      } else if (d.type === 'text') {
        const template = document.createElement('template');
        template.innerHTML = field('text', { ariaLabel: label });
        ctl.append(template.content);
        const input = ctl.querySelector('input'); input.value = v ?? '';
        input.addEventListener('change', () => set(d, input.value, false));
      } else if (!inspectorKind) { // outside the inspector (the script editor): a plain number
        const num = h(`<input class="field" type="text" inputmode="decimal" aria-label="${esc(label)}" value="${esc(showNum(v))}">`);
        num.addEventListener('change', () => { const n = Computed.validValue(d, parseNum(num.value)); if (n === undefined) { num.value = showNum(get(d)); return; } num.value = showNum(n); set(d, n, false); });
        ctl.append(num);
      } else { // number, integer, angle: the number of the catalogue, with its slider when the script gives a range
        const hasRange = Number.isFinite(+d.min) && Number.isFinite(+d.max);
        const unit = d.type === 'angle' ? '°' : '';
        const template = document.createElement('template');
        template.innerHTML = field(hasRange ? 'number/single+slider' : 'number/single', {
          unit, ariaLabel: label, step: step || 'any', ...(Number.isFinite(+d.min) ? { min: +d.min } : {}), ...(Number.isFinite(+d.max) ? { max: +d.max } : {}),
          ...(hasRange ? { popupLabel: label } : {}),
        });
        ctl.append(template.content);
        const num = ctl.querySelector('input[type="number"]'), range = ctl.querySelector('input[type="range"]');
        const show = x => { num.value = x == null ? '' : String(x); if (range) range.value = x ?? +d.min; };
        let kept = v; // the value stored last: the same value again (Enter, then the blur) is no new step
        const store = (x, live) => { const n = Computed.validValue(d, x); if (n === undefined) { show(get(d)); return; } show(n); if (!live && n === kept) return; if (!live) kept = n; set(d, n, live); };
        show(v);
        num.addEventListener('change', () => store(parseNum(num.value), false));
        num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); });
        num.addEventListener('field-step', e => { e.preventDefault(); store((Number(get(d)) || 0) + e.detail * (step || 1), false); });
        range?.addEventListener('input', () => store(+range.value, true));
        range?.addEventListener('change', () => store(+range.value, false));
      }
      box.append(row);
    }
    return box;
  }

  /* ---------- the data table ---------- */
  // cols: [{name, type}], rows: arrays in the order of cols. change(cols, rows) stores both.
  // fixed: how many columns (the first ones) the script declares; extra: the type of the columns that may be added
  // (null: any, when the script declares none).
  // The cell Tab moves to: a change commits and redraws the inspector, so the table puts the focus back there.
  let refocus = null;
  function table(o, cols, rows, fixed, change, extra = null) {
    const free = !fixed || !!extra; // columns can be added
    const box = h(`<div class="computed-data"></div>`);
    const draw = () => {
      box.textContent = '';
      const table = h(`<table class="computed-table"><thead><tr></tr></thead><tbody></tbody></table>`);
      const head = table.tHead.rows[0], body = table.tBodies[0];
      cols.forEach((c, ci) => {
        const th = document.createElement('th');
        if (ci < fixed) th.textContent = Computed.columnLabel(o, c);
        else {
          const name = h(`<input class="field" type="text" value="${esc(c.name)}" spellcheck="false" aria-label="${esc(tr('computed.columnName'))}" data-col-name="${ci}">`);
          name.addEventListener('change', () => { const n = name.value.trim(); if (!n || cols.some((x, i) => i !== ci && x.name === n)) { name.value = c.name; return; } cols = cols.map((x, i) => i === ci ? { ...x, name: n } : x); commit(); });
          const kind = extra ? null : h(`<select class="popup" aria-label="${esc(tr('computed.columnType'))}">${['text', 'number'].map(t => `<option value="${t}"${c.type === t ? ' selected' : ''}>${esc(tr('computed.colType.' + t))}</option>`).join('')}</select>`);
          kind?.addEventListener('change', () => { cols = cols.map((x, i) => i === ci ? { ...x, type: kind.value } : x); rows = rows.map(r => r.map((v, i) => i === ci ? convert(v, kind.value) : v)); commit(); });
          const del = h(`<button type="button" class="computed-x" title="${esc(tr('computed.removeColumn'))}" aria-label="${esc(tr('computed.removeColumn'))}">×</button>`);
          del.addEventListener('click', () => { cols = cols.filter((_, i) => i !== ci); rows = rows.map(r => r.filter((_, i) => i !== ci)); commit(); });
          th.append(...[name, kind, del].filter(Boolean));
        }
        head.append(th);
      });
      head.append(document.createElement('th'));
      rows.forEach((r, ri) => {
        const tr_ = document.createElement('tr');
        cols.forEach((c, ci) => {
          const td = document.createElement('td');
          const input = h(`<input class="field" type="text" spellcheck="false"${c.type === 'number' ? ' inputmode="decimal"' : ''} data-cell="${ri}:${ci}">`);
          input.value = c.type === 'number' ? showNum(r[ci]) : r[ci] ?? '';
          input.addEventListener('change', () => { const v = convert(input.value, c.type); rows[ri][ci] = v; if (c.type === 'number') input.value = showNum(v); commit(); });
          input.addEventListener('focus', () => { refocus = null; });
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') { const all = [...box.querySelectorAll('[data-cell]')], k = all.indexOf(input) + (e.shiftKey ? -1 : 1); refocus = all[k] ? all[k].dataset.cell : null; }
            if (e.key === 'Enter') { e.preventDefault(); const next = box.querySelector(`[data-cell="${ri + 1}:${ci}"]`); if (next) next.focus(); else input.blur(); } });
          input.addEventListener('paste', (e) => {
            const text = e.clipboardData?.getData('text/plain') || '';
            if (!/[\t\n]/.test(text)) return;
            e.preventDefault();
            paste(text, ri, ci);
          });
          td.append(input); tr_.append(td);
        });
        const td = document.createElement('td');
        const del = h(`<button type="button" class="computed-x" title="${esc(tr('computed.removeRow'))}" aria-label="${esc(tr('computed.removeRow'))}" data-remove-row="${ri}">×</button>`);
        del.addEventListener('click', () => { rows.splice(ri, 1); commit(); });
        td.append(del); tr_.append(td);
        body.append(tr_);
      });
      const bar = h(`<div class="computed-data-bar"><button type="button" class="push" data-add-row>${esc(tr('computed.addRow'))}</button>${free ? `<button type="button" class="push" data-add-col>${esc(tr(extra ? 'computed.addSeries' : 'computed.addColumn'))}</button>` : ''}<span class="hint">${esc(tr('computed.pasteHint'))}</span></div>`);
      bar.querySelector('[data-add-row]').addEventListener('click', () => { rows.push(cols.map(() => null)); commit(); box.querySelector(`[data-cell="${rows.length - 1}:0"]`)?.focus(); });
      bar.querySelector('[data-add-col]')?.addEventListener('click', () => {
        const base = extra ? tr('computed.seriesName') : 'col';
        let n = cols.length - fixed + 1; while (cols.some(c => c.name === base + ' ' + n || c.name === base + n)) n++;
        const name = extra ? base + ' ' + n : base + n;
        cols = [...cols, { name, type: extra || 'text' }]; rows = rows.map(r => [...r, null]); commit();
      });
      box.append(cols.length ? table : h(`<p class="hint">${esc(tr('computed.noColumns'))}</p>`), bar);
      if (refocus) { const want = refocus; requestAnimationFrame(() => { if (refocus !== want || !box.isConnected) return; const el = box.querySelector(`[data-cell="${want}"]`); refocus = null; if (el && document.activeElement !== el) { el.focus(); el.select?.(); } }); }
    };
    const convert = (v, type) => type === 'number' ? (typeof v === 'number' ? v : parseNum(v)) : (v === null || v === undefined ? null : String(v));
    // Text from a spreadsheet or a CSV file: tabs, or ";" / "," between cells. A first line with the column names is skipped.
    function paste(text, r0, c0) {
      const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
      const sep = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ',';
      let cells = lines.map(l => l.split(sep).map(x => x.trim().replace(/^"(.*)"$/, '$1')));
      const names = cols.map(c => c.name.toLowerCase()), shown = cols.map(c => Computed.columnLabel(o, c).toLowerCase());
      if (cells.length > 1 && cells[0].every((x, i) => !x || names[c0 + i] === x.toLowerCase() || shown[c0 + i] === x.toLowerCase())) cells = cells.slice(1);
      cells.forEach((line, i) => {
        const ri = r0 + i;
        while (rows.length <= ri) rows.push(cols.map(() => null));
        line.forEach((x, j) => { const ci = c0 + j; if (ci < cols.length) rows[ri][ci] = convert(x, cols[ci].type); });
      });
      commit();
    }
    function commit() { change(cols, rows); draw(); }
    rows = rows.map(r => cols.map((_, i) => r[i] ?? null));
    draw();
    return box;
  }

  function arrowPreview(kind, property) {
    const tail = property === 'tail';
    const tip = { x: tail ? 8 : 48, y: 14 }, from = { x: tail ? 48 : 8, y: 14 };
    return `<svg width="36" height="16" viewBox="0 0 56 28" aria-hidden="true"><path d="M8 14 H48" fill="none" stroke="currentColor" stroke-width="1.5"/>${Render.arrowHead(kind, tip, from, 1.5, 'currentColor', 1)}</svg>`;
  }

  // Inspector declarations name a control and its model property. The binding is the
  // data attribute used by the inspector's existing change and refresh handlers.
  const unitMarkup = unit => unit === 'length' ? '<i data-len-unit>pt</i>' : unit === 'px/length' ? 'px/<i data-len-unit>pt</i>' : esc(unit);
  const attrs = values => Object.entries(values ?? {}).map(([name, value]) => ` ${name}="${esc(value)}"`).join('');
  const numberAttrs = p => [
    p.unit === 'length' ? 'data-len' : '',
    p.min != null ? `min="${esc(p.min)}"` : '',
    p.max != null ? `max="${esc(p.max)}"` : '',
    p.ariaLabel ? fieldLabel(p.ariaLabel) : '',
  ].filter(Boolean).join(' ');
  const command = (property, p) => `<button type="button" class="${p.className ?? 'push'}" data-${p.binding ?? 'cmd'}="${esc(property)}"${ruleAttrs(p)}${attrs(p.attrs)}${p.title ? I18n.attr('title', p.title) : ''}${p.ariaLabel ? ' ' + fieldLabel(p.ariaLabel) : ''}>${p.icon ? Icons[p.icon] : ''}${p.text ? `<span${lab(p.text)}</span>` : ''}</button>`;
  const pairControl = (keys, p, sliders) => numberPair(
    [keys[0], ...p.first], [keys[1], ...p.second], p.linkLabel, p.binding, p.linkVariant, sliders);
  const twoButtons = (keys, actions) => `<span class="field-actions">${keys.map((key, index) => command(key, actions[index])).join('')}</span>`;
  const fileField = (key, p) => `<span class="field-file" data-file-property="${esc(key)}" data-file-types="${esc(JSON.stringify(p.types))}">
    <span class="field-file-info" data-file-info><img alt="" data-file-preview hidden><span data-file-name></span></span>
    ${twoButtons([p.choose.property, p.remove.property], [p.choose, p.remove])}
    <small data-file-error role="status" hidden></small>
  </span>`;
  // Text (§4.18): one line, with an optional format (url, email, id) and maximum length; or several lines that grow
  // from rows[0] to rows[1], optionally monospaced, with a rule per line and a syntax reminder.
  let textId = 0;
  const lineChecks = new Map();
  const textPlaceholder = p => (p.placeholder ? ` placeholder="${esc(p.placeholder)}"` : '') + (p.placeholderKey ? I18n.attr('placeholder', p.placeholderKey) : '');
  function textLine(key, p) {
    const id = `field-text-${++textId}`;
    return `<span class="field-text${p.format ? ' field-text-format' : ''}"><input class="field" type="text" data-${p.binding ?? 'k'}="${esc(key)}"${textPlaceholder(p)}${p.ariaLabel ? ' ' + fieldLabel(p.ariaLabel) : ''}${p.maxLength ? ` maxlength="${+p.maxLength}"` : ''}${p.format ? ` data-format="${esc(p.format)}"` : ''} aria-describedby="${id}"${attrs(p.attrs)}>`
      + (p.maxLength ? '<span class="field-text-count" data-text-count aria-hidden="true" hidden></span>' : '')
      + (p.format === 'url' ? `<button type="button" class="field-text-open" data-text-open hidden ${fieldLabel('ins.openLink')}${I18n.attr('title', 'ins.openLink')}><span class="ms" aria-hidden="true">open_in_new</span></button>` : '')
      + `</span><small class="field-text-error" id="${id}" data-text-error role="alert" hidden></small>`;
  }
  function textMulti(key, p) {
    const id = `field-text-${++textId}`, [min, max] = p.rows ?? [3, 10];
    if (p.lineCheck) lineChecks.set(`${p.binding ?? 'k'}:${key}`, p.lineCheck);
    const syntax = p.syntax ? `<p class="hint field-syntax-row"><span${lab(p.help ?? 'ins.oneEntryPerLine')}</span> <button type="button" class="field-syntax" data-syntax aria-expanded="false"><span class="ms" aria-hidden="true">info</span><span${lab('ins.syntax')}</span></button></p>
      <div class="field-syntax-pop" data-syntax-pop hidden><dl>${p.syntax.map(([name, example]) => `<dt${lab(name)}</dt><dd><code>${esc(example)}</code></dd>`).join('')}</dl></div>` : '';
    return `<span class="field-multi-wrap${p.mono ? ' mono' : ''}"><span class="field-multi-marks" data-multi-marks aria-hidden="true"></span><textarea class="field area field-multi ${esc(p.className ?? '')}" data-${p.binding ?? 'k'}="${esc(key)}" rows="${min}" data-rows-min="${min}" data-rows-max="${max}"${p.lineCheck ? ` data-line-check="${esc(`${p.binding ?? 'k'}:${key}`)}"` : ''}${textPlaceholder(p)}${p.ariaLabel ? ' ' + fieldLabel(p.ariaLabel) : ''} aria-describedby="${id}" spellcheck="${p.mono ? 'false' : 'true'}"${attrs(p.attrs)}></textarea></span><small class="field-text-error" id="${id}" data-text-error role="alert" hidden></small>${syntax}`;
  }
  const FORMATS = {
    url: value => { try { const u = new URL(value); return /^(https?|mailto|ftp):$/.test(u.protocol) && (u.protocol === 'mailto:' || !!u.hostname && u.hostname.includes('.')); } catch { return false; } },
    email: value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    id: value => /^[A-Za-z_][A-Za-z0-9_]*$/.test(value),
    date: value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')),
  };
  function textError(el, message) {
    const box = el.closest('.field-text, .field-multi-wrap'), error = box?.nextElementSibling;
    el.setAttribute('aria-invalid', message ? 'true' : 'false');
    box?.classList.toggle('invalid', !!message);
    if (error?.matches('[data-text-error]')) { error.hidden = !message; error.textContent = message || ''; }
  }
  function growMulti(el) {
    const line = 16, pad = 12, min = +el.dataset.rowsMin || 3, max = +el.dataset.rowsMax || 10;
    el.style.height = 'auto';
    el.style.height = Math.max(min * line + pad, Math.min(max * line + pad, el.scrollHeight)) + 'px';
    el.style.overflowY = el.scrollHeight > max * line + pad ? 'auto' : 'hidden';
  }
  function markLines(el, bad) {
    const marks = el.parentElement.querySelector('[data-multi-marks]'); if (!marks) return;
    marks.innerHTML = bad.size ? el.value.split('\n').map((line, i) => `<span class="${bad.has(i) ? 'bad' : ''}">${esc(line) || ' '}</span>`).join('') : '';
    marks.scrollTop = el.scrollTop;
  }
  function textCount(el) {
    const count = el.parentElement.querySelector('[data-text-count]'); if (!count) return;
    const max = +el.maxLength, n = el.value.length;
    count.hidden = !(document.activeElement === el && n >= max * 0.8);
    count.textContent = `${n}/${max}`;
  }
  function textOpen(el) {
    const open = el.parentElement.querySelector('[data-text-open]'); if (open) open.hidden = !FORMATS.url(el.value);
  }
  // Show a value in a text control (§4.18): «Misto» for different texts, the count, the open button, the height.
  function setText(el, value) {
    // a text with wrong lines keeps them while the drawing has only the right ones (§4.18)
    if (el._validValue !== undefined) { if (String(value ?? '') === el._validValue) return; delete el._validValue; markLines(el, new Set()); textError(el, ''); }
    if (el.dataset.placeholder0 === undefined) el.dataset.placeholder0 = el.getAttribute('placeholder') ?? '';
    const mixed = value === '__mixed__';
    el.value = mixed || value == null ? '' : String(value);
    el.setAttribute('placeholder', mixed ? tr('common.mixed') : el.dataset.placeholder0);
    el.classList.toggle('mixed', mixed);
    if (el.matches('textarea.field-multi')) growMulti(el);
    if (el.dataset.format === 'url') textOpen(el);
  }
  // The behaviour of every text control inside root: Esc restores, Enter or ⌘Enter confirm, the format and the rule
  // per line are checked before the change reaches the inspector (a wrong text is not applied and keeps the focus).
  function bindText(root) {
    root.addEventListener('focusin', e => { const el = e.target; if (el.matches?.('.field-text input, textarea.field-multi')) { if (el._keepBefore) el._keepBefore = false; else el._textBefore = el.value; if (el.maxLength > 0) textCount(el); } });
    root.addEventListener('focusout', e => { const el = e.target; if (el.matches?.('.field-text input') && el.maxLength > 0) textCount(el); });
    root.addEventListener('input', e => {
      const el = e.target;
      if (el.matches?.('textarea.field-multi')) { growMulti(el); markLines(el, new Set()); textError(el, ''); }
      if (el.matches?.('.field-text input')) { if (el.maxLength > 0) textCount(el); if (el.dataset.format === 'url') textOpen(el); }
    });
    root.addEventListener('scroll', e => { const el = e.target; if (el.matches?.('textarea.field-multi')) { const m = el.parentElement.querySelector('[data-multi-marks]'); if (m) m.scrollTop = el.scrollTop; } }, true);
    root.addEventListener('keydown', e => {
      const el = e.target; if (!el.matches?.('.field-text input, textarea.field-multi')) return;
      if (e.key === 'Escape' && el._textBefore !== undefined && el.value !== el._textBefore) {
        e.preventDefault(); e.stopPropagation(); el.value = el._textBefore; textError(el, ''); markLines(el, new Set());
        if (el.matches('textarea')) growMulti(el);
      } else if (e.key === 'Enter' && (el.matches('input') || e.metaKey || e.ctrlKey)) { e.preventDefault(); el.blur(); }
    });
    root.addEventListener('change', e => {
      const el = e.target;
      if (el.matches?.('.field-text input[data-format]')) {
        const format = el.dataset.format;
        let value = el.value.trim();
        if (format === 'url' && value && !/^[a-z][a-z0-9+.-]*:/i.test(value)) value = 'https://' + value;
        if (value && FORMATS[format] && !FORMATS[format](value)) {
          e.stopImmediatePropagation();
          textError(el, tr('ins.format.' + format));
          el._keepBefore = true; el.focus(); // back to the field: Esc still restores the value before the edit
          return;
        }
        el.value = value; textError(el, ''); if (format === 'url') textOpen(el);
      }
      if (el.matches?.('textarea[data-line-check]')) {
        const rule = lineChecks.get(el.dataset.lineCheck);
        const lines = el.value.split('\n'), bad = new Map();
        if (rule) lines.forEach((line, i) => { const why = line.trim() ? rule(line, el) : ''; if (why) bad.set(i, why); });
        markLines(el, new Set(bad.keys()));
        if (bad.size) {
          const [first, why] = [...bad][0];
          textError(el, tr('ins.lineError', { n: first + 1, why }) + (bad.size > 1 ? ' ' + tr('ins.lineErrorMore', { n: bad.size - 1 }) : ''));
          el._validValue = lines.filter((line, i) => !bad.has(i)).join('\n'); // the right lines are applied anyway
        } else { textError(el, ''); delete el._validValue; }
      }
    }, true);
    root.addEventListener('click', e => {
      const syntax = e.target.closest?.('[data-syntax]');
      if (syntax) {
        const pop = syntax.closest('.field-syntax-row').nextElementSibling, open = syntax.getAttribute('aria-expanded') !== 'true';
        syntax.setAttribute('aria-expanded', String(open)); pop.hidden = !open; syntax.classList.toggle('on', open);
        return;
      }
      const open = e.target.closest?.('[data-text-open]');
      if (open) { const url = open.parentElement.querySelector('input').value; if (window.native?.openExternal) native.openExternal(url); else window.open(url, '_blank', 'noopener'); }
    });
  }

  const segmented = (key, p, icons = false) => {
    const keyboard = icons || p.text || p.action;
    const variant = icons ? ' field-icon-segments' : p.text ? ' field-text-segments' : '';
    const activeIndex = p.options.findIndex(([value]) => p.value !== undefined && String(p.value) === String(value));
    return `<span class="seg${variant}" data-seg-${p.binding ?? 'k'}="${esc(key)}"${attrs(p.attrs)}${keyboard ? ' role="group" data-keyboard-segments' : ''}${keyboard && p.ariaLabel ? ' ' + fieldLabel(p.ariaLabel) : ''}>${p.options.map(([value, name, title, accessibleName], index) =>
      `<button type="button" class="${index === activeIndex ? 'on' : ''}" data-v="${esc(value)}"${p.optionBinding ? ` data-${p.optionBinding}="${esc(value)}"` : ''}${p.action ? ` data-${p.action}="${esc(key)}:${esc(value)}"` : ''}${I18n.has(title) ? I18n.attr('title', title) : ` title="${esc(title)}"`}${icons || accessibleName ? ' ' + fieldLabel(accessibleName ?? title) : ''}${keyboard ? ` aria-pressed="${index === activeIndex}" tabindex="${index === Math.max(0, activeIndex) ? 0 : -1}"` : ''}>${p.preview ? p.preview(value) : p.text ? '' : Icons[name] || name}${p.text || p.showText ? `<span${lab(name)}</span>` : ''}</button>`
    ).join('')}</span>`;
  };
  function setSegmentedValue(group, value) {
    const buttons = [...group.querySelectorAll('button[data-v]')];
    const active = buttons.find(button => button.dataset.v === value);
    const tab = active && !active.disabled ? active : buttons.find(button => !button.disabled);
    for (const button of buttons) {
      button.classList.toggle('on', button === active);
      button.setAttribute('aria-pressed', String(button === active));
      button.tabIndex = button === tab ? 0 : -1;
    }
  }

  const singleNumber = (key, p) => `<span class="num field-single"><input type="number" step="${p.step ?? 'any'}" data-${p.binding ?? 'k'}="${esc(key)}" ${numberAttrs(p)}${attrs(p.attrs)}><span class="unit">${unitMarkup(p.unit)}</span></span>`;
  const checkboxGroup = (key, p) => `<div class="field-check-group" role="group" ${fieldLabel(p.ariaLabel)}>${p.items.map(item =>
    check(item.property, item.text, item.binding ?? p.binding, { ...item, group: true })).join('')}</div>`;

  const listField = (key, p) => `<span class="field-list" data-field-list="${esc(key)}">
    ${p.columns ? `<span class="field-list-labels" aria-hidden="true">${p.columns.map(column => `<span${lab(column.label)}</span>`).join('')}</span>` : ''}
    <span class="field-list-items" data-list-items role="list" ${fieldLabel(p.ariaLabel)}></span>
    <span class="field-list-add">${(p.inputs ?? (p.input ? [{ ...p.input, label: p.ariaLabel }] : [])).map(inspectorControl).join('')}${inspectorControl(p.add)}</span>
    ${p.suggestions ? `<datalist id="${esc(p.suggestions)}"></datalist>` : ''}
  </span>`;

  function setListItems(list, values, { removeBinding, removeLabel, disabled, columns, owner, focusIndex }) {
    const items = list.querySelector('[data-list-items]');
    const shape = JSON.stringify([I18n.lang, owner, values.length, disabled]);
    const key = JSON.stringify([shape, values]);
    if (columns && items._shape === shape && items._key !== key) {
      // Reuse editable rows while changing their values so Tab and the caret keep working.
      for (const [index, row] of [...items.children].entries()) {
        row.querySelectorAll('input').forEach((input, column) => {
          const value = String(values[index]?.[columns[column].property] ?? '');
          if (input.value !== value && (input !== document.activeElement || !input._typing)) input.value = value;
        });
        row.querySelector('button').setAttribute('aria-label', removeLabel(values[index], index));
      }
      items._key = key;
    }
    if (items._key !== key) {
      const buttons = [...items.querySelectorAll('button')], active = document.activeElement;
      const index = buttons.indexOf(active);
      const activeValue = index < 0 ? undefined : active.getAttribute(`data-${removeBinding}`);
      items.innerHTML = values.map((value, row) => `<span class="field-list-item" role="listitem" data-list-index="${row}">
        ${columns ? columns.map(column => inspectorControl({
          type: column.type ?? 'text', label: column.label, property: column.property,
          params: { binding: 'list-column', placeholderKey: column.label, ...column.params,
            attrs: { ...column.params?.attrs, value: value?.[column.property] ?? '', ...(disabled ? { disabled: '' } : {}) } },
        })).join('') : `<span class="field-list-value">${esc(value)}</span>`}
        ${command(columns ? row : value, { binding: removeBinding, className: 'field-step', text: '×', ariaLabel: removeLabel(value, row),
          attrs: disabled ? { disabled: '' } : {} })}
      </span>`).join('');
      items._key = key;
      items._shape = shape;
      if (index >= 0 && !disabled && focusIndex == null) {
        const current = [...items.querySelectorAll('button')];
        (current.find(button => button.getAttribute(`data-${removeBinding}`) === activeValue)
          || current[index] || list.querySelector('.field-list-add input, .field-list-add button'))?.focus({ preventScroll: true });
      }
    }
    if (focusIndex != null && !disabled) (items.children[focusIndex]?.querySelector('input')
      || list.querySelector('.field-list-add button'))?.focus();
  }

  let dateId = 0;
  const dateField = (key, p) => {
    const id = 'inspector-date-error-' + ++dateId;
    const picker = typeof HTMLInputElement.prototype.showPicker === 'function';
    const options = { min: p.min, max: p.max, 'data-date-min-message': p.minMessage, 'data-date-max-message': p.maxMessage, ...p.attrs };
    const limits = Object.fromEntries(Object.entries(options).filter(([, value]) => value != null));
    return `<span class="field-date"${p.mixed ? ' data-date-mixed' : ''}>
      <span class="field-date-surface${picker ? ' has-calendar-button' : ''}">
        <input type="date" data-date-input data-${p.binding ?? 'k'}="${esc(key)}"${p.optional ? ' data-date-optional' : ''}${p.disabled ? ' disabled' : ''}
          ${fieldLabel(p.ariaLabel)} aria-describedby="${id}"${p.mixed ? I18n.attr('aria-description', 'common.mixed') : ''}${attrs(limits)}>
        <span class="field-date-mixed" aria-hidden="true"${lab('common.mixed')}</span>
        ${picker ? `<button type="button" class="field-date-calendar" data-date-calendar${p.disabled ? ' disabled' : ''} ${fieldLabel('ins.openCalendar', { what: tr(p.ariaLabel) })}><span aria-hidden="true">${Icons.calendar}</span></button>` : ''}
      </span>
      <small id="${id}" class="field-date-error" data-date-error role="alert" hidden></small>
    </span>`;
  };

  const dateDrafts = new WeakSet();
  const dateControl = input => input.closest('.field-date');
  function showDateError(input, message = '') {
    const feedback = dateControl(input).querySelector('[data-date-error]');
    feedback.textContent = message;
    feedback.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  function syncDate(input, value) {
    if (!input || input.defaultValue === value) return;
    input.defaultValue = input.value = value;
    dateDrafts.delete(input);
    showDateError(input);
  }
  function bindDates(root, setValue) {
    const format = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString(I18n.locale, { timeZone: 'UTC' });
    const restore = input => {
      dateDrafts.delete(input);
      input.value = input.defaultValue;
      showDateError(input);
    };
    const commit = input => {
      const { badInput, rangeUnderflow, rangeOverflow } = input.validity;
      const { dateMinMessage, dateMaxMessage } = input.dataset;
      const message = badInput ? tr('ins.invalidDate')
        : rangeUnderflow ? tr(dateMinMessage || 'ins.dateMin', { date: format(input.min) })
        : rangeOverflow ? tr(dateMaxMessage || 'ins.dateMax', { date: format(input.max) }) : '';
      showDateError(input, message);
      if (message) {
        queueMicrotask(() => { if (input.isConnected && input.hasAttribute('aria-invalid')) input.focus({ preventScroll: true }); });
        return false;
      }
      dateDrafts.delete(input);
      if (input.value === '' && !input.hasAttribute('data-date-optional')) input.value = input.defaultValue;
      if (input.value !== input.defaultValue) {
        input.defaultValue = input.value;
        dateControl(input).removeAttribute('data-date-mixed');
        input.removeAttribute('aria-description');
        input.removeAttribute('data-i18n-aria-description');
        setValue(input, input.value);
      }
      return true;
    };
    const open = input => {
      if (!input.showPicker || input.disabled) return false;
      dateDrafts.delete(input);
      input.focus({ preventScroll: true });
      try {
        input.showPicker();
        return true;
      } catch {
        dateControl(input).querySelector('[data-date-calendar]').hidden = true;
        input.parentElement.classList.remove('has-calendar-button');
        return false;
      }
    };
    root.addEventListener('change', event => {
      const input = event.target.closest('[data-date-input]');
      if (input && !dateDrafts.has(input)) commit(input);
    });
    root.addEventListener('focusout', event => {
      const date = event.target.closest('.field-date');
      if (date && !date.contains(event.relatedTarget)) commit(date.querySelector('[data-date-input]'));
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-date-calendar]');
      if (button) open(dateControl(button).querySelector('[data-date-input]'));
    });
    root.addEventListener('keydown', event => {
      const input = event.target.closest('[data-date-input]');
      if (!input || input.disabled) return;
      if (event.key === 'Escape') restore(input);
      else if (event.key === 'Enter' || event.key === 'Tab') {
        if (commit(input) && event.key === 'Tab') return;
      } else if (event.altKey && event.key === 'ArrowDown') {
        if (!open(input)) return;
      } else {
        if (!event.metaKey && !event.ctrlKey && /^(?:[0-9]|Delete|Backspace|ArrowUp|ArrowDown)$/.test(event.key)) dateDrafts.add(input);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    });
  }

  const PALETTES = ['fill', 'stroke', 'text', 'document'];
  const requireLink = p => {
    if (!p.linkLabel) throw new Error('number/pair+link: the link needs its name (linkLabel)');
    return p;
  };
  // number/range+group: 2–6 sliders that belong together, one row each, 24 px apart
  const rangeGroup = (key, p) => `<div class="field-range-group${p.className ? ' ' + esc(p.className) : ''}" role="group" ${fieldLabel(p.ariaLabel)}>${p.items.map(item =>
    `<div class="field-range-row${item.className ? ' ' + esc(item.className) : ''}"${item.tooltip ? I18n.attr('title', item.tooltip) : ''}>
      <span class="ilabel"${lab(item.label)}</span>
      ${range(item.property, item.min, item.max, item.step, item.binding ?? p.binding, fieldLabel(item.ariaLabel ?? item.label, item.labelParams?.()) + attrs(item.attrs), 'field-range')}
      <output class="range-out"${item.readout ? ' ' + { percent: 'data-pct', points: 'data-pt' }[item.readout] : item.output ? ` data-${item.output}="${esc(item.property)}"` : ''}>${esc(item.value ?? '')}</output>
    </div>`).join('')}</div>`;
  // tags: free words as removable chips inside one field, with an inline entry and suggestions
  const tagsField = (key, p) => `<span class="field-tags" data-field-tags="${esc(key)}" data-tags-noun="${esc(p.noun ?? '')}" role="list" ${fieldLabel(p.ariaLabel)}>
    <span class="field-tags-chips" data-tags-chips></span>
    <input type="text" class="field-tags-entry" data-tags-entry ${fieldLabel(p.entryLabel ?? p.ariaLabel)}${p.placeholderKey ? I18n.attr('placeholder', p.placeholderKey) : ''}${p.suggestions ? ` list="${esc(p.suggestions)}"` : ''} maxlength="${p.maxLength ?? 40}">
    ${p.suggestions ? `<datalist id="${esc(p.suggestions)}"></datalist>` : ''}
    <small class="field-tags-error" data-tags-error role="alert" hidden></small>
  </span>`;
  let tagRefocus = null; // { property, index }: the label whose × was used, so the focus can move on after the redraw
  function setTags(field, values, { disabled, removeLabel } = {}) {
    const chips = field.querySelector('[data-tags-chips]'), key = JSON.stringify([I18n.lang, values, !!disabled]);
    if (chips._key === key) return;
    chips._key = key;
    const removes = [...chips.querySelectorAll('[data-tag-remove]')];
    let focused = removes.indexOf(document.activeElement);
    if (tagRefocus && tagRefocus.property === field.dataset.fieldTags) { focused = tagRefocus.index; tagRefocus = null; }
    chips.innerHTML = values.map(value => `<span class="field-tag" role="listitem"><span class="field-tag-text" title="${esc(value)}">${esc(value)}</span><button type="button" class="field-tag-remove" data-tag-remove="${esc(value)}" aria-label="${esc(removeLabel ? removeLabel(value) : tr('ins.tagRemove', { tag: value }))}"${disabled ? ' disabled' : ''}>${Icons.close ?? '×'}</button></span>`).join('');
    field.querySelector('[data-tags-entry]').disabled = !!disabled;
    if (focused >= 0) { // after a removal the focus goes to the label now in that place, else to the last one, else to the entry
      const now = chips.querySelectorAll('[data-tag-remove]');
      (now[Math.min(focused, now.length - 1)] || field.querySelector('[data-tags-entry]')).focus({ preventScroll: true });
    }
  }
  // Enter or a comma add the words typed (a paste with commas or new lines adds several), × or a second Backspace
  // removes one; the field tells the section with a bubbling "tags" event: detail { property, add: [] } or { property, remove }.
  function bindTags(root) {
    const fire = (field, detail) => {
      if (detail.remove != null && field.contains(document.activeElement) && document.activeElement.matches('[data-tag-remove]')) {
        tagRefocus = { property: field.dataset.fieldTags, index: [...field.querySelectorAll('[data-tag-remove]')].indexOf(document.activeElement) };
      }
      return fireTags(field, detail);
    };
    const fireTags = (field, detail) => field.dispatchEvent(new CustomEvent('tags', { bubbles: true, detail: { property: field.dataset.fieldTags, ...detail } }));
    const words = text => [...new Set(text.split(/[,\n]/).map(word => word.trim()).filter(Boolean))];
    const present = field => [...field.querySelectorAll('[data-tag-remove]')].map(button => button.dataset.tagRemove.toLowerCase());
    const showError = (field, message) => { const error = field.querySelector('[data-tags-error]'); error.hidden = !message; error.textContent = message || ''; field.classList.toggle('error', !!message); };
    const add = (field, text) => {
      const entry = field.querySelector('[data-tags-entry]'), have = present(field);
      const list = words(text);
      const dup = list.find(word => have.includes(word.toLowerCase()));
      if (dup) { showError(field, tr('ins.tagDuplicate', { tag: dup })); return; }
      showError(field, null);
      if (list.length) fire(field, { add: list });
      entry.value = '';
    };
    root.addEventListener('keydown', event => {
      const entry = event.target.closest('[data-tags-entry]'), field = event.target.closest('[data-field-tags]');
      if (!field) return;
      if (entry && (event.key === 'Enter' || event.key === ',')) { event.preventDefault(); event.stopPropagation(); add(field, entry.value); }
      else if (entry && event.key === 'Escape' && entry.value) { event.preventDefault(); event.stopPropagation(); entry.value = ''; showError(field, null); }
      else if (entry && event.key === 'Backspace' && !entry.value) {
        const last = [...field.querySelectorAll('[data-tag-remove]')].pop();
        if (!last) return;
        event.preventDefault();
        if (last.closest('.field-tag').classList.contains('chosen')) fire(field, { remove: last.dataset.tagRemove });
        else last.closest('.field-tag').classList.add('chosen');
      } else if (event.target.matches('[data-tag-remove]') && ['Backspace', 'Delete', 'Enter', ' '].includes(event.key)) {
        event.preventDefault(); fire(field, { remove: event.target.dataset.tagRemove });
      }
    }, true);
    root.addEventListener('input', event => {
      const field = event.target.closest('[data-field-tags]');
      if (!field || !event.target.matches('[data-tags-entry]')) return;
      showError(field, null);
      field.querySelector('.field-tag.chosen')?.classList.remove('chosen');
    });
    root.addEventListener('focusout', event => { // leaving the field with something typed adds it too
      const entry = event.target.closest('[data-tags-entry]'), field = entry?.closest('[data-field-tags]');
      if (entry && entry.value.trim() && !field.contains(event.relatedTarget)) add(field, entry.value);
    });
    root.addEventListener('paste', event => {
      const entry = event.target.closest('[data-tags-entry]');
      const text = event.clipboardData?.getData('text') ?? '';
      if (!entry || !/[,\n]/.test(text)) return;
      event.preventDefault();
      add(entry.closest('[data-field-tags]'), entry.value + text);
    });
    root.addEventListener('click', event => {
      const remove = event.target.closest('[data-tag-remove]');
      if (remove && !remove.disabled) { fire(remove.closest('[data-field-tags]'), { remove: remove.dataset.tagRemove }); return; }
      const field = event.target.closest('[data-field-tags]');
      if (field && !event.target.closest('button, input')) field.querySelector('[data-tags-entry]').focus();
    });
  }

  const inspectorControls = {
    'select/preview': (key, p) => selectPreview(key, p.ariaLabel, p.options, p.preview, false, p),
    'select/text': (key, p) => selectPreview(key, p.ariaLabel, p.options ?? [], null, true, p),
    // Dati (§4.17): only the «Dati…» button with the count; the table is in the data sheet (js/datasheet.js)
    data: (key, p) => `<span class="field-data"><button type="button" class="push field-data-open" data-data-open="${esc(key)}" aria-pressed="false">
        <span class="field-data-icon" aria-hidden="true">${window.Icons?.pData || ''}</span><span class="field-data-text">${esc(tr(p.text || 'data.open'))}</span><span class="field-data-count" data-data-count></span></button>
        <small class="hint field-data-help" data-data-help></small></span>`,
    color: (key, p) => {
      if (!PALETTES.includes(p.palette)) throw new Error(`color: unknown palette ${p.palette}`);
      return colorPopover(key, p.ariaLabel, p.palette, p.binding);
    },
    'number/single+slider': (key, p) => numberWithSlider(key, unitMarkup(p.unit), p.ariaLabel, p.min, p.max, p.step,
      { popupLabel: p.popupLabel, length: p.unit === 'length', indexed: p.indexed, binding: p.binding, rangeBinding: p.rangeBinding,
        inputAttrs: p.max == null ? p.attrs : { ...p.attrs, max: p.max }, sliderMin: p.sliderMin, sliderMax: p.sliderMax }),
    'number/range': (key, p) => {
      const label = p.labelParams ? p.labelParams() : undefined;
      const logAttr = p.logarithmic ? 'data-log' : '';
      const track = range(key, p.min, p.max, p.step, p.binding, fieldLabel(p.ariaLabel, label) + ' ' + logAttr + attrs(p.attrs), 'field-range');
      if (p.editableReadout) {
        const scale = p.displayScale ?? 1;
        const display = value => p.logarithmic ? Math.round(10 ** value * scale) : value * scale;
        return track + `<span class="field-range-value">
          <button type="button" class="range-out" data-range-value="${esc(key)}" data-range-unit="${esc(p.unit)}" data-display-scale="${scale}"${I18n.attr('title', p.ariaLabel)}></button>
          <input type="number" step="any" min="${display(p.min)}" max="${display(p.max)}" data-range-edit ${fieldLabel(p.ariaLabel)} hidden>
        </span>`;
      }
      const output = { percent: 'data-pct', points: 'data-pt' }[p.readout];
      return track + (output ? `<output class="range-out" ${output}></output>` : '');
    },
    'number/angle': (key, p) => angle(key, p.ariaLabel, p.labelParams?.(), p.binding),
    'number/range+group': rangeGroup,
    'number/pair': (keys, p) => pairControl(keys, { ...p, linkLabel: null }),
    'number/pair+link': (keys, p) => pairControl(keys, requireLink(p)),
    'number/pair+link+slider': (keys, p) => pairControl(keys, requireLink(p), p.sliders),
    'number/single': (key, p) => numberField(key, unitMarkup(p.unit), p.ariaLabel, p.min ?? '', p.step ?? 1, null, '',
      attrs({ ...p.attrs, ...(p.unit === 'length' ? { 'data-len': '' } : {}), ...(p.max == null ? {} : { max: p.max }), ...(p.validation ? { 'data-valid-min': p.validation.min, 'aria-describedby': 'number-error-' + key } : {}),
        ...(p.placeholderKey ? { placeholder: tr(p.placeholderKey) } : {}) }), p.binding)
      + (p.validation ? `<small class="field-number-error" id="number-error-${esc(key)}" data-number-error role="alert" hidden${lab(p.validation.message)}</small>` : ''),
    date: dateField,
    font: (key, p) => fontPicker(p.ariaLabel, key),
    shape: (key, p) => shapePicker(p.ariaLabel, key),
    checkbox: (key, p) => check(key, p.text, p.binding, p),
    'checkbox/group': (key, p) => checkboxGroup(key, p),
    'checkbox/group+label': (key, p) => checkboxGroup(key, p),
    list: listField,
    'segmented/icons': (key, p) => segmented(key, p, true),
    'segmented/text': (key, p) => segmented(key, { ...p, text: true }),
    file: fileField,
    'buttons/one': (key, p) => `<span class="field-actions field-actions-one">${command(key, p)}</span>`,
    'buttons/two': (keys, p) => twoButtons(keys, p.buttons),
    // Segmento's own addition to the catalogue: a grid of icon actions (the Alignment box)
    'buttons/grid': (keys, p) => `<span class="field-action-grid ${esc(p.className ?? '')}">${keys.map((key, index) =>
      command(key, { binding: p.binding, className: 'field-grid-action', ...p.buttons[index], ariaLabel: p.buttons[index].name, title: p.buttons[index].name })).join('')}</span>`,
    toggles: (keys, p) => `<span class="field-toggles" role="group" ${fieldLabel(p.ariaLabel)}>${keys.map((key, index) => {
      const { icon, name, shortcut } = p.buttons[index];
      const tip = tr(name) + (shortcut ? ' ' + I18n.keys(shortcut) : '');
      return `<button type="button" class="field-toggle" data-toggle="${esc(key)}" aria-pressed="false" title="${esc(tip)}" ${fieldLabel(name)}>${Icons[icon] ?? icon}</button>`;
    }).join('')}</span>`,
    tags: tagsField,
    text: (key, p) => textLine(key, p),
    'text+format': (key, p) => textLine(key, p),
    'text/multi': (key, p) => textMulti(key, p),
    'text/multi+wide': (key, p) => textMulti(key, p),
    'text/multi+wide+mono': (key, p) => textMulti(key, { ...p, mono: true }),
    slot: (key, p) => `<${p.tag ?? 'div'} class="${esc(p.className ?? '')}"${attrs(p.attrs)}>${p.text ? `<span${lab(p.text)}</span>` : ''}${p.fields ? inspectorRows(p.fields) : ''}</${p.tag ?? 'div'}>`,
    subgroup: (key, p) => `<fieldset class="field-subgroup ${esc(p.className ?? '')}"><legend${lab(p.title)}</legend>${inspectorRows(p.fields)}</fieldset>`,
    placeholder: (key, p) => `<div class="field-placeholder" data-inspector-placeholder="${esc(key)}"><p class="hint field-placeholder-caption"><span${lab(p.caption)}</span> · <span${lab('ins.pendingControl')}</span></p>${p.fields ? inspectorRows(p.fields) : p.render?.() ?? ''}</div>`,
    // parts of other components, never declared by a section
    'part/action': command,
    'part/number': singleNumber,
    readout: (key, p) => `<${p.tag ?? 'span'} class="${esc(p.className ?? '')}"${p.id ? ` id="${esc(p.id)}"` : ''}${p.binding ? ` data-${p.binding}="${esc(key)}"` : ''} ${attrs(p.attrs)}>${esc(p.value ?? '')}</${p.tag ?? 'span'}>`,
  };
  function inspectorControl({ type, property, params = {}, label = '' }) {
    const render = inspectorControls[type];
    if (!render) throw new Error(`Unknown inspector control: ${type}`);
    return render(property, { ariaLabel: label || undefined, ...params });
  }

  let helpId = 0;
  function inspectorRows(fields) {
    return fields.map(field => {
      if (field.render) return field.render();
      const { label = '', className = '', tooltip, help, controls = [field] } = field;
      const content = controls.map(control => inspectorControl({ ...control, label })).join('');
      if (field.bare) { // no row: the declared rules go on the control itself
        const rules = ruleAttrs(field);
        return rules ? content.replace(/^(\s*<[a-zA-Z]+)/, '$1' + rules) : content;
      }
      if (/^text\/multi\+wide/.test(field.type || '')) {
        return `<div class="field-wide ${esc(className)}"${ruleAttrs(field)}${attrs(field.attrs)}>${label ? `<div class="field-wide-title"${attrs(field.labelAttrs)}><span${lab(label)}</span></div>` : ''}${content}</div>`;
      }
      const rules = ruleAttrs(field);
      const title = tooltip ? I18n.attr('title', tooltip) : '';
      const description = help ? `<small class="control-help" id="inspector-help-${++helpId}"${I18n.text(help)}</small>` : '';
      return `<div class="irow ${esc(className)}"${rules}${attrs(field.attrs)}><span class="ilabel"${attrs(field.labelAttrs)}${lab(label)}</span><span class="ictl${field.controlClass ? ' ' + esc(field.controlClass) : ''}"${title}>${content}${description}</span></div>`;
    }).join('');
  }

  // The declared rules of a row or a button (§2 of the specification): visible and active are names of conditions
  // (Inspector.condition), "!name" negates, a list means all of them; reason is the hint of an inactive control.
  const ruleList = value => (Array.isArray(value) ? value : [value]).join(' ');
  const named = rule => typeof rule === 'string' || Array.isArray(rule); // a function: a rule of a model control (Inspector)
  const ruleAttrs = p => (named(p.visible) ? ` data-visible="${esc(ruleList(p.visible))}"` : '') + (named(p.active) ? ` data-active="${esc(ruleList(p.active))}"` : '')
    + (p.reason ? ` data-reason="${esc(p.reason)}"` : '');
  function bindInspectorHelp(root) {
    for (const input of root.querySelectorAll('[data-check-mixed]')) {
      input.indeterminate = true;
      input.removeAttribute('data-check-mixed');
    }
    for (const help of root.querySelectorAll('.control-help')) {
      for (const control of help.parentElement.querySelectorAll('button, input, select, textarea')) {
        const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        if (!ids.includes(help.id)) control.setAttribute('aria-describedby', [...ids, help.id].join(' '));
      }
    }
  }

  // the catalogue: type name → markup; read-only from outside (the tests check the names against the specification)
  const controlTypes = () => Object.keys(inspectorControls);
  // the catalogue (the factory and its bindings); the builders of single parts (num, range, check, …) stay inside
  window.Fields = { lightColor, controlTypes, bindText, setText, PALETTE, CANVAS_PALETTE, colorInput, miniWell, lab, indexedValues, setPairLink, setSegmentedValue, bindNumberPairs, normalizeAngle, toDialAngle, fromDialAngle, fontPreview, cssFontName, updateSelectPreview, bindPopovers, closePopover, inspectorControl, inspectorRows, setListItems, setTags, bindTags, bindInspectorHelp, bindDates, syncDate, arrowPreview, parseNum, showNum, form, table, esc };
})();
