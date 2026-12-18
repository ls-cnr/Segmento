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

/* Segmento — the classic inspector: its panes, their fields, applying a value to the selection, the generic buttons.
 * In js/ui.js until phase C6 of the refactoring split it (docs/ANALISI_REFACTORING.md §10). What it takes from js/ui.js
 * comes from UI.kit; js/ui.js reaches the functions below through small forwarding functions of the same name. */
(function () {
  const M = window.Model, R = window.Render, I = window.Icons, App = window.App;
  const { $, $$, esc, fmt, prefs, savePrefs, tr, getPath, setPath, INSPECTOR_COMMANDS, refreshToolbar, collapsedPanes, savePanes, setAsDefaults, restoreDefaults, refreshAll, buildStencils } = UI.kit;
  const { lab } = Fields;

  const pane = (id, title, icon, body, forWhat = 'any') =>
    `<section class="pane${collapsedPanes.has(id) ? ' collapsed' : ''}" data-pane="${id}" data-for="${forWhat}">
      <header><span class="disc">▸</span><span class="pane-icon">${I[icon]}</span><span class="pane-title"${lab(title)}</span><span class="pane-summary"></span></header>
      <div class="pane-body">${body}</div></section>`;

  const FONTS = ['Helvetica', 'Helvetica Neue', 'Arial', 'Avenir Next', 'Futura', 'Gill Sans', 'Georgia', 'Times New Roman', 'Palatino', 'Menlo', 'Courier New', 'American Typewriter', 'Marker Felt', 'Chalkboard SE', 'Optima', 'Verdana'];
  const SWATCHES = Fields.PALETTE; // kept in UI.parts for older callers

  function buildInspector() {
    const ins = $('#inspector');

    ins.innerHTML = `
      <div class="ins-tabs">
        <button data-tab="object" data-i18n-title="ins.object1">${I.tabObject}</button>
        <button data-tab="properties" data-i18n-title="ins.properties2">${I.tabProperties}</button>
        <button data-tab="canvas" data-i18n-title="ins.area3">${I.tabCanvas}</button>
        <button data-tab="document" data-i18n-title="ins.document4">${I.tabDocument}</button>
        <button data-tab="stencils" data-i18n-title="ins.stencils5">${I.tabStencils}</button>
      </div>
      <div class="ins-heading" id="ins-heading"></div>
      <div class="ins-scroll">
        <div class="ins-page" data-page="object">${Inspector.html('object', pane)}</div>
        <div class="ins-page" data-page="properties">${Inspector.html('properties', pane)}</div>
        <div class="ins-page" data-page="canvas">${Inspector.html('canvas', pane)}</div>
        <div class="ins-page" data-page="document">${Inspector.html('document', pane)}</div>
        <div class="ins-page" data-page="stencils" id="stencil-browser"></div>
      </div>
      <div class="style-tray" id="style-tray"></div>`;

    Fields.bindInspectorHelp(ins);
    I18n.apply(ins);
    $$('.ins-tabs button', ins).forEach(b => b.onclick = () => setInspectorTab(b.dataset.tab));
    ins.addEventListener('click', (e) => {
      const h = e.target.closest('.pane > header');
      if (h) {
        const p = h.parentElement;
        if (e.altKey) $$('.pane', p.parentElement).forEach(x => x.classList.toggle('collapsed', x !== p));
        else if (e.shiftKey) { const c = !p.classList.contains('collapsed'); $$('.pane', p.parentElement).forEach(x => x.classList.toggle('collapsed', c)); }
        else p.classList.toggle('collapsed');
        savePanes();
      }
    });
    bindInspector(ins);
    buildStencils();
  }

  function setInspectorTab(t) { if (window.ModernUI?.ready) ModernUI.inspect(t); }

  // ---- applying values ----
  const labelOptions = new Map(Inspector.get('label').fields.filter(field => field.property)
    .map(field => [field.property, field.params.options.map(([value]) => value)]));
  const END_SIZES = ['tailScale', 'headScale'];
  const arrowSize = (o, key) => +o[key] || 1;
  const endSizeChanges = (o, path, value, initial) =>
    END_SIZES.map((key, index) => o.linkEndSizes || key === path ? value : initial[index]);
  const branchesOnly = targets => targets.length > 0 && targets.every(o => o.type === 'line' && Kinds.is(o, 'branch'));

  function setObjectValue(o,path,value){
    if (path.startsWith('innerShadow')) { if (o.type === 'line') return; if (!o.innerShadow) o.innerShadow = M.clone(M.INNER_SHADOW); }
    if (path.startsWith('shadow.') && !o.shadow) o.shadow = M.clone(M.SHADOW);
    if (END_SIZES.includes(path)) {
      const values = endSizeChanges(o, path, value, END_SIZES.map(key => o[key]));
      END_SIZES.forEach((key, index) => { if (values[index] !== undefined) o[key] = values[index]; });
    } else setPath(o, path, value);
    if (path === 'linkEndSizes' && value && o.head !== undefined) o.tailScale = arrowSize(o, 'headScale');
  }
  function fieldTargets(path) {
    const imageProperty = path.startsWith('image.');
    const shapesOnly = imageProperty || path === 'image' || ['keepAspect', 'rotation', 'shape', 'linkTextPadding', 'textPaddingX', 'textPaddingY'].includes(path) || /^(fill|innerShadow|textShadow)\./.test(path) || path.startsWith('shadow.') && !!App.selectedDiagram?.();
    const linesOnly = path === 'hops' || path === 'lineType' || labelOptions.has(path);
    return App.targets().filter(o => (!shapesOnly || o.type !== 'line') && (!linesOnly || o.type === 'line')
      && (!imageProperty || !!o.image?.src) && (o.id.startsWith('style-') || Kinds.can(o, 'modify')));
  }

  const fontSize = o => +o.font?.size || 12;
  const lineSpacing = o => Math.round((o.font?.lineHeight || (o.type === 'line' ? 1.4 : 1.2)) * 100); // shown in %
  function stepFontSize(size, steps) {
    const sizes = R.STANDARD_SIZES, current = sizes.indexOf(size);
    if ((steps > 0 && size >= sizes.at(-1)) || (steps < 0 && size <= sizes[0])) return size;
    const index = current >= 0 ? current : sizes.filter(value => value < size).length - (steps > 0 ? 1 : 0);
    return sizes[Math.max(0, Math.min(sizes.length - 1, index + steps))];
  }
  function closestIndex(values, size) {
    return values.reduce((best, value, index, sizes) =>
      Math.abs(value - size) < Math.abs(sizes[best] - size) ? index : best, 0);
  }

  function applyAll(path, value, relative = false) {
    if (END_SIZES.includes(path))value=Math.max(.5,Math.min(3,Number(value)||1));
    if(path==='fill.angle')value=Fields.normalizeAngle(value);
    if ((path === 'stroke.width' || /^(innerShadow|shadow)\.(blur|distance)$/.test(path)) && !relative) value = Math.max(0, Number(value) || 0);
    if (path === 'radius' && !relative) value = Math.max(0, Number(value) || 0);
    if (path === 'font.size' && !relative) value = Math.max(1, Number(value) || 1);
    const editable = fieldTargets(path);
    if (!editable.length) return;
    const isStyle = editable[0].id.startsWith('style-');
    if (!isStyle) App.checkpoint();
    editable.forEach(o => {
      if (getPath(o, path.split('.')[0]) === undefined && path.includes('.') && !['action', 'image', 'font', 'innerShadow'].includes(path.split('.')[0])) return;
      if (path === 'fill.color' && o.fill?.type === 'none') o.fill.type = 'solid';
      if (path.startsWith('font') && !o.font) o.font = M.clone(M.defaultShapeStyle().font);
      if (path === 'lineType' && value === 'bezier' && o.type === 'line' && o.points && o.points.length > 1 && o.lineType !== 'bezier') { o.lineType = 'curved'; M.ensureHandles(o, App.find); }
      if (path === 'shape' && o.type !== 'line') delete o.sagoma; // a built-in shape: no longer a custom one
      if (['magnets', 'shape'].includes(path) && o.type !== 'line' && !isStyle) App.keepMagnets(o, () => setObjectValue(o, path, value));
      else if (path === 'labelMode' && o.type === 'line' && !isStyle) {
        // pinned: the label keeps its place (or sits just above the line); leader: it starts up and to the right of the anchor
        const before = o.text ? R.lineLabelBox(o, App.find) : null;
        setObjectValue(o, path, value);
        if (before && value === 'leader') { delete o.labelAt; const b = R.lineLabelBox(o, App.find); o.labelAt = { x: b.cx, y: b.cy }; }
        if (before && value === 'pinned') { const A = R.labelAnchor(o, App.find), dx = before.cx - A.x, dy = before.cy - A.y, ux = Math.cos(A.a), uy = Math.sin(A.a); o.labelOffset = { t: dx * ux + dy * uy, n: dx * uy - dy * ux }; if (Math.hypot(dx, dy) < 1) delete o.labelOffset; }
      }
      else if (path === 'textFit' && o.type !== 'line' && !isStyle) {
        // «Envelope distortion» is the fifth behaviour of the text (kept as textEnvelope in the file); the others end it
        if (value === 'envelope') o.textEnvelope = true; else { delete o.textEnvelope; o.textFit = value; }
      }
      else if (path === 'image.placement') {
        const { nw, nh, scale } = o.image;
        if (value !== 'stretch' && nw && nh && scale === 1 && (nw > o.w || nh > o.h)) {
          o.image.scale = Math.min(o.w / nw, o.h / nh);
        }
        setObjectValue(o, path, value);
      }
      else if (path === 'textMode' && !isStyle) App.convertTextMode(o, value);
      else if (path === 'font.lineHeight') setObjectValue(o, path, Math.max(.5, Math.min(4, value / 100)));
      else if (path === 'font.size' && relative) setObjectValue(o, path, stepFontSize(fontSize(o), value));
      else if (relative) setObjectValue(o, path, Math.max(0, Math.round((getPath(o, path) + value) * 1000) / 1000));
      else setObjectValue(o, path, value);
      if (path === 'labelMode' && value === 'path' && o.type === 'line' && !isStyle && App.textModeOf(o) !== 'simple') App.convertTextMode(o, 'simple'); // along the path: simple text only
      if (path === 'textFit' && value === 'resize' && o.type !== 'line') App.autosize(o, !o.isText);
      if ((path.startsWith('font') || path === 'textMode' || /^textPadding[XY]?$/.test(path)) && M.autoText(o)) App.autosize(o);
      if (path === 'textMode' && value === 'latex' && window.MathTeX && !MathTeX.ready) MathTeX.load();
    });
    if (isStyle) refreshAll(); else App.changed();
  }
  function lengthFactor(measure, unit) {
    return unit ? M.UNITS[unit].f * measure.f / M.UNITS[measure.key].f : measure.f;
  }

  function editGeometry(key, relative) {
    const doc = App.doc, diagram = App.selectedDiagram(), measure = M.measure(App.canvas());
    const dimension = key === 'w' || key === 'h';
    const targets = App.selectedObjects().filter(o => !App.isLocked(o) && (!dimension || o.type !== 'line'));
    const bounds = diagram ? Layout.bounds(diagram) : null;
    const items = diagram ? (bounds && !diagram.locked ? [diagram] : []) : targets;
    const states = items.map(o => diagram ? bounds : o.type === 'line' ? M.bbox([o], App.find) : { x: o.x, y: o.y, w: o.w, h: o.h });
    const restore = items.map((o, i) => {
      if (diagram) {
        const layout = M.clone(o.layout);
        const objects = o.objects.map(part => [part, M.clone(part)]);
        return () => {
          o.layout = M.clone(layout);
          for (const [part, original] of objects) {
            for (const name of Object.keys(part)) if (!Object.hasOwn(original, name)) delete part[name];
            Object.assign(part, M.clone(original));
          }
        };
      }
      if (o.type === 'line') {
        const points = M.clone(o.points), label = o.labelAt;
        return () => { o.points = M.clone(points); if (label) o.labelAt = label; };
      }
      return () => Object.assign(o, states[i]);
    });
    let changes;
    const write = () => {
      for (const [i, value] of changes) {
        const o = items[i], b = states[i];
        if (diagram) {
          if (dimension) Layout.fit(o, key === 'w' ? value : b.w, key === 'h' ? value : b.h);
          else {
            App.shiftDiagram(o, key === 'x' ? value - b.x : 0, key === 'y' ? value - b.y : 0);
            Layout.apply(o);
          }
        } else if (o.type === 'line') {
          App.moveObjects([o], key === 'x' ? value - b.x : 0, key === 'y' ? value - b.y : 0);
        } else {
          o[key] = value;
          if (dimension && o.keepAspect && b[key]) {
            const other = key === 'w' ? 'h' : 'w';
            o[other] = b[other] * value / b[key];
          }
        }
      }
    };
    const reset = () => { for (const [i] of changes || []) restore[i](); };
    const render = () => { App.render(); refreshInspectorValues(); };
    return {
      preview(value, unit) {
        reset();
        const length = value * lengthFactor(measure, unit);
        changes = states.flatMap((b, i) => {
          if (!b) return [];
          const next = length + (relative ? b[key] : 0);
          const val = dimension ? Math.max(diagram ? 20 : 1, next) : next;
          return val === b[key] ? [] : [[i, val]];
        });
        write();
        render();
      },
      finish(commit) {
        if (!changes?.length) return;
        reset();
        if (App.doc !== doc) return;
        if (!commit) { render(); return; }
        App.checkpoint();
        write();
        App.changed();
      },
    };
  }

  function applyGeo(key, value) {
    const edit = editGeometry(key, false);
    edit.preview(value);
    edit.finish(true);
  }

  // Preview an edit on the original targets and put only its final values in history.
  function previewEdit(targets, section, keys, valuesFor, finalize) {
    const doc = App.doc;
    const initial = targets.map(o => keys.map(k => (section ? o[section] : o)[k]));
    const style = targets[0]?.id.startsWith('style-');
    let values;
    const write = rows => targets.forEach((o, i) => keys.forEach((key, j) => {
      const target = section ? o[section] : o;
      if (rows[i][j] === undefined) delete target[key];
      else target[key] = rows[i][j];
    }));
    const render = () => { App.render(); refreshInspectorValues(); };
    return {
      preview(value, unit) {
        values = targets.map((o, i) => valuesFor(o, initial[i], value, unit));
        write(values);
        render();
      },
      finish(commit) {
        if (!values || !targets.length) return;
        write(initial);
        if (App.doc !== doc) return;
        if (!commit || initial.every((row, i) => row.every((v, j) => v === values[i][j]))) { render(); return; }
        if (!style) App.checkpoint();
        write(values);
        if (finalize) targets.forEach(finalize);
        if (style) refreshAll(); else App.changed();
      },
    };
  }

  function shapeOption(id, object) {
    if (id.startsWith('sagoma:')) {
      const def = window.ShapeLib?.find(id.slice(7));
      if (def) return { id, name: def.name, icon: ShapeLib.icon(def, 22) };
    }
    const key = object?.shape || id;
    const corner = object?.radius && object.w && object.h ? object.radius * Math.min(20 / object.w, 16 / object.h) : 0;
    const path = M.SHAPES[key]?.(20, 16, corner, object || {});
    const icon = path ? `<svg viewBox="-2 -2 24 20" aria-hidden="true"><path d="${esc(path)}"/></svg>` : '';
    return { id, name: M.shapeLabel(key), icon };
  }

  const hasFont = family => window.StyleKit?.hasFont(family) ?? true;

  function bindInspector(ins) {
    Fields.bindPopovers(ins, {
      colors: role => window.StyleKit?.kit ? StyleKit.colorsFor(role) : Fields.PALETTE,
      colorLabel: color => window.StyleKit?.kit ? StyleKit.colorLabel(color) : color.toUpperCase(),
      choose: (key, value, binding) => binding === 'ck' ? setCanvas(key, value) : applyAll(key, value),
      fonts: () => window.StyleKit?.kit?.fonts ?? FONTS,
      hasFont,
      shapes: () => {
        const kit = window.StyleKit;
        const library = new Set(kit?.kit ? kit.library() : M.SHAPE_NAMES);
        return (kit?.kit ? kit.kitShapes() : M.SHAPE_NAMES).filter(name => library.has(name)).map(name => shapeOption(name));
      },
      chooseShape: name => {
        if (name.startsWith('sagoma:')) window.ShapeLib?.applySelection(name.slice(7));
        else applyAll('shape', name);
      },
      editAngle: (key, group) => {
        if ($('[data-layout-k]', group)) return ModernUI.editLayoutAngle(key);
        if (key === 'rotation') {
          return previewEdit(fieldTargets(key).filter(o => o.type !== 'line'), null, ['rotation'],
            (o, initial, angle) => [angle]);
        }
        const section = key.split('.')[0];
        return previewEdit(fieldTargets(key).filter(o => o[section]), section, ['angle'],
          (o, initial, angle) => [Fields.fromDialAngle(angle)]);
      },
      step: (input, delta) => {
        if (input.dataset.layoutK) ModernUI.stepLayoutNumber(input, delta);
        else if (!Inspector.dispatch('step', { target: input, delta }) && input.dataset.k) applyAll(input.dataset.k, delta, true);
        else if (input.dataset.ck || input.dataset.dk) { // the area and the document: step the field, then commit it as typed
          const min = input.min === '' ? -Infinity : +input.min, max = input.max === '' ? Infinity : +input.max;
          input.value = Fields.showNum(+Math.max(min, Math.min(max, (Fields.parseNum(input.value) ?? 0) + delta)).toFixed(4));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
    });
    const offsetTargets = () => fieldTargets('textShadow.dx').filter(o => R.textShadowOf(o));
    ins._cancelOffsetEdit = Fields.bindNumberPairs(ins, {
      edit(key, relative, slider) {
        if (['x', 'y', 'w', 'h'].includes(key)) return editGeometry(key, relative);
        if (END_SIZES.includes(key)) {
          const scale = +slider.dataset.displayScale, axis = END_SIZES.indexOf(key);
          return previewEdit(fieldTargets(key), null, END_SIZES, (o, initial, value) => {
            if (relative && value === 0) return initial;
            const start = relative ? initial[axis] || 1 : 0;
            const size = Math.max(+slider.min, Math.min(+slider.max, value + start * scale)) / scale;
            return endSizeChanges(o, key, size, initial);
          });
        }
        const measure = M.measure(App.canvas());
        if (key === 'textPaddingX' || key === 'textPaddingY') {
          const axis = key === 'textPaddingX' ? 0 : 1;
          const targets = fieldTargets(key);
          const margins = new Map(targets.map(o => [o, R.textPad(o)]));
          return previewEdit(targets, null, ['textPaddingX', 'textPaddingY'], (o, initial, value, unit) => {
            if (relative && value === 0) return initial;
            const margin = Math.max(0, value * lengthFactor(measure, unit) + (relative ? margins.get(o)[axis ? 'y' : 'x'] : 0));
            const next = [...initial];
            next[axis] = margin;
            if (o.linkTextPadding) next[1 - axis] = margin;
            return next;
          }, o => { if (M.autoText(o)) App.autosize(o); });
        }
        const axis = key.endsWith('.dx') ? 0 : 1;
        const targets = offsetTargets();
        const defaults = new Map(targets.map(o => [o, R.textShadowOf(o)[axis ? 'dy' : 'dx']]));
        return previewEdit(targets, 'textShadow', ['dx', 'dy'], (o, initial, value, unit) => {
          if (relative && value === 0) return initial;
          const factor = lengthFactor(measure, unit);
          const next = value * factor + (relative ? initial[axis] ?? defaults.get(o) : 0);
          const offsets = [...initial];
          offsets[axis] = next;
          if (o.textShadow.linkOffsets) offsets[1 - axis] = next;
          return offsets;
        });
      },
      toggle(link, linked) {
        if (link.closest('.field-pair').querySelector('[data-geo]')) {
          applyAll('keepAspect', linked);
          return;
        }
        if (link.closest('.field-pair').querySelector('[data-k="textPaddingX"]')) {
          applyAll('linkTextPadding', linked);
          return;
        }
        if (link.closest('.field-pair').querySelector('[data-k="tailScale"]')) {
          applyAll('linkEndSizes', linked);
          return;
        }
        const targets = offsetTargets();
        if (!targets.length) return;
        App.checkpoint();
        for (const o of targets) {
          if (linked) o.textShadow.linkOffsets = true;
          else delete o.textShadow.linkOffsets;
        }
        App.changed();
      },
      restore: refreshInspectorValues,
    });
    const valOf = el => {
      if (el.type === 'checkbox') return el.checked;
      if (el.hasAttribute('data-range-values')) return Fields.indexedValues(el)[+el.value];
      if (el.dataset.log !== undefined) return Math.pow(10, parseFloat(el.value));
      if (el.type === 'number' || el.type === 'range') {
        const scale = +(el.dataset.displayScale ?? 1);
        return parseFloat(el.value) * (el.hasAttribute('data-len') ? lenF(el) : 1) / scale;
      }
      return el.value;
    };
    let rangeEdit;
    const targetIds = () => App.targets().map(o => o.id).join('|');
    function closeRangeEditor(commit, restoreFocus = false) {
      if (!rangeEdit) return;
      const { property, input, readout, doc, targets } = rangeEdit;
      rangeEdit = null;
      const value = input.valueAsNumber;
      input.hidden = true;
      readout.hidden = false;
      if (commit && Number.isFinite(value) && doc === App.doc && targets === targetIds()) {
        applyAll(property, Math.max(+input.min, Math.min(+input.max, value)) / +readout.dataset.displayScale);
      }
      if (restoreFocus) readout.focus();
    }
    ins.addEventListener('click', ev => {
      const readout = ev.target.closest('[data-range-value]');
      if (!readout) return;
      const property = readout.dataset.rangeValue, input = readout.nextElementSibling;
      const value = common(App.targets(), property);
      rangeEdit = { property, input, readout, doc: App.doc, targets: targetIds() };
      input.value = value === '__mixed__' ? '' : fmt((value ?? 0) * +readout.dataset.displayScale);
      readout.hidden = true;
      input.hidden = false;
      input.focus();
      input.select();
    });
    ins.addEventListener('focusout', ev => {
      if (ev.target === rangeEdit?.input) closeRangeEditor(true);
    });
    ins.addEventListener('keydown', ev => {
      if (ev.target !== rangeEdit?.input || !['Enter', 'Escape'].includes(ev.key)) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      closeRangeEditor(ev.key === 'Enter', true);
    }, true);
    ins._cancelRangeEdits = () => closeRangeEditor(false);
    const fileDrop = target => target.closest('.irow')?.querySelector('[data-file-property="image"]');
    ins.addEventListener('dragover', ev => {
      const field = fileDrop(ev.target);
      if (!field || !ev.dataTransfer.types.includes('Files')) return;
      ev.preventDefault();
      const editable = fieldTargets('image').length > 0;
      ev.dataTransfer.dropEffect = editable ? 'copy' : 'none';
      field.classList.toggle('file-dragover', editable);
    });
    ins.addEventListener('dragleave', ev => {
      const field = fileDrop(ev.target);
      if (field && !field.contains(ev.relatedTarget)) field.classList.remove('file-dragover');
    });
    ins.addEventListener('drop', ev => {
      const field = fileDrop(ev.target), file = ev.dataTransfer.files[0];
      if (!field || !file) return;
      ev.preventDefault();
      ev.stopPropagation();
      field.classList.remove('file-dragover');
      imageFileEdit(field).load(file);
    });
    ins.addEventListener('keydown', ev => {
      const current = ev.target.closest('[data-keyboard-segments] button');
      if (!current || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
      const buttons = $$('button:not(:disabled)', current.parentElement);
      if (!buttons.length) return;
      const index = ev.key === 'Home' ? 0 : ev.key === 'End' ? buttons.length - 1
        : (buttons.indexOf(current) + (ev.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      ev.preventDefault();
      ev.stopPropagation();
      buttons[index].focus();
      buttons[index].click();
    }, true);
    ins.addEventListener('change', (e) => {
      const el = e.target;
      if (el.hasAttribute('data-pair-input')) return;
      el._typing = false;
      if (ins._liveEdit?.element === el) {
        const wasStyle=ins._liveEdit.isStyle;ins._liveEdit=null;
        if(wasStyle)refreshAll();else App.changed();refreshInspectorValues();return;
      }
      if (el.dataset.k) {
        let v = valOf(el);
        if (el.type === 'number' && isNaN(v)) return;
        if (el.hasAttribute('data-angle-input')) v = el.dataset.k === 'rotation' ? Fields.normalizeAngle(v) : Fields.fromDialAngle(v);
        if (el.dataset.k === 'magnets' && v !== '' && !isNaN(+v)) v = +v;
        applyAll(el.dataset.k, v);
        if (el.type === 'number') {
          const actual = common(App.targets(), el.dataset.k);
          if (el.dataset.k === 'font.lineHeight' && actual === '__mixed__') el.value = '';
          if (typeof actual === 'number') {
            el.value = fmt(el.hasAttribute('data-angle-input') && el.dataset.k !== 'rotation' ? Fields.toDialAngle(actual) : el.dataset.len !== undefined ? actual / lenF(el) : actual);
          }
        }
      } else if (el.dataset.geo) { const v = parseFloat(el.value); if (!isNaN(v)) applyGeo(el.dataset.geo, v); }
      else if (el.dataset.ck) { setCanvas(el.dataset.ck, valOf(el)); }
      else if (el.dataset.dk) { App.checkpoint(); setPath(App.doc, el.dataset.dk, valOf(el)); App.changed(); }
      else if (el.dataset.pref) { prefs[el.dataset.pref] = el.value; savePrefs(); }
    });
    // live updates for color wells and sliders
    ins.addEventListener('input', (e) => {
      const el = e.target;
      if (el.tagName === 'INPUT' && !['color', 'range', 'checkbox'].includes(el.type)) el._typing = true;
      if ((el.type === 'color' || el.type === 'range') && (el.dataset.k || el.dataset.ck)) {
        if (ins._liveEdit?.element !== el) {
          ins._liveEdit={element:el,isStyle:!el.dataset.ck&&App.targets().every(o=>o.id.startsWith('style-'))};
          if (App.selectedObjects().length || el.dataset.ck) App.checkpoint();
        }
        const v = el.type === 'range' ? valOf(el) : el.value;
        if (el.dataset.k) {
          fieldTargets(el.dataset.k).forEach(o => {
            setObjectValue(o, el.dataset.k, v);
            if (['font.size', 'font.tracking'].includes(el.dataset.k) && M.autoText(o)) App.autosize(o);
          });
        } else { setPath(canvasTarget(), el.dataset.ck, v); inheritanceAfterEdit(el.dataset.ck); }
        App.render();
        if(App.selectedObjects().length||el.dataset.ck)App.setDirty(true);
        refreshToolbar(); refreshInspectorValues();
      }
    });
    ins.addEventListener('click', (e) => {
      const st = e.target.closest('[data-step]');
      if (st) {
        const inp = st.closest('.num').querySelector('input');
        const step = parseFloat(inp.step) > 0 ? parseFloat(inp.step) : 1;
        const cur = parseFloat(inp.value) || 0;
        let v = cur + (+st.dataset.step) * (e.shiftKey ? step * 10 : step);
        if (inp.min !== '' && v < parseFloat(inp.min)) v = parseFloat(inp.min);
        inp.value = fmt(v);
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      const sb = e.target.closest('.seg button[data-v]');
      if (sb) {
        const segEl = sb.closest('.seg');
        if (segEl.dataset.segK) applyAll(segEl.dataset.segK, sb.dataset.v);
        if (segEl.dataset.segCk) setCanvas(segEl.dataset.segCk, sb.dataset.v);
        return;
      }
      const tg = e.target.closest('[data-toggle]');
      if (tg) { applyAll(tg.dataset.toggle, !tg.classList.contains('on')); return; }
      const sw = e.target.closest('.swatches i');
      if (sw) {
        const s = sw.parentElement;
        if (s.dataset.swatch) applyAll(s.dataset.swatch, sw.dataset.c);
        else setCanvas(s.dataset.swatchC, sw.dataset.c);
        return;
      }
      const al = e.target.closest('[data-align]');
      if (al) { App.align(al.dataset.align, prefs.alignTo === 'canvas'); return; }
      const cmd = e.target.closest('[data-cmd]');
      if (cmd) { const id = INSPECTOR_COMMANDS[cmd.dataset.cmd]; if (id) Commands.run(id); else runCmd(cmd.dataset.cmd); }
    });
    // Commit direct numeric entries on focus exit too (including scripted/accessibility input).
    ins.addEventListener('focusout',e=>{
      const el=e.target;if(el.type!=='number'||!el.dataset.k||el.value==='')return;
      const value = valOf(el);
      if (!Number.isFinite(value)) return;
      const actual = common(App.targets(), el.dataset.k);
      if (el.dataset.k === 'font.lineHeight' && (!el._typing || typeof actual === 'number' && fmt(actual) === fmt(value))) return;
      const modelValue = el.hasAttribute('data-angle-input') && el.dataset.k !== 'rotation' ? Fields.fromDialAngle(value) : value;
      const same = typeof actual === 'number' && el.hasAttribute('data-len')
        ? fmt(actual / lenF(el)) === fmt(value / lenF(el)) : actual === modelValue;
      if (!same) el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // rotary dials
    ins.addEventListener('pointerdown', (e) => {
      const d = e.target.closest('.dial');
      if (!d) return;
      e.preventDefault();
      const key = d.dataset.dialK || d.dataset.dialCk;
      const r = d.getBoundingClientRect();
      let first = true;
      const move = (ev) => {
        let a = Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        a = Math.round((a + 360) % 360);
        if (first) { App.checkpoint(); first = false; }
        App.targets().filter(o => o.id.startsWith('style-') || !App.isLocked(o)).forEach(o => setPath(o, key, a));
        d.querySelector('i').style.transform = `rotate(${a}deg)`;
        App.render(); refreshInspectorValues();
      };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); App.changed(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
      move(e);
    });
    // arrow keys in number fields step values
    // a number field: Return confirms; Esc puts back the value it had when typing began, a second Esc goes back to the canvas
    ins.addEventListener('focusin', (e) => { if (e.target.type === 'number') e.target._before = e.target.value; });
    ins.addEventListener('keydown', (e) => {
      if (e.target.type !== 'number') return;
      if (e.key === 'Enter') { e.target.dispatchEvent(new Event('change', { bubbles: true })); e.target.blur(); }
      else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (e.target._before != null && e.target.value !== e.target._before) { e.target.value = e.target._before; e.target.select(); }
        else { e.target.blur(); document.getElementById('paper')?.focus?.({ preventScroll: true }); }
      }
    });
  }
  // With "Documento" selected, the area controls edit the Document's master values.
  const editingMaster = () => window.ModernUI?.entity === 'document';
  // points per unit for a length field: the Document's unit for its margins, the edited area (or master) for its settings, else the area
  function lenF(el) { return M.measure(el.dataset.dk ? M.ensureInheritance(App.doc).master : el.dataset.ck ? canvasTarget() : App.canvas()).f; }
  const canvasTarget = () => editingMaster() ? M.ensureInheritance(App.doc).master : App.canvas();
  // After an edit: a master change reaches every area that inherits it; an area edit makes that section its own.
  function inheritanceAfterEdit(path) {
    const section = M.sectionOf(path); if (!section) return;
    if (editingMaster()) M.applyMaster(App.doc);
    else { M.ensureInheritance(App.doc); App.canvas().inherit[section] = false; }
  }
  function setCanvas(path, v) {
    App.checkpoint();
    if (path === 'units') { M.setUnits(canvasTarget(), v); inheritanceAfterEdit(path); App.changed(); return; }
    // the background image belongs to the area (as «Set Image…» does): its options go to the area too
    if (path.startsWith('background.')) { const c = App.canvas(); if (!c.background) { if (path !== 'background.repeat') return; c.background = {}; } setPath(c, path, v); App.changed(); return; }
    if (path === 'scale') { const t = canvasTarget(); if (!(v > 0)) return; const real = M.UNITS[t.units]?.f || 1; if (Math.abs(v - real) < 1e-9) delete t.scale; else t.scale = v; inheritanceAfterEdit(path); App.changed(); return; }
    if (editingMaster()) {
      const m = canvasTarget();
      if (path === 'pagesX' || path === 'pagesY') { v = Math.max(1, Math.round(v)); m[path] = v; m[path === 'pagesX' ? 'minPagesX' : 'minPagesY'] = v; }
      else setPath(m, path, v);
      if (path === 'mode' && v === 'flexible') { m.minPagesX = m.pagesX = 1; m.minPagesY = m.pagesY = 1; }
      inheritanceAfterEdit(path); App.changed(); return;
    }
    const c = App.canvas();
    if (path === 'pagesX' || path === 'pagesY') {
      v = Math.max(1, Math.round(v));
      if (path === 'pagesX') c.minPagesX = v; else c.minPagesY = v;
      if (c.mode === 'fixed') { c[path] = v; c.width = c.pagesX * M.PAGE_W; c.height = c.pagesY * M.PAGE_H; }
    } else setPath(c, path, v);
    if (path === 'mode' && v === 'fixed') { c.minPagesX = c.pagesX; c.minPagesY = c.pagesY; }
    if (path === 'mode' && v === 'flexible') { c.minPagesX = 1; c.minPagesY = 1; }
    inheritanceAfterEdit(path);
    App.changed();
  }

  function runCmd(cmd) {
    const sel = App.selectedObjects().filter(o => !App.isLocked(o));
    const editable = App.targets().filter(o => !App.isLocked(o));
    if (['swapFill', 'reverseLine', 'flipH', 'flipV', 'setImage', 'removeImage', 'addData'].includes(cmd) && !editable.length) return;
    switch (cmd) {
      case 'swapFill': { App.checkpoint(); editable.forEach(o => { if (o.type !== 'line' && o.fill) [o.fill.color, o.fill.color2] = [o.fill.color2, o.fill.color]; }); App.changed(); refreshAll(); break; }
      case 'swapLineEnds': {
        const lines=editable.filter(o=>o.type==='line');if(!lines.length)return;
        App.checkpoint();for(const o of lines){[o.head,o.tail]=[o.tail,o.head];[o.headScale,o.tailScale]=[o.tailScale||1,o.headScale||1];}App.changed();break;
      }
      case 'reverseLine': {
        App.checkpoint();
        editable.filter(o => o.type === 'line').forEach(o => {
          if (o.points) { o.points.reverse(); o.points.forEach(p => { if (p.h) [p.h.ix, p.h.iy, p.h.ox, p.h.oy] = [p.h.ox, p.h.oy, p.h.ix, p.h.iy]; }); }
          [o.from, o.to] = [o.to, o.from];
          [o.head, o.tail] = [o.tail, o.head];
          if (o.umlEnds) { const { from, to } = o.umlEnds; o.umlEnds = {}; if (to) o.umlEnds.from = to; if (from) o.umlEnds.to = from; } // the ends stay with their classes
          if(o.labelPosition!==undefined)o.labelPosition=1-o.labelPosition;
        });
        App.changed(); refreshAll(); break;
      }
      case 'flipH': case 'flipV': {
        App.checkpoint(); const k = cmd; sel.forEach(o => { if (o.type !== 'line') o[k] = !o[k]; }); App.changed(); break;
      }
      case 'setImage': chooseImageFile($('#inspector [data-file-property="image"]')); break;
      case 'fitImage': { // the largest zoom at which the whole image stays inside the shape
        const imgs = editable.filter(o => o.image && o.image.nw && o.image.nh && !App.isLocked(o));
        if (!imgs.length) break;
        App.checkpoint(); imgs.forEach(o => { o.image.scale = Math.min(o.w / o.image.nw, o.h / o.image.nh); delete o.image.ox; delete o.image.oy; }); App.changed(); break;
      }
      case 'panImage': App.toggleImagePan(); break;
      case 'removeImage': {
        const imgs = fieldTargets('image').filter(o => o.image);
        if (!imgs.length) break;
        App.checkpoint();
        for (const o of imgs) { pendingImageLoads.delete(o); delete o.image; }
        App.changed();
        break;
      }
      case 'setBg': pickImage((src) => { App.checkpoint(); const old = App.canvas().background; App.canvas().background = { src, opacity: 1, mode: 'fit', ...(old?.repeat ? { repeat: old.repeat } : {}) }; App.changed(); }); break;
      case 'removeBg': App.checkpoint(); delete App.canvas().background; App.changed(); break;
      case 'setDefaults': setAsDefaults(); break;
      case 'restoreDefaults': restoreDefaults(); break;
      case 'removePoint': App.removeLinePoint(); break;
      case 'editLabel': App.beginTextEdit(App.selectedLine()); break;
      case 'retractHandles': { App.retractLineHandles(); break; }
      case 'pointCorner': { const l = App.selectedLine(); if (l && App.selPoint) App.setLinePointCorner(!l.points[App.selPoint.index].corner); break; }
      case 'straighten': App.straightenLine(); break;
      case 'addData': Inspector.get('data').addPair(); break;
      case 'combine': {
        App.combineShapes('union');
        break;
      }
    }
  }
  const pendingImageLoads = new WeakMap();
  function readImageFile(file, type) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(type === file.type ? file : file.slice(0, file.size, type));
    });
  }

  function imageDimensions(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ nw: image.naturalWidth, nh: image.naturalHeight });
      image.onerror = reject;
      image.src = src;
    });
  }

  function imageFileEdit(field) {
    const doc = App.doc, targets = fieldTargets('image'), types = JSON.parse(field.dataset.fileTypes);
    const selection = () => App.targets().map(o => o.id).join('|');
    const targetKey = selection();
    const status = $('[data-file-error]', field);
    status.hidden = true;
    const showError = () => {
      if (App.doc !== doc || selection() !== targetKey) return;
      status.textContent = tr('img.unreadable');
      status.hidden = false;
    };
    return {
      extensions: Object.keys(types),
      showError,
      async load(file) {
        if (!file || !targets.length || App.doc !== doc) return;
        const type = types[file.name.split('.').at(-1).toLowerCase()]
          || (Object.values(types).includes(file.type) ? file.type : '');
        if (!type) { showError(); return; }
        const request = {};
        for (const o of targets) pendingImageLoads.set(o, request);
        try {
          const src = file instanceof File ? await readImageFile(file, type) : `data:${type};base64,${file.data}`;
          const { nw, nh } = await imageDimensions(src);
          if (!nw || !nh) { showError(); return; }
          if (App.doc !== doc) return;
          const current = targets.filter(o => pendingImageLoads.get(o) === request && !App.isLocked(o) &&
            (App.find(o.id) === o || Object.values(App.styles).includes(o)));
          if (!current.length) return;
          App.checkpoint();
          for (const o of current) o.image = { src, name: file.name, nw, nh, placement: 'stretch', opacity: 1, scale: 1 };
          App.changed();
        } catch {
          if (targets.some(o => pendingImageLoads.get(o) === request)) showError();
        }
      },
    };
  }

  function chooseImageFile(field) {
    if (!field) return;
    const edit = imageFileEdit(field);
    if (window.native?.pickImage) {
      native.pickImage(edit.extensions).then(edit.load).catch(edit.showError);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = edit.extensions.map(ext => '.' + ext).join(',');
    input.onchange = () => edit.load(input.files[0]);
    input.click();
  }

  function pickImage(cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      const file = inp.files[0];
      if (!file) return;
      try {
        const src = await readImageFile(file, file.type);
        const { nw, nh } = await imageDimensions(src);
        cb(src, nw, nh);
      } catch { /* an unreadable background leaves the current one in place */ }
    };
    inp.click();
  }
  // ---- refreshing ----
  function common(objs, path) {
    const lineOptions = path === 'hops' ? ['none', 'arc', 'gap'] : labelOptions.get(path);
    if (lineOptions) {
      const values = objs.filter(o => o.type === 'line').map(o => lineOptions.includes(o[path]) ? o[path] : lineOptions[0]);
      return values.every(value => value === values[0]) ? values[0] : '__mixed__';
    }
    if (path.startsWith('image.')) {
      const field = path.slice('image.'.length);
      const defaults = { placement: 'stretch', opacity: 1, scale: 1 };
      const values = objs.filter(o => o.type !== 'line' && o.image?.src).map(o => o.image[field] ?? defaults[field]);
      return values.every(value => value === values[0]) ? values[0] : '__mixed__';
    }
    const vals = objs.map(o => {const value=path==='font.lineHeight'?lineSpacing(o):getPath(o,path);if (END_SIZES.includes(path)) return arrowSize(o, path); if (path === 'head' || path === 'tail') return value || 'none'; if(value===undefined&&path==='fill.opacity'&&o.fill)return 1;/* opaque until set */if(value===undefined&&path==='textMode')return 'simple';if((value===undefined||value===null)&&path==='magnets')return o.sagoma?undefined:'4';return value===undefined&&o.type==='line'&&path.startsWith('font.')?getPath(M.defaultShapeStyle(),path):value;});
    const defined = vals.filter(v => v !== undefined);
    if (!defined.length) return undefined;
    return defined.every(v => v === defined[0]) ? defined[0] : '__mixed__';
  }
  function refreshInspector() { if (window.ModernUI?.ready) ModernUI.inspector(); }

  function refreshInspectorValues() {
    const ins = $('#inspector'); if (!ins) return;
    const ts = App.targets();
    const sel = App.selectedObjects();
    const c = App.canvas();
    const u = M.measure(c);
    const targetKey=ts.map(o=>o.id).join('|'),selectionChanged=ins._valueTargets!==targetKey;ins._valueTargets=targetKey;
    const setCtl = (el, v) => {
      if (!selectionChanged && el === document.activeElement && el._typing && !['checkbox','color','range'].includes(el.type) && el.tagName !== 'SELECT') return; // keep what the user is typing
      if (el.type === 'checkbox') { el.checked = v === true || (v === undefined && ['allowConnections', 'font.kerning'].includes(el.dataset.k)); el.indeterminate = v === '__mixed__'; }
      else if (el.type === 'color') { el.value = v && v !== '__mixed__' ? v : '#000000'; el.parentElement.classList.toggle('mixed', v === '__mixed__'); el.parentElement.style.setProperty('--c', el.value); }
      else if (v === '__mixed__') { el.value = ''; if (el.tagName === 'SELECT') el.selectedIndex = -1; }
      else if (v === undefined) { el.value = el.tagName === 'SELECT' ? (el.options[0] && el.options[0].value) : ''; }
      else if (el.hasAttribute('data-range-values')) el.value = closestIndex(Fields.indexedValues(el), v);
      else if (el.dataset.log !== undefined && typeof v === 'number') el.value = Math.log10(Math.max(1e-6, v));
      else el.value = typeof v === 'number' ? fmt(el.dataset.len !== undefined ? v / lenF(el) : v * +(el.dataset.displayScale ?? 1)) : v;
    };
    // links point to areas and layers by id (renaming keeps them); the menus list the document's areas and the area's layers
    $$('select[data-choices]', ins).forEach(el => {
      const list = el.dataset.choices === 'canvases' ? App.doc.canvases.map(c => [c.id, c.name]) : App.canvas().layers.map(l => [l.id, l.name]);
      const key = JSON.stringify(list), q = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      if (el._choices !== key) { el._choices = key; el.innerHTML = '<option value="">—</option>' + list.map(([v, n]) => `<option value="${q(v)}">${q(n)}</option>`).join(''); }
    });
    // Existing documents can contain lengths above the previous slider maximum.
    for (const output of $$('output[data-pt]', ins)) {
      const slider = $('input[type="range"]', output.previousElementSibling);
      const maximum = Math.max(40, ...ts.map(o => Number(getPath(o, slider.dataset.k)) || 0));
      slider.max = Math.max(selectionChanged ? 40 : +slider.max, Math.ceil(maximum / 10) * 10);
    }
    for (const slider of $$('[data-pane="shape"] input[type="range"][data-k="radius"]', ins)) {
      const maximum = Math.max(40, ...ts.map(o => +o.radius || 0));
      slider.max = Math.ceil(maximum / 10) * 10 / u.f;
      slider.step = 0.5 / u.f;
      $('input[type="number"]', slider.closest('.field-number')).step = slider.step;
    }
    if (selectionChanged) {
      ins._cancelOffsetEdit?.();
      ins._cancelRangeEdits?.();
    }
    $$('[data-k]:not([data-pair-input], button)', ins).forEach(el => {
      const value = common(ts, el.dataset.k) ?? (el.dataset.k === 'font.tracking' ? 0 : undefined);
      if (el.dataset.k === 'font.lineHeight') el.placeholder = value === '__mixed__' ? tr('common.mixed') : '';
      setCtl(el, el.hasAttribute('data-angle-input') && el.dataset.k !== 'rotation' && typeof value === 'number' ? Fields.toDialAngle(value) : value);
    });
    if (selectionChanged) Fields.closePopover(ins);
    for (const palette of $$('[data-palette-key]', ins)) {
      const color = palette.dataset.paletteBinding === 'ck' ? getPath(canvasTarget(), palette.dataset.paletteKey) : common(ts, palette.dataset.paletteKey);
      const mixed = color === '__mixed__';
      const colorTrigger = palette.closest('.field-popover').previousElementSibling;
      palette.dataset.value = mixed ? '' : color || '';
      colorTrigger.classList.toggle('mixed', mixed);
      colorTrigger.style.setProperty('--sample', mixed || !color ? '#000000' : color);
      colorTrigger.setAttribute('aria-label', `${tr(colorTrigger.dataset.i18nAriaLabel)}: ${mixed ? tr('common.mixed') : color || '—'}`);
    }
    const fontTrigger = $('button.field-font', ins);
    if (fontTrigger) {
      const family = common(ts, 'font.family'), mixed = family === '__mixed__';
      const name = mixed ? tr('common.mixed') : family || '';
      const preview = $('.field-font-current', fontTrigger);
      const content = mixed || !family ? esc(name) : Fields.fontPreview(family, hasFont(family));
      if (preview.innerHTML !== content) preview.innerHTML = content;
      fontTrigger.classList.toggle('mixed', mixed);
      fontTrigger.disabled = !fieldTargets('font.family').length;
      fontTrigger.dataset.currentFont = mixed ? '' : family || '';
      fontTrigger.title = name;
      fontTrigger.setAttribute('aria-label', name ? `${tr('ins.fontFamily')}: ${name}` : tr('ins.fontFamily'));
    }
    for (const pair of $$('[data-pane="textPosition"] .field-pair', ins)) {
      const objects = ts.filter(o => o.type !== 'line');
      const margins = objects.map(R.textPad);
      for (const input of $$('[data-pair-input]', pair)) {
        const axis = input.dataset.k === 'textPaddingX' ? 'x' : 'y';
        const mixed = margins.some(value => value[axis] !== margins[0][axis]);
        if (selectionChanged) input._typing = false;
        if (!input._typing) input.value = mixed || !margins.length ? '' : Fields.showNum(fmt(margins[0][axis] / u.f));
        input.placeholder = mixed ? tr('common.mixed') : '';
      }
      for (const unit of $$('[data-pair-unit]', pair)) unit.textContent = u.abbr;
      const canEdit = fieldTargets('textPaddingX').length > 0;
      for (const control of $$('input, button', pair)) control.disabled = !canEdit;
      const link = $('[data-pair-link]', pair);
      const linked = objects.some(o => o.linkTextPadding);
      Fields.setPairLink(link, linked && !objects.every(o => o.linkTextPadding) ? 'mixed' : linked);
    }
    const arrows = $('[data-pane="arrowheads"]', ins);
    if (arrows) {
      const noTail = branchesOnly(ts);
      const editable = fieldTargets('headScale').length > 0;
      const link = $('[data-pair-link]', arrows);
      const linked = ts.some(o => o.linkEndSizes);
      Fields.setPairLink(link, linked && !ts.every(o => o.linkEndSizes) ? 'mixed' : linked);
      link.disabled = !editable || noTail;
      for (const track of $$('[data-pair-track]', arrows)) {
        const slider = $('[data-pair-range]', track);
        const key = slider.dataset.k, value = common(ts, key), disabled = !editable || key === 'tailScale' && noTail;
        const input = $(`[data-pair-input][data-k="${key}"]`, arrows);
        const text = typeof value === 'number' ? Fields.showNum(fmt(value * +slider.dataset.displayScale)) : '';
        if (!input._typing) input.value = text;
        input.placeholder = value === '__mixed__' ? tr('common.mixed') : '';
        input.disabled = slider.disabled = disabled;
        $('[data-pair-prefix]', input.parentElement).disabled = disabled;
        slider.setAttribute('aria-valuetext', text ? `${text} ${slider.dataset.rangeUnit}` : input.placeholder);
      }
      for (const end of ['tail', 'head']) {
        const select = $(`select[data-k="${end}"]`, arrows);
        const trigger = select.nextElementSibling;
        trigger.disabled = !editable || end === 'tail' && noTail;
        trigger.title = end === 'tail' && noTail ? tr('multipart.noTail') : '';
      }
    }
    const offsetShadows = ts.filter(o => o.type !== 'line').map(R.textShadowOf).filter(Boolean);
    for (const pair of $$('[data-pane="textShadow"] .field-pair', ins)) {
      for (const input of $$('[data-pair-input]', pair)) {
        const key = input.dataset.k.split('.')[1];
        const values = offsetShadows.map(shadow => shadow[key]);
        const mixed = values.some(value => value !== values[0]);
        if (selectionChanged) input._typing = false;
        if (!input._typing) input.value = mixed || !values.length ? '' : Fields.showNum(fmt(values[0] / u.f));
        input.placeholder = mixed ? tr('common.mixed') : '';
      }
      for (const unit of $$('[data-pair-unit]', pair)) unit.textContent = u.abbr;
      const canEdit = offsetShadows.length > 0 && fieldTargets('textShadow.dx').some(o => R.textShadowOf(o));
      for (const control of $$('input, button', pair)) control.disabled = !canEdit;
      const link = $('[data-pair-link]', pair);
      const linked = offsetShadows.some(shadow => shadow.linkOffsets);
      Fields.setPairLink(link, linked && !offsetShadows.every(shadow => shadow.linkOffsets) ? 'mixed' : linked);
    }
    for (const control of $$('[data-angle-key]:has([data-k])', ins)) {
      const angle = common(ts, control.dataset.angleKey);
      const mixed = angle === '__mixed__';
      const value = mixed || angle === undefined ? 0 : Fields.normalizeAngle(angle);
      control.style.setProperty('--angle', `${control.dataset.angleKey === 'rotation' ? value - 90 : value}deg`);
      control.classList.toggle('mixed', mixed);
      $('input', control).placeholder = mixed ? tr('common.mixed') : '';
    }
    for (const input of $$('.field-number input[type="number"][data-k]', ins)) {
      input.placeholder = common(ts, input.dataset.k) === '__mixed__' ? tr('common.mixed') : '';
    }
    const ct = canvasTarget();
    $$('[data-ck]', ins).forEach(el => setCtl(el, getPath(ct, el.dataset.ck)));
    $$('[data-dk]', ins).forEach(el => setCtl(el, getPath(App.doc, el.dataset.dk)));
    $$('[data-ck="scale"]', ins).forEach(el => setCtl(el, M.measure(ct).f));
    for (const slider of $$('.field-range input:is([data-k], [data-ck])', ins)) {
      const mixed = !!slider.dataset.k && common(ts, slider.dataset.k) === '__mixed__';
      slider.classList.toggle('mixed', mixed);
      slider.parentElement.style.setProperty('--progress', mixed ? 0 : (+slider.value - +slider.min) / (+slider.max - +slider.min));
      if (slider.hasAttribute('data-range-values')) {
        slider.setAttribute('aria-valuetext', mixed ? tr('common.mixed') : `${Fields.indexedValues(slider)[+slider.value]} ${slider.dataset.rangeUnit}`);
      }
    }
    for (const output of $$('output[data-pct], output[data-pt]', ins)) {
      const slider = output.previousElementSibling?.querySelector('input[type="range"]');
      if (!slider || slider.value === '') output.textContent = '';
      else if (slider.classList.contains('mixed')) output.textContent = tr('common.mixed');
      else if (output.hasAttribute('data-pt')) {
        const value = common(ts, slider.dataset.k) ?? +slider.value;
        output.textContent = `${Fields.showNum(fmt(value))} pt`;
      } else output.textContent = `${Math.round((slider.dataset.log !== undefined ? Math.pow(10, +slider.value) : +slider.value) * 100)} %`;
      if (output.hasAttribute('data-pt')) slider?.setAttribute('aria-valuetext', output.textContent);
    }
    for (const readout of $$('[data-range-value]', ins)) {
      const property = readout.dataset.rangeValue, value = common(ts, property) ?? 0;
      readout.textContent = value === '__mixed__' ? tr('common.mixed') : `${Fields.showNum(fmt(value * +readout.dataset.displayScale))} ${readout.dataset.rangeUnit}`;
      readout.disabled = !fieldTargets(property).length;
      const slider = $('input[type="range"]', readout.parentElement.previousElementSibling);
      slider.setAttribute('aria-valuetext', readout.textContent);
    }
    const file = $('[data-file-property="image"]', ins);
    if (file) {
      const images = ts.filter(o => o.type !== 'line').map(o => o.image);
      const current = images.find(image => image?.src);
      const mixed = !!current && images.some(image => image?.src !== current.src || image.name !== current.name);
      const name = mixed ? tr('common.mixed') : current ? current.name || tr('img.embedded') : tr('img.empty');
      const filename = $('[data-file-name]', file), preview = $('[data-file-preview]', file);
      filename.textContent = name;
      filename.title = name;
      preview.hidden = !current || mixed;
      const src = preview.hidden ? '' : current.src;
      if (src && preview.getAttribute('src') !== src) preview.setAttribute('src', src);
      else if (!src) preview.removeAttribute('src');
      file.classList.toggle('file-empty', !current);
      const editable = fieldTargets('image');
      $('[data-cmd="setImage"]', file).disabled = !editable.length;
      const remove = $('[data-cmd="removeImage"]', file);
      remove.hidden = !current;
      remove.disabled = !editable.some(o => o.image?.src);
      if (selectionChanged) {
        $('[data-file-error]', file).hidden = true;
        file.classList.remove('file-dragover');
      }
      const zoom = images.some(image => image?.src && ['natural', 'tile'].includes(image.placement));
      $$('.when-image', ins).forEach(row => { row.hidden = !current || row.classList.contains('img-zoom') && !zoom; });
      const pan = $('[data-cmd="panImage"]', ins);
      pan.classList.toggle('on', !!App.imagePan);
      pan.setAttribute('aria-pressed', String(!!App.imagePan));
      pan.hidden = ts.length !== 1;
    }
    $$('[data-len-unit]', ins).forEach(el => { const dk = el.closest('.num')?.querySelector('[data-dk]'); el.textContent = M.measure(dk ? M.ensureInheritance(App.doc).master : el.closest('[data-pane="units"],[data-pane="grid"]') ? ct : c).abbr; });
    $$('[data-pref]', ins).forEach(el => { el.value = prefs[el.dataset.pref] || el.options[0].value; });
    $$('.swatches[data-swatch]', ins).forEach(s=>{const color=common(ts,s.dataset.swatch);$$('i',s).forEach(i=>i.classList.toggle('on',i.dataset.c===color));});
    $$('.seg[data-seg-k]', ins).forEach(s => {
      const value = common(ts, s.dataset.segK), buttons = $$('button', s);
      const active = buttons.find(button => button.dataset.v === value);
      for (const button of buttons) {
        button.classList.toggle('on', button === active);
        if (!s.hasAttribute('data-keyboard-segments')) continue;
        button.setAttribute('aria-pressed', String(button === active));
        button.tabIndex = button === (active || buttons[0]) ? 0 : -1;
        button.disabled = !fieldTargets(s.dataset.segK).length;
      }
    });
    $$('.seg[data-seg-ck]', ins).forEach(s => { const v = getPath(ct, s.dataset.segCk); $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
    $$('[data-toggle]', ins).forEach(b => {
      const value = common(ts, b.dataset.toggle);
      b.classList.toggle('on', value === true); b.classList.toggle('mixed', value === '__mixed__');
      b.setAttribute('aria-pressed', value === '__mixed__' ? 'mixed' : String(value === true));
      b.disabled = !fieldTargets(b.dataset.toggle).length;
    });
    $$('.dial', ins).forEach(d => { const v = d.dataset.dialK ? common(ts, d.dataset.dialK) : getPath(c, d.dataset.dialCk); d.querySelector('i').style.transform = `rotate(${typeof v === 'number' ? v : 0}deg)`; });
    const shapeTrigger = $('button.field-shape', ins);
    if (shapeTrigger) {
      const options = ts.filter(o => o.type !== 'line').map(o => shapeOption(o.sagoma ? 'sagoma:' + o.sagoma : o.shape || 'Rectangle', o));
      const first = options[0];
      const mixed = options.some(o => o.id !== first.id || ['Custom', 'Compound'].includes(o.id) && o.icon !== first.icon);
      const name = mixed ? tr('common.mixed') : first?.name || '';
      const preview = $('.field-shape-preview', shapeTrigger);
      const content = mixed ? esc(name) : first?.icon || esc(name);
      if (preview.innerHTML !== content) preview.innerHTML = content;
      shapeTrigger.classList.toggle('mixed', mixed);
      shapeTrigger.disabled = !fieldTargets('shape').length;
      shapeTrigger.dataset.currentShape = mixed ? '' : first?.id || '';
      shapeTrigger.title = name;
      shapeTrigger.setAttribute('aria-label', name ? `${tr('pane.shape')}: ${name}` : tr('pane.shape'));
      $$('[data-shape]', shapeTrigger.nextElementSibling).forEach(b =>
        b.setAttribute('aria-pressed', String(b.dataset.shape === shapeTrigger.dataset.currentShape)));
    }

    // Geometry belongs to the diagram frame when the whole complex object is selected.
    const geoDiagram = App.selectedDiagram(), geoBox = geoDiagram && Layout.bounds(geoDiagram);
    for (const pair of $$('[data-pane="geometry"] .field-pair', ins)) {
      const inputs = $$('[data-geo]', pair), dimension = inputs[0].dataset.geo === 'w';
      const objects = dimension ? sel.filter(o => o.type !== 'line') : sel;
      const canEdit = geoDiagram ? !!geoBox && !geoDiagram.locked : objects.some(o => !App.isLocked(o));
      const boxes = geoBox ? [geoBox] : objects.map(o => o.type === 'line' ? M.bbox([o], App.find) : o).filter(Boolean);
      for (const input of inputs) {
        const values = boxes.map(box => box[input.dataset.geo]);
        const mixed = values.some(v => Math.abs(v - values[0]) > 1e-6);
        if (!input._typing) input.value = mixed || !values.length ? '' : Fields.showNum(fmt(values[0] / u.f));
        input.placeholder = mixed ? tr('common.mixed') : '';
      }
      for (const unit of $$('[data-pair-unit]', pair)) unit.textContent = u.abbr;
      for (const control of $$('input, button', pair)) control.disabled = !canEdit;
      const link = $('[data-pair-link]', pair);
      if (link) {
        link.hidden = !!geoDiagram;
        const linked = objects.some(o => o.keepAspect);
        Fields.setPairLink(link, linked && !objects.every(o => o.keepAspect) ? 'mixed' : linked);
      }
    }
    const di = $('.defaults-info', ins);
    if (di) di.textContent = App.defaults ? tr('ins.defaultsSaved', { date: new Date(App.defaults.saved || Date.now()).toLocaleString(I18n.locale) }) : tr('ins.defaultsFactory');
    $$('[data-cmd="restoreDefaults"]', ins).forEach(b => { b.disabled = !App.defaults; });
    if (editingMaster()) { const mu = M.measure(ct); $('#canvas-size-readout').textContent = `${fmt(ct.pagesX * M.PAGE_W / mu.f)} × ${fmt(ct.pagesY * M.PAGE_H / mu.f)} ${mu.abbr}`; }
    else $('#canvas-size-readout').textContent = `${fmt(c.width / u.f)} × ${fmt(c.height / u.f)} ${u.abbr}`;

    // conditional rows
    const fillType = common(ts, 'fill.type');
    $$('.when-gradient', ins).forEach(r => r.classList.toggle('hidden', !['linear', 'radial', 'doubleLinear', 'stipple'].includes(fillType)));
    $$('.when-angle', ins).forEach(r => r.classList.toggle('hidden', !['linear', 'doubleLinear'].includes(fillType)));
    $$('.fill-color', ins).forEach(r => r.classList.toggle('dim', fillType === 'none'));
    $$('.when-fill', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(fillType)));
    $$('.when-text-shadow', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(common(ts, 'textShadow.type'))));
    $$('.when-shadow', ins).forEach(r => r.classList.toggle('hidden', [undefined, 'none'].includes(common(ts, 'shadow.type'))));
    $$('.when-inner-shadow', ins).forEach(r => r.classList.toggle('hidden', (nl => !nl.length || common(nl, 'innerShadow.type') !== 'inner')(ts.filter(o => o.type !== 'line'))));
    $$('.when-not-line', ins).forEach(r => r.classList.toggle('hidden', !ts.length || ts.some(o => o.type === 'line')));
    { // the mode of the text: generated texts (Script parts, UML classes, Computed shapes) stay simple, and so does a
      // label along its line; the rows that do not apply to the mode are hidden (a mixed selection shows them all)
      const fixed = ts.some(o => App.textModeFixed(o)), mode = common(ts, 'textMode');
      const alongPath = ts.some(o => o.type === 'line' && o.labelMode === 'path');
      $$('.when-text-mode', ins).forEach(r => r.classList.toggle('hidden', !ts.length || fixed || alongPath));
      $$('.seg[data-seg-k="textMode"] button', ins).forEach(b => { b.disabled = false; b.title = tr(`ins.textMode${b.dataset.v[0].toUpperCase()}${b.dataset.v.slice(1)}.t`); });
      { // The envelope is available for simple text.
        const fit = $('[data-k="textFit"]', ins);
        if (fit) {
          const values = ts.map(o => o.textEnvelope && App.textModeOf(o) === 'simple' ? 'envelope' : o.textFit || 'overflow');
          const value = values.every(v => v === values[0]) ? values[0] ?? 'overflow' : '__mixed__';
          const disabled = mode === 'markdown' || mode === 'latex';
          fit.value = value;
          const option = fit.querySelector('[value="envelope"]');
          option.disabled = disabled;
          option.title = disabled ? tr('ins.envelopeSimpleOnly') : '';
        }
      }
      $$('.tm-simple', ins).forEach(r => r.classList.toggle('tm-hidden', mode === 'markdown' || mode === 'latex'));
      $$('.tm-not-latex', ins).forEach(r => r.classList.toggle('tm-hidden', mode === 'latex'));
      ins.dataset.textMode = mode === 'markdown' || mode === 'latex' ? mode : 'simple';
      // a formula with an error says what is wrong, under the choice of the type
      const row = $('.when-text-mode', ins);
      if (row) {
        let er = $('[data-tm-error]', ins);
        if (!er) { er = document.createElement('div'); er.className = 'tm-error'; er.dataset.tmError = ''; row.after(er); }
        const F = ts.length === 1 && mode === 'latex' && ts[0].text && window.MathTeX ? MathTeX.formula(ts[0].text, true) : null;
        er.hidden = !(F && F.err); er.textContent = F && F.err ? tr('latex.error', { msg: F.err }) : '';
      }
    }
    for (const select of $$('select.field-binding', ins)) {
      if (labelOptions.has(select.dataset.k)) select.disabled = !fieldTargets(select.dataset.k).length;
    }
    { // with the envelope the text fills the shape: its size no longer matters
      const env = ts.length > 0 && ts.every(o => o.type !== 'line' && o.textEnvelope);
      // «Fit to shape»: the shape chooses the size (the one it is drawn at is shown)
      const fit = !env && ts.length > 0 && ts.every(o => o.type !== 'line' && o.textFit === 'size');
      const fs = fit && ts.length === 1 ? Render.fitSize(ts[0]) : null;
      $$('.field-number:has([data-k="font.size"]) :is(input, button)', ins).forEach(el => {
        el.disabled = env || fit; el.title = env ? tr('ins.envelopeSizeHint') : fit ? tr('ins.fitSizeHint', { size: fs ?? '–' }) : '';
        if (fs && el.type === 'number' && el !== document.activeElement) el.value = fs;
      });
    }
    $$('.when-label-path', ins).forEach(r => r.classList.toggle('hidden', common(ts, 'labelMode') !== 'path'));
    $$('.when-label-anchor', ins).forEach(r => r.classList.toggle('hidden', !['pinned', 'leader'].includes(common(ts, 'labelMode'))));
    // corner rounding only applies to shapes with corners (polygons, rectangles, Custom outlines with corner points)
    { const shapes = ts.filter(o => o.type !== 'line' && !String(o.id).startsWith('style-')), ok = !shapes.length || shapes.some(o => M.hasCorners(o));
      $$('.when-corners', ins).forEach(r => { r.classList.toggle('disabled-row', !ok); r.title = ok ? '' : tr('ins.noCorners'); $$('input, button', r).forEach(i => { i.disabled = !ok; }); }); }
    const at = common(ts, 'action.type');
    $$('.when-url', ins).forEach(r => r.classList.toggle('hidden', at !== 'url'));
    $$('.when-canvas', ins).forEach(r => r.classList.toggle('hidden', at !== 'canvas'));
    $$('.when-layer', ins).forEach(r => r.classList.toggle('hidden', at !== 'layer'));
    const onlyLines = ts.every(o => o.type === 'line');
    $$('.when-only-lines', ins).forEach(r => r.classList.toggle('hidden', !onlyLines));
    $$('.single-line', ins).forEach(r => r.classList.toggle('hidden', !App.selectedLine()));
    $$('.shape-only', ins).forEach(r => r.classList.toggle('hidden', onlyLines));
    { const dg = App.selectedDiagram && App.selectedDiagram(); $$('.not-diagram', ins).forEach(r => r.classList.toggle('hidden', onlyLines || !!dg)); } // a complex object: no rotation, flip, aspect
    $$('.multi-only', ins).forEach(r => r.classList.toggle('hidden', sel.length < 2));
    $$('.when-fixed', ins).forEach(r => r.classList.toggle('hidden', ct.mode !== 'fixed'));
    $$('.when-flexible', ins).forEach(r => r.classList.toggle('hidden', ct.mode === 'fixed'));
    const sl = App.selectedLine(), sp = sl && App.selPoint;
    const midSel = sp && sp.index > 0 && sp.index < sl.points.length - 1;
    const setDis = (cmd, off) => $$(`[data-cmd="${cmd}"]`, ins).forEach(b => { b.disabled = off; });
    setDis('removePoint', !midSel);
    setDis('retractHandles', !sp || !sl || sl.lineType !== 'bezier' || App.isLocked(sl));
    $$('[data-cmd="retractHandles"]', ins).forEach(b => { b.hidden = !sl || sl.lineType !== 'bezier'; b.closest('.irow').hidden = b.hidden; });
    setDis('pointCorner', !sp || !sl || sl.lineType === 'straight' || sl.lineType === 'orthogonal');
    setDis('straighten', !sl || sl.points.length < 3);
    $$('[data-cmd="pointCorner"]', ins).forEach(b => { b.textContent = sp && sl && sl.points[sp.index] && sl.points[sp.index].corner ? tr('ins.makeSmooth') : tr('ins.makeSharp'); });
    $$('.point-info', ins).forEach(el => { el.textContent = sl ? tr(sl.points.length === 3 ? 'ins.midPoint1' : 'ins.midPoints', { n: sl.points.length - 2 }) + (sp ? tr('ins.pointSelected', { n: sp.index + 1 }) : '') : ''; });

    // pane summaries (shown in the header, like .graffle's collapsed panes)
    const t0 = ts[0];
    const sumSwatch = (col) => `<i class="sum-swatch" style="background:${col}"></i>`;
    const summaries = {
      fill: t0.fill ? (t0.fill.type === 'none' ? esc(tr('ins.sum.none')) : sumSwatch(t0.fill.color)) : '',
      stroke: t0.stroke ? (t0.stroke.type === 'none' ? esc(tr('ins.sum.none')) : `${fmt(t0.stroke.width)} pt ${sumSwatch(t0.stroke.color)}`) : '',
      shadow: (() => { const out = t0.shadow && t0.shadow.type && t0.shadow.type !== 'none', inn = t0.type !== 'line' && t0.innerShadow?.type === 'inner'; return esc(out && inn ? tr('ins.sum.outerInner') : out ? tr('ins.outer') : inn ? tr('ins.inner') : t0.shadow || t0.innerShadow ? tr('ins.none') : ''); })(),
      shape: t0.shape ? esc(M.shapeLabel(t0.shape)) : '',
      path: t0.lineType ? esc(I18n.has('ins.' + t0.lineType) ? tr('ins.' + t0.lineType) : t0.lineType) : '',
      arrowheads: ['tail', 'head'].map(end => {
        const kind = common(ts, end);
        return esc(kind === '__mixed__' ? tr('common.mixed') : tr('arrow.heads.' + (Inspector.HEADS.includes(kind) ? kind : 'none')));
      }).join(' → '),
      text: t0.font ? `${esc(t0.font.family)} · ${fmt(t0.font.size)} pt` : '',
      textPosition: t0.type !== 'line' && t0.textAlign ? esc([tr({ left: 'ins.left', center: 'ins.center', right: 'ins.right', justify: 'ins.justified' }[t0.textAlign] || 'ins.center'), t0.wrap === false ? '' : tr('ins.sum.wrap')].filter(Boolean).join(' · ')) : '',
      geometry: sel.length === 1 && sel[0].type !== 'line' ? `${fmt(sel[0].w / u.f)} × ${fmt(sel[0].h / u.f)} ${u.abbr}` : '',
      csize: c.mode === 'fixed' ? tr(c.pagesX * c.pagesY > 1 ? 'ins.sum.pages' : 'ins.sum.page', { n: c.pagesX * c.pagesY }) : tr('ins.flexible'),
      units: M.measure(canvasTarget()).abbr,
      grid: tr(c.grid.show ? 'ins.sum.gridShown' : 'ins.sum.gridHidden'),
      cfill: sumSwatch(c.fill.color),
    };
    $$('.pane', ins).forEach(p => { $('.pane-summary', p).innerHTML = summaries[p.dataset.pane] || ''; });

    refreshStyleTray();
  }

  /* =================== style tray =================== */
  const TRAY = [
    { id: 'all', label: 'Summary', keys: ['fill', 'stroke', 'shadow', 'font', 'textAlign', 'vAlign', 'radius', 'lineType', 'head', 'tail'] },
    { id: 'fill', label: 'Fill', keys: ['fill'] },
    { id: 'stroke', label: 'Stroke', keys: ['stroke', 'radius'] },
    { id: 'shadow', label: 'Shadow', keys: ['shadow'] },
    { id: 'shape', label: 'Shape', keys: ['shape'] },
    { id: 'font', label: 'Font', keys: ['font'] },
    { id: 'textpos', label: 'Text Position', keys: ['textAlign', 'vAlign'] },
  ];
  function refreshStyleTray() {
    const tray = $('#style-tray'); if (!tray) return;
    const o = App.targets()[0];
    const isLine = o.type === 'line';
    const sample = (inner) => `<svg viewBox="0 0 30 30" width="30" height="30">${inner}</svg>`;
    const f = o.fill || { type: 'none' }, s = o.stroke, sh = o.shadow, ft = o.font || M.defaultShapeStyle().font;
    const previews = {
      all: isLine ? R.lineSVG(Object.assign(M.clone(o), { id: 'tr-all', points: [{ x: 4, y: 26 }, { x: 26, y: 4 }], from: null, to: null, text: '' }), { find: () => null, pfx: 'tr' })
        : R.shapeSVG(Object.assign(M.clone(o), { id: 'tr-all', x: 5, y: 7, w: 20, h: 16, text: '', image: null }), { pfx: 'tr' }),
      fill: `<rect x="5" y="5" width="20" height="20" rx="2" fill="${f.type === 'none' ? 'none' : f.color}" stroke="${f.type === 'none' ? '#bbb' : 'none'}" stroke-dasharray="${f.type === 'none' ? '2 2' : ''}"/>`,
      stroke: `<rect x="6" y="6" width="18" height="18" rx="${Math.min(o.radius || 0, 6)}" fill="none" stroke="${s && s.type !== 'none' ? s.color : '#bbb'}" stroke-width="${s && s.type !== 'none' ? Math.min(4, Math.max(1, s.width)) : 1}"/>`,
      shadow: `<rect x="7" y="7" width="16" height="16" fill="#fff" stroke="#999" stroke-width=".7" ${sh && sh.type !== 'none' ? 'filter="url(#tray-shadow)"' : ''}/>`,
      shape: `<path transform="translate(5 6)" d="${isLine ? 'M0 18 L20 0' : (M.SHAPES[o.shape] || M.SHAPES.Rectangle)(20, 18, Math.min(o.radius || 0, 5), o)}" fill="none" stroke="currentColor"/>`,
      font: `<text x="15" y="20" text-anchor="middle" font-family="${ft.family}" font-size="14" font-weight="${ft.bold ? 700 : 400}" font-style="${ft.italic ? 'italic' : 'normal'}" fill="${ft.color}">Aa</text>`,
      textpos: `<g stroke="currentColor" stroke-width="1.2">${[0, 1, 2].map(i => { const w = [16, 12, 14][i]; const x = o.textAlign === 'left' ? 7 : o.textAlign === 'right' ? 23 - w : 15 - w / 2; const y0 = o.vAlign === 'top' ? 8 : o.vAlign === 'bottom' ? 16 : 12; return `<line x1="${x}" x2="${x + w}" y1="${y0 + i * 3}" y2="${y0 + i * 3}"/>`; }).join('')}</g>`,
    };
    tray.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="tray-shadow"><feDropShadow dx="1" dy="2" stdDeviation="1.4" flood-opacity=".45"/></filter></svg>` +
      TRAY.filter(t => !(isLine && ['fill', 'font', 'textpos'].includes(t.id))).map(t => `<div class="tray-item" draggable="true" data-tray="${t.id}" title="${t.label} — drag onto an object to apply">${sample(previews[t.id])}</div>`).join('');
  }
  function trayEvents() {
    const tray = $('#style-tray');
    tray.addEventListener('dragstart', (e) => {
      const it = e.target.closest('.tray-item'); if (!it) return;
      const t = TRAY.find(x => x.id === it.dataset.tray);
      const src = App.styleOf(App.targets()[0]);
      e.dataTransfer.setData('application/x-omniclone-style', JSON.stringify({ keys: t.keys, style: src }));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }

  Object.assign(UI.kit.impl, { buildInspector, setInspectorTab, applyAll, applyGeo, setCanvas, runCmd, refreshInspector, refreshInspectorValues, trayEvents });
  Object.assign(UI.parts, { FONTS, SWATCHES });
})();
