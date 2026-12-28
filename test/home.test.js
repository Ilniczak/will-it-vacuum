// The home worked out from a plan: where things can lie, what people call those places, and what a flat has to offer.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ITEMS } from '../src/humanoid/items.js'
import { examples, jobs } from '../src/humanoid/offer.js'
import { understand } from '../src/humanoid/speech.js'
import { TEXT } from '../src/humanoid/text.js'
import { FURNITURE } from '../src/plan/furniture.js'
import { generate } from '../src/plan/generate.js'
import { homeFrom } from '../src/plan/home.js'
import { check, expand } from '../src/plan/plan.js'
import { home, homeIn } from './humanoid.mjs'
import { plan, plans } from './worlds.js'

const SEEDS = [1, 2, 3, 5, 8, 13]
const flats = { ...Object.fromEntries(plans.map((id) => [id, home(id)])) }
for (const s of SEEDS) flats['random ' + s] = homeIn(generate(s))
const kinds = (h) => h.places.map((p) => p.kind)
const room = (w, d, furniture = []) => ({
  flatbot: 1,
  name: 'A room',
  rooms: [{ name: 'Room', rects: [[0, 0, w, d]] }],
  openings: [],
  furniture
})
const without = (...types) => {
  const p = structuredClone(plan('two-bedroom'))
  return { ...p, furniture: p.furniture.filter((f) => !types.includes(f.type)) }
}

for (const [id, h] of Object.entries(flats)) {
  test(`${id}: every spot is within reach from open floor`, () => {
    for (const s of [...Object.values(h.slots), ...Object.values(h.spots)]) {
      assert.ok(s.stand.d <= 0.93, `${s.id}: ${s.stand.d.toFixed(2)} m away`)
      assert.ok(h.clearance(s.stand.x, s.stand.y) >= 0.28, s.id)
      assert.ok(h.far(h.start.x, h.start.y, s.id) < 60, `${s.id}: a way there`)
    }
  })

  test(`${id}: things lie apart, on something as high as it says`, () => {
    for (const p of h.places) {
      p.slots.forEach(([x, y], i) => {
        // The robot's own map says so too; what stands on the floor is stamped into it a little higher.
        if (!p.r) assert.ok(Math.abs(h.height(x, y) - p.h) < 0.011, `${p.id}:${i} at ${p.h}, map ${h.height(x, y)}`)
        for (const [u, v] of p.slots.slice(i + 1)) assert.ok(Math.hypot(x - u, y - v) >= 0.2, `${p.id}:${i}`)
      })
    }
  })

  test(`${id}: every thing has a home of its own that suits it`, () => {
    const taken = Object.values(h.homeOf)
    assert.equal(new Set(taken).size, taken.length)
    for (const [k, slot] of Object.entries(h.homeOf)) {
      assert.ok(ITEMS[k] && h.slots[slot], `${k} at ${slot}`)
      assert.ok(h.accepts(h.slots[slot].place, k), `${k} on ${slot}`)
    }
  })

  test(`${id}: places have names of their own, and those names lead to them`, () => {
    for (const lang of ['en', 'pl']) {
      const names = h.places.map((p) => p[lang].at)
      assert.equal(new Set(names).size, names.length, names.join(', '))
      const t = TEXT[lang]
      for (const p of h.places) {
        const k = h.items.find((i) => h.accepts(p, i))
        if (!k || p.id === 'plant') continue
        const [goal] = understand(t.bring(k, p), h)
        assert.equal(goal?.place, p.id, t.bring(k, p))
      }
    }
  })

  test(`${id}: whatever the page offers makes sense here`, () => {
    for (const lang of ['en', 'pl']) {
      const t = TEXT[lang],
        offers = [...jobs(h, t).map((j) => j.say), ...examples(h, t)]
      assert.ok(offers.length > 1)
      for (const say of offers) {
        const goals = understand(say, h)
        assert.ok(goals.length, say)
        assert.ok(!goals.some((g) => ['unclear', 'nowhere', 'cannot'].includes(g.kind)), say)
      }
    }
  })
}

test('the sample flat offers everything', () => {
  const h = home()
  assert.equal(h.items.length, Object.keys(ITEMS).length)
  assert.deepEqual(
    jobs(h, TEXT.en).map((j) => j.id),
    ['tidy', 'set', 'wipe', 'water']
  )
  for (const k of ['counter', 'table', 'coffee', 'desk', 'bedside', 'sofa', 'dresser', 'basket', 'plant', 'floor'])
    assert.ok(kinds(h).includes(k), k)
})

test('two of a kind are told apart by their rooms', () => {
  const h = home(),
    sofas = h.places.filter((p) => p.kind === 'sofa')
  assert.equal(sofas.length, 2)
  assert.equal(understand('book to the sofa in the study', h)[0].place, sofas.find((p) => /study/.test(p.en.at)).id)
  assert.equal(understand('książkę na kanapę w salonie', h)[0].place, sofas.find((p) => /salon/.test(p.pl.at)).id)
  assert.equal(understand('book to the sofa', h)[0].place, sofas[0].id)
})

test('nothing stands in the sink, on the hob or under a cushion', () => {
  const h = home(),
    { tap } = h.spots
  assert.ok(tap.from > tap.h + 0.18, 'the can fits under the tap')
  for (const s of Object.values(h.slots)) assert.ok(Math.hypot(s.x - tap.x, s.y - tap.y) > 0.2, s.id)
})

test('a flat that lacks something offers less', () => {
  const offered = (p) => jobs(homeIn(p), TEXT.en).map((j) => j.id)
  assert.deepEqual(offered(without('plant')), ['tidy', 'set', 'wipe'])
  assert.deepEqual(offered(without('counter', 'washbasin')), ['tidy', 'set', 'wipe'])
  assert.ok(offered(without('diningTable')).includes('tidy'))
  assert.deepEqual(offered(without(...Object.keys(FURNITURE))), ['tidy'], 'only a ball and its basket')
  assert.deepEqual(offered(room(5, 4)), ['tidy'])
  assert.deepEqual(offered(room(1.2, 1.2)), [])
})

test('no floor to stand on means no home', () => {
  assert.equal(homeFrom(expand(check(room(0.7, 0.7)))), null)
  const crowded = Array.from({ length: 9 }, (_, i) => ({
    type: 'wardrobe',
    at: [0.5 + (i % 3), 0.5 + Math.floor(i / 3)]
  }))
  assert.equal(homeFrom(expand(check(room(3, 3, crowded)))), null)
})

test('a room of nothing but one piece of any furniture works', () => {
  for (const type of Object.keys(FURNITURE))
    assert.doesNotThrow(() => homeIn(room(3.6, 3.2, [{ type, at: [1.8, 1.2], rot: 0 }])), type)
})
