// The report of E2, first part: does the order of the errors matter, and could something else explain what we see?
import { TIMES } from './drive.js'
import { perHome, scatter } from './figures.js'
import {
  COLOURS,
  besides,
  MAIN,
  OTHER,
  above,
  cm,
  homely,
  inCells,
  inFull,
  itsMedian,
  label,
  lossRows,
  middle,
  more,
  nameOf,
  numbers,
  percent,
  picture,
  read,
  row,
  span,
  stayed,
  whoOf
} from './runs.js'
import { bootstrap, chanceAbove, chanceBelow, correlation, describe, interval, mean, median } from './stats.js'
import { between, fixed, homesOf, table } from './tables.js'

const CHAIN = {
  scan: 'finds its place by laser, and makes the recording',
  'by place': 'the same errors put in from outside, each where it was made',
  'own order': 'each when it was made: they do not belong to a place any more',
  'own order, later': 'the same, begun in the middle: like the shuffled ones they are there from the first look on',
  'blocks 20': 'their order shuffled, 20 s stay together',
  'blocks 5': '5 s stay together',
  'blocks 5 soft': 'the same without a jump from one block to the next',
  'blocks 1': '1 s stays together',
  shuffled: 'every look by itself',
  'own order, filter': 'own order, but weighed against the wheels',
  'shuffled, filter': 'shuffled, but weighed against the wheels',
  'own order, known': 'own order, but the map is told how big the errors are',
  'shuffled, known': 'shuffled, but the map is told how big the errors are'
}

const LATER = 'own order, later'

// The homes in the figure that asks whether the size of the errors matters.
const SIZED = [
  { group: MAIN, shape: 'round' },
  { group: OTHER, shape: 'square' }
]

/** The primary question, and everything that could make its answer wrong. */
export function order(it) {
  const { ask, of, loss, margins, count } = it,
    pairs = ask(MAIN, 'shuffled', 'own order', 'scan')
  if (!pairs.length) return null
  const homes = homely(pairs),
    d = describe(numbers(homes)),
    chain = Object.keys(CHAIN).filter((id) => of(MAIN, id).length),
    // What the two errors were like in the end, home by home.
    byHome = homes.map(({ home, value }) => {
      const own = pairs.filter(([r]) => r.home === home),
        size = (k) => mean(own.map((runs) => runs[k].ate))
      return {
        home,
        value,
        recorded: size(2),
        own: size(1),
        shuffled: size(0),
        bond: mean(own.map(([, r]) => r.repeats ?? 0))
      }
    }),
    alike = (h) => Math.abs(h.shuffled / h.own - 1) <= margins.size,
    unequal = byHome.filter((h) => !alike(h)).length > byHome.length / 4,
    strict = [
      ['All homes', homes],
      ['Without runs that gave up', homely(pairs.filter(([a, b]) => stayed([a, b])))],
      [`Only homes where the two errors came out within ${percent(margins.size)} of each other`, byHome.filter(alike)],
      [
        'Only homes where the error in its own order had nothing left to do with the place',
        byHome.filter((h) => h.bond >= margins.bond)
      ],
      [
        'Counted on all bare floor of the home, also behind ways that count as too narrow',
        homely(pairs, ([a, b]) => 100 * (b.ofAll - a.ofAll))
      ],
      ['Against own order begun in the middle: neither starts without an error', homely(ask(MAIN, 'shuffled', LATER))],
      ...TIMES.map((t) => [`Floor clean after ${t} minutes`, homely(pairs, ([a, b]) => 100 * (b.at[t] - a.at[t]))])
    ].filter(([, list]) => list.length),
    steps = [
      ['shuffled', 'own order', 'the order of the errors (H8)'],
      ['own order', 'by place', 'whether an error stays where it was made'],
      [
        'by place',
        'scan',
        'what only the live robot does: it learns the habits of its wheels, refuses looks that do not fit, and reacts to its own map'
      ],
      ['blocks 5', 'blocks 5 soft', 'the jumps between two blocks'],
      ['own order, filter', 'shuffled, filter', 'the order of the errors behind a filter (H10)'],
      ['shuffled, known', 'own order, known', 'the order of the errors, if the map is told how big they are']
    ].flatMap(([a, b, what]) => {
      const list = homely(ask(MAIN, a, b))
      return list.length ? [{ a, b, what, ...read(numbers(list), margins.same) }] : []
    }),
    [inOrder, place, loop, jumps, filtered] = [
      'shuffled',
      'own order',
      'by place',
      'blocks 5',
      'own order, filter'
    ].map((id) => steps.find((s) => s.a === id)),
    // How much of the difference is there only because the map does not know how wrong the robot is.
    naive = homely(
      ask(MAIN, 'shuffled', 'own order', 'shuffled, known', 'own order, known'),
      ([a, b, c, e]) => more([a, b]) - more([c, e])
    ),
    unaware = naive.length ? read(numbers(naive), margins.same) : null,
    knowing = homely(ask(MAIN, 'shuffled, known', 'own order, known')),
    means = [
      inOrder.sign > 0 &&
        'Shuffled errors cost more than the same errors in their own order. At the same size the order matters, for a robot without a filter.',
      inOrder.equal &&
        place?.sign > 0 &&
        'Shuffled or not, the errors cost the same, and more than by place. What protects is that an error stays where it was made, not the order in time.',
      inOrder.sign > 0 &&
        place?.sign > 0 &&
        'The errors in their own order cost more than the same errors by place. That they no longer belong to a place costs something as well.',
      inOrder.equal && place?.equal && 'Neither the order nor the place matters here.',
      loop?.equal &&
        'Put in by place, the errors cost as much as they cost the live robot. That it reacts to its own errors adds nothing we can measure.',
      loop?.sign > 0 &&
        !loop.equal &&
        'Put in by place, the errors cost more than they cost the live robot: its own loop protects it. So shuffled minus live must not be read as an effect of the order.',
      loop?.sign < 0 &&
        !loop.equal &&
        'Put in by place, the errors cost less than they cost the live robot: its own loop costs floor.',
      jumps?.sign > 0 &&
        'With soft seams the blocks cost less. A part of what shuffling does comes from jumps and not from lost memory.',
      filtered?.sign > 0 &&
        inOrder.sign > 0 &&
        `Behind a filter it is the other way round: there the errors in their own order cost more${filtered.equal ? ', though by less than a point' : ''}. The first sentence must never be said without this one.`,
      filtered?.sign < 0 && 'Behind a filter, too, shuffled errors cost more.',
      unaware?.sign > 0 &&
        inOrder.sign > 0 &&
        `With a map that is told how big the errors are, the difference is ${fixed(unaware.mean)} points smaller (${between(unaware.interval)}), median ${middle(unaware)}. That much of it is the price of a map that does not know how wrong the robot is, and not of the order alone. The first sentence must never be said without this one either.`
    ].filter((s) => s && d.n > 3),
    astray = of(MAIN, 'own order')
      .map((r) => r.astray)
      .filter((v) => v !== null),
    longer = (k) => span(pairs.map((runs) => runs[k].minutes / runs[2].minutes)),
    still = (id) => percent(mean(of(MAIN, id).map((r) => r.standing))),
    sized = correlation(
      pairs.map(([, , r]) => r.ate),
      pairs.map(more)
    ),
    live = loss(MAIN, 'scan'),
    b = bootstrap(numbers(live)),
    near = interval(b, 0.9),
    other = homely(ask(MAIN, 'own order, filter', 'shuffled, filter')),
    h10 = bootstrap(numbers(other))
  return {
    found: {
      H8: {
        ...above(numbers(homes)),
        note: `${besides(pairs)} ${
          d.interval[0] > 1 ? 'The whole interval is above 1 point.' : 'The interval reaches below 1 point.'
        }${unequal ? ' Not at equal size: in more than a quarter of the homes the two errors came out more than a tenth apart.' : ''}${knowing.length ? ` With a map that is told how big the errors are: ${inFull(describe(numbers(knowing)))}.` : ''}`
      },
      H4: {
        value: b.value,
        interval: near,
        share: 0.9,
        chance: Math.max(chanceBelow(b, -margins.same), chanceAbove(b, margins.same)),
        holds: near[0] > -margins.same && near[1] < margins.same,
        n: live.length,
        note: itsMedian({ mean: b.value, median: median(numbers(live)) })
      },
      ...(other.length && {
        H10: {
          value: h10.value,
          interval: interval(h10),
          chance: Math.min(1, 2 * Math.min(chanceBelow(h10), chanceAbove(h10))),
          holds: interval(h10)[0] > 0 || interval(h10)[1] < 0,
          n: other.length,
          note: `${itsMedian({ mean: h10.value, median: median(numbers(other)) })} Above 0: behind a filter the errors in their own order cost more than shuffled ones.`
        }
      })
    },
    data: {
      order: {
        homes: byHome,
        steps,
        strict: strict.map(([what, list]) => ({ what, ...describe(numbers(list)) })),
        sized
      }
    },
    text: [
      '### Does the order of the errors matter?',
      `A robot that finds its place by laser is always a little wrong. We recorded its errors and gave them to a second robot of the same kind that is otherwise told its place: once in the order in which they were made, once shuffled look by look. The values are the same, only what hangs together is not. In ${homesOf(d.n)} (${nameOf(MAIN)}) the shuffled errors cost **${fixed(Math.abs(d.mean))} points ${d.mean < 0 ? 'less' : 'more'}** floor than the same errors in their own order. Shuffled minus own order: ${inFull(d)}, from home to home ${between([d.least, d.most])}.`,
      'Step by step. Each line differs from the one above in one thing; only the blocks of 20 s and of 1 s are to be held against the line two lines up. The last four are "own order" and "shuffled" twice more: with a filter behind them, and with a map that takes a wall for one wall although it jumps. Both are told how big the errors are.',
      table(
        ['Condition', 'What is different', 'Floor lost', '95 % interval', 'Median', 'Error, cm', 'per metre, cm'],
        chain.map((id) => {
          const l = describe(numbers(loss(MAIN, id)))
          return [
            label(id),
            CHAIN[id],
            fixed(l.mean),
            between(l.interval),
            fixed(l.median),
            cm(of(MAIN, id), 'ate'),
            cm(of(MAIN, id), 'perMetre')
          ]
        }),
        2
      ),
      picture('e2-chain'),
      'What that says, taken in pairs. Two things are called equal only if the 90 % interval of their difference lies within a point of 0.',
      table(
        ['More', 'than', 'What differs', 'Points', '95 % interval', 'Median', 'Reading'],
        steps.map((s) => [label(s.a), label(s.b), s.what, fixed(s.mean), between(s.interval), fixed(s.median), s.says]),
        3
      ),
      ...(means.length ? [means.map((s) => `- ${s}`).join('\n')] : []),
      '### Could something else explain it?',
      'The same difference, shuffled minus own order, looked at more strictly.',
      table(
        ['', 'Homes', 'Points', '95 % interval', 'Median'],
        strict.map(([what, list]) => {
          const s = describe(numbers(list))
          return [what, s.n, fixed(s.mean), between(s.interval), fixed(s.median)]
        })
      ),
      [
        `- Size: in ${byHome.filter((h) => !alike(h)).length} of ${homesOf(byHome.length)} the two errors came out more than ${percent(margins.size)} apart. A robot may be done before the recording ends, or after.`,
        `- Way: the robot with the errors in their own order was 10 cm away from where the recorded one had been after ${span(astray, 0)} s. From then on its errors no longer belonged to the place it was at.`,
        `- Time: it ran ${longer(1)} times as long as the recording, with shuffled errors ${longer(0)} times. When a recording ends it is played backwards.`,
        `- Standing: at work it stood still ${still('own order')} of the time, with shuffled errors ${still('shuffled')}.`,
        ...(sized === null || pairs.length < 6
          ? []
          : [
              `- Dependence on size: over ${pairs.length} runs the difference and the size of the recorded error correlate by ${fixed(sized, 2)}. So any one number holds for this matcher and this laser only.`
            ])
      ].join('\n'),
      picture('e2-size')
    ],
    figures: {
      'e2-chain': perHome(lossRows(it, chain), {
        title: 'The same errors, put together in different ways',
        note: `Floor lost against a robot that is told its place, one dot per home (${whoOf(MAIN, count(MAIN))}, simulated). Cross: mean with 95 % interval. All but the first get the errors that the first one made, from outside.`,
        xLabel: 'floor lost, points',
        keys: COLOURS
      }),
      'e2-size': scatter(
        [
          {
            xLabel: 'size of the recorded error, cm',
            yLabel: 'floor lost more, points',
            dots: SIZED.flatMap(({ group, shape }) =>
              ask(group, 'shuffled', 'own order', 'scan').map((runs) => ({
                x: 100 * runs[2].ate,
                y: more(runs),
                kind: 'b',
                shape,
                name: `${runs[0].home}, run ${runs[0].seed}: ${fixed(more(runs))} points at ${fixed(100 * runs[2].ate)} cm`
              }))
            )
          }
        ],
        {
          title: 'Shuffled minus own order, against the size of the errors',
          note: `One dot per run (${MAIN.brain}, simulated).`,
          keys: SIZED.filter(({ group }) => of(group, 'shuffled').length).map(({ group, shape }) => ({
            label: `${count(group)} ${group.kind}`,
            kind: 'b',
            shape
          }))
        }
      )
    }
  }
}

/** The same question for other planners and in other homes. */
export function others({ ask, groups, count }) {
  const asked = groups.filter((g) => ask(g, 'shuffled', 'own order').length)
  if (!asked.length) return null
  const say = (g, a, b) => inCells(homely(ask(g, a, b))),
    houses = ask(OTHER, 'shuffled', 'own order'),
    rows = [
      ...asked.map((g) => row(nameOf(g), 'b', homely(ask(g, 'shuffled', 'own order')))),
      ...asked
        .map((g) => row(`${nameOf(g)}, filter`, 'c', homely(ask(g, 'shuffled, filter', 'own order, filter'))))
        .filter((r) => r.n)
    ]
  return {
    found: houses.length ? { H8h: { ...above(numbers(homely(houses))), note: besides(houses) } } : {},
    data: { others: rows.map(({ values, ...r }) => r) },
    text: [
      '### Other planners, other homes',
      'The same steps for three planners, in homes from our generator and in ProcTHOR houses, which others made. Points of floor, mean and 95 % interval. The three share one map and one laser, so they are not three independent witnesses. Where mean and median are far apart, a few robots that gave up or ran out of time make the mean.',
      table(
        [
          'Robot and homes',
          'Homes',
          'Shuffled minus own order',
          'Median',
          'Own order minus by place',
          'Median',
          'By place minus live',
          'Median',
          'Live minus told',
          'Median'
        ],
        asked.map((g) => [
          nameOf(g),
          count(g),
          ...say(g, 'shuffled', 'own order'),
          ...say(g, 'own order', 'by place'),
          ...say(g, 'by place', 'scan'),
          ...say(g, 'scan', 'perfect')
        ])
      ),
      picture('e2-order')
    ],
    figures: {
      'e2-order': perHome(rows, {
        title: 'Shuffled minus own order, by robot and homes',
        note: 'Floor lost with shuffled errors, less what the same errors cost in their own order. One dot per home, simulated. Cross: mean with 95 % interval. Left of 0 the shuffled errors did less harm.',
        xLabel: 'points',
        keys: [
          { label: 'position taken as it comes', kind: 'b' },
          { label: 'behind a filter', kind: 'c' }
        ],
        most: 20
      })
    }
  }
}
