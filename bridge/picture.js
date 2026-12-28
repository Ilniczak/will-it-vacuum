// What the robot knows, for whoever wants to look at it from outside: its map and the way it is about to go, in the axes of the bridge.
import { CELL } from '../src/grid.js'
import { FREE, WALL } from '../src/map.js'

/**
 * @returns { x, y, cell, nx, ny, cells, way }: the lower left corner of the part it has seen, squares row by row from there, packed as
 *          [value, how many, value, how many, ...] with -1 unknown, 0 free, 50 clean, 100 a wall; and the way as [[x, y], ...]
 */
export function picture({ g, map, covered, path = [], leg = 0, x, y }) {
  const known = map?.known,
    box = [g.nx, g.ny, -1, -1]
  for (let c = 0; c < g.n; c++) {
    if (!(known?.[c] || covered[c])) continue
    const i = c % g.nx,
      j = (c - i) / g.nx
    box[0] = Math.min(box[0], i)
    box[1] = Math.min(box[1], j)
    box[2] = Math.max(box[2], i)
    box[3] = Math.max(box[3], j)
  }
  const [i0, j0, i1, j1] = box,
    cells = []
  // The page has y down, a map in ROS y up: so the last row goes first.
  for (let j = j1; j >= j0; j--)
    for (let i = i0; i <= i1; i++) {
      const c = j * g.nx + i,
        v = known?.[c] === WALL ? 100 : covered[c] ? 50 : known?.[c] === FREE ? 0 : -1
      if (cells.at(-2) === v) cells[cells.length - 1]++
      else cells.push(v, 1)
    }
  return {
    x: g.x0 + i0 * CELL,
    y: -(g.y0 + (j1 + 1) * CELL),
    cell: CELL,
    nx: Math.max(0, i1 - i0 + 1),
    ny: Math.max(0, j1 - j0 + 1),
    cells,
    way: [[x, -y], ...path.slice(leg).map(([px, py]) => [px, -py])]
  }
}
