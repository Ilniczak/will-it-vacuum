#!/usr/bin/env node
// Runs that were added to the study after its plan was sealed. added.json says what they are, why, and what we will write for either answer.
// They are made from the sealed code: it is copied, the changes named there are made in the copy and no others, and the copy gets a seal of
// its own. So the sealed code stays as it is, and nobody can take an added run for the main run.
//
//   node study/added.mjs push-limit --workers 4             the run, into study/out/added/push-limit/
//   node study/added.mjs push-limit --homes gen:1-10 --stages 1
//                                                           on homes for development; everything after the name goes to run.mjs. Without
//                                                           --stages its second stage drives the same homes again, and they count twice
//   node study/added.mjs --beside <main run> <added run>    what came out, one beside the other, as Markdown
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { files, readProtocol, state } from './protocol.js'
import { KINDS, asker, besides, gaveUp, homely, numbers, withInterval } from './runs.js'
import { describe } from './stats.js'
import { fixed, table } from './tables.js'

const HERE = import.meta.dirname,
  ROOT = path.dirname(HERE)
export const KIND = 'added before the results were opened'

// The copy says what it is. These are words of the report, not of the simulation.
const WORDS = [
  { file: 'study/run.mjs', from: "kind: main ? 'confirmatory' :", to: `kind: main ? '${KIND}' :` },
  {
    file: 'study/report.js',
    from: "'**Confirmatory.** Made on homes nobody had looked at before, by the frozen protocol.'",
    to: "'**Added.** Not part of the sealed plan. What it asks, and what we write for either answer, was fixed in `study/added.json` before any result of the main run was opened. It decides none of the hypotheses below.'"
  }
]

export const readAdded = async () => JSON.parse(await readFile(path.join(HERE, 'added.json'), 'utf8'))

/** One place in a text is changed. It has to be there, and only once. */
export function change(text, { file, from, to }) {
  if (text.split(from).length !== 2) throw new Error(`"${from}" is not there exactly once in ${file}`)
  return text.replace(from, () => to)
}

/** Copies the sealed code to `to` with the changes of one added run, and with its stages as the plan. */
export async function prepare({ asks, changes, stages }, to) {
  const now = await state()
  if (!now.frozen) throw new Error(`This is not the sealed code: ${now.changed.join(', ') || 'there is no seal'}`)
  await rm(to, { recursive: true, force: true })
  for (const f of [...(await files()), 'package.json']) {
    await mkdir(path.dirname(path.join(to, f)), { recursive: true })
    await copyFile(path.join(ROOT, f), path.join(to, f))
  }
  for (const c of [...changes, ...WORDS]) {
    const file = path.join(to, c.file)
    await writeFile(file, change(await readFile(file, 'utf8'), c))
  }
  const { plans, frozen, ...protocol } = await readProtocol(),
    known = plans.full.find((s) => s.stage === 0) // without the known answers run.mjs goes no further
  await writeFile(
    path.join(to, 'study/protocol.json'),
    JSON.stringify(
      {
        ...protocol,
        about: `An added run, see added.json. ${asks}`,
        plans: { full: [known, ...stages] },
        frozen: null
      },
      null,
      2
    )
  )
  return now.code
}

/**
 * What the files of a folder hold: { rows, gone }, the runs of stages 1 and 2 and the homes that crashed twice. By the plan a home that
 * crashes leaves all stages, whichever it crashed in.
 */
export async function runsIn(folder) {
  const rows = [],
    gone = new Set(),
    stages = (await readdir(folder)).filter((d) => /^\d\d-/.test(d)).sort()
  for (const stage of stages)
    for (const f of (await readdir(path.join(folder, stage))).filter((f) => f.endsWith('.json')).sort()) {
      const { job, result } = JSON.parse(await readFile(path.join(folder, stage, f), 'utf8'))
      if (result.crashed) gone.add(job.home)
      else if (['01-order', '02-order-in-houses'].includes(stage)) rows.push(...result)
    }
  return { rows: rows.filter((r) => !gone.has(r.home)), gone }
}

const PAIRS = [
  ['as it comes', 'shuffled', 'own order'],
  ['behind a filter', 'shuffled, filter', 'own order, filter'],
  ['map is told how big the errors are', 'shuffled, known', 'own order, known']
]

/**
 * Shuffled minus own order in two sets of runs, pair by pair.
 * @returns [{ kind, name, a, b, pairs, homes, both }]: the runs and the homes of either set, and the first less the second in the homes
 *          that both have
 */
export function matched(main, added) {
  const sets = [asker(main), asker(added)]
  return KINDS.flatMap((kind) =>
    PAIRS.map(([name, a, b]) => {
      const pairs = sets.map((ask) => ask({ brain: 'flatbot', kind }, a, b)),
        homes = pairs.map((p) => homely(p)),
        both = homes[0].flatMap(({ home, value }) => {
          const other = homes[1].find((h) => h.home === home)
          return other ? [{ home, value: value - other.value }] : []
        })
      return { kind, name, a, b, pairs, homes, both }
    })
  ).filter(({ homes }) => homes[0].length + homes[1].length)
}

/** The same in words, for a table. */
export function beside(main, added) {
  const say = (list) => (list.length ? withInterval(describe(numbers(list))) : '–'),
    middle = (list) => (list.length ? fixed(describe(numbers(list)).median) : '–'),
    left = (p) => (p.length ? [1, 0].map((k) => p.filter((runs) => gaveUp(runs[k])).length).join(' and ') : '–')
  return matched(main, added).map(({ kind, name, pairs, homes: [one, two], both }) => ({
    kind,
    name,
    homes: [one.length, two.length],
    cells: [say(one), middle(one), left(pairs[0]), say(two), middle(two), left(pairs[1]), say(both), middle(both)],
    note: two.length ? besides(pairs[1]) : null
  }))
}

/** Runs that both sets have, and how many of them are the same to the last digit. */
export function same(main, added) {
  const key = (r) => [r.home, r.brain, r.seed, r.condition].join('|'),
    text = ({ map, ...r }) => JSON.stringify(r),
    of = new Map(main.map((r) => [key(r), text(r)])),
    shared = added.filter((r) => of.has(key(r)))
  return { shared: shared.length, same: shared.filter((r) => of.get(key(r)) === text(r)).length }
}

async function tell(main, added) {
  // As in tail.mjs and recheck.py: the log says whether a run has ended, and nobody looks at one before that.
  for (const folder of [main, added]) {
    const log = await readFile(path.join(folder, 'log.txt'), 'utf8').catch(() => '')
    if (!log.includes('exploratory') && !/Everything is in .*$/.test(log.trimEnd().split('\n').at(-1))) {
      console.error(`The run in ${folder} has not ended. Nobody looks at it before that`)
      process.exit(1)
    }
  }
  const { rows: one, gone } = await runsIn(main),
    two = (await runsIn(added)).rows.filter((r) => !gone.has(r.home)), // who left the main run leaves this one, too
    rows = beside(one, two),
    s = same(one, two),
    bumps = asker(two)
  console.log(
    [
      'Shuffled minus own order, points of floor: mean with 95 % interval over homes. "Gave up" counts robots that did not get back to the dock or never went to more than a tenth of the floor, in own order and shuffled.',
      table(
        [
          'Homes',
          'Pair',
          'Main run',
          'Median',
          'Gave up',
          'Added run',
          'Median',
          'Gave up',
          'Main minus added',
          'Median'
        ],
        rows.map((r) => [r.kind, r.name, ...r.cells]),
        2
      ),
      ...rows.filter((r) => r.note).map((r) => `- ${r.kind}, ${r.name}, added run: ${r.note}`),
      `${s.shared} runs are in both sets, and ${s.same} of them are the same to the last digit.`,
      table(
        ['Added run', 'Condition', 'Bumps in a run'],
        KINDS.flatMap((kind) =>
          PAIRS.flatMap(([, a, b]) => [b, a]).flatMap((id) => {
            const list = bumps({ brain: 'flatbot', kind }, id).map(([r]) => r.bumps)
            return list.length ? [[kind, id, fixed(list.reduce((x, y) => x + y, 0) / list.length)]] : []
          })
        ),
        2
      )
    ].join('\n\n')
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, ...rest] = process.argv.slice(2),
    { runs } = await readAdded()
  if (name === '--beside') await tell(...rest)
  else if (!runs[name]) {
    console.error(`Say which: ${Object.keys(runs).join(' or ')}, or --beside <main run> <added run>`)
    process.exit(1)
  } else {
    const out = path.join(HERE, 'out/added', rest.includes('--homes') ? `${name}-development` : name),
      code = path.join(out, 'code'),
      node = (...args) =>
        spawnSync(process.execPath, [path.join(code, 'study/run.mjs'), ...args], {
          stdio: 'inherit',
          env: { FLATBOT_HOMES: path.join(HERE, 'homes/raw'), ...process.env }
        }).status ?? 1
    console.log(`From the sealed code ${await prepare(runs[name], code)}`)
    process.exitCode = node('--freeze') || node('--full', '--out', out, ...rest)
  }
}
