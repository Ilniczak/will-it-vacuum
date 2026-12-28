// What is left to clean in a room, as lines to drive: along everything that stands in it, then lanes over the floor in between, then
// the patches no lane gets to. And an order that keeps the ways between them short.
import { CELL, distance, lineFree } from './grid.js'
import { FREE } from './map.js'

const LEAST = 8 // squares of dirt that make a line worth driving

/**
 * @param bot   the robot: its map, its size, and what it has cleaned so far
 * @param road  how to get everywhere from where it is, from flood()
 * @returns [{ kind: 'edge' | 'lane' | 'crumb', points: [[x, y], …], cells }], `cells` being the squares that should be clean afterwards
 */
export function chores(bot, road, room) {
  const { g, known, covered, skip, free, roomOf } = bot,
    left = new Uint8Array(g.n),
    mine = new Uint8Array(g.n),
    box = [g.nx, g.ny, 0, 0] // the part of the map this is about
  for (let c = 0; c < g.n; c++) {
    if (roomOf[c] !== room) continue
    if (free[c] && road.cost[c] < Infinity) mine[c] = free[c]
    if (known[c] !== FREE || covered[c] || skip[c]) continue
    left[c] = 1
    const i = c % g.nx,
      j = (c - i) / g.nx
    if (i < box[0]) box[0] = i
    if (j < box[1]) box[1] = j
    if (i > box[2]) box[2] = i
    if (j > box[3]) box[3] = j
  }
  if (box[0] > box[2]) return []
  const along = edges(bot, road, mine, left),
    [a, b] = [true, false].map((level) => lanes(bot, mine, left.slice(), box, level)),
    best = a.way <= b.way ? a : b,
    across = lanes(bot, mine, best.left, box, best === b)
  return inOrder(bot, [...along, ...best.jobs, ...across.jobs, ...crumbs(bot, road, best.left)])
}

// Drives a line in its head: which dirt does that take? It is no longer left afterwards.
function sweep({ g, spec }, left, points) {
  const R = spec.brush,
    m = Math.ceil(R / CELL),
    cells = []
  points.forEach(([bx, by], k) => {
    const [ax, ay] = points[Math.max(0, k - 1)],
      steps = Math.ceil(Math.hypot(bx - ax, by - ay) / CELL) || 1
    for (let s = k ? 1 : steps; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps,
        y = ay + ((by - ay) * s) / steps,
        i0 = g.i(x),
        j0 = g.j(y)
      for (let j = j0 - m; j <= j0 + m; j++)
        for (let i = i0 - m; i <= i0 + m; i++) {
          const c = j * g.nx + i
          if (!left[c] || Math.hypot(g.x(c) - x, g.y(c) - y) > R) continue
          left[c] = 0
          cells.push(c)
        }
    }
  })
  return cells
}

// Lines along walls and furniture, as long as the robot can drive them in one go, wherever there is dirt beside them.
function edges(bot, road, mine, left) {
  const { g, free, spec } = bot,
    { nx } = g,
    dirt = distance(g, left),
    rim = new Set(),
    out = []
  for (let c = nx; c < g.n - nx; c++)
    if (mine[c] && !(free[c - 1] && free[c + 1] && free[c - nx] && free[c + nx])) rim.add(c)
  let cur = -1
  for (const c of rim) if (cur < 0 || road.cost[c] < road.cost[cur]) cur = c
  while (cur >= 0) {
    let run = [],
      clean = 0
    const close = () => {
      const line = run.slice(0, run.length - clean)
      run = []
      clean = 0
      if (line.length < 5) return
      for (const points of passable(
        bot,
        straighten(
          bot,
          smooth(
            bot,
            line.map((c) => bot.spot(c, true))
          )
        )
      )) {
        const cells = sweep(bot, left, points)
        if (cells.length >= LEAST) out.push({ kind: 'edge', points, cells })
      }
    }
    let c = cur
    while (c >= 0) {
      cur = c
      rim.delete(c)
      const dirty = dirt[c] < spec.brush
      if (dirty || run.length) run.push(c)
      clean = dirty ? 0 : clean + 1
      if (clean > 9) close()
      c = neighbour(g, free, rim, c)
    }
    close()
    let best = Infinity
    const [ex, ey] = [cur % nx, (cur / nx) | 0]
    cur = -1
    for (const c of rim) {
      const d = ((c % nx) - ex) ** 2 + (((c / nx) | 0) - ey) ** 2
      if (d < best) {
        best = d
        cur = c
      }
    }
  }
  return out
}

// The next square of a rim. It may be a step farther on, but not on the other side of something.
function neighbour(g, free, set, c) {
  const { nx } = g
  let best = -1,
    bd = 9
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const d = i * i + j * j
      if (d < bd && set.has(c + j * nx + i) && (d < 3 || lineFree(g, free, c, c + j * nx + i))) {
        bd = d
        best = c + j * nx + i
      }
    }
  return best
}

// Takes the wobble out of a line that follows the edges of squares, but never at the price of getting closer to things. Corners stay.
function smooth({ map, spec, wallside }, spots) {
  const need = spec.radius + wallside - 0.005,
    was = spots.slice(),
    // Four steps make a corner of a room plain to see. Rounding it off would leave the dirt in it.
    corner = was.map(([x, y], i) => {
      const [ax, ay] = was[Math.max(0, i - 4)],
        [bx, by] = was[Math.min(was.length - 1, i + 4)]
      return (
        Math.hypot(ax + bx - 2 * x, ay + by - 2 * y) > 0.2 &&
        map.gap((ax + bx) / 2, (ay + by) / 2) > map.gap(x, y) + 0.03
      )
    })
  for (let round = 0; round < 4; round++)
    for (let i = 1; i < spots.length - 1; i++) {
      if (corner[i]) continue
      const x = (spots[i - 1][0] + 2 * spots[i][0] + spots[i + 1][0]) / 4,
        y = (spots[i - 1][1] + 2 * spots[i][1] + spots[i + 1][1]) / 4
      if (Math.hypot(x - was[i][0], y - was[i][1]) > 0.02) continue
      if (map.gap(x, y) >= Math.min(need, map.gap(...spots[i]))) spots[i] = [x, y]
    }
  return spots
}

// Fewer points where a line is straight anyway.
function straighten(bot, spots) {
  const out = [spots[0]],
    fits = (i, j) => {
      const [ax, ay] = spots[i],
        [bx, by] = spots[j],
        l = Math.hypot(bx - ax, by - ay) || 1
      for (let k = i + 1; k < j; k++)
        if (Math.abs((spots[k][0] - ax) * (by - ay) - (spots[k][1] - ay) * (bx - ax)) / l > 0.02) return false
      return bot.straight(spots[i], spots[j], bot.wallside - 0.008)
    }
  for (let i = 0; i < spots.length - 1;) {
    let j = i + 1
    while (j < spots.length - 1 && j - i < 14 && fits(i, j + 1)) j++
    out.push(spots[j])
    i = j
  }
  return bot.clearly(out)
}

// Cuts a line wherever there is no room for the robot after all.
function passable(bot, points) {
  const out = [[points[0]]]
  for (let i = 1; i < points.length; i++)
    if (bot.straight(points[i - 1], points[i], 0)) out.at(-1).push(points[i])
    else out.push([points[i]])
  return out.filter((line) => line.length > 1)
}

// Straight strokes from one side of the room to the other, each as far from the last as the brush allows.
function lanes(bot, mine, left, [i0, j0, i1, j1], level) {
  const { g, brush } = bot,
    { nx, ny } = g,
    jobs = [],
    [top, bottom, start, end, down, on, rows] = level ? [j0, j1, i0, i1, nx, 1, ny] : [i0, i1, j0, j1, 1, nx, nx]
  let way = 0
  for (let o = top; o <= bottom; o++)
    for (let ahead = Math.min(brush, rows - 1 - o); ahead >= 0; ahead--)
      for (let k = start; k <= end; k++) {
        // A run of floor, `ahead` rows further on, as long as there is dirt in this row or it soon comes back.
        const row = (o + Math.floor(ahead)) * down,
          next = (o + Math.ceil(ahead)) * down // the same one, unless the lane runs between two
        let a = -1,
          b = -1,
          many = 0
        for (; k <= end && mine[row + k * on] === 2 && mine[next + k * on] === 2 && (b < 0 || k - b < 12); k++)
          if (left[o * down + k * on]) {
            if (a < 0) a = k
            b = k
            many++
          }
        if (many < 8) continue
        const points = [a, b].map((q) => [
            (g.x(row + q * on) + g.x(next + q * on)) / 2,
            (g.y(row + q * on) + g.y(next + q * on)) / 2
          ]),
          cells = sweep(bot, left, points)
        if (cells.length < 3 * LEAST) continue
        jobs.push({ kind: 'lane', points, cells })
        way += (b - a) * CELL + 0.6 // and the way to the next one
      }
  return { jobs, way, left }
}

// From place to place until the brush has been over all of a patch, or something is in the way.
function crumbs(bot, road, left) {
  const { g, spec } = bot,
    { nx } = g,
    out = []
  for (let c = 0; c < g.n; c++) {
    if (!left[c]) continue
    const group = [c]
    left[c] = 0
    for (let k = 0; k < group.length; k++)
      for (const o of [-1, 1, -nx, nx]) {
        const q = group[k] + o
        if (left[q]) {
          left[q] = 0
          group.push(q)
        }
      }
    if (group.length < LEAST) continue
    let rest = []
    for (const q of group) {
      const s = place(bot, road, q)
      if (s) rest.push(s)
    }
    if (rest.length < LEAST) continue
    // The one farthest from the middle is an end, and from an end there is no need to come back.
    const mx = rest.reduce((sum, s) => sum + s.x, 0) / rest.length,
      my = rest.reduce((sum, s) => sum + s.y, 0) / rest.length,
      points = [],
      cells = []
    let at = rest.reduce((a, b) => (Math.hypot(b.x - mx, b.y - my) > Math.hypot(a.x - mx, a.y - my) + 1e-6 ? b : a))
    while (at) {
      const { x, y, cell } = at
      points.push([x, y])
      cells.push(cell)
      rest = rest.filter((s) => {
        if (s === at) return false
        if (Math.hypot(g.x(s.cell) - x, g.y(s.cell) - y) > spec.brush) return true
        cells.push(s.cell)
      })
      // Next, the place that takes the most for the way there.
      let best = 0
      at = null
      for (const s of rest) {
        const many = rest.filter((o) => Math.hypot(g.x(o.cell) - s.x, g.y(o.cell) - s.y) <= spec.brush).length,
          worth = many / (Math.hypot(s.x - x, s.y - y) + 0.1)
        if (worth > best && bot.straight([x, y], [s.x, s.y])) {
          best = worth
          at = s
        }
      }
    }
    if (cells.length >= LEAST) out.push({ kind: 'crumb', points, cells })
  }
  return out
}

// Where to stand so that the brush gets to a square: the roomiest place there is. Null if there is none.
function place({ g, map, spec, wallside }, road, cell) {
  const { nx } = g,
    x = g.x(cell),
    y = g.y(cell),
    m = Math.ceil(spec.brush / CELL)
  let best = null,
    room = spec.radius + wallside - 0.005
  for (let j = -m; j <= m; j++)
    for (let i = -m; i <= m; i++) {
      const c = cell + j * nx + i
      if (!(road.cost[c] < Infinity)) continue
      // As far towards the dirt as it needs to go, but not out of the square.
      const px = g.x(c),
        py = g.y(c),
        d = Math.hypot(x - px, y - py),
        short = Math.max(0, d - spec.brush)
      if (short > CELL / 2) continue
      const k = d ? short / d : 0,
        sx = px + (x - px) * k,
        sy = py + (y - py) * k,
        free = Math.min(map.gap(sx, sy), spec.radius + 0.1) - d * 0.05
      if (free > room) {
        room = free
        best = { cell, x: sx, y: sy }
      }
    }
  return best
}

// The nearest job next, and then better: turn parts of the round around as long as that makes it shorter.
function inOrder({ g, pass, x, y }, jobs) {
  const ends = [
      [
        [x, y],
        [x, y]
      ],
      ...jobs.map(({ points }) => [points[0], points.at(-1)])
    ],
    n = ends.length,
    d = new Float32Array(4 * n * n)
  for (let a = 0; a < 2 * n; a++)
    for (let b = 0; b < a; b++) {
      const [px, py] = ends[a >> 1][a & 1],
        [qx, qy] = ends[b >> 1][b & 1],
        straight = lineFree(g, pass, g.at(px, py), g.at(qx, qy))
      d[a * 2 * n + b] = d[b * 2 * n + a] = Math.hypot(px - qx, py - qy) * (straight ? 1 : 1.5) + (straight ? 0 : 0.3)
    }
  const way = (a, b) => d[a * 2 * n + b],
    round = [0], // the end at which each job begins; it leaves at the other one
    todo = new Set(jobs.map((_, i) => i + 1))
  while (todo.size) {
    const from = round.at(-1) ^ 1
    let best = -1
    for (const i of todo)
      for (const e of [2 * i, 2 * i + 1]) if (best < 0 || way(from, e) < way(from, best) - 1e-6) best = e
    todo.delete(best >> 1)
    round.push(best)
  }
  for (let better = true, k = 0; better && k < 30; k++) {
    better = false
    for (let i = 1; i < n; i++)
      for (let j = i; j < n; j++) {
        const before = round[i - 1] ^ 1,
          after = round[j + 1],
          now = way(before, round[i]) + (j + 1 < n ? way(round[j] ^ 1, after) : 0),
          then = way(before, round[j] ^ 1) + (j + 1 < n ? way(round[i], after) : 0)
        if (then > now - 1e-4) continue
        round.splice(
          i,
          j - i + 1,
          ...round
            .slice(i, j + 1)
            .reverse()
            .map((e) => e ^ 1)
        )
        better = true
      }
  }
  return round.slice(1).map((e) => {
    const job = jobs[(e >> 1) - 1]
    return e & 1 ? { ...job, points: job.points.toReversed() } : job
  })
}
