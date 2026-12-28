// Where other people's robots, drones and cars thought they were, and where they really were: public files with a ground truth. They
// answer one question: does a real position error last, and does it come back when the robot does? Our own errors are measured the same
// way, by metrics.js.
import { memory, repeats, revisits } from './metrics.js'

const STEP = 0.2 // seconds, as often as our robot looks around
const TOLD = 0.05 // seconds: further from any true position than that, a moment does not count

/** Rows of a text file with one moment per line: [[time, x, y, z], ...]. KITTI files hold a matrix per line and their times elsewhere. */
export function read(text, times = null) {
  const rows = text
    .split('\n')
    .filter((l) => l.trim() && !/^[#%]/.test(l))
    .map((l) =>
      l
        .trim()
        .split(/[\s,]+/)
        .map(Number)
    )
  if (!times) return rows.map((r) => r.slice(0, 4))
  const t = times.trim().split('\n').map(Number)
  return rows.map((r, i) => [t[i], r[3], r[7], r[11]])
}

/** The columns 1 to 3 of a track at some moments, straight in between. null where the track has nothing near. */
export function at(track, moments, near = Infinity) {
  let k = 0
  return moments.map((t) => {
    while (k < track.length - 2 && track[k + 1][0] <= t) k++
    const a = track[k],
      b = track[k + 1]
    if (t < a[0] || t > b[0] || Math.min(t - a[0], b[0] - t) > near) return null
    const f = (t - a[0]) / (b[0] - a[0] || 1)
    return [1, 2, 3].map((q) => a[q] + (b[q] - a[q]) * f)
  })
}

/** The turn and shift that bring points `from` onto points `to` as well as it goes, without changing their size (Horn 1987). */
export function onto(from, to) {
  const n = from.length,
    middle = (p) => [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / n),
    a = middle(from),
    b = middle(to),
    S = [0, 1, 2].map((i) => [0, 1, 2].map((j) => from.reduce((s, p, k) => s + (p[i] - a[i]) * (to[k][j] - b[j]), 0)))
  // The best turn, as a quaternion, is the main axis of this matrix.
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S,
    [w, x, y, z] = mainAxis([
      [xx + yy + zz, yz - zy, zx - xz, xy - yx],
      [yz - zy, xx - yy - zz, xy + yx, zx + xz],
      [zx - xz, xy + yx, yy - xx - zz, yz + zy],
      [xy - yx, zx + xz, yz + zy, zz - xx - yy]
    ]),
    R = [
      [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
      [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
      [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]
    ]
  return (p) => R.map((r, i) => r[0] * (p[0] - a[0]) + r[1] * (p[1] - a[1]) + r[2] * (p[2] - a[2]) + b[i])
}
// The eigenvector of the largest eigenvalue of a symmetric matrix, by Jacobi's rotations.
function mainAxis(A) {
  const n = A.length,
    V = A.map((_, i) => A.map((_, j) => +(i === j)))
  for (let round = 0; round < 50; round++)
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (!A[p][q]) continue
        const d = (A[q][q] - A[p][p]) / (2 * A[p][q]),
          t = (d < 0 ? -1 : 1) / (Math.abs(d) + Math.sqrt(d * d + 1)),
          c = 1 / Math.sqrt(t * t + 1),
          s = t * c
        for (let k = 0; k < n; k++) [A[k][p], A[k][q]] = [c * A[k][p] - s * A[k][q], s * A[k][p] + c * A[k][q]]
        for (let k = 0; k < n; k++) [A[p][k], A[q][k]] = [c * A[p][k] - s * A[q][k], s * A[p][k] + c * A[q][k]]
        for (let k = 0; k < n; k++) [V[k][p], V[k][q]] = [c * V[k][p] - s * V[k][q], s * V[k][p] + c * V[k][q]]
      }
  const best = A.reduce((m, r, i) => (r[i] > A[m][m] ? i : m), 0)
  return V.map((r) => r[best])
}

/**
 * How long the error of one run lasts, and whether it is the same when the robot comes back.
 * @param believed, real  tracks as read() gives them
 * @param near            metres: how close counts as the same place
 * @returns { seconds, ate, memory, repeats, pairs }: see memory() and repeats() in metrics.js; `repeats` is null when it hardly came back
 */
export function lasting(believed, real, near = 0.3) {
  const true_ = at(
      real,
      believed.map((p) => p[0]),
      TOLD
    ),
    kept = believed.map((_, i) => i).filter((i) => true_[i]),
    from = kept.map((i) => believed[i].slice(1)),
    to = kept.map((i) => true_[i]),
    move = onto(from, to),
    track = kept.map((i, k) => {
      const p = move(from[k])
      return [believed[i][0], ...p.map((v, q) => v - to[k][q])]
    }),
    [first, last] = [track[0][0], track.at(-1)[0]],
    time = Array.from({ length: Math.floor((last - first) / STEP) }, (_, k) => first + k * STEP),
    error = at(track, time),
    place = at(real, time),
    columns = (rows) => [0, 1, 2].map((q) => Float64Array.from(rows, (r) => r[q])),
    e = columns(error),
    pairs = revisits(time, columns(place), near)
  return {
    seconds: last - first,
    ate: Math.sqrt(track.reduce((s, r) => s + r[1] ** 2 + r[2] ** 2 + r[3] ** 2, 0) / track.length),
    memory: memory(e, STEP),
    repeats: pairs.length / 2 >= 50 ? repeats(e, pairs) : null,
    pairs: pairs.length / 2
  }
}
