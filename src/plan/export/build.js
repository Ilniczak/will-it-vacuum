// One flat for every simulator: the plan as a list of still things made of boxes and cylinders, in the frame robots use.
//
// The frame: metres, z up, x to the right on the plan and y UP the page, right-handed. A point [x, y] of the plan is (x, -y) here and a
// heading of 90 (down the page) is -90 degrees. The origin is the plan's own [0, 0], on the floor. SDF, map and MJCF all share it.
import { compile } from '../compile.js'
import { distance } from '../../grid.js'
import { ROBOT } from '../../spec.js'
import { INNER } from '../plan.js'
import { wallPieces } from '../walls.js'
import { planOf } from './plan.js'
import { shapes } from './shapes.js'

const PAPER = '#f1efe9',
  GLASS = '#bfd6d2',
  DOOR = '#7a5c43'
const FLOOR = {
  oak: '#c9a27a',
  walnut: '#7d5a42',
  tile: '#cfd3cf',
  stone: '#a9a69d',
  concrete: '#9b9d9a',
  carpet: '#8c8f86'
}
const RAIL = 0.1 // the frame at the foot of a window that reaches the floor

const turn = (degrees) => (-degrees * Math.PI) / 180

/** Walls, panes and the front door. A laser near the floor sees every one of them flush with the wall, as it does in the browser. */
function walls(flat, robot) {
  const { walls, glass, doors } = wallPieces(flat),
    part = (p, z0, z1, color, more) => ({
      size: [p.len, p.t, z1 - z0],
      at: [p.x, -p.y, (z0 + z1) / 2],
      yaw: -p.angle,
      color,
      ...more
    }),
    // Walls run into each other at the corners. A millimetre or two between their tops keeps the picture from flickering there.
    step = (p) =>
      p.y1 < flat.height ? 0 : (Math.abs(Math.sin(p.angle)) > 0.5 ? 0.001 : 0) + (p.t > INNER ? 0.002 : 0),
    out = walls.map((p) => part(p, p.y0, p.y1 + step(p), PAPER))
  for (const p of glass) {
    const foot = Math.max(RAIL, robot + 0.005),
      z = p.y0 < foot ? Math.min(foot, p.y1) : p.y0
    if (z > p.y0) out.push(part(p, p.y0, z, PAPER))
    if (p.y1 > z) out.push(part({ ...p, t: 0.03 }, z, p.y1, GLASS, { clear: true }))
  }
  for (const p of doors) if (p.kind === 'entry') out.push(part(p, p.y0, p.y1, DOOR))
  return out.filter((q) => q.size.every((v) => v > 0.001))
}

// Without a dock the robot starts where there is most room around it.
function roomiest({ nx, ny, cell, x0, y0, solid, roomOf }) {
  const taken = solid.map((v, c) => (v || roomOf[c] < 0 ? 1 : 0)),
    gap = distance({ nx, ny, n: nx * ny }, taken, cell)
  let best = 0
  for (let c = 0; c < gap.length; c++) if (gap[c] > gap[best]) best = c
  return { x: x0 + ((best % nx) + 0.5) * cell, y: y0 + (Math.floor(best / nx) + 0.5) * cell, heading: 0 }
}

/**
 * @param flat  a plan after expand()
 * @returns {
 *   name, height, bounds [x0, y0, x1, y1] of the outer walls, rooms [{ name, m2, color, rects: [{ at, size }] }],
 *   things [{ name, at: [x, y], yaw, parts }], see shapes.js for the parts
 *   start { x, y, yaw }: where the robot waits, in its dock if there is one, facing the room
 *   dock  the plan's own or the one the robot would choose, in plan coordinates; null when there is no place for one
 *   grid  what compile() makes of the flat
 * }
 */
export function build(flat, spec = ROBOT) {
  const { world: grid, dock } = compile(planOf(flat), spec),
    [x0, y0, x1, y1] = flat.bounds,
    count = {},
    things = [{ name: 'walls', at: [0, 0], yaw: 0, parts: walls(flat, spec.height) }]
  for (const p of flat.furniture) {
    count[p.type] = (count[p.type] || 0) + 1
    things.push({
      name: `${p.type}_${count[p.type]}`,
      at: [p.at[0], -p.at[1]],
      yaw: turn(p.rot),
      parts: shapes(p, spec).map((q) => ({ ...q, at: [q.at[0], -q.at[1], q.at[2]] }))
    })
  }
  let start = null
  if (dock) {
    const [w, d] = dock.size,
      a = turn(dock.heading),
      off = d / 2 + spec.radius + 0.015, // the same place as in vacuum.js
      h = Math.max(0.15, spec.height + 0.005)
    things.push({
      name: 'dock',
      at: [dock.at[0], -dock.at[1]],
      yaw: a,
      parts: [
        { size: [d, w, h], at: [0, 0, h / 2], color: '#232826' },
        { size: [0.004, w / 2, 0.012], at: [d / 2, 0, h - 0.035], color: '#ff7d33', look: true }
      ]
    })
    start = { x: dock.at[0] + Math.cos(a) * off, y: -dock.at[1] + Math.sin(a) * off, yaw: a }
  } else {
    const s = roomiest(grid)
    start = { x: s.x, y: -s.y, yaw: 0 }
  }
  return {
    name: flat.name,
    height: flat.height,
    bounds: [x0, -y1, x1, -y0],
    rooms: flat.rooms.map((r, i) => ({
      name: r.name,
      m2: grid.rooms[i].m2,
      color: FLOOR[r.floor],
      rects: r.rects.map(([a, b, c, d]) => ({ at: [(a + c) / 2, -(b + d) / 2], size: [c - a, d - b] }))
    })),
    things,
    start,
    dock,
    grid
  }
}
