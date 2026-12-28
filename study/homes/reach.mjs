// Compares our answers with those of a published study, house by house: does a disc get from the front door to a room of every kind?
//
//   node study/homes/reach.mjs                    all 787 test houses with two rooms or more, by either rule for the start (some minutes)
//   node study/homes/reach.mjs --houses 193,354   only these
//   node study/homes/reach.mjs --ways             by our rule also with chairs and tables on legs, and with walls only
//   node study/homes/reach.mjs --squares 0.01     by our rule also on squares of so many metres, as a robot with a map sees it
import { parseArgs } from 'node:util'
import { fixed, table } from '../tables.js'
import { boxed, houseAt } from './procthor.js'
import { PUBLISHED, WIDTHS, answers, reached, shutTo } from './reach.js'

const { values } = parseArgs({
    options: { houses: { type: 'string' }, ways: { type: 'boolean' }, squares: { type: 'string' } }
  }),
  { houses, shut } = await answers(),
  wanted = values.houses?.split(',').map(Number) ?? houses,
  exactly = (how, rule) => (flat, entrance) =>
    Object.values(reached(how(flat), entrance, WIDTHS, rule)).map((r) => !r.shut.length),
  asked = {
    'here, their rule': exactly(boxed, 'theirs'),
    'here, our rule': exactly(boxed, 'ours'),
    ...(values.squares && {
      [`our rule, squares of ${values.squares} m`]: (flat, entrance) =>
        Object.values(shutTo(boxed(flat), entrance, WIDTHS, +values.squares)).map((kinds) => !kinds.length)
    }),
    ...(values.ways && {
      'our rule, chairs and tables on legs': exactly((flat) => flat, 'ours'),
      'our rule, walls and doors only': exactly((flat) => ({ ...flat, furniture: [] }), 'ours')
    })
  },
  open = Object.fromEntries(Object.keys(asked).map((name) => [name, []])),
  strange = wanted.filter((house) => !houses.includes(house))
if (strange.length) {
  console.error(`They say nothing about house ${strange.join(', ')}`)
  process.exit(1)
}
for (const [i, house] of wanted.entries()) {
  const { flat, entrance } = await houseAt(house)
  for (const [name, ask] of Object.entries(asked)) open[name].push(ask(flat, entrance))
  if (process.stderr.isTTY) process.stderr.write(`\r${i + 1} houses`)
}
if (process.stderr.isTTY) process.stderr.write('\r')

const share = (list) => WIDTHS.map((_, k) => fixed((100 * list.filter((o) => o[k]).length) / wanted.length)),
  theirs = wanted.map((house) => WIDTHS.map((w) => !shut[w].includes(house))),
  whole = (key) => WIDTHS.map((w) => fixed(PUBLISHED[w][key]))
console.log(
  `Houses in which a disc gets to a room of every kind, %. ${wanted.length} ProcTHOR test houses, things as boxes.\n`
)
console.log(
  table(
    ['', ...WIDTHS.map((w) => `${w} m`)],
    [
      ...(values.houses
        ? [['published, house by house', ...share(theirs)]]
        : [
            ['published, exact shapes', ...whole('exact')],
            ['published, squares of 2 cm', ...whole('squares')]
          ]),
      ...Object.entries(open).map(([name, list]) => [name, ...share(list)])
    ]
  )
)
console.log(
  '\nHouses that come out differently, against their exact shapes and at 0.4 m against their squares:\n' +
    ['here, their rule', 'here, our rule']
      .flatMap((name) =>
        WIDTHS.map((w, k) => {
          const only = (here) => wanted.filter((_, i) => open[name][i][k] === here && theirs[i][k] !== here)
          return `${name}, ${w} m: open only here ${only(true).join(' ') || 'none'}; open only there ${only(false).join(' ') || 'none'}`
        })
      )
      .join('\n')
)
