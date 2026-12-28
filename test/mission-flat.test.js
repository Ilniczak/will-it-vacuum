import test from 'node:test'
import assert from 'node:assert/strict'
import { Judge } from '../src/judge.js'
import { Robot, STEP } from '../src/robot.js'
import { Floor } from '../src/score.js'
import { robotOf } from '../src/spec.js'
import { ROBOT, worldFrom } from '../src/world.js'
import { emptyRoom } from '../study/worlds.js'
import { flat, plan, plans } from './worlds.js'

const LONG = 5400 // seconds: every flat here is done well before that
const run = (r, until = () => r.phase === 'done') => {
  while (!until() && r.time < LONG) r.step()
  return r
}

for (const [id, seed] of [...plans.map((id) => [id, 7]), ['two-bedroom', 21]])
  test(`${id}, seed ${seed}: maps, cleans, comes home and touches nothing`, () => {
    const w = flat(id),
      r = run(new Robot(w, { seed }))
    assert.equal(r.outcome, 'docked', `${r.phase} after ${Math.round(r.time / 60)} minutes`)
    assert.ok(Math.hypot(r.x - r.home.x, r.y - r.home.y) < 0.03, 'back in the dock')
    assert.equal(r.bumps, 0)
    assert.ok(r.progress > 0.97, `cleaned ${(r.progress * 100).toFixed(1)}%`)
    const way = r.travelled / (r.targetAll * 0.0025)
    assert.ok(way < 7.5, `${way.toFixed(1)} m for every square metre`)
    w.rooms.forEach((_, i) => assert.ok(r.roomProgress(i) > 0.9, `room ${i}: ${(r.roomProgress(i) * 100).toFixed(1)}%`))
    const t = r.time
    for (let i = 0; i < 40; i++) r.step()
    assert.equal(r.time, t, 'the clock stops with the work')
  })

test('nothing is left between two lanes, however wide the brush is', () => {
  for (const d of [25, 28, 34, 38, 42, 50]) {
    const world = emptyRoom(3, 4, robotOf(d, 9)),
      r = new Robot(world, { seed: 1 }),
      floor = new Floor(world, r.home)
    run(r, () => {
      floor.sweep(r.x, r.y)
      return r.phase === 'done'
    })
    const left = floor.causes().missed.lanes / (floor.all * 1e-4)
    assert.ok(left < 0.005 && floor.share > 0.98, `${d} cm: ${left} between lanes, ${floor.share} clean`)
  }
})

test('a gap that the report calls wide enough is wide enough', () => {
  // In the studio a coffee table and an armchair leave 46.2 cm, and this robot asks for 46.
  const world = flat('studio', robotOf(42, 10))
  for (const how of [{}, { sense: 'vacuum', locate: 'scan' }]) {
    const r = new Robot(world, { seed: 1, ...how }),
      judge = new Judge(r)
    run(r, () => {
      judge.look()
      return r.phase === 'done'
    })
    assert.equal(r.outcome, 'docked')
    assert.ok(judge.share > 0.96, `${judge.share} clean`)
  }
})

test('the same seed gives the same run', () => {
  const [a, b, c] = [3, 3, 4].map((seed) => {
    const r = new Robot(flat('studio'), { seed })
    return run(r, () => r.time > 120)
  })
  assert.deepEqual([a.x, a.y, a.th, a.travelled], [b.x, b.y, b.th, b.travelled])
  assert.notEqual(a.x, c.x)
})

test('goes where it is told, then carries on, also after work', () => {
  const w = flat(),
    r = new Robot(w)
  assert.equal(r.sendTo(r.x, r.y), false, 'still in the dock')
  run(r, () => r.phase === 'clean')
  const visit = (i, then) => {
    assert.ok(r.sendToRoom(i), `knows a way to room ${i}`)
    const { x, y } = r.errand,
      end = r.time + 180
    while (r.phase === 'errand' && r.time < end) {
      r.step()
      assert.ok(w.clearance(r.x, r.y) >= ROBOT.radius - 0.001)
    }
    assert.equal(r.phase, then)
    assert.ok(Math.hypot(r.x - x, r.y - y) < 0.3 && w.roomAt(x, y) === i, `is in room ${i}`)
  }
  for (let i = 0; i < w.rooms.length; i++) visit(i, 'clean')
  assert.equal(r.sendTo(-50, 1e9), false, 'there is no such place')
  run(r)
  assert.equal(r.outcome, 'docked')
  visit(0, 'return')
  assert.equal(r.outcome, null)
  assert.equal(run(r).outcome, 'docked')
  assert.equal(r.bumps, 0)
})

test('a dock it cannot get out of, or cannot get back to, is no reason to go on for ever', () => {
  const at = (dock, furniture = []) =>
      run(new Robot(worldFrom({ ...plan('studio'), furniture, dock: { heading: 0, ...dock } }))),
    wardrobe = (x) => ({ type: 'wardrobe', at: [x, 2], rot: 90, size: [2, 0.6] })
  for (const [what, r] of Object.entries({
    'wardrobe on top of it': at({ at: [1, 2] }, [wardrobe(1.2)]),
    'wardrobe in front of it': at({ at: [0.12, 2] }, [wardrobe(0.55)]),
    'facing the wall': at({ at: [0.12, 2], heading: 180 })
  })) {
    assert.deepEqual([r.phase, r.outcome, r.progress], ['done', 'stuck', 0], what)
    assert.ok([r.x, r.y, r.th, r.travelled].every(Number.isFinite), what)
  }
  // Out through a gap with less than 2 cm on either side, and back the same way.
  const side = (y) => ({ type: 'bookshelf', at: [0.7, y], size: [1.2, 0.3] }),
    tight = at({ at: [0.12, 2] }, [side(1.66), side(2.34)])
  assert.equal(tight.outcome, 'docked')
})

test('whoever has something in front and right behind gets off sideways', () => {
  const side = (y) => ({ type: 'bookshelf', at: [2, y], size: [1.2, 0.3] })
  for (const spare of [0, 0.004, 0.01]) {
    const gap = 2 * ROBOT.radius + spare,
      r = new Robot(worldFrom({ ...plan('studio'), furniture: [side(1.85 - gap / 2), side(2.15 + gap / 2)] }))
    Object.assign(r, { x: 2, y: 2, th: Math.PI / 2 }) // it knows its place, so it is where it believes it is
    while (!r.recoil) r._move(0.2, 0)
    const { x, bumps } = r
    while (r.recoil) r.step()
    assert.ok(Math.abs(r.x - x) > 0.02 && r.bumps - bumps < 4, `${r.x - x} m, ${r.bumps - bumps} bumps`)
  }
})

test('a step takes the time it says', () => {
  const r = new Robot(flat('studio'))
  for (let i = 0; i < 20; i++) r.step()
  assert.ok(Math.abs(r.time - 20 * STEP) < 1e-9)
  assert.equal(r.scans, 6, 'five looks around a second, and one before it starts')
})
