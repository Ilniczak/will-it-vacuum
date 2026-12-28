// Plans come from files and links that anybody can write. check() has to cope with all of it and say what is wrong in words that help.
import test from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '../src/plan/compile.js'
import { FURNITURE } from '../src/plan/furniture.js'
import { generate } from '../src/plan/generate.js'
import { LIMITS, SOURCE, check, expand, fromLink, label, toLink } from '../src/plan/plan.js'
import { plan, plans } from './worlds.js'

const base = () => ({
    flatbot: 1,
    rooms: [
      { name: 'Kitchen', rects: [[0, 0, 4, 3]] },
      { name: { en: 'Hall', pl: 'Przedpokój' }, rects: [[4, 0, 6, 3]] }
    ],
    openings: [{ kind: 'door', at: [4, 1.5] }],
    furniture: [
      { type: 'sofa', at: [2, 0.6] },
      { type: 'bed', at: [2, 2] }
    ],
    dock: { at: [5, 0.12], heading: 90 }
  }),
  having = (change) => {
    const p = base()
    change(p)
    return p
  }
let deep = []
for (let i = 0; i < 20000; i++) deep = [deep]

test('check() says which room or thing is wrong, and how', () => {
  const cases = [
    [null, 'This is not a plan'],
    [[], 'This is not a plan'],
    ['{}', 'This is not a plan'],
    [{}, 'This is not a flatbot plan (its "flatbot" field should be 1)'],
    [{ flatbot: 1 }, 'A plan needs at least one room'],
    [having((p) => (p.rooms = { length: 2 })), 'The rooms should be a list'],
    [having((p) => (p.rooms[1] = null)), 'Room 2 should be an object with a name and rects'],
    [having((p) => (p.rooms[1].rects = [])), 'Room 2 (Hall) has no floor: it needs at least one rectangle in rects'],
    [
      having((p) => (p.rooms[1].rects[0] = [1, 2])),
      'Room 2 (Hall): a rectangle should be four numbers, [x0, y0, x1, y1]'
    ],
    [having((p) => (p.rooms[1].rects[0][0] = 5.9)), 'Room 2 (Hall) is thinner than 30 cm'],
    [
      having((p) => (p.rooms[0].rects[0][2] = NaN)),
      'Room 1 (Kitchen): a corner should be a number from -60 to 120, not NaN'
    ],
    [
      having((p) => (p.rooms[0].rects[0][2] = 1e300)),
      'Room 1 (Kitchen): a corner should be a number from -60 to 120, not 1e+300'
    ],
    [
      having((p) => (p.rooms[0].rects[0][2] = '4')),
      'Room 1 (Kitchen): a corner should be a number from -60 to 120, not "4"'
    ],
    [
      having((p) => (p.rooms[0].rects[0][2] = deep)),
      'Room 1 (Kitchen): a corner should be a number from -60 to 120, not a list'
    ],
    [having((p) => (p.rooms[1].rects[0][2] = 90)), 'The flat is 90 m long. It cannot be more than 60 m'],
    [having((p) => (p.rooms[0].name = 7)), 'Room 1: its name should be text'],
    [
      having((p) => (p.openings[0].kind = 'hatch')),
      'Opening 1 should be a door, a passage, a window or an entry, not "hatch"'
    ],
    [having((p) => (p.openings[0].w = 90)), 'Opening 1 (door): its width should be a number from 0.4 to 12, not 90'],
    [having((p) => (p.furniture[1].type = 'throne')), 'Furniture 2: there is no such type as "throne"'],
    [having((p) => delete p.furniture[1].type), 'Furniture 2 should have a type, such as sofa or bed'],
    [having((p) => delete p.furniture[1].at), 'Furniture 2 (bed) should say where it is: [x, y] in metres'],
    [having((p) => (p.furniture[1].size = 2)), 'Furniture 2 (bed): its size should be [width, depth]'],
    [
      having((p) => (p.furniture[0].color = 'url(//evil)')),
      'Furniture 1 (sofa): its color should look like #b9664a, not "url(//evil)"'
    ],
    [having((p) => (p.walls = [{ from: [1, 1] }])), 'Extra wall 1 should say where it ends (to): [x, y] in metres'],
    [having((p) => (p.walls = [{ from: [1, 1], to: [1, 1] }])), 'Extra wall 1 is shorter than 5 cm'],
    [having((p) => (p.dock = 3)), 'The dock should say where it is: [x, y] in metres'],
    [
      having((p) => (p.furniture = Array(5000).fill({ type: 'sofa', at: [1, 1] }))),
      `Too many pieces of furniture: 5000. The most is ${LIMITS.furniture}`
    ],
    [
      having((p) => (p.rooms = Array(60).fill({ rects: Array(20).fill([0, 0, 1, 1]) }))),
      `Too many rectangles in all rooms: 1200. The most is ${LIMITS.allRects}`
    ]
  ]
  for (const [raw, message] of cases) assert.throws(() => check(raw), { constructor: Error, message })
})

test('names of built-in things are not types, and nothing gets into the prototype', () => {
  for (const word of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.throws(() => check(having((p) => (p.furniture[0].type = word))), /no such type/)
    assert.throws(() => check(having((p) => (p.openings[0].kind = word))), /should be a door/)
  }
  const sly = JSON.parse(
    JSON.stringify(base()).replace('{', '{"__proto__":{"bad":1},"constructor":{"prototype":{"bad":1}},')
  )
  const clean = check(sly)
  assert.equal({}.bad, undefined)
  assert.deepEqual(Object.keys(clean), ['flatbot', 'name', 'height', 'rooms', 'openings', 'furniture', 'dock'])
})

test('whatever is put in any place, the answer is a plan or a plain sentence', () => {
  const odd = [
    undefined,
    null,
    NaN,
    -0,
    1e999,
    -1e9,
    1e-320,
    '',
    'x'.repeat(1e5),
    true,
    [],
    [[]],
    {},
    deep,
    () => 1,
    7n,
    Symbol('s')
  ]
  let refused = 0
  const visit = (node, path) => {
    for (const k of Object.keys(node)) {
      for (const v of odd) {
        const p = base()
        path.reduce((o, q) => o[q], p)[k] = v
        try {
          const again = check(p)
          assert.deepEqual(check(JSON.parse(JSON.stringify(again))), again, 'a checked plan passes as it is')
          assert.ok(compileSoon(again))
        } catch (e) {
          assert.ok(e.constructor === Error && /^[A-Z][^{}]{8,220}$/.test(e.message), `${[...path, k]}: ${e.stack}`)
          refused++
        }
      }
      if (node[k] && typeof node[k] === 'object') visit(node[k], [...path, k])
    }
  }
  // Only a few of these flats are really built, or this would take all day.
  let n = 0
  const compileSoon = (p) => n++ % 40 || compile(p).world.solid.length > 0
  visit(base(), [])
  assert.ok(refused > 250, `${refused} refused`)
})

test('the biggest plan there may be is checked and built in reasonable time', () => {
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    box = () => {
      const x = rnd() * 50,
        y = rnd() * 50
      return [x, y, x + 1 + rnd() * 9, y + 1 + rnd() * 9]
    },
    types = Object.keys(FURNITURE),
    big = {
      flatbot: 1,
      rooms: Array.from({ length: LIMITS.rooms }, () => ({ rects: Array.from({ length: 5 }, box) })),
      openings: Array.from({ length: LIMITS.openings }, () => ({ kind: 'door', at: [rnd() * 55, rnd() * 55] })),
      furniture: Array.from({ length: LIMITS.furniture }, (_, i) => ({
        type: types[i % types.length],
        at: [rnd() * 55, rnd() * 55],
        rot: rnd() * 360
      }))
    },
    t = process.cpuUsage().user
  const { world } = compile(check(big))
  assert.equal(world.rooms.length, LIMITS.rooms)
  const seconds = (process.cpuUsage().user - t) / 1e6
  assert.ok(seconds < 15, `${seconds.toFixed(1)} s`)
})

test('rooms on top of each other, twice the same or empty still give a flat', () => {
  const flat = (rooms) => compile({ flatbot: 1, rooms, openings: [], furniture: [] })
  const twice = flat([{ rects: [[0, 0, 4, 4]] }, { rects: [[0, 0, 4, 4]] }, { rects: [[1, 1, 3, 3]] }])
  assert.equal(twice.flat.walls.length, 4, 'one set of walls around all of them')
  assert.ok(twice.world.rooms[0].open > 14)
  assert.equal(twice.world.rooms[1].open, 0, 'the first room has the floor')
  assert.ok(Math.abs(twice.world.rooms[0].m2 - 3.88 ** 2) < 0.01)

  const none = flat([{ name: 'x', rects: [] }])
  assert.deepEqual([none.flat.walls.length, none.dock], [0, null])
  assert.deepEqual(expand({ rooms: [] }).bounds, [0, 0, 1, 1])
  assert.equal(flat([{ rects: [] }, { rects: [[0, 0, 3, 3]] }]).flat.walls.length, 4)
})

test('what does not fit into the walls is named, not lost without a word', () => {
  const { problems, walls } = expand(
    check(
      having((p) => {
        p.openings.push(
          { kind: 'door', at: [4, 1.6] },
          { kind: 'window', at: [2, 1.5] },
          { kind: 'door', at: [0, 1.5], w: 5 }
        )
      })
    )
  )
  assert.deepEqual(problems, [
    { kind: 'openings-overlap', index: 1 },
    { kind: 'opening-without-wall', index: 2 },
    { kind: 'opening-without-wall', index: 3 }
  ])
  assert.equal(walls.flatMap((w) => w.openings).length, 1)
})

test('check() tidies up: order of corners, turns, small numbers, long names', () => {
  const p = check(
    having((p) => {
      p.rooms[0].rects = [[4, 3, 0, -0.00001]]
      p.rooms[0].floor = 'lava'
      p.rooms[1].name = '🛋️'.repeat(200)
      p.furniture[0].rot = -90
      p.dock.heading = 810
    })
  )
  assert.deepEqual(p.rooms[0].rects, [[0, 0, 4, 3]])
  assert.ok(Object.is(p.rooms[0].rects[0][1], 0), 'no minus zero')
  assert.equal(p.rooms[0].floor, 'oak')
  assert.ok([...p.rooms[1].name].length <= LIMITS.name && p.rooms[1].name.isWellFormed())
  assert.equal(p.furniture[0].rot, 270)
  assert.equal(p.dock.heading, 90)
})

test('whose work it is stays with the plan, and that is all a source can do', async () => {
  const source = {
      name: 'Flats of the town',
      house: 'number 12',
      url: 'https://example.org/flats',
      license: 'CC BY 4.0',
      attribution: 'Somebody (2020)',
      changes: 'Walls made straight.'
    },
    kept = check(having((p) => (p.source = { ...source, script: 'x', __proto__: { house: 1 } })))
  assert.deepEqual(Object.keys(source), SOURCE)
  assert.deepEqual(kept.source, source, 'without what it does not know')
  assert.deepEqual(check(kept), kept)
  assert.deepEqual((await fromLink(await toLink(kept))).source, source)
  assert.deepEqual(expand(kept).source, source)
  assert.ok(!('source' in check(base())) && !('source' in expand(check(base()))))
  assert.ok(!('source' in check(having((p) => (p.source = { script: 'x' })))), 'nothing is said')
  assert.equal(
    check(having((p) => (p.source = { license: '\u{1f642}'.repeat(5000) }))).source.license.length,
    2 * LIMITS.source
  )
  for (const [wrong, why] of [
    ['a book', 'The source should be an object with texts such as name and license, not "a book"'],
    [{ license: 4 }, 'The source: its license should be text, not 4'],
    [{ url: 'javascript:alert(1)' }, 'The source: its url should begin with https://, not "javascript:alert(1)"']
  ])
    assert.throws(() => check(having((p) => (p.source = wrong))), { message: why })
})

test('a plan survives the way through a link', async () => {
  for (const p of [...plans.map((id) => plan(id)), ...[1, 2, 3].map((s) => check(generate(s)))]) {
    const code = await toLink(p)
    assert.match(code, /^[\w-]+$/)
    assert.ok(code.length < 4000, `${label(p.name)}: ${code.length} letters`)
    assert.deepEqual(await fromLink(code), p)
  }
})

test('a broken link says so, and a small one cannot unpack into something huge', async () => {
  const damaged = { message: 'This link is damaged: the plan in it cannot be read' },
    good = await toLink(base())
  for (const code of ['', '%%%', 'abc', good.slice(0, -9), good.slice(9), 'A'.repeat(1e5)])
    await assert.rejects(() => fromLink(code), damaged)
  const bomb = await new Response(
    new Blob([' '.repeat(5e6) + '1']).stream().pipeThrough(new CompressionStream('deflate-raw'))
  ).arrayBuffer()
  assert.ok(bomb.byteLength < 6000)
  await assert.rejects(() => fromLink(Buffer.from(bomb).toString('base64url')), damaged)
})
