// The three figures of the paper. They show what the figures of the study show (e2-maps, e2-chain, e2-order), drawn again for
// print: as wide as one column or two, with letters of 7.5 points there, no title and no note because the caption says it, columns of
// numbers beside the dots, and a shape for every hue, so that nothing is lost on a grey printer.
import { esc, dot, legend, line, linear, range, text, ticks, wide } from '../../study/svg.js'
import { digitsFor } from './numbers.mjs'

// One unit is 0.577 points in print: a column of 252 points and a page of 516 are this wide.
const COLUMN = 437,
  PAGE = 894,
  STYLE = `text{font:13px "Liberation Sans",Arial,Helvetica,sans-serif}.ground{fill:#fff}.ink{fill:#111}.soft{fill:#444}.panel{font-weight:600}
.end{text-anchor:end}.middle{text-anchor:middle}.grid{stroke:#e4e4e4}.axis{stroke:#9a9a9a}.grid,.axis{stroke-width:1}
.mark{stroke:#111;stroke-width:2.2}.ring{stroke:#fff;stroke-width:.6}.faint{opacity:.6}.wall{fill:#333}.clean{fill:#e9ebe7}
.z{fill:#8d8d8d}.a{fill:#257de0}.b{fill:#f47230}.c{fill:#00b894}`

const sheet = (width, height, about, ...parts) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height.toFixed(0)}" width="${width}" height="${height.toFixed(0)}">` +
  `<title>${esc(about)}</title><style>${STYLE}</style><rect class="ground" width="100%" height="100%"/>${parts.flat(Infinity).join('')}</svg>\n`

const one = (v, digits = 1) => (+v.toFixed(digits) ? v.toFixed(digits).replace('-', '−') : (0).toFixed(digits)),
  between = (ends) => ends.map((v) => one(v, digitsFor(v))).join(' to ')

/** The same home twice, with the errors in their own order and shuffled. */
function maps(runs) {
  const NAMES = ['errors in their own order', 'the same errors shuffled'],
    KEYS = [
      ['strip along an edge', 'b'],
      ['between two lanes', 'a'],
      ['never went there', 'c'],
      ['not counted', 'z'],
      ['cleaned', 'clean'],
      ['wall or furniture', 'wall']
    ].map(([label, kind]) => ({ label, kind, bar: true })),
    gap = 18,
    w = (COLUMN - gap) / 2,
    { nx, ny } = runs[0].map,
    scale = Math.min(w / nx, 185 / ny), // a long home must not fill the page
    high = ny * scale,
    keys = legend(0, high + 60, COLUMN, KEYS)
  return sheet(
    COLUMN,
    high + 60 + keys.height,
    'Two plans of one home and the floor that stayed dirty in each',
    runs.map((r, i) => {
      const x = i * (w + gap)
      return [
        text(x, 13, NAMES[i], 'ink panel'),
        text(x, 30, `${(100 * (1 - r.share)).toFixed(1)} % left dirty`, 'soft'),
        `<g transform="translate(${(x + (w - nx * scale) / 2).toFixed(1)} 40) scale(${scale.toFixed(5)})">${r.map.svg}</g>`
      ]
    }),
    keys.svg
  )
}

/** Where the axis ends: a home far out becomes a triangle at the edge, so that it does not squeeze all the others. */
function limits(list) {
  const values = list.flatMap((r) => r.homes.map((h) => h.value)).sort((a, b) => a - b),
    ends = list.flatMap((r) => r.interval),
    far = Math.max(...ends, values[Math.floor(0.99 * (values.length - 1))]) * 1.05,
    near = Math.min(...ends, values[Math.ceil(0.005 * (values.length - 1))]) * 1.05,
    [lo, hi] = range([Math.max(near, values[0]), Math.min(far, values.at(-1))], 0.03)
  return { lo, hi, beyond: values.some((v) => v > hi || v < lo) }
}

/** A row of dots, one per home, with the mean and its interval over them. */
function dots(r, y, X, { lo, hi }, step) {
  let last = -Infinity,
    up = 0
  return [
    [...r.homes]
      .sort((a, b) => a.value - b.value)
      .map(({ value }) => {
        const out = value > hi || value < lo,
          x = X(Math.min(hi, Math.max(lo, value)))
        // Dots on top of each other move apart a little, always in the same way, and leave the line of the interval free.
        up = x - last < 6 ? up + 1 : 0
        last = x
        return dot(x, y + [-1, 1, -1.7, 1.7][up % 4] * step * 0.17, `${r.kind} faint`, {
          shape: out ? 'tip' : r.shape,
          r: 3
        })
      }),
    line(X(Math.max(lo, r.interval[0])), y, X(Math.min(hi, r.interval[1])), y, 'mark'),
    line(X(r.mean), y - step * 0.36, X(r.mean), y + step * 0.36, 'mark')
  ]
}
const triangles = (width, y, { beyond }) =>
  beyond ? text(width, y, 'triangles: homes beyond the axis', 'soft end') : ''

/** All conditions of the main question, with what the errors were like. */
function chain(list) {
  const step = 17,
    left = Math.max(...list.map((r) => wide(r.label))) + 8,
    right = PAGE - 314,
    top = 24,
    high = list.length * step,
    lim = limits(list),
    X = linear([lim.lo, lim.hi], [left, right]),
    COLUMNS = [
      [right + 52, 'mean', (r) => one(r.mean)],
      [right + 146, '95 % interval', (r) => between(r.interval)],
      [right + 200, 'median', (r) => one(r.median)],
      [right + 264, 'error, cm', (r) => one(r.ate)],
      [PAGE - 2, 'per m', (r) => one(r.perMetre)]
    ]
  return sheet(
    PAGE,
    top + high + 40,
    'Floor lost under every condition, one dot per home',
    ticks(lim.lo, lim.hi, 8).map((v) => [
      line(X(v), top, X(v), top + high, v ? 'grid' : 'axis'),
      text(X(v), top + high + 16, one(v).replace('.0', ''), 'soft middle')
    ]),
    text((left + right) / 2, top + high + 34, 'floor lost, points', 'soft middle'),
    triangles(PAGE, top + high + 34, lim),
    COLUMNS.map(([x, name]) => text(x, 13, name, 'soft end')),
    list.map((r, i) => {
      const y = top + (i + 0.5) * step
      return [
        // The own order and the shuffled one of the main question carry the eye.
        text(left - 10, y + 4.5, r.label, `ink end${['own order', 'shuffled'].includes(r.id) ? ' panel' : ''}`),
        dots(r, y, X, lim, step),
        COLUMNS.map(([x, , of], k) => text(x, y + 4.5, of(r), k ? 'soft end' : 'ink end panel'))
      ]
    })
  )
}

/** Shuffled minus own order: three robots, two sorts of homes, other planners. */
function pairs(list) {
  const step = 18,
    left = Math.max(...list.filter((r) => r.label).map((r) => wide(r.label))) + 2,
    right = COLUMN - 92,
    top = 18,
    high = list.length * step,
    lim = limits(list.filter((r) => r.homes)),
    X = linear([lim.lo, lim.hi], [left, right])
  return sheet(
    COLUMN,
    top + high + (lim.beyond ? 56 : 40),
    'Shuffled minus own order, one dot per home',
    ticks(lim.lo, lim.hi, 5).map((v) => [
      line(X(v), top, X(v), top + high, v ? 'grid' : 'axis'),
      text(X(v), top + high + 16, one(v).replace('.0', ''), 'soft middle')
    ]),
    text((left + right) / 2, top + high + 34, 'shuffled minus own order, points', 'soft middle'),
    triangles(COLUMN, top + high + 52, lim),
    text(COLUMN - 52, 12, 'mean', 'soft end'),
    text(COLUMN - 1, 12, 'median', 'soft end'),
    list.map((r, i) => {
      const y = top + (i + 0.5) * step
      if (r.title) return text(0, y + 7, r.title, 'ink panel')
      return [
        text(left - 10, y + 4.5, r.label, 'ink end'),
        dots(r, y, X, lim, step),
        text(COLUMN - 52, y + 4.5, one(r.mean), 'ink end panel'),
        text(COLUMN - 1, y + 4.5, one(r.median), 'soft end')
      ]
    })
  )
}

export const draw = (figures) => ({
  ...(figures.maps.length && { maps: maps(figures.maps) }),
  chain: chain(figures.chain),
  pairs: pairs(figures.pairs)
})
