// How a robot finds its place by itself. It lays every look around over a map of the walls it has seen so far, and moves it about until
// the two match best. That place then tells it where to draw what is new. In the trade this is called SLAM, by scan matching.
//
// Three steps, each a well-known one:
// 1. The wheels say about where it is. How far that may be off decides how far to search.
// 2. A search over a grid of places and headings takes the one where most rays end near a wall (correlative scan matching, Olson 2009;
//    the score falls with the distance from the guess, as in the code of Cartographer). It cannot get caught in a wrong place nearby.
// 3. From there, least squares: every ray's end is pulled straight towards the wall it belongs to (point-to-line, Censi 2008), ends that
//    fit badly count less, and the guess of the wheels is one more measurement. Along a bare corridor only the wheels know the way.
import { CELL } from './grid.js'
import { wrap } from './steady.js'

const REACH = 4, // squares: how far from a wall a ray's end is still drawn to it
  BLIND = 0.2, // the same in metres
  GATE = 0.15, // metres: ends farther off than that belong to something else
  LOOSE = 0.03, // metres off at which an end counts half
  ROUGH = 0.004, // metres: the map is never better known than that
  FARTHEST = 12, // steps of the search each way: 60 cm and 34 degrees
  SOME = 90, // rays are enough for the search
  FAITH = 0.05, // the part by which a place has to fit better if it is as far off as the wheels can be
  FULL = 60, // good looks after which a wall stays where it is, so that the map cannot creep
  MOVED = 0.1, // metres, or radians, after which a look is worth adding to the map
  STIR = 0.002, // metres a wall may move before anybody takes notice
  KNOWN = 0.4, // the part of the rays that has to end near a wall it knows
  LOST = 0.2 ** 2, // the variance, in metres and radians, with which it searches as far as it can
  BARE = 0.02, // of what the walls say about the place across them, if they say no more than that along them, they say nothing
  ALIKE = 5, // neighbouring rays make the same mistakes, so that many count as one
  // How much the wheels may be off besides slipping: a part of the way or the turn, and a little in any case.
  STRAY = { way: 0.04, still: 0.002, turn: 0.05, veer: 0.08, rest: 0.003 }

export class Finder {
  constructor(g) {
    const { n } = g
    this.g = g
    this.odds = new Float32Array(n) // of a wall, as in finemap.js
    this.mx = new Float32Array(n) // the middle of all hits in a square
    this.my = new Float32Array(n)
    this.weight = new Float32Array(n) // how many good looks that is worth
    this.near = new Int32Array(n).fill(-1) // the wall square whose hits are nearest to the middle of this one, if any is within reach
    this.off = new Float32Array(n).fill(Infinity) // how far they are, squared
    this.score = new Float32Array(n) // what a ray's end here is worth, 0 to 1
    this.nx = new Float32Array(n) // which way a wall faces; 0, 0 where it has no direction
    this.ny = new Float32Array(n)
    this.wall = new Uint8Array(n) // squares that count as one
    this.wx = new Float32Array(n) // where that was when near, off and score were last worked out
    this.wy = new Float32Array(n)
    this.turned = new Uint8Array(n) // walls whose direction has to be looked at again
    this.hit = new Uint8Array(n) // only within learn()
    this.cells = new Int32Array(360) // only within search()
    this.px = new Float64Array(360) // where the rays of a look ended, seen from the laser
    this.py = new Float64Array(360)
    this.pw = new Float64Array(360) // and how exact that is: its variance
    this.many = 0
    this.at = null // the place it has found: { x, y, th }
    this.cov = [0, 0, 0, 0, 0, 0] // how unsure that is: xx xy xt yy yt tt
    this.turn = 0 // which half of the rays clears the floor this time
    this.wheels = this.last = null
    this.habits = { way: 1, turn: 1, veer: 0 } // what its wheels get wrong every time: see teach()
    this.unsure = [0.05 ** 2, 0, 0.08 ** 2, 0.03 ** 2] // and how little it knows of that yet
  }

  /** The place as variances { x, y, th } and xy, in metres and radians. It is about its own map: that may be off as a whole. */
  get doubt() {
    const [x, xy, , y, , th] = this.cov
    return { x, y, th, xy }
  }

  /** Takes a look around. Afterwards `at` is where the robot is. Returns false when the look makes no sense: then `at` is the guess. */
  find({ x, y, th, wheeled, scan, scanAngle, beams, trust, grain, slip, track }) {
    const { px, py, pw } = this
    this.many = 0
    for (let k = 0; k < scan.length; k++) {
      if (scan[k] < 0) continue
      px[this.many] = beams.u[k] + beams.c[k] * scan[k]
      py[this.many] = beams.v[k] + beams.s[k] * scan[k]
      pw[this.many++] = (grain * grain) / (trust ? trust[k] : 1)
    }
    const guess = [x, y, th + scanAngle]
    let found = guess,
      ok = true
    if (this.wheels) {
      const way = Math.hypot(wheeled.x - this.wheels.x, wheeled.y - this.wheels.y),
        turn = Math.abs(wrap(wheeled.th - this.wheels.th)),
        slid = slip * slip * (way + (turn * track) / 2), // the variance of the way of each wheel
        [xx, xy, xt, yy, yt, tt] = this.cov,
        veer = (STRAY.rest + STRAY.turn * turn + STRAY.veer * way) ** 2 + (2 * slid) / track ** 2,
        far = (STRAY.still + STRAY.way * way) ** 2 + slid / 2 + way * way * (tt + veer),
        cov = [xx + far, xy, xt, yy + far, yt, tt + veer],
        reach = 3 * Math.sqrt(Math.max(cov[0], cov[3])),
        bend = 3 * Math.sqrt(cov[5])
      found = this.settle(this.search(guess, reach, bend), guess, cov)
      ok = !!found
      if (ok) this.teach(wheeled, wrap(wheeled.th - this.wheels.th), found, guess, slid / 2, (2 * slid) / track ** 2)
      else {
        this.cov = Math.max(cov[0], cov[3], cov[5]) < LOST ? cov.map((v) => v * 1.5) : cov // next time it looks farther around
        found = guess
      }
    }
    this.wheels = { ...wheeled }
    this.at = { x: found[0], y: found[1], th: wrap(found[2] - scanAngle) }
    const { last, at } = this
    if (ok && (!last || Math.hypot(at.x - last.x, at.y - last.y) > MOVED || Math.abs(wrap(at.th - last.th)) > MOVED)) {
      this.last = at
      this.learn(found, beams, scan, trust, grain)
    }
    return ok
  }

  /**
   * One wheel is a little bigger than the other, and they stand a little farther apart than the book says. So every turn is off by the same
   * part of it, and every metre bends the same way. The walls give that away, and after a few turns the guess is ten times better. It
   * matters most to a laser that is still turning while the robot does. (A Kalman filter for two numbers, and one for the third.) What is
   * only chance does not count: `slid` and `slued` are how far that may have put it off, as variances.
   */
  teach(wheeled, turn, found, guess, slid, slued) {
    const { habits, unsure } = this,
      [xx, xy, , yy, , tt] = this.cov,
      c = Math.cos(wheeled.th),
      s = Math.sin(wheeled.th),
      way = (wheeled.x - this.wheels.x) * c + (wheeled.y - this.wheels.y) * s,
      off = wrap(found[2] - guess[2]),
      [aa, ab, bb, cc] = unsure,
      a = aa * turn + ab * way,
      b = ab * turn + bb * way,
      sum = a * turn + b * way + tt + slued + 0.002 ** 2
    habits.turn += (a / sum) * off
    habits.veer += (b / sum) * off
    unsure[0] -= (a * a) / sum
    unsure[1] -= (a * b) / sum
    unsure[2] -= (b * b) / sum
    // The length only from ways that were nearly straight.
    if (Math.abs(turn) > 0.1) return
    const more = (found[0] - guess[0]) * c + (found[1] - guess[1]) * s,
      k = cc * way,
      all = k * way + xx * c * c + 2 * xy * c * s + yy * s * s + slid + 0.002 ** 2
    habits.way += (k / all) * more
    unsure[3] -= (k * k) / all
  }

  /** Where do most rays end near a wall? Up to `reach` metres and `bend` radians from a guess, in steps of 5 cm, then of 2.5 cm. */
  search(guess, reach, bend) {
    const { g, score, many, px, py, cells } = this,
      { nx, ny, x0, y0 } = g,
      step = Math.max(1, Math.floor(many / SOME)),
      far = Math.max(1, Math.min(FARTHEST, Math.ceil(reach / CELL))),
      wide = Math.max(1, Math.min(FARTHEST, Math.ceil(bend / 0.05))),
      near = 1 / Math.max(reach, CELL / 2) ** 2,
      straight = 1 / Math.max(bend, 0.02) ** 2
    let best = -1,
      [bx, by, ba] = guess
    const look = (cx, cy, ca, m, lines, turns, tilt) => {
      const [gx, gy, ga] = guess
      for (let t = -turns; t <= turns; t++) {
        const a = ca + t * tilt,
          c = Math.cos(a),
          s = Math.sin(a)
        for (const [ox, oy] of lines) {
          let n = 0
          for (let k = 0; k < many; k += step) {
            const i = Math.floor((cx + ox + c * px[k] - s * py[k] - x0) / CELL),
              j = Math.floor((cy + oy + s * px[k] + c * py[k] - y0) / CELL)
            if (i >= m && j >= m && i < nx - m && j < ny - m) cells[n++] = j * nx + i
          }
          for (let v = -m; v <= m; v++)
            for (let u = -m; u <= m; u++) {
              const shift = v * nx + u,
                x = cx + ox + u * CELL,
                y = cy + oy + v * CELL
              let sum = 0
              for (let k = 0; k < n; k++) sum += score[cells[k] + shift]
              const worth = sum / (1 + FAITH * (((x - gx) ** 2 + (y - gy) ** 2) * near + (a - ga) ** 2 * straight))
              if (worth <= best) continue
              best = worth
              bx = x
              by = y
              ba = a
            }
        }
      }
    }
    look(bx, by, ba, far, [[0, 0]], wide, Math.max(0.02, Math.min(0.05, bend / wide)))
    const fine = []
    for (const p of [-CELL / 2, 0, CELL / 2]) for (const q of [-CELL / 2, 0, CELL / 2]) fine.push([p, q])
    look(bx, by, ba, 0, fine, 2, 0.0125)
    return [bx, by, ba]
  }

  /** The exact place, from a start that is nearly right. Returns null when too few rays fit. */
  settle(start, guess, cov) {
    const { g, near, mx, my, nx, ny, weight, odds, px, py, pw, many } = this,
      p = [...start],
      prior = inverse(cov)
    let H,
      used,
      against,
      best = 1 // the variance of its best readings: what a look of weight 1 is worth
    for (let k = 0; k < many; k++) best = Math.min(best, pw[k])
    for (let round = 0; round < 12; round++) {
      const c = Math.cos(p[2]),
        s = Math.sin(p[2]),
        dx = guess[0] - p[0],
        dy = guess[1] - p[1],
        dt = wrap(guess[2] - p[2])
      let [xx, xy, xt, yy, yt, tt, bx, by, bt] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
      used = against = 0
      for (let k = 0; k < many; k++) {
        const u = c * px[k] - s * py[k],
          v = s * px[k] + c * py[k],
          X = p[0] + u,
          Y = p[1] + v,
          q = g.at(X, Y)
        if (q < 0) continue
        const o = near[q]
        const ex = o < 0 ? 1 : mx[o] - X,
          ey = o < 0 ? 1 : my[o] - Y,
          d = ex * ex + ey * ey
        if (d > GATE * GATE) {
          if (odds[q] < -0.6 && 4 * pw[k] < GATE * GATE) against++ // a poor reading may be that far off by itself
          continue
        }
        used++
        if (this.turned[o]) this.face(o)
        const sure = pw[k] + best / weight[o] + ROUGH * ROUGH,
          loose = LOOSE * LOOSE + 4 * sure
        if (nx[o] || ny[o]) {
          // Along the wall it may slide.
          const r = ex * nx[o] + ey * ny[o],
            jt = v * -nx[o] + u * ny[o],
            w = 1 / (ALIKE * sure * (1 + (r * r) / loose))
          xx += w * nx[o] * nx[o]
          xy += w * nx[o] * ny[o]
          xt += w * nx[o] * jt
          yy += w * ny[o] * ny[o]
          yt += w * ny[o] * jt
          tt += w * jt * jt
          bx += w * nx[o] * r
          by += w * ny[o] * r
          bt += w * jt * r
        } else {
          // The leg of a chair, or a corner: it has no side to slide along, and its middle is only about right.
          const w = 0.3 / (ALIKE * sure * (1 + d / loose))
          xx += w
          xt -= w * v
          yy += w
          yt += w * u
          tt += w * (u * u + v * v)
          bx += w * ex
          by += w * ey
          bt += w * (u * ey - v * ex)
        }
      }
      // Do all walls here run the same way? Then what they seem to say about the place along them is only the roughness of the map.
      const apart = Math.hypot(xx - yy, 2 * xy)
      if (xx + yy - apart < BARE * (xx + yy + apart)) {
        const a = Math.atan2(2 * xy, xx - yy) / 2, // across them
          ax = Math.cos(a),
          ay = Math.sin(a),
          all = (xx + yy + apart) / 2,
          t = ax * xt + ay * yt,
          b = ax * bx + ay * by
        ;[xx, xy, yy, xt, yt, bx, by] = [ax * ax * all, ax * ay * all, ay * ay * all, ax * t, ay * t, ax * b, ay * b]
      }
      H = [xx, xy, xt, yy, yt, tt].map((v, i) => v + prior[i])
      const pull = times(prior, [dx, dy, dt]),
        step = times(inverse(H), [bx + pull[0], by + pull[1], bt + pull[2]])
      p[0] += step[0]
      p[1] += step[1]
      p[2] += Math.max(-0.2, Math.min(0.2, step[2]))
      if (Math.abs(step[0]) + Math.abs(step[1]) < 2e-4 && Math.abs(step[2]) < 1e-4) break
    }
    // Most of what it sees has to fit. In the middle of a hall that may be next to nothing: then the wheels have to do.
    if (used < KNOWN * many || used < 1.5 * against) return null
    this.cov = inverse(H)
    return p
  }

  /** Draws a look into the map, from a place. */
  learn([x, y, a], { u, v, c, s }, scan, trust, grain) {
    const { g, odds, mx, my, weight, wall, wx, wy, hit } = this,
      ca = Math.cos(a),
      sa = Math.sin(a),
      met = []
    for (let k = 0; k < scan.length; k++) {
      const r = scan[k]
      if (r < 0) continue
      const ex = u[k] + c[k] * r,
        ey = v[k] + s[k] * r,
        t = trust ? trust[k] : 1
      let X = x + ca * ex - sa * ey,
        Y = y + sa * ex + ca * ey,
        q = g.at(X, Y)
      if (q < 0) continue
      const known = this.onWall(q, X, Y, (4 * grain * grain) / t)
      if (known) ({ q, x: X, y: Y } = known)
      if (!hit[q]) {
        hit[q] = 1
        met.push(q)
        // A reading that may as well belong to the next square says less about this one.
        odds[q] = Math.min(4, odds[q] + 0.9 * Math.min(1, (CELL / 2 / grain) * Math.sqrt(t)))
      }
      if (weight[q] >= FULL) continue
      weight[q] += t
      mx[q] += ((X - mx[q]) * t) / weight[q]
      my[q] += ((Y - my[q]) * t) / weight[q]
    }
    // Whatever a ray has flown through is free. It stops well before its end, because that may be nearer than it seemed.
    for (let k = (this.turn ^= 1); k < scan.length; k += 2) {
      const r = scan[k]
      if (r < 0) continue
      const sd = grain / Math.sqrt(trust ? trust[k] : 1),
        n = Math.floor((r - 0.03 - 2 * sd) / CELL),
        dx = (ca * c[k] - sa * s[k]) * CELL,
        dy = (sa * c[k] + ca * s[k]) * CELL
      let X = x + ca * u[k] - sa * v[k],
        Y = y + sa * u[k] + ca * v[k]
      for (let i = 0; i <= n; i++, X += dx, Y += dy) {
        const q = g.at(X, Y)
        if (q < 0 || hit[q]) continue
        hit[q] = 1
        met.push(q)
        odds[q] = Math.max(-2, odds[q] - 0.25)
        if (odds[q] < -0.5) weight[q] = 0
      }
    }
    // Only what has changed is drawn again, and once the robot knows its flat that is next to nothing.
    for (const q of met) {
      hit[q] = 0
      const is = odds[q] > 0.3 && weight[q] > 0
      if (is ? !wall[q] || (mx[q] - wx[q]) ** 2 + (my[q] - wy[q]) ** 2 > STIR * STIR : wall[q]) this.draw(q, is)
    }
  }

  // Which wall square a hit belongs to if not to the one it is in, and where that has it: { q, x, y }. A poor laser scatters the hits of a
  // wall over several squares. Those of a wall it knows go to that, or the wall would grow thicker and thicker, and in a thick wall every
  // place fits. They say how far away the wall is and nothing about where along it.
  onWall(q, x, y, far) {
    const { wall, near, mx, my, nx, ny } = this,
      o = near[q]
    if (wall[q] || o < 0) return null
    if (this.turned[o]) this.face(o)
    const dx = x - mx[o],
      dy = y - my[o],
      across = dx * nx[o] + dy * ny[o],
      along = dx * ny[o] - dy * nx[o]
    if ((!nx[o] && !ny[o]) || across * across > far || Math.abs(along) > CELL) return null
    return { q: o, x: mx[o] + across * nx[o], y: my[o] + across * ny[o] }
  }

  // A square has become a wall, is none any more, or its hits have moved. For which squares around is it now the nearest wall?
  draw(o, is) {
    const { g, wall, mx, my, wx, wy, near, off, turned } = this,
      w = g.nx,
      i = o % w,
      j = (o - i) / w
    wall[o] = is ? 1 : 0
    wx[o] = mx[o]
    wy[o] = my[o]
    for (let b = Math.max(0, j - REACH); b <= Math.min(g.ny - 1, j + REACH); b++)
      for (let a = Math.max(0, i - REACH); a <= Math.min(w - 1, i + REACH); a++) {
        const q = b * w + a,
          d = is ? this.away(a, b, o) : Infinity
        if (d < off[q] || (d === off[q] && near[q] === o)) this.belongs(q, o, d)
        else if (near[q] === o) {
          let best = Infinity,
            to = -1
          for (let y = Math.max(0, b - REACH); y <= Math.min(g.ny - 1, b + REACH); y++)
            for (let x = Math.max(0, a - REACH); x <= Math.min(w - 1, a + REACH); x++) {
              const p = y * w + x,
                e = wall[p] ? this.away(a, b, p) : Infinity
              if (e < best) {
                best = e
                to = p
              }
            }
          this.belongs(q, to, best)
        }
        if (Math.abs(a - i) < 3 && Math.abs(b - j) < 3) turned[q] = 1
      }
  }
  // From the middle of a square to the hits of a wall, squared.
  away(i, j, o) {
    const dx = this.g.x0 + (i + 0.5) * CELL - this.wx[o],
      dy = this.g.y0 + (j + 0.5) * CELL - this.wy[o]
    return dx * dx + dy * dy
  }
  belongs(q, o, d) {
    const k = 1 - d / (BLIND * BLIND)
    this.near[q] = o
    this.off[q] = d
    this.score[q] = k > 0 ? k * k : 0
  }

  // A wall faces across the line its neighbours are on, if they are on one.
  face(o) {
    const { g, wall, mx, my, nx, ny } = this
    let n = 0,
      ax = 0,
      ay = 0,
      xx = 0,
      xy = 0,
      yy = 0
    for (let b = -2; b <= 2; b++)
      for (let a = -2; a <= 2; a++) {
        const q = o + b * g.nx + a
        if (!wall[q]) continue
        const dx = mx[q] - mx[o],
          dy = my[q] - my[o]
        n++
        ax += dx
        ay += dy
        xx += dx * dx
        xy += dx * dy
        yy += dy * dy
      }
    this.turned[o] = nx[o] = ny[o] = 0
    if (n < 3) return
    xx -= (ax * ax) / n
    xy -= (ax * ay) / n
    yy -= (ay * ay) / n
    const apart = Math.hypot(xx - yy, 2 * xy)
    if (xx + yy - apart > 0.1 * (xx + yy + apart)) return
    const along = Math.atan2(2 * xy, xx - yy) / 2
    nx[o] = -Math.sin(along)
    ny[o] = Math.cos(along)
  }
}

// Symmetrical 3 x 3 matrices, as [xx, xy, xt, yy, yt, tt].
function inverse([a, b, c, d, e, f]) {
  const A = d * f - e * e,
    B = c * e - b * f,
    C = b * e - c * d,
    det = a * A + b * B + c * C
  return [A / det, B / det, C / det, (a * f - c * c) / det, (b * c - a * e) / det, (a * d - b * b) / det]
}
const times = ([a, b, c, d, e, f], [x, y, t]) => [a * x + b * y + c * t, b * x + d * y + e * t, c * x + e * y + f * t]
