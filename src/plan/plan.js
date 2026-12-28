// A plan is what a person draws: rooms, openings, furniture. This file turns it into walls, and checks plans that come from outside.
//
//   {
//     "flatbot": 1,
//     "name": "My flat",                                        a string, or { "en": ..., "pl": ... }
//     "height": 2.6,
//     "rooms": [{ "name": "Kitchen", "floor": "oak", "rects": [[x0, y0, x1, y1], ...] }],
//     "openings": [{ "kind": "door", "at": [x, y], "w": 0.85,   door, passage, window or entry (the front door)
//        "hinge": "end", "side": -1 }],                         hinge: on the right or lower end; side: opens up or to the right
//     "walls": [{ "from": [x, y], "to": [x, y], "t": 0.12 }],    only for extra walls: pillars, half walls, slanted ones
//     "furniture": [{ "type": "sofa", "at": [x, y], "rot": 0 }],
//     "dock": { "at": [x, y], "heading": 90 },                   optional; without it the robot's dock finds its own place
//     "source": { "name": "...", "url": "https://...", ... }     optional: whose work it is, see SOURCE; nothing but texts
//   }
//
// Metres, x to the right, y down the page. Room rectangles meet on the middle line of the wall between them, so neighbours share
// an edge exactly and nobody has to draw a wall. A room is 12 cm smaller inside than its rectangle, whichever walls it has.
import { FURNITURE, piece } from './furniture.js'

export const INNER = 0.12,
  OUTER = 0.3
export const HALF = INNER / 2 // from a rectangle's edge to the wall's inner face
export const DOCK = [0.24, 0.1]
export const OPENINGS = {
  door: { w: 0.85, head: 2.05 },
  passage: { w: 1.4, head: 2.3 },
  window: { w: 1.5, sill: 0.85, head: 2.3 },
  entry: { w: 0.95, head: 2.1 }
}
export const FLOORS = ['oak', 'walnut', 'tile', 'stone', 'concrete', 'carpet']
/** What a plan made from somebody else's may say about that. It is only passed on, for a licence may ask for it. */
export const SOURCE = ['name', 'house', 'url', 'license', 'attribution', 'changes']
export const LIMITS = {
  size: 60,
  rooms: 60,
  rects: 20,
  allRects: 300,
  openings: 200,
  furniture: 400,
  walls: 200,
  name: 80,
  source: 600
}

export const label = (name, lang = 'en') =>
  typeof name === 'string' ? name : name?.[lang] || name?.en || name?.pl || ''
const near = (a, b) => Math.abs(a - b) < 1e-4

/** The walls that rooms imply: an inner one wherever two rooms meet, an outer one wherever a room meets nothing. */
export function wallsOf(rooms) {
  const rects = rooms.flatMap((r, room) => r.rects.map((rect) => ({ room, rect })))
  const cuts = (a, b) =>
    rects
      .flatMap(({ rect }) => [rect[a], rect[b]])
      .sort((p, q) => p - q)
      .filter((v, i, all) => !i || !near(v, all[i - 1]))
  const xs = cuts(0, 2),
    ys = cuts(1, 3),
    nx = xs.length - 1,
    ny = ys.length - 1,
    walls = []
  // Whose floor it is between the cuts. Where rooms overlap, it belongs to the first.
  const owner = new Int16Array(Math.max(0, nx * ny)).fill(-1),
    cut = (all, v) => all.findIndex((c) => c > v - 1e-4)
  for (const { room, rect } of rects) {
    const [i0, j0, i1, j1] = rect.map((v, k) => cut(k % 2 ? ys : xs, v))
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (owner[j * nx + i] < 0) owner[j * nx + i] = room
  }
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? -1 : owner[j * nx + i])
  // How far a wall runs past its last corner, so that two walls meeting there leave no notch.
  const past = (i, j) =>
    [
      [i - 1, j - 1],
      [i, j - 1],
      [i - 1, j],
      [i, j]
    ].filter(([p, q]) => at(p, q) >= 0).length === 1
      ? OUTER - HALF
      : HALF

  const trace = (lines, steps, sides, corner, point) => {
    for (let l = 0; l <= lines; l++) {
      let run = null
      for (let s = 0; s <= steps; s++) {
        const [a, b] = s < steps ? sides(l, s) : [-1, -1],
          kind = a === b ? null : a >= 0 && b >= 0 ? 0 : a < 0 ? -1 : 1
        if (run && kind !== run.kind) {
          const e0 = past(...corner(l, run.start)),
            e1 = past(...corner(l, s)),
            t = run.kind ? OUTER : INNER
          walls.push({ from: point(l, run.start, -e0, run.kind), to: point(l, s, e1, run.kind), t, openings: [] })
          run = null
        }
        if (kind !== null && !run) run = { kind, start: s }
      }
    }
  }
  const shift = (kind) => kind * (OUTER / 2 - HALF) // an outer wall grows outwards
  trace(
    ny,
    nx,
    (l, s) => [at(s, l - 1), at(s, l)],
    (l, s) => [s, l],
    (l, s, e, k) => [xs[s] + e, ys[l] + shift(k)]
  )
  trace(
    nx,
    ny,
    (l, s) => [at(l - 1, s), at(l, s)],
    (l, s) => [l, s],
    (l, s, e, k) => [xs[l] + shift(k), ys[s] + e]
  )
  return walls
}

/** Finds the wall an opening sits in. Returns { wall, at } with `at` measured from the wall's start, or null. */
export function hostOf(walls, { at: [x, y], w }, reach = 0.4) {
  let best = null
  for (const wall of walls) {
    const [ax, ay] = wall.from,
      dx = wall.to[0] - ax,
      dy = wall.to[1] - ay,
      len = Math.hypot(dx, dy)
    const along = ((x - ax) * dx + (y - ay) * dy) / len,
      off = Math.abs((x - ax) * dy - (y - ay) * dx) / len
    if (off > reach || along < 0 || along > len || w > len - 0.1) continue
    const start = Math.min(len - w - 0.05, Math.max(0.05, along - w / 2)),
      cost = off + Math.abs(start + w / 2 - along)
    if (cost < reach && (!best || cost < best.cost)) best = { wall, at: start, cost }
  }
  return best
}

/**
 * From a drawing to something that can be built: walls with their openings, furniture with sizes, bounds.
 * What cannot be used is left out and named in `problems`, so a half-finished drawing still gives a flat.
 */
export function expand(plan) {
  const problems = [],
    rooms = plan.rooms.map((r) => ({ ...r, floor: r.floor || 'oak' }))
  const walls = [
    ...wallsOf(rooms),
    ...(plan.walls || []).map((w) => ({ t: INNER, ...w, openings: [...(w.openings || [])] }))
  ]
  ;(plan.openings || []).forEach((o, index) => {
    const opening = { ...OPENINGS[o.kind], ...o },
      host = hostOf(walls, opening)
    if (!host) return problems.push({ kind: 'opening-without-wall', index })
    if (host.wall.openings.some((q) => host.at < q.at + q.w + 0.02 && q.at < host.at + opening.w + 0.02))
      return problems.push({ kind: 'openings-overlap', index })
    host.wall.openings.push({ ...opening, at: host.at, index })
  })
  const furniture = (plan.furniture || []).map(piece),
    ends = walls.flatMap((w) => {
      const [ax, ay] = w.from,
        [bx, by] = w.to,
        l = Math.hypot(bx - ax, by - ay) || 1,
        px = ((Math.abs(by - ay) / l) * w.t) / 2,
        py = ((Math.abs(bx - ax) / l) * w.t) / 2
      return [
        [ax - px, ay - py],
        [ax + px, ay + py],
        [bx - px, by - py],
        [bx + px, by + py]
      ]
    })
  const bounds = ends.length
    ? [
        Math.min(...ends.map((p) => p[0])),
        Math.min(...ends.map((p) => p[1])),
        Math.max(...ends.map((p) => p[0])),
        Math.max(...ends.map((p) => p[1]))
      ]
    : [0, 0, 1, 1]
  const dock = plan.dock ? { size: DOCK, heading: 0, ...plan.dock } : null
  return {
    name: plan.name,
    height: plan.height || 2.6,
    rooms,
    walls,
    furniture,
    dock,
    bounds,
    problems,
    ...(plan.source && { source: plan.source })
  }
}

export const roomAt = (rooms, x, y) =>
  rooms.findIndex((r) => r.rects.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d))

// ---------- plans from outside: files and links ----------

const fail = (text) => {
  throw new Error(text)
}
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
// What somebody wrote, short enough for a message. Things inside things are not worth quoting.
const quote = (v) =>
  typeof v === 'string'
    ? JSON.stringify(v.length > 30 ? v.slice(0, 30) + '…' : v)
    : Array.isArray(v)
      ? 'a list'
      : isObject(v)
        ? 'an object'
        : String(v)
const given = (v) => (v === undefined ? '' : `, not ${quote(v)}`)
const num = (v, lo, hi, what) =>
  typeof v === 'number' && v >= lo && v <= hi
    ? Math.round(v * 1000) / 1000 + 0 // no minus zero
    : fail(`${what} should be a number from ${lo} to ${hi}${given(v)}`)
const list = (v, max, what) =>
  v === undefined || v === null
    ? []
    : !Array.isArray(v)
      ? fail(`The ${what} should be a list`)
      : v.length > max
        ? fail(`Too many ${what}: ${v.length}. The most is ${max}`)
        : v
const point = (v, what, does = 'is') =>
  Array.isArray(v) && v.length === 2
    ? v.map((c, k) => num(c, -LIMITS.size, 2 * LIMITS.size, `${what}: its ${'xy'[k]}`))
    : fail(`${what} should say where it ${does}: [x, y] in metres`)
const turn = (v, what) => ((num(v, -3600, 3600, what) % 360) + 360) % 360
const cut = (v, most = LIMITS.name) => [...v.slice(0, 2 * most)].slice(0, most).join('') // by letters, so that no emoji is cut in half
const text = (v, what) => {
  if (typeof v === 'string') return cut(v)
  if (isObject(v))
    return Object.fromEntries(['en', 'pl'].filter((k) => typeof v[k] === 'string').map((k) => [k, cut(v[k])]))
  return fail(`${what} should be text`)
}
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
const maybe = (v, f) => (v === undefined || v === null ? undefined : f(v))
// "Room 3 (Kitchen)": which one it is about, by its number and by its name.
const called = (what, i, name) =>
  `${what} ${i + 1}${typeof name === 'string' && name ? ` (${[...name].slice(0, 30).join('')})` : ''}`

/** Reads a plan somebody else made. Keeps only what the format knows, and throws an Error with a plain message if it is broken. */
export function check(raw) {
  if (!isObject(raw)) fail('This is not a plan')
  if (raw.flatbot !== 1) fail('This is not a flatbot plan (its "flatbot" field should be 1)')
  const rooms = list(raw.rooms, LIMITS.rooms, 'rooms').map((r, i) => {
    if (!isObject(r)) fail(`${called('Room', i)} should be an object with a name and rects`)
    const name = maybe(r.name, (v) => text(v, `${called('Room', i)}: its name`)) ?? `Room ${i + 1}`,
      who = called('Room', i, label(name))
    const rects = list(r.rects, LIMITS.rects, `rectangles of ${who}`).map((q) => {
      if (!Array.isArray(q) || q.length !== 4) fail(`${who}: a rectangle should be four numbers, [x0, y0, x1, y1]`)
      const [a, b, c, d] = q.map((v) => num(v, -LIMITS.size, 2 * LIMITS.size, `${who}: a corner`)),
        rect = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]
      if (rect[2] - rect[0] < 0.3 || rect[3] - rect[1] < 0.3) fail(`${who} is thinner than 30 cm`)
      return rect
    })
    if (!rects.length) fail(`${who} has no floor: it needs at least one rectangle in rects`)
    return { name, floor: FLOORS.includes(r.floor) ? r.floor : 'oak', rects }
  })
  if (!rooms.length) fail('A plan needs at least one room')
  const all = rooms.flatMap((r) => r.rects),
    span = [0, 1].map((k) => Math.max(...all.map((r) => r[k + 2])) - Math.min(...all.map((r) => r[k])))
  if (all.length > LIMITS.allRects)
    fail(`Too many rectangles in all rooms: ${all.length}. The most is ${LIMITS.allRects}`)
  if (Math.max(...span) > LIMITS.size)
    fail(`The flat is ${Math.round(Math.max(...span))} m long. It cannot be more than ${LIMITS.size} m`)
  const openings = list(raw.openings, LIMITS.openings, 'openings').map((o, i) => {
    if (typeof o?.kind !== 'string' || !Object.hasOwn(OPENINGS, o.kind))
      fail(`${called('Opening', i)} should be a door, a passage, a window or an entry${given(o?.kind)}`)
    const who = called('Opening', i, o.kind)
    return some({
      kind: o.kind,
      at: point(o.at, who),
      w: maybe(o.w, (v) => num(v, 0.4, 12, `${who}: its width`)),
      sill: maybe(o.sill, (v) => num(v, 0, 3, `${who}: its sill`)),
      head: maybe(o.head, (v) => num(v, 0.5, 6, `${who}: its height`)),
      hinge: o.hinge === 'end' ? 'end' : undefined,
      side: o.side === -1 ? -1 : undefined
    })
  })
  const furniture = list(raw.furniture, LIMITS.furniture, 'pieces of furniture').map((f, i) => {
    if (typeof f?.type !== 'string') fail(`${called('Furniture', i)} should have a type, such as sofa or bed`)
    if (!Object.hasOwn(FURNITURE, f.type)) fail(`${called('Furniture', i)}: there is no such type as ${quote(f.type)}`)
    const who = called('Furniture', i, f.type)
    return some({
      type: f.type,
      at: point(f.at, who),
      rot: maybe(f.rot, (v) => turn(v, `${who}: its rot`)),
      size: maybe(f.size, (v) =>
        Array.isArray(v) && v.length === 2
          ? v.map((c, k) => num(c, 0.05, 12, `${who}: its ${['width', 'depth'][k]}`))
          : fail(`${who}: its size should be [width, depth]`)
      ),
      under: maybe(f.under, (v) => num(v, 0, 2, `${who}: the height under it`)),
      color: maybe(f.color, (v) =>
        typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
          ? v
          : fail(`${who}: its color should look like #b9664a${given(v)}`)
      )
    })
  })
  const walls = list(raw.walls, LIMITS.walls, 'extra walls').map((w, i) => {
    const who = called('Extra wall', i),
      from = point(w?.from, who, 'begins (from)'),
      to = point(w?.to, who, 'ends (to)')
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.05) fail(`${who} is shorter than 5 cm`)
    return { from, to, t: maybe(w.t, (v) => num(v, 0.02, 1.5, `${who}: its thickness t`)) ?? INNER }
  })
  const dock = maybe(raw.dock, (d) => ({
    at: point(d.at, 'The dock'),
    heading: maybe(d.heading, (v) => turn(v, 'The heading of the dock')) ?? 0
  }))
  const source = maybe(raw.source, (from) => {
    if (!isObject(from)) fail(`The source should be an object with texts such as name and license${given(from)}`)
    const said = some(
      Object.fromEntries(
        SOURCE.map((k) => [
          k,
          maybe(from[k], (v) =>
            typeof v === 'string' ? cut(v, LIMITS.source) : fail(`The source: its ${k} should be text${given(v)}`)
          )
        ])
      )
    )
    if (said.url !== undefined && !/^https?:\/\//.test(said.url))
      fail(`The source: its url should begin with https://${given(said.url)}`)
    return Object.keys(said).length ? said : undefined
  })
  return some({
    flatbot: 1,
    name: maybe(raw.name, (v) => text(v, 'The name of the flat')) ?? 'My flat',
    height: maybe(raw.height, (v) => num(v, 2, 6, 'The height of the ceiling')) ?? 2.6,
    rooms,
    openings,
    walls: walls.length ? walls : undefined,
    furniture,
    dock,
    source
  })
}

const squeeze = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())

/** A plan as text short enough for a link. */
export async function toLink(plan) {
  const packed = await squeeze(
    new TextEncoder().encode(JSON.stringify(check(plan))),
    new CompressionStream('deflate-raw')
  )
  let s = ''
  for (const b of packed) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

const MOST = 400_000 // bytes of JSON; a small link must not unpack into something that eats the memory

export async function fromLink(code) {
  let json
  try {
    const packed = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),
      parts = []
    for (let size = 0; ;) {
      const { done, value } = await reader.read()
      if (done) break
      if ((size += value.length) > MOST) {
        reader.cancel()
        throw new Error('too big')
      }
      parts.push(value)
    }
    json = JSON.parse(await new Blob(parts).text())
  } catch {
    fail('This link is damaged: the plan in it cannot be read')
  }
  return check(json)
}
