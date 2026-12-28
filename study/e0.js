// E0: is the simulator right where the right answer is known? If this fails, nothing after it means anything.
//   1. A robot that drives at random in an empty room cleans along the curve that arithmetic gives.
//   2. Straight lanes with a known error leave out what the two formulas say.
//   3. The ProcTHOR houses that are open to a wheelchair are the ones a published study found open, house by house.
import { Floor } from '../src/score.js'
import { make, run } from './drive.js'
import { PUBLISHED, WIDEST, WIDTHS, answers, reached, shutTo } from './homes/reach.js'
import { normal, seedOf } from './errors.js'
import { diagonal } from './figures.js'
import { lanes, prepare, replay } from './replay.js'
import { mean, spread } from './stats.js'
import { fixed, table } from './tables.js'
import { alongEdges, betweenLanes, saturation } from './theory.js'
import { bring, emptyRoom, worldOf } from './worlds.js'

export const title = 'E0. Against known answers'

const SQUARE = 0.02, // metres: what the robots of the study drive on
  APART = 10 / 787, // share of the houses that may come out differently before the study stops
  HAIR = 0.002 // metres: so close to a limit, the last step of either calculation decides

export function jobs({ rooms, seeds, lanes: rounds, houses }) {
  const list = (n) => Array.from({ length: n }, (_, k) => k + 1)
  return [
    ...rooms.flatMap((room) => list(seeds).map((seed) => ({ what: 'random', room, seed }))),
    ...[0, 0.03, 0.06].flatMap((overlap) => [0.02, 0.03, 0.05].map((sd) => ({ what: 'lanes', overlap, sd, rounds }))),
    ...(houses
      ? list(Math.ceil(houses / 100)).map((k) => ({
          what: 'houses',
          from: (k - 1) * 100,
          to: Math.min(houses, k * 100)
        }))
      : [])
  ]
}

export async function missing({ houses }) {
  if (houses) await bring('procthor')
  return null
}

export async function work(job) {
  if (job.what === 'lanes') return { ...job, ...straight(job) }
  if (job.what === 'houses') return { ...job, ...(await open(job)) }
  const world = await worldOf(`room:${job.room}`),
    robot = make(world, 'bounce', { seed: job.seed }),
    floor = new Floor(world, robot.home),
    curve = []
  run(robot, 240, ({ x, y }) => {
    floor.sweep(x, y)
    if (robot.tick % 200 === 0) curve.push([robot.travelled, floor.share])
    if (floor.share > 0.995) robot.phase = 'done'
  })
  const area = floor.all * floor.cell ** 2,
    { k, r2 } = saturation(curve)
  return { ...job, area, k: k / (area / (2 * floor.brush)), r2 }
}

// One error for every lane, as the formulas have it, counted in the middle of the room, where nobody turns.
function straight({ overlap, sd, rounds }) {
  const pitch = 0.3 - overlap,
    first = 0.19,
    count = Math.floor((8 - 2 * first) / pitch),
    last = first + count * pitch,
    left = first - 0.15,
    wide = last + 0.15 - left,
    way = prepare(lanes(first, first, last, 8 - first, pitch), emptyRoom(8, 8)),
    { nx, x0, cell } = way.floor
  let missed = 0,
    all = 0,
    apart = 0
  for (let k = 1; k <= rounds; k++) {
    const N = normal(seedOf('lanes', overlap, sd, k)),
      off = Array.from({ length: count + 1 }, () => sd * N()),
      { mask } = replay(way, { at: (t, x) => [off[Math.round((x - first) / pitch)], 0, 0] })
    for (let i = 1; i <= count; i++) apart += (off[i] - off[i - 1]) ** 2 / (rounds * count)
    for (let j = 200; j < 600; j++)
      for (let i = Math.round((left - x0) / cell); i < Math.round((left + wide - x0) / cell); i++) {
        all++
        if (!mask[j * nx + i]) missed++
      }
  }
  const lanesSay = betweenLanes(Math.sqrt(apart), pitch, 0.3) * ((count * pitch) / wide),
    edgesSay = alongEdges(sd, 2, wide)
  return { missed: missed / all, said: lanesSay + edgesSay, lanesSay, edgesSay }
}

// Can a disc get from the front door to a room of every kind the house has? Furniture as solid boxes, houses with two rooms or more. By our
// rule for the start and by that of the published study, and once more on the squares the robots drive on.
async function open({ from, to }) {
  const { boxed, countedByThem, houseAt } = await import('./homes/procthor.js'),
    { houses, shut, widest } = await answers(),
    list = []
  for (const house of houses.slice(from, to)) {
    const { flat, entrance } = await houseAt(house),
      solid = boxed(flat),
      row = {
        house,
        published: WIDTHS.map((w) => !shut[w].includes(house)),
        widest: widest[houses.indexOf(house)],
        squares: Object.values(shutTo(solid, entrance, WIDTHS, SQUARE)).map((kinds) => !kinds.length),
        ours: discs(solid, entrance, 'ours'),
        theirs: discs(solid, entrance, 'theirs')
      }
    if (differs(row, row.theirs).length) row.counted = discs((await countedByThem(house)).flat, entrance, 'theirs')
    list.push(row)
  }
  return { list }
}
const mm = (v) => v && Math.round(v * 1e4) / 1e4,
  discs = (flat, entrance, rule) =>
    Object.values(reached(flat, entrance, WIDTHS, rule)).map(({ far, way, shut }) => ({
      far: mm(far),
      way: mm(way),
      open: !shut.length
    })),
  // Which of the discs get through here and not there, or the other way round.
  differs = (row, discs) => WIDTHS.flatMap((_, k) => (discs[k].open === row.published[k] ? [] : [k]))

/** Why a house comes out differently, as far as that can be calculated. */
function why(row, k) {
  const { far, way, open } = row.theirs[k],
    width = WIDTHS[k],
    away = (v) => `${fixed(1000 * Math.abs(v), 1)} mm`
  if (row.counted[k].open !== open) return 'the same as theirs once things are counted by their rule'
  if (Math.abs(way - width) <= HAIR)
    return `its widest way is ${away(way - width)} ${way < width ? 'too narrow' : 'wider than the disc'}`
  if (far !== null && Math.abs(far - 0.8) <= HAIR) return `the disc starts ${away(far - 0.8)} from the limit of 80 cm`
  return null
}

export function summary(rows) {
  const random = rows.filter((r) => r.what === 'random'),
    rooms = [...new Set(random.map((r) => r.room))].map((room) => {
      const runs = random.filter((r) => r.room === room)
      return {
        room,
        runs: runs.length,
        k: mean(runs.map((r) => r.k)),
        spread: spread(runs.map((r) => r.k)),
        r2: mean(runs.map((r) => r.r2))
      }
    }),
    lanes = rows.filter((r) => r.what === 'lanes'),
    houses = rows.filter((r) => r.what === 'houses').flatMap((r) => r.list),
    share = (is) => houses.filter(is).length / houses.length,
    reach = houses.length
      ? WIDTHS.map((width, k) => {
          const against = (which) => ({
            share: share((h) => h[which][k].open),
            // Houses open here and shut there, and the other way round.
            only: [true, false].map((here) =>
              houses.filter((h) => h[which][k].open === here && h.published[k] !== here).map((h) => h.house)
            )
          })
          return {
            width,
            ...PUBLISHED[width],
            published: share((h) => h.published[k]),
            squaresHere: share((h) => h.squares[k]),
            ours: against('ours'),
            theirs: against('theirs')
          }
        })
      : [],
    apart = houses.flatMap((h) =>
      differs(h, h.theirs).map((k) => ({
        house: h.house,
        width: WIDTHS[k],
        open: h.theirs[k].open,
        way: h.theirs[k].way,
        why: why(h, k)
      }))
    ),
    different = new Set(apart.map((a) => a.house)).size
  const checks = [
    ...rooms.map((r) => ({ what: `random robot, ${r.room} m`, fine: r.k >= 0.9 && r.k <= 1.3 && r.r2 > 0.98 })),
    ...lanes.map((r) => ({
      what: `lanes, overlap ${r.overlap} m, ${r.sd} m`,
      fine: Math.abs(r.missed - r.said) < 0.003
    })),
    ...(houses.length
      ? [{ what: `houses, ${different} of ${houses.length} differ`, fine: different <= APART * houses.length }]
      : [])
  ]
  return {
    data: { rooms, lanes, houses: houses.length, reach, different, apart, checks, fine: checks.every((c) => c.fine) },
    text: [
      'A robot that turns at random in an empty room should clean 1 - exp(-d / k) of it after d metres, with k = area / brush width.',
      table(
        ['Room', 'Runs', 'k, in area / width', 'SD', 'R2'],
        rooms.map((r) => [`${r.room} m`, r.runs, fixed(r.k, 2), fixed(r.spread, 2), fixed(r.r2, 3)])
      ),
      'Straight lanes in an empty room, a constant normal error for every lane. Share of floor missed, %.',
      table(
        ['Overlap', 'Error, cm', 'Formula: edges', 'Formula: lanes', 'Together', 'Simulated'],
        lanes.map((r) => [
          `${r.overlap * 100} cm`,
          r.sd * 100,
          ...[r.edgesSay, r.lanesSay, r.said, r.missed].map((v) => fixed(100 * v, 2))
        ])
      ),
      ...(reach.length ? aboutHouses(houses, reach, apart, different) : []),
      checks.every((c) => c.fine)
        ? 'All checks passed.'
        : `Failed: ${checks
            .filter((c) => !c.fine)
            .map((c) => c.what)
            .join('; ')}.`
    ],
    figures: { 'e0-known': picture(lanes, houses) }
  }
}

function aboutHouses(houses, reach, apart, different) {
  const pc = (v) => fixed(v === undefined ? null : 100 * v),
    sides = ({ only: [here, there] }) => `${here.length} / ${there.length}`
  return [
    `ProcTHOR test houses with two rooms or more (${houses.length}) in which a disc gets from the front door to a room of every kind, %, against the answer that Sokienah et al. (2026) give for every single house: at 40 cm by their squares of 2 cm, else by their exact shapes. Theirs is the rule that the disc starts inside at the place nearest to the shut front door, at most 80 cm away, and that walls are 8 cm thick. We wrote it down after reading their paper and their code, so this checks our geometry and is no independent prediction. Ours is that the disc comes in through the open door. "Only here / only there" counts houses that are open by one answer and shut by the other.`,
    table(
      [
        'Disc',
        'Published',
        'Here, their rule',
        'only here / only there',
        'Here, our rule',
        'only here / only there',
        `Here, our rule on squares of ${100 * SQUARE} cm`
      ],
      reach.map((r) => [
        `${r.width * 100} cm`,
        pc(r.published),
        pc(r.theirs.share),
        sides(r.theirs),
        pc(r.ours.share),
        sides(r.ours),
        pc(r.squaresHere)
      ])
    ),
    `By their rule, houses that come out differently for one disc or more: ${different} of ${houses.length}. The study stops at more than ${Math.floor(APART * houses.length + 1e-9)}.`,
    ...(apart.length
      ? [
          table(
            ['House', 'Disc', 'Here', 'There', 'Widest way here, cm', 'Why'],
            apart.map((a) => [
              a.house,
              `${a.width * 100} cm`,
              ...(a.open ? ['open', 'shut'] : ['shut', 'open']),
              a.way ? `${a.way > WIDEST - 1e-6 ? 'over ' : ''}${fixed(100 * a.way, 2)}` : 'no place to start',
              a.why ?? 'not explained'
            ])
          )
        ]
      : [])
  ]
}

function picture(lanes, houses) {
  const LOOKS = [
      { kind: 'a', shape: 'round' },
      { kind: 'b', shape: 'square' },
      { kind: 'c', shape: 'diamond' }
    ],
    overlaps = [...new Set(lanes.map((r) => r.overlap))],
    panels = [
      {
        title: 'Straight lanes: floor missed, %',
        xLabel: 'says the formula',
        yLabel: 'simulated',
        dots: lanes.map((r) => ({
          x: 100 * r.said,
          y: 100 * r.missed,
          ...LOOKS[overlaps.indexOf(r.overlap)],
          name: `${fixed(100 * r.sd, 0)} cm of error, ${fixed(100 * r.overlap, 0)} cm of overlap`
        }))
      }
    ]
  if (houses.length)
    panels.push({
      title: 'The widest disc that gets into every kind of room, cm',
      xLabel: 'published, on squares of 2 cm',
      yLabel: 'here, by their rule',
      from: 0,
      to: 100,
      dots: houses.map((h) => {
        // Where a disc starts depends on its width: the widest one that gets through tells most.
        const k = Math.max(
          0,
          h.theirs.findLastIndex((d) => d.open)
        )
        return {
          x: 100 * Math.min(h.widest, WIDEST),
          y: 100 * h.theirs[k].way,
          kind: 'z faint',
          name: `house ${h.house}`
        }
      })
    })
  return diagonal(panels, {
    title: 'Against known answers',
    note: `${houses.length ? 'Left: lanes' : 'Lanes'} 30 cm wide in an empty room, a normal error of 2, 3 and 5 cm for every lane.${houses.length ? ` Right: one dot for each of ${houses.length} test houses of ProcTHOR-10K; what is wider than ${fixed(100 * WIDEST)} cm is drawn at ${fixed(100 * WIDEST)}. Only three discs were asked here, and a disc of another width can start in another place, so a dot may lie too low.` : ''}`,
    keys: overlaps.map((o, k) => ({ label: `lanes overlap by ${fixed(100 * o, 0)} cm`, ...LOOKS[k] }))
  })
}
