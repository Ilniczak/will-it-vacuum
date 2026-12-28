// Puts the steps together: results.json with every number, results.md to read, and a verdict for every hypothesis.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { itsMedian } from './runs.js'
import { holm } from './stats.js'
import { between, fixed, json, table } from './tables.js'

// With five homes that all say the same, chance alone does that once in 16 times. Six are the fewest that can say anything.
const FEWEST = 6
// In this order they are told, whatever order they were calculated in.
const STEPS = ['e0', 'e2', 'e5', 'e3', 'e4', 'e1']

/**
 * Takes what every hypothesis was found to be. The primary one stands alone, the secondary ones are corrected for being many. All of
 * them count, also those that a run could not test: leaving one out must not make it easier for the others.
 */
export function verdicts(hypotheses, found) {
  const several = hypotheses.filter((h) => h.role === 'secondary'),
    corrected = holm(several.map(({ id }) => found[id]?.chance ?? 1))
  return hypotheses
    .filter((h) => h.role !== 'description')
    .map(({ id, role, says, holds, fails }) => {
      const own = found[id]
      if (!own) return { id, role, says, rule: holds, verdict: 'not tested in this run' }
      const k = several.findIndex((h) => h.id === id),
        f = { ...own, corrected: k < 0 ? null : corrected[k] },
        fine = f.holds && (k < 0 || f.corrected < 0.05),
        verdict =
          f.n < FEWEST
            ? 'too few homes to tell'
            : fine
              ? 'holds'
              : f.holds
                ? 'holds alone, not after the correction'
                : 'does not hold'
      return { id, role, says, rule: holds, ...f, verdict, ...(fine || f.n < FEWEST ? {} : { then: fails }) }
    })
}

/**
 * The median that belongs beside H7. E4 has it for every condition and does not say it with the verdict; e4.js drives robots as well, so it
 * stays as it was sealed, and the words are put together here.
 */
export function besideH7(found, conditions = []) {
  const { H7 } = found,
    own = H7 && conditions.find((c) => c.all.mean === H7.value)
  return own ? { ...found, H7: { ...H7, note: `${itsMedian(own.all)} ${H7.note}` } } : found
}

/**
 * @param told     { e2: { title, missing, data, text, figures }, ... }, whatever there is
 * @param waiting  stages of the plan that have no results yet
 * @param crashed  jobs that crashed twice
 */
export async function report(out, told, { protocol, stamp, waiting, crashed }) {
  const parts = STEPS.filter((s) => told[s]?.data || told[s]?.missing).map((s) => told[s]),
    found = Object.assign({}, ...parts.map((p) => p.data?.hypotheses)),
    list = verdicts(protocol.hypotheses, besideH7(found, told.e4?.data?.conditions)),
    exploratory = stamp.kind === 'exploratory',
    row = (v) => [
      v.id,
      v.says,
      v.verdict,
      v.value === undefined ? '' : fixed(v.value, 2),
      // An end that does not end is null in the JSON files.
      v.interval
        ? `${between([v.interval[0] ?? -Infinity, v.interval[1] ?? Infinity], 2)} (${100 * (v.share ?? 0.95)} %)`
        : '',
      v.n ?? '',
      v.corrected === null || v.corrected === undefined ? '' : fixed(v.corrected, 4)
    ],
    of = (role) =>
      table(
        ['', 'Hypothesis', 'Verdict', 'Found', 'Interval', 'Homes', 'Chance, corrected'],
        list.filter((v) => v.role === role).map(row),
        3
      ),
    // H9 promises to name them if it fails: the brains for which it holds by itself, and those for which it does not.
    each = (brains) => Object.entries(brains).map(([brain, holds]) => `${brain} ${holds ? 'yes' : 'no'}`),
    fallen = ({ then, brains }) =>
      `By the protocol we then write: "${then}"${brains ? ` One by one: ${each(brains).join(', ')}.` : ''}`,
    notes = list
      .filter((v) => v.note || v.then)
      .map((v) => `- ${v.id}: ${[v.note, v.then && fallen(v)].filter(Boolean).join(' ')}`)
  await writeFile(
    path.join(out, 'results.json'),
    json({
      stamp,
      verdicts: list,
      steps: Object.fromEntries(parts.map(({ step, data, missing }) => [step, missing ? { missing } : data]))
    })
  )
  await writeFile(
    path.join(out, 'results.md'),
    [
      `# Where does the floor go that a robot vacuum misses?`,
      `Results of the study in \`study/\`, ${stamp.size} version. Everything here is simulated; no real robot has driven for it.`,
      exploratory
        ? '**Exploratory.** Made on homes that were also used for building the robot and for planning the study, or before the protocol was frozen. Good for finding out where to look, not for claims.'
        : '**Confirmatory.** Made on homes nobody had looked at before, by the frozen protocol.',
      '## The question, and what became of it',
      of('primary'),
      'The other hypotheses. The secondary ones are corrected for being several (Holm).',
      of('secondary'),
      of('count'),
      ...(notes.length ? [notes.join('\n')] : []),
      ...(list.some((v) => v.n && v.n < 20)
        ? [
            'With so few homes an interval knows nothing of what is rare: something that goes wrong in one home out of ten does not happen in ten homes at all once in three times. And where one home stands out, the interval reaches far to that side.'
          ]
        : []),
      ...(waiting.length
        ? [`Not calculated yet: ${waiting.map((s) => `stage ${s.stage} (${s.name})`).join(', ')}.`]
        : []),
      ...(crashed.length
        ? [
            `These crashed twice. Their homes are left out everywhere:\n\n${crashed.map(({ job, result }) => `- ${job.name ?? job.home ?? job.what}: ${result.crashed.split('\n')[0]}`).join('\n')}`
          ]
        : []),
      ...parts.flatMap(({ title, text = [], missing, figures = [] }) => [
        `## ${title}`,
        ...(missing ? [`Left out. ${missing}`] : text),
        // A figure that a text has not put anywhere stands at the end.
        ...figures.filter((f) => !text.some((t) => t.includes(`figures/${f}.svg`))).map((f) => `![](figures/${f}.svg)`)
      ]),
      `Code ${stamp.code}${stamp.told ? `, this report by code ${stamp.told}` : ''}, Node ${stamp.node}. Made by \`node study/run.mjs --${stamp.size}${exploratory && stamp.size === 'full' ? ' --exploratory' : ''}\`. The protocol is in \`study/protocol.json\`.`
    ].join('\n\n') + '\n'
  )
}
