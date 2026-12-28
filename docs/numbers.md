# Where the numbers come from

The measured numbers in the README, in `docs/`, `bridge/` and `study/`, each with the command that makes it. If you want to quote one, run
its command first: that gives the number of the code you have. Everything about our robot is **simulated**. No real one has driven for any
of them.

The first table was made on 27 December 2026, all of it with the same code:

- Our robot's brain and body have the checksum `382363b57301`, which `node tools/drive.mjs missions studio` prints. If yours prints another
  one, the brain has changed since.
- The rest has no checksum. The history of the public repository begins later than this table, so if in doubt, run the command.
- Node 22.24.0 on Linux, MuJoCo 4.2.0, Gazebo Harmonic 8.16 with ROS 2 Jazzy.

Whatever we ran twice with this code gave the same digits twice, except in Gazebo, which runs against the clock. We have only tried that on
one computer.

## Made with this code

"Took" is for one or two threads of a 2.8 GHz server that had other work as well.

| Where                                                              | What                                                                          | Command                                                                                                                                                                                                    | Took              |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| [brains.md](brains.md), "They know where they are"                 | eight brains, twelve flats, one hour each; also the shares in the main README | `node tools/bench.mjs --flats studio,two-bedroom,family,loft,random:1-8 --luck 1 --brains bounce,spiral,greedy,snake,ba,stc,flatbot,known`                                                                 | 5 min             |
| [brains.md](brains.md), "They have to find out"                    | the same with slipping wheels and a noisy laser                               | the same with `--sense vacuum --locate scan`                                                                                                                                                               | 13 min            |
| the same, how much depends on the robot                            | our robot and `greedy` with six sets of faults in wheels and laser            | the same with `--luck 1-6 --brains flatbot,greedy --sense vacuum --locate scan`                                                                                                                            | 24 min            |
| [brains.md](brains.md), "What the free place in a tile is worth"   | `ba` against a stricter copy                                                  | the command there, with the one line changed that the text names                                                                                                                                           | 81 s              |
| [brains.md](brains.md), "What is checked"                          | the law of the random robot, the bound of Spiral-STC, no tile left out        | `node --test test/baselines.test.js`                                                                                                                                                                       | 35 s              |
| [bridge/README.md](../bridge/README.md), "What it sees"            | MuJoCo's laser against ours, 360,000 rays                                     | `node tools/drive.mjs scans`                                                                                                                                                                               | 10 s              |
| the same, "How it moves"                                           | straight lines, turns, squares                                                | `node tools/drive.mjs moves`                                                                                                                                                                               | 17 s              |
| the same, "What comes of it"                                       | 14 flats in both simulators, told and finding out; also in the main README    | `node tools/drive.mjs missions`, and with `--locate scan --sense vacuum`                                                                                                                                   | 70 min            |
| the same, table of senses                                          | the four drawn flats with better and worse senses                             | `node tools/drive.mjs missions studio two-bedroom family loft`, with `--locate scan --sense ideal`, `good` and `stress`, and with `--locate wheels --sense vacuum`; the cheap vacuum is from the row above | 45 min            |
| the same, more luck in the loft                                    | seeds 1 to 5                                                                  | `node tools/drive.mjs missions loft --locate scan --sense vacuum --seed 1`, and so on                                                                                                                      | 25 min            |
| the same, "In Gazebo"                                              | the studio, over ROS 2                                                        | `ros2 launch bridge/ros/gazebo.launch.py flat:=plans/studio.json out:=runs/studio`, then `node tools/drive.mjs score plans/studio.json runs/studio/truth.jsonl`; with `amcl:=true` for AMCL                | 14 to 27 min each |
| [homes.md](homes.md), "How close the made-up flats come"           | sizes of rooms, doors and gaps in four lots of homes                          | `node study/homes/compare.mjs`                                                                                                                                                                             | 2 min             |
| [homes.md](homes.md), "Against published answers"                  | reachability in the 787 ProcTHOR test houses                                  | `node study/homes/reach.mjs --ways --squares 0.01`                                                                                                                                                         | 19 min            |
| [homes.md](homes.md), "Where they come from"                       | which homes can be used                                                       | `node tools/procthor.mjs list` and `node tools/swiss.mjs list`                                                                                                                                             | 2 min             |
| [smallest-shift.md](smallest-shift.md), "How we tried to break it" | random rooms, all ways together                                               | `CASES=200000 SEED=1 node --test test/advice.test.js`                                                                                                                                                      | 6 min             |
| the same                                                           | random rooms, the two longest ways                                            | `node -e "import('./study/bound.js').then((b) => console.log(b.tryBound({ cases: 100000, seed: 1, turning: false })))"`, and with `turning: true`                                                          | 19 min            |
| the same                                                           | the second program, without our code                                          | `python3 test/shift.py 1000 1` and `python3 test/shift.py 1000 2`, needs shapely 2                                                                                                                         | 10 min            |
| the same, "12 cm", "9 cm", "34.8 cm" and other examples            | the family flat and the loft with a robot 34 cm wide                          | the lines [below](#one-flat-at-a-time)                                                                                                                                                                     |                   |
| [simulators.md](simulators.md), first table                        | exported files against the browser's own world                                | `node --test test/export.test.js`                                                                                                                                                                          | 12 s              |

## Not made again for this page

These have a command too, but the numbers are from earlier runs, or belong to pages that say themselves what they were made with:

| Where                                                                        | What                                                         | Command                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the pictures in the main README and their descriptions                       | gaps, moves, floor gained, the race after ten minutes        | `node tools/film.mjs --stills`                                                                                                                                                                                                                     |
| `README.md` ("The study"), `docs/study.md`, `study/README.md`, `docs/paper/` | what the study reports                                       | `node study/run.mjs --full`, which took ours 12 hours on four threads, or `--quick` for the ten homes for development. What ours gave is in [`study/results/`](../study/results/README.md), and the report there carries the checksums of its code |
| `study/README.md`, how often an interval misses                              | made-up losses                                               | `node --test test/study.test.js`                                                                                                                                                                                                                   |
| `study/real.json`                                                            | errors of real drones, a car and a camera, from public files | `node study/real.mjs`                                                                                                                                                                                                                              |

## Measured by somebody else

| Number                                                                         | Whose                                                       | Where to look                                                                    |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| reachability of the ProcTHOR test houses, rows "published"                     | Sokienah, Bouzir and Berkouk 2026, taken from their deposit | `study/homes/lists/published.json`, [homes.md](homes.md)                         |
| "approximately five times" as long for a random robot                          | a patent of iRobot, seen only as a search result shows it   | [brains.md](brains.md), sources                                                  |
| speeds and sizes of a TurtleBot 4 and a Create 3                               | their documentation, read in December 2026                  | [real-robot.md](real-robot.md), [turtlebot4.yaml](../bridge/ros/turtlebot4.yaml) |
| figures of laser makers, and the wheels of iRobot Creates under motion capture | named beside each number                                    | [`src/noise.js`](../src/noise.js)                                                |

## Without a command

**Chosen, not measured.** How bad wheels and laser are ([`src/noise.js`](../src/noise.js), except the wheels of `stress`), how far chairs
stand pulled out (`STUDY` in [`src/plan/generate.js`](../src/plan/generate.js)), 360 rays, a map of 5 cm squares, a world of 2 cm squares
and a score of 1 cm squares.

**Checked once by hand, with no script here to do it again:**

- the second table in [simulators.md](simulators.md);
- in [bridge/README.md](../bridge/README.md): how far off the robot was on its map in Gazebo, how long Gazebo took, the mission in which
  AMCL lost the robot, what AMCL does with its default settings, and what an older brain did;
- in [homes.md](homes.md): why five houses come out differently, and our first count.

Comments in the source are not covered here. If you find another number without a command, [tell us](../CONTRIBUTING.md).

## How fast it is

Processor time in Node on that server, for the family flat with its nine rooms. Three tries on one afternoon, while it was more or less busy
with other things:

|                                               |                            |
| --------------------------------------------- | -------------------------: |
| where one robot gets to, `fit()`              |               0.2 to 0.4 s |
| the same for robots of all sizes, `profile()` |               0.6 to 1.0 s |
| what to move for one gap, `consult()`         |               0.7 to 1.1 s |
| a whole mission, told where it is             | 340 to 610 times real time |
| a whole mission, finding its place by laser   | 110 to 150 times real time |

To repeat it, save this as `speed.mjs` in the main folder and run `node speed.mjs`:

```js
import { readFileSync } from 'node:fs'
import { ROBOT, Robot, check, consult, fit, profile, worldFrom } from './src/index.js'

const plan = check(JSON.parse(readFileSync('plans/family.json')))
const world = worldFrom(plan)
const { home } = new Robot(world)
const [gap] = fit(world, home, world.flat).blocked

// The middle one of so many tries, in milliseconds of processor time.
const spent = (f, tries = 9) => {
  const list = Array.from({ length: tries }, () => {
    const from = process.cpuUsage()
    f()
    const { user, system } = process.cpuUsage(from)
    return (user + system) / 1000
  })
  return list.sort((a, b) => a - b)[tries >> 1]
}
const drive = (senses) => {
  const robot = new Robot(world, { seed: 7, ...senses })
  while (robot.phase !== 'done') robot.step()
  return robot.time * 1000
}
const show = (what, ms) => console.log(what.padEnd(40), ms.toFixed(0))

show(
  'where the robot gets to, ms',
  spent(() => fit(world, home, world.flat))
)
show(
  'the same for robots of all sizes, ms',
  spent(() => profile(plan))
)
show(
  'what to move for one gap, ms',
  spent(() => consult(plan, ROBOT)(gap))
)
for (const senses of [{}, { sense: 'vacuum', locate: 'scan' }])
  show(`times real time, ${senses.locate ?? 'told where it is'}`, drive(senses) / spent(() => drive(senses), 3))
```

## One flat at a time

What the program says about the gaps in a flat, with the numbers before they are rounded. In the main folder:

```sh
node --input-type=module -e "
import { readFileSync } from 'node:fs'
import { ROBOT, Robot, check, consult, fit, worldFrom } from './src/index.js'
const plan = check(JSON.parse(readFileSync('plans/family.json'))), world = worldFrom(plan)
for (const at of fit(world, new Robot(world).home, world.flat).blocked) console.log(at, consult(plan, ROBOT)(at))"
```

`gap` is the gap in metres, `area` the floor behind it, `cm` how far to move the thing, `atLeast` what cannot be enough.
