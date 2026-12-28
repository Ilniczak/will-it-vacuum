// The floor as a standing body meets it: where the body fits, what the eyes see over the furniture, and what an arm reaches.
import { distance, Grid } from '../grid.js'
import { unpack } from '../world.js'

export const BODY = 0.25 // radius of the circle the hips and shoulders need
const SPARE = 0.04,
  EYES = 1.35,
  SHOULDER = 0.2, // half the width between them
  ELBOW = 1.1 // how high an arm comes from when it reaches for something

// How far in front of the body a hand still gets, by height: found by trying every stoop in body.js, less 3 cm. On the floor
// that holds for the ball and the watering can, the only things that ever stand there.
const ARM = [
  [0, 0.55],
  [0.4, 0.69],
  [0.75, 0.75],
  [1, 0.79]
]
function arm(h) {
  if (h >= 1) return 0.79
  const k = ARM.findIndex(([y]) => y > h),
    [a, p] = ARM[k - 1],
    [b, q] = ARM[k]
  return p + ((q - p) * (h - a)) / (b - a)
}

export class Ground {
  /** @param map the height map: the tallest thing under 1.75 m for every `cell` of floor, in units of `step` metres */
  constructor({ cell, step, x0, y0, nx, ny, heights }) {
    Object.assign(this, { cell, step, x0, y0, nx, ny })
    this.high = Array.isArray(heights) ? unpack(heights, new Uint8Array(nx * ny)) : Uint8Array.from(heights)
    this.gap = distance({ nx, ny, n: nx * ny }, this.high, cell)
    this.g = new Grid([x0, y0, x0 + nx * cell, y0 + ny * cell])
  }

  /** The same floor with one more round thing standing on it. */
  with({ x, y, r }) {
    const next = Object.assign(Object.create(Ground.prototype), this, {
      high: this.high.slice(),
      gap: this.gap.slice()
    })
    next.put(x, y, r)
    return next
  }

  /** Things on the floor are in the way too, but low enough to look over. */
  put(x, y, r) {
    const { cell, nx, ny, high, gap } = this,
      low = Math.round(0.1 / this.step)
    for (let j = 0, c = 0; j < ny; j++) {
      const dy = this.y0 + (j + 0.5) * cell - y
      for (let i = 0; i < nx; i++, c++) {
        if (gap[c] <= Math.abs(dy) - r) continue
        const d = Math.hypot(this.x0 + (i + 0.5) * cell - x, dy) - r
        if (d <= 0) high[c] = Math.max(high[c], low)
        gap[c] = Math.min(gap[c], Math.max(0, d))
      }
    }
  }

  /** Works out where the body fits, and leaves only what it can walk to from here; without a point, the biggest patch of floor. */
  walk(x, y) {
    const { g } = this
    this.clear = new Float32Array(g.n)
    this.free = new Uint8Array(g.n)
    for (let c = 0; c < g.n; c++) {
      this.clear[c] = this.clearance(g.x(c), g.y(c))
      this.free[c] = this.clear[c] >= BODY + SPARE ? 1 : 0
    }
    // Patches of floor that hang together. The smaller ones do not count.
    const patch = new Uint16Array(g.n),
      queue = new Int32Array(g.n),
      only = x === undefined ? -1 : g.at(x, y)
    let id = 0,
      main = 0
    this.size = 0
    for (let s = Math.max(0, only); s < (only < 0 ? g.n : only + 1); s++) {
      if (!this.free[s] || patch[s]) continue
      let n = 0
      patch[s] = ++id
      queue[n++] = s
      for (let k = 0; k < n; k++)
        for (const o of [-1, 1, -g.nx, g.nx]) {
          const c = queue[k] + o // the rim of the grid is outdoors, so this never runs off it
          if (this.free[c] && !patch[c]) {
            patch[c] = id
            queue[n++] = c
          }
        }
      if (n > this.size) {
        this.size = n
        main = id
      }
    }
    for (let c = 0; c < g.n; c++) if (!main || patch[c] !== main) this.free[c] = 0
    return this
  }

  _c(x, y) {
    const i = Math.floor((x - this.x0) / this.cell),
      j = Math.floor((y - this.y0) / this.cell)
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i
  }

  clearance(x, y) {
    const u = (x - this.x0) / this.cell - 0.5,
      v = (y - this.y0) / this.cell - 0.5,
      i = Math.floor(u),
      j = Math.floor(v)
    if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.ny - 1) return 0
    const a = u - i,
      b = v - j,
      c = j * this.nx + i,
      G = this.gap
    return Math.max(
      0,
      (G[c] * (1 - a) + G[c + 1] * a) * (1 - b) +
        (G[c + this.nx] * (1 - a) + G[c + this.nx + 1] * a) * b -
        this.cell / 2
    )
  }

  /** Height of whatever stands here, in metres. */
  height(x, y) {
    const c = this._c(x, y)
    return c < 0 ? Infinity : this.high[c] * this.step
  }

  /** Is the straight line from the eye to a point clear of furniture and walls? */
  sees(x, y, h, tx, ty, th) {
    const l = Math.hypot(tx - x, ty - y),
      n = Math.ceil(l / 0.03)
    for (let k = 1; k < n; k++) {
      const t = k / n
      if (l * (1 - t) < 0.12) break
      if (this.height(x + (tx - x) * t, y + (ty - y) * t) > h + (th - h) * t + 0.03) return false
    }
    return true
  }

  /** How far the eye sees along the floor before something at least chest-high ends the view. */
  view(x, y, angle, max) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let l = 0.1; l < max; l += 0.04) if (this.height(x + c * l, y + s * l) > 1.3) return l
    return max
  }

  /**
   * The best place to stand for reaching a spot { x, y, h }: near enough for the arm, facing it, with nothing tall in between.
   * `round` is how far around the spot the hand has to go, `near` and `far` the distances it likes. Null when there is no such place.
   */
  stand({ x: sx, y: sy, h, round = 0, near = h < 0.2 ? 0.38 : 0.46, far = arm(h) - round }) {
    const g = this.g, // things on the floor are easier close up
      n = Math.ceil(far / 0.05) + 1,
      ci = g.i(sx),
      cj = g.j(sy)
    let best = null
    for (let j = Math.max(0, cj - n); j <= Math.min(g.ny - 1, cj + n); j++)
      for (let i = Math.max(0, ci - n); i <= Math.min(g.nx - 1, ci + n); i++) {
        const c = j * g.nx + i
        if (!this.free[c]) continue
        const x = g.x(c),
          y = g.y(c),
          d = Math.hypot(sx - x, sy - y)
        if (d < Math.max(0.34, near - 0.12) || d > far) continue
        let cost = Math.abs(d - near) + Math.max(0, d - near - 0.14) * 3 - Math.min(this.clear[c], 0.5) * 0.25
        if ((best && cost >= best.cost) || !this.sees(x, y, EYES, sx, sy, h + 0.05)) continue
        // Both arms should get there without going through what stands beside: the right one (0) and the left one (1).
        const u = ((sx - x) / d) * SHOULDER,
          v = ((sy - y) / d) * SHOULDER,
          arms = [1, -1].map((s) => this.sees(x - v * s, y + u * s, ELBOW, sx, sy, h + 0.07))
        cost += (!arms[0] + !arms[1]) * 0.25
        if (best && cost >= best.cost) continue
        best = { cost, x, y, th: Math.atan2(sy - y, sx - x), d, hand: arms[0] || !arms[1] ? 0 : 1 }
      }
    return best
  }
}
