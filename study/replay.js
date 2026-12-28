// What does an error cost, all else equal? Takes the way of a run with perfect knowledge and drives it again as a robot would that is
// off by a given error, without any planning. This is arithmetic: it shows how much floor an error of a kind leaves out. It does not
// show that real robots make such errors, nor what a planner does about them.
import { Floor, stamp } from '../src/score.js'
import { STEP } from '../src/vacuum.js'
import { LOOK } from './errors.js'
import { NEAR, passToPass, revisits } from './metrics.js'

const TICKS = Math.round(LOOK / STEP), // the error changes with every look, the robot moves in between
  LOOKS = 40, // our map keeps the mean of the last 40 looks at a wall, see src/finemap.js
  BEHIND = 0.7 // seconds a robot takes to follow a sudden change of where it believes to be

/**
 * The way of a perfect run and what can be prepared for all replays of it.
 * @param way    [[x, y, heading], ...], one per tick
 * @param world  the flat
 * @param seen   seen(x, y) → the time in seconds at which the robot first saw that place; without it, when it first came near
 * @param brush  how far from the robot's middle it cleans, if that is not what the robot believes
 */
export function prepare(way, world, seen = null, brush = world.spec.brush) {
  const floor = new Floor(world, { x: way[0][0], y: way[0][1] }, brush)
  for (const [x, y] of way) stamp(floor, floor.swept, x, y, floor.brush)
  const looks = way.filter((_, k) => k % TICKS === 0),
    time = looks.map((_, i) => i * LOOK),
    columns = [0, 1, 2].map((k) => Float64Array.from(looks, (p) => p[k])),
    pairs = revisits(time, columns.slice(0, 2))
  let clean = 0,
    inner = 0
  for (let c = 0; c < floor.n; c++) {
    if (!floor.swept[c]) continue
    clean++
    if (!floor.edge[c]) inner++
  }
  return {
    way,
    floor,
    pairs,
    time,
    track: looks.map(([x, y], i) => [time[i], x, y]),
    heading: columns[2],
    mapped: looks.map(([x, y], i) => (seen ? Math.min(time[i], seen(x, y)) : time[firstNear(pairs, i)])),
    clean,
    inner
  }
}
// The first moment at which it was within NEAR of where it is now.
function firstNear(pairs, i) {
  let lo = 0,
    hi = pairs.length / 2
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (pairs[2 * mid] < i) lo = mid + 1
    else hi = mid
  }
  let first = i
  for (let k = lo; pairs[2 * k] === i; k++) first = Math.min(first, pairs[2 * k + 1])
  return first
}

/**
 * Drives it once more.
 * @param error   a PoseError
 * @param map     'true': it steers by a map without errors. 'own': by one it drew itself, so that only what has changed since then counts
 * @param behind  true: it needs a moment to follow a jump
 * @returns { missed, edge, inner, ate, passToPass, walls, mask }: shares of the floor the perfect run cleaned, the errors in metres, and
 *          what it cleaned this time
 */
export function replay(run, error, { map = 'true', behind = false, looks = LOOKS } = {}) {
  const { way, floor, pairs, track, heading, mapped } = run,
    { swept, edge, brush, n } = floor,
    world = floor.world,
    count = track.length,
    average = error.kind === 'field' ? 1 : looks, // it is the same at every look
    ex = new Float64Array(count),
    ey = new Float64Array(count),
    ox = new Float64Array(count), // how far it really is beside the way
    oy = new Float64Array(count)
  let square = 0
  track.forEach(([t, x, y], i) => {
    const e = error.at(t, x, y)
    ex[i] = e[0]
    ey[i] = e[1]
    square += e[0] ** 2 + e[1] ** 2
    ox[i] = -e[0]
    oy[i] = -e[1]
    if (map !== 'own') return
    let mx = 0,
      my = 0
    for (let k = 0; k < average; k++) {
      const m = error.at(mapped[i] + k * LOOK, x, y)
      mx += m[0]
      my += m[1]
    }
    ox[i] += mx / average
    oy[i] += my / average
  })
  const mask = new Uint8Array(n),
    follow = behind ? 1 - Math.exp(-STEP / BEHIND) : 1
  let dx = ox[0],
    dy = oy[0],
    off = 0,
    walls = 0
  way.forEach(([x, y], k) => {
    const i = Math.floor(k / TICKS)
    dx += (ox[i] - dx) * follow
    dy += (oy[i] - dy) * follow
    stamp(floor, mask, x + dx, y + dy, brush)
    if (k % TICKS) return
    const real = world.clearance(x + dx, y + dy)
    if (real > 0.5) return
    off += (world.clearance(x, y) - real) ** 2
    walls++
  })
  let missed = 0,
    inner = 0
  for (let c = 0; c < n; c++)
    if (swept[c] && !mask[c]) {
      missed++
      if (!edge[c]) inner++
    }
  return {
    missed: missed / run.clean,
    edge: (missed - inner) / run.clean,
    inner: inner / run.clean,
    ate: Math.sqrt(square / count),
    passToPass: passToPass(ex, ey, heading, pairs),
    walls: Math.sqrt(off / Math.max(1, walls)),
    mask
  }
}

/** Straight lanes up and down a rectangle, `pitch` apart, as a way like that of a robot at `speed`. */
export function lanes(x0, y0, x1, y1, pitch, speed = 0.35) {
  const way = [],
    step = speed * STEP,
    drive = (ax, ay, bx, by) => {
      const l = Math.hypot(bx - ax, by - ay),
        th = Math.atan2(by - ay, bx - ax)
      for (let s = 0; s < l; s += step) way.push([ax + ((bx - ax) * s) / l, ay + ((by - ay) * s) / l, th])
    }
  for (let x = x0, down = true; x <= x1 + 1e-9; x += pitch, down = !down) {
    const [a, b] = down ? [y0, y1] : [y1, y0]
    drive(x, a, x, b)
    if (x + pitch <= x1 + 1e-9) drive(x, b, x + pitch, b)
  }
  return way
}
