import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bodies, exits, room } from '../src/clearance.js'
import { fit } from '../src/fit.js'
import { distance } from '../src/grid.js'
import { compile } from '../src/plan/compile.js'
import { generate } from '../src/plan/generate.js'
import { heights, profile } from '../src/profile.js'
import { robotOf } from '../src/spec.js'
import { Vacuum } from '../src/vacuum.js'
import { GridWorld, MARGIN } from '../src/world.js'

const drawn = Object.fromEntries(
  ['family', 'loft', 'studio', 'two-bedroom'].map((n) => [
    n,
    JSON.parse(readFileSync(new URL(`../plans/${n}.json`, import.meta.url)))
  ])
)
const plans = { ...drawn, generated: generate(11, { study: true, rooms: 3 }) }

test('a wider or a taller robot never reaches more floor', () => {
  for (const [name, plan] of Object.entries(plans)) {
    const { area, levels } = profile(plan)
    for (let h = 0.05; h <= 0.2; h += 0.005)
      for (let d = 0.2; d < 0.6; d += 0.005) {
        assert.ok(area(d + 0.005, h) <= area(d, h) + 1e-9, `${name}: ${d} at ${h}`)
        assert.ok(area(d, h + 0.005) <= area(d, h) + 1e-9, `${name}: ${d} at ${h}, taller`)
      }
    // Square by square, not only in sum
    for (const [k, { size }] of levels.entries())
      if (k)
        assert.ok(
          size.every((v, c) => v <= levels[k - 1].size[c] + 0.0011),
          `${name}: level ${k}`
        )
  }
})

test('the profile says what fit() says about one robot, for every size', () => {
  for (const name of ['studio', 'two-bedroom']) {
    const plan = plans[name],
      { area } = profile(plan)
    for (const [d, h] of [
      [25, 9],
      [34, 9.5],
      [35, 9.5],
      [36, 10.5],
      [50, 7]
    ]) {
      const spec = robotOf(d, h),
        { flat, world, dock } = compile(plan, spec),
        w = new GridWorld(world, dock, spec),
        { reached } = fit(w, new Vacuum(w).home, flat)
      assert.ok(
        Math.abs(reached - area(d / 100, h / 100)) < 0.02,
        `${name}, ${d}x${h}: ${reached} and ${area(d / 100, h / 100)}`
      )
    }
  }
})

test('it agrees with a plain flood at every centimetre', () => {
  // The flood walks from square to square wherever the robot has room, so it misses a gap that a robot only passes between two squares
  // and up to 2 cm of floor along a wall. So it may not find more than there is, and with 2 cm of brush added not less than there is
  // for a robot 3 cm wider.
  const { flat, world, dock } = compile(drawn['two-bedroom']),
    { nx, ny, cell, roomOf } = world,
    { area } = profile(drawn['two-bedroom']),
    list = bodies(flat, 0.095, dock),
    clear = room(world, list),
    out = exits(world, list, dock)
  const flood = (d) => {
    const seen = new Uint8Array(nx * ny),
      queue = out.filter((e) => e.width >= d + 2 * MARGIN).map((e) => e.at)
    for (const c of queue) seen[c] = 1
    for (const c of queue)
      for (const o of [1, -1, nx, -nx])
        if (!seen[c + o] && clear[c + o] >= d / 2 + MARGIN) {
          seen[c + o] = 1
          queue.push(c + o)
        }
    const near = distance({ nx, ny, n: nx * ny }, seen, cell),
      within = (far) => near.reduce((s, v, c) => s + (v <= far && roomOf[c] >= 0 ? cell * cell : 0), 0),
      brush = Math.max(0.08, d / 2 - 0.02)
    return [within(brush), within(brush + 0.02)]
  }
  for (let d = 20; d <= 57; d++) {
    const [less, more] = flood(d / 100)
    assert.ok(less <= area(d / 100, 0.095) + 0.05, `${d} cm: ${less} and only ${area(d / 100, 0.095)}`)
    assert.ok(more >= area((d + 3) / 100, 0.095), `${d} cm: ${more}, and ${area((d + 3) / 100, 0.095)} for a wider one`)
  }
})

test('one door of 40 cm: robots up to 36 cm get through, and the step says so', () => {
  const plan = {
      name: 'Two rooms',
      height: 2.6,
      rooms: [0, 4].map((x) => ({ name: 'Room', rects: [[x, 0, x + 4, 3]] })),
      openings: [{ kind: 'door', at: [4, 1.5], w: 0.4 }],
      furniture: [],
      dock: { at: [0.12, 1.5], heading: 0 }
    },
    { area, levels } = profile(plan)
  assert.equal(levels.length, 1)
  assert.equal(levels[0].steps.length, 1)
  const [step] = levels[0].steps
  assert.deepEqual([step.gap, step.largest, step.things], [0.4, 0.36, ['wall', 'wall']])
  assert.ok(step.area > 10 && step.area < 11.5, `${step.area} m² behind it`)
  assert.ok(area(0.36, 0.095) - area(0.361, 0.095) > 10)
  assert.ok(area(0.35, 0.095) - area(0.36, 0.095) < 0.1 && area(0.361, 0.095) - area(0.4, 0.095) < 0.1)
})

test('heights: one more level for every space under a thing', () => {
  assert.deepEqual(
    heights({ furniture: [0.08, 0.12, 0.08, 0.5, 0].map((under) => ({ low: 'box', under })) }),
    [0.04, 0.08, 0.12]
  )
  const { area } = profile(drawn['two-bedroom'])
  assert.ok(area(0.34, 0.079) > area(0.34, 0.08) + 3, 'under the beds and the sofa a flat robot finds more')
})

test('fast enough to follow somebody who moves a cupboard', () => {
  profile(drawn['two-bedroom'])
  const t = process.cpuUsage()
  for (let k = 0; k < 3; k++) profile(drawn['two-bedroom'])
  const { user, system } = process.cpuUsage(t)
  assert.ok((user + system) / 3000 < 1200, `${Math.round((user + system) / 3000)} ms`) // about 120 ms on a free computer
})
