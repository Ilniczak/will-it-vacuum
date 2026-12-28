// The simulation runs here, away from the picture, so a moment of heavy planning never makes the view stutter.
//
// In:  { world, dock, spec, flat, seed, sense, locate, run }  a new flat or a new robot, and how good its senses are (see vacuum.js);
//                                         `run` comes back with every message about it
//      { restart: seed, sense, locate, run }                  the same flat again
//      { speed } { paused } { skip }      `skip` works out the rest as fast as this computer can
//      { go: { at: [x, y] | { room } }    send the robot somewhere
// Out: { start } once, { fit } once, then { poses, phase, progress, ... } many times a second, { answer } to `go`, and { why } every time
//      the robot is done: what Floor.causes() says about the floor it has left dirty
//
// All of that is how it really is, and all shares are counted by judge.js: `poses` where the robot was at every step (x, y, heading,
// x, ...), `scan` { r, x, y, a } the distances its laser measured in 360 directions from `a` on, at the place where it stood then, `route`
// the way it is going to drive from where it stands, `progress` and `rooms` the clean part of the floor it can reach, 0 to 1.
// Only `map` is the robot's own: a number for every square, 0 unknown, 1 floor, 2 something in the way, and 4 more where it thinks it
// has cleaned.
// A robot that has to find its place itself may be wrong about it. Then `own` holds the same as it believes it, in the frame of its map:
// { poses, route, scan: { x, y, a } }, and with 'scan' also `doubt` { long, short, turn }: an ellipse of one standard deviation (half
// axes in metres, the long one in the direction `turn`), against its own map. A robot that knows where it is has `own` null.
import { fit } from './fit.js'
import { Judge } from './judge.js'
import { Robot, STEP } from './robot.js'
import { Floor } from './score.js'
import { truthOf } from './vacuum.js'
import { GridWorld } from './world.js'

const SLICE = 30 // milliseconds of work before the page hears from us
let world,
  floor, // of this flat, for a robot of this size
  robot,
  judge,
  run = 0,
  speed = 4,
  paused = false,
  skip = false,
  debt = 0,
  last = 0,
  mapSent = -1,
  mapAt = 0,
  scanSent = -1,
  kept = null, // the last step sent while skipping
  explained = false,
  ticking = false // after a failure too: then the next flat or the next run sets the clock going again

const say = (m, moved) => postMessage({ run, ...m }, moved)

function restart(seed, { sense, locate }) {
  robot = new Robot(world, { seed, sense, locate })
  floor ??= new Floor(world, robot.home)
  judge = new Judge(robot, floor)
  debt = 0
  mapSent = scanSent = -1
  skip = explained = false
  kept = null
  const { cell, squares } = floor,
    { nx, ny, x0, y0 } = robot.g
  say({
    start: {
      home: robot.home,
      grid: { nx, ny, x0, y0 },
      rooms: Array.from(squares.subarray(2), (n) => n * cell * cell), // square metres it can clean in each
      all: floor.all * cell * cell
    }
  })
}

// While skipping, one step in a few is enough to draw the way.
function worthIt({ x, y, th }) {
  if (kept && robot.phase !== 'done' && Math.hypot(x - kept[0], y - kept[1]) < 0.05 && Math.abs(th - kept[2]) < 0.35)
    return false
  kept = [x, y, th]
  return true
}

function work(until) {
  const poses = [],
    own = []
  const step = (all) => {
    robot.step()
    judge.look()
    const { x, y, th } = judge.last
    if (!all && !worthIt({ x, y, th })) return
    poses.push(x, y, th)
    if (robot.lost) own.push(robot.x, robot.y, robot.th)
  }
  if (skip) while (performance.now() < until && robot.phase !== 'done') step(false)
  else {
    for (; debt >= 1 && performance.now() < until && robot.phase !== 'done'; debt--) step(true)
    debt = robot.phase === 'done' ? 0 : Math.min(debt, 2 * speed + 32) // too slow for this speed: promise no more than that
  }
  if (skip && robot.phase === 'done') skip = false
  return { poses, own }
}

// The way ahead lies on the robot's map. On the real floor it starts where the robot stands.
function really(route) {
  const { x, y, th } = truthOf(robot),
    c = Math.cos(th - robot.th),
    s = Math.sin(th - robot.th)
  return route.flatMap(([px, py]) => {
    const dx = px - robot.x,
      dy = py - robot.y
    return [x + c * dx - s * dy, y + s * dx + c * dy]
  })
}

function ellipse({ x, y, xy }) {
  const mean = (x + y) / 2,
    apart = Math.hypot((x - y) / 2, xy)
  return {
    long: Math.sqrt(mean + apart),
    short: Math.sqrt(Math.max(0, mean - apart)),
    turn: Math.atan2(2 * xy, x - y) / 2
  }
}

function report({ poses, own }, now) {
  const r = robot,
    ahead = r.path.slice(Math.max(0, r.leg)),
    m = {
      poses: new Float32Array(poses),
      phase: r.phase,
      room: r.roomOf[r.g.at(r.x, r.y)],
      progress: judge.share,
      rooms: Array.from(judge.real.clean.subarray(2), (n, i) => n / (floor.squares[i + 2] || 1)),
      time: r.time,
      travelled: r.travelled,
      bumps: r.bumps,
      home: r.lost ? r.charging : Math.hypot(r.x - r.home.x, r.y - r.home.y) < 0.1,
      route: r.lost ? really(ahead) : ahead.flat(),
      own: r.lost ? { poses: new Float32Array(own), route: ahead.flat(), doubt: r.doubt && ellipse(r.doubt) } : null,
      skip
    }
  if (r.scans !== scanSent) {
    scanSent = r.scans
    m.scan = r.view()
    if (m.own) m.own.scan = r.eye
  }
  if (r.map.version !== mapSent && (now - mapAt > 180 || r.phase === 'done')) {
    mapSent = r.map.version
    mapAt = now
    const a = (m.map = new Uint8Array(r.g.n))
    for (let c = 0; c < a.length; c++) a[c] = r.known[c] | (r.covered[c] && r.known[c] !== 2 ? 4 : 0)
  }
  say(
    m,
    [m.poses, m.own?.poses, m.map, m.scan?.r].flatMap((a) => (a ? [a.buffer] : []))
  )
}

function tick() {
  const now = performance.now(),
    dt = Math.min(0.1, (now - last) / 1000)
  last = now
  ticking = false
  if (!paused) {
    if (!skip) debt += (dt * speed) / STEP
    const done = work(now + SLICE)
    if (done.poses.length) report(done, now)
    if (robot.phase !== 'done') explained = false
    else if (!explained) {
      explained = true
      const why = judge.real.causes()
      say({ why }, [why.mask.buffer])
    }
  }
  ticking = true
  setTimeout(tick, skip && !paused ? 0 : 16)
}

onmessage = ({ data: m }) => {
  if ('run' in m) run = m.run
  if (m.world) {
    world = new GridWorld(m.world, m.dock, m.spec)
    floor = null
    restart(m.seed, m)
    say({ fit: fit(world, robot.home, m.flat) })
  }
  if (m.speed) speed = m.speed
  if ('paused' in m) {
    paused = m.paused
    last = performance.now()
  }
  if ('skip' in m) {
    skip = m.skip && robot.phase !== 'done'
    debt = 0
  }
  if (m.restart) restart(m.restart, m)
  if (m.go) {
    const ok = m.go.room === undefined ? robot.sendTo(...m.go.at) : robot.sendToRoom(m.go.room)
    say({ answer: ok ? { x: robot.errand.x, y: robot.errand.y } : false })
  }
  if ((m.world || m.restart) && !ticking) {
    last = performance.now()
    tick()
  }
}
