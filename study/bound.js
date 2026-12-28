// Attacks on the lower bound of docs/smallest-shift.md. It says: if a robot of width D gets from one spot to another once things stand
// elsewhere, and only one of width w did before, then the two longest shifts add up to D - w or more, however many things were moved. A
// shift is as long as the way of the point that goes furthest. All it asks for is that a robot of width D had room at both spots before.
import { WIDEST, off, shape, ways } from '../src/clearance.js'
import { outline } from '../src/plan/furniture.js'
import { random } from '../src/vacuum.js'
import { seedOf } from './errors.js'

const CELL = 0.05, // metres. Widths are exact on any grid, as long as the way itself is wider than its squares
  SIDE = 2, // metres from the middle of the room to its walls
  CRACK = 0.1, // metres: nobody calls a narrower gap a way
  SLACK = 0.0001 // metres that rounding may cost
const squares = (cell) => {
  const n = Math.ceil((2 * SIDE + 0.2) / cell) + 1
  return { x0: -SIDE - 0.1, y0: -SIDE - 0.1, nx: n, ny: n, cell }
}
const GRID = squares(CELL),
  FINER = squares(CELL / 3) // to look at a suspect again. Three to one: the middle of a square stays the middle of one

const at = ({ x0, y0, nx, cell }, [x, y]) => Math.floor((y - y0) / cell) * nx + Math.floor((x - x0) / cell),
  // Spots lie in the middle of a square: then no thing can stand between the spot and what the square stands for.
  middle = ([x, y]) =>
    [x, y].map((v, k) => GRID[k ? 'y0' : 'x0'] + (Math.floor((v - GRID[k ? 'y0' : 'x0']) / CELL) + 0.5) * CELL)

/** The widest way from one spot to another, and the gate that makes it no wider. */
function widest(list, [from, to], grid = GRID) {
  const w = ways(grid, list, [{ at: at(grid, from), out: Infinity, width: Infinity }]),
    r = w.of[at(grid, to)]
  return { wide: Math.min(w.way[r], WIDEST), gate: w.gates[w.by[r]] }
}
/** How wide a disc there is room for at the tighter one of the two spots. */
const roomAt = (list, spots) => 2 * Math.min(...spots.flatMap(([x, y]) => list.map((b) => off(b, x, y))))

/** One thing pushed by `by` and turned by `turn` around a point, and how far the point of it goes that goes furthest. */
export function push(parts, { by: [dx, dy], turn = 0, around: [px, py] = [0, 0] }) {
  const c = Math.cos(turn),
    s = Math.sin(turn),
    go = ([x, y]) => [px + (x - px) * c - (y - py) * s + dx, py + (x - px) * s + (y - py) * c + dy]
  return {
    parts: parts.map((b) => shape(b.who, b.poly.map(go), b.r)),
    // The way of a point grows with it in every direction, so a corner goes furthest. A round thing that turns stays the same.
    far: Math.max(...parts.flatMap((b) => b.poly.map((p) => Math.hypot(...go(p).map((v, k) => v - p[k])))))
  }
}

/** A room in two halves with a doorway, four to nine things in it, half of them near the doorway, and one spot in either half. */
function scene(u) {
  const any = (a, b) => a + (b - a) * u(),
    door = any(-1, 1),
    half = any(0.2, 0.42),
    walls = [
      [-SIDE - 0.1, -SIDE - 0.1, SIDE + 0.1, -SIDE],
      [-SIDE - 0.1, SIDE, SIDE + 0.1, SIDE + 0.1],
      [-SIDE - 0.1, -SIDE - 0.1, -SIDE, SIDE + 0.1],
      [SIDE, -SIDE - 0.1, SIDE + 0.1, SIDE + 0.1],
      [-SIDE - 0.1, -0.05, door - half, 0.05],
      [door + half, -0.05, SIDE + 0.1, 0.05]
    ].map(([a, b, c, d]) =>
      shape('wall', [
        [a, b],
        [c, b],
        [c, d],
        [a, d]
      ])
    ),
    things = Array.from({ length: 4 + Math.floor(u() * 6) }, (_, i) => {
      const near = u() < 0.5,
        at = [near ? door + any(-0.7, 0.7) : any(-1.8, 1.8), near ? any(-0.6, 0.6) : any(-1.8, 1.8)],
        kind = u(),
        rot = any(0, 180),
        size = [any(0.3, 1.4), any(0.3, 0.9)]
      if (kind < 0.25) return [shape(i, [at], any(0.03, 0.4))]
      if (kind < 0.75) return [shape(i, outline({ at, size, rot }))]
      // A table: four legs that only move together.
      return outline({ at, size, rot }).map((p) => shape(i, [p], 0.03))
    }),
    spots = [
      [any(-1.8, 1.8), any(-1.8, -0.3)],
      [any(-1.8, 1.8), any(0.3, 1.8)]
    ].map(middle)
  return { walls, things, spots }
}

/**
 * One to five shifts. Half the time they go where they help most: the two sides of the narrowest gate apart, the others not further than the
 * shorter one of those two.
 */
function attack(u, { things }, gate, turning) {
  const any = (a, b) => a + (b - a) * u(),
    one = (far, angle = any(0, 2 * Math.PI)) => ({ by: [far * Math.cos(angle), far * Math.sin(angle)] }),
    moves = new Map(),
    long = any(0.02, 0.35),
    short = long * u(),
    sides = [gate.a, gate.b].filter((b) => b.who !== 'wall')
  if (u() < 0.5 && sides.length && gate.a.who !== gate.b.who) {
    const angle = Math.atan2(gate.to[1] - gate.from[1], gate.to[0] - gate.from[0])
    sides
      .sort(() => u() - 0.5)
      .forEach((b, k) => moves.set(b.who, one(k ? short : long, b === gate.a ? angle + Math.PI : angle)))
  }
  const count = Math.max(moves.size, 1 + Math.floor(u() * Math.min(5, things.length)))
  while (moves.size < count) {
    const i = Math.floor(u() * things.length)
    if (!moves.has(i)) moves.set(i, one(moves.size ? any(0, short) : long))
  }
  if (turning)
    for (const [i, m] of moves) {
      const { box } = things[i][0]
      Object.assign(m, { turn: any(-0.5, 0.5), around: [any(box[0], box[2]), any(box[1], box[3])] })
    }
  return moves
}

/**
 * Tries the bound on random rooms, on things that only slide or that turn as well. A room counts when the way between the two spots is
 * narrower than the room at either: only then can a push make it wider.
 * @returns {
 *   cases, opened   rooms tried, and those in which a wider robot got through afterwards
 *   broken          cases in which that took less than the bound says, found once more on finer squares: they are in `against`
 *   tightest        the largest share of the two longest shifts that turned into width
 *   nearest         metres that were left to the bound in the closest case, below zero if it was broken
 * }
 */
export function tryBound({ cases, seed, turning = false }) {
  const u = random(seedOf('bound', seed, turning)),
    found = { cases, opened: 0, broken: 0, tightest: 0, nearest: Infinity, against: [] }
  for (let c = 0; c < cases;) {
    const { walls, things, spots } = scene(u),
      before = [...walls, ...things.flat()],
      had = roomAt(before, spots)
    if (had < CRACK) continue
    const was = widest(before, spots)
    if (was.wide < CRACK || was.wide >= had - 0.02 || !was.gate) continue
    c++
    const moves = attack(u, { things }, was.gate, turning),
      done = things.map((parts, i) => (moves.has(i) ? push(parts, moves.get(i)) : { parts, far: 0 })),
      after = [...walls, ...done.flatMap((d) => d.parts)],
      // The widest robot that has room at both spots, before as well as after, and gets from one to the other.
      gets = (grid) => Math.min(widest(after, spots, grid).wide, had, roomAt(after, spots)),
      wide = gets(GRID),
      [first, second] = done.map((d) => d.far).sort((a, b) => b - a),
      left = first + second - (wide - was.wide)
    if (wide <= was.wide + SLACK) continue
    found.opened++
    found.tightest = Math.max(found.tightest, (wide - was.wide) / (first + second))
    found.nearest = Math.min(found.nearest, left)
    if (left >= -SLACK) continue
    const again = first + second - (gets(FINER) - widest(before, spots, FINER).wide)
    if (again >= -SLACK) continue
    found.broken++
    found.against.push({ left: again, spots, before, moves: [...moves] })
  }
  return found
}
