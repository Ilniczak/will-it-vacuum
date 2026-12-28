// E1: how much floor does an offset cost, by itself? Takes the way of a robot that knows its position exactly and drives it again beside
// itself, off by an error that is put in by hand. No planner answers to it, so this is arithmetic: part of what it shows holds by
// construction, and none of it says what errors real robots make.
import { FREE } from '../src/map.js'
import { RIM } from '../src/score.js'
import { SCAN_EVERY, STEP } from '../src/vacuum.js'
import { make, optionsFor, run } from './drive.js'
import { PoseError, seedOf } from './errors.js'
import { diagonal, versus } from './figures.js'
import { prepare, replay } from './replay.js'
import { bootstrap, interval, mean, rankCorrelation } from './stats.js'
import { between, fixed, homesOf, table } from './tables.js'
import { alongEdges } from './theory.js'
import { each, worldOf } from './worlds.js'

export const title = 'E1. What an offset costs, by arithmetic'

/** The errors that are put in. `behind`: a robot needs a moment to follow a position that jumps five times a second. */
const MODELS = {
  white: { label: 'new at every look', kind: 'white', behind: true },
  'slow 1': { label: 'slow, 1 s', kind: 'ar', tau: 1, behind: true },
  'slow 10': { label: 'slow, 10 s', kind: 'ar', tau: 10 },
  'slow 60': { label: 'slow, 60 s', kind: 'ar', tau: 60 },
  'slow 300': { label: 'slow, 300 s', kind: 'ar', tau: 300 },
  walk: { label: 'random walk', kind: 'walk' },
  'place 0.5': { label: 'of the place, 0.5 m', kind: 'field', length: 0.5 },
  'place 2': { label: 'of the place, 2 m', kind: 'field', length: 2 },
  'place 5': { label: 'of the place, 5 m', kind: 'field', length: 5 }
}
const MAPS = { true: 'steers by the true map', own: 'steers by its own map' }

export const jobs = ({ homes, brains, sizes, widths, minutes }) =>
  each(homes).flatMap((home) => brains.map((brain) => ({ home, brain, sizes, widths, minutes })))

export async function work({ home, brain, sizes, widths, minutes }) {
  const world = await worldOf(home),
    robot = make(world, brain, optionsFor('perfect', { home, seed: 1 })),
    way = [[robot.x, robot.y, robot.th]],
    known = new Float32Array(robot.g.n).fill(Infinity) // since when every square is on the robot's map
  run(robot, minutes, ({ x, y, th }) => {
    way.push([x, y, th])
    if (robot.tick % SCAN_EVERY === 0)
      for (let c = 0; c < known.length; c++)
        if (known[c] === Infinity && robot.map.known[c] === FREE) known[c] = robot.time
  })
  const seen = (x, y) => known[robot.g.at(x, y)],
    rows = []
  for (const wider of widths) {
    const drive = prepare(way, world, seen, world.spec.brush + wider / 2),
      { floor } = drive,
      area = floor.all * floor.cell ** 2,
      edge = (floor.edge.reduce((s, v) => s + v, 0) * floor.cell ** 2) / RIM // as many metres of edge as the strip along it has
    for (const [model, { behind, label, ...what }] of Object.entries(MODELS)) {
      if (wider && !['white', 'slow 10', 'place 2'].includes(model)) continue
      for (const sd of sizes) {
        if (wider && sd !== sizes[0]) continue
        const error = new PoseError({ ...what, sd, seed: seedOf(home, brain, model, sd), span: way.length * STEP }).fit(
          drive.track
        )
        for (const map of Object.keys(MAPS)) {
          const { mask, ...numbers } = replay(drive, error, { map, behind })
          rows.push({ home, brain, model, sd, map, wider, ...numbers, said: alongEdges(sd, edge, area) })
        }
      }
    }
  }
  return rows
}

export function summary(results, { sizes, widths }) {
  const rows = results.flat(),
    brains = [...new Set(rows.map((r) => r.brain))],
    homes = [...new Set(rows.map((r) => r.home))],
    plain = rows.filter((r) => !r.wider),
    pick = (list, what) => list.filter((r) => Object.entries(what).every(([k, v]) => r[k] === v)),
    cost = (what) => mean(pick(rows, what).map((r) => 100 * r.missed)),
    // Within every home: does the loss rank like the error?
    ranked = brains.flatMap((brain) =>
      Object.keys(MAPS).flatMap((map) =>
        [
          ['missed', 'all of it'],
          ['inner', 'between lanes']
        ].map(([part, called]) => {
          const by = (error) =>
            homes.map((home) => {
              const list = pick(plain, { brain, map, home })
              return rankCorrelation(
                list.map((r) => r[part]),
                list.map((r) => Math.round(r[error] * 1e5)) // errors of the same size are the same, whatever the last digits say
              )
            })
          return { brain, map, part: called, ate: by('ate'), passToPass: by('passToPass') }
        })
      )
    ),
    say = (values) =>
      values.includes(null) ? 'all the same' : `${fixed(mean(values), 2)} (${between(interval(bootstrap(values)), 2)})`
  return {
    data: {
      cost: brains.flatMap((brain) =>
        Object.keys(MODELS).flatMap((model) =>
          sizes.flatMap((sd) =>
            Object.keys(MAPS).map((map) => ({
              brain,
              model,
              sd,
              map,
              missed: cost({ brain, model, sd, map, wider: 0 })
            }))
          )
        )
      ),
      ranks: ranked.map(({ ate, passToPass, ...r }) => ({
        ...r,
        ate: ate.includes(null) ? null : mean(ate),
        passToPass: mean(passToPass)
      }))
    },
    text: [
      `Floor that a perfect run cleans and the same way leaves out when it is off, %. Means of ${homesOf(homes.length)}. The error has exactly the size given, for x and y each.`,
      table(
        [
          'Error',
          ...brains.flatMap((b) =>
            sizes.flatMap((sd) => Object.keys(MAPS).map((m) => `${b}, ${sd * 100} cm, ${m} map`))
          )
        ],
        Object.entries(MODELS).map(([model, { label }]) => [
          label,
          ...brains.flatMap((brain) =>
            sizes.flatMap((sd) => Object.keys(MAPS).map((map) => fixed(cost({ brain, model, sd, map, wider: 0 }))))
          )
        ])
      ),
      'Does the loss rank like the error? Spearman within a home over all errors above, mean over homes and 95 % interval.',
      table(
        ['Robot', 'Map', 'Floor missed', 'like the absolute error', 'like the error from pass to pass'],
        ranked.map((r) => [r.brain, MAPS[r.map], r.part, say(r.ate), say(r.passToPass)]),
        3
      ),
      ...(widths.length > 1
        ? [
            `The same with a brush that is wider than the robot thinks, so that lanes overlap more, %. Errors of ${sizes[0] * 100} cm, true map.`,
            table(
              ['Error', ...brains.flatMap((b) => widths.map((w) => `${b}, +${w * 100} cm`))],
              ['white', 'slow 10', 'place 2'].map((model) => [
                MODELS[model].label,
                ...brains.flatMap((brain) =>
                  widths.map((wider) => fixed(cost({ brain, model, sd: sizes[0], map: 'true', wider })))
                )
              ])
            )
          ]
        : [])
    ],
    figures: {
      'e1-loss': versus(
        Object.entries(MODELS).map(([model, { label }]) => ({
          label,
          marks: ['true', 'own'].map((map, k) => {
            const values = pick(rows, { brain: brains[0], model, map, sd: sizes[0], wider: 0 }).map((r) => ({
              home: r.home,
              value: 100 * r.missed
            }))
            return { kind: 'ab'[k], values, mean: mean(values.map((v) => v.value)) }
          })
        })),
        [
          { label: MAPS.true, kind: 'a' },
          { label: MAPS.own, kind: 'b' }
        ],
        {
          title: `What an error of ${100 * sizes[0]} cm costs, by its kind`,
          note: `The way of a perfect run (${brains[0]}), driven again off by a made-up error of ${100 * sizes[0]} cm for x and y each. No planner answers to it: this is arithmetic. One dot per home (${homesOf(homes.length)}, simulated), upright line: mean.`,
          xLabel: 'floor left out that the perfect run cleaned, %'
        }
      ),
      'e1-edges': diagonal(
        [
          {
            title: 'Floor missed along edges, %',
            xLabel: 'by the formula',
            yLabel: 'by the replay',
            dots: pick(plain, { map: 'true', model: 'place 5' }).map((r) => ({
              x: 100 * r.said,
              y: 100 * r.edge,
              kind: r.sd === sizes[0] ? 'a' : 'b',
              shape: r.brain === brains[0] ? 'round' : 'square',
              name: `${r.home}, ${r.brain}, ${r.sd * 100} cm`
            }))
          }
        ],
        {
          title: 'Edges in furnished homes, against arithmetic',
          note: 'Error of the place, 5 m, true map. The formula knows only the size of the error, the length of all edges and the area. It takes every edge for a straight one that is passed once.',
          keys: sizes.flatMap((sd, i) =>
            brains.map((b, k) => ({
              label: `${b}, ${sd * 100} cm`,
              kind: 'ab'[i],
              shape: ['round', 'square', 'tip'][k]
            }))
          )
        }
      )
    }
  }
}
