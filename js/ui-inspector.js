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
  const { $, $$, esc, fmt, prefs, savePrefs, tr, ta, getPath, setPath, INSPECTOR_COMMANDS, refreshToolbar, collapsedPanes, savePanes, setAsDefaults, restoreDefaults, refreshAll, buildStencils } = UI.kit;
  const { lab, opt, popup, well, len, num, check, dial, swatches } = Fields;

  const seg = (k, items, attr = 'k') => `<span class="seg" data-seg-${attr}="${k}">${items.map(([v, icon, t]) => `<button data-v="${v}"${I18n.has(t) ? ta('title', t) : ` title="${t}"`}>${I[icon] || icon}</button>`).join('')}</span>`;
  // the controls of a shadow (outer or inner): colour, opacity, radius, distance, angle of the light, intensity
  const shadowRows = (k, name, cls) => {
    const what = tr(name === 'esterna' ? 'ins.shadowOuter' : 'ins.shadowInner'), aria = (k2) => `aria-label="${esc(tr(k2, { what }))}"`;
    const range = (key, min, max, step, label) => Fields.range(`${k}.${key}`, min, max, step, 'k', aria(label));
    return row('ins.color', `${well(`${k}.color`)}${swatches(`${k}.color`)}`, cls) +
      row('ins.opacity', `${range('opacity', 0, 1, 0.01, 'ins.aria.shadowOpacity')}<output class="range-out" data-pct></output>`, cls) +
      row('ins.radius', `${range('blur', 0, 40, 0.5, 'ins.aria.shadowRadius')}${num(`${k}.blur`, 'pt', 'k', `min="0" ${aria('ins.aria.shadowRadiusPt')}`)}`, cls) +
      row('ins.distance', `${range('distance', 0, 40, 0.5, 'ins.aria.shadowDistance')}${num(`${k}.distance`, 'pt', 'k', `min="0" ${aria('ins.aria.shadowDistancePt')}`)}`, cls) +
      row('ins.angle', `${dial(`${k}.angle`)}${num(`${k}.angle`, '°', 'k', `${aria('ins.aria.shadowAngle')} title="${esc(tr('ins.shadowAngleTitle'))}"`)}`, cls) +
      row('ins.intensity', `${range('spread', 0, 1, 0.01, 'ins.aria.shadowIntensity')}<output class="range-out" data-pct></output>`, cls);
  };
  const row = (label, html, cls = '') => `<div class="irow ${cls}"><span class="ilabel"${lab(label)}</span><span class="ictl">${html}</span></div>`;
  const pane = (id, title, icon, body, forWhat = 'any') =>
    `<section class="pane${collapsedPanes.has(id) ? ' collapsed' : ''}" data-pane="${id}" data-for="${forWhat}">
      <header><span class="disc">▸</span><span class="pane-icon">${I[icon]}</span><span class="pane-title"${lab(title)}</span><span class="pane-summary"></span></header>
      <div class="pane-body">${body}</div></section>`;

  const FILL_TYPES = [['none', 'No Fill'], ['solid', 'Solid'], ['linear', 'Linear Gradient'], ['radial', 'Radial Gradient'], ['doubleLinear', 'Double Linear Gradient'], ['stipple', 'Stipple']];
  const STROKE_TYPES = [['none', 'No Stroke'], ['single', 'Single Stroke'], ['double', 'Double Stroke']];
  const PATTERNS = [['solid', '────────'], ['dash', '─ ─ ─ ─ ─'], ['longdash', '── ── ──'], ['dot', '· · · · · · ·'], ['dashdot', '─ · ─ · ─'], ['fine', '- - - - - - -']];
  const HEADS = [['none', 'None'], ['filledArrow', 'Filled Arrow'], ['openArrow', 'Open Arrow'], ['sharpArrow', 'Sharp Arrow'], ['hollowArrow', 'Hollow Arrow'], ['filledDiamond', 'Filled Diamond'], ['openDiamond', 'Open Diamond'], ['filledCircle', 'Filled Ball'], ['openCircle', 'Open Ball'], ['bar', 'Bar'], ['crowFoot', 'Crow’s Foot'], ['one', 'One'], ['zeroOrOne', 'Zero or one'], ['oneOrMany', 'One or many'], ['zeroOrMany', 'Zero or many']];
  const FONTS = ['Helvetica', 'Helvetica Neue', 'Arial', 'Avenir Next', 'Futura', 'Gill Sans', 'Georgia', 'Times New Roman', 'Palatino', 'Menlo', 'Courier New', 'American Typewriter', 'Marker Felt', 'Chalkboard SE', 'Optima', 'Verdana'];
  const SWATCHES = Fields.PALETTE; // kept in UI.parts for older callers

  // The classic panes are descriptions in the registry of sections (js/inspector.js, phase C4): each page of the
  // inspector is built from the sections described for it, in order.
  const sec = (id, title, icon, body, forWhat = 'any') => ({ id, title, icon, body, for: forWhat });
  const describePage = (page, list) => { for (const d of list) Inspector.section(d.id, { page, title: d.title, icon: d.icon, for: d.for, body: () => d.body }); };

  function buildInspector() {
    const ins = $('#inspector');
    const unit = '<span class="geo-unit">pt</span>';
    void unit;
    describePage('object', [
      sec('fill', 'ins.fill', 'pFill',
        row('', popup('fill.type', FILL_TYPES)) +
        row('ins.color', `${well('fill.color')}${swatches('fill.color')}`, 'fill-color') +
        row('ins.second', `<span class="well-stack">${well('fill.color2')}<button class="mini-btn" data-cmd="swapFill" data-i18n-title="ins.swapColors">${I.swap}</button></span>${swatches('fill.color2')}`, 'when-gradient') +
        row('ins.angle', `${dial('fill.angle')}${num('fill.angle', '°')}`, 'when-angle') +
        row('ins.opacity', `${Fields.range('fill.opacity', 0, 1, 0.05, 'k', 'data-i18n-aria-label="ins.aria.fillOpacity"')}<output class="range-out" data-pct></output>`, 'when-fill'), 'shape'),
      sec('stroke', 'ins.stroke', 'pStroke',
        row('', popup('stroke.type', STROKE_TYPES)) +
        row('ins.color', `${well('stroke.color')}${swatches('stroke.color')}`) +
        row('ins.width', `${Fields.range('stroke.width', 0, 20, 0.1, 'k', 'data-i18n-aria-label="ins.strokeWidth"')}${num('stroke.width', 'pt', 'k', 'min="0" data-i18n-aria-label="ins.strokeWidthInPoints"')}`) +
        row('ins.pattern', popup('stroke.pattern', PATTERNS, 'k', 'mono')) +
        row('ins.lineCaps', seg('stroke.cap', [['butt', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="butt"/></svg>', 'ins.buttCap'], ['round', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>', 'ins.roundCap'], ['square', '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4 10 H14" stroke="currentColor" stroke-width="5" stroke-linecap="square"/></svg>', 'ins.squareCap']])), 'shape line'),
      sec('textshadow', 'ins.textShadow', 'pShadow',
        row('', popup('textShadow.type', [['none', 'ins.none'], ['drop', 'ins.underTheText']])) +
        row('ins.color', `${well('textShadow.color')}${swatches('textShadow.color')}`, 'when-text-shadow') +
        row('ins.opacity', `${Fields.range('textShadow.opacity', 0, 1, 0.05, 'k', 'data-i18n-aria-label="ins.aria.textShadowOpacity"')}<output class="range-out" data-pct></output>`, 'when-text-shadow') +
        row('ins.blur', num('textShadow.blur', 'pt', 'k', 'min="0" data-i18n-aria-label="ins.aria.textShadowBlur"'), 'when-text-shadow') +
        row('ins.offset', `${num('textShadow.dx', 'pt', 'k', 'data-i18n-aria-label="ins.aria.textShadowDx"', 'X')}${num('textShadow.dy', 'pt', 'k', 'data-i18n-aria-label="ins.aria.textShadowDy"', 'Y')}`, 'when-text-shadow'), 'shape'),
      sec('shadow', 'ins.shadow', 'pShadow',
        `<div class="sh-title" data-i18n="ins.outer"></div>` +
        row('', popup('shadow.type', [['none', 'ins.none'], ['drop', 'ins.behindTheObjects'], ['front', 'ins.inFrontOfTheObjects']]).replace('<select', '<select data-i18n-aria-label="ins.outerShadow"')) +
        shadowRows('shadow', 'esterna', 'when-shadow') +
        `<div class="sh-title shape-only" data-i18n="ins.inner"></div>` +
        row('', popup('innerShadow.type', [['none', 'ins.none'], ['inner', 'ins.insideTheShapeMultiply']]).replace('<select', '<select data-i18n-aria-label="ins.innerShadow"'), 'shape-only') +
        shadowRows('innerShadow', 'interna', 'when-inner-shadow'), 'shape line'),
      sec('shape', 'ins.shape', 'pShape',
        `<div class="shape-picker">${M.SHAPE_NAMES.map(n => `<button data-shape="${n}" title="${M.SHAPE_LABELS[n] || n}"><svg viewBox="-2 -2 24 20" width="26" height="22"><path d="${M.SHAPES[n](20, 16, n === 'Rectangle' ? 0 : 0)}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>`).join('')}</div>` +
        row('ins.cornerRounding', len('radius', 'k', 'min="0" data-i18n-aria-label="ins.cornerRounding2"'), 'when-corners label-above') +
        `<div class="irow multi-only"><span class="ilabel"></span><span class="ictl"><button class="push" data-cmd="combine" data-i18n="ins.combineShapes"></button></span></div>`, 'shape'),
      sec('line', 'ins.line', 'pLine',
        row('ins.type', popup('lineType', [['straight', 'ins.straight'], ['curved', 'ins.curved'], ['orthogonal', 'ins.orthogonal'], ['bezier', 'ins.bezier']])) +
        row('ins.tail', `${popup('tail', HEADS)}`) +
        row('ins.head', `${popup('head', HEADS)}`) +
        row('', `<button class="push" data-cmd="reverseLine">${I.swap} Reverse</button>`) +
        row('ins.headSize', `${Fields.range('headScale', 0.5, 3, 0.1, 'k')}`) +
        row('ins.cornerRadius', len('radius', 'k', 'min="0"'), 'when-ortho') +
        row('ins.points', `<span class="point-info muted"></span>`, 'single-line') +
        row('', `<button class="push" data-cmd="removePoint" data-i18n="ins.removePoint"></button><button class="push" data-cmd="pointCorner" data-i18n="ins.makeSharp"></button><button class="push" data-cmd="straighten" data-i18n="ins.removeAll"></button>`, 'single-line') +
        row('', `<button class="push" data-cmd="retractHandles" data-i18n-title="ins.selectAPointOfTheLine" data-i18n="ins.retractPointHandles"></button>`, 'single-line') +
        `<p class="hint single-line" data-i18n="ins.clickASelectedLineToAdd"></p>`, 'line'),
      sec('image', 'ins.image', 'pImage',
        row('', `<button class="push" data-cmd="setImage" data-i18n="ins.setImage"></button><button class="push" data-cmd="removeImage" data-i18n="ins.remove"></button>`) +
        row('ins.placement', seg('image.placement', [['natural', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="16" height="16" fill="none" stroke="currentColor"/><rect x="6" y="6" width="8" height="8" fill="currentColor"/></svg>', 'ins.naturalSize'], ['stretch', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="16" height="16" fill="currentColor"/></svg>', 'ins.stretch'], ['tile', '<svg viewBox="0 0 20 20" width="18" height="18"><rect x="2" y="2" width="7" height="7" fill="currentColor"/><rect x="11" y="2" width="7" height="7" fill="currentColor"/><rect x="2" y="11" width="7" height="7" fill="currentColor"/><rect x="11" y="11" width="7" height="7" fill="currentColor"/></svg>', 'ins.tile']])) +
        row('ins.opacity', `${Fields.range('image.opacity', 0, 1, 0.05, 'k')}<output class="range-out" data-pct></output>`) +
        // the zoom is a share of the image's own pixels, on a logarithmic slider (1 %–400 %): a large photo can shrink enough to fit;
        // «Stretch» fills the shape, so there is no zoom to set
        row('ins.zoom', `${Fields.range('image.scale', -2, 0.6021, 'any', 'k', 'data-log')}<output class="range-out" data-pct></output><button class="push" data-cmd="fitImage" data-i18n="ins.fitImage" data-i18n-title="ins.fitImage.t"></button>`, 'img-zoom'), 'shape'),
      sec('font', 'ins.text', 'pFont',
        // the mode of the text (docs/ANALISI_TESTO_V2.md): simple, Markdown, LaTeX; the rows below follow it
        row('ins.textMode', seg('textMode', [['simple', '<span data-i18n="ins.textModeSimple"></span>', 'ins.textModeSimple.t'], ['markdown', '<span data-i18n="ins.textModeMarkdown"></span>', 'ins.textModeMarkdown.t'], ['latex', '<span data-i18n="ins.textModeLatex"></span>', 'ins.textModeLatex.t']]), 'when-text-mode label-above') +
        row('', `<select class="popup" data-k="font.family">${FONTS.map(f => `<option value="${f}" style="font-family:'${f}'">${f}</option>`).join('')}</select>`, 'tm-not-latex') +
        row('', `${num('font.size', 'pt', 'k', 'min="1"')}${well('font.color')}` +
          `<span class="seg toggles tm-simple"><button data-toggle="font.bold" data-i18n-title="ins.bold"><b>B</b></button><button data-toggle="font.italic" data-i18n-title="ins.italic"><i style="font-family:Georgia">I</i></button><button data-toggle="font.underline" data-i18n-title="ins.underline"><u>U</u></button></span>`) +
        '', 'shape line'),
      sec('textpos', 'ins.textPosition', 'pTextPos',
        row('ins.alignment', seg('textAlign', [['left', 'tLeft', 'ins.left'], ['center', 'tCenter', 'ins.center'], ['right', 'tRight', 'ins.right'], ['justify', 'tJustify', 'ins.justified']])) +
        row('ins.vertical', seg('vAlign', [['top', 'vTop', 'ins.top'], ['middle', 'vMiddle', 'ins.middle'], ['bottom', 'vBottom', 'ins.bottom']])) +
        row('ins.textBehavior', popup('textFit', [['overflow', 'ins.overflow'], ['crop', 'ins.clipToShape'], ['resize', 'ins.resizeShapeToFit'], ['size', 'ins.fitTextToShape'], ['envelope', 'ins.envelopeBehavior']]), 'when-not-line') +
        row('', check('wrap', 'ins.wrapToShape'), 'tm-not-latex') +
        row('ins.innerMargins', `<span class="pad-pair"><span class="pad-l" data-i18n-title="ins.horizontalMarginLeftAndRight">↔</span>${num('textPaddingX', 'pt', 'k', 'min="0" step="1" placeholder="4" data-i18n-aria-label="ins.horizontalInnerMargin"')}<span class="pad-l" data-i18n-title="ins.verticalMarginTopAndBottom">↕</span>${num('textPaddingY', 'pt', 'k', 'min="0" step="1" placeholder="4" data-i18n-aria-label="ins.verticalInnerMargin"')}</span>`, 'label-above'), 'shape'),
      sec('typo', 'ins.typography', 'pFont',
        row('ins.spacingTracking', `${Fields.range('font.tracking', -200, 500, 5, 'k', 'data-i18n-aria-label="ins.tracking"')}${num('font.tracking', '‰', 'k', 'step="5" data-i18n-aria-label="ins.trackingInThousandthsOfAnEm"')}`, 'label-above') +
        row('', check('font.kerning', 'ins.fontKerningAutomatic')) +
        row('ins.pairKerning', `<div class="kern-pairs" data-kern-list></div>`, 'label-above') +
        row('', `<input class="kern-new" data-kern-new maxlength="2" placeholder="AV" data-i18n-aria-label="ins.letterPair"><span class="num"><input type="number" step="5" data-kern-val value="-50" data-i18n-aria-label="ins.kerningInThousandthsOfAnEm"><span class="unit">‰</span></span><button class="push" data-kern-add data-i18n="ins.add"></button>`) +
        `<p class="hint" data-i18n="ins.whileEditingTheTextAndBetween"></p>`, 'shape'),
      sec('geometry', 'ins.geometry', 'pGeometry',
        row('ins.position', `${num('x', '<i data-len-unit>pt</i>', 'geo', '', 'X')}${num('y', '<i data-len-unit>pt</i>', 'geo', '', 'Y')}`) +
        row('ins.size', `${num('w', '<i data-len-unit>pt</i>', 'geo', '', 'W')}${num('h', '<i data-len-unit>pt</i>', 'geo', '', 'H')}`, 'shape-only') +
        row('', check('keepAspect', 'ins.maintainAspectRatio'), 'shape-only not-diagram') +
        row('ins.rotation', `${dial('rotation')}${num('rotation', '°')}`, 'shape-only not-diagram') +
        row('ins.flip', `<span class="seg"><button data-cmd="flipH" data-i18n-title="ins.flipHorizontal">${I.flipH}</button><button data-cmd="flipV" data-i18n-title="ins.flipVertical">${I.flipV}</button></span>`, 'shape-only not-diagram'), 'any'),
      sec('align', 'ins.alignment', 'pAlign',
        row('ins.alignTo', popup('alignTo', [['shape', 'ins.firstSelectedObject'], ['canvas', 'ins.area']], 'pref')) +
        `<div class="align-grid">
          <button data-align="left" data-i18n-title="ins.alignLeftEdges">${I.alLeft}</button><button data-align="hcenter" data-i18n-title="ins.alignHorizontalCenters">${I.alHCenter}</button><button data-align="right" data-i18n-title="ins.alignRightEdges">${I.alRight}</button>
          <button data-align="spreadH" data-i18n-title="ins.spreadHorizontally">${I.spreadH}</button>
          <button data-align="top" data-i18n-title="ins.alignTopEdges">${I.alTop}</button><button data-align="vcenter" data-i18n-title="ins.alignVerticalCenters">${I.alVCenter}</button><button data-align="bottom" data-i18n-title="ins.alignBottomEdges">${I.alBottom}</button>
          <button data-align="spreadV" data-i18n-title="ins.spreadVertically">${I.spreadV}</button></div>`, 'selected'),
    ]);

    describePage('properties', [
      sec('connections', 'ins.connections', 'pConnect',
        row('', check('allowConnections', 'ins.allowConnectionsFromLines')) +
        row('', check('labelLines', 'ins.allowShapesToBecomeLabels')) +
        row('ins.magnets', popup('magnets', [['0', 'ins.noMagnets'], ['4', 'ins.fourSides'], ['corners', 'ins.fourCorners'], ['8', 'ins.eightAround'], ['12', 'ins.twelveAround'], ['16', 'ins.sixteenAround'], ['vertices', 'ins.shapeVertices'], ['vertices-sides', 'ins.verticesAndSides'], ['lr', 'ins.leftAndRightDense'], ['tb', 'ins.topAndBottomDense'], ['dense', 'ins.denseMagnets']])), 'shape'),
      sec('action', 'ins.linksAndActions', 'pAction',
        row('ins.onClick', popup('action.type', [['none', 'ins.doesNothing'], ['url', 'ins.opensAURL'], ['canvas', 'ins.jumpsToArea'], ['next', 'ins.jumpsToNextArea'], ['prev', 'ins.jumpsToPreviousArea'], ['layer', 'ins.showsOrHidesALayer']])) +
        row('ins.url', `<input class="field" type="text" placeholder="https://" data-k="action.url">`, 'when-url') +
        row('ins.area', `<select class="popup" data-k="action.canvas" data-choices="canvases"></select>`, 'when-canvas') +
        row('ins.layer', `<select class="popup" data-k="action.layer" data-choices="layers"></select>`, 'when-layer') +
        `<p class="hint" data-i18n="ins.tryTheActionsWithTheBrowse"></p>`, 'selected'),
      sec('note', 'ins.notes', 'pNote', `<textarea class="field area" data-k="notes" data-i18n-placeholder="ins.aNoteAboutThisObject"></textarea>`, 'selected'),
      sec('data', 'ins.objectData', 'pData',
        row('ins.name', `<input class="field" type="text" data-k="name" data-i18n-placeholder="ins.objectName">`) +
        `<div class="kv" id="kv"></div><div class="kv-btns"><button class="mini-btn" data-cmd="addData">${I.plus}</button></div>`, 'selected'),
    ]);

    describePage('canvas', [
      sec('csize', 'ins.size', 'pCanvasSize',
        row('ins.mode', popup('mode', [['flexible', 'ins.flexible'], ['fixed', 'ins.fixed']], 'ck')) +
        row('ins.pages', `${num('pagesX', '↔', 'ck', 'min="1" step="1"')}${num('pagesY', '↕', 'ck', 'min="1" step="1"')}`, 'when-fixed') +
        row('ins.size', `<span class="readout" id="canvas-size-readout"></span>`) +
        row('', check('showPageBreaks', 'ins.showPageBreaks', 'ck'), 'when-fixed') +
        `<p class="hint when-flexible" data-i18n="ins.aFlexibleAreaIsASingle"></p>`, 'canvas'),
      sec('cfill', 'ins.background', 'pBackground',
        row('', popup('fill.type', [['solid', 'ins.solid'], ['none', 'ins.transparent']], 'ck')) +
        row('ins.color', `${well('fill.color', 'ck')}${swatches('fill.color', Fields.CANVAS_PALETTE, 'swatch-c')}`), 'canvas'),
      sec('bgimage', 'ins.backgroundImage', 'pImage',
        row('', `<button class="push" data-cmd="setBg" data-i18n="ins.setImage"></button><button class="push" data-cmd="removeBg" data-i18n="ins.remove"></button>`) +
        row('ins.opacity', `${Fields.range('background.opacity', 0, 1, 0.05, 'ck')}<output class="range-out" data-pct></output>`) +
        // an area of several pages: one image over the whole area, or the same image on every page
        row('ins.bgSpread', popup('background.repeat', [['area', 'ins.bgOnce'], ['page', 'ins.bgEveryPage']], 'ck'), 'when-fixed'), 'canvas'),
      sec('units', 'ins.units', 'pUnits',
        row('ins.rulerUnits', popup('units', Object.keys(M.UNITS).map(k => [k, 'unit.option.' + k]), 'ck')) +
        row('ins.scale', `<span class="scale-eq">1 <i data-len-unit>pt</i> =</span>${num('scale', 'px', 'ck', 'min="0.001" data-i18n-aria-label="ins.pixelsPerUnit"')}`) +
        `<p class="hint" data-i18n="ins.howManyDrawingPixelsAt100"></p>`, 'canvas'),
      sec('grid', 'ins.grid', 'pGrid',
        row('ins.majorSpacing', len('grid.major', 'ck', 'min="0.01"')) +
        row('ins.minorSteps', num('grid.minor', '', 'ck', 'min="1" step="1"')) +
        row('', check('grid.show', 'ins.showGridLines', 'ck')) +
        row('', check('grid.showMajor', 'ins.majorLines', 'ck')) +
        row('', check('grid.snap', 'ins.snapToGrid', 'ck')) +
        row('', check('grid.front', 'ins.gridInFront', 'ck')) +
        row('', check('grid.print', 'ins.printGrid', 'ck')), 'canvas'),
      sec('cdata', 'ins.areaData', 'pData',
        row('ins.name', `<input class="field" type="text" data-ck="name">`) +
        `<textarea class="field area" data-ck="notes" data-i18n-placeholder="ins.areaNote"></textarea>`, 'canvas'),
    ]);

    describePage('document', [

      sec('margins', 'ins.margins', 'pMargins',
        row('', check('margins.usePrinter', 'ins.usePrinterMargins', 'dk')) +
        row('ins.topBottom', `${len('margins.top', 'dk')}${len('margins.bottom', 'dk')}`) +
        row('ins.leftRight', `${len('margins.left', 'dk')}${len('margins.right', 'dk')}`), 'document'),
      sec('defaults', 'ins.defaultSettings', 'gear',
        `<p class="hint" style="margin-top:4px" data-i18n="ins.newDocumentsStartAsABlank"></p>` +
        row('', `<button class="push primary" data-cmd="setDefaults" data-i18n="ins.setCurrentAsDefault"></button>`) +
        row('', `<button class="push" data-cmd="restoreDefaults" data-i18n="ins.restoreFactoryDefaults"></button>`) +
        `<p class="hint defaults-info"></p>`, 'document'),
      sec('docdata', 'ins.documentData', 'pDocData',
        row('ins.title', `<input class="field" type="text" data-dk="title">`) +
        row('ins.subject', `<input class="field" type="text" data-dk="info.subject">`) +
        row('ins.authors', `<input class="field" type="text" data-dk="info.authors">`) +
        row('ins.version', `<input class="field" type="text" data-dk="info.version">`) +
        row('ins.copyright', `<input class="field" type="text" data-dk="info.copyright">`) +
        `<textarea class="field area" data-dk="info.description" data-i18n-placeholder="ins.description"></textarea>`, 'document'),
    ]);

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
  function setObjectValue(o,path,value){
    if (path.startsWith('innerShadow')) { if (o.type === 'line') return; if (!o.innerShadow) o.innerShadow = M.clone(M.INNER_SHADOW); }
    if (path.startsWith('shadow.') && !o.shadow) o.shadow = M.clone(M.SHADOW);
    setPath(o,path,value);
    if(path==='linkEndSizes'&&value&&o.head!==undefined)o.tailScale=o.headScale||1;
    if(o.linkEndSizes&&['headScale','tailScale'].includes(path))o[path==='headScale'?'tailScale':'headScale']=value;
  }
  function applyAll(path, value) {
    if(['headScale','tailScale'].includes(path))value=Math.max(.5,Math.min(3,Number(value)||1));
    if(path==='stroke.width')value=Math.max(0,Number(value)||0);
    if(path==='font.lineHeight')value=Math.max(.5,Math.min(4,Number(value)||1.2));
    const ts = App.targets();
    const editable = ts.filter(o => o.id.startsWith('style-') || Kinds.can(o, 'modify'));
    if (!editable.length) return;
    const isStyle = editable[0].id.startsWith('style-');
    if (!isStyle) App.checkpoint();
    const diagramShapesOnly = !!(App.selectedDiagram && App.selectedDiagram());
    editable.forEach(o => {
      if (path.startsWith('fill') && o.type === 'line') return;
      if (diagramShapesOnly && path.startsWith('shadow') && o.type === 'line') return;
      if (getPath(o, path.split('.')[0]) === undefined && path.includes('.') && !['action', 'image', 'font', 'innerShadow'].includes(path.split('.')[0])) return;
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
      else if (path === 'textMode' && !isStyle) App.convertTextMode(o, value);
      else setObjectValue(o, path, value);
      if (path === 'labelMode' && value === 'path' && o.type === 'line' && !isStyle && App.textModeOf(o) !== 'simple') App.convertTextMode(o, 'simple'); // along the path: simple text only
      if (path === 'textFit' && value === 'resize' && o.type !== 'line') App.autosize(o, !o.isText);
      if ((path.startsWith('font') || path === 'textMode' || /^textPadding[XY]?$/.test(path)) && M.autoText(o)) App.autosize(o);
      if (path === 'textMode' && value === 'latex' && window.MathTeX && !MathTeX.ready) MathTeX.load();
    });
    if (isStyle) refreshAll(); else App.changed();
  }
  function applyGeo(k, v) {
    const dh = App.selectedDiagram && App.selectedDiagram();
    if (dh) { // a complex object: X and Y move it whole, W and H spread or tighten it (as the corner of its frame)
      const b = Layout.bounds(dh); if (!b || dh.locked) return;
      const val = v * M.measure(App.canvas()).f;
      App.checkpoint();
      if (k === 'x' || k === 'y') App.shiftDiagram(dh, k === 'x' ? val - b.x : 0, k === 'y' ? val - b.y : 0);
      else Layout.fit(dh, k === 'w' ? Math.max(20, val) : b.w, k === 'h' ? Math.max(20, val) : b.h);
      App.changed(); return;
    }
    const ts = App.selectedObjects().filter(o => !App.isLocked(o));
    if (!ts.length) return;
    const f = M.measure(App.canvas()).f;
    App.checkpoint();
    ts.forEach(o => {
      const val = v * f;
      if (o.type === 'line') {
        const bb = M.bbox([o], App.find);
        if (k === 'x') App.moveObjects([o], val - bb.x, 0);
        if (k === 'y') App.moveObjects([o], 0, val - bb.y);
        return;
      }
      if ((k === 'w' || k === 'h') && o.keepAspect) {
        const ar = o.w / o.h;
        if (k === 'w') { o.w = Math.max(1, val); o.h = o.w / ar; } else { o.h = Math.max(1, val); o.w = o.h * ar; }
      } else o[k] = (k === 'w' || k === 'h') ? Math.max(1, val) : val;
    });
    App.changed();
  }

  function bindInspector(ins) {
    const valOf = (el) => el.type === 'checkbox' ? el.checked : el.dataset.log !== undefined ? Math.pow(10, parseFloat(el.value)) : (el.type === 'number' || el.type === 'range') ? parseFloat(el.value) * (el.dataset.len !== undefined ? lenF(el) : 1) : el.value;
    // kerning pairs
    const kernTargets = () => App.selectedObjects().filter(o => o.type !== 'line' && !App.isLocked(o));
    ins.addEventListener('click', (e) => {
      if (e.target.closest('[data-kern-add]')) {
        const pair = $('[data-kern-new]', ins).value, v = +$('[data-kern-val]', ins).value;
        if ([...pair].length !== 2 || !v || !kernTargets().length) return;
        App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, v)); $('[data-kern-new]', ins).value = ''; App.changed();
      }
      const del = e.target.closest('[data-kern-del]');
      if (del) { const pair = del.closest('[data-pair]').dataset.pair; App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, 0)); App.changed(); }
    });
    ins.addEventListener('change', (e) => {
      const el = e.target;
      el._typing = false;
      if (el.matches('[data-kern-pair-val]')) { const pair = el.closest('[data-pair]').dataset.pair; App.checkpoint(); kernTargets().forEach(o => App.setKernPair(o, pair, +el.value)); el.blur(); App.changed(); return; }
      if (el.matches('[data-kern-new], [data-kern-val]')) return;
      if (ins._liveEdit?.element === el) {
        const wasStyle=ins._liveEdit.isStyle;ins._liveEdit=null;
        if(wasStyle)refreshAll();else App.changed();refreshInspectorValues();return;
      }
      if (el.dataset.k) {
        let v = valOf(el);
        if (el.type === 'number' && isNaN(v)) return;
        if (el.dataset.k === 'magnets' && v !== '' && !isNaN(+v)) v = +v;
        applyAll(el.dataset.k, v);
        if(el.type==='number'){const actual=common(App.targets(),el.dataset.k);if(typeof actual==='number')el.value=fmt(el.dataset.len !== undefined ? actual / lenF(el) : actual);}
      } else if (el.dataset.geo) { const v = parseFloat(el.value); if (!isNaN(v)) applyGeo(el.dataset.geo, v); }
      else if (el.dataset.ck) { setCanvas(el.dataset.ck, valOf(el)); }
      else if (el.dataset.dk) { App.checkpoint(); setPath(App.doc, el.dataset.dk, valOf(el)); App.changed(); }
      else if (el.dataset.pref) { prefs[el.dataset.pref] = el.value; savePrefs(); }
      else if (el.closest('.kv')) saveKV();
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
          App.targets().filter(o => o.id.startsWith('style-') || !App.isLocked(o)).forEach(o => { if (!(el.dataset.k.startsWith('fill') && o.type === 'line') && !(el.dataset.k.startsWith('shadow') && o.type === 'line' && App.selectedDiagram && App.selectedDiagram())) setObjectValue(o, el.dataset.k, v); });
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
        // leaving «Stretch» at the image's own pixels would often show a corner of a photo: start from the zoom that fits
        if (segEl.dataset.segK === 'image.placement' && sb.dataset.v !== 'stretch') { let fit = false; App.targets().forEach(o => { if (o.image?.nw && o.image.scale === 1 && (o.image.nw > o.w || o.image.nh > o.h)) { o.image.scale = Math.min(o.w / o.image.nw, o.h / o.image.nh); fit = true; } }); if (fit) App.changed(); }
        if (segEl.dataset.segCk) setCanvas(segEl.dataset.segCk, sb.dataset.v);
        return;
      }
      const tg = e.target.closest('[data-toggle]');
      if (tg) { applyAll(tg.dataset.toggle, !tg.classList.contains('on')); return; }
      const sw = e.target.closest('.swatches i');
      if (sw) {
        const s = sw.parentElement;
        if (s.dataset.swatch) { if (s.dataset.swatch === 'fill.color' && App.targets()[0].fill?.type === 'none') applyAll('fill.type', 'solid'); applyAll(s.dataset.swatch, sw.dataset.c); }
        else setCanvas(s.dataset.swatchC, sw.dataset.c);
        return;
      }
      const sp = e.target.closest('[data-shape]');
      if (sp) { if (sp.dataset.sagoma) { window.ShapeLib?.applySelection(sp.dataset.sagoma); return; } applyAll('shape', sp.dataset.shape); return; }
      const al = e.target.closest('[data-align]');
      if (al) { App.align(al.dataset.align, prefs.alignTo === 'canvas'); return; }
      const cmd = e.target.closest('[data-cmd]');
      if (cmd) { const id = INSPECTOR_COMMANDS[cmd.dataset.cmd]; if (id) Commands.run(id); else runCmd(cmd.dataset.cmd); }
    });
    // Commit direct numeric entries on focus exit too (including scripted/accessibility input).
    ins.addEventListener('focusout',e=>{
      const el=e.target;if(el.type!=='number'||!el.dataset.k||el.value==='')return;
      const value=Number(el.value);if(!Number.isFinite(value))return;
      if(common(App.targets(),el.dataset.k)!==value)el.dispatchEvent(new Event('change',{bubbles:true}));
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
    ins.addEventListener('keydown', (e) => {
      if (e.target.type === 'number' && e.key === 'Enter') { e.target.dispatchEvent(new Event('change', { bubbles: true })); e.target.blur(); }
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
      case 'swapFill': { App.checkpoint(); editable.forEach(o => { if (o.fill) [o.fill.color, o.fill.color2] = [o.fill.color2, o.fill.color]; }); App.changed(); refreshAll(); break; }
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
      case 'setImage': {
        const doc = App.doc, targets = editable.filter(o => o.type !== 'line');
        pickImage((src, nw, nh) => {
          if (App.doc !== doc) return;
          const current = targets.filter(o => !App.isLocked(o) &&
            (App.find(o.id) === o || Object.values(App.styles).includes(o)));
          if (!current.length) return;
          App.checkpoint();
          current.forEach(o => { o.image = { src, nw, nh, placement: 'stretch', opacity: 1, scale: 1 }; });
          App.changed();
        });
        break;
      }
      case 'fitImage': { // the largest zoom at which the whole image stays inside the shape
        const imgs = editable.filter(o => o.image && o.image.nw && o.image.nh && !App.isLocked(o));
        if (!imgs.length) break;
        App.checkpoint(); imgs.forEach(o => { o.image.scale = Math.min(o.w / o.image.nw, o.h / o.image.nh); }); App.changed(); break;
      }
      case 'removeImage': App.checkpoint(); editable.forEach(o => { delete o.image; }); App.changed(); break;
      case 'setBg': pickImage((src) => { App.checkpoint(); const old = App.canvas().background; App.canvas().background = { src, opacity: 1, mode: 'fit', ...(old?.repeat ? { repeat: old.repeat } : {}) }; App.changed(); }); break;
      case 'removeBg': App.checkpoint(); delete App.canvas().background; App.changed(); break;
      case 'setDefaults': setAsDefaults(); break;
      case 'restoreDefaults': restoreDefaults(); break;
      case 'removePoint': App.removeLinePoint(); break;
      case 'editLabel': App.beginTextEdit(App.selectedLine()); break;
      case 'retractHandles': { App.retractLineHandles(); break; }
      case 'pointCorner': { const l = App.selectedLine(); if (l && App.selPoint) App.setLinePointCorner(!l.points[App.selPoint.index].corner); break; }
      case 'straighten': App.straightenLine(); break;
      case 'addData': { const o = sel[0]; if (!o) return; App.checkpoint(); o.data = o.data || []; o.data.push({ k: '', v: '' }); App.changed(); break; }
      case 'combine': {
        App.combineShapes('union');
        break;
      }
    }
  }
  function pickImage(cb) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { const img = new Image(); img.onload = () => cb(rd.result, img.naturalWidth, img.naturalHeight); img.src = rd.result; };
      rd.readAsDataURL(f);
    };
    inp.click();
  }
  function saveKV() {
    const o = App.selectedObjects()[0]; if (!o || App.isLocked(o)) return;
    App.checkpoint();
    o.data = $$('#kv .kv-row').map(r => ({ k: r.querySelector('.k').value, v: r.querySelector('.v').value })).filter(x => x.k || x.v);
    App.changed();
  }

  // ---- refreshing ----
  function common(objs, path) {
    const vals = objs.map(o => {const value=getPath(o,path);if(value===undefined&&path==='fill.opacity'&&o.fill)return 1;/* opaque until set */if(value===undefined&&path==='textMode')return 'simple';if((value===undefined||value===null)&&path==='magnets')return o.sagoma?undefined:'4';return value===undefined&&o.type==='line'&&path.startsWith('font.')?getPath(M.defaultShapeStyle(),path):value;});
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
      else if (el.dataset.log !== undefined && typeof v === 'number') el.value = Math.log10(Math.max(1e-6, v));
      else el.value = typeof v === 'number' ? fmt(el.dataset.len !== undefined ? v / lenF(el) : v) : v;
    };
    // links point to areas and layers by id (renaming keeps them); the menus list the document's areas and the area's layers
    $$('select[data-choices]', ins).forEach(el => {
      const list = el.dataset.choices === 'canvases' ? App.doc.canvases.map(c => [c.id, c.name]) : App.canvas().layers.map(l => [l.id, l.name]);
      const key = JSON.stringify(list), q = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      if (el._choices !== key) { el._choices = key; el.innerHTML = '<option value="">—</option>' + list.map(([v, n]) => `<option value="${q(v)}">${q(n)}</option>`).join(''); }
    });
    $$('[data-k]', ins).forEach(el => setCtl(el, common(ts, el.dataset.k)));
    const ct = canvasTarget();
    $$('[data-ck]', ins).forEach(el => setCtl(el, getPath(ct, el.dataset.ck)));
    $$('[data-dk]', ins).forEach(el => setCtl(el, getPath(App.doc, el.dataset.dk)));
    $$('[data-ck="scale"]', ins).forEach(el => setCtl(el, M.measure(ct).f));
    $$('output[data-pct]', ins).forEach(o => { const r = o.previousElementSibling?.querySelector('input[type="range"]'); o.textContent = r && r.value !== '' ? `${Math.round((r.dataset.log !== undefined ? Math.pow(10, +r.value) : +r.value) * 100)} %` : ''; });
    $$('.img-zoom', ins).forEach(r => { r.hidden = common(ts, 'image.placement') === 'stretch'; }); // without a scale of its own: the unit's real size
    $$('[data-len-unit]', ins).forEach(el => { const dk = el.closest('.num')?.querySelector('[data-dk]'); el.textContent = M.measure(dk ? M.ensureInheritance(App.doc).master : el.closest('[data-pane="units"],[data-pane="grid"]') ? ct : c).abbr; });
    $$('[data-pref]', ins).forEach(el => { el.value = prefs[el.dataset.pref] || el.options[0].value; });
    $$('.swatches[data-swatch]', ins).forEach(s=>{const color=common(ts,s.dataset.swatch);$$('i',s).forEach(i=>i.classList.toggle('on',i.dataset.c===color));});
    $$('.seg[data-seg-k]', ins).forEach(s => { const v = common(ts, s.dataset.segK); $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
    $$('.seg[data-seg-ck]', ins).forEach(s => { const v = getPath(ct, s.dataset.segCk); $$('button', s).forEach(b => b.classList.toggle('on', b.dataset.v === v)); });
    $$('[data-toggle]', ins).forEach(b => b.classList.toggle('on', common(ts, b.dataset.toggle) === true));
    $$('.dial', ins).forEach(d => { const v = d.dataset.dialK ? common(ts, d.dataset.dialK) : getPath(c, d.dataset.dialCk); d.querySelector('i').style.transform = `rotate(${typeof v === 'number' ? v : 0}deg)`; });
    { const sg = common(ts, 'sagoma'), cur = sg ? 'sagoma:' + sg : common(ts, 'shape'); $$('[data-shape]', ins).forEach(b => b.classList.toggle('on', cur === b.dataset.shape)); }

    // geometry in canvas units
    const geoTargets = sel.length ? sel : [], geoDiagram = App.selectedDiagram && App.selectedDiagram(), geoBox = geoDiagram && Layout.bounds(geoDiagram);
    $$('[data-geo]', ins).forEach(el => {
      const k = el.dataset.geo;
      if (!geoTargets.length) { el.value = ''; el.disabled = true; return; }
      el.disabled = false;
      if (geoBox) { if (el !== document.activeElement) el.value = fmt(geoBox[k] / u.f); el.placeholder = ''; return; } // a complex object: its box
      const vals = geoTargets.map(o => o.type === 'line' ? (M.bbox([o], App.find) || {})[k] : o[k]);
      const same = vals.every(v => Math.abs(v - vals[0]) < 1e-6);
      if (el !== document.activeElement) el.value = same ? fmt(vals[0] / u.f) : '';
      el.placeholder = same ? '' : '--';
    });
    $$('.ins-page[data-page="canvas"] .num .unit, .ins-page[data-page="object"] [data-pane="geometry"] .geo-unit', ins).forEach(() => {});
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
    $$('.when-ortho', ins).forEach(r => r.classList.toggle('hidden', common(ts, 'lineType') !== 'orthogonal'));
    { // kerning pairs of the selected shape or text
      const kl = $('[data-kern-list]', ins), one = ts.length === 1 && ts[0].type !== 'line' ? ts[0] : null, pairs = (one && one.kernPairs) || {};
      const key = JSON.stringify([one && one.id, pairs]);
      if (kl && kl._key !== key && !(kl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) {
        kl._key = key;
        kl.innerHTML = Object.keys(pairs).length ? Object.entries(pairs).map(([p, v]) => `<span class="kern-pair" data-pair="${R.esc(p)}"><b>${R.esc(p)}</b><input type="number" step="5" data-kern-pair-val value="${v}" aria-label="${R.esc(tr('ins.kernPair', { pair: p }))}"><span class="unit">‰</span><button class="icon-btn" data-kern-del title="${R.esc(tr('ins.kernPairDelete'))}" aria-label="${R.esc(tr('ins.kernPairDeleteNamed', { pair: p }))}">×</button></span>`).join('') : `<span class="muted">${esc(tr('ins.noKernPairs'))}</span>`;
      }
    }
    $$('.when-not-line', ins).forEach(r => r.classList.toggle('hidden', !ts.length || ts.some(o => o.type === 'line')));
    { // the mode of the text: generated texts (Script parts, UML classes, Computed shapes) stay simple, and so does a
      // label along its line; the rows that do not apply to the mode are hidden (a mixed selection shows them all)
      const fixed = ts.some(o => App.textModeFixed(o)), mode = common(ts, 'textMode');
      const alongPath = ts.some(o => o.type === 'line' && o.labelMode === 'path');
      $$('.when-text-mode', ins).forEach(r => r.classList.toggle('hidden', !ts.length || fixed || alongPath));
      $$('.seg[data-seg-k="textMode"] button', ins).forEach(b => { b.disabled = false; b.title = tr(`ins.textMode${b.dataset.v[0].toUpperCase()}${b.dataset.v.slice(1)}.t`); });
      { // the behaviour menu: the envelope (simple text only) shows as its fifth choice
        const env = ts.length > 0 && ts.every(o => o.type !== 'line' && o.textEnvelope && App.textModeOf(o) === 'simple');
        $$('select[data-k="textFit"]', ins).forEach(s => { if (env) s.value = 'envelope'; const op = s.querySelector('option[value="envelope"]'); if (op) { op.disabled = mode === 'markdown' || mode === 'latex'; op.title = op.disabled ? tr('ins.envelopeSimpleOnly') : ''; } });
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
    { // with the envelope the text fills the shape: its size no longer matters
      const env = ts.length > 0 && ts.every(o => o.type !== 'line' && o.textEnvelope);
      // «Fit to shape»: the shape chooses the size (the one it is drawn at is shown)
      const fit = !env && ts.length > 0 && ts.every(o => o.type !== 'line' && o.textFit === 'size');
      const fs = fit && ts.length === 1 ? Render.fitSize(ts[0]) : null;
      $$('[data-k="font.size"]', ins).forEach(el => {
        el.disabled = env || fit; el.title = env ? tr('ins.envelopeSizeHint') : fit ? tr('ins.fitSizeHint', { size: fs ?? '–' }) : '';
        if (fs && el !== document.activeElement) el.value = fs;
      });
    }
    $$('.when-label-path', ins).forEach(r => r.classList.toggle('hidden', common(ts, 'labelMode') !== 'path'));
    $$('.when-label-anchor', ins).forEach(r => r.classList.toggle('hidden', !['pinned', 'leader'].includes(common(ts, 'labelMode'))));
    // corner rounding only applies to shapes with corners (polygons, rectangles, Custom outlines with corner points)
    { const shapes = ts.filter(o => o.type !== 'line' && !String(o.id).startsWith('style-')), ok = !shapes.length || shapes.some(o => M.hasCorners(o));
      $$('.when-corners', ins).forEach(r => { r.classList.toggle('disabled-row', !ok); r.title = ok ? '' : tr('ins.noCorners'); $$('input', r).forEach(i => { i.disabled = !ok; }); }); }
    const at = common(ts, 'action.type');
    $$('.when-url', ins).forEach(r => r.classList.toggle('hidden', at !== 'url'));
    $$('.when-canvas', ins).forEach(r => r.classList.toggle('hidden', at !== 'canvas'));
    $$('.when-layer', ins).forEach(r => r.classList.toggle('hidden', at !== 'layer'));
    const onlyLines = ts.every(o => o.type === 'line');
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
      line: t0.lineType ? esc(I18n.has('ins.' + t0.lineType) ? tr('ins.' + t0.lineType) : t0.lineType) : '',
      font: t0.font ? `${t0.font.family} ${t0.font.size}` : '',
      geometry: sel.length === 1 && sel[0].type !== 'line' ? `${fmt(sel[0].w / u.f)} × ${fmt(sel[0].h / u.f)} ${u.abbr}` : '',
      csize: c.mode === 'fixed' ? tr(c.pagesX * c.pagesY > 1 ? 'ins.sum.pages' : 'ins.sum.page', { n: c.pagesX * c.pagesY }) : tr('ins.flexible'),
      units: M.measure(canvasTarget()).abbr,
      grid: tr(c.grid.show ? 'ins.sum.gridShown' : 'ins.sum.gridHidden'),
      cfill: sumSwatch(c.fill.color),
    };
    $$('.pane', ins).forEach(p => { $('.pane-summary', p).innerHTML = summaries[p.dataset.pane] || ''; });

    // key/value table
    const kv = $('#kv');
    if (kv && !kv.contains(document.activeElement)) {
      const o = sel[0];
      kv.innerHTML = o ? `<div class="kv-head"><span>${esc(tr('ins.kvKey'))}</span><span>${esc(tr('ins.kvValue'))}</span></div>` + (o.data || []).map(d => `<div class="kv-row"><input class="field k" value="${esc(d.k)}"><input class="field v" value="${esc(d.v)}"></div>`).join('') : '';
    }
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
