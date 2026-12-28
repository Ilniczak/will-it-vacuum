import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { BRAINS } from '../src/brains/index.js'
import { expand } from '../src/plan/plan.js'
import { Floor } from '../src/score.js'
import { random, wrap } from '../src/vacuum.js'
import { CONDITIONS, yardstick } from '../study/conditions.js'
import { beside, change, prepare as copy, readAdded, runsIn, same } from '../study/added.mjs'
import * as E0 from '../study/e0.js'
import { drive, make } from '../study/drive.js'
import { enough, summary } from '../study/e2.js'
import * as E3 from '../study/e3.js'
import * as E4 from '../study/e4.js'
import * as E5 from '../study/e5.js'
import { LOOK, PoseError, Replay, byPlace, fused, locator, normal, seedOf } from '../study/errors.js'
import { perHome } from '../study/figures.js'
import { LAGS, measure, memory, perMetre, repeats, revisits } from '../study/metrics.js'
import { pool } from '../study/pool.js'
import { files, guard, readProtocol } from '../study/protocol.js'
import { lanes, prepare, replay } from '../study/replay.js'
import { besideH7, report, verdicts } from '../study/report.js'
import { asker, gaveUp, homely, manyOf } from '../study/runs.js'
import * as stats from '../study/stats.js'
import { between, fixed, json, table } from '../study/tables.js'
import { above, alongEdges, betweenLanes, beyond, saturation } from '../study/theory.js'
import { lasting, read } from '../study/tracks.js'
import { each, emptyRoom, worldOf } from '../study/worlds.js'

const near = (a, b, tolerance, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`)
const size = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)

// ---------- made-up errors ----------
test('made-up errors are as big as asked for and forget as fast as asked for', () => {
  const n = 60_000
  for (const [options, sd] of [
    [{ kind: 'white' }, 0.03],
    [{ kind: 'ar', tau: 1 }, 0.05],
    [{ kind: 'ar', tau: 10 }, 0.03],
    [{ kind: 'walk', span: n * LOOK }, 0.04]
  ]) {
    const e = new PoseError({ ...options, sd, seed: 11 }),
      all = Array.from({ length: n }, (_, i) => e.at(i * LOOK, 0, 0)),
      columns = [0, 1, 2].map((k) => all.map((v) => v[k]))
    for (const k of [0, 1]) near(size(columns[k]) / sd, 1, options.tau === 10 ? 0.05 : 0.03, `${options.kind} size`)
    if (options.kind === 'ar')
      near(memory([columns[0], columns[1]], LOOK, [options.tau])[0], 1 / Math.E, 0.03, 'memory')
    if (options.kind === 'white') near(memory([columns[0]], LOOK, [LOOK])[0], 0, 0.02, 'no memory')
  }
})

test('an error that belongs to the place does not depend on the time, and changes over the length asked for', () => {
  const pairs = [[], []]
  for (let seed = 1; seed <= 300; seed++) {
    const e = new PoseError({ kind: 'field', length: 2, sd: 0.03, seed })
    assert.deepEqual(e.at(3, 1.2, 3.4), e.at(777, 1.2, 3.4))
    pairs[0].push(e.at(0, 0, 0)[0])
    pairs[1].push(e.at(0, 2, 0)[0])
  }
  near(size(pairs[0]) / 0.03, 1, 0.1, 'size')
  near(stats.correlation(...pairs), Math.exp(-0.5), 0.1, 'after one length')
})

test('fit() makes any error exactly as big as asked for, and an offset is always the same', () => {
  const track = Array.from({ length: 900 }, (_, i) => [i * LOOK, i / 100, 1])
  for (const options of [{ kind: 'ar', tau: 300 }, { kind: 'field', length: 5 }, { kind: 'walk' }]) {
    const fitted = new PoseError({ ...options, sd: 0.05, seed: 4 }).fit(track)
    near(size(track.flatMap((p) => fitted.at(...p).slice(0, 2))), 0.05, 1e-12, options.kind)
  }
  const offset = new PoseError({ kind: 'offset', sd: 0.03, seed: 4 }),
    [x, y, th] = offset.at(0, 0, 0)
  near(Math.hypot(x, y), 0.03 * Math.SQRT2, 1e-12)
  assert.equal(th, 0)
  assert.deepEqual(offset.at(500, 3, 4), [x, y, th])
})

// ---------- recorded errors ----------
// Every error has a number of its own, so one sees where it went.
const record = Array.from({ length: 500 }, (_, i) => [(i + 1) / 1e4, -(i + 1) / 1e4, (i + 1) / 1e5]),
  played = (options, looks) => {
    const again = new Replay(record, { seed: 2, ...options })
    return Array.from({ length: looks }, (_, i) => again.at(i * LOOK))
  },
  numbersOf = (list) => list.map(([x]) => Math.round(x * 1e4) - 1)

test('recorded errors in their own order, then backwards, then forwards again: nothing jumps at the end', () => {
  const list = played({}, 1500)
  assert.deepEqual(list.slice(0, 500), record)
  assert.deepEqual(list.slice(500, 1000), record.toReversed())
  assert.deepEqual(list.slice(1000), record)
  // Begun in the middle, it still comes back to what was skipped, and jumps no more than before.
  const late = played({ begin: 0.5 }, 1250)
  assert.deepEqual(late.slice(0, 250), record.slice(250))
  assert.deepEqual(late.slice(250, 750), record.toReversed())
  assert.deepEqual(late.slice(750), record)
})

test('shuffled, every stretch holds each recorded error once, whole, in an order of its own', () => {
  const rising = (list) => [...list].sort((a, b) => a[0] - b[0])
  for (const block of [LOOK, 1, 5, 20]) {
    const list = played({ block }, 1000),
      [one, two] = [list.slice(0, 500), list.slice(500)]
    assert.deepEqual(rising(one), record)
    assert.deepEqual(rising(two), record)
    assert.notDeepEqual(numbersOf(one), numbersOf(two))
    // Within a block one error follows the other as it was recorded: as many breaks as there are blocks, and no more.
    const seams = numbersOf(one).filter((n, i, all) => i && n !== all[i - 1] + 1).length
    if (block > LOOK) assert.ok(seams <= Math.ceil(500 / (block / LOOK)) + 1 && seams > 0, `${seams} seams`)
    else assert.ok(seams > 480)
  }
  assert.deepEqual(played({ block: 5 }, 700), played({ block: 5 }, 700))
})

test('soft seams change the first second of a block and nothing else', () => {
  const hard = played({ block: 5 }, 500),
    soft = played({ block: 5, soft: true }, 500),
    jump = (list) => Math.max(...list.slice(1).map((e, i) => Math.abs(e[0] - list[i][0]))),
    changed = soft.filter((e, i) => e[0] !== hard[i][0]).length
  assert.ok(jump(soft) < jump(hard) / 4, `${jump(soft)} m instead of ${jump(hard)} m`)
  assert.ok(changed > 0 && changed <= 5 * 21, `${changed} looks`)
})

test('by place an error depends on the place alone, and all of them together are as big as the recorded ones', () => {
  const N = normal(5),
    u = random(6),
    field = new PoseError({ kind: 'field', length: 1, sd: 0.03, seed: 7 }),
    track = Array.from({ length: 4000 }, () => [4 * u(), 3 * u()]),
    noisy = track.map(([x, y]) => field.at(0, x, y).map((e, k) => e + (k < 2 ? 0.01 : 0.002) * N())),
    place = byPlace(noisy, track),
    got = track.map(([x, y]) => place.at(0, x, y))
  assert.deepEqual(place.at(3, 1.2, 0.7), place.at(999, 1.2, 0.7))
  near(size(got.flatMap((e) => e.slice(0, 2))) / size(noisy.flatMap((e) => e.slice(0, 2))), 1, 1e-9)
  // What belongs to the place comes back, the noise on top of it goes.
  near(
    stats.correlation(
      got.map((e) => e[0]),
      track.map(([x, y]) => field.at(0, x, y)[0])
    ),
    1,
    0.03
  )
  assert.ok(place.at(0, 9, 9).every(Number.isFinite), 'far from where anybody has been')
})

test('the same seed gives the same errors in any order of asking, and a locator tells only the half it should', () => {
  const [a, b] = [1, 1].map((seed) => new PoseError({ kind: 'ar', tau: 5, seed }))
  b.at(500, 0, 0)
  for (const t of [0, 3, 250.4]) assert.deepEqual(a.at(t, 0, 0), b.at(t, 0, 0))
  const truth = { x: 1, y: 2, th: 0.5 },
    ask = (f) => f({ time: 7, truth, wheels: truth }),
    [ex, ey, et] = a.at(7, 1, 2),
    { steering, map } = locator(a, { split: 'steering' })
  assert.deepEqual(ask(map), truth)
  assert.deepEqual(ask(steering), { x: 1 + ex, y: 2 + ey, th: wrap(0.5 + et) })
  assert.deepEqual(ask(locator(a)), ask(steering))
})

test('a filter that knows the wheels takes most of the white noise out, and never sees the truth but at the start', () => {
  // Up and down a lane of 4 m on wheels that are 1 % too big and turn 3 % too far, with a new position five times a second.
  const error = new PoseError({ kind: 'white', sd: 0.03, seed: 4 }),
    find = fused(locator(error), error),
    N = normal(6),
    truth = { x: 0, y: 0, th: 0 },
    wheels = { ...truth },
    raw = [],
    left = []
  for (let i = 0, back = false; i < 6000; i++) {
    const turn = (back ? truth.x < 0 : truth.x > 4) ? Math.PI : 0
    if (turn) back = !back
    for (const [at, size, twist] of [
      [truth, 1, 1],
      [wheels, 1.01 + 0.02 * N(), 1.03]
    ]) {
      at.th += turn * twist
      at.x += Math.cos(at.th) * 0.07 * size
      at.y += Math.sin(at.th) * 0.07 * size
    }
    const moment = { time: i * LOOK, wheels: { ...wheels }, truth: { ...truth } },
      at = find(moment),
      [ex, ey] = error.at(moment.time, 0, 0)
    raw.push(ex, ey)
    left.push(at.x - truth.x, at.y - truth.y)
  }
  near(size(raw) / 0.03, 1, 0.03)
  assert.ok(size(left) < 0.4 * size(raw), `${size(left)} m of ${size(raw)} m are left`)
})

test('a new error only once a metre', () => {
  const locate = locator(new PoseError({ kind: 'white', seed: 3 }), { per: 'metre' }),
    offs = Array.from({ length: 100 }, (_, i) => locate({ time: i / 20, truth: { x: i / 10, y: 0, th: 0 } }).y)
  assert.equal(new Set(offs).size, 10)
})

// ---------- metrics ----------
const loop = () => {
  const u = random(5)
  return Array.from({ length: 300 }, (_, i) => {
    const a = i / 23,
      x = 2 * Math.cos(a),
      y = 1.5 * Math.sin(2 * a),
      th = wrap(a * 1.7 + 0.3)
    const bx = x * 1.01 + 0.03 * Math.sin(a / 3) + 0.02 * u(),
      by = y - (0.04 * a) / 13 + 0.02 * u()
    return [i * 0.2, x, y, th, bx, by, wrap(th + 0.02 * u() + a / 300)]
  })
}
test('errors of a way agree with evo, the public package for this', () => {
  // What evo gives for the same way: APE and RPE per metre (consecutive pairs, chosen on the reference), translation and rotation angle.
  const m = measure(loop())
  near(m.ate, 0.033643662733502125, 1e-9)
  near(m.turn, 0.034693195393931744, 1e-9)
  near(m.aligned, 0.02556596794059784, 1e-9)
  near(m.perMetre, 0.038166478277105016, 1e-9)
  near(m.turnPerMetre, 0.0077523271128138015, 1e-9)
  assert.equal(perMetre(loop()).n, 30)
})

// Up and down the same lane, over and over.
const pacing = (error) =>
  Array.from({ length: 9000 }, (_, i) => {
    const t = i * LOOK,
      s = (t * 0.3) % 12,
      out = s < 6,
      y = out ? s : 12 - s,
      [ex, ey, et] = error(t, 0, y)
    return [t, 0, y, out ? Math.PI / 2 : -Math.PI / 2, ex, y + ey, (out ? Math.PI / 2 : -Math.PI / 2) + et]
  })
test('a constant error is no error from pass to pass, and white noise is one by the root of two', () => {
  const same = measure(pacing(() => [0.03, 0.04, 0]))
  near(same.ate, 0.05, 1e-12)
  near(same.passToPass, 0, 1e-12)
  near(same.aligned, 0, 1e-9)
  near(same.perMetre, 0, 1e-12)
  const e = new PoseError({ kind: 'white', sd: 0.03, seed: 8 }),
    white = measure(pacing((...p) => e.at(...p)))
  near(white.passToPass / (0.03 * Math.SQRT2), 1, 0.03, 'pass to pass')
  near(white.ate / (0.03 * Math.SQRT2), 1, 0.03, 'ate')
  near(white.repeats, 1, 0.03, 'nothing repeats')
  near(white.memory[0], 0, 0.03, 'nothing stays')
  assert.equal(white.memory.length, LAGS.length)
  const f = new PoseError({ kind: 'field', length: 2, sd: 0.03, seed: 8 }),
    place = measure(pacing((...p) => f.at(...p)))
  assert.ok(place.repeats < 0.15, `an error of the place repeats itself: ${place.repeats}`)
})

test('revisits finds exactly the pairs that a slow search finds, in the plane and in space', () => {
  const u = random(3),
    n = 700,
    time = Array.from({ length: n }, (_, i) => i * 0.2),
    columns = [0, 1, 2].map(() => Array.from({ length: n }, () => u() * 3 - 1.5))
  for (const at of [columns.slice(0, 2), columns]) {
    const slow = []
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++)
        if (time[i] - time[j] > 10 && Math.hypot(...at.map((a) => a[i] - a[j])) <= 0.3) slow.push(`${i} ${j}`)
    const fast = revisits(time, at),
      found = Array.from({ length: fast.length / 2 }, (_, k) => `${fast[2 * k]} ${fast[2 * k + 1]}`)
    assert.ok(slow.length > 10)
    assert.deepEqual(found.sort(), slow.sort())
  }
  assert.equal(repeats([[1, 2]], new Int32Array(0)), null)
})

// ---------- arithmetic ----------
test('the normal distribution is that of any table', () => {
  for (const [x, p] of [
    [0, 0.5],
    [1, 0.15865525393145707],
    [2.9, 0.0018658133003840384],
    [3.1, 0.0009676032132183562],
    [5, 2.866515718791946e-7]
  ]) {
    near(above(x) / p, 1, 1e-12)
    near(above(-x), 1 - p, 1e-12)
  }
  near(beyond(0), 0.3989422804014327, 1e-15)
})

test('lanes: the formula agrees with drawing half a million of them', () => {
  const N = normal(1),
    brush = 0.3
  for (const [sd, same, overlap] of [
    [0.03, 0, 0],
    [0.03, 0.9, 0.02],
    [0.05, 0.5, 0.05],
    [0.05, 0.99, 0]
  ]) {
    const pitch = brush - overlap,
      n = 500_000,
      apart = sd * Math.sqrt(2 * (1 - same))
    let e = N(),
      gap = 0,
      reach = -Infinity
    for (let i = 0; i < n; i++) {
      e = same * e + Math.sqrt(1 - same * same) * N()
      const y = i * pitch + sd * e
      if (i) gap += Math.max(0, y - brush / 2 - reach)
      reach = Math.max(reach, y + brush / 2)
    }
    near(
      (100 * gap) / (n * pitch),
      100 * betweenLanes(apart, pitch, brush),
      0.05,
      `sd ${sd} same ${same} overlap ${overlap}`
    )
  }
  near(betweenLanes(0, 0.34, 0.3), 0.04 / 0.34, 1e-12)
  assert.equal(betweenLanes(0, 0.27, 0.3), 0)
})

test('a curve that levels off gives its constant back', () => {
  const { k, r2 } = saturation(Array.from({ length: 60 }, (_, i) => [i * 3, 1 - Math.exp((-i * 3) / 37)]))
  near(k, 37, 1e-3)
  near(r2, 1, 1e-9)
})

// ---------- replay ----------
const room = emptyRoom(8, 8),
  pitch = 0.27,
  count = 28,
  [first, last] = [0.19, 0.19 + (count - 1) * pitch],
  way = lanes(first, 0.19, last, 7.81, pitch),
  run = prepare(way, room)

test('no error costs nothing, and neither does one that belongs to the place if the robot drew its own map', () => {
  const none = replay(run, new PoseError({ kind: 'white', sd: 0, turn: 0 }))
  assert.equal(none.missed, 0)
  assert.equal(none.ate, 0)
  const field = new PoseError({ kind: 'field', length: 1, sd: 0.05, seed: 2 })
  assert.equal(replay(run, field, { map: 'own' }).missed, 0)
  assert.ok(replay(run, field, { map: 'true' }).missed > 0.003)
})

test('straight lanes in an empty room lose what the two formulas say', () => {
  // One error for every lane, as the formulas have it. Counted in the middle of the room, where nobody turns.
  const { floor } = run,
    [left, right] = [first - 0.15, last + 0.15],
    wide = right - left
  for (const sd of [0.03, 0.05]) {
    let missed = 0,
      all = 0,
      apart = 0
    const rounds = 40
    for (let seed = 1; seed <= rounds; seed++) {
      const N = normal(seed),
        off = Array.from({ length: count + 1 }, () => sd * N()),
        r = replay(run, { at: (t, x) => [off[Math.round((x - first) / pitch)], 0, 0] })
      apart += r.passToPass ** 2 / rounds
      for (let j = 200; j < 600; j++)
        for (let i = Math.round((left - floor.x0) / 0.01); i < Math.round((right - floor.x0) / 0.01); i++) {
          all++
          if (!r.mask[j * floor.nx + i]) missed++
        }
    }
    const said = alongEdges(sd, 2, wide) + betweenLanes(Math.sqrt(apart), pitch, 0.3) * (((count - 1) * pitch) / wide)
    near((100 * missed) / all, 100 * said, 0.3, `points of floor missed at ${sd} m`)
  }
})

// ---------- statistics ----------
test('means, middles, ranks and correlations of small lists are right', () => {
  near(stats.mean([1, 2, 6]), 3, 1e-12)
  near(stats.spread([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7), 1e-12)
  assert.equal(stats.median([5, 1, 3]), 3)
  assert.equal(stats.median([4, 1, 3, 2]), 2.5)
  assert.equal(stats.median([1, Infinity, 2, 3, Infinity]), 3)
  assert.deepEqual(stats.ranks([10, 20, 10, 5]), [2.5, 4, 2.5, 1])
  near(stats.rankCorrelation([1, 2, 3, 4, 5], [5, 6, 7, 8, 7]), 0.8207826816681233, 1e-12)
  near(stats.rankCorrelation([1, 2, 3], [9, 4, 1]), -1, 1e-12)
  assert.equal(stats.rankCorrelation([1, 1, 1], [1, 2, 3]), null)
})

test("Holm's correction gives the textbook answer", () => {
  const out = stats.holm([0.01, 0.04, 0.03, 0.005])
  ;[0.03, 0.06, 0.06, 0.02].forEach((p, i) => near(out[i], p, 1e-12))
})

test('the interval holds the true mean about 95 times in 100, with few homes too', () => {
  for (const [n, trials] of [
    [60, 1500],
    [10, 3000]
  ]) {
    const N = normal(21)
    let hit = 0
    for (let k = 0; k < trials; k++) {
      const homes = Array.from({ length: n }, () => 5 + 10 * N()),
        [lo, hi] = stats.interval(stats.bootstrap(homes, stats.mean, { draws: 500, seed: seedOf('trial', k) }))
      if (lo <= 5 && hi >= 5) hit++
    }
    assert.ok(hit > 0.93 * trials && hit < 0.975 * trials, `${hit} of ${trials} with ${n} homes`)
  }
})

test('"less than one point" is said less often when it is one point than plain draws of homes would say it', (t) => {
  // Lopsided losses, mean 1 and standard deviation 1: most homes lose little, a few a lot. Then even ones.
  const lopsided = (N) => 1 + (Math.exp(N()) - Math.exp(0.5)) / Math.sqrt((Math.E - 1) * Math.E),
    even = (N) => 1 + N(),
    trials = 1000,
    wrong = (loss, n, figure) => {
      let count = 0
      for (let k = 0; k < trials; k++) {
        const N = normal(seedOf('tail', n, k)),
          homes = Array.from({ length: n }, () => loss(N)),
          [lo, hi] = stats.interval(stats.bootstrap(homes, figure, { draws: 400, seed: k }), 0.9)
        if (lo > -1 && hi < 1) count++
      }
      return count / trials
    },
    plain = (homes) => stats.mean(homes), // any figure but mean() itself is taken as it comes
    said = [
      ['lopsided', lopsided, 60],
      ['lopsided', lopsided, 12],
      ['even', even, 60]
    ].map(([name, loss, n]) => {
      const pair = [wrong(loss, n, stats.mean), wrong(loss, n, plain)]
      t.diagnostic(
        `${name}, ${n} homes: ${pair.map((v) => (100 * v).toFixed(1)).join(' instead of ')} times in 100, should be 5`
      )
      return pair
    })
  assert.ok(said[0][0] < 0.1 && said[0][1] > 0.1)
  assert.ok(said[1][0] < 0.16 && said[1][1] > 0.18)
  assert.ok(said[2][0] < 0.07)
})

test('the bootstrap knows how wide it has to be, draws the same for the same seed, and never says never', () => {
  const N = normal(4),
    homes = Array.from({ length: 60 }, () => 3 + N()),
    b = stats.bootstrap(homes),
    [lo, hi] = stats.interval(b)
  near((hi - lo) / 2, (2.001 * stats.spread(homes)) / Math.sqrt(60), 0.02) // Student's t for 59 degrees of freedom
  assert.deepEqual(stats.interval(stats.bootstrap(homes)), [lo, hi])
  near(stats.chanceBelow(b, 0), 1 / 10001, 1e-12)
  near(stats.chanceBelow(b, b.value), 0.5, 0.03)
  near(stats.chanceAbove(b, b.value), 0.5, 0.03)
})

test('one, two or three homes say nothing, and homes that are all alike say one thing', () => {
  for (const homes of [[3], [3, 4], [3, 4, 4.5]])
    assert.deepEqual(stats.interval(stats.bootstrap(homes)), [-Infinity, Infinity], `${homes.length} homes`)
  for (const v of [0.3, 0]) assert.deepEqual(stats.interval(stats.bootstrap(Array(6).fill(v))), [v, v])
  // One home that stands out makes the interval long, not endless.
  const [lo, hi] = stats.interval(stats.bootstrap([0, 0, 0, 0, 0, 0, 0, 9]))
  assert.ok(lo < 0 && hi > 4 && hi < 9, `${lo} to ${hi}`)
  assert.equal(between([-Infinity, 2]), '-∞ to 2.0')
  const svg = perHome(
    [
      {
        label: 'one',
        kind: 'a',
        values: [{ home: 'gen:1', value: 3 }],
        mean: 3,
        median: 3,
        interval: [-Infinity, Infinity]
      }
    ],
    { title: 'One home', note: '', xLabel: 'points' }
  )
  assert.ok(!/NaN|Infinity/.test(svg))
})

// ---------- the smallest shift ----------
// Two rooms with a door between them, and something in the door's way.
const twoRooms = (door, furniture = []) =>
  expand({
    name: 'Two rooms',
    height: 2.6,
    rooms: [
      { name: 'Living room', rects: [[0, 0, 4, 4]] },
      { name: 'Bathroom', rects: [[4, 0, 8, 4]] }
    ],
    openings: [{ kind: 'door', at: [4, 2], w: door }],
    furniture,
    dock: { at: [0.12, 1], heading: 0 }
  })

test('a pocket in a home: what the advice finds, what chance finds, and that neither beats the bound', () => {
  const flat = twoRooms(0.9, [{ type: 'bookshelf', at: [3.63, 2.5], size: [1.3, 0.3], rot: 90 }]),
    { row } = E3.ask(flat, 0.5, 40, 3)
  assert.equal(row.pockets.length, 1)
  const [p] = row.pockets
  assert.ok(p.area > 10, 'the whole bathroom')
  assert.equal(p.kind, 'move')
  assert.equal(p.what, 'bookshelf')
  assert.ok(p.removable)
  assert.ok(p.cm >= p.atLeast - 1e-3 && p.cm < p.atLeast + 5, `${p.cm} cm, at least ${p.atLeast}`)
  // Chance does not know the bound, so it could break it. The advice counts in whole centimetres and likes moves along the walls.
  assert.ok(p.byChance >= p.atLeast - 0.2 && p.byChance >= p.cm - 3, `${p.byChance} cm by chance`)
  assert.deepEqual(E3.ask(twoRooms(0.9), 0.5, 40, 3).row.pockets, [])
})

test('the bound holds in random rooms, and some of them come close to it', async () => {
  const { opened, broken, tightest } = await E3.work({ what: 'bound', cases: 120, seed: 1 })
  assert.equal(broken, 0)
  assert.ok(opened > 10, `${opened} opened`)
  assert.ok(tightest > 0.5 && tightest < 1.02, `${tightest}`)
})

// ---------- the runner ----------
test('nobody gets to see the homes of the main run before the protocol is frozen', async () => {
  const homes = {
      generator: { main: 'gen:1001-1060', reserve: 'gen:1061-1120' },
      procthor: { main: 'procthor-val' }
    },
    open = { frozen: false, changed: [] }
  for (const name of ['gen:1001', 'gen:1060', 'gen:1061', 'procthor-val', 'procthor-val:7'])
    assert.throws(() => guard(['gen:1', name], homes, open), /belongs to the main run. Nobody may look/)
  guard(['gen:1', 'gen:1000', 'gen:1121', 'procthor', 'procthor:1001', 'plan:studio'], homes, open)
  guard(['gen:1001'], homes, { frozen: true, changed: [] })
  assert.throws(
    () => guard(['gen:1001'], homes, { frozen: false, changed: ['src/robot.js'] }),
    /have changed .* src\/robot.js/
  )
  // No home has a second name under which it would get past the guard.
  for (const name of ['gen:01001', 'gen:1001.0', 'gen:1.001e3', 'gen: 1001', 'gen:4294968297'])
    await assert.rejects(worldOf(name), /There is no flat called/)
})

test('the protocol names what the plans use, and its homes are not those of the pilot', async () => {
  const { plans, homes, hypotheses, margins } = await readProtocol(),
    main = new Set(each(`${homes.generator.main},${homes.generator.reserve}`)),
    used = new Set()
  for (const [size, stages] of Object.entries(plans)) {
    assert.equal(new Set(stages.map((s) => s.stage)).size, stages.length)
    for (const { brains = [] } of stages) for (const b of brains) assert.ok(b === 'flatbot' || BRAINS[b], b)
    const own = stages.filter((s) => s.step === 'e2')
    for (const [k, stage] of own.entries())
      for (const [i, id] of stage.conditions.entries()) {
        const to = yardstick(id)
        used.add(id)
        // The recording has to be there before anybody plays it.
        if (CONDITIONS[id].replay) assert.ok(stage.conditions.slice(0, i).includes('scan'), `${size}: ${id}`)
        // What it is compared with ran in the same homes, here or in an earlier stage.
        for (const brain of stage.brains)
          for (const [kind, n] of Object.entries(stage.homes))
            assert.ok(
              !to ||
                own
                  .slice(0, k + 1)
                  .some(
                    (s) =>
                      s.conditions.includes(to) &&
                      s.brains.includes(brain) &&
                      s.seeds >= stage.seeds &&
                      s.homes[kind] >= n
                  ),
              `${size}: nothing to compare ${id} with, ${brain}, ${kind}`
            )
      }
  }
  assert.deepEqual([...used].sort(), Object.keys(CONDITIONS).sort(), 'no condition that nobody uses')
  assert.equal(each(homes.generator.main).length, 60)
  for (const seen of each('gen:1-10,gen:11,gen:21-28,gen:31-42')) assert.ok(!main.has(seen))
  assert.deepEqual(
    hypotheses.filter((h) => h.role === 'primary').map((h) => h.id),
    ['H8']
  )
  assert.deepEqual(
    hypotheses.filter((h) => h.role === 'secondary').map((h) => h.id),
    ['H8h', 'H1', 'H3', 'H4', 'H9', 'H10', 'H7']
  )
  assert.ok(margins.edge === 5 && margins.same === 1)
  const sealed = await files()
  for (const f of ['src/world.js', 'study/e5.js', 'study/real.json', 'study/homes/lists/published.json'])
    assert.ok(sealed.includes(f), `${f} is sealed as well`)
})

test('nobody is shown an added run beside the main one before both have ended', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'beside-')),
    tell = async (...logs) => {
      const dirs = logs.map((_, k) => path.join(folder, String(k)))
      for (const [k, dir] of dirs.entries()) {
        await mkdir(dir, { recursive: true })
        await writeFile(path.join(dir, 'log.txt'), logs[k])
      }
      const program = path.join(import.meta.dirname, '../study/added.mjs')
      return spawnSync(process.execPath, [program, '--beside', ...dirs], { encoding: 'utf8' })
    },
    over = '   0.0 min  full, confirmatory, 4 threads\n 600.0 min  Everything is in study/out/full\n',
    going = `${over} 601.0 min  stage 1: 001-gen-1001, 1 of 120\n`
  try {
    for (const [logs, which] of [
      [[going, over], 0],
      [[over, going], 1],
      [[over, ''], 1]
    ]) {
      const { status, stdout, stderr } = await tell(...logs)
      assert.deepEqual([status, stdout], [1, ''])
      assert.match(stderr, new RegExp(`${which} has not ended\\. Nobody looks at it before that`))
    }
    for (const logs of [
      [over, over],
      ['   0.0 min  quick, exploratory, 2 threads\n', '   0.0 min  full, exploratory, 1 threads\n']
    ])
      assert.doesNotMatch((await tell(...logs)).stderr, /has not ended/)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

test('an added run is the sealed code with the changes it names and no others', async () => {
  const { runs } = await readAdded(),
    root = path.join(import.meta.dirname, '..'),
    text = (folder, f) => readFile(path.join(folder, f), 'utf8')
  assert.throws(() => change('8 and 8', { file: 'it', from: '8', to: '9' }), /exactly once/)
  assert.throws(() => change('7', { file: 'it', from: '8', to: '9' }), /exactly once/)
  for (const run of Object.values(runs)) {
    const to = await mkdtemp(path.join(tmpdir(), 'added-'))
    try {
      await copy(run, to)
      const names = new Set([
        'study/protocol.json',
        'study/run.mjs',
        'study/report.js',
        ...run.changes.map((c) => c.file)
      ])
      for (const f of await files()) {
        const [was, is] = [await text(root, f), await text(to, f)]
        assert.equal(was !== is, names.has(f), f)
        const mine = run.changes.filter((c) => c.file === f)
        if (mine.length)
          assert.equal(
            is,
            mine.reduce((t, c) => t.replace(c.from, c.to), was)
          )
      }
      const { plans, frozen } = JSON.parse(await text(to, 'study/protocol.json'))
      assert.equal(frozen, null)
      assert.deepEqual(
        plans.full.map((s) => s.stage),
        [0, ...run.stages.map((s) => s.stage)]
      )
      for (const { conditions } of run.stages) for (const c of conditions) assert.ok(CONDITIONS[c], c)
    } finally {
      await rm(to, { recursive: true, force: true })
    }
  }
})
test('two sets of runs, one beside the other: home by home, and who gave up', () => {
  const drove = (home, condition, share, end = 'docked') => ({
      home,
      brain: 'flatbot',
      seed: 1,
      condition,
      share,
      end,
      missed: { never: 0 },
      reachable: 100
    }),
    set = (lost, end) =>
      ['gen:1', 'gen:2', 'gen:3', 'gen:4', 'gen:5', 'gen:6'].flatMap((h, i) => [
        drove(h, 'own order', 0.95),
        drove(h, 'shuffled', 0.95 - lost - (i % 2) / 1000, i ? 'docked' : end)
      ]),
    [row, ...others] = beside(set(0.5, 'failed'), set(0.1, 'docked'))
  assert.equal(others.length, 0)
  assert.deepEqual(row.homes, [6, 6])
  assert.match(row.cells[0], /^50\.[01] \(/)
  assert.deepEqual([row.cells[2], row.cells[5]], ['0 and 1', '0 and 0'])
  assert.match(row.cells[6], /^40\.0 \(/)
  assert.deepEqual(same(set(0.5, 'failed'), set(0.1, 'docked')), { shared: 12, same: 6 })
})
test('a home that crashed in any stage is gone from what is set side by side', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'runs-')),
    put = async (stage, home, result) => {
      await mkdir(path.join(folder, stage), { recursive: true })
      await writeFile(
        path.join(folder, stage, `${home.replace(':', '-')}.json`),
        JSON.stringify({ job: { home }, result })
      )
    }
  t.after(() => rm(folder, { recursive: true }))
  for (const home of ['gen:1', 'gen:2']) await put('01-order', home, [{ home }])
  await put('04-white-noise', 'gen:1', [{ home: 'gen:1' }])
  await put('04-white-noise', 'gen:2', { crashed: 'twice' })
  const { rows, gone } = await runsIn(folder)
  assert.deepEqual(rows, [{ home: 'gen:1' }], 'and only the first two stages count')
  assert.deepEqual([...gone], ['gen:2'])
})
test('a verdict needs its own rule, and the secondary ones the correction as well', () => {
  const secondary = (id) => ({ id, role: 'secondary', says: id, holds: '', fails: `no ${id}` }),
    H = [
      { ...secondary('H8'), role: 'primary' },
      ...['H1', 'H3', 'H4', 'H9'].map(secondary),
      { ...secondary('H6'), role: 'count' },
      { ...secondary('H2'), role: 'description' }
    ],
    found = {
      H8: { holds: true, chance: 0.2 },
      H1: { holds: true, chance: 0.03 },
      H3: { holds: true, chance: 0.001 },
      H4: { holds: false, chance: 0.4 },
      H6: { holds: true }
    },
    is = Object.fromEntries(verdicts(H, found).map((v) => [v.id, v]))
  assert.equal(is.H8.verdict, 'holds')
  assert.equal(is.H8.corrected, null)
  assert.equal(is.H3.verdict, 'holds')
  assert.equal(is.H3.corrected, 0.004)
  near(is.H1.corrected, 0.09, 1e-12)
  assert.equal(is.H1.verdict, 'holds alone, not after the correction')
  assert.equal(is.H4.verdict, 'does not hold')
  assert.equal(is.H4.then, 'no H4')
  assert.equal(is.H6.verdict, 'holds')
  assert.equal(is.H9.verdict, 'not tested in this run')
  assert.equal(is.H2, undefined, 'a description has no verdict')
  // A question left open counts all the same: without H4 the others are not judged more mildly.
  const { H4, ...rest } = found
  assert.equal(verdicts(H, rest).find((v) => v.id === 'H3').corrected, 0.004)
  assert.equal(verdicts(H, { H8: { holds: true, n: 5 } })[0].verdict, 'too few homes to tell')
})

// ---------- the main experiment ----------
const small = emptyRoom(2, 3),
  smallFloor = new Floor(small, make(small, 'flatbot', {}).home),
  inSmall = (condition, recording, brain = 'flatbot') =>
    drive({ home: 'room:2x3', brain, seed: 1, minutes: 20 }, condition, small, smallFloor, recording)

test('recordings are the same bytes when they are made again, and played back in their own order they are the same errors', () => {
  for (const brain of ['flatbot', 'snake', 'ba'])
    for (const condition of ['scan', 'perfect'])
      assert.equal(
        JSON.stringify(inSmall(condition, null, brain)),
        JSON.stringify(inSmall(condition, null, brain)),
        `${brain}, ${condition}`
      )
  const { recording } = inSmall('scan'),
    again = inSmall('own order', recording).recording,
    n = Math.min(recording.errors.length, again.errors.length)
  assert.ok(n > 100)
  for (let i = 1; i < n; i++)
    for (const k of [0, 1]) near(again.errors[i][k], recording.errors[i][k], 0.004, `look ${i}`)
})

test('errors of nothing, put in from outside, are the same bytes as being told', () => {
  for (const brain of ['flatbot', 'snake', 'ba']) {
    const told = inSmall('perfect', null, brain),
      nothing = { errors: told.recording.errors.map(() => [0, 0, 0]), track: told.recording.track }
    for (const condition of ['own order', 'shuffled', 'by place']) {
      const { row, recording } = inSmall(condition, nothing, brain)
      assert.equal(JSON.stringify(recording), JSON.stringify(told.recording), `${brain}, ${condition}`)
      assert.equal(
        JSON.stringify({ ...row, condition: 0, astray: 0 }),
        JSON.stringify({ ...told.row, condition: 0, astray: 0 })
      )
    }
  }
})

test('squares as wide as the brush and squares of a metre, touched and by their middle', () => {
  // Two metres by one of floor, one lane of 30 cm along the top.
  const nx = 200,
    ny = 100,
    floor = { nx, ny, cell: 0.01, target: new Uint8Array(nx * ny).fill(1), swept: new Uint8Array(nx * ny) }
  floor.swept.fill(1, 0, 30 * nx)
  assert.deepEqual(E5.onCells(floor, 1), { cells: 2, touched: 1, middle: 0 })
  const brush = E5.onCells(floor, 0.3)
  assert.equal(brush.cells, 18)
  near(brush.touched, 1 / 3, 1e-12)
  near(brush.middle, 1 / 3, 1e-12)
})

test('the table of E5 has the median of every level, however the floor is counted', () => {
  const rows = [{ name: 'as they write it', laser: 0.015, levels: [0, 4], runs: 3 }],
    jobs = E5.jobs({ homes: 'gen:1,gen:2', brains: ['flatbot'], rows, minutes: 90 }),
    runs = jobs.map(({ home, brain, row, level }) =>
      [1, 2, 3].map((seed) => {
        const fine = 0.98 - level / 100 - seed / 1000
        return {
          home,
          brain,
          row,
          level,
          seed,
          fine,
          brush: { touched: 1, middle: fine },
          metre: { touched: 1, middle: fine },
          minutes: 30,
          end: 'docked'
        }
      })
    ),
    { data, figures } = E5.summary(runs, { rows })
  assert.equal(jobs.length, 4)
  assert.deepEqual(
    data.levels.map((l) => [l.level, l.runs, ...l.counts.slice(0, 3).map((v) => +v.toFixed(3))]),
    [
      [0, 6, 97.8, 100, 100],
      [4, 6, 93.8, 100, 100]
    ]
  )
  assert.ok(!/NaN|undefined|Infinity/.test(figures['e5-flatbot']))
})

const row = (home, condition, share, more = {}) => ({
  home,
  brain: 'flatbot',
  seed: 1,
  condition,
  share,
  believed: 0.95,
  ofAll: share - 0.05,
  end: 'docked',
  missed: { out: 0, edge: 1, lanes: 1, never: 0 },
  reachable: 40,
  edges: 80,
  wallMean: condition === 'white' ? -0.04 : 0,
  walls: 0.03,
  at: { 20: share - 0.1, 30: share - 0.05 },
  to90: 20,
  to99: null,
  minutes: 30,
  ate: 0.03,
  aligned: 0.03,
  perMetre: 0.01,
  passToPass: 0.01,
  crossTrack: 0.02,
  standing: 0.1,
  astray: 10,
  bumps: 0,
  again: 0,
  memory: LAGS.map(() => 0),
  repeats: 1,
  ...more
})

test('like is compared with like, seeds are averaged within a home, and the spread sets the number of homes', () => {
  const rows = [1, 2, 3, 4].flatMap((k) =>
      [1, 2].flatMap((seed) => {
        const own = 0.95 - (seed === 1 ? 0.01 : -0.01)
        return [
          row(`gen:${k}`, 'own order', own, { seed }),
          row(`gen:${k}`, 'shuffled', own - 0.02 * k, { seed }),
          row(`procthor:${k}`, 'shuffled', 0, { seed })
        ]
      })
    ),
    lists = asker(rows)({ brain: 'flatbot', kind: 'generated homes' }, 'shuffled', 'own order')
  assert.equal(lists.length, 8)
  homely(lists).forEach(({ home, value }, i) => {
    assert.equal(home, `gen:${i + 1}`)
    near(value, 2 * (i + 1), 1e-9)
  })
  // 2, 4, 6 and 8 points: they spread by 2.58, and (2 x 2.58)^2 is 26.7.
  const look = (spread) => enough([rows], 5, { spread, atMost: 120 })
  near(look(3).spread, 2.582, 0.001)
  assert.equal(look(3).homes, 5)
  assert.equal(look(2).homes, 27)
  assert.equal(enough([rows], 5, { spread: 2, atMost: 20 }).homes, 20)
  // One never came home, one did and left out more than a tenth of the floor.
  assert.ok(gaveUp(row('a', 'white', 0.5, { end: 'stranded' })))
  assert.ok(gaveUp(row('a', 'white', 0.5, { missed: { never: 4.1 } })))
  assert.ok(!gaveUp(row('a', 'white', 0.5, { missed: { never: 3.9 } })))
})

test('the hypotheses find what was put in, each against its own neighbour', async () => {
  const { margins } = await readProtocol(),
    N = normal(9),
    // Points of floor that every condition costs. Shuffling costs 2 to 11, depending on the home.
    cost = {
      perfect: () => 0,
      scan: () => 0.1,
      'by place': () => 0.2,
      'own order': () => 1,
      'own order, later': () => 1.5,
      shuffled: (k) => 3 + k,
      'own order, filter': () => 1.2,
      'shuffled, filter': () => 0.4,
      'own order, known': () => 0.9,
      'shuffled, known': (k) => 1.9 + k / 2,
      white: () => 11,
      'white, filter': () => 1,
      offset: () => 0.3,
      'offset steering': () => 2.3
    },
    rows = Array.from({ length: 10 }, (_, k) =>
      ['flatbot', 'snake', 'ba'].flatMap((brain) =>
        Object.entries(cost).map(([id, points]) =>
          // The third brain gets the least out of its filter.
          row(
            `gen:${k + 1}`,
            id,
            0.95 - (points(k) + (brain === 'ba' && id === 'white, filter' ? 6 : 0) + 0.1 * N()) / 100,
            {
              brain,
              ate: id === 'white' ? 0.042 : 0.03
            }
          )
        )
      )
    ),
    { data, text, figures } = summary(rows, {}, margins),
    { H8, H8h, H1, H3, H4, H9, H10 } = data.hypotheses
  near(H8.value, 6.5, 0.2)
  assert.match(H8.note, /above 0 in 10 of 10 homes/)
  assert.ok(H8.holds && H8.interval[0] > 4 && H8.interval[1] < 9, `${H8.interval}`)
  assert.equal(H8h, undefined, 'nobody drove in these houses')
  near(H1.value, 10.9, 0.2)
  assert.ok(H1.holds)
  assert.match(H1.note, /Absolute error 4\.2 cm with white noise and 3\.0 cm/)
  near(H3.value, 2, 0.2)
  assert.ok(H3.holds)
  assert.ok(H4.holds && Math.abs(H4.value - 0.1) < 0.2)
  assert.ok(!H9.holds && H9.value < 0, 'one brain is enough to fail')
  assert.ok(H10.holds && H10.value > 0.6)
  assert.match(text.join(), /Shuffled errors cost more than the same errors in their own order/)
  assert.match(text.join(), /Behind a filter it is the other way round/)
  near(data.order.strict.find((s) => /begun in the middle/.test(s.what)).mean, 6, 0.2)
  // Of 6.5 points 3.25 are left when the map knows.
  assert.match(H8.note, /told how big the errors are: 3\.[123]/)
  assert.match(text.join(), /the difference is 3\.[234] points smaller/)
  // The other way round it is no success either, however sure the difference is.
  const turned = { 'own order': 'shuffled', shuffled: 'own order' },
    other = summary(
      rows.map((list) => list.map((r) => ({ ...r, condition: turned[r.condition] ?? r.condition }))),
      {},
      margins
    ).data.hypotheses.H8
  assert.ok(!other.holds && other.interval[1] < 0 && other.chance === 1, `${other.interval}`)
  near(data.strips.find((d) => d.condition === 'white').said, 8, 1e-9) // 4 cm along 2 m of edge for every square metre
  for (const [name, svg] of Object.entries(figures)) assert.ok(!/NaN|undefined|Infinity/.test(svg), name)
  for (const name of text.join().matchAll(/figures\/([\w-]+)\.svg/g)) assert.ok(figures[name[1]], name[1])
})

test('a figure says how many homes it shows, also when stage 1 has more of them than the others', async () => {
  const { margins, plans } = await readProtocol(),
    stages = plans.full.filter((s) => s.step === 'e2' && s.homes.generator && s.brains.includes('flatbot')),
    // Twelve homes in stage 1 and seven in the others, as it is when the one look asks for more.
    drove = stages.flatMap(({ stage, conditions }) =>
      Array.from({ length: stage === 1 ? 12 : 7 }, (_, k) =>
        conditions.map((id, i) => row(`gen:${k + 1}`, id, 0.95 - (i + (k % 3)) / 1000))
      )
    ),
    { figures, text } = summary(drove, {}, margins),
    words = text.join('\n'),
    note = (name) => /<desc>(.*?)<\/desc>/s.exec(figures[name])[1],
    shown = (name) => new Set([...figures[name].matchAll(/<title>(gen:\d+)\b/g)].map(([, home]) => home)).size
  for (const [name, homes] of Object.entries({ 'e2-chain': 12, 'e2-lasting': 7, 'e2-rest': 7, 'e2-error': 7 })) {
    assert.equal(shown(name), homes, name)
    assert.match(note(name), new RegExp(`\\(flatbot in ${homes} generated homes, simulated\\)`))
  }
  assert.match(note('e2-memory'), /mean over 12 homes/) // all its curves come from stage 1
  // Here both stand side by side, so every row has its own number.
  for (const row of ['told its place (12)', 'its errors, shuffled (12)', 'white noise, 3 cm (7)', 'wheels only (7)'])
    assert.ok(figures['e2-causes'].includes(`>${row}<`), row)
  for (const said of [note('e2-white').replaceAll('&quot;', '"'), words])
    assert.match(said, /flatbot, generated homes: noise in 7 homes, "finds its place itself" in 12\./)
  assert.match(words, /\(medians over its runs in 12 homes; "never"/)
  assert.match(words, /mean over 7 homes\. The answer depends/)
  // Where the walls are, and all numbers: homes, and in the second table runs as well.
  assert.match(words, /^\| its errors, shuffled +\| +12 \| +-?\d+\.\d \|/m)
  assert.match(words, /^\| white noise, 3 cm +\| +7 \| +-?\d+\.\d \|/m)
  assert.match(words, /^\| its errors, shuffled +\| +12 \| +12 \|/m)
  assert.match(words, /^\| white noise, 3 cm +\| +7 \| +7 \|/m)
  assert.deepEqual([manyOf([60, 60]), manyOf([3, 10, 7]), manyOf([])], [60, '3 to 10', 0])
})

test('the median stands beside every mean that is tested, and says so where the two part by more than a point', async () => {
  const { margins } = await readProtocol(),
    cost = {
      perfect: 0,
      scan: 0.1,
      'own order': 1,
      shuffled: 5,
      'own order, filter': 1.2,
      'shuffled, filter': 0.4,
      'own order, known': 1,
      'shuffled, known': 3,
      white: 11,
      'white, filter': 1,
      offset: 0.3,
      'offset steering': 2.3
    },
    // One home of ten in which these cost 40 points more: that moves the mean by 4 and the median not at all.
    notes = (dearer) => {
      const rows = Array.from({ length: 10 }, (_, k) =>
          ['flatbot', 'snake', 'ba'].flatMap((brain) =>
            Object.entries(cost).map(([id, points]) =>
              row(`gen:${k + 1}`, id, 0.95 - (points + (k === 4 && dearer.includes(id) ? 40 : 0)) / 100, { brain })
            )
          )
        ),
        { data, text } = summary(rows, {}, margins)
      return { ...data.hypotheses, text: text.join('\n') }
    },
    even = notes([]),
    lopsided = notes(['scan', 'shuffled', 'own order, filter', 'offset steering'])
  for (const id of ['H8', 'H1', 'H3', 'H4', 'H9', 'H10']) {
    assert.match(even[id].note, /^Median -?\d+\.\d(,| points\.)/, id)
    assert.doesNotMatch(even[id].note, /part by/, id)
  }
  for (const [id, median] of Object.entries({ H8: '4.0', H1: '10.9', H3: '2.0', H4: '0.1', H10: '0.8' }))
    assert.match(
      lopsided[id].note,
      new RegExp(`^Median ${median}( points)? \\(mean and median part by 4\\.0 points\\)`),
      id
    )
  assert.match(even.H8.note, /told how big the errors are: 2\.0 \(.*?\), median 2\.0\.$/)
  assert.match(lopsided.text, /own order: 8\.0 \(.*?\), median 4\.0 \(mean and median part by 4\.0 points\), from home/)

  // H7 gets its median where the report is put together, from what E4 says about every condition.
  const drives = ['perfect', 'white'].flatMap((condition) =>
      Array.from({ length: 7 }, (_, k) => {
        const run = (share) => ({
          share,
          end: 'docked',
          missed: { never: 0 },
          reachable: 40,
          minutes: 30,
          bumps: 0,
          ate: 0
        })
        return {
          home: `gen:${k + 1}`,
          condition,
          here: run(0.9),
          there: run(0.9 - (condition === 'white' ? 0.012 + (k ? 0 : 0.21) : 0.001))
        }
      })
    ),
    { data } = E4.summary(drives, { conditions: ['perfect', 'white'] }, margins),
    { H7, H8 } = besideH7({ ...data.hypotheses, H8: even.H8 }, data.conditions)
  assert.match(H7.note, /^Median -1\.2 points \(mean and median part by 3\.0 points\)\. The largest of 2 differences/)
  assert.equal(H7.value, data.hypotheses.H7.value)
  assert.equal(H8, even.H8)
  assert.deepEqual(besideH7({ H8 }), { H8 })
})

test('if H9 fails, the report names the brains for which it holds and those for which it does not', async (t) => {
  const protocol = await readProtocol(),
    out = await mkdtemp(path.join(tmpdir(), 'report-')),
    N = normal(3),
    // What is left behind the filter, of 11 points. More than half is too much.
    written = async (left, noise = 0.1) => {
      const rows = Array.from({ length: 8 }, (_, k) =>
          Object.entries(left).flatMap(([brain, points]) =>
            Object.entries({ perfect: 0, white: 11, 'white, filter': points }).map(([id, p]) =>
              row(`gen:${k + 1}`, id, 0.95 - (p + noise * N()) / 100, { brain })
            )
          )
        ),
        stamp = { kind: 'exploratory', size: 'quick', homes: null, code: 'made up', node: 'v22' },
        e2 = { step: 'e2', title: 'E2', ...summary(rows, {}, protocol.margins), figures: [] }
      await report(out, { e2 }, { protocol, stamp, waiting: [], crashed: [] })
      const { verdicts } = JSON.parse(await readFile(path.join(out, 'results.json'), 'utf8')),
        line = (await readFile(path.join(out, 'results.md'), 'utf8')).split('\n').find((l) => l.startsWith('- H9: '))
      return { ...verdicts.find((v) => v.id === 'H9'), line }
    }
  t.after(() => rm(out, { recursive: true }))
  const one = await written({ flatbot: 1, snake: 2, ba: 7 })
  assert.equal(one.verdict, 'does not hold')
  assert.deepEqual(one.brains, { flatbot: true, snake: true, 'BA*': false })
  assert.match(one.line, /those for which it does not\." One by one: flatbot yes, snake yes, BA\* no\.$/)
  const none = await written({ flatbot: 7, snake: 7, ba: 7 })
  assert.match(none.line, /One by one: flatbot no, snake no, BA\* no\.$/)
  const all = await written({ flatbot: 1, snake: 2, ba: 3 })
  assert.equal(all.verdict, 'holds')
  assert.doesNotMatch(all.line, /One by one/)
})

// ---------- the threads ----------
test('results are the same bytes twice, whoever was faster, and numbers keep seven digits', async () => {
  const plan = { rooms: ['2x2'], seeds: 2, lanes: 2, houses: 0 },
    run = async (threads) => json(await pool('e0', E0.jobs(plan), threads))
  assert.equal(await run(1), await run(3))
  assert.equal(
    json({ a: 1 / 3, b: [1, 2.5, null], c: 12345678 }),
    '{\n "a": 0.3333333,\n "b": [1, 2.5, null],\n "c": 12345678\n}\n'
  )
})

test('a job that crashes is done once more, and then it is named and the others go on', async () => {
  const good = { what: 'random', room: '2x2', seed: 1 },
    out = await pool('e0', [{ what: 'random', room: 'nonsense', seed: 1 }, good], 1)
  assert.match(out[0].crashed, /nonsense/)
  assert.ok(out[1] && !out[1].crashed)
})

test('tables', () => {
  assert.equal(table(['Name', 'cm'], [['a', '1.0']]), '| Name |  cm |\n| ---- | --: |\n| a    | 1.0 |')
  assert.equal(fixed(-0.04), '0.0')
  assert.equal(fixed(-0.06), '-0.1')
  assert.equal(fixed(null), '')
})

// ---------- real trajectories ----------
test('real errors: white noise does not come back, an error of the place does', () => {
  // A walk in space that keeps coming back, seen by a camera that has its own idea of where zero is.
  const path = Array.from({ length: 12000 }, (_, k) => {
      const t = k * 0.05
      return [t, 2 * Math.cos(t / 7), 1.5 * Math.sin(t / 5), 0.3 * Math.sin(t / 3)]
    }),
    turned = ([t, x, y, z]) => [t, 0.6 * x - 0.8 * z + 5, y - 2, 0.8 * x + 0.6 * z + 1],
    N = normal(3),
    waves = Array.from({ length: 3 }, () => Array.from({ length: 64 }, () => [N(), N(), N(), 6.28 * N()])),
    field = (x, y, z) =>
      waves.map((w) => w.reduce((s, [a, b, c, d]) => s + Math.cos(a * x + b * y + c * z + d), 0) * 0.01),
    seen = (error) => path.map((p) => turned([p[0], ...error(p).map((e, k) => p[k + 1] + e)])),
    none = lasting(
      seen(() => [0, 0, 0]),
      path
    ),
    white = lasting(
      seen(() => [0.03 * N(), 0.03 * N(), 0.03 * N()]),
      path
    ),
    place = lasting(
      seen(([, x, y, z]) => field(x, y, z)),
      path
    )
  assert.ok(none.ate < 1e-9, 'the turn and the shift are found')
  assert.ok(Math.abs(white.ate - 0.03 * Math.sqrt(3)) < 0.001)
  assert.ok(Math.abs(white.repeats - 1) < 0.03, `${white.repeats}`)
  assert.ok(Math.abs(white.memory[0]) < 0.05)
  assert.ok(place.repeats < 0.25, `${place.repeats}`)
  assert.ok(place.memory[0] > 0.9)
})

test('trajectory files', () => {
  assert.deepEqual(read('# t x y z\n1.5 1 2 3 0 0 0 1\n'), [[1.5, 1, 2, 3]])
  assert.deepEqual(read('1 0 0 7 0 1 0 8 0 0 1 9\n', '0.25\n'), [[0.25, 7, 8, 9]])
})
