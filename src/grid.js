// Grid helpers shared by the robot's map, the planner and the coverage score.
import './steady.js' // here, because everything that calculates a flat or a robot comes by

export const CELL = 0.05

export class Grid {
  constructor([x0, y0, x1, y1]) {
    this.x0 = x0
    this.y0 = y0
    this.nx = Math.ceil((x1 - x0) / CELL)
    this.ny = Math.ceil((y1 - y0) / CELL)
    this.n = this.nx * this.ny
  }
  i(x) {
    return Math.floor((x - this.x0) / CELL)
  }
  j(y) {
    return Math.floor((y - this.y0) / CELL)
  }
  at(x, y) {
    const i = this.i(x),
      j = this.j(y)
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i
  }
  x(c) {
    return this.x0 + ((c % this.nx) + 0.5) * CELL
  }
  y(c) {
    return this.y0 + (Math.floor(c / this.nx) + 0.5) * CELL
  }
}

// Big arrays that are only needed within one call. The maps of a run all have the same size, so there is no need for new ones.
const spare = new Map()
function scratch(name, Kind, n) {
  let a = spare.get(name)
  if (a?.length !== n) spare.set(name, (a = new Kind(n)))
  return a
}

/**
 * The nearest marked cell of every cell, -1 when nothing is marked. First up and down every column, then along the rows, where each
 * column stands for a parabola and the lowest one wins (Felzenszwalb and Huttenlocher). Exact, and the time does not depend on what
 * is marked. The next call writes over the result, so copy what you want to keep.
 */
export function nearest({ nx, ny, n }, marked) {
  const FAR = 1e6,
    own = scratch('own', Int32Array, n), // the row of the nearest marked cell in the same column
    from = scratch('nearest', Int32Array, n),
    q = new Float64Array(nx),
    v = new Int32Array(nx),
    z = new Float64Array(nx + 1)
  for (let c = 0; c < n; c++) own[c] = marked[c] ? (c / nx) | 0 : c < nx ? -FAR : own[c - nx]
  for (let c = n - nx - 1; c >= 0; c--) {
    const j = (c / nx) | 0,
      below = own[c + nx]
    if (below >= 0 && Math.abs(below - j) < Math.abs(j - own[c])) own[c] = below
  }
  for (let j = 0; j < ny; j++) {
    const row = j * nx
    let k = -1
    for (let p = 0; p < nx; p++) {
      const m = own[row + p]
      if (m < 0) continue
      const h = (j - m) * (j - m) + p * p
      let s = -Infinity
      while (k >= 0 && (s = (h - q[k]) / (2 * (p - v[k]))) <= z[k]) k--
      if (k < 0) s = -Infinity
      k++
      v[k] = p
      q[k] = h
      z[k] = s
    }
    if (k < 0) {
      from.fill(-1, row, row + nx)
      continue
    }
    z[k + 1] = Infinity
    for (let p = 0, k = 0; p < nx; p++) {
      while (z[k + 1] < p) k++
      from[row + p] = own[row + v[k]] * nx + v[k]
    }
  }
  return from
}

/** Exact distance (metres) from every cell to the nearest marked one, from middle to middle. */
export function distance(g, marked, cell = CELL) {
  const { nx, n } = g,
    from = nearest(g, marked),
    d = new Float32Array(n)
  for (let c = 0; c < n; c++) {
    const m = from[c]
    if (m < 0) {
      d[c] = 1e6 * cell
      continue
    }
    const x = (c % nx) - (m % nx),
      y = ((c / nx) | 0) - ((m / nx) | 0)
    d[c] = Math.sqrt(x * x + y * y) * cell
  }
  return d
}

export const LAST = 2 // marks floor to cross only when there is no other way

// Costs are whole numbers, 100 for one cell straight on, so that the queue can be a ring of buckets: much faster than a heap.
const STRAIGHT = 100,
  SLANTED = 141,
  RING = 1024
const ring = Array.from({ length: RING }, () => [])

/**
 * The cheapest way from one cell to all others over the free ones. `clear` is the distance to the nearest thing: floor closer than
 * `easy` to it costs more, so a way runs down the middle of a corridor, floor closer than `tight` a lot more, and floor marked LAST
 * even more.
 * @returns { cost, from }: metres to every cell, Infinity where there is no way, and the cell one comes from
 */
export function flood(g, free, clear, start, { easy = 0.3, tight = 0 } = {}) {
  const { nx, ny, n } = g,
    best = scratch('best', Int32Array, n).fill(0x7fffffff),
    from = new Int32Array(n).fill(-1),
    cost = new Float32Array(n).fill(Infinity)
  let left = 1,
    at = 0
  const step = (c, m, l) => {
    const near = clear[m],
      k = at + (free[m] === LAST ? 7 * l : near >= easy ? l : near < tight ? 4 * l : ((l * 8) / 5) | 0)
    if (k >= best[m]) return
    best[m] = k
    from[m] = c
    ring[k % RING].push(m)
    left++
  }
  best[start] = 0
  ring[0].push(start)
  for (; left; at++) {
    const bucket = ring[at % RING]
    while (bucket.length) {
      const c = bucket.pop()
      left--
      if (best[c] !== at || cost[c] !== Infinity) continue
      cost[c] = (at / STRAIGHT) * CELL
      const i = c % nx,
        j = (c - i) / nx,
        w = i > 0 && free[c - 1],
        e = i < nx - 1 && free[c + 1],
        u = j > 0 && free[c - nx],
        d = j < ny - 1 && free[c + nx]
      if (w) step(c, c - 1, STRAIGHT)
      if (e) step(c, c + 1, STRAIGHT)
      if (u) step(c, c - nx, STRAIGHT)
      if (d) step(c, c + nx, STRAIGHT)
      // Never across the corner of something.
      if (w && u && free[c - nx - 1]) step(c, c - nx - 1, SLANTED)
      if (e && u && free[c - nx + 1]) step(c, c - nx + 1, SLANTED)
      if (w && d && free[c + nx - 1]) step(c, c + nx - 1, SLANTED)
      if (e && d && free[c + nx + 1]) step(c, c + nx + 1, SLANTED)
    }
  }
  return { cost, from }
}

/** Cells on the straight line between two cells are all free. */
export function lineFree(g, free, a, b) {
  const ax = a % g.nx,
    ay = (a - ax) / g.nx,
    bx = b % g.nx,
    by = (b - bx) / g.nx,
    n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 || 1
  for (let s = 0; s <= n; s++)
    if (!free[Math.round(ay + ((by - ay) * s) / n) * g.nx + Math.round(ax + ((bx - ax) * s) / n)]) return false
  return true
}
