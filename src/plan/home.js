// From a plan to a home for the walking robot: the height map it moves and sees by, the places things can lie and what people call
// them, where water comes from and goes, and where every thing belongs. What the robot could not reach is left out here, so a flat
// without a table or a plant simply offers less to do.
import { Ground } from '../humanoid/ground.js'
import { place as put } from './furniture.js'
import { label, roomAt } from './plan.js'
import { wallPieces } from './walls.js'

const CELL = 0.02,
  STEP = 0.01, // heights are kept to the centimetre
  MARGIN = 0.3,
  TALL = 1.75, // whatever is this high ends every view
  EDGE = 0.16, // from the edge of a surface to the middle of a thing on it
  ROOM = 0.28, // between two things
  WIPE = 0.14, // radius of the circle the cloth goes round in
  FLOORING = 0.01, // floors are drawn this much above zero, rugs a little more
  POUR = { near: 0.78, far: 0.92 } // the watering can has a long spout: the robot stands well back from the plant

/**
 * The kinds of places, most useful first: when a word fits several, the first one wins.
 *   types  furniture that makes such a place, most how many things may lie there, soft for seats and beds: no crockery
 *   en     noun; pl: nominative, locative, accusative, genitive
 *   match  beginnings of words that name it, without Polish letters; area: words that only hint at it
 */
export const KINDS = {
  counter: {
    types: ['counter'],
    most: 6,
    en: 'kitchen counter',
    pl: ['blat w kuchni', 'blacie w kuchni', 'blat w kuchni', 'blatu w kuchni'],
    match: ['blat', 'counter', 'worktop', 'zlew', 'sink'],
    area: ['kuchn', 'kuchen', 'kitchen']
  },
  island: {
    types: ['island'],
    most: 6,
    en: 'kitchen island',
    pl: ['wyspa', 'wyspie', 'wyspę', 'wyspy'],
    match: ['wysp', 'island'],
    area: ['kuchn', 'kuchen', 'kitchen', 'blat', 'counter']
  },
  table: {
    types: ['diningTable'],
    most: 7,
    en: 'table',
    pl: ['stół', 'stole', 'stół', 'stołu'],
    match: ['stol', 'dining', 'table']
  },
  coffee: {
    types: ['coffeeTable'],
    most: 4,
    en: 'coffee table',
    pl: ['stolik kawowy', 'stoliku kawowym', 'stolik kawowy', 'stolika kawowego'],
    match: ['stolik', 'kawow', 'coffee', 'table']
  },
  desk: {
    types: ['desk'],
    most: 3,
    en: 'desk',
    pl: ['biurko', 'biurku', 'biurko', 'biurka'],
    match: ['biurk', 'desk']
  },
  bedside: {
    types: ['nightstand'],
    most: 2,
    en: 'bedside table',
    pl: ['stolik nocny', 'stoliku nocnym', 'stolik nocny', 'stolika nocnego'],
    match: ['stolik', 'nocn', 'bedside', 'night', 'table'],
    area: ['sypialn', 'bedroom', 'szafk', 'szafc']
  },
  sofa: {
    types: ['sofa', 'loveseat'],
    most: 2,
    soft: true,
    en: 'sofa',
    pl: ['kanapa', 'kanapie', 'kanapę', 'kanapy'],
    match: ['kanap', 'sof', 'couch']
  },
  dresser: {
    types: ['dresser'],
    most: 4,
    en: 'chest of drawers',
    pl: ['komoda', 'komodzie', 'komodę', 'komody'],
    match: ['komod', 'chest', 'drawer', 'dresser', 'sideboard']
  },
  tv: {
    types: ['tv'],
    most: 2,
    en: 'TV unit',
    pl: ['szafka pod telewizorem', 'szafce pod telewizorem', 'szafkę pod telewizorem', 'szafki pod telewizorem'],
    match: ['szafk', 'szafc', 'telewiz', 'tv', 'television', 'cabinet']
  },
  cabinet: {
    types: ['shoeCabinet'],
    most: 3,
    en: 'shoe cabinet',
    pl: ['szafka na buty', 'szafce na buty', 'szafkę na buty', 'szafki na buty'],
    match: ['szafk', 'szafc', 'buty', 'shoe', 'cabinet']
  },
  washer: {
    types: ['washer'],
    most: 2,
    en: 'washing machine',
    pl: ['pralka', 'pralce', 'pralkę', 'pralki'],
    match: ['pralk', 'pralc', 'washing', 'washer']
  },
  bed: {
    types: ['bed', 'singleBed'],
    most: 2,
    soft: true,
    en: 'bed',
    pl: ['łóżko', 'łóżku', 'łóżko', 'łóżka'],
    match: ['lozk', 'bed'],
    area: ['sypialn', 'bedroom']
  },
  armchair: {
    types: ['armchair'],
    most: 1,
    soft: true,
    en: 'armchair',
    pl: ['fotel', 'fotelu', 'fotel', 'fotela'],
    match: ['fotel', 'armchair']
  }
}
// Where things belong, first choice first, and which of them a small flat keeps longest.
const KITCHEN = ['counter', 'island', 'dresser', 'cabinet', 'washer', 'coffee', 'desk', 'bedside', 'table'],
  BELONGS = {
    mug: KITCHEN,
    cloth: KITCHEN,
    book: ['desk', 'bedside', 'dresser', 'coffee', 'tv', 'bed', 'sofa', 'cabinet', 'island', 'counter', 'table'],
    bowl: KITCHEN,
    remote: ['coffee', 'tv', 'sofa', 'dresser', 'bedside', 'desk', 'armchair', 'cabinet', 'island', 'counter', 'table'],
    cup: KITCHEN,
    dish: KITCHEN
  }

// Which surface "wipe" means when nobody says. At most one thing lives on each of the first three: the other hand can hold it.
const WIPED = ['table', 'coffee', 'desk', 'island', 'dresser', 'bedside', 'tv', 'cabinet', 'washer', 'counter'],
  rank = (kind) => WIPED.indexOf(kind)

// ---------- what the furniture looks like from above, as src/view/shapes.js draws it ----------
/** The sink and the hob of a kitchen counter, along it from the middle: { sink, wide, deep, hob }. */
function worktop(w, d) {
  const hob = w >= 1.7 ? w / 2 - Math.min(0.62, w * 0.24) : null,
    sink = w < 0.7 ? null : hob === null ? 0 : -w / 2 + Math.min(0.72, w * 0.3)
  return { sink, hob, wide: Math.min(0.5, w * 0.6) / 2, deep: Math.min(0.38, d - 0.2) / 2 }
}

/** Where water comes from: under the spout of a kitchen sink or a washbasin. The can is held a little into the basin. */
function tapOf(f) {
  const [w, d] = f.size,
    spot = (rank, u, v) => ({ rank, at: put(f, [u, v]), h: f.top - 0.02, from: f.top + 0.185 })
  if (f.type === 'washbasin') return spot(1, 0, 0.105 - Math.min(0.32, d - 0.12) / 2)
  if (f.type !== 'counter') return null
  const { sink, deep } = worktop(w, d)
  return sink === null ? null : spot(0, sink, 0.14 - deep)
}
const soil = (f) => Math.min(0.34, f.h * 0.3) - 0.03

/** Height of the surface things lie on. Bedclothes come a little higher than the mattress. */
const surface = (f) => (KINDS.bed.types.includes(f.type) ? f.top + 0.045 : f.top)

/** The top of a piece in its own axes, as rectangles [x0, y0, x1, y1, height]; the highest one counts, a negative one is a hollow. */
function tops(f) {
  const { type, h } = f,
    [a, b] = f.size.map((v) => v / 2),
    top = surface(f) ?? h,
    all = [-a, -b, a, b, top]
  switch (type) {
    case 'sofa':
    case 'loveseat':
    case 'armchair': {
      const arm = Math.min(0.17, a * 0.36),
        pillow = type === 'armchair' ? 0 : 0.4
      return [
        all,
        [-a, -b, a, -b + 0.38, h],
        ...[-1, 1].flatMap((s) => [
          [s < 0 ? -a : a - arm, -b, s < 0 ? -a + arm : a, b, top + 0.17],
          [s < 0 ? -a : a - arm - pillow, -b, s < 0 ? -a + arm + pillow : a, -b + (pillow && 0.54), top + pillow]
        ])
      ]
    }
    case 'bed':
    case 'singleBed':
      // headboard, pillows, the fold of the sheet, and the throw at the foot
      return [
        all,
        [-a, -b, a, -b + 0.06, h],
        [-a, -b, a, -b + 0.88, top + 0.1],
        [-a, b - 0.64, a, b - 0.2, top + 0.016]
      ]
    case 'tv': {
      const s = Math.min(1.35, a * 1.56) / 2
      return [all, [-s, -0.06, s, 0, h]]
    }
    case 'desk': // a screen, a keyboard and a mouse
      return [
        all,
        [-Math.min(0.31, a / 2), -b, Math.min(0.31, a / 2), -b + 0.25, h + 0.45],
        [-0.21, -b + 0.34, 0.26, -b + 0.48, h + 0.03]
      ]
    case 'nightstand': // a small lamp
      return [all, [-a, -b, -a + 0.17, -b + 0.18, h + 0.26]]
    case 'counter': {
      const { sink, hob, wide, deep } = worktop(2 * a, 2 * b)
      return [
        all,
        ...(sink === null
          ? []
          : [
              [sink - wide, -deep + 0.02, sink + wide, deep + 0.04, -0.15],
              [sink - 0.03, -b, sink + 0.07, 0.02 - deep, h + 0.2]
            ]),
        ...(hob === null ? [] : [[hob - 0.29, -0.24, hob + 0.29, 0.26, h + 0.03]])
      ]
    }
    case 'chair':
      return [all, [-a, -b, a, -b + 0.05, h]]
    case 'plant':
      return [[-a, -b, a, b, soil(f) + 0.03]] // it can look over the pot and between the leaves
    default:
      return [[-a, -b, a, b, h]]
  }
}
/** Height of a piece at a point of its own axes. */
const heightAt = (parts, u, v) => {
  let top = 0,
    hollow = 0
  for (const [p, q, r, s, t] of parts)
    if (u >= p && u <= r && v >= q && v <= s)
      if (t < 0) hollow = t
      else top = Math.max(top, t)
  return top + hollow
}

// ---------- the height map ----------
function heights(flat) {
  const [bx0, by0, bx1, by1] = flat.bounds,
    x0 = bx0 - MARGIN,
    y0 = by0 - MARGIN,
    nx = Math.ceil((bx1 - bx0 + 2 * MARGIN) / CELL),
    ny = Math.ceil((by1 - by0 + 2 * MARGIN) / CELL),
    high = new Uint8Array(nx * ny).fill(Math.round(TALL / STEP)) // outdoors is as good as a wall
  const cells = (ax, ay, bx, by, visit) => {
    for (let j = Math.max(0, Math.floor((ay - y0) / CELL)); j <= Math.min(ny - 1, Math.floor((by - y0) / CELL)); j++)
      for (let i = Math.max(0, Math.floor((ax - x0) / CELL)); i <= Math.min(nx - 1, Math.floor((bx - x0) / CELL)); i++)
        visit(j * nx + i, x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL)
  }
  /** Raise everything under a turned rectangle to what `z` says for a point in the rectangle's own axes. */
  const raise = (x, y, angle, z, a, b, r = Math.hypot(a, b)) => {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    cells(x - r, y - r, x + r, y + r, (k, px, py) => {
      const u = (px - x) * c + (py - y) * s,
        v = (py - y) * c - (px - x) * s
      if (Math.abs(u) <= a && Math.abs(v) <= b) high[k] = Math.max(high[k], Math.round(Math.min(TALL, z(u, v)) / STEP))
    })
  }
  for (const { rects } of flat.rooms)
    for (const [a, b, c, d] of rects)
      cells(a, b, c, d, (k, x, y) => {
        if (x >= a && x <= c && y >= b && y <= d) high[k] = 0
      })
  const { walls, glass, doors } = wallPieces(flat)
  for (const p of [...walls, ...glass, ...doors.filter((q) => q.kind === 'entry')])
    if (p.y0 < TALL) raise(p.x, p.y, p.angle, () => p.y1, p.len / 2, p.t / 2)
  for (const f of flat.furniture) {
    if (f.low === 'flat') continue
    const parts = tops(f),
      [a, b] = f.size.map((v) => v / 2),
      z = (u, v) => heightAt(parts, u, v)
    raise(
      ...f.at,
      (f.rot * Math.PI) / 180,
      f.low === 'round' ? (u, v) => (Math.hypot(u, v) <= a ? z(u, v) : 0) : z,
      a,
      b
    )
  }
  return { cell: CELL, step: STEP, x0, y0, nx, ny, heights: high }
}

// ---------- names ----------
/** Small letters without Polish marks, for comparing words. */
export const plain = (s) =>
  s
    .toLowerCase()
    .replaceAll('ł', 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
// Polish says "w kuchni", not "w kuchnia". Rooms usually have one of these names; any other is put in brackets as it is.
const IN = {
  salon: 'salonie',
  sypialnia: 'sypialni',
  kuchnia: 'kuchni',
  jadalnia: 'jadalni',
  łazienka: 'łazience',
  gabinet: 'gabinecie',
  biuro: 'biurze',
  pracownia: 'pracowni',
  hol: 'holu',
  przedpokój: 'przedpokoju',
  korytarz: 'korytarzu',
  garderoba: 'garderobie',
  pokój: 'pokoju',
  pralnia: 'pralni',
  spiżarnia: 'spiżarni',
  toaleta: 'toalecie',
  studio: 'studiu',
  antresola: 'antresoli',
  loft: 'lofcie'
}
const NOUNS =
  /(room|kitchen|study|hall|hallway|corridor|office|wardrobe|loft|studio|nursery|pantry|lounge|mezzanine|toilet|entry|space|area)$/

/** "Living room with kitchen" is a mouthful: the first half will do. */
const half = (name) => name.trim().replace(/ (with|and|z|ze|i) .*/i, '')

/** "in the study", "w gabinecie": how to say that something is in a room. `n` tells apart rooms of the same name. */
function inRoom(name, n = 0) {
  const en = half(label(name, 'en')),
    pl = half(label(name, 'pl')),
    low = en.toLowerCase(),
    words = pl.toLowerCase().split(/\s+/),
    noun = words.findIndex((w) => IN[w])
  const bent = words.map((w, i) => {
    if (i === noun) return IN[w]
    const woman = words[noun]?.endsWith('a')
    if (i < noun + 2 && woman && /[^aeiouy]a$/.test(w)) return w.replace(/a$/, /[kg]a$/.test(w) ? 'iej' : 'ej')
    if (i < noun + 2 && !woman && /[ncłw]y$/.test(w)) return w + 'm'
    return w
  })
  const own = /^(?!children|kid|teen|guest|parent|baby)\w+['’]s /.test(low)
  return {
    en: !NOUNS.test(low) ? `(${en}${n ? ` ${n}` : ''})` : `in ${own ? en : n ? low : `the ${low}`}${n ? ` ${n}` : ''}`,
    pl: noun < 0 || noun > 1 ? `(${pl}${n ? ` ${n}` : ''})` : `w ${bent.join(' ')}${n ? ` nr ${n}` : ''}`
  }
}
/** Beginnings of the words in a room's name, short enough to fit all Polish endings, and its number if it has one. */
const stems = (name, n) => [
  ...new Set(
    ['en', 'pl']
      .flatMap((l) => plain(half(label(name, l))).split(/[^a-z0-9]+/))
      .filter((w) => w.length > 2 && !/^(room|pokoj|with|and|the|dla)$/.test(w))
      .map((w) => w.slice(0, Math.max(3, Math.min(w.length - 1, 6))))
  ),
  ...(n ? [String(n)] : [])
]

const forms = ([name, at, to, from], where = '') => ({
  name: name + where,
  at: `na ${at}${where}`,
  to: `na ${to}${where}`,
  from: `${/^st/.test(from) ? 'ze' : 'z'} ${from}${where}`
})
const english = (noun, where = '') => ({
  name: noun + where,
  at: `on the ${noun}${where}`,
  to: `to the ${noun}${where}`,
  from: `from the ${noun}${where}`
})
const FLOOR = {
  basket: {
    match: ['kosz', 'basket'],
    holds: ['ball'],
    en: { name: 'toy basket', at: 'in the basket', to: 'to the basket', from: 'from the basket' },
    pl: { name: 'kosz na zabawki', at: 'w koszu', to: 'do kosza', from: 'z kosza' }
  },
  plant: {
    match: ['roslin', 'kwiat', 'plant', 'flower'],
    holds: ['can'],
    en: { name: 'floor by the plant', at: 'by the plant', to: 'to the plant', from: 'from beside the plant' },
    pl: { name: 'miejsce przy roślinie', at: 'przy roślinie', to: 'przy roślinie', from: 'spod rośliny' }
  },
  floor: {
    match: ['podlog', 'floor', 'ground'],
    holds: ['ball'],
    en: { name: 'floor', at: 'on the floor', to: 'to the floor', from: 'from the floor' },
    pl: { name: 'podłoga', at: 'na podłodze', to: 'na podłogę', from: 'z podłogi' }
  }
}

// ---------- the home ----------
const away = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)
/** Points from a to b, evenly spread and at least ROOM apart; one in the middle when there is no space for two. */
const along = (a, b) => {
  const n = Math.max(0, Math.floor((b - a) / ROOM + 1e-6))
  return n ? Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n) : [(a + b) / 2]
}
/** Up to `most` points of a list, as far from each other as they can be; `out` holds those already taken. */
function spread(list, most, out = []) {
  const left = [...list],
    far = (p) => Math.min(9, ...out.map((q) => away(p, q)))
  while (left.length && out.length < most) {
    const best = left.reduce((p, q) => (far(q) - q.cost * 0.1 > far(p) - p.cost * 0.1 ? q : p))
    left.splice(left.indexOf(best), 1)
    out.push(best)
  }
  return out
}

/** Where people on the chairs around a table eat, in its own axes: a bowl in front of each and a mug on either side. */
function laid(table, furniture) {
  const [a, b] = table.size.map((v) => v / 2 - EDGE),
    t = (table.rot * Math.PI) / 180,
    hold = (v, m) => Math.max(-m, Math.min(m, v)),
    out = []
  for (const f of furniture) {
    if (!['chair', 'officeChair', 'armchair'].includes(f.type)) continue
    const dx = f.at[0] - table.at[0],
      dy = f.at[1] - table.at[1],
      u = dx * Math.cos(t) + dy * Math.sin(t),
      v = dy * Math.cos(t) - dx * Math.sin(t),
      [pu, pv] = [Math.abs(u) - a, Math.abs(v) - b]
    if (Math.max(pu, pv) > 0.65 || Math.max(pu, pv) < 0) continue
    // [along the edge, inwards] for a chair at the long or at the short side
    const at =
      pv > pu ? (l, i) => [hold(u + l, a), Math.sign(v) * (b - i)] : (l, i) => [Math.sign(u) * (a - i), hold(v + l, b)]
    out.push({ bowl: at(0, 0), mugs: [at(0.18, 0.17), at(-0.18, 0.17)] })
  }
  return out
}

/** Two patches of a surface to wipe, as far apart as it allows, or one on a small surface. */
function circles(f, on) {
  const [a, b] = f.size.map((v) => v / 2 - WIPE - 0.075),
    fit = []
  if (Math.min(a, b) < 0) return []
  for (let i = -4; i <= 4; i++)
    for (let j = -2; j <= 2; j++) {
      const s = on(f, [(a * i) / 4, (b * j) / 2], 0.2, WIPE)
      if (s) fit.push(s)
    }
  return spread(fit, 2).filter((s, i, [first]) => !i || away(s, first) > 0.45)
}

/** Two bowls with a mug beside each, on a table with chairs if there is one: { place, slots } or null. */
function setting(tables) {
  for (const { p, slots, sets } of tables
    .filter(({ p }) => ['table', 'coffee', 'island'].includes(p.kind))
    .sort((a, b) => rank(a.p.kind) - rank(b.p.kind))) {
    const pairs = sets.map((q) => q.map((s) => slots.indexOf(s))),
      left = slots.map((_, i) => i).filter((i) => !pairs.flat().includes(i))
    while (pairs.length < 2 && left.length > 1) {
      // No chairs to go by: the two free spots that are closest to each other make a place.
      let best = null
      for (const i of left)
        for (const j of left)
          if (i < j && (!best || away(slots[i], slots[j]) < best.d)) best = { d: away(slots[i], slots[j]), i, j }
      if (best.d > 0.5) break
      pairs.push([best.i, best.j])
      left.splice(left.indexOf(best.i), 1)
      left.splice(left.indexOf(best.j), 1)
    }
    if (!pairs.length) continue
    const [[bowl, mug], [dish, cup] = []] = pairs
    return { place: p.id, slots: { mug, bowl, ...(dish === undefined ? {} : { cup, dish }) } }
  }
  return null
}

/** Where to wait for work: in the biggest room it can walk through, near a wall, facing the longest view. */
function begin(flat, ground) {
  const { g, clear, free } = ground,
    sizes = flat.rooms.map((r) => r.rects.reduce((m, [a, b, c, d]) => m + (c - a) * (d - b), 0)),
    most = Math.max(...sizes)
  let best = null
  for (let c = 0; c < g.n; c++) {
    if (!free[c]) continue
    const x = g.x(c),
      y = g.y(c),
      score =
        Math.min(clear[c], 0.5) * 2 - Math.max(0, clear[c] - 0.55) * 0.5 + (sizes[roomAt(flat.rooms, x, y)] || 0) / most
    if (!best || score > best.score) best = { score, x, y }
  }
  if (!best) return null
  let far = 0
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * 2 * Math.PI,
      l = [-0.25, 0, 0.25].reduce((m, d) => m + ground.view(best.x, best.y, a + d, 5), 0)
    if (l > far + 1e-6) {
      far = l
      best.th = a
    }
  }
  return best
}

/**
 * @param flat a plan after expand()
 * @returns [map, data], what Home takes, or null when there is no floor a body could stand on. `data` has
 *   start   { at, heading }
 *   rooms   [{ match }], numbered like the plan's
 *   places  [{ id, room, soft, holds, r, match, area, en, pl, h, slots: [[x, y]] }], the most useful first; `r` is the radius of
 *           what stands there on the floor, in the way of the feet
 *   spots   { tap: { at, h, from }, pour: [{ at, h, near, far }], wipe: [{ place, at, h, round }] }
 *   homes   { item: [place, slot] } for every thing this flat has
 *   seats   { place, slots: { item: slot } } or null: how the table is set
 */
export function homeFrom(flat) {
  const map = heights(flat)
  let ground = new Ground(map).walk()
  const start = begin(flat, ground)
  if (!start) return null
  const names = flat.rooms.map((r) => label(r.name)),
    twin = names.map((n, i) =>
      names.indexOf(n) === names.lastIndexOf(n) ? 0 : names.slice(0, i + 1).filter((m) => m === n).length
    ),
    rooms = flat.rooms.map((r, i) => ({ match: stems(r.name, twin[i]) })),
    standing = [] // everything that has to stay within reach when more things are put on the floor

  /** Is the surface at height h all around a point? */
  const level = (x, y, h, r) => {
    for (let k = 0; k <= 16; k++) {
      const a = (k / 8) * Math.PI,
        l = k && r / (1 + (k > 8))
      if (Math.abs(ground.height(x + Math.cos(a) * l, y + Math.sin(a) * l) - h) > 0.012) return false
    }
    return true
  }
  /** A spot on a piece of furniture, given in its own axes, or null when it is taken or out of reach. */
  const on = (f, at, r, round = 0) => {
    const [x, y] = put(f, at),
      spot = { x, y, h: surface(f), round },
      stand = level(x, y, spot.h, r) && ground.stand(spot)
    return stand ? { ...spot, cost: stand.cost } : null
  }
  /** Spots all over a piece: in rows, evenly spread over every stretch that is free. */
  const rows = (f) => {
    const [a, b] = f.size.map((v) => v / 2),
      out = []
    if (f.type === 'tv') return [-1, 1].map((s) => on(f, [s * (a / 2 + Math.min(1.35, a * 1.56) / 4), 0.02], 0.095))
    if (f.type === 'nightstand') return [on(f, [a * 0.33, b * 0.33], 0.1)]
    for (const v of along(EDGE - b, b - EDGE)) {
      let from = null
      for (let u = EDGE - a; u < a - EDGE + 0.021; u += 0.02) {
        const free = u <= a - EDGE + 0.001 && level(...put(f, [u, v]), surface(f), 0.11)
        if (free) from ??= u
        if (free || from === null) continue
        for (const q of along(from, u - 0.02)) out.push(on(f, [q, v], 0.11))
        from = null
      }
    }
    return out
  }

  // Places on furniture. Two of the same kind in one room are one place; in different rooms the room tells them apart.
  const places = [],
    tables = []
  for (const [kind, k] of Object.entries(KINDS)) {
    const byRoom = new Map()
    for (const f of flat.furniture)
      if (k.types.includes(f.type)) {
        const r = roomAt(flat.rooms, ...f.at)
        byRoom.set(r, [...(byRoom.get(r) || []), f])
      }
    const found = [...byRoom]
      .map(([room, pieces]) => {
        const slots = [],
          dabs = [],
          sets = []
        for (const f of pieces.slice(0, 4)) {
          const taken = []
          for (const q of kind === 'table' ? laid(f, flat.furniture) : []) {
            const bowl = on(f, q.bowl, 0.09),
              mug = q.mugs.map((m) => on(f, m, 0.09)).find((m) => m && taken.every((p) => away(p, m) > 0.2))
            if (!bowl || !mug || taken.some((p) => away(p, bowl) < 0.2) || sets.length > 1) continue
            taken.push(bowl, mug)
            sets.push([bowl, mug])
          }
          const grid = rows(f).filter((q) => q && taken.every((p) => away(p, q) >= ROOM - 0.04))
          slots.push(...spread(grid, k.most, taken))
          if (!k.soft) dabs.push(...circles(f, on))
        }
        return { room, slots, dabs, sets }
      })
      .filter((p) => p.slots.length)
      .sort((p, q) => q.slots.length - p.slots.length)
    found.forEach(({ room, slots, dabs, sets }, i) => {
      const where = found.length > 1 && flat.rooms[room] ? inRoom(flat.rooms[room].name, twin[room]) : null,
        p = {
          id: kind + (i ? i + 1 : ''),
          kind,
          room,
          h: slots[0].h,
          soft: k.soft,
          match: k.match,
          area: k.area,
          en: english(k.en, where ? ` ${where.en}` : ''),
          pl: forms(k.pl, where ? ` ${where.pl}` : ''),
          slots: slots.map((s) => [s.x, s.y])
        }
      places.push(p)
      tables.push({ p, slots, dabs, sets })
      standing.push(...slots, ...dabs)
    })
  }

  // How the table is set for two: in front of the chairs if there are any, else wherever four things can stand in pairs.
  let seats = setting(tables)

  // Water: under the tap and over the plants.
  const wet = flat.furniture.map(tapOf).filter(Boolean),
    tap = wet.sort((a, b) => a.rank - b.rank).find((t) => ground.stand({ x: t.at[0], y: t.at[1], h: t.h })),
    pots = flat.furniture
      .filter((f) => f.type === 'plant')
      .map((f) => ({ x: f.at[0], y: f.at[1], h: soil(f), ...POUR }))
      .filter((s) => ground.stand(s))
      .slice(0, 3)
  if (tap) standing.push({ x: tap.at[0], y: tap.at[1], h: tap.h })
  standing.push(...pots)

  // Things on the floor get the best spot that leaves a way past them and to everything else.
  const doors = flat.walls.flatMap((w) => {
    const [ax, ay] = w.from,
      l = Math.hypot(w.to[0] - ax, w.to[1] - ay)
    return w.openings
      .filter((o) => o.kind !== 'window')
      .map((o) => {
        const k = (o.at + o.w / 2) / l
        return { x: ax + (w.to[0] - ax) * k, y: ay + (w.to[1] - ay) * k, r: o.w / 2 + 0.45 }
      })
  })
  const floorSpot = (r, h, list, score) => {
    const fit = []
    for (const q of list) {
      const gap = ground.clearance(q.x, q.y)
      if (gap < r || doors.some((d) => away(d, q) < d.r) || away(start, q) < 0.75) continue
      fit.push({ ...q, h, score: score(q, gap) })
    }
    fit.sort((a, b) => b.score - a.score)
    for (const q of fit.slice(0, 12)) {
      const next = ground.with({ ...q, r }).walk(start.x, start.y)
      if (!next.stand(q) || !standing.every((s) => next.stand(s))) continue
      if (ground.size - next.size > ((r + 0.4) ** 2 * Math.PI) / 0.0025) continue // it would close a passage
      ground = next
      standing.push(q)
      return q
    }
    return null
  }
  const floor = []
  for (let j = 0; j < ground.g.ny; j += 3)
    for (let i = 0; i < ground.g.nx; i += 3) {
      const c = j * ground.g.nx + i,
        x = ground.g.x(c),
        y = ground.g.y(c),
        room = roomAt(flat.rooms, x, y)
      if (room < 0 || ground.clearance(x, y) < 0.07) continue
      const wall = Math.max(...flat.rooms[room].rects.map(([a, b, c, d]) => Math.min(x - a, c - x, y - b, d - y)))
      floor.push({ x, y, room, wall })
    }
  const stand = (id, r, spots) => {
    if (spots.length) places.push({ id, kind: id, h: spots[0].h, r, ...FLOOR[id], slots: spots.map((s) => [s.x, s.y]) })
  }
  const lived = roomAt(flat.rooms, start.x, start.y),
    basket = floorSpot(
      0.21,
      FLOORING + 0.03,
      floor,
      (q, gap) => (q.room === lived) * 0.5 - q.wall - Math.abs(gap - 0.23) - away(q, start) * 0.02
    )
  let can = null
  if (tap)
    for (const p of pots) {
      const near = []
      for (let k = 0; k < 24; k++)
        for (const l of [0.33, 0.38, 0.43])
          near.push({ x: p.x + Math.cos((k / 12) * Math.PI) * l, y: p.y + Math.sin((k / 12) * Math.PI) * l, l })
      if ((can = floorSpot(0.12, FLOORING, near, (q, gap) => Math.min(gap, 0.3) - q.l))) break
    }
  stand('basket', 0.2, basket ? [basket] : [])
  stand('plant', 0.12, can ? [can] : [])
  const loose = []
  for (let k = 0; basket && k < 4; k++) {
    const s = floorSpot(
      0.07,
      FLOORING,
      floor.filter((q) => loose.every((p) => p.room !== q.room && away(p, q) > 1.2) && away(basket, q) > 0.8),
      (q, gap) => -Math.abs(gap - 0.3) + (q.room === lived) * 0.2 + ((q.x * 7.3 + q.y * 3.1) % 1) * 0.1
    )
    if (s) loose.push(s)
  }
  stand('floor', 0.07, loose)

  // Every thing gets a home of its own. A small flat has fewer things: at most as many as there are free spots to leave them on.
  const homes = {},
    used = new Set(seats ? Object.values(seats.slots).map((i) => `${seats.place}:${i}`) : []),
    count = (id) => Object.values(homes).filter(([p]) => p === id).length,
    room = tables.reduce((n, t) => n + t.slots.length, 0)
  const settle = (item, crowd) => {
    for (const kind of BELONGS[item])
      for (const { p } of tables) {
        if (p.kind !== kind || (rank(kind) < 3 && count(p.id) >= crowd)) continue
        const i = p.slots.findIndex((_, n) => !used.has(`${p.id}:${n}`))
        if (i < 0) continue
        used.add(`${p.id}:${i}`)
        homes[item] = [p.id, i]
        return true
      }
    return false
  }
  for (const item of Object.keys(BELONGS)) {
    if (Object.keys(homes).length >= Math.floor(room / 2)) break
    if (!settle(item, 1)) settle(item, 9)
  }
  if (basket && (loose.length || places.some((p) => p.soft))) homes.ball = ['basket', 0]
  if (can) homes.can = ['plant', 0]
  if (seats) {
    for (const item of Object.keys(seats.slots)) if (!homes[item]) delete seats.slots[item]
    if (!homes.mug || !homes.bowl) seats = null
  }

  // A surface can be wiped when it is not where half the kitchen lives.
  const wipe = !homes.cloth
    ? []
    : tables
        .filter(({ p }) => count(p.id) < 2)
        .sort((a, b) => rank(a.p.kind) - rank(b.p.kind))
        .flatMap(({ p, dabs }) => dabs.map((s) => ({ place: p.id, at: [s.x, s.y], h: s.h, round: WIPE })))
  const spots = {
    tap: can ? { at: tap.at, h: tap.h, from: tap.from } : null,
    pour: can ? pots.map(({ x, y, ...s }) => ({ at: [x, y], ...s })) : [],
    wipe
  }
  return [
    map,
    { start: { at: [start.x, start.y], heading: (start.th * 180) / Math.PI }, rooms, places, spots, homes, seats }
  ]
}
