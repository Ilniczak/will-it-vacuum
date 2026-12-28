// The matcher by itself: does it find its place from a bad guess, does it know when it cannot, and what does it make of its wheels?
import test from 'node:test'
import assert from 'node:assert/strict'
import { Grid } from '../src/grid.js'
import { generate } from '../src/plan/generate.js'
import { Finder } from '../src/slam.js'
import { RAYS, Vacuum, carry, random, truthOf, wrap } from '../src/vacuum.js'
import { worldFrom } from '../src/world.js'
import { flat } from './worlds.js'

const DEG = Math.PI / 180,
  SURE = [0.1 ** 2, 0, 0, 0.1 ** 2, 0, (6 * DEG) ** 2] // a guess this bad makes it search 30 cm and 17 degrees around

/** What a robot that was carried to a place sees from there, together with a guess of the place that is off. */
function look(robot, [x, y, th], [dx, dy, dth] = [0, 0, 0]) {
  carry(robot, { x, y, th })
  robot._measure()
  const { scan, scanAngle, beams, trust, grain, slip, track } = robot,
    at = { x: x + dx, y: y + dy, th: wrap(th + dth) }
  return { ...at, wheeled: at, scan, scanAngle, beams, trust, grain, slip, track }
}

/** Places to stand in a flat, by luck. */
function places(world, n, rnd) {
  const { home } = new Vacuum(world),
    open = world.reach(home.x, home.y),
    all = [...open.keys()].filter((c) => open[c])
  return Array.from({ length: n }, () => {
    const c = all[Math.floor(rnd() * all.length)]
    return [
      world.x0 + ((c % world.nx) + 0.5) * world.cell,
      world.y0 + (Math.floor(c / world.nx) + 0.5) * world.cell,
      rnd() * 2 * Math.PI
    ]
  })
}

test('from 30 cm and 15 degrees off it finds its place to 5 cm and 1 degree', (t) => {
  const rnd = random(5),
    off = [],
    turned = []
  let good = 0,
    ms = 0
  for (let seed = 1; seed <= 8; seed++) {
    const world = worldFrom(generate(seed)),
      robot = new Vacuum(world, { seed, sense: 'vacuum', locate: 'wheels' }),
      finder = new Finder(robot.g)
    // A map from looks at places it knows, then looks from others.
    for (const at of places(world, 120, rnd)) {
      const seen = look(robot, at)
      finder.learn([seen.x, seen.y, seen.th + seen.scanAngle], seen.beams, seen.scan, seen.trust, seen.grain)
    }
    for (const at of places(world, 60, rnd)) {
      const a = rnd() * 2 * Math.PI,
        seen = look(robot, at, [0.3 * Math.cos(a), 0.3 * Math.sin(a), (rnd() < 0.5 ? -15 : 15) * DEG])
      Object.assign(finder, { wheels: seen.wheeled, cov: SURE, last: seen })
      const start = performance.now(),
        ok = finder.find(seen)
      ms += performance.now() - start
      const d = Math.hypot(finder.at.x - at[0], finder.at.y - at[1]),
        b = Math.abs(wrap(finder.at.th - at[2]))
      off.push(d)
      turned.push(b)
      if (ok && d < 0.05 && b < DEG) good++
    }
  }
  const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1]
  t.diagnostic(
    `${good} of ${off.length}, half of them within ${(middle(off) * 1000).toFixed(0)} mm and ${(middle(turned) / DEG).toFixed(2)} degrees, ${(ms / off.length).toFixed(1)} ms each`
  )
  assert.ok(good >= 0.98 * off.length, `${good} of ${off.length}`)
})

test('along a bare corridor it goes by its wheels, and says that it is less sure there', () => {
  // Two walls 1.2 m apart, much longer than the laser reaches.
  const ray = (x, y, a, most) => {
      const s = Math.sin(a),
        r = s > 0 ? (0.6 - y) / s : s < 0 ? (-0.6 - y) / s : Infinity
      return Math.min(most, r)
    },
    world = {
      bounds: [-1, -1, 21, 1],
      nx: 1,
      ny: 1,
      n: 1,
      cell: 1,
      dock: { at: [-0.4, 0], size: [0.3, 0.1], heading: 0 },
      spec: { radius: 0.17, brush: 0.15 },
      rooms: [],
      solid: new Uint8Array(1),
      reach: () => new Uint8Array([1]),
      roomAt: () => -1,
      _c: () => 0,
      clearance: () => 1,
      ray
    },
    robot = new Vacuum(world, { seed: 3, sense: 'vacuum', locate: 'scan' })
  robot.map = { learn() {} }
  carry(robot, { x: 6.5, y: 0, th: 0 })
  Object.assign(robot, { x: 6.5, y: 0, th: 0 })
  Object.assign(robot.wheeled, { x: 6.5, y: 0, th: 0 })
  while (truthOf(robot).x < 12.5) {
    robot.tick++
    if (robot.tick % 4 === 0) robot._look()
    robot._move(0.3, 0)
    robot._sweep()
  }
  const at = truthOf(robot),
    { x, y, th } = robot.doubt
  // The corridor is new all the way, so a small error in its first direction grows with it.
  assert.ok(Math.abs(robot.y - at.y) < 0.05, `across it knows: ${robot.y - at.y}`)
  assert.ok(Math.abs(wrap(robot.th - at.th)) < DEG)
  assert.ok(Math.abs(robot.x - at.x) < 0.3, `along it is as good as its wheels: ${robot.x - at.x}`)
  assert.ok(Math.sqrt(x) > 0.03 && Math.sqrt(x) > 5 * Math.sqrt(y), `${Math.sqrt(x)} along, ${Math.sqrt(y)} across`)
  assert.ok(Math.sqrt(th) < DEG)
})

test('a hit beside a wall it knows brings that wall closer, but never moves it along', () => {
  // One look at a straight wall two metres ahead, by a laser that makes no mistakes.
  const finder = new Finder(new Grid([-1, -3, 3, 3])),
    all = Array.from({ length: 61 }, (_, k) => (k - 30) * DEG),
    none = all.map(() => 0),
    wall = all.map((a) => 2.02 / Math.cos(a)),
    draw = (scan, trust) =>
      finder.learn([0, 0, 0], { u: none, v: none, c: all.map(Math.cos), s: all.map(Math.sin) }, scan, trust, 0.01)
  draw(
    wall,
    all.map(() => 1)
  )
  const at = finder.g.at(2.02, 0.3),
    { mx, my } = finder,
    was = [mx[at], my[at]],
    size = finder.wall.reduce((n, w) => n + w)
  // Then poorer ones that say it is 4 cm farther away. They come from elsewhere along the wall.
  for (let k = 0; k < 20; k++)
    draw(
      wall.map((r, i) => r + 0.04 / Math.cos(all[i])),
      all.map(() => 0.1)
    )
  assert.ok(mx[at] > was[0] + 0.01 && mx[at] < was[0] + 0.04, `${mx[at]} from ${was[0]}`)
  assert.ok(Math.abs(my[at] - was[1]) < 0.001, `${my[at]} from ${was[1]}`)
  assert.equal(
    finder.wall.reduce((n, w) => n + w),
    size,
    'and it is as thin as before'
  )
})

test('a look that makes no sense is left out, and it finds its place again afterwards', () => {
  const world = flat('studio'),
    robot = new Vacuum(world, { seed: 2, sense: 'vacuum', locate: 'wheels' }),
    finder = new Finder(robot.g),
    { x, y, th } = robot.home,
    here = [x + 0.5, y, th]
  for (const far of [0.4, 0.6, 0.8, 0.6, 0.4, 0]) assert.ok(finder.find(look(robot, [here[0] + far, y, th])))
  const before = finder.odds.slice(),
    sure = finder.doubt.x,
    seen = look(robot, here)
  // Somebody stands around the robot, 40 cm away.
  assert.equal(finder.find({ ...seen, scan: new Float32Array(RAYS).fill(0.4) }), false)
  assert.deepEqual(finder.odds, before, 'nothing of that on its map')
  assert.ok(finder.doubt.x > sure, 'and it is less sure of its place')
  assert.ok(finder.find(look(robot, here, [0.004, -0.004, 0.01])))
  assert.ok(Math.hypot(finder.at.x - here[0], finder.at.y - here[1]) < 0.02)
  // However long that lasts, what it does not know stays a number.
  for (let k = 0; k < 1000; k++) finder.find({ ...seen, scan: new Float32Array(RAYS).fill(0.4) })
  assert.ok(finder.doubt.x < 0.1 && finder.at.x === seen.x)
  assert.ok(finder.find(look(robot, here)))
  assert.ok(Math.hypot(finder.at.x - here[0], finder.at.y - here[1]) < 0.02)
})

test('where there is nothing to see it goes by its wheels', () => {
  const world = flat('studio'),
    robot = new Vacuum(world, { seed: 2, sense: 'vacuum', locate: 'wheels' }),
    finder = new Finder(robot.g),
    { x, y, th } = robot.home,
    seen = look(robot, [x, y, th]),
    dark = (k) => {
      const at = { x: x + 0.05 * k, y, th }
      return finder.find({ ...seen, ...at, wheeled: at, scan: new Float32Array(RAYS).fill(-1) })
    }
  assert.ok(finder.find(seen))
  for (let k = 1; k <= 60; k++) assert.ok(dark(k))
  assert.ok(Math.abs(finder.at.x - x - 3) < 1e-6 && Math.abs(finder.at.y - y) < 1e-6)
  const sd = Math.sqrt(finder.doubt.x)
  assert.ok(sd > 0.02 && sd < 0.3, `after three metres it is unsure by ${sd} m`)
})
