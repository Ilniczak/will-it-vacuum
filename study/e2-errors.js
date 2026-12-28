// The report of E2, last part: which measure of the error goes with the loss, where the missed floor is, how long errors last, and every number.
import { readFile } from 'node:fs/promises'
import { CONDITIONS, yardstick } from './conditions.js'
import { TIMES } from './drive.js'
import { causeBars, maps, memoryCurves, scatter } from './figures.js'
import { LAGS } from './metrics.js'
import {
  COLOURS,
  MAIN,
  cm,
  colourOf,
  gaveUp,
  homely,
  homesIn,
  label,
  more,
  nameOf,
  numbers,
  percent,
  picture,
  stayed,
  whoOf
} from './runs.js'
import { describe, mean, median, rankCorrelation } from './stats.js'
import { between, fixed, homesOf, table } from './tables.js'
import { keepingOff } from './theory.js'

// The errors of real drones, cars and hands, measured in the same way by real.mjs.
const REAL = JSON.parse(await readFile(new URL('./real.json', import.meta.url)))

// An error that only the steering has is not the error of a position, and a robot whose map is told of its errors is another robot.
const comparable = (id) => yardstick(id) === 'perfect' && !CONDITIONS[id].split && !CONDITIONS[id].known,
  MEASURES = {
    ate: 'absolute',
    aligned: 'after the best shift and turn',
    perMetre: 'per metre',
    passToPass: 'from pass to pass'
  }
/** Which measure of the error tells best how much floor is lost? */
export function sizes({ ask, loss }) {
  const ids = Object.keys(CONDITIONS).filter((id) => comparable(id) && loss(MAIN, id).length)
  if (ids.length < 3) return null
  const homes = [...new Set(ids.flatMap((id) => loss(MAIN, id).map((h) => h.home)))],
    lists = Object.fromEntries(
      ['loss', ...Object.keys(MEASURES)].map((key) => [
        key,
        ids.map(
          (id) =>
            new Map(
              homely(ask(MAIN, id, 'perfect'), key === 'loss' ? more : ([r]) => 100 * r[key]).map((h) => [
                h.home,
                h.value
              ])
            )
        )
      ])
    ),
    at = (key, home) => lists[key].map((m) => m.get(home)),
    full = homes.filter((h) => at('loss', h).every((v) => v !== undefined)),
    ranked = Object.entries(MEASURES).map(([key, name]) => {
      const v = full.map((h) => rankCorrelation(at('loss', h), at(key, h))).filter((v) => v !== null)
      return { key, name, ...describe(v) }
    }),
    frame = (key, xLabel, title) => ({
      title,
      xLabel,
      yLabel: 'floor lost, points',
      dots: ids.flatMap((id, k) =>
        full.map((home) => ({
          x: lists[key][k].get(home),
          y: lists.loss[k].get(home),
          kind: `${colourOf(id)} faint`,
          name: `${home}, ${label(id)}: ${fixed(lists.loss[k].get(home))} points at ${fixed(lists[key][k].get(home))} cm`
        }))
      )
    })
  return {
    data: { ranks: ranked },
    text: [
      '### Which measure of the error goes with the loss?',
      `H2, a description. Rank correlation within a home over ${ids.length} conditions, mean over ${homesOf(full.length)}. The answer depends on the conditions we picked, so nothing is tested.`,
      table(
        ['Size of the error', 'Rank correlation', '95 % interval', 'Median'],
        ranked.map((r) => [r.name, fixed(r.mean, 2), between(r.interval, 2), fixed(r.median, 2)])
      ),
      picture('e2-error')
    ],
    figures: {
      'e2-error': scatter(
        [
          frame('ate', 'absolute error, cm', 'Against the absolute error'),
          frame('perMetre', 'error per metre, cm', 'Against the error per metre')
        ],
        {
          title: 'Floor lost against the size of the error',
          note: `One dot per home and condition (${whoOf(MAIN, full.length)}, simulated).`,
          keys: COLOURS
        }
      )
    }
  }
}

/** Where the missed floor is. */
export function causes({ ask, of }) {
  const ids = Object.keys(CONDITIONS).filter((id) => (id === 'perfect' || comparable(id)) && of(MAIN, id).length),
    // How much nearer a robot sees the walls on its own map, times the length of all walls, against the strips it really leaves.
    strips = ids.slice(1).map((id) => {
      const runs = ask(MAIN, id, 'perfect'),
        over = (value) => mean(numbers(homely(runs, value)))
      return {
        condition: id,
        found: over(([r, told]) => 100 * (r.missed.edge / r.reachable - told.missed.edge / told.reachable)),
        said: over(([r, told]) => 100 * keepingOff(told.wallMean - r.wallMean, r.edges, r.reachable)),
        nearer: over(([r, told]) => 100 * (told.wallMean - r.wallMean))
      }
    }),
    pictured = ids.flatMap((id) => of(MAIN, id).filter((r) => r.map))
  if (!strips.length) return null
  return {
    data: { strips },
    text: [
      '### Where the missed floor is',
      picture('e2-causes'),
      'Where the strips along edges come from. A robot that sees the walls nearer than they are, on its own map, keeps away from them by as much. That distance times the metres of edge per square metre gives the last column. It explains the strips and does not predict them, because the robot steers by the same map. Points of floor, more than when it is told its place.',
      table(
        ['Condition', 'Homes', 'Walls nearer by, cm', 'Strips, as measured', 'By arithmetic'],
        strips.map((d) => [
          label(d.condition),
          homesIn(of(MAIN, d.condition)),
          fixed(d.nearer),
          fixed(d.found),
          fixed(d.said)
        ])
      ),
      ...(pictured.length ? [picture('e2-maps')] : [])
    ],
    figures: {
      'e2-causes': causeBars(
        ids.map((id) => ({
          label: `${label(id)} (${homesIn(of(MAIN, id))})`,
          parts: Object.fromEntries(
            ['edge', 'lanes', 'never'].map((why) => [
              why,
              mean(numbers(homely(ask(MAIN, id), ([r]) => r.missed[why] / r.reachable)))
            ])
          )
        })),
        {
          title: 'Where the missed floor is',
          note: `Mean share of the floor within reach that stayed dirty (${nameOf(MAIN)}, simulated). In brackets: how many homes it is the mean of.`
        }
      ),
      ...(pictured.length && {
        'e2-maps': maps(
          pictured.map((r) => ({
            map: r.map,
            title: label(r.condition),
            note: `${fixed(100 * r.share)} % really clean, it believes ${fixed(100 * r.believed)} %${r.condition === 'perfect' ? '' : `; off by ${fixed(100 * r.ate)} cm`}`
          })),
          {
            title: 'One home, one robot, four ways of knowing where it is',
            note: `Where the brush really went (${MAIN.brain}, home ${pictured[0].home}, simulated). "Off by" is the root mean square of the position error. Grey floor is left out of the count, also behind a way so narrow that a robot gets through it only now and then.`
          }
        )
      })
    }
  }
}

/** Does an error last, and does it come back with the place? */
export function lasts({ of, count }) {
  const ids = [
      'scan',
      'by place',
      'own order',
      'blocks 20',
      'blocks 5',
      'blocks 1',
      'shuffled',
      'slow',
      'white'
    ].filter((id) => of(MAIN, id).length),
    remembers = (list) =>
      LAGS.map((_, k) => {
        const v = list.map((r) => r.memory[k]).filter((v) => v !== null)
        return v.length ? mean(v) : null
      }),
    shown = [1, 2, 3, 5], // which of the LAGS stand in the table
    line = (name, n, memory, back) => [name, n, ...shown.map((k) => fixed(memory[k], 2)), fixed(back, 2)],
    drones = REAL.runs.filter((r) => r.run.startsWith('EuRoC'))
  if (!ids.length) return null
  return {
    text: [
      '### How long an error lasts',
      'Share of the error that is still there after a while, and how different the errors of two visits to a place are: 0 the same again, 1 as different as any two moments. The real systems are drones, a car and a hand with cameras; their files are public (see study/real.mjs). None of them is a vacuum with a laser.',
      table(
        ['Whose error', 'Runs', ...shown.map((k) => `after ${LAGS[k]} s`), 'Two visits'],
        [
          ...ids.map((id) => {
            const own = of(MAIN, id)
            return line(
              `simulated: ${label(id)}`,
              own.length,
              remembers(own),
              mean(own.map((r) => r.repeats).filter((v) => v !== null))
            )
          }),
          ...REAL.groups.map((g) => line(`real: ${g.group}`, g.runs, g.memory, g.repeats))
        ]
      ),
      picture('e2-memory')
    ],
    figures: {
      'e2-memory': memoryCurves(
        [
          ...drones.map((r) => ({ kind: 'z', lags: LAGS, values: r.memory })),
          {
            label: 'real drones, middle',
            kind: 'z',
            lags: LAGS,
            values: LAGS.map((_, k) => median(drones.map((r) => r.memory[k]).filter((v) => v !== null)))
          },
          ...[
            ['scan', 'a'],
            ['own order', 'b'],
            ['blocks 5', 'b dashed'],
            ['shuffled', 'b']
          ]
            .filter(([id]) => ids.includes(id))
            .map(([id, kind]) => ({ label: label(id), kind, lags: LAGS, values: remembers(of(MAIN, id)) }))
        ],
        {
          title: 'How long an error lasts',
          note: `Share of the position error still there after a while (autocorrelation). In colour: simulated, mean over ${homesOf(count(MAIN))} (${MAIN.brain}). Grey: ${drones.length} flights of real drones that find their way with cameras (EuRoC data, results published by the University of Zurich). They last one to three minutes, so what they say about 30 seconds and more is weak.`
        }
      )
    }
  }
}

/** Every number, for looking things up. */
export function all({ ask, of, loss, groups }) {
  const text = ['### All numbers'],
    data = []
  for (const g of groups) {
    const ids = Object.keys(CONDITIONS).filter((id) => of(g, id).length)
    text.push(
      `**${nameOf(g)}.** Gave up: did not get back to the dock, or did with more than a tenth of the floor never visited. Time ran out: still busy after 90 minutes.`,
      table(
        [
          'Condition',
          'Homes',
          'Runs',
          'Clean, %',
          'It believes, %',
          'Floor lost',
          '95 % interval',
          'Median',
          'Gave up',
          'Lost without them',
          'Median',
          'Time ran out',
          ...TIMES.map((t) => `Clean after ${t} min, %`),
          'Minutes'
        ],
        ids.map((id) => {
          const own = of(g, id),
            l = loss(g, id),
            d = yardstick(id) && l.length ? describe(numbers(l)) : null,
            kept = d ? homely(ask(g, id, yardstick(id)).filter(stayed)) : []
          if (d) data.push({ ...g, condition: id, ...d })
          return [
            label(id),
            homesIn(own),
            own.length,
            fixed(100 * mean(own.map((r) => r.share))),
            fixed(100 * mean(own.map((r) => r.believed))),
            d ? fixed(d.mean) : '',
            d ? between(d.interval) : '',
            d ? fixed(d.median) : '',
            own.filter(gaveUp).length,
            kept.length ? `${fixed(mean(numbers(kept)))} (${homesOf(kept.length)})` : '',
            kept.length ? fixed(median(numbers(kept))) : '',
            own.filter((r) => r.end === 'time is up').length,
            ...TIMES.map((t) => fixed(100 * mean(own.map((r) => r.at[t])))),
            fixed(mean(own.map((r) => r.minutes)), 0)
          ]
        })
      ),
      'How wrong it was, cm, means over runs. The made-up errors have the size given for x and y each, and half a degree for the heading.',
      table(
        [
          'Condition',
          'Absolute',
          'Aligned',
          'Per metre',
          'Pass to pass',
          'To the wall, mean',
          'To the wall, size',
          'Beside the lane',
          'Standing',
          'Bumps',
          'Looked again'
        ],
        ids.map((id) => {
          const own = of(g, id),
            still = own.map((r) => r.standing).filter((v) => v !== null)
          return [
            label(id),
            ...['ate', 'aligned', 'perMetre', 'passToPass', 'wallMean', 'walls', 'crossTrack'].map((k) => cm(own, k)),
            still.length ? percent(mean(still)) : '',
            fixed(mean(own.map((r) => r.bumps))),
            fixed(mean(own.map((r) => r.again)))
          ]
        })
      )
    )
  }
  const pairs = homely(ask(MAIN, 'shuffled', 'own order'))
  if (pairs.length) {
    const by = (id, key, times = 1) =>
        new Map(homely(ask(MAIN, id), ([r]) => times * (r[key] ?? 0)).map((h) => [h.home, h.value])),
      [recorded, own, shuffled, bond] = [
        by('scan', 'ate', 100),
        by('own order', 'ate', 100),
        by('shuffled', 'ate', 100),
        by('own order', 'repeats')
      ]
    text.push(
      `Home by home, the primary question (${nameOf(MAIN)}). Bond with the place: 0 if the replayed error was the same again at the same place, 1 if it had nothing to do with it.`,
      table(
        [
          'Home',
          'Shuffled minus own order, points',
          'Recorded error, cm',
          'Reached in own order, cm',
          'Reached shuffled, cm',
          'Bond with the place'
        ],
        pairs.map(({ home, value }) => [
          home,
          fixed(value),
          ...[recorded, own, shuffled].map((m) => fixed(m.get(home))),
          fixed(bond.get(home), 2)
        ])
      )
    )
  }
  return { data: { conditions: data }, text }
}
