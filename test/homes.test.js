// Other people's homes: what comes out has the measures that went in. The houses in this file are made up, in the formats of ProcTHOR and
// of the Swiss extract; the real files are looked at too when they are on the disk (see study/homes/fetch.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { compile } from '../src/plan/compile.js'
import { generate } from '../src/plan/generate.js'
import { check, expand } from '../src/plan/plan.js'
import { FILES, fetched, folder } from '../study/homes/fetch.js'
import { areaOf, docked, gridOf, rectsOf, worldOf } from '../study/homes/flat.js'
import { homeBy, unfit } from '../study/homes/index.js'
import { ks, measure, quantile } from '../study/homes/measure.js'
import { planOf } from '../study/homes/plan.js'
import { ABOUT, boxed, countedByThem, house, houseAt, houses } from '../study/homes/procthor.js'
import { PUBLISHED, WIDTHS, answers, reached, shutTo } from '../study/homes/reach.js'
import { flatOf } from '../study/homes/swiss.js'
import { push, tryBound } from '../study/bound.js'
import * as E0 from '../study/e0.js'
import * as E3 from '../study/e3.js'
import * as E4 from '../study/e4.js'
import { repair, repaired } from '../study/repairs.js'
import { shape } from '../src/clearance.js'

const near = (a, b, tolerance, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`)
const json = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url)))
const lengthOf = ({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1])

// ---------- shapes and squares ----------

test('a room of any shape made of rectangles keeps its floor', () => {
  const poly = [
      [0, 0],
      [4, 0],
      [4, 1],
      [3, 1],
      [3, 2.5],
      [4, 2.5],
      [4, 5],
      [0, 5]
    ],
    rects = rectsOf(poly)
  near(
    rects.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0),
    areaOf(poly),
    1e-9
  )
  assert.equal(rects.length, 3)
})

test('a plan gives the same squares whether compile() makes them or gridOf()', async () => {
  const plans = [await json('../plans/studio.json'), await json('../plans/family.json'), generate(5, { study: true })]
  for (const plan of plans.map(check)) {
    const { world } = compile(plan),
      grid = gridOf(expand(plan))
    assert.deepEqual([grid.nx, grid.ny, grid.x0, grid.y0], [world.nx, world.ny, world.x0, world.y0])
    assert.deepEqual(grid.solid, world.solid)
    assert.ok(!grid.leaks)
  }
})

// ---------- ProcTHOR ----------

// A bedroom of 4 x 3 m, and right of it a kitchen and a living room of 3 x 3 m each that are open to each other. Their z runs up the page.
const at = (x, z) => ({ x, y: 0, z })
const raw = () => {
  const wall = (id, [ax, az], [bx, bz], empty = false) => ({
      id,
      empty,
      polygon: [at(ax, az), at(bx, bz), { ...at(bx, bz), y: 2.5 }, { ...at(ax, az), y: 2.5 }]
    }),
    // Every wall comes twice, once from either side.
    both = (id, a, b, empty) => [wall(`${id}|a`, a, b, empty), wall(`${id}|b`, b, a, empty)],
    hole = (from, to, top = 2.1, sill = 0) => [
      { x: from, y: sill },
      { x: to, y: top }
    ],
    thing = (id, assetId, x, z, more = {}) => ({
      id,
      assetId,
      position: { x, y: 0.4, z },
      rotation: { x: 0, y: 0, z: 0 },
      ...more
    })
  return {
    rooms: [
      { roomType: 'Bedroom', floorPolygon: [at(0, 0), at(0, 3), at(4, 3), at(4, 0)] },
      { roomType: 'Kitchen', floorPolygon: [at(4, 0), at(4, 3), at(7, 3), at(7, 0)] },
      { roomType: 'LivingRoom', floorPolygon: [at(7, 0), at(7, 3), at(10, 3), at(10, 0)] }
    ],
    walls: [
      ...both('west', [0, 0], [0, 3]),
      ...both('middle', [4, 0], [4, 3]),
      ...both('open', [7, 0], [7, 3], true),
      ...both('east', [10, 0], [10, 3]),
      ...both('n1', [0, 3], [4, 3]),
      ...both('n2', [4, 3], [7, 3]),
      ...both('n3', [7, 3], [10, 3]),
      ...both('s1', [0, 0], [4, 0]),
      ...both('s2', [4, 0], [7, 0]),
      ...both('s3', [7, 0], [10, 0])
    ],
    doors: [
      { room0: 'bed', room1: 'kitchen', wall0: 'middle|a', openable: true, holePolygon: hole(0.5, 1.463) },
      { room0: 'living', room1: 'living', wall0: 'east|b', openable: true, holePolygon: hole(0.4, 1.4) }
    ],
    windows: [{ wall0: 'n1|a', holePolygon: hole(1, 2.2, 2, 0.9) }],
    objects: [
      thing('Bed|1', 'bed', 0.92, 1.5),
      thing('Chair|1', 'chair', 8.5, 1.5),
      thing('Painting|1', 'chair', 5, 1.5, { position: { x: 5, y: 1.5, z: 1.5 } }),
      thing('Vase|1', 'unheard-of', 5, 1.5),
      thing('FloorLamp|1', 'lamp', 5, 2.5, { position: { x: 5, y: 0.15, z: 2.5 }, rotation: { x: 0, y: 0, z: 90 } })
    ]
  }
}
const SIZES = new Map([
    ['bed', [1.8, 0.8, 2]],
    ['chair', [0.5, 0.8, 0.5]],
    ['lamp', [0.3, 1.6, 0.3]]
  ]),
  small = () => house(raw(), SIZES, 'made-up')

test('a ProcTHOR house keeps rooms, doors and furniture where they are, seen from above', () => {
  const { flat, entrance, left } = small(),
    doors = flat.walls.flatMap((w) => w.openings.map((o) => ({ ...o, wall: w })))
  assert.deepEqual(
    flat.rooms.map((r) => [r.kind, areaOf(r.poly)]),
    [
      ['Bedroom', 12],
      ['Kitchen', 9],
      ['LivingRoom', 9]
    ]
  )
  assert.equal(flat.walls.length, 9, 'every wall once, and the open side is none')
  const inner = doors.find((o) => o.kind === 'door'),
    outer = doors.find((o) => o.kind === 'entry')
  near(inner.w, 0.963, 1e-9, 'door')
  // 0.5 m from the end at z = 0, which is the lower end of the page.
  near(Math.max(inner.wall.from[1], inner.wall.to[1]) - inner.at - inner.w, 0.5, 1e-9, 'from the corner')
  // Its hole counts from the other end of the wall.
  near(outer.at, 0.4, 1e-9, 'front door')
  near(entrance[0], 10, 1e-9)
  near(entrance[1], 0.9, 1e-9)
  const [bed, chair, lamp] = flat.furniture
  assert.deepEqual([bed.type, bed.at, bed.size, bed.rot], ['bed', [0.92, 1.5], [1.8, 2], 180])
  assert.ok(bed.under === 0 && chair.low === 'legs' && chair.under > 0.7)
  assert.deepEqual(lamp.size, [1.6, 0.3], 'a lamp that has fallen over lies down')
  assert.deepEqual(
    left.map((l) => l.what),
    ['Painting', 'Vase']
  )
  assert.ok(boxed(flat).furniture.every((f) => f.low === 'box' && f.under === 0))
})

test('its squares are as wide as its doors, and a disc stops at a door that is too narrow for it', () => {
  const { flat, entrance } = small(),
    way = measure(flat).ways.find((w) => w.door)
  near(way.w, 0.963, 1e-9)
  const { nx, x0, y0, cell, solid } = gridOf(flat, undefined, 0.01),
    column = Math.floor((4 - x0) / cell)
  let free = 0
  for (let y = 0.1; y < 2.9; y += cell) if (!solid[Math.floor((y - y0) / cell) * nx + column]) free++
  near(free * cell, 0.963, 0.021, 'the gap in the wall')
  assert.deepEqual(shutTo(flat, entrance, [0.9, 1.2]), { 0.9: [], 1.2: ['Bedroom'] })
  // A crate behind the front door: there is room to stand in the doorway and nowhere to go.
  const crate = { ...boxed(flat).furniture[1], at: [9.4, 0.9], size: [0.4, 1] }
  assert.deepEqual(shutTo({ ...flat, furniture: [crate] }, entrance, [0.3, 0.6]), {
    0.3: [],
    0.6: ['Bedroom', 'Kitchen']
  })
})

test('where the disc starts decides, and both rules measure between the things themselves', () => {
  const { flat, entrance } = small(),
    bare = { ...flat, furniture: [] },
    get = (flat, widths, rule) => Object.values(reached(flat, entrance, widths, rule))
  // Through an empty house: as wide as the door of the bedroom, for one of the rules between walls of 8 cm.
  for (const rule of ['ours', 'theirs']) {
    const [thin, wide] = get(bare, [0.4, 0.99], rule)
    assert.deepEqual([thin.shut, wide.shut], [[], ['Bedroom']], rule)
    near(thin.way, 0.963, 1e-4, rule)
  }
  // The door stands open, so the disc is in it; or it is shut, and the disc touches it from inside.
  near(get(bare, [0.4], 'ours')[0].far, 0, 0.001)
  near(get(bare, [0.4], 'theirs')[0].far, 0.2, 0.002)
  // A crate 30 cm behind the front door. By our rule a disc of 60 cm is stuck in the doorway. By theirs it begins beside the crate, and
  // one that has no room within 80 cm of the door gets nowhere at all.
  const crate = (w) => ({ ...flat, furniture: [{ ...boxed(flat).furniture[1], at: [9.4, 0.9], size: [0.6, w] }] })
  assert.deepEqual(get(crate(0.8), [0.5], 'ours')[0].shut, ['Bedroom', 'Kitchen'])
  const [beside] = get(crate(0.8), [0.5], 'theirs')
  assert.deepEqual(beside.shut, [])
  assert.ok(beside.far > 0.4 && beside.far < 0.8, `${beside.far}`)
  const [none] = get(crate(1.6), [0.5], 'theirs')
  assert.equal(none.shut.length, 3)
  assert.ok(none.far > 0.8 && none.way === 0)
})

test('a robot can start in it, and the same house as a plan opens in the editor', () => {
  const home = small(),
    world = worldOf(home.flat),
    { plan, moved, stuck, lost } = planOf(home, ABOUT)
  assert.equal(unfit(home), null)
  assert.ok(
    world.clearance(
      ...[0, 1].map(
        (k) => world.flat.dock.at[k] + 0.4 * [Math.cos, Math.sin][k]((world.flat.dock.heading * Math.PI) / 180)
      )
    ) > 0
  )
  assert.deepEqual([stuck, lost], [[], 0])
  assert.ok(moved > 0.03 && moved < 0.06, `the bed was 2 cm from the wall and had to move ${moved} m`)
  const flat = expand(check(plan)),
    openings = flat.walls.flatMap((w) => w.openings)
  assert.deepEqual(flat.problems, [])
  near(openings.find((o) => o.kind === 'door').w, 0.963, 1e-9)
  near(openings.find((o) => o.kind === 'passage').w, 3, 1e-9, 'the open side')
  assert.ok(compile(plan).dock)
  assert.equal(plan.source.license, 'Apache-2.0')
})

test('a house with a hole in its outer wall is found out', () => {
  const broken = raw()
  broken.walls = broken.walls.filter((w) => !w.id.startsWith('n2'))
  assert.match(unfit(house(broken, SIZES, 'broken')), /wall is missing/)
})

test('the houses of the main run stay shut', async () => {
  await assert.rejects(houses('val').next(), /main run/)
  await assert.rejects(homeBy('procthor-val:3'), /main run/)
  await assert.rejects(homeBy('castle:1'), /no home/)
})

// ---------- Swiss flats ----------

const ring = (a, b, c, d) => [a, b, c, b, c, d, a, d]
// A room of 4 x 3 m and a corridor of 2 x 3 m inside walls of 20 cm, with one of 14 cm between them. y runs up.
const swiss = () => ({
  id: 'sd-made-up',
  split: 'dev',
  source: {},
  areas: [
    { type: 'LIVING_ROOM', poly: ring(0.2, 0.2, 4.2, 3.2) },
    { type: 'CORRIDOR', poly: ring(4.34, 0.2, 6.34, 3.2) }
  ],
  walls: [
    ring(0, 0, 6.54, 0.2),
    ring(0, 3.2, 6.54, 3.4),
    ring(0, 0.2, 0.2, 3.2),
    ring(6.34, 0.2, 6.54, 3.2),
    ring(4.2, 0.2, 4.34, 3.2)
  ],
  doors: [ring(4.2, 0.5, 4.34, 1.33), ring(6.34, 1, 6.54, 2), ring(1, 3.2, 1.9, 3.4), ring(9, 9, 9.2, 10)],
  windows: [ring(2.2, 3.2, 3.9, 3.4)]
})

test('a Swiss flat keeps its floors, the thickness of its walls and the width of its doors', () => {
  const { flat, doors, left } = flatOf(swiss()),
    { rooms, ways } = measure(flat),
    inner = flat.walls.find((w) => Math.abs(w.t - 0.14) < 1e-9)
  assert.ok(!gridOf(flat).leaks)
  near(rooms[0].area, 12, 0.15)
  near(rooms[1].area, 6, 0.1)
  near(lengthOf(inner), 3, 1e-9)
  assert.deepEqual(
    inner.openings.map((o) => [o.kind, o.w]),
    [['door', 0.83]]
  )
  // y runs down here: the door is 0.3 m from the lower end.
  near(inner.openings[0].at, 3 - 0.3 - 0.83, 1e-6)
  assert.deepEqual(
    doors.map((d) => d.kind),
    ['door', 'entry', 'balcony'],
    'the one beside the corridor is the front door'
  )
  assert.deepEqual(left, [{ what: 'door', why: 'it touches no room' }])
  assert.deepEqual(
    ways.map((w) => w.w),
    [0.83],
    'only one leads from room to room'
  )
  assert.ok(docked(flat).dock)
})

test('two flats side by side differ by as much as they should', () => {
  assert.equal(ks([1, 2, 3], [1, 2, 3]), 0)
  assert.equal(ks([1, 2], [3, 4]), 1)
  near(ks([1, 2, 3, 4], [3, 4, 5, 6]), 0.5, 1e-9)
  near(quantile([4, 1, 3, 2], 0.5), 2.5, 1e-9)
})

// ---------- what is shipped ----------

test('every house that is shipped says whose it is, and is a plan', async () => {
  const dir = new URL('../study/homes/samples/', import.meta.url),
    names = await readdir(dir)
  assert.ok(names.length >= 3)
  for (const name of names) {
    const plan = await json(`../study/homes/samples/${name}`)
    assert.equal(plan.source.license, 'Apache-2.0', name)
    for (const key of ['house', 'attribution', 'changes', 'url'])
      assert.ok(plan.source[key].length > 5, `${name}: ${key}`)
    assert.deepEqual(expand(check(plan)).problems, [], name)
    assert.ok(compile(plan).dock, name)
  }
})

test('the lists of homes name every home once', async () => {
  for (const [name, count, all] of [
    ['procthor-test', 787, 1000],
    ['swiss', 80, 80]
  ]) {
    const { use, excluded, source } = await json(`../study/homes/lists/${name}.json`),
      homes = [...use, ...Object.values(excluded).flat()]
    assert.equal(use.length, count)
    assert.equal(new Set(homes).size, all)
    for (const [file, sum] of Object.entries(source.files)) assert.equal(FILES[file].sha256, sum)
  }
})

test('the published answers are whole, and add up to the shares in the paper', async () => {
  const { houses, shut, widest, repairs, source } = await answers(),
    { use } = await json('../study/homes/lists/procthor-test.json')
  assert.deepEqual(houses, use, 'the same houses count here and there')
  assert.equal(widest.length, houses.length)
  for (const w of WIDTHS) {
    assert.ok(shut[w].every((h) => houses.includes(h)))
    near(100 * (1 - shut[w].length / houses.length), PUBLISHED[w].exact ?? PUBLISHED[w].squares, 0.05, `${w} m`)
  }
  assert.equal(repairs.list.length, 47)
  for (const r of repairs.list) assert.ok(r.widest[0] < 0.76 && r.widest[1] >= 0.76 && houses.includes(r.house))
  assert.equal(source.license, 'CC-BY-4.0')
  assert.ok(
    Object.keys(source.files).every((f) => /test/.test(f)),
    'nothing about the houses set aside'
  )
})

// ---------- what the study makes of them ----------

const lane = { what: 'lanes', overlap: 0, sd: 0.02, missed: 0.03, said: 0.031, lanesSay: 0.03, edgesSay: 0.001 },
  disc = (open, way = open ? 0.965 : 0.5) => ({ far: 0.4, way, open }),
  answered = (house, published, here, counted = here) => ({
    house,
    published: [true, published, published],
    widest: 0.9,
    squares: [true, here, here],
    ours: [disc(true), disc(here), disc(here)],
    theirs: [disc(true), disc(here), disc(here)],
    ...(here !== published && { counted: [disc(true), disc(counted), disc(counted)] })
  })

test('E0 stops the study when more than ten houses come out differently, however well the totals agree', () => {
  const with_ = (n) => {
      // As many one way as the other: the shares are the same to the last digit.
      const list = Array.from({ length: 787 }, (_, i) => answered(i, i % 2 === 0, i < n ? i % 2 === 1 : i % 2 === 0))
      return E0.summary([lane, { what: 'houses', from: 0, to: 787, list }])
    },
    [ten, twelve] = [with_(10), with_(12)]
  assert.deepEqual([ten.data.different, ten.data.fine], [10, true])
  assert.deepEqual([twelve.data.different, twelve.data.fine], [12, false])
  assert.equal(twelve.data.reach[1].theirs.share, twelve.data.reach[1].published)
  assert.match(twelve.text.at(-1), /12 of 787/)
  assert.ok(!/NaN|undefined/.test(ten.text.join() + ten.figures['e0-known']))
})

test('E0 says why a house comes out differently, or that it does not know', () => {
  const [counted, hair, unknown] = [answered(1, false, true, false), answered(2, true, false), answered(3, true, false)]
  hair.theirs[1].way = 0.7595
  const { apart } = E0.summary([lane, { what: 'houses', from: 0, to: 3, list: [counted, hair, unknown] }]).data,
    why = (house) => apart.find((a) => a.house === house && a.width === 0.76).why
  assert.match(why(1), /counted by their rule/)
  assert.match(why(2), /0\.5 mm too narrow/)
  assert.equal(why(3), null)
})

test('a shift is as long as the way of the point that goes furthest', () => {
  const box = shape(0, [
      [0, 0],
      [2, 0],
      [2, 1],
      [0, 1]
    ]),
    { far } = push([box], { by: [0.3, 0.4] }),
    turned = push([box], { by: [0, 0], turn: Math.PI / 2, around: [0, 0] })
  near(far, 0.5, 1e-12)
  near(turned.far, Math.sqrt(2) * Math.sqrt(5), 1e-12, 'the far corner')
  near(push([shape(0, [[1, 1]], 0.2)], { by: [0, 0], turn: 1, around: [1, 1] }).far, 0, 1e-12, 'a round thing')
})

test('two shifts together open what the bound says and nothing sooner, and things that turn stay under it too', () => {
  const slides = tryBound({ cases: 250, seed: 3 }),
    turns = tryBound({ cases: 250, seed: 3, turning: true })
  for (const { opened, broken, against } of [slides, turns]) {
    assert.ok(opened > 100, `${opened} opened`)
    assert.deepEqual([broken, against], [0, []])
  }
  // It cannot be better: some shifts turn into width to the last hair.
  near(slides.tightest, 1, 1e-5)
  assert.ok(turns.tightest > 0.9 && turns.tightest <= 1 + 1e-5, `${turns.tightest}`)
})

const attacked = { what: 'bound', turning: false, cases: 250, opened: 40, broken: 0, tightest: 0.9, against: [] },
  pocket = (cm, atLeast, more) => ({ area: 1, kind: 'move', cm, atLeast, what: 'bed', sure: true, ...more }),
  asked = (k, pockets) => ({ home: `h${k}`, size: 0.5, open: 50, stuck: false, pockets })

test('H5 is described and not judged: how far from the least, and how many are close to it', () => {
  // Every third house has a shift 9 cm over the least, the others one of 1 cm, and every house a pocket that nothing opens.
  const homes = Array.from({ length: 30 }, (_, k) => asked(k, [pocket(k % 3 ? 6 : 14, 5), { area: 1, kind: 'walls' }])),
    { data, text } = E3.summary([attacked, { what: 'x', shapes: 'legs', homes }], { sizes: [0.5], tries: 0 }),
    [line] = data.sizes
  assert.equal(data.hypotheses.H5, undefined)
  assert.equal(line.over, 1)
  near(line.close, 1 / 3, 1e-9, 'of all pockets')
  near(line.closeOfOpened, 2 / 3, 1e-9)
  assert.ok(line.closeInterval[0] < 1 / 3 && line.closeInterval[1] > 1 / 3)
  assert.match(text.join(), /22 % \(10 to 33\)/)
})

test('one case under the bound, in a random room or in a house, is enough to withdraw it, and it is printed', () => {
  const judge = (...rows) => E3.summary(rows, { sizes: [0.5], tries: 5 }),
    pushed = (byChance, sound) => ({
      what: 'x',
      shapes: 'legs',
      homes: [asked(1, [pocket(6, 5, { byChance, sound })])]
    }),
    published = (cm, sound) => ({
      what: 'repairs',
      tries: 5,
      list: [{ house: 7, theirs: 30, open: false, atLeast: 5, cm, sound, byChance: 20 }]
    })
  const good = judge(attacked, pushed(5, true), published(5, true))
  assert.ok(good.data.hypotheses.H6.holds)
  assert.ok(!/withdrawn/.test(good.text.join()))
  const bad = judge({ ...attacked, broken: 1, against: [{ left: -0.01, spots: [[0, 0]] }] })
  assert.deepEqual([bad.data.hypotheses.H6.holds, bad.data.hypotheses.H6.value], [false, 1])
  assert.match(bad.text.join(), /withdrawn[^]*"left":-0\.01/)
  assert.equal(judge(attacked, pushed(4, true)).data.hypotheses.H6.holds, false)
  assert.equal(judge(attacked, published(4, true)).data.hypotheses.H6.holds, false)
  // Without room at both ends the bound says nothing.
  assert.ok(judge(attacked, pushed(4, false), published(4, false)).data.hypotheses.H6.holds)
})

const drove = (home, condition, here, there, more) => {
    const run = (share, more) => ({
      share,
      missed: { edge: 1, lanes: 0, never: 0 },
      reachable: 50,
      ate: 0.02,
      aligned: 0.01,
      perMetre: 0.01,
      passToPass: null,
      minutes: 40,
      bumps: 0,
      end: 'docked',
      ...more
    })
    return { home, condition, here: run(here), there: run(there, more) }
  },
  bodies = (n, { perfect = 0.95, white = 0.8, scan = 0.94 }, more) =>
    E4.summary(
      Array.from({ length: n }, (_, k) => [
        drove(`h${k}`, 'perfect', 0.95, perfect + k / 1000),
        drove(`h${k}`, 'white', 0.8, white + k / 1000, k ? {} : more),
        drove(`h${k}`, 'scan', 0.94, scan + k / 1000)
      ]).flat(),
      { conditions: ['perfect', 'white', 'scan'] },
      { body: 2 }
    )

test('H7 wants the size and the order, and six homes before it says anything', () => {
  const H7 = (n, there) => bodies(n, there).data.hypotheses.H7
  assert.ok(H7(6, {}).holds)
  assert.ok(!H7(6, { white: 0.85 }).holds, '5 points apart')
  assert.ok(H7(6, { scan: 0.955 }).holds, 'less than a point apart, so which comes first is chance')
  const turned = H7(6, { perfect: 0.936, scan: 0.954 })
  assert.ok(!turned.holds && turned.chance < 0.05, 'the other way round, though neither is off by 2 points')
  assert.match(turned.note, /Clearly the other way round: told its place and finds its place itself/)
  assert.match(bodies(6, { white: 0.85 }).text.join(), /the error of our simulator/)
  const five = H7(5, {})
  assert.deepEqual([five.holds, five.chance, five.n], [false, undefined, 5])
  assert.match(bodies(5, {}).text.join(), /no verdict/)
})

test('E4 counts the robots that gave up, and shows the difference with and without them', () => {
  const { data, figures, text } = bodies(6, {}, { share: 0.3, end: 'time is up' }),
    white = data.conditions.find((c) => c.condition === 'white')
  assert.deepEqual(
    [white.gaveUp, white.late],
    [
      { here: 0, there: 1 },
      { here: 0, there: 1 }
    ]
  )
  assert.deepEqual([white.all.homes, white.steady.homes], [6, 5])
  assert.ok(white.all.mean < -7 && white.steady.mean > 0)
  assert.equal((figures['e4-apart'].match(/<title>h\d: /g) ?? []).length, 18, 'every home is a dot')
  assert.ok(!/NaN|undefined/.test(text.join() + Object.values(figures).join()))
})

// ---------- the real files ----------

const here = (...names) => names.every((n) => existsSync(path.join(folder(), n)))

test(
  'all 787 ProcTHOR test houses with two rooms or more load, with every door as wide as it was',
  { skip: !here('procthor-test.jsonl.gz', 'procthor-assets.json') && 'node tools/procthor.mjs list fetches them' },
  async () => {
    const { gunzipSync } = await import('node:zlib'),
      lines = gunzipSync(await fetched('procthor-test.jsonl.gz'))
        .toString()
        .trimEnd()
        .split('\n')
        .map((l) => JSON.parse(l))
    let count = 0,
      n = 0
    for await (const home of houses('test')) {
      const source = lines[n++]
      if (source.rooms.length < 2) continue
      count++
      const wide = source.doors.map(({ holePolygon: [p, q] }) => Math.abs(q.x - p.x)).sort(),
        ways = (flat) =>
          flat.walls
            .flatMap((w) => w.openings.filter((o) => o.kind !== 'window' && o.w !== undefined))
            .map((o) => o.w)
            .sort(),
        got = ways(home.flat)
      assert.equal(got.length, wide.length, home.id)
      got.forEach((w, i) => near(w, wide[i], 0.01, home.id))
      if (count % 20) continue
      const { plan, lost } = planOf(home, ABOUT)
      assert.equal(lost, 0, home.id)
      const kept = plan.openings.map((o) => o.w)
      for (const w of wide)
        assert.ok(
          kept.some((v) => Math.abs(v - w) <= 0.01),
          `${home.id}: a door of ${w} m in the plan`
        )
    }
    assert.equal(count, 787)
  }
)

test(
  'the 80 Swiss flats load with all their floor and with every door as wide as it was',
  { skip: !here('swiss-dwellings.json') && 'node tools/swiss.mjs list fetches them' },
  async () => {
    const { source, flats } = await import('../study/homes/swiss.js'),
      { plans } = await source()
    let n = 0
    for await (const home of flats()) {
      const plan = plans[n++]
      if (n % 16 === 0) assert.equal(unfit(home), null, home.id)
      const floor = plan.areas.reduce(
          (s, { poly }) =>
            s + areaOf(Array.from({ length: poly.length / 2 }, (_, i) => [poly[2 * i], poly[2 * i + 1]])),
          0
        ),
        got = home.flat.rooms.reduce((s, r) => s + areaOf(r.poly), 0)
      near(got, floor, 0.01, home.id)
      // The corners of a door in the source against the width that came out.
      const wide = plan.doors.map((r) =>
        Math.max(Math.hypot(r[2] - r[0], r[3] - r[1]), Math.hypot(r[4] - r[2], r[5] - r[3]))
      )
      for (const d of home.doors)
        assert.ok(
          wide.some((w) => Math.abs(w - d.w) <= 0.01),
          `${home.id}: a door of ${d.w} m`
        )
    }
    assert.equal(n, 80)
  }
)

test(
  'single houses come out as published: open, shut, and the ones that differ for a reason',
  { skip: !here('procthor-test.jsonl.gz', 'procthor-assets.json') && 'node tools/procthor.mjs list fetches them' },
  async () => {
    const { shut } = await answers(),
      ask = async (h, flat) => {
        const home = await houseAt(h)
        return Object.values(reached(flat ?? boxed(home.flat), home.entrance, WIDTHS, 'theirs')).map(
          (r) => !r.shut.length
        )
      },
      said = (h) => WIDTHS.map((w) => !shut[w].includes(h))
    for (const h of [1, 20, 32, 173, 259, 653, 944]) assert.deepEqual(await ask(h), said(h), `house ${h}`)
    // A bat lies on the table of house 193. By their rule for things it stands in the way.
    assert.deepEqual(
      [await ask(193), said(193)],
      [
        [true, true, true],
        [true, false, false]
      ]
    )
    assert.deepEqual(await ask(193, (await countedByThem(193)).flat), said(193))
  }
)

test(
  'a published repair, and what would have been enough',
  { skip: !here('procthor-test.jsonl.gz', 'procthor-assets.json') && 'node tools/procthor.mjs list fetches them' },
  async () => {
    const list = await repaired(),
      got = await repair(
        list.find((r) => r.house === 714),
        5
      )
    assert.equal(got.theirs, 11)
    assert.ok(!got.open && got.sound)
    assert.ok(got.atLeast > 8 && got.cm >= got.atLeast && got.cm < got.atLeast + 2, JSON.stringify(got))
    // By their squares this one was shut. Between the shapes it is open without a shift.
    assert.ok((await repair(list.find((r) => r.house === 32))).open)
  }
)
