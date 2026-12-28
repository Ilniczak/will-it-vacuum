// The plan as SVG markup: floors, walls with their openings, furniture. Units are metres; colours and line widths come from draw.css.
import { DOCK, expand } from '../plan/plan.js'
import { joins } from './things.js'
import { outlineOf, near } from './shape.js'
import { symbol } from './symbols.js'

const n = (v) => +v.toFixed(3)

/** The outline of some rectangles as closed loops, so that no seam shows where two of them meet. */
export function pathOf(rects) {
  // Walk with the floor always on the same hand.
  const steps = outlineOf(rects).map(({ axis, at, from, to, side }) => {
    const [a, b] = (axis ? side < 0 : side > 0) ? [from, to] : [to, from]
    return axis ? { p: [a, at], q: [b, at] } : { p: [at, a], q: [at, b] }
  })
  let d = ''
  while (steps.length) {
    const first = steps.pop()
    let here = first.q
    d += `M${n(first.p[0])} ${n(first.p[1])}`
    while (!(near(here[0], first.p[0]) && near(here[1], first.p[1]))) {
      d += `L${n(here[0])} ${n(here[1])}`
      const i = steps.findIndex(({ p }) => near(p[0], here[0]) && near(p[1], here[1]))
      if (i < 0) break
      here = steps.splice(i, 1)[0].q
    }
    d += 'Z'
  }
  return d
}

/** All walls as one path, open where a door, a passage or a window is. */
export const wallPath = (walls) =>
  walls
    .map((w) => {
      const dx = w.to[0] - w.from[0],
        dy = w.to[1] - w.from[1],
        len = Math.hypot(dx, dy),
        ux = dx / len,
        uy = dy / len,
        at = (s, v) => `${n(w.from[0] + ux * s - (uy * v * w.t) / 2)} ${n(w.from[1] + uy * s + (ux * v * w.t) / 2)}`,
        part = (a, b) => (b - a > 0.001 ? `M${at(a, -1)}L${at(b, -1)}L${at(b, 1)}L${at(a, 1)}Z` : '')
      let s = 0,
        d = ''
      for (const o of [...w.openings].sort((a, b) => a.at - b.at)) {
        d += part(s, o.at)
        s = o.at + o.w
      }
      return d + part(s, len)
    })
    .join('')
/** The same without openings: the paper the plan is cut from. */
export const paperPath = (walls) => wallPath(walls.map((w) => ({ ...w, openings: [] })))

/** An opening the way architects draw it: a leaf and the arc it swings through, two lines for glass, dashes for a way without a door. */
export function openingMark({ kind, at, w, t, ux, uy, hinge, side = 1, rooms = [0, 0] }) {
  const h = w / 2,
    v = t / 2,
    end = hinge === 'end' ? 1 : -1,
    inwards = kind === 'entry' && Math.min(...rooms) < 0 ? (rooms[0] >= 0 ? 1 : -1) : side,
    jambs = `M${n(-h)} ${n(-v)}V${n(v)}M${n(h)} ${n(-v)}V${n(v)}`
  const inner = {
    door: () =>
      `<path class="swing" d="M${n(-end * h)} 0A${n(w)} ${n(w)} 0 0 ${end * inwards < 0 ? 1 : 0} ${n(end * h)} ${n(inwards * w)}"/>
       <path class="leaf" d="M${n(end * h)} 0V${n(inwards * w)}"/>`,
    entry: () =>
      `<path class="sill" d="M${n(-h)} ${n(-v)}H${n(h)}V${n(v)}H${n(-h)}Z"/>${inner.door()}
       <path class="arrow" d="M${n(-0.13)} ${n(-inwards * (v + 0.3))}H0.13L0 ${n(-inwards * (v + 0.1))}Z"/>`,
    passage: () => `<path class="swing" d="M${n(-h)} ${n(-v)}H${n(h)}M${n(-h)} ${n(v)}H${n(h)}"/>`,
    window: () =>
      `<path class="glass" d="M${n(-h)} ${n(-v)}H${n(h)}V${n(v)}H${n(-h)}Z"/><path class="pane" d="M${n(-h)} ${n(-v / 4)}H${n(h)}M${n(-h)} ${n(v / 4)}H${n(h)}"/>`
  }
  return `<g transform="translate(${n(at[0])} ${n(at[1])}) rotate(${n((Math.atan2(uy, ux) * 180) / Math.PI)})">${inner[kind]()}<path class="jamb" d="${jambs}"/></g>`
}

/** The dock and the robot in front of it, drawn to scale. */
export function dockMark({ at, heading = 0 }, { radius }) {
  const [w, d] = DOCK,
    y = d / 2 + radius + 0.015
  return `<g transform="translate(${n(at[0])} ${n(at[1])}) rotate(${n(heading - 90)})"><rect class="base" x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx="0.02"/><circle class="robot" cy="${n(y)}" r="${n(radius)}"/><circle class="lidar" cy="${n(y - radius * 0.2)}" r="${n(radius * 0.3)}"/></g>`
}

/** Floor behind a gap that is too narrow, as a path made of the grid squares in `mask`. */
export function maskPath(mask, { x0, y0, nx, ny, cell }) {
  const done = []
  let open = new Map()
  for (let j = 0; j <= ny; j++) {
    const row = new Map()
    for (let i = 0; j < ny && i < nx; i++) {
      if (!mask[j * nx + i]) continue
      const from = i
      while (i < nx && mask[j * nx + i]) i++
      const key = from * nx + i,
        above = open.get(key)
      row.set(key, above || { from, to: i, top: j })
      open.delete(key)
    }
    for (const r of open.values()) done.push([r, j])
    open = row
  }
  return done
    .map(
      ([r, end]) =>
        `M${n(x0 + r.from * cell)} ${n(y0 + r.top * cell)}H${n(x0 + r.to * cell)}V${n(y0 + end * cell)}H${n(x0 + r.from * cell)}Z`
    )
    .join('')
}

/** A whole flat as a small picture for a card. */
export function miniature(plan) {
  const flat = expand(plan),
    [x0, y0, x1, y1] = flat.bounds,
    pad = 0.15
  return `<svg class="drawing" viewBox="${n(x0 - pad)} ${n(y0 - pad)} ${n(x1 - x0 + 2 * pad)} ${n(y1 - y0 + 2 * pad)}" aria-hidden="true">
    <path class="paper" d="${paperPath(flat.walls)}"/>
    ${plan.rooms.map((r) => `<path class="floor ${r.floor}" d="${pathOf(r.rects)}"/>`).join('')}
    <g class="furniture">${plan.furniture.map(symbol).join('')}</g>
    <path class="walls" d="${wallPath(flat.walls)}"/>
    <g class="openings">${joins(plan, flat).map(openingMark).join('')}</g>
  </svg>`
}
