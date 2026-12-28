// Which way can a piece of furniture be pushed in a real home? Not into a wall or another thing, not in the way of a door or the dock,
// not away from the wall it belongs to, and nobody moves a bathtub.
import { off, shape } from './clearance.js'
import { FURNITURE, outline, place } from './plan/furniture.js'
import { roomAt } from './plan/plan.js'
import { wallPieces } from './plan/walls.js'

const LONGEST = 60, // centimetres. Whoever moves a thing further than that is furnishing anew
  WAYS = 32, // directions
  CREEP = 0.005, // metres a thing may stand in another before anybody sees it
  AT_WALL = 0.08, // metres: with less behind its back a thing stands at the wall
  STEP_IN = 0.45, // metres to keep free on both sides of a door
  EDGE = 0.06 // how thick the back of a chair is

/** Built in, or with water and drains behind it. */
export const FIXED = new Set(['counter', 'island', 'bathtub', 'shower', 'toilet', 'washbasin'])
// If these stand at a wall, they only move along it.
const WALLED = new Set([
  'tv',
  'bookshelf',
  'fridge',
  'washer',
  'bed',
  'singleBed',
  'nightstand',
  'dresser',
  'wardrobe',
  'shoeCabinet'
])
// Somebody has to stand in front of these to open or to use them.
const OPENS = new Set([
  'wardrobe',
  'dresser',
  'shoeCabinet',
  'fridge',
  'washer',
  'counter',
  'toilet',
  'washbasin',
  'desk'
])

/** A piece from above, the way it stands. */
export function outlineOf(f) {
  if (f.low !== 'round') return outline(f)
  const r = (f.radius * Math.min(...f.size)) / Math.min(...FURNITURE[f.type].size)
  return Array.from({ length: 12 }, (_, k) => [
    f.at[0] + r * Math.cos((k * Math.PI) / 6),
    f.at[1] + r * Math.sin((k * Math.PI) / 6)
  ])
}

export const moved = (poly, dx, dy) => poly.map(([x, y]) => [x + dx, y + dy])

/** The plan after a move. */
export function shifted(plan, { piece, dx, dy }) {
  const mm = (v) => Math.round(v * 1000) / 1000
  return {
    ...plan,
    furniture: plan.furniture.map((f, i) => (i === piece ? { ...f, at: [mm(f.at[0] + dx), mm(f.at[1] + dy)] } : f))
  }
}

/** How deep one convex shape stands in another, in metres; below zero they are apart. */
export function depth(a, b) {
  let least = Infinity
  for (const p of [a, b])
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i],
        [bx, by] = p[(i + 1) % p.length],
        l = Math.hypot(bx - ax, by - ay) || 1,
        nx = (by - ay) / l,
        ny = (ax - bx) / l
      let a0 = Infinity,
        a1 = -Infinity,
        b0 = Infinity,
        b1 = -Infinity
      for (const [x, y] of a) {
        const d = x * nx + y * ny
        a0 = Math.min(a0, d)
        a1 = Math.max(a1, d)
      }
      for (const [x, y] of b) {
        const d = x * nx + y * ny
        b0 = Math.min(b0, d)
        b1 = Math.max(b1, d)
      }
      least = Math.min(least, a1 - b0, b1 - a0)
      if (least < -1) return least
    }
  return least
}

const box = (x, y, len, t, angle) => outline({ at: [x, y], size: [len, t], rot: (angle * 180) / Math.PI })

/** The floor a door sweeps when it opens: a quarter of a circle round its hinge. The front door opens into the flat. */
function swing({ x, y, len, t, angle, kind, hinge, side }, rooms) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    end = hinge === 'end' ? 1 : -1,
    out = t / 2 + 0.1,
    to = kind !== 'entry' ? side : roomAt(rooms, x - s * out, y + c * out) >= 0 ? 1 : -1,
    at = (u, v) => [x + u * c - v * s, y + u * s + v * c],
    h = (end * len) / 2
  return [
    at(h, 0),
    ...Array.from({ length: 9 }, (_, k) => {
      const a = (k * Math.PI) / 16
      return at(h - end * len * Math.cos(a), to * len * Math.sin(a))
    })
  ]
}

/** What nothing may be pushed into: walls, glass, the dock, the floor in front of doors and of the dock, and where doors swing. */
export function keepOut(flat, dock) {
  const { walls, glass, doors: leaves } = wallPieces(flat),
    solid = [...walls.filter((w) => w.y0 < 1.9), ...glass].map((w) => box(w.x, w.y, w.len, w.t, w.angle)),
    doors = flat.walls.flatMap(({ from: [ax, ay], to: [bx, by], t, openings }) => {
      const angle = Math.atan2(by - ay, bx - ax)
      return (openings || [])
        .filter((o) => o.kind !== 'window')
        .map((o) => {
          const s = o.at + o.w / 2
          return box(ax + Math.cos(angle) * s, ay + Math.sin(angle) * s, o.w - 0.02, t + 2 * STEP_IN, angle)
        })
    }),
    a = (dock.heading * Math.PI) / 180,
    front = [0.35 * Math.cos(a), 0.35 * Math.sin(a)]
  return {
    walls: solid.map((p) => shape('wall', p)),
    areas: [
      ...solid,
      ...doors,
      ...leaves.map((d) => swing(d, flat.rooms)),
      box(dock.at[0] + front[0], dock.at[1] + front[1], 0.8, 0.45, a)
    ]
  }
}

/**
 * @param f       a piece of furniture as it stands
 * @param others  all other pieces
 * @param keep    what keepOut() returned
 * @returns (dx, dy) => can it be pushed there?
 */
export function rules(f, others, { walls, areas }) {
  const body = outlineOf(f),
    [w, d] = f.size,
    back = place(f, [0, -d / 2]),
    out = place({ at: [0, 0], rot: f.rot }, [0, 1]), // away from the wall behind it
    behind = (x, y) => Math.min(...walls.map((b) => off(b, x, y))),
    bound = WALLED.has(f.type) && behind(...back) < AT_WALL,
    // A chair goes under a table, all but its back.
    slides = (q) => f.low === 'legs' && f.top && q.low === 'legs' && f.top < q.under && f.size[0] < 0.6,
    spine = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, EDGE - d / 2],
      [-w / 2, EDGE - d / 2]
    ].map((p) => place(f, p)),
    // Chairs belong in front of a desk or a counter.
    before = (q) =>
      OPENS.has(q.type)
        ? [outline({ at: place(q, [0, (q.size[1] + STEP_IN) / 2]), size: [q.size[0], STEP_IN], rot: q.rot })]
        : [],
    pairs = [
      ...areas.map((area) => [body, area]),
      ...others
        .filter((q) => q.low !== 'flat')
        .flatMap((q) => [
          [slides(q) ? spine : body, outlineOf(q)],
          ...before(q).map((area) => [body, area]),
          ...before(f).map((area) => [area, outlineOf(q)])
        ])
    ]
      .map(([own, other]) => ({ own, other, now: depth(own, other) }))
      // What is further away than the longest move does not matter.
      .filter(({ now }) => now > -LONGEST / 100 - 0.01)
  return (dx, dy) => {
    if (bound && (Math.abs(dx * out[0] + dy * out[1]) > CREEP || behind(back[0] + dx, back[1] + dy) > AT_WALL))
      return false
    return pairs.every(({ own, other, now }) => depth(moved(own, dx, dy), other) <= Math.max(now, 0) + CREEP)
  }
}

/** Moves worth a try for a piece, in whole centimetres: many directions, its own sides, and straight across the gap. */
export function shifts(f, { at }) {
  const seen = new Set(),
    out = [],
    turns = [
      ...Array.from({ length: WAYS }, (_, k) => (k * 2 * Math.PI) / WAYS),
      ...[0, 90, 180, 270].map((k) => ((k + (f.rot || 0)) * Math.PI) / 180),
      ...[0, Math.PI].map((k) => k + Math.atan2(at[1] - f.at[1], at[0] - f.at[0]))
    ]
  for (const a of turns)
    for (let n = 1; n <= LONGEST; n++) {
      const x = Math.round(n * Math.cos(a)) || 0,
        y = Math.round(n * Math.sin(a)) || 0,
        key = x * 1000 + y
      if ((!x && !y) || seen.has(key)) continue
      seen.add(key)
      out.push([x, y])
    }
  return out
}
