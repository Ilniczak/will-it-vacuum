// A robot whose body is somewhere else: in another simulator, or on your floor. The brains are the very files the pages use. Only what
// is under them changes: where flatbot would cast its rays and work out a move, this one takes what the body at the far end has seen and
// sends it the wheel speeds. bridge/README.md describes the messages.
import { Contestant } from '../src/brains/pilot.js'
import { BRAINS } from '../src/brains/index.js'
import { CELL } from '../src/grid.js'
import { Robot } from '../src/robot.js'
import { Senses, trackOf } from '../src/noise.js'
import { RAYS, STEP, V_MAX, Vacuum, W_MAX, carry, wrap } from '../src/vacuum.js'
import { GridWorld } from '../src/world.js'
import { asSeenNow, from, to } from './scan.js'

const MEMORY = 2, // seconds of its own way it remembers, to know where it was when it looked
  PRESS = 0.1, // cosine: a touch on the side is not in the way
  AFRESH = 10, // times a careful brain looks again before it gives up, as many as when it finds its place by itself
  TRIANGLE = 0.012 // metres: how far flatbot's own laser is off at most

/** The body at the far end: what it has last told, turned into flatbot's own axes (y down, clockwise). */
class Far {
  constructor() {
    this.trail = [] // { t, x, y, th } by the wheels
    this.scan = null
    this.at = null // where the robot is: what somebody else says, or else its own count of the wheels
    this.truth = null // where it really is, if anybody knows. That is for the score
    this.bump = null
    this.order = [0, 0]
    this._out = { scan: new Float32Array(RAYS), angle: 0 }
  }

  hear({ t, pose, odom, truth, bump = null, scan }) {
    const own = ([x, y, yaw]) => ({ x, y: -y, th: -yaw })
    this.truth = truth ? own(truth) : null
    this.trail.push({ t, ...own(odom ?? pose) })
    this.at = pose ? own(pose) : this.at ? to(this.at, this.moved) : own(odom)
    while (this.trail.length > 2 && this.trail[1].t < t - MEMORY) this.trail.shift()
    this.bump = bump === true ? 0 : bump === false ? null : bump
    if (scan) this.scan = { t, ...scan }
  }

  /** How it has moved between the last two messages, by the wheels. */
  get moved() {
    const { trail } = this
    return trail.length > 1 ? from(trail.at(-2), trail.at(-1)) : { x: 0, y: 0, th: 0 }
  }

  // Where the wheels say it was at some moment.
  _at(t) {
    const { trail } = this
    let k = trail.length - 1
    while (k > 0 && trail[k - 1].t > t) k--
    const b = trail[k],
      a = trail[k - 1]
    if (!a || t >= b.t) return b
    const f = (t - a.t) / (b.t - a.t)
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      th: a.th + wrap(b.th - a.th) * f
    }
  }

  /** The last scan as flatbot's own laser would have it, looking from where the robot is now. */
  look() {
    const { scan, trail, _out: out } = this,
      now = trail.at(-1),
      late = now.t - scan.t > 1e-6 || scan.dt > 0
    return asSeenNow(scan, late ? (s) => from(now, this._at(scan.t + s)) : null, out)
  }
}

/** What both kinds of brain stand on. Without a far end it is the vacuum of the pages, to the last digit. */
class Body extends Vacuum {
  _measure() {
    const { far, sense, senses } = this.world
    if (!far) return super._measure()
    this.scans++
    const { scan, angle } = far.look(),
      { c, s } = this.beams
    this.scanAngle = angle
    // Here all rays leave from the middle, at the same moment.
    if (!c[0])
      for (let k = 0; k < RAYS; k++) {
        c[k] = Math.cos((k / RAYS) * 2 * Math.PI)
        s[k] = Math.sin((k / RAYS) * 2 * Math.PI)
      }
    for (let k = 0; k < RAYS; k++) {
      let r = scan[k]
      if (Number.isNaN(r)) {
        // From now on every -1 stands for a ray that says nothing: that is what `trust` means to the maps.
        this.trust ??= new Float32Array(RAYS).fill(1)
        r = -1
      } else if (r > 0 && senses) {
        r = senses.range(r)
        this.trust[k] = (senses.least / senses.spread(r)) ** 2
      } else if (r > 0 && sense === 'ideal') r += (this.rnd() + this.rnd() - 1) * TRIANGLE
      this.scan[k] = r
    }
  }

  /** The wheels have turned: where does that put it? For a robot that has to find its place by itself. */
  _rolled({ x: way, th: turn }) {
    const both = [this, this.wheeled],
      was = both.map(({ x, y, th }) => ({ x, y, th }))
    this._count(way, turn)
    // That turns first and then drives, as flatbot's own body does. A real one does both at once.
    for (const [k, at] of both.entries()) {
      const { x, y, th } = was[k],
        half = wrap(at.th - th) / 2,
        d = to({ x, y, th: -half }, { x: at.x - x, y: at.y - y, th: 0 })
      at.x = d.x
      at.y = d.y
    }
  }

  _move(v, w) {
    const { far } = this.world
    if (!far) return super._move(v, w)
    this.before = { x: this.x, y: this.y, th: this.th }
    this.v += Math.max(-0.06, Math.min(0.04, v - this.v)) // as gradually as in flatbot
    this.w = w
    if (far.bump !== null && Math.cos(far.bump) * Math.sign(this.v) > PRESS) {
      this.bumps++
      this.v = 0
      far.order = [0, 0]
      return false
    }
    far.order = [this.v, w]
    // Where that should take it. Where it really got to comes with the next message.
    this.th = wrap(this.th + w * STEP)
    this.x += Math.cos(this.th) * this.v * STEP
    this.y += Math.sin(this.th) * this.v * STEP
    this.travelled += Math.abs(this.v) * STEP
    return true
  }
}
// The brains' own files say `extends Vacuum`. Here another body is pushed in between, so that not a line of them has to change.
for (const Kind of [Robot, Contestant]) {
  Object.setPrototypeOf(Kind, Body)
  Object.setPrototypeOf(Kind.prototype, Body.prototype)
}

/** A place nobody has drawn: nothing is known about it but where the robot stands. `size` metres each way. */
function nowhere({ x, y, th }, spec, size) {
  const cell = 0.05,
    n = Math.ceil(size / cell),
    back = spec.radius + 0.015 + 0.05,
    dock = {
      at: [x - Math.cos(th) * back, y - Math.sin(th) * back],
      size: [0.1, 0.1],
      heading: (th * 180) / Math.PI
    }
  return new GridWorld(
    {
      cell,
      x0: x - size / 2,
      y0: y - size / 2,
      nx: n,
      ny: n,
      rooms: [],
      solid: [0, n * n],
      roomOf: [-1, n * n]
    },
    dock,
    spec
  )
}

/** A brain by name, or a brain file of your own (what `import * as file` gives), as a function that puts it into a world. */
export const driver = (brain) => {
  if (brain === 'flatbot') return (world, options) => new Robot(world, options)
  const file = typeof brain === 'string' ? BRAINS[brain] : brain
  if (!file) throw new Error(`There is no brain ${brain}. There are: ${['flatbot', ...Object.keys(BRAINS)].join(', ')}`)
  return (world, options) =>
    new Contestant(world, file.default, {
      ...options,
      laser: file.laser !== false
    })
}

/** One brain and one body far away. Every message in gives one answer back. */
export class Mission {
  /**
   * @param brain   'flatbot', another of ours, or a brain file
   * @param spec    the robot's size: { radius, brush, height, lidarHeight }
   * @param world   the flat, if it is known: then rooms have borders and the run can be scored. Otherwise it starts from nothing
   * @param size    metres each way of the empty map it starts with when the flat is not known
   * @param locate  'perfect': the body says where it is. 'scan': the brain compares what it sees with its own map. 'wheels': it only
   *                counts. Left out, it is 'perfect' if the first message has a `pose` and 'scan' if not
   * @param careful the body says where it is, but may be a few centimetres off, as AMCL is: look again where the map does not work out.
   *                A brain that finds its place by itself does that anyway
   * @param sense   for a body that is too good to be true: the faults of src/noise.js on top of its own, 'ideal' being flatbot's usual
   *                laser. One thing is missing: such a body sees all around at once. Left out for a body that makes its own mistakes
   * @param top     { v, w } the most this body may do. A slower body gets more time for the same way, so the brain need not know
   */
  constructor({ brain = 'flatbot', spec, world = null, size = 20, seed = 7, locate, careful, sense, top = {} }) {
    Object.assign(this, {
      wake: driver(brain),
      spec,
      seed,
      size,
      locate,
      careful,
      sense
    })
    this.top = { v: top.v ?? V_MAX, w: top.w ?? W_MAX }
    this.far = new Far()
    this.world = world
    this.robot = null
  }

  get done() {
    return !!this.robot && (this.robot.phase === 'done' || this.robot.phase === 'failed')
  }

  _wake(told) {
    const { far, spec, seed, sense } = this,
      locate = this.locate ?? (told ? 'perfect' : 'scan'),
      flat = this.world ?? nowhere(far.at, spec, this.size),
      senses = sense && sense !== 'ideal' ? new Senses(sense, seed, trackOf(spec)) : null,
      world = Object.assign(Object.create(flat), { far, spec, sense, senses })
    // Whether it sees its dock is worked out from the truth. Where nobody knows that, it does not see it.
    if (!far.truth) world.ray = () => 0
    const robot = (this.robot = this.wake(world, {
      seed,
      locate,
      ...(this.careful && { persist: AFRESH }),
      sense: senses ? sense : 'ideal'
    }))
    if (robot.lost) robot.before = { x: robot.x, y: robot.y, th: robot.th }
  }

  /** What the body tells in, what it should do next out: { v, w, for, at, phase, m2 }, in the axes of bridge/README.md. */
  hear(message) {
    const { far } = this
    far.hear(message)
    if (!this.robot) {
      if (!far.scan) return { v: 0, w: 0, for: STEP, phase: 'waiting', m2: 0 }
      this._wake(message.pose)
      if (this.robot.lost) far.trail.splice(0, far.trail.length - 1) // it counts from here
    }
    const { robot } = this
    if (robot.lost) {
      Object.assign(robot, robot.before)
      robot._rolled(far.moved)
      carry(robot, far.truth ?? robot)
    } else Object.assign(robot, far.at)
    if (!this.done) robot.step()
    if (this.done) far.order = [0, 0]
    const [v, w] = far.order,
      // A tick is a piece of the way, not a piece of time: at half the speed it takes twice as long.
      slow = Math.max(1, Math.abs(v) / this.top.v, Math.abs(w) / this.top.w),
      { x, y, th } = robot.before
    return {
      v: v / slow,
      w: -w / slow || 0,
      for: STEP * slow,
      at: [x, -y, -th],
      phase: robot.phase,
      m2: robot.swept * CELL * CELL
    }
  }
}
