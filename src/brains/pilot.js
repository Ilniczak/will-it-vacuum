// Everything a brain can feel and do. It never gets the flat itself: only what a robot of this kind would know.
//
//   export default function* bounce(robot) {
//     while (true) {
//       yield* robot.untilBump()
//       yield* robot.back()
//       yield* robot.turn(90 + 180 * robot.random())
//     }
//   }
//
// A brain is a generator. Each `yield` lets one tick (1/20 s) pass; `yield*` waits until a whole move is over.
// Angles are in degrees, clockwise, 0 is straight ahead. Distances are in metres. A place is [x, y]: x to the right on the plan, y down.
// A file may also say `export const laser = false`: then the robot is an old one that only feels what it touches.
import { CELL } from '../grid.js'
import { FineMap } from '../finemap.js'
import { FREE, WALL } from '../map.js'
import { RANGE, RAYS, SCAN_EVERY, STEP, V_MAX, Vacuum, W_MAX, wrap } from '../vacuum.js'
import { Ways } from './ways.js'

const DEG = Math.PI / 180,
  CLOSE = 0.015, // how near to a thing it stops
  A_TICK = Object.freeze([undefined]) // what `yield*` takes for one tick
const clamp = (v, most) => Math.max(-most, Math.min(most, v))
// A slip in a sum should say so at once. Otherwise the robot just stands there and nobody knows why.
const shown = (v) => (typeof v === 'string' ? `'${v}'` : v)
const number = (v, move) => {
  if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(`robot.${move}() needs a number, not ${shown(v)}`)
  return v
}
const place = (x, y, move) => {
  const [a, b] = Array.isArray(x) ? x : [x, y]
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`robot.${move}() needs a place, not ${shown(x)}`)
  return [a, b]
}
/** Standing in the dock, facing the room. A robot that may be wrong about its place knows it by the contacts. */
export const inDock = ({ x, y, th, home, lost, charging }) =>
  lost ? charging : Math.hypot(x - home.x, y - home.y) < 0.05 && Math.abs(wrap(th - home.th)) < 0.15

class Pilot {
  #body
  #homing = false
  constructor(body) {
    this.#body = body
  }

  // ---------- what it knows about itself ----------
  get x() {
    return this.#body.x
  }
  get y() {
    return this.#body.y
  }
  /** Where it is facing, 0 to 360. 0 is to the right on the plan, 90 is down. */
  get heading() {
    return (this.#body.th / DEG + 360) % 360
  }
  /** Seconds since the start. */
  get time() {
    return this.#body.time
  }
  /** Half its width. */
  get radius() {
    return this.#body.spec.radius
  }
  /** How wide a strip it cleans. */
  get brush() {
    return 2 * this.#body.spec.brush
  }
  /** Where it started: right in front of its dock. */
  get home() {
    return [this.#body.home.x, this.#body.home.y]
  }
  /** True for one tick after it has run into something. */
  get bumped() {
    return this.#body.bumped
  }

  // ---------- what it senses ----------
  /** Free space in a direction, from the edge of the robot to the nearest thing. Infinity when nothing is within 6 m. */
  look(angle = 0) {
    const { x, y, th, spec, sight } = this.#seeing(),
      k = Math.round(((th + number(angle, 'look') * DEG - sight.from) / (2 * Math.PI)) * RAYS),
      ray = ((k % RAYS) + RAYS) % RAYS,
      d = Math.hypot(sight.x[ray] - x, sight.y[ray] - y)
    return d > 2 * RANGE ? Infinity : Math.max(0, d - spec.radius)
  }

  /** How far it could drive straight on before its body touches something. Minds everything in its way, not just the middle. */
  get ahead() {
    const { x, y, th, spec, sight } = this.#seeing(),
      R = spec.radius + 0.01,
      c = Math.cos(th),
      s = Math.sin(th)
    let best = Infinity
    for (let k = 0; k < RAYS; k++) {
      const dx = sight.x[k] - x,
        dy = sight.y[k] - y,
        along = dx * c + dy * s,
        off = dy * c - dx * s
      if (along > 0 && Math.abs(off) < R) best = Math.min(best, along - Math.sqrt(R * R - off * off))
    }
    return best > 2 * RANGE ? Infinity : Math.max(0, best)
  }

  #seeing() {
    if (!this.#body.map) throw new Error('This robot has no laser. Remove "export const laser = false" to give it one')
    return this.#body
  }

  /** Has its own brush already been here? */
  cleaned(x, y) {
    const c = this.#body.g.at(...place(x, y, 'cleaned'))
    return c >= 0 && this.#body.covered[c] === 1
  }

  /** What its laser has found there: 'free', 'wall', or null if it has never seen the place. */
  seen(x, y) {
    const { g, map } = this.#seeing(),
      c = g.at(...place(x, y, 'seen')),
      k = c < 0 ? 0 : map.known[c]
    return k === FREE ? 'free' : k === WALL ? 'wall' : null
  }

  /** The number of the room a place is in, or null where it has not looked yet. flatbot is told no more than that either. */
  room(x = this.x, y = this.y) {
    const { g, map, roomOf } = this.#seeing(),
      c = g.at(...place(x, y, 'room'))
    return c >= 0 && map.known[c] && roomOf[c] >= 0 ? roomOf[c] : null
  }

  /** The place `ahead` metres in front of it and `right` metres to its right. */
  point(ahead, right = 0) {
    const { x, y, th } = this.#body
    return [x + Math.cos(th) * ahead - Math.sin(th) * right, y + Math.sin(th) * ahead + Math.cos(th) * right]
  }

  /**
   * The nearest dirty floor it has seen and can get to, or null when none is left that is worth the trip. If that is right beside
   * the robot, the answer is the far end of it, so that one goTo() cleans a whole strip. A place goTo() has already been to, or
   * could not reach, never comes back, so `while ((spot = robot.dirty()))` always ends. With a number from room() it looks only there.
   */
  dirty(room = null) {
    return this.#seeing().ways.dirty(room)
  }

  /**
   * Would its body fit here, by its map? The answer is the place itself, or the nearest one that has room, at most `off` metres away to
   * either side, or null when there is none or it has not seen the floor there.
   */
  stand(spot, off = 0) {
    return this.#seeing().ways.stand(...place(spot, undefined, 'stand'), number(off, 'stand'))
  }

  /** Could it drive straight from one place to another, by its map? */
  clear(from, to) {
    return this.#seeing().ways.clear(place(from, undefined, 'clear'), place(to, undefined, 'clear'))
  }

  /** A number from 0 to 1. The same seed gives the same run, so use this and not Math.random(). */
  random() {
    return this.#body.rnd()
  }

  // ---------- what it does ----------
  /**
   * Set the wheels: metres per second (up to 0.35, negative is backwards) and degrees per second. Holds until changed.
   * It takes no time, so a `yield` has to follow. `yield* robot.drive(0.3)` is both in one.
   */
  drive(speed, spin = 0) {
    this.#body.wheels = [clamp(number(speed, 'drive'), V_MAX), clamp(number(spin, 'drive') * DEG, W_MAX)]
    return A_TICK
  }

  *wait(seconds = 0) {
    this.drive(0)
    for (let left = number(seconds, 'wait'); left > STEP / 2; left -= STEP) yield
  }

  /** Drive straight until something is in the way, or for `metres`. Returns how far it got. */
  *forward(metres = Infinity) {
    const from = this.point(0)
    number(metres, 'forward')
    while (true) {
      const left = Math.min(metres - this.#since(from), this.ahead - CLOSE)
      if (left < 0.01) break
      this.drive(left * 2 + 0.03)
      yield
      if (this.bumped) break
    }
    return yield* this.#stop(from)
  }

  /** Drive straight without looking, until the bumper touches something, or for `metres`. Returns how far it got. */
  *untilBump(metres = Infinity) {
    const from = this.point(0)
    number(metres, 'untilBump')
    do {
      this.drive(V_MAX)
      yield
    } while (!this.bumped && this.#since(from) < metres)
    return yield* this.#stop(from)
  }

  /** Drive straight for as long as the floor in front is dirty and nothing is in the way. Returns how far it got. */
  *sweep() {
    const from = this.point(0)
    while (this.ahead > 0.08 && !this.cleaned(this.point(this.#body.spec.brush + 0.05)) && !this.bumped) {
      this.drive(V_MAX)
      yield
    }
    return yield* this.#stop(from)
  }

  *back(metres = 0.05) {
    const from = this.point(0)
    number(metres, 'back')
    while (this.#since(from) < metres) {
      this.drive(-0.15)
      yield
      if (this.bumped) break
    }
    return yield* this.#stop(from)
  }

  #since([x, y]) {
    return Math.hypot(this.x - x, this.y - y)
  }

  *#stop(from) {
    do {
      this.drive(0)
      yield
    } while (Math.abs(this.#body.v) > 0.01)
    return this.#since(from)
  }

  /** Turn on the spot. Positive is to the right. */
  *turn(degrees) {
    const b = this.#body,
      n = Math.ceil(Math.abs(number(degrees, 'turn') * DEG) / (W_MAX * STEP)),
      stop = b.th + degrees * DEG
    yield* this.#stop(this.point(0))
    for (let k = 0; k < n; k++) {
      this.drive(0, degrees / n / STEP)
      yield
    }
    this.drive(0, wrap(stop - b.th) / DEG / STEP)
    yield
    this.drive(0)
  }

  /** Turn to face a heading, the short way round. */
  *face(heading) {
    yield* this.turn(wrap((number(heading, 'face') - this.heading) * DEG) / DEG)
  }

  /** Drive to a place over floor it has seen, around what is in the way. Returns false when it cannot get there. */
  *goTo(x, y) {
    ;[x, y] = place(x, y, 'goTo')
    const { ways } = this.#seeing()
    let there = false
    for (let tries = 0; tries < 6 && !there; tries++) {
      const way = ways.to(x, y)
      if (!way) {
        if (yield* this.#afresh()) continue
        break
      }
      there = yield* this.#follow(way)
    }
    ways.giveUp(x, y)
    yield* this.#stop(this.point(0))
    return there
  }

  /** Drive along a list of places, straight from each to the next. Returns false as soon as something turns out to be in the way. */
  *follow(places) {
    if (!Array.isArray(places)) throw new Error(`robot.follow() needs a list of places, not ${shown(places)}`)
    const way = places.map((p) => place(p, undefined, 'follow'))
    this.#seeing()
    const there = yield* this.#follow(way)
    yield* this.#stop(this.point(0))
    return there
  }

  *#follow(way) {
    const b = this.#body,
      R = b.spec.radius
    let from = this.point(0)
    for (let leg = 0; leg < way.length;) {
      const [tx, ty] = way[leg],
        next = way[leg + 1],
        d = Math.hypot(tx - b.x, ty - b.y),
        tight = b.map.clear[b.g.at(b.x, b.y)] < R + 0.06
      if (d < (!next ? 0.02 : tight ? 0.012 : 0.035)) {
        from = way[leg++]
        if (next && !b.ways.open(from, next)) return false // it has just seen something in the way
        continue
      }
      // Aim at the line rather than at its end, a little way ahead: that keeps it on the line, and out of the chair legs.
      const long = Math.hypot(tx - from[0], ty - from[1]) || 1,
        ux = (tx - from[0]) / long,
        uy = (ty - from[1]) / long,
        along = Math.min(long, (b.x - from[0]) * ux + (b.y - from[1]) * uy + 0.1),
        off = wrap(Math.atan2(from[1] + uy * along - b.y, from[0] + ux * along - b.x) - b.th)
      if (Math.abs(off) > 0.45) {
        // Stop first, then turn on the spot: whoever turns while rolling ends up beside the way.
        this.drive(0, Math.abs(b.v) > 0.02 ? 0 : (off * 6) / DEG)
        yield
        continue
      }
      const bend = next ? Math.abs(wrap(Math.atan2(next[1] - ty, next[0] - tx) - Math.atan2(uy, ux))) : 1.5,
        room = b.map.ahead(b.x, b.y, b.th, R) - 0.004,
        pace = Math.min(V_MAX, d * 1.8 + V_MAX * Math.max(0.08, 1 - bend * 1.4)) // slower towards a sharp corner
      if (room < 0.004 || b.bumped) {
        if (!b.bumped) b.ways.blocked(b.th)
        if ((yield* this.back(0.06)) < 0.02) yield* this.#wriggle()
        return false
      }
      this.drive(Math.min(pace * Math.max(0.2, 1 - Math.abs(off) * 1.6), Math.sqrt(room * 1.6)), (off * 6) / DEG)
      yield
    }
    return true
  }

  // Its map has no way there. A map can be wrong: then it forgets what is around it and turns once to look again, but not for ever. Half of
  // its tries it keeps for the way home.
  *#afresh() {
    const b = this.#body
    if (b.fresh >= b.persist / (this.#homing ? 1 : 2)) return false
    b.fresh++
    b.map.forget(b.x, b.y, 1)
    b.ways.shut.fill(0)
    yield* this.turn(360)
    return true
  }

  // Wedged, with something in front and behind: a little way towards the roomiest spot next to it, or in a direction close to that.
  *#wriggle() {
    const b = this.#body
    let most = 0,
      best = b.th
    for (let th = -Math.PI; th < Math.PI; th += 0.05) {
      if (b.map.ahead(b.x, b.y, th, b.spec.radius) < 0.06) continue
      const room = b.map.gap(b.x + Math.cos(th) * 0.06, b.y + Math.sin(th) * 0.06)
      if (room <= most) continue
      most = room
      best = th
    }
    for (let k = 0; k < 24; k++) {
      yield* this.face((best + (k % 2 ? k : -k) * 0.025) / DEG)
      if ((yield* this.untilBump(0.1)) > 0.05) return
    }
  }

  /** Go home and back into the dock. Returns true when it is in. */
  *dock() {
    const b = this.#body
    this.#homing = true
    for (let tries = 0; tries < (b.lost ? 8 : 4) && !inDock(b); tries++) {
      const { x, y, th } = b.berth
      if (!(yield* this.goTo(x + Math.cos(th) * 0.4, y + Math.sin(th) * 0.4))) continue
      // From here it sees its dock, and that may not be where the map has it. Then it lines up once more.
      if (b.lost && tries < 7 && Math.abs(b.docking.side) > 0.03) continue
      yield* this.face(b.berth.th / DEG)
      while (!this.bumped) {
        const { back, side, want } = b.docking
        if (back <= 0.004) break
        this.drive(-Math.min(0.12, back * 2 + 0.02), (wrap(want + clamp(side * 5, 0.4) - b.th) * 4) / DEG)
        yield
      }
      yield* this.#stop(this.point(0))
    }
    this.#homing = false
    return inDock(b)
  }
}

// A misspelt move would only be undefined, and the browser's complaint about that does not even name it.
Object.setPrototypeOf(
  Pilot.prototype,
  new Proxy(Object.prototype, {
    get(target, name) {
      if (typeof name === 'string' && !(name in target)) throw new Error(`There is no robot.${name}`)
      return target[name]
    }
  })
)

/**
 * A vacuum with somebody else's brain in it. Steps like flatbot's own robot, so the two can race.
 * @param brain  a generator function, or a plain one that is called every tick
 */
export class Contestant extends Vacuum {
  constructor(world, brain, { laser = true, persist, locate, ...options } = {}) {
    super(world, { ...options, locate: laser || locate !== 'scan' ? locate : 'wheels' }) // without a laser there is nothing to compare
    this.persist = persist ?? (this.lost ? 10 : 0) // how often it looks at a place afresh before it believes that there is no way
    this.fresh = 0
    this.phase = 'run' // then 'done' when the brain returns, or 'failed' when it throws
    this.error = null
    this.bumped = false
    this.touched = -Infinity
    this.wheels = [0, 0]
    if (laser) {
      this.map = new FineMap(this.g, this.spec.radius, this.trust ? this.grain : 0)
      this.ways = new Ways(this)
      this._look()
    }
    this.pilot = new Pilot(this)
    this.moves = [] // what the brain is busy with, the innermost move last
    this._guard(() => {
      if (typeof brain !== 'function')
        throw new Error('A brain should be a function: export default function* name(robot) { }')
      const life = brain(this.pilot)
      if (life?.then) throw new Error('A brain should be a function*, with yield* in the place of await')
      this.moves.push(life?.next ? life : { next: () => ({ done: brain(this.pilot) === false }) })
    })
    this._sweep()
  }

  _guard(act) {
    try {
      act()
    } catch (e) {
      this.phase = 'failed'
      this.error = e instanceof Error ? e : new Error(String(e))
    }
  }

  // Lets the brain think until its next `yield`. `yield robot.turn(90)` without the star is an easy slip, so it means the same.
  _think() {
    let answer
    while (this.moves.length) {
      const { done, value } = this.moves.at(-1).next(answer)
      answer = undefined
      if (done) {
        this.moves.pop()
        answer = value
      } else if (typeof value?.next === 'function') this.moves.push(value)
      else return
    }
    this.phase = 'done'
  }

  step() {
    if (this.phase !== 'run') return
    this.time += STEP
    if (++this.tick % SCAN_EVERY === 0) this.map ? this._look() : this._find()
    this._guard(() => this._think())
    const { x, y, bumps } = this
    this.bumped = !this._move(...(this.phase === 'run' ? this.wheels : [0, 0]))
    if (this.bumped) {
      this.ways?.blocked(this.wheels[0] < 0 ? this.th + Math.PI : this.th)
      if (this.time - this.touched < 0.4) this.bumps = bumps // leaning on a wall is one bump, not twenty a second
      this.touched = this.time
    }
    this.ways?.walked(x, y)
    this._sweep()
  }
}
