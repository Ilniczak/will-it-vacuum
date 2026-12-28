// The furniture, cut out of paper, wood and cloth. Sizes, legs and the gap underneath come from the catalogue (src/plan/furniture.js),
// so what you see is what the robot meets. In a piece's own axes x runs along it, y is up and the back is at -z.
import { CLOTH, EDGE, GLOW, PAPER, WOOD, dice, pose } from './kit.js'
import { FURNITURE } from '../plan/furniture.js'
import { leaning } from './house.js'

const WHITE = [0xf3eee5, PAPER],
  SHELL = [0xe3dccf, PAPER], // one step darker than white: insides and gaps between fronts
  GAP = [0x9c958a, PAPER],
  OAK = [0xd9b182, WOOD],
  LINEN = [0xf4f0e8, CLOTH],
  SAND = [0xd3c6b1, CLOTH],
  SAGE = [0x9aa88f, CLOTH],
  CLAY = [0xc08066, CLOTH],
  OCHRE = [0xc9ab74, CLOTH],
  SLATE = [0x7f8f97, CLOTH],
  STEEL = [0xc3c5c0, PAPER],
  INK = [0x3a403d, PAPER],
  GREENS = [0x7f9468, 0x6f8760, 0x8fa277, 0x64795a].map((c) => [c, PAPER]),
  SPINES = [0xf1ebdf, 0xe7dfd0, 0xd8cbb6, 0xc08066, 0x9aa88f, 0x7f8f97, 0xcfa866, 0x5c6663, 0xf1ebdf, 0xb9a88e].map(
    (c) => [c, PAPER]
  ),
  CLOTHES = [0xf1ebdf, 0xd8cbb6, 0xc08066, 0x9aa88f, 0x7f8f97, 0x5f6f7a, 0xe7dfd0, 0xcfa866].map((c) => [c, EDGE]),
  FOOD = [0xd98a4e, 0x8fa277, 0xf1ebdf, 0xc9604a, 0xe3c471, 0xb9cbd0].map((c) => [c, EDGE])

const TALL = 1.5 // what is higher than this hides something, so it sinks out of the way
const both = [-1, 1],
  times = (n, f) => Array.from({ length: n }, (_, i) => f(i)),
  tinted = (p, look) => (p.color ? [calm(p.color), look[1]] : look)

// Any colour may come with a plan; a little warm grey in it keeps the model in one family.
const calm = (color) =>
  [1, 3, 5].reduce(
    (c, at, i) => (c << 8) | Math.round(parseInt(color.slice(at, at + 2), 16) * 0.84 + [178, 170, 158][i] * 0.16),
    0
  )

function legs(k, p, look, top = p.under) {
  const [r, inset] = p.leg || [0.025, 0.05],
    [w, d] = p.size
  for (const i of both)
    for (const j of both) {
      const x = i * (w / 2 - inset),
        z = j * (d / 2 - inset)
      k.rod([x, 0, z], [x, top, z], r * 0.8, look, { r2: r, n: 10 })
    }
}

// Doors or drawers across the front of a box: `rows` from the bottom up, each a share of the height and how many next to each other.
// `free` is a column that is left open for something else.
function fronts(k, { w, z, y0, y1, rows, look, grip = 'bar', gap = 0.007, free }) {
  const total = rows.reduce((s, [share]) => s + share, 0)
  let y = y0
  for (const [share, n, own = look, hold = grip] of rows) {
    const h = ((y1 - y0) * share) / total,
      step = w / n
    times(n, (i) => {
      if (i === free) return
      const x = -w / 2 + step * (i + 0.5)
      k.box(x, y + gap / 2, z + 0.009, step - gap, h - gap, 0.018, own, { r: 0.003, skip: 'z', detail: 0.8 })
      if (hold === 'bar') k.box(x, y + h - 0.06, z + 0.03, Math.min(0.16, step * 0.4), 0.012, 0.014, INK, { skip: '' })
      if (hold === 'knob') k.box(x, y + h / 2 - 0.014, z + 0.028, 0.028, 0.028, 0.022, OAK, { r: 0.008, skip: 'z' })
      if (hold === 'side') {
        const s = n % 2 && i === n - 1 ? -1 : i % 2 ? -1 : 1 // doors open in pairs, so handles meet in the middle
        k.box(x + s * (step / 2 - 0.045), y + h * 0.42, z + 0.03, 0.014, h * 0.16, 0.014, INK, { skip: '' })
      }
    })
    y += h
  }
}

// The body of a thing that may be cut open: a back, sides and walls between its bays, a floor and a lid.
function shell(k, p, { bays, T, bay, deep, look, plinth, back = 0.02 }) {
  const [w, d] = p.size,
    z = -d / 2 + deep / 2
  k.box(0, 0, -0.012, w - 0.02, plinth, d - 0.024, GAP, { detail: 0.5 })
  k.box(0, plinth, z, w - 2 * T, 0.02, deep, look, { skip: 'xX', detail: 0.6 })
  k.box(0, plinth, -d / 2 + back / 2, w - 2 * T, p.h - plinth - T, back, look, { skip: 'xXy', detail: 0.6 })
  times(bays + 1, (i) =>
    k.box(-w / 2 + T / 2 + i * bay, plinth, z, T, p.h - plinth - (i % bays ? T : 0), deep, look, {
      skip: '',
      detail: 0.8
    })
  )
  k.box(0, p.h - T, z, w - 2 * T, T, deep, look, { skip: 'xX' })
}

// A cupboard: a body on a set-back plinth, with a front.
function cupboard(k, p, { rows, look = WHITE, body = SHELL, top = p.h, grip, plinth = 0.07, open = false, free }) {
  const [w, d] = p.size
  k.box(0, 0, -0.012, w - 0.02, plinth, d - 0.024, GAP, { detail: 0.5 })
  k.box(0, plinth, -0.009, w, top - plinth, d - 0.018, body, { skip: open ? 'Y' : '', r: open ? 0 : 0.004 })
  k.box(0, plinth, d / 2 - 0.02, w - 0.012, top - plinth - 0.006, 0.006, GAP, {
    skip: 'xXyYz',
    detail: 0.4
  })
  fronts(k, { w: w - 0.008, z: d / 2 - 0.018, y0: plinth, y1: top - 0.004, rows, look, grip, free })
}

const pillow = (k, w, d, h, look) =>
  k.round(
    [
      [0, w * 0.4, d * 0.36],
      [h * 0.22, w * 0.485, d * 0.47],
      [h * 0.5, w * 0.5, d * 0.5],
      [h * 0.78, w * 0.44, d * 0.42],
      [h * 0.95, w * 0.26, d * 0.23],
      [h, 0, 0]
    ],
    look,
    { square: 3.4, n: 24 }
  )

// A hollow with a rounded floor and a rim wide enough to hide the corners of the hole it hangs in: sinks, basins.
const bowl = (k, x, y, z, w, d, deep, look) =>
  k.round(
    [
      [y - 0.004, w * 0.57, d * 0.57],
      [y, w * 0.565, d * 0.565],
      [y, w / 2, d / 2],
      [y - deep * 0.75, w / 2 - 0.012, d / 2 - 0.012],
      [y - deep * 0.95, w / 2 - 0.035, d / 2 - 0.035],
      [y - deep, w / 2 - 0.07, d / 2 - 0.07],
      [y - deep - 0.004, 0, 0]
    ],
    look,
    { square: 6, n: 28, x, z }
  )

function tap(k, x, y, z, reach, look = STEEL) {
  k.rod([x, y, z], [x, y + 0.2, z], 0.013, look)
  k.rod([x, y + 0.2, z], [x, y + 0.215, z + reach], 0.011, look)
  k.rod([x, y + 0.213, z + reach], [x, y + 0.185, z + reach], 0.011, look)
  k.box(x + 0.045, y, z, 0.022, 0.045, 0.022, look, { r: 0.004 })
}

// A slab with a rectangular hole [x0, x1, z0, z1] in it.
function slabWithHole(k, y, w, h, d, [x0, x1, z0, z1], look) {
  const put = (a, b, c, e, skip) => k.box((a + b) / 2, y, (c + e) / 2, b - a, h, e - c, look, { skip })
  put(-w / 2, x0, -d / 2, d / 2, 'y')
  put(x1, w / 2, -d / 2, d / 2, 'y')
  put(x0, x1, -d / 2, z0, 'yxX')
  put(x0, x1, z1, d / 2, 'yxX')
}

function sofa(k, p, cloth, pillows) {
  const [w, d] = p.size,
    seat = Math.max(p.top, p.under + 0.16),
    low = seat - 0.14,
    A = Math.min(0.17, w * 0.18),
    B = Math.min(0.2, d * 0.26),
    look = tinted(p, cloth),
    n = Math.max(1, Math.round((w - 2 * A) / 0.72)),
    each = (w - 2 * A) / n
  legs(k, p, OAK, p.under + 0.02)
  k.box(0, p.under, 0, w - 2 * A + 0.05, low - p.under, d - 0.01, look, { r: 0.02, skip: '' })
  for (const s of both) k.box(s * (w / 2 - A / 2), p.under, 0, A, seat + 0.17 - p.under, d, look, { r: 0.05, skip: '' })
  k.box(0, p.under, -d / 2 + B / 2, w - 2 * A + 0.04, p.h - p.under, B, look, { r: 0.05, skip: 'y' })
  times(n, (i) => {
    const x = -w / 2 + A + each * (i + 0.5)
    k.box(x, low, B / 2 + 0.005, each - 0.008, seat - low, d - B, look, { r: 0.035, skip: 'yz' })
    k.in(pose(x, seat - 0.01, -d / 2 + B + 0.09, { lean: -0.2 }), () =>
      k.box(0, 0, 0, each - 0.02, p.h - seat + 0.02, 0.14, look, { r: 0.055, skip: 'y' })
    )
  })
  pillows.forEach(([side, own, size = 0.42], i) =>
    k.in(
      pose(side * (w / 2 - A - 0.2 - i * 0.02), seat + size / 2 - 0.02, -d / 2 + B + 0.21, {
        lean: Math.PI / 2 - 0.42,
        turn: -side * 0.25
      }),
      () => pillow(k, size, size, 0.13, own)
    )
  )
}

function bed(k, p, blanket, throwOver) {
  const [w, d] = p.size,
    top = Math.max(p.top, p.under + 0.2),
    frame = Math.max(p.under + 0.08, top - 0.22),
    n = w > 1.25 ? 2 : 1,
    pw = Math.min(0.72, (w - 0.12) / n)
  legs(k, p, OAK, p.under + 0.02)
  k.box(0, p.under, 0.02, w, frame - p.under, d - 0.04, OAK, { r: 0.008, skip: '' })
  k.box(0, p.under, -d / 2 + 0.03, w, p.h - p.under, 0.06, OAK, { r: 0.012, skip: '' })
  k.box(0, frame, 0.025, w - 0.05, top - frame, d - 0.1, LINEN, { r: 0.05, skip: 'y' })
  times(n, (i) =>
    k.in(pose((i - (n - 1) / 2) * (w / n - 0.02), top - 0.015, -d / 2 + 0.33, { lean: 0.12 }), () =>
      pillow(k, pw, 0.44, 0.15, LINEN)
    )
  )
  const z0 = -d / 2 + 0.62,
    long = d / 2 - 0.02 - z0
  k.box(0, frame + 0.02, z0 + long / 2, w - 0.01, top - frame + 0.025, long, tinted(p, blanket), {
    r: 0.045,
    skip: 'y'
  })
  k.box(0, frame + 0.03, z0 + 0.13, w - 0.004, top - frame + 0.032, 0.26, LINEN, { r: 0.03, skip: 'y' })
  k.box(0, frame + 0.015, d / 2 - 0.42, w + 0.004, top - frame + 0.045, 0.42, throwOver, { r: 0.03, skip: 'y' })
}

function table(k, p, look = OAK, thick = 0.03) {
  const [w, d] = p.size,
    [, inset] = p.leg || [0, 0.05],
    under = Math.min(p.under, p.h - thick)
  k.box(0, p.h - thick, 0, w, thick, d, look, { r: 0.008, skip: '' })
  k.box(0, under, 0, w - 2 * inset, p.h - thick - under, d - 2 * inset, look, { skip: 'Y' })
  legs(k, p, look, p.h - thick)
}

function books(k, x0, x1, y, z, room, rnd) {
  let x = x0
  while (x < x1 - 0.05) {
    if (rnd() < 0.09) {
      x += 0.05 + rnd() * 0.16
      continue
    }
    const t = 0.02 + rnd() * 0.032,
      h = Math.min(room, 0.19 + rnd() * 0.1),
      deep = 0.15 + rnd() * 0.05
    if (x + t > x1) return
    k.box(x + t / 2, y, z - deep / 2 - rnd() * 0.012, t - 0.0015, h, deep, SPINES[Math.floor(rnd() * SPINES.length)], {
      skip: 'yz'
    })
    x += t
  }
}

// A leaf on its stalk: a narrow sheet that rises, spreads and hangs over.
function leaf(k, from, turn, lift, long, wide, look) {
  const rows = [0, 0.16, 0.36, 0.58, 0.8, 1],
    broad = [0.02, 0.5, 0.95, 1, 0.62, 0.02]
  k.in(pose(...from, { turn }), () =>
    k.sheet(
      [0, 0.5, 1],
      rows,
      (u, v) => {
        const a = lift - v * 1.15,
          s = (0.5 - u) * wide * broad[rows.indexOf(v)]
        return [s, Math.sin(a) * v * long + Math.abs(s) * 0.35, Math.cos(a) * v * long]
      },
      look,
      { size: [wide, long], detail: 0.5 }
    )
  )
}

const SHAPES = {
  sofa: (k, p) =>
    sofa(k, p, SAND, [
      [-1, CLAY],
      [1, LINEN]
    ]),
  loveseat: (k, p) => sofa(k, p, SAGE, [[1, LINEN, 0.38]]),
  armchair: (k, p) => sofa(k, p, OCHRE, []),
  coffeeTable: (k, p) => table(k, p, OAK, 0.03),

  tv(k, p) {
    const [w, d] = p.size,
      wide = Math.min(1.35, w * 0.78),
      tall = Math.min(wide * 0.57, p.h - p.top - 0.06)
    cupboard(k, p, { rows: [[1, Math.max(1, Math.round(w / 0.6))]], top: p.top - 0.025, grip: 'none', body: SHELL })
    k.box(0, p.top - 0.025, 0, w, 0.025, d, OAK, { r: 0.004 })
    k.box(0, p.top, -0.02, wide * 0.3, 0.012, Math.min(0.2, d * 0.6), INK, { r: 0.004 })
    k.box(0, p.top + 0.01, -0.03, 0.05, 0.06, 0.02, INK)
    k.box(0, p.h - tall, -0.03, wide, tall, 0.035, INK, { r: 0.006, skip: '' })
    k.box(0, p.h - tall + 0.012, -0.011, wide - 0.024, tall - 0.024, 0.004, [0x59645f, PAPER], { skip: 'xXyYz' })
  },

  bookshelf(k, p) {
    const [w, d] = p.size,
      bays = Math.max(1, Math.round(w / 0.8)),
      rows = Math.max(1, Math.round((p.h - 0.12) / 0.37)),
      T = 0.024,
      bay = (w - T) / bays,
      row = (p.h - 0.06 - T) / rows
    k.box(0, 0, 0, w - 0.02, 0.06, d - 0.03, GAP)
    k.box(0, 0.06, -d / 2 + 0.006, w, p.h - 0.06, 0.012, SHELL, { skip: '' })
    times(bays + 1, (i) => k.box(-w / 2 + T / 2 + i * bay, 0.06, 0, T, p.h - 0.06, d, OAK, { skip: '' }))
    times(rows + 1, (j) =>
      times(bays, (i) =>
        k.box(-w / 2 + T / 2 + (i + 0.5) * bay, 0.06 + j * row, 0, bay - T, T, d - 0.01, OAK, { skip: 'xX' })
      )
    )
    times(rows, (j) =>
      times(bays, (i) => {
        const x0 = -w / 2 + T + i * bay + 0.008,
          x1 = x0 + bay - T - 0.016,
          y = 0.06 + j * row + T,
          room = row - T - 0.02,
          what = k.rnd()
        if (what < 0.14) {
          // a box instead of books
          k.box(
            (x0 + x1) / 2,
            y,
            0.01,
            (x1 - x0) * 0.8,
            room * 0.72,
            d * 0.7,
            [SAGE, SAND, CLAY][Math.floor(k.rnd() * 3)],
            { r: 0.008 }
          )
        } else if (what < 0.26) {
          books(k, x0, x0 + (x1 - x0) * 0.45, y, d / 2 - 0.03, room, k.rnd)
          const r = Math.min(0.07, room * 0.3)
          k.round(
            [
              [y, r * 0.6, r * 0.6],
              [y + r * 1.1, r, r],
              [y + r * 2, r * 0.45, r * 0.45],
              [y + r * 2.5, r * 0.55, r * 0.55]
            ],
            k.rnd() > 0.5 ? WHITE : [0x8f9d95, PAPER],
            { x: x0 + (x1 - x0) * 0.74, n: 16 }
          )
        } else books(k, x0, x1, y, d / 2 - 0.03, room, k.rnd)
      })
    )
  },

  rug(k, p) {
    const [w, d] = p.size,
      main = tinted(p, CLAY),
      pale = [0xe9dfcf, CLOTH],
      b = Math.min(0.09, w * 0.1, d * 0.1),
      y = 0.012,
      X = [-w / 2, -w / 2 + b, w / 2 - b, w / 2],
      Z = [-d / 2, -d / 2 + b, d / 2 - b, d / 2],
      put = (x0, z0, x1, z1, look) => k.flat(x0, z0, x1, z1, y, look, 0.4)
    k.layer('rugs')
    put(X[0], Z[0], X[3], Z[1], pale)
    put(X[0], Z[2], X[3], Z[3], pale)
    put(X[0], Z[1], X[1], Z[2], pale)
    put(X[2], Z[1], X[3], Z[2], pale)
    // stripes across the field, wide and narrow
    const long = X[2] - X[1],
      edges = [0, 0.1, 0.115, 0.15, 0.165, 0.835, 0.85, 0.885, 0.9, 1]
    for (let i = 1; i < edges.length; i++)
      put(X[1] + long * edges[i - 1], Z[1], X[1] + long * edges[i], Z[2], i % 2 ? main : pale)
  },

  doormat(k, p) {
    const [w, d] = p.size,
      main = tinted(p, [0x4b4f4d, CLOTH])
    k.layer('rugs')
    k.flat(-w / 2, -d / 2, w / 2, d / 2, 0.012, main, 0.4)
    for (const s of both)
      k.flat(
        -w / 2 + 0.04,
        s * (d / 2 - 0.06) - 0.008,
        w / 2 - 0.04,
        s * (d / 2 - 0.06) + 0.008,
        0.0125,
        [0xb9b3a4, CLOTH],
        0.4
      )
  },

  floorLamp(k, p) {
    k.layer('thin') // you see into its shade
    const R = (p.radius * Math.min(...p.size)) / Math.min(...FURNITURE.floorLamp.size),
      S = Math.min(...p.size) / 2 + 0.05
    k.round(
      [
        [0, R, R],
        [0.018, R, R],
        [0.024, R * 0.94, R * 0.94],
        [0.026, 0, 0]
      ],
      INK,
      { n: 28 }
    )
    k.rod([0, 0.02, 0], [0, p.h - 0.06, 0], 0.011, INK)
    k.round(
      [
        [p.h - 0.28, S, S],
        [p.h, S * 0.66, S * 0.66],
        [p.h - 0.03, S * 0.6, S * 0.6],
        [p.h - 0.031, 0, 0]
      ],
      [0xffeccb, GLOW],
      { n: 28 }
    )
  },

  plant(k, p) {
    const R = (p.radius * Math.min(...p.size)) / Math.min(...FURNITURE.plant.size),
      pot = Math.min(0.34, p.h * 0.3)
    k.round(
      [
        [0, R * 0.8, R * 0.8],
        [0.015, R * 0.86, R * 0.86],
        [pot - 0.012, R, R],
        [pot, R * 0.98, R * 0.98],
        [pot, R * 0.88, R * 0.88],
        [pot - 0.04, R * 0.86, R * 0.86]
      ],
      [0xe9e2d5, PAPER],
      { n: 28 }
    )
    k.round(
      [
        [pot - 0.035, R * 0.88, R * 0.88],
        [pot - 0.03, 0, 0]
      ],
      [0x5b4a3c, PAPER],
      { n: 16 }
    )
    const n = 19,
      tall = p.h - pot
    times(3, (i) =>
      k.rod(
        [0, pot - 0.04, 0],
        [Math.cos(i * 2.1) * 0.05, pot + tall * (0.52 + i * 0.12), Math.sin(i * 2.1) * 0.05],
        0.009,
        [0x7c6a52, PAPER],
        { r2: 0.005, n: 6 }
      )
    )
    k.layer('thin') // leaves
    times(n, (i) => {
      const up = i / (n - 1),
        turn = i * 2.39996 + k.rnd() * 0.5,
        y = pot + tall * (0.14 + 0.6 * up),
        long = (0.36 - 0.12 * up) * (0.85 + k.rnd() * 0.3) * Math.min(1, R / 0.15)
      leaf(
        k,
        [Math.cos(turn) * 0.02, y, -Math.sin(turn) * 0.02],
        turn,
        0.75 + up * 0.75,
        long,
        long * 0.46,
        GREENS[i % GREENS.length]
      )
    })
  },

  counter(k, p) {
    const [w, d] = p.size,
      n = Math.max(1, Math.round(w / 0.6)),
      T = 0.035,
      y = p.h - T,
      hob = w >= 1.7 ? w / 2 - Math.min(0.62, w * 0.24) : null,
      sink = w >= 0.7 ? (hob === null ? 0 : -w / 2 + Math.min(0.72, w * 0.3)) : null,
      sw = Math.min(0.5, w * 0.6) / 2,
      sd = Math.min(0.38, d - 0.2) / 2,
      bay = hob === null ? undefined : Math.floor((hob + w / 2) / (w / n)) // the oven is under the hob
    cupboard(k, p, {
      rows: [
        [0.74, n],
        [0.26, n]
      ],
      top: y,
      grip: 'bar',
      open: sink !== null,
      free: bay
    })
    if (sink === null) k.box(0, y, 0, w, T, d, OAK, { skip: 'y' })
    else {
      const hole = [sink - sw, sink + sw, -sd + 0.03, sd + 0.03]
      slabWithHole(k, y, w, T, d, hole, OAK)
      bowl(k, sink, p.h + 0.004, 0.03, 2 * sw, 2 * sd, 0.17, STEEL)
      tap(k, sink, p.h, -sd - 0.03, 0.17)
    }
    if (hob !== null) {
      const oven = Math.min(0.58, (w / n) * 0.97)
      k.box(hob, p.h, 0.01, 0.58, 0.006, Math.min(0.5, d - 0.08), INK, { r: 0.002 })
      for (const i of both)
        for (const j of both) {
          const r = i * j > 0 ? 0.092 : 0.072,
            at = { x: hob + i * 0.14, z: 0.01 + j * 0.115, n: 24, detail: 0.6 }
          k.round(
            [
              [p.h + 0.0065, r, r],
              [p.h + 0.007, 0, 0]
            ],
            [0x8b918d, PAPER],
            at
          )
          k.round(
            [
              [p.h + 0.0075, r - 0.007, r - 0.007],
              [p.h + 0.008, 0, 0]
            ],
            [0x474e4a, PAPER],
            at
          )
        }
      const x = -w / 2 + (w / n) * (bay + 0.5)
      k.box(x, 0.12, d / 2 + 0.002, oven, y - 0.16, 0.012, INK, { r: 0.004, skip: 'z' })
      k.box(x, 0.17, d / 2 + 0.009, oven - 0.1, y - 0.36, 0.003, [0x59645f, PAPER], { skip: 'z' })
      k.rod([x - oven * 0.38, y - 0.12, d / 2 + 0.035], [x + oven * 0.38, y - 0.12, d / 2 + 0.035], 0.008, STEEL)
    }
  },

  island(k, p) {
    const [w, d] = p.size,
      T = 0.04,
      n = Math.max(1, Math.round(w / 0.55))
    cupboard(
      k,
      { ...p, size: [w - 0.04, d - 0.04] },
      { rows: [[1, n]], top: p.h - T, look: [0xa3ae9b, PAPER], body: [0x8d9a87, PAPER], grip: 'bar' }
    )
    k.box(0, p.h - T, 0, w, T, d, OAK, { r: 0.006, skip: '' })
  },

  // Hollow as well: whoever sees it cut open sees what is for dinner.
  fridge(k, p) {
    const [w, d] = p.size,
      split = p.h * 0.36,
      T = 0.045,
      deep = d - 0.05,
      z = -d / 2 + deep / 2,
      room = w - 2 * T
    shell(k, p, { bays: 1, T, bay: w - T, deep, look: STEEL, plinth: 0.04, back: T })
    k.box(0, split - 0.02, z, room, 0.04, deep, WHITE, { skip: 'xX' })
    for (let y = split + 0.3; y < p.h - 0.2; y += 0.34) {
      k.box(0, y, z, room, 0.014, deep - 0.04, WHITE, { skip: 'xX' })
      for (let x = -room / 2 + 0.05; x < room / 2 - 0.05; x += 0.1 + k.rnd() * 0.05) {
        const at = z + (k.rnd() - 0.4) * 0.2,
          look = FOOD[Math.floor(k.rnd() * FOOD.length)],
          h = 0.07 + k.rnd() * 0.15
        if (k.rnd() < 0.5) k.box(x, y + 0.014, at, 0.075, h, 0.1 + k.rnd() * 0.12, look, { r: 0.006 })
        else
          k.round(
            [
              [y + 0.014, 0.036, 0.036],
              [y + 0.014 + h, 0.036, 0.036],
              [y + 0.03 + h, 0.018, 0.018],
              [y + 0.031 + h, 0, 0]
            ],
            look,
            { x, z: at, n: 12 }
          )
      }
    }
    for (const [y0, y1, grip] of [
      [0.05, split, split - 0.34],
      [split + 0.008, p.h, split + 0.08]
    ]) {
      k.box(0, y0, d / 2 - 0.026, w - 0.004, y1 - y0, 0.05, [0xd6d7d1, PAPER], { r: 0.014, skip: '' })
      k.box(
        -w / 2 + 0.06,
        Math.max(y0 + 0.04, grip),
        d / 2 + 0.012,
        0.018,
        Math.min(0.28, (y1 - y0) * 0.5),
        0.022,
        INK,
        { r: 0.004, skip: '' }
      )
    }
  },

  diningTable: (k, p) => table(k, p, OAK, 0.032),

  chair(k, p) {
    const [w, d] = p.size,
      [r, inset] = p.leg,
      seat = p.top - 0.018,
      x = w / 2 - inset,
      z = d / 2 - inset,
      look = tinted(p, [0xe7dfd0, PAPER])
    for (const i of both) {
      k.rod([i * x, 0, z], [i * x * 0.96, seat, z * 0.96], r * 0.75, OAK, { r2: r })
      k.rod([i * x, 0, -z], [i * x * 0.96, seat, -z * 0.96], r * 0.75, OAK, { r2: r })
      k.rod([i * x * 0.96, seat, -z * 0.96], [i * x * 0.94, p.h - 0.03, -d / 2 + 0.012], r * 0.95, OAK, { r2: r * 0.7 })
      k.rod([i * x * 0.96, p.under - 0.03, -z], [i * x * 0.96, p.under - 0.03, z], r * 0.6, OAK, { n: 6 })
    }
    k.box(0, seat - 0.004, 0.01, w, 0.024, d - 0.03, look, { r: 0.01, skip: '' })
    k.in(pose(0, p.h - 0.2, -d / 2 + 0.045, { lean: -0.1 }), () =>
      k.box(0, 0, 0, w - 0.02, 0.2, 0.022, look, { r: 0.01, skip: '' })
    )
  },

  bed: (k, p) => bed(k, p, [0xd9cfbf, CLOTH], CLAY),
  singleBed: (k, p) => bed(k, p, SLATE, OCHRE),

  nightstand(k, p) {
    const [w, d] = p.size
    cupboard(k, p, {
      rows: [
        [1, 1],
        [1, 1]
      ],
      grip: 'knob',
      body: OAK,
      plinth: 0.05
    })
    // a small lamp in the back corner
    const x = -w / 2 + 0.1,
      z = -d / 2 + 0.11
    k.round(
      [
        [p.h, 0.045, 0.045],
        [p.h + 0.03, 0.05, 0.05],
        [p.h + 0.1, 0.02, 0.02],
        [p.h + 0.15, 0.012, 0.012]
      ],
      CLAY.with(1, PAPER),
      { x, z, n: 16 }
    )
    k.layer('thin')
    k.round(
      [
        [p.h + 0.13, 0.085, 0.085],
        [p.h + 0.26, 0.055, 0.055],
        [p.h + 0.25, 0, 0]
      ],
      [0xffeccb, GLOW],
      { x, z, n: 20 }
    )
  },

  dresser(k, p) {
    const n = Math.max(1, Math.round(p.size[0] / 0.7))
    cupboard(k, p, {
      rows: [
        [1.1, n],
        [1, n],
        [0.8, n]
      ],
      grip: 'knob',
      body: OAK,
      top: p.h
    })
  },

  // Hollow, because it may be cut open: shirts on a rail in one half, piles on shelves in the other.
  wardrobe(k, p) {
    const [w, d] = p.size,
      doors = Math.max(1, Math.round(w / 0.5)),
      bays = Math.max(1, Math.round(w / 1)),
      T = 0.03,
      bay = (w - T) / bays,
      deep = d - 0.024 // from the back to the doors
    shell(k, p, { bays, T, bay, deep, look: SHELL, plinth: 0.07 })
    k.box(0, 0.07, d / 2 - 0.021, w - 0.012, p.h - 0.078, 0.004, GAP, { skip: 'xXyY', detail: 0.4 })
    fronts(k, {
      w: w - 0.008,
      z: d / 2 - 0.018,
      y0: 0.07,
      y1: p.h - 0.004,
      rows: [[1, doors]],
      look: WHITE,
      grip: 'side'
    })
    times(bays, (b) => {
      const x0 = -w / 2 + T + b * bay,
        room = bay - T,
        x = x0 + room / 2,
        z = -d / 2 + deep / 2
      if (b % 2 === 0) {
        k.rod([x0, p.h - 0.35, z], [x0 + room, p.h - 0.35, z], 0.012, STEEL)
        for (let at = x0 + 0.05; at < x0 + room - 0.05; at += 0.05 + k.rnd() * 0.035) {
          const long = 0.75 + k.rnd() * 0.45
          k.box(at, p.h - 0.4 - long, z, 0.026, long, deep * 0.78, CLOTHES[Math.floor(k.rnd() * CLOTHES.length)], {
            r: 0.01,
            skip: 'y',
            detail: 0.5
          })
        }
        return
      }
      const step = 0.38,
        piles = Math.max(1, Math.round(room / 0.4))
      for (let y = 0.07 + step; y < p.h - 0.2; y += step) {
        k.box(x, y, z, room, 0.02, deep - 0.04, OAK, { skip: 'xX' })
        times(piles, (i) => {
          const at = x0 + (room * (i + 0.5)) / piles
          let top = y + 0.02
          times(2 + Math.floor(k.rnd() * 3), () => {
            const h = 0.035 + k.rnd() * 0.02
            k.box(at, top, z + 0.02, 0.27 + k.rnd() * 0.04, h, 0.34, CLOTHES[Math.floor(k.rnd() * CLOTHES.length)], {
              r: 0.014,
              detail: 0.6
            })
            top += h
          })
        })
      }
    })
  },

  desk(k, p) {
    const [w, d] = p.size,
      wide = Math.min(0.62, w * 0.5),
      z = -d / 2 + 0.16
    table(k, p, OAK, 0.028)
    k.box(0, p.h, z, 0.2, 0.01, 0.15, INK, { r: 0.003 })
    k.box(0, p.h + 0.01, z - 0.03, 0.035, 0.16, 0.014, INK)
    k.box(0, p.h + 0.11, z, wide, wide * 0.57, 0.022, INK, { r: 0.005, skip: '' })
    k.box(0, p.h + 0.12, z + 0.0125, wide - 0.02, wide * 0.57 - 0.02, 0.003, [0x6d7a75, PAPER], { skip: 'xXyYz' })
    k.box(-0.04, p.h, z + 0.25, 0.32, 0.014, 0.11, WHITE, { r: 0.005 })
    k.box(0.22, p.h, z + 0.25, 0.055, 0.018, 0.09, WHITE, { r: 0.008 })
  },

  officeChair(k, p) {
    const R = (p.radius * Math.min(...p.size)) / Math.min(...FURNITURE.officeChair.size),
      look = tinted(p, SLATE),
      s = R / 0.27
    times(5, (i) => {
      const a = (i / 5) * 2 * Math.PI + 0.3,
        x = Math.cos(a) * (R - 0.03),
        z = Math.sin(a) * (R - 0.03)
      k.rod([0, 0.1, 0], [x, 0.065, z], 0.022, STEEL, { r2: 0.014 })
      k.round(
        [
          [0, 0.012, 0.012],
          [0.01, 0.026, 0.026],
          [0.042, 0.026, 0.026],
          [0.055, 0, 0]
        ],
        INK,
        { x, z, n: 10 }
      )
    })
    k.rod([0, 0.08, 0], [0, 0.44, 0], 0.024, INK)
    k.in(pose(0, 0.43, 0.01), () => k.box(0, 0, 0, 0.48 * s, 0.075, 0.47 * s, look, { r: 0.035, skip: '' }))
    k.rod([0, 0.45, -0.18 * s], [0, 0.66, -0.25 * s], 0.018, INK)
    k.in(pose(0, 0.58, -0.225 * s, { lean: -0.12 }), () =>
      k.box(0, 0, 0, 0.43 * s, p.h - 0.58, 0.06, look, { r: 0.028, skip: '' })
    )
    for (const i of both) {
      k.rod([i * 0.24 * s, 0.47, 0], [i * 0.255 * s, 0.67, 0], 0.011, INK)
      k.box(i * 0.255 * s, 0.665, 0.01, 0.05, 0.022, 0.24 * s, INK, { r: 0.009, skip: '' })
    }
  },

  shoeCabinet(k, p) {
    const n = Math.max(1, Math.round(p.size[0] / 0.55))
    cupboard(k, p, {
      rows: [
        [1, n],
        [1, n]
      ],
      grip: 'bar',
      top: p.h - 0.022
    })
    k.box(0, p.h - 0.022, 0, p.size[0], 0.022, p.size[1], OAK, { r: 0.004 })
  },

  bathtub(k, p) {
    const [w, d] = p.size,
      a = w / 2,
      b = d / 2,
      h = p.h
    k.round(
      [
        [0, a - 0.03, b - 0.03],
        [h * 0.5, a - 0.012, b - 0.012],
        [h - 0.03, a, b],
        [h - 0.008, a, b],
        [h, a - 0.012, b - 0.012],
        [h, a - 0.05, b - 0.05],
        [h - 0.015, a - 0.065, b - 0.062],
        [h * 0.45, a - 0.12, b - 0.095],
        [h * 0.28, a - 0.2, b - 0.14],
        [h * 0.24, a - 0.3, b - 0.2],
        [h * 0.235, 0, 0]
      ],
      WHITE,
      { square: 5, n: 44 }
    )
    k.rod([a - 0.035, h, 0], [a - 0.035, h + 0.11, 0], 0.014, STEEL)
    k.rod([a - 0.035, h + 0.105, 0], [a - 0.16, h + 0.09, 0], 0.012, STEEL)
    for (const s of both) k.box(a - 0.035, h, s * 0.08, 0.03, 0.04, 0.03, STEEL, { r: 0.006 })
  },

  shower(k, p) {
    const [w, d] = p.size,
      T = 0.045,
      z = -d / 2 + 0.04
    k.box(0, 0, 0, w, T, d, WHITE, { r: 0.008 })
    k.box(0, T - 0.002, 0, w - 0.09, 0.003, d - 0.09, SHELL)
    k.round(
      [
        [T + 0.0015, 0.045, 0.045],
        [T + 0.003, 0, 0]
      ],
      STEEL,
      { n: 16 }
    )
    for (const s of both) k.pane(s * (w / 2 - 0.006), T, 0, 0, p.h - T, d)
    k.pane(-w * 0.22, T, d / 2 - 0.006, w * 0.56, p.h - T, 0)
    for (const s of both) k.box(s * (w / 2 - 0.008), T, d / 2 - 0.008, 0.016, p.h - T, 0.016, INK, { skip: '' })
    k.box(0, p.h - 0.016, d / 2 - 0.008, w, 0.016, 0.016, INK, { skip: '' })
    for (const s of both) k.box(s * (w / 2 - 0.008), p.h - 0.016, 0, 0.016, 0.016, d, INK, { skip: '' })
    k.rod([0, 0.95, z], [0, p.h - 0.08, z], 0.011, STEEL)
    k.rod([0, p.h - 0.085, z], [0, p.h - 0.085, z + 0.26], 0.01, STEEL)
    k.round(
      [
        [p.h - 0.115, 0.1, 0.1],
        [p.h - 0.1, 0.1, 0.1],
        [p.h - 0.09, 0.02, 0.02]
      ],
      STEEL,
      { x: 0, z: z + 0.26, n: 20 }
    )
    k.box(0, 0.98, z, 0.16, 0.035, 0.035, STEEL, { r: 0.008, skip: '' })
  },

  toilet(k, p) {
    const [w, d] = p.size,
      back = -d / 2,
      long = (d - 0.15) / 2,
      z = back + 0.15 + long
    k.box(0, 0.36, back + 0.085, w - 0.02, p.h - 0.385, 0.165, WHITE, { r: 0.02, skip: '' })
    k.box(0, p.h - 0.03, back + 0.085, w - 0.005, 0.03, 0.17, WHITE, { r: 0.01, skip: '' })
    k.box(0, p.h - 0.001, back + 0.085, 0.07, 0.006, 0.04, STEEL, { r: 0.002 })
    k.box(0, 0, back + 0.13, w * 0.52, 0.38, 0.24, WHITE, { r: 0.02 })
    k.round(
      [
        [0, w * 0.28, long * 0.72, 0, -0.04],
        [0.05, w * 0.26, long * 0.68, 0, -0.04],
        [0.2, w * 0.3, long * 0.74, 0, -0.03],
        [0.33, w * 0.46, long * 0.96, 0, 0],
        [0.385, w * 0.49, long, 0, 0],
        [0.395, w * 0.48, long * 0.98, 0, 0],
        [0.396, 0, 0]
      ],
      WHITE,
      { square: 2.5, n: 28, z }
    )
    k.round(
      [
        [0.4, w * 0.475, long * 0.97],
        [0.403, w * 0.495, long * 0.995],
        [0.425, w * 0.495, long * 0.995],
        [0.433, w * 0.47, long * 0.96],
        [0.437, 0, 0]
      ],
      LINEN.with(1, PAPER),
      { square: 2.5, n: 28, z }
    )
  },

  washbasin(k, p) {
    const [w, d] = p.size,
      T = 0.03,
      y = p.h - T,
      bw = Math.min(0.5, w - 0.12),
      bd = Math.min(0.32, d - 0.12)
    cupboard(k, p, {
      rows: [[1, Math.max(1, Math.round(w / 0.45))]],
      top: y,
      look: OAK,
      body: OAK,
      grip: 'bar',
      open: true
    })
    slabWithHole(k, y, w, T, d, [-bw / 2, bw / 2, -bd / 2 + 0.02, bd / 2 + 0.02], WHITE)
    bowl(k, 0, p.h + 0.005, 0.02, bw, bd, 0.12, WHITE)
    tap(k, 0, p.h, -bd / 2 - 0.015, 0.12)
  },

  washer(k, p) {
    const [w, d] = p.size,
      face = d / 2 - 0.014,
      y = p.h * 0.46
    k.box(0, 0.012, -0.014, w, p.h - 0.012, d - 0.028, WHITE, { r: 0.012 })
    k.box(0, p.h - 0.135, face + 0.002, w - 0.02, 0.11, 0.01, SHELL, { r: 0.004, skip: 'z' })
    k.box(-w * 0.27, p.h - 0.11, face + 0.007, w * 0.28, 0.055, 0.004, WHITE, { skip: 'z' })
    const disc = (x, at, rings, look, n = 28) =>
      k.in(pose(x, at, face, { lean: Math.PI / 2 }), () => k.round(rings, look, { n }))
    disc(
      w * 0.12,
      p.h - 0.08,
      [
        [0, 0.03, 0.03],
        [0.016, 0.027, 0.027],
        [0.018, 0, 0]
      ],
      STEEL,
      18
    )
    disc(
      0,
      y,
      [
        [0, 0.195, 0.195],
        [0.02, 0.19, 0.19],
        [0.026, 0.165, 0.165],
        [0.018, 0.15, 0.15]
      ],
      STEEL
    )
    disc(
      0,
      y,
      [
        [0.012, 0.155, 0.155],
        [0.03, 0.11, 0.11],
        [0.036, 0, 0]
      ],
      [0x55605c, PAPER]
    )
  }
}

/** Draws one piece of a plan into a kit. `index` keeps two of the same kind from being twins. */
export function drawPiece(k, flat, p, index, low) {
  if (p.h > TALL) {
    const a = (p.rot * Math.PI) / 180,
      back = [Math.sin(a), -Math.cos(a)],
      behind = p.at.map((v, i) => v + (back[i] * p.size[1]) / 2)
    k.layer('sinks', true).at(...p.at, low, ...leaning(flat, behind, back))
  } else k.layer('things')
  k.rnd = dice(index * 977 + p.type.length)
  k.in(pose(p.at[0], 0, p.at[1], { turn: (-p.rot * Math.PI) / 180 }), () => SHAPES[p.type](k, p))
}
