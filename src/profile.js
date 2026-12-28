// What size of robot fits this flat? For every square of floor the widest robot that gets its brush there, for every height that
// makes a difference. One look at the flat answers for all sizes at once, so a wider robot can never seem to reach more.
import { HAIR, LARGEST, MARGIN, bodies, exits, ways } from './clearance.js'
import { nearest } from './grid.js'
import { compile } from './plan/compile.js'

export const SIZES = { least: 0.2, most: 0.6 } // metres across: what the pages offer, for no shop has a smaller or a larger one
const LIMITS = [0.04, 0.3], // heights of robots
  INSET = 0.02, // the brush ends this far inside the body, and never less than NEAR from the middle, as in spec.js
  NEAR = 0.08,
  EDGE = 0.005, // around a thing the floor counts as taken, as in compile()
  WORTH = 0.25 // square metres; less floor than that is not worth a word

/** Does a robot this wide (or one that needs a gap this wide) get by? A gap of exactly the right width is wide enough. */
export const passes = (width, needed) => width >= needed - HAIR

/** The widest robot whose middle can be in each square: it has to fit there, and through every gate on the way. */
export function stands({ of, way, clear }) {
  const out = new Float32Array(of.length)
  for (let c = 0; c < out.length; c++) out[c] = Math.min(2 * clear[c], way[of[c]]) - 2 * MARGIN
  return out
}

/**
 * The widest robot that cleans each square. A robot that stands somewhere cleans a disc a little smaller than itself; a narrower one
 * cleans every spot of that disc too, by moving up to it.
 * @param best  the widest robot whose middle can be in each square
 * @param from  filled with the square where that robot stands, if given
 */
export function cleans({ nx, ny, cell }, best, { inset = INSET, from = null, least = SIZES.least } = {}) {
  const n = nx * ny,
    reach = (d) => Math.max(NEAR, d / 2 - inset),
    wide = new Uint8Array(n),
    out = new Float32Array(n),
    next = new Int32Array(n + 1), // squares that are done point at the next one that is not
    keys = new Float64Array(n)
  // A neighbour with that much more room cleans all that this square cleans.
  const outdone = (c, d) =>
    d / 2 - inset > NEAR &&
    (Math.max(best[c - 1], best[c + 1], best[c - nx], best[c + nx]) >= d + 2 * cell - HAIR ||
      Math.max(best[c - nx - 1], best[c - nx + 1], best[c + nx - 1], best[c + nx + 1]) >=
        d + 2 * Math.SQRT2 * cell - HAIR)
  let count = 0
  for (let c = 0; c < n; c++) {
    const d = best[c]
    next[c] = c
    if (d >= LARGEST) wide[c] = 1
    else if (d >= least && !outdone(c, d)) keys[count++] = Math.round(d * 1e6) * 2 ** 24 + c
  }
  next[n] = n
  // In open floor every robot fits: one look for the nearest such square does it.
  const near = nearest({ nx, ny, n }, wide),
    far = (reach(LARGEST) / cell) ** 2 + 1e-6
  for (let c = 0; c < n; c++) {
    const m = near[c]
    if (m < 0) continue
    const dx = (c % nx) - (m % nx),
      dy = ((c / nx) | 0) - ((m / nx) | 0)
    if (dx * dx + dy * dy > far) continue
    out[c] = LARGEST
    next[c] = c + 1
    if (from) from[c] = m
  }
  // Then all other places, the roomiest first, so that every square is painted once.
  const skip = (c) => {
    while (next[c] !== c) c = next[c] = next[next[c]]
    return c
  }
  keys.subarray(0, count).sort()
  for (let q = count - 1; q >= 0; q--) {
    const c = keys[q] % 2 ** 24,
      d = best[c],
      i = c % nx,
      j = (c / nx) | 0,
      r = reach(d) / cell,
      tall = Math.floor(r + 1e-6)
    for (let v = Math.max(-j, -tall); v <= tall && j + v < ny; v++) {
      const half = Math.floor(Math.sqrt(r * r - v * v + 1e-6)),
        row = c + v * nx,
        end = row + Math.min(nx - 1 - i, half)
      for (let k = skip(row - Math.min(i, half)); k <= end; k = skip(k)) {
        out[k] = d
        next[k] = k + 1
        if (from) from[k] = c
      }
    }
  }
  return out
}

/** cleans() for the ways out of ways(), with the floor the robot sweeps while it leaves its dock. */
export function floor(w, options) {
  const best = stands(w)
  for (const { at, out } of w.exits) best[at] = Math.max(best[at], out)
  return cleans(w.grid, best, options)
}

/** The heights where a flat changes: a robot as high as the space under a sofa no longer fits below it. */
export const heights = (flat) =>
  [
    LIMITS[0],
    ...new Set(
      flat.furniture.flatMap((f) => (f.low === 'box' && f.under > LIMITS[0] && f.under <= LIMITS[1] ? [f.under] : []))
    )
  ].sort((a, b) => a - b)

/**
 * @param plan  as described in plan/plan.js. If it does not say where its dock is, that is where compile() puts it for the usual robot
 * @returns {
 *   total   square metres of floor in all rooms, furniture included
 *   levels  [{ from, to, open, size, steps }], one for every height that makes a difference: robots at least `from` and less than `to` high.
 *           `open` is the floor nothing stands on for them, in square metres, as in fit().
 *           `size` is the widest robot that cleans each square, in metres, 0 for none.
 *           `steps` are the sizes where a piece of the flat drops out:
 *           [{ largest, gap, at: [x, y], things: [who, who], area }], widest first; `largest` still gets there
 *   area(diameter, height)  the square metres such a robot cleans
 *   dock, grid
 * }
 */
export function profile(plan) {
  const { flat, world, dock } = compile(plan),
    grid = { x0: world.x0, y0: world.y0, nx: world.nx, ny: world.ny, cell: world.cell },
    square = grid.cell * grid.cell,
    n = grid.nx * grid.ny
  if (!dock) return null
  let total = 0
  for (let c = 0; c < n; c++) if (world.roomOf[c] >= 0) total += square
  const at = heights(flat),
    levels = at.map((height, k) => {
      const list = bodies(flat, height, dock),
        w = ways(grid, list, exits(grid, list, dock)),
        from = new Int32Array(n).fill(-1),
        size = floor(w, { from }),
        lost = new Map()
      let open = 0
      for (let c = 0; c < n; c++) {
        if (world.roomOf[c] < 0) size[c] = 0
        else if (w.clear[c] > EDGE) open += square
        if (!size[c]) continue
        const r = w.of[from[c]],
          g = w.by[r]
        if (g >= 0 && Math.abs(w.way[r] - 2 * MARGIN - size[c]) < HAIR) lost.set(g, (lost.get(g) || 0) + square)
      }
      const steps = [...lost]
        .filter(([, area]) => area >= WORTH)
        .map(([g, area]) => ({ ...place(w.gates[g]), area }))
        .sort((a, b) => b.gap - a.gap)
      return { from: height, to: at[k + 1] ?? Infinity, open, size, steps }
    })
  // How much floor every width still reaches, a millimetre apart. Counted once, so that the page can ask as often as it likes.
  const STEP = 0.001,
    sums = levels.map(({ size }) => {
      const sum = new Float64Array(Math.round(LARGEST / STEP) + 2)
      for (let c = 0; c < n; c++) if (size[c]) sum[Math.floor((size[c] + HAIR) / STEP)] += square
      for (let i = sum.length - 2; i >= 0; i--) sum[i] += sum[i + 1]
      return sum
    })
  return {
    dock,
    grid,
    total,
    levels,
    area(diameter, height) {
      const k = levels.findLastIndex((l) => height >= l.from - HAIR)
      return sums[Math.max(0, k)][Math.min(sums[0].length - 1, Math.ceil((diameter - HAIR) / STEP))]
    }
  }
}

// To a tenth of a millimetre, and down: a gap that is a hair too narrow must not read as wide enough.
const tenth = (v) => Math.floor(v * 1e4 + 0.1) / 1e4
// Furniture first: it is easier to move than a wall.
const order = (who) => (typeof who === 'number' ? who : Infinity)

/** A gate in the words the pages use: how wide, where its middle is, between what and what, and the widest robot it lets by. */
export const place = ({ width, from, to, a, b }) => ({
  gap: tenth(width),
  largest: tenth(width - 2 * MARGIN),
  at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
  things: order(b.who) < order(a.who) ? [b.who, a.who] : [a.who, b.who]
})
