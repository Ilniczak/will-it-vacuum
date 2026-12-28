// How wrong was the robot about where it is, in the ways that matter? A track is a list of moments, five a second:
//   [time, x, y, heading, believed x, believed y, believed heading]
// The error is believed minus true. Both start from the same place in the dock and are not moved onto each other afterwards.
import { wrap } from '../src/vacuum.js'

export const NEAR = 0.3 // metres: two passes this close to each other are neighbours
export const APART = 10 // seconds between them, or it is the same pass
export const LAGS = [0.2, 1, 5, 10, 30, 60] // seconds
export const WALL = 0.5 // metres: nearer than this a wall counts

const root = (sum, n) => (n ? Math.sqrt(sum / n) : null)

/** What is left of the error, [x, y] as two columns, once the robot's believed way is turned and moved onto the true one as well as it goes. */
export function aligned(track) {
  const mean = (k) => track.reduce((s, p) => s + p[k], 0) / track.length,
    [mx, my, bx, by] = [1, 2, 4, 5].map(mean)
  let dot = 0,
    cross = 0
  for (const p of track) {
    const u = p[4] - bx,
      v = p[5] - by
    dot += u * (p[1] - mx) + v * (p[2] - my)
    cross += u * (p[2] - my) - v * (p[1] - mx)
  }
  const a = Math.atan2(cross, dot),
    c = Math.cos(a),
    s = Math.sin(a)
  return [
    Float64Array.from(track, (p) => c * (p[4] - bx) - s * (p[5] - by) + mx - p[1]),
    Float64Array.from(track, (p) => s * (p[4] - bx) + c * (p[5] - by) + my - p[2])
  ]
}

/** Relative pose error per metre really driven: how much the believed step differs from the true one. */
export function perMetre(track, step = 1) {
  const seen = ([, x, y, th], [, u, v, to]) => {
    const c = Math.cos(th),
      s = Math.sin(th)
    return [c * (u - x) + s * (v - y), c * (v - y) - s * (u - x), wrap(to - th)]
  }
  const believed = (p) => [p[0], p[4], p[5], p[6]]
  let from = track[0],
    gone = 0,
    n = 0,
    far = 0,
    turned = 0
  for (let i = 1; i < track.length; i++) {
    gone += Math.hypot(track[i][1] - track[i - 1][1], track[i][2] - track[i - 1][2])
    if (gone < step) continue
    const a = seen(from, track[i]),
      b = seen(believed(from), believed(track[i]))
    far += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
    turned += wrap(a[2] - b[2]) ** 2
    n++
    gone = 0
    from = track[i]
  }
  return { move: root(far, n), turn: root(turned, n), n }
}

/**
 * All pairs of moments at about the same place but not of the same visit, as a flat list i, j, i, j, ... with i the later one.
 * @param time   the time of every moment, rising
 * @param at     where it was: a list of columns, two for the plane or three for space
 */
export function revisits(time, at, near = NEAR, apart = APART) {
  const n = time.length,
    boxes = new Map(),
    box = at.map((a) => Int32Array.from(a, (v) => Math.floor(v / near))),
    key = (i, a, b, c) => (box[0][i] + a) * 67108864 + (box[1][i] + b) * 8192 + (at.length > 2 ? box[2][i] + c : 0),
    deep = at.length > 2 ? [-1, 0, 1] : [0]
  let pairs = new Int32Array(1 << 16),
    m = 0
  for (let i = 0; i < n; i++) {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const c of deep)
          for (const j of boxes.get(key(i, a, b, c)) ?? []) {
            if (time[i] - time[j] <= apart) break // the rest of the box is younger still
            let d = 0
            for (const q of at) d += (q[i] - q[j]) ** 2
            if (d > near * near) continue
            if (m + 2 > pairs.length) {
              const more = new Int32Array(2 * pairs.length)
              more.set(pairs)
              pairs = more
            }
            pairs[m++] = i
            pairs[m++] = j
          }
    const k = key(i, 0, 0, 0)
    if (!boxes.has(k)) boxes.set(k, [])
    boxes.get(k).push(i)
  }
  return pairs.slice(0, m)
}

/** The sideways part of how much the error differs between two passes: what decides whether lanes leave a gap. As in ISO 12188-1. */
export function passToPass(ex, ey, th, pairs) {
  let sum = 0
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k],
      j = pairs[k + 1]
    sum += ((ey[i] - ey[j]) * Math.cos(th[i]) - (ex[i] - ex[j]) * Math.sin(th[i])) ** 2
  }
  return root(sum, pairs.length / 2)
}

/** 1 if coming back to a place gives an error as different as two random moments do, 0 if it gives the same error again. */
export function repeats(error, pairs) {
  let between = 0,
    spread = 0
  for (const e of error) {
    const mean = e.reduce((s, v) => s + v, 0) / e.length
    for (const v of e) spread += (v - mean) ** 2
    for (let k = 0; k < pairs.length; k += 2) between += (e[pairs[k]] - e[pairs[k + 1]]) ** 2
  }
  return pairs.length && spread ? Math.sqrt(between / (pairs.length / 2) / (2 * (spread / error[0].length))) : null
}

/** How much of the error is still there some time later: 1 all of it, 0 nothing. Moments are `step` seconds apart. */
export function memory(error, step, lags = LAGS) {
  const n = error[0].length,
    middle = error.map((e) => e.reduce((s, v) => s + v, 0) / n)
  let all = 0
  error.forEach((e, d) => e.forEach((v) => (all += (v - middle[d]) ** 2)))
  return lags.map((lag) => {
    const L = Math.round(lag / step)
    if (L >= n / 2 || !all) return null
    let sum = 0
    error.forEach((e, d) => {
      for (let i = L; i < n; i++) sum += (e[i] - middle[d]) * (e[i - L] - middle[d])
    })
    return sum / (n - L) / (all / n)
  })
}

/** Mean and size of the error against the walls. `gaps` is a list of [room by the robot's own map, true room], see drive.js. */
export function againstWalls(gaps) {
  let sum = 0,
    square = 0,
    n = 0
  for (const [own, real] of gaps) {
    if (!(real <= WALL) || own === null) continue
    sum += own - real
    square += (own - real) ** 2
    n++
  }
  return { mean: n ? sum / n : null, rms: root(square, n) }
}

/** Everything about one track. */
export function measure(track, pairs = null) {
  const n = track.length,
    column = (f) => Float64Array.from(track, f),
    ex = column((p) => p[4] - p[1]),
    ey = column((p) => p[5] - p[2]),
    th = column((p) => p[3])
  pairs ??= revisits(
    track.map((p) => p[0]),
    [track.map((p) => p[1]), track.map((p) => p[2])]
  )
  let square = 0,
    turned = 0
  for (let i = 0; i < n; i++) {
    square += ex[i] ** 2 + ey[i] ** 2
    turned += wrap(track[i][6] - th[i]) ** 2
  }
  // How long an error lasts and whether it comes back is measured once the two ways lie on each other, as it is for the real tracks.
  const { move, turn } = perMetre(track),
    rest = aligned(track)
  return {
    ate: root(square, n),
    aligned: root(
      rest[0].reduce((s, v, i) => s + v * v + rest[1][i] ** 2, 0),
      n
    ),
    turn: root(turned, n),
    perMetre: move,
    turnPerMetre: turn,
    passToPass: passToPass(ex, ey, th, pairs),
    repeats: repeats(rest, pairs),
    memory: memory(rest, n > 1 ? (track[n - 1][0] - track[0][0]) / (n - 1) : 0.2)
  }
}
