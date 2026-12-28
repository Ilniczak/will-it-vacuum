// What arithmetic says, without any simulation. The study checks its simulator against these before it believes it.

const density = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI)

/** The share of a normal distribution above x. By the series near the middle and by the continued fraction further out. */
export function above(x) {
  if (x < 0) return 1 - above(-x)
  if (x > 3) {
    let f = 0
    for (let k = 60; k > 0; k--) f = k / (x + f)
    return density(x) / (x + f)
  }
  let term = x,
    sum = x
  for (let k = 1; Math.abs(term) > 1e-17; k++) sum += term *= (x * x) / (2 * k + 1)
  return 0.5 - density(x) * sum
}

/** How much a normally distributed error with SD 1 is above k on average, counting everything below as nothing. */
export const beyond = (k) => density(k) - k * above(k)

/**
 * The share of floor missed along edges in one pass, when the robot is off by a normal error of `sd` metres across them.
 * @param edge  metres of edge
 * @param area  square metres of floor it could reach
 */
export const alongEdges = (sd, edge, area) => (sd / Math.sqrt(2 * Math.PI)) * (edge / area)

/** The share of floor left as strips by a robot that keeps `off` metres farther from every edge than it has to. */
export const keepingOff = (off, edge, area) => (off * edge) / area

/** The share of floor missed between lanes: `apart` is the size of the sideways difference between two neighbours, pass to pass. */
export function betweenLanes(apart, pitch, brush) {
  if (!apart) return Math.max(0, pitch - brush) / pitch
  return (apart * beyond((brush - pitch) / apart)) / pitch
}

/** Metres that furniture has to move at least, all moves together, before a way `width` wide lets a robot of diameter `robot` through. */
export const leastShift = (width, robot) => Math.max(0, robot - width)

/** Fits share = 1 - exp(-distance / k), least squares, for a robot that drives at random. */
export function saturation(points) {
  const off = (k) => points.reduce((s, [d, share]) => s + (share - 1 + Math.exp(-d / k)) ** 2, 0),
    mean = points.reduce((s, p) => s + p[1], 0) / points.length,
    all = points.reduce((s, p) => s + (p[1] - mean) ** 2, 0),
    golden = (Math.sqrt(5) - 1) / 2
  let lo = 1e-3,
    hi = 4 * Math.max(...points.map((p) => p[0]))
  while (hi - lo > 1e-7 * hi) {
    const a = hi - golden * (hi - lo),
      b = lo + golden * (hi - lo)
    if (off(a) < off(b)) hi = b
    else lo = a
  }
  const k = (lo + hi) / 2
  return { k, r2: 1 - off(k) / all }
}
