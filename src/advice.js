// What to move, which way and how far, so that the robot gets to the floor behind a gap that is too narrow. Tries whole centimetres,
// the shortest moves first, and knows how many centimetres cannot be enough whatever is moved: see docs/smallest-shift.md.
import {
  Cuts,
  HAIR,
  MARGIN,
  WIDEST,
  bodies,
  exits,
  gates,
  off,
  parts,
  room,
  shape,
  shortest,
  ways
} from './clearance.js'
import { FIXED, keepOut, moved, outlineOf, rules, shifts } from './moves.js'
import { compile } from './plan/compile.js'
import { floor, passes, place as placeOf } from './profile.js'

const SLANT = 3, // centimetres: a move along the walls is worth that much more way than one across the room
  COARSE = 0.05, // metres. Enough to see what hangs together: widths are exact on any grid
  WORTH = 0.25, // square metres: less floor than that is neither worth a move nor a loss
  TRIES = 30, // moves looked at in full before we give up
  // Metres the pages leave to spare: nobody moves a thing to the millimetre, and on the squares of 2 cm that the robot of the pages drives
  // on a gap may be a little narrower than it is. Where there is no room for that, less is better than no advice.
  SPARE = [0.02, 0.01, 0]

/**
 * Gets a flat ready for questions about one robot.
 * @param made   what compile() returned
 * @param robot  { radius, brush, height }
 * @returns advise(place, spare), where place is one of fit()'s `blocked` and `spare` how much wider than necessary the way should
 *   become, in metres. The answer is one of
 *   { kind: 'move', piece, dx, dy, cm, gap, gained, lost, atLeast, sure }
 *       piece       its index in the plan
 *       dx, dy, cm  the move: right and down on the page, in metres, and its length in centimetres
 *       gap         the width of the way in after the move, in metres
 *       gained      square metres the robot reaches after the move and not before; `lost` the other way round
 *       atLeast     centimetres. When `sure`, moving or turning things does not open this gap as long as they go less far than that
 *                   altogether, each measured where it moves most
 *   { kind: 'own', piece, atLeast, sure }  the gap is between the legs of one thing, and moving that does not make it wider
 *   { kind: 'dock', atLeast, sure }        nothing to be done but to put the dock somewhere else
 *   { kind: 'walls', atLeast, sure }       walls and built-in things are in the way
 *   { kind: 'none', atLeast, sure }        no single move that was tried opens it and is allowed
 */
export function advisor({ flat, world, dock }, robot) {
  const need = 2 * (robot.radius + MARGIN),
    options = { inset: robot.radius - robot.brush, least: 2 * robot.radius - 0.001 },
    things = flat.furniture.map((f, i) => ({ f, i, parts: parts(f, robot.height, i) })),
    list = bodies(flat, robot.height, dock),
    without = (i) => list.filter((b) => b.who !== i),
    keep = keepOut(flat, dock),
    coarse = coarser(world),
    look = (grid, l, clear) => ways(grid, l, exits(grid, l, dock), WIDEST, clear),
    here = look(coarse, list),
    byDock = ({ box }) =>
      // near enough to be in the way while the robot backs out
      Math.max(box[0] - dock.at[0], dock.at[0] - box[2], box[1] - dock.at[1], dock.at[1] - box[3]) < 0.67 + need / 2

  /** The floor this robot reaches: 1 or 0 for every square. */
  function reached(grid, l, clear) {
    const size = floor(look(grid, l, clear), options),
      out = new Uint8Array(size.length)
    for (let c = 0; c < out.length; c++) if (grid.roomOf[c] >= 0 && passes(size[c], 2 * robot.radius)) out[c] = 1
    return out
  }
  const usual = new Map(), // the same for the flat as it is, by grid
    today = (grid) => usual.get(grid) || usual.set(grid, reached(grid, list)).get(grid)

  /** The room there is when thing `i` stands elsewhere: only what is around that one is measured again. */
  const bare = new Map()
  function clearing(grid, i, own) {
    if (!bare.has(grid)) bare.set(grid, new Map())
    const known = bare.get(grid)
    if (!known.has(i)) known.set(i, room(grid, without(i)))
    return room(grid, own, WIDEST / 2, known.get(i).slice())
  }

  // The square to drive to: the roomiest one near the deepest spot that fit() found.
  function goalOf({ deep: [x, y], gap, way }) {
    const { x0, y0, nx, ny, cell } = coarse
    let best = null
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i,
          at = [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell]
        if (Math.abs(at[0] - x) > 0.15 || Math.abs(at[1] - y) > 0.15 || !passes(2 * here.clear[c], need)) continue
        const wide = here.way[here.of[c]]
        if (wide < gap - 2e-4 || wide > way + 2e-4) continue
        if (!best || here.clear[c] > here.clear[best.cell]) best = { cell: c, at }
      }
    return best
  }

  /** A quick look: does the way from the dock to the goal open when a thing is moved, or taken away? */
  function trial({ i, parts: own }, goal) {
    const rest = without(i),
      base = new Cuts(coarse),
      cuts = new Cuts(coarse),
      { nx, ny } = coarse,
      n = nx * ny,
      seen = new Int32Array(n),
      ends = new Int32Array(n),
      queue = new Int32Array(n),
      wide = need - HAIR,
      { right, down } = cuts,
      leave = (l) => exits(coarse, l, dock).flatMap((e) => (passes(e.width, need) ? [e.at] : [])),
      out = leave(rest)
    let round = 0
    for (const b of rest) base.sides(b)
    for (const g of gates(rest, need)) base.gate(g, 0)
    return (dx, dy, gone = false) => {
      const parts = gone ? [] : push(own, dx, dy)
      if (parts.some((b) => off(b, ...goal.at) < need / 2)) return false
      right.set(base.right)
      down.set(base.down)
      for (const b of parts) {
        cuts.sides(b)
        for (const q of rest) {
          const g = shortest(b, q, need)
          if (g) cuts.gate({ ...g, a: b, b: q }, 0)
        }
      }
      for (const g of gates(parts, need)) cuts.gate(g, 0)
      round++
      for (const c of parts.some(byDock) ? leave([...rest, ...parts]) : out) ends[c] = round
      let count = 1
      queue[0] = goal.cell
      seen[goal.cell] = round
      const go = (c) => {
        if (seen[c] === round) return
        seen[c] = round
        queue[count++] = c
      }
      for (let k = 0; k < count; k++) {
        const c = queue[k],
          x = c % nx
        if (ends[c] === round) return true
        if (x < nx - 1 && right[c] >= wide) go(c + 1)
        if (x > 0 && right[c - 1] >= wide) go(c - 1)
        if (c + nx < n && down[c] >= wide) go(c + nx)
        if (c >= nx && down[c - nx] >= wide) go(c - nx)
      }
      return false
    }
  }

  // The proof wants the robot to have room at both ends of its way before anything moves. Behind the gap it has. In front of the dock
  // only a thing that can be moved spoils it: where that stands now the robot might leave the dock later.
  const sure = things.every(
    (t) =>
      FIXED.has(t.f.type) ||
      t.parts.every((b) => {
        const a = (dock.heading * Math.PI) / 180
        for (let d = 0.065 + robot.radius; d < 0.67; d += 0.01)
          if (off(b, dock.at[0] + Math.cos(a) * d, dock.at[1] + Math.sin(a) * d) < need / 2) return false
        return true
      })
  )

  return function advise(place, spare = 0) {
    const atLeast = 100 * (need - place.way),
      goal = goalOf(place)
    if (!goal) return { kind: 'none', atLeast, sure }
    const bound = { atLeast, sure },
      [p, q] = place.things
    if (p === q && p in flat.furniture && off(shape(p, outlineOf(flat.furniture[p])), ...goal.at) === 0)
      return { kind: 'own', piece: p, ...bound }
    const helpful = things
        .filter((t) => t.parts.length)
        .map((t) => ({ ...t, opens: trial(t, goal) }))
        .filter((t) => t.opens(0, 0, true)),
      loose = helpful.filter((t) => !FIXED.has(t.f.type))
    // Only once there is nothing to move: would it help if the dock were not there?
    const dockIsIt = () => {
      const w = look(coarse, without('dock'))
      return passes(w.way[w.of[goal.cell]], need)
    }
    if (!loose.length) {
      const walls = helpful.length || place.things.includes('wall')
      return { kind: dockIsIt() ? 'dock' : walls ? 'walls' : 'none', ...bound }
    }

    const moves = loose.flatMap((t) => {
      const allowed = rules(
        t.f,
        things.filter((q) => q !== t).map((q) => q.f),
        keep
      )
      return shifts(t.f, place).flatMap(([x, y]) => {
        const cm = Math.hypot(x, y)
        // To a hair, for 4 cm are enough where 4 cm are missing.
        return sure && cm < atLeast - 1e-3
          ? []
          : [{ t, dx: x / 100, dy: y / 100, cm, cost: cm + (x && y ? SLANT : 0), allowed }]
      })
    })
    moves.sort((a, b) => a.cost - b.cost || a.cm - b.cm)
    let tries = 0
    for (const { t, dx, dy, cm, allowed } of moves) {
      if (!allowed(dx, dy) || !t.opens(dx, dy)) continue
      const own = push(t.parts, dx, dy),
        next = [...without(t.i), ...own],
        win = (grid) => compare(grid, next, clearing(grid, t.i, own), body),
        body = shape(0, moved(outlineOf(t.f), dx, dy)),
        there = look(coarse, next, clearing(coarse, t.i, own)),
        r = there.of[goal.cell],
        gap = there.way[r],
        gate = there.gates[there.by[r]]
      // More room only where this thing makes the gap: another one on the way is as wide as it is.
      if (!passes(gap, need + spare) && gate && [gate.a.who, gate.b.who].includes(t.i)) continue
      const enough = Math.max(WORTH, place.area / 2),
        rough = win(coarse)
      if (++tries > TRIES) break
      if (rough.gained - rough.lost < 0.7 * enough || rough.elsewhere > 2 * WORTH) continue
      const { gained, lost, elsewhere } = win(world)
      if (gained - lost >= enough && elsewhere < WORTH)
        return { kind: 'move', piece: t.i, dx, dy, cm, gap: gate ? placeOf(gate).gap : gap, gained, lost, ...bound }
    }
    return { kind: dockIsIt() ? 'dock' : 'none', ...bound }
  }

  // Floor won and lost, in square metres. What the thing itself now stands on and the edge around it is not lost elsewhere.
  function compare(grid, next, clear, body) {
    const { nx, cell, x0, y0 } = grid,
      square = cell * cell,
      old = today(grid),
      now = reached(grid, next, clear)
    let gained = 0,
      lost = 0,
      elsewhere = 0
    for (let c = 0; c < old.length; c++) {
      if (old[c] === now[c]) continue
      if (now[c]) gained += square
      else {
        lost += square
        if (off(body, x0 + ((c % nx) + 0.5) * cell, y0 + (Math.floor(c / nx) + 0.5) * cell) > 0.05) elsewhere += square
      }
    }
    return { gained, lost, elsewhere }
  }
}

/**
 * The advice both pages show: with a little room to spare, if there is room for that.
 * @param plan  with its dock
 * @returns (place) => what advisor() returns
 */
export function consult(plan, robot) {
  const advise = advisor(compile(plan, robot), robot)
  return (place) => {
    let answer
    for (const spare of SPARE) {
      answer = advise(place, spare)
      if (answer.kind === 'move') break
    }
    return answer
  }
}

/** The grid of a flat with larger squares; each knows the room its middle is in. */
function coarser({ x0, y0, nx, ny, cell, roomOf }) {
  const g = { x0, y0, nx: Math.floor((nx * cell) / COARSE), ny: Math.floor((ny * cell) / COARSE), cell: COARSE },
    at = (i) => Math.floor(((i + 0.5) * COARSE) / cell)
  return {
    ...g,
    roomOf: Int8Array.from({ length: g.nx * g.ny }, (_, c) => roomOf[at(Math.floor(c / g.nx)) * nx + at(c % g.nx)])
  }
}

const push = (list, dx, dy) => list.map((b) => shape(b.who, moved(b.poly, dx, dy), b.r))
