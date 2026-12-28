// The flat as a line drawing: small in the picker, and large on the mat while the 3D model is being built.
import { outline } from '../plan/furniture.js'
import { expand } from '../plan/plan.js'
import { wallPieces } from '../plan/walls.js'
import { DRAWN, inset, upright } from './layout.js'

const NS = 'http://www.w3.org/2000/svg',
  mm = (v) => +v.toFixed(3),
  make = (name, attributes) => {
    const e = document.createElementNS(NS, name)
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v)
    return e
  }

/** Draws a flat into an <svg> or a part of one: floors, furniture, walls with their openings. Units are metres. */
function draw(svg, flat) {
  const { walls, glass } = wallPieces(flat),
    line = (p) => {
      const x = (Math.cos(p.angle) * p.len) / 2,
        y = (Math.sin(p.angle) * p.len) / 2
      return `M${mm(p.x - x)} ${mm(p.y - y)}L${mm(p.x + x)} ${mm(p.y + y)}`
    }
  for (const r of flat.rooms)
    for (const [a, b, c, d] of r.rects)
      svg.append(make('rect', { class: 'floor', x: a, y: b, width: mm(c - a), height: mm(d - b) }))
  svg.append(
    make('path', {
      class: 'things',
      d: flat.furniture
        .map(
          (f) =>
            `M${outline(f)
              .map((p) => p.map(mm).join(' '))
              .join('L')}Z`
        )
        .join('')
    })
  )
  // What stands on the floor is a wall; the bits above doors and under windows would only blur the drawing.
  walls
    .filter((p) => p.y0 < 0.1 && p.y1 > 1.2)
    .forEach((p, i) => {
      const e = make('path', { class: 'wall', d: line(p), 'stroke-width': p.t, pathLength: 1 })
      e.style.setProperty('--i', i)
      svg.append(e)
    })
  for (const p of glass) svg.append(make('path', { class: 'glass', d: line(p), 'stroke-width': 0.08, pathLength: 1 }))
  return svg
}

/** A small plan for a button. */
export function thumbnail(plan) {
  const flat = expand(plan),
    [x0, y0, x1, y1] = flat.bounds
  return draw(
    make('svg', { class: 'plan', viewBox: [x0, y0, x1 - x0, y1 - y0].map(mm).join(' '), 'aria-hidden': 'true' }),
    flat
  )
}

/** The same drawing at the size and place where the 3D view starts from straight above, so that one turns into the other. `cover`: see inset(). */
export function blueprint(flat, w, h, cover) {
  const [x0, y0, x1, y1] = flat.bounds,
    room = inset(cover),
    free = [w - room.left - room.right, h - room.top - room.bottom],
    turned = upright(flat.bounds, w, h),
    size = turned ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0],
    scale = DRAWN * Math.min(free[0] / size[0], free[1] / size[1]),
    middle = [(x0 + x1) / 2, (y0 + y1) / 2],
    left = middle[0] - (room.left + free[0] / 2) / scale,
    top = middle[1] - (room.top + free[1] / 2) / scale,
    svg = make('svg', { class: 'plan', viewBox: [left, top, w / scale, h / scale].map(mm).join(' ') }),
    all = make('g', turned ? { transform: `rotate(90 ${middle.map(mm).join(' ')})` } : {}),
    lines = []
  for (let x = Math.ceil(left); x < left + w / scale; x++) lines.push(`M${x} ${mm(top)}V${mm(top + h / scale)}`)
  for (let y = Math.ceil(top); y < top + h / scale; y++) lines.push(`M${mm(left)} ${y}H${mm(left + w / scale)}`)
  svg.append(make('path', { class: 'mat', d: lines.join('') }), draw(all, flat))
  return svg
}
