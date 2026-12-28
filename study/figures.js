// The figures of the study. Each takes the numbers the steps have written down and gives an SVG; none of them calculates anything new
// about the robots. The same numbers stand in the tables, so nobody has to read a value off a picture.
import { CAUSE } from '../src/score.js'
import { quantile } from './stats.js'
import {
  box,
  dot,
  legend,
  line,
  linear,
  page,
  path,
  plot,
  polygon,
  range,
  rows,
  shape,
  text,
  ticks,
  wide
} from './svg.js'

const percent = (v) => v * 100,
  closed = (interval) => (interval.every(Number.isFinite) ? interval : []) // too few homes give an interval without end

// ---------- maps ----------
/** What became of the floor, as shapes in squares of 1 cm. Small enough to be kept beside the numbers. */
export function mapOf({ mask, nx, ny }, solid) {
  const grid = { nx, ny },
    part = (kind, is, loose) => shape(grid, is, 1, kind, loose),
    of = (why) => (c) => mask[c] === why
  return {
    nx,
    ny,
    svg:
      part('clean', (c) => mask[c] > 0) +
      part('miss z', of(CAUSE.out)) +
      part('miss c', of(CAUSE.never)) +
      part('miss b', of(CAUSE.edge)) +
      part('miss a', of(CAUSE.lanes)) +
      part('wall', solid, 1.2)
  }
}
/** A flat for a piece of advice: where the robot gets to, what it does not reach, and the thing to move with the way it should go. */
export function movedMap({ world, reached, pocket, piece, arrow }) {
  const { nx, ny, cell, x0, y0 } = world,
    at = ([x, y]) => [(x - x0) / cell, (y - y0) / cell],
    middle = [0, 1].map((d) => piece.reduce((s, p) => s + p[d], 0) / piece.length),
    [ax, ay] = at(middle),
    grid = { nx, ny },
    svg =
      shape(grid, (c) => world.room[c] >= 0 && !world.solid[c], 1, 'miss z', 0.75) +
      shape(grid, reached, 1, 'clean', 0.75) +
      shape(grid, (c) => pocket[c] === 1, 1, 'miss b', 0.75) +
      shape(grid, (c) => world.solid[c] === 1, 1, 'wall', 0.75) +
      polygon(piece.map(at), 'a')
  if (!arrow) return { nx, ny, svg }
  // The arrow is longer than the move: a few centimetres could not be seen.
  const l = Math.hypot(...arrow),
    [ux, uy] = arrow.map((v) => v / l),
    [bx, by] = [ax + 30 * ux, ay + 30 * uy],
    head = polygon(
      [
        [bx + 9 * ux, by + 9 * uy],
        [bx - 6 * uy, by + 6 * ux],
        [bx + 6 * uy, by - 6 * ux]
      ],
      'ink'
    )
  return {
    nx,
    ny,
    svg: `${svg}<path d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}" class="arrow"/>${head}`
  }
}

const REASONS = [
  { label: 'strip along an edge', kind: 'b', bar: true },
  { label: 'gap between two lanes', kind: 'a', bar: true },
  { label: 'never went there', kind: 'c', bar: true },
  { label: 'counts as out of reach', kind: 'z', bar: true },
  { label: 'cleaned', kind: 'clean', bar: true }
]

/** The same home several times: [{ title, note, map }], two to a row. */
export function maps(list, { title, note, keys = REASONS }) {
  const width = 960,
    gap = 32,
    w = (width - 48 - gap) / 2,
    scale = w / list[0].map.nx,
    h = list[0].map.ny * scale,
    top = 54 + rows(width - 48, note).length * 18,
    key = legend(24, top + 8, width - 48, keys),
    from = top + key.height + 34
  return page(
    { width, height: from + Math.ceil(list.length / 2) * (h + 66), title, note },
    key.svg,
    list.map(({ title, note, map }, i) => {
      const x = 24 + (i % 2) * (w + gap),
        y = from + Math.floor(i / 2) * (h + 66)
      return [
        text(x, y, title, 'ink panel'),
        text(x, y + 18, note, 'soft'),
        `<g transform="translate(${x} ${Math.round(y + 28)}) scale(${scale.toFixed(5)})">${map.svg}</g>`
      ]
    })
  )
}

// ---------- closed loop ----------
/** Dots in one or two frames side by side: [{ title, xLabel, yLabel, dots: [{ x, y, kind, shape, name }] }]. All share one scale upwards. */
export function scatter(panels, { title, note, keys = [] }) {
  const width = panels.length > 1 ? 960 : 640,
    wide = panels.length > 1 ? 380 : width - 100,
    high = 340,
    top = 54 + rows(width - 48, note).length * 18,
    key = keys.length ? legend(24, top + 8, width - 48, keys) : { svg: '', height: 0 },
    from = top + key.height + 46,
    y = range(panels.flatMap((p) => p.dots.map((d) => d.y)))
  return page(
    { width, height: from + high + 64, title, note },
    key.svg,
    panels.map((panel, i) => {
      const p = plot({
        left: 76 + i * 480,
        top: from,
        width: wide,
        height: high,
        x: range(panel.dots.map((d) => d.x)),
        y,
        ...panel
      })
      return [p.svg, panel.dots.map((d) => dot(p.x(d.x), p.y(d.y), d.kind, d))]
    })
  )
}

// Says what a triangle means, if there is one.
const withFar = (note, values, most) =>
  values.some((v) => v.value > most) ? `${note} Triangles: more than ${most}.` : note

/**
 * One row per condition, one dot per home, the mean with its interval, and mean and median as numbers:
 * [{ label, kind, values: [{ home, value }], mean, median, interval }].
 * @param keys  what the colours stand for, if there is more than one
 * @param most  values beyond this stand at the edge as a triangle, so that one home in a hundred does not squeeze all the others
 */
export function perHome(list, { title, note: said, xLabel, keys = [], most = Infinity }) {
  const note = withFar(
      said,
      list.flatMap((r) => r.values),
      most
    ),
    width = 860,
    left = 24 + Math.max(...list.map((r) => wide(r.label))) + 22,
    above = 54 + rows(width - 48, note).length * 18,
    key = keys.length ? legend(24, above + 8, width - 48, keys) : { svg: '', height: 0 },
    top = above + key.height + 34,
    right = width - 146,
    step = 46,
    high = list.length * step,
    lim = range(
      list.flatMap((r) => [...r.values.map((v) => v.value), ...closed(r.interval)]).map((v) => Math.min(v, most))
    ),
    X = linear(lim, [left, right])
  return page(
    { width, height: top + high + 58, title, note },
    key.svg,
    ticks(...lim, 7).map((v) => [
      line(X(v), top, X(v), top + high, v === 0 ? 'axis' : 'grid'),
      text(X(v), top + high + 20, v, 'soft middle')
    ]),
    text((left + right) / 2, top + high + 42, xLabel, 'soft middle'),
    text(width - 78, top - 12, 'mean', 'soft end'),
    text(width - 24, top - 12, 'median', 'soft end'),
    list.map((r, i) => {
      const y = top + (i + 0.5) * step,
        // Dots on top of each other move apart a little, always in the same way.
        spots = [...r.values].sort((a, b) => a.value - b.value)
      let last = -Infinity,
        up = 0,
        beyond = 0
      return [
        text(left - 14, y + 4.5, r.label, 'ink end'),
        spots.map((v) => {
          const far = v.value > most,
            x = far ? X(most) - 11 * beyond++ : X(v.value)
          up = x - last < 9 ? (up + 1) % 3 : 0
          last = up ? last : x
          // Beside the line of the interval, or that would hide it.
          return dot(x, y + (far ? -9 : [0, -8, 8][up]), `${r.kind} faint`, {
            name: `${v.home}: ${v.value.toFixed(1)}`,
            shape: far ? 'tip' : 'round'
          })
        }),
        closed(r.interval).length
          ? line(X(Math.min(most, r.interval[0])), y, X(Math.min(most, r.interval[1])), y, 'mark')
          : '',
        line(X(Math.min(most, r.mean)), y - 9, X(Math.min(most, r.mean)), y + 9, 'mark'),
        text(width - 78, y + 4.5, r.mean.toFixed(1), 'ink end panel'),
        text(width - 24, y + 4.5, r.median.toFixed(1), 'ink end')
      ]
    })
  )
}

/**
 * Two or three things under each other in every row, a dot for every home and a line at the mean:
 * [{ label, marks: [{ kind, values, mean }] }], the marks in the order of the keys. `most` as above.
 */
export function versus(list, keys, { title, note: said, xLabel, most = Infinity }) {
  const note = withFar(
      said,
      list.flatMap((r) => r.marks.flatMap((m) => m.values)),
      most
    ),
    width = 860,
    left = 24 + Math.max(...list.map((r) => wide(r.label))) + 22,
    right = width - 84,
    top = 54 + rows(width - 48, note).length * 18,
    key = legend(24, top + 8, width - 48, keys),
    from = top + key.height + 34,
    step = 16 + 16 * keys.length,
    high = list.length * step,
    lim = range(list.flatMap((r) => r.marks.flatMap((m) => m.values.map((v) => Math.min(v.value, most))))),
    X = linear(lim, [left, right])
  return page(
    { width, height: from + high + 58, title, note },
    key.svg,
    ticks(...lim, 7).map((v) => [
      line(X(v), from, X(v), from + high, v === 0 ? 'axis' : 'grid'),
      text(X(v), from + high + 20, v, 'soft middle')
    ]),
    text((left + right) / 2, from + high + 42, xLabel, 'soft middle'),
    text(width - 24, from - 12, 'mean', 'soft end'),
    list.map((r, i) => [
      text(left - 14, from + (i + 0.5) * step + 4.5, r.label, 'ink end'),
      r.marks.map((m, k) => {
        if (!m.values.length) return []
        const y = from + (i + 0.5) * step + (k - (keys.length - 1) / 2) * 16,
          x = X(Math.min(m.mean, most))
        return [
          m.values.map((v) =>
            dot(X(Math.min(v.value, most)), y, `${m.kind} faint`, {
              name: `${v.home}, ${keys[k].label}: ${v.value.toFixed(1)}`,
              shape: v.value > most ? 'tip' : 'round'
            })
          ),
          line(x, y - 7, x, y + 7, 'mark'),
          text(width - 24, y + 4.5, m.mean.toFixed(1), 'ink end')
        ]
      })
    ])
  )
}

/**
 * Boxes from quarter to quarter with the median, and a dot for every run. One frame under the other, each with a scale of its own up to 100:
 * [{ title, groups: [{ label, sets: [[{ name, value }], ...] }] }], the sets in the order of the keys.
 */
export function boxes(frames, keys, { title, note, xLabel, yLabel }) {
  const width = 860,
    left = 76,
    long = width - left - 24,
    high = 230,
    top = 54 + rows(width - 48, note).length * 18,
    key = legend(24, top + 8, width - 48, keys),
    from = top + key.height + 46,
    next = high + 84
  return page(
    { width, height: from + frames.length * next, title, note },
    key.svg,
    frames.map((frame, i) => {
      const least = Math.min(...frame.groups.flatMap((g) => g.sets.flat().map((v) => v.value))),
        p = plot({
          left,
          top: from + i * next,
          width: long,
          height: high,
          x: [0, frame.groups.length],
          y: [Math.max(0, Math.floor(least / 10) * 10), 100],
          xTicks: frame.groups.map((_, k) => k + 0.5),
          showX: (v) => frame.groups[v - 0.5].label,
          xLabel,
          yLabel,
          title: frame.title
        }),
        slot = long / frame.groups.length / (keys.length + 1)
      return [
        p.svg,
        frame.groups.map((g, k) =>
          g.sets.map((set, q) => {
            const x = p.x(k + 0.5) + (q - (keys.length - 1) / 2) * slot,
              sorted = set.map((v) => v.value).sort((a, b) => a - b),
              [lo, middle, hi] = [0.25, 0.5, 0.75].map((share) => p.y(quantile(sorted, share)))
            return [
              box(x - 8, hi, 16, Math.max(1, lo - hi), `${keys[q].kind} wash`, 2),
              // A little to the left and to the right, always in the same way, so that equal runs do not hide each other.
              set.map((v, n) =>
                dot(x + (((n * 7) % 5) - 2) * 2.4, p.y(v.value), `${keys[q].kind} faint`, { r: 3, ...v })
              ),
              line(x - 10, middle, x + 10, middle, 'mark')
            ]
          })
        )
      ]
    })
  )
}

/** What the missed floor consists of: [{ label, parts: { edge, lanes, never } }], in shares of the reachable floor. */
export function causeBars(list, { title, note }) {
  const width = 860,
    left = 24 + Math.max(...list.map((r) => wide(r.label))) + 22,
    top = 54 + rows(width - 48, note).length * 18,
    key = legend(24, top + 8, width - 48, REASONS.slice(0, 3)),
    from = top + key.height + 22,
    step = 36,
    high = list.length * step,
    total = (r) => r.parts.edge + r.parts.lanes + r.parts.never,
    most = range(list.map((r) => percent(total(r)))),
    X = linear(most, [left, width - 84])
  return page(
    { width, height: from + high + 58, title, note },
    key.svg,
    ticks(...most, 7).map((v) => [
      line(X(v), from, X(v), from + high, v === 0 ? 'axis' : 'grid'),
      text(X(v), from + high + 20, v, 'soft middle')
    ]),
    text((left + width - 84) / 2, from + high + 42, 'share of the floor within reach, %', 'soft middle'),
    list.map((r, i) => {
      const y = from + (i + 0.5) * step
      let x = X(0)
      return [
        text(left - 14, y + 4.5, r.label, 'ink end'),
        [
          ['edge', 'b'],
          ['lanes', 'a'],
          ['never', 'c']
        ].map(([why, kind]) => {
          const w = X(percent(r.parts[why])) - X(0),
            part =
              w > 2.5
                ? box(x, y - 9, w - 2, 18, kind, 0, `${r.label}, ${why}: ${percent(r.parts[why]).toFixed(1)} %`)
                : ''
          x += w
          return part
        }),
        text(x + 8, y + 4.5, percent(total(r)).toFixed(1), 'ink panel')
      ]
    })
  )
}

// ---------- against arithmetic, against others ----------
/** Dots that should lie on the diagonal. panels: [{ title, xLabel, yLabel, dots: [{ x, y, kind, shape, name }], from, to }], one or two of them. */
export function diagonal(panels, { title, note, keys = [] }) {
  const width = panels.length > 1 ? 960 : 560,
    size = 380,
    top = 54 + rows(width - 48, note).length * 18,
    key = keys.length ? legend(24, top + 8, width - 48, keys) : { svg: '', height: 0 },
    from = top + key.height + 46
  return page(
    { width, height: from + size + 64, title, note },
    key.svg,
    panels.map((panel, i) => {
      const both = range(panel.dots.flatMap((d) => [d.x, d.y])),
        lo = panel.from ?? both[0],
        hi = panel.to ?? both[1],
        xTicks = ticks(lo, hi, 5),
        p = plot({
          left: 80 + i * 480,
          top: from,
          width: size,
          height: size,
          x: [lo, hi],
          y: [lo, hi],
          xTicks,
          yTicks: xTicks,
          ...panel
        })
      return [
        p.svg,
        line(p.x(lo), p.y(lo), p.x(hi), p.y(hi), 'guide'),
        panel.dots.map((d) => dot(p.x(d.x), p.y(d.y), d.kind, d))
      ]
    })
  )
}

/** How much of the error is still there after a while: [{ label, kind, lags, values, faint }], lags in seconds on a scale of tens. */
export function memoryCurves(curves, { title, note }) {
  const width = 860,
    top = 54 + rows(width - 48, note).length * 18 + 34,
    left = 76,
    right = width - 206,
    high = 340,
    lags = curves[0].lags,
    log = (v) => Math.log10(v),
    lo = Math.min(0, ...curves.flatMap((c) => c.values.filter((v) => v !== null))),
    p = plot({
      left,
      top,
      width: right - left,
      height: high,
      x: [log(lags[0]), log(lags.at(-1))],
      y: [Math.min(-0.1, Math.floor(lo * 5) / 5), 1],
      yTicks: ticks(Math.floor(lo * 5) / 5, 1, 5),
      xTicks: lags.map(log),
      showX: (v) => String(+(lags.find((l) => log(l) === v) ?? v).toFixed(2)),
      xLabel: 'seconds later',
      yLabel: 'share of the error still there'
    }),
    ends = curves
      .filter((c) => c.label)
      .map((c) => {
        const k = c.values.findLastIndex((v) => v !== null)
        return { ...c, x: p.x(log(lags[k])), y: p.y(c.values[k]), at: p.y(c.values[k]) }
      })
      .sort((a, b) => a.at - b.at)
  // Names that would touch move down, with a thin line back to where they belong.
  for (let i = 1; i < ends.length; i++) ends[i].at = Math.max(ends[i].at, ends[i - 1].at + 18)
  return page(
    { width, height: top + high + 64, title, note },
    p.svg,
    curves.map((c) =>
      path(
        c.values.flatMap((v, k) => (v === null ? [] : [[p.x(log(lags[k])), p.y(v)]])),
        `${c.kind}${c.label ? '' : ' faint thin'}`
      )
    ),
    ends.map((c) => [
      dot(c.x, c.y, c.kind),
      Math.abs(c.at - c.y) > 2 || c.x < right - 2 ? line(c.x + 6, c.y, right + 10, c.at, 'axis') : '',
      text(right + 14, c.at + 4.5, c.label, 'ink')
    ])
  )
}
