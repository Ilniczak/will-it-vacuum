import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bodies, bodiesOf, exits, off, shape, shortest, ways } from '../src/clearance.js'
import { place } from '../src/profile.js'
import { compile } from '../src/plan/compile.js'
import { outline } from '../src/plan/furniture.js'
import { GridWorld } from '../src/world.js'

const square = (at, size, rot = 0) => outline({ at, size, rot })
const cellAt = ({ x0, y0, nx, cell }, [x, y]) => Math.floor((y - y0) / cell) * nx + Math.floor((x - x0) / cell)

/** Two rooms side by side with one door between them, everything shifted by a fraction of a square. */
const two = (door, shift = 0, furniture = []) => ({
  name: 'Two rooms',
  height: 2.6,
  rooms: [
    { name: 'Living room', rects: [[shift, shift, 4 + shift, 4 + shift]] },
    { name: 'Bathroom', rects: [[4 + shift, shift, 8 + shift, 4 + shift]] }
  ],
  openings: [{ kind: 'door', at: [4 + shift, 2 + shift], w: door }],
  furniture,
  dock: { at: [0.12 + shift, 2 + shift], heading: 0 }
})
const open = (plan) => {
  const { flat, world, dock } = compile(plan),
    list = bodies(flat, 0.095, dock)
  return ways(world, list, exits(world, list, dock))
}

test('a door reads as wide as it is, wherever it lies on the grid', () => {
  let worst = 0
  // Doors narrower than WIDEST, and wide ones that something narrows to 60 cm on one side
  for (const door of [0.6, 0.625, 0.65])
    for (let k = 0; k < 20; k++) {
      const w = open(two(door, k / 1000)),
        region = w.of[cellAt(w.grid, [6 + k / 1000, 2 + k / 1000])]
      worst = Math.max(worst, Math.abs(w.way[region] - door))
      assert.deepEqual(place(w.gates[w.by[region]]).things, ['wall', 'wall'])
    }
  assert.ok(worst < 0.001, `off by ${worst} m`)
  for (const door of [0.7, 0.8, 0.9])
    for (let k = 0; k < 20; k++) {
      // A post in the middle of a wide door leaves half of the rest on either side: 30 to 40 cm.
      const s = k / 1000,
        post = 0.1,
        w = open(
          two(door, s, [{ type: 'plant', at: [4 + s, 2 + s], size: [(0.36 * post) / 0.17, (0.36 * post) / 0.17] }])
        ),
        region = w.of[cellAt(w.grid, [6 + s, 2 + s])]
      assert.ok(Math.abs(w.way[region] - (door / 2 - post)) < 0.001, `${door}: ${w.way[region]}`)
      assert.deepEqual(place(w.gates[w.by[region]]).things, [0, 'wall'])
    }
})

test('it agrees with the Voronoi diagram in 60 random rooms, turned and round things among them', () => {
  // The answers come from test/voronoi.py.
  let worst = 0,
    count = 0
  const rooms = JSON.parse(readFileSync(new URL('voronoi.json', import.meta.url)))
  for (const [k, { polys, circles, pairs, widths }] of rooms.entries()) {
    const list = [...polys.map((p, i) => shape(i, p)), ...circles.map(([x, y, r]) => shape('round', [[x, y]], r))]
    for (const cell of k < 15 ? [0.02, 0.05] : [0.05]) {
      const n = Math.ceil(4.205 / cell),
        grid = { x0: -2.1025, y0: -2.1025, nx: n, ny: n, cell }
      pairs.forEach(([a, b], i) => {
        const w = ways(grid, list, [{ at: cellAt(grid, a), width: Infinity }]),
          stand = Math.min(...[a, b].map((p) => 2 * Math.min(...list.map((q) => off(q, ...p))))),
          got = Math.min(w.way[w.of[cellAt(grid, b)]], stand, 0.66)
        // Its outlines are points 5 mm apart, so it finds a crack of 5 mm in every wall. Cracks do not matter to us.
        worst = Math.max(worst, Math.abs(Math.max(got, 0.03) - Math.max(0.03, Math.min(widths[i], 0.66))))
        count++
      })
    }
  }
  assert.equal(count, 375)
  assert.ok(worst < 0.002, `off by ${worst} m`)
})

test('the line between two shapes is the shortest, and the middle one of many', () => {
  const a = shape('a', square([0, 0], [1, 1])),
    side = shortest(a, shape('b', square([0.8, 0.25], [0.2, 1])))
  assert.ok(Math.abs(side.width - 0.2) < 1e-9)
  assert.ok(Math.abs(side.from[1] - 0.125) < 1e-6, 'halfway along the stretch where they face each other')
  const round = shortest(a, shape('c', [[0.9, 0.9]], 0.1))
  assert.ok(Math.abs(round.width - (Math.hypot(0.4, 0.4) - 0.1)) < 1e-9)
  assert.equal(shortest(a, shape('d', square([3, 0], [1, 1]))), null)
  assert.equal(shortest(a, shape('e', [[0.55, 0]], 0.1)).width, 0)
})

test('round and turned things that touch leave no crack', () => {
  const grid = { x0: -1.0025, y0: -1.0025, nx: 101, ny: 101, cell: 0.02 }
  for (let k = 0; k < 40; k++) {
    // A row of things right across, each touching the next
    const a = (k * Math.PI) / 80,
      row = Array.from({ length: 13 }, (_, i) => {
        const at = [(i - 6) * 0.2 * Math.cos(a), (i - 6) * 0.2 * Math.sin(a)]
        return i % 2 ? shape(i, [at], 0.105) : shape(i, square(at, [0.2, 0.05], (a * 180) / Math.PI))
      }),
      side = [-Math.sin(a) * 0.5, Math.cos(a) * 0.5],
      w = ways(grid, row, [{ at: cellAt(grid, side), width: Infinity }]),
      there =
        w.of[
          cellAt(
            grid,
            side.map((v) => -v)
          )
        ]
    // Round the end of the row there is a way, but only outside of what a row this long leaves open.
    if (Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 1.25 > 1.02)
      assert.equal(w.way[there], 0, `turned by ${k}`)
  }
})

test('a flat that is only squares is measured just the same', () => {
  const { world, dock } = compile(two(0.6)),
    grid = new GridWorld(world, dock),
    list = bodiesOf(grid),
    w = ways(grid, list, exits(grid, list, dock)),
    way = w.way[w.of[cellAt(grid, [6, 2])]]
  assert.ok(Math.abs(way - 0.6) < 0.03, `${way}`)
  let taken = 0
  for (const { box } of list) taken += (box[2] - box[0]) * (box[3] - box[1])
  assert.ok(
    Math.abs(taken - grid.solid.reduce((s, v) => s + v, 0) * grid.cell ** 2) < 1e-6,
    'every square, and none twice'
  )
})

test('a dock in a niche is nothing to complain about, one behind a cupboard is', () => {
  const niche = (gap) => {
    const { flat, world, dock } = compile({
        ...two(0.8),
        furniture: [
          { type: 'dresser', at: [0.36, 2 - gap / 2 - 0.35], size: [0.6, 0.7] },
          { type: 'dresser', at: [0.36, 2 + gap / 2 + 0.35], size: [0.6, 0.7] }
        ]
      }),
      list = bodies(flat, 0.095, dock)
    return Math.max(...exits(world, list, dock).map((e) => e.width))
  }
  assert.ok(niche(0.35) >= 0.38, 'a 34 cm robot backs out of 35 cm, and only then needs its margin')
  assert.ok(niche(0.32) < 0.38)
})
