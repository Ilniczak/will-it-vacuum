// Floors as shapes: rectangles, the outline they make together, and what can be measured on it. Nothing here knows about plans.
// Coordinates are the middle lines of walls, as in the plan format. People read inside sizes, which are INNER smaller.
import { HALF } from '../plan/plan.js'

export const STEP = 0.05 // the grid things snap to
export const THIN = 0.3 // the plan format takes no thinner rectangle
export const EPS = 1e-3

export const mm = (v) => Math.round(v * 1000) / 1000
export const snapped = (v, step = STEP) => mm(Math.round(v / step) * step)
export const near = (a, b) => Math.abs(a - b) < EPS
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
/** How far two stretches overlap; negative is the gap between them. */
export const shared = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0)

/** The floor two rectangles have in common, in square metres. */
export const common = (a, b) =>
  Math.max(0, shared(a[0], a[2], b[0], b[2])) * Math.max(0, shared(a[1], a[3], b[1], b[3]))
export const collide = (a, b) => shared(a[0], a[2], b[0], b[2]) > EPS && shared(a[1], a[3], b[1], b[3]) > EPS
export const covers = (rects, x, y) => rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)
/** Every coordinate where a rectangle begins or ends, sorted, once each. */
export const lines = (rects, axis) =>
  rects
    .flatMap((q) => [q[axis], q[axis + 2]])
    .sort((p, q) => p - q)
    .filter((v, i, all) => !i || !near(v, all[i - 1]))

/**
 * The straight pieces a room's outline is made of: [{ axis, at, from, to, side }]. Axis 0 is a vertical line x = at, axis 1 a
 * horizontal one; `side` is 1 when the floor lies on the smaller side of it, -1 when on the larger.
 */
export function outlineOf(rects) {
  const out = []
  for (const axis of [0, 1]) {
    const across = lines(rects, axis),
      along = lines(rects, 1 - axis),
      floor = (u, v) => (axis ? covers(rects, v, u) : covers(rects, u, v))
    for (const at of across) {
      let run = null
      for (let s = 0; s < along.length; s++) {
        const v = (along[s] + along[s + 1]) / 2,
          before = s < along.length - 1 && floor(at - 0.01, v),
          after = s < along.length - 1 && floor(at + 0.01, v),
          side = before === after ? 0 : before ? 1 : -1
        if (run && run.side !== side) {
          out.push({ ...run, to: along[s] })
          run = null
        }
        if (side && !run) run = { axis, at, from: along[s], side }
      }
    }
  }
  return out
}

/** Corners of an outline: [{ x, y, v, h }] with the vertical and the horizontal piece that meet there. */
export function cornersOf(outline) {
  const out = []
  for (const v of outline)
    if (!v.axis)
      for (const h of outline)
        if (h.axis)
          for (const y of [v.from, v.to])
            for (const x of [h.from, h.to]) if (near(y, h.at) && near(x, v.at)) out.push({ x, y, v, h })
  return out
}

/** Inside length of one piece of outline: walls take half their thickness at a corner, and give it back at a corner that points in. */
export function insideLength(rects, { axis, at, from, to, side }) {
  const u = at - side * 0.01,
    floor = (v) => (axis ? covers(rects, v, u) : covers(rects, u, v)),
    end = (v) => (floor(v) ? HALF : -HALF)
  return to - from + end(from - 0.01) + end(to + 0.01)
}

/** Inside area of a room in square metres. */
export function areaOf(rects) {
  const outline = outlineOf(rects),
    round = outline.reduce((s, e) => s + e.to - e.from, 0)
  return rects.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0) - HALF * round + 4 * HALF * HALF
}

/** The same floor in as few rectangles as we can, none too thin for the plan format; null if there is no such way. */
export function tidy(rects) {
  const flip = ([a, b, c, d]) => [b, a, d, c]
  const slabs = (list) => {
    const xs = lines(list, 0),
      ys = lines(list, 1),
      out = []
    let open = []
    for (let j = 0; j < ys.length - 1; j++) {
      const row = []
      for (let i = 0; i < xs.length - 1; i++) {
        if (!covers(list, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) continue
        const last = row.at(-1)
        if (last && near(last[2], xs[i])) last[2] = xs[i + 1]
        else row.push([xs[i], ys[j], xs[i + 1], ys[j + 1]])
      }
      open = row.map((q) => {
        const above = open.find((p) => near(p[0], q[0]) && near(p[2], q[2]))
        if (!above) return (out.push(q), q)
        above[3] = q[3]
        return above
      })
    }
    return out
  }
  return (
    [slabs(rects), slabs(rects.map(flip)).map(flip), rects]
      .filter((list) => list.every(([a, b, c, d]) => c - a > THIN - EPS && d - b > THIN - EPS))
      .sort((a, b) => a.length - b.length)[0] || null
  )
}

/** What is left of some rectangles when one is cut out of them. */
export const without = (rects, [a, b, c, d]) =>
  rects.flatMap((q) => {
    if (!collide(q, [a, b, c, d])) return [q]
    const [x0, y0, x1, y1] = q,
      top = Math.max(y0, b),
      bottom = Math.min(y1, d)
    return [
      [x0, y0, x1, top],
      [x0, bottom, x1, y1],
      [x0, top, Math.max(x0, a), bottom],
      [Math.min(x1, c), top, x1, bottom]
    ].filter((p) => p[2] - p[0] > EPS && p[3] - p[1] > EPS)
  })

/** The nearest line of another room, if it is within `reach`. */
export function lineNear(rects, axis, v, reach) {
  let best = null
  for (const q of rects)
    for (const l of [q[axis], q[axis + 2]])
      if (Math.abs(l - v) <= reach && (best === null || Math.abs(l - v) < Math.abs(best - v))) best = l
  return best
}
