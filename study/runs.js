// Asks the runs of E2: which robots had the same home, the same brain and the same luck, and how they differ. The parts of the report share
// this, and so do their words and colours.
import { CONDITIONS } from './conditions.js'
import { bootstrap, chanceBelow, describe, interval, mean, median } from './stats.js'
import { between, fixed, homesOf } from './tables.js'

export const KINDS = ['generated homes', 'ProcTHOR houses'],
  kindOf = (home) => KINDS[+home.startsWith('procthor')],
  MAIN = { brain: 'flatbot', kind: KINDS[0] },
  OTHER = { ...MAIN, kind: KINDS[1] },
  called = (brain) => (brain === 'ba' ? 'BA*' : brain),
  nameOf = ({ brain, kind }) => `${called(brain)}, ${kind}`,
  /** "flatbot in 10 generated homes" */
  whoOf = ({ brain, kind }, homes) => `${called(brain)} in ${homes} ${homes === 1 ? kind.slice(0, -1) : kind}`,
  label = (id) => CONDITIONS[id].label,
  numbers = (homes) => homes.map((h) => h.value),
  // A robot that goes home and leaves out whole rooms has given up as well, even if it does not know it.
  gaveUp = (r) => !['docked', 'done'].includes(r.end) || r.missed.never > 0.1 * r.reachable,
  stayed = (runs) => !runs.some(gaveUp),
  /** Points of the floor that the first robot leaves dirty and the second does not. */
  more = ([a, b]) => 100 * (b.share - a.share)

/** @returns ask({ brain, kind }, ...conditions) → lists of runs, one for each condition, that had the same home, brain and luck */
export function asker(rows) {
  const key = ({ home, brain, seed }, condition) => [home, brain, seed, condition].join('|'),
    by = new Map(rows.map((r) => [key(r, r.condition), r]))
  return ({ brain, kind }, first, ...others) =>
    rows
      .filter((r) => r.condition === first && r.brain === brain && kindOf(r.home) === kind)
      .map((r) => [r, ...others.map((id) => by.get(key(r, id)))])
      .filter((runs) => runs.every(Boolean))
}
/** One value for every home, the mean over its seeds: [{ home, value }]. */
export function homely(lists, value = more) {
  const homes = new Map()
  for (const runs of lists) homes.set(runs[0].home, [...(homes.get(runs[0].home) ?? []), value(runs)])
  return [...homes].map(([home, list]) => ({ home, value: mean(list) }))
}

// By the plan the median stands beside every mean, and where the two part by more than a point the same sentence says so.
const apart = ({ mean, median }) =>
  Math.abs(mean - median) > 1 ? ` (mean and median part by ${fixed(Math.abs(mean - median))} points)` : ''
/** The median as a part of a sentence, and as a sentence of its own for a verdict that has no other place for it. */
export const middle = (d) => fixed(d.median) + apart(d),
  itsMedian = (d) => `Median ${fixed(d.median)} points${apart(d)}.`

/** What the mean of a difference does not say: its middle, how many homes go along, and whether a few robots that gave up made it. */
export function besides(pairs) {
  const all = numbers(homely(pairs)),
    steady = pairs.filter(([a, b]) => stayed([a, b])),
    kept = numbers(homely(steady)),
    said = `Median ${middle({ mean: mean(all), median: median(all) })}, above 0 in ${all.filter((v) => v > 0).length} of ${homesOf(all.length)}.`
  if (steady.length === pairs.length || !kept.length) return said
  return `${said} Without the runs that gave up: ${inFull(describe(kept))}, ${homesOf(kept.length)}.`
}

/** A claim that something is above a border: the lower end of the 95 % interval decides. */
export function above(values, border = 0) {
  const b = bootstrap(values),
    [lo, hi] = interval(b),
    chance = Math.min(1, 2 * chanceBelow(b, border))
  return { value: b.value, interval: [lo, hi], chance, holds: lo > border, n: values.length }
}
/**
 * What a difference says. Equal takes more than an interval that holds 0: the 90 % interval has to lie within `same` points of it. A
 * difference can be there for certain and still be as small as that.
 */
export function read(values, same) {
  const d = describe(values),
    [lo, hi] = d.interval,
    sign = lo > 0 ? 1 : hi < 0 ? -1 : 0,
    equal = d.narrow[0] > -same && d.narrow[1] < same,
    word = ['less', 'not decided', 'more'][sign + 1]
  return { ...d, sign, equal, says: !equal ? word : sign ? `${word}, by less than a point` : 'equal within a point' }
}
export const withInterval = (d) => (d.n > 1 ? `${fixed(d.mean)} (${between(d.interval)})` : fixed(d.mean)),
  inFull = (d) => `${withInterval(d)}, median ${middle(d)}`,
  /** The same for a list of homes, as two cells of a table. */
  inCells = (homes) => {
    const d = homes.length && describe(numbers(homes))
    return d ? [withInterval(d), fixed(d.median)] : ['', '']
  },
  percent = (v) => `${fixed(100 * v, 0)} %`,
  picture = (name) => `![](figures/${name}.svg)`,
  /** From the smallest to the largest. */
  span = (values, digits = 1) => between([Math.min(...values), Math.max(...values)], digits),
  /** How many homes there are in a list of runs. */
  homesIn = (runs) => new Set(runs.map((r) => r.home)).size,
  /** Of how many homes a figure speaks: one number, or from the fewest to the most if its rows differ. */
  manyOf = (counts) => (new Set(counts).size > 1 ? span(counts, 0) : (counts[0] ?? 0)),
  /** The time by which half of the runs were there; those that never got there are the slowest of all. */
  half = (list) => {
    const m = median(list.map((v) => v ?? Infinity))
    return Number.isFinite(m) ? fixed(m, 0) : 'never'
  },
  /** Centimetres, the mean over runs. */
  cm = (runs, key) => {
    const v = runs.map((r) => r[key]).filter((v) => v !== null)
    return v.length ? fixed(100 * mean(v)) : ''
  }

export const COLOURS = [
    { label: 'finds its place itself', kind: 'a' },
    { label: 'told its place, with an error put in', kind: 'b' },
    { label: 'the same behind a filter', kind: 'c' }
  ],
  colourOf = (id) => (CONDITIONS[id].filter ? 'c' : CONDITIONS[id].locate ? 'a' : 'b'),
  /** A row of a figure: a dot for every home, their mean and their median. */
  row = (label, kind, homes) => ({ label, kind, values: homes, ...describe(numbers(homes)) }),
  lossRows = ({ loss }, ids) => ids.map((id) => row(label(id), colourOf(id), loss(MAIN, id))).filter((r) => r.n)
