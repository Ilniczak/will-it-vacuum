// E4: is it only our own simulator that says so? The same brain with the same errors drives a body in MuJoCo, where wheels grip, slip and
// push, and where the laser hits the shapes themselves and not squares of 2 cm. Needs a Python with MuJoCo; without one it is left out.
import { version, Lab, drive as send } from '../bridge/mujoco/lab.js'
import { Floor } from '../src/score.js'
import { SCAN_EVERY } from '../src/vacuum.js'
import { drive, errorFor, make, optionsFor } from './drive.js'
import { diagonal, perHome } from './figures.js'
import { measure } from './metrics.js'
import { gaveUp, label } from './runs.js'
import { bootstrap, chanceAbove, chanceBelow, interval, mean, median } from './stats.js'
import { between, fixed, homesOf, table } from './tables.js'
import { each, worldOf } from './worlds.js'

export const title = 'E4. The second simulator'
const PYTHON = process.env.FLATBOT_PYTHON ?? 'python3',
  FEWEST = 6 // homes. With five that all agree, chance alone does as much once in 16 times

export async function missing({ homes }) {
  if (!homes) return 'This size of the study does without it.'
  if (!(await version(PYTHON)))
    return `${PYTHON} has no MuJoCo. Install it with "pip install mujoco", or name another Python in FLATBOT_PYTHON.`
  return null
}

export const jobs = ({ homes, conditions, minutes }) =>
  each(homes).flatMap((home) =>
    conditions.map((condition) => ({ home, brain: 'flatbot', seed: 1, condition, minutes }))
  )

export async function work(job) {
  const world = await worldOf(job.home),
    floor = new Floor(world, make(world, 'flatbot', {}).home),
    { row } = drive(job, job.condition, world, floor)
  return {
    home: job.home,
    condition: job.condition,
    mujoco: await version(PYTHON),
    here: slim(row),
    there: slim(await inMujoco(job, world, floor))
  }
}
const KEEP = 'share missed reachable ate aligned perMetre passToPass minutes metres bumps end'.split(' '),
  slim = (row) => Object.fromEntries(KEEP.map((key) => [key, row[key]]))

/** The same run with the body in MuJoCo. */
async function inMujoco({ home, seed, minutes, condition }, world, floor) {
  const options = optionsFor(condition, { home, seed }, errorFor(condition, { home, seed })),
    lab = await Lab.open(world.flat, world.spec, PYTHON),
    real = floor.again(),
    was = [],
    thought = []
  // Listens in: every answer says where the body is, every order where the brain takes itself to be.
  const line = {
    ask: async (order) => {
      if (order.at) thought.push(order.at)
      const state = await lab.ask(order)
      was.push(state.pose)
      return state
    }
  }
  try {
    const { robot, path } = await send(
        line,
        { brain: 'flatbot', spec: world.spec, world, seed: options.seed, sense: options.sense },
        { minutes, locate: options.locate }
      ),
      step = robot.time / Math.max(1, path.length - 1),
      track = []
    if (!robot.lost)
      throw new Error('This brain was told where it is all the time: the condition did not get through to it')
    for (const [x, y] of path) real.sweep(x, y)
    for (let k = SCAN_EVERY; k < thought.length; k += SCAN_EVERY) {
      const [x, y, th] = was[k],
        [bx, by, bth] = thought[k]
      track.push([k * step, x, -y, -th, bx, -by, -bth])
    }
    const { missed, reachable } = real.causes()
    return {
      share: real.share,
      missed,
      reachable,
      ...measure(track),
      minutes: robot.time / 60,
      metres: robot.travelled,
      bumps: robot.bumps,
      end: robot.phase === 'done' ? (robot.outcome ?? 'done') : robot.phase === 'failed' ? 'failed' : 'time is up'
    }
  } finally {
    await lab.close()
  }
}

// The same colours as in the figures of E2.
const LOOKS = {
    scan: { kind: 'a', shape: 'round' },
    white: { kind: 'b', shape: 'square' },
    perfect: { kind: 'z', shape: 'diamond' }
  },
  lookOf = (id) => LOOKS[id] ?? { kind: 'c', shape: 'tip' },
  WHERE = { here: 'here', there: 'in MuJoCo' },
  share = (r, where) => 100 * r[where].share,
  late = (r) => r.end === 'time is up'

/** MuJoCo less here, in points of clean floor, one for each home. */
function differences(list) {
  const values = list.map((r) => ({ home: r.home, value: share(r, 'there') - share(r, 'here') })),
    b = bootstrap(values.map((v) => v.value))
  return {
    n: values.length,
    values,
    b,
    mean: b.value,
    median: median(values.map((v) => v.value)),
    ninety: interval(b, 0.9)
  }
}

/** The conditions from the one that cleans most to the one that cleans least. */
const order = (parts, where) =>
    [...parts]
      .sort((a, b) => level(b, where) - level(a, where))
      .map(({ id }) => label(id))
      .join(', '),
  level = ({ list }, where) => mean(list.map((r) => share(r, where)))

/**
 * Pairs of conditions that come the other way round in MuJoCo. Two that lie within `same` points of each other in both simulators count as
 * equal: which of them comes first is chance, and a robot that finds its place by laser is as good as one that is told its place.
 */
const swapped = (parts, same) =>
  parts.flatMap((a, i) =>
    parts.slice(i + 1).flatMap((b) => {
      const [here, there] = Object.keys(WHERE).map((where) => level(a, where) - level(b, where))
      return here * there < 0 && Math.max(Math.abs(here), Math.abs(there)) > same
        ? [`${label(a.id)} and ${label(b.id)}`]
        : []
    })
  )

function verdict(parts, n, { body, same }) {
  const worst = parts.reduce((a, b) => (Math.abs(b.all.mean) > Math.abs(a.all.mean) ? b : a)),
    [here, there] = Object.keys(WHERE).map((where) => order(parts, where)),
    turned = swapped(parts, same),
    said = {
      value: worst.all.mean,
      interval: worst.all.ninety,
      share: 0.9,
      n,
      note: `The largest of ${parts.length} differences (${label(worst.id)}). From most to least clean floor: ${here}${here === there ? ', in both simulators' : ` here; ${there} in MuJoCo`}.${turned.length ? ` Clearly the other way round: ${turned.join('; ')}.` : ''}`
    }
  // So few homes say nothing, and they must not make it easier for the other hypotheses either: no chance is given.
  if (n < FEWEST) return { ...said, holds: false }
  return {
    ...said,
    chance: Math.max(...parts.map(({ all: { b } }) => Math.max(chanceBelow(b, -body), chanceAbove(b, body)))),
    holds: !turned.length && parts.every(({ all: { ninety } }) => ninety[0] > -body && ninety[1] < body)
  }
}

export function summary(rows, { conditions }, { body = 2, same = 1 } = {}) {
  // Only homes that drove under all conditions, or the order of the conditions would be one of homes.
  const ids = conditions.filter((id) => rows.some((r) => r.condition === id)),
    homes = [...new Set(rows.map((r) => r.home))].filter((home) =>
      ids.every((id) => rows.some((r) => r.home === home && r.condition === id))
    ),
    parts = ids.map((id) => {
      const list = homes.map((home) => rows.find((r) => r.home === home && r.condition === id)),
        steady = list.filter((r) => !gaveUp(r.here) && !gaveUp(r.there))
      return { id, list, all: differences(list), steady: steady.length ? differences(steady) : null }
    }),
    n = homes.length
  if (!n) return { data: { hypotheses: {} }, text: ['No home has driven under all conditions.'], figures: {} }

  const H7 = verdict(parts, n, { body, same }),
    many = homesOf(n),
    made = [...new Set(rows.map((r) => r.mujoco).filter(Boolean))].join(' and '),
    both = (list, f) => Object.keys(WHERE).map((where) => fixed(f(list.map((r) => share(r, where))))),
    apart = (d) => (d ? [d.n, fixed(d.mean), d.n > 3 ? between(d.ninety) : '', fixed(d.median)] : [0, '', '', '']),
    cm = (list, key) => {
      const known = list.map((r) => r[key]).filter((v) => v !== null)
      return known.length ? fixed(100 * mean(known)) : ''
    },
    text = [
      `flatbot's own brain in ${many}, once with the body and the laser of this repository and once with those of MuJoCo${made && ` ${made}`}. Same errors, same luck. Clean floor in % on squares of 1 cm.`,
      table(
        ['How it knows its place', 'Here, mean', 'in MuJoCo', 'Here, median', 'in MuJoCo'],
        parts.map(({ id, list }) => [label(id), ...both(list, mean), ...both(list, median)])
      ),
      'MuJoCo less here, in points of clean floor. The last columns leave out every home in which the robot gave up in one of the two: did not get back to the dock, or did with more than a tenth of the floor never visited.',
      table(
        [
          'How it knows its place',
          'Homes',
          'Mean',
          '90 % interval',
          'Median',
          'Homes without giving up',
          'Mean',
          '90 % interval',
          'Median'
        ],
        parts.map(({ id, all, steady }) => [label(id), ...apart(all), ...apart(steady)])
      ),
      'How wrong the robots were about their place, in cm, and how the runs ended:',
      table(
        [
          'How it knows its place',
          'Where',
          'Absolute',
          'Aligned',
          'Per metre',
          'Pass to pass',
          'Minutes',
          'Bumps',
          'Gave up',
          'of these at the time limit'
        ],
        parts.flatMap(({ id, list }) =>
          Object.entries(WHERE).map(([where, words]) => {
            const runs = list.map((r) => r[where])
            return [
              label(id),
              words,
              cm(runs, 'ate'),
              cm(runs, 'aligned'),
              cm(runs, 'perMetre'),
              cm(runs, 'passToPass'),
              fixed(mean(runs.map((r) => r.minutes)), 0),
              fixed(mean(runs.map((r) => r.bumps))),
              `${runs.filter(gaveUp).length} of ${runs.length}`,
              runs.filter(late).length
            ]
          })
        ),
        2
      ),
      n < FEWEST
        ? `With ${many} there is no verdict on H7: it takes ${FEWEST} at least.`
        : H7.holds
          ? `All differences lie within ${body} points, and no two conditions that lie more than ${same} point apart come the other way round.`
          : `H7 alone does not hold: a 90 % interval reaches beyond ${body} points, or two conditions that lie more than ${same} point apart come the other way round. By the protocol the differences above are the error of our simulator, and wherever it is used they have to be said with its results.`,
      'How single looks and single moves compare is measured by tools/drive.mjs (scans, moves).'
    ],
    dots = parts.flatMap(({ id, list }) =>
      list.map((r) => ({
        x: share(r, 'here'),
        y: share(r, 'there'),
        ...lookOf(id),
        name: `${r.home}, ${label(id)}: ${fixed(share(r, 'here'))} here, ${fixed(share(r, 'there'))} in MuJoCo`
      }))
    )
  return {
    data: {
      homes,
      conditions: parts.map(({ id, list, all, steady }) => {
        const plain = (d) => d && { homes: d.n, mean: d.mean, interval: d.ninety, median: d.median }
        return {
          condition: id,
          all: plain(all),
          steady: plain(steady),
          gaveUp: Object.fromEntries(Object.keys(WHERE).map((w) => [w, list.filter((r) => gaveUp(r[w])).length])),
          late: Object.fromEntries(Object.keys(WHERE).map((w) => [w, list.filter((r) => late(r[w])).length]))
        }
      }),
      hypotheses: { H7 }
    },
    text,
    figures: {
      'e4-bodies': diagonal(
        [
          {
            title: 'Clean floor at the end, %',
            xLabel: 'in flatbot',
            yLabel: 'in MuJoCo',
            from: 10 * Math.floor(Math.min(...dots.flatMap((d) => [d.x, d.y])) / 10),
            to: 100,
            dots
          }
        ],
        {
          title: 'The same brain in two simulators',
          note: `One dot per run, ${many}. On the line both agree.`,
          keys: parts.map(({ id }) => ({ label: label(id), ...lookOf(id) }))
        }
      ),
      'e4-apart': perHome(
        parts.map(({ id, all }) => ({ label: label(id), ...lookOf(id), ...all, interval: all.ninety })),
        {
          title: 'How far the two simulators are apart',
          note: `One dot per home, ${many}; the line is the mean${n > 3 ? ' with its 90 % interval' : ''}.`,
          xLabel: 'points of clean floor more in MuJoCo'
        }
      )
    }
  }
}
