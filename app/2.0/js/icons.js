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

/* Icon set — simple line icons for the diagram editor toolbar and inspector. */
(function () {
  const s = (body, vb = '0 0 20 20') =>
    `<svg viewBox="${vb}" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

  window.Icons = {
    // toolbar chrome
    sidebar: s('<rect x="2.5" y="4" width="15" height="12" rx="2.2"/><line x1="7.5" y1="4" x2="7.5" y2="16"/><line x1="4.2" y1="7" x2="6" y2="7"/><line x1="4.2" y1="9.2" x2="6" y2="9.2"/><line x1="4.2" y1="11.4" x2="6" y2="11.4"/>'),
    inspect: s('<rect x="2.5" y="4" width="15" height="12" rx="2.2"/><line x1="12.5" y1="4" x2="12.5" y2="16"/><line x1="14" y1="7" x2="15.8" y2="7"/><line x1="14" y1="9.2" x2="15.8" y2="9.2"/><line x1="14" y1="11.4" x2="15.8" y2="11.4"/>'),
    stencils: s('<rect x="3" y="3" width="6" height="6" rx="1"/><circle cx="14" cy="6" r="3"/><path d="M3.5 16.5 L6 11.5 L8.5 16.5 Z"/><rect x="11" y="11" width="6" height="6" rx="3" ry="1.5"/>'),
    computed: s('<path d="M5 2.8h7l3.5 3.5v10.9H5z"/><path d="M12 2.8v3.5h3.5"/><path d="M8.6 9.3 7 11l1.6 1.7M11.4 9.3 13 11l-1.6 1.7"/>'),
    // the Model tool: two typed nodes and the relation of a metamodel
    model: s('<rect x="2.5" y="2.5" width="7" height="6" rx="1"/><path d="M2.5 4.8h7"/><rect x="10.5" y="11.5" width="7" height="6" rx="1"/><path d="M10.5 13.8h7"/><path d="M6 8.5v5.5h4.5"/><path d="M8.6 12.5l1.9 1.5-1.9 1.5"/>'),
    multipart: s('<rect x="2" y="8" width="4.5" height="4" rx=".8"/><circle cx="10" cy="10" r="1.6" fill="currentColor"/><rect x="13.5" y="2.5" width="4.5" height="4" rx=".8"/><rect x="13.5" y="13.5" width="4.5" height="4" rx=".8"/><path d="M6.5 10h1.9M11.3 9 13.5 5.5M11.3 11l2.2 3.5"/>'),
    front: s('<rect x="3" y="3" width="9" height="9" rx="1" stroke-dasharray="2 1.6"/><rect x="8" y="8" width="9" height="9" rx="1" fill="currentColor" fill-opacity=".85"/>'),
    back: s('<rect x="8" y="8" width="9" height="9" rx="1" stroke-dasharray="2 1.6"/><rect x="3" y="3" width="9" height="9" rx="1" fill="currentColor" fill-opacity=".85"/>'),
    newLayer: s('<path d="M10 3.5 L17 7 L10 10.5 L3 7 Z"/><path d="M3 10.3 L10 13.8 L17 10.3"/><line x1="15.5" y1="13" x2="15.5" y2="18"/><line x1="13" y1="15.5" x2="18" y2="15.5"/>'),
    newCanvas: s('<rect x="3" y="3" width="12" height="12" rx="1.2"/><line x1="15.5" y1="12.5" x2="15.5" y2="18.5"/><line x1="12.5" y1="15.5" x2="18.5" y2="15.5"/>'),
    share: s('<path d="M7 7 L10 4 L13 7"/><line x1="10" y1="4" x2="10" y2="12.5"/><path d="M7.5 9.5 H5.5 V17 H14.5 V9.5 H12.5"/>'),
    panelClose: s('<rect x="2.5" y="4" width="15" height="12" rx="2.2"/><path d="M7.5 4v12M14 7.5 11.5 10l2.5 2.5"/>'),
    chevronRight: s('<path d="M8 5 L13 10 L8 15"/>'),
    chevronLeft: s('<path d="M12 5 L7 10 L12 15"/>'),
    chevronDown: s('<path d="M5 8 L10 13 L15 8"/>'),

    // the command bar: one icon per command (js/commandbar.js ICON)
    forward: s('<rect x="2.5" y="7" width="10" height="10" rx="1" fill="currentColor" fill-opacity=".25"/><path d="M15.5 13V3.5M12.8 6.2l2.7-2.7 2.7 2.7"/>'),
    backward: s('<rect x="2.5" y="3" width="10" height="10" rx="1" stroke-dasharray="2 1.6"/><path d="M15.5 7v9.5M12.8 13.8l2.7 2.7 2.7-2.7"/>'),
    similar: s('<rect x="2.5" y="3" width="6" height="6" rx="1"/><rect x="11.5" y="3" width="6" height="6" rx="1"/><rect x="7" y="11.5" width="6" height="6" rx="1" stroke-dasharray="2 1.5"/>'),
    connected: s('<rect x="2.5" y="2.5" width="6.5" height="5" rx="1"/><rect x="11" y="12.5" width="6.5" height="5" rx="1"/><path d="M5.7 7.5v7.5H11"/>'),
    link: s('<path d="M8.6 11.4l2.8-2.8M7.4 8.6l-2.8 2.8a2.8 2.8 0 0 0 4 4l2.8-2.8m-2.8-5.2 2.8-2.8a2.8 2.8 0 0 1 4 4l-2.8 2.8"/>'),
    saveShape: s('<path d="M9 3.2 11 7.3l4.5.6-3.3 3.1.8 4.4L9 13.3l-4 2.1.8-4.4L2.5 7.9 7 7.3z"/><path d="M15.5 12.5v5M13 15h5"/>'),
    unlink: s('<path d="M8.6 11.4 6.6 13.4a2.5 2.5 0 0 1-3.5-3.5l2-2"/><path d="M11.4 8.6l2-2a2.5 2.5 0 0 1 3.5 3.5l-2 2"/><path d="M3.5 3.5l2 2M16.5 16.5l-2-2M8 2.5v2M12 17.5v-2"/>'),
    fitText: s('<rect x="2.5" y="4" width="15" height="12" rx="1" stroke-dasharray="2 1.6"/><path d="M6.5 8h7M10 8v5.5"/>'),
    detachTail: s('<rect x="2.5" y="7.5" width="5" height="5" rx=".8"/><path d="M11 10h6.5M14.7 7.2l2.8 2.8-2.8 2.8"/><path d="M9.2 6.5v7" stroke-dasharray="1.4 1.4"/>'),
    detachHead: s('<rect x="12.5" y="7.5" width="5" height="5" rx=".8"/><path d="M2.5 10h6M5.8 7.2 8.6 10l-2.8 2.8"/><path d="M10.8 6.5v7" stroke-dasharray="1.4 1.4"/>'),
    group: s('<rect x="2.5" y="2.5" width="15" height="15" rx="1.5" stroke-dasharray="2.2 1.8"/><rect x="5" y="5" width="5" height="5" rx=".8"/><circle cx="12.5" cy="12.5" r="2.6"/>'),
    ungroup: s('<rect x="2.5" y="2.5" width="6" height="6" rx=".8"/><circle cx="14.5" cy="14.5" r="3"/><path d="M9.8 9.8l1.6 1.6" stroke-dasharray="1.2 1.2"/>'),
    union: s('<path d="M10 5.67A5 5 0 1 0 10 14.33A5 5 0 1 0 10 5.67Z" fill="currentColor" fill-opacity=".3"/>'),
    difference: s('<path d="M10 5.67A5 5 0 1 0 10 14.33A5 5 0 0 1 10 5.67Z" fill="currentColor" fill-opacity=".3"/><circle cx="12.5" cy="10" r="5" stroke-dasharray="1.8 1.5"/>'),
    intersection: s('<circle cx="7.5" cy="10" r="5"/><circle cx="12.5" cy="10" r="5"/><path d="M10 5.67A5 5 0 0 1 10 14.33A5 5 0 0 1 10 5.67Z" fill="currentColor" fill-opacity=".45"/>'),
    restore: s('<path d="M4.5 10a5.5 5.5 0 1 0 1.6-3.9"/><path d="M5.6 2.8v3.6h3.6"/>'),
    sameWidth: s('<rect x="3" y="3.5" width="14" height="4" rx=".8"/><rect x="3" y="12.5" width="14" height="4" rx=".8"/><path d="M3 10h14" stroke-dasharray="1.4 1.4"/>'),
    sameHeight: s('<rect x="3.5" y="3" width="4" height="14" rx=".8"/><rect x="12.5" y="3" width="4" height="14" rx=".8"/><path d="M10 3v14" stroke-dasharray="1.4 1.4"/>'),
    duplicate: s('<rect x="7" y="7" width="10" height="10" rx="1.2"/><path d="M13.5 7V4.5a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1H7"/>'),
    dropper: s('<path d="M12.6 4.2a2.1 2.1 0 0 1 3.2 3.2L13.6 9.6l-3.2-3.2z"/><path d="M11.4 7.4 4.6 14.2v2.2h2.2L13.6 9.6"/>'),
    pasteStyle: s('<rect x="4" y="4" width="12" height="13.5" rx="1.2"/><path d="M7.5 4V2.8h5V4"/><path d="M7 9.5h6M7 12.5h4"/>'),
    convert: s('<rect x="10" y="3.5" width="7.5" height="13" rx="1"/><path d="M12 8h3.5M12 11h3.5"/><path d="M2.5 10h5M5.3 7.2 8.1 10l-2.8 2.8"/>'),
    editProfile: s('<path d="M4 2.8h7l3 3V9"/><path d="M4 2.8v14.4h5"/><path d="M11 2.8v3h3"/><path d="M15.6 10.8l1.6 1.6-5 5h-1.6v-1.6z"/>'),
    refresh: s('<path d="M15.8 8.5A6 6 0 0 0 4.9 6.8"/><path d="M4.5 3v4h4"/><path d="M4.2 11.5a6 6 0 0 0 10.9 1.7"/><path d="M15.5 17v-4h-4"/>'),
    library: s('<path d="M3 12.5v3.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5"/><path d="M10 3v9M6.5 8.5 10 12l3.5-3.5"/>'),
    more: s('<circle cx="4.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor" stroke="none"/>'),
    dot: s('<circle cx="10" cy="10" r="3"/>'),
    addChild: s('<rect x="2.5" y="2.5" width="7" height="5" rx="1"/><path d="M6 7.5V14h3"/><rect x="9" y="11.5" width="5" height="5" rx="1" stroke-dasharray="1.6 1.3"/><path d="M15 2.5v4M13 4.5h4"/>'),
    ganttTask: s('<path d="M2.5 4.5h7"/><rect x="5.5" y="8" width="10" height="4.5" rx="1"/><path d="M15 2v5M12.5 4.5h5"/>'),
    calendar: s('<rect x="2.5" y="4" width="15" height="14" rx="1.5"/><path d="M6 2v4m8-4v4M2.5 8h15M6 11h.5m3.25 0h.5m3.25 0h.5M6 14.5h.5m3.25 0h.5m3.25 0h.5"/>'),
    ganttSummary: s('<rect x="2.5" y="7" width="13" height="4" rx=".8" fill="currentColor"/><path d="M3.5 14.5h5M9 16.5h5"/><path d="M15 1.5v4M13 3.5h4"/>'),
    // a sheet: rows and columns, two cells filled (the Excel export of a Gantt)
    mermaid: s('<rect x="2.5" y="3.5" width="15" height="13" rx="2"/><path d="M5.5 13V7l4.5 4 4.5-4v6"/>'),
    // the object written to a file: the format's mark, smaller, with an arrow down
    mermaidExport: s('<rect x="2.5" y="2.5" width="11" height="10" rx="1.6"/><path d="M5 10V5.6l3 2.8 3-2.8V10"/><path d="M16 9.5v8M13.2 14.8l2.8 2.8 2.8-2.8"/>'),
    excelExport: s('<rect x="2.5" y="2.5" width="11" height="10" rx="1.2"/><path d="M2.5 5.8h11M2.5 9.2h11M6 2.5v10"/><path d="M16 9.5v8M13.2 14.8l2.8 2.8 2.8-2.8"/>'),
    ganttExcel: s('<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M2.5 7.5h15M2.5 11.5h15M7 3.5v13"/><rect x="8.5" y="8.5" width="5" height="2" fill="currentColor" stroke="none"/><rect x="11" y="12.5" width="5" height="2" fill="currentColor" stroke="none"/>'),
    ganttMilestone: s('<path d="M8 6.5 11.5 10 8 13.5 4.5 10z" fill="currentColor"/><path d="M15 2v5M12.5 4.5h5"/>'),
    addSibling: s('<rect x="2.5" y="7.5" width="6" height="5" rx="1"/><rect x="11.5" y="7.5" width="6" height="5" rx="1" stroke-dasharray="1.6 1.3"/><path d="M14.5 2.5v4M12.5 4.5h4"/>'),
    compact: s('<path d="M3 3l5 5M8 4v4H4M17 17l-5-5M12 16v-4h4M17 3l-5 5M12 4v4h4M3 17l5-5M4 12h4v4"/>'),
    collapse: s('<rect x="7" y="2.5" width="6" height="4.5" rx="1"/><path d="M10 7v3.5"/><path d="M5 12.5h10" stroke-dasharray="1.6 1.4"/><path d="M7.5 15.5 10 13l2.5 2.5"/>'),
    lane: s('<rect x="2.5" y="3" width="15" height="14" rx="1"/><path d="M7.5 3v14M12.5 3v14"/>'),
    lanes: s('<rect x="2.5" y="3" width="15" height="14" rx="1"/><path d="M2.5 7h15M7 7v10M12 7v10"/>'),
    poolOff: s('<rect x="2.5" y="3" width="15" height="14" rx="1" stroke-dasharray="2 1.6"/><path d="M7 7v10M12 7v10"/>'),
    laneDetach: s('<rect x="2.5" y="3" width="6" height="14" rx="1"/><rect x="11.5" y="5" width="6" height="12" rx="1" stroke-dasharray="1.8 1.4"/><path d="M9.5 3.5l2 1.5"/>'),
    branchAxis: s('<path d="M10 17.5V3M7.5 5.5 10 3l2.5 2.5"/><path d="M10 12 15.5 8.5M10 9 4.5 6"/>'),
    // the Line tool: a straight line with an arrowhead
    arrowTail: s('<path d="M5 10h12"/><circle cx="4.5" cy="10" r="2" fill="currentColor" stroke="none"/>'),
    arrowHead: s('<path d="M3 10h12"/><path d="m11 5 6 5-6 5z" fill="currentColor" stroke="none"/>'),
    arrowLine: s('<path d="M3.5 16.5 15.5 4.5"/><path d="M9.2 4.2h6.6v6.6" stroke-width="1.5"/>'),
    // the Polyline tool: vertices joined by straight segments
    label: s('<path d="M2.5 14.5h15"/><rect x="5" y="4" width="10" height="7" rx="1.5"/><path d="M7.5 7.5h5"/>'),
    polyline: s('<path d="M3 15.5 7.5 5l5 8.5L17 4"/><rect x="1.8" y="14.3" width="2.4" height="2.4" fill="currentColor" stroke="none"/><rect x="6.3" y="3.8" width="2.4" height="2.4" fill="currentColor" stroke="none"/><rect x="11.3" y="12.3" width="2.4" height="2.4" fill="currentColor" stroke="none"/><rect x="15.8" y="2.8" width="2.4" height="2.4" fill="currentColor" stroke="none"/>'),

    // tools
    select: s('<path d="M6 3 L6 15.5 L9 12.6 L11.2 17.2 L13 16.4 L10.8 11.8 L15 11.6 Z" fill="currentColor" stroke-width="1"/>'),
    shape: s('<rect x="3" y="3" width="10" height="10" rx="1.2"/><circle cx="12.5" cy="12.5" r="4.8" fill="var(--tool-bg,#fff)"/>'),
    line: s('<rect x="2.5" y="12.5" width="5" height="5" rx=".8"/><rect x="12.5" y="2.5" width="5" height="5" rx=".8"/><line x1="7.5" y1="12.5" x2="12.5" y2="7.5"/>'),
    text: s('<path d="M5 5 H15 M10 5 V16 M8 16 H12" stroke-width="1.6"/>'),
    pen: s('<path d="M10 2.5 L14.5 9.5 L12 16 H8 L5.5 9.5 Z"/><circle cx="10" cy="10" r="1.2"/><line x1="10" y1="2.5" x2="10" y2="8.8"/><line x1="7.5" y1="17.5" x2="12.5" y2="17.5"/>'),
    pointEditor: s('<path d="M3 15 C 6 4, 12 4, 17 12"/><rect x="8.2" y="5.2" width="3.2" height="3.2" fill="currentColor"/><line x1="4" y1="6.8" x2="16" y2="6.8" stroke-width="1"/>'),
    divider: s('<path d="M3 10 H17" stroke-dasharray="2 2"/><path d="M6 4 L14 16 M14 4 L6 16"/>'),
    diagram: s('<rect x="7.5" y="2.5" width="5" height="4" rx=".8"/><rect x="2.5" y="13.5" width="5" height="4" rx=".8"/><rect x="12.5" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5 13.5 V10 H15 V13.5"/>'),
    brush: s('<path d="M15.5 2.5 L9 10.5 L11 12.5 L17.5 4.5 Z"/><path d="M8.5 11.5 C 6 11.5, 5.5 14, 5 16 C 4.6 17.2, 3.5 17.5, 2.5 17.5 C 6 18.5, 10.5 17, 10.2 13.4 Z" fill="currentColor"/>'),
    stamp: s('<path d="M8 3.5 H12 V8 C12 9.5 15.5 10 15.5 12 V13.5 H4.5 V12 C4.5 10 8 9.5 8 8 Z"/><line x1="3.5" y1="16.5" x2="16.5" y2="16.5" stroke-width="1.6"/>'),
    magnet: s('<path d="M4.5 3.5 V10 A5.5 5.5 0 0 0 15.5 10 V3.5 H12.3 V10 A2.3 2.3 0 0 1 7.7 10 V3.5 Z"/><line x1="4.5" y1="6.5" x2="7.7" y2="6.5"/><line x1="12.3" y1="6.5" x2="15.5" y2="6.5"/>'),
    zoom: s('<circle cx="8.5" cy="8.5" r="5"/><line x1="12.2" y1="12.2" x2="17" y2="17" stroke-width="1.8"/>'),
    hand: s('<path d="M7 10.5 V5 a1.2 1.2 0 0 1 2.4 0 V9.5 V3.8 a1.2 1.2 0 0 1 2.4 0 V9.5 V4.8 a1.2 1.2 0 0 1 2.4 0 V10 V7 a1.2 1.2 0 0 1 2.4 0 V12 C16.6 15.5 14.5 17.5 11.5 17.5 C9 17.5 8 16.5 6.5 14.5 L4 11.2 a1.3 1.3 0 0 1 2 -1.6 Z"/>'),
    browse: s('<circle cx="10" cy="10" r="7"/><path d="M8.3 6.8 L13.2 10 L8.3 13.2 Z" fill="currentColor"/>'),

    // inspector tabs
    tabObject: s('<rect x="2.5" y="2.5" width="9" height="9" rx="1"/><circle cx="12.5" cy="12.5" r="5" fill="var(--tab-fill,#fff)"/>'),
    tabProperties: s('<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5 V4.6 M10 15.4 V17.5 M2.5 10 H4.6 M15.4 10 H17.5 M4.7 4.7 L6.2 6.2 M13.8 13.8 L15.3 15.3 M4.7 15.3 L6.2 13.8 M13.8 6.2 L15.3 4.7"/><circle cx="10" cy="10" r="5.4"/>'),
    tabCanvas: s('<rect x="2.5" y="3.5" width="15" height="13" rx="1"/><path d="M2.5 7 H17.5 M6 3.5 V16.5" stroke-width="1"/>'),
    tabDocument: s('<path d="M5 2.5 H11.5 L15.5 6.5 V17.5 H5 Z"/><path d="M11.5 2.5 V6.5 H15.5"/><line x1="7.5" y1="10" x2="13" y2="10"/><line x1="7.5" y1="12.5" x2="13" y2="12.5"/><line x1="7.5" y1="15" x2="11" y2="15"/>'),
    tabStencils: s('<rect x="2.5" y="2.5" width="6" height="6" rx="1"/><rect x="11.5" y="2.5" width="6" height="6" rx="3"/><rect x="2.5" y="11.5" width="6" height="6" rx="1"/><path d="M14.5 11.5 L17.5 17.5 H11.5 Z"/>'),

    // sidebar tabs
    sbLayers: s('<path d="M10 3 L17.5 7 L10 11 L2.5 7 Z"/><path d="M2.5 10 L10 14 L17.5 10"/><path d="M2.5 13 L10 17 L17.5 13"/>'),
    sbGuides: s('<rect x="2.5" y="2.5" width="15" height="15" rx="1"/><line x1="7" y1="2.5" x2="7" y2="17.5" stroke-dasharray="1.5 1.5"/><line x1="2.5" y1="12" x2="17.5" y2="12" stroke-dasharray="1.5 1.5"/>'),
    sbOutline: s('<line x1="5" y1="5" x2="17" y2="5"/><line x1="8" y1="10" x2="17" y2="10"/><line x1="8" y1="15" x2="17" y2="15"/><circle cx="3" cy="5" r=".8" fill="currentColor"/><circle cx="6" cy="10" r=".8" fill="currentColor"/><circle cx="6" cy="15" r=".8" fill="currentColor"/>'),
    sbSelection: s('<rect x="3" y="3" width="14" height="14" rx="1" stroke-dasharray="2.2 1.6"/><rect x="7" y="7" width="6" height="6" rx=".6" fill="currentColor" fill-opacity=".8"/>'),

    // layer row toggles
    eye: s('<path d="M2 10 C 4.5 5.5, 15.5 5.5, 18 10 C 15.5 14.5, 4.5 14.5, 2 10 Z"/><circle cx="10" cy="10" r="2.4"/>'),
    eyeOff: s('<path d="M2 10 C 4.5 5.5, 15.5 5.5, 18 10 C 15.5 14.5, 4.5 14.5, 2 10 Z" opacity=".45"/><line x1="4" y1="16" x2="16" y2="4"/>'),
    printer: s('<path d="M6 7 V3 H14 V7"/><rect x="3" y="7" width="14" height="7" rx="1.2"/><path d="M6 12 H14 V17 H6 Z"/>'),
    printerOff: s('<g opacity=".45"><path d="M6 7 V3 H14 V7"/><rect x="3" y="7" width="14" height="7" rx="1.2"/><path d="M6 12 H14 V17 H6 Z"/></g><line x1="3" y1="17" x2="17" y2="3"/>'),
    lockOpen: s('<rect x="4" y="9" width="12" height="8.5" rx="1.5"/><path d="M7 9 V6 a3 3 0 0 1 6 0"/>'),
    lockClosed: s('<rect x="4" y="9" width="12" height="8.5" rx="1.5" fill="currentColor" fill-opacity=".2"/><path d="M7 9 V6 a3 3 0 0 1 6 0 V9"/>'),
    pencil: s('<path d="M4 16 L5 12 L13.5 3.5 L16.5 6.5 L8 15 Z"/><line x1="11.5" y1="5.5" x2="14.5" y2="8.5"/>'),
    gear: s('<circle cx="10" cy="10" r="2.5"/><path d="M10 2.8 L11.2 4.6 L13.4 4 L13.8 6.2 L16 6.8 L15.4 9 L17.2 10 L15.4 11 L16 13.2 L13.8 13.8 L13.4 16 L11.2 15.4 L10 17.2 L8.8 15.4 L6.6 16 L6.2 13.8 L4 13.2 L4.6 11 L2.8 10 L4.6 9 L4 6.8 L6.2 6.2 L6.6 4 L8.8 4.6 Z"/>'),
    plus: s('<line x1="10" y1="4" x2="10" y2="16"/><line x1="4" y1="10" x2="16" y2="10"/>'),
    search: s('<circle cx="8.5" cy="8.5" r="4.5"/><line x1="12" y1="12" x2="16" y2="16"/>'),
    trash: s('<path d="M4 5.5 H16 M8 5.5 V3.5 H12 V5.5 M5.5 5.5 L6.3 17 H13.7 L14.5 5.5"/>'),

    // alignment
    alLeft: s('<line x1="3" y1="2.5" x2="3" y2="17.5"/><rect x="5" y="4.5" width="10" height="4" fill="currentColor" stroke="none"/><rect x="5" y="11.5" width="6" height="4" fill="currentColor" stroke="none"/>'),
    alHCenter: s('<line x1="10" y1="2.5" x2="10" y2="17.5"/><rect x="4" y="4.5" width="12" height="4" fill="currentColor" stroke="none" opacity=".85"/><rect x="6.5" y="11.5" width="7" height="4" fill="currentColor" stroke="none" opacity=".85"/>'),
    alRight: s('<line x1="17" y1="2.5" x2="17" y2="17.5"/><rect x="5" y="4.5" width="10" height="4" fill="currentColor" stroke="none"/><rect x="9" y="11.5" width="6" height="4" fill="currentColor" stroke="none"/>'),
    alTop: s('<line x1="2.5" y1="3" x2="17.5" y2="3"/><rect x="4.5" y="5" width="4" height="10" fill="currentColor" stroke="none"/><rect x="11.5" y="5" width="4" height="6" fill="currentColor" stroke="none"/>'),
    alVCenter: s('<line x1="2.5" y1="10" x2="17.5" y2="10"/><rect x="4.5" y="4" width="4" height="12" fill="currentColor" stroke="none" opacity=".85"/><rect x="11.5" y="6.5" width="4" height="7" fill="currentColor" stroke="none" opacity=".85"/>'),
    alBottom: s('<line x1="2.5" y1="17" x2="17.5" y2="17"/><rect x="4.5" y="5" width="4" height="10" fill="currentColor" stroke="none"/><rect x="11.5" y="9" width="4" height="6" fill="currentColor" stroke="none"/>'),
    spreadH: s('<line x1="2.5" y1="3" x2="2.5" y2="17"/><line x1="17.5" y1="3" x2="17.5" y2="17"/><rect x="5" y="6" width="3" height="8" fill="currentColor" stroke="none"/><rect x="12" y="6" width="3" height="8" fill="currentColor" stroke="none"/>'),
    spreadV: s('<line x1="3" y1="2.5" x2="17" y2="2.5"/><line x1="3" y1="17.5" x2="17" y2="17.5"/><rect x="6" y="5" width="8" height="3" fill="currentColor" stroke="none"/><rect x="6" y="12" width="8" height="3" fill="currentColor" stroke="none"/>'),

    // text position
    tLeft: s('<path d="M3 5 H17 M3 8.5 H12 M3 12 H17 M3 15.5 H10"/>'),
    tCenter: s('<path d="M3 5 H17 M5.5 8.5 H14.5 M3 12 H17 M6.5 15.5 H13.5"/>'),
    tRight: s('<path d="M3 5 H17 M8 8.5 H17 M3 12 H17 M10 15.5 H17"/>'),
    tJustify: s('<path d="M3 5 H17 M3 8.5 H17 M3 12 H17 M3 15.5 H17"/>'),
    vTop: s('<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M6 6.5 H14 M6 9 H11"/>'),
    vMiddle: s('<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M6 8.8 H14 M6 11.3 H11"/>'),
    vBottom: s('<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M6 11 H14 M6 13.5 H11"/>'),
    flipH: s('<line x1="10" y1="2.5" x2="10" y2="17.5" stroke-dasharray="1.5 1.5"/><path d="M8 5 L3 15 H8 Z"/><path d="M12 5 L17 15 H12 Z" fill="currentColor"/>'),
    flipV: s('<line x1="2.5" y1="10" x2="17.5" y2="10" stroke-dasharray="1.5 1.5"/><path d="M5 8 L15 3 V8 Z"/><path d="M5 12 L15 17 V12 Z" fill="currentColor"/>'),
    swap: s('<path d="M4 7 H15 L12 4 M16 13 H5 L8 16"/>'),
    rankDown: s('<rect x="7" y="2.5" width="6" height="4" rx=".8"/><rect x="3" y="13.5" width="5" height="4" rx=".8"/><rect x="12" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5.5 13.5 V10 H14.5 V13.5"/>'),
    rankRight: s('<g transform="rotate(-90 10 10)"><rect x="7" y="2.5" width="6" height="4" rx=".8"/><rect x="3" y="13.5" width="5" height="4" rx=".8"/><rect x="12" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5.5 13.5 V10 H14.5 V13.5"/></g>'),
    rankUp: s('<g transform="rotate(180 10 10)"><rect x="7" y="2.5" width="6" height="4" rx=".8"/><rect x="3" y="13.5" width="5" height="4" rx=".8"/><rect x="12" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5.5 13.5 V10 H14.5 V13.5"/></g>'),
    rankLeft: s('<g transform="rotate(90 10 10)"><rect x="7" y="2.5" width="6" height="4" rx=".8"/><rect x="3" y="13.5" width="5" height="4" rx=".8"/><rect x="12" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5.5 13.5 V10 H14.5 V13.5"/></g>'),

    // inspector pane glyphs
    pFill: s('<path d="M4 9 L10 3 L16 9 L10 15 Z" fill="currentColor" fill-opacity=".25"/><path d="M15.5 12 C 15.5 12, 17.5 14.5, 17.5 15.7 a2 2 0 0 1 -4 0 C13.5 14.5 15.5 12 15.5 12 Z" fill="currentColor"/>'),
    pStroke: s('<rect x="3.5" y="3.5" width="13" height="13" rx="1.5" stroke-width="2.4"/>'),
    pShadow: s('<rect x="6" y="6" width="11" height="11" rx="1" fill="currentColor" fill-opacity=".35" stroke="none"/><rect x="3" y="3" width="11" height="11" rx="1" fill="var(--tab-fill,#fff)"/>'),
    pShape: s('<path d="M10 2.5 L17.5 10 L10 17.5 L2.5 10 Z"/>'),
    pLine: s('<line x1="3" y1="17" x2="15" y2="5"/><path d="M11 4 L16.5 3.5 L16 9" fill="currentColor"/>'),
    imageOriginal: s('<rect x="2.5" y="3" width="15" height="14" rx="1.5"/><rect x="6" y="6.5" width="8" height="7" rx="1"/><path d="m6.5 12.5 2-2 2 2 1.5-1.5 1.5 1.5"/>'),
    imageStretch: s('<rect x="2.5" y="3" width="15" height="14" rx="1.5"/><path d="M5 8V5.5h2.5M15 12v2.5h-2.5M5 5.5l4 4m6 5-4-4"/>'),
    imageTile: s('<rect x="2.5" y="3" width="15" height="14" rx="1.5"/><path d="M10 3v14M2.5 10h15"/>'),
    pImage: s('<rect x="2.5" y="4" width="15" height="12" rx="1.2"/><circle cx="7" cy="8" r="1.4"/><path d="M3 15 L8 10.5 L11 13 L13.5 11 L17 14"/>'),
    pFont: s('<path d="M3 16 L7.5 4 L12 16 M4.5 12 H10.5"/><path d="M13 16 V10.5 a2.2 2.2 0 0 1 4.3 0 V16 M13 13 H17.3"/>'),
    pTextPos: s('<rect x="2.5" y="2.5" width="15" height="15" rx="1"/><path d="M6 8 H14 M6 11 H14 M6 14 H11"/>'),
    pGeometry: s('<rect x="5" y="5" width="10" height="10"/><path d="M5 2.5 V4 M15 2.5 V4 M2.5 5 H4 M2.5 15 H4"/><path d="M5 3.2 H15" stroke-width="1"/>'),
    pAlign: s('<line x1="3" y1="2.5" x2="3" y2="17.5"/><rect x="5" y="4.5" width="10" height="4" rx=".5"/><rect x="5" y="11.5" width="6" height="4" rx=".5"/>'),
    pConnect: s('<circle cx="4.5" cy="15.5" r="2"/><circle cx="15.5" cy="4.5" r="2"/><path d="M6 14 L14 6"/>'),
    pAction: s('<path d="M11.5 2.5 L4.5 11 H10 L8.5 17.5 L15.5 9 H10 Z"/>'),
    pData: s('<ellipse cx="10" cy="5" rx="6" ry="2.5"/><path d="M4 5 V15 C4 16.4 6.7 17.5 10 17.5 C13.3 17.5 16 16.4 16 15 V5 M4 10 C4 11.4 6.7 12.5 10 12.5 C13.3 12.5 16 11.4 16 10"/>'),
    pNote: s('<path d="M4 3 H16 V13 L12 17 H4 Z"/><path d="M12 17 V13 H16"/><path d="M6.5 7 H13.5 M6.5 10 H11"/>'),
    pCanvasSize: s('<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M7 13 L13 7 M10 7 H13 V10"/>'),
    pGrid: s('<rect x="3" y="3" width="14" height="14"/><path d="M7.7 3 V17 M12.3 3 V17 M3 7.7 H17 M3 12.3 H17" stroke-width="1"/>'),
    pUnits: s('<rect x="2.5" y="7" width="15" height="6" rx="1"/><path d="M5.5 7 V9.5 M8.5 7 V10.5 M11.5 7 V9.5 M14.5 7 V10.5" stroke-width="1"/>'),
    pLayout: s('<rect x="7.5" y="2.5" width="5" height="4" rx=".8"/><rect x="2.5" y="13.5" width="5" height="4" rx=".8"/><rect x="12.5" y="13.5" width="5" height="4" rx=".8"/><path d="M10 6.5 V10 M5 13.5 V10 H15 V13.5"/>'),
    pFormat: s('<path d="M5 2.5 H11.5 L15.5 6.5 V17.5 H5 Z"/><path d="M11.5 2.5 V6.5 H15.5"/>'),
    pMargins: s('<rect x="3" y="3" width="14" height="14" rx="1"/><rect x="6" y="6" width="8" height="8" stroke-dasharray="1.5 1.5"/>'),
    pDocData: s('<circle cx="10" cy="10" r="7.2"/><path d="M10 9 V14"/><circle cx="10" cy="6.3" r=".6" fill="currentColor"/>'),
    pBackground: s('<rect x="2.5" y="2.5" width="15" height="15" rx="1" fill="currentColor" fill-opacity=".18"/><path d="M3 14 L8 9.5 L11 12 L13.5 10 L17 13"/>'),
  };
})();
