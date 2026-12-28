// Do the racers do what is published about their kind? The random one keeps to the law of random robots, Spiral-STC to its proven bound,
// BA* leaves out no tile, and nobody beats the yardstick that has seen the flat before.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { races, report } from '../tools/bench.mjs'
import { Judge } from '../src/judge.js'
import { racer } from '../src/brains/index.js'
import { around } from '../src/brains/stc.js'
import { generate } from '../src/plan/generate.js'
import { check } from '../src/plan/plan.js'
import { Floor } from '../src/score.js'
import { ROBOT } from '../src/spec.js'
import { random } from '../src/vacuum.js'
import { MARGIN, worldFrom } from '../src/world.js'
import { mean } from '../study/stats.js'
import { saturation } from '../study/theory.js'
import { emptyRoom } from '../study/worlds.js'

const drawn = async (name) => check(JSON.parse(await readFile(new URL(`../plans/${name}.json`, import.meta.url))))

/** Drives until this part of the floor is clean and returns [minutes, [[metres driven, share], ...]]. */
function until(share, robot, floor) {
  const judge = new Judge(robot, floor),
    curve = []
  while (judge.share < share && robot.phase !== 'done') {
    robot.step()
    judge.look()
    if (robot.tick % 200 === 0) curve.push([robot.travelled, judge.share])
  }
  assert.ok(judge.share >= share, `stopped at ${judge.share}`)
  return [robot.time / 60, curve]
}

// The law: clean floor over distance is one exponential. Palleja et al. (Robotics and Autonomous Systems 58, 2010) are reported to have
// measured that on real random robots; we have seen it only in papers that cite them. With no memory at all the constant would be area
// / brush width. The factor: about five times as long as a robot with a plan, for 98 % of an empty room, says a patent of iRobot
// (EP 2386924 A1, seen as a search extract; a statement, not a measurement). This checks the wheels and the luck of `bounce`, nothing more.
test('a random robot in an empty room obeys the published law', () => {
  for (const [width, depth] of [
    [3, 3],
    [4, 5],
    [8, 8]
  ]) {
    const world = emptyRoom(width, depth),
      floor = new Floor(world, racer(world, 'known', 1).home),
      constant = (floor.all * floor.cell ** 2) / (2 * floor.brush), // metres
      runs = Array.from({ length: 20 }, (_, k) => until(0.98, racer(world, 'bounce', k + 1), floor)),
      fits = runs.map(([, curve]) => saturation(curve)),
      k = mean(fits.map((f) => f.k)) / constant,
      r2 = mean(fits.map((f) => f.r2)),
      times = mean(runs.map(([minutes]) => minutes)) / until(0.98, racer(world, 'known', 1), floor)[0],
      what = `${width} x ${depth} m: constant ${k.toFixed(2)}, R2 ${r2.toFixed(3)}, ${times.toFixed(1)} times as long`
    assert.ok(k > 0.9 && k < 1.3, what)
    assert.ok(r2 > 0.98, what)
    assert.ok(times > 3.5 && times < 6.5, what)
  }
})

// Gabriely and Rimon: at most n + m steps for n squares, m of them on the edge, wherever the walls are and wherever it starts.
test('Spiral-STC goes everywhere, comes back, and never takes more steps than was proven', () => {
  const key = ([i, j]) => `${i},${j}`
  let full = 0
  for (let seed = 1; seed <= 1000; seed++) {
    const luck = random(seed),
      [nx, ny] = [0, 1].map(() => 1 + Math.floor(luck() * 16)),
      walls = luck() * 0.5,
      grid = new Set()
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (luck() >= walls) grid.add(key([i, j]))
    const squares = [...grid]
    if (!squares.length) continue
    const start = squares[Math.floor(luck() * squares.length)].split(',').map(Number),
      beside = ([i, j]) => [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1]
      ],
      reach = [start],
      seen = new Set([key(start)])
    for (const at of reach)
      for (const to of beside(at)) {
        if (!grid.has(key(to)) || seen.has(key(to))) continue
        seen.add(key(to))
        reach.push(to)
      }
    const edge = reach.filter(([i, j]) =>
        [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => !grid.has(key([i + a, j + b]))))
      ).length,
      been = new Set([key(start)])
    let at = start,
      steps = 0
    for (const to of around((a, b) => grid.has(key(a)) && grid.has(key(b)), start)) {
      assert.ok(grid.has(key(to)) && beside(at).some((b) => key(b) === key(to)), `grid ${seed}: from ${at} to ${to}`)
      been.add(key(to))
      at = to
      steps++
    }
    assert.equal(been.size, reach.length, `grid ${seed}`)
    assert.deepEqual(at, start, `grid ${seed}`)
    assert.ok(steps <= reach.length + edge, `grid ${seed}: ${steps} steps, ${reach.length} + ${edge} allowed`)
    if (steps === reach.length) full++
  }
  assert.ok(full > 0) // where whole blocks are free it goes nowhere twice
})

test('Spiral-STC on a board of whole blocks takes one step for every square', () => {
  let steps = 0
  for (const _ of around((a, b) => [...a, ...b].every((v) => v >= 0 && v < 20), [0, 0])) steps++
  assert.equal(steps, 400)
})

test('BA* leaves out no tile it could have stood on', async () => {
  for (const plan of [await drawn('studio'), generate(3)]) {
    const world = worldFrom(check(plan)),
      robot = racer(world, 'ba', 1),
      floor = new Floor(world, robot.home),
      judge = new Judge(robot, floor)
    while (robot.phase === 'run') {
      robot.step()
      judge.look()
    }
    assert.equal(robot.phase, 'done')
    // The same board, laid over the flat as it is: tiles from which it can drive straight to the next with a little room to spare.
    const { x, y, th } = robot.home,
      out = 0.4, // metres from the dock to where the board begins
      size = 2 * ROBOT.brush - 0.03,
      at = ([i, j]) => [
        x + out * Math.cos(th) + (i * Math.cos(th) - j * Math.sin(th)) * size,
        y + out * Math.sin(th) + (i * Math.sin(th) + j * Math.cos(th)) * size
      ],
      room = ([px, py]) => world.clearance(px, py) >= ROBOT.radius + MARGIN + 0.015,
      tiles = [[0, 0]],
      seen = new Set(['0,0'])
    for (const [i, j] of tiles)
      for (const to of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1]
      ]) {
        const [a, b] = [at([i, j]), at(to)],
          open = Array.from({ length: 28 }, (_, k) => k / 27).every((f) =>
            room([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
          )
        if (!open || seen.has(to.join())) continue
        seen.add(to.join())
        tiles.push(to)
      }
    const { swept, nx, x0, y0, cell } = judge.real,
      left = tiles
        .map(at)
        .filter(([px, py]) => !swept[Math.floor((py - y0) / cell) * nx + Math.floor((px - x0) / cell)])
    assert.ok(tiles.length > 80, `${tiles.length} tiles`)
    assert.deepEqual(left, [])
  }
})

test('nobody is faster than the yardstick, and it leaves hardly anything', async () => {
  const names = ['known', 'flatbot', 'greedy', 'ba'],
    flats = ['studio', 'two-bedroom'],
    jobs = flats.flatMap((where) => names.map((brain) => ({ where, brain, seed: 1, minutes: 60 }))),
    results = await races(jobs)
  flats.forEach((where, f) => {
    const [known, ...others] = results.slice(f * names.length, (f + 1) * names.length)
    assert.ok(known.docked && known.cleaned > 0.965 && known.bumps < 3, `${where}: ${JSON.stringify(known)}`)
    others.forEach((r, k) => {
      const what = `${names[k + 1]} in ${where}: ${JSON.stringify(r)}, known: ${JSON.stringify(known)}`
      assert.ok(r.to90 === null || r.to90 > known.to90, what)
      assert.ok(r.cleaned < known.cleaned + 0.015, what)
    })
  })
})

test('the yardstick always knows where it is, whatever the senses of the others', async () => {
  const world = worldFrom(await drawn('studio'))
  assert.equal(racer(world, 'known', 1, { sense: 'stress', locate: 'wheels' }).lost, false)
  assert.equal(racer(world, 'ba', 1, { sense: 'stress', locate: 'wheels' }).lost, true)
})

// ---------- the tables ----------
test('the tables count flats, not runs, and never is longer than any time', () => {
  const home = (at60, to90, extra) => ({
      at: { 5: at60 / 2, 60: at60 },
      to90,
      got90: +(to90 < 100),
      minutes: 20,
      docked: 1,
      cleaned: at60,
      believed: at60,
      ofAll: at60 * 0.9,
      metres: 200,
      overlap: 0.5,
      turns: 100,
      bumps: 0,
      ...extra
    }),
    homes = [0, 1, 2, 3, 4, 5].map(
      (k) =>
        new Map([
          ['ba', home(0.9 + k / 100, k < 2 ? 12 : 1e9)],
          ['known', home(0.95 + k / 100, 10)]
        ])
    ),
    text = report(homes, ['ba', 'known'], 'known')
  assert.match(text, /\| ba +\| +46\.3 \| +92\.5 \|/)
  assert.match(text, /\| ba +\| +-2\.5 \(-2\.5 to -2\.5\) \| +-5\.0 \(-5\.0 to -5\.0\) \|/) // the same in every flat, however different they are
  assert.match(text, /\| ba .*never \| +33 % \| +never/)
  assert.doesNotMatch(report(homes.slice(0, 3), ['ba', 'known'], 'known'), /interval/)
})
