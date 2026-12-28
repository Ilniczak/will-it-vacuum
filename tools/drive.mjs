// The same brain in another simulator: drives MuJoCo and flatbot side by side and prints how far apart they are. Run it with --help.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { driver } from '../bridge/far.js'
import { Lab, drive, version } from '../bridge/mujoco/lab.js'
import { BRAINS } from '../src/brains/index.js'
import { Contestant } from '../src/brains/pilot.js'
import { check, expand, label } from '../src/plan/plan.js'
import { generate } from '../src/plan/generate.js'
import { SENSES } from '../src/noise.js'
import { causes } from '../src/score.js'
import { RANGE, RAYS, STEP, Vacuum, random, truthOf, wrap } from '../src/vacuum.js'
import { ROBOT, World, worldFrom } from '../src/world.js'

const HELP = `The brain that runs on the page, with its body in MuJoCo.

  node tools/drive.mjs scans              1,000 looks from random places, ray by ray against flatbot's own
  node tools/drive.mjs moves              straight lines, turns on the spot, a 4 x 4 m square both ways
  node tools/drive.mjs missions           whole missions: the four drawn flats and ten made-up ones
  node tools/drive.mjs missions studio random:3 --brain snake --seed 2
  node tools/drive.mjs score plans/studio.json truth.jsonl
                                          how much floor a run from elsewhere has cleaned; lines of [seconds, x, y, yaw]

A flat is studio, random:3 or a plan in a file.

--brain     flatbot, ${Object.keys(BRAINS).join(', ')}. The default is flatbot
--seed      luck: a whole number. The default is 7
--minutes   when to stop at the latest. The default is 90
--locate    how the brain knows where it is: perfect, scan or wheels, see src/vacuum.js. The default is perfect
--sense     how good its wheels and its laser are: ideal, good, vacuum or stress, see src/noise.js. The default is ideal
--python    a Python 3 with \`pip install mujoco\`. The default is $FLATBOT_PYTHON or else python3
--out       also write everything as JSON to this file

For ROS 2 and Gazebo see bridge/README.md.
`
const DRAWN = ['studio', 'two-bedroom', 'family', 'loft'],
  MADE = Array.from({ length: 10 }, (_, k) => `random:${k + 1}`)

class Mistake extends Error {} // the person's, not ours: shown without a stack

function flatOf(name) {
  const [, seed] = /^random:(\d+)$/.exec(name) || []
  if (seed) return check(generate(+seed))
  const file = fs.existsSync(name) ? name : new URL(`../plans/${name}.json`, import.meta.url)
  if (!fs.existsSync(file))
    throw new Mistake(`There is no flat ${name}. A flat is studio, random:3 or a plan in a file`)
  return check(JSON.parse(fs.readFileSync(file, 'utf8')))
}

/** A checksum over the files a brain is made of, whatever they import included: is it the one that runs on the page? */
export function fingerprint(brain) {
  const all = new Map(),
    add = (url) => {
      if (all.has(url.href)) return
      const text = fs.readFileSync(url, 'utf8')
      all.set(url.href, text)
      for (const [, , from] of text.matchAll(/^(import|export|\}) (?:.*?from )?'(\.[^']+)'/gm)) add(new URL(from, url))
    }
  for (const f of brain === 'flatbot' ? ['robot.js'] : ['brains/pilot.js', `brains/${brain}.js`])
    add(new URL(`../src/${f}`, import.meta.url))
  const sum = createHash('sha256')
  for (const href of [...all.keys()].sort()) sum.update(all.get(href))
  return {
    files: [...all.keys()].map((href) => href.split('/src/')[1]).sort(),
    sum: sum.digest('hex').slice(0, 12)
  }
}

const sorted = (list) => Float64Array.from(list).sort(),
  part = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))],
  mean = (list) => list.reduce((a, b) => a + b, 0) / list.length,
  cm = (m, digits = 1) => (m * 100).toFixed(digits),
  deg = (a, digits = 1) => ((a * 180) / Math.PI).toFixed(digits)

function markdown(head, rows) {
  const width = head.map((h, k) => Math.max(h.length, ...rows.map((r) => r[k].length))),
    line = (cells) => `| ${cells.map((c, k) => (k ? c.padStart(width[k]) : c.padEnd(width[k]))).join(' | ')} |`
  return [
    line(head),
    `| ${width.map((w, k) => (k ? `${'-'.repeat(w - 1)}:` : '-'.repeat(w))).join(' | ')} |`,
    ...rows.map(line)
  ].join('\n')
}

// ---------- layer 1: what it sees ----------

/** Looks around from random places the robot can get to, in both worlds, and compares every ray. */
async function scans(flats, { python, seed, count = 1000 }) {
  const rows = [],
    all = { grid: [], exact: [], miss: 0, rays: 0 }
  for (const [k, name] of flats.entries()) {
    const plan = flatOf(name),
      world = worldFrom(plan),
      exact = new World({ ...plan, dock: { at: world.dock.at, heading: world.dock.heading } }, ROBOT),
      lab = await Lab.open(expand(plan), ROBOT, python),
      rnd = random(seed * 1000 + k),
      { home } = new Vacuum(world),
      places = [...world.reach(home.x, home.y)].flatMap((r, c) => (r ? [c] : [])),
      here = { grid: [], exact: [], miss: 0, rays: 0 }
    for (let n = Math.floor((count * k) / flats.length); n < Math.floor((count * (k + 1)) / flats.length); n++) {
      const c = places[Math.floor(rnd() * places.length)],
        x = world.x0 + ((c % world.nx) + rnd()) * world.cell,
        y = world.y0 + (Math.floor(c / world.nx) + rnd()) * world.cell,
        th = rnd() * 2 * Math.PI,
        { scan } = await lab.ask({ put: [x, -y, -th], look: 0 })
      for (let i = 0; i < RAYS; i++) {
        const a = th - (i / RAYS) * 2 * Math.PI,
          far = scan.r[i],
          grid = world.ray(x, y, a, RANGE),
          drawn = exact.ray(x, y, a, RANGE)
        here.rays++
        if (far < 0 !== grid >= RANGE) here.miss++
        if (far < 0 || grid >= RANGE) continue
        here.grid.push(Math.abs(far - grid))
        if (drawn < RANGE) here.exact.push(Math.abs(far - drawn))
      }
    }
    await lab.close()
    rows.push(sight(name, here))
    for (const key of ['grid', 'exact']) for (const d of here[key]) all[key].push(d)
    all.miss += here.miss
    all.rays += here.rays
  }
  rows.push(sight('all', all))
  console.log(
    `${count} looks, ${all.rays} rays: MuJoCo against flatbot's 2 cm squares, and against the exact shapes of the plan\n`
  )
  console.log(
    markdown(
      [
        'Flat',
        'Median, cm',
        '95 %, cm',
        'More than 5 cm off',
        'Only one sees something',
        'Exact: median, cm',
        '95 %, cm'
      ],
      rows.map((r) => r.cells)
    )
  )
  return rows.map(({ cells: _, ...r }) => r)
}

function sight(flat, { grid, exact, miss, rays }) {
  const g = sorted(grid),
    e = sorted(exact),
    r = {
      flat,
      median: part(g, 0.5),
      p95: part(g, 0.95),
      far: g.filter((d) => d > 0.05).length / rays,
      miss: miss / rays,
      exactMedian: part(e, 0.5),
      exactP95: part(e, 0.95)
    }
  r.cells = [
    flat,
    cm(r.median, 2),
    cm(r.p95, 2),
    `${(100 * r.far).toFixed(2)} %`,
    `${(100 * r.miss).toFixed(2)} %`,
    cm(r.exactMedian, 3),
    cm(r.exactP95, 3)
  ]
  return r
}

// ---------- layer 2: how it moves ----------

const SIDE = 4,
  // One empty room with nothing in it but the dock, and a place in it with room for everything below.
  HALL = {
    flatbot: 1,
    name: 'Empty room',
    rooms: [{ name: 'Room', floor: 'oak', rects: [[0, 0, 10, 10]] }],
    openings: [],
    furniture: [],
    dock: { at: [5, 0.11], heading: 90 }
  },
  START = { x: 5, y: 2.5, th: Math.PI / 2 }

const line = (v, metres) => Array(Math.round(metres / Math.abs(v) / STEP)).fill([v, 0]),
  spin = (w, turns) => Array(Math.round((turns * 2 * Math.PI) / Math.abs(w) / STEP)).fill([0, w]),
  rest = Array(20).fill([0, 0]),
  round = (side) => [0, 1, 2, 3].flatMap(() => [...line(0.3, SIDE), ...rest, ...spin(side * 1.5, 0.25), ...rest])
const MOVES = [
  ['4 m ahead at 0.35 m/s', line(0.35, 4)],
  ['4 m ahead at 0.1 m/s', line(0.1, 4)],
  ['1 m back at 0.12 m/s', line(-0.12, 1)],
  ['One turn at 2.6 rad/s', spin(2.6, 1)],
  ['One turn at 0.5 rad/s', spin(0.5, 1)],
  ['One turn back at 2.6 rad/s', spin(-2.6, 1)],
  ['Square clockwise', round(1)],
  ['Square counterclockwise', round(-1)]
]
// The square as two brains drive it: one that only says how far and how much, and one that says where to.
const BLIND = (side) =>
    function* (robot) {
      for (let k = 0; k < 4; k++) {
        yield* robot.forward(SIDE)
        yield* robot.turn(side * 90)
      }
    },
  SEEING = (side) =>
    function* (robot) {
      const { x, y } = START
      for (const [ahead, right] of [
        [SIDE, 0],
        [SIDE, -side * SIDE],
        [0, -side * SIDE],
        [0, 0]
      ])
        yield* robot.goTo(x + right, y + ahead)
    }

async function moves(python) {
  const plan = check(HALL),
    flat = expand(plan),
    world = worldFrom(plan),
    out = [],
    lab = await Lab.open(flat, ROBOT, python)
  // The same orders, one for every tick, and nobody looks where that leads.
  for (const [name, orders] of MOVES) {
    const here = Object.assign(new Vacuum(world), START)
    let there = await lab.ask({ put: [START.x, -START.y, -START.th] }),
      turned = 0,
      due = 0,
      last = there.pose[2]
    for (const [v, w] of [...orders, ...rest]) {
      here._move(v, w)
      due += w * STEP
      there = await lab.ask({ v: here.v, w: -w, for: STEP })
      turned -= wrap(there.pose[2] - last)
      last = there.pose[2]
    }
    out.push({
      name,
      how: 'orders only',
      apart: Math.hypot(there.pose[0] - here.x, -there.pose[1] - here.y),
      turned: turned - due,
      wheels: Math.hypot(there.pose[0] - there.odom[0], there.pose[1] - there.odom[1])
    })
  }
  await lab.close()
  for (const [square, how] of [
    [BLIND, 'brain: forward, turn'],
    [SEEING, 'brain: goTo']
  ])
    for (const side of [1, -1]) {
      const lab = await Lab.open(flat, ROBOT, python),
        brain = { default: square(side) },
        { robot, path } = await drive(lab, { brain, spec: ROBOT, world }),
        { pose } = await lab.ask({}),
        here = new Contestant(world, brain.default)
      await lab.close()
      while (here.phase === 'run') here.step()
      if (robot.error || here.error) throw robot.error ?? here.error
      out.push({
        name: `Square ${side > 0 ? 'clockwise' : 'counterclockwise'}`,
        how,
        apart: Math.hypot(path.at(-1)[0] - here.x, path.at(-1)[1] - here.y),
        turned: wrap(-pose[2] - here.th)
      })
    }
  console.log(
    markdown(
      ['Move', 'Driven', 'Apart at the end, cm', 'Turned more or less, degrees', 'Wheels off the truth, cm'],
      out.map((r) => [r.name, r.how, cm(r.apart), deg(r.turned), r.wheels === undefined ? '' : cm(r.wheels)])
    )
  )
  return out
}

// ---------- layer 3: what comes of it ----------

const summary = (robot, path, world, minutes) => {
  const { share, missed, swept, reachable } = causes(path, world)
  return {
    share,
    missed,
    swept,
    reachable,
    grid: robot.progress,
    minutes: robot.phase === 'done' ? robot.time / 60 : null,
    time: Math.min(robot.time / 60, minutes),
    metres: robot.travelled,
    bumps: robot.bumps,
    outcome: robot.outcome ?? robot.phase,
    error: robot.error?.message
  }
}

/** One flat, one brain, one seed, in both worlds. */
async function pair(name, { brain, seed, minutes, locate, sense, python }) {
  const plan = flatOf(name),
    world = worldFrom(plan),
    here = driver(brain)(world, { seed, locate, sense }),
    trail = [],
    note = () => {
      const { x, y } = truthOf(here)
      trail.push([x, y])
    }
  note()
  while (here.phase !== 'done' && here.phase !== 'failed' && here.time < minutes * 60) {
    here.step()
    note()
  }
  const lab = await Lab.open(expand(plan), ROBOT, python),
    began = performance.now(),
    { robot, path } = await drive(lab, { brain, spec: ROBOT, world, seed, sense }, { minutes, locate }),
    took = (performance.now() - began) / 1000
  await lab.close()
  return {
    flat: name,
    title: label(plan.name),
    brain,
    seed,
    flatbot: summary(here, trail, world, minutes),
    mujoco: { ...summary(robot, path, world, minutes), seconds: took }
  }
}

async function missions(flats, options) {
  const results = new Array(flats.length)
  let next = 0
  const lane = async () => {
    while (next < flats.length) {
      const k = next++
      results[k] = await pair(flats[k], options)
      process.stderr.write(
        `${flats[k]}: ${(100 * results[k].flatbot.share).toFixed(1)} and ${(100 * results[k].mujoco.share).toFixed(1)} %\n`
      )
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(3, availableParallelism() - 1)) }, lane))
  const pct = (v) => (100 * v).toFixed(1),
    both = (r, f) => [f(r.flatbot), f(r.mujoco)],
    apart = results.map((r) => r.mujoco.share - r.flatbot.share)
  console.log(
    markdown(
      [
        'Flat',
        'Cleaned, %: flatbot',
        'MuJoCo',
        'Apart',
        'Minutes: flatbot',
        'MuJoCo',
        'Metres: flatbot',
        'MuJoCo',
        'Bumps: flatbot',
        'MuJoCo',
        'End: flatbot',
        'MuJoCo'
      ],
      results.map((r, k) => [
        r.flat,
        ...both(r, (o) => pct(o.share)),
        (apart[k] > 0 ? '+' : '') + pct(apart[k]),
        ...both(r, (o) => o.time.toFixed(1)),
        ...both(r, (o) => o.metres.toFixed(0)),
        ...both(r, (o) => String(o.bumps)),
        ...both(r, (o) => o.outcome)
      ])
    )
  )
  const worst = Math.max(...apart.map(Math.abs))
  console.log(
    `\n${results.length} flats, brain ${options.brain} (${options.sum}), seed ${options.seed}, position ${options.locate}, senses ${options.sense}. ` +
      `MuJoCo minus flatbot: mean ${pct(mean(apart))} points, on average ${pct(mean(apart.map(Math.abs)))} apart, at most ${pct(worst)}`
  )
  return results
}

/** How much floor a run recorded somewhere else has cleaned. The file has [seconds, x, y, yaw] on every line, in the frame of the exports. */
function score(name, file) {
  const world = worldFrom(flatOf(name)),
    lines = fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse),
    path = []
  let metres = 0
  for (const [, x, y] of lines) {
    const last = path.at(-1) ?? [x, -y],
      l = Math.hypot(x - last[0], -y - last[1])
    metres += l
    // As fine as the robot's own ticks, so that a fast stretch leaves no holes.
    for (let s = 0.01; s < l; s += 0.01)
      path.push([last[0] + ((x - last[0]) * s) / l, last[1] + ((-y - last[1]) * s) / l])
    path.push([x, -y])
  }
  const { share, swept, reachable, missed } = causes(path, world),
    minutes = (lines.at(-1)[0] - lines[0][0]) / 60
  console.log(
    `Cleaned ${(100 * share).toFixed(1)} % of the floor it can reach (${reachable.toFixed(1)} m2) in ${minutes.toFixed(1)} min and ${metres.toFixed(0)} m\n` +
      `Missed: ${missed.edge.toFixed(2)} m2 along edges, ${missed.lanes.toFixed(2)} m2 between lanes, ${missed.never.toFixed(2)} m2 never visited. ` +
      `It cannot get into ${missed.out.toFixed(2)} m2`
  )
  return { share, swept, reachable, missed, minutes, metres }
}

async function main() {
  let args
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        brain: { type: 'string', default: 'flatbot' },
        seed: { type: 'string', default: '7' },
        minutes: { type: 'string', default: '90' },
        locate: { type: 'string', default: 'perfect' },
        sense: { type: 'string', default: 'ideal' },
        python: { type: 'string', default: process.env.FLATBOT_PYTHON ?? 'python3' },
        out: { type: 'string', short: 'o' },
        help: { type: 'boolean', short: 'h' }
      }
    })
  } catch (e) {
    throw new Mistake(`${e.message.split('. ')[0]}. See --help`)
  }
  const { values: v, positionals } = args,
    [what, ...rest] = positionals,
    seed = +v.seed,
    minutes = +v.minutes
  if (v.help || !what) return process.stdout.write(HELP)
  if (!Number.isInteger(seed) || !(minutes > 0)) throw new Mistake('--seed takes a whole number, --minutes one above 0')
  if (!['perfect', 'scan', 'wheels'].includes(v.locate)) throw new Mistake('--locate is perfect, scan or wheels')
  if (!(v.sense in SENSES)) throw new Mistake(`--sense is ${Object.keys(SENSES).join(', ')}`)
  if (v.brain !== 'flatbot' && !BRAINS[v.brain])
    throw new Mistake(`There is no brain ${v.brain}. There are: flatbot, ${Object.keys(BRAINS).join(', ')}`)
  if (!['scans', 'moves', 'missions', 'score'].includes(what))
    throw new Mistake(`${what} is nothing this can do. See --help`)
  if (what === 'score' && rest.length !== 2) throw new Mistake('score takes a flat and a file. See --help')
  let mujoco = null
  if (what !== 'score' && !(mujoco = await version(v.python)))
    throw new Mistake(`${v.python} has no MuJoCo. Run pip install mujoco, or say --python <another one>`)
  const flats = rest.length ? rest : [...DRAWN, ...MADE],
    // Now, while the files are still the ones that have been loaded. By the end of a long run somebody may have changed them.
    { sum } = fingerprint(v.brain),
    options = { ...v, seed, minutes, sum },
    results =
      what === 'score'
        ? score(...rest)
        : what === 'moves'
          ? await moves(v.python)
          : what === 'scans'
            ? await scans(flats, options)
            : await missions(flats, options)
  if (what !== 'score' && fingerprint(v.brain).sum !== sum)
    console.error(
      `The brain's files have changed since this began. These numbers belong to ${sum}, not to what is there now`
    )
  if (v.out)
    fs.writeFileSync(
      v.out,
      JSON.stringify(
        {
          what,
          mujoco,
          brain: v.brain,
          sum,
          locate: v.locate,
          sense: v.sense,
          seed,
          results
        },
        null,
        1
      ) + '\n'
    )
}

if (process.argv[1] === import.meta.filename)
  main().catch((e) => {
    console.error(e instanceof Mistake || e.constructor === Error ? e.message : e.stack)
    process.exitCode = 1
  })
