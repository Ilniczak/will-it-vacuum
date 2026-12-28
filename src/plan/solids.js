// What stands in the way of a robot, as exact shapes.
import { ROBOT } from '../spec.js'
import { footprint } from './furniture.js'
import { wallPieces } from './walls.js'

/** Everything a robot of this height can bump into, except the dock: convex polygons and circles. */
export function solids(flat, robotHeight = ROBOT.height) {
  const polys = [],
    circles = [],
    { walls, glass, doors } = wallPieces(flat)
  for (const p of [...walls, ...glass, ...doors.filter((d) => d.kind === 'entry')]) {
    if (p.y0 >= robotHeight) continue
    const c = Math.cos(p.angle),
      s = Math.sin(p.angle),
      corner = (u, v) => [p.x + u * c - v * s, p.y + u * s + v * c],
      l = p.len / 2,
      t = p.t / 2
    polys.push([corner(-l, -t), corner(l, -t), corner(l, t), corner(-l, t)])
  }
  for (const f of flat.furniture) {
    const q = footprint(f, robotHeight)
    polys.push(...q.polys)
    circles.push(...q.circles)
  }
  return { polys, circles }
}
