// How wide is the way in, exactly? The shortest line between two things that stand close together is a gate: whoever crosses it has
// to fit between those two. All gates and all outlines cut the floor into regions, and the best way into a region is as wide as the
// narrowest gate on it. A grid only says which region a spot belongs to; every width comes from the shapes themselves.
// Why no other line can matter: docs/smallest-shift.md.
import { footprint, outline } from './plan/furniture.js'
import { DOCK } from './plan/plan.js'
import { solids } from './plan/solids.js'

/** Nobody drives through a gap exactly as wide as the robot. This much has to be free on either side of it. */
export const MARGIN = 0.02
/** The widest robot these sums can be asked about, in metres across, and the widest gap they look at: no robot we know minds a wider one. */
export const LARGEST = 0.8
export const WIDEST = 0.86
/** A gap may be this much too narrow: that is only rounding. */
export const HAIR = 1e-5
const REST = DOCK[1] / 2 + 0.015, // from the middle of the dock to the back of a docked robot, as in vacuum.js
  OUT = REST + 0.6, // how far it backs out straight before it has to keep its distance
  INTO = 0.001, // a gate reaches this far into the things it hangs on, so that rounding leaves no crack
  BESIDE = [0.4731e-5, 0.3192e-5] // squares: edges in round centimetres must never lie on the very line between two middles

/** One convex thing: its corners, the way `outline` in plan/furniture.js gives them, or one point with a radius. */
export const shape = (who, poly, r = 0) => {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1])
  return { who, poly, r, box: [Math.min(...xs) - r, Math.min(...ys) - r, Math.max(...xs) + r, Math.max(...ys) + r] }
}

/** What footprint() or solids() returns, as shapes that all belong to `who`. */
export const shapesOf = ({ polys, circles }, who) => [
  ...polys.map((p) => shape(who, p)),
  ...circles.map(([x, y, r]) => shape(who, [[x, y]], r))
]
/** One piece of furniture as a robot of this height meets it. */
export const parts = (f, height, who) => shapesOf(footprint(f, height), who)
export const dockOf = ({ at, size = DOCK, heading }) => shape('dock', outline({ at, size, rot: heading + 90 }))

/**
 * Everything in a flat that a robot of this height can bump into, and whose it is: { who, poly, r, box }. `who` is the index of a
 * piece of furniture, 'wall' or 'dock'. A round thing is one point with a radius.
 */
export const bodies = (flat, height, dock = flat.dock) => [
  ...shapesOf(solids({ ...flat, furniture: [] }, height), 'wall'),
  ...(dock ? [dockOf(dock)] : []),
  ...flat.furniture.flatMap((f, i) => parts(f, height, i))
]

/** The same for a flat that is only known as squares: taken squares side by side make one box. */
export function bodiesOf({ nx, ny, x0, y0, cell, solid }) {
  const out = [],
    open = new Map() // boxes that may still grow, by the columns they span
  for (let j = 0; j <= ny; j++) {
    const row = new Set()
    for (let i = 0; j < ny && i < nx; i++) {
      if (!solid[j * nx + i]) continue
      const from = i
      while (i < nx && solid[j * nx + i]) i++
      row.add(from * nx + i)
    }
    for (const [key, from] of open) {
      if (row.has(key)) continue
      const [a, b] = [Math.floor((key - 1) / nx), ((key - 1) % nx) + 1].map((i) => x0 + i * cell),
        [c, d] = [from, j].map((k) => y0 + k * cell)
      out.push(
        shape('wall', [
          [a, c],
          [b, c],
          [b, d],
          [a, d]
        ])
      )
      open.delete(key)
    }
    for (const key of row) if (!open.has(key)) open.set(key, j)
  }
  return out
}

/** From a point to a shape: 0 inside. */
export function off({ poly, r }, x, y) {
  const n = poly.length
  let best = Infinity,
    inside = n > 2
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[i + 1 < n ? i + 1 : 0],
      ex = bx - ax,
      ey = by - ay,
      wx = x - ax,
      wy = y - ay
    if (ex * wy - ey * wx < 0) inside = false
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))),
      dx = wx - ex * t,
      dy = wy - ey * t,
      d = dx * dx + dy * dy
    if (d < best) best = d
  }
  return inside ? 0 : Math.max(0, Math.sqrt(best) - r)
}

/** From a point to the nearest of many shapes. */
function nearestTo(list, x, y) {
  let best = Infinity
  for (const b of list) {
    const [x0, y0, x1, y1] = b.box
    // Its box is a quick lower bound: most things are further away than what we have.
    if (Math.max(x0 - x, x - x1, y0 - y, y - y1) < best) best = Math.min(best, off(b, x, y))
  }
  return best
}

const apart = (p, q, most) => p[0] - q[2] > most || q[0] - p[2] > most || p[1] - q[3] > most || q[1] - p[3] > most

/**
 * The shortest line between two shapes: { width, from, to }, or null when they stand further apart than `most`. Its width is 0 when they
 * touch. Between two faces that run side by side there are many; this is the one in the middle.
 */
export function shortest(a, b, most = WIDEST) {
  if (apart(a.box, b.box, most)) return null
  const ties = []
  let best = (most + a.r + b.r) ** 2
  const look = (p, q, turned) => {
    for (const [x, y] of p)
      for (let i = 0; i < q.length; i++) {
        const [ax, ay] = q[i],
          [bx, by] = q[i + 1 < q.length ? i + 1 : 0],
          ex = bx - ax,
          ey = by - ay,
          t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))),
          u = ax + ex * t,
          v = ay + ey * t,
          d = (u - x) * (u - x) + (v - y) * (v - y)
        if (d > best + 1e-9) continue
        if (d < best - 1e-9) ties.length = 0
        if (d < best) best = d
        ties.push(turned ? [u, v, x, y] : [x, y, u, v])
      }
  }
  look(a.poly, b.poly, false)
  look(b.poly, a.poly, true)
  if (!ties.length) return null
  const long = Math.sqrt(best) || 1
  let first = ties[0],
    last = ties[0]
  const [x, y, u, v] = first,
    along = ([p, q]) => (p - x) * (y - v) + (q - y) * (u - x)
  for (const t of ties) {
    if (along(t) < along(first)) first = t
    if (along(t) > along(last)) last = t
  }
  const mid = first.map((c, k) => (c + last[k]) / 2),
    dx = (mid[2] - mid[0]) / long,
    dy = (mid[3] - mid[1]) / long
  return {
    width: Math.max(0, Math.sqrt(best) - a.r - b.r),
    from: [mid[0] + dx * a.r, mid[1] + dy * a.r],
    to: [mid[2] - dx * b.r, mid[3] - dy * b.r]
  }
}

/** All gates up to `most` metres wide: { width, from, to, a, b }, where a and b are the two shapes. */
export function gates(list, most = WIDEST) {
  const out = []
  for (let i = 0; i < list.length; i++)
    for (let k = i + 1; k < list.length; k++) {
      const g = shortest(list[i], list[k], most)
      if (g) out.push({ ...g, a: list[i], b: list[k] })
    }
  return out
}

/** Cuts in a grid: how wide is the narrowest gate between a square and the next one to the right, and the next one below? */
export class Cuts {
  constructor(grid) {
    const { nx, ny } = grid
    this.grid = grid
    this.right = new Float32Array(nx * ny).fill(Infinity)
    this.down = new Float32Array(nx * ny).fill(Infinity)
    this.rightBy = new Int32Array(nx * ny).fill(-1)
    this.downBy = new Int32Array(nx * ny).fill(-1)
  }

  /** Every step from square to square that crosses the line gets this width, unless it is narrower already. */
  line(ax, ay, bx, by, width, id) {
    const { x0, y0, nx, ny, cell } = this.grid,
      // Counted in squares, so that the middle of square i is at i.
      a = (ax - x0) / cell - 0.5 + BESIDE[0],
      b = (ay - y0) / cell - 0.5 + BESIDE[1],
      c = (bx - x0) / cell - 0.5 + BESIDE[0],
      d = (by - y0) / cell - 0.5 + BESIDE[1]
    const top = Math.min(b, d),
      low = Math.max(b, d),
      left = Math.min(a, c),
      end = Math.max(a, c)
    for (let j = Math.max(0, Math.ceil(top)); j < ny && j < low; j++) {
      const i = Math.floor(a + ((c - a) * (j - b)) / (d - b)),
        k = j * nx + i
      if (i < 0 || i >= nx - 1 || this.right[k] <= width) continue
      this.right[k] = width
      this.rightBy[k] = id
    }
    for (let i = Math.max(0, Math.ceil(left)); i < nx && i < end; i++) {
      const j = Math.floor(b + ((d - b) * (i - a)) / (c - a)),
        k = j * nx + i
      if (j < 0 || j >= ny - 1 || this.down[k] <= width) continue
      this.down[k] = width
      this.downBy[k] = id
    }
  }

  sides({ poly }) {
    if (poly.length > 1) poly.forEach(([x, y], i) => this.line(x, y, ...poly[(i + 1) % poly.length], 0, -1))
  }

  // Lines that end at the same round thing meet in its middle: nobody slips past them there.
  gate({ width, from, to, a, b }, id) {
    const p = a.r ? a.poly[0] : from,
      q = b.r ? b.poly[0] : to,
      long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      ux = ((q[0] - p[0]) / long) * INTO,
      uy = ((q[1] - p[1]) / long) * INTO
    this.line(p[0] - ux, p[1] - uy, q[0] + ux, q[1] + uy, width, id)
  }
}

/** From the middle of every square to the nearest shape, in metres and exactly, up to `most`. `out` may know about other shapes already. */
export function room({ x0, y0, nx, ny, cell }, list, most = WIDEST / 2, out = new Float32Array(nx * ny).fill(most)) {
  for (const b of list) {
    const [ax, ay, bx, by] = b.box,
      from = Math.max(0, Math.floor((ax - most - x0) / cell)),
      to = Math.min(nx - 1, Math.floor((bx + most - x0) / cell))
    for (let j = Math.max(0, Math.floor((ay - most - y0) / cell)); j < ny; j++) {
      const y = y0 + (j + 0.5) * cell
      if (y > by + most) break
      for (let i = from; i <= to; i++) {
        const k = j * nx + i,
          x = x0 + (i + 0.5) * cell,
          dx = Math.max(ax - x, x - bx, 0),
          dy = Math.max(ay - y, y - by, 0)
        if (dx * dx + dy * dy >= out[k] * out[k]) continue
        const d = off(b, x, y)
        if (d < out[k]) out[k] = d
      }
    }
  }
  return out
}

/** Squares nothing stands between get the same number. */
function regions({ nx, ny }, { right, down }) {
  const n = nx * ny,
    of = new Int32Array(n).fill(-1),
    queue = new Int32Array(n)
  let count = 0
  for (let s = 0; s < n; s++) {
    if (of[s] >= 0) continue
    let end = 1
    queue[0] = s
    of[s] = count
    for (let k = 0; k < end; k++) {
      const c = queue[k],
        i = c % nx
      if (i < nx - 1 && of[c + 1] < 0 && right[c] === Infinity) of[(queue[end++] = c + 1)] = count
      if (i > 0 && of[c - 1] < 0 && right[c - 1] === Infinity) of[(queue[end++] = c - 1)] = count
      if (c < n - nx && of[c + nx] < 0 && down[c] === Infinity) of[(queue[end++] = c + nx)] = count
      if (c >= nx && of[c - nx] < 0 && down[c - nx] === Infinity) of[(queue[end++] = c - nx)] = count
    }
    count++
  }
  return { of, count }
}

/** Where the middle of a docked robot is. */
export function berth({ at: [x, y], heading }, radius) {
  const a = (heading * Math.PI) / 180
  return { x: x + Math.cos(a) * (REST + radius), y: y + Math.sin(a) * (REST + radius) }
}

/**
 * How a robot leaves its dock: straight ahead. Up to where it has room all around it may pass closer to things than elsewhere, for a
 * dock in a niche is nothing to complain about. A small robot starts nearer to the dock, but everything it sweeps on its way out a
 * larger one sweeps too: so one number per spot is enough, the widest robot that gets there.
 * @param home  any place in front of the dock, if it is known better than from its heading
 * @returns [{ at: square, out, width, to }]: `out` is the diameter that gets there at all, `width` the gap a robot may need after that,
 *          `to` the spot itself
 */
export function exits({ x0, y0, nx, ny, cell }, list, { at: [x, y], heading }, home = null) {
  const a = home ? Math.atan2(home.y - y, home.x - x) : (heading * Math.PI) / 180,
    ux = Math.cos(a),
    uy = Math.sin(a),
    line = []
  for (let t = REST + cell; t <= OUT; t += cell / 2) {
    const px = x + ux * t,
      py = y + uy * t,
      i = Math.floor((px - x0) / cell),
      j = Math.floor((py - y0) / cell)
    if (i < 0 || j < 0 || i >= nx || j >= ny) break
    line.push({ at: j * nx + i, starts: t - REST, clear: nearestTo(list, px, py), to: [px, py] })
  }
  // A robot starts at line[j] if it is wider than those that start at the spot before.
  return line.map(({ at, clear, to }, k) => {
    let least = clear,
      j = k
    while (j > 0 && (least = Math.min(least, line[j].clear)) <= line[j - 1].starts) j--
    const out = 2 * Math.min(least, line[j].clear, line[j].starts)
    return { at, out, width: Math.min(out + 2 * MARGIN, 2 * clear), to }
  })
}

/**
 * Where the middle of one robot can get to: 1 for every such square. The same squares that ways() and stands() in profile.js give it, but
 * they answer for all robots at once and this only for one, and sooner.
 * @param wide  its diameter
 */
export function ground(grid, list, out, wide) {
  const { nx } = grid,
    n = nx * grid.ny,
    need = wide + 2 * MARGIN,
    clear = room(grid, list, need / 2),
    cuts = new Cuts(grid),
    { right, down } = cuts,
    seen = new Uint8Array(n),
    queue = new Int32Array(n)
  for (const b of list) cuts.sides(b)
  for (const g of gates(list, need)) cuts.gate(g, 0)
  let count = 0
  const go = (c) => {
    if (seen[c]) return
    seen[c] = 1
    queue[count++] = c
  }
  for (const e of out) if (e.width >= need - HAIR) go(e.at)
  for (let k = 0; k < count; k++) {
    const c = queue[k],
      i = c % nx
    if (i < nx - 1 && right[c] >= need - HAIR) go(c + 1)
    if (i > 0 && right[c - 1] >= need - HAIR) go(c - 1)
    if (c < n - nx && down[c] >= need - HAIR) go(c + nx)
    if (c >= nx && down[c - nx] >= need - HAIR) go(c - nx)
  }
  for (let c = 0; c < n; c++) if (2 * clear[c] < need - HAIR) seen[c] = 0
  // On its way out of the dock it may be closer to things than elsewhere.
  for (const e of out) if (e.out >= wide - HAIR) seen[e.at] = 1
  return seen
}

/** The narrowest gate that a robot goes through on a straight line, -1 for none. */
function across(gates, p, q) {
  const side = ([ax, ay], [bx, by], [x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
  let best = -1
  gates.forEach(({ width, from, to }, i) => {
    if (best >= 0 && width >= gates[best].width) return
    if (side(p, q, from) * side(p, q, to) < 0 && side(from, to, p) * side(from, to, q) < 0) best = i
  })
  return best
}

/**
 * The widest way from the dock to every region.
 * @param grid  { x0, y0, nx, ny, cell }
 * @param list  what stands in it, see bodies()
 * @param out   where the ways begin, see exits()
 * @param most  metres: wider gaps are not looked at
 * @param clear what room() says, if that is known
 * @returns {
 *   of      the region of every square
 *   way     how wide the best way into a region is, in metres: Infinity when no gate up to `most` is on it, 0 when there is no way
 *   by      the narrowest gate on that way, an index into `gates`, -1 when there is none
 *   gates, clear (see room), grid, exits
 * }
 */
export function ways(grid, list, out, most = WIDEST, clear = room(grid, list, most / 2)) {
  const cuts = new Cuts(grid),
    all = gates(list, most),
    { nx } = grid
  for (const b of list) cuts.sides(b)
  all.forEach((g, i) => cuts.gate(g, i))
  const { of, count } = regions(grid, cuts),
    links = new Map(),
    link = (a, b, width, gate) => {
      if (a === b || !(width > 0)) return
      const key = Math.min(a, b) * (count + 1) + Math.max(a, b),
        old = links.get(key)
      if (!old) links.set(key, { a, b, width, gate })
      else if (width > old.width) Object.assign(old, { width, gate })
    }
  const { right, down, rightBy, downBy } = cuts
  for (let c = 0; c < of.length; c++) {
    if (right[c] !== Infinity) link(of[c], of[c + 1], right[c], rightBy[c])
    if (down[c] !== Infinity) link(of[c], of[c + nx], down[c], downBy[c])
  }
  for (const e of out) link(count, of[e.at], e.width, out[0].to ? across(all, out[0].to, e.to) : -1)

  // From the widest gates to the narrowest: what has been reached so far spreads through all of that width and wider ones. Of several
  // ways that are equally good the one through the fewest gates counts, and of its narrowest gates the last one.
  const doors = Array.from({ length: count + 1 }, () => []),
    way = new Float64Array(count + 1),
    by = new Int32Array(count + 1).fill(-1),
    steps = [...links.values()].sort((p, q) => q.width - p.width)
  for (const l of steps) {
    doors[l.a].push(l)
    doors[l.b].push(l)
  }
  way[count] = Infinity
  for (let k = 0; k < steps.length;) {
    const { width } = steps[k],
      queue = [],
      enter = (l) => {
        const [from, to] = way[l.a] ? [l.a, l.b] : [l.b, l.a]
        if (!way[from] || way[to]) return
        way[to] = Math.min(way[from], l.width)
        by[to] = l.width <= width ? l.gate : by[from]
        queue.push(to)
      }
    for (; k < steps.length && steps[k].width >= width - 1e-6; k++) enter(steps[k])
    for (const r of queue) for (const l of doors[r]) if (l.width >= width - 1e-6) enter(l)
  }
  return { grid, of, way, by, gates: all, clear, exits: out }
}
