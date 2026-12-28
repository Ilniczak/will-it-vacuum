// Just enough to draw the study's figures: every function gives a piece of SVG as a string. Colours are classes, so that one file reads
// well on paper, on a white page and on a dark one.

const n = (v) => String(Math.round(v * 100) / 100)
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Three hues that can be told apart by everybody in any pairing, on both grounds; everything else is grey or has another shape.
const LIGHT = {
    ground: '#ffffff',
    ink: '#191919',
    soft: '#666666',
    grid: '#e7e7e7',
    axis: '#c2c2c2',
    wall: '#3a3a3a',
    clean: '#eceeea'
  },
  DARK = {
    ground: '#191919',
    ink: '#efefef',
    soft: '#9c9c9c',
    grid: '#303030',
    axis: '#474747',
    wall: '#c9c9c9',
    clean: '#2b2e2c'
  },
  HUES = { a: ['#257de0', '#338ced'], b: ['#f47230', '#e76624'], c: ['#00b894', '#00a888'], z: ['#8d8d8d', '#8a8a8a'] }
const rules = (page, k) =>
  `.ground,.halo{fill:${page.ground}}.ink{fill:${page.ink}}.soft{fill:${page.soft}}.wall{fill:${page.wall}}.clean{fill:${page.clean}}` +
  `.grid{stroke:${page.grid}}.axis{stroke:${page.axis}}.mark,.arrow{stroke:${page.ink}}.guide{stroke:${page.soft}}.ring{stroke:${page.ground}}` +
  Object.entries(HUES)
    .map(([name, hue]) => `.${name}{fill:${hue[k]}}.line.${name}{fill:none;stroke:${hue[k]}}`)
    .join('')
const STYLE =
  `text{font:13px Barlow,system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}.title{font-size:17px;font-weight:600}` +
  `.stamp{font-size:10px}.panel{font-weight:600}.end{text-anchor:end}.middle{text-anchor:middle}line,.line{fill:none;stroke-linecap:round;stroke-linejoin:round}` +
  `.grid,.axis{stroke-width:1;stroke-linecap:butt}.mark{stroke-width:2.5}.thin{stroke-width:1.5}.guide{stroke-width:1.5;stroke-dasharray:6 4;stroke-linecap:butt}` +
  `.line{stroke-width:2}.dashed{stroke-dasharray:7 5;stroke-linecap:butt}.ring{stroke-width:1.5}.arrow{fill:none;stroke-width:4}.faint{opacity:.55}.wash{opacity:.22}` +
  rules(LIGHT, 0) +
  `@media screen and (prefers-color-scheme:dark){${rules(DARK, 1)}}`

/** A whole figure. `about` is read out to people who cannot see it. */
export const page = ({ width, height, title, note = '', about = note }, ...parts) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(width)} ${n(height)}" width="${n(width)}" height="${n(height)}" role="img">` +
  `<title>${esc(title)}</title><desc>${esc(about)}</desc><style>${STYLE}</style><rect class="ground" width="100%" height="100%"/>` +
  text(24, 32, title, 'title ink') +
  wrapped(24, 54, width - 48, note, 'soft') +
  parts.flat(Infinity).join('') +
  '</svg>\n'

/** Writes a line under a finished figure: where it comes from. */
export const stamped = (svg, words) => {
  const [size, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)" width="[\d.]+" height="[\d.]+"/.exec(svg),
    high = +h + 22
  return svg
    .replace(size, `viewBox="0 0 ${w} ${high}" width="${w}" height="${high}"`)
    .replace(/<\/svg>\n$/, `${text(w - 12, high - 9, words, 'soft end stamp')}</svg>\n`)
}

export const text = (x, y, s, kind = 'soft') => `<text x="${n(x)}" y="${n(y)}" class="${kind}">${esc(s)}</text>`
/** Roughly how wide a text will be: letters of this face are about half as wide as they are high. */
export const wide = (s, size = 13) => String(s).length * size * 0.52
export const rows = (width, s) => {
  const out = ['']
  for (const word of s.split(' ')) {
    if (wide(out.at(-1) + word) > width) out.push('')
    out[out.length - 1] += `${word} `
  }
  return s ? out.map((r) => r.trim()) : []
}
export const wrapped = (x, y, width, s, kind) =>
  rows(width, s)
    .map((r, i) => text(x, y + i * 18, r, kind))
    .join('')

export const line = (x1, y1, x2, y2, kind) =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" class="${kind}"/>`
export const path = (points, kind) =>
  `<path d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}" class="line ${kind}"/>`
export const polygon = (points, kind) =>
  `<path d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z" class="${kind}"/>`
export const box = (x, y, w, h, kind, r = 0, name = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" class="${kind}"${r ? ` rx="${r}"` : ''}>${name && `<title>${esc(name)}</title>`}</rect>`
export const group = (x, y, ...parts) =>
  `<g transform="translate(${n(x)} ${n(y)})">${parts.flat(Infinity).join('')}</g>`

const SHAPES = {
  round: (x, y, r) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"`,
  square: (x, y, r) =>
    `<path d="M${n(x - r * 0.88)} ${n(y - r * 0.88)}h${n(r * 1.76)}v${n(r * 1.76)}h${n(-r * 1.76)}z"`,
  tip: (x, y, r) => `<path d="M${n(x)} ${n(y - r * 1.2)}l${n(r * 1.12)} ${n(r * 1.95)}h${n(-r * 2.24)}z"`,
  diamond: (x, y, r) =>
    `<path d="M${n(x)} ${n(y - r * 1.25)}l${n(r * 1.25)} ${n(r * 1.25)}l${n(-r * 1.25)} ${n(r * 1.25)}l${n(-r * 1.25)} ${n(-r * 1.25)}z"`
}
/** One run or one home. `name` shows up when a mouse rests on it. */
export const dot = (x, y, kind, { shape = 'round', r = 4.5, name = '' } = {}) =>
  `${SHAPES[shape](x, y, r)} class="${kind} ring">${name && `<title>${esc(name)}</title>`}</${shape === 'round' ? 'circle' : 'path'}>`

/** Shapes and names side by side, in as many rows as it takes. Returns { svg, height }. */
export function legend(x, y, width, items) {
  let at = 0,
    row = 0
  const svg = items
    .map(({ label, kind, shape, bar }) => {
      const w = 34 + wide(label)
      if (at && at + w > width) {
        at = 0
        row++
      }
      const cx = x + at + 6,
        cy = y + row * 20
      at += w
      const key = bar
        ? box(cx - 6, cy - 6, 12, 12, kind, 2)
        : shape === 'line'
          ? path(
              [
                [cx - 8, cy],
                [cx + 6, cy]
              ],
              kind
            )
          : dot(cx, cy, kind, { shape })
      return key + text(cx + 13, cy + 4.5, label, 'ink')
    })
    .join('')
  return { svg, height: (row + 1) * 20 }
}

// ---------- axes ----------
/** Round numbers from lo to hi, about `many` of them. */
export function ticks(lo, hi, many = 5) {
  const raw = (hi - lo) / many,
    ten = 10 ** Math.floor(Math.log10(raw)),
    step = ten * ([1, 2, 5].find((k) => k * ten >= raw * 0.999) ?? 10),
    out = []
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(+(k * step).toPrecision(12))
  return out
}
export const linear =
  ([a, b], [p, q]) =>
  (v) =>
    p + ((v - a) / (b - a)) * (q - p)
/** The range of some numbers with a little air, starting at 0 if they are all on one side of it. */
export function range(values, air = 0.06) {
  const lo = Math.min(0, ...values),
    hi = Math.max(0, ...values),
    d = (hi - lo || 1) * air
  return [lo < 0 ? lo - d : 0, hi > 0 ? hi + d : 0]
}

/**
 * The frame of a plot: grid, axes, numbers and what they stand for.
 * @returns { x, y, svg }: from a value to a place on the page, for both ways
 */
export function plot({ left, top, width, height, x, y, xLabel, yLabel, title, xTicks, yTicks, showX = String }) {
  const X = linear(x, [left, left + width]),
    Y = linear(y, [top + height, top]),
    xs = xTicks ?? ticks(...x, Math.max(3, Math.round(width / 80))),
    ys = yTicks ?? ticks(...y, Math.max(3, Math.round(height / 55)))
  const svg =
    (title ? text(left, top - 14, title, 'ink panel') : '') +
    ys.map((v) => line(left, Y(v), left + width, Y(v), v === 0 ? 'axis' : 'grid')).join('') +
    ys.map((v) => text(left - 8, Y(v) + 4.5, v, 'soft end')).join('') +
    xs.map((v) => line(X(v), top + height, X(v), top + height + 4, 'axis')).join('') +
    xs.map((v) => text(X(v), top + height + 19, showX(v), 'soft middle')).join('') +
    line(left, top + height, left + width, top + height, 'axis') +
    (xLabel ? text(left + width / 2, top + height + 40, xLabel, 'soft middle') : '') +
    (yLabel
      ? `<text transform="translate(${n(left - 44)} ${n(top + height / 2)}) rotate(-90)" class="soft middle">${esc(yLabel)}</text>`
      : '')
  return { x: X, y: Y, svg }
}

// ---------- maps ----------
/**
 * The outline of all squares for which `is(c)` holds, as one path with holes. Walks along the edges with the squares on its right.
 * @param grid   { nx, ny }
 * @param scale  pixels per square
 * @param loose  how far, in squares, a corner may lie beside the line that leaves it out
 */
export function shape({ nx, ny }, is, scale, kind, loose = 0.75) {
  const on = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && is(j * nx + i),
    W = nx + 1,
    // For every corner of the grid: the edges that start there, as bits: right, down, left, up.
    next = new Uint8Array(W * (ny + 1)),
    step = [1, W, -1, -W],
    loops = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!is(j * nx + i)) continue
      const c = j * W + i
      if (!on(i, j - 1)) next[c] |= 1
      if (!on(i + 1, j)) next[c + 1] |= 2
      if (!on(i, j + 1)) next[c + W + 1] |= 4
      if (!on(i - 1, j)) next[c + W] |= 8
    }
  for (let start = 0; start < next.length; start++)
    while (next[start]) {
      const loop = []
      let c = start,
        way = -1
      do {
        const bits = next[c]
        // Where two squares touch at a corner only, turn right: that keeps them apart.
        const to =
          way < 0
            ? [0, 1, 2, 3].find((k) => bits & (1 << k))
            : [1, 0, 3].map((k) => (way + k) % 4).find((k) => bits & (1 << k))
        if (to !== way) loop.push([c % W, Math.floor(c / W)])
        next[c] &= ~(1 << to)
        way = to
        c += step[to]
      } while (c !== start)
      loops.push(loop)
    }
  const d = loops
    .map((loop) => simpler(loop, loose))
    .filter((loop) => loop.length > 2)
    .map((loop) => `M${loop.map(([i, j]) => `${n(i * scale)} ${n(j * scale)}`).join('L')}z`)
    .join('')
  return d && `<path d="${d}" class="${kind}" fill-rule="evenodd"/>`
}
// Leaves out corners that hardly matter (Douglas and Peucker), so that a slanted wall is a line and not a staircase.
function simpler(loop, loose) {
  if (loop.length < 5) return loop
  const far = loop.reduce((best, p, i) => (dist(p, loop[0]) > dist(loop[best], loop[0]) ? i : best), 0),
    half = (a) => {
      let worst = 0,
        at = 0
      const [p, q] = [a[0], a.at(-1)],
        l = dist(p, q) || 1
      for (let i = 1; i < a.length - 1; i++) {
        const d = Math.abs((q[0] - p[0]) * (a[i][1] - p[1]) - (q[1] - p[1]) * (a[i][0] - p[0])) / l
        if (d > worst) {
          worst = d
          at = i
        }
      }
      return worst <= loose ? [p] : [...half(a.slice(0, at + 1)), ...half(a.slice(at))]
    }
  return [...half(loop.slice(0, far + 1)), ...half([...loop.slice(far), loop[0]])]
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
