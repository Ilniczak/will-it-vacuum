// E2: the main experiment. The robot plans by where it believes to be, and cleans where it really is. Every condition is compared with
// a robot that is told its place and sees with the same laser: same home, same brain, same luck. The primary question is H8: do the errors
// of a robot that finds its place itself cost more floor when their order is shuffled?
import { Floor } from '../src/score.js'
import { all, causes, lasts, sizes } from './e2-errors.js'
import { lasting, noise, rest } from './e2-noise.js'
import { order, others } from './e2-order.js'
import { yardstick } from './conditions.js'
import { drive, make } from './drive.js'
import { mapOf } from './figures.js'
import { KINDS, MAIN, asker, homely, numbers } from './runs.js'
import { spread } from './stats.js'
import { each, worldOf } from './worlds.js'

export const title = 'E2. The whole robot'
// ---------- the runs ----------
/** One job is one home with all its runs, because a home is what counts. */
export const jobs = ({ homes, brains, seeds, conditions, picture = [], minutes, final }) =>
  each(homes).map((home, i) => ({ home, brains, seeds, conditions, picture: i ? [] : picture, minutes, final }))

export async function work({ home, brains, seeds, conditions, picture, minutes, final }) {
  const world = await worldOf(home, undefined, final),
    floor = new Floor(world, make(world, 'flatbot', {}).home),
    rows = []
  for (const brain of brains)
    for (let seed = 1; seed <= seeds; seed++) {
      let recorded = null // what this robot got wrong when it found its place itself, for the replays after it
      for (const condition of conditions) {
        const { row, floor: done, recording } = drive({ home, brain, seed, minutes }, condition, world, floor, recorded)
        if (condition === 'scan') recorded = recording
        if (picture.includes(condition) && brain === brains[0] && seed === 1)
          row.map = mapOf(done.causes(), solidOn(floor))
        rows.push(row)
      }
    }
  return rows
}
// Is there something solid on this square of the picture? The picture is finer than the world.
function solidOn({ world, nx, cell }) {
  const k = Math.round(world.cell / cell)
  return (c) => world.solid[Math.floor(Math.floor(c / nx) / k) * world.nx + Math.floor((c % nx) / k)] === 1
}

/** How far H8 spreads from home to home, and how many homes that asks for. Nothing else gets out, not even the sign. */
export function enough(results, homes, { spread: most, atMost }) {
  const sd = spread(numbers(homely(asker(results.flat())(MAIN, 'shuffled', 'own order'))))
  return { spread: sd, homes: sd > most ? Math.min(atMost, Math.max(homes, Math.ceil((2 * sd) ** 2))) : homes }
}

// ---------- the report ----------
export function summary(results, _, margins) {
  const ask = asker(results.flat()),
    of = (group, id) => ask(group, id).map(([r]) => r),
    loss = (group, id) => homely(ask(group, id, yardstick(id))),
    it = {
      ask,
      of,
      loss,
      groups: KINDS.flatMap((kind) => ['flatbot', 'snake', 'ba'].map((brain) => ({ brain, kind }))).filter(
        (g) => of(g, 'perfect').length
      ),
      margins,
      count: (group) => new Set(of(group, 'perfect').map((r) => r.home)).size
    },
    parts = [order, others, noise, lasting, rest, sizes, causes, lasts, all].map((part) => part(it)).filter(Boolean)
  return {
    data: {
      ...Object.assign({}, ...parts.map((p) => p.data)),
      hypotheses: Object.assign({}, ...parts.map((p) => p.found))
    },
    text: [
      'All of it is simulated. A point is one hundredth of the floor that the robot can get to, measured on squares of 1 cm. Floor lost: how many points a robot leaves dirty that the same robot cleans when it is told its place, in the same home, with the same faults in its wheels and its laser. Every interval is a 95 % interval over homes unless it says otherwise.',
      ...parts.flatMap((p) => p.text)
    ],
    figures: Object.assign({}, ...parts.map((p) => p.figures))
  }
}
