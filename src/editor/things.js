// What stands in rooms and what sits in walls: doors, windows, furniture, the dock. Pure functions on plans, like rooms.js.
import { DOCK, HALF, INNER, OPENINGS, expand, hostOf, roomAt, wallsOf } from '../plan/plan.js'
import { FURNITURE, outline, piece } from '../plan/furniture.js'
import { STEP, clamp, insideLength, mm, near, outlineOf, shared, snapped } from './shape.js'

/** Where a plan keeps each kind of thing. The dock is not in a list: there is one, or none. */
export const LISTS = { room: 'rooms', opening: 'openings', furniture: 'furniture', wall: 'walls' }
/** The plan with one thing replaced by another. */
export const put = (plan, kind, i, item) => ({
  ...plan,
  [LISTS[kind]]: plan[LISTS[kind]].map((o, k) => (k === i ? item : o))
})

const rad = (deg) => (deg * Math.PI) / 180
const wallsIn = (plan) => [
  ...wallsOf(plan.rooms),
  ...(plan.walls || []).map((w) => ({ t: INNER, ...w, openings: [], own: true }))
]
const axes = (wall) => {
  const dx = wall.to[0] - wall.from[0],
    dy = wall.to[1] - wall.from[1],
    len = Math.hypot(dx, dy)
  return { len, ux: dx / len, uy: dy / len }
}

// ---------- openings ----------

/** Every opening that has a wall: [{ index, kind, at, w, t, ux, uy, rooms: [a, b] }], with the rooms on its two sides (-1 is outside). */
export const joins = (plan, { walls, rooms } = expand(plan)) =>
  walls.flatMap((wall) => {
    const { ux, uy } = axes(wall)
    return wall.openings.map((o) => {
      const s = o.at + o.w / 2,
        at = [wall.from[0] + ux * s, wall.from[1] + uy * s]
      return {
        ...o,
        at,
        t: wall.t,
        ux,
        uy,
        rooms: sides(rooms, { ux, uy }, wall.t, at)
      }
    })
  })

// The free stretches of a wall: between the walls that meet it and the openings it already has.
function stretches(walls, wall, { corner = 0.05, gap = 0.1 } = {}) {
  const { len, ux, uy } = axes(wall),
    taken = wall.openings.map((o) => [o.at - gap, o.at + o.w + gap])
  for (const v of walls) {
    const a = axes(v),
      cross = ux * a.uy - uy * a.ux
    if (v === wall || Math.abs(cross) < 0.3) continue
    const x = v.from[0] - wall.from[0],
      y = v.from[1] - wall.from[1],
      s = (x * a.uy - y * a.ux) / cross,
      r = (x * uy - y * ux) / cross,
      half = v.t / 2 / Math.abs(cross) + corner
    if (s > -half && s < len + half && r > -wall.t / 2 - 0.01 && r < a.len + wall.t / 2 + 0.01)
      taken.push([s - half, s + half])
  }
  const free = []
  let from = corner
  for (const [a, b] of taken.sort((p, q) => p[0] - q[0])) {
    if (a > from) free.push([from, a])
    from = Math.max(from, b)
  }
  if (len - corner > from) free.push([from, len - corner])
  return free
}

// The rooms on the two sides of a wall at a point; -1 is outside.
const sides = (rooms, { ux, uy }, t, at) =>
  [1, -1].map((k) => roomAt(rooms, at[0] - uy * (t / 2 + 0.05) * k, at[1] + ux * (t / 2 + 0.05) * k))

// The kind an opening can be in this wall: a door to the outside is the front door, and a front door between two rooms is just a door.
function kindIn(kind, plan, wall, at) {
  if (Math.min(...sides(plan.rooms, axes(wall), wall.t, at)) < 0)
    return kind === 'door' ? 'entry' : kind === 'passage' ? null : kind
  return kind === 'entry' ? 'door' : kind
}

const NARROW = 0.5

/** The best place for an opening near a point: in the nearest wall, clear of corners and other openings, narrower if it must be. */
function seat(plan, walls, { kind, at: [x, y], w }, reach, snap = 0) {
  let best = null
  for (const wall of walls) {
    const { len, ux, uy } = axes(wall),
      dx = x - wall.from[0],
      dy = y - wall.from[1],
      along = dx * ux + dy * uy,
      off = Math.abs(dx * uy - dy * ux)
    if (off > reach + wall.t / 2) continue
    for (const [a, b] of stretches(walls, wall)) {
      const width = Math.min(w, b - a)
      if (width < Math.min(w, NARROW) - 0.001) continue
      const middle = (a + b) / 2,
        want = Math.abs(along - middle) < snap ? middle : snap ? a + snapped(along - width / 2 - a) + width / 2 : along,
        s = clamp(want, a + width / 2, b - width / 2),
        aside = Math.abs(s - along)
      if (aside > Math.max(reach, w)) continue // near a corner it may step aside by its own width
      const cost = Math.hypot(off, aside) + (w - width) * 0.3
      if (best && cost >= best.cost) continue
      const at = [mm(wall.from[0] + ux * s), mm(wall.from[1] + uy * s)],
        fits = kindIn(kind, plan, wall, at)
      if (fits)
        best = { cost, wall, kind: fits, at, w: mm(width), side: dx * -uy + dy * ux < 0 ? -1 : 1, start: s - width / 2 }
    }
  }
  return best
}

/**
 * Where an opening would land if it were dropped at a point. `index` is the one being moved, or -1 for a new one.
 * Returns what openingMark() draws, with the plan's own words for it in `opening`; null when no wall is near.
 */
export function aim(plan, opening, at, { index = -1, reach = 0.35, snap = 0.06 } = {}) {
  const walls = expand({ ...plan, furniture: [], openings: plan.openings.filter((_, i) => i !== index) }).walls,
    w = opening.w || OPENINGS[opening.kind].w,
    s = seat(plan, walls, { ...opening, at, w }, reach, snap)
  if (!s) return null
  const { ux, uy } = axes(s.wall),
    placed = { ...opening, kind: s.kind, at: s.at, w: s.w }
  if (index < 0 && s.side < 0 && (s.kind === 'door' || s.kind === 'entry')) placed.side = -1 // opens towards the pointer
  return { ...placed, opening: placed, ux, uy, t: s.wall.t, rooms: sides(plan.rooms, { ux, uy }, s.wall.t, s.at) }
}

/** After rooms have changed: every opening back into the middle of a wall. One that has lost its wall stays where it was, to be seen and fixed. */
export function settle(plan) {
  const walls = wallsIn(plan),
    openings = plan.openings.map((o) => {
      const w = o.w || OPENINGS[o.kind].w,
        host = hostOf(walls, { at: o.at, w }, 0.2)
      if (host) {
        const { ux, uy } = axes(host.wall),
          off = Math.abs((o.at[0] - host.wall.from[0]) * uy - (o.at[1] - host.wall.from[1]) * ux),
          s = (o.at[0] - host.wall.from[0]) * ux + (o.at[1] - host.wall.from[1]) * uy - w / 2,
          fits = stretches(walls, host.wall, { corner: 0, gap: 0.02 }).some(
            ([a, b]) => s > a - 0.005 && s + w < b + 0.005
          )
        if (off < 0.006 && fits) {
          const kind = kindIn(o.kind, plan, host.wall, o.at) || o.kind
          host.wall.openings.push({ at: s, w })
          return kind === o.kind ? o : { ...o, kind }
        }
      }
      const s = seat(plan, walls, { ...o, w }, 0.35)
      if (!s) return o
      s.wall.openings.push({ at: s.start, w: s.w })
      return { ...o, kind: s.kind, at: s.at, ...(o.w || s.w !== w ? { w: s.w } : {}) }
    })
  return { ...plan, openings }
}

// ---------- what goes along when rooms change ----------

/** The rectangle a piece takes up, with sides along the page. */
export function boxOf(item) {
  const p = outline(piece(item)),
    xs = p.map((q) => q[0]),
    ys = p.map((q) => q[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** Room `i` has moved by [dx, dy] from `plan` to `next`: so has everything in it. */
export function carry(plan, next, i, [dx, dy]) {
  const go = ([x, y]) => [mm(x + dx), mm(y + dy)],
    inside = ([x, y]) => roomAt(plan.rooms, x, y) === i,
    own = new Set(joins(plan).flatMap((o) => (o.rooms.includes(i) ? [o.index] : [])))
  return {
    ...next,
    openings: plan.openings.map((o, k) => (own.has(k) ? { ...o, at: go(o.at) } : o)),
    furniture: plan.furniture.map((f) => (inside(f.at) ? { ...f, at: go(f.at) } : f)),
    ...(plan.walls && {
      walls: plan.walls.map((w) =>
        inside([(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2]) ? { ...w, from: go(w.from), to: go(w.to) } : w
      )
    }),
    ...(plan.dock && { dock: inside(plan.dock.at) ? { ...plan.dock, at: go(plan.dock.at) } : plan.dock })
  }
}

/** A wall has moved from `at` to `line`: its doors move with it, so does furniture standing against it, and it pushes what is in the way. */
export function shove(plan, next, group, axis, at, line) {
  const by = line - at,
    go = (p, d) => p.map((v, k) => (k === axis ? mm(v + d) : v)),
    own = new Set(
      joins(plan)
        .filter(
          (o) =>
            Math.abs(axis ? o.ux : o.uy) > 0.9 &&
            Math.abs(o.at[axis] - at) < 0.2 &&
            group.some((e) => o.at[1 - axis] > e.from && o.at[1 - axis] < e.to)
        )
        .map((o) => o.index)
    )
  const push = (centre, box) => {
    const e = group.find(
      ({ rect: [a, b, c, d] }) => centre[0] >= a && centre[0] <= c && centre[1] >= b && centre[1] <= d
    )
    if (!e) return 0
    const inwards = e.s ? -HALF : HALF,
      edge = box[axis + e.s],
      over = line + inwards - edge
    if (Math.abs(edge - at - inwards) < 0.08) return by
    return e.s ? Math.min(0, over) : Math.max(0, over)
  }
  const shift = (item, box) => {
    const d = push(item.at, box)
    return d ? { ...item, at: go(item.at, d) } : item
  }
  return {
    ...next,
    openings: plan.openings.map((o, k) => (own.has(k) ? { ...o, at: go(o.at, by) } : o)),
    furniture: plan.furniture.map((f) => shift(f, boxOf(f))),
    ...(plan.dock && {
      dock: shift(
        plan.dock,
        [0, 1, 0, 1].map((k, i) => plan.dock.at[k] + (i < 2 ? -1 : 1) * (DOCK[1] / 2 + 0.01))
      )
    })
  }
}

// ---------- furniture ----------

const LOOSE = new Set([
  'rug',
  'doormat',
  'coffeeTable',
  'diningTable',
  'chair',
  'island',
  'officeChair',
  'plant',
  'floorLamp'
]) // have no back to put against a wall
const FIXED = new Set(['chair', 'officeChair', 'plant', 'floorLamp', 'toilet', 'washer', 'fridge']) // come in one size
export const sizable = (type) => !FIXED.has(type)
/** Things on legs: how much space there is below decides whether a robot drives under. */
export const legged = (type) => FURNITURE[type].low === 'box' && !!FURNITURE[type].leg

const facesOf = (rects) => outlineOf(rects).map((e) => ({ ...e, face: e.at - e.side * HALF }))
const BACK = { '1,-1': 0, '0,1': 90, '1,1': 180, '0,-1': 270 } // how a piece is turned when its back is to that side

/**
 * Drops a piece at a point: turns its back to a wall that is close (unless `turn` is false), lines it up with walls and neighbours,
 * and keeps it out of both. Returns { item, guides } with the lines it has clicked onto, as [axis, coordinate].
 */
export function drop(plan, item, [x, y], { index = -1, reach = 0.08, turn = true, free = false } = {}) {
  const room = roomAt(plan.rooms, x, y),
    faces = room < 0 ? [] : facesOf(plan.rooms[room].rects),
    guides = []
  let next = { ...item, at: [mm(x), mm(y)] }
  if (free) return { item: next, guides }
  let { size } = piece(next),
    wall = null
  if (turn && !LOOSE.has(item.type))
    for (const f of faces) {
      const p = [x, y][f.axis],
        q = [x, y][1 - f.axis],
        far = Math.abs(f.face - p)
      if (q > f.from && q < f.to && far < size[1] / 2 + 0.3 && (!wall || far < wall.far)) wall = { ...f, far }
    }
  if (wall) {
    const long = insideLength(plan.rooms[room].rects, wall)
    if (item.type === 'counter' && index < 0 && long < size[0]) next.size = size = [long, size[1]] // a new counter is cut to its wall
    const back = BACK[[wall.axis, wall.side]]
    if (back) next.rot = back
    else delete next.rot
    next.at[wall.axis] = mm(wall.face - (wall.side * size[1]) / 2)
  }
  const box = boxOf(next)
  for (const k of [0, 1]) {
    if (wall?.axis === k) continue
    const half = (box[k + 2] - box[k]) / 2,
      marks = []
    for (const f of faces) if (f.axis === k) marks.push([f.face - f.side * half, f.face, -0.01])
    if ((next.rot || 0) % 90 === 0)
      plan.furniture.forEach((o, i) => {
        if (i === index || (o.rot || 0) % 90) return
        const b = boxOf(o),
          m = (b[k] + b[k + 2]) / 2
        if (shared(b[1 - k], b[3 - k], box[1 - k], box[3 - k]) < -0.6) return
        marks.push([m, m, 0.01])
        if (FURNITURE[o.type].low === 'flat') return
        for (const e of [b[k], b[k + 2]]) marks.push([e + half, e, 0], [e - half, e, 0])
      })
    let best = null
    for (const [to, line, extra] of marks) {
      const off = Math.abs(to - next.at[k])
      if (off <= reach && (!best || off + extra < best.off)) best = { to, line, off: off + extra }
    }
    next.at[k] = best ? mm(best.to) : snapped(next.at[k])
    if (best) guides.push([k, best.line])
  }
  return { item: beside(plan, keepIn(plan, next), index, wall?.axis), guides }
}

/** Does this piece stand the way drop() would turn it? If not, somebody has turned it by hand and will want it to stay so. */
export const asDropped = (plan, item, index) => (drop(plan, item, item.at, { index }).item.rot || 0) === (item.rot || 0)

const hits = (f, g) => {
  const a = boxOf(f),
    b = boxOf(g)
  return shared(a[0], a[2], b[0], b[2]) > 0.02 && shared(a[1], a[3], b[1], b[3]) > 0.02
}
const bulky = (f) => FURNITURE[f.type].low === 'box' && !((f.rot || 0) % 90)

// A fridge that lands a little inside the counter belongs next to it. `held` is the axis on which its back is against a wall.
function beside(plan, item, index, held) {
  const others = bulky(item) ? plan.furniture.filter((f, i) => i !== index && bulky(f)) : [],
    box = boxOf(item),
    ways = others
      .filter((f) => hits(f, item))
      .flatMap((f) => {
        const b = boxOf(f)
        return [0, 1].flatMap((k) =>
          k === held ? [] : [b[k] - box[k + 2], b[k + 2] - box[k]].map((by) => ({ k, by }))
        )
      })
      .filter(({ by }) => Math.abs(by) < 0.3)
      .sort((a, b) => Math.abs(a.by) - Math.abs(b.by))
  for (const { k, by } of ways) {
    const moved = { ...item, at: item.at.map((v, i) => (i === k ? mm(v + by) : v)) }
    if (keepIn(plan, moved) === moved && !others.some((f) => hits(f, moved))) return moved
  }
  return item
}

/** Moves a piece out of the walls of the room its middle is in. */
export function keepIn(plan, item) {
  const room = roomAt(plan.rooms, ...item.at)
  if (room < 0) return item
  const at = [...item.at],
    box = boxOf(item),
    size = [box[2] - box[0], box[3] - box[1]]
  for (const f of facesOf(plan.rooms[room].rects)) {
    const k = f.axis,
      q = 1 - k
    if (shared(f.from, f.to, at[q] - size[q] / 2, at[q] + size[q] / 2) < 0.1 || (f.face - at[k]) * f.side < 0) continue
    const over = f.side > 0 ? at[k] + size[k] / 2 - f.face : f.face - at[k] + size[k] / 2
    if (over > 0) at[k] -= f.side * over
  }
  return near(at[0], item.at[0]) && near(at[1], item.at[1]) ? item : { ...item, at: at.map(mm) }
}

export function turned(item, rot) {
  const { rot: _, ...rest } = item,
    r = ((Math.round(rot) % 360) + 360) % 360
  return r ? { ...rest, rot: r } : rest
}

/** Drags one side of a piece to a point; the opposite side stays. `side` is [1,0], [-1,0], [0,1] or [0,-1] in the piece's own axes. */
export function stretch(plan, item, side, [x, y], reach = 0.08) {
  const { size, rot } = piece(item),
    k = side[0] ? 0 : 1,
    sign = side[k],
    a = rad(rot),
    way = k ? [-Math.sin(a) * sign, Math.cos(a) * sign] : [Math.cos(a) * sign, Math.sin(a) * sign],
    from = item.at.map((v, i) => v - (way[i] * size[k]) / 2)
  let len = snapped((x - from[0]) * way[0] + (y - from[1]) * way[1])
  if (rot % 90 === 0) {
    const axis = Math.abs(way[0]) > 0.5 ? 0 : 1,
      room = roomAt(plan.rooms, ...item.at),
      raw = [x, y][axis]
    for (const f of room < 0 ? [] : facesOf(plan.rooms[room].rects))
      if (f.axis === axis && Math.abs(f.face - raw) <= reach) len = Math.abs(f.face - from[axis])
  }
  return sized(item, k ? [size[0], len] : [len, size[1]], [from, way, k])
}

/** Gives a piece another size. Its back stays where it is, or the side opposite to the one being dragged. */
export function sized(item, size, held) {
  const p = piece(item),
    a = rad(p.rot),
    want = size.map((v) => mm(clamp(v, 0.2, 6))),
    [from, way, k] = held || [
      [item.at[0] + (Math.sin(a) * p.size[1]) / 2, item.at[1] - (Math.cos(a) * p.size[1]) / 2],
      [-Math.sin(a), Math.cos(a)],
      1
    ],
    { size: _, ...rest } = item,
    usual = FURNITURE[item.type].size
  return {
    ...rest,
    at: from.map((v, i) => mm(v + (way[i] * want[k]) / 2)),
    ...(near(want[0], usual[0]) && near(want[1], usual[1]) ? {} : { size: want })
  }
}

/** A copy beside the piece: to its right if there is room, else to its left, else a little lower. */
export function twin(plan, i) {
  const item = plan.furniture[i],
    { size, rot } = piece(item),
    a = rad(rot),
    room = roomAt(plan.rooms, ...item.at)
  for (const way of [1, -1]) {
    const at = [0, 1].map((k) => mm(item.at[k] + (k ? Math.sin(a) : Math.cos(a)) * size[0] * way)),
      copy = { ...item, at }
    if (
      roomAt(plan.rooms, ...at) === room &&
      keepIn(plan, copy) === copy &&
      !plan.furniture.some((f) => FURNITURE[f.type].low !== 'flat' && hits(f, copy))
    )
      return copy
  }
  return keepIn(plan, { ...item, at: item.at.map((v) => mm(v + 4 * STEP)) })
}

// ---------- the dock ----------

const HEADING = { '1,-1': 90, '0,1': 180, '1,1': 270, '0,-1': 0 }

/** The dock with its back to the wall nearest to a point, beside a door rather than in it. */
export function seatDock(plan, point) {
  const doors = joins(plan).filter((o) => !(o.sill > 0))
  let best = null
  for (const { rects } of plan.rooms)
    for (const f of facesOf(rects)) {
      const k = f.axis,
        q = 1 - k,
        half = DOCK[0] / 2 + 0.02,
        lo = f.from + HALF + half,
        hi = f.to - HALF - half
      if (hi < lo) continue
      let v = clamp(snapped(point[q]), lo, hi)
      for (const o of doors) {
        if (Math.abs(o.at[k] - f.at) > 0.2 || Math.abs(k ? o.ux : o.uy) < 0.9) continue
        const room = o.w / 2 + half
        if (Math.abs(v - o.at[q]) < room) v = o.at[q] + (point[q] < o.at[q] ? -room : room)
      }
      v = clamp(v, lo, hi)
      const c = f.face - f.side * (DOCK[1] / 2 + 0.01),
        far = Math.hypot(point[k] - c, point[q] - v)
      if (!best || far < best.far) best = { far, at: (k ? [v, c] : [c, v]).map(mm), heading: HEADING[[k, f.side]] }
    }
  return best && { at: best.at, heading: best.heading }
}

// ---------- how much room is left ----------

/** Free space on each side of a piece up to the next wall or piece: [{ axis, from, to, across, gap }]. This is what a robot has to get through. */
export function clearances(plan, i, most = 2) {
  const item = plan.furniture[i],
    room = roomAt(plan.rooms, ...item.at)
  if (room < 0 || (item.rot || 0) % 90 || FURNITURE[item.type].low === 'flat') return []
  const box = boxOf(item),
    others = plan.furniture.flatMap((f, k) => (k === i || FURNITURE[f.type].low === 'flat' ? [] : [boxOf(f)])),
    faces = facesOf(plan.rooms[room].rects),
    out = []
  for (const axis of [0, 1])
    for (const way of [-1, 1]) {
      const q = 1 - axis,
        edge = way < 0 ? box[axis] : box[axis + 2]
      let best = null
      const meet = (at, from, to) => {
        const gap = (at - edge) * way,
          lap = shared(from, to, box[q], box[q + 2])
        if (gap < 0 || lap < 0.02 || (best && gap >= best.gap)) return
        best = { axis, from: edge, to: at, across: (Math.max(from, box[q]) + Math.min(to, box[q + 2])) / 2, gap }
      }
      for (const f of faces) if (f.axis === axis && f.side === way) meet(f.face, f.from, f.to)
      for (const o of others) meet(way < 0 ? o[axis + 2] : o[axis], o[q], o[q + 2])
      if (best && best.gap > 0.02 && best.gap <= most) out.push(best)
    }
  return out
}
