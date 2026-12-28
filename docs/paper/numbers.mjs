// Every number of the paper, and every sentence that depends on one. The functions are those of the study, so the paper and results.md
// cannot disagree. paper.tex asks for what is made here in three ways:
//
//   \val{main.long}        a number with what belongs to it
//   \when{H8=holds}{...}   a text that stands there only if that came out; all of them were written before the main run was over
//   \rows{plan}            the rows of a table
//
// Where study/protocol.json has a sentence for a hypothesis that fails, it is taken from there, word for word.
//
//   node docs/paper/numbers.mjs <folder with the results of the study> [--added <folder>] [--recheck <file>] [--exploratory]
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { SENSES } from '../../src/noise.js'
import { KIND, matched, readAdded, same } from '../../study/added.mjs'
import { yardstick } from '../../study/conditions.js'
import { enough } from '../../study/e2.js'
import { state } from '../../study/protocol.js'
import {
  KINDS,
  MAIN,
  OTHER,
  above,
  asker,
  called,
  gaveUp,
  homely,
  label,
  more,
  nameOf,
  numbers,
  read,
  stayed
} from '../../study/runs.js'
import { correlation, describe, mean, median } from '../../study/stats.js'
import { each } from '../../study/worlds.js'

const HERE = import.meta.dirname,
  STUDY = path.join(HERE, '../../study')
export const BUILD = path.join(HERE, 'build')

/**
 * The seal the paper names, written down here so that no other can take its place: the commit, and the first digits of the two checksums
 * in study/protocol.json, of the plan itself and of all code. The rule for bugs allows a second one. It is added at the end, with
 *   was  the checksums that the files it changed had before, { 'study/e2-order.js': '...' }, and '' for a file that is new
 *   why  half a sentence for the paper: what the mistake was and what was done again
 *   added  as `code` in ADDED: what study/added.mjs calls the added runs under this seal, for whoever makes them again
 */
export const SEALS = [
  { commit: '4980326a5298', day: '27 December 2026', plan: '93ee524c8ea46461', code: '73ed3846d103d821' },
  {
    commit: '3e5ed3817007',
    day: '28 December 2026',
    plan: '93ee524c8ea46461',
    code: '2b66836180d84157',
    was: {
      'study/e2-errors.js': '86c4ac78c6cb37387ed2763ee3d2bc7a5f3f984847dc4a37846ec9be6e3759aa',
      'study/e2-noise.js': '307545f3442c6a220489b23ef539b3aa36f718ca66a7454b054a873f0026e8dd',
      'study/e2-order.js': 'b4402cc1bfbfe9a984977a3ef81f893729c7b1da2329e33a7cb34a54c4986265',
      'study/report.js': '1ee4460b64974fe699d01bce97cc8e86efcb34292aabd48b44fa8578751a029d',
      'study/runs.js': '30f55f4d8e6aa6d53c452ce7071468b613346a685a5cc559c37d1a7b15e558a6'
    },
    added: { 'push-limit': '2c0dfe66f91a4738', patient: 'c3103a75c9cac6f9', 'houses-known': 'e95de167286d11b3' },
    why: 'the notes under four figures and one heading named more homes than are shown there, medians that the plan asks for were missing beside some means, and the report did not name the planners for which H9 holds if it fails'
  }
]
// A second seal that changed nothing but these leaves the runs as they are; after any other everything runs again.
const REPORT = /^study\/(report|figures|svg|tables|runs|stats|theory|e2-\w+)\.js$/

/**
 * The runs added to the plan, held fast in the same way: the commit that brought study/added.json as it is, the first digits of the checksum
 * of what it says, so that nobody changes later what is promised there, and the checksum of the code that makes each of them, which is the
 * sealed one with the changes named there. After a second seal that changed the robot they all run again, and these change.
 *   unlike  if runs that an added run shares with the main run came out otherwise: why, half a sentence for the paper. added.json wants it
 *           explained before anything else is said, so without it there is no paper
 *   broken  if one of them could not be finished: which, and why, a sentence for the paper without its full stop
 */
export const ADDED = {
  commit: 'b37113eca90d',
  plan: '8d0bc4ca4b9a55cc',
  code: { 'push-limit': 'db1579917e2aefba', patient: 'e2eb36de8b781b20', 'houses-known': '4d74cfc746e30b50' },
  unlike: '',
  broken: ''
}

/** The conditions of the main question, in the order in which they are told. */
const CHAIN = [
    'scan',
    'by place',
    'own order',
    'own order, later',
    'blocks 20',
    'blocks 5',
    'blocks 5 soft',
    'blocks 1',
    'shuffled',
    'own order, known',
    'shuffled, known',
    'own order, filter',
    'shuffled, filter'
  ],
  // The report's words for its stricter looks at H8, in fewer words.
  STRICT = {
    'Without runs that gave up': 'Without runs that gave up',
    'Only homes where the two errors came out within 10 % of each other': 'Errors of equal size',
    'Only homes where the error in its own order had nothing left to do with the place':
      'Error no longer tied to a place',
    'Counted on all bare floor of the home, also behind ways that count as too narrow': 'Of all bare floor',
    'Against own order begun in the middle: neither starts without an error': 'Own order from the middle on',
    'Floor clean after 20 minutes': 'After 20 minutes',
    'Floor clean after 30 minutes': 'After 30 minutes'
  },
  // If the time runs out, these stages fall away, the last one first. It is a rule of the plan.
  SPARE = [9, 10, 11],
  // White noise, by how often it is drawn.
  RATES = { look: 'white', half: 'white 0.5 s', second: 'white 1 s', metre: 'white metre' }

/** What a \when can ask for, and all answers there are. The test sees to it that the paper has a text for every one. */
export const FACTS = {
  kind: ['confirmatory', 'exploratory'],
  maps: ['there', 'missing'], // is there a picture of the first home? Not if that one crashed
  H8: ['holds', 'reversed', 'equal', 'open'], // shuffled minus own order, for a robot that believes every position
  firm: ['yes', 'no', 'none'], // may the claim stand without a restriction beside it? none: there is no claim
  point: ['above', 'across', 'under', 'none'], // how big that is, against 1 point, if it is there at all
  middle: ['most', 'thin', 'few', 'none'], // do most homes go the way of the mean, or do a few make it?
  size: ['same', 'unequal'], // did the two errors come out equally big?
  steady: ['all', 'close', 'parts'], // no robot gave up; or without them the mean is the same within a point; or it is not
  look: ['there', 'missing'], // the spread that the one look prints
  houses: ['holds', 'alone', 'reversed', 'equal', 'open', 'missing'], // the same in houses that others made (H8h)
  'houses small': ['yes', 'no'], // is that there, and under a point?
  'houses middle': ['most', 'thin', 'few', 'none'], // as `middle` and `steady`, for these houses; none: it does not hold there
  'houses steady': ['all', 'close', 'parts', 'missing'],
  reach: ['both', 'ours', 'theirs', 'neither'], // in which homes does the claim stand?
  two: ['there', 'missing'], // and was the filter tried in the houses, too?
  map: ['more', 'less', 'equal', 'open'], // shuffled minus own order with a map that knows how big the errors are
  'map small': ['yes', 'no'],
  cut: ['smaller', 'larger', 'turned', 'same', 'open', 'other'], // what that map does to the difference; other: there was none to begin with
  bumps: ['more', 'same'], // does the robot with that map run into things more than twice as often?
  filter: ['more', 'less', 'alone', 'equal', 'open'], // shuffled minus own order behind the filter (H10)
  'filter small': ['yes', 'no'],
  place: ['more', 'less', 'equal', 'open'], // own order minus by place
  loop: ['more', 'less', 'equal', 'open'], // by place minus the live robot
  seams: ['more', 'less', 'equal', 'open'], // hard seams minus soft ones
  jumps: ['most', 'maybe', 'less'], // are the seams more than half of what blocks cost beyond own order? maybe: on average, but not for certain
  strict: ['all', 'some', 'none'], // does H8 stand in every stricter look? none: there is nothing that could stand
  filters: ['all', 'some'], // do all homes pass the two looks that only pick homes?
  little: ['there', 'missing'], // are there at least six homes with recorded errors under 3 cm?
  where: ['edge', 'lanes', 'never', 'mixed', 'nowhere'], // what makes more than half of the difference, if there is one
  // Do errors that are new at every look cost less than half if the map is true? maybe: on average, but not for certain. missing: not tried
  harm: ['map', 'maybe', 'open', 'missing'],
  driven: ['there', 'missing'], // was a finished way driven again with errors put in (stage 11)?
  fallen: ['none', 'some'], // does a test of the plan not hold?
  quoted: ['no', 'yes'], // does one of the three about the order fail, so that the plan's sentence for that is printed?
  // Finding its place by laser costs less than a point (H4). far: only the end below 0 reaches too far, so the robot told its place did worse.
  H4: ['holds', 'far', 'other'],
  told: ['gave', 'fine'], // and is that because of a home where a robot told its place gave up?
  turns: ['none', 'some'], // does the answer of one turn if a single home is left out, by study/recheck.py?
  mujoco: ['holds', 'fails', 'missing'], // does the second simulator say nearly the same (H7)?
  others: ['there', 'missing'],
  // The runs that were added before anybody had opened a result, see study/added.json.
  added: ['there', 'none'], // is there any of them?
  due: ['none', 'some'], // and is another one still missing?
  awaited: ['no', 'yes'], // is one of the two missing that ask what our robot's limits do to the main result?
  broken: ['no', 'yes'], // could one of them not be finished?
  beside: ['no', 'yes'], // does one of these two stand beside H8, because it is more than a point away?
  back: ['no', 'yes'], // is the difference there in one of them although H8 fails?
  riddle: ['no', 'yes'], // is it gone without the limit on pushes, and there again in the patient robot?
  lifted: ['there', 'missing'], // push-limit, the robot without its limit of 8 pushes
  limit: ['both', 'with', 'without', 'neither', 'missing'], // does the claim stand with that limit (the main run) and without it?
  'limit small': ['yes', 'no'], // does it stand without the limit, but under a point?
  'limit parts': ['yes', 'no', 'missing'], // do the two means part by more than a point?
  'limit less': ['more', 'less', 'equal', 'open', 'missing'], // the main run less this one, home by home
  'limit rest': ['same', 'others', 'missing'], // and the pairs that are only described: does one of them come out otherwise?
  parting: ['yes', 'no'], // is there a pair in the table of the added runs whose means part by more than a point?
  turning: ['yes', 'no'], // or one whose intervals do not lie on the same side?
  'houses limit': ['both', 'with', 'without', 'neither', 'missing'], // the first three questions again, in houses that others made
  'houses limit small': ['yes', 'no'],
  'houses limit parts': ['yes', 'no', 'missing'],
  patient: ['there', 'missing'], // the robot that has no such limit and looks around 40 times
  patience: ['both', 'with', 'without', 'neither', 'missing'], // the same questions about that one
  'patience small': ['yes', 'no'],
  'patience parts': ['yes', 'no', 'missing'],
  'patience less': ['more', 'less', 'equal', 'open', 'missing'],
  'tired own': ['yes', 'no'], // does it leave more floor than the robot of the main run?
  'tired shuffled': ['yes', 'no'],
  knowing: ['there', 'missing'], // houses-known, the map that knows in houses that others made
  'houses map': ['more', 'less', 'equal', 'open', 'missing'], // shuffled minus own order there
  shared: ['same', 'unlike', 'missing'], // did the runs that the main run has, too, come out the same?
  late: ['none', 'some'], // did a home crash in an added run?
  // Does a verdict change with the luck of the draws, by study/recheck.py? Then it is too close to call.
  again: ['same', 'other', 'missing'], // other: it does with the draws of study/recheck.py itself
  close: ['none', 'some'],
  'H8 close': ['no', 'yes'],
  'H8h close': ['no', 'yes'],
  'H10 close': ['no', 'yes'],
  rates: ['there', 'missing'], // was the noise drawn less often, too?
  answers: ['there', 'missing'],
  stages: ['all', 'some'],
  crashed: ['none', 'some'],
  pieces: ['none', 'some'], // did a part of a stage without homes crash?
  sealed: ['once', 'again'],
  report: ['same', 'again'] // was the report written by the code that made the numbers?
}

// ---------- reading ----------
async function json(file) {
  const text = await readFile(file, 'utf8').catch(() => {
    throw new Error(`${file} is missing. Is this the folder of a run of the study that is through?`)
  })
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${file} is cut off or damaged. Let the study write it again`)
  }
}
export const readProtocol = () => json(path.join(STUDY, 'protocol.json'))

/** All that the paper needs from a folder of the study: { results, rows, looked, files, waiting, crashed, pieces }. */
export async function load(folder, protocol) {
  const results = await json(path.join(folder, 'results.json')),
    plan = protocol.plans[results.stamp?.size]
  if (!plan || !results.steps?.e2?.order)
    throw new Error(`${folder}/results.json has no answer to the main question. Is the run through?`)
  return gather(folder, results, plan)
}
/**
 * The same for the added runs in a folder, by their names in added.json: { 'push-limit': { results, ... }, ... }. Those that have not begun
 * yet, or have no answer so far, are left out, and the paper says so.
 * @param tried  take the ones made on homes for development, which stand beside them
 */
export async function loadAdded(folder, { runs }, tried = false) {
  const inside = await readdir(folder).catch(() => []),
    nameOf = (name) => (tried ? `${name}-development` : name),
    found = {}
  for (const name of Object.keys(runs).filter((name) => inside.includes(nameOf(name)))) {
    const own = path.join(folder, nameOf(name))
    // The first report is written after the known answers, and there is none before that.
    if (!(await readdir(own)).includes('results.json')) continue
    const results = await json(path.join(own, 'results.json'))
    if (results.steps?.e2?.conditions) found[name] = await gather(own, results, runs[name].stages)
  }
  if (!Object.keys(found).length)
    throw new Error(
      `${folder} has none of the added runs with an answer. It should hold ${Object.keys(runs).map(nameOf).join(' or ')}`
    )
  return found
}
async function gather(folder, results, plan) {
  const files = [],
    waiting = []
  for (const { homes: { generator = 0, procthor = 0 } = {}, ...asked } of plan) {
    const { stage, name, step } = asked,
      { jobs } = await import(`../../study/${step}.js`),
      homes = Array.from({ length: generator + procthor }, (_, k) => `home:${k}`).join(),
      dir = path.join(folder, `${String(stage).padStart(2, '0')}-${name.replace(/[^\w.-]+/g, '-')}`),
      own = []
    for (const f of (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.json')).sort())
      own.push({ stage, step, file: path.join(dir, f), ...(await json(path.join(dir, f))) })
    files.push(...own)
    if (own.length < jobs({ ...asked, homes }).length) waiting.push({ stage, name })
  }
  const alien = files.find((f) => f.code !== results.stamp.code)
  if (alien) throw new Error(`${alien.file} was made by code ${alien.code}, results.json by ${results.stamp.code}`)
  // As in study/run.mjs: half a stage is told only when somebody tries things out, and a home that has crashed twice is gone from all
  // conditions. A piece of a stage without homes is missing only there.
  const trying = results.stamp.kind === 'exploratory',
    whole = files.filter((f) => trying || !waiting.some((s) => s.stage === f.stage)),
    lost = whole.filter((f) => f.result.crashed).map((f) => f.job),
    crashed = [...new Set(lost.flatMap((job) => job.home ?? []))],
    runs = whole.filter((f) => f.step === 'e2' && !f.result.crashed)
  return {
    results,
    crashed,
    pieces: [...new Set(lost.filter((job) => !job.home).map((job) => job.what))],
    waiting,
    files,
    rows: runs.filter((f) => !crashed.includes(f.job.home)).flatMap((f) => f.result),
    // What the one look saw: it came right after stage 1, before a home could leave it for a crash in a later stage.
    looked: runs.filter((f) => f.stage === 1).flatMap((f) => f.result)
  }
}

/** The checksum that a sealed plan gives all code behind the numbers. */
export const sealOf = ({ frozen }) =>
  createHash('sha256')
    .update(
      JSON.stringify(
        Object.entries(frozen)
          .filter(([f, sum]) => sum && f !== 'study/protocol.json')
          .sort(([a], [b]) => (a < b ? -1 : 1))
      )
    )
    .digest('hex')
    .slice(0, 16)

/**
 * Why these are not the results of the main run; empty if they are. It finds mistakes: another code, a run that is not through, files from
 * elsewhere. Whoever wants to deceive can write whatever he likes into a file.
 * @param changed  files that are not what the plan has sealed any more
 */
export function doubts({ results: { stamp, verdicts, steps }, waiting, crashed, files }, protocol, changed = []) {
  const [first, second] = SEALS,
    last = second ?? first,
    { generator, procthor } = protocol.homes,
    ours = each(`${generator.main},${generator.reserve}`),
    early = waiting.filter(({ stage }) => !SPARE.slice(-waiting.length).includes(stage)),
    empty = protocol.plans.full.filter((s) => !SPARE.includes(s.stage) && (!steps[s.step] || steps[s.step].missing)),
    of = (test) => files.filter(test).map((f) => path.basename(f.file, '.json')),
    some = (list) => `${list.slice(0, 3).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`,
    draft = of((f) => f.kind !== 'confirmatory' || f.job.final === false), // only stages with houses say whether they are final
    strange = of(({ job: { home } }) => home && !ours.includes(home) && !home.startsWith(`${procthor.main}:`)),
    main = files.filter((f) => f.stage === 1).map((f) => f.job.home),
    counted = verdicts.find((v) => v.id === 'H8').n ?? 0,
    kept = main.filter((h) => !crashed.includes(h)).length
  return [
    stamp.kind !== 'confirmatory' && `they are ${stamp.kind}`,
    stamp.size !== 'full' && `they come from the ${stamp.size} version`,
    stamp.homes && `only ${stamp.homes} was asked for`,
    changed.length && `files have changed since the plan was sealed: ${some(changed)}`,
    (sealOf(protocol) !== last.code || !protocol.frozen['study/protocol.json'].startsWith(last.plan)) &&
      `study/protocol.json has another seal than the paper, which names ${last.plan} and ${last.code}. After a bug add the second one to SEALS`,
    second &&
      sealOf({ frozen: { ...protocol.frozen, ...second.was } }) !== first.code &&
      `the second seal in SEALS changed more files than it says`,
    (stamp.told ?? stamp.code) !== last.code && `code ${stamp.told ?? stamp.code} wrote them and not ${last.code}`,
    stamp.told &&
      !(second && stamp.code === first.code && Object.keys(second.was).every((f) => REPORT.test(f))) &&
      `code ${stamp.code} drove the robots, and more than the report has changed since`,
    draft.length && `these files do not come from a main run: ${some(draft)}`,
    strange.length && `these homes are not those of the main run: ${some(strange)}`,
    (main.length < 60 || main.some((h, i) => h !== ours[i])) &&
      `stage 1 has ${main.length} homes, and not the first 60 or more of the plan without a gap`,
    counted !== kept && `H8 counts ${counted} homes, and there are files of ${kept}`,
    early.length && `stages that may not be left out are not complete: ${early.map((s) => s.stage).join(', ')}`,
    empty.length && `results.json has nothing about these stages: ${empty.map((s) => s.stage).join(', ')}`
  ].filter(Boolean)
}

/**
 * The same for an added run: why it is not the one of study/added.json, made by the sealed code with the changes named there.
 * @param name  what added.json calls it
 * @param main  the main run, as load() gives it
 */
export function doubtsAdded(name, { results: { stamp }, waiting, files, rows }, { stages, changes }, main) {
  const homes = (list, stage) =>
      list
        .filter((f) => f.stage === stage)
        .map((f) => f.job.home)
        .sort()
        .join(),
    // Every home has to have every robot under every condition.
    other = files.filter(({ stage, kind, job, result }) => {
      const plan = stages.find((s) => s.stage === stage),
        asked = ({ brains, seeds, conditions, minutes }) => JSON.stringify([brains, seeds, conditions, minutes]),
        name = (...parts) => parts.join('|'),
        all = plan.brains.flatMap((brain) =>
          Array.from({ length: plan.seeds }, (_, k) => plan.conditions.map((id) => name(job.home, brain, k + 1, id)))
        ),
        runs = result.crashed ? [] : result.map((r) => name(r.home, r.brain, r.seed, r.condition))
      return (
        kind !== KIND ||
        asked(job) !== asked(plan) ||
        (!result.crashed && runs.sort().join() !== all.flat().sort().join())
      )
    }),
    { shared, same: alike } = same(main.rows, rows),
    codes = [ADDED.code[name], SEALS.at(-1).added?.[name]].filter(Boolean)
  return [
    stamp.kind !== KIND && `it is ${stamp.kind}, and not "${KIND}"`,
    stamp.homes && `only ${stamp.homes} was asked for`,
    (!codes.includes(stamp.code) || stamp.told) &&
      `code ${stamp.told ?? stamp.code} made it. The sealed code with the changes of study/added.json, and no others, is ${codes.join(' or ')}`,
    waiting.length && `stages are not complete: ${waiting.map((s) => s.stage).join(', ')}`,
    other.length && `runs are missing or not as study/added.json has them in ${path.basename(other[0].file)}`,
    ...stages.map(
      ({ stage }) =>
        homes(files, stage) !== homes(main.files, stage) && `its homes in stage ${stage} are not those of the main run`
    ),
    // If nothing was changed in the robot, what the main run has as well must come out the same.
    !changes.length &&
      alike < shared &&
      !ADDED.unlike &&
      `${shared - alike} of ${shared} runs came out otherwise than in the main run. That is explained before anything else is said: write why into ADDED at the top of numbers.mjs`
  ].filter(Boolean)
}

/**
 * What study/recheck.py printed about these results: the hypotheses whose verdict changes with the luck of the draws, be it once in its forty
 * tries. The one by the plan stays, and the paper says beside it that it is too close to call. Throws if the two calculations do not agree.
 * @returns { close, other }: those hypotheses, and among them the ones for which its own verdict is another one than that of the plan
 */
export function tooClose(text, { stamp, verdicts }) {
  const refuse = (why) => {
      throw new Error(`What study/recheck.py says ${why}`)
    },
    close = new Set(),
    other = new Set()
  if (!text.split('\n')[0].endsWith(`: ${stamp.size}, ${stamp.kind}, code ${stamp.code}`))
    refuse('is about another run')
  if (/made by code .*, sealed is /.test(text))
    refuse('comes from a program beside another seal than that of the run. Take it from a checkout of the first seal')
  // It counts a stage without files as something wrong. Whether that one may be missing is for doubts() to say.
  const [, wrong = 0, list = ''] = /WRONG WITH THE FILES, (\d+) times.*\n((?: {4}.*\n)*)/.exec(text) ?? [],
    gone = SPARE.filter((stage) => list.includes(`    stage ${stage} has no files\n`))
  if (+wrong !== gone.length || /A VERDICT DIFFERS/.test(text) || !/With their draws no figures differ/.test(text))
    refuse('is that the two calculations do not agree. Nothing is written before that is explained')
  let id = ''
  for (const line of text.split('\n')) {
    const [, name, who, says, value] = /^(H\d+h?)? +(theirs|ours|luck) +(.*?)(?: {2,}(-?[\d.]+).*)?$/.exec(line) ?? []
    if (name) id = name
    if (who === 'theirs') {
      const v = verdicts.find((v) => v.id === id)
      if (v.verdict !== says || v.value.toFixed(3) !== value) refuse(`about ${id} is not what results.json says`)
    }
    const [, some, all] = (who === 'luck' && /^(\d+) of (\d+) times this verdict/.exec(says)) || []
    if (some !== all) close.add(id)
    const [, differs] = /^ {2}(H\d+h?): theirs .*, ours .*, with their draws /.exec(line) ?? []
    if (differs) other.add(differs)
  }
  if (!id) refuse('has no verdicts in it')
  const named = (test) => verdicts.map((v) => v.id).filter(test)
  return { close: named((id) => close.has(id) || other.has(id)), other: named((id) => other.has(id)) }
}

/** And the verdicts that would be others without one single home, which it looks for afterwards. They stay as they are, and the paper says so. */
export const oneHome = (text) =>
  [...text.matchAll(/^ {2}(H\d+h?)(?:, \w+)? hangs on (\S+), .* AND THE ANSWER TURNS$/gm)].map(([, id, home]) => ({
    id,
    home: home.startsWith('gen:') ? `seed ${home.slice(4)}` : `ProcTHOR house ${home.split(':')[1]}`
  }))

// ---------- words ----------
const SPECIAL = { '*': '$^{*}$' }
export const tex = (s) =>
  String(s)
    .replace(/[&%$#_{}*]/g, (c) => SPECIAL[c] ?? `\\${c}`)
    .replace(/(\d) \\%/g, '$1\\,\\%')
    .replace(/"([^"]*)"/g, "``$1''")
    .replace(/(^|\s)'([^']*)'/g, "$1`$2'")
export const fixed = (v, digits = 1) => {
  const s = Math.abs(v).toFixed(digits)
  return v < 0 && +s ? `$-$${s}` : s
}
// On which side of 0 an interval ends decides about a hypothesis. So an end is never rounded to 0.0 unless it is 0.
export const digitsFor = (v, digits = 1) => {
  while (v && digits < 4 && !+v.toFixed(digits)) digits++
  return digits
}
// Up to three homes say nothing: their interval has no ends, and in the JSON files these are null.
const between = (ends, digits) =>
    ends.every((v) => Number.isFinite(v)) ? ends.map((v) => fixed(v, digitsFor(v, digits))).join(' to ') : 'no ends',
  percent = (v, digits = 0) => `${fixed(100 * v, digits)}\\,\\%`,
  outOf = (some, all) => `${some || 'none'} of ${all}`,
  span = (list, digits = 0) => between([Math.min(...list), Math.max(...list)], digits),
  // The mean leads, the median stands beside it, and where they part by more than a point the same sentence says so: a rule of the plan.
  apart = (d) =>
    Math.abs(d.mean - d.median) > 1 ? `; the two part by ${fixed(Math.abs(d.mean - d.median))} points` : '',
  inside = (d) => `${between(d.interval)}; median ${fixed(d.median)}${apart(d)}`,
  middled = (d) => `${fixed(d.mean)} (median ${fixed(d.median)}${apart(d)})`,
  short = (d) => `${fixed(d.mean)} (${inside(d)})`,
  long = (d) => `${fixed(d.mean)} points (95\\,\\% interval ${inside(d)})`,
  // What an interval says about a difference that is not a hypothesis. Within a point of nothing counts as equal, by the plan.
  way = (d) => (d.equal ? 'equal' : d.sign > 0 ? 'more' : d.sign < 0 ? 'less' : 'open'),
  // The same where a small difference is one, too: then the text says beside it that it is under a point.
  sure = (d) => (d.sign ? (d.sign > 0 ? 'more' : 'less') : d.equal ? 'equal' : 'open'),
  yes = (it) => (it ? 'yes' : 'no'),
  small = (d) => yes(d?.sign && d.equal),
  /** A sentence of the plan, with the margins it names put in as numbers. */
  planned = (text, { margins }) =>
    tex(
      text.replace(/`(\w+)`/g, (_, m) =>
        m === 'left'
          ? 'half'
          : m === 'slack'
            ? `${1000 * margins.slack} mm`
            : `${margins[m]} ${margins[m] === 1 ? 'point' : 'points'}`
      )
    )

// ---------- cells of a table ----------
const raised = (marks) => (marks ? `$^{${marks}}$` : ''),
  /** A mean with its median in brackets, where there is no column for that. */
  cell = (d) => `${fixed(d.mean)}${raised(apart(d) && 'c')} (${fixed(d.median)})`,
  /** Mean, interval and median, with a mark where the first and the last part by more than a point, and others if there are any. */
  marked = (d, ...more) =>
    d
      ? [
          fixed(d.mean) + raised([apart(d) && 'c', ...more].filter(Boolean).join()),
          between(d.interval),
          fixed(d.median)
        ]
      : ['--', '--', '--']

// ---------- the paper ----------
/**
 * @param development  results.json of the ten homes the plan was made with: what had been seen before
 * @param later        study/added.json; what its runs have found comes with the results, as `added`, and what tooClose() says as `second`
 * @returns { facts, vals, tables, figures }
 */
export function numbersOf(
  { results, rows, looked = rows, waiting, crashed, pieces = [], added = {}, second = null },
  development,
  protocol,
  later
) {
  const { stamp, verdicts, steps } = results,
    verdict = Object.fromEntries(verdicts.map((v) => [v.id, v])),
    { margins } = protocol,
    ask = asker(rows),
    of = (group, id) => ask(group, id).map(([r]) => r),
    loss = (group, id) => homely(ask(group, id, yardstick(id))),
    lost = (group, id) => describe(numbers(loss(group, id))),
    from = (homes) => (homes.length ? { ...read(numbers(homes), margins.same), homes } : null),
    pair = (group, a, b) => from(homely(ask(group, a, b))),
    main = pair(MAIN, 'shuffled', 'own order')
  if (!main || main.n < 6)
    throw new Error('With fewer than six homes there is no verdict on H8, and without one no paper')
  // Do the files of the homes belong to this results.json? Then the study's own functions say the same again.
  const again = above(numbers(homely(ask(MAIN, 'shuffled', 'own order', 'scan')))),
    agree = (name, mine, theirs) => {
      if (mine.some((v, k) => !(Math.abs(v - theirs[k]) < 1e-5 * (1 + Math.abs(v)))))
        throw new Error(`results.json gives another answer to ${name} than the files of the homes beside it`)
    },
    middle = ({ mean, median }) => [mean, median]
  agree('H8', [again.value, ...again.interval], [verdict.H8.value, ...verdict.H8.interval])
  for (const c of steps.e2.conditions) agree(`"${c.condition}" (${nameOf(c)})`, middle(lost(c, c.condition)), middle(c))
  for (const [name, run] of Object.entries(added)) {
    const ask = asker(run.rows)
    for (const c of run.results.steps.e2.conditions)
      agree(
        `"${c.condition}" (${name}, ${nameOf(c)})`,
        middle(describe(numbers(homely(ask(c, c.condition, yardstick(c.condition)))))),
        middle(c)
      )
  }
  for (const d of steps.e2.order.steps) agree(`"${d.a}" less "${d.b}"`, middle(pair(MAIN, d.a, d.b)), middle(d))
  for (const g of ['flatbot', 'snake', 'ba'].flatMap((brain) => [MAIN, OTHER].map(({ kind }) => ({ brain, kind }))))
    for (const [end, a, b] of [
      ['', 'shuffled', 'own order'],
      [', filter', 'shuffled, filter', 'own order, filter']
    ]) {
      const d = pair(g, a, b),
        name = nameOf(g) + end
      if (d) agree(name, middle(d), middle(steps.e2.others.find((o) => o.label === name) ?? {}))
    }

  const known = pair(MAIN, 'shuffled, known', 'own order, known'),
    filter = pair(MAIN, 'shuffled, filter', 'own order, filter'),
    houses = pair(OTHER, 'shuffled', 'own order'),
    housesFilter = pair(OTHER, 'shuffled, filter', 'own order, filter'),
    // The same without the pairs in which a robot gave up.
    without = (ask, group, ...ids) => from(homely(ask(group, ...ids).filter(stayed))),
    [calmer, calmerHouses] = [MAIN, OTHER].map((group) => without(ask, group, 'shuffled', 'own order')),
    calmerKnown = without(ask, MAIN, 'shuffled, known', 'own order, known'),
    [calmerFilter, calmerFilterHouses] = [MAIN, OTHER].map((group) =>
      without(ask, group, 'shuffled, filter', 'own order, filter')
    ),
    place = pair(MAIN, 'own order', 'by place'),
    loop = pair(MAIN, 'by place', 'scan'),
    seams = pair(MAIN, 'blocks 5', 'blocks 5 soft'),
    blocks = pair(MAIN, 'blocks 5', 'own order'),
    seamsThere = pair(OTHER, 'blocks 5', 'blocks 5 soft'),
    // The same errors in the steering alone, with a map drawn from true positions: new at every look, and slow.
    steered = ['white steering', 'slow steering', 'slow'].map((id) =>
      of(MAIN, id).length ? lost(MAIN, id) : { n: 0 }
    ),
    // A finished way driven again with 3 cm of either put in, % of the floor it leaves out then.
    driven = ['white', 'slow 60'].map((model) =>
      steps.e1?.cost?.find((c) => c.brain === MAIN.brain && c.model === model && c.sd === 0.03 && c.map === 'true')
    ),
    // Of what new errors cost at every look, the half less what they cost in the steering alone. Above 0, more than half comes by way of the map.
    halfway = from(
      homely(
        ask(MAIN, 'white', 'white steering', 'perfect'),
        ([white, steering, told]) => 50 * (told.share - white.share) - 100 * (told.share - steering.share)
      )
    ),
    failed = verdicts.filter((v) => v.verdict === 'does not hold').map((v) => v.id),
    // The home on which H4 hangs, and the robot in it that was told its place and gave up all the same.
    stuck = of(MAIN, 'perfect').find(
      (r) => gaveUp(r) && second?.turns?.some(({ id, home }) => id === 'H4' && home === `seed ${r.home.slice(4)}`)
    ),
    fallen = steps.e2.order.strict.filter((s) => !(main.sign * s.interval[main.sign > 0 ? 0 : 1] > 0)),
    // How much of the difference goes away once the map knows how wrong the robot is.
    aware = (ask, group) =>
      from(
        homely(
          ask(group, 'shuffled', 'own order', 'shuffled, known', 'own order, known'),
          ([a, b, c, e]) => more([a, b]) - more([c, e])
        )
      ),
    cut = aware(ask, MAIN),
    // A hypothesis holds as the plan judges it, after the correction. How it fails is what its interval says, and there the sign comes
    // before the size: a small difference is one all the same, whichever way it points.
    judged = (id, d) =>
      verdict[id].verdict === 'holds'
        ? 'holds'
        : verdict[id].verdict === 'too few homes to tell'
          ? 'open'
          : ({ more: 'alone', less: 'reversed' }[sure(d)] ?? sure(d)),
    H8 = judged('H8', main),
    H8h = houses && verdict.H8h.n ? judged('H8h', houses) : 'missing',
    theirs = H8h === 'holds',
    along = (d) => d.homes.filter((h) => d.sign * h.value > 0).length,
    /** Do most homes go the way of the mean? With fewer than two in three it speaks for less than most of them. */
    carried = (d) =>
      !d.sign
        ? 'none'
        : along(d) < (2 / 3) * d.n
          ? 'few'
          : Math.abs(d.median) < Math.abs(d.mean) / 2 && Math.abs(d.mean - d.median) > 1
            ? 'thin'
            : 'most',
    /** And what do the robots that gave up do to it? */
    steadied = (group, d, calmer) =>
      ask(group, 'shuffled', 'own order').every(stayed)
        ? 'all'
        : calmer && Math.abs(calmer.mean - d.mean) <= margins.same
          ? 'close'
          : 'parts',
    sizes = steps.e2.order.homes,
    unequal = sizes.filter((h) => Math.abs(h.shuffled / h.own - 1) > margins.size).length,
    slight = sizes.filter((h) => h.recorded < 0.03),
    // The floor that counts, in square metres, home by home.
    areas = (group) => homely(ask(group, 'perfect'), ([r]) => r.reachable),
    [leftHouses, outHouses] = [true, false].map((stays) =>
      numbers(areas(OTHER).filter(({ home }) => stays === !!calmerHouses?.homes.some((h) => h.home === home)))
    ),
    average = (id, key) => mean(of(MAIN, id).map((r) => r[key])),
    cm = (id, key = 'ate') => fixed(100 * average(id, key)),
    bumps = (id) => fixed(average(id, 'bumps')),
    WHY = ['edge', 'lanes', 'never'],
    dirty = (r, why) => (100 * r.missed[why]) / r.reachable,
    share = (id, why) => mean(numbers(homely(ask(MAIN, id), ([r]) => dirty(r, why)))),
    parts = (group, test = () => true) =>
      Object.fromEntries(
        WHY.map((why) => {
          const pairs = ask(group, 'shuffled', 'own order').filter(test)
          return [
            why,
            pairs.length ? describe(numbers(homely(pairs, ([a, b]) => dirty(a, why) - dirty(b, why)))) : null
          ]
        })
      ),
    gap = parts(MAIN),
    gapThere = parts(OTHER),
    gapCalm = parts(MAIN, stayed),
    // How much of the difference a cause makes. One that points the other way makes none of it, however large it is.
    makes = (why) => main.sign * gap[why].mean,
    most = WHY.reduce((a, b) => (makes(b) > makes(a) ? b : a)),
    strip = Object.fromEntries(steps.e2.strips.map((s) => [s.condition, s])),
    triples = ask(MAIN, 'shuffled', 'own order', 'scan'),
    others = ['snake', 'ba'].flatMap((brain) =>
      [MAIN, OTHER].map(({ kind }) => ({ brain, kind })).filter((g) => ask(g, 'shuffled', 'own order').length)
    ),
    simpler = others.filter((g) => g.kind === MAIN.kind),
    e0 = steps.e0?.houses ? steps.e0 : null,
    // What the one look printed after the first homes of the list, calculated again.
    { look, homes: wanted } = protocol.plans[stamp.size].find((s) => s.look) ?? {},
    early = look ? each(protocol.homes.generator.main).slice(0, look.after) : [],
    seen =
      main.n > early.length && early.includes(main.homes[0].home)
        ? enough([looked.filter((r) => early.includes(r.home))], wanted.generator, look)
        : null,
    // The picture is of the first home, and without that one there is none.
    drawn = ['own order', 'shuffled', 'perfect', 'scan'].map((id) => of(MAIN, id).find((r) => r.map)),
    pictured = drawn.every(Boolean)

  // ---------- the added runs ----------
  // A home that has left the main run leaves these as well.
  const [lifted, patient, knowing] = ['push-limit', 'patient', 'houses-known'].map(
      (name) => added[name] && { ...added[name], rows: added[name].rows.filter((r) => !crashed.includes(r.home)) }
    ),
    // The plan does not have the map that knows in the houses. The added run that has it changes nothing in the robot, so a robot that was
    // changed is held against that one there.
    unchanged = [...rows, ...(knowing?.rows.filter((r) => r.condition.endsWith('known')) ?? [])],
    /** A changed robot beside the unchanged one: all pairs, the one of H8, and where the two do not say the same. */
    changed = (run) => {
      if (!run) return null
      const pairs = matched(unchanged, run.rows)
          .map(({ kind, a, pairs, homes: [one, two], both }) => ({
            kind,
            a,
            runs: [1, 0].map((k) => pairs[1].map((runs) => runs[k])), // in own order, and shuffled
            // Only homes that both have: one that crashed in the added run must not make a difference.
            one: from(one.filter(({ home }) => both.some((h) => h.home === home))),
            two: from(two),
            both: from(both)
          }))
          .filter((p) => p.two)
          .map((p) => {
            const parts = !!p.one && Math.abs(p.one.mean - p.two.mean) > margins.same,
              turns = !!p.one && p.one.sign !== p.two.sign
            return { ...p, parts, marks: [parts && 'a', turns && 'b'].filter(Boolean).join() }
          }),
        first = ({ kind }) => pairs.find((p) => p.kind === kind && p.a === 'shuffled'),
        free = first(MAIN),
        // Points of floor that this robot leaves less than the other.
        both = asker([...rows, ...run.rows.map((r) => ({ ...r, condition: `${r.condition}, changed` }))])
      if (!free?.both) throw new Error('An added run has no home in common with the main run')
      return {
        ...free,
        pairs,
        houses: houses && first(OTHER),
        rest: pairs.filter((p) => p.a !== 'shuffled' && p.one),
        lost: (id) => describe(numbers(homely(asker(run.rows)(MAIN, id, yardstick(id))))),
        saved: (id) => read(numbers(homely(both(MAIN, id, `${id}, changed`))), margins.same)
      }
    },
    [free, calm] = [changed(lifted), changed(patient)],
    // Where the size of H8 is given, that of an added run stands beside it if the two part by more than a point.
    besideH8 = [
      ['no push limit', free],
      ['patient', calm]
    ].filter(([, run]) => run?.parts),
    besideH8h = free?.houses?.parts ? [['no push limit', free.houses]] : [],
    // Does a claim stand in the main run, and in the added one? The first is for the plan to say, of the second only the interval speaks.
    stands = (it, holds) =>
      !it ? 'missing' : it.two.sign > 0 ? (holds ? 'both' : 'without') : holds ? 'with' : 'neither',
    tiny = (it, holds) => yes(it && holds && it.two.sign > 0 && it.two.equal),
    parted = (it) => (it ? yes(it.parts) : 'missing'),
    ours = H8 === 'holds',
    limit = stands(free, ours),
    patience = stands(calm, ours),
    rest = free?.rest.filter((p) => p.marks) ?? [],
    tried = knowing && asker(knowing.rows),
    there = tried && {
      known: from(homely(tried(OTHER, 'shuffled, known', 'own order, known'))),
      steady: without(tried, OTHER, 'shuffled, known', 'own order, known'),
      cut: aware(tried, OTHER),
      shared: same(rows, knowing.rows),
      bumps: (id) => fixed(mean(tried(OTHER, id).map(([r]) => r.bumps)))
    },
    late = [...new Set([lifted, patient, knowing].flatMap((run) => run?.crashed ?? []))].filter(
      (home) => !crashed.includes(home)
    ),
    due = Object.entries({
      'the robot without the limit on pushes': lifted,
      'the patient robot': patient,
      'the map that knows in the ProcTHOR houses': knowing
    }).flatMap(([name, run]) => (run ? [] : [name])),
    closeTo = (id) => yes(second?.close.includes(id))

  const facts = {
    kind: stamp.kind,
    maps: pictured ? 'there' : 'missing',
    H8,
    point: !main.sign
      ? 'none'
      : main.equal
        ? 'under'
        : main.sign * main.interval[main.sign > 0 ? 0 : 1] > margins.same
          ? 'above'
          : 'across',
    middle: carried(main),
    size: unequal > sizes.length / 4 ? 'unequal' : 'same',
    steady: steadied(MAIN, main, calmer),
    look: seen ? 'there' : 'missing',
    houses: H8h,
    'houses small': small(houses),
    'houses middle': theirs ? carried(houses) : 'none',
    'houses steady': houses ? steadied(OTHER, houses, calmerHouses) : 'missing',
    reach: ours ? (theirs ? 'both' : 'ours') : theirs ? 'theirs' : 'neither',
    two: housesFilter ? 'there' : 'missing',
    map: sure(known),
    'map small': small(known),
    cut: !ours
      ? 'other'
      : cut.sign > 0
        ? known.sign < 0
          ? 'turned'
          : 'smaller'
        : cut.sign < 0
          ? 'larger'
          : cut.equal
            ? 'same'
            : 'open',
    bumps: ['own order', 'shuffled'].every((id) => average(`${id}, known`, 'bumps') > 2 * average(id, 'bumps'))
      ? 'more'
      : 'same',
    filter:
      verdict.H10.verdict === 'holds' ? (filter.mean > 0 ? 'more' : 'less') : filter.sign ? 'alone' : sure(filter),
    'filter small': small(filter),
    place: way(place),
    loop: way(loop),
    seams: way(seams),
    jumps: !(blocks.mean > 0 && seams.mean > blocks.mean / 2) ? 'less' : seams.sign > 0 ? 'most' : 'maybe',
    strict: !main.sign ? 'none' : fallen.length ? 'some' : 'all',
    filters: steps.e2.order.strict.some((s) => /^Only homes/.test(s.what) && s.n < main.n) ? 'some' : 'all',
    little: slight.length > 5 ? 'there' : 'missing',
    where: !main.sign ? 'nowhere' : makes(most) > Math.abs(main.mean) / 2 ? most : 'mixed',
    harm: !steered.every((d) => d.n) ? 'missing' : halfway.sign > 0 ? 'map' : halfway.mean > 0 ? 'maybe' : 'open',
    driven: driven.every(Boolean) ? 'there' : 'missing',
    fallen: failed.length ? 'some' : 'none',
    quoted: yes(['H8', 'H8h', 'H10'].some((id) => failed.includes(id))),
    H4:
      verdict.H4.verdict === 'holds'
        ? 'holds'
        : verdict.H4.interval?.[0] < -margins.same && verdict.H4.interval[1] < margins.same
          ? 'far'
          : 'other',
    told: stuck ? 'gave' : 'fine',
    turns: second?.turns?.length ? 'some' : 'none',
    mujoco: !steps.e4?.conditions || !verdict.H7?.n ? 'missing' : verdict.H7.verdict === 'holds' ? 'holds' : 'fails',
    others: others.length ? 'there' : 'missing',
    added: due.length < 3 ? 'there' : 'none',
    due: due.length && due.length < 3 ? 'some' : 'none',
    awaited: yes(!free || !calm),
    broken: yes(ADDED.broken),
    beside: yes(besideH8.length),
    back: yes([limit, patience].includes('without')),
    riddle: yes(limit === 'with' && patience === 'both'),
    lifted: free ? 'there' : 'missing',
    limit,
    'limit small': tiny(free, ours),
    'limit parts': parted(free),
    'limit less': free ? sure(free.both) : 'missing',
    'limit rest': !free?.rest.length ? 'missing' : rest.length ? 'others' : 'same',
    parting: yes([free, calm].some((run) => run?.pairs.some((p) => p.parts))),
    turning: yes([free, calm].some((run) => run?.pairs.some((p) => p.marks.includes('b')))),
    'houses limit': stands(free?.houses, theirs),
    'houses limit small': tiny(free?.houses, theirs),
    'houses limit parts': parted(free?.houses),
    patient: calm ? 'there' : 'missing',
    patience,
    'patience small': tiny(calm, ours),
    'patience parts': parted(calm),
    'patience less': calm ? sure(calm.both) : 'missing',
    'tired own': yes(calm?.saved('own order').sign < 0),
    'tired shuffled': yes(calm?.saved('shuffled').sign < 0),
    knowing: there ? 'there' : 'missing',
    'houses map': there ? way(there.known) : 'missing',
    shared: !there ? 'missing' : there.shared.same === there.shared.shared ? 'same' : 'unlike',
    late: late.length ? 'some' : 'none',
    again: !second ? 'missing' : second.other.length ? 'other' : 'same',
    close: second?.close.length ? 'some' : 'none',
    'H8 close': closeTo('H8'),
    'H8h close': closeTo('H8h'),
    'H10 close': closeTo('H10'),
    rates: Object.values(RATES).every((id) => of(MAIN, id).length) ? 'there' : 'missing',
    answers: e0 ? 'there' : 'missing',
    stages: waiting.length ? 'some' : 'all',
    crashed: crashed.length ? 'some' : 'none',
    pieces: pieces.length ? 'some' : 'none',
    sealed: SEALS.length > 1 ? 'again' : 'once',
    report: stamp.told ? 'again' : 'same'
  }
  // What the paper itself says would weaken the claim. If nothing of it came out, the claim may stand by itself.
  const { point, middle: half, strict, jumps, size, reach, awaited } = facts
  facts.firm = !ours
    ? 'none'
    : yes(
        point !== 'under' &&
          half === 'most' &&
          strict === 'all' &&
          jumps === 'less' &&
          size === 'same' &&
          facts.steady !== 'parts' &&
          reach === 'both' &&
          facts['houses small'] === 'no' &&
          facts['houses middle'] === 'most' &&
          facts['houses steady'] !== 'parts' &&
          awaited === 'no' &&
          ['limit', 'patience', 'houses limit'].every(
            (key) => facts[key] !== 'with' && facts[`${key} small`] === 'no'
          ) &&
          facts['H8 close'] === 'no' &&
          facts['H8h close'] === 'no'
      )

  const homesAbove = (d) => outOf(d.homes.filter((h) => h.value > 0).length, d.n),
    gaveIn = (runs) => outOf(runs.filter(gaveUp).length, runs.length),
    gave = (group, id) => gaveIn(of(group, id)),
    lateIn = (runs) => outOf(runs.filter((r) => r.end === 'time is up').length, runs.length),
    lateOf = (group, id) => lateIn(of(group, id).filter(gaveUp)), // of those that gave up
    steadily = (d) => (d ? short(d) : 'not known, as no pair is left'),
    // How big something is that differs from run to run or from home to home.
    spreadOf = (list, unit, digits = 1) =>
      list.length
        ? `${fixed(mean(list), digits)}\\,${unit} on average (median ${fixed(median(list), digits)}; ${span(list, digits)})`
        : '',
    recorded = (group) => of(group, 'scan').map((r) => 100 * r.ate),
    minutes = (id) => {
      const list = of(MAIN, id).map((r) => r.minutes)
      return `${fixed(mean(list), 0)} (median ${fixed(median(list), 0)})`
    },
    astray = of(MAIN, 'own order')
      .map((r) => r.astray)
      .filter((v) => v !== null),
    vals = {
      'run.code': stamp.code,
      'run.told': stamp.told ?? '',
      'run.node': (stamp.node ?? '').replace(/^v/, ''),
      'run.waiting': tex(waiting.map((s) => `${s.stage} (${s.name})`).join(', ')),
      'run.crashed': tex(crashed.join(', ')),
      'run.pieces': tex(pieces.join(', ')),
      ...Object.fromEntries(
        SEALS.flatMap(({ commit, day, plan, code, why = '', was = {} }, k) =>
          Object.entries({ commit, day, plan, code, why, was: Object.keys(was).join(', ') }).map(([key, v]) => [
            `seal.${k ? 'second ' : ''}${key}`,
            tex(v)
          ])
        )
      ),
      'main.n': main.n,
      'main.long': long(main),
      'main.short': short(main),
      'main.above': homesAbove(main),
      'main.along': outOf(along(main), main.n),
      'main.steady': steadily(calmer),
      'known.steady': steadily(calmerKnown),
      'filter.steady': steadily(calmerFilter),
      'main.range': between([main.least, main.most]),
      'main.own': short(lost(MAIN, 'own order')),
      'main.shuffled': short(lost(MAIN, 'shuffled')),
      'known.long': long(known),
      'known.short': short(known),
      'known.own': short(lost(MAIN, 'own order, known')),
      'known.shuffled': short(lost(MAIN, 'shuffled, known')),
      'cut.long': long(cut),
      'filter.long': long(filter),
      'filter.short': short(filter),
      'filter.own': short(lost(MAIN, 'own order, filter')),
      'filter.shuffled': short(lost(MAIN, 'shuffled, filter')),
      'houses.n': houses?.n ?? '',
      'houses.long': houses ? long(houses) : '',
      'houses.short': houses ? short(houses) : '',
      'houses.above': houses ? homesAbove(houses) : '',
      'houses.filter': housesFilter ? short(housesFilter) : '',
      'houses.steady': steadily(calmerHouses),
      'houses.filter, steady': steadily(calmerFilterHouses),
      'houses.left': leftHouses.length
        ? `${leftHouses.length} houses with ${fixed(mean(leftHouses), 0)}\\,m$^2$ of floor on average`
        : 'no house',
      'houses.out': outHouses.length
        ? `the other ${outHouses.length} have ${fixed(mean(outHouses), 0)}\\,m$^2$`
        : 'none drops out',
      'area.homes': spreadOf(numbers(areas(MAIN)), 'm$^2$', 0),
      'area.houses': spreadOf(numbers(areas(OTHER)), 'm$^2$', 0),
      'recorded.homes': spreadOf(recorded(MAIN), 'cm'),
      'recorded.houses': spreadOf(recorded(OTHER), 'cm'),
      ...(slight.length && { 'slight.n': slight.length, 'slight.gap': short(from(slight)) }),
      'minutes.own': minutes('own order'),
      'minutes.shuffled': minutes('shuffled'),
      ...Object.fromEntries(
        Object.entries(RATES).map(([key, id]) => [`rate.${key}`, of(MAIN, id).length ? short(lost(MAIN, id)) : ''])
      ),
      'rate.n': new Set(of(MAIN, RATES.look).map((r) => r.home)).size,
      'live.loss': short(lost(MAIN, 'scan')),
      'place.long': long(place),
      'loop.long': long(loop),
      'seams.long': long(seams),
      'seams.houses': seamsThere ? short(seamsThere) : '',
      'cm.own': cm('own order'),
      'cm.shuffled': cm('shuffled'),
      'cm.own, filter': cm('own order, filter'),
      'cm.shuffled, filter': cm('shuffled, filter'),
      'bumps.own': bumps('own order'),
      'bumps.shuffled': bumps('shuffled'),
      'bumps.own, known': bumps('own order, known'),
      'bumps.shuffled, known': bumps('shuffled, known'),
      'bumps.times': ['own order', 'shuffled']
        .map((id) => fixed(average(`${id}, known`, 'bumps') / average(id, 'bumps'), 0))
        .join(' and '),
      'strict.not': fallen.map((s) => `\`\`${STRICT[s.what]}''`).join(', '),
      'size.unequal': outOf(unequal, sizes.length),
      'size.goes': fixed(
        correlation(
          triples.map(([, , r]) => r.ate),
          triples.map(more)
        ),
        2
      ),
      'size.runs': triples.length,
      'time.own': span(
        triples.map(([, r, s]) => r.minutes / s.minutes),
        1
      ),
      'time.shuffled': span(
        triples.map(([r, , s]) => r.minutes / s.minutes),
        1
      ),
      'time.astray': fixed(median(astray), 0),
      'gave.own': gave(MAIN, 'own order'),
      'gave.shuffled': gave(MAIN, 'shuffled'),
      'gave.own, houses': gave(OTHER, 'own order'),
      'gave.shuffled, houses': gave(OTHER, 'shuffled'),
      ...Object.fromEntries(
        ['own order, known', 'shuffled, known', 'own order, filter', 'shuffled, filter'].map((id) => [
          `gave.${id}`,
          gave(MAIN, id)
        ])
      ),
      'late.shuffled': lateOf(MAIN, 'shuffled'),
      'late.own, houses': lateOf(OTHER, 'own order'),
      'late.shuffled, houses': lateOf(OTHER, 'shuffled'),
      'late.told, houses': lateIn(of(OTHER, 'perfect')),
      'late.others': simpler.map((g) => `${lateOf(g, 'shuffled')} with ${called(g.brain)}`).join(' and '),
      ...Object.fromEntries(WHY.map((why) => [`gap.${why}`, middled(gap[why])])),
      'gap.part': percent(gap.edge.mean / main.mean),
      'gap.part, houses': gapThere.edge ? percent(gapThere.edge.mean / houses.mean) : '',
      'gap.edge, calm': gapCalm.edge ? middled(gapCalm.edge) : '',
      'gap.edge, houses': gapThere.edge ? middled(gapThere.edge) : '',
      'gap.never, houses': gapThere.never ? middled(gapThere.never) : '',
      ...(steered.every((d) => d.n) && {
        'steer.n': steered[0].n,
        'steer.white': short(steered[0]),
        'steer.slow': short(steered[1]),
        'steer.slow, own map': short(steered[2]),
        'steer.white, own map': short(lost(MAIN, 'white')),
        'steer.map': outOf(halfway.homes.filter((h) => h.value > 0).length, halfway.n)
      }),
      ...(driven.every(Boolean) && { 'driven.white': fixed(driven[0].missed), 'driven.slow': fixed(driven[1].missed) }),
      'fallen.list': `${failed.join(' and ')} ${failed.length === 1 ? 'does' : 'do'} not hold`,
      // The simpler planners in our homes, and what is left of their difference without the robots that gave up.
      'others.gave': simpler.map((g) => `${gave(g, 'shuffled')} with ${called(g.brain)}`).join(' and '),
      'others.calm': simpler
        .map((g) => from(homely(ask(g, 'shuffled', 'own order').filter(stayed))))
        .map((d) => (d ? short(d) : 'not known'))
        .join(' and '),
      'H4.most': verdict.H4.interval ? fixed(verdict.H4.interval[1], digitsFor(verdict.H4.interval[1])) : '',
      ...(stuck && {
        'stuck.home': `seed ${stuck.home.slice(4)}`,
        'stuck.after': fixed(stuck.minutes, 0),
        'stuck.left': percent(1 - stuck.share)
      }),
      'turns.list': second?.turns?.map(({ id, home }) => `${id} (${home})`).join(' and ') ?? '',
      ...(facts.mujoco !== 'missing' && {
        'mujoco.n': verdict.H7.n,
        ...Object.fromEntries(
          steps.e4.conditions.map(({ condition, all }) => [
            `mujoco.${condition}`,
            `${fixed(all.mean)} (${between(all.interval)}; median ${fixed(all.median)})`
          ])
        )
      }),
      'near.own': fixed(strip['own order'].nearer),
      'near.shuffled': fixed(strip.shuffled.nearer),
      'near.found': fixed(strip.shuffled.found - strip['own order'].found),
      'near.said': fixed(strip.shuffled.said - strip['own order'].said),
      'answers.houses': e0?.houses ?? '',
      'answers.same': e0 ? e0.houses - e0.different : '',
      ...Object.fromEntries(
        verdicts.flatMap((v) => [
          [`${v.id}.fails`, planned(protocol.hypotheses.find((h) => h.id === v.id).fails, protocol)],
          [`${v.id}.says`, planned(v.says, protocol)]
        ])
      ),
      'main.wide': fixed(main.interval[1] - main.interval[0]),
      'close.list': second?.close.join(', ') ?? '',
      'again.other': second?.other.join(', ') ?? '',
      ...(seen && {
        'look.spread': fixed(seen.spread),
        'look.homes': seen.homes,
        'look.error': fixed(seen.spread / Math.sqrt(seen.homes)),
        'look.finds': fixed(finds(seen.spread, seen.homes)),
        'look.times': fixed(seen.spread / spreadBefore(development), 0)
      }),
      // What was found while the main run was going stands in added.json, and the paper takes it from there.
      ...foundLater(later),
      'added.commit': ADDED.commit,
      'added.broken': tex(ADDED.broken),
      'added.due': due.join('; '),
      'added.crashed': tex(late.join(', ')),
      ...(free && {
        'lifted.long': long(free.two),
        'lifted.short': short(free.two),
        'lifted.less': short(free.both),
        'lifted.houses': free.houses ? short(free.houses.two) : '',
        'lifted.others': rest
          .map(
            ({ kind, a, one, two }) =>
              `${a.endsWith('filter') ? 'behind the filter' : 'with the map that knows'} in ${kind}, ${short(two)} without the limit and ${short(one)} with it`
          )
          .join('; '),
        'lifted.gave own': gaveIn(free.runs[0]),
        'lifted.gave shuffled': gaveIn(free.runs[1])
      }),
      ...(calm && {
        'patient.long': long(calm.two),
        'patient.short': short(calm.two),
        'patient.less': short(calm.both),
        'patient.gave own': gaveIn(calm.runs[0]),
        'patient.gave shuffled': gaveIn(calm.runs[1]),
        'patient.saved own': short(calm.saved('own order')),
        'patient.saved shuffled': short(calm.saved('shuffled')),
        'patient.late': lateIn(calm.runs.flat()),
        'main.late': lateIn(['own order', 'shuffled'].flatMap((id) => of(MAIN, id)))
      }),
      ...(there && {
        'houses.known': short(there.known),
        'houses.cut': short(there.cut),
        'shared.n': there.shared.shared,
        'shared.other': there.shared.shared - there.shared.same,
        'shared.why': tex(ADDED.unlike || 'not explained yet'),
        ...Object.fromEntries(
          ['own order', 'shuffled', 'own order, known', 'shuffled, known'].map((id) => [
            `bumps.${id}, houses`,
            there.bumps(id)
          ])
        ),
        'houses.known, steady': steadily(there.steady)
      }),
      // What had been seen of H5 when it was still a test stands in the plan and nowhere else.
      'H5.seen': tex(/\d+ % \(\d+ to \d+\)/.exec(protocol.hypotheses.find((h) => h.id === 'H5').holds)[0]),
      ...seenBefore(development),
      ...(pictured && {
        'maps.home': tex(drawn[0].home.replace('gen:', '')),
        'maps.told': percent(1 - drawn[2].share, 1),
        'maps.wide': fixed(drawn[0].map.nx / 100),
        'maps.finds': percent(1 - drawn[3].share, 1)
      })
    }

  // ---------- tables ----------
  // The median stands beside every mean, and results.json does not hold all of them.
  const halves = (brain) =>
      homely(
        ask({ ...MAIN, brain }, 'white', 'white, filter', 'perfect'),
        ([raw, filtered, told]) => 100 * (margins.left * (told.share - raw.share) - (told.share - filtered.share))
      ),
    brains = ['flatbot', 'snake', 'ba'].map((brain) => ({ brain, homes: halves(brain) })).filter((b) => b.homes.length),
    tested = {
      H8: [main.homes],
      H8h: houses ? [houses.homes] : [],
      H1: [homely(ask(MAIN, 'white', 'scan'))],
      H3: [homely(ask(MAIN, 'offset steering', 'offset'))],
      H4: [loss(MAIN, 'scan')],
      H9: brains.map((b) => b.homes), // the verdict is that of the brain that is nearest to failing
      H10: [homely(ask(MAIN, 'own order, filter', 'shuffled, filter'))]
    },
    medianOf = ({ id, value }) => {
      if (id === 'H7') return steps.e4.conditions.find((c) => Math.abs(c.all.mean - value) < 1e-5).all.median
      const homes = tested[id].map(numbers).find((v) => v.length && Math.abs(mean(v) - value) < 1e-5)
      if (!homes) throw new Error(`results.json gives another answer to ${id} than the files of the homes beside it`)
      return median(homes)
    },
    // H9 asks for all three brains. If it fails, the plan wants to know which of them passed.
    passed = (v) => {
      if (v.id !== 'H9' || v.verdict === 'holds' || !brains.length) return ''
      const each = brains.map((b) => `${called(b.brain)} ${above(numbers(b.homes)).holds ? 'yes' : 'no'}`)
      return tex(` One by one: ${each.join(', ')}.`)
    }
  // What study/added.json wants said in the table of the plan, too, and the other answers of the three that have no row of their own:
  // whoever reads H8 there has to see them.
  const LIMITS = {
      H8: [
        ...(limit === 'with' ? ['Not seen without the limit on pushes'] : []),
        ...(patience === 'with' ? ['Not seen in the patient robot'] : [])
      ],
      H8h: facts['houses limit'] === 'with' ? ['Seen only in a robot that gives up after 8 pushes'] : []
    },
    OTHERS = {
      H8: [['The same with the map that knows', known]],
      H8h: [
        ...(there ? [['The same with the map that knows (added)', there.known]] : []),
        ...(housesFilter ? [['The same behind the filter', housesFilter]] : [])
      ]
    },
    gapOf = (d) => (apart(d) ? [`Mean and median part by ${fixed(Math.abs(d.mean - d.median))} points`] : []),
    WHO = { shuffled: 'believes', 'shuffled, known': 'map knows', 'shuffled, filter': 'filter' },
    lines = (list) => list.map((cells) => `${cells.join(' & ')} \\\\`).join('\n'),
    /** A changed robot beside the one of the main run, under a heading for each kind of home. */
    changedRows = (name, run) =>
      KINDS.map((kind) => run?.pairs.filter((p) => p.kind === kind) ?? [])
        .filter((pairs) => pairs.length)
        .flatMap((pairs) => [
          `\\multicolumn{7}{@{}l}{\\emph{${name}, ${pairs[0].two.n} ${pairs[0].kind}}} \\\\`,
          lines(
            pairs.map((p) => {
              // The main run does not have this pair, see `unchanged`.
              const [mean, , median] = marked(p.one, p.kind === OTHER.kind && p.a.endsWith('known') && 'd')
              return [WHO[p.a] + raised(p.marks), mean, median, ...marked(p.two), ...marked(p.both)]
            })
          )
        ]),
    tables = {
      senses: senses(SENSES.vacuum),
      before: lines(before(development)),
      // Always the same three rows, in the text, in the figure and here.
      three: lines(
        [
          ['believes every position', 'own order', 'shuffled', main],
          ['its map knows the size', 'own order, known', 'shuffled, known', known],
          ['behind the filter', 'own order, filter', 'shuffled, filter', filter]
        ]
          .map(([who, own, mixed, d]) => [who, cell(lost(MAIN, own)), cell(lost(MAIN, mixed)), ...marked(d)])
          .concat(
            besideH8.map(([name, run]) => [
              `${name} (added)`,
              ...['own order', 'shuffled'].map((id) => cell(run.lost(id))),
              ...marked(run.two)
            ])
          )
      ),
      strict: lines(
        steps.e2.order.strict
          .filter((s) => s.what !== 'All homes') // that is H8 itself, which stands elsewhere
          .map((s) => {
            if (!STRICT[s.what]) throw new Error(`The paper has no words for "${s.what}"`)
            return [STRICT[s.what], s.n, ...marked(s)]
          })
      ),
      ...((free || calm) && {
        added: [...changedRows('No limit on pushes', free), ...changedRows('The patient robot', calm)].join('\n')
      }),
      causes: lines(
        [
          ['told its place', 'perfect'],
          ['own order', 'own order'],
          ['shuffled', 'shuffled'],
          ['own order, map knows', 'own order, known'],
          ['shuffled, map knows', 'shuffled, known'],
          ['own order, filter', 'own order, filter'],
          ['shuffled, filter', 'shuffled, filter']
        ].map(([name, id]) => [
          name,
          ...WHY.map((why) => fixed(share(id, why))),
          cm(id),
          cm(id, 'aligned'),
          fixed((180 / Math.PI) * average(id, 'turn')),
          bumps(id)
        ])
      ),
      plan: verdicts
        .map((v) => {
          const chance = v.corrected ?? v.chance ?? null,
            // An end that does not end is null in the JSON files.
            ends =
              v.interval?.some((x) => x !== null) &&
              v.interval.map((x) => (x === null ? 'no end' : fixed(x, digitsFor(x)))).join(' to '),
            said = [
              v.verdict === 'holds' ? 'Holds' : tex(v.verdict[0].toUpperCase() + v.verdict.slice(1)),
              v.then && ` ${planned(v.then, protocol).replace(/\.$/, '')}`
            ].filter(Boolean),
            middle = v.value === undefined || v.role === 'count' ? null : medianOf(v),
            beside = [
              ...(middle === null ? [] : gapOf({ mean: v.value, median: middle })),
              ...(second?.close.includes(v.id) ? ['Too close to call'] : []),
              ...(LIMITS[v.id] ?? []),
              ...({ H8: besideH8, H8h: besideH8h }[v.id] ?? []).map(
                ([name, run]) => `Added, ${name}: ${short(run.two)}`
              ),
              ...(v.id === 'H6' && v.value ? ['The report of the run, results.md, has every one'] : [])
            ]
          return [
            [
              v.id,
              planned(v.says, protocol),
              v.value === undefined
                ? '--'
                : v.role === 'count'
                  ? `${v.value} ${v.value === 1 ? 'case' : 'cases'}`
                  : fixed(v.value),
              ends ? `${ends}${v.share ? `$^{\\dagger}$` : ''}` : '--',
              middle === null ? '--' : fixed(middle),
              v.n ?? '--',
              chance === null ? '--' : chance < 0.001 ? '$<$\\,0.001' : fixed(chance, 3),
              `${said.join('.')}.${passed(v)}${beside.map((words) => ` ${words}.`).join('')}`
            ],
            ...(OTHERS[v.id] ?? []).map(([name, d]) => [
              '',
              name,
              fixed(d.mean),
              between(d.interval),
              fixed(d.median),
              d.n,
              '--',
              ['Described, not tested', ...gapOf(d)].map((words) => `${words}.`).join(' ')
            ])
          ]
        })
        .map(lines)
        .join('\n\\addlinespace\n')
    }

  // ---------- what the figures show ----------
  const LOOKS = {
      live: { kind: 'z', shape: 'round' },
      believes: { kind: 'b', shape: 'round' },
      knows: { kind: 'a', shape: 'square' },
      filter: { kind: 'c', shape: 'diamond' }
    },
    beside = ([name, run]) => ({ label: `${name} (added)`, ...LOOKS.believes, ...run.two }),
    lookOf = (id) =>
      LOOKS[id === 'scan' ? 'live' : id.endsWith('known') ? 'knows' : id.endsWith('filter') ? 'filter' : 'believes'],
    figures = {
      homes: main.n,
      maps: pictured ? drawn.slice(0, 2) : [],
      chain: CHAIN.map((id) => ({
        id,
        label: label(id),
        ...lookOf(id),
        ...lost(MAIN, id),
        homes: loss(MAIN, id),
        ate: 100 * mean(of(MAIN, id).map((r) => r.ate)),
        perMetre: 100 * mean(of(MAIN, id).map((r) => r.perMetre))
      })),
      pairs: [
        { title: `${main.n} generated homes` },
        { label: 'believes every position', ...LOOKS.believes, ...main },
        { label: 'its map knows the size', ...LOOKS.knows, ...known },
        { label: 'behind the filter', ...LOOKS.filter, ...filter },
        ...besideH8.map(beside),
        ...(houses
          ? [
              { title: `${houses.n} ProcTHOR houses` },
              { label: 'believes every position', ...LOOKS.believes, ...houses },
              ...besideH8h.map(beside),
              ...(there ? [{ label: 'its map knows the size (added)', ...LOOKS.knows, ...there.known }] : []),
              ...(housesFilter ? [{ label: 'behind the filter', ...LOOKS.filter, ...housesFilter }] : [])
            ]
          : []),
        ...(others.length
          ? [
              {
                title: `other planners, ${[...new Set(others.map((g) => pair(g, 'shuffled', 'own order').n))].join(' or ')} each`
              }
            ]
          : []),
        ...others.map((g) => ({
          label: `${called(g.brain)}, ${g.kind === MAIN.kind ? 'generated' : 'ProcTHOR'}`,
          ...LOOKS.believes,
          ...pair(g, 'shuffled', 'own order')
        }))
      ]
    }
  return { facts, vals, tables, figures }
}

/** What was seen in other homes while the main run was going, from the words of study/added.json. ADDED sees to it that they stay. */
function foundLater({ written, decision, later: [{ seen }] }) {
  const text = [decision.found, ...seen].join(' '),
    found = (words) => words.exec(text)[1],
    MEAN = /([\d.]+) points on average/,
    MEDIAN = /([\d.]+) in the middle/
  return {
    'added.day': /^\d+ \w+ \d+/.exec(written)[0],
    // How much of the mean of the twenty homes comes from the one that lost most.
    'found.apart': fixed(found(MEAN) - found(MEDIAN)),
    'found.part': fixed(found(/from [\d.]+ to ([\d.]+), above 0 in all twenty/) / 20),
    ...Object.fromEntries(
      Object.entries({
        homes: /(\d+ of \d+) further homes/,
        after: /after (\w+ minutes)/,
        left: /(\d+ %) of the floor left/,
        seeds: /gen:(\d+-\d+)/,
        mean: MEAN,
        interval: /points on average \(([\d.]+ to [\d.]+)\)/,
        median: MEDIAN,
        range: /from ([\d.]+ to [\d.]+), above 0 in all twenty/,
        gave: /(\d+ of \d+) robots with shuffled errors gave up, none in own order/,
        lifted: /Without the limit on pushes the average of these twenty is ([\d.]+)/,
        clean: /only both together do \(([\d.]+ and [\d.]+) % clean\)/,
        both: /With both, in the five runs that lost most, the average falls to ([\d.]+)/
      }).map(([key, words]) => [`found.${key}`, tex(found(words)).replace(/(\d)-(\d)/, '$1 to $2')])
    )
  }
}

/** How far the home-to-home difference of H8 spread in the development homes. */
const spreadBefore = ({ steps: { e2 } }) => e2.others.find((o) => o.label === 'flatbot, generated homes').spread,
  /** The difference that shows in four studies out of five, if homes differ as much as this. */
  finds = (spread, homes) => (2.8 * spread) / Math.sqrt(homes)

/** What the ten development homes had shown before the plan was sealed. It does not change with the main run. */
function seenBefore({ stamp, verdicts, steps: { e2 } }) {
  const generated = e2.others.find((o) => o.label === 'flatbot, generated homes'),
    houses = e2.others.find((o) => o.label === 'flatbot, ProcTHOR houses')
  return {
    'dev.code': stamp.code,
    'dev.n': generated.n,
    'dev.spread': fixed(generated.spread),
    'dev.finds': fixed(finds(generated.spread, 60)),
    'dev.houses': short(houses),
    'dev.houses n': houses.n,
    'dev.live': fixed(verdicts.find((v) => v.id === 'H4').value)
  }
}
function before({ steps: { e2 } }) {
  const lossOf = (id) =>
      cell(e2.conditions.find((c) => c.brain === MAIN.brain && c.kind === MAIN.kind && c.condition === id)),
    step = (a) => e2.order.steps.find((s) => s.a === a),
    behind = step('own order, filter')
  return [
    ['believes every position', 'own order', 'shuffled', step('shuffled')],
    ['its map knows the size', 'own order, known', 'shuffled, known', step('shuffled, known')],
    // The study gives this one the other way round.
    [
      'behind the filter',
      'own order, filter',
      'shuffled, filter',
      { mean: -behind.mean, interval: [-behind.interval[1], -behind.interval[0]], median: -behind.median }
    ]
  ].map(([who, own, mixed, d]) => [who, lossOf(own), lossOf(mixed), ...marked(d)])
}

/** The robot's senses, from the code that makes them. */
const senses = (s) =>
  [
    ['size of each wheel', percent(s.size), 'run'],
    ['distance between the wheels', percent(s.track), 'run'],
    ['slip of a wheel after 1\\,m, $\\propto\\sqrt{\\text{way}}$', `${1000 * s.slip}\\,mm`, 'move'],
    ['all distances of the laser', percent(s.scale), 'run'],
    [
      'one distance $r$ of the laser',
      `$\\max(${100 * s.least}\\,\\text{cm},\\,${fixed(100 * s.share)}\\,\\%\\,r)$`,
      'ray'
    ],
    ['rays that never come back', percent(s.lost), 'ray']
  ]
    .map((cells) => `${cells.join(' & ')} \\\\`)
    .join('\n')

// ---------- writing ----------
/** The macros behind \val and \when. */
export const macros = ({ facts, vals }) =>
  [
    ...Object.entries(facts).map(([k, v]) => `\\fact{${k}=${v}}`),
    ...Object.entries(vals).map(([k, v]) => `\\setval{${k}}{${v}}`)
  ].join('\n') + '\n'

/** The checksum of what added.json says, without its white space. */
export const planOf = (later) => createHash('sha256').update(JSON.stringify(later)).digest('hex').slice(0, 16)

/**
 * Reads, refuses what must not become the paper, and writes build/.
 * @param added    the folder that holds the added runs, if there are any yet
 * @param recheck  a file with what study/recheck.py printed about the main run
 */
export async function write(folder, { added = null, recheck = null, exploratory = false } = {}) {
  const [protocol, later] = [await readProtocol(), await readAdded()],
    found = await load(path.resolve(folder), protocol),
    why = doubts(found, protocol, (await state()).changed)
  if (planOf(later) !== ADDED.plan)
    why.push(`study/added.json is not what commit ${ADDED.commit} brought. What it promises may not change any more`)
  if (added) {
    found.added = await loadAdded(path.resolve(added), later, exploratory)
    for (const [name, run] of Object.entries(found.added)) {
      if (exploratory && run.results.stamp.kind !== 'exploratory')
        throw new Error(`${name} was made on the homes of the main run. It must not be called exploratory`)
      why.push(...doubtsAdded(name, run, later.runs[name], found).map((words) => `the added run ${name}: ${words}`))
    }
  }
  if (recheck) {
    const text = await readFile(recheck, 'utf8')
    found.second = { ...tooClose(text, found.results), turns: oneHome(text) }
  }
  if (why.length && !exploratory)
    throw new Error(
      `This is not the main run as it was sealed:\n- ${why.join('\n- ')}\nTo try it all the same: --exploratory`
    )
  if (found.results.stamp.kind === 'confirmatory' && exploratory)
    throw new Error(
      'These are results of the main run. They must not be called exploratory, nor be looked at before it is through'
    )
  const paper = numbersOf(found, await json(path.join(HERE, 'development.json')), protocol, later)
  await mkdir(BUILD, { recursive: true })
  await writeFile(path.join(BUILD, 'numbers.tex'), `${exploratory ? '\\exploratorytrue\n' : ''}${macros(paper)}`)
  for (const [name, rows] of Object.entries(paper.tables)) await writeFile(path.join(BUILD, `${name}.tex`), rows + '\n')
  return paper
}

/** What the command line of this file and of build.mjs says: the folder of the main run, and what write() takes beside it. */
export function asked() {
  const { values, positionals } = parseArgs({
    options: { added: { type: 'string' }, recheck: { type: 'string' }, exploratory: { type: 'boolean' } },
    allowPositionals: true
  })
  if (positionals.length !== 1) throw new Error('Which folder? For the main run it is study/out/full')
  return [positionals[0], values]
}

if (process.argv[1] === import.meta.filename) await write(...asked())
