// Where a robot is and where it believes it is are two things. Here: that nobody gets them mixed up, that its senses are exactly as poor as
// noise.js says, and that it cleans and gets home all the same.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Worker } from 'node:worker_threads'
import { Contestant } from '../src/brains/pilot.js'
import { compile } from '../src/plan/compile.js'
import { check } from '../src/plan/plan.js'
import { generate } from '../src/plan/generate.js'
import { SENSES, Senses, trackOf } from '../src/noise.js'
import { Robot } from '../src/robot.js'
import { ROBOT, robotOf } from '../src/spec.js'
import { STEP, Vacuum, carry, cleanOf, random, truthOf, wrap } from '../src/vacuum.js'
import { worldFrom } from '../src/world.js'
import { flat, plan } from './worlds.js'

const DEG = Math.PI / 180,
  VACUUM = { sense: 'vacuum', locate: 'scan' }
const run = (r, minutes, each = () => {}) => {
  while (!['done', 'failed'].includes(r.phase) && r.time < minutes * 60) {
    r.step()
    each(r)
  }
  return r
}
const apart = (r) => {
  const { x, y } = truthOf(r)
  return Math.hypot(r.x - x, r.y - y)
}
const rms = (list) => Math.sqrt(list.reduce((s, v) => s + v * v, 0) / list.length)

// ---------- truth and belief ----------
test('told where it is at every look, it does exactly what a robot does that always knows', () => {
  const as = { persist: 0, seed: 7 },
    [knows, told] = [as, { ...as, locate: ({ truth }) => truth }].map((o) => new Robot(flat('studio'), o))
  while (knows.phase !== 'dock' && knows.time < 3600) {
    knows.step()
    told.step()
    if (Math.hypot(knows.x - told.x, knows.y - told.y) > 1e-9) assert.fail(`apart after ${knows.time} s`)
  }
  assert.ok(knows.progress > 0.97)
  assert.deepEqual([told.coveredAll, told.believedAll, told.bumps], [knows.coveredAll, knows.coveredAll, 0])
  assert.equal(told.progress, told.believed, 'and it knows how much it has done')
  assert.equal(run(told, 90).outcome, 'docked')
})

test('a robot that always knows has only one place, one floor and one score', () => {
  const r = run(new Robot(flat('studio'), { seed: 1 }), 2)
  assert.deepEqual(truthOf(r), { x: r.x, y: r.y, th: r.th })
  assert.equal(cleanOf(r), r.covered)
  assert.equal(r.believed, r.progress)
  assert.equal(r.doubt, null)
})

test('a brain cannot get at the truth', () => {
  let robot
  const brain = function* (r) {
      robot = r
      yield* r.forward(1)
      yield* r.turn(200)
    },
    body = run(new Contestant(flat('studio'), brain, { seed: 5, sense: 'stress', locate: 'wheels' }), 1),
    t = truthOf(body)
  assert.equal(body.phase, 'done')
  assert.ok(apart(body) > 0.001, 'or this proves nothing')
  assert.deepEqual([robot.x, robot.y], [body.x, body.y])
  for (const name of ['truth', '_truth', 'body']) assert.throws(() => robot[name], /no robot\./)
  assert.throws(() => truthOf(robot), TypeError)
  // Not by any property either, nor by one of a property.
  const known = [robot, body, ...Object.values(body).filter((v) => v && typeof v === 'object')]
  for (const o of known)
    for (const k of Reflect.ownKeys(o)) assert.ok(o[k] !== t.x && o[k] !== t.th, `${String(k)} gives it away`)
})

/**
 * A robot whose senses are recorded, or played back: its laser, its wheels, its bumper, the contacts and the place where it sees its dock.
 * Pushed in between Vacuum and the brains, which do not notice.
 */
class Recorder extends Vacuum {
  static tape = null // { play, list }
  _sense(live, copy = (v) => v) {
    const { play, list } = Recorder.tape
    if (play) return copy(list.shift())
    const v = live()
    list.push(copy(v))
    return v
  }
  _measure() {
    if (Recorder.tape.play) this.scans++
    const { scan, trust, beams, scanAngle } = this._sense(
      () => (super._measure(), this),
      ({ scan, trust, beams, scanAngle }) => structuredClone({ scan, trust, beams, scanAngle })
    )
    Object.assign(this, { scan, trust, beams, scanAngle })
  }
  _move(v, w) {
    const free = this._sense(() => super._move(v, w))
    if (!Recorder.tape.play) return free
    this.v += Math.max(-0.06, Math.min(0.04, v - this.v))
    if (!free) this.v = 0
    this._count(this.v * STEP, w * STEP)
    carry(this, { x: 1000 * Math.random(), y: 1000 * Math.random(), th: 6 * Math.random() })
    return free
  }
  get charging() {
    return this._sense(() => super.charging)
  }
  get berth() {
    return this._sense(() => super.berth)
  }
}

test('its brain has nothing but its senses: with them alone, in an empty flat and with rubbish for a truth, it does the same', () => {
  const { prototype } = Robot,
    world = flat('studio')
  Object.setPrototypeOf(Robot, Recorder)
  Object.setPrototypeOf(prototype, Recorder.prototype)
  try {
    const list = [],
      follow = (w, play) => {
        Recorder.tape = { play, list }
        const way = [],
          r = run(new Robot(w, { seed: 6, ...VACUUM }), 60, (r) => way.push(r.x, r.y, r.th))
        return { way, phase: r.phase, covered: r.covered, known: r.known }
      },
      real = follow(world, false),
      nothing = Object.assign(Object.create(world), {
        ray: () => 0,
        clearance: () => 1,
        reach: () => new Uint8Array(world.n)
      })
    assert.equal(real.phase, 'done')
    // The names of the rooms are the one thing it is told, and those it still gets.
    assert.deepEqual(follow(nothing, true), real)
    assert.equal(list.length, 0)
  } finally {
    Object.setPrototypeOf(Robot, Vacuum)
    Object.setPrototypeOf(prototype, Vacuum.prototype)
  }
})

test('without a word it is moved somewhere else, and only the truth changes', () => {
  const r = new Vacuum(flat('studio'), { locate: 'wheels' }),
    { x, y, th } = r
  carry(r, { x: x + 0.5, y, th: th + 1 })
  assert.deepEqual([r.x, r.y, r.th], [x, y, th])
  assert.deepEqual(truthOf(r), { x: x + 0.5, y, th: th + 1 })
  assert.equal(r.charging, false)
})

test('nobody can ask for senses, or for a way to find its place, that do not exist', () => {
  assert.throws(() => new Vacuum(flat('studio'), { sense: 'goood' }), /No such senses: goood/)
  assert.throws(() => new Vacuum(flat('studio'), { locate: 'gps' }), /No such way to find its place: gps/)
})

// ---------- wheels ----------
/**
 * How far off a robot is on average, squared, after `s` metres straight on: worked out, not tried. Its heading is a random walk
 * (variance q per metre) with a constant bend (variance k per square metre) on top. The mean of cos(a - b) is exp(-variance / 2).
 */
function drift({ size, slip }, track, s) {
  const q = (2 * slip ** 2) / track ** 2,
    k = (2 * size ** 2) / track ** 2,
    n = 400,
    mean = (d) => Math.exp(-(k * d * d + q * d) / 2),
    at = Array.from({ length: n }, (_, i) => ((i + 0.5) * s) / n)
  let far = 0, // the mean of x
    all = 0 // the mean of x² + y²
  for (const a of at) far += (mean(a) * s) / n
  for (const a of at) for (const b of at) all += mean(Math.abs(a - b)) * (s / n) ** 2
  return all * (1 + size ** 2 / 2) - 2 * s * far + s * s + (slip ** 2 * s) / 2
}

test('its wheels lose their way as fast as the sums say, whatever the length of a tick', (t) => {
  const track = trackOf(ROBOT),
    RUNS = 10000,
    marks = [1, 5, 10],
    seen = []
  for (const step of [0.05, 0.025]) {
    const sum = [0, 0, 0],
      turned = [0, 0, 0]
    for (let seed = 1; seed <= RUNS; seed++) {
      const s = new Senses('vacuum', seed, track)
      let [x, y, th] = [0, 0, 0]
      for (let k = 1; k <= Math.round(10 / step); k++) {
        const [d, a] = s.odometry(step, 0)
        x += Math.cos(th + a / 2) * d
        y += Math.sin(th + a / 2) * d
        th += a
        const m = marks.indexOf(+(k * step).toFixed(6))
        if (m < 0) continue
        sum[m] += (x - marks[m]) ** 2 + y ** 2
        turned[m] += th ** 2
      }
    }
    const { size, slip } = SENSES.vacuum
    marks.forEach((s, m) => {
      const is = Math.sqrt(sum[m] / RUNS),
        should = Math.sqrt(drift(SENSES.vacuum, track, s)),
        bent = Math.sqrt(turned[m] / RUNS),
        bend = Math.sqrt(2 * (slip ** 2 * s + size ** 2 * s * s)) / track
      seen.push(`${s} m: ${(is * 100).toFixed(1)} cm, ${(bent / DEG).toFixed(1)}°`)
      assert.ok(Math.abs(is / should - 1) < 0.05, `${is} m off after ${s} m, not ${should}`)
      assert.ok(Math.abs(bent / bend - 1) < 0.05, `turned by ${bent} after ${s} m, not by ${bend}`)
    })
  }
  t.diagnostic(seen.slice(0, 3).join(' · '))
})

test('a turn on the spot is off by the same part of it every time', () => {
  const track = trackOf(ROBOT),
    off = Array.from({ length: 4000 }, (_, i) => {
      const s = new Senses('vacuum', i + 1, track)
      let sum = 0
      for (let k = 0; k < 100; k++) sum += s.odometry(0, (10 * 2 * Math.PI) / 100)[1]
      return sum / (20 * Math.PI) - 1
    }),
    { size, track: gauge, slip } = SENSES.vacuum,
    way = 10 * Math.PI * track, // of each wheel in ten turns
    should = Math.sqrt(gauge ** 2 + size ** 2 / 2 + (slip ** 2 * way * 2) / (2 * way) ** 2)
  assert.ok(Math.abs(rms(off) / should - 1) < 0.05, `${rms(off)}, not ${should}`)
})

// ---------- laser ----------
test('its laser is as far off as noise.js says, and some rays get lost', () => {
  const { least, share, scale, lost } = SENSES.vacuum
  for (const r of [0.5, 2, 5]) {
    const all = [],
      stretch = []
    let gone = 0
    for (let seed = 1; seed <= 400; seed++) {
      const s = new Senses('vacuum', seed, 0.2),
        got = Array.from({ length: 200 }, () => s.range(r)),
        back = got.filter((v) => v >= 0),
        middle = back.reduce((a, b) => a + b, 0) / back.length
      gone += got.length - back.length
      stretch.push(middle / r - 1)
      all.push(...back.map((v) => v - middle))
    }
    assert.ok(Math.abs(rms(all) / Math.max(least, share * r) - 1) < 0.03, `${rms(all)} at ${r} m`)
    assert.ok(Math.abs(rms(stretch) / scale - 1) < 0.12, `${rms(stretch)} for a whole run`)
    assert.ok(Math.abs(gone / 80000 - lost) < 0.003)
  }
})

test('a scan belongs to the place where it was made, however fast the robot turns', () => {
  const w = flat('studio')
  for (const o of [{}, { sense: 'good', locate: 'wheels' }]) {
    const r = new Vacuum(w, { seed: 2, ...o })
    r.map = { learn() {} }
    carry(r, { x: 2.5, y: 2.6, th: 0 })
    for (let k = 1; k <= 23; k++) {
      if (k % 4 === 0) r._look()
      r._move(0, 2)
      r._sweep()
    }
    const { r: far, x, y, a } = r.view(),
      off = []
    assert.ok(Math.abs(wrap(a - truthOf(r).th)) > 0.25, 'it has turned on since')
    far.forEach((d, k) => {
      if (d >= 0) off.push(w.ray(x, y, a + k * DEG, 7) - d)
    })
    assert.ok(off.length > 300)
    off.sort((p, q) => Math.abs(p) - Math.abs(q))
    assert.ok(Math.abs(off[off.length >> 1]) < 0.03, `half of the rays end ${off[off.length >> 1]} m beside a wall`)
  }
})

test('the same seed gives the same faults, the same luck and the same run', () => {
  const [a, b, c] = [3, 3, 4].map((seed) => run(new Robot(flat('studio'), { seed, ...VACUUM }), 3))
  assert.deepEqual([truthOf(a), a.x, a.y, a.th, a.travelled], [truthOf(b), b.x, b.y, b.th, b.travelled])
  assert.notEqual(a.x, c.x)
})

// ---------- whole missions ----------
test('it finds its own way: cleans, comes home, and its contacts touch those of the dock', (t) => {
  const jobs = [
    [flat('studio'), 1],
    [flat('studio', { ...ROBOT, radius: 0.21, height: 0.1, brush: 0.19 }), 2],
    [worldFrom(generate(7)), 3]
  ]
  for (const [w, seed] of jobs) {
    let most = 0
    const r = run(new Robot(w, { seed, ...VACUUM }), 60, (r) => (most = Math.max(most, apart(r)))),
      { x, y, th } = truthOf(r)
    t.diagnostic(
      `${(r.progress * 100).toFixed(1)}% clean, it believes ${(r.believed * 100).toFixed(1)}%; at most ${(most * 100).toFixed(0)} cm off; ` +
        `${(Math.hypot(x - r.home.x, y - r.home.y) * 1000).toFixed(0)} mm and ${(Math.abs(wrap(th - r.home.th)) / DEG).toFixed(1)}° from its place in the dock`
    )
    assert.equal(r.outcome, 'docked', `${r.phase} after ${Math.round(r.time / 60)} minutes`)
    assert.ok(r.charging)
    assert.ok(r.progress > 0.95, `${r.progress} really clean`)
    assert.ok(r.bumps <= 2, `${r.bumps} bumps`)
  }
})

test('it gets into its dock even if the dock is not where its map has it', () => {
  // In the course of the run all it believes moves by 28 cm, as at the end of a long bare corridor. Only the dock itself can help then.
  const wrong = ({ time, truth: { x, y, th } }) => {
      const off = Math.min(0.2, time / 2000)
      return { x: x + off, y: y + off, th: th + off / 4 }
    },
    kinds = [
      new Robot(flat('studio'), { seed: 1, sense: 'vacuum', locate: wrong }),
      new Contestant(
        flat('studio'),
        function* (r) {
          yield* r.wait(400)
          yield* r.dock()
        },
        { seed: 1, sense: 'vacuum', locate: wrong }
      )
    ]
  for (const r of kinds) {
    run(r, 60)
    assert.ok(apart(r) > 0.25, 'or this proves nothing')
    assert.ok(r.charging, `${r.constructor.name}: ${JSON.stringify(r.docking)}`)
  }
})

test('it looks for its dock if that is not even near the place where its map has it', () => {
  const corridor = worldFrom({
      flatbot: 1,
      name: 'Corridor',
      height: 2.6,
      rooms: [{ name: 'Corridor', floor: 'oak', rects: [[0, 0, 12, 1.4]] }],
      openings: [],
      furniture: [],
      dock: { at: [6, 0.11], heading: 90 }
    }),
    along = ({ time, truth: { x, y, th } }) => ({ x: x + Math.min(1.5, time / 150), y, th }),
    r = run(new Robot(corridor, { seed: 1, sense: 'vacuum', locate: along }), 30)
  assert.ok(apart(r) > 1.4, 'or this proves nothing')
  assert.equal(r.outcome, 'docked')
})

test('a chair in the door for a while does not keep it from the next room', () => {
  const rooms = (furniture) =>
      worldFrom(
        {
          flatbot: 1,
          name: 'Two rooms',
          height: 2.6,
          rooms: [0, 3].map((x) => ({ name: 'Room', floor: 'oak', rects: [[x, 0, x + 3, 3]] })),
          openings: [{ kind: 'door', at: [3, 1.5], w: 0.85 }],
          furniture,
          dock: { at: [1.5, 0.11], heading: 90 }
        },
        { ...ROBOT, radius: 0.21, height: 0.1, brush: 0.19 }
      ),
    open = rooms([]),
    r = new Robot(open, { seed: 1, ...VACUUM })
  r.world = rooms([{ type: 'chair', at: [3, 1.5] }])
  run(r, 1.9) // by then it has cleaned the first one
  assert.ok(r.progress > 0.45 && r.progress < 0.5 && r.phase === 'clean', `${r.progress} ${r.phase}`)
  r.world = open
  run(r, 30)
  assert.ok(r.progress > 0.95 && r.outcome === 'docked', `${r.progress} ${r.outcome}`)
})

test('by its wheels alone it soon has no idea where it is', () => {
  let most = 0
  const r = run(new Robot(flat('studio'), { seed: 1, sense: 'vacuum', locate: 'wheels' }), 10, (r) => {
    most = Math.max(most, apart(r))
  })
  assert.ok(most > 0.5 && r.progress < 0.9, `${most} m off, ${r.progress} clean`)
})

test('it does not lose its place in the long run', () => {
  // Half an hour in the same flat. When it is done, it is sent from corner to corner.
  const r = new Robot(flat('studio'), { seed: 2, ...VACUUM }),
    luck = random(1),
    off = [[], [], []]
  while (r.time < 1800) {
    r.step()
    off[Math.floor(r.time / 600.1)].push(apart(r))
    if (r.phase !== 'done' && r.phase !== 'return') continue
    const { x0, y0, nx, ny } = r.g
    r.sendTo(x0 + luck() * nx * 0.05, y0 + luck() * ny * 0.05)
  }
  const [first, , last] = off.map(rms)
  assert.ok(last < first + 0.01, `${last} m in the last ten minutes, ${first} in the first`)
})

// Every look is laid down 3 cm beside the last one. That blurs all walls, and narrow ways seem closed.
const shaky = (seed) => {
  const luck = random(seed),
    shake = () => (luck() + luck() + luck() - 1.5) * 0.06 // standard deviation 3 cm
  return ({ truth: { x, y, th } }) => ({ x: x + shake(), y: y + shake(), th: th + shake() * 0.3 })
}

test('a map that is wrong is no reason to give up', () => {
  const white = shaky(9),
    r = run(new Robot(flat('two-bedroom'), { seed: 1, sense: 'vacuum', locate: white }), 30)
  assert.ok(r.phase !== 'done' || r.believed > 0.8, `${r.outcome} after ${r.time / 60} minutes with ${r.believed}`)
  assert.ok(r.fresh <= r.persist)
})

test('a room behind a gap that only its map has too narrow is cleaned, and one behind a gap that is too narrow is left alone', () => {
  const two = check({
    flatbot: 1,
    rooms: [0, 3].map((x) => ({ name: 'Room', rects: [[x, 0, x + 3, 3]] })),
    openings: [{ kind: 'passage', at: [3, 1.5], w: 0.45 }],
    dock: { at: [0.12, 1.5], heading: 0 }
  })
  for (const seed of [1, 2]) {
    const through = run(new Robot(worldFrom(two), { seed, sense: 'vacuum', locate: shaky(seed) }), 40)
    assert.equal(through.outcome, 'docked')
    assert.ok(through.roomProgress(1) > 0.8, `34 cm: ${through.roomProgress(1)} of the second room`)
    const not = run(new Robot(worldFrom(two, robotOf(47, 9)), { seed, sense: 'vacuum', locate: shaky(seed) }), 40)
    assert.equal(not.outcome, 'docked')
    assert.ok(
      not.roomProgress(0) > 0.8 && not.time < 1800 && not.bumps < 20,
      `47 cm: ${not.time} s, ${not.bumps} bumps`
    )
  }
})

test('the pages get both: where the robot is and where it believes it is', async (t) => {
  // The worker of the pages, with what a browser gives it and Node does not.
  const shim = `import { parentPort } from 'node:worker_threads'
      globalThis.postMessage = (m, moved) => parentPort.postMessage(m, moved)
      globalThis.onmessage = null
      await import(${JSON.stringify(new URL('../src/worker.js', import.meta.url).href)})
      parentPort.on('message', (data) => onmessage({ data }))`,
    worker = new Worker(new URL(`data:text/javascript,${encodeURIComponent(shim)}`)),
    told = [],
    until = (ok) =>
      new Promise((done) =>
        worker.on('message', function hear(m) {
          told.push(m)
          if (!ok(m)) return
          worker.off('message', hear)
          done()
        })
      )
  t.after(() => worker.terminate())
  const { world, dock, flat } = compile(plan('studio'), ROBOT),
    job = { world, dock, flat, spec: ROBOT, seed: 1, speed: 64 }
  worker.postMessage({ ...job, run: 1, ...VACUUM })
  await until((m) => m.time > 60)
  const steps = told.filter((m) => m.poses)
  for (const m of steps) {
    assert.equal(m.run, 1)
    assert.equal(m.poses.length, m.own.poses.length)
    assert.equal(m.route.length, m.own.route.length)
    const { long, short } = m.own.doubt
    assert.ok(long >= short && short >= 0 && long < 0.3)
    if (m.scan) {
      assert.equal(m.scan.r.length, 360)
      assert.ok(Math.hypot(m.scan.x - m.own.scan.x, m.scan.y - m.own.scan.y) < 0.3)
    }
  }
  const last = steps.at(-1)
  assert.notDeepEqual(last.poses.slice(-3), last.own.poses.slice(-3))
  assert.ok(steps.some((m) => m.map) && steps.some((m) => m.scan))
  // A flat without these words is for the robot that always knows, and the same goes for a second start.
  told.length = 0
  worker.postMessage({ ...job, run: 2 })
  await until((m) => m.run === 2 && m.map)
  assert.ok(told.every((m) => m.run === 1 || !m.own))
  worker.postMessage({ restart: 5, run: 3, sense: 'good', locate: 'wheels' })
  await until((m) => m.run === 3 && m.poses)
  assert.equal(told.at(-1).own.doubt, null, 'wheels cannot say how sure they are')
})
