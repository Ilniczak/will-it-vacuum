// Homes that nobody drew for flatbot. A plan knows rooms made of rectangles and walls of 12 cm; other people's homes have walls as thin
// as a line or as thick as a forearm. So these come as a *flat*, the thing expand() makes of a plan: rooms, walls with their openings,
// furniture. From there on nothing knows the difference: solids(), the exports and the 3D view take a flat.
//
//   { name, height, rooms: [{ name, kind, floor, poly, rects }], walls, furniture, dock, bounds, problems }
//
// `poly` is the floor of a room as its source has it, [[x, y], ...]; `rects` covers the same floor with rectangles.
import { findDock, solids } from '../../src/plan/compile.js'
import { HALF, label } from '../../src/plan/plan.js'
import { ROBOT } from '../../src/spec.js'
import { GridWorld } from '../../src/world.js'

export const areaOf = (poly) =>
  Math.abs(
    poly.reduce((s, [x, y], i) => s + x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y, 0) / 2
  )

export function inside(poly, x, y) {
  let odd = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i],
      [bx, by] = poly[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd
  }
  return odd
}

/** Is a place on the floor of a room from a plan? Its rectangles run to the middle of the walls, its floor does not. */
const isIn = (rects, x, y) =>
  [-HALF, HALF].every((p) =>
    [-HALF, HALF].every((q) => rects.some(([a, b, c, d]) => x + p > a && x + p < c && y + q > b && y + q < d))
  )

/** The same floor as rectangles. Exact when every wall runs along the page; slanted ones become steps between the corners. */
export function rectsOf(poly) {
  const cuts = (k) => [...new Set(poly.map((p) => p[k]))].sort((a, b) => a - b),
    xs = cuts(0),
    ys = cuts(1),
    out = []
  let open = [] // rectangles that may still grow downwards
  for (let j = 1; j < ys.length; j++) {
    const row = []
    for (let i = 1; i < xs.length; i++) {
      if (!inside(poly, (xs[i - 1] + xs[i]) / 2, (ys[j - 1] + ys[j]) / 2)) continue
      const last = row.at(-1)
      if (last && last[1] === xs[i - 1]) last[1] = xs[i]
      else row.push([xs[i - 1], xs[i]])
    }
    open = row.map(([a, b]) => {
      const above = open.find((r) => r[0] === a && r[2] === b)
      if (above) above[3] = ys[j]
      else out.push([a, ys[j - 1], b, ys[j]])
      return above || out.at(-1)
    })
  }
  return out
}

/**
 * The flat as squares of floor, the way compile() does it for a plan: the same squares for the same shapes, but of any size and with
 * rooms of any shape. `leaks` tells that the floor runs on to the edge of the page, so a wall is missing somewhere.
 */
export function gridOf(flat, robot = ROBOT, cell = 0.02) {
  const [bx0, by0, bx1, by1] = flat.bounds,
    x0 = bx0 - 0.3025, // as in compile(): no edge that is drawn in whole centimetres runs through the middle of a square
    y0 = by0 - 0.3025,
    nx = Math.ceil((bx1 - bx0 + 0.605) / cell),
    ny = Math.ceil((by1 - by0 + 0.605) / cell),
    solid = new Uint8Array(nx * ny),
    roomOf = new Int8Array(nx * ny).fill(-1),
    shapes = solids(flat, robot.height),
    { polys, circles } = shapes,
    slack = (half) => Math.max(cell / 4, 0.71 * cell - half)
  const cells = (ax, ay, bx, by, visit) => {
    for (let j = Math.max(0, Math.floor((ay - y0) / cell)); j <= Math.min(ny - 1, Math.floor((by - y0) / cell)); j++)
      for (let i = Math.max(0, Math.floor((ax - x0) / cell)); i <= Math.min(nx - 1, Math.floor((bx - x0) / cell)); i++)
        visit(j * nx + i, x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)
  }
  const around = (poly) => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...poly.map((p) => p[k % 2])))
  flat.rooms.forEach(({ poly, rects }, k) => {
    if (!poly) {
      for (const q of rects)
        cells(...q, (c, x, y) => {
          if (roomOf[c] < 0 && isIn(rects, x, y)) roomOf[c] = k
        })
      return
    }
    // Row by row, from where the outline comes into it to where it leaves it again.
    for (let j = 0; j < ny; j++) {
      const y = y0 + (j + 0.5) * cell,
        ends = poly
          .flatMap(([ax, ay], n) => {
            const [bx, by] = poly[(n + 1) % poly.length]
            return ay > y !== by > y ? [((bx - ax) * (y - ay)) / (by - ay) + ax] : []
          })
          .sort((p, q) => p - q)
      for (let e = 0; e < ends.length; e += 2)
        for (
          let i = Math.max(0, Math.ceil((ends[e] - x0) / cell - 0.5));
          i < nx && x0 + (i + 0.5) * cell < ends[e + 1];
          i++
        )
          if (roomOf[j * nx + i] < 0) roomOf[j * nx + i] = k
    }
  })
  for (const p of polys) {
    const edges = p.map((a, i) => {
        const b = p[(i + 1) % p.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1])
        return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l]
      }),
      deep = ([ax, ay, ux, uy], [x, y]) => ux * (y - ay) - uy * (x - ax),
      more = slack(Math.min(...edges.map((e) => Math.max(...p.map((q) => deep(e, q))))) / 2),
      [ax, ay, bx, by] = around(p)
    cells(ax - cell, ay - cell, bx + cell, by + cell, (c, x, y) => {
      if (edges.every((e) => deep(e, [x, y]) >= -more)) solid[c] = 1
    })
  }
  for (const [cx, cy, r] of circles)
    cells(cx - r - cell, cy - r - cell, cx + r + cell, cy + r + cell, (c, x, y) => {
      if (Math.hypot(x - cx, y - cy) <= r + slack(r)) solid[c] = 1
    })

  // Doorsteps belong to no room in most sources. They go to the room one steps into from them.
  const queue = new Int32Array(nx * ny)
  let count = 0,
    leaks = false
  for (let c = 0; c < roomOf.length; c++) if (roomOf[c] >= 0 && !solid[c]) queue[count++] = c
  for (let k = 0; k < count; k++) {
    const c = queue[k],
      i = c % nx
    if (i === 0 || i === nx - 1 || c < nx || c >= nx * (ny - 1)) {
      leaks = true
      continue
    }
    for (const o of [-1, 1, -nx, nx])
      if (roomOf[c + o] < 0 && !solid[c + o]) {
        roomOf[c + o] = roomOf[c]
        queue[count++] = c + o
      }
  }

  const open = new Float64Array(flat.rooms.length)
  for (let c = 0; c < roomOf.length; c++) if (roomOf[c] >= 0 && !solid[c]) open[roomOf[c]] += cell * cell
  const rooms = flat.rooms.map((r, i) => ({
    name: { en: label(r.name, 'en'), pl: label(r.name, 'pl') },
    m2: Math.round((r.poly ? areaOf(r.poly) : open[i]) * 100) / 100,
    open: open[i]
  }))
  return { cell, x0, y0, nx, ny, rooms, solid, roomOf, shapes, leaks }
}

/**
 * The flat with a dock in it, as a robot of the usual size would like it, or null when there is no place for one. It is chosen once, for
 * the usual robot, and then stands there for robots of every size: only then can they be compared.
 */
export function docked(flat) {
  if (flat.dock) return flat
  const grid = gridOf(flat),
    dock = findDock(flat, grid)
  if (!dock) return null
  // findDock() keeps the 6 cm to a wall that a wall in a plan needs. Behind a thinner one the dock would stand in the open.
  const a = (dock.heading * Math.PI) / 180,
    back = [Math.round(-Math.cos(a)), Math.round(-Math.sin(a))],
    taken = (x, y) =>
      grid.solid[Math.floor((y - grid.y0) / grid.cell) * grid.nx + Math.floor((x - grid.x0) / grid.cell)],
    at = [...dock.at]
  for (let k = 0; k < 12; k++) {
    const x = at[0] + back[0] * (dock.size[1] / 2 + 0.01),
      y = at[1] + back[1] * (dock.size[1] / 2 + 0.01)
    if ([-1, 0, 1].some((s) => taken(x + (s * back[1] * dock.size[0]) / 2, y + (s * back[0] * dock.size[0]) / 2))) break
    at[0] += back[0] * 0.005
    at[1] += back[1] * 0.005
  }
  return { ...flat, dock: { ...dock, at: at.map((v) => Math.round(v * 1000) / 1000) } }
}

/** A world to drive in, like worldFrom() makes of a plan. Throws when there is no place for the dock. */
export function worldOf(flat, spec = ROBOT, cell = 0.02) {
  const home = docked(flat)
  if (!home) throw new Error(`${label(flat.name)} has no place for the dock`)
  return Object.assign(new GridWorld(gridOf(home, spec, cell), home.dock, spec), { flat: home })
}
