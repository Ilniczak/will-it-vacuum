// Back from a built flat to the plan it came from, for saving it to a file. expand(planOf(flat)) gives the same flat again.
import { FURNITURE } from '../furniture.js'
import { check, wallsOf } from '../plan.js'

const mm = (v) => Math.round(v * 1000) / 1000

export function planOf({ name, height, rooms, walls, furniture, dock, source }) {
  const implied = wallsOf(rooms).length, // the rest are walls somebody drew
    openings = walls.flatMap(({ from: [ax, ay], to: [bx, by], openings }) => {
      const len = Math.hypot(bx - ax, by - ay)
      return openings.map(({ kind, at, w, sill, head, hinge, side, index }) => {
        const k = (at + w / 2) / len
        return { kind, at: [mm(ax + (bx - ax) * k), mm(ay + (by - ay) * k)], w, sill, head, hinge, side, index }
      })
    })
  return check({
    flatbot: 1,
    name,
    height,
    rooms,
    openings: openings.sort((p, q) => p.index - q.index),
    walls: walls.slice(implied),
    furniture: furniture.map(({ type, at, rot, size, under, color }) => {
      const kind = FURNITURE[type],
        own = (v, usual) => (v === usual ? undefined : v)
      return {
        type,
        at,
        rot: rot || undefined,
        size: own(size, kind.size),
        under: own(under, kind.under),
        color: own(color, kind.color)
      }
    }),
    dock: dock && { at: dock.at, heading: dock.heading },
    source
  })
}

/** A plan as text a person can read and edit: one room, opening or piece on a line. */
export function planText(plan) {
  const line = JSON.stringify
  const rows = Object.entries(plan).map(([k, v]) =>
    Array.isArray(v) && v.length
      ? `  "${k}": [\n${v.map((q) => `    ${line(q)}`).join(',\n')}\n  ]`
      : `  "${k}": ${line(v)}`
  )
  return `{\n${rows.join(',\n')}\n}\n`
}
