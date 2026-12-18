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

  const FILL_TYPES = ['none', 'solid', 'linear', 'radial', 'doubleLinear', 'stipple'].map(type => [type, 'ins.fillType.' + type]);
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

  // Sections list field descriptions in display order. Non-field content such as
  // a hint or the kerning list can provide its own renderer in the same list.
  const control = (type, property, params) => ({ type, property, params });
  const field = (label, type, property, params, layout) => ({ label, ...control(type, property, params), ...layout });
  const group = (label, controls, layout) => ({ label, controls, ...layout });
  const block = render => ({ render });
  const button = (property, text, params) => control('button', property, { text, ...params });
  const buttons = (...controls) => group('', controls);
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
      App.checkpoint();
      object.data = rows;
      if (focusIndex != null) pendingFocus = { id: object.id, row: focusIndex };
      App.changed();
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
    const amount = field('ins.kernAmount', 'number/value', 'amount', { unit: '‰', step: 5, ariaLabel: 'ins.kerningInThousandthsOfAnEm' });
    const listField = field('ins.pairKerning', 'list', 'kerning-pairs', {
      columns: [letters, amount],
      inputs: [
        { ...letters, params: { ...letters.params, binding: 'kern-new' } },
        { ...amount, params: { ...amount.params, binding: 'kern-val', attrs: { value: -50 } } },
      ],
      add: control('button', '', { binding: 'kern-add', className: 'field-step', icon: 'plus', ariaLabel: 'ins.kvAdd' }),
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
      if (targets.length) {
        App.checkpoint();
        targets.forEach(object => App.setKernPair(object, pair, value));
        App.changed();
      }
      letters.value = '';
      letters.focus();
    };

    return {
      ...sec('typo', 'ins.typography', 'pFont', [
        field('ins.spacingTracking', 'number/range', 'font.tracking', { min: -200, max: 500, step: 5, unit: '‰',
          ariaLabel: 'ins.trackingInThousandthsOfAnEm', editableReadout: true }),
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
            if (entry) {
              App.checkpoint();
              App.setKernPair(object, entry[0], 0);
              App.changed();
            }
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
          if (pair !== oldPair || amount !== oldAmount) {
            App.checkpoint();
            App.setKernPair(object, pair, amount, oldPair);
            App.changed();
          }
          return true;
        },
      },
    };
  }

  function shadowFields(section, name, className) {
    const layout = { className }, labelParams = () => ({ what: tr(name) });
    return [
      field('ins.color', 'color/palette', section + '.color', { palette: 'fill' }, layout),
      field('ins.opacity', 'number/range', section + '.opacity',
        { min: 0, max: 1, step: 0.01, readout: 'percent', ariaLabel: 'ins.aria.shadowOpacity', labelParams }, layout),
      field('ins.radius', 'number/range', section + '.blur',
        { min: 0, max: 40, step: 0.5, readout: 'points', ariaLabel: 'ins.aria.shadowRadiusPt', labelParams }, layout),
      field('ins.distance', 'number/range', section + '.distance',
        { min: 0, max: 40, step: 0.5, readout: 'points', ariaLabel: 'ins.aria.shadowDistancePt', labelParams }, layout),
      field('ins.intensity', 'number/range', section + '.spread',
        { min: 0, max: 1, step: 0.01, readout: 'percent', ariaLabel: 'ins.aria.shadowIntensity', labelParams }, layout),
      field('ins.angle', 'number/angle', section + '.angle', { ariaLabel: 'ins.aria.shadowAngle', labelParams }, layout),
    ];
  }

  function describeInspector() {
    const canvas = { binding: 'ck' }, document = { binding: 'dk' };
    const gradient = { className: 'when-gradient' }, shadow = { className: 'when-text-shadow' };
    const notLatex = { className: 'tm-not-latex' }, point = { className: 'single-line' };
    const fixed = { className: 'when-fixed' }, shape = { className: 'shape-only' };
    const transform = { className: 'shape-only not-diagram' };
    const image = { className: 'when-image' }, imageZoom = { className: 'when-image img-zoom' };

    describePage('object', [
      sec('fill', 'ins.fill', 'pFill', [
        field('ins.type', 'select/text', 'fill.type', { options: FILL_TYPES }),
        field('ins.color', 'color/palette', 'fill.color', { palette: 'fill' }, { className: 'fill-color' }),
        group('ins.second', [
          control('color/palette', 'fill.color2', { palette: 'fill' }),
          button('swapFill', null, { icon: 'swap', className: 'field-step', title: 'ins.swapColors', ariaLabel: 'ins.swapColors' }),
        ], gradient),
        field('ins.angle', 'number/angle', 'fill.angle', {}, { className: 'when-angle' }),
        field('ins.opacity', 'number/range', 'fill.opacity',
          { min: 0, max: 1, step: 0.05, ariaLabel: 'ins.aria.fillOpacity', readout: 'percent' }, { className: 'when-fill' }),
      ], 'shape'),
      sec('stroke', 'ins.stroke', 'pStroke', [
        field('ins.type', 'select/text', 'stroke.type', { options: STROKE_TYPES }),
        field('ins.color', 'color/palette', 'stroke.color', { palette: 'stroke' }),
        field('ins.width', 'number/slider', 'stroke.width', { unit: 'pt', min: 0, max: 20, step: 0.1, ariaLabel: 'ins.strokeWidthInPoints' }),
        field('ins.strokePattern', 'select/preview', 'stroke.pattern', { options: PATTERNS, preview: strokePreview }),
      ], 'shape line'),
      sec('textshadow', 'ins.textShadow', 'pShadow', [
        field('ins.type', 'select/text', 'textShadow.type', { options: [['none', 'ins.none'], ['drop', 'ins.underTheText']] }),
        field('ins.color', 'color/palette', 'textShadow.color', { palette: 'fill' }, shadow),
        field('ins.opacity', 'number/range', 'textShadow.opacity',
          { min: 0, max: 1, step: 0.05, ariaLabel: 'ins.aria.textShadowOpacity', readout: 'percent' }, shadow),
        field('ins.blur', 'number/range', 'textShadow.blur',
          { min: 0, max: 40, step: 0.5, ariaLabel: 'ins.aria.textShadowBlur', readout: 'points' }, shadow),
        field('ins.textShadowOffset', 'number/pair', ['textShadow.dx', 'textShadow.dy'],
          { first: ['X', 'ins.aria.textShadowDx'], second: ['Y', 'ins.aria.textShadowDy'], linkLabel: 'ins.linkTextShadowOffset' }, shadow),
      ], 'shape'),
      sec('shadow', 'ins.shadow', 'pShadow', [
        block(() => `<div class="sh-title"${I18n.text('ins.outer')}</div>`),
        field('ins.type', 'select/text', 'shadow.type', { ariaLabel: 'ins.outerShadow',
          options: [['none', 'ins.none'], ['drop', 'ins.behindTheObjects'], ['front', 'ins.inFrontOfTheObjects']] }),
        ...shadowFields('shadow', 'ins.shadowOuter', 'when-shadow'),
        block(() => `<div class="sh-title shape-only"${I18n.text('ins.inner')}</div>`),
        field('ins.type', 'select/text', 'innerShadow.type', { ariaLabel: 'ins.innerShadow',
          options: [['none', 'ins.none'], ['inner', 'ins.insideTheShapeMultiply']] }, shape),
        ...shadowFields('innerShadow', 'ins.shadowInner', 'when-inner-shadow'),
      ], 'shape line'),
      sec('shape', 'ins.shape', 'pShape', [
        field('pane.shape', 'shape', 'shape'),
        block(() => '<div class="sagoma-ref" data-inspector-shape-reference hidden><span class="sagoma-ref-t"></span></div>'),
        field('ins.cornerRounding', 'number/slider', 'radius', { unit: 'length', min: 0, max: 40, step: 0.5,
          ariaLabel: 'ins.cornerRounding2', popupLabel: 'ins.cornerSlider' }, { className: 'when-corners' }),
        field('', 'button', 'combine', { text: 'ins.combineShapes' }, { className: 'multi-only' }),
      ], 'shape'),
      sec('line', 'pane.line', 'pLine', [
        field('ins.type', 'select/text', 'lineType',
          { options: [['straight', 'ins.straight'], ['curved', 'ins.curved'], ['orthogonal', 'ins.orthogonal'], ['bezier', 'ins.bezier']] },
          { className: 'when-only-lines' }),
        field('ins.points', 'readout', null, { className: 'point-info muted' }, point),
        group('', [button('removePoint', 'ins.removePoint'), button('pointCorner', 'ins.makeSharp'), button('straighten', 'ins.removeAll')], point),
        field('', 'button', 'retractHandles', { text: 'ins.retractPointHandles', title: 'ins.selectAPointOfTheLine' }, point),
        hint('ins.clickASelectedLineToAdd', 'single-line'),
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
      sec('font', 'ins.text', 'pFont', [
        field('ins.textMode', 'segmented/text', 'textMode', { text: true, options: [
          ['simple', 'ins.textModeSimple', 'ins.textModeSimple.t'],
          ['markdown', 'ins.textModeMarkdown', 'ins.textModeMarkdown.t'],
          ['latex', 'ins.textModeLatex', 'ins.textModeLatex.t'],
        ] }, { className: 'when-text-mode label-above' }),
        field('ins.fontFamily', 'font', 'font.family', {}, notLatex),
        field('ins.fontSize', 'number/slider', 'font.size',
          { unit: 'pt', min: 1, step: 1, popupLabel: 'ins.fontSizeSlider', indexed: R.STANDARD_SIZES }),
        field('ins.fontColor', 'color/palette', 'font.color', { palette: 'text' }),
        field('ins.fontStyle', 'toggles', ['font.bold', 'font.italic', 'font.underline'], { options: [
          ['ins.bold', '<b>B</b>'], ['ins.italic', '<i style="font-family:Georgia">I</i>'], ['ins.underline', '<u>U</u>'],
        ] }, { className: 'tm-simple' }),
        field('font.lineHeight', 'number/value', 'font.lineHeight', { min: 0, unit: 'pt', ariaLabel: 'font.lineHeightAria' }, notLatex),
      ], 'shape line'),
      sec('textpos', 'ins.textPosition', 'pTextPos', [
        field('ins.alignment', 'segmented/icons', 'textAlign', { options: [
          ['left', 'tLeft', 'ins.left'], ['center', 'tCenter', 'ins.center'], ['right', 'tRight', 'ins.right'], ['justify', 'tJustify', 'ins.justified'],
        ] }),
        field('ins.vertical', 'segmented/icons', 'vAlign', { options: [['top', 'vTop', 'ins.top'], ['middle', 'vMiddle', 'ins.middle'], ['bottom', 'vBottom', 'ins.bottom']] }),
        field('ins.textBehavior', 'select/text', 'textFit', { options: TEXT_FIT, showCheck: false }, { className: 'when-not-line' }),
        field('', 'checkbox', 'wrap', { text: 'ins.wrapToShape' }, { ...notLatex, help: 'ins.wrapToShapeHelp' }),
        field('ins.innerMargins', 'number/pair', ['textPaddingX', 'textPaddingY'],
          { first: ['↔', 'ins.horizontalInnerMargin'], second: ['↕', 'ins.verticalInnerMargin'], linkLabel: 'ins.linkTextMargins', linkVariant: 'lock' }),
      ], 'shape'),
      typographySection(),
      sec('geometry', 'ins.geometry', 'pGeometry', [
        field('ins.position', 'number/pair', ['x', 'y'],
          { binding: 'geo', first: ['X', 'ins.positionX'], second: ['Y', 'ins.positionY'] }, { tooltip: 'ins.positionHelp' }),
        field('ins.size', 'number/pair', ['w', 'h'], { binding: 'geo',
          first: ['ins.geometryWidthShort', 'ins.geometryWidth'], second: ['ins.geometryHeightShort', 'ins.geometryHeight'],
          linkLabel: 'ins.maintainAspectRatio', linkVariant: 'lock' }, { ...shape, tooltip: 'ins.dimensionsHelp' }),
        field('ins.rotation', 'number/angle', 'rotation', {}, { ...transform, help: 'ins.rotationHelp' }),
        field('ins.flip', 'button/group', ['flipH', 'flipV'], { buttons: [
          { icon: 'flipH', className: '', title: 'ins.flipHorizontal', ariaLabel: 'ins.flipHorizontal' },
          { icon: 'flipV', className: '', title: 'ins.flipVertical', ariaLabel: 'ins.flipVertical' },
        ] }, transform),
      ]),
      sec('align', 'ins.alignment', 'pAlign', [
        field('ins.alignTo', 'select/text', 'alignTo', { binding: 'pref', options: [['shape', 'ins.firstSelectedObject'], ['canvas', 'ins.area']] }),
        field('', 'slot', null, { className: 'align-grid', fields: [
          ['left', 'alLeft', 'ins.alignLeftEdges'], ['hcenter', 'alHCenter', 'ins.alignHorizontalCenters'],
          ['right', 'alRight', 'ins.alignRightEdges'], ['spreadH', 'spreadH', 'ins.spreadHorizontally'],
          ['top', 'alTop', 'ins.alignTopEdges'], ['vcenter', 'alVCenter', 'ins.alignVerticalCenters'],
          ['bottom', 'alBottom', 'ins.alignBottomEdges'], ['spreadV', 'spreadV', 'ins.spreadVertically'],
        ].map(([property, icon, title]) => field('', 'button', property,
          { binding: 'align', className: '', icon, title, ariaLabel: title }, { bare: true })) }, { bare: true }),
      ], 'selected'),
    ]);

    describePage('properties', [
      sec('connections', 'ins.connections', 'pConnect', [
        field('', 'checkbox', 'allowConnections', { text: 'ins.allowConnectionsFromLines' }),
        field('', 'checkbox', 'labelLines', { text: 'ins.allowShapesToBecomeLabels' }),
      ], 'shape'),
      sec('action', 'ins.linksAndActions', 'pAction', [
        field('ins.onClick', 'select/text', 'action.type', { options: [['none', 'ins.doesNothing'], ['url', 'ins.opensAURL'], ['canvas', 'ins.jumpsToArea'], ['next', 'ins.jumpsToNextArea'], ['prev', 'ins.jumpsToPreviousArea'], ['layer', 'ins.showsOrHidesALayer']] }),
        field('ins.url', 'text', 'action.url', { placeholder: 'https://' }, { className: 'when-url' }),
        field('ins.area', 'select/text', 'action.canvas', { source: 'canvases' }, { className: 'when-canvas' }),
        field('ins.layer', 'select/text', 'action.layer', { source: 'layers' }, { className: 'when-layer' }),
        hint('ins.tryTheActionsWithTheBrowse'),
      ], 'selected'),
      sec('note', 'ins.notes', 'pNote', [
        field('', 'textarea', 'notes', { placeholderKey: 'ins.aNoteAboutThisObject' }, { bare: true }),
      ], 'selected'),
      objectDataSection(),
    ]);

    describePage('canvas', [
      sec('csize', 'ins.size', 'pCanvasSize', [
        field('ins.mode', 'select/text', 'mode', { ...canvas, options: [['flexible', 'ins.flexible'], ['fixed', 'ins.fixed']] }),
        group('ins.pages', [
          control('number', 'pagesX', { ...canvas, unit: '↔', min: 1, step: 1 }),
          control('number', 'pagesY', { ...canvas, unit: '↕', min: 1, step: 1 }),
        ], fixed),
        field('ins.size', 'readout', null, { className: 'readout', id: 'canvas-size-readout' }),
        field('', 'checkbox', 'showPageBreaks', { ...canvas, text: 'ins.showPageBreaks' }, fixed),
        hint('ins.aFlexibleAreaIsASingle', 'when-flexible'),
      ], 'canvas'),
      sec('cfill', 'ins.background', 'pBackground', [
        field('', 'select/text', 'fill.type', { ...canvas, ariaLabel: 'ins.type', options: [['solid', 'ins.solid'], ['none', 'ins.transparent']] }),
        field('', 'placeholder', 'area-color', { caption: 'ins.color', fields: [
          field('ins.color', 'color/well', 'fill.color', { ...canvas, colors: Fields.CANVAS_PALETTE, swatchBinding: 'swatch-c' }),
        ] }, { bare: true }),
      ], 'canvas'),
      sec('bgimage', 'ins.backgroundImage', 'pImage', [
        field('', 'placeholder', 'area-background-file', { caption: 'ins.backgroundImage', fields: [
          buttons(button('setBg', 'ins.setImage'), button('removeBg', 'ins.remove')),
        ] }, { bare: true }),
        field('ins.opacity', 'number/range', 'background.opacity', { ...canvas, min: 0, max: 1, step: 0.05, readout: 'percent' }),
        field('ins.bgSpread', 'select/text', 'background.repeat', { ...canvas, options: [['area', 'ins.bgOnce'], ['page', 'ins.bgEveryPage']] }, fixed),
      ], 'canvas'),
      sec('units', 'ins.units', 'pUnits', [
        field('ins.rulerUnits', 'select/text', 'units', { ...canvas, options: Object.keys(M.UNITS).map(k => [k, 'unit.option.' + k]) }),
        group('ins.scale', [
          control('unit-equation'),
          control('number', 'scale', { ...canvas, unit: 'px', min: 0.001, ariaLabel: 'ins.pixelsPerUnit' }),
        ]),
        hint('ins.howManyDrawingPixelsAt100'),
      ], 'canvas'),
      sec('grid', 'ins.grid', 'pGrid', [
        field('ins.majorSpacing', 'number', 'grid.major', { ...canvas, unit: 'length', min: 0.01 }),
        field('ins.minorSteps', 'number', 'grid.minor', { ...canvas, unit: '', min: 1, step: 1 }),
        field('', 'checkbox', 'grid.show', { ...canvas, text: 'ins.showGridLines' }),
        field('', 'checkbox', 'grid.showMajor', { ...canvas, text: 'ins.majorLines' }),
        field('', 'checkbox', 'grid.snap', { ...canvas, text: 'ins.snapToGrid' }),
        field('', 'checkbox', 'grid.front', { ...canvas, text: 'ins.gridInFront' }),
        field('', 'checkbox', 'grid.print', { ...canvas, text: 'ins.printGrid' }),
      ], 'canvas'),
      sec('cdata', 'ins.areaData', 'pData', [
        field('ins.name', 'text', 'name', canvas),
        field('', 'textarea', 'notes', { ...canvas, placeholderKey: 'ins.areaNote' }, { bare: true }),
      ], 'canvas'),
    ]);

    describePage('document', [
      sec('margins', 'ins.margins', 'pMargins', [
        field('', 'checkbox', 'margins.usePrinter', { ...document, text: 'ins.usePrinterMargins' }),
        group('ins.topBottom', ['top', 'bottom'].map(side => control('number', 'margins.' + side, { ...document, unit: 'length' }))),
        group('ins.leftRight', ['left', 'right'].map(side => control('number', 'margins.' + side, { ...document, unit: 'length' }))),
      ], 'document'),
      sec('defaults', 'ins.defaultSettings', 'gear', [
        hint('ins.newDocumentsStartAsABlank'),
        buttons(button('setDefaults', 'ins.setCurrentAsDefault', { className: 'push primary' })),
        buttons(button('restoreDefaults', 'ins.restoreFactoryDefaults')),
        block(() => '<p class="hint defaults-info"></p>'),
      ], 'document'),
      sec('docdata', 'ins.documentData', 'pDocData', [
        field('ins.title', 'text', 'title', document),
        field('ins.subject', 'text', 'info.subject', document),
        field('ins.authors', 'text', 'info.authors', document),
        field('ins.version', 'text', 'info.version', document),
        field('ins.copyright', 'text', 'info.copyright', document),
        field('', 'textarea', 'info.description', { ...document, placeholderKey: 'ins.description' }, { bare: true }),
      ], 'document'),
    ]);
  }

  describeInspector();
})();
