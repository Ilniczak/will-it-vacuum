// From a ProcTHOR house to a plan for the editor, the 3D view and the simulators. Their walls are lines without thickness and ours are
// 12 cm thick, so every room loses 6 cm on each side, and what stands against a wall has to move out of it: 4 cm for most things. For
// numbers about robots drive in the flat itself, see worldOf() in flat.js; it has the measures of the source.
import { solids } from '../../src/plan/compile.js'
import { outline } from '../../src/plan/furniture.js'
import { check, expand } from '../../src/plan/plan.js'

const MOST = 0.12, // metres a piece may move; what would have to go further stays where it is
  LEAST = 0.05 // no piece in a plan is thinner
const mm = (v) => Math.round(v * 1000) / 1000 + 0

/** Stretches of the border between two rooms, or between a room and the world, that no wall stands on: [{ from, to }]. */
function openBorders({ rooms, walls }) {
  const out = [],
    edges = rooms.flatMap(({ poly }, room) =>
      poly.map((p, i) => {
        const q = poly[(i + 1) % poly.length],
          axis = p[1] === q[1] ? 0 : 1 // it runs along x or along y
        return { room, axis, line: p[1 - axis], a: Math.min(p[axis], q[axis]), b: Math.max(p[axis], q[axis]) }
      })
    )
  edges.forEach((e, i) => {
    for (const f of edges.slice(i + 1)) {
      if (f.room === e.room || f.axis !== e.axis || f.line !== e.line) continue
      let free = [[Math.max(e.a, f.a), Math.min(e.b, f.b)]]
      for (const { from, to } of walls) {
        if (from[1 - e.axis] !== e.line || to[1 - e.axis] !== e.line) continue
        const a = Math.min(from[e.axis], to[e.axis]),
          b = Math.max(from[e.axis], to[e.axis])
        free = free.flatMap(([p, q]) => [
          [p, Math.min(q, a)],
          [Math.max(p, b), q]
        ])
      }
      for (const [p, q] of free) if (q - p > 0.05) out.push({ axis: e.axis, line: e.line, a: p, b: q })
    }
  })
  return out
}

/** The shortest way out of a convex shape for another one, or null when they do not overlap. */
function wayOut(p, q) {
  let best = null
  for (const shape of [p, q])
    for (let i = 0; i < shape.length; i++) {
      const [ax, ay] = shape[i],
        [bx, by] = shape[(i + 1) % shape.length],
        l = Math.hypot(bx - ax, by - ay),
        n = [(by - ay) / l, (ax - bx) / l],
        [ps, qs] = [p, q].map((s) => s.map(([x, y]) => x * n[0] + y * n[1]))
      for (const [deep, sign] of [
        [Math.max(...ps) - Math.min(...qs), -1],
        [Math.max(...qs) - Math.min(...ps), 1]
      ]) {
        if (deep <= 1e-6) return null
        if (!best || deep < best.deep) best = { deep, way: n.map((v) => v * deep * sign) }
      }
    }
  return best
}

/**
 * @param home   a house from procthor.js
 * @param about  whose it is, written into the plan
 * @returns { plan, moved, stuck, lost }
 *   moved  the furthest any piece had to move out of a wall, in metres; `stuck` lists the pieces that did not fit and still touch one
 *   lost   openings that found no wall, which should be none
 */
export function planOf({ id, flat }, about) {
  const openings = flat.walls.flatMap(({ from, to, openings }) => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1])
    return openings.map(({ kind, at, w, sill, head }) => ({
      kind,
      at: [0, 1].map((k) => mm(from[k] + ((to[k] - from[k]) * (at + w / 2)) / l)),
      w,
      ...(kind === 'window' && { sill }),
      head
    }))
  })
  for (const { axis, line, a, b } of openBorders(flat)) {
    // Where the wall goes on with a door right beside it, a hand's width of wall has to stay between the two.
    const at = axis ? [line, mm((a + b) / 2)] : [mm((a + b) / 2), line],
      tight = openings.some(
        (o) => Math.abs(o.at[1 - axis] - line) < 0.01 && Math.abs(o.at[axis] - at[axis]) < (o.w + b - a) / 2 + 0.03
      )
    openings.push({ kind: 'passage', at, w: mm(Math.min(12, b - a - (tight ? 0.1 : 0))), head: flat.height })
  }
  const rough = {
      flatbot: 1,
      name: flat.name,
      source: { house: id, ...about },
      height: flat.height,
      rooms: flat.rooms.map(({ name, floor, rects }) => ({ name, floor, rects })),
      openings,
      furniture: flat.furniture.map(({ type, at, rot, size, under }) => ({
        type,
        at,
        rot,
        size: size.map((v) => Math.max(LEAST, v)),
        under
      }))
    },
    { walls, furniture, problems } = expand(check(rough)),
    bodies = solids({ walls, furniture: [], dock: null }, 0.1).polys,
    stuck = []
  let moved = 0
  furniture.forEach((f, i) => {
    let [x, y] = f.at
    for (let round = 0; round < 6; round++) {
      const body = outline({ ...f, at: [x, y] }),
        near = bodies.map((b) => wayOut(body, b)).filter(Boolean)
      if (!near.length) break
      const { way } = near.reduce((p, q) => (q.deep > p.deep ? q : p))
      x += way[0] * 1.001
      y += way[1] * 1.001
    }
    const far = Math.hypot(x - f.at[0], y - f.at[1]),
      free = !bodies.some((b) => wayOut(outline({ ...f, at: [x, y] }), b)?.deep > 0.001)
    if (free && far <= MOST) {
      rough.furniture[i].at = [mm(x), mm(y)]
      moved = Math.max(moved, far)
    } else stuck.push(flat.furniture[i].what)
  })
  return { plan: check(rough), moved, stuck, lost: problems.length }
}
