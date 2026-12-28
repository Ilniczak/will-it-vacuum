// Races the brains without a picture and prints Markdown tables.
//
//   node tools/bench.mjs                              every brain in every drawn flat, three times
//   node tools/bench.mjs --brain my-brain.js          your own file next to ours
//   node tools/bench.mjs --flats studio --luck 7      the race in the arena: the same numbers as on the page
//   node tools/bench.mjs --sense vacuum --locate scan the same with robots that have to find out where they are
//   node tools/bench.mjs --flats random:1-20 --luck 1 --brains ba,flatbot,known --robot 45x9 --minutes 30 --json runs.json
//
// --against greedy compares the others with greedy and not with flatbot, --each prints the tables for every flat as well, and --json keeps
// every single run. docs/brains.md says what the columns mean.
//
// Clean floor is counted in squares of 1 cm by where the brush really was, never by what the robot believes. The home is the unit: runs in
// the same flat are averaged first, brains are compared flat by flat, and the intervals come from drawing whole flats again and again.
// Runs go to as many threads as there are cores, less one for whatever else you are doing, or to as many as --threads says.
import { readFile, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { basename, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Judge } from '../src/judge.js'
import { RACERS, contestant, racer } from '../src/brains/index.js'
import { inDock } from '../src/brains/pilot.js'
import { FLATS, robotIn } from '../src/flats.js'
import { SENSES } from '../src/noise.js'
import { check } from '../src/plan/plan.js'
import { STEP } from '../src/vacuum.js'
import { worldFrom } from '../src/world.js'
import { bootstrap, interval, mean, median } from '../study/stats.js'

const TIMES = [5, 10, 20, 30, 60], // minutes
  PLACES = ['perfect', 'wheels', 'scan'],
  NEVER = 1e9 // minutes. Not Infinity, because the middle of two of those is not a number
async function flat(name) {
  const [, seed] = /^random:(\d+)$/.exec(name) || []
  if (!seed) return check(JSON.parse(await readFile(new URL(`../plans/${name}.json`, import.meta.url))))
  const { generate } = await import('../src/plan/generate.js')
  return check(generate(+seed))
}

// A brain may keep things in variables of its file. No run should inherit them from the one before, so each reads the file anew.
let reads = 0
const fresh = (file) => import(`${pathToFileURL(file)}?${++reads}`)

/** One robot, one flat, from start to finish. */
async function run({ where, brain, file, size, seed, minutes, sense, locate }, alive) {
  const world = worldFrom(await flat(where), robotIn({ search: `?robot=${size}` })),
    senses = { sense, locate },
    robot = file ? contestant(world, await fresh(file), seed, senses) : racer(world, brain, seed, senses),
    judge = new Judge(robot),
    at = {}
  let to90 = null,
    said = Date.now()
  while (robot.time < minutes * 60 - STEP / 2 && robot.phase !== 'done' && robot.phase !== 'failed') {
    robot.step()
    judge.look()
    if (to90 === null && judge.share >= 0.9) to90 = robot.time / 60
    for (const t of TIMES) if (robot.time <= t * 60 + STEP / 2) at[t] = judge.share
    if (robot.tick % 200 === 0 && Date.now() - said > 500) alive((said = Date.now()))
  }
  // A robot that has stopped cleans no more.
  for (const t of TIMES)
    if (t > minutes) delete at[t]
    else if (robot.time < t * 60) at[t] = judge.share
  return {
    at,
    to90,
    cleaned: judge.share,
    believed: judge.believed,
    ofAll: judge.ofAll,
    minutes: robot.phase === 'done' ? robot.time / 60 : null,
    metres: robot.travelled,
    overlap: judge.overlap,
    turns: judge.turns,
    bumps: robot.bumps,
    docked: robot.phase === 'done' && inDock(robot),
    error: robot.error ? String(robot.error.message) : null
  }
}

/**
 * Runs all jobs and resolves to their results, in the same order. A run that hangs or breaks gives { error }.
 * @param quiet  milliseconds without a sign of life before a run counts as an endless loop; long, for computers with a lot to do
 */
export function races(
  jobs,
  { threads = Math.max(1, availableParallelism() - 1), onDone = () => {}, quiet = 20_000 } = {}
) {
  const results = new Array(jobs.length)
  let next = 0,
    done = 0
  const lane = () =>
    new Promise((resolve) => {
      let worker = null,
        timer,
        at
      const finish = (result) => {
        clearTimeout(timer)
        results[at] = result
        onDone(++done)
        advance()
      }
      const watch = () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          drop()
          finish({ error: 'stopped: it loops without a yield' })
        }, quiet)
      }
      const drop = () => {
        worker.removeAllListeners()
        worker.terminate()
        worker = null
      }
      const advance = () => {
        if (next >= jobs.length) {
          if (worker) drop()
          return resolve()
        }
        at = next++
        worker ??= new Worker(new URL(import.meta.url), { workerData: 'bench' })
          .on('message', (m) => (m.alive ? watch() : finish(m)))
          .on('error', (e) => {
            worker = null
            finish({ error: e.message })
          })
        worker.postMessage(jobs[at])
        watch()
      }
      advance()
    })
  return Promise.all(Array.from({ length: Math.min(threads, jobs.length) }, lane)).then(() => results)
}

/** "random:1-3,studio" becomes random:1, random:2, random:3 and studio. */
const each = (list) =>
  list.split(',').flatMap((name) => {
    const [, what, from, to] = /^(random:|)(\d+)-(\d+)$/.exec(name) || []
    return to ? Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => `${what}${+from + k}`) : [name]
  })

/**
 * The runs of one brain in one flat as one: averages, but the middle one of the times to 90 %, because some may never get there.
 * null if a run broke before it began.
 */
function together(runs) {
  if (runs.some((r) => !r.at)) return null
  const of = (f) => mean(runs.map(f))
  return {
    at: Object.fromEntries(Object.keys(runs[0].at).map((t) => [t, of((r) => r.at[t])])),
    to90: median(runs.map((r) => r.to90 ?? NEVER)),
    got90: of((r) => +(r.to90 !== null)),
    minutes: median(runs.map((r) => r.minutes ?? NEVER)),
    docked: of((r) => +r.docked),
    ...Object.fromEntries(
      ['cleaned', 'believed', 'ofAll', 'metres', 'overlap', 'turns', 'bumps'].map((key) => [key, of((r) => r[key])])
    )
  }
}

const percent = (v) => (v * 100).toFixed(1),
  signed = (v) => (v > 0 ? '+' : '') + v,
  minutes = (v) => (v > NEVER / 4 ? 'never' : v.toFixed(1))
// An interval over fewer flats than this would only pretend to say something.
const FEW = 5

function markdown(head, rows) {
  const width = head.map((h, k) => Math.max(h.length, ...rows.map((r) => r[k].length))),
    line = (cells) => `| ${cells.map((c, k) => (k ? c.padStart(width[k]) : c.padEnd(width[k]))).join(' | ')} |`
  return [
    line(head),
    `| ${width.map((w, k) => (k ? `${'-'.repeat(w - 1)}:` : '-'.repeat(w))).join(' | ')} |`,
    ...rows.map(line)
  ].join('\n')
}

/**
 * The tables for some flats.
 * @param homes    for every flat a Map from the names of the brains to what together() says, or null
 * @param against  the brain the others are compared with
 */
export function report(homes, names, against) {
  const of = (name) => homes.map((h) => h.get(name)).filter(Boolean),
    ran = names.filter((name) => of(name).length),
    times = ran.length ? Object.keys(of(ran[0])[0].at) : [],
    // Flats in which both have run. A difference within a flat says more than one between flats.
    pairs = (a, b) => homes.map((h) => [h.get(a), h.get(b)]).filter(([x, y]) => x && y),
    known = ran.includes('known'),
    out = []
  if (times.length)
    out.push(
      'Floor really clean after so many minutes, in % of what a robot of this size can reach:',
      markdown(
        ['Brain', ...times.map((t) => `${t} min`)],
        ran.map((name) => [name, ...times.map((t) => percent(mean(of(name).map((h) => h.at[t]))))])
      )
    )
  if (times.length && ran.length > 1 && ran.includes(against) && homes.length >= FEW)
    out.push(
      `Points ahead of ${against} in the same flats with the same luck, with 95 % intervals over flats:`,
      markdown(
        ['Brain', ...times.map((t) => `${t} min`)],
        ran
          .filter((name) => name !== against)
          .map((name) => [
            name,
            ...times.map((t) => {
              const b = bootstrap(pairs(name, against).map(([x, y]) => x.at[t] - y.at[t]))
              return `${signed(percent(b.value))} (${interval(b)
                .map((v) => signed(percent(v)))
                .join(' to ')})`
            })
          ])
      )
    )
  out.push(
    'At the end, on average, but the middle flat for the times:',
    markdown(
      [
        'Brain',
        'Clean, %',
        'It thinks, %',
        'Of all floor, %',
        '90 % after',
        'Got to 90 %',
        ...(known ? ['x known'] : []),
        'Minutes',
        'Metres',
        'Overlap, %',
        'Turns',
        'Bumps',
        'Docked'
      ],
      ran.map((name) => {
        const runs = of(name),
          some = (key) => mean(runs.map((h) => h[key]))
        return [
          name,
          percent(some('cleaned')),
          percent(some('believed')),
          percent(some('ofAll')),
          minutes(median(runs.map((h) => h.to90))),
          `${(some('got90') * 100).toFixed(0)} %`,
          ...(known ? [times90(pairs(name, 'known'))] : []),
          minutes(median(runs.map((h) => h.minutes))),
          some('metres').toFixed(0),
          (some('overlap') * 100).toFixed(0),
          some('turns').toFixed(0),
          some('bumps').toFixed(0),
          `${(some('docked') * 100).toFixed(0)} %`
        ]
      })
    )
  )
  return out.join('\n\n')
}
// How many times as long as `known` it took to get to 90 %, in the middle flat.
const times90 = (pairs) => {
  const ratio = median(pairs.map(([a, b]) => (a.to90 > NEVER / 4 ? NEVER : a.to90 / b.to90)))
  return ratio > NEVER / 4 ? 'never' : ratio.toFixed(2)
}

async function main() {
  const { values } = parseArgs({
      options: {
        flats: { type: 'string', default: FLATS.join() },
        brains: { type: 'string' },
        brain: { type: 'string' },
        luck: { type: 'string', default: '1-3' },
        robot: { type: 'string', default: '' },
        minutes: { type: 'string', default: '60' },
        sense: { type: 'string', default: 'ideal' },
        locate: { type: 'string', default: 'perfect' },
        against: { type: 'string', default: 'flatbot' },
        each: { type: 'boolean', default: false }, // a table for every flat as well
        json: { type: 'string' }, // a file for every single run
        threads: { type: 'string' }
      }
    }),
    { sense, locate, against } = values,
    flats = each(values.flats),
    seeds = each(values.luck).map(Number),
    entries = (values.brains?.split(',') ?? RACERS).map((brain) => ({ brain }))
  if (values.brain) entries.push({ brain: basename(values.brain), file: resolve(values.brain) })
  for (const { brain, file } of entries)
    if (!file && !RACERS.includes(brain)) throw new Error(`Unknown brain: ${brain}. There are ${RACERS.join(', ')}`)
  if (!seeds.length || !seeds.every(Number.isInteger)) throw new Error('--luck takes numbers, such as 7 or 1-3')
  if (!(sense in SENSES)) throw new Error(`--sense takes ${Object.keys(SENSES).join(', ')}`)
  if (!PLACES.includes(locate)) throw new Error(`--locate takes ${PLACES.join(', ')}`)
  if (!(+values.minutes > 0)) throw new Error('--minutes takes a number, such as 30')
  for (const name of flats) worldFrom(await flat(name)) // a wrong name should say so before anything runs

  const jobs = flats.flatMap((where) =>
      entries.flatMap((e) =>
        seeds.map((seed) => ({ ...e, where, seed, sense, locate, size: values.robot, minutes: +values.minutes }))
      )
    ),
    show = (done) => process.stderr.write(done < jobs.length ? `\r${done} of ${jobs.length}` : '\r\x1b[K'),
    results = await races(jobs, {
      ...(process.stderr.isTTY ? { onDone: show } : {}),
      ...(values.threads ? { threads: +values.threads } : {})
    }),
    names = entries.map((e) => e.brain),
    homes = flats.map(
      (where) =>
        new Map(
          names.map((name) => [
            name,
            together(results.filter((_, k) => jobs[k].where === where && jobs[k].brain === name))
          ])
        )
    )
  if (values.json)
    await writeFile(
      values.json,
      JSON.stringify(
        jobs.map(({ file, ...job }, k) => ({ ...job, ...results[k] })),
        null,
        1
      ) + '\n'
    )
  console.log(
    `${flats.length} flat${flats.length > 1 ? 's' : ''} (${values.flats}), luck ${values.luck}, robot ${values.robot || 'as usual'}, senses ${sense}, position ${locate}. Simulated.\n`
  )
  if (values.each && flats.length > 1)
    flats.forEach((where, k) => console.log(`## ${where}\n\n${report([homes[k]], names, against)}\n`))
  if (values.each && flats.length > 1) console.log('## All of them\n')
  console.log(report(homes, names, against))
  const broken = new Map(jobs.flatMap(({ brain }, k) => (results[k].error ? [[brain, results[k].error]] : [])))
  for (const [brain, error] of broken) console.log(`\n${brain} broke down: ${error}`)
}

if (!isMainThread && workerData === 'bench')
  parentPort.on('message', async (job) => {
    try {
      parentPort.postMessage(await run(job, () => parentPort.postMessage({ alive: true })))
    } catch (e) {
      parentPort.postMessage({ error: e.message })
    }
  })
else if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
