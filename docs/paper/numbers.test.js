// Tries the paper on invented results: whichever way the study comes out, there has to be a text for it, it has to be the one that the plan
// wants, and nothing else may slip in. No robot drives here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { KIND, prepare, readAdded } from '../../study/added.mjs'
import { MAIN } from '../../study/runs.js'
import { summary } from '../../study/e2.js'
import { normal } from '../../study/errors.js'
import { verdicts } from '../../study/report.js'
import {
  ADDED,
  FACTS,
  SEALS,
  digitsFor,
  doubts,
  doubtsAdded,
  load,
  loadAdded,
  macros,
  numbersOf,
  oneHome,
  planOf,
  readProtocol,
  sealOf,
  tooClose
} from './numbers.mjs'
import { draw } from './figures.mjs'

const SOURCE = (await readFile(path.join(import.meta.dirname, 'paper.tex'), 'utf8')).replace(/(^|[^\\])%.*/g, '$1'),
  RIDERS = /\\newcommand\\riders\{([\s\S]*?)\\ignorespaces\}/.exec(SOURCE)[1],
  PAPER = SOURCE.replace(/\\riders\n/g, () => RIDERS),
  development = JSON.parse(await readFile(path.join(import.meta.dirname, 'development.json'), 'utf8')),
  protocol = await readProtocol(),
  later = await readAdded()

/** What every condition costs in points: the first of the three answers as in the development homes, or as asked for. */
const COST = {
  perfect: 0,
  scan: 0.2,
  'by place': 0.1,
  'own order': 1.1,
  'own order, later': 1.1,
  'blocks 20': 2,
  'blocks 5': 2.6,
  'blocks 5 soft': 2.4,
  'blocks 1': 4.1,
  shuffled: 5.1,
  'own order, filter': 1.1,
  'shuffled, filter': 0.5,
  'own order, known': 0.4,
  'shuffled, known': 2.6
}
const NEVER = ['own order, known', 'shuffled, known', 'own order, later'] // not driven in houses of others

/** A run as the study writes it, of a robot that never drove. */
const ran = (home, condition, points, why = 'edge') => ({
    home,
    brain: MAIN.brain,
    condition,
    seed: 1,
    share: 0.98 - points / 100,
    believed: 0.99,
    at: { 20: 0.7 - points / 100, 30: 0.9 - points / 100 },
    to90: 20,
    to99: null,
    missed: { out: 1, edge: 0.8, lanes: 0, never: 0, [why]: 0.8 + (40 * points) / 100 },
    reachable: 40,
    ofAll: 0.9 - points / 100,
    edges: 80,
    ate: 0.04,
    aligned: 0.03,
    turn: 0.01,
    perMetre: 0.02,
    turnPerMetre: 0.01,
    passToPass: 0.01,
    repeats: 0.9,
    memory: [0.01, 0.02, 0.01, 0, 0, 0],
    wallMean: -points / 400,
    walls: 0.01,
    crossTrack: 0.01,
    standing: 0.1,
    astray: condition === 'scan' || condition === 'perfect' ? null : 7,
    end: 'docked',
    minutes: 25,
    metres: 300,
    bumps: 0,
    again: 0,
    map: { nx: 100, ny: 80, svg: '<path d="M0 0L9 9z" class="clean"/>' }
  }),
  /** Runs in a number of homes, `gen:1` and so on, under these conditions. */
  runsOf = (kind, homes, costs, noise, N, why, before = 0) =>
    Array.from({ length: homes }, (_, k) =>
      Object.entries(costs).map(([id, points]) =>
        ran(`${kind}:${before + k + 1}`, id, points && points + noise * N(), why)
      )
    ).flat(),
  only = (costs, test) => Object.fromEntries(Object.entries(costs).filter(([id]) => test(id))),
  answers = (rows) => summary([rows], null, protocol.margins).data

/**
 * Results as the study writes them.
 * @param noise  how far homes differ, in points
 * @param bend   may change a run after it was made; it gets the run and the number of its home
 * @param before the number of the last home that the generator's homes leave out
 */
function invent(cost = {}, { noise = 0.2, houses = cost, homes = 12, why, bend = () => {}, before = 0 } = {}) {
  const N = normal(5),
    theirs = houses && only({ ...COST, ...houses }, (id) => !NEVER.includes(id)),
    rows = [
      ...runsOf('gen', homes, { ...COST, ...cost }, noise, N, why, before),
      ...(theirs ? runsOf('procthor', homes, theirs, noise, N, why) : [])
    ]
  for (const r of rows) bend(r, +r.home.split(':')[1])
  const data = answers(rows)
  return {
    results: {
      stamp: { kind: 'confirmatory', size: 'full', homes: null, code: sealOf(protocol), node: 'v22' },
      verdicts: verdicts(protocol.hypotheses, data.hypotheses),
      steps: { e2: data }
    },
    rows,
    waiting: [],
    crashed: []
  }
}

/** One of the added runs in the same homes. What it changes nothing about comes out as in the main run. */
function inventAdded(name, { rows: main }, cost = {}, bend = () => {}) {
  const N = normal(6),
    { stages, changes } = later.runs[name],
    rows = stages
      .flatMap(({ homes, conditions }) =>
        runsOf(
          homes.generator ? 'gen' : 'procthor',
          12,
          only({ ...COST, ...cost }, (id) => conditions.includes(id)),
          0.2,
          N
        )
      )
      .map((r) => (!changes.length && main.find((m) => m.home === r.home && m.condition === r.condition)) || r)
      .map((r) => structuredClone(r))
  for (const r of rows) bend(r, +r.home.split(':')[1])
  return ofRows(rows)
}

const ofRows = (rows) => ({ results: { steps: { e2: answers(rows) } }, rows, waiting: [], crashed: [] }),
  made = new WeakMap(),
  /** An added run in which everything comes out as in the main run: our robot's limits do nothing. */
  alike = (name, found) => {
    if (!made.has(found)) made.set(found, {})
    const { stages } = later.runs[name],
      asked = (r) =>
        stages.some((s) => !!s.homes.generator === r.home.startsWith('gen') && s.conditions.includes(r.condition))
    return (made.get(found)[name] ??= ofRows(found.rows.filter(asked)))
  },
  /** With both of the added runs that ask about these limits. */
  whole = (found, lifted = alike('push-limit', found)) => ({
    ...found,
    added: { 'push-limit': lifted, patient: alike('patient', found) }
  })

/** What stands in the paper once \when and \val are done. */
function told(text, { facts, vals }) {
  let out = ''
  for (let i = 0; i < text.length;) {
    const [, name, key] = /^\\(when|val)\{([^{}]*)\}/.exec(text.slice(i, i + 80)) ?? []
    if (!name) {
      out += text[i++]
      continue
    }
    i += name.length + key.length + 3
    if (name === 'val') {
      assert.ok(key in vals, `there is no number "${key}"`)
      out += vals[key]
      continue
    }
    let end = i,
      deep = 0
    do deep += { '{': 1, '}': -1 }[text[end++]] ?? 0
    while (deep)
    const [fact, answer] = key.split('=')
    if (facts[fact] === answer) out += told(text.slice(i + 1, end - 1), { facts, vals })
    i = end
  }
  return out
}
const paperOf = (found) => {
    const all = numbersOf(found, development, protocol, later),
      text = told(PAPER.slice(PAPER.indexOf('\\begin{document}')), all).replace(/\s+/g, ' ')
    return { ...all, text, abstract: /\\begin\{abstract\}(.*)\\end\{abstract\}/.exec(text)[1] }
  },
  sentence = (id) => paper.vals[`${id}.fails`],
  /** With shuffled errors the robot in one generated home gives up and leaves so many points more. */
  givingUp = (home, points) => ({
    bend: (r, k) => {
      if (r.condition !== 'shuffled' || k !== home || !r.home.startsWith('gen')) return
      r.share -= points / 100
      r.missed.never += 0.12 * r.reachable
    }
  }),
  /** Costs some homes `points` more under one condition; `kind` is where, 'gen' or 'procthor'. */
  dearer = (condition, points, which = () => true, kind = '') => ({
    bend: (r, k) => {
      if (r.condition === condition && which(k) && r.home.startsWith(kind)) r.share -= points / 100
    }
  }),
  holding = invent(),
  paper = paperOf(whole(holding))

test('the paper has a text for every answer, and asks for no other', () => {
  const asked = new Set([...PAPER.matchAll(/\\when\{([^}]*)\}/g)].map(([, key]) => key)),
    all = Object.entries(FACTS).flatMap(([fact, answers]) => answers.map((a) => `${fact}=${a}`)),
    // Nothing has to be said about these.
    silent = [
      'kind=confirmatory',
      'maps=missing',
      'firm=none',
      'point=none',
      'middle=most',
      'middle=none',
      'steady=all',
      'look=missing',
      'houses small=no',
      'houses middle=most',
      'houses middle=none',
      'houses steady=all',
      'houses steady=missing',
      'two=missing',
      'map small=no',
      'bumps=same',
      'filter small=no',
      'jumps=less',
      'filters=some',
      'little=missing',
      'harm=missing',
      'driven=missing',
      'fallen=none',
      'quoted=no',
      'H4=holds',
      'H4=other',
      'told=fine',
      'turns=none',
      'added=there',
      'due=none',
      'awaited=no',
      'broken=no',
      'beside=no',
      'back=no',
      'limit=missing',
      'limit small=no',
      'limit parts=missing',
      'limit less=missing',
      'limit rest=missing',
      'parting=no',
      'turning=no',
      'houses limit=missing',
      'houses limit small=no',
      'houses limit parts=missing',
      'patient=missing',
      'patience=missing',
      'patience small=no',
      'patience parts=missing',
      'patience less=missing',
      'tired own=no',
      'tired shuffled=no',
      'houses map=missing',
      'shared=missing',
      'late=none',
      'close=none',
      'H8 close=no',
      'H8h close=no',
      'H10 close=no',
      'rates=missing',
      'stages=all',
      'crashed=none',
      'pieces=none',
      'report=same'
    ]
  assert.deepEqual(
    [...asked].filter((key) => !all.includes(key)),
    []
  )
  assert.deepEqual(
    all.filter((key) => !asked.has(key)),
    silent
  )
  // One that stands down takes the space after it away, so two of them in a row would leave none. A clause that goes on with a comma
  // or the like needs none.
  assert.doesNotMatch(PAPER, /[.}]\\when\{[^{}]*\}\{(?![,;:])/)
  for (const [fact, answer] of Object.entries(paper.facts)) assert.ok(FACTS[fact].includes(answer), `${fact}=${answer}`)
})

test('the main claim stands in the abstract only if H8 holds, and never without the other two answers', () => {
  assert.equal(paper.facts.H8, 'holds')
  assert.match(paper.abstract, /So the order matters to a planner that believes every position/)
  assert.doesNotMatch(paper.text, /withdraw that claim|The main claim is withdrawn/)
  const outcomes = {
    reversed: invent({ shuffled: 0.3 }),
    equal: invent({ shuffled: 1.1 }),
    open: invent({ shuffled: 1.1, 'own order': 1.3 }, { noise: 3 })
  }
  for (const [name, found] of Object.entries(outcomes)) {
    const { facts, abstract, text } = paperOf(found)
    assert.equal(facts.H8, name)
    assert.match(abstract, /withdraw that claim/)
    assert.match(results(text), /Houses that others made do not support the claim either: there the difference is /)
    assert.doesNotMatch(text, /So the order matters to a planner/)
    assert.ok(text.includes(sentence('H8')), 'the sentence of the plan, word for word')
    assert.match(text, /The interval is \d+\.\d points wide/, 'and how wide the interval is')
    if (name === 'open') {
      assert.match(abstract, /points wide, reaches zero, which does not show that the order makes no difference/)
      assert.match(text, /wide and holds 0, which does not show that the order makes no difference/)
    }
  }
  for (const { abstract, vals } of [paper, ...Object.values(outcomes).map(paperOf)]) {
    for (const key of ['main.long', 'known.short', 'filter.short', 'houses.short'])
      assert.ok(abstract.includes(vals[key]), key)
    assert.match(abstract, /Everything is simulated\. No real robot has driven\./)
  }
})

test('the claim stands without a restriction only if the paper has found none', () => {
  const strong = /So the order matters to a planner that believes every position/,
    both = (found, fact, rider, inside = rider) => {
      const { facts, abstract, text } = paperOf(found),
        [name, answer] = fact.split('=')
      assert.equal(facts[name], answer)
      assert.equal(facts.firm, facts.H8 === 'holds' ? 'no' : 'none')
      assert.doesNotMatch(text, strong)
      assert.doesNotMatch(text, /does not settle how much floor/)
      assert.match(abstract, rider)
      assert.match(text.split('\\section{Discussion}')[1], inside)
      return facts
    },
    /** Whatever else it is, in the added runs it is the same: this one thing has to be enough. */
    alone = (found, ...more) => assert.equal(both(whole(found), ...more).awaited, 'no')
  assert.equal(paper.facts.firm, 'yes')
  assert.match(paper.abstract, strong)
  alone(invent({ shuffled: 1.6 }), 'point=under', /The difference is under a point\./)
  alone(
    invent(
      { shuffled: 0.3 },
      dearer('shuffled', 40, (k) => k % 3 === 0)
    ),
    'middle=few',
    /Fewer than two homes in three go the way of the mean: 4 of 12\./
  )
  alone(
    invent(
      { shuffled: 2 },
      dearer('shuffled', 20, (k) => k % 3 === 0)
    ),
    'middle=thin',
    /the median is less than half of it/
  )
  alone(invent({ 'blocks 5 soft': 1.3 }), 'jumps=most', /More than half .* comes from the jumps between them/)
  // The same on average, but only because of one home: that jumps are to blame is then not said, and not denied either.
  const jumps = invent(
    { 'blocks 5': 1.3, 'blocks 5 soft': 1.3 },
    dearer('blocks 5', 15, (k) => k === 3, 'gen')
  )
  alone(
    jumps,
    'jumps=maybe',
    /How much of what shuffled blocks cost comes from the jumps between them is not decided\./
  )
  assert.match(results(paperOf(jumps).text), /so jumps may be to blame for most of that\./)
  alone(
    invent({}, { bend: (r) => r.condition === 'shuffled' && (r.ate = 0.05) }),
    'size=unequal',
    /did not come out equally big/
  )
  const late = { bend: (r) => r.condition === 'shuffled' && (r.at[20] = 0.9) }
  alone(invent({}, late), 'strict=some', /does not stand in every stricter look/)
  alone(
    { ...holding, second: { close: ['H8h'], other: [] } },
    'H8h close=yes',
    /The verdict on these houses is too close to call\./,
    /The verdict on the ProcTHOR houses is too close to call\./
  )
  // One robot of twelve gives up and loses much: most homes still go the way of the mean, and it is not theirs.
  const gone = paperOf(whole(invent({}, givingUp(3, 20)))),
    rider = /Without the robots that gave up, the three are 3\.\d \([^)]*\), [^ ]+ \([^)]*\) and [^ ]+ \(/
  assert.deepEqual([gone.facts.steady, gone.facts.middle, gone.facts.strict], ['parts', 'most', 'all'])
  assert.equal(gone.facts.firm, 'no')
  assert.match(gone.abstract, rider)
  assert.match(
    gone.text,
    /Of the robots, 1 of 12 gave up with shuffled errors and none of 12 in own order\. .* so they move it by more than a point\./
  )
  assert.match(
    gone.text.split('\\section{Discussion}')[1],
    /Without the robots that gave up this difference is 3\.\d \([^)]*\)\./
  )
  const few = paperOf(whole(invent({}, givingUp(3, 1))))
  assert.deepEqual([few.facts.steady, few.facts.firm, paper.facts.steady], ['close', 'yes', 'all'])
  assert.match(few.text, /Without them the difference is 3\.\d \([^)]*\)\. /)
  // As long as nobody has seen what our robot's limits do to it, the claim says so.
  const RUNS = [[], ['push-limit'], ['patient']]
  for (const names of RUNS)
    both(
      { ...holding, added: Object.fromEntries(names.map((name) => [name, alike(name, holding)])) },
      'awaited=yes',
      /Whether the result hangs on our robot giving up, after 8 pushes through narrow places and 10 looks around, is asked by added runs that are not all reported here\./
    )
})

test('a small difference that is there for certain is not called none', () => {
  const small = paperOf(invent({ shuffled: 0.6 }))
  assert.deepEqual([small.facts.H8, small.facts.point], ['reversed', 'under'])
  assert.match(small.abstract, /They cost it less, and we withdraw that claim\. .*The difference is under a point\./)
  assert.doesNotMatch(small.text, /the two orders cost the same/)

  const map = paperOf(invent({ 'shuffled, known': 0.9 }))
  assert.deepEqual([map.facts.map, map.facts['map small']], ['more', 'yes'])
  const turned = paperOf(invent({ 'own order, known': 3, 'shuffled, known': 0.5 }))
  assert.equal(turned.facts.cut, 'turned')
  assert.match(turned.text, /knowing the size turns the difference round/)

  assert.match(paper.abstract, /Behind the filter shuffled errors cost less, by under a point\./)
  const filter = paperOf(invent({ 'shuffled, filter': 1.9 }))
  assert.match(filter.abstract, /Behind the filter shuffled errors cost more, by under a point\./)
})

test('what holds alone, but not after the correction, is not counted', () => {
  // A difference in one home of three is just enough for an interval above 0, and too little for the first of seven tests.
  const found = invent(
      { shuffled: 5.1, 'shuffled, filter': 1.1 },
      { houses: { shuffled: 1.1, 'shuffled, filter': 1.1 }, noise: 0.45, ...dearer('own order, filter', 0.45) }
    ),
    { facts, abstract, text } = paperOf(found),
    { verdict, interval } = found.results.verdicts.find((v) => v.id === 'H10')
  assert.ok(interval[0] > 0 && verdict !== 'holds', 'the example is made for this')
  assert.equal(facts.filter, 'alone')
  assert.match(abstract, /leaves out zero by itself, but not after correcting for seven tests/)
  assert.doesNotMatch(abstract, /under a point/, 'nothing that is not counted gets a size')
  assert.doesNotMatch(text, /\\textbf\{H10 holds/)
})

test('what restricts the claim is said beside it', () => {
  const elsewhere = paperOf(invent({}, { houses: { shuffled: 1.1 } }))
  assert.equal(elsewhere.facts.houses, 'equal')
  assert.equal(elsewhere.facts.firm, 'no')
  assert.match(elsewhere.abstract, /more, but with restrictions\. .*Houses that others made do not confirm it\./)
  assert.ok(elsewhere.text.includes(sentence('H8h')))

  const alone = paperOf(invent({}, { houses: null }))
  assert.match(alone.abstract, /Houses that others made have not been tried/)

  const uneven = paperOf(invent({}, { bend: (r) => r.condition === 'shuffled' && (r.ate = 0.05) }))
  assert.match(uneven.text, /This is \\textbf\{not at equal size\}: .* in 12 of 12 homes/)

  // Two homes in which everything goes wrong: the mean follows them, the median does not.
  const stray = paperOf(
    invent(
      {},
      dearer('shuffled', 40, (k) => k === 3 || k === 8, 'gen')
    )
  )
  assert.match(stray.abstract, /; the two part by 6\.\d points\)/)
})

test('every pair of answers from our homes and from those of others reads as one', () => {
  const COSTS = {
      holds: { shuffled: 5.1 },
      reversed: { shuffled: 0.3, 'own order': 4 },
      equal: { shuffled: 1.1 }
    },
    pairs = [
      ['holds', 'equal'],
      ['holds', 'reversed'],
      ['reversed', 'reversed'],
      ['reversed', 'holds'],
      ['equal', 'holds']
    ]
  for (const [ours, theirs] of pairs) {
    const { facts, vals, abstract, text } = paperOf(invent(COSTS[ours], { houses: COSTS[theirs] }))
    assert.deepEqual([facts.H8, facts.houses], [ours, theirs])
    assert.equal(/others made do not confirm it/.test(abstract), ours === 'holds' && theirs !== 'holds')
    assert.equal(/There shuffled errors cost the first robot less/.test(abstract), theirs === 'reversed')
    assert.equal(/All this holds for our homes only/.test(text), ours === 'holds' && theirs !== 'holds')
    // "This is said wherever H8 is said, with the interval": in the abstract, the results and the discussion.
    if (theirs !== 'holds')
      for (const part of [abstract, results(text).split('\\subsection{Could')[0], discussion(text)])
        assert.ok(part.includes(vals['houses.short']), `${ours}, ${theirs}`)
    assert.equal(/There the claim was not shown either\./.test(abstract), ours !== 'holds' && theirs !== 'holds')
    assert.equal(/does not come back through them/.test(text), ours !== 'holds' && theirs === 'holds')
    // No sentence may speak of a difference in the wrong direction as if it were the claim.
    if (ours !== 'holds') assert.doesNotMatch(text, /So much is the price|brings the wall back/)
  }
})

test('an explanation is given only for what came out', () => {
  assert.match(
    paper.text,
    /The floor along edges makes \d+\\,\\% of the difference in the generated homes and \d+\\,\\% in the ProcTHOR houses, and we read that part like this/
  )
  const lanes = paperOf(invent({}, { why: 'lanes' }))
  assert.equal(lanes.facts.where, 'lanes')
  assert.match(lanes.text, /lies between lanes, not along edges as in the development homes/)
  assert.doesNotMatch(lanes.text, /we read that part like this/)
  // The largest part points the other way: it does not make the difference, it makes it smaller.
  const against = paperOf(
    invent({}, { bend: (r) => r.condition === 'own order' && (r.missed.lanes += 0.08 * r.reachable) })
  )
  assert.match(against.vals['gap.lanes'], /^\$-\$8\.0 /)
  assert.deepEqual([against.facts.H8, against.facts.where], ['holds', 'edge'])
  assert.match(results(paper.text), /in points, [34]\.\d \(median [34]\.\d\) along edges/)
})

test('what speaks for the map as the cause is told, and what was not tried is not', () => {
  assert.equal(paper.facts.harm, 'missing')
  assert.doesNotMatch(paper.text, /drew its map from true positions/)
  const steering = (white, slow, made) => {
    const cost = { white: 10, slow: 2, 'white steering': white, 'slow steering': slow },
      found = invent(cost, made)
    found.results.steps.e1 = {
      cost: ['white', 'slow 60'].map((model, k) => ({
        brain: 'flatbot',
        model,
        sd: 0.03,
        map: 'true',
        missed: 1 + 2 * k
      }))
    }
    return paperOf(found)
  }
  const map = steering(4, 6)
  assert.equal(map.facts.harm, 'map')
  assert.match(map.text, /more than half of what errors cost that are new at every look comes by way of the map/)
  assert.match(map.text, /new at every look left out 1\.0\\pct\{\} of the floor and slow ones 3\.0\\pct/)
  assert.match(steering(8, 6).text, /So the map is not where most of the harm is done\./)
  // One home far out: most homes say so, and for the mean it is open.
  const few = steering(
    2,
    6,
    dearer('white steering', 30, (k) => k === 4)
  )
  assert.equal(few.facts.harm, 'maybe')
  assert.match(few.text, /So in 11 of 12 homes more than half .* For the mean this is not decided/)
  assert.doesNotMatch(few.text, /comes by way of the map|not where most of the harm/)
})

test('a test that fails is named in the text, not only in the table, and so is a home on which one hangs', () => {
  assert.doesNotMatch(paper.text, /does not hold\.|do not hold\.|Without one of them/)
  const found = invent({ scan: 3 }),
    said = [
      '  H9, ba hangs on gen:1002, 45.6 points. Without it 4.64 (3.10 to 10.43), median 2.53, homes: 59',
      '  H4 hangs on gen:1083, -27.0 points. Without it -0.01 (-0.08 to 0.05), homes: 119, AND THE ANSWER TURNS',
      '  H7, perfect hangs on procthor-val:7, -5.5 points. Without it 0.75, homes: 11, AND THE ANSWER TURNS'
    ].join('\n'),
    turns = oneHome(said)
  assert.deepEqual(turns, [
    { id: 'H4', home: 'seed 1083' },
    { id: 'H7', home: 'ProcTHOR house 7' }
  ])
  const failed = paperOf({ ...found, second: { close: [], other: [], turns } })
  assert.match(failed.text, /has every test\. [^.]*H4[^.]* do(es)? not hold\./)
  assert.match(
    failed.text,
    /the answer turns for H4 \(seed 1083\) and H7 \(ProcTHOR house 7\)\. The verdicts stay as they are\./
  )
  // Finding its place costs more than a point here. The other way to fail is that a robot told its place does far worse, and gives up.
  assert.deepEqual([failed.facts.H4, failed.facts.told], ['other', 'fine'])
  assert.doesNotMatch(failed.text, /fails on the far side|gave up after/)
  const stuck = invent(
      { scan: 0 },
      {
        homes: 40,
        bend: (r, k) => {
          if (r.condition !== 'perfect' || k !== 5 || !r.home.startsWith('gen')) return
          Object.assign(r, { end: 'stranded', minutes: 17, share: 0.44 })
          r.missed.never += 0.5 * r.reachable
        }
      }
    ),
    { home } = stuck.rows.find((r) => r.condition === 'perfect' && r.end === 'stranded'),
    seed = `seed ${home.slice(4)}`,
    far = paperOf({ ...stuck, second: { close: [], other: [], turns: [{ id: 'H4', home: seed }] } })
  assert.deepEqual([far.facts.H4, far.facts.told], ['far', 'gave'])
  assert.match(far.text, /fails on the far side: by its interval, finding its place cost at most \S+ points\./)
  assert.match(
    far.text,
    new RegExp(`In ${seed} a robot .* gave up after 17 minutes and left 56\\\\,\\\\% of the floor\\.`)
  )
})

test('robots that ran out of time are counted, and so are the homes that are left without them', () => {
  const late = paperOf(
    whole(
      invent(
        {},
        {
          bend: (r, k) => {
            if (r.condition !== 'shuffled' || k > 3 || !r.home.startsWith('procthor')) return
            Object.assign(r, { end: k < 3 ? 'time is up' : 'stranded', share: r.share - 0.3 })
          }
        }
      )
    )
  )
  assert.match(late.vals['late.shuffled, houses'], /^\d of \d$/)
  const [some, all] = late.vals['late.shuffled, houses'].split(' of ').map(Number),
    left = +/^\d+/.exec(late.vals['houses.left'])[0]
  assert.equal(some, all - 1)
  assert.equal(left + +/other (\d+)/.exec(late.vals['houses.out'])[1], 12)
  assert.match(late.text, /That leaves \d+ houses with \d+\\,m\$\^2\$ of floor on average; the other \d have/)
  assert.match(late.text, /This limit we have not changed, so we cannot say how big the differences are without it\./)
})

test('what the second simulator gave stands beside the limits, whichever way it came out', () => {
  assert.match(paper.text, /It has not been tried for this paper\./)
  const other = (verdict) => {
    const found = invent(),
      all = (mean) => ({ all: { homes: 12, mean, median: mean, interval: [mean - 2.4, mean + 0.7] } })
    found.results.steps.e4 = {
      conditions: ['perfect', 'white', 'scan'].map((condition, k) => ({ condition, ...all(0.2 + 0.4 * k) }))
    }
    found.results.verdicts = found.results.verdicts.map((v) =>
      v.id === 'H7' ? { ...v, verdict, value: 1, interval: [-1.4, 1.7], n: 12, chance: 0.1 } : v
    )
    return paperOf(found)
  }
  const fails = other('does not hold')
  assert.match(
    fails.text,
    /That check did not pass \(H7\)\. In 12 homes .* take these differences as the error of our simulator/
  )
  assert.match(fails.text, /by 0\.2 \(\$-\$2\.2 to 0\.9; median 0\.2\) points if it was told its place/)
  assert.match(other('holds').text, /That is within the 2 points to either side that we had allowed \(H7\)/)
})

test('what restricts the claim in the houses is said, too, and takes the plain sentence away', () => {
  const CASES = [
    [
      'houses small=yes',
      invent({}, { houses: { shuffled: 1.6 } }),
      /The first holds there, too, but is under a point\./,
      /In the ProcTHOR houses the first difference is under a point\./
    ],
    [
      'houses middle=few',
      invent({}, { houses: { shuffled: 0.3 }, ...dearer('shuffled', 40, (k) => k % 2 === 0, 'procthor') }),
      /Fewer than two in three of these houses go the way of the mean\./,
      /In the ProcTHOR houses fewer than two in three go the way of the mean\./
    ],
    [
      'houses middle=thin',
      invent({}, { houses: { shuffled: 2 }, ...dearer('shuffled', 20, (k) => k % 3 === 0, 'procthor') }),
      /Some houses make most of its mean\./,
      /In the ProcTHOR houses some make most of the mean\./
    ],
    [
      'houses steady=parts',
      invent(
        {},
        {
          bend: (r, k) => {
            if (r.condition !== 'shuffled' || k !== 3 || !r.home.startsWith('procthor')) return
            r.share -= 0.2
            r.missed.never += 0.12 * r.reachable
          }
        }
      ),
      /Without the robots that gave up it is [34]\.\d \([^)]*\)\./,
      /In the ProcTHOR houses, without the robots that gave up, it is [34]\.\d \([^)]*\)\./
    ]
  ]
  for (const [key, found, brief, long] of CASES) {
    const { facts, abstract, text } = paperOf(whole(found)),
      [name, answer] = key.split('=')
    assert.deepEqual([facts[name], facts.reach, facts.firm], [answer, 'both', 'no'], key)
    assert.match(abstract, brief)
    assert.match(discussion(text), long)
  }
  assert.deepEqual([paper.facts['houses middle'], paper.facts['houses steady']], ['most', 'all'])
  assert.doesNotMatch(results(paper.text), /Without them the difference/, 'nobody gave up')
})

/** What load() would find after a main run, without a single drive in it. */
function sealedRun() {
  const { plans, homes } = protocol,
    code = sealOf(protocol),
    [first, last] = homes.generator.main.match(/\d+/g).map(Number),
    names = Array.from({ length: last - first + 1 }, (_, k) => `gen:${first + k}`),
    file = (stage, step, job) => ({
      stage,
      step,
      job,
      code,
      kind: 'confirmatory',
      file: `${job.home}.json`,
      result: []
    })
  return {
    results: {
      stamp: { kind: 'confirmatory', size: 'full', homes: null, code },
      verdicts: [{ id: 'H8', n: names.length }],
      steps: Object.fromEntries(plans.full.map((s) => [s.step, {}]))
    },
    files: [
      ...names.map((home) => file(1, 'e2', { home, final: true })),
      file(2, 'e2', { home: `${homes.procthor.main}:4`, final: true })
    ],
    waiting: [],
    crashed: []
  }
}

test('only the sealed main run becomes the paper', () => {
  const tried = (change, ...more) => {
      const run = sealedRun()
      change(run)
      return doubts(run, protocol, ...more).join('\n')
    },
    stamp = (parts) => tried(({ results }) => Object.assign(results.stamp, parts))
  assert.equal(
    tried(() => {}),
    ''
  )
  assert.match(stamp({ kind: 'exploratory' }), /they are exploratory/)
  assert.match(stamp({ size: 'quick' }), /quick version/)
  assert.match(stamp({ homes: 'gen:7' }), /only gen:7/)
  assert.match(stamp({ code: '0a0637f8ea28658e' }), /code 0a0637f8ea28658e wrote them/)
  assert.match(stamp({ code: 'an older one', told: SEALS[0].code }), /more than the report has changed/)
  assert.match(
    tried(() => {}, ['src/slam.js']),
    /changed since the plan was sealed: src\/slam\.js/
  )
  // Files that a run of the development homes left, whatever results.json says.
  assert.match(
    tried(({ files }) => (files[3].kind = 'exploratory')),
    /do not come from a main run: gen:1004/
  )
  assert.match(
    tried(({ files }) => (files[3].job.final = false)),
    /do not come from a main run: gen:1004/
  )
  assert.match(
    tried(({ files }) => (files[3].job.home = 'gen:4')),
    /not those of the main run/
  )
  assert.match(
    tried(({ files }) => files.splice(5, 1)),
    /stage 1 has 59 homes/
  )
  assert.match(
    tried(({ results }) => (results.verdicts[0].n = 58)),
    /H8 counts 58 homes, and there are files of 60/
  )
  assert.equal(
    tried((run) => {
      run.crashed = ['gen:1007']
      run.results.verdicts[0].n = 59
    }),
    ''
  )
  assert.match(
    tried(({ results }) => delete results.steps.e0),
    /nothing about these stages: 0/
  )
  const waiting = (...stages) => tried((run) => (run.waiting = stages.map((stage) => ({ stage, name: '' }))))
  assert.equal(waiting(10, 11), '', 'the plan lets these fall away')
  assert.match(waiting(10), /may not be left out are not complete: 10/)
  assert.match(waiting(8, 9, 10, 11), /not complete: 8/)
})

test('another seal is refused, and a second one has to say what it changed', (t) => {
  assert.equal(
    sealOf(protocol),
    SEALS.at(-1).code,
    'the last seal that the paper names is the one in study/protocol.json'
  )
  const file = 'study/e2-order.js',
    old = protocol.frozen[file],
    second = { ...protocol, frozen: { ...protocol.frozen, [file]: 'f'.repeat(64) } },
    code = sealOf(second),
    run = sealedRun()
  assert.match(doubts(run, second).join(), /another seal than the paper/)
  const plan = { ...protocol, frozen: { ...protocol.frozen, 'study/protocol.json': 'e'.repeat(64) } }
  assert.match(doubts(run, plan).join(), /another seal than the paper/)

  // Only the report was wrong: the runs stay those of the first seal.
  const was = { [file]: old, ...SEALS[1]?.was },
    real = SEALS.splice(1, 1, { ...SEALS[0], code, was, why: 'a wrong sign in a table' })
  t.after(() => SEALS.splice(1, 1, ...real))
  Object.assign(run.results.stamp, { code: SEALS[0].code, told: code })
  assert.deepEqual(doubts(run, second), [])
  SEALS[1].was = {}
  assert.match(doubts(run, second).join(), /changed more files than it says/)
})

test('a second seal is named, and says which faults it has repaired', (t) => {
  const real = SEALS.splice(1)
  t.after(() => SEALS.splice(1, SEALS.length, ...real))
  assert.match(
    paperOf(holding).text,
    /found before any result was opened: wrong numbers of homes in notes, .* They touch no result/
  )
  SEALS.push({ ...SEALS[0], was: { 'study/e2-order.js': '' }, why: 'a wrong sign in a table', added: { patient: 'c' } })
  const { vals, text } = paperOf(holding)
  assert.equal(vals['seal.second was'], 'study/e2-order.js')
  assert.ok(!('seal.second added' in vals))
  assert.match(text, /repaired by the rule below: a wrong sign in a table\. This changed/)
  assert.match(text, /found before any result was opened, those named above\. They touch no result/)
})

test('results and the files of the homes have to belong together, for every condition', () => {
  const found = invent()
  for (const condition of ['shuffled', 'own order, known', 'blocks 20', 'shuffled, filter']) {
    const run = found.rows.find((r) => r.condition === condition)
    run.share -= 0.1
    assert.throws(
      () => numbersOf(found, development, protocol, later),
      /results\.json gives another answer to/,
      condition
    )
    run.share += 0.1
  }
})

test('a folder that is not a finished run is refused in plain words', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'paper-')),
    put = (name, text) => writeFile(path.join(folder, name), text)
  t.after(() => rm(folder, { recursive: true }))
  await assert.rejects(load(folder, protocol), /results\.json is missing\. Is this the folder/)
  await put('results.json', '{"stamp": {"size"')
  await assert.rejects(load(folder, protocol), /results\.json is cut off or damaged/)
  await put('results.json', '{"stamp": {"size": "full"}, "steps": {}}')
  await assert.rejects(load(folder, protocol), /no answer to the main question/)
  await put('results.json', '{"stamp": {"size": "full", "code": "a"}, "steps": {"e2": {"order": {}}}}')
  assert.equal((await load(folder, protocol)).waiting.length, protocol.plans.full.length)
  await mkdir(path.join(folder, '01-order'))
  await put('01-order/001-gen-1001.json', '{"kind": "conf')
  await assert.rejects(load(folder, protocol), /001-gen-1001\.json is cut off or damaged/)
})

test('half a stage is told by the main run not at all, and by a try as far as it is', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'paper-')),
    row = (home, stage) => ({ home, brain: 'flatbot', seed: 1, condition: 'perfect', stage }),
    put = async (stage, name, job, result) => {
      const dir = path.join(folder, `${String(stage).padStart(2, '0')}-${name}`)
      await mkdir(dir, { recursive: true })
      const file = path.join(dir, `${job.home ?? job.what}.json`.replace(':', '-'))
      await writeFile(file, JSON.stringify({ kind: 'confirmatory', code: 'a', job, result }))
    },
    tell = async (kind) => {
      const stamp = { size: 'three', kind, code: 'a' }
      await writeFile(path.join(folder, 'results.json'), JSON.stringify({ stamp, steps: { e2: { order: {} } } }))
      return load(folder, { ...protocol, plans: { three } })
    },
    e2 = { step: 'e2', brains: ['flatbot'], seeds: 1, conditions: ['perfect'], minutes: 90 },
    three = [
      { stage: 1, name: 'order', ...e2, homes: { generator: 3 } },
      { stage: 9, name: 'rates', ...e2, homes: { generator: 2 } },
      { stage: 0, name: 'answers', step: 'e0', rooms: ['a'], seeds: '1', lanes: 1, houses: 1 }
    ]
  t.after(() => rm(folder, { recursive: true }))
  for (const home of ['gen:1', 'gen:2', 'gen:3']) await put(1, 'order', { home }, [row(home, 1)])
  await put(9, 'rates', { home: 'gen:1' }, { crashed: 'twice' })
  for (const what of ['random', 'houses']) await put(0, 'answers', { what }, { crashed: 'twice' })
  const main = await tell('confirmatory'),
    homes = ({ rows }) => rows.map((r) => r.home)
  assert.deepEqual(
    main.waiting.map((s) => s.stage),
    [9, 0]
  )
  assert.deepEqual([homes(main), main.crashed, main.pieces], [['gen:1', 'gen:2', 'gen:3'], [], []])
  const tried = await tell('exploratory')
  assert.deepEqual([homes(tried), tried.crashed], [['gen:2', 'gen:3'], ['gen:1']])
  assert.deepEqual(tried.pieces.sort(), ['houses', 'random'], 'they have no home that could leave')
  // Once the stage is through, the home that crashed there leaves all of them, but not what the one look saw before that.
  await put(9, 'rates', { home: 'gen:2' }, [row('gen:2', 9)])
  const { rows, looked, crashed } = await tell('confirmatory')
  assert.deepEqual([crashed, rows.map((r) => `${r.home} ${r.stage}`)], [['gen:1'], ['gen:2 1', 'gen:3 1', 'gen:2 9']])
  assert.deepEqual(
    looked.map((r) => r.home),
    ['gen:1', 'gen:2', 'gen:3']
  )
  const { text } = paperOf({ ...holding, pieces: ['houses'] })
  assert.match(text, /These parts of a stage without homes crashed twice and are missing there: houses\./)
})

// ---------- the added runs ----------
const // The main hypothesis fails here: shuffled errors cost less.
  failing = invent({ shuffled: 0.3 }, { houses: {} }),
  /** The paper with one of the added runs or more: { 'push-limit': costs, patient: costs }. */
  withAdded = (found, runs) =>
    paperOf({
      ...found,
      added: Object.fromEntries(Object.entries(runs).map(([name, cost]) => [name, inventAdded(name, found, cost)]))
    }),
  ONLY = {
    limit: /The main claim was seen only in a robot that gives up after 8 pushes through narrow places\./,
    patience: /Shuffled errors cost more only in a robot that gives up\./
  },
  results = (text) => text.split('\\section{Results}')[1].split('\\section{Discussion}')[0],
  discussion = (text) => text.split('\\section{Discussion}')[1]

test('without the added runs the paper says in one sentence that they are announced', () => {
  const paper = paperOf(holding)
  assert.equal(paper.facts.added, 'none')
  assert.equal(paper.text.match(/These runs are announced and not reported yet\./g).length, 1)
  assert.match(paper.abstract, /The map that knows was not tried there\./)
  assert.match(results(paper.text), /The map that knows was not tried here, so of the three answers only two are known/)
  assert.doesNotMatch(paper.text, /The added runs|added run~\(iii\) and only described|\\addedtable/)
  assert.ok(!('added' in paper.tables))
  // What was found is told in any case, and so is why it is not a bug.
  for (const words of [
    '1 of 12 homes',
    '97\\,\\% of the floor',
    'seeds 401 to 420',
    '13.4 points on average',
    '5 of 40 robots'
  ])
    assert.ok(paper.text.includes(words), words)
  assert.match(
    paper.text,
    /We do not call what we found a bug.*counts a push when it is planned.*All this is a judgement/
  )
  assert.match(paper.text, /from 1\.3 to 90\.9, and above 0 in all/)
  assert.match(paper.text, /median 6\.1; the two part by 7\.3 points\)/, 'as the plan asks for')
  assert.match(
    paper.text,
    /clean 75\.8 and 69\.0\\pct\. With both limits raised in the five runs that lost most, and the others left as they were, the average was 9\.1/
  )
  assert.match(paper.text, /one home alone makes 4\.5 of the 13\.4 points/)
  assert.match(paper.text, /On 27 December 2026 we committed what three added runs are/)

  // One that could not be finished is named, with the reason.
  const before = ADDED.broken
  ADDED.broken = 'The patient robot could not be tried to the end, because it was too slow'
  const broken = paperOf({ ...holding, added: { 'push-limit': alike('push-limit', holding) } })
  ADDED.broken = before
  assert.match(
    broken.text,
    /Not reported yet: the patient robot; [^.]*\. The patient robot could not be tried to the end, because it was too slow\./
  )
  assert.match(broken.abstract, /added runs that are not all reported here/)
})

test('what was known of the main run when the runs were added is said, and what it asks for', () => {
  assert.equal(paper.facts.look, 'missing', 'the homes for development are not those of the look')
  assert.match(paper.text, /Of the main run we knew only that one figure\. The main run was in its second stage/)
  // Seeds 1001 to 1024, and in every sixth home the robot with shuffled errors loses much.
  const { facts, vals, text } = paperOf(
      invent({}, { homes: 24, before: 1000, ...dearer('shuffled', 30, (k) => k % 6 === 0, 'gen') })
    ),
    spread = +vals['look.spread']
  assert.equal(facts.look, 'there')
  assert.ok(spread > 10 && spread < 13, 'of the first twenty homes')
  assert.equal(vals['look.homes'], 120)
  assert.equal(vals['look.error'], (spread / Math.sqrt(120)).toFixed(1))
  assert.match(text, /It printed 1\d\.\d, so there are 120 homes, and the standard error to expect is about 1\.\d\./)
  assert.match(text, /It is 5 times that of the development homes/)
  // A home that crashed only after the look was one of the twenty.
  const found = invent({}, { homes: 24, before: 1000, ...dearer('shuffled', 30, (k) => k % 6 === 0, 'gen') }),
    rows = found.rows.filter((r) => r.home !== 'gen:1006'),
    data = answers(rows),
    late = paperOf({
      ...found,
      rows,
      looked: found.rows,
      crashed: ['gen:1006'],
      results: { ...found.results, verdicts: verdicts(protocol.hypotheses, data.hypotheses), steps: { e2: data } }
    })
  assert.equal(late.vals['look.spread'], vals['look.spread'])
})

test('without the first home there is no picture, and the paper does not speak of one', () => {
  const rows = holding.rows.map((r) => (r.condition === 'own order' ? { ...r, map: undefined } : r)),
    { facts, vals, text, figures } = paperOf({ ...holding, rows })
  assert.equal(facts.maps, 'missing')
  assert.ok(!('maps.home' in vals))
  assert.doesNotMatch(text, /fig:maps|\{maps\}/)
  assert.deepEqual(Object.keys(draw(figures)), ['chain', 'pairs'])
  assert.match(paper.text, /Fig\.~\\ref\{fig:maps\} shows one home\./)
})

test('the added robots stand beside the main one, whichever way they come out', () => {
  // What shuffled errors cost the robot without the limit on pushes, and the patient one; what the two have to say then.
  const CASES = [
    [holding, 5.1, 5.1, ['both', 'no', 'no'], ['both', 'no', 'no']],
    [holding, 3, 2.7, ['both', 'no', 'yes'], ['both', 'no', 'yes']],
    [holding, 1.7, 1.7, ['both', 'yes', 'yes'], ['both', 'yes', 'yes']],
    [holding, 0.8, 5.1, ['with', 'no', 'yes'], ['both', 'no', 'no']],
    [holding, 5.1, 0.8, ['both', 'no', 'no'], ['with', 'no', 'yes']],
    [holding, 0.8, 0.8, ['with', 'no', 'yes'], ['with', 'no', 'yes']],
    [failing, 5.1, 0.3, ['without', 'no', 'yes'], ['neither', 'no', 'no']],
    [failing, 0.3, 5.1, ['neither', 'no', 'no'], ['without', 'no', 'yes']]
  ]
  for (const [found, free, calm, limit, patience] of CASES) {
    const { facts, vals, tables, figures, text, abstract } = withAdded(found, {
        'push-limit': { shuffled: free },
        patient: { shuffled: calm }
      }),
      name = `${facts.H8}, ${free}, ${calm}`,
      ours = figures.pairs.slice(
        0,
        figures.pairs.findIndex((p) => p.title?.endsWith('ProcTHOR houses'))
      )
    assert.deepEqual([facts.limit, facts['limit small'], facts['limit parts']], limit, name)
    assert.deepEqual([facts.patience, facts['patience small'], facts['patience parts']], patience, name)
    assert.match(text, /Not reported yet: the map that knows in the ProcTHOR houses\./)
    assert.doesNotMatch(text, /announced and not reported/)

    for (const [key, [answer, small, parts], label] of [
      ['lifted', limit, 'no push limit'],
      ['patient', patience, 'patient']
    ]) {
      const rider = ONLY[key === 'lifted' ? 'limit' : 'patience']
      // The promise of added.json for the answer that hurts.
      for (const part of [abstract, discussion(text)]) assert.equal(rider.test(part), answer === 'with', name)
      // "If the two means part by more than 1 point, both stand wherever the size of H8 is given, in the abstract too."
      const said =
        key === 'lifted'
          ? " without our robot's limit of 8 pushes"
          : ' with no limit on pushes and 40 looks around instead of 10'
      assert.equal(abstract.includes(vals[`${key}.short`] + said), parts === 'yes', name)
      assert.equal(results(text).split(vals[`${key}.long`]).length - 1, parts === 'yes' ? 2 : 1, name)
      assert.equal(tables.three.includes(`${label} (added)`), parts === 'yes', name)
      assert.equal(
        tables.plan.split('\n')[0].includes(`Added, ${label}: ${vals[`${key}.short`]}`),
        parts === 'yes',
        name
      )
      assert.equal(
        tables.plan
          .split('\n')[0]
          .includes(key === 'lifted' ? 'Not seen without the limit on pushes.' : 'Not seen in the patient robot.'),
        answer === 'with',
        name
      )
      assert.equal(
        ours.some((p) => p.label === `${label} (added)`),
        parts === 'yes',
        name
      )
      if (small === 'yes')
        assert.match(
          abstract,
          key === 'lifted'
            ? /Without the limit on pushes that our robot has, the difference is under a point/
            : /In a robot that gives up late, the difference is under a point/
        )
    }
    // Only the main run decides H8.
    assert.equal(/\\textbf\{H8 holds:\}/.test(text), facts.H8 === 'holds', name)
    assert.equal(
      (text.match(/But the main run alone decides H8, and there it failed\./g) ?? []).length,
      [limit, patience].filter(([a]) => a === 'without').length
    )
    if (facts.H8 !== 'holds') assert.match(abstract, /withdraw that claim/)
    // And no word against the claim may stand beside the claim without limits.
    const against = [limit, patience].some(([a, small]) => a === 'with' || small === 'yes')
    assert.equal(facts.firm, facts.H8 !== 'holds' ? 'none' : against ? 'no' : 'yes', name)
    const riddle = limit[0] === 'with' && patience[0] === 'both'
    assert.equal(/Yet it was seen again in one that has no such limit/.test(abstract), riddle)
    assert.equal(
      /without the limit on pushes the claim was not seen, and with 40 looks around as well it was/.test(text),
      riddle
    )
    assert.equal(
      /\\textbf\{the main claim was seen only in a robot that gives up after 8 pushes\.\}/.test(text),
      limit[0] === 'with' && !riddle
    )
    assert.equal(/the direction does not hang on giving up this early/.test(text), patience[0] === 'both' && !riddle)
    // What an added run shows does not save a claim that has failed, and where it would, that is said beside it.
    const back = [limit, patience].some(([a]) => a === 'without')
    for (const part of [abstract, discussion(text)])
      assert.equal(/That does not bring the claim back: the main run alone decides\./.test(part), back, name)
    // How much it is, home by home, and what the limit does.
    assert.ok(results(text).includes(`Home by home, the main run less this one is ${vals['lifted.less']}`))
    assert.equal(facts['limit less'], { 5.1: found === holding ? 'equal' : 'less', 0.3: 'equal' }[free] ?? 'more', name)
    // The mark a stands where the means part by more than a point, and all pairs are there: three in either kind of homes, and one.
    assert.equal(tables.added.split('\n').length, 3 + 7)
    for (const line of tables.added.split('\n').filter((l) => !l.includes('multicolumn')))
      assert.equal(line.split(' & ').length, 9, 'a median beside every mean')
    assert.equal(/^believes\$\^\{a/m.test(tables.added), limit[2] === 'yes' || patience[2] === 'yes')
    for (const svg of Object.values(draw(figures))) assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
  }
})

test('one added run alone is told as well, and what is missing beside it', () => {
  const lifted = withAdded(holding, { 'push-limit': {} }),
    calm = withAdded(holding, { patient: { 'own order': 2, shuffled: 8 } })
  assert.match(lifted.text, /Not reported yet: the patient robot; the map that knows in the ProcTHOR houses\./)
  assert.doesNotMatch(lifted.text, /The patient robot\.\}/)
  assert.match(calm.text, /Not reported yet: the robot without the limit on pushes; the map that knows/)
  assert.doesNotMatch(calm.text, /No limit on pushes\.\}/)
  // "A patient robot may also do worse. Then that is said."
  const own = /In own order patience has its price/,
    shuffled = /With shuffled errors patience has its price/
  assert.match(calm.text, own)
  assert.match(calm.text, shuffled)
  // Worse in one of the two orders and better in the other: only the first is said to have a price.
  const mixed = withAdded(holding, { patient: { 'own order': 2, shuffled: 3 } })
  assert.deepEqual([mixed.facts['tired own'], mixed.facts['tired shuffled']], ['yes', 'no'])
  assert.match(mixed.text, own)
  assert.doesNotMatch(mixed.text, shuffled)
  assert.match(mixed.text, /less what this one left, is 2\.\d \([^)]*\) points with shuffled errors and \$-\$0\.\d \(/)
  for (const { text } of [lifted, calm]) {
    assert.equal(text.match(/\\addedtable/g).length, 1)
    assert.equal(text.match(/\\subsection\{The added runs\}/g).length, 1)
  }
  assert.match(
    calm.text,
    /\\emph\{The patient robot\.\} In the generated homes, every position believed, shuffled minus own/
  )
})

test('the map that knows in houses that others made is a description, once it has been tried there', () => {
  for (const [answer, cost, words] of [
    ['more', {}, /Here shuffled errors cost more\./],
    ['less', { 'own order, known': 4, 'shuffled, known': 1 }, /Here shuffled errors cost less\./],
    ['equal', { 'shuffled, known': 0.4 }, /Here the order makes no difference worth a point\./]
  ]) {
    const { facts, vals, text, abstract, figures, tables } = withAdded(holding, { 'houses-known': cost })
    assert.deepEqual([facts['houses map'], facts.shared, facts.limit], [answer, 'same', 'missing'])
    assert.ok(
      abstract.includes(`; with the map that knows, in a run outside the plan, it was ${vals['houses.known']}.`)
    )
    assert.match(results(text), words)
    assert.ok(text.includes('ran into something 0.0 times per run in own order'))
    assert.ok(text.includes(`the first less this one is ${vals['houses.cut']}`))
    assert.equal(vals['shared.n'], 48)
    assert.match(text, /The 48 runs that are in the main run, too, came out the same to the last digit\./)
    assert.doesNotMatch(text, /not tried (there|here|in ProcTHOR houses)/)
    assert.doesNotMatch(
      text,
      /\\addedtable|\\subsection\{The added runs\}/,
      'there would be nothing under that heading'
    )
    assert.ok(tables.plan.split('\\addlinespace')[1].includes(' & The same with the map that knows (added) & '))
    assert.ok(figures.pairs.some((p) => p.label === 'its map knows the size (added)'))
  }
  // Something else came out where nothing was changed: that comes before anything else.
  const added = {
      'houses-known': inventAdded(
        'houses-known',
        holding,
        {},
        (r, k) => k === 3 && r.condition === 'scan' && (r.bumps = 7)
      )
    },
    before = ADDED.unlike
  ADDED.unlike = 'Another version of Node made them'
  const { facts, text } = paperOf({ ...holding, added })
  ADDED.unlike = before
  assert.equal(facts.shared, 'unlike')
  assert.match(
    results(text),
    /^ *\\textbf\{Before anything else:\} 1 of 48 runs .* came out otherwise\. Another version of Node made them\./
  )
})

test('what the limit on pushes does in the houses, behind the filter and with the map that knows is said in words', () => {
  /** The paper if lifting the limit changes only this, in homes of this kind. */
  const lifting = (cost, kind, found = holding) =>
      paperOf(
        whole(
          found,
          inventAdded('push-limit', found, {}, (r) => {
            if (r.home.startsWith(kind) && r.condition in cost) r.share -= cost[r.condition] / 100
          })
        )
      ),
    LIMIT = /houses the first difference was seen only in a robot that gives up after 8 pushes\./
  assert.deepEqual(
    ['houses limit', 'houses limit small', 'houses limit parts', 'limit rest'].map(
      (key) => lifting({}, 'gen').facts[key]
    ),
    ['both', 'no', 'no', 'same']
  )
  const gone = lifting({ shuffled: -4.1 }, 'procthor')
  assert.deepEqual(
    [gone.facts.limit, gone.facts['houses limit'], gone.facts['houses limit parts']],
    ['both', 'with', 'yes']
  )
  assert.equal(gone.facts.firm, 'no')
  for (const part of [gone.abstract, discussion(gone.text)]) assert.match(part, LIMIT)
  assert.match(
    results(gone.text),
    /in these houses the difference was seen only in a robot that gives up after 8 pushes/
  )
  // Both numbers stand wherever the size of H8h is given.
  assert.ok(gone.abstract.includes(gone.vals['lifted.houses']))
  assert.equal(results(gone.text).split(gone.vals['lifted.houses']).length - 1, 2)
  assert.ok(
    gone.tables.plan.split('\\addlinespace')[1].includes(`Added, no push limit: ${gone.vals['lifted.houses']}`),
    'in the row of H8h'
  )
  // "The same is said of the ProcTHOR houses": in the table of the plan as well.
  assert.match(gone.tables.plan.split('\\addlinespace')[1], /Seen only in a robot that gives up after 8 pushes\./)
  assert.doesNotMatch(gone.tables.plan.split('\\addlinespace')[0], /Not seen/)
  assert.equal(gone.figures.pairs.filter((p) => p.label === 'no push limit (added)').length, 1)

  const small = lifting({ shuffled: -3.5 }, 'procthor')
  assert.deepEqual(
    [small.facts['houses limit'], small.facts['houses limit small'], small.facts.firm],
    ['both', 'yes', 'no']
  )
  for (const part of [small.abstract, discussion(small.text)])
    assert.match(part, /under a point without the limit on pushes/)

  const back = lifting({ shuffled: 4 }, 'procthor', invent({}, { houses: { shuffled: 1.1 } }))
  assert.equal(back.facts['houses limit'], 'without')
  assert.match(back.abstract, /That does not count: the main run alone decides\./)
  assert.match(results(back.text), /But the main run alone decides H8h, and there it failed\./)
  // And so do both numbers where it is said beside H8 that the houses do not confirm it.
  const neither = lifting({ shuffled: 4 }, 'procthor', invent({ shuffled: 1.1 }))
  assert.deepEqual([back.facts.reach, neither.facts.reach], ['ours', 'neither'])
  for (const { abstract, text, vals } of [back, neither])
    for (const part of [abstract, ...results(text).split('\\subsection{Could'), discussion(text)])
      for (const key of ['houses.short', 'lifted.houses']) assert.ok(part.includes(vals[key]), key)

  const turned = lifting({ 'shuffled, filter': 3 }, 'gen')
  assert.equal(turned.facts['limit rest'], 'others')
  assert.match(
    results(turned.text),
    /some come out otherwise, .*: behind the filter in generated homes, 2\.\d \(.*\) without the limit and \$-\$0\.\d \(.*\) with it\./
  )
  assert.match(turned.tables.added, /^filter\$\^\{a,b\}\$/m)
})

test('the table of the added runs says where a mean and its median part, and what does not come from the main run', () => {
  // Without the limit two homes of twelve lose 20 points less than in the main run: the mean of what is between them is not their middle.
  const found = invent(
      {},
      dearer('shuffled', 20, (k) => k === 3 || k === 8, 'gen')
    ),
    { tables, ...all } = withAdded(found, { 'push-limit': {}, 'houses-known': {} }),
    [, first] = tables.added.split('\n')
  assert.match(
    first,
    /^believes\$\^\{a\}\$ & 7\.\d\$\^\{c\}\$ & 4\.\d & 4\.\d & .* & 3\.\d\$\^\{c\}\$ & .* & \$?-?\$?0\.\d/
  )
  const [, knows] = /ProcTHOR houses[^]*?(map knows.*)/.exec(tables.added)
  assert.match(knows, /^map knows & 2\.\d\$\^\{d\}\$ & /)
  assert.equal(tables.added.match(/\{d\}/g).length, 1)
  const note = /\\newcommand\\addedtable\{([^]*?)\\end\{table\}\}/.exec(SOURCE)[1]
  assert.match(told(note, all), /Not from the main run, which does not try this map there/)
  assert.doesNotMatch(told(note, paper), /Not from the main run/)
})

test('a home that crashed in an added run is named, and one that crashed in the main run leaves both', () => {
  const run = inventAdded('push-limit', holding),
    gone = (rows, home) => rows.filter((r) => r.home !== home),
    rows = gone(run.rows, 'gen:4'),
    late = paperOf({
      ...holding,
      added: { 'push-limit': { ...run, rows, crashed: ['gen:4'], results: { steps: { e2: answers(rows) } } } }
    })
  assert.match(late.text, /crashed twice in an added run and are left out there: gen:4\./)
  assert.match(late.tables.added, /No limit on pushes, 11 generated homes/)
  // The home that lost most is gone from the added run alone: the means still do not part, because only homes that both have are compared.
  const far = invent(
      {},
      dearer('shuffled', 40, (k) => k === 4, 'gen')
    ),
    most = gone(alike('push-limit', far).rows, 'gen:4'),
    { facts, vals, tables } = paperOf({
      ...far,
      added: { 'push-limit': { ...ofRows(most), crashed: ['gen:4'] } }
    })
  assert.equal(facts['limit parts'], 'no')
  assert.equal(vals['lifted.less'].split(' ')[0], '0.0')
  assert.match(tables.added.split('\n')[1], /^believes & (\d\.\d) & \d\.\d & \1 & /)
  const main = gone(holding.rows, 'gen:5'),
    data = answers(main),
    both = paperOf({
      ...holding,
      rows: main,
      crashed: ['gen:5'],
      results: { ...holding.results, verdicts: verdicts(protocol.hypotheses, data.hypotheses), steps: { e2: data } },
      added: { 'push-limit': run }
    })
  assert.equal(both.facts.late, 'none')
  assert.match(both.tables.added, /No limit on pushes, 11 generated homes/)
})

test('an added run is refused if it is not what study/added.json says', () => {
  /** What loadAdded() would find once a run is through, without a single drive in it. */
  const main = sealedRun(),
    made = (name) => {
      const { stages } = later.runs[name],
        file = (home, { stage, brains, seeds, conditions, minutes }) => ({
          stage,
          kind: KIND,
          file: `${home}.json`,
          job: { home, brains, seeds, conditions, minutes },
          result: conditions.flatMap((condition) =>
            Array.from({ length: seeds }, (_, k) => ({ home, brain: brains[0], seed: k + 1, condition, share: 1 }))
          )
        }),
        files = stages.flatMap((s) => main.files.filter((f) => f.stage === s.stage).map((f) => file(f.job.home, s)))
      return {
        results: { stamp: { kind: KIND, homes: null, code: ADDED.code[name] } },
        waiting: [],
        crashed: [],
        files,
        rows: files.flatMap((f) => f.result)
      }
    },
    tried = (name, change = () => {}, rows = []) => {
      const run = made(name)
      change(run)
      return doubtsAdded(name, run, later.runs[name], { ...main, rows }).join('\n')
    }
  for (const name of Object.keys(later.runs)) assert.equal(tried(name), '', name)
  assert.match(
    tried('patient', ({ results: { stamp } }) => (stamp.kind = 'confirmatory')),
    /it is confirmatory, and not/
  )
  assert.match(
    tried('patient', ({ results: { stamp } }) => (stamp.homes = 'gen:1-10')),
    /only gen:1-10 was asked for/
  )
  // One added run in the place of another, or a robot that was changed further.
  assert.match(
    tried('patient', ({ results: { stamp } }) => (stamp.code = ADDED.code['push-limit'])),
    /and no others, is e2eb36de8b781b20/
  )
  SEALS.push({ ...SEALS[0], added: { patient: 'made again' } })
  const again = [
    tried('patient'),
    tried('patient', ({ results: { stamp } }) => (stamp.code = 'made again')),
    tried('push-limit', ({ results: { stamp } }) => (stamp.code = 'made again'))
  ]
  SEALS.pop()
  assert.deepEqual(again.slice(0, 2), ['', ''], 'of the first seal, or made again under the second')
  assert.match(again[2], /code made again made it/)
  assert.match(
    tried('patient', ({ results: { stamp } }) => (stamp.told = 'another')),
    /code another made it/
  )
  assert.match(
    tried('push-limit', (run) => (run.waiting = [{ stage: 2 }])),
    /stages are not complete: 2/
  )
  assert.match(
    tried('push-limit', ({ files }) => files[4].result.pop()),
    /runs are missing .* gen:1005\.json/
  )
  assert.match(
    tried('push-limit', ({ files }) => (files[4].result = files[5].result)),
    /runs are missing or not as .* gen:1005\.json/,
    'the runs of another home'
  )
  assert.match(
    tried('push-limit', ({ files }) => (files[4].result[1] = { ...files[4].result[1], condition: 'shuffled' })),
    /runs are missing or not as/
  )
  assert.match(
    tried('push-limit', ({ files }) => (files[4].job.minutes = 30)),
    /not as study\/added\.json has them/
  )
  assert.match(
    tried('push-limit', ({ files }) => (files[4].kind = 'confirmatory')),
    /not as study\/added\.json has them/
  )
  assert.match(
    tried('push-limit', ({ files }) => files.shift()),
    /its homes in stage 1 are not those of the main run/
  )
  assert.match(
    tried('push-limit', ({ files }) => (files[4].job.home = 'gen:4')),
    /its homes in stage 1 are not those/
  )
  assert.equal(
    tried('push-limit', ({ files }) => (files[4].result = { crashed: 'twice' })),
    '',
    'a crash is told and not refused'
  )
  // Where nothing was changed, the runs have to be those of the main run, or there has to be a word why not.
  const { rows } = made('houses-known'),
    other = rows.map((r) => ({ ...r, share: 0.5 }))
  assert.equal(tried('houses-known', undefined, rows), '')
  assert.match(tried('houses-known', undefined, other), /12 of 12 runs came out otherwise .* write why into ADDED/)
  assert.equal(tried('patient', undefined, other), '')
  ADDED.unlike = 'a reason'
  const explained = tried('houses-known', undefined, other)
  ADDED.unlike = ''
  assert.equal(explained, '')
})

test('a folder without a finished added run is refused in plain words', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'paper-'))
  t.after(() => rm(folder, { recursive: true }))
  await assert.rejects(
    loadAdded(path.join(folder, 'nowhere'), later),
    /none of the added runs with an answer\. It should hold push-limit or/
  )
  await mkdir(path.join(folder, 'patient-development'))
  await assert.rejects(
    loadAdded(folder, later),
    /none of the added runs/,
    'one on homes for development is no added run'
  )
  await mkdir(path.join(folder, 'patient'))
  await assert.rejects(loadAdded(folder, later), /none of the added runs with an answer/)
  await writeFile(path.join(folder, 'patient/results.json'), '{"stamp": {"code"')
  await assert.rejects(loadAdded(folder, later), /patient\/results\.json is cut off or damaged/)
  await writeFile(
    path.join(folder, 'patient/results.json'),
    '{"stamp": {"code": "a"}, "steps": {"e2": {"conditions": []}}}'
  )
  // The next one has begun and knows only the known answers: it is not there yet.
  await mkdir(path.join(folder, 'push-limit'))
  await writeFile(path.join(folder, 'push-limit/results.json'), '{"stamp": {"code": "b"}, "steps": {"e0": {}}}')
  const found = await loadAdded(folder, later)
  assert.deepEqual(Object.keys(found), ['patient'])
  assert.deepEqual(found.patient.waiting, [{ stage: 1, name: 'order' }])
})

test('the files of an added run and its results.json have to belong together', () => {
  const run = inventAdded('patient', holding)
  run.rows.find((r) => r.condition === 'shuffled').share -= 0.1
  assert.throws(() => paperOf({ ...holding, added: { patient: run } }), /another answer to "shuffled" \(patient, /)
})

test('what the paper promises and names is what study/added.json and the sealed code say', async (t) => {
  assert.equal(planOf(later), ADDED.plan, 'what is promised there has not changed since')
  // Under a second seal the same command gives them other names. The runs of the first one stay as they are.
  const { code, added = ADDED.code } = SEALS.at(-1),
    folder = await mkdtemp(path.join(tmpdir(), 'paper-'))
  t.after(() => rm(folder, { recursive: true }))
  for (const [name, run] of Object.entries(later.runs)) {
    const to = path.join(folder, name)
    assert.equal(await prepare(run, to), code)
    const say = "import('./study/protocol.js').then(async (m) => process.stdout.write((await m.state()).code))"
    assert.equal(spawnSync(process.execPath, ['-e', say], { cwd: to, encoding: 'utf8' }).stdout, added[name], name)
  }
})

/** What study/recheck.py prints about these verdicts; `luck` is how many of its forty tries say the same. */
const recheck = ({ stamp, verdicts: list }, luck = {}, end = 'Every verdict is the same') =>
  [
    `study/out/full: ${stamp.size}, ${stamp.kind}, code ${stamp.code}`,
    '   1 order: 120 files',
    '',
    '            verdict                                    mean   median           interval   chance homes  agree',
    ...list
      .filter((v) => v.interval)
      .flatMap(({ id, verdict, value, n }) => [
        `${id.padEnd(4)} theirs ${verdict.padEnd(42)}${value.toFixed(3).padStart(8)}              0.100 to 0.200   0.0012 ${n}`,
        `     ours   ${verdict.padEnd(42)}${value.toFixed(3).padStart(8)}    0.100     0.100 to 0.200   0.0009 ${n}  yes`,
        `     luck   ${`${luck[id] ?? 40} of 40 times this verdict`.padEnd(42)}                    0.139 and 0.146   0.0016`
      ]),
    '',
    '37 other rows of results.json. With their draws no figures differ',
    end
  ].join('\n')

test('a verdict that changes with the luck of the draws stays, and is called too close to call', () => {
  const { results: told } = holding
  assert.deepEqual(tooClose(recheck(told), told), { close: [], other: [] })
  assert.deepEqual(tooClose(recheck(told, { H10: 39, H8: 21 }), told).close, ['H8', 'H10'], 'be it once in forty')
  const list =
    'TOO CLOSE TO CALL: other draws give another verdict\n  H8h: theirs holds, ours does not hold, with their draws holds\n  No verdict differs otherwise'
  const second = tooClose(recheck(told, { H10: 39 }, list), told)
  assert.deepEqual(second, { close: ['H8h', 'H10'], other: ['H8h'] })
  const split = results(paperOf({ ...holding, second }).text)
  assert.match(
    split,
    /the same verdicts with the same draws of homes, and with its own to another one for H8h\. With other draws/
  )
  assert.match(split, /they are too close to call: H8h, H10\./)
  assert.doesNotMatch(split, /came to the same verdicts\./)

  assert.equal(paper.facts.again, 'missing')
  assert.match(paper.text, /The verdicts have not been calculated a second time yet\./)
  const calm = paperOf({ ...whole(holding), second: { close: [], other: [] } })
  assert.match(calm.text, /came to the same verdicts\./)
  assert.doesNotMatch(calm.text, /too close to call/)
  assert.equal(calm.facts.firm, 'yes')

  const close = paperOf({ ...whole(holding), second: { close: ['H8', 'H8h', 'H10', 'H4'], other: [] } })
  assert.match(close.text, /\\textbf\{H8 holds:\}/, 'the verdict by the plan stays')
  assert.match(results(close.text), /so they are too close to call: H8, H8h, H10, H4\./)
  for (const words of [
    /The verdict on the first robot is too close to call/,
    /That verdict is too close to call\./,
    /The verdict on these houses is too close to call\./
  ])
    assert.match(close.abstract, words)
  assert.match(discussion(close.text), /The verdict on the filter is too close to call\./)
  assert.equal(close.facts.firm, 'no')
  for (const line of close.tables.plan.split('\\addlinespace'))
    assert.equal(/Too close to call\./.test(line), /^\s*(H8|H8h|H10|H4) /.test(line), line)
})

test('a second calculation of something else, or one that does not agree, is refused', async () => {
  const { results: told } = holding,
    refused = (text, why) => assert.throws(() => tooClose(text, told), why)
  refused(recheck({ ...told, stamp: { ...told.stamp, code: 'another' } }), /is about another run/)
  refused('This main run has not ended. Nobody looks at it before that', /is about another run/)
  refused(recheck(told, {}, 'A VERDICT DIFFERS\n  H8'), /do not agree/)
  refused(
    recheck(told, {}, 'WRONG WITH THE FILES, 1 times\n    made by code 73ed, sealed is 2459'),
    /comes from a program beside another seal .* from a checkout of the first seal/
  )
  // Stages that the plan lets fall away are missing by its rule, others by mistake.
  const wrong = (...list) =>
      `  WRONG WITH THE FILES, ${list.length} times\n${list.map((s) => `    stage ${s}\n`).join('')}`,
    gone = (...stages) => wrong(...stages.map((s) => `${s} has no files`))
  assert.deepEqual(tooClose(recheck(told, {}, gone(10, 11)), told), { close: [], other: [] })
  refused(recheck(told, {}, gone(8, 9, 10, 11)), /do not agree/)
  refused(recheck(told, {}, wrong('3, missing: gen:1007', '11 has no files')), /do not agree/)
  refused(recheck(told).replace('no figures differ', '3 figures differ'), /do not agree/)
  refused(recheck(told).replace(/(theirs holds +)\d/, '$17'), /about H8 is not what results\.json says/)
  refused(recheck({ ...told, verdicts: [] }), /has no verdicts in it/)
  // The words that are looked for are still those of the program.
  const program = await readFile(path.join(import.meta.dirname, '../../study/recheck.py'), 'utf8')
  for (const words of [
    'times this verdict',
    "With their draws {len(wrong) or 'no'} figures differ",
    'TOO CLOSE TO CALL: other draws give another verdict',
    'A VERDICT DIFFERS',
    'WRONG WITH THE FILES',
    ' has no files',
    "made by code {' and '.join(sorted(codes))}, sealed is",
    '"theirs"',
    '"luck"',
    ', with their draws '
  ])
    assert.ok(program.includes(words), words)
})

test('if H9 fails, the paper says for which planners', () => {
  const white = (brain) => ({ white: brain === 'ba' ? 9 : 14, 'white, filter': brain === 'ba' ? 7 : 4 }),
    N = normal(8),
    rows = [
      ...holding.rows,
      ...['flatbot', 'snake', 'ba'].flatMap((brain) =>
        runsOf('gen', 12, { ...(brain === 'flatbot' ? {} : { perfect: 0 }), ...white(brain) }, 0.2, N).map((r) => ({
          ...r,
          brain
        }))
      )
    ],
    data = answers(rows),
    { tables } = paperOf({
      ...holding,
      rows,
      results: { ...holding.results, verdicts: verdicts(protocol.hypotheses, data.hypotheses), steps: { e2: data } }
    }),
    line = tables.plan.split('\\addlinespace').find((l) => l.trim().startsWith('H9'))
  assert.match(line, /Does not hold\..* One by one: flatbot yes, snake yes, BA\$\^\{\*\}\$ no\./)
})

test('where a mean and its median part by more than a point, the table of the plan says so for every hypothesis', () => {
  // In one home of six everything goes wrong, for the live robot as well.
  const far = invent(
      {},
      {
        bend: (r, k) =>
          k % 6 === 0 && ['scan', 'shuffled', 'shuffled, filter'].includes(r.condition) && (r.share -= 0.3)
      }
    ),
    { tables } = paperOf(far)
  for (const id of ['H8', 'H8h', 'H4', 'H10']) {
    const line = tables.plan.split('\\addlinespace').find((l) => l.trim().startsWith(`${id} `))
    assert.match(line, /Mean and median part by [45]\.\d points\./, id)
  }
  assert.doesNotMatch(paper.tables.plan, /Mean and median part/)
  // In the other tables a mark says it, for the losses themselves as well.
  assert.match(
    tables.three.split('\n')[0],
    /^believes every position & 1\.\d \(1\.\d\) & 1\d\.\d\$\^\{c\}\$ \(5\.\d\) & \d\.\d\$\^\{c\}\$ & /
  )
  assert.match(tables.strict, /\$\^\{c\}\$ & /)
  for (const name of ['three', 'strict', 'before']) assert.doesNotMatch(paper.tables[name], /\{c\}/, name)
})

test('the table of the plan has the other answers beside H8 and says where the cases against H6 stand', () => {
  const [first, second] = paper.tables.plan.split('\\addlinespace').map((row) => row.trim().split('\n')),
    cells = (line) => line.split(' & ').map((cell) => cell.trim())
  assert.deepEqual([first.length, second.length], [2, 2])
  assert.equal(cells(first[1])[1], 'The same with the map that knows')
  assert.ok(
    paper.vals['known.short'].startsWith(`${cells(first[1])[2]} (${cells(first[1])[3]}; median ${cells(first[1])[4]}`)
  )
  assert.equal(cells(second[1])[1], 'The same behind the filter')
  assert.ok(paper.vals['houses.filter'].startsWith(`${cells(second[1])[2]} (${cells(second[1])[3]};`))
  for (const [line] of [[first[1]], [second[1]]]) assert.match(line, / & -- & Described, not tested\. \\\\$/)

  const H6 = (value) => {
    const { hypotheses } = answers(holding.rows),
      list = verdicts(protocol.hypotheses, { ...hypotheses, H6: { value, holds: !value, n: 787 } }),
      { tables } = paperOf({ ...holding, results: { ...holding.results, verdicts: list } })
    return tables.plan.split('\\addlinespace').find((row) => row.trim().startsWith('H6'))
  }
  assert.match(H6(1), / & 1 case & .*The report of the run, results\.md, has every one\./)
  assert.match(H6(2), / & 2 cases & /)
  assert.doesNotMatch(H6(0), /results\.md/)
})

test('up to three homes have an interval without ends', () => {
  // With shuffled errors all but the robots of three homes give up.
  const { vals, text } = paperOf(
    invent({}, { bend: (r, k) => r.condition === 'shuffled' && k > 3 && (r.missed.never += 0.12 * r.reachable) })
  )
  assert.match(vals['main.steady'], /^[34]\.\d \(no ends; median [34]\.\d\)$/)
  assert.doesNotMatch(text, /Infinity|NaN|null/)
})

test('an interval that ends beside 0 shows on which side', () => {
  assert.deepEqual(
    [0.04, -0.004, 0, 0.3, 12].map((v) => digitsFor(v)),
    [2, 3, 1, 1, 1]
  )
})

test('macros and figures hold together', () => {
  assert.match(macros(paper), /^\\fact\{H8=holds\}$/m)
  for (const line of macros(paper).trim().split('\n'))
    assert.equal(line.split(/(?<!\\)\{/).length, line.split(/(?<!\\)\}/).length, line)
  for (const svg of Object.values(draw(paper.figures))) assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
})
