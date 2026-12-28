import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { check, expand } from '../src/plan/plan.js'
import { FURNITURE } from '../src/plan/furniture.js'
import { ROBOT, robotOf } from '../src/spec.js'
import { random } from '../src/vacuum.js'
import { History } from '../src/editor/history.js'
import { judge } from '../src/editor/judge.js'
import { maskPath, miniature, pathOf } from '../src/editor/drawing.js'
import {
  addRoom,
  apart,
  joinRooms,
  limit,
  meet,
  moveEdge,
  moveRoom,
  neighbours,
  removeRoom,
  sizeRoom,
  sketch,
  snapEdge
} from '../src/editor/rooms.js'
import { areaOf, collide, common, cornersOf, insideLength, outlineOf, tidy, without } from '../src/editor/shape.js'
import {
  aim,
  asDropped,
  boxOf,
  clearances,
  drop,
  joins,
  keepIn,
  seatDock,
  settle,
  sized,
  stretch,
  turned,
  twin
} from '../src/editor/things.js'
import { TEXT, unnamed } from '../src/editor/text.js'
import { plan as drawn } from './worlds.js'

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, why || `${a} is not ${b}`)
const plan = (rooms, more = {}) => ({
  flatbot: 1,
  name: 'Test',
  height: 2.6,
  rooms: rooms.map((rects, i) => ({ name: `R${i}`, floor: 'oak', rects })),
  openings: [],
  furniture: [],
  ...more
})
// Two rooms side by side with a door between them: 4 × 4 m each, wall middle to wall middle.
const two = (more) => plan([[[0, 0, 4, 4]], [[4, 0, 8, 4]]], { openings: [{ kind: 'door', at: [4, 2] }], ...more })
const edge = (p, i, axis, side) => outlineOf(p.rooms[i].rects).find((e) => e.axis === axis && e.side === side)
const L = [
  [0, 0, 4, 3],
  [0, 3, 2, 5]
]

test('shapes: outline, area and inside measures', () => {
  const box = [[0, 0, 4.12, 3.12]]
  assert.equal(outlineOf(box).length, 4)
  assert.equal(cornersOf(outlineOf(box)).length, 4)
  near(areaOf(box), 12)
  for (const e of outlineOf(box)) near(insideLength(box, e), e.axis ? 4 : 3)

  assert.equal(outlineOf(L).length, 6, 'an L has six walls')
  assert.equal(cornersOf(outlineOf(L)).length, 6)
  // Measured by hand: 3.88 × 2.88 above, 1.88 × 2 below.
  near(areaOf(L), 3.88 * 2.88 + 1.88 * 2)
  const inner = outlineOf(L).find((e) => e.axis === 1 && e.at === 3)
  near(insideLength(L, inner), 2, 'half a wall less at one end, half a wall more at the corner that points in')
})

test('shapes: cutting and tidying', () => {
  const left = without([[0, 0, 4, 4]], [2, 0, 4, 2])
  near(
    left.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0),
    12
  )
  assert.equal(tidy(left).length, 2)
  assert.deepEqual(
    tidy([
      [0, 0, 2, 2],
      [2, 0, 4, 2]
    ]),
    [[0, 0, 4, 2]]
  )
  assert.equal(tidy([[0, 0, 0.2, 2]]), null, 'too thin for a plan')
  assert.equal((pathOf(L).match(/[ML]/g) || []).length, 6, 'one loop, no seam')
})

test('drawing a room: round sizes inside, clicks onto neighbours, never over them', () => {
  const p = plan([[[0, 0, 4, 4]]])
  const free = sketch(p, [6.02, 1.01], [9.33, 4.08])
  assert.deepEqual(free.rect.slice(0, 2), [6, 1])
  near((free.rect[2] - free.rect[0] - 0.12) % 0.05 < 1e-6 ? 0 : ((free.rect[2] - free.rect[0] - 0.12) % 0.05) - 0.05, 0)
  assert.ok(free.ok)

  const beside = sketch(p, [4.05, 0.06], [7, 3.94])
  assert.equal(beside.rect[0], 4)
  assert.equal(beside.rect[1], 0)
  assert.equal(beside.rect[3], 4)

  const over = sketch(p, [6, 1], [2, 3])
  assert.equal(over.rect[0], 4, 'stops at the wall')
  assert.equal(sketch(p, [6, 1], [6.2, 3]).ok, false, 'too narrow')
})

test('drawing inside a room cuts it in two', () => {
  const p = plan([[[0, 0, 6, 4]]], { furniture: [{ type: 'chair', at: [1, 1] }] }),
    s = sketch(p, [4, 0.02], [6.04, 2.12])
  assert.equal(s.host, 0)
  assert.ok(s.ok)
  const next = addRoom(p, s, { name: 'Bathroom' })
  assert.equal(next.rooms.length, 2)
  near(areaSum(next), 24)
  assert.equal(overlaps(next), 0)
  assert.equal(outlineOf(next.rooms[0].rects).length, 6)
  assert.equal(sketch(p, [0, 0], [6, 4]).ok, false, 'nothing would be left')
  assert.equal(p.rooms.length, 1, 'the old plan is untouched')
})

test('moving a wall takes the neighbour, the door and the furniture along', () => {
  const p = two({
      furniture: [
        { type: 'wardrobe', at: [3.64, 1], rot: 90 },
        { type: 'chair', at: [1, 1] }
      ]
    }),
    next = moveEdge(p, 0, edge(p, 0, 0, 1), 5)
  assert.deepEqual(
    next.rooms.map((r) => r.rects[0]),
    [
      [0, 0, 5, 4],
      [5, 0, 8, 4]
    ]
  )
  assert.deepEqual(next.openings[0].at, [5, 2])
  assert.deepEqual(next.furniture[0].at, [4.64, 1], 'stood against the wall')
  assert.deepEqual(next.furniture[1].at, [1, 1], 'stood free')

  const pushed = moveEdge(p, 0, edge(p, 0, 0, 1), 1)
  near(boxOf(pushed.furniture[1])[2], 0.94, 'the wall pushes the chair ahead of it')
  near(moveEdge(p, 0, edge(p, 0, 0, 1), 9).rooms[1].rects[0][0], 7.58, 'the neighbour keeps 30 cm')
})

test('moving an outside wall stops at the next room, and only then can both move', () => {
  const p = plan([[[0, 0, 4, 4]], [[6, 0, 9, 4]]]),
    next = moveEdge(p, 0, edge(p, 0, 0, 1), 7)
  assert.equal(next.rooms[0].rects[0][2], 6)
  const both = moveEdge(next, 0, edge(next, 0, 0, 1), 7)
  assert.equal(both.rooms[0].rects[0][2], 7)
  assert.equal(both.rooms[1].rects[0][0], 7)
})

test('one long wall over two rooms moves as a whole', () => {
  const p = plan([[[0, 0, 4, 2]], [[0, 2, 4, 4]], [[4, 0, 8, 4]]]),
    next = moveEdge(p, 0, edge(p, 0, 0, 1), 3)
  assert.equal(next.rooms[1].rects[0][2], 3)
  assert.equal(next.rooms[2].rects[0][0], 3)
  assert.equal(overlaps(next), 0)
})

test('an L-shaped room can be stretched at every wall', () => {
  const p = plan([L])
  for (const e of outlineOf(L)) {
    const next = moveEdge(p, 0, e, e.at + e.side * 0.5)
    assert.ok(areaOf(next.rooms[0].rects) > areaOf(L), `${e.axis} ${e.at}`)
    check(next)
  }
})

test('a wall clicks onto other lines, or onto round sizes', () => {
  const p = plan([[[0, 0, 4, 4]], [[0, 4, 5, 8]]])
  assert.equal(snapEdge(p, 0, edge(p, 0, 0, 1), 4.94), 5)
  near(snapEdge(p, 0, edge(p, 0, 0, 1), 4.51), 4.52)
  assert.equal(sizeRoom(p, 0, 0, 3).rooms[0].rects[0][2], 3.12)
})

test('moving a room: carries what is in it, slides along others, never lands on them', () => {
  const p = two({ furniture: [{ type: 'bed', at: [6, 1.1] }], dock: { at: [7.89, 2], heading: 180 } }),
    away = moveRoom(p, 1, [2, 1])
  assert.deepEqual(away.rooms[1].rects[0], [6, 1, 10, 5])
  assert.deepEqual(away.furniture[0].at, [8, 2.1])
  assert.deepEqual(away.dock.at, [9.89, 3])
  assert.deepEqual(away.openings[0].at[1], 3)
  assert.equal(away.openings[0].kind, 'entry', 'a door that now leads outside is a front door')

  const onto = moveRoom(p, 1, [-1.5, 0.4])
  assert.equal(overlaps(onto), 0)
  assert.equal(moveRoom(p, 1, [0, 0]), p)
})

test('joining two rooms removes the wall and its door', () => {
  const p = two()
  assert.deepEqual(neighbours(p, 0), [1])
  const next = joinRooms(p, 0, 1)
  assert.deepEqual(
    next.rooms.map((r) => r.rects),
    [[[0, 0, 8, 4]]]
  )
  assert.equal(next.openings.length, 0)

  const l = joinRooms(plan([[[0, 0, 4, 3]], [[0, 3, 2, 5]]]), 1, 0)
  assert.equal(l.rooms.length, 1)
  assert.equal(l.rooms[0].name, 'R1')
  assert.equal(outlineOf(l.rooms[0].rects).length, 6)
})

test('deleting a room takes its doors and furniture, and leaves the others alone', () => {
  const p = two({
      openings: [
        { kind: 'door', at: [4, 2] },
        { kind: 'window', at: [2, -0.09] },
        { kind: 'window', at: [6, -0.09] }
      ],
      furniture: [
        { type: 'bed', at: [6, 1.1] },
        { type: 'chair', at: [1, 1] }
      ]
    }),
    next = removeRoom(p, 1)
  assert.deepEqual(
    next.openings.map((o) => o.at),
    [[2, -0.09]]
  )
  assert.deepEqual(
    next.furniture.map((f) => f.type),
    ['chair']
  )
  assert.deepEqual(expand(next).problems, [])
})

test('rooms on top of each other in a file are cut apart, and the walls stay where they were', () => {
  const heap = plan([[[0, 0, 4, 3]], [[2, 1, 6, 4]], [[1, 1, 2, 2]], L.map((q) => q.map((v) => v + 10))]),
    clean = apart(heap)
  assert.equal(overlaps(clean), 0)
  assert.deepEqual(clean.rooms[0], heap.rooms[0], 'the first one keeps its floor')
  assert.equal(clean.rooms.length, 3, 'a room that lies completely under another one is not there at all')
  near(areaSum(clean), 12 + 12 - 4 + 16)
  assert.deepEqual(expand(clean).walls, expand(heap).walls)
  assert.equal(apart(clean), clean, 'nothing to do, nothing changed')
})

test('what could not be saved is not drawn', () => {
  const p = two(),
    much = (key, item, n) => ({ ...p, [key]: Array(n).fill(item) }),
    broken = [
      [moveEdge(p, 1, edge(p, 1, 0, 1), 61), 'tooFar'],
      [plan([[[-61, 0, -57, 4]]]), 'tooFar'],
      [much('furniture', { type: 'sofa', at: [2, 2] }, 401), 'tooMany'],
      [much('walls', { from: [1, 1], to: [2, 1] }, 201), 'tooMany'],
      [much('rooms', p.rooms[0], 61), 'tooMany']
    ]
  assert.equal(limit(p), null)
  assert.equal(limit({ ...p, rooms: [], openings: [] }), null, 'an empty mat')
  for (const [bad, why] of broken) {
    assert.equal(limit(bad), why)
    assert.throws(() => check(bad))
  }
})

test('an inner wall joins the walls it nearly touches', () => {
  const p = two()
  assert.deepEqual(meet(p, [2, 0.1]), [2, 0])
  assert.deepEqual(meet(p, [2, 3.85], [2, 0]), [2, 4])
  assert.deepEqual(meet(p, [2, 1.6], [2, 0]), [2, 1.6], 'ends free in the room')
  assert.deepEqual(meet(p, [0.15, 2], [0.15, 1]), [0.15, 2], 'stays parallel to the wall beside it')
})

test('openings land in walls, clear of corners and of each other', () => {
  const p = plan([[[0, 0, 6, 3]], [[0, 3, 3, 6]], [[3, 3, 6, 6]]])
  const door = aim(p, { kind: 'door' }, [2.9, 3.02])
  assert.equal(door.opening.at[1], 3)
  assert.ok(Math.abs(door.opening.at[0] - 3) >= 0.06 + 0.425, 'not across the wall that meets it')
  assert.equal(aim(p, { kind: 'door' }, [1.5, 0]).opening.kind, 'entry')
  assert.equal(aim(p, { kind: 'entry' }, [1.5, 3]).opening.kind, 'door')
  assert.equal(aim(p, { kind: 'passage' }, [1.5, 0]), null, 'a passage does not lead outside')
  assert.equal(aim(p, { kind: 'window' }, [1.5, 1.5]), null, 'no wall near')

  const full = { ...p, openings: [{ kind: 'window', at: [3, -0.09], w: 5 }] }
  assert.equal(aim(full, { kind: 'window' }, [3, 0]), null, 'the wall is full')
  const moved = aim(p, { kind: 'window', w: 9 }, [3, 0])
  assert.ok(moved.w < 6, 'gets narrower when the wall is short')
  for (const o of [door, moved]) assert.deepEqual(expand({ ...p, openings: [o.opening] }).problems, [])
})

test('settling leaves a good plan exactly as it is', () => {
  for (const p of [drawn('two-bedroom'), two()]) {
    const next = settle(p)
    p.openings.forEach((o, i) => assert.equal(next.openings[i], o))
  }
})

test('furniture turns its back to the wall, lines up and stays out of walls', () => {
  const p = plan([[[0, 0, 5, 4]]], { furniture: [{ type: 'fridge', at: [1, 0.39] }] }),
    at = (type, x, y) => drop(p, { type }, [x, y]).item
  assert.deepEqual(at('sofa', 2.5, 0.6), { type: 'sofa', at: [2.5, 0.535] })
  assert.equal(at('sofa', 4.4, 2).rot, 90)
  assert.equal(at('sofa', 2.5, 3.4).rot, 180)
  assert.equal(at('sofa', 0.5, 2).rot, 270)
  assert.deepEqual(at('sofa', 2.52, 2.01).at, [2.5, 2], 'in the middle it only keeps to the grid')
  assert.equal(at('diningTable', 2.5, 0.6).rot, undefined, 'a table has no back')
  near(at('counter', 2.55, 0.4).at[0], 2.5, 'edge to edge with the fridge')
  const corner = at('bed', 4.6, 0.7),
    box = boxOf(corner)
  assert.ok(box[0] >= 0.06 - 1e-6 && box[1] >= 0.06 - 1e-6 && box[2] <= 4.94 + 1e-6 && box[3] <= 3.94 + 1e-6)
  assert.deepEqual(drop(p, { type: 'sofa' }, [2.512, 0.613], { free: true }).item.at, [2.512, 0.613])
})

test('big pieces stand side by side, not in each other, and stay the way somebody turned them', () => {
  const p = plan([[[0, 0, 6, 4]]], { furniture: [{ type: 'counter', at: [1.26, 0.37] }] }),
    fridge = { type: 'fridge', at: [3, 2] }
  assert.deepEqual(drop(p, fridge, [2.6, 0.5]).item, { type: 'fridge', at: [2.76, 0.39] }, 'the counter ends at 2.46')
  assert.deepEqual(drop(p, fridge, [1, 0.5]).item.at, [1, 0.39], 'right on top of it nobody can guess')
  assert.deepEqual(drop(p, fridge, [2.6, 0.5], { free: true }).item.at, [2.6, 0.5])
  assert.deepEqual(drop(p, { type: 'chair', at: [1, 0.8] }, [1, 0.8]).item.at, [1, 0.8], 'chairs go under things')

  const aside = { ...fridge, at: [4, 0.36], rot: 90 } // its side is to the wall
  assert.ok(asDropped(p, { ...fridge, at: [4, 0.39] }, -1))
  assert.ok(!asDropped(p, aside, -1))
  assert.equal(drop(p, aside, [4.5, 0.4], { turn: false }).item.rot, 90)
  assert.equal(drop(p, aside, [4.5, 0.4]).item.rot, undefined, 'left alone it turns its back to the wall')
})

test('a kitchen counter is cut to a short wall, once', () => {
  const small = plan([[[0, 0, 2.24, 3]]]),
    { item } = drop(small, { type: 'counter' }, [1, 0.2])
  assert.deepEqual(item, { type: 'counter', at: [1.12, 0.37], size: [2.12, 0.62] })
  assert.equal(
    drop(small, { type: 'counter' }, [0.2, 1.5]).item.size,
    undefined,
    'the long wall has room for all of it'
  )
  assert.equal(drop(small, { type: 'counter', at: [1, 1] }, [1, 0.2], { index: 0 }).item.size, undefined)
})

test('stretching holds the other side; typing a size holds the back', () => {
  const p = plan([[[0, 0, 8, 4]]]),
    item = { type: 'wardrobe', at: [3, 0.36] },
    wide = stretch(p, item, [1, 0], [5, 0.4])
  near(boxOf(wide)[0], boxOf(item)[0])
  near(wide.size[0], 3)
  near(boxOf(stretch(p, item, [1, 0], [7.9, 0.4]))[2], 7.94, 'reaches the wall exactly')
  const deep = sized(item, [2, 0.4])
  near(boxOf(deep)[1], 0.06)
  assert.equal(sized(deep, FURNITURE.wardrobe.size).size, undefined, 'the usual size needs no words')
  assert.deepEqual(turned({ type: 'bed', at: [1, 1], rot: 270 }, 360), { type: 'bed', at: [1, 1] })
  const side = turned(sized(item, [2, 0.4]), 90)
  near(boxOf(sized(side, [1, 0.6]))[2], boxOf(side)[2], 'also when it is turned')
})

test('a copy stands beside the original', () => {
  const p = plan([[[0, 0, 5, 4]]], { furniture: [{ type: 'chair', at: [1, 1] }] }),
    copy = twin(p, 0)
  assert.deepEqual(copy.at, [1.44, 1])
  assert.equal(
    twin({ ...p, furniture: [{ type: 'bed', at: [4.14, 1.09] }] }, 0).at[0],
    2.54,
    'to the left when the right is full'
  )
})

test('the dock keeps to walls and out of doorways', () => {
  const p = two(),
    d = seatDock(p, [3.8, 2])
  near(d.at[0], 3.88)
  assert.equal(d.heading, 180)
  assert.ok(Math.abs(d.at[1] - 2) > 0.5)
  assert.equal(judge({ ...p, dock: d }, ROBOT).findings.length, 0)
})

test('clearances say how much room is left on each side', () => {
  const p = plan([[[0, 0, 4, 4]]], {
      furniture: [
        { type: 'wardrobe', at: [1.06, 0.36] },
        { type: 'bed', at: [3.1, 1.09] }
      ]
    }),
    [gap] = clearances(p, 0).filter((c) => c.axis === 0)
  near(gap.gap, 0.24)
})

test('undo and redo', () => {
  const h = new History('a')
  assert.equal(h.undo(), false)
  h.put('b')
  h.put('c', 'nudge')
  h.put('d', 'nudge')
  assert.equal(h.put('d'), false, 'nothing changed')
  h.undo()
  assert.equal(h.now, 'b', 'taps in a row are one step')
  h.redo()
  assert.equal(h.now, 'd')
  h.undo()
  h.put('e')
  assert.equal(h.redo(), false)
  h.undo()
  h.undo()
  assert.equal(h.now, 'a')
})

test('the judge finds a door that is too narrow, and says how much is missing', () => {
  const good = judge(two(), ROBOT)
  assert.deepEqual(good.findings, [])
  assert.ok(good.reached / good.open > 0.95)

  const tight = judge(
      two({ openings: [{ kind: 'door', at: [4, 2], w: 0.31 }], dock: { at: [0.12, 2], heading: 0 } }),
      ROBOT
    ),
    [f] = tight.findings
  assert.equal(f.kind, 'gap')
  assert.equal(f.gap, 0.31)
  assert.deepEqual(f.rooms, [1])
  assert.equal(f.cause.opening, 0)
  assert.equal(
    TEXT.en.findings.gap({ rooms: ['Bathroom'], whole: true, cause: f.cause, gap: 31, wide: 34, need: 38 }),
    'The robot cannot reach the bathroom: the door leaves 31 cm, and a robot 34 cm across needs 38 cm.'
  )
  assert.ok(maskPath(tight.mask, tight.grid).startsWith('M'))
  assert.deepEqual(judge(two({ openings: [{ kind: 'door', at: [4, 2], w: 0.31 }] }), robotOf(25, 8)).findings, [])
})

test('the judge names what makes a gap between furniture', () => {
  const split = (...furniture) =>
    judge(plan([[[0, 0, 5, 3]]], { furniture, dock: { at: [0.12, 1.5], heading: 0 } }), ROBOT).findings.find(
      (f) => f.kind === 'gap'
    )
  const beside = split({ type: 'wardrobe', at: [3, 1.35], rot: 90, size: [2.58, 0.6] })
  assert.deepEqual(beside.cause.things, [0, 'wall'])
  near(beside.gap, 0.3)
  assert.equal(beside.whole, false)

  const between = split(
    { type: 'wardrobe', at: [3, 0.66], rot: 90, size: [1.2, 0.6] },
    { type: 'bookshelf', at: [3, 2.25], rot: 90, size: [1.38, 0.32] }
  )
  assert.deepEqual(between.cause.things, [0, 1])
  near(between.gap, 0.3)
  assert.match(
    TEXT.pl.findings.gap({
      rooms: ['Sypialnia'],
      area: '5,1',
      cause: { things: ['wardrobe', 'bookshelf'] },
      gap: 30,
      wide: 34,
      need: 38
    }),
    /^Sypialnia: do 5,1 m² robot nie dojedzie, bo między szafą a regałem jest 30 cm, a robot o średnicy 34 cm potrzebuje 38 cm\.$/
  )

  const snug = split({ type: 'wardrobe', at: [3, 1.315], rot: 90, size: [2.51, 0.6] })
  assert.deepEqual(
    snug.cause.things,
    [0, 'wall'],
    'as wide as the robot is not enough, and that is not the fault of the dock'
  )
  near(snug.gap, 0.37)
  near(snug.need, 0.38)
})

test('the judge notices rooms without a door, a blocked dock and no place for one', () => {
  assert.deepEqual(
    judge(two({ openings: [] }), ROBOT).findings.map((f) => f.kind),
    ['closed']
  )
  const row = plan([0, 4, 8].map((x) => [[x, 0, x + 4, 4]]))
  assert.deepEqual(
    judge(row, ROBOT).findings.map((f) => f.rooms.length),
    [2],
    'one sentence for all of them'
  )
  const plugged = judge(
    two({ dock: { at: [0.12, 2], heading: 0 }, furniture: [{ type: 'wardrobe', at: [4.36, 2], rot: 270 }] }),
    ROBOT
  )
  assert.deepEqual(plugged.findings, [{ kind: 'shut', room: 1, things: [0] }])
  assert.ok(plugged.mask.some(Boolean), 'the whole room is hatched')
  const shut = two({ dock: { at: [0.12, 2], heading: 0 }, furniture: [{ type: 'wardrobe', at: [0.6, 2], rot: 270 }] })
  assert.equal(judge(shut, ROBOT).findings[0].kind, 'stuck')
  assert.equal(judge(plan([[[0, 0, 0.6, 0.6]]]), ROBOT).findings[0].kind, 'no-dock')
  assert.deepEqual(judge({ ...plan([]), rooms: [] }, ROBOT).findings, [])
  const lost = judge(
    two({
      furniture: [{ type: 'chair', at: [20, 2] }],
      openings: [
        { kind: 'passage', at: [0, 2] },
        { kind: 'door', at: [4, 2] }
      ]
    }),
    ROBOT
  )
  assert.deepEqual(lost.findings.map((f) => f.kind).sort(), ['lost', 'outside'])
})

test('every sentence exists in both languages', () => {
  const keys = (o, path = '') =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${path}${k}.`) : [path + k]
    )
  assert.deepEqual(keys(TEXT.en).sort(), keys(TEXT.pl).sort())
  assert.equal(TEXT.en.shortcuts.length, TEXT.pl.shortcuts.length)
  const gap = { rooms: ['Hall'], whole: true, area: '5', gap: 30, wide: 34, need: 38 },
    sides = [...Object.keys(FURNITURE), 'wall']
  for (const { findings } of [TEXT.en, TEXT.pl])
    for (const a of sides)
      for (const b of [...sides, 'dock'])
        assert.match(findings.gap({ ...gap, cause: { things: [a, b] } }), /^[^{}]*30 cm[^{}]*38 cm\.$/)
})

test('a room that nobody has named is known in both languages', () => {
  assert.ok(unnamed(TEXT.en.newRoom(3)) && unnamed(TEXT.pl.newRoom(12)))
  assert.ok(!unnamed('Room for guests') && !unnamed('Kitchen'))
  assert.match(TEXT.pl.total(3, '40 m²'), /^3 pomieszczenia/)
  assert.match(TEXT.pl.total(12, '90 m²'), /^12 pomieszczeń/)
})

test('drawings of furniture and plans hold no broken numbers', () => {
  const all = plan([[[0, 0, 30, 9]]], {
    furniture: Object.keys(FURNITURE).flatMap((type, i) => [
      { type, at: [1 + i, 2] },
      { type, at: [1 + i, 5], rot: 30, size: [0.3, 0.3] }
    ])
  })
  for (const svg of [miniature(all), miniature(drawn('two-bedroom'))])
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
})

test('every piece of furniture has its shape in the picture', () => {
  // Read, not imported: it asks for three.js by the name that only the pages know.
  const code = readFileSync(new URL('../src/view/shapes.js', import.meta.url), 'utf8')
  for (const type of Object.keys(FURNITURE))
    assert.ok(new RegExp(`^  ${type}(\\(k, p\\) \\{|: \\(k, p\\) =>)`, 'm').test(code), type)
})

test('a thousand clumsy moves never break a flat', () => {
  const r = random(11),
    pick = (list) => list[Math.floor(r() * list.length)],
    by = (n) => (r() - 0.5) * n
  let p = drawn('two-bedroom')
  for (let n = 0; n < 1000; n++) {
    const i = Math.floor(r() * p.rooms.length),
      f = Math.floor(r() * p.furniture.length),
      what = Math.floor(r() * 7),
      before = p
    if (what < 2) {
      const e = pick(outlineOf(p.rooms[i].rects))
      p = moveEdge(p, i, e, snapEdge(p, i, e, e.at + by(3)))
    } else if (what === 2) p = moveRoom(p, i, [by(4), by(4)])
    else if (what === 3) {
      const [a, b, c, d] = pick(p.rooms[i].rects),
        s = sketch(p, [a + r() * (c - a), b + r() * (d - b)], [a + by(6), b + by(6)])
      if (s.ok && p.rooms.length < 14) p = addRoom(p, s, { name: `N${n}` })
    } else if (what === 4 && p.rooms.length > 5)
      p = r() < 0.5 && neighbours(p, i).length ? joinRooms(p, i, neighbours(p, i)[0]) : removeRoom(p, i)
    else if (what === 5) {
      const s = aim(p, { kind: pick(['door', 'passage', 'window', 'entry']) }, [by(20), by(20)], { reach: 3 })
      if (s && p.openings.length < 40) p = { ...p, openings: [...p.openings, s.opening] }
    } else if (f < p.furniture.length) {
      const { item } = drop(p, p.furniture[f], [p.furniture[f].at[0] + by(4), p.furniture[f].at[1] + by(4)], {
        index: f
      })
      p = { ...p, furniture: p.furniture.map((o, k) => (k === f ? keepIn(p, item) : o)) }
    }
    const why = `move ${n}, kind ${what}`
    assert.equal(overlaps(p), 0, `${why}: rooms overlap`)
    if (p.rooms.length) assert.doesNotThrow(() => check(p), why)
    assert.ok(joins(p).length >= p.openings.length - expand(p).problems.length, why)
    if (what === 5 && p !== before)
      assert.deepEqual(
        expand(p)
          .problems.map((q) => q.index)
          .filter((k) => k === p.openings.length - 1),
        [],
        why
      )
  }
})

function areaSum(p) {
  return p.rooms.flatMap((r) => r.rects).reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0)
}
function overlaps(p) {
  const all = p.rooms.flatMap((r) => r.rects)
  return all.reduce((s, a, i) => s + all.slice(i + 1).reduce((t, b) => t + (collide(a, b) ? common(a, b) : 0), 0), 0)
}
