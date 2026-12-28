// Which rooms something round gets into from the front door, by how wide it is. This is the question that Sokienah, Bouzir and Berkouk asked
// of the same ProcTHOR houses for wheelchairs (Buildings 16(23), 4842, 2026), so flatbot can be checked against answers it did not give.
//
// Where the disc starts decides some houses, so both rules are here. By ours the front door is open and the disc comes in through it: where
// something stands right behind the door, it is stuck on the threshold. Theirs was read in the paper and in the code of its deposit, and
// written down here after that: the door is shut, the disc starts inside, at the place nearest to the door where it has room, and if that is
// more than 80 cm away it gets nowhere. They also draw walls 8 cm thick where ours have 1 cm.
import { readFile } from 'node:fs/promises'
import { HAIR, bodies, off, ways } from '../../src/clearance.js'
import { distance } from '../../src/grid.js'
import { ROBOT } from '../../src/spec.js'
import { gridOf, inside } from './flat.js'

/**
 * Share of the 787 test houses in which every kind of room can be reached, in percent: { squares, exact } on their squares of 2 cm and by
 * their exact shapes (sections 3.2 and 3.3 and tables 3 to 6 of the paper). They did not measure the narrowest disc exactly.
 */
export const PUBLISHED = {
  0.4: { squares: 99.4 },
  0.76: { squares: 87.0, exact: 87.0 },
  0.915: { squares: 74.7, exact: 75.9 }
}
export const WIDTHS = Object.keys(PUBLISHED).map(Number),
  WIDEST = Math.max(...WIDTHS) + 0.05 // metres: how far apart two things may stand before it no longer matters here how far

/** Their answers for every single test house: { houses, shut: { width: [houses] }, widest, repairs }, see published.mjs. */
export const answers = async () => JSON.parse(await readFile(new URL('lists/published.json', import.meta.url), 'utf8'))

const THEIRS = { wall: 0.08, far: 0.8, inset: 0.06 }, // metres: thickness, how far the start may be from the door, how deep in a room counts
  CELL = 0.05 // the squares only tell what hangs together, widths come from the shapes

const doorsOf = (flat, change) => ({
  ...flat,
  walls: flat.walls.flatMap((w) => change(w, { ...w, openings: w.openings.map(open) }))
})
const open = (o) => (o.kind === 'entry' ? { ...o, kind: 'passage' } : o)

/** The same flat with its front door open. */
export const ajar = (flat) => doorsOf(flat, (w, own) => [own])

/** The same flat as they draw it: thick walls, and the front door a line in the middle of its wall. */
export const asDrawn = (flat) =>
  doorsOf(flat, (w, own) => {
    const l = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]),
      at = (s) => w.from.map((v, k) => v + ((w.to[k] - v) * s) / l)
    return [
      { ...own, t: THEIRS.wall },
      ...w.openings
        .filter((o) => o.kind === 'entry')
        .map((o) => ({ from: at(o.at), to: at(o.at + o.w), t: 0.001, openings: [] }))
    ]
  })

const nearest = (list, x, y) => list.reduce((d, b) => Math.min(d, off(b, x, y)), Infinity)
const CORNERS = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ],
  FINE = 0.0005 // metres: half the size of the smallest squares looked at

/**
 * Looks at the middle of a square, and at its quarters and theirs in turn as long as `look` wants to see more. From the middle to anywhere
 * in the square it is no more than `reach`, so the room there cannot be more than `reach` larger or smaller.
 */
function closer(x, y, half, look) {
  if (!look(x, y, half * Math.SQRT2) || half < FINE) return
  for (const [u, v] of CORNERS) closer(x + (u * half) / 2, y + (v * half) / 2, half / 2, look)
}

/** A house to send discs through. Everything is measured between the things themselves. */
export class House {
  static FAR = THEIRS.far

  /** @param most  metres: wider gaps are not looked at */
  constructor(flat, entrance, rule, most = WIDEST) {
    const theirs = rule === 'theirs'
    this.home = theirs ? asDrawn(flat) : ajar(flat)
    this.grid = gridOf(this.home, ROBOT, CELL)
    this.list = bodies(this.home, ROBOT.height)
    Object.assign(this, { flat, entrance, theirs, most, known: new Map() })
  }
  spot(c) {
    const { nx, x0, y0, cell } = this.grid
    return [x0 + ((c % nx) + 0.5) * cell, y0 + (Math.floor(c / nx) + 0.5) * cell]
  }

  /** The place nearest to the front door where a disc has room: { at, far }, or null. */
  start(width) {
    const { list, entrance, grid } = this,
      [px, py] = entrance,
      away = ([x, y]) => Math.hypot(x - px, y - py),
      squares = []
    let best = null
    grid.roomOf.forEach((r, c) => r >= 0 && squares.push(this.spot(c)))
    for (const [x, y] of squares.sort((a, b) => away(a) - away(b))) {
      if (best && away([x, y]) - grid.cell > best.far) break
      closer(x, y, grid.cell / 2, (x, y, reach) => {
        const far = away([x, y])
        if (best && far - reach >= best.far) return false
        const room = nearest(list, x, y)
        if (room >= width / 2 && !(best?.far <= far)) best = { at: [x, y], far }
        return room + reach >= width / 2
      })
    }
    return best
  }

  /** May a disc start so far from the middle of the door? */
  near(far) {
    return !this.theirs || far <= THEIRS.far
  }

  /** Does the middle of a disc that got there count as being in the room? */
  counts(room, x, y) {
    return !this.theirs || within(room.poly, x, y, THEIRS.inset)
  }

  /** What ways() in src/clearance.js says about the ways from a place. */
  from([x, y]) {
    const { nx, x0, y0, cell } = this.grid,
      at = Math.floor((y - y0) / cell) * nx + Math.floor((x - x0) / cell)
    if (!this.known.has(at))
      this.known.set(at, ways(this.grid, this.list, [{ at, out: Infinity, width: Infinity }], this.most))
    return this.known.get(at)
  }

  /** The widest way from a place to every kind of room: { kind: metres }. There has to be room to stand at its end as well. */
  ways(place) {
    const { flat, grid, list, most } = this,
      { cell, roomOf } = grid,
      { of, way, clear } = this.from(place),
      best = Object.fromEntries(flat.rooms.map((r) => [r.kind, 0])),
      more = []
    for (let c = 0; c < of.length; c++) {
      if (roomOf[c] < 0) continue
      const room = flat.rooms[roomOf[c]],
        wide = Math.min(way[of[c]], most),
        [x, y] = this.spot(c)
      if (Math.min(wide, 2 * clear[c] + 1.5 * cell) <= best[room.kind]) continue
      if (this.counts(room, x, y)) best[room.kind] = Math.max(best[room.kind], Math.min(wide, 2 * clear[c]))
      more.push({ room, wide, x, y, could: Math.min(wide, 2 * clear[c] + 1.5 * cell) })
    }
    // The middle of a square is seldom the best place in it.
    for (const { room, wide, x, y, could } of more.sort((a, b) => b.could - a.could)) {
      const { kind } = room
      if (could <= best[kind] + 2 * FINE) continue
      closer(x, y, cell / 2, (x, y, reach) => {
        const free = 2 * nearest(list, x, y)
        if (this.counts(room, x, y)) best[kind] = Math.max(best[kind], Math.min(wide, free))
        return Math.min(wide, free + 2 * reach) > best[kind] + 2 * FINE
      })
    }
    return best
  }
}

/** Is a point inside a room, and at least so far from its outline? */
const within = (poly, x, y, far) =>
  inside(poly, x, y) &&
  poly.every(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length],
      ex = bx - ax,
      ey = by - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    return Math.hypot(ax + ex * t - x, ay + ey * t - y) >= far
  })

/**
 * How far discs of some widths get from the front door, measured between the things themselves and not on squares.
 * @param rule  where the disc starts, 'ours' or 'theirs', see above
 * @returns { width: { far, way, shut } }: how many metres from the middle of the door it starts, null if it has no room anywhere; the widest
 *   way from there to a room of every kind, in metres and never more than WIDEST; and the kinds it does not get to
 */
export function reached(flat, entrance, widths = WIDTHS, rule = 'ours') {
  const house = new House(flat, entrance, rule, Math.max(WIDEST, ...widths)),
    kinds = [...new Set(flat.rooms.map((r) => r.kind))]
  return Object.fromEntries(
    widths.map((width) => {
      const start = house.start(width),
        far = start?.far ?? null
      if (!start || !house.near(far)) return [width, { far, way: 0, shut: kinds }]
      const best = house.ways(start.at)
      return [width, { far, way: Math.min(...Object.values(best)), shut: kinds.filter((k) => best[k] < width - HAIR) }]
    })
  )
}

/**
 * The kinds of room a disc cannot get to from the front door: { width: [kinds] } for every one of the widths. It comes in through that
 * door, which is open: where something stands right behind it, the disc is stuck on the threshold and everything else is out of reach.
 */
export function shutTo(flat, entrance, widths, cell = 0.01) {
  const { nx, ny, x0, y0, solid, roomOf } = gridOf(ajar(flat), undefined, cell),
    n = nx * ny,
    gap = distance({ nx, ny, n }, solid, cell),
    seen = new Uint8Array(n),
    queue = new Int32Array(n),
    kinds = [...new Set(flat.rooms.map((r) => r.kind))]
  return Object.fromEntries(
    widths.map((width) => {
      const need = width / 2 + cell / 2 - 1e-6 // from the middle of a free square to the middle of the taken one
      let start = -1,
        near = Infinity
      for (let c = 0; c < n; c++) {
        if (roomOf[c] < 0 || gap[c] < need) continue
        const d =
          (x0 + ((c % nx) + 0.5) * cell - entrance[0]) ** 2 +
          (y0 + (Math.floor(c / nx) + 0.5) * cell - entrance[1]) ** 2
        if (d < near) {
          near = d
          start = c
        }
      }
      if (start < 0) return [width, kinds]
      const found = new Set()
      let count = 1
      seen.fill(0)
      seen[start] = 1
      queue[0] = start
      for (let k = 0; k < count; k++) {
        const c = queue[k]
        found.add(flat.rooms[roomOf[c]].kind)
        for (const o of [-1, 1, -nx, nx])
          if (!seen[c + o] && gap[c + o] >= need && roomOf[c + o] >= 0) {
            seen[c + o] = 1
            queue[count++] = c + o
          }
      }
      return [width, kinds.filter((k) => !found.has(k))]
    })
  )
}
