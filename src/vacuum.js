// The body every robot vacuum here shares: two wheels, a round shell, a 360-ray laser on top and a brush underneath.
// It has no plans of its own. What to do with it is decided in robot.js (flatbot's own way) or in src/brains/.
//
// Where it really is and where it believes it is are two things. x, y and th are what it believes, and all it steers by. The truth is
// locked up in here: the walls, the laser and the score go by it, and only truthOf() tells it, for drawing and for judging.
import { CELL, Grid, distance } from './grid.js'
import { Senses, trackOf } from './noise.js'
import { Finder } from './slam.js'
import { random, wrap } from './steady.js'

export { random, wrap }
export const STEP = 0.05 // seconds in one tick
export const RAYS = 360
export const RANGE = 6 // metres the laser sees
export const SCAN_EVERY = 4 // ticks between two looks around: 5 a second
export const V_MAX = 0.35
export const W_MAX = 2.6

const DEG = Math.PI / 180,
  RAY = (2 * Math.PI) / RAYS,
  PER_TICK = RAYS / SCAN_EVERY, // rays, while the laser turns
  SIGN = 1, // metres from which it recognises its dock
  // Rays of a laser that sees everything at once, from its own middle and by its own angles.
  AT_ONCE = {
    u: new Float64Array(RAYS),
    v: new Float64Array(RAYS),
    c: Float64Array.from({ length: RAYS }, (_, k) => Math.cos((k / RAYS) * 2 * Math.PI)),
    s: Float64Array.from({ length: RAYS }, (_, k) => Math.sin((k / RAYS) * 2 * Math.PI))
  }

/** Where a robot really is: { x, y, th }. For the picture and the score only; a brain is never given a robot to ask this of. */
export let truthOf
/** The floor its brush has really been over, square by square like `covered`. */
export let cleanOf
/** Puts a robot somewhere else, for tests and for other simulators that move it themselves. It does not notice. */
export let carry

export class Vacuum {
  #truth // { x, y, th }, or the robot itself while it always knows
  #clean
  #senses // null: perfect ones
  #trail = [] // where it was in the last ticks, really and by its wheels, because the laser needs that long for a turn
  #guide // what tells it where it is
  #eye // where it really was when it last looked around, { x, y, a } with the direction of its first ray
  #sight
  #berth = null // how its dock stands, as seen from there and in the frame of its wheels, once it has recognised it
  static {
    truthOf = (robot) => {
      const { x, y, th } = robot.#truth
      return { x, y, th }
    }
    cleanOf = (robot) => robot.#clean
    carry = (robot, { x, y, th }) => {
      Object.assign(robot.#truth, { x, y, th })
      robot.#trail.length = 0
      robot.#note()
    }
  }

  /**
   * @param sense   how good its wheels and its laser are: 'ideal', 'good', 'vacuum' or 'stress', see noise.js
   * @param locate  how it knows where it is: 'perfect' (it is told), 'wheels' (it counts their turns), 'scan' (it compares what it sees
   *   with its map, see slam.js), or a function of { time, truth, wheels } that returns a place, called at every look around. With
   *   { steering, map }, two such functions, it steers by one and draws its map by the other.
   */
  constructor(world, { seed = 7, sense = 'ideal', locate = 'perfect' } = {}) {
    const g = (this.g = new Grid(world.bounds)),
      d = world.dock,
      a = (d.heading * Math.PI) / 180
    this.world = world
    this.spec = world.spec
    this.rnd = random(seed)
    const off = d.size[1] / 2 + this.spec.radius + 0.015
    this.home = { x: d.at[0] + Math.cos(a) * off, y: d.at[1] + Math.sin(a) * off, th: a }
    Object.assign(this, { ...this.home, v: 0, w: 0, time: 0, tick: 0, travelled: 0, rolled: 0, bumps: 0, swept: 0 })
    this.scan = new Float32Array(RAYS)
    this.scanAngle = 0
    this.scans = 0
    this.covered = new Uint8Array(g.n) // what it believes it has cleaned
    this.#senses = sense === 'ideal' ? null : new Senses(sense, seed, trackOf(this.spec))
    this.beams = this.#senses
      ? { u: new Float64Array(RAYS), v: new Float64Array(RAYS), c: new Float64Array(RAYS), s: new Float64Array(RAYS) }
      : AT_ONCE
    this.grain = this.#senses?.least ?? 0.005 // metres: the standard deviation of its best readings
    this.slip = this.#senses?.slip ?? 0.005 // and that of the way of a wheel, after one metre; it grows with the root of the way
    this.track = trackOf(this.spec) // metres between its wheels
    this.trust = this.#senses && new Float32Array(RAYS) // 1 for a reading as good as that, less for a poorer one: grain² / variance
    this.lost = locate !== 'perfect' // it may be somewhere else than it believes
    this.#truth = this.lost ? { ...this.home } : this
    this.#clean = this.lost ? new Uint8Array(g.n) : this.covered
    this.wheeled = this.lost ? { ...this.home } : this // where it would be if its wheels were right
    this.#note()
    this.#guide =
      locate === 'scan'
        ? new Finder(g)
        : typeof locate === 'function'
          ? { steering: locate }
          : typeof locate === 'object'
            ? locate
            : null
    if (typeof locate === 'string' && !['perfect', 'wheels', 'scan'].includes(locate))
      throw new Error(`No such way to find its place: ${locate}. There are perfect, wheels and scan`)
    this._score()
  }

  // What a perfect run could clean: every square within brush reach of a place the robot gets to.
  _score() {
    const g = this.g,
      w = this.world,
      near = distance(w, w.reach(this.home.x, this.home.y), w.cell),
      d = Float32Array.from({ length: g.n }, (_, c) => near[w._c(g.x(c), g.y(c))] ?? Infinity)
    this.target = new Uint8Array(g.n)
    this.roomOf = new Int8Array(g.n)
    this.targetIn = new Array(w.rooms.length).fill(0)
    this.coveredIn = new Array(w.rooms.length).fill(0)
    this.targetAll = 0
    this.coveredAll = 0
    this.believedAll = 0
    for (let c = 0; c < g.n; c++) {
      const r = (this.roomOf[c] = w.roomAt(g.x(c), g.y(c)))
      if (d[c] > this.spec.brush) continue
      this.target[c] = 1
      this.targetAll++
      if (r >= 0) this.targetIn[r]++
    }
  }

  /** How much of the floor it could reach has been cleaned, 0 to 1. */
  get progress() {
    return this.targetAll ? this.coveredAll / this.targetAll : 0
  }
  /** The same by its own count. That is held against the real floor: a map that is turned as a whole makes it look worse than it is. */
  get believed() {
    return this.targetAll ? this.believedAll / this.targetAll : 0
  }
  roomProgress(i) {
    return this.targetIn[i] ? this.coveredIn[i] / this.targetIn[i] : 1
  }
  /** Its contacts touch those of the dock: it stands within 2 cm and 5 degrees of its place. */
  get charging() {
    const { x, y, th } = this.#truth,
      { home } = this
    return Math.hypot(x - home.x, y - home.y) < 0.02 && Math.abs(wrap(th - home.th)) < 5 * DEG
  }

  // ---------- seeing ----------
  /** Looks around, finds its place, and puts what it sees on its map. The floor in between is free; see learn() for `every`. */
  _look(every) {
    this._measure()
    if (this.lost) this.#spot()
    const at = this._find()
    this.eye = { x: this.x, y: this.y, a: this.th + this.scanAngle }
    this.#sight = null
    if (at) this.map.learn(at, this, every)
  }

  /**
   * One turn of the laser. Distances go to `scan`, clockwise from straight ahead, -1 where nothing is near enough. Ray k starts at (u, v)
   * and points along (c, s), both in `beams` and as seen from where the robot stands now, turned by `scanAngle`.
   */
  _measure() {
    const { x, y, th } = this.#truth,
      a0 = (this.scanAngle = (this.rnd() * 2 * Math.PI) / RAYS)
    this.scans++
    this.#eye = { x, y, a: th + a0 }
    if (this.#senses) return this.#turning(a0)
    for (let k = 0; k < RAYS; k++) {
      const a = th + a0 + (k / RAYS) * 2 * Math.PI,
        hit = this.world.ray(x, y, a, RANGE)
      this.scan[k] = hit < RANGE ? hit + (this.rnd() + this.rnd() - 1) * 0.012 : -1 // the laser is off by up to 12 mm
    }
  }

  // The robot moves on while its laser turns. Each ray leaves from where it really was at that moment, but the robot can only work out
  // where that was by its wheels.
  #turning(a0) {
    const { scan, trust, world, track } = this,
      { u, v, c, s } = this.beams,
      senses = this.#senses,
      trail = this.#trail,
      end = trail[SCAN_EVERY].wheels,
      ce = Math.cos(end.th + a0),
      se = Math.sin(end.th + a0),
      slide = (2 * this.slip ** 2) / track ** 2
    let rolled = 0 // how far a wheel has gone since
    for (let i = SCAN_EVERY - 1; i >= 0; i--) {
      const { x, y, th, wheels: own } = trail[i],
        { x: x1, y: y1, th: th1, wheels: next } = trail[i + 1],
        turn = wrap(th1 - th),
        felt = wrap(next.th - own.th),
        back = wrap(own.th - end.th),
        way = Math.hypot(next.x - own.x, next.y - own.y) + (Math.abs(felt) * track) / 2,
        // The farther it has gone since, the less sure it is of where the rays went: the wheels slip, and they are off by a few hundredths
        // of every turn.
        blur = (0.03 * (back + felt / 2)) ** 2 + slide * (rolled + way / 2)
      rolled += way
      for (let q = 0, k = i * PER_TICK; q < PER_TICK; q++, k++) {
        const f = q / PER_TICK,
          hit = world.ray(x + (x1 - x) * f, y + (y1 - y) * f, th + turn * f + a0 + k * RAY, RANGE),
          r = (scan[k] = hit < RANGE ? senses.range(hit) : -1),
          a = back + felt * f + k * RAY,
          dx = own.x + (next.x - own.x) * f - end.x,
          dy = own.y + (next.y - own.y) * f - end.y,
          sd = senses.spread(r)
        trust[k] = (senses.least * senses.least) / (sd * sd + r * r * blur)
        u[k] = ce * dx + se * dy
        v[k] = ce * dy - se * dx
        c[k] = Math.cos(a)
        s[k] = Math.sin(a)
      }
    }
  }

  // Works out where it is, now that it has looked around. Returns the place to put the scan on the map by, or null if it had better not.
  _find() {
    const guide = this.#guide
    if (!guide) return this
    if (guide instanceof Finder) {
      const sure = guide.find(this)
      Object.assign(this, guide.at)
      return sure ? this : null
    }
    const told = (f) => {
      const { x, y, th } = f({ time: this.time, truth: truthOf(this), wheels: { ...this.wheeled } })
      return { x, y, th: wrap(th) }
    }
    if (guide.steering) Object.assign(this, told(guide.steering))
    return guide.map ? told(guide.map) : this
  }

  /** How unsure it is of its place against its own map: { x, y, th } as variances and xy, or null if it cannot say. */
  get doubt() {
    return this.#guide instanceof Finder ? this.#guide.doubt : null
  }

  // Its dock carries two strips that shine in the light of the laser. Within a metre it sees both, unless something is in between, and
  // from two points it knows how the dock stands to it. That is a rough measure, so it keeps an average, in the frame of its wheels:
  // those never jump, whatever it learns about its place on the map.
  #spot() {
    const { home, world, wheeled } = this,
      { x, y, th } = this.#truth,
      berth = this.#berth,
      senses = this.#senses,
      wide = 0.4 * world.dock.size[0],
      deep = this.spec.radius + 0.015, // from the middle of a robot in its place to the front of the dock
      c = Math.cos(home.th),
      s = Math.sin(home.th),
      seen = []
    for (const side of [-wide, wide]) {
      const dx = home.x - deep * c - side * s - x,
        dy = home.y - deep * s + side * c - y,
        d = Math.hypot(dx, dy),
        a = Math.atan2(dy, dx)
      if (d > SIGN || dx * c + dy * s > -d / 2 || world.ray(x, y, a, d) < d - 0.03) return
      const r = senses ? senses.range(d) : d,
        off = senses ? (senses.luck() - 0.5) * RAY : 0 // it does not know where between two rays the strip is
      if (r < 0) return
      seen.push([Math.cos(a + off - th) * r, Math.sin(a + off - th) * r])
    }
    const [[px, py], [qx, qy]] = seen,
      to = Math.atan2(qy - py, qx - px) - Math.PI / 2, // which way the dock faces, as seen from the robot
      bx = (px + qx) / 2 + Math.cos(to) * deep,
      by = (py + qy) / 2 + Math.sin(to) * deep,
      wc = Math.cos(wheeled.th),
      ws = Math.sin(wheeled.th),
      found = { x: wheeled.x + wc * bx - ws * by, y: wheeled.y + ws * bx + wc * by, th: wrap(wheeled.th + to) }
    if (!berth || this.time - berth.time > 1) this.#berth = { ...found, time: this.time, looks: 1 }
    else {
      const k = Math.max(0.12, 1 / ++berth.looks)
      berth.x += (found.x - berth.x) * k
      berth.y += (found.y - berth.y) * k
      berth.th = wrap(berth.th + wrap(found.th - berth.th) * k)
      berth.time = this.time
    }
  }

  /** It knows what its dock looks like, for it came out of it, but does not see it. */
  get searching() {
    return !!this.#berth && this.time - this.#berth.time > 2
  }

  /** Its place in the dock, on its map: { x, y, th }. If it has just recognised the dock, that is where it sees it and not `home`. */
  get berth() {
    const { wheeled, home } = this,
      seen = this.#berth
    if (!seen || this.searching) return home
    const a = this.th - wheeled.th,
      c = Math.cos(a),
      s = Math.sin(a),
      dx = seen.x - wheeled.x,
      dy = seen.y - wheeled.y
    return { x: this.x + c * dx - s * dy, y: this.y + s * dx + c * dy, th: wrap(seen.th + a) }
  }

  /** How it stands to that place: metres in front of it, metres to its right as seen from there, and the heading it should have. */
  get docking() {
    const { x, y, th } = this.berth,
      dx = this.x - x,
      dy = this.y - y
    return { back: dx * Math.cos(th) + dy * Math.sin(th), side: dy * Math.cos(th) - dx * Math.sin(th), want: th }
  }

  /** The last look for the picture: from (x, y), where the robot really stood, it is r[k] metres in the direction a + k degrees. */
  view() {
    const { ray, far } = this.#sorted()
    return { r: far.map((r, k) => (ray[k] < 0 ? -1 : r)), ...this.#eye }
  }
  /** The same as the robot believes it: the place where the ray in the direction `from` + k degrees ended, far away if it did not. */
  get sight() {
    if (this.#sight) return this.#sight
    const { x, y, a: from } = this.eye,
      { ray, turn, far } = this.#sorted(),
      seen = { x: new Float32Array(RAYS), y: new Float32Array(RAYS), from }
    for (let k = 0; k < RAYS; k++) {
      const a = from + turn[k],
        r = ray[k] < 0 ? 1000 : far[k]
      seen.x[k] = x + Math.cos(a) * r
      seen.y[k] = y + Math.sin(a) * r
    }
    return (this.#sight = seen)
  }

  // Which ray went in which direction, by which angle exactly, and how far. A laser that takes its time hits some directions twice and
  // others not at all: those borrow from their neighbours, and so does a direction whose ray got lost.
  #sorted() {
    const { scan, beams } = this,
      ray = new Int16Array(RAYS).fill(-1),
      turn = new Float64Array(RAYS),
      far = new Float32Array(RAYS)
    if (beams === AT_ONCE) {
      for (let k = 0; k < RAYS; k++) {
        ray[k] = scan[k] < 0 ? -1 : k
        turn[k] = (k / RAYS) * 2 * Math.PI
        far[k] = scan[k]
      }
      return { ray, turn, far }
    }
    for (let k = 0; k < RAYS; k++) {
      if (scan[k] < 0) continue
      const x = beams.u[k] + beams.c[k] * scan[k],
        y = beams.v[k] + beams.s[k] * scan[k],
        a = Math.atan2(y, x),
        q = (Math.round(a / RAY) + RAYS) % RAYS
      ray[q] = k
      turn[q] = a
      far[q] = Math.hypot(x, y)
    }
    const own = ray.slice()
    for (let k = 0; k < RAYS; k++) {
      if (own[k] >= 0) continue
      const q = [1, -1, 2, -2, 3, -3].map((o) => (k + o + RAYS) % RAYS).find((q) => own[q] >= 0)
      turn[k] = k * RAY
      if (q === undefined) continue
      ray[k] = own[q]
      far[k] = far[q]
    }
    return { ray, turn, far }
  }

  // ---------- moving ----------
  /** Drives for one tick. Speeds change gradually. Returns false when something was in the way: then the robot has not moved. */
  _move(v, w) {
    const { world, spec } = this,
      at = this.#truth
    this.v += Math.max(-0.06, Math.min(0.04, v - this.v))
    this.w = w
    at.th = wrap(at.th + w * STEP)
    const nx = at.x + Math.cos(at.th) * this.v * STEP,
      ny = at.y + Math.sin(at.th) * this.v * STEP,
      room = world.clearance(nx, ny),
      free = room >= spec.radius || room >= world.clearance(at.x, at.y)
    if (free) {
      this.travelled += Math.hypot(nx - at.x, ny - at.y)
      at.x = nx
      at.y = ny
    } else {
      this.bumps++
      this.v = 0
    }
    if (this.lost) this._count(this.v * STEP, w * STEP)
    return free
  }

  // What its wheels tell it about a move is all it notices of it.
  _count(way, turn) {
    let [d, a] = this.#senses ? this.#senses.odometry(way, turn) : [way, turn]
    const { habits } = this.#guide ?? {}
    if (habits) {
      a = a * habits.turn + d * habits.veer
      d *= habits.way
    }
    this.rolled += Math.abs(d)
    for (const at of [this, this.wheeled]) {
      at.th = wrap(at.th + a)
      at.x += Math.cos(at.th) * d
      at.y += Math.sin(at.th) * d
    }
  }

  #note() {
    const { x, y, th } = this.wheeled,
      now = { ...truthOf(this), wheels: { x, y, th } },
      trail = this.#trail
    trail.push(now)
    while (trail.length <= SCAN_EVERY) trail.push(now)
    if (trail.length > SCAN_EVERY + 1) trail.shift()
  }

  /** Cleans the floor it stands on. That is the end of a tick, whether it has moved or not. */
  _sweep() {
    const at = this.#truth
    this.#note()
    this.#brush(this.covered, this, at === this, true)
    if (at !== this) this.#brush(this.#clean, at, true, false)
  }

  #brush(done, { x, y }, really, own) {
    const g = this.g,
      R = this.spec.brush,
      r = Math.ceil(R / CELL),
      i0 = g.i(x),
      j0 = g.j(y)
    for (let j = Math.max(0, j0 - r); j <= Math.min(g.ny - 1, j0 + r); j++)
      for (let i = Math.max(0, i0 - r); i <= Math.min(g.nx - 1, i0 + r); i++) {
        const c = j * g.nx + i
        // Hardly more than the brush reaches: what this map calls clean is not looked at again.
        if (done[c] || (g.x(c) - x) ** 2 + (g.y(c) - y) ** 2 > (R + 0.003) ** 2) continue
        done[c] = 1
        if (own) this.swept++
        if (!this.target[c]) continue
        if (own) this.believedAll++
        if (!really) continue
        this.coveredAll++
        if (this.roomOf[c] >= 0) this.coveredIn[this.roomOf[c]]++
      }
  }
}
