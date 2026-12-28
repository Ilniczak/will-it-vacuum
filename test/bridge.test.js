// The brain with its body somewhere else. Here the body is a few lines of JavaScript in one of our own flats that speak nothing but the
// language of the pipe, so none of this needs a simulator. With `pip install mujoco` the last tests drive in MuJoCo as well.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { Contestant } from '../src/brains/pilot.js'
import { normal } from '../src/noise.js'
import { Robot } from '../src/robot.js'
import { causes } from '../src/score.js'
import { RANGE, RAYS, Vacuum, random, wrap } from '../src/vacuum.js'
import { ROBOT } from '../src/world.js'
import { flat } from './worlds.js'

const TURN = 2 * Math.PI

// Before the bridge is loaded: it puts another body under the brains, and that should change nothing for robots that stay at home.
const steps = (make, n) => {
    const robot = make()
    for (let k = 0; k < n; k++) robot.step()
    return [robot.x, robot.y, robot.th, robot.swept, robot.bumps]
  },
  lanes = function* (robot) {
    while (true) {
      yield* robot.untilBump()
      yield* robot.back()
      yield* robot.turn(90 + 180 * robot.random())
    }
  },
  makers = [() => new Robot(flat('studio'), { seed: 3 }), () => new Contestant(flat('studio'), lanes, { seed: 3 })],
  before = makers.map((make) => steps(make, 2000))
const { Mission } = await import('../bridge/far.js'),
  { asSeenNow, from, to } = await import('../bridge/scan.js'),
  { version } = await import('../bridge/mujoco/lab.js'),
  { fingerprint } = await import('../tools/drive.mjs')

/** A body as the far end has it: x ahead, y to the left, counterclockwise, and a laser of whatever kind, wherever it is mounted. */
class Elsewhere {
  constructor(
    world,
    { rays = RAYS, at = null, dt = 0, start = null, wheels = 1, spin = 1, blur = null, lag = 0 } = {}
  ) {
    Object.assign(this, { world, rays, at, dt, wheels, spin, blur, t: 100, bump: null })
    this.late = Array(lag).fill([0, 0])
    const { home } = new Vacuum(world)
    this.pose = start ?? [home.x, -home.y, -home.th]
    this.odom = [0, 0, 0]
    this.path = [[this.pose[0], -this.pose[1]]]
  }
  _turn(pose, v, w, s) {
    const [x, y, yaw] = pose,
      a = yaw + (w * s) / 2
    return [x + Math.cos(a) * v * s, y + Math.sin(a) * v * s, yaw + w * s]
  }
  drive(...order) {
    this.late.push(order.slice(0, 2)) // it does what it was told `lag` orders ago
    const [v, w] = this.late.shift(),
      seconds = order[2]
    this.bump = null
    for (let left = seconds; left > 1e-9; left -= 0.01) {
      const s = Math.min(0.01, left),
        [x, y, yaw] = this._turn(this.pose, v, w, s),
        room = this.world.clearance(x, -y)
      this.odom = this._turn(this.odom, v * this.wheels, w * this.spin, s)
      if (room < ROBOT.radius && room < this.world.clearance(this.pose[0], -this.pose[1])) {
        this.bump = v < 0 ? Math.PI : 0
        this.pose = [this.pose[0], this.pose[1], yaw]
      } else this.pose = [x, y, yaw]
      this.t += s
    }
    this.path.push([this.pose[0], -this.pose[1]])
  }
  /** One turn of the laser that begins now. With `dt` the robot goes on moving, at [v, w], while the laser goes round. */
  look(start = 0, v = 0, w = 0) {
    const r = []
    for (let k = 0; k < this.rays; k++) {
      const [x, y, yaw] = this._turn(this.pose, v, w, k * this.dt),
        [ex, ey, ea] = this.at ?? [0, 0, 0],
        a = yaw + ea + start + (k / this.rays) * TURN,
        d = this.world.ray(
          x + Math.cos(yaw) * ex - Math.sin(yaw) * ey,
          -(y + Math.sin(yaw) * ex + Math.cos(yaw) * ey),
          -a,
          RANGE
        )
      r.push(this.blur ? this._blurred(d) : d < RANGE ? d : -1)
    }
    return { from: start, step: TURN / this.rays, dt: this.dt, r, ...(this.at && { at: this.at }) }
  }
  /** `blur` is [least, share, lost]: the standard deviation in metres or as a part of the distance, and how many rays never come back. */
  _blurred(d) {
    const [least, share, lost] = this.blur
    this.luck ??= random(12)
    this.err ??= normal(random(11))
    return d >= RANGE || this.luck() < lost ? null : Math.max(0.05, d + this.err() * Math.max(least, share * d))
  }
  tell(more) {
    // Headings between -180 and 180 degrees, as ROS has them: they jump once a turn.
    const [pose, odom] = [this.pose, this.odom].map(([x, y, yaw]) => [x, y, wrap(yaw)])
    return { t: this.t, pose, odom, bump: this.bump, ...more }
  }
}

/** Lets a mission run to its end, or for so many minutes. */
function run(body, job, minutes = 40) {
  const top = { v: 0, w: 0 }
  let state = body.tell({ scan: body.look() })
  while (true) {
    const o = job.hear(state)
    top.v = Math.max(top.v, Math.abs(o.v))
    top.w = Math.max(top.w, Math.abs(o.w))
    if (job.done || body.t > 100 + minutes * 60) return top
    body.drive(o.v, o.w, o.for)
    state = body.tell((job.robot.tick + 1) % 4 ? {} : { scan: body.look(random(job.robot.tick)() * 0.017) })
  }
}

/** How far two scans are apart: the middle one and the 95 % one of all differences, in metres. */
function apart(world, { x, y, th }, { scan, angle }) {
  const off = []
  for (let k = 0; k < RAYS; k++) {
    const d = world.ray(x, y, th + angle + (k / RAYS) * TURN, RANGE)
    if (scan[k] > 0 && d < RANGE) off.push(Math.abs(scan[k] - d))
  }
  off.sort((a, b) => a - b)
  return { many: off.length, median: off[off.length >> 1], most: off[Math.floor(off.length * 0.95)] }
}

test('robots that stay at home do not notice the bridge', () => {
  assert.deepEqual(
    makers.map((make) => steps(make, 2000)),
    before
  )
})

test('the brain in the other simulators is made of the files the pages load, and of nothing else', () => {
  const { files, sum } = fingerprint('flatbot')
  for (const f of ['robot.js', 'vacuum.js', 'slam.js', 'grid.js']) assert.ok(files.includes(f), f)
  for (const f of files) assert.ok(fs.existsSync(new URL(`../src/${f}`, import.meta.url)), f)
  assert.match(sum, /^[0-9a-f]{12}$/)
  assert.notEqual(fingerprint('snake').sum, sum)
})

test('poses seen from other poses, and back', () => {
  const a = { x: 2, y: -1, th: 0.7 },
    b = { x: -0.5, y: 3, th: -2 },
    c = to(a, from(a, b))
  for (const k of ['x', 'y', 'th']) assert.ok(Math.abs(c[k] - b[k]) < 1e-12, k)
  // A turn of a few degrees stays one where the heading jumps from 180 to -180 degrees.
  assert.ok(Math.abs(from({ x: 0, y: 0, th: 3.1 }, { x: 0, y: 0, th: -3.1 }).th - (2 * Math.PI - 6.2)) < 1e-12)
})

test('a laser like our own passes through untouched, only the other way round', () => {
  const world = flat('studio'),
    body = new Elsewhere(world),
    out = asSeenNow(body.look(0.01), null, { scan: new Float32Array(RAYS), angle: 0 }),
    [x, y, yaw] = body.pose,
    { many, most } = apart(world, { x, y: -y, th: -yaw }, out)
  assert.ok(many > 300)
  assert.ok(most < 1e-6, `${most} m`)
})

test('any other laser is turned into ours: off the middle, turned round, with its own number of rays, while the robot moves', () => {
  const world = flat('family'),
    { home } = new Vacuum(world),
    places = [...world.reach(home.x, home.y)].flatMap((r, c) => (r ? [c] : [])),
    rnd = random(5),
    all = []
  for (let n = 0; n < 60; n++) {
    const c = places[Math.floor(rnd() * places.length)],
      start = [
        world.x0 + ((c % world.nx) + 0.5) * world.cell,
        -(world.y0 + (Math.floor(c / world.nx) + 0.5) * world.cell),
        rnd() * TURN
      ],
      rays = [360, 640, 720, 1147][n % 4],
      body = new Elsewhere(world, { rays, at: [-0.04, 0.01, Math.PI / 2], dt: 0.12 / rays, start }),
      [v, w] = [0.3 * rnd(), 2 * rnd() - 1],
      scan = body.look(-Math.PI, v, w)
    // It has driven on since: this is where it is 0.15 s after the first ray.
    const moved = (s) => {
        const p = body._turn(start, v, w, s)
        return from(own(body._turn(start, v, w, 0.15)), own(p))
      },
      own = ([x, y, yaw]) => ({ x, y: -y, th: -yaw }),
      now = own(body._turn(start, v, w, 0.15)),
      out = asSeenNow(scan, moved, { scan: new Float32Array(RAYS), angle: 0 }),
      d = apart(world, now, out)
    assert.ok(d.many > 200, `only ${d.many} rays`)
    for (const r of out.scan) assert.ok(!(r >= 0 && r < ROBOT.radius - 0.03), `something inside the robot: ${r} m`)
    all.push(d)
  }
  const middle = (k) => all.map((d) => d[k]).sort((a, b) => a - b)[all.length >> 1]
  assert.ok(middle('median') < 0.006, `median ${middle('median')} m`)
  assert.ok(middle('most') < 0.04, `95 % ${middle('most')} m`)
})

test('a ray without an answer is neither a wall nor free floor', () => {
  // A square room of 4 m, with the robot in the middle. Ray 10 is lost, and so is everything between 100 and 140 degrees.
  const r = Array.from({ length: RAYS }, (_, k) => {
      const a = (k / RAYS) * TURN
      return 2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    }),
    scan = {
      from: 0,
      step: TURN / RAYS,
      r: r.map((d, k) => (k === 10 || (k >= 100 && k <= 140) ? null : d)),
      at: [0, 0, 0]
    },
    out = asSeenNow(scan, null, { scan: new Float32Array(RAYS), angle: 0 }).scan
  assert.ok(Math.abs(out[RAYS - 10] - r[10]) < 1e-3, 'one lost ray in a wall is mended')
  for (let k = 103; k <= 137; k++) assert.ok(Number.isNaN(out[RAYS - k]), `${k} degrees`)
  assert.ok(Math.abs(out[RAYS - 90] - 2) < 1e-6)
})

test('our robot cleans a flat it is not told about, with its body at the other end', () => {
  const world = flat('studio'),
    body = new Elsewhere(world, { start: null }),
    job = new Mission({ spec: ROBOT, sense: 'ideal' }),
    home = body.pose
  run(body, job)
  const { share } = causes(body.path, world)
  assert.equal(job.robot.outcome, 'docked')
  assert.ok(share > 0.9, `${(100 * share).toFixed(1)} % cleaned`)
  assert.ok(Math.hypot(body.pose[0] - home[0], body.pose[1] - home[1]) < 0.03, 'back in its dock')
  assert.equal(job.robot.world.rooms.length, 0, 'nobody has told it about rooms')
})

test('a slower robot gets the same way done in more time', () => {
  const world = flat('studio'),
    turns = []
  function* brain(robot) {
    for (const degrees of [90, -180, 45]) {
      const was = robot.heading
      yield* robot.turn(degrees)
      yield* robot.wait(0.1)
      turns.push(wrap(((robot.heading - was - degrees) * Math.PI) / 180))
    }
    yield* robot.forward(0.5)
  }
  const body = new Elsewhere(world),
    job = new Mission({ brain: { default: brain }, spec: ROBOT, world, top: { v: 0.15, w: 0.8 } }),
    top = run(body, job)
  assert.equal(job.robot.phase, 'done', job.robot.error?.message)
  assert.ok(top.v <= 0.15 + 1e-9 && top.w <= 0.8 + 1e-9, `${top.v} m/s, ${top.w} rad/s`)
  for (const off of turns) assert.ok(Math.abs(off) < 0.02, `${off} rad off`)
})

test('it finds its place by itself, with a cheap laser, wheels that lie by a few per cent and a base that is 0.1 s late', () => {
  const world = flat('studio'),
    body = new Elsewhere(world, {
      rays: 500,
      at: [-0.04, 0, 0],
      wheels: 1.02,
      spin: 1.03,
      blur: [0.01, 0.015, 0.02],
      lag: 2
    }),
    job = new Mission({ spec: ROBOT }),
    tell = body.tell.bind(body),
    [x, y] = body.pose
  body.tell = (more) => ({ ...tell(more), pose: undefined })
  run(body, job)
  const { share } = causes(body.path, world),
    wheels = Math.hypot(body.odom[0] + x - body.pose[0], body.odom[1] + y - body.pose[1]),
    home = Math.hypot(body.pose[0] - x, body.pose[1] - y)
  assert.equal(job.robot.outcome, 'docked')
  assert.ok(wheels > 0.3, `the wheels alone are ${wheels.toFixed(2)} m off, which is no challenge`)
  assert.ok(home < 0.05, `${home.toFixed(3)} m from its dock`)
  assert.ok(share > 0.9, `${(100 * share).toFixed(1)} % cleaned`)
})

test('told a place that is a few centimetres off, as AMCL tells it, it cleans the flat all the same and gets home', () => {
  const world = flat('studio'),
    body = new Elsewhere(world),
    job = new Mission({ spec: ROBOT, careful: true }),
    tell = body.tell.bind(body),
    luck = normal(random(1)),
    off = [0, 0, 0],
    keep = Math.exp(-0.05 / 5) // an error that lasts for some seconds
  body.tell = (more) => {
    const m = tell(more)
    for (const k of [0, 1, 2]) off[k] = keep * off[k] + Math.sqrt(1 - keep * keep) * luck() * (k < 2 ? 0.024 : 0.009)
    return { ...m, pose: m.pose.map((v, k) => v + off[k]) }
  }
  run(body, job)
  const { share } = causes(body.path, world)
  assert.ok(job.robot.persist > 0, 'and it looks again before it gives up')
  assert.equal(job.robot.outcome, 'docked')
  assert.ok(share > 0.88, `${(100 * share).toFixed(1)} % cleaned`)
})

test('a bump in front stops it, a touch on the side or behind does not', () => {
  const world = flat('loft'),
    stopped = (bump) => {
      function* brain(robot) {
        while (true) yield* robot.drive(0.3)
      }
      const body = new Elsewhere(world),
        job = new Mission({ brain: { default: brain }, spec: ROBOT, world })
      job.hear(body.tell({ scan: body.look() }))
      for (let k = 0; k < 5; k++) job.hear(body.tell())
      return job.hear({ ...body.tell(), bump }).v === 0
    }
  assert.ok(stopped(true))
  assert.ok(stopped(0.5))
  assert.ok(!stopped(false))
  assert.ok(!stopped(null))
  assert.ok(!stopped(1.6))
  assert.ok(!stopped(3))
})

// ---------- the process at the end of the pipe ----------

/** Starts brain.mjs and gives a function that says one line and waits for the answer. */
function pipe() {
  const child = spawn(process.execPath, [path.join(import.meta.dirname, '../bridge/brain.mjs')], {
      stdio: ['pipe', 'pipe', 'ignore']
    }),
    lines = readline.createInterface({ input: child.stdout })[Symbol.asyncIterator](),
    ended = new Promise((done) => child.on('close', done))
  return {
    ended,
    end: () => child.stdin.end(),
    say: async (m) => {
      child.stdin.write((typeof m === 'string' ? m : JSON.stringify(m)) + '\n')
      const { value } = await lines.next()
      return value && JSON.parse(value)
    }
  }
}

test('brain.mjs answers every line with one line, shows its map when asked, and ends when the pipe does', async () => {
  const { say, end, ended } = pipe(),
    body = new Elsewhere(flat('studio'), { rays: 720, at: [0.05, 0, 0.3] })
  assert.deepEqual(
    await say({ brain: 'snake', seed: 1, robot: { radius: 0.17, height: 0.095 }, top: { v: 0.2, w: 1 } }),
    { ready: true }
  )
  assert.equal((await say(body.tell())).phase, 'waiting') // it does not move before it has seen anything
  let answer = await say(body.tell({ scan: body.look() }))
  for (let k = 0; k < 60; k++) {
    body.drive(answer.v, answer.w, answer.for)
    answer = await say(body.tell({ scan: body.look(), show: k === 59 }))
    assert.ok(Math.abs(answer.v) <= 0.2 && Math.abs(answer.w) <= 1)
  }
  assert.ok(Math.hypot(answer.at[0] - body.pose[0], answer.at[1] - body.pose[1]) < 1e-9)
  const { nx, ny, cells, x, y, cell, way } = answer.map
  let many = 0
  for (let k = 1; k < cells.length; k += 2) many += cells[k]
  assert.equal(many, nx * ny)
  // The robot itself stands on floor that is free or clean, and the map says so in the axes of the outside.
  const at = Math.floor((body.pose[1] - y) / cell) * nx + Math.floor((body.pose[0] - x) / cell)
  let k = 0
  for (let c = cells[1]; c <= at; c += cells[k + 1]) k += 2
  assert.ok([0, 50].includes(cells[k]), `it stands on ${cells[k]}`)
  assert.ok(Math.hypot(way[0][0] - body.pose[0], way[0][1] - body.pose[1]) < 0.05)
  end()
  assert.equal(await ended, 0)
})

test('brain.mjs says what is wrong and stops the wheels', async () => {
  for (const [lines, wrong] of [
    [[{ brain: 'nobody' }], /There is no brain nobody/],
    [['{"brain":'], /JSON/],
    [[{ brain: './no-such-file.js' }], /no-such-file/]
  ]) {
    const { say, ended } = pipe()
    let last
    for (const l of lines) last = await say(l)
    assert.equal(last.v, 0)
    assert.equal(last.done, true)
    assert.match(last.error, wrong)
    assert.equal(await ended, 1)
  }
})

// ---------- what needs more than Node ----------

const python = [process.env.FLATBOT_PYTHON, 'python3'].find((p) => p && !spawnSync(p, ['--version']).error),
  mujoco = python && (await version(python))

test('the Python files are Python', { skip: !python && 'there is no python3 here' }, () => {
  const root = path.join(import.meta.dirname, '../bridge'),
    files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.py'))
  assert.ok(files.length >= 4)
  const { status, stderr } = spawnSync(
    python,
    [
      '-c',
      'import ast, sys\nfor f in sys.argv[1:]: ast.parse(open(f, encoding="utf-8").read(), f)',
      ...files.map((f) => path.join(root, f))
    ],
    { encoding: 'utf8' }
  )
  assert.equal(status, 0, stderr)
})

test(
  'MuJoCo sees and moves like our own simulation',
  { skip: !mujoco && 'no MuJoCo here: pip install mujoco, or FLATBOT_PYTHON=...' },
  () => {
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'flatbot-')), 'out.json'),
      drive = (...args) => {
        const { status, stderr } = spawnSync(
          process.execPath,
          [path.join(import.meta.dirname, '../tools/drive.mjs'), ...args, '--python', python, '--out', out],
          { encoding: 'utf8' }
        )
        assert.equal(status, 0, stderr)
        return JSON.parse(fs.readFileSync(out)).results
      }
    const seen = drive('scans', 'studio').at(-1)
    assert.ok(seen.median < 0.01 && seen.p95 < 0.03, JSON.stringify(seen))
    for (const m of drive('moves')) {
      if (/ahead|back at 0.12/.test(m.name)) assert.ok(m.apart < 0.005, JSON.stringify(m))
      if (/turn/.test(m.name)) assert.ok(Math.abs(m.turned) < 0.25, JSON.stringify(m))
    }
    fs.rmSync(path.dirname(out), { recursive: true })
  }
)
