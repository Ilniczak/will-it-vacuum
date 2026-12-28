// From a plan to the grid the simulation lives in: which 2 cm squares of floor are taken at robot height, and whose room they are.
import { dockOf, ground, shapesOf } from '../clearance.js'
import { distance } from '../grid.js'
import { ROBOT } from '../spec.js'
import { DOCK, HALF, expand, label } from './plan.js'
import { solids } from './solids.js'

export { solids }

// Plans are drawn in whole and half centimetres. The grid stands 2.5 mm beside them, so that no edge ever runs through the middle of a
// square, where rounding would decide.
const CELL = 0.02,
  MARGIN = 0.3025

/**
 * @param plan   a plan as described in plan.js
 * @param robot  { radius, height }: a lower robot fits under more furniture
 * @returns { flat, dock, world }: the built plan, the dock (found if the plan has none, null if nowhere fits), and the data GridWorld takes
 */
export function compile(plan, robot = ROBOT) {
  const flat = expand(plan),
    [bx0, by0, bx1, by1] = flat.bounds,
    x0 = bx0 - MARGIN,
    y0 = by0 - MARGIN
  const nx = Math.ceil((bx1 - bx0 + 2 * MARGIN) / CELL),
    ny = Math.ceil((by1 - by0 + 2 * MARGIN) / CELL),
    solid = new Uint8Array(nx * ny),
    roomOf = new Int8Array(nx * ny).fill(-1)
  const cells = (ax, ay, bx, by, visit) => {
    for (let j = Math.max(0, Math.floor((ay - y0) / CELL)); j <= Math.min(ny - 1, Math.floor((by - y0) / CELL)); j++)
      for (let i = Math.max(0, Math.floor((ax - x0) / CELL)); i <= Math.min(nx - 1, Math.floor((bx - x0) / CELL)); i++)
        visit(j * nx + i, x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL)
  }
  flat.rooms.forEach((r, k) => {
    for (const q of r.rects)
      cells(...q, (c, x, y) => {
        if (roomOf[c] < 0 && x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]) roomOf[c] = k
      })
  })

  // A square is taken when its middle is, give or take 5 mm. Things thinner than a square have to count as a little fatter than they
  // are, or they would slip through.
  const shapes = solids(flat, robot.height),
    { polys, circles } = shapes,
    slack = (half) => Math.max(0.005, 0.71 * CELL - half)
  for (const p of polys) {
    const xs = p.map((q) => q[0]),
      ys = p.map((q) => q[1]),
      edges = p.map((a, i) => {
        const b = p[(i + 1) % p.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1])
        return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]
      }),
      deep = ([ax, ay, ux, uy], [x, y]) => ux * (y - ay) - uy * (x - ax),
      more = slack(Math.min(...edges.map((e) => Math.max(...p.map((q) => deep(e, q))))) / 2)
    cells(Math.min(...xs) - CELL, Math.min(...ys) - CELL, Math.max(...xs) + CELL, Math.max(...ys) + CELL, (c, x, y) => {
      if (edges.every((e) => deep(e, [x, y]) >= -more)) solid[c] = 1
    })
  }
  for (const [cx, cy, r] of circles)
    cells(cx - r - CELL, cy - r - CELL, cx + r + CELL, cy + r + CELL, (c, x, y) => {
      if (Math.hypot(x - cx, y - cy) <= r + slack(r)) solid[c] = 1
    })

  const open = new Float64Array(flat.rooms.length)
  for (let c = 0; c < roomOf.length; c++) if (roomOf[c] >= 0 && !solid[c]) open[roomOf[c]] += CELL * CELL
  const rooms = flat.rooms.map((r, i) => ({
    name: { en: label(r.name, 'en'), pl: label(r.name, 'pl') },
    m2: Math.round(area(r.rects) * 100) / 100,
    open: open[i]
  }))
  const world = { cell: CELL, x0, y0, nx, ny, rooms, solid, roomOf, shapes }
  return { flat, world, dock: flat.dock || findDock(flat, world, robot) }
}

// Inside measure of a room made of rectangles: their union, less the half walls around it. Between two cuts nothing changes, so one
// look into every field of that grid gives the exact answer.
function area(rects) {
  const inside = (x, y) => rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d),
    cuts = (a, b) =>
      [...new Set(rects.flatMap((r) => [r[a], r[b]].flatMap((v) => [v - HALF, v, v + HALF])))].sort((p, q) => p - q),
    xs = cuts(0, 2),
    ys = cuts(1, 3)
  let sum = 0
  for (let j = 1; j < ys.length; j++)
    for (let i = 1; i < xs.length; i++) {
      const x = (xs[i - 1] + xs[i]) / 2,
        y = (ys[j - 1] + ys[j]) / 2
      if (inside(x, y) && inside(x - HALF, y) && inside(x + HALF, y) && inside(x, y - HALF) && inside(x, y + HALF))
        sum += (xs[i] - xs[i - 1]) * (ys[j] - ys[j - 1])
    }
  return sum
}

const COARSE = 0.05, // metres: squares that are enough to see what hangs together
  WIDE = 0.5, // metres across: a robot of that size should not mind the dock either
  TRIED = 8, // places for the dock looked at in full
  AWAY = 0.5, // metres between any two of them
  TAKEN = 0.25 // square metres that a dock may take from a robot: a little more than the floor right around it

/** How much floor does a robot lose because a dock stands there? It may be in the way to a whole room. */
function costs({ x0, y0, nx, ny, cell, shapes }, robot) {
  const grid = { x0, y0, nx: Math.floor((nx * cell) / COARSE), ny: Math.floor((ny * cell) / COARSE), cell: COARSE },
    list = shapesOf(shapes, 'wall'),
    free = new Map() // without any dock, by size of robot
  return (dock, [x, y]) => {
    const at = Math.floor((y - y0) / COARSE) * grid.nx + Math.floor((x - x0) / COARSE),
      from = [{ at, out: 0, width: Infinity }],
      many = (mask) => mask.reduce((sum, v) => sum + v, 0)
    let worst = 0
    for (const wide of new Set([2 * ROBOT.radius, Math.max(WIDE, 2 * robot.radius)])) {
      if (!free.get(wide)?.[at]) free.set(wide, ground(grid, list, from, wide))
      const left = ground(grid, [...list, dockOf(dock)], from, wide)
      worst = Math.max(worst, (many(free.get(wide)) - many(left)) * COARSE * COARSE)
    }
    return worst
  }
}

/**
 * A place for the dock: back to a wall, away from doors, with room to drive out, in the part of the flat the robot can mostly reach, and
 * not in anybody's way. The same for robots of all sizes, except where it does not suit this one.
 */
export function findDock(flat, world, robot = ROBOT) {
  const { cell, x0, y0, nx, ny, solid, roomOf } = world,
    gap = distance({ nx, ny, n: nx * ny }, solid, cell),
    at = (x, y) => {
      const i = Math.floor((x - x0) / cell),
        j = Math.floor((y - y0) / cell)
      return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i
    }
  // Patches of floor the robot could roam; the dock belongs in the biggest.
  const part = new Int32Array(nx * ny),
    sizes = [0],
    queue = new Int32Array(nx * ny)
  const indoors = (c) => gap[c] >= robot.radius + 0.04 && roomOf[c] >= 0
  for (let s = 0; s < part.length; s++) {
    if (part[s] || !indoors(s)) continue
    const id = sizes.length
    let n = 0
    part[s] = id
    queue[n++] = s
    for (let k = 0; k < n; k++)
      for (const o of [-1, 1, -nx, nx]) {
        const c = queue[k] + o
        if (!part[c] && indoors(c)) {
          part[c] = id
          queue[n++] = c
        }
      }
    sizes.push(n)
  }
  const main = sizes.indexOf(Math.max(...sizes))
  if (!main) return null
  const doors = flat.walls.flatMap((w) => {
    const l = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1])
    return w.openings
      .filter((o) => !(o.sill > 0))
      .map((o) => {
        const k = (o.at + o.w / 2) / l
        return [w.from[0] + (w.to[0] - w.from[0]) * k, w.from[1] + (w.to[1] - w.from[1]) * k, o.w / 2]
      })
  })
  const places = []
  for (const { rects } of flat.rooms)
    for (const [a, b, c, d] of rects)
      for (const [x, y, ux, uy, len, heading] of [
        [a, b + HALF, 1, 0, c - a, 90],
        [a, d - HALF, 1, 0, c - a, 270],
        [a + HALF, b, 0, 1, d - b, 0],
        [c - HALF, b, 0, 1, d - b, 180]
      ]) {
        const h = (heading * Math.PI) / 180,
          fx = Math.round(Math.cos(h)),
          fy = Math.round(Math.sin(h))
        for (let s = 0.3; s <= len - 0.3; s += 0.1) {
          const px = x + ux * s + fx * (DOCK[1] / 2 + 0.01),
            py = y + uy * s + fy * (DOCK[1] / 2 + 0.01),
            spots = [-1, 0, 1].map((k) => [px + (ux * k * DOCK[0]) / 2, py + (uy * k * DOCK[0]) / 2])
          if (
            spots.some(([qx, qy]) => {
              const front = at(qx + fx * 0.03, qy + fy * 0.03),
                back = at(qx - fx * 0.12, qy - fy * 0.12)
              return front < 0 || back < 0 || solid[front] || !solid[back]
            })
          )
            continue
          const near = Math.min(...doors.map(([dx, dy, half]) => Math.hypot(dx - px, dy - py) - half))
          if (near < 0.35) continue
          // How much room there is on the way out, for a robot of this size, and whether it leads to where the others are.
          const way = (radius) => {
            const start = DOCK[1] / 2 + radius + 0.015
            let open = Infinity
            for (let f = start; f < start + 0.9; f += 0.05) {
              const q = at(px + fx * f, py + fy * f)
              if (q < 0 || (f > start + 0.1 && part[q] !== main)) return 0
              open = Math.min(open, gap[q])
            }
            return open
          }
          if (way(robot.radius) < robot.radius + 0.005) continue
          const open = way(ROBOT.radius)
          const score =
            Math.min(open, 0.35) * 2 + Math.min(near, 1) * 0.2 + Math.min(gap[at(px + fx * 0.8, py + fy * 0.8)], 0.8)
          places.push({
            score,
            dock: { at: [Math.round(px * 1000) / 1000, Math.round(py * 1000) / 1000], heading, size: DOCK },
            front: [px + fx * 0.5, py + fy * 0.5]
          })
        }
      }
  // The best one that is in nobody's way, or else the one that is the least.
  const cost = costs(world, robot),
    tried = []
  let best = null
  places.sort((p, q) => (Math.abs(q.score - p.score) > 1e-6 ? q.score - p.score : 0))
  for (const p of places) {
    if (tried.some((q) => Math.hypot(p.dock.at[0] - q.at[0], p.dock.at[1] - q.at[1]) < AWAY)) continue
    const lost = cost(p.dock, p.front)
    if (!best || lost < best.lost) best = { lost, dock: p.dock }
    if (lost <= TAKEN || tried.push(p.dock) === TRIED) break
  }
  return best && best.dock
}
