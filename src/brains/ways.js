// Where a robot can drive, judging by nothing but its own map. goTo(), dirty() and dock() in pilot.js all ask here.
import { CELL, LAST, flood } from '../grid.js'
import { FREE } from '../map.js'
import { wrap } from '../vacuum.js'

const SPARE = 0.02, // metres it needs on either side to steer
  EASY = 0.045, // metres it likes to have there
  LESS = 0.01, // metres that a map may be wrong by when there is no other way out
  BESIDE = 0.023, // metres it leaves when it cleans along a wall
  FRESH = 20, // ticks a picture of the walls stays good for while the map still grows
  OLD = 100, // and once it does not: walls do not walk away
  TURN = 0.13, // metres it could have driven in the time a turn of one radian takes
  EDGE = 1, // metres of detour that open floor is worth: along walls it is slow, so that can wait
  CRUMB = 4, // squares: a dirty patch smaller than a hand is not worth a stop
  PER_METRE = 6, // and so many more for every metre of the way there
  HEAP = 40, // that many are worth any way
  LOOSE = 7, // squares around it where it may squeeze its way out
  TRIES = 2, // times it may get stuck on its own track before that is no way any more
  NEAR = 0.3, // metres from a place that still count as being there
  LINE = 40 // squares it cleans in one go at most

// Steps to all places in a square, the nearest first. Brains ask for the same square again and again.
const squares = new Map()
function around(off) {
  if (squares.has(off)) return squares.get(off)
  const n = Math.floor(off / 0.01 + 1e-9),
    out = []
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) out.push([i / 100, j / 100])
  out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  squares.set(off, out)
  return out
}

export class Ways {
  constructor(body) {
    const { n } = body.g
    this.body = body
    this.been = new Uint8Array(n) // where its middle has been: it can always go back there
    this.shut = new Uint8Array(n) // how often it got stuck there
    this.given = new Uint8Array(n) // dirty squares it has tried to reach and could not
    this.free = new Uint8Array(n)
    this.drawn = -Infinity
  }

  /** Call after every move, with the place it started from. */
  walked(x, y) {
    const { g, x: nx, y: ny } = this.body
    this.been[g.at(nx, ny)] = 1
    if (g.i(x) !== g.i(nx) && g.j(y) !== g.j(ny)) this.been[g.at(x, ny)] = 1 // no diagonal gaps in the track
  }

  /** Something is in the way in this direction, although the map had room for it. It will look for another way. */
  blocked(th) {
    const { g, x, y } = this.body
    for (const d of [CELL, 2 * CELL]) this.shut[g.at(x + Math.cos(th) * d, y + Math.sin(th) * d)]++
    this.drawn = -Infinity
  }

  // Squares its middle may be in: floor it has seen, with enough room around it.
  _draw() {
    const { g, map, spec, tick } = this.body
    if (tick - this.drawn < (map.found === this.found ? OLD : FRESH)) return
    this.drawn = tick
    this.found = map.found
    this.around = null
    map.survey()
    for (let c = 0; c < g.n; c++) this.free[c] = !this.shut[c] && this._fits(c, spec.radius + SPARE) ? 1 : 0
  }

  // Floor with this much room for its middle. The very middle of a square may be too close to something while the rest of it is not.
  _fits(c, need) {
    const { map } = this.body,
      room = map.clear[c]
    return map.known[c] === FREE && (room >= need || (room >= need - 0.028 && map.gap(...this._middle(c)) >= need))
  }

  // The place within a square that `score`, given the room there, likes best.
  _within(c, score) {
    const { g, map } = this.body
    let best = null,
      top = -Infinity
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        const x = g.x(c) + i * 0.01,
          y = g.y(c) + j * 0.01,
          s = score(map.gap(x, y)) - (Math.abs(i) + Math.abs(j)) * 0.0005
        if (s <= top) continue
        top = s
        best = [x, y]
      }
    return best
  }

  // Where to drive through a square: the middle of a narrow gap.
  _middle(c) {
    const { g, map, spec } = this.body,
      easy = spec.radius + EASY
    return map.clear[c] >= easy ? [g.x(c), g.y(c)] : this._within(c, (gap) => Math.min(gap, easy))
  }

  // Where to stand in it to clean: right beside the wall, if there is one.
  _beside(c) {
    const { g, map, spec } = this.body,
      near = spec.radius + BESIDE
    return map.clear[c] >= near + 0.06 ? [g.x(c), g.y(c)] : this._within(c, (gap) => (gap >= near ? -gap : gap - 1))
  }

  // Can it drive straight from one place to another with this much room for its middle?
  _straight([ax, ay], [bx, by], need) {
    const { g, map } = this.body,
      n = Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL / 2))
    for (let s = 1; s < n; s++) {
      const x = ax + ((bx - ax) * s) / n,
        y = ay + ((by - ay) * s) / n,
        c = g.at(x, y)
      if ((map.known[c] !== FREE && !this.been[c]) || (map.clear[c] < need + CELL && map.gap(x, y) < need)) return false
    }
    return true
  }

  // Leaves only the corners of a way. Its ends may be tight; what lies between them has to be no tighter.
  _tighten(spots) {
    const { map, spec } = this.body,
      R = spec.radius,
      last = spots.length - 1,
      room = (p) => map.gap(...p) - 0.008,
      out = [spots[0]]
    for (let i = 0; i < last;) {
      let j = Math.min(last, i + 80)
      for (; j > i + 1; j = i + Math.ceil((j - i) * 0.7) - 1)
        if (this._straight(spots[i], spots[j], Math.max(R + 0.01, Math.min(R + EASY, room(spots[i]), room(spots[j])))))
          break
      i = Math.max(j, i + 1)
      out.push(spots[i])
    }
    return out
  }

  // The ways from where it stands to everywhere else: { here, cost, from }, as flood() in grid.js gives them. Its own track is a way
  // too, if there is no better one. A robot that has nosed up to a wall stands where it would never choose to go; it may also leave
  // over squares close by that are as tight as its own, but no tighter. If it is `caught`, it even tries again where it got stuck: it
  // did get in, so there must be a way out. One that is not sure of its place also tries where its map is a little too narrow.
  _around(caught = false) {
    this._draw()
    const { g, map, spec, x, y, lost } = this.body,
      { been, shut } = this,
      here = g.at(x, y),
      R = spec.radius,
      most = caught ? 4 * TRIES : TRIES
    if (!caught && this.around?.here === here) return this.around // brains often ask twice in one place
    const pass = this.free.map((f, c) => f || (been[c] && shut[c] < most ? LAST : 0))
    const blurred = caught && lost
    if (blurred || !this.free[here]) {
      const need = Math.min(map.gap(x, y), blurred ? R - LESS : R + SPARE) - 0.005
      for (let j = -LOOSE; j <= LOOSE; j++)
        for (let i = -LOOSE; i <= LOOSE; i++) {
          const c = here + j * g.nx + i
          if (!pass[c] && shut[c] < most && this._fits(c, need)) pass[c] = LAST
        }
    }
    const around = { here, ...flood(g, pass, map.clear, here, { easy: R + 0.13, tight: R + 0.04 }) }
    if (!caught) this.around = around
    return around
  }

  /** Way points to a place, or null when it knows no way. The last one is as near to it as the robot fits. */
  to(x, y) {
    return this._way(this._around(), x, y) ?? this._way(this._around(true), x, y)
  }

  _way({ cost, from }, x, y) {
    const { g, map, spec, x: x0, y: y0 } = this.body,
      n = Math.ceil(NEAR / CELL)
    let goal = -1,
      best = NEAR
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const c = g.at(x + i * CELL, y + j * CELL),
          d = Math.hypot(i, j) * CELL
        if (this.free[c] && cost[c] < Infinity && d < best) {
          best = d
          goal = c
        }
      }
    if (goal < 0) return null
    const spots = []
    for (let c = goal; from[c] >= 0; c = from[c]) spots.unshift(this._middle(c))
    if (best < CELL && map.gap(x, y) >= spec.radius + SPARE) spots.splice(-1, 1, [x, y])
    return this._tighten([[x0, y0], ...spots]).slice(1)
  }

  /** Does the map still show the straight line between two way points as free, or at least no tighter than they are? */
  open(from, to) {
    this._draw()
    const { map, spec } = this.body
    if (this._straight(from, to, Math.min(spec.radius, map.gap(...from) - 0.005, map.gap(...to) - 0.005))) return true
    this.drawn = -Infinity
    return false
  }

  /** The place nearest to this one where it fits, at most `off` metres away to either side, or null. Floor it has not seen does not count. */
  stand(x, y, off) {
    this._draw()
    const { g, map, spec } = this.body,
      need = spec.radius + SPARE,
      fits = (x, y) => {
        const c = g.at(x, y)
        return c >= 0 && map.known[c] === FREE && !this.shut[c] && map.gap(x, y) >= need
      }
    if (fits(x, y)) return [x, y]
    if (map.gap(x, y) + off * Math.SQRT2 < need) return null
    for (const [dx, dy] of around(off)) if (fits(x + dx, y + dy)) return [x + dx, y + dy]
    return null
  }

  /** Can it drive straight from one place to another, by its map? */
  clear(from, to) {
    this._draw()
    return this._straight(from, to, this.body.spec.radius + SPARE / 2)
  }

  /** Where to stand to clean the nearest dirty floor, in one room or anywhere, or null when all it can reach is clean. */
  dirty(room = null) {
    return this._dirty(this._around(), room) ?? this._dirty(this._around(true), room)
  }

  _dirty({ cost }, room) {
    const { g, x, y, th, spec, map, covered, roomOf } = this.body,
      { free, given } = this,
      { nx } = g,
      R = Math.ceil(spec.brush / CELL),
      size = new Uint8Array(g.n),
      wanted = (c) => !covered[c] && !given[c] && map.known[c] === FREE,
      inside = (c) => free[c] && (room === null || roomOf[c] === room)
    // Is the patch this square belongs to big enough for a trip this long?
    const worthIt = (s, cost) => {
      const least = Math.min(HEAP, CRUMB + PER_METRE * cost)
      if (!size[s]) {
        const patch = [s]
        for (let k = 0; k < patch.length && patch.length < HEAP; k++)
          for (const o of [-1, 1, -nx, nx])
            if (wanted(patch[k] + o) && !patch.includes(patch[k] + o)) patch.push(patch[k] + o)
        for (const c of patch) size[c] = patch.length
      }
      return size[s] >= least
    }
    // Dirt right next to a wall: the middle of the robot cannot get there, but its brush can.
    const reaches = (c, cost) => {
      if (wanted(c)) return worthIt(c, cost)
      if (free[c - 1] && free[c + 1] && free[c - nx] && free[c + nx]) return false
      let from
      for (let j = -R; j <= R; j++)
        for (let i = -R; i <= R; i++) {
          const n = c + j * nx + i
          if (free[n] || !wanted(n)) continue
          from ??= this._beside(c)
          if (Math.hypot(g.x(n) - from[0], g.y(n) - from[1]) <= spec.brush && worthIt(n, cost)) return true
        }
      return false
    }
    let least = Infinity,
      spot = -1
    for (let c = 0; c < g.n; c++) {
      if (cost[c] >= least || !inside(c)) continue
      const turn = Math.abs(wrap(Math.atan2(g.y(c) - y, g.x(c) - x) - th)),
        edge = !wanted(c) || map.clear[c] < spec.radius + EASY,
        k = cost[c] + TURN * turn + (edge ? EDGE : 0)
      if (k >= least || !reaches(c, cost[c])) continue
      least = k
      spot = c
    }
    if (spot < 0) return null
    if (Math.hypot(g.x(spot) - x, g.y(spot) - y) > spec.brush + 2 * CELL) return this._beside(spot)
    // It stands right next to it. Then take the longest straight line of dirty floor from there in one go: along a wall there would
    // be a stop every few centimetres otherwise.
    let end = spot,
      long = 0
    for (const o of [1, nx, -1, -nx]) {
      let n = 0
      while (n < LINE && inside(spot + (n + 1) * o) && reaches(spot + (n + 1) * o, 0)) n++
      if (n <= long) continue
      long = n
      end = spot + n * o
    }
    return this._beside(end)
  }

  /** It has done what it could about this place. What is still dirty there stays dirty, so that dirty() never sends it back. */
  giveUp(x, y) {
    const { g, spec, covered } = this.body,
      n = Math.ceil(spec.brush / CELL)
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const c = g.at(x + i * CELL, y + j * CELL)
        if (c >= 0 && !covered[c] && Math.hypot(g.x(c) - x, g.y(c) - y) <= spec.brush) this.given[c] = 1
      }
  }
}
