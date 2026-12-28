// Are the made-up flats like real ones? Prints how big rooms are, how wide doors, how full the floor and how far things stand apart, for
// real Swiss flats, for the generator in both modes and for ProcTHOR houses: quantiles, and how far each lot is from the real one.
//
//   node study/homes/compare.mjs                             the 60 "eval" flats, 200 made-up flats from seed 2001 on, 200 houses
//   node study/homes/compare.mjs --split dev --from 1        the lot that the study mode was adjusted on
//   node study/homes/compare.mjs --count 60                  fewer of each, faster
//
// The generator's study mode was adjusted by hand on the "dev" flats and on seeds 1 to 300. Never look at seeds 1001 to 1120 here: they
// belong to the main run of the study.
import { parseArgs } from 'node:util'
import { generate } from '../../src/plan/generate.js'
import { check, expand } from '../../src/plan/plan.js'
import { byChance, ks, measure, quantile } from './measure.js'
import { houses } from './procthor.js'
import { flats } from './swiss.js'

const { values } = parseArgs({
    options: {
      split: { type: 'string', default: 'eval' },
      from: { type: 'string', default: '2001' },
      count: { type: 'string', default: '200' }
    }
  }),
  count = +values.count,
  from = +values.from
if (from <= 1120 && from + count > 1001) throw new Error('Seeds 1001 to 1120 are kept for the main run of the study')

async function* real() {
  for await (const { flat } of flats(values.split)) yield flat
}
function* made(options) {
  for (let seed = from; seed < from + count; seed++) yield expand(check(generate(seed, options)))
}
async function* procthor() {
  let n = 0
  for await (const { flat } of houses('test')) {
    if (flat.rooms.length < 2) continue
    if (n++ === count) return
    yield flat
  }
}
const lots = {
    'Swiss flats': real(),
    'study mode': made({ study: true }),
    'default mode': made(),
    ProcTHOR: procthor()
  },
  homes = {}
for (const [name, list] of Object.entries(lots)) {
  homes[name] = []
  for await (const flat of list) {
    homes[name].push(measure(flat))
    if (process.stderr.isTTY) process.stderr.write(`\r${name}: ${homes[name].length}   `)
  }
}
if (process.stderr.isTTY) process.stderr.write('\r')

const of = (use, what) => (h) => h.rooms.filter((r) => r.use === use).map((r) => r[what]),
  number = (use) => (h) => [h.rooms.filter((r) => r.use === use).length],
  width = (door) => (h) => h.ways.filter((w) => w.door === door).map((w) => w.w)
const FIGURES = [
  ['home, m²', (h) => [h.area]],
  ['rooms per home', (h) => [h.rooms.length]],
  ['doors per home', (h) => [h.ways.filter((w) => w.door).length]],
  ['ways per room', (h) => [h.ways.length / h.rooms.length]],
  ['door width, m', width(true)],
  ['open passage width, m', width(false)],
  ...[
    ['living room', 'living'],
    ['bedroom', 'bedroom'],
    ['kitchen of its own', 'kitchen'],
    ['bathroom or toilet', 'bath'],
    ['hall', 'hall']
  ].flatMap(([name, use]) => [
    [`${name}, m²`, of(use, 'area')],
    [`${name}, short side, m`, of(use, 'side')],
    [`${name}, per home`, number(use)]
  ]),
  ['floor under furniture, %', (h) => (h.pieces ? [100 * h.full] : [])],
  ['pieces per 10 m²', (h) => (h.pieces ? [(10 * h.pieces) / h.area] : [])],
  ['gaps under 1.2 m per 10 m²', (h) => (h.pieces ? [(10 * h.gaps.length) / h.area] : [])]
]
const SHARES = [0.05, 0.25, 0.5, 0.75, 0.95],
  names = Object.keys(homes),
  line = (cells) => console.log(`| ${cells.join(' | ')} |`),
  round = (v) => (Number.isNaN(v) ? '' : v < 10 ? v.toFixed(2) : v.toFixed(1))
console.log(
  `${names.map((n) => `${homes[n].length} ${n}`).join(', ')}. Seeds ${from} to ${from + count - 1}, Swiss "${values.split}".\n`
)
console.log(`Every cell: 5, 25, **50**, 75 and 95 % of the values lie below. D: Kolmogorov-Smirnov distance to the Swiss flats, in brackets what
chance alone stays below in 95 of 100 cases if the numbers were independent.\n`)
line(['', ...names])
line(['---', ...names.map(() => '---')])
for (const [title, pick] of FIGURES) {
  const lists = names.map((n) => homes[n].flatMap(pick))
  line([
    title,
    ...lists.map((list, k) => {
      if (!list.length) return ''
      const text = SHARES.map((p) => round(quantile(list, p)))
        .map((v, i) => (i === 2 ? `**${v}**` : v))
        .join(' ')
      return k && lists[0].length
        ? `${text}, D ${ks(lists[0], list).toFixed(2)} (${byChance(lists[0].length, list.length).toFixed(2)})`
        : text
    })
  ])
}

// Counted per 4 cm, so that a rule about 48 cm would stand between two rows.
const furnished = names.filter((n) => homes[n].some((h) => h.pieces)),
  gaps = furnished.map((n) => homes[n].flatMap((h) => h.gaps)),
  pieces = furnished.map((n) => homes[n].reduce((s, h) => s + h.pieces, 0)),
  within = (list, a, b) => list.filter((g) => g >= a - 1e-9 && g < b - 1e-9).length
console.log('\nGaps between two things, or a thing and a wall: how many per 100 pieces of furniture.\n')
line(['gap, cm', ...furnished])
line(['---', ...furnished.map(() => '---')])
for (let a = 0; a < 80; a += 4)
  line([
    `${a} to ${a + 4}`,
    ...gaps.map((list, k) => ((100 * within(list, a / 100, (a + 4) / 100)) / pieces[k]).toFixed(1))
  ])
line([
  'step at 48 cm: 48 to 52, over 44 to 48',
  ...gaps.map((list) => (within(list, 0.48, 0.52) / within(list, 0.44, 0.48)).toFixed(2))
])
