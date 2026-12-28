// The house itself in paper: the board it stands on, floors, walls, windows, doors and the thin strips that make them believable.
import { wallPieces } from '../plan/walls.js'
import { HALF, OUTER, roomAt } from '../plan/plan.js'
import { EDGE, PAPER, WOOD, pose } from './kit.js'

export const BASE = 0.14 // thickness of the board under the flat
const PAINT = 0xf6f3ec,
  WALL = [PAINT, PAPER],
  FRAME = [0xd8b283, WOOD],
  TRIM = [0xf3efe6, PAPER],
  BOARD = [0xc7a679, PAPER],
  LEAF = [0x7d8f83, PAPER],
  METAL = [0x4a4f4c, PAPER],
  FINE = 0.55 // walls are large and plain: half the light map is enough for them
const both = [-1, 1],
  rising = (list) => list.sort((a, b) => a - b).filter((v, i) => !i || v - list[i - 1] > 1e-4)

/**
 * Which way a wall faces, for `stand` in paper.js: 1 long for an inner wall, 2 long and outwards for an outer one.
 * Where a flat goes round a corner and one wing stands behind another, the wall between you and the far wing is no outer one. If the
 * far wing is only a little to one side, the wall says it faces the other way: so it makes room for those who look past it at that
 * wing, and for nobody else.
 */
function facing(flat, { from: [ax, ay], to: [bx, by], t }) {
  const len = Math.hypot(bx - ax, by - ay),
    [c, s] = [(bx - ax) / len, (by - ay) / len],
    at = (u, v) => [(ax + bx) / 2 + c * u - s * v, (ay + by) / 2 + s * u + c * v],
    indoors = both.filter((side) => roomAt(flat.rooms, ...at(0, side * (t / 2 + 0.05))) >= 0),
    out = -indoors[0]
  // Does the flat end there, as far as a standing wall could hide something? Looks outdoors from a place on the wall.
  const ends = (u, aside) => {
    for (let d = 0.3; d < 3.5; d += 0.3) if (roomAt(flat.rooms, ...at(len * u + aside * d, out * d)) >= 0) return false
    return true
  }
  const near = both.filter((e) => !ends(0, e * 0.6))
  if (indoors.length !== 1 || near.length > 1 || ![-0.4, 0, 0.4].every((u) => ends(u, 0))) return [-s, c]
  const aside = near.length ? -near[0] : 0
  return [c * aside - s * out, s * aside + c * out].map((v) => (2 * v) / Math.hypot(1, aside))
}

/** The same for a tall thing with its back at a place: it stands and sinks with the outer wall behind it, or like an inner wall. */
export function leaning(flat, place, back) {
  const wall = flat.walls.find(
      (w) =>
        through(w, place, back, 0.2).length &&
        Math.abs((w.to[0] - w.from[0]) * back[1] - (w.to[1] - w.from[1]) * back[0]) > 0.1
    ),
    way = wall ? facing(flat, wall) : back
  return Math.hypot(...way) > 1.5 ? way : back
}

/** Draws the house into a kit. `low` is how high a wall still is when it has made way. */
export function drawHouse(k, flat, low) {
  drawBoard(k, flat)
  for (const w of flat.walls) drawWall(k, flat, w, low)
  for (const r of flat.rooms) {
    k.layer('floor:' + r.floor)
    // A hair of overlap, or the board shines through where the rectangles of one room meet.
    for (const [a, b, c, d] of r.rects) k.flat(a - 0.001, b - 0.001, c + 0.001, d + 0.001, 0.01, [0xffffff])
  }
}

// One board from overlapping ones. Edges that lie inside another board are left out.
function drawBoard(k, flat) {
  const out = OUTER - HALF + 0.05,
    boards = flat.rooms.flatMap((r) => r.rects).map(([a, b, c, d]) => [a - out, b - out, c + out, d + out])
  k.layer('things')
  for (const own of boards) {
    const [a, b, c, d] = own,
      inside = (x, y) => boards.some((q) => q !== own && x > q[0] && y > q[1] && x < q[2] && y < q[3]),
      spots = [0.001, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.999],
      hidden = [
        ['x', (t) => [a, b + (d - b) * t]],
        ['X', (t) => [c, b + (d - b) * t]],
        ['z', (t) => [a + (c - a) * t, b]],
        ['Z', (t) => [a + (c - a) * t, d]]
      ].filter(([, at]) => spots.every((t) => inside(...at(t))))
    k.box((a + c) / 2, -BASE, (b + d) / 2, c - a, BASE - 0.002, d - b, BOARD, {
      skip: 'y' + hidden.map(([face]) => face).join(''),
      detail: 0.3
    })
  }
}

// One wall from corner to corner. It stands or sinks as a whole, so it is drawn as a whole: two large sheets with holes in them.
function drawWall(k, flat, wall, low) {
  const [ax, ay] = wall.from,
    [bx, by] = wall.to,
    { t } = wall,
    len = Math.hypot(bx - ax, by - ay),
    c = (bx - ax) / len,
    s = (by - ay) / len,
    x = (ax + bx) / 2,
    y = (ay + by) / 2,
    { walls, glass, doors } = wallPieces({ walls: [wall], height: flat.height }),
    others = flat.walls.filter((w) => w !== wall),
    own = (p) => ({ ...p, u: (p.x - x) * c + (p.y - y) * s }), // measured from the middle of the wall
    pieces = walls.map(own),
    meets = (u) => others.some((w) => through(w, [x + c * u, y + s * u], [c, s], 0.004).length),
    // A wall ends a little short of the far side of the wall it meets, or its corners would show through there.
    [first, final] = both.map((e) => e * (len / 2 - (meets(e * (len / 2 - 0.01)) ? 0.02 : 0))),
    edges = rising(
      pieces.flatMap((p) => [p.u - p.len / 2, p.u + p.len / 2].map((u) => Math.min(final, Math.max(first, u))))
    ),
    rows = rising(pieces.flatMap((p) => [p.y0, p.y1])),
    solid = (u, v) => pieces.some((p) => Math.abs(u - p.u) < p.len / 2 && v > p.y0 && v < p.y1),
    beside = (side, off) => [x - s * side * (t / 2 + off), y + c * side * (t / 2 + off)],
    indoors = both.filter((side) => roomAt(flat.rooms, ...beside(side, 0.05)) >= 0),
    way = facing(flat, wall)
  k.layer('sinks', true).at(x, y, low, ...way)
  k.in(pose(x, 0, y, { turn: -Math.atan2(s, c) }), () => {
    for (const side of both) {
      const met = others.flatMap((w) => through(w, beside(side, 0.004), [c, s], len / 2 - 0.02)),
        us = rising([...edges, ...met.flat()]),
        mids = middles(us),
        turned = (list) => (side > 0 ? list : list.toReversed())
      // Where another wall meets this one there is no light to measure. The light map leaves that part out, and what it shows on
      // both sides fills the place when the other wall has sunk.
      let sum = 0
      const seen = [0]
      mids.forEach((m, i) => seen.push((sum += met.some(([a, b]) => m > a && m < b) ? 0 : us[i + 1] - us[i])))
      if (sum < 0.01) continue
      k.sheet(
        turned(us),
        rows.map((v) => v / flat.height),
        (u, v) => [u, v * flat.height, (side * t) / 2, 0, 0, side],
        WALL,
        {
          size: [sum, flat.height],
          lay: turned(seen).map((l) => l / sum),
          rise: [0, 1 / flat.height],
          foot: 0,
          detail: FINE,
          hole: (i, j) => !solid(turned(mids)[i], (rows[j] + rows[j + 1]) / 2)
        }
      )
      if (indoors.includes(side))
        for (const p of pieces)
          if (!p.y0 && p.y1 > 0.3)
            k.box(p.u, 0, side * (t / 2 + 0.006), p.len, 0.07, 0.012, TRIM, { skip: 'y', detail: 0.5 })
    }
    // The rest is wherever wall and no wall meet: the top, the ends, the insides of doors and windows.
    const [U, V] = [middles(edges), middles(rows)],
      full = (i, j) => solid(U[i] ?? Infinity, V[j] ?? Infinity),
      z = t / 2
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < edges.length; i++) {
        const u = edges[i],
          v = rows[j],
          long = edges[i + 1] - u,
          high = rows[j + 1] - v,
          tip = i === 0 || i === U.length
        if (full(i - 1, j) !== full(i, j)) {
          const out = full(i, j) ? -1 : 1, // which way this end looks
            look = tip && meets(u + out * 0.01) ? [PAINT, EDGE] : WALL
          if (out > 0) k.patch([u, v, -z], [0, high, 0], [0, 0, t], look, { foot: v, detail: FINE })
          else k.patch([u, v, -z], [0, 0, t], [0, high, 0], look, { foot: v, detail: FINE })
        }
        if (full(i, j - 1) && !full(i, j)) {
          let base = j - 1
          while (full(i, base - 1)) base--
          // A hair wider than the wall, or the mat would twinkle through where the two sheets meet.
          k.patch([u, v, z + 0.0008], [long, 0, 0], [0, 0, -t - 0.0016], WALL, { foot: rows[base], detail: FINE })
        }
        if (j && full(i, j) && !full(i, j - 1))
          k.patch([u, v, -z], [long, 0, 0], [0, 0, t], WALL, { foot: v, detail: FINE })
      }
    k.at(x, y, low + 0.004, ...way) // frames reach into the wall, so they are cut a hair higher than it
    for (const p of glass) k.in(pose(own(p).u, 0, 0), () => drawWindow(k, p, indoors))
    for (const p of doors) k.in(pose(own(p).u, 0, 0), () => drawDoor(k, p))
  })
}

const middles = (list) => list.slice(1).map((v, i) => (v + list[i]) / 2)

// The part of a line, measured from a point on it, that runs through a wall. `reach` is how far the line goes both ways.
function through({ from: [ax, ay], to: [bx, by], t }, [x, y], [c, s], reach) {
  const len = Math.hypot(bx - ax, by - ay),
    p = (bx - ax) / len,
    q = (by - ay) / len,
    dx = x - (ax + bx) / 2,
    dy = y - (ay + by) / 2
  let lo = -reach,
    hi = reach
  for (const [at, step, half] of [
    [dx * p + dy * q, c * p + s * q, len / 2],
    [dy * p - dx * q, s * p - c * q, t / 2]
  ]) {
    if (Math.abs(step) < 1e-6) {
      if (Math.abs(at) >= half) return []
      continue
    }
    const ends = [(-half - at) / step, (half - at) / step]
    lo = Math.max(lo, Math.min(...ends))
    hi = Math.min(hi, Math.max(...ends))
  }
  return hi - lo > 0.005 ? [[lo, hi]] : []
}

function drawWindow(k, p, inside) {
  k.pane(0, p.y0, 0, p.len, p.y1 - p.y0, 0)
  const h = p.y1 - p.y0,
    F = 0.05,
    deep = 0.07,
    parts = Math.max(1, Math.round(p.len / 0.95))
  for (const y of [p.y0, p.y1 - F]) k.box(0, y, 0, p.len, F, deep, FRAME, { skip: 'xX' })
  for (let i = 0; i <= parts; i++) {
    const x = -p.len / 2 + F / 2 + ((p.len - F) * i) / parts
    k.box(x, p.y0 + F, 0, i % parts ? F * 0.8 : F, h - 2 * F, deep, FRAME, { skip: 'y' })
  }
  if (p.y0 > 0.2)
    for (const s of inside) k.box(0, p.y0 - 0.025, s * (p.t / 4 + 0.03), p.len + 0.08, 0.028, p.t / 2, TRIM)
}

// Inside doors stand open and out of the way, as they do for the robot: only their frame is there. The front door is shut.
function drawDoor(k, p) {
  const F = 0.06,
    deep = p.t + 0.03
  for (const s of both) k.box(s * (p.len / 2 + F / 2 - 0.012), 0, 0, F, p.y1 + F - 0.012, deep, FRAME)
  k.box(0, p.y1 - 0.012, 0, p.len, F, deep, FRAME)
  k.box(0, 0.004, 0, p.len, 0.008, p.t, FRAME)
  if (p.kind !== 'entry') return
  k.box(0, 0.012, 0, p.len - 0.03, p.y1 - 0.024, 0.06, LEAF)
  const x = (p.hinge === 'end' ? -1 : 1) * (p.len / 2 - 0.09)
  for (const s of both) {
    for (const [y, h] of [
      [0.2, 0.7],
      [1.12, 0.78]
    ])
      k.box(0, y, s * 0.032, p.len - 0.34, h, 0.012, LEAF, { r: 0.004 })
    k.rod([x, 1.02, s * 0.03], [x, 1.02, s * 0.08], 0.012, METAL)
    k.rod([x, 1.02, s * 0.08], [x + (p.hinge === 'end' ? 0.12 : -0.12), 1.02, s * 0.08], 0.011, METAL)
  }
}
