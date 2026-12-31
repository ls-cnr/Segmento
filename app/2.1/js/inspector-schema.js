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

/* Field declarations for the standard Inspector sections. */
(function () {
  'use strict';
  const M = window.Model, R = window.Render;
  const tr = I18n.t;

  const FILL_TYPES = ['none', 'solid', 'linear', 'radial', 'doubleLinear', 'stipple', 'pattern'].map(type => [type, 'ins.fillType.' + type]);
  const MOTIFS = Patterns.NAMES.map(name => [name, 'ins.motif.' + name]);
  const STROKE_TYPES = ['none', 'single', 'double'].map(type => [type, 'ins.strokeType.' + type]);
  const PATTERNS = ['solid', 'dash', 'longdash', 'dot', 'dashdot', 'fine'].map(p => [p, 'ins.strokePattern.' + p]);
  const strokePreview = (pattern) => `<svg width="35" height="14" viewBox="0 0 35 14" aria-hidden="true"><path d="M1 7H34" ${R.strokeAttrs({ color: 'currentColor', width: 1.5, pattern })}/></svg>`;
  const TEXT_FIT = [['overflow', 'ins.overflow'], ['crop', 'ins.clipToShape'], ['resize', 'ins.resizeShapeToFit'],
    ['size', 'ins.fitTextToShape'], ['envelope', 'ins.envelopeBehavior']];
  const IMAGE_TYPES = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    avif: 'image/avif', apng: 'image/apng', bmp: 'image/bmp', ico: 'image/x-icon',
    tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif',
  };
  const IMAGE_PLACEMENT = [
    ['natural', 'imageOriginal', 'img.original'],
    ['stretch', 'imageStretch', 'img.fitShape'],
    ['tile', 'imageTile', 'ins.tile'],
  ];

  // Rules of reading and writing (§1.5) for the values that are not one property of the model as they are shown.
  // write(o, value, { relative, isStyle, set, get }) replaces the plain write; clamp(value, relative) runs first.
  function stepFontSize(size, steps) {
    const sizes = R.STANDARD_SIZES, current = sizes.indexOf(size);
    if ((steps > 0 && size >= sizes.at(-1)) || (steps < 0 && size <= sizes[0])) return size;
    const index = current >= 0 ? current : sizes.filter(value => value < size).length - (steps > 0 ? 1 : 0);
    return sizes[Math.max(0, Math.min(sizes.length - 1, index + steps))];
  }
  const lineSpacing = o => Math.round((o.font?.lineHeight || (o.type === 'line' ? 1.4 : 1.2)) * 100);
  const BIND = {
    // the model keeps a multiplier, the inspector shows %
    lineHeight: { read: lineSpacing,
      write: (o, value, h) => h.set('font.lineHeight', Math.max(.5, Math.min(4, (h.relative ? lineSpacing(o) + value : value) / 100))) },
    // a pattern fill shows the values it is drawn with, also those the object does not have (js/patterns.js)
    motif: { read: o => Patterns.of(o.fill).pattern },
    motifSize: { read: o => Patterns.of(o.fill).size },
    motifLine: { read: o => Patterns.of(o.fill).line },
    motifTurn: { read: o => Patterns.of(o.fill).turn, clamp: (value, relative) => relative ? value : Fields.normalizeAngle(value) },
    angle: { clamp: (value, relative) => relative ? value : Fields.normalizeAngle(value) },
    // turned on from its menu, the shadow of the letters starts from its own values (as with the «+» button)
    textShadowType: { read: o => o.textShadow?.type || 'none', write: (o, value, h) => {
      if (o.type === 'line') return;
      if (value !== 'none') for (const [k, v] of Object.entries(R.TEXT_SHADOW)) if (h.get('textShadow.' + k) == null) h.set('textShadow.' + k, v);
      h.set('textShadow.type', value);
    } },
    // − and + go through the standard sizes
    fontSize: { write: (o, value, h) => h.set('font.size', h.relative ? stepFontSize(+o.font?.size || 12, value) : value) },
    // «Envelope distortion» is the fifth behaviour of the text (kept as textEnvelope in the file); the others end it
    textFit: {
      read: o => o.textEnvelope && App.textModeOf(o) === 'simple' ? 'envelope' : o.textFit || 'overflow',
      write: (o, value, h) => {
        if (o.type === 'line' || h.isStyle) return h.set('textFit', value);
        if (value === 'envelope') o.textEnvelope = true; else { delete o.textEnvelope; o.textFit = value; }
        if (value === 'resize') App.autosize(o, !o.isText);
      },
    },
  };

  // Sections list field descriptions in display order. Non-field content such as
  // a hint or the kerning list can provide its own renderer in the same list.
  const control = (type, property, params) => ({ type, property, params });
  const field = (label, type, property, params, layout) => ({ label, ...control(type, property, params), ...layout });
  const block = render => ({ render });
  const button = (property, text, params) => control('buttons/one', property, { text, ...params });
  const hint = (key, className = '') => block(() => `<p class="hint ${className}"${I18n.text(key)}</p>`);
  const sec = (id, title, icon, fields, forWhat = 'any') => ({ id, title, icon, fields, for: forWhat });
  const describePage = (page, list) => {
    for (const { id, ...spec } of list) Inspector.section(id, { page, ...spec });
  };

  function objectDataSection() {
    const dataList = field('ins.objectData', 'list', 'object-data', {
      columns: [{ property: 'k', label: 'ins.kvKey' }, { property: 'v', label: 'ins.kvValue' }],
      add: button('addData', 'ins.kvAdd', { icon: 'plus' }),
    }, { bare: true });
    const listSelector = '[data-field-list="object-data"]';
    const rowsOf = object => Array.isArray(object?.data) ? object.data : [];
    const selected = () => App.selectedObjects()[0];
    let pendingFocus;

    const save = (object, rows, focusIndex) => {
      if (focusIndex != null) pendingFocus = { id: object.id, row: focusIndex };
      App.edit(() => { object.data = rows; });
    };

    const currentObject = element => {
      const object = selected();
      const list = element.closest(listSelector);
      return object && list?.dataset.object === object.id && !App.isLocked(object) ? object : null;
    };

    return {
      ...sec('data', 'ins.objectData', 'pData', [
        field('ins.name', 'text', 'name', { placeholderKey: 'ins.objectName' }),
        dataList,
      ], 'selected'),
      addPair() {
        const object = selected();
        if (!object || App.isLocked(object)) return;
        const rows = rowsOf(object);
        save(object, [...rows, { k: '', v: '' }], rows.length);
      },
      update(pane, ctx) {
        const object = ctx.sel[0], list = pane.querySelector(listSelector);
        const disabled = !object || App.isLocked(object);
        list.dataset.object = object?.id ?? '';
        list.querySelector('[data-cmd="addData"]').disabled = disabled;
        const focusIndex = pendingFocus?.id === object?.id ? pendingFocus?.row : undefined;
        pendingFocus = undefined;
        Fields.setListItems(list, rowsOf(object), {
          columns: dataList.params.columns, owner: object?.id, disabled, focusIndex,
          removeBinding: 'object-data-remove',
          removeLabel: (value, index) => tr('ins.kvRemove', { number: index + 1 }),
        });
      },
      on: {
        click(event) {
          const button = event.target.closest('[data-object-data-remove]');
          if (!button) return false;
          const object = currentObject(button), index = +button.dataset.objectDataRemove;
          if (!object || !rowsOf(object)[index]) return true;
          const rows = rowsOf(object).slice();
          rows.splice(index, 1);
          save(object, rows, index);
          return true;
        },
        keydown(event) {
          if (event.key !== 'Enter' || !event.target.matches(`${listSelector} input[data-list-column]`)) return false;
          event.preventDefault();
          event.target.blur();
          return true;
        },
        change(event) {
          const input = event.target;
          if (!input.matches(`${listSelector} input[data-list-column]`)) return false;
          const object = currentObject(input), index = +input.closest('[data-list-index]').dataset.listIndex;
          const property = input.dataset.listColumn, current = rowsOf(object)[index];
          if (!object || !current || String(current[property] ?? '') === input.value) return true;
          const rows = rowsOf(object).slice();
          const row = { ...current, [property]: input.value };
          if (row.k || row.v) rows[index] = row;
          else rows.splice(index, 1);
          save(object, rows);
          return true;
        },
      },
    };
  }

  function typographySection() {
    const listSelector = '[data-field-list="kerning-pairs"]';
    const letters = field('ins.letterPair', 'text', 'pair', { placeholderKey: 'ins.letterPair', attrs: { maxlength: 4 } });
    const amount = field('ins.kernAmount', 'part/number', 'amount', { unit: '‰', step: 5, ariaLabel: 'ins.kerningInThousandthsOfAnEm' });
    const listField = field('ins.pairKerning', 'list', 'kerning-pairs', {
      columns: [letters, amount],
      inputs: [
        { ...letters, params: { ...letters.params, binding: 'kern-new' } },
        { ...amount, params: { ...amount.params, binding: 'kern-val', attrs: { value: -50 } } },
      ],
      add: control('part/action', '', { binding: 'kern-add', className: 'field-step', icon: 'plus', ariaLabel: 'ins.kvAdd' }),
    }, { className: 'label-above' });
    const selected = () => App.selectedObjects().filter(object => object.type !== 'line');
    const editable = object => object && !App.isLocked(object);
    const entries = object => Object.entries(object?.kernPairs || {});
    const validPair = pair => [...pair].length === 2;
    const rowObject = list => {
      const objects = App.selectedObjects();
      const object = objects.length === 1 ? objects[0] : null;
      return editable(object) && object.type !== 'line' && object.id === list.dataset.object ? object : null;
    };
    const addPair = list => {
      const letters = list.querySelector('[data-kern-new]'), amount = list.querySelector('[data-kern-val]');
      const pair = letters.value, value = Math.round(amount.valueAsNumber);
      if (!validPair(pair) || !value) return;
      const targets = selected().filter(object => editable(object) && object.kernPairs?.[pair] !== value);
      if (targets.length) App.edit(() => targets.forEach(object => App.setKernPair(object, pair, value)));
      letters.value = '';
      letters.focus();
    };

    return {
      ...sec('typography', 'ins.typography', 'pFont', [
        field('ins.spacingTracking', 'number/single+slider', 'font.tracking', { min: -200, max: 500, sliderMin: -100, sliderMax: 300, step: 5, unit: '‰',
          ariaLabel: 'ins.trackingInThousandthsOfAnEm', popupLabel: 'ins.trackingSlider' }),
        field('', 'checkbox', 'font.kerning', { text: 'ins.fontKerningAutomatic' }, { help: 'ins.fontKerningHelp' }),
        listField,
        hint('ins.whileEditingTheTextAndBetween'),
      ], 'shape'),
      update(pane, ctx) {
        const list = pane.querySelector(listSelector), targets = App.targets();
        const object = targets.length === 1 && targets[0].type !== 'line' ? targets[0] : null;
        const canAdd = ctx.sel.some(target => target.type !== 'line' && editable(target));
        list.dataset.object = object?.id ?? '';
        list.querySelectorAll('.field-list-add input, .field-list-add button').forEach(control => { control.disabled = !canAdd; });
        Fields.setListItems(list, entries(object).map(([pair, amount]) => ({ pair, amount })), {
          columns: listField.params.columns, owner: object?.id, disabled: !ctx.sel.includes(object) || !editable(object),
          removeBinding: 'kern-del', removeLabel: ({ pair }) => tr('ins.kernPairDeleteNamed', { pair }),
        });
      },
      on: {
        click(event) {
          const button = event.target.closest('[data-kern-add], [data-kern-del]');
          if (!button) return false;
          const list = button.closest(listSelector);
          if (button.hasAttribute('data-kern-add')) addPair(list);
          else {
            const object = rowObject(list), entry = entries(object)[+button.dataset.kernDel];
            if (entry) App.edit(() => App.setKernPair(object, entry[0], 0));
          }
          return true;
        },
        keydown(event) {
          const input = event.target;
          if (event.key !== 'Enter' || !input.matches(`${listSelector} input`)) return false;
          event.preventDefault();
          if (input.matches('[data-kern-new], [data-kern-val]')) addPair(input.closest(listSelector));
          else input.blur();
          return true;
        },
        change(event) {
          const input = event.target;
          if (!input.matches(`${listSelector} input[data-list-column]`)) return false;
          const object = rowObject(input.closest(listSelector));
          const entry = entries(object)[+input.closest('[data-list-index]').dataset.listIndex];
          if (!entry) return true;
          const [oldPair, oldAmount] = entry, editingPair = input.dataset.listColumn === 'pair';
          const pair = editingPair ? input.value : oldPair;
          const amount = editingPair ? oldAmount : Math.round(+input.value);
          if (!validPair(pair) || input.validity.badInput || (pair !== oldPair && Object.hasOwn(object.kernPairs, pair))) {
            input.value = editingPair ? oldPair : oldAmount;
            return true;
          }
          if (pair !== oldPair || amount !== oldAmount) App.edit(() => App.setKernPair(object, pair, amount, oldPair));
          return true;
        },
      },
    };
  }

  function shadowFields(section, name, visible) {
    const layout = { visible }, labelParams = () => ({ what: tr(name) });
    return [
      field('ins.color', 'color', section + '.color', { palette: 'document' }, layout),
      // the four sliders of a shadow belong together: one group (number/range+group)
      { type: 'number/range+group', bare: true, property: section, visible, params: { ariaLabel: name, className: 'shadow-sliders', items: [
        { property: section + '.opacity', label: 'ins.opacity', min: 0, max: 1, step: 0.01, readout: 'percent', ariaLabel: 'ins.aria.shadowOpacity', labelParams },
        { property: section + '.blur', label: 'ins.radius', min: 0, max: 40, step: 0.5, readout: 'points', ariaLabel: 'ins.aria.shadowRadiusPt', labelParams },
        { property: section + '.distance', label: 'ins.distance', min: 0, max: 40, step: 0.5, readout: 'points', ariaLabel: 'ins.aria.shadowDistancePt', labelParams },
        { property: section + '.spread', label: 'ins.intensity', min: 0, max: 1, step: 0.01, readout: 'percent', ariaLabel: 'ins.aria.shadowIntensity', labelParams },
      ] } },
      { type: 'slot', bare: true, property: section + 'Help', visible, params: { tag: 'p', className: 'hint', text: 'ins.shadowHelp' } },
      // the file keeps where the light comes from; the inspector shows where the shadow falls (the opposite side)
      field('ins.angle', 'number/angle', section + '.angle', { ariaLabel: 'ins.aria.shadowAngle', labelParams, bind: {
        read: o => { const a = o[section]?.angle; return a == null ? undefined : (Math.round(+a) + 180) % 360; },
        write: (o, value, h) => h.set(section + '.angle', h.relative ? Fields.normalizeAngle((+o[section]?.angle || 0) + value) : Fields.normalizeAngle(+value + 180)),
      } }, layout),
    ];
  }

  function describeInspector() {
    const canvas = { binding: 'ck' }, document = { binding: 'dk' };
    // visible and active: names of the conditions declared below (describeConditions)
    const gradient = { visible: 'gradient' }, shadow = { visible: 'textShadowOn' };
    const notLatex = { visible: '!latex' }, point = { visible: 'singleLine' };
    const fixed = { visible: 'fixedArea' }, shape = { visible: '!onlyLines' };
    const transform = { visible: 'notDiagram' };
    const image = { visible: 'hasImage' }, imageZoom = { visible: ['hasImage', 'imageZoomable'], className: 'img-zoom' };

    describePage('object', [
      sec('fill', 'ins.fill', 'pFill', [
        field('ins.type', 'select/text', 'fill.type', { options: FILL_TYPES }),
        field('ins.motif', 'select/preview', 'fill.pattern', { options: MOTIFS, preview: name => Patterns.sample(name), bind: BIND.motif }, { visible: 'patterned' }),
        field('ins.color', 'color', 'fill.color', { palette: 'fill' }, { className: 'fill-color' }),
        field('ins.second', 'color', 'fill.color2', { palette: 'fill' }, gradient),
        field('', 'buttons/one', 'swapFill', { icon: 'swap', text: 'ins.swapColors' }, gradient),
        field('ins.angle', 'number/angle', 'fill.angle', { bind: BIND.angle }, { visible: 'fillAngle' }),
        field('ins.motifSize', 'number/single', 'fill.size', { unit: 'pt', min: 2, step: 1, ariaLabel: 'ins.aria.motifSize', bind: BIND.motifSize }, { visible: 'patterned' }),
        field('ins.motifLine', 'number/single', 'fill.line', { unit: 'pt', min: 0, step: 0.5, ariaLabel: 'ins.aria.motifLine', bind: BIND.motifLine }, { visible: 'patterned' }),
        field('ins.angle', 'number/single', 'fill.turn', { unit: '°', step: 5, ariaLabel: 'ins.aria.motifTurn', bind: BIND.motifTurn }, { visible: 'patterned' }),
        field('ins.opacity', 'number/range', 'fill.opacity',
          { min: 0, max: 1, step: 0.05, ariaLabel: 'ins.aria.fillOpacity', readout: 'percent' }, { visible: 'filled' }),
      ], 'shape'),
      sec('stroke', 'ins.stroke', 'pStroke', [
        field('ins.type', 'select/text', 'stroke.type', { options: STROKE_TYPES }),
        field('ins.color', 'color', 'stroke.color', { palette: 'stroke' }),
        field('ins.width', 'number/single+slider', 'stroke.width', { unit: 'pt', min: 0, max: 20, step: 0.5, ariaLabel: 'ins.strokeWidthInPoints' }),
        field('ins.strokePattern', 'select/preview', 'stroke.pattern', { options: PATTERNS, preview: strokePreview }),
      ], 'shape line'),
      sec('textShadow', 'ins.textShadow', 'pShadow', [
        field('ins.type', 'select/text', 'textShadow.type', { options: [['none', 'ins.none'], ['drop', 'ins.underTheText']], bind: BIND.textShadowType }),
        field('ins.color', 'color', 'textShadow.color', { palette: 'document' }, shadow),
        field('ins.opacity', 'number/range', 'textShadow.opacity',
          { min: 0, max: 1, step: 0.05, ariaLabel: 'ins.aria.textShadowOpacity', readout: 'percent' }, shadow),
        field('ins.blur', 'number/range', 'textShadow.blur',
          { min: 0, max: 40, step: 0.5, ariaLabel: 'ins.aria.textShadowBlur', readout: 'points' }, shadow),
        field('ins.textShadowOffset', 'number/pair+link', ['textShadow.dx', 'textShadow.dy'],
          { first: ['X', 'ins.aria.textShadowDx'], second: ['Y', 'ins.aria.textShadowDy'], linkLabel: 'ins.linkTextShadowOffset' }, shadow),
      ], 'shape'),
      sec('shadow', 'ins.shadow', 'pShadow', [
        block(() => `<div class="sh-title"${I18n.text('ins.outer')}</div>`),
        field('ins.type', 'select/text', 'shadow.type', { ariaLabel: 'ins.outerShadow',
          options: [['none', 'ins.none'], ['drop', 'ins.behindTheObjects'], ['front', 'ins.inFrontOfTheObjects']] }),
        ...shadowFields('shadow', 'ins.shadowOuter', 'shadowOn'),
        block(() => `<div class="sh-title" data-visible="!onlyLines"${I18n.text('ins.inner')}</div>`),
        field('ins.type', 'select/text', 'innerShadow.type', { ariaLabel: 'ins.innerShadow',
          options: [['none', 'ins.none'], ['inner', 'ins.insideTheShapeMultiply']] }, shape),
        ...shadowFields('innerShadow', 'ins.shadowInner', 'innerShadowOn'),
      ], 'shape line'),
      sec('shape', 'ins.shape', 'pShape', [
        field('pane.shape', 'shape', 'shape'),
        field('ins.cornerRounding', 'number/single+slider', 'radius', { unit: 'length', min: 0, max: 40, step: 0.5,
          ariaLabel: 'ins.cornerRounding2', popupLabel: 'ins.cornerSlider' }, { className: 'corner-row', active: 'corners', reason: 'ins.noCorners' }),
        field('', 'buttons/one', 'combine', { text: 'ins.combineShapes' }, { visible: 'multi' }),
      ], 'shape'),
      sec('path', 'pane.path', 'pLine', [
        field('ins.type', 'select/text', 'lineType',
          { options: [['straight', 'ins.straight'], ['curved', 'ins.curved'], ['orthogonal', 'ins.orthogonal'], ['bezier', 'ins.bezier']] },
          { visible: 'onlyLines' }),
        field('ins.lineCorners', 'number/single+slider', 'radius', { unit: 'length', min: 0, max: 40, step: 0.5,
          ariaLabel: 'ins.cornerRounding2', popupLabel: 'ins.cornerSlider' }, { visible: 'orthogonalLines', help: 'ins.lineCornersHelp' }),
        field('ins.points', 'readout', null, { className: 'point-info muted' }, { visible: ['singleLine', '!orthogonalLines'] }),
        field('', 'buttons/one', 'retractHandles', { text: 'ins.retractPointHandles', title: 'ins.selectAPointOfTheLine', active: 'bezierPoint' }, { visible: ['singleLine', 'bezierLine'] }),
        block(() => `<div data-visible="singleLine"><p class="hint" data-visible="!orthogonalLines"${I18n.text('ins.clickASelectedLineToAdd')}</p><p class="hint" data-visible="orthogonalLines"${I18n.text('ins.orthogonalHint')}</p></div>`),
        // a line from a shape to the same shape: the side of its loop, or the points of the user
        field('ins.loop', 'select/text', 'loop', { options: [['right', 'ins.loopRight'], ['left', 'ins.loopLeft'], ['top', 'ins.loopTop'], ['bottom', 'ins.loopBottom'], ['free', 'ins.loopFree']],
          bind: { read: o => M.loopSide(o, App.find) || (o.from && o.from === o.to ? 'free' : undefined),
            write: (o, value) => { if (value === 'free' && o.lineType === 'orthogonal') M.ownOrtho(o, App.find); o.loop = value; if (value !== 'free') { delete o.ortho; o.points = [o.points[0], o.points[o.points.length - 1]]; } } } },
          { visible: 'selfLoop', help: 'ins.loopHelp' }),
        field('hops.crossings', 'select/text', 'hops',
          { options: [['none', 'hops.none'], ['arc', 'hops.arc'], ['gap', 'hops.gap']] }, { help: 'hops.hint' }),
      ], 'line'),
      sec('image', 'ins.image', 'pImage', [
        field('img.file', 'file', 'image', { types: IMAGE_TYPES,
          choose: { property: 'setImage', text: 'img.choose', icon: 'pImage' },
          remove: { property: 'removeImage', text: 'ins.remove' },
        }),
        field('img.placement', 'segmented/icons', 'image.placement', { options: IMAGE_PLACEMENT }, image),
        field('ins.opacity', 'number/range', 'image.opacity',
          { min: 0, max: 1, step: 0.05, unit: '%', displayScale: 100, editableReadout: true }, image),
        field('ins.zoom', 'number/range', 'image.scale',
          { min: -2, max: Math.log10(4), step: 'any', logarithmic: true, unit: '%', displayScale: 100, editableReadout: true }, imageZoom),
        field('img.frame', 'buttons/two', ['fitImage', 'panImage'], { buttons: [
          { text: 'ins.fitImage', title: 'ins.fitImage.t' },
          { text: 'ins.panImage', title: 'ins.panImage.t' },
        ] }, imageZoom),
      ], 'shape'),
      sec('text', 'ins.text', 'pFont', [
        field('ins.textMode', 'segmented/text', 'textMode', { text: true, options: [
          ['simple', 'ins.textModeSimple', 'ins.textModeSimple.t'],
          ['markdown', 'ins.textModeMarkdown', 'ins.textModeMarkdown.t'],
          ['latex', 'ins.textModeLatex', 'ins.textModeLatex.t'],
        ] }, { className: 'text-mode-row label-above', visible: 'textModeChoice' }),
        field('ins.fontFamily', 'font', 'font.family', {}, notLatex),
        field('ins.fontSize', 'number/single+slider', 'font.size',
          { unit: 'pt', min: 1, step: 1, popupLabel: 'ins.fontSizeSlider', indexed: R.STANDARD_SIZES, bind: BIND.fontSize }),
        field('ins.fontColor', 'color', 'font.color', { palette: 'text' }),
        field('ins.fontStyle', 'toggles', ['font.bold', 'font.italic', 'font.underline'], { buttons: [
          { icon: '<b>B</b>', name: 'ins.bold', shortcut: '⌘B' },
          { icon: '<i style="font-family:Georgia">I</i>', name: 'ins.italic', shortcut: '⌘I' },
          { icon: '<u>U</u>', name: 'ins.underline', shortcut: '⌘U' },
        ] }, { visible: 'simpleText' }),
        field('font.lineHeight', 'number/single', 'font.lineHeight', { min: 50, max: 400, step: 5, unit: '%', ariaLabel: 'font.lineHeightAria', bind: BIND.lineHeight }, notLatex),
      ], 'shape line'),
      sec('textPosition', 'ins.textPosition', 'pTextPos', [
        field('ins.alignment', 'segmented/icons', 'textAlign', { options: [
          ['left', 'tLeft', 'ins.left'], ['center', 'tCenter', 'ins.center'], ['right', 'tRight', 'ins.right'], ['justify', 'tJustify', 'ins.justified'],
        ] }),
        field('ins.vertical', 'segmented/icons', 'vAlign', { options: [['top', 'vTop', 'ins.top'], ['middle', 'vMiddle', 'ins.middle'], ['bottom', 'vBottom', 'ins.bottom']] }),
        field('ins.textBehavior', 'select/text', 'textFit', { options: TEXT_FIT, showCheck: false, bind: BIND.textFit }, { visible: 'noLines' }),
        field('', 'checkbox', 'wrap', { text: 'ins.wrapToShape' }, { ...notLatex, help: 'ins.wrapToShapeHelp' }),
        field('ins.innerMargins', 'number/pair+link', ['textPaddingX', 'textPaddingY'],
          { first: ['↔', 'ins.horizontalInnerMargin'], second: ['↕', 'ins.verticalInnerMargin'], linkLabel: 'ins.linkTextMargins', linkVariant: 'lock' }),
      ], 'shape'),
      typographySection(),
      sec('geometry', 'ins.geometry', 'pGeometry', [
        field('ins.position', 'number/pair', ['x', 'y'],
          { binding: 'geo', first: ['X', 'ins.positionX'], second: ['Y', 'ins.positionY'] }, { tooltip: 'ins.positionHelp' }),
        field('ins.size', 'number/pair+link', ['w', 'h'], { binding: 'geo',
          first: ['ins.geometryWidthShort', 'ins.geometryWidth'], second: ['ins.geometryHeightShort', 'ins.geometryHeight'],
          linkLabel: 'ins.maintainAspectRatio', linkVariant: 'lock' }, { ...shape, tooltip: 'ins.dimensionsHelp' }),
        field('ins.rotation', 'number/angle', 'rotation', {}, { ...transform, help: 'ins.rotationHelp' }),
      ]),
    ]);

    describePage('properties', [
      sec('connections', 'ins.connections', 'pConnect', [
        field('ins.allow', 'checkbox/group', 'connections', { ariaLabel: 'ins.connections', items: [
          { property: 'allowConnections', text: 'ins.allowConnectionsFromLines' },
        ] }),
      ], 'shape'),
      sec('action', 'ins.linksAndActions', 'pAction', [
        field('ins.onClick', 'select/text', 'action.type', { options: [['none', 'ins.doesNothing'], ['url', 'ins.opensAURL'], ['canvas', 'ins.jumpsToArea'], ['next', 'ins.jumpsToNextArea'], ['prev', 'ins.jumpsToPreviousArea'], ['layer', 'ins.showsOrHidesALayer']] }),
        field('ins.url', 'text+format', 'action.url', { format: 'url', placeholder: 'https://' }, { visible: 'actionUrl' }),
        field('ins.area', 'select/text', 'action.canvas', { source: 'canvases' }, { visible: 'actionCanvas' }),
        field('ins.layer', 'select/text', 'action.layer', { source: 'layers' }, { visible: 'actionLayer' }),
        hint('ins.tryTheActionsWithTheBrowse'),
      ], 'selected'),
      sec('note', 'ins.notes', 'pNote', [
        field('', 'text/multi+wide', 'notes', { placeholderKey: 'ins.aNoteAboutThisObject', ariaLabel: 'ins.notes' }),
      ], 'selected'),
      objectDataSection(),
    ]);

    describePage('canvas', [
      sec('csize', 'ins.size', 'pCanvasSize', [
        field('ins.mode', 'select/text', 'mode', { ...canvas, options: [['flexible', 'ins.flexible'], ['fixed', 'ins.fixed']] }),
        field('ins.orientation', 'select/text', 'orientation', { ...canvas, options: [['portrait', 'ins.portrait'], ['landscape', 'ins.landscape']] }),
        field('ins.pagesAcross', 'number/single', 'pagesX', { ...canvas, min: 1, step: 1 }, fixed),
        field('ins.pagesDown', 'number/single', 'pagesY', { ...canvas, min: 1, step: 1 }, fixed),
        field('ins.size', 'readout', null, { className: 'readout', id: 'canvas-size-readout' }),
        field('', 'checkbox', 'showPageBreaks', { ...canvas, text: 'ins.showPageBreaks' }, fixed),
        block(() => `<p class="hint" data-visible="!fixedArea"${I18n.text('ins.aFlexibleAreaIsASingle')}</p>`),
      ], 'canvas'),
      sec('cfill', 'ins.background', 'pBackground', [
        field('ins.type', 'select/text', 'fill.type', { ...canvas, ariaLabel: 'ins.type', options: [['solid', 'ins.solid'], ['none', 'ins.transparent']] }),
        field('ins.color', 'color', 'fill.color', { ...canvas, palette: 'document' }),
      ], 'canvas'),
      sec('bgimage', 'ins.backgroundImage', 'pImage', [
        field('img.file', 'file', 'background', { types: IMAGE_TYPES,
          choose: { property: 'setBg', text: 'img.choose', icon: 'pImage' },
          remove: { property: 'removeBg', text: 'ins.remove' },
        }),
        field('ins.opacity', 'number/range', 'background.opacity', { ...canvas, min: 0, max: 1, step: 0.05, readout: 'percent' }, { visible: 'hasBackground' }),
        field('ins.bgSpread', 'select/text', 'background.repeat', { ...canvas, options: [['area', 'ins.bgOnce'], ['page', 'ins.bgEveryPage']] }, { visible: ['fixedArea', 'hasBackground'] }),
      ], 'canvas'),
      sec('units', 'ins.units', 'pUnits', [
        field('ins.rulerUnits', 'select/text', 'units', { ...canvas, options: Object.keys(M.UNITS).map(k => [k, 'unit.option.' + k]) }),
        field('ins.scale', 'number/single', 'scale', { ...canvas, unit: 'px/length', min: 0.001, step: 0.1, ariaLabel: 'ins.pixelsPerUnit' }),
        hint('ins.howManyDrawingPixelsAt100'),
      ], 'canvas'),
      sec('grid', 'ins.grid', 'pGrid', [
        field('ins.majorSpacing', 'number/single', 'grid.major', { ...canvas, unit: 'length', min: 0.01 }),
        field('ins.minorSteps', 'number/single', 'grid.minor', { ...canvas, unit: '', min: 1, step: 1 }),
        field('ins.options', 'checkbox/group', 'grid', { ariaLabel: 'ins.grid', binding: 'ck', items: [
          { property: 'grid.show', text: 'ins.showGridLines' }, { property: 'grid.showMajor', text: 'ins.majorLines' },
          { property: 'grid.snap', text: 'ins.snapToGrid' }, { property: 'grid.front', text: 'ins.gridInFront' },
          { property: 'grid.print', text: 'ins.printGrid' },
        ] }),
      ], 'canvas'),
      sec('cdata', 'ins.areaData', 'pData', [
        field('ins.name', 'text', 'name', canvas),
        field('ins.notes', 'text/multi+wide', 'notes', { ...canvas, placeholderKey: 'ins.areaNote' }),
      ], 'canvas'),
    ]);

    describePage('document', [
      sec('margins', 'ins.margins', 'pMargins', [
        field('', 'checkbox', 'margins.usePrinter', { ...document, text: 'ins.usePrinterMargins' }),
        ...['top', 'bottom', 'left', 'right'].map(side => field('ins.margin.' + side, 'number/single', 'margins.' + side, { ...document, unit: 'length', min: 0 })),
      ], 'document'),
      sec('defaults', 'ins.defaultSettings', 'gear', [
        hint('ins.newDocumentsStartAsABlank'),
        // two commands of the whole box: full-width buttons, one per row (§4.17)
        { type: 'buttons/one', bare: true, property: 'setDefaults', params: { text: 'ins.setCurrentAsDefault', className: 'push primary' } },
        { type: 'buttons/one', bare: true, property: 'restoreDefaults', params: { text: 'ins.restoreFactoryDefaults' } },
        block(() => '<p class="hint defaults-info"></p>'),
      ], 'document'),
      sec('docdata', 'ins.documentData', 'pDocData', [
        field('ins.title', 'text', 'title', document),
        field('ins.subject', 'text', 'info.subject', document),
        field('ins.authors', 'text', 'info.authors', document),
        field('ins.version', 'text', 'info.version', document),
        field('ins.copyright', 'text', 'info.copyright', document),
        field('ins.description', 'text/multi', 'info.description', { ...document, placeholderKey: 'ins.description', rows: [3, 10] }),
      ], 'document'),
    ]);
  }

  // The conditions the declarations name in visible and active. ctx: { ts (the objects the inspector edits),
  // sel (the selection), canvas }. A condition returns true, false, or the reason why a control is inactive.
  function describeConditions() {
    const MIXED = '__mixed__';
    const one = (objs, read) => {
      const values = objs.map(read).filter(v => v !== undefined);
      if (!values.length) return undefined;
      return values.every(v => v === values[0]) ? values[0] : MIXED;
    };
    const at = path => o => path.split('.').reduce((v, k) => v?.[k], o);
    const fillType = c => one(c.ts, at('fill.type'));
    const on = path => c => ![undefined, 'none'].includes(one(c.ts, at(path)));
    const shapes = c => c.ts.filter(o => o.type !== 'line');
    const textMode = c => one(c.ts, o => App.textModeOf(o));
    const labelMode = c => one(c.ts.filter(o => o.type === 'line'), o => o.labelMode || 'simple');
    const action = c => one(c.ts, at('action.type'));
    const line = () => App.selectedLine(), point = () => line() && App.selPoint;
    const images = c => shapes(c).map(o => o.image).filter(image => image?.src);
    const conditions = {
      gradient: c => ['linear', 'radial', 'doubleLinear', 'stipple', 'pattern'].includes(fillType(c)),
      patterned: c => fillType(c) === 'pattern',
      fillAngle: c => ['linear', 'doubleLinear'].includes(fillType(c)),
      filled: c => ![undefined, 'none'].includes(fillType(c)),
      shadowOn: on('shadow.type'),
      textShadowOn: on('textShadow.type'),
      innerShadowOn: c => shapes(c).length > 0 && one(shapes(c), at('innerShadow.type')) === 'inner',
      noLines: c => c.ts.length > 0 && !c.ts.some(o => o.type === 'line'),
      onlyLines: c => c.ts.every(o => o.type === 'line'),
      notDiagram: c => !c.ts.every(o => o.type === 'line') && !App.selectedDiagram?.(),
      multi: c => c.sel.length > 1,
      // generated texts (Script parts, UML classes, Computed shapes) stay simple, and so does a label along its line
      textModeChoice: c => c.ts.length > 0 && !c.ts.some(o => App.textModeFixed(o)) && !c.ts.some(o => o.type === 'line' && o.labelMode === 'path'),
      simpleText: c => !['markdown', 'latex'].includes(textMode(c)),
      latex: c => textMode(c) === 'latex',
      labelAlongPath: c => labelMode(c) === 'path',
      labelAnchored: c => ['pinned', 'leader'].includes(labelMode(c)),
      // corner rounding only applies to shapes with corners (polygons, rectangles, Custom outlines with corner points)
      corners: c => { const s = shapes(c).filter(o => !String(o.id).startsWith('style-')); return !s.length || s.some(o => M.hasCorners(o)) || tr('ins.noCorners'); },
      selfLoop: c => c.ts.length > 0 && c.ts.every(o => o.type === 'line' && o.from && o.from === o.to),
      actionUrl: c => action(c) === 'url',
      actionCanvas: c => action(c) === 'canvas',
      actionLayer: c => action(c) === 'layer',
      fixedArea: c => c.canvas?.mode === 'fixed',
      hasBackground: c => !!c.canvas?.background?.src,
      hasImage: c => images(c).length > 0,
      imageZoomable: c => images(c).some(image => ['natural', 'tile'].includes(image.placement)),
      singleLine: () => !!line(),
      orthogonalLines: c => c.ts.length > 0 && c.ts.every(o => o.type === 'line' && o.lineType === 'orthogonal'),
      bezierLine: () => line()?.lineType === 'bezier',
      bezierPoint: () => !!point() && line().lineType === 'bezier' && !App.isLocked(line()),
    };
    for (const [name, fn] of Object.entries(conditions)) Inspector.condition(name, fn);
  }

  describeConditions();
  describeInspector();
})();
