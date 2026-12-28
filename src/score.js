// Where did the missed floor go? Marks the floor in 1 cm squares as the brush really passes over it, and says of every square that was
// left out why: the robot cannot get in, a strip along an edge, a gap between two lanes, or it never went there.
// This is for judging a run from outside. A robot never sees it.
import { distance } from './grid.js'
import { MARGIN } from './world.js'

const FINE = 0.01, // metres: the side of a square
  MISSED = ['out', 'edge', 'lanes', 'never'] // why a square was left out, see CAUSE
/** How far in from its edge the floor counts as edge floor. */
export const RIM = 0.25
/** What a square of the picture says. 0 is no floor at all. */
export const CAUSE = { swept: 1, out: 2, edge: 3, lanes: 4, never: 5 }

/**
 * Marks every square whose middle is within `r` of a point. Returns how many of those in `count` were new, and adds each of them to
 * `tally` under its number there.
 */
export function stamp({ x0, y0, nx, ny, cell }, mask, x, y, r, count = null, tally = null) {
  const u = (x - x0) / cell - 0.5,
    v = (y - y0) / cell - 0.5,
    R = r / cell + 1e-6
  let fresh = 0
  for (let j = Math.max(0, Math.ceil(v - R)), last = Math.min(ny - 1, Math.floor(v + R)); j <= last; j++) {
    const half = Math.sqrt(R * R - (j - v) * (j - v)),
      end = j * nx + Math.min(nx - 1, Math.floor(u + half))
    for (let c = j * nx + Math.max(0, Math.ceil(u - half)); c <= end; c++) {
      if (mask[c]) continue
      mask[c] = 1
      if (count === null || !count[c]) continue
      fresh++
      if (tally !== null) tally[count[c]]++
    }
  }
  return fresh
}

/** The floor of one flat, and what one robot has done to it. */
export class Floor {
  /**
   * @param world  a GridWorld
   * @param home   { x, y } where the robot starts: from there it has to get everywhere
   * @param brush  how far from its middle it cleans
   */
  constructor(world, home, brush = world.spec.brush) {
    const k = Math.max(1, Math.round(world.cell / FINE)),
      nx = world.nx * k,
      ny = world.ny * k,
      n = nx * ny
    Object.assign(this, { world, brush, x0: world.x0, y0: world.y0, cell: world.cell / k, nx, ny, n })
    this.floor = new Uint8Array(n)
    this.stand = new Uint8Array(n) // where the robot's middle can get to
    this.target = new Uint8Array(n) // what its brush would clean if it went to all of these places
    this.swept = new Uint8Array(n)
    this.done = 0 // squares of the target that are clean
    this.where = new Uint8Array(n) // the target again, with the number of the room: 1 for none, 2 for the first
    this.squares = new Uint32Array(world.rooms.length + 2) // of the target, by that number
    this.clean = new Uint32Array(world.rooms.length + 2) // and how many of them are clean
    const reach = world.reach(home.x, home.y),
      w = world.nx
    for (let c = 0; c < world.n; c++) {
      const i = c % w,
        j = (c - i) / w,
        open = world.room[c] >= 0 && !world.solid[c]
      if (!open && !reach[c]) continue
      for (let b = j * k; b < j * k + k; b++)
        for (let a = i * k; a < i * k + k; a++) {
          const f = b * nx + a
          this.floor[f] = 1
          if (reach[c]) this.stand[f] = this.target[f] = 1
        }
      // Only the outermost places reach any floor that is not a place itself.
      if (reach[c] && !(reach[c - 1] && reach[c + 1] && reach[c - w] && reach[c + w]))
        stamp(this, this.target, world.x0 + (i + 0.5) * world.cell, world.y0 + (j + 0.5) * world.cell, brush)
    }
    this.all = 0
    for (let c = 0; c < n; c++)
      if (this.target[c]) {
        this.floor[c] = 1
        this.all++
        const room = world.room[((c / nx / k) | 0) * w + (((c % nx) / k) | 0)]
        this.squares[(this.where[c] = room + 2)]++
      }
  }

  /** The same floor, not swept yet: for a second robot in the same flat, or for what the first one believes. */
  again() {
    return Object.assign(Object.create(Floor.prototype), this, {
      swept: new Uint8Array(this.n),
      done: 0,
      clean: new Uint32Array(this.squares.length)
    })
  }

  /** The robot's middle has really been here. */
  sweep(x, y) {
    this.done += stamp(this, this.swept, x, y, this.brush, this.where, this.clean)
  }
  /** How much of the floor it can reach is clean, 0 to 1. */
  get share() {
    return this.all ? this.done / this.all : 0
  }

  /** 1 for the part of the target within RIM of its outline. It comes from the flat alone, whatever the robot does. */
  get edge() {
    if (this._edge) return this._edge
    const { n, cell, target } = this,
      far = distance(
        this,
        target.map((t) => 1 - t),
        cell
      )
    this._edge = new Uint8Array(n)
    for (let c = 0; c < n; c++) if (target[c] && far[c] - cell / 2 <= RIM) this._edge[c] = 1
    return this._edge
  }

  /**
   * @returns {
   *   floor, reachable, swept   square metres: bare floor, what a perfect run cleans of it, and what this one has cleaned
   *   share                     swept / reachable, both counted on reachable floor only
   *   missed                    { out, edge, lanes, never }: square metres; with `swept` they add up to `floor`
   *   strip                     the part of `out` that lies right beside reachable floor: what a round robot leaves along walls and in corners
   *   mask, x0, y0, nx, ny, cell   a picture of it: one of CAUSE for every square of floor
   * }
   */
  causes() {
    const { n, nx, ny, x0, y0, cell, brush, floor, target, swept, stand, edge } = this,
      m2 = cell * cell,
      // Never visited is floor that a whole pass is missing on: standing somewhere, the brush would have cleaned it without touching any
      // clean floor. What is left out otherwise is narrower than the brush.
      clean = distance(this, swept, cell),
      apart = new Uint8Array(n)
    for (let c = 0; c < n; c++) if (stand[c] && clean[c] > brush) apart[c] = 1
    const whole = distance(this, apart, cell),
      beside = distance(this, target, cell),
      mask = new Uint8Array(n),
      count = new Float64Array(6),
      corner = (this.world.spec.radius + MARGIN) * Math.SQRT2 - brush + cell // no strip in a square corner is wider than this
    let strip = 0
    for (let c = 0; c < n; c++) {
      if (!floor[c]) continue
      const why = swept[c]
        ? CAUSE.swept
        : !target[c]
          ? CAUSE.out
          : whole[c] <= brush
            ? CAUSE.never
            : edge[c]
              ? CAUSE.edge
              : CAUSE.lanes
      mask[c] = why
      count[why]++
      if (why === CAUSE.out && beside[c] < corner) strip++
    }
    const missed = {}
    for (const why of MISSED) missed[why] = count[CAUSE[why]] * m2
    return {
      floor: count.reduce((a, b) => a + b, 0) * m2,
      reachable: this.all * m2,
      swept: count[CAUSE.swept] * m2,
      share: this.share,
      missed,
      strip: strip * m2,
      mask,
      x0,
      y0,
      nx,
      ny,
      cell
    }
  }
}

/**
 * The same for a whole run at once.
 * @param run  every place the robot's middle has really been to, [[x, y], ...] from the start on
 */
export function causes(run, world) {
  const [x, y] = run[0],
    floor = new Floor(world, { x, y })
  for (const [x, y] of run) floor.sweep(x, y)
  return floor.causes()
}
