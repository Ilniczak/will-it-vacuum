// The flat as a map for ROS 2 (nav2 map_server, AMCL): what a laser at the robot's own laser height would find, in 5 cm squares.
import { ROBOT } from '../../spec.js'
import { solids } from '../compile.js'
import { roomAt } from '../plan.js'
import { num } from './xml.js'

const CELL = 0.05,
  MARGIN = 5, // squares of unknown around the flat
  SLACK = 0.006 // as in compile.js: a crack this narrow is no way through
const WALL = 0,
  UNKNOWN = 205,
  FREE = 254 // the greys map_server has always used

/**
 * @returns { nx, ny, x0, y0, data }: greys row by row from the top of the picture, which is the top of the plan. x0, y0 is the lower
 *   left corner in the frame of build.js: y up.
 */
export function raster(flat, dock, height) {
  const [bx0, by0, bx1, by1] = flat.bounds,
    // The picture starts on a whole number of squares, so that the origin in the file is a round number.
    i0 = Math.floor(bx0 / CELL) - MARGIN,
    j0 = Math.floor(by0 / CELL) - MARGIN,
    nx = Math.ceil(bx1 / CELL) + MARGIN - i0,
    ny = Math.ceil(by1 / CELL) + MARGIN - j0,
    x = (i) => (i0 + i + 0.5) * CELL,
    y = (j) => (j0 + j + 0.5) * CELL,
    data = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) data[j * nx + i] = roomAt(flat.rooms, x(i), y(j)) < 0 ? UNKNOWN : FREE

  const fill = (ax, ay, bx, by, inside) => {
    for (let j = Math.max(0, Math.floor(ay / CELL) - j0); j <= Math.min(ny - 1, Math.floor(by / CELL) - j0); j++)
      for (let i = Math.max(0, Math.floor(ax / CELL) - i0); i <= Math.min(nx - 1, Math.floor(bx / CELL) - i0); i++)
        if (inside(x(i), y(j))) data[j * nx + i] = WALL
  }
  const { polys, circles } = solids(flat, height)
  if (dock) {
    const a = (dock.heading * Math.PI) / 180,
      c = Math.cos(a) / 2,
      s = Math.sin(a) / 2,
      [w, d] = dock.size,
      corner = (u, v) => [dock.at[0] + u * d * c - v * w * s, dock.at[1] + u * d * s + v * w * c]
    polys.push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)])
  }
  // A square is taken when its middle is. Things thinner than a square count as one square thick, or they would fall through.
  for (const p of polys) {
    const edges = p.map((a, i) => {
        const b = p[(i + 1) % p.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1])
        return [a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l]
      }),
      spare = Math.max(SLACK, (CELL - Math.min(...edges.map((e) => e[4]))) / 2 + 1e-9),
      xs = p.map((q) => q[0]),
      ys = p.map((q) => q[1])
    fill(Math.min(...xs) - CELL, Math.min(...ys) - CELL, Math.max(...xs) + CELL, Math.max(...ys) + CELL, (px, py) =>
      edges.every(([ax, ay, ux, uy]) => ux * (py - ay) - uy * (px - ax) >= -spare)
    )
  }
  for (const [cx, cy, r] of circles) {
    fill(cx - r, cy - r, cx + r, cy + r, (px, py) => Math.hypot(px - cx, py - cy) <= r)
    fill(cx, cy, cx, cy, () => true) // a thin leg still gets the square it stands in
  }
  return { nx, ny, x0: i0 * CELL, y0: -(j0 + ny) * CELL, data }
}

export function pgm({ nx, ny, data }) {
  const head = new TextEncoder().encode(`P5\n${nx} ${ny}\n255\n`),
    out = new Uint8Array(head.length + data.length)
  out.set(head)
  out.set(data, head.length)
  return out
}

export const yaml = ({ x0, y0 }) => `image: flat.pgm
mode: trinary
resolution: ${CELL}
origin: [${num(x0)}, ${num(y0)}, 0]
negate: 0
occupied_thresh: 0.65
free_thresh: 0.196
`
