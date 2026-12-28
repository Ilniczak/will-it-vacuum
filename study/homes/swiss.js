// Flats that were built: Swiss Dwellings 3.0.0 (Standfest et al., Archilyse AG, CC BY 4.0), in the extract of 80 that the MIT project
// frontier-fly ships. Walls, doors, windows and rooms come from the architects' drawings; there is no loose furniture in them.
//
// Every wall stays the slab it is in the source, as thick and as slanted as it is, so these flats go straight to a world and do not
// pass through a plan. What the extract does not say is filled in by these rules:
//   - A door with rooms on both sides stands open. One that leads out of the flat is shut: beside a corridor it is the front door, else a
//     balcony door. A door that touches no room belongs to a neighbour or a balcony and is dropped.
//   - "ROOM" is what the source calls a room for living without saying which. The biggest one of a flat without a living room is taken for
//     it, the others for bedrooms.
//   - Heights are not in the extract: ceilings are 2.4 m, doors 2.05 m, window sills 0.85 m. A robot on the floor meets none of them.
// Not mirrored: the source's y goes up the page, ours goes down.
import { fetched } from './fetch.js'
import { areaOf, inside, rectsOf } from './flat.js'
import { HALF } from '../../src/plan/plan.js'

// Cited as Zenodo has it, where the licence was checked; `changes` is from the extract's own file, with what is done here added.
export const ABOUT = {
  name: 'Swiss Dwellings 3.0.0',
  license: 'CC-BY-4.0',
  url: 'https://zenodo.org/records/7788422',
  attribution:
    'Standfest, M., Franzen, M., Schröder, Y., Gonzalez Medina, L., Villanueva Hernandez, Y., Buck, J. H., Tan, Y.-L., Niedzwiecka, M., Colmegna, R. (2022). Swiss Dwellings: A large dataset of apartment models including aggregated geolocation-based simulation results covering viewshed, natural light, traffic noise, centrality and geometric analysis (version 3.0.0). Zenodo. doi:10.5281/zenodo.7788422. Extract of 80 flats by github.com/alexnieves-cs/frontier-fly.',
  changes:
    'By the extract: single-floor flats only, no fixtures, balconies or stairs, turned so that walls run along the axes, moved to the origin, rounded to 1 cm. By flatbot: outlines of walls, doors and windows turned into slabs with openings, doors between rooms open and all others shut, heights made up, coordinates counted down the page instead of up.'
}

const ROOMS = {
  LIVING_ROOM: { use: 'living', en: 'Living room', pl: 'Salon' },
  LIVING_DINING: { use: 'living', en: 'Living and dining room', pl: 'Salon z jadalnią' },
  DINING: { use: 'other', en: 'Dining room', pl: 'Jadalnia' },
  BEDROOM: { use: 'bedroom', en: 'Bedroom', pl: 'Sypialnia' },
  ROOM: { use: 'bedroom', en: 'Room', pl: 'Pokój' },
  KITCHEN: { use: 'kitchen', en: 'Kitchen', pl: 'Kuchnia' },
  BATHROOM: { use: 'bath', en: 'Bathroom', pl: 'Łazienka' },
  CORRIDOR: { use: 'hall', en: 'Hall', pl: 'Przedpokój' },
  STOREROOM: { use: 'other', en: 'Store room', pl: 'Schowek' }
}
const TOUCH = 0.05, // metres between a door and a room that count as side by side
  CEILING = 2.4
const mm = (v) => Math.round(v * 1000) / 1000 + 0

/** A slab from four corners: { from, to, t }, along its longer sides. */
function slab(corners) {
  let along = [1, 0],
    longest = 0
  corners.forEach(([x, y], i) => {
    const [p, q] = corners[(i + 1) % corners.length],
      l = Math.hypot(p - x, q - y)
    if (l > longest) {
      longest = l
      along = [(p - x) / l, (q - y) / l]
    }
  })
  // The source is drawn by hand and then rounded: what is off by less than half a degree was meant to be straight.
  if (Math.abs(along[0]) < 0.0087) along = [0, 1]
  if (Math.abs(along[1]) < 0.0087) along = [1, 0]
  if (along[0] + along[1] < 0) along = along.map((v) => -v)
  const [ux, uy] = along,
    us = corners.map(([x, y]) => x * ux + y * uy),
    vs = corners.map(([x, y]) => y * ux - x * uy),
    [a, b, c, d] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)],
    v = (c + d) / 2,
    at = (u) => [mm(u * ux - v * uy), mm(u * uy + v * ux)]
  return { from: at(a), to: at(b), t: mm(d - c), u: [ux, uy] }
}
const lengthOf = ({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1])
/** The corners of a slab in the axes of another: [along from, along to, across from, across to]. */
function seen(s, wall) {
  const [ux, uy] = wall.u,
    half = s.t / 2,
    [sx, sy] = s.u,
    list = [s.from, s.to].flatMap(([x, y]) =>
      [-half, half].map((k) => [x - sy * k - wall.from[0], y + sx * k - wall.from[1]])
    ),
    a = list.map(([x, y]) => x * ux + y * uy),
    c = list.map(([x, y]) => y * ux - x * uy)
  return [Math.min(...a), Math.max(...a), Math.min(...c), Math.max(...c)]
}

/** The rooms a door touches with its two broad sides: one entry for each side. */
function beside(door, rooms) {
  const [ux, uy] = door.u,
    l = lengthOf(door)
  return [-1, 1].map((side) => {
    const hits = new Map()
    for (let k = 0.1; k < 1; k += 0.1) {
      const off = side * (door.t / 2 + TOUCH),
        x = door.from[0] + ux * l * k - uy * off,
        y = door.from[1] + uy * l * k + ux * off,
        r = rooms.findIndex(({ poly }) => inside(poly, x, y))
      if (r >= 0) hits.set(r, (hits.get(r) || 0) + 1)
    }
    return [...hits].sort((p, q) => q[1] - p[1])[0]?.[0] ?? -1
  })
}

export async function source() {
  return JSON.parse(await fetched('swiss-dwellings.json'))
}

/** Yields the flats as { id, split, flat, doors, left }, `split` being the 'dev' or 'eval' of the extract. */
export async function* flats(split) {
  for (const p of (await source()).plans) if (!split || p.split === split) yield flatOf(p)
}

/** One flat by its id or by its place in the extract, counted from 0. */
export async function flatAt(which) {
  const { plans } = await source(),
    plan = plans[which] || plans.find((p) => p.id === which)
  if (!plan) throw new Error(`There is no flat ${which} in the Swiss extract`)
  return flatOf(plan)
}

/** One flat of theirs. `doors`: [{ between: [room, room], w }], -1 for the world outside. */
export function flatOf(plan) {
  const ys = [...plan.areas.map((a) => a.poly), ...plan.walls].flatMap((r) => r.filter((_, i) => i % 2)),
    top = Math.max(...ys),
    points = (ring) => Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], mm(top - ring[2 * i + 1])]),
    left = []

  const count = {},
    lived = plan.areas.some((a) => ROOMS[a.type]?.use === 'living'),
    sizes = plan.areas.map((a) => (a.type === 'ROOM' ? areaOf(points(a.poly)) : 0)),
    main = lived ? -1 : sizes.indexOf(Math.max(...sizes))
  const rooms = plan.areas.map((a, i) => {
    const { use, ...name } = ROOMS[a.type] || { use: 'other', en: 'Room', pl: 'Pokój' },
      n = (count[a.type] = (count[a.type] || 0) + 1),
      poly = points(a.poly)
    return {
      name: n > 1 ? { en: `${name.en} ${n}`, pl: `${name.pl} ${n}` } : name,
      kind: a.type,
      use: i === main ? 'living' : use,
      floor: use === 'bath' ? 'tile' : 'oak',
      poly,
      rects: rectsOf(poly).map(([a, b, c, d]) => [mm(a - HALF), mm(b - HALF), mm(c + HALF), mm(d + HALF)])
    }
  })

  let walls = plan.walls.map((w) => ({ ...slab(points(w)), openings: [] }))
  const doors = []
  let front = null
  for (const ring of plan.doors) {
    const door = slab(points(ring)),
      between = beside(door, rooms),
      w = mm(lengthOf(door))
    if (between[0] < 0 && between[1] < 0) {
      left.push({ what: 'door', why: 'it touches no room' })
      continue
    }
    const out = between.includes(-1),
      hall = out && rooms[Math.max(...between)].use === 'hall',
      kind = !out ? 'door' : hall && !front ? 'entry' : 'window'
    if (kind === 'entry') front = true
    doors.push({ between, w, kind: out ? (kind === 'entry' ? 'entry' : 'balcony') : 'door' })
    // It goes through every wall it stands in, and right through, however thick that is.
    const cuts = walls
      .map((wall) => {
        const [a, b, c, d] = seen(door, wall),
          l = lengthOf(wall),
          from = Math.max(0, a),
          to = Math.min(l, b),
          deep = Math.min(d, wall.t / 2) - Math.max(c, -wall.t / 2)
        return { wall, from, to, deep, size: Math.max(0, to - from) * Math.max(0, deep) }
      })
      .filter((c) => c.to - c.from > 0.02 && c.deep > 0.02)
      .sort((p, q) => q.size - p.size)
    if (!cuts.length) left.push({ what: 'door', why: 'it stands in no wall' })
    cuts.forEach(({ wall, from, to }, k) => {
      if (out && k) return
      wall.openings.push({
        kind: out ? kind : k ? 'passage' : 'door',
        at: mm(from),
        w: mm(to - from),
        head: 2.05,
        ...(kind === 'window' ? { sill: 0 } : {})
      })
    })
  }
  for (const ring of plan.windows) {
    const pane = slab(points(ring)),
      host = walls
        .map((wall) => {
          const [a, b, c, d] = seen(pane, wall),
            from = Math.max(0, a),
            to = Math.min(lengthOf(wall), b)
          return {
            wall,
            from,
            to,
            size: Math.max(0, to - from) * Math.max(0, Math.min(d, wall.t / 2) - Math.max(c, -wall.t / 2))
          }
        })
        .sort((p, q) => q.size - p.size)[0]
    if (host?.size > 0 && !host.wall.openings.some((o) => o.at < host.to && host.from < o.at + o.w))
      host.wall.openings.push({ kind: 'window', at: mm(host.from), w: mm(host.to - host.from), sill: 0.85, head: 2.1 })
  }
  walls = walls.map(({ u, ...w }) => w)

  const xs = walls.flatMap((w) => [w.from[0] - w.t / 2, w.to[0] + w.t / 2, w.from[0] + w.t / 2, w.to[0] - w.t / 2]),
    zs = walls.flatMap((w) => [w.from[1] - w.t / 2, w.to[1] + w.t / 2, w.from[1] + w.t / 2, w.to[1] - w.t / 2]),
    flat = {
      name: `Swiss flat ${plan.id}`,
      height: CEILING,
      rooms,
      walls,
      furniture: [],
      dock: null,
      bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      problems: []
    }
  return { id: plan.id, split: plan.split, source: plan.source, flat, doors, left }
}
