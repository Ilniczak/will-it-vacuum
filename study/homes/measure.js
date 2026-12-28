// What a home is like, in numbers that mean the same for a flat out of the generator, a ProcTHOR house and a Swiss flat: how big its rooms
// are, how many ways lead from room to room and how wide those are, how full it stands, and how far things stand apart.
import { distance } from '../../src/grid.js'
import { outline } from '../../src/plan/furniture.js'
import { solids } from '../../src/plan/compile.js'
import { gridOf } from './flat.js'

const CELL = 0.02,
  OPEN = 1.8, // a kitchen that opens to the living room on more than this is a part of it, whatever the source calls it
  FAR = 1.2 // metres; two things further apart than this have no gap between them, only floor

const USES = [
  ['living', /^living|^main room/i],
  ['bedroom', /^bedroom|^guest|^child|^teen|^nursery|^playroom|^study/i],
  ['kitchen', /^kitchen/i],
  ['bath', /^bath|^shower|^toilet/i],
  ['hall', /^hall/i]
]
const useOf = (room) => room.use || USES.find(([, name]) => name.test(room.name.en || room.name))?.[0] || 'other'

/**
 * @returns { area, rooms: [{ use, area, side }], ways: [{ w, door }], full, pieces, gaps: [metres] }
 *   area   square metres of floor inside the walls, `side` the widest circle that fits into the empty room: its short side
 *   ways   every connection between two rooms, `w` its width; `door` when it is a door, else a passage or open floor
 *   full   share of the floor that things stand on, seen from above; `pieces` how many there are
 *   gaps   between every two things (or a thing and a wall) that see each other and are less than 1.2 m apart
 */
export function measure(flat) {
  const bare = { ...flat, furniture: [] },
    g = gridOf(bare, undefined, CELL),
    { nx, ny, solid, roomOf } = g,
    uses = flat.rooms.map(useOf)
  const doors = flat.walls.flatMap(({ from, to, openings = [] }) => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1])
    return openings
      .filter((o) => o.kind === 'door')
      .map(({ at, w }) => ({ w, at: [0, 1].map((k) => from[k] + ((to[k] - from[k]) * (at + w / 2)) / l) }))
  })
  let ways = waysOf(g, doors)
  uses.forEach((use, k) => {
    const host = (q) => q.between.find((r) => r !== k),
      open = ways.find(
        (q) => use === 'kitchen' && !q.door && q.w > OPEN && q.between.includes(k) && uses[host(q)] === 'living'
      )
    if (!open) return
    for (let c = 0; c < roomOf.length; c++) if (roomOf[c] === k) roomOf[c] = host(open)
    uses[k] = null
  })
  if (uses.includes(null)) ways = waysOf(g, doors)

  // Every square at a wall or at the border to another room is an edge; the middle of a room is as far as one gets from any.
  const cells = new Float64Array(uses.length),
    side = new Float64Array(uses.length),
    edge = new Uint8Array(nx * ny)
  for (let c = 0; c < roomOf.length; c++)
    edge[c] = solid[c] || roomOf[c] < 0 || roomOf[c + 1] !== roomOf[c] || roomOf[c + nx] !== roomOf[c] ? 1 : 0
  const deep = distance({ nx, ny, n: nx * ny }, edge, CELL)
  for (let c = 0; c < roomOf.length; c++) {
    const k = roomOf[c]
    if (k < 0 || solid[c]) continue
    cells[k]++
    if (2 * deep[c] > side[k]) side[k] = 2 * deep[c]
  }
  const rooms = uses.flatMap((use, k) =>
      use && cells[k] ? [{ use, area: cells[k] * CELL * CELL, side: side[k] }] : []
    ),
    area = rooms.reduce((s, r) => s + r.area, 0),
    things = flat.furniture.filter((f) => f.low !== 'flat')
  return { area, rooms, ways, full: covered(things) / area, pieces: things.length, gaps: gapsOf(flat) }
}

/** Where the floor of one room goes over into the floor of another: { between: [room, room], w, door }, w the length of that border. */
function waysOf({ x0, y0, nx, solid, roomOf }, doors) {
  const border = new Map()
  for (let c = 0; c < roomOf.length; c++) {
    const a = roomOf[c]
    if (a < 0 || solid[c]) continue
    for (const o of [1, nx]) {
      const b = roomOf[c + o] ?? -1
      if (b < 0 || b === a || solid[c + o]) continue
      const key = Math.min(a, b) * 128 + Math.max(a, b)
      if (!border.has(key)) border.set(key, new Set())
      border.get(key).add(c)
    }
  }
  const out = []
  for (const [key, cells] of border)
    for (const first of cells) {
      if (!cells.delete(first)) continue
      const box = [Infinity, Infinity, -Infinity, -Infinity],
        queue = [first]
      for (const c of queue) {
        const i = c % nx,
          j = (c - i) / nx
        box[0] = Math.min(box[0], i)
        box[1] = Math.min(box[1], j)
        box[2] = Math.max(box[2], i)
        box[3] = Math.max(box[3], j)
        for (let q = -3; q <= 3; q++)
          for (let p = -3; p <= 3; p++) if (cells.delete(c + q * nx + p)) queue.push(c + q * nx + p)
      }
      const w = (Math.max(box[2] - box[0], box[3] - box[1]) + 1) * CELL,
        x = x0 + ((box[0] + box[2] + 1) / 2) * CELL,
        y = y0 + ((box[1] + box[3] + 1) / 2) * CELL,
        door = doors.find((d) => Math.hypot(d.at[0] - x, d.at[1] - y) < 0.3 && d.w > w - 0.1)
      // A door is as wide as it is drawn; everything else is as wide as the floor.
      if (w >= 0.4) out.push({ between: [key >> 7, key & 127], w: door ? door.w : w, door: !!door })
    }
  return out
}

/** Square metres of floor with something above it. */
function covered(things) {
  if (!things.length) return 0
  const polys = things.map(outline),
    all = polys.flat(),
    [x0, y0] = [0, 1].map((k) => Math.min(...all.map((p) => p[k]))),
    nx = Math.ceil((Math.max(...all.map((p) => p[0])) - x0) / CELL),
    taken = new Set()
  for (const p of polys) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...p.map((q) => q[k % 2])))
    for (let j = Math.floor((b - y0) / CELL); j < (d - y0) / CELL; j++)
      for (let i = Math.floor((a - x0) / CELL); i < (c - x0) / CELL; i++)
        if (within(p, x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL)) taken.add(j * nx + i)
  }
  return taken.size * CELL * CELL
}
const within = (p, x, y) =>
  p.every(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length]
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0
  })

// ---------- gaps ----------

const toEdge = ([x, y], [ax, ay], [bx, by]) => {
  const ex = bx - ax,
    ey = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
  return [ax + ex * t, ay + ey * t]
}
/** The two nearest points of two convex outlines, or null when they touch or overlap. Two edges side by side give several such pairs. */
function between(p, q) {
  if (p.some((v) => within(q, ...v)) || q.some((v) => within(p, ...v))) return null
  let best = { d: Infinity, ends: [] }
  for (const [one, two, turned] of [
    [p, q, false],
    [q, p, true]
  ])
    for (const v of one)
      two.forEach((a, i) => {
        const w = toEdge(v, a, two[(i + 1) % two.length]),
          d = Math.hypot(v[0] - w[0], v[1] - w[1])
        if (d < best.d - 1e-6) best = { d, ends: [] }
        if (d < best.d + 1e-6) best.ends.push(turned ? [w, v] : [v, w])
      })
  // Two bars can cross without a corner inside the other.
  return best.d > 1e-6 && !p.some((a, i) => q.some((b, j) => cross(a, p[(i + 1) % p.length], b, q[(j + 1) % q.length])))
    ? best
    : null
}
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const cross = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0

/** All gaps of a flat that are narrower than 1.2 m, in metres. */
export function gapsOf(flat) {
  const things = flat.furniture.filter((f) => f.low !== 'flat')
  if (!things.length) return []
  const bodies = things.map((f) => outline(f)),
    walls = solids({ ...flat, furniture: [] }).polys,
    all = [...bodies, ...walls],
    boxes = all.map((p) => [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...p.map((q) => q[k % 2])))),
    apart = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]),
    out = []
  bodies.forEach((p, i) => {
    // A thing has one gap to all the pieces of wall on one side of it, not one to each of them.
    const seen = []
    for (let j = i + 1; j < all.length; j++) {
      if (apart(boxes[i], boxes[j]) > FAR) continue
      const g = between(p, all[j])
      if (!g || g.d > FAR || g.d < 0.005) continue
      const free = g.ends.find(([a, b]) => {
        const line = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]
        return all.every(
          (s, k) =>
            k === i ||
            k === j ||
            apart(line, boxes[k]) > 0 ||
            (!within(s, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) &&
              !s.some((v, n) => cross(a, b, v, s[(n + 1) % s.length])))
        )
      })
      if (!free) continue
      if (j < bodies.length) out.push(g.d)
      else {
        const [a, b] = free,
          way = [(b[0] - a[0]) / g.d, (b[1] - a[1]) / g.d],
          same = seen.find((s) => s.way[0] * way[0] + s.way[1] * way[1] > 0.95)
        if (!same) seen.push({ way, d: g.d })
        else same.d = Math.min(same.d, g.d)
      }
    }
    out.push(...seen.map((s) => s.d))
  })
  return out
}

// ---------- comparing two lots of numbers ----------

/** The value below which a share `p` of the numbers lies, straight between neighbours. */
export function quantile(list, p) {
  const s = Float64Array.from(list).sort(),
    k = (s.length - 1) * p,
    i = Math.floor(k)
  return s.length ? s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i) : NaN
}

/** Kolmogorov and Smirnov: the biggest difference between the shares of two lots that lie below the same value, 0 to 1. */
export function ks(a, b) {
  const p = Float64Array.from(a).sort(),
    q = Float64Array.from(b).sort()
  let i = 0,
    j = 0,
    d = 0
  while (i < p.length && j < q.length) {
    const v = Math.min(p[i], q[j])
    while (i < p.length && p[i] <= v) i++
    while (j < q.length && q[j] <= v) j++
    d = Math.max(d, Math.abs(i / p.length - j / q.length))
  }
  return d
}
/** What ks() stays below in 95 of 100 cases when both lots come from the same source (large samples, independent numbers). */
export const byChance = (n, m) => 1.358 * Math.sqrt((n + m) / (n * m))
