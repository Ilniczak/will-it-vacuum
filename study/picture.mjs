#!/usr/bin/env node
// Draws the picture of docs/study.md: one home, cleaned twice with the same errors, once in their own order and once shuffled.
//
//   node study/run.mjs --quick --stages 1        about an hour of one core
//   node study/picture.mjs study/out/quick       writes docs/media/study/order.svg
//
// It is always the first home of the run and its first robot, whatever came of it, so nobody can have picked a nice one.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import '../src/grid.js' // brings the sines that are the same on every computer
import { Floor } from '../src/score.js'
import { drive, errorFor, make } from './drive.js'
import { LOOK } from './errors.js'
import { group, legend, line, linear, page, stamped, text } from './svg.js'
import { fixed } from './tables.js'
import { worldOf } from './worlds.js'

const FILE = path.join(import.meta.dirname, '../docs/media/study/order.svg'),
  KEYS = [
    { label: 'dirty along an edge', kind: 'b', bar: true },
    { label: 'between two lanes', kind: 'a', bar: true },
    { label: 'never visited', kind: 'c', bar: true },
    { label: 'clean', kind: 'clean', bar: true },
    { label: 'out of reach', kind: 'z', bar: true },
    { label: 'wall or furniture', kind: 'wall', bar: true }
  ],
  EVERY = 10, // of so many looks one is drawn: two seconds are less than half a pixel
  stop = (words) => {
    console.error(words)
    process.exit(1)
  }

const [folder = path.join(import.meta.dirname, 'out/quick')] = process.argv.slice(2),
  stage = path.join(folder, '01-order'),
  [first] = (await readdir(stage).catch(() => [])).sort()
if (!first) stop(`There is no run in ${folder}. Make one with: node study/run.mjs --quick --stages 1`)

const { kind, code, job, result } = JSON.parse(await readFile(path.join(stage, first), 'utf8')),
  { home, minutes, final } = job,
  run = (condition) => result.find((r) => r.condition === condition && r.seed === 1),
  luck = { home, seed: 1 }

// The files keep how big the errors were, not every one of them. So the robot that made them drives once more.
const world = await worldOf(home, undefined, final),
  floor = new Floor(world, make(world, 'flatbot', {}).home),
  { row, recording } = drive({ ...luck, brain: 'flatbot', minutes }, 'scan', world, floor, null)
if (Math.abs(row.share - run('scan').share) > 1e-6) stop(`The code has changed since ${folder} was made. Run it again`)

const sides = [
    ['own order', 'In their own order'],
    ['shuffled', 'The same errors, shuffled']
  ].map(([condition, title]) => {
    const error = errorFor(condition, luck, recording),
      off = recording.errors.map((_, k) => Math.hypot(...error.at(k * LOOK).slice(0, 2)))
    return { title, off, ...run(condition) }
  }),
  most = Math.ceil(100 * Math.max(...sides.flatMap((s) => s.off))),
  long = (recording.errors.length * LOOK) / 60

const WIDTH = 680,
  GAP = 28,
  TOP = 82, // the headings of the two sides; what is below counts from there
  CURVE = 40,
  HIGH = 52, // the curve itself
  MAP = CURVE + HIGH + 34,
  wide = (WIDTH - 48 - GAP) / 2,
  { nx, ny } = sides[0].map,
  scale = wide / nx,
  below = TOP + MAP + ny * scale + 26,
  keys = legend(24, below, WIDTH - 48, KEYS)

const side = ({ title, off, share, map }) => {
  const X = linear([0, off.length - 1], [0, wide]),
    Y = linear([0, most], [HIGH, 0]),
    d = off.flatMap((v, k) => (k % EVERY ? [] : `${X(k).toFixed(1)} ${Y(100 * v).toFixed(1)}`)).join('L')
  return [
    text(0, 0, title, 'ink panel'),
    text(0, 19, `${fixed(100 * (1 - share))} % of the floor stays dirty`, 'ink'),
    group(
      0,
      CURVE,
      line(0, 0, wide, 0, 'grid'),
      line(0, HIGH, wide, HIGH, 'axis'),
      `<path d="M${d}" class="line z" style="stroke-width:1"/>`,
      text(0, HIGH + 17, `how far off it is, 0 to ${most} cm`),
      text(wide, HIGH + 17, `${fixed(long, 0)} minutes`, 'soft end')
    ),
    `<g transform="translate(0 ${MAP}) scale(${scale.toFixed(5)})">${map.svg}</g>`
  ]
}

const svg = page(
  {
    width: WIDTH,
    height: below + keys.height,
    title: 'The same errors, in two orders',
    note: 'One robot in one home, twice. All of it is simulated.',
    about: sides.map((s) => `${s.title}: ${fixed(100 * (1 - s.share))} % of the floor stays dirty.`).join(' ')
  },
  sides.map((s, i) => group(24 + i * (wide + GAP), TOP, side(s))),
  keys.svg
)
await mkdir(path.dirname(FILE), { recursive: true })
await writeFile(FILE, stamped(svg, `${kind}, home ${home}, code ${code}`))
console.log(
  `${path.relative(process.cwd(), FILE)}: ${sides.map((s) => `${s.condition} ${fixed(100 * (1 - s.share))} %`).join(', ')}`
)
