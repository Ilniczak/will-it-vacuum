#!/usr/bin/env node
// The whole study with one command. What it calculates, and in which order, is written down in protocol.json; README.md says what to expect.
//
//   node study/run.mjs --smoke    two minutes: does everything work?
//   node study/run.mjs --quick    about two hours of one core: which way do things go?
//   node study/run.mjs --full     twenty to thirty hours of one core: how big are they?
//
// Only the full version is the main run. The other two take the homes set aside for development and are exploratory.
//
//   --stages 1,2       only these; what the others have found already still goes into the report
//   --workers 2        threads, as many as there are cores by default
//   --out folder       where the results go, study/out/<size> by default. What is there already is not calculated again
//                      The full version on other homes than those of the main run goes to study/out/full-exploratory
//   --exploratory      the full version, too, on the homes for development
//   --homes gen:3-5    on these homes, exploratory as well
//   --report           calculates nothing, only writes the report again, also with results of other code
//   --freeze           seals the protocol and the code. Before that the homes of the main run stay shut
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import '../src/grid.js' // brings the sines that are the same on every computer
import { pool } from './pool.js'
import { freeze, guard, readProtocol, state } from './protocol.js'
import { report } from './report.js'
import { stamped } from './svg.js'
import { fixed, json } from './tables.js'
import { each, usable } from './worlds.js'

const { values: options } = parseArgs({
  options: {
    smoke: { type: 'boolean' },
    quick: { type: 'boolean' },
    full: { type: 'boolean' },
    freeze: { type: 'boolean' },
    exploratory: { type: 'boolean' },
    report: { type: 'boolean' },
    stages: { type: 'string' },
    workers: { type: 'string', default: String(availableParallelism()) },
    homes: { type: 'string' },
    out: { type: 'string' }
  }
})
const stop = (words) => {
  console.error(words)
  process.exit(1)
}

if (options.freeze) {
  await freeze().catch((e) => stop(e.message))
  console.log('Frozen. From now on the main run accepts only this protocol and this code.')
  process.exit()
}
const size = ['smoke', 'quick', 'full'].find((s) => options[s]) ?? stop('Say which: --smoke, --quick or --full'),
  threads = Math.max(1, Math.floor(+options.workers) || 1),
  protocol = await readProtocol(),
  stages = protocol.plans[size],
  wanted = options.report ? [] : (options.stages?.split(',').map(Number) ?? stages.map((s) => s.stage)),
  unknown = wanted.find((n) => !stages.some((s) => s.stage === n))
if (unknown !== undefined) stop(`--${size} has the stages ${stages.map((s) => s.stage).join(', ')}`)

const now = await state(),
  main = size === 'full' && !options.exploratory && !options.homes,
  { generator, procthor } = protocol.homes,
  flats = each(options.homes ?? (main ? `${generator.main},${generator.reserve}` : generator.development)),
  houses = main ? procthor.main : procthor.development
try {
  guard([...flats, houses], protocol.homes, now)
} catch (e) {
  stop(`${e.message}\nTo try things out on the homes for development: --exploratory`)
}

const out = path.resolve(
    options.out ?? path.join(import.meta.dirname, 'out', size === 'full' && !main ? 'full-exploratory' : size)
  ),
  stamp = {
    kind: main ? 'confirmatory' : 'exploratory',
    size,
    homes: options.homes ?? null,
    code: now.code,
    node: process.version
  },
  began = performance.now(),
  minutes = () => ((performance.now() - began) / 60_000).toFixed(1).padStart(6),
  log = async (words) => {
    console.log(`${minutes()} min  ${words}`)
    await appendFile(path.join(out, 'log.txt'), `${minutes()} min  ${words}\n`)
  },
  slug = (s) => String(s).replace(/[^\w.-]+/g, '-'),
  twoDigits = (n) => String(n).padStart(2, '0')
await mkdir(path.join(out, 'figures'), { recursive: true })
await log(`${size}, ${stamp.kind}, ${threads} threads, Node ${process.version}`)

/**
 * Every job has a file of its own, in the folder of its stage, written when it is done. A run that was interrupted goes on there.
 * @returns [{ job, result }], or null if some are missing and this stage is not wanted
 */
async function results({ stage, name, step }, jobs) {
  const folder = path.join(out, `${twoDigits(stage)}-${slug(name)}`),
    all = [],
    todo = []
  await mkdir(folder, { recursive: true })
  for (const [i, job] of jobs.entries()) {
    const file = path.join(folder, `${String(i + 1).padStart(3, '0')}-${slug(job.name ?? job.home ?? job.what)}.json`),
      old = await readFile(file, 'utf8')
        .then(JSON.parse)
        .catch(() => null),
      good = old && JSON.stringify(old.job) === JSON.stringify(job) && (options.report || old.code === now.code)
    if (good) all[i] = old
    else todo.push({ i, job, file })
  }
  // Halves of a stage are shown only when somebody tries things out.
  if (!wanted.includes(stage)) return todo.length && (main || !options.report) ? null : all.filter(Boolean)
  if (todo.length < jobs.length) await log(`stage ${stage}: ${jobs.length - todo.length} of ${jobs.length} are there`)
  let done = jobs.length - todo.length
  await pool(
    step,
    todo.map((t) => t.job),
    threads,
    async (k, result) => {
      const { i, job, file } = todo[k],
        text = json({ kind: stamp.kind, code: now.code, job, result })
      // Through text and back, so that a run in one go and one with a break in between end with the same digits.
      all[i] = JSON.parse(text)
      await writeFile(file, text)
      await log(
        `stage ${stage}: ${path.basename(file, '.json')}${result.crashed ? ' has crashed twice' : ''}, ${++done} of ${jobs.length}`
      )
    }
  )
  return all
}

const found = [], // what every stage has found, in order
  told = {} // what every step says about it

/** Lets a step look at everything there is for it, and writes the report anew. */
async function tell(step) {
  const own = found.filter((f) => f.step === step),
    module = await import(`./${step}.js`),
    crashed = found.flatMap((f) => (f.all ?? []).filter((r) => r.result.crashed)),
    gone = new Set(crashed.map((r) => r.job.home).filter(Boolean)), // a home that crashes leaves all conditions
    all = own.flatMap((f) => f.all ?? []).filter((r) => !r.result.crashed && !gone.has(r.job.home)),
    missing = own.map((f) => f.missing).filter(Boolean)
  if (options.report) {
    stamp.code = [...new Set(found.flatMap((f) => (f.all ?? []).map((r) => r.code)))].join(' and ')
    if (stamp.code !== now.code) stamp.told = now.code
  }
  told[step] = { step, title: module.title, missing: missing[0] }
  if (all.length) {
    const { figures, ...rest } = module.summary(
      all.map((r) => r.result),
      own[0].plan,
      protocol.margins
    )
    Object.assign(told[step], { missing: null, ...rest, figures: Object.keys(figures) })
    for (const [name, svg] of Object.entries(figures))
      await writeFile(
        path.join(out, 'figures', `${name}.svg`),
        stamped(svg, `${stamp.kind}, ${size}, code ${stamp.code}`)
      )
  }
  const waiting = stages.filter((s) => !found.some((f) => f.stage === s.stage && (f.all || f.missing)))
  await report(out, told, { protocol, stamp, waiting, crashed })
}

for (const { homes, ...stage } of stages) {
  const plan = { ...stage, set: houses, final: main },
    { step } = plan,
    module = await import(`./${step}.js`),
    entry = { ...stage, plan }
  found.push(entry)
  try {
    if (homes)
      plan.homes = [
        ...flats.slice(0, options.homes ? undefined : (homes.generator ?? 0)),
        ...(homes.procthor && !options.homes ? await usable(houses, homes.procthor) : [])
      ].join()
    entry.missing = await module.missing?.(plan)
  } catch (e) {
    entry.missing = e.message
  }
  if (entry.missing) {
    await log(`stage ${stage.stage}, ${stage.name}, is left out. ${entry.missing}`)
    continue
  }
  if (main && step !== 'e0' && wanted.includes(stage.stage) && !told.e0?.data?.fine)
    stop('By the protocol nothing else runs before E0 has found the known answers, or every difference is explained')
  const { look } = plan,
    count = each(plan.homes ?? '').length
  if (look && count > look.after) {
    // How many homes it takes is decided from the spread alone. Nobody gets to see an effect at this point.
    const few = await results(plan, module.jobs({ ...plan, homes: flats.slice(0, look.after).join() }))
    if (!few) continue
    const need = module.enough(
      few.filter((r) => !r.result.crashed).map((r) => r.result),
      count,
      look
    )
    plan.homes = flats.slice(0, need.homes).join()
    await log(
      `stage ${stage.stage}: after ${look.after} homes the difference asked for spreads by ${fixed(need.spread)} points from home to home. ${need.homes} homes it is`
    )
  }
  if (wanted.includes(stage.stage)) await log(`stage ${stage.stage}: ${stage.name}`)
  entry.all = await results(plan, module.jobs(plan))
  // The main run tells nothing before it is through, but whether the simulator got the known answers right. So there is nothing to look at
  // while it could still be stopped.
  if (step === 'e0' || (!main && wanted.includes(stage.stage))) await tell(step)
}
// A home that has crashed late is gone from what was told before as well.
const crash = found.some((f) => f.all?.some((r) => r.result.crashed))
for (const step of new Set(stages.map((s) => s.step))) if (!told[step] || crash) await tell(step)
await log(`Everything is in ${out}`)
