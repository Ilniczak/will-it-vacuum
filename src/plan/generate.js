// Makes up a flat somebody could live in. The same number gives the same flat in every browser.
//
// Flats in blocks follow a few old rules, and so does this: living rooms and bedrooms stand along the facade because they need
// windows, bathrooms and the hall fill the dark middle, and a corridor saves people from walking through each other's bedrooms.
// So rooms are laid out in rows (facade, corridor, back), then get doors, windows and furniture. A flat with a flaw is thrown
// away and tried again. Everything is in whole centimetres and avoids sines and roots, which browsers round in their own ways.
//
// These flats are kind to robots, on purpose: furniture keeps clear of gaps that only a robot minds, a room where it gets stuck is
// furnished again, and one flat in five has a gap planted in it. Whoever wants to learn something about robots from made-up flats must
// not ask these. In the study mode, generate(seed, { study: true }), only the dock has robots in mind: see STUDY.
import { distance } from '../grid.js'
import { random } from '../vacuum.js'
import { Interior, against, dockIn, edges, furnish, narrows } from './furnish.js'

const NAMES = {
  living: { en: 'Living room', pl: 'Salon' },
  open: { en: 'Living room with kitchen', pl: 'Salon z kuchnią' },
  studio: { en: 'Main room', pl: 'Pokój z aneksem' },
  bed: { en: 'Bedroom', pl: 'Sypialnia' },
  kids: { en: 'Children’s room', pl: 'Pokój dzieci' },
  study: { en: 'Study', pl: 'Gabinet' },
  kitchen: { en: 'Kitchen', pl: 'Kuchnia' },
  bath: { en: 'Bathroom', pl: 'Łazienka' },
  shower: { en: 'Shower room', pl: 'Łazienka przy sypialni' },
  wc: { en: 'Toilet', pl: 'Toaleta' },
  hall: { en: 'Hall', pl: 'Przedpokój' },
  closet: { en: 'Walk-in wardrobe', pl: 'Garderoba' },
  utility: { en: 'Utility room', pl: 'Pralnia' }
}
// Two rooms of a kind need two names.
const MORE = {
  bed: [{ en: 'Guest room', pl: 'Pokój gościnny' }],
  kids: [
    { en: 'Teenager’s room', pl: 'Pokój nastolatka' },
    { en: 'Nursery', pl: 'Pokój malucha' },
    { en: 'Playroom', pl: 'Pokój zabaw' }
  ]
}
const FRAME = 16 // from a wall's middle line to where a door may start: half the wall and 10 cm of corner
const DOOR = 85

/**
 * The study mode. Furniture goes where people want it, whatever gaps that leaves, and nobody looks whether a robot gets through. The rules
 * that stay are about people: doors open, there is floor to stand on before a cupboard, a bed or a basin, and one can walk to all of these
 * from the front door. The dock comes last, to a place that is in no robot's way. The parameters, in centimetres:
 *   chairs   how far a chair stands pulled out, from the least to the most; at 0 a quarter of it is under the table
 *   off      how far loose pieces stand off the wall or the piece they were pushed against
 *   doors    door widths, each as likely as the next: `room` for the rooms one lives in, `small` for bathrooms, toilets and closets
 *   person   how wide a person is, walking round the furniture; chairs do not count, one pushes them aside
 * Small distances are more likely than big ones: half of them lie in the first quarter of the range. Nobody has measured these for real
 * homes, so a study has to vary them. Door widths and room sizes are close to 20 real Swiss flats, see docs/homes.md.
 */
export const STUDY = {
  chairs: [0, 60],
  off: [0, 15],
  doors: { room: [80, 84, 86, 88, 89, 91, 92, 94, 97], small: [65, 69, 71, 74, 76, 79, 85, 88, 93] },
  person: 45
}

// Centimetres between the middle lines of the walls, least and most. The demo's flats are on the small side; the study's are as big as
// the real ones they were compared with.
const SIZES = {
  demo: {
    wide: [120, 150],
    top: [380, 460],
    back: [340, 400],
    left: [400, 550],
    through: [380, 460],
    front: [270, 370, 330],
    behind: [270, 340],
    kitchen: [250, 330],
    foyer: [160, 220],
    wet: [190, 240],
    notch: [0, 0, 60, 80, 100],
    widest: 420
  },
  study: {
    wide: [115, 140],
    top: [405, 490],
    back: [370, 460],
    left: [500, 740],
    through: [450, 560],
    front: [300, 420, 400],
    behind: [300, 400],
    kitchen: [225, 285],
    foyer: [145, 200],
    wet: [180, 220],
    notch: [0, 60, 100, 140, 180],
    widest: 450
  }
}

const dice = (seed, study = null) => {
  const rnd = random(seed)
  let ease = 1
  return {
    rnd,
    chance: (p) => rnd() < p,
    one: (list) => list[Math.floor(rnd() * list.length)],
    int: (lo, hi, step = study ? 1 : 10) =>
      lo + step * Math.floor(rnd() * (Math.floor((Math.max(0, hi - lo) * ease) / step) + 1)),
    study,
    size: SIZES[study ? 'study' : 'demo'],
    /** How generous the flat is, 0 to 1: a small one has small everything. */
    set ease(v) {
      ease = v
    }
  }
}

// ---------- where the rooms go ----------
// A layout is { rooms: [{ kind, rects, of }], faces, entry }: `faces` says which sides look out of the building (top, right, bottom,
// left), `entry` which side of the hall leads to the stairs, `of` which room a wardrobe or a shower belongs to.

const LAYOUTS = {
  /** The room at the window, hall and bathroom behind it, sometimes with the kitchen in a nook beside the hall. */
  studio({ int, chance }) {
    const W = int(430, 570),
      d = int(420, 530),
      b = int(190, 220),
      bath = int(180, 220),
      rest = W - bath - 140,
      nook = rest >= 190 && chance(0.7) ? int(190, rest) : 0
    return {
      rooms: [
        { kind: 'studio', rects: [[0, 0, W, d], ...(nook ? [[0, d, nook, d + b]] : [])] },
        { kind: 'hall', rects: [[nook, d, W - bath, d + b]] },
        { kind: 'bath', rects: [[W - bath, d, W, d + b]] }
      ],
      faces: [true, false, false, chance(0.3)],
      entry: 2
    }
  },

  /** One long room, hall and bathroom beside it. */
  gallery({ int, chance }) {
    const W = int(390, 470),
      D = int(540, 650),
      side = int(180, 230),
      b = int(230, 290)
    return {
      rooms: [
        { kind: 'studio', rects: [[0, 0, W, D]] },
        { kind: 'bath', rects: [[W, 0, W + side, b]] },
        { kind: 'hall', rects: [[W, b, W + side, D]] }
      ],
      faces: [true, false, chance(0.4), false],
      entry: 1
    }
  },

  /** Living room and bedroom side by side at the facade, everything else behind them. */
  pair({ int, chance }) {
    const living = int(380, 490),
      bed = int(280, 340),
      d = int(400, 510),
      b = int(190, 250),
      nook = chance(0.6) ? int(190, 250) : 0,
      closet = !nook && chance(0.5) ? int(140, 180) : 0,
      W = living + bed,
      hall = living + int(120, bed - 160)
    return {
      rooms: [
        { kind: 'open', rects: [[0, 0, living, d], ...(nook ? [[0, d, nook, d + b]] : [])] },
        { kind: 'bed', rects: [[living, 0, W, d]] },
        { kind: 'hall', rects: [[nook || closet, d, hall, d + b]] },
        { kind: 'bath', rects: [[hall, d, W, d + b]] },
        ...(closet ? [{ kind: 'closet', rects: [[0, d, closet, d + b]] }] : [])
      ],
      faces: [true, chance(0.25), false, chance(0.25)],
      entry: 2
    }
  },

  /** Living room on one facade, bedroom on the other, hall and bathroom between them on the side. */
  deep({ int, chance }) {
    const W = int(490, 620),
      d = int(400, 540),
      bed = W - int(190, 240),
      b = int(380, 450),
      bath = int(200, 250)
    return {
      rooms: [
        { kind: 'open', rects: [[0, 0, W, d]] },
        { kind: 'bed', rects: [[0, d, bed, d + b]] },
        { kind: 'hall', rects: [[bed, d, W, d + b - bath]] },
        { kind: 'bath', rects: [[bed, d + b - bath, W, d + b]] }
      ],
      faces: [true, false, true, chance(0.3)],
      entry: 1
    }
  },

  // Three rooms and more: a corridor with rooms on both sides, or on one.
  kitchen: (r, count) =>
    corridor(r, count, { kitchen: true, behind: r.one([[0, 1], [1, 1, 2], [1, 2], [2]][count - 3]) }),
  through: (r, count) => corridor(r, count, { through: true, behind: [0, 1, r.one([1, 2]), 2][count - 3] }),
  open: (r, count) => corridor(r, count, { behind: [1, r.one([1, 2]), 2][count - 3] }),
  row: (r, count) => corridor(r, count, { behind: 0 })
}
const IDEAS = {
  demo: [
    [],
    ['studio', 'studio', 'gallery'],
    ['pair', 'deep'],
    ['kitchen', 'kitchen', 'through', 'open', 'row'],
    ['kitchen', 'kitchen', 'through', 'open'],
    ['kitchen', 'through', 'open'],
    ['kitchen', 'through']
  ],
  // Most of the Swiss flats have a kitchen of their own.
  study: [
    [],
    ['studio', 'studio', 'gallery'],
    ['pair', 'deep'],
    ['kitchen', 'kitchen', 'kitchen', 'kitchen', 'kitchen', 'kitchen', 'kitchen', 'through', 'open', 'row'],
    ['kitchen', 'kitchen', 'kitchen', 'kitchen', 'kitchen', 'kitchen', 'through', 'open'],
    ['kitchen', 'kitchen', 'kitchen', 'kitchen', 'through', 'open'],
    ['kitchen', 'kitchen', 'kitchen', 'through']
  ]
}

/**
 * The living room fills the left end and the other rooms line up along a corridor.
 * kitchen: a room of its own behind the living room. through: the living room reaches from facade to facade. behind: how many
 * bedrooms look out at the back.
 */
function corridor({ int, chance, one, size: z }, count, { kitchen = false, through = false, behind }) {
  const more = count > 4 ? 30 : 0, // big flats have bigger rooms
    wide = int(...z.wide),
    top = int(z.top[0] + more, z.top[1] + more),
    under = top + wide, // where the back row starts
    back = kitchen || through || behind,
    D = under + (back ? int(count > 3 ? z.back[0] + more : z.back[0] - 30, z.back[1] + more) : int(200, 240)),
    left = int(...(through ? z.through : z.left)) + more,
    deep = through || chance(0.4), // the living room swallows the near end of the corridor
    bay = chance(0.35) ? int(60, 120, 20) : 0,
    tail = (through || kitchen) && chance(0.3) ? int(60, 160, 20) : 0
  const rooms = [
    { kind: kitchen ? 'living' : 'open', rects: [[0, -bay, left, through ? D + tail : deep ? under : top]] }
  ]
  let x = left
  const fronts = Array.from({ length: count - 1 - behind }, (_, k) => {
    const w = int(z.front[0] + more, z.front[k ? 2 : 1] + more)
    return [x, 0, (x += w), top]
  })
  const right = x

  // The back row: the kitchen, then the hall with the wet rooms beside it, then bedrooms.
  x = through ? left : 0
  if (kitchen) {
    const w = int(...z.kitchen)
    rooms.push({ kind: 'kitchen', rects: [[0, under, w, D + tail]] })
    x = w
  }
  // The stairs outside may take a bite out of the facade. A family needs a second toilet more than that.
  const notch = back ? one(z.notch.filter((v) => count < 4 || D - under - v >= 330)) : 0,
    end = D - notch,
    foyer = int(...z.foyer),
    wet = int(...z.wet),
    swap = chance(0.4),
    hall = [x + (swap ? wet : 0), under, x + (swap ? wet : 0) + foyer, end],
    [a, b] = swap ? [x, x + wet] : [x + foyer, x + foyer + wet],
    small = count >= 4 ? 'wc' : one(['utility', 'closet', 'wc'])
  x += foyer + wet
  if (back && end - under >= 330) {
    const cut = under + int(125, Math.min(160, end - under - 205)),
      far = under + end - cut,
      turn = chance(0.5)
    rooms.push(
      { kind: 'bath', rects: [turn ? [a, cut, b, end] : [a, under, b, far]] },
      { kind: small, rects: [turn ? [a, under, b, cut] : [a, far, b, end]] }
    )
  } else rooms.push({ kind: 'bath', rects: [[a, under, b, end]] })
  if (!back)
    for (const kind of count > 3 ? ['wc', 'utility'] : [one(['closet', 'utility'])]) {
      const w = int(130, 180)
      if (x + w > right) break
      rooms.push({ kind, rects: [[x, under, (x += w), end]] })
    }
  const backs = Array.from({ length: behind }, () => {
    const w = int(z.behind[0] + more, z.behind[1] + more)
    return [x, under, (x += w), D]
  })

  // Both rows should end together: a small difference goes into the bedrooms, a big one makes a step in the outer wall.
  const W = Math.max(right, x),
    spare = W - Math.min(right, x),
    short = right < x ? fronts : backs
  if (spare && short.length && (spare < 120 || spare / short.length < 50)) {
    const share = Math.floor(spare / short.length / 5) * 5
    short.forEach((q, k) => {
      q[0] += share * k
      q[2] += share * (k + 1)
    })
    short.at(-1)[2] = W
  }
  if ([...fronts, ...backs].some((q) => q[2] - q[0] > z.widest)) return null

  // What becomes of the far end of the corridor: a bedroom, a wardrobe or a shower for the parents, or nothing at all.
  const f = fronts.at(-1),
    s = backs.at(-1),
    others = Math.max(...rooms.slice(1).map((q) => q.rects[0][2])),
    ends = one(['front', 'back', 'wardrobe', 'shower', 'plain'])
  let stop = Math.min(W, Math.max(f[0], s ? s[0] : 0, others - 120) + 120),
    extra
  if (ends === 'front' && f[2] === W && (s ? f[0] - s[0] >= 120 : f[0] >= others)) f[3] = under
  if (ends === 'back' && s && s[2] === W && s[0] - f[0] >= 120) s[1] = top
  if (f[3] === under) stop = f[0]
  else if (s && s[1] === top) stop = s[0]
  else if (s && f[2] - stop >= (ends === 'shower' ? 230 : 140) && ['wardrobe', 'shower'].includes(ends) && count > 3) {
    extra = { kind: ends === 'shower' ? 'shower' : 'closet', rects: [[stop, top, f[2], under]] }
  }
  const from = deep ? left : 0
  if (stop - from < 130 || Math.min(stop, hall[2]) - Math.max(from, hall[0]) < 100) return null
  rooms.push(
    { kind: 'hall', rects: [[from, top, stop, under], hall] },
    ...[...fronts, ...backs].map((q) => ({ kind: 'bed', rects: [q] }))
  )
  if (extra) rooms.push({ ...extra, of: rooms.findIndex((q) => q.rects[0] === f) })
  return { rooms, faces: [true, chance(0.35), !!back, chance(0.35)], entry: 2 }
}

/** Mirrors and turns a layout, so that the same idea seldom looks the same twice. */
function turned({ rooms, faces, entry }, { chance }) {
  const flips = [
    [chance(0.5), (x, y) => [-x, y], [0, 3, 2, 1]],
    [chance(0.5), (x, y) => [x, -y], [2, 1, 0, 3]],
    [chance(0.4), (x, y) => [y, x], [3, 2, 1, 0]]
  ].filter(([on]) => on)
  let list = rooms.map((r) => ({ ...r }))
  for (const [, move, side] of flips) {
    list = list.map((r) => ({
      ...r,
      rects: r.rects.map(([a, b, c, d]) => {
        const [p, q] = move(a, b),
          [s, t] = move(c, d)
        return [Math.min(p, s), Math.min(q, t), Math.max(p, s), Math.max(q, t)]
      })
    }))
    faces = side.map((s) => faces[s])
    entry = side[entry]
  }
  const all = list.flatMap((r) => r.rects),
    x0 = Math.min(...all.map((q) => q[0])),
    y0 = Math.min(...all.map((q) => q[1]))
  return {
    faces,
    entry,
    rooms: list.map((r) => ({ ...r, rects: r.rects.map(([a, b, c, d]) => [a - x0, b - y0, c - x0, d - y0]) }))
  }
}

// ---------- doors and windows ----------

const length = ({ a, b }) => b - a
/** Stretches of wall that two rooms share, as the second one sees them. */
const shared = (from, to) =>
  edges(from.rects).flatMap((p) =>
    edges(to.rects)
      .filter((q) => q.side === (p.side + 2) % 4 && q.pos === p.pos)
      .map((q) => ({ side: q.side, pos: q.pos, a: Math.max(p.a, q.a), b: Math.min(p.b, q.b), wall: q }))
      .filter((s) => length(s) > 0)
  )

function openings({ rooms, faces, entry }, { int, chance, rnd, one, study }) {
  const holes = rooms.map(() => []),
    out = [],
    hall = rooms.findIndex((r) => r.kind === 'hall'),
    living = rooms.findIndex(isLiving)
  const cut = (seg, w, a, more, from, to) => {
    const c = a + w / 2,
      { side, pos } = seg,
      outside = from < 0 ? (side === 0 || side === 3 ? -9 : 9) : 0 // the middle of an outer wall lies further out
    out.push({ at: side % 2 ? [pos + outside, c] : [c, pos + outside], w, ...more })
    const hole = { a, b: a + w, pos, kind: more.kind, sill: more.sill || 0 }
    holes[to].push({ ...hole, side, leaf: more.leaf === to })
    if (from >= 0) holes[from].push({ ...hole, side: (side + 2) % 4, leaf: more.leaf === from })
  }
  const door = (from, to, w = DOOR, into = to) => {
    let best = null
    for (const s of shared(rooms[from], rooms[to]))
      if (length(s) >= w + 2 * FRAME)
        for (const a of [s.a + FRAME, s.b - FRAME - w]) {
          const corner = Math.min(a - s.wall.a, s.wall.b - a - w),
            clash = holes[from].filter(
              (h) => h.side === (s.side + 2) % 4 && h.pos === s.pos && a < h.b + 10 && h.a < a + w + 10
            ),
            score = -corner - clash.length * 1000 + rnd() * 12
          if (!best || score > best.score) best = { s, a, score }
        }
    if (!best || best.score < -900) return false
    const { s, a } = best,
      start = a - s.wall.a <= s.wall.b - a - w,
      side = (s.side < 2 ? 1 : -1) * (into === to ? 1 : -1)
    cut(
      s,
      w,
      a,
      { kind: 'door', leaf: into, ...(start ? {} : { hinge: 'end' }), ...(side < 0 ? { side } : {}) },
      from,
      to
    )
    return true
  }
  const passage = (from, to) => {
    const [s] = shared(rooms[from], rooms[to]).sort((p, q) => length(q) - length(p)),
      most = s ? length(s) - 2 * FRAME : 0
    if (most < 90) return false
    const w = Math.min(most, int(110, 180)),
      a = most - w < 60 ? s.a + FRAME + Math.floor((most - w) / 2) : chance(0.5) ? s.a + FRAME : s.b - FRAME - w
    cut(s, w, a, { kind: 'passage' }, from, to)
    return true
  }

  // In the study mode a door has the width it happens to have, or the widest that the wall takes.
  const anyDoor = (from, to, w, into) => {
    if (!study) return door(from, to, w, into)
    const small = isClosed(rooms[to]) || rooms[to].kind === 'bath',
      list = study.doors[small ? 'small' : 'room'],
      wish = one(list)
    return [wish, ...list.filter((v) => v < wish).sort((p, q) => q - p)].some((v) => door(from, to, v, into))
  }

  // The way in comes first: everything else has to leave it room.
  const front = edges(rooms[hall].rects)
    .filter((e) => e.side === entry && !rooms.some((r) => r !== rooms[hall] && r.rects.some((q) => touches(e, q))))
    .sort((p, q) => length(q) - length(p))
    .find((e) => length(e) >= 95 + 2 * FRAME)
  if (!front) return null
  cut(front, 95, front.a + Math.floor((length(front) - 95) / 2), { kind: 'entry' }, -1, hall)

  if (!passage(hall, living)) return null
  const order = rooms.map((_, i) => i).filter((i) => i !== hall && i !== living)
  for (const i of order) {
    const { kind, of } = rooms[i]
    if (of !== undefined) {
      if (!anyDoor(of, i, 75, of)) return null
    } else if (kind === 'kitchen') {
      const both = passage(living, i)
      if ((!both || chance(0.4)) && !anyDoor(hall, i) && !both) return null
    } else if (kind === 'wc' || kind === 'closet' || kind === 'utility') {
      if (!anyDoor(hall, i, 75, hall)) return null
    } else if (!anyDoor(hall, i, kind === 'bath' ? 80 : DOOR)) return null
  }

  // Windows, wherever a room touches the outside of the building.
  const all = rooms.flatMap((r) => r.rects),
    most = [
      Math.min(...all.map((q) => q[1])),
      Math.max(...all.map((q) => q[2])),
      Math.max(...all.map((q) => q[3])),
      Math.min(...all.map((q) => q[0]))
    ]
  rooms.forEach((r, i) => {
    if (r.kind === 'hall' || isClosed(r)) return
    let lit = false
    const outer = edges(r.rects)
      .filter((e) => faces[e.side] && !rooms.some((q) => q !== r && q.rects.some((rect) => touches(e, rect))))
      .filter((e) => e.side === 0 || e.side === 2 || e.pos === most[e.side])
      .sort((p, q) => length(q) - length(p))
    for (const e of outer) {
      const l = length(e)
      if (r.kind === 'bath') {
        if (l >= 150 && chance(0.6))
          cut(e, 60, e.a + Math.floor((l - 60) / 2), { kind: 'window', sill: 1.5, head: 2.2 }, -1, i)
        continue
      }
      if (l < 180 || (lit && !isLiving(r))) continue
      const wide = r.kind === 'kitchen' ? int(110, 140) : r.kind === 'bed' ? int(140, 180) : int(160, 240),
        w = Math.min(wide, l - 80),
        sill = r.kind === 'kitchen' ? 1.05 : 0.85
      if (l >= 430 && r.kind !== 'bed') {
        // A wide wall gets a balcony door and a window.
        const a = e.a + Math.floor(l / 4) - 45,
          b = e.a + Math.floor((l * 3) / 4) - 80,
          swap = chance(0.5)
        cut(e, 90, swap ? e.b - (a - e.a) - 90 : a, { kind: 'window', sill: 0, head: 2.3 }, -1, i)
        cut(e, 160, swap ? e.b - (b - e.a) - 160 : b, { kind: 'window', sill, head: 2.3 }, -1, i)
      } else cut(e, w, e.a + Math.floor((l - w) / 2), { kind: 'window', sill, head: 2.3 }, -1, i)
      lit = true
    }
    if (!lit && r.kind !== 'bath') r.dark = true
  })
  return rooms.some((r) => r.dark) ? null : { out, holes }
}
const touches = ({ side, pos, a, b }, q) =>
  side % 2
    ? q[side === 1 ? 0 : 2] === pos && q[1] < b && a < q[3]
    : q[side === 2 ? 1 : 3] === pos && q[0] < b && a < q[2]

// ---------- can the robot live here? ----------

const CELL = 5,
  NEED = 21.5 // half a robot, a hand's width of doubt, and half a square

/** Where something round, `need` centimetres from its middle to its rim, gets to from a place in the furnished rooms, in 5 cm squares. */
function wander(interiors, from, need, stands = (r) => r.solid) {
  const xs = interiors.map((r) => r.box),
    nx = Math.max(...xs.map((b) => b[2])) / CELL + 2,
    ny = Math.max(...xs.map((b) => b[3])) / CELL + 2,
    N = Math.ceil(nx) * Math.ceil(ny),
    g = { nx: Math.ceil(nx), ny: Math.ceil(ny), n: N },
    solid = new Uint8Array(N).fill(1),
    room = new Int8Array(N).fill(-1)
  const paint = ([a, b, c, d], visit) => {
    for (let j = Math.max(0, Math.ceil(b / CELL + 0.5)); j < Math.min(g.ny, d / CELL + 0.5); j++)
      for (let i = Math.max(0, Math.ceil(a / CELL + 0.5)); i < Math.min(g.nx, c / CELL + 0.5); i++) visit(j * g.nx + i)
  }
  interiors.forEach((r, k) => {
    for (const q of r.rects)
      paint(q, (c) => {
        solid[c] = 0
        room[c] = k
      })
  })
  interiors.forEach((r, k) => {
    for (const q of stands(r))
      paint(q, (c) => {
        if (room[c] === k) solid[c] = 1
      })
  })
  for (const r of interiors)
    for (const h of r.holes)
      if (h.kind === 'door' || h.kind === 'passage')
        paint(
          against({ ...h, pos: h.pos + (h.side === 0 || h.side === 3 ? -12 : 12) }, h.a, h.b - h.a, 12),
          (c) => (solid[c] = 0)
        )
  const gap = distance(g, solid, CELL),
    seen = new Uint8Array(N),
    start = Math.floor(from[1] / CELL + 1) * g.nx + Math.floor(from[0] / CELL + 1),
    queue = [start]
  seen[start] = 1
  for (let k = 0; k < queue.length; k++)
    for (const o of [-1, 1, -g.nx, g.nx]) {
      const c = queue[k] + o
      if (!seen[c] && gap[c] >= need) {
        seen[c] = 1
        queue.push(c)
      }
    }
  return { g, N, solid, room, gap, seen, paint }
}

/** Drives an imaginary robot from the dock through the furnished rooms. For each room: the share of
 * its floor the robot cleans, and the square metres it would fit in but cannot get to. */
function roam(interiors, dock) {
  const a = (dock.heading / 90) % 4,
    { g, N, solid, room, gap, seen } = wander(
      interiors,
      [dock.at[0] + [40, 0, -40, 0][a], dock.at[1] + [0, 40, 0, -40][a]],
      NEED
    )
  const near = distance(g, seen, CELL),
    floor = interiors.map(() => 0),
    swept = interiors.map(() => 0)
  const shut = interiors.map(() => 0)
  for (let c = 0; c < N; c++)
    if (room[c] >= 0 && !solid[c]) {
      floor[room[c]]++
      if (near[c] <= 17) swept[room[c]]++
      if (gap[c] >= NEED && !seen[c]) shut[room[c]]++
    }
  return floor.map((f, k) => ({ share: swept[k] / Math.max(1, f), shut: (shut[k] * CELL * CELL) / 1e4 }))
}

/** Can somebody who comes in by the front door walk to everything that people use? One answer for each room. */
function walk(interiors, person) {
  const hall = interiors.find((r) => r.holes.some((h) => h.kind === 'entry')),
    door = hall.holes.find((h) => h.kind === 'entry'),
    [x0, y0, x1, y1] = against(door, door.a, door.b - door.a, 80),
    unmoved = (r) => [...r.solid.slice(0, r.shell), ...r.items.filter((p) => !p.flat && !p.pull).map((p) => p.box)],
    { seen, paint } = wander(interiors, [(x0 + x1) / 2, (y0 + y1) / 2], person / 2, unmoved)
  return interiors.map((r) =>
    r.use.every((box) => {
      let there = false
      paint(box, (c) => (there ||= !!seen[c]))
      return there
    })
  )
}

// ---------- the whole flat ----------

const COUNTS = {
  demo: [1, 2, 2, 3, 3, 3, 4, 4, 5, 6],
  study: [1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5]
}
const FLOORS = [
  { rooms: 'oak', wet: 'tile' },
  { rooms: 'oak', wet: 'stone' },
  { rooms: 'walnut', wet: 'stone' },
  { rooms: 'walnut', wet: 'tile' },
  { rooms: 'concrete', wet: 'tile' }
]
const RUGS = ['#b9664a', '#4f6d7a', '#c9a24b', '#7a8b5c', '#8c6a86', '#a8a297']

const size = (q) => q.rects.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0)
const isLiving = (q) => ['living', 'open', 'studio'].includes(q.kind)
const isClosed = (q) => ['wc', 'shower', 'closet', 'utility'].includes(q.kind)

/** How well the rooms are drawn: compact outside, little corridor, no bedroom like a tunnel. */
function grace(rooms) {
  const all = rooms.reduce((s, q) => s + size(q), 0),
    rects = rooms.flatMap((q) => q.rects),
    span = [0, 1].map((k) => Math.max(...rects.map((q) => q[k + 2])) - Math.min(...rects.map((q) => q[k]))),
    fill = all / (span[0] * span[1]),
    hall = size(rooms.find((q) => q.kind === 'hall')) / all
  let score = -Math.max(0, 0.9 - fill) * 8 - Math.max(0, hall - 0.13) * 12
  for (const q of rooms)
    if (q.kind === 'bed') {
      const [a, b, c, d] = q.rects[0]
      score -= Math.max(0, Math.max((c - a) / (d - b), (d - b) / (c - a)) - 1.45) * 2
    }
  return score
}

/** The better half of many quick drafts, with doors and windows. */
function drafts(r, count, idea) {
  const list = [],
    out = []
  for (let k = 0; k < 40; k++) {
    const layout = LAYOUTS[idea](r, count)
    if (layout) list.push({ layout, score: grace(layout.rooms) + r.rnd() })
  }
  list.sort((p, q) => q.score - p.score)
  for (const { layout } of list.slice(0, 20)) {
    const ready = turned(layout, r),
      cuts = openings(ready, r)
    if (cuts) out.push({ rooms: ready.rooms, cuts })
    if (out.length === 3) break
  }
  return out
}

/** Furnishes a draft and looks whether people and robots can live in it. */
function furnished({ rooms: bare, cuts }, { chance, one, rnd, study }) {
  const rooms = bare.map((q) => ({ ...q })),
    owner = rooms.find((q) => q.of !== undefined)?.of
  // The biggest bedroom, or the one with the wardrobe, is for the parents. A small one may be a study.
  const beds = rooms
    .filter((q) => q.kind === 'bed')
    .sort((p, q) => (q === rooms[owner]) - (p === rooms[owner]) || size(q) - size(p))
  beds.forEach((q, k) => {
    if (k) q.kind = beds.length > 3 && k === 1 && chance(0.4) ? 'bed' : 'kids'
  })
  if (beds.length > 1 && chance(0.45)) beds.at(-1).kind = 'study'

  const at = (test) => rooms.findIndex(test),
    cook = at((q) => q.kind === 'kitchen'),
    interiors = []
  let dock = null
  const fill = (k) => {
    const { kind, rects } = rooms[k],
      room = (interiors[k] = new Interior(rects, cuts.holes[k], rnd, study))
    room.dine = cook < 0 || room.area > 26 || !interiors[cook].items.some((p) => p.type === 'diningTable')
    room.laundry = at((q) => q.kind === 'utility') < 0
    room.colour = () => one(RUGS)
    if (dock?.room === k) dock = null
    if (kind === 'hall' && !study) dock = dockIn(room, k)
    furnish(room, kind)
    if (study) room.live()
  }
  if (cook >= 0) fill(cook)
  rooms.forEach((_, k) => k === cook || fill(k))

  let flaws = 0
  if (study) {
    // A room where people get stuck is cleared and furnished again. The dock goes wherever the furniture has left a place for it.
    for (let round = 0; round < 6; round++) {
      const fine = walk(interiors, study.person),
        bad = rooms.map((_, k) => k).filter((k) => interiors[k].flaw || !fine[k])
      flaws = bad.length
      if (!flaws || round === 5) break
      bad.forEach(fill)
    }
    const den = at(isLiving),
      hall = at((q) => q.kind === 'hall')
    for (const k of [hall, den, ...rooms.keys()]) if ((dock ||= dockIn(interiors[k], k))) break
    return { flaws, rooms, interiors, dock, floors: one(FLOORS), openings: cuts.out }
  }

  // A room where people or the robot get stuck is cleared and furnished again.
  for (let round = 0; round < 6; round++) {
    const den = at(isLiving)
    dock ||= dockIn(interiors[den], den)
    const seen = dock ? roam(interiors, dock) : [],
      bad = rooms
        .map((_, k) => k)
        .filter(
          (k) =>
            interiors[k].flaw || !seen[k] || seen[k].share < (isClosed(rooms[k]) ? 0.35 : 0.6) || seen[k].shut > 0.3
        )
    flaws = bad.length
    if (!flaws) break
    if (!dock) return { flaws }
    if (round < 5) bad.forEach(fill)
  }
  return { flaws, rooms, interiors, dock, floors: one(FLOORS), openings: cuts.out }
}

/** One flat in five has what every home has: one thing too many, with a gap beside it that no robot gets through. */
function snag({ rooms, interiors, dock }, { rnd }) {
  const order = rooms
    .map((q, k) => ({ k, kind: q.kind, luck: rnd() }))
    .filter((q) => ['bed', 'kids', 'study', 'living', 'open', 'studio'].includes(q.kind))
    .sort((p, q) => p.luck - q.luck)
  for (const { k } of order.slice(0, 3)) {
    const room = interiors[k]
    for (const p of narrows(room).slice(0, 5)) {
      room.solid.push(p.box)
      const seen = roam(interiors, dock)
      if (seen[k].shut > 0.6 && seen[k].share > 0.6 && seen.every((q, j) => j === k || q.shut < 0.3))
        return room.items.push(p)
      room.solid.pop()
    }
  }
}

function title(rooms, area) {
  const beds = rooms.filter((r) => r.kind === 'bed' || r.kind === 'kids').length,
    study = rooms.some((r) => r.kind === 'study'),
    all = beds + study + 1,
    count = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'],
    en = beds ? `${count[beds]}-bedroom flat${study ? ' with a study' : ''}` : 'Studio',
    pl = ['', 'Kawalerka', 'Dwa pokoje', 'Trzy pokoje', 'Cztery pokoje', 'Pięć pokoi', 'Sześć pokoi'][all]
  return { en: `${en}, ${area} m²`, pl: `${pl}, ${area} m²` }
}

/**
 * @param seed   any number
 * @param rooms  how many rooms to live in, 1 to 6: the living room, bedrooms and study count, kitchen, bathroom and hall do not
 * @param study  true for a flat furnished without a thought for robots; any of STUDY's parameters next to it win over the ones given there
 * @returns a plan as described in plan.js, furnished and with a place for the dock
 */
export function generate(seed, { rooms: wish, study = false, ...more } = {}) {
  const mode = study ? 'study' : 'demo',
    r = dice(seed, study ? { ...STUDY, ...more } : null),
    count = wish ? Math.max(1, Math.min(6, Math.round(wish))) : r.one(COUNTS[mode])
  let best = null
  for (let round = 0; round < 12 && best?.flaws !== 0; round++) {
    r.ease = 0.35 + r.rnd() * 0.65
    for (const d of drafts(r, count, r.one(IDEAS[mode][count]))) {
      const flat = furnished(d, r)
      if (flat.dock && (!best || flat.flaws < best.flaws)) best = flat
      if (!flat.flaws) break
    }
  }
  if (!study && r.chance(0.2)) snag(best, r)
  const { rooms, openings: holes, interiors, dock, floors } = best,
    m = (v) => Math.round(v * 10) / 1000,
    used = {},
    named = (kind) => {
      const k = (used[kind] = (used[kind] ?? -1) + 1)
      return { ...((k && MORE[kind]?.[k - 1]) || NAMES[kind]) }
    },
    area = rooms.reduce((s, q) => s + q.rects.reduce((t, [a, b, c, d]) => t + (c - a - 12) * (d - b - 12), 0), 0) / 1e4
  return {
    flatbot: 1,
    name: title(rooms, Math.round(area)),
    height: r.one([2.5, 2.6, 2.6, 2.7, 3]),
    rooms: rooms.map((q) => ({
      name: named(q.kind),
      floor: ['bath', 'shower', 'wc', 'utility'].includes(q.kind) ? floors.wet : floors.rooms,
      rects: q.rects.map((rect) => rect.map(m))
    })),
    openings: holes.map(({ at, w, leaf, ...o }) => ({ ...o, at: at.map(m), w: m(w) })),
    furniture: interiors.flatMap((q) =>
      q.items.map(({ type, box, rot, size, color }) => {
        const out = { type, at: [m((box[0] + box[2]) / 2), m((box[1] + box[3]) / 2)] }
        if (rot % 360) out.rot = rot % 360
        if (size) out.size = size.map(m)
        else if (!['chair', 'armchair'].includes(type))
          out.size = (rot % 180 ? [box[3] - box[1], box[2] - box[0]] : [box[2] - box[0], box[3] - box[1]]).map(m)
        if (color) out.color = color
        return out
      })
    ),
    dock: { at: dock.at.map(m), heading: dock.heading }
  }
}
