// Any laser as flatbot's own: 360 distances from the middle of the robot, clockwise, as if it had looked just now.
//
// A real laser sits a little off the middle, has its own number of rays, turns the other way round and needs a tenth of a second for a
// turn while the robot drives on. All of that is undone here, with nothing but geometry and what the wheels say about that tenth.
import { RANGE, RAYS, wrap } from '../src/vacuum.js'

const TURN = 2 * Math.PI,
  JOIN = 0.05, // metres between two neighbouring hits that are surely on the same surface
  SAME = 3, // and so many times the distance they would have on a wall seen straight on
  GAP = 3 // rays in a row that may be lost without breaking a wall in two

/**
 * Where a pose lies as seen from another one: both { x, y, th }, th clockwise, y down, as everywhere in flatbot. The turn between them has
 * to be the short one: the engine multiplies it by what it knows about the wheels, and then 350 degrees are no longer the same as -10.
 */
export function from(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    c = Math.cos(a.th),
    s = Math.sin(a.th)
  return { x: dx * c + dy * s, y: dy * c - dx * s, th: wrap(b.th - a.th) }
}

/** And back: a pose given as seen from `a`, in the place `a` itself is given in. */
export function to(a, b) {
  const c = Math.cos(a.th),
    s = Math.sin(a.th)
  return { x: a.x + b.x * c - b.y * s, y: a.y + b.x * s + b.y * c, th: wrap(a.th + b.th) }
}

/**
 * @param scan   { from, step, r, at, dt } as in bridge/README.md: counterclockwise, `r` in metres, -1 for nothing in reach, null for
 *               a ray that says nothing at all
 * @param moved  (seconds after the first ray) => the robot's pose then as seen from its pose now; left out when it is standing still
 * @param out    { scan: Float32Array(360), angle }: where to put it. NaN stands for a ray that says nothing: no wall and no free floor
 */
export function asSeenNow({ from: first, step, r, at, dt = 0 }, moved, out) {
  const n = r.length,
    seen = out.scan
  // The laser flatbot itself has, looking from the middle just now: nothing to work out, only the other way round.
  if (!moved && !at && n === RAYS && Math.abs(step * RAYS - TURN) < 1e-9) {
    out.angle = -first
    for (let k = 0; k < RAYS; k++) seen[(RAYS - k) % RAYS] = r[k] === null ? NaN : r[k] > RANGE ? -1 : r[k]
    return out
  }
  out.angle = 0
  seen.fill(0)
  const eye = at ? { x: at[0], y: -at[1], th: -at[2] } : { x: 0, y: 0, th: 0 },
    round = Math.abs(n * Math.abs(step) - TURN) < Math.abs(step) * 1.5 // then the last ray has the first one for a neighbour
  let last = null,
    lost = 0 // rays without a word since the last one
  const put = (k, d) => {
    if (d > 0 && (seen[k] <= 0 || d < seen[k])) seen[k] = d
  }
  for (let k = 0; k < (round ? n + 1 : n); k++) {
    const i = k % n,
      d = r[i]
    let p = null
    if (d !== null) {
      const pose = moved ? to(moved(i * dt), eye) : eye,
        a = pose.th - (first + i * step),
        far = d < 0 ? RANGE : d,
        x = pose.x + Math.cos(a) * far,
        y = pose.y + Math.sin(a) * far
      p = { x, y, a: Math.atan2(y, x), d: Math.hypot(x, y), far, nothing: d < 0 }
    }
    if (p) {
      const near = ((Math.round((p.a / TURN) * RAYS) % RAYS) + RAYS) % RAYS
      if (p.nothing || p.d > RANGE) {
        if (seen[near] === 0) seen[near] = -1
      } else if (k < n) put(near, p.d)
      if (last) between(seen, last, p, Math.abs(step) * (1 + lost), put)
      last = p
      lost = 0
    } else if (++lost > GAP) last = null
  }
  mend(seen)
  return out
}

// Turned by half a degree, some rays fall between two of the laser's own. Those take the word of the ray next to them; a wider gap is
// one the laser has said nothing about, and stays open.
function mend(seen) {
  for (let k = 0; k < RAYS; k++) {
    if (seen[k]) continue
    const a = seen[(k + RAYS - 1) % RAYS],
      b = seen[(k + 1) % RAYS]
    seen[k] = a && b ? (a < 0 ? b : b < 0 ? a : Math.min(a, b)) : NaN
  }
}

// The rays between two neighbouring ones. On one surface they end on the line between the two hits.
function between(seen, a, b, step, put) {
  let turn = b.a - a.a
  if (turn > Math.PI) turn -= TURN
  if (turn < -Math.PI) turn += TURN
  if (Math.abs(turn) > 0.2) return // that is a gap in the laser's view, not two neighbours
  const nothing = a.nothing || b.nothing || a.d > RANGE || b.d > RANGE,
    apart = Math.hypot(b.x - a.x, b.y - a.y)
  if (nothing ? !(a.nothing && b.nothing) : apart > Math.max(JOIN, SAME * step * Math.min(a.far, b.far))) return
  const lo = turn > 0 ? a.a : a.a + turn,
    ray = TURN / RAYS
  for (let k = Math.ceil(lo / ray - 1e-9); k * ray <= lo + Math.abs(turn) + 1e-9; k++) {
    const i = ((k % RAYS) + RAYS) % RAYS
    if (nothing) {
      if (seen[i] === 0) seen[i] = -1
      continue
    }
    const c = Math.cos(k * ray),
      s = Math.sin(k * ray),
      ex = b.x - a.x,
      ey = b.y - a.y,
      den = c * ey - s * ex
    if (Math.abs(den) > 1e-9) put(i, (a.x * ey - a.y * ex) / den)
  }
}
