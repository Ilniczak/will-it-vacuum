// What a robot remembers of its laser: a map in 5 cm squares, each unknown, free or a wall. A wall seen a hundred times is known to a
// few millimetres, and that decides whether a narrow gap is worth a try, so it also remembers where inside a square the laser hit, for
// each ninth of it.
import { CELL, distance } from './grid.js'
import { FREE, UNKNOWN, WALL } from './map.js'
import { RANGE, RAYS } from './vacuum.js'

const PARTS = 3, // of a square, each way
  P2 = PARTS * PARTS,
  BOX = 5, // squares
  FELT = 255,
  HIT = 1.1, // how much surer one look makes it
  PASS = 0.65,
  STRAY = 0.25, // hits with less than that part of what is behind them are chance
  DOUBT = 0.3 // rays slip past a chair leg, so a wall is forgotten slowly

// Which part of a square, across or down. The hit itself may be a hair outside.
const part = (v) => Math.max(0, Math.min(PARTS - 1, Math.floor(v * PARTS)))

export class FineMap {
  /** @param grain  the standard deviation of the laser's best readings, if they are poor enough to blur a wall */
  constructor(grid, radius, grain = 0) {
    const { n } = grid
    this.g = grid
    this.radius = radius
    this.odds = new Float32Array(n) // how sure it is of each square: positive for a wall, negative for free floor
    this.known = new Uint8Array(n)
    this.version = 0
    this.wall = new Uint8Array(n)
    this.hx = new Float32Array(P2 * n) // the middle of all hits in a part of a square
    this.hy = new Float32Array(P2 * n)
    this.count = new Float32Array(P2 * n) // how many hits that were
    this.hit = new Uint8Array(n) // squares that ever stopped a ray: only these are worth a closer look
    this.seen = new Uint8Array(n)
    this.found = 0 // squares ever seen
    this.points = new Float32Array(2 * RAYS) // the last scan, as places in the flat
    this.many = 0
    this.clear = new Float32Array(n)
    this.across = Math.ceil(grid.nx / BOX)
    this.down = Math.ceil(grid.ny / BOX)
    this.first = new Int32Array(this.across * this.down + 1)
    this.px = new Float32Array(P2 * n)
    this.py = new Float32Array(P2 * n)
    // The middle of a wall that is blurred, and how much speaks for it. An exact laser needs no such thing.
    this.blur = grain && Math.max(0.015, 2.5 * grain)
    this.wx = grain ? new Float32Array(P2 * n) : this.hx
    this.wy = grain ? new Float32Array(P2 * n) : this.hy
    this.heap = grain ? new Float32Array(P2 * n) : this.count
    this.fresh = [] // squares hit since that was last worked out
    this._new = new Uint8Array(n)
    this._hits = new Int32Array(n)
    this._passed = new Int32Array(n)
  }

  _hit(c, x, y, trust = 1) {
    const { g, count, hx, hy } = this,
      i = c % g.nx,
      q = P2 * c + part((x - g.x0) / CELL - i) + PARTS * part((y - g.y0) / CELL - (c - i) / g.nx),
      n = Math.min(40, count[q] + trust)
    if (count[q] === FELT) return
    count[q] = n
    this.hit[c] = 1
    hx[q] += ((x - hx[q]) * trust) / n
    hy[q] += ((y - hy[q]) * trust) / n
    if (!this.blur) return
    if (!this._new[c]) this.fresh.push(c)
    this._new[c] = 1
    if (n >= 40) for (let o = P2 * c; o < P2 * (c + 1); o++) if (count[o] !== FELT) count[o] /= 2 // what is rare has to stay rare
  }

  /**
   * A poor laser spreads the hits of a wall over several centimetres, and the nearest of them is not where the wall is. So every hit
   * moves to the middle of those around it, and stray ones, with much more to be seen right behind them, are left out. Every look around
   * does this for what is close to the robot, and a survey for the rest.
   */
  _sharpen(x, y, far = Infinity) {
    const { g, hit, count, hx, hy, wx, wy, heap, fresh, blur } = this,
      B = blur * blur
    let later = 0
    for (const c of fresh) {
      if (far < Infinity && (g.x(c) - x) ** 2 + (g.y(c) - y) ** 2 > far * far) {
        fresh[later++] = c
        continue
      }
      this._new[c] = 0
      for (let q = P2 * c; q < P2 * (c + 1); q++) {
        if (!(count[q] > 0) || count[q] === FELT) {
          heap[q] = count[q]
          continue
        }
        let sum = 0,
          sx = 0,
          sy = 0,
          most = 0
        for (let j = -1; j <= 1; j++)
          for (let o = c + j * g.nx - 1; o <= c + j * g.nx + 1; o++) {
            if (!hit[o]) continue
            for (let p = P2 * o; p < P2 * (o + 1); p++) {
              if (!(count[p] > 0) || count[p] === FELT) continue
              const dx = hx[p] - hx[q],
                dy = hy[p] - hy[q],
                d = dx * dx + dy * dy
              if (d < 4 * B && heap[p] > most) most = heap[p]
              if (d >= B) continue
              const w = count[p] * (1 - d / B)
              sum += w
              sx += w * dx
              sy += w * dy
            }
          }
        wx[q] = hx[q] + sx / sum
        wy[q] = hy[q] + sy / sum
        heap[q] = sum < STRAY * most ? 0 : sum
      }
    }
    fresh.length = later
  }

  // The bumper is always right: this stays, whatever the laser says.
  _felt(c, x, y) {
    const { g, count, hx, hy } = this,
      i = c % g.nx,
      q = P2 * c + part((x - g.x0) / CELL - i) + PARTS * part((y - g.y0) / CELL - (c - i) / g.nx)
    if (count[q] === FELT) return
    count[q] = this.heap[q] = FELT
    this.hit[c] = 1
    hx[q] = this.wx[q] = x
    hy[q] = this.wy[q] = y
  }

  _settle(c) {
    const { known, odds } = this,
      k = odds[c] > 0.6 ? WALL : odds[c] < -0.6 ? FREE : UNKNOWN
    if (known[c] === k) return
    if (!this.seen[c]) this.found += this.seen[c] = 1
    known[c] = k
  }

  // Rays went through a square and none was stopped. A thin leg fills only part of its square, so this alone does not wipe it out.
  _fade(c) {
    const { count } = this
    if (!this.hit[c]) return
    for (let q = P2 * c; q < P2 * (c + 1); q++) if (count[q] && count[q] !== FELT) count[q] = Math.max(0, count[q] - 1)
  }

  /**
   * A bump. Most often it is a thing the robot knows, but a little nearer than it thought. If there is nothing it knows of, it must be
   * right ahead and too low, or too thin, for the laser. Either way the place stays on the map for good.
   */
  touch(x, y, th) {
    const { g, radius: R, count, hx, hy } = this,
      m = Math.ceil((R + 0.03) / CELL),
      c = g.at(x, y)
    let best = R + 0.03,
      a = th
    for (let j = -m; j <= m; j++)
      for (let q = P2 * (c + j * g.nx - m); q < P2 * (c + j * g.nx + m + 1); q++) {
        if (!(count[q] > 0)) continue
        const dx = hx[q] - x,
          dy = hy[q] - y,
          d = Math.hypot(dx, dy)
        if (d < best && dx * Math.cos(th) + dy * Math.sin(th) > 0) {
          best = d
          a = Math.atan2(dy, dx)
        }
      }
    // A little too near, so that it does not try the same place again.
    const px = x + Math.cos(a) * (R - 0.015),
      py = y + Math.sin(a) * (R - 0.015),
      at = g.at(px, py)
    if (at < 0) return
    this.wall[at] = 2
    this._felt(at, px, py)
  }

  /**
   * Takes in a look around, from the place { x, y, th } the robot thinks it was made at. The floor between the robot and what it hit is
   * free; to see that, one ray in `every` will do.
   */
  learn({ x, y, th }, { scan, scanAngle, beams, trust, grain }, every = 2) {
    const { g, odds, points, _hits: hits, _passed: passed } = this,
      { u, v, c: cos, s: sin } = beams,
      now = ++this.version,
      c0 = Math.cos(th + scanAngle),
      s0 = Math.sin(th + scanAngle)
    this.many = 0
    for (let k = 0; k < RAYS; k++) {
      if (scan[k] < 0) continue
      const r = scan[k],
        dx = c0 * cos[k] - s0 * sin[k],
        dy = s0 * cos[k] + c0 * sin[k],
        px = x + (c0 * u[k] - s0 * v[k]) + dx * r,
        py = y + (s0 * u[k] + c0 * v[k]) + dy * r,
        c = g.at(px + dx * 0.004, py + dy * 0.004)
      points[2 * this.many] = px
      points[2 * this.many++ + 1] = py
      if (c < 0) continue
      if (hits[c] !== now) {
        hits[c] = now
        odds[c] = Math.min(4, odds[c] + HIT)
        this._settle(c)
      }
      this._hit(c, px, py, trust ? trust[k] : 1)
    }
    // The rays left out have their turn next time. Close by they are so dense that a few are enough.
    const { nx, ny } = g
    for (let k = now % every, turn = now; k < RAYS; k += every, turn++) {
      if (trust && scan[k] < 0) continue // it may as well have got lost
      const dx = c0 * cos[k] - s0 * sin[k],
        dy = s0 * cos[k] + c0 * sin[k],
        ox = (x + (c0 * u[k] - s0 * v[k]) - g.x0) / CELL,
        oy = (y + (s0 * u[k] + c0 * v[k]) - g.y0) / CELL,
        sd = trust ? (2 * grain) / Math.sqrt(trust[k]) : 0,
        end = ((scan[k] < 0 ? RANGE : scan[k]) - 0.01 - sd) / CELL
      let s = [0, 28, 14, 28][turn % 4] // in squares
      if (s >= end) continue
      // From square to square along the ray.
      let i = Math.floor(ox + dx * s),
        j = Math.floor(oy + dy * s)
      const di = dx > 0 ? 1 : -1,
        dj = dy > 0 ? 1 : -1,
        ti = 1 / Math.abs(dx),
        tj = 1 / Math.abs(dy)
      let ni = (dx > 0 ? i + 1 - ox : ox - i) * ti,
        nj = (dy > 0 ? j + 1 - oy : oy - j) * tj
      while (s < end) {
        if (i < 0 || j < 0 || i >= nx || j >= ny) break
        const c = j * nx + i
        if (passed[c] !== now && hits[c] !== now) {
          passed[c] = now
          this._fade(c)
          if (odds[c] > -3) {
            odds[c] = Math.max(-3, odds[c] - (odds[c] > 0.6 ? DOUBT : PASS))
            this._settle(c)
          }
        }
        if (ni < nj) {
          s = ni
          ni += ti
          i += di
        } else {
          s = nj
          nj += tj
          j += dj
        }
      }
    }
    if (this.blur) this._sharpen(x, y, this.radius + 0.4)
  }

  /** Forgets everything around a place, what it has felt there as well. */
  forget(x, y, far) {
    const { g, odds, known, wall, count, heap, hit } = this
    for (let c = 0; c < g.n; c++) {
      if ((g.x(c) - x) ** 2 + (g.y(c) - y) ** 2 > far * far) continue
      odds[c] = known[c] = wall[c] = hit[c] = 0
      count.fill(0, P2 * c, P2 * (c + 1))
      heap.fill(0, P2 * c, P2 * (c + 1))
    }
  }

  /** Nothing can be where the robot stands, whatever the map says, and be it something it has felt. */
  stand(x, y, radius) {
    const { g, count, heap, wx, wy, odds, wall } = this,
      m = Math.ceil(radius / CELL)
    for (let j = g.j(y) - m; j <= g.j(y) + m; j++)
      for (let i = g.i(x) - m; i <= g.i(x) + m; i++) {
        const c = j * g.nx + i
        if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) continue
        for (let q = P2 * c; q < P2 * (c + 1); q++)
          if (count[q] > 0 && Math.hypot(wx[q] - x, wy[q] - y) < radius) count[q] = heap[q] = wall[c] = 0
        if (Math.hypot(g.x(c) - x, g.y(c) - y) > radius) continue
        odds[c] = Math.min(odds[c], -1)
        this._settle(c)
      }
  }

  /** Brings `clear` up to date: how far it is from the middle of every square to the nearest thing the robot has seen or felt. */
  survey() {
    const { g, hit, wall, clear, known, heap, wx, wy, first, px, py } = this,
      { nx, ny, n } = g
    if (this.blur) this._sharpen()
    // All hits, sorted into boxes, so that the nearest one is quickly found.
    let many = 0
    for (let v = 0; v < this.down; v++)
      for (let u = 0; u < this.across; u++) {
        first[v * this.across + u] = many
        for (let j = v * BOX; j < Math.min(ny, v * BOX + BOX); j++)
          for (let i = u * BOX; i < Math.min(nx, u * BOX + BOX); i++) {
            const c = j * nx + i,
              q = P2 * c
            if (!hit[c]) continue
            let sure = false
            for (let k = q; k < q + P2 && !sure; k++) sure = heap[k] > 2
            if (wall[c] !== 2) wall[c] = sure || known[c] === WALL ? 1 : 0
            if (!wall[c]) continue
            for (let k = q; k < q + P2; k++)
              if (heap[k] > (sure ? 2 : 0)) {
                px[many] = wx[k]
                py[many++] = wy[k]
              }
          }
      }
    first[this.down * this.across] = many
    // A few millimetres only matter where the robot just fits or just does not.
    const far = distance(g, wall),
      close = this.radius - 0.05,
      wide = this.radius + 0.08
    for (let c = 0; c < n; c++) {
      const d = far[c]
      clear[c] = d > close && d < wide && known[c] === FREE ? this.gap(g.x(c), g.y(c), d + 0.05) : d
    }
  }

  /** The same for any point, as good as the laser allows. Things farther away than 25 cm may be missed: then it is `far`. */
  gap(x, y, far = 1) {
    const { g, first, px, py, across, down } = this,
      u = Math.floor((x - g.x0) / CELL / BOX),
      v = Math.floor((y - g.y0) / CELL / BOX)
    let best = far * far
    for (let j = Math.max(0, v - 1); j <= Math.min(down - 1, v + 1); j++) {
      const row = j * across,
        end = first[row + Math.min(across - 1, u + 1) + 1]
      for (let k = first[row + Math.max(0, u - 1)]; k < end; k++) {
        const d = (px[k] - x) ** 2 + (py[k] - y) ** 2
        if (d < best) best = d
      }
    }
    return Math.sqrt(best)
  }

  /** The nearest thing by what the laser has seen up to now, survey or not: { d, x, y }, with d = `far` if there is nothing nearer. */
  near(x, y, far) {
    const { g, hit, heap, wx, wy } = this,
      m = Math.ceil(far / CELL),
      i0 = Math.floor((x - g.x0) / CELL),
      j0 = Math.floor((y - g.y0) / CELL)
    let best = far * far,
      at = -1
    for (let j = Math.max(0, j0 - m); j <= Math.min(g.ny - 1, j0 + m); j++)
      for (let c = j * g.nx + Math.max(0, i0 - m); c <= j * g.nx + Math.min(g.nx - 1, i0 + m); c++) {
        if (!hit[c]) continue
        for (let q = P2 * c; q < P2 * (c + 1); q++) {
          if (heap[q] < 3) continue
          const d = (wx[q] - x) ** 2 + (wy[q] - y) ** 2
          if (d < best) {
            best = d
            at = q
          }
        }
      }
    return { d: Math.sqrt(best), x: wx[at], y: wy[at] }
  }

  /** How far a disc can roll straight on from a pose before it touches something in the last scan. */
  ahead(x, y, th, radius) {
    const { points, many } = this,
      c = Math.cos(th),
      s = Math.sin(th),
      wide = radius - 0.012 // the laser is not more exact than that
    let best = Infinity
    for (let k = 0; k < many; k++) {
      const dx = points[2 * k] - x,
        dy = points[2 * k + 1] - y,
        off = dy * c - dx * s
      if (off > wide || off < -wide) continue
      const along = dx * c + dy * s
      if (along <= 0) continue
      const d = along - Math.sqrt(radius * radius - off * off)
      if (d < best) best = d
    }
    return best
  }
}
