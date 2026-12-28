// The report of E2, second part: made-up noise. White noise and what a filter leaves of it, errors that stay, and how much hangs on the way we
// draw it.
import { perHome, versus } from './figures.js'
import {
  COLOURS,
  MAIN,
  above,
  besides,
  called,
  cm,
  gaveUp,
  half,
  homely,
  inCells,
  itsMedian,
  label,
  lossRows,
  manyOf,
  more,
  nameOf,
  numbers,
  percent,
  picture,
  whoOf,
  withInterval
} from './runs.js'
import { describe, interval, mean, median } from './stats.js'
import { between, fixed, homesOf, table } from './tables.js'

/** Noise that is new at every look, as papers on cleaning paths use it, and what a filter leaves of it. */
export function noise({ ask, loss, groups, margins, of }) {
  const asked = groups.filter((g) => ask(g, 'white', 'perfect').length)
  if (!asked.length) return null
  const lines = asked.map((g) => {
      const [raw, filtered, live] = ['white', 'white, filter', 'scan'].map((id) => loss(g, id))
      return { g, raw, filtered, live, more: homely(ask(g, 'white', 'scan')) }
    }),
    // Half of what the raw noise costs, less what is left behind the filter: above 0 the filter has removed more than half.
    halves = ['flatbot', 'snake', 'ba'].map((brain) => ({
      brain,
      values: numbers(
        homely(
          ask({ ...MAIN, brain }, 'white', 'white, filter', 'perfect'),
          ([raw, filtered, told]) => 100 * (margins.left * (told.share - raw.share) - (told.share - filtered.share))
        )
      )
    })),
    tests = halves.filter((h) => h.values.length).map((h) => ({ ...h, ...above(h.values) })),
    worst = tests.reduce((a, b) => (b.interval[0] < a.interval[0] ? b : a), tests[0]),
    main = lines.find(({ g }) => g.brain === MAIN.brain && g.kind === MAIN.kind),
    // Stage 1 may have more homes than the noise: then the two stand side by side and speak of different homes.
    wider = lines
      .filter((l) => l.live.length !== l.raw.length)
      .map((l) => ` ${nameOf(l.g)}: noise in ${homesOf(l.raw.length)}, "finds its place itself" in ${l.live.length}.`)
      .join(''),
    left = ({ raw, filtered }) => mean(numbers(filtered)) / mean(numbers(raw)),
    H1 = main?.more.length && above(numbers(main.more), margins.edge)
  return {
    found: {
      ...(H1 && {
        H1: {
          ...H1,
          note: `${besides(ask(MAIN, 'white', 'scan'))} Absolute error ${cm(of(MAIN, 'white'), 'ate')} cm with white noise and ${cm(of(MAIN, 'scan'), 'ate')} cm for the robot that finds its place itself. They were not made equal; that is what H8 is for.`
        }
      }),
      ...(tests.length === 3 && {
        H9: {
          value: worst.value,
          interval: worst.interval,
          chance: Math.max(...tests.map((t) => t.chance)),
          holds: tests.every((t) => t.holds),
          n: worst.n,
          brains: Object.fromEntries(tests.map((t) => [called(t.brain), t.holds])),
          note: `${itsMedian({ mean: worst.value, median: median(worst.values) })} The figures are those of the brain that is nearest to failing: ${margins.left} x loss without the filter, less the loss with it.`
        }
      })
    },
    data: {
      noise: lines.map((l) => ({
        ...l.g,
        ...Object.fromEntries(
          ['raw', 'filtered', 'live', 'more'].map((k) => [k, l[k].length ? describe(numbers(l[k])) : null])
        )
      }))
    },
    text: [
      '### White noise, and what a filter leaves of it',
      `Noise of 3 cm for x and y each, new at every look, once taken as it comes and once behind a filter. The filter is a plain Kalman filter that weighs each position against what the wheels say. It is told how big the noise is.${wider && `${wider} The last two columns take only homes that have both.`}`,
      table(
        [
          'Robot and homes',
          'White noise',
          'Median',
          'Behind a filter',
          'Median',
          'Left over',
          'Finds its place itself',
          'Median',
          'White noise minus that',
          'Median'
        ],
        lines.map((l) => [
          nameOf(l.g),
          ...inCells(l.raw),
          ...inCells(l.filtered),
          l.filtered.length ? percent(left(l)) : '',
          ...inCells(l.live),
          ...inCells(l.more)
        ])
      ),
      picture('e2-white')
    ],
    figures: {
      'e2-white': versus(
        lines.map((l) => ({
          label: nameOf(l.g),
          marks: [l.live, l.raw, l.filtered].map((values, k) => ({
            kind: 'abc'[k],
            values,
            mean: values.length ? mean(numbers(values)) : null
          }))
        })),
        [
          { label: 'finds its place itself', kind: 'a' },
          { label: 'told its place, white noise of 3 cm', kind: 'b' },
          { label: 'the same behind a filter', kind: 'c' }
        ],
        {
          title: 'White noise, with and without a filter',
          note: `Floor lost against a robot that is told its place, one dot per home, simulated. Upright line: mean.${wider}`,
          xLabel: 'floor lost, points',
          most: 40
        }
      )
    }
  }
}

/** An error that stays, once shared by the map and once not. */
export function lasting(it) {
  const { ask, of, loss } = it,
    ids = ['offset', 'offset steering', 'slow', 'slow steering', 'white', 'white steering'].filter(
      (id) => loss(MAIN, id).length
    ),
    rows = lossRows(it, ids),
    pairs = ask(MAIN, 'offset steering', 'offset'),
    slow = ask(MAIN, 'slow steering', 'slow')
  if (!pairs.length) return null
  return {
    found: {
      H3: {
        ...above(numbers(homely(pairs))),
        note: `${besides(pairs)}${slow.length ? ` Slow noise (60 s), described and not tested: ${withInterval(describe(numbers(homely(slow))))}. ${besides(slow)}` : ''}`
      }
    },
    text: [
      '### An error that stays',
      'In path following a lasting error did more harm than a fast one (Raghavan and Singh 2026). There the path is given in the world. A cleaning robot plans on the map it has drawn itself, and that map can be off by as much. All errors here have the same size, 4.2 cm. "True map": only the steering is wrong. Beside the lane: how far the robot really was from the line it meant to drive.',
      table(
        ['Condition', 'Floor lost', '95 % interval', 'Median', 'Error, cm', 'Beside the lane, cm'],
        ids.map((id) => {
          const l = describe(numbers(loss(MAIN, id)))
          return [
            label(id),
            fixed(l.mean),
            between(l.interval),
            fixed(l.median),
            cm(of(MAIN, id), 'ate'),
            cm(of(MAIN, id), 'crossTrack')
          ]
        })
      ),
      picture('e2-lasting')
    ],
    figures: {
      'e2-lasting': perHome(rows, {
        title: 'An error that stays, shared by the map and not shared',
        note: `Floor lost against a robot that is told its place, one dot per home (${whoOf(MAIN, manyOf(rows.map((r) => r.n)))}, simulated). Cross: mean with 95 % interval. All errors have the same size.`,
        xLabel: 'floor lost, points',
        most: 20
      })
    }
  }
}

const REST = [
  'planner 1',
  'planner 2',
  'planner 5',
  'white 0.5 s',
  'white 1 s',
  'white metre',
  'white known',
  'scan even',
  'good',
  'stress',
  'wheels'
]
/** How much hangs on the choices we made. */
export function rest(it) {
  const { of, loss, count } = it,
    ids = REST.filter((id) => loss(MAIN, id).length),
    rows = lossRows(it, ids)
  if (!ids.length) return null
  return {
    text: [
      '### How much hangs on our choices',
      'Noise that only the planner gets, while map and score are at the true position, is the way Jonnarth et al. test theirs. Their planner was trained with noise, ours was not. CARE, C* and TRACE do not say how often they draw their noise; ours comes at every look, five times a second, unless it says otherwise. The laser of the robot takes everything for up to a few hundredths longer or shorter; the even one does not. Good and poor sensors are compared with a robot that has the same laser and is told its place.',
      table(
        [
          'Condition',
          'Floor lost',
          '95 % interval',
          'Median',
          'Gave up',
          '90 % after, min',
          '99 % after, min',
          'Error, cm'
        ],
        ids.map((id) => {
          const l = describe(numbers(loss(MAIN, id))),
            own = of(MAIN, id)
          return [
            label(id),
            fixed(l.mean),
            between(l.interval),
            fixed(l.median),
            `${own.filter(gaveUp).length} of ${own.length}`,
            half(own.map((r) => r.to90)),
            half(own.map((r) => r.to99)),
            cm(own, 'ate')
          ]
        })
      ),
      `Told its place, the same robot has 90 % after ${half(of(MAIN, 'perfect').map((r) => r.to90))} minutes and 99 % after ${half(of(MAIN, 'perfect').map((r) => r.to99))} (medians over its runs in ${homesOf(count(MAIN))}; "never" if less than half of the runs got there).`,
      picture('e2-rest')
    ],
    figures: {
      'e2-rest': perHome(rows, {
        title: 'Other noise, other sensors',
        note: `Floor lost against a robot with the same laser that is told its place, one dot per home (${whoOf(MAIN, manyOf(rows.map((r) => r.n)))}, simulated). Cross: mean with 95 % interval.`,
        xLabel: 'floor lost, points',
        keys: COLOURS.slice(0, 2),
        most: 40
      })
    }
  }
}
