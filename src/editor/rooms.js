// What a person does to rooms: draw, move, stretch, join, cut. Every function takes a plan and returns a new one, so undo is free and
// tests need no browser. Doors and furniture follow the walls they belong to (see things.js).
import { INNER, LIMITS, roomAt } from '../plan/plan.js'
import {
  clamp,
  collide,
  common,
  covers,
  EPS,
  lineNear,
  lines,
  mm,
  near,
  outlineOf,
  shared,
  snapped,
  THIN,
  tidy,
  without
} from './shape.js'
import { LISTS, carry, joins, put, settle, shove } from './things.js'

const LEAST = 0.42 // the shortest side of a room: 30 cm inside

const others = (plan, i) => plan.rooms.flatMap((r, k) => (k === i ? [] : r.rects))
const setRooms = (plan, change) => ({ ...plan, rooms: plan.rooms.map((r, i) => change(r, i)) })

// ---------- a new room ----------

/**
 * The room somebody is dragging out from `start` to `end`. Starting on the empty mat it stops at its neighbours' walls; starting
 * inside a room it cuts a new room out of that one. Returns { rect, host, ok }: `host` is the room being cut, or -1.
 */
export function sketch(plan, start, end, reach = 0.1) {
  const all = plan.rooms.flatMap((r) => r.rects),
    a = start.map((v, k) => lineNear(all, k, v, reach) ?? snapped(v)),
    way = end.map((v, k) => (v < a[k] ? -1 : 1)),
    far = end.map((v, k) => {
      const line = lineNear(all, k, v, reach)
      if (line !== null && !near(line, a[k])) return line
      return mm(a[k] + way[k] * (INNER + Math.max(0, snapped(Math.abs(v - a[k]) - INNER)))) // round numbers inside
    }),
    host = plan.rooms.findIndex((r) => covers(r.rects, a[0] + way[0] * 0.02, a[1] + way[1] * 0.02)),
    rect = (x, y) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[0], x), Math.max(a[1], y)],
    size = (q) => (q[2] - q[0]) * (q[3] - q[1]),
    free = (q) =>
      host < 0
        ? !all.some((o) => collide(o, q))
        : near(
            plan.rooms[host].rects.reduce((s, o) => s + common(o, q), 0),
            size(q)
          )
  const stops = [0, 1].map((k) => [
    far[k],
    ...lines(all, k).filter((v) => (v - a[k]) * way[k] > EPS && (far[k] - v) * way[k] > EPS)
  ])
  let best = null
  for (const x of stops[0])
    for (const y of stops[1]) {
      const q = rect(x, y)
      if (free(q) && (!best || size(q) > size(best))) best = q
    }
  const q = best || rect(a[0], a[1]),
    big = q[2] - q[0] > LEAST - EPS && q[3] - q[1] > LEAST - EPS,
    rest = host < 0 ? [q] : without(plan.rooms[host].rects, q)
  return { rect: q, host, ok: big && rest.length > 0 && !!tidy(rest) }
}

/** Puts a sketched room into the plan, as the last one. */
export function addRoom(plan, { rect, host }, { name, floor = 'oak' }) {
  const next = setRooms(plan, (r, i) => (i === host ? { ...r, rects: tidy(without(r.rects, rect)) } : r))
  next.rooms.push({ name, floor, rects: [rect.map(mm)] })
  return settle(next)
}

// ---------- moving a whole room ----------

/** Slides a room by [dx, dy] with everything in it. It clicks onto other rooms' lines and never lands on top of one. */
export function moveRoom(plan, i, by, reach = 0.1) {
  const rects = plan.rooms[i].rects,
    rest = others(plan, i),
    want = by.map((d, k) => {
      let best = null
      for (const q of rects)
        for (const v of [q[k], q[k + 2]]) {
          const line = lineNear(rest, k, v + d, reach)
          if (line !== null && (best === null || Math.abs(line - v - d) < Math.abs(best - d))) best = line - v
        }
      return mm(best ?? snapped(d))
    }),
    at = (x, y) => rects.map((q) => [q[0] + x, q[1] + y, q[2] + x, q[3] + y]),
    free = (x, y) => !at(x, y).some((q) => rest.some((o) => collide(q, o)))
  let go = want
  if (!free(...want)) {
    const stops = [0, 1].map((k) => [
      ...new Set([want[k], 0, ...rects.flatMap((q) => rest.flatMap((o) => [o[k] - q[k + 2], o[k + 2] - q[k]]))].map(mm))
    ])
    let least = Infinity
    go = [0, 0]
    for (const x of stops[0])
      for (const y of stops[1]) {
        const far = Math.hypot(x - want[0], y - want[1])
        if (far < least && free(x, y)) {
          least = far
          go = [x, y]
        }
      }
  }
  if (!go[0] && !go[1]) return plan
  const next = setRooms(plan, (r, k) => (k === i ? { ...r, rects: at(...go).map((q) => q.map(mm)) } : r))
  return settle(carry(plan, next, i, go))
}

// ---------- moving a wall ----------

// Everything that hangs on one line: the edges that touch the dragged piece, whichever room they belong to, and the edges that touch those.
function linked(plan, room, { axis, at, from, to }) {
  const pool = plan.rooms.flatMap((r, i) =>
    r.rects.flatMap((q, k) =>
      [0, 2]
        .filter((s) => near(q[axis + s], at))
        .map((s) => ({ room: i, k, s, from: q[1 - axis], to: q[3 - axis], rect: q }))
    )
  )
  const group = pool.filter((e) => e.room === room && shared(e.from, e.to, from, to) > EPS)
  for (let n = 0; n < group.length; n++)
    for (const e of pool) {
      if (group.includes(e)) continue
      const g = group[n],
        touch = shared(e.from, e.to, g.from, g.to)
      if (touch > EPS || (touch > -EPS && e.room === g.room && e.s === g.s)) group.push(e)
    }
  return group
}

/**
 * Moves one wall of a room to a new line; rooms on the other side of it follow, and so do its doors and the furniture that stands
 * against it. It stops where a room would become too thin or meet another one. `edge` is a piece from outlineOf().
 */
export function moveEdge(plan, room, edge, to) {
  const { axis, at } = edge,
    group = linked(plan, room, edge)
  let lo = -Infinity,
    hi = Infinity
  for (const e of group) {
    if (e.s) lo = Math.max(lo, e.rect[axis] + LEAST)
    else hi = Math.min(hi, e.rect[axis + 2] - LEAST)
    plan.rooms.forEach((r, i) =>
      r.rects.forEach((q, k) => {
        if (shared(q[1 - axis], q[3 - axis], e.from, e.to) <= EPS) return
        if (group.some((g) => g.room === i && g.k === k)) return
        if (e.s && q[axis] > at - EPS) hi = Math.min(hi, q[axis])
        if (!e.s && q[axis + 2] < at + EPS) lo = Math.max(lo, q[axis + 2])
      })
    )
  }
  const line = mm(clamp(to, Math.min(lo, at), Math.max(hi, at)))
  if (near(line, at)) return plan
  const next = setRooms(plan, (r, i) => ({
    ...r,
    rects: r.rects.map((q, k) => {
      const mine = group.filter((g) => g.room === i && g.k === k)
      if (!mine.length) return q
      const p = [...q]
      for (const g of mine) p[axis + g.s] = line
      return p
    })
  }))
  return settle(shove(plan, next, group, axis, at, line))
}

/** Where a dragged wall wants to stop: on another room's line, or where the room measures a round number inside. */
export function snapEdge(plan, room, { axis, at, side }, v, reach = 0.1) {
  const rects = plan.rooms.flatMap((r) => r.rects).filter((q) => !near(q[axis], at) && !near(q[axis + 2], at)),
    line = lineNear(rects, axis, v, reach)
  if (line !== null) return line
  const own = lines(plan.rooms[room].rects, axis),
    from = side > 0 ? own.filter((l) => l < at - EPS).at(-1) : own.find((l) => l > at + EPS)
  return from === undefined ? snapped(v) : mm(from + side * (INNER + snapped(Math.abs(v - from) - INNER)))
}

/** Gives a room with four walls an inside width (axis 0) or depth (axis 1) typed in by hand. */
export function sizeRoom(plan, i, axis, inside) {
  const q = plan.rooms[i].rects[0],
    edge = { axis, at: q[axis + 2], from: q[1 - axis], to: q[3 - axis] }
  return moveEdge(plan, i, edge, q[axis] + inside + INNER)
}

// ---------- joining, naming, deleting ----------

/** Rooms that share a stretch of wall with this one, wide enough to walk through. */
export const neighbours = (plan, i) =>
  plan.rooms.flatMap((r, k) =>
    k !== i &&
    r.rects.some((q) =>
      plan.rooms[i].rects.some((p) =>
        [0, 1].some(
          (a) =>
            (near(q[a], p[a + 2]) || near(q[a + 2], p[a])) &&
            shared(q[1 - a], q[3 - a], p[1 - a], p[3 - a]) > THIN - EPS
        )
      )
    )
      ? [k]
      : []
  )

/** Two rooms become one, without the wall between them. The first gives the name and the floor. */
export function joinRooms(plan, i, k) {
  const all = [...plan.rooms[i].rects, ...plan.rooms[k].rects],
    next = setRooms(plan, (r, n) => (n === i ? { ...r, rects: tidy(all) || all } : r))
  next.rooms.splice(k, 1)
  const gone = joins(plan)
    .filter((o) => o.rooms.includes(i) && o.rooms.includes(k))
    .map((o) => o.index)
  return settle({ ...next, openings: plan.openings.filter((_, n) => !gone.includes(n)) })
}

export function removeRoom(plan, i) {
  const inside = ([x, y]) => roomAt(plan.rooms, x, y) === i,
    { dock, ...rest } = plan,
    next = { ...rest, rooms: plan.rooms.filter((_, k) => k !== i) }
  if (dock && !inside(dock.at)) next.dock = dock
  next.furniture = plan.furniture.filter((f) => !inside(f.at))
  if (plan.walls) next.walls = plan.walls.filter((w) => !inside([(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2]))
  // Its doors go with it. A window it shared with another room stays: that one has an outside wall there now.
  const gone = joins(plan)
    .filter((o) => o.rooms.includes(i) && !(o.kind === 'window' && o.rooms.some((r) => r >= 0 && r !== i)))
    .map((o) => o.index)
  next.openings = plan.openings.filter((_, n) => !gone.includes(n))
  return settle(next)
}

export const changeRoom = (plan, i, change) => put(plan, 'room', i, { ...plan.rooms[i], ...change })

/**
 * A plan from a file may have rooms on top of each other, and here they never are. The first room keeps the floor, as it does when
 * wallsOf() builds the walls, so the flat stays the same.
 */
export function apart(plan) {
  const taken = []
  if (!plan.rooms.some((r) => r.rects.some((q) => taken.some((o) => collide(o, q)) || !taken.push(q)))) return plan
  const rooms = []
  for (const r of plan.rooms) {
    const left = rooms.flatMap((o) => o.rects).reduce(without, r.rects),
      rects = tidy(left) || left.filter(([a, b, c, d]) => c - a > THIN - EPS && d - b > THIN - EPS)
    if (rects.length) rooms.push({ ...r, rects: rects.map((q) => q.map(mm)) })
  }
  return { ...plan, rooms }
}

/** What keeps a plan from being saved: 'tooFar' or 'tooMany', as check() in plan.js sees it, or null when it is fine. */
export function limit({ walls = [], ...plan }) {
  const { rooms, openings, furniture } = plan,
    rects = rooms.flatMap((r) => r.rects),
    all = [...rects, ...[...openings, ...furniture].map((o) => o.at), ...walls.flatMap((w) => [w.from, w.to])].flat(),
    long = [0, 1].map((k) => Math.max(...rects.map((q) => q[k + 2])) - Math.min(...rects.map((q) => q[k])))
  if (all.some((v) => v < -LIMITS.size || v > 2 * LIMITS.size) || Math.max(...long) > LIMITS.size) return 'tooFar'
  const full =
    Object.values(LISTS).some((list) => ({ walls, ...plan })[list].length > LIMITS[list]) ||
    rooms.some((r) => r.rects.length > LIMITS.rects) ||
    rects.length > LIMITS.allRects
  return full ? 'tooMany' : null
}

/** The end of an inner wall joins a room wall that it nearly touches, so that no slit is left. `from` is its other end. */
export function meet(plan, point, from) {
  const p = [...point]
  for (const e of plan.rooms.flatMap((r) => outlineOf(r.rects))) {
    const along = 1 - e.axis,
      beside = from && point[e.axis] === from[e.axis] // it runs next to this wall, not into it
    if (!beside && Math.abs(point[e.axis] - e.at) < 0.2 && point[along] > e.from && point[along] < e.to)
      p[e.axis] = e.at
  }
  return p
}
