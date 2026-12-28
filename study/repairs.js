// What does it cost to open a house by moving one thing? Sokienah et al. (Buildings 16(23), 4842, 2026) did it in 47 ProcTHOR test houses
// that a disc of 76 cm could not go through. Here the same houses get the same question, the same disc and the same rules for where a thing
// may stand, and three more answers: the least that can be enough, the shortest single shift found, and the shortest of some random ones.
// Theirs is a search for any place that works. It never aimed at the nearest one, so it is no rival, only the one published answer there is.
import { Cuts, HAIR, bodies, gates, off, room, shape, shortest } from '../src/clearance.js'
import { depth } from '../src/moves.js'
import { outline } from '../src/plan/furniture.js'
import { ROBOT } from '../src/spec.js'
import { random } from '../src/vacuum.js'
import { seedOf } from './errors.js'
import { inside } from './homes/flat.js'
import { countedByThem } from './homes/procthor.js'
import { House, answers } from './homes/reach.js'

export const DISC = 0.76,
  USUAL = 60 // centimetres: no random shift goes further, as in the advice of flatbot
const LONGEST = 180, // centimetres: the longest of theirs is 176
  WAYS = 32, // directions
  APART = 0.05, // metres they leave between a thing and the outline of its room, and between it and other things
  DOORS = 0.5 // metres they keep free around every doorway

/** The houses in question, with what was moved there and how far. */
export const repaired = async () => (await answers()).repairs.list

const slid = (f, dx, dy) => ({ ...f, at: [f.at[0] + dx, f.at[1] + dy] }),
  body = (f) => shape(0, outline(f)),
  after = (flat, i, dx, dy) => ({ ...flat, furniture: flat.furniture.map((f, k) => (k === i ? slid(f, dx, dy) : f)) }),
  without = (flat, i) => ({ ...flat, furniture: flat.furniture.filter((_, k) => k !== i) }),
  narrowest = (ways) => Math.min(...Object.values(ways))

/** Their rules: a thing stays in its room, away from its walls and from all other things, and out of the way of doors. */
function allowed(flat, i) {
  const own = flat.furniture[i],
    { poly } = flat.rooms.find((r) => inside(r.poly, ...own.at)) ?? {},
    edges = poly?.map((p, k) => shape(0, [p, poly[(k + 1) % poly.length]])),
    others = without(flat, i).furniture.map(body),
    doors = flat.walls.flatMap(({ from, to, openings }) => {
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]),
        at = (s) => from.map((v, k) => v + ((to[k] - v) * s) / l)
      return openings.filter((o) => o.kind !== 'window').map((o) => shape(0, [at(o.at), at(o.at + o.w)]))
    })
  return (dx, dy) => {
    const here = body(slid(own, dx, dy)),
      clear = (list, by) => list.every((b) => !shortest(here, b, by))
    return (
      !!poly &&
      here.poly.every((p) => inside(poly, ...p)) &&
      clear(edges, APART) &&
      clear(doors, DOORS) &&
      clear(others, APART) &&
      others.every((b) => depth(here.poly, b.poly) < 0)
    )
  }
}

/** Does the disc get from the front door to a room of every kind? */
function opens(flat, entrance) {
  const house = new House(flat, entrance, 'theirs'),
    start = house.start(DISC)
  return !!start && house.near(start.far) && narrowest(house.ways(start.at)) >= DISC - HAIR
}

/** The same at a glance, for thousands of places of one thing: it may say yes where the answer is no, but never the other way round. */
function glance(flat, entrance, i) {
  const { grid, list } = new House(without(flat, i), entrance, 'theirs'),
    { nx, x0, y0, cell, roomOf } = grid,
    n = roomOf.length,
    most = cell * Math.SQRT1_2, // from the middle of a square to its corner
    clear = room(grid, list, DISC),
    spot = (c) => [x0 + ((c % nx) + 0.5) * cell, y0 + (Math.floor(c / nx) + 0.5) * cell],
    kinds = [...new Set(flat.rooms.map((r) => r.kind))],
    kindOf = Int8Array.from(roomOf, (r) => (r < 0 ? -1 : kinds.indexOf(flat.rooms[r].kind))),
    may = (c) => kindOf[c] >= 0 && clear[c] + most >= DISC / 2,
    squares = Array.from({ length: n }, (_, c) => c).filter(may),
    starts = squares.filter((c) => {
      const [x, y] = spot(c)
      return Math.hypot(x - entrance[0], y - entrance[1]) <= House.FAR + most
    }),
    base = new Cuts(grid),
    cuts = new Cuts(grid),
    { right, down } = cuts,
    seen = new Uint8Array(n),
    queue = new Int32Array(n)
  for (const b of list) base.sides(b)
  for (const g of gates(list, DISC)) base.gate(g, 0)
  return (dx, dy) => {
    const [own] = bodies({ ...flat, walls: [], furniture: [slid(flat.furniture[i], dx, dy)] }, ROBOT.height),
      found = new Set(),
      wide = DISC - HAIR,
      free = (c) => may(c) && off(own, ...spot(c)) + most >= DISC / 2
    right.set(base.right)
    down.set(base.down)
    cuts.sides(own)
    for (const q of list) {
      const g = shortest(own, q, DISC)
      if (g) cuts.gate({ ...g, a: own, b: q }, 0)
    }
    seen.fill(0)
    let count = 0
    const go = (c) => {
      if (seen[c]) return
      seen[c] = 1
      queue[count++] = c
    }
    for (const c of starts) if (free(c)) go(c)
    for (let k = 0; k < count; k++) {
      const c = queue[k]
      if (kindOf[c] >= 0 && !found.has(kindOf[c]) && free(c)) found.add(kindOf[c])
      if (right[c] >= wide) go(c + 1)
      if (c % nx && right[c - 1] >= wide) go(c - 1)
      if (c + nx < n && down[c] >= wide) go(c + nx)
      if (c >= nx && down[c - nx] >= wide) go(c - nx)
    }
    return found.size === kinds.length
  }
}

/**
 * The bound asks for room at both ends of the way before anything is moved. Is there, in every kind of room, a spot that had it, and does
 * the disc get there from where it started before?
 */
function sameSpots(before, flat, entrance, { at }) {
  const house = new House(flat, entrance, 'theirs'),
    { grid, list } = house,
    enough = DISC / 2 - HAIR
  if (list.some((b) => off(b, ...at) < enough)) return false
  const { of, way, clear } = house.from(at),
    had = room(grid, before.list, DISC),
    found = new Set()
  for (let c = 0; c < of.length; c++) {
    const r = flat.rooms[grid.roomOf[c]]
    if (r && way[of[c]] >= DISC - HAIR && clear[c] >= enough && had[c] >= enough && house.counts(r, ...house.spot(c)))
      found.add(r.kind)
  }
  return flat.rooms.every((r) => found.has(r.kind))
}

/**
 * One house, all lengths in centimetres.
 * @param job    one of repaired()
 * @param tries  how many random shifts to look at
 * @returns { house, theirs, open }, and if it is not `open` between the shapes to begin with, also { atLeast, cm, thing, sound, byChance }:
 *   `atLeast` is null where the disc has no place to start from before the shift, for then the bound says nothing; `cm` is the shortest
 *   shift found, null if there is none up to LONGEST; and `sound` says whether the bound has to hold for that shift
 */
export async function repair({ house, moved }, tries) {
  const { flat, entrance, things } = await countedByThem(house),
    before = new House(flat, entrance, 'theirs'),
    start = before.start(DISC),
    placed = !!start && before.near(start.far),
    way = placed ? narrowest(before.ways(start.at)) : 0,
    row = { house, theirs: 100 * moved, open: way >= DISC - HAIR }
  if (row.open) return row
  const loose = flat.furniture.flatMap((f, i) =>
      things[i].loose && opens(without(flat, i), entrance)
        ? [{ i, f, may: allowed(flat, i), maybe: glance(flat, entrance, i) }]
        : []
    ),
    works = ({ i, may, maybe }, dx, dy) => may(dx, dy) && maybe(dx, dy) && opens(after(flat, i, dx, dy), entrance),
    near = gates(before.list, DISC),
    all = loose
      .flatMap((t) => {
        const across = near
            .filter(({ a, b }) => (a.who === t.i) !== (b.who === t.i))
            .map(({ from, to }) => Math.atan2(to[1] - from[1], to[0] - from[0])),
          sides = [0, 1].map((k) => ((t.f.rot || 0) * Math.PI) / 180 + (k * Math.PI) / 2),
          turns = [
            ...Array.from({ length: WAYS }, (_, k) => (k * 2 * Math.PI) / WAYS),
            ...[...sides, ...across].flatMap((a) => [a, a + Math.PI])
          ]
        return turns.flatMap((a) =>
          Array.from({ length: LONGEST }, (_, k) => ({
            t,
            cm: k + 1,
            dx: ((k + 1) * Math.cos(a)) / 100,
            dy: ((k + 1) * Math.sin(a)) / 100
          }))
        )
      })
      .sort((a, b) => a.cm - b.cm),
    best = all.find(({ t, dx, dy }) => works(t, dx, dy))
  Object.assign(row, {
    atLeast: placed ? 100 * (DISC - way) : null,
    cm: best?.cm ?? null,
    thing: best ? things[best.t.i].name : null,
    sound: placed && !!best && sameSpots(before, after(flat, best.t.i, best.dx, best.dy), entrance, start)
  })

  const u = random(seedOf('repair', house))
  let least = null
  for (let k = 0, draws = 0; loose.length && k < tries && draws < 100 * tries; draws++) {
    const t = loose[Math.floor(u() * loose.length)],
      a = 2 * Math.PI * u(),
      cm = USUAL * u(),
      d = [Math.cos(a) * cm, Math.sin(a) * cm].map((v) => v / 100)
    if ((least !== null && cm >= least) || !t.may(...d)) continue
    k++
    if (works(t, ...d)) least = cm
  }
  return { ...row, byChance: least }
}
