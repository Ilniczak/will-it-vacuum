#!/usr/bin/env node
// A few robots lose very much and can carry a whole average. Which ones, and what happened to them? Lists every pair of runs that is far
// apart, sorted by what the stored numbers say went wrong, and what is left of every mean without them.
//
//   node study/tail.mjs study/out/full             all that is far apart, in Markdown
//   node study/tail.mjs study/out/quick --border 5    another border than the 10 points settled on beforehand
//
// None of this is part of the plan, and it decides nothing: whoever leaves out what lost much gets a smaller mean, whatever is true. It
// reads the files of the jobs and nothing else, drives nothing, and does not open a main run that is still going on.
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { CONDITIONS, yardstick } from './conditions.js'
import { KINDS, asker, called, gaveUp, homely, kindOf, label, more, numbers } from './runs.js'
import { mean, median, spread } from './stats.js'
import { fixed, table } from './tables.js'

// Points between the two runs of a pair, either way, from which on they are far apart. Settled before looking: it is the tenth of the floor
// that runs.js calls giving up, and twice the margin `edge` of the protocol.
const BORDER = 10,
  // These were settled later, on the homes for development and before anybody had seen the main run.
  CAGED = 0.1, // of the floor clean. With less a robot stood at its dock or in front of the first narrow way: the files do not say which
  LOST = 0.2, // metres of error, root mean square: no robot of `vacuum` that finds its place by laser came to more than 14 cm
  HITS = 50, // more than the other one
  LAST = /^(09|10|11)-/, // the stages that the plan gives up if time runs out
  // Beside every condition against its yardstick, the pairs that a hypothesis or a step of the report is about. A hypothesis is about
  // our robot in generated homes, but for H9, which asks all three brains, and H8h, which is H8 in the houses.
  NAMED = [
    ['shuffled', 'own order', 'H8'],
    ['own order, filter', 'shuffled, filter', 'H10'],
    ['shuffled, known', 'own order, known', 'H8 if the map knows'],
    ['white', 'scan', 'H1'],
    ['offset steering', 'offset', 'H3'],
    ['white', 'white, filter', 'H9'],
    ['shuffled', 'own order, later', ''],
    ['own order', 'by place', ''],
    ['by place', 'scan', ''],
    ['blocks 5', 'blocks 5 soft', ''],
    ['slow steering', 'slow', '']
  ]

/**
 * What happened to the one that left more floor, by the first of these that is true; `also` are the others. The files know the end of a run,
 * the size of its error, its hits and the floor it left by cause. They do not know rooms: that it never got into one shows only as floor it
 * never went to, and so does giving up.
 */
const WHY = [
    ['cleaned next to nothing', (r) => r.end === 'stuck' || r.share < CAGED],
    ['lost its way', (r) => r.ate >= LOST],
    ['ran out of time', (r) => r.end === 'time is up'],
    ['found no way back to its dock', (r) => r.end === 'stranded' || r.end === 'failed'],
    ['went home with whole areas not visited', (r) => !!r.missed && gaveUp(r)],
    ['many hits', (r, other) => r.bumps - other.bumps >= HITS],
    ['strips along edges', (r, other) => most(r, other) === 'edge'],
    ['gaps between lanes', (r, other) => most(r, other) === 'lanes'],
    ['patches not visited', (r, other) => most(r, other) === 'never'],
    ['not known', () => true]
  ],
  extra = (r, other, why) => (100 * (r.missed[why] - other.missed[why])) / r.reachable,
  most = (r, other) =>
    r.missed && ['edge', 'lanes', 'never'].reduce((a, b) => (extra(r, other, b) > extra(r, other, a) ? b : a)),
  /** @returns the reasons that are true, the first one first */
  reasons = ([a, b]) => {
    const [r, other] = a.share <= b.share ? [a, b] : [b, a],
      all = WHY.filter(([, is]) => is(r, other)).map(([says]) => says)
    return all.length > 1 ? all.slice(0, -1) : all // the last one is there for those that have no other
  }

const stop = (words) => {
    console.error(words)
    process.exit(1)
  },
  { values: options, positionals } = parseArgs({ options: { border: { type: 'string' } }, allowPositionals: true }),
  border = +(options.border ?? BORDER),
  folder = path.resolve(positionals[0] ?? path.join(import.meta.dirname, 'out/full'))
if (!(border > 0)) stop('--border takes a number of points above 0')

// ---------- what there is ----------
const inside = await readdir(folder).catch(() => stop(`There is no run in ${folder}`)),
  stages = inside.filter((f) => /^\d\d-/.test(f)).sort(),
  // The log says whether a main run has ended, without a result being opened.
  log = await readFile(path.join(folder, 'log.txt'), 'utf8').catch(() => ''),
  // A run in parts writes that line after every part, so there must be something in every stage as well.
  empty = (
    await Promise.all(stages.map(async (s) => !LAST.test(s) && !(await readdir(path.join(folder, s))).length))
  ).some(Boolean),
  ended = /Everything is in .*$/.test(log.trimEnd().split('\n').at(-1)) && !empty,
  early = 'This main run has not ended. Nobody looks at it before that'
if (log.includes('confirmatory') && !ended) stop(early)

const jobs = []
for (const stage of stages)
  for (const file of (await readdir(path.join(folder, stage))).filter((f) => f.endsWith('.json')).sort())
    try {
      jobs.push({ stage, ...JSON.parse(await readFile(path.join(folder, stage, file), 'utf8')) })
    } catch {
      stop(`${stage}/${file} cannot be read. Run study/recheck.py first: it looks at the files`)
    }
if (!jobs.length) stop(`There are no results in ${folder}`)
if (jobs.some((j) => j.kind === 'confirmatory') && !ended) stop(early)
const crashed = new Set(jobs.filter((j) => j.result.crashed).map((j) => j.job.home)), // such a home leaves all conditions, as in run.mjs
  kept = jobs.filter((j) => !j.result.crashed && !crashed.has(j.job.home)),
  every = kept.flatMap(({ stage, result }) =>
    Array.isArray(result) ? result.map((r) => ({ ...r, stage })) : { ...result, stage }
  ),
  whole = every.filter((r) => r.condition && 'share' in r), // E2
  papers = every.filter((r) => 'fine' in r).map((r) => ({ ...r, share: r.fine })), // E5
  both = every.filter((r) => r.here && r.there) // E4

// ---------- the pairs ----------
const named = (name, { brain, kind }) => {
  if (kind === KINDS[1]) return name === 'H8' && brain === 'flatbot' ? 'H8h' : ''
  return brain === 'flatbot' || name === 'H9' ? name : ''
}
/** [{ stage, who, what, pairs: [[run, the one it is compared with], ...] }] */
const groups = []
const ask = asker(whole),
  who = [
    ...new Map(whole.map((r) => [`${r.brain}|${kindOf(r.home)}`, { brain: r.brain, kind: kindOf(r.home) }])).values()
  ]
for (const group of who) {
  const against = Object.keys(CONDITIONS).flatMap((id) => (yardstick(id) ? [[id, yardstick(id), '']] : []))
  for (const [a, b, name] of [...NAMED, ...against]) {
    const pairs = ask(group, a, b)
    if (!pairs.length) continue
    // In the main run a stage can hold two kinds of homes, and a condition is always in one stage.
    groups.push({
      stage: pairs[0][0].stage,
      ...group,
      what: `${label(a)} − ${label(b)}`,
      name: named(name, group),
      pairs
    })
  }
}
for (const row of new Set(papers.map((r) => r.row)))
  for (const brain of new Set(papers.map((r) => r.brain)))
    for (const kind of KINDS)
      for (const level of new Set(papers.map((r) => r.level))) {
        const own = papers.filter((r) => r.row === row && r.brain === brain && kindOf(r.home) === kind),
          pairs = own
            .filter((r) => level && r.level === level)
            .map((r) => [r, own.find((o) => !o.level && o.home === r.home && o.seed === r.seed)])
            .filter(([, o]) => o)
        if (pairs.length)
          groups.push({ stage: pairs[0][0].stage, brain, kind, what: `${row}, ${level} cm − 0 cm`, name: '', pairs })
      }
for (const condition of new Set(both.map((r) => r.condition))) {
  const pairs = both
    .filter((r) => r.condition === condition)
    .map(({ home, here, there, stage }) => [there, here].map((r) => ({ home, brain: 'flatbot', seed: 1, stage, ...r })))
  groups.push({
    stage: pairs[0][0].stage,
    brain: 'flatbot',
    kind: KINDS[0],
    what: `in MuJoCo − here, ${label(condition)}`,
    name: 'H7',
    pairs
  })
}

// ---------- what they say ----------
const far = (pair) => Math.abs(more(pair)) >= border,
  /** Homes count, not runs: a pair weighs one over the number of homes, shared with the other seeds of its home. */
  weigh = (pairs) => {
    const homes = new Map()
    for (const [r] of pairs) homes.set(r.home, (homes.get(r.home) ?? 0) + 1)
    return (pair) => more(pair) / homes.get(pair[0].home) / homes.size
  },
  told = (pairs) => {
    const v = numbers(homely(pairs))
    return v.length ? { mean: mean(v), median: median(v), spread: v.length > 1 ? spread(v) : null } : {}
  },
  count = (list) => [...list.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]),
  inWords = (list) => list.map(([k, n]) => `${n} ${k}`).join(', '),
  whom = ({ brain, kind }) => `${called(brain)}, ${kind}`

const out = [
  '# The runs that lost much',
  '',
  '**Looked at after the result, not part of the plan.** It decides nothing and changes no verdict.',
  '',
  `From the files of ${kept.length} jobs in ${path.relative('.', folder) || '.'} (${[...new Set(jobs.map((j) => j.kind))].join(', ')}, code ${[...new Set(jobs.map((j) => j.code))].join(' and ')}). All of it is simulated.${crashed.size ? ` Left out, because runs there crashed twice: ${[...crashed].join(', ')}.` : ''}`,
  '',
  `Far apart are two runs of one home, brain and seed with at least ${fixed(border, border % 1 ? 1 : 0)} points between them, either way.${
    border === BORDER
      ? ' That was settled before looking: a tenth of the floor.'
      : ` Settled beforehand were ${BORDER}.`
  } Leaving them out always pulls a mean towards 0, also when nothing is wrong with them, so "without" is no better answer than the mean: it says how much hangs on them.`,
  '',
  'What happened is read off the run that left more floor. The first that is true counts, in this order: ' +
    `${WHY.slice(0, -1)
      .map(([says]) => says)
      .join(
        ', '
      )}. Less than ${100 * CAGED} % clean is "next to nothing", an error of ${100 * LOST} cm or more "lost its way", ${HITS} hits more than the other are "many", and over a tenth of the floor never visited is "whole areas". The files have no rooms, so nobody can tell from them whether it could not get into a room or gave up on it.`
]
const stagesTold = [...new Set(groups.map((g) => g.stage))].sort()
for (const stage of stagesTold) {
  const own = groups.filter((g) => g.stage === stage)
  out.push(
    '',
    `## Stage ${+stage.slice(0, 2)}, ${stage.slice(3).replaceAll('-', ' ')}: looked at after the result, not part of the plan`,
    '',
    table(
      [
        'Who',
        'What is compared',
        'Pairs',
        'Far apart',
        'Mean',
        'Of that, far apart',
        'Without',
        'Median',
        'Without',
        'Spread',
        'Without'
      ],
      own.map((g) => {
        const large = g.pairs.filter(far),
          rest = g.pairs.filter((p) => !far(p)),
          weight = weigh(g.pairs),
          all = told(g.pairs),
          less = told(rest),
          part = large.reduce((s, p) => s + weight(p), 0)
        return [
          whom(g),
          g.what + (g.name && ` (${g.name})`),
          g.pairs.length,
          large.length,
          fixed(all.mean),
          large.length ? `${fixed(part)}${all.mean > 0.05 ? `, ${fixed((100 * part) / all.mean, 0)} %` : ''}` : '',
          large.length ? fixed(less.mean) : '',
          fixed(all.median),
          large.length ? fixed(less.median) : '',
          fixed(all.spread),
          large.length ? fixed(less.spread) : ''
        ]
      }),
      2
    ),
    '',
    'Points of floor that the first leaves dirty and the second does not. Means, medians and the spread (standard deviation) are over homes.'
  )
  const found = own.flatMap((g) => g.pairs.filter(far).map((pair) => ({ g, pair, why: reasons(pair) })))
  if (!found.length) {
    out.push('', 'No two runs are far apart.')
    continue
  }
  // One robot can stand in several pairs.
  const robots = new Map(found.map(({ pair: [a, b], why }) => [a.share <= b.share ? a : b, why[0]]))
  out.push(
    '',
    `${found.length} pairs are far apart. In them ${robots.size === 1 ? 'one robot' : `${robots.size} robots`} did worse than another: ${inWords(count(robots.values()))}.`,
    '',
    table(
      [
        'What happened',
        'Also',
        'Who',
        'What is compared',
        'Home',
        'Seed',
        'Points',
        'Edges',
        'Lanes',
        'Never',
        'Clean, %',
        'Thinks',
        'Minutes',
        'the other',
        'Error, cm',
        'Hits',
        'Looked again'
      ],
      found
        .sort((x, y) => rank(x.why[0]) - rank(y.why[0]) || Math.abs(more(y.pair)) - Math.abs(more(x.pair)))
        .map(({ g, pair, why }) => {
          const [a, b] = pair,
            [r, other] = a.share <= b.share ? [a, b] : [b, a],
            of = (cause) => (r.missed ? fixed(extra(r, other, cause)) : '')
          return [
            why[0],
            why.slice(1).join(', '),
            whom(g),
            g.what,
            r.home,
            r.seed,
            fixed(more(pair)),
            of('edge'),
            of('lanes'),
            of('never'),
            fixed(100 * r.share, 0),
            r.believed === undefined ? '' : fixed(100 * r.believed, 0),
            fixed(r.minutes, 0),
            fixed(other.minutes, 0),
            r.ate === undefined ? '' : fixed(100 * r.ate),
            r.bumps ?? '',
            r.again ?? ''
          ]
        }),
      5
    )
  )
}
function rank(says) {
  return WHY.findIndex(([s]) => s === says)
}
const silent = stages.filter((s) => !stagesTold.includes(s) && kept.some((j) => j.stage === s))
if (silent.length)
  out.push(
    '',
    `Nothing is paired here in ${silent.join(', ')}: no robot drives there that could give up, or there is none to compare it with.`
  )
if (papers.some((r) => !papers.some((o) => o.row === r.row && !o.level)))
  out.push('', 'The rows of the papers that have no run without noise are not in it.')
console.log(out.join('\n'))
