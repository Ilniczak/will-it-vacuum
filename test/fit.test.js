import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { judge } from '../src/editor/judge.js'
import { fit, shown } from '../src/fit.js'
import { distance } from '../src/grid.js'
import { compile } from '../src/plan/compile.js'
import { generate } from '../src/plan/generate.js'
import { robotOf } from '../src/spec.js'
import { Vacuum } from '../src/vacuum.js'
import { GridWorld } from '../src/world.js'

const drawn = (name) => JSON.parse(readFileSync(new URL(`../plans/${name}.json`, import.meta.url))),
  one = (furniture, more = {}) => ({
    name: 'One room',
    height: 2.6,
    rooms: [{ name: 'Living room', rects: [[0, 0, 5, 3]] }],
    openings: [],
    furniture,
    dock: { at: [0.12, 1.5], heading: 0 },
    ...more
  }),
  look = (plan, spec) => {
    const { flat, world, dock } = compile(plan, spec),
      w = new GridWorld(world, dock, spec)
    return fit(w, new Vacuum(w).home, flat)
  }

test('a wider robot never reaches more, also not when its radius falls between two squares', () => {
  for (const name of ['studio', 'loft']) {
    let last = Infinity
    for (const d of [30, 33, 34, 34.5, 35, 36, 37, 40]) {
      const { reached } = look(drawn(name), robotOf(d, 9.5))
      assert.ok(reached <= last, `${name}: ${d} cm reaches ${reached} m², more than ${last}`)
      last = reached
    }
  }
})

test('the robot in the simulation gets where the report says it gets', () => {
  for (const [name, plan] of [...['studio', 'loft'].map((n) => [n, drawn(n)]), ...[3, 7].map((k) => [k, generate(k)])])
    for (const d of [28, 34, 50, 76]) {
      const spec = robotOf(d, 9.5),
        { flat, world, dock } = compile(plan, spec),
        w = new GridWorld(world, dock, spec),
        { home } = new Vacuum(w),
        near = distance(w, w.reach(home.x, home.y), w.cell),
        { reached } = fit(w, home, flat)
      let own = 0
      for (let c = 0; c < w.n; c++) if (w.room[c] >= 0 && !w.solid[c] && near[c] <= spec.brush) own += w.cell ** 2
      assert.ok(Math.abs(own - reached) < 0.02 * reached + 0.5, `${name}, ${d} cm: ${own} and ${reached} square metres`)
    }
})

test('robots up to 80 cm are measured like all the others', () => {
  const between = (gap) => ({ type: 'bookshelf', rot: 90, size: [(3 - gap) / 2, 0.3] }),
    row = (gap) =>
      one([
        { ...between(gap), at: [2.5, (3 - gap) / 4] },
        { ...between(gap), at: [2.5, 3 - (3 - gap) / 4] }
      ])
  for (const d of [50, 60, 76, 80]) {
    const need = d / 100 + 0.04,
      { blocked } = look(row(need - 0.01), robotOf(d, 9))
    assert.equal(blocked.length, 1)
    assert.ok(Math.abs(blocked[0].gap - need + 0.01) < 1e-3, `${d} cm: a gap of ${blocked[0].gap}`)
    assert.deepEqual(look(row(need + 0.005), robotOf(d, 9)).blocked, [], `${d} cm gets through`)
  }
})

test('one narrow strip is one place, however long and crooked it is', () => {
  // Two cupboards across the room. Between them and the wall in front of them a strip of 37 to 43 cm, at an angle.
  for (let k = 0; k < 6; k++) {
    const rot = 88 + k * 0.7,
      { blocked } = look(
        one([
          { type: 'wardrobe', at: [3, 1.2], rot: 90, size: [2.28, 0.6] },
          { type: 'bookshelf', at: [4.2, 1.45], rot, size: [2.6, 1.3] }
        ]),
        robotOf(34, 9.5)
      )
    assert.ok(blocked.length <= 1, `turned to ${rot}: ${blocked.length} places`)
  }
})

test('a gap between the width of the robot and what it needs belongs to those who make it, not to the dock', () => {
  for (const gap of [0.345, 0.36, 0.375, 0.379]) {
    const { blocked, need } = look(
      one([{ type: 'wardrobe', at: [3, 0.06 + (2.88 - gap) / 2], rot: 90, size: [2.88 - gap, 0.6] }]),
      robotOf(34, 9.5)
    )
    assert.equal(blocked.length, 1)
    assert.ok(Math.abs(blocked[0].gap - gap) < 1.1e-4, `${gap}: ${blocked[0].gap}`)
    assert.deepEqual(blocked[0].things, [0, 'wall'])
    assert.ok(Math.hypot(blocked[0].at[0] - 3, blocked[0].at[1] - 2.94 + gap / 2) < 0.01)
    assert.ok(shown(blocked[0].gap) < need * 100)
  }
  const exact = one([{ type: 'wardrobe', at: [3, 1.31], rot: 90, size: [2.5, 0.6] }])
  assert.deepEqual(look(exact, robotOf(34, 9.5)).blocked, [], '38 cm are enough for one that needs 38')
})

test('both pages show the same number for the same gap', () => {
  for (const name of ['family', 'loft', 'studio', 'two-bedroom'])
    for (const d of [34, 45]) {
      const spec = robotOf(d, 9.5),
        front = look(drawn(name), spec).blocked.map((b) => shown(b.gap)),
        editor = judge(drawn(name), spec).findings.flatMap((f) => (f.kind === 'gap' ? [shown(f.gap)] : []))
      assert.deepEqual(editor, front, `${name}, ${d} cm`)
    }
})

test('a robot that cannot leave its dock is said to be stuck', () => {
  const niche = one([
    { type: 'dresser', at: [0.36, 0.95], size: [0.6, 0.8] },
    { type: 'dresser', at: [0.36, 2.05], size: [0.6, 0.8] }
  ])
  assert.equal(look(niche, robotOf(34, 9.5)).stuck, true, '30 cm between the two')
  assert.equal(look(niche, robotOf(28, 9.5)).stuck, false)
})

test('a tight place right in front of the dock is reported like any other', () => {
  // Out of its dock a robot may pass a little closer to things, but not that close.
  const plan = (x) =>
    one([0, 1].map((k) => ({ type: 'dresser', at: [x, k ? 2.31 : 0.69], rot: 90, size: [1.26, 0.1] })))
  for (const x of [0.6, 0.65, 0.7, 0.8, 1])
    for (const d of [38, 40, 42]) {
      const { stuck, blocked, reached } = look(plan(x), robotOf(d, 9.5)),
        about = `${d} cm, ${x} m from the wall`
      assert.equal(stuck, false, about)
      assert.ok(reached < 3, about)
      assert.deepEqual([shown(blocked[0].gap), blocked[0].things], [36, [0, 1]], about)
      assert.ok(blocked[0].area > 10, about)
      assert.ok(blocked[0].way >= blocked[0].gap - 1e-4, about)
    }
})

test('floor that furniture closes off is not passed over in silence', () => {
  // A cupboard and a shelf make a corner of the room into a box: 1.4 by 1.5 metres
  const plan = one([
      { type: 'bookshelf', at: [3.4, 0.81], rot: 90, size: [1.5, 0.2] },
      { type: 'bookshelf', at: [4.17, 1.66], size: [1.54, 0.2] }
    ]),
    { sealed, blocked, mask, open, reached } = look(plan, robotOf(34, 9.5))
  assert.deepEqual(blocked, [])
  assert.deepEqual(
    sealed.map((s) => s.room),
    [0]
  )
  assert.ok(sealed[0].area > 1.5 && sealed[0].area < open - reached)
  assert.ok(Math.abs(mask.reduce((a, b) => a + b, 0) * 4e-4 - sealed[0].area) < 1e-6)
  assert.deepEqual(
    judge(plan, robotOf(34, 9.5)).findings.map((f) => f.kind),
    ['sealed']
  )
  assert.deepEqual(look(one([]), robotOf(34, 9.5)).sealed, [])
})

test('of two gaps that are one place the wider one says how much is missing', () => {
  // In the loft two chairs leave 34.8 cm, and beside them there are 36 cm for a part of the floor behind.
  const [place] = look(drawn('loft'), robotOf(34, 9.5)).blocked
  assert.equal(shown(place.gap), 34)
  assert.ok(Math.abs(place.way - 0.36) < 1e-4, `${place.way}`)
})

test('a sofa without room under it, a robot too tall for a bed', () => {
  const plan = one([{ type: 'bed', at: [3, 1.5] }])
  assert.deepEqual(
    look(plan, robotOf(34, 9.5)).under.map((u) => [u.index, u.clearance]),
    [[0, 0.08]]
  )
  assert.deepEqual(look(plan, robotOf(34, 7.5)).under, [])
  assert.ok(look(plan, robotOf(34, 7.5)).reached > look(plan, robotOf(34, 9.5)).reached + 2)
})
