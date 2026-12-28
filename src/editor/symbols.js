// Furniture seen from above, the way an architect draws it. Each symbol fills the piece's real width and depth, its back at the top.
// The middle is [0, 0], sizes are metres. Classes: `body` the thing itself, `soft` a cushion or a bowl, `line` a detail.
import { FURNITURE, footprint, outline, piece } from '../plan/furniture.js'

const n = (v) => +v.toFixed(3)
const box = (x, y, w, h, r = 0, c = 'line') =>
  `<rect class="${c}" x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" rx="${n(r)}"/>`
const oval = (x, y, rx, ry = rx, c = 'line') =>
  `<ellipse class="${c}" cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"/>`
const path = (d, c = 'line') => `<path class="${c}" d="${d}"/>`
const line = (...p) => path('M' + p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L'))
const body = (w, d, r = 0.02) => box(-w / 2, -d / 2, w, d, r, 'body')
const each = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('')

const couch = (w, d) => {
  const arm = Math.min(0.16, w * 0.15),
    back = Math.min(0.22, d * 0.26),
    seat = w - 2 * arm,
    seats = Math.max(1, Math.round(seat / 0.75))
  return (
    body(w, d, 0.07) +
    each(seats, (i) =>
      box(-seat / 2 + (i * seat) / seats + 0.015, -d / 2 + back, seat / seats - 0.03, d - back - 0.05, 0.05, 'soft')
    ) +
    line([-seat / 2, -d / 2 + back - 0.02], [seat / 2, -d / 2 + back - 0.02])
  )
}
const sleep = (pillows) => (w, d) =>
  body(w, d, 0.04) +
  each(pillows, (i) => {
    const part = (w - 0.1) / pillows
    return box(-w / 2 + 0.05 + i * part + 0.04, -d / 2 + 0.12, part - 0.08, Math.min(0.42, d * 0.22), 0.07, 'soft')
  }) +
  path(`M${n(-w / 2)} ${n(-d / 2 + d * 0.38)}H${n(w / 2)}M${n(-w / 2)} ${n(-d / 2 + d * 0.48)}H${n(w / 2)}`)
const drawers = (w, d) =>
  body(w, d) +
  each(Math.max(1, Math.round(w / 0.7)), (i) => {
    const parts = Math.max(1, Math.round(w / 0.7)),
      x = -w / 2 + ((i + 0.5) * w) / parts
    return (
      (i ? line([-w / 2 + (i * w) / parts, -d / 2], [-w / 2 + (i * w) / parts, d / 2]) : '') +
      line([x - 0.09, d / 2 - 0.05], [x + 0.09, d / 2 - 0.05])
    )
  })
const legs = (w, d, p) =>
  footprint({ ...p, at: [0, 0], rot: 0, size: [w, d] }, 0)
    .circles.map(([x, y, r]) => oval(x, y, r))
    .join('')
const board = (w, d, p) => body(w, d, 0.03) + legs(w, d, p)

const SYMBOLS = {
  sofa: couch,
  loveseat: couch,
  armchair: couch,
  coffeeTable: board,
  diningTable: board,
  desk: (w, d, p) =>
    board(w, d, p) +
    box(-0.2, -d / 2 + 0.12, 0.4, 0.26, 0.02, 'soft') +
    line([-0.2, -d / 2 + 0.17], [0.2, -d / 2 + 0.17]),
  tv: (w, d) => body(w, d) + box(-w * 0.4, -d / 2 + 0.06, w * 0.8, 0.07, 0.01, 'dark'),
  bookshelf: (w, d) =>
    body(w, d) +
    each(Math.max(2, Math.round(w / 0.09)) - 1, (i) => {
      const x = -w / 2 + ((i + 1) * w) / Math.max(2, Math.round(w / 0.09))
      return line([x, -d / 2 + 0.03], [x, d / 2 - (i % 4 === 1 ? 0.1 : 0.05)])
    }),
  rug: (w, d) => body(w, d, 0.01) + box(-w / 2 + 0.1, -d / 2 + 0.1, w - 0.2, d - 0.2, 0.01),
  doormat: (w, d) => body(w, d, 0.01) + box(-w / 2 + 0.05, -d / 2 + 0.05, w - 0.1, d - 0.1, 0.01),
  floorLamp: (w) => oval(0, 0, w / 2, w / 2, 'body') + oval(0, 0, w / 5),
  plant: (w) =>
    oval(0, 0, w / 2, w / 2, 'body') +
    each(7, (i) => {
      const a = (i / 7) * 2 * Math.PI,
        at = (r, t) => `${n(Math.cos(a + t) * r * w)} ${n(Math.sin(a + t) * r * w)}`
      return path(`M0 0Q${at(0.34, 0.5)} ${at(0.47, 0)}Q${at(0.34, -0.5)} 0 0`, 'soft')
    }),
  counter: (w, d) => {
    const hob = w > 1.5 ? w / 2 - 0.5 : null
    return (
      body(w, d) +
      line([-w / 2, d / 2 - 0.06], [w / 2, d / 2 - 0.06]) +
      box(-w / 2 + 0.2, -d / 2 + 0.12, Math.min(0.5, w - 0.4), d - 0.26, 0.05, 'soft') +
      oval(-w / 2 + 0.2 + Math.min(0.5, w - 0.4) / 2, -d / 2 + 0.07, 0.022) +
      (hob === null
        ? ''
        : [-0.13, 0.13].map((x) => [-0.12, 0.12].map((y) => oval(hob + x, y - 0.03, 0.085)).join('')).join(''))
    )
  },
  island: (w, d) => body(w, d) + box(-w / 2 + 0.05, -d / 2 + 0.05, w - 0.1, d - 0.1, 0.01),
  fridge: (w, d) =>
    body(w, d) +
    line([-w / 2, d / 2 - 0.07], [w / 2, d / 2 - 0.07]) +
    line([w / 2 - 0.09, d / 2 - 0.03], [w / 2 - 0.25, d / 2 - 0.03]),
  chair: (w, d) => body(w, d, 0.07) + box(-w / 2, -d / 2, w, 0.09, 0.04, 'soft'),
  officeChair: (w) =>
    oval(0, 0, w / 2, w / 2, 'body') +
    oval(0, 0.02, w * 0.33, w * 0.31, 'soft') +
    path(`M${n(-w * 0.36)} ${n(-w * 0.2)}A${n(w * 0.42)} ${n(w * 0.42)} 0 0 1 ${n(w * 0.36)} ${n(-w * 0.2)}`),
  bed: sleep(2),
  singleBed: sleep(1),
  nightstand: (w, d) => body(w, d) + oval(0, 0, Math.min(w, d) * 0.24),
  dresser: drawers,
  shoeCabinet: drawers,
  wardrobe: (w, d) =>
    body(w, d) +
    line([-w / 2 + 0.04, 0], [w / 2 - 0.04, 0]) +
    each(Math.round(w / 0.16), (i) => {
      const x = -w / 2 + 0.1 + (i * (w - 0.2)) / Math.max(1, Math.round(w / 0.16) - 1),
        lean = ((i * 7) % 3) * 0.02 - 0.02
      return line([x - lean, -d / 2 + 0.09], [x + lean, d / 2 - 0.09])
    }),
  bathtub: (w, d) =>
    body(w, d, 0.04) +
    box(-w / 2 + 0.07, -d / 2 + 0.07, w - 0.14, d - 0.14, Math.min(w, d) * 0.32, 'soft') +
    oval(-w / 2 + 0.28, 0, 0.03),
  shower: (w, d) =>
    body(w, d) +
    line([-w / 2, -d / 2], [w / 2, d / 2]) +
    line([w / 2, -d / 2], [-w / 2, d / 2]) +
    oval(0, 0, 0.06, 0.06, 'soft'),
  toilet: (w, d) =>
    box(-w / 2, -d / 2, w, d * 0.3, 0.03, 'body') +
    oval(0, d * 0.15, w * 0.46, d * 0.35, 'body') +
    oval(0, d * 0.16, w * 0.3, d * 0.24, 'soft'),
  washbasin: (w, d) => body(w, d, 0.04) + oval(0, 0.03, w * 0.34, d * 0.32, 'soft') + oval(0, -d / 2 + 0.06, 0.022),
  washer: (w, d) =>
    body(w, d) +
    oval(0, 0.02, Math.min(w, d) * 0.33, undefined, 'soft') +
    line([-w / 2, -d / 2 + 0.09], [w / 2, -d / 2 + 0.09])
}

/** A piece from a plan as SVG markup, already in its place. */
export function symbol(item) {
  const p = piece(item),
    draw = SYMBOLS[item.type] || ((w, d) => body(w, d)),
    tint = p.color ? ` style="--tint:${p.color}"` : ''
  return `<g transform="translate(${n(p.at[0])} ${n(p.at[1])}) rotate(${n(p.rot)})"${tint}>${draw(p.size[0], p.size[1], p)}</g>`
}

/** The same drawing as a small picture for a button. */
export function icon(type) {
  const { size } = FURNITURE[type],
    side = Math.max(...size, 0.75) + 0.08,
    corners = outline({ at: [0, 0], size, rot: 0 }),
    middle = (corners[0][1] + corners[2][1]) / 2
  return `<svg class="symbol" viewBox="${n(-side / 2)} ${n(middle - side / 2)} ${n(side)} ${n(side)}" aria-hidden="true">${symbol({ type, at: [0, 0] })}</svg>`
}
