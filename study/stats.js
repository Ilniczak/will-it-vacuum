// The statistics of the study. The home is the unit: runs in one home are not independent, so they are averaged first, and what is drawn
// again and again for the intervals is always a whole home.
import { random } from '../src/vacuum.js'

export const DRAWS = 10_000

export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
export const spread = (a) => {
  const m = mean(a)
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1))
}
const rising = (a, b) => a - b
/** Between two values it takes the point in between, in proportion, and next to an endless one the endless one. */
export function quantile(sorted, q) {
  const at = (sorted.length - 1) * q,
    i = Math.floor(at),
    [a, b] = [sorted[i], sorted[Math.min(i + 1, sorted.length - 1)]]
  if (Number.isFinite(b - a)) return a + (b - a) * (at - i)
  return at === i || Math.abs(a) === Infinity ? a : b
}
export const median = (a) => quantile([...a].sort(rising), 0.5)
/**
 * Draws homes with replacement and calculates a figure from every draw.
 * @param homes   one entry per home, whatever `figure` needs
 * @param figure  from a list of homes to a number, or null if this draw has none
 * @returns { value, draws }: the figure for the real homes, and what the draws say it may be, in rising order
 */
export function bootstrap(homes, figure = mean, { draws = DRAWS, seed = 1 } = {}) {
  const u = random(seed),
    n = homes.length,
    some = new Array(n),
    out = [],
    value = figure(homes),
    said = figure === mean ? inErrors(homes, value) : figure
  for (let b = 0; b < draws; b++) {
    for (let i = 0; i < n; i++) some[i] = homes[Math.floor(u() * n)]
    const v = said(some)
    if (v !== null && !Number.isNaN(v)) out.push(v)
  }
  return { value, draws: out.sort(rising) }
}

/**
 * What a draw says about a mean. It is not the mean of the draw but how far that is off, counted in the standard errors of the draw and
 * laid off the other way (this is known as the bootstrap-t). The means themselves make the interval too narrow when there are few homes.
 * And if a few homes lose a lot, they say "less than a point" too easily: from 60 homes 12 times in 100 where it should be 5 and this says
 * it 7 times. A draw that happens to leave out the one home that stands out thinks it knows everything; it may not take its error for less
 * than a quarter of the real one, which makes intervals a lot shorter and no less true. Up to three homes say nothing at all.
 */
function inErrors(homes, value) {
  const errorOf = (a) => spread(a) / Math.sqrt(a.length)
  let side = 1
  if (homes.length < 4) return () => (side = -side) * Infinity
  const error = errorOf(homes)
  return (some) => (error ? value + ((value - mean(some)) / Math.max(errorOf(some), error / 4)) * error : value)
}

/** The interval that holds this share of the draws, from what bootstrap() returns. */
export const interval = ({ draws }, share = 0.95) => [
  quantile(draws, (1 - share) / 2),
  quantile(draws, (1 + share) / 2)
]

/** How likely a figure on the wrong side of a border is: the share of draws at or below `border`. Never quite 0. */
export function chanceBelow({ draws }, border = 0) {
  let n = 0
  while (n < draws.length && draws[n] <= border) n++
  return (n + 1) / (draws.length + 1)
}
export function chanceAbove({ draws }, border = 0) {
  let n = 0
  while (n < draws.length && draws[draws.length - 1 - n] >= border) n++
  return (n + 1) / (draws.length + 1)
}

/** Holm's correction: several questions at once, each with its own chance of a false alarm. Same order as given. */
export function holm(chances) {
  const order = chances.map((_, i) => i).sort((a, b) => chances[a] - chances[b]),
    out = new Array(chances.length)
  let most = 0
  order.forEach((i, k) => (out[i] = most = Math.max(most, Math.min(1, chances[i] * (chances.length - k)))))
  return out
}

/** Places in the order of size, starting with 1. Equal values share the middle place. */
export function ranks(a) {
  const order = a.map((_, i) => i).sort((i, k) => a[i] - a[k]),
    out = new Array(a.length)
  for (let i = 0; i < order.length;) {
    let k = i
    while (k + 1 < order.length && a[order[k + 1]] === a[order[i]]) k++
    for (let q = i; q <= k; q++) out[order[q]] = (i + k) / 2 + 1
    i = k + 1
  }
  return out
}
export function correlation(a, b) {
  const ma = mean(a),
    mb = mean(b)
  let ab = 0,
    aa = 0,
    bb = 0
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb)
    aa += (a[i] - ma) ** 2
    bb += (b[i] - mb) ** 2
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : null
}
/** Spearman's: do the two rise together? null when one of them does not change at all. */
export const rankCorrelation = (a, b) => (a.length > 2 ? correlation(ranks(a), ranks(b)) : null)

/** What there is to say about a list of differences, one per home. */
export function describe(values) {
  const b = bootstrap(values)
  return {
    n: values.length,
    mean: b.value,
    interval: interval(b),
    narrow: interval(b, 0.9), // for saying that two things are the same
    median: median(values),
    spread: values.length > 1 ? spread(values) : null,
    least: Math.min(...values),
    most: Math.max(...values)
  }
}
