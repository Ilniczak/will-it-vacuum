// Will the robot fit this flat? Turns the numbers from fit() into findings a person can act on: which gap, between what and what, and
// how much is missing. Runs in a worker (see judge.worker.js) and in tests.
import { berth } from '../clearance.js'
import { fit } from '../fit.js'
import { compile } from '../plan/compile.js'
import { HALF, roomAt } from '../plan/plan.js'
import { GridWorld } from '../world.js'
import { outlineOf } from './shape.js'
import { boxOf, joins } from './things.js'

/**
 * @returns { dock, grid, mask, open, reached, findings } or, when the robot cannot even start, only what is known so far. A finding is
 *   { kind: 'gap', rooms, whole, area, gap, wide, need, at, cause, place }   floor behind a gap that is too narrow for a robot this
 *                                                               wide; `place` is what fit() said, for whoever wants advice
 *   { kind: 'sealed', room, area }                              floor that furniture leaves no way to
 *   { kind: 'closed', rooms }                                   rooms no door leads to
 *   { kind: 'shut', room, things }                              a door with furniture right in it
 *   { kind: 'low', things: [{ index, clearance }], need }       furniture too low to drive under
 *   { kind: 'no-wall' | 'crowded' | 'outside', opening }        a door or window that cannot be built where it is
 *   { kind: 'in-wall' | 'lost', thing }                         furniture in a wall, or outside the flat
 *   { kind: 'no-dock' | 'stuck' }                               nowhere to put the dock, or no way out of it
 */
export function judge(plan, robot) {
  if (!plan.rooms.length) return { findings: [], dock: null }
  const { flat, world: data, dock } = compile(plan, robot),
    doors = joins(plan, flat),
    findings = [...misplaced(plan, flat, doors)]
  if (!dock) return { findings: [{ kind: 'no-dock' }, ...findings], dock }
  const world = new GridWorld(data, dock, robot),
    home = berth(dock, robot.radius),
    base = { dock, grid: { x0: data.x0, y0: data.y0, nx: data.nx, ny: data.ny, cell: data.cell } },
    { open, reached, mask, blocked, under, shut, sealed, stuck, need } = fit(world, home, flat)
  if (stuck) return { ...base, findings: [{ kind: 'stuck' }, ...findings] }
  const whole = ({ room, area }) => area > 0.8 * data.rooms[room].open,
    gaps = []
  for (const b of blocked) {
    const same = gaps.find((g) => Math.hypot(g.at[0] - b.at[0], g.at[1] - b.at[1]) < 0.3 && whole(b) && g.whole)
    if (same) {
      same.area += b.area
      if (!same.rooms.includes(b.room)) same.rooms.push(b.room)
    } else
      gaps.push({
        kind: 'gap',
        rooms: [b.room],
        whole: whole(b),
        area: b.area,
        gap: b.gap,
        wide: 2 * robot.radius,
        need,
        at: b.at,
        cause: causeOf(b, doors),
        place: b
      })
  }

  // Rooms with no way in at all are the worst news: no door leads there, or something stands right in it.
  const none = closed(plan, doors, roomAt(plan.rooms, home.x, home.y)),
    plugged = shut
      .filter((room) => !none.includes(room))
      .map((room) => ({ kind: 'shut', room, things: plugs(flat, doors, room) }))
  for (const room of [...none, ...plugged.map((f) => f.room)])
    for (let c = 0; c < mask.length; c++) if (world.room[c] === room && !world.solid[c]) mask[c] = 1

  const low = under.map(({ index, clearance }) => ({ index, clearance }))
  return {
    ...base,
    open,
    reached,
    mask,
    findings: [
      ...(none.length ? [{ kind: 'closed', rooms: none }] : []),
      ...plugged,
      ...gaps,
      ...sealed.map((f) => ({ kind: 'sealed', ...f })),
      ...findings,
      ...(low.length ? [{ kind: 'low', things: low, need: robot.height }] : [])
    ]
  }
}

// Furniture that stands in the doors of a room.
const plugs = (flat, doors, room) =>
  flat.furniture.flatMap((f, i) => {
    if (f.low !== 'box') return []
    const [a, b, c, d] = boxOf(f)
    return doors.some((o) => {
      if (!o.rooms.includes(room) || o.kind === 'window' || o.kind === 'entry') return false
      const along = o.w / 2 - 0.05,
        across = o.t / 2 + 0.2,
        x = Math.abs(o.ux) * along + Math.abs(o.uy) * across,
        y = Math.abs(o.uy) * along + Math.abs(o.ux) * across
      return a < o.at[0] + x && c > o.at[0] - x && b < o.at[1] + y && d > o.at[1] - y
    })
      ? [i]
      : []
  })

/** Rooms no chain of doors leads to from the dock's room. */
function closed(plan, doors, from) {
  const seen = new Set([from]),
    ways = doors.filter((o) => (o.kind === 'door' || o.kind === 'passage') && Math.min(...o.rooms) >= 0)
  for (const room of seen) for (const { rooms } of ways) if (rooms.includes(room)) rooms.forEach((r) => seen.add(r))
  return plan.rooms.flatMap((_, room) => (seen.has(room) ? [] : [room]))
}

function misplaced(plan, flat, doors) {
  const out = flat.problems.map(({ kind, index }) => ({
    kind: kind === 'openings-overlap' ? 'crowded' : 'no-wall',
    opening: index
  }))
  for (const o of doors)
    if ((o.kind === 'door' || o.kind === 'passage') && Math.min(...o.rooms) < 0)
      out.push({ kind: 'outside', opening: o.index })
  plan.furniture.forEach((f, thing) => {
    const room = roomAt(plan.rooms, ...f.at)
    if (room < 0) return out.push({ kind: 'lost', thing })
    if ((f.rot || 0) % 90) return
    const b = boxOf(f),
      deep = outlineOf(plan.rooms[room].rects).some(
        ({ axis: k, at, from, to, side }) =>
          Math.min(to, b[3 - k]) - Math.max(from, b[1 - k]) > 0.1 &&
          (f.at[k] - at) * side < 0 &&
          (side > 0 ? b[k + 2] - (at - HALF) : at + HALF - b[k]) > 0.04
      )
    if (deep) out.push({ kind: 'in-wall', thing })
  })
  return out
}

// Two walls that leave a gap are most often the two sides of a door.
function causeOf({ at, things }, doors) {
  const door =
    things.every((who) => who === 'wall') &&
    doors.find((o) => {
      const dx = at[0] - o.at[0],
        dy = at[1] - o.at[1]
      return (
        Math.abs(dx * o.ux + dy * o.uy) < o.w / 2 && Math.abs(dx * o.uy - dy * o.ux) < o.t / 2 + 0.1 && !(o.sill > 0)
      )
    })
  return door ? { opening: door.index, door: door.kind } : { things }
}
