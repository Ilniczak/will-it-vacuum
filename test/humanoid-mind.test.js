// What the robot hears, plans and tells: speech, the shortest order of errands, and the to-do list.
import assert from 'node:assert/strict'
import test from 'node:test'
import { errands, order, plan as planFor } from '../src/humanoid/planner.js'
import { understand } from '../src/humanoid/speech.js'
import { Todo } from '../src/humanoid/todo.js'
import { generate } from '../src/plan/generate.js'
import { home, homeIn, robot } from './humanoid.mjs'
import { plan } from './worlds.js'

const say = (text, h = home()) =>
    understand(text, h).map((g) => [g.kind, g.item, g.place, g.what].filter(Boolean).join(' ')),
  SET = ['at mug table', 'at bowl table', 'at cup table', 'at dish table']

test('understands commands in English', () => {
  const cases = {
    'Tidy up': ['tidy'],
    'clean up the flat': ['tidy'],
    'set the table': SET,
    'Take the white mug to the desk': ['at cup desk'],
    'orange mug to the coffee table': ['at mug coffee'],
    'put the ball in the basket': ['at ball basket'],
    'put the book away': ['at book desk'],
    'take the book off the table': ['at book desk'],
    'mugs to the dresser': ['at mug dresser', 'at cup dresser'],
    'wipe the table and water the plant': ['wipe table', 'water'],
    'wipe the coffee table and the desk': ['wipe coffee', 'wipe desk'],
    'clear everything from the table': ['clear table'],
    'where is the remote?': ['find remote'],
    'go to the kitchen': ['go counter'],
    'bring the book to the bedroom, then water all plants': ['at book bedside', 'water'],
    'make a mess': ['mess'],
    stop: ['stop'],
    'bring me the remote': ['unclear remote'],
    'mug to the fridge': ['nowhere mug closed'],
    'make me a sandwich': [],
    'wash the car': ['nowhere mug other'],
    'clean the windows': ['nowhere mug other'],
    'tidy up this mess': ['tidy'],
    'make a mess and then tidy up': ['mess', 'tidy'],
    'wipe the tables': ['wipe table', 'wipe coffee'],
    'clear the coffee table and wipe it': ['clear coffee', 'wipe coffee'],
    'wipe the table by the window': ['wipe table'],
    'put the book back': ['at book desk'],
    'put the book back on the table': ['at book table'],
    'a cup to the desk': ['at mug desk'],
    'bring me some water': [],
    "I can't find the remote": ['find remote'],
    "don't wipe the table": ['cannot not'],
    'mop the floor': ['cannot floor'],
    'what a mess': [],
    '': []
  }
  for (const [text, want] of Object.entries(cases))
    assert.deepEqual(
      understand(text, home()).map((g) =>
        [g.kind, g.item || g.items?.[0] || (g.kind === 'nowhere' ? 'mug' : null), g.place, g.what]
          .filter(Boolean)
          .join(' ')
      ),
      want,
      text
    )
})

test('understands commands in Polish', () => {
  const cases = {
    'Posprzątaj mieszkanie': ['tidy'],
    'Nakryj do stołu': SET,
    'Podlej kwiaty i wytrzyj stół': ['water', 'wipe table'],
    'Przynieś książkę do sypialni': ['at book bedside'],
    'zanieś pilota na kanapę w salonie, a potem posprzątaj': ['at remote sofa', 'tidy'],
    'Zabierz wszystko ze stołu': ['clear table'],
    'posprzątaj ze stołu': ['clear table'],
    'Gdzie jest pilot?': ['find remote'],
    'idź do kuchni': ['go counter'],
    'odłóż książkę': ['at book desk'],
    'pomarańczowy kubek na stolik kawowy': ['at mug coffee'],
    'zanieś kubki na komodę': ['at mug dresser', 'at cup dresser'],
    'książkę i ściereczkę na biurko': ['at book desk', 'at cloth desk'],
    'zabierz wszystko ze stołu, wytrzyj stół i zanieś książkę do sypialni': [
      'clear table',
      'wipe table',
      'at book bedside'
    ],
    'umyj stół': ['wipe table'],
    'zrób bałagan': ['mess'],
    'posprzątaj ten bałagan': ['tidy'],
    'połóż pilota na szafce nocnej': ['at remote bedside'],
    'nie ruszaj książki': ['cannot not'],
    'nie wiem, gdzie jest pilot': ['find remote'],
    'odkurz podłogę': ['cannot floor'],
    stop: ['stop'],
    'zrób mi kanapkę': [],
    'opowiedz dowcip': []
  }
  for (const [text, want] of Object.entries(cases)) assert.deepEqual(say(text), want, text)
  assert.deepEqual(say('przynieś kubek'), ['unclear'])
})

test('says so when the flat lacks what the command names', () => {
  const bare = homeIn({
    flatbot: 1,
    name: 'x',
    rooms: [{ name: 'Room', rects: [[0, 0, 4, 4]] }],
    openings: [],
    furniture: []
  })
  assert.deepEqual(say('set the table', bare), ['cannot set'])
  assert.deepEqual(say('ball to the sofa', bare), ['nowhere sofa'])
  assert.deepEqual(say('go to the desk', bare), ['nowhere desk'])
  assert.deepEqual(say('piłkę na stolik nocny', bare), ['nowhere bedside'])
  const h = homeIn({
    ...plan('two-bedroom'),
    furniture: plan('two-bedroom').furniture.filter((f) => f.type !== 'nightstand')
  })
  assert.deepEqual(say('book to the bedside table', h), ['nowhere bedside'])
  assert.deepEqual(say('książkę na stolik nocny', h), ['nowhere bedside'])
  assert.deepEqual(say('book to the coffee table', h), ['at book coffee'])
})

// A straight walk through every allowed order, with the rules written out a second time.
function shortest(h, jobs, here) {
  const surface = (id) => h.slots[id]?.place.id ?? h.spots[id].place,
    from = (j) => (j.from ? j.steps[0].at : null)
  let best = Infinity
  const go = (p, x, y, last, walked) => {
    if (walked >= best) return
    if (p.every((v, i) => v === jobs[i].steps.length)) {
      best = walked
      return
    }
    const inHand = (i) => (jobs[i].from === null || p[i] > 0) && p[i] < jobs[i].steps.length,
      lies = (i) => jobs[i].from !== null && p[i] === 0
    jobs.forEach((j, k) => {
      const s = j.steps[p[k]]
      if (!s) return
      if (s.do === 'pick' && jobs.filter((_, i) => inHand(i)).length > 1) return
      if (s.do === 'wipe' && jobs.some((_, i) => i !== k && lies(i) && surface(from(jobs[i])) === surface(s.at))) return
      if (s.do === 'place') {
        if (jobs.some((_, i) => i !== k && lies(i) && from(jobs[i]) === s.at)) return
        const wet = jobs.some((q, i) =>
          q.steps.some((w, n) => n >= p[i] && w.do === 'wipe' && surface(w.at) === surface(s.at) && i !== k)
        )
        if (wet) return
      }
      const { stand } = h.at(s.at)
      go(
        p.map((v, i) => v + (i === k)),
        stand.x,
        stand.y,
        s.at,
        walked + (last === s.at ? 0 : h.far(x, y, s.at))
      )
    })
  }
  go(
    jobs.map(() => 0),
    here.x,
    here.y,
    null,
    0
  )
  return best
}
const walk = (h, steps, here) => {
  let sum = 0,
    { x, y } = here,
    last = null
  for (const s of steps) {
    if (s.at !== last) sum += h.far(x, y, s.at)
    ;({ x, y } = h.at(s.at).stand)
    last = s.at
  }
  return sum
}

test('the plan is the shortest one that keeps the rules', () => {
  let compared = 0
  for (const h of [home(), home('family'), home('loft'), homeIn(generate(4))])
    for (const seed of [1, 2, 3]) {
      const { where } = robot(h, seed),
        wipe = { kind: 'wipe', ...h.wiping() },
        pours = Object.keys(h.spots).filter((id) => id.startsWith('pour')),
        [a, b] = h.places.filter((p) => !p.r && p.slots.length > 1)
      for (const goals of [
        wipe.place && [wipe],
        pours.length && [
          { kind: 'water', left: pours.slice(0, 1) },
          { kind: 'at', item: 'book', place: a.id }
        ],
        [
          { kind: 'at', item: 'book', place: a.id },
          { kind: 'at', item: 'mug', place: b.id },
          { kind: 'at', item: 'remote', place: b.id }
        ],
        [{ kind: 'tidy' }]
      ]) {
        if (!goals) continue
        const { jobs } = errands({ home: h, goals, belief: where, hands: [null, null], full: false }),
          some = jobs.slice(0, 4),
          steps = order(h, some, h.start)
        if (!some.length) continue
        // Things left out of the comparison are simply not there: both sides look at the same errands.
        const best = shortest(h, some, h.start)
        if (steps === null) assert.equal(best, Infinity)
        else assert.ok(Math.abs(walk(h, steps, h.start) - best) < 1e-3, `${walk(h, steps, h.start)} against ${best}`)
        compared++
      }
    }
  assert.ok(compared > 35, `${compared} plans compared`)
})

test('the whole flat is planned in a moment', () => {
  const h = home(),
    goals = [{ kind: 'tidy' }, { kind: 'wipe', ...h.wiping() }, { kind: 'water', left: ['pour0'] }]
  let worst = 0
  for (const seed of [1, 2, 3, 4]) {
    const t = performance.now(),
      { steps, stuck } = planFor({
        home: h,
        goals,
        belief: robot(h, seed).where,
        hands: [null, null],
        full: false,
        here: h.start
      })
    worst = Math.max(worst, performance.now() - t)
    assert.ok(!stuck && steps.length > 8)
  }
  assert.ok(worst < 1500, `${worst.toFixed(0)} ms`)
})

test('the to-do list has a line for every errand and ticks it off', () => {
  const h = home(),
    r = robot(h, 3),
    todo = new Todo(h)
  todo.begin(false)
  r.command(understand('set the table and water the plants', h))
  r.step() // it thinks about the job on its first step
  const seen = new Set()
  let rows = todo.update(r)
  assert.ok(rows.length >= 5, `${rows.length} lines`)
  for (let i = 0; r.goals.length && i < 60 * 900; i++) {
    r.step()
    if (i % 12) continue
    rows = todo.update(r)
    assert.equal(new Set(rows.map((q) => q.key)).size, rows.length, 'no line twice')
    assert.ok(rows.filter((q) => q.state === 'now').length <= 1, 'one thing at a time')
    for (const q of rows) seen.add(q.state)
  }
  rows = todo.update(r)
  assert.ok(
    rows.every((q) => q.state === 'done'),
    rows.map((q) => `${q.key} ${q.state}`).join(', ')
  )
  assert.equal(todo.finished, rows.length)
  assert.ok(rows.some((q) => q.kind === 'water'))
  for (const s of ['now', 'held', 'wait', 'done']) assert.ok(seen.has(s), s)
})
