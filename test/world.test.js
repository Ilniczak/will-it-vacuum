import test from 'node:test'
import assert from 'node:assert/strict'
import { robotOf } from '../src/spec.js'
import { Vacuum } from '../src/vacuum.js'
import { GridWorld, MARGIN, unpack } from '../src/world.js'
import { fit } from '../src/fit.js'
import { exact, flat, model, noModel } from './worlds.js'

test('a packed grid comes back whole', () => {
  assert.deepEqual([...unpack([0, 3, 1, 2, -1, 1], new Int8Array(6))], [0, 0, 0, 1, 1, -1])
})

for (const [name, load, skip] of [
  ['drawn flat, exact', exact, false],
  ['drawn flat, as a grid', flat, false],
  ['3D model', model, noModel]
]) {
  test(`${name}: laser and body agree on where things are`, { skip }, () => {
    const w = load()
    let n = 0,
      seed = 1
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      [x0, y0, x1, y1] = w.bounds
    while (n < 300) {
      const x = x0 + rnd() * (x1 - x0),
        y = y0 + rnd() * (y1 - y0),
        c = w.clearance(x, y)
      if (w.roomAt(x, y) < 0 || c < 0.05) continue
      n++
      let near = Infinity
      for (let k = 0; k < 720; k++) near = Math.min(near, w.ray(x, y, (k * Math.PI) / 360, 20))
      assert.ok(
        near > c - 0.03,
        `ray ${near.toFixed(3)} shorter than clearance ${c.toFixed(3)} at ${x.toFixed(2)}, ${y.toFixed(2)}`
      )
      assert.ok(
        near < c + 0.12,
        `ray ${near.toFixed(3)} misses what the body would touch at ${c.toFixed(3)}, at ${x.toFixed(2)}, ${y.toFixed(2)}`
      )
    }
  })
}

test('on the grid they agree to the millimetre', () => {
  // The robot steers by what the laser saw, with a centimetre to spare. A laser that sees a little too far costs a bump.
  const w = flat('loft'),
    [x0, y0, x1, y1] = w.bounds
  let seed = 7,
    n = 0
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  while (n < 400) {
    const x = x0 + rnd() * (x1 - x0),
      y = y0 + rnd() * (y1 - y0),
      c = w.clearance(x, y)
    if (c < 0.02 || c > 0.6 || w.roomAt(x, y) < 0) continue
    n++
    let near = Infinity
    for (let k = 0; k < 1440; k++) near = Math.min(near, w.ray(x, y, (k * Math.PI) / 720, 5))
    assert.ok(near > c - 1e-5 && near < c + 0.002, `laser ${near}, body ${c} at ${x}, ${y}`)
  }
})

test('the robot reaches what is open, with a little room to steer', () => {
  const w = flat('studio'),
    { home } = new Vacuum(w),
    seen = w.reach(home.x, home.y)
  let n = 0
  for (let c = 0; c < w.n; c++) {
    if (!seen[c]) continue
    n++
    const x = w.x0 + ((c % w.nx) + 0.5) * w.cell,
      y = w.y0 + (Math.floor(c / w.nx) + 0.5) * w.cell
    // The widths are those of the plan, and a taken square may stick out of a thing by 1.5 cm.
    if (Math.hypot(x - home.x, y - home.y) > 0.6) assert.ok(w.clearance(x, y) > w.spec.radius + MARGIN - 0.016)
  }
  assert.ok(n * w.cell ** 2 > 8)
  assert.ok(!w.reach(-100, 0).some(Boolean) && !w.reach(NaN, NaN).some(Boolean), 'nothing from nowhere')
})

test('a gap narrower than the robot is found and measured', () => {
  // Two 2 x 2 m rooms joined by a 26 cm opening.
  const cell = 0.02,
    nx = 210,
    ny = 110,
    solid = new Uint8Array(nx * ny),
    room = new Int8Array(nx * ny).fill(-1)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * cell,
        y = (j + 0.5) * cell
      if (x < 0.1 || x > 4.1 || y < 0.1 || y > 2.1 || (Math.abs(x - 2.1) < 0.05 && Math.abs(y - 1.1) > 0.13))
        solid[j * nx + i] = 1
      else room[j * nx + i] = x < 2.1 ? 0 : 1
    }
  const pack = (a) => [...a].flatMap((v) => [v, 1]),
    w = new GridWorld(
      { cell, x0: 0, y0: 0, nx, ny, rooms: [{}, {}], solid: pack(solid), roomOf: pack(room) },
      { at: [0.2, 1.1], size: [0.24, 0.1], heading: 0 }
    )
  const { blocked, open, reached, mask } = fit(w, { x: 0.6, y: 1.1 })
  assert.equal(blocked.length, 1)
  const [b] = blocked
  assert.equal(b.room, 1)
  assert.ok(Math.abs(b.gap - 0.26) < 0.025, `measured ${b.gap}`)
  assert.ok(Math.hypot(b.at[0] - 2.1, b.at[1] - 1.1) < 0.12, `the gap is at 2.1, 1.1 and not at ${b.at}`)
  assert.ok(b.area > 3 && b.area < 4)
  assert.ok(reached < open / 2 && mask.some(Boolean))
  const slim = new GridWorld(
    { cell, x0: 0, y0: 0, nx, ny, rooms: [{}, {}], solid: pack(solid), roomOf: pack(room) },
    { at: [0.2, 1.1], size: [0.24, 0.1], heading: 0 },
    robotOf(22, 9)
  )
  assert.equal(fit(slim, { x: 0.6, y: 1.1 }).blocked.length, 0, 'a 22 cm robot gets through')
})
