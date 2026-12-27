/* Pattern fills (fill.type "pattern", docs/FORMATO_OGCLONE.md §5.4): lines, bricks, slabs… repeated inside a shape.
 *   fill.color    the background          fill.pattern  the motif, one of NAMES
 *   fill.color2   the lines               fill.size     the module in points (the side of a square, the height of a brick)
 *   fill.turn     degrees, clockwise      fill.line     the thickness of the lines in points
 * A motif is a tile of w × h modules with polylines (strokes) and polygons (solids) in modules; what crosses the edge
 * of a tile goes on in the next one. def() gives the SVG <pattern>, cover() the same drawing as paths over a box
 * (vector PDF and EPS, previews). Without a point of origin the motif starts at the corner of the shape. */
(function () {
  'use strict';
  const DEFAULTS = { pattern: 'lines', size: 12, line: 1, turn: 0 };
  // The outlines of a tiling: only top and left sides, since the others are the top and left of the neighbours
  const boxes = (list) => list.flatMap(([x, y, w, h]) => [[[x, y], [x + w, y]], [[x, y], [x, y + h]]]);
  const S3 = Math.sqrt(3), A = 1 / S3;
  const wave = (x0, y) => Array.from({ length: 17 }, (_, i) => [x0 + i / 8, y + .22 * Math.sin(i / 8 * Math.PI)]);
  const MOTIFS = {
    lines: { w: 1, h: 1, base: -45, strokes: [[[0, 0], [1, 0]]] },
    cross: { w: 1, h: 1, base: 45, strokes: boxes([[0, 0, 1, 1]]) },
    grid: { w: 1, h: 1, strokes: boxes([[0, 0, 1, 1]]) },
    dots: { w: 1, h: 1, thick: 2, strokes: [[[.5, .5], [.501, .5]]] },
    checker: { w: 2, h: 2, solids: [[[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 1], [2, 1], [2, 2], [1, 2]]] },
    bricks: { w: 2, h: 2, strokes: boxes([[0, 0, 2, 1], [1, 1, 2, 1]]) },
    slabs: { w: 4, h: 4, strokes: boxes([[0, 0, 2, 2], [2, 0, 2, 1], [2, 1, 1, 1], [3, 1, 1, 2], [0, 2, 1, 2], [1, 2, 2, 1], [1, 3, 2, 1], [3, 3, 1, 1]]) },
    planks: { w: 6, h: 4, strokes: boxes([[0, 0, 6, 1], [3.5, 1, 6, 1], [1.5, 2, 6, 1], [5, 3, 6, 1]]) },
    herringbone: { w: 4, h: 4, strokes: boxes([0, 1, 2, 3].flatMap(k => [[k, k, 2, 1], [3 + k, k, 1, 2]])) },
    hexagons: { w: 1, h: S3, strokes: [[[0, A / 2], [.5, 0], [1, A / 2]], [[0, A / 2], [0, 1.5 * A], [.5, 2 * A], [1, 1.5 * A]], [[.5, 2 * A], [.5, 3 * A]]] },
    waves: { w: 2, h: 2, strokes: [wave(0, .5), wave(1, 1.5)] },
  };
  const NAMES = Object.keys(MOTIFS);
  const number = (v, def, min, max) => { const n = v === undefined || v === null || v === '' ? NaN : +v; return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };
  // The complete description of a pattern fill: what is missing or wrong takes the default
  const of = (f = {}) => ({
    pattern: MOTIFS[f.pattern] ? f.pattern : DEFAULTS.pattern, size: number(f.size, DEFAULTS.size, 2, 1000),
    line: number(f.line, DEFAULTS.line, 0, 100), turn: number(f.turn, DEFAULTS.turn, -36000, 36000),
  });
  const n = (v) => +v.toFixed(3);
  const path = (list, close) => list.map(p => 'M' + p.map(q => `${n(q[0])} ${n(q[1])}`).join(' L') + (close ? 'Z' : '')).join('');
  // The copies of the polylines at the tiles i0…i1 × j0…j1 that touch the box [x0, y0, x1, y1] (in modules)
  function copies(m, list, [i0, i1, j0, j1], [x0, y0, x1, y1]) {
    const out = [];
    for (const p of list || []) {
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = i * m.w, y = j * m.h;
        if (b + x >= x0 && a + x <= x1 && d + y >= y0 && c + y <= y1) out.push(p.map(q => [q[0] + x, q[1] + y]));
      }
    }
    return out;
  }
  const inks = (p, m, strokes, solids, color) => (solids.length ? `<path d="${path(solids, true)}" fill="${color}"/>` : '') +
    (strokes.length && p.line > 0 ? `<path d="${path(strokes)}" fill="none" stroke="${color}" stroke-width="${n(p.line * (m.thick || 1))}" stroke-linecap="round" stroke-linejoin="round"/>` : '');
  const scaled = (list, k) => list.map(p => p.map(q => [q[0] * k, q[1] * k]));

  // The <pattern> of a fill; at: where the motif starts, in the coordinates of what is filled
  function def(id, f, at = { x: 0, y: 0 }) {
    const p = of(f), m = MOTIFS[p.pattern], r = p.line * (m.thick || 1) / 2 / p.size, turn = p.turn + (m.base || 0);
    const near = (list) => scaled(copies(m, list, [-2, 1, -2, 1], [-r, -r, m.w + r, m.h + r]), p.size);
    const w = n(m.w * p.size), h = n(m.h * p.size);
    return `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="translate(${n(at.x)} ${n(at.y)})${turn ? ` rotate(${n(turn)})` : ''}" ` +
      `data-motif="${[p.pattern, p.size, p.line, p.turn, n(at.x), n(at.y)].join(' ')}"><rect width="${w}" height="${h}" fill="${f.color}"/>${inks(p, m, near(m.strokes), near(m.solids), f.color2)}</pattern>`;
  }
  // The lines of a fill as SVG paths that cover the box { x, y, w, h }; null when they would be too many
  function cover(f, box, at = { x: 0, y: 0 }, most = 20000) {
    const p = of(f), m = MOTIFS[p.pattern], a = (p.turn + (m.base || 0)) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), r = p.line * (m.thick || 1) / 2 / p.size;
    const corners = [[0, 0], [box.w, 0], [box.w, box.h], [0, box.h]].map(([x, y]) => { const X = box.x + x - at.x, Y = box.y + y - at.y; return [(X * cos + Y * sin) / p.size, (Y * cos - X * sin) / p.size]; });
    const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]), area = [Math.min(...xs) - r, Math.min(...ys) - r, Math.max(...xs) + r, Math.max(...ys) + r];
    const range = [Math.floor(area[0] / m.w) - 2, Math.ceil(area[2] / m.w) + 1, Math.floor(area[1] / m.h) - 2, Math.ceil(area[3] / m.h) + 1];
    if ((range[1] - range[0]) * (range[3] - range[2]) * ((m.strokes || m.solids).length) > most) return null;
    const place = (list) => scaled(copies(m, list, range, area), p.size).map(l => l.map(([x, y]) => [x * cos - y * sin + at.x, x * sin + y * cos + at.y]));
    return inks(p, m, place(m.strokes), place(m.solids), f.color2);
  }
  // A small sample for menus, in the colour of the text
  function sample(name, w = 35, h = 14) {
    const size = { slabs: 5, planks: 4, herringbone: 5, checker: 5, hexagons: 8 }[name] || 7;
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="overflow:hidden">${cover({ pattern: name, size, line: .8, color2: 'currentColor' }, { x: 0, y: 0, w, h })}</svg>`;
  }
  window.Patterns = { NAMES, DEFAULTS, of, def, cover, sample };
})();
