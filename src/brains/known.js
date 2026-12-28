// The yardstick: what a robot could do if it had the map of the flat from the start and always knew where it is. No robot that sees a
// flat for the first time can expect to do better, so the others are measured by it. It is not a brain, for a brain never gets to see the
// flat: tools/bench.mjs and the arena put it in themselves.
//
// It drives like flatbot and draws the same lines in every room: along the walls, then lanes back and forth (boustrophedon, after
// H. Choset and P. Pignon 1998), in the better of two directions. What it does not have to do is look around, and the order of the lines is
// worked out once for the whole flat, as a round trip of the travelling salesman: the nearest next, then parts of the round are turned
// about or moved for as long as that saves time, and a few shakes get it out of dead ends. A good order, not a proven best one.
import { chores } from '../chores.js'
import { flood } from '../grid.js'
import { Robot } from '../robot.js'
import { V_MAX, W_MAX, random, wrap } from '../vacuum.js'

const EVERY = 0.25, // metres between the places it has looked around from
  STOP = 0.5, // seconds to stop and to start again
  BENT = 1.5, // more, if the way there is not straight
  SHAKES = 200 // tries to improve a round that cannot be improved step by step

export class Known extends Robot {
  constructor(world, options) {
    super(world, { ...options, sense: 'ideal', locate: 'perfect' })
    // Yesterday's map: it stands everywhere for a moment and looks.
    const { x, y, th } = this,
      reach = world.reach(x, y),
      every = Math.round(EVERY / world.cell)
    for (let j = 0; j < world.ny; j += every)
      for (let i = 0; i < world.nx; i += every) {
        if (!reach[j * world.nx + i]) continue
        Object.assign(this, { x: world.x0 + (i + 0.5) * world.cell, y: world.y0 + (j + 0.5) * world.cell })
        for (let k = 0; k < 4; k++) this._look()
      }
    Object.assign(this, { x, y, th })
    this._look()
  }

  _explore() {
    return false
  }

  // It has seen everything, so whatever happens, the rest of the round stays as good as it was.
  _replan() {
    this._decide()
  }

  // Seen from close by, a line can turn out to be a few millimetres too tight somewhere. There it is moved, or else cut.
  _mended({ kind, points, cells }) {
    const { g } = this,
      line = this.clearly(points),
      parts = [[line[0]]]
    for (let i = 1; i < line.length; i++)
      if (this.straight(line[i - 1], line[i], 0)) parts.at(-1).push(line[i])
      else parts.push([line[i]])
    return parts
      .filter((part) => part.length > 1)
      .map((part) => ({
        kind,
        points: part,
        cells: cells.filter((c) => part.some(([x, y]) => Math.hypot(g.x(c) - x, g.y(c) - y) < 0.5))
      }))
  }

  _clean(road) {
    const fits = ({ points }) => this.fits(points)
    this.jobs = this.jobs.flatMap((job) => (fits(job) ? job : this._mended(job)))
    if (this._next(road)) return true
    this.jobs = tour(
      this,
      [...new Set(this.roomOf)].flatMap((room) => chores(this, road, room).filter(fits))
    )
    return this._next(road)
  }
}

/** The jobs in the order of a short round trip from here to the dock, each from the better end. */
function tour({ g, pass, clear, x, y, th, home }, jobs) {
  // Every job has two ends, 2k and 2k + 1, with the direction in which one leaves the line there. The first is where it stands now and
  // the last the dock, and both of those stay where they are.
  const out = ([bx, by], [ax, ay] = []) => ({
      x: bx,
      y: by,
      th: ax === undefined ? null : Math.atan2(by - ay, bx - ax)
    }),
    bend = (a, b) => (a === null || b === null ? 0 : Math.abs(wrap(a - b))),
    here = { x, y, th },
    dock = { x: home.x + 0.4 * Math.cos(home.th), y: home.y + 0.4 * Math.sin(home.th), th: home.th },
    ends = [here, here, ...jobs.flatMap(({ points: p }) => [out(p[0], p[1]), out(p.at(-1), p.at(-2))]), dock, dock],
    m = ends.length,
    n = m / 2,
    far = new Float32Array(m * m)
  ends.forEach((a, i) => {
    const { cost } = flood(g, pass, clear, g.at(a.x, a.y), { easy: 0 })
    ends.forEach((b, k) => {
      const way = Math.hypot(b.x - a.x, b.y - a.y),
        long = Math.max(way, cost[g.at(b.x, b.y)]),
        to = way < 0.02 ? null : Math.atan2(b.y - a.y, b.x - a.x),
        into = b.th === null ? null : b.th + Math.PI,
        turns = to === null ? bend(a.th, into) : bend(a.th, to) + bend(to, into)
      far[i * m + k] = Math.min(1e4, long / V_MAX) + turns / W_MAX + STOP + (long > 1.1 * way + 0.05 ? BENT : 0)
    })
  })
  for (let a = 0; a < m; a++)
    for (let b = 0; b < a; b++) far[a * m + b] = far[b * m + a] = (far[a * m + b] + far[b * m + a]) / 2
  const time = (a, b) => far[a * m + b]
  // The end at which it begins each job. It leaves at the other one, a ^ 1.
  const round = [0],
    todo = new Set(Array.from({ length: n - 2 }, (_, k) => k + 1))
  while (todo.size) {
    const from = round.at(-1) ^ 1
    let best = -1
    for (const k of todo) for (const e of [2 * k, 2 * k + 1]) if (best < 0 || time(from, e) < time(from, best)) best = e
    todo.delete(best >> 1)
    round.push(best)
  }
  round.push(m - 2)
  return shaken(round, time)
    .slice(1, -1)
    .map((e) => {
      const job = jobs[(e >> 1) - 1]
      return e & 1 ? { ...job, points: job.points.toReversed() } : job
    })
}

// The best round after a number of shakes: two neighbouring parts change places, and then it is shortened again.
function shaken(round, time) {
  const luck = random(1),
    all = (round) => round.reduce((sum, e, k) => (k ? sum + time(round[k - 1] ^ 1, e) : 0), 0)
  shorten(round, time)
  let best = round,
    least = all(best)
  for (let k = 0; k < SHAKES && best.length > 8; k++) {
    const from = 1 + Math.floor(luck() * (best.length - 4)),
      many = Math.min(30, best.length - 1 - from),
      [a, b] = [0, 1].map(() => from + 1 + Math.floor(luck() * (many - 1))).sort((a, b) => a - b),
      next = [...best.slice(0, from), ...best.slice(a, b + 1), ...best.slice(from, a), ...best.slice(b + 1)]
    shorten(next, time, from - 1, from + many + 1)
    const now = all(next)
    if (now >= least) continue
    best = next
    least = now
  }
  return best
}

// Turns parts of the round about (2-opt) and moves short ones to a better place, either way round (Or-opt), until neither helps. It looks
// only at parts that begin between `lo` and `hi`: if everything else was as good as it gets before, that is enough.
function shorten(round, time, lo = 1, hi = round.length) {
  const n = round.length,
    step = (i) => time(round[i] ^ 1, round[i + 1]),
    about = (part) => part.toReversed().map((e) => e ^ 1)
  for (let better = true; better;) {
    better = false
    for (let i = Math.max(1, lo); i < Math.min(hi, n - 1); i++)
      for (let k = i; k < n - 1; k++) {
        const saves = step(i - 1) + step(k) - time(round[i - 1] ^ 1, round[k] ^ 1) - time(round[i], round[k + 1])
        if (saves < 1e-3) continue
        round.splice(i, k - i + 1, ...about(round.slice(i, k + 1)))
        better = true
      }
    for (let size = 1; size <= 4; size++)
      for (let i = Math.max(1, lo); i < Math.min(hi, n - size); i++) {
        const part = round.slice(i, i + size),
          gain = step(i - 1) + step(i + size - 1) - time(round[i - 1] ^ 1, round[i + size])
        let best = 1e-3,
          at = -1,
          turned
        for (let k = 0; k < n - 1; k++) {
          if (k >= i - 1 && k < i + size) continue
          const [first, last] = [part[0], part[size - 1] ^ 1],
            as = gain + step(k) - time(round[k] ^ 1, first) - time(last, round[k + 1]),
            other = gain + step(k) - time(round[k] ^ 1, last) - time(first, round[k + 1])
          if (Math.max(as, other) <= best) continue
          best = Math.max(as, other)
          at = k
          turned = other > as
        }
        if (at < 0) continue
        round.splice(i, size)
        round.splice(at < i ? at + 1 : at + 1 - size, 0, ...(turned ? about(part) : part))
        better = true
      }
  }
}
