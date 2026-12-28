// The robot at work: every big job in the drawn flats and in some random ones, with a stopwatch on its body all the way.
import assert from 'node:assert/strict'
import test from 'node:test'
import { generate } from '../src/plan/generate.js'
import { at, faults, home, homeIn, robot, run } from './humanoid.mjs'

/** Say it, let the robot finish, and accept no fault of the body on the way. */
const does = (r, text) => {
  const w = run(r, text)
  assert.deepEqual(faults(r, w), [], text)
  return w
}
const happened = (w, kind) => w.events.some((e) => e.kind === kind),
  /** Everything is where it belongs; which spot of that place it stands on does not matter. */
  tidy = (r) => {
    for (const k of r.home.items) assert.equal(at(r, k), r.home.homeOf[k].split(':')[0], k)
  }

const FLATS = [
  ['two-bedroom', home(), 1],
  ['family', home('family'), 3],
  ['loft', home('loft'), 4],
  ['studio', home('studio'), 5],
  ['random 6', homeIn(generate(6)), 6],
  ['random 19', homeIn(generate(19)), 7]
]
for (const [name, h, seed] of FLATS)
  test(`every big job in ${name}, scatter ${seed}`, () => {
    const r = robot(h, seed)
    let w = does(r, 'nakryj do stołu')
    if (h.seats) for (const [k, i] of Object.entries(h.seats.slots)) assert.equal(r.where[k], `${h.seats.place}:${i}`)
    else assert.equal(w.bad[0].kind, 'cannot')

    const { place, left } = h.wiping()
    w = does(r, 'wipe the table')
    if (left.length && h.homeOf.cloth) {
      assert.ok(happened(w, 'wiped'))
      const near = left.map((id) => h.spots[id])
      for (const c of r.crumbs)
        if (near.some((s) => Math.hypot(c.x - s.x, c.y - s.y) < 0.21)) assert.ok(c.gone, 'no crumbs left')
      const own = h.items.filter((k) => h.homeOf[k].startsWith(place + ':'))
      for (const k of h.items) if (at(r, k) === place) assert.ok(own.includes(k), `${k} was in the way of the cloth`)
    } else assert.equal(w.bad[0].kind, 'cannot')

    w = does(r, 'podlej rośliny')
    if (h.spots.pour0 && h.homeOf.can) {
      assert.equal(w.events.filter((e) => e.kind === 'watered').length, 1)
      assert.equal(at(r, 'can'), 'plant')
    } else assert.equal(w.bad[0].kind, 'cannot')

    const [a, b] = h.places.filter((p) => !p.r)
    w = does(r, [
      { kind: 'at', item: 'book', place: b.id },
      { kind: 'at', item: 'remote', place: a.id }
    ])
    const full = w.events.filter((e) => e.kind === 'full').map((e) => e.item) // a small counter, and it says so
    for (const [k, p] of [
      ['book', b],
      ['remote', a]
    ])
      if (h.homeOf[k] && !full.includes(k)) assert.equal(at(r, k), p.id)
    assert.ok(full.length < 2)

    r.mess() // it does not know, so it has to go and look before it calls the flat tidy
    does(r, 'tidy up')
    tidy(r)
  })

test('wiping several surfaces goes together with everything else', () => {
  for (const [h, seed] of [
    [home(), 4],
    [home('family'), 1],
    [home('studio'), 1],
    [homeIn(generate(3)), 2]
  ]) {
    const r = robot(h, seed),
      wiped = (w) => w.events.filter((e) => e.kind === 'wiped').map((e) => e.place),
      all = h.places.filter((p) => h.wiping(p.id).left.length).map((p) => p.id)
    assert.deepEqual(wiped(does(r, 'wipe everything and set the table')).sort(), all.sort())
    for (const [k, i] of Object.entries(h.seats.slots)) assert.equal(r.where[k], `${h.seats.place}:${i}`)
    r.mess()
    assert.deepEqual(wiped(does(r, 'wipe everything and tidy up')).sort(), all.sort())
    tidy(r)
  }
})

test('makes room when something lies just where another thing has to go', () => {
  const h = home(),
    r = robot(h, 1),
    [slot] = Object.values(h.seats.slots).map((i) => `${h.seats.place}:${i}`)
  r.where.remote = slot
  r._lay()
  does(r, 'set the table')
  assert.notEqual(r.where.remote, slot)
  assert.ok(Object.values(r.where).includes(slot))
})

test('knows only what it has seen, and notices when something was moved', () => {
  const r = robot(home(), 8),
    known = Object.values(r.belief).filter(Boolean).length
  assert.ok(known < 9, 'some things are out of sight at first')
  does(r, 'tidy up')
  assert.deepEqual(r.belief, r.where)
  const before = { ...r.belief }
  r.mess()
  assert.deepEqual(r.belief, before, 'it cannot know about the mess yet')
  const w = does(r, 'bring the book to the dresser')
  assert.equal(at(r, 'book'), 'dresser')
  assert.ok(happened(w, 'gone') || happened(w, 'seen'))
})

test('a mess in the middle of a job does not confuse it', () => {
  const r = robot(home(), 4)
  r.command([{ kind: 'tidy' }])
  while (!r.hands.some((h) => h.item)) r.step()
  r.mess()
  assert.ok(
    r.hands.some((h) => h.item),
    'what it holds stays in its hand'
  )
  does(r, [])
  tidy(r)
})

test('a new command in the middle of a job is taken up without dropping anything', () => {
  const r = robot(home(), 5)
  r.command([{ kind: 'tidy' }])
  while (!r.hands.some((h) => h.item)) r.step()
  for (let i = 0; i < 90; i++) r.step()
  const w = does(r, 'podlej roślinę')
  assert.ok(happened(w, 'watered'))
  tidy(r)
})

test('one step away from a thing it does not turn back for something else it sees', () => {
  const h = home(),
    r = robot(h, 5)
  let news = 0
  r.command([{ kind: 'tidy' }])
  while (r.goals.length) {
    r.step()
    if (r.doing?.do !== 'pick' || !(r.left < 0.8)) continue
    const step = r.doing
    for (const k of h.items) if (k !== step.item) r.belief[k] = null // all news from here on
    r.events = []
    while (!r.hands.some((o) => o.item === step.item)) {
      r.step()
      assert.equal(r.doing, step)
    }
    news += r.events.filter((e) => e.kind === 'seen').length
  }
  assert.ok(news, 'there was something to see')
})

test('stop puts away what is in the hands and nothing else', () => {
  const r = robot(home(), 5)
  r.command([{ kind: 'tidy' }])
  while (!r.hands.some((h) => h.item)) r.step()
  does(r, 'stop')
  assert.ok(r.hands.every((h) => !h.item))
  assert.ok(home().items.some((k) => at(r, k) !== home().homeOf[k].split(':')[0]))
})

test('walks to a point and refuses what does not fit', () => {
  const h = home(),
    r = robot(h, 2),
    { x, y } = h.slots['sofa:0'].stand,
    spot = h.spotNear(x + 0.02, y)
  does(r, [{ kind: 'go', ...spot }])
  assert.ok(Math.hypot(r.x - spot.x, r.y - spot.y) < 0.1, 'it got there')
  assert.equal(run(r, 'can to the desk').bad.length, 0)
  assert.equal(at(r, 'can'), 'desk')
  assert.equal(h.spotNear(-50, 0), null, 'there is no floor out there')
  assert.equal(run(r, 'mug to the basket').bad[0].kind, 'unfit')
})
