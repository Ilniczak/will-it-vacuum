// One robot, one home, one condition, from the dock until it is done: what it cleaned really and in its own opinion, and how wrong it was.
import { BRAINS } from '../src/brains/index.js'
import { Contestant } from '../src/brains/pilot.js'
import { Judge } from '../src/judge.js'
import { Robot } from '../src/robot.js'
import { RIM } from '../src/score.js'
import { SCAN_EVERY, truthOf, wrap } from '../src/vacuum.js'
import { CONDITIONS, senseOf } from './conditions.js'
import { PoseError, Replay, byPlace, fused, locator, seedOf } from './errors.js'
import { WALL, againstWalls, measure } from './metrics.js'

export const TIMES = [20, 30] // minutes at which the floor is looked at before the end
const AROUND = 1, // metres around itself in which it looks for a wall on its own map
  ASTRAY = 0.1 // metres beside where the recorded robot was at that moment: from then on it is another way

export const make = (world, brain, options) =>
  brain === 'flatbot' ? new Robot(world, options) : new Contestant(world, BRAINS[brain].default, options)

/** Drives until the robot stops or the time is up. `each` is called after every tick with where it really is. */
export function run(robot, minutes, each) {
  while (robot.time < minutes * 60 - 0.01 && robot.phase !== 'done' && robot.phase !== 'failed') {
    robot.step()
    each(truthOf(robot))
  }
}

/**
 * The error a condition puts in, or null. Its luck depends on the home, so that no two homes get the same.
 * @param recording  { errors, track } of the robot that found its place itself, for a replay
 */
export function errorFor(condition, { home, seed }, recording) {
  const { error, replay } = CONDITIONS[condition]
  if (error) return new PoseError({ ...error, seed: seedOf(home, seed, error.kind, error.tau) })
  if (!replay) return null
  return replay.place
    ? byPlace(recording.errors, recording.track)
    : new Replay(recording.errors, { ...replay, seed: seedOf(home, seed, 'order', replay.block) })
}

/** What a robot under a condition is made with: how it finds its place, how good its senses are, and its luck. */
export function optionsFor(condition, { home, seed }, error) {
  const { split, per, filter, locate } = CONDITIONS[condition],
    find = error && locator(error, { split, per })
  return {
    seed: seedOf(home, seed), // another robot in every home, with other faults, but the same one under every condition
    sense: senseOf(condition),
    locate: !error ? locate : filter ? fused(find, error) : find
  }
}

/**
 * @param job        { home, brain, seed, minutes }
 * @param world      that home
 * @param floor      a Floor of it that nobody has swept, to save work
 * @param recording  what this gave back for the robot whose errors are put in again
 * @returns { row, floor, recording }: the numbers of the run, the floor as it was left, and at every look the error and the place
 */
export function drive({ home, brain, seed, minutes }, condition, world, floor, recording) {
  const luck = { home, seed },
    fault = errorFor(condition, luck, recording),
    robot = make(world, brain, optionsFor(condition, luck, fault)),
    judge = new Judge(robot, floor),
    track = [],
    gaps = [],
    at = {},
    { known, replay } = CONDITIONS[condition],
    note = ({ x, y, th }) => track.push([robot.time, x, y, th, robot.x, robot.y, robot.th])
  let to90 = null,
    to99 = null,
    astray = null,
    cleaning = 0,
    standing = 0,
    beside = 0,
    lanes = 0
  if (known) robot.map.blur *= Math.hypot(robot.grain, fault.size[0]) / robot.grain
  note(truthOf(robot))
  run(robot, minutes, (now) => {
    judge.look()
    if (to90 === null && judge.share >= 0.9) to90 = robot.time / 60
    if (to99 === null && judge.share >= 0.99) to99 = robot.time / 60
    for (const t of TIMES) if (robot.time <= t * 60 + 0.01) at[t] = judge.share
    if (robot.phase === 'clean') {
      cleaning++
      if (Math.abs(robot.v) < 0.02) standing++
      const off = offLane(robot, now)
      if (off !== null) {
        beside += off ** 2
        lanes++
      }
    }
    if (robot.tick % SCAN_EVERY) return
    note(now)
    const was = recording?.track[track.length - 1]
    if (astray === null && was && Math.hypot(now.x - was[0], now.y - was[1]) > ASTRAY) astray = robot.time
    const room = world.clearance(now.x, now.y)
    if (room > WALL || !robot.map) return
    const { d } = robot.map.near(robot.x, robot.y, AROUND)
    if (d < AROUND) gaps.push([d, room])
  })
  // A robot that has stopped cleans no more.
  for (const t of TIMES) if (robot.time < t * 60) at[t] = judge.share
  const { missed, reachable } = judge.real.causes(),
    walls = againstWalls(gaps)
  return {
    row: {
      home,
      brain,
      condition,
      seed,
      share: judge.share,
      believed: judge.believed,
      at,
      to90,
      to99,
      missed,
      reachable,
      ofAll: judge.ofAll, // of all bare floor, also behind ways that count as too narrow and that a robot sometimes gets through
      edges: (floor.edge.reduce((s, v) => s + v, 0) * floor.cell ** 2) / RIM, // as many metres of edge as the strip along it has
      ...measure(track),
      wallMean: walls.mean,
      walls: walls.rms,
      crossTrack: lanes ? Math.sqrt(beside / lanes) : null,
      standing: cleaning ? standing / cleaning : null, // share of the time it was at work
      astray: replay ? astray : null, // seconds until it had left the way of the recorded robot
      end: robot.phase === 'done' ? (robot.outcome ?? 'done') : robot.phase === 'failed' ? 'failed' : 'time is up',
      minutes: robot.time / 60,
      metres: robot.travelled,
      bumps: robot.bumps,
      again: robot.fresh // how often it had to look at a place afresh
    },
    floor: judge.real,
    recording: {
      errors: track.map(([, x, y, th, bx, by, bth]) => [bx - x, by - y, wrap(bth - th)]),
      track: track.map(([, x, y]) => [x, y])
    }
  }
}

/** How far it really is beside the lane it wants to be on, in metres; null between two lanes. Only flatbot tells what it wants. */
function offLane({ goal, from, path, leg }, { x, y }) {
  if (!goal?.cells || !from || leg >= path.length) return null
  const [ax, ay] = from,
    [bx, by] = path[leg],
    long = Math.hypot(bx - ax, by - ay)
  return long > 0.5 ? ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / long : null
}
