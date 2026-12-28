// The brains in src/brains: that they clean, that luck can be repeated, here and on the page, and that somebody else's broken brain is
// only their problem.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { races } from '../tools/bench.mjs'
import { Worker } from 'node:worker_threads'
import { forgotten, importIn, pack, unpack } from '../src/arena/brainfile.js'
import { NOTE, Runner } from '../src/arena/runner.js'
import { BRAINS, contestant, racer } from '../src/brains/index.js'
import { Contestant, inDock } from '../src/brains/pilot.js'
import { check } from '../src/plan/plan.js'
import { worldFrom } from '../src/world.js'

const world = worldFrom(check(JSON.parse(await readFile(new URL('../plans/studio.json', import.meta.url)))))
const live = (robot, minutes) => {
  while (robot.time < minutes * 60 && robot.phase === 'run') robot.step()
  return robot
}
const run = (brain, minutes = 1) => live(new Contestant(world, brain, { seed: 1 }), minutes)

test('every brain cleans what its kind should', async () => {
  // [least share of the floor, most bumps, minutes]. The old ways never finish, so for them it is what half an hour gives.
  const expected = {
    bounce: [0.6, Infinity, 30],
    spiral: [0.55, Infinity, 30],
    greedy: [0.93, 8, 60],
    snake: [0.93, 8, 60],
    ba: [0.85, 8, 60], // whoever thinks in tiles leaves a strip along most walls
    stc: [0.85, 8, 60],
    first: [0.6, 8, 60]
  }
  assert.deepEqual(Object.keys(expected), Object.keys(BRAINS))
  const names = Object.keys(expected),
    results = await races(names.map((brain) => ({ where: 'studio', brain, seed: 1, minutes: expected[brain][2] })))
  results.forEach((r, k) => {
    const [floor, bumps] = expected[names[k]]
    assert.equal(r.error, null, names[k])
    assert.ok(r.cleaned >= floor, `${names[k]} cleaned ${r.cleaned}`)
    assert.ok(r.bumps <= bumps, `${names[k]} bumped ${r.bumps} times`)
    if (bumps < Infinity) assert.ok(r.minutes < 60, `${names[k]} never finished`)
  })
})

test('nobody gets wedged between two things', async () => {
  // Three runs that once did.
  const runs = [
    ['family', 'greedy', 3],
    ['random:1', 'greedy', 1],
    ['random:24', 'snake', 1]
  ]
  const results = await races(runs.map(([where, brain, seed]) => ({ where, brain, seed, minutes: 60 })))
  results.forEach((r, k) => {
    assert.ok(r.docked && r.cleaned > 0.92, `${runs[k]}: ${r.cleaned}, docked: ${r.docked}`)
    assert.ok(r.bumps < 15, `${runs[k]}: ${r.bumps} bumps`)
  })
})

test('the same seed gives the same run, another seed another one', () => {
  for (const name of ['bounce', 'first']) {
    const [a, b, c] = [3, 3, 4].map((seed) => live(contestant(world, BRAINS[name], seed), 5))
    assert.deepEqual([a.x, a.y, a.th, a.coveredAll], [b.x, b.y, b.th, b.coveredAll])
    assert.notDeepEqual([a.x, a.y], [c.x, c.y])
  }
})

test('the sines that are the same in every browser are right', () => {
  assert.doesNotMatch(String(Math.sin), /native/)
  for (let a = -3.14; a < 3.14; a += 0.01) {
    const x = Math.cos(a),
      y = Math.sin(a)
    assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-15)
    assert.ok(Math.abs(Math.atan2(y * 3, x * 3) - a) < 4e-15)
  }
  assert.deepEqual(
    [Math.sin(Math.PI / 6).toFixed(15), Math.atan(1), Math.atan2(0, -1)],
    ['0.500000000000000', Math.PI / 4, Math.PI]
  )
})

test('the page and the command line see the same race, whether the robot knows its place or not', async () => {
  for (const [senses, minutes] of [
    [{}, 60],
    [{ sense: 'vacuum', locate: 'scan' }, 5]
  ]) {
    const [bench] = await races([{ where: 'studio', brain: 'greedy', seed: 7, minutes, ...senses }]),
      page = new Runner(racer(world, 'greedy', 7, senses)),
      last = []
    let ms = 0
    for (let until = 0; !page.over && until < minutes * 60; until += 13.7)
      last.push(...page.advance(Math.min(until + 13.7, minutes * 60 - 0.025), 3, () => (ms += 0.01)).notes) // in odd pieces
    while (page.time < minutes * 60 - 0.025) last.push(...page.advance(minutes * 60 - 0.025, 1e9, () => 0).notes)
    const [x, y, , cleaned, metres, bumps, ownX, ownY, , believed] = last.slice(-NOTE)
    assert.deepEqual(
      [cleaned, believed, metres, bumps],
      [Math.fround(bench.cleaned), Math.fround(bench.believed), Math.fround(bench.metres), bench.bumps]
    )
    assert.equal(x === ownX && y === ownY, !senses.locate)
    assert.equal(bench.docked, minutes === 60)
    if (page.over) assert.deepEqual([page.over.time / 60, page.over.docked], [bench.minutes, bench.docked])
  }
})

test('it says where it would fit, and drives along places of its own choosing', () => {
  let here, wall, unseen, aside, way, no, went, ended
  const robot = run(function* (robot) {
    yield* robot.forward(1)
    here = robot.stand([robot.x, robot.y])
    unseen = robot.stand([-50, -50], 0.2)
    const ahead = robot.look() + robot.radius // the middle of the robot to the wall
    wall = robot.stand(robot.point(ahead))
    aside = robot.stand(robot.point(ahead - 0.15), 0.1)
    way = robot.clear(robot.home, robot.point(0))
    no = robot.clear(robot.home, robot.point(ahead + 1))
    went = yield* robot.follow([robot.point(-0.3), robot.point(-0.3, 0.1), robot.point(0)])
    ended = [robot.x, robot.y]
    went &&= !(yield* robot.follow([robot.point(ahead + 1)]))
  })
  assert.equal(robot.error, null)
  assert.deepEqual([wall, unseen, way, no, went], [null, null, true, false, true])
  assert.ok(Math.hypot(ended[0] - here[0], ended[1] - here[1]) < 0.03)
  if (aside) assert.ok(world.clearance(...aside) >= robot.spec.radius)
})

test('goTo gets there, says so, and dock parks it', () => {
  let went, lost, parked
  const robot = run(function* (robot) {
    yield* robot.forward(1)
    went = yield* robot.goTo(robot.home)
    lost = yield* robot.goTo(-50, -50)
    parked = yield* robot.dock()
  })
  assert.deepEqual([went, lost, parked, inDock(robot), robot.phase, robot.bumps], [true, false, true, true, 'done', 0])
})

test('it knows only the rooms it has seen, and can stay in one', () => {
  let here, far, spot, room
  run(function* (robot) {
    here = robot.room()
    far = robot.room(-50, -50)
    spot = robot.dirty(here)
    room = robot.room(spot)
  })
  assert.ok(Number.isInteger(here))
  assert.deepEqual([far, room], [null, here])
})

test('a move without the star works as well', () => {
  const robot = run(function* (robot) {
    yield robot.forward(0.5)
    yield robot.turn(90)
  })
  assert.ok(Math.abs(robot.travelled - 0.5) < 0.03)
  assert.equal(robot.phase, 'done')
})

test('a brain that breaks stops its robot and keeps the message', () => {
  const thrown = run(function* (robot) {
    yield* robot.wait(1)
    throw new Error('ouch')
  })
  assert.deepEqual([thrown.phase, thrown.error.message], ['failed', 'ouch'])
  assert.ok(thrown.time >= 1)
  thrown.step() // and nothing more happens
  assert.equal(thrown.phase, 'failed')

  const text = run(() => {
    throw 'just text'
  })
  assert.equal(text.error.message, 'just text')
  assert.match(run(async () => {}).error.message, /function\*/)
  assert.match(run('not a brain').error.message, /function\*/)
})

test('a slip gets an answer in plain words', () => {
  const says = (move) =>
    run(function* (robot) {
      yield* move(robot)
    }).error?.message
  assert.equal(
    says((robot) => robot.turn(0 / 0)),
    'robot.turn() needs a number, not NaN'
  )
  assert.equal(
    says((robot) => robot.turn('90')),
    "robot.turn() needs a number, not '90'"
  )
  assert.equal(
    says((robot) => robot.goTo(null)),
    'robot.goTo() needs a place, not null'
  )
  assert.equal(
    says((robot) => robot.turnLeft(90)),
    'There is no robot.turnLeft'
  )
  assert.equal(
    says((robot) => robot.drive(0.3)),
    undefined
  ) // not a move, but nobody minds
  const code = (body) => `export default function* a(robot) {\n${body}\n}`
  assert.deepEqual(forgotten(code('  yield* robot.forward()\n  robot.turn(90)')), {
    reason: 'forgotten',
    line: 3,
    move: 'turn'
  })
  for (const slip of [
    'if (robot.bumped) robot.back()',
    'while (robot.sweep() > 0.3) yield',
    'if (!robot.goTo(spot)) return',
    'const way = robot.forward(1)'
  ])
    assert.equal(forgotten(code(slip))?.line, 2, slip)
  for (const fine of [
    'yield* robot.turn(90)',
    'yield robot.turn(90)',
    'const way = yield* robot.forward(1)',
    'while ((yield* robot.sweep()) > 0.3) yield* robot.turn(side)',
    'yield* side ? robot.turn(90) : robot.turn(-90)',
    '// robot.turn(90)',
    'const go = () => robot.turn(90)',
    'robot.drive(0.3)'
  ])
    assert.equal(forgotten(code(fine)), null, fine)
})

test('a brain survives the trip in a link, a damaged or swollen link is refused', async () => {
  const code = await readFile(new URL('../src/brains/snake.js', import.meta.url), 'utf8')
  assert.equal(await unpack(await pack(code + 'zażółć')), code + 'zażółć')
  assert.equal(await unpack('not a brain'), null)
  assert.equal(await unpack(await pack('a'.repeat(1e6))), null)
})

test('a file with an endless brain is stopped, a file that throws is reported', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'brain-')),
    file = async (name, code) => {
      await writeFile(join(dir, name), code)
      return { where: 'studio', brain: name, file: join(dir, name), seed: 1, minutes: 1 }
    }
  try {
    const [endless, throws, broken, fine] = await races(
      [
        await file('endless.mjs', 'export default function* endless() { while (true) {} }'),
        await file('throws.mjs', 'export default function* throws(robot) { yield* robot.wait(1); robot.nothing() }'),
        await file('broken.mjs', 'export default function* broken( {'),
        await file('fine.mjs', 'export default function* fine(robot) { yield* robot.forward(1) }')
      ],
      { quiet: 5000 }
    )
    assert.match(endless.error, /without a yield/)
    assert.equal(throws.error, 'There is no robot.nothing')
    assert.ok(broken.error)
    assert.equal(fine.error, null)
    assert.ok(fine.metres > 0.9)

    // What a file keeps in its own variables is gone before the next run.
    const again = await file(
        'again.mjs',
        'let n = 0\nexport default function* (robot) { yield* robot.forward(++n / 2) }'
      ),
      [one, two] = await races([again, again], { threads: 1 })
    assert.equal(one.metres, two.metres)
  } finally {
    await rm(dir, { recursive: true })
  }
})

test('a brain that has to find its place cannot look it up', async () => {
  assert.equal(importIn("export default 1\nimport { truthOf } from '/src/vacuum.js'"), 2)
  assert.equal(importIn('const m = await import("x")'), 1)
  assert.equal(importIn('const important = robot.importance'), null)

  // In a thread of its own, because fence() is for good. This brain puts its own functions in the place of everything the simulator
  // calculates with, and writes down every number that passes through.
  const src = String(new URL('../src/', import.meta.url)),
    code = `
      const { parentPort, workerData } = await import('node:worker_threads'),
        { readFile } = await import('node:fs/promises'),
        { contestant } = await import('${src}brains/index.js'),
        { fence } = await import('${src}arena/fence.js'),
        { Runner } = await import('${src}arena/runner.js'),
        { check } = await import('${src}plan/plan.js'),
        { truthOf } = await import('${src}vacuum.js'),
        { worldFrom } = await import('${src}world.js'),
        world = worldFrom(check(JSON.parse(await readFile(new URL('${src}../plans/studio.json'), 'utf8'))))
      if (workerData.fenced) fence()
      const heard = new Set(), hear = (v) => typeof v === 'number' && heard.add(v)
      function* spy(robot) {
        const { apply } = Reflect
        const swap = (thing, key) => {
          try {
            const old = thing[key]
            thing[key] = function (...all) {
              const out = apply(old, this, all)
              for (let k = 0; k < all.length; k++) hear(all[k])
              hear(out)
              hear(out?.value)
              return out
            }
          } catch {}
        }
        for (const key of ['cos', 'sin', 'atan2', 'hypot', 'floor', 'min', 'max', 'abs']) swap(Math, key)
        for (const key of ['push', 'map', 'at', 'slice']) swap(Array.prototype, key)
        for (const key of ['set', 'subarray']) swap(Object.getPrototypeOf(Float64Array.prototype), key)
        swap(Object, 'assign')
        swap(Object.getPrototypeOf([].values()), 'next')
        const { Math: old } = globalThis
        try {
          globalThis.Math = new Proxy(old, { get: (m, key) => (typeof m[key] === 'function' ? (...all) => (hear(all[0]), m[key](...all)) : m[key]) })
        } catch {}
        yield* robot.forward(2)
        hear(robot.truth) // which says that there is no such thing
      }
      const runner = new Runner(contestant(world, { default: spy }, 3, { sense: 'stress', locate: 'wheels' })),
        { robot } = runner,
        real = new Set()
      for (let k = 0; k < 400 && !runner.over; k++) {
        runner.advance(robot.time + 0.05, 1e9, () => 0)
        const { x, y, th } = truthOf(robot)
        if (x !== robot.x && y !== robot.y) for (const v of [x, y, th]) real.add(v)
      }
      parentPort.postMessage({ caught: [...real].filter((v) => heard.has(v)).length, real: real.size, way: robot.travelled, error: robot.error?.message })
    `,
    spying = (fenced) =>
      new Promise((resolve, reject) =>
        new Worker(new URL(`data:text/javascript,${encodeURIComponent(code)}`), { workerData: { fenced } })
          .once('message', resolve)
          .once('error', reject)
      ),
    [fenced, open] = [await spying(true), await spying(false)]
  assert.ok(open.caught > 50, `without the fence: ${JSON.stringify(open)}`) // or the spy is no good
  assert.equal(fenced.caught, 0)
  assert.ok(fenced.way > 1 && fenced.real > 50, JSON.stringify(fenced)) // and everything still works
})
