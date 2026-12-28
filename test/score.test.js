import test from 'node:test'
import assert from 'node:assert/strict'
import { CAUSE, Floor, causes } from '../src/score.js'
import { emptyRoom } from '../study/worlds.js'
import { lanes } from '../study/replay.js'
import { flat } from './worlds.js'

const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a} is not ${b}`),
  R = 0.15, // the brush
  IN = 0.19 // how near its middle gets to a wall: half its width and room to steer
const sum = ({ out, edge, lanes, never }) => out + edge + lanes + never

test('one straight metre cleans a strip with round ends', () => {
  const floor = new Floor(emptyRoom(4, 5), { x: IN, y: 2.5 })
  for (let k = 0; k <= 100; k++) floor.sweep(1.234 + k / 100, 2.507)
  near(floor.done * 1e-4, 0.3 + Math.PI * R * R, 0.0037, 'area')
})

test('an empty room: the reachable floor and its edge are what geometry says', () => {
  const floor = new Floor(emptyRoom(4, 5), { x: IN, y: 2.5 }),
    [a, b] = [4 - 2 * IN, 5 - 2 * IN],
    area = a * b + 2 * (a + b) * R + Math.PI * R * R,
    inner = (a - 0.2) * (b - 0.2) // 25 cm in from an outline that lies 15 cm outside of a x b
  near(floor.all * 1e-4, area, area * 0.002, 'reachable')
  near(floor.edge.reduce((s, v) => s + v, 0) / floor.all, 1 - inner / area, 0.002, 'share of edge')
})

test('what is left out adds up to the whole floor, in an empty room and in a furnished flat', () => {
  for (const world of [emptyRoom(4, 5), flat()]) {
    const [x, y] = [world.dock.at[0], world.dock.at[1]],
      a = (world.dock.heading * Math.PI) / 180,
      from = [x + Math.cos(a) * 0.235, y + Math.sin(a) * 0.235]
    for (const way of [[from], [from, ...lanes(1, 1, 3, 3, 0.32)]]) {
      const { mask, ...r } = causes(way, world),
        count = new Array(6).fill(0)
      for (const m of mask) count[m]++
      near(r.swept + sum(r.missed), r.floor, 1e-9, 'sum')
      assert.equal(count[CAUSE.swept] + count[2] + count[3] + count[4] + count[5], mask.length - count[0])
      assert.ok(r.strip <= r.missed.out + 1e-9)
    }
  }
})

test('every cause is found where it was put', () => {
  const world = emptyRoom(4, 5),
    from = [IN, 2.5],
    miss = (way) => causes([from, ...way], world).missed
  const all = lanes(IN, IN, 4 - IN, 5 - IN, 0.2)
  let m = miss(all)
  assert.ok(m.edge < 0.2 && m.lanes < 0.001 && m.never === 0, `scraps at the turns: ${JSON.stringify(m)}`)
  near(
    m.out,
    20 - ((4 - 2 * IN) * (5 - 2 * IN) + 2 * (9 - 4 * IN) * R + Math.PI * R * R),
    0.05,
    'strip along the walls'
  )

  const scraps = m.edge

  // Lanes 34 cm apart leave gaps of 4 cm.
  m = miss([...lanes(IN, IN, 4 - IN, 5 - IN, 0.34), ...lanes(4 - IN, IN, 4 - IN, 5 - IN, 1)])
  assert.ok(m.lanes > 1 && m.lanes < 2 && m.never === 0, `gaps: ${JSON.stringify(m)}`)

  // The same way, but 5 cm away from the wall on the left.
  m = miss(all.map(([x, y]) => [Math.max(IN + 0.05, x), y]))
  near(m.edge, 0.05 * 4.5 + scraps, 0.05, 'strip by the wall')
  near(m.lanes + m.never, 0, 0.01, 'nothing else')

  // A quarter of the room left out: the strips along its walls belong to it.
  m = miss(all.filter(([x, y]) => x < 2 || y < 2.5))
  near(m.never, (4 - IN - 2) * (5 - IN - 2.5), 0.1, 'the corner it never went to')
  assert.ok(m.edge < 0.2 && m.lanes < 0.1, JSON.stringify(m))
})

test('a flat with a gap too narrow: behind it is floor the robot cannot get to', () => {
  const world = flat(),
    small = new Floor(world, { x: 0, y: 0 }) // starts inside a wall: gets nowhere
  assert.equal(small.all, 0)
  assert.equal(small.share, 0)
  const r = small.causes()
  near(r.missed.out, r.floor, 1e-9, 'all of it is out of reach')
})
