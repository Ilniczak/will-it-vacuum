// What each piece of furniture is made of: boxes and cylinders, enough to recognise it and to bump into it in the right places.
// A piece stands in its own axes as in furniture.js: [0, 0] is its middle, its back is at -y, metres.
//
// Below the height of the robot every piece takes exactly the floor that footprint() says it does, so the laser of a simulated
// robot sees the same flat everywhere. Above that a shape only has to stay inside its outline.
import { FURNITURE, footprint } from '../furniture.js'

const WOOD = '#c39b72',
  DARK = '#7a5c43',
  WHITE = '#ece9e2',
  FRONT = '#dedad0',
  CLOTH = '#8a978c',
  LINEN = '#e9e2d4',
  STONE = '#6e7472',
  METAL = '#a3a9a8',
  BLACK = '#2b2f2e',
  CERAMIC = '#f5f5f2',
  GREEN = '#557f58',
  CLAY = '#b26a4c',
  GLASS = '#bfd6d2'

const box = (x0, x1, y0, y1, z0, z1, color, more) => ({
  size: [x1 - x0, y1 - y0, z1 - z0],
  at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  color,
  ...more
})
const tube = (x, y, r, z0, z1, color, more) => ({ size: [r, z1 - z0], at: [x, y, (z0 + z1) / 2], color, ...more })
const LOOK = { look: true } // seen, but too thin to be worth a collision
const PROUD = 0.012 // how far doors and drawers stand out from a body

/** A cupboard: a plinth the robot meets, a body, and `cols` x `rows` fronts with gaps between them. */
function cupboard(a, b, z1, low, { cols = 1, rows = 1, color = WHITE, front = FRONT, knob = true }) {
  const out = [box(-a, a, -b, b, 0, low, color), box(-a, a, -b, b - PROUD, low, z1, color)],
    w = (2 * a) / cols,
    h = (z1 - low) / rows
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = -a + i * w,
        z = low + j * h,
        g = Math.min(0.006, w / 10, h / 10)
      out.push(box(x + g, x + w - g, b - PROUD, b - PROUD / 3, z + g, z + h - g, front, LOOK))
      if (!knob) continue
      const tall = h > w * 1.2,
        kx = tall ? x + (i % 2 ? w * 0.1 : w * 0.9) : x + w / 2,
        kz = tall ? Math.min(z + h / 2, 1.05) : z + h * 0.75
      out.push(box(kx - 0.012, kx + 0.012, b - PROUD / 3, b, kz - 0.012, kz + 0.012, METAL, LOOK))
    }
  return out
}

/** Seats with a back and two arms. */
function couch(a, b, { h, top, under, low, color = CLOTH }) {
  const arm = Math.min(0.18, a / 3),
    back = Math.min(0.24, b / 2),
    base = Math.max(low, top - 0.16),
    seats = Math.max(1, Math.round((2 * (a - arm)) / 0.75)),
    w = (2 * (a - arm)) / seats,
    out = [
      box(-a, a, -b, b, under, base, color),
      box(-a, a, -b, -b + back, base, h, color),
      box(-a, -a + arm, -b + back, b, base, Math.max(base + 0.02, top + 0.16), color),
      box(a - arm, a, -b + back, b, base, Math.max(base + 0.02, top + 0.16), color)
    ]
  for (let i = 0; i < seats; i++) {
    const x = -a + arm + i * w,
      g = Math.min(0.006, w / 10)
    out.push(box(x + g, x + w - g, -b + back, b - g, base, Math.max(base + 0.02, top), LINEN))
  }
  return out
}

function mattress(a, b, { h, top, under, low, color = CLOTH }) {
  const base = Math.max(low, top - 0.22),
    soft = Math.max(base + 0.02, top - 0.02),
    pillows = a > 0.6 ? 2 : 1,
    w = (2 * a) / pillows,
    out = [
      box(-a, a, -b, b, under, base, WOOD),
      box(-a, a, -b, -b + 0.05, base, h, WOOD),
      box(-a + 0.02, a - 0.02, -b + 0.05, b - 0.02, base, soft, LINEN),
      box(-a, a, -b * 0.35, b, base + 0.06, soft + 0.02, color)
    ]
  for (let i = 0; i < pillows; i++)
    out.push(box(-a + i * w + 0.08, -a + (i + 1) * w - 0.08, -b + 0.1, -b * 0.5, soft, soft + 0.09, CERAMIC))
  return out
}

const table = (a, b, { h, under, color = WOOD }) => [box(-a, a, -b, b, under, h, color)]

/** A tap over a basin: a post at the back and a spout over the water. */
const tap = (x, y, z) => [
  box(x - 0.015, x + 0.015, y, y + 0.03, z, z + 0.24, METAL, LOOK),
  box(x - 0.012, x + 0.012, y, y + 0.17, z + 0.22, z + 0.24, METAL, LOOK)
]

function kitchen(a, b, z1, low, sink) {
  const out = [
    ...cupboard(a, b, z1 - 0.04, low, { cols: Math.max(1, Math.round((2 * a) / 0.6)) }),
    box(-a, a, -b, b, z1 - 0.04, z1, STONE)
  ]
  if (!sink || a < 0.7) return out
  out.push(
    box(-a + 0.12, -a + 0.62, -b * 0.5, b * 0.65, z1, z1 + 0.004, METAL, LOOK),
    ...tap(-a + 0.37, -b * 0.8, z1),
    box(a - 0.72, a - 0.14, -b * 0.75, b * 0.75, z1, z1 + 0.006, BLACK, LOOK)
  )
  return out
}

function shelves(a, b, h, low) {
  const out = [
    box(-a, a, -b, b, 0, low, WOOD),
    box(-a, a, -b, -b + 0.015, low, h, WOOD),
    box(-a, -a + 0.025, -b + 0.015, b, low, h, WOOD),
    box(a - 0.025, a, -b + 0.015, b, low, h, WOOD)
  ]
  const n = Math.max(1, Math.round((h - low) / 0.37)),
    step = (h - low - 0.025) / n,
    wide = 2 * a - 0.05
  for (let k = 1; k <= n; k++) {
    const z = low + k * step
    out.push(box(-a + 0.025, a - 0.025, -b + 0.015, b, z, z + 0.025, WOOD))
    // Books: a run on every shelf, never in the same place twice.
    const w = wide * (0.35 + 0.12 * ((k * 2) % 5)),
      x = k % 2 ? -a + 0.025 : a - 0.025 - w,
      floor = k === 1 ? low : z - step + 0.025
    out.push(box(x, x + w, -b + 0.02, b * 0.55, floor, floor + step * 0.68, [CLAY, CLOTH, STONE, LINEN][k % 4]))
  }
  return out
}

const plant = (r, h, low) => {
  const pot = Math.max(low, h * 0.28)
  return [
    tube(0, 0, r, 0, pot, CLAY),
    tube(0, 0, 0.015, pot, h * 0.5, DARK),
    tube(0, 0, r * 0.75, h * 0.45, h * 0.6, GREEN),
    tube(0, 0, r, h * 0.6, h * 0.82, GREEN),
    tube(0, 0, r * 0.6, h * 0.82, h, GREEN)
  ]
}

const BODIES = {
  sofa: couch,
  loveseat: couch,
  armchair: couch,
  coffeeTable: table,
  diningTable: table,
  desk: table,
  chair: (a, b, { h, top, under, color = WOOD }) => [
    box(-a, a, -b, b, under, top, color),
    box(-a, -a + 0.035, -b, -b + 0.03, top, h, color),
    box(a - 0.035, a, -b, -b + 0.03, top, h, color),
    box(-a + 0.035, a - 0.035, -b, -b + 0.025, h - 0.2, h, color)
  ],
  tv: (a, b, { h, top, low, color }) => {
    const w = Math.min(0.72, a * 0.85)
    return [
      ...cupboard(a, b, top, low, { cols: Math.max(1, Math.round(a / 0.3)), knob: false, color }),
      box(-w / 3, w / 3, -0.08, 0.08, top, top + 0.015, BLACK),
      box(-0.03, 0.03, -0.02, 0.01, top + 0.015, top + 0.1, BLACK),
      box(-w, w, -0.02, 0.02, top + 0.08, h, BLACK)
    ]
  },
  bookshelf: (a, b, { h, low }) => shelves(a, b, h, low),
  floorLamp: (a, b, { h, low, r }) => [
    tube(0, 0, r, 0, low, BLACK),
    tube(0, 0, 0.012, low, h - 0.25, METAL),
    tube(0, 0, r, h - 0.27, h, LINEN)
  ],
  plant: (a, b, { h, low, r }) => plant(r, h, low),
  counter: (a, b, { h, low }) => kitchen(a, b, h, low, true),
  island: (a, b, { h, low }) => kitchen(a, b, h, low, false),
  fridge: (a, b, { h, low, color = METAL }) => [
    box(-a, a, -b, b, 0, low, color),
    box(-a, a, -b, b - 0.04, low, h, color),
    box(-a, a, b - 0.034, b - 0.01, low, h * 0.36, color),
    box(-a, a, b - 0.034, b - 0.01, h * 0.36 + 0.008, h, color),
    box(-a + 0.04, -a + 0.06, b - 0.01, b, h * 0.42, h * 0.62, BLACK, LOOK)
  ],
  bed: mattress,
  singleBed: mattress,
  nightstand: (a, b, { h, low, color = WOOD }) => cupboard(a, b, h, low, { rows: 2, color, front: color }),
  dresser: (a, b, { h, low, color = WOOD }) =>
    cupboard(a, b, h, low, { rows: 3, cols: Math.max(1, Math.round(a / 0.4)), color, front: color }),
  wardrobe: (a, b, { h, low, color }) =>
    cupboard(a, b, h, low, { cols: Math.max(1, Math.round((2 * a) / 0.55)), color }),
  shoeCabinet: (a, b, { h, low, color }) =>
    cupboard(a, b, h, low, { rows: 2, cols: Math.max(1, Math.round(a / 0.4)), color }),
  officeChair: (a, b, { h, low, r, color = BLACK }) => [
    tube(0, 0, r, 0, low, STONE),
    tube(0, 0, 0.03, low, 0.44, METAL),
    box(-a * 0.85, a * 0.85, -b * 0.8, b * 0.85, 0.44, 0.52, color),
    box(-a * 0.75, a * 0.75, -b, -b * 0.8, 0.5, h, color)
  ],
  bathtub: (a, b, { h, low }) => {
    const t = Math.min(0.07, a / 4, b / 4)
    return [
      box(-a, a, -b, b, 0, low, CERAMIC),
      box(-a, a, -b, -b + t, low, h, CERAMIC),
      box(-a, a, b - t, b, low, h, CERAMIC),
      box(-a, -a + t, -b + t, b - t, low, h, CERAMIC),
      box(a - t, a, -b + t, b - t, low, h, CERAMIC),
      ...tap(0, -b + t / 2, h)
    ]
  },
  shower: (a, b, { h, low }) => [
    box(-a, a, -b, b, 0, low, CERAMIC),
    box(-a, a, b - 0.01, b, low, h, GLASS, { clear: true }),
    box(a - 0.01, a, -b, b - 0.01, low, h, GLASS, { clear: true }),
    box(-0.015, 0.015, -b, -b + 0.03, low + 0.6, h, METAL),
    box(-0.015, 0.015, -b + 0.03, -b * 0.3, h - 0.03, h, METAL),
    tube(0, -b * 0.3, Math.min(0.11, a / 2, b / 2), h - 0.05, h - 0.03, METAL)
  ],
  toilet: (a, b, { h, low }) => [
    box(-a, a, -b, b, 0, Math.max(low, 0.4), CERAMIC),
    box(-a, a, -b * 0.35, b, Math.max(low, 0.4), Math.max(low, 0.4) + 0.03, WHITE),
    box(-a, a, -b, -b * 0.4, Math.max(low, 0.4), h, CERAMIC)
  ],
  washbasin: (a, b, { h, low, color = WOOD }) => [
    ...cupboard(a, b, h - 0.12, low, { cols: Math.max(1, Math.round(a / 0.25)), color, front: color }),
    box(-a, a, -b, b, h - 0.12, h, CERAMIC),
    box(-a * 0.75, a * 0.75, -b * 0.45, b * 0.75, h, h + 0.004, METAL, LOOK),
    ...tap(0, -b * 0.8, h)
  ],
  washer: (a, b, { h, low }) => {
    const r = Math.min(0.19, a * 0.65, (h - low) * 0.3)
    return [
      box(-a, a, -b, b, 0, low, WHITE),
      box(-a, a, -b, b - 0.03, low, h, WHITE),
      { size: [r, 0.028], at: [0, b - 0.016, low + (h - low) * 0.45], color: BLACK, lying: true },
      box(-a * 0.9, a * 0.9, b - 0.03, b - 0.015, h - 0.13, h - 0.03, FRONT, LOOK)
    ]
  }
}

/**
 * A piece as parts: { size, at, color } with `size` [width, depth, height] for a box and [radius, length] for a cylinder, and `at`
 * its middle. `look` parts are only for the eye, `clear` ones are glass, a `lying` cylinder points to the front of the piece.
 * @param p       a piece of flat.furniture
 * @param spec    the robot: up to its height the shape has to fill its whole footprint
 */
export function shapes(p, { height, lidarHeight }) {
  const [a, b] = p.size.map((v) => v / 2)
  if (p.low === 'flat') return [box(-a, a, -b, b, 0, 0.004, p.color, LOOK)]

  const { circles } = footprint({ ...p, at: [0, 0], rot: 0 }, 0),
    most = (p.top ?? p.h) * 0.7
  if (p.low === 'round') return BODIES[p.type](a, b, { ...p, low: Math.min(height + 0.005, most), r: circles[0][2] })

  // A plan can ask for more or less room under a piece than usual: then the body moves up or down and keeps its proportions.
  const usual = FURNITURE[p.type].under,
    k = Math.max(p.h - p.under, Math.min(0.1, p.h - usual)) / (p.h - usual), // never flatter than 10 cm, unless it always was
    low = Math.min(usual + (height + 0.005 - p.under) / k, most),
    // A sofa with 8 cm under it and a laser 8 cm up: in the browser the laser sees it. In a simulator it is never that level, so
    // whatever the laser should see reaches two centimetres below it.
    seen = p.under > lidarHeight ? p.under : Math.min(p.under, lidarHeight - 0.02),
    under = circles.length ? Math.max(0, seen) : 0,
    up = (z) => (z < usual + 1e-6 ? under : p.under + (z - usual) * k),
    body = BODIES[p.type](a, b, { ...p, under: usual, low: Math.max(low, usual + 0.01) })
  for (const q of body) {
    const [x, y, z] = q.at
    if (q.lying) {
      q.at = [x, y, up(z)]
      continue
    }
    const half = q.size.at(-1) / 2,
      z0 = up(z - half),
      z1 = up(z + half)
    q.at = [x, y, (z0 + z1) / 2]
    q.size = [...q.size.slice(0, -1), z1 - z0]
  }
  const legs = under ? circles.map(([x, y, r]) => tube(x, y, r, 0, under, DARK)) : []
  return [...legs, ...body].filter((q) => q.size.every((v) => v > 0.001)) // a piece drawn tiny loses its details
}
