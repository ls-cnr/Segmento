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

/* Segmento — its menu bar: which entries, where, in what order (js/menus.js). The entries are the commands of js/ui.js. */
Menus.layout([
  { id: 'segmento', label: 'menu.segmento', bold: true, items: [
    'segmento.aboutSegmento', 'segmento.checkUpdates', 'segmento.settings',
    '-',
    'segmento.keyboardShortcuts',
    '-',
    'segmento.setCurrentAsDefaultSettings', 'segmento.restoreFactoryDefaultSettings',
  ] },
  { id: 'file', label: 'menu.file', items: [
    'file.new', 'file.open', 'file.openRecent', 'file.openSampleDiagram',
    '-',
    'file.close', 'file.save', 'file.saveAs', 'file.rename',
    '-',
    'file.export', 'file.exportSelection', 'file.exportGraffle',
    '-',
    'file.pageSetup', 'file.print',
  ] },
  { id: 'edit', label: 'menu.edit', items: [
    'edit.undo', 'edit.redo',
    '-',
    'edit.cut', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.delete',
    '-',
    'edit.selectAll', 'edit.deselectAll',
    { label: 'menu.edit.select', items: [
      'edit.allShapes', 'edit.allLines', 'edit.similarObjects', 'edit.connectedObjects', 'edit.ancestors',
      'edit.descendants',
    ] },
  ] },
  { id: 'format', label: 'menu.format', items: [
    'format.bold', 'format.italic', 'format.underline', 'format.bigger', 'format.smaller',
    '-',
    { label: 'menu.format.text', items: [
      'format.alignLeft', 'format.center', 'format.alignRight', 'format.justify',
    ] },
    'format.shape',
    '-',
    'format.copyStyle', 'format.pasteStyle',
  ] },
  { id: 'arrange', label: 'menu.arrange', items: [
    'arrange.bringToFront', 'arrange.bringForward', 'arrange.sendBackward', 'arrange.sendToBack',
    '-',
    'arrange.group', 'arrange.ungroup',
    '-',
    { label: 'menu.arrange.align', items: [
      'arrange.leftEdges', 'arrange.horizontalCenters', 'arrange.rightEdges',
      '-',
      'arrange.topEdges', 'arrange.verticalCenters', 'arrange.bottomEdges',
      '-',
      'arrange.distributeHorizontally', 'arrange.distributeVertically',
    ] },
    { label: 'menu.arrange.size', items: [
      'arrange.makeSameWidth', 'arrange.makeSameHeight', 'arrange.sizeToFitText',
    ] },
    '-',
    'arrange.lock', 'arrange.unlock',
  ] },
  { id: 'canvas', label: 'menu.canvas', items: [
    'canvas.newCanvas', 'canvas.duplicateCanvas', 'canvas.deleteCanvas',
    '-',
    'canvas.previousCanvas', 'canvas.nextCanvas',
    '-',
    'canvas.newLayer', 'canvas.duplicateLayer', 'canvas.deleteLayer',
    '-',
    'canvas.sizeToFitObjects',
  ] },
  { id: 'view', label: 'menu.view', items: [
    'view.zoomIn', 'view.zoomOut', 'view.actualSize', 'view.zoomToFit', 'view.zoomToSelection',
    '-',
    'view.rulers', 'view.gridLines', 'view.snapToGrid', 'view.pageBreaks', 'view.smartGuides', 'view.magnets',
    '-',
    'view.toggleSidebar', 'view.layers', 'view.guides', 'view.outline', 'view.selection',
    '-',
    'view.enterFullScreen',
  ] },
  { id: 'inspectors', label: 'menu.inspectors', items: [
    'inspectors.object', 'inspectors.properties', 'inspectors.canvas', 'inspectors.document',
    'inspectors.stencilBrowser',
    '-',
    'inspectors.toggle', 'inspectors.expandAllInspectors', 'inspectors.collapseAllInspectors',
    '-',
    { header: 'menu.inspectors.workspaces' },
    'inspectors.sidebar', 'inspectors.floating', 'inspectors.palettes',
  ] },
  { id: 'window', label: 'menu.window', items: [
    'window.minimize', 'window.zoom',
    '-',
    'window.current',
  ] },
  { id: 'help', label: 'menu.help', items: [
    'help.keyboardShortcuts',
  ] },
]);
