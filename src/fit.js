// Will this robot get everywhere? Finds every gap that keeps it out, where exactly that gap is, between what and what, how wide it is
// and what lies behind.
import { MARGIN, bodies, bodiesOf, exits, ways } from './clearance.js'
import { cleans, floor, passes, place, stands } from './profile.js'

const TIGHT = 0.1, // a narrower gap is a crack: nobody expects a robot to get through
  WORTH = 0.25, // square metres; less floor than that is not worth a word
  SAME = 0.3 // metres between two gaps that are one place

/** A gap as both pages show it: whole centimetres, rounded down, so that one a hair too narrow never looks wide enough. */
export const shown = (gap) => Math.floor(gap * 100 + 0.002)

/**
 * @param world  a GridWorld
 * @param home   where the docked robot stands
 * @param flat   the built plan, if there is one: then every width is measured between the shapes themselves, and not on the grid
 * @returns {
 *   open, reached   square metres of bare floor, and how much of it the robot's brush gets to
 *   need            the narrowest gap this robot takes, in metres
 *   blocked         [{ room, gap, at: [x, y], area, things: [who, who], deep: [x, y], way }], the biggest first: `gap` is the width
 *                   of the way in, `area` the floor behind it, `things` what forms the gap (the index of a piece of furniture, 'wall'
 *                   or 'dock'), `deep` the roomiest spot behind it. `way` is more than `gap` where a part of that floor has a wider way
 *                   in of its own, or a robot gets further on its way out of the dock than elsewhere
 *   shut            rooms the robot does not get into, and no gap is to blame: there is no way in at all
 *   sealed          [{ room, area }]: floor in the other rooms where it would have room enough, but furniture leaves no way in
 *   stuck           true when it cannot even leave its dock
 *   under           [{ index, type, clearance, area }]: furniture the robot is too tall to drive under
 *   mask            1 for every square of floor behind a gap that is too narrow, or behind furniture that leaves no gap
 * }
 */
export function fit(world, home, flat = null) {
  const { n, cell, solid, room, spec, dock } = world,
    wide = 2 * spec.radius,
    need = wide + 2 * MARGIN,
    options = { inset: spec.radius - spec.brush, least: wide - 0.001 },
    list = flat ? bodies(flat, spec.height, dock) : bodiesOf(world),
    w = ways(world, list, exits(world, list, dock, home)),
    size = floor(w, options),
    inside = (c) => room[c] >= 0 && !solid[c],
    got = world.rooms.map(() => 0), // of every room, in square metres
    closed = world.rooms.map(() => []), // squares that nothing gets to
    // Places with room enough for the robot, but no way in.
    apart = stands(w)
  let open = 0,
    reached = 0
  for (let c = 0; c < n; c++) {
    const way = w.way[w.of[c]]
    apart[c] = !passes(way, need) && passes(2 * w.clear[c], need) ? 2 * w.clear[c] - 2 * MARGIN : 0
    if (!inside(c)) continue
    open++
    if (!passes(size[c], wide)) continue
    reached++
    got[room[c]] += cell * cell
  }

  // What the robot would clean from there, gate by gate and room by room.
  const from = new Int32Array(n).fill(-1),
    behind = cleans(world, apart, { ...options, from }),
    mask = new Uint8Array(n),
    pockets = new Map()
  for (let c = 0; c < n; c++) {
    if (!inside(c) || !passes(behind[c], wide) || passes(size[c], wide)) continue
    const region = w.of[from[c]],
      way = w.way[region],
      g = w.by[region]
    if (way < TIGHT) closed[room[c]].push(c)
    if (way < TIGHT || g < 0 || passes(w.gates[g].width, need)) continue
    const key = g * world.rooms.length + room[c],
      pocket = pockets.get(key)
    if (!pocket) {
      pockets.set(key, { ...place(w.gates[g]), room: room[c], cells: [c], deep: from[c], way })
      continue
    }
    pocket.cells.push(c)
    if (w.clear[from[c]] > w.clear[pocket.deep]) pocket.deep = from[c]
  }
  // Two gates next to each other are one place to whoever stands in front of them. The one with more behind it speaks for both.
  const places = []
  for (const p of [...pockets.values()].sort((a, b) => b.cells.length - a.cells.length)) {
    const next = places.find((q) => q.room === p.room && Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1]) < SAME)
    if (!next) places.push(p)
    else {
      next.cells.push(...p.cells)
      next.way = Math.max(next.way, p.way)
    }
  }
  const blocked = []
  for (const { room, gap, at, things, cells, deep, way } of places) {
    const area = cells.length * cell * cell
    if (area < WORTH) continue
    for (const c of cells) mask[c] = 1
    blocked.push({ room, gap, at, area, things, deep: middle(world, deep), way })
  }
  blocked.sort((a, b) => b.area - a.area)
  const shut = world.rooms.flatMap((r, i) =>
    got[i] > WORTH || !(r.open > WORTH) || blocked.some((b) => b.room === i) ? [] : [i]
  )
  const sealed = closed.flatMap((cells, room) => {
    const area = cells.length * cell * cell
    if (area < WORTH || shut.includes(room)) return []
    for (const c of cells) mask[c] = 1
    return [{ room, area }]
  })
  return {
    open: open * cell * cell,
    reached: reached * cell * cell,
    need,
    blocked,
    shut,
    sealed,
    stuck: !w.exits.some((e) => passes(e.width, need)),
    under: (flat?.furniture || []).flatMap((f, index) =>
      f.low === 'box' && f.under > 0 && f.under <= spec.height
        ? [{ index, type: f.type, clearance: f.under, area: f.size[0] * f.size[1] }]
        : []
    ),
    mask
  }
}

const middle = ({ x0, y0, nx, cell }, c) => [x0 + ((c % nx) + 0.5) * cell, y0 + (Math.floor(c / nx) + 0.5) * cell]
