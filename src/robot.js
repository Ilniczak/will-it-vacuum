// flatbot. It starts with an empty map, sees only what its lidar sees, and plans only on what it has mapped.
// As it comes it is told where it is; with { locate: 'scan' }, as on the front page, it finds its place itself, see slam.js.
// Room names come from the floor plan.
import { chores } from './chores.js'
import { CELL, LAST, distance, flood } from './grid.js'
import { FineMap } from './finemap.js'
import { FREE } from './map.js'
import { RAYS, SCAN_EVERY, STEP, V_MAX, Vacuum, W_MAX, wrap } from './vacuum.js'

export { STEP }
const SQUEEZE = 0.012, // the least room to steer it accepts on either side
  OFF = 8, // ticks it backs off for when it has run into something
  AROUND = 1, // metres of map it forgets when that has led it astray
  WORTH = 100, // squares it has seen and cannot get to make it push
  CUT = 400, // and as many to make it go there and look again
  // What it takes off its own radius when it has to get through a gap that is too narrow for it, in metres. First only some of the room to
  // steer. But a map is blurred, and then all gaps on it are narrower than they are; the last word has the laser on the way, or the bumper.
  SLIM = [0.007, 0.015, 0.03, 0.045, 0.06],
  PUSHES = 8, // times it does that to get to more floor
  PATIENCE = 25, // decisions without anything new before it gives up on a room, or on having a look around
  LONG = 60, // metres on which a robot that is not sure of its place has to
  LITTLE = 100, // squares clean something new (or see four times as much), or it gives up as well
  // Where it looks for its dock, in metres to the side of where that should be. Each time it does not end up right in front of it, or not
  // in it, is one try less.
  ASIDE = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 0]

const nearest = (squares, cost) => squares.reduce((a, b) => (cost[b] < (cost[a] ?? Infinity) ? b : a), -1)

export class Robot extends Vacuum {
  /**
   * @param options  those of Vacuum, and
   *   persist  how often it forgets what is around it and looks again before it gives up. As it comes, 10 for a robot that has to find its
   *            place itself, for its map may be wrong, and 0 for one that knows it
   */
  constructor(world, { persist, ...options } = {}) {
    super(world, options)
    const { n } = this.g
    Object.assign(this, {
      phase: 'undock',
      leg: 0,
      goal: null,
      room: null,
      errand: null,
      wait: 0,
      recoil: 0,
      recoilV: 0,
      aside: 0,
      wedged: 0
    })
    this.outcome = null // once it is done: 'docked', 'stuck' (it never got out of its dock) or 'stranded' (no way back to it)
    Object.assign(this, { jam: 0, idle: 0, news: 0, gain: 0, since: 0, until: Infinity, twice: false })
    this.persist = persist ?? (this.lost ? 10 : 0)
    Object.assign(this, { fresh: 0, misses: 0, spin: 0 })
    Object.assign(this, { girth: this.spec.radius, slim: 0, pushes: 0 })
    this.map = new FineMap(this.g, this.spec.radius, this.trust ? this.grain : 0)
    this.known = this.map.known
    this.clear = this.map.clear
    // Rows of squares it cleans to either side of its lane, which may also run between two of them: as many as the brush covers whole. With
    // one more there would be a gap between two lanes, and a map of squares would not show it.
    this.brush = (Math.floor((2 * this.spec.brush) / CELL + 1e-9) - 1) / 2
    this.skip = new Uint8Array(n) // dirt that is not worth another visit
    this.dull = new Uint8Array(n) // edges of the known world that showed nothing new from close by
    this.been = new Uint8Array(n)
    this.pass = new Uint8Array(n) // where its middle can go
    this.free = new Uint8Array(n) // where there is room to work: 2 in the middle of the square, 1 somewhere in it
    this.tries = new Uint8Array(n)
    this.jobs = [] // what it has planned for the room it is in
    this.mapped = new Set() // rooms
    this.finished = new Set()
    this.wallside = 0.023 // how far from a wall it drives along it
    this._look()
    this._leave()
  }

  // ---------- seeing ----------
  _look() {
    super._look(this.phase === 'explore' ? 2 : 6) // little is new once it has seen the whole flat
  }

  _think() {
    const { map, spec } = this
    map.survey()
    if (this.persist && map.gap(this.x, this.y) < spec.radius - 0.01) {
      map.stand(this.x, this.y, spec.radius - 0.01)
      map.survey()
    }
    this._judge()
  }

  // Where the robot may put its middle, judging by its own map.
  _judge() {
    const { g, map, known, clear, been, pass, free, girth: R } = this,
      off = CELL / 3,
      hi = g.i(this.x),
      hj = g.j(this.y)
    // If it stands in a tighter spot than it likes, it may leave it through others that are no tighter.
    const need = R + SQUEEZE,
      least = Math.max(R - 0.01, Math.min(need, map.gap(this.x, this.y) - 0.003))
    for (let c = 0; c < g.n; c++) {
      pass[c] = free[c] = 0
      if (known[c] !== FREE) continue
      const d = clear[c],
        i = c % g.nx,
        want = Math.abs(i - hi) + Math.abs((c - i) / g.nx - hj) < 7 ? least : need
      if (d >= want) {
        pass[c] = 1
        if (d >= need) free[c] = 2
      } else if (d >= want - off * 1.42) {
        // The middle of the square is too close to something, but perhaps not all of it.
        const x = g.x(c),
          y = g.y(c)
        for (let q = -off; q <= off && !pass[c]; q += off)
          for (let p = -off; p <= off; p += off) {
            const room = map.gap(x + p, y + q)
            if (room < want) continue
            pass[c] = 1
            if (room >= need) free[c] = 1
            break
          }
      }
      if (!pass[c] && been[c]) pass[c] = LAST // it got through once, but only just
    }
    pass[hj * g.nx + hi] = 1
  }

  _flood() {
    const R = this.girth
    return flood(this.g, this.pass, this.clear, this.g.at(this.x, this.y), { easy: R + 0.13, tight: R + 0.04 })
  }

  // The best place for the robot's middle within a square: the middle of a narrow gap, or beside a wall for `hug`.
  spot(c, hug = false) {
    const { g, map, girth: R } = this,
      x = g.x(c),
      y = g.y(c)
    if (this.clear[c] >= R + 0.08 || (!hug && this.clear[c] >= R + 0.045)) return [x, y]
    let best = null,
      score = -Infinity
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        const px = x + i * 0.01,
          py = y + j * 0.01,
          d = map.gap(px, py),
          s =
            (hug ? (d >= R + this.wallside ? -d : d - 1) : Math.min(d, R + 0.045)) -
            (Math.abs(i) + Math.abs(j)) * 0.0005
        if (s > score) {
          score = s
          best = [px, py]
        }
      }
    if (!hug) return best
    // The last millimetres to the wall count: the brush only just gets to the foot of it.
    const side = map.near(...best, R + 0.06),
      k = Math.max(-0.5, Math.min(1, (side.d - R - this.wallside) / side.d)),
      closer = [best[0] + (side.x - best[0]) * k, best[1] + (side.y - best[1]) * k]
    return side.d < R + 0.06 && map.gap(...closer) >= R + this.wallside - 0.001 ? closer : best
  }

  // The same line, but with more room wherever it comes too close to something. Only short stretches need a point in the middle:
  // longer ones have been checked by straight().
  clearly(points) {
    const { map, girth: R } = this,
      aside = ([x, y]) => {
        if (map.gap(x, y) >= R + 0.018) return [x, y]
        let best = [x, y],
          score = 0
        for (let j = -3; j <= 3; j++)
          for (let i = -3; i <= 3; i++) {
            const p = [x + i * 0.01, y + j * 0.01],
              s = Math.min(map.gap(...p), R + this.wallside) - Math.hypot(i, j) * 0.0005
            if (s > score) {
              score = s
              best = p
            }
          }
        return best
      },
      out = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = out.at(-1),
        [bx, by] = aside(points[i]),
        mid = [(ax + bx) / 2, (ay + by) / 2],
        l = Math.hypot(bx - ax, by - ay)
      if (l > 0.04 && l < 0.3 && map.gap(...mid) < R + 0.014) out.push(aside(mid))
      out.push([bx, by])
    }
    return out
  }

  // Can it drive straight from one point to another? The ends may be tight, the way between them no tighter.
  straight([ax, ay], [bx, by], least = 0.045) {
    const { g, map, known, girth: R } = this,
      n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.015),
      need = Math.max(R + 0.01, Math.min(R + least, map.gap(ax, ay) - 0.003, map.gap(bx, by) - 0.003))
    for (let s = 1; s < n; s++) {
      const x = ax + ((bx - ax) * s) / n,
        y = ay + ((by - ay) * s) / n,
        c = g.at(x, y)
      if (known[c] !== FREE || (this.clear[c] < need + CELL && map.gap(x, y) < need)) return false
    }
    return true
  }

  // Is there still room for the whole of a line, by the latest survey?
  fits(points) {
    return points.every((p, i) => !i || this.straight(points[i - 1], p, 0))
  }

  // Way points from here to a square: straight lines wherever they are safe.
  _route(f, cell) {
    const cells = []
    for (let c = cell; c >= 0; c = f.from[c]) cells.push(c)
    cells.reverse()
    const spots = cells.map((c) => this.spot(c)),
      out = [],
      last = spots.length - 1
    spots[0] = [this.x, this.y]
    for (let i = 0; i < last;) {
      let j = i + 1
      for (const far of [80, 55, 40, 28, 20, 14, 10, 7, 5, 3, 2]) {
        const k = Math.min(last, i + far)
        if (k > i + 1 && this.straight(spots[i], spots[k])) {
          j = k
          break
        }
      }
      out.push(spots[j])
      i = j
    }
    return out.length ? this.clearly([spots[0], ...out]).slice(1) : [spots[0]]
  }

  // ---------- deciding ----------
  // The nearest unknown floor worth a look, in one room or anywhere.
  _explore(f, room) {
    const { g, known: K, dull } = this,
      { nx, ny } = g,
      edge = new Uint8Array(g.n)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const c = j * nx + i
        if (K[c] === FREE && !dull[c] && (!K[c - 1] || !K[c + 1] || !K[c - nx] || !K[c + nx])) edge[c] = 1
      }
    let best = null
    for (let c = 0; c < g.n; c++) {
      if (edge[c] !== 1) continue
      const group = [c]
      edge[c] = 2
      for (let k = 0; k < group.length; k++) {
        const q = group[k]
        for (const o of [-1, 1, -nx, nx, -nx - 1, -nx + 1, nx - 1, nx + 1])
          if (edge[q + o] === 1) {
            edge[q + o] = 2
            group.push(q + o)
          }
      }
      if (group.length < (room === undefined && this.phase !== 'explore' ? 7 : 14)) continue
      if (room !== undefined && group.filter((q) => this.roomOf[q] === room).length < group.length / 2) continue
      let cell = -1,
        cost = Infinity
      for (let k = 0; k < group.length; k += 3) {
        const q = group[k],
          n = f.cost[q] < Infinity ? q : this._beside(f, q, 6)
        if (n >= 0 && f.cost[n] < cost) {
          cost = f.cost[n]
          cell = n
        }
      }
      if (cell < 0) continue
      const score = cost - Math.min(group.length, 60) * 0.03
      if (!best || score < best.score) best = { score, cell, group }
    }
    if (!best) return false
    this.goal = { kind: 'frontier', group: best.group }
    this._follow(this._route(f, best.cell))
    return true
  }

  // The nearest square it can get to within R squares of another one.
  _beside(f, c, R) {
    const g = this.g,
      ci = c % g.nx,
      cj = (c - ci) / g.nx
    let best = -1,
      bd = Infinity
    for (let j = Math.max(0, cj - R); j <= Math.min(g.ny - 1, cj + R); j++)
      for (let i = Math.max(0, ci - R); i <= Math.min(g.nx - 1, ci + R); i++) {
        const n = j * g.nx + i,
          d = (i - ci) ** 2 + (j - cj) ** 2
        if (d <= R * R && d < bd && f.cost[n] < Infinity) {
          bd = d
          best = n
        }
      }
    return best
  }

  // Room by room, the nearest first, and in each one round over all that is left to do.
  _clean(f) {
    for (;;) {
      if (this.room !== null) {
        if (!this.mapped.has(this.room) && this._explore(f, this.room)) return true
        this.mapped.add(this.room)
        if (this._next(f)) return true
        this.jobs = chores(this, f, this.room).filter(({ points }) => this.fits(points))
        if (this.jobs.length) continue
        this.finished.add(this.room)
        this.room = null
      }
      let best = Infinity
      for (let c = 0; c < this.g.n; c++)
        if (
          f.cost[c] < best &&
          this.free[c] &&
          !this.covered[c] &&
          !this.skip[c] &&
          !this.finished.has(this.roomOf[c])
        ) {
          best = f.cost[c]
          this.room = this.roomOf[c]
        }
      if (this.room === null) return false
    }
  }

  // Drops jobs that have been done in passing.
  _tidy() {
    const dirty = ({ cells }) => cells.filter((c) => !this.covered[c] && !this.skip[c]).length
    while (this.jobs.length && dirty(this.jobs[0]) < Math.max(6, this.jobs[0].cells.length * 0.3)) this.jobs.shift()
  }

  // The next job, if it begins within sight. Then there is nothing to think about.
  _straightOn() {
    this._tidy()
    if (!this.jobs.length) return false
    const { kind, points, cells } = this.jobs[0],
      here = [this.x, this.y]
    if (Math.hypot(points[0][0] - this.x, points[0][1] - this.y) > 2) return false
    if (!this.straight(here, points[0]) || !this.fits(points)) return false
    this.jobs.shift()
    this.goal = { kind, cells }
    this._follow(points)
    return true
  }

  _next(f) {
    for (this._tidy(); this.jobs.length; this._tidy()) {
      const { kind, points, cells } = this.jobs.shift()
      if (!this.fits(points)) return !(this.jobs = []) // planned on an older map
      for (const line of [points, points.toReversed()]) {
        const start = this._beside(f, this.g.at(...line[0]), 2)
        if (start < 0) continue
        // Straight to the beginning of the line, if there is room, or by way of the square next to it.
        const way = [[this.x, this.y], ...this._route(f, start)],
          joint = [way.length - 2, way.length - 1].find((k) => this.straight(way[k], line[0], 0))
        if (joint === undefined) continue
        this.goal = { kind, cells }
        this._follow([...way.slice(1, joint + 1), ...line])
        return true
      }
      // The map has changed since this was planned. The next plan will know, but it should not go on for ever.
      for (const c of cells) if (++this.tries[c] > 3) this.skip[c] = 1
    }
    return false
  }

  // ---------- going places ----------
  // Straight out of the dock, as far as there is room.
  _leave() {
    const { x, y, th } = this.home,
      d = Math.min(0.4, this.map.ahead(x, y, th, this.spec.radius) - 0.03)
    this._follow(d > 0.03 ? [[x + Math.cos(th) * d, y + Math.sin(th) * d]] : [])
  }

  // To a point straight in front of the dock, from which it can back in. The farther out, the better it can line up. There has to be
  // room, unless this is where it came out.
  _return(f) {
    const { x, y, th } = this.berth,
      cos = Math.cos(th),
      sin = Math.sin(th)
    for (const side of this.searching ? ASIDE.slice(this.misses) : [0])
      for (let d = 0.4; d > 0.04; d -= 0.05) {
        const p = [x + cos * d - sin * side, y + sin * d + cos * side],
          c = this.g.at(...p)
        if (!(f.cost[c] < Infinity) || !(this.been[c] || this.straight(this.spot(c), p, 0))) continue
        this.goal = { kind: 'home' }
        this._follow([...this._route(f, c), p])
        return true
      }
    return false
  }

  /** Send the robot to a point. Returns false when its own map has no way there yet. */
  sendTo(x, y) {
    if (this.phase === 'undock') return false
    this._think()
    const f = this._flood(),
      n = this.g.at(x, y),
      c = n < 0 ? -1 : f.cost[n] < Infinity ? n : this._beside(f, n, 8)
    if (c < 0) return false
    const { phase, errand } = this
    this.errand = {
      x: this.g.x(c),
      y: this.g.y(c),
      back: phase === 'errand' ? errand.back : phase === 'dock' || phase === 'done' ? 'return' : phase
    }
    this.phase = 'errand'
    this.goal = { kind: 'errand' }
    this.outcome = null
    this.wait = 0
    this._follow(this._route(f, c))
    return true
  }

  /** Send the robot to the roomiest known spot of a room. */
  sendToRoom(room) {
    if (this.phase === 'undock') return false
    this._think()
    const f = this._flood(),
      g = this.g
    let best = -1
    for (let c = 0; c < g.n; c++)
      if (this.roomOf[c] === room && f.cost[c] < Infinity && (best < 0 || this.clear[c] > this.clear[best])) best = c
    return best >= 0 && this.sendTo(g.x(best), g.y(best))
  }

  _follow(path) {
    this.path = path
    this.leg = 0
    this.from = [this.x, this.y]
    this.jam = 0
    // Nothing should take much longer than the way is long.
    let l = 0,
      [x, y] = [this.x, this.y]
    for (const [px, py] of path) {
      l += Math.hypot(px - x, py - y)
      ;[x, y] = [px, py]
    }
    this.until = this.time + 15 + (4 * l) / V_MAX + path.length
  }

  _decide() {
    this.girth = this.spec.radius
    if (this.phase === 'clean' && this._straightOn()) return
    const push = this.goal?.kind === 'push' && this.goal
    this.goal = null
    this.path = []
    // No news for a long time means that something does not work out. Then it looks around again, if it is of that kind, and in the end it
    // rather goes home than try for ever.
    const news = this.map.found + this.swept
    this.idle = news > this.news + 2 ? 0 : this.idle + 1
    this.news = news
    // Whoever is not sure of his place sees something new round every corner, even if it is only the noise of the laser. So he also stops
    // once a long way has hardly brought anything.
    const gain = this.swept + this.map.found / 4
    if (gain > this.gain + LITTLE) Object.assign(this, { gain, since: this.rolled })
    this._think()
    const f = this._flood()
    if (this.phase === 'explore' && (this._enough() || !this._explore(f))) this._enter('clean')
    if (this.phase === 'clean') {
      if (this.idle > PATIENCE && this.fresh < this.persist / 2) return this._lookAgain()
      if (push && this._cutOff(f, push)) return
      // That something does not work out says something about this room, but nothing about the others.
      const stop = this._enough() && !this._leaveIt()
      if (stop || !(this._clean(f) || this._explore(f) || this._again(f) || this._cutOff(f))) this._enter('return')
    }
    if (this.phase === 'return' && (this.idle > PATIENCE || !this._home(f)) && !this._afresh()) this._end()
  }
  // Done with this room, however it looks.
  _leaveIt() {
    if (this.room === null) return false
    this.finished.add(this.room)
    this.jobs = []
    this.room = null
    this._enter('clean')
    return true
  }
  // One more look into every room: from elsewhere the robot may have seen floor it did not know of.
  _again(f) {
    if (this.twice) return false
    this.twice = true
    this.finished.clear()
    return this._clean(f)
  }
  // It has seen floor it cannot get to. Perhaps it is too wide for the way there, but perhaps somebody only stands in the door, or the map
  // is wrong. So before it goes home it goes there, as far as it can, and looks again. If that does not help it tries to get through all
  // the same, and if that does not work out either it has another look. A robot that knows its place has no need to look, nor has any for a
  // small corner. `push` it was already on its way through when something came up: then it goes on with that, or not at all.
  _cutOff(f, push = null) {
    const { g, known, covered, finished, roomOf } = this,
      reach = f.cost.map((v) => v < Infinity),
      apart = distance(g, reach),
      there = []
    for (let c = 0; c < g.n; c++)
      if (known[c] === FREE && !covered[c] && apart[c] >= 0.5) {
        there.push(c)
        finished.delete(roomOf[c])
      }
    if (there.length < WORTH) return false
    const look = there.length >= CUT && this.fresh < this.persist / 3
    if (push && Math.hypot(this.x - push.x, this.y - push.y) > 0.1) this.slim-- // it got somewhere, so the same will do
    if ((this.fresh || !look) && this.pushes < PUSHES && this._push((f) => this._through(f, there))) return true
    if (push || !look) return false
    // The way of something that fits everywhere, as far as the robot can follow it.
    const { cost, from } = flood(
      g,
      known.map((k) => k === FREE),
      this.clear,
      g.at(this.x, this.y)
    )
    let to = nearest(there, cost)
    while (to >= 0 && !reach[to]) to = from[to]
    if (to < 0) return false
    this.goal = { kind: 'look' }
    this._follow(this._route(f, to))
    return true
  }
  // To the nearest place behind the gap where there is room again.
  _through(f, there) {
    const open = there.filter((c) => f.cost[c] < Infinity),
      to = nearest(
        open.filter((c) => this.clear[c] >= this.girth + SQUEEZE),
        f.cost
      )
    if (open.length < WORTH || to < 0) return false
    this.pushes++
    this.goal = { kind: 'push', x: this.x, y: this.y }
    this._follow(this._route(f, to))
    return true
  }
  // Sets off through a gap that is too narrow on its map: `go` is asked for a way for a robot a little smaller, and then smaller again. What
  // has been tried in vain is not tried again before it has had another look, except on the way home. The map of a robot that knows its
  // place is as good as true.
  _push(go) {
    while (this.slim < (this.persist ? SLIM.length : 1)) {
      this.girth = this.spec.radius - SLIM[this.slim++]
      this._judge()
      if (go(this._flood())) return true
    }
    this.girth = this.spec.radius
    this._judge()
    return false
  }
  _home(f) {
    if (!this._return(f)) return this._push((f) => this._return(f))
    this.slim = 0
    return true
  }
  // Its map has no way home. A map can be wrong: then it looks again and goes back to work, for it may have stopped only because of that.
  // Returns false when it has done so too often.
  _afresh() {
    if (this.fresh >= this.persist) return false
    this.finished.clear()
    this._lookAgain()
    return true
  }
  // Forgets what is around it, for somebody may have moved, and turns once to see it afresh.
  _lookAgain() {
    this.fresh++
    this._enter('clean')
    this.map.forget(this.x, this.y, AROUND)
    for (let c = 0; c < this.g.n; c++)
      if (Math.hypot(this.g.x(c) - this.x, this.g.y(c) - this.y) < AROUND)
        this.skip[c] = this.dull[c] = this.tries[c] = 0
    this.jobs = []
    this.path = []
    this.spin = 2 * Math.PI
  }
  _enough() {
    return this.idle > PATIENCE || (this.lost && this.rolled - this.since > LONG)
  }
  _enter(phase) {
    this.phase = phase
    this.idle = this.slim = 0
    this.since = this.rolled
  }
  _end() {
    const { x, y } = this.home
    this.phase = 'done'
    this.v = this.w = 0
    const there = this.lost ? this.charging : Math.hypot(this.x - x, this.y - y) <= 0.05
    this.outcome = !there ? 'stranded' : this.travelled > 0.1 ? 'docked' : 'stuck'
  }

  // At the end of a way: what has it brought?
  _arrive() {
    const { g, goal } = this
    this.v = this.w = 0
    if (this.phase === 'undock') this.phase = 'explore'
    else if (this.phase === 'errand') {
      if ((this.wait += STEP) <= 1.5) return
      this.phase = this.errand.back
      this.errand = null
      this.idle = 0
    } else if (goal?.kind === 'home') {
      // From here it sees its dock, and that may not be where the map has it. Too far to one side it could not steer that out on its way in.
      if (!this.lost || (!this.searching && Math.abs(this.docking.side) < 0.03) || ++this.misses >= ASIDE.length) {
        this.phase = 'dock'
        return
      }
    } else if (goal?.kind === 'look') return this._lookAgain()
    else if (goal?.kind === 'push') {
      this.goal = null // it is through
      this.slim = 0
    } else this._tick(goal)
    this._decide()
  }

  // Strikes a goal off the list, or what of it is near the place where it went wrong. Otherwise it would be the next one again.
  _tick(goal, wrong) {
    const { g, skip, dull, tries, covered } = this,
      near = (c, [x, y], d) => Math.hypot(g.x(c) - x, g.y(c) - y) < d
    if (goal?.cells) {
      for (const c of goal.cells) if (!covered[c] && (!wrong || near(c, wrong, 0.35)) && ++tries[c] > 1) skip[c] = 1
    } else if (goal?.kind === 'frontier') {
      const seen = goal.group.filter((c) => near(c, [this.x, this.y], 0.45))
      for (const c of seen.length ? seen : goal.group) dull[c] = 1
    }
  }

  // ---------- moving ----------
  step() {
    if (this.phase === 'done') {
      this.v = this.w = 0
      return
    }
    this.time += STEP
    this.tick++
    if (this.tick % SCAN_EVERY === 0) {
      this._look()
      if (!this.recoil && this.tick % (SCAN_EVERY * 3) === 0) this._watch()
    }
    if (this.recoil) this._back()
    else if (this.spin > 0) this._turn()
    else if (this.phase === 'dock') this._dock()
    else if (this.leg >= this.path.length) this._arrive()
    else if (this.time > this.until || this.jam > 12) this._giveUp()
    else this._drive()
    this._sweep()
  }

  _giveUp() {
    this.jam = 0
    if (this.phase === 'undock') this.path = []
    else if (this.phase === 'errand') {
      if (!this.sendTo(this.errand.x, this.errand.y) || ++this.idle > 3) this.path = []
    } else {
      this._tick(this.goal, [this.x, this.y])
      this._replan()
    }
  }
  _replan() {
    this.jobs = []
    this._decide()
  }

  // New information can make the current plan pointless or impossible.
  _watch() {
    const { g, goal, known: K } = this,
      { nx } = g
    if (goal?.kind === 'frontier') {
      let open = 0
      for (const c of goal.group) if (K[c] === FREE && (!K[c - 1] || !K[c + 1] || !K[c - nx] || !K[c + nx])) open++
      if (open < goal.group.length * 0.25) return this._decide()
    }
    if (!goal || this.leg >= this.path.length) return
    // Has something turned out to be nearer to the way than it was thought to be when it was planned?
    const { map, spec } = this,
      least = Math.min(this.girth + 0.006, map.near(this.x, this.y, spec.radius + 0.01).d - 0.001)
    let [px, py] = [this.x, this.y],
      ahead = 0
    for (let i = this.leg; i < this.path.length && ahead < 0.8; i++) {
      const [qx, qy] = this.path[i],
        l = Math.hypot(qx - px, qy - py)
      for (let s = CELL / 2; s < l && ahead + s < 0.8; s += CELL / 2) {
        const at = [px + ((qx - px) * s) / l, py + ((qy - py) * s) / l]
        const { d } = map.near(...at, least + 0.001)
        if (d >= least || d > map.gap(...at) - 0.002) continue
        if (this._mend()) return
        if (this.phase === 'errand') {
          if (!this.sendTo(this.errand.x, this.errand.y)) this.path = []
          return
        }
        if (goal.cells) this._tick(goal, at)
        return this._replan()
      }
      ahead += l
      ;[px, py] = [qx, qy]
    }
  }

  // A thing a few millimetres nearer than it seemed is no reason for a new plan: shift the line a little, if that is enough.
  _mend() {
    this.map.survey()
    const rest = this.clearly([[this.x, this.y], ...this.path.slice(this.leg)])
    if (!this.fits(rest)) return false
    this.path = rest.slice(1)
    this.leg = 0
    this.from = rest[0]
    return true
  }

  _drive() {
    const { path, spec, map } = this,
      last = this.leg === path.length - 1,
      tight = this.clear[this.g.at(this.x, this.y)] < spec.radius + 0.06,
      [ax, ay] = this.from,
      [bx, by] = path[this.leg],
      l = Math.hypot(bx - ax, by - ay) || 1e-6,
      ux = (bx - ax) / l,
      uy = (by - ay) / l,
      gone = (this.x - ax) * ux + (this.y - ay) * uy,
      left = l - gone
    if (left < (last || tight ? 0.012 : 0.03)) {
      this.leg++
      this.from = [bx, by]
      if (!last) this._drive()
      return
    }
    // Aim at the line rather than at its end, a little way ahead: that keeps it on the line.
    const along = Math.min(l, gone + 0.1)
    let err = wrap(Math.atan2(ay + uy * along - this.y, ax + ux * along - this.x) - this.th)
    // Stop first, then turn on the spot: whoever turns while rolling ends up beside the way.
    if (Math.abs(err) > 0.45) return this._move(0, this.v > 0.02 ? 0 : Math.max(-W_MAX, Math.min(W_MAX, err * 6)))
    // Something is about to brush past on one side: turn away until it no longer comes closer.
    const side = map.near(this.x, this.y, spec.radius + 0.012),
      close = spec.radius + 0.012 - side.d
    if (close > 0) {
      const to = wrap(Math.atan2(side.y - this.y, side.x - this.x) - this.th)
      if (Math.abs(to) > 0.6) err -= Math.sign(to) * Math.max(0, 1.75 - Math.abs(to)) * Math.min(1, close / 0.008)
    }
    let v = left * 2 + 0.03
    if (!last) {
      const [nx, ny] = path[this.leg + 1],
        bend = Math.abs(wrap(Math.atan2(ny - by, nx - bx) - Math.atan2(uy, ux)))
      v = left * 1.8 + V_MAX * Math.max(0.08, 1 - bend * (tight ? 1.2 : 0.8))
    }
    v = Math.min(V_MAX, v) * Math.max(0.2, 1 - Math.abs(err) * 1.6)
    if (close > 0) v = Math.min(v, Math.max(0.06, 0.25 - close * 18))
    // Never faster than it can stop before the next thing.
    const room = map.ahead(this.x, this.y, this.th, spec.radius) - 0.004
    if (room < 0.25) v = Math.min(v, Math.sqrt(Math.max(0, room) * 1.6))
    if (v < 0.01) {
      v = 0
      this.jam++
    } else this.jam = 0
    this._move(v, Math.max(-W_MAX, Math.min(W_MAX, err * 6)))
  }

  // Once round on the spot.
  _turn() {
    this.spin -= Math.abs(this.w) * STEP
    if (this.spin > 0) return this._move(0, this.v > 0.02 ? 0 : 1.5)
    this._move(0, 0)
    this._decide()
  }

  // Backwards into the dock, steering out what is left of the error.
  _dock() {
    const { back, side, want } = this.docking,
      off = wrap(want + Math.max(-0.2, Math.min(0.2, side * 4)) - this.th)
    if (Math.abs(off) > 0.05 && back > 0.15) return this._move(0, Math.max(-1.6, Math.min(1.6, off * 5)))
    if (back < 0.004) return this._arrived()
    this._move(-Math.min(0.12, back * 2 + 0.02), off * 4)
  }

  // In the dock, if the contacts say so. If not, once more from the front.
  _arrived() {
    if (!this.lost || this.charging || !this.persist || ++this.misses >= ASIDE.length) return this._end()
    this.phase = 'return'
    this._decide()
  }

  // Off whatever it has run into first, think later. If there is something right behind it as well, it turns a quarter and tries that way.
  _back() {
    if (this.aside > 0) {
      this.aside -= 1.5 * STEP
      return super._move(0, 1.5)
    }
    if (super._move(this.recoilV, 0)) this.recoil--
    else if (this.recoil > OFF / 2 && ++this.wedged < 4) Object.assign(this, { recoil: OFF, aside: Math.PI / 2 })
    else this.recoil = 0
    if (this.recoil) return
    this.v = this.wedged = 0
    if (this.phase === 'undock') this.path = []
    else if (this.phase === 'errand') this._giveUp()
    else this._replan()
  }

  _move(v, w) {
    const { g, been, x, y } = this
    if (super._move(v, w)) {
      been[g.at(this.x, this.y)] = been[g.at(x, this.y)] = 1 // the second one makes sure that the trail has no diagonal steps
      return true
    }
    const s = v < 0 ? -1 : 1,
      dx = s * Math.cos(this.th),
      dy = s * Math.sin(this.th)
    this.map.touch(x, y, Math.atan2(dy, dx))
    // Having been here does not mean that it can go on from here.
    for (let k = 0; k <= 3; k++)
      for (const side of [-1, 0, 1]) been[g.at(x + (dx * k - dy * side) * CELL, y + (dy * k + dx * side) * CELL)] = 0
    if (this.phase === 'dock') this.phase = 'return' // but not for ever: `idle` goes on counting
    this.recoil = OFF
    this.recoilV = -0.12 * s
    return false
  }
}
