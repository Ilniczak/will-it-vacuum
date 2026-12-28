// E5: the noise protocol of three papers on cleaning paths, with our planners in our homes. CARE (Song and Gupta 2020), C* and TRACE (Shen
// et al. 2026) add independent Gaussian noise to the position, the heading and a laser of constant noise, run every level several times and
// draw boxes. They count floor on squares as wide as their robot's lane or wider. So every run here is scored on squares of 1 cm, on squares
// as wide as the brush and on squares of 1 m. This says nothing about how C* or TRACE themselves would do in a flat.
import { SENSES } from '../src/noise.js'
import { Judge } from '../src/judge.js'
import { Floor } from '../src/score.js'
import { CONDITIONS } from './conditions.js'
import { errorFor, make, optionsFor, run } from './drive.js'
import { boxes } from './figures.js'
import { called } from './runs.js'
import { mean, median } from './stats.js'
import { fixed, homesOf, table } from './tables.js'
import { each, worldOf } from './worlds.js'

export const title = 'E5. The noise protocol of the papers'

export const jobs = ({ homes, brains, rows, minutes, final }) =>
  each(homes).flatMap((home) =>
    brains.flatMap((brain) =>
      rows.flatMap(({ name, laser, levels, runs }) =>
        levels.map((level) => ({
          name: `${home} ${brain} ${name} ${level}`,
          row: name,
          home,
          brain,
          laser,
          level,
          runs,
          minutes,
          final
        }))
      )
    )
  )

export async function work({ home, brain, row, laser, level, runs, minutes, final }) {
  const world = await worldOf(home, undefined, final),
    floor = new Floor(world, make(world, 'flatbot', {}).home),
    sense = `laser ${laser}`,
    condition = `papers ${laser} ${level}`
  // Their laser is off by the same amount near and far, and has no other fault. Told its place without an error, a robot is what it is in C0.
  SENSES[sense] = { ...SENSES.vacuum, least: laser, share: 0, scale: 0, lost: 0 }
  CONDITIONS[condition] = level
    ? { sense, error: { kind: 'white', sd: level / 100 } }
    : { sense, locate: CONDITIONS.perfect.locate }
  return Array.from({ length: runs }, (_, k) => {
    const luck = { home, seed: k + 1 },
      robot = make(world, brain, optionsFor(condition, luck, errorFor(condition, luck))),
      judge = new Judge(robot, floor)
    run(robot, minutes, () => judge.look())
    return {
      home,
      brain,
      row,
      level,
      seed: k + 1,
      fine: judge.share,
      brush: onCells(judge.real, 2 * floor.brush),
      metre: onCells(judge.real, 1),
      minutes: robot.time / 60,
      end: robot.phase === 'done' ? (robot.outcome ?? 'done') : robot.phase === 'failed' ? 'failed' : 'time is up'
    }
  })
}

/**
 * The same floor counted on wide squares, those whose middle is floor the robot can reach. A square is `touched` when the brush has been
 * anywhere on it, as TRACE counts, and `middle` when its middle is clean.
 */
export function onCells({ nx, ny, cell, target, swept }, size) {
  const k = Math.round(size / cell)
  let cells = 0,
    touched = 0,
    middle = 0
  for (let j = 0; j + k <= ny; j += k)
    for (let i = 0; i + k <= nx; i += k) {
      const c = (j + (k >> 1)) * nx + i + (k >> 1)
      if (!target[c]) continue
      cells++
      middle += swept[c]
      let any = 0
      for (let b = j; b < j + k && !any; b++) for (let a = i; a < i + k && !any; a++) any = swept[b * nx + a]
      touched += any
    }
  return { cells, touched: touched / cells, middle: middle / cells }
}

const COUNTS = [
    { label: 'squares of 1 cm', kind: 'a', of: (r) => r.fine },
    { label: 'as wide as the brush, touched', kind: 'b', of: (r) => r.brush.touched },
    { label: 'squares of 1 m, touched', kind: 'c', of: (r) => r.metre.touched }
  ],
  MIDDLES = [
    { label: 'as wide as the brush, middle clean', of: (r) => r.brush.middle },
    { label: 'squares of 1 m, middle clean', of: (r) => r.metre.middle }
  ]

export function summary(results, { rows: plan }) {
  const runs = results.flat(),
    homes = [...new Set(runs.map((r) => r.home))],
    brains = [...new Set(runs.map((r) => r.brain))],
    pick = (brain, row, level) => runs.filter((r) => r.brain === brain && r.row === row && r.level === level),
    data = [],
    text = [
      `Not a test of CARE, C* or TRACE: these are our planners in ${homesOf(homes.length)}, with the noise as those papers describe it: Gaussian, on the position (levels below, for x and y each), on the heading (half a degree) and on a laser of constant noise, without a filter. The papers do not say how often they draw; we draw at every look, five times a second. Their robots clean lanes of 1 m and more in halls, ours one of 30 cm in a flat, so the last block has their levels scaled by the width of the lane. That is an argument, not a simulation of their halls. Everything is simulated.`,
      'Medians over all runs of a level, clean floor in %, counted in five ways. A wide square counts if its middle is floor the robot can reach. "Touched": the brush has been anywhere on it. "Middle clean": its middle is clean, which is no more than a coarse sample of the squares of 1 cm.'
    ]
  for (const brain of brains)
    text.push(
      `**${called(brain)}**`,
      table(
        [
          'Protocol',
          'Noise, cm',
          'Laser, cm',
          'Runs',
          ...[...COUNTS, ...MIDDLES].map((c) => c.label),
          'Time ran out',
          'Minutes'
        ],
        plan.flatMap(({ name, laser, levels }) =>
          levels.flatMap((level) => {
            const own = pick(brain, name, level)
            if (!own.length) return []
            const counts = [...COUNTS, ...MIDDLES].map((c) => 100 * median(own.map(c.of)))
            data.push({ brain, row: name, level, runs: own.length, counts })
            return [
              [
                name,
                level,
                fixed(100 * laser, 2),
                own.length,
                ...counts.map((v) => fixed(v)),
                own.filter((r) => r.end === 'time is up').length,
                fixed(mean(own.map((r) => r.minutes)), 0)
              ]
            ]
          })
        )
      ),
      `![](figures/e5-${brain}.svg)`
    )
  const figures = Object.fromEntries(
    brains.map((brain) => [
      `e5-${brain}`,
      boxes(
        plan
          .filter((p) => p.levels.length > 1 && !p.name.includes('CARE'))
          .map(({ name, levels }) => ({
            title: `Noise ${name}`,
            groups: levels.map((level) => ({
              label: String(level),
              sets: COUNTS.map((c) =>
                pick(brain, name, level).map((r) => ({ name: `${r.home}, run ${r.seed}`, value: 100 * c.of(r) }))
              )
            }))
          })),
        COUNTS,
        {
          title: 'The same runs, counted on fine and on coarse squares',
          note: `One dot per run (${called(brain)}, ${homesOf(homes.length)}, simulated), boxes from quarter to quarter with the median. Independent noise on the position, no filter. The frames have different scales.`,
          xLabel: 'noise on the position, cm for x and y each',
          yLabel: 'clean, %'
        }
      )
    ])
  )
  return { data: { levels: data }, text, figures }
}
